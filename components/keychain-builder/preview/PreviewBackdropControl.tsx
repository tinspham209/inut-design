import { useState } from "react";
import { Box, Button, Popover, Stack, Typography } from "@mui/material";
import LightbulbOutlinedIcon from "@mui/icons-material/LightbulbOutlined";
import { STAGE_BACKDROP_LIST, type StageBackdropId } from "./stageView";

type Props = {
	backdrop: StageBackdropId;
	onChange?: (backdrop: StageBackdropId) => void;
	disabled?: boolean;
};

export function PreviewBackdropControl({ backdrop, onChange, disabled = false }: Props) {
	const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);
	const open = Boolean(anchorEl) && !disabled;
	const currentItem =
		STAGE_BACKDROP_LIST.find((item) => item.id === backdrop) ?? STAGE_BACKDROP_LIST[0];

	return (
		<>
			<Button
				size="small"
				disabled={disabled}
				aria-label={`Nền sân khấu (${currentItem.label})`}
				aria-haspopup="menu"
				aria-expanded={open}
				title={`Nền sân khấu: ${currentItem.label}`}
				onClick={(event) => setAnchorEl(open ? null : event.currentTarget)}
				sx={{
					position: "relative",
					minWidth: { xs: 28, md: 24 },
					width: { xs: 28, md: 24 },
					minHeight: { xs: 28, md: 24 },
					height: { xs: 28, md: 24 },
					p: 0,
					flexShrink: 0,
					borderRadius: 1,
					bgcolor: open ? "#383a46" : "#22232a",
					border: "1px solid",
					borderColor: open ? "#f47a28" : "#36373e",
					color: "#ffd58a",
					"&:hover": { bgcolor: "#303139", borderColor: "#f47a28" },
				}}
			>
				<LightbulbOutlinedIcon sx={{ fontSize: 15 }} />
				<Box
					component="span"
					aria-hidden="true"
					sx={{
						position: "absolute",
						right: 2,
						bottom: 2,
						width: 5,
						height: 5,
						borderRadius: "50%",
						bgcolor: currentItem.swatch,
						border: `1px solid ${currentItem.swatchBorder}`,
					}}
				/>
			</Button>
			<Popover
				open={open}
				anchorEl={anchorEl}
				onClose={() => setAnchorEl(null)}
				anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
				transformOrigin={{ vertical: "top", horizontal: "right" }}
				PaperProps={{
					sx: {
						mt: 0.5,
						p: 0.5,
						bgcolor: "#1d1e25",
						border: "1px solid #36373e",
						borderRadius: 1.5,
						boxShadow: "0 8px 24px rgba(0, 0, 0, 0.45)",
						minWidth: 132,
					},
				}}
			>
				<Stack role="menu" aria-label="Nền sân khấu" spacing={0.25}>
					<Typography
						variant="caption"
						sx={{
							px: 0.75,
							pt: 0.25,
							pb: 0.25,
							color: "#9a9ca8",
							fontSize: 10,
							fontWeight: 600,
						}}
					>
						Nền xem trước
					</Typography>
					{STAGE_BACKDROP_LIST.map((item) => {
						const active = backdrop === item.id;
						return (
							<Button
								key={item.id}
								role="menuitemradio"
								aria-checked={active}
								aria-label={`Nền sân khấu ${item.label}`}
								size="small"
								onClick={() => {
									onChange?.(item.id);
									setAnchorEl(null);
								}}
								sx={{
									justifyContent: "flex-start",
									gap: 0.75,
									minHeight: 28,
									height: 28,
									px: 0.75,
									py: 0,
									borderRadius: 1,
									textTransform: "none",
									fontSize: 11.5,
									fontWeight: active ? 700 : 500,
									bgcolor: active ? "#323440" : "transparent",
									color: active ? "#ffffff" : "#c5c6ce",
									border: "1px solid",
									borderColor: active ? "#f47a28" : "transparent",
									"&:hover": { bgcolor: active ? "#3c3f4d" : "#2a2b34" },
								}}
							>
								<Box
									component="span"
									aria-hidden="true"
									sx={{
										width: 10,
										height: 10,
										borderRadius: "50%",
										flexShrink: 0,
										bgcolor: item.swatch,
										border: `1px solid ${item.swatchBorder}`,
									}}
								/>
								<span>{item.label}</span>
							</Button>
						);
					})}
				</Stack>
			</Popover>
		</>
	);
}
