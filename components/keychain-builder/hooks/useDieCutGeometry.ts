import { useEffect, useRef, useState } from "react";
import {
	getAlphaSafeSanityCdnUrl,
	loadSanityImage,
} from "@/components/keychain-builder/image/loadSanityImage";
import { extractImageAlpha } from "@/components/keychain-builder/geometry/imageAlpha";
import {
	normalizeDieCutBorderPx,
	normalizeRotationDeg,
} from "@/components/keychain-builder/geometry/borderPolicy";
import {
	isLatestGeometryRevision,
	type DieCutErrorCode,
	type DieCutGeometry,
} from "@/components/keychain-builder/geometry/dieCut";
import type { KeychainConfig } from "@/components/keychain-builder/types";
import { getFaceImageUrl } from "@/components/keychain-builder/image/imageFace";

export type DieCutStatus = "idle" | "processing" | "ready" | "error";

export type DieCutHookResult = {
	status: DieCutStatus;
	revision: number;
	geometry?: DieCutGeometry;
	error?: string;
	errorCode?: DieCutErrorCode;
};

export function useDieCutGeometry(
	config: KeychainConfig,
	revision: number,
	sourceStatus: "ready" | "processing" | "error" = "ready",
	sourceError?: string,
	retryToken = 0,
	sourceErrorCode?: DieCutErrorCode,
): DieCutHookResult {
	const [result, setResult] = useState<DieCutHookResult>({ status: "idle", revision });
	const latest = useRef(0);
	const face = config.front;
	const faceUrl = getFaceImageUrl(face);
	const smoothness = config.shape.type === "die-cut" ? config.shape.smoothness : 4;
	const paddingPx =
		config.shape.type === "die-cut"
			? normalizeDieCutBorderPx(config.cutBorderPx, config.sizeCm)
			: (config.cutBorderPx ?? 20);
	const frontRotation = normalizeRotationDeg(face.transform.rotation);
	const frontFlipX = Boolean(face.transform.flipX);

	useEffect(() => {
		const current = ++latest.current;
		if (config.shape.type !== "die-cut") {
			setResult({ status: "idle", revision });
			return;
		}
		if (sourceStatus === "processing") {
			setResult({ status: "processing", revision });
			return;
		}
		if (sourceStatus === "error") {
			setResult({
				status: "error",
				revision,
				error: sourceError || "Không thể tách nền ảnh để tạo đường cắt.",
				errorCode: sourceErrorCode || "SOURCE_REMOVAL_FAILED",
			});
			return;
		}
		if (!faceUrl) {
			setResult({
				status: "error",
				revision,
				error: "Tải ảnh mặt trước để tạo đường cắt theo viền ảnh.",
				errorCode: "EMPTY_ARTWORK",
			});
			return;
		}
		let worker: Worker | undefined;
		let timeout: ReturnType<typeof setTimeout> | undefined;
		let active = true;
		// Clear stale geometry immediately so an outdated contour can never render or export as current.
		setResult({ status: "processing", revision });
		const traceUrl = getAlphaSafeSanityCdnUrl(faceUrl);
		void loadSanityImage(traceUrl)
			.then((image) => {
				if (!active || current !== latest.current) return;
				const mask = extractImageAlpha(image, 2048, 16, {
					rotation: frontRotation,
					flipX: frontFlipX,
				});
				worker = new Worker(new URL("../geometry/dieCut.worker.ts", import.meta.url), {
					type: "module",
				});
				worker.onmessage = (
					event: MessageEvent<{
						revision: number;
						geometry?: DieCutGeometry;
						error?: string;
						errorCode?: DieCutErrorCode;
					}>,
				) => {
					if (
						!active ||
						!isLatestGeometryRevision(event.data.revision, current) ||
						!isLatestGeometryRevision(current, latest.current)
					) {
						return;
					}
					if (timeout) clearTimeout(timeout);
					worker?.terminate();
					setResult(
						event.data.geometry
							? { status: "ready", revision, geometry: event.data.geometry }
							: {
									status: "error",
									revision,
									error: event.data.error || "Không thể tạo đường cắt.",
									errorCode: event.data.errorCode || "GENERIC_GEOMETRY_ERROR",
								},
					);
				};
				worker.onerror = () => {
					if (!active || current !== latest.current) return;
					if (timeout) clearTimeout(timeout);
					worker?.terminate();
					setResult({
						status: "error",
						revision,
						error: "Bộ xử lý đường cắt không khả dụng. Hãy thử lại hoặc chọn khung cố định.",
						errorCode: "WORKER_FAILED",
					});
				};
				timeout = setTimeout(() => {
					if (!active || current !== latest.current) return;
					worker?.terminate();
					setResult({
						status: "error",
						revision,
						error: "Tạo đường cắt mất quá nhiều thời gian. Hãy chọn ảnh nhỏ hơn hoặc thử lại.",
						errorCode: "WORKER_TIMEOUT",
					});
				}, 20_000);
				worker.postMessage(
					{
						revision: current,
						width: mask.width,
						height: mask.height,
						alpha: mask.alpha.buffer,
						sourcePlacement: mask.sourcePlacement,
						sizeCm: config.sizeCm,
						tolerancePx: Math.max(0.5, 5 - smoothness),
						paddingPx,
					},
					[mask.alpha.buffer],
				);
			})
			.catch((error) => {
				if (active && current === latest.current) {
					setResult({
						status: "error",
						revision,
						error:
							error instanceof Error ? error.message : "Không tải được ảnh để tạo đường cắt.",
						errorCode: "IMAGE_DECODE_FAILED",
					});
				}
			});
		return () => {
			active = false;
			if (timeout) clearTimeout(timeout);
			worker?.terminate();
		};
	}, [
		config.shape.type,
		config.sizeCm,
		faceUrl,
		frontRotation,
		frontFlipX,
		smoothness,
		paddingPx,
		revision,
		sourceStatus,
		sourceError,
		sourceErrorCode,
		retryToken,
	]);
	return result;
}
