import { useReducer } from "react";
import type { AcrylicId, KeychainAction, KeychainConfig, KeychainSession } from "@/components/keychain-builder/types";
import {
	getMaxFrameCutBorderPx,
	lockDieCutFrontTransform,
	normalizeDieCutBorderPx,
	normalizeDieCutDraftConfig,
	normalizeRotationDeg,
} from "@/components/keychain-builder/geometry/borderPolicy";

export const initialKeychainConfig: KeychainConfig = {
	version: 1, ringId: "ring-06", shape: { type: "die-cut", paddingMm: 5, smoothness: 4 }, sizeCm: 5, cutBorderPx: 20,
	acrylicId: "clear", printSides: 1, backMode: "through-acrylic",
	front: { transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
	material: { thicknessMm: 3 },
};

export function keychainReducer(state: KeychainConfig, action: KeychainAction): KeychainConfig {
	switch (action.type) {
		case "select-ring": return { ...state, ringId: action.ringId };
		case "select-frame": return { ...state, shape: { type: "frame", frameId: action.frameId } };
		case "select-die-cut": {
			const existingShape = state.shape.type === "die-cut"
				? state.shape
				: { type: "die-cut" as const, paddingMm: 5, smoothness: 4 };
			return normalizeDieCutDraftConfig({
				...state,
				shape: existingShape,
			}).config;
		}
		case "set-size": {
			if (state.shape.type === "die-cut") {
				return {
					...state,
					sizeCm: action.sizeCm,
					cutBorderPx: normalizeDieCutBorderPx(state.cutBorderPx, action.sizeCm),
				};
			}
			const maximumCutBorderPx = getMaxFrameCutBorderPx(action.sizeCm);
			return { ...state, sizeCm: action.sizeCm, cutBorderPx: Math.min(state.cutBorderPx ?? 20, maximumCutBorderPx) };
		}
		case "set-cut-border": {
			if (state.shape.type === "die-cut") {
				return {
					...state,
					cutBorderPx: normalizeDieCutBorderPx(action.cutBorderPx, state.sizeCm),
				};
			}
			return { ...state, cutBorderPx: Math.max(0, Math.min(80, action.cutBorderPx)) };
		}
		case "set-material": return { ...state, material: { thicknessMm: action.material.thicknessMm ?? state.material.thicknessMm } };
		case "select-acrylic": return action.acrylicId === "clear"
			? { ...state, acrylicId: "clear", printSides: 1, backMode: "through-acrylic" }
			: { ...state, acrylicId: action.acrylicId, printSides: 1, backMode: "material" };
		case "confirm-opaque": return { ...state, acrylicId: action.acrylicId, printSides: 1, backMode: "material" };
		case "set-back-mode": return { ...state, backMode: action.backMode, printSides: action.backMode === "mirror-front" || action.backMode === "custom" ? 2 : 1 };
		case "set-print-sides": return { ...state, printSides: action.printSides, backMode: action.printSides === 1 ? "through-acrylic" : "mirror-front" };
		case "set-face": {
			if (action.face === "front") {
				const value = state.shape.type === "die-cut"
					? { ...action.value, transform: lockDieCutFrontTransform(action.value.transform) }
					: action.value;
				return { ...state, front: value };
			}
			return { ...state, backCustom: action.value };
		}
		case "load": {
			const loaded: KeychainConfig = {
				...action.config,
				material: { thicknessMm: action.config.material.thicknessMm },
			};
			return loaded.shape.type === "die-cut"
				? normalizeDieCutDraftConfig(loaded).config
				: loaded;
		}
		case "set-view":
		case "set-preview": return state;
		case "reset": return initialKeychainConfig;
		default: return state;
	}
}

export const initialKeychainSession: KeychainSession = {
	config: initialKeychainConfig,
	view: "front",
	preview: "3d",
	revisions: { config: 0, frontImage: 0, backImage: 0, geometry: 0 },
};

export function sessionReducer(state: KeychainSession, action: KeychainAction): KeychainSession {
	if (action.type === "set-view") return { ...state, view: action.view };
	if (action.type === "set-preview") return { ...state, preview: action.preview };
	const config = keychainReducer(state.config, action);
	const isFront = action.type === "set-face" && action.face === "front";
	const isBack = action.type === "set-face" && action.face === "backCustom";
	const currentFrontSource = state.config.front.useProcessed && state.config.front.processedUrl ? state.config.front.processedUrl : state.config.front.url;
	const nextFrontSource = config.front.useProcessed && config.front.processedUrl ? config.front.processedUrl : config.front.url;
	const frontImageSourceChanged = isFront && currentFrontSource !== nextFrontSource;
	const frontOrientationChanged =
		isFront &&
		config.shape.type === "die-cut" &&
		(normalizeRotationDeg(state.config.front.transform.rotation) !==
			normalizeRotationDeg(config.front.transform.rotation) ||
			Boolean(state.config.front.transform.flipX) !== Boolean(config.front.transform.flipX));
	const changesGeometry =
		action.type === "select-frame" ||
		action.type === "select-die-cut" ||
		action.type === "set-size" ||
		action.type === "set-cut-border" ||
		action.type === "load" ||
		action.type === "reset" ||
		frontImageSourceChanged ||
		frontOrientationChanged;
	return {
		...state, config,
		revisions: {
			config: state.revisions.config + 1,
			frontImage: state.revisions.frontImage + Number(isFront),
			backImage: state.revisions.backImage + Number(isBack),
			geometry: state.revisions.geometry + Number(changesGeometry),
		},
	};
}

export function useKeychainState(initialSession: KeychainSession = initialKeychainSession) {
	const [session, dispatch] = useReducer(sessionReducer, initialSession);
	return [session.config, dispatch, session] as const;
}

export function isOpaqueAcrylic(id: AcrylicId) { return id !== "clear"; }
