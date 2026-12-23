import { Button, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import type { ImageFace } from "../types";

type Props = {
	face?: ImageFace;
	frameAspect: number;
	onDiscard: () => void;
};

export function getImageCropPercent(imageAspect: number, frameAspect: number) {
	if (
		!Number.isFinite(imageAspect) ||
		!Number.isFinite(frameAspect) ||
		imageAspect <= 0 ||
		frameAspect <= 0
	) {
		return 0;
	}
	return Math.round(
		(1 - Math.min(imageAspect, frameAspect) / Math.max(imageAspect, frameAspect)) * 100
	);
}

export function BackImageStatus({ face, frameAspect, onDiscard }: Props) {
	const [cropPercent, setCropPercent] = useState(0);
	const hasImage = Boolean(face?.url);
	const url = face?.useProcessed && face.processedUrl ? face.processedUrl : face?.url;
	useEffect(() => {
		if (!url) {
			setCropPercent(0);
			return;
		}
		let active = true;
		const image = new Image();
		image.onload = () => {
			if (!active || !image.naturalWidth || !image.naturalHeight) return;
			const imageAspect = image.naturalWidth / image.naturalHeight;
			setCropPercent(getImageCropPercent(imageAspect, frameAspect));
		};
		image.onerror = () => {
			if (active) setCropPercent(0);
		};
		image.src = url;
		return () => {
			active = false;
			image.src = "";
		};
	}, [frameAspect, url]);

	const cropWarning = Boolean(url && cropPercent >= 30);
	return (
		<Stack spacing={0.25} role="status" sx={{ mt: 0.5 }}>
			{cropWarning && (
				<Typography variant="caption" color="warning.light" role="status">
					Ảnh giữ nguyên tỷ lệ; ước tính crop {cropPercent}% để phủ vùng in.
				</Typography>
			)}
			{!hasImage && (
				<Typography variant="caption" color="grey.400" role="status">
					Chưa có ảnh mặt sau.
				</Typography>
			)}
			{hasImage && (
				<Button color="warning" onClick={onDiscard} sx={{ alignSelf: "flex-start", minHeight: { xs: 44, md: 34 } }}>
					Xóa ảnh mặt sau
				</Button>
			)}
		</Stack>
	);
}
