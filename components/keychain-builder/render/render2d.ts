import type { FrameSvgData } from "../geometry/frameSvg";
import type { KeychainConfig } from "../types";
import { get3dBackTextureOrientation, type BackTextureOrientation } from "../preview/stageView";

export type RenderSide = "front" | "back";
export type ConnectorAssets = {
	ring1Front: CanvasImageSource; ring1Back: CanvasImageSource;
	ring2Front: CanvasImageSource; ring2Back: CanvasImageSource;
	ring3Front: CanvasImageSource; ring3Back: CanvasImageSource;
	tailFront: CanvasImageSource; tailBack: CanvasImageSource;
};

const CLASSIC_CHAIN_LAYOUT = {
	head: { x: 0, y: 38, width: 431, height: 536 },
	ring1Front: { x: 216, y: 525, width: 72, height: 136 }, ring1Back: { x: 148, y: 525, width: 68, height: 136 },
	ring2Front: { x: 163, y: 611, width: 55, height: 166 }, ring2Back: { x: 218, y: 611, width: 55, height: 166 },
	ring3Front: { x: 215, y: 698, width: 80, height: 195 }, ring3Back: { x: 135, y: 698, width: 80, height: 195 },
	tail: { x: 127, y: 882, width: 175, height: 223 },
} as const;
const CHAIN_HOLE = { x: 215, y: 1097.5 };
const CLASSIC_LEAD_PER_WIDTH = (CHAIN_HOLE.y - CLASSIC_CHAIN_LAYOUT.head.y) / CLASSIC_CHAIN_LAYOUT.head.width;
const MAX_RING_WIDTH_RATIO = 0.3;
const MAX_RING_LEAD_RATIO = 0.5;

export function getScaledRingWidth(frameWidth: number, frameHeight: number, leadPerWidth: number) {
	return Math.min(frameWidth * MAX_RING_WIDTH_RATIO, frameHeight * MAX_RING_LEAD_RATIO / Math.max(leadPerWidth, Number.EPSILON));
}

export type Keychain2dLayout = {
	minX: number;
	minY: number;
	sourceWidth: number;
	sourceHeight: number;
	mmPerUnit: number;
	useClassicChain: boolean;
	leadPerWidth: number;
	ringWidthUnits: number;
	connectorLead: number;
	bodyBelowHole: number;
	sceneUnits: number;
	inset: number;
	effectiveInset: number;
	pxPerUnit: number;
	sceneHeight: number;
	sceneTop: number;
	frameX: number;
	frameY: number;
	holeX: number;
	holeY: number;
	ringWidth: number;
	ringScale: number;
};

/** Pure read-only 2D assembly projection shared by renderKeychain2d and technical overlays. */
export function computeKeychain2dLayout(
	canvasWidth: number,
	canvasHeight: number,
	frame: FrameSvgData,
	config: KeychainConfig,
	ringMetrics?: { width: number; height: number; hasConnectors?: boolean },
	options?: { isTexture?: boolean; inset?: number; side?: RenderSide },
): Keychain2dLayout {
	const [minX, minY, sourceWidth, sourceHeight] = frame.viewBox;
	const mmPerUnit = (config.sizeCm * 10) / Math.max(sourceWidth, sourceHeight);
	const reflectRear2d =
		options?.side === "back" && config.shape.type === "die-cut" && !options?.isTexture;
	const midX = minX + sourceWidth / 2;
	const effectiveHoleCx = reflectRear2d ? 2 * midX - frame.hole.cx : frame.hole.cx;
	const hasRing = Boolean(ringMetrics && ringMetrics.width > 0 && ringMetrics.height > 0);
	const useClassicChain = Boolean(hasRing && config.ringId === "ring-01" && ringMetrics?.hasConnectors);
	const leadPerWidth = useClassicChain
		? CLASSIC_LEAD_PER_WIDTH
		: hasRing && ringMetrics
			? (ringMetrics.height / ringMetrics.width) * 0.94
			: 0;
	const ringWidthUnits = hasRing ? getScaledRingWidth(sourceWidth, sourceHeight, leadPerWidth) : 0;
	const connectorLead = hasRing ? ringWidthUnits * leadPerWidth : frame.hole.cy - minY;
	const bodyBelowHole = minY + sourceHeight - frame.hole.cy;
	const sceneUnits = Math.max(1, connectorLead + bodyBelowHole);
	const inset = options?.inset ?? Math.min(24, canvasWidth * 0.06, canvasHeight * 0.06);
	const effectiveInset = options?.isTexture ? 0 : inset;
	const pxPerUnit = Math.max(
		0.01,
		Math.min((canvasWidth - effectiveInset * 2) / sourceWidth, (canvasHeight - effectiveInset * 2) / sceneUnits),
	);
	const sceneHeight = sceneUnits * pxPerUnit;
	const sceneTop = (canvasHeight - sceneHeight) / 2;
	const frameX = (canvasWidth - sourceWidth * pxPerUnit) / 2 - minX * pxPerUnit;
	const holeX = frameX + effectiveHoleCx * pxPerUnit;
	const holeY = sceneTop + connectorLead * pxPerUnit;
	const frameY = holeY - frame.hole.cy * pxPerUnit;
	const ringWidth = ringWidthUnits * pxPerUnit;
	const ringScale = hasRing ? ringWidth / CLASSIC_CHAIN_LAYOUT.head.width : 0;
	return {
		minX,
		minY,
		sourceWidth,
		sourceHeight,
		mmPerUnit,
		useClassicChain,
		leadPerWidth,
		ringWidthUnits,
		connectorLead,
		bodyBelowHole,
		sceneUnits,
		inset,
		effectiveInset,
		pxPerUnit,
		sceneHeight,
		sceneTop,
		frameX,
		frameY,
		holeX,
		holeY,
		ringWidth,
		ringScale,
	};
}

/** Render the acrylic charm and its hardware as one fitted assembly. */
export async function renderKeychain2d(
	canvas: HTMLCanvasElement, frame: FrameSvgData, config: KeychainConfig,
	image?: CanvasImageSource, side: RenderSide = "front", ring?: CanvasImageSource,
	connectors?: ConnectorAssets,
	options?: { isTexture?: boolean; backOrientation?: BackTextureOrientation },
) {
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Thiết bị không hỗ trợ Canvas 2D");
	const source = ring as (CanvasImageSource & { width: number; height: number }) | undefined;
	const inset = Math.min(24, canvas.width * 0.06, canvas.height * 0.06);
	const layout = computeKeychain2dLayout(
		canvas.width,
		canvas.height,
		frame,
		config,
		source ? { width: source.width, height: source.height, hasConnectors: Boolean(connectors) } : undefined,
		{ isTexture: options?.isTexture, inset, side },
	);
	const { minX, minY, sourceWidth, sourceHeight, mmPerUnit, useClassicChain, pxPerUnit, frameX, frameY, holeX, holeY, ringWidth, ringScale } = layout;
	const reflectRear2d = side === "back" && config.shape.type === "die-cut" && !options?.isTexture;
	const midX = minX + sourceWidth / 2;
	const bufferScale = canvas.width / Math.max(1, canvas.clientWidth || canvas.width);
	canvas.dataset.frameMaxSize = String(pxPerUnit * Math.max(sourceWidth, sourceHeight) / bufferScale);
	const drawReferenceLayer = (asset: CanvasImageSource, box: { x: number; y: number; width: number; height: number }, originX: number, originY: number) => {
		ctx.drawImage(asset, originX + box.x * ringScale, originY + box.y * ringScale, box.width * ringScale, box.height * ringScale);
	};
	ctx.clearRect(0, 0, canvas.width, canvas.height);
	if (source) {
		if (useClassicChain && connectors) {
			const originX = holeX - CHAIN_HOLE.x * ringScale;
			const originY = holeY - CHAIN_HOLE.y * ringScale;
			drawReferenceLayer(connectors.ring1Front, CLASSIC_CHAIN_LAYOUT.ring1Front, originX, originY);
			drawReferenceLayer(ring, CLASSIC_CHAIN_LAYOUT.head, originX, originY);
			drawReferenceLayer(connectors.ring2Front, CLASSIC_CHAIN_LAYOUT.ring2Front, originX, originY);
			drawReferenceLayer(connectors.ring1Back, CLASSIC_CHAIN_LAYOUT.ring1Back, originX, originY);
			drawReferenceLayer(connectors.ring3Front, CLASSIC_CHAIN_LAYOUT.ring3Front, originX, originY);
			drawReferenceLayer(connectors.ring2Back, CLASSIC_CHAIN_LAYOUT.ring2Back, originX, originY);
			drawReferenceLayer(connectors.ring3Back, CLASSIC_CHAIN_LAYOUT.ring3Back, originX, originY);
			drawReferenceLayer(connectors.tailBack, CLASSIC_CHAIN_LAYOUT.tail, originX, originY);
		} else {
			const ringHeight = ringWidth * source.height / source.width;
			const attachmentY = ringHeight * 0.94;
			ctx.drawImage(source, holeX - ringWidth / 2, holeY - attachmentY, ringWidth, ringHeight);
		}
	}
	ctx.save();
	ctx.translate(frameX, frameY);
	ctx.scale(pxPerUnit, pxPerUnit);
	if (reflectRear2d) {
		ctx.translate(midX, 0);
		ctx.scale(-1, 1);
		ctx.translate(-midX, 0);
	}
	const cut = new Path2D(frame.cutPath);
	const print = new Path2D(frame.printPath);
	const acrylicColor = config.acrylicId === "clear" ? "rgba(183,220,240,0.28)" : config.acrylicId;
	ctx.fillStyle = acrylicColor;
	ctx.fill(cut);
	let renderImage = image;
	let mirror = false;
	const backTextureOrientation =
		side === "back" && options?.isTexture
			? options.backOrientation ??
				get3dBackTextureOrientation(config.acrylicId === "clear" ? config.backMode : "material")
			: null;
	if (side === "back") {
		if (config.backMode === "white") { ctx.fillStyle = "#fff"; ctx.fill(cut); }
		if (config.backMode === "material") { ctx.fillStyle = acrylicColor; ctx.fill(cut); }
		if (config.backMode === "through-acrylic" || config.backMode === "mirror-front") {
			// When reflectRear2d is active, the frame reflection already reverses the front artwork once with the outline.
			mirror = !reflectRear2d && backTextureOrientation !== "match-front-unmirrored";
		}
		if (config.backMode === "custom") renderImage = image;
		if (config.backMode === "material") renderImage = undefined;
	}
	if (backTextureOrientation === "solid-fill") {
		mirror = false;
		if (config.acrylicId !== "clear") renderImage = undefined;
	}
	const canRenderImage = side === "front" || config.backMode === "through-acrylic" || config.backMode === "mirror-front" || config.backMode === "custom";
	if (canRenderImage && renderImage) {
		ctx.save();
		ctx.clip(cut);
		const borderPx = Math.max(0, Math.min(80, config.cutBorderPx ?? 20));
		const printScale = config.shape.type === "die-cut" ? 1 : 1 + (20 - borderPx) * 0.004;
		const printCenterX = minX + sourceWidth / 2;
		const printCenterY = minY + sourceHeight / 2;
		ctx.translate(printCenterX, printCenterY);
		ctx.scale(printScale, printScale);
		ctx.translate(-printCenterX, -printCenterY);
		ctx.clip(print);
		ctx.translate(printCenterX, printCenterY);
		ctx.scale(1 / printScale, 1 / printScale);
		ctx.translate(-printCenterX, -printCenterY);
		if (renderImage) {
			const isCustomBack = side === "back" && config.backMode === "custom";
			const face = isCustomBack ? config.backCustom : config.front;
			const transform = face?.transform || config.front.transform;
			const art = renderImage as CanvasImageSource & { width: number; height: number };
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
				// Apply orientation strictly once using the exact physical pivot and unstretched drawn dimensions.
				// Rear 2D reflection (reflectRear2d) already mirrors the entire frame around midX;
				// 3D rear texture uses match-front-unmirrored so frontPlacement aligns pixel-for-pixel.
				ctx.translate(frontPlacement.pivotXMm, frontPlacement.pivotYMm);
				ctx.rotate((frontPlacement.rotation * Math.PI) / 180);
				ctx.scale(frontPlacement.flipX ? -1 : 1, 1);
				ctx.drawImage(
					art,
					-frontPlacement.drawnWidthMm / 2,
					-frontPlacement.drawnHeightMm / 2,
					frontPlacement.drawnWidthMm,
					frontPlacement.drawnHeightMm,
				);
			} else if (backTextureOrientation === "mirror-before-transform") {
				ctx.translate(baseCenterX, baseCenterY);
				ctx.scale(-1, 1);
				ctx.translate(transform.xMm / mmPerUnit, transform.yMm / mmPerUnit);
				ctx.rotate((transform.rotation * Math.PI) / 180);
				ctx.scale(transform.scale * (transform.flipX ? -1 : 1), transform.scale);
				const fit = isCustomBack && config.shape.type === "die-cut"
					? Math.max(
							(artBounds ? artBounds.width : sourceWidth) / art.width,
							(artBounds ? artBounds.height : dieCutBodyHeight) / art.height
						)
					: artBounds
						? Math.min(artBounds.width / art.width, artBounds.height / art.height)
						: config.shape.type === "die-cut"
							? Math.max(sourceWidth / art.width, dieCutBodyHeight / art.height)
							: Math.max(sourceWidth * 0.72 / art.width, sourceHeight * 0.72 / art.height);
				ctx.drawImage(art, -art.width * fit / 2, -art.height * fit / 2, art.width * fit, art.height * fit);
			} else if (reflectRear2d && isCustomBack) {
				// Compensate rear die-cut frame reflection so custom back text reads forward and drags/rotates naturally.
				ctx.translate(midX, 0);
				ctx.scale(-1, 1);
				ctx.translate(-midX, 0);
				const reflectedCenterX = 2 * midX - baseCenterX;
				ctx.translate(reflectedCenterX + transform.xMm / mmPerUnit, baseCenterY + transform.yMm / mmPerUnit);
				ctx.rotate((transform.rotation * Math.PI) / 180);
				ctx.scale(transform.scale * (transform.flipX ? -1 : 1), transform.scale);
				const fit = Math.max(
					(artBounds ? artBounds.width : sourceWidth) / art.width,
					(artBounds ? artBounds.height : dieCutBodyHeight) / art.height,
				);
				ctx.drawImage(art, -art.width * fit / 2, -art.height * fit / 2, art.width * fit, art.height * fit);
			} else {
				const centerX = baseCenterX + transform.xMm / mmPerUnit;
				const centerY = baseCenterY + transform.yMm / mmPerUnit;
				ctx.translate(centerX, centerY);
				ctx.rotate((transform.rotation * Math.PI) / 180);
				ctx.scale(transform.scale * (transform.flipX ? -1 : 1) * (mirror ? -1 : 1), transform.scale);
				if (imageBounds) {
					ctx.drawImage(
						art,
						imageBounds.x - baseCenterX,
						imageBounds.y - baseCenterY,
						imageBounds.width,
						imageBounds.height
					);
				} else {
					const fit = isCustomBack && config.shape.type === "die-cut"
						? Math.max(
								(artBounds ? artBounds.width : sourceWidth) / art.width,
								(artBounds ? artBounds.height : dieCutBodyHeight) / art.height
							)
						: artBounds
							? Math.min(artBounds.width / art.width, artBounds.height / art.height)
							: config.shape.type === "die-cut"
								? Math.max(sourceWidth / art.width, dieCutBodyHeight / art.height)
								: Math.max(sourceWidth * 0.72 / art.width, sourceHeight * 0.72 / art.height);
					ctx.drawImage(art, -art.width * fit / 2, -art.height * fit / 2, art.width * fit, art.height * fit);
				}
			}
		}
		ctx.restore();
	}
	if (config.shape.type === "die-cut" && config.acrylicId === "clear" && !options?.isTexture) {
		ctx.save();
		ctx.strokeStyle = "rgba(225, 242, 255, 0.36)";
		ctx.lineWidth = Math.max(0.25, 1.2 / pxPerUnit);
		ctx.lineJoin = "round";
		ctx.lineCap = "round";
		ctx.stroke(print);
		ctx.restore();
	}
	ctx.globalCompositeOperation = "destination-out";
	ctx.beginPath();
	ctx.arc(frame.hole.cx, frame.hole.cy, frame.hole.radiusMm / mmPerUnit, 0, Math.PI * 2);
	ctx.fill();
	ctx.globalCompositeOperation = "source-over";
	ctx.restore();
	if (useClassicChain && connectors) {
		const originX = holeX - CHAIN_HOLE.x * ringScale;
		const originY = holeY - CHAIN_HOLE.y * ringScale;
		drawReferenceLayer(connectors.tailFront, CLASSIC_CHAIN_LAYOUT.tail, originX, originY);
	}
	return canvas;
}

/** Render ONLY the laser cutline contour and Ø4 mm hanging hole, pixel-aligned with renderKeychain2d. */
export async function renderCutline2d(
	canvas: HTMLCanvasElement,
	frame: FrameSvgData,
	config: KeychainConfig
) {
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Thiết bị không hỗ trợ Canvas 2D");
	const inset = Math.min(24, canvas.width * 0.06, canvas.height * 0.06);
	const layout = computeKeychain2dLayout(
		canvas.width,
		canvas.height,
		frame,
		config,
		undefined,
		{ isTexture: false, inset, side: "front" }
	);
	const { mmPerUnit, pxPerUnit, frameX, frameY, holeX, holeY } = layout;

	ctx.clearRect(0, 0, canvas.width, canvas.height);

	const strokePx = Math.max(2, canvas.width / 320);

	// Outer cutline contour (exact match to mica boundary)
	ctx.save();
	ctx.translate(frameX, frameY);
	ctx.scale(pxPerUnit, pxPerUnit);
	const cut = new Path2D(frame.cutPath);
	ctx.lineJoin = "round";
	ctx.lineCap = "round";
	ctx.strokeStyle = "#ff453a";
	ctx.lineWidth = strokePx / pxPerUnit;
	ctx.stroke(cut);
	ctx.restore();

	// Inner Ø4 mm hanging hole cutline
	const holeRadiusPx = (frame.hole.radiusMm / mmPerUnit) * pxPerUnit;
	ctx.save();
	ctx.beginPath();
	ctx.arc(holeX, holeY, holeRadiusPx, 0, Math.PI * 2);
	ctx.strokeStyle = "#ff453a";
	ctx.lineWidth = strokePx;
	ctx.stroke();
	ctx.restore();

	return canvas;
}

export function getFullKeychainHeight(frame: FrameSvgData, config: KeychainConfig, ring?: CanvasImageSource & { width: number; height: number }) {
	const sourceWidth = frame.viewBox[2];
	const bodyBelowHole = frame.viewBox[1] + frame.viewBox[3] - frame.hole.cy;
	if (!ring) return frame.viewBox[3];
	const leadPerWidth = config.ringId === "ring-01" ? CLASSIC_LEAD_PER_WIDTH : (ring.height / ring.width) * 0.94;
	const ringWidth = getScaledRingWidth(sourceWidth, frame.viewBox[3], leadPerWidth);
	const lead = ringWidth * leadPerWidth;
	return lead + bodyBelowHole;
}
