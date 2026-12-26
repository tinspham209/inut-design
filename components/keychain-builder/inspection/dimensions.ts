import {
	DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
	type KeychainWorkshopProfile,
} from "@/data/keychain/workshopProfiles";
import type { FrameSvgData } from "../geometry/frameSvg";
import { getEffectiveDieCutBorderMm } from "../geometry/borderPolicy";
import type { KeychainConfig } from "../types";

export type BoundsMm = {
	widthMm: number;
	heightMm: number;
};

export type FaceRole = "front" | "backCustom";
export type NaturalImageSize = { width: number; height: number };
export type SourceDpiStatus = "ok" | "warning" | "error";

export type BorderMetrics =
	| {
			kind: "die-cut-mm";
			borderMm: number;
			cutBorderPx: number;
			recommendedRangeMm: { min: number; max: number };
			noteVi: string;
	  }
	| {
			kind: "frame-scale-px";
			cutBorderPx: number;
			printScale: number;
			noteVi: string;
	  };

export type HoleMetrics = {
	diameterMm: number;
	centerMm: { cx: number; cy: number };
	outerLugWidthMm: number;
	ligamentMm: number;
	sopTargetOuterLugWidthMm: number;
	lugMatchesSopTarget: boolean;
	ligamentMeetsDraftMin: boolean;
	noteVi: string;
};

export type PhysicalDimensionsReport = {
	profileId: string;
	profileRevision: string;
	approval: KeychainWorkshopProfile["approval"];
	mmPerUnit: number;
	finishedBoundsMm: BoundsMm & { includesLug: true; noteVi: string };
	artworkBoundsMm: BoundsMm & { source: "die-cut-art-bounds" | "frame-print-path"; noteVi: string };
	holeMetrics: HoleMetrics;
	borderMetrics: BorderMetrics;
	thicknessMm: number;
	sizeOutsideDraftRange: boolean;
	thicknessOutsideDraftList: boolean;
};

export type FaceImagePlacementMm = {
	faceRole: FaceRole;
	drawnWidthMm: number;
	drawnHeightMm: number;
	placementKind: "die-cut-image-bounds" | "die-cut-custom-cover" | "frame-cover";
	scale: number;
	rotationDeg: number;
};

export type EffectiveSourceDpiReport = {
	faceRole: FaceRole;
	naturalWidth: number;
	naturalHeight: number;
	drawnWidthMm: number;
	drawnHeightMm: number;
	dpiX: number;
	dpiY: number;
	effectiveDpi: number;
	limitingAxis: "x" | "y" | "equal";
	status: SourceDpiStatus;
	warnThresholdDpi: number;
	errorThresholdDpi: number;
	targetPrintDpi: number;
	noteVi: string;
};

type SvgBox = { minX: number; minY: number; maxX: number; maxY: number };

const PATH_TOKEN_RE = /[MmLlHhVvCcQqAaZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g;

function includePoint(box: SvgBox, x: number, y: number) {
	if (!Number.isFinite(x) || !Number.isFinite(y)) return;
	if (x < box.minX) box.minX = x;
	if (y < box.minY) box.minY = y;
	if (x > box.maxX) box.maxX = x;
	if (y > box.maxY) box.maxY = y;
}

function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number) {
	const u = 1 - t;
	return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

function quadAt(p0: number, p1: number, p2: number, t: number) {
	const u = 1 - t;
	return u * u * p0 + 2 * u * t * p1 + t * t * p2;
}

/** Sample SVG path bounds conservatively across M/L/H/V/C/Q/A/Z commands. */
export function estimateSvgPathBounds(pathData: string): SvgBox | null {
	const tokens = pathData.match(PATH_TOKEN_RE);
	if (!tokens || tokens.length === 0) return null;

	const box: SvgBox = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
	let i = 0;
	let cmd = "";
	let cx = 0;
	let cy = 0;
	let sx = 0;
	let sy = 0;

	const isCommand = (token: string) => /^[MmLlHhVvCcQqAaZz]$/.test(token);
	const readNum = () => {
		const raw = tokens[i++];
		return raw === undefined ? NaN : Number(raw);
	};

	while (i < tokens.length) {
		if (isCommand(tokens[i])) {
			cmd = tokens[i++];
		}
		if (!cmd) break;

		if (cmd === "Z" || cmd === "z") {
			cx = sx;
			cy = sy;
			cmd = "";
			continue;
		}
		if (cmd === "M" || cmd === "m") {
			const x = readNum();
			const y = readNum();
			if (!Number.isFinite(x) || !Number.isFinite(y)) break;
			cx = cmd === "m" ? cx + x : x;
			cy = cmd === "m" ? cy + y : y;
			sx = cx;
			sy = cy;
			includePoint(box, cx, cy);
			cmd = cmd === "m" ? "l" : "L";
			continue;
		}
		if (cmd === "L" || cmd === "l") {
			const x = readNum();
			const y = readNum();
			if (!Number.isFinite(x) || !Number.isFinite(y)) break;
			cx = cmd === "l" ? cx + x : x;
			cy = cmd === "l" ? cy + y : y;
			includePoint(box, cx, cy);
			continue;
		}
		if (cmd === "H" || cmd === "h") {
			const x = readNum();
			if (!Number.isFinite(x)) break;
			cx = cmd === "h" ? cx + x : x;
			includePoint(box, cx, cy);
			continue;
		}
		if (cmd === "V" || cmd === "v") {
			const y = readNum();
			if (!Number.isFinite(y)) break;
			cy = cmd === "v" ? cy + y : y;
			includePoint(box, cx, cy);
			continue;
		}
		if (cmd === "C" || cmd === "c") {
			const x1 = readNum();
			const y1 = readNum();
			const x2 = readNum();
			const y2 = readNum();
			const x = readNum();
			const y = readNum();
			if (![x1, y1, x2, y2, x, y].every(Number.isFinite)) break;
			const ax1 = cmd === "c" ? cx + x1 : x1;
			const ay1 = cmd === "c" ? cy + y1 : y1;
			const ax2 = cmd === "c" ? cx + x2 : x2;
			const ay2 = cmd === "c" ? cy + y2 : y2;
			const ax = cmd === "c" ? cx + x : x;
			const ay = cmd === "c" ? cy + y : y;
			for (let s = 1; s <= 12; s += 1) {
				const t = s / 12;
				includePoint(box, cubicAt(cx, ax1, ax2, ax, t), cubicAt(cy, ay1, ay2, ay, t));
			}
			cx = ax;
			cy = ay;
			continue;
		}
		if (cmd === "Q" || cmd === "q") {
			const x1 = readNum();
			const y1 = readNum();
			const x = readNum();
			const y = readNum();
			if (![x1, y1, x, y].every(Number.isFinite)) break;
			const ax1 = cmd === "q" ? cx + x1 : x1;
			const ay1 = cmd === "q" ? cy + y1 : y1;
			const ax = cmd === "q" ? cx + x : x;
			const ay = cmd === "q" ? cy + y : y;
			for (let s = 1; s <= 12; s += 1) {
				const t = s / 12;
				includePoint(box, quadAt(cx, ax1, ax, t), quadAt(cy, ay1, ay, t));
			}
			cx = ax;
			cy = ay;
			continue;
		}
		if (cmd === "A" || cmd === "a") {
			const rx = Math.abs(readNum());
			const ry = Math.abs(readNum());
			readNum(); // x-axis-rotation
			readNum(); // large-arc-flag
			readNum(); // sweep-flag
			const x = readNum();
			const y = readNum();
			if (![rx, ry, x, y].every(Number.isFinite)) break;
			const ax = cmd === "a" ? cx + x : x;
			const ay = cmd === "a" ? cy + y : y;
			// Handle horizontal/vertical semicircular arcs cleanly (e.g., frame circle/oval print paths)
			if (Math.abs(ax - cx) < 1e-3 && Math.abs(ay - cy) > 1e-3) {
				includePoint(box, cx - rx, (cy + ay) / 2);
				includePoint(box, cx + rx, (cy + ay) / 2);
			} else if (Math.abs(ay - cy) < 1e-3 && Math.abs(ax - cx) > 1e-3) {
				includePoint(box, (cx + ax) / 2, cy - ry);
				includePoint(box, (cx + ax) / 2, cy + ry);
			} else {
				const midX = (cx + ax) / 2;
				const midY = (cy + ay) / 2;
				includePoint(box, midX - rx / 2, midY - ry / 2);
				includePoint(box, midX + rx / 2, midY + ry / 2);
			}
			includePoint(box, ax, ay);
			cx = ax;
			cy = ay;
			continue;
		}
		break;
	}

	if (!Number.isFinite(box.minX) || !Number.isFinite(box.maxX)) return null;
	return box;
}

function parseFrameLugWidthUnits(cutPath: string): number {
	const arcMatch = cutPath.match(/V\s*[\d.]+\s*A\s*([\d.]+)\s+[\d.]+\s+0\s+0\s+1\s+([\d.]+)\s+[\d.]+/);
	if (arcMatch) {
		const rx = Number(arcMatch[1]);
		if (Number.isFinite(rx) && rx > 0) return rx * 2;
	}
	return 24;
}

/** Match render2d.ts border clamping and frame printScale formula without modifying geometry. */
export function getFramePrintScale(config: KeychainConfig): { cutBorderPx: number; printScale: number } {
	const cutBorderPx = Math.max(0, Math.min(80, config.cutBorderPx ?? 20));
	const printScale = config.shape.type === "die-cut" ? 1 : 1 + (20 - cutBorderPx) * 0.004;
	return { cutBorderPx, printScale };
}

/** Shared physical die-cut border in mm (0.5 mm min, 0.5 mm step, max 4.5 mm at 3 cm and 6.0 mm at 4–10 cm). */
export function getDieCutBorderMm(config: KeychainConfig): number {
	return getEffectiveDieCutBorderMm(config);
}

/**
 * Computes truthful physical dimensions in millimeters for the active frame or die-cut geometry
 * without altering earRadiusMm=5, frame-*.svg, or canonical KeychainConfig v1.
 */
export function computePhysicalDimensions(
	frame: FrameSvgData,
	config: KeychainConfig,
	profile: KeychainWorkshopProfile = DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
): PhysicalDimensionsReport {
	const [minX, minY, sourceWidth, sourceHeight] = frame.viewBox;
	const maxSource = Math.max(sourceWidth, sourceHeight, 1e-6);
	const mmPerUnit = (config.sizeCm * 10) / maxSource;
	const finishedWidthMm = sourceWidth * mmPerUnit;
	const finishedHeightMm = sourceHeight * mmPerUnit;
	const { cutBorderPx, printScale } = getFramePrintScale(config);

	const isDieCut = config.shape.type === "die-cut";
	const printBox = isDieCut ? null : estimateSvgPathBounds(frame.printPath);
	const artworkWidthMm =
		isDieCut && frame.artBoundsMm
			? frame.artBoundsMm.width
			: printBox
				? (printBox.maxX - printBox.minX) * printScale * mmPerUnit
				: finishedWidthMm;
	const artworkHeightMm =
		isDieCut && frame.artBoundsMm
			? frame.artBoundsMm.height
			: printBox
				? (printBox.maxY - printBox.minY) * printScale * mmPerUnit
				: finishedHeightMm;

	const holeDiameterMm = frame.hole.radiusMm * 2;
	const centerMm = {
		cx: (frame.hole.cx - minX) * mmPerUnit,
		cy: (frame.hole.cy - minY) * mmPerUnit,
	};

	const outerLugWidthMm = isDieCut
		? frame.lugRadiusMm
			? frame.lugRadiusMm * 2
			: Math.max(holeDiameterMm, centerMm.cy * 2)
		: parseFrameLugWidthUnits(frame.cutPath) * mmPerUnit;
	const ligamentMm = (outerLugWidthMm - holeDiameterMm) / 2;
	const lugMatchesSopTarget = Math.abs(outerLugWidthMm - profile.sopTargetOuterLugWidthMm) <= 0.5;
	const ligamentMeetsDraftMin = ligamentMm >= profile.minLigamentMm;

	const holeNoteVi = isDieCut
		? `Lỗ Ø${holeDiameterMm.toFixed(1)} mm. Tai cắt theo ảnh nháp Ø${outerLugWidthMm.toFixed(1)} mm (bán kính tai ${(outerLugWidthMm / 2).toFixed(1)} mm, thành tai danh nghĩa ~${ligamentMm.toFixed(1)} mm), đối chiếu SOP dự kiến ${profile.sopTargetOuterLugWidthMm} mm (chưa duyệt xưởng — chờ chốt B04/B12).`
		: `Lỗ Ø${holeDiameterMm.toFixed(1)} mm. Tai khung scale theo size hiện rộng ~${outerLugWidthMm.toFixed(1)} mm (thành tai ~${ligamentMm.toFixed(1)} mm), đối chiếu SOP dự kiến ${profile.sopTargetOuterLugWidthMm} mm (chờ chốt B04/B12).`;

	const effectiveDieCutBorderMm =
		isDieCut && frame.borderMm !== undefined ? frame.borderMm : getDieCutBorderMm(config);
	const borderMetrics: BorderMetrics = isDieCut
		? {
				kind: "die-cut-mm",
				borderMm: effectiveDieCutBorderMm,
				cutBorderPx,
				recommendedRangeMm: { ...profile.recommendedClearBorderMm },
				noteVi: `Viền cắt theo ảnh: ${effectiveDieCutBorderMm.toFixed(1)} mm (bước 0.5 mm, mặc định 2.0 mm; khuyến nghị nháp ${profile.recommendedClearBorderMm.min}–${profile.recommendedClearBorderMm.max} mm — chờ chốt B03).`,
		  }
		: {
				kind: "frame-scale-px",
				cutBorderPx,
				printScale,
				noteVi: `Khung cố định chỉnh vùng in bằng cutBorderPx = ${Math.round(cutBorderPx)} px (tỉ lệ vùng in ×${printScale.toFixed(3)}). Không quy đổi sang mm cố định.`,
		  };

	const sizeOutsideDraftRange =
		finishedWidthMm < profile.supportedSizeRangeMm.min - 0.1 &&
		finishedHeightMm < profile.supportedSizeRangeMm.min - 0.1
			? true
			: Math.max(finishedWidthMm, finishedHeightMm) > profile.supportedSizeRangeMm.max + 0.1 ||
				Math.max(finishedWidthMm, finishedHeightMm) < profile.supportedSizeRangeMm.min - 0.1;

	return {
		profileId: profile.id,
		profileRevision: profile.revision,
		approval: profile.approval,
		mmPerUnit,
		finishedBoundsMm: {
			widthMm: finishedWidthMm,
			heightMm: finishedHeightMm,
			includesLug: true,
			noteVi: "Đã tính cả tai treo (cạnh dài = sizeCm × 10 mm). Chưa chốt quy ước kích thước bán hàng B02.",
		},
		artworkBoundsMm: {
			widthMm: artworkWidthMm,
			heightMm: artworkHeightMm,
			source: isDieCut && frame.artBoundsMm ? "die-cut-art-bounds" : "frame-print-path",
			noteVi: isDieCut
				? "Khung bao artwork bên trong viền cắt theo ảnh."
				: `Khung bao vùng in của SVG khung sau tỉ lệ ×${printScale.toFixed(3)}.`,
		},
		holeMetrics: {
			diameterMm: holeDiameterMm,
			centerMm,
			outerLugWidthMm,
			ligamentMm,
			sopTargetOuterLugWidthMm: profile.sopTargetOuterLugWidthMm,
			lugMatchesSopTarget,
			ligamentMeetsDraftMin,
			noteVi: holeNoteVi,
		},
		borderMetrics,
		thicknessMm: config.material.thicknessMm,
		sizeOutsideDraftRange,
		thicknessOutsideDraftList: !profile.supportedThicknessMm.includes(config.material.thicknessMm),
	};
}

/**
 * Mirrors render2d.ts artwork draw size in physical millimeters including active transform.scale.
 */
export function computeFaceImagePlacementMm(
	frame: FrameSvgData,
	config: KeychainConfig,
	naturalSize: NaturalImageSize,
	faceRole: FaceRole,
): FaceImagePlacementMm {
	const [, minY, sourceWidth, sourceHeight] = frame.viewBox;
	const mmPerUnit = (config.sizeCm * 10) / Math.max(sourceWidth, sourceHeight, 1e-6);
	const isCustomBack = faceRole === "backCustom";
	const face = isCustomBack ? config.backCustom : config.front;
	const transform = face?.transform || config.front.transform;
	const scale = Math.max(0.01, transform.scale || 1);
	const isDieCut = config.shape.type === "die-cut";
	const artBounds = isDieCut ? frame.artBoundsMm : undefined;
	const frontPlacement = isDieCut && !isCustomBack ? frame.frontPlacementMm : undefined;
	const imageBounds = isDieCut && !isCustomBack ? frame.imageBoundsMm : undefined;

	if (frontPlacement) {
		return {
			faceRole,
			drawnWidthMm: frontPlacement.drawnWidthMm,
			drawnHeightMm: frontPlacement.drawnHeightMm,
			placementKind: "die-cut-image-bounds",
			scale: 1,
			rotationDeg: frontPlacement.rotation,
		};
	}

	if (imageBounds) {
		return {
			faceRole,
			drawnWidthMm: imageBounds.width * scale,
			drawnHeightMm: imageBounds.height * scale,
			placementKind: "die-cut-image-bounds",
			scale,
			rotationDeg: transform.rotation || 0,
		};
	}

	const dieCutBodyTop = minY + frame.hole.cy;
	const dieCutBodyHeight = Math.max(1, minY + sourceHeight - dieCutBodyTop);
	const safeW = Math.max(1, naturalSize.width);
	const safeH = Math.max(1, naturalSize.height);

	const fitUnits =
		isCustomBack && isDieCut
			? Math.max(
					(artBounds ? artBounds.width : sourceWidth) / safeW,
					(artBounds ? artBounds.height : dieCutBodyHeight) / safeH,
			  )
			: artBounds
				? Math.min(artBounds.width / safeW, artBounds.height / safeH)
				: isDieCut
					? Math.max(sourceWidth / safeW, dieCutBodyHeight / safeH)
					: Math.max((sourceWidth * 0.72) / safeW, (sourceHeight * 0.72) / safeH);

	const drawnWidthMm = safeW * fitUnits * scale * mmPerUnit;
	const drawnHeightMm = safeH * fitUnits * scale * mmPerUnit;

	return {
		faceRole,
		drawnWidthMm,
		drawnHeightMm,
		placementKind: isDieCut ? "die-cut-custom-cover" : "frame-cover",
		scale,
		rotationDeg: transform.rotation || 0,
	};
}

/**
 * Computes effective source DPI from decoded natural pixels and active millimeter print size.
 * Higher transform.scale spreads the same source pixels across more mm, reducing effective DPI.
 */
export function computeEffectiveSourceDpi(
	frame: FrameSvgData,
	config: KeychainConfig,
	naturalSize: NaturalImageSize,
	faceRole: FaceRole,
	profile: KeychainWorkshopProfile = DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
): EffectiveSourceDpiReport | null {
	const naturalWidth = Math.round(naturalSize.width);
	const naturalHeight = Math.round(naturalSize.height);
	if (!Number.isFinite(naturalWidth) || !Number.isFinite(naturalHeight) || naturalWidth <= 0 || naturalHeight <= 0) {
		return null;
	}

	const placement = computeFaceImagePlacementMm(frame, config, { width: naturalWidth, height: naturalHeight }, faceRole);
	const dpiX = (naturalWidth * 25.4) / Math.max(0.01, placement.drawnWidthMm);
	const dpiY = (naturalHeight * 25.4) / Math.max(0.01, placement.drawnHeightMm);
	const effectiveDpi = Math.floor(Math.min(dpiX, dpiY));
	const limitingAxis: "x" | "y" | "equal" =
		Math.abs(dpiX - dpiY) < 0.5 ? "equal" : dpiX < dpiY ? "x" : "y";

	const status: SourceDpiStatus =
		effectiveDpi < profile.errorSourceDpi
			? "error"
			: effectiveDpi < profile.warnSourceDpi
				? "warning"
				: "ok";

	const statusNote =
		status === "error"
			? `Thấp hơn ngưỡng lỗi nháp (${profile.errorSourceDpi} DPI). Phóng lớn khi xuất PNG (upsampling) không làm ảnh nguồn nét hơn.`
			: status === "warning"
				? `Nằm trong mức cảnh báo nháp (${profile.errorSourceDpi}–${profile.warnSourceDpi - 1} DPI; đích in tham khảo ${profile.printTargetDpi} DPI).`
				: `Đạt mức tham khảo nháp (>= ${profile.warnSourceDpi} DPI; chưa phải xác nhận máy in B05).`;

	return {
		faceRole,
		naturalWidth,
		naturalHeight,
		drawnWidthMm: placement.drawnWidthMm,
		drawnHeightMm: placement.drawnHeightMm,
		dpiX,
		dpiY,
		effectiveDpi,
		limitingAxis,
		status,
		warnThresholdDpi: profile.warnSourceDpi,
		errorThresholdDpi: profile.errorSourceDpi,
		targetPrintDpi: profile.printTargetDpi,
		noteVi: statusNote,
	};
}
