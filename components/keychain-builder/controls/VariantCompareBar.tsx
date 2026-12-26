import type { RefObject } from "react";
import { Box, Button, Stack } from "@mui/material";
import { getVariantLabel, type VariantSlotId } from "../image/variantComparison";

type Props = {
	hasTwo: boolean;
	activeId: VariantSlotId;
	canCreate: boolean;
	compareButtonRef?: RefObject<HTMLButtonElement | null>;
	inspectionEnabled?: boolean;
	inspectionButtonRef?: RefObject<HTMLButtonElement | null>;
	onToggleInspection?: () => void;
	pilotModeEnabled?: boolean;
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
	inspectionEnabled = false,
	inspectionButtonRef,
	onToggleInspection,
	pilotModeEnabled = false,
	onCreateB,
	onSelect,
	onOpenCompare,
	onDeleteActive,
}: Props) {
	if (!hasTwo && !canCreate && !onToggleInspection) {
		return null;
	}

	const activeLabel = getVariantLabel(activeId);

	return (
		<Stack
			data-variant-compare-bar="true"
			direction="row"
			spacing={0.4}
			alignItems="center"
			justifyContent={hasTwo ? "space-between" : "flex-end"}
			flexWrap="nowrap"
			sx={{
				minHeight: { xs: 30, md: 26 },
				px: { xs: 0.5, md: 0.6 },
				py: 0.2,
				bgcolor: "#191a20",
				border: "1px solid #2c2d34",
				borderRadius: 1.25,
				minWidth: 0,
				overflowX: "auto",
				overflowY: "hidden",
				scrollbarWidth: "none",
				"&::-webkit-scrollbar": { display: "none" },
				"&& .MuiButton-root": {
					minHeight: { xs: 26, md: 22 },
					height: { xs: 26, md: 22 },
					minWidth: "auto",
					py: 0,
					whiteSpace: "nowrap",
					flexShrink: 0,
					textTransform: "none",
					fontSize: { xs: 10.5, md: 11 },
					lineHeight: 1.1,
					boxShadow: "none",
					"&:focus-visible": {
						outline: "2px solid #f47a28",
						outlineOffset: -2,
					},
				},
			}}
		>
			{hasTwo ? (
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
						{onToggleInspection && (
							<Button
								ref={inspectionButtonRef}
								size="small"
								data-tech-inspection-toggle="true"
								aria-pressed={inspectionEnabled}
								aria-label={
									pilotModeEnabled
										? "Bật hoặc tắt kiểm tra kỹ thuật nháp (Chế độ Pilot nội bộ)"
										: "Bật hoặc tắt kiểm tra kỹ thuật nháp"
								}
								variant="outlined"
								onClick={onToggleInspection}
								sx={{
									px: { xs: 0.9, md: 1.1 },
									borderColor: inspectionEnabled ? "#f47a28" : "#525663",
									bgcolor: inspectionEnabled ? "#3a2e18" : "#22232a",
									color: inspectionEnabled ? "#ffd58a" : "#e6e7ee",
									fontWeight: 600,
									borderRadius: 1.25,
									boxShadow: "none",
									"&:hover": {
										borderColor: "#ffd58a",
										bgcolor: inspectionEnabled ? "#47381d" : "#2a2b34",
										boxShadow: "none",
									},
								}}
							>
								Kỹ thuật (nháp)
								{pilotModeEnabled && (
									<Box
										component="span"
										data-pilot-toggle-badge="true"
										sx={{
											ml: 0.5,
											px: 0.5,
											py: 0.05,
											borderRadius: 0.75,
											bgcolor: "#f47a28",
											color: "#111217",
											fontSize: 9.5,
											fontWeight: 800,
											lineHeight: 1.2,
										}}
									>
										Pilot
									</Box>
								)}
							</Button>
						)}
					</Stack>
				</>
			) : (
				<Stack direction="row" spacing={0.5} alignItems="center" flexShrink={0}>
					{canCreate && (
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
					)}
					{onToggleInspection && (
						<Button
							ref={inspectionButtonRef}
							size="small"
							data-tech-inspection-toggle="true"
							aria-pressed={inspectionEnabled}
							aria-label={
								pilotModeEnabled
									? "Bật hoặc tắt kiểm tra kỹ thuật nháp (Chế độ Pilot nội bộ)"
									: "Bật hoặc tắt kiểm tra kỹ thuật nháp"
							}
							variant="outlined"
							onClick={onToggleInspection}
							sx={{
								px: { xs: 1.0, md: 1.15 },
								borderColor: inspectionEnabled ? "#f47a28" : "#525663",
								bgcolor: inspectionEnabled ? "#3a2e18" : "#22232a",
								color: inspectionEnabled ? "#ffd58a" : "#e6e7ee",
								fontWeight: 600,
								borderRadius: 1.25,
								boxShadow: "none",
								"&:hover": {
									borderColor: "#ffd58a",
									bgcolor: inspectionEnabled ? "#47381d" : "#2a2b34",
									boxShadow: "none",
								},
							}}
						>
							Kỹ thuật (nháp)
							{pilotModeEnabled && (
								<Box
									component="span"
									data-pilot-toggle-badge="true"
									sx={{
										ml: 0.5,
										px: 0.5,
										py: 0.05,
										borderRadius: 0.75,
										bgcolor: "#f47a28",
										color: "#111217",
										fontSize: 9.5,
										fontWeight: 800,
										lineHeight: 1.2,
									}}
								>
									Pilot
								</Box>
							)}
						</Button>
					)}
				</Stack>
			)}
		</Stack>
	);
}
