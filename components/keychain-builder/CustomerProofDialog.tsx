import { useCallback, useEffect, useRef, useState } from "react";
import {
	Alert,
	Box,
	Button,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Stack,
	Typography,
} from "@mui/material";
import {
	PROOF_THEME_OPTIONS,
	PROOF_THEMES,
	type ProofMetadata,
	type ProofThemeId,
} from "./render/proofMetadata";
import type { RenderedCustomerProof } from "./render/renderProof";

type Props = {
	open: boolean;
	designRevision: number;
	activeVariantId: "A" | "B";
	activeVariantLabel?: string;
	blockerMessage?: string | null;
	onClose: () => void;
	onExited?: () => void;
	renderProof: (theme: ProofThemeId) => Promise<RenderedCustomerProof>;
	onDownloadComplete: (
		result: "success" | "error",
		metadata: ProofMetadata | null,
		theme?: ProofThemeId
	) => void;
};

type ProofState =
	| { status: "idle" }
	| { status: "loading"; requestId: number }
	| {
			status: "ready";
			requestId: number;
			revision: number;
			variantId: "A" | "B";
			proof: RenderedCustomerProof;
			url: string;
	  }
	| { status: "error"; requestId: number; message: string };

export function CustomerProofDialog({
	open,
	designRevision,
	activeVariantId,
	activeVariantLabel,
	blockerMessage = null,
	onClose,
	onExited,
	renderProof,
	onDownloadComplete,
}: Props) {
	const [theme, setTheme] = useState<ProofThemeId>("light");
	const [state, setState] = useState<ProofState>({ status: "idle" });
	const [downloading, setDownloading] = useState(false);
	const [downloadMessage, setDownloadMessage] = useState<{
		severity: "success" | "error";
		text: string;
	} | null>(null);
	const [retrySeed, setRetrySeed] = useState(0);

	const requestCounterRef = useRef(0);
	const activeUrlRef = useRef<string | null>(null);
	const latestContextRef = useRef({ designRevision, activeVariantId, open, theme });
	latestContextRef.current = { designRevision, activeVariantId, open, theme };

	const revokeActiveUrl = useCallback(() => {
		if (activeUrlRef.current) {
			URL.revokeObjectURL(activeUrlRef.current);
			activeUrlRef.current = null;
		}
	}, []);

	useEffect(() => {
		if (!open || blockerMessage) {
			requestCounterRef.current += 1;
			revokeActiveUrl();
			setDownloadMessage(null);
			setState({ status: "idle" });
			return;
		}

		const requestId = ++requestCounterRef.current;
		const capturedRevision = designRevision;
		const capturedVariantId = activeVariantId;
		const capturedTheme = theme;
		let cancelled = false;

		revokeActiveUrl();
		setDownloadMessage(null);
		setState({ status: "loading", requestId });

		void renderProof(capturedTheme)
			.then((proof) => {
				if (
					cancelled ||
					requestId !== requestCounterRef.current ||
					capturedRevision !== latestContextRef.current.designRevision ||
					capturedVariantId !== latestContextRef.current.activeVariantId ||
					capturedTheme !== latestContextRef.current.theme ||
					!latestContextRef.current.open
				) {
					return;
				}
				const url = URL.createObjectURL(proof.blob);
				activeUrlRef.current = url;
				setState({
					status: "ready",
					requestId,
					revision: capturedRevision,
					variantId: capturedVariantId,
					proof,
					url,
				});
			})
			.catch((reason) => {
				if (
					cancelled ||
					requestId !== requestCounterRef.current ||
					capturedRevision !== latestContextRef.current.designRevision ||
					capturedVariantId !== latestContextRef.current.activeVariantId ||
					capturedTheme !== latestContextRef.current.theme ||
					!latestContextRef.current.open
				) {
					return;
				}
				setState({
					status: "error",
					requestId,
					message:
						reason instanceof Error
							? reason.message
							: "Không dựng được bản duyệt 2 mặt. Vui lòng thử lại.",
				});
			});

		return () => {
			cancelled = true;
		};
	}, [open, blockerMessage, designRevision, activeVariantId, theme, renderProof, retrySeed, revokeActiveUrl]);

	useEffect(() => () => revokeActiveUrl(), [revokeActiveUrl]);

	const currentReady =
		state.status === "ready" &&
		state.revision === designRevision &&
		state.variantId === activeVariantId
			? state
			: null;

	const activePalette = PROOF_THEMES[theme];

	const handleDownload = () => {
		if (!currentReady || downloading || blockerMessage) return;
		setDownloading(true);
		setDownloadMessage(null);
		try {
			const anchor = document.createElement("a");
			anchor.href = currentReady.url;
			anchor.download = currentReady.proof.metadata.filename;
			anchor.rel = "noopener";
			document.body.appendChild(anchor);
			anchor.click();
			anchor.remove();
			setDownloadMessage({
				severity: "success",
				text: `Đã tải ${currentReady.proof.metadata.filename} (${Math.max(1, Math.round(currentReady.proof.blob.size / 1024))} KB).`,
			});
			onDownloadComplete("success", currentReady.proof.metadata, theme);
		} catch (reason) {
			setDownloadMessage({
				severity: "error",
				text:
					reason instanceof Error
						? reason.message
						: "Không thể lưu ảnh bản duyệt trên thiết bị này.",
			});
			onDownloadComplete("error", currentReady.proof.metadata, theme);
		} finally {
			setDownloading(false);
		}
	};

	return (
		<Dialog
			open={open}
			onClose={downloading ? undefined : onClose}
			disableRestoreFocus={Boolean(onExited)}
			TransitionProps={{ onExited }}
			fullWidth
			maxWidth="md"
			aria-labelledby="customer-proof-dialog-title"
			PaperProps={{
				sx: {
					m: { xs: 1.25, sm: 2.5 },
					width: { xs: "calc(100% - 20px)", sm: "calc(100% - 40px)" },
					bgcolor: "#191a20",
					color: "#fff",
					border: "1px solid #34353d",
					borderRadius: 2,
					"& button": { textTransform: "none" },
					"& .MuiTypography-root": { textTransform: "none" },
				},
			}}
		>
			<DialogTitle
				id="customer-proof-dialog-title"
				sx={{
					px: { xs: 1.5, sm: 2 },
					py: { xs: 1, sm: 1.15 },
					borderBottom: "1px solid #2b2d37",
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 1,
				}}
			>
				<Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
					<Typography variant="subtitle1" fontWeight={700} noWrap sx={{ fontSize: { xs: 14, sm: 15.5 } }}>
						Bản duyệt mẫu 2 mặt
					</Typography>
					{activeVariantLabel && (
						<Box
							component="span"
							data-proof-variant-label="true"
							sx={{
								px: 0.7,
								py: 0.1,
								borderRadius: 0.75,
								bgcolor: "#f47a28",
								color: "#111217",
								fontSize: 11,
								fontWeight: 700,
								whiteSpace: "nowrap",
							}}
						>
							{activeVariantLabel}
						</Box>
					)}
				</Stack>
				<Button
					onClick={onClose}
					disabled={downloading}
					sx={{
						minWidth: 30,
						minHeight: 28,
						height: 28,
						px: 0.9,
						color: "#d4d6e0",
						fontSize: 12,
						fontWeight: 600,
						borderRadius: 1,
						"&:hover": { bgcolor: "#262834" },
					}}
				>
					Đóng
				</Button>
			</DialogTitle>
			<DialogContent
				sx={{
					px: { xs: 1.25, sm: 2 },
					pb: { xs: 1, sm: 1.25 },
					"&.MuiDialogContent-root": {
						pt: { xs: 1.25, sm: 1.5 },
					},
				}}
			>
				<Stack spacing={1}>
					<Stack
						direction="row"
						spacing={0.75}
						alignItems="center"
						justifyContent="space-between"
						flexWrap="wrap"
						useFlexGap
					>
						<Stack direction="row" spacing={0.5} alignItems="center">
							<Typography variant="caption" sx={{ color: "#9fa3b2", fontSize: 11.5 }}>
								Nền ảnh:
							</Typography>
							<Stack
								direction="row"
								spacing={0.35}
								role="group"
								aria-label="Chọn giao diện nền bản duyệt"
								sx={{
									p: 0.2,
									bgcolor: "#22242d",
									border: "1px solid #343642",
									borderRadius: 1.25,
								}}
							>
								{PROOF_THEME_OPTIONS.map((option) => {
									const active = theme === option.id;
									return (
										<Button
											key={option.id}
											size="small"
											data-proof-theme={option.id}
											aria-pressed={active}
											variant={active ? "contained" : "text"}
											onClick={() => setTheme(option.id)}
											sx={{
												minWidth: 0,
												minHeight: 24,
												height: 24,
												px: 0.85,
												borderRadius: 0.9,
												fontSize: 11.5,
												fontWeight: active ? 700 : 600,
												whiteSpace: "nowrap",
												boxShadow: "none",
												bgcolor: active ? "#f47a28" : "transparent",
												color: active ? "#101116" : "#d4d6e0",
												"&:hover": {
													bgcolor: active ? "#ff8a36" : "#2d303c",
													boxShadow: "none",
												},
											}}
										>
											{option.label}
										</Button>
									);
								})}
							</Stack>
						</Stack>

						{currentReady && (
							<Typography variant="caption" sx={{ color: "#9fa3b2", fontSize: 11 }}>
								{currentReady.proof.width}×{currentReady.proof.height} ·{" "}
								{Math.max(1, Math.round(currentReady.proof.blob.size / 1024))} KB
							</Typography>
						)}
					</Stack>

					<Box
						aria-label="Xem trước bản duyệt mẫu 2 mặt"
						sx={{
							minHeight: 0,
							height: { xs: 250, sm: 380, md: 430 },
							display: "grid",
							gridTemplateRows: "minmax(0, 1fr)",
							placeItems: "center",
							overflow: "hidden",
							border: "1px solid #34353d",
							borderRadius: 1.5,
							bgcolor: activePalette.canvasBg,
							p: 0.5,
							transition: "background-color 180ms ease",
						}}
					>
						{blockerMessage ? (
							<Typography variant="body2" color="#9a3412" fontWeight={600} sx={{ px: 2, textAlign: "center", fontSize: 12.5 }}>
								{blockerMessage}
							</Typography>
						) : state.status === "loading" ? (
							<Stack alignItems="center" spacing={0.75} role="status">
								<CircularProgress size={24} sx={{ color: "#f47a28" }} />
								<Typography variant="caption" sx={{ color: activePalette.textSecondary, fontWeight: 600, fontSize: 11.5 }}>
									Đang tạo bản duyệt…
								</Typography>
							</Stack>
						) : currentReady ? (
							<Box
								component="img"
								src={currentReady.url}
								alt="Ảnh xem trước bản duyệt mẫu 2 mặt INUT Design"
								data-proof-preview-img="true"
								sx={{
									display: "block",
									width: "100%",
									height: "100%",
									objectFit: "contain",
									borderRadius: 0.75,
								}}
							/>
						) : state.status === "error" ? (
							<Stack spacing={0.75} alignItems="center" sx={{ px: 2 }}>
								<Typography variant="body2" color="#f97316" fontWeight={600} textAlign="center" sx={{ fontSize: 12.5 }}>
									{state.message}
								</Typography>
								<Button
									size="small"
									variant="outlined"
									onClick={() => setRetrySeed((prev) => prev + 1)}
									sx={{
										minHeight: 30,
										px: 1.25,
										borderColor: "#f47a28",
										color: "#ffbe8c",
										fontSize: 12,
										fontWeight: 600,
									}}
								>
									Thử tạo lại
								</Button>
							</Stack>
						) : (
							<Typography variant="body2" sx={{ color: activePalette.textMuted, fontSize: 12.5 }}>
								Chưa có ảnh bản duyệt.
							</Typography>
						)}
					</Box>

					{downloadMessage && (
						<Alert
							severity={downloadMessage.severity}
							sx={{ py: 0.25, fontSize: 12, "& .MuiAlert-message": { py: 0.15 } }}
						>
							{downloadMessage.text}
						</Alert>
					)}
				</Stack>
			</DialogContent>
			<DialogActions
				sx={{
					px: { xs: 1.25, sm: 2 },
					py: { xs: 1, sm: 1.15 },
					borderTop: "1px solid #2b2d37",
					gap: 0.75,
				}}
			>
				<Button
					variant="outlined"
					onClick={onClose}
					disabled={downloading}
					sx={{
						minHeight: 34,
						height: 34,
						px: 1.5,
						borderRadius: 1.25,
						borderColor: "#4b4e5e",
						color: "#e2e4ec",
						fontSize: 12.5,
						fontWeight: 600,
						"&:hover": { borderColor: "#f47a28", bgcolor: "#262834" },
					}}
				>
					Đóng
				</Button>
				<Button
					variant="contained"
					onClick={handleDownload}
					disabled={!currentReady || downloading || Boolean(blockerMessage)}
					sx={{
						minHeight: 34,
						height: 34,
						px: 2,
						borderRadius: 1.25,
						bgcolor: "#f47a28",
						color: "#111217",
						fontSize: 12.5,
						fontWeight: 700,
						whiteSpace: "nowrap",
						boxShadow: "none",
						"&:hover": { bgcolor: "#ff8a36", boxShadow: "none" },
						"&.Mui-disabled": { bgcolor: "#34353d", color: "#9ca3af" },
					}}
				>
					{downloading ? "Đang tải…" : "Tải ảnh bản duyệt"}
				</Button>
			</DialogActions>
		</Dialog>
	);
}
