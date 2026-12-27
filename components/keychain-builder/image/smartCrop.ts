import {
	computeOrientedAlphaLayout,
	extractImageAlpha,
	transformAlphaMask,
	type AlphaMask,
	type AlphaTransform,
} from "../geometry/imageAlpha";

export type CropRect = {
	/** Inclusive left edge in EXIF-corrected source pixels. */
	x0: number;
	/** Inclusive top edge in EXIF-corrected source pixels. */
	y0: number;
	/** Exclusive right edge in EXIF-corrected source pixels. */
	x1: number;
	/** Exclusive bottom edge in EXIF-corrected source pixels. */
	y1: number;
};

export type CropClusterSummary = {
	pixelCount: number;
	share: number;
	/** Half-open bounds in EXIF-corrected source pixels. */
	bounds: CropRect;
	componentCount: number;
};

export type SmartCropSuggestionReason =
	| "dominant-cluster"
	| "blank-input"
	| "single-cluster"
	| "ambiguous-subjects"
	| "overlaps-excluded"
	| "reintroduces-excluded"
	| "clips-retained"
	| "no-useful-exclusion";

export type SmartCropSuggestion = {
	kind: "suggested" | "full-bounds" | "empty";
	rect: CropRect;
	fullRect: CropRect;
	hasSuggestion: boolean;
	reason: SmartCropSuggestionReason;
	totalForegroundPixels: number;
	componentCount: number;
	dominantShare: number;
	runnerUpRatio: number;
	excludedPixelCount: number;
	clusters: CropClusterSummary[];
	excludedRegions: CropRect[];
};

export type SmartCropSuggestionOptions = {
	groupGapRatio?: number;
	dominanceMinShare?: number;
	runnerUpMinRatio?: number;
	paddingRatio?: number;
};

export type CropDragHandle = "move" | "nw" | "ne" | "sw" | "se" | "n" | "s" | "e" | "w";

export type StageFitTransform = {
	sourceWidth: number;
	sourceHeight: number;
	viewportWidth: number;
	viewportHeight: number;
	baseScale: number;
	viewZoom: number;
	scale: number;
	panX: number;
	panY: number;
	offsetX: number;
	offsetY: number;
};

export class SmartCropEncodingError extends Error {
	readonly code = "CROP_ENCODING_FAILED" as const;

	constructor(message = "Không đủ bộ nhớ để cắt vùng ảnh này. Hãy chọn vùng nhỏ hơn hoặc dùng khung có sẵn.") {
		super(message);
		this.name = "SmartCropEncodingError";
	}
}

export const SMART_CROP_SUGGESTION_MAX_DIM = 1024;
export const SMART_CROP_GROUP_GAP_RATIO = 0.025;
export const SMART_CROP_DOMINANCE_MIN_SHARE = 0.75;
export const SMART_CROP_RUNNER_UP_MIN_RATIO = 5;
export const SMART_CROP_PADDING_RATIO = 0.03;
export const SMART_CROP_MIN_RECT_PX = 16;

type RawComponent = {
	id: number;
	pixelCount: number;
	x0: number;
	y0: number;
	x1: number;
	y1: number;
};

type ClusterInternal = {
	pixelCount: number;
	x0: number;
	y0: number;
	x1: number;
	y1: number;
	componentIds: number[];
};

export function createFullCropRect(sourceWidth: number, sourceHeight: number): CropRect {
	const width = Math.max(1, Math.round(sourceWidth));
	const height = Math.max(1, Math.round(sourceHeight));
	return { x0: 0, y0: 0, x1: width, y1: height };
}

export function getCropRectSize(rect: CropRect): { width: number; height: number } {
	return {
		width: Math.max(0, rect.x1 - rect.x0),
		height: Math.max(0, rect.y1 - rect.y0),
	};
}

export function isFullCropRect(
	rect: CropRect,
	sourceWidth: number,
	sourceHeight: number,
): boolean {
	const width = Math.max(1, Math.round(sourceWidth));
	const height = Math.max(1, Math.round(sourceHeight));
	return rect.x0 <= 0 && rect.y0 <= 0 && rect.x1 >= width && rect.y1 >= height;
}

export function cropRectsEqual(a: CropRect | null | undefined, b: CropRect | null | undefined): boolean {
	if (!a || !b) return false;
	return a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1;
}

/**
 * Clamp and round a crop rectangle into valid integer half-open pixel bounds [x0, y0, x1, y1)
 * within [0, sourceWidth] x [0, sourceHeight].
 */
export function normalizeCropRect(
	rect: CropRect,
	sourceWidth: number,
	sourceHeight: number,
	minSize = 1,
): CropRect {
	const maxW = Math.max(1, Math.round(sourceWidth));
	const maxH = Math.max(1, Math.round(sourceHeight));
	const effectiveMinW = Math.max(1, Math.min(maxW, Math.round(minSize)));
	const effectiveMinH = Math.max(1, Math.min(maxH, Math.round(minSize)));

	let rawX0 = Number.isFinite(rect.x0) ? rect.x0 : 0;
	let rawY0 = Number.isFinite(rect.y0) ? rect.y0 : 0;
	let rawX1 = Number.isFinite(rect.x1) ? rect.x1 : maxW;
	let rawY1 = Number.isFinite(rect.y1) ? rect.y1 : maxH;

	if (rawX0 > rawX1) [rawX0, rawX1] = [rawX1, rawX0];
	if (rawY0 > rawY1) [rawY0, rawY1] = [rawY1, rawY0];

	let x0 = Math.floor(rawX0);
	let y0 = Math.floor(rawY0);
	let x1 = Math.ceil(rawX1);
	let y1 = Math.ceil(rawY1);

	x0 = Math.max(0, Math.min(maxW - effectiveMinW, x0));
	y0 = Math.max(0, Math.min(maxH - effectiveMinH, y0));
	x1 = Math.max(x0 + effectiveMinW, Math.min(maxW, x1));
	y1 = Math.max(y0 + effectiveMinH, Math.min(maxH, y1));

	if (x1 - x0 < effectiveMinW) {
		x0 = Math.max(0, x1 - effectiveMinW);
		x1 = Math.min(maxW, x0 + effectiveMinW);
	}
	if (y1 - y0 < effectiveMinH) {
		y0 = Math.max(0, y1 - effectiveMinH);
		y1 = Math.min(maxH, y0 + effectiveMinH);
	}

	return { x0, y0, x1, y1 };
}

function boxGapPx(a: { x0: number; y0: number; x1: number; y1: number }, b: { x0: number; y0: number; x1: number; y1: number }): number {
	const dx = Math.max(0, b.x0 - a.x1, a.x0 - b.x1);
	const dy = Math.max(0, b.y0 - a.y1, a.y0 - b.y1);
	return Math.hypot(dx, dy);
}

function extractConnectedComponents(mask: AlphaMask): {
	components: RawComponent[];
	labels: Int32Array;
	totalForegroundPixels: number;
} {
	const { width, height, alpha } = mask;
	const labels = new Int32Array(width * height);
	labels.fill(-1);
	const components: RawComponent[] = [];
	const stack: number[] = [];
	let totalForegroundPixels = 0;

	for (let index = 0; index < alpha.length; index += 1) {
		if (!alpha[index] || labels[index] !== -1) continue;
		const id = components.length;
		labels[index] = id;
		stack.push(index);

		let pixelCount = 0;
		let minX = width;
		let minY = height;
		let maxX = 0;
		let maxY = 0;

		while (stack.length > 0) {
			const current = stack.pop() as number;
			pixelCount += 1;
			const x = current % width;
			const y = (current - x) / width;
			if (x < minX) minX = x;
			if (y < minY) minY = y;
			if (x + 1 > maxX) maxX = x + 1;
			if (y + 1 > maxY) maxY = y + 1;

			for (let ny = y - 1; ny <= y + 1; ny += 1) {
				if (ny < 0 || ny >= height) continue;
				const rowOffset = ny * width;
				for (let nx = x - 1; nx <= x + 1; nx += 1) {
					if (nx < 0 || nx >= width) continue;
					if (nx === x && ny === y) continue;
					const next = rowOffset + nx;
					if (alpha[next] && labels[next] === -1) {
						labels[next] = id;
						stack.push(next);
					}
				}
			}
		}

		totalForegroundPixels += pixelCount;
		components.push({ id, pixelCount, x0: minX, y0: minY, x1: maxX, y1: maxY });
	}

	return { components, labels, totalForegroundPixels };
}

function mapMaskRectToSource(
	rect: CropRect,
	maskWidth: number,
	maskHeight: number,
	sourceWidth: number,
	sourceHeight: number,
): CropRect {
	const scaleX = sourceWidth / maskWidth;
	const scaleY = sourceHeight / maskHeight;
	return normalizeCropRect(
		{
			x0: Math.floor(rect.x0 * scaleX),
			y0: Math.floor(rect.y0 * scaleY),
			x1: Math.ceil(rect.x1 * scaleX),
			y1: Math.ceil(rect.y1 * scaleY),
		},
		sourceWidth,
		sourceHeight,
		1,
	);
}

function rectContainsAnyExcludedPixel(
	sourceRect: CropRect,
	sourceWidth: number,
	sourceHeight: number,
	maskWidth: number,
	maskHeight: number,
	labels: Int32Array,
	retainedIds: Set<number>,
): boolean {
	const invX = maskWidth / sourceWidth;
	const invY = maskHeight / sourceHeight;
	const mx0 = Math.max(0, Math.floor(sourceRect.x0 * invX));
	const my0 = Math.max(0, Math.floor(sourceRect.y0 * invY));
	const mx1 = Math.min(maskWidth, Math.ceil(sourceRect.x1 * invX));
	const my1 = Math.min(maskHeight, Math.ceil(sourceRect.y1 * invY));

	for (let y = my0; y < my1; y += 1) {
		const rowOffset = y * maskWidth;
		for (let x = mx0; x < mx1; x += 1) {
			const label = labels[rowOffset + x];
			if (label !== -1 && !retainedIds.has(label)) {
				return true;
			}
		}
	}
	return false;
}

function rectContainsAllRetainedComponents(
	sourceRect: CropRect,
	sourceWidth: number,
	sourceHeight: number,
	maskWidth: number,
	maskHeight: number,
	components: RawComponent[],
	retainedIds: Set<number>,
): boolean {
	for (const id of retainedIds) {
		const comp = components[id];
		const mapped = mapMaskRectToSource(
			{ x0: comp.x0, y0: comp.y0, x1: comp.x1, y1: comp.y1 },
			maskWidth,
			maskHeight,
			sourceWidth,
			sourceHeight,
		);
		if (
			mapped.x0 < sourceRect.x0 ||
			mapped.y0 < sourceRect.y0 ||
			mapped.x1 > sourceRect.x1 ||
			mapped.y1 > sourceRect.y1
		) {
			return false;
		}
	}
	return true;
}

/**
 * Conservatively suggest a rectangular crop around a single clearly dominant cluster.
 * - Compares 8-connected component box gaps ONCE against 2.5% of the long side so nearby accents stay grouped
 *   while distant captions (e.g. 66 px on 1080x1920) remain separated.
 * - Suggests a crop ONLY when the dominant cluster has >= 75% of foreground pixels and >= 5x the runner-up.
 * - Never auto-commits, never silently drops comparable subjects, and rejects any padded box that clips
 *   a retained accent or reintroduces excluded marks.
 */
export function suggestSmartCrop(
	mask: AlphaMask,
	sourceWidth = mask.width,
	sourceHeight = mask.height,
	options: SmartCropSuggestionOptions = {},
): SmartCropSuggestion {
	const safeSourceW = Math.max(1, Math.round(sourceWidth));
	const safeSourceH = Math.max(1, Math.round(sourceHeight));
	const fullRect = createFullCropRect(safeSourceW, safeSourceH);

	if (mask.width < 1 || mask.height < 1 || mask.alpha.length < mask.width * mask.height) {
		return {
			kind: "empty",
			rect: fullRect,
			fullRect,
			hasSuggestion: false,
			reason: "blank-input",
			totalForegroundPixels: 0,
			componentCount: 0,
			dominantShare: 0,
			runnerUpRatio: 0,
			excludedPixelCount: 0,
			clusters: [],
			excludedRegions: [],
		};
	}

	const groupGapRatio = options.groupGapRatio ?? SMART_CROP_GROUP_GAP_RATIO;
	const dominanceMinShare = options.dominanceMinShare ?? SMART_CROP_DOMINANCE_MIN_SHARE;
	const runnerUpMinRatio = options.runnerUpMinRatio ?? SMART_CROP_RUNNER_UP_MIN_RATIO;
	const paddingRatio = options.paddingRatio ?? SMART_CROP_PADDING_RATIO;

	const { components, labels, totalForegroundPixels } = extractConnectedComponents(mask);
	if (components.length === 0 || totalForegroundPixels === 0) {
		return {
			kind: "empty",
			rect: fullRect,
			fullRect,
			hasSuggestion: false,
			reason: "blank-input",
			totalForegroundPixels: 0,
			componentCount: 0,
			dominantShare: 0,
			runnerUpRatio: 0,
			excludedPixelCount: 0,
			clusters: [],
			excludedRegions: [],
		};
	}

	// Disjoint-set union comparing component gaps ONCE against 2.5% of the long side.
	const parent = new Int32Array(components.length);
	for (let i = 0; i < components.length; i += 1) parent[i] = i;
	const find = (x: number): number => {
		let root = x;
		while (parent[root] !== root) root = parent[root];
		let node = x;
		while (parent[node] !== root) {
			const next = parent[node];
			parent[node] = root;
			node = next;
		}
		return root;
	};
	const union = (a: number, b: number) => {
		const ra = find(a);
		const rb = find(b);
		if (ra !== rb) parent[rb] = ra;
	};

	const groupGapPx = Math.max(mask.width, mask.height) * groupGapRatio;
	for (let i = 0; i < components.length; i += 1) {
		for (let j = i + 1; j < components.length; j += 1) {
			if (boxGapPx(components[i], components[j]) <= groupGapPx) {
				union(i, j);
			}
		}
	}

	const clusterMap = new Map<number, ClusterInternal>();
	for (const comp of components) {
		const root = find(comp.id);
		const existing = clusterMap.get(root);
		if (!existing) {
			clusterMap.set(root, {
				pixelCount: comp.pixelCount,
				x0: comp.x0,
				y0: comp.y0,
				x1: comp.x1,
				y1: comp.y1,
				componentIds: [comp.id],
			});
		} else {
			existing.pixelCount += comp.pixelCount;
			if (comp.x0 < existing.x0) existing.x0 = comp.x0;
			if (comp.y0 < existing.y0) existing.y0 = comp.y0;
			if (comp.x1 > existing.x1) existing.x1 = comp.x1;
			if (comp.y1 > existing.y1) existing.y1 = comp.y1;
			existing.componentIds.push(comp.id);
		}
	}

	const sortedClusters = Array.from(clusterMap.values()).sort(
		(a, b) => b.pixelCount - a.pixelCount,
	);
	const clusterSummaries: CropClusterSummary[] = sortedClusters.map((cluster) => ({
		pixelCount: cluster.pixelCount,
		share: cluster.pixelCount / totalForegroundPixels,
		bounds: mapMaskRectToSource(
			{ x0: cluster.x0, y0: cluster.y0, x1: cluster.x1, y1: cluster.y1 },
			mask.width,
			mask.height,
			safeSourceW,
			safeSourceH,
		),
		componentCount: cluster.componentIds.length,
	}));

	const dominant = sortedClusters[0];
	const runnerUp = sortedClusters[1];
	const dominantShare = dominant.pixelCount / totalForegroundPixels;
	const runnerUpRatio = runnerUp ? dominant.pixelCount / Math.max(1, runnerUp.pixelCount) : Infinity;

	const makeFullFallback = (reason: SmartCropSuggestionReason): SmartCropSuggestion => ({
		kind: "full-bounds",
		rect: fullRect,
		fullRect,
		hasSuggestion: false,
		reason,
		totalForegroundPixels,
		componentCount: components.length,
		dominantShare,
		runnerUpRatio,
		excludedPixelCount: 0,
		clusters: clusterSummaries,
		excludedRegions: [],
	});

	if (sortedClusters.length <= 1) {
		return makeFullFallback("single-cluster");
	}

	if (dominantShare < dominanceMinShare || runnerUpRatio < runnerUpMinRatio) {
		return makeFullFallback("ambiguous-subjects");
	}

	const retainedIds = new Set(dominant.componentIds);
	const mainBounds = clusterSummaries[0].bounds;

	// If the unpadded dominant bounding box already encloses excluded marks (e.g. nested/overlapping subjects),
	// refuse to suggest a misleading rectangle and keep full bounds.
	if (
		rectContainsAnyExcludedPixel(
			mainBounds,
			safeSourceW,
			safeSourceH,
			mask.width,
			mask.height,
			labels,
			retainedIds,
		)
	) {
		return makeFullFallback("overlaps-excluded");
	}

	const mainSize = getCropRectSize(mainBounds);
	const padPx = Math.max(4, Math.round(Math.max(mainSize.width, mainSize.height) * paddingRatio));
	const padded = normalizeCropRect(
		{
			x0: mainBounds.x0 - padPx,
			y0: mainBounds.y0 - padPx,
			x1: mainBounds.x1 + padPx,
			y1: mainBounds.y1 + padPx,
		},
		safeSourceW,
		safeSourceH,
		1,
	);

	if (isFullCropRect(padded, safeSourceW, safeSourceH)) {
		return makeFullFallback("no-useful-exclusion");
	}

	if (
		!rectContainsAllRetainedComponents(
			padded,
			safeSourceW,
			safeSourceH,
			mask.width,
			mask.height,
			components,
			retainedIds,
		)
	) {
		return makeFullFallback("clips-retained");
	}

	if (
		rectContainsAnyExcludedPixel(
			padded,
			safeSourceW,
			safeSourceH,
			mask.width,
			mask.height,
			labels,
			retainedIds,
		)
	) {
		return makeFullFallback("reintroduces-excluded");
	}

	const excludedPixelCount = totalForegroundPixels - dominant.pixelCount;
	if (excludedPixelCount <= 0) {
		return makeFullFallback("no-useful-exclusion");
	}

	return {
		kind: "suggested",
		rect: padded,
		fullRect,
		hasSuggestion: true,
		reason: "dominant-cluster",
		totalForegroundPixels,
		componentCount: components.length,
		dominantShare,
		runnerUpRatio,
		excludedPixelCount,
		clusters: clusterSummaries,
		excludedRegions: clusterSummaries.slice(1).map((cluster) => cluster.bounds),
	};
}

/**
 * Find separated component bounding boxes inside a mask, mapped to crop-relative coordinates [0..width, 0..height].
 * Used to highlight remaining disconnected pieces when a user's candidate crop still fails die-cut bridging.
 */
export function findSeparatedRegionsInMask(
	mask: AlphaMask,
	targetWidth = mask.width,
	targetHeight = mask.height,
	maxRegions = 8,
): CropRect[] {
	if (mask.width < 1 || mask.height < 1) return [];
	const { components } = extractConnectedComponents(mask);
	if (components.length <= 1) return [];
	return components
		.slice()
		.sort((a, b) => b.pixelCount - a.pixelCount)
		.slice(0, maxRegions)
		.map((comp) =>
			mapMaskRectToSource(
				{ x0: comp.x0, y0: comp.y0, x1: comp.x1, y1: comp.y1 },
				mask.width,
				mask.height,
				targetWidth,
				targetHeight,
			),
		);
}

/**
 * Pure coordinate-fit transform mapping EXIF-corrected source pixels <-> zoomed/panned editor stage CSS pixels.
 */
export function computeStageFitTransform(input: {
	sourceWidth: number;
	sourceHeight: number;
	viewportWidth: number;
	viewportHeight: number;
	viewZoom?: number;
	panX?: number;
	panY?: number;
	paddingPx?: number;
}): StageFitTransform {
	const sourceWidth = Math.max(1, input.sourceWidth);
	const sourceHeight = Math.max(1, input.sourceHeight);
	const viewportWidth = Math.max(1, input.viewportWidth);
	const viewportHeight = Math.max(1, input.viewportHeight);
	const paddingPx = Math.max(0, input.paddingPx ?? 16);
	const availW = Math.max(1, viewportWidth - paddingPx * 2);
	const availH = Math.max(1, viewportHeight - paddingPx * 2);
	const baseScale = Math.min(availW / sourceWidth, availH / sourceHeight);
	const viewZoom = Math.max(1, Math.min(6, Number.isFinite(input.viewZoom) ? (input.viewZoom as number) : 1));
	const scale = baseScale * viewZoom;
	const drawnW = sourceWidth * scale;
	const drawnH = sourceHeight * scale;

	const maxPanX = Math.max(0, (drawnW - availW) / 2);
	const maxPanY = Math.max(0, (drawnH - availH) / 2);
	const rawPanX = Number.isFinite(input.panX) ? (input.panX as number) : 0;
	const rawPanY = Number.isFinite(input.panY) ? (input.panY as number) : 0;
	const panX = Math.max(-maxPanX, Math.min(maxPanX, rawPanX));
	const panY = Math.max(-maxPanY, Math.min(maxPanY, rawPanY));

	const offsetX = (viewportWidth - drawnW) / 2 + panX;
	const offsetY = (viewportHeight - drawnH) / 2 + panY;

	return {
		sourceWidth,
		sourceHeight,
		viewportWidth,
		viewportHeight,
		baseScale,
		viewZoom,
		scale,
		panX,
		panY,
		offsetX,
		offsetY,
	};
}

export function sourcePointToStage(
	x: number,
	y: number,
	fit: StageFitTransform,
): { x: number; y: number } {
	return {
		x: fit.offsetX + x * fit.scale,
		y: fit.offsetY + y * fit.scale,
	};
}

export function stagePointToSource(
	stageX: number,
	stageY: number,
	fit: StageFitTransform,
): { x: number; y: number } {
	const rawX = (stageX - fit.offsetX) / fit.scale;
	const rawY = (stageY - fit.offsetY) / fit.scale;
	return {
		x: Math.max(0, Math.min(fit.sourceWidth, rawX)),
		y: Math.max(0, Math.min(fit.sourceHeight, rawY)),
	};
}

export function sourceRectToStageRect(
	rect: CropRect,
	fit: StageFitTransform,
): { left: number; top: number; width: number; height: number } {
	const topLeft = sourcePointToStage(rect.x0, rect.y0, fit);
	const bottomRight = sourcePointToStage(rect.x1, rect.y1, fit);
	return {
		left: topLeft.x,
		top: topLeft.y,
		width: Math.max(0, bottomRight.x - topLeft.x),
		height: Math.max(0, bottomRight.y - topLeft.y),
	};
}

/**
 * Apply a drag or keyboard nudge delta (expressed in EXIF-corrected source pixels) to a crop rectangle.
 */
export function applyCropHandleDelta(
	rect: CropRect,
	handle: CropDragHandle,
	deltaX: number,
	deltaY: number,
	sourceWidth: number,
	sourceHeight: number,
	minSize = SMART_CROP_MIN_RECT_PX,
): CropRect {
	const maxW = Math.max(1, Math.round(sourceWidth));
	const maxH = Math.max(1, Math.round(sourceHeight));
	const effMinW = Math.max(1, Math.min(maxW, Math.round(minSize)));
	const effMinH = Math.max(1, Math.min(maxH, Math.round(minSize)));
	const dx = Math.round(deltaX);
	const dy = Math.round(deltaY);

	if (handle === "move") {
		const width = Math.max(effMinW, Math.min(maxW, rect.x1 - rect.x0));
		const height = Math.max(effMinH, Math.min(maxH, rect.y1 - rect.y0));
		const nextX0 = Math.max(0, Math.min(maxW - width, rect.x0 + dx));
		const nextY0 = Math.max(0, Math.min(maxH - height, rect.y0 + dy));
		return {
			x0: nextX0,
			y0: nextY0,
			x1: nextX0 + width,
			y1: nextY0 + height,
		};
	}

	let { x0, y0, x1, y1 } = rect;
	if (handle === "nw" || handle === "sw" || handle === "w") {
		x0 = Math.max(0, Math.min(x1 - effMinW, x0 + dx));
	}
	if (handle === "ne" || handle === "se" || handle === "e") {
		x1 = Math.min(maxW, Math.max(x0 + effMinW, x1 + dx));
	}
	if (handle === "nw" || handle === "ne" || handle === "n") {
		y0 = Math.max(0, Math.min(y1 - effMinH, y0 + dy));
	}
	if (handle === "sw" || handle === "se" || handle === "s") {
		y1 = Math.min(maxH, Math.max(y0 + effMinH, y1 + dy));
	}

	return normalizeCropRect({ x0, y0, x1, y1 }, maxW, maxH, Math.min(effMinW, effMinH));
}

/**
 * Pure pixel-level slice + orientation transform for AlphaMask (unit-testable in Node).
 * Mirrors extractCroppedAlphaMask: slice source rect -> apply saved user orientation once.
 */
export function sliceAlphaMask(
	mask: AlphaMask,
	rect: CropRect,
	transform: AlphaTransform = { rotation: 0, flipX: false },
	maxDimension = 2048,
): AlphaMask {
	const normalized = normalizeCropRect(rect, mask.width, mask.height, 1);
	const cropW = normalized.x1 - normalized.x0;
	const cropH = normalized.y1 - normalized.y0;
	const cropped = new Uint8Array(cropW * cropH);
	for (let y = 0; y < cropH; y += 1) {
		const srcOffset = (normalized.y0 + y) * mask.width + normalized.x0;
		const dstOffset = y * cropW;
		cropped.set(mask.alpha.subarray(srcOffset, srcOffset + cropW), dstOffset);
	}
	return transformAlphaMask({ width: cropW, height: cropH, alpha: cropped }, transform, maxDimension);
}

/**
 * Extract the oriented binary AlphaMask directly from a crop rectangle of a loaded browser image,
 * using the exact same layout and downscale alpha threshold rules as extractImageAlpha.
 */
export function extractCroppedAlphaMask(
	image: CanvasImageSource & { width: number; height: number },
	rect: CropRect,
	maxDimension = 2048,
	threshold = 16,
	transform: AlphaTransform = { rotation: 0, flipX: false },
): AlphaMask {
	const normalized = normalizeCropRect(rect, image.width, image.height, 1);
	const cropW = normalized.x1 - normalized.x0;
	const cropH = normalized.y1 - normalized.y0;
	if (cropW < 1 || cropH < 1) {
		throw new Error("Vùng cắt không hợp lệ.");
	}

	const layout = computeOrientedAlphaLayout(cropW, cropH, maxDimension, transform);
	const {
		orientedWidth: width,
		orientedHeight: height,
		drawnWidthPx,
		drawnHeightPx,
		pivotX,
		pivotY,
		rotation,
		flipX,
	} = layout;
	const radians = (rotation * Math.PI) / 180;
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context) throw new Error("Canvas không khả dụng để xử lý vùng cắt");

	try {
		context.translate(pivotX, pivotY);
		context.rotate(radians);
		context.scale(flipX ? -1 : 1, 1);
		context.drawImage(
			image,
			normalized.x0,
			normalized.y0,
			cropW,
			cropH,
			-drawnWidthPx / 2,
			-drawnHeightPx / 2,
			drawnWidthPx,
			drawnHeightPx,
		);
		const pixels = context.getImageData(0, 0, width, height);
		const alpha = new Uint8Array(width * height);
		const downscaled = drawnWidthPx < cropW - 0.5 || drawnHeightPx < cropH - 0.5;
		const effectiveThreshold = downscaled ? Math.min(threshold, 8) : threshold;
		for (let index = 0; index < alpha.length; index += 1) {
			alpha[index] = pixels.data[index * 4 + 3] >= effectiveThreshold ? 1 : 0;
		}
		return { width, height, alpha, sourcePlacement: layout };
	} catch {
		throw new Error("Ảnh không cho phép đọc alpha an toàn (CORS)");
	} finally {
		canvas.width = 0;
		canvas.height = 0;
	}
}

/**
 * Compute a conservative initial Smart Crop suggestion directly from a loaded browser image
 * at the 1024 px suggestion ceiling (unrotated EXIF-corrected source coordinates).
 */
export function suggestSmartCropFromImage(
	image: CanvasImageSource & { width: number; height: number },
	options?: SmartCropSuggestionOptions,
): SmartCropSuggestion {
	const mask = extractImageAlpha(image, SMART_CROP_SUGGESTION_MAX_DIM, 16, {
		rotation: 0,
		flipX: false,
	});
	return suggestSmartCrop(mask, image.width, image.height, options);
}

export type CropCanvasLike = {
	width: number;
	height: number;
	getContext: (type: "2d") => {
		drawImage: (
			image: CanvasImageSource,
			sx: number,
			sy: number,
			sw: number,
			sh: number,
			dx: number,
			dy: number,
			dw: number,
			dh: number,
		) => void;
	} | null;
	toBlob: (callback: (blob: Blob | null) => void, type?: string) => void;
};

/**
 * Slice directly from the retained EXIF-corrected source image to a local PNG Blob without
 * copying the full source canvas or resampling. Throws SmartCropEncodingError on allocation/encoding failure.
 */
export async function encodeCroppedImageToPng(
	image: CanvasImageSource & { width: number; height: number },
	rect: CropRect,
	deps?: {
		createCanvas?: () => CropCanvasLike;
	},
): Promise<{ blob: Blob; rect: CropRect; width: number; height: number }> {
	const normalized = normalizeCropRect(rect, image.width, image.height, 1);
	const width = normalized.x1 - normalized.x0;
	const height = normalized.y1 - normalized.y0;
	if (width < 1 || height < 1) {
		throw new SmartCropEncodingError("Vùng cắt trống. Hãy chọn vùng lớn hơn hoặc dùng khung có sẵn.");
	}

	const createCanvas =
		deps?.createCanvas ??
		(() => {
			if (typeof document === "undefined") {
				throw new SmartCropEncodingError();
			}
			return document.createElement("canvas") as unknown as CropCanvasLike;
		});

	let canvas: CropCanvasLike | null = null;
	try {
		canvas = createCanvas();
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext("2d");
		if (!ctx) {
			throw new SmartCropEncodingError();
		}
		ctx.drawImage(image, normalized.x0, normalized.y0, width, height, 0, 0, width, height);
		const blob = await new Promise<Blob | null>((resolve, reject) => {
			try {
				canvas?.toBlob((result) => resolve(result), "image/png");
			} catch (err) {
				reject(err);
			}
		});
		if (!blob || blob.size === 0) {
			throw new SmartCropEncodingError();
		}
		return { blob, rect: normalized, width, height };
	} catch (error) {
		if (error instanceof SmartCropEncodingError) throw error;
		throw new SmartCropEncodingError();
	} finally {
		if (canvas) {
			try {
				canvas.width = 0;
				canvas.height = 0;
			} catch {
				// Ignore cleanup errors on synthetic canvas mocks
			}
		}
	}
}
