import type { KeychainWorkshopProfile } from "@/data/keychain/workshopProfiles";
import type { FrameSvgData } from "../geometry/frameSvg";
import type { RenderSide } from "../render/render2d";
import type { KeychainConfig } from "../types";
import { computeExpectedPilotPixelSize, resolvePilotEffectiveBackMode } from "./eligibility";
import {
	PilotExportError,
	type PilotWhiteMaskStats,
} from "./types";
import { crc32 } from "./zipCodec";

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const METERS_PER_INCH = 0.0254;

export function dpiToPixelsPerMeter(dpi: number): number {
	return Math.round(dpi / METERS_PER_INCH);
}

export type PngParsedInfo = {
	valid: boolean;
	width: number;
	height: number;
	bitDepth: number;
	colorType: number;
	phys?: {
		pixelsPerUnitX: number;
		pixelsPerUnitY: number;
		unitSpecifier: number;
	};
	error?: string;
};

/**
 * Pure-TS PNG signature, IHDR, and pHYs chunk inspector.
 * Verifies exact PNG magic bytes and extracts dimensions + resolution metadata.
 */
export function parsePngInfo(bytes: Uint8Array): PngParsedInfo {
	if (bytes.length < 33) {
		return { valid: false, width: 0, height: 0, bitDepth: 0, colorType: 0, error: "File PNG quá ngắn." };
	}
	for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
		if (bytes[i] !== PNG_SIGNATURE[i]) {
			return { valid: false, width: 0, height: 0, bitDepth: 0, colorType: 0, error: "Sai chữ ký PNG header." };
		}
	}
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	let offset = 8;
	let hasIhdr = false;
	let width = 0;
	let height = 0;
	let bitDepth = 0;
	let colorType = 0;
	let phys: PngParsedInfo["phys"];

	while (offset + 12 <= bytes.length) {
		const length = view.getUint32(offset, false);
		const type = String.fromCharCode(
			bytes[offset + 4],
			bytes[offset + 5],
			bytes[offset + 6],
			bytes[offset + 7],
		);
		const dataStart = offset + 8;
		const dataEnd = dataStart + length;
		if (dataEnd + 4 > bytes.length) {
			return { valid: false, width: 0, height: 0, bitDepth: 0, colorType: 0, error: `Chunk PNG ${type} bị cắt cụt.` };
		}
		if (type === "IHDR") {
			if (offset !== 8 || length !== 13) {
				return { valid: false, width: 0, height: 0, bitDepth: 0, colorType: 0, error: "Chunk IHDR không hợp lệ." };
			}
			hasIhdr = true;
			width = view.getUint32(dataStart, false);
			height = view.getUint32(dataStart + 4, false);
			bitDepth = bytes[dataStart + 8];
			colorType = bytes[dataStart + 9];
		} else if (type === "pHYs" && length === 9) {
			phys = {
				pixelsPerUnitX: view.getUint32(dataStart, false),
				pixelsPerUnitY: view.getUint32(dataStart + 4, false),
				unitSpecifier: bytes[dataStart + 8],
			};
		} else if (type === "IEND") {
			break;
		}
		offset = dataEnd + 4;
	}

	if (!hasIhdr || width <= 0 || height <= 0) {
		return { valid: false, width: 0, height: 0, bitDepth: 0, colorType: 0, error: "Thiếu hoặc sai kích thước IHDR." };
	}
	return { valid: true, width, height, bitDepth, colorType, phys };
}

function buildPhysChunk(pixelsPerMeter: number): Uint8Array {
	const chunk = new Uint8Array(4 + 4 + 9 + 4);
	const view = new DataView(chunk.buffer);
	view.setUint32(0, 9, false); // payload length
	chunk[4] = 0x70; // p
	chunk[5] = 0x48; // H
	chunk[6] = 0x59; // Y
	chunk[7] = 0x73; // s
	view.setUint32(8, pixelsPerMeter, false);
	view.setUint32(12, pixelsPerMeter, false);
	chunk[16] = 1; // unit specifier = meter
	const checksum = crc32(chunk.subarray(4, 17));
	view.setUint32(17, checksum, false);
	return chunk;
}

/**
 * Insert or replace a standard PNG `pHYs` chunk (unit = meter) right after `IHDR`.
 */
export function injectPngPhysChunk(pngBytes: Uint8Array, dpi: number): Uint8Array {
	const parsed = parsePngInfo(pngBytes);
	if (!parsed.valid) {
		throw new Error(parsed.error || "Không thể ghi metadata pHYs vào PNG không hợp lệ.");
	}
	const ppm = dpiToPixelsPerMeter(dpi);
	const physChunk = buildPhysChunk(ppm);

	// Copy signature + IHDR chunk (8 + 4 + 4 + 13 + 4 = 33 bytes), skipping any existing pHYs chunk.
	const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
	const chunks: Uint8Array[] = [pngBytes.subarray(0, 33), physChunk];

	let offset = 33;
	while (offset + 12 <= pngBytes.length) {
		const length = view.getUint32(offset, false);
		const type = String.fromCharCode(
			pngBytes[offset + 4],
			pngBytes[offset + 5],
			pngBytes[offset + 6],
			pngBytes[offset + 7],
		);
		const totalChunkLen = 12 + length;
		if (offset + totalChunkLen > pngBytes.length) break;
		if (type !== "pHYs") {
			chunks.push(pngBytes.subarray(offset, offset + totalChunkLen));
		}
		offset += totalChunkLen;
	}

	const totalLen = chunks.reduce((sum, part) => sum + part.length, 0);
	const output = new Uint8Array(totalLen);
	let pos = 0;
	for (const part of chunks) {
		output.set(part, pos);
		pos += part.length;
	}
	return output;
}

export type WhiteMaskBuildOutput = {
	rgba: Uint8ClampedArray;
	stats: PilotWhiteMaskStats;
};

/**
 * Pure RGBA white-mask builder unit-testable in Node.
 * - For `solid-fill-backing-draft` (`backMode: "white"`): every non-hole pixel inside `eligibleAreaMask`
 *   becomes opaque `#ffffff` (255,255,255,255); outside or inside hole becomes transparent (0,0,0,0).
 * - For `artwork-alpha`: preserves intentional transparency (alpha < threshold => 0,0,0,0),
 *   emits solid opaque `#ffffff` (255,255,255,255) for pixels with alpha >= threshold,
 *   excludes the Ø4 mm hole, and counts pre-punch hole collision + semi-transparent pixels.
 */
export function buildWhiteMaskRgba(
	artworkRgba: Uint8ClampedArray,
	width: number,
	height: number,
	holePx: { cx: number; cy: number; radiusPx: number },
	alphaThreshold: number,
	semiTransparentMax: number,
	mode: "artwork-alpha" | "solid-fill-backing-draft",
	eligibleAreaMask?: Uint8Array,
	noteVi = "",
): WhiteMaskBuildOutput {
	const pixelCount = width * height;
	const out = new Uint8ClampedArray(pixelCount * 4);
	const radiusSq = holePx.radiusPx * holePx.radiusPx;

	let totalEligible = 0;
	let coveredPixelCount = 0;
	let opaqueWhitePixelCount = 0;
	let semiTransparentPixelCount = 0;
	let holeCollisionPixelCount = 0;

	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			const idx = y * width + x;
			const offset = idx * 4;
			const dx = x + 0.5 - holePx.cx;
			const dy = y + 0.5 - holePx.cy;
			const insideHole = dx * dx + dy * dy <= radiusSq;

			if (insideHole) {
				const a = artworkRgba[offset + 3] ?? 0;
				if (mode === "artwork-alpha" && a >= alphaThreshold) {
					holeCollisionPixelCount += 1;
				}
				continue;
			}

			if (eligibleAreaMask && eligibleAreaMask[idx] === 0) {
				continue;
			}

			totalEligible += 1;

			if (mode === "solid-fill-backing-draft") {
				out[offset] = 255;
				out[offset + 1] = 255;
				out[offset + 2] = 255;
				out[offset + 3] = 255;
				coveredPixelCount += 1;
				continue;
			}

			const r = artworkRgba[offset] ?? 0;
			const g = artworkRgba[offset + 1] ?? 0;
			const b = artworkRgba[offset + 2] ?? 0;
			const a = artworkRgba[offset + 3] ?? 0;

			if (a >= 1 && a <= semiTransparentMax) {
				semiTransparentPixelCount += 1;
			}
			if (a >= alphaThreshold) {
				out[offset] = 255;
				out[offset + 1] = 255;
				out[offset + 2] = 255;
				out[offset + 3] = 255;
				coveredPixelCount += 1;
				if (a > semiTransparentMax && r >= 245 && g >= 245 && b >= 245) {
					opaqueWhitePixelCount += 1;
				}
			}
		}
	}

	const coveragePercent =
		totalEligible > 0 ? Math.round((coveredPixelCount / totalEligible) * 1000) / 10 : 0;

	return {
		rgba: out,
		stats: {
			mode,
			alphaThreshold,
			holeExcluded: true,
			colorSpace: "rgba-white-on-transparent",
			coveredPixelCount,
			opaqueWhitePixelCount,
			semiTransparentPixelCount,
			coveragePercent,
			holeArtCollision: holeCollisionPixelCount > 0,
			holeCollisionPixelCount,
			noteVi,
		},
	};
}

/**
 * Draw artwork-only onto an origin-registered physical coordinate context matching render2d.ts.
 * Zero acrylic fill, zero cut stroke, zero hardware, zero shadow, zero watermark, zero UI overlay.
 */
function drawCleanArtworkOnPhysicalFrame(
	ctx: CanvasRenderingContext2D,
	frame: FrameSvgData,
	config: KeychainConfig,
	image: CanvasImageSource & { width: number; height: number },
	side: RenderSide,
	mmPerUnit: number,
) {
	const [minX, minY, sourceWidth, sourceHeight] = frame.viewBox;
	const cut = new Path2D(frame.cutPath);
	const print = new Path2D(frame.printPath);
	const isCustomBack = side === "back" && config.backMode === "custom";
	const mirror = side === "back" && config.backMode === "mirror-front";
	const face = isCustomBack ? config.backCustom : config.front;
	const transform = face?.transform || config.front.transform;
	const borderPx = Math.max(0, Math.min(80, config.cutBorderPx ?? 20));
	const printScale = config.shape.type === "die-cut" ? 1 : 1 + (20 - borderPx) * 0.004;
	const printCenterX = minX + sourceWidth / 2;
	const printCenterY = minY + sourceHeight / 2;

	ctx.save();
	ctx.clip(cut);
	ctx.translate(printCenterX, printCenterY);
	ctx.scale(printScale, printScale);
	ctx.translate(-printCenterX, -printCenterY);
	ctx.clip(print);
	ctx.translate(printCenterX, printCenterY);
	ctx.scale(1 / printScale, 1 / printScale);
	ctx.translate(-printCenterX, -printCenterY);

	const artBounds = config.shape.type === "die-cut" ? frame.artBoundsMm : undefined;
	const frontPlacement =
		config.shape.type === "die-cut" && !isCustomBack ? frame.frontPlacementMm : undefined;
	const imageBounds =
		config.shape.type === "die-cut" && !isCustomBack ? frame.imageBoundsMm : undefined;
	const dieCutBodyTop = minY + frame.hole.cy;
	const dieCutBodyHeight = Math.max(1, minY + sourceHeight - dieCutBodyTop);
	const baseCenterX = artBounds ? artBounds.x + artBounds.width / 2 : minX + sourceWidth / 2;
	const baseCenterY = artBounds
		? artBounds.y + artBounds.height / 2
		: config.shape.type === "die-cut"
			? dieCutBodyTop + dieCutBodyHeight / 2
			: minY + sourceHeight / 2;

	if (frontPlacement) {
		// Physical pilot coordinates (NO 2D view reflection; B07 mirror-front convention preserved when mirror=true).
		if (mirror) {
			ctx.translate(baseCenterX, 0);
			ctx.scale(-1, 1);
			ctx.translate(-baseCenterX, 0);
		}
		ctx.translate(frontPlacement.pivotXMm, frontPlacement.pivotYMm);
		ctx.rotate((frontPlacement.rotation * Math.PI) / 180);
		ctx.scale(frontPlacement.flipX ? -1 : 1, 1);
		ctx.drawImage(
			image,
			-frontPlacement.drawnWidthMm / 2,
			-frontPlacement.drawnHeightMm / 2,
			frontPlacement.drawnWidthMm,
			frontPlacement.drawnHeightMm,
		);
	} else {
		const centerX = baseCenterX + transform.xMm / mmPerUnit;
		const centerY = baseCenterY + transform.yMm / mmPerUnit;
		ctx.translate(centerX, centerY);
		ctx.rotate((transform.rotation * Math.PI) / 180);
		ctx.scale(transform.scale * (transform.flipX ? -1 : 1) * (mirror ? -1 : 1), transform.scale);

		if (imageBounds) {
			ctx.drawImage(
				image,
				imageBounds.x - baseCenterX,
				imageBounds.y - baseCenterY,
				imageBounds.width,
				imageBounds.height,
			);
		} else {
			const fit =
				isCustomBack && config.shape.type === "die-cut"
					? Math.max(
							(artBounds ? artBounds.width : sourceWidth) / image.width,
							(artBounds ? artBounds.height : dieCutBodyHeight) / image.height,
					  )
					: artBounds
						? Math.min(artBounds.width / image.width, artBounds.height / image.height)
						: config.shape.type === "die-cut"
							? Math.max(sourceWidth / image.width, dieCutBodyHeight / image.height)
							: Math.max((sourceWidth * 0.72) / image.width, (sourceHeight * 0.72) / image.height);
			ctx.drawImage(
				image,
				(-image.width * fit) / 2,
				(-image.height * fit) / 2,
				image.width * fit,
				image.height * fit,
			);
		}
	}

	ctx.restore();
}

function punchHoleOut(
	ctx: CanvasRenderingContext2D,
	frame: FrameSvgData,
	mmPerUnit: number,
) {
	ctx.save();
	ctx.globalCompositeOperation = "destination-out";
	ctx.beginPath();
	ctx.arc(frame.hole.cx, frame.hole.cy, frame.hole.radiusMm / mmPerUnit, 0, Math.PI * 2);
	ctx.fill();
	ctx.restore();
}

async function canvasToPhysPngBytes(
	canvas: HTMLCanvasElement,
	dpi: number,
): Promise<Uint8Array> {
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
	if (!blob) {
		throw new PilotExportError(
			"SOURCE_DECODE_OR_MEMORY",
			"Không thể mã hóa ảnh PNG lớp in trên trình duyệt này.",
		);
	}
	const raw = new Uint8Array(await blob.arrayBuffer());
	return injectPngPhysChunk(raw, dpi);
}

export type RenderedPilotPrintLayers = {
	pixelWidth: number;
	pixelHeight: number;
	pixelsPerMeter: number;
	outputDpi: number;
	frontPng: Uint8Array;
	backPng: Uint8Array | null;
	whiteMaskFrontPng: Uint8Array;
	whiteMaskFrontStats: PilotWhiteMaskStats;
	whiteMaskBackPng: Uint8Array | null;
	whiteMaskBackStats: PilotWhiteMaskStats | null;
};

/**
 * Generates origin-registered 300 DPI print and white-mask PNGs sequentially,
 * releasing every offscreen canvas immediately in `finally` to prevent mobile RAM spikes.
 */
export async function renderPilotPrintLayers(options: {
	frame: FrameSvgData;
	config: KeychainConfig;
	profile: KeychainWorkshopProfile;
	frontImage: CanvasImageSource & { width: number; height: number };
	backImage?: CanvasImageSource & { width: number; height: number };
	assertCurrent: () => void;
}): Promise<RenderedPilotPrintLayers> {
	const { frame, config, profile, frontImage, backImage, assertCurrent } = options;
	const [minX, minY, sourceWidth, sourceHeight] = frame.viewBox;
	const mmPerUnit = (config.sizeCm * 10) / Math.max(sourceWidth, sourceHeight);
	const finishedWidthMm = sourceWidth * mmPerUnit;
	const finishedHeightMm = sourceHeight * mmPerUnit;
	const outputDpi = profile.printTargetDpi;

	const pxCheck = computeExpectedPilotPixelSize(finishedWidthMm, finishedHeightMm, outputDpi);
	if (!pxCheck.withinLimits) {
		throw new PilotExportError(
			"SOURCE_DECODE_OR_MEMORY",
			pxCheck.reason || "Kích thước ảnh in 300 DPI vượt giới hạn bộ nhớ.",
		);
	}
	const { pixelWidth, pixelHeight } = pxCheck;
	const pixelsPerMeter = dpiToPixelsPerMeter(outputDpi);
	const scaleX = pixelWidth / sourceWidth;
	const scaleY = pixelHeight / sourceHeight;
	const holePx = {
		cx: (frame.hole.cx - minX) * scaleX,
		cy: (frame.hole.cy - minY) * scaleY,
		radiusPx: (frame.hole.radiusMm / mmPerUnit) * Math.min(scaleX, scaleY),
	};

	const effectiveBackMode = resolvePilotEffectiveBackMode(config.acrylicId, config.backMode);
	const emitBackPrint = effectiveBackMode === "mirror-front" || effectiveBackMode === "custom";
	const emitBackWhiteMask = effectiveBackMode === "custom" && config.acrylicId === "clear";
	const frontMaskMode: PilotWhiteMaskStats["mode"] =
		effectiveBackMode === "white" ? "solid-fill-backing-draft" : "artwork-alpha";

	const renderFaceAndMask = async (
		side: RenderSide,
		sourceImage: CanvasImageSource & { width: number; height: number },
		maskMode: PilotWhiteMaskStats["mode"],
		maskNoteVi: string,
		enforceNonEmpty: boolean,
	): Promise<{ printPng: Uint8Array; maskPng: Uint8Array; stats: PilotWhiteMaskStats }> => {
		assertCurrent();
		const workCanvas = document.createElement("canvas");
		workCanvas.width = pixelWidth;
		workCanvas.height = pixelHeight;

		const maskCanvas = document.createElement("canvas");
		maskCanvas.width = pixelWidth;
		maskCanvas.height = pixelHeight;

		try {
			const ctx = workCanvas.getContext("2d", { willReadFrequently: true });
			const maskCtx = maskCanvas.getContext("2d");
			if (!ctx || !maskCtx) {
				throw new PilotExportError(
					"SOURCE_DECODE_OR_MEMORY",
					"Thiết bị không hỗ trợ Canvas 2D để tạo lớp in 300 DPI.",
				);
			}

			// Step 1: Silhouette eligibility mask (cut silhouette minus hole) for both white-backing
			// and artwork-alpha so coveragePercent aligns 100% with Phase 4 whiteMask.ts.
			ctx.clearRect(0, 0, pixelWidth, pixelHeight);
			ctx.save();
			ctx.scale(scaleX, scaleY);
			ctx.translate(-minX, -minY);
			ctx.fillStyle = "#ffffff";
			ctx.fill(new Path2D(frame.cutPath));
			ctx.restore();
			const silRgba = ctx.getImageData(0, 0, pixelWidth, pixelHeight).data;
			const eligibleAreaMask = new Uint8Array(pixelWidth * pixelHeight);
			for (let i = 0; i < eligibleAreaMask.length; i += 1) {
				if ((silRgba[i * 4 + 3] ?? 0) >= profile.silhouetteAlphaThreshold) {
					eligibleAreaMask[i] = 1;
				}
			}

			// Step 2: Render clean artwork onto physical cutline coordinate frame (pre-punch).
			ctx.clearRect(0, 0, pixelWidth, pixelHeight);
			ctx.save();
			ctx.scale(scaleX, scaleY);
			ctx.translate(-minX, -minY);
			drawCleanArtworkOnPhysicalFrame(ctx, frame, config, sourceImage, side, mmPerUnit);
			ctx.restore();

			const prePunchRgba = ctx.getImageData(0, 0, pixelWidth, pixelHeight).data;
			const builtMask = buildWhiteMaskRgba(
				prePunchRgba,
				pixelWidth,
				pixelHeight,
				holePx,
				profile.whiteMaskAlphaThreshold,
				profile.semiTransparentAlphaMax,
				maskMode,
				eligibleAreaMask,
				maskNoteVi,
			);

			if (enforceNonEmpty && builtMask.stats.coveredPixelCount === 0) {
				throw new PilotExportError(
					"WHITE_MASK_EMPTY",
					"Mask mực trắng mặt trước ở độ phân giải 300 DPI trống (0 pixel phủ trong vùng in, trừ lỗ Ø4 mm). Đã hủy đóng gói pilot.",
				);
			}

			assertCurrent();

			// Step 3: Punch Ø4 mm hole out of print layer and encode print PNG with 300 DPI pHYs.
			ctx.save();
			ctx.scale(scaleX, scaleY);
			ctx.translate(-minX, -minY);
			punchHoleOut(ctx, frame, mmPerUnit);
			ctx.restore();
			const printPng = await canvasToPhysPngBytes(workCanvas, outputDpi);

			assertCurrent();

			// Step 4: Encode white-mask PNG (#ffffff opaque on transparent) with 300 DPI pHYs.
			const maskImageData = maskCtx.createImageData(pixelWidth, pixelHeight);
			maskImageData.data.set(builtMask.rgba);
			maskCtx.putImageData(maskImageData, 0, 0);
			const maskPng = await canvasToPhysPngBytes(maskCanvas, outputDpi);

			return { printPng, maskPng, stats: builtMask.stats };
		} finally {
			workCanvas.width = 0;
			workCanvas.height = 0;
			maskCanvas.width = 0;
			maskCanvas.height = 0;
		}
	};

	const frontNote =
		frontMaskMode === "solid-fill-backing-draft"
			? "Phủ trắng toàn bộ biên cắt trừ lỗ Ø4 mm cho chế độ mặt sau phủ trắng (chờ chốt RIP B06)."
			: effectiveBackMode === "material"
				? "Mask mực trắng theo alpha mặt trước trừ lỗ Ø4 mm (mica màu đặc: chờ xác nhận B06 có lót trắng hay không)."
				: effectiveBackMode === "mirror-front"
					? "Mask mực trắng theo alpha mặt trước trừ lỗ Ø4 mm (chờ xác nhận B06 dùng chung 1 mask hay tách 2 mặt)."
					: "Mask mực trắng theo alpha mặt trước (#ffffff đặc trên nền trong suốt, ngưỡng alpha 16, trừ lỗ Ø4 mm, chờ B06).";

	const frontResult = await renderFaceAndMask(
		"front",
		frontImage,
		frontMaskMode,
		frontNote,
		true, // Always enforce non-empty front white mask at 300 DPI regardless of active UI view.
	);

	let backPng: Uint8Array | null = null;
	let whiteMaskBackPng: Uint8Array | null = null;
	let whiteMaskBackStats: PilotWhiteMaskStats | null = null;

	if (emitBackPrint) {
		assertCurrent();
		if (effectiveBackMode === "mirror-front") {
			const backCanvas = document.createElement("canvas");
			backCanvas.width = pixelWidth;
			backCanvas.height = pixelHeight;
			try {
				const bCtx = backCanvas.getContext("2d");
				if (!bCtx) {
					throw new PilotExportError(
						"SOURCE_DECODE_OR_MEMORY",
						"Thiết bị không hỗ trợ Canvas 2D để tạo lớp in mặt sau.",
					);
				}
				bCtx.clearRect(0, 0, pixelWidth, pixelHeight);
				bCtx.save();
				bCtx.scale(scaleX, scaleY);
				bCtx.translate(-minX, -minY);
				drawCleanArtworkOnPhysicalFrame(bCtx, frame, config, frontImage, "back", mmPerUnit);
				punchHoleOut(bCtx, frame, mmPerUnit);
				bCtx.restore();
				backPng = await canvasToPhysPngBytes(backCanvas, outputDpi);
			} finally {
				backCanvas.width = 0;
				backCanvas.height = 0;
			}
		} else if (effectiveBackMode === "custom") {
			if (!backImage) {
				throw new PilotExportError(
					"ART_MISSING",
					"Thiếu ảnh mặt sau riêng khi dựng lớp in mặt sau.",
				);
			}
			const backRes = await renderFaceAndMask(
				"back",
				backImage,
				"artwork-alpha",
				"Mask mực trắng mặt sau ảnh riêng (#ffffff đặc trên nền trong suốt, ngưỡng alpha 16, trừ lỗ Ø4 mm, chờ B06).",
				false,
			);
			backPng = backRes.printPng;
			if (emitBackWhiteMask) {
				whiteMaskBackPng = backRes.maskPng;
				whiteMaskBackStats = backRes.stats;
			}
		}
	}

	return {
		pixelWidth,
		pixelHeight,
		pixelsPerMeter,
		outputDpi,
		frontPng: frontResult.printPng,
		backPng,
		whiteMaskFrontPng: frontResult.maskPng,
		whiteMaskFrontStats: frontResult.stats,
		whiteMaskBackPng,
		whiteMaskBackStats,
	};
}
