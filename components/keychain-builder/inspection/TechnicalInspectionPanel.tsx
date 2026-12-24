import { Box, Button, Chip, Divider, Stack, Typography } from "@mui/material";
import type { ProductionRolloutGateResult } from "@/data/keychain/workshopRollout";
import { getVariantLabel, type VariantSlotId } from "../image/variantComparison";
import type { EffectiveSourceDpiReport } from "./dimensions";
import type { TechnicalOverlayLayers } from "./overlay2d";
import type { TechnicalPreflightIssue } from "./preflight";
import type { TechnicalInspectionResult } from "./useTechnicalInspection";

type Props = {
	inspection: TechnicalInspectionResult;
	layers: TechnicalOverlayLayers;
	onToggleLayer: (layer: keyof TechnicalOverlayLayers) => void;
	activeVariantId: VariantSlotId;
	hasTwoVariants: boolean;
	activePreview: "2d" | "3d";
	onSwitchTo2d?: () => void;
	onClose?: () => void;
	compact?: boolean;
	pilotModeEnabled?: boolean;
	rolloutGate?: ProductionRolloutGateResult;
	onOpenPilotExport?: () => void;
};

const LAYER_ITEMS: Array<{
	id: keyof TechnicalOverlayLayers;
	label: string;
	legend: string;
	swatch: "dashed-red" | "yellow-ring" | "cyan-hatch" | "dark-chip";
}> = [
	{ id: "cutPath", label: "Đường cắt", legend: "Nét đứt đỏ", swatch: "dashed-red" },
	{ id: "hole", label: "Lỗ & tai", legend: "Vòng vàng Ø4", swatch: "yellow-ring" },
	{ id: "whiteMask", label: "Mask trắng", legend: "Gạch chéo cyan", swatch: "cyan-hatch" },
	{ id: "orientation", label: "Hướng mặt", legend: "Nhãn đáy sân khấu", swatch: "dark-chip" },
];

function LayerSwatch({ kind }: { kind: (typeof LAYER_ITEMS)[number]["swatch"] }) {
	if (kind === "dashed-red") {
		return (
			<Box
				aria-hidden="true"
				sx={{
					width: 14,
					height: 0,
					borderTop: "2px dashed #ff453a",
					flexShrink: 0,
				}}
			/>
		);
	}
	if (kind === "yellow-ring") {
		return (
			<Box
				aria-hidden="true"
				sx={{
					width: 11,
					height: 11,
					borderRadius: "50%",
					border: "2px solid #ffd60a",
					flexShrink: 0,
				}}
			/>
		);
	}
	if (kind === "cyan-hatch") {
		return (
			<Box
				aria-hidden="true"
				sx={{
					width: 12,
					height: 12,
					borderRadius: 0.5,
					border: "1px solid #00d1ff",
					background:
						"repeating-linear-gradient(-45deg, rgba(0,209,255,0.45) 0 3px, rgba(16,17,22,0.85) 3px 5px)",
					flexShrink: 0,
				}}
			/>
		);
	}
	return (
		<Box
			aria-hidden="true"
			sx={{
				width: 12,
				height: 8,
				borderRadius: 999,
				bgcolor: "#101116",
				border: "1px solid #9aa0ae",
				flexShrink: 0,
			}}
		/>
	);
}

function getDpiBadge(status: EffectiveSourceDpiReport["status"]) {
	if (status === "error") {
		return { label: "Thấp (lỗi nháp)", color: "#ff9f96", border: "#9e3b38", bg: "rgba(158,59,56,0.22)" };
	}
	if (status === "warning") {
		return { label: "Cảnh báo nháp", color: "#ffd58a", border: "#8f6924", bg: "rgba(143,105,36,0.22)" };
	}
	return { label: "Tham khảo đạt", color: "#a5e6b4", border: "#2f6e44", bg: "rgba(47,110,68,0.22)" };
}

function getSeverityMeta(severity: TechnicalPreflightIssue["severity"]) {
	if (severity === "error") {
		return { label: "Lỗi nháp", color: "#ff9f96", border: "#9e3b38", bg: "rgba(158,59,56,0.20)" };
	}
	if (severity === "warning") {
		return { label: "Cảnh báo", color: "#ffd58a", border: "#8f6924", bg: "rgba(143,105,36,0.18)" };
	}
	return { label: "Lưu ý", color: "#b6d8ff", border: "#3d5e87", bg: "rgba(61,94,135,0.18)" };
}

function DpiCard({ title, report }: { title: string; report: EffectiveSourceDpiReport }) {
	const badge = getDpiBadge(report.status);
	return (
		<Box
			data-tech-dpi-card={report.faceRole}
			sx={{
				p: 0.9,
				borderRadius: 1.5,
				bgcolor: "#14151b",
				border: `1px solid ${badge.border}`,
			}}
		>
			<Stack direction="row" justifyContent="space-between" alignItems="center" spacing={0.5} flexWrap="wrap">
				<Typography variant="caption" sx={{ color: "#e6e7ee", fontWeight: 700, fontSize: 11.5 }}>
					{title}
				</Typography>
				<Box
					component="span"
					sx={{
						px: 0.75,
						py: 0.15,
						borderRadius: 999,
						bgcolor: badge.bg,
						border: `1px solid ${badge.border}`,
						color: badge.color,
						fontSize: 10.5,
						fontWeight: 700,
					}}
				>
					{badge.label} · {report.effectiveDpi} DPI
				</Box>
			</Stack>
			<Typography variant="caption" sx={{ display: "block", color: "#c2c5d1", fontSize: 10.5, mt: 0.35, lineHeight: 1.35 }}>
				Nguồn: {report.naturalWidth}×{report.naturalHeight} px · Vùng vẽ: {report.drawnWidthMm.toFixed(1)}×{report.drawnHeightMm.toFixed(1)} mm (DPI X/Y: {Math.round(report.dpiX)}/{Math.round(report.dpiY)})
			</Typography>
			<Typography variant="caption" sx={{ display: "block", color: "#aeb2c0", fontSize: 10, mt: 0.25, lineHeight: 1.3 }}>
				{report.noteVi}
			</Typography>
		</Box>
	);
}

/**
 * Progressive-disclosure Technical Inspection Draft panel.
 * Clearly discloses unapproved-draft status and unresolved B01–B13 blockers,
 * and never blocks customer preview, PNG export, or dual-face customer proof.
 */
export function TechnicalInspectionPanel({
	inspection,
	layers,
	onToggleLayer,
	activeVariantId,
	hasTwoVariants,
	activePreview,
	onSwitchTo2d,
	onClose,
	compact = false,
	pilotModeEnabled = false,
	rolloutGate,
	onOpenPilotExport,
}: Props) {
	const { profile, loading, error, dimensions, frontDpi, backDpi, whiteMaskBundle, preflight } = inspection;
	const variantLabel = getVariantLabel(activeVariantId);
	const whiteMask = whiteMaskBundle?.analysis;

	return (
		<Box
			data-tech-inspection-panel="true"
			role="region"
			aria-label="Bảng kiểm tra kỹ thuật nháp"
			sx={{
				display: "flex",
				flexDirection: "column",
				gap: 1,
				color: "#f2f3f7",
				minWidth: 0,
			}}
		>
			{/* Header & Unapproved-Draft Banner */}
			<Stack
				direction="row"
				justifyContent="space-between"
				alignItems="flex-start"
				spacing={1}
				sx={{
					p: 0.9,
					borderRadius: 1.5,
					bgcolor: "#231f16",
					border: "1px solid #8f6924",
				}}
			>
				<Box sx={{ minWidth: 0 }}>
					<Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" sx={{ mb: 0.25 }}>
						<Typography variant="caption" sx={{ color: "#ffd58a", fontWeight: 800, fontSize: 11.5 }}>
							{profile.labelVi}
						</Typography>
						<Chip
							size="small"
							label={`${profile.revision} · ${profile.approval}`}
							sx={{
								height: 20,
								fontSize: 10,
								fontWeight: 700,
								bgcolor: "#14151b",
								color: "#f4f5f8",
								border: "1px solid #525663",
							}}
						/>
						{hasTwoVariants && (
							<Chip
								size="small"
								data-tech-variant-badge="true"
								label={variantLabel}
								sx={{
									height: 20,
									fontSize: 10,
									fontWeight: 700,
									bgcolor: "#f47a28",
									color: "#111217",
								}}
							/>
						)}
					</Stack>
					<Typography variant="caption" sx={{ display: "block", color: "#e8dfc8", fontSize: 10.5, lineHeight: 1.35 }}>
						{profile.disclaimerVi}
					</Typography>
				</Box>
				{onClose && !compact && (
					<Button
						size="small"
						onClick={onClose}
						aria-label="Đóng bảng kiểm tra kỹ thuật nháp"
						sx={{
							minHeight: { xs: 44, md: 28 },
							minWidth: { xs: 44, md: "auto" },
							px: 1,
							color: "#ffbe8c",
							flexShrink: 0,
						}}
					>
						Ẩn
					</Button>
				)}
			</Stack>

			{/* Internal-only pilot export entry — strictly hidden unless ?pilot=1 */}
			{pilotModeEnabled && onOpenPilotExport && (
				<Box
					data-pilot-panel-entry="true"
					sx={{
						p: 0.9,
						borderRadius: 1.5,
						bgcolor: "#2b1d12",
						border: "1px solid #c2410c",
					}}
				>
					<Stack
						direction={{ xs: "column", sm: "row" }}
						spacing={0.75}
						alignItems={{ xs: "stretch", sm: "center" }}
						justifyContent="space-between"
					>
						<Box sx={{ minWidth: 0 }}>
							<Typography
								variant="caption"
								sx={{ display: "block", color: "#ffedd5", fontWeight: 800, fontSize: 11.5 }}
							>
								Xuất gói Pilot nội bộ (INTERNAL_DRAFT_ONLY)
							</Typography>
							<Typography
								variant="caption"
								sx={{ display: "block", color: "#fed7aa", fontSize: 10.5, lineHeight: 1.35 }}
							>
								Đóng gói cục bộ SVG mm phẳng + PNG/mask 300 DPI + proof + manifest SHA-256 (chưa
								duyệt xưởng B01–B13).
							</Typography>
							{rolloutGate && (
								<Typography
									variant="caption"
									data-pilot-rollout-status={rolloutGate.state}
									sx={{
										display: "block",
										mt: 0.35,
										color: rolloutGate.misconfiguredEnvFallback ? "#ffb4ae" : "#ffe0a3",
										fontSize: 10.5,
										fontWeight: 700,
										lineHeight: 1.3,
									}}
								>
									{rolloutGate.verifiedBlockerCount}/{rolloutGate.totalBlockerCount} B01–B13 ·{" "}
									{rolloutGate.stateLabelVi} · Chế độ: {rolloutGate.effectiveMode}
								</Typography>
							)}
						</Box>
						<Button
							size="small"
							data-pilot-open-dialog="true"
							variant="contained"
							onClick={onOpenPilotExport}
							sx={{
								minHeight: { xs: 44, md: 34 },
								px: 1.25,
								bgcolor: "#f47a28",
								color: "#111217",
								fontWeight: 800,
								whiteSpace: "nowrap",
								flexShrink: 0,
								"&:hover": { bgcolor: "#ff8a36" },
							}}
						>
							Mở xuất gói pilot (ZIP nháp)
						</Button>
					</Stack>
				</Box>
			)}

			{/* 3D notice with one-click switch to 2D overlays */}
			{activePreview === "3d" && onSwitchTo2d && (
				<Stack
					direction={{ xs: "column", sm: "row" }}
					spacing={0.75}
					alignItems={{ xs: "stretch", sm: "center" }}
					justifyContent="space-between"
					sx={{
						p: 0.85,
						borderRadius: 1.5,
						bgcolor: "#151d2b",
						border: "1px solid #3d5e87",
					}}
				>
					<Typography variant="caption" sx={{ color: "#cfe3ff", fontSize: 11, lineHeight: 1.35 }}>
						Đang xem 3D. Số đo và preflight vẫn cập nhật; chuyển về 2D để xem các lớp overlay kỹ thuật.
					</Typography>
					<Button
						size="small"
						variant="contained"
						onClick={onSwitchTo2d}
						sx={{
							minHeight: { xs: 44, md: 28 },
							px: 1.25,
							bgcolor: "#f47a28",
							color: "#111217",
							fontWeight: 700,
							whiteSpace: "nowrap",
							flexShrink: 0,
							"&:hover": { bgcolor: "#ff8a36" },
						}}
					>
						Chuyển sang 2D để xem lớp kỹ thuật
					</Button>
				</Stack>
			)}

			{/* 2D Overlay Layer Toggles */}
			<Box>
				<Typography variant="caption" sx={{ display: "block", color: "#c2c5d1", fontWeight: 700, mb: 0.5, fontSize: 11 }}>
					Lớp kiểm tra 2D (tạm thời, không lưu vào file xuất)
				</Typography>
				<Box
					role="group"
					aria-label="Lớp kiểm tra kỹ thuật 2D"
					sx={{
						display: "grid",
						gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(4, minmax(0, 1fr))" },
						gap: 0.6,
					}}
				>
					{LAYER_ITEMS.map((item) => {
						const pressed = layers[item.id];
						return (
							<Button
								key={item.id}
								size="small"
								data-tech-layer-toggle={item.id}
								aria-pressed={pressed}
								variant="outlined"
								onClick={() => onToggleLayer(item.id)}
								sx={{
									minHeight: { xs: 44, md: 34 },
									px: 0.8,
									py: 0.35,
									justifyContent: "flex-start",
									textAlign: "left",
									textTransform: "none",
									borderRadius: 1.25,
									boxShadow: "none",
									borderWidth: 1,
									borderStyle: "solid",
									borderColor: pressed ? "#f47a28" : "#434652",
									bgcolor: pressed ? "#2a231c" : "#14151b",
									color: pressed ? "#fff" : "#d0d3de",
									"&:hover": {
										borderColor: "#f47a28",
										bgcolor: pressed ? "#352c22" : "#1e2029",
										boxShadow: "none",
									},
								}}
							>
								<Stack direction="row" spacing={0.65} alignItems="center" sx={{ minWidth: 0 }}>
									<LayerSwatch kind={item.swatch} />
									<Box sx={{ minWidth: 0 }}>
										<Typography variant="caption" sx={{ display: "block", fontSize: 11, fontWeight: 700, lineHeight: 1.15 }}>
											{item.label}
										</Typography>
										<Typography variant="caption" sx={{ display: "block", fontSize: 9.5, color: "#aeb2c0", lineHeight: 1.1 }}>
											{pressed ? "Đang bật" : item.legend}
										</Typography>
									</Box>
								</Stack>
							</Button>
						);
					})}
				</Box>
			</Box>

			{error && (
				<Typography role="alert" variant="caption" sx={{ color: "#ff9f96", fontSize: 11 }}>
					{error}
				</Typography>
			)}
			{loading && (
				<Typography role="status" variant="caption" sx={{ color: "#c2c5d1", fontSize: 11 }}>
					Đang tính toán số đo mm, DPI nguồn và mask mực trắng nháp…
				</Typography>
			)}

			{/* Physical Dimensions & Hardware-Lug Report */}
			{dimensions && (
				<Box
					data-tech-dimensions="true"
					sx={{
						p: 0.9,
						borderRadius: 1.5,
						bgcolor: "#14151b",
						border: "1px solid #2e303a",
					}}
				>
					<Typography variant="caption" sx={{ display: "block", color: "#e6e7ee", fontWeight: 700, fontSize: 11.5, mb: 0.5 }}>
						Kích thước & tai treo (mm — giữ nguyên hình học hiện hành)
					</Typography>
					<Box
						sx={{
							display: "grid",
							gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
							gap: 0.5,
						}}
					>
						<Typography variant="caption" sx={{ color: "#d5d7e2", fontSize: 11 }}>
							<strong>Biên cắt gồm tai:</strong> {dimensions.finishedBoundsMm.widthMm.toFixed(1)} × {dimensions.finishedBoundsMm.heightMm.toFixed(1)} mm{" "}
							<Box component="span" sx={{ color: "#aeb2c0" }}>(chờ chốt B02)</Box>
						</Typography>
						<Typography variant="caption" sx={{ color: "#d5d7e2", fontSize: 11 }}>
							<strong>Vùng in thực:</strong> {dimensions.artworkBoundsMm.widthMm.toFixed(1)} × {dimensions.artworkBoundsMm.heightMm.toFixed(1)} mm
						</Typography>
						<Typography variant="caption" sx={{ color: "#d5d7e2", fontSize: 11 }}>
							<strong>Lỗ treo:</strong> Ø{dimensions.holeMetrics.diameterMm.toFixed(1)} mm · Tâm ({dimensions.holeMetrics.centerMm.cx.toFixed(1)}, {dimensions.holeMetrics.centerMm.cy.toFixed(1)}) mm
						</Typography>
						<Typography variant="caption" sx={{ color: "#d5d7e2", fontSize: 11 }}>
							<strong>Độ dày mica:</strong> {dimensions.thicknessMm} mm
						</Typography>
					</Box>
					<Divider sx={{ my: 0.55, borderColor: "#262832" }} />
					<Typography variant="caption" sx={{ display: "block", color: "#ffd58a", fontSize: 10.5, lineHeight: 1.35 }}>
						{dimensions.holeMetrics.noteVi}
					</Typography>
					<Typography variant="caption" sx={{ display: "block", color: "#c2c5d1", fontSize: 10.5, mt: 0.25, lineHeight: 1.35 }}>
						{dimensions.borderMetrics.noteVi}
					</Typography>
				</Box>
			)}

			{/* Effective Source DPI */}
			{(frontDpi || backDpi) && (
				<Stack spacing={0.6}>
					{frontDpi && <DpiCard title="Độ phân giải nguồn · Mặt trước" report={frontDpi} />}
					{backDpi && <DpiCard title="Độ phân giải nguồn · Mặt sau riêng" report={backDpi} />}
				</Stack>
			)}

			{/* White Mask Summary */}
			{whiteMask && (
				<Box
					data-tech-white-mask-summary="true"
					sx={{
						p: 0.9,
						borderRadius: 1.5,
						bgcolor: "#14151b",
						border: "1px solid #2e303a",
					}}
				>
					<Stack direction="row" justifyContent="space-between" alignItems="center" spacing={0.5} flexWrap="wrap">
						<Typography variant="caption" sx={{ color: "#e6e7ee", fontWeight: 700, fontSize: 11.5 }}>
							Mask mực trắng nháp ({whiteMask.side === "front" ? "Mặt trước" : "Mặt sau"})
						</Typography>
						<Typography variant="caption" sx={{ color: "#7ce6ff", fontWeight: 700, fontSize: 11 }}>
							{whiteMask.mode === "no-ink" ? "Không in mặt sau" : `Phủ ${whiteMask.coveragePercent.toFixed(1)}%`}
						</Typography>
					</Stack>
					<Typography variant="caption" sx={{ display: "block", color: "#c2c5d1", fontSize: 10.5, mt: 0.3, lineHeight: 1.35 }}>
						{whiteMask.modeNoteVi}
					</Typography>
					<Typography variant="caption" sx={{ display: "block", color: "#aeb2c0", fontSize: 10, mt: 0.25, lineHeight: 1.3 }}>
						Pixel đặc: {whiteMask.opaquePixelCount.toLocaleString("vi-VN")} (trong đó trắng đục: {whiteMask.opaqueWhitePixelCount.toLocaleString("vi-VN")}) · Bán trong suốt: {whiteMask.semiTransparentPixelCount.toLocaleString("vi-VN")} · Va chạm lỗ Ø4 mm: {whiteMask.holeArtCollision ? `Có (${whiteMask.holeCollisionPixelCount} px)` : "Không"}
					</Typography>
				</Box>
			)}

			{/* Preflight Issues List */}
			{preflight && (
				<Box data-tech-preflight="true">
					<Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" spacing={0.5} sx={{ mb: 0.5 }}>
						<Typography variant="caption" sx={{ color: "#e6e7ee", fontWeight: 700, fontSize: 11.5 }}>
							Preflight nháp (rev {preflight.designRevision}/{preflight.geometryRevision} · {variantLabel})
						</Typography>
						<Typography variant="caption" sx={{ color: "#c2c5d1", fontSize: 10.5 }}>
							{preflight.counts.error} lỗi nháp · {preflight.counts.warning} cảnh báo · {preflight.counts.info} lưu ý
						</Typography>
					</Stack>
					<Stack spacing={0.5}>
						{preflight.issues.map((issue, idx) => {
							const meta = getSeverityMeta(issue.severity);
							return (
								<Box
									key={`${issue.code}-${issue.targetFace ?? "all"}-${idx}`}
									data-tech-issue-code={issue.code}
									sx={{
										p: 0.75,
										borderRadius: 1.25,
										bgcolor: "#14151b",
										border: `1px solid ${meta.border}`,
									}}
								>
									<Stack direction="row" spacing={0.6} alignItems="center" flexWrap="wrap" sx={{ mb: 0.25 }}>
										<Box
											component="span"
											sx={{
												px: 0.6,
												py: 0.1,
												borderRadius: 999,
												bgcolor: meta.bg,
												border: `1px solid ${meta.border}`,
												color: meta.color,
												fontSize: 10,
												fontWeight: 700,
											}}
										>
											{meta.label}
										</Box>
										<Typography variant="caption" sx={{ color: "#e8e9f0", fontWeight: 700, fontSize: 10.5, fontFamily: "monospace" }}>
											{issue.code}
										</Typography>
										{issue.blockerRef && (
											<Typography variant="caption" sx={{ color: "#aeb2c0", fontSize: 10 }}>
												({issue.blockerRef})
											</Typography>
										)}
									</Stack>
									<Typography variant="caption" sx={{ display: "block", color: "#e3e5ee", fontSize: 10.5, lineHeight: 1.35 }}>
										{issue.messageVi}
									</Typography>
									{(issue.actual || issue.threshold) && (
										<Typography variant="caption" sx={{ display: "block", color: "#aeb2c0", fontSize: 10, mt: 0.15 }}>
											{issue.actual ? `Thực tế: ${issue.actual}` : ""}
											{issue.actual && issue.threshold ? " · " : ""}
											{issue.threshold ? `Ngưỡng nháp: ${issue.threshold}` : ""}
										</Typography>
									)}
									<Typography variant="caption" sx={{ display: "block", color: "#ffbe8c", fontSize: 10, mt: 0.15, lineHeight: 1.3 }}>
										Gợi ý: {issue.remediationVi}
									</Typography>
								</Box>
							);
						})}
					</Stack>
				</Box>
			)}
		</Box>
	);
}
