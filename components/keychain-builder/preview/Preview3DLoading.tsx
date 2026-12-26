import { createContext, useContext } from "react";
import { Box, Button, Stack } from "@mui/material";
import Typography from "@mui/material/Typography";
import { PreviewToolbar } from "./PreviewToolbar";
import { PreviewBackdropControl } from "./PreviewBackdropControl";
import {
	CAMERA_VIEW_PRESETS,
	getStageBackdropPalette,
	type StageBackdropId,
} from "./stageView";

const noop = () => undefined;

export const StageBackdropContext = createContext<StageBackdropId>("dark");

export function Preview3DLoading({ backdrop }: { backdrop?: StageBackdropId }) {
	const contextBackdrop = useContext(StageBackdropContext);
	const palette = getStageBackdropPalette(backdrop ?? contextBackdrop);
	return (
		<Stack spacing={0.35} sx={{ width: "100%", height: "100%", flex: 1, minHeight: 0, minWidth: 0 }}>
			<Stack
				className="keychain-preview-header"
				direction="row"
				spacing={0.4}
				alignItems="center"
				justifyContent="space-between"
				flexWrap="nowrap"
				sx={{
					height: { xs: 32, md: 28 },
					minHeight: { xs: 32, md: 28 },
					flex: { xs: "0 0 32px", md: "0 0 28px" },
					minWidth: 0,
					overflowX: "auto",
					overflowY: "hidden",
					scrollbarWidth: "none",
					"&::-webkit-scrollbar": { display: "none" },
					"&& .MuiButton-root": {
						height: { xs: 28, md: 24 },
						minHeight: { xs: 28, md: 24 },
						minWidth: { xs: 28, md: 24 },
						py: 0,
						flexShrink: 0,
					},
				}}
			>
				<Stack
					role="group"
					aria-label="Góc nhìn 3D"
					direction="row"
					spacing={0.2}
					flexShrink={0}
					sx={{ p: 0, bgcolor: "#22232a", border: "1px solid #36373e", borderRadius: 1 }}
				>
					{CAMERA_VIEW_PRESETS.map((preset) => (
						<Button
							key={preset.id}
							size="small"
							disabled
							sx={{ color: "#8e9099", px: { xs: 0.75, md: 0.65 }, fontSize: 11, whiteSpace: "nowrap", borderRadius: "7px" }}
						>
							{preset.label}
						</Button>
					))}
				</Stack>
				<Stack direction="row" spacing={0.35} alignItems="center" flexShrink={0}>
					<PreviewBackdropControl backdrop={palette.id} disabled />
					<Stack role="group" aria-label="Chế độ xem" direction="row" spacing={0.2} flexShrink={0}>
						<Button size="small" sx={{ color: "#c5c6ce", borderRadius: "7px", px: { xs: 0.7, md: 0.6 }, fontSize: 11 }}>2D</Button>
						<Button size="small" disabled variant="outlined" aria-current="true" sx={{ borderColor: "#45464e", borderRadius: "7px", px: { xs: 0.7, md: 0.6 }, fontSize: 11 }}>3D</Button>
					</Stack>
				</Stack>
			</Stack>
			<Stack direction={{ xs: "column", md: "row" }} spacing={0.4} alignItems="stretch" sx={{ minHeight: 0, flex: 1, minWidth: 0 }}>
				<PreviewToolbar artworkLabel="ảnh mặt trước" fullScreen={false} disabled onArtworkRotate={noop} onArtworkFlip={noop} onArtworkZoomOut={noop} onArtworkZoomIn={noop} onArtworkReset={noop} onViewZoomOut={noop} onViewZoomIn={noop} onViewReset={noop} onFullScreenToggle={noop} />
				<Box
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
						display: "grid",
						placeItems: "center",
					}}
				>
					<Typography role="status" sx={{ color: palette.statusText }}>Đang tải bộ dựng 3D…</Typography>
				</Box>
			</Stack>
		</Stack>
	);
}
