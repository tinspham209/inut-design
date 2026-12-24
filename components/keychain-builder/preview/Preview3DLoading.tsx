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
		<Stack spacing={0.5} sx={{ width: "100%", height: "100%", flex: 1, minHeight: 0, minWidth: 0 }}>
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
							aria-label="Góc nhìn 3D"
							direction="row"
							spacing={0.25}
							flexShrink={0}
							sx={{ p: 0, bgcolor: "#22232a", border: "1px solid #36373e", borderRadius: 1.25 }}
						>
							{CAMERA_VIEW_PRESETS.map((preset) => (
								<Button
									key={preset.id}
									size="small"
									disabled
									sx={{ color: "#8e9099", px: { xs: 1, md: 0.75 }, whiteSpace: "nowrap", borderRadius: "9px" }}
								>
									{preset.label}
								</Button>
							))}
						</Stack>
						<PreviewBackdropControl backdrop={palette.id} disabled />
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
					<Button size="small" sx={{ color: "#c5c6ce", borderRadius: "10px", px: { xs: 1, md: 0.75 } }}>2D</Button>
					<Button size="small" disabled variant="outlined" aria-current="true" sx={{ borderColor: "#45464e", borderRadius: "10px", px: { xs: 1, md: 0.75 } }}>3D</Button>
				</Stack>
			</Stack>
			<Stack direction={{ xs: "column", md: "row" }} spacing={0.5} alignItems="stretch" sx={{ minHeight: 0, flex: 1, minWidth: 0 }}>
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
