import { useState } from "react";
import { Button, Stack, Typography } from "@mui/material";
import type { ImageFace, AcrylicId, BackMode } from "../types";
import { extractSingleImageFile } from "../image/inputSelection";
import { BackImageStatus } from "./BackImageEditor";

type Props = {
	acrylicId: AcrylicId;
	backMode: BackMode;
	face?: ImageFace;
	hasCustomImage: boolean;
	frameAspect: number;
	onModeChange: (mode: Exclude<BackMode, "material">) => void;
	onUpload: (file?: File) => void;
	onPasteFromClipboard?: () => void;
	onMultipleFiles?: (message: string) => void;
	onDiscard: () => void;
};

export function BackControls({
	acrylicId,
	backMode,
	face,
	hasCustomImage,
	frameAspect,
	onModeChange,
	onUpload,
	onPasteFromClipboard,
	onMultipleFiles,
	onDiscard,
}: Props) {
	const [dragOver, setDragOver] = useState(false);
	const clear = acrylicId === "clear";
	const modes: Array<{ id: Exclude<BackMode, "material">; label: string; detail: string }> = [
		{ id: "through-acrylic", label: "Xuyên mica", detail: "Giữ màu vật liệu" },
		{ id: "white", label: "Lót trắng", detail: "Nền trắng mặt sau" },
		{ id: "mirror-front", label: "In hai mặt", detail: "Dùng ảnh mặt trước" },
		{ id: "custom", label: "Ảnh riêng", detail: hasCustomImage ? "Đã có ảnh" : "Tải ảnh để chọn" },
	];

	const handleSelection = (files?: FileList | null, items?: DataTransferItemList | null) => {
		const result = extractSingleImageFile({ files, items });
		if (result.status === "multiple") {
			onMultipleFiles?.(result.message);
			return;
		}
		if (result.status === "single") {
			onUpload(result.file);
		}
	};

	return (
		<Stack spacing={{ xs: 1.25, md: 0.35 }}>
			<Stack direction="row" flexWrap="wrap" gap={{ xs: 0.5, md: 0.35 }}>
				{modes.map((mode) => (
					<Button
						key={mode.id}
						aria-pressed={backMode === mode.id}
						disabled={!clear}
						onClick={() => onModeChange(mode.id)}
						sx={{
							flex: "1 1 calc(50% - 6px)",
							minWidth: 0,
							minHeight: { xs: 32, md: 30 },
							justifyContent: "flex-start",
							alignItems: "flex-start",
							flexDirection: "column",
							border: "1px solid",
							borderColor: backMode === mode.id ? "#f47a28" : "#36373e",
							color: "white",
							bgcolor: "#22232a",
							borderRadius: 1,
							px: { xs: 0.75, md: 0.6 },
							py: { xs: 0.5, md: 0.3 },
							overflow: "hidden",
						}}
					>
						<Typography variant="caption" fontWeight={700} noWrap sx={{ maxWidth: "100%" }}>
							{mode.label}
						</Typography>
						<Typography
							variant="caption"
							noWrap
							sx={{ color: "#90919a", fontSize: { xs: 9, md: 8 }, maxWidth: "100%" }}
						>
							{mode.detail}
						</Typography>
					</Button>
				))}
			</Stack>
			{backMode === "custom" && (
				<Stack
					spacing={0.5}
					onDragOver={(event) => {
						if (!clear) return;
						event.preventDefault();
						setDragOver(true);
					}}
					onDragLeave={() => setDragOver(false)}
					onDrop={(event) => {
						if (!clear) return;
						event.preventDefault();
						setDragOver(false);
						handleSelection(event.dataTransfer?.files, event.dataTransfer?.items);
					}}
					sx={{
						p: 0.5,
						borderRadius: 1,
						border: dragOver ? "1px dashed #f47a28" : "1px solid transparent",
						bgcolor: dragOver ? "#2a221d" : "transparent",
					}}
				>
					<Stack direction="row" spacing={0.5} alignItems="center" flexWrap="wrap">
						<Button
							component="label"
							variant="outlined"
							disabled={!clear}
							sx={{ alignSelf: "flex-start", minHeight: { xs: 30, md: 26 }, borderColor: "#55565f" }}
						>
							{hasCustomImage ? "Thay ảnh mặt sau" : "＋ Tải ảnh mặt sau"}
							<input
								hidden
								multiple
								aria-label="Tải ảnh mặt sau"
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
								disabled={!clear}
								onClick={onPasteFromClipboard}
								aria-label="Dán ảnh mặt sau"
								sx={{
									minHeight: { xs: 30, md: 26 },
									borderColor: "#55565f",
									color: "#e2e3ea",
									textTransform: "none",
								}}
							>
								Dán ảnh
							</Button>
						)}
					</Stack>
					<BackImageStatus face={face} frameAspect={frameAspect} onDiscard={onDiscard} />
				</Stack>
			)}
		</Stack>
	);
}
