import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type KeyboardEvent as ReactKeyboardEvent,
	type PointerEvent as ReactPointerEvent,
} from "react";
import {
	Alert,
	Box,
	Button,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Slider,
	Stack,
	Typography,
	useMediaQuery,
	useTheme,
} from "@mui/material";
import type { DieCutErrorCode, DieCutGeometry } from "../geometry/dieCut";
import { normalizeDieCutBorderPx } from "../geometry/borderPolicy";
import { runDieCutGeometryRequest } from "../hooks/useDieCutGeometry";
import {
	analyzeSolidBackgroundRgba,
	clampSensitivity,
	computeSolidBgDisplaySize,
	decodeBlobToRgba,
	encodeRgbaToLosslessPng,
	rgbToHex,
	sampleLocalMedianColor,
	SOLID_BG_DEFAULT_SENSITIVITY,
	SOLID_BG_FOREGROUND_ALPHA_THRESHOLD,
	SOLID_BG_MAX_OUTPUT_DIMENSION,
	SOLID_BG_MAX_SENSITIVITY,
	SOLID_BG_MIN_SENSITIVITY,
	SOLID_BG_PREVIEW_MAX_DIMENSION,
	type DecodedRgbaBuffer,
	type RgbColor,
	type SolidBackgroundAnalysis,
	type SolidBackgroundWarningCode,
} from "../image/removeSolidBackground";
import { readKeychainSourceBlob, type LocalMediaStore } from "../image/deferredUpload";
import type { KeychainConfig } from "../types";

export type SolidBgBackdrop = "checkerboard" | "light" | "dark";
export type SolidBgViewMode = "cutout" | "original";

export type SolidBgConfirmPayload = {
	blob: Blob;
	width: number;
	height: number;
	targetColor: RgbColor;
	sensitivity: number;
	removedCoverage: number;
};

export type SolidBgRemovalEditorProps = {
	open: boolean;
	sourceUrl?: string;
	mediaStore: LocalMediaStore;
	config: KeychainConfig;
	onClose: () => void;
	onConfirm: (payload: SolidBgConfirmPayload) => void;
	onKeepBackgroundInFrame: () => void;
};

type AnalyzedState = Extract<SolidBackgroundAnalysis, { status: "analyzed" }>;

type FinalVerificationState =
	| { status: "idle" }
	| { status: "verifying"; settingsKey: string }
	| {
			status: "ready";
			settingsKey: string;
			analysis: AnalyzedState;
			geometry?: DieCutGeometry;
			geometryErrorCode?: DieCutErrorCode;
			geometryError?: string;
	  }
	| { status: "error"; settingsKey: string; error: string };

const CHECKERBOARD_STYLE =
	"repeating-conic-gradient(#d4d7df 0% 25%, #9fa4b0 0% 50%) 50% / 16px 16px";

function makeSettingsKey(color: RgbColor | null, sensitivity: number): string {
	return `${color ? color.join(",") : "auto"}:${sensitivity}`;
}

function buildWarningMessages(
	warnings: SolidBackgroundWarningCode[],
	agreement: number,
	removedCoverage: number,
	geometryErrorCode?: DieCutErrorCode
): { severity: "warning" | "error" | "info"; text: string } | null {
	if (warnings.includes("empty-output")) {
		return {
			severity: "error",
			text: "Ảnh không còn phần hình nào sau khi tách nền. Hãy giảm Độ nhạy, bấm Đặt lại hoặc giữ nền trong khung.",
		};
	}
	if (warnings.includes("unchanged-output")) {
		return {
			severity: "error",
			text: "Chưa tách được nền từ biên ảnh. Hãy chấm màu sát viền ngoài, tăng Độ nhạy hoặc giữ nền trong khung.",
		};
	}
	if (warnings.includes("low-uniformity")) {
		const pct = Math.round(agreement * 100);
		return {
			severity: "warning",
			text: `Viền ảnh chưa đồng màu (${pct}% đồng nhất). Hãy kiểm tra kỹ kết quả, chấm lại màu nền hoặc giữ nền trong khung.`,
		};
	}
	if (warnings.includes("high-coverage")) {
		const pct = Math.round(removedCoverage * 100);
		return {
			severity: "warning",
			text: `Đã tách ${pct}% diện tích ảnh (>96%) — có thể đã ăn vào hình chính. Hãy giảm Độ nhạy hoặc giữ nền trong khung.`,
		};
	}
	if (warnings.includes("low-coverage")) {
		const pct = (removedCoverage * 100).toFixed(1);
		return {
			severity: "warning",
			text: `Chỉ tách được ${pct}% diện tích ảnh (<2%). Nếu khung nền vẫn còn, hãy chấm lại màu nền hoặc tăng Độ nhạy.`,
		};
	}
	if (geometryErrorCode === "DISCONNECTED_COMPONENTS") {
		return {
			severity: "info",
			text: "Đã tách nền nhưng ảnh vẫn còn chi tiết tách rời. Bạn có thể bấm Dùng ảnh này rồi chọn vùng cắt tiếp.",
		};
	}
	return null;
}

export function SolidBgRemovalEditor({
	open,
	sourceUrl,
	mediaStore,
	config,
	onClose,
	onConfirm,
	onKeepBackgroundInFrame,
}: SolidBgRemovalEditorProps) {
	const theme = useTheme();
	const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

	const [loadingSource, setLoadingSource] = useState(false);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [previewBuffer, setPreviewBuffer] = useState<DecodedRgbaBuffer | null>(null);
	const [finalBuffer, setFinalBuffer] = useState<DecodedRgbaBuffer | null>(null);
	const [suggestedColor, setSuggestedColor] = useState<RgbColor | null>(null);
	const [targetColor, setTargetColor] = useState<RgbColor | null>(null);
	const [isManualColor, setIsManualColor] = useState(false);
	const [sensitivity, setSensitivity] = useState<number>(SOLID_BG_DEFAULT_SENSITIVITY);
	const [backdrop, setBackdrop] = useState<SolidBgBackdrop>("checkerboard");
	const [viewMode, setViewMode] = useState<SolidBgViewMode>("cutout");
	const [zoom, setZoom] = useState<number>(1);
	const [samplePoint, setSamplePoint] = useState<{ x: number; y: number } | null>(null);
	const [finalState, setFinalState] = useState<FinalVerificationState>({ status: "idle" });
	const [applying, setApplying] = useState(false);
	const [applyError, setApplyError] = useState<string | null>(null);
	const [stageNode, setStageNode] = useState<HTMLDivElement | null>(null);
	const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
		width: isMobile ? 328 : 680,
		height: isMobile ? 260 : 340,
	});

	const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
	const verifySeqRef = useRef(0);
	const verifyAbortRef = useRef<AbortController | null>(null);

	useEffect(() => {
		if (!open || !stageNode) return;
		const update = () => {
			const width = stageNode.clientWidth;
			const height = stageNode.clientHeight;
			if (width > 0 && height > 0) {
				setStageSize((curr) =>
					Math.abs(curr.width - width) < 1 && Math.abs(curr.height - height) < 1
						? curr
						: { width, height }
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

	const smoothness = config.shape.type === "die-cut" ? config.shape.smoothness : 4;
	const paddingPx = normalizeDieCutBorderPx(config.cutBorderPx, config.sizeCm);

	// Load source image into both bounded preview (<=768 px) and final (<=2048 px) RGBA buffers once per open
	useEffect(() => {
		if (!open || !sourceUrl) {
			verifyAbortRef.current?.abort();
			setPreviewBuffer(null);
			setFinalBuffer(null);
			setSuggestedColor(null);
			setTargetColor(null);
			setIsManualColor(false);
			setLoadError(null);
			setApplyError(null);
			setFinalState({ status: "idle" });
			setApplying(false);
			return;
		}
		let active = true;
		setLoadingSource(true);
		setLoadError(null);
		setApplyError(null);
		setSensitivity(SOLID_BG_DEFAULT_SENSITIVITY);
		setBackdrop("checkerboard");
		setViewMode("cutout");
		setZoom(1);
		setIsManualColor(false);
		setSamplePoint(null);

		void (async () => {
			try {
				const blob = await readKeychainSourceBlob(sourceUrl, mediaStore);
				const [decodedPreview, decodedFinal] = await Promise.all([
					decodeBlobToRgba(blob, SOLID_BG_PREVIEW_MAX_DIMENSION),
					decodeBlobToRgba(blob, SOLID_BG_MAX_OUTPUT_DIMENSION),
				]);
				if (!active) return;

				const initialAnalysis = analyzeSolidBackgroundRgba(
					decodedPreview.data,
					decodedPreview.width,
					decodedPreview.height,
					{ sensitivity: SOLID_BG_DEFAULT_SENSITIVITY, allowUncertain: true }
				);
				if (initialAnalysis.status === "preserve-original") {
					setLoadError("Ảnh đã có nền trong suốt — không cần tách nền.");
					setLoadingSource(false);
					return;
				}
				setPreviewBuffer(decodedPreview);
				setFinalBuffer(decodedFinal);
				setSuggestedColor(initialAnalysis.perimeter.color);
				setTargetColor(initialAnalysis.perimeter.color);
				setSamplePoint({
					x: Math.round(decodedPreview.width * 0.05),
					y: Math.round(decodedPreview.height * 0.05),
				});
				setLoadingSource(false);
			} catch (reason) {
				if (!active) return;
				setLoadError(
					reason instanceof Error ? reason.message : "Không thể đọc ảnh gốc để tách nền."
				);
				setLoadingSource(false);
			}
		})();

		return () => {
			active = false;
			verifyAbortRef.current?.abort();
		};
	}, [mediaStore, open, sourceUrl]);

	// Instant bounded preview analysis for responsive slider/eyedropper feedback
	const previewAnalysis = useMemo<AnalyzedState | null>(() => {
		if (!previewBuffer || !targetColor) return null;
		const res = analyzeSolidBackgroundRgba(
			previewBuffer.data,
			previewBuffer.width,
			previewBuffer.height,
			{
				targetColor,
				sensitivity,
				allowUncertain: true,
			}
		);
		return res.status === "analyzed" ? res : null;
	}, [previewBuffer, sensitivity, targetColor]);

	// Paint either the cutout or original RGBA onto the preview canvas
	useEffect(() => {
		const canvas = previewCanvasRef.current;
		if (!canvas || !previewBuffer) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		canvas.width = previewBuffer.width;
		canvas.height = previewBuffer.height;
		const pixels =
			viewMode === "original" || !previewAnalysis
				? previewBuffer.data
				: previewAnalysis.data;
		const imageData = ctx.createImageData(previewBuffer.width, previewBuffer.height);
		imageData.data.set(pixels);
		ctx.putImageData(imageData, 0, 0);
	}, [previewAnalysis, previewBuffer, viewMode]);

	// Coalesced final verification at up to 2048 px + real die-cut contour check
	const currentSettingsKey = useMemo(
		() => makeSettingsKey(targetColor, sensitivity),
		[sensitivity, targetColor]
	);

	useEffect(() => {
		if (!open || !finalBuffer || !targetColor) return;
		verifyAbortRef.current?.abort();
		const seq = ++verifySeqRef.current;
		const controller = new AbortController();
		verifyAbortRef.current = controller;
		setApplyError(null);
		setFinalState({ status: "verifying", settingsKey: currentSettingsKey });

		const timer = window.setTimeout(() => {
			if (controller.signal.aborted || seq !== verifySeqRef.current) return;
			try {
				const finalAnalysis = analyzeSolidBackgroundRgba(
					finalBuffer.data,
					finalBuffer.width,
					finalBuffer.height,
					{
						targetColor,
						sensitivity,
						allowUncertain: true,
					}
				);
				if (controller.signal.aborted || seq !== verifySeqRef.current) return;
				if (finalAnalysis.status === "preserve-original") {
					setFinalState({
						status: "error",
						settingsKey: currentSettingsKey,
						error: "Ảnh đã có nền trong suốt.",
					});
					return;
				}
				if (!finalAnalysis.canApply) {
					setFinalState({
						status: "ready",
						settingsKey: currentSettingsKey,
						analysis: finalAnalysis,
					});
					return;
				}
				// Run die-cut contour check on final output alpha at <=2048 px
				const alpha = new Uint8Array(finalAnalysis.width * finalAnalysis.height);
				for (let i = 0; i < alpha.length; i += 1) {
					alpha[i] =
						finalAnalysis.data[i * 4 + 3] >= SOLID_BG_FOREGROUND_ALPHA_THRESHOLD ? 255 : 0;
				}
				void runDieCutGeometryRequest(
					{
						mask: { width: finalAnalysis.width, height: finalAnalysis.height, alpha },
						sizeCm: config.sizeCm,
						smoothness,
						paddingPx,
					},
					{
						revision: seq,
						signal: controller.signal,
					}
				).then((outcome) => {
					if (controller.signal.aborted || seq !== verifySeqRef.current) return;
					if (outcome.status === "cancelled") return;
					if (outcome.status === "ready") {
						setFinalState({
							status: "ready",
							settingsKey: currentSettingsKey,
							analysis: finalAnalysis,
							geometry: outcome.geometry,
						});
					} else {
						setFinalState({
							status: "ready",
							settingsKey: currentSettingsKey,
							analysis: finalAnalysis,
							geometryErrorCode: outcome.errorCode,
							geometryError: outcome.error,
						});
					}
				});
			} catch (reason) {
				if (controller.signal.aborted || seq !== verifySeqRef.current) return;
				setFinalState({
					status: "error",
					settingsKey: currentSettingsKey,
					error:
						reason instanceof Error
							? reason.message
							: "Không kiểm tra được ảnh tách nền ở độ phân giải gốc.",
				});
			}
		}, 90);

		return () => {
			window.clearTimeout(timer);
			controller.abort();
		};
	}, [
		config.sizeCm,
		currentSettingsKey,
		finalBuffer,
		open,
		paddingPx,
		sensitivity,
		smoothness,
		targetColor,
	]);

	const sampleAtPreviewCoord = useCallback(
		(px: number, py: number) => {
			if (!previewBuffer) return;
			const clampedX = Math.max(0, Math.min(previewBuffer.width - 1, Math.round(px)));
			const clampedY = Math.max(0, Math.min(previewBuffer.height - 1, Math.round(py)));
			// Sample from ORIGINAL pixels only; flood fill always seeds from perimeter, never (px, py)
			const sampled = sampleLocalMedianColor(
				previewBuffer.data,
				previewBuffer.width,
				previewBuffer.height,
				clampedX,
				clampedY,
				2
			);
			setSamplePoint({ x: clampedX, y: clampedY });
			setTargetColor(sampled);
			setIsManualColor(true);
		},
		[previewBuffer]
	);

	const handleCanvasPointerDown = useCallback(
		(event: ReactPointerEvent<HTMLCanvasElement>) => {
			if (!previewBuffer) return;
			const rect = event.currentTarget.getBoundingClientRect();
			if (rect.width <= 0 || rect.height <= 0) return;
			const relX = (event.clientX - rect.left) / rect.width;
			const relY = (event.clientY - rect.top) / rect.height;
			sampleAtPreviewCoord(relX * previewBuffer.width, relY * previewBuffer.height);
		},
		[previewBuffer, sampleAtPreviewCoord]
	);

	const handleStageKeyDown = useCallback(
		(event: ReactKeyboardEvent<HTMLDivElement>) => {
			if (!previewBuffer) return;
			const step = event.shiftKey ? 24 : 6;
			const curr = samplePoint ?? {
				x: Math.round(previewBuffer.width * 0.05),
				y: Math.round(previewBuffer.height * 0.05),
			};
			if (event.key === "ArrowLeft") {
				event.preventDefault();
				setSamplePoint({ x: Math.max(0, curr.x - step), y: curr.y });
			} else if (event.key === "ArrowRight") {
				event.preventDefault();
				setSamplePoint({ x: Math.min(previewBuffer.width - 1, curr.x + step), y: curr.y });
			} else if (event.key === "ArrowUp") {
				event.preventDefault();
				setSamplePoint({ x: curr.x, y: Math.max(0, curr.y - step) });
			} else if (event.key === "ArrowDown") {
				event.preventDefault();
				setSamplePoint({ x: curr.x, y: Math.min(previewBuffer.height - 1, curr.y + step) });
			} else if (event.key === "Enter" || event.key === " ") {
				event.preventDefault();
				sampleAtPreviewCoord(curr.x, curr.y);
			}
		},
		[previewBuffer, sampleAtPreviewCoord, samplePoint]
	);

	const handleReset = useCallback(() => {
		if (suggestedColor) {
			setTargetColor(suggestedColor);
		}
		setIsManualColor(false);
		setSensitivity(SOLID_BG_DEFAULT_SENSITIVITY);
		setZoom(1);
		setViewMode("cutout");
		setApplyError(null);
	}, [suggestedColor]);

	const isFinalCurrent =
		finalState.status === "ready" && finalState.settingsKey === currentSettingsKey;
	const activeAnalysis = isFinalCurrent ? finalState.analysis : previewAnalysis;
	const canConfirm =
		!loadingSource &&
		!applying &&
		!loadError &&
		isFinalCurrent &&
		finalState.analysis.canApply;

	const warningBanner = useMemo(() => {
		if (applyError) return { severity: "error" as const, text: applyError };
		if (finalState.status === "error" && finalState.settingsKey === currentSettingsKey) {
			return { severity: "error" as const, text: finalState.error };
		}
		if (!activeAnalysis) return null;
		return buildWarningMessages(
			activeAnalysis.warnings,
			activeAnalysis.perimeter.agreement,
			activeAnalysis.removedCoverage,
			isFinalCurrent ? finalState.geometryErrorCode : undefined
		);
	}, [activeAnalysis, applyError, currentSettingsKey, finalState, isFinalCurrent]);

	const handleConfirm = useCallback(async () => {
		if (!canConfirm || finalState.status !== "ready" || !targetColor) return;
		const confirmedSeq = verifySeqRef.current;
		const confirmedAnalysis = finalState.analysis;
		setApplying(true);
		setApplyError(null);
		try {
			const blob = await encodeRgbaToLosslessPng(
				confirmedAnalysis.data,
				confirmedAnalysis.width,
				confirmedAnalysis.height
			);
			if (confirmedSeq !== verifySeqRef.current) {
				setApplying(false);
				return;
			}
			onConfirm({
				blob,
				width: confirmedAnalysis.width,
				height: confirmedAnalysis.height,
				targetColor,
				sensitivity,
				removedCoverage: confirmedAnalysis.removedCoverage,
			});
		} catch (reason) {
			setApplyError(
				reason instanceof Error
					? reason.message
					: "Không tạo được ảnh PNG đã tách nền. Hãy thử lại."
			);
			setApplying(false);
		}
	}, [canConfirm, finalState, onConfirm, sensitivity, targetColor]);

	const stageBackground =
		backdrop === "light"
			? "#f1f3f7"
			: backdrop === "dark"
				? "#14151b"
				: CHECKERBOARD_STYLE;

	const displaySize = useMemo(() => {
		if (!previewBuffer) return null;
		return computeSolidBgDisplaySize({
			stageWidth: stageSize.width,
			stageHeight: stageSize.height,
			imageWidth: previewBuffer.width,
			imageHeight: previewBuffer.height,
			zoom,
			paddingPx: 16,
		});
	}, [previewBuffer, stageSize.height, stageSize.width, zoom]);

	// Center scroll position initially whenever zoom changes (e.g. 1× -> 2×) while keeping full scroll bounds reachable
	useEffect(() => {
		if (!open || !stageNode || !displaySize) return;
		const rafId = window.requestAnimationFrame(() => {
			if (!stageNode) return;
			const maxLeft = Math.max(0, stageNode.scrollWidth - stageNode.clientWidth);
			const maxTop = Math.max(0, stageNode.scrollHeight - stageNode.clientHeight);
			stageNode.scrollLeft = Math.round(maxLeft / 2);
			stageNode.scrollTop = Math.round(maxTop / 2);
		});
		return () => window.cancelAnimationFrame(rafId);
	}, [displaySize, open, stageNode, zoom]);

	const removedPctLabel = activeAnalysis
		? `${Math.round(activeAnalysis.removedCoverage * 100)}%`
		: "—";

	return (
		<Dialog
			open={open}
			onClose={onClose}
			fullScreen={isMobile}
			maxWidth="md"
			fullWidth
			aria-labelledby="solid-bg-editor-title"
			PaperProps={{
				"data-solid-bg-editor": "true",
				sx: {
					bgcolor: "#181920",
					color: "#f4f5f8",
					border: isMobile ? "none" : "1px solid #323440",
					borderRadius: isMobile ? 0 : 2,
					display: "flex",
					flexDirection: "column",
					maxHeight: isMobile ? "100dvh" : "92vh",
					"& button": { textTransform: "none" },
					"& .MuiTypography-root": { textTransform: "none" },
				},
			}}
		>
			<DialogTitle
				id="solid-bg-editor-title"
				sx={{
					px: { xs: 1.5, sm: 2.25 },
					py: { xs: 1.25, sm: 1.5 },
					borderBottom: "1px solid #2b2d37",
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 1,
				}}
			>
				<Box>
					<Typography variant="subtitle1" fontWeight={700} sx={{ fontSize: { xs: 15, sm: 16.5 } }}>
						Tách nền màu đơn sắc
					</Typography>
					<Typography variant="caption" sx={{ color: "#b5b8c5", display: "block" }}>
						Chỉ tách nền nối từ biên ảnh · giữ nguyên chi tiết kín bên trong và ảnh gốc để hoàn tác.
					</Typography>
				</Box>
				<Button
					onClick={onClose}
					aria-label="Đóng trình tách nền"
					sx={{
						minWidth: 44,
						minHeight: 44,
						color: "#d4d6e0",
						fontWeight: 600,
					}}
				>
					Đóng
				</Button>
			</DialogTitle>

			<DialogContent
				sx={{
					px: { xs: 1.5, sm: 2.25 },
					py: { xs: 1.25, sm: 1.5 },
					display: "flex",
					flexDirection: "column",
					gap: 1.25,
					overflowY: "auto",
					flex: 1,
					minHeight: 0,
				}}
			>
				{/* Top preview controls: view mode, backdrop contrast, zoom */}
				<Stack
					direction="row"
					flexWrap="wrap"
					alignItems="center"
					justifyContent="space-between"
					gap={0.75}
				>
					<Stack direction="row" spacing={0.5} role="group" aria-label="Chế độ xem tách nền">
						{(
							[
								{ id: "cutout", label: "Sau tách" },
								{ id: "original", label: "Ảnh gốc" },
							] as const
						).map((mode) => (
							<Button
								key={mode.id}
								size="small"
								variant={viewMode === mode.id ? "contained" : "outlined"}
								aria-pressed={viewMode === mode.id}
								onClick={() => setViewMode(mode.id)}
								sx={{
									minHeight: { xs: 44, sm: 34 },
									px: 1.25,
									fontSize: 12,
									fontWeight: 600,
									bgcolor: viewMode === mode.id ? "#f47a28" : "transparent",
									color: viewMode === mode.id ? "#111217" : "#e2e4ec",
									borderColor: viewMode === mode.id ? "#f47a28" : "#4b4e5e",
									"&:hover": {
										bgcolor: viewMode === mode.id ? "#ff8a36" : "#262834",
									},
								}}
							>
								{mode.label}
							</Button>
						))}
					</Stack>

					<Stack direction="row" spacing={0.5} role="group" aria-label="Nền kiểm tra">
						{(
							[
								{ id: "checkerboard", label: "Kẻ ô" },
								{ id: "light", label: "Sáng" },
								{ id: "dark", label: "Tối" },
							] as const
						).map((item) => (
							<Button
								key={item.id}
								size="small"
								variant={backdrop === item.id ? "contained" : "outlined"}
								aria-pressed={backdrop === item.id}
								onClick={() => setBackdrop(item.id)}
								sx={{
									minHeight: { xs: 44, sm: 34 },
									minWidth: { xs: 44, sm: 52 },
									px: 1,
									fontSize: 12,
									fontWeight: 600,
									bgcolor: backdrop === item.id ? "#333645" : "transparent",
									color: "#f4f5f8",
									borderColor: backdrop === item.id ? "#f47a28" : "#4b4e5e",
								}}
							>
								{item.label}
							</Button>
						))}
					</Stack>

					<Stack direction="row" spacing={0.5} alignItems="center" role="group" aria-label="Phóng to kiểm tra">
						{([1, 2] as const).map((level) => (
							<Button
								key={level}
								size="small"
								variant={zoom === level ? "contained" : "outlined"}
								aria-pressed={zoom === level}
								onClick={() => setZoom(level)}
								sx={{
									minHeight: { xs: 44, sm: 34 },
									minWidth: 44,
									px: 1,
									fontSize: 12,
									fontWeight: 700,
									bgcolor: zoom === level ? "#333645" : "transparent",
									color: "#f4f5f8",
									borderColor: zoom === level ? "#f47a28" : "#4b4e5e",
								}}
							>
								{level}×
							</Button>
						))}
					</Stack>
				</Stack>

				{/* Interactive preview & eyedropper stage */}
				<Box
					ref={setStageNode}
					role="application"
					aria-label="Vùng xem trước và chấm màu nền. Bấm hoặc dùng phím mũi tên + Enter để chấm màu."
					tabIndex={0}
					onKeyDown={handleStageKeyDown}
					data-solid-bg-stage="true"
					data-solid-bg-backdrop={backdrop}
					data-solid-bg-zoom={zoom}
					sx={{
						position: "relative",
						width: "100%",
						height: { xs: "36vh", sm: 340 },
						minHeight: { xs: 220, sm: 280 },
						borderRadius: 1.5,
						border: "1px solid #353846",
						overflow: "auto",
						background: stageBackground,
						display: "flex",
						p: 1,
						outline: "none",
						"&:focus-visible": {
							outline: "2px solid #f47a28",
							outlineOffset: 2,
						},
					}}
				>
					{loadingSource ? (
						<Stack spacing={1} alignItems="center" sx={{ m: "auto" }}>
							<CircularProgress size={28} sx={{ color: "#f47a28" }} />
							<Typography variant="caption" sx={{ color: backdrop === "light" ? "#222" : "#eee" }}>
								Đang phân tích viền ảnh…
							</Typography>
						</Stack>
					) : loadError ? (
						<Alert severity="error" sx={{ maxWidth: 420, m: "auto" }}>
							{loadError}
						</Alert>
					) : (
						<Box
							data-solid-bg-canvas-frame="true"
							sx={{
								position: "relative",
								display: "block",
								flexShrink: 0,
								m: "auto",
								lineHeight: 0,
								width: displaySize ? `${displaySize.width}px` : "auto",
								height: displaySize ? `${displaySize.height}px` : "auto",
							}}
						>
							<canvas
								ref={previewCanvasRef}
								data-solid-bg-canvas="true"
								onPointerDown={handleCanvasPointerDown}
								style={{
									display: "block",
									width: "100%",
									height: "100%",
									cursor: "crosshair",
									touchAction: zoom > 1 ? "pan-x pan-y" : "manipulation",
								}}
							/>
							{samplePoint && previewBuffer && (
								<Box
									aria-hidden="true"
									sx={{
										position: "absolute",
										left: `${(samplePoint.x / previewBuffer.width) * 100}%`,
										top: `${(samplePoint.y / previewBuffer.height) * 100}%`,
										width: 14,
										height: 14,
										borderRadius: "50%",
										border: "2px solid #ffffff",
										boxShadow: "0 0 0 1.5px #111217",
										transform: "translate(-50%, -50%)",
										pointerEvents: "none",
									}}
								/>
							)}
						</Box>
					)}
				</Box>

				{/* Color swatch + Sensitivity slider + status */}
				<Stack
					spacing={1.25}
					sx={{
						p: 1.25,
						borderRadius: 1.5,
						bgcolor: "#21232c",
						border: "1px solid #303340",
					}}
				>
					<Stack
						direction={{ xs: "column", sm: "row" }}
						spacing={1.25}
						alignItems={{ xs: "stretch", sm: "center" }}
						justifyContent="space-between"
					>
						<Stack direction="row" spacing={1} alignItems="center">
							<Box
								data-solid-bg-swatch="true"
								aria-label={`Màu nền đang chọn ${targetColor ? rgbToHex(targetColor) : ""}`}
								sx={{
									width: 32,
									height: 32,
									borderRadius: 1,
									border: "2px solid #e2e4ec",
									bgcolor: targetColor ? rgbToHex(targetColor) : "transparent",
									flexShrink: 0,
								}}
							/>
							<Box>
								<Typography variant="body2" fontWeight={700} sx={{ fontSize: 13 }}>
									{isManualColor ? "Màu đã chấm" : "Màu viền gợi ý"}:{" "}
									<Box component="span" sx={{ fontFamily: "monospace", color: "#ffbe8c" }}>
										{targetColor ? rgbToHex(targetColor) : "—"}
									</Box>
								</Typography>
								<Typography variant="caption" sx={{ color: "#b5b8c5", display: "block" }}>
									Chạm trực tiếp vào ảnh để đổi màu tham chiếu (luôn chỉ tách từ biên).
								</Typography>
							</Box>
						</Stack>

						<Typography
							variant="caption"
							role="status"
							data-solid-bg-coverage="true"
							sx={{ color: "#d5d7e0", fontWeight: 600, whiteSpace: "nowrap" }}
						>
							{finalState.status === "verifying"
								? "Đang kiểm tra ở độ phân giải gốc…"
								: `Đã tách: ${removedPctLabel}${
										isFinalCurrent && finalState.geometry
											? " · Đường cắt hợp lệ"
											: ""
								  }`}
						</Typography>
					</Stack>

					<Box sx={{ px: 0.5 }}>
						<Stack direction="row" justifyContent="space-between" alignItems="center">
							<Typography
								component="label"
								htmlFor="solid-bg-sensitivity-slider"
								variant="body2"
								fontWeight={600}
								sx={{ fontSize: 13 }}
							>
								Độ nhạy
							</Typography>
							<Typography
								variant="body2"
								fontWeight={700}
								data-solid-bg-sensitivity-value="true"
								sx={{ color: "#ffbe8c", fontVariantNumeric: "tabular-nums" }}
							>
								{sensitivity}
							</Typography>
						</Stack>
						<Slider
							id="solid-bg-sensitivity-slider"
							aria-label="Độ nhạy"
							min={SOLID_BG_MIN_SENSITIVITY}
							max={SOLID_BG_MAX_SENSITIVITY}
							step={1}
							value={sensitivity}
							onChange={(_, value) => {
								const next = Array.isArray(value) ? value[0] : value;
								setSensitivity(clampSensitivity(next));
							}}
							sx={{
								color: "#f47a28",
								py: { xs: 1.5, sm: 1 },
								"& .MuiSlider-thumb": {
									width: 22,
									height: 22,
								},
							}}
						/>
					</Box>
				</Stack>

				{warningBanner && (
					<Alert
						severity={warningBanner.severity}
						variant="filled"
						data-solid-bg-warning="true"
						sx={{
							py: 0.5,
							fontSize: 12.5,
							"& .MuiAlert-message": { py: 0.25 },
						}}
					>
						{warningBanner.text}
					</Alert>
				)}
			</DialogContent>

			<DialogActions
				sx={{
					px: { xs: 1.5, sm: 2.25 },
					py: { xs: 1.25, sm: 1.5 },
					borderTop: "1px solid #2b2d37",
					flexDirection: { xs: "column-reverse", sm: "row" },
					justifyContent: "space-between",
					gap: 1,
					"& > :not(style) ~ :not(style)": { ml: { xs: 0, sm: 1 } },
				}}
			>
				<Stack
					direction={{ xs: "column", sm: "row" }}
					spacing={0.75}
					sx={{ width: { xs: "100%", sm: "auto" } }}
				>
					<Button
						variant="outlined"
						onClick={onKeepBackgroundInFrame}
						sx={{
							minHeight: 44,
							borderColor: "#5c5f6e",
							color: "#f4f5f8",
							fontWeight: 600,
							width: { xs: "100%", sm: "auto" },
							"&:hover": { borderColor: "#f47a28", bgcolor: "#262834" },
						}}
					>
						Giữ nền trong khung
					</Button>
					<Stack direction="row" spacing={0.75} sx={{ width: { xs: "100%", sm: "auto" } }}>
						<Button
							variant="outlined"
							onClick={handleReset}
							disabled={loadingSource || applying}
							sx={{
								minHeight: 44,
								flex: { xs: 1, sm: "none" },
								borderColor: "#4b4e5e",
								color: "#d4d6e0",
								fontWeight: 600,
							}}
						>
							Đặt lại
						</Button>
						<Button
							variant="outlined"
							onClick={onClose}
							disabled={applying}
							sx={{
								minHeight: 44,
								flex: { xs: 1, sm: "none" },
								borderColor: "#4b4e5e",
								color: "#d4d6e0",
								fontWeight: 600,
							}}
						>
							Huỷ
						</Button>
					</Stack>
				</Stack>

				<Button
					variant="contained"
					disabled={!canConfirm}
					onClick={() => void handleConfirm()}
					data-solid-bg-confirm="true"
					sx={{
						minHeight: 44,
						px: 2.5,
						width: { xs: "100%", sm: "auto" },
						bgcolor: "#f47a28",
						color: "#111217",
						fontWeight: 700,
						"&:hover": { bgcolor: "#ff8a36" },
						"&.Mui-disabled": {
							bgcolor: "#383a47",
							color: "#9a9dab",
						},
					}}
				>
					{applying
						? "Đang áp dụng…"
						: finalState.status === "verifying"
							? "Đang kiểm tra…"
							: "Dùng ảnh này"}
				</Button>
			</DialogActions>
		</Dialog>
	);
}
