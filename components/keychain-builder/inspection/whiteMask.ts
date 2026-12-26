import {
	DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
	type KeychainWorkshopProfile,
} from "@/data/keychain/workshopProfiles";
import type { FrameSvgData } from "../geometry/frameSvg";
import { computeKeychain2dLayout, type RenderSide } from "../render/render2d";
import type { AcrylicId, BackMode, KeychainConfig } from "../types";

export type WhiteMaskAnalysisMode = "artwork-alpha" | "solid-fill" | "no-ink";

export type HolePxCircle = {
	cx: number;
	cy: number;
	radiusPx: number;
};

export type WhiteMaskAnalysisResult = {
	width: number;
	height: number;
	side: RenderSide;
	effectiveBackMode: BackMode;
	mode: WhiteMaskAnalysisMode;
	totalAreaPixels: number;
	coveredPixelCount: number;
	opaquePixelCount: number;
	opaqueWhitePixelCount: number;
	semiTransparentPixelCount: number;
	coveragePercent: number;
	hasSemiTransparentPixels: boolean;
	isEmpty: boolean;
	holeSampleCount: number;
	holeCollisionPixelCount: number;
	holeCollisionPixelRatio: number;
	holeArtCollision: boolean;
	/** Compact alpha mask (0 = uncovered, 140 = semi-transparent covered, 255 = opaque covered). */
	maskAlpha: Uint8Array;
	modeNoteVi: string;
};

export type ComputedWhiteMaskBundle = {
	analysis: WhiteMaskAnalysisResult;
	/** Frame-space layout bounds matching computeKeychain2dLayout at analysis resolution. */
	analysisFrame: {
		frameX: number;
		frameY: number;
		pxPerUnit: number;
		mmPerUnit: number;
	};
};

export function resolveEffectiveInspectionBackMode(
	acrylicId: AcrylicId,
	backMode: BackMode,
): BackMode {
	return acrylicId !== "clear" ? "material" : backMode;
}

export function resolveWhiteMaskMode(
	side: RenderSide,
	acrylicId: AcrylicId,
	backMode: BackMode,
): { mode: WhiteMaskAnalysisMode; effectiveBackMode: BackMode; modeNoteVi: string } {
	const effectiveBackMode = resolveEffectiveInspectionBackMode(acrylicId, backMode);
	if (side === "front") {
		return {
			mode: "artwork-alpha",
			effectiveBackMode,
			modeNoteVi:
				"Mặt trước: phủ mực trắng theo alpha thực của artwork (loại trừ vùng trong suốt có chủ ý và lỗ Ø4 mm).",
		};
	}
	if (effectiveBackMode === "material") {
		return {
			mode: "no-ink",
			effectiveBackMode,
			modeNoteVi:
				"Mặt sau màu mica đặc: không in mực mặt sau nên không tạo lớp lót trắng mặt sau.",
		};
	}
	if (effectiveBackMode === "white") {
		return {
			mode: "solid-fill",
			effectiveBackMode,
			modeNoteVi:
				"Mặt sau phủ trắng: lót trắng toàn bộ biên cắt trừ lỗ Ø4 mm (chờ xác nhận RIP xưởng B06).",
		};
	}
	if (effectiveBackMode === "custom") {
		return {
			mode: "artwork-alpha",
			effectiveBackMode,
			modeNoteVi:
				"Mặt sau ảnh riêng: phủ mực trắng theo alpha thực của ảnh mặt sau (loại trừ lỗ Ø4 mm).",
		};
	}
	return {
		mode: "artwork-alpha",
		effectiveBackMode,
		modeNoteVi:
			effectiveBackMode === "mirror-front"
				? "Mặt sau in đối xứng: phủ mực trắng theo alpha mặt trước lật ngang (trừ lỗ Ø4 mm)."
				: "Mặt sau nhìn xuyên mica: tham chiếu lót trắng theo alpha mặt trước nhìn từ sau (trừ lỗ Ø4 mm).",
	};
}

/**
 * Pure alpha-buffer analyzer unit-testable in Node without DOM or WebGL.
 * Preserves intentional transparency (alpha = 0), counts opaque white (#fff, alpha = 255)
 * as covered ink, tracks semi-transparent pixels (1..semiTransparentAlphaMax),
 * excludes the Ø4 mm hole from white mask, and checks HOLE_ART_COLLISION on the pre-punch buffer.
 */
export function analyzeAlphaBuffer(
	rgba: Uint8ClampedArray,
	width: number,
	height: number,
	holePx: HolePxCircle | null,
	profile: KeychainWorkshopProfile = DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
	options?: {
		side?: RenderSide;
		acrylicId?: AcrylicId;
		backMode?: BackMode;
		mode?: WhiteMaskAnalysisMode;
		holeOverlapRgba?: Uint8ClampedArray;
		eligibleAreaMask?: Uint8Array;
	},
): WhiteMaskAnalysisResult {
	const safeW = Math.max(1, Math.round(width));
	const safeH = Math.max(1, Math.round(height));
	const pixelCount = safeW * safeH;
	const side: RenderSide = options?.side ?? "front";
	const acrylicId: AcrylicId = options?.acrylicId ?? "clear";
	const rawBackMode: BackMode = options?.backMode ?? "through-acrylic";
	const resolved = resolveWhiteMaskMode(side, acrylicId, rawBackMode);
	const mode: WhiteMaskAnalysisMode = options?.mode ?? resolved.mode;
	const overlapBuffer = options?.holeOverlapRgba ?? rgba;
	const areaMask = options?.eligibleAreaMask;

	const alphaThreshold = profile.whiteMaskAlphaThreshold;
	const semiMax = profile.semiTransparentAlphaMax;
	const maskAlpha = new Uint8Array(pixelCount);

	const holeRadiusSq = holePx ? holePx.radiusPx * holePx.radiusPx : -1;

	let totalAreaPixels = 0;
	let coveredPixelCount = 0;
	let opaquePixelCount = 0;
	let opaqueWhitePixelCount = 0;
	let semiTransparentPixelCount = 0;
	let holeSampleCount = 0;
	let holeCollisionPixelCount = 0;

	for (let y = 0; y < safeH; y += 1) {
		for (let x = 0; x < safeW; x += 1) {
			const idx = y * safeW + x;
			const offset = idx * 4;
			const insideHole =
				holePx !== null &&
				(x + 0.5 - holePx.cx) * (x + 0.5 - holePx.cx) +
					(y + 0.5 - holePx.cy) * (y + 0.5 - holePx.cy) <=
					holeRadiusSq;

			if (insideHole) {
				holeSampleCount += 1;
				const prePunchAlpha = overlapBuffer[offset + 3] ?? 0;
				if (mode === "artwork-alpha" && prePunchAlpha >= alphaThreshold) {
					holeCollisionPixelCount += 1;
				}
				continue;
			}

			if (areaMask && areaMask[idx] === 0) {
				continue;
			}

			totalAreaPixels += 1;

			if (mode === "no-ink") {
				continue;
			}

			if (mode === "solid-fill") {
				maskAlpha[idx] = 255;
				coveredPixelCount += 1;
				opaquePixelCount += 1;
				continue;
			}

			const r = rgba[offset] ?? 0;
			const g = rgba[offset + 1] ?? 0;
			const b = rgba[offset + 2] ?? 0;
			const a = rgba[offset + 3] ?? 0;

			if (a >= 1 && a <= semiMax) {
				semiTransparentPixelCount += 1;
			}

			if (a >= alphaThreshold) {
				const isSemi = a <= semiMax;
				maskAlpha[idx] = isSemi ? 140 : 255;
				coveredPixelCount += 1;
				if (isSemi) {
					// Semi-transparent pixels are tracked separately above.
				} else {
					opaquePixelCount += 1;
					if (r >= 245 && g >= 245 && b >= 245) {
						opaqueWhitePixelCount += 1;
					}
				}
			}
		}
	}

	const coveragePercent =
		totalAreaPixels > 0 ? Math.round((coveredPixelCount / totalAreaPixels) * 1000) / 10 : 0;
	const holeCollisionPixelRatio =
		holeSampleCount > 0 ? holeCollisionPixelCount / holeSampleCount : 0;
	const hasSemiTransparentPixels = semiTransparentPixelCount > 0;

	const semiNote = hasSemiTransparentPixels
		? ` Phát hiện ${semiTransparentPixelCount.toLocaleString("vi-VN")} pixel bán trong suốt (1..${semiMax}) — chờ chốt cách xử lý RIP B06.`
		: "";

	return {
		width: safeW,
		height: safeH,
		side,
		effectiveBackMode: resolved.effectiveBackMode,
		mode,
		totalAreaPixels,
		coveredPixelCount,
		opaquePixelCount,
		opaqueWhitePixelCount,
		semiTransparentPixelCount,
		coveragePercent,
		hasSemiTransparentPixels,
		isEmpty: mode !== "no-ink" && coveredPixelCount === 0,
		holeSampleCount,
		holeCollisionPixelCount,
		holeCollisionPixelRatio,
		holeArtCollision: holeCollisionPixelCount > 0,
		maskAlpha,
		modeNoteVi: `${resolved.modeNoteVi}${semiNote}`,
	};
}

function drawArtworkForMask(
	ctx: CanvasRenderingContext2D,
	frame: FrameSvgData,
	config: KeychainConfig,
	image: CanvasImageSource & { width: number; height: number },
	side: RenderSide,
	mmPerUnit: number,
) {
	const [minX, minY, sourceWidth, sourceHeight] = frame.viewBox;
	const reflectRear2d = side === "back" && config.shape.type === "die-cut";
	const midX = minX + sourceWidth / 2;
	const cut = new Path2D(frame.cutPath);
	const print = new Path2D(frame.printPath);
	const isCustomBack = side === "back" && config.backMode === "custom";
	const mirror =
		!reflectRear2d &&
		side === "back" &&
		(config.backMode === "through-acrylic" || config.backMode === "mirror-front");
	const face = isCustomBack ? config.backCustom : config.front;
	const transform = face?.transform || config.front.transform;
	const borderPx = Math.max(0, Math.min(80, config.cutBorderPx ?? 20));
	const printScale = config.shape.type === "die-cut" ? 1 : 1 + (20 - borderPx) * 0.004;
	const printCenterX = minX + sourceWidth / 2;
	const printCenterY = minY + sourceHeight / 2;

	ctx.save();
	if (reflectRear2d) {
		ctx.translate(midX, 0);
		ctx.scale(-1, 1);
		ctx.translate(-midX, 0);
	}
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
	} else if (reflectRear2d && isCustomBack) {
		ctx.translate(midX, 0);
		ctx.scale(-1, 1);
		ctx.translate(-midX, 0);
		const reflectedCenterX = 2 * midX - baseCenterX;
		ctx.translate(reflectedCenterX + transform.xMm / mmPerUnit, baseCenterY + transform.yMm / mmPerUnit);
		ctx.rotate((transform.rotation * Math.PI) / 180);
		ctx.scale(transform.scale * (transform.flipX ? -1 : 1), transform.scale);
		const fit = Math.max(
			(artBounds ? artBounds.width : sourceWidth) / image.width,
			(artBounds ? artBounds.height : dieCutBodyHeight) / image.height,
		);
		ctx.drawImage(image, (-image.width * fit) / 2, (-image.height * fit) / 2, image.width * fit, image.height * fit);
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

/**
 * Bounded offscreen Canvas 2D white-mask and hole-collision analyzer (<= 512 px).
 * Zero WebGL dependency, zero uploads, and immediate canvas buffer cleanup.
 */
export function computeDraftWhiteMask(
	frame: FrameSvgData,
	config: KeychainConfig,
	image: (CanvasImageSource & { width: number; height: number }) | undefined,
	side: RenderSide,
	profile: KeychainWorkshopProfile = DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
	maxDim = 512,
): ComputedWhiteMaskBundle {
	const [minX, , sourceWidth, sourceHeight] = frame.viewBox;
	const cap = Math.max(64, Math.min(maxDim, profile.whiteMaskMaxAnalysisPx));
	const aspect = Math.max(0.1, sourceWidth / Math.max(1e-6, sourceHeight));
	const width = aspect >= 1 ? cap : Math.max(32, Math.round(cap * aspect));
	const height = aspect >= 1 ? Math.max(32, Math.round(cap / aspect)) : cap;
	const reflectRear2d = side === "back" && config.shape.type === "die-cut";
	const midX = minX + sourceWidth / 2;

	const layout = computeKeychain2dLayout(width, height, frame, config, undefined, {
		isTexture: true,
		inset: 0,
		side,
	});
	const effectiveHoleCx = reflectRear2d ? 2 * midX - frame.hole.cx : frame.hole.cx;
	const holePx: HolePxCircle = {
		cx: layout.frameX + effectiveHoleCx * layout.pxPerUnit,
		cy: layout.holeY,
		radiusPx: (frame.hole.radiusMm / layout.mmPerUnit) * layout.pxPerUnit,
	};

	const resolved = resolveWhiteMaskMode(side, config.acrylicId, config.backMode);
	const artCanvas = document.createElement("canvas");
	const silhouetteCanvas = document.createElement("canvas");
	artCanvas.width = width;
	artCanvas.height = height;
	silhouetteCanvas.width = width;
	silhouetteCanvas.height = height;

	try {
		const artCtx = artCanvas.getContext("2d", { willReadFrequently: true });
		const silCtx = silhouetteCanvas.getContext("2d", { willReadFrequently: true });
		if (!artCtx || !silCtx) {
			throw new Error("Thiết bị không hỗ trợ Canvas 2D cho kiểm tra mask mực trắng.");
		}

		// Build cut silhouette mask to measure exact charm area minus Ø4 mm hole.
		silCtx.clearRect(0, 0, width, height);
		silCtx.save();
		silCtx.translate(layout.frameX, layout.frameY);
		silCtx.scale(layout.pxPerUnit, layout.pxPerUnit);
		if (reflectRear2d) {
			silCtx.translate(midX, 0);
			silCtx.scale(-1, 1);
			silCtx.translate(-midX, 0);
		}
		silCtx.fillStyle = "#fff";
		silCtx.fill(new Path2D(frame.cutPath));
		silCtx.restore();
		const silRgba = silCtx.getImageData(0, 0, width, height).data;
		const eligibleAreaMask = new Uint8Array(width * height);
		for (let i = 0; i < eligibleAreaMask.length; i += 1) {
			if ((silRgba[i * 4 + 3] ?? 0) >= profile.silhouetteAlphaThreshold) {
				eligibleAreaMask[i] = 1;
			}
		}

		// Draw pre-punch artwork aligned identically with render2d.ts (before subtracting Ø4 mm hole).
		artCtx.clearRect(0, 0, width, height);
		if (resolved.mode === "artwork-alpha" && image && image.width > 0 && image.height > 0) {
			artCtx.save();
			artCtx.translate(layout.frameX, layout.frameY);
			artCtx.scale(layout.pxPerUnit, layout.pxPerUnit);
			drawArtworkForMask(artCtx, frame, config, image, side, layout.mmPerUnit);
			artCtx.restore();
		}

		const rgba = artCtx.getImageData(0, 0, width, height).data;
		const analysis = analyzeAlphaBuffer(rgba, width, height, holePx, profile, {
			side,
			acrylicId: config.acrylicId,
			backMode: config.backMode,
			mode: resolved.mode,
			holeOverlapRgba: rgba,
			eligibleAreaMask,
		});

		return {
			analysis,
			analysisFrame: {
				frameX: layout.frameX,
				frameY: layout.frameY,
				pxPerUnit: layout.pxPerUnit,
				mmPerUnit: layout.mmPerUnit,
			},
		};
	} finally {
		artCanvas.width = 0;
		artCanvas.height = 0;
		silhouetteCanvas.width = 0;
		silhouetteCanvas.height = 0;
	}
}
