import type { FrameSvgData } from "../geometry/frameSvg";

export type HardwareMetalFinish = "silver" | "gold";
export type HardwarePartId = "jumpring" | "link" | "splitring";
export type Vec3Tuple = readonly [number, number, number];

export type HardwareMetalPreset = {
	readonly color: string;
	readonly metalness: number;
	readonly roughness: number;
	readonly fallbackRoughness: number;
	readonly envMapIntensity: number;
};

export type HardwareHoleAnchor = {
	readonly x: number;
	readonly y: number;
	readonly z: number;
	readonly worldPerUnit: number;
	readonly holeRadiusMm: number;
};

export type HardwarePartTransform = {
	readonly id: HardwarePartId;
	readonly url: string;
	/** Position relative to the hole anchor in scene millimeters (world units). */
	readonly positionMm: Vec3Tuple;
	/** Same offset in root-local glTF meters so applying rootScale once lands at positionMm. */
	readonly positionMeters: Vec3Tuple;
	/** Euler XYZ rotation in radians. */
	readonly rotationRad: Vec3Tuple;
	/** Optional per-part local scale (defaults to [1, 1, 1]; only jumpring adjusts to clear thick acrylic/tall lugs). */
	readonly scale?: Vec3Tuple;
	readonly index?: number;
};

/** Bevel thickness per face matching KeychainMesh ExtrudeGeometry bevelThickness (mm). */
export const ACRYLIC_BEVEL_THICKNESS_MM = 0.25;
/** Minimum physical radial/axial clearance around the acrylic lug so jump ring never clips into PMMA. */
export const JUMPRING_LUG_CLEARANCE_MM = 0.5;
/** Cap wire-width scale on tall-lug jump rings so front silhouette remains proportionate. */
export const MAX_JUMPRING_WIRE_SCALE = 1.35;

export type HardwareAssemblyLayout = {
	readonly anchor: HardwareHoleAnchor;
	/** Single m -> mm conversion applied once on the hardware root group (never scaled by sizeCm). */
	readonly rootScale: number;
	readonly linkCount: number;
	readonly parts: readonly HardwarePartTransform[];
	readonly jumpring: HardwarePartTransform;
	readonly links: readonly HardwarePartTransform[];
	readonly splitring: HardwarePartTransform;
};

/** Single glTF meters -> scene millimeters conversion factor. */
export const GLTF_METERS_TO_MM = 1000;

/** Default number of alternating chain links (even count keeps hole -> jumpring -> link -> link -> splitring orthogonal). */
export const DEFAULT_CHAIN_LINK_COUNT = 2;

export const HARDWARE_3D_ASSET_URLS = {
	jumpring: "/keychain/3d/xbox360-jumpring-web.glb",
	link: "/keychain/3d/xbox360-link-web.glb",
	splitring: "/keychain/3d/xbox360-splitring-web.glb",
} as const satisfies Record<HardwarePartId, string>;

export const KEYCHAIN_HDRI_URL = "/keychain/3d/hotel_room_1k.hdr";

/**
 * Nominal millimeter dimensions of the shipped MIT web-LOD GLBs (measured after * 1000 m -> mm).
 * Derived from upstream SDF definitions in `ChetasLua/xbox360-keychain-threejs/src/geometry/sdf.js`.
 */
export const HARDWARE_3D_PART_DIMENSIONS_MM = {
	jumpring: {
		outerDiameterMm: 7.11,
		innerRadiusMm: 2.45,
		outerRadiusMm: 3.55,
		wireDiameterMm: 1.11,
		holeClearanceInsetMm: 0.45,
	},
	link: {
		outerLengthMm: 6.64,
		outerWidthMm: 3.44,
		wireDiameterMm: 0.84,
		innerHalfHeightMm: 2.48,
		stepMm: 4.8,
	},
	splitring: {
		outerDiameterMm: 24.52,
		innerRadiusMm: 10.75,
		outerRadiusMm: 12.26,
		thicknessMm: 2.76,
	},
} as const;

/**
 * Read-only illustrative ring-to-hardware visualization mapping.
 * All catalog rings remain `approval: "unapproved-demo"` in `data/keychain/catalog.ts`.
 * `ring-01` is intentionally mapped to silver 3D hardware while 2D/PNG keep the legacy sprite.
 */
export const RING_HARDWARE_MAPPING: Readonly<Record<string, HardwareMetalFinish | null>> = {
	"ring-01": "silver",
	"ring-02": null,
	"ring-03": "silver",
	"ring-04": "silver",
	"ring-05": null,
	"ring-06": null,
	"ring-07": "gold",
	"ring-08": null,
	"ring-09": null,
	"ring-10": null,
};

export const HARDWARE_METAL_PRESETS: Readonly<Record<HardwareMetalFinish, HardwareMetalPreset>> = {
	silver: {
		color: "#d4d6d9",
		metalness: 1.0,
		roughness: 0.16,
		fallbackRoughness: 0.34,
		envMapIntensity: 1.15,
	},
	gold: {
		color: "#d9b45b",
		metalness: 1.0,
		roughness: 0.18,
		fallbackRoughness: 0.36,
		envMapIntensity: 1.15,
	},
};

const toMeters = (positionMm: Vec3Tuple): Vec3Tuple => [
	positionMm[0] / GLTF_METERS_TO_MM,
	positionMm[1] / GLTF_METERS_TO_MM,
	positionMm[2] / GLTF_METERS_TO_MM,
];

/**
 * Returns whether enhanced PBR 3D preview mode is active.
 * Callers in client bundles should pass `{ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: process.env.NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED }`
 * so bundlers inline the public env var statically.
 */
export function isEnhanced3dPreviewEnabled(
	env?: Record<string, string | undefined>,
	search?: string,
): boolean {
	const resolvedEnv = env ?? (typeof process !== "undefined" ? process.env : {});
	const rawFlag = resolvedEnv.NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED;
	if (typeof rawFlag === "string" && rawFlag.trim().toLowerCase() === "false") {
		return false;
	}
	const resolvedSearch = search ?? (typeof window !== "undefined" ? window.location.search : "");
	if (resolvedSearch) {
		const params = new URLSearchParams(resolvedSearch);
		if (params.get("legacy3d") === "1") {
			return false;
		}
	}
	return true;
}

export function getHardwareMetalForRing(ringId: string): HardwareMetalFinish | null {
	return Object.prototype.hasOwnProperty.call(RING_HARDWARE_MAPPING, ringId)
		? RING_HARDWARE_MAPPING[ringId]
		: null;
}

export function getHardwareMetalPreset(finish: HardwareMetalFinish): HardwareMetalPreset {
	return HARDWARE_METAL_PRESETS[finish];
}

export function metersToMillimeters(valueMeters: number): number {
	return valueMeters * GLTF_METERS_TO_MM;
}

/**
 * Computes the world-space Ø4 mm hole anchor in millimeters matching `KeychainMesh` and `RingPlane`
 * for both `frame` and smooth `die-cut` `FrameSvgData`.
 */
export function getWorldHoleAnchor(frame: FrameSvgData, sizeCm: number): HardwareHoleAnchor {
	const [minX, minY, viewWidth, viewHeight] = frame.viewBox;
	const maxDim = Math.max(viewWidth, viewHeight);
	if (!Number.isFinite(maxDim) || maxDim <= 0) {
		throw new Error("Invalid frame viewBox dimensions for 3D hardware anchor.");
	}
	if (!Number.isFinite(sizeCm) || sizeCm <= 0) {
		throw new Error("Invalid keychain sizeCm for 3D hardware anchor.");
	}
	const worldPerUnit = (sizeCm * 10) / maxDim;
	return {
		x: (frame.hole.cx - (minX + viewWidth / 2)) * worldPerUnit,
		y: (minY + viewHeight / 2 - frame.hole.cy) * worldPerUnit,
		z: 0,
		worldPerUnit,
		holeRadiusMm: frame.hole.radiusMm,
	};
}

/**
 * Builds deterministic real-world millimeter transforms for the 3-part hardware assembly.
 * `rootScale`, `link`, and `splitring` stay fixed in physical millimeters independent of `sizeCm`;
 * only `jumpring` expands when required so it clears thick acrylic (`5 mm` + bevels) or tall lugs (`10 cm`).
 */
export function buildHardwareAssemblyLayout(
	frame: FrameSvgData,
	sizeCm: number,
	options?: { linkCount?: number; thicknessMm?: number },
): HardwareAssemblyLayout {
	const anchor = getWorldHoleAnchor(frame, sizeCm);
	const rawLinkCount = options?.linkCount ?? DEFAULT_CHAIN_LINK_COUNT;
	const linkCount = Math.max(1, Math.floor(rawLinkCount));
	const thicknessMm = Math.max(0, options?.thicknessMm ?? 3);

	const jr = HARDWARE_3D_PART_DIMENSIONS_MM.jumpring;
	const lk = HARDWARE_3D_PART_DIMENSIONS_MM.link;
	const sr = HARDWARE_3D_PART_DIMENSIONS_MM.splitring;

	const minY = frame.viewBox[1];
	const lugTopDistanceMm = Math.max(anchor.holeRadiusMm, (frame.hole.cy - minY) * anchor.worldPerUnit);
	const lugTopWallMm = Math.max(0, lugTopDistanceMm - anchor.holeRadiusMm);

	// Jump ring rotated 90° around Y into the YZ plane: local X->world Z (thickness), local Y->world Y (lug wall), local Z->world X (wire width).
	const baseInnerDiaMm = jr.innerRadiusMm * 2;
	const totalAcrylicThicknessMm = thicknessMm + ACRYLIC_BEVEL_THICKNESS_MM * 2;
	const requiredInnerDiaZMm = totalAcrylicThicknessMm + JUMPRING_LUG_CLEARANCE_MM;
	const requiredInnerDiaYMm = lugTopWallMm + JUMPRING_LUG_CLEARANCE_MM + jr.holeClearanceInsetMm;
	const jrScaleYZ = Math.max(1, requiredInnerDiaZMm / baseInnerDiaMm, requiredInnerDiaYMm / baseInnerDiaMm);
	const jrWireScale = Math.min(jrScaleYZ, MAX_JUMPRING_WIRE_SCALE);
	const effectiveJrInnerRadiusMm = jr.innerRadiusMm * jrScaleYZ;

	const jumpringY = anchor.holeRadiusMm + effectiveJrInnerRadiusMm - jr.holeClearanceInsetMm;
	const jumpringMm: Vec3Tuple = [0, jumpringY, 0];
	const jumpring: HardwarePartTransform = {
		id: "jumpring",
		url: HARDWARE_3D_ASSET_URLS.jumpring,
		positionMm: jumpringMm,
		positionMeters: toMeters(jumpringMm),
		rotationRad: [0, Math.PI / 2, 0],
		scale: [jrScaleYZ, jrScaleYZ, jrWireScale],
	};

	// First link sits in XY (0° around Y) hooking onto the YZ jump ring; subsequent links alternate 90° around Y.
	const firstLinkY = jumpringY + effectiveJrInnerRadiusMm + lk.innerHalfHeightMm;
	const links: HardwarePartTransform[] = [];
	for (let index = 0; index < linkCount; index += 1) {
		const linkY = firstLinkY + index * lk.stepMm;
		const positionMm: Vec3Tuple = [0, linkY, 0];
		links.push({
			id: "link",
			url: HARDWARE_3D_ASSET_URLS.link,
			positionMm,
			positionMeters: toMeters(positionMm),
			rotationRad: [0, index % 2 === 0 ? 0 : Math.PI / 2, 0],
			scale: [1, 1, 1],
			index,
		});
	}

	// Split ring faces ±Z in the XY plane above the top link, contacting the top link's inner edge cleanly.
	const topLinkY = links[links.length - 1].positionMm[1];
	const splitringY = topLinkY + lk.innerHalfHeightMm + sr.innerRadiusMm;
	const splitringMm: Vec3Tuple = [0, splitringY, 0];
	const splitring: HardwarePartTransform = {
		id: "splitring",
		url: HARDWARE_3D_ASSET_URLS.splitring,
		positionMm: splitringMm,
		positionMeters: toMeters(splitringMm),
		rotationRad: [0, 0, 0],
		scale: [1, 1, 1],
	};

	return {
		anchor,
		rootScale: GLTF_METERS_TO_MM,
		linkCount,
		parts: [jumpring, ...links, splitring],
		jumpring,
		links,
		splitring,
	};
}

/**
 * Computes a default front/back camera Z distance so large keychains (e.g., 10 cm)
 * fit charm + full 3D split ring comfortably inside the viewport while preserving 165 mm for <= 5 cm.
 */
export function getDefaultCameraDistance(
	frame: FrameSvgData,
	sizeCm: number,
	thicknessMm = 3,
	fovDeg = 44,
	minDistanceMm = 165,
): number {
	const layout = buildHardwareAssemblyLayout(frame, sizeCm, { thicknessMm });
	const viewHeightMm = frame.viewBox[3] * layout.anchor.worldPerUnit;
	const charmBottomMm = -viewHeightMm / 2;
	const splitringTopMm =
		layout.anchor.y + layout.splitring.positionMm[1] + HARDWARE_3D_PART_DIMENSIONS_MM.splitring.outerRadiusMm;
	const halfExtentY = Math.max(Math.abs(charmBottomMm), Math.abs(splitringTopMm));
	const halfFovRad = (fovDeg * Math.PI) / 360;
	const requiredDistance = (halfExtentY * 1.12) / Math.tan(halfFovRad);
	return Math.max(minDistanceMm, Math.ceil(requiredDistance));
}
