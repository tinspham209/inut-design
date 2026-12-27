import { useState } from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import { DEMO_SAMPLES, extractSingleImageFile } from "../image/inputSelection";

type Props = {
	hasImage: boolean;
	imageUrl?: string | null;
	isDemoSample?: boolean;
	guidanceText?: string | null;
	hasPreCropFront?: boolean;
	canSolidBgRemove?: boolean;
	hasProcessedSolidBg?: boolean;
	onSelect: (file: File) => void;
	onPasteFromClipboard?: () => void;
	onSelectSample?: (sampleUrl: string) => void;
	onMultipleFiles?: (message: string) => void;
	onRemove: () => void;
	onUndoCrop?: () => void;
	onRecrop?: () => void;
	onOpenSolidBg?: () => void;
};

export function ImageUpload({
	hasImage,
	imageUrl,
	isDemoSample = false,
	guidanceText,
	hasPreCropFront = false,
	canSolidBgRemove = false,
	hasProcessedSolidBg = false,
	onSelect,
	onPasteFromClipboard,
	onSelectSample,
	onMultipleFiles,
	onRemove,
	onUndoCrop,
	onRecrop,
	onOpenSolidBg,
}: Props) {
	const [dragOver, setDragOver] = useState(false);

	const handleSelection = (files?: FileList | null, items?: DataTransferItemList | null) => {
		const result = extractSingleImageFile({ files, items });
		if (result.status === "multiple") {
			onMultipleFiles?.(result.message);
			return;
		}
		if (result.status === "single") {
			onSelect(result.file);
		}
	};

	return (
		<Stack spacing={{ xs: 1, md: 0.5 }}>
			<Stack
				direction="row"
				spacing={{ xs: 0.75, md: 0.5 }}
				alignItems="center"
				onDragOver={(event) => {
					event.preventDefault();
					setDragOver(true);
				}}
				onDragLeave={() => setDragOver(false)}
				onDrop={(event) => {
					event.preventDefault();
					setDragOver(false);
					handleSelection(event.dataTransfer?.files, event.dataTransfer?.items);
				}}
				sx={{
					p: { xs: 0.75, md: 0.5 },
					border: "1px solid",
					borderColor: dragOver ? "#f47a28" : "#34353d",
					borderRadius: 1.5,
					bgcolor: dragOver ? "#2a221d" : "#202127",
					minWidth: 0,
					transition: "border-color 120ms ease, background-color 120ms ease",
				}}
			>
				{imageUrl ? (
					<Box
						component="img"
						src={imageUrl}
						alt={isDemoSample ? "Ảnh mẫu cục bộ mặt trước" : "Ảnh mặt trước đã chọn"}
						sx={{
							width: { xs: 38, md: 32 },
							height: { xs: 38, md: 32 },
							flex: "0 0 auto",
							borderRadius: 1,
							objectFit: "contain",
							bgcolor: "#15161a",
						}}
					/>
				) : (
					<Box
						sx={{
							width: { xs: 38, md: 32 },
							height: { xs: 38, md: 32 },
							flex: "0 0 auto",
							borderRadius: 1,
							display: "grid",
							placeItems: "center",
							bgcolor: "#2a2b32",
							color: "#85868e",
							fontSize: 18,
						}}
					>
						＋
					</Box>
				)}
				<Box sx={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
					<Typography variant="body2" fontWeight={600} noWrap sx={{ fontSize: { md: 11 } }}>
						{isDemoSample ? "Ảnh mẫu cục bộ" : hasImage ? "Ảnh thiết kế" : "Chưa có ảnh"}
					</Typography>
					<Typography
						variant="caption"
						color="grey.500"
						noWrap
						sx={{ display: "block", fontSize: { md: 9 } }}
					>
						{isDemoSample
							? "Chỉ xem trước · chưa thể xuất"
							: "PNG, JPG, WebP · kéo thả hoặc dán"}
					</Typography>
				</Box>
				<Button
					component="label"
					variant="outlined"
					aria-label={hasImage && !isDemoSample ? "Thay ảnh mặt trước" : "Tải ảnh mặt trước"}
					title={hasImage && !isDemoSample ? "Thay ảnh" : "Tải ảnh"}
					sx={{
						minWidth: { xs: 44, md: 34 },
						width: { xs: 44, md: 34 },
						height: { xs: 32, md: 30 },
						minHeight: { xs: 32, md: 30 },
						p: 0,
						flex: "0 0 auto",
						borderColor: "#55565f",
						color: "#f3f4f6",
						whiteSpace: "nowrap",
						"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
					}}
				>
					↑
					<input
						hidden
						multiple
						type="file"
						accept="image/png,image/jpeg,image/webp"
						onChange={(event) => {
							handleSelection(event.target.files);
							event.target.value = "";
						}}
					/>
				</Button>
				{onPasteFromClipboard && (
					<Button
						variant="outlined"
						size="small"
						onClick={onPasteFromClipboard}
						aria-label="Dán ảnh mặt trước"
						title="Dán ảnh từ bộ nhớ tạm vào mặt trước"
						sx={{
							minWidth: { xs: 44, md: "auto" },
							height: { xs: 32, md: 30 },
							minHeight: { xs: 32, md: 30 },
							px: { xs: 1.1, md: 0.9 },
							flex: "0 0 auto",
							borderColor: "#55565f",
							color: "#e2e3ea",
							fontSize: { xs: 12, md: 11.5 },
							whiteSpace: "nowrap",
							textTransform: "none",
							"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
						}}
					>
						Dán ảnh
					</Button>
				)}
				{hasImage && (
					<Button
						onClick={onRemove}
						aria-label="Xóa ảnh mặt trước"
						title="Xóa ảnh"
						sx={{
							minWidth: { xs: 44, md: 32 },
							width: { xs: 44, md: 32 },
							height: { xs: 32, md: 30 },
							minHeight: { xs: 32, md: 30 },
							p: 0,
							flex: "0 0 auto",
							color: "#d0d2dc",
							"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
						}}
					>
						×
					</Button>
				)}
			</Stack>
			{onSelectSample && (
				<Stack direction="row" spacing={0.4} alignItems="center" flexWrap="wrap">
					<Typography variant="caption" color="grey.500" sx={{ fontSize: 10 }}>
						Ảnh mẫu:
					</Typography>
					{DEMO_SAMPLES.map((sample) => {
						const active = isDemoSample && imageUrl === sample.url;
						return (
							<Button
								key={sample.id}
								size="small"
								aria-pressed={active}
								onClick={() => onSelectSample(sample.url)}
								sx={{
									minHeight: { xs: 30, md: 26 },
									height: { xs: 30, md: 26 },
									minWidth: { xs: 44, md: "auto" },
									px: { xs: 1.1, md: 0.85 },
									py: 0,
									borderRadius: 1.25,
									fontSize: { xs: 12, md: 11 },
									fontWeight: active ? 700 : 500,
									border: "1px solid",
									borderColor: active ? "#f47a28" : "#36373e",
									bgcolor: active ? "rgba(244, 122, 40, 0.16)" : "#22232a",
									color: active ? "#ffddb8" : "#d0d2dc",
									textTransform: "none",
									"&:hover": { borderColor: "#f47a28", bgcolor: "#2a2b34" },
									"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
								}}
							>
								{sample.label}
							</Button>
						);
					})}
				</Stack>
			)}
			{canSolidBgRemove && !isDemoSample && !hasPreCropFront && onOpenSolidBg && (
				<Stack direction="row" spacing={0.5} alignItems="center" flexWrap="wrap" useFlexGap>
					<Button
						size="small"
						variant="outlined"
						onClick={onOpenSolidBg}
						data-open-solid-bg-panel="true"
						sx={{
							minWidth: 0,
							minHeight: 26,
							height: 26,
							py: 0,
							px: 1,
							borderRadius: 1.1,
							borderColor: "#3e404e",
							bgcolor: "#22242d",
							color: "#ffbe8c",
							fontSize: 11.5,
							fontWeight: 600,
							textTransform: "none",
							boxShadow: "none",
							"&:hover": {
								borderColor: "#f47a28",
								bgcolor: "rgba(244, 122, 40, 0.12)",
								boxShadow: "none",
							},
						}}
					>
						{hasProcessedSolidBg ? "Chỉnh tách nền" : "Tách nền"}
					</Button>
				</Stack>
			)}
			{hasPreCropFront && !isDemoSample && (onUndoCrop || onRecrop) && (
				<Stack direction="row" spacing={0.5} alignItems="center" flexWrap="wrap" useFlexGap>
					{onRecrop && (
						<Button
							size="small"
							variant="outlined"
							onClick={onRecrop}
							sx={{
								minHeight: { xs: 30, md: 26 },
								px: 1,
								borderColor: "#55565f",
								color: "#f3f4f6",
								fontSize: { xs: 11.5, md: 10.5 },
								fontWeight: 600,
								textTransform: "none",
								"&:hover": { borderColor: "#f47a28" },
							}}
						>
							Cắt lại
						</Button>
					)}
					{onUndoCrop && (
						<Button
							size="small"
							variant="outlined"
							onClick={onUndoCrop}
							sx={{
								minHeight: { xs: 30, md: 26 },
								px: 1,
								borderColor: "#55565f",
								color: "#ffbe8c",
								fontSize: { xs: 11.5, md: 10.5 },
								fontWeight: 600,
								textTransform: "none",
								"&:hover": { borderColor: "#f47a28" },
							}}
						>
							Hoàn tác cắt
						</Button>
					)}
				</Stack>
			)}
			{guidanceText && (
				<Typography
					variant="caption"
					role="status"
					sx={{ color: "#b7bac6", fontSize: { xs: 11, md: 10 }, lineHeight: 1.35 }}
				>
					{guidanceText}
				</Typography>
			)}
		</Stack>
	);
}
