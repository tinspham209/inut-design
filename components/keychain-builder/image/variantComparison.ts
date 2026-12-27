import { ACRYLICS, FRAMES, RINGS } from "@/data/keychain/catalog";
import { getEffectiveDieCutBorderMm } from "../geometry/borderPolicy";
import type { BackMode, ImageFace, KeychainConfig } from "../types";
import type { ImageAlphaKind } from "./inputSelection";

export type VariantSlotId = "A" | "B";

export type PreCropFrontState = {
	face: ImageFace;
	alphaKind?: ImageAlphaKind;
};

export type KeychainVariantSlot = {
	id: VariantSlotId;
	config: KeychainConfig;
	isDemoSample: boolean;
	frontAlphaKind?: ImageAlphaKind;
	preCropFront?: PreCropFrontState;
};

export type VariantComparisonState = {
	activeId: VariantSlotId;
	slots: Record<"A", KeychainVariantSlot> & Partial<Record<"B", KeychainVariantSlot>>;
};

export type VariantDifferenceItem = {
	id: "shape" | "ring" | "acrylic" | "thickness" | "size" | "backMode" | "artwork";
	label: string;
	valueA: string;
	valueB: string;
};

const BACK_MODE_LABELS: Record<BackMode, string> = {
	"through-acrylic": "Nhìn xuyên mica",
	white: "Phủ trắng",
	"mirror-front": "In đối xứng mặt trước",
	custom: "Ảnh mặt sau riêng",
	material: "Màu mica đặc",
};

function cloneImageRef(
	ref: ImageFace["image"] | undefined
): ImageFace["image"] | undefined {
	if (!ref) return undefined;
	return {
		_type: ref._type,
		asset: {
			_ref: ref.asset._ref,
			_type: ref.asset._type,
		},
	};
}

export function cloneImageFace(face: ImageFace): ImageFace {
	const cloned: ImageFace = {
		transform: {
			xMm: face.transform.xMm,
			yMm: face.transform.yMm,
			scale: face.transform.scale,
			rotation: face.transform.rotation,
			flipX: face.transform.flipX,
		},
	};
	if (face.image) cloned.image = cloneImageRef(face.image);
	if (face.processedImage) cloned.processedImage = cloneImageRef(face.processedImage);
	if (face.url !== undefined) cloned.url = face.url;
	if (face.processedUrl !== undefined) cloned.processedUrl = face.processedUrl;
	if (face.useProcessed !== undefined) cloned.useProcessed = face.useProcessed;
	return cloned;
}

/** Deep-clone a canonical KeychainConfig while keeping string URLs intact for reference-safe blob sharing. */
export function cloneKeychainConfig(config: KeychainConfig): KeychainConfig {
	const cloned: KeychainConfig = {
		version: config.version,
		ringId: config.ringId,
		shape:
			config.shape.type === "frame"
				? { type: "frame", frameId: config.shape.frameId }
				: {
						type: "die-cut",
						paddingMm: config.shape.paddingMm,
						smoothness: config.shape.smoothness,
				  },
		sizeCm: config.sizeCm,
		acrylicId: config.acrylicId,
		printSides: config.printSides,
		backMode: config.backMode,
		front: cloneImageFace(config.front),
		material: { thicknessMm: config.material.thicknessMm },
	};
	if (config.cutBorderPx !== undefined) {
		cloned.cutBorderPx = config.cutBorderPx;
	}
	if (config.backCustom) {
		cloned.backCustom = cloneImageFace(config.backCustom);
	}
	return cloned;
}

function clonePreCropFront(
	preCrop: PreCropFrontState | undefined
): PreCropFrontState | undefined {
	if (!preCrop) return undefined;
	return {
		face: cloneImageFace(preCrop.face),
		...(preCrop.alphaKind !== undefined ? { alphaKind: preCrop.alphaKind } : {}),
	};
}

function cloneSlot(slot: KeychainVariantSlot, id: VariantSlotId = slot.id): KeychainVariantSlot {
	return {
		id,
		config: cloneKeychainConfig(slot.config),
		isDemoSample: slot.isDemoSample,
		...(slot.frontAlphaKind !== undefined ? { frontAlphaKind: slot.frontAlphaKind } : {}),
		...(slot.preCropFront !== undefined
			? { preCropFront: clonePreCropFront(slot.preCropFront) }
			: {}),
	};
}

/** Return the Vietnamese display label for a variant slot. */
export function getVariantLabel(id: VariantSlotId): string {
	return id === "B" ? "Phương án B" : "Phương án A";
}

/** Return true when both Variant A and Variant B exist in the session. */
export function hasTwoVariants(state: VariantComparisonState): boolean {
	return Boolean(state.slots.B);
}

/** Initialize a clean single-variant session state containing only Phương án A. */
export function createInitialVariantState(
	config: KeychainConfig,
	isDemoSample = false,
	frontAlphaKind?: ImageAlphaKind
): VariantComparisonState {
	return {
		activeId: "A",
		slots: {
			A: {
				id: "A",
				config: cloneKeychainConfig(config),
				isDemoSample,
				...(frontAlphaKind !== undefined ? { frontAlphaKind } : {}),
			},
		},
	};
}

/** Clone the active variant into Phương án B and activate B. */
export function createVariantBFromActive(state: VariantComparisonState): VariantComparisonState {
	if (state.slots.B) {
		return state.activeId === "B" ? state : { ...state, activeId: "B" };
	}
	const source = state.slots[state.activeId] ?? state.slots.A;
	return {
		activeId: "B",
		slots: {
			A: state.slots.A,
			B: cloneSlot(source, "B"),
		},
	};
}

/** Switch active variant only when the target slot exists and is not already active. */
export function switchActiveVariant(
	state: VariantComparisonState,
	targetId: VariantSlotId
): VariantComparisonState {
	if (state.activeId === targetId) return state;
	if (!state.slots[targetId]) return state;
	return { ...state, activeId: targetId };
}

/** Update only the active variant slot without mutating the inactive slot. */
export function updateActiveVariant(
	state: VariantComparisonState,
	updater: (slot: KeychainVariantSlot) => KeychainVariantSlot
): VariantComparisonState {
	const current = state.slots[state.activeId] ?? state.slots.A;
	const nextSlot = updater(current);
	if (nextSlot === current) return state;
	return {
		...state,
		slots: {
			...state.slots,
			[state.activeId]: {
				...nextSlot,
				id: state.activeId,
			},
		},
	};
}

/**
 * Delete Variant A or Variant B when both exist, collapsing cleanly back to single-variant mode (slot A).
 * When deleting A, B's configuration and metadata are preserved in the surviving active slot.
 */
export function deleteVariant(
	state: VariantComparisonState,
	targetId: VariantSlotId
): VariantComparisonState {
	if (!state.slots.B) return state;
	const survivor = targetId === "A" ? state.slots.B : state.slots.A;
	return {
		activeId: "A",
		slots: {
			A: cloneSlot(survivor, "A"),
		},
	};
}

function collectFaceBlobUrls(face: ImageFace | undefined, target: Set<string>): void {
	if (!face) return;
	if (face.url?.startsWith("blob:")) target.add(face.url);
	if (face.processedUrl?.startsWith("blob:")) target.add(face.processedUrl);
}

/** Collect all local blob: URLs referenced across every existing variant slot in the session. */
export function collectReferencedBlobUrls(state: VariantComparisonState): Set<string> {
	const urls = new Set<string>();
	for (const slot of [state.slots.A, state.slots.B]) {
		if (!slot) continue;
		collectFaceBlobUrls(slot.config.front, urls);
		collectFaceBlobUrls(slot.config.backCustom, urls);
		collectFaceBlobUrls(slot.preCropFront?.face, urls);
	}
	return urls;
}

/** Return blob: URLs that were referenced in previousState but are no longer referenced in nextState. */
export function getOrphanedBlobUrls(
	previousState: VariantComparisonState,
	nextState: VariantComparisonState
): string[] {
	const prev = collectReferencedBlobUrls(previousState);
	const next = collectReferencedBlobUrls(nextState);
	const orphaned: string[] = [];
	for (const url of prev) {
		if (!next.has(url)) orphaned.push(url);
	}
	return orphaned;
}

function getShapeLabel(config: KeychainConfig): string {
	if (config.shape.type === "die-cut") {
		return `Cắt theo ảnh (viền ${getEffectiveDieCutBorderMm(config).toFixed(1)} mm)`;
	}
	const frameId = config.shape.frameId;
	const label = FRAMES.find((item) => item.id === frameId)?.label || frameId;
	return `Khung ${label}`;
}

function getRingLabel(ringId: string): string {
	return RINGS.find((item) => item.id === ringId)?.label || ringId;
}

function getAcrylicLabel(acrylicId: KeychainConfig["acrylicId"]): string {
	return ACRYLICS.find((item) => item.id === acrylicId)?.label || acrylicId;
}

function getFaceSignature(face: ImageFace | undefined): string {
	if (!face) return "";
	const t = face.transform;
	return JSON.stringify({
		url: face.url || "",
		processedUrl: face.processedUrl || "",
		useProcessed: Boolean(face.useProcessed),
		xMm: Math.round(t.xMm * 10) / 10,
		yMm: Math.round(t.yMm * 10) / 10,
		scale: Math.round(t.scale * 100) / 100,
		rotation: ((t.rotation % 360) + 360) % 360,
		flipX: Boolean(t.flipX),
	});
}

function describeArtworkState(slot: KeychainVariantSlot): string {
	if (slot.isDemoSample) return "Ảnh mẫu cục bộ";
	if (!slot.config.front.url) return "Chưa chọn ảnh";
	const t = slot.config.front.transform;
	const parts: string[] = [];
	if (slot.config.front.useProcessed && slot.config.front.processedUrl) {
		parts.push("đã tách nền");
	}
	if (Math.abs(t.scale - 1) >= 0.01) {
		parts.push(`tỉ lệ ${Math.round(t.scale * 100)}%`);
	}
	const rotation = ((t.rotation % 360) + 360) % 360;
	if (rotation !== 0) parts.push(`xoay ${rotation}°`);
	if (t.flipX) parts.push("lật ngang");
	if (Math.abs(t.xMm) >= 0.5 || Math.abs(t.yMm) >= 0.5) {
		parts.push("đã dịch chuyển");
	}
	if (slot.config.backMode === "custom" && slot.config.backCustom?.url) {
		parts.push("có ảnh mặt sau");
	}
	return parts.length > 0 ? `Ảnh riêng (${parts.join(", ")})` : "Ảnh riêng (gốc)";
}

/** Compute plain Vietnamese differences between Variant A and Variant B for the comparison dialog. */
export function describeVariantDifferences(
	variantA: KeychainVariantSlot,
	variantB: KeychainVariantSlot
): VariantDifferenceItem[] {
	const diffs: VariantDifferenceItem[] = [];
	const a = variantA.config;
	const b = variantB.config;

	const shapeA = getShapeLabel(a);
	const shapeB = getShapeLabel(b);
	if (
		a.shape.type !== b.shape.type ||
		(a.shape.type === "frame" && b.shape.type === "frame" && a.shape.frameId !== b.shape.frameId) ||
		(a.shape.type === "die-cut" &&
			b.shape.type === "die-cut" &&
			(a.shape.paddingMm !== b.shape.paddingMm ||
				a.shape.smoothness !== b.shape.smoothness ||
				(a.cutBorderPx ?? 20) !== (b.cutBorderPx ?? 20)))
	) {
		diffs.push({ id: "shape", label: "Dáng cắt", valueA: shapeA, valueB: shapeB });
	}

	if (a.ringId !== b.ringId) {
		diffs.push({
			id: "ring",
			label: "Khoen móc",
			valueA: getRingLabel(a.ringId),
			valueB: getRingLabel(b.ringId),
		});
	}

	if (a.acrylicId !== b.acrylicId) {
		diffs.push({
			id: "acrylic",
			label: "Chất liệu",
			valueA: getAcrylicLabel(a.acrylicId),
			valueB: getAcrylicLabel(b.acrylicId),
		});
	}

	if (a.material.thicknessMm !== b.material.thicknessMm) {
		diffs.push({
			id: "thickness",
			label: "Độ dày",
			valueA: `${a.material.thicknessMm} mm`,
			valueB: `${b.material.thicknessMm} mm`,
		});
	}

	if (a.sizeCm !== b.sizeCm) {
		diffs.push({
			id: "size",
			label: "Kích thước",
			valueA: `${a.sizeCm} cm`,
			valueB: `${b.sizeCm} cm`,
		});
	}

	if (a.backMode !== b.backMode) {
		diffs.push({
			id: "backMode",
			label: "Mặt sau",
			valueA: BACK_MODE_LABELS[a.backMode],
			valueB: BACK_MODE_LABELS[b.backMode],
		});
	}

	const artChanged =
		variantA.isDemoSample !== variantB.isDemoSample ||
		getFaceSignature(a.front) !== getFaceSignature(b.front) ||
		getFaceSignature(a.backCustom) !== getFaceSignature(b.backCustom);
	if (artChanged) {
		let valueA = describeArtworkState(variantA);
		let valueB = describeArtworkState(variantB);
		if (valueA === valueB) {
			valueA = "Ảnh / căn chỉnh phương án A";
			valueB = "Ảnh / căn chỉnh phương án B";
		}
		diffs.push({
			id: "artwork",
			label: "Ảnh / căn chỉnh",
			valueA,
			valueB,
		});
	}

	return diffs;
}
