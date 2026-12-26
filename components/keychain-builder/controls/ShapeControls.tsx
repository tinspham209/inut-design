import { Box, Button, Slider, Stack, TextField, Typography } from "@mui/material";
import Image from "next/image";
import { FRAMES } from "@/data/keychain/catalog";
import {
	borderMmToCutBorderPx,
	DIE_CUT_BORDER_STEP_MM,
	DIE_CUT_MIN_BORDER_MM,
	getEffectiveDieCutBorderMm,
	getMaxDieCutBorderMm,
	getMaxFrameCutBorderPx,
	normalizeDieCutBorderMm,
} from "../geometry/borderPolicy";
import type { KeychainAction, KeychainConfig } from "../types";

export function ShapeControls({
	config,
	onChange,
	adjustmentNotice,
}: {
	config: KeychainConfig;
	onChange: (action: KeychainAction) => void;
	adjustmentNotice?: string | null;
}) {
	const isDieCut = config.shape.type === "die-cut";
	const cutBorderPx = Math.round(config.cutBorderPx ?? 20);
	const maxCutBorderPx = getMaxFrameCutBorderPx(config.sizeCm);
	const borderMm = getEffectiveDieCutBorderMm(config);
	const maxBorderMm = getMaxDieCutBorderMm(config.sizeCm);

	const setFrameCutBorderPx = (value: number) =>
		onChange({
			type: "set-cut-border",
			cutBorderPx: Math.min(maxCutBorderPx, Math.max(0, Number.isFinite(value) ? value : 0)),
		});
	const setDieCutBorderMm = (valueMm: number) => {
		const normalized = normalizeDieCutBorderMm(valueMm, config.sizeCm);
		onChange({
			type: "set-cut-border",
			cutBorderPx: borderMmToCutBorderPx(normalized),
		});
	};

	return (
		<Stack spacing={{ xs: 0.75, md: 0.35 }}>
			<Typography variant="caption" color="grey.400" sx={{ fontSize: 10.5 }}>
				Kiểu tạo hình
			</Typography>
			<Stack direction="row" spacing={{ xs: 0.4, md: 0.4 }}>
				<Button
					fullWidth
					size="small"
					variant="outlined"
					aria-pressed={config.shape.type === "frame"}
					onClick={() =>
						onChange({
							type: "select-frame",
							frameId: config.shape.type === "frame" ? config.shape.frameId : "heart",
						})
					}
					sx={{
						flex: "1 1 0",
						minWidth: 0,
						minHeight: { xs: 34, md: 26 },
						px: { xs: 0.5, md: 0.65 },
						justifyContent: "center",
						whiteSpace: "nowrap",
						fontSize: { xs: 11.5, md: 11.5 },
						lineHeight: 1.1,
						borderColor: config.shape.type === "frame" ? "#f47a28" : "#41424a",
						color: "white",
						bgcolor: "#202127",
					}}
				>
					▱ &nbsp; Khung có sẵn
				</Button>
				<Button
					fullWidth
					size="small"
					variant="outlined"
					aria-pressed={isDieCut}
					onClick={() => onChange({ type: "select-die-cut" })}
					sx={{
						flex: "1 1 0",
						minWidth: 0,
						minHeight: { xs: 34, md: 26 },
						px: { xs: 0.5, md: 0.65 },
						justifyContent: "center",
						whiteSpace: "nowrap",
						fontSize: { xs: 11.5, md: 11.5 },
						lineHeight: 1.1,
						borderColor: isDieCut ? "#f47a28" : "#41424a",
						color: "white",
						bgcolor: "#202127",
					}}
				>
					✧ &nbsp; Cắt theo ảnh
				</Button>
			</Stack>
			{config.shape.type === "frame" && (
				<>
					<Typography variant="caption" color="grey.400">
						Chọn hình khung
					</Typography>
					<Box
						sx={{
							display: "grid",
							gridTemplateColumns: { xs: "repeat(5, minmax(0, 1fr))", md: "repeat(9, minmax(0, 1fr))" },
							gap: { xs: 0.5, md: 0.35 },
							maxHeight: { xs: 164, md: "none" },
							overflowY: "auto",
							pr: 0.25,
							"& button": { minHeight: { md: 30 } },
						}}
					>
						{FRAMES.map((frame) => (
							<Button
								key={frame.id}
								title={frame.label}
								aria-label={frame.label}
								aria-pressed={config.shape.type === "frame" && config.shape.frameId === frame.id}
								onClick={() => onChange({ type: "select-frame", frameId: frame.id })}
								sx={{
									minWidth: 0,
									minHeight: { xs: 48, md: 30 },
									p: { xs: 0.5, md: 0.25 },
									border: "1px solid",
									borderColor:
										config.shape.type === "frame" && config.shape.frameId === frame.id
											? "#f47a28"
											: "#36373e",
									bgcolor: "#22232a",
									borderRadius: 1,
								}}
							>
								<Image src={frame.src} alt="" width={24} height={24} unoptimized style={{ objectFit: "contain" }} />
							</Button>
						))}
					</Box>
				</>
			)}
			<Stack spacing={{ xs: 0.25, md: 0.1 }} sx={{ mt: { xs: 0.5, md: 0.25 } }}>
				<Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
					<Typography variant="caption" color="grey.300">
						{isDieCut ? "Viền cắt" : "Cut border"}
					</Typography>
					<Stack direction="row" alignItems="center" spacing={0.5}>
						{isDieCut ? (
							<>
								<TextField
									size="small"
									type="number"
									value={Number(borderMm.toFixed(1))}
									onChange={(event) => setDieCutBorderMm(Number(event.target.value))}
									inputProps={{
										min: DIE_CUT_MIN_BORDER_MM,
										max: maxBorderMm,
										step: DIE_CUT_BORDER_STEP_MM,
										"aria-label": "Viền cắt (mm)",
									}}
									sx={{
										width: 70,
										"& .MuiInputBase-root": { height: { xs: 44, md: 30 } },
										"& input": { py: 0.25, px: 0.5, textAlign: "center", color: "white" },
										".MuiOutlinedInput-notchedOutline": { borderColor: "#41424a" },
									}}
								/>
								<Typography variant="caption" color="grey.400">
									mm
								</Typography>
							</>
						) : (
							<>
								<TextField
									size="small"
									type="number"
									value={Math.min(cutBorderPx, maxCutBorderPx)}
									onChange={(event) => setFrameCutBorderPx(Number(event.target.value))}
									inputProps={{ min: 0, max: maxCutBorderPx, step: 1, "aria-label": "Cut border" }}
									sx={{
										width: 66,
										"& .MuiInputBase-root": { height: { xs: 44, md: 30 } },
										"& input": { py: 0.25, px: 0.5, textAlign: "center", color: "white" },
										".MuiOutlinedInput-notchedOutline": { borderColor: "#41424a" },
									}}
								/>
								<Typography variant="caption" color="grey.400">
									px
								</Typography>
							</>
						)}
					</Stack>
				</Stack>
				{isDieCut ? (
					<Slider
						aria-label="Viền cắt (mm)"
						value={borderMm}
						min={DIE_CUT_MIN_BORDER_MM}
						max={maxBorderMm}
						step={DIE_CUT_BORDER_STEP_MM}
						onChange={(_, value) => setDieCutBorderMm(Array.isArray(value) ? value[0] : value)}
						sx={{
							color: "#f47a28",
							py: 0.5,
							height: 3,
							"& .MuiSlider-thumb": {
								width: { xs: 44, md: 14 },
								height: { xs: 44, md: 14 },
								bgcolor: { xs: "transparent", md: "#f47a28" },
								"&:before": {
									width: { xs: 14, md: "auto" },
									height: { xs: 14, md: "auto" },
									borderRadius: "50%",
									bgcolor: { xs: "#f47a28", md: "transparent" },
									boxShadow: "none",
								},
							},
							"& .MuiSlider-rail": { opacity: 0.45 },
						}}
					/>
				) : (
					<Slider
						aria-label="Cut border"
						value={Math.min(cutBorderPx, maxCutBorderPx)}
						min={0}
						max={maxCutBorderPx}
						step={1}
						onChange={(_, value) => setFrameCutBorderPx(Array.isArray(value) ? value[0] : value)}
						sx={{
							color: "#f47a28",
							py: 0.5,
							height: 3,
							"& .MuiSlider-thumb": {
								width: { xs: 44, md: 14 },
								height: { xs: 44, md: 14 },
								bgcolor: { xs: "transparent", md: "#f47a28" },
								"&:before": {
									width: { xs: 14, md: "auto" },
									height: { xs: 14, md: "auto" },
									borderRadius: "50%",
									bgcolor: { xs: "#f47a28", md: "transparent" },
									boxShadow: "none",
								},
							},
							"& .MuiSlider-rail": { opacity: 0.45 },
						}}
					/>
				)}
				{isDieCut && adjustmentNotice && (
					<Typography
						variant="caption"
						role="status"
						data-diecut-adjustment-notice="true"
						sx={{ color: "#ffbe8c", fontSize: 11, lineHeight: 1.35, display: "block", pt: 0.25 }}
					>
						{adjustmentNotice}
					</Typography>
				)}
			</Stack>
		</Stack>
	);
}
