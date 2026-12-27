import { useEffect, useState } from "react";
import {
	Alert,
	Box,
	Button,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	FormControl,
	InputLabel,
	MenuItem,
	Select,
	Stack,
	TextField,
	Typography,
} from "@mui/material";
import { getExportFaceLabel, getExportScopeLabel } from "./image/inputSelection";
import type { PngScale, PngScope } from "./render/renderPng";

type Props = {
	open: boolean;
	busy: boolean;
	activeView?: "front" | "back";
	activeVariantLabel?: string;
	exportedFace?: "front" | "back" | null;
	resizeDisclosure?: string | null;
	error?: string | null;
	link?: string | null;
	onClose: () => void;
	onExited?: () => void;
	onExport: (scope: PngScope, scale: PngScale) => void;
	canExport?: boolean;
	renderPreview: (scope: PngScope) => Promise<Blob>;
};

export function ExportDialog({
	open,
	busy,
	activeView = "front",
	activeVariantLabel,
	exportedFace = null,
	resizeDisclosure = null,
	error,
	link,
	onClose,
	onExited,
	onExport,
	canExport = true,
	renderPreview,
}: Props) {
	const [scope, setScope] = useState<PngScope>("full-keychain");
	const [scale, setScale] = useState<PngScale>(1);
	const [previewUrl, setPreviewUrl] = useState<string | null>(null);
	const [previewLoading, setPreviewLoading] = useState(false);
	const [previewError, setPreviewError] = useState<string | null>(null);
	const [copyState, setCopyState] = useState<"idle" | "copied" | "fallback">("idle");

	const activeFaceLabel = getExportFaceLabel(activeView);

	useEffect(() => {
		setCopyState("idle");
	}, [link, open]);

	useEffect(() => {
		if (!open) {
			setPreviewUrl(null);
			setPreviewError(null);
			return;
		}
		let active = true;
		let objectUrl: string | undefined;
		setPreviewLoading(true);
		setPreviewUrl(null);
		setPreviewError(null);
		void renderPreview(scope)
			.then((blob) => {
				if (!active) return;
				objectUrl = URL.createObjectURL(blob);
				setPreviewUrl(objectUrl);
			})
			.catch((reason) => {
				if (active)
					setPreviewError(
						reason instanceof Error ? reason.message : "Không dựng được ảnh xem trước."
					);
			})
			.finally(() => {
				if (active) setPreviewLoading(false);
			});
		return () => {
			active = false;
			if (objectUrl) URL.revokeObjectURL(objectUrl);
		};
	}, [open, renderPreview, scope]);

	const handleCopyLink = async () => {
		if (!link) return;
		const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
		if (!clipboard || typeof clipboard.writeText !== "function") {
			setCopyState("fallback");
			return;
		}
		try {
			await clipboard.writeText(link);
			setCopyState("copied");
		} catch {
			setCopyState("fallback");
		}
	};

	const showManualCopyField = Boolean(link && copyState === "fallback");
	const faceConfirmed = Boolean(link && exportedFace === activeView);

	return (
		<Dialog
			open={open}
			onClose={busy ? undefined : onClose}
			disableRestoreFocus={Boolean(onExited)}
			TransitionProps={{ onExited }}
			fullWidth
			maxWidth="sm"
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
			<DialogTitle>Xuất ảnh giới thiệu</DialogTitle>
			<DialogContent>
				<Stack spacing={1.5} sx={{ pt: 1 }}>
					<Stack
						direction="row"
						spacing={1}
						alignItems="center"
						justifyContent="space-between"
						sx={{
							px: 1.25,
							py: 0.75,
							borderRadius: 1.25,
							bgcolor: "#22232a",
							border: "1px solid #34353d",
						}}
					>
						<Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
							{activeVariantLabel && (
								<Box
									component="span"
									data-export-variant-label="true"
									sx={{
										px: 0.75,
										py: 0.15,
										borderRadius: 1,
										bgcolor: "#f47a28",
										color: "#111217",
										fontSize: 11,
										fontWeight: 700,
										whiteSpace: "nowrap",
									}}
								>
									Đang xuất: {activeVariantLabel}
								</Box>
							)}
							<Typography variant="body2" fontWeight={600}>
								Mặt đang xuất: {activeFaceLabel}
							</Typography>
						</Stack>
						<Typography variant="caption" color="grey.400">
							{scale}× · {getExportScopeLabel(scope)}
						</Typography>
					</Stack>
					<FormControl fullWidth sx={darkFormControlSx}>
						<InputLabel id="png-scope">Phạm vi</InputLabel>
						<Select
							labelId="png-scope"
							label="Phạm vi"
							value={scope}
							onChange={(event) => setScope(event.target.value as PngScope)}
							MenuProps={{ PaperProps: { sx: { bgcolor: "#202127", color: "#fff" } } }}
						>
							<MenuItem value="full-keychain">{getExportScopeLabel("full-keychain")}</MenuItem>
							<MenuItem value="charm-only">{getExportScopeLabel("charm-only")}</MenuItem>
						</Select>
					</FormControl>
					<Box
						aria-label="Ảnh xem trước sẽ xuất"
						sx={{
							minHeight: 0,
							height: { xs: 150, sm: 170 },
							display: "grid",
							gridTemplateRows: "minmax(0, 1fr)",
							placeItems: "center",
							overflow: "hidden",
							border: "1px solid #34353d",
							borderRadius: 1.5,
							bgcolor: "#121318",
							backgroundImage: "radial-gradient(#292a31 0.7px, transparent 0.7px)",
							backgroundSize: "16px 16px",
						}}
					>
						{previewLoading ? (
							<Stack alignItems="center" spacing={1} role="status">
								<CircularProgress size={24} sx={{ color: "#f47a28" }} />
								<Typography variant="caption" color="grey.400">
									Đang dựng ảnh xem trước…
								</Typography>
							</Stack>
						) : previewUrl ? (
							<Box
								component="img"
								src={previewUrl}
								alt={
									scope === "full-keychain"
										? `Xem trước ${activeFaceLabel} kèm khoen`
										: `Xem trước ${activeFaceLabel} chỉ miếng mica`
								}
								sx={{ display: "block", width: "100%", height: "100%", objectFit: "contain" }}
							/>
						) : (
							<Typography variant="body2" color="grey.400">
								Chưa có ảnh xem trước.
							</Typography>
						)}
					</Box>
					{previewError && <Alert severity="warning">{previewError}</Alert>}
					<FormControl fullWidth sx={darkFormControlSx}>
						<InputLabel id="png-scale">Độ phân giải</InputLabel>
						<Select
							labelId="png-scale"
							label="Độ phân giải"
							value={scale}
							onChange={(event) => setScale(Number(event.target.value) as PngScale)}
							MenuProps={{ PaperProps: { sx: { bgcolor: "#202127", color: "#fff" } } }}
						>
							<MenuItem value={1}>1× · 100 px/cm</MenuItem>
							<MenuItem value={2}>2× · 200 px/cm</MenuItem>
							<MenuItem value={3}>3× · 300 px/cm</MenuItem>
						</Select>
					</FormControl>
					<Stack spacing={0.5} sx={{ px: 0.25 }}>
						<Typography variant="caption" color="grey.300">
							Khi bấm Xuất PNG, INUT lưu ảnh đang dùng và cấu hình để tạo liên kết xem lại. Người có
							liên kết có thể xem mẫu này.
						</Typography>
						{resizeDisclosure && (
							<Alert severity="info" data-export-resize-disclosure="true" sx={{ py: 0.25 }}>
								{resizeDisclosure}
							</Alert>
						)}
						<Typography variant="caption" color="grey.500">
							Ảnh mô phỏng để trao đổi với INUT, chưa phải file cắt/in sản xuất.
						</Typography>
					</Stack>
					{error && <Alert severity="error">{error}</Alert>}
					{link && (
						<Alert
							severity="success"
							action={
								<Button
									onClick={() => void handleCopyLink()}
									sx={{ minHeight: 44, minWidth: 44 }}
								>
									{copyState === "copied" ? "Đã chép" : "Sao chép"}
								</Button>
							}
						>
							{faceConfirmed
								? `Đã xuất PNG (${activeFaceLabel}) và lưu snapshot. `
								: `Đã lưu snapshot (chưa tải lại PNG cho ${activeFaceLabel}). `}
							<a href={link} target="_blank" rel="noreferrer">
								Mở liên kết
							</a>
						</Alert>
					)}
					{showManualCopyField && link && (
						<TextField
							fullWidth
							size="small"
							label="Sao chép liên kết thủ công"
							value={link}
							inputProps={{ readOnly: true, "aria-label": "Liên kết chia sẻ để sao chép thủ công" }}
							onFocus={(event) => event.target.select()}
							onClick={(event) => (event.target as HTMLInputElement).select?.()}
							sx={darkFormControlSx}
						/>
					)}
				</Stack>
			</DialogContent>
			<DialogActions sx={{ px: 3, pb: 2 }}>
				<Button onClick={onClose} disabled={busy} sx={{ minHeight: 44, minWidth: 44 }}>
					Đóng
				</Button>
				<Button
					variant="contained"
					onClick={() => onExport(scope, scale)}
					disabled={busy || !canExport || previewLoading || Boolean(previewError)}
					sx={{
						minHeight: 44,
						minWidth: 44,
						bgcolor: "#f47a28",
						"&:hover": { bgcolor: "#ff8a36" },
					}}
				>
					{busy ? "Đang xuất…" : "Xuất PNG"}
				</Button>
			</DialogActions>
		</Dialog>
	);
}

const darkFormControlSx = {
	"& .MuiInputLabel-root": { color: "#b7b7bd" },
	"& .MuiInputLabel-root.Mui-focused": { color: "#ff8a36" },
	"& .MuiOutlinedInput-root": {
		bgcolor: "#202127",
		color: "#fff",
		"& fieldset": { borderColor: "#41424a" },
		"&:hover fieldset": { borderColor: "#777982" },
		"&.Mui-focused fieldset": { borderColor: "#ff8a36" },
	},
	"& .MuiSelect-icon": { color: "#b7b7bd" },
};
