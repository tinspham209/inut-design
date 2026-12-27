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
	IconButton,
	Stack,
	TextField,
	Typography,
	useMediaQuery,
	useTheme,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { getExportFaceLabel } from "./image/inputSelection";
import type { PngFaceMode, PngScale, PngScope } from "./render/renderPng";

type Props = {
	open: boolean;
	busy: boolean;
	activeView?: "front" | "back";
	activeVariantLabel?: string;
	exportedFace?: PngFaceMode | null;
	resizeDisclosure?: string | null;
	error?: string | null;
	link?: string | null;
	onClose: () => void;
	onExited?: () => void;
	onExport: (scope: PngScope, scale: PngScale, faceMode: PngFaceMode) => void;
	canExport?: boolean;
	renderPreview: (scope: PngScope, faceMode: PngFaceMode) => Promise<Blob>;
};

const FACE_MODE_OPTIONS: Array<{ id: PngFaceMode; label: string }> = [
	{ id: "front", label: "Mặt trước" },
	{ id: "back", label: "Mặt sau" },
	{ id: "both", label: "Cả 2 mặt" },
	{ id: "cutline", label: "Đường viền cắt" },
];

const SCOPE_OPTIONS: Array<{ id: PngScope; label: string }> = [
	{ id: "full-keychain", label: "Kèm khoen" },
	{ id: "charm-only", label: "Chỉ miếng mica" },
];

const SCALE_OPTIONS: Array<{ value: PngScale; label: string }> = [
	{ value: 2, label: "200" },
	{ value: 3, label: "300" },
	{ value: 4, label: "400" },
	{ value: 6, label: "600" },
];

function getFaceModeLabel(mode: PngFaceMode): string {
	switch (mode) {
		case "both":
			return "Cả 2 mặt";
		case "cutline":
			return "Đường viền cắt";
		default:
			return getExportFaceLabel(mode);
	}
}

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
	const theme = useTheme();
	const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
	const [scope, setScope] = useState<PngScope>("full-keychain");
	const [scale, setScale] = useState<PngScale>(3);
	const [faceMode, setFaceMode] = useState<PngFaceMode>(activeView);
	const [previewUrl, setPreviewUrl] = useState<string | null>(null);
	const [previewLoading, setPreviewLoading] = useState(false);
	const [previewError, setPreviewError] = useState<string | null>(null);
	const [copyState, setCopyState] = useState<"idle" | "copied" | "fallback">("idle");

	const activeFaceLabel = getFaceModeLabel(faceMode);

	useEffect(() => {
		if (open) {
			setFaceMode(activeView);
		}
	}, [open, activeView]);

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
		void renderPreview(scope, faceMode)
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
	}, [open, renderPreview, scope, faceMode]);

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

	const handleSelectFaceMode = (nextMode: PngFaceMode) => {
		setFaceMode(nextMode);
		if (nextMode === "cutline") {
			setScope("charm-only");
		}
	};

	const handleSelectScope = (nextScope: PngScope) => {
		if (faceMode === "cutline" && nextScope === "full-keychain") return;
		setScope(nextScope);
	};

	const showManualCopyField = Boolean(link && copyState === "fallback");
	const faceConfirmed = Boolean(link && exportedFace === faceMode);

	return (
		<Dialog
			open={open}
			onClose={busy ? undefined : onClose}
			fullScreen={isMobile}
			disableRestoreFocus={Boolean(onExited)}
			TransitionProps={{ onExited }}
			fullWidth
			maxWidth="sm"
			PaperProps={{
				sx: {
					bgcolor: "#191a20",
					color: "#fff",
					border: isMobile ? "none" : "1px solid #34353d",
					borderRadius: isMobile ? 0 : 2,
					display: "flex",
					flexDirection: "column",
					maxHeight: isMobile ? "100dvh" : "90vh",
					"& button": { textTransform: "none" },
					"& .MuiTypography-root": { textTransform: "none" },
				},
			}}
		>
			<DialogTitle
				sx={{
					px: { xs: 1.5, sm: 2 },
					py: { xs: 0.9, sm: 1.1 },
					borderBottom: "1px solid #2b2d37",
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 1,
					flexShrink: 0,
				}}
			>
				<Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
					<Typography variant="subtitle1" fontWeight={700} noWrap sx={{ fontSize: { xs: 14.5, sm: 15.5 } }}>
						Xuất ảnh
					</Typography>
					{activeVariantLabel && (
						<Box
							component="span"
							data-export-variant-label="true"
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
				<IconButton
					size="small"
					aria-label="Đóng"
					disabled={busy}
					onClick={onClose}
					sx={{
						width: 28,
						height: 28,
						color: "#c8cbd6",
						borderRadius: 1,
						"&:hover": { bgcolor: "#262834", color: "#fff" },
					}}
				>
					<CloseIcon sx={{ fontSize: 18 }} />
				</IconButton>
			</DialogTitle>

			<DialogContent
				sx={{
					px: { xs: 1.25, sm: 2 },
					pb: { xs: 1, sm: 1.25 },
					"&.MuiDialogContent-root": {
						pt: { xs: 1.25, sm: 1.5 },
					},
					display: "flex",
					flexDirection: "column",
					gap: { xs: 0.9, sm: 1.1 },
					overflowY: "auto",
					flex: 1,
					minHeight: 0,
				}}
			>
				{/* Preview stage prioritized first and largest */}
				<Box
					aria-label="Ảnh xem trước sẽ xuất"
					sx={{
						flex: { xs: "1 1 260px", sm: "0 0 auto" },
						minHeight: { xs: 220, sm: 230 },
						height: { xs: "auto", sm: 250 },
						display: "grid",
						gridTemplateRows: "minmax(0, 1fr)",
						placeItems: "center",
						overflow: "hidden",
						border: "1px solid #34353d",
						borderRadius: 1.5,
						bgcolor: "#121318",
						backgroundImage: "radial-gradient(#292a31 0.7px, transparent 0.7px)",
						backgroundSize: "16px 16px",
						p: 1,
					}}
				>
					{previewLoading ? (
						<Stack alignItems="center" spacing={0.75} role="status">
							<CircularProgress size={22} sx={{ color: "#f47a28" }} />
							<Typography variant="caption" color="grey.400" sx={{ fontSize: 11.5 }}>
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
						<Typography variant="body2" color="grey.400" sx={{ fontSize: 12.5 }}>
							Chưa có ảnh xem trước.
						</Typography>
					)}
				</Box>

				{previewError && (
					<Alert severity="warning" sx={{ py: 0.25, fontSize: 12, flexShrink: 0 }}>
						{previewError}
					</Alert>
				)}

				{/* Compact controls stack */}
				<Stack spacing={0.85} sx={{ flexShrink: 0 }}>
					<Stack spacing={0.35}>
						<Typography variant="caption" sx={{ color: "#9fa3b2", fontSize: 11.5 }}>
							Mặt xuất
						</Typography>
						<Stack
							direction="row"
							flexWrap="nowrap"
							spacing={0.35}
							role="group"
							aria-label="Chọn mặt xuất PNG"
							sx={{
								p: 0.25,
								bgcolor: "#22232a",
								border: "1px solid #34353d",
								borderRadius: 1.25,
								overflowX: "auto",
								scrollbarWidth: "none",
								"&::-webkit-scrollbar": { display: "none" },
							}}
						>
							{FACE_MODE_OPTIONS.map((option) => {
								const active = faceMode === option.id;
								return (
									<Button
										key={option.id}
										size="small"
										data-export-face-mode={option.id}
										aria-pressed={active}
										variant={active ? "contained" : "text"}
										onClick={() => handleSelectFaceMode(option.id)}
										sx={{
											minWidth: 0,
											minHeight: 26,
											height: 26,
											px: 0.9,
											borderRadius: 0.9,
											fontSize: 11.5,
											fontWeight: active ? 700 : 600,
											whiteSpace: "nowrap",
											flexShrink: 0,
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

					<Stack
						direction="row"
						spacing={0.5}
						alignItems="center"
						justifyContent="space-between"
						flexWrap="nowrap"
					>
						<Typography variant="caption" sx={{ color: "#9fa3b2", fontSize: 11.5, whiteSpace: "nowrap" }}>
							Phạm vi
						</Typography>
						<Stack
							direction="row"
							spacing={0.3}
							role="group"
							aria-label="Chọn phạm vi xuất PNG"
							sx={{
								p: 0.2,
								bgcolor: "#22232a",
								border: "1px solid #34353d",
								borderRadius: 1.25,
								flexShrink: 0,
							}}
						>
							{SCOPE_OPTIONS.map((option) => {
								const active = scope === option.id;
								const optionDisabled =
									faceMode === "cutline" && option.id === "full-keychain";
								return (
									<Button
										key={option.id}
										size="small"
										data-export-scope-mode={option.id}
										aria-pressed={active}
										disabled={optionDisabled}
										variant={active ? "contained" : "text"}
										onClick={() => handleSelectScope(option.id)}
										sx={{
											minWidth: 0,
											minHeight: 26,
											height: 26,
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
											"&.Mui-disabled": {
												color: "#5f6372",
											},
										}}
									>
										{option.label}
									</Button>
								);
							})}
						</Stack>
					</Stack>

					<Stack
						direction="row"
						spacing={0.5}
						alignItems="center"
						justifyContent="space-between"
						flexWrap="nowrap"
					>
						<Typography variant="caption" sx={{ color: "#9fa3b2", fontSize: 11.5, whiteSpace: "nowrap" }}>
							Độ phân giải
						</Typography>
						<Stack
							direction="row"
							spacing={0.25}
							role="group"
							aria-label="Chọn độ phân giải xuất PNG"
							sx={{
								p: 0.2,
								bgcolor: "#22232a",
								border: "1px solid #34353d",
								borderRadius: 1.25,
								flexShrink: 0,
							}}
						>
							{SCALE_OPTIONS.map((option) => {
								const active = scale === option.value;
								return (
									<Button
										key={option.value}
										size="small"
										data-export-scale={option.value}
										aria-pressed={active}
										variant={active ? "contained" : "text"}
										onClick={() => setScale(option.value)}
										sx={{
											minWidth: 0,
											minHeight: 26,
											height: 26,
											px: 0.75,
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
				</Stack>

				{resizeDisclosure && (
					<Alert severity="info" data-export-resize-disclosure="true" sx={{ py: 0.25, fontSize: 11.5, flexShrink: 0 }}>
						{resizeDisclosure}
					</Alert>
				)}
				{error && (
					<Alert severity="error" sx={{ py: 0.25, fontSize: 12, flexShrink: 0 }}>
						{error}
					</Alert>
				)}
				{link && (
					<Stack
						role="status"
						direction="row"
						spacing={0.75}
						alignItems="center"
						justifyContent="space-between"
						sx={{
							px: 1,
							py: 0.65,
							borderRadius: 1.25,
							bgcolor: "rgba(34, 197, 94, 0.12)",
							border: "1px solid rgba(34, 197, 94, 0.35)",
							flexShrink: 0,
						}}
					>
						<Stack direction="row" spacing={0.6} alignItems="center" sx={{ minWidth: 0 }}>
							<Box
								component="span"
								aria-hidden="true"
								sx={{
									width: 16,
									height: 16,
									borderRadius: "50%",
									bgcolor: "#22c55e",
									color: "#0b120d",
									display: "inline-flex",
									alignItems: "center",
									justifyContent: "center",
									fontSize: 11,
									fontWeight: 800,
									flexShrink: 0,
								}}
							>
								✓
							</Box>
							<Typography
								variant="caption"
								noWrap
								sx={{ color: "#bbf7d0", fontSize: 11.5, fontWeight: 600 }}
							>
								{faceConfirmed ? `Đã xuất (${activeFaceLabel})` : "Đã xuất PNG"}
							</Typography>
						</Stack>
						<Stack direction="row" spacing={0.45} alignItems="center" flexShrink={0}>
							<Button
								component="a"
								href={link}
								target="_blank"
								rel="noreferrer"
								size="small"
								variant="outlined"
								sx={{
									minWidth: 0,
									minHeight: 24,
									height: 24,
									px: 0.8,
									borderRadius: 0.9,
									borderColor: "rgba(187, 247, 208, 0.35)",
									color: "#dcfce7",
									fontSize: 11,
									fontWeight: 600,
									whiteSpace: "nowrap",
									"&:hover": { borderColor: "#4ade80", bgcolor: "rgba(34, 197, 94, 0.15)" },
								}}
							>
								Mở link
							</Button>
							<Button
								size="small"
								variant="contained"
								onClick={() => void handleCopyLink()}
								sx={{
									minWidth: 0,
									minHeight: 24,
									height: 24,
									px: 0.85,
									borderRadius: 0.9,
									bgcolor: "#22c55e",
									color: "#0b120d",
									fontSize: 11,
									fontWeight: 700,
									whiteSpace: "nowrap",
									boxShadow: "none",
									"&:hover": { bgcolor: "#4ade80", boxShadow: "none" },
								}}
							>
								{copyState === "copied" ? "Đã chép" : "Sao chép"}
							</Button>
						</Stack>
					</Stack>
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
			</DialogContent>

			<DialogActions
				sx={{
					px: { xs: 1.25, sm: 2 },
					py: { xs: 0.85, sm: 1 },
					pb: { xs: "calc(10px + env(safe-area-inset-bottom))", sm: 1 },
					borderTop: "1px solid #2b2d37",
					gap: 0.75,
					flexShrink: 0,
				}}
			>
				<Button
					variant="outlined"
					onClick={onClose}
					disabled={busy}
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
					onClick={() => onExport(scope, scale, faceMode)}
					disabled={busy || !canExport || previewLoading || Boolean(previewError)}
					sx={{
						minHeight: 34,
						height: 34,
						px: 2.25,
						flex: { xs: 1, sm: "none" },
						borderRadius: 1.25,
						bgcolor: "#f47a28",
						color: "#101116",
						fontSize: 13,
						fontWeight: 700,
						boxShadow: "none",
						"&:hover": { bgcolor: "#ff8a36", boxShadow: "none" },
						"&.Mui-disabled": { bgcolor: "#34353d", color: "#9ca3af" },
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
