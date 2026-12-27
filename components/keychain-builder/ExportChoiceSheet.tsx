import {
	Button,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Stack,
	Typography,
} from "@mui/material";

type Props = {
	open: boolean;
	activeVariantLabel?: string;
	onClose: () => void;
	onExited?: () => void;
	onChooseShowcasePng: () => void;
	onChooseCustomerProof: () => void;
};

/**
 * Customer download chooser: routes explicitly to either showcase PNG (ExportDialog)
 * or local-only dual-face proof (CustomerProofDialog). Zero pilot wording or controls.
 */
export function ExportChoiceSheet({
	open,
	activeVariantLabel,
	onClose,
	onExited,
	onChooseShowcasePng,
	onChooseCustomerProof,
}: Props) {
	return (
		<Dialog
			open={open}
			onClose={onClose}
			disableRestoreFocus={Boolean(onExited)}
			TransitionProps={{ onExited }}
			maxWidth="xs"
			fullWidth
			aria-labelledby="keychain-export-chooser-title"
			PaperProps={{
				"data-export-choice-sheet": "true",
				sx: {
					bgcolor: "#191a20",
					color: "#f5f6fa",
					border: "1px solid #34353d",
					borderRadius: 2.5,
					"& button": { textTransform: "none", minHeight: 44 },
					"& .MuiTypography-root": { textTransform: "none" },
				},
			}}
		>
			<DialogTitle
				id="keychain-export-chooser-title"
				sx={{ fontWeight: 700, fontSize: 17, pb: 0.5 }}
			>
				Tải bản xem trước
				{activeVariantLabel ? ` · ${activeVariantLabel}` : ""}
			</DialogTitle>
			<DialogContent sx={{ pt: 1 }}>
				<Typography variant="body2" sx={{ color: "#c2c5d2", mb: 1.75, lineHeight: 1.45 }}>
					Chọn định dạng bạn muốn tải về. Cả hai đều là bản xem trước tham khảo, không phải file sản xuất.
				</Typography>
				<Stack spacing={1.25}>
					<Button
						fullWidth
						variant="contained"
						data-export-choice="showcase"
						onClick={onChooseShowcasePng}
						sx={{
							minHeight: 56,
							px: 1.75,
							py: 1.1,
							borderRadius: 1.75,
							bgcolor: "#f47a28",
							color: "#101116",
							justifyContent: "flex-start",
							alignItems: "flex-start",
							flexDirection: "column",
							textAlign: "left",
							boxShadow: "none",
							"&:hover": { bgcolor: "#ff8a36", boxShadow: "none" },
							"&:focus-visible": { outline: "2px solid #ffffff", outlineOffset: 2 },
						}}
					>
						<Typography variant="subtitle2" fontWeight={750} sx={{ color: "#101116", lineHeight: 1.25 }}>
							Tải ảnh PNG giới thiệu
						</Typography>
						<Typography variant="caption" sx={{ color: "#231a12", fontSize: 12, lineHeight: 1.35 }}>
							Xuất ảnh PNG theo mặt đang xem kèm tùy chọn lưu liên kết chia sẻ.
						</Typography>
					</Button>

					<Button
						fullWidth
						variant="outlined"
						data-export-choice="proof"
						onClick={onChooseCustomerProof}
						sx={{
							minHeight: 56,
							px: 1.75,
							py: 1.1,
							borderRadius: 1.75,
							borderColor: "#4f5262",
							bgcolor: "#22242d",
							color: "#f5f6fa",
							justifyContent: "flex-start",
							alignItems: "flex-start",
							flexDirection: "column",
							textAlign: "left",
							"&:hover": { borderColor: "#f47a28", bgcolor: "#2a2c37" },
							"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
						}}
					>
						<Typography variant="subtitle2" fontWeight={700} sx={{ color: "#f5f6fa", lineHeight: 1.25 }}>
							Tải bản duyệt 2 mặt
						</Typography>
						<Typography variant="caption" sx={{ color: "#c2c5d2", fontSize: 12, lineHeight: 1.35 }}>
							Tạo ảnh đối chiếu mặt trước &amp; mặt sau cục bộ trên máy, không tải lên máy chủ.
						</Typography>
					</Button>
				</Stack>
			</DialogContent>
			<DialogActions sx={{ px: 2.5, pb: 2 }}>
				<Button
					onClick={onClose}
					sx={{
						minHeight: 44,
						minWidth: 88,
						color: "#d4d6e0",
						fontWeight: 600,
						"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
					}}
				>
					Đóng
				</Button>
			</DialogActions>
		</Dialog>
	);
}
