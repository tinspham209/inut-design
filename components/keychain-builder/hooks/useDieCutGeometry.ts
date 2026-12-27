import { useEffect, useRef, useState } from "react";
import {
	getAlphaSafeSanityCdnUrl,
	loadSanityImage,
} from "@/components/keychain-builder/image/loadSanityImage";
import { extractImageAlpha, type AlphaMask } from "@/components/keychain-builder/geometry/imageAlpha";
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

export type DieCutWorkerMessage = {
	revision: number;
	width: number;
	height: number;
	alpha: ArrayBuffer;
	sourcePlacement?: AlphaMask["sourcePlacement"];
	sizeCm: number;
	tolerancePx: number;
	paddingPx: number;
};

export type DieCutWorkerResponse = {
	revision: number;
	geometry?: DieCutGeometry;
	error?: string;
	errorCode?: DieCutErrorCode;
};

export type DieCutWorkerLike = {
	onmessage: ((event: MessageEvent<DieCutWorkerResponse>) => void) | null;
	onerror: ((event: unknown) => void) | null;
	postMessage: (message: DieCutWorkerMessage, transfer?: Transferable[]) => void;
	terminate: () => void;
};

export type DieCutGeometryRequestParams = {
	mask: AlphaMask;
	sizeCm: number;
	smoothness: number;
	paddingPx: number;
	timeoutMs?: number;
};

export type DieCutGeometryRequestOutcome =
	| { status: "ready"; geometry: DieCutGeometry }
	| { status: "error"; error: string; errorCode: DieCutErrorCode }
	| { status: "cancelled" };

export const DIE_CUT_WORKER_TIMEOUT_MS = 20_000;

export function buildDieCutWorkerRequest(params: {
	revision: number;
	mask: AlphaMask;
	sizeCm: number;
	smoothness: number;
	paddingPx: number;
}): { message: DieCutWorkerMessage; transfer: Transferable[] } {
	const buffer =
		params.mask.alpha.byteOffset === 0 &&
		params.mask.alpha.byteLength === params.mask.alpha.buffer.byteLength
			? (params.mask.alpha.buffer as ArrayBuffer)
			: params.mask.alpha.slice().buffer;
	return {
		message: {
			revision: params.revision,
			width: params.mask.width,
			height: params.mask.height,
			alpha: buffer,
			sourcePlacement: params.mask.sourcePlacement,
			sizeCm: params.sizeCm,
			tolerancePx: Math.max(0.5, 5 - params.smoothness),
			paddingPx: params.paddingPx,
		},
		transfer: [buffer],
	};
}

/**
 * Shared die-cut worker runner used by both the main builder geometry hook and live Smart Crop preview.
 * Enforces cancellation, timeout, and revision checks without introducing an alternate worker protocol.
 */
export function runDieCutGeometryRequest(
	params: DieCutGeometryRequestParams,
	options?: {
		revision?: number;
		signal?: AbortSignal;
		createWorker?: () => DieCutWorkerLike;
	},
): Promise<DieCutGeometryRequestOutcome> {
	const revision = options?.revision ?? 1;
	const signal = options?.signal;
	const timeoutMs = params.timeoutMs ?? DIE_CUT_WORKER_TIMEOUT_MS;

	if (signal?.aborted) {
		return Promise.resolve({ status: "cancelled" });
	}

	return new Promise<DieCutGeometryRequestOutcome>((resolve) => {
		let settled = false;
		let worker: DieCutWorkerLike | undefined;
		let timeout: ReturnType<typeof setTimeout> | undefined;

		const cleanup = () => {
			if (timeout) {
				clearTimeout(timeout);
				timeout = undefined;
			}
			if (signal) {
				signal.removeEventListener("abort", handleAbort);
			}
			if (worker) {
				try {
					worker.terminate();
				} catch {
					// Ignore terminate errors during teardown
				}
				worker = undefined;
			}
		};

		const finish = (outcome: DieCutGeometryRequestOutcome) => {
			if (settled) return;
			settled = true;
			cleanup();
			resolve(outcome);
		};

		const handleAbort = () => {
			finish({ status: "cancelled" });
		};

		if (signal) {
			signal.addEventListener("abort", handleAbort, { once: true });
		}

		try {
			worker = options?.createWorker
				? options.createWorker()
				: (new Worker(new URL("../geometry/dieCut.worker.ts", import.meta.url), {
						type: "module",
					}) as unknown as DieCutWorkerLike);
		} catch {
			finish({
				status: "error",
				error: "Bộ xử lý đường cắt không khả dụng. Hãy thử lại hoặc chọn khung cố định.",
				errorCode: "WORKER_FAILED",
			});
			return;
		}

		worker.onmessage = (event: MessageEvent<DieCutWorkerResponse>) => {
			if (settled || signal?.aborted) return;
			if (!isLatestGeometryRevision(event.data.revision, revision)) {
				return;
			}
			if (event.data.geometry) {
				finish({ status: "ready", geometry: event.data.geometry });
			} else {
				finish({
					status: "error",
					error: event.data.error || "Không thể tạo đường cắt.",
					errorCode: event.data.errorCode || "GENERIC_GEOMETRY_ERROR",
				});
			}
		};

		worker.onerror = () => {
			if (settled || signal?.aborted) return;
			finish({
				status: "error",
				error: "Bộ xử lý đường cắt không khả dụng. Hãy thử lại hoặc chọn khung cố định.",
				errorCode: "WORKER_FAILED",
			});
		};

		timeout = setTimeout(() => {
			if (settled || signal?.aborted) return;
			finish({
				status: "error",
				error: "Tạo đường cắt mất quá nhiều thời gian. Hãy chọn ảnh nhỏ hơn hoặc thử lại.",
				errorCode: "WORKER_TIMEOUT",
			});
		}, timeoutMs);

		try {
			const { message, transfer } = buildDieCutWorkerRequest({
				revision,
				mask: params.mask,
				sizeCm: params.sizeCm,
				smoothness: params.smoothness,
				paddingPx: params.paddingPx,
			});
			worker.postMessage(message, transfer);
		} catch {
			finish({
				status: "error",
				error: "Bộ xử lý đường cắt không khả dụng. Hãy thử lại hoặc chọn khung cố định.",
				errorCode: "WORKER_FAILED",
			});
		}
	});
}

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
		const controller = new AbortController();
		let active = true;
		// Clear stale geometry immediately so an outdated contour can never render or export as current.
		setResult({ status: "processing", revision });
		const traceUrl = getAlphaSafeSanityCdnUrl(faceUrl);
		void loadSanityImage(traceUrl)
			.then(async (image) => {
				if (!active || current !== latest.current) return;
				const mask = extractImageAlpha(image, 2048, 16, {
					rotation: frontRotation,
					flipX: frontFlipX,
				});
				const outcome = await runDieCutGeometryRequest(
					{
						mask,
						sizeCm: config.sizeCm,
						smoothness,
						paddingPx,
					},
					{
						revision: current,
						signal: controller.signal,
					},
				);
				if (!active || current !== latest.current || outcome.status === "cancelled") {
					return;
				}
				if (outcome.status === "ready") {
					setResult({ status: "ready", revision, geometry: outcome.geometry });
				} else {
					setResult({
						status: "error",
						revision,
						error: outcome.error,
						errorCode: outcome.errorCode,
					});
				}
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
			controller.abort();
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
