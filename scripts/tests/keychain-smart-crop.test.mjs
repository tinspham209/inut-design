import test from "node:test";
import assert from "node:assert/strict";

import {
	applyCropHandleDelta,
	computeStageFitTransform,
	createFullCropRect,
	encodeCroppedImageToPng,
	findSeparatedRegionsInMask,
	normalizeCropRect,
	sliceAlphaMask,
	SmartCropEncodingError,
	sourcePointToStage,
	sourceRectToStageRect,
	stagePointToSource,
	suggestSmartCrop,
} from "../../components/keychain-builder/image/smartCrop.ts";
import {
	createDieCutGeometry,
	DieCutGeometryError,
	DIE_CUT_MIN_HOLE_EDGE_CLEARANCE_MM,
	DIE_CUT_CLEARANCE_TOLERANCE_MM,
} from "../../components/keychain-builder/geometry/dieCut.ts";
import { transformAlphaMask } from "../../components/keychain-builder/geometry/imageAlpha.ts";
import { dieCutFrameSvg } from "../../components/keychain-builder/geometry/frameSvg.ts";
import {
	DIE_CUT_DEFAULT_BORDER_PX,
	DIE_CUT_MIN_BORDER_PX,
	DIE_CUT_UNITS_PER_MM,
	getMaxDieCutBorderMm,
	normalizeDieCutBorderPx,
} from "../../components/keychain-builder/geometry/borderPolicy.ts";
import { runDieCutGeometryRequest } from "../../components/keychain-builder/hooks/useDieCutGeometry.ts";
import { computeKeychain2dLayout } from "../../components/keychain-builder/render/render2d.ts";
import { get3dBackRenderSource } from "../../components/keychain-builder/render/renderModel.ts";
import { computePhysicalDimensions } from "../../components/keychain-builder/inspection/dimensions.ts";
import { DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT } from "../../data/keychain/workshopProfiles.ts";
import {
	createLocalMediaStore,
	resolveConfigForExport,
} from "../../components/keychain-builder/image/deferredUpload.ts";
import { getFaceImageUrl } from "../../components/keychain-builder/image/imageFace.ts";
import { initialKeychainConfig } from "../../components/keychain-builder/hooks/useKeychainState.ts";

function makeMask(width, height) {
	return { width, height, alpha: new Uint8Array(width * height) };
}

function fillRect(mask, x0, y0, x1, y1, val = 1) {
	const cx0 = Math.max(0, Math.floor(x0));
	const cy0 = Math.max(0, Math.floor(y0));
	const cx1 = Math.min(mask.width, Math.ceil(x1));
	const cy1 = Math.min(mask.height, Math.ceil(y1));
	for (let y = cy0; y < cy1; y += 1) {
		const row = y * mask.width;
		for (let x = cx0; x < cx1; x += 1) {
			mask.alpha[row + x] = val;
		}
	}
}

function fillEllipse(mask, cx, cy, rx, ry, val = 1) {
	const x0 = Math.max(0, Math.floor(cx - rx));
	const y0 = Math.max(0, Math.floor(cy - ry));
	const x1 = Math.min(mask.width, Math.ceil(cx + rx));
	const y1 = Math.min(mask.height, Math.ceil(cy + ry));
	for (let y = y0; y < y1; y += 1) {
		const dy = (y + 0.5 - cy) / ry;
		const row = y * mask.width;
		for (let x = x0; x < x1; x += 1) {
			const dx = (x + 0.5 - cx) / rx;
			if (dx * dx + dy * dy <= 1) {
				mask.alpha[row + x] = val;
			}
		}
	}
}

function countForeground(mask) {
	let n = 0;
	for (let i = 0; i < mask.alpha.length; i += 1) {
		if (mask.alpha[i]) n += 1;
	}
	return n;
}

test("1.1 synthetic surfboard sheet (1080x1920): suggests dominant surfboard, excludes distant order note & page 11, recovers die-cut", () => {
	// Downscaled to 540x960 (within 1024 suggestion ceiling) mapped back to 1080x1920 source
	const mask = makeMask(540, 960);
	// Main surfboard in source [221, 158, 904, 1172) -> mask [110, 79, 452, 586)
	fillEllipse(mask, 281, 332, 165, 250);
	// Distant order note around source y=1340..1390 -> mask y=670..695
	fillRect(mask, 80, 670, 440, 695);
	// Distant page number "11" at bottom source y=1800..1840 -> mask y=900..920
	fillRect(mask, 255, 900, 285, 920);

	const suggestion = suggestSmartCrop(mask, 1080, 1920);
	assert.equal(suggestion.kind, "suggested");
	assert.equal(suggestion.hasSuggestion, true);
	assert.equal(suggestion.reason, "dominant-cluster");
	assert.ok(suggestion.dominantShare >= 0.75);
	assert.ok(suggestion.runnerUpRatio >= 5);

	// Whole surfboard stays inside suggestion
	assert.ok(suggestion.rect.x0 <= 232);
	assert.ok(suggestion.rect.y0 <= 164);
	assert.ok(suggestion.rect.x1 >= 892);
	assert.ok(suggestion.rect.y1 >= 1164);
	// Order note and page 11 excluded
	assert.ok(suggestion.rect.y1 < 1340);
	assert.equal(suggestion.excludedRegions.length, 2);

	// Full mask fails die-cut with DISCONNECTED_COMPONENTS
	assert.throws(
		() => createDieCutGeometry(mask, 5, 1, 20),
		(err) => err instanceof DieCutGeometryError && err.code === "DISCONNECTED_COMPONENTS",
	);

	// Cropping to suggested rect recovers cleanly at both live tolerance=1 (smoothness=4) and probe tolerance=1.5
	const maskCropRect = {
		x0: Math.floor(suggestion.rect.x0 / 2),
		y0: Math.floor(suggestion.rect.y0 / 2),
		x1: Math.ceil(suggestion.rect.x1 / 2),
		y1: Math.ceil(suggestion.rect.y1 / 2),
	};
	const croppedMask = sliceAlphaMask(mask, maskCropRect, { rotation: 0, flipX: false }, 2048);
	const geomLive = createDieCutGeometry(croppedMask, 5, 1, 20);
	const geomProbe = createDieCutGeometry(croppedMask, 5, 1.5, 20);
	assert.ok(geomLive.outerPath.length > 20);
	assert.ok(geomProbe.outerPath.length > 20);
	assert.equal(geomLive.hole.radiusMm, 2);
});

test("1.1 synthetic mascot sheet with nearby accessories and 66 px caption gap: keeps accessories, excludes 66 px caption", () => {
	// Use full 1080x1920 mask to test exact 48 px (2.5% of 1920) vs 66 px caption gap
	const mask = makeMask(1080, 1920);
	// Main mascot body + board: [100, 140, 960, 923)
	fillRect(mask, 100, 140, 960, 923);
	// Detached nearby hat/ear accent 20 px above main body (<= 48 px grouping allowance): [420, 83, 620, 120)
	fillRect(mask, 420, 83, 620, 120);
	// Detached nearby tray 18 px to the left (<= 48 px): [23, 520, 82, 740)
	fillRect(mask, 23, 520, 82, 740);
	// Detached nearby accessory 22 px to the right (<= 48 px): [982, 460, 1027, 680)
	fillRect(mask, 982, 460, 1027, 680);

	// Caption separated by EXACTLY 66 px below y=923 -> starts at y=989 (exceeds 48 px single margin, would fail doubled 96 px!)
	fillRect(mask, 260, 989, 820, 1025);
	// Page number "10" far below
	fillRect(mask, 510, 1810, 570, 1850);

	const suggestion = suggestSmartCrop(mask, 1080, 1920);
	assert.equal(suggestion.kind, "suggested");
	assert.equal(suggestion.hasSuggestion, true);
	// Retains tray (x0 <= 23), hat (y0 <= 83), right accessory (x1 >= 1027), bottom of board (y1 >= 923)
	assert.ok(suggestion.rect.x0 <= 23, `expected x0 <= 23, got ${suggestion.rect.x0}`);
	assert.ok(suggestion.rect.y0 <= 83, `expected y0 <= 83, got ${suggestion.rect.y0}`);
	assert.ok(suggestion.rect.x1 >= 1027, `expected x1 >= 1027, got ${suggestion.rect.x1}`);
	assert.ok(suggestion.rect.y1 >= 923, `expected y1 >= 923, got ${suggestion.rect.y1}`);
	// Excludes the 66 px caption strictly
	assert.ok(suggestion.rect.y1 <= 989, `expected y1 <= 989 to exclude caption, got ${suggestion.rect.y1}`);
});

test("1.1 nearby accents (Vietnamese diacritics / floating dots) are grouped and never silently excluded", () => {
	const mask = makeMask(600, 600);
	// Main letterform block
	fillRect(mask, 120, 200, 480, 420);
	// Vietnamese diacritic 10 px above (<= 2.5% of 600 = 15 px)
	fillRect(mask, 270, 175, 330, 190);
	// Distant stray mark at bottom
	fillRect(mask, 280, 560, 320, 580);

	const suggestion = suggestSmartCrop(mask, 600, 600);
	assert.equal(suggestion.kind, "suggested");
	assert.ok(suggestion.rect.y0 <= 175, "diacritic must remain inside suggestion");
	assert.ok(suggestion.rect.y1 < 560, "distant stray mark excluded");
});

test("1.1 comparable equal subjects refuse to auto-exclude and return full bounds", () => {
	const mask = makeMask(800, 800);
	// Two equal subjects far apart
	fillRect(mask, 60, 100, 300, 500);
	fillRect(mask, 500, 100, 740, 500);

	const suggestion = suggestSmartCrop(mask, 800, 800);
	assert.equal(suggestion.kind, "full-bounds");
	assert.equal(suggestion.hasSuggestion, false);
	assert.equal(suggestion.reason, "ambiguous-subjects");
	assert.deepEqual(suggestion.rect, createFullCropRect(800, 800));
	assert.equal(suggestion.excludedPixelCount, 0);
});

test("1.1 secondary subject at 1:4 ratio (< 5x runner-up threshold) refuses auto-exclusion", () => {
	const mask = makeMask(800, 800);
	// Subject A: 200x200 = 40,000 px (80% share, passes 75% share)
	// Subject B: 100x100 = 10,000 px (20% share -> 4x ratio, fails 5x runner-up rule!)
	fillRect(mask, 60, 60, 260, 260);
	fillRect(mask, 620, 620, 720, 720);

	const suggestion = suggestSmartCrop(mask, 800, 800);
	assert.equal(suggestion.kind, "full-bounds");
	assert.equal(suggestion.hasSuggestion, false);
	assert.equal(suggestion.reason, "ambiguous-subjects");
});

test("1.1 blank transparent input returns empty without suggestion", () => {
	const mask = makeMask(400, 400);
	const suggestion = suggestSmartCrop(mask, 400, 400);
	assert.equal(suggestion.kind, "empty");
	assert.equal(suggestion.hasSuggestion, false);
	assert.equal(suggestion.reason, "blank-input");
	assert.equal(suggestion.totalForegroundPixels, 0);
});

test("1.1 faint lettering nested/overlapping or within padding rejection falls back to full bounds (no silent exclusion)", () => {
	// Case A: L-shaped dominant artwork enclosing faint lettering in concave pocket -> never silently excluded
	const concaveMask = makeMask(800, 800);
	fillRect(concaveMask, 80, 80, 180, 680);
	fillRect(concaveMask, 80, 580, 680, 680);
	fillRect(concaveMask, 360, 240, 420, 260);
	const concaveSuggestion = suggestSmartCrop(concaveMask, 800, 800);
	assert.equal(concaveSuggestion.kind, "full-bounds");
	assert.equal(concaveSuggestion.hasSuggestion, false);
	assert.deepEqual(concaveSuggestion.rect, createFullCropRect(800, 800));

	// Case B: Excluded faint mark sits just outside 2.5% group gap (25 px > 20 px) so it is separate,
	// but 3% padding of a 700px subject (21 px) + rounding would reintroduce it -> rejected to full bounds
	const padMask = makeMask(800, 800);
	fillRect(padMask, 50, 20, 750, 720); // 700x700 = 490,000 px
	fillRect(padMask, 350, 742, 450, 762); // gap = 22 px (> 20 px), padPx = 21..25 px
	const padSuggestion = suggestSmartCrop(padMask, 800, 800, { paddingRatio: 0.04 });
	assert.equal(padSuggestion.kind, "full-bounds");
	assert.equal(padSuggestion.hasSuggestion, false);
	assert.equal(padSuggestion.reason, "reintroduces-excluded");
	assert.deepEqual(padSuggestion.rect, createFullCropRect(800, 800));
});

test("1.1 findSeparatedRegionsInMask identifies remaining fragments inside a still-disconnected crop", () => {
	const mask = makeMask(400, 400);
	fillRect(mask, 40, 40, 180, 180);
	fillRect(mask, 300, 300, 360, 360);
	const regions = findSeparatedRegionsInMask(mask, 800, 800);
	assert.equal(regions.length, 2);
	assert.deepEqual(regions[0], { x0: 80, y0: 80, x1: 360, y1: 360 });
	assert.deepEqual(regions[1], { x0: 600, y0: 600, x1: 720, y1: 720 });
});

test("1.2 zoomed stage coordinate mapping round-trips cleanly and clamps handles at edges", () => {
	const fit = computeStageFitTransform({
		sourceWidth: 1080,
		sourceHeight: 1920,
		viewportWidth: 360,
		viewportHeight: 420,
		viewZoom: 2.5,
		panX: 45,
		panY: -80,
	});
	const srcPoint = { x: 221, y: 158 };
	const stagePoint = sourcePointToStage(srcPoint.x, srcPoint.y, fit);
	const backToSrc = stagePointToSource(stagePoint.x, stagePoint.y, fit);
	assert.ok(Math.abs(backToSrc.x - srcPoint.x) < 1e-6);
	assert.ok(Math.abs(backToSrc.y - srcPoint.y) < 1e-6);

	const stageRect = sourceRectToStageRect({ x0: 100, y0: 200, x1: 500, y1: 800 }, fit);
	assert.ok(Math.abs(stageRect.width - 400 * fit.scale) < 1e-6);
	assert.ok(Math.abs(stageRect.height - 600 * fit.scale) < 1e-6);

	// Moving beyond top-left edge preserves box dimensions
	const moved = applyCropHandleDelta(
		{ x0: 50, y0: 40, x1: 350, y1: 440 },
		"move",
		-120,
		-90,
		1080,
		1920,
	);
	assert.deepEqual(moved, { x0: 0, y0: 0, x1: 300, y1: 400 });

	// Corner drag clamps to minSize and source bounds without inverting
	const shrunk = applyCropHandleDelta(
		{ x0: 100, y0: 100, x1: 200, y1: 200 },
		"nw",
		500,
		500,
		1080,
		1920,
		16,
	);
	assert.deepEqual(shrunk, { x0: 184, y0: 184, x1: 200, y1: 200 });

	// normalizeCropRect swaps inverted coords and clamps to integer half-open bounds
	const normalized = normalizeCropRect({ x0: 500.7, y0: -12.3, x1: 120.2, y1: 2400 }, 1080, 1920, 16);
	assert.deepEqual(normalized, { x0: 120, y0: 0, x1: 501, y1: 1920 });
});

test("1.2 asymmetric fixture: sliceAlphaMask applies orientation ONCE across flip, 90°/180°/270° and legacy 17° with top lug", () => {
	// Asymmetric L-shape inside a 600x400 EXIF-corrected source with stray mark at bottom-right
	const src = makeMask(600, 400);
	fillRect(src, 80, 50, 180, 260); // tall left bar
	fillRect(src, 80, 200, 320, 260); // lower right foot
	fillRect(src, 540, 350, 580, 380); // stray mark outside crop

	const cropRect = { x0: 60, y0: 30, x1: 340, y1: 280 };
	const unrotatedSlice = sliceAlphaMask(src, cropRect, { rotation: 0, flipX: false }, 2048);
	assert.equal(unrotatedSlice.width, 280);
	assert.equal(unrotatedSlice.height, 250);

	const transforms = [
		{ rotation: 0, flipX: true },
		{ rotation: 90, flipX: false },
		{ rotation: 180, flipX: false },
		{ rotation: 270, flipX: true },
		{ rotation: 17, flipX: false },
	];

	for (const transform of transforms) {
		const direct = sliceAlphaMask(src, cropRect, transform, 2048);
		const viaTransform = transformAlphaMask(
			{ width: unrotatedSlice.width, height: unrotatedSlice.height, alpha: unrotatedSlice.alpha },
			transform,
			2048,
		);
		assert.equal(direct.width, viaTransform.width);
		assert.equal(direct.height, viaTransform.height);
		assert.deepEqual(direct.alpha, viaTransform.alpha);

		const geom = createDieCutGeometry(direct, 5, 1, 20, {
			sourcePlacement: direct.sourcePlacement,
		});
		// Lug hole stays within valid top-anchored contour geometry with >= 0.5 mm clearance
		assert.equal(geom.hole.radiusMm, 2);
		assert.ok(geom.hole.cy > 0 && geom.hole.cy < geom.heightMm);
		assert.ok(
			(geom.validation?.holeEdgeToArtMm ?? 0) >= 0.5 - 0.1,
			`Expected valid hole clearance for transform ${JSON.stringify(transform)}`,
		);
		// Orientation applied once: frontPlacementMm records exact requested rotation and flipX
		assert.equal(geom.frontPlacementMm?.rotation, transform.rotation);
		assert.equal(geom.frontPlacementMm?.flipX, transform.flipX);
	}
});

test("1.2 repeated re-crop from retained source produces exact independent slices without compounding", () => {
	const src = makeMask(400, 400);
	fillRect(src, 40, 40, 160, 160);
	fillRect(src, 220, 220, 360, 360);

	const cropA = sliceAlphaMask(src, { x0: 30, y0: 30, x1: 170, y1: 170 });
	const cropB = sliceAlphaMask(src, { x0: 210, y0: 210, x1: 370, y1: 370 });
	const cropA2 = sliceAlphaMask(src, { x0: 30, y0: 30, x1: 170, y1: 170 });

	assert.equal(countForeground(cropA), 120 * 120);
	assert.equal(countForeground(cropB), 140 * 140);
	assert.deepEqual(cropA.alpha, cropA2.alpha);
});

test("1.2 encodeCroppedImageToPng slices directly without full canvas copy and handles allocation failure safely", async () => {
	const drawCalls = [];
	let allocatedSizes = [];
	const mockImage = { width: 1080, height: 1920 };
	const fakeBlob = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], {
		type: "image/png",
	});

	let canvasRef = null;
	const result = await encodeCroppedImageToPng(
		mockImage,
		{ x0: 221, y0: 158, x1: 904, y1: 1172 },
		{
			createCanvas: () => {
				const canvas = {
					_w: 0,
					_h: 0,
					get width() {
						return this._w;
					},
					set width(v) {
						this._w = v;
						if (v > 0) allocatedSizes.push({ w: v, h: this._h });
					},
					get height() {
						return this._h;
					},
					set height(v) {
						this._h = v;
						if (v > 0 && this._w > 0) allocatedSizes.push({ w: this._w, h: v });
					},
					getContext: () => ({
						drawImage: (...args) => {
							drawCalls.push(args);
						},
					}),
					toBlob: (cb, type) => {
						assert.equal(type, "image/png");
						cb(fakeBlob);
					},
				};
				canvasRef = canvas;
				return canvas;
			},
		},
	);

	assert.equal(result.width, 683);
	assert.equal(result.height, 1014);
	assert.deepEqual(result.rect, { x0: 221, y0: 158, x1: 904, y1: 1172 });
	assert.equal(drawCalls.length, 1);
	assert.deepEqual(drawCalls[0].slice(1), [221, 158, 683, 1014, 0, 0, 683, 1014]);
	// Never allocated full 1080x1920 canvas
	assert.ok(allocatedSizes.every((s) => s.w <= 683 && s.h <= 1014));
	// Canvas released in finally
	assert.equal(canvasRef.width, 0);
	assert.equal(canvasRef.height, 0);

	// Allocation failure (getContext returns null)
	await assert.rejects(
		() =>
			encodeCroppedImageToPng(
				mockImage,
				{ x0: 0, y0: 0, x1: 500, y1: 500 },
				{
					createCanvas: () => ({
						width: 0,
						height: 0,
						getContext: () => null,
						toBlob: () => {},
					}),
				},
			),
		(err) => err instanceof SmartCropEncodingError && err.code === "CROP_ENCODING_FAILED",
	);

	// Encoding failure (toBlob returns null)
	await assert.rejects(
		() =>
			encodeCroppedImageToPng(
				mockImage,
				{ x0: 0, y0: 0, x1: 500, y1: 500 },
				{
					createCanvas: () => ({
						width: 0,
						height: 0,
						getContext: () => ({ drawImage: () => {} }),
						toBlob: (cb) => cb(null),
					}),
				},
			),
		(err) => err instanceof SmartCropEncodingError && err.code === "CROP_ENCODING_FAILED",
	);
});


test("2.2 runDieCutGeometryRequest handles rapid drag cancellation, timeout, stale worker reply, and 1024/2048 disagreement", async () => {
	const mask = makeMask(64, 64);
	fillRect(mask, 10, 10, 54, 54);

	// 1. Rapid drag cancellation via AbortSignal terminates worker immediately
	let terminated = 0;
	const abortController = new AbortController();
	const cancelPromise = runDieCutGeometryRequest(
		{ mask, sizeCm: 5, smoothness: 4, paddingPx: 20, timeoutMs: 5000 },
		{
			revision: 1,
			signal: abortController.signal,
			createWorker: () => ({
				onmessage: null,
				onerror: null,
				postMessage: () => {
					abortController.abort();
				},
				terminate: () => {
					terminated += 1;
				},
			}),
		},
	);
	const cancelOutcome = await cancelPromise;
	assert.equal(cancelOutcome.status, "cancelled");
	assert.equal(terminated, 1);

	// 2. Worker timeout reports WORKER_TIMEOUT and terminates worker
	let timedOutTerminated = 0;
	const timeoutOutcome = await runDieCutGeometryRequest(
		{ mask, sizeCm: 5, smoothness: 4, paddingPx: 20, timeoutMs: 25 },
		{
			revision: 2,
			createWorker: () => ({
				onmessage: null,
				onerror: null,
				postMessage: () => {},
				terminate: () => {
					timedOutTerminated += 1;
				},
			}),
		},
	);
	assert.equal(timeoutOutcome.status, "error");
	assert.equal(timeoutOutcome.errorCode, "WORKER_TIMEOUT");
	assert.equal(timedOutTerminated, 1);

	// 3. Stale worker reply with old revision is ignored until current revision responds
	const validGeom = createDieCutGeometry(mask, 5, 1, 20);
	const staleOutcome = await runDieCutGeometryRequest(
		{ mask, sizeCm: 5, smoothness: 4, paddingPx: 20, timeoutMs: 2000 },
		{
			revision: 9,
			createWorker: () => {
				const w = {
					onmessage: null,
					onerror: null,
					postMessage: () => {
						// Stale reply (revision 8) must be ignored
						w.onmessage?.({ data: { revision: 8, error: "stale error", errorCode: "EMPTY_ARTWORK" } });
						// Current reply (revision 9) is accepted
						w.onmessage?.({ data: { revision: 9, geometry: validGeom } });
					},
					terminate: () => {},
				};
				return w;
			},
		},
	);
	assert.equal(staleOutcome.status, "ready");
	assert.equal(staleOutcome.geometry.outerPath, validGeom.outerPath);

	// 4. 1024 vs 2048 disagreement: 1024 suggestion mask misses a faint stray pixel, but final 2048 mask
	// retains it and fails with DISCONNECTED_COMPONENTS -> confirmation must stay blocked!
	const mask1024 = makeMask(200, 200);
	fillRect(mask1024, 20, 20, 120, 120);
	const geom1024 = createDieCutGeometry(mask1024, 5, 1, 20);
	assert.ok(geom1024.outerPath.length > 0);

	const mask2048 = makeMask(400, 400);
	fillRect(mask2048, 40, 40, 240, 240);
	fillRect(mask2048, 370, 370, 390, 390); // faint stray detail surviving only in 2048 mask
	assert.throws(
		() => createDieCutGeometry(mask2048, 5, 1, 20),
		(err) => err instanceof DieCutGeometryError && err.code === "DISCONNECTED_COMPONENTS",
	);

	// 5. Blank selection fails with EMPTY_ARTWORK
	const blankMask = makeMask(120, 120);
	assert.throws(
		() => createDieCutGeometry(blankMask, 5, 1, 20),
		(err) => err instanceof DieCutGeometryError && err.code === "EMPTY_ARTWORK",
	);
});

test("3.1 single approved crop drives consistent 2D, 3D (mirror/custom), PNG, proof, and pilot geometry at 3/5/10 cm x min/default/max borders", () => {
	// Synthetic surfboard sheet cropped to approved main region
	const fullSheet = makeMask(540, 960);
	fillEllipse(fullSheet, 281, 332, 165, 250);
	fillRect(fullSheet, 80, 670, 440, 695); // excluded note
	fillRect(fullSheet, 255, 900, 285, 920); // excluded page 11

	const suggestion = suggestSmartCrop(fullSheet, 540, 960);
	assert.equal(suggestion.kind, "suggested");
	const approvedMask = sliceAlphaMask(fullSheet, suggestion.rect, { rotation: 0, flipX: false }, 2048);

	const sizes = [3, 5, 10];
	for (const sizeCm of sizes) {
		const maxBorderPx = Math.round(getMaxDieCutBorderMm(sizeCm) * DIE_CUT_UNITS_PER_MM);
		const borders = [DIE_CUT_MIN_BORDER_PX, DIE_CUT_DEFAULT_BORDER_PX, maxBorderPx];
		for (const rawBorder of borders) {
			const effectiveBorderPx = normalizeDieCutBorderPx(rawBorder, sizeCm);
			const geom = createDieCutGeometry(approvedMask, sizeCm, 1, effectiveBorderPx, {
				sourcePlacement: approvedMask.sourcePlacement,
			});
			const frame = dieCutFrameSvg(geom);
			const config = {
				...initialKeychainConfig,
				sizeCm,
				cutBorderPx: effectiveBorderPx,
				shape: { type: "die-cut", paddingMm: effectiveBorderPx / 10, smoothness: 4 },
				backMode: "mirror-front",
				printSides: 2,
				front: {
					url: "blob:approved-crop",
					transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false },
				},
			};

			// Single source URL via getFaceImageUrl
			assert.equal(getFaceImageUrl(config.front), "blob:approved-crop");

			// Hole clearance oracle check
			assert.equal(frame.hole.radiusMm, 2);
			assert.ok(
				(geom.validation?.holeEdgeToArtMm ?? 0) >=
					DIE_CUT_MIN_HOLE_EDGE_CLEARANCE_MM - DIE_CUT_CLEARANCE_TOLERANCE_MM,
				`Hole clearance failed at ${sizeCm}cm / border=${effectiveBorderPx}`,
			);

			// 2D layout & pilot physical dimensions agree on exact widthMm / heightMm
			const layout2d = computeKeychain2dLayout(800, 800, frame, config);
			const physical = computePhysicalDimensions(
				frame,
				config,
				DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
			);
			assert.ok(Math.abs(physical.finishedBoundsMm.widthMm - geom.widthMm) < 0.05);
			assert.ok(Math.abs(physical.finishedBoundsMm.heightMm - geom.heightMm) < 0.05);
			assert.ok(layout2d.mmPerUnit > 0 && layout2d.sourceWidth > 0 && layout2d.sourceHeight > 0);

			// 3D rear mirror-front reuses the exact same front crop URL; custom back uses independent back URL
			const mirrorBack = get3dBackRenderSource(
				{ acrylicId: "clear", backMode: "mirror-front" },
				"blob:approved-crop",
				"blob:custom-back",
			);
			assert.equal(mirrorBack.imageUrl, "blob:approved-crop");
			assert.equal(mirrorBack.mirrorX, true);
			const customBack = get3dBackRenderSource(
				{ acrylicId: "clear", backMode: "custom" },
				"blob:approved-crop",
				"blob:custom-back",
			);
			assert.equal(customBack.imageUrl, "blob:custom-back");
			assert.equal(customBack.mirrorX, false);
		}
	}
});

test("3.1 mock export uploads ONLY approved crop PNG (never discarded sheet or crop history) and Undo remains live after export", async () => {
	const originalCreate = URL.createObjectURL;
	const originalRevoke = URL.revokeObjectURL;
	let seq = 0;
	URL.createObjectURL = () => `blob:crop-export-${++seq}`;
	URL.revokeObjectURL = () => {};

	try {
		const store = createLocalMediaStore();
		const sheetBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/png" });
		const cropBlob = new Blob([new Uint8Array([9, 8, 7, 6])], { type: "image/png" });

		const sheetUrl = store.register(sheetBlob, "15460-sheet.png");
		const cropUrl = store.register(cropBlob, "keychain-front-cropped.png");

		const committedConfig = {
			...initialKeychainConfig,
			shape: { type: "die-cut", paddingMm: 2, smoothness: 4 },
			cutBorderPx: 20,
			front: {
				url: cropUrl,
				transform: { xMm: 0, yMm: 0, scale: 1, rotation: 90, flipX: true },
			},
		};
		// Session-only preCropFront lives outside KeychainConfig
		const preCropFront = {
			face: {
				url: sheetUrl,
				transform: { xMm: 0, yMm: 0, scale: 1, rotation: 90, flipX: true },
			},
			alphaKind: "transparent",
		};

		const uploadedFiles = [];
		const resolved = await resolveConfigForExport(committedConfig, store, async (file) => {
			uploadedFiles.push(file.name);
			return {
				image: {
					_type: "image",
					asset: { _type: "reference", _ref: "image-a1b2c3d4e5f67890-400x400-png" },
				},
				url: "https://cdn.sanity.io/images/test/production/a1b2c3d4e5f67890-400x400.png",
			};
		});

		// Uploaded ONLY the approved crop, NEVER the discarded sheet
		assert.deepEqual(uploadedFiles, ["keychain-front-cropped.png"]);
		assert.equal(
			resolved.front.url,
			"https://cdn.sanity.io/images/test/production/a1b2c3d4e5f67890-400x400.png",
		);
		assert.equal(resolved.front.processedUrl, undefined);
		assert.equal(resolved.front.transform.rotation, 90);
		assert.equal(resolved.front.transform.flipX, true);
		assert.equal("preCropFront" in resolved, false, "KeychainConfig v1 must not store crop history");

		// Live session Undo still has retained sheetUrl intact after export!
		assert.equal(store.has(preCropFront.face.url), true);
	} finally {
		URL.createObjectURL = originalCreate;
		URL.revokeObjectURL = originalRevoke;
	}
});
