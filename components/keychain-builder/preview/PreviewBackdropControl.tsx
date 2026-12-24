import { Box, Button, Stack } from "@mui/material";
import { STAGE_BACKDROP_LIST, type StageBackdropId } from "./stageView";

type Props = {
	backdrop: StageBackdropId;
	onChange?: (backdrop: StageBackdropId) => void;
	disabled?: boolean;
};

export function PreviewBackdropControl({ backdrop, onChange, disabled = false }: Props) {
	return (
		<Stack
			role="group"
			aria-label="Nền sân khấu"
			direction="row"
			spacing={0.25}
			flexShrink={0}
			sx={{
				p: 0,
				bgcolor: "#22232a",
				border: "1px solid #36373e",
				borderRadius: 1.25,
				flexWrap: "nowrap",
			}}
		>
			{STAGE_BACKDROP_LIST.map((item) => {
				const active = backdrop === item.id;
				return (
					<Button
						key={item.id}
						size="small"
						disabled={disabled}
						aria-pressed={active}
						aria-label={`Nền sân khấu ${item.label}`}
						title={`Nền ${item.label}`}
						onClick={() => onChange?.(item.id)}
						sx={{
							minWidth: { xs: 44, md: 0 },
							minHeight: { xs: 44, md: 28 },
							height: { xs: 44, md: 28 },
							px: { xs: 1, md: 0.75 },
							py: 0,
							gap: 0.5,
							whiteSpace: "nowrap",
							flexShrink: 0,
							lineHeight: 1,
							fontSize: { xs: 12, md: 11 },
							fontWeight: active ? 700 : 500,
							borderRadius: "9px",
							bgcolor: active ? "#383a46" : "transparent",
							color: active ? "#ffffff" : "#c5c6ce",
							outline: active ? "1px solid #f47a28" : "none",
							outlineOffset: -1,
							"&:hover": { bgcolor: active ? "#424554" : "#303139" },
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
	);
}
