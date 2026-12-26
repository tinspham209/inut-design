import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
	DRAFT_INSPECTION_LABEL_VI,
} from "../../data/keychain/workshopProfiles.ts";
import { initialKeychainConfig } from "../../components/keychain-builder/hooks/useKeychainState.ts";
import { computeKeychain2dLayout } from "../../components/keychain-builder/render/render2d.ts";
import {
	computeEffectiveSourceDpi,
	computePhysicalDimensions,
	estimateSvgPathBounds,
} from "../../components/keychain-builder/inspection/dimensions.ts";
import { analyzeAlphaBuffer } from "../../components/keychain-builder/inspection/whiteMask.ts";
import { evaluateTechnicalPreflight } from "../../components/keychain-builder/inspection/preflight.ts";
import { getExportBlocker } from "../../components/keychain-builder/image/inputSelection.ts";
import { createKeychainRequestFingerprint } from "../../utils/keychain/requestFingerprint.ts";
import { STAGE_BACKDROPS } from "../../components/keychain-builder/preview/stageView.ts";
import {
	getContrastRatio,
	getOrientationChipText,
	TECHNICAL_OVERLAY_PALETTE,
} from "../../components/keychain-builder/inspection/overlay2d.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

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
	cutPath: "M 0 0 L 46 0 L 46 50 L 0 50 Z",
	printPath: "M 0 0 L 46 0 L 46 50 L 0 50 Z",
	hole: { cx: 23, cy: 4, radiusMm: 2 },
	source: "",
	artBoundsMm: { x: 6, y: 12, width: 34, height: 34 },
	imageBoundsMm: { x: 2, y: 8, width: 42, height: 42 },
	lugRadiusMm: 4,
	borderMm: 2,
};

test("1.1 draft workshop profile stays versioned, frozen, unapproved-draft, and isolated from catalog/config v1", async () => {
	const profile = DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT;
	assert.equal(profile.id, "inut-acrylic-standard-draft");
	assert.equal(profile.revision, "draft-v1");
	assert.equal(profile.approval, "unapproved-draft");
	assert.equal(profile.labelVi, DRAFT_INSPECTION_LABEL_VI);
	assert.equal(Object.isFrozen(profile), true);
	assert.equal(profile.holeDiameterMm, 4);
	assert.equal(profile.sopTargetOuterLugWidthMm, 8);
	assert.equal(profile.minLigamentMm, 1.5);
	assert.deepEqual(profile.recommendedClearBorderMm, { min: 1.5, max: 2.0 });
	assert.equal(profile.warnSourceDpi, 250);
	assert.equal(profile.errorSourceDpi, 150);
	assert.equal(profile.silhouetteAlphaThreshold, 16);
	assert.deepEqual(
		[...profile.unresolvedBlockers],
		["B01", "B02", "B03", "B04", "B05", "B06", "B07", "B08", "B09", "B10", "B11", "B12", "B13"],
	);
	assert.doesNotMatch(JSON.stringify(profile), /Sẵn sàng in|Đạt chuẩn máy cắt/i);

	// Catalog & KeychainConfig v1 remain decoupled
	const typesSource = await readFile(path.join(root, "components/keychain-builder/types.ts"), "utf8");
	assert.doesNotMatch(typesSource, /workshopProfile|unapproved-draft/);
	const catalogSource = await readFile(path.join(root, "data/keychain/catalog.ts"), "utf8");
	assert.match(catalogSource, /approval: "unapproved-demo"/);
	assert.doesNotMatch(catalogSource, /workshopProfile|draft-v1/);
});

test("1.2 computeKeychain2dLayout preserves identical projection math and dimensions report truthful mm/lug/border metrics", () => {
	const heartFrameConfig = {
		...initialKeychainConfig,
		ringId: "ring-01",
		shape: { type: "frame", frameId: "heart" },
	};
	const layout = computeKeychain2dLayout(600, 600, HEART_FRAME, heartFrameConfig, {
		width: 431,
		height: 536,
		hasConnectors: true,
	});
	assert.ok(layout.pxPerUnit > 0);
	assert.ok(Math.abs(layout.mmPerUnit - 50 / 97) < 1e-9);
	assert.equal(layout.useClassicChain, true);
	assert.ok(layout.frameX > 0 || layout.frameX <= 600);
	assert.ok(layout.holeY > 0 && layout.holeY < 600);

	// Frame print path bounds
	const printBox = estimateSvgPathBounds(HEART_FRAME.printPath);
	assert.ok(printBox && printBox.maxX - printBox.minX > 60 && printBox.maxY - printBox.minY > 55);

	// Frame physical dimensions at 5 cm
	const frameDims = computePhysicalDimensions(HEART_FRAME, {
		...heartFrameConfig,
		sizeCm: 5,
		cutBorderPx: 20,
		material: { thicknessMm: 3 },
	});
	assert.equal(frameDims.approval, "unapproved-draft");
	assert.equal(frameDims.finishedBoundsMm.includesLug, true);
	assert.ok(Math.abs(frameDims.finishedBoundsMm.heightMm - 50) < 0.01);
	assert.ok(frameDims.finishedBoundsMm.widthMm > 40 && frameDims.finishedBoundsMm.widthMm < 44);
	assert.equal(frameDims.holeMetrics.diameterMm, 4);
	// Frame lug arc is 24 SVG units => at 50mm / 97 units ≈ 12.37 mm, contrasted against SOP 8 mm
	assert.ok(Math.abs(frameDims.holeMetrics.outerLugWidthMm - (24 * 50) / 97) < 0.1);
	assert.equal(frameDims.holeMetrics.lugMatchesSopTarget, false);
	assert.equal(frameDims.borderMetrics.kind, "frame-scale-px");
	assert.equal(frameDims.borderMetrics.cutBorderPx, 20);
	assert.equal(frameDims.borderMetrics.printScale, 1);
	assert.match(frameDims.borderMetrics.noteVi, /Không quy đổi sang mm cố định/);
	assert.doesNotMatch(frameDims.borderMetrics.noteVi, /20 px = 2 mm/);

	// Changing cutBorderPx scales frame printable bounds truthfully
	const frameDimsTight = computePhysicalDimensions(HEART_FRAME, {
		...heartFrameConfig,
		sizeCm: 5,
		cutBorderPx: 0,
	});
	assert.ok(frameDimsTight.artworkBoundsMm.widthMm > frameDims.artworkBoundsMm.widthMm);
	assert.equal(frameDimsTight.borderMetrics.printScale, 1.08);

	// Die-cut physical dimensions use exact borderMm & nominal Ø8 mm draft lug (still unapproved-draft, B04/B12 pending)
	const dieCutDims = computePhysicalDimensions(DIECUT_FRAME, {
		...initialKeychainConfig,
		shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
		sizeCm: 5,
		cutBorderPx: 20,
	});
	assert.equal(dieCutDims.borderMetrics.kind, "die-cut-mm");
	assert.equal(dieCutDims.borderMetrics.borderMm, 2);
	assert.equal(dieCutDims.holeMetrics.outerLugWidthMm, 8);
	assert.equal(dieCutDims.holeMetrics.ligamentMm, 2);
	assert.equal(dieCutDims.holeMetrics.lugMatchesSopTarget, true);
	assert.match(dieCutDims.holeMetrics.noteVi, /Ø8\.0 mm.*B04\/B12/);
	assert.equal(dieCutDims.artworkBoundsMm.widthMm, 34);

	// Rear die-cut layout reflects hole center around viewBox midline for hardware & overlay alignment
	const asymDieCutFrame = { ...DIECUT_FRAME, hole: { cx: 18, cy: 4, radiusMm: 2 } };
	const dieCutCfg = { ...initialKeychainConfig, shape: { type: "die-cut", paddingMm: 5, smoothness: 4 } };
	const frontLayout = computeKeychain2dLayout(600, 600, asymDieCutFrame, dieCutCfg, undefined, { side: "front" });
	const backLayout = computeKeychain2dLayout(600, 600, asymDieCutFrame, dieCutCfg, undefined, { side: "back" });
	const midScreenX = frontLayout.frameX + (asymDieCutFrame.viewBox[0] + asymDieCutFrame.viewBox[2] / 2) * frontLayout.pxPerUnit;
	assert.ok(Math.abs((frontLayout.holeX - midScreenX) + (backLayout.holeX - midScreenX)) < 1e-6, "rear die-cut holeX mirrors around frame midline");

	// Rotated/flipped frontPlacementMm keeps effective DPI invariant without pixel-axis stretch
	const rotatedFrame = {
		...DIECUT_FRAME,
		frontPlacementMm: { pivotXMm: 23, pivotYMm: 29, drawnWidthMm: 42, drawnHeightMm: 28, rotation: 90, flipX: true },
	};
	const rotDpi = computeEffectiveSourceDpi(rotatedFrame, dieCutCfg, { width: 1200, height: 800 }, "front");
	assert.ok(rotDpi);
	assert.ok(Math.abs(rotDpi.dpiX - rotDpi.dpiY) < 0.5, "non-square rotated art preserves exact aspect ratio in DPI");
	assert.equal(rotDpi.drawnWidthMm, 42);
	assert.equal(rotDpi.drawnHeightMm, 28);
});

test("1.2 computeEffectiveSourceDpi calculates independent front/custom-back DPI and reacts to transform.scale", () => {
	const highResConfig = {
		...initialKeychainConfig,
		shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
		sizeCm: 5,
		backMode: "custom",
		printSides: 2,
		front: { url: "blob:front", transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
		backCustom: { url: "blob:back", transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
	};

	const frontHigh = computeEffectiveSourceDpi(DIECUT_FRAME, highResConfig, { width: 1000, height: 1000 }, "front");
	assert.ok(frontHigh && frontHigh.effectiveDpi >= 250);
	assert.equal(frontHigh.status, "ok");

	// Zooming artwork larger (scale = 3) spreads same pixels over 3x area -> drops DPI by 3x
	const zoomedConfig = {
		...highResConfig,
		front: { ...highResConfig.front, transform: { ...highResConfig.front.transform, scale: 3 } },
	};
	const frontZoomed = computeEffectiveSourceDpi(DIECUT_FRAME, zoomedConfig, { width: 1000, height: 1000 }, "front");
	assert.ok(frontZoomed && frontZoomed.effectiveDpi < frontHigh.effectiveDpi);
	assert.equal(frontZoomed.status, "warning");

	// Low-res 120x120 fixture on 5 cm keychain triggers error (< 150 DPI)
	const frontLow = computeEffectiveSourceDpi(DIECUT_FRAME, highResConfig, { width: 120, height: 120 }, "front");
	assert.ok(frontLow && frontLow.effectiveDpi < 150);
	assert.equal(frontLow.status, "error");
	assert.match(frontLow.noteVi, /upsampling/i);

	// Custom back is evaluated independently from front
	const backHigh = computeEffectiveSourceDpi(DIECUT_FRAME, highResConfig, { width: 900, height: 900 }, "backCustom");
	assert.ok(backHigh && backHigh.effectiveDpi >= 250);
	assert.equal(backHigh.faceRole, "backCustom");
	assert.equal(backHigh.status, "ok");
});

test("2.1 analyzeAlphaBuffer respects alpha=0/128/255, distinguishes opaque white from empty, excludes hole, detects pre-punch collision, and handles all 5 backModes", () => {
	// 10x10 RGBA buffer:
	// - row 0..3 col 0..9: transparent empty (alpha = 0)
	// - row 4..5 col 0..9: opaque white (#ffffff, alpha = 255)
	// - row 6..7 col 0..9: semi-transparent cyan (alpha = 128)
	// - row 8..9 col 0..9: opaque red (alpha = 255)
	const w = 10;
	const h = 10;
	const rgba = new Uint8ClampedArray(w * h * 4);
	for (let y = 0; y < h; y += 1) {
		for (let x = 0; x < w; x += 1) {
			const o = (y * w + x) * 4;
			if (y === 4 || y === 5) {
				rgba[o] = 255;
				rgba[o + 1] = 255;
				rgba[o + 2] = 255;
				rgba[o + 3] = 255;
			} else if (y === 6 || y === 7) {
				rgba[o] = 0;
				rgba[o + 1] = 200;
				rgba[o + 2] = 255;
				rgba[o + 3] = 128;
			} else if (y === 8 || y === 9) {
				rgba[o] = 220;
				rgba[o + 1] = 40;
				rgba[o + 2] = 40;
				rgba[o + 3] = 255;
			}
		}
	}

	// Hole over transparent region (y=1.5) => NO collision
	const clearHoleResult = analyzeAlphaBuffer(rgba, w, h, { cx: 5, cy: 1.5, radiusPx: 1 }, DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT, {
		side: "front",
		acrylicId: "clear",
		backMode: "through-acrylic",
	});
	assert.equal(clearHoleResult.mode, "artwork-alpha");
	assert.equal(clearHoleResult.holeArtCollision, false);
	assert.equal(clearHoleResult.opaqueWhitePixelCount, 20, "opaque #ffffff pixels are covered");
	assert.equal(clearHoleResult.opaquePixelCount, 40, "20 white + 20 red opaque pixels");
	assert.equal(clearHoleResult.semiTransparentPixelCount, 20, "alpha=128 pixels counted separately");
	assert.equal(clearHoleResult.hasSemiTransparentPixels, true);
	assert.equal(clearHoleResult.isEmpty, false);
	assert.equal(clearHoleResult.maskAlpha[0], 0, "intentional transparency stays uncovered");
	assert.equal(clearHoleResult.maskAlpha[4 * w + 2], 255, "opaque white pixel is covered");
	assert.equal(clearHoleResult.maskAlpha[6 * w + 2], 140, "semi-transparent pixel marked softly");

	// Hole overlapping opaque artwork (y=4.5) => detects HOLE_ART_COLLISION on pre-punch buffer & excludes hole from mask
	const collidingResult = analyzeAlphaBuffer(rgba, w, h, { cx: 5.5, cy: 4.5, radiusPx: 1 }, DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT, {
		side: "front",
		acrylicId: "clear",
		backMode: "custom",
	});
	assert.equal(collidingResult.holeArtCollision, true);
	assert.ok(collidingResult.holeCollisionPixelCount > 0);
	assert.equal(collidingResult.maskAlpha[4 * w + 5], 0, "hole center excluded from white mask");

	// All 5 backModes resolve accurately
	assert.equal(
		analyzeAlphaBuffer(rgba, w, h, null, DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT, {
			side: "back",
			acrylicId: "clear",
			backMode: "white",
		}).coveragePercent,
		100,
	);
	assert.equal(
		analyzeAlphaBuffer(rgba, w, h, null, DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT, {
			side: "back",
			acrylicId: "clear",
			backMode: "material",
		}).mode,
		"no-ink",
	);
	assert.equal(
		analyzeAlphaBuffer(rgba, w, h, null, DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT, {
			side: "back",
			acrylicId: "red",
			backMode: "through-acrylic",
		}).mode,
		"no-ink",
	);
	assert.equal(
		analyzeAlphaBuffer(rgba, w, h, null, DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT, {
			side: "back",
			acrylicId: "clear",
			backMode: "through-acrylic",
		}).mode,
		"artwork-alpha",
	);
	assert.equal(
		analyzeAlphaBuffer(rgba, w, h, null, DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT, {
			side: "back",
			acrylicId: "clear",
			backMode: "mirror-front",
		}).mode,
		"artwork-alpha",
	);
	assert.equal(
		analyzeAlphaBuffer(rgba, w, h, null, DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT, {
			side: "back",
			acrylicId: "clear",
			backMode: "custom",
		}).mode,
		"artwork-alpha",
	);

	// Empty transparent buffer triggers isEmpty = true
	const emptyResult = analyzeAlphaBuffer(new Uint8ClampedArray(w * h * 4), w, h, null);
	assert.equal(emptyResult.isEmpty, true);
	assert.equal(emptyResult.coveragePercent, 0);
});

test("2.2 evaluateTechnicalPreflight covers all 12 Phase 4 codes, bans factory-ready wording, and stays isolated from getExportBlocker/fingerprint", async () => {
	const dimensions = computePhysicalDimensions(HEART_FRAME, initialKeychainConfig);
	const lowDpi = computeEffectiveSourceDpi(DIECUT_FRAME, {
		...initialKeychainConfig,
		shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
	}, { width: 120, height: 120 }, "front");
	assert.ok(lowDpi && lowDpi.effectiveDpi < 150);

	// Case A: Empty demo sample triggers PROFILE_UNAPPROVED, UNAPPROVED_CATALOG_VARIANT, ART_MISSING, DEMO_SAMPLE_ACTIVE, HOLE_CLEARANCE, BACK_ORIENTATION_UNCONFIRMED
	const emptyReport = evaluateTechnicalPreflight({
		config: initialKeychainConfig,
		designRevision: 3,
		geometryRevision: 2,
		activeVariantId: "A",
		activeView: "front",
		isDemoSample: true,
		dimensions,
	});
	assert.equal(emptyReport.approval, "unapproved-draft");
	assert.equal(emptyReport.profileId, "inut-acrylic-standard-draft");
	assert.equal(emptyReport.profileRevision, "draft-v1");
	assert.equal(emptyReport.designRevision, 3);
	assert.equal(emptyReport.geometryRevision, 2);
	assert.equal(emptyReport.activeVariantId, "A");
	assert.equal(emptyReport.status, "draft-errors");
	const emptyCodes = new Set(emptyReport.issues.map((i) => i.code));
	for (const code of [
		"PROFILE_UNAPPROVED",
		"UNAPPROVED_CATALOG_VARIANT",
		"DEMO_SAMPLE_ACTIVE",
		"ART_MISSING",
		"HOLE_CLEARANCE",
		"BACK_ORIENTATION_UNCONFIRMED",
	]) {
		assert.ok(emptyCodes.has(code), `expected ${code}`);
	}

	// Case B: Real artwork die-cut pending/opaque/low-DPI/hole-collision/empty-mask
	const pendingReport = evaluateTechnicalPreflight({
		config: {
			...initialKeychainConfig,
			shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
			front: { url: "blob:real-front", transform: initialKeychainConfig.front.transform },
		},
		designRevision: 7,
		geometryRevision: 4,
		activeVariantId: "B",
		activeView: "front",
		frontAlphaKind: "opaque",
		dieCutStatus: "processing",
		dieCutReady: false,
		frontDpi: lowDpi,
		whiteMask: analyzeAlphaBuffer(
			new Uint8ClampedArray([0, 0, 0, 0, 255, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0]),
			2,
			2,
			{ cx: 1.5, cy: 0.5, radiusPx: 0.6 },
		),
	});
	const pendingCodes = new Set(pendingReport.issues.map((i) => i.code));
	for (const code of [
		"GEOMETRY_PENDING",
		"ART_OPAQUE_DIECUT",
		"SOURCE_DPI_LOW",
		"HOLE_ART_COLLISION",
		"WHITE_MASK_EMPTY",
	]) {
		assert.ok(pendingCodes.has(code), `expected ${code}`);
	}

	// Case C: Degenerate die-cut contour error
	const degenerateReport = evaluateTechnicalPreflight({
		config: {
			...initialKeychainConfig,
			shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
			front: { url: "blob:real-front", transform: initialKeychainConfig.front.transform },
		},
		designRevision: 8,
		geometryRevision: 5,
		activeVariantId: "A",
		activeView: "front",
		dieCutStatus: "error",
		dieCutReady: false,
		dieCutError: "Nhiều mảnh rời",
	});
	assert.ok(degenerateReport.issues.some((i) => i.code === "CONTOUR_DEGENERATE"));

	// Ensure strictly no extra invented codes and no forbidden factory-ready claims
	const allowedCodes = new Set([
		"PROFILE_UNAPPROVED",
		"UNAPPROVED_CATALOG_VARIANT",
		"DEMO_SAMPLE_ACTIVE",
		"ART_MISSING",
		"GEOMETRY_PENDING",
		"CONTOUR_DEGENERATE",
		"ART_OPAQUE_DIECUT",
		"SOURCE_DPI_LOW",
		"HOLE_CLEARANCE",
		"HOLE_ART_COLLISION",
		"BACK_ORIENTATION_UNCONFIRMED",
		"WHITE_MASK_EMPTY",
	]);
	for (const report of [emptyReport, pendingReport, degenerateReport]) {
		for (const issue of report.issues) {
			assert.ok(allowedCodes.has(issue.code), `unexpected code ${issue.code}`);
		}
		assert.doesNotMatch(JSON.stringify(report), /Sẵn sàng in|Đạt chuẩn máy cắt/i);
	}

	// Hard isolation: draft preflight errors (e.g. SOURCE_DPI_LOW < 150 DPI) DO NOT block getExportBlocker
	const realLowDpiConfig = {
		...initialKeychainConfig,
		front: { url: "blob:lowres", transform: initialKeychainConfig.front.transform },
	};
	const lowDpiPreflight = evaluateTechnicalPreflight({
		config: realLowDpiConfig,
		designRevision: 1,
		geometryRevision: 1,
		activeVariantId: "A",
		activeView: "front",
		frontDpi: lowDpi,
	});
	assert.equal(lowDpiPreflight.status, "draft-errors");
	assert.equal(
		getExportBlocker({
			config: realLowDpiConfig,
			hasLocalBlob: (url) => url === "blob:lowres",
		}),
		null,
		"getExportBlocker remains null despite draft SOURCE_DPI_LOW error",
	);

	// Isolation from requestFingerprint and customer-export modules
	const fpBefore = createKeychainRequestFingerprint(realLowDpiConfig);
	const fpAfter = createKeychainRequestFingerprint(realLowDpiConfig);
	assert.equal(fpBefore, fpAfter);

	for (const file of [
		"components/keychain-builder/image/inputSelection.ts",
		"components/keychain-builder/ExportDialog.tsx",
		"components/keychain-builder/CustomerProofDialog.tsx",
		"components/keychain-builder/hooks/useExportDesign.ts",
		"utils/keychainAnalytics.ts",
	]) {
		const content = await readFile(path.join(root, file), "utf8");
		assert.doesNotMatch(
			content,
			/inspection\/preflight|evaluateTechnicalPreflight|workshopProfiles/,
			`${file} must remain isolated from draft technical preflight`,
		);
	}
});

test("3.1 overlay palette satisfies WCAG AA >= 4.5:1 on all 3 stage backdrops and stays isolated from showcase/proof/3D renders", async () => {
	for (const backdropId of ["dark", "neutral", "light"]) {
		const stageBg = STAGE_BACKDROPS[backdropId].surfaceBg;
		const chipContrast = getContrastRatio(
			TECHNICAL_OVERLAY_PALETTE.chipText,
			TECHNICAL_OVERLAY_PALETTE.chipBg.includes("rgba")
				? (() => {
						// Blend translucent chip bg over stage surface bg first, then check text contrast
						const m = TECHNICAL_OVERLAY_PALETTE.chipBg.match(
							/rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)/i,
						);
						const sm = stageBg.match(/^#([0-9a-f]{6})$/i);
						const sn = parseInt(sm[1], 16);
						const a = Number(m[4]);
						const r = Math.round(Number(m[1]) * a + ((sn >> 16) & 255) * (1 - a));
						const g = Math.round(Number(m[2]) * a + ((sn >> 8) & 255) * (1 - a));
						const b = Math.round(Number(m[3]) * a + (sn & 255) * (1 - a));
						return `rgb(${r}, ${g}, ${b})`;
					})()
				: TECHNICAL_OVERLAY_PALETTE.chipBg,
		);
		assert.ok(
			chipContrast >= 4.5,
			`${backdropId} orientation chip contrast ${chipContrast.toFixed(2)}:1 < 4.5:1`,
		);
	}

	assert.match(getOrientationChipText("front", initialKeychainConfig), /Mặt trước/);
	assert.match(getOrientationChipText("back", { ...initialKeychainConfig, backMode: "white" }), /Phủ trắng/);
	assert.match(getOrientationChipText("back", { ...initialKeychainConfig, acrylicId: "red" }), /Màu mica đặc/);
	assert.match(getOrientationChipText("back", { ...initialKeychainConfig, backMode: "custom" }), /Ảnh riêng/);

	// Verify showcase PNG, customer proof, 3D texture, and renderKeychain2d never import overlay code
	for (const file of [
		"components/keychain-builder/render/render2d.ts",
		"components/keychain-builder/render/renderPng.ts",
		"components/keychain-builder/render/renderProof.ts",
		"components/keychain-builder/render/render3dTexture.ts",
		"components/keychain-builder/render/proofMetadata.ts",
	]) {
		const content = await readFile(path.join(root, file), "utf8");
		assert.doesNotMatch(
			content,
			/inspection\/overlay2d|TechnicalOverlayCanvas|drawTechnicalOverlay2d/,
			`${file} must remain completely isolated from 2D technical overlays`,
		);
	}

	// Verify Preview2D mounts TechnicalOverlayCanvas only when technicalOverlay?.enabled
	const preview2d = await readFile(path.join(root, "components/keychain-builder/preview/Preview2D.tsx"), "utf8");
	assert.match(preview2d, /technicalOverlay\?\.enabled && frame && \(\s*<TechnicalOverlayCanvas/);
});

test("4.1 & 4.2 computeDraftWhiteMask uses frontPlacementMm once and reflects rear die-cut silhouette & hole cleanly", async () => {
	const { computeDraftWhiteMask } = await import(
		"../../components/keychain-builder/inspection/whiteMask.ts"
	);
	const prevDoc = globalThis.document;
	const prevPath2D = globalThis.Path2D;
	const recorded = [];
	globalThis.Path2D = class {
		constructor(d) {
			this.d = d;
		}
	};
	globalThis.document = {
		createElement: () => {
			const stack = [];
			let mat = [1, 0, 0, 1, 0, 0];
			const mul = (a2, b2, c2, d2, e2, f2) => {
				const [a1, b1, c1, d1, e1, f1] = mat;
				mat = [
					a1 * a2 + c1 * b2,
					b1 * a2 + d1 * b2,
					a1 * c2 + c1 * d2,
					b1 * c2 + d1 * d2,
					a1 * e2 + c1 * f2 + e1,
					b1 * e2 + d1 * f2 + f1,
				];
			};
			const canvas = {
				width: 64,
				height: 64,
				getContext: () => ({
					fillStyle: "",
					clearRect() {},
					save() { stack.push([...mat]); },
					restore() { mat = stack.pop() || [1, 0, 0, 1, 0, 0]; },
					translate(x, y) { mul(1, 0, 0, 1, x, y); },
					rotate(rad) { const c = Math.cos(rad), s = Math.sin(rad); mul(c, s, -s, c, 0, 0); },
					scale(sx, sy) { mul(sx, 0, 0, sy, 0, 0); },
					clip() {},
					fill() { recorded.push({ op: "fill", mat: [...mat] }); },
					drawImage(img, dx, dy, dw, dh) { recorded.push({ op: "drawImage", dx, dy, dw, dh, mat: [...mat] }); },
					getImageData(x, y, w, h) {
						const data = new Uint8ClampedArray(w * h * 4);
						for (let i = 3; i < data.length; i += 4) data[i] = 255;
						return { data };
					},
				}),
			};
			return canvas;
		},
	};
	try {
		const frame = {
			...DIECUT_FRAME,
			hole: { cx: 16, cy: 4, radiusMm: 2 },
			frontPlacementMm: {
				pivotXMm: 23,
				pivotYMm: 28,
				drawnWidthMm: 40,
				drawnHeightMm: 30,
				rotation: 90,
				flipX: true,
			},
		};
		const cfg = {
			...initialKeychainConfig,
			shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
			front: { url: "blob:front", transform: { xMm: 0, yMm: 0, scale: 1, rotation: 90, flipX: true } },
		};
		const img = { width: 400, height: 300 };

		// Front draft white mask: unreflected silhouette, single orientation transform (no double-rotate)
		recorded.length = 0;
		computeDraftWhiteMask(frame, cfg, img, "front", DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT, 128);
		const frontFill = recorded.find((r) => r.op === "fill");
		const frontDraw = recorded.find((r) => r.op === "drawImage");
		assert.ok(frontFill.mat[0] > 0, "front silhouette is unreflected");
		assert.equal(frontDraw.dw, 40);
		assert.equal(frontDraw.dh, 30);

		// Rear draft white mask: silhouette reflected horizontally (mat[0] < 0) to match rear 2D presentation
		recorded.length = 0;
		computeDraftWhiteMask(frame, cfg, img, "back", DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT, 128);
		const backFill = recorded.find((r) => r.op === "fill");
		assert.ok(backFill.mat[0] < 0, "rear die-cut white-mask silhouette reflects horizontally around midline");
	} finally {
		globalThis.document = prevDoc;
		globalThis.Path2D = prevPath2D;
	}
});
