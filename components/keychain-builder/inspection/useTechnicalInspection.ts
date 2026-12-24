import { useEffect, useMemo, useRef, useState } from "react";
import { FRAMES } from "@/data/keychain/catalog";
import {
	DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
	type KeychainWorkshopProfile,
} from "@/data/keychain/workshopProfiles";
import { loadFrameSvg, type FrameSvgData } from "../geometry/frameSvg";
import type { DieCutStatus } from "../hooks/useDieCutGeometry";
import { getFaceImageUrl } from "../image/imageFace";
import type { ImageAlphaKind } from "../image/inputSelection";
import { loadSanityImage } from "../image/loadSanityImage";
import type { VariantSlotId } from "../image/variantComparison";
import type { RenderSide } from "../render/render2d";
import type { KeychainConfig } from "../types";
import {
	computeEffectiveSourceDpi,
	computePhysicalDimensions,
	type EffectiveSourceDpiReport,
	type NaturalImageSize,
	type PhysicalDimensionsReport,
} from "./dimensions";
import { evaluateTechnicalPreflight, type TechnicalPreflightReport } from "./preflight";
import { computeDraftWhiteMask, type ComputedWhiteMaskBundle } from "./whiteMask";

export type UseTechnicalInspectionInput = {
	enabled: boolean;
	config: KeychainConfig;
	profile?: KeychainWorkshopProfile;
	view: RenderSide;
	designRevision: number;
	geometryRevision: number;
	activeVariantId: VariantSlotId;
	frameOverride?: FrameSvgData;
	dieCutStatus?: DieCutStatus;
	dieCutReady?: boolean;
	dieCutSourceStatus?: "ready" | "processing" | "error";
	dieCutError?: string;
	isDemoSample?: boolean;
	frontAlphaKind?: ImageAlphaKind;
};

type AsyncInspectionSnapshot = {
	tokenKey: string;
	frame: FrameSvgData | null;
	frontNaturalSize: NaturalImageSize | null;
	backNaturalSize: NaturalImageSize | null;
	whiteMaskBundle: ComputedWhiteMaskBundle | null;
	error: string | null;
};

export type TechnicalInspectionResult = {
	profile: KeychainWorkshopProfile;
	loading: boolean;
	error: string | null;
	frame: FrameSvgData | null;
	dimensions: PhysicalDimensionsReport | null;
	frontDpi: EffectiveSourceDpiReport | null;
	backDpi: EffectiveSourceDpiReport | null;
	whiteMaskBundle: ComputedWhiteMaskBundle | null;
	preflight: TechnicalPreflightReport | null;
};

function getNaturalSize(image?: HTMLImageElement): NaturalImageSize | null {
	if (!image) return null;
	const width = image.naturalWidth || image.width;
	const height = image.naturalHeight || image.height;
	if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
		return null;
	}
	return { width, height };
}

/**
 * Revision-safe, A/B-synchronized technical inspection hook.
 * Zero work when disabled; guards async image decoding and offscreen Canvas 2D
 * white-mask analysis by (requestId, designRevision, geometryRevision, activeVariantId, activeView).
 * Performs zero uploads and zero analytics calls.
 */
export function useTechnicalInspection(
	input: UseTechnicalInspectionInput,
): TechnicalInspectionResult {
	const profile = input.profile ?? DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT;
	const {
		enabled,
		config,
		view,
		designRevision,
		geometryRevision,
		activeVariantId,
		frameOverride,
		dieCutStatus,
		dieCutReady,
		dieCutSourceStatus,
		dieCutError,
		isDemoSample,
		frontAlphaKind,
	} = input;

	const tokenKey = `${designRevision}|${geometryRevision}|${activeVariantId}|${view}`;
	const requestSeqRef = useRef(0);
	const [snapshot, setSnapshot] = useState<AsyncInspectionSnapshot | null>(null);

	const frontUrl = getFaceImageUrl(config.front);
	const needsCustomBack = config.acrylicId === "clear" && config.backMode === "custom";
	const backUrl = needsCustomBack ? getFaceImageUrl(config.backCustom) : undefined;
	const activeShape = config.shape;
	const frameId = activeShape.type === "frame" ? activeShape.frameId : undefined;
	const frameSrc = frameId ? FRAMES.find((item) => item.id === frameId)?.src : undefined;

	useEffect(() => {
		if (!enabled) {
			requestSeqRef.current += 1;
			return;
		}
		if (typeof window === "undefined") return;

		const requestId = ++requestSeqRef.current;
		let active = true;

		const isCurrent = () => active && requestSeqRef.current === requestId;

		void (async () => {
			try {
				const framePromise: Promise<FrameSvgData | null> =
					activeShape.type === "die-cut"
						? Promise.resolve(dieCutReady ? frameOverride ?? null : null)
						: frameSrc
							? loadFrameSvg(frameSrc)
							: Promise.resolve(null);

				const [resolvedFrame, frontImage, backImage] = await Promise.all([
					framePromise,
					frontUrl ? loadSanityImage(frontUrl).catch(() => undefined) : Promise.resolve(undefined),
					backUrl ? loadSanityImage(backUrl).catch(() => undefined) : Promise.resolve(undefined),
				]);

				if (!isCurrent()) return;

				let whiteMaskBundle: ComputedWhiteMaskBundle | null = null;
				if (resolvedFrame) {
					const activeMaskImage =
						view === "back" && config.acrylicId === "clear" && config.backMode === "custom"
							? backImage
							: config.acrylicId !== "clear" && view === "back"
								? undefined
								: config.backMode === "white" && view === "back"
									? undefined
									: frontImage;
					whiteMaskBundle = computeDraftWhiteMask(
						resolvedFrame,
						config,
						activeMaskImage,
						view,
						profile,
						profile.whiteMaskMaxAnalysisPx,
					);
				}

				if (!isCurrent()) return;

				setSnapshot({
					tokenKey,
					frame: resolvedFrame,
					frontNaturalSize: getNaturalSize(frontImage),
					backNaturalSize: getNaturalSize(backImage),
					whiteMaskBundle,
					error: null,
				});
			} catch (reason) {
				if (!isCurrent()) return;
				setSnapshot({
					tokenKey,
					frame: null,
					frontNaturalSize: null,
					backNaturalSize: null,
					whiteMaskBundle: null,
					error:
						reason instanceof Error
							? reason.message
							: "Không thể chạy kiểm tra kỹ thuật nháp trên trình duyệt này.",
				});
			}
		})();

		return () => {
			active = false;
		};
	}, [
		activeShape.type,
		backUrl,
		config,
		dieCutReady,
		enabled,
		frameOverride,
		frameSrc,
		frontUrl,
		profile,
		tokenKey,
		view,
	]);

	// Immediately discard stale async results when tokenKey changes.
	const currentSnapshot = snapshot && snapshot.tokenKey === tokenKey ? snapshot : null;
	const loading = enabled && !currentSnapshot;

	const derived = useMemo(() => {
		if (!enabled) {
			return {
				frame: null,
				dimensions: null,
				frontDpi: null,
				backDpi: null,
				whiteMaskBundle: null,
				preflight: null,
			};
		}

		const resolvedFrame = currentSnapshot?.frame ?? (activeShape.type === "die-cut" && dieCutReady ? frameOverride ?? null : null);
		const dimensions = resolvedFrame
			? computePhysicalDimensions(resolvedFrame, config, profile)
			: null;
		const frontDpi =
			resolvedFrame && currentSnapshot?.frontNaturalSize
				? computeEffectiveSourceDpi(
						resolvedFrame,
						config,
						currentSnapshot.frontNaturalSize,
						"front",
						profile,
				  )
				: null;
		const backDpi =
			resolvedFrame && needsCustomBack && currentSnapshot?.backNaturalSize
				? computeEffectiveSourceDpi(
						resolvedFrame,
						config,
						currentSnapshot.backNaturalSize,
						"backCustom",
						profile,
				  )
				: null;
		const whiteMaskBundle = currentSnapshot?.whiteMaskBundle ?? null;
		const preflight = evaluateTechnicalPreflight({
			config,
			profile,
			designRevision,
			geometryRevision,
			activeVariantId,
			activeView: view,
			isDemoSample,
			frontAlphaKind,
			frame: resolvedFrame,
			dieCutStatus,
			dieCutReady,
			dieCutSourceStatus,
			dieCutError,
			dimensions,
			frontDpi,
			backDpi,
			whiteMask: whiteMaskBundle?.analysis ?? null,
		});

		return {
			frame: resolvedFrame,
			dimensions,
			frontDpi,
			backDpi,
			whiteMaskBundle,
			preflight,
		};
	}, [
		activeShape.type,
		activeVariantId,
		config,
		currentSnapshot,
		designRevision,
		dieCutError,
		dieCutReady,
		dieCutSourceStatus,
		dieCutStatus,
		enabled,
		frameOverride,
		frontAlphaKind,
		geometryRevision,
		isDemoSample,
		needsCustomBack,
		profile,
		view,
	]);

	return {
		profile,
		loading,
		error: currentSnapshot?.error ?? null,
		...derived,
	};
}
