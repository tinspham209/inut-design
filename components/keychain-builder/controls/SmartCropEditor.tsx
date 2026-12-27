import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
	Alert,
	Box,
	Button,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Stack,
	Typography,
	useMediaQuery,
	useTheme,
} from "@mui/material";
import type { DieCutErrorCode, DieCutGeometry } from "../geometry/dieCut";
import { normalizeDieCutBorderPx, normalizeRotationDeg } from "../geometry/borderPolicy";
import { dieCutFrameSvg } from "../geometry/frameSvg";
import { runDieCutGeometryRequest } from "../hooks/useDieCutGeometry";
import { getAlphaSafeSanityCdnUrl, loadSanityImage } from "../image/loadSanityImage";
import {
	applyCropHandleDelta,
	computeStageFitTransform,
	createFullCropRect,
	cropRectsEqual,
	encodeCroppedImageToPng,
	extractCroppedAlphaMask,
	findSeparatedRegionsInMask,
	SMART_CROP_MIN_RECT_PX,
	sourceRectToStageRect,
	suggestSmartCropFromImage,
	type CropDragHandle,
	type CropRect,
	type SmartCropSuggestion,
} from "../image/smartCrop";
import type { KeychainConfig } from "../types";

export type SmartCropEditorProps = {
	open: boolean;
	sourceUrl?: string;
	config: KeychainConfig;
	onClose: () => void;
	onConfirm: (result: { blob: Blob; rect: CropRect; width: number; height: number }) => void;
	onUseFrame: () => void;
	onReplaceImage?: () => void;
};

type LivePreviewState =
	| { status: "idle" }
	| { status: "processing"; rect: CropRect }
	| { status: "ready"; rect: CropRect; geometry: DieCutGeometry }
	| {
			status: "error";
			rect: CropRect;
			error: string;
			errorCode: DieCutErrorCode;
			separatedRegions: CropRect[];
	  };

const HANDLE_DEFINITIONS: Array<{
	id: Exclude<CropDragHandle, "move">;
	label: string;
	cursor: string;
	xPos: (r: { left: number; top: number; width: number; height: number }) => number;
	yPos: (r: { left: number; top: number; width: number; height: number }) => number;
	isCorner: boolean;
}> = [
	{ id: "nw", label: "Kéo góc trên trái vùng cắt", cursor: "nwse-resize", xPos: (r) => r.left, yPos: (r) => r.top, isCorner: true },
	{ id: "n", label: "Kéo cạnh trên vùng cắt", cursor: "ns-resize", xPos: (r) => r.left + r.width / 2, yPos: (r) => r.top, isCorner: false },
	{ id: "ne", label: "Kéo góc trên phải vùng cắt", cursor: "nesw-resize", xPos: (r) => r.left + r.width, yPos: (r) => r.top, isCorner: true },
	{ id: "e", label: "Kéo cạnh phải vùng cắt", cursor: "ew-resize", xPos: (r) => r.left + r.width, yPos: (r) => r.top + r.height / 2, isCorner: false },
	{ id: "se", label: "Kéo góc dưới phải vùng cắt", cursor: "nwse-resize", xPos: (r) => r.left + r.width, yPos: (r) => r.top + r.height, isCorner: true },
	{ id: "s", label: "Kéo cạnh dưới vùng cắt", cursor: "ns-resize", xPos: (r) => r.left + r.width / 2, yPos: (r) => r.top + r.height, isCorner: false },
	{ id: "sw", label: "Kéo góc dưới trái vùng cắt", cursor: "nesw-resize", xPos: (r) => r.left, yPos: (r) => r.top + r.height, isCorner: true },
	{ id: "w", label: "Kéo cạnh trái vùng cắt", cursor: "ew-resize", xPos: (r) => r.left, yPos: (r) => r.top + r.height / 2, isCorner: false },
];

const CHECKERBOARD_BG =
	"repeating-conic-gradient(#262933 0% 25%, #1d1f28 0% 50%) 50% / 16px 16px";

export function SmartCropEditor({
	open,
	sourceUrl,
	config,
	onClose,
	onConfirm,
	onUseFrame,
	onReplaceImage,
}: SmartCropEditorProps) {
	const theme = useTheme();
	const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
	const [stageNode, setStageNode] = useState<HTMLDivElement | null>(null);
	const [stageSize, setStageSize] = useState({ width: 520, height: 380 });
	const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [suggestion, setSuggestion] = useState<SmartCropSuggestion | null>(null);
	const [cropRect, setCropRect] = useState<CropRect | null>(null);
	const [viewZoom, setViewZoom] = useState(1);
	const [pan, setPan] = useState({ x: 0, y: 0 });
	const [isDragging, setIsDragging] = useState(false);
	const [previewState, setPreviewState] = useState<LivePreviewState>({ status: "idle" });
	const [encoding, setEncoding] = useState(false);
	const [encodeError, setEncodeError] = useState<string | null>(null);

	const dragRef = useRef<{
		handle: CropDragHandle;
		startClientX: number;
		startClientY: number;
		startRect: CropRect;
		pointerId: number;
	} | null>(null);
	const previewSeqRef = useRef(0);
	const previewAbortRef = useRef<AbortController | null>(null);

	const smoothness = config.shape.type === "die-cut" ? config.shape.smoothness : 4;
	const paddingPx = normalizeDieCutBorderPx(config.cutBorderPx, config.sizeCm);
	const frontRotation = normalizeRotationDeg(config.front.transform.rotation);
	const frontFlipX = Boolean(config.front.transform.flipX);

	useEffect(() => {
		if (!open || !stageNode) return;
		const update = () => {
			const rect = stageNode.getBoundingClientRect();
			if (rect.width > 0 && rect.height > 0) {
				setStageSize((curr) =>
					Math.abs(curr.width - rect.width) < 1 && Math.abs(curr.height - rect.height) < 1
						? curr
						: { width: rect.width, height: rect.height },
				);
			}
		};
		update();
		const rafId = window.requestAnimationFrame(update);
		if (typeof ResizeObserver === "undefined") {
			return () => window.cancelAnimationFrame(rafId);
		}
		const observer = new ResizeObserver(update);
		observer.observe(stageNode);
		return () => {
			window.cancelAnimationFrame(rafId);
			observer.disconnect();
		};
	}, [open, stageNode]);

	useEffect(() => {
		if (!open || !sourceUrl) {
			setLoadedImage(null);
			setSuggestion(null);
			setCropRect(null);
			setLoadError(null);
			setEncodeError(null);
			setPreviewState({ status: "idle" });
			setViewZoom(1);
			setPan({ x: 0, y: 0 });
			previewAbortRef.current?.abort();
			return;
		}

		let active = true;
		setLoadError(null);
		setEncodeError(null);
		setLoadedImage(null);
		setSuggestion(null);
		setCropRect(null);
		setPreviewState({ status: "idle" });
		setViewZoom(1);
		setPan({ x: 0, y: 0 });

		const traceUrl = getAlphaSafeSanityCdnUrl(sourceUrl);
		void loadSanityImage(traceUrl)
			.then((img) => {
				if (!active) return;
				const initialSuggestion = suggestSmartCropFromImage(img);
				setLoadedImage(img);
				setSuggestion(initialSuggestion);
				setCropRect(initialSuggestion.rect);
			})
			.catch((err) => {
				if (!active) return;
				setLoadError(
					err instanceof Error ? err.message : "Không tải được ảnh gốc để chọn vùng cắt.",
				);
			});

		return () => {
			active = false;
			previewAbortRef.current?.abort();
		};
	}, [open, sourceUrl]);

	// Coalesced live 2048 px geometry check reusing the shared die-cut worker path.
	useEffect(() => {
		if (!open || !loadedImage || !cropRect) return;
		if (suggestion?.kind === "empty") {
			setPreviewState({
				status: "error",
				rect: cropRect,
				error: "Ảnh đang hoàn toàn trong suốt. Hãy chọn ảnh khác.",
				errorCode: "EMPTY_ARTWORK",
				separatedRegions: [],
			});
			return;
		}

		const seq = ++previewSeqRef.current;
		previewAbortRef.current?.abort();
		const controller = new AbortController();
		previewAbortRef.current = controller;
		setPreviewState({ status: "processing", rect: cropRect });

		// Coalesce rapid drags; prioritize drag-end with immediate evaluation.
		const delayMs = isDragging ? 180 : 35;
		const timer = setTimeout(() => {
			if (controller.signal.aborted || seq !== previewSeqRef.current) return;
			let mask;
			try {
				mask = extractCroppedAlphaMask(loadedImage, cropRect, 2048, 16, {
					rotation: frontRotation,
					flipX: frontFlipX,
				});
			} catch (err) {
				if (controller.signal.aborted || seq !== previewSeqRef.current) return;
				setPreviewState({
					status: "error",
					rect: cropRect,
					error: err instanceof Error ? err.message : "Không đọc được vùng ảnh đã chọn.",
					errorCode: "IMAGE_DECODE_FAILED",
					separatedRegions: [],
				});
				return;
			}

			// Pre-compute separated regions in unrotated crop coordinates for visual highlighting on disconnect.
			const cropW = Math.max(1, cropRect.x1 - cropRect.x0);
			const cropH = Math.max(1, cropRect.y1 - cropRect.y0);
			const getSeparatedForHighlight = () => {
				try {
					// Re-extract at 512 px since mask.alpha.buffer is transferred to the worker.
					const unrotatedMask = extractCroppedAlphaMask(loadedImage, cropRect, 512, 16, {
						rotation: 0,
						flipX: false,
					});
					return findSeparatedRegionsInMask(unrotatedMask, cropW, cropH);
				} catch {
					return [];
				}
			};

			void runDieCutGeometryRequest(
				{
					mask,
					sizeCm: config.sizeCm,
					smoothness,
					paddingPx,
				},
				{
					revision: seq,
					signal: controller.signal,
				},
			).then((outcome) => {
				if (controller.signal.aborted || seq !== previewSeqRef.current || outcome.status === "cancelled") {
					return;
				}
				if (outcome.status === "ready") {
					setPreviewState({ status: "ready", rect: cropRect, geometry: outcome.geometry });
				} else {
					setPreviewState({
						status: "error",
						rect: cropRect,
						error: outcome.error,
						errorCode: outcome.errorCode,
						separatedRegions:
							outcome.errorCode === "DISCONNECTED_COMPONENTS"
								? getSeparatedForHighlight()
								: [],
					});
				}
			});
		}, delayMs);

		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	}, [
		open,
		loadedImage,
		cropRect,
		isDragging,
		config.sizeCm,
		smoothness,
		paddingPx,
		frontRotation,
		frontFlipX,
		suggestion?.kind,
	]);

	const fit = useMemo(() => {
		if (!loadedImage) return null;
		return computeStageFitTransform({
			sourceWidth: loadedImage.width,
			sourceHeight: loadedImage.height,
			viewportWidth: stageSize.width,
			viewportHeight: stageSize.height,
			viewZoom,
			panX: pan.x,
			panY: pan.y,
			paddingPx: isMobile ? 22 : 24,
		});
	}, [loadedImage, stageSize.width, stageSize.height, viewZoom, pan.x, pan.y, isMobile]);

	const stageCropRect = useMemo(() => {
		if (!fit || !cropRect) return null;
		return sourceRectToStageRect(cropRect, fit);
	}, [fit, cropRect]);

	const canConfirm = Boolean(
		loadedImage &&
			cropRect &&
			!isDragging &&
			!encoding &&
			previewState.status === "ready" &&
			cropRectsEqual(previewState.rect, cropRect),
	);

	const handleConfirm = useCallback(async () => {
		if (!loadedImage || !cropRect || !canConfirm) return;
		setEncoding(true);
		setEncodeError(null);
		try {
			const encoded = await encodeCroppedImageToPng(loadedImage, cropRect);
			onConfirm(encoded);
		} catch (err) {
			setEncodeError(
				err instanceof Error
					? err.message
					: "Không thể cắt vùng ảnh này. Hãy chọn vùng nhỏ hơn hoặc dùng khung có sẵn.",
			);
		} finally {
			setEncoding(false);
		}
	}, [canConfirm, cropRect, loadedImage, onConfirm]);

	const handleReset = useCallback(() => {
		if (!loadedImage) return;
		setEncodeError(null);
		setViewZoom(1);
		setPan({ x: 0, y: 0 });
		setCropRect(
			suggestion?.rect ?? createFullCropRect(loadedImage.width, loadedImage.height),
		);
	}, [loadedImage, suggestion]);

	const handleZoomChange = useCallback((delta: number) => {
		setViewZoom((curr) => {
			const next = Math.max(1, Math.min(4, Math.round((curr + delta) * 100) / 100));
			if (next === 1) setPan({ x: 0, y: 0 });
			return next;
		});
	}, []);

	const startHandleDrag = (
		handle: CropDragHandle,
		event: React.PointerEvent<HTMLElement>,
	) => {
		if (!cropRect || !fit) return;
		event.preventDefault();
		event.stopPropagation();
		event.currentTarget.setPointerCapture(event.pointerId);
		dragRef.current = {
			handle,
			startClientX: event.clientX,
			startClientY: event.clientY,
			startRect: cropRect,
			pointerId: event.pointerId,
		};
		setIsDragging(true);
		setEncodeError(null);
	};

	const moveHandleDrag = (event: React.PointerEvent<HTMLElement>) => {
		const drag = dragRef.current;
		if (!drag || !loadedImage || !fit) return;
		event.preventDefault();
		const dxSource = (event.clientX - drag.startClientX) / fit.scale;
		const dySource = (event.clientY - drag.startClientY) / fit.scale;
		const nextRect = applyCropHandleDelta(
			drag.startRect,
			drag.handle,
			dxSource,
			dySource,
			loadedImage.width,
			loadedImage.height,
			SMART_CROP_MIN_RECT_PX,
		);
		setCropRect(nextRect);
	};

	const endHandleDrag = (event: React.PointerEvent<HTMLElement>) => {
		const drag = dragRef.current;
		if (!drag) return;
		if (event.currentTarget.hasPointerCapture(drag.pointerId)) {
			event.currentTarget.releasePointerCapture(drag.pointerId);
		}
		dragRef.current = null;
		setIsDragging(false);
	};

	const handleControlKeyDown = (
		handle: CropDragHandle,
		event: ReactKeyboardEvent<HTMLElement>,
	) => {
		if (!loadedImage || !cropRect) return;
		if (event.key === "Enter") {
			event.preventDefault();
			if (canConfirm) void handleConfirm();
			return;
		}
		const step = event.shiftKey ? 20 : 4;
		let dx = 0;
		let dy = 0;
		if (event.key === "ArrowLeft") dx = -step;
		else if (event.key === "ArrowRight") dx = step;
		else if (event.key === "ArrowUp") dy = -step;
		else if (event.key === "ArrowDown") dy = step;
		else return;

		event.preventDefault();
		setEncodeError(null);
		setCropRect((curr) =>
			curr
				? applyCropHandleDelta(
						curr,
						handle,
						dx,
						dy,
						loadedImage.width,
						loadedImage.height,
						SMART_CROP_MIN_RECT_PX,
					)
				: curr,
		);
	};

	const liveFrame = useMemo(() => {
		if (previewState.status !== "ready") return null;
		return dieCutFrameSvg(previewState.geometry);
	}, [previewState]);

	const liveContourTransform = useMemo(() => {
		if (!liveFrame?.frontPlacementMm || !stageCropRect) return null;
		const { pivotXMm, pivotYMm, drawnWidthMm, drawnHeightMm, rotation, flipX } =
			liveFrame.frontPlacementMm;
		if (
			!Number.isFinite(drawnWidthMm) ||
			!Number.isFinite(drawnHeightMm) ||
			drawnWidthMm <= 0 ||
			drawnHeightMm <= 0 ||
			stageCropRect.width <= 0 ||
			stageCropRect.height <= 0
		) {
			return null;
		}
		const cx = stageCropRect.left + stageCropRect.width / 2;
		const cy = stageCropRect.top + stageCropRect.height / 2;
		const pxPerMmX = stageCropRect.width / drawnWidthMm;
		const pxPerMmY = stageCropRect.height / drawnHeightMm;
		const flipScaleX = flipX ? -1 : 1;
		const invRotation = -normalizeRotationDeg(rotation);
		return `translate(${cx} ${cy}) scale(${pxPerMmX} ${pxPerMmY}) scale(${flipScaleX} 1) rotate(${invRotation}) translate(${-pivotXMm} ${-pivotYMm})`;
	}, [liveFrame, stageCropRect]);

	const statusBanner = useMemo(() => {
		if (encodeError) {
			return { severity: "error" as const, text: encodeError };
		}
		if (loadError) {
			return { severity: "error" as const, text: loadError };
		}
		if (suggestion?.kind === "empty") {
			return {
				severity: "error" as const,
				text: "Ảnh gốc không có nội dung hiển thị (toàn bộ trong suốt). Hãy chọn ảnh khác.",
			};
		}
		if (previewState.status === "processing") {
			return {
				severity: "info" as const,
				text: "Đang kiểm tra đường cắt 2048 px cho vùng chọn hiện tại…",
			};
		}
		if (previewState.status === "ready") {
			return {
				severity: "success" as const,
				text: "Đường cắt hợp lệ (1 khối khép kín) — sẵn sàng áp dụng vùng cắt này.",
			};
		}
		if (previewState.status === "error") {
			if (previewState.errorCode === "EMPTY_ARTWORK") {
				return {
					severity: "warning" as const,
					text: "Vùng chọn đang trống. Hãy kéo khung về phần hình ảnh chính.",
				};
			}
			if (previewState.errorCode === "DISCONNECTED_COMPONENTS") {
				return {
					severity: "warning" as const,
					text: "Vùng chọn vẫn còn chi tiết tách rời (> 1,0 mm). Hãy thu gọn khung hoặc dùng khung có sẵn.",
				};
			}
			return { severity: "error" as const, text: previewState.error };
		}
		if (suggestion?.kind === "suggested") {
			return {
				severity: "info" as const,
				text: "Đã gợi ý khung quanh hình chính (phần ngoài khung được làm mờ để đối chiếu).",
			};
		}
		if (suggestion?.kind === "full-bounds") {
			return {
				severity: "info" as const,
				text: "Ảnh có nhiều cụm tương đương — kéo góc/cạnh để chọn vùng cắt hoặc dùng khung có sẵn.",
			};
		}
		return null;
	}, [encodeError, loadError, previewState, suggestion?.kind]);

	return (
		<Dialog
			open={open}
			onClose={(_event, reason) => {
				if (encoding && reason === "backdropClick") return;
				onClose();
			}}
			fullWidth
			fullScreen={isMobile}
			maxWidth="md"
			disableRestoreFocus
			aria-labelledby="smart-crop-editor-title"
			PaperProps={{
				sx: {
					bgcolor: "#16171d",
					color: "#f3f4f6",
					border: isMobile ? "none" : "1px solid #353744",
					display: "flex",
					flexDirection: "column",
					maxHeight: isMobile ? "100dvh" : "92vh",
					"& button, & .MuiTypography-root": { textTransform: "none" },
				},
			}}
		>
			<DialogTitle
				id="smart-crop-editor-title"
				sx={{
					py: 1.25,
					px: { xs: 1.5, sm: 2 },
					borderBottom: "1px solid #2b2d37",
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 1,
				}}
			>
				<Box sx={{ minWidth: 0 }}>
					<Typography variant="subtitle1" fontWeight={700} sx={{ fontSize: 15, lineHeight: 1.25 }}>
						Chọn vùng cắt
					</Typography>
					<Typography variant="caption" sx={{ color: "#b6b9c7", display: "block", fontSize: 11.5 }}>
						Có chi tiết nằm xa hình chính · Ảnh gốc luôn được giữ để Hoàn tác
					</Typography>
				</Box>
				{liveFrame && (
					<Box
						aria-label="Xem trước đường cắt khép kín"
						sx={{
							width: 48,
							height: 48,
							flexShrink: 0,
							borderRadius: 1,
							bgcolor: "#232530",
							border: "1px solid #4caf50",
							p: 0.4,
							display: "grid",
							placeItems: "center",
						}}
					>
						<svg
							viewBox={liveFrame.viewBox.join(" ")}
							width="40"
							height="40"
							role="img"
							aria-label="Đường viền cắt hợp lệ"
						>
							<path
								d={liveFrame.printPath}
								fill="rgba(76, 175, 80, 0.22)"
								stroke="#66e07a"
								strokeWidth={Math.max(0.6, liveFrame.viewBox[2] * 0.025)}
							/>
							<circle
								cx={liveFrame.hole.cx}
								cy={liveFrame.hole.cy}
								r={liveFrame.hole.radiusMm}
								fill="#16171d"
								stroke="#66e07a"
								strokeWidth={Math.max(0.4, liveFrame.viewBox[2] * 0.015)}
							/>
						</svg>
					</Box>
				)}
			</DialogTitle>

			<DialogContent
				sx={{
					p: { xs: 1.25, sm: 1.75 },
					display: "flex",
					flexDirection: "column",
					gap: 1,
					flex: 1,
					minHeight: 0,
					overflow: "hidden",
				}}
			>
				{statusBanner && (
					<Alert
						severity={statusBanner.severity}
						variant="filled"
						sx={{
							py: 0.4,
							px: 1.25,
							fontSize: 12,
							alignItems: "center",
							bgcolor:
								statusBanner.severity === "success"
									? "#1c4a2a"
									: statusBanner.severity === "warning"
										? "#5c3b0e"
										: statusBanner.severity === "error"
											? "#691d1d"
											: "#1f3554",
							color: "#ffffff",
						}}
					>
						{statusBanner.text}
					</Alert>
				)}

				<Stack
					direction="row"
					spacing={0.75}
					alignItems="center"
					justifyContent="space-between"
					flexWrap="wrap"
					useFlexGap
				>
					<Stack direction="row" spacing={0.5} alignItems="center">
						<Typography variant="caption" sx={{ color: "#c9ccd8", fontSize: 11.5 }}>
							Thu phóng góc nhìn:
						</Typography>
						<Button
							size="small"
							variant="outlined"
							disabled={viewZoom <= 1}
							onClick={() => handleZoomChange(-0.5)}
							aria-label="Thu nhỏ góc nhìn vùng cắt"
							sx={{
								minWidth: 44,
								minHeight: 44,
								px: 1,
								color: "#f3f4f6",
								borderColor: "#525566",
								"&.Mui-disabled": { color: "#6e7380", borderColor: "#383b48" },
							}}
						>
							−
						</Button>
						<Typography
							variant="caption"
							sx={{ minWidth: 42, textAlign: "center", fontWeight: 700, color: "#fff" }}
						>
							{Math.round(viewZoom * 100)}%
						</Typography>
						<Button
							size="small"
							variant="outlined"
							disabled={viewZoom >= 4}
							onClick={() => handleZoomChange(0.5)}
							aria-label="Phóng to góc nhìn vùng cắt"
							sx={{
								minWidth: 44,
								minHeight: 44,
								px: 1,
								color: "#f3f4f6",
								borderColor: "#525566",
								"&.Mui-disabled": { color: "#6e7380", borderColor: "#383b48" },
							}}
						>
							+
						</Button>
					</Stack>
					<Typography variant="caption" sx={{ color: "#a8acb9", fontSize: 11 }}>
						Chỉ phóng to để dễ chỉnh khung, không đổi kích thước in ({config.sizeCm} cm).
					</Typography>
				</Stack>

				<Box
					ref={setStageNode}
					data-smart-crop-stage="true"
					sx={{
						position: "relative",
						flex: 1,
						minHeight: { xs: 240, sm: 340 },
						width: "100%",
						borderRadius: 1.5,
						overflow: "hidden",
						border: "1px solid #383b48",
						background: CHECKERBOARD_BG,
						touchAction: "none",
						userSelect: "none",
					}}
				>
					{!loadedImage && !loadError && (
						<Stack
							alignItems="center"
							justifyContent="center"
							spacing={1}
							sx={{ position: "absolute", inset: 0 }}
						>
							<CircularProgress size={28} sx={{ color: "#f47a28" }} />
							<Typography variant="caption" sx={{ color: "#d7d9e4" }}>
								Đang phân tích vùng ảnh gốc…
							</Typography>
						</Stack>
					)}

					{loadedImage && fit && stageCropRect && cropRect && (
						<>
							{/* Full EXIF-corrected original source image */}
							<Box
								component="img"
								src={sourceUrl}
								alt="Ảnh gốc đầy đủ để chọn vùng cắt"
								draggable={false}
								sx={{
									position: "absolute",
									left: fit.offsetX,
									top: fit.offsetY,
									width: loadedImage.width * fit.scale,
									height: loadedImage.height * fit.scale,
									pointerEvents: "none",
									maxWidth: "none",
								}}
							/>

							{/* 4 dimming panels outside the crop box so excluded pixels stay visible for inspection */}
							<Box
								data-crop-dim="top"
								sx={{
									position: "absolute",
									left: 0,
									top: 0,
									right: 0,
									height: Math.max(0, stageCropRect.top),
									bgcolor: "rgba(9, 11, 16, 0.7)",
									pointerEvents: "none",
								}}
							/>
							<Box
								data-crop-dim="bottom"
								sx={{
									position: "absolute",
									left: 0,
									top: stageCropRect.top + stageCropRect.height,
									right: 0,
									bottom: 0,
									bgcolor: "rgba(9, 11, 16, 0.7)",
									pointerEvents: "none",
								}}
							/>
							<Box
								data-crop-dim="left"
								sx={{
									position: "absolute",
									left: 0,
									top: stageCropRect.top,
									width: Math.max(0, stageCropRect.left),
									height: stageCropRect.height,
									bgcolor: "rgba(9, 11, 16, 0.7)",
									pointerEvents: "none",
								}}
							/>
							<Box
								data-crop-dim="right"
								sx={{
									position: "absolute",
									left: stageCropRect.left + stageCropRect.width,
									top: stageCropRect.top,
									right: 0,
									height: stageCropRect.height,
									bgcolor: "rgba(9, 11, 16, 0.7)",
									pointerEvents: "none",
								}}
							/>

							{/* Live die-cut contour overlay aligned to sourcePlacement/artwork coordinates (including rotation & flip) */}
							{liveFrame && liveContourTransform && (
								<Box
									data-crop-live-contour="true"
									sx={{
										position: "absolute",
										inset: 0,
										pointerEvents: "none",
									}}
								>
									<svg
										width="100%"
										height="100%"
										style={{ display: "block", overflow: "visible" }}
									>
										<g transform={liveContourTransform}>
											<path
												d={liveFrame.printPath}
												fill="none"
												stroke="#111217"
												strokeWidth={3}
												vectorEffect="non-scaling-stroke"
											/>
											<path
												d={liveFrame.printPath}
												fill="none"
												stroke="#66e07a"
												strokeWidth={1.75}
												strokeDasharray="6 4"
												vectorEffect="non-scaling-stroke"
											/>
											<circle
												cx={liveFrame.hole.cx}
												cy={liveFrame.hole.cy}
												r={liveFrame.hole.radiusMm}
												fill="none"
												stroke="#111217"
												strokeWidth={2.5}
												vectorEffect="non-scaling-stroke"
											/>
											<circle
												cx={liveFrame.hole.cx}
												cy={liveFrame.hole.cy}
												r={liveFrame.hole.radiusMm}
												fill="none"
												stroke="#66e07a"
												strokeWidth={1.4}
												vectorEffect="non-scaling-stroke"
											/>
										</g>
									</svg>
								</Box>
							)}

							{/* Highlight remaining separated fragments when crop is still disconnected */}
							{previewState.status === "error" &&
								previewState.errorCode === "DISCONNECTED_COMPONENTS" &&
								previewState.separatedRegions.map((region, index) => {
									const regionInSource: CropRect = {
										x0: cropRect.x0 + region.x0,
										y0: cropRect.y0 + region.y0,
										x1: cropRect.x0 + region.x1,
										y1: cropRect.y0 + region.y1,
									};
									const box = sourceRectToStageRect(regionInSource, fit);
									return (
										<Box
											key={`${region.x0}-${region.y0}-${index}`}
											data-crop-disconnected-region="true"
											sx={{
												position: "absolute",
												left: box.left,
												top: box.top,
												width: Math.max(6, box.width),
												height: Math.max(6, box.height),
												border: index === 0 ? "2px dashed #ffbe8c" : "2px dashed #ff6b6b",
												bgcolor: index === 0 ? "transparent" : "rgba(255, 107, 107, 0.16)",
												pointerEvents: "none",
											}}
										/>
									);
								})}

							{/* Interactive crop box body (whole-box move + keyboard nudge) */}
							<Box
								role="region"
								tabIndex={0}
								aria-label="Khung chọn vùng cắt. Dùng phím mũi tên để dịch chuyển, giữ Shift để đi nhanh, Enter để xác nhận."
								data-crop-box="true"
								onPointerDown={(event) => startHandleDrag("move", event)}
								onPointerMove={moveHandleDrag}
								onPointerUp={endHandleDrag}
								onPointerCancel={endHandleDrag}
								onKeyDown={(event) => handleControlKeyDown("move", event)}
								sx={{
									position: "absolute",
									left: stageCropRect.left,
									top: stageCropRect.top,
									width: Math.max(24, stageCropRect.width),
									height: Math.max(24, stageCropRect.height),
									border: "2px solid",
									borderColor:
										previewState.status === "ready"
											? "#66e07a"
											: previewState.status === "error"
												? "#ff7a7a"
												: "#f47a28",
									boxShadow: "0 0 0 1px rgba(0,0,0,0.85)",
									cursor: "move",
									"&:focus-visible": {
										outline: "3px solid #f47a28",
										outlineOffset: 2,
									},
								}}
							/>

							{/* 8 accessible >= 44x44 CSS px resize handles */}
							{HANDLE_DEFINITIONS.map((handle) => {
								const cx = handle.xPos(stageCropRect);
								const cy = handle.yPos(stageCropRect);
								return (
									<Box
										key={handle.id}
										component="button"
										type="button"
										aria-label={handle.label}
										data-crop-handle={handle.id}
										onPointerDown={(event) => startHandleDrag(handle.id, event)}
										onPointerMove={moveHandleDrag}
										onPointerUp={endHandleDrag}
										onPointerCancel={endHandleDrag}
										onKeyDown={(event) => handleControlKeyDown(handle.id, event)}
										sx={{
											position: "absolute",
											left: cx - 22,
											top: cy - 22,
											width: 44,
											height: 44,
											minWidth: 44,
											minHeight: 44,
											p: 0,
											border: "none",
											background: "transparent",
											display: "grid",
											placeItems: "center",
											cursor: handle.cursor,
											touchAction: "none",
											zIndex: handle.isCorner ? 4 : 3,
											"&:focus-visible": {
												outline: "3px solid #f47a28",
												borderRadius: "50%",
											},
										}}
									>
										<Box
											sx={{
												width: handle.isCorner ? 14 : 10,
												height: handle.isCorner ? 14 : 10,
												borderRadius: handle.isCorner ? "3px" : "50%",
												bgcolor: "#ffffff",
												border: "2px solid #f47a28",
												boxShadow: "0 1px 3px rgba(0,0,0,0.8)",
												pointerEvents: "none",
											}}
										/>
									</Box>
								);
							})}
						</>
					)}
				</Box>

				{cropRect && loadedImage && (
					<Typography variant="caption" sx={{ color: "#b6b9c7", fontSize: 11 }}>
						Vùng chọn: {cropRect.x1 - cropRect.x0} × {cropRect.y1 - cropRect.y0} px (ảnh gốc{" "}
						{loadedImage.width} × {loadedImage.height} px) · Tab chọn tay nắm, mũi tên chỉnh,
						Shift đi nhanh, Enter xác nhận, Esc huỷ.
					</Typography>
				)}
			</DialogContent>

			<DialogActions
				sx={{
					px: { xs: 1.5, sm: 2 },
					py: 1.25,
					pb: "calc(12px + env(safe-area-inset-bottom))",
					borderTop: "1px solid #2b2d37",
					display: "flex",
					flexDirection: { xs: "column-reverse", sm: "row" },
					justifyContent: "space-between",
					alignItems: "stretch",
					gap: 1,
					"& > :not(style) ~ :not(style)": { ml: { xs: 0, sm: 1 } },
				}}
			>
				<Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
					<Button
						variant="outlined"
						onClick={onClose}
						disabled={encoding}
						sx={{
							minHeight: 44,
							borderColor: "#666a7c",
							color: "#f3f4f6",
							fontWeight: 600,
						}}
					>
						Huỷ
					</Button>
					<Button
						variant="outlined"
						onClick={handleReset}
						disabled={!loadedImage || encoding}
						sx={{
							minHeight: 44,
							borderColor: "#666a7c",
							color: "#f3f4f6",
							fontWeight: 600,
						}}
					>
						Đặt lại
					</Button>
					<Button
						variant="contained"
						onClick={onUseFrame}
						disabled={encoding}
						sx={{
							minHeight: 44,
							bgcolor: "#2d303b",
							color: "#ffffff",
							border: "1px solid #5c5f6e",
							fontWeight: 600,
							"&:hover": { bgcolor: "#3a3e4c" },
						}}
					>
						Dùng khung có sẵn
					</Button>
					{suggestion?.kind === "empty" && onReplaceImage && (
						<Button
							variant="outlined"
							onClick={onReplaceImage}
							sx={{
								minHeight: 44,
								borderColor: "#f47a28",
								color: "#ffbe8c",
								fontWeight: 600,
							}}
						>
							Chọn ảnh khác
						</Button>
					)}
				</Stack>
				<Button
					variant="contained"
					disabled={!canConfirm}
					onClick={() => void handleConfirm()}
					sx={{
						minHeight: 44,
						px: 2.5,
						bgcolor: "#f47a28",
						color: "#111217",
						fontWeight: 750,
						"&:hover": { bgcolor: "#ff8a36" },
						"&.Mui-disabled": {
							bgcolor: "#383a45",
							color: "#9a9eab",
						},
					}}
				>
					{encoding ? "Đang cắt ảnh…" : "Dùng vùng này"}
				</Button>
			</DialogActions>
		</Dialog>
	);
}
