import { Box, Button, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import FlipIcon from "@mui/icons-material/Flip";
import FullscreenIcon from "@mui/icons-material/Fullscreen";
import FullscreenExitIcon from "@mui/icons-material/FullscreenExit";
import RemoveIcon from "@mui/icons-material/Remove";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import Rotate90DegreesCcwIcon from "@mui/icons-material/Rotate90DegreesCcw";
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import ZoomOutIcon from "@mui/icons-material/ZoomOut";

type PreviewToolbarProps = {
	artworkLabel: string;
	fullScreen: boolean;
	disabled?: boolean;
	onArtworkRotate: () => void;
	onArtworkFlip: () => void;
	onArtworkZoomOut: () => void;
	onArtworkZoomIn: () => void;
	onArtworkReset: () => void;
	onViewZoomOut: () => void;
	onViewZoomIn: () => void;
	onViewReset: () => void;
	onFullScreenToggle: () => void;
};

export function PreviewToolbar({
	artworkLabel,
	fullScreen,
	disabled = false,
	onArtworkRotate,
	onArtworkFlip,
	onArtworkZoomOut,
	onArtworkZoomIn,
	onArtworkReset,
	onViewZoomOut,
	onViewZoomIn,
	onViewReset,
	onFullScreenToggle,
}: PreviewToolbarProps) {
	const viewTools = [
		{ label: "Thu nhỏ góc nhìn", icon: <ZoomOutIcon />, action: onViewZoomOut },
		{ label: "Phóng to góc nhìn", icon: <ZoomInIcon />, action: onViewZoomIn },
		{ label: "Đặt lại góc nhìn", icon: <RestartAltIcon />, action: onViewReset },
		{
			label: fullScreen ? "Thoát toàn màn hình" : "Toàn màn hình",
			icon: fullScreen ? <FullscreenExitIcon /> : <FullscreenIcon />,
			action: onFullScreenToggle,
		},
	];
	const artworkTools = [
		{ label: `Xoay ${artworkLabel} 90°`, icon: <Rotate90DegreesCcwIcon />, action: onArtworkRotate },
		{ label: `Lật ${artworkLabel}`, icon: <FlipIcon />, action: onArtworkFlip },
		{ label: `Thu nhỏ ${artworkLabel}`, icon: <RemoveIcon />, action: onArtworkZoomOut },
		{ label: `Phóng to ${artworkLabel}`, icon: <AddIcon />, action: onArtworkZoomIn },
		{ label: `Đặt lại ${artworkLabel}`, icon: <RestartAltIcon />, action: onArtworkReset },
	];
	const shortFaceBadge = artworkLabel.includes("sau") ? "Mặt sau" : "Mặt trước";
	const buttonSx = {
		color: "#c5c6ce",
		border: "1px solid #34353d",
		bgcolor: "#22232a",
		borderRadius: 1,
		width: { xs: 44, md: 32 },
		minWidth: { xs: 44, md: 32 },
		height: { xs: 44, md: 32 },
		minHeight: { xs: 44, md: 32 },
		maxHeight: { xs: 44, md: 32 },
		p: 0,
		flexShrink: 0,
		"&:hover": { bgcolor: "#303139", borderColor: "#4d4f5c" },
	};

	return (
		<Box
			sx={{
				position: "relative",
				width: { xs: "100%", md: 34 },
				flex: { xs: "0 0 auto", md: "0 0 34px" },
				minWidth: 0,
				flexShrink: 0,
			}}
		>
		<Box
			className="keychain-preview-toolbar"
			sx={{
				width: { xs: "100%", md: 34 },
				flex: { xs: "0 0 auto", md: "0 0 34px" },
				py: { xs: 0, md: 0.25 },
				pr: { xs: 2, md: 0 },
				display: "flex",
				flexDirection: { xs: "row", md: "column" },
				flexWrap: "nowrap",
				alignItems: "center",
				justifyContent: { xs: "flex-start", md: "flex-start" },
				gap: 0.5,
				minWidth: 0,
				overflowX: { xs: "auto", md: "visible" },
				overflowY: { xs: "hidden", md: "auto" },
				scrollbarWidth: "none",
				"&::-webkit-scrollbar": { display: "none" },
				flexShrink: 0,
			}}
		>
			<Box
				role="group"
				aria-label="Điều khiển góc nhìn"
				sx={{
					display: "flex",
					flexDirection: { xs: "row", md: "column" },
					flexWrap: "nowrap",
					alignItems: "center",
					gap: 0.5,
					flexShrink: 0,
				}}
			>
				{viewTools.map((tool) => (
					<Button
						key={tool.label}
						className="keychain-preview-tool"
						title={tool.label}
						aria-label={tool.label}
						disabled={disabled}
						onClick={tool.action}
						sx={buttonSx}
					>
						<Box
							component="span"
							sx={{
								display: "inline-flex",
								alignItems: "center",
								justifyContent: "center",
								"& > svg": { fontSize: 20 },
							}}
						>
							{tool.icon}
						</Box>
					</Button>
				))}
			</Box>

			<Box
				aria-hidden="true"
				sx={{
					flexShrink: 0,
					width: { xs: "1px", md: "65%" },
					height: { xs: 24, md: "1px" },
					mx: { xs: 0.25, md: 0 },
					my: { xs: 0, md: 0.25 },
					bgcolor: "#45464e",
				}}
			/>

			<Box
				role="group"
				aria-label={`Căn chỉnh ${artworkLabel}`}
				sx={{
					display: "flex",
					flexDirection: { xs: "row", md: "column" },
					flexWrap: "nowrap",
					alignItems: "center",
					gap: 0.5,
					flexShrink: 0,
				}}
			>
				<Typography
					variant="caption"
					sx={{
						display: { xs: "inline-flex", md: "none" },
						alignItems: "center",
						px: 0.75,
						height: 24,
						borderRadius: 999,
						bgcolor: "#2b2d37",
						border: "1px solid #45464e",
						color: "#e6e7ee",
						fontSize: 10,
						fontWeight: 700,
						whiteSpace: "nowrap",
						flexShrink: 0,
					}}
				>
					{shortFaceBadge}
				</Typography>
				{artworkTools.map((tool) => (
					<Button
						key={tool.label}
						className="keychain-preview-tool"
						title={tool.label}
						aria-label={tool.label}
						disabled={disabled}
						onClick={tool.action}
						sx={buttonSx}
					>
						<Box
							component="span"
							sx={{
								display: "inline-flex",
								alignItems: "center",
								justifyContent: "center",
								"& > svg": { fontSize: 20 },
							}}
						>
							{tool.icon}
						</Box>
					</Button>
				))}
			</Box>
		</Box>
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
	);
}
