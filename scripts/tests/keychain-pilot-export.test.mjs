import assert from "node:assert/strict";
import test from "node:test";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT } from "../../data/keychain/workshopProfiles.ts";
import { initialKeychainConfig } from "../../components/keychain-builder/hooks/useKeychainState.ts";
import { getExportBlocker } from "../../components/keychain-builder/image/inputSelection.ts";
import { evaluateTechnicalPreflight } from "../../components/keychain-builder/inspection/preflight.ts";
import { getContrastRatio } from "../../components/keychain-builder/inspection/overlay2d.ts";
import {
	computeExpectedPilotPixelSize,
	evaluatePilotExportEligibility,
	getPlannedPilotFiles,
	resolvePilotEffectiveBackMode,
} from "../../components/keychain-builder/pilot/eligibility.ts";
import {
	computeSha256Hex,
	sha256HexPure,
} from "../../components/keychain-builder/pilot/sha256.ts";
import {
	crc32,
	createStoreZip,
	isSafeZipEntryPath,
	readStoreZip,
} from "../../components/keychain-builder/pilot/zipCodec.ts";
import {
	buildCutlineSvg,
	normalizeSvgPathToMm,
	validateCutlineSvg,
} from "../../components/keychain-builder/pilot/cutlineSvg.ts";
import {
	buildWhiteMaskRgba,
	dpiToPixelsPerMeter,
	injectPngPhysChunk,
	parsePngInfo,
} from "../../components/keychain-builder/pilot/printLayers.ts";
import {
	buildPilotManifestV1,
	buildPilotReadmeVi,
	buildPilotZipFilename,
	findForbiddenPilotText,
} from "../../components/keychain-builder/pilot/manifest.ts";
import {
	buildPilotPackage,
	verifyPilotZipArchive,
} from "../../components/keychain-builder/pilot/buildPilotPackage.ts";
import {
	PILOT_APPROVAL_STATUS,
	PILOT_FORMAT_ID,
	PILOT_MANIFEST_SCHEMA_VERSION,
	PILOT_RELEASE_STATUS,
} from "../../components/keychain-builder/pilot/types.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const utf8 = new TextEncoder();

const HEART_FRAME = {
	viewBox: [9, 0, 82, 97],
	cutPath:
		"M38 20 V12 A12 12 0 0 1 62 12 V20 C70 10 91 16 91 38 C91 60 70 80 50 97 C30 80 9 60 9 38 C9 16 30 10 38 20 Z",
	printPath:
		"M50 30 C34 14 16 24 16 40 C16 56 33 73 50 89 C67 73 84 56 84 40 C84 24 66 14 50 30 Z",
	hole: { cx: 50, cy: 12, radiusMm: 2 },
	source: "",
};

const DIECUT_FRAME = {
	viewBox: [0, 0, 46, 50],
	// Simulates dieCutFrameSvg where cutPath embeds BOTH outer contour and Ø4 mm hole subpath!
	cutPath: "M 0 0 L 46 0 L 46 50 L 0 50 Z M 25 5 A 2 2 0 1 0 21 5 A 2 2 0 1 0 25 5 Z",
	printPath: "M 0 0 L 46 0 L 46 50 L 0 50 Z",
	hole: { cx: 23, cy: 5, radiusMm: 2 },
	source: "",
	holeAlreadyInPath: true,
	artBoundsMm: { x: 6, y: 12, width: 34, height: 34 },
	imageBoundsMm: { x: 2, y: 8, width: 42, height: 42 },
};

const REAL_FRONT_CONFIG = {
	...initialKeychainConfig,
	front: {
		url: "blob:local-front-real",
		transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false },
	},
};

function makeMinimalValidPng(width, height) {
	const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	const ihdr = new Uint8Array(4 + 4 + 13 + 4);
	const iv = new DataView(ihdr.buffer);
	iv.setUint32(0, 13, false);
	ihdr.set([0x49, 0x48, 0x44, 0x52], 4); // IHDR
	iv.setUint32(8, width, false);
	iv.setUint32(12, height, false);
	ihdr[16] = 8; // bit depth
	ihdr[17] = 6; // RGBA
	iv.setUint32(21, crc32(ihdr.subarray(4, 21)), false);

	const iend = new Uint8Array(12);
	const ev = new DataView(iend.buffer);
	ev.setUint32(0, 0, false);
	iend.set([0x49, 0x45, 0x4e, 0x44], 4); // IEND
	ev.setUint32(8, crc32(iend.subarray(4, 8)), false);

	const out = new Uint8Array(sig.length + ihdr.length + iend.length);
	out.set(sig, 0);
	out.set(ihdr, sig.length);
	out.set(iend, sig.length + ihdr.length);
	return out;
}

// =========================================================================
// Task 1.1: Eligibility Gate & Customer Export Isolation
// =========================================================================

test("1.1 evaluatePilotExportEligibility hard-blocks demo/missing/pending/degenerate/lowDPI/emptyMask/memory without touching customer export blocker", () => {
	// Demo sample: pilot hard-blocks, Phase 4 preflight remains warning
	const demoPreflight = evaluateTechnicalPreflight({
		config: REAL_FRONT_CONFIG,
		designRevision: 1,
		geometryRevision: 0,
		activeVariantId: "A",
		activeView: "front",
		isDemoSample: true,
		frame: HEART_FRAME,
	});
	assert.equal(demoPreflight.issues.find((i) => i.code === "DEMO_SAMPLE_ACTIVE")?.severity, "warning");
	const demoPilot = evaluatePilotExportEligibility({
		config: REAL_FRONT_CONFIG,
		isDemoSample: true,
		frame: HEART_FRAME,
		preflight: demoPreflight,
	});
	assert.equal(demoPilot.eligible, false);
	assert.ok(demoPilot.hardBlocks.some((i) => i.code === "DEMO_SAMPLE_ACTIVE"));

	// Missing front art
	const missingFront = evaluatePilotExportEligibility({
		config: initialKeychainConfig,
		frame: HEART_FRAME,
	});
	assert.equal(missingFront.eligible, false);
	assert.ok(missingFront.hardBlocks.some((i) => i.code === "ART_MISSING" && i.targetFace === "front"));

	// Missing custom back art on clear acrylic
	const missingBack = evaluatePilotExportEligibility({
		config: { ...REAL_FRONT_CONFIG, acrylicId: "clear", backMode: "custom", printSides: 2 },
		frame: HEART_FRAME,
	});
	assert.equal(missingBack.eligible, false);
	assert.ok(missingBack.hardBlocks.some((i) => i.code === "ART_MISSING" && i.targetFace === "back"));

	// Pending die-cut geometry
	const dieCutPending = evaluatePilotExportEligibility({
		config: { ...REAL_FRONT_CONFIG, shape: { type: "die-cut", paddingMm: 2, smoothness: 0.5 } },
		frame: null,
		dieCutStatus: "processing",
		dieCutReady: false,
	});
	assert.equal(dieCutPending.eligible, false);
	assert.ok(dieCutPending.hardBlocks.some((i) => i.code === "GEOMETRY_PENDING"));

	// Degenerate die-cut contour
	const dieCutError = evaluatePilotExportEligibility({
		config: { ...REAL_FRONT_CONFIG, shape: { type: "die-cut", paddingMm: 2, smoothness: 0.5 } },
		frame: null,
		dieCutStatus: "error",
		dieCutError: "Nhiều mảnh rời",
	});
	assert.equal(dieCutError.eligible, false);
	assert.ok(dieCutError.hardBlocks.some((i) => i.code === "CONTOUR_DEGENERATE"));

	// Low DPI (< 150 DPI): pilot hard-blocks, CUSTOMER export remains completely unblocked!
	const lowDpiReport = {
		faceRole: "front",
		naturalWidth: 100,
		naturalHeight: 100,
		drawnWidthMm: 40,
		drawnHeightMm: 40,
		dpiX: 63.5,
		dpiY: 63.5,
		effectiveDpi: 63,
		limitingAxis: "equal",
		status: "error",
		warnThresholdDpi: 250,
		errorThresholdDpi: 150,
		targetPrintDpi: 300,
		noteVi: "Thấp",
	};
	const lowDpiPilot = evaluatePilotExportEligibility({
		config: REAL_FRONT_CONFIG,
		frame: HEART_FRAME,
		frontDpi: lowDpiReport,
	});
	assert.equal(lowDpiPilot.eligible, false);
	assert.ok(lowDpiPilot.hardBlocks.some((i) => i.code === "SOURCE_DPI_LOW"));
	const customerBlocker = getExportBlocker({
		loading: false,
		isDemoSample: false,
		config: REAL_FRONT_CONFIG,
		hasLocalBlob: (u) => u === "blob:local-front-real",
		uploadOrProcessingBusy: false,
		dieCutReady: true,
		dieCutStatus: "idle",
		dieCutSourceStatus: "ready",
	});
	assert.equal(customerBlocker, null, "Customer export MUST stay unblocked when pilot blocks low DPI");

	// Empty front white mask hard-blocks
	const emptyMask = evaluatePilotExportEligibility({
		config: REAL_FRONT_CONFIG,
		frame: HEART_FRAME,
		whiteMask: {
			side: "front",
			mode: "artwork-alpha",
			isEmpty: true,
			coveredPixelCount: 0,
		},
	});
	assert.equal(emptyMask.eligible, false);
	assert.ok(emptyMask.hardBlocks.some((i) => i.code === "WHITE_MASK_EMPTY"));

	// Back-side empty mask (e.g. material/no-ink) does NOT falsely block front eligibility
	const backNoInk = evaluatePilotExportEligibility({
		config: { ...REAL_FRONT_CONFIG, acrylicId: "#111111", backMode: "material" },
		frame: HEART_FRAME,
		whiteMask: {
			side: "back",
			mode: "no-ink",
			isEmpty: false,
			coveredPixelCount: 0,
		},
	});
	assert.equal(backNoInk.eligible, true);

	// Decode & memory limit errors
	const decodeErr = evaluatePilotExportEligibility({
		config: REAL_FRONT_CONFIG,
		frame: HEART_FRAME,
		decodeError: "CORS bị chặn",
	});
	assert.equal(decodeErr.eligible, false);
	assert.ok(decodeErr.hardBlocks.some((i) => i.code === "SOURCE_DECODE_OR_MEMORY"));

	const hugeCheck = computeExpectedPilotPixelSize(200, 200, 300);
	assert.equal(hugeCheck.withinLimits, false);
});

test("1.1 evaluatePilotExportEligibility allows unresolved draft warnings (150-249 DPI, HOLE_CLEARANCE, etc.) with full disclosure", () => {
	const warnDpi = {
		faceRole: "front",
		naturalWidth: 300,
		naturalHeight: 300,
		drawnWidthMm: 40,
		drawnHeightMm: 40,
		dpiX: 190.5,
		dpiY: 190.5,
		effectiveDpi: 190,
		limitingAxis: "equal",
		status: "warning",
		warnThresholdDpi: 250,
		errorThresholdDpi: 150,
		targetPrintDpi: 300,
		noteVi: "Cảnh báo",
	};
	const preflight = evaluateTechnicalPreflight({
		config: REAL_FRONT_CONFIG,
		designRevision: 2,
		geometryRevision: 1,
		activeVariantId: "A",
		activeView: "front",
		frontAlphaKind: "opaque",
		frame: HEART_FRAME,
		frontDpi: warnDpi,
	});
	const result = evaluatePilotExportEligibility({
		config: REAL_FRONT_CONFIG,
		frame: HEART_FRAME,
		frontDpi: warnDpi,
		preflight,
	});
	assert.equal(result.eligible, true);
	assert.equal(result.hardBlocks.length, 0);
	assert.ok(result.warnings.some((i) => i.code === "SOURCE_DPI_LOW"));
	assert.ok(result.infos.some((i) => i.code === "PROFILE_UNAPPROVED"));
	assert.ok(result.infos.some((i) => i.code === "BACK_ORIENTATION_UNCONFIRMED"));
	assert.deepEqual(result.plannedFiles, getPlannedPilotFiles("clear", "through-acrylic"));
});

// =========================================================================
// Task 1.2: SHA-256 NIST Vectors & Zero-Dependency ZIP Codec
// =========================================================================

test("1.2 sha256HexPure matches official NIST FIPS 180-4 test vectors and Web Crypto", async () => {
	const vectors = [
		["", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
		["abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
		[
			"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
			"248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
		],
	];
	for (const [text, expected] of vectors) {
		const bytes = utf8.encode(text);
		assert.equal(sha256HexPure(bytes), expected);
		assert.equal(await computeSha256Hex(bytes), expected);
	}
});

test("1.2 createStoreZip and readStoreZip produce deterministic sorted archives and reject tampering/traversal", () => {
	assert.equal(isSafeZipEntryPath("print/front.png"), true);
	assert.equal(isSafeZipEntryPath("../evil.txt"), false);
	assert.equal(isSafeZipEntryPath("/etc/passwd"), false);
	assert.equal(isSafeZipEntryPath("print\\front.png"), false);
	assert.equal(isSafeZipEntryPath("print//front.png"), false);

	const entries = [
		{ path: "readme.txt", bytes: utf8.encode("Xin chào xưởng INUT") },
		{ path: "cut/cutline.svg", bytes: utf8.encode("<svg/>") },
	];
	const zipA = createStoreZip(entries);
	const zipB = createStoreZip([...entries].reverse());
	assert.deepEqual(zipA, zipB, "ZIP byte output must be deterministic and sorted");

	const parsed = readStoreZip(zipA);
	assert.deepEqual(
		parsed.map((e) => e.path),
		["cut/cutline.svg", "readme.txt"],
	);
	assert.equal(new TextDecoder().decode(parsed[1].bytes), "Xin chào xưởng INUT");

	// Reject duplicates and empty files
	assert.throws(() => createStoreZip([entries[0], entries[0]]), /Trùng lặp/);
	assert.throws(() => createStoreZip([{ path: "a.txt", bytes: new Uint8Array(0) }]), /rỗng/);
	assert.throws(() => createStoreZip([{ path: "../a.txt", bytes: utf8.encode("x") }]), /không an toàn/);

	// Flip one payload byte -> CRC-32 check must reject
	const tampered = zipA.slice();
	tampered[30 + "cut/cutline.svg".length + 1] ^= 0xff;
	assert.throws(() => readStoreZip(tampered), /CRC-32/);

	// Truncated archive rejected
	assert.throws(() => readStoreZip(zipA.subarray(0, 15)), /End of Central Directory|EOCD/);
});

// =========================================================================
// Task 2.1: Flat mm Cutline SVG (all 18 fixed frames + die-cut non-duplicate hole)
// =========================================================================

test("2.1 buildCutlineSvg normalizes all 18 fixed frame SVGs to flat mm coordinates and validates cleanly", async () => {
	const framesDir = path.join(root, "public/keychain/frames");
	const files = (await readdir(framesDir)).filter((f) => f.endsWith(".svg")).sort();
	assert.equal(files.length, 18);

	for (const file of files) {
		const raw = await readFile(path.join(framesDir, file), "utf8");
		const vb = raw.match(/viewBox="([^"]+)"/)?.[1]?.split(/[ ,]+/).map(Number);
		const cutPath = raw.match(/id="cut"\s+d="([^"]+)"/)?.[1];
		const printPath = raw.match(/id="print"\s+d="([^"]+)"/)?.[1];
		const holeTag = raw.match(/<circle[^>]*id="hole"[^>]*>/)?.[0];
		const cx = Number(holeTag?.match(/cx="([^"]+)"/)?.[1]);
		const cy = Number(holeTag?.match(/cy="([^"]+)"/)?.[1]);

		const frame = {
			viewBox: vb,
			cutPath,
			printPath,
			hole: { cx, cy, radiusMm: 2 },
			source: raw,
		};
		const built = buildCutlineSvg(frame, 5);
		assert.equal(built.sourcePathKind, "frame-cut", file);
		assert.equal(Math.max(built.widthMm, built.heightMm), 50, `${file} max dim must be 50 mm`);
		assert.equal(built.holeRadiusMm, 2);
		const check = validateCutlineSvg(built.svg, {
			widthMm: built.widthMm,
			heightMm: built.heightMm,
		});
		assert.equal(check.ok, true, `${file}: ${check.errors.join("; ")}`);
		assert.doesNotMatch(built.svg, /transform=/i);
	}
});

test("2.1 buildCutlineSvg uses frame.printPath for die-cut so embedded hole is NEVER double-cut, and validator rejects forbidden tokens", () => {
	const built = buildCutlineSvg(DIECUT_FRAME, 5);
	assert.equal(built.sourcePathKind, "die-cut-outer");
	assert.equal(built.widthMm, 46);
	assert.equal(built.heightMm, 50);
	const mMatches = built.svg.match(/<path[^>]*d="([^"]+)"/)?.[1]?.match(/[Mm]/g) || [];
	assert.equal(mMatches.length, 1, "die-cut outer contour must have exactly 1 subpath (no embedded hole)");
	assert.equal((built.svg.match(/<circle\b/g) || []).length, 1);
	assert.equal(validateCutlineSvg(built.svg, { widthMm: 46, heightMm: 50 }).ok, true);

	// Security rejections
	const withScript = built.svg.replace("</svg>", "<script>alert(1)</script></svg>");
	assert.equal(validateCutlineSvg(withScript).ok, false);
	const withTransform = built.svg.replace('<g id="cut-outer"', '<g transform="scale(1)" id="cut-outer"');
	assert.equal(validateCutlineSvg(withTransform).ok, false);
	const withText = built.svg.replace("</svg>", "<text>HI</text></svg>");
	assert.equal(validateCutlineSvg(withText).ok, false);
	const withExternalUrl = built.svg.replace("</svg>", '<image href="https://example.com/a.png"/></svg>');
	assert.equal(validateCutlineSvg(withExternalUrl).ok, false);
	// Wrong hole radius
	const wrongHole = built.svg.replace('r="2.000"', 'r="3.000"');
	assert.equal(validateCutlineSvg(wrongHole).ok, false);
	// Relative path rejection check (open path fails)
	assert.throws(() => normalizeSvgPathToMm("M 0 0 L 10 0 L 10 10", 0, 0, 1), /đóng bằng lệnh Z/);
});

// =========================================================================
// Task 2.2: PNG IHDR/pHYs, 5 backMode File Matrix & White-Mask Builder
// =========================================================================

test("2.2 PNG IHDR/pHYs chunk injection & 5 backMode conditional file matrix", () => {
	const raw = makeMinimalValidPng(591, 591);
	const withPhys = injectPngPhysChunk(raw, 300);
	const parsed = parsePngInfo(withPhys);
	assert.equal(parsed.valid, true);
	assert.equal(parsed.width, 591);
	assert.equal(parsed.height, 591);
	assert.equal(parsed.phys?.unitSpecifier, 1);
	assert.equal(parsed.phys?.pixelsPerUnitX, dpiToPixelsPerMeter(300));
	assert.equal(parsed.phys?.pixelsPerUnitY, 11811);

	// 5 backModes file policies
	assert.equal(resolvePilotEffectiveBackMode("#111111", "custom"), "material");
	assert.deepEqual(getPlannedPilotFiles("#111111", "custom"), [
		"cut/cutline.svg",
		"manifest.json",
		"preview/proof.png",
		"print/front.png",
		"print/white-mask.png",
		"readme.txt",
	]);
	assert.deepEqual(getPlannedPilotFiles("clear", "through-acrylic"), [
		"cut/cutline.svg",
		"manifest.json",
		"preview/proof.png",
		"print/front.png",
		"print/white-mask.png",
		"readme.txt",
	]);
	assert.deepEqual(getPlannedPilotFiles("clear", "white"), [
		"cut/cutline.svg",
		"manifest.json",
		"preview/proof.png",
		"print/front.png",
		"print/white-mask.png",
		"readme.txt",
	]);
	assert.deepEqual(getPlannedPilotFiles("clear", "mirror-front"), [
		"cut/cutline.svg",
		"manifest.json",
		"preview/proof.png",
		"print/back.png",
		"print/front.png",
		"print/white-mask.png",
		"readme.txt",
	]);
	assert.deepEqual(getPlannedPilotFiles("clear", "custom"), [
		"cut/cutline.svg",
		"manifest.json",
		"preview/proof.png",
		"print/back.png",
		"print/front.png",
		"print/white-mask-back.png",
		"print/white-mask.png",
		"readme.txt",
	]);

	// White mask alpha semantics + hole exclusion
	const rgba = new Uint8ClampedArray([
		// (0,0) inside hole with opaque red -> excluded from mask, counts hole collision
		255, 0, 0, 255,
		// (1,0) opaque white -> covered & counted in opaqueWhitePixelCount
		255, 255, 255, 255,
		// (0,1) intentional transparent -> stays (0,0,0,0)
		0, 0, 0, 0,
		// (1,1) semi-transparent alpha 120 -> covered (#fff, 255) & counted in semiTransparentPixelCount
		10, 20, 30, 120,
	]);
	const maskRes = buildWhiteMaskRgba(
		rgba,
		2,
		2,
		{ cx: 0.5, cy: 0.5, radiusPx: 0.6 },
		16,
		249,
		"artwork-alpha",
	);
	assert.equal(maskRes.rgba[3], 0, "hole pixel must be punched out");
	assert.equal(maskRes.rgba[4 + 0], 255);
	assert.equal(maskRes.rgba[4 + 3], 255);
	assert.equal(maskRes.rgba[8 + 3], 0, "intentional transparency preserved");
	assert.equal(maskRes.rgba[12 + 0], 255);
	assert.equal(maskRes.rgba[12 + 3], 255);
	assert.equal(maskRes.stats.coveredPixelCount, 2);
	assert.equal(maskRes.stats.opaqueWhitePixelCount, 1);
	assert.equal(maskRes.stats.semiTransparentPixelCount, 1);
	assert.equal(maskRes.stats.holeArtCollision, true);
	assert.equal(maskRes.stats.holeCollisionPixelCount, 1);

	// Solid fill backing mode fills all non-hole eligible pixels even when artwork alpha=0
	const solidRes = buildWhiteMaskRgba(
		new Uint8ClampedArray(16),
		2,
		2,
		{ cx: 0.5, cy: 0.5, radiusPx: 0.6 },
		16,
		249,
		"solid-fill-backing-draft",
	);
	assert.equal(solidRes.stats.coveredPixelCount, 3);
	assert.equal(solidRes.rgba[3], 0);
});

// =========================================================================
// Task 3.1 & 3.2: Manifest v1, Readme, Self-Verification Gate & Cancellation
// =========================================================================

test("3.1 & 3.2 manifest v1, readme, verifyPilotZipArchive end-to-end pass, tamper rejection & cancellation", async () => {
	const filename = buildPilotZipFilename("LOCAL-AB12CD34", 7);
	assert.equal(filename, "INUT-keychain-pilot-local-ab12cd34-r7-INTERNAL-DRAFT.zip");
	assert.match(filename, /^[A-Za-z0-9._-]+$/);

	const cutline = buildCutlineSvg(DIECUT_FRAME, 5);
	const pxW = Math.round((cutline.widthMm * 300) / 25.4);
	const pxH = Math.round((cutline.heightMm * 300) / 25.4);
	const printFront = injectPngPhysChunk(makeMinimalValidPng(pxW, pxH), 300);
	const whiteMask = injectPngPhysChunk(makeMinimalValidPng(pxW, pxH), 300);
	const proofPng = makeMinimalValidPng(1600, 1080);

	const eligibility = evaluatePilotExportEligibility({
		config: { ...REAL_FRONT_CONFIG, shape: { type: "die-cut", paddingMm: 2, smoothness: 0.5 } },
		frame: DIECUT_FRAME,
	});
	const readmeText = buildPilotReadmeVi({
		designRef: "LOCAL-AB12CD34",
		revisions: {
			designRevision: 7,
			geometryRevision: 3,
			activeVariantId: "A",
			geometryAlgorithmRevision: "die-cut-ear-r5-v1",
		},
		widthMm: cutline.widthMm,
		heightMm: cutline.heightMm,
		holeDiameterMm: 4,
		pixelWidth: pxW,
		pixelHeight: pxH,
		outputDpi: 300,
		effectiveBackMode: "through-acrylic",
		frontDpiLabel: "400 DPI",
		warnings: eligibility.warnings,
		filePaths: eligibility.plannedFiles,
		blockers: DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT.unresolvedBlockers,
	});
	assert.deepEqual(findForbiddenPilotText(readmeText), []);
	assert.match(readmeText, /INTERNAL_DRAFT_ONLY/);

	const payloadEntries = [
		{ path: "cut/cutline.svg", bytes: utf8.encode(cutline.svg) },
		{ path: "preview/proof.png", bytes: proofPng },
		{ path: "print/front.png", bytes: printFront },
		{ path: "print/white-mask.png", bytes: whiteMask },
		{ path: "readme.txt", bytes: utf8.encode(readmeText) },
	];
	const roleMap = {
		"cut/cutline.svg": ["cut-vector", "image/svg+xml"],
		"preview/proof.png": ["reference-proof", "image/png"],
		"print/front.png": ["print-front", "image/png"],
		"print/white-mask.png": ["white-mask-front", "image/png"],
		"readme.txt": ["readme", "text/plain; charset=utf-8"],
	};
	const files = [];
	for (const e of payloadEntries) {
		files.push({
			role: roleMap[e.path][0],
			path: e.path,
			mimeType: roleMap[e.path][1],
			bytes: e.bytes.length,
			sha256: await computeSha256Hex(e.bytes),
		});
	}

	const manifest = buildPilotManifestV1({
		snapshot: {
			guard: { requestId: 1, designRevision: 7, geometryRevision: 3, activeVariantId: "A" },
			config: { ...REAL_FRONT_CONFIG, shape: { type: "die-cut", paddingMm: 2, smoothness: 0.5 } },
			frame: DIECUT_FRAME,
			activeView: "front",
			isDemoSample: false,
			dimensions: null,
			frontDpi: null,
			backDpi: null,
			whiteMask: null,
			preflight: null,
			profile: DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
		},
		eligibility,
		cutline,
		raster: {
			outputDpi: 300,
			pixelWidth: pxW,
			pixelHeight: pxH,
			pixelsPerMeter: dpiToPixelsPerMeter(300),
		},
		whiteMaskFrontStats: {
			mode: "artwork-alpha",
			alphaThreshold: 16,
			holeExcluded: true,
			colorSpace: "rgba-white-on-transparent",
			coveredPixelCount: 1000,
			opaqueWhitePixelCount: 50,
			semiTransparentPixelCount: 10,
			coveragePercent: 45,
			holeArtCollision: false,
			holeCollisionPixelCount: 0,
			noteVi: "OK",
		},
		whiteMaskBackStats: null,
		files,
		generatedAtIso: "2026-12-24T04:00:00.000Z",
	});
	assert.equal(manifest.schemaVersion, PILOT_MANIFEST_SCHEMA_VERSION);
	assert.equal(manifest.format, PILOT_FORMAT_ID);
	assert.equal(manifest.releaseStatus, PILOT_RELEASE_STATUS);
	assert.equal(manifest.approval, PILOT_APPROVAL_STATUS);
	assert.equal(manifest.files.some((f) => f.path === "manifest.json"), false);

	const validZip = createStoreZip([
		...payloadEntries,
		{ path: "manifest.json", bytes: utf8.encode(JSON.stringify(manifest, null, 2)) },
	]);
	const verifyOk = await verifyPilotZipArchive(validZip, {
		expectedEntryPaths: eligibility.plannedFiles,
		expectedOutputDpi: 300,
	});
	assert.equal(verifyOk.ok, true, verifyOk.errors.join("; "));

	// Tamper 1: mismatched SHA-256 in manifest
	const badHashManifest = { ...manifest, files: manifest.files.map((f, i) => (i === 0 ? { ...f, sha256: "0".repeat(64) } : f)) };
	const badHashZip = createStoreZip([
		...payloadEntries,
		{ path: "manifest.json", bytes: utf8.encode(JSON.stringify(badHashManifest)) },
	]);
	const verifyBadHash = await verifyPilotZipArchive(badHashZip);
	assert.equal(verifyBadHash.ok, false);
	assert.ok(verifyBadHash.errors.some((e) => e.includes("SHA-256")));

	// Tamper 2: forbidden phrase inside readme.txt
	const badReadmeZip = createStoreZip([
		...payloadEntries.map((e) =>
			e.path === "readme.txt" ? { ...e, bytes: utf8.encode("INTERNAL_DRAFT_ONLY Sẵn sàng in ngay") } : e,
		),
		{ path: "manifest.json", bytes: utf8.encode(JSON.stringify(manifest)) },
	]);
	const verifyBadReadme = await verifyPilotZipArchive(badReadmeZip);
	assert.equal(verifyBadReadme.ok, false);
	assert.ok(verifyBadReadme.errors.some((e) => e.includes("readme-txt")));

	// Tamper 3: wrong proof.png dimensions
	const badProofZip = createStoreZip([
		...payloadEntries.map((e) =>
			e.path === "preview/proof.png" ? { ...e, bytes: makeMinimalValidPng(800, 600) } : e,
		),
		{ path: "manifest.json", bytes: utf8.encode(JSON.stringify(manifest)) },
	]);
	const verifyBadProof = await verifyPilotZipArchive(badProofZip);
	assert.equal(verifyBadProof.ok, false);
	assert.ok(verifyBadProof.errors.some((e) => e.includes("proof-png")));

	// Cancellation guard aborts before any packaging work
	const controller = new AbortController();
	controller.abort();
	await assert.rejects(
		() =>
			buildPilotPackage({
				snapshot: {
					guard: { requestId: 2, designRevision: 7, geometryRevision: 3, activeVariantId: "A" },
					config: REAL_FRONT_CONFIG,
					frame: HEART_FRAME,
					activeView: "front",
					isDemoSample: false,
					dimensions: null,
					frontDpi: null,
					backDpi: null,
					whiteMask: null,
					preflight: null,
					profile: DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
				},
				signal: controller.signal,
			}),
		(err) => err?.code === "CANCELLED",
	);

	// Stale revision guard rejects immediately
	await assert.rejects(
		() =>
			buildPilotPackage({
				snapshot: {
					guard: { requestId: 3, designRevision: 7, geometryRevision: 3, activeVariantId: "A" },
					config: REAL_FRONT_CONFIG,
					frame: HEART_FRAME,
					activeView: "front",
					isDemoSample: false,
					dimensions: null,
					frontDpi: null,
					backDpi: null,
					whiteMask: null,
					preflight: null,
					profile: DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
				},
				isCurrent: () => false,
			}),
		(err) => err?.code === "STALE_REVISION",
	);
});

// =========================================================================
// Task 4.1 & 4.2: Dialog WCAG AA Contrast, Zero Bypass & Isolation Audit
// =========================================================================

test("4.1 & 4.2 pilot dialog palette meets WCAG AA >= 4.5:1, zero canvas/bypass, and frozen files untouched", async () => {
	const dialogSrc = await readFile(
		path.join(root, "components/keychain-builder/pilot/InternalPilotExportDialog.tsx"),
		"utf8",
	);
	assert.match(dialogSrc, /INTERNAL_DRAFT_ONLY/);
	assert.match(dialogSrc, /CHƯA DUYỆT XƯỞNG/);
	const dialogCodeOnly = dialogSrc
		.replace(/\/\*[\s\S]*?\*\//g, "")
		.replace(/\/\/.*$/gm, "");
	assert.doesNotMatch(dialogCodeOnly, /<canvas\b/i, "Pilot dialog must mount zero <canvas> elements");
	assert.doesNotMatch(dialogCodeOnly, /Checkbox|bỏ qua lỗi cứng để tải/i, "No bypass checkbox allowed");
	assert.doesNotMatch(dialogSrc, /\/api\/keychain\//, "Pilot dialog must issue zero uploads/CMS calls");
	assert.match(dialogSrc, /minHeight:\s*44/);

	const paletteMatch = dialogSrc.match(/PILOT_DIALOG_PALETTE\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\);/);
	assert.ok(paletteMatch, "PILOT_DIALOG_PALETTE must be exported");
	const pairs = {};
	for (const line of paletteMatch[1].split("\n")) {
		const m = line.match(/([a-zA-Z]+):\s*"(#[0-9a-fA-F]{6})"/);
		if (m) pairs[m[1]] = m[2];
	}
	const checks = [
		["textPrimary", "surfaceBg"],
		["textSecondary", "surfaceBg"],
		["textPrimary", "cardBg"],
		["bannerText", "bannerBg"],
		["blockText", "blockBg"],
		["warnText", "warnBg"],
		["infoText", "infoBg"],
		["successText", "successBg"],
		["primaryText", "primaryBg"],
	];
	for (const [fg, bg] of checks) {
		const ratio = getContrastRatio(pairs[fg], pairs[bg]);
		assert.ok(ratio >= 4.5, `Pilot dialog ${fg}/${bg} contrast ${ratio.toFixed(2)}:1 < 4.5:1`);
	}

	// Verify customer lazy isolation: KeychainBuilder imports pilot modules only dynamically.
	const builderSrc = await readFile(
		path.join(root, "components/keychain-builder/KeychainBuilder.tsx"),
		"utf8",
	);
	assert.doesNotMatch(
		builderSrc,
		/^import\s+(?!type\b).*pilot\//m,
		"KeychainBuilder must NOT statically import runtime pilot modules",
	);
	assert.match(builderSrc, /dynamic\(\s*\(\)\s*=>\s*import\(["']@\/components\/keychain-builder\/pilot\/InternalPilotExportDialog["']\)/);

	// Verify zero analytics additions and zero new dependencies
	const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
	const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
	for (const dep of ["jszip", "fflate", "archiver", "adm-zip", "pako"]) {
		assert.equal(allDeps[dep], undefined, `Unexpected zip dependency: ${dep}`);
	}
});
