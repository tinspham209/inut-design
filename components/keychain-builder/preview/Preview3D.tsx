/* eslint-disable react/no-unknown-property */
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { ACESFilmicToneMapping, Vector3, type CanvasTexture, type PerspectiveCamera } from "three";
import { FRAMES } from "@/data/keychain/catalog";
import type { KeychainAction, KeychainConfig } from "../types";
import { loadFrameSvg, type FrameSvgData } from "../geometry/frameSvg";
import { loadSanityImage } from "../image/loadSanityImage";
import { getFaceImageUrl } from "../image/imageFace";
import { createDesignTexture } from "../render/render3dTexture";
import { get3dBackRenderSource, get3dEditableFace } from "../render/renderModel";
import type { DieCutStatus } from "../hooks/useDieCutGeometry";
import type { DieCutErrorCode } from "../geometry/dieCut";
import { isRetryableDieCutError } from "../image/inputSelection";
import { KeychainMesh } from "./KeychainMesh";
import { RingPlane } from "./RingPlane";
import { PreviewToolbar } from "./PreviewToolbar";
import { PreviewBackdropControl } from "./PreviewBackdropControl";
import { Preview3DEnvironment, type Preview3DEnvironmentStatus } from "./Preview3DEnvironment";
import { HardwareModel3D } from "./HardwareModel3D";
import { getDefaultCameraDistance, isEnhanced3dPreviewEnabled } from "./hardware3d";
import {
	CAMERA_VIEW_PRESETS,
	getCameraPresetPose,
	getResetCameraPreset,
	getStageBackdropPalette,
	type CameraViewPreset,
	type StageBackdropId,
} from "./stageView";

class SceneBoundary extends Component<{ onError: (error: string) => void; children: ReactNode }, { failed: boolean }> {
	state = { failed: false };
	static getDerivedStateFromError() { return { failed: true }; }
	componentDidCatch(error: Error) { this.props.onError(error.message); }
	render() { return this.state.failed ? null : this.props.children; }
}

type ControlsApi = { reset: () => void; update: () => void; object: PerspectiveCamera; target: Vector3 };

function CameraRig({
	preset,
	commandSeq,
	distance = 165,
	controlsRef,
	programmaticMoveRef,
}: {
	preset: CameraViewPreset | null;
	commandSeq: number;
	distance?: number;
	controlsRef: RefObject<ControlsApi | null>;
	programmaticMoveRef: RefObject<boolean>;
}) {
	const { camera, invalidate } = useThree();
	useEffect(() => {
		if (!preset) return;
		const pose = getCameraPresetPose(preset, distance);
		programmaticMoveRef.current = true;
		camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
		camera.up.set(pose.up[0], pose.up[1], pose.up[2]);
		const controls = controlsRef.current;
		if (controls) {
			controls.target.set(pose.target[0], pose.target[1], pose.target[2]);
		}
		camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
		camera.updateProjectionMatrix();
		controls?.update();
		invalidate();
		const release = () => {
			programmaticMoveRef.current = false;
		};
		if (typeof queueMicrotask === "function") {
			queueMicrotask(release);
		} else {
			Promise.resolve().then(release);
		}
	}, [camera, commandSeq, controlsRef, distance, invalidate, preset, programmaticMoveRef]);
	return null;
}

function WebglContextGuard({ onContextLost }: { onContextLost: (message: string) => void }) {
	const { gl } = useThree();
	const callbackRef = useRef(onContextLost);
	useEffect(() => { callbackRef.current = onContextLost; }, [onContextLost]);
	useEffect(() => {
		const canvasElement = gl.domElement;
		let active = true;
		const handleContextLost = (event: Event) => {
			event.preventDefault();
			if (!active) return;
			callbackRef.current("Kết nối đồ họa 3D bị gián đoạn. Quay lại 2D để tiếp tục.");
		};
		canvasElement.addEventListener("webglcontextlost", handleContextLost);
		return () => {
			active = false;
			canvasElement.removeEventListener("webglcontextlost", handleContextLost);
		};
	}, [gl]);
	return null;
}

export function Preview3D({
	config,
	view,
	backdrop = "dark",
	onBackdropChange,
	showBackdropControl = false,
	delegateRecoveryActions = false,
	dispatch,
	onBack,
	onWebglFallback,
	onNotify,
	frameOverride,
	geometryStatus,
	geometryError,
	geometryErrorCode,
	onRetryDieCut,
	onReplaceFrontImage,
	onOpenSmartCrop,
	onOpenSolidBg,
	onCameraPresetChange,
}: {
	config: KeychainConfig;
	view: "front" | "back";
	backdrop?: StageBackdropId;
	onBackdropChange?: (backdrop: StageBackdropId) => void;
	showBackdropControl?: boolean;
	delegateRecoveryActions?: boolean;
	dispatch: (action: KeychainAction) => void;
	onBack: () => void;
	onWebglFallback?: (reason: string) => void;
	onNotify?: (message: string) => void;
	frameOverride?: FrameSvgData;
	geometryStatus?: DieCutStatus;
	geometryError?: string;
	geometryErrorCode?: DieCutErrorCode;
	onRetryDieCut?: () => void;
	onReplaceFrontImage?: () => void;
	onOpenSmartCrop?: () => void;
	onOpenSolidBg?: () => void;
	onCameraPresetChange?: (preset: CameraViewPreset | null) => void;
}) {
	const [frame, setFrame] = useState<FrameSvgData | null>(null);
	const [textures, setTextures] = useState<[CanvasTexture, CanvasTexture] | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [fullScreen, setFullScreen] = useState(false);
	const [envStatus, setEnvStatus] = useState<Preview3DEnvironmentStatus>("loading");
	const [cameraPreset, setCameraPreset] = useState<CameraViewPreset | null>(view);
	const [cameraCommandSeq, setCameraCommandSeq] = useState(0);
	const enhanced3d = useMemo(
		() => isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: process.env.NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED }),
		[],
	);
	const palette = getStageBackdropPalette(backdrop);
	const envReady = enhanced3d && envStatus === "ready";
	const handleEnvStatusChange = useCallback((status: Preview3DEnvironmentStatus) => {
		setEnvStatus(status);
	}, []);
	const canvasGl = useMemo(
		() =>
			enhanced3d
				? { alpha: true, toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.0 }
				: { alpha: true },
		[enhanced3d],
	);
	const controls = useRef<ControlsApi | null>(null);
	const programmaticMoveRef = useRef(false);
	const frameId = config.shape.type === "frame" ? config.shape.frameId : "heart";
	const source = FRAMES.find((item) => item.id === frameId)?.src;
	const cameraDistance = useMemo(
		() =>
			frame && enhanced3d
				? getDefaultCameraDistance(frame, config.sizeCm, config.material.thicknessMm, 44, 165, config.ringId)
				: 165,
		[config.material.thicknessMm, config.ringId, config.sizeCm, enhanced3d, frame],
	);
	const maxCameraDistance = Math.max(280, Math.ceil(cameraDistance * 1.7));
	const dieCutPending = config.shape.type === "die-cut" && !frameOverride;
	useEffect(() => {
		setCameraPreset(view);
		setCameraCommandSeq((seq) => seq + 1);
	}, [view]);
	useEffect(() => {
		onCameraPresetChange?.(cameraPreset);
	}, [cameraPreset, onCameraPresetChange]);
	useEffect(() => { if (error) onNotify?.(error); }, [error, onNotify]);
	useEffect(() => {
		let active = true;
		if (config.shape.type === "die-cut") {
			if (frameOverride) {
				setFrame(frameOverride);
				setError(null);
			} else {
				setFrame(null);
			}
			return;
		}
		if (!source) { setError("Không tìm thấy khung 3D."); return; }
		void loadFrameSvg(source).then((value) => { if (active) { setFrame(value); setError(null); } }).catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Không tải được hình học"); });
		return () => { active = false; };
	}, [source, config.shape.type, frameOverride]);
	useEffect(() => {
		let active = true;
		let created: CanvasTexture[] = [];
		if (!frame) return;
		const frontUrl = getFaceImageUrl(config.front);
		const customBackUrl = getFaceImageUrl(config.backCustom);
		const backSource = get3dBackRenderSource(config, frontUrl, customBackUrl);
		const backUrl = backSource.imageUrl;
		void Promise.all([frontUrl ? loadSanityImage(frontUrl) : Promise.resolve(undefined), backUrl ? loadSanityImage(backUrl) : Promise.resolve(undefined)])
			.then(async ([frontImage, backImage]) => {
				const front = await createDesignTexture(frame, config, frontImage, "front");
				const back = await createDesignTexture(frame, config, backImage, "back");
				created = [front, back];
				if (active) setTextures([front, back]);
			})
			.catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Không tạo được họa tiết 3D"); });
		return () => { active = false; created.forEach((texture) => texture.dispose()); };
	}, [frame, config]);
	const selectCameraPreset = (preset: CameraViewPreset) => {
		setCameraPreset(preset);
		setCameraCommandSeq((seq) => seq + 1);
	};
	const updateCamera = (factor: number) => {
		const api = controls.current;
		if (!api) return;
		api.object.position.multiplyScalar(factor);
		api.update();
	};
	const resetCamera = () => {
		setCameraPreset(getResetCameraPreset(view));
		setCameraCommandSeq((seq) => seq + 1);
	};
	const editableFace = get3dEditableFace(view, config.backMode);
	const isDieCutFrontLocked = config.shape.type === "die-cut" && editableFace === "front";
	const dieCutLockReason =
		"Cắt theo ảnh tự khớp toàn bộ ảnh mặt trước; hãy dùng phóng to góc nhìn hoặc đổi cỡ móc khóa.";
	const updateArtwork = (transformUpdate: (transform: KeychainConfig["front"]["transform"]) => KeychainConfig["front"]["transform"]) => {
		const value = editableFace === "backCustom" ? config.backCustom : config.front;
		if (value) dispatch({ type: "set-face", face: editableFace, value: { ...value, transform: transformUpdate(value.transform) } });
	};
	const onError = useCallback(
		(message: string) => {
			const resolved = message || "Thiết bị không hỗ trợ WebGL. Đã chuyển về chế độ 2D.";
			if (onWebglFallback) {
				onWebglFallback(resolved);
				return;
			}
			setError(resolved);
		},
		[onWebglFallback]
	);
	const artworkLabel = editableFace === "backCustom" ? "ảnh mặt sau" : "ảnh mặt trước";
	const activeFaceHint = editableFace === "backCustom" ? "Mặt sau" : "Mặt trước";
	const updateArtworkRotation = () => updateArtwork((transform) => ({ ...transform, rotation: (transform.rotation + 90) % 360 }));
	const updateArtworkFlip = () => updateArtwork((transform) => ({ ...transform, flipX: !transform.flipX }));
	const zoomArtworkOut = () => {
		if (isDieCutFrontLocked) return;
		updateArtwork((transform) => ({ ...transform, scale: Math.max(0.25, transform.scale / 1.1) }));
	};
	const zoomArtworkIn = () => {
		if (isDieCutFrontLocked) return;
		updateArtwork((transform) => ({ ...transform, scale: Math.min(12, transform.scale * 1.1) }));
	};
	const resetArtwork = () => updateArtwork(() => ({ xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false }));
	return (
		<Stack
			spacing={0.35}
			sx={{
				width: "100%",
				height: "100%",
				flex: 1,
				minHeight: 0,
				minWidth: 0,
				...(fullScreen ? { position: "fixed", zIndex: 1400, inset: 0, p: { xs: 0.75, md: 1.5 }, bgcolor: "#15161b", overflow: "auto" } : {}),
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
					aria-label="Góc nhìn 3D"
					direction="row"
					spacing={0.25}
					flexShrink={0}
					sx={{ p: 0.2, bgcolor: "#22232a", border: "1px solid #36373e", borderRadius: 1.5 }}
				>
					{CAMERA_VIEW_PRESETS.map((preset) => {
						const active = cameraPreset === preset.id;
						return (
							<Button
								key={preset.id}
								size="small"
								aria-pressed={active}
								aria-current={active ? "true" : undefined}
								aria-label={preset.ariaLabel}
								variant={active ? "contained" : "text"}
								onClick={() => selectCameraPreset(preset.id)}
								sx={{
									minWidth: { xs: 44, md: 56 },
									px: { xs: 0.9, md: 1 },
									fontSize: { xs: 12, md: 12 },
									fontWeight: active ? 750 : 600,
									whiteSpace: "nowrap",
									lineHeight: 1,
									borderRadius: 1.15,
									bgcolor: active ? "#f47a28" : "transparent",
									color: active ? "#101116" : "#e8e9f0",
									boxShadow: "none",
									"&:hover": { bgcolor: active ? "#ff8a36" : "#303139", boxShadow: "none" },
								}}
							>
								{preset.label}
							</Button>
						);
					})}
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
						sx={{ p: 0.2, bgcolor: "#22232a", border: "1px solid #36373e", borderRadius: 1.5 }}
					>
						<Button
							size="small"
							onClick={onBack}
							sx={{
								color: "#e8e9f0",
								fontWeight: 600,
								borderRadius: 1.15,
								px: { xs: 1, md: 0.9 },
								fontSize: { xs: 12.5, md: 12 },
								"&:hover": { bgcolor: "#303139" },
							}}
						>
							2D
						</Button>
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
							3D
						</Button>
					</Stack>
				</Stack>
			</Stack>
			<Stack direction={{ xs: "column", md: "row" }} spacing={{ xs: 0.35, md: 0.4 }} alignItems="stretch" sx={{ minHeight: 0, flex: 1, minWidth: 0 }}>
				<PreviewToolbar artworkLabel={artworkLabel} fullScreen={fullScreen} artworkZoomDisabled={isDieCutFrontLocked} artworkZoomDisabledReason={dieCutLockReason} onArtworkRotate={updateArtworkRotation} onArtworkFlip={updateArtworkFlip} onArtworkZoomOut={zoomArtworkOut} onArtworkZoomIn={zoomArtworkIn} onArtworkReset={resetArtwork} onViewZoomOut={() => updateCamera(1.1)} onViewZoomIn={() => updateCamera(0.9)} onViewReset={resetCamera} onFullScreenToggle={() => setFullScreen((value) => !value)} />
				<Box
					data-stage-backdrop={palette.id}
					sx={{
						flex: 1,
						minWidth: 0,
						minHeight: 0,
						position: "relative",
						overflow: "hidden",
						border: `1px solid ${palette.borderColor}`,
						borderRadius: 1.5,
						bgcolor: palette.surfaceBg,
						backgroundImage: `linear-gradient(${palette.gridColor} 1px, transparent 1px), linear-gradient(90deg, ${palette.gridColor} 1px, transparent 1px)`,
						backgroundSize: "24px 24px",
					}}
				>
					{error ? (
						<Box role="alert" sx={{ position: "absolute", inset: 0, zIndex: 2, display: "grid", placeItems: "center", p: 2, bgcolor: palette.surfaceBg }}>
							<Stack
								data-webgl-fallback-card="true"
								spacing={1.5}
								alignItems="center"
								sx={{
									maxWidth: 420,
									width: "100%",
									p: 2.5,
									borderRadius: 2,
									bgcolor: palette.chipBg,
									border: `1px solid ${palette.chipBorder}`,
								}}
							>
								<Typography data-fallback-error-text="true" sx={{ color: palette.chipErrorText, fontWeight: 500 }} textAlign="center">{error}</Typography>
								<Button
									variant="contained"
									onClick={onBack}
									sx={{
										minHeight: 44,
										px: 2.5,
										bgcolor: "#f47a28",
										color: "#111217",
										fontWeight: 700,
										position: "relative",
										zIndex: 1,
										"&:hover": { bgcolor: "#ff8a36" },
									}}
								>
									Quay lại 2D
								</Button>
							</Stack>
						</Box>
					) : (!frame || !textures) && dieCutPending ? (
						<Box
							data-diecut-recovery-stage="true"
							sx={{
								position: "absolute",
								inset: 0,
								p: 1.5,
								display: "flex",
								flexDirection: "column",
								alignItems: "center",
								justifyContent: "center",
								gap: 1.25,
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
										maxHeight: delegateRecoveryActions ? "82%" : "54%",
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
									<Typography variant="caption" fontWeight={700} sx={{ color: palette.statusText }}>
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
											color: geometryStatus === "error" ? palette.chipErrorText : palette.statusText,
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
													sx={{ minHeight: { xs: 44, md: 32 }, borderColor: "#75788a", color: palette.statusText, textTransform: "none" }}
												>
													Chọn ảnh khác
												</Button>
											)}
											<Button
												size="small"
												variant="outlined"
												onClick={onBack}
												sx={{ minHeight: { xs: 44, md: 32 }, borderColor: "#75788a", color: palette.statusText, textTransform: "none" }}
											>
												Quay lại 2D
											</Button>
										</Stack>
									)}
								</Stack>
							)}
						</Box>
					) : !frame || !textures ? (
						<Typography role="status" sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: geometryStatus === "error" ? palette.errorText : palette.statusText }}>
							{geometryError || "Đang dựng bản xem trước 3D…"}
						</Typography>
					) : (
						<SceneBoundary onError={onError}>
							<Canvas
								frameloop="demand"
								dpr={[1, 1.5]}
								camera={{ position: [0, 0, cameraDistance], fov: 44 }}
								gl={canvasGl}
								style={{ width: "100%", height: "100%" }}
								onCreated={({ gl }) => {
									if (!gl.getContext()) { onError("WebGL không khả dụng."); }
								}}
							>
								<WebglContextGuard onContextLost={onError} />
								<CameraRig
									preset={cameraPreset}
									commandSeq={cameraCommandSeq}
									distance={cameraDistance}
									controlsRef={controls}
									programmaticMoveRef={programmaticMoveRef}
								/>
								{enhanced3d && <Preview3DEnvironment onStatusChange={handleEnvStatusChange} />}
								<ambientLight intensity={enhanced3d && !envReady ? 1.5 : 1.2} />
								<directionalLight position={[30, 40, 60]} intensity={enhanced3d && !envReady ? 2.4 : 2} />
								{enhanced3d && !envReady && <directionalLight position={[-30, -20, -50]} intensity={1.1} />}
								{!dieCutPending && (
									<group position={[0, 0, 0]}>
										<KeychainMesh frame={frame} config={config} frontTexture={textures[0]} backTexture={textures[1]} enhanced={enhanced3d} />
										{enhanced3d ? (
											<HardwareModel3D ringId={config.ringId} sizeCm={config.sizeCm} frame={frame} thicknessMm={config.material.thicknessMm} envReady={envReady} />
										) : (
											<RingPlane ringId={config.ringId} sizeCm={config.sizeCm} frame={frame} />
										)}
									</group>
								)}
								<OrbitControls
									ref={(instance) => { controls.current = instance ? instance as unknown as ControlsApi : null; }}
									makeDefault
									enableDamping={false}
									enablePan={false}
									minDistance={70}
									maxDistance={maxCameraDistance}
									onStart={() => {
										if (!programmaticMoveRef.current) {
											setCameraPreset(null);
										}
									}}
								/>
							</Canvas>
							{dieCutPending && (
								<Box
									data-diecut-recovery-stage="true"
									sx={{
										position: "absolute",
										inset: 0,
										zIndex: 1,
										p: 1.5,
										display: "flex",
										flexDirection: "column",
										alignItems: "center",
										justifyContent: "center",
										gap: 1.25,
										bgcolor: palette.loadingOverlayBg,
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
												maxHeight: delegateRecoveryActions ? "82%" : "54%",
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
											<Typography variant="caption" fontWeight={700} sx={{ color: palette.statusText }}>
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
													color: geometryStatus === "error" ? palette.chipErrorText : palette.statusText,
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
															sx={{ minHeight: { xs: 44, md: 32 }, borderColor: "#75788a", color: palette.statusText, textTransform: "none" }}
														>
															Chọn ảnh khác
														</Button>
													)}
													<Button
														size="small"
														variant="outlined"
														onClick={onBack}
														sx={{ minHeight: { xs: 44, md: 32 }, borderColor: "#75788a", color: palette.statusText, textTransform: "none" }}
													>
														Quay lại 2D
													</Button>
												</Stack>
											)}
										</Stack>
									)}
								</Box>
							)}
						</SceneBoundary>
					)}
				</Box>
			</Stack>
			<Typography
				variant="caption"
				role="note"
				data-orbit-hint="true"
				sx={{
					flexShrink: 0,
					px: 0.5,
					color: "#8e909c",
					fontSize: 10,
					lineHeight: 1.25,
					textAlign: "center",
				}}
			>
				<Box component="span" sx={{ display: { xs: "inline", sm: "none" } }}>
					{isDieCutFrontLocked ? "Kéo xoay 3D · Khóa phóng mặt trước" : `Kéo xoay 3D · Ảnh: ${activeFaceHint}`}
				</Box>
				<Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
					{isDieCutFrontLocked
						? "Kéo để xoay mô hình · Mặt trước khóa phóng/kéo (vẫn xoay, lật)"
						: `Kéo để xoay mô hình · Căn ảnh: ${activeFaceHint}`}
				</Box>
			</Typography>
		</Stack>
	);
}
