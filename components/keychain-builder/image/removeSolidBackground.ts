import { sniffImageBytes } from "./imageSniff";

export type RgbColor = [number, number, number];

export const SOLID_BG_DEFAULT_SENSITIVITY = 48;
export const SOLID_BG_MIN_SENSITIVITY = 10;
export const SOLID_BG_MAX_SENSITIVITY = 90;
export const SOLID_BG_PERIMETER_DISTANCE = 36;
export const SOLID_BG_AGREEMENT_THRESHOLD = 0.8;
export const SOLID_BG_FOREGROUND_ALPHA_THRESHOLD = 16;
export const SOLID_BG_MIN_COVERAGE = 0.02;
export const SOLID_BG_MAX_COVERAGE = 0.96;
export const SOLID_BG_MAX_OUTPUT_DIMENSION = 2048;
export const SOLID_BG_PREVIEW_MAX_DIMENSION = 768;

const FEATHER_START_RATIO = 0.78;

export type SolidBackgroundWarningCode =
	| "low-uniformity"
	| "low-coverage"
	| "high-coverage"
	| "empty-output"
	| "unchanged-output";

export type SolidBackgroundBounds = {
	left: number;
	top: number;
	right: number;
	bottom: number;
	width: number;
	height: number;
};

export type PerimeterBackgroundSample = {
	color: RgbColor;
	agreement: number;
	sampleCount: number;
	isUniformSuggestion: boolean;
	edgeContactRatio: number;
};

export type SolidBackgroundOptions = {
	targetColor?: RgbColor;
	sensitivity?: number;
	/**
	 * When true, runs flood fill even if perimeter agreement < 80% or coverage is outside [2%, 96%],
	 * returning structured warnings for interactive preview instead of throwing.
	 */
	allowUncertain?: boolean;
};

export type SolidBackgroundAnalysis =
	| {
			status: "preserve-original";
			width: number;
			height: number;
	  }
	| {
			status: "analyzed";
			width: number;
			height: number;
			data: Uint8ClampedArray;
			bounds: SolidBackgroundBounds | null;
			perimeter: PerimeterBackgroundSample;
			targetColor: RgbColor;
			sensitivity: number;
			visitedPixels: number;
			removedPixels: number;
			remainingPixels: number;
			totalPixels: number;
			removedCoverage: number;
			isEmpty: boolean;
			isUnchanged: boolean;
			canApply: boolean;
			warnings: SolidBackgroundWarningCode[];
	  };

export type SolidBackgroundAnalysisResult =
	| { status: "preserve-original" }
	| {
			status: "removed";
			data: Uint8ClampedArray;
			bounds: SolidBackgroundBounds;
			removedPixels: number;
			removedCoverage: number;
			targetColor: RgbColor;
			sensitivity: number;
			perimeter: PerimeterBackgroundSample;
			warnings: SolidBackgroundWarningCode[];
	  };

export function clampSensitivity(value: number): number {
	if (!Number.isFinite(value)) return SOLID_BG_DEFAULT_SENSITIVITY;
	return Math.max(
		SOLID_BG_MIN_SENSITIVITY,
		Math.min(SOLID_BG_MAX_SENSITIVITY, Math.round(value))
	);
}

/**
 * Compute layout-expanding CSS display dimensions for the SolidBgRemovalEditor preview canvas.
 * At 1× the image fits cleanly inside the stage; at zoom > 1 the layout box expands proportionally
 * so `overflow: auto` exposes full scroll bounds on both axes without CSS-transform clipping.
 */
export function computeSolidBgDisplaySize(params: {
	stageWidth: number;
	stageHeight: number;
	imageWidth: number;
	imageHeight: number;
	zoom: number;
	paddingPx?: number;
}): { width: number; height: number; baseWidth: number; baseHeight: number } {
	const pad = params.paddingPx ?? 16;
	const availW = Math.max(64, params.stageWidth - pad);
	const availH = Math.max(64, params.stageHeight - pad);
	const imgW = Math.max(1, params.imageWidth);
	const imgH = Math.max(1, params.imageHeight);
	const fitScale = Math.min(availW / imgW, availH / imgH);
	const baseWidth = Math.max(1, Math.round(imgW * fitScale));
	const baseHeight = Math.max(1, Math.round(imgH * fitScale));
	const zoom = Math.max(1, params.zoom);
	return {
		baseWidth,
		baseHeight,
		width: Math.max(1, Math.round(baseWidth * zoom)),
		height: Math.max(1, Math.round(baseHeight * zoom)),
	};
}

export function rgbToHex(color: RgbColor): string {
	return (
		"#" +
		color
			.map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, "0"))
			.join("")
			.toUpperCase()
	);
}

export function rgbDistance(
	data: Uint8ClampedArray,
	index: number,
	color: RgbColor
): number {
	return Math.hypot(
		data[index] - color[0],
		data[index + 1] - color[1],
		data[index + 2] - color[2]
	);
}

function medianChannel(values: number[]): number {
	if (values.length === 0) return 0;
	const sorted = values.slice().sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	if (sorted.length % 2 === 1) return sorted[mid];
	return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/** Return true if any pixel in the RGBA buffer has meaningful transparency (alpha < 250). */
export function hasRgbaTransparency(sourceData: Uint8ClampedArray): boolean {
	for (let index = 3; index < sourceData.length; index += 4) {
		if (sourceData[index] < 250) {
			return true;
		}
	}
	return false;
}

/**
 * Estimate the perimeter background color using the channel-wise median of all opaque edge pixels,
 * plus the share of perimeter samples within SOLID_BG_PERIMETER_DISTANCE (36 RGB units).
 */
export function detectPerimeterBackground(
	data: Uint8ClampedArray,
	width: number,
	height: number
): PerimeterBackgroundSample {
	const rValues: number[] = [];
	const gValues: number[] = [];
	const bValues: number[] = [];
	const perimeterIndices: number[] = [];

	const pushPixel = (x: number, y: number) => {
		const idx = (y * width + x) * 4;
		if (data[idx + 3] <= 240) return;
		rValues.push(data[idx]);
		gValues.push(data[idx + 1]);
		bValues.push(data[idx + 2]);
		perimeterIndices.push(idx);
	};

	if (width > 0 && height > 0) {
		for (let x = 0; x < width; x += 1) {
			pushPixel(x, 0);
			if (height > 1) pushPixel(x, height - 1);
		}
		for (let y = 1; y < height - 1; y += 1) {
			pushPixel(0, y);
			if (width > 1) pushPixel(width - 1, y);
		}
	}

	const sampleCount = perimeterIndices.length;
	if (sampleCount === 0) {
		return {
			color: [255, 255, 255],
			agreement: 0,
			sampleCount: 0,
			isUniformSuggestion: false,
			edgeContactRatio: 1,
		};
	}

	const color: RgbColor = [
		medianChannel(rValues),
		medianChannel(gValues),
		medianChannel(bValues),
	];

	let agreed = 0;
	for (let i = 0; i < sampleCount; i += 1) {
		if (rgbDistance(data, perimeterIndices[i], color) <= SOLID_BG_PERIMETER_DISTANCE) {
			agreed += 1;
		}
	}
	const agreement = agreed / sampleCount;

	return {
		color,
		agreement,
		sampleCount,
		isUniformSuggestion: agreement >= SOLID_BG_AGREEMENT_THRESHOLD,
		edgeContactRatio: 1 - agreement,
	};
}

/**
 * Sample a small local median RGB color around (x, y) on the original image.
 * Used only as the target color reference — never creates an interior flood seed.
 */
export function sampleLocalMedianColor(
	sourceData: Uint8ClampedArray,
	width: number,
	height: number,
	x: number,
	y: number,
	radius = 2
): RgbColor {
	const cx = Math.max(0, Math.min(width - 1, Math.round(x)));
	const cy = Math.max(0, Math.min(height - 1, Math.round(y)));
	const rValues: number[] = [];
	const gValues: number[] = [];
	const bValues: number[] = [];

	for (let dy = -radius; dy <= radius; dy += 1) {
		const py = Math.max(0, Math.min(height - 1, cy + dy));
		for (let dx = -radius; dx <= radius; dx += 1) {
			const px = Math.max(0, Math.min(width - 1, cx + dx));
			const idx = (py * width + px) * 4;
			if (sourceData[idx + 3] > 16) {
				rValues.push(sourceData[idx]);
				gValues.push(sourceData[idx + 1]);
				bValues.push(sourceData[idx + 2]);
			}
		}
	}

	if (rValues.length === 0) {
		const idx = (cy * width + cx) * 4;
		return [sourceData[idx], sourceData[idx + 1], sourceData[idx + 2]];
	}
	return [medianChannel(rValues), medianChannel(gValues), medianChannel(bValues)];
}

export function getAlphaBounds(
	data: Uint8ClampedArray,
	width: number,
	height: number,
	threshold: number = SOLID_BG_FOREGROUND_ALPHA_THRESHOLD
): SolidBackgroundBounds | null {
	let left = width;
	let top = height;
	let right = -1;
	let bottom = -1;
	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			if (data[(y * width + x) * 4 + 3] < threshold) continue;
			if (x < left) left = x;
			if (y < top) top = y;
			if (x > right) right = x;
			if (y > bottom) bottom = y;
		}
	}
	if (right < left || bottom < top) return null;
	return {
		left,
		top,
		right,
		bottom,
		width: right - left + 1,
		height: bottom - top + 1,
	};
}

/**
 * Pure non-throwing RGBA solid-background analyzer for both interactive preview and final output.
 * - Preserves already-transparent originals untouched (`preserve-original`).
 * - Estimates perimeter median color and uniformity (within RGB distance 36).
 * - Seeds 4-connected BFS exclusively from matching perimeter pixels (never interior taps).
 * - Applies anti-aliased feathering only along subject-adjacent boundary pixels so distant edge noise
 *   becomes fully transparent (alpha = 0) and never leaves 1-px disconnected remnants.
 * - Computes removedCoverage from final output pixels with alpha < 16.
 */
export function analyzeSolidBackgroundRgba(
	sourceData: Uint8ClampedArray,
	width: number,
	height: number,
	options: SolidBackgroundOptions = {}
): SolidBackgroundAnalysis {
	if (hasRgbaTransparency(sourceData)) {
		return { status: "preserve-original", width, height };
	}

	const totalPixels = width * height;
	const data = new Uint8ClampedArray(sourceData);
	const perimeter = detectPerimeterBackground(data, width, height);
	const targetColor: RgbColor = options.targetColor
		? [
				Math.max(0, Math.min(255, Math.round(options.targetColor[0]))),
				Math.max(0, Math.min(255, Math.round(options.targetColor[1]))),
				Math.max(0, Math.min(255, Math.round(options.targetColor[2]))),
		  ]
		: perimeter.color;
	const sensitivity = clampSensitivity(options.sensitivity ?? SOLID_BG_DEFAULT_SENSITIVITY);

	const seen = new Uint8Array(totalPixels);
	const queue = new Int32Array(totalPixels);
	let head = 0;
	let tail = 0;

	const visit = (x: number, y: number) => {
		if (x < 0 || y < 0 || x >= width || y >= height) return;
		const pixel = y * width + x;
		if (seen[pixel]) return;
		const index = pixel * 4;
		if (rgbDistance(data, index, targetColor) > sensitivity) return;
		seen[pixel] = 1;
		queue[tail] = pixel;
		tail += 1;
	};

	// Seed strictly from all four edges of the image, never from an interior point.
	if (width > 0 && height > 0) {
		for (let x = 0; x < width; x += 1) {
			visit(x, 0);
			if (height > 1) visit(x, height - 1);
		}
		for (let y = 1; y < height - 1; y += 1) {
			visit(0, y);
			if (width > 1) visit(width - 1, y);
		}
	}

	// Strictly 4-connected traversal so diagonal 1-px outlines still protect enclosed details.
	while (head < tail) {
		const pixel = queue[head];
		head += 1;
		const x = pixel % width;
		const y = Math.floor(pixel / width);
		visit(x - 1, y);
		visit(x + 1, y);
		visit(x, y - 1);
		visit(x, y + 1);
	}

	const fullyRemovedDistance = sensitivity * FEATHER_START_RATIO;
	const featherSpan = Math.max(1, sensitivity - fullyRemovedDistance);

	const isAdjacentToForeground = (x: number, y: number): boolean => {
		if (x > 0 && !seen[y * width + (x - 1)]) return true;
		if (x + 1 < width && !seen[y * width + (x + 1)]) return true;
		if (y > 0 && !seen[(y - 1) * width + x]) return true;
		if (y + 1 < height && !seen[(y + 1) * width + x]) return true;
		return false;
	};

	for (let pixel = 0; pixel < totalPixels; pixel += 1) {
		if (!seen[pixel]) continue;
		const index = pixel * 4;
		const distance = rgbDistance(data, index, targetColor);
		if (distance <= fullyRemovedDistance) {
			data[index + 3] = 0;
			continue;
		}
		const x = pixel % width;
		const y = Math.floor(pixel / width);
		if (!isAdjacentToForeground(x, y)) {
			// Distant noisy background pixel away from the subject edge: clear fully to prevent remnants.
			data[index + 3] = 0;
			continue;
		}
		const alpha = Math.max(
			0,
			Math.min(255, Math.round(((distance - fullyRemovedDistance) / featherSpan) * 255))
		);
		data[index + 3] = alpha;
	}

	// Measure final coverage from actual output alpha < 16 (matching die-cut alpha tracing threshold).
	let removedPixels = 0;
	for (let pixel = 0; pixel < totalPixels; pixel += 1) {
		if (data[pixel * 4 + 3] < SOLID_BG_FOREGROUND_ALPHA_THRESHOLD) {
			removedPixels += 1;
		}
	}
	const remainingPixels = totalPixels - removedPixels;
	const removedCoverage = totalPixels > 0 ? removedPixels / totalPixels : 0;
	const isEmpty = remainingPixels === 0;
	const isUnchanged = removedPixels === 0;
	const bounds = isEmpty ? null : getAlphaBounds(data, width, height);

	const warnings: SolidBackgroundWarningCode[] = [];
	if (!perimeter.isUniformSuggestion) {
		warnings.push("low-uniformity");
	}
	if (isEmpty) {
		warnings.push("empty-output");
	} else if (isUnchanged) {
		warnings.push("unchanged-output");
	} else {
		if (removedCoverage < SOLID_BG_MIN_COVERAGE) {
			warnings.push("low-coverage");
		}
		if (removedCoverage > SOLID_BG_MAX_COVERAGE) {
			warnings.push("high-coverage");
		}
	}

	return {
		status: "analyzed",
		width,
		height,
		data,
		bounds,
		perimeter,
		targetColor,
		sensitivity,
		visitedPixels: tail,
		removedPixels,
		remainingPixels,
		totalPixels,
		removedCoverage,
		isEmpty,
		isUnchanged,
		canApply: !isEmpty && !isUnchanged,
		warnings,
	};
}

/**
 * Pure RGBA solid-background removal logic (unit-testable without DOM).
 * Transparent originals (including padded PNGs and opaque white edging) are returned untouched
 * so aspect ratio, transparent padding, and white ink are preserved without lossy re-encoding.
 */
export function processSolidBackgroundRgba(
	sourceData: Uint8ClampedArray,
	width: number,
	height: number,
	options: SolidBackgroundOptions = {}
): SolidBackgroundAnalysisResult {
	const analysis = analyzeSolidBackgroundRgba(sourceData, width, height, options);
	if (analysis.status === "preserve-original") {
		return { status: "preserve-original" };
	}

	if (!options.allowUncertain && !options.targetColor && !analysis.perimeter.isUniformSuggestion) {
		throw new Error(
			"Nền chưa đủ đồng màu để tách tự động. Hãy chấm màu nền ở biên, chỉnh Độ nhạy hoặc giữ nền trong khung."
		);
	}
	if (analysis.isEmpty || !analysis.bounds) {
		throw new Error("Ảnh không còn phần hình nào sau khi tách nền.");
	}
	if (analysis.isUnchanged) {
		throw new Error(
			"Chưa tách được nền từ biên ảnh. Hãy chấm lại màu nền, tăng Độ nhạy hoặc giữ nền trong khung."
		);
	}
	if (!options.allowUncertain && analysis.removedCoverage < SOLID_BG_MIN_COVERAGE) {
		throw new Error(
			"Vùng nền tách được quá ít (<2%). Hãy chấm lại màu nền, tăng Độ nhạy hoặc giữ nền trong khung."
		);
	}

	return {
		status: "removed",
		data: analysis.data,
		bounds: analysis.bounds,
		removedPixels: analysis.removedPixels,
		removedCoverage: analysis.removedCoverage,
		targetColor: analysis.targetColor,
		sensitivity: analysis.sensitivity,
		perimeter: analysis.perimeter,
		warnings: analysis.warnings,
	};
}

/**
 * Encode RGBA pixels into a lossless PNG Blob retaining full canvas extent and alignment.
 * Never crops to tight alpha bounds and never falls back to lossy WebP.
 */
export async function encodeRgbaToLosslessPng(
	data: Uint8ClampedArray,
	width: number,
	height: number
): Promise<Blob> {
	if (typeof document === "undefined") {
		throw new Error("Canvas không khả dụng để tạo ảnh PNG đã tách nền.");
	}
	const canvas = document.createElement("canvas");
	try {
		canvas.width = width;
		canvas.height = height;
		const context = canvas.getContext("2d");
		if (!context) {
			throw new Error("Canvas không khả dụng để lưu ảnh đã tách nền.");
		}
		const imageData = context.createImageData(width, height);
		imageData.data.set(data);
		context.putImageData(imageData, 0, 0);
		const result = await new Promise<Blob | null>((resolve) => {
			if (typeof canvas.toBlob !== "function") {
				resolve(null);
				return;
			}
			canvas.toBlob(resolve, "image/png");
		});
		if (!result || result.size <= 0) {
			throw new Error("Không tạo được ảnh PNG đã tách nền.");
		}
		const bytes = new Uint8Array(await result.arrayBuffer());
		const sniffed = sniffImageBytes(bytes);
		if (sniffed.mime !== "image/png" || sniffed.width !== width || sniffed.height !== height) {
			throw new Error("Ảnh đầu ra sau khi tách nền không đúng định dạng PNG lossless.");
		}
		return new Blob([bytes], { type: "image/png" });
	} finally {
		canvas.width = 0;
		canvas.height = 0;
	}
}

export type DecodedRgbaBuffer = {
	data: Uint8ClampedArray;
	width: number;
	height: number;
	sourceWidth: number;
	sourceHeight: number;
};

/**
 * Decode an image Blob into a bounded RGBA buffer respecting EXIF orientation.
 */
export async function decodeBlobToRgba(
	source: Blob,
	maxDimension: number = SOLID_BG_MAX_OUTPUT_DIMENSION
): Promise<DecodedRgbaBuffer> {
	if (typeof window === "undefined" || typeof document === "undefined") {
		throw new Error("Tách nền chỉ khả dụng trong trình duyệt.");
	}
	const bitmap = await createImageBitmap(source);
	const canvas = document.createElement("canvas");
	try {
		const sourceWidth = bitmap.width;
		const sourceHeight = bitmap.height;
		const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
		const width = Math.max(1, Math.round(sourceWidth * scale));
		const height = Math.max(1, Math.round(sourceHeight * scale));
		canvas.width = width;
		canvas.height = height;
		const context = canvas.getContext("2d", { willReadFrequently: true });
		if (!context) throw new Error("Canvas không khả dụng để tách nền.");
		context.clearRect(0, 0, width, height);
		context.drawImage(bitmap, 0, 0, width, height);
		const pixels = context.getImageData(0, 0, width, height);
		return {
			data: new Uint8ClampedArray(pixels.data),
			width,
			height,
			sourceWidth,
			sourceHeight,
		};
	} finally {
		canvas.width = 0;
		canvas.height = 0;
		bitmap.close();
	}
}

export type SolidBackgroundExecutionResult =
	| { status: "preserve-original"; width: number; height: number }
	| {
			status: "removed";
			blob: Blob;
			width: number;
			height: number;
			analysis: Extract<SolidBackgroundAnalysis, { status: "analyzed" }>;
	  };

/**
 * Full browser pipeline: decode at up to 2048 px (preserving EXIF orientation),
 * run edge-connected removal, verify non-empty/non-unchanged final alpha, and encode lossless PNG
 * retaining full canvas extent and alignment.
 */
export async function runSolidBackgroundRemoval(
	source: Blob,
	options: SolidBackgroundOptions & { maxDimension?: number } = {}
): Promise<SolidBackgroundExecutionResult> {
	const decoded = await decodeBlobToRgba(
		source,
		options.maxDimension ?? SOLID_BG_MAX_OUTPUT_DIMENSION
	);
	const analysis = analyzeSolidBackgroundRgba(decoded.data, decoded.width, decoded.height, options);
	if (analysis.status === "preserve-original") {
		return { status: "preserve-original", width: decoded.width, height: decoded.height };
	}
	if (!analysis.canApply) {
		throw new Error(
			analysis.isEmpty
				? "Ảnh không còn phần hình nào sau khi tách nền."
				: "Chưa tách được nền từ biên ảnh. Hãy chấm lại màu nền hoặc tăng Độ nhạy."
		);
	}
	const blob = await encodeRgbaToLosslessPng(analysis.data, analysis.width, analysis.height);
	return {
		status: "removed",
		blob,
		width: analysis.width,
		height: analysis.height,
		analysis,
	};
}

/**
 * Legacy convenience wrapper: removes a connected solid background on opaque inputs
 * and returns a lossless PNG Blob (or `null` when the input is already transparent).
 */
export async function removeSolidBackground(
	source: Blob,
	options: SolidBackgroundOptions = {}
): Promise<Blob | null> {
	const decoded = await decodeBlobToRgba(source, SOLID_BG_MAX_OUTPUT_DIMENSION);
	const result = processSolidBackgroundRgba(decoded.data, decoded.width, decoded.height, options);
	if (result.status === "preserve-original") return null;
	return encodeRgbaToLosslessPng(result.data, decoded.width, decoded.height);
}
