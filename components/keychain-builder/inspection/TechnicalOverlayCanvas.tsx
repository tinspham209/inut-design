import { useEffect, useRef } from "react";
import { Box, Typography } from "@mui/material";
import type { FrameSvgData } from "../geometry/frameSvg";
import type { RenderSide } from "../render/render2d";
import type { KeychainConfig } from "../types";
import {
	drawTechnicalOverlay2d,
	getOrientationChipText,
	TECHNICAL_OVERLAY_PALETTE,
	type TechnicalOverlayLayers,
} from "./overlay2d";
import type { ComputedWhiteMaskBundle } from "./whiteMask";

type Props = {
	frame: FrameSvgData;
	config: KeychainConfig;
	view: RenderSide;
	stageWidth: number;
	stageHeight: number;
	keychainZoom: number;
	ringMetrics?: { width: number; height: number; hasConnectors?: boolean };
	layers: TechnicalOverlayLayers;
	whiteMask?: ComputedWhiteMaskBundle | null;
	isDemoSample?: boolean;
	hasEmptyOverlay?: boolean;
};

/**
 * Isolated non-interactive 2D technical inspection overlay canvas.
 * Mounted only while technical inspection is enabled; never touches renderKeychain2d,
 * showcase PNG exports, customer proof PNGs, or 3D textures.
 */
export function TechnicalOverlayCanvas({
	frame,
	config,
	view,
	stageWidth,
	stageHeight,
	keychainZoom,
	ringMetrics,
	layers,
	whiteMask,
	isDemoSample = false,
	hasEmptyOverlay = false,
}: Props) {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const width = Math.max(1, canvas.clientWidth || stageWidth);
		const height = Math.max(1, canvas.clientHeight || stageHeight);
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		const targetW = Math.round(width * dpr);
		const targetH = Math.round(height * dpr);
		if (canvas.width !== targetW) canvas.width = targetW;
		if (canvas.height !== targetH) canvas.height = targetH;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;

		drawTechnicalOverlay2d(ctx, targetW, targetH, frame, config, ringMetrics, layers, {
			whiteMask,
			dpr,
			view,
		});
	}, [config, frame, layers, ringMetrics, stageHeight, stageWidth, view, whiteMask]);

	const orientationText = getOrientationChipText(view, config);

	return (
		<>
			<canvas
				ref={canvasRef}
				data-tech-overlay-canvas="true"
				aria-hidden="true"
				style={{
					position: "absolute",
					inset: 0,
					width: "100%",
					height: "100%",
					maxHeight: "100%",
					display: "block",
					pointerEvents: "none",
					zIndex: 1,
					transform: `scale(${keychainZoom})`,
					transformOrigin: "center",
					transition: "transform 140ms ease-out",
				}}
			/>
			{layers.orientation && (
				<Box
					role="note"
					data-tech-orientation-chip="true"
					sx={{
						position: "absolute",
						bottom: hasEmptyOverlay
							? { xs: 140, md: 112 }
							: isDemoSample
								? { xs: 68, md: 42 }
								: 8,
						left: "50%",
						transform: "translateX(-50%)",
						maxWidth: "calc(100% - 16px)",
						zIndex: 2,
						pointerEvents: "none",
						px: 1.15,
						py: 0.35,
						borderRadius: 999,
						bgcolor: TECHNICAL_OVERLAY_PALETTE.chipBg,
						border: `1px solid ${TECHNICAL_OVERLAY_PALETTE.chipBorder}`,
						whiteSpace: "nowrap",
						overflow: "hidden",
						textOverflow: "ellipsis",
					}}
				>
					<Typography
						variant="caption"
						sx={{
							color: TECHNICAL_OVERLAY_PALETTE.chipText,
							fontSize: 10.5,
							fontWeight: 600,
							letterSpacing: 0.1,
						}}
					>
						[Nháp] {orientationText}
					</Typography>
				</Box>
			)}
		</>
	);
}
