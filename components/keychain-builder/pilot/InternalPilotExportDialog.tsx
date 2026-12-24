import { useCallback, useEffect, useRef, useState } from "react";
import {
	Alert,
	Box,
	Button,
	Chip,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Divider,
	Stack,
	Typography,
} from "@mui/material";
import {
	DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT,
	evaluateProductionRolloutGate,
	groupWorkshopBlockers,
	type ProductionRolloutGateResult,
} from "@/data/keychain/workshopRollout";
import { getVariantLabel, type VariantSlotId } from "../image/variantComparison";
import type {
	PilotBuildResult,
	PilotBuildStage,
	PilotEligibilityResult,
	PilotRevisionGuard,
} from "./types";

/**
 * Accessible dark-surface palette for InternalPilotExportDialog.
 * Exported so unit tests verify WCAG AA >= 4.5:1 contrast ratios directly.
 */
export const PILOT_DIALOG_PALETTE = Object.freeze({
	surfaceBg: "#191a20",
	cardBg: "#121318",
	textPrimary: "#f4f5f8",
	textSecondary: "#c8cbd6",
	bannerBg: "#3b2314",
	bannerBorder: "#c2410c",
	bannerText: "#ffedd5",
	blockBg: "#2e1618",
	blockBorder: "#9e3b38",
	blockText: "#ffb4ae",
	warnBg: "#2b2212",
	warnBorder: "#8f6924",
	warnText: "#ffe0a3",
	infoBg: "#162030",
	infoBorder: "#3d5e87",
	infoText: "#c6e0ff",
	successBg: "#12291c",
	successBorder: "#2f6e44",
	successText: "#b7f0c4",
	primaryBg: "#f47a28",
	primaryText: "#111217",
});

const FILE_ROLE_DESC: Record<string, string> = {
	"cut/cutline.svg": "Vector đường cắt phẳng (mm, Ø4 mm riêng, nét đen 0.1 mm chờ B08)",
	"print/front.png": "Lớp màu mặt trước 300 DPI (chỉ artwork, có pHYs, trừ lỗ)",
	"print/back.png": "Lớp màu mặt sau 300 DPI (chỉ khi in 2 mặt, chờ chốt B07)",
	"print/white-mask.png":
		"Mask mực trắng mặt trước (#ffffff đặc trên nền trong suốt, ngưỡng alpha 16, trừ lỗ Ø4 mm, chờ B06)",
	"print/white-mask-back.png": "Mask mực trắng mặt sau riêng (chờ chốt B06)",
	"preview/proof.png": "Bản duyệt khách 1600×1080 (chỉ tham khảo trực quan)",
	"manifest.json": "Schema v1, trạng thái INTERNAL_DRAFT_ONLY, preflight & SHA-256",
	"readme.txt": "Hướng dẫn kiểm tra tiếng Việt & danh mục B01–B13",
};

function getFileRoleDesc(
	path: string,
	whiteMaskFrontMode?: "artwork-alpha" | "solid-fill-backing-draft",
): string {
	if (path === "print/white-mask.png" && whiteMaskFrontMode === "solid-fill-backing-draft") {
		return "Mask mực trắng phủ kín toàn bộ biên cắt trừ lỗ Ø4 mm (chế độ mặt sau phủ trắng — chờ B06)";
	}
	return FILE_ROLE_DESC[path] ?? "File gói pilot nội bộ";
}

export type InternalPilotExportDialogProps = {
	open: boolean;
	designRevision: number;
	geometryRevision: number;
	activeVariantId: VariantSlotId;
	hasTwoVariants: boolean;
	onClose: () => void;
	rolloutGate?: ProductionRolloutGateResult;
	whiteMaskFrontMode?: "artwork-alpha" | "solid-fill-backing-draft";
	evaluateEligibility: () => Promise<PilotEligibilityResult>;
	buildPackage: (params: {
		guard: PilotRevisionGuard;
		signal: AbortSignal;
		isCurrent: () => boolean;
		onProgress: (stage: PilotBuildStage, labelVi: string) => void;
	}) => Promise<PilotBuildResult>;
};

type BuildState =
	| { status: "idle" }
	| { status: "building"; guard: PilotRevisionGuard; stageLabel: string }
	| { status: "verified"; guard: PilotRevisionGuard; result: PilotBuildResult; objectUrl: string }
	| { status: "cancelled"; message: string }
	| { status: "error"; message: string; details?: string[] };

/**
 * Dedicated internal-only (?pilot=1) workshop pilot ZIP export dialog.
 * Strictly zero <canvas> elements, zero uploads, zero bypass checkbox,
 * and download unlocked ONLY after programmatic ZIP Self-Verification Gate passes.
 */
export function InternalPilotExportDialog({
	open,
	designRevision,
	geometryRevision,
	activeVariantId,
	hasTwoVariants,
	onClose,
	rolloutGate,
	whiteMaskFrontMode,
	evaluateEligibility,
	buildPackage,
}: InternalPilotExportDialogProps) {
	const [gateDetailsExpanded, setGateDetailsExpanded] = useState(false);
	const effectiveRolloutGate =
		rolloutGate ??
		evaluateProductionRolloutGate({ profile: DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT });
	const blockerGroups = groupWorkshopBlockers(effectiveRolloutGate.blockers);
	const [eligibility, setEligibility] = useState<PilotEligibilityResult | null>(null);
	const [eligibilityLoading, setEligibilityLoading] = useState(false);
	const [eligibilityError, setEligibilityError] = useState<string | null>(null);
	const [buildState, setBuildState] = useState<BuildState>({ status: "idle" });
	const [downloadNotice, setDownloadNotice] = useState<{
		severity: "success" | "error";
		text: string;
	} | null>(null);
	const [eligibilitySeed, setEligibilitySeed] = useState(0);

	const requestSeqRef = useRef(0);
	const eligibilitySeqRef = useRef(0);
	const abortControllerRef = useRef<AbortController | null>(null);
	const objectUrlRef = useRef<string | null>(null);
	const latestRef = useRef({ open, designRevision, geometryRevision, activeVariantId });
	latestRef.current = { open, designRevision, geometryRevision, activeVariantId };

	const cleanupUrl = useCallback(() => {
		if (objectUrlRef.current) {
			URL.revokeObjectURL(objectUrlRef.current);
			objectUrlRef.current = null;
		}
	}, []);

	const abortInFlight = useCallback(() => {
		requestSeqRef.current += 1;
		if (abortControllerRef.current) {
			abortControllerRef.current.abort();
			abortControllerRef.current = null;
		}
		cleanupUrl();
	}, [cleanupUrl]);

	// Invalidate any stale build/verified artifact when dialog closes or revision/variant changes.
	useEffect(() => {
		abortInFlight();
		setDownloadNotice(null);
		setBuildState({ status: "idle" });
	}, [open, designRevision, geometryRevision, activeVariantId, abortInFlight]);

	useEffect(() => () => abortInFlight(), [abortInFlight]);

	// Load/refresh pure eligibility when opened or revision/variant changes.
	useEffect(() => {
		if (!open) {
			setEligibility(null);
			setEligibilityError(null);
			setEligibilityLoading(false);
			return;
		}
		const seq = ++eligibilitySeqRef.current;
		let active = true;
		setEligibilityLoading(true);
		setEligibilityError(null);

		void evaluateEligibility()
			.then((result) => {
				if (!active || seq !== eligibilitySeqRef.current) return;
				setEligibility(result);
				setEligibilityLoading(false);
			})
			.catch((reason) => {
				if (!active || seq !== eligibilitySeqRef.current) return;
				setEligibility(null);
				setEligibilityError(
					reason instanceof Error
						? reason.message
						: "Không kiểm tra được điều kiện xuất gói pilot nội bộ.",
				);
				setEligibilityLoading(false);
			});

		return () => {
			active = false;
		};
	}, [open, designRevision, geometryRevision, activeVariantId, eligibilitySeed, evaluateEligibility]);

	const handleCancelBuild = useCallback(() => {
		abortInFlight();
		setDownloadNotice(null);
		setBuildState({
			status: "cancelled",
			message: "Đã hủy quá trình đóng gói pilot. Bản nháp thiết kế được giữ nguyên.",
		});
	}, [abortInFlight]);

	const handleClose = useCallback(() => {
		abortInFlight();
		setDownloadNotice(null);
		setBuildState({ status: "idle" });
		onClose();
	}, [abortInFlight, onClose]);

	const handleGenerate = useCallback(() => {
		if (!open || !eligibility?.eligible) return;
		abortInFlight();
		setDownloadNotice(null);

		const requestId = requestSeqRef.current;
		const guard: PilotRevisionGuard = {
			requestId,
			designRevision: latestRef.current.designRevision,
			geometryRevision: latestRef.current.geometryRevision,
			activeVariantId: latestRef.current.activeVariantId,
		};
		const controller = new AbortController();
		abortControllerRef.current = controller;

		const isCurrent = () =>
			!controller.signal.aborted &&
			requestSeqRef.current === requestId &&
			latestRef.current.open &&
			latestRef.current.designRevision === guard.designRevision &&
			latestRef.current.geometryRevision === guard.geometryRevision &&
			latestRef.current.activeVariantId === guard.activeVariantId;

		setBuildState({
			status: "building",
			guard,
			stageLabel: "Đang khởi tạo snapshot bất biến…",
		});

		void buildPackage({
			guard,
			signal: controller.signal,
			isCurrent,
			onProgress: (_stage, labelVi) => {
				if (!isCurrent()) return;
				setBuildState({ status: "building", guard, stageLabel: labelVi });
			},
		})
			.then((result) => {
				if (!isCurrent()) return;
				if (!result.verification.ok) {
					setBuildState({
						status: "error",
						message: "Gói ZIP không vượt qua tự kiểm định toàn vẹn.",
						details: result.verification.errors,
					});
					return;
				}
				const blobBytes = new Uint8Array(result.zipBytes.byteLength);
				blobBytes.set(result.zipBytes);
				const blob = new Blob([blobBytes], { type: "application/zip" });
				const objectUrl = URL.createObjectURL(blob);
				objectUrlRef.current = objectUrl;
				setBuildState({ status: "verified", guard, result, objectUrl });
			})
			.catch((reason: unknown) => {
				if (!isCurrent()) return;
				const errObj = reason as { code?: string; message?: string; eligibility?: PilotEligibilityResult; verification?: { errors?: string[] } };
				if (errObj?.code === "CANCELLED" || errObj?.code === "STALE_REVISION") {
					setBuildState({
						status: "cancelled",
						message: errObj.message || "Đã hủy gói đóng cũ do thay đổi thiết kế.",
					});
					return;
				}
				if (errObj?.eligibility) {
					setEligibility(errObj.eligibility);
				}
				setBuildState({
					status: "error",
					message:
						reason instanceof Error
							? reason.message
							: "Không thể tạo gói ZIP pilot nội bộ trên thiết bị này.",
					details: errObj?.verification?.errors,
				});
			})
			.finally(() => {
				if (abortControllerRef.current === controller) {
					abortControllerRef.current = null;
				}
			});
	}, [abortInFlight, buildPackage, eligibility?.eligible, open]);

	const verifiedReady =
		buildState.status === "verified" &&
		buildState.guard.designRevision === designRevision &&
		buildState.guard.geometryRevision === geometryRevision &&
		buildState.guard.activeVariantId === activeVariantId &&
		buildState.result.verification.ok
			? buildState
			: null;

	const handleDownloadVerified = useCallback(() => {
		if (!verifiedReady) return;
		if (
			!latestRef.current.open ||
			latestRef.current.designRevision !== verifiedReady.guard.designRevision ||
			latestRef.current.geometryRevision !== verifiedReady.guard.geometryRevision ||
			latestRef.current.activeVariantId !== verifiedReady.guard.activeVariantId
		) {
			abortInFlight();
			setBuildState({
				status: "cancelled",
				message: "Thiết kế đã đổi phiên bản nên gói ZIP cũ đã bị hủy.",
			});
			return;
		}
		try {
			const anchor = document.createElement("a");
			anchor.href = verifiedReady.objectUrl;
			anchor.download = verifiedReady.result.filename;
			anchor.rel = "noopener";
			document.body.appendChild(anchor);
			anchor.click();
			anchor.remove();
			setDownloadNotice({
				severity: "success",
				text: `Đã kích hoạt tải xuống cục bộ: ${verifiedReady.result.filename} (${Math.max(1, Math.round(verifiedReady.result.zipBytes.length / 1024))} KB). Không có dữ liệu nào được tải lên máy chủ.`,
			});
		} catch (reason) {
			setDownloadNotice({
				severity: "error",
				text:
					reason instanceof Error
						? reason.message
						: "Không thể kích hoạt tải file ZIP trên trình duyệt này.",
			});
		}
	}, [abortInFlight, verifiedReady]);

	const variantLabel = getVariantLabel(activeVariantId);
	const isBuilding = buildState.status === "building";
	const p = PILOT_DIALOG_PALETTE;

	return (
		<Dialog
			open={open}
			onClose={handleClose}
			fullWidth
			maxWidth="md"
			aria-labelledby="pilot-export-dialog-title"
			PaperProps={{
				"data-pilot-export-dialog": "true",
				sx: {
					bgcolor: p.surfaceBg,
					color: p.textPrimary,
					border: `1px solid ${p.bannerBorder}`,
					borderRadius: 2,
					"& .MuiTypography-root, & .MuiChip-label, & button": { textTransform: "none" },
					"& button": { minHeight: 44, minWidth: 44 },
				},
			}}
		>
			<DialogTitle id="pilot-export-dialog-title" sx={{ pb: 1 }}>
				<Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
					<Typography component="span" variant="h6" fontWeight={800} sx={{ fontSize: 17 }}>
						Xuất gói Pilot xưởng (ZIP nháp)
					</Typography>
					<Chip
						size="small"
						label="INTERNAL_DRAFT_ONLY"
						sx={{
							height: 22,
							bgcolor: p.bannerBg,
							color: p.bannerText,
							border: `1px solid ${p.bannerBorder}`,
							fontWeight: 800,
							fontSize: 10.5,
						}}
					/>
					{hasTwoVariants && (
						<Chip
							size="small"
							data-pilot-variant-badge="true"
							label={variantLabel}
							sx={{
								height: 22,
								bgcolor: p.primaryBg,
								color: p.primaryText,
								fontWeight: 800,
								fontSize: 10.5,
							}}
						/>
					)}
				</Stack>
			</DialogTitle>

			<DialogContent sx={{ pt: 0.5 }}>
				<Stack spacing={1.25}>
					{/* Mandatory unapproved-draft disclosure banner */}
					<Alert
						severity="warning"
						data-pilot-draft-banner="true"
						sx={{
							bgcolor: p.bannerBg,
							color: p.bannerText,
							border: `1px solid ${p.bannerBorder}`,
							"& .MuiAlert-icon": { color: "#fdba74" },
						}}
					>
						<strong>INTERNAL_DRAFT_ONLY — CHƯA DUYỆT XƯỞNG.</strong> Chỉ dùng nội bộ để thử
						nghiệm nhập file vào phần mềm RIP/laser (chưa chốt B01–B13, không bù kerf, không gửi
						máy sản xuất hàng loạt). Tạo 100% cục bộ trên trình duyệt, không tải lên máy chủ.
					</Alert>

					{/* Two-tier Progressive Disclosure Fail-Closed Rollout Gate Status */}
					<Box
						data-pilot-rollout-gate={effectiveRolloutGate.state}
						sx={{
							p: 1,
							borderRadius: 1.5,
							bgcolor: effectiveRolloutGate.misconfiguredEnvFallback ? p.blockBg : p.cardBg,
							border: `1px solid ${effectiveRolloutGate.misconfiguredEnvFallback ? p.blockBorder : p.warnBorder}`,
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
									sx={{
										display: "block",
										color: effectiveRolloutGate.misconfiguredEnvFallback
											? p.blockText
											: p.warnText,
										fontWeight: 800,
										fontSize: 11.5,
									}}
								>
									Cổng phát hành (fail-closed): {effectiveRolloutGate.stateLabelVi}
								</Typography>
								<Typography
									variant="caption"
									sx={{ display: "block", color: p.textSecondary, fontSize: 10.5, mt: 0.2 }}
								>
									{effectiveRolloutGate.verifiedBlockerCount}/
									{effectiveRolloutGate.totalBlockerCount} B01–B13 · Env:{" "}
									{effectiveRolloutGate.configuredMode} → Hiệu lực:{" "}
									{effectiveRolloutGate.effectiveMode} · Xuất đại trà:{" "}
									{effectiveRolloutGate.productionExportAllowed ? "ĐÃ MỞ" : "ĐANG KHÓA"}
								</Typography>
							</Box>
							<Button
								size="small"
								variant="outlined"
								data-pilot-rollout-toggle="true"
								aria-expanded={gateDetailsExpanded}
								onClick={() => setGateDetailsExpanded((prev) => !prev)}
								sx={{
									minHeight: 44,
									minWidth: 44,
									px: 1.25,
									textTransform: "none",
									borderColor: effectiveRolloutGate.misconfiguredEnvFallback
										? p.blockBorder
										: p.warnBorder,
									color: p.textPrimary,
									fontWeight: 700,
									flexShrink: 0,
								}}
							>
								{gateDetailsExpanded ? "Thu gọn B01–B13" : "Xem 4 nhóm B01–B13"}
							</Button>
						</Stack>

						{effectiveRolloutGate.misconfiguredEnvFallback && (
							<Typography
								variant="caption"
								sx={{ display: "block", color: p.blockText, fontSize: 10.5, mt: 0.6 }}
							>
								{effectiveRolloutGate.summaryVi}
							</Typography>
						)}

						{gateDetailsExpanded && (
							<Box
								data-pilot-rollout-details="true"
								sx={{
									mt: 0.9,
									pt: 0.9,
									borderTop: "1px solid #2e303a",
									display: "grid",
									gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
									gap: 0.75,
								}}
							>
								{blockerGroups.map((group) => (
									<Box
										key={group.id}
										sx={{
											p: 0.75,
											borderRadius: 1,
											bgcolor: "rgba(0,0,0,0.22)",
											border: "1px solid #2e303a",
										}}
									>
										<Typography
											variant="caption"
											sx={{
												display: "block",
												color: p.warnText,
												fontWeight: 700,
												fontSize: 11,
												mb: 0.3,
											}}
										>
											{group.labelVi} ({group.items.filter((i) => i.status === "verified").length}/
											{group.items.length})
										</Typography>
										<Stack spacing={0.2}>
											{group.items.map((item) => (
												<Typography
													key={item.id}
													variant="caption"
													sx={{ color: p.textSecondary, fontSize: 10.5, lineHeight: 1.3 }}
												>
													<Box
														component="span"
														sx={{
															color: item.status === "verified" ? p.successText : p.textPrimary,
															fontFamily: "monospace",
															fontWeight: 700,
														}}
													>
														{item.id}
													</Box>{" "}
													[{item.status === "verified" ? "Đã xác nhận" : "Chờ xưởng"}]:{" "}
													{item.titleVi}
												</Typography>
											))}
										</Stack>
									</Box>
								))}
								<Typography
									variant="caption"
									sx={{
										gridColumn: "1 / -1",
										color: p.textSecondary,
										fontSize: 10.5,
									}}
								>
									Thiết bị di động vật lý chờ kiểm chứng:{" "}
									<strong style={{ color: p.textPrimary }}>
										{effectiveRolloutGate.pendingPhysicalDevices.length > 0
											? effectiveRolloutGate.pendingPhysicalDevices.join(", ")
											: "Không còn mục chờ"}
									</strong>
								</Typography>
							</Box>
						)}
					</Box>

					<Box
						sx={{
							p: 1,
							borderRadius: 1.5,
							bgcolor: p.cardBg,
							border: "1px solid #2e303a",
						}}
					>
						<Typography variant="caption" sx={{ color: p.textSecondary, display: "block" }}>
							Phiên bản đóng băng: <strong style={{ color: p.textPrimary }}>designRev {designRevision} / geometryRev {geometryRevision}</strong> · Phương án: <strong style={{ color: p.textPrimary }}>{variantLabel}</strong>
						</Typography>
					</Box>

					{eligibilityLoading && (
						<Stack direction="row" spacing={1} alignItems="center" role="status">
							<CircularProgress size={18} sx={{ color: p.primaryBg }} />
							<Typography variant="body2" sx={{ color: p.textSecondary }}>
								Đang đánh giá điều kiện xuất gói pilot…
							</Typography>
						</Stack>
					)}

					{eligibilityError && (
						<Alert
							severity="error"
							sx={{
								bgcolor: p.blockBg,
								color: p.blockText,
								border: `1px solid ${p.blockBorder}`,
								"& .MuiAlert-icon": { color: p.blockText },
							}}
							action={
								<Button
									size="small"
									onClick={() => setEligibilitySeed((s) => s + 1)}
									sx={{ color: p.blockText, fontWeight: 700 }}
								>
									Thử lại
								</Button>
							}
						>
							{eligibilityError}
						</Alert>
					)}

					{/* Hard-blocks (NO bypass checkbox!) */}
					{eligibility && eligibility.hardBlocks.length > 0 && (
						<Box
							data-pilot-hard-blocks="true"
							role="alert"
							sx={{
								p: 1.25,
								borderRadius: 1.5,
								bgcolor: p.blockBg,
								border: `1px solid ${p.blockBorder}`,
							}}
						>
							<Typography variant="subtitle2" fontWeight={800} sx={{ color: p.blockText, mb: 0.5 }}>
								Đang chặn xuất gói pilot ({eligibility.hardBlocks.length} lỗi cứng)
							</Typography>
							<Typography variant="caption" sx={{ color: p.bannerText, display: "block", mb: 0.75 }}>
								Không có tùy chọn bỏ qua lỗi cứng. Các luồng khách hàng (Xuất PNG giới thiệu &amp;
								Bản duyệt 2 mặt) vẫn hoạt động bình thường.
							</Typography>
							<Stack spacing={0.6}>
								{eligibility.hardBlocks.map((issue, idx) => (
									<Box
										key={`${issue.code}-${issue.targetFace ?? "all"}-${idx}`}
										data-pilot-block-code={issue.code}
										sx={{
											p: 0.8,
											borderRadius: 1,
											bgcolor: "rgba(0,0,0,0.28)",
											border: `1px solid ${p.blockBorder}`,
										}}
									>
										<Typography variant="caption" sx={{ color: p.blockText, fontWeight: 800, fontFamily: "monospace" }}>
											{issue.code}
										</Typography>
										<Typography variant="caption" sx={{ display: "block", color: p.textPrimary, mt: 0.2 }}>
											{issue.messageVi}
										</Typography>
										<Typography variant="caption" sx={{ display: "block", color: p.textSecondary, mt: 0.15 }}>
											Hướng xử lý: {issue.remediationVi}
										</Typography>
									</Box>
								))}
							</Stack>
						</Box>
					)}

					{/* Allowed draft warnings */}
					{eligibility && eligibility.warnings.length > 0 && (
						<Box
							data-pilot-warnings="true"
							sx={{
								p: 1.1,
								borderRadius: 1.5,
								bgcolor: p.warnBg,
								border: `1px solid ${p.warnBorder}`,
							}}
						>
							<Typography variant="subtitle2" fontWeight={700} sx={{ color: p.warnText, mb: 0.5 }}>
								Cảnh báo nháp đi kèm gói pilot ({eligibility.warnings.length})
							</Typography>
							<Stack spacing={0.45}>
								{eligibility.warnings.map((w, idx) => (
									<Typography
										key={`${w.code}-${w.targetFace ?? "all"}-${idx}`}
										variant="caption"
										sx={{ color: p.textPrimary, lineHeight: 1.35 }}
									>
										<strong style={{ color: p.warnText, fontFamily: "monospace" }}>{w.code}</strong>: {w.messageVi}
									</Typography>
								))}
							</Stack>
						</Box>
					)}

					{/* Planned file inventory */}
					{eligibility && (
						<Box
							data-pilot-file-inventory="true"
							sx={{
								p: 1.1,
								borderRadius: 1.5,
								bgcolor: p.cardBg,
								border: "1px solid #2e303a",
							}}
						>
							<Typography variant="subtitle2" fontWeight={700} sx={{ color: p.textPrimary, mb: 0.5 }}>
								Cấu trúc gói ZIP dự kiến ({eligibility.plannedFiles.length} file)
							</Typography>
							<Stack spacing={0.35}>
								{eligibility.plannedFiles.map((path) => (
									<Typography key={path} variant="caption" sx={{ color: p.textSecondary, lineHeight: 1.35 }}>
										<Box component="span" sx={{ color: p.textPrimary, fontFamily: "monospace", fontWeight: 700 }}>
											{path}
										</Box>
										{" — "}
										{getFileRoleDesc(path, whiteMaskFrontMode)}
									</Typography>
								))}
							</Stack>
						</Box>
					)}

					{/* Active progress state */}
					{buildState.status === "building" && (
						<Stack
							direction="row"
							spacing={1.25}
							alignItems="center"
							role="status"
							data-pilot-progress="true"
							sx={{
								p: 1.1,
								borderRadius: 1.5,
								bgcolor: p.infoBg,
								border: `1px solid ${p.infoBorder}`,
							}}
						>
							<CircularProgress size={20} sx={{ color: p.infoText, flexShrink: 0 }} />
							<Typography variant="body2" sx={{ color: p.infoText, fontWeight: 600 }}>
								{buildState.stageLabel}
							</Typography>
						</Stack>
					)}

					{/* Cancelled notice */}
					{buildState.status === "cancelled" && (
						<Alert
							severity="info"
							data-pilot-cancelled="true"
							sx={{
								bgcolor: p.infoBg,
								color: p.infoText,
								border: `1px solid ${p.infoBorder}`,
								"& .MuiAlert-icon": { color: p.infoText },
							}}
						>
							{buildState.message}
						</Alert>
					)}

					{/* Error / self-verification failure notice */}
					{buildState.status === "error" && (
						<Alert
							severity="error"
							data-pilot-error="true"
							sx={{
								bgcolor: p.blockBg,
								color: p.blockText,
								border: `1px solid ${p.blockBorder}`,
								"& .MuiAlert-icon": { color: p.blockText },
							}}
						>
							<Typography variant="body2" fontWeight={700} sx={{ color: p.blockText }}>
								{buildState.message}
							</Typography>
							{buildState.details && buildState.details.length > 0 && (
								<Stack spacing={0.25} sx={{ mt: 0.5 }}>
									{buildState.details.map((d, i) => (
										<Typography key={i} variant="caption" sx={{ color: p.textPrimary }}>
											• {d}
										</Typography>
									))}
								</Stack>
							)}
						</Alert>
					)}

					{/* Verified package summary (shown ONLY after Self-Verification Gate passes) */}
					{verifiedReady && (
						<Box
							data-pilot-verified-summary="true"
							role="status"
							sx={{
								p: 1.25,
								borderRadius: 1.5,
								bgcolor: p.successBg,
								border: `1px solid ${p.successBorder}`,
							}}
						>
							<Typography variant="subtitle2" fontWeight={800} sx={{ color: p.successText, mb: 0.4 }}>
								Đã tự kiểm định toàn vẹn gói ZIP ({verifiedReady.result.verification.checks.length} bước đạt)
							</Typography>
							<Typography variant="caption" sx={{ display: "block", color: p.textPrimary, fontFamily: "monospace", wordBreak: "break-all" }}>
								{verifiedReady.result.filename}
							</Typography>
							<Typography variant="caption" sx={{ display: "block", color: p.textSecondary, mt: 0.25 }}>
								Dung lượng: {Math.max(1, Math.round(verifiedReady.result.zipBytes.length / 1024))} KB ·{" "}
								{verifiedReady.result.verification.entryPaths.length} file ·{" "}
								{verifiedReady.result.manifest.raster.pixelWidth}×{verifiedReady.result.manifest.raster.pixelHeight} px @{" "}
								{verifiedReady.result.manifest.raster.outputDpi} DPI ·{" "}
								{verifiedReady.result.manifest.geometry.finishedBoundsMm.widthMm.toFixed(1)}×{verifiedReady.result.manifest.geometry.finishedBoundsMm.heightMm.toFixed(1)} mm
							</Typography>
							<Divider sx={{ my: 0.75, borderColor: "rgba(183,240,196,0.22)" }} />
							<Typography variant="caption" sx={{ display: "block", color: p.successText }}>
								CRC-32, cấu trúc ZIP, PNG IHDR/pHYs 300 DPI, SVG mm phẳng (không cắt đúp lỗ), proof 1600×1080, manifest B01–B13 và SHA-256 đều khớp.
							</Typography>
						</Box>
					)}

					{downloadNotice && (
						<Alert
							severity={downloadNotice.severity}
							data-pilot-download-notice="true"
							sx={{
								bgcolor: downloadNotice.severity === "success" ? p.successBg : p.blockBg,
								color: downloadNotice.severity === "success" ? p.successText : p.blockText,
								border: `1px solid ${downloadNotice.severity === "success" ? p.successBorder : p.blockBorder}`,
								"& .MuiAlert-icon": {
									color: downloadNotice.severity === "success" ? p.successText : p.blockText,
								},
							}}
						>
							{downloadNotice.text}
						</Alert>
					)}
				</Stack>
			</DialogContent>

			<DialogActions
				sx={{
					px: { xs: 2, sm: 3 },
					pb: 2,
					pt: 1,
					gap: 1,
					flexDirection: { xs: "column-reverse", sm: "row" },
					alignItems: { xs: "stretch", sm: "center" },
					justifyContent: { xs: "stretch", sm: "flex-end" },
					"& > :not(style) ~ :not(style)": { ml: 0 },
				}}
			>
				{isBuilding ? (
					<Button
						data-pilot-cancel-btn="true"
						variant="outlined"
						onClick={handleCancelBuild}
						sx={{
							borderColor: p.blockBorder,
							color: p.blockText,
							fontWeight: 700,
						}}
					>
						Hủy
					</Button>
				) : (
					<Button onClick={handleClose} sx={{ color: p.textPrimary, fontWeight: 600 }}>
						Đóng
					</Button>
				)}

				{verifiedReady ? (
					<Button
						data-pilot-download-btn="true"
						variant="contained"
						onClick={handleDownloadVerified}
						sx={{
							bgcolor: p.primaryBg,
							color: p.primaryText,
							fontWeight: 800,
							"&:hover": { bgcolor: "#ff8a36" },
						}}
					>
						Tải ZIP pilot đã kiểm định
					</Button>
				) : (
					<Button
						data-pilot-generate-btn="true"
						variant="contained"
						disabled={isBuilding || eligibilityLoading || !eligibility?.eligible}
						onClick={handleGenerate}
						sx={{
							bgcolor: p.primaryBg,
							color: p.primaryText,
							fontWeight: 800,
							"&:hover": { bgcolor: "#ff8a36" },
							"&.Mui-disabled": { bgcolor: "#34353d", color: "#9ca3af" },
						}}
					>
						{isBuilding ? "Đang tạo & kiểm định…" : "Tạo & kiểm định gói ZIP"}
					</Button>
				)}
			</DialogActions>
		</Dialog>
	);
}
