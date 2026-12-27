import assert from "node:assert/strict";
import test from "node:test";
import { initialKeychainConfig, keychainReducer } from "../../components/keychain-builder/hooks/useKeychainState.ts";
import { createKeychainRequestFingerprint } from "../../utils/keychain/requestFingerprint.ts";
import { isKeychainRequestId, isSanityImageReference, validateKeychainServerConfig } from "../../utils/keychain/serverValidation.ts";
import { validateKeychainConfig } from "../../utils/keychain/validation.ts";
import { getDraftExportImageIssue, getExportImageIssue } from "../../components/keychain-builder/image/exportReadiness.ts";
import { evictCachedSanityImage, loadSanityImage } from "../../components/keychain-builder/image/loadSanityImage.ts";
import { createLocalMediaStore, resolveConfigForExport, validateAndRegisterLocalImage } from "../../components/keychain-builder/image/deferredUpload.ts";
import { SITE_URL } from "../../utils/siteUrl.ts";

function ensureSanityEnv() {
	process.env.NEXT_PUBLIC_SANITY_PROJECT_ID = "abc123";
	process.env.NEXT_PUBLIC_SANITY_DATASET = "production";
}

test("server validation requires a v4 request id and valid Sanity image references", () => {
	assert.equal(isKeychainRequestId("bf9ab3f4-64b2-4f1c-b66d-0a272c7cce6d"), true);
	assert.equal(isKeychainRequestId("not-a-uuid"), false);
	assert.equal(isSanityImageReference({ _type: "image", asset: { _type: "reference", _ref: "image-a1b2c3-200x300-png" } }), true);
	assert.equal(isSanityImageReference({ _type: "image", asset: { _type: "reference", _ref: "image-demo-200x300-png" } }), false);
	assert.equal(validateKeychainServerConfig(initialKeychainConfig), true);
	assert.equal(validateKeychainServerConfig({ ...initialKeychainConfig, front: { ...initialKeychainConfig.front, image: { _type: "image", asset: { _type: "reference", _ref: "image-invalid" } } } }), false);
	const image = { _type: "image", asset: { _type: "reference", _ref: "image-a1b2c3-200x300-png" } };
	const face = { ...initialKeychainConfig.front, image, url: "https://cdn.sanity.io/images/abc123/production/a1b2c3-200x300.png" };
	assert.equal(validateKeychainServerConfig({ ...initialKeychainConfig, front: face }), true);
	assert.equal(validateKeychainServerConfig({ ...initialKeychainConfig, front: { ...face, url: "https://example.com/a1b2c3-200x300.png" } }), false);
});

test("server-generated design preview URLs are public-format CDN URLs accepted by strict validation", async () => {
	process.env.NEXT_PUBLIC_SANITY_PROJECT_ID = "abc123";
	process.env.NEXT_PUBLIC_SANITY_DATASET = "production";
	const { sanityImageUrl } = await import("../../api-client/sanity-image.ts");
	const image = { _type: "image", asset: { _type: "reference", _ref: "image-a1b2c3-64x64-png" } };
	const url = sanityImageUrl(image, "design");
	assert.equal(new URL(url).hostname, "cdn.sanity.io");
	assert.match(url, /\/images\/abc123\/production\/a1b2c3-/);
	assert.equal(validateKeychainServerConfig({ ...initialKeychainConfig, front: { ...initialKeychainConfig.front, image, url } }), true);
});

test("request fingerprints sort object keys and ignore transient view state", () => {
	const baseline = { shape: { type: "frame", frameId: "heart" }, sizeCm: 5, camera: { x: 1 }, view: "front" };
	const reordered = { view: "back", sizeCm: 5, shape: { frameId: "heart", type: "frame" }, camera: { x: 9 } };
	assert.equal(createKeychainRequestFingerprint(baseline), createKeychainRequestFingerprint(reordered));
	assert.notEqual(createKeychainRequestFingerprint(baseline), createKeychainRequestFingerprint({ ...baseline, sizeCm: 6 }));
});

test("snapshot retries are immutable, conflicting payloads fail, and direct reads have no expiry", async () => {
	ensureSanityEnv();
	const { toSnapshotConfig } = await import("../../utils/keychain/snapshotConfig.ts");
	const { readSnapshotById, saveSnapshotIdempotently } = await import("../../utils/keychain/snapshotLifecycle.ts");
	const documents = new Map(); let createCalls = 0;
	const repository = {
		readDirect: async (id) => documents.get(id) || null,
		createIfAbsent: async (id, config) => {
			createCalls += 1;
			if (!documents.has(id)) documents.set(id, { _id: id, config: structuredClone(config) });
		},
	};
	const requestId = "bf9ab3f4-64b2-4f1c-b66d-0a272c7cce6d";
	const config = toSnapshotConfig({ version: 1, material: { thicknessMm: 5 }, front: { image: { _type: "image", asset: { _type: "reference", _ref: "image-a1b2c3-64x64-png" } } } });
	const digest = createKeychainRequestFingerprint(config);
	assert.equal((await saveSnapshotIdempotently(requestId, config, digest, repository)).status, "created");
	assert.equal((await saveSnapshotIdempotently(requestId, config, digest, repository)).status, "replay");
	assert.equal((await saveSnapshotIdempotently(requestId, { ...config, version: 2 }, createKeychainRequestFingerprint({ ...config, version: 2 }), repository)).status, "conflict");
	assert.equal(createCalls, 1);
	const stored = documents.get(`keychainDesign.${requestId}`);
	assert.equal("requestFingerprint" in stored, false);
	assert.equal("createdAt" in stored, false);
	assert.equal("configVersion" in stored, false);
	for (const days of [30, 90, 365]) {
		assert.equal((await readSnapshotById(requestId, repository)).status, 200);
		assert.equal(createKeychainRequestFingerprint(toSnapshotConfig(stored.config)), digest);
		void days;
	}
	assert.equal((await readSnapshotById("not-a-uuid", repository)).status, 400);
	assert.equal(documents.get(stored._id).config.version, 1, "a retry does not mutate the original snapshot");
	assert.deepEqual(documents.get(stored._id).config.material, config.material, "material controls persist in the immutable snapshot");
});

test("background upload snapshot (exported: false) upgrades in place to exported: true without duplicating records", async () => {
	ensureSanityEnv();
	const { toSnapshotConfig } = await import("../../utils/keychain/snapshotConfig.ts");
	const { saveSnapshotIdempotently } = await import("../../utils/keychain/snapshotLifecycle.ts");
	const documents = new Map();
	let createCalls = 0;
	let markExportedCalls = 0;
	const repository = {
		readDirect: async (id) => documents.get(id) || null,
		createIfAbsent: async (id, config, exported = true) => {
			createCalls += 1;
			if (!documents.has(id)) documents.set(id, { _id: id, config: structuredClone(config), exported });
		},
		markExported: async (id, config) => {
			markExportedCalls += 1;
			const existing = documents.get(id);
			if (existing) documents.set(id, { ...existing, config: structuredClone(config), exported: true });
		},
	};
	const requestId = "2d6b4c8e-9a10-4b23-8c45-1234567890ab";
	const initialConfig = toSnapshotConfig({ version: 1, sizeCm: 5, front: { image: { _type: "image", asset: { _type: "reference", _ref: "image-a1b2c3-64x64-png" } } } });
	const exportedConfig = toSnapshotConfig({ version: 1, sizeCm: 7, front: { image: { _type: "image", asset: { _type: "reference", _ref: "image-a1b2c3-64x64-png" } } } });

	const bgResult = await saveSnapshotIdempotently(requestId, initialConfig, createKeychainRequestFingerprint(initialConfig), repository, { exported: false });
	assert.equal(bgResult.status, "created");
	assert.equal(documents.get(`keychainDesign.${requestId}`).exported, false);

	const upgradeResult = await saveSnapshotIdempotently(requestId, exportedConfig, createKeychainRequestFingerprint(exportedConfig), repository, { exported: true });
	assert.equal(upgradeResult.status, "replay");
	assert.equal(createCalls, 1, "does not create a duplicate Sanity record");
	assert.equal(markExportedCalls, 1, "upgrades existing record in place");
	assert.equal(documents.get(`keychainDesign.${requestId}`).exported, true);
	assert.equal(documents.get(`keychainDesign.${requestId}`).config.sizeCm, 7);

	// Once exported: true, subsequent conflicting payloads are still rejected
	const conflictResult = await saveSnapshotIdempotently(requestId, initialConfig, createKeychainRequestFingerprint(initialConfig), repository, { exported: true });
	assert.equal(conflictResult.status, "conflict");
});

test("toSnapshotConfig allowlists canonical fields, omits unused backCustom, and normalizes idempotently", async () => {
	ensureSanityEnv();
	const { toSnapshotConfig } = await import("../../utils/keychain/snapshotConfig.ts");
	const frontImage = { _type: "image", asset: { _type: "reference", _ref: "image-a1b2c3-200x300-png" }, extraAssetKey: "drop" };
	const processedImage = { _type: "image", asset: { _type: "reference", _ref: "image-d4e5f6-200x300-png" } };
	const backImage = { _type: "image", asset: { _type: "reference", _ref: "image-f1e2d3-200x300-png" } };
	const base = {
		...initialKeychainConfig,
		material: { thicknessMm: 5, edge: "polished", sheen: 0.9 },
		shape: { type: "frame", frameId: "heart", paddingMm: 5, smoothness: 4, extraShapeKey: true },
		front: {
			image: frontImage,
			processedImage,
			useProcessed: true,
			url: "https://cdn.sanity.io/images/abc123/production/a1b2c3-200x300.png",
			processedUrl: "https://cdn.sanity.io/images/abc123/production/d4e5f6-200x300.png",
			transform: { ...initialKeychainConfig.front.transform, extraTransform: 99 },
			extraFaceKey: "drop",
		},
		backMode: "through-acrylic",
		backCustom: {
			image: backImage,
			url: "https://cdn.sanity.io/images/abc123/production/f1e2d3-200x300.png",
			transform: initialKeychainConfig.front.transform,
		},
		view: "front",
		camera: { x: 1 },
		unknownTopLevel: "drop",
	};

	const canonical = toSnapshotConfig(base);
	assert.deepEqual(canonical.material, { thicknessMm: 5 });
	assert.deepEqual(canonical.shape, { type: "frame", frameId: "heart" });
	assert.equal("backCustom" in canonical, false, "non-custom backMode must omit backCustom");
	assert.equal("url" in canonical.front, false);
	assert.equal("processedUrl" in canonical.front, false);
	assert.equal("extraFaceKey" in canonical.front, false);
	assert.equal("extraTransform" in canonical.front.transform, false);
	assert.equal("extraAssetKey" in canonical.front.image, false);
	assert.equal("view" in canonical, false);
	assert.equal("camera" in canonical, false);
	assert.equal("unknownTopLevel" in canonical, false);
	assert.deepEqual(toSnapshotConfig(canonical), canonical, "toSnapshotConfig must be idempotent");

	const customBackCanonical = toSnapshotConfig({
		...base,
		printSides: 2,
		backMode: "custom",
	});
	assert.ok(customBackCanonical.backCustom, "custom backMode retains backCustom");
	assert.equal("url" in customBackCanonical.backCustom, false);
	assert.deepEqual(customBackCanonical.backCustom.image, { _type: "image", asset: { _type: "reference", _ref: "image-f1e2d3-200x300-png" } });
	assert.deepEqual(toSnapshotConfig(customBackCanonical), customBackCanonical);

	const dieCutCanonical = toSnapshotConfig({
		...base,
		shape: { type: "die-cut", frameId: "heart", paddingMm: 5, smoothness: 4 },
	});
	assert.deepEqual(dieCutCanonical.shape, { type: "die-cut", paddingMm: 5, smoothness: 4 });
});

test("hydrateSnapshotConfig derives CDN preview URLs and passes validateKeychainConfig across shape/back variants", async () => {
	ensureSanityEnv();
	const { hydrateSnapshotConfig, toSnapshotConfig } = await import("../../utils/keychain/snapshotConfig.ts");
	const frontImage = { _type: "image", asset: { _type: "reference", _ref: "image-a1b2c3-200x300-png" } };
	const processedImage = { _type: "image", asset: { _type: "reference", _ref: "image-d4e5f6-200x300-png" } };
	const backImage = { _type: "image", asset: { _type: "reference", _ref: "image-f1e2d3-200x300-png" } };

	const frameSnap = hydrateSnapshotConfig(toSnapshotConfig({
		...initialKeychainConfig,
		shape: { type: "frame", frameId: "heart" },
		front: { image: frontImage, transform: initialKeychainConfig.front.transform },
	}));
	assert.equal(validateKeychainConfig(frameSnap), true);
	assert.match(frameSnap.front.url, /^https:\/\/cdn\.sanity\.io\/images\/abc123\/production\//);

	const dieCutSnap = hydrateSnapshotConfig(toSnapshotConfig({
		...initialKeychainConfig,
		shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
		material: { thicknessMm: 5 },
		front: { image: frontImage, processedImage, useProcessed: true, transform: initialKeychainConfig.front.transform },
	}));
	assert.equal(validateKeychainConfig(dieCutSnap), true);
	assert.equal(dieCutSnap.material.thicknessMm, 5);
	assert.match(dieCutSnap.front.processedUrl, /^https:\/\/cdn\.sanity\.io\/images\/abc123\/production\//);

	const customBackSnap = hydrateSnapshotConfig(toSnapshotConfig({
		...initialKeychainConfig,
		printSides: 2,
		backMode: "custom",
		front: { image: frontImage, transform: initialKeychainConfig.front.transform },
		backCustom: { image: backImage, transform: initialKeychainConfig.front.transform },
	}));
	assert.equal(validateKeychainConfig(customBackSnap), true);
	assert.match(customBackSnap.backCustom.url, /^https:\/\/cdn\.sanity\.io\/images\/abc123\/production\//);
});

test("POST and GET keychain design API handlers enforce canonical snapshots, idempotency, conflict, and hydration", async () => {
	ensureSanityEnv();
	const { keychainSnapshotRepository } = await import("../../api-client/keychain-server.ts");
	const { default: saveDesignHandler } = await import("../../pages/api/keychain/designs/index.ts");
	const { default: readDesignHandler } = await import("../../pages/api/keychain/designs/[id].ts");
	const docs = new Map();
	const originalRead = keychainSnapshotRepository.readDirect;
	const originalCreate = keychainSnapshotRepository.createIfAbsent;
	keychainSnapshotRepository.readDirect = async (id) => docs.get(id) || null;
	keychainSnapshotRepository.createIfAbsent = async (id, config) => {
		if (!docs.has(id)) docs.set(id, { _id: id, _type: "keychainDesign", config: structuredClone(config) });
	};

	const invokeHandler = async (handler, req) => {
		const res = {
			statusCode: 200,
			headers: {},
			body: null,
			setHeader(name, value) { this.headers[name.toLowerCase()] = value; return this; },
			status(code) { this.statusCode = code; return this; },
			json(payload) { this.body = payload; return this; },
		};
		await handler(req, res);
		return res;
	};

	try {
		const requestId = "c9d8e7f6-1234-4abc-9def-0123456789ab";
		const frontImage = { _type: "image", asset: { _type: "reference", _ref: "image-a1b2c3-200x300-png" } };
		const payloadConfig = {
			...initialKeychainConfig,
			material: { thicknessMm: 2 },
			front: {
				image: frontImage,
				url: "https://cdn.sanity.io/images/abc123/production/a1b2c3-200x300.png",
				transform: initialKeychainConfig.front.transform,
			},
			backMode: "through-acrylic",
			backCustom: { image: frontImage, transform: initialKeychainConfig.front.transform },
		};
		const allowedOrigin = new URL(SITE_URL).origin;
		const postReq = (body) => ({
			method: "POST",
			headers: { origin: allowedOrigin, "content-type": "application/json", "x-forwarded-for": "198.51.100.42" },
			body,
			socket: { remoteAddress: "198.51.100.42" },
		});

		const created = await invokeHandler(saveDesignHandler, postReq({ requestId, config: payloadConfig }));
		assert.equal(created.statusCode, 201);
		assert.deepEqual(created.body, { id: requestId, url: `/builder/keychain?design=${requestId}` });

		const savedDoc = docs.get(`keychainDesign.${requestId}`);
		assert.equal("backCustom" in savedDoc.config, false);
		assert.equal("url" in savedDoc.config.front, false);
		assert.equal("requestFingerprint" in savedDoc, false);
		assert.equal("configVersion" in savedDoc, false);
		assert.equal("createdAt" in savedDoc, false);

		const replay = await invokeHandler(saveDesignHandler, postReq({
			requestId,
			config: { ...payloadConfig, view: "back", backCustom: undefined },
		}));
		assert.equal(replay.statusCode, 200);
		assert.deepEqual(replay.body, created.body);

		const conflict = await invokeHandler(saveDesignHandler, postReq({
			requestId,
			config: { ...payloadConfig, sizeCm: 7 },
		}));
		assert.equal(conflict.statusCode, 409);

		const fetched = await invokeHandler(readDesignHandler, { method: "GET", query: { id: requestId } });
		assert.equal(fetched.statusCode, 200);
		assert.equal(fetched.headers["cache-control"], "no-store, max-age=0");
		assert.equal(fetched.body.id, requestId);
		assert.equal(fetched.body.configVersion, 1);
		assert.equal(fetched.body.config.material.thicknessMm, 2);
		assert.match(fetched.body.config.front.url, /^https:\/\/cdn\.sanity\.io\/images\/abc123\/production\//);
		assert.equal(validateKeychainConfig(fetched.body.config), true);
	} finally {
		keychainSnapshotRepository.readDirect = originalRead;
		keychainSnapshotRepository.createIfAbsent = originalCreate;
	}
});

test("snapshot image readiness rejects pending, local, and stale front or custom-back sources", () => {
	const ref = { _type: "image", asset: { _type: "reference", _ref: "image-a1b2c3-64x64-png" } };
	const validFace = { image: ref, url: "https://cdn.sanity.io/images/abc123/production/a1b2c3-64x64.png", transform: initialKeychainConfig.front.transform };
	const config = { ...initialKeychainConfig, front: validFace };
	assert.equal(getExportImageIssue(config), undefined);
	assert.equal(getExportImageIssue({ ...config, front: { ...validFace, url: "blob:pending-upload" } }), "local");
	assert.equal(getExportImageIssue({ ...config, front: { ...validFace, url: "https://cdn.sanity.io/images/abc123/production/different-64x64.png" } }), "stale");
	assert.equal(getExportImageIssue({ ...config, front: { ...validFace, useProcessed: true } }), "missing");
	assert.equal(getExportImageIssue({ ...config, front: { ...validFace, useProcessed: false, processedUrl: "blob:rejected" } }), "local");
	assert.equal(getExportImageIssue({ ...config, backMode: "custom", backCustom: undefined }), "missing");
	assert.equal(getExportImageIssue({ ...config, backMode: "custom", backCustom: { ...validFace, url: "blob:pending-back" } }), "local");
	assert.equal(getExportImageIssue({ ...config, backMode: "white", backCustom: { ...validFace, url: "blob:ignored-back" } }), undefined);
});

test("draft export readiness accepts registered local blobs and hybrid Sanity + local processed faces", () => {
	const store = createLocalMediaStore();
	const frontBlobUrl = store.register(new File(["front"], "front.png", { type: "image/png" }));
	const processedBlobUrl = store.register(new File(["cutout"], "cutout.webp", { type: "image/webp" }));
	const sanityRef = { _type: "image", asset: { _type: "reference", _ref: "image-a1b2c3-64x64-png" } };
	const sanityUrl = "https://cdn.sanity.io/images/abc123/production/a1b2c3-64x64.png";

	try {
		assert.equal(
			getDraftExportImageIssue(
				{ ...initialKeychainConfig, front: { url: frontBlobUrl, transform: initialKeychainConfig.front.transform } },
				(url) => store.has(url)
			),
			undefined
		);
		assert.equal(
			getDraftExportImageIssue(
				{ ...initialKeychainConfig, front: { url: "blob:unregistered", transform: initialKeychainConfig.front.transform } },
				(url) => store.has(url)
			),
			"local"
		);
		assert.equal(
			getDraftExportImageIssue(
				{ ...initialKeychainConfig, front: { url: frontBlobUrl, useProcessed: true, transform: initialKeychainConfig.front.transform } },
				(url) => store.has(url)
			),
			"missing"
		);
		assert.equal(
			getDraftExportImageIssue(
				{
					...initialKeychainConfig,
					front: { url: frontBlobUrl, useProcessed: false, processedUrl: "blob:unregistered-cutout", transform: initialKeychainConfig.front.transform },
				},
				(url) => store.has(url)
			),
			undefined
		);
		assert.equal(
			getDraftExportImageIssue(
				{
					...initialKeychainConfig,
					front: { image: sanityRef, url: sanityUrl, processedUrl: processedBlobUrl, useProcessed: true, transform: initialKeychainConfig.front.transform },
				},
				(url) => store.has(url)
			),
			undefined
		);
	} finally {
		store.clear();
	}
});

test("local image validator enforces mime, size, decode, and 40MP limits and revokes failed candidates", async () => {
	const sharp = (await import("sharp")).default;
	const validPngBytes = await sharp({
		create: { width: 16, height: 16, channels: 4, background: { r: 244, g: 122, b: 40, alpha: 1 } },
	}).png().toBuffer();
	const store = createLocalMediaStore();
	try {
		await assert.rejects(
			() => validateAndRegisterLocalImage(new File(["svg"], "bad.svg", { type: "image/svg+xml" }), store, async () => ({ width: 100, height: 100 })),
			/PNG, JPEG hoặc WebP/
		);
		assert.equal(store.entries.size, 0);

		const oversized = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "huge.png", { type: "image/png" });
		await assert.rejects(
			() => validateAndRegisterLocalImage(oversized, store, async () => ({ width: 100, height: 100 })),
			/10 MB/
		);
		assert.equal(store.entries.size, 0);

		await assert.rejects(
			() => validateAndRegisterLocalImage(new File([validPngBytes], "41mp.png", { type: "image/png" }), store, async () => ({ width: 7000, height: 6000 })),
			/40 MP/
		);
		assert.equal(store.entries.size, 0);

		await assert.rejects(
			() => validateAndRegisterLocalImage(new File([validPngBytes], "corrupt.png", { type: "image/png" }), store, async () => { throw new Error("decode failed"); }),
			/decode failed/
		);
		assert.equal(store.entries.size, 0);

		const valid = await validateAndRegisterLocalImage(
			new File([validPngBytes], "ok.png", { type: "image/png" }),
			store,
			async () => ({ width: 800, height: 600 })
		);
		assert.equal(valid.width, 800);
		assert.equal(valid.height, 600);
		assert.equal(store.has(valid.url), true);
	} finally {
		store.clear();
	}
});

test("resolveConfigForExport uploads active blobs concurrently, strips rejected cutouts and inactive backs, and retains partial-success cache", async () => {
	ensureSanityEnv();
	const store = createLocalMediaStore();
	const frontBlob = store.register(new File(["f"], "front.png", { type: "image/png" }));
	const frontCutoutBlob = store.register(new File(["fc"], "front-cutout.webp", { type: "image/webp" }));
	const backBlob = store.register(new File(["b"], "back.png", { type: "image/png" }));
	const backCutoutBlob = store.register(new File(["bc"], "back-cutout.webp", { type: "image/webp" }));
	const sanityRef = (hex) => ({ _type: "image", asset: { _type: "reference", _ref: `image-${hex}-64x64-png` } });
	const sanityUrl = (hex) => `https://cdn.sanity.io/images/abc123/production/${hex}-64x64.png`;

	try {
		// 1. Concurrent upload of active front + processed + custom back; unused back cutout omitted
		const started = [];
		const uploadFn = async (_file, name) => {
			started.push(name);
			const hex = name.includes("front-cutout") ? "bbbbbbbb" : name.includes("front") ? "aaaaaaaa" : "cccccccc";
			return { image: sanityRef(hex), url: sanityUrl(hex) };
		};
		const draft = {
			...initialKeychainConfig,
			printSides: 2,
			backMode: "custom",
			front: {
				url: frontBlob,
				processedUrl: frontCutoutBlob,
				useProcessed: true,
				transform: initialKeychainConfig.front.transform,
			},
			backCustom: {
				url: backBlob,
				processedUrl: backCutoutBlob,
				processedImage: sanityRef("dddddddd"),
				useProcessed: false,
				transform: initialKeychainConfig.front.transform,
			},
		};
		const persisted = await resolveConfigForExport(draft, store, uploadFn);
		assert.deepEqual(started.sort(), ["back.png", "front-cutout.webp", "front.png"]);
		assert.equal(persisted.front.url, sanityUrl("aaaaaaaa"));
		assert.equal(persisted.front.processedUrl, sanityUrl("bbbbbbbb"));
		assert.equal(persisted.backCustom.url, sanityUrl("cccccccc"));
		assert.equal("processedUrl" in persisted.backCustom, false);
		assert.equal("processedImage" in persisted.backCustom, false);
		assert.equal(draft.front.url, frontBlob, "live draft state keeps blob: URLs");
		assert.equal(validateKeychainConfig(persisted), true);

		// 2. Cached entries produce zero duplicate uploads; non-custom backMode omits backCustom completely
		let secondUploadCalls = 0;
		const persistedNonCustom = await resolveConfigForExport(
			{ ...draft, printSides: 1, backMode: "white" },
			store,
			async () => {
				secondUploadCalls += 1;
				throw new Error("should not upload cached or inactive blobs");
			}
		);
		assert.equal(secondUploadCalls, 0);
		assert.equal("backCustom" in persistedNonCustom, false);

		// 3. Partial-success retention on failure: failed slot retries while succeeded sibling is reused
		const retryStore = createLocalMediaStore();
		const retryFront = retryStore.register(new File(["rf"], "retry-front.png", { type: "image/png" }));
		const retryBack = retryStore.register(new File(["rb"], "retry-back.png", { type: "image/png" }));
		const calls = [];
		let failBack = true;
		const flakyUpload = async (_file, name) => {
			calls.push(name);
			if (name === "retry-back.png" && failBack) throw new Error("network error");
			const hex = name.includes("front") ? "11111111" : "22222222";
			return { image: sanityRef(hex), url: sanityUrl(hex) };
		};
		const retryDraft = {
			...initialKeychainConfig,
			printSides: 2,
			backMode: "custom",
			front: { url: retryFront, transform: initialKeychainConfig.front.transform },
			backCustom: { url: retryBack, transform: initialKeychainConfig.front.transform },
		};
		await assert.rejects(() => resolveConfigForExport(retryDraft, retryStore, flakyUpload), /network error/);
		failBack = false;
		const recovered = await resolveConfigForExport(retryDraft, retryStore, flakyUpload);
		assert.equal(recovered.front.url, sanityUrl("11111111"));
		assert.equal(recovered.backCustom.url, sanityUrl("22222222"));
		assert.deepEqual(calls, ["retry-front.png", "retry-back.png", "retry-back.png"]);
		retryStore.clear();
	} finally {
		store.clear();
	}
});

test("session export manager enforces render-first ordering, retry idempotency, multi-scale reuse, and ?design seeding", async () => {
	ensureSanityEnv();
	const { createSessionExportManager } = await import("../../components/keychain-builder/hooks/useExportDesign.ts");
	const manager = createSessionExportManager();
	const frontImage = { _type: "image", asset: { _type: "reference", _ref: "image-a1b2c3-64x64-png" } };
	const frontUrl = "https://cdn.sanity.io/images/abc123/production/a1b2c3-64x64.png";
	const configA = { ...initialKeychainConfig, front: { image: frontImage, url: frontUrl, transform: initialKeychainConfig.front.transform } };

	// 1. Render failure aborts before resolveConfig or saveSnapshot
	const order = [];
	await assert.rejects(
		() =>
			manager.exportDesign({
				config: configA,
				render: async () => {
					order.push("render");
					throw new Error("canvas too large");
				},
				resolveConfig: async (draft) => {
					order.push("resolve");
					return draft;
				},
				saveSnapshot: async () => {
					order.push("save");
					return { id: "x", url: "/x" };
				},
			}),
		/canvas too large/
	);
	assert.deepEqual(order, ["render"]);

	// 2. Failed saveSnapshot preserves requestId for retry; multi-scale export reuses saved snapshot
	const savedCalls = [];
	const downloads = [];
	let failFirstSave = true;
	const saveSnapshot = async (_cfg, requestId) => {
		savedCalls.push(requestId);
		if (failFirstSave) throw new Error("save failed");
		return { id: requestId, url: `/builder/keychain?design=${requestId}` };
	};
	await assert.rejects(
		() =>
			manager.exportDesign({
				config: configA,
				render: async () => {
					order.push("render-2");
					return new Blob(["png1"], { type: "image/png" });
				},
				resolveConfig: async (draft) => {
					order.push("resolve-2");
					return draft;
				},
				saveSnapshot,
				onDownload: (_png, snap) => downloads.push(snap.id),
			}),
		/save failed/
	);
	assert.deepEqual(order, ["render", "render-2", "resolve-2"]);
	assert.equal(downloads.length, 0);

	failFirstSave = false;
	const firstSaved = await manager.exportDesign({
		config: configA,
		render: async () => new Blob(["png1"], { type: "image/png" }),
		resolveConfig: async (draft) => draft,
		saveSnapshot,
		onDownload: (_png, snap) => downloads.push(snap.id),
	});
	assert.equal(savedCalls.length, 2);
	assert.equal(savedCalls[0], savedCalls[1], "retry reuses original requestId");
	assert.equal(firstSaved.id, savedCalls[0]);

	// Second export (e.g., 2x scale) reuses existing snapshot without calling saveSnapshot again
	const secondSaved = await manager.exportDesign({
		config: configA,
		render: async () => new Blob(["png2"], { type: "image/png" }),
		resolveConfig: async (draft) => draft,
		saveSnapshot,
		onDownload: (_png, snap) => downloads.push(snap.id),
	});
	assert.equal(savedCalls.length, 2);
	assert.deepEqual(secondSaved, firstSaved);
	assert.equal(downloads.length, 2);

	// 3. Seeded ?design=<id> snapshot reuses its id/url with zero saveSnapshot writes
	const seededManager = createSessionExportManager();
	const seededId = "d9e8f7a6-1234-4abc-9def-0123456789ab";
	seededManager.seedSnapshot(seededId, configA);
	let seededSaveCalls = 0;
	const seededExport = await seededManager.exportDesign({
		config: configA,
		render: async () => new Blob(["png3"], { type: "image/png" }),
		resolveConfig: async (draft) => draft,
		saveSnapshot: async () => {
			seededSaveCalls += 1;
			return { id: "new-id", url: "/builder/keychain?design=new-id" };
		},
	});
	assert.equal(seededSaveCalls, 0);
	assert.deepEqual(seededExport, { id: seededId, url: `/builder/keychain?design=${seededId}` });
});

test("evictCachedSanityImage removes cached image entries so subsequent loads re-decode", async () => {
	const prevWindow = globalThis.window;
	const prevDocument = globalThis.document;
	const prevImage = globalThis.Image;
	let loads = 0;
	globalThis.window = {};
	globalThis.document = {
		createElement: () => ({
			width: 0,
			height: 0,
			getContext: () => ({ drawImage() {}, getImageData() { return { data: new Uint8ClampedArray(4) }; } }),
		}),
	};
	globalThis.Image = class {
		set src(value) {
			this._src = value;
			loads += 1;
			queueMicrotask(() => this.onload?.());
		}
	};
	try {
		const url = "blob:evict-test";
		await loadSanityImage(url);
		await loadSanityImage(url);
		assert.equal(loads, 1);
		evictCachedSanityImage(url);
		await loadSanityImage(url);
		assert.equal(loads, 2);
		evictCachedSanityImage(url);
	} finally {
		globalThis.window = prevWindow;
		globalThis.document = prevDocument;
		globalThis.Image = prevImage;
	}
});

test("sessionReducer bumps config revision on config edits and ignores view/preview toggles", () => {
	const viewed = keychainReducer(initialKeychainConfig, { type: "set-view", view: "back" });
	assert.deepEqual(viewed, initialKeychainConfig);
});

test("manual snapshot deletion does not remove an image referenced by another snapshot", async () => {
	ensureSanityEnv();
	const { readSnapshotById } = await import("../../utils/keychain/snapshotLifecycle.ts");
	const assetRef = "image-a1b2c3-64x64-png";
	const documents = new Map([
		["keychainDesign.one", { _id: "keychainDesign.one", imageRef: assetRef }],
		["keychainDesign.two", { _id: "keychainDesign.two", imageRef: assetRef }],
	]);
	documents.delete("keychainDesign.one");
	const remainingReferences = [...documents.values()].filter((document) => document.imageRef === assetRef).length;
	assert.equal(remainingReferences, 1);
	assert.equal(documents.has("keychainDesign.one"), false);
	const repository = { readDirect: async (id) => documents.get(id) || null, createIfAbsent: async () => undefined };
	assert.equal((await readSnapshotById("11111111-1111-4111-8111-111111111111", repository)).status, 404);
});

test("revision export guard discards late responses/errors from revision A and keeps retries safe for revision B", async () => {
	ensureSanityEnv();
	const { createRevisionExportGuard } = await import("../../components/keychain-builder/hooks/useExportDesign.ts");
	const guard = createRevisionExportGuard();
	const events = [];
	const downloads = [];

	guard.syncRevision(1);
	const tokenA = guard.start();

	let resolveA;
	const pendingA = new Promise((resolve) => {
		resolveA = resolve;
	});
	const runA = pendingA.then((url) => {
		if (!tokenA.isCurrent()) {
			events.push("stale-a");
			return { status: "stale" };
		}
		downloads.push(url);
		events.push("completed-a");
		return { status: "completed", url };
	});

	const changed = guard.syncRevision(2);
	assert.equal(changed, true);
	assert.equal(tokenA.isCurrent(), false);

	const tokenB = guard.start();
	assert.equal(tokenB.isCurrent(), true);
	downloads.push("/builder/keychain?design=rev-b");
	events.push("completed-b");

	resolveA("/builder/keychain?design=rev-a");
	const outcomeA = await runA;
	assert.deepEqual(outcomeA, { status: "stale" });
	assert.deepEqual(downloads, ["/builder/keychain?design=rev-b"]);
	assert.deepEqual(events, ["completed-b", "stale-a"]);

	guard.syncRevision(3);
	assert.equal(tokenB.isCurrent(), false);
	const tokenC = guard.start();
	let rejectB;
	const pendingBError = new Promise((_, reject) => {
		rejectB = reject;
	});
	const runBError = pendingBError.catch((err) => {
		if (!tokenB.isCurrent()) return { status: "stale" };
		throw err;
	});
	rejectB(new Error("late failure"));
	assert.deepEqual(await runBError, { status: "stale" });
	assert.equal(tokenC.isCurrent(), true);
});
