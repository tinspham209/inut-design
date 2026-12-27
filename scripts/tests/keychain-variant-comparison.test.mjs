import assert from "node:assert/strict";
import test from "node:test";
import { initialKeychainConfig } from "../../components/keychain-builder/hooks/useKeychainState.ts";
import {
	createLocalMediaStore,
	resolveConfigForExport,
	revokeUnusedLocalUrls,
} from "../../components/keychain-builder/image/deferredUpload.ts";
import {
	cloneKeychainConfig,
	collectReferencedBlobUrls,
	createInitialVariantState,
	createVariantBFromActive,
	deleteVariant,
	describeVariantDifferences,
	getOrphanedBlobUrls,
	getVariantLabel,
	hasTwoVariants,
	switchActiveVariant,
	updateActiveVariant,
} from "../../components/keychain-builder/image/variantComparison.ts";
import { createKeychainRequestFingerprint } from "../../utils/keychain/requestFingerprint.ts";
import { getDieCutGeometryCacheKey } from "../../components/keychain-builder/geometry/borderPolicy.ts";
import { isLatestGeometryRevision } from "../../components/keychain-builder/geometry/dieCut.ts";

function ensureSanityEnv() {
	process.env.NEXT_PUBLIC_SANITY_PROJECT_ID = "abc123";
	process.env.NEXT_PUBLIC_SANITY_DATASET = "production";
}

function installMockObjectUrls() {
	let counter = 0;
	const revoked = [];
	const origCreate = URL.createObjectURL;
	const origRevoke = URL.revokeObjectURL;
	URL.createObjectURL = () => `blob:mock-${++counter}`;
	URL.revokeObjectURL = (url) => revoked.push(url);
	return {
		revoked,
		restore() {
			URL.createObjectURL = origCreate;
			URL.revokeObjectURL = origRevoke;
		},
	};
}

test("cloneKeychainConfig deep-clones nested objects without cloning string URLs", () => {
	const base = {
		...initialKeychainConfig,
		shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
		cutBorderPx: 28,
		front: {
			url: "blob:front-1",
			processedUrl: "blob:front-cut-1",
			useProcessed: true,
			image: { _type: "image", asset: { _ref: "image-abc-100x100-png", _type: "reference" } },
			transform: { xMm: 2, yMm: -1, scale: 1.4, rotation: 90, flipX: true },
		},
		backCustom: {
			url: "blob:back-1",
			transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false },
		},
		backMode: "custom",
		printSides: 2,
		material: { thicknessMm: 4 },
	};

	const cloned = cloneKeychainConfig(base);
	assert.deepEqual(cloned, base);
	cloned.shape.paddingMm = 8;
	cloned.front.transform.rotation = 180;
	cloned.front.image.asset._ref = "changed";
	cloned.backCustom.transform.xMm = 9;
	cloned.material.thicknessMm = 5;

	assert.equal(base.shape.paddingMm, 5);
	assert.equal(base.front.transform.rotation, 90);
	assert.equal(base.front.image.asset._ref, "image-abc-100x100-png");
	assert.equal(base.backCustom.transform.xMm, 0);
	assert.equal(base.material.thicknessMm, 4);
	assert.equal(cloned.front.url, "blob:front-1");
});

test("A -> B cloning isolates config, transform, demo flag, and alphaKind across switches", () => {
	const initial = createInitialVariantState(
		{
			...initialKeychainConfig,
			ringId: "ring-01",
			shape: { type: "frame", frameId: "heart" },
			front: { url: "blob:shared-front", transform: { ...initialKeychainConfig.front.transform } },
		},
		false,
		"transparent"
	);
	assert.equal(initial.activeId, "A");
	assert.equal(hasTwoVariants(initial), false);
	assert.equal(getVariantLabel("A"), "Phương án A");
	assert.equal(getVariantLabel("B"), "Phương án B");

	// Guard: deleting or switching to missing B is a no-op
	assert.equal(switchActiveVariant(initial, "B"), initial);
	assert.equal(deleteVariant(initial, "A"), initial);

	const withB = createVariantBFromActive(initial);
	assert.equal(withB.activeId, "B");
	assert.equal(hasTwoVariants(withB), true);
	assert.deepEqual(withB.slots.B.config, withB.slots.A.config);
	assert.equal(withB.slots.B.frontAlphaKind, "transparent");

	const editedB = updateActiveVariant(withB, (slot) => ({
		...slot,
		isDemoSample: true,
		frontAlphaKind: "opaque",
		config: {
			...slot.config,
			acrylicId: "white",
			ringId: "ring-06",
			material: { thicknessMm: 5 },
			front: {
				...slot.config.front,
				transform: { ...slot.config.front.transform, scale: 1.5, rotation: 90 },
			},
		},
	}));

	assert.equal(editedB.slots.A.config.acrylicId, "clear");
	assert.equal(editedB.slots.A.config.ringId, "ring-01");
	assert.equal(editedB.slots.A.config.material.thicknessMm, 3);
	assert.equal(editedB.slots.A.isDemoSample, false);
	assert.equal(editedB.slots.A.frontAlphaKind, "transparent");
	assert.equal(editedB.slots.A.config.front.transform.scale, 1);

	assert.equal(editedB.slots.B.config.acrylicId, "white");
	assert.equal(editedB.slots.B.config.ringId, "ring-06");
	assert.equal(editedB.slots.B.config.material.thicknessMm, 5);
	assert.equal(editedB.slots.B.isDemoSample, true);
	assert.equal(editedB.slots.B.frontAlphaKind, "opaque");

	// Calling createVariantBFromActive when B exists switches to B without overwriting B
	const switchedA = switchActiveVariant(editedB, "A");
	assert.equal(switchedA.activeId, "A");
	const keepB = createVariantBFromActive(switchedA);
	assert.equal(keepB.activeId, "B");
	assert.equal(keepB.slots.B.config.acrylicId, "white");
});

test("reference-safe blob release keeps shared URLs alive when replacing or deleting A while B references them", () => {
	const mock = installMockObjectUrls();
	try {
		const store = createLocalMediaStore();
		const sharedFrontUrl = store.register(new Blob(["front"], { type: "image/png" }), "front.png");
		const onlyAUrl = store.register(new Blob(["only-a"], { type: "image/png" }), "only-a.png");

		let state = createInitialVariantState({
			...initialKeychainConfig,
			front: { url: sharedFrontUrl, transform: { ...initialKeychainConfig.front.transform } },
		});
		state = createVariantBFromActive(state);
		// Switch back to A and add a custom back image unique to A
		state = switchActiveVariant(state, "A");
		state = updateActiveVariant(state, (slot) => ({
			...slot,
			config: {
				...slot.config,
				backMode: "custom",
				printSides: 2,
				backCustom: { url: onlyAUrl, transform: { ...initialKeychainConfig.front.transform } },
			},
		}));

		assert.deepEqual([...collectReferencedBlobUrls(state)].sort(), [onlyAUrl, sharedFrontUrl].sort());

		// Deleting A must revoke onlyAUrl and MUST preserve sharedFrontUrl for surviving B (promoted to A)
		const afterDeleteA = deleteVariant(state, "A");
		assert.equal(afterDeleteA.activeId, "A");
		assert.equal(hasTwoVariants(afterDeleteA), false);
		assert.equal(afterDeleteA.slots.A.config.front.url, sharedFrontUrl);

		const orphaned = getOrphanedBlobUrls(state, afterDeleteA);
		assert.deepEqual(orphaned, [onlyAUrl]);

		const revoked = revokeUnusedLocalUrls(
			store,
			[sharedFrontUrl, onlyAUrl, onlyAUrl],
			collectReferencedBlobUrls(afterDeleteA)
		);
		assert.deepEqual(revoked, [onlyAUrl]);
		assert.equal(store.has(onlyAUrl), false);
		assert.equal(store.has(sharedFrontUrl), true);
		assert.deepEqual(mock.revoked, [onlyAUrl]);
	} finally {
		mock.restore();
	}
});

test("export resolves and uploads only the active variant while preserving canonical fingerprints and upload dedup", async () => {
	const mock = installMockObjectUrls();
	try {
		ensureSanityEnv();
		const { toSnapshotConfig } = await import("../../utils/keychain/snapshotConfig.ts");
		const store = createLocalMediaStore();
		const urlA = store.register(new Blob(["a"], { type: "image/png" }), "a.png");
		const urlB = store.register(new Blob(["b"], { type: "image/png" }), "b.png");

		let state = createInitialVariantState({
			...initialKeychainConfig,
			front: { url: urlA, transform: { ...initialKeychainConfig.front.transform } },
		});
		state = createVariantBFromActive(state);
		state = updateActiveVariant(state, (slot) => ({
			...slot,
			config: {
				...slot.config,
				ringId: "ring-06",
				acrylicId: "blue",
				backMode: "material",
				printSides: 1,
				front: { url: urlB, transform: { ...initialKeychainConfig.front.transform } },
			},
		}));

		const uploadedFiles = [];
		const fakeUpload = async (file) => {
			uploadedFiles.push(file.name);
			const id = file.name.startsWith("a") ? "a1b2c3" : "d4e5f6";
			return {
				image: { _type: "image", asset: { _ref: `image-${id}-100x100-png`, _type: "reference" } },
				url: `https://cdn.sanity.io/images/abc123/production/${id}-100x100.png`,
			};
		};

		// Exporting active Variant B uploads ONLY b.png (0 uploads for A's a.png)
		const resolvedB = await resolveConfigForExport(state.slots.B.config, store, fakeUpload);
		assert.deepEqual(uploadedFiles, ["b.png"]);
		assert.equal(store.get(urlA)?.uploaded, undefined);
		assert.ok(store.get(urlB)?.uploaded);

		// Snapshot payload contains strictly canonical KeychainConfig v1 keys (no variant metadata)
		const snapshotB = toSnapshotConfig(resolvedB);
		assert.equal(snapshotB.version, 1);
		assert.equal("variants" in snapshotB, false);
		assert.equal("variantId" in snapshotB, false);
		assert.equal("activeId" in snapshotB, false);

		// Re-exporting identical config deduplicates upload and produces identical canonical fingerprint
		const fp1 = createKeychainRequestFingerprint(snapshotB);
		const resolvedB2 = await resolveConfigForExport(state.slots.B.config, store, fakeUpload);
		const fp2 = createKeychainRequestFingerprint(toSnapshotConfig(resolvedB2));
		assert.deepEqual(uploadedFiles, ["b.png"]);
		assert.equal(fp1, fp2);
	} finally {
		mock.restore();
	}
});

test("describeVariantDifferences reports plain Vietnamese diffs and handles identical variants", () => {
	const base = createInitialVariantState({
		...initialKeychainConfig,
		ringId: "ring-01",
		shape: { type: "frame", frameId: "heart" },
		front: { url: "blob:same", transform: { ...initialKeychainConfig.front.transform } },
	});
	const withB = createVariantBFromActive(base);
	assert.deepEqual(describeVariantDifferences(withB.slots.A, withB.slots.B), []);

	const changed = updateActiveVariant(withB, (slot) => ({
		...slot,
		config: {
			...slot.config,
			shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
			cutBorderPx: 30,
			ringId: "ring-06",
			acrylicId: "white",
			material: { thicknessMm: 5 },
			sizeCm: 8,
			backMode: "material",
			printSides: 1,
			front: {
				...slot.config.front,
				transform: { ...slot.config.front.transform, scale: 1.25, rotation: 90 },
			},
		},
	}));
	const diffs = describeVariantDifferences(changed.slots.A, changed.slots.B);
	assert.deepEqual(
		diffs.map((item) => item.id),
		["shape", "ring", "acrylic", "thickness", "size", "backMode", "artwork"]
	);
	assert.match(diffs.find((d) => d.id === "shape").valueB, /Cắt theo ảnh/);
	assert.equal(diffs.find((d) => d.id === "ring").valueB, "Móc 6");
	assert.equal(diffs.find((d) => d.id === "acrylic").valueB, "Trắng");
	assert.equal(diffs.find((d) => d.id === "thickness").valueB, "5 mm");
	assert.equal(diffs.find((d) => d.id === "size").valueB, "8 cm");
	assert.equal(diffs.find((d) => d.id === "backMode").valueB, "Màu mica đặc");
	assert.match(diffs.find((d) => d.id === "artwork").valueB, /tỉ lệ 125%.*xoay 90°/);
});

test("same-source A/B die-cut orientations stay isolated in comparison cache and stale worker replies are discarded", () => {
	const sharedFrontUrl = "blob:shared-noodle";
	const baseDieCut = {
		...initialKeychainConfig,
		shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
		cutBorderPx: 20,
		front: {
			url: sharedFrontUrl,
			transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false },
		},
	};
	let state = createInitialVariantState(baseDieCut, false, "transparent");
	state = createVariantBFromActive(state);

	// Rotate A by 90°, flip B horizontally — same source URL!
	state = switchActiveVariant(state, "A");
	state = updateActiveVariant(state, (slot) => ({
		...slot,
		config: {
			...slot.config,
			front: { ...slot.config.front, transform: { ...slot.config.front.transform, rotation: 90 } },
		},
	}));
	state = switchActiveVariant(state, "B");
	state = updateActiveVariant(state, (slot) => ({
		...slot,
		config: {
			...slot.config,
			front: { ...slot.config.front, transform: { ...slot.config.front.transform, flipX: true } },
		},
	}));

	const keyA = getDieCutGeometryCacheKey(state.slots.A.config);
	const keyB = getDieCutGeometryCacheKey(state.slots.B.config);
	assert.notEqual(keyA, keyB, "same-source A (90°) and B (flipX) must produce distinct cache keys");

	// Non-die-cut camera/view changes do not change the cache key
	assert.equal(getDieCutGeometryCacheKey(state.slots.A.config), keyA);

	// Stale worker replies from earlier revision are discarded when user rapidly switches A <-> B
	const currentRevision = 12;
	assert.equal(isLatestGeometryRevision(10, currentRevision), false);
	assert.equal(isLatestGeometryRevision(11, currentRevision), false);
	assert.equal(isLatestGeometryRevision(12, currentRevision), true);
});


test("2.3 variant-local preCropFront survives A/B clone, switch, delete A, and protects retained blobs while releasing orphans", () => {
	const mock = installMockObjectUrls();
	try {
		const store = createLocalMediaStore();
		const sheetUrl = store.register(new Blob(["sheet"], { type: "image/png" }), "sheet.png");
		const cropBUrl = store.register(new Blob(["crop-b"], { type: "image/png" }), "crop-b.png");
		const replacementUrl = store.register(new Blob(["new"], { type: "image/png" }), "new.png");

		// Start with Variant A using original uncropped sheet, then clone to Variant B
		let state = createInitialVariantState(
			{
				...initialKeychainConfig,
				shape: { type: "die-cut", paddingMm: 2, smoothness: 4 },
				front: { url: sheetUrl, transform: { ...initialKeychainConfig.front.transform } },
			},
			false,
			"transparent"
		);
		state = createVariantBFromActive(state);
		assert.equal(state.activeId, "B");

		// Crop Variant B: B gets cropBUrl and retains sheetUrl in preCropFront; A stays uncropped
		const beforeCrop = state;
		state = updateActiveVariant(state, (slot) => ({
			...slot,
			preCropFront: {
				face: { ...slot.config.front, transform: { ...slot.config.front.transform } },
				alphaKind: slot.frontAlphaKind,
			},
			config: {
				...slot.config,
				front: { url: cropBUrl, transform: { ...slot.config.front.transform } },
			},
		}));
		assert.equal(state.slots.A.config.front.url, sheetUrl);
		assert.equal(state.slots.A.preCropFront, undefined);
		assert.equal(state.slots.B.config.front.url, cropBUrl);
		assert.equal(state.slots.B.preCropFront?.face.url, sheetUrl);
		assert.deepEqual(getOrphanedBlobUrls(beforeCrop, state), []);

		// Switch A <-> B preserves each variant's preCropFront independently
		state = switchActiveVariant(state, "A");
		assert.equal(state.slots.A.preCropFront, undefined);
		state = switchActiveVariant(state, "B");
		assert.equal(state.slots.B.preCropFront?.face.url, sheetUrl);

		// Delete Variant A: B becomes A and STILL retains sheetUrl in preCropFront!
		const beforeDeleteA = state;
		const afterDeleteA = deleteVariant(state, "A");
		assert.equal(afterDeleteA.slots.A.config.front.url, cropBUrl);
		assert.equal(afterDeleteA.slots.A.preCropFront?.face.url, sheetUrl);
		const orphanedAfterDeleteA = getOrphanedBlobUrls(beforeDeleteA, afterDeleteA);
		assert.deepEqual(orphanedAfterDeleteA, []);
		revokeUnusedLocalUrls(store, orphanedAfterDeleteA, collectReferencedBlobUrls(afterDeleteA));
		assert.equal(store.has(sheetUrl), true, "retained preCropFront blob must survive deleting A");
		assert.equal(store.has(cropBUrl), true);

		// Replace front image on surviving slot A: clears preCropFront and releases both cropBUrl and sheetUrl
		const afterReplace = updateActiveVariant(afterDeleteA, (slot) => ({
			...slot,
			preCropFront: undefined,
			config: {
				...slot.config,
				front: { url: replacementUrl, transform: { ...slot.config.front.transform } },
			},
		}));
		const orphanedAfterReplace = getOrphanedBlobUrls(afterDeleteA, afterReplace);
		assert.deepEqual(new Set(orphanedAfterReplace), new Set([sheetUrl, cropBUrl]));
		revokeUnusedLocalUrls(store, orphanedAfterReplace, collectReferencedBlobUrls(afterReplace));
		assert.equal(store.has(sheetUrl), false);
		assert.equal(store.has(cropBUrl), false);
		assert.equal(store.has(replacementUrl), true);

		// Unmount / reset releases remaining URLs cleanly
		store.clear();
		assert.equal(store.has(replacementUrl), false);
	} finally {
		mock.restore();
	}
});
