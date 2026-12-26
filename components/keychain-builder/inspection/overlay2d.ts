import type { FrameSvgData } from "../geometry/frameSvg";
import { computeKeychain2dLayout, type RenderSide } from "../render/render2d";
import type { KeychainConfig } from "../types";
import type { ComputedWhiteMaskBundle } from "./whiteMask";

export type TechnicalOverlayLayers = {
	cutPath: boolean;
	hole: boolean;
	whiteMask: boolean;
	orientation: boolean;
};

export const DEFAULT_TECHNICAL_OVERLAY_LAYERS: TechnicalOverlayLayers = {
	cutPath: true,
	hole: true,
	whiteMask: false,
	orientation: true,
};

/** High-contrast inspection palette tuned for WCAG AA >= 4.5:1 across Dark, Neutral, and Light backdrops. */
export const TECHNICAL_OVERLAY_PALETTE = {
	chipBg: "rgba(16, 17, 22, 0.92)",
	chipBorder: "#687082",
	chipText: "#f4f5f8",
	cutHalo: "#101116",
	cutStroke: "#ff453a",
	holeHalo: "#101116",
	holeStroke: "#ffd60a",
	holeCollisionStroke: "#ff6b2b",
	whiteMaskFillRgb: [0, 209, 255] as const,
	whiteMaskOpaqueAlpha: 0.34,
	whiteMaskSemiAlpha: 0.22,
	whiteMaskHatchStroke: "rgba(16, 17, 22, 0.55)",
	whiteMaskEdgeStroke: "#00d1ff",
} as const;

type Rgb = readonly [number, number, number];

function parseHexOrRgba(color: string): [number, number, number, number] {
	const hex = color.trim().match(/^#([0-9a-f]{6})$/i);
	if (hex) {
		const num = parseInt(hex[1], 16);
		return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 1];
	}
	const rgba = color.trim().match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
	if (rgba) {
		return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), rgba[4] === undefined ? 1 : Number(rgba[4])];
	}
	return [0, 0, 0, 1];
}

export function blendColorOverBackground(fgColor: string, bgColor: string): Rgb {
	const [fr, fg, fb, fa] = parseHexOrRgba(fgColor);
	const [br, bg, bb] = parseHexOrRgba(bgColor);
	return [
		fr * fa + br * (1 - fa),
		fg * fa + bg * (1 - fa),
		fb * fa + bb * (1 - fa),
	];
}

export function relativeLuminance([r, g, b]: Rgb): number {
	const channel = (v: number) => {
		const s = v / 255;
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function getContrastRatio(fgColor: string, bgColor: string): number {
	const fg = blendColorOverBackground(fgColor, bgColor);
	const bg = blendColorOverBackground(bgColor, "#000000");
	const l1 = relativeLuminance(fg);
	const l2 = relativeLuminance(bg);
	return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function getOrientationChipText(view: RenderSide, config: KeychainConfig): string {
	if (view === "front") {
		return "Mặt trước · Chiều đọc thuận";
	}
	const effectiveBackMode = config.acrylicId !== "clear" ? "material" : config.backMode;
	switch (effectiveBackMode) {
		case "custom":
			return "Mặt sau · Ảnh riêng (chờ chốt B07/B09)";
		case "mirror-front":
			return "Mặt sau · Đối xứng mặt trước (nháp)";
		case "through-acrylic":
			return "Mặt sau · Nhìn xuyên mica (nháp)";
		case "white":
			return "Mặt sau · Phủ trắng (lỗ Ø4 mm trừ mực)";
		case "material":
			return "Mặt sau · Màu mica đặc (không in)";
	}
}

export function createWhiteMaskPatternCanvas(
	bundle: ComputedWhiteMaskBundle,
): HTMLCanvasElement | null {
	if (typeof document === "undefined") return null;
	const { analysis } = bundle;
	const maskCanvas = document.createElement("canvas");
	maskCanvas.width = analysis.width;
	maskCanvas.height = analysis.height;
	const ctx = maskCanvas.getContext("2d");
	if (!ctx) return null;

	const imageData = ctx.createImageData(analysis.width, analysis.height);
	const out = imageData.data;
	const [mr, mg, mb] = TECHNICAL_OVERLAY_PALETTE.whiteMaskFillRgb;
	const opaqueA = Math.round(TECHNICAL_OVERLAY_PALETTE.whiteMaskOpaqueAlpha * 255);
	const semiA = Math.round(TECHNICAL_OVERLAY_PALETTE.whiteMaskSemiAlpha * 255);

	for (let i = 0; i < analysis.maskAlpha.length; i += 1) {
		const m = analysis.maskAlpha[i];
		if (!m) continue;
		const offset = i * 4;
		// Diagonal hatch pattern baked into pixels so white mask is distinguishable without color alone.
		const x = i % analysis.width;
		const y = Math.floor(i / analysis.width);
		const isHatch = ((x + y) % 10) < 2;
		if (isHatch) {
			out[offset] = 16;
			out[offset + 1] = 17;
			out[offset + 2] = 22;
			out[offset + 3] = Math.round(m >= 200 ? 155 : 105);
		} else {
			out[offset] = mr;
			out[offset + 1] = mg;
			out[offset + 2] = mb;
			out[offset + 3] = m >= 200 ? opaqueA : semiA;
		}
	}
	ctx.putImageData(imageData, 0, 0);
	return maskCanvas;
}

/**
 * Draw 2D technical inspection overlays pixel-aligned with renderKeychain2d
 * via the shared read-only computeKeychain2dLayout helper.
 */
export function drawTechnicalOverlay2d(
	ctx: CanvasRenderingContext2D,
	canvasWidth: number,
	canvasHeight: number,
	frame: FrameSvgData,
	config: KeychainConfig,
	ringMetrics: { width: number; height: number; hasConnectors?: boolean } | undefined,
	layers: TechnicalOverlayLayers,
	options?: {
		whiteMask?: ComputedWhiteMaskBundle | null;
		dpr?: number;
		view?: RenderSide;
	},
) {
	ctx.clearRect(0, 0, canvasWidth, canvasHeight);
	const dpr = Math.max(1, options?.dpr ?? 1);
	const side: RenderSide = options?.view ?? "front";
	const inset = Math.min(24, canvasWidth * 0.06, canvasHeight * 0.06);
	const layout = computeKeychain2dLayout(canvasWidth, canvasHeight, frame, config, ringMetrics, {
		isTexture: false,
		inset,
		side,
	});
	const { minX, sourceWidth, frameX, frameY, pxPerUnit, mmPerUnit, holeX, holeY } = layout;
	const reflectRear2d = side === "back" && config.shape.type === "die-cut";
	const midX = minX + sourceWidth / 2;

	// 1. Draft White-Mask overlay (cyan + diagonal hatch, hole excluded)
	if (layers.whiteMask && options?.whiteMask && options.whiteMask.analysis.mode !== "no-ink") {
		const { analysis, analysisFrame } = options.whiteMask;
		const patternCanvas = createWhiteMaskPatternCanvas(options.whiteMask);
		if (patternCanvas) {
			try {
				const scaleX = pxPerUnit / Math.max(1e-6, analysisFrame.pxPerUnit);
				const scaleY = scaleX;
				const dx = frameX - analysisFrame.frameX * scaleX;
				const dy = frameY - analysisFrame.frameY * scaleY;
				ctx.save();
				ctx.drawImage(patternCanvas, dx, dy, analysis.width * scaleX, analysis.height * scaleY);
				ctx.restore();
			} finally {
				patternCanvas.width = 0;
				patternCanvas.height = 0;
			}
		}
	}

	// 2. Cut Path overlay (double-stroke dark halo + dashed red for high contrast on all 3 backdrops)
	if (layers.cutPath) {
		ctx.save();
		ctx.translate(frameX, frameY);
		ctx.scale(pxPerUnit, pxPerUnit);
		if (reflectRear2d) {
			ctx.translate(midX, 0);
			ctx.scale(-1, 1);
			ctx.translate(-midX, 0);
		}
		const cut = new Path2D(frame.cutPath);
		ctx.lineJoin = "round";
		ctx.lineCap = "round";
		ctx.strokeStyle = TECHNICAL_OVERLAY_PALETTE.cutHalo;
		ctx.lineWidth = (3.6 * dpr) / pxPerUnit;
		ctx.stroke(cut);
		ctx.setLineDash([(7 * dpr) / pxPerUnit, (4 * dpr) / pxPerUnit]);
		ctx.strokeStyle = TECHNICAL_OVERLAY_PALETTE.cutStroke;
		ctx.lineWidth = (1.9 * dpr) / pxPerUnit;
		ctx.stroke(cut);
		ctx.restore();
	}

	// 3. Hole Ø4 mm & crosshair overlay (callout placed strictly off the top ring/chain axis)
	if (layers.hole) {
		const holeRadiusPx = (frame.hole.radiusMm / mmPerUnit) * pxPerUnit;
		const hasCollision = Boolean(options?.whiteMask?.analysis.holeArtCollision);
		const ringStroke = hasCollision
			? TECHNICAL_OVERLAY_PALETTE.holeCollisionStroke
			: TECHNICAL_OVERLAY_PALETTE.holeStroke;

		ctx.save();
		ctx.beginPath();
		ctx.arc(holeX, holeY, holeRadiusPx, 0, Math.PI * 2);
		ctx.strokeStyle = TECHNICAL_OVERLAY_PALETTE.holeHalo;
		ctx.lineWidth = 3.8 * dpr;
		ctx.stroke();

		ctx.beginPath();
		ctx.arc(holeX, holeY, holeRadiusPx, 0, Math.PI * 2);
		ctx.strokeStyle = ringStroke;
		ctx.lineWidth = 2 * dpr;
		ctx.stroke();

		// Crosshair extending slightly past hole edge
		const arm = Math.max(holeRadiusPx + 5 * dpr, 9 * dpr);
		ctx.beginPath();
		ctx.moveTo(holeX - arm, holeY);
		ctx.lineTo(holeX + arm, holeY);
		ctx.moveTo(holeX, holeY - arm);
		ctx.lineTo(holeX, holeY + arm);
		ctx.strokeStyle = TECHNICAL_OVERLAY_PALETTE.holeHalo;
		ctx.lineWidth = 2.6 * dpr;
		ctx.stroke();

		ctx.beginPath();
		ctx.moveTo(holeX - arm, holeY);
		ctx.lineTo(holeX + arm, holeY);
		ctx.moveTo(holeX, holeY - arm);
		ctx.lineTo(holeX, holeY + arm);
		ctx.strokeStyle = ringStroke;
		ctx.lineWidth = 1.2 * dpr;
		ctx.stroke();

		// Side callout badge (placed right of hole, well clear of top vertical hardware axis)
		const label = hasCollision ? "Lỗ Ø4 mm !" : "Lỗ Ø4 mm";
		const fontSize = Math.round(10.5 * dpr);
		ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
		const textW = ctx.measureText(label).width;
		const padX = 6 * dpr;
		const pillW = textW + padX * 2;
		const pillH = 18 * dpr;
		const rightRoom = canvasWidth - (holeX + holeRadiusPx + 8 * dpr);
		const placeRight = rightRoom >= pillW + 4 * dpr;
		const pillX = placeRight
			? holeX + holeRadiusPx + 10 * dpr
			: Math.max(6 * dpr, holeX - holeRadiusPx - 10 * dpr - pillW);
		const pillY = Math.max(6 * dpr, holeY - pillH / 2);

		// Leader line
		const leaderStartX = placeRight ? holeX + holeRadiusPx : holeX - holeRadiusPx;
		const leaderEndX = placeRight ? pillX : pillX + pillW;
		ctx.beginPath();
		ctx.moveTo(leaderStartX, holeY);
		ctx.lineTo(leaderEndX, pillY + pillH / 2);
		ctx.strokeStyle = TECHNICAL_OVERLAY_PALETTE.holeHalo;
		ctx.lineWidth = 2.4 * dpr;
		ctx.stroke();
		ctx.beginPath();
		ctx.moveTo(leaderStartX, holeY);
		ctx.lineTo(leaderEndX, pillY + pillH / 2);
		ctx.strokeStyle = ringStroke;
		ctx.lineWidth = 1.1 * dpr;
		ctx.stroke();

		// High-contrast rounded pill
		const radius = 5 * dpr;
		ctx.beginPath();
		if (typeof ctx.roundRect === "function") {
			ctx.roundRect(pillX, pillY, pillW, pillH, radius);
		} else {
			ctx.rect(pillX, pillY, pillW, pillH);
		}
		ctx.fillStyle = TECHNICAL_OVERLAY_PALETTE.chipBg;
		ctx.fill();
		ctx.strokeStyle = ringStroke;
		ctx.lineWidth = 1.2 * dpr;
		ctx.stroke();

		ctx.fillStyle = TECHNICAL_OVERLAY_PALETTE.chipText;
		ctx.textBaseline = "middle";
		ctx.fillText(label, pillX + padX, pillY + pillH / 2 + 0.5 * dpr);
		ctx.restore();
	}
}
