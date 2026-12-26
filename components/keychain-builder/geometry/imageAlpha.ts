import { normalizeRotationDeg } from "./borderPolicy";

export type AlphaSourcePlacement = {
	sourceWidth: number;
	sourceHeight: number;
	orientedWidth: number;
	orientedHeight: number;
	drawnWidthPx: number;
	drawnHeightPx: number;
	pivotX: number;
	pivotY: number;
	rotation: number;
	flipX: boolean;
};

export type AlphaMask = {
	width: number;
	height: number;
	alpha: Uint8Array;
	sourcePlacement?: AlphaSourcePlacement;
};

export type AlphaTransform = { rotation: number; flipX: boolean };

/**
 * Compute exact oriented canvas size and original-image placement without stretching
 * across 90° turns, flips, combined transforms, and legacy arbitrary angles.
 */
export function computeOrientedAlphaLayout(
	sourceWidth: number,
	sourceHeight: number,
	maxDimension = 2048,
	transform: AlphaTransform = { rotation: 0, flipX: false },
): AlphaSourcePlacement {
	const rotation = normalizeRotationDeg(transform.rotation);
	const flipX = Boolean(transform.flipX);
	const sourceScale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
	const scaledW = Math.max(1, Math.round(sourceWidth * sourceScale));
	const scaledH = Math.max(1, Math.round(sourceHeight * sourceScale));
	const radians = (rotation * Math.PI) / 180;
	const absCos = Math.abs(Math.cos(radians));
	const absSin = Math.abs(Math.sin(radians));
	// Exact integer dimensions for right-angle rotations avoid 1px rounding drift.
	const isRightAngle =
		Math.abs(rotation) < 1e-4 ||
		Math.abs(rotation - 90) < 1e-4 ||
		Math.abs(rotation - 180) < 1e-4 ||
		Math.abs(rotation - 270) < 1e-4;
	const rotatedWidth = isRightAngle
		? Math.abs(rotation - 90) < 1e-4 || Math.abs(rotation - 270) < 1e-4
			? scaledH
			: scaledW
		: scaledW * absCos + scaledH * absSin;
	const rotatedHeight = isRightAngle
		? Math.abs(rotation - 90) < 1e-4 || Math.abs(rotation - 270) < 1e-4
			? scaledW
			: scaledH
		: scaledH * absCos + scaledW * absSin;
	const rotatedScale = Math.min(1, maxDimension / Math.max(rotatedWidth, rotatedHeight));
	const orientedWidth = Math.max(1, Math.ceil(rotatedWidth * rotatedScale));
	const orientedHeight = Math.max(1, Math.ceil(rotatedHeight * rotatedScale));
	const drawnWidthPx = scaledW * rotatedScale;
	const drawnHeightPx = scaledH * rotatedScale;

	return {
		sourceWidth,
		sourceHeight,
		orientedWidth,
		orientedHeight,
		drawnWidthPx,
		drawnHeightPx,
		pivotX: orientedWidth / 2,
		pivotY: orientedHeight / 2,
		rotation,
		flipX,
	};
}

/**
 * Pure pixel-level orientation transform for binary AlphaMask (unit-testable in Node).
 * Matches extractImageAlpha canvas transform: translate(pivot) -> rotate(rotation) -> scale(flipX ? -1 : 1, 1) -> draw centered.
 */
export function transformAlphaMask(
	mask: AlphaMask,
	transform: AlphaTransform = { rotation: 0, flipX: false },
	maxDimension = 2048,
): AlphaMask {
	const layout = computeOrientedAlphaLayout(mask.width, mask.height, maxDimension, transform);
	const { orientedWidth: width, orientedHeight: height, drawnWidthPx, drawnHeightPx, pivotX, pivotY, rotation, flipX } = layout;
	const out = new Uint8Array(width * height);
	const radians = (rotation * Math.PI) / 180;
	const cosR = Math.cos(radians);
	const sinR = Math.sin(radians);
	const scaleX = mask.width / drawnWidthPx;
	const scaleY = mask.height / drawnHeightPx;

	for (let y = 0; y < height; y += 1) {
		const dy = y + 0.5 - pivotY;
		for (let x = 0; x < width; x += 1) {
			const dx = x + 0.5 - pivotX;
			// Inverse of: rotate(radians) * scale(flipX ? -1 : 1, 1)
			const rx = dx * cosR + dy * sinR;
			const ry = -dx * sinR + dy * cosR;
			const fx = flipX ? -rx : rx;
			const sx = Math.floor((fx + drawnWidthPx / 2) * scaleX);
			const sy = Math.floor((ry + drawnHeightPx / 2) * scaleY);
			if (sx >= 0 && sy >= 0 && sx < mask.width && sy < mask.height) {
				out[y * width + x] = mask.alpha[sy * mask.width + sx];
			}
		}
	}

	return { width, height, alpha: out, sourcePlacement: layout };
}

export function extractImageAlpha(
	image: CanvasImageSource & { width: number; height: number },
	maxDimension = 2048,
	threshold = 16,
	transform: AlphaTransform = { rotation: 0, flipX: false },
): AlphaMask {
	if (
		!Number.isFinite(image.width) ||
		!Number.isFinite(image.height) ||
		image.width <= 0 ||
		image.height <= 0 ||
		!Number.isInteger(maxDimension) ||
		maxDimension < 1 ||
		!Number.isFinite(threshold) ||
		threshold < 0 ||
		threshold > 255
	) {
		throw new Error("Ảnh không hợp lệ để tạo đường viền");
	}
	if (!Number.isFinite(transform.rotation) || typeof transform.flipX !== "boolean") {
		throw new Error("Biến đổi ảnh không hợp lệ");
	}

	const layout = computeOrientedAlphaLayout(image.width, image.height, maxDimension, transform);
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
	if (!context) throw new Error("Canvas không khả dụng để xử lý alpha");
	try {
		context.translate(pivotX, pivotY);
		context.rotate(radians);
		context.scale(flipX ? -1 : 1, 1);
		context.drawImage(image, -drawnWidthPx / 2, -drawnHeightPx / 2, drawnWidthPx, drawnHeightPx);
		const pixels = context.getImageData(0, 0, width, height);
		const alpha = new Uint8Array(width * height);
		// Conservative threshold when downscaling very large images (>2048px) so thin 1px strokes survive.
		const downscaled = drawnWidthPx < image.width - 0.5 || drawnHeightPx < image.height - 0.5;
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
