import { useCallback, useEffect, useRef, useState } from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import { FRAMES, RINGS } from "@/data/keychain/catalog";
import type { KeychainAction, KeychainConfig } from "../types";
import { loadFrameSvg, type FrameSvgData } from "../geometry/frameSvg";
import { loadSanityImage } from "../image/loadSanityImage";
import { renderKeychain2d, type ConnectorAssets } from "../render/render2d";
import type { DieCutStatus } from "../hooks/useDieCutGeometry";
import { getFaceImageUrl } from "../image/imageFace";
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
	dispatch: (action: KeychainAction) => void;
	on3D?: () => void;
	onNotify?: (message: string) => void;
	frameOverride?: FrameSvgData;
	geometryStatus?: DieCutStatus;
	geometryError?: string;
	isDemoSample?: boolean;
	onPickFrontImage?: () => void;
	onTrySample?: () => void;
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
	dispatch,
	on3D,
	onNotify,
	frameOverride,
	geometryStatus,
	geometryError,
	isDemoSample = false,
	onPickFrontImage,
	onTrySample,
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

	const updatePan = useCallback(
		(dx: number, dy: number) => {
			const face = view === "back" && config.backMode === "custom" ? "backCustom" : "front";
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
		[config, dispatch, keychainZoom, view]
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
	const zoomArtworkOut = () => updateTransform((transform) => ({ ...transform, scale: Math.max(0.25, transform.scale / 1.1) }));
	const zoomArtworkIn = () => updateTransform((transform) => ({ ...transform, scale: Math.min(12, transform.scale * 1.1) }));
	const resetArtwork = () => updateTransform(() => ({ xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false }));
	return (
		<Stack
			spacing={0.5}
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
							p: { xs: 1, md: 2 },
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
						height: { xs: 44, md: 28 },
						minHeight: { xs: 44, md: 28 },
						minWidth: { xs: 44, md: 32 },
						py: 0,
						flexShrink: 0,
					},
				}}
			>
				<Box sx={{ position: "relative", flex: "1 1 auto", minWidth: 0, display: "flex", alignItems: "center" }}>
					<Stack
						direction="row"
						spacing={0.5}
						alignItems="center"
						flexWrap="nowrap"
						sx={{
							flex: "1 1 auto",
							minWidth: 0,
							pr: { xs: 2, md: 0 },
							justifyContent: { xs: "flex-start", md: "space-between" },
							overflowX: "auto",
							overflowY: "hidden",
							scrollbarWidth: "none",
							"&::-webkit-scrollbar": { display: "none" },
						}}
					>
						<Stack
							role="group"
							aria-label="Chọn mặt xem"
							direction="row"
							spacing={0.25}
							flexShrink={0}
							sx={{
								p: 0,
								bgcolor: "#22232a",
								border: "1px solid #36373e",
								borderRadius: 1.25,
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
										minWidth: { xs: 44, md: 0 },
										px: { xs: 1, md: 1 },
										fontSize: { xs: 12, md: 12 },
										whiteSpace: "nowrap",
										lineHeight: 1,
										borderRadius: "9px",
										bgcolor: view === face ? "#f47a28" : "transparent",
										color: "white",
										"&:hover": { bgcolor: view === face ? "#ff8a36" : "#303139" },
									}}
								>
									{face === "front" ? "Mặt trước" : "Mặt sau"}
								</Button>
							))}
						</Stack>
						<PreviewBackdropControl backdrop={backdrop} onChange={onBackdropChange} />
						<Box sx={{ display: { xs: "none", md: "block" }, flexShrink: 0, width: 0 }} />
					</Stack>
					<Box
						aria-hidden="true"
						sx={{
							display: { xs: "block", md: "none" },
							position: "absolute",
							top: 0,
							right: 0,
							bottom: 0,
							width: 20,
							pointerEvents: "none",
							background: "linear-gradient(to left, #191a20 15%, rgba(25, 26, 32, 0))",
						}}
					/>
				</Box>
				<Stack role="group" aria-label="Chế độ xem" direction="row" spacing={0.25} flexShrink={0}>
					<Button
						size="small"
						variant="outlined"
						aria-current="true"
						sx={{ color: "#c5c6ce", borderColor: "#45464e", borderRadius: "10px", px: { xs: 1, md: 0.75 } }}
					>
						2D
					</Button>
					{on3D && (
						<Button
							size="small"
							onClick={on3D}
							aria-label="Xem 3D"
							sx={{ color: "#c5c6ce", borderRadius: "10px", px: { xs: 1, md: 0.75 } }}
						>
							3D
						</Button>
					)}
				</Stack>
			</Stack>
			<Stack
				direction={{ xs: "column", md: "row" }}
				spacing={{ xs: 0.5, md: 0.5 }}
				alignItems="stretch"
				sx={{ minHeight: 0, flex: 1, minWidth: 0 }}
			>
				<PreviewToolbar
					artworkLabel={artworkLabel}
					fullScreen={fullScreen}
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
						<Typography
							role="status"
							sx={{
								px: 2,
								textAlign: "center",
								color: geometryStatus === "error" ? palette.errorText : palette.statusText,
							}}
						>
							{geometryError ||
								(geometryStatus === "processing"
									? "Đang tạo đường cắt…"
									: "Chọn ảnh mặt trước để tạo đường cắt.")}
						</Typography>
					) : (
						<Box
							sx={{
								position: "relative",
								width: "100%",
								height: "100%",
								minWidth: 0,
								minHeight: 0,
								maxWidth: { xs: 520, md: 440 },
								mx: "auto",
								overflow: "hidden",
							}}
						>
							<canvas
								ref={canvasRef}
								aria-label={`Bản xem trước mặt ${view === "front" ? "trước" : "sau"}`}
								tabIndex={0}
								onPointerDown={(event) => {
									event.currentTarget.setPointerCapture(event.pointerId);
									dragRef.current = { x: event.clientX, y: event.clientY };
								}}
								onPointerMove={(event) => {
									if (!dragRef.current) return;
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
									cursor: "grab",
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
									hasEmptyOverlay={Boolean(!config.front.url && (onPickFrontImage || onTrySample))}
								/>
							)}
						</Box>
					)}
					{isDemoSample && (
						<Stack
							direction="row"
							spacing={0.75}
							alignItems="center"
							role="status"
							sx={{
								position: "absolute",
								bottom: 8,
								left: "50%",
								transform: "translateX(-50%)",
								zIndex: 3,
								maxWidth: "calc(100% - 16px)",
								pl: 1.25,
								pr: onPickFrontImage ? 0.5 : 1.25,
								py: 0.35,
								borderRadius: 999,
								bgcolor: "rgba(16, 17, 22, 0.88)",
								border: "1px solid #f47a28",
								whiteSpace: "nowrap",
							}}
						>
							<Typography variant="caption" sx={{ color: "#ffbe8c", fontSize: 11, fontWeight: 600 }}>
								<Box component="span" sx={{ display: { xs: "inline", sm: "none" } }}>
									Ảnh mẫu cục bộ
								</Box>
								<Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
									Ảnh mẫu cục bộ · Chỉ xem trước
								</Box>
							</Typography>
							{onPickFrontImage && (
								<Button
									size="small"
									onClick={onPickFrontImage}
									sx={{
										minHeight: { xs: 44, md: 24 },
										minWidth: { xs: 44, md: "auto" },
										px: 1,
										py: 0,
										borderRadius: 999,
										bgcolor: "#f47a28",
										color: "#fff",
										fontSize: 10,
										fontWeight: 700,
										textTransform: "none",
										"&:hover": { bgcolor: "#ff8a36" },
									}}
								>
									Đổi ảnh của bạn
								</Button>
							)}
						</Stack>
					)}
					{!config.front.url && (onPickFrontImage || onTrySample) && (
						<Stack
							spacing={0.75}
							alignItems="center"
							sx={{
								position: "absolute",
								left: 12,
								right: 12,
								bottom: 12,
								zIndex: 3,
								p: 1.25,
								borderRadius: 2,
								bgcolor: "rgba(16, 17, 22, 0.9)",
								border: "1px solid #34353d",
								backdropFilter: "blur(6px)",
							}}
						>
							<Stack direction="row" spacing={1} flexWrap="wrap" justifyContent="center" sx={{ width: "100%" }}>
								{onPickFrontImage && (
									<Button
										variant="contained"
										onClick={onPickFrontImage}
										sx={{
											minHeight: 44,
											px: 2,
											bgcolor: "#f47a28",
											color: "#fff",
											fontWeight: 700,
											"&:hover": { bgcolor: "#ff8a36" },
										}}
									>
										Chọn ảnh của bạn
									</Button>
								)}
								{onTrySample && (
									<Button
										variant="outlined"
										onClick={onTrySample}
										sx={{
											minHeight: 44,
											px: 2,
											borderColor: "#5c5d66",
											color: "#f2f2f5",
											fontWeight: 600,
											"&:hover": { borderColor: "#f47a28", bgcolor: "rgba(244,122,40,0.08)" },
										}}
									>
										Thử mẫu
									</Button>
								)}
							</Stack>
							<Typography variant="caption" color="grey.400" textAlign="center" sx={{ fontSize: 11 }}>
								Ảnh mẫu cục bộ chỉ để xem trước, không lưu lên máy chủ.
							</Typography>
						</Stack>
					)}
				</Box>
			</Stack>
		</Stack>
	);
}
