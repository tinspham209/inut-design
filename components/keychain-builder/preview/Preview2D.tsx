import { useCallback, useEffect, useRef, useState } from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import { FRAMES, RINGS } from "@/data/keychain/catalog";
import type { KeychainAction, KeychainConfig } from "../types";
import { loadFrameSvg, type FrameSvgData } from "../geometry/frameSvg";
import { loadSanityImage } from "../image/loadSanityImage";
import { renderKeychain2d, type ConnectorAssets } from "../render/render2d";
import type { DieCutStatus } from "../hooks/useDieCutGeometry";
import type { DieCutErrorCode } from "../geometry/dieCut";
import { getFaceImageUrl } from "../image/imageFace";
import { isRetryableDieCutError } from "../image/inputSelection";
import { PreviewToolbar } from "./PreviewToolbar";
import { PreviewBackdropControl } from "./PreviewBackdropControl";
import { getStageBackdropPalette, type StageBackdropId } from "./stageView";
import { TechnicalOverlayCanvas } from "../inspection/TechnicalOverlayCanvas";
import type { TechnicalOverlayLayers } from "../inspection/overlay2d";
import type { ComputedWhiteMaskBundle } from "../inspection/whiteMask";

export type Preview2DTechnicalOverlay = {
	enabled: boolean;
	layers: TechnicalOverlayLayers;
	whiteMask?: ComputedWhiteMaskBundle | null;
};

type Props = {
	config: KeychainConfig;
	view: "front" | "back";
	backdrop?: StageBackdropId;
	onBackdropChange?: (backdrop: StageBackdropId) => void;
	showBackdropControl?: boolean;
	delegateRecoveryActions?: boolean;
	isDemoSample?: boolean;
	webglFallbackReason?: string | null;
	onRetry3D?: () => void;
	dispatch: (action: KeychainAction) => void;
	on3D?: () => void;
	onNotify?: (message: string) => void;
	frameOverride?: FrameSvgData;
	geometryStatus?: DieCutStatus;
	geometryError?: string;
	geometryErrorCode?: DieCutErrorCode;
	onRetryDieCut?: () => void;
	onReplaceFrontImage?: () => void;
	onOpenSmartCrop?: () => void;
	onOpenSolidBg?: () => void;
	technicalOverlay?: Preview2DTechnicalOverlay;
};
const demoImages = new Map<string, Promise<HTMLImageElement>>();
function loadDemoImage(src: string) {
	let pending = demoImages.get(src);
	if (!pending) {
		pending = new Promise((resolve, reject) => {
			const image = new Image();
			image.onload = () => resolve(image);
			image.onerror = () => reject(new Error("Không tải được hình móc demo"));
			image.src = src;
		});
		demoImages.set(src, pending);
	}
	return pending;
}
export function Preview2D({
	config,
	view,
	backdrop = "dark",
	onBackdropChange,
	showBackdropControl = false,
	delegateRecoveryActions = false,
	isDemoSample = false,
	webglFallbackReason = null,
	onRetry3D,
	dispatch,
	on3D,
	onNotify,
	frameOverride,
	geometryStatus,
	geometryError,
	geometryErrorCode,
	onRetryDieCut,
	onReplaceFrontImage,
	onOpenSmartCrop,
	onOpenSolidBg,
	technicalOverlay,
}: Props) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const stageRef = useRef<HTMLDivElement>(null);
	const dragRef = useRef<{ x: number; y: number } | null>(null);
	const [frame, setFrame] = useState<FrameSvgData | null>(null);
	const [ringMetrics, setRingMetrics] = useState<{
		width: number;
		height: number;
		hasConnectors?: boolean;
	}>();
	const [error, setError] = useState<string | null>(null);
	const [fullScreen, setFullScreen] = useState(false);
	const [keychainZoom, setKeychainZoom] = useState(1);
	const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
	const frameId = config.shape.type === "frame" ? config.shape.frameId : "heart";
	const frameRecord = FRAMES.find((record) => record.id === frameId);
	useEffect(() => {
		const stage = stageRef.current;
		if (!stage || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(([entry]) => {
			const { width, height } = entry.contentRect;
			setStageSize((current) =>
				current.width === width && current.height === height ? current : { width, height }
			);
		});
		observer.observe(stage);
		return () => observer.disconnect();
	}, []);
	useEffect(() => {
		setKeychainZoom(1);
	}, [stageSize.width, stageSize.height]);

	useEffect(() => {
		let active = true;
		if (config.shape.type === "die-cut") {
			setFrame(frameOverride || null);
			return;
		}
		if (!frameRecord) return;
		void loadFrameSvg(frameRecord.src)
			.then((result) => {
				if (active) {
					setFrame(result);
					setError(null);
				}
			})
			.catch((reason) => {
				if (active) setError(reason instanceof Error ? reason.message : "Không tải được khung");
			});
		return () => {
			active = false;
		};
	}, [frameRecord, config.shape.type, frameOverride]);

	useEffect(() => {
		let active = true;
		const canvas = canvasRef.current;
		if (!canvas || !frame) return;
		const width = Math.max(1, canvas.clientWidth || stageSize.width);
		const height = Math.max(1, canvas.clientHeight || stageSize.height);
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		const url = getFaceImageUrl(
			view === "back" && config.backMode === "custom" ? config.backCustom : config.front
		);
		const load = url ? loadSanityImage(url) : Promise.resolve(undefined);
		const ringSrc = RINGS.find((item) => item.id === config.ringId)?.src;
		const ring = ringSrc
			? loadDemoImage(ringSrc)
			: Promise.reject(new Error("Không tìm thấy móc demo"));
		const connectorAssets =
			config.ringId === "ring-01"
				? Promise.all(
						[
							"keychain_01_f",
							"keychain_01_b",
							"keychain_02_f",
							"keychain_02_b",
							"keychain_03_f",
							"keychain_03_b",
							"keychain_tail_f",
							"keychain_tail_b",
						].map((name) => loadDemoImage(`/keychain/connectors/${name}.png`))
				  ).then(
						([
							ring1Front,
							ring1Back,
							ring2Front,
							ring2Back,
							ring3Front,
							ring3Back,
							tailFront,
							tailBack,
						]) =>
							({
								ring1Front,
								ring1Back,
								ring2Front,
								ring2Back,
								ring3Front,
								ring3Back,
								tailFront,
								tailBack,
							} as ConnectorAssets)
				  )
				: Promise.resolve(undefined);
		void Promise.all([load, ring, connectorAssets])
			.then(([image, ringImage, connectors]) => {
				if (active) {
					setRingMetrics(
						ringImage
							? {
									width: ringImage.width,
									height: ringImage.height,
									hasConnectors: Boolean(connectors),
							  }
							: undefined
					);
					return renderKeychain2d(canvas, frame, config, image, view, ringImage, connectors);
				}
			})
			.catch((reason) => {
				if (active)
					setError(reason instanceof Error ? reason.message : "Không thể dựng bản xem trước");
			});
		return () => {
			active = false;
		};
	}, [frame, config, view, stageSize]);
	useEffect(() => {
		if (error) onNotify?.(error);
	}, [error, onNotify]);

	const isCustomBackView = view === "back" && config.backMode === "custom";
	const isDieCutFrontLocked = config.shape.type === "die-cut" && !isCustomBackView;
	const dieCutLockReason =
		"Cắt theo ảnh tự khớp toàn bộ ảnh mặt trước; hãy dùng phóng to góc nhìn hoặc đổi cỡ móc khóa.";

	const updatePan = useCallback(
		(dx: number, dy: number) => {
			if (isDieCutFrontLocked) return;
			const face = isCustomBackView ? "backCustom" : "front";
			const value = face === "backCustom" ? config.backCustom : config.front;
			if (!value) return;
			const canvas = canvasRef.current;
			const width = canvas?.clientWidth || 1;
			const framePixels = Number(canvas?.dataset.frameMaxSize) || width;
			const deltaMm = (config.sizeCm * 10) / (framePixels * keychainZoom);
			dispatch({
				type: "set-face",
				face,
				value: {
					...value,
					transform: {
						...value.transform,
						xMm: value.transform.xMm + dx * deltaMm,
						yMm: value.transform.yMm + dy * deltaMm,
					},
				},
			});
		},
		[config, dispatch, isCustomBackView, isDieCutFrontLocked, keychainZoom]
	);

	const updateTransform = (
		update: (transform: typeof config.front.transform) => typeof config.front.transform
	) => {
		const face = view === "back" && config.backMode === "custom" ? "backCustom" : "front";
		const value = face === "backCustom" ? config.backCustom : config.front;
		if (value)
			dispatch({ type: "set-face", face, value: { ...value, transform: update(value.transform) } });
	};
	const palette = getStageBackdropPalette(backdrop);
	const artworkLabel =
		view === "back" && config.backMode === "custom" ? "ảnh mặt sau" : "ảnh mặt trước";
	const updateArtworkRotation = () => updateTransform((transform) => ({ ...transform, rotation: (transform.rotation + 90) % 360 }));
	const updateArtworkFlip = () => updateTransform((transform) => ({ ...transform, flipX: !transform.flipX }));
	const zoomArtworkOut = () => {
		if (isDieCutFrontLocked) return;
		updateTransform((transform) => ({ ...transform, scale: Math.max(0.25, transform.scale / 1.1) }));
	};
	const zoomArtworkIn = () => {
		if (isDieCutFrontLocked) return;
		updateTransform((transform) => ({ ...transform, scale: Math.min(12, transform.scale * 1.1) }));
	};
	const resetArtwork = () => updateTransform(() => ({ xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false }));
	return (
		<Stack
			spacing={0.35}
			sx={{
				width: "100%",
				height: "100%",
				flex: 1,
				minHeight: 0,
				minWidth: 0,
				...(fullScreen
					? {
							position: "fixed",
							zIndex: 1400,
							inset: 0,
							p: { xs: 0.75, md: 1.5 },
							bgcolor: "#15161b",
							overflow: "auto",
					  }
					: {}),
			}}
		>
			<Stack
				className="keychain-preview-header"
				direction="row"
				spacing={0.5}
				alignItems="center"
				justifyContent="space-between"
				flexWrap="nowrap"
				sx={{
					height: { xs: 44, md: 34 },
					minHeight: { xs: 44, md: 34 },
					flex: { xs: "0 0 44px", md: "0 0 34px" },
					minWidth: 0,
					overflowX: "auto",
					overflowY: "hidden",
					scrollbarWidth: "none",
					"&::-webkit-scrollbar": { display: "none" },
					"&& .MuiButton-root": {
						height: { xs: 44, md: 30 },
						minHeight: { xs: 44, md: 30 },
						minWidth: { xs: 44, md: 36 },
						py: 0,
						flexShrink: 0,
						textTransform: "none",
						"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 1 },
					},
				}}
			>
				<Stack
					role="group"
					aria-label="Chọn mặt xem"
					direction="row"
					spacing={0.25}
					flexShrink={0}
					sx={{
						p: 0.2,
						bgcolor: "#22232a",
						border: "1px solid #36373e",
						borderRadius: 1.5,
					}}
				>
					{(["front", "back"] as const).map((face) => (
						<Button
							key={face}
							size="small"
							aria-pressed={view === face}
							variant={view === face ? "contained" : "text"}
							onClick={() => dispatch({ type: "set-view", view: face })}
							sx={{
								minWidth: { xs: 44, md: 68 },
								px: { xs: 1.1, md: 1.2 },
								fontSize: { xs: 12.5, md: 12 },
								fontWeight: view === face ? 750 : 600,
								whiteSpace: "nowrap",
								lineHeight: 1,
								borderRadius: 1.15,
								bgcolor: view === face ? "#f47a28" : "transparent",
								color: view === face ? "#101116" : "#e8e9f0",
								boxShadow: "none",
								"&:hover": { bgcolor: view === face ? "#ff8a36" : "#303139", boxShadow: "none" },
							}}
						>
							{face === "front" ? "Mặt trước" : "Mặt sau"}
						</Button>
					))}
				</Stack>
				<Stack direction="row" spacing={0.4} alignItems="center" flexShrink={0}>
					{showBackdropControl && (
						<PreviewBackdropControl backdrop={backdrop} onChange={onBackdropChange} />
					)}
					<Stack
						role="group"
						aria-label="Chế độ xem"
						direction="row"
						spacing={0.25}
						flexShrink={0}
						sx={{
							p: 0.2,
							bgcolor: "#22232a",
							border: "1px solid #36373e",
							borderRadius: 1.5,
						}}
					>
						<Button
							size="small"
							variant="contained"
							aria-current="true"
							sx={{
								bgcolor: "#f47a28",
								color: "#101116",
								fontWeight: 750,
								borderRadius: 1.15,
								px: { xs: 1, md: 0.9 },
								fontSize: { xs: 12.5, md: 12 },
								boxShadow: "none",
								"&:hover": { bgcolor: "#ff8a36", boxShadow: "none" },
							}}
						>
							2D
						</Button>
						{on3D && (
							<Button
								size="small"
								onClick={on3D}
								aria-label="Xem 3D"
								sx={{
									color: "#e8e9f0",
									fontWeight: 600,
									borderRadius: 1.15,
									px: { xs: 1, md: 0.9 },
									fontSize: { xs: 12.5, md: 12 },
									"&:hover": { bgcolor: "#303139" },
								}}
							>
								3D
							</Button>
						)}
					</Stack>
				</Stack>
			</Stack>
			<Stack
				direction={{ xs: "column", md: "row" }}
				spacing={{ xs: 0.35, md: 0.4 }}
				alignItems="stretch"
				sx={{ minHeight: 0, flex: 1, minWidth: 0 }}
			>
				<PreviewToolbar
					artworkLabel={artworkLabel}
					fullScreen={fullScreen}
					artworkZoomDisabled={isDieCutFrontLocked}
					artworkZoomDisabledReason={dieCutLockReason}
					onArtworkRotate={updateArtworkRotation}
					onArtworkFlip={updateArtworkFlip}
					onArtworkZoomOut={zoomArtworkOut}
					onArtworkZoomIn={zoomArtworkIn}
					onArtworkReset={resetArtwork}
					onViewZoomOut={() => setKeychainZoom((zoom) => Math.max(0.5, zoom / 1.1))}
					onViewZoomIn={() => setKeychainZoom((zoom) => Math.min(2.5, zoom * 1.1))}
					onViewReset={() => setKeychainZoom(1)}
					onFullScreenToggle={() => setFullScreen((current) => !current)}
				/>
				<Box
					ref={stageRef}
					data-stage-backdrop={palette.id}
					sx={{
						display: "grid",
						flex: 1,
						placeItems: "center",
						minWidth: 0,
						minHeight: 0,
						height: "100%",
						overflow: "hidden",
						position: "relative",
						border: `1px solid ${palette.borderColor}`,
						borderRadius: 1.5,
						bgcolor: palette.surfaceBg,
						backgroundImage: `linear-gradient(${palette.gridColor} 1px, transparent 1px), linear-gradient(90deg, ${palette.gridColor} 1px, transparent 1px)`,
						backgroundSize: "24px 24px",
					}}
				>
					{config.shape.type === "die-cut" && !frameOverride ? (
						<Box
							data-diecut-recovery-stage="true"
							sx={{
								position: "relative",
								width: "100%",
								height: "100%",
								display: "flex",
								flexDirection: "column",
								alignItems: "center",
								justifyContent: "center",
								p: 1.5,
								gap: 1.25,
								minHeight: 0,
							}}
						>
							{getFaceImageUrl(config.front) && (
								<Box
									component="img"
									data-diecut-fallback-artwork="true"
									src={getFaceImageUrl(config.front)}
									alt="Ảnh mặt trước đang hiển thị"
									sx={{
										flex: "1 1 auto",
										minHeight: 0,
										maxWidth: "88%",
										maxHeight: delegateRecoveryActions ? "82%" : "58%",
										objectFit: "contain",
										borderRadius: 1,
									}}
								/>
							)}
							{delegateRecoveryActions ? (
								<Box
									data-diecut-stage-context="true"
									sx={{
										px: 1.25,
										py: 0.45,
										borderRadius: 999,
										bgcolor: palette.chipBg,
										border: `1px solid ${palette.chipBorder}`,
									}}
								>
									<Typography
										variant="caption"
										fontWeight={600}
										sx={{ color: palette.statusText, fontSize: 11.5 }}
									>
										Ảnh gốc · Mặt trước
									</Typography>
								</Box>
							) : (
								<Stack
									spacing={1}
									alignItems="center"
									sx={{
										px: 1.75,
										py: 1.25,
										maxWidth: 420,
										width: "100%",
										borderRadius: 1.5,
										bgcolor: palette.chipBg,
										border: `1px solid ${palette.chipBorder}`,
									}}
								>
									<Typography
										variant="caption"
										fontWeight={700}
										sx={{ color: palette.statusText, letterSpacing: 0.2 }}
									>
										Mặt trước ·{" "}
										{geometryStatus === "error"
											? "Cần xử lý đường cắt"
											: geometryStatus === "processing"
												? "Đang tạo đường cắt…"
												: "Chưa có đường cắt"}
									</Typography>
									<Typography
										role={geometryStatus === "error" ? "alert" : "status"}
										variant="body2"
										sx={{
											textAlign: "center",
											color:
												geometryStatus === "error" ? palette.chipErrorText : palette.statusText,
											fontSize: 12.5,
											lineHeight: 1.4,
										}}
									>
										{geometryStatus === "error" && geometryErrorCode === "DISCONNECTED_COMPONENTS"
											? "Có chi tiết nằm xa hình chính"
											: geometryError ||
												(geometryStatus === "processing"
													? "Đang phân tích viền ảnh mặt trước…"
													: "Chọn ảnh mặt trước để tạo đường cắt.")}
									</Typography>
									{geometryStatus === "error" && Boolean(config.front.url) && (
										<Stack direction="row" spacing={0.75} flexWrap="wrap" justifyContent="center" useFlexGap>
											{onOpenSmartCrop && geometryErrorCode === "DISCONNECTED_COMPONENTS" && (
												<Button
													size="small"
													variant="contained"
													onClick={onOpenSmartCrop}
													sx={{
														minHeight: { xs: 44, md: 32 },
														bgcolor: "#f47a28",
														color: "#111217",
														fontWeight: 700,
														textTransform: "none",
														"&:hover": { bgcolor: "#ff8a36" },
													}}
												>
													Chọn vùng cắt
												</Button>
											)}
											{onOpenSolidBg && geometryErrorCode === "SOURCE_REMOVAL_FAILED" && (
												<Button
													size="small"
													variant="contained"
													onClick={onOpenSolidBg}
													data-open-solid-bg-stage="true"
													sx={{
														minHeight: { xs: 44, md: 32 },
														bgcolor: "#f47a28",
														color: "#111217",
														fontWeight: 700,
														textTransform: "none",
														"&:hover": { bgcolor: "#ff8a36" },
													}}
												>
													Tách nền
												</Button>
											)}
											{onRetryDieCut &&
												isRetryableDieCutError(geometryErrorCode) &&
												!(onOpenSolidBg && geometryErrorCode === "SOURCE_REMOVAL_FAILED") && (
												<Button
													size="small"
													variant="contained"
													onClick={onRetryDieCut}
													sx={{
														minHeight: { xs: 44, md: 32 },
														bgcolor: "#f47a28",
														color: "#111217",
														fontWeight: 700,
														textTransform: "none",
														"&:hover": { bgcolor: "#ff8a36" },
													}}
												>
													Thử lại
												</Button>
											)}
											<Button
												size="small"
												variant="contained"
												onClick={() => dispatch({ type: "select-frame", frameId: "heart" })}
												sx={{
													minHeight: { xs: 44, md: 32 },
													bgcolor: "#2d303b",
													color: "#ffffff",
													border: "1px solid #5c5f6e",
													fontWeight: 600,
													textTransform: "none",
													"&:hover": { bgcolor: "#3a3e4c" },
												}}
											>
												{geometryErrorCode === "SOURCE_REMOVAL_FAILED"
													? "Giữ nền trong khung"
													: "Dùng khung có sẵn"}
											</Button>
											{onReplaceFrontImage && (
												<Button
													size="small"
													variant="outlined"
													onClick={onReplaceFrontImage}
													sx={{
														minHeight: { xs: 44, md: 32 },
														borderColor: "#75788a",
														color: palette.statusText,
														fontWeight: 600,
														textTransform: "none",
													}}
												>
													Chọn ảnh khác
												</Button>
											)}
										</Stack>
									)}
								</Stack>
							)}
						</Box>
					) : (
						<Box
							sx={{
								position: "relative",
								width: "100%",
								height: "100%",
								minWidth: 0,
								minHeight: 0,
								overflow: "hidden",
							}}
						>
							<canvas
								ref={canvasRef}
								aria-label={`Bản xem trước mặt ${view === "front" ? "trước" : "sau"}`}
								tabIndex={0}
								onPointerDown={(event) => {
									if (isDieCutFrontLocked) return;
									event.currentTarget.setPointerCapture(event.pointerId);
									dragRef.current = { x: event.clientX, y: event.clientY };
								}}
								onPointerMove={(event) => {
									if (isDieCutFrontLocked || !dragRef.current) return;
									const dx = event.clientX - dragRef.current.x;
									const dy = event.clientY - dragRef.current.y;
									dragRef.current = { x: event.clientX, y: event.clientY };
									updatePan(dx, dy);
								}}
								onPointerUp={() => {
									dragRef.current = null;
								}}
								onPointerCancel={() => {
									dragRef.current = null;
								}}
								onKeyDown={(event) => {
									if (isDieCutFrontLocked) return;
									const step = event.shiftKey ? 5 : 1;
									if (event.key === "ArrowLeft") updatePan(-step, 0);
									if (event.key === "ArrowRight") updatePan(step, 0);
									if (event.key === "ArrowUp") updatePan(0, -step);
									if (event.key === "ArrowDown") updatePan(0, step);
								}}
								style={{
									position: "absolute",
									inset: 0,
									width: "100%",
									height: "100%",
									maxHeight: "100%",
									display: "block",
									touchAction: "none",
									cursor: isDieCutFrontLocked ? "default" : "grab",
									outline: "none",
									transform: `scale(${keychainZoom})`,
									transformOrigin: "center",
									transition: "transform 140ms ease-out",
								}}
							/>
							{technicalOverlay?.enabled && frame && (
								<TechnicalOverlayCanvas
									frame={frame}
									config={config}
									view={view}
									stageWidth={stageSize.width}
									stageHeight={stageSize.height}
									keychainZoom={keychainZoom}
									ringMetrics={ringMetrics}
									layers={technicalOverlay.layers}
									whiteMask={technicalOverlay.whiteMask}
									isDemoSample={isDemoSample}
									hasEmptyOverlay={false}
								/>
							)}
							{isDemoSample && !webglFallbackReason && (
								<Stack
									data-demo-sample-banner="true"
									direction="row"
									spacing={0.75}
									alignItems="center"
									sx={{
										position: "absolute",
										left: "50%",
										bottom: 10,
										transform: "translateX(-50%)",
										maxWidth: "calc(100% - 20px)",
										px: 1.25,
										py: 0.5,
										borderRadius: 999,
										bgcolor: palette.chipBg,
										border: `1px solid ${palette.chipBorder}`,
										pointerEvents: "none",
									}}
								>
									<Box
										component="span"
										sx={{
											px: 0.7,
											py: 0.15,
											borderRadius: 999,
											bgcolor: "#f47a28",
											color: "#101116",
											fontSize: 11,
											fontWeight: 750,
											whiteSpace: "nowrap",
										}}
									>
										Ảnh mẫu
									</Box>
									<Typography
										variant="caption"
										noWrap
										sx={{ color: palette.statusText, fontSize: 11.5, fontWeight: 500 }}
									>
										Kéo thả hoặc dán ảnh của bạn
									</Typography>
								</Stack>
							)}
							{webglFallbackReason && (
								<Stack
									role="alert"
									data-webgl-fallback-banner="true"
									direction={{ xs: "column", sm: "row" }}
									spacing={0.75}
									alignItems="center"
									justifyContent="space-between"
									sx={{
										position: "absolute",
										left: 10,
										right: 10,
										bottom: 10,
										px: 1.25,
										py: 0.85,
										borderRadius: 1.75,
										bgcolor: palette.chipBg,
										border: `1px solid ${palette.chipBorder}`,
									}}
								>
									<Typography
										data-fallback-error-text="true"
										variant="caption"
										sx={{ color: palette.chipErrorText, fontSize: 12, fontWeight: 600 }}
									>
										{webglFallbackReason}
									</Typography>
									{onRetry3D && (
										<Button
											size="small"
											variant="contained"
											data-retry-3d-button="true"
											onClick={onRetry3D}
											sx={{
												minHeight: { xs: 44, md: 32 },
												px: 1.5,
												bgcolor: "#f47a28",
												color: "#101116",
												fontWeight: 750,
												whiteSpace: "nowrap",
												textTransform: "none",
												flexShrink: 0,
												"&:hover": { bgcolor: "#ff8a36" },
												"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
											}}
										>
											Thử lại 3D
										</Button>
									)}
								</Stack>
							)}
						</Box>
					)}
				</Box>
			</Stack>
			{isDieCutFrontLocked && (
				<Typography
					variant="caption"
					role="note"
					data-diecut-front-lock-hint="true"
					sx={{
						flexShrink: 0,
						px: 0.5,
						color: "#8e909c",
						fontSize: 10,
						lineHeight: 1.25,
						textAlign: "center",
					}}
				>
					Khóa kéo/phóng ảnh mặt trước để khớp viền · Vẫn xoay, lật &amp; phóng góc nhìn
				</Typography>
			)}
		</Stack>
	);
}
