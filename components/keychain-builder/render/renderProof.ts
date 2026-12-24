import { RINGS } from "@/data/keychain/catalog";
import type { FrameSvgData } from "../geometry/frameSvg";
import type { KeychainConfig } from "../types";
import {
	buildProofMetadata,
	computeProofLayout,
	normalizeConfigForProof,
	PROOF_ACCENT_COLOR,
	PROOF_BACKGROUND_COLOR,
	PROOF_BORDER_COLOR,
	PROOF_CANVAS_HEIGHT,
	PROOF_CANVAS_WIDTH,
	PROOF_CARD_STAGE_COLOR,
	PROOF_SURFACE_COLOR,
	PROOF_TEXT_MUTED,
	PROOF_TEXT_PRIMARY,
	PROOF_TEXT_SECONDARY,
	type ProofMetadata,
	type ProofRect,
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

function drawStageDots(ctx: CanvasRenderingContext2D, rect: ProofRect) {
	ctx.save();
	drawRoundedRect(ctx, rect, 12);
	ctx.fillStyle = PROOF_CARD_STAGE_COLOR;
	ctx.fill();
	ctx.strokeStyle = "#cbd5e1";
	ctx.lineWidth = 1.5;
	ctx.stroke();
	ctx.clip();

	ctx.fillStyle = "rgba(100, 116, 139, 0.22)";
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
	const { frame, config, frontImage, backImage, activeVariantLabel, createdAt } = options;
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

		// Light neutral background stage
		ctx.fillStyle = PROOF_BACKGROUND_COLOR;
		ctx.fillRect(0, 0, layout.width, layout.height);

		// Header card (outside artwork)
		drawRoundedRect(ctx, layout.headerRect, 14);
		ctx.fillStyle = PROOF_SURFACE_COLOR;
		ctx.fill();
		ctx.strokeStyle = PROOF_BORDER_COLOR;
		ctx.lineWidth = 2;
		ctx.stroke();

		ctx.fillStyle = "#f47a28";
		drawRoundedRect(
			ctx,
			{ x: layout.headerRect.x + 20, y: layout.headerRect.y + 18, width: 8, height: 40 },
			4
		);
		ctx.fill();

		ctx.fillStyle = PROOF_TEXT_PRIMARY;
		ctx.font = `800 30px ${FONT_STACK}`;
		ctx.textAlign = "left";
		ctx.textBaseline = "middle";
		ctx.fillText(
			metadata.header,
			layout.headerRect.x + 42,
			layout.headerRect.y + layout.headerRect.height / 2 + 1
		);

		let rightCursor = layout.headerRect.x + layout.headerRect.width - 22;
		const headerCenterY = layout.headerRect.y + layout.headerRect.height / 2;
		const refWidth = drawPillBadge(
			ctx,
			metadata.localReference,
			rightCursor,
			headerCenterY,
			"#e2e8f0",
			PROOF_TEXT_PRIMARY,
			19,
			18,
			40
		);
		rightCursor -= refWidth + 12;
		if (metadata.activeVariantLabel) {
			drawPillBadge(
				ctx,
				metadata.activeVariantLabel,
				rightCursor,
				headerCenterY,
				"#f47a28",
				"#111217",
				19,
				18,
				40
			);
		}

		// Simulation disclaimer banner (prominent, strictly outside artwork)
		drawRoundedRect(ctx, layout.disclaimerRect, 12);
		ctx.fillStyle = "#fff7ed";
		ctx.fill();
		ctx.strokeStyle = "#f47a28";
		ctx.lineWidth = 2.5;
		ctx.stroke();

		ctx.fillStyle = "#9a3412";
		ctx.font = `800 22px ${FONT_STACK}`;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(
			metadata.disclaimer,
			layout.disclaimerRect.x + layout.disclaimerRect.width / 2,
			layout.disclaimerRect.y + layout.disclaimerRect.height / 2 + 1
		);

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
			ctx.fillStyle = PROOF_SURFACE_COLOR;
			ctx.fill();
			ctx.strokeStyle = PROOF_BORDER_COLOR;
			ctx.lineWidth = 2;
			ctx.stroke();

			ctx.fillStyle = PROOF_TEXT_PRIMARY;
			ctx.font = `800 26px ${FONT_STACK}`;
			ctx.textAlign = "left";
			ctx.textBaseline = "middle";
			ctx.fillText(item.title, item.card.x + 22, item.card.y + 33);

			drawPillBadge(
				ctx,
				item.badge,
				item.card.x + item.card.width - 20,
				item.card.y + 32,
				"#eef1f5",
				PROOF_TEXT_SECONDARY,
				15,
				12,
				30
			);

			drawStageDots(ctx, item.stage);

			// Composite charm with soft drop shadow outside silhouette (never alters artwork pixels)
			ctx.save();
			ctx.shadowColor = "rgba(17, 18, 23, 0.16)";
			ctx.shadowBlur = 18;
			ctx.shadowOffsetX = 0;
			ctx.shadowOffsetY = 6;
			ctx.drawImage(item.source, item.stage.x, item.stage.y);
			ctx.restore();
		}

		// Right-hand specification panel
		drawRoundedRect(ctx, layout.specPanelRect, 16);
		ctx.fillStyle = PROOF_SURFACE_COLOR;
		ctx.fill();
		ctx.strokeStyle = PROOF_BORDER_COLOR;
		ctx.lineWidth = 2;
		ctx.stroke();

		const specPadX = 26;
		const specContentWidth = layout.specPanelRect.width - specPadX * 2;
		let cursorY = layout.specPanelRect.y + 34;

		ctx.fillStyle = PROOF_TEXT_MUTED;
		ctx.font = `800 18px ${FONT_STACK}`;
		ctx.textAlign = "left";
		ctx.textBaseline = "top";
		ctx.fillText("THÔNG SỐ DUYỆT MẪU", layout.specPanelRect.x + specPadX, cursorY);
		cursorY += 34;

		ctx.strokeStyle = "#e2e8f0";
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(layout.specPanelRect.x + specPadX, cursorY);
		ctx.lineTo(layout.specPanelRect.x + layout.specPanelRect.width - specPadX, cursorY);
		ctx.stroke();
		cursorY += 16;

		for (let i = 0; i < metadata.rows.length; i += 1) {
			const row = metadata.rows[i];
			const isSize = row.id === "size";

			ctx.fillStyle = PROOF_TEXT_MUTED;
			ctx.font = `700 16px ${FONT_STACK}`;
			ctx.fillText(row.label, layout.specPanelRect.x + specPadX, cursorY);
			cursorY += 22;

			ctx.fillStyle = PROOF_TEXT_PRIMARY;
			ctx.font = `800 22px ${FONT_STACK}`;
			const valueLines = wrapTextLines(ctx, row.value, specContentWidth);
			for (const line of valueLines) {
				ctx.fillText(line, layout.specPanelRect.x + specPadX, cursorY);
				cursorY += 27;
			}

			if (row.note) {
				ctx.fillStyle = isSize ? PROOF_ACCENT_COLOR : PROOF_TEXT_SECONDARY;
				ctx.font = `${isSize ? "700" : "500"} 16px ${FONT_STACK}`;
				const noteLines = wrapTextLines(ctx, row.note, specContentWidth);
				for (const line of noteLines) {
					ctx.fillText(line, layout.specPanelRect.x + specPadX, cursorY);
					cursorY += 21;
				}
			}

			if (i < metadata.rows.length - 1) {
				cursorY += 8;
				ctx.strokeStyle = "#eef1f5";
				ctx.lineWidth = 1.5;
				ctx.beginPath();
				ctx.moveTo(layout.specPanelRect.x + specPadX, cursorY);
				ctx.lineTo(layout.specPanelRect.x + layout.specPanelRect.width - specPadX, cursorY);
				ctx.stroke();
				cursorY += 12;
			}
		}

		// Footer note
		ctx.fillStyle = PROOF_TEXT_MUTED;
		ctx.font = `600 17px ${FONT_STACK}`;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(
			metadata.footerNote,
			layout.footerRect.x + layout.footerRect.width / 2,
			layout.footerRect.y + layout.footerRect.height / 2
		);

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
