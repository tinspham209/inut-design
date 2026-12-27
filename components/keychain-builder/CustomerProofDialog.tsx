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
	PROOF_DISCLAIMER_TEXT,
	PROOF_LOCAL_ONLY_NOTICE,
	type ProofMetadata,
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
	renderProof: () => Promise<RenderedCustomerProof>;
	onDownloadComplete: (result: "success" | "error", metadata: ProofMetadata | null) => void;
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
	const [state, setState] = useState<ProofState>({ status: "idle" });
	const [downloading, setDownloading] = useState(false);
	const [downloadMessage, setDownloadMessage] = useState<{
		severity: "success" | "error";
		text: string;
	} | null>(null);
	const [retrySeed, setRetrySeed] = useState(0);

	const requestCounterRef = useRef(0);
	const activeUrlRef = useRef<string | null>(null);
	const latestContextRef = useRef({ designRevision, activeVariantId, open });
	latestContextRef.current = { designRevision, activeVariantId, open };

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
		let cancelled = false;

		revokeActiveUrl();
		setDownloadMessage(null);
		setState({ status: "loading", requestId });

		void renderProof()
			.then((proof) => {
				if (
					cancelled ||
					requestId !== requestCounterRef.current ||
					capturedRevision !== latestContextRef.current.designRevision ||
					capturedVariantId !== latestContextRef.current.activeVariantId ||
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
	}, [open, blockerMessage, designRevision, activeVariantId, renderProof, retrySeed, revokeActiveUrl]);

	useEffect(() => () => revokeActiveUrl(), [revokeActiveUrl]);

	const currentReady =
		state.status === "ready" &&
		state.revision === designRevision &&
		state.variantId === activeVariantId
			? state
			: null;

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
				text: `Đã tải ${currentReady.proof.metadata.filename} (${Math.max(1, Math.round(currentReady.proof.blob.size / 1024))} KB). Không có dữ liệu nào được tải lên máy chủ.`,
			});
			onDownloadComplete("success", currentReady.proof.metadata);
		} catch (reason) {
			setDownloadMessage({
				severity: "error",
				text:
					reason instanceof Error
						? reason.message
						: "Không thể lưu ảnh bản duyệt trên thiết bị này.",
			});
			onDownloadComplete("error", currentReady.proof.metadata);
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
					bgcolor: "#191a20",
					color: "#fff",
					border: "1px solid #34353d",
					borderRadius: 2,
					"& button": { textTransform: "none" },
				},
			}}
		>
			<DialogTitle id="customer-proof-dialog-title" sx={{ pb: 1 }}>
				Bản duyệt mẫu 2 mặt
			</DialogTitle>
			<DialogContent>
				<Stack spacing={1.5} sx={{ pt: 0.5 }}>
					<Stack
						direction="row"
						spacing={1}
						alignItems="center"
						justifyContent="space-between"
						flexWrap="wrap"
						useFlexGap
						sx={{
							px: 1.25,
							py: 0.75,
							borderRadius: 1.25,
							bgcolor: "#22232a",
							border: "1px solid #34353d",
						}}
					>
						<Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
							{activeVariantLabel && (
								<Box
									component="span"
									data-proof-variant-label="true"
									sx={{
										px: 0.9,
										py: 0.2,
										borderRadius: 1,
										bgcolor: "#f47a28",
										color: "#111217",
										fontSize: 12,
										fontWeight: 700,
										whiteSpace: "nowrap",
									}}
								>
									Đang tạo bản duyệt: {activeVariantLabel}
								</Box>
							)}
							<Typography variant="body2" fontWeight={600}>
								{currentReady
									? `${currentReady.proof.metadata.backModeLabel} · ${currentReady.proof.metadata.localReference}`
									: "Đang chuẩn bị bản duyệt cục bộ…"}
							</Typography>
						</Stack>
						{currentReady && (
							<Typography variant="caption" color="grey.400">
								PNG {currentReady.proof.width}×{currentReady.proof.height} ·{" "}
								{Math.max(1, Math.round(currentReady.proof.blob.size / 1024))} KB
							</Typography>
						)}
					</Stack>

					<Alert
						severity="warning"
						sx={{
							py: 0.25,
							bgcolor: "#3b2314",
							color: "#ffedd5",
							border: "1px solid #c2410c",
							"& .MuiAlert-icon": { color: "#fdba74" },
						}}
					>
						{PROOF_DISCLAIMER_TEXT}
					</Alert>

					<Box
						aria-label="Xem trước bản duyệt mẫu 2 mặt"
						sx={{
							minHeight: 0,
							height: { xs: 240, sm: 380, md: 440 },
							display: "grid",
							gridTemplateRows: "minmax(0, 1fr)",
							placeItems: "center",
							overflow: "hidden",
							border: "1px solid #34353d",
							borderRadius: 1.5,
							bgcolor: "#eef1f5",
							p: 0.75,
						}}
					>
						{blockerMessage ? (
							<Typography variant="body2" color="#9a3412" fontWeight={600} sx={{ px: 2, textAlign: "center" }}>
								{blockerMessage}
							</Typography>
						) : state.status === "loading" ? (
							<Stack alignItems="center" spacing={1} role="status">
								<CircularProgress size={28} sx={{ color: "#c2410c" }} />
								<Typography variant="caption" color="#34353d" fontWeight={600}>
									Đang dựng ảnh duyệt mẫu 2 mặt…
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
							<Stack spacing={1} alignItems="center" sx={{ px: 2 }}>
								<Typography variant="body2" color="#9a3412" fontWeight={600} textAlign="center">
									{state.message}
								</Typography>
								<Button
									variant="outlined"
									onClick={() => setRetrySeed((prev) => prev + 1)}
									sx={{
										minHeight: 44,
										minWidth: 44,
										borderColor: "#c2410c",
										color: "#9a3412",
										fontWeight: 700,
									}}
								>
									Thử dựng lại
								</Button>
							</Stack>
						) : (
							<Typography variant="body2" color="#34353d">
								Chưa có ảnh bản duyệt.
							</Typography>
						)}
					</Box>

					<Typography variant="caption" color="grey.300" sx={{ px: 0.25, lineHeight: 1.45 }}>
						{PROOF_LOCAL_ONLY_NOTICE}
					</Typography>

					{downloadMessage && (
						<Alert severity={downloadMessage.severity}>{downloadMessage.text}</Alert>
					)}
				</Stack>
			</DialogContent>
			<DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
				<Button
					onClick={onClose}
					disabled={downloading}
					sx={{ minHeight: 44, minWidth: 44, color: "#e5e7eb" }}
				>
					Đóng
				</Button>
				<Button
					variant="contained"
					onClick={handleDownload}
					disabled={!currentReady || downloading || Boolean(blockerMessage)}
					sx={{
						minHeight: 44,
						minWidth: 44,
						bgcolor: "#f47a28",
						color: "#111217",
						fontWeight: 750,
						"&:hover": { bgcolor: "#ff8a36" },
						"&.Mui-disabled": { bgcolor: "#34353d", color: "#9ca3af" },
					}}
				>
					{downloading ? "Đang tải…" : "Tải ảnh bản duyệt"}
				</Button>
			</DialogActions>
		</Dialog>
	);
}
