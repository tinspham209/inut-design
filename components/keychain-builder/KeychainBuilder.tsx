import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
	Alert,
	Box,
	Button,
	Container,
	Drawer,
	Paper,
	Snackbar,
	Stack,
	Typography,
} from "@mui/material";
import { useRouter } from "next/router";
import { FRAMES } from "@/data/keychain/catalog";
import { Preview2D } from "@/components/keychain-builder/preview/Preview2D";
import { Preview3DLoading, StageBackdropContext } from "@/components/keychain-builder/preview/Preview3DLoading";
import type { StageBackdropId } from "@/components/keychain-builder/preview/stageView";
import { useKeychainState } from "@/components/keychain-builder/hooks/useKeychainState";
import { BackControls } from "@/components/keychain-builder/controls/BackControls";
import { OpaqueAcrylicDialog } from "@/components/keychain-builder/controls/OpaqueAcrylicDialog";
import { AppearanceControls } from "@/components/keychain-builder/controls/AppearanceControls";
import { ImageUpload } from "@/components/keychain-builder/controls/ImageUpload";
import { ExportDialog } from "@/components/keychain-builder/ExportDialog";
import { useExportDesign } from "@/components/keychain-builder/hooks/useExportDesign";
import { dieCutFrameSvg, loadFrameSvg } from "@/components/keychain-builder/geometry/frameSvg";
import { loadSanityImage } from "@/components/keychain-builder/image/loadSanityImage";
import {
	renderShowcasePng,
	type PngScale,
	type PngScope,
} from "@/components/keychain-builder/render/renderPng";
import { useLoadDesign } from "@/components/keychain-builder/hooks/useLoadDesign";
import { trackKeychainAction } from "@/utils/keychainAnalytics";
import { ShapeControls } from "@/components/keychain-builder/controls/ShapeControls";
import { RemoveBackground } from "@/components/keychain-builder/controls/RemoveBackground";
import { useDieCutGeometry } from "@/components/keychain-builder/hooks/useDieCutGeometry";
import {
	useBackgroundRemoval,
	type BackgroundRemovalFace,
} from "@/components/keychain-builder/hooks/useBackgroundRemoval";
import { getFaceImageUrl } from "@/components/keychain-builder/image/imageFace";
import {
	createLocalMediaStore,
	readKeychainSourceBlob,
	resolveConfigForExport,
	validateAndRegisterLocalImage,
	type LocalMediaStore,
} from "@/components/keychain-builder/image/deferredUpload";
import {
	DEMO_SAMPLE_ALPHA_KIND,
	DEMO_SAMPLE_URL,
	extractSingleImageFile,
	getExportBlocker,
	getImageAlphaGuidance,
	isEditableTarget,
	resolvePasteTargetFace,
	type ImageAlphaKind,
} from "@/components/keychain-builder/image/inputSelection";
import { removeSolidBackground } from "@/components/keychain-builder/image/removeSolidBackground";
import type { KeychainAction } from "@/components/keychain-builder/types";
import dynamic from "next/dynamic";

const LazyPreview3D = dynamic(
	() =>
		import("@/components/keychain-builder/preview/Preview3D").then((module) => module.Preview3D),
	{ ssr: false, loading: () => <Preview3DLoading /> }
);
const defaultImageTransform = { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false };

type MobileSheetGroup = "front" | "shape" | "back" | "material";

const MOBILE_SHEET_GROUPS: Array<{ id: MobileSheetGroup; shortLabel: string; title: string }> = [
	{ id: "front", shortLabel: "Ảnh", title: "Ảnh mặt trước" },
	{ id: "shape", shortLabel: "Dáng & móc", title: "Hình dáng & móc" },
	{ id: "back", shortLabel: "Mặt sau", title: "Mặt sau" },
	{ id: "material", shortLabel: "Chất liệu", title: "Chất liệu" },
];

export function KeychainBuilder() {
	type ToastState = { message: string; severity: "error" | "info" | "success" | "warning" };
	const [toast, setToast] = useState<ToastState | null>(null);
	const notify = useCallback(
		(message: string, severity: ToastState["severity"] = "info") => setToast({ message, severity }),
		[]
	);
	const notifyPreviewError = useCallback((message: string) => notify(message, "error"), [notify]);
	const [config, dispatch, session] = useKeychainState();
	const configRef = useRef(config);
	configRef.current = config;
	const mediaStoreRef = useRef<LocalMediaStore | null>(null);
	if (!mediaStoreRef.current) mediaStoreRef.current = createLocalMediaStore();
	const mediaStore = mediaStoreRef.current;
	const faceSelectionRevisions = useRef<{ front: number; backCustom: number }>({
		front: 0,
		backCustom: 0,
	});
	const hiddenFrontInputRef = useRef<HTMLInputElement | null>(null);
	const launcherRefs = useRef<Partial<Record<MobileSheetGroup, HTMLButtonElement | null>>>({});
	const lastLauncherRef = useRef<MobileSheetGroup | null>(null);
	const restoreFocusOnExitRef = useRef(false);
	const [activeSheet, setActiveSheet] = useState<MobileSheetGroup | null>(null);
	const [stageBackdrop, setStageBackdrop] = useState<StageBackdropId>("dark");
	const [stageDragOver, setStageDragOver] = useState(false);
	const [isDemoSample, setIsDemoSample] = useState(false);
	const [frontAlphaKind, setFrontAlphaKind] = useState<ImageAlphaKind | undefined>(undefined);
	const [dieCutSource, setDieCutSource] = useState<{
		status: "ready" | "processing" | "error";
		sourceUrl?: string;
		error?: string;
	}>({ status: "ready" });
	const dieCutSourceIsCurrent = dieCutSource.sourceUrl === config.front.url;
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
		dieCutSourceError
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
	const uploadOrProcessingBusy =
		[frontRemovalStatus, backRemovalStatus].some((status) => status === "processing") ||
		dieCutSourceStatus === "processing";
	const exportBlocker = getExportBlocker({
		loading: isLoadingDesign,
		isDemoSample,
		config,
		hasLocalBlob: (url) => mediaStore.has(url),
		uploadOrProcessingBusy,
		dieCutReady,
		dieCutStatus: dieCut.status,
		dieCutSourceStatus,
		dieCutError: dieCutSourceError || dieCut.error,
	});
	const exportReady = !exportBlocker;
	const [exportOpen, setExportOpen] = useState(false);
	const [lastExportedFace, setLastExportedFace] = useState<"front" | "back" | null>(null);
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
				faceSelectionRevisions.current.front += 1;
				faceSelectionRevisions.current.backCustom += 1;
				cancelBackgroundRemoval("front");
				cancelBackgroundRemoval("backCustom");
				mediaStore.clear();
				setIsDemoSample(false);
				setFrontAlphaKind(undefined);
			}
			dispatch(action);
		},
		[cancelBackgroundRemoval, dispatch, mediaStore]
	);
	const imageUrl = getFaceImageUrl(config.front) || null;
	const frontGuidanceText = isDemoSample
		? "Đang xem ảnh mẫu cục bộ. Tải ảnh của bạn để lưu liên kết và xuất PNG."
		: imageUrl
			? getImageAlphaGuidance(frontAlphaKind)
			: null;
	const openSheet = useCallback((group: MobileSheetGroup) => {
		lastLauncherRef.current = group;
		restoreFocusOnExitRef.current = true;
		setActiveSheet(group);
	}, []);
	const closeSheet = useCallback((restoreFocus = true) => {
		restoreFocusOnExitRef.current = restoreFocus;
		setActiveSheet(null);
	}, []);
	useEffect(() => {
		if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
		const mq = window.matchMedia("(min-width: 900px)");
		const onChange = (event: MediaQueryListEvent) => {
			if (event.matches) {
				restoreFocusOnExitRef.current = false;
				setActiveSheet(null);
			}
		};
		mq.addEventListener?.("change", onChange);
		return () => mq.removeEventListener?.("change", onChange);
	}, []);
	const triggerFrontPicker = useCallback(() => {
		hiddenFrontInputRef.current?.click();
	}, []);
	const onTrySample = useCallback(() => {
		faceSelectionRevisions.current.front += 1;
		cancelBackgroundRemoval("front");
		const previous = configRef.current.front;
		setIsDemoSample(true);
		setFrontAlphaKind(DEMO_SAMPLE_ALPHA_KIND);
		dispatch({
			type: "set-face",
			face: "front",
			value: { url: DEMO_SAMPLE_URL, transform: defaultImageTransform },
		});
		if (previous?.url && previous.url !== DEMO_SAMPLE_URL) {
			mediaStore.revoke(previous.url);
		}
		if (previous?.processedUrl) {
			mediaStore.revoke(previous.processedUrl);
		}
		notify("Đã nạp ảnh mẫu cục bộ để xem trước.", "info");
	}, [cancelBackgroundRemoval, dispatch, mediaStore, notify]);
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
				faceSelectionRevisions.current.front += 1;
				faceSelectionRevisions.current.backCustom += 1;
				cancelBackgroundRemoval("front");
				cancelBackgroundRemoval("backCustom");
				mediaStore.clear();
				setIsDemoSample(false);
				setFrontAlphaKind(undefined);
				seedSnapshot(loadedId, loadedConfig);
			});
		}
	}, [cancelBackgroundRemoval, designId, dispatch, load, mediaStore, router.isReady, seedSnapshot]);
	useEffect(() => {
		if (config.shape.type !== "die-cut") {
			setDieCutSource({ status: "ready" });
			return;
		}
		const sourceUrl = config.front.url;
		if (!sourceUrl) {
			setDieCutSource({ status: "ready" });
			return;
		}
		if (isDemoSample || sourceUrl === DEMO_SAMPLE_URL) {
			setDieCutSource({ status: "ready", sourceUrl });
			return;
		}
		const currentFront = configRef.current.front;
		if (currentFront.useProcessed && currentFront.processedUrl) {
			setDieCutSource({ status: "ready", sourceUrl });
			return;
		}
		let active = true;
		setDieCutSource({ status: "processing", sourceUrl });
		void (async () => {
			try {
				const source = await readKeychainSourceBlob(sourceUrl, mediaStore);
				const processed = await removeSolidBackground(source);
				if (
					!active ||
					configRef.current.shape.type !== "die-cut" ||
					configRef.current.front.url !== sourceUrl
				)
					return;
				if (!processed) {
					setDieCutSource({ status: "ready", sourceUrl });
					return;
				}
				const localUrl = mediaStore.register(
					processed,
					"keychain-front-background-removed.webp"
				);
				const previousProcessedUrl = configRef.current.front.processedUrl;
				dispatch({
					type: "set-face",
					face: "front",
					value: {
						...configRef.current.front,
						processedImage: undefined,
						processedUrl: localUrl,
						useProcessed: true,
					},
				});
				if (previousProcessedUrl && previousProcessedUrl !== localUrl) {
					mediaStore.revoke(previousProcessedUrl);
				}
				setDieCutSource({ status: "ready", sourceUrl });
			} catch (reason) {
				if (!active || configRef.current.front.url !== sourceUrl) return;
				const message = reason instanceof Error ? reason.message : "Không thể tách nền ảnh.";
				setDieCutSource({ status: "error", sourceUrl, error: message });
				notify(message, "error");
			}
		})();
		return () => {
			active = false;
		};
	}, [config.shape.type, config.front.url, dispatch, isDemoSample, mediaStore, notify]);
	useEffect(() => {
		if (exportError) notify(exportError, "error");
	}, [exportError, notify]);
	useEffect(() => {
		if (
			dieCut.status === "error" &&
			dieCut.revision === session.revisions.geometry &&
			dieCutSourceStatus !== "processing" &&
			dieCutSourceStatus !== "error"
		)
			notify(
				dieCut.error || "Không tạo được đường cắt. Chọn ảnh khác hoặc dùng khung cố định.",
				"warning"
			);
	}, [
		dieCut.error,
		dieCut.revision,
		dieCut.status,
		dieCutSourceStatus,
		notify,
		session.revisions.geometry,
	]);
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
			faceSelectionRevisions.current.front += 1;
			faceSelectionRevisions.current.backCustom += 1;
			cancelBackgroundRemoval("front");
			cancelBackgroundRemoval("backCustom");
			mediaStore.clear();
		},
		[cancelBackgroundRemoval, mediaStore]
	);
	const selectLocalFaceImage = useCallback(
		async (face: "front" | "backCustom", file?: File, notice?: string) => {
			if (!file) return;
			const revision = ++faceSelectionRevisions.current[face];
			cancelBackgroundRemoval(face);
			const analyticsName = face === "front" ? "keychain_image_upload" : "keychain_custom_back";
			try {
				const { url, alphaKind } = await validateAndRegisterLocalImage(file, mediaStore);
				if (faceSelectionRevisions.current[face] !== revision) {
					mediaStore.revoke(url);
					return;
				}
				const previousFace =
					face === "front" ? configRef.current.front : configRef.current.backCustom;
				if (face === "front") {
					setIsDemoSample(false);
					setFrontAlphaKind(alphaKind);
				}
				dispatch({
					type: "set-face",
					face,
					value: { url, transform: defaultImageTransform },
				});
				if (previousFace?.url && previousFace.url !== url && previousFace.url !== DEMO_SAMPLE_URL) {
					mediaStore.revoke(previousFace.url);
				}
				if (previousFace?.processedUrl && previousFace.processedUrl !== url) {
					mediaStore.revoke(previousFace.processedUrl);
				}
				trackKeychainAction(analyticsName, { result: "success" });
				if (notice) notify(notice, "info");
			} catch (reason) {
				if (faceSelectionRevisions.current[face] !== revision) return;
				const message =
					reason instanceof Error
						? reason.message
						: "Chọn ảnh PNG, JPEG hoặc WebP tối đa 10 MB.";
				notify(message, "error");
				trackKeychainAction(analyticsName, { result: "error" });
			}
		},
		[cancelBackgroundRemoval, dispatch, mediaStore, notify]
	);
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
			const target = resolvePasteTargetFace({
				view: session.view,
				backMode: configRef.current.backMode,
				isEditable: isEditableTarget(event.target),
				modalOpen: exportOpen || Boolean(pendingAcrylic),
			});
			if (!target) return;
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
			void selectLocalFaceImage(target.face, extracted.file, target.notice);
		};
		window.addEventListener("paste", onPaste);
		return () => window.removeEventListener("paste", onPaste);
	}, [exportOpen, notify, pendingAcrylic, selectLocalFaceImage, session.view]);
	const removeBackImage = () => {
		faceSelectionRevisions.current.backCustom += 1;
		cancelBackgroundRemoval("backCustom");
		const previous = configRef.current.backCustom;
		dispatch({ type: "set-face", face: "backCustom", value: { transform: defaultImageTransform } });
		mediaStore.revoke(previous?.url);
		mediaStore.revoke(previous?.processedUrl);
	};
	const removeFrontImage = () => {
		faceSelectionRevisions.current.front += 1;
		cancelBackgroundRemoval("front");
		const previous = configRef.current.front;
		setIsDemoSample(false);
		setFrontAlphaKind(undefined);
		dispatch({
			type: "set-face",
			face: "front",
			value: { transform: configRef.current.front.transform },
		});
		if (previous?.url && previous.url !== DEMO_SAMPLE_URL) {
			mediaStore.revoke(previous.url);
		}
		mediaStore.revoke(previous?.processedUrl);
	};
	const removeFaceBackground = async (face: BackgroundRemovalFace) => {
		const value = face === "front" ? config.front : config.backCustom;
		const processed = await removeBackground(face, value?.url);
		if (processed && value) {
			const latest = face === "front" ? configRef.current.front : configRef.current.backCustom;
			if (!latest || latest.url !== value.url) {
				mediaStore.revoke(processed.url);
				return;
			}
			const previousProcessedUrl = latest.processedUrl;
			dispatch({
				type: "set-face",
				face,
				value: {
					...latest,
					processedImage: undefined,
					processedUrl: processed.url,
					useProcessed: true,
				},
			});
			if (previousProcessedUrl && previousProcessedUrl !== processed.url) {
				mediaStore.revoke(previousProcessedUrl);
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
		const url = getFaceImageUrl(
			session.view === "back" && config.backMode === "custom" ? config.backCustom : config.front
		);
		const image = url ? await loadSanityImage(url) : undefined;
		return { frame, image };
	}, [config, exportBlocker?.message, exportReady, frameOverride, session.view]);
	const renderExportPreview = useCallback(
		async (scope: PngScope) => {
			const { frame, image } = await getExportInputs();
			return renderShowcasePng(frame, config, image, 1, scope, session.view);
		},
		[config, getExportInputs, session.view]
	);
	const handleExportButtonClick = useCallback(() => {
		if (!exportBlocker) {
			setExportOpen(true);
			return;
		}
		notify(exportBlocker.message, exportBlocker.action === "wait" ? "info" : "warning");
		const isMobileViewport =
			typeof window !== "undefined" &&
			typeof window.matchMedia === "function" &&
			window.matchMedia("(max-width: 899.95px)").matches;
		if (exportBlocker.action === "pick-front") {
			triggerFrontPicker();
			return;
		}
		if (exportBlocker.action === "open-back") {
			if (isMobileViewport) {
				openSheet("back");
			} else if (typeof document !== "undefined") {
				document
					.getElementById("keychain-panel-back")
					?.scrollIntoView({ behavior: "smooth", block: "nearest" });
			}
			return;
		}
		if (exportBlocker.action === "open-shape") {
			if (isMobileViewport) {
				openSheet("shape");
			} else if (typeof document !== "undefined") {
				document
					.getElementById("keychain-panel-shape")
					?.scrollIntoView({ behavior: "smooth", block: "nearest" });
			}
		}
	}, [exportBlocker, notify, openSheet, triggerFrontPicker]);
	const onExport = async (scope: PngScope, scale: PngScale) => {
		if (!exportReady || isDemoSample) {
			notify(exportBlocker?.message || "Chưa sẵn sàng để xuất PNG.", "warning");
			return;
		}
		try {
			const outcome = await exportDesign(
				config,
				async () => {
					const { frame, image } = await getExportInputs();
					return renderShowcasePng(frame, config, image, scale, scope, session.view);
				},
				(draft) => resolveConfigForExport(draft, mediaStore)
			);
			if (outcome.status === "completed") {
				setLastExportedFace(session.view);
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
				onSelect={onImage}
				onMultipleFiles={handleMultipleFiles}
				onRemove={removeFrontImage}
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
	const renderShapeContent = () => (
		<>
			<ShapeControls
				config={config}
				onChange={(action) => {
					dispatch(action);
					if (action.type === "select-die-cut")
						notify("Đang tạo đường cắt theo ảnh…", "info");
				}}
			/>
			<AppearanceControls
				section="shape"
				config={config}
				onRing={onRing}
				onFrame={onFrame}
				onSize={(sizeCm) => dispatch({ type: "set-size", sizeCm })}
				onAcrylic={onAcrylic}
				onOpaque={setPendingAcrylic}
				onMaterial={(material) => dispatch({ type: "set-material", material })}
			/>
		</>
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
			onSize={(sizeCm) => dispatch({ type: "set-size", sizeCm })}
			onAcrylic={onAcrylic}
			onOpaque={setPendingAcrylic}
			onMaterial={(material) => dispatch({ type: "set-material", material })}
		/>
	);
	const activeSheetMeta = activeSheet
		? MOBILE_SHEET_GROUPS.find((item) => item.id === activeSheet)
		: null;
	if (isLoadingDesign) {
		return (
			<Container maxWidth="md" sx={{ py: 6, minHeight: "50vh" }}>
				{loadError ? (
					<Alert
						severity="error"
						action={
							<Button onClick={() => void router.replace("/builder/keychain")}>
								Bắt đầu thiết kế mới
							</Button>
						}
					>
						{loadError}
					</Alert>
				) : (
					<Typography role="status">Đang tải snapshot thiết kế…</Typography>
				)}
			</Container>
		);
	}
	return (
		<Box
			sx={{
				height: { md: "calc(100dvh - 72px)" },
				minHeight: "calc(100vh - 72px)",
				bgcolor: "#101116",
				color: "#fff",
				py: { xs: 0.75, md: 0.75 },
				pb: {
					xs: "calc(16px + env(safe-area-inset-bottom))",
					md: "calc(8px + env(safe-area-inset-bottom))",
				},
				overflow: { md: "hidden" },
				overflowX: "hidden",
				"& button": { minHeight: { xs: 44, md: 34 }, textTransform: "none", fontSize: { md: 12 } },
				"& input": { fontSize: 16 },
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
			<Container maxWidth="xl" sx={{ height: { md: "100%" }, px: { md: 1.5 } }}>
				<Stack spacing={{ xs: 0.75, md: 0 }} sx={{ height: { md: "100%" }, minHeight: 0 }}>
					<Box
						sx={{
							display: "grid",
							gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1.35fr) minmax(440px, 1fr)" },
							gap: { xs: 0.75, md: 1 },
							alignItems: "stretch",
							minHeight: 0,
							height: { md: "100%" },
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
									const targetFace =
										session.view === "back" && config.backMode === "custom"
											? "backCustom"
											: "front";
									void selectLocalFaceImage(
										targetFace,
										extracted.file,
										targetFace === "front" && session.view === "back"
											? "Đã cập nhật ảnh mặt trước."
											: undefined
									);
								}
							}}
							sx={{
								position: { md: "relative" },
								top: 0,
								minHeight: { xs: "60vh", md: 0 },
								height: { xs: "60vh", md: "100%" },
								display: "flex",
								flexDirection: "column",
								overflow: "hidden",
								bgcolor: "#191a20",
								color: "inherit",
								p: { xs: 1, md: 1.5 },
								border: "1px solid",
								borderColor: stageDragOver ? "#f47a28" : "#2c2d34",
								borderRadius: 2.5,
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
									frameOverride={frameOverride}
									geometryStatus={dieCut.status}
									geometryError={dieCut.error}
									isDemoSample={isDemoSample}
									onPickFrontImage={triggerFrontPicker}
									onTrySample={onTrySample}
									onNotify={notifyPreviewError}
									on3D={() => {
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
										config={config}
										view={session.view}
										backdrop={stageBackdrop}
										onBackdropChange={setStageBackdrop}
										dispatch={dispatchAction}
										onNotify={notifyPreviewError}
										frameOverride={frameOverride}
										geometryStatus={dieCut.status}
										geometryError={dieCut.error}
										isDemoSample={isDemoSample}
										onPickFrontImage={triggerFrontPicker}
										onBack={() => {
											dispatch({ type: "set-preview", preview: "2d" });
											trackKeychainAction("keychain_view_change", { mode: "2d" });
										}}
									/>
								</StageBackdropContext.Provider>
							)}
						</Paper>

						{/* Mobile: compact 4-group Bottom Sheet launcher + natural-flow Export section */}
						<Stack
							spacing={1}
							sx={{ display: { xs: "flex", md: "none" }, minWidth: 0 }}
						>
							<Box
								role="group"
								aria-label="Nhóm tùy chỉnh móc khóa"
								sx={{
									display: "grid",
									gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
									gap: 0.75,
								}}
							>
								{MOBILE_SHEET_GROUPS.map((group) => (
									<Button
										key={group.id}
										ref={(node) => {
											launcherRefs.current[group.id] = node;
										}}
										variant={activeSheet === group.id ? "contained" : "outlined"}
										aria-expanded={activeSheet === group.id}
										onClick={() => openSheet(group.id)}
										sx={{
											minWidth: 44,
											minHeight: 44,
											px: 0.5,
											fontSize: 12,
											fontWeight: 600,
											whiteSpace: "nowrap",
											borderColor: activeSheet === group.id ? "#f47a28" : "#383942",
											bgcolor: activeSheet === group.id ? "#f47a28" : "#191a20",
											color: "#fff",
										}}
									>
										{group.shortLabel}
									</Button>
								))}
							</Box>
							<Paper
								sx={{
									p: 1.25,
									bgcolor: "#191a20",
									color: "inherit",
									border: "1px solid #2c2d34",
									borderRadius: 2,
									boxShadow: "none",
								}}
							>
								<Stack spacing={0.75}>
									<Typography
										variant="caption"
										role="status"
										sx={{
											color: exportBlocker ? "#ffbe8c" : "#9ad3a6",
											fontSize: 12,
											lineHeight: 1.35,
										}}
									>
										{exportBlocker
											? exportBlocker.message
											: "Sẵn sàng xuất PNG giới thiệu · không phải file sản xuất."}
									</Typography>
									<Button
										fullWidth
										variant="contained"
										disabled={isLoadingDesign || exportStatus === "pending"}
										onClick={handleExportButtonClick}
										sx={{
											minHeight: 48,
											bgcolor: "#f47a28",
											color: "#fff",
											fontWeight: 750,
											"&:hover": { bgcolor: "#ff8a36" },
										}}
									>
										Xuất PNG
									</Button>
								</Stack>
							</Paper>
						</Stack>

						{/* Desktop: action-first 5-panel sidebar */}
						<Box
							sx={{
								display: { xs: "none", md: "grid" },
								gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
								gap: 0.5,
								alignContent: "start",
								minWidth: 0,
								minHeight: 0,
								height: "100%",
								overflowX: "hidden",
								overflowY: "auto",
								bgcolor: "#191a20",
								border: "1px solid #2c2d34",
								borderRadius: 2,
								p: 0.25,
								"& .keychain-panel": { minWidth: 0, flexShrink: 0 },
								"& .keychain-panel-01, & .keychain-panel-02, & .keychain-panel-05": {
									gridColumn: "1 / -1",
								},
								"& .keychain-panel .MuiButton-root": {
									minHeight: 28,
									fontSize: 10,
									lineHeight: 1.1,
									py: 0.2,
								},
								"& .keychain-panel-03 .MuiButton-root": { minHeight: 30 },
								"& .keychain-panel-04 .MuiButton-root": { minHeight: 34 },
								"& .keychain-panel-05 .MuiButton-root": { minHeight: 34 },
							}}
						>
							<Panel title="01" label="Ảnh mặt trước" id="keychain-panel-front">
								{renderFrontContent()}
							</Panel>
							<Panel title="02" label="Hình dáng & móc" id="keychain-panel-shape">
								{renderShapeContent()}
							</Panel>
							<Panel title="03" label="Mặt sau" id="keychain-panel-back">
								{renderBackContent()}
							</Panel>
							<Panel title="04" label="Chất liệu" id="keychain-panel-material">
								{renderMaterialContent()}
							</Panel>
							<Panel title="05" label="Xuất file" id="keychain-panel-export">
								{exportBlocker && (
									<Typography
										variant="caption"
										role="status"
										sx={{ display: "block", color: "#ffbe8c", mb: 0.5 }}
									>
										{exportBlocker.message}
									</Typography>
								)}
								<Button
									fullWidth
									variant="contained"
									disabled={isLoadingDesign || exportStatus === "pending"}
									onClick={handleExportButtonClick}
									sx={{
										mt: 0.25,
										minHeight: 34,
										bgcolor: "#f47a28",
										fontWeight: 750,
										"&:hover": { bgcolor: "#ff8a36" },
									}}
								>
									Xuất PNG
								</Button>
							</Panel>
						</Box>
					</Box>
				</Stack>

				<Drawer
					anchor="bottom"
					open={Boolean(activeSheet)}
					onClose={() => closeSheet(true)}
					ModalProps={{ disableRestoreFocus: true }}
					SlideProps={{
						onExited: () => {
							const targetGroup = lastLauncherRef.current;
							if (restoreFocusOnExitRef.current && targetGroup) {
								launcherRefs.current[targetGroup]?.focus();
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
						sx: {
							maxHeight: "48vh",
							bgcolor: "#191a20",
							color: "#fff",
							borderTop: "1px solid #2c2d34",
							borderTopLeftRadius: 16,
							borderTopRightRadius: 16,
							outline: "none",
							display: "flex",
							flexDirection: "column",
							"& button": { minHeight: 44, textTransform: "none" },
							"& .MuiTypography-subtitle2": { textTransform: "none" },
						},
					}}
				>
					<Stack
						direction="row"
						alignItems="center"
						justifyContent="space-between"
						sx={{
							px: 1.5,
							py: 0.75,
							borderBottom: "1px solid #2c2d34",
							position: "sticky",
							top: 0,
							bgcolor: "#191a20",
							zIndex: 1,
						}}
					>
						<Typography variant="subtitle2" fontWeight={700}>
							{activeSheetMeta?.title || "Tùy chỉnh"}
						</Typography>
						<Button
							onClick={() => closeSheet(true)}
							sx={{ minHeight: 44, minWidth: 44, color: "#ffbe8c", fontWeight: 600, textTransform: "none" }}
						>
							Đóng
						</Button>
					</Stack>
					<Box
						sx={{
							overflowY: "auto",
							px: 1.5,
							pt: 1.25,
							pb: "calc(16px + env(safe-area-inset-bottom))",
							"& input": { fontSize: 16 },
						}}
					>
						{activeSheet === "front" && renderFrontContent()}
						{activeSheet === "shape" && renderShapeContent()}
						{activeSheet === "back" && renderBackContent()}
						{activeSheet === "material" && renderMaterialContent()}
					</Box>
				</Drawer>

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
				<ExportDialog
					open={exportOpen}
					busy={exportStatus === "pending" || uploadOrProcessingBusy}
					activeView={session.view}
					exportedFace={lastExportedFace}
					error={exportBlocker ? exportBlocker.message : exportError}
					link={exportLink}
					onClose={() => setExportOpen(false)}
					onExport={(scope, scale) => void onExport(scope, scale)}
					canExport={exportReady}
					renderPreview={renderExportPreview}
				/>
				<Snackbar
					open={Boolean(toast)}
					autoHideDuration={4500}
					onClose={() => setToast(null)}
					anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
					transitionDuration={0}
					sx={{ bottom: { xs: "calc(16px + env(safe-area-inset-bottom))", md: 24 } }}
				>
					<Alert
						onClose={() => setToast(null)}
						severity={toast?.severity || "info"}
						variant="filled"
						sx={{ width: "100%", "& .MuiAlert-action > button": { minWidth: 44, minHeight: 44 } }}
					>
						{toast?.message}
					</Alert>
				</Snackbar>
			</Container>
		</Box>
	);
}

function Panel({
	title,
	label,
	id,
	children,
}: {
	title: string;
	label: string;
	id?: string;
	children: React.ReactNode;
}) {
	return (
		<Paper
			id={id}
			className={`keychain-panel keychain-panel-${title}`}
			sx={{
				p: { xs: 1.25, md: 0.65 },
				bgcolor: "#191a20",
				color: "inherit",
				border: { xs: "1px solid #2c2d34", md: 0 },
				borderRadius: { xs: 2, md: 0 },
				boxShadow: "none",
				"& .MuiButton-root": { borderRadius: { md: 1 }, fontSize: { md: 11 }, px: { md: 0.75 } },
				"& .MuiTypography-caption": { lineHeight: { md: 1.15 }, fontSize: { md: 10 } },
				"& .MuiTypography-subtitle2": { fontSize: { md: 12 } },
			}}
		>
			<Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: { xs: 1, md: 0.25 } }}>
				<Box sx={{ color: "#ff7a23", fontSize: 11, fontWeight: 800 }}>{title}</Box>
				<Typography variant="subtitle2" fontWeight={700}>
					{label}
				</Typography>
			</Stack>
			{children}
		</Paper>
	);
}
