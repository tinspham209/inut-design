const imageCache = new Map<string, Promise<HTMLImageElement>>();

export function evictCachedSanityImage(url?: string): void {
	if (url) imageCache.delete(url);
}

/**
 * Return an alpha-safe Sanity CDN asset URL without lossy `auto=format` / `fm=jpg` / resize query params.
 * Non-Sanity URLs (such as `blob:` or local `/keychain/...` assets) are returned unchanged.
 */
export function getAlphaSafeSanityCdnUrl(url: string): string {
	if (!url || url.startsWith("blob:") || url.startsWith("data:") || url.startsWith("/")) {
		return url;
	}
	try {
		const parsed = new URL(url);
		if (parsed.hostname === "cdn.sanity.io" && parsed.pathname.startsWith("/images/")) {
			return `${parsed.origin}${parsed.pathname}`;
		}
	} catch {
		return url;
	}
	return url;
}

/** Build ordered alpha-safe load candidates; never silently substitute flattened JPEG (`fm=jpg`). */
export function buildAlphaSafeLoadCandidates(url: string): string[] {
	const isLocalObject = url.startsWith("blob:") || url.startsWith("data:");
	if (isLocalObject) return [url];
	const candidates: string[] = [url];
	const original = getAlphaSafeSanityCdnUrl(url);
	if (original !== url) {
		candidates.push(original);
	}
	try {
		const parsed = new URL(original);
		if (parsed.hostname === "cdn.sanity.io" && parsed.pathname.startsWith("/images/")) {
			const pngFallback = `${original}?fm=png`;
			if (!candidates.includes(pngFallback)) {
				candidates.push(pngFallback);
			}
		}
	} catch {
		// Relative/local path: no CDN fallback needed
	}
	return candidates;
}

export async function loadSanityImage(url: string): Promise<HTMLImageElement> {
	if (typeof window === "undefined") throw new Error("Ảnh chỉ tải được trong trình duyệt");
	const cached = imageCache.get(url);
	if (cached) return cached;
	const pending = load(url);
	imageCache.set(url, pending);
	try {
		return await pending;
	} catch (error) {
		imageCache.delete(url);
		throw error;
	}
}

async function load(url: string): Promise<HTMLImageElement> {
	const isLocalObject = url.startsWith("blob:") || url.startsWith("data:");
	const candidates = buildAlphaSafeLoadCandidates(url);
	let lastError: unknown;
	for (const candidate of candidates) {
		const canvas = document.createElement("canvas");
		try {
			const image = new Image();
			if (!isLocalObject) image.crossOrigin = "anonymous";
			image.decoding = "async";
			await new Promise<void>((resolve, reject) => {
				image.onload = () => resolve();
				image.onerror = () => reject(new Error("Không tải được ảnh dùng cho bản xem trước"));
				image.src = candidate;
			});
			canvas.width = canvas.height = 1;
			const context = canvas.getContext("2d");
			if (!context) throw new Error("Canvas không khả dụng trên thiết bị này");
			context.drawImage(image, 0, 0, 1, 1);
			context.getImageData(0, 0, 1, 1);
			return image;
		} catch (error) {
			lastError = error;
		} finally {
			canvas.width = 0;
			canvas.height = 0;
		}
	}
	throw new Error(
		`Không tải được ảnh giữ nguyên nền trong suốt từ máy chủ. Hãy thử lại hoặc chọn lại ảnh. ${
			lastError instanceof Error ? lastError.message : ""
		}`.trim()
	);
}
