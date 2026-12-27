import assert from "node:assert/strict";
import test from "node:test";
import { initialKeychainConfig } from "../../components/keychain-builder/hooks/useKeychainState.ts";
import { DEMO_SAMPLE_URL } from "../../components/keychain-builder/image/inputSelection.ts";
import { deriveKeychainPrimaryAction } from "../../components/keychain-builder/image/builderActions.ts";

const hasBlob = (url) => url === "blob:front" || url === "blob:back";

const readyFrontConfig = {
	...initialKeychainConfig,
	shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
	front: { ...initialKeychainConfig.front, url: "blob:front" },
};

const readyFrameConfig = {
	...initialKeychainConfig,
	shape: { type: "frame", frameId: "heart" },
	front: { ...initialKeychainConfig.front, url: "blob:front" },
};

test("1.2 sample and empty states expose only Chọn ảnh and never allow export", () => {
	const sampleState = deriveKeychainPrimaryAction({
		isDemoSample: true,
		config: {
			...initialKeychainConfig,
			front: { ...initialKeychainConfig.front, url: DEMO_SAMPLE_URL },
		},
		hasLocalBlob: hasBlob,
		dieCutReady: true,
		dieCutStatus: "ready",
	});
	assert.equal(sampleState.kind, "empty-or-sample");
	assert.equal(sampleState.canExport, false);
	assert.equal(sampleState.isWaiting, false);
	assert.deepEqual(sampleState.primaryAction, { id: "pick-front", label: "Chọn ảnh" });

	const emptyState = deriveKeychainPrimaryAction({
		isDemoSample: false,
		config: initialKeychainConfig,
		hasLocalBlob: hasBlob,
	});
	assert.equal(emptyState.kind, "empty-or-sample");
	assert.equal(emptyState.canExport, false);
	assert.deepEqual(emptyState.primaryAction, { id: "pick-front", label: "Chọn ảnh" });
});

test("1.2 hydration loading shows progress alone and failure offers retry + fresh start without sample overwrite", () => {
	const loadingState = deriveKeychainPrimaryAction({
		loadingDesign: true,
		loadError: null,
		config: initialKeychainConfig,
		hasLocalBlob: hasBlob,
	});
	assert.equal(loadingState.kind, "loading-design");
	assert.equal(loadingState.isWaiting, true);
	assert.equal(loadingState.primaryAction, null);
	assert.equal(loadingState.canExport, false);

	const failedState = deriveKeychainPrimaryAction({
		loadingDesign: true,
		loadError: "Không tải được thiết kế đã lưu.",
		config: initialKeychainConfig,
		hasLocalBlob: hasBlob,
	});
	assert.equal(failedState.kind, "load-failed");
	assert.equal(failedState.isWaiting, false);
	assert.equal(failedState.canExport, false);
	assert.deepEqual(failedState.primaryAction, { id: "retry-load", label: "Thử lại" });
	assert.deepEqual(failedState.secondaryAction, { id: "fresh-start", label: "Bắt đầu thiết kế mới" });
});

test("1.2 missing custom back routes directly to Chọn ảnh mặt sau", () => {
	const state = deriveKeychainPrimaryAction({
		config: { ...readyFrameConfig, backMode: "custom", backCustom: undefined },
		hasLocalBlob: hasBlob,
	});
	assert.equal(state.kind, "missing-back");
	assert.equal(state.canExport, false);
	assert.deepEqual(state.primaryAction, { id: "open-back", label: "Chọn ảnh mặt sau" });
});

test("1.2 opaque image triggers Tách nền only in die-cut, never in fixed frames", () => {
	const opaqueDieCut = deriveKeychainPrimaryAction({
		config: readyFrontConfig,
		hasLocalBlob: hasBlob,
		dieCutReady: false,
		dieCutStatus: "error",
		dieCutSourceStatus: "error",
		dieCutErrorCode: "SOURCE_REMOVAL_FAILED",
		frontAlphaKind: "opaque",
	});
	assert.equal(opaqueDieCut.kind, "needs-solid-bg");
	assert.equal(opaqueDieCut.canExport, false);
	assert.deepEqual(opaqueDieCut.primaryAction, { id: "open-solid-bg", label: "Tách nền" });
	assert.deepEqual(opaqueDieCut.secondaryAction, { id: "keep-in-frame", label: "Giữ nền trong khung" });

	const opaqueFrame = deriveKeychainPrimaryAction({
		config: readyFrameConfig,
		hasLocalBlob: hasBlob,
		frontAlphaKind: "opaque",
		dieCutReady: true,
		dieCutStatus: "ready",
	});
	assert.equal(opaqueFrame.kind, "ready");
	assert.equal(opaqueFrame.canExport, true);
	assert.deepEqual(opaqueFrame.primaryAction, {
		id: "open-export-chooser",
		label: "Tải bản xem trước",
	});
});

test("1.2 active recovery editors take priority over old die-cut errors", () => {
	const cropActive = deriveKeychainPrimaryAction({
		smartCropOpen: true,
		config: readyFrontConfig,
		hasLocalBlob: hasBlob,
		dieCutReady: false,
		dieCutStatus: "error",
		dieCutErrorCode: "DISCONNECTED_COMPONENTS",
	});
	assert.equal(cropActive.kind, "editor-smart-crop");
	assert.equal(cropActive.canExport, false);
	assert.deepEqual(cropActive.primaryAction, { id: "confirm-crop", label: "Dùng vùng này" });
	assert.deepEqual(cropActive.secondaryAction, { id: "use-frame", label: "Dùng khung có sẵn" });

	const solidBgActive = deriveKeychainPrimaryAction({
		solidBgOpen: true,
		config: readyFrontConfig,
		hasLocalBlob: hasBlob,
		dieCutReady: false,
		dieCutStatus: "error",
		dieCutSourceStatus: "error",
		dieCutErrorCode: "SOURCE_REMOVAL_FAILED",
		frontAlphaKind: "opaque",
	});
	assert.equal(solidBgActive.kind, "editor-solid-bg");
	assert.equal(solidBgActive.canExport, false);
	assert.deepEqual(solidBgActive.primaryAction, { id: "confirm-solid-bg", label: "Dùng ảnh này" });
	assert.deepEqual(solidBgActive.secondaryAction, { id: "keep-in-frame", label: "Giữ nền trong khung" });
});

test("1.2 waiting/processing suppresses stale download and exposes progress alone", () => {
	const pendingGeometry = deriveKeychainPrimaryAction({
		config: readyFrontConfig,
		hasLocalBlob: hasBlob,
		dieCutReady: false,
		dieCutStatus: "processing",
	});
	assert.equal(pendingGeometry.kind, "waiting");
	assert.equal(pendingGeometry.isWaiting, true);
	assert.equal(pendingGeometry.primaryAction, null);
	assert.equal(pendingGeometry.canExport, false);

	const staleRevision = deriveKeychainPrimaryAction({
		config: readyFrontConfig,
		hasLocalBlob: hasBlob,
		dieCutReady: false,
		dieCutStatus: "ready",
	});
	assert.equal(staleRevision.kind, "waiting");
	assert.equal(staleRevision.isWaiting, true);
	assert.equal(staleRevision.primaryAction, null);
	assert.equal(staleRevision.canExport, false);

	const exportBusy = deriveKeychainPrimaryAction({
		config: readyFrameConfig,
		hasLocalBlob: hasBlob,
		exportBusy: true,
	});
	assert.equal(exportBusy.kind, "waiting");
	assert.equal(exportBusy.isWaiting, true);
	assert.equal(exportBusy.primaryAction, null);
	assert.equal(exportBusy.canExport, false);
});

test("1.2 disconnected components, retryable failure, invalid result, and ready states map accurately", () => {
	const disconnected = deriveKeychainPrimaryAction({
		config: readyFrontConfig,
		hasLocalBlob: hasBlob,
		dieCutReady: false,
		dieCutStatus: "error",
		dieCutErrorCode: "DISCONNECTED_COMPONENTS",
	});
	assert.equal(disconnected.kind, "needs-smart-crop");
	assert.equal(disconnected.canExport, false);
	assert.deepEqual(disconnected.primaryAction, { id: "open-smart-crop", label: "Chọn vùng cắt" });

	const retryable = deriveKeychainPrimaryAction({
		config: readyFrontConfig,
		hasLocalBlob: hasBlob,
		dieCutReady: false,
		dieCutStatus: "error",
		dieCutErrorCode: "IMAGE_DECODE_FAILED",
		dieCutError: "Không thể giải mã ảnh.",
	});
	assert.equal(retryable.kind, "die-cut-error");
	assert.equal(retryable.canExport, false);
	assert.deepEqual(retryable.primaryAction, { id: "retry-die-cut", label: "Thử lại" });
	assert.deepEqual(retryable.secondaryAction, { id: "use-frame", label: "Dùng khung có sẵn" });

	const nonRetryable = deriveKeychainPrimaryAction({
		config: readyFrontConfig,
		hasLocalBlob: hasBlob,
		dieCutReady: false,
		dieCutStatus: "error",
		dieCutErrorCode: "EMPTY_ARTWORK",
		dieCutError: "Ảnh trống hoàn toàn.",
	});
	assert.equal(nonRetryable.kind, "die-cut-error");
	assert.equal(nonRetryable.canExport, false);
	assert.deepEqual(nonRetryable.primaryAction, { id: "use-frame", label: "Dùng khung có sẵn" });

	const ready = deriveKeychainPrimaryAction({
		config: readyFrontConfig,
		hasLocalBlob: hasBlob,
		dieCutReady: true,
		dieCutStatus: "ready",
		dieCutSourceStatus: "ready",
	});
	assert.equal(ready.kind, "ready");
	assert.equal(ready.canExport, true);
	assert.equal(ready.isWaiting, false);
	assert.deepEqual(ready.primaryAction, {
		id: "open-export-chooser",
		label: "Tải bản xem trước",
	});
});

test("1.3 & 2.2 & 3.1 route layout isolation, contrast >= 4.5:1, full 3-10 cm catalog, and zero new pilot analytics", async () => {
	const { readFile } = await import("node:fs/promises");
	const path = await import("node:path");
	const { fileURLToPath } = await import("node:url");
	const { getContrastRatio } = await import("../../components/keychain-builder/inspection/overlay2d.ts");
	const { SIZES_CM, ACRYLICS } = await import("../../data/keychain/catalog.ts");
	const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

	// Contrast: #101116 dark text on #f47a28 INUT orange >= 4.5:1 (≈ 6.88:1)
	const orangeContrast = getContrastRatio("#101116", "#f47a28");
	assert.ok(orangeContrast >= 4.5, `expected dark text on INUT orange >= 4.5:1, got ${orangeContrast.toFixed(2)}`);

	// Complete 3–10 cm catalog and untruncated Xanh dương
	assert.deepEqual([...SIZES_CM], [3, 4, 5, 6, 7, 8, 9, 10]);
	assert.ok(ACRYLICS.some((a) => a.label === "Xanh dương"));

	// Route layout isolation: BuilderLayout retains site Header; KeychainBuilderLayout omits 72px header
	const layoutSrc = await readFile(path.join(root, "components/layout/builder.tsx"), "utf8");
	const pageSrc = await readFile(path.join(root, "pages/builder/keychain/index.tsx"), "utf8");
	assert.match(layoutSrc, /export function BuilderLayout[\s\S]*?<Header \/>/);
	assert.match(layoutSrc, /export function KeychainBuilderLayout/);
	assert.match(pageSrc, /KeychainBuilderPage\.Layout = KeychainBuilderLayout;/);

	// Zero new pilot analytics events added in builder or chooser
	const builderSrc = await readFile(path.join(root, "components/keychain-builder/KeychainBuilder.tsx"), "utf8");
	const chooserSrc = await readFile(path.join(root, "components/keychain-builder/ExportChoiceSheet.tsx"), "utf8");
	assert.doesNotMatch(builderSrc, /trackKeychainAction\([^)]*pilot/i);
	assert.doesNotMatch(chooserSrc, /trackKeychainAction/);

	// M1 regression: single recovery CTA ownership (stage delegates to builder primary action bar, ImageUpload hides duplicate Tách nền while needs-solid-bg)
	const preview2dSrc = await readFile(path.join(root, "components/keychain-builder/preview/Preview2D.tsx"), "utf8");
	const preview3dSrc = await readFile(path.join(root, "components/keychain-builder/preview/Preview3D.tsx"), "utf8");
	assert.match(builderSrc, /delegateRecoveryActions=\{true\}/);
	assert.match(builderSrc, /primaryActionState\.kind !== "needs-solid-bg"/);
	assert.match(preview2dSrc, /delegateRecoveryActions\?: boolean/);
	assert.match(preview2dSrc, /geometryErrorCode === "SOURCE_REMOVAL_FAILED"\s*\?\s*"Giữ nền trong khung"\s*:\s*"Dùng khung có sẵn"/);
	assert.match(preview3dSrc, /delegateRecoveryActions\?: boolean/);
	assert.match(preview3dSrc, /geometryErrorCode === "SOURCE_REMOVAL_FAILED"\s*\?\s*"Giữ nền trong khung"\s*:\s*"Dùng khung có sẵn"/);

	// M2 regression: mobile + desktop visible focus restoration across ExportChoiceSheet, ExportDialog, CustomerProofDialog
	const exportDialogSrc = await readFile(path.join(root, "components/keychain-builder/ExportDialog.tsx"), "utf8");
	const proofDialogSrc = await readFile(path.join(root, "components/keychain-builder/CustomerProofDialog.tsx"), "utf8");
	assert.match(builderSrc, /mobilePrimaryCtaRef/);
	assert.match(builderSrc, /desktopPrimaryCtaRef/);
	assert.match(builderSrc, /focusVisiblePrimaryOrFallback/);
	assert.match(chooserSrc, /disableRestoreFocus=\{Boolean\(onExited\)\}/);
	assert.match(exportDialogSrc, /disableRestoreFocus=\{Boolean\(onExited\)\}/);
	assert.match(proofDialogSrc, /disableRestoreFocus=\{Boolean\(onExited\)\}/);
});
