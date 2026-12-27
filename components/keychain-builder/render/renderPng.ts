import { RINGS } from "@/data/keychain/catalog";
import type { FrameSvgData } from "../geometry/frameSvg";
import type { KeychainConfig } from "../types";
import {
	getFullKeychainHeight,
	renderCutline2d,
	renderKeychain2d,
	type ConnectorAssets,
	type RenderSide,
} from "./render2d";

export type PngScale = 1 | 2 | 3 | 4 | 6;
export type PngScope = "full-keychain" | "charm-only";
export type PngFaceMode = "front" | "back" | "both" | "cutline";

const MAX_EXPORT_DIM = 8192;
const MAX_EXPORT_PIXELS = 48_000_000;

function loadLocalImage(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error("Không tải được hình móc demo.")); image.src = src;
	});
}

async function loadHardwareAssets(config: KeychainConfig, scope: PngScope) {
	const ringSrc = RINGS.find((item) => item.id === config.ringId)?.src;
	if (scope === "full-keychain" && !ringSrc) throw new Error("Không tìm thấy móc demo trong catalog.");
	const ring = scope === "full-keychain" && ringSrc ? await loadLocalImage(ringSrc) : undefined;
	let connectors: ConnectorAssets | undefined;
	if (ring && config.ringId === "ring-01") {
		const names = ["keychain_01_f", "keychain_01_b", "keychain_02_f", "keychain_02_b", "keychain_03_f", "keychain_03_b", "keychain_tail_f", "keychain_tail_b"];
		const images = await Promise.all(names.map((name) => loadLocalImage(`/keychain/connectors/${name}.png`)));
		connectors = { ring1Front: images[0], ring1Back: images[1], ring2Front: images[2], ring2Back: images[3], ring3Front: images[4], ring3Back: images[5], tailFront: images[6], tailBack: images[7] };
	}
	return { ring, connectors };
}

export async function renderShowcasePng(frame: FrameSvgData, config: KeychainConfig, image?: CanvasImageSource, scale: PngScale = 1, scope: PngScope = "full-keychain", side: RenderSide = "front"): Promise<Blob> {
	const charmWidth = Math.round(config.sizeCm * 100 * scale);
	const { ring, connectors } = await loadHardwareAssets(config, scope);
	const outputHeight = Math.ceil(charmWidth * getFullKeychainHeight(frame, config, ring) / frame.viewBox[2]);
	if (charmWidth > MAX_EXPORT_DIM || outputHeight > MAX_EXPORT_DIM || charmWidth * outputHeight > MAX_EXPORT_PIXELS) {
		throw new Error("Kích thước xuất vượt giới hạn thiết bị. Hãy chọn độ phân giải thấp hơn.");
	}
	const output = document.createElement("canvas"); output.width = charmWidth; output.height = outputHeight;
	await renderKeychain2d(output, frame, config, image, side, ring, connectors);
	const blob = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, "image/png"));
	output.width = 0; output.height = 0;
	if (!blob) throw new Error("Không thể tạo PNG trên thiết bị này");
	return blob;
}

export async function renderDualFaceShowcasePng(
	frame: FrameSvgData,
	config: KeychainConfig,
	frontImage?: CanvasImageSource,
	backImage?: CanvasImageSource,
	scale: PngScale = 3,
	scope: PngScope = "full-keychain"
): Promise<Blob> {
	const { ring, connectors } = await loadHardwareAssets(config, scope);
	let charmWidth = Math.round(config.sizeCm * 100 * scale);
	let outputHeight = Math.ceil((charmWidth * getFullKeychainHeight(frame, config, ring)) / frame.viewBox[2]);
	let gap = Math.round(charmWidth * 0.14);
	let totalWidth = charmWidth * 2 + gap;

	// Scale down proportionally only if dual-face dimensions exceed safe browser canvas limits
	const dimRatio = Math.min(1, MAX_EXPORT_DIM / Math.max(totalWidth, outputHeight));
	const areaRatio = Math.min(1, Math.sqrt(MAX_EXPORT_PIXELS / Math.max(1, totalWidth * outputHeight)));
	const clampRatio = Math.min(dimRatio, areaRatio);
	if (clampRatio < 1) {
		charmWidth = Math.max(64, Math.floor(charmWidth * clampRatio));
		outputHeight = Math.max(64, Math.floor(outputHeight * clampRatio));
		gap = Math.max(12, Math.floor(gap * clampRatio));
		totalWidth = charmWidth * 2 + gap;
	}

	const frontCanvas = document.createElement("canvas");
	frontCanvas.width = charmWidth;
	frontCanvas.height = outputHeight;
	const backCanvas = document.createElement("canvas");
	backCanvas.width = charmWidth;
	backCanvas.height = outputHeight;
	const output = document.createElement("canvas");
	output.width = totalWidth;
	output.height = outputHeight;

	try {
		const effectiveBackSource =
			config.acrylicId === "clear" && config.backMode === "custom"
				? backImage
				: config.acrylicId === "clear" &&
					  (config.backMode === "through-acrylic" || config.backMode === "mirror-front")
					? frontImage
					: undefined;

		await renderKeychain2d(frontCanvas, frame, config, frontImage, "front", ring, connectors);
		await renderKeychain2d(backCanvas, frame, config, effectiveBackSource, "back", ring, connectors);

		const ctx = output.getContext("2d");
		if (!ctx) throw new Error("Thiết bị không hỗ trợ Canvas 2D.");
		ctx.clearRect(0, 0, totalWidth, outputHeight);
		ctx.drawImage(frontCanvas, 0, 0);
		ctx.drawImage(backCanvas, charmWidth + gap, 0);

		const blob = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, "image/png"));
		if (!blob) throw new Error("Không thể tạo PNG trên thiết bị này");
		return blob;
	} finally {
		frontCanvas.width = 0;
		frontCanvas.height = 0;
		backCanvas.width = 0;
		backCanvas.height = 0;
		output.width = 0;
		output.height = 0;
	}
}

export async function renderCutlineShowcasePng(
	frame: FrameSvgData,
	config: KeychainConfig,
	scale: PngScale = 3
): Promise<Blob> {
	let charmWidth = Math.round(config.sizeCm * 100 * scale);
	let outputHeight = Math.ceil((charmWidth * getFullKeychainHeight(frame, config)) / frame.viewBox[2]);

	const dimRatio = Math.min(1, MAX_EXPORT_DIM / Math.max(charmWidth, outputHeight));
	const areaRatio = Math.min(1, Math.sqrt(MAX_EXPORT_PIXELS / Math.max(1, charmWidth * outputHeight)));
	const clampRatio = Math.min(dimRatio, areaRatio);
	if (clampRatio < 1) {
		charmWidth = Math.max(64, Math.floor(charmWidth * clampRatio));
		outputHeight = Math.max(64, Math.floor(outputHeight * clampRatio));
	}

	const output = document.createElement("canvas");
	output.width = charmWidth;
	output.height = outputHeight;

	try {
		await renderCutline2d(output, frame, config);
		const blob = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, "image/png"));
		if (!blob) throw new Error("Không thể tạo PNG trên thiết bị này");
		return blob;
	} finally {
		output.width = 0;
		output.height = 0;
	}
}
