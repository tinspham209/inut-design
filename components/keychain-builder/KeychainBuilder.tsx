import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type PointerEvent as ReactPointerEvent,
} from "react";
import {
	Alert,
	Box,
	Button,
	CircularProgress,
	Container,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Drawer,
	Fade,
	Paper,
	Snackbar,
	Stack,
	Typography,
} from "@mui/material";
import { useRouter } from "next/router";
import { FRAMES } from "@/data/keychain/catalog";
import { DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT } from "@/data/keychain/workshopProfiles";
import {
	DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT,
	evaluateProductionRolloutGate,
} from "@/data/keychain/workshopRollout";
import { Preview2D } from "@/components/keychain-builder/preview/Preview2D";
import { Preview3DLoading, StageBackdropContext } from "@/components/keychain-builder/preview/Preview3DLoading";
import type {
	CameraViewPreset,
	StageBackdropId,
} from "@/components/keychain-builder/preview/stageView";
import {
	initialKeychainConfig,
	initialKeychainSession,
	useKeychainState,
} from "@/components/keychain-builder/hooks/useKeychainState";
import { BackControls } from "@/components/keychain-builder/controls/BackControls";
import { OpaqueAcrylicDialog } from "@/components/keychain-builder/controls/OpaqueAcrylicDialog";
import { AppearanceControls } from "@/components/keychain-builder/controls/AppearanceControls";
import { ImageUpload } from "@/components/keychain-builder/controls/ImageUpload";
import { ExportDialog } from "@/components/keychain-builder/ExportDialog";
import { ExportChoiceSheet } from "@/components/keychain-builder/ExportChoiceSheet";
import { CustomerProofDialog } from "@/components/keychain-builder/CustomerProofDialog";
import { saveKeychainSnapshot } from "@/api-client/keychain";
import { createKeychainUuid, useExportDesign } from "@/components/keychain-builder/hooks/useExportDesign";
import {
	dieCutFrameSvg,
	loadFrameSvg,
	type FrameSvgData,
} from "@/components/keychain-builder/geometry/frameSvg";
import {
	getDieCutGeometryCacheKey,
	normalizeDieCutDraftConfig,
} from "@/components/keychain-builder/geometry/borderPolicy";
import {
	evictCachedSanityImage,
	getAlphaSafeSanityCdnUrl,
	loadSanityImage,
} from "@/components/keychain-builder/image/loadSanityImage";
import {
	renderCutlineShowcasePng,
	renderDualFaceShowcasePng,
	renderShowcasePng,
	type PngFaceMode,
	type PngScale,
	type PngScope,
} from "@/components/keychain-builder/render/renderPng";
import type { ProofThemeId } from "@/components/keychain-builder/render/proofMetadata";
import { renderCustomerProofPng } from "@/components/keychain-builder/render/renderProof";
import { useLoadDesign } from "@/components/keychain-builder/hooks/useLoadDesign";
import { trackKeychainAction } from "@/utils/keychainAnalytics";
import { ShapeControls } from "@/components/keychain-builder/controls/ShapeControls";
import { SmartCropEditor } from "@/components/keychain-builder/controls/SmartCropEditor";
import {
	SolidBgRemovalEditor,
	type SolidBgConfirmPayload,
} from "@/components/keychain-builder/controls/SolidBgRemovalEditor";
import { RemoveBackground } from "@/components/keychain-builder/controls/RemoveBackground";
import { BuilderTopBar } from "@/components/keychain-builder/controls/BuilderTopBar";
import { VariantCompareDialog } from "@/components/keychain-builder/controls/VariantCompareDialog";
import {
	computeEffectiveSourceDpi,
	computePhysicalDimensions,
} from "@/components/keychain-builder/inspection/dimensions";
import { evaluateTechnicalPreflight } from "@/components/keychain-builder/inspection/preflight";
import {
	DEFAULT_TECHNICAL_OVERLAY_LAYERS,
	type TechnicalOverlayLayers,
} from "@/components/keychain-builder/inspection/overlay2d";
import { TechnicalInspectionPanel } from "@/components/keychain-builder/inspection/TechnicalInspectionPanel";
import { useTechnicalInspection } from "@/components/keychain-builder/inspection/useTechnicalInspection";
import { useDieCutGeometry } from "@/components/keychain-builder/hooks/useDieCutGeometry";
import {
	useBackgroundRemoval,
	type BackgroundRemovalFace,
} from "@/components/keychain-builder/hooks/useBackgroundRemoval";
import { getFaceImageUrl } from "@/components/keychain-builder/image/imageFace";
import {
	createLocalMediaStore,
	doesConfigRequireExportResize,
	readKeychainSourceBlob,
	resolveConfigForExport,
	revokeUnusedLocalUrls,
	validateAndRegisterLocalImage,
	type LocalMediaStore,
} from "@/components/keychain-builder/image/deferredUpload";
import {
	cloneImageFace,
	cloneKeychainConfig,
	collectReferencedBlobUrls,
	createInitialVariantState,
	createVariantBFromActive,
	deleteVariant,
	getOrphanedBlobUrls,
	getVariantLabel,
	hasTwoVariants,
	switchActiveVariant,
	updateActiveVariant,
	type KeychainVariantSlot,
	type PreCropFrontState,
	type VariantComparisonState,
	type VariantSlotId,
} from "@/components/keychain-builder/image/variantComparison";
import {
	CLIPBOARD_FALLBACK_GUIDANCE,
	DEMO_SAMPLES,
	DEMO_SAMPLE_ALPHA_KIND,
	DEMO_SAMPLE_URL,
	PASTE_BACK_NOTICE_MESSAGE,
	PASTE_FRONT_NOTICE_MESSAGE,
	extractSingleClipboardImage,
	extractSingleImageFile,
	getExportBlocker,
	getFrontSourceStateKey,
	getImageAlphaGuidance,
	isClipboardReadSupported,
	isDemoSampleUrl,
	isEditableTarget,
	isRecoverySessionCurrent,
	isSelectionIntentCurrent,
	resolveGlobalImageInputTarget,
	type GlobalImageTargetResolution,
	type ImageAlphaKind,
	type RecoverySessionSnapshot,
	type SelectionIntentSnapshot,
} from "@/components/keychain-builder/image/inputSelection";
import {
	decodeBlobToRgba,
	detectPerimeterBackground,
	hasRgbaTransparency,
	runSolidBackgroundRemoval,
} from "@/components/keychain-builder/image/removeSolidBackground";
import {
	encodeCroppedImageToPng,
	isFullCropRect,
	suggestSmartCropFromImage,
} from "@/components/keychain-builder/image/smartCrop";
import {
	deriveKeychainPrimaryAction,
	type KeychainPrimaryActionId,
	type KeychainSecondaryActionId,
} from "@/components/keychain-builder/image/builderActions";
import type { KeychainAction, KeychainConfig } from "@/components/keychain-builder/types";
import type {
	PilotBuildStage,
	PilotRevisionGuard,
} from "@/components/keychain-builder/pilot/types";
import dynamic from "next/dynamic";

const LazyPreview3D = dynamic(
	() =>
		import("@/components/keychain-builder/preview/Preview3D").then((module) => module.Preview3D),
	{ ssr: false, loading: () => <Preview3DLoading /> }
);
const LazyInternalPilotExportDialog = dynamic(
	() =>
		import("@/components/keychain-builder/pilot/InternalPilotExportDialog").then(
			(module) => module.InternalPilotExportDialog
		),
	{ ssr: false }
);
const defaultImageTransform = { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false };
const initialBuilderSession = {
	...initialKeychainSession,
	config: {
		...initialKeychainConfig,
		front: { url: DEMO_SAMPLE_URL, transform: defaultImageTransform },
	},
};

type BuilderTabId = "image" | "cut" | "ring" | "back" | "mica";

const BUILDER_TABS: Array<{ id: BuilderTabId; label: string; title: string }> = [
	{ id: "image", label: "Ảnh", title: "Ảnh thiết kế" },
	{ id: "cut", label: "Kiểu cắt", title: "Kiểu cắt & kích thước" },
	{ id: "ring", label: "Khoen", title: "Kiểu khoen" },
	{ id: "back", label: "Mặt sau", title: "Mặt sau" },
	{ id: "mica", label: "Mica", title: "Màu & độ dày mica" },
];

export function KeychainBuilder() {
	type ToastState = { message: string; severity: "error" | "info" | "success" | "warning" };
	const [toast, setToast] = useState<ToastState | null>(null);
	const notify = useCallback(
		(message: string, severity: ToastState["severity"] = "info") => setToast({ message, severity }),
		[]
	);
	const notifyPreviewError = useCallback((message: string) => notify(message, "error"), [notify]);
	const [config, dispatch, session] = useKeychainState(initialBuilderSession);
	const configRef = useRef(config);
	configRef.current = config;
	const mediaStoreRef = useRef<LocalMediaStore | null>(null);
	if (!mediaStoreRef.current) mediaStoreRef.current = createLocalMediaStore();
	const mediaStore = mediaStoreRef.current;
	const faceSelectionRevisions = useRef<{ front: number; backCustom: number }>({
		front: 0,
		backCustom: 0,
	});
	const sessionGenerationRef = useRef(0);
	const viewRef = useRef(session.view);
	viewRef.current = session.view;
	const cameraPreset3dRef = useRef<CameraViewPreset | null>(session.view);
	const [clipboardReadSupported, setClipboardReadSupported] = useState(false);
	const [pendingReplaceConfirm, setPendingReplaceConfirm] = useState<{
		file: File;
		target: GlobalImageTargetResolution;
		snapshot: SelectionIntentSnapshot;
	} | null>(null);
	useEffect(() => {
		setClipboardReadSupported(isClipboardReadSupported());
	}, []);
	const handleCameraPreset3dChange = useCallback((preset: CameraViewPreset | null) => {
		cameraPreset3dRef.current = preset;
	}, []);
	const hiddenFrontInputRef = useRef<HTMLInputElement | null>(null);
	const moreButtonRef = useRef<HTMLButtonElement | null>(null);
	const mobilePrimaryCtaRef = useRef<HTMLButtonElement | null>(null);
	const desktopPrimaryCtaRef = useRef<HTMLButtonElement | null>(null);
	const focusVisiblePrimaryOrFallback = useCallback(() => {
		if (typeof window === "undefined") return;
		window.requestAnimationFrame(() => {
			const candidates: Array<HTMLElement | null> = [
				mobilePrimaryCtaRef.current,
				desktopPrimaryCtaRef.current,
				moreButtonRef.current,
			];
			for (const el of candidates) {
				if (!el || !el.isConnected) continue;
				const rect = el.getBoundingClientRect();
				if (rect.width > 0 && rect.height > 0) {
					el.focus();
					return;
				}
			}
		});
	}, []);
	const restoreCompareFocusRef = useRef(false);
	const restoreInspectionFocusRef = useRef(false);
	const pendingExportChoiceRef = useRef<"showcase" | "proof" | null>(null);
	const restoreExportFocusRef = useRef(false);
	const dieCutFrameCacheRef = useRef<Map<string, FrameSvgData>>(new Map());
	const [activeTab, setActiveTab] = useState<BuilderTabId>("image");
	const [mobileSheetExpanded, setMobileSheetExpanded] = useState(false);
	const [mobileSheetDragHeight, setMobileSheetDragHeight] = useState<number | null>(null);
	const mobileSheetDragRef = useRef<{
		pointerId: number;
		startY: number;
		startHeight: number;
		maxHeight: number;
		startTime: number;
		dragged: boolean;
	} | null>(null);
	const suppressSheetClickRef = useRef(false);
	const handleMobileSheetPointerDown = useCallback(
		(event: ReactPointerEvent<HTMLButtonElement>) => {
			if (event.button !== 0 && event.pointerType === "mouse") return;
			const maxHeight =
				typeof window !== "undefined" ? Math.max(160, Math.round(window.innerHeight * 0.32)) : 240;
			mobileSheetDragRef.current = {
				pointerId: event.pointerId,
				startY: event.clientY,
				startHeight: mobileSheetExpanded ? maxHeight : 0,
				maxHeight,
				startTime: performance.now(),
				dragged: false,
			};
			try {
				event.currentTarget.setPointerCapture(event.pointerId);
			} catch {
				// Ignore synthetic pointer events without active capture
			}
		},
		[mobileSheetExpanded]
	);
	const handleMobileSheetPointerMove = useCallback(
		(event: ReactPointerEvent<HTMLButtonElement>) => {
			const drag = mobileSheetDragRef.current;
			if (!drag || drag.pointerId !== event.pointerId) return;
			const dy = event.clientY - drag.startY;
			if (!drag.dragged && Math.abs(dy) < 6) return;
			drag.dragged = true;
			const nextHeight = Math.max(0, Math.min(drag.maxHeight, drag.startHeight - dy));
			setMobileSheetDragHeight(nextHeight);
		},
		[]
	);
	const finishMobileSheetDrag = useCallback(
		(event: ReactPointerEvent<HTMLButtonElement>, cancelled = false) => {
			const drag = mobileSheetDragRef.current;
			if (!drag || drag.pointerId !== event.pointerId) return;
			mobileSheetDragRef.current = null;
			try {
				if (event.currentTarget.hasPointerCapture(event.pointerId)) {
					event.currentTarget.releasePointerCapture(event.pointerId);
				}
			} catch {
				// Ignore capture release errors
			}
			if (!drag.dragged) {
				setMobileSheetDragHeight(null);
				return;
			}
			suppressSheetClickRef.current = true;
			if (!cancelled) {
				const dy = event.clientY - drag.startY;
				const elapsed = Math.max(1, performance.now() - drag.startTime);
				const velocityY = dy / elapsed;
				const finalHeight = Math.max(0, Math.min(drag.maxHeight, drag.startHeight - dy));
				if (velocityY < -0.35) {
					setMobileSheetExpanded(true);
				} else if (velocityY > 0.35) {
					setMobileSheetExpanded(false);
				} else {
					setMobileSheetExpanded(finalHeight >= drag.maxHeight * 0.42);
				}
			}
			setMobileSheetDragHeight(null);
		},
		[]
	);
	const [exportChooserOpen, setExportChooserOpen] = useState(false);
	const [webglFallbackReason, setWebglFallbackReason] = useState<string | null>(null);
	const [preview3dRetryKey, setPreview3dRetryKey] = useState(0);
	const [loadRetryToken, setLoadRetryToken] = useState(0);
	const [compareOpen, setCompareOpen] = useState(false);
	const [inspectionEnabled, setInspectionEnabled] = useState(false);
	const [inspectionSheetOpen, setInspectionSheetOpen] = useState(false);
	const [inspectionLayers, setInspectionLayers] = useState<TechnicalOverlayLayers>(
		DEFAULT_TECHNICAL_OVERLAY_LAYERS
	);
	const [stageBackdrop, setStageBackdrop] = useState<StageBackdropId>("dark");
	const [stageDragOver, setStageDragOver] = useState(false);
	const [isDemoSample, setIsDemoSample] = useState(true);
	const isDemoSampleRef = useRef(isDemoSample);
	isDemoSampleRef.current = isDemoSample;
	const [frontAlphaKind, setFrontAlphaKind] = useState<ImageAlphaKind | undefined>(DEMO_SAMPLE_ALPHA_KIND);
	const frontAlphaKindRef = useRef(frontAlphaKind);
	frontAlphaKindRef.current = frontAlphaKind;
	const [preCropFront, setPreCropFront] = useState<PreCropFrontState | undefined>(undefined);
	const preCropFrontRef = useRef<PreCropFrontState | undefined>(preCropFront);
	preCropFrontRef.current = preCropFront;
	const [smartCropOpen, setSmartCropOpen] = useState(false);
	const [smartCropSourceUrl, setSmartCropSourceUrl] = useState<string | undefined>(undefined);
	const [autoCropping, setAutoCropping] = useState(false);
	const autoCropAttemptedUrlsRef = useRef<Set<string>>(new Set());
	const bgRecordIdBySourceUrlRef = useRef<Map<string, string>>(new Map());
	const bgCollectAttemptedUrlsRef = useRef<Set<string>>(new Set());
	const getActiveBgRecordId = useCallback(
		(cfg: KeychainConfig, preCrop?: PreCropFrontState): string | undefined => {
			const frontUrl = cfg.front.url;
			if (frontUrl) {
				const direct = bgRecordIdBySourceUrlRef.current.get(frontUrl);
				if (direct) return direct;
			}
			const preUrl = preCrop?.face.url;
			if (preUrl) {
				const fromPreCrop = bgRecordIdBySourceUrlRef.current.get(preUrl);
				if (fromPreCrop) return fromPreCrop;
			}
			return undefined;
		},
		[]
	);
	const collectUploadInBackground = useCallback(
		(uploadedUrl: string, snapshotConfig: KeychainConfig) => {
			if (!uploadedUrl || isDemoSampleUrl(uploadedUrl)) return;
			if (bgCollectAttemptedUrlsRef.current.has(uploadedUrl)) return;
			const frontUrl = snapshotConfig.front.url;
			if (!frontUrl || isDemoSampleUrl(frontUrl)) return;
			bgCollectAttemptedUrlsRef.current.add(uploadedUrl);
			const existingRecordId = bgRecordIdBySourceUrlRef.current.get(frontUrl);
			const recordId = existingRecordId || createKeychainUuid();
			if (!existingRecordId) {
				bgRecordIdBySourceUrlRef.current.set(frontUrl, recordId);
			}
			const frozenConfig = cloneKeychainConfig(snapshotConfig);
			void (async () => {
				try {
					const persistedConfig = await resolveConfigForExport(frozenConfig, mediaStore);
					await saveKeychainSnapshot(persistedConfig, recordId, { exported: false });
				} catch {
					// Silent background collection: never disturb user UI on failure
				}
			})();
		},
		[mediaStore]
	);
	const smartCropRequestIdRef = useRef(0);
	const smartCropSessionRef = useRef<RecoverySessionSnapshot | null>(null);
	const smartCropReturnFocusRef = useRef<HTMLElement | null>(null);
	const [solidBgOpen, setSolidBgOpen] = useState(false);
	const [solidBgSourceUrl, setSolidBgSourceUrl] = useState<string | undefined>(undefined);
	const solidBgRequestIdRef = useRef(0);
	const solidBgSessionRef = useRef<RecoverySessionSnapshot | null>(null);
	const solidBgReturnFocusRef = useRef<HTMLElement | null>(null);
	const [variantState, setVariantState] = useState<VariantComparisonState>(() =>
		createInitialVariantState(config, true, DEMO_SAMPLE_ALPHA_KIND)
	);
	const variantStateRef = useRef(variantState);
	variantStateRef.current = variantState;
	const getLatestVariantState = useCallback((): VariantComparisonState => {
		const current = variantStateRef.current;
		return updateActiveVariant(current, (slot) => ({
			...slot,
			config: configRef.current,
			isDemoSample: isDemoSampleRef.current,
			frontAlphaKind: frontAlphaKindRef.current,
			preCropFront: preCropFrontRef.current,
		}));
	}, []);
	const revokeIfUnused = useCallback(
		(
			candidates: Array<string | undefined>,
			nextActiveConfig?: KeychainConfig,
			nextPreCropOverride?: { value: PreCropFrontState | undefined }
		) => {
			const latest = getLatestVariantState();
			const merged =
				nextActiveConfig || nextPreCropOverride
					? updateActiveVariant(latest, (slot) => ({
							...slot,
							...(nextActiveConfig ? { config: nextActiveConfig } : {}),
							...(nextPreCropOverride ? { preCropFront: nextPreCropOverride.value } : {}),
					  }))
					: latest;
			const retained = collectReferencedBlobUrls(merged);
			revokeUnusedLocalUrls(mediaStore, candidates, retained);
		},
		[getLatestVariantState, mediaStore]
	);
	const twoVariantsActive = hasTwoVariants(variantState);
	const activeVariantLabel = twoVariantsActive ? getVariantLabel(variantState.activeId) : undefined;
	const [dieCutRetryToken, setDieCutRetryToken] = useState(0);
	const [dieCutSourceRetryToken, setDieCutSourceRetryToken] = useState(0);
	const [dieCutAdjustmentNotice, setDieCutAdjustmentNotice] = useState<string | null>(null);
	const [dieCutSource, setDieCutSource] = useState<{
		status: "ready" | "processing" | "error";
		sourceKey?: string;
		error?: string;
	}>({ status: "ready" });
	const frontSourceStateKey = getFrontSourceStateKey(config.front);
	const dieCutSourceIsCurrent = dieCutSource.sourceKey === frontSourceStateKey;
	const dieCutSourceStatus =
		config.shape.type === "die-cut" && config.front.url
			? dieCutSourceIsCurrent
				? dieCutSource.status
				: "processing"
			: "ready";
	const dieCutSourceError = dieCutSourceIsCurrent ? dieCutSource.error : undefined;
	const dieCut = useDieCutGeometry(
		config,
		session.revisions.geometry,
		dieCutSourceStatus,
		dieCutSourceError,
		dieCutRetryToken,
		dieCutSourceStatus === "error" ? "SOURCE_REMOVAL_FAILED" : undefined
	);
	const dieCutReady =
		config.shape.type === "frame" ||
		(dieCut.status === "ready" && dieCut.revision === session.revisions.geometry);
	const frameOverride = useMemo(
		() =>
			config.shape.type === "die-cut" && dieCutReady && dieCut.geometry
				? dieCutFrameSvg(dieCut.geometry)
				: undefined,
		[config.shape.type, dieCutReady, dieCut.geometry]
	);
	useEffect(() => {
		if (config.shape.type === "die-cut" && dieCutReady && frameOverride) {
			dieCutFrameCacheRef.current.set(getDieCutGeometryCacheKey(config), frameOverride);
		}
	}, [config, dieCutReady, frameOverride]);
	const [backFrameAspect, setBackFrameAspect] = useState(1);
	useEffect(() => {
		if (frameOverride) {
			setBackFrameAspect(frameOverride.viewBox[2] / frameOverride.viewBox[3]);
			return;
		}
		const frameId = config.shape.type === "frame" ? config.shape.frameId : "heart";
		const source = FRAMES.find((frame) => frame.id === frameId)?.src;
		if (!source) return;
		let active = true;
		void loadFrameSvg(source)
			.then((frame) => {
				if (active) setBackFrameAspect(frame.viewBox[2] / frame.viewBox[3]);
			})
			.catch(() => {
				if (active) setBackFrameAspect(1);
			});
		return () => {
			active = false;
		};
	}, [config.shape, frameOverride]);
	const router = useRouter();
	const designId = router.query.design;
	const { status: loadStatus, error: loadError, load } = useLoadDesign(designId);
	const isLoadingDesign = typeof designId === "string" && loadStatus !== "loaded";
	const rolloutGate = useMemo(
		() =>
			evaluateProductionRolloutGate({
				profile: DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT,
				env: {
					NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE:
						process.env.NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE,
				},
			}),
		[]
	);
	const [pilotModeEnabled, setPilotModeEnabled] = useState(false);
	const [pilotDialogOpen, setPilotDialogOpen] = useState(false);
	const [pilotDialogMounted, setPilotDialogMounted] = useState(false);
	useEffect(() => {
		if (typeof window === "undefined") return;
		const queryPilot = router.isReady ? router.query.pilot : undefined;
		const searchPilot = new URLSearchParams(window.location.search).get("pilot");
		const enabled = rolloutGate.pilotUiAllowed && (queryPilot === "1" || searchPilot === "1");
		setPilotModeEnabled(enabled);
		if (!enabled) {
			setPilotDialogOpen(false);
		}
	}, [rolloutGate.pilotUiAllowed, router.isReady, router.query.pilot]);
	const [pendingAcrylic, setPendingAcrylic] = useState<Exclude<
		typeof config.acrylicId,
		"clear"
	> | null>(null);
	const {
		states: backgroundRemovalStates,
		remove: removeBackground,
		cancel: cancelBackgroundRemoval,
	} = useBackgroundRemoval(mediaStore);
	const frontRemovalStatus = backgroundRemovalStates.front.status;
	const frontRemovalError = backgroundRemovalStates.front.error;
	const backRemovalStatus = backgroundRemovalStates.backCustom.status;
	const backRemovalError = backgroundRemovalStates.backCustom.error;
	const backgroundRemovalEnabled =
		process.env.NEXT_PUBLIC_KEYCHAIN_BACKGROUND_REMOVAL_ENABLED === "true";
	const effectiveDieCutStatus = autoCropping ? ("processing" as const) : dieCut.status;
	const uploadOrProcessingBusy =
		[frontRemovalStatus, backRemovalStatus].some((status) => status === "processing") ||
		dieCutSourceStatus === "processing" ||
		autoCropping;
	const exportBlocker = getExportBlocker({
		loading: isLoadingDesign,
		isDemoSample,
		recoveryEditorActive: smartCropOpen || solidBgOpen,
		config,
		hasLocalBlob: (url) => mediaStore.has(url),
		uploadOrProcessingBusy,
		dieCutReady,
		dieCutStatus: effectiveDieCutStatus,
		dieCutSourceStatus,
		dieCutError: dieCutSourceError || dieCut.error,
	});
	const exportReady = !exportBlocker;
	const technicalInspection = useTechnicalInspection({
		enabled: inspectionEnabled,
		config,
		view: session.view,
		designRevision: session.revisions.config,
		geometryRevision: session.revisions.geometry,
		activeVariantId: variantState.activeId,
		frameOverride,
		dieCutStatus: dieCut.status,
		dieCutReady,
		dieCutSourceStatus,
		dieCutError: dieCutSourceError || dieCut.error,
		isDemoSample,
		frontAlphaKind,
	});
	const handleToggleInspectionLayer = useCallback((layer: keyof TechnicalOverlayLayers) => {
		setInspectionLayers((current) => ({ ...current, [layer]: !current[layer] }));
	}, []);
	const handleToggleInspection = useCallback(() => {
		const isMobileViewport =
			typeof window !== "undefined" &&
			typeof window.matchMedia === "function" &&
			window.matchMedia("(max-width: 899.95px)").matches;
		if (isMobileViewport) {
			restoreInspectionFocusRef.current = true;
			setInspectionEnabled(true);
			setMobileSheetExpanded(false);
			setInspectionSheetOpen(true);
			return;
		}
		setInspectionEnabled((current) => !current);
	}, []);
	const handleCloseInspectionSheet = useCallback((restoreFocus = true) => {
		restoreInspectionFocusRef.current = restoreFocus;
		setInspectionSheetOpen(false);
	}, []);
	const handleDisableInspection = useCallback(() => {
		restoreInspectionFocusRef.current = true;
		setInspectionSheetOpen(false);
		setPilotDialogOpen(false);
		setInspectionEnabled(false);
		if (typeof window !== "undefined") {
			window.requestAnimationFrame(() => {
				moreButtonRef.current?.focus();
			});
		}
	}, []);
	const handleOpenPilotExport = useCallback(() => {
		if (!pilotModeEnabled) return;
		setInspectionSheetOpen(false);
		setPilotDialogMounted(true);
		setPilotDialogOpen(true);
	}, [pilotModeEnabled]);
	const handleClosePilotExport = useCallback(() => {
		setPilotDialogOpen(false);
	}, []);
	const [exportOpen, setExportOpen] = useState(false);
	const [proofOpen, setProofOpen] = useState(false);
	const [lastExportedFace, setLastExportedFace] = useState<PngFaceMode | null>(null);
	const {
		exportDesign,
		seedSnapshot,
		status: exportStatus,
		error: exportError,
		link: exportLink,
	} = useExportDesign(session.revisions.config);
	useEffect(() => {
		setLastExportedFace(null);
	}, [session.revisions.config]);
	const dispatchAction = useCallback(
		(action: KeychainAction) => {
			if (action.type === "reset") {
				sessionGenerationRef.current += 1;
				faceSelectionRevisions.current.front += 1;
				faceSelectionRevisions.current.backCustom += 1;
				cancelBackgroundRemoval("front");
				cancelBackgroundRemoval("backCustom");
				mediaStore.clear();
				dieCutFrameCacheRef.current.clear();
				setPendingReplaceConfirm(null);
				if (smartCropSessionRef.current) smartCropSessionRef.current.cancelled = true;
				setSmartCropOpen(false);
				setSmartCropSourceUrl(undefined);
				setAutoCropping(false);
				autoCropAttemptedUrlsRef.current.clear();
				if (solidBgSessionRef.current) solidBgSessionRef.current.cancelled = true;
				setSolidBgOpen(false);
				setSolidBgSourceUrl(undefined);
				preCropFrontRef.current = undefined;
				setPreCropFront(undefined);
				setCompareOpen(false);
				setProofOpen(false);
				setPilotDialogOpen(false);
				setDieCutAdjustmentNotice(null);
				isDemoSampleRef.current = false;
				setIsDemoSample(false);
				frontAlphaKindRef.current = undefined;
				setFrontAlphaKind(undefined);
				const resetState = createInitialVariantState(
					{
						version: 1,
						ringId: "ring-01",
						shape: { type: "frame", frameId: "heart" },
						sizeCm: 5,
						cutBorderPx: 20,
						acrylicId: "clear",
						printSides: 1,
						backMode: "through-acrylic",
						front: { transform: defaultImageTransform },
						material: { thicknessMm: 3 },
					},
					false,
					undefined
				);
				variantStateRef.current = resetState;
				setVariantState(resetState);
			}
			dispatch(action);
		},
		[cancelBackgroundRemoval, dispatch, mediaStore]
	);
	const handleCreateVariantB = useCallback(() => {
		const latest = getLatestVariantState();
		const next = createVariantBFromActive(latest);
		if (next === latest) return;
		sessionGenerationRef.current += 1;
		faceSelectionRevisions.current.front += 1;
		faceSelectionRevisions.current.backCustom += 1;
		cancelBackgroundRemoval("front");
		cancelBackgroundRemoval("backCustom");
		setPendingReplaceConfirm(null);
		if (smartCropSessionRef.current) smartCropSessionRef.current.cancelled = true;
		setSmartCropOpen(false);
		setSmartCropSourceUrl(undefined);
		if (solidBgSessionRef.current) solidBgSessionRef.current.cancelled = true;
		setSolidBgOpen(false);
		setSolidBgSourceUrl(undefined);
		const slotB = next.slots.B;
		variantStateRef.current = next;
		setVariantState(next);
		if (slotB) {
			isDemoSampleRef.current = slotB.isDemoSample;
			setIsDemoSample(slotB.isDemoSample);
			frontAlphaKindRef.current = slotB.frontAlphaKind;
			setFrontAlphaKind(slotB.frontAlphaKind);
			preCropFrontRef.current = slotB.preCropFront;
			setPreCropFront(slotB.preCropFront);
			dispatch({ type: "load", config: cloneKeychainConfig(slotB.config) });
		}
		notify("Đã tạo Phương án B", "info");
	}, [cancelBackgroundRemoval, dispatch, getLatestVariantState, notify]);
	const handleSwitchVariant = useCallback(
		(targetId: VariantSlotId) => {
			const latest = getLatestVariantState();
			const next = switchActiveVariant(latest, targetId);
			if (next === latest) return;
			const targetSlot = next.slots[next.activeId];
			if (!targetSlot) return;
			sessionGenerationRef.current += 1;
			faceSelectionRevisions.current.front += 1;
			faceSelectionRevisions.current.backCustom += 1;
			cancelBackgroundRemoval("front");
			cancelBackgroundRemoval("backCustom");
			setPendingReplaceConfirm(null);
			if (smartCropSessionRef.current) smartCropSessionRef.current.cancelled = true;
			setSmartCropOpen(false);
			setSmartCropSourceUrl(undefined);
			if (solidBgSessionRef.current) solidBgSessionRef.current.cancelled = true;
			setSolidBgOpen(false);
			setSolidBgSourceUrl(undefined);
			setDieCutAdjustmentNotice(null);
			variantStateRef.current = next;
			setVariantState(next);
			isDemoSampleRef.current = targetSlot.isDemoSample;
			setIsDemoSample(targetSlot.isDemoSample);
			frontAlphaKindRef.current = targetSlot.frontAlphaKind;
			setFrontAlphaKind(targetSlot.frontAlphaKind);
			preCropFrontRef.current = targetSlot.preCropFront;
			setPreCropFront(targetSlot.preCropFront);
			dispatch({ type: "load", config: cloneKeychainConfig(targetSlot.config) });
		},
		[cancelBackgroundRemoval, dispatch, getLatestVariantState]
	);
	const handleDeleteActiveVariant = useCallback(() => {
		const latest = getLatestVariantState();
		if (!hasTwoVariants(latest)) return;
		const deletedId = latest.activeId;
		const deletedLabel = getVariantLabel(deletedId);
		const keptLabel = deletedId === "A" ? "Phương án B" : "Phương án A";
		const next = deleteVariant(latest, deletedId);
		const survivor = next.slots.A;
		const orphaned = getOrphanedBlobUrls(latest, next);

		sessionGenerationRef.current += 1;
		faceSelectionRevisions.current.front += 1;
		faceSelectionRevisions.current.backCustom += 1;
		cancelBackgroundRemoval("front");
		cancelBackgroundRemoval("backCustom");
		setPendingReplaceConfirm(null);
		if (smartCropSessionRef.current) smartCropSessionRef.current.cancelled = true;
		setSmartCropOpen(false);
		setSmartCropSourceUrl(undefined);
		if (solidBgSessionRef.current) solidBgSessionRef.current.cancelled = true;
		setSolidBgOpen(false);
		setSolidBgSourceUrl(undefined);
		setCompareOpen(false);
		setDieCutAdjustmentNotice(null);
		variantStateRef.current = next;
		setVariantState(next);
		isDemoSampleRef.current = survivor.isDemoSample;
		setIsDemoSample(survivor.isDemoSample);
		frontAlphaKindRef.current = survivor.frontAlphaKind;
		setFrontAlphaKind(survivor.frontAlphaKind);
		preCropFrontRef.current = survivor.preCropFront;
		setPreCropFront(survivor.preCropFront);
		dispatch({ type: "load", config: cloneKeychainConfig(survivor.config) });
		revokeUnusedLocalUrls(mediaStore, orphaned, collectReferencedBlobUrls(next));
		notify(`Đã xóa ${deletedLabel} · Đang giữ ${keptLabel}.`, "info");
		if (typeof window !== "undefined") {
			window.requestAnimationFrame(() => {
				moreButtonRef.current?.focus();
			});
		}
	}, [cancelBackgroundRemoval, dispatch, getLatestVariantState, mediaStore, notify]);
	const handleOpenCompare = useCallback(() => {
		const latest = getLatestVariantState();
		if (!hasTwoVariants(latest)) return;
		variantStateRef.current = latest;
		setVariantState(latest);
		restoreCompareFocusRef.current = true;
		setCompareOpen(true);
	}, [getLatestVariantState]);
	const handleCloseCompare = useCallback(() => {
		setCompareOpen(false);
	}, []);
	const compareSnapshot = useMemo(
		() =>
			updateActiveVariant(variantState, (slot) => ({
				...slot,
				config,
				isDemoSample,
				frontAlphaKind,
				preCropFront,
			})),
		[config, frontAlphaKind, isDemoSample, preCropFront, variantState]
	);
	const imageUrl = getFaceImageUrl(config.front) || null;
	const hasActiveDieCutError =
		config.shape.type === "die-cut" &&
		!autoCropping &&
		(dieCutSourceStatus === "error" ||
			(dieCut.status === "error" && dieCut.revision === session.revisions.geometry));
	const frontGuidanceText = isDemoSample
		? "Đang xem ảnh mẫu cục bộ. Tải ảnh của bạn để lưu liên kết và xuất PNG."
		: hasActiveDieCutError
			? null
			: imageUrl
				? config.front.useProcessed && config.front.processedUrl
					? "Đang dùng ảnh đã tách nền — bạn có thể Chỉnh tách nền hoặc quay lại ảnh gốc bất cứ lúc nào."
					: getImageAlphaGuidance(frontAlphaKind)
				: null;
	const selectTab = useCallback((tab: BuilderTabId, expandMobile = true) => {
		setActiveTab(tab);
		if (expandMobile) {
			setMobileSheetExpanded(true);
		}
	}, []);
	useEffect(() => {
		if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
		const mq = window.matchMedia("(min-width: 900px)");
		const onChange = (event: MediaQueryListEvent) => {
			if (event.matches) {
				setMobileSheetExpanded(false);
				restoreInspectionFocusRef.current = false;
				setInspectionSheetOpen(false);
			}
		};
		mq.addEventListener?.("change", onChange);
		return () => mq.removeEventListener?.("change", onChange);
	}, []);
	const handleWebglFallback = useCallback(
		(reason: string) => {
			setWebglFallbackReason(reason);
			dispatch({ type: "set-preview", preview: "2d" });
		},
		[dispatch]
	);
	const handleRetry3D = useCallback(() => {
		setWebglFallbackReason(null);
		setPreview3dRetryKey((current) => current + 1);
		dispatch({ type: "set-preview", preview: "3d" });
		trackKeychainAction("keychain_view_change", { mode: "3d" });
	}, [dispatch]);
	const triggerFrontPicker = useCallback(() => {
		hiddenFrontInputRef.current?.click();
	}, []);
	const onTrySample = useCallback(
		(sampleUrl: string = DEMO_SAMPLE_URL) => {
			const resolvedSample =
				DEMO_SAMPLES.find((item) => item.url === sampleUrl) ?? DEMO_SAMPLES[0];
			faceSelectionRevisions.current.front += 1;
			cancelBackgroundRemoval("front");
			const previous = configRef.current.front;
			const previousPreCrop = preCropFrontRef.current;
			if (smartCropSessionRef.current) smartCropSessionRef.current.cancelled = true;
			setSmartCropOpen(false);
			setSmartCropSourceUrl(undefined);
			if (solidBgSessionRef.current) solidBgSessionRef.current.cancelled = true;
			setSolidBgOpen(false);
			setSolidBgSourceUrl(undefined);
			preCropFrontRef.current = undefined;
			setPreCropFront(undefined);
			const nextFront = { url: resolvedSample.url, transform: defaultImageTransform };
			const nextConfig = { ...configRef.current, front: nextFront };
			isDemoSampleRef.current = true;
			setIsDemoSample(true);
			frontAlphaKindRef.current = DEMO_SAMPLE_ALPHA_KIND;
			setFrontAlphaKind(DEMO_SAMPLE_ALPHA_KIND);
			dispatch({
				type: "set-face",
				face: "front",
				value: nextFront,
			});
			revokeIfUnused(
				[
					previous?.url && !isDemoSampleUrl(previous.url) ? previous.url : undefined,
					previous?.processedUrl,
					previousPreCrop?.face.url && !isDemoSampleUrl(previousPreCrop.face.url)
						? previousPreCrop.face.url
						: undefined,
					previousPreCrop?.face.processedUrl,
				],
				nextConfig,
				{ value: undefined }
			);
			notify(`Đã nạp mẫu ${resolvedSample.label}`, "info");
		},
		[cancelBackgroundRemoval, dispatch, notify, revokeIfUnused]
	);
	const onRing = (ringId: string) => {
		dispatch({ type: "select-ring", ringId });
		trackKeychainAction("keychain_ring_selected", { ring_id: ringId });
	};
	const onFrame = (frameId: string) => {
		dispatch({ type: "select-frame", frameId });
		trackKeychainAction("keychain_shape_selected", { shape_type: "frame" });
	};
	const onAcrylic = (acrylicId: typeof config.acrylicId) => {
		dispatch({ type: "select-acrylic", acrylicId });
		trackKeychainAction("keychain_acrylic_selected", { acrylic_id: acrylicId });
	};
	useEffect(() => {
		if (router.isReady && typeof designId === "string") {
			void load(designId, dispatch, (loadedId, loadedConfig) => {
				sessionGenerationRef.current += 1;
				faceSelectionRevisions.current.front += 1;
				faceSelectionRevisions.current.backCustom += 1;
				cancelBackgroundRemoval("front");
				cancelBackgroundRemoval("backCustom");
				mediaStore.clear();
				dieCutFrameCacheRef.current.clear();
				setPendingReplaceConfirm(null);
				if (smartCropSessionRef.current) smartCropSessionRef.current.cancelled = true;
				setSmartCropOpen(false);
				setSmartCropSourceUrl(undefined);
				setAutoCropping(false);
				autoCropAttemptedUrlsRef.current.clear();
				if (solidBgSessionRef.current) solidBgSessionRef.current.cancelled = true;
				setSolidBgOpen(false);
				setSolidBgSourceUrl(undefined);
				preCropFrontRef.current = undefined;
				setPreCropFront(undefined);
				setCompareOpen(false);
				setProofOpen(false);
				setPilotDialogOpen(false);
				setDieCutAdjustmentNotice(null);
				isDemoSampleRef.current = false;
				setIsDemoSample(false);
				frontAlphaKindRef.current = undefined;
				setFrontAlphaKind(undefined);
				const { config: normalizedLoaded, adjustment } = normalizeDieCutDraftConfig(loadedConfig);
				const hydratedState = createInitialVariantState(normalizedLoaded, false, undefined);
				variantStateRef.current = hydratedState;
				setVariantState(hydratedState);
				seedSnapshot(loadedId, loadedConfig);
				setDieCutAdjustmentNotice(adjustment.summaryVi);
				if (adjustment.summaryVi) {
					notify(adjustment.summaryVi, "warning");
				}
			});
		}
	}, [cancelBackgroundRemoval, designId, dispatch, load, loadRetryToken, mediaStore, notify, router.isReady, seedSnapshot]);
	useEffect(() => {
		const sourceKey = frontSourceStateKey;
		if (config.shape.type !== "die-cut") {
			setDieCutSource({ status: "ready", sourceKey });
			return;
		}
		const sourceUrl = config.front.url;
		if (!sourceUrl) {
			setDieCutSource({ status: "ready", sourceKey });
			return;
		}
		if (isDemoSample || isDemoSampleUrl(sourceUrl)) {
			setDieCutSource({ status: "ready", sourceKey });
			return;
		}
		if (frontAlphaKind === "transparent") {
			setDieCutSource({ status: "ready", sourceKey });
			return;
		}
		const currentFront = configRef.current.front;
		if (currentFront.useProcessed && currentFront.processedUrl) {
			setDieCutSource({ status: "ready", sourceKey });
			return;
		}
		if (currentFront.processedUrl && currentFront.useProcessed === false) {
			setDieCutSource({ status: "ready", sourceKey });
			return;
		}
		let active = true;
		setDieCutSource({ status: "processing", sourceKey });
		void (async () => {
			try {
				const source = await readKeychainSourceBlob(sourceUrl, mediaStore);
				const decoded = await decodeBlobToRgba(source, 256);
				if (
					!active ||
					configRef.current.shape.type !== "die-cut" ||
					getFrontSourceStateKey(configRef.current.front) !== sourceKey
				) {
					return;
				}
				if (hasRgbaTransparency(decoded.data)) {
					frontAlphaKindRef.current = "transparent";
					setFrontAlphaKind("transparent");
					setDieCutSource({ status: "ready", sourceKey });
					return;
				}
				frontAlphaKindRef.current = "opaque";
				setFrontAlphaKind("opaque");
				const perimeter = detectPerimeterBackground(decoded.data, decoded.width, decoded.height);
				if (perimeter.isUniformSuggestion) {
					try {
						const removed = await runSolidBackgroundRemoval(source, {
							targetColor: perimeter.color,
						});
						if (
							!active ||
							configRef.current.shape.type !== "die-cut" ||
							getFrontSourceStateKey(configRef.current.front) !== sourceKey
						) {
							return;
						}
						if (
							removed.status === "removed" &&
							removed.analysis.canApply &&
							!removed.analysis.isEmpty &&
							!removed.analysis.isUnchanged &&
							!removed.analysis.warnings.includes("low-coverage") &&
							!removed.analysis.warnings.includes("high-coverage") &&
							!removed.analysis.warnings.includes("low-uniformity")
						) {
							const localUrl = mediaStore.register(
								removed.blob,
								"keychain-front-background-removed.png",
								{
									width: removed.width,
									height: removed.height,
									alphaKind: "transparent",
									mime: "image/png",
								}
							);
							const latestFront = configRef.current.front;
							const previousProcessedUrl = latestFront.processedUrl;
							const nextFront = {
								...latestFront,
								processedImage: undefined,
								processedUrl: localUrl,
								useProcessed: true,
							};
							const nextConfig = { ...configRef.current, front: nextFront };
							dispatch({
								type: "set-face",
								face: "front",
								value: nextFront,
							});
							if (previousProcessedUrl && previousProcessedUrl !== localUrl) {
								revokeIfUnused([previousProcessedUrl], nextConfig);
							}
							notify("Đã tự động tách nền", "info");
							return;
						}
					} catch {
						if (
							!active ||
							configRef.current.shape.type !== "die-cut" ||
							getFrontSourceStateKey(configRef.current.front) !== sourceKey
						) {
							return;
						}
					}
				}
				const message = perimeter.isUniformSuggestion
					? "Ảnh có nền màu đồng nhất — bấm “Tách nền” để xem trước và xác nhận, hoặc giữ nền trong khung."
					: "Ảnh có nền đặc chưa đều màu — bấm “Tách nền” để chấm màu thủ công hoặc giữ nền trong khung.";
				setDieCutSource({ status: "error", sourceKey, error: message });
			} catch (reason) {
				if (!active || getFrontSourceStateKey(configRef.current.front) !== sourceKey) return;
				const message = reason instanceof Error ? reason.message : "Không thể kiểm tra nền ảnh.";
				setDieCutSource({ status: "error", sourceKey, error: message });
			}
		})();
		return () => {
			active = false;
		};
	}, [config.shape.type, config.front.url, dieCutSourceRetryToken, dispatch, frontAlphaKind, frontSourceStateKey, isDemoSample, mediaStore, notify, revokeIfUnused]);
	useEffect(() => {
		if (
			config.shape.type !== "die-cut" ||
			dieCut.status !== "error" ||
			dieCut.errorCode !== "DISCONNECTED_COMPONENTS" ||
			dieCut.revision !== session.revisions.geometry ||
			isDemoSample ||
			smartCropOpen ||
			solidBgOpen ||
			preCropFront
		) {
			return;
		}
		const effectiveUrl = getFaceImageUrl(config.front);
		if (
			!effectiveUrl ||
			isDemoSampleUrl(effectiveUrl) ||
			autoCropAttemptedUrlsRef.current.has(effectiveUrl)
		) {
			return;
		}
		autoCropAttemptedUrlsRef.current.add(effectiveUrl);
		const capturedVariantId = variantStateRef.current.activeId;
		const capturedRevision = session.revisions.geometry;
		let active = true;
		setAutoCropping(true);
		void (async () => {
			try {
				const img = await loadSanityImage(getAlphaSafeSanityCdnUrl(effectiveUrl));
				if (
					!active ||
					variantStateRef.current.activeId !== capturedVariantId ||
					configRef.current.shape.type !== "die-cut" ||
					getFaceImageUrl(configRef.current.front) !== effectiveUrl
				) {
					return;
				}
				const suggestion = suggestSmartCropFromImage(img);
				if (!suggestion.hasSuggestion || isFullCropRect(suggestion.rect, img.width, img.height)) {
					return;
				}
				const encoded = await encodeCroppedImageToPng(img, suggestion.rect);
				if (
					!active ||
					variantStateRef.current.activeId !== capturedVariantId ||
					configRef.current.shape.type !== "die-cut" ||
					getFaceImageUrl(configRef.current.front) !== effectiveUrl ||
					dieCut.revision !== capturedRevision
				) {
					return;
				}
				const croppedUrl = mediaStore.register(encoded.blob, "keychain-front-cropped.png");
				const previousFront = configRef.current.front;
				const retainedPreCrop: PreCropFrontState = {
					face: cloneImageFace(previousFront),
					alphaKind: frontAlphaKindRef.current,
				};
				const nextFront = {
					url: croppedUrl,
					transform: { ...previousFront.transform },
				};
				preCropFrontRef.current = retainedPreCrop;
				setPreCropFront(retainedPreCrop);
				frontAlphaKindRef.current = "transparent";
				setFrontAlphaKind("transparent");
				dispatch({
					type: "set-face",
					face: "front",
					value: nextFront,
				});
				notify("Đã tự động chọn vùng cắt chính", "info");
			} catch {
				// Leave the manual Smart Crop recovery UI active on failure
			} finally {
				if (active) {
					setAutoCropping(false);
				}
			}
		})();
		return () => {
			active = false;
			setAutoCropping(false);
		};
	}, [
		config.front,
		config.shape.type,
		dieCut.errorCode,
		dieCut.revision,
		dieCut.status,
		dispatch,
		isDemoSample,
		mediaStore,
		notify,
		preCropFront,
		session.revisions.geometry,
		smartCropOpen,
		solidBgOpen,
	]);
	useEffect(() => {
		if (exportError) notify(exportError, "error");
	}, [exportError, notify]);
	useEffect(() => {
		if (frontRemovalStatus === "error" || frontRemovalStatus === "unsupported")
			notify(
				frontRemovalError || "Không thể tách nền ảnh.",
				frontRemovalStatus === "unsupported" ? "info" : "error"
			);
		if (backRemovalStatus === "error" || backRemovalStatus === "unsupported")
			notify(
				backRemovalError || "Không thể tách nền ảnh.",
				backRemovalStatus === "unsupported" ? "info" : "error"
			);
	}, [backRemovalError, backRemovalStatus, frontRemovalError, frontRemovalStatus, notify]);
	useEffect(() => {
		cancelBackgroundRemoval("front");
	}, [cancelBackgroundRemoval, config.front.url]);
	useEffect(() => {
		cancelBackgroundRemoval("backCustom");
	}, [cancelBackgroundRemoval, config.backCustom?.url]);
	useEffect(
		() => () => {
			sessionGenerationRef.current += 1;
			faceSelectionRevisions.current.front += 1;
			faceSelectionRevisions.current.backCustom += 1;
			cancelBackgroundRemoval("front");
			cancelBackgroundRemoval("backCustom");
			mediaStore.clear();
		},
		[cancelBackgroundRemoval, mediaStore]
	);
	const captureSelectionSnapshot = useCallback(
		(face: "front" | "backCustom", revisionOverride?: number): SelectionIntentSnapshot => ({
			variantId: variantStateRef.current.activeId,
			face,
			backMode: configRef.current.backMode,
			view: viewRef.current,
			selectionRevision: revisionOverride ?? faceSelectionRevisions.current[face],
			sessionGeneration: sessionGenerationRef.current,
		}),
		[]
	);
	const selectLocalFaceImage = useCallback(
		async (face: "front" | "backCustom", file?: File, notice?: string) => {
			if (!file) return;
			const revision = ++faceSelectionRevisions.current[face];
			const captured = captureSelectionSnapshot(face, revision);
			cancelBackgroundRemoval(face);
			const analyticsName = face === "front" ? "keychain_image_upload" : "keychain_custom_back";
			try {
				const { url, alphaKind } = await validateAndRegisterLocalImage(file, mediaStore);
				const current = captureSelectionSnapshot(face);
				if (
					!isSelectionIntentCurrent(captured, current) &&
					(current.variantId !== captured.variantId ||
						current.selectionRevision !== captured.selectionRevision ||
						current.sessionGeneration !== captured.sessionGeneration)
				) {
					revokeIfUnused([url]);
					return;
				}
				const previousFace =
					face === "front" ? configRef.current.front : configRef.current.backCustom;
				const previousPreCrop = face === "front" ? preCropFrontRef.current : undefined;
				if (face === "front") {
					if (smartCropSessionRef.current) smartCropSessionRef.current.cancelled = true;
					setSmartCropOpen(false);
					setSmartCropSourceUrl(undefined);
					if (solidBgSessionRef.current) solidBgSessionRef.current.cancelled = true;
					setSolidBgOpen(false);
					setSolidBgSourceUrl(undefined);
					preCropFrontRef.current = undefined;
					setPreCropFront(undefined);
					isDemoSampleRef.current = false;
					setIsDemoSample(false);
					frontAlphaKindRef.current = alphaKind;
					setFrontAlphaKind(alphaKind);
				}
				const nextFace = { url, transform: defaultImageTransform };
				const nextConfig =
					face === "front"
						? { ...configRef.current, front: nextFace }
						: { ...configRef.current, backCustom: nextFace };
				dispatch({
					type: "set-face",
					face,
					value: nextFace,
				});
				revokeIfUnused(
					[
						previousFace?.url &&
						previousFace.url !== url &&
						!isDemoSampleUrl(previousFace.url)
							? previousFace.url
							: undefined,
						previousFace?.processedUrl && previousFace.processedUrl !== url
							? previousFace.processedUrl
							: undefined,
						previousPreCrop?.face.url &&
						previousPreCrop.face.url !== url &&
						!isDemoSampleUrl(previousPreCrop.face.url)
							? previousPreCrop.face.url
							: undefined,
						previousPreCrop?.face.processedUrl && previousPreCrop.face.processedUrl !== url
							? previousPreCrop.face.processedUrl
							: undefined,
					],
					nextConfig,
					face === "front" ? { value: undefined } : undefined
				);
				trackKeychainAction(analyticsName, { result: "success" });
				if (notice) notify(notice, "info");
				collectUploadInBackground(url, nextConfig);
			} catch (reason) {
				const current = captureSelectionSnapshot(face);
				if (
					current.variantId !== captured.variantId ||
					current.selectionRevision !== captured.selectionRevision ||
					current.sessionGeneration !== captured.sessionGeneration
				) {
					return;
				}
				const message =
					reason instanceof Error
						? reason.message
						: "Chọn ảnh PNG, JPEG hoặc WebP tối đa 10 MB.";
				notify(message, "error");
				trackKeychainAction(analyticsName, { result: "error" });
			}
		},
		[cancelBackgroundRemoval, captureSelectionSnapshot, collectUploadInBackground, dispatch, mediaStore, notify, revokeIfUnused]
	);
	const handleGlobalImageInput = useCallback(
		(file: File, isEditable: boolean) => {
			const modalOpen =
				exportOpen ||
				exportChooserOpen ||
				proofOpen ||
				compareOpen ||
				pilotDialogOpen ||
				inspectionSheetOpen ||
				smartCropOpen ||
				solidBgOpen ||
				Boolean(pendingAcrylic) ||
				Boolean(pendingReplaceConfirm);
			const target = resolveGlobalImageInputTarget({
				view: viewRef.current,
				backMode: configRef.current.backMode,
				preview: session.preview,
				cameraPreset3d: session.preview === "3d" ? cameraPreset3dRef.current : undefined,
				hasFrontImage: Boolean(configRef.current.front.url),
				hasBackCustomImage: Boolean(configRef.current.backCustom?.url),
				isEditable,
				modalOpen,
			});
			if (!target) return false;
			if (target.requiresConfirmation) {
				const snapshot = captureSelectionSnapshot(target.face);
				setPendingReplaceConfirm({ file, target, snapshot });
				return true;
			}
			void selectLocalFaceImage(target.face, file, target.notice);
			return true;
		},
		[
			captureSelectionSnapshot,
			compareOpen,
			exportChooserOpen,
			exportOpen,
			inspectionSheetOpen,
			pendingAcrylic,
			pendingReplaceConfirm,
			pilotDialogOpen,
			proofOpen,
			selectLocalFaceImage,
			session.preview,
			smartCropOpen,
			solidBgOpen,
		]
	);
	const readClipboardImageForFace = useCallback(
		async (face: "front" | "backCustom") => {
			if (!isClipboardReadSupported()) {
				notify(CLIPBOARD_FALLBACK_GUIDANCE, "info");
				return;
			}
			const captured = captureSelectionSnapshot(face);
			try {
				const items = await navigator.clipboard.read();
				const current = captureSelectionSnapshot(face);
				if (!isSelectionIntentCurrent(captured, current)) return;
				const extracted = await extractSingleClipboardImage(items);
				const afterExtract = captureSelectionSnapshot(face);
				if (!isSelectionIntentCurrent(captured, afterExtract)) return;
				if (extracted.status === "multiple") {
					notify(extracted.message, "warning");
					return;
				}
				if (extracted.status === "none") {
					notify(CLIPBOARD_FALLBACK_GUIDANCE, "info");
					return;
				}
				const notice =
					face === "backCustom" ? PASTE_BACK_NOTICE_MESSAGE : PASTE_FRONT_NOTICE_MESSAGE;
				void selectLocalFaceImage(face, extracted.file, notice);
			} catch {
				const current = captureSelectionSnapshot(face);
				if (!isSelectionIntentCurrent(captured, current)) return;
				notify(CLIPBOARD_FALLBACK_GUIDANCE, "info");
			}
		},
		[captureSelectionSnapshot, notify, selectLocalFaceImage]
	);
	const handleConfirmPendingReplace = useCallback(() => {
		const pending = pendingReplaceConfirm;
		setPendingReplaceConfirm(null);
		if (!pending) return;
		const current = captureSelectionSnapshot(pending.target.face);
		if (!isSelectionIntentCurrent(pending.snapshot, current)) return;
		void selectLocalFaceImage(pending.target.face, pending.file, pending.target.notice);
	}, [captureSelectionSnapshot, pendingReplaceConfirm, selectLocalFaceImage]);
	const handleCancelPendingReplace = useCallback(() => {
		setPendingReplaceConfirm(null);
	}, []);
	const onImage = useCallback(
		(file?: File) => {
			void selectLocalFaceImage("front", file);
		},
		[selectLocalFaceImage]
	);
	const onBackImage = useCallback(
		(file?: File) => {
			void selectLocalFaceImage("backCustom", file);
		},
		[selectLocalFaceImage]
	);
	const handleMultipleFiles = useCallback(
		(message: string) => {
			notify(message, "warning");
		},
		[notify]
	);
	useEffect(() => {
		if (typeof window === "undefined") return;
		const onPaste = (event: ClipboardEvent) => {
			const isEditable = isEditableTarget(event.target);
			const modalOpen =
				exportOpen ||
				exportChooserOpen ||
				proofOpen ||
				compareOpen ||
				pilotDialogOpen ||
				inspectionSheetOpen ||
				smartCropOpen ||
				solidBgOpen ||
				Boolean(pendingAcrylic) ||
				Boolean(pendingReplaceConfirm);
			if (isEditable || modalOpen) return;
			const extracted = extractSingleImageFile({
				files: event.clipboardData?.files,
				items: event.clipboardData?.items,
			});
			if (extracted.status === "none") return;
			event.preventDefault();
			if (extracted.status === "multiple") {
				notify(extracted.message, "warning");
				return;
			}
			handleGlobalImageInput(extracted.file, false);
		};
		window.addEventListener("paste", onPaste);
		return () => window.removeEventListener("paste", onPaste);
	}, [
		compareOpen,
		exportChooserOpen,
		exportOpen,
		handleGlobalImageInput,
		inspectionSheetOpen,
		notify,
		pendingAcrylic,
		pendingReplaceConfirm,
		pilotDialogOpen,
		proofOpen,
		smartCropOpen,
		solidBgOpen,
	]);
	const removeBackImage = () => {
		faceSelectionRevisions.current.backCustom += 1;
		cancelBackgroundRemoval("backCustom");
		const previous = configRef.current.backCustom;
		const nextBack = { transform: defaultImageTransform };
		const nextConfig = { ...configRef.current, backCustom: nextBack };
		dispatch({ type: "set-face", face: "backCustom", value: nextBack });
		revokeIfUnused([previous?.url, previous?.processedUrl], nextConfig);
	};
	const removeFrontImage = () => {
		faceSelectionRevisions.current.front += 1;
		cancelBackgroundRemoval("front");
		const previous = configRef.current.front;
		const previousPreCrop = preCropFrontRef.current;
		if (smartCropSessionRef.current) smartCropSessionRef.current.cancelled = true;
		setSmartCropOpen(false);
		setSmartCropSourceUrl(undefined);
		if (solidBgSessionRef.current) solidBgSessionRef.current.cancelled = true;
		setSolidBgOpen(false);
		setSolidBgSourceUrl(undefined);
		preCropFrontRef.current = undefined;
		setPreCropFront(undefined);
		isDemoSampleRef.current = false;
		setIsDemoSample(false);
		frontAlphaKindRef.current = undefined;
		setFrontAlphaKind(undefined);
		const nextFront = { transform: configRef.current.front.transform };
		const nextConfig = { ...configRef.current, front: nextFront };
		dispatch({
			type: "set-face",
			face: "front",
			value: nextFront,
		});
		revokeIfUnused(
			[
				previous?.url && !isDemoSampleUrl(previous.url) ? previous.url : undefined,
				previous?.processedUrl,
				previousPreCrop?.face.url && !isDemoSampleUrl(previousPreCrop.face.url)
					? previousPreCrop.face.url
					: undefined,
				previousPreCrop?.face.processedUrl,
			],
			nextConfig,
			{ value: undefined }
		);
	};
	const restoreSmartCropFocus = useCallback(() => {
		const target = smartCropReturnFocusRef.current;
		smartCropReturnFocusRef.current = null;
		if (!target || typeof window === "undefined") return;
		window.requestAnimationFrame(() => {
			if (target.isConnected) target.focus();
		});
	}, []);
	const handleOpenSmartCrop = useCallback(() => {
		const sourceFace = preCropFrontRef.current?.face ?? configRef.current.front;
		const sourceUrl = getFaceImageUrl(sourceFace);
		if (!sourceUrl) return;
		smartCropReturnFocusRef.current =
			typeof document !== "undefined" && document.activeElement instanceof HTMLElement
				? document.activeElement
				: null;
		const requestId = ++smartCropRequestIdRef.current;
		smartCropSessionRef.current = {
			variantId: variantStateRef.current.activeId,
			face: "front",
			sourceUrl,
			configRevision: session.revisions.config,
			faceSelectionRevision: faceSelectionRevisions.current.front,
			requestId,
			cancelled: false,
		};
		setSmartCropSourceUrl(sourceUrl);
		setSmartCropOpen(true);
	}, [session.revisions.config]);
	const handleCloseSmartCrop = useCallback(() => {
		if (smartCropSessionRef.current) {
			smartCropSessionRef.current.cancelled = true;
		}
		setSmartCropOpen(false);
		setSmartCropSourceUrl(undefined);
		restoreSmartCropFocus();
	}, [restoreSmartCropFocus]);
	const handleConfirmSmartCrop = useCallback(
		({ blob }: { blob: Blob }) => {
			const captured = smartCropSessionRef.current;
			if (!captured) return;
			const currentSourceFace = preCropFrontRef.current?.face ?? configRef.current.front;
			const current = {
				variantId: variantStateRef.current.activeId,
				face: "front" as const,
				sourceUrl: getFaceImageUrl(currentSourceFace),
				configRevision: session.revisions.config,
				faceSelectionRevision: faceSelectionRevisions.current.front,
				requestId: smartCropRequestIdRef.current,
			};
			if (!isRecoverySessionCurrent(captured, current)) {
				return;
			}
			const croppedUrl = mediaStore.register(blob, "keychain-front-cropped.png");
			const previousFront = configRef.current.front;
			const retainedPreCrop: PreCropFrontState = preCropFrontRef.current ?? {
				face: cloneImageFace(previousFront),
				alphaKind: frontAlphaKindRef.current,
			};
			const nextFront = {
				url: croppedUrl,
				transform: { ...previousFront.transform },
			};
			const nextConfig = { ...configRef.current, front: nextFront };
			preCropFrontRef.current = retainedPreCrop;
			setPreCropFront(retainedPreCrop);
			frontAlphaKindRef.current = "transparent";
			setFrontAlphaKind("transparent");
			dispatch({
				type: "set-face",
				face: "front",
				value: nextFront,
			});
			revokeIfUnused(
				[
					previousFront.url &&
					previousFront.url !== croppedUrl &&
					!isDemoSampleUrl(previousFront.url)
						? previousFront.url
						: undefined,
					previousFront.processedUrl && previousFront.processedUrl !== croppedUrl
						? previousFront.processedUrl
						: undefined,
				],
				nextConfig,
				{ value: retainedPreCrop }
			);
			smartCropSessionRef.current = null;
			setSmartCropOpen(false);
			setSmartCropSourceUrl(undefined);
			restoreSmartCropFocus();
			notify("Đã áp dụng vùng cắt", "success");
		},
		[dispatch, mediaStore, notify, restoreSmartCropFocus, revokeIfUnused, session.revisions.config]
	);
	const handleUndoSmartCrop = useCallback(() => {
		const restored = preCropFrontRef.current;
		if (!restored) return;
		if (smartCropSessionRef.current) {
			smartCropSessionRef.current.cancelled = true;
		}
		setSmartCropOpen(false);
		setSmartCropSourceUrl(undefined);
		const previousFront = configRef.current.front;
		const nextFront = cloneImageFace(restored.face);
		const nextConfig = { ...configRef.current, front: nextFront };
		preCropFrontRef.current = undefined;
		setPreCropFront(undefined);
		frontAlphaKindRef.current = restored.alphaKind;
		setFrontAlphaKind(restored.alphaKind);
		dispatch({
			type: "set-face",
			face: "front",
			value: nextFront,
		});
		revokeIfUnused(
			[
				previousFront.url &&
				previousFront.url !== nextFront.url &&
				!isDemoSampleUrl(previousFront.url)
					? previousFront.url
					: undefined,
				previousFront.processedUrl && previousFront.processedUrl !== nextFront.processedUrl
					? previousFront.processedUrl
					: undefined,
			],
			nextConfig,
			{ value: undefined }
		);
		notify("Đã hoàn tác về ảnh gốc", "info");
	}, [dispatch, notify, revokeIfUnused]);
	const handleUseFrameFromSmartCrop = useCallback(() => {
		if (smartCropSessionRef.current) {
			smartCropSessionRef.current.cancelled = true;
		}
		setSmartCropOpen(false);
		setSmartCropSourceUrl(undefined);
		dispatch({ type: "select-frame", frameId: "heart" });
		restoreSmartCropFocus();
	}, [dispatch, restoreSmartCropFocus]);
	const handleReplaceFrontFromSmartCrop = useCallback(() => {
		if (smartCropSessionRef.current) {
			smartCropSessionRef.current.cancelled = true;
		}
		setSmartCropOpen(false);
		setSmartCropSourceUrl(undefined);
		triggerFrontPicker();
	}, [triggerFrontPicker]);
	const restoreSolidBgFocus = useCallback(() => {
		const target = solidBgReturnFocusRef.current;
		solidBgReturnFocusRef.current = null;
		if (!target || typeof window === "undefined") return;
		window.requestAnimationFrame(() => {
			if (target.isConnected) target.focus();
		});
	}, []);
	const handleOpenSolidBg = useCallback(() => {
		// Always re-edit from the original immutable front.url (never from a processed cutout)
		const sourceUrl = configRef.current.front.url;
		if (!sourceUrl || isDemoSampleRef.current || isDemoSampleUrl(sourceUrl)) return;
		solidBgReturnFocusRef.current =
			typeof document !== "undefined" && document.activeElement instanceof HTMLElement
				? document.activeElement
				: null;
		const requestId = ++solidBgRequestIdRef.current;
		solidBgSessionRef.current = {
			variantId: variantStateRef.current.activeId,
			face: "front",
			sourceUrl,
			configRevision: session.revisions.config,
			faceSelectionRevision: faceSelectionRevisions.current.front,
			requestId,
			cancelled: false,
		};
		setSolidBgSourceUrl(sourceUrl);
		setSolidBgOpen(true);
	}, [session.revisions.config]);
	const handleCloseSolidBg = useCallback(() => {
		if (solidBgSessionRef.current) {
			solidBgSessionRef.current.cancelled = true;
		}
		setSolidBgOpen(false);
		setSolidBgSourceUrl(undefined);
		restoreSolidBgFocus();
	}, [restoreSolidBgFocus]);
	const handleConfirmSolidBg = useCallback(
		({ blob, width, height }: SolidBgConfirmPayload) => {
			const captured = solidBgSessionRef.current;
			if (!captured) return;
			const current = {
				variantId: variantStateRef.current.activeId,
				face: "front" as const,
				sourceUrl: configRef.current.front.url,
				configRevision: session.revisions.config,
				faceSelectionRevision: faceSelectionRevisions.current.front,
				requestId: solidBgRequestIdRef.current,
			};
			if (!isRecoverySessionCurrent(captured, current)) {
				return;
			}
			const localUrl = mediaStore.register(blob, "keychain-front-background-removed.png", {
				width,
				height,
				alphaKind: "transparent",
				mime: "image/png",
			});
			const previousFront = configRef.current.front;
			const previousProcessedUrl = previousFront.processedUrl;
			const nextFront = {
				...previousFront,
				processedImage: undefined,
				processedUrl: localUrl,
				useProcessed: true,
			};
			const nextConfig = { ...configRef.current, front: nextFront };
			dispatch({
				type: "set-face",
				face: "front",
				value: nextFront,
			});
			if (previousProcessedUrl && previousProcessedUrl !== localUrl) {
				revokeIfUnused([previousProcessedUrl], nextConfig);
			}
			solidBgSessionRef.current = null;
			setSolidBgOpen(false);
			setSolidBgSourceUrl(undefined);
			restoreSolidBgFocus();
			notify("Đã tách nền mặt trước", "success");
		},
		[dispatch, mediaStore, notify, restoreSolidBgFocus, revokeIfUnused, session.revisions.config]
	);
	const handleKeepBackgroundInFrame = useCallback(() => {
		if (solidBgSessionRef.current) {
			solidBgSessionRef.current.cancelled = true;
		}
		setSolidBgOpen(false);
		setSolidBgSourceUrl(undefined);
		dispatch({ type: "select-frame", frameId: "heart" });
		restoreSolidBgFocus();
	}, [dispatch, restoreSolidBgFocus]);
	const removeFaceBackground = async (face: BackgroundRemovalFace) => {
		const value = face === "front" ? config.front : config.backCustom;
		const processed = await removeBackground(face, value?.url);
		if (processed && value) {
			const latest = face === "front" ? configRef.current.front : configRef.current.backCustom;
			if (!latest || latest.url !== value.url) {
				revokeIfUnused([processed.url]);
				return;
			}
			const previousProcessedUrl = latest.processedUrl;
			const nextFace = {
				...latest,
				processedImage: undefined,
				processedUrl: processed.url,
				useProcessed: true,
			};
			const nextConfig =
				face === "front"
					? { ...configRef.current, front: nextFace }
					: { ...configRef.current, backCustom: nextFace };
			dispatch({
				type: "set-face",
				face,
				value: nextFace,
			});
			if (previousProcessedUrl && previousProcessedUrl !== processed.url) {
				revokeIfUnused([previousProcessedUrl], nextConfig);
			}
			trackKeychainAction("keychain_background_removal", { result: "success" });
		} else if (processed === null && value?.url) {
			trackKeychainAction("keychain_background_removal", { result: "error" });
		}
	};
	const selectFaceSource = (face: BackgroundRemovalFace, useProcessed: boolean) => {
		const value = face === "front" ? config.front : config.backCustom;
		if (value?.processedUrl) {
			dispatch({ type: "set-face", face, value: { ...value, useProcessed } });
		}
	};
	const getExportInputs = useCallback(async () => {
		if (!exportReady) throw new Error(exportBlocker?.message || "Chưa sẵn sàng để xuất ảnh.");
		const selectedFrameId = config.shape.type === "frame" ? config.shape.frameId : undefined;
		const frameRecord = selectedFrameId
			? FRAMES.find((item) => item.id === selectedFrameId)
			: undefined;
		if (selectedFrameId && !frameRecord) throw new Error("Không tìm thấy khung đã chọn.");
		const fallbackFrameSource = frameRecord?.src;
		if (!frameOverride && !fallbackFrameSource) throw new Error("Chưa có khung để dựng ảnh.");
		const frame = frameOverride || (await loadFrameSvg(fallbackFrameSource as string));
		const frontUrl = getFaceImageUrl(config.front);
		const backUrl =
			config.acrylicId === "clear" && config.backMode === "custom"
				? getFaceImageUrl(config.backCustom)
				: undefined;
		const [frontImage, backImage] = await Promise.all([
			frontUrl ? loadSanityImage(frontUrl) : Promise.resolve(undefined),
			backUrl ? loadSanityImage(backUrl) : Promise.resolve(undefined),
		]);
		return { frame, frontImage, backImage };
	}, [config, exportBlocker?.message, exportReady, frameOverride]);
	const renderExportByFaceMode = useCallback(
		async (scope: PngScope, scale: PngScale, faceMode: PngFaceMode) => {
			const { frame, frontImage, backImage } = await getExportInputs();
			if (faceMode === "both") {
				return renderDualFaceShowcasePng(frame, config, frontImage, backImage, scale, scope);
			}
			if (faceMode === "cutline") {
				return renderCutlineShowcasePng(frame, config, scale);
			}
			const sideImage =
				faceMode === "back" && config.acrylicId === "clear" && config.backMode === "custom"
					? backImage
					: frontImage;
			return renderShowcasePng(frame, config, sideImage, scale, scope, faceMode);
		},
		[config, getExportInputs]
	);
	const renderExportPreview = useCallback(
		async (scope: PngScope, faceMode: PngFaceMode) =>
			renderExportByFaceMode(scope, 2, faceMode),
		[renderExportByFaceMode]
	);
	const renderCustomerProof = useCallback(async (theme: ProofThemeId = "light") => {
		if (!exportReady || isDemoSampleRef.current) {
			throw new Error(exportBlocker?.message || "Chưa sẵn sàng để tạo bản duyệt 2 mặt.");
		}
		const selectedFrameId = config.shape.type === "frame" ? config.shape.frameId : undefined;
		const frameRecord = selectedFrameId
			? FRAMES.find((item) => item.id === selectedFrameId)
			: undefined;
		if (selectedFrameId && !frameRecord) throw new Error("Không tìm thấy khung đã chọn.");
		const fallbackFrameSource = frameRecord?.src;
		if (!frameOverride && !fallbackFrameSource) throw new Error("Chưa có khung để dựng bản duyệt.");
		const frame = frameOverride || (await loadFrameSvg(fallbackFrameSource as string));
		const frontUrl = getFaceImageUrl(config.front);
		const backUrl =
			config.acrylicId === "clear" && config.backMode === "custom"
				? getFaceImageUrl(config.backCustom)
				: undefined;
		const [frontImage, backImage] = await Promise.all([
			frontUrl ? loadSanityImage(frontUrl) : Promise.resolve(undefined),
			backUrl ? loadSanityImage(backUrl) : Promise.resolve(undefined),
		]);
		return renderCustomerProofPng({
			frame,
			config,
			frontImage,
			backImage,
			activeVariantLabel,
			theme,
		});
	}, [activeVariantLabel, config, exportBlocker?.message, exportReady, frameOverride]);
	const handleProofDownloadComplete = useCallback(
		(result: "success" | "error", _metadata?: unknown, proofTheme: ProofThemeId = "light") => {
			if (isDemoSampleRef.current) return;
			trackKeychainAction("keychain_export", { variant: "customer-proof", result });
			if (result !== "success") return;
			const latestConfig = cloneKeychainConfig(configRef.current);
			const frontUrl = latestConfig.front.url;
			if (!frontUrl || isDemoSampleUrl(frontUrl)) return;
			const existingId = getActiveBgRecordId(latestConfig, preCropFrontRef.current);
			const recordId = existingId || createKeychainUuid();
			if (!existingId) {
				bgRecordIdBySourceUrlRef.current.set(frontUrl, recordId);
			}
			void (async () => {
				try {
					const persistedConfig = await resolveConfigForExport(latestConfig, mediaStore);
					await saveKeychainSnapshot(persistedConfig, recordId, {
						exported: true,
						exportDetails: {
							format: "customer-proof",
							faceMode: "both",
							scope: "full-keychain",
							proofTheme,
							exportedAt: new Date().toISOString(),
						},
					});
				} catch {
					// Silent background sync: never disturb user proof download
				}
			})();
		},
		[getActiveBgRecordId, mediaStore]
	);
	const resolvePilotInputs = useCallback(async () => {
		const latestConfig = configRef.current;
		const selectedFrameId =
			latestConfig.shape.type === "frame" ? latestConfig.shape.frameId : undefined;
		const frameRecord = selectedFrameId
			? FRAMES.find((item) => item.id === selectedFrameId)
			: undefined;
		const frame: FrameSvgData | null =
			latestConfig.shape.type === "die-cut"
				? dieCutReady
					? frameOverride ?? null
					: null
				: frameRecord
					? await loadFrameSvg(frameRecord.src).catch(() => null)
					: null;

		const frontUrl = getFaceImageUrl(latestConfig.front);
		const needsCustomBack =
			latestConfig.acrylicId === "clear" && latestConfig.backMode === "custom";
		const backUrl = needsCustomBack ? getFaceImageUrl(latestConfig.backCustom) : undefined;
		let decodeError: string | null = null;
		const [frontImage, backImage] = await Promise.all([
			frontUrl
				? loadSanityImage(frontUrl).catch((reason) => {
						decodeError =
							reason instanceof Error
								? reason.message
								: "Không giải mã được ảnh mặt trước.";
						return undefined;
				  })
				: Promise.resolve(undefined),
			backUrl
				? loadSanityImage(backUrl).catch((reason) => {
						decodeError =
							decodeError ||
							(reason instanceof Error
								? reason.message
								: "Không giải mã được ảnh mặt sau riêng.");
						return undefined;
				  })
				: Promise.resolve(undefined),
		]);

		const profile = DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT;
		const dimensions = frame ? computePhysicalDimensions(frame, latestConfig, profile) : null;
		const frontDpi =
			frame && frontImage && (frontImage.naturalWidth || frontImage.width) > 0
				? computeEffectiveSourceDpi(
						frame,
						latestConfig,
						{
							width: frontImage.naturalWidth || frontImage.width,
							height: frontImage.naturalHeight || frontImage.height,
						},
						"front",
						profile
				  )
				: null;
		const backDpi =
			frame && needsCustomBack && backImage && (backImage.naturalWidth || backImage.width) > 0
				? computeEffectiveSourceDpi(
						frame,
						latestConfig,
						{
							width: backImage.naturalWidth || backImage.width,
							height: backImage.naturalHeight || backImage.height,
						},
						"backCustom",
						profile
				  )
				: null;
		const preflightMatchesCurrent =
			technicalInspection.preflight?.designRevision === session.revisions.config &&
			technicalInspection.preflight?.geometryRevision === session.revisions.geometry &&
			technicalInspection.preflight?.activeVariantId === variantStateRef.current.activeId;
		const whiteMask = preflightMatchesCurrent
			? technicalInspection.whiteMaskBundle?.analysis ?? null
			: null;
		const preflight = evaluateTechnicalPreflight({
			config: latestConfig,
			profile,
			designRevision: session.revisions.config,
			geometryRevision: session.revisions.geometry,
			activeVariantId: variantStateRef.current.activeId,
			activeView: session.view,
			isDemoSample: isDemoSampleRef.current,
			frontAlphaKind: frontAlphaKindRef.current,
			frame,
			dieCutStatus: dieCut.status,
			dieCutReady,
			dieCutSourceStatus,
			dieCutError: dieCutSourceError || dieCut.error,
			dimensions,
			frontDpi,
			backDpi,
			whiteMask,
		});

		return {
			config: cloneKeychainConfig(latestConfig),
			frame,
			frontImage,
			backImage,
			dimensions,
			frontDpi,
			backDpi,
			whiteMask,
			preflight,
			profile,
			decodeError,
		};
	}, [
		dieCut.error,
		dieCut.status,
		dieCutReady,
		dieCutSourceError,
		dieCutSourceStatus,
		frameOverride,
		session.revisions.config,
		session.revisions.geometry,
		session.view,
		technicalInspection.preflight,
		technicalInspection.whiteMaskBundle,
	]);
	const evaluatePilotEligibility = useCallback(async () => {
		const [resolved, eligibilityMod] = await Promise.all([
			resolvePilotInputs(),
			import("@/components/keychain-builder/pilot/eligibility"),
		]);
		return eligibilityMod.evaluatePilotExportEligibility({
			config: resolved.config,
			profile: resolved.profile,
			isDemoSample: isDemoSampleRef.current,
			frame: resolved.frame,
			dieCutStatus: dieCut.status,
			dieCutReady,
			dieCutSourceStatus,
			dieCutError: dieCutSourceError || dieCut.error,
			frontDpi: resolved.frontDpi,
			backDpi: resolved.backDpi,
			whiteMask: resolved.whiteMask,
			preflight: resolved.preflight,
			dimensions: resolved.dimensions,
			decodeError: resolved.decodeError,
			frontAlphaKind: frontAlphaKindRef.current,
		});
	}, [dieCut.error, dieCut.status, dieCutReady, dieCutSourceError, dieCutSourceStatus, resolvePilotInputs]);
	const buildPilotPackageAction = useCallback(
		async (params: {
			guard: PilotRevisionGuard;
			signal: AbortSignal;
			isCurrent: () => boolean;
			onProgress: (stage: PilotBuildStage, labelVi: string) => void;
		}) => {
			const [resolved, builderMod] = await Promise.all([
				resolvePilotInputs(),
				import("@/components/keychain-builder/pilot/buildPilotPackage"),
			]);
			return builderMod.buildPilotPackage({
				snapshot: {
					guard: params.guard,
					config: resolved.config,
					frame: resolved.frame,
					frontImage: resolved.frontImage,
					backImage: resolved.backImage,
					activeVariantLabel,
					activeView: session.view,
					isDemoSample: isDemoSampleRef.current,
					frontAlphaKind: frontAlphaKindRef.current,
					dieCutStatus: dieCut.status,
					dieCutReady,
					dieCutSourceStatus,
					dieCutError: dieCutSourceError || dieCut.error,
					dimensions: resolved.dimensions,
					frontDpi: resolved.frontDpi,
					backDpi: resolved.backDpi,
					whiteMask: resolved.whiteMask,
					preflight: resolved.preflight,
					profile: resolved.profile,
					rolloutGate,
					createdAt: new Date(),
				},
				signal: params.signal,
				isCurrent: params.isCurrent,
				onProgress: params.onProgress,
			});
		},
		[
			activeVariantLabel,
			dieCut.error,
			dieCut.status,
			dieCutReady,
			dieCutSourceError,
			dieCutSourceStatus,
			resolvePilotInputs,
			rolloutGate,
			session.view,
		]
	);
	const renderVariantComparePreview = useCallback(
		async (slot: KeychainVariantSlot) => {
			const slotConfig = slot.config;
			let frame: FrameSvgData | undefined;
			const slotShape = slotConfig.shape;
			if (slotShape.type === "die-cut") {
				const cacheKey = getDieCutGeometryCacheKey(slotConfig);
				frame = dieCutFrameCacheRef.current.get(cacheKey);
				if (!frame) {
					throw new Error("Chọn phương án này để dựng viền cắt trước khi đối chiếu 2D.");
				}
			} else {
				const frameRecord = FRAMES.find((item) => item.id === slotShape.frameId);
				if (!frameRecord) {
					throw new Error("Không tìm thấy khung của phương án này.");
				}
				frame = await loadFrameSvg(frameRecord.src);
			}
			const url = getFaceImageUrl(
				session.view === "back" && slotConfig.backMode === "custom"
					? slotConfig.backCustom
					: slotConfig.front
			);
			const image = url ? await loadSanityImage(url) : undefined;
			return renderShowcasePng(frame, slotConfig, image, 1, "full-keychain", session.view);
		},
		[session.view]
	);
	const routeToExportBlocker = useCallback(() => {
		if (!exportBlocker) return false;
		notify(exportBlocker.message, exportBlocker.action === "wait" ? "info" : "warning");
		if (exportBlocker.action === "pick-front") {
			triggerFrontPicker();
			return true;
		}
		if (exportBlocker.action === "open-back") {
			selectTab("back", true);
			return true;
		}
		if (exportBlocker.action === "open-shape") {
			selectTab("cut", true);
		}
		return true;
	}, [exportBlocker, notify, selectTab, triggerFrontPicker]);
	const handleExportButtonClick = useCallback(() => {
		if (routeToExportBlocker()) return;
		setExportOpen(true);
	}, [routeToExportBlocker]);
	const handleProofButtonClick = useCallback(() => {
		if (routeToExportBlocker()) return;
		setProofOpen(true);
	}, [routeToExportBlocker]);
	const primaryActionState = useMemo(
		() =>
			deriveKeychainPrimaryAction({
				loadingDesign: isLoadingDesign,
				loadError,
				smartCropOpen,
				solidBgOpen,
				isDemoSample,
				config,
				hasLocalBlob: (url) => mediaStore.has(url),
				uploadOrProcessingBusy,
				dieCutReady,
				dieCutStatus: effectiveDieCutStatus,
				dieCutSourceStatus,
				dieCutError: dieCutSourceError || dieCut.error,
				dieCutErrorCode: autoCropping ? undefined : dieCut.errorCode,
				frontAlphaKind,
				exportBusy: exportStatus === "pending",
			}),
		[
			autoCropping,
			config,
			dieCut.error,
			dieCut.errorCode,
			effectiveDieCutStatus,
			dieCutReady,
			dieCutSourceError,
			dieCutSourceStatus,
			exportStatus,
			frontAlphaKind,
			isDemoSample,
			isLoadingDesign,
			loadError,
			mediaStore,
			smartCropOpen,
			solidBgOpen,
			uploadOrProcessingBusy,
		]
	);
	const handleOpenExportChooser = useCallback(() => {
		if (routeToExportBlocker()) return;
		pendingExportChoiceRef.current = null;
		restoreExportFocusRef.current = true;
		setExportChooserOpen(true);
	}, [routeToExportBlocker]);
	const handleChooseShowcaseFromSheet = useCallback(() => {
		pendingExportChoiceRef.current = "showcase";
		restoreExportFocusRef.current = false;
		setExportChooserOpen(false);
	}, []);
	const handleChooseProofFromSheet = useCallback(() => {
		pendingExportChoiceRef.current = "proof";
		restoreExportFocusRef.current = false;
		setExportChooserOpen(false);
	}, []);
	const handleExportChooserExited = useCallback(() => {
		const choice = pendingExportChoiceRef.current;
		pendingExportChoiceRef.current = null;
		if (choice === "showcase") {
			handleExportButtonClick();
			return;
		}
		if (choice === "proof") {
			handleProofButtonClick();
			return;
		}
		if (restoreExportFocusRef.current) {
			restoreExportFocusRef.current = false;
			focusVisiblePrimaryOrFallback();
		}
	}, [focusVisiblePrimaryOrFallback, handleExportButtonClick, handleProofButtonClick]);
	const handleRetryDieCut = useCallback(() => {
		if (dieCutSourceStatus === "error") {
			setDieCutSourceRetryToken((current) => current + 1);
			return;
		}
		if (dieCut.errorCode === "IMAGE_DECODE_FAILED") {
			const frontUrl = getFaceImageUrl(configRef.current.front);
			if (frontUrl) {
				evictCachedSanityImage(frontUrl);
				evictCachedSanityImage(getAlphaSafeSanityCdnUrl(frontUrl));
			}
		}
		setDieCutRetryToken((current) => current + 1);
	}, [dieCut.errorCode, dieCutSourceStatus]);
	const handlePrimaryAction = useCallback(
		(actionId: KeychainPrimaryActionId) => {
			switch (actionId) {
				case "retry-load":
					setLoadRetryToken((current) => current + 1);
					break;
				case "pick-front":
					triggerFrontPicker();
					break;
				case "open-solid-bg":
					handleOpenSolidBg();
					break;
				case "open-smart-crop":
					handleOpenSmartCrop();
					break;
				case "open-back":
					selectTab("back", true);
					break;
				case "retry-die-cut":
					handleRetryDieCut();
					break;
				case "use-frame":
					dispatch({ type: "select-frame", frameId: "heart" });
					break;
				case "open-export-chooser":
					handleOpenExportChooser();
					break;
				default:
					break;
			}
		},
		[
			dispatch,
			handleOpenExportChooser,
			handleOpenSmartCrop,
			handleOpenSolidBg,
			handleRetryDieCut,
			selectTab,
			triggerFrontPicker,
		]
	);
	const handleSecondaryAction = useCallback(
		(actionId: KeychainSecondaryActionId) => {
			switch (actionId) {
				case "fresh-start":
					void router.replace("/builder/keychain");
					break;
				case "use-frame":
				case "keep-in-frame":
					dispatch({ type: "select-frame", frameId: "heart" });
					break;
				case "pick-front":
					triggerFrontPicker();
					break;
				default:
					break;
			}
		},
		[dispatch, router, triggerFrontPicker]
	);
	const onExport = async (scope: PngScope, scale: PngScale, faceMode: PngFaceMode) => {
		if (!exportReady || isDemoSample) {
			notify(exportBlocker?.message || "Chưa sẵn sàng để xuất PNG.", "warning");
			return;
		}
		try {
			const preferredRecordId = getActiveBgRecordId(config, preCropFront);
			const effectiveScope: PngScope = faceMode === "cutline" ? "charm-only" : scope;
			const outcome = await exportDesign(
				config,
				() => renderExportByFaceMode(effectiveScope, scale, faceMode),
				(draft) => resolveConfigForExport(draft, mediaStore),
				preferredRecordId,
				{
					format: "png",
					faceMode,
					scope: effectiveScope,
					scale,
					pxPerCm: scale * 100,
					exportedAt: new Date().toISOString(),
				}
			);
			if (outcome.status === "completed") {
				setLastExportedFace(faceMode);
				trackKeychainAction("keychain_export", { variant: scope, scale, result: "success" });
			}
		} catch {
			setLastExportedFace(null);
			trackKeychainAction("keychain_export", { variant: scope, scale, result: "error" });
		}
	};
	const renderFrontContent = () => (
		<>
			<ImageUpload
				hasImage={Boolean(imageUrl)}
				imageUrl={imageUrl}
				isDemoSample={isDemoSample}
				guidanceText={frontGuidanceText}
				hasPreCropFront={Boolean(preCropFront)}
				canSolidBgRemove={
					Boolean(config.front.url) &&
					frontAlphaKind !== "transparent" &&
					primaryActionState.kind !== "needs-solid-bg"
				}
				hasProcessedSolidBg={Boolean(config.front.processedUrl)}
				onSelect={onImage}
				onPasteFromClipboard={
					clipboardReadSupported ? () => void readClipboardImageForFace("front") : undefined
				}
				onSelectSample={onTrySample}
				onMultipleFiles={handleMultipleFiles}
				onRemove={removeFrontImage}
				onUndoCrop={handleUndoSmartCrop}
				onRecrop={handleOpenSmartCrop}
				onOpenSolidBg={handleOpenSolidBg}
			/>
			<RemoveBackground
				label="mặt trước"
				hasImage={Boolean(config.front.url) && !isDemoSample}
				hasProcessed={Boolean(config.front.processedUrl)}
				useProcessed={config.front.useProcessed}
				enabled={backgroundRemovalEnabled && !isDemoSample}
				state={backgroundRemovalStates.front}
				onRemove={() => void removeFaceBackground("front")}
				onUseOriginal={() => selectFaceSource("front", false)}
				onUseProcessed={() => selectFaceSource("front", true)}
			/>
		</>
	);
	const handleSizeChange = useCallback(
		(sizeCm: number) => {
			if (configRef.current.shape.type === "die-cut") {
				const { adjustment } = normalizeDieCutDraftConfig({
					...configRef.current,
					sizeCm,
				});
				setDieCutAdjustmentNotice(adjustment.summaryVi);
				if (adjustment.summaryVi) {
					notify(adjustment.summaryVi, "info");
				}
			} else {
				setDieCutAdjustmentNotice(null);
			}
			dispatch({ type: "set-size", sizeCm });
		},
		[dispatch, notify]
	);
	const renderCutContent = () => (
		<Stack spacing={1.25}>
			<ShapeControls
				config={config}
				adjustmentNotice={dieCutAdjustmentNotice}
				onChange={(action) => {
					if (action.type === "select-die-cut") {
						const candidate: KeychainConfig = {
							...configRef.current,
							shape:
								configRef.current.shape.type === "die-cut"
									? configRef.current.shape
									: { type: "die-cut", paddingMm: 5, smoothness: 4 },
						};
						const { adjustment } = normalizeDieCutDraftConfig(candidate);
						setDieCutAdjustmentNotice(adjustment.summaryVi);
						dispatch(action);
						if (adjustment.summaryVi) {
							notify(adjustment.summaryVi, "info");
						} else {
							notify("Đang tạo đường cắt theo ảnh…", "info");
						}
						return;
					}
					if (action.type === "select-frame" || action.type === "set-cut-border") {
						setDieCutAdjustmentNotice(null);
					}
					dispatch(action);
				}}
			/>
			<AppearanceControls
				section="size"
				config={config}
				onRing={onRing}
				onFrame={onFrame}
				onSize={handleSizeChange}
				onAcrylic={onAcrylic}
				onOpaque={setPendingAcrylic}
				onMaterial={(material) => dispatch({ type: "set-material", material })}
			/>
		</Stack>
	);
	const renderRingContent = () => (
		<AppearanceControls
			section="ring"
			config={config}
			onRing={onRing}
			onFrame={onFrame}
			onSize={handleSizeChange}
			onAcrylic={onAcrylic}
			onOpaque={setPendingAcrylic}
			onMaterial={(material) => dispatch({ type: "set-material", material })}
		/>
	);
	const renderBackContent = () => (
		<>
			<BackControls
				acrylicId={config.acrylicId}
				backMode={config.backMode}
				face={config.backCustom}
				hasCustomImage={Boolean(config.backCustom?.url)}
				frameAspect={backFrameAspect}
				onModeChange={(backMode) => {
					dispatch({ type: "set-back-mode", backMode });
					trackKeychainAction("keychain_back_mode", {
						mode: backMode,
						print_sides: backMode === "mirror-front" || backMode === "custom" ? 2 : 1,
					});
				}}
				onUpload={onBackImage}
				onPasteFromClipboard={
					clipboardReadSupported ? () => void readClipboardImageForFace("backCustom") : undefined
				}
				onMultipleFiles={handleMultipleFiles}
				onDiscard={removeBackImage}
			/>
			{config.backCustom?.url && (
				<RemoveBackground
					label="mặt sau"
					hasImage={Boolean(config.backCustom.url)}
					hasProcessed={Boolean(config.backCustom.processedUrl)}
					useProcessed={config.backCustom.useProcessed}
					enabled={backgroundRemovalEnabled}
					state={backgroundRemovalStates.backCustom}
					onRemove={() => void removeFaceBackground("backCustom")}
					onUseOriginal={() => selectFaceSource("backCustom", false)}
					onUseProcessed={() => selectFaceSource("backCustom", true)}
				/>
			)}
		</>
	);
	const renderMaterialContent = () => (
		<AppearanceControls
			section="material"
			config={config}
			onRing={onRing}
			onFrame={onFrame}
			onSize={handleSizeChange}
			onAcrylic={onAcrylic}
			onOpaque={setPendingAcrylic}
			onMaterial={(material) => dispatch({ type: "set-material", material })}
		/>
	);
	const renderTabContent = (tab: BuilderTabId) => {
		switch (tab) {
			case "image":
				return renderFrontContent();
			case "cut":
				return renderCutContent();
			case "ring":
				return renderRingContent();
			case "back":
				return renderBackContent();
			case "mica":
				return renderMaterialContent();
		}
	};

	const renderPrimaryActionFooter = (surface: "mobile" | "desktop") => {
		const isMobile = surface === "mobile";
		const primaryAction = primaryActionState.primaryAction;
		const secondaryAction = primaryActionState.secondaryAction;
		const showPasteSecondary =
			primaryActionState.kind === "empty-or-sample" && clipboardReadSupported;
		return (
			<Stack
				spacing={0.5}
				data-primary-action-bar={surface}
				sx={{
					px: isMobile ? 1 : 1.25,
					pt: isMobile ? 0.5 : 0.75,
					pb: isMobile ? "calc(6px + env(safe-area-inset-bottom))" : 0.9,
					borderTop: "1px solid #2b2d37",
					bgcolor: "#191a20",
					flexShrink: 0,
				}}
			>
				{primaryActionState.isWaiting ? (
					<Stack
						direction="row"
						spacing={0.75}
						alignItems="center"
						justifyContent="center"
						role="status"
						data-primary-progress="true"
						sx={{ minHeight: isMobile ? 36 : 34, px: 0.75 }}
					>
						<CircularProgress size={16} sx={{ color: "#f47a28" }} />
						<Typography variant="body2" sx={{ color: "#f0f1f6", fontWeight: 600, fontSize: 12.5 }}>
							{primaryActionState.statusLabel}
						</Typography>
					</Stack>
				) : (
					<>
						<Typography
							variant="caption"
							role="status"
							sx={{
								color: primaryActionState.canExport ? "#a7e3b3" : "#ffcb9a",
								fontSize: 11.5,
								lineHeight: 1.3,
							}}
						>
							{primaryActionState.statusLabel}
						</Typography>
						{primaryAction && showPasteSecondary ? (
							<Box
								sx={{
									display: "grid",
									gridTemplateColumns: "2fr 1fr",
									gap: 0.75,
									width: "100%",
								}}
							>
								<Button
									ref={isMobile ? mobilePrimaryCtaRef : desktopPrimaryCtaRef}
									variant="contained"
									data-primary-cta={primaryAction.id}
									onClick={() => handlePrimaryAction(primaryAction.id)}
									startIcon={
										<svg
											width="15"
											height="15"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											strokeWidth="2.2"
											strokeLinecap="round"
											strokeLinejoin="round"
											aria-hidden="true"
										>
											<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
											<polyline points="17 8 12 3 7 8" />
											<line x1="12" y1="3" x2="12" y2="15" />
										</svg>
									}
									sx={{
										minWidth: 0,
										minHeight: isMobile ? 36 : 36,
										height: 36,
										px: 1.25,
										borderRadius: 1.25,
										bgcolor: "#f47a28",
										color: "#101116",
										fontSize: 13,
										fontWeight: 750,
										textTransform: "none",
										whiteSpace: "nowrap",
										boxShadow: "none",
										"&:hover": { bgcolor: "#ff8a36", boxShadow: "none" },
										"&:focus-visible": { outline: "2px solid #ffffff", outlineOffset: 2 },
									}}
								>
									{primaryAction.label}
								</Button>
								<Button
									variant="outlined"
									data-secondary-cta="paste-front"
									aria-label="Dán ảnh"
									title="Dán ảnh từ bộ nhớ tạm"
									onClick={() => void readClipboardImageForFace("front")}
									startIcon={
										<svg
											width="14"
											height="14"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											strokeWidth="2"
											strokeLinecap="round"
											strokeLinejoin="round"
											aria-hidden="true"
										>
											<rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
											<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
										</svg>
									}
									sx={{
										minWidth: 0,
										minHeight: 36,
										height: 36,
										px: 0.75,
										borderRadius: 1.25,
										borderColor: "#4b4e5a",
										color: "#e8e9f0",
										fontSize: 12.5,
										fontWeight: 600,
										textTransform: "none",
										whiteSpace: "nowrap",
										"& .MuiButton-startIcon": { mr: 0.5 },
										"&:hover": { borderColor: "#f47a28", bgcolor: "rgba(244,122,40,0.08)" },
										"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
									}}
								>
									Dán
								</Button>
							</Box>
						) : (
							<>
								{primaryAction && (
									<Button
										ref={isMobile ? mobilePrimaryCtaRef : desktopPrimaryCtaRef}
										fullWidth
										variant="contained"
										data-primary-cta={primaryAction.id}
										onClick={() => handlePrimaryAction(primaryAction.id)}
										sx={{
											minHeight: 36,
											height: 36,
											borderRadius: 1.25,
											bgcolor: "#f47a28",
											color: "#101116",
											fontSize: 13,
											fontWeight: 750,
											textTransform: "none",
											boxShadow: "none",
											"&:hover": { bgcolor: "#ff8a36", boxShadow: "none" },
											"&:focus-visible": { outline: "2px solid #ffffff", outlineOffset: 2 },
										}}
									>
										{primaryAction.label}
									</Button>
								)}
								{showPasteSecondary && (
									<Button
										fullWidth
										variant="outlined"
										data-secondary-cta="paste-front"
										onClick={() => void readClipboardImageForFace("front")}
										sx={{
											minHeight: 32,
											height: 32,
											borderRadius: 1.25,
											borderColor: "#4b4e5a",
											color: "#e8e9f0",
											fontSize: 12.5,
											fontWeight: 600,
											textTransform: "none",
											"&:hover": { borderColor: "#f47a28", bgcolor: "rgba(244,122,40,0.08)" },
											"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
										}}
									>
										Dán ảnh
									</Button>
								)}
							</>
						)}
						{secondaryAction && (
							<Button
								fullWidth
								variant="outlined"
								data-secondary-cta={secondaryAction.id}
								onClick={() => handleSecondaryAction(secondaryAction.id)}
								sx={{
									minHeight: 32,
									height: 32,
									borderRadius: 1.25,
									borderColor: "#4b4e5a",
									color: "#e8e9f0",
									fontSize: 12.5,
									fontWeight: 600,
									textTransform: "none",
									"&:hover": { borderColor: "#f47a28", bgcolor: "rgba(244,122,40,0.08)" },
									"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
								}}
							>
								{secondaryAction.label}
							</Button>
						)}
					</>
				)}
			</Stack>
		);
	};

	if (isLoadingDesign) {
		return (
			<Box
				sx={{
					height: "100dvh",
					minHeight: "100dvh",
					display: "flex",
					flexDirection: "column",
					bgcolor: "#101116",
					color: "#f5f6fa",
				}}
			>
				<BuilderTopBar
					hasTwo={false}
					activeId="A"
					canCreateVariant={false}
					backdrop={stageBackdrop}
					onBackdropChange={setStageBackdrop}
					inspectionEnabled={false}
					pilotModeEnabled={false}
					moreButtonRef={moreButtonRef}
					onCreateB={handleCreateVariantB}
					onSelectVariant={handleSwitchVariant}
					onOpenCompare={handleOpenCompare}
					onDeleteActiveVariant={handleDeleteActiveVariant}
					onToggleInspection={handleToggleInspection}
					onResetDesign={() => dispatchAction({ type: "reset" })}
				/>
				<Container
					maxWidth="sm"
					sx={{
						flex: 1,
						display: "flex",
						flexDirection: "column",
						justifyContent: "center",
						alignItems: "center",
						py: 6,
					}}
				>
					{loadError ? (
						<Paper
							sx={{
								width: "100%",
								p: 2.5,
								bgcolor: "#191a20",
								color: "#f5f6fa",
								border: "1px solid #353744",
								borderRadius: 2,
							}}
						>
							<Stack spacing={1.5}>
								<Alert severity="error" variant="filled">
									{loadError}
								</Alert>
								<Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
									<Button
										fullWidth
										variant="contained"
										onClick={() => handlePrimaryAction("retry-load")}
										sx={{
											minHeight: 44,
											bgcolor: "#f47a28",
											color: "#101116",
											fontWeight: 750,
											textTransform: "none",
											"&:hover": { bgcolor: "#ff8a36" },
										}}
									>
										Thử lại
									</Button>
									<Button
										fullWidth
										variant="outlined"
										onClick={() => handleSecondaryAction("fresh-start")}
										sx={{
											minHeight: 44,
											borderColor: "#4b4e5a",
											color: "#e8e9f0",
											fontWeight: 600,
											textTransform: "none",
										}}
									>
										Bắt đầu thiết kế mới
									</Button>
								</Stack>
							</Stack>
						</Paper>
					) : (
						<Stack direction="row" spacing={1.25} alignItems="center" role="status">
							<CircularProgress size={22} sx={{ color: "#f47a28" }} />
							<Typography variant="body1" fontWeight={600}>
								Đang tải thiết kế…
							</Typography>
						</Stack>
					)}
				</Container>
			</Box>
		);
	}

	return (
		<Box
			data-keychain-builder-root="true"
			sx={{
				height: "100dvh",
				minHeight: "100dvh",
				display: "flex",
				flexDirection: "column",
				bgcolor: "#101116",
				color: "#fff",
				overflow: "hidden",
				"& input": { fontSize: 16 },
				"@media (prefers-reduced-motion: reduce)": {
					"& *, & *::before, & *::after": {
						animationDuration: "0.01ms !important",
						animationIterationCount: "1 !important",
						transitionDuration: "0.01ms !important",
						scrollBehavior: "auto !important",
					},
				},
			}}
		>
			<input
				ref={hiddenFrontInputRef}
				hidden
				multiple
				type="file"
				aria-hidden="true"
				tabIndex={-1}
				accept="image/png,image/jpeg,image/webp"
				onChange={(event) => {
					const extracted = extractSingleImageFile({ files: event.target.files });
					event.target.value = "";
					if (extracted.status === "multiple") {
						notify(extracted.message, "warning");
						return;
					}
					if (extracted.status === "single") {
						onImage(extracted.file);
					}
				}}
			/>

			<BuilderTopBar
				hasTwo={twoVariantsActive}
				activeId={variantState.activeId}
				canCreateVariant={Boolean(config.front.url)}
				backdrop={stageBackdrop}
				onBackdropChange={setStageBackdrop}
				inspectionEnabled={inspectionEnabled}
				pilotModeEnabled={pilotModeEnabled}
				moreButtonRef={moreButtonRef}
				onCreateB={handleCreateVariantB}
				onSelectVariant={handleSwitchVariant}
				onOpenCompare={handleOpenCompare}
				onDeleteActiveVariant={handleDeleteActiveVariant}
				onToggleInspection={handleToggleInspection}
				onResetDesign={() => dispatchAction({ type: "reset" })}
			/>

			<Box
				sx={{
					flex: 1,
					minHeight: 0,
					display: { xs: "flex", md: "grid" },
					flexDirection: { xs: "column" },
					gridTemplateColumns: { md: "minmax(0, 1fr) minmax(300px, 350px)" },
					gridTemplateRows: {
						md: inspectionEnabled ? "minmax(0, 1fr) auto" : "minmax(0, 1fr)",
					},
					gap: { xs: 0, md: 0.75 },
					p: { xs: 0, md: 0.75 },
					overflow: "hidden",
				}}
			>
				<Paper
					aria-label="Bản xem trước móc khóa"
					onDragOver={(event) => {
						event.preventDefault();
						setStageDragOver(true);
					}}
					onDragLeave={() => setStageDragOver(false)}
					onDrop={(event) => {
						event.preventDefault();
						setStageDragOver(false);
						const extracted = extractSingleImageFile({
							files: event.dataTransfer?.files,
							items: event.dataTransfer?.items,
						});
						if (extracted.status === "multiple") {
							notify(extracted.message, "warning");
							return;
						}
						if (extracted.status === "single") {
							handleGlobalImageInput(extracted.file, false);
						}
					}}
					sx={{
						position: "relative",
						flex: { xs: "1 1 0", md: "unset" },
						minHeight: { xs: 240, md: 0 },
						height: { md: "100%" },
						minWidth: 0,
						display: "flex",
						flexDirection: "column",
						overflow: "hidden",
						bgcolor: "#15161c",
						color: "inherit",
						p: { xs: 0.4, md: 0.6 },
						border: { xs: 0, md: "1px solid" },
						borderColor: stageDragOver ? "#f47a28" : "#2c2d34",
						borderRadius: { xs: 0, md: 2 },
						backgroundImage: "radial-gradient(#30313a 0.7px, transparent 0.7px)",
						backgroundSize: "18px 18px",
					}}
				>
					{session.preview === "2d" ? (
						<Preview2D
							config={config}
							view={session.view}
							backdrop={stageBackdrop}
							onBackdropChange={setStageBackdrop}
							showBackdropControl={false}
							delegateRecoveryActions={true}
							isDemoSample={isDemoSample}
							webglFallbackReason={webglFallbackReason}
							onRetry3D={handleRetry3D}
							frameOverride={frameOverride}
							geometryStatus={effectiveDieCutStatus}
							geometryError={autoCropping ? undefined : dieCut.error}
							geometryErrorCode={autoCropping ? undefined : dieCut.errorCode}
							onRetryDieCut={handleRetryDieCut}
							onReplaceFrontImage={triggerFrontPicker}
							onOpenSmartCrop={handleOpenSmartCrop}
							onOpenSolidBg={handleOpenSolidBg}
							onNotify={notifyPreviewError}
							technicalOverlay={
								inspectionEnabled
									? {
											enabled: true,
											layers: inspectionLayers,
											whiteMask: technicalInspection.whiteMaskBundle,
									  }
									: undefined
							}
							on3D={() => {
								setWebglFallbackReason(null);
								dispatch({ type: "set-preview", preview: "3d" });
								trackKeychainAction("keychain_view_change", { mode: "3d" });
							}}
							dispatch={(action) => {
								dispatchAction(action);
								if (action.type === "set-view")
									trackKeychainAction("keychain_view_change", { mode: "2d" });
							}}
						/>
					) : (
						<StageBackdropContext.Provider value={stageBackdrop}>
							<LazyPreview3D
								key={preview3dRetryKey}
								config={config}
								view={session.view}
								backdrop={stageBackdrop}
								onBackdropChange={setStageBackdrop}
								showBackdropControl={false}
								delegateRecoveryActions={true}
								dispatch={dispatchAction}
								onNotify={notifyPreviewError}
								onWebglFallback={handleWebglFallback}
								frameOverride={frameOverride}
								geometryStatus={effectiveDieCutStatus}
								geometryError={autoCropping ? undefined : dieCut.error}
								geometryErrorCode={autoCropping ? undefined : dieCut.errorCode}
								onRetryDieCut={handleRetryDieCut}
								onReplaceFrontImage={triggerFrontPicker}
								onOpenSmartCrop={handleOpenSmartCrop}
								onOpenSolidBg={handleOpenSolidBg}
								onCameraPresetChange={handleCameraPreset3dChange}
								onBack={() => {
									dispatch({ type: "set-preview", preview: "2d" });
									trackKeychainAction("keychain_view_change", { mode: "2d" });
								}}
							/>
						</StageBackdropContext.Provider>
					)}
				</Paper>

				{/* Desktop: collapsible technical inspection draft docked below preview stage */}
				{inspectionEnabled && (
					<Paper
						data-tech-desktop-panel="true"
						sx={{
							display: { xs: "none", md: "block" },
							gridColumn: { md: "1 / 2" },
							gridRow: { md: "2" },
							maxHeight: "34vh",
							overflowY: "auto",
							minWidth: 0,
							bgcolor: "#191a20",
							color: "inherit",
							border: "1px solid #3a3d4a",
							borderRadius: 2,
							p: 1,
							boxShadow: "none",
						}}
					>
						<TechnicalInspectionPanel
							inspection={technicalInspection}
							layers={inspectionLayers}
							onToggleLayer={handleToggleInspectionLayer}
							activeVariantId={variantState.activeId}
							hasTwoVariants={twoVariantsActive}
							activePreview={session.preview}
							onSwitchTo2d={() => dispatch({ type: "set-preview", preview: "2d" })}
							onClose={handleDisableInspection}
							pilotModeEnabled={pilotModeEnabled}
							rolloutGate={rolloutGate}
							onOpenPilotExport={handleOpenPilotExport}
						/>
					</Paper>
				)}

				{/* Mobile: Collapsible Rounded 5-Tab Bottom Sheet (no separate fixed viewport footer) */}
				<Paper
					data-mobile-bottom-sheet="true"
					elevation={0}
					sx={{
						display: { xs: "flex", md: "none" },
						flexDirection: "column",
						flexShrink: 0,
						minWidth: 0,
						bgcolor: "#191a20",
						color: "#fff",
						borderTop: "1px solid #30323d",
						borderTopLeftRadius: 18,
						borderTopRightRadius: 18,
						overflow: "hidden",
					}}
				>
					<Button
						fullWidth
						data-mobile-sheet-toggle="true"
						aria-expanded={mobileSheetExpanded}
						aria-label={mobileSheetExpanded ? "Thu gọn bảng tùy chỉnh" : "Mở bảng tùy chỉnh"}
						onPointerDown={handleMobileSheetPointerDown}
						onPointerMove={handleMobileSheetPointerMove}
						onPointerUp={(event) => finishMobileSheetDrag(event, false)}
						onPointerCancel={(event) => finishMobileSheetDrag(event, true)}
						onClick={() => {
							if (suppressSheetClickRef.current) {
								suppressSheetClickRef.current = false;
								return;
							}
							setMobileSheetExpanded((current) => !current);
						}}
						sx={{
							minHeight: 28,
							height: 28,
							py: 0,
							borderRadius: 0,
							color: "#b7bac8",
							display: "flex",
							flexDirection: "row",
							alignItems: "center",
							justifyContent: "center",
							gap: 0.6,
							textTransform: "none",
							touchAction: "none",
							userSelect: "none",
							cursor: mobileSheetDragHeight !== null ? "grabbing" : "grab",
							"&:hover": { bgcolor: "rgba(255,255,255,0.04)" },
							"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: -2 },
						}}
					>
						<Box
							aria-hidden="true"
							sx={{
								width: 34,
								height: 4,
								borderRadius: 999,
								bgcolor: mobileSheetDragHeight !== null ? "#f47a28" : "#5e6273",
								transition: "background-color 150ms ease",
							}}
						/>
						<Typography variant="caption" sx={{ fontSize: 10.5, color: "#c2c5d2", lineHeight: 1 }}>
							{mobileSheetExpanded ? "Thu gọn" : "Tùy chỉnh"}
						</Typography>
					</Button>

					<Box
						role="tablist"
						aria-label="Nhóm tùy chỉnh móc khóa"
						sx={{
							display: "flex",
							flexDirection: "row",
							gap: 0.4,
							px: 0.85,
							pb: 0.5,
							overflowX: "auto",
							scrollbarWidth: "none",
							"&::-webkit-scrollbar": { display: "none" },
						}}
					>
						{BUILDER_TABS.map((tab) => {
							const selected = activeTab === tab.id;
							return (
								<Button
									key={tab.id}
									role="tab"
									aria-selected={selected}
									data-builder-tab={tab.id}
									onClick={() => selectTab(tab.id, true)}
									sx={{
										minWidth: 0,
										minHeight: 30,
										height: 30,
										px: 1,
										borderRadius: 1.25,
										flexShrink: 0,
										whiteSpace: "nowrap",
										border: "1px solid",
										borderColor: selected ? "#f47a28" : "#343642",
										bgcolor: selected ? "#f47a28" : "#22242d",
										color: selected ? "#101116" : "#e8e9f0",
										fontSize: 11.5,
										fontWeight: selected ? 750 : 600,
										textTransform: "none",
										"&:hover": { bgcolor: selected ? "#ff8a36" : "#2b2d38" },
										"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 1 },
									}}
								>
									{tab.label}
								</Button>
							);
						})}
					</Box>

					<Box
						role="tabpanel"
						aria-label={BUILDER_TABS.find((t) => t.id === activeTab)?.title}
						aria-hidden={!mobileSheetExpanded && mobileSheetDragHeight === null}
						data-mobile-sheet-body="true"
						sx={{
							maxHeight:
								mobileSheetDragHeight !== null
									? `${mobileSheetDragHeight}px`
									: mobileSheetExpanded
										? "32dvh"
										: "0px",
							opacity:
								mobileSheetDragHeight !== null
									? Math.min(1, mobileSheetDragHeight / 80)
									: mobileSheetExpanded
										? 1
										: 0,
							overflowY: mobileSheetExpanded && mobileSheetDragHeight === null ? "auto" : "hidden",
							px: 1.25,
							py: mobileSheetExpanded || mobileSheetDragHeight !== null ? 0.85 : 0,
							borderTop:
								mobileSheetExpanded || mobileSheetDragHeight !== null
									? "1px solid #262831"
									: "0px solid transparent",
							transition:
								mobileSheetDragHeight !== null
									? "none"
									: "max-height 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease, padding 180ms ease",
						}}
					>
						{(mobileSheetExpanded || mobileSheetDragHeight !== null) && renderTabContent(activeTab)}
					</Box>

					{renderPrimaryActionFooter("mobile")}
				</Paper>

				{/* Desktop: Contextual 5-Tab Right Panel with Sticky Footer outside scrolling controls */}
				<Paper
					data-desktop-right-panel="true"
					elevation={0}
					sx={{
						display: { xs: "none", md: "flex" },
						flexDirection: "column",
						gridColumn: { md: "2" },
						gridRow: { md: "1 / -1" },
						minWidth: 0,
						minHeight: 0,
						height: "100%",
						overflow: "hidden",
						bgcolor: "#191a20",
						color: "#fff",
						border: "1px solid #2c2d34",
						borderRadius: 2,
					}}
				>
					<Box
						role="tablist"
						aria-label="Nhóm tùy chỉnh móc khóa"
						sx={{
							display: "flex",
							flexWrap: "wrap",
							gap: 0.4,
							p: 0.75,
							borderBottom: "1px solid #282a34",
							flexShrink: 0,
						}}
					>
						{BUILDER_TABS.map((tab) => {
							const selected = activeTab === tab.id;
							return (
								<Button
									key={tab.id}
									role="tab"
									aria-selected={selected}
									data-builder-tab={tab.id}
									onClick={() => setActiveTab(tab.id)}
									sx={{
										flex: "1 1 auto",
										minWidth: 52,
										minHeight: 30,
										height: 30,
										px: 0.75,
										borderRadius: 1.25,
										whiteSpace: "nowrap",
										border: "1px solid",
										borderColor: selected ? "#f47a28" : "#343642",
										bgcolor: selected ? "#f47a28" : "#22242d",
										color: selected ? "#101116" : "#e8e9f0",
										fontSize: 12,
										fontWeight: selected ? 750 : 600,
										textTransform: "none",
										"&:hover": { bgcolor: selected ? "#ff8a36" : "#2b2d38" },
										"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 1 },
									}}
								>
									{tab.label}
								</Button>
							);
						})}
					</Box>

					<Box
						role="tabpanel"
						aria-label={BUILDER_TABS.find((t) => t.id === activeTab)?.title}
						data-desktop-panel-scroll="true"
						sx={{
							flex: 1,
							minHeight: 0,
							overflowY: "auto",
							overflowX: "hidden",
							p: 1.5,
						}}
					>
						{renderTabContent(activeTab)}
					</Box>

					<Box data-desktop-sticky-footer="true" sx={{ flexShrink: 0 }}>
						{renderPrimaryActionFooter("desktop")}
					</Box>
				</Paper>
			</Box>

			{/* Mobile Technical Inspection Draft Bottom Sheet (<= 48vh, focus restore) */}
			<Drawer
				anchor="bottom"
				open={inspectionSheetOpen}
				onClose={() => handleCloseInspectionSheet(true)}
				ModalProps={{ disableRestoreFocus: true }}
				SlideProps={{
					onExited: () => {
						if (restoreInspectionFocusRef.current) {
							restoreInspectionFocusRef.current = false;
							moreButtonRef.current?.focus();
						}
					},
				}}
				slotProps={{
					backdrop: {
						sx: { bgcolor: "rgba(0, 0, 0, 0.28)" },
					},
				}}
				sx={{ display: { xs: "block", md: "none" } }}
				PaperProps={{
					"data-tech-mobile-sheet": "true",
					sx: {
						maxHeight: "48vh",
						bgcolor: "#191a20",
						color: "#fff",
						borderTop: "1px solid #3a3d4a",
						borderTopLeftRadius: 16,
						borderTopRightRadius: 16,
						outline: "none",
						display: "flex",
						flexDirection: "column",
						"& button": { minHeight: 44, textTransform: "none" },
					},
				}}
			>
				<Stack
					direction="row"
					alignItems="center"
					justifyContent="space-between"
					spacing={0.5}
					sx={{
						px: 1.5,
						py: 0.5,
						borderBottom: "1px solid #2c2d34",
						position: "sticky",
						top: 0,
						bgcolor: "#191a20",
						zIndex: 1,
					}}
				>
					<Typography variant="body2" fontWeight={700} sx={{ color: "#ffd58a" }}>
						Kỹ thuật (nháp)
					</Typography>
					<Stack direction="row" spacing={0.5} alignItems="center">
						<Button
							onClick={handleDisableInspection}
							aria-label="Tắt kiểm tra kỹ thuật nháp"
							sx={{ minHeight: 44, minWidth: 44, color: "#ff9f96", fontWeight: 600, textTransform: "none" }}
						>
							Tắt
						</Button>
						<Button
							onClick={() => handleCloseInspectionSheet(true)}
							sx={{ minHeight: 44, minWidth: 44, color: "#ffbe8c", fontWeight: 600, textTransform: "none" }}
						>
							Đóng
						</Button>
					</Stack>
				</Stack>
				<Box
					sx={{
						overflowY: "auto",
						px: 1.25,
						pt: 1,
						pb: "calc(16px + env(safe-area-inset-bottom))",
					}}
				>
					<TechnicalInspectionPanel
						compact
						inspection={technicalInspection}
						layers={inspectionLayers}
						onToggleLayer={handleToggleInspectionLayer}
						activeVariantId={variantState.activeId}
						hasTwoVariants={twoVariantsActive}
						activePreview={session.preview}
						onSwitchTo2d={() => dispatch({ type: "set-preview", preview: "2d" })}
						pilotModeEnabled={pilotModeEnabled}
						rolloutGate={rolloutGate}
						onOpenPilotExport={handleOpenPilotExport}
					/>
				</Box>
			</Drawer>

			<SmartCropEditor
				open={smartCropOpen}
				sourceUrl={smartCropSourceUrl}
				config={config}
				onClose={handleCloseSmartCrop}
				onConfirm={handleConfirmSmartCrop}
				onUseFrame={handleUseFrameFromSmartCrop}
				onReplaceImage={handleReplaceFrontFromSmartCrop}
			/>
			<SolidBgRemovalEditor
				open={solidBgOpen}
				sourceUrl={solidBgSourceUrl}
				mediaStore={mediaStore}
				config={config}
				onClose={handleCloseSolidBg}
				onConfirm={handleConfirmSolidBg}
				onKeepBackgroundInFrame={handleKeepBackgroundInFrame}
			/>
			<OpaqueAcrylicDialog
				acrylicId={pendingAcrylic}
				onCancel={() => setPendingAcrylic(null)}
				onConfirm={(acrylicId) => {
					dispatch({ type: "confirm-opaque", acrylicId });
					trackKeychainAction("keychain_acrylic_transition", {
						acrylic_id: acrylicId,
						print_sides: 1,
						result: "confirmed",
					});
					setPendingAcrylic(null);
				}}
			/>
			<ExportChoiceSheet
				open={exportChooserOpen}
				activeVariantLabel={activeVariantLabel}
				onClose={() => setExportChooserOpen(false)}
				onExited={handleExportChooserExited}
				onChooseShowcasePng={handleChooseShowcaseFromSheet}
				onChooseCustomerProof={handleChooseProofFromSheet}
			/>
			<ExportDialog
				open={exportOpen}
				busy={exportStatus === "pending" || uploadOrProcessingBusy}
				activeView={session.view}
				activeVariantLabel={activeVariantLabel}
				exportedFace={lastExportedFace}
				resizeDisclosure={
					doesConfigRequireExportResize(config, mediaStore)
						? "Ảnh độ phân giải lớn (>2048 px) sẽ được thu gọn về tối đa 2048 px khi lưu liên kết (giữ nguyên nền trong suốt); bản xem trước trên máy vẫn giữ độ phân giải gốc."
						: null
				}
				error={exportBlocker ? exportBlocker.message : exportError}
				link={exportLink}
				onClose={() => setExportOpen(false)}
				onExited={focusVisiblePrimaryOrFallback}
				onExport={(scope, scale, faceMode) => void onExport(scope, scale, faceMode)}
				canExport={exportReady}
				renderPreview={renderExportPreview}
			/>
			<Dialog
				open={Boolean(pendingReplaceConfirm)}
				onClose={handleCancelPendingReplace}
				maxWidth="xs"
				fullWidth
				PaperProps={{
					sx: {
						bgcolor: "#191a20",
						color: "#fff",
						border: "1px solid #34353d",
						borderRadius: 2,
						"& button": { textTransform: "none", minHeight: 44 },
					},
				}}
			>
				<DialogTitle sx={{ fontWeight: 700, fontSize: 16 }}>
					{pendingReplaceConfirm?.target.confirmTitle || "Thay ảnh mặt trước?"}
				</DialogTitle>
				<DialogContent>
					<Typography variant="body2" sx={{ color: "#d5d7e0", lineHeight: 1.5 }}>
						{pendingReplaceConfirm?.target.confirmDescription ||
							"Xác nhận để thay ảnh hiện tại bằng ảnh vừa chọn."}
					</Typography>
				</DialogContent>
				<DialogActions
					sx={{
						px: 2.5,
						pb: 2,
						flexDirection: { xs: "column-reverse", sm: "row" },
						gap: 1,
					}}
				>
					<Button
						onClick={handleCancelPendingReplace}
						sx={{ width: { xs: "100%", sm: "auto" }, color: "#c5c6ce" }}
					>
						Hủy
					</Button>
					<Button
						variant="contained"
						onClick={handleConfirmPendingReplace}
						sx={{
							width: { xs: "100%", sm: "auto" },
							bgcolor: "#f47a28",
							color: "#111217",
							fontWeight: 700,
							"&:hover": { bgcolor: "#ff8a36" },
						}}
					>
						Thay ảnh {pendingReplaceConfirm?.target.targetLabel.toLowerCase() || "mặt trước"}
					</Button>
				</DialogActions>
			</Dialog>
			<CustomerProofDialog
				open={proofOpen}
				designRevision={session.revisions.config}
				activeVariantId={variantState.activeId}
				activeVariantLabel={activeVariantLabel}
				blockerMessage={exportBlocker ? exportBlocker.message : null}
				onClose={() => setProofOpen(false)}
				onExited={focusVisiblePrimaryOrFallback}
				renderProof={renderCustomerProof}
				onDownloadComplete={handleProofDownloadComplete}
			/>
			{pilotModeEnabled && pilotDialogMounted && (
				<LazyInternalPilotExportDialog
					open={pilotDialogOpen}
					designRevision={session.revisions.config}
					geometryRevision={session.revisions.geometry}
					activeVariantId={variantState.activeId}
					hasTwoVariants={twoVariantsActive}
					onClose={handleClosePilotExport}
					rolloutGate={rolloutGate}
					whiteMaskFrontMode={
						session.config.acrylicId === "clear" && session.config.backMode === "white"
							? "solid-fill-backing-draft"
							: "artwork-alpha"
					}
					evaluateEligibility={evaluatePilotEligibility}
					buildPackage={buildPilotPackageAction}
				/>
			)}
			{compareSnapshot.slots.B && (
				<VariantCompareDialog
					open={compareOpen}
					activeId={compareSnapshot.activeId}
					variantA={compareSnapshot.slots.A}
					variantB={compareSnapshot.slots.B}
					activeView={session.view}
					renderPreview={renderVariantComparePreview}
					onSelect={handleSwitchVariant}
					onClose={handleCloseCompare}
					onExited={() => {
						if (restoreCompareFocusRef.current) {
							restoreCompareFocusRef.current = false;
							moreButtonRef.current?.focus();
						}
					}}
				/>
			)}
			<Snackbar
				open={Boolean(toast)}
				autoHideDuration={2600}
				onClose={(_, reason) => {
					if (reason === "clickaway") return;
					setToast(null);
				}}
				anchorOrigin={{ vertical: "top", horizontal: "right" }}
				TransitionComponent={Fade}
				transitionDuration={{ enter: 180, exit: 260 }}
				sx={{
					top: { xs: "46px !important", md: "50px !important" },
					right: { xs: "8px !important", md: "14px !important" },
					left: "auto !important",
					maxWidth: { xs: "calc(100vw - 16px)", sm: 320 },
					pointerEvents: "none",
				}}
			>
				<Alert
					onClose={() => setToast(null)}
					severity={toast?.severity || "info"}
					variant="filled"
					sx={{
						pointerEvents: "auto",
						py: 0.35,
						px: 1.1,
						alignItems: "center",
						borderRadius: 1.5,
						fontSize: 12,
						lineHeight: 1.35,
						boxShadow: "0 6px 20px rgba(0, 0, 0, 0.35)",
						"& .MuiAlert-icon": { py: 0, mr: 0.75, fontSize: 16 },
						"& .MuiAlert-message": { py: 0.15 },
						"& .MuiAlert-action": { py: 0, pl: 0.5, mr: -0.5 },
						"& .MuiAlert-action > button": {
							width: 24,
							height: 24,
							minWidth: 24,
							minHeight: 24,
							p: 0,
							"& svg": { fontSize: 15 },
						},
					}}
				>
					{toast?.message}
				</Alert>
			</Snackbar>
		</Box>
	);
}
