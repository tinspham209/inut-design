import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT } from "@/data/keychain/workshopProfiles";
import {
	DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT,
	PENDING_PHYSICAL_DEVICES_DEFAULT,
	PRODUCTION_ROLLOUT_ENV_KEY,
	WORKSHOP_BLOCKER_IDS,
	evaluateProductionRolloutGate,
	evaluateVariantRolloutEligibility,
	groupWorkshopBlockers,
	resolveProductionRolloutMode,
	validateBlockerEvidence,
} from "@/data/keychain/workshopRollout";
import { PILOT_DIALOG_PALETTE } from "@/components/keychain-builder/pilot/InternalPilotExportDialog";
import { verifyPilotZipArchive } from "@/components/keychain-builder/pilot/buildPilotPackage";
import { buildCutlineSvg } from "@/components/keychain-builder/pilot/cutlineSvg";
import { buildPilotManifestV1, buildPilotReadmeVi } from "@/components/keychain-builder/pilot/manifest";
import { buildWhiteMaskRgba, injectPngPhysChunk } from "@/components/keychain-builder/pilot/printLayers";
import { computeSha256Hex } from "@/components/keychain-builder/pilot/sha256";
import { createStoreZip } from "@/components/keychain-builder/pilot/zipCodec";
import { deflateSync } from "node:zlib";

const ROOT = process.cwd();

/**
 * TEST-ONLY synthetic approved fixture.
 * Strictly isolated inside this unit test file — NEVER imported or promoted into runtime code.
 */
function buildTestOnlyApprovedFixture() {
	const evidence = {
		verifiedAtIso: "2026-12-24T09:00:00Z",
		operatorSignOff: "Nguyen Van A (Xưởng trưởng - test fixture)",
		ownerSignOff: "Tran Thi B (Chủ xưởng - test fixture)",
		softwareAndVersion: "LightBurn 1.7.0 / UV RIP 4.2",
		measurementSummary: "Thước cặp 3.02 mm, lỗ Ø4.02 mm, khớp đăng ký <= 0.1 mm",
		evidenceRef: "INTERNAL-LOG-2026-12-24-FIXTURE-01",
	};

	return {
		...DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT,
		id: "test-only-approved-fixture",
		revision: "fixture-v1",
		approval: "approved",
		unresolvedBlockers: [],
		blockers: DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT.blockers.map((b) => ({
			...b,
			status: "verified",
			evidence,
		})),
		approvedVariants: {
			acrylicIds: ["clear"],
			thicknessMm: [3],
			shapeTypes: ["frame"],
			frameIds: ["heart"],
			ringIds: ["ring-01"],
			backModes: ["white"],
			sizeRangeMm: { min: 40, max: 60 },
			requiresApprovedCatalogEntries: true,
		},
		pendingPhysicalDevices: [],
	};
}

function makeSampleConfig(overrides = {}) {
	return {
		version: 1,
		acrylicId: "clear",
		material: { thicknessMm: 3 },
		shape: { type: "frame", frameId: "heart" },
		sizeCm: 5,
		cutBorderPx: 20,
		ringId: "ring-01",
		backMode: "white",
		front: {
			url: "blob:local/front",
			naturalWidth: 1000,
			naturalHeight: 1000,
			transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false },
		},
		...overrides,
	};
}

function luminance(hex) {
	const clean = hex.replace("#", "");
	const r = parseInt(clean.slice(0, 2), 16) / 255;
	const g = parseInt(clean.slice(2, 4), 16) / 255;
	const b = parseInt(clean.slice(4, 6), 16) / 255;
	const toLin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
	return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function contrastRatio(hexA, hexB) {
	const la = luminance(hexA);
	const lb = luminance(hexB);
	const lighter = Math.max(la, lb);
	const darker = Math.min(la, lb);
	return (lighter + 0.05) / (darker + 0.05);
}

test("1.1 shipped draft profile stays locked at unapproved-draft with 0/13 B01-B13 pending and zero pilot imports", () => {
	assert.equal(DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT.approval, "unapproved-draft");
	assert.equal(DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT.unresolvedBlockers.length, 13);

	assert.equal(DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT.approval, "unapproved-draft");
	assert.equal(DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT.unresolvedBlockers.length, 13);
	assert.equal(DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT.blockers.length, 13);
	assert.deepEqual(
		DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT.blockers.map((b) => b.id),
		[...WORKSHOP_BLOCKER_IDS],
	);
	for (const b of DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT.blockers) {
		assert.equal(b.status, "pending");
		assert.equal(b.evidence, null);
	}
	assert.deepEqual(DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT.approvedVariants.acrylicIds, []);
	assert.deepEqual(DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT.approvedVariants.frameIds, []);
	assert.equal(DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT.approvedVariants.sizeRangeMm, null);
	assert.deepEqual(
		DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT.pendingPhysicalDevices,
		[...PENDING_PHYSICAL_DEVICES_DEFAULT],
	);

	// Verify workshopRollout.ts has zero imports from components/keychain-builder/pilot/*
	const source = fs.readFileSync(path.join(ROOT, "data/keychain/workshopRollout.ts"), "utf8");
	assert.equal(source.includes("components/keychain-builder/pilot"), false);
	assert.equal(source.includes("../components/keychain-builder/pilot"), false);

	// Verify 4 groups cover all 13 blockers with no duplicates
	const groups = groupWorkshopBlockers(DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT.blockers);
	assert.equal(groups.length, 4);
	const groupedIds = groups.flatMap((g) => g.items.map((i) => i.id)).sort();
	assert.deepEqual(groupedIds, [...WORKSHOP_BLOCKER_IDS].sort());
});

test("1.1 resolveProductionRolloutMode handles unset, valid modes, and fails closed on unknown values", () => {
	assert.deepEqual(resolveProductionRolloutMode({}), {
		configuredMode: "internal-pilot",
		rawValue: null,
		invalidEnvFallback: false,
		isDefaultUnset: true,
	});
	assert.deepEqual(resolveProductionRolloutMode({ [PRODUCTION_ROLLOUT_ENV_KEY]: "   " }), {
		configuredMode: "internal-pilot",
		rawValue: null,
		invalidEnvFallback: false,
		isDefaultUnset: true,
	});
	assert.equal(
		resolveProductionRolloutMode({ [PRODUCTION_ROLLOUT_ENV_KEY]: "off" }).configuredMode,
		"off",
	);
	assert.equal(
		resolveProductionRolloutMode({ [PRODUCTION_ROLLOUT_ENV_KEY]: "internal-pilot" }).configuredMode,
		"internal-pilot",
	);
	assert.equal(
		resolveProductionRolloutMode({ [PRODUCTION_ROLLOUT_ENV_KEY]: "approved-profile" }).configuredMode,
		"approved-profile",
	);

	for (const bad of ["true", "prod", "production", "INTERNAL-PILOT", "bypass", "1"]) {
		const res = resolveProductionRolloutMode({ [PRODUCTION_ROLLOUT_ENV_KEY]: bad });
		assert.equal(res.configuredMode, "off");
		assert.equal(res.invalidEnvFallback, true);
		assert.equal(res.rawValue, bad);
	}
});

test("1.1 validateBlockerEvidence rejects blank, invalid ISO, placeholder, PII, and public URLs", () => {
	const valid = {
		verifiedAtIso: "2026-12-24T09:00:00Z",
		operatorSignOff: "Ky thuat vien Minh",
		ownerSignOff: "Chu xuong Tin",
		softwareAndVersion: "LightBurn 1.7.0",
		measurementSummary: "Do thuoc cap 3.01 mm, lo Ø4.00 mm",
		evidenceRef: "BIEN-BAN-2026-12-24-01",
	};
	assert.equal(validateBlockerEvidence(valid).ok, true);

	assert.equal(validateBlockerEvidence(null).ok, false);
	assert.equal(validateBlockerEvidence({ ...valid, verifiedAtIso: "not-a-date" }).ok, false);
	assert.equal(validateBlockerEvidence({ ...valid, operatorSignOff: " " }).ok, false);
	assert.equal(validateBlockerEvidence({ ...valid, ownerSignOff: "TBD" }).ok, false);
	assert.equal(validateBlockerEvidence({ ...valid, softwareAndVersion: "mock RIP" }).ok, false);
	assert.equal(validateBlockerEvidence({ ...valid, measurementSummary: "TODO measure" }).ok, false);
	assert.equal(validateBlockerEvidence({ ...valid, evidenceRef: "https://example.com/file" }).ok, false);
	assert.equal(validateBlockerEvidence({ ...valid, evidenceRef: "cdn.sanity.io/images/abc" }).ok, false);
	assert.equal(validateBlockerEvidence({ ...valid, operatorSignOff: "user@inut.vn" }).ok, false);
	assert.equal(validateBlockerEvidence({ ...valid, evidenceRef: "call 0901234567" }).ok, false);
	assert.equal(validateBlockerEvidence({ ...valid, evidenceRef: "call 028 3812 3456" }).ok, false);
	assert.equal(validateBlockerEvidence({ ...valid, evidenceRef: "024-3812-3456" }).ok, false);
	assert.equal(validateBlockerEvidence({ ...valid, evidenceRef: "02838123456" }).ok, false);
	assert.equal(validateBlockerEvidence({ ...valid, evidenceRef: "?design=secret123" }).ok, false);
});

test("1.1 evaluateProductionRolloutGate fails closed on draft, misconfigured env, missing/duplicate/invalid blockers, and kill-switch off", () => {
	// Default unset -> internal-pilot, READY_FOR_PHYSICAL_FACTORY_SIGN_OFF, production locked
	const unsetGate = evaluateProductionRolloutGate({ env: {} });
	assert.equal(unsetGate.configuredMode, "internal-pilot");
	assert.equal(unsetGate.effectiveMode, "internal-pilot");
	assert.equal(unsetGate.state, "READY_FOR_PHYSICAL_FACTORY_SIGN_OFF");
	assert.equal(unsetGate.pilotUiAllowed, true);
	assert.equal(unsetGate.productionExportAllowed, false);
	assert.equal(unsetGate.verifiedBlockerCount, 0);
	assert.equal(unsetGate.misconfiguredEnvFallback, false);

	// Kill-switch off -> hides pilot too
	const offGate = evaluateProductionRolloutGate({
		env: { [PRODUCTION_ROLLOUT_ENV_KEY]: "off" },
	});
	assert.equal(offGate.state, "DISABLED_OFF");
	assert.equal(offGate.effectiveMode, "off");
	assert.equal(offGate.pilotUiAllowed, false);
	assert.equal(offGate.productionExportAllowed, false);

	// Unknown env -> fail-closed off
	const badEnvGate = evaluateProductionRolloutGate({
		env: { [PRODUCTION_ROLLOUT_ENV_KEY]: "force-prod" },
	});
	assert.equal(badEnvGate.state, "DISABLED_OFF");
	assert.equal(badEnvGate.invalidEnvFallback, true);
	assert.equal(badEnvGate.pilotUiAllowed, false);
	assert.equal(badEnvGate.productionExportAllowed, false);

	// Misconfigured approved-profile against draft -> LOCKED_PENDING_FACTORY_SIGN_OFF
	const misconfigured = evaluateProductionRolloutGate({
		profile: DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT,
		env: { [PRODUCTION_ROLLOUT_ENV_KEY]: "approved-profile" },
	});
	assert.equal(misconfigured.state, "LOCKED_PENDING_FACTORY_SIGN_OFF");
	assert.equal(misconfigured.effectiveMode, "internal-pilot-locked");
	assert.equal(misconfigured.misconfiguredEnvFallback, true);
	assert.equal(misconfigured.productionExportAllowed, false);
	assert.equal(misconfigured.blockedBy.length, 13);

	// Missing one blocker even when approval === "approved"
	const missingFixture = buildTestOnlyApprovedFixture();
	missingFixture.blockers = missingFixture.blockers.slice(0, 12);
	const missingGate = evaluateProductionRolloutGate({
		profile: missingFixture,
		env: { [PRODUCTION_ROLLOUT_ENV_KEY]: "approved-profile" },
	});
	assert.equal(missingGate.productionExportAllowed, false);
	assert.deepEqual(missingGate.missingBlockerIds, ["B13"]);

	// Duplicate blocker ID
	const dupFixture = buildTestOnlyApprovedFixture();
	dupFixture.blockers = [...dupFixture.blockers, dupFixture.blockers[0]];
	const dupGate = evaluateProductionRolloutGate({
		profile: dupFixture,
		env: { [PRODUCTION_ROLLOUT_ENV_KEY]: "approved-profile" },
	});
	assert.equal(dupGate.productionExportAllowed, false);
	assert.deepEqual(dupGate.duplicateBlockerIds, ["B01"]);

	// Invalid/placeholder evidence on one blocker
	const badEvFixture = buildTestOnlyApprovedFixture();
	badEvFixture.blockers = badEvFixture.blockers.map((b) =>
		b.id === "B06" ? { ...b, evidence: { ...b.evidence, measurementSummary: "pending" } } : b,
	);
	const badEvGate = evaluateProductionRolloutGate({
		profile: badEvFixture,
		env: { [PRODUCTION_ROLLOUT_ENV_KEY]: "approved-profile" },
	});
	assert.equal(badEvGate.productionExportAllowed, false);
	assert.deepEqual(badEvGate.invalidEvidenceBlockers, ["B06"]);

	// Non-empty unresolvedBlockers
	const unresolvedFixture = buildTestOnlyApprovedFixture();
	unresolvedFixture.unresolvedBlockers = ["B12"];
	const unresolvedGate = evaluateProductionRolloutGate({
		profile: unresolvedFixture,
		env: { [PRODUCTION_ROLLOUT_ENV_KEY]: "approved-profile" },
	});
	assert.equal(unresolvedGate.productionExportAllowed, false);
	assert.equal(unresolvedGate.state, "LOCKED_PENDING_FACTORY_SIGN_OFF");
});

test("1.1 isolated test-only positive-path enables approved variant only and downgrades others to proof-only", () => {
	const fixture = buildTestOnlyApprovedFixture();
	const gate = evaluateProductionRolloutGate({
		profile: fixture,
		env: { [PRODUCTION_ROLLOUT_ENV_KEY]: "approved-profile" },
	});
	assert.equal(gate.state, "APPROVED_PROFILE_ACTIVE");
	assert.equal(gate.productionExportAllowed, true);
	assert.equal(gate.verifiedBlockerCount, 13);

	const okVariant = evaluateVariantRolloutEligibility({
		gate,
		profile: fixture,
		config: makeSampleConfig(),
		catalogApproval: "approved",
	});
	assert.equal(okVariant.productionAllowed, true);
	assert.equal(okVariant.fallbackMode, "approved-production");

	// Unapproved catalog demo entry -> proof-only
	const demoVariant = evaluateVariantRolloutEligibility({
		gate,
		profile: fixture,
		config: makeSampleConfig(),
		catalogApproval: "unapproved-demo",
	});
	assert.equal(demoVariant.productionAllowed, false);
	assert.equal(demoVariant.fallbackMode, "proof-only");

	// Out-of-scope ring / frame / size / thickness -> proof-only
	const outOfScope = evaluateVariantRolloutEligibility({
		gate,
		profile: fixture,
		config: makeSampleConfig({
			ringId: "ring-06",
			sizeCm: 8,
			material: { thicknessMm: 5 },
		}),
		catalogApproval: "approved",
	});
	assert.equal(outOfScope.productionAllowed, false);
	assert.equal(outOfScope.fallbackMode, "proof-only");
	assert.ok(outOfScope.reasonsVi.length >= 3);
});

test("2.1 readme branches on whiteMaskFrontMode, artwork-alpha uses eligibleAreaMask denominator, and verifyPilotZipArchive rejects duplicate manifest paths & tampered rolloutGate", async () => {
	// Low #1: readme.txt wording by whiteMaskFrontMode
	const commonReadme = {
		designRef: "INUT-REF-01",
		revisions: {
			designRevision: 1,
			geometryRevision: 1,
			activeVariantId: "A",
			geometryAlgorithmRevision: "frame-svg-normalized-v1",
		},
		widthMm: 50,
		heightMm: 50,
		holeDiameterMm: 4,
		pixelWidth: 591,
		pixelHeight: 591,
		outputDpi: 300,
		effectiveBackMode: "white",
		frontDpiLabel: "300 DPI",
		warnings: [],
		filePaths: ["cut/cutline.svg", "print/front.png", "print/white-mask.png", "preview/proof.png", "manifest.json", "readme.txt"],
		blockers: DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT.unresolvedBlockers,
	};
	const solidReadme = buildPilotReadmeVi({
		...commonReadme,
		whiteMaskFrontMode: "solid-fill-backing-draft",
	});
	assert.equal(solidReadme.includes("phủ kín toàn bộ biên cắt trừ lỗ Ø4 mm"), true);
	assert.equal(solidReadme.includes("ngưỡng alpha 16"), false);

	const alphaReadme = buildPilotReadmeVi({
		...commonReadme,
		effectiveBackMode: "custom",
		whiteMaskFrontMode: "artwork-alpha",
	});
	assert.equal(alphaReadme.includes("ngưỡng alpha 16"), true);

	// Low #3: eligibleAreaMask changes artwork-alpha denominator to silhouette minus hole without changing pixels
	const width = 4;
	const height = 4;
	const rgba = new Uint8ClampedArray(width * height * 4);
	// 4 opaque pixels inside top-left 2x2
	for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
		const off = (y * width + x) * 4;
		rgba[off] = 255;
		rgba[off + 1] = 100;
		rgba[off + 2] = 0;
		rgba[off + 3] = 255;
	}
	const eligibleMask = new Uint8Array(width * height);
	// 8 silhouette pixels covering rows 0 and 1
	for (let i = 0; i < 8; i += 1) eligibleMask[i] = 1;
	const holePx = { cx: 3.5, cy: 3.5, radiusPx: 0.1 }; // outside top 2 rows
	const withoutMask = buildWhiteMaskRgba(rgba, width, height, holePx, 16, 249, "artwork-alpha");
	const withMask = buildWhiteMaskRgba(rgba, width, height, holePx, 16, 249, "artwork-alpha", eligibleMask);
	assert.equal(withMask.stats.coveredPixelCount, withoutMask.stats.coveredPixelCount);
	assert.deepEqual(Array.from(withMask.rgba), Array.from(withoutMask.rgba));
	assert.equal(withMask.stats.coveragePercent, 50); // 4 / 8 silhouette pixels
	assert.equal(withoutMask.stats.coveragePercent, 26.7); // 4 / 15 (16 - 1 hole pixel)

	// Low #2 & additive rolloutGate consistency inside verifyPilotZipArchive
	function makeTestPng(w, h, dpi = 300) {
		const crcTable = new Uint32Array(256);
		for (let n = 0; n < 256; n += 1) {
			let c = n;
			for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
			crcTable[n] = c >>> 0;
		}
		const crc32 = (buf) => {
			let c = 0xffffffff;
			for (let i = 0; i < buf.length; i += 1) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
			return (c ^ 0xffffffff) >>> 0;
		};
		const chunk = (type, data) => {
			const len = Buffer.alloc(4);
			len.writeUInt32BE(data.length, 0);
			const t = Buffer.from(type, "ascii");
			const crcBuf = Buffer.alloc(4);
			crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
			return Buffer.concat([len, t, data, crcBuf]);
		};
		const ihdr = Buffer.alloc(13);
		ihdr.writeUInt32BE(w, 0);
		ihdr.writeUInt32BE(h, 4);
		ihdr[8] = 8; // bit depth
		ihdr[9] = 6; // RGBA
		const raw = Buffer.alloc(h * (1 + w * 4));
		const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
		const png = new Uint8Array(
			Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]),
		);
		return dpi ? injectPngPhysChunk(png, dpi) : png;
	}

	const frame = {
		viewBox: [0, 0, 50, 50],
		cutPath: "M 0 0 H 50 V 50 H 0 Z",
		printPath: "M 2 2 H 48 V 48 H 2 Z",
		hole: { cx: 25, cy: 6, radiusMm: 2 },
	};
	const cutline = buildCutlineSvg(frame, 5);
	const pxW = Math.round((cutline.widthMm * 300) / 25.4);
	const pxH = Math.round((cutline.heightMm * 300) / 25.4);
	const printPng = makeTestPng(pxW, pxH, 300);
	const proofPng = makeTestPng(1600, 1080, 0);
	const svgBytes = new TextEncoder().encode(cutline.svg);
	const readmeBytes = new TextEncoder().encode(solidReadme);

	const payload = [
		{ path: "cut/cutline.svg", role: "cut-vector", mimeType: "image/svg+xml", bytes: svgBytes },
		{ path: "preview/proof.png", role: "reference-proof", mimeType: "image/png", bytes: proofPng },
		{ path: "print/front.png", role: "print-front", mimeType: "image/png", bytes: printPng },
		{ path: "print/white-mask.png", role: "white-mask-front", mimeType: "image/png", bytes: printPng },
		{ path: "readme.txt", role: "readme", mimeType: "text/plain; charset=utf-8", bytes: readmeBytes },
	];
	const files = [];
	for (const p of payload) {
		files.push({
			role: p.role,
			path: p.path,
			mimeType: p.mimeType,
			bytes: p.bytes.length,
			sha256: await computeSha256Hex(p.bytes),
		});
	}
	const baseManifest = buildPilotManifestV1({
		snapshot: {
			guard: { requestId: 1, designRevision: 1, geometryRevision: 1, activeVariantId: "A" },
			config: makeSampleConfig(),
			frame,
			activeView: "front",
			isDemoSample: false,
			dimensions: null,
			frontDpi: null,
			backDpi: null,
			whiteMask: null,
			preflight: null,
			profile: DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
		},
		eligibility: { eligible: true, hardBlocks: [], warnings: [], infos: [], allIssues: [], plannedFiles: [], summaryVi: "ok" },
		cutline,
		raster: { outputDpi: 300, pixelWidth: pxW, pixelHeight: pxH, pixelsPerMeter: 11811 },
		whiteMaskFrontStats: {
			mode: "solid-fill-backing-draft",
			alphaThreshold: 16,
			holeExcluded: true,
			colorSpace: "rgba-white-on-transparent",
			coveredPixelCount: 100,
			opaqueWhitePixelCount: 0,
			semiTransparentPixelCount: 0,
			coveragePercent: 90,
			holeArtCollision: false,
			holeCollisionPixelCount: 0,
			noteVi: "draft",
		},
		whiteMaskBackStats: null,
		files,
		generatedAtIso: "2026-12-24T09:00:00Z",
	});

	assert.equal(baseManifest.schemaVersion, 1);
	assert.equal(baseManifest.rolloutGate?.productionExportAllowed, false);
	assert.equal(baseManifest.rolloutGate?.verifiedBlockerCount, 0);
	assert.equal(baseManifest.rolloutGate?.totalBlockerCount, 13);

	const validZip = createStoreZip([
		...payload.map((p) => ({ path: p.path, bytes: p.bytes })),
		{ path: "manifest.json", bytes: new TextEncoder().encode(JSON.stringify(baseManifest, null, 2)) },
	]);
	const validVerify = await verifyPilotZipArchive(validZip);
	assert.equal(validVerify.ok, true, validVerify.errors.join("; "));

	// Tamper 1: duplicate listed.path inside manifest.files[]
	const dupManifest = { ...baseManifest, files: [...baseManifest.files, baseManifest.files[0]] };
	const dupZip = createStoreZip([
		...payload.map((p) => ({ path: p.path, bytes: p.bytes })),
		{ path: "manifest.json", bytes: new TextEncoder().encode(JSON.stringify(dupManifest, null, 2)) },
	]);
	const dupVerify = await verifyPilotZipArchive(dupZip);
	assert.equal(dupVerify.ok, false);
	assert.ok(dupVerify.errors.some((e) => e.includes("trùng lặp")));

	// Tamper 2: rolloutGate.productionExportAllowed: true while unapproved-draft
	const badRolloutManifest = {
		...baseManifest,
		rolloutGate: { ...baseManifest.rolloutGate, productionExportAllowed: true },
	};
	const badRolloutZip = createStoreZip([
		...payload.map((p) => ({ path: p.path, bytes: p.bytes })),
		{ path: "manifest.json", bytes: new TextEncoder().encode(JSON.stringify(badRolloutManifest, null, 2)) },
	]);
	const badRolloutVerify = await verifyPilotZipArchive(badRolloutZip);
	assert.equal(badRolloutVerify.ok, false);
	assert.ok(badRolloutVerify.errors.some((e) => e.includes("manifest-rollout-gate")));

	// Tamper 3 (M1): rolloutGate: null with tampered approval/releaseStatus must return ok: false without throwing
	const nullRgManifest = {
		...baseManifest,
		approval: "approved",
		releaseStatus: "PROD",
		rolloutGate: null,
	};
	const nullRgZip = createStoreZip([
		...payload.map((p) => ({ path: p.path, bytes: p.bytes })),
		{ path: "manifest.json", bytes: new TextEncoder().encode(JSON.stringify(nullRgManifest, null, 2)) },
	]);
	const nullRgVerify = await verifyPilotZipArchive(nullRgZip);
	assert.equal(nullRgVerify.ok, false);
	assert.ok(nullRgVerify.errors.some((e) => e.includes("manifest-rollout-gate")));

	// Tamper 4 (M1): manifest.files: [null] must return ok: false without throwing
	const nullFileManifest = {
		...baseManifest,
		files: [null],
	};
	const nullFileZip = createStoreZip([
		...payload.map((p) => ({ path: p.path, bytes: p.bytes })),
		{ path: "manifest.json", bytes: new TextEncoder().encode(JSON.stringify(nullFileManifest, null, 2)) },
	]);
	const nullFileVerify = await verifyPilotZipArchive(nullFileZip);
	assert.equal(nullFileVerify.ok, false);
	assert.ok(nullFileVerify.errors.some((e) => e.includes("manifest-files-coverage")));

	// Tamper 5 (M1): fractional, negative, and over-total verifiedBlockerCount
	for (const badCount of [14, -1, 1.5]) {
		const badCountManifest = {
			...baseManifest,
			rolloutGate: { ...baseManifest.rolloutGate, verifiedBlockerCount: badCount },
		};
		const badCountZip = createStoreZip([
			...payload.map((p) => ({ path: p.path, bytes: p.bytes })),
			{ path: "manifest.json", bytes: new TextEncoder().encode(JSON.stringify(badCountManifest, null, 2)) },
		]);
		const badCountVerify = await verifyPilotZipArchive(badCountZip);
		assert.equal(badCountVerify.ok, false, `Expected failure for verifiedBlockerCount=${badCount}`);
		assert.ok(badCountVerify.errors.some((e) => e.includes("manifest-rollout-gate")));
	}

	// Tamper 6 (M1): non-boolean productionExportAllowed
	const nonBoolManifest = {
		...baseManifest,
		rolloutGate: { ...baseManifest.rolloutGate, productionExportAllowed: "false" },
	};
	const nonBoolZip = createStoreZip([
		...payload.map((p) => ({ path: p.path, bytes: p.bytes })),
		{ path: "manifest.json", bytes: new TextEncoder().encode(JSON.stringify(nonBoolManifest, null, 2)) },
	]);
	const nonBoolVerify = await verifyPilotZipArchive(nonBoolZip);
	assert.equal(nonBoolVerify.ok, false);
	assert.ok(nonBoolVerify.errors.some((e) => e.includes("manifest-rollout-gate")));

	// Tamper 7 (M1): APPROVED_PROFILE_ACTIVE 13/13 contradicting unapproved-draft / INTERNAL_DRAFT_ONLY
	const contradictingManifest = {
		...baseManifest,
		approval: "unapproved-draft",
		releaseStatus: "INTERNAL_DRAFT_ONLY",
		rolloutGate: {
			...baseManifest.rolloutGate,
			state: "APPROVED_PROFILE_ACTIVE",
			verifiedBlockerCount: 13,
			totalBlockerCount: 13,
			productionExportAllowed: false,
		},
	};
	const contradictingZip = createStoreZip([
		...payload.map((p) => ({ path: p.path, bytes: p.bytes })),
		{ path: "manifest.json", bytes: new TextEncoder().encode(JSON.stringify(contradictingManifest, null, 2)) },
	]);
	const contradictingVerify = await verifyPilotZipArchive(contradictingZip);
	assert.equal(contradictingVerify.ok, false);
	assert.ok(contradictingVerify.errors.some((e) => e.includes("manifest-rollout-gate")));

	// Tamper 8: auxiliary rolloutGate fields with invalid types/values must fail closed
	const badAuxCases = [
		{ configuredMode: "invalid-mode" },
		{ effectiveMode: "bypass-mode" },
		{ misconfiguredEnvFallback: "yes" },
		{ pendingPhysicalDevices: "iOS Safari" },
		{ pendingPhysicalDevices: ["iOS Safari", ""] },
		{ pendingPhysicalDevices: [123] },
	];
	for (const patch of badAuxCases) {
		const badAuxManifest = {
			...baseManifest,
			rolloutGate: { ...baseManifest.rolloutGate, ...patch },
		};
		const badAuxZip = createStoreZip([
			...payload.map((p) => ({ path: p.path, bytes: p.bytes })),
			{ path: "manifest.json", bytes: new TextEncoder().encode(JSON.stringify(badAuxManifest, null, 2)) },
		]);
		const badAuxVerify = await verifyPilotZipArchive(badAuxZip);
		assert.equal(badAuxVerify.ok, false, `Expected failure for auxiliary patch ${JSON.stringify(patch)}`);
		assert.ok(badAuxVerify.errors.some((e) => e.includes("manifest-rollout-gate")));
	}
});

test("3.1 KeychainBuilder wires static env mode, TechnicalInspectionPanel stays compact, and Pilot dialog palette meets WCAG AA", () => {
	const builderSrc = fs.readFileSync(
		path.join(ROOT, "components/keychain-builder/KeychainBuilder.tsx"),
		"utf8",
	);
	assert.equal(
		builderSrc.includes("process.env.NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE"),
		true,
	);
	assert.equal(builderSrc.includes("evaluateProductionRolloutGate"), true);
	assert.equal(builderSrc.includes("rolloutGate.pilotUiAllowed"), true);

	const panelSrc = fs.readFileSync(
		path.join(ROOT, "components/keychain-builder/inspection/TechnicalInspectionPanel.tsx"),
		"utf8",
	);
	assert.equal(panelSrc.includes("data-pilot-rollout-status"), true);
	assert.equal(panelSrc.includes("Sẵn sàng in"), false);
	assert.equal(panelSrc.includes("Đạt chuẩn máy cắt"), false);

	const dialogSrc = fs.readFileSync(
		path.join(ROOT, "components/keychain-builder/pilot/InternalPilotExportDialog.tsx"),
		"utf8",
	);
	assert.equal(dialogSrc.includes("data-pilot-rollout-gate"), true);
	assert.equal(dialogSrc.includes("aria-expanded"), true);
	assert.equal(dialogSrc.includes("textTransform: \"none\""), true);
	assert.equal(dialogSrc.includes("solid-fill-backing-draft"), true);
	assert.equal(dialogSrc.includes("whiteMaskFrontMode"), true);
	const dialogCodeOnly = dialogSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
	assert.equal(/<canvas[\s/>]/.test(dialogCodeOnly), false);
	assert.equal(dialogSrc.includes("Sẵn sàng in"), false);
	assert.equal(dialogSrc.includes("Đạt chuẩn máy cắt"), false);

	// WCAG AA >= 4.5:1 checks on pilot dialog palette
	const p = PILOT_DIALOG_PALETTE;
	assert.ok(contrastRatio(p.textPrimary, p.surfaceBg) >= 4.5);
	assert.ok(contrastRatio(p.textSecondary, p.cardBg) >= 4.5);
	assert.ok(contrastRatio(p.bannerText, p.bannerBg) >= 4.5);
	assert.ok(contrastRatio(p.blockText, p.blockBg) >= 4.5);
	assert.ok(contrastRatio(p.warnText, p.warnBg) >= 4.5);
	assert.ok(contrastRatio(p.infoText, p.infoBg) >= 4.5);
	assert.ok(contrastRatio(p.successText, p.successBg) >= 4.5);
	assert.ok(contrastRatio(p.primaryText, p.primaryBg) >= 4.5);
});
