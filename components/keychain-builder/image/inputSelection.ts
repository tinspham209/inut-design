import type { BackMode, KeychainConfig } from "../types";
import type { DieCutErrorCode } from "../geometry/dieCut";
import type { CameraViewPreset } from "../preview/stageView";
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
export const PASTE_BACK_NOTICE_MESSAGE = "Đã cập nhật ảnh mặt sau.";
export const CONFIRM_REPLACE_FRONT_TITLE = "Thay ảnh mặt trước?";
export const CONFIRM_REPLACE_BACK_TITLE = "Thay ảnh mặt sau?";
export const CLIPBOARD_FALLBACK_GUIDANCE =
	"Không đọc được ảnh từ bộ nhớ tạm. Hãy dùng Ctrl/Cmd+V hoặc bấm Chọn ảnh.";

const PREFERRED_CLIPBOARD_IMAGE_TYPES = [
	"image/png",
	"image/webp",
	"image/jpeg",
	"image/jpg",
] as const;

export function isDemoSampleUrl(url?: string | null): boolean {
	return Boolean(url && DEMO_SAMPLES.some((sample) => sample.url === url));
}

export function isClipboardReadSupported(nav?: { clipboard?: { read?: unknown } }): boolean {
	const target = nav ?? (typeof navigator !== "undefined" ? navigator : undefined);
	return Boolean(target?.clipboard && typeof target.clipboard.read === "function");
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

export type ClipboardItemLike = {
	types: readonly string[];
	getType: (type: string) => Promise<Blob>;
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

/**
 * Extract one supported image from `navigator.clipboard.read()` items.
 * One ClipboardItem with multiple image encodings yields one File (preferring alpha-safe PNG/WebP);
 * multiple image items yield one rejection; text/HTML-only items return `none` without fetching URLs.
 */
export async function extractSingleClipboardImage(
	clipboardItems: readonly ClipboardItemLike[] | null | undefined
): Promise<SingleFileExtraction> {
	if (!clipboardItems || clipboardItems.length === 0) return { status: "none" };

	const matched: Array<{ item: ClipboardItemLike; type: string }> = [];
	for (const item of clipboardItems) {
		if (!item || !Array.isArray(item.types)) continue;
		const normalizedTypes = item.types.map((t) => t.toLowerCase());
		let chosen: string | undefined;
		for (const preferred of PREFERRED_CLIPBOARD_IMAGE_TYPES) {
			const idx = normalizedTypes.indexOf(preferred);
			if (idx >= 0) {
				chosen = item.types[idx];
				break;
			}
		}
		if (chosen) {
			matched.push({ item, type: chosen });
		}
	}

	if (matched.length === 0) return { status: "none" };
	if (matched.length > 1) {
		return { status: "multiple", message: MULTI_FILE_REJECTION_MESSAGE };
	}

	const { item, type } = matched[0];
	const blob = await item.getType(type);
	const ext = type.toLowerCase().includes("png")
		? "png"
		: type.toLowerCase().includes("webp")
			? "webp"
			: "jpg";
	const file =
		blob instanceof File
			? blob
			: new File([blob], `pasted-image.${ext}`, { type: blob.type || type });
	return { status: "single", file };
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
	const role = el.getAttribute?.("role");
	if (role === "textbox" || role === "searchbox" || role === "combobox") return true;
	if (
		typeof el.closest === "function" &&
		el.closest(
			"input, textarea, select, [contenteditable='true'], [contenteditable=''], [role='textbox']"
		)
	) {
		return true;
	}
	return false;
}

export type GlobalImageTargetResolution = {
	face: "front" | "backCustom";
	targetLabel: string;
	notice?: string;
	requiresConfirmation: boolean;
	confirmTitle?: string;
	confirmDescription?: string;
};

/**
 * Resolve which face receives a global paste or stage drop and whether confirmation is required.
 * A 3D camera preset never changes the active editing face; redirected non-custom back drops/pastes
 * and ambiguous 3D camera angles request explicit confirmation before replacing artwork.
 */
export function resolveGlobalImageInputTarget(input: {
	view: "front" | "back";
	backMode: BackMode;
	preview?: "2d" | "3d";
	cameraPreset3d?: CameraViewPreset | null;
	hasFrontImage?: boolean;
	hasBackCustomImage?: boolean;
	isEditable: boolean;
	modalOpen: boolean;
}): GlobalImageTargetResolution | null {
	if (input.isEditable || input.modalOpen) return null;

	const isCustomBack = input.view === "back" && input.backMode === "custom";
	const face: "front" | "backCustom" = isCustomBack ? "backCustom" : "front";
	const targetLabel = face === "backCustom" ? "Mặt sau" : "Mặt trước";
	const isRedirectedFromNonCustomBack = input.view === "back" && input.backMode !== "custom";
	const isAmbiguous3d =
		input.preview === "3d" &&
		input.cameraPreset3d !== undefined &&
		input.cameraPreset3d !== input.view;

	if (isRedirectedFromNonCustomBack) {
		const shouldConfirm = input.hasFrontImage !== false;
		return {
			face: "front",
			targetLabel: "Mặt trước",
			notice: PASTE_FRONT_NOTICE_MESSAGE,
			requiresConfirmation: shouldConfirm,
			...(shouldConfirm
				? {
						confirmTitle: CONFIRM_REPLACE_FRONT_TITLE,
						confirmDescription:
							"Bạn đang xem mặt sau (không dùng ảnh riêng). Xác nhận để thay ảnh mặt trước bằng ảnh này.",
				  }
				: {}),
		};
	}

	if (isAmbiguous3d) {
		const targetHasArt =
			face === "backCustom"
				? input.hasBackCustomImage !== false
				: input.hasFrontImage !== false;
		if (targetHasArt) {
			return {
				face,
				targetLabel,
				notice: face === "backCustom" ? PASTE_BACK_NOTICE_MESSAGE : PASTE_FRONT_NOTICE_MESSAGE,
				requiresConfirmation: true,
				confirmTitle:
					face === "backCustom" ? CONFIRM_REPLACE_BACK_TITLE : CONFIRM_REPLACE_FRONT_TITLE,
				confirmDescription:
					face === "backCustom"
						? "Góc nhìn 3D hiện tại có thể không hiển thị thẳng mặt sau. Xác nhận để thay ảnh mặt sau."
						: "Góc nhìn 3D hiện tại có thể không hiển thị thẳng mặt trước. Xác nhận để thay ảnh mặt trước.",
			};
		}
	}

	return {
		face,
		targetLabel,
		...(face === "backCustom"
			? { notice: PASTE_BACK_NOTICE_MESSAGE }
			: {}),
		requiresConfirmation: false,
	};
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
		return "Ảnh có nền đặc — khung cố định giữ nguyên nền; nếu nền đồng màu, chọn “Cắt theo ảnh” rồi bấm “Tách nền”.";
	}
	return null;
}

/**
 * Determine whether the current front face requires interactive solid-color background review
 * instead of passing directly to die-cut geometry extraction.
 * Transparent originals, demo samples, fixed frames, and explicit original/processed choices bypass review.
 */
export function shouldPromptSolidBgReview(input: {
	shapeType: KeychainConfig["shape"]["type"];
	front: KeychainConfig["front"];
	isDemoSample?: boolean;
	frontAlphaKind?: ImageAlphaKind;
}): boolean {
	if (input.shapeType !== "die-cut") return false;
	const sourceUrl = input.front.url;
	if (!sourceUrl) return false;
	if (input.isDemoSample || isDemoSampleUrl(sourceUrl)) return false;
	if (input.frontAlphaKind === "transparent") return false;
	if (input.front.useProcessed && input.front.processedUrl) return false;
	if (input.front.processedUrl && input.front.useProcessed === false) return false;
	return true;
}

/** Build a stable key representing the effective front source choice so status invalidates when processedUrl/useProcessed changes even if front.url stays constant. */
export function getFrontSourceStateKey(front: KeychainConfig["front"]): string {
	return `${front.url ?? ""}|${front.processedUrl ?? ""}|${front.useProcessed ? "1" : "0"}`;
}

/** Return true only when retrying a failed die-cut/source step can plausibly succeed. */
export function isRetryableDieCutError(code?: DieCutErrorCode): boolean {
	if (!code) return true;
	return code !== "DISCONNECTED_COMPONENTS" && code !== "EMPTY_ARTWORK";
}

export type SelectionIntentSnapshot = {
	variantId: string;
	face: "front" | "backCustom";
	backMode: BackMode;
	view: "front" | "back";
	selectionRevision: number;
	sessionGeneration: number;
};

/** Return true only when every captured targeting/session field still matches the current builder state. */
export function isSelectionIntentCurrent(
	captured: SelectionIntentSnapshot,
	current: SelectionIntentSnapshot
): boolean {
	return (
		captured.variantId === current.variantId &&
		captured.face === current.face &&
		captured.backMode === current.backMode &&
		captured.view === current.view &&
		captured.selectionRevision === current.selectionRevision &&
		captured.sessionGeneration === current.sessionGeneration
	);
}

export type RecoverySessionSnapshot = {
	variantId: string;
	face: "front" | "backCustom";
	sourceUrl?: string;
	configRevision: number;
	faceSelectionRevision: number;
	requestId: number;
	cancelled: boolean;
};

/** Return true only when a local recovery operation has not been cancelled or superseded. */
export function isRecoverySessionCurrent(
	captured: RecoverySessionSnapshot,
	current: Omit<RecoverySessionSnapshot, "cancelled">
): boolean {
	if (captured.cancelled) return false;
	return (
		captured.variantId === current.variantId &&
		captured.face === current.face &&
		captured.sourceUrl === current.sourceUrl &&
		captured.configRevision === current.configRevision &&
		captured.faceSelectionRevision === current.faceSelectionRevision &&
		captured.requestId === current.requestId
	);
}

export type ExportBlockerAction = "pick-front" | "open-back" | "open-shape" | "wait";

export type ExportBlocker = {
	code:
		| "loading"
		| "demo-sample"
		| "missing-front"
		| "missing-back"
		| "recovery-active"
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
	recoveryEditorActive?: boolean;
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
		recoveryEditorActive = false,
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

	if (recoveryEditorActive) {
		return {
			code: "recovery-active",
			message: "Hoàn tất hoặc hủy bước chỉnh ảnh trước khi xuất PNG.",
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
