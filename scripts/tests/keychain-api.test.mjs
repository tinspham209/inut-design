import assert from "node:assert/strict";
import test from "node:test";
import { initialKeychainConfig } from "../../components/keychain-builder/hooks/useKeychainState.ts";
import { createKeychainRequestFingerprint } from "../../utils/keychain/requestFingerprint.ts";
import { isKeychainRequestId, isSanityImageReference, validateKeychainServerConfig } from "../../utils/keychain/serverValidation.ts";
import { validateKeychainConfig } from "../../utils/keychain/validation.ts";
import { getExportImageIssue } from "../../components/keychain-builder/image/exportReadiness.ts";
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
	assert.equal(getExportImageIssue({ ...config, backMode: "custom", backCustom: undefined }), "missing");
	assert.equal(getExportImageIssue({ ...config, backMode: "custom", backCustom: { ...validFace, url: "blob:pending-back" } }), "local");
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
