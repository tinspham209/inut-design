import { ACRYLICS, FRAMES, RINGS } from "@/data/keychain/catalog";
import { getEffectiveDieCutBorderMm } from "../geometry/borderPolicy";
import type { BackMode, KeychainConfig } from "../types";

export type ProofThemeId = "light" | "neutral" | "dark";

export type ProofThemePalette = {
	id: ProofThemeId;
	label: string;
	canvasBg: string;
	surfaceBg: string;
	stageBg: string;
	stageBorder: string;
	stageDot: string;
	borderColor: string;
	dividerColor: string;
	badgeBg: string;
	textPrimary: string;
	textSecondary: string;
	textMuted: string;
	accentColor: string;
	bannerBg: string;
	bannerBorder: string;
	bannerText: string;
	shadowColor: string;
};

export const PROOF_THEMES: Record<ProofThemeId, ProofThemePalette> = {
	light: {
		id: "light",
		label: "Sáng",
		canvasBg: "#f8fafc",
		surfaceBg: "#ffffff",
		stageBg: "#f1f5f9",
		stageBorder: "#e2e8f0",
		stageDot: "rgba(100, 116, 139, 0.16)",
		borderColor: "#e2e8f0",
		dividerColor: "#eef2f6",
		badgeBg: "#f1f5f9",
		textPrimary: "#111217",
		textSecondary: "#475569",
		textMuted: "#64748b",
		accentColor: "#c2410c",
		bannerBg: "#fff7ed",
		bannerBorder: "#fdba74",
		bannerText: "#9a3412",
		shadowColor: "rgba(17, 18, 23, 0.14)",
	},
	neutral: {
		id: "neutral",
		label: "Trung tính",
		canvasBg: "#dfe4ec",
		surfaceBg: "#eef1f5",
		stageBg: "#d5dce6",
		stageBorder: "#bfc8d6",
		stageDot: "rgba(71, 85, 105, 0.2)",
		borderColor: "#c5cedb",
		dividerColor: "#d5dce6",
		badgeBg: "#dce2eb",
		textPrimary: "#111217",
		textSecondary: "#334155",
		textMuted: "#525866",
		accentColor: "#c2410c",
		bannerBg: "#fef3e6",
		bannerBorder: "#f47a28",
		bannerText: "#9a3412",
		shadowColor: "rgba(17, 18, 23, 0.18)",
	},
	dark: {
		id: "dark",
		label: "Tối",
		canvasBg: "#121318",
		surfaceBg: "#1b1d24",
		stageBg: "#232630",
		stageBorder: "#343846",
		stageDot: "rgba(148, 163, 184, 0.16)",
		borderColor: "#2e313d",
		dividerColor: "#2a2d38",
		badgeBg: "#272a36",
		textPrimary: "#f4f5f8",
		textSecondary: "#cbd5e1",
		textMuted: "#94a3b8",
		accentColor: "#ff9a52",
		bannerBg: "rgba(244, 122, 40, 0.14)",
		bannerBorder: "#f47a28",
		bannerText: "#fdba74",
		shadowColor: "rgba(0, 0, 0, 0.45)",
	},
};

export const PROOF_THEME_OPTIONS: ProofThemePalette[] = [
	PROOF_THEMES.light,
	PROOF_THEMES.neutral,
	PROOF_THEMES.dark,
];

export const PROOF_CANVAS_WIDTH = 1600;
export const PROOF_CANVAS_HEIGHT = 1080;
export const PROOF_BACKGROUND_COLOR = "#eef1f5";
export const PROOF_CARD_STAGE_COLOR = "#e2e7ef";
export const PROOF_SURFACE_COLOR = "#ffffff";
export const PROOF_BORDER_COLOR = "#cbd5e1";
export const PROOF_TEXT_PRIMARY = "#111217";
export const PROOF_TEXT_SECONDARY = "#34353d";
export const PROOF_TEXT_MUTED = "#525866";
export const PROOF_ACCENT_COLOR = "#c2410c";
export const PROOF_HEADER_TEXT = "INUT Design · Bản duyệt mẫu";
export const PROOF_DISCLAIMER_TEXT =
	"Màu sắc thực tế có thể chênh lệch nhẹ so với màn hình";
export const PROOF_SIZE_HONESTY_NOTE = "Kích thước tham khảo";
export const PROOF_LOCAL_ONLY_NOTICE =
	"Ảnh mô phỏng dùng để trao đổi và chốt mẫu với khách hàng.";

export const PROOF_BACK_MODE_LABELS: Record<BackMode, { label: string; detail: string }> = {
	"through-acrylic": {
		label: "Nhìn xuyên mica",
		detail: "In 1 mặt",
	},
	"mirror-front": {
		label: "In đối xứng",
		detail: "In 2 mặt",
	},
	custom: {
		label: "Ảnh mặt sau riêng",
		detail: "In 2 mặt",
	},
	white: {
		label: "Phủ trắng",
		detail: "In 1 mặt · lót trắng",
	},
	material: {
		label: "Màu mica đặc",
		detail: "In 1 mặt",
	},
};

export type ProofRect = {
	x: number;
	y: number;
	width: number;
	height: number;
};

export type ProofLayout = {
	width: number;
	height: number;
	headerRect: ProofRect;
	disclaimerRect: ProofRect;
	frontCardRect: ProofRect;
	backCardRect: ProofRect;
	frontStageRect: ProofRect;
	backStageRect: ProofRect;
	specPanelRect: ProofRect;
	footerRect: ProofRect;
};

export type ProofSpecRow = {
	id:
		| "variant"
		| "shape"
		| "size"
		| "material"
		| "ring"
		| "backMode"
		| "reference"
		| "timestamp";
	label: string;
	value: string;
	note?: string;
};

export type ProofMetadata = {
	header: string;
	disclaimer: string;
	activeVariantLabel?: string;
	effectiveBackMode: BackMode;
	backModeLabel: string;
	backModeDetail: string;
	frontTitle: string;
	backTitle: string;
	localReference: string;
	timestampLabel: string;
	filename: string;
	rows: ProofSpecRow[];
	footerNote: string;
};

function fnv1aHex(input: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < input.length; i += 1) {
		hash ^= input.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

function pad2(value: number): string {
	return String(value).padStart(2, "0");
}

/** Format a local timestamp without timezone ambiguity or user PII. */
export function formatProofTimestamp(date: Date = new Date()): string {
	return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** Build a short deterministic local reference code from non-sensitive configuration fields only. */
export function buildLocalProofReference(
	config: KeychainConfig,
	activeVariantLabel?: string
): string {
	const shapeKey =
		config.shape.type === "frame"
			? `frame:${config.shape.frameId}`
			: `die-cut:${config.shape.paddingMm}:${config.shape.smoothness}`;
	const effectiveBackMode = getEffectiveProofBackMode(config);
	const seed = [
		shapeKey,
		`size:${config.sizeCm}`,
		`acrylic:${config.acrylicId}`,
		`thick:${config.material.thicknessMm}`,
		`ring:${config.ringId}`,
		`back:${effectiveBackMode}`,
		`sides:${config.printSides}`,
		`border:${config.cutBorderPx ?? 20}`,
		activeVariantLabel ? `var:${activeVariantLabel}` : "var:single",
	].join("|");
	return `LOCAL-${fnv1aHex(seed)}`;
}

/** Resolve effective back mode (opaque acrylic always renders its material backing). */
export function getEffectiveProofBackMode(config: Pick<KeychainConfig, "acrylicId" | "backMode">): BackMode {
	return config.acrylicId === "clear" ? config.backMode : "material";
}

/** Return a non-mutated config copy aligned with the effective proof back mode. */
export function normalizeConfigForProof(config: KeychainConfig): KeychainConfig {
	const effectiveBackMode = getEffectiveProofBackMode(config);
	if (effectiveBackMode === config.backMode) return config;
	return {
		...config,
		backMode: effectiveBackMode,
		printSides: 1,
	};
}

/** Resolve a safe Vietnamese filename for downloading the local customer proof PNG. */
export function buildProofFilename(
	localReference: string,
	activeVariantLabel?: string
): string {
	const variantSuffix =
		activeVariantLabel === "Phương án A"
			? "-phuong-an-a"
			: activeVariantLabel === "Phương án B"
				? "-phuong-an-b"
				: "";
	const safeRef = localReference.toLowerCase().replace(/[^a-z0-9-]+/g, "");
	return `inut-ban-duyet-2-mat${variantSuffix}-${safeRef}.png`;
}

/** Build truthful, non-PII, B02-honest Vietnamese proof specifications strictly from config and catalog. */
export function buildProofMetadata(
	config: KeychainConfig,
	options?: { activeVariantLabel?: string; createdAt?: Date }
): ProofMetadata {
	const activeVariantLabel = options?.activeVariantLabel;
	const createdAt = options?.createdAt ?? new Date();
	const effectiveBackMode = getEffectiveProofBackMode(config);
	const backModeInfo = PROOF_BACK_MODE_LABELS[effectiveBackMode];
	const acrylic = ACRYLICS.find((item) => item.id === config.acrylicId);
	const ring = RINGS.find((item) => item.id === config.ringId);
	const shape = config.shape;
	const shapeLabel =
		shape.type === "frame"
			? (() => {
					const frameId = shape.frameId;
					return `Khung ${FRAMES.find((item) => item.id === frameId)?.label || frameId}`;
				})()
			: "Cắt theo ảnh";
	const shapeNote =
		shape.type === "frame"
			? undefined
			: `Viền ${getEffectiveDieCutBorderMm(config).toFixed(1)} mm`;
	const acrylicLabel = acrylic?.label || config.acrylicId;
	const ringLabel = ring?.label || config.ringId;
	const localReference = buildLocalProofReference(config, activeVariantLabel);
	const timestampLabel = formatProofTimestamp(createdAt);

	const rows: ProofSpecRow[] = [];
	if (activeVariantLabel) {
		rows.push({
			id: "variant",
			label: "Phương án",
			value: activeVariantLabel,
		});
	}
	rows.push(
		{
			id: "shape",
			label: "Kiểu cắt",
			value: shapeLabel,
			...(shapeNote ? { note: shapeNote } : {}),
		},
		{
			id: "size",
			label: "Kích thước",
			value: `${config.sizeCm} cm`,
			note: PROOF_SIZE_HONESTY_NOTE,
		},
		{
			id: "material",
			label: "Chất liệu",
			value: `Mica ${acrylicLabel} · ${config.material.thicknessMm} mm`,
		},
		{
			id: "ring",
			label: "Khoen móc",
			value: ringLabel,
		},
		{
			id: "backMode",
			label: "Mặt sau",
			value: backModeInfo.label,
			note: backModeInfo.detail,
		},
		{
			id: "timestamp",
			label: "Ngày tạo",
			value: timestampLabel,
		}
	);

	return {
		header: PROOF_HEADER_TEXT,
		disclaimer: PROOF_DISCLAIMER_TEXT,
		activeVariantLabel,
		effectiveBackMode,
		backModeLabel: backModeInfo.label,
		backModeDetail: backModeInfo.detail,
		frontTitle: "Mặt trước",
		backTitle: "Mặt sau",
		localReference,
		timestampLabel,
		filename: buildProofFilename(localReference, activeVariantLabel),
		rows,
		footerNote: "",
	};
}

/**
 * Compute deterministic non-overlapping layout boxes for the 1600×1080 proof sheet.
 * Front and back preview stages share identical pixel dimensions so `renderKeychain2d`
 * guarantees identical `pxPerUnit` scale across both faces.
 */
export function computeProofLayout(
	width = PROOF_CANVAS_WIDTH,
	height = PROOF_CANVAS_HEIGHT
): ProofLayout {
	const padX = 36;
	const headerHeight = 72;
	const headerRect: ProofRect = {
		x: padX,
		y: 22,
		width: width - padX * 2,
		height: headerHeight,
	};
	const disclaimerRect: ProofRect = {
		x: padX,
		y: headerRect.y,
		width: headerRect.width,
		height: 0,
	};
	const bodyTop = headerRect.y + headerRect.height + 16;
	const bodyBottomPad = 24;
	const bodyHeight = height - bodyTop - bodyBottomPad;

	const specWidth = 390;
	const cardsGap = 20;
	const specGap = 22;
	const cardsAreaWidth = width - padX * 2 - specWidth - specGap;
	const cardWidth = Math.floor((cardsAreaWidth - cardsGap) / 2);

	const frontCardRect: ProofRect = {
		x: padX,
		y: bodyTop,
		width: cardWidth,
		height: bodyHeight,
	};
	const backCardRect: ProofRect = {
		x: frontCardRect.x + cardWidth + cardsGap,
		y: bodyTop,
		width: cardWidth,
		height: bodyHeight,
	};

	const cardPadX = 16;
	const cardHeaderH = 56;
	const cardBottomPad = 18;
	const stageWidth = cardWidth - cardPadX * 2;
	const stageHeight = bodyHeight - cardHeaderH - cardBottomPad;

	const frontStageRect: ProofRect = {
		x: frontCardRect.x + cardPadX,
		y: frontCardRect.y + cardHeaderH,
		width: stageWidth,
		height: stageHeight,
	};
	const backStageRect: ProofRect = {
		x: backCardRect.x + cardPadX,
		y: backCardRect.y + cardHeaderH,
		width: stageWidth,
		height: stageHeight,
	};

	const specPanelRect: ProofRect = {
		x: backCardRect.x + cardWidth + specGap,
		y: bodyTop,
		width: specWidth,
		height: bodyHeight,
	};
	const footerRect: ProofRect = {
		x: padX,
		y: height - 8,
		width: width - padX * 2,
		height: 0,
	};

	return {
		width,
		height,
		headerRect,
		disclaimerRect,
		frontCardRect,
		backCardRect,
		frontStageRect,
		backStageRect,
		specPanelRect,
		footerRect,
	};
}

/** Check whether two axis-aligned rectangles overlap strictly (ignoring touching edges). */
export function rectsOverlap(a: ProofRect, b: ProofRect): boolean {
	return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}
