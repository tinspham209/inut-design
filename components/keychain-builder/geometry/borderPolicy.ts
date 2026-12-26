import type { ImageTransform, KeychainConfig } from "../types";
import { getFaceImageUrl } from "../image/imageFace";

export const DIE_CUT_UNITS_PER_MM = 10;
export const DIE_CUT_DEFAULT_BORDER_MM = 2.0;
export const DIE_CUT_DEFAULT_BORDER_PX = 20;
export const DIE_CUT_MIN_BORDER_MM = 0.5;
export const DIE_CUT_MIN_BORDER_PX = 5;
export const DIE_CUT_MAX_BORDER_MM = 6.0;
export const DIE_CUT_BORDER_STEP_MM = 0.5;
export const DIE_CUT_BORDER_STEP_PX = 5;

/** Fixed-frame border range stays in pixels (0..maxFrameCutBorderPx, step 1 px). */
export function getMaxFrameCutBorderPx(sizeCm: number): number {
	const safeSize = Number.isFinite(sizeCm) ? sizeCm : 5;
	return Math.max(4, Math.min(80, Math.floor((safeSize * 10 - 6) * 2)));
}

/**
 * Die-cut maximum border in millimeters:
 * Start from the existing size cap in controls, clamp to 6.0 mm, and floor to a 0.5 mm step.
 * Yields 4.5 mm at 3 cm and 6.0 mm at 4–10 cm.
 */
export function getMaxDieCutBorderMm(sizeCm: number): number {
	const safeSize = Number.isFinite(sizeCm) ? sizeCm : 5;
	const legacyMaxPx = Math.max(
		DIE_CUT_MIN_BORDER_PX,
		Math.min(80, Math.floor((safeSize * 10 - 6) * 2)),
	);
	const cappedMm = Math.min(DIE_CUT_MAX_BORDER_MM, legacyMaxPx / DIE_CUT_UNITS_PER_MM);
	return Math.max(
		DIE_CUT_MIN_BORDER_MM,
		Math.floor(cappedMm / DIE_CUT_BORDER_STEP_MM) * DIE_CUT_BORDER_STEP_MM,
	);
}

export function getMaxDieCutBorderPx(sizeCm: number): number {
	return Math.round(getMaxDieCutBorderMm(sizeCm) * DIE_CUT_UNITS_PER_MM);
}

export function cutBorderPxToMm(cutBorderPx: number): number {
	return cutBorderPx / DIE_CUT_UNITS_PER_MM;
}

export function borderMmToCutBorderPx(borderMm: number): number {
	return Math.round(borderMm * DIE_CUT_UNITS_PER_MM);
}

/**
 * Snap a raw mm value to the nearest 0.5 mm step (ties round up) and clamp into [0.5, maxMm].
 */
export function normalizeDieCutBorderMm(rawBorderMm: number, sizeCm: number): number {
	const maxMm = getMaxDieCutBorderMm(sizeCm);
	if (!Number.isFinite(rawBorderMm)) return DIE_CUT_DEFAULT_BORDER_MM;
	const clampedNonNeg = Math.max(0, rawBorderMm);
	const snapped = Math.floor(clampedNonNeg * 2 + 0.5) / 2;
	return Math.min(maxMm, Math.max(DIE_CUT_MIN_BORDER_MM, snapped));
}

/**
 * Normalize v1 cutBorderPx for die-cut mode using the shared 10 units/mm policy,
 * nearest 0.5 mm step (ties up), minimum 0.5 mm, and size-dependent max (4.5 mm at 3 cm, 6.0 mm otherwise).
 */
export function normalizeDieCutBorderPx(
	rawCutBorderPx: number | undefined,
	sizeCm: number,
): number {
	const effectiveRaw = rawCutBorderPx ?? DIE_CUT_DEFAULT_BORDER_PX;
	const normalizedMm = normalizeDieCutBorderMm(cutBorderPxToMm(effectiveRaw), sizeCm);
	return borderMmToCutBorderPx(normalizedMm);
}

/** Effective physical die-cut border in mm shared by controls, reducer, worker, inspection and proof. */
export function getEffectiveDieCutBorderMm(
	config: Pick<KeychainConfig, "sizeCm" | "cutBorderPx">,
): number {
	return normalizeDieCutBorderMm(
		cutBorderPxToMm(config.cutBorderPx ?? DIE_CUT_DEFAULT_BORDER_PX),
		config.sizeCm,
	);
}

export function formatMmLabel(mm: number): string {
	return `${mm.toFixed(1)} mm`;
}

/** Normalize rotation degrees into [0, 360) with clean floating-point rounding. */
export function normalizeRotationDeg(rotation: number): number {
	if (!Number.isFinite(rotation)) return 0;
	const normalized = ((rotation % 360) + 360) % 360;
	return Math.abs(normalized - 360) < 1e-6 || Math.abs(normalized) < 1e-6
		? 0
		: Number(normalized.toFixed(4));
}

/** Lock independent front pan (xMm, yMm) and artwork zoom (scale) for die-cut mode while preserving rotation & flipX. */
export function lockDieCutFrontTransform(transform: ImageTransform): ImageTransform {
	return {
		xMm: 0,
		yMm: 0,
		scale: 1,
		rotation: normalizeRotationDeg(transform.rotation),
		flipX: Boolean(transform.flipX),
	};
}

export function hasDieCutFrontPanOrZoom(transform: ImageTransform | undefined): boolean {
	if (!transform) return false;
	return (
		Math.abs(transform.xMm) > 1e-4 ||
		Math.abs(transform.yMm) > 1e-4 ||
		Math.abs(transform.scale - 1) > 1e-4
	);
}

export type DieCutAdjustmentSummary = {
	adjusted: boolean;
	borderAdjusted: boolean;
	transformAdjusted: boolean;
	oldBorderMm?: number;
	newBorderMm?: number;
	messages: string[];
	summaryVi: string | null;
};

/**
 * Normalize an active die-cut draft config without mutating the input snapshot.
 * Returns both the normalized config and a human-readable Vietnamese explanation of any adjustment.
 */
export function normalizeDieCutDraftConfig(config: KeychainConfig): {
	config: KeychainConfig;
	adjustment: DieCutAdjustmentSummary;
} {
	if (config.shape.type !== "die-cut") {
		return {
			config,
			adjustment: {
				adjusted: false,
				borderAdjusted: false,
				transformAdjusted: false,
				messages: [],
				summaryVi: null,
			},
		};
	}

	const rawCutBorderPx = config.cutBorderPx ?? DIE_CUT_DEFAULT_BORDER_PX;
	const oldBorderMm = Math.max(0, rawCutBorderPx) / DIE_CUT_UNITS_PER_MM;
	const nextCutBorderPx = normalizeDieCutBorderPx(rawCutBorderPx, config.sizeCm);
	const newBorderMm = nextCutBorderPx / DIE_CUT_UNITS_PER_MM;
	const borderAdjusted = Math.abs(rawCutBorderPx - nextCutBorderPx) > 1e-6;

	const transformAdjusted = hasDieCutFrontPanOrZoom(config.front.transform);
	const nextFrontTransform = lockDieCutFrontTransform(config.front.transform);

	const messages: string[] = [];
	if (borderAdjusted) {
		const maxMm = getMaxDieCutBorderMm(config.sizeCm);
		const reason =
			oldBorderMm < DIE_CUT_MIN_BORDER_MM
				? `tối thiểu ${DIE_CUT_MIN_BORDER_MM.toFixed(1)} mm`
				: oldBorderMm > maxMm
					? `tối đa ${maxMm.toFixed(1)} mm ở cỡ ${config.sizeCm} cm`
					: `làm tròn theo bước ${DIE_CUT_BORDER_STEP_MM.toFixed(1)} mm`;
		messages.push(
			`Viền cắt theo ảnh đã được điều chỉnh từ ${oldBorderMm.toFixed(1)} mm sang ${newBorderMm.toFixed(1)} mm (${reason}).`,
		);
	}
	if (transformAdjusted) {
		messages.push(
			"Đã căn giữa và đặt lại tỉ lệ 100% ảnh mặt trước để khớp khít viền cắt (giữ nguyên góc xoay/lật).",
		);
	}

	const adjusted = borderAdjusted || transformAdjusted;
	const nextConfig: KeychainConfig = adjusted
		? {
				...config,
				cutBorderPx: nextCutBorderPx,
				front: {
					...config.front,
					transform: nextFrontTransform,
				},
			}
		: config;

	return {
		config: nextConfig,
		adjustment: {
			adjusted,
			borderAdjusted,
			transformAdjusted,
			...(borderAdjusted ? { oldBorderMm, newBorderMm } : {}),
			messages,
			summaryVi: messages.length > 0 ? messages.join(" ") : null,
		},
	};
}

/** Canonical cache/request key for die-cut geometry including effective source, size, border, and oriented front transform. */
export function getDieCutGeometryCacheKey(candidate: KeychainConfig): string {
	if (candidate.shape.type !== "die-cut") return "";
	const effectiveBorderPx = normalizeDieCutBorderPx(candidate.cutBorderPx, candidate.sizeCm);
	const rotation = normalizeRotationDeg(candidate.front.transform.rotation);
	const flipX = Boolean(candidate.front.transform.flipX);
	return [
		getFaceImageUrl(candidate.front) || "",
		candidate.sizeCm,
		effectiveBorderPx,
		rotation,
		flipX ? 1 : 0,
		candidate.shape.paddingMm,
		candidate.shape.smoothness,
	].join("|");
}
