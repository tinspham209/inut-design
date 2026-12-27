import { Button, LinearProgress, Stack, Typography } from "@mui/material";
import type { BackgroundRemovalState } from "../hooks/useBackgroundRemoval";

type Props = {
	label: string;
	hasImage: boolean;
	hasProcessed: boolean;
	useProcessed?: boolean;
	enabled: boolean;
	state: BackgroundRemovalState;
	onRemove: () => void;
	onUseOriginal: () => void;
	onUseProcessed: () => void;
};

export function RemoveBackground({
	label,
	hasImage,
	hasProcessed,
	useProcessed = false,
	enabled,
	state,
	onRemove,
	onUseOriginal,
	onUseProcessed,
}: Props) {
	const busy = state.status === "processing";
	if (!enabled && !hasProcessed) return null;
	const toggleButtonSx = (active: boolean) => ({
		minWidth: 0,
		minHeight: 26,
		height: 26,
		py: 0,
		px: 1,
		borderRadius: 1.1,
		border: "1px solid",
		borderColor: active ? "#f47a28" : "#343642",
		bgcolor: active ? "#f47a28" : "#22242d",
		color: active ? "#101116" : "#e8e9f0",
		fontSize: 11.5,
		fontWeight: active ? 700 : 600,
		textTransform: "none",
		boxShadow: "none",
		whiteSpace: "nowrap",
		"&:hover": {
			bgcolor: active ? "#ff8a36" : "#2b2d38",
			borderColor: "#f47a28",
			boxShadow: "none",
		},
		"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 1 },
	});

	return (
		<Stack spacing={0.5} sx={{ mt: 0.5 }}>
			<Typography variant="caption" sx={{ color: "#9fa3b2", fontSize: 11 }}>
				Xóa nền · {label}
			</Typography>
			{(enabled || hasProcessed) && (
				<Stack direction="row" flexWrap="wrap" gap={0.5}>
					{enabled && (
						<Button
							size="small"
							variant="outlined"
							disabled={!hasImage || busy}
							onClick={onRemove}
							sx={toggleButtonSx(false)}
						>
							{busy ? "Đang tách nền…" : state.status === "error" ? "Thử tách lại" : "Tách nền"}
						</Button>
					)}
					{hasProcessed && (
						<>
							<Button
								size="small"
								aria-pressed={!useProcessed}
								variant={!useProcessed ? "contained" : "outlined"}
								onClick={onUseOriginal}
								sx={toggleButtonSx(!useProcessed)}
							>
								Dùng ảnh gốc
							</Button>
							<Button
								size="small"
								aria-pressed={useProcessed}
								variant={useProcessed ? "contained" : "outlined"}
								onClick={onUseProcessed}
								sx={toggleButtonSx(useProcessed)}
							>
								Dùng ảnh đã tách
							</Button>
						</>
					)}
				</Stack>
			)}
			{enabled && (
				<>
					{busy && (
						<Stack spacing={0.25}>
							<LinearProgress
								variant="determinate"
								value={state.progress}
								sx={{ bgcolor: "#303139", "& .MuiLinearProgress-bar": { bgcolor: "#f47a28" } }}
							/>
							<Typography role="status" variant="caption" color="grey.500">
								{state.progress > 0
									? `Đang xử lý trên thiết bị · ${state.progress}%`
									: "Đang tải công cụ và chuẩn bị xử lý…"}
							</Typography>
						</Stack>
					)}
					{state.status === "complete" && (
						<Typography role="status" variant="caption" color="success.light">
							Đã tách nền xong. Ảnh gốc vẫn còn để khôi phục.
						</Typography>
					)}
					{!hasImage && (
						<Typography variant="caption" color="grey.500">
							Tải ảnh lên để bật chức năng tách nền.
						</Typography>
					)}
				</>
			)}
		</Stack>
	);
}
