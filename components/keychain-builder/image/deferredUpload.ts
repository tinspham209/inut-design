import {
	uploadKeychainImage,
	type KeychainUploadResponse,
} from "@/api-client/keychain";
import type { ImageFace, KeychainConfig } from "../types";
import { getExportImageIssue } from "./exportReadiness";
import type { ImageAlphaKind } from "./inputSelection";
import { evictCachedSanityImage, loadSanityImage } from "./loadSanityImage";

const MAX_LOCAL_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_LOCAL_IMAGE_PIXELS = 40_000_000;
const ACCEPTED_LOCAL_IMAGE_MIME = /^image\/(png|jpeg|webp)$/;

export type LocalMediaEntry = {
	file: File;
	uploaded?: KeychainUploadResponse;
	inflight?: Promise<KeychainUploadResponse>;
};

export type KeychainUploadFn = (
	file: File | Blob,
	filename?: string
) => Promise<KeychainUploadResponse>;

export type DecodedImageLike = {
	width: number;
	height: number;
	naturalWidth?: number;
	naturalHeight?: number;
};

export type LocalImageDecoder = (url: string) => Promise<DecodedImageLike>;

export type LocalMediaStore = {
	entries: Map<string, LocalMediaEntry>;
	has: (url?: string) => boolean;
	get: (url: string) => LocalMediaEntry | undefined;
	register: (file: File | Blob, filename?: string) => string;
	upload: (url: string, uploadFn?: KeychainUploadFn) => Promise<KeychainUploadResponse>;
	revoke: (url?: string) => void;
	clear: () => void;
};

/** Create an instance-scoped store holding local blob: files and upload deduplication cache. */
export function createLocalMediaStore(): LocalMediaStore {
	const entries = new Map<string, LocalMediaEntry>();

	const has = (url?: string) => Boolean(url && entries.has(url));
	const get = (url: string) => entries.get(url);

	const register = (file: File | Blob, filename?: string): string => {
		const normalized =
			file instanceof File
				? file
				: new File([file], filename || "keychain-image.webp", {
						type: file.type || "image/webp",
					});
		const url = URL.createObjectURL(normalized);
		entries.set(url, { file: normalized });
		return url;
	};

	const upload = async (
		url: string,
		uploadFn: KeychainUploadFn = uploadKeychainImage
	): Promise<KeychainUploadResponse> => {
		const entry = entries.get(url);
		if (!entry) {
			throw new Error("Không tìm thấy dữ liệu ảnh tạm trên thiết bị. Hãy chọn lại ảnh.");
		}
		if (entry.uploaded) return entry.uploaded;
		if (entry.inflight) return entry.inflight;

		const pending = uploadFn(entry.file, entry.file.name)
			.then((result) => {
				entry.uploaded = result;
				return result;
			})
			.finally(() => {
				entry.inflight = undefined;
			});

		entry.inflight = pending;
		return pending;
	};

	const revoke = (url?: string) => {
		if (!url) return;
		if (url.startsWith("blob:")) {
			evictCachedSanityImage(url);
			entries.delete(url);
			if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
				URL.revokeObjectURL(url);
			}
			return;
		}
		entries.delete(url);
	};

	const clear = () => {
		for (const url of Array.from(entries.keys())) {
			revoke(url);
		}
		entries.clear();
	};

	return { entries, has, get, register, upload, revoke, clear };
}

/** Revoke candidate local blob: URLs only when no active or inactive variant still references them. */
export function revokeUnusedLocalUrls(
	store: Pick<LocalMediaStore, "revoke">,
	candidateUrls: Iterable<string | undefined>,
	retainedUrls: ReadonlySet<string>
): string[] {
	const revoked: string[] = [];
	const seen = new Set<string>();
	for (const url of candidateUrls) {
		if (!url || seen.has(url) || retainedUrls.has(url)) continue;
		seen.add(url);
		store.revoke(url);
		revoked.push(url);
	}
	return revoked;
}

/** Classify whether a decoded image contains meaningful alpha transparency without a second decode pass. */
export function classifyDecodedImageAlpha(
	fileType: string,
	image: DecodedImageLike,
	width: number,
	height: number,
	createCanvas?: () => HTMLCanvasElement | null
): ImageAlphaKind | undefined {
	if (fileType === "image/jpeg") return "opaque";
	const factory =
		createCanvas ||
		(typeof document !== "undefined" ? () => document.createElement("canvas") : undefined);
	if (!factory) return undefined;
	try {
		const canvas = factory();
		if (!canvas) return undefined;
		const scale = Math.min(1, 64 / Math.max(width, height));
		const sampleWidth = Math.max(1, Math.round(width * scale));
		const sampleHeight = Math.max(1, Math.round(height * scale));
		canvas.width = sampleWidth;
		canvas.height = sampleHeight;
		const ctx = canvas.getContext("2d");
		if (!ctx || typeof ctx.drawImage !== "function" || typeof ctx.getImageData !== "function") {
			return undefined;
		}
		ctx.clearRect?.(0, 0, sampleWidth, sampleHeight);
		ctx.drawImage(image as CanvasImageSource, 0, 0, sampleWidth, sampleHeight);
		const pixels = ctx.getImageData(0, 0, sampleWidth, sampleHeight).data;
		for (let i = 3; i < pixels.length; i += 4) {
			if (pixels[i] < 250) return "transparent";
		}
		return "opaque";
	} catch {
		return undefined;
	}
}

/** Validate format, file size, pixel ceiling, and canvas-safe decoding before committing a local preview. */
export async function validateAndRegisterLocalImage(
	file: File,
	store: LocalMediaStore,
	decodeImage: LocalImageDecoder = loadSanityImage,
	createCanvas?: () => HTMLCanvasElement | null
): Promise<{ url: string; width: number; height: number; alphaKind?: ImageAlphaKind }> {
	if (!ACCEPTED_LOCAL_IMAGE_MIME.test(file.type)) {
		throw new Error("Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP.");
	}
	if (file.size <= 0) {
		throw new Error("Tệp ảnh trống hoặc không hợp lệ.");
	}
	if (file.size > MAX_LOCAL_IMAGE_BYTES) {
		throw new Error("Ảnh không được vượt quá 10 MB.");
	}

	const url = store.register(file);
	try {
		const image = await decodeImage(url);
		const width = image.naturalWidth || image.width;
		const height = image.naturalHeight || image.height;
		if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
			throw new Error("Không thể đọc kích thước ảnh.");
		}
		if (width * height > MAX_LOCAL_IMAGE_PIXELS) {
			throw new Error("Ảnh thiết kế có độ phân giải quá lớn (tối đa 40 MP).");
		}
		const alphaKind = classifyDecodedImageAlpha(file.type, image, width, height, createCanvas);
		return { url, width, height, alphaKind };
	} catch (error) {
		store.revoke(url);
		throw error;
	}
}

/** Read a local blob: file from the store or fetch a Sanity CDN source for local processing. */
export async function readKeychainSourceBlob(
	sourceUrl: string,
	store?: LocalMediaStore
): Promise<Blob> {
	if (sourceUrl.startsWith("blob:")) {
		const entry = store?.get(sourceUrl);
		if (!entry?.file) {
			throw new Error("Không tìm thấy ảnh tạm trên thiết bị để tách nền. Hãy chọn lại ảnh.");
		}
		return entry.file;
	}

	const base = typeof window !== "undefined" ? window.location.origin : "https://inutdesign.com";
	const sourceAddress = new URL(sourceUrl, base);
	if (
		sourceAddress.protocol !== "https:" ||
		sourceAddress.hostname !== "cdn.sanity.io" ||
		!sourceAddress.pathname.startsWith("/images/")
	) {
		throw new Error("Nguồn ảnh không hợp lệ để xử lý cục bộ.");
	}
	const response = await fetch(sourceAddress.toString(), {
		mode: "cors",
		credentials: "omit",
	});
	if (!response.ok) {
		throw new Error("Không tải được ảnh gốc để xử lý. Hãy thử lại.");
	}
	const source = await response.blob();
	if (!source.size || source.size > MAX_LOCAL_IMAGE_BYTES) {
		throw new Error("Ảnh gốc không hợp lệ hoặc vượt quá 10 MB.");
	}
	return source;
}

async function resolveFaceForExport(
	face: ImageFace | undefined,
	store: LocalMediaStore,
	uploadFn: KeychainUploadFn
): Promise<ImageFace | undefined> {
	if (!face) return undefined;

	const originalPromise = face.url?.startsWith("blob:")
		? store.upload(face.url, uploadFn)
		: Promise.resolve(undefined);

	const shouldUploadProcessed = Boolean(face.useProcessed && face.processedUrl?.startsWith("blob:"));
	const processedPromise = shouldUploadProcessed
		? store.upload(face.processedUrl as string, uploadFn)
		: Promise.resolve(undefined);

	const [uploadedOriginal, uploadedProcessed] = await Promise.all([
		originalPromise,
		processedPromise,
	]);

	const nextFace: ImageFace = {
		...face,
		...(uploadedOriginal ? { image: uploadedOriginal.image, url: uploadedOriginal.url } : {}),
	};

	if (face.useProcessed) {
		if (uploadedProcessed) {
			nextFace.processedImage = uploadedProcessed.image;
			nextFace.processedUrl = uploadedProcessed.url;
		}
	} else if (face.processedUrl?.startsWith("blob:")) {
		delete nextFace.processedUrl;
		delete nextFace.processedImage;
	}
	if (!nextFace.processedUrl) {
		delete nextFace.processedImage;
	}

	return nextFace;
}

/** Build a persisted snapshot config by uploading only required active local blob: slots concurrently. */
export async function resolveConfigForExport(
	config: KeychainConfig,
	store: LocalMediaStore,
	uploadFn: KeychainUploadFn = uploadKeychainImage
): Promise<KeychainConfig> {
	const [front, backCustom] = await Promise.all([
		resolveFaceForExport(config.front, store, uploadFn),
		config.backMode === "custom"
			? resolveFaceForExport(config.backCustom, store, uploadFn)
			: Promise.resolve(undefined),
	]);

	const persistedConfig: KeychainConfig = {
		...config,
		front: front || config.front,
		...(config.backMode === "custom" ? { backCustom } : { backCustom: undefined }),
	};
	if (config.backMode !== "custom") {
		delete persistedConfig.backCustom;
	}

	const issue = getExportImageIssue(persistedConfig);
	if (issue) {
		throw new Error(
			issue === "missing"
				? "Chọn ảnh hợp lệ cho mặt đang dùng trước khi xuất."
				: "Ảnh chưa sẵn sàng để lưu thiết kế."
		);
	}

	return persistedConfig;
}
