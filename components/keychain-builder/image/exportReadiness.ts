import type { KeychainConfig, ImageFace } from "../types";

export type FaceIssue = "missing" | "local" | "stale" | "invalid-url";
export type LocalBlobCheck = (url: string) => boolean;

function isSanityCdnUrl(url: string): boolean {
	try {
		const parsed = new URL(url);
		return (
			parsed.protocol === "https:" &&
			parsed.hostname === "cdn.sanity.io" &&
			parsed.pathname.startsWith("/images/")
		);
	} catch {
		return false;
	}
}

function imageUrlMatchesReference(url: string, image?: ImageFace["image"]): boolean {
	if (!image || image._type !== "image" || image.asset?._type !== "reference") return false;
	const refHash = image.asset._ref.match(/^image-([a-f0-9]+)-/i)?.[1];
	if (!refHash) return false;
	try {
		const parsed = new URL(url);
		return (
			parsed.protocol === "https:" &&
			parsed.hostname === "cdn.sanity.io" &&
			parsed.pathname.startsWith("/images/") &&
			new RegExp(`/${refHash}-[^/]+\\.[a-z0-9]+$`, "i").test(parsed.pathname)
		);
	} catch {
		return false;
	}
}

function getSlotIssue(
	url: string,
	image: ImageFace["image"] | undefined,
	hasLocalBlob?: LocalBlobCheck
): FaceIssue | undefined {
	if (url.startsWith("blob:") || url.startsWith("data:")) {
		if (hasLocalBlob && url.startsWith("blob:") && hasLocalBlob(url)) return undefined;
		return "local";
	}
	if (!isSanityCdnUrl(url)) return "invalid-url";
	if (!imageUrlMatchesReference(url, image)) return "stale";
	return undefined;
}

function getFaceIssue(
	face: ImageFace | undefined,
	required: boolean,
	hasLocalBlob?: LocalBlobCheck
): FaceIssue | undefined {
	if (!required) return undefined;
	if (!face || !face.url) return "missing";
	if (face.useProcessed && !face.processedUrl) return "missing";

	const originalIssue = getSlotIssue(face.url, face.image, hasLocalBlob);
	if (originalIssue) return originalIssue;

	if (hasLocalBlob) {
		if (face.useProcessed && face.processedUrl) {
			const processedIssue = getSlotIssue(face.processedUrl, face.processedImage, hasLocalBlob);
			if (processedIssue) return processedIssue;
		}
		return undefined;
	}

	if (face.processedImage && !face.processedUrl) return "stale";
	if (face.processedUrl) {
		const processedIssue = getSlotIssue(face.processedUrl, face.processedImage);
		if (processedIssue) return processedIssue;
	}
	return undefined;
}

/** Validate persisted snapshot readiness: every active slot must reference a matching Sanity CDN image. */
export function getExportImageIssue(config: KeychainConfig): FaceIssue | undefined {
	return (
		getFaceIssue(config.front, true) ||
		getFaceIssue(config.backCustom, config.backMode === "custom")
	);
}

/** Validate draft export readiness: allow registered local blob: previews alongside Sanity CDN assets. */
export function getDraftExportImageIssue(
	config: KeychainConfig,
	hasLocalBlob: LocalBlobCheck
): FaceIssue | undefined {
	return (
		getFaceIssue(config.front, true, hasLocalBlob) ||
		getFaceIssue(config.backCustom, config.backMode === "custom", hasLocalBlob)
	);
}
