import type { KeychainConfig } from "../types";

export type CameraViewPreset = "front" | "oblique" | "back";
export type StageBackdropId = "dark" | "neutral" | "light";
export type BackTextureOrientation =
	| "match-front-unmirrored"
	| "mirror-before-transform"
	| "solid-fill";

export type CameraPresetPose = {
	readonly preset: CameraViewPreset;
	readonly position: readonly [number, number, number];
	readonly target: readonly [number, number, number];
	readonly up: readonly [number, number, number];
};

export type StageBackdropPalette = {
	readonly id: StageBackdropId;
	readonly label: string;
	readonly swatch: string;
	readonly swatchBorder: string;
	readonly surfaceBg: string;
	readonly gridColor: string;
	readonly borderColor: string;
	readonly statusText: string;
	readonly errorText: string;
	readonly loadingOverlayBg: string;
	readonly chipBg: string;
	readonly chipBorder: string;
	readonly chipText: string;
	readonly chipErrorText: string;
};

/** 3/4 oblique viewing angles (degrees) showcasing acrylic thickness, bevels, and 3D hardware. */
export const OBLIQUE_AZIMUTH_DEG = 32;
export const OBLIQUE_ELEVATION_DEG = 16;

export const CAMERA_VIEW_PRESETS: ReadonlyArray<{
	readonly id: CameraViewPreset;
	readonly label: string;
	readonly ariaLabel: string;
}> = [
	{ id: "front", label: "Trước", ariaLabel: "Góc nhìn mặt trước" },
	{ id: "oblique", label: "Nghiêng", ariaLabel: "Góc nhìn nghiêng 3/4" },
	{ id: "back", label: "Sau", ariaLabel: "Góc nhìn mặt sau" },
];

export const STAGE_BACKDROPS: Readonly<Record<StageBackdropId, StageBackdropPalette>> = {
	dark: {
		id: "dark",
		label: "Tối",
		swatch: "#17181e",
		swatchBorder: "#565864",
		surfaceBg: "#17181e",
		gridColor: "#ffffff05",
		borderColor: "#2d2e35",
		statusText: "#d6d7df",
		errorText: "#ff8a80",
		loadingOverlayBg: "rgba(23, 24, 30, 0.86)",
		chipBg: "rgba(16, 17, 22, 0.88)",
		chipBorder: "#3c3e48",
		chipText: "#e6e7ee",
		chipErrorText: "#ff9f96",
	},
	neutral: {
		id: "neutral",
		label: "Trung tính",
		swatch: "#6e7380",
		swatchBorder: "#9aa0ae",
		surfaceBg: "#6e7380",
		gridColor: "#ffffff14",
		borderColor: "#585d68",
		statusText: "#ffffff",
		errorText: "#ffffff",
		loadingOverlayBg: "rgba(42, 46, 56, 0.88)",
		chipBg: "rgba(16, 17, 22, 0.90)",
		chipBorder: "#525663",
		chipText: "#f4f5f8",
		chipErrorText: "#ff9f96",
	},
	light: {
		id: "light",
		label: "Sáng",
		swatch: "#eef1f5",
		swatchBorder: "#b2bac6",
		surfaceBg: "#eef1f5",
		gridColor: "#0f172a12",
		borderColor: "#c8ced8",
		statusText: "#1f2430",
		errorText: "#b3261e",
		loadingOverlayBg: "rgba(238, 241, 245, 0.90)",
		chipBg: "rgba(16, 17, 22, 0.90)",
		chipBorder: "#3d424e",
		chipText: "#f4f5f8",
		chipErrorText: "#ff9f96",
	},
};

export const STAGE_BACKDROP_LIST: ReadonlyArray<StageBackdropPalette> = [
	STAGE_BACKDROPS.dark,
	STAGE_BACKDROPS.neutral,
	STAGE_BACKDROPS.light,
];

export function getStageBackdropPalette(backdrop: StageBackdropId): StageBackdropPalette {
	return STAGE_BACKDROPS[backdrop] ?? STAGE_BACKDROPS.dark;
}

/**
 * Computes deterministic camera pose at radius `distance` for front, 3/4 oblique, or back presets.
 * Vector magnitude always equals `distance` so `getDefaultCameraDistance(frame, sizeCm, thicknessMm)`
 * frames the full keychain consistently across 3–10 cm and 2–5 mm.
 */
export function getCameraPresetPose(preset: CameraViewPreset, distance: number): CameraPresetPose {
	if (!Number.isFinite(distance) || distance <= 0) {
		throw new Error("Invalid camera distance for 3D view preset.");
	}
	if (preset === "front") {
		return { preset, position: [0, 0, distance], target: [0, 0, 0], up: [0, 1, 0] };
	}
	if (preset === "back") {
		return { preset, position: [0, 0, -distance], target: [0, 0, 0], up: [0, 1, 0] };
	}
	const az = (OBLIQUE_AZIMUTH_DEG * Math.PI) / 180;
	const el = (OBLIQUE_ELEVATION_DEG * Math.PI) / 180;
	const cosEl = Math.cos(el);
	return {
		preset,
		position: [
			distance * cosEl * Math.sin(az),
			distance * Math.sin(el),
			distance * cosEl * Math.cos(az),
		],
		target: [0, 0, 0],
		up: [0, 1, 0],
	};
}

/**
 * Resolves the straight-on reset camera preset for the active session face
 * without mutating `session.view` or `KeychainConfig`.
 */
export function getResetCameraPreset(view: "front" | "back"): CameraViewPreset {
	return view === "back" ? "back" : "front";
}

/**
 * Resolves the 3D rear-cap texture orientation rule across all five back modes.
 * Because the `-Z` mesh cap is already mirrored horizontally when viewed from behind,
 * `through-acrylic`/`mirror-front` stay unmirrored in texture space so front/back silhouettes align
 * pixel-for-pixel, while `custom` mirrors around its center before applying user transforms so text
 * reads forward from `-Z`.
 */
export function get3dBackTextureOrientation(
	backMode: KeychainConfig["backMode"]
): BackTextureOrientation {
	switch (backMode) {
		case "through-acrylic":
		case "mirror-front":
			return "match-front-unmirrored";
		case "custom":
			return "mirror-before-transform";
		case "white":
		case "material":
			return "solid-fill";
	}
}
