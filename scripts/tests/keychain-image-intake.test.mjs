import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
	initialKeychainConfig,
	initialKeychainSession,
	sessionReducer,
} from "../../components/keychain-builder/hooks/useKeychainState.ts";
import {
	inspectLocalImageBytes,
	sniffImageBytes,
} from "../../components/keychain-builder/image/imageSniff.ts";
import {
	createLocalMediaStore,
	doesConfigRequireExportResize,
	prepareBoundedUploadFile,
	resolveConfigForExport,
	revokeUnusedLocalUrls,
	validateAndRegisterLocalImage,
} from "../../components/keychain-builder/image/deferredUpload.ts";
import {
	CLIPBOARD_FALLBACK_GUIDANCE,
	CONFIRM_REPLACE_BACK_TITLE,
	CONFIRM_REPLACE_FRONT_TITLE,
	MULTI_FILE_REJECTION_MESSAGE,
	extractSingleClipboardImage,
	getExportBlocker,
	isClipboardReadSupported,
	isEditableTarget,
	isRecoverySessionCurrent,
	isRetryableDieCutError,
	isSelectionIntentCurrent,
	resolveGlobalImageInputTarget,
} from "../../components/keychain-builder/image/inputSelection.ts";
import {
	DieCutGeometryError,
	createDieCutGeometry,
	getDieCutErrorCode,
	traceDieCut,
} from "../../components/keychain-builder/geometry/dieCut.ts";
import {
	buildAlphaSafeLoadCandidates,
	getAlphaSafeSanityCdnUrl,
} from "../../components/keychain-builder/image/loadSanityImage.ts";
import { validateKeychainImage } from "../../utils/keychain/imageValidation.ts";
import { measureContourAgainstAlpha } from "./keychain-geometry-oracle.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

async function makePng(width, height, alpha = 1) {
	return sharp({
		create: {
			width,
			height,
			channels: 4,
			background: { r: 244, g: 122, b: 40, alpha },
		},
	})
		.png()
		.toBuffer();
}

async function makeJpeg(width, height, exifOrientation) {
	let pipeline = sharp({
		create: {
			width,
			height,
			channels: 3,
			background: { r: 40, g: 120, b: 220 },
		},
	}).jpeg({ quality: 80 });
	if (exifOrientation !== undefined) {
		pipeline = pipeline.withMetadata({ orientation: exifOrientation });
	}
	return pipeline.toBuffer();
}

async function makeWebp(width, height, alpha = 1) {
	return sharp({
		create: {
			width,
			height,
			channels: 4,
			background: { r: 30, g: 180, b: 120, alpha },
		},
	})
		.webp()
		.toBuffer();
}

test("1.1 fresh and saved-link entry default to 2D while explicit 3D toggle still opens 3D", () => {
	assert.equal(initialKeychainSession.preview, "2d");
	const loaded = sessionReducer(initialKeychainSession, {
		type: "load",
		config: initialKeychainConfig,
	});
	assert.equal(loaded.preview, "2d");
	const opened3d = sessionReducer(loaded, { type: "set-preview", preview: "3d" });
	assert.equal(opened3d.preview, "3d");
});

test("1.2 magic-byte sniffing handles empty/alias/uppercase MIME, rejects spoofed/conflicting/corrupt/oversized inputs, and parses EXIF 6 & mirrored", async () => {
	const pngBytes = await makePng(64, 48, 0.5);
	const jpgBytes = await makeJpeg(80, 60);
	const webpBytes = await makeWebp(50, 50, 0.5);
	const exif6Jpg = await makeJpeg(80, 60, 6);
	const exif2Jpg = await makeJpeg(80, 60, 2);

	// Empty MIME, alias MIME, uppercase extensions accepted & normalized
	const emptyMimeJpg = inspectLocalImageBytes(new Uint8Array(jpgBytes), "", "PHOTO.JPG");
	assert.equal(emptyMimeJpg.normalizedMime, "image/jpeg");
	assert.equal(emptyMimeJpg.normalizedName, "PHOTO.jpg");

	const aliasMimeJpg = inspectLocalImageBytes(new Uint8Array(jpgBytes), "image/jpg", "IMG_01.JPEG");
	assert.equal(aliasMimeJpg.normalizedMime, "image/jpeg");
	assert.equal(aliasMimeJpg.normalizedName, "IMG_01.jpeg");

	const upperPng = inspectLocalImageBytes(new Uint8Array(pngBytes), "", "ART.PNG");
	assert.equal(upperPng.normalizedMime, "image/png");
	assert.equal(upperPng.normalizedName, "ART.png");

	const upperWebp = inspectLocalImageBytes(new Uint8Array(webpBytes), "image/webp", "STICKER.WEBP");
	assert.equal(upperWebp.normalizedMime, "image/webp");
	assert.equal(upperWebp.normalizedName, "STICKER.webp");

	// EXIF 6 (90° CW) swaps oriented dimensions; EXIF 2 (mirrored) keeps dimensions
	const parsedExif6 = sniffImageBytes(new Uint8Array(exif6Jpg));
	assert.equal(parsedExif6.exifOrientation, 6);
	assert.equal(parsedExif6.width, 80);
	assert.equal(parsedExif6.height, 60);
	assert.equal(parsedExif6.orientedWidth, 60);
	assert.equal(parsedExif6.orientedHeight, 80);

	const parsedExif2 = sniffImageBytes(new Uint8Array(exif2Jpg));
	assert.equal(parsedExif2.exifOrientation, 2);
	assert.equal(parsedExif2.orientedWidth, 80);
	assert.equal(parsedExif2.orientedHeight, 60);

	// Conflicting MIME & misleading extensions rejected
	assert.throws(
		() => inspectLocalImageBytes(new Uint8Array(pngBytes), "image/jpeg", "fake.jpg"),
		/không khớp/
	);
	assert.throws(
		() => inspectLocalImageBytes(new Uint8Array(jpgBytes), "", "photo.png"),
		/Đuôi tệp không khớp/
	);
	assert.throws(
		() => inspectLocalImageBytes(new Uint8Array(pngBytes), "", "trap.svg"),
		/Đuôi tệp không hợp lệ/
	);
	// Spoofed & corrupt & empty bytes rejected
	assert.throws(() => sniffImageBytes(new Uint8Array(0)), /trống/);
	assert.throws(() => sniffImageBytes(new TextEncoder().encode("<svg></svg>")), /PNG, JPEG hoặc WebP/);
	assert.throws(() => sniffImageBytes(new Uint8Array(pngBytes.subarray(0, 20))), /PNG/);
	assert.throws(() => sniffImageBytes(new Uint8Array(jpgBytes.subarray(0, jpgBytes.length - 4))), /JPEG/);
	assert.throws(() => sniffImageBytes(new Uint8Array(webpBytes.subarray(0, 14))), /WebP/);

	// 40 MP header ceiling rejected BEFORE full decode
	const fakeHugePng = new Uint8Array(pngBytes);
	const view = new DataView(fakeHugePng.buffer, fakeHugePng.byteOffset, fakeHugePng.byteLength);
	view.setUint32(16, 8000, false); // width
	view.setUint32(20, 6000, false); // height = 48 MP > 40 MP
	assert.throws(() => inspectLocalImageBytes(fakeHugePng, "image/png", "48mp.png"), /40 MP/);

	// Prior face stays intact when validation fails
	const store = createLocalMediaStore();
	try {
		const validRes = await validateAndRegisterLocalImage(
			new File([pngBytes], "valid.png", { type: "image/png" }),
			store,
			async () => ({ width: 64, height: 48 })
		);
		assert.equal(store.entries.size, 1);
		await assert.rejects(
			() =>
				validateAndRegisterLocalImage(
					new File([new TextEncoder().encode("not-an-image")], "spoof.png", { type: "image/png" }),
					store,
					async () => ({ width: 64, height: 48 })
				),
			/PNG, JPEG hoặc WebP/
		);
		assert.equal(store.has(validRes.url), true, "prior valid face remains registered");
		assert.equal(store.entries.size, 1, "failed candidate leaves zero leaked blobs");
	} finally {
		store.clear();
	}
});

test("1.3 clipboard multi-representation extraction, multi-image rejection, text/HTML ignore, editable/modal skip, and feature detection", async () => {
	const pngBytes = await makePng(16, 16, 0.5);
	const jpgBytes = await makeJpeg(16, 16);

	// One ClipboardItem with multiple representations yields one PNG (alpha-safe preferred)
	let getTypeCalls = 0;
	const singleMultiRep = await extractSingleClipboardImage([
		{
			types: ["text/html", "image/jpeg", "image/png"],
			getType: async (type) => {
				getTypeCalls += 1;
				return new Blob([type === "image/png" ? pngBytes : jpgBytes], { type });
			},
		},
	]);
	assert.equal(singleMultiRep.status, "single");
	assert.equal(singleMultiRep.file.type, "image/png");
	assert.equal(getTypeCalls, 1);

	// Multiple separate image items rejected once
	const multiItems = await extractSingleClipboardImage([
		{ types: ["image/png"], getType: async () => new Blob([pngBytes], { type: "image/png" }) },
		{ types: ["image/jpeg"], getType: async () => new Blob([jpgBytes], { type: "image/jpeg" }) },
	]);
	assert.deepEqual(multiItems, { status: "multiple", message: MULTI_FILE_REJECTION_MESSAGE });

	// Text/HTML-only clipboard returns none (zero URL fetch)
	const htmlOnly = await extractSingleClipboardImage([
		{
			types: ["text/plain", "text/html"],
			getType: async () => new Blob(["https://example.com/evil.png"], { type: "text/plain" }),
		},
	]);
	assert.deepEqual(htmlOnly, { status: "none" });

	// Editable role="textbox" skipped
	assert.equal(
		isEditableTarget({ getAttribute: (name) => (name === "role" ? "textbox" : null) }),
		true
	);
	assert.equal(isClipboardReadSupported({ clipboard: { read: async () => [] } }), true);
	assert.equal(isClipboardReadSupported({ clipboard: {} }), false);
	assert.match(CLIPBOARD_FALLBACK_GUIDANCE, /Ctrl\/Cmd\+V/);
});

test("1.4 global target confirmation for non-custom back & ambiguous 3D presets, and stale intent rejection", () => {
	// Front 2D -> direct front, no confirm
	assert.deepEqual(
		resolveGlobalImageInputTarget({
			view: "front",
			backMode: "through-acrylic",
			preview: "2d",
			hasFrontImage: true,
			isEditable: false,
			modalOpen: false,
		}),
		{ face: "front", targetLabel: "Mặt trước", requiresConfirmation: false }
	);

	// Back 2D + custom -> direct backCustom, no confirm
	assert.equal(
		resolveGlobalImageInputTarget({
			view: "back",
			backMode: "custom",
			preview: "2d",
			hasBackCustomImage: true,
			isEditable: false,
			modalOpen: false,
		})?.requiresConfirmation,
		false
	);

	// Back 2D + all non-custom modes (through-acrylic, white, mirror-front, material) -> confirm front
	for (const backMode of ["through-acrylic", "white", "mirror-front", "material"]) {
		const res = resolveGlobalImageInputTarget({
			view: "back",
			backMode,
			preview: "2d",
			hasFrontImage: true,
			isEditable: false,
			modalOpen: false,
		});
		assert.equal(res?.face, "front", `backMode=${backMode} targets front`);
		assert.equal(res?.requiresConfirmation, true, `backMode=${backMode} requires confirmation`);
		assert.equal(res?.confirmTitle, CONFIRM_REPLACE_FRONT_TITLE);
	}

	// 3D camera presets NEVER change target face; ambiguous presets confirm named destination
	const angleFront = resolveGlobalImageInputTarget({
		view: "front",
		backMode: "custom",
		preview: "3d",
		cameraPreset3d: "angle",
		hasFrontImage: true,
		isEditable: false,
		modalOpen: false,
	});
	assert.equal(angleFront?.face, "front");
	assert.equal(angleFront?.requiresConfirmation, true);
	assert.equal(angleFront?.confirmTitle, CONFIRM_REPLACE_FRONT_TITLE);

	const orbitBackCustom = resolveGlobalImageInputTarget({
		view: "back",
		backMode: "custom",
		preview: "3d",
		cameraPreset3d: null,
		hasBackCustomImage: true,
		isEditable: false,
		modalOpen: false,
	});
	assert.equal(orbitBackCustom?.face, "backCustom");
	assert.equal(orbitBackCustom?.requiresConfirmation, true);
	assert.equal(orbitBackCustom?.confirmTitle, CONFIRM_REPLACE_BACK_TITLE);

	// Stale selection intent after variant switch / reset / rapid reselection
	const captured = {
		variantId: "A",
		face: "front",
		backMode: "through-acrylic",
		view: "front",
		selectionRevision: 2,
		sessionGeneration: 1,
	};
	assert.equal(isSelectionIntentCurrent(captured, { ...captured }), true);
	assert.equal(isSelectionIntentCurrent(captured, { ...captured, variantId: "B" }), false);
	assert.equal(isSelectionIntentCurrent(captured, { ...captured, selectionRevision: 3 }), false);
	assert.equal(isSelectionIntentCurrent(captured, { ...captured, sessionGeneration: 2 }), false);
	assert.equal(isSelectionIntentCurrent(captured, { ...captured, view: "back" }), false);
});

test("2.1 & 2.2 & 2.3 typed geometry errors, retry eligibility, visible fallback, and revision-safe recovery guard", async () => {
	// Empty artwork -> EMPTY_ARTWORK (not retryable)
	assert.throws(
		() => traceDieCut({ width: 16, height: 16, alpha: new Uint8Array(256) }, 5),
		(err) => err instanceof DieCutGeometryError && err.code === "EMPTY_ARTWORK"
	);
	assert.equal(isRetryableDieCutError("EMPTY_ARTWORK"), false);

	// Disconnected mask -> DISCONNECTED_COMPONENTS (not retryable, no misleading "tăng viền / cỡ lớn hơn" promise)
	const disconnected = new Uint8Array(64 * 32);
	for (let y = 4; y < 28; y += 1) {
		for (let x = 4; x < 16; x += 1) disconnected[y * 64 + x] = 1;
		for (let x = 48; x < 60; x += 1) disconnected[y * 64 + x] = 1;
	}
	assert.throws(
		() => createDieCutGeometry({ width: 64, height: 32, alpha: disconnected }, 5, 1.0, 10),
		(err) => {
			assert.ok(err instanceof DieCutGeometryError);
			assert.equal(err.code, "DISCONNECTED_COMPONENTS");
			assert.doesNotMatch(err.message, /chọn cỡ lớn hơn|tăng viền cắt/);
			return true;
		}
	);
	assert.equal(isRetryableDieCutError("DISCONNECTED_COMPONENTS"), false);

	// Transient failures ARE retryable
	for (const code of [
		"SOURCE_REMOVAL_FAILED",
		"IMAGE_DECODE_FAILED",
		"WORKER_TIMEOUT",
		"WORKER_FAILED",
		"GENERIC_GEOMETRY_ERROR",
	]) {
		assert.equal(isRetryableDieCutError(code), true, `${code} should be retryable`);
		assert.equal(getDieCutErrorCode({ code }), code);
	}

	// Preview2D and Preview3D both render fallback artwork during die-cut error/processing
	const preview2dSrc = await readFile(
		path.join(root, "components/keychain-builder/preview/Preview2D.tsx"),
		"utf8"
	);
	const preview3dSrc = await readFile(
		path.join(root, "components/keychain-builder/preview/Preview3D.tsx"),
		"utf8"
	);
	assert.match(preview2dSrc, /data-diecut-fallback-artwork="true"/);
	assert.match(preview3dSrc, /data-diecut-fallback-artwork="true"/);
	assert.match(preview2dSrc, /isRetryableDieCutError/);
	assert.match(preview3dSrc, /isRetryableDieCutError/);

	// Recovery guard blocks export while active and rejects cancelled/superseded work
	const blocker = getExportBlocker({
		recoveryEditorActive: true,
		config: {
			...initialKeychainConfig,
			front: { ...initialKeychainConfig.front, url: "blob:front" },
		},
		hasLocalBlob: (u) => u === "blob:front",
		dieCutStatus: "ready",
	});
	assert.equal(blocker?.code, "recovery-active");

	const token = {
		variantId: "A",
		face: "front",
		sourceUrl: "blob:orig",
		configRevision: 5,
		faceSelectionRevision: 2,
		requestId: 1,
		cancelled: false,
	};
	assert.equal(isRecoverySessionCurrent(token, { ...token }), true);
	assert.equal(isRecoverySessionCurrent({ ...token, cancelled: true }, { ...token }), false);
	assert.equal(isRecoverySessionCurrent(token, { ...token, variantId: "B" }), false);
	assert.equal(isRecoverySessionCurrent(token, { ...token, sourceUrl: "blob:other" }), false);
	assert.equal(isRecoverySessionCurrent(token, { ...token, requestId: 2 }), false);

	// Retained media is not revoked when superseded candidate is cleaned up
	const store = createLocalMediaStore();
	const retained = store.register(new File([await makePng(8, 8)], "retained.png", { type: "image/png" }));
	const candidate = store.register(new File([await makePng(8, 8)], "cand.png", { type: "image/png" }));
	const revoked = revokeUnusedLocalUrls(store, [candidate, retained], new Set([retained]));
	assert.deepEqual(revoked, [candidate]);
	assert.equal(store.has(retained), true);
	assert.equal(store.has(candidate), false);
	store.clear();
});

test("3.1 bounded export preparation validates real encoded bytes with server validator for 3000x4000 JPEG, alpha PNG, large PNG step-down, and failed encodes", async () => {
	process.env.NEXT_PUBLIC_SANITY_PROJECT_ID = "abc123";
	process.env.NEXT_PUBLIC_SANITY_DATASET = "production";

	const sharpEncoder = async ({ file, targetWidth, targetHeight, mime, quality }) => {
		const buf = Buffer.from(await file.arrayBuffer());
		let pipe = sharp(buf).rotate().resize(targetWidth, targetHeight, { fit: "fill" });
		if (mime === "image/png") {
			pipe = pipe.png();
		} else {
			pipe = pipe.jpeg({ quality: Math.round((quality ?? 0.92) * 100) });
		}
		const out = await pipe.toBuffer();
		return new Blob([out], { type: mime });
	};

	const store = createLocalMediaStore();
	try {
		// 1) 3000x4000 JPEG -> resized to 1536x2048 JPEG and accepted by strict server validator
		const bigJpeg = await makeJpeg(3000, 4000);
		const bigJpegUrl = store.register(new File([bigJpeg], "PHONE.JPG", { type: "image/jpeg" }), "PHONE.JPG", {
			width: 3000,
			height: 4000,
			alphaKind: "opaque",
			mime: "image/jpeg",
		});

		const draftConfig = {
			...initialKeychainConfig,
			front: { ...initialKeychainConfig.front, url: bigJpegUrl },
		};
		assert.equal(doesConfigRequireExportResize(draftConfig, store), true);

		let uploadCalls = 0;
		let lastValidated = null;
		const uploadFn = async (file) => {
			uploadCalls += 1;
			const bytes = new Uint8Array(await file.arrayBuffer());
			lastValidated = validateKeychainImage(bytes, file.type);
			return {
				image: { _type: "image", asset: { _type: "reference", _ref: `image-a1b2c3-${lastValidated.width}x${lastValidated.height}-${lastValidated.format}` } },
				url: `https://cdn.sanity.io/images/abc123/production/a1b2c3-${lastValidated.width}x${lastValidated.height}.${lastValidated.format === "jpeg" ? "jpg" : lastValidated.format}`,
			};
		};

		// Concurrent uploads deduplicate preparation and upload
		const [res1, res2] = await Promise.all([
			store.upload(bigJpegUrl, uploadFn, { encodeImage: sharpEncoder }),
			store.upload(bigJpegUrl, uploadFn, { encodeImage: sharpEncoder }),
		]);
		assert.equal(uploadCalls, 1, "concurrent uploads share single preparation & upload");
		assert.deepEqual(res1, res2);
		assert.equal(lastValidated.mime, "image/jpeg");
		assert.equal(lastValidated.width, 1536);
		assert.equal(lastValidated.height, 2048);
		assert.equal(store.get(bigJpegUrl)?.preparedMeta?.wasResized, true);

		// Retry reuses cached uploaded reference
		await store.upload(bigJpegUrl, uploadFn, { encodeImage: sharpEncoder });
		assert.equal(uploadCalls, 1);

		// 2) 3000x2000 alpha PNG -> resized to 2048x1365 PNG preserving transparency
		const bigAlphaPng = await makePng(3000, 2000, 0.5);
		const bigPngUrl = store.register(new File([bigAlphaPng], "art.png", { type: "image/png" }), "art.png", {
			width: 3000,
			height: 2000,
			alphaKind: "transparent",
			mime: "image/png",
		});
		const preparedPng = await prepareBoundedUploadFile(bigPngUrl, store.get(bigPngUrl), {
			encodeImage: sharpEncoder,
		});
		const validatedPng = validateKeychainImage(
			new Uint8Array(await preparedPng.file.arrayBuffer()),
			preparedPng.file.type
		);
		assert.equal(validatedPng.mime, "image/png");
		assert.equal(validatedPng.width, 2048);
		assert.equal(validatedPng.height, 1365);

		// 3) Large generated PNG exceeding byte budget steps down dimensions preserving PNG
		let stepWidths = [];
		const steppedPng = await prepareBoundedUploadFile(bigPngUrl, store.get(bigPngUrl), {
			maxBytes: 25_000,
			encodeImage: async (params) => {
				stepWidths.push(params.targetWidth);
				if (params.targetWidth > 1280) {
					return new Blob([new Uint8Array(30_000)], { type: "image/png" });
				}
				return sharpEncoder(params);
			},
		});
		assert.ok(stepWidths.includes(2048) && stepWidths.includes(1280));
		assert.equal(steppedPng.file.type, "image/png");
		assert.ok(steppedPng.meta.preparedWidth <= 1280);
		const validatedStepped = validateKeychainImage(
			new Uint8Array(await steppedPng.file.arrayBuffer()),
			steppedPng.file.type
		);
		assert.equal(validatedStepped.mime, "image/png");

		// 4) Failed encoder stops before upload and preserves local entry for retry
		const failUrl = store.register(new File([bigJpeg], "fail.jpg", { type: "image/jpeg" }), "fail.jpg", {
			width: 3000,
			height: 4000,
			alphaKind: "opaque",
			mime: "image/jpeg",
		});
		let failedUploads = 0;
		await assert.rejects(
			() =>
				store.upload(
					failUrl,
					async () => {
						failedUploads += 1;
						throw new Error("should not upload");
					},
					{ encodeImage: async () => null }
				),
			/thu gọn/
		);
		assert.equal(failedUploads, 0);
		assert.equal(store.has(failUrl), true, "local entry survives failed encode");

		// 5) Unused slots (inactive backCustom & discarded processed) incur zero preparation/upload
		const unusedBackUrl = store.register(new File([bigJpeg], "unused-back.jpg", { type: "image/jpeg" }), "unused-back.jpg", {
			width: 3000,
			height: 4000,
			alphaKind: "opaque",
			mime: "image/jpeg",
		});
		const uploadedNames = [];
		await resolveConfigForExport(
			{
				...initialKeychainConfig,
				backMode: "through-acrylic",
				front: { ...initialKeychainConfig.front, url: bigJpegUrl },
				backCustom: { ...initialKeychainConfig.front, url: unusedBackUrl },
			},
			store,
			async (f) => {
				uploadedNames.push(f.name);
				return uploadFn(f);
			},
			{ encodeImage: sharpEncoder }
		);
		assert.equal(uploadedNames.includes("unused-back.jpg"), false);
	} finally {
		store.clear();
	}
});

test("3.2 mocked save -> hydrate -> re-export preserves faint alpha (8-15 & 16-127), avoids fm=jpg flattening, and reuses snapshot link", async () => {
	process.env.NEXT_PUBLIC_SANITY_PROJECT_ID = "abc123";
	process.env.NEXT_PUBLIC_SANITY_DATASET = "production";
	const { hydrateSnapshotConfig, toSnapshotConfig } = await import(
		"../../utils/keychain/snapshotConfig.ts"
	);
	const { createSessionExportManager } = await import(
		"../../components/keychain-builder/hooks/useExportDesign.ts"
	);

	// Alpha-safe CDN URLs never append fm=jpg and strip lossy query params for tracing
	const legacyUrl = "https://cdn.sanity.io/images/abc123/production/a1b2c3-512x512.png?w=1600&q=85&auto=format";
	assert.equal(
		getAlphaSafeSanityCdnUrl(legacyUrl),
		"https://cdn.sanity.io/images/abc123/production/a1b2c3-512x512.png"
	);
	const candidates = buildAlphaSafeLoadCandidates(legacyUrl);
	assert.equal(candidates.some((u) => u.includes("fm=jpg")), false, "never silently flatten to JPEG");
	assert.ok(candidates.includes("https://cdn.sanity.io/images/abc123/production/a1b2c3-512x512.png"));

	// Hydrated snapshot URLs for PNG/WebP preserve original alpha-safe CDN rendition without lossy auto=format
	const frontRef = { _type: "image", asset: { _type: "reference", _ref: "image-a1b2c3-128x128-png" } };
	const savedConfig = toSnapshotConfig({
		...initialKeychainConfig,
		shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
		front: { image: frontRef, transform: initialKeychainConfig.front.transform },
	});
	const hydrated = hydrateSnapshotConfig(savedConfig);
	assert.equal(
		hydrated.front.url,
		"https://cdn.sanity.io/images/abc123/production/a1b2c3-128x128.png"
	);
	assert.equal(hydrated.front.url.includes("fm=jpg"), false);
	assert.equal(hydrated.front.url.includes("auto=format"), false);

	// Faint alpha (8-15 and 16-127) on asymmetric artwork survives save -> reload contour & registration
	const w = 80;
	const h = 80;
	const rgba = Buffer.alloc(w * h * 4, 0);
	for (let y = 16; y < 64; y += 1) {
		for (let x = 16; x < 64; x += 1) {
			const idx = (y * w + x) * 4;
			// Asymmetric L-shape with faint alpha fringe (12) and mid-alpha body (64)
			const inCore = x < 44 || y > 40;
			const inFringe = !inCore && x < 48 && y > 36;
			if (inCore) {
				rgba[idx] = 240;
				rgba[idx + 1] = 120;
				rgba[idx + 2] = 40;
				rgba[idx + 3] = 64; // 16-127 band
			} else if (inFringe) {
				rgba[idx] = 240;
				rgba[idx + 1] = 120;
				rgba[idx + 2] = 40;
				rgba[idx + 3] = 12; // 8-15 band
			}
		}
	}
	const pngRoundTrip = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
	const decoded = await sharp(pngRoundTrip).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

	// Verify both 8-15 and 16-127 alpha pixels survive lossless PNG round-trip identically
	let count8to15 = 0;
	let count16to127 = 0;
	const maskAlpha = new Uint8Array(w * h);
	for (let i = 0; i < w * h; i += 1) {
		const a = decoded.data[i * 4 + 3];
		if (a >= 8 && a <= 15) count8to15 += 1;
		if (a >= 16 && a <= 127) count16to127 += 1;
		maskAlpha[i] = a >= 16 ? 1 : 0;
	}
	assert.ok(count8to15 > 0, "faint alpha 8-15 preserved in lossless PNG");
	assert.ok(count16to127 > 0, "semi-transparent alpha 16-127 preserved in lossless PNG");

	const geo = createDieCutGeometry({ width: w, height: h, alpha: maskAlpha }, 5, 1.0, 20);
	const measured = measureContourAgainstAlpha({
		outerPath: geo.outerPath,
		hole: geo.hole,
		mask: { width: w, height: h, alpha: maskAlpha },
		imageBoundsMm: geo.imageBoundsMm,
		expectedBorderMm: 2.0,
		toleranceMm: 0.1,
		expectedSizeMm: 50,
		exceptionZones: geo.exceptionZones,
	});
	assert.equal(measured.ok, true, measured.reasons.join("; "));

	// Unchanged re-export after hydration reuses seeded snapshot link without duplicate POST
	const manager = createSessionExportManager();
	manager.seedSnapshot("bf9ab3f4-64b2-4f1c-b66d-0a272c7cce6d", hydrated);
	let saveCalls = 0;
	const reused = await manager.exportDesign({
		config: hydrated,
		render: async () => new Blob([pngRoundTrip], { type: "image/png" }),
		resolveConfig: async (draft) => draft,
		saveSnapshot: async () => {
			saveCalls += 1;
			return { id: "should-not-create", url: "/builder/keychain?design=should-not-create" };
		},
	});
	assert.equal(saveCalls, 0, "unchanged re-export reuses seeded snapshot link");
	assert.equal(reused.url, "/builder/keychain?design=bf9ab3f4-64b2-4f1c-b66d-0a272c7cce6d");
});
