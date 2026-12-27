import type { DieCutErrorCode } from "../geometry/dieCut";
import type { KeychainConfig } from "../types";
import {
	getExportBlocker,
	isRetryableDieCutError,
	type ImageAlphaKind,
} from "./inputSelection";

export type KeychainPrimaryActionId =
	| "retry-load"
	| "confirm-crop"
	| "confirm-solid-bg"
	| "pick-front"
	| "open-solid-bg"
	| "open-smart-crop"
	| "open-back"
	| "retry-die-cut"
	| "use-frame"
	| "open-export-chooser";

export type KeychainSecondaryActionId =
	| "fresh-start"
	| "use-frame"
	| "keep-in-frame"
	| "pick-front";

export type KeychainActionButton = {
	id: KeychainPrimaryActionId;
	label: string;
};

export type KeychainSecondaryButton = {
	id: KeychainSecondaryActionId;
	label: string;
};

export type KeychainPrimaryActionKind =
	| "loading-design"
	| "load-failed"
	| "editor-smart-crop"
	| "editor-solid-bg"
	| "empty-or-sample"
	| "waiting"
	| "needs-solid-bg"
	| "needs-smart-crop"
	| "missing-front"
	| "missing-back"
	| "die-cut-error"
	| "ready";

export type KeychainPrimaryActionState = {
	kind: KeychainPrimaryActionKind;
	/** Progress-only states render status text/spinner with zero primary CTA button. */
	isWaiting: boolean;
	/** True only when the current revision is completely ready for showcase PNG / proof export. */
	canExport: boolean;
	statusLabel: string;
	primaryAction: KeychainActionButton | null;
	secondaryAction?: KeychainSecondaryButton | null;
};

export type DeriveKeychainPrimaryActionInput = {
	loadingDesign?: boolean;
	loadError?: string | null;
	smartCropOpen?: boolean;
	solidBgOpen?: boolean;
	isDemoSample?: boolean;
	config: KeychainConfig;
	hasLocalBlob: (url: string) => boolean;
	uploadOrProcessingBusy?: boolean;
	dieCutReady?: boolean;
	dieCutStatus?: "idle" | "processing" | "ready" | "error";
	dieCutSourceStatus?: "ready" | "processing" | "error";
	dieCutError?: string;
	dieCutErrorCode?: DieCutErrorCode;
	frontAlphaKind?: ImageAlphaKind;
	exportBusy?: boolean;
};

/**
 * Derive at most one primary CTA (or progress alone while waiting) from existing
 * loading, editor, source, geometry, and `getExportBlocker` state without adding
 * a second readiness flag.
 */
export function deriveKeychainPrimaryAction(
	input: DeriveKeychainPrimaryActionInput
): KeychainPrimaryActionState {
	const {
		loadingDesign = false,
		loadError = null,
		smartCropOpen = false,
		solidBgOpen = false,
		isDemoSample = false,
		config,
		hasLocalBlob,
		uploadOrProcessingBusy = false,
		dieCutReady,
		dieCutStatus,
		dieCutSourceStatus,
		dieCutError,
		dieCutErrorCode,
		frontAlphaKind,
		exportBusy = false,
	} = input;

	// 1. Shared link hydration takes top priority; never overwrite with a sample on failure.
	if (loadingDesign) {
		if (loadError) {
			return {
				kind: "load-failed",
				isWaiting: false,
				canExport: false,
				statusLabel: loadError,
				primaryAction: { id: "retry-load", label: "Thử lại" },
				secondaryAction: { id: "fresh-start", label: "Bắt đầu thiết kế mới" },
			};
		}
		return {
			kind: "loading-design",
			isWaiting: true,
			canExport: false,
			statusLabel: "Đang tải thiết kế…",
			primaryAction: null,
			secondaryAction: null,
		};
	}

	// 2. Active recovery editor always overrides stale/old errors.
	if (smartCropOpen) {
		return {
			kind: "editor-smart-crop",
			isWaiting: false,
			canExport: false,
			statusLabel: "Chọn vùng cắt cho mặt trước.",
			primaryAction: { id: "confirm-crop", label: "Dùng vùng này" },
			secondaryAction: { id: "use-frame", label: "Dùng khung có sẵn" },
		};
	}

	if (solidBgOpen) {
		return {
			kind: "editor-solid-bg",
			isWaiting: false,
			canExport: false,
			statusLabel: "Tách nền màu đặc cho mặt trước.",
			primaryAction: { id: "confirm-solid-bg", label: "Dùng ảnh này" },
			secondaryAction: { id: "keep-in-frame", label: "Giữ nền trong khung" },
		};
	}

	// 3. Export in progress suppresses competing actions.
	if (exportBusy) {
		return {
			kind: "waiting",
			isWaiting: true,
			canExport: false,
			statusLabel: "Đang xuất bản xem trước…",
			primaryAction: null,
			secondaryAction: null,
		};
	}

	const blocker = getExportBlocker({
		loading: false,
		isDemoSample,
		recoveryEditorActive: false,
		config,
		hasLocalBlob,
		uploadOrProcessingBusy,
		dieCutReady,
		dieCutStatus,
		dieCutSourceStatus,
		dieCutError,
	});

	if (!blocker) {
		return {
			kind: "ready",
			isWaiting: false,
			canExport: true,
			statusLabel: "Sẵn sàng tải bản xem trước · không phải file sản xuất.",
			primaryAction: { id: "open-export-chooser", label: "Tải bản xem trước" },
			secondaryAction: null,
		};
	}

	if (blocker.code === "demo-sample") {
		return {
			kind: "empty-or-sample",
			isWaiting: false,
			canExport: false,
			statusLabel: "Đang xem ảnh mẫu — chọn ảnh của bạn để thiết kế và tải bản xem trước.",
			primaryAction: { id: "pick-front", label: "Chọn ảnh" },
			secondaryAction: null,
		};
	}

	if (blocker.code === "missing-front") {
		return {
			kind: "empty-or-sample",
			isWaiting: false,
			canExport: false,
			statusLabel: "Kéo thả hoặc dán ảnh của bạn để bắt đầu.",
			primaryAction: { id: "pick-front", label: "Chọn ảnh" },
			secondaryAction: null,
		};
	}

	if (blocker.code === "missing-back") {
		return {
			kind: "missing-back",
			isWaiting: false,
			canExport: false,
			statusLabel: blocker.message,
			primaryAction: { id: "open-back", label: "Chọn ảnh mặt sau" },
			secondaryAction: null,
		};
	}

	if (blocker.code === "processing" || blocker.code === "loading") {
		const isDieCutPending =
			config.shape.type === "die-cut" &&
			(dieCutStatus === "processing" || dieCutStatus === "idle" || dieCutReady === false);
		return {
			kind: "waiting",
			isWaiting: true,
			canExport: false,
			statusLabel: isDieCutPending ? "Đang tạo viền…" : blocker.message,
			primaryAction: null,
			secondaryAction: null,
		};
	}

	if (blocker.code === "die-cut-error") {
		const isOpaqueSolidBg =
			config.shape.type === "die-cut" &&
			(dieCutSourceStatus === "error" || dieCutErrorCode === "SOURCE_REMOVAL_FAILED") &&
			frontAlphaKind !== "transparent";
		if (isOpaqueSolidBg) {
			return {
				kind: "needs-solid-bg",
				isWaiting: false,
				canExport: false,
				statusLabel:
					dieCutError ||
					"Ảnh có nền đặc — bấm “Tách nền” để xem trước hoặc giữ nền trong khung.",
				primaryAction: { id: "open-solid-bg", label: "Tách nền" },
				secondaryAction: { id: "keep-in-frame", label: "Giữ nền trong khung" },
			};
		}

		if (dieCutErrorCode === "DISCONNECTED_COMPONENTS") {
			return {
				kind: "needs-smart-crop",
				isWaiting: false,
				canExport: false,
				statusLabel: "Có chi tiết nằm xa hình chính",
				primaryAction: { id: "open-smart-crop", label: "Chọn vùng cắt" },
				secondaryAction: { id: "use-frame", label: "Dùng khung có sẵn" },
			};
		}

		if (isRetryableDieCutError(dieCutErrorCode)) {
			return {
				kind: "die-cut-error",
				isWaiting: false,
				canExport: false,
				statusLabel: blocker.message,
				primaryAction: { id: "retry-die-cut", label: "Thử lại" },
				secondaryAction: { id: "use-frame", label: "Dùng khung có sẵn" },
			};
		}

		return {
			kind: "die-cut-error",
			isWaiting: false,
			canExport: false,
			statusLabel: blocker.message,
			primaryAction: { id: "use-frame", label: "Dùng khung có sẵn" },
			secondaryAction: { id: "pick-front", label: "Chọn ảnh khác" },
		};
	}

	// image-issue (local blob lost or unreadable)
	if (blocker.action === "open-back") {
		return {
			kind: "missing-back",
			isWaiting: false,
			canExport: false,
			statusLabel: blocker.message,
			primaryAction: { id: "open-back", label: "Chọn ảnh mặt sau" },
			secondaryAction: null,
		};
	}

	return {
		kind: "missing-front",
		isWaiting: false,
		canExport: false,
		statusLabel: blocker.message,
		primaryAction: { id: "pick-front", label: "Chọn ảnh" },
		secondaryAction: null,
	};
}
