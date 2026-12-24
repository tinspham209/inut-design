import type { RefObject } from "react";
import { Box, Button, Stack } from "@mui/material";
import { getVariantLabel, type VariantSlotId } from "../image/variantComparison";

type Props = {
	hasTwo: boolean;
	activeId: VariantSlotId;
	canCreate: boolean;
	compareButtonRef?: RefObject<HTMLButtonElement | null>;
	onCreateB: () => void;
	onSelect: (id: VariantSlotId) => void;
	onOpenCompare: () => void;
	onDeleteActive: () => void;
};

export function VariantCompareBar({
	hasTwo,
	activeId,
	canCreate,
	compareButtonRef,
	onCreateB,
	onSelect,
	onOpenCompare,
	onDeleteActive,
}: Props) {
	if (!hasTwo && !canCreate) {
		return null;
	}

	const activeLabel = getVariantLabel(activeId);

	return (
		<Stack
			data-variant-compare-bar="true"
			direction="row"
			spacing={0.5}
			alignItems="center"
			justifyContent={hasTwo ? "space-between" : "flex-end"}
			flexWrap="nowrap"
			sx={{
				minHeight: { xs: 44, md: 32 },
				px: { xs: 0.5, md: 0.75 },
				py: 0,
				bgcolor: "#191a20",
				border: "1px solid #2c2d34",
				borderRadius: 1.5,
				minWidth: 0,
				overflowX: "auto",
				overflowY: "hidden",
				scrollbarWidth: "none",
				"&::-webkit-scrollbar": { display: "none" },
				"&& .MuiButton-root": {
					minHeight: { xs: 44, md: 26 },
					minWidth: { xs: 44, md: "auto" },
					py: 0,
					whiteSpace: "nowrap",
					flexShrink: 0,
					textTransform: "none",
					fontSize: { xs: 11.5, md: 12 },
					lineHeight: 1.1,
				},
			}}
		>
			{!hasTwo ? (
				<Button
					size="small"
					variant="outlined"
					aria-label="Tạo Phương án B để so sánh"
					onClick={onCreateB}
					sx={{
						px: { xs: 1.25, md: 1.25 },
						borderColor: "#4f515e",
						bgcolor: "#22232a",
						color: "#ffbe8c",
						fontWeight: 600,
						borderRadius: 1.25,
						"&:hover": {
							borderColor: "#f47a28",
							bgcolor: "#2a2b34",
						},
					}}
				>
					+ So sánh A/B
				</Button>
			) : (
				<>
					<Stack
						role="group"
						aria-label="Chọn phương án so sánh"
						direction="row"
						spacing={0.25}
						flexShrink={0}
						sx={{
							p: 0,
							bgcolor: "#121318",
							border: "1px solid #34353d",
							borderRadius: 1.25,
						}}
					>
						{(["A", "B"] as const).map((slotId) => {
							const active = activeId === slotId;
							const label = getVariantLabel(slotId);
							return (
								<Button
									key={slotId}
									size="small"
									data-variant-slot={slotId}
									aria-label={label}
									aria-pressed={active}
									variant={active ? "contained" : "text"}
									onClick={() => onSelect(slotId)}
									sx={{
										px: { xs: 0.9, sm: 1.1, md: 1.1 },
										borderRadius: 1,
										bgcolor: active ? "#f47a28" : "transparent",
										color: active ? "#111217" : "#e8e9f0",
										fontWeight: active ? 700 : 600,
										"&:hover": {
											bgcolor: active ? "#ff8a36" : "#272932",
										},
									}}
								>
									<Box component="span" sx={{ display: { xs: "inline", sm: "none" } }}>
										PA {slotId}
									</Box>
									<Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
										{label}
									</Box>
								</Button>
							);
						})}
					</Stack>
					<Stack direction="row" spacing={0.5} alignItems="center" flexShrink={0}>
						<Button
							ref={compareButtonRef}
							size="small"
							variant="outlined"
							aria-label="Đối chiếu Phương án A và B"
							onClick={onOpenCompare}
							sx={{
								px: { xs: 0.9, md: 1.1 },
								borderColor: "#4f515e",
								bgcolor: "#22232a",
								color: "#ffbe8c",
								fontWeight: 600,
								borderRadius: 1.25,
								"&:hover": {
									borderColor: "#f47a28",
									bgcolor: "#2a2b34",
								},
							}}
						>
							Đối chiếu
						</Button>
						<Button
							size="small"
							variant="outlined"
							aria-label={`Xóa phương án đang chọn (${activeLabel})`}
							onClick={onDeleteActive}
							sx={{
								px: { xs: 0.85, md: 1 },
								borderColor: "#6e3939",
								bgcolor: "#261b1d",
								color: "#ff9f96",
								fontWeight: 600,
								borderRadius: 1.25,
								"&:hover": {
									borderColor: "#ff8a80",
									bgcolor: "#332124",
								},
							}}
						>
							Xóa {activeId}
						</Button>
					</Stack>
				</>
			)}
		</Stack>
	);
}
