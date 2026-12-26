import type { BackMode, KeychainConfig } from "../types";
import { getDraftExportImageIssue, type LocalBlobCheck } from "./exportReadiness";

export type ImageAlphaKind = "transparent" | "opaque";

export type DemoSampleItem = {
	readonly id: "inut-rgb" | "inut-cmyk";
	readonly label: string;
	readonly url: string;
};

export const DEMO_SAMPLES: readonly DemoSampleItem[] = [
	{ id: "inut-rgb", label: "INUT RGB", url: "/keychain/samples/INUT-RGB.png" },
	{ id: "inut-cmyk", label: "INUT CMYK", url: "/keychain/samples/INUT-CMYK.png" },
] as const;

export const DEMO_SAMPLE_URL = DEMO_SAMPLES[0].url;
export const DEMO_SAMPLE_ALPHA_KIND: ImageAlphaKind = "transparent";
export const MULTI_FILE_REJECTION_MESSAGE = "Mỗi lần chọn một ảnh cho mặt này.";
export const PASTE_FRONT_NOTICE_MESSAGE = "Đã cập nhật ảnh mặt trước.";

export function isDemoSampleUrl(url?: string | null): boolean {
	return Boolean(url && DEMO_SAMPLES.some((sample) => sample.url === url));
}

type DataTransferItemLike = {
	kind?: string;
	type?: string;
	getAsFile?: () => File | null;
};

export type FileSelectionInput = {
	files?: ArrayLike<File> | null;
	items?: ArrayLike<DataTransferItemLike> | null;
};

export type SingleFileExtraction =
	| { status: "none" }
	| { status: "single"; file: File }
	| { status: "multiple"; message: string };

/** Extract exactly one image file from picker/drop/paste input, rejecting multi-file payloads explicitly. */
export function extractSingleImageFile(
	input: FileSelectionInput | null | undefined
): SingleFileExtraction {
	if (!input) return { status: "none" };
	const files = input.files;
	if (files && files.length > 0) {
		if (files.length > 1) {
			return { status: "multiple", message: MULTI_FILE_REJECTION_MESSAGE };
		}
		const first = files[0];
		return first ? { status: "single", file: first } : { status: "none" };
	}

	const items = input.items;
	if (items && items.length > 0) {
		const collected: File[] = [];
		for (let index = 0; index < items.length; index += 1) {
			const item = items[index];
			if (!item || item.kind !== "file") continue;
			const file = item.getAsFile?.();
			if (file) collected.push(file);
		}
		if (collected.length > 1) {
			return { status: "multiple", message: MULTI_FILE_REJECTION_MESSAGE };
		}
		if (collected.length === 1) {
			return { status: "single", file: collected[0] };
		}
	}

	return { status: "none" };
}

type EditableTargetLike = {
	tagName?: string;
	isContentEditable?: boolean;
	getAttribute?: (name: string) => string | null;
	closest?: (selector: string) => unknown;
};

/** Return true when a paste target belongs to an editable form control or contentEditable region. */
export function isEditableTarget(target: unknown): boolean {
	if (!target || typeof target !== "object") return false;
	const el = target as EditableTargetLike;
	const tag = typeof el.tagName === "string" ? el.tagName.toUpperCase() : "";
	if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
	if (el.isContentEditable) return true;
	const contentEditable = el.getAttribute?.("contenteditable");
	if (contentEditable === "" || contentEditable === "true" || contentEditable === "plaintext-only") {
		return true;
	}
	if (
		typeof el.closest === "function" &&
		el.closest("input, textarea, select, [contenteditable='true'], [contenteditable='']")
	) {
		return true;
	}
	return false;
}

/** Resolve which face receives a clipboard paste, skipping editable inputs and open modal dialogs. */
export function resolvePasteTargetFace(input: {
	view: "front" | "back";
	backMode: BackMode;
	isEditable: boolean;
	modalOpen: boolean;
}): { face: "front" | "backCustom"; notice?: string } | null {
	if (input.isEditable || input.modalOpen) return null;
	if (input.view === "back" && input.backMode === "custom") {
		return { face: "backCustom" };
	}
	if (input.view === "back") {
		return { face: "front", notice: PASTE_FRONT_NOTICE_MESSAGE };
	}
	return { face: "front" };
}

/** Return non-blocking Vietnamese guidance tailored to the image's alpha transparency. */
export function getImageAlphaGuidance(alphaKind?: ImageAlphaKind): string | null {
	if (alphaKind === "transparent") {
		return "Ảnh có nền trong suốt — phù hợp chọn “Cắt theo ảnh” để cắt sát đường viền.";
	}
	if (alphaKind === "opaque") {
		return "Ảnh có nền đặc — khung cố định giữ nguyên nền; nếu nền trắng/đen đều, bạn có thể thử “Cắt theo ảnh”.";
	}
	return null;
}

export type ExportBlockerAction = "pick-front" | "open-back" | "open-shape" | "wait";

export type ExportBlocker = {
	code:
		| "loading"
		| "demo-sample"
		| "missing-front"
		| "missing-back"
		| "processing"
		| "die-cut-error"
		| "image-issue";
	message: string;
	action: ExportBlockerAction;
};

/** Compute the single concise Vietnamese blocker and remediation target before showcase PNG export. */
export function getExportBlocker(input: {
	loading?: boolean;
	isDemoSample?: boolean;
	config: KeychainConfig;
	hasLocalBlob: LocalBlobCheck;
	uploadOrProcessingBusy?: boolean;
	dieCutReady?: boolean;
	dieCutStatus?: "idle" | "processing" | "ready" | "error";
	dieCutSourceStatus?: "ready" | "processing" | "error";
	dieCutError?: string;
}): ExportBlocker | null {
	const {
		loading = false,
		isDemoSample = false,
		config,
		hasLocalBlob,
		uploadOrProcessingBusy = false,
		dieCutReady,
		dieCutStatus,
		dieCutSourceStatus,
		dieCutError,
	} = input;

	if (loading) {
		return {
			code: "loading",
			message: "Đang tải thiết kế…",
			action: "wait",
		};
	}

	if (isDemoSample) {
		return {
			code: "demo-sample",
			message: "Đang xem ảnh mẫu — chọn ảnh của bạn để xuất PNG.",
			action: "pick-front",
		};
	}

	if (!config.front.url || (config.front.useProcessed && !config.front.processedUrl)) {
		return {
			code: "missing-front",
			message: "Chọn ảnh mặt trước để xuất PNG.",
			action: "pick-front",
		};
	}

	if (
		config.backMode === "custom" &&
		(!config.backCustom?.url || (config.backCustom.useProcessed && !config.backCustom.processedUrl))
	) {
		return {
			code: "missing-back",
			message: "Tải ảnh mặt sau (hoặc đổi chế độ mặt sau) để xuất PNG.",
			action: "open-back",
		};
	}

	if (
		config.shape.type === "die-cut" &&
		(dieCutSourceStatus === "error" || dieCutStatus === "error")
	) {
		return {
			code: "die-cut-error",
			message: dieCutError || "Chưa tạo được đường cắt — chọn khung cố định hoặc ảnh khác.",
			action: "open-shape",
		};
	}

	if (
		uploadOrProcessingBusy ||
		dieCutSourceStatus === "processing" ||
		(config.shape.type === "die-cut" &&
			(dieCutStatus === "processing" || dieCutStatus === "idle" || dieCutReady === false))
	) {
		return {
			code: "processing",
			message: "Đang xử lý ảnh và đường cắt…",
			action: "wait",
		};
	}

	const frontIssue = getDraftExportImageIssue(
		{ ...config, backMode: "through-acrylic", backCustom: undefined },
		hasLocalBlob
	);
	if (frontIssue) {
		return {
			code: "image-issue",
			message: "Ảnh mặt trước chưa sẵn sàng — vui lòng chọn lại ảnh.",
			action: "pick-front",
		};
	}

	const fullIssue = getDraftExportImageIssue(config, hasLocalBlob);
	if (fullIssue) {
		return {
			code: "image-issue",
			message: "Ảnh mặt sau chưa sẵn sàng — vui lòng chọn lại ảnh.",
			action: "open-back",
		};
	}

	return null;
}

/** Return the active export dialog face label in Vietnamese. */
export function getExportFaceLabel(view: "front" | "back"): string {
	return view === "back" ? "Mặt sau" : "Mặt trước";
}

/** Return plain Vietnamese scope label for the export dialog. */
export function getExportScopeLabel(scope: "full-keychain" | "charm-only"): string {
	return scope === "full-keychain" ? "Kèm khoen (móc khóa đầy đủ)" : "Chỉ miếng mica";
}
