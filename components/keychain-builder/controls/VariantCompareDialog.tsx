import { useEffect, useMemo, useState } from "react";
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
	describeVariantDifferences,
	getVariantLabel,
	type KeychainVariantSlot,
	type VariantSlotId,
} from "../image/variantComparison";

type Props = {
	open: boolean;
	activeId: VariantSlotId;
	variantA: KeychainVariantSlot;
	variantB: KeychainVariantSlot;
	activeView: "front" | "back";
	renderPreview: (slot: KeychainVariantSlot) => Promise<Blob>;
	onSelect: (id: VariantSlotId) => void;
	onClose: () => void;
	onExited?: () => void;
};

type SlotPreviewState = {
	loading: boolean;
	url: string | null;
	error: string | null;
};

export function VariantCompareDialog({
	open,
	activeId,
	variantA,
	variantB,
	activeView,
	renderPreview,
	onSelect,
	onClose,
	onExited,
}: Props) {
	const [previews, setPreviews] = useState<Record<VariantSlotId, SlotPreviewState>>({
		A: { loading: false, url: null, error: null },
		B: { loading: false, url: null, error: null },
	});

	const diffs = useMemo(
		() => describeVariantDifferences(variantA, variantB),
		[variantA, variantB]
	);

	useEffect(() => {
		if (!open) {
			setPreviews({
				A: { loading: false, url: null, error: null },
				B: { loading: false, url: null, error: null },
			});
			return;
		}
		let active = true;
		const createdUrls: string[] = [];

		setPreviews({
			A: { loading: true, url: null, error: null },
			B: { loading: true, url: null, error: null },
		});

		const loadSlot = (slot: KeychainVariantSlot) => {
			void renderPreview(slot)
				.then((blob) => {
					if (!active) return;
					const objectUrl = URL.createObjectURL(blob);
					createdUrls.push(objectUrl);
					setPreviews((current) => ({
						...current,
						[slot.id]: { loading: false, url: objectUrl, error: null },
					}));
				})
				.catch((reason: unknown) => {
					if (!active) return;
					setPreviews((current) => ({
						...current,
						[slot.id]: {
							loading: false,
							url: null,
							error:
								reason instanceof Error
									? reason.message
									: "Không dựng được ảnh xem trước.",
						},
					}));
				});
		};

		loadSlot(variantA);
		loadSlot(variantB);

		return () => {
			active = false;
			for (const url of createdUrls) {
				URL.revokeObjectURL(url);
			}
		};
	}, [open, renderPreview, variantA, variantB]);

	const faceLabel = activeView === "back" ? "Mặt sau" : "Mặt trước";

	return (
		<Dialog
			open={open}
			onClose={onClose}
			fullWidth
			maxWidth="md"
			aria-labelledby="variant-compare-dialog-title"
			TransitionProps={{ onExited }}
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
			<DialogTitle id="variant-compare-dialog-title" sx={{ pb: 1 }}>
				Đối chiếu A/B · {faceLabel}
			</DialogTitle>
			<DialogContent>
				<Stack spacing={2} sx={{ pt: 0.5 }}>
					<Box
						sx={{
							display: "grid",
							gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
							gap: 1.5,
						}}
					>
						{([variantA, variantB] as const).map((slot) => {
							const isActive = activeId === slot.id;
							const preview = previews[slot.id];
							const label = getVariantLabel(slot.id);
							return (
								<Stack
									key={slot.id}
									spacing={1}
									data-compare-card={slot.id}
									sx={{
										p: 1.25,
										borderRadius: 1.5,
										bgcolor: "#121318",
										border: "1px solid",
										borderColor: isActive ? "#f47a28" : "#34353d",
									}}
								>
									<Stack direction="row" justifyContent="space-between" alignItems="center">
										<Typography variant="subtitle2" fontWeight={700}>
											{label}
										</Typography>
										{isActive && (
											<Typography
												variant="caption"
												sx={{
													px: 0.75,
													py: 0.2,
													borderRadius: 1,
													bgcolor: "#f47a28",
													color: "#111217",
													fontWeight: 700,
												}}
											>
												Đang chọn
											</Typography>
										)}
									</Stack>
									<Box
										sx={{
											minHeight: 0,
											height: { xs: 168, sm: 210 },
											display: "grid",
											gridTemplateRows: "minmax(0, 1fr)",
											placeItems: "center",
											overflow: "hidden",
											borderRadius: 1.25,
											border: "1px solid #2b2c35",
											bgcolor: "#17181e",
											backgroundImage: "radial-gradient(#2c2e38 0.7px, transparent 0.7px)",
											backgroundSize: "16px 16px",
										}}
									>
										{preview.loading ? (
											<Stack alignItems="center" spacing={0.75} role="status">
												<CircularProgress size={22} sx={{ color: "#f47a28" }} />
												<Typography variant="caption" color="grey.400">
													Đang dựng ảnh 2D…
												</Typography>
											</Stack>
										) : preview.url ? (
											<Box
												component="img"
												src={preview.url}
												alt={`Xem trước 2D ${label} (${faceLabel})`}
												sx={{
													display: "block",
													width: "100%",
													height: "100%",
													objectFit: "contain",
												}}
											/>
										) : (
											<Typography
												variant="caption"
												color="grey.300"
												textAlign="center"
												sx={{ px: 1.5 }}
											>
												{preview.error || "Chưa có ảnh xem trước."}
											</Typography>
										)}
									</Box>
									<Button
										fullWidth
										variant={isActive ? "contained" : "outlined"}
										onClick={() => {
											onSelect(slot.id);
											onClose();
										}}
										sx={{
											minHeight: 44,
											fontWeight: 700,
											borderRadius: 1.25,
											...(isActive
												? {
														bgcolor: "#f47a28",
														color: "#111217",
														"&:hover": { bgcolor: "#ff8a36" },
												  }
												: {
														borderColor: "#4f515e",
														color: "#f2f3f7",
														"&:hover": {
															borderColor: "#f47a28",
															bgcolor: "rgba(244,122,40,0.08)",
														},
												  }),
										}}
									>
										Chọn {label}
									</Button>
								</Stack>
							);
						})}
					</Box>

					<Box
						sx={{
							p: 1.25,
							borderRadius: 1.5,
							bgcolor: "#14151b",
							border: "1px solid #2e303a",
						}}
					>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.75 }}>
							Điểm khác biệt cấu hình
						</Typography>
						{diffs.length === 0 ? (
							<Typography variant="body2" color="grey.300">
								Hai phương án đang giống nhau — hãy đổi khoen, chất liệu hoặc dáng cắt để đối chiếu.
							</Typography>
						) : (
							<Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 0, listStyle: "none" }}>
								{diffs.map((diff) => (
									<Stack
										key={diff.id}
										component="li"
										direction={{ xs: "column", sm: "row" }}
										spacing={{ xs: 0.25, sm: 1 }}
										justifyContent="space-between"
										sx={{
											py: 0.5,
											borderBottom: "1px solid #24262f",
											"&:last-of-type": { borderBottom: 0, pb: 0 },
										}}
									>
										<Typography variant="body2" fontWeight={600} sx={{ color: "#ffbe8c", minWidth: 112 }}>
											{diff.label}
										</Typography>
										<Typography variant="body2" sx={{ color: "#e8e9f0", flex: 1 }}>
											A: {diff.valueA} · B: {diff.valueB}
										</Typography>
									</Stack>
								))}
							</Stack>
						)}
					</Box>

					<Alert
						severity="info"
						sx={{
							bgcolor: "#1f2430",
							color: "#dce6f7",
							border: "1px solid #354157",
							"& .MuiAlert-icon": { color: "#8cb8ff" },
						}}
					>
						Ảnh đối chiếu dùng bản xem 2D tĩnh trên thiết bị. Khi bấm Xuất PNG, hệ thống chỉ tải lên
						và lưu phương án đang chọn.
					</Alert>
				</Stack>
			</DialogContent>
			<DialogActions sx={{ px: 3, pb: 2 }}>
				<Button
					onClick={onClose}
					sx={{
						minHeight: 44,
						minWidth: 44,
						px: 2,
						color: "#e8e9f0",
						fontWeight: 600,
					}}
				>
					Đóng
				</Button>
			</DialogActions>
		</Dialog>
	);
}
