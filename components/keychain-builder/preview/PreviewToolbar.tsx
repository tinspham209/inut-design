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
	artworkZoomDisabled?: boolean;
	artworkZoomDisabledReason?: string;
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
	artworkZoomDisabled = false,
	artworkZoomDisabledReason,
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
		{ label: `Xoay ${artworkLabel} 90°`, icon: <Rotate90DegreesCcwIcon />, action: onArtworkRotate, locked: false },
		{ label: `Lật ${artworkLabel}`, icon: <FlipIcon />, action: onArtworkFlip, locked: false },
		{ label: `Thu nhỏ ${artworkLabel}`, icon: <RemoveIcon />, action: onArtworkZoomOut, locked: artworkZoomDisabled },
		{ label: `Phóng to ${artworkLabel}`, icon: <AddIcon />, action: onArtworkZoomIn, locked: artworkZoomDisabled },
		{ label: `Đặt lại ${artworkLabel}`, icon: <RestartAltIcon />, action: onArtworkReset, locked: false },
	];
	const shortFaceBadge = artworkLabel.includes("sau") ? "Mặt sau" : "Mặt trước";
	const buttonSx = {
		color: "#e2e4ec",
		border: "1px solid #3c3e4a",
		bgcolor: "#22232a",
		borderRadius: 1.25,
		width: { xs: 44, md: 28 },
		minWidth: { xs: 44, md: 28 },
		height: { xs: 44, md: 28 },
		minHeight: { xs: 44, md: 28 },
		maxHeight: { xs: 44, md: 28 },
		p: 0,
		flexShrink: 0,
		"&:hover": { bgcolor: "#303139", borderColor: "#f47a28" },
		"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
	};

	return (
		<Box
			sx={{
				position: "relative",
				width: { xs: "100%", md: 30 },
				flex: { xs: "0 0 auto", md: "0 0 30px" },
				minWidth: 0,
				flexShrink: 0,
			}}
		>
		<Box
			className="keychain-preview-toolbar"
			sx={{
				width: { xs: "100%", md: 30 },
				flex: { xs: "0 0 auto", md: "0 0 30px" },
				py: { xs: 0.15, md: 0.15 },
				pr: { xs: 1.5, md: 0 },
				display: "flex",
				flexDirection: { xs: "row", md: "column" },
				flexWrap: "nowrap",
				alignItems: "center",
				justifyContent: { xs: "flex-start", md: "flex-start" },
				gap: 0.4,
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
					gap: 0.35,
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
								"& > svg": { fontSize: 16 },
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
					height: { xs: 18, md: "1px" },
					mx: { xs: 0.15, md: 0 },
					my: { xs: 0, md: 0.15 },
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
					gap: 0.35,
					flexShrink: 0,
				}}
			>
				<Typography
					variant="caption"
					sx={{
						display: { xs: "inline-flex", md: "none" },
						alignItems: "center",
						px: 0.6,
						height: 20,
						borderRadius: 999,
						bgcolor: "#2b2d37",
						border: "1px solid #45464e",
						color: "#e6e7ee",
						fontSize: 9.5,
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
						title={tool.locked && artworkZoomDisabledReason ? `${tool.label} — ${artworkZoomDisabledReason}` : tool.label}
						aria-label={tool.label}
						aria-disabled={disabled || tool.locked ? "true" : undefined}
						disabled={disabled || tool.locked}
						onClick={tool.action}
						sx={{
							...buttonSx,
							...(tool.locked ? { opacity: 0.42 } : {}),
						}}
					>
						<Box
							component="span"
							sx={{
								display: "inline-flex",
								alignItems: "center",
								justifyContent: "center",
								"& > svg": { fontSize: 16 },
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
