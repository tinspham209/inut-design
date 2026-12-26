import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { FRAME_IDS, SIZES_CM } from "../../data/keychain/catalog.ts";
import { frameScale, holeAtMm, reconstructHole, scaleEnvelope } from "../../components/keychain-builder/geometry/mm.ts";
import {
	initialKeychainConfig,
	initialKeychainSession,
	keychainReducer,
	sessionReducer,
} from "../../components/keychain-builder/hooks/useKeychainState.ts";
import {
	getEffectiveDieCutBorderMm,
	getMaxDieCutBorderMm,
	normalizeDieCutBorderPx,
	normalizeDieCutDraftConfig,
} from "../../components/keychain-builder/geometry/borderPolicy.ts";
import {
	computeOrientedAlphaLayout,
	transformAlphaMask,
} from "../../components/keychain-builder/geometry/imageAlpha.ts";
import { createKeychainRequestFingerprint } from "../../utils/keychain/requestFingerprint.ts";
import { validateKeychainConfig } from "../../utils/keychain/validation.ts";
import {
	createDieCutGeometry,
	DIE_CUT_ALGORITHM_REVISION,
	DIE_CUT_LUG_RADIUS_MM,
	isLatestGeometryRevision,
	traceDieCut,
} from "../../components/keychain-builder/geometry/dieCut.ts";
import { getExportBlocker } from "../../components/keychain-builder/image/inputSelection.ts";
import { evaluateTechnicalPreflight } from "../../components/keychain-builder/inspection/preflight.ts";
import {
	createSyntheticAsymmetricWhiteEdgedFixture,
	measureContourAgainstAlpha,
	parseSvgPathToSubpaths,
	pointInPolygon,
} from "./keychain-geometry-oracle.mjs";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("all 18 demo frames include cut, print, hole, and mm source dimensions", async () => {
	assert.equal(FRAME_IDS.length, 18);
	for (const id of FRAME_IDS) {
		const svg = await readFile(path.join(root, "public/keychain/frames", `frame-${id}.svg`), "utf8");
		assert.match(svg, /id="cut"/); assert.match(svg, /id="print"/); assert.match(svg, /id="hole"/);
		assert.match(svg, /data-diameter-mm="4"/);
	}
});

test("all supported sizes keep the frame envelope and reconstructed hole physical", () => {
	for (const frameId of FRAME_IDS) for (const sizeCm of SIZES_CM) {
		assert.ok(FRAME_IDS.includes(frameId));
		const scale = frameScale(82, 97, sizeCm);
		assert.ok(Math.max(82, 97) * scale <= sizeCm * 10 + 1e-9);
		assert.equal(reconstructHole(10, 12).radiusMm, 2);
		assert.equal(holeAtMm(10, 12, scale, 6, 3).radiusMm, 2);
	}
	assert.equal(scaleEnvelope({ minX: 0, minY: 0, maxX: 20, maxY: 40 }, 5).heightMm, 50);
	assert.throws(() => scaleEnvelope({ minX: 4, minY: 0, maxX: 4, maxY: 8 }, 5));
});

test("die-cut rejects empty and disconnected alpha masks and normalizes the outline", () => {
	const rectangle = (width, height, islands = 1) => {
		const alpha = new Uint8Array(width * height);
		for (let y = 4; y < height - 4; y += 1) for (let x = 4; x < (islands === 1 ? width - 4 : Math.floor(width / 3)); x += 1) alpha[y * width + x] = 1;
		if (islands > 1) for (let y = 4; y < height - 4; y += 1) for (let x = Math.floor((width * 2) / 3); x < width - 4; x += 1) alpha[y * width + x] = 1;
		return { width, height, alpha };
	};
	assert.throws(() => traceDieCut({ width: 8, height: 8, alpha: new Uint8Array(64) }, 5), /rỗng/);
	assert.throws(() => traceDieCut(rectangle(40, 24, 2), 5), /nhiều mảnh/);
	const contour = traceDieCut(rectangle(40, 24), 5);
	assert.ok(Math.abs(Math.max(contour.widthMm, contour.heightMm) - 50) < 0.001);
	assert.ok(contour.points.length >= 4);
});

test("die-cut geometry unions a nominal Ø8 mm draft lug and keeps the attachment hole at Ø4 mm with >=0.50 mm art clearance", () => {
	const alpha = new Uint8Array(40 * 24);
	for (let y = 4; y < 20; y += 1) for (let x = 4; x < 36; x += 1) alpha[y * 40 + x] = 1;
	const mask = { width: 40, height: 24, alpha };
	const geometry = createDieCutGeometry(mask, 5, 1.0, 20);
	assert.equal(geometry.hole.radiusMm, 2);
	assert.equal(geometry.lugRadiusMm, DIE_CUT_LUG_RADIUS_MM);
	assert.equal(geometry.algorithmRevision, DIE_CUT_ALGORITHM_REVISION);
	assert.match(geometry.path, /A 2 2/);
	const measured = measureContourAgainstAlpha({
		outerPath: geometry.outerPath,
		hole: geometry.hole,
		mask,
		imageBoundsMm: geometry.imageBoundsMm,
		expectedBorderMm: 2.0,
		toleranceMm: 0.10,
		expectedSizeMm: 50,
		exceptionZones: geometry.exceptionZones,
	});
	assert.equal(measured.ok, true, measured.reasons.join("; "));
	assert.ok(measured.holeEdgeToArtMm >= 0.50);
	assert.ok(measured.holeWallMinMm >= 1.85);
	assert.ok(Math.abs(measured.longestDimensionMm - 50) <= 0.10);
});

test("synthetic alpha fixtures distinguish transparent, empty, multi-island, and asymmetric images", async () => {
	const fixture = async (name) => {
		const { data, info } = await sharp(path.join(root, "public/keychain/fixtures", `${name}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
		const alpha = new Uint8Array(info.width * info.height);
		for (let i = 0; i < alpha.length; i += 1) alpha[i] = data[i * info.channels + 3] ? 1 : 0;
		return { width: info.width, height: info.height, alpha };
	};
	const empty = await fixture("empty-alpha"); const multiIsland = await fixture("multi-island");
	assert.throws(() => traceDieCut(empty, 5), /rỗng/);
	assert.throws(() => traceDieCut(multiIsland, 5), /nhiều mảnh/);
	for (const name of ["opaque-square", "transparent-blob", "asymmetric-arrow"]) assert.ok(createDieCutGeometry(await fixture(name), 5).points.length >= 4);
});

test("config validation rejects unsupported acrylic/back combinations and bad transforms", () => {
	assert.equal(validateKeychainConfig(initialKeychainConfig), true);
	assert.equal(validateKeychainConfig({ ...initialKeychainConfig, printSides: 0 }), false);
	assert.equal(validateKeychainConfig({ ...initialKeychainConfig, backMode: "custom", printSides: 2 }), false);
	assert.equal(validateKeychainConfig({ ...initialKeychainConfig, backMode: "white", printSides: 1 }), true);
	assert.equal(validateKeychainConfig({ ...initialKeychainConfig, backMode: "mirror-front", printSides: 2 }), true);
	for (const acrylicId of ["red", "yellow", "orange", "green", "blue", "white", "black"]) assert.equal(validateKeychainConfig({ ...initialKeychainConfig, acrylicId, backMode: "material", printSides: 1 }), true);
	assert.equal(validateKeychainConfig({ ...initialKeychainConfig, front: { transform: { xMm: Infinity, yMm: 0, scale: 1, rotation: 0, flipX: false } } }), false);
	const customBack = { image: { _type: "image", asset: { _ref: "image-demo-200x200-png", _type: "reference" } }, url: "https://cdn.sanity.io/images/p/d/image-demo.png", transform: initialKeychainConfig.front.transform };
	const clearTwoSide = keychainReducer(initialKeychainConfig, { type: "set-face", face: "backCustom", value: customBack });
	assert.equal(validateKeychainConfig({ ...clearTwoSide, printSides: 2, backMode: "custom" }), true);
});

test("die-cut geometry satisfies independent clearance, seam continuity, determinism and forced-rejection checks", () => {
	const makeCircle = (size) => {
		const alpha = new Uint8Array(size * size);
		const r = size * 0.36;
		const c = (size - 1) / 2;
		for (let y = 0; y < size; y += 1) {
			for (let x = 0; x < size; x += 1) {
				if (Math.hypot(x - c, y - c) <= r) alpha[y * size + x] = 1;
			}
		}
		return { width: size, height: size, alpha };
	};
	const smallMask = makeCircle(64);
	const largeMask = makeCircle(256);
	const small = createDieCutGeometry(smallMask, 5, 1.0, 20);
	const large = createDieCutGeometry(largeMask, 5, 1.0, 20);
	const largeRepeat = createDieCutGeometry(largeMask, 5, 1.0, 20);

	// Determinism: identical inputs produce byte-identical serialized outerPath and hole
	assert.equal(large.outerPath, largeRepeat.outerPath);
	assert.deepEqual(large.hole, largeRepeat.hole);

	assert.equal(small.borderMm, 2);
	assert.equal(large.borderMm, 2);
	assert.ok(small.artBoundsMm && large.artBoundsMm);
	assert.ok(Math.abs(small.artBoundsMm.width - large.artBoundsMm.width) < 0.8);
	assert.ok(small.imageBoundsMm && large.imageBoundsMm);

	// Physical measurements via independent oracle (forward & reverse, seam continuity, no self-intersection)
	for (const [label, mask, geo] of [
		["small circle 64", smallMask, small],
		["large circle 256", largeMask, large],
	]) {
		const m = measureContourAgainstAlpha({
			outerPath: geo.outerPath,
			hole: geo.hole,
			mask,
			imageBoundsMm: geo.imageBoundsMm,
			expectedBorderMm: 2.0,
			toleranceMm: 0.10,
			expectedSizeMm: 50,
			exceptionZones: geo.exceptionZones,
		});
		assert.equal(m.ok, true, `${label}: ${m.reasons.join("; ")}`);
		assert.equal(m.isClosed, true);
		assert.equal(m.selfIntersectionCount, 0);
		assert.equal(m.clippedPixelCount, 0);
		assert.ok(m.ordinaryMinMm >= 1.90 && m.ordinaryMaxMm <= 2.10, `${label} ord=[${m.ordinaryMinMm}, ${m.ordinaryMaxMm}]`);
		assert.ok(m.reverseMaxMm <= 2.10, `${label} reverseMax=${m.reverseMaxMm}`);
		assert.ok(m.seamKinkDeg <= 5.0, `${label} seamKink=${m.seamKinkDeg}`);
		assert.ok(m.maxJoinKinkDeg <= 5.0, `${label} joinKink=${m.maxJoinKinkDeg}`);
	}

	// Forced rejection: unsafe inward perturbation is rejected by in-solver validation gate
	assert.throws(
		() => createDieCutGeometry(largeMask, 5, 1.0, 20, { forceInvalidPerturbationMm: 0.45 }),
		/viền an toàn|tự giao|lấn vào/,
	);

	// Verify asymmetric transparent margins map tight opaque sub-rectangle 1:1 onto artBoundsMm
	const padded = { width: 120, height: 100, alpha: new Uint8Array(120 * 100) };
	for (let y = 10; y < 70; y += 1) {
		for (let x = 30; x < 90; x += 1) {
			padded.alpha[y * 120 + x] = 1;
		}
	}
	const paddedGeo = createDieCutGeometry(padded, 5, 1.0, 20);
	assert.ok(paddedGeo.artBoundsMm && paddedGeo.imageBoundsMm);
	const mappedLeft = paddedGeo.imageBoundsMm.x + (30 / 120) * paddedGeo.imageBoundsMm.width;
	const mappedTop = paddedGeo.imageBoundsMm.y + (10 / 100) * paddedGeo.imageBoundsMm.height;
	const mappedWidth = (60 / 120) * paddedGeo.imageBoundsMm.width;
	const mappedHeight = (60 / 100) * paddedGeo.imageBoundsMm.height;
	assert.ok(Math.abs(mappedLeft - paddedGeo.artBoundsMm.x) < 1e-6);
	assert.ok(Math.abs(mappedTop - paddedGeo.artBoundsMm.y) < 1e-6);
	assert.ok(Math.abs(mappedWidth - paddedGeo.artBoundsMm.width) < 1e-6);
	assert.ok(Math.abs(mappedHeight - paddedGeo.artBoundsMm.height) < 1e-6);
});

test("worker results publish only for the latest geometry revision", () => {
	assert.equal(isLatestGeometryRevision(8, 8), true);
	assert.equal(isLatestGeometryRevision(7, 8), false);
	assert.equal(isLatestGeometryRevision(-1, 8), false);
});

test("geometry oracle validates known circle and rounded-rectangle distances and detects local defects", () => {
	// 1. Known analytical circle: 100x100 mask mapped to 20x20 mm, filled circle radius 6 mm centered at (10,10).
	// Offset circle of radius 8 mm should have exact clearance ~ 2.00 mm (within pixel quantization ~ 0.1 mm on 0.2 mm/px).
	const makeCircleMask = (size, rPx) => {
		const alpha = new Uint8Array(size * size);
		const c = size / 2;
		for (let y = 0; y < size; y += 1) {
			for (let x = 0; x < size; x += 1) {
				if (Math.hypot(x + 0.5 - c, y + 0.5 - c) <= rPx) alpha[y * size + x] = 1;
			}
		}
		return { width: size, height: size, alpha };
	};
	const circleMask = makeCircleMask(200, 60); // 0.1 mm/px -> 6 mm radius
	const circleBounds = { x: 10, y: 10, width: 20, height: 20 }; // center at (20, 20)
	const circlePath = "M 28 20 A 8 8 0 1 0 12 20 A 8 8 0 1 0 28 20 Z";
	const cleanCircle = measureContourAgainstAlpha({
		outerPath: circlePath,
		hole: { cx: 20, cy: 10.5, radiusMm: 2 },
		mask: circleMask,
		imageBoundsMm: circleBounds,
		expectedBorderMm: 2.0,
		toleranceMm: 0.10,
		exceptionZones: [{ kind: "circle", cx: 20, cy: 10.5, radiusMm: 4 }],
	});
	assert.equal(cleanCircle.clippedPixelCount, 0);
	assert.equal(cleanCircle.missingComponentCount, 0);
	assert.equal(cleanCircle.selfIntersectionCount, 0);
	assert.equal(cleanCircle.isClosed, true);
	assert.ok(Math.abs(cleanCircle.ordinaryMinMm - 2.0) < 0.08, `circle min=${cleanCircle.ordinaryMinMm}`);
	assert.ok(Math.abs(cleanCircle.ordinaryMaxMm - 2.0) < 0.08, `circle max=${cleanCircle.ordinaryMaxMm}`);

	// 2. Known analytical rounded rectangle: exact solid rectangle 10x6 mm at [10..20] x [12..18]
	// Offset by 2 mm is a rounded rectangle [8..22] x [10..20] with corner radius 2 mm -> exact distance = 2.000 mm!
	const rectMask = { width: 100, height: 60, alpha: new Uint8Array(6000).fill(1) };
	const rectBounds = { x: 10, y: 12, width: 10, height: 6 };
	const roundedRectPath = [
		"M 10 10",
		"L 20 10",
		"A 2 2 0 0 1 22 12",
		"L 22 18",
		"A 2 2 0 0 1 20 20",
		"L 10 20",
		"A 2 2 0 0 1 8 18",
		"L 8 12",
		"A 2 2 0 0 1 10 10",
		"Z",
	].join(" ");
	const cleanRect = measureContourAgainstAlpha({
		outerPath: roundedRectPath,
		hole: null,
		mask: rectMask,
		imageBoundsMm: rectBounds,
		expectedBorderMm: 2.0,
		toleranceMm: 0.02,
	});
	assert.equal(cleanRect.ok, true, `Expected exact rounded rectangle to pass: ${cleanRect.reasons.join("; ")}`);
	assert.ok(Math.abs(cleanRect.ordinaryMinMm - 2.0) < 0.005, `rect min=${cleanRect.ordinaryMinMm}`);
	assert.ok(Math.abs(cleanRect.ordinaryMaxMm - 2.0) < 0.005, `rect max=${cleanRect.ordinaryMaxMm}`);
	assert.ok(Math.abs(cleanRect.reverseMaxMm - 2.0) < 0.005, `rect reverseMax=${cleanRect.reverseMaxMm}`);

	// 3. Detect local inward dent even when bounding box and segment count match
	const dentedRect = [
		"M 10 10",
		"L 14 10",
		"L 15 10.6", // 0.6 mm inward dent on top edge (bounds still [8..22]x[10..20])
		"L 16 10",
		"L 20 10",
		"A 2 2 0 0 1 22 12",
		"L 22 18",
		"A 2 2 0 0 1 20 20",
		"L 10 20",
		"A 2 2 0 0 1 8 18",
		"L 8 12",
		"A 2 2 0 0 1 10 10",
		"Z",
	].join(" ");
	const dentRes = measureContourAgainstAlpha({
		outerPath: dentedRect,
		hole: null,
		mask: rectMask,
		imageBoundsMm: rectBounds,
		expectedBorderMm: 2.0,
		toleranceMm: 0.10,
	});
	assert.equal(dentRes.ok, false);
	assert.ok(dentRes.allMinMm < 1.5, `Expected dent < 1.5 mm, got ${dentRes.allMinMm}`);

	// 4. Detect local outward bulge even when overall width/height bounds are preserved
	const bulgedRect = [
		"M 10 10",
		"L 14 10",
		"L 15 9.4", // 0.6 mm outward bulge
		"L 16 10",
		"L 20 10",
		"A 2 2 0 0 1 22 12",
		"L 22 18",
		"A 2 2 0 0 1 20 20",
		"L 10 20",
		"A 2 2 0 0 1 8 18",
		"L 8 12",
		"A 2 2 0 0 1 10 10",
		"Z",
	].join(" ");
	const bulgeRes = measureContourAgainstAlpha({
		outerPath: bulgedRect,
		hole: null,
		mask: rectMask,
		imageBoundsMm: rectBounds,
		expectedBorderMm: 2.0,
		toleranceMm: 0.10,
	});
	assert.equal(bulgeRes.ok, false);
	assert.ok(bulgeRes.ordinaryMaxMm > 2.5, `Expected bulge > 2.5 mm, got ${bulgeRes.ordinaryMaxMm}`);

	// 5. Detect missing accent (second disconnected component outside contour)
	const accentMask = { width: 140, height: 60, alpha: new Uint8Array(140 * 60) };
	for (let y = 0; y < 60; y += 1) {
		for (let x = 0; x < 100; x += 1) accentMask.alpha[y * 140 + x] = 1;
	}
	for (let y = 20; y < 30; y += 1) {
		for (let x = 130; x < 138; x += 1) accentMask.alpha[y * 140 + x] = 1;
	}
	const missingAccentRes = measureContourAgainstAlpha({
		outerPath: roundedRectPath,
		hole: null,
		mask: accentMask,
		imageBoundsMm: { x: 10, y: 12, width: 14, height: 6 },
		expectedBorderMm: 2.0,
		toleranceMm: 0.10,
	});
	assert.equal(missingAccentRes.ok, false);
	assert.equal(missingAccentRes.missingComponentCount, 1);
	assert.ok(missingAccentRes.clippedPixelCount > 0);

	// 6. Detect open seam (missing Z / gap at closure)
	const openPath = "M 10 10 L 20 10 L 22 12 L 22 18 L 20 20 L 10 20 L 8 18 L 8 12";
	const openRes = measureContourAgainstAlpha({
		outerPath: openPath,
		hole: null,
		mask: rectMask,
		imageBoundsMm: rectBounds,
		expectedBorderMm: 2.0,
		toleranceMm: 0.10,
	});
	assert.equal(openRes.ok, false);
	assert.equal(openRes.isClosed, false);
	assert.ok(openRes.seamGapMm > 1.0);

	// 7. Detect self-intersection (bowtie loop)
	const bowtiePath = "M 8 10 L 22 20 L 22 10 L 8 20 Z";
	const selfRes = measureContourAgainstAlpha({
		outerPath: bowtiePath,
		hole: null,
		mask: rectMask,
		imageBoundsMm: rectBounds,
		expectedBorderMm: 2.0,
		toleranceMm: 0.10,
	});
	assert.equal(selfRes.ok, false);
	assert.ok(selfRes.selfIntersectionCount > 0);

	// 8. Detect hole collision with artwork (< 0.50 mm clearance from hole edge)
	const holeCollideRes = measureContourAgainstAlpha({
		outerPath: roundedRectPath,
		hole: { cx: 15, cy: 11.5, radiusMm: 2 }, // hole bottom at 13.5 overlaps rect top at 12
		mask: rectMask,
		imageBoundsMm: rectBounds,
		expectedBorderMm: 2.0,
		toleranceMm: 0.10,
	});
	assert.equal(holeCollideRes.ok, false);
	assert.ok(holeCollideRes.holeEdgeToArtMm < 0.5);

	// 9. Verify parser produces valid dense subpaths
	const parsed = parseSvgPathToSubpaths(roundedRectPath);
	assert.equal(parsed.length, 1);
	assert.equal(parsed[0].closedByZ, true);
});

test("die-cut border policy enforces 0.5 mm step, 4.5 mm max at 3 cm, 6 mm max otherwise, v1 legacy adjustments and fingerprint rules", async () => {
	process.env.NEXT_PUBLIC_SANITY_PROJECT_ID = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "abc123";
	process.env.NEXT_PUBLIC_SANITY_DATASET = process.env.NEXT_PUBLIC_SANITY_DATASET || "production";
	const { toSnapshotConfig } = await import("../../utils/keychain/snapshotConfig.ts");
	assert.equal(getMaxDieCutBorderMm(3), 4.5);
	for (const sizeCm of [4, 5, 6, 7, 8, 9, 10]) {
		assert.equal(getMaxDieCutBorderMm(sizeCm), 6.0);
	}

	// Cover exact v1 values: 0, 3, 5, 17, 20, 48, 60, 80 at 3 cm and 5 cm
	const expectedAt5 = [
		[0, 5, 0.5],
		[3, 5, 0.5],
		[5, 5, 0.5],
		[17, 15, 1.5],
		[20, 20, 2.0],
		[48, 50, 5.0],
		[60, 60, 6.0],
		[80, 60, 6.0],
	];
	for (const [rawPx, expPx, expMm] of expectedAt5) {
		assert.equal(normalizeDieCutBorderPx(rawPx, 5), expPx, `5cm raw=${rawPx}`);
		assert.equal(getEffectiveDieCutBorderMm({ sizeCm: 5, cutBorderPx: rawPx }), expMm);
	}
	assert.equal(normalizeDieCutBorderPx(48, 3), 45);
	assert.equal(normalizeDieCutBorderPx(60, 3), 45);
	assert.equal(normalizeDieCutBorderPx(80, 3), 45);
	assert.equal(normalizeDieCutBorderPx(20, 3), 20);

	// Size change from 5 cm (6.0 mm) -> 3 cm clamps to 4.5 mm
	let state = keychainReducer(initialKeychainConfig, { type: "select-die-cut" });
	assert.equal(state.cutBorderPx, 20);
	state = keychainReducer(state, { type: "set-cut-border", cutBorderPx: 60 });
	assert.equal(state.cutBorderPx, 60);
	state = keychainReducer(state, { type: "set-size", sizeCm: 3 });
	assert.equal(state.cutBorderPx, 45);

	// Legacy v1 load adjustment: original snapshot intact, adjusted draft gets distinct fingerprint
	const legacyConfig = {
		...initialKeychainConfig,
		shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
		sizeCm: 5,
		cutBorderPx: 0,
		front: {
			url: "https://cdn.sanity.io/images/p/d/legacy.png",
			transform: { xMm: 4, yMm: -3, scale: 1.4, rotation: 90, flipX: true },
		},
	};
	const beforeJson = JSON.stringify(legacyConfig);
	const { config: normalized, adjustment } = normalizeDieCutDraftConfig(legacyConfig);
	assert.equal(JSON.stringify(legacyConfig), beforeJson, "saved legacy config is never mutated");
	assert.equal(adjustment.adjusted, true);
	assert.equal(adjustment.borderAdjusted, true);
	assert.equal(adjustment.transformAdjusted, true);
	assert.equal(adjustment.oldBorderMm, 0);
	assert.equal(adjustment.newBorderMm, 0.5);
	assert.match(adjustment.summaryVi, /0\.0 mm.*0\.5 mm/);
	assert.equal(normalized.cutBorderPx, 5);
	assert.deepEqual(normalized.front.transform, { xMm: 0, yMm: 0, scale: 1, rotation: 90, flipX: true });
	// Fingerprint differs -> adjusted draft cannot reuse stale saved share link
	assert.notEqual(
		createKeychainRequestFingerprint(toSnapshotConfig(legacyConfig)),
		createKeychainRequestFingerprint(toSnapshotConfig(normalized)),
	);

	// Unchanged valid v1 die-cut config preserves identical fingerprint for snapshot reuse
	const validConfig = {
		...initialKeychainConfig,
		shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
		sizeCm: 5,
		cutBorderPx: 20,
		front: {
			url: "https://cdn.sanity.io/images/p/d/valid.png",
			transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false },
		},
	};
	const { config: unchanged, adjustment: noAdj } = normalizeDieCutDraftConfig(validConfig);
	assert.equal(noAdj.adjusted, false);
	assert.equal(
		createKeychainRequestFingerprint(toSnapshotConfig(validConfig)),
		createKeychainRequestFingerprint(toSnapshotConfig(unchanged)),
	);

	// Fixed-frame border controls keep unchanged pixel behavior (0..maxFrame, step 1)
	const frameConfig = { ...initialKeychainConfig, shape: { type: "frame", frameId: "heart" } };
	const frameZero = keychainReducer(frameConfig, { type: "set-cut-border", cutBorderPx: 0 });
	assert.equal(frameZero.cutBorderPx, 0);
	const frameOdd = keychainReducer(frameConfig, { type: "set-cut-border", cutBorderPx: 17 });
	assert.equal(frameOdd.cutBorderPx, 17);
});

test("die-cut front locks independent pan/zoom while keeping rotation, flip, reset, custom back and fixed frames editable", () => {
	// Entry with existing pan/zoom resets xMm/yMm/scale while keeping rotation/flip
	const frameBase = { ...initialKeychainConfig, shape: { type: "frame", frameId: "heart" } };
	const pannedFrame = keychainReducer(frameBase, {
		type: "set-face",
		face: "front",
		value: {
			url: "blob:front",
			transform: { xMm: 5, yMm: -4, scale: 1.5, rotation: 90, flipX: true },
		},
	});
	const enteredDieCut = keychainReducer(pannedFrame, { type: "select-die-cut" });
	assert.deepEqual(enteredDieCut.front.transform, {
		xMm: 0,
		yMm: 0,
		scale: 1,
		rotation: 90,
		flipX: true,
	});

	// Attempting to pan or zoom die-cut front is locked by the reducer
	const attemptedPanZoom = keychainReducer(enteredDieCut, {
		type: "set-face",
		face: "front",
		value: {
			...enteredDieCut.front,
			transform: { xMm: 8, yMm: 6, scale: 2.0, rotation: 180, flipX: false },
		},
	});
	assert.deepEqual(attemptedPanZoom.front.transform, {
		xMm: 0,
		yMm: 0,
		scale: 1,
		rotation: 180,
		flipX: false,
	});

	// Custom back remains fully pan/zoom/rotate/flip editable in die-cut mode
	const editedBack = keychainReducer(attemptedPanZoom, {
		type: "set-face",
		face: "backCustom",
		value: {
			url: "blob:back",
			transform: { xMm: 3, yMm: -2, scale: 1.3, rotation: 270, flipX: true },
		},
	});
	assert.deepEqual(editedBack.backCustom.transform, {
		xMm: 3,
		yMm: -2,
		scale: 1.3,
		rotation: 270,
		flipX: true,
	});

	// Fixed frame front remains fully editable
	const backToFrame = keychainReducer(editedBack, { type: "select-frame", frameId: "heart" });
	const pannedAgain = keychainReducer(backToFrame, {
		type: "set-face",
		face: "front",
		value: {
			...backToFrame.front,
			transform: { xMm: 4, yMm: 2, scale: 1.25, rotation: 0, flipX: false },
		},
	});
	assert.equal(pannedAgain.front.transform.xMm, 4);
	assert.equal(pannedAgain.front.transform.scale, 1.25);
});

test("orientation transforms preserve aspect ratio on padded non-square art and bump geometry revision without retracing on camera/back changes", () => {
	// Padded non-square 160x100 fixture
	const fx = createSyntheticAsymmetricWhiteEdgedFixture(160, 100);
	const baseMask = { width: fx.width, height: fx.height, alpha: fx.alpha };

	// 90° turn swaps oriented dimensions without stretching original drawnWidth/drawnHeight
	const rot90 = transformAlphaMask(baseMask, { rotation: 90, flipX: false });
	assert.equal(rot90.width, 100);
	assert.equal(rot90.height, 160);
	assert.equal(rot90.sourcePlacement.drawnWidthPx, 160);
	assert.equal(rot90.sourcePlacement.drawnHeightPx, 100);

	// Horizontal flip preserves dimensions and reflects pixels
	const flipped = transformAlphaMask(baseMask, { rotation: 0, flipX: true });
	assert.equal(flipped.width, 160);
	assert.equal(flipped.height, 100);
	assert.equal(flipped.sourcePlacement.flipX, true);

	// Combined 270° + flipX
	const combo = transformAlphaMask(baseMask, { rotation: 270, flipX: true });
	assert.equal(combo.width, 100);
	assert.equal(combo.height, 160);
	assert.equal(combo.sourcePlacement.rotation, 270);
	assert.equal(combo.sourcePlacement.flipX, true);

	// Legacy non-right angle (30°) computes exact rotated bounds without distorting aspect ratio
	const legacyAngle = computeOrientedAlphaLayout(160, 100, 2048, { rotation: 30, flipX: false });
	assert.ok(legacyAngle.orientedWidth > 160 && legacyAngle.orientedHeight > 100);
	assert.ok(Math.abs(legacyAngle.drawnWidthPx / legacyAngle.drawnHeightPx - 1.6) < 1e-6);

	// State geometry revision bumps on rotation/flip/reset in die-cut mode, NOT on view/preview/backCustom
	let sess = sessionReducer(initialKeychainSession, {
		type: "set-face",
		face: "front",
		value: { url: "blob:art", transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
	});
	sess = sessionReducer(sess, { type: "select-die-cut" });
	const revBase = sess.revisions.geometry;

	// Rotate 90° -> bumps geometry revision
	sess = sessionReducer(sess, {
		type: "set-face",
		face: "front",
		value: { ...sess.config.front, transform: { ...sess.config.front.transform, rotation: 90 } },
	});
	assert.equal(sess.revisions.geometry, revBase + 1);

	// Flip -> bumps geometry revision
	sess = sessionReducer(sess, {
		type: "set-face",
		face: "front",
		value: { ...sess.config.front, transform: { ...sess.config.front.transform, flipX: true } },
	});
	assert.equal(sess.revisions.geometry, revBase + 2);

	// View / preview / custom back changes do NOT bump geometry revision
	sess = sessionReducer(sess, { type: "set-view", view: "back" });
	sess = sessionReducer(sess, { type: "set-preview", preview: "3d" });
	sess = sessionReducer(sess, {
		type: "set-face",
		face: "backCustom",
		value: { url: "blob:back", transform: { xMm: 2, yMm: 1, scale: 1.2, rotation: 90, flipX: false } },
	});
	assert.equal(sess.revisions.geometry, revBase + 2);

	// Reset front orientation -> bumps geometry revision once
	sess = sessionReducer(sess, {
		type: "set-face",
		face: "front",
		value: { ...sess.config.front, transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
	});
	assert.equal(sess.revisions.geometry, revBase + 3);
});

test("die-cut handles sizes 3-10 cm, min/default/max borders, diagonals, thin strokes, bridging, U-notch, voids, point contacts, wide/tall/top-heavy shapes", () => {
	// 1. Synthetic asymmetric white-edged padded fixture across sizes 3, 5, 10 cm and min/default/max borders
	const fx = createSyntheticAsymmetricWhiteEdgedFixture(320, 240);
	const fxMask = { width: fx.width, height: fx.height, alpha: fx.alpha };
	for (const [sizeCm, padPx, expectedBorderMm] of [
		[3, 5, 0.5],
		[3, 20, 2.0],
		[3, 45, 4.5],
		[5, 5, 0.5],
		[5, 20, 2.0],
		[5, 60, 6.0],
		[10, 5, 0.5],
		[10, 20, 2.0],
		[10, 60, 6.0],
	]) {
		const geo = createDieCutGeometry(fxMask, sizeCm, 1.0, padPx);
		const m = measureContourAgainstAlpha({
			outerPath: geo.outerPath,
			hole: geo.hole,
			mask: fxMask,
			imageBoundsMm: geo.imageBoundsMm,
			expectedBorderMm,
			toleranceMm: 0.10,
			expectedSizeMm: sizeCm * 10,
			exceptionZones: geo.exceptionZones,
		});
		assert.equal(m.ok, true, `fx ${sizeCm}cm ${expectedBorderMm}mm: ${m.reasons.join("; ")}`);
		assert.equal(m.subpathCount, 1, "interior void creates zero additional outer subpaths");
		assert.ok(m.holeEdgeToArtMm >= 0.50);
		assert.ok(m.holeWallMinMm >= 1.85);
	}

	// 2. Diagonal edges (45° diamond), thin 1px stroke, wide 4:1, tall 1:4, top-heavy T at 3cm 0.5mm, point contact
	const diamond = (() => {
		const s = 160, a = new Uint8Array(s * s), c = 80;
		for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (Math.abs(x - c) + Math.abs(y - c) <= 50) a[y * s + x] = 1;
		return { width: s, height: s, alpha: a };
	})();
	const wide = (() => {
		const w = 240, h = 60, a = new Uint8Array(w * h);
		for (let y = 10; y < 50; y++) for (let x = 10; x < 230; x++) a[y * w + x] = 1;
		return { width: w, height: h, alpha: a };
	})();
	const tall = (() => {
		const w = 60, h = 240, a = new Uint8Array(w * h);
		for (let y = 10; y < 230; y++) for (let x = 10; x < 50; x++) a[y * w + x] = 1;
		return { width: w, height: h, alpha: a };
	})();
	const topHeavyT = (() => {
		const w = 120, h = 120, a = new Uint8Array(w * h);
		for (let y = 8; y < 38; y++) for (let x = 8; x < 112; x++) a[y * w + x] = 1;
		for (let y = 38; y < 112; y++) for (let x = 44; x < 76; x++) a[y * w + x] = 1;
		return { width: w, height: h, alpha: a };
	})();
	const thinStroke = (() => {
		const w = 200, h = 200, a = new Uint8Array(w * h);
		for (let y = 60; y < 160; y++) for (let x = 40; x < 160; x++) a[y * w + x] = 1;
		for (let y = 30; y < 60; y++) a[y * w + 100] = 1;
		return { width: w, height: h, alpha: a };
	})();
	const pointContact = (() => {
		const w = 100, h = 100, a = new Uint8Array(w * h);
		for (let y = 10; y < 50; y++) for (let x = 10; x < 50; x++) a[y * w + x] = 1;
		for (let y = 50; y < 90; y++) for (let x = 50; x < 90; x++) a[y * w + x] = 1;
		return { width: w, height: h, alpha: a };
	})();

	for (const [label, mask, sizeCm, padPx] of [
		["45° diamond", diamond, 5, 20],
		["wide 4:1 3cm 0.5mm", wide, 3, 5],
		["tall 1:4 3cm 0.5mm", tall, 3, 5],
		["top-heavy T 3cm 0.5mm", topHeavyT, 3, 5],
		["1px thin stroke", thinStroke, 5, 20],
		["point contact", pointContact, 5, 20],
	]) {
		const geo = createDieCutGeometry(mask, sizeCm, 1.0, padPx);
		const m = measureContourAgainstAlpha({
			outerPath: geo.outerPath,
			hole: geo.hole,
			mask,
			imageBoundsMm: geo.imageBoundsMm,
			expectedBorderMm: geo.borderMm,
			toleranceMm: 0.10,
			expectedSizeMm: sizeCm * 10,
			exceptionZones: geo.exceptionZones,
		});
		assert.equal(m.ok, true, `${label}: ${m.reasons.join("; ")}`);
	}

	// 3. Residual gap bridging: <= 1.0 mm joins locally; > 1.0 mm rejects with Vietnamese remedy
	const nearAccent = (() => {
		const w = 120, h = 80, a = new Uint8Array(w * h);
		for (let y = 10; y < 70; y++) for (let x = 10; x < 80; x++) a[y * w + x] = 1;
		for (let y = 30; y < 50; y++) for (let x = 90; x < 110; x++) a[y * w + x] = 1;
		return { width: w, height: h, alpha: a };
	})();
	const bridgedGeo = createDieCutGeometry(nearAccent, 5, 1.0, 20);
	assert.ok(bridgedGeo.exceptionZones.some((z) => z.reason === "bridge"));
	const bridgedMeasured = measureContourAgainstAlpha({
		outerPath: bridgedGeo.outerPath,
		hole: bridgedGeo.hole,
		mask: nearAccent,
		imageBoundsMm: bridgedGeo.imageBoundsMm,
		expectedBorderMm: 2.0,
		toleranceMm: 0.10,
		expectedSizeMm: 50,
		exceptionZones: bridgedGeo.exceptionZones,
	});
	assert.equal(bridgedMeasured.ok, true, bridgedMeasured.reasons.join("; "));
	assert.equal(bridgedMeasured.missingComponentCount, 0);

	const farIsland = (() => {
		const w = 140, h = 80, a = new Uint8Array(w * h);
		for (let y = 10; y < 70; y++) for (let x = 10; x < 70; x++) a[y * w + x] = 1;
		for (let y = 30; y < 50; y++) for (let x = 95; x < 130; x++) a[y * w + x] = 1;
		return { width: w, height: h, alpha: a };
	})();
	assert.throws(() => createDieCutGeometry(farIsland, 5, 1.0, 20), /nhiều mảnh rời|khung có sẵn/);

	// 4. Broad U-notch stays genuinely OPEN (notch center lies outside the outer polygon!)
	const uNotch = (() => {
		const w = 160, h = 120, a = new Uint8Array(w * h);
		for (let y = 75; y < 110; y++) for (let x = 10; x < 150; x++) a[y * w + x] = 1;
		for (let y = 10; y < 75; y++) for (let x = 10; x < 40; x++) a[y * w + x] = 1;
		for (let y = 10; y < 75; y++) for (let x = 120; x < 150; x++) a[y * w + x] = 1;
		return { width: w, height: h, alpha: a };
	})();
	const uGeo = createDieCutGeometry(uNotch, 5, 1.0, 20);
	const uSub = parseSvgPathToSubpaths(uGeo.outerPath)[0];
	// Center of the broad open U-notch (source pixel x=80, y=35) must remain OUTSIDE the contour
	const notchTestX = uGeo.imageBoundsMm.x + (80 / 160) * uGeo.imageBoundsMm.width;
	const notchTestY = uGeo.imageBoundsMm.y + (35 / 120) * uGeo.imageBoundsMm.height;
	// Lug is over one of the arms or shifted; verify notch interior below top arms stays open
	assert.equal(pointInPolygon(notchTestX, notchTestY, uSub.points), false, "broad U-notch interior must remain open");

	// 5. Empty mask rejects with Vietnamese guidance
	assert.throws(
		() => createDieCutGeometry({ width: 32, height: 32, alpha: new Uint8Array(1024) }, 5, 1.0, 20),
		/rỗng|khung có sẵn/,
	);
});

test("pending, invalid, and superseded die-cut geometry blocks export, preserves artwork on fallback, and keeps preflight advisory", () => {
	const dieCutConfig = {
		...initialKeychainConfig,
		shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
		front: { url: "blob:real-art", transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
	};
	const hasBlob = (url) => url === "blob:real-art";

	// Pending / superseded geometry blocks export
	const pendingBlocker = getExportBlocker({
		config: dieCutConfig,
		hasLocalBlob: hasBlob,
		dieCutReady: false,
		dieCutStatus: "processing",
	});
	assert.equal(pendingBlocker?.code, "processing");

	// Invalid/error geometry blocks export with actionable remedy
	const errBlocker = getExportBlocker({
		config: dieCutConfig,
		hasLocalBlob: hasBlob,
		dieCutReady: false,
		dieCutStatus: "error",
		dieCutError: "Ảnh có nhiều mảnh rời quá xa nhau.",
	});
	assert.equal(errBlocker?.code, "die-cut-error");
	assert.equal(errBlocker?.action, "open-shape");

	// Fallback to fixed frame preserves front artwork untouched and unblocks export
	const fallbackFrame = keychainReducer(dieCutConfig, { type: "select-frame", frameId: "heart" });
	assert.equal(fallbackFrame.front.url, "blob:real-art");
	assert.equal(
		getExportBlocker({ config: fallbackFrame, hasLocalBlob: hasBlob, dieCutReady: true }),
		null,
	);

	// Ready die-cut with unrelated draft preflight warning stays exportable (preflight is advisory)
	const preflight = evaluateTechnicalPreflight({
		config: dieCutConfig,
		designRevision: 1,
		geometryRevision: 1,
		activeVariantId: "A",
		activeView: "front",
		frontAlphaKind: "opaque",
		dieCutStatus: "ready",
		dieCutReady: true,
	});
	assert.ok(preflight.issues.some((i) => i.code === "ART_OPAQUE_DIECUT"));
	assert.equal(
		getExportBlocker({ config: dieCutConfig, hasLocalBlob: hasBlob, dieCutReady: true, dieCutStatus: "ready" }),
		null,
	);
});
