import { RINGS } from "@/data/keychain/catalog";
import type { FrameSvgData } from "../geometry/frameSvg";
import type { KeychainConfig } from "../types";
import {
	buildProofMetadata,
	computeProofLayout,
	normalizeConfigForProof,
	PROOF_CANVAS_HEIGHT,
	PROOF_CANVAS_WIDTH,
	PROOF_THEMES,
	type ProofMetadata,
	type ProofRect,
	type ProofThemeId,
	type ProofThemePalette,
} from "./proofMetadata";
import { renderKeychain2d, type ConnectorAssets } from "./render2d";

const FONT_STACK = `Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;

export type RenderCustomerProofOptions = {
	frame: FrameSvgData;
	config: KeychainConfig;
	frontImage?: CanvasImageSource;
	backImage?: CanvasImageSource;
	activeVariantLabel?: string;
	createdAt?: Date;
	theme?: ProofThemeId;
};

export type RenderedCustomerProof = {
	blob: Blob;
	metadata: ProofMetadata;
	width: number;
	height: number;
};

function loadLocalAsset(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image();
		image.onload = () => resolve(image);
		image.onerror = () => reject(new Error("Không tải được hình khoen móc minh họa."));
		image.src = src;
	});
}

function drawRoundedRect(
	ctx: CanvasRenderingContext2D,
	rect: ProofRect,
	radius: number
) {
	const r = Math.min(radius, rect.width / 2, rect.height / 2);
	ctx.beginPath();
	ctx.moveTo(rect.x + r, rect.y);
	ctx.arcTo(rect.x + rect.width, rect.y, rect.x + rect.width, rect.y + rect.height, r);
	ctx.arcTo(rect.x + rect.width, rect.y + rect.height, rect.x, rect.y + rect.height, r);
	ctx.arcTo(rect.x, rect.y + rect.height, rect.x, rect.y, r);
	ctx.arcTo(rect.x, rect.y, rect.x + rect.width, rect.y, r);
	ctx.closePath();
}

function wrapTextLines(
	ctx: CanvasRenderingContext2D,
	text: string,
	maxWidth: number
): string[] {
	const words = text.split(/\s+/).filter(Boolean);
	if (words.length === 0) return [];
	const lines: string[] = [];
	let current = words[0];
	for (let i = 1; i < words.length; i += 1) {
		const candidate = `${current} ${words[i]}`;
		if (ctx.measureText(candidate).width <= maxWidth) {
			current = candidate;
		} else {
			lines.push(current);
			current = words[i];
		}
	}
	lines.push(current);
	return lines;
}

function drawStageDots(ctx: CanvasRenderingContext2D, rect: ProofRect, palette: ProofThemePalette) {
	ctx.save();
	drawRoundedRect(ctx, rect, 12);
	ctx.fillStyle = palette.stageBg;
	ctx.fill();
	ctx.strokeStyle = palette.stageBorder;
	ctx.lineWidth = 1.5;
	ctx.stroke();
	ctx.clip();

	ctx.fillStyle = palette.stageDot;
	const step = 24;
	for (let y = rect.y + step / 2; y < rect.y + rect.height; y += step) {
		for (let x = rect.x + step / 2; x < rect.x + rect.width; x += step) {
			ctx.beginPath();
			ctx.arc(x, y, 1.35, 0, Math.PI * 2);
			ctx.fill();
		}
	}
	ctx.restore();
}

function drawPillBadge(
	ctx: CanvasRenderingContext2D,
	text: string,
	rightX: number,
	centerY: number,
	bg: string,
	fg: string,
	fontPx: number,
	padX = 16,
	height = 38
) {
	ctx.save();
	ctx.font = `700 ${fontPx}px ${FONT_STACK}`;
	const textWidth = ctx.measureText(text).width;
	const width = Math.ceil(textWidth + padX * 2);
	const rect: ProofRect = {
		x: rightX - width,
		y: centerY - height / 2,
		width,
		height,
	};
	drawRoundedRect(ctx, rect, height / 2);
	ctx.fillStyle = bg;
	ctx.fill();
	ctx.fillStyle = fg;
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillText(text, rect.x + width / 2, centerY + 1);
	ctx.restore();
	return width;
}

/**
 * Render a local-only dual-face customer proof PNG (1600×1080) using pure 2D offscreen canvases.
 * Zero WebGL dependency, zero server uploads, zero snapshot writes, and no watermark over artwork.
 */
export async function renderCustomerProofPng(
	options: RenderCustomerProofOptions
): Promise<RenderedCustomerProof> {
	const { frame, config, frontImage, backImage, activeVariantLabel, createdAt, theme = "light" } = options;
	const palette = PROOF_THEMES[theme] ?? PROOF_THEMES.light;
	const normalizedConfig = normalizeConfigForProof(config);
	const metadata = buildProofMetadata(config, { activeVariantLabel, createdAt });
	const layout = computeProofLayout(PROOF_CANVAS_WIDTH, PROOF_CANVAS_HEIGHT);

	const ringSrc = RINGS.find((item) => item.id === normalizedConfig.ringId)?.src;
	const ring = ringSrc ? await loadLocalAsset(ringSrc) : undefined;
	let connectors: ConnectorAssets | undefined;
	if (ring && normalizedConfig.ringId === "ring-01") {
		const names = [
			"keychain_01_f",
			"keychain_01_b",
			"keychain_02_f",
			"keychain_02_b",
			"keychain_03_f",
			"keychain_03_b",
			"keychain_tail_f",
			"keychain_tail_b",
		];
		const images = await Promise.all(
			names.map((name) => loadLocalAsset(`/keychain/connectors/${name}.png`))
		);
		connectors = {
			ring1Front: images[0],
			ring1Back: images[1],
			ring2Front: images[2],
			ring2Back: images[3],
			ring3Front: images[4],
			ring3Back: images[5],
			tailFront: images[6],
			tailBack: images[7],
		};
	}

	// Render front and back on identical offscreen canvas dimensions so scale matches exactly.
	const faceWidth = layout.frontStageRect.width;
	const faceHeight = layout.frontStageRect.height;
	const frontCanvas = document.createElement("canvas");
	frontCanvas.width = faceWidth;
	frontCanvas.height = faceHeight;
	const backCanvas = document.createElement("canvas");
	backCanvas.width = faceWidth;
	backCanvas.height = faceHeight;

	const backSource =
		metadata.effectiveBackMode === "custom"
			? backImage
			: metadata.effectiveBackMode === "through-acrylic" ||
				  metadata.effectiveBackMode === "mirror-front"
				? frontImage
				: undefined;

	const sheetCanvas = document.createElement("canvas");
	sheetCanvas.width = layout.width;
	sheetCanvas.height = layout.height;

	try {
		await renderKeychain2d(
			frontCanvas,
			frame,
			normalizedConfig,
			frontImage,
			"front",
			ring,
			connectors
		);
		await renderKeychain2d(
			backCanvas,
			frame,
			normalizedConfig,
			backSource,
			"back",
			ring,
			connectors
		);

		const ctx = sheetCanvas.getContext("2d");
		if (!ctx) {
			throw new Error("Thiết bị không hỗ trợ Canvas 2D để tạo bản duyệt.");
		}

		// Themed background stage
		ctx.fillStyle = palette.canvasBg;
		ctx.fillRect(0, 0, layout.width, layout.height);

		// Header card (outside artwork)
		drawRoundedRect(ctx, layout.headerRect, 14);
		ctx.fillStyle = palette.surfaceBg;
		ctx.fill();
		ctx.strokeStyle = palette.borderColor;
		ctx.lineWidth = 2;
		ctx.stroke();

		ctx.fillStyle = "#f47a28";
		drawRoundedRect(
			ctx,
			{ x: layout.headerRect.x + 20, y: layout.headerRect.y + 18, width: 8, height: 40 },
			4
		);
		ctx.fill();

		ctx.fillStyle = palette.textPrimary;
		ctx.font = `800 28px ${FONT_STACK}`;
		ctx.textAlign = "left";
		ctx.textBaseline = "middle";
		ctx.fillText(
			metadata.header,
			layout.headerRect.x + 42,
			layout.headerRect.y + layout.headerRect.height / 2 + 1
		);

		let rightCursor = layout.headerRect.x + layout.headerRect.width - 22;
		const headerCenterY = layout.headerRect.y + layout.headerRect.height / 2;
		if (metadata.activeVariantLabel) {
			const pillW = drawPillBadge(
				ctx,
				metadata.activeVariantLabel,
				rightCursor,
				headerCenterY,
				"#f47a28",
				"#111217",
				18,
				16,
				36
			);
			rightCursor -= pillW + 16;
		}

		// Color-shift note right inside the header (no separate warning banner)
		ctx.fillStyle = palette.textMuted;
		ctx.font = `600 18px ${FONT_STACK}`;
		ctx.textAlign = "right";
		ctx.textBaseline = "middle";
		ctx.fillText(metadata.disclaimer, rightCursor, headerCenterY + 1);

		// Render front & back preview cards side by side at identical scale
		const cards: Array<{
			card: ProofRect;
			stage: ProofRect;
			title: string;
			badge: string;
			source: HTMLCanvasElement;
		}> = [
			{
				card: layout.frontCardRect,
				stage: layout.frontStageRect,
				title: metadata.frontTitle,
				badge: "Tỷ lệ 1:1",
				source: frontCanvas,
			},
			{
				card: layout.backCardRect,
				stage: layout.backStageRect,
				title: metadata.backTitle,
				badge: metadata.backModeLabel,
				source: backCanvas,
			},
		];

		for (const item of cards) {
			drawRoundedRect(ctx, item.card, 16);
			ctx.fillStyle = palette.surfaceBg;
			ctx.fill();
			ctx.strokeStyle = palette.borderColor;
			ctx.lineWidth = 2;
			ctx.stroke();

			ctx.fillStyle = palette.textPrimary;
			ctx.font = `800 26px ${FONT_STACK}`;
			ctx.textAlign = "left";
			ctx.textBaseline = "middle";
			ctx.fillText(item.title, item.card.x + 22, item.card.y + 33);

			drawPillBadge(
				ctx,
				item.badge,
				item.card.x + item.card.width - 20,
				item.card.y + 32,
				palette.badgeBg,
				palette.textSecondary,
				15,
				12,
				30
			);

			drawStageDots(ctx, item.stage, palette);

			// Composite charm with soft drop shadow outside silhouette (never alters artwork pixels)
			ctx.save();
			ctx.shadowColor = palette.shadowColor;
			ctx.shadowBlur = 18;
			ctx.shadowOffsetX = 0;
			ctx.shadowOffsetY = 6;
			ctx.drawImage(item.source, item.stage.x, item.stage.y);
			ctx.restore();
		}

		// Right-hand specification panel
		drawRoundedRect(ctx, layout.specPanelRect, 16);
		ctx.fillStyle = palette.surfaceBg;
		ctx.fill();
		ctx.strokeStyle = palette.borderColor;
		ctx.lineWidth = 2;
		ctx.stroke();

		const specPadX = 26;
		const specContentWidth = layout.specPanelRect.width - specPadX * 2;
		let cursorY = layout.specPanelRect.y + 34;

		ctx.fillStyle = palette.textMuted;
		ctx.font = `800 18px ${FONT_STACK}`;
		ctx.textAlign = "left";
		ctx.textBaseline = "top";
		ctx.fillText("THÔNG SỐ MẪU", layout.specPanelRect.x + specPadX, cursorY);
		cursorY += 34;

		ctx.strokeStyle = palette.dividerColor;
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(layout.specPanelRect.x + specPadX, cursorY);
		ctx.lineTo(layout.specPanelRect.x + layout.specPanelRect.width - specPadX, cursorY);
		ctx.stroke();
		cursorY += 18;

		for (let i = 0; i < metadata.rows.length; i += 1) {
			const row = metadata.rows[i];

			ctx.fillStyle = palette.textMuted;
			ctx.font = `700 16px ${FONT_STACK}`;
			ctx.fillText(row.label, layout.specPanelRect.x + specPadX, cursorY);
			cursorY += 23;

			ctx.fillStyle = palette.textPrimary;
			ctx.font = `800 22px ${FONT_STACK}`;
			const valueLines = wrapTextLines(ctx, row.value, specContentWidth);
			for (const line of valueLines) {
				ctx.fillText(line, layout.specPanelRect.x + specPadX, cursorY);
				cursorY += 28;
			}

			if (row.note) {
				ctx.fillStyle = palette.textSecondary;
				ctx.font = `500 16px ${FONT_STACK}`;
				const noteLines = wrapTextLines(ctx, row.note, specContentWidth);
				for (const line of noteLines) {
					ctx.fillText(line, layout.specPanelRect.x + specPadX, cursorY);
					cursorY += 22;
				}
			}

			if (i < metadata.rows.length - 1) {
				cursorY += 10;
				ctx.strokeStyle = palette.dividerColor;
				ctx.lineWidth = 1.5;
				ctx.beginPath();
				ctx.moveTo(layout.specPanelRect.x + specPadX, cursorY);
				ctx.lineTo(layout.specPanelRect.x + layout.specPanelRect.width - specPadX, cursorY);
				ctx.stroke();
				cursorY += 14;
			}
		}

		const blob = await new Promise<Blob | null>((resolve) =>
			sheetCanvas.toBlob(resolve, "image/png")
		);
		if (!blob) {
			throw new Error("Không thể tạo ảnh PNG bản duyệt trên thiết bị này.");
		}
		return {
			blob,
			metadata,
			width: layout.width,
			height: layout.height,
		};
	} finally {
		frontCanvas.width = 0;
		frontCanvas.height = 0;
		backCanvas.width = 0;
		backCanvas.height = 0;
		sheetCanvas.width = 0;
		sheetCanvas.height = 0;
	}
}
