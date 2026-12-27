import assert from "node:assert/strict";
import test from "node:test";
import {
	DEMO_SAMPLE_URL,
	MULTI_FILE_REJECTION_MESSAGE,
	PASTE_FRONT_NOTICE_MESSAGE,
	extractSingleImageFile,
	getExportBlocker,
	getExportFaceLabel,
	getExportScopeLabel,
	getImageAlphaGuidance,
	isEditableTarget,
	resolvePasteTargetFace,
} from "../../components/keychain-builder/image/inputSelection.ts";
import {
	classifyDecodedImageAlpha,
	createLocalMediaStore,
	validateAndRegisterLocalImage,
} from "../../components/keychain-builder/image/deferredUpload.ts";
import { initialKeychainConfig } from "../../components/keychain-builder/hooks/useKeychainState.ts";

test("extractSingleImageFile handles single, empty, and multi-file picker/drop/paste inputs", () => {
	const fileA = new File(["a"], "a.png", { type: "image/png" });
	const fileB = new File(["b"], "b.png", { type: "image/png" });

	assert.deepEqual(extractSingleImageFile(null), { status: "none" });
	assert.deepEqual(extractSingleImageFile({ files: [] }), { status: "none" });
	assert.deepEqual(extractSingleImageFile({ files: [fileA] }), { status: "single", file: fileA });
	assert.deepEqual(extractSingleImageFile({ files: [fileA, fileB] }), {
		status: "multiple",
		message: MULTI_FILE_REJECTION_MESSAGE,
	});
	assert.deepEqual(
		extractSingleImageFile({ items: [{ kind: "string", getAsFile: () => null }] }),
		{ status: "none" }
	);
	assert.deepEqual(
		extractSingleImageFile({ items: [{ kind: "file", getAsFile: () => fileA }] }),
		{ status: "single", file: fileA }
	);
	assert.deepEqual(
		extractSingleImageFile({
			items: [
				{ kind: "file", getAsFile: () => fileA },
				{ kind: "file", getAsFile: () => fileB },
			],
		}),
		{ status: "multiple", message: MULTI_FILE_REJECTION_MESSAGE }
	);
});

test("isEditableTarget detects form inputs and contentEditable regions safely", () => {
	assert.equal(isEditableTarget(null), false);
	assert.equal(isEditableTarget({ tagName: "DIV" }), false);
	assert.equal(isEditableTarget({ tagName: "input" }), true);
	assert.equal(isEditableTarget({ tagName: "TEXTAREA" }), true);
	assert.equal(isEditableTarget({ tagName: "SELECT" }), true);
	assert.equal(isEditableTarget({ tagName: "DIV", isContentEditable: true }), true);
	assert.equal(
		isEditableTarget({
			tagName: "SPAN",
			getAttribute: (name) => (name === "contenteditable" ? "true" : null),
		}),
		true
	);
	assert.equal(
		isEditableTarget({
			tagName: "SPAN",
			closest: (selector) => (selector.includes("contenteditable") ? {} : null),
		}),
		true
	);
});

test("resolvePasteTargetFace skips editable/modal contexts and clarifies back-view front updates", () => {
	assert.equal(
		resolvePasteTargetFace({ view: "front", backMode: "through-acrylic", isEditable: true, modalOpen: false }),
		null
	);
	assert.equal(
		resolvePasteTargetFace({ view: "back", backMode: "custom", isEditable: false, modalOpen: true }),
		null
	);
	assert.deepEqual(
		resolvePasteTargetFace({ view: "back", backMode: "custom", isEditable: false, modalOpen: false }),
		{ face: "backCustom" }
	);
	assert.deepEqual(
		resolvePasteTargetFace({ view: "back", backMode: "through-acrylic", isEditable: false, modalOpen: false }),
		{ face: "front", notice: PASTE_FRONT_NOTICE_MESSAGE }
	);
	assert.deepEqual(
		resolvePasteTargetFace({ view: "front", backMode: "custom", isEditable: false, modalOpen: false }),
		{ face: "front" }
	);
});

test("classifyDecodedImageAlpha detects JPEG opaque, PNG transparent, and PNG opaque on one decode pass", async () => {
	const store = createLocalMediaStore();
	const opaqueCanvas = () => ({
		width: 0,
		height: 0,
		getContext: () => ({
			clearRect() {},
			drawImage() {},
			getImageData: () => ({ data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]) }),
		}),
	});
	const transparentCanvas = () => ({
		width: 0,
		height: 0,
		getContext: () => ({
			clearRect() {},
			drawImage() {},
			getImageData: () => ({ data: new Uint8ClampedArray([255, 0, 0, 0, 0, 255, 0, 255]) }),
		}),
	});

	assert.equal(classifyDecodedImageAlpha("image/jpeg", { width: 100, height: 100 }, 100, 100), "opaque");
	assert.equal(classifyDecodedImageAlpha("image/png", { width: 100, height: 100 }, 100, 100, opaqueCanvas), "opaque");
	assert.equal(classifyDecodedImageAlpha("image/png", { width: 100, height: 100 }, 100, 100, transparentCanvas), "transparent");
	assert.equal(
		classifyDecodedImageAlpha("image/png", { width: 100, height: 100 }, 100, 100, () => ({
			width: 0,
			height: 0,
			getContext: () => ({
				drawImage() {},
				getImageData() {
					throw new Error("SecurityError");
				},
			}),
		})),
		undefined
	);

	const sharp = (await import("sharp")).default;
	const validPngBytes = await sharp({
		create: { width: 16, height: 16, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 0.5 } },
	}).png().toBuffer();
	const png = new File([validPngBytes], "cat.png", { type: "image/png" });
	const registered = await validateAndRegisterLocalImage(
		png,
		store,
		async () => ({ width: 512, height: 512, naturalWidth: 512, naturalHeight: 512 }),
		transparentCanvas
	);
	assert.equal(registered.alphaKind, "transparent");
	store.clear();
});

test("getImageAlphaGuidance and export label helpers return plain Vietnamese copy", () => {
	assert.match(getImageAlphaGuidance("transparent") || "", /Cắt theo ảnh/);
	assert.match(getImageAlphaGuidance("opaque") || "", /nền đặc/);
	assert.equal(getImageAlphaGuidance(undefined), null);
	assert.equal(getExportFaceLabel("front"), "Mặt trước");
	assert.equal(getExportFaceLabel("back"), "Mặt sau");
	assert.equal(getExportScopeLabel("full-keychain"), "Kèm khoen (móc khóa đầy đủ)");
	assert.equal(getExportScopeLabel("charm-only"), "Chỉ miếng mica");
});

test("getExportBlocker maps every blocked state to an actionable Vietnamese message and target", () => {
	const hasBlob = (url) => url === "blob:front" || url === "blob:back";
	const frontReady = {
		...initialKeychainConfig,
		front: { ...initialKeychainConfig.front, url: "blob:front" },
	};

	assert.equal(
		getExportBlocker({ loading: true, config: initialKeychainConfig, hasLocalBlob: hasBlob })?.action,
		"wait"
	);
	assert.deepEqual(
		getExportBlocker({
			isDemoSample: true,
			config: { ...initialKeychainConfig, front: { ...initialKeychainConfig.front, url: DEMO_SAMPLE_URL } },
			hasLocalBlob: hasBlob,
		}),
		{
			code: "demo-sample",
			message: "Đang xem ảnh mẫu — chọn ảnh của bạn để xuất PNG.",
			action: "pick-front",
		}
	);
	assert.equal(
		getExportBlocker({ config: initialKeychainConfig, hasLocalBlob: hasBlob })?.action,
		"pick-front"
	);
	assert.equal(
		getExportBlocker({
			config: { ...frontReady, backMode: "custom" },
			hasLocalBlob: hasBlob,
		})?.action,
		"open-back"
	);
	assert.equal(
		getExportBlocker({
			config: frontReady,
			hasLocalBlob: hasBlob,
			uploadOrProcessingBusy: true,
		})?.action,
		"wait"
	);
	assert.equal(
		getExportBlocker({
			config: { ...frontReady, shape: { type: "die-cut", paddingMm: 5, smoothness: 4 } },
			hasLocalBlob: hasBlob,
			dieCutReady: false,
			dieCutStatus: "idle",
		})?.code,
		"processing"
	);
	assert.equal(
		getExportBlocker({
			config: { ...frontReady, shape: { type: "die-cut", paddingMm: 5, smoothness: 4 } },
			hasLocalBlob: hasBlob,
			dieCutReady: false,
			dieCutStatus: "ready",
		})?.code,
		"processing"
	);
	assert.equal(
		getExportBlocker({
			config: { ...frontReady, shape: { type: "die-cut", paddingMm: 5, smoothness: 4 } },
			hasLocalBlob: hasBlob,
			dieCutStatus: "error",
			dieCutError: "Ảnh có nhiều mảnh rời.",
		})?.action,
		"open-shape"
	);
	assert.equal(
		getExportBlocker({
			config: {
				...frontReady,
				backMode: "custom",
				backCustom: { url: "blob:unknown-back", transform: initialKeychainConfig.front.transform },
			},
			hasLocalBlob: hasBlob,
		})?.action,
		"open-back"
	);
	assert.equal(
		getExportBlocker({
			config: {
				...frontReady,
				backMode: "custom",
				backCustom: { url: "blob:back", transform: initialKeychainConfig.front.transform },
			},
			hasLocalBlob: hasBlob,
			dieCutStatus: "ready",
		}),
		null
	);
});
