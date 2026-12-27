import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import {
	analyzeSolidBackgroundRgba,
	clampSensitivity,
	computeSolidBgDisplaySize,
	detectPerimeterBackground,
	processSolidBackgroundRgba,
	rgbToHex,
	sampleLocalMedianColor,
	SOLID_BG_DEFAULT_SENSITIVITY,
	SOLID_BG_FOREGROUND_ALPHA_THRESHOLD,
	SOLID_BG_MAX_SENSITIVITY,
	SOLID_BG_MIN_SENSITIVITY,
} from "../../components/keychain-builder/image/removeSolidBackground.ts";
import { inspectLocalImageBytes, sniffImageBytes } from "../../components/keychain-builder/image/imageSniff.ts";
import { createDieCutGeometry } from "../../components/keychain-builder/geometry/dieCut.ts";
import { createSyntheticAsymmetricWhiteEdgedFixture } from "./keychain-geometry-oracle.mjs";

const YELLOW_BG = [251, 240, 26]; // Matches handoff yellow perimeter RGB (251, 240, 26)

/**
 * Build a synthetic floral-shirt artwork on a solid yellow background:
 * - Outer solid yellow background RGB(251, 240, 26)
 * - Closed thick dark/black outer shirt silhouette (collar, sleeves, torso)
 * - Enclosed interior yellow halo & yellow flower petals (exact same RGB as background!)
 * - Dark linework and red/coral flower centers
 */
function createSyntheticYellowShirtRgba(width = 240, height = 280, bg = YELLOW_BG) {
	const data = new Uint8ClampedArray(width * height * 4);
	const setPx = (x, y, r, g, b, a = 255) => {
		if (x < 0 || y < 0 || x >= width || y >= height) return;
		const idx = (y * width + x) * 4;
		data[idx] = r;
		data[idx + 1] = g;
		data[idx + 2] = b;
		data[idx + 3] = a;
	};

	// Fill entire canvas with solid background
	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			setPx(x, y, bg[0], bg[1], bg[2], 255);
		}
	}

	const inShirtSilhouette = (x, y, shrink = 0) => {
		// Torso: x in [62, 178], y in [56, 224]
		const inTorso =
			x >= 62 + shrink && x <= 178 - shrink && y >= 56 + shrink && y <= 224 - shrink;
		// Left sleeve: x in [28, 70], y in [64, 126]
		const inLeftSleeve =
			x >= 28 + shrink && x <= 70 && y >= 64 + shrink && y <= 126 - shrink;
		// Right sleeve: x in [170, 212], y in [64, 126]
		const inRightSleeve =
			x >= 170 && x <= 212 - shrink && y >= 64 + shrink && y <= 126 - shrink;
		// Collar notch at top center (expands inward as shrink increases so black outline stays closed)
		const dx = x - 120;
		const dy = y - 56;
		const inCollarCutout = dx * dx + dy * dy < (18 + shrink) ** 2 && y >= 56;
		return (inTorso || inLeftSleeve || inRightSleeve) && !inCollarCutout;
	};

	// 1. Thick black outer outline (6 px)
	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			if (inShirtSilhouette(x, y, 0)) {
				setPx(x, y, 22, 22, 24, 255);
			}
		}
	}
	// 2. Interior yellow halo (exact same RGB as background, protected by closed black outline)
	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			if (inShirtSilhouette(x, y, 6)) {
				setPx(x, y, bg[0], bg[1], bg[2], 255);
			}
		}
	}
	// 3. Cream shirt body inside the yellow halo
	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			if (inShirtSilhouette(x, y, 14)) {
				setPx(x, y, 245, 236, 210, 255);
			}
		}
	}
	// 4. Enclosed yellow flowers with dark outlines & coral centers on chest
	const flowers = [
		{ cx: 100, cy: 130, r: 16 },
		{ cx: 142, cy: 158, r: 18 },
		{ cx: 112, cy: 188, r: 14 },
	];
	for (const { cx, cy, r } of flowers) {
		for (let y = cy - r - 3; y <= cy + r + 3; y += 1) {
			for (let x = cx - r - 3; x <= cx + r + 3; x += 1) {
				const d = Math.hypot(x - cx, y - cy);
				if (d <= r + 3 && d > r) {
					setPx(x, y, 25, 25, 28, 255);
				} else if (d <= r && d > 5) {
					// Enclosed yellow petals matching outer background color!
					setPx(x, y, bg[0], bg[1], bg[2], 255);
				} else if (d <= 5) {
					setPx(x, y, 225, 82, 48, 255);
				}
			}
		}
	}

	return { data, width, height };
}

function extractAlphaMaskFromRgba(data, width, height) {
	const alpha = new Uint8Array(width * height);
	for (let i = 0; i < width * height; i += 1) {
		alpha[i] = data[i * 4 + 3] >= SOLID_BG_FOREGROUND_ALPHA_THRESHOLD ? 255 : 0;
	}
	return { width, height, alpha };
}

test("1.1 yellow WebP mislabeled as JPG and re-encoded JPEG control remove outer yellow background while preserving enclosed yellow halo, flowers, and black linework", async () => {
	const shirt = createSyntheticYellowShirtRgba(240, 280, YELLOW_BG);

	// 1. Encode as WebP (mirroring handoff 15462.webp, received under a JPG label in chat)
	const webpBuffer = await sharp(Buffer.from(shirt.data), {
		raw: { width: shirt.width, height: shirt.height, channels: 4 },
	})
		.webp({ lossless: true })
		.toBuffer();

	// Phase 1 intake contract: mislabeled .jpg/image/jpeg on WebP bytes is rejected; real 15462.webp (empty or webp MIME) passes
	assert.throws(
		() => inspectLocalImageBytes(new Uint8Array(webpBuffer), "image/jpeg", "15462.jpg"),
		/không khớp/
	);
	assert.throws(
		() => inspectLocalImageBytes(new Uint8Array(webpBuffer), "", "15462.jpg"),
		/không khớp/
	);
	const inspectedWebp = inspectLocalImageBytes(
		new Uint8Array(webpBuffer),
		"",
		"15462.webp"
	);
	assert.equal(inspectedWebp.normalizedMime, "image/webp");
	assert.equal(inspectedWebp.normalizedName, "15462.webp");

	// 2. Re-encode as real JPEG quality 95 control (mirroring control.jpg)
	const jpegBuffer = await sharp(webpBuffer).jpeg({ quality: 95 }).toBuffer();
	const inspectedJpeg = inspectLocalImageBytes(
		new Uint8Array(jpegBuffer),
		"image/jpeg",
		"control.jpg"
	);
	assert.equal(inspectedJpeg.normalizedMime, "image/jpeg");

	for (const [label, buf] of [
		["mislabeled-webp", webpBuffer],
		["reencoded-jpeg-95", jpegBuffer],
	]) {
		const decoded = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
		const rgba = new Uint8ClampedArray(decoded.data);
		const { width, height } = decoded.info;

		const analysis = analyzeSolidBackgroundRgba(rgba, width, height);
		assert.equal(analysis.status, "analyzed", `${label}: analyzed`);
		assert.equal(analysis.perimeter.isUniformSuggestion, true, `${label}: uniform yellow perimeter`);
		assert.ok(analysis.perimeter.agreement >= 0.95, `${label}: high perimeter agreement`);
		assert.equal(analysis.canApply, true, `${label}: canApply`);
		assert.deepEqual(analysis.warnings, [], `${label}: zero warnings`);

		// Outer corners are transparent
		assert.equal(analysis.data[3], 0, `${label}: top-left corner removed`);
		assert.equal(analysis.data[(width - 1) * 4 + 3], 0, `${label}: top-right corner removed`);
		assert.equal(analysis.data[((height - 1) * width) * 4 + 3], 0, `${label}: bottom-left corner removed`);

		// Black outer stroke is preserved
		assert.equal(analysis.data[(100 * width + 64) * 4 + 3], 255, `${label}: black outline intact`);
		// Enclosed yellow halo inside black outline is preserved (RGB ~ yellow, alpha = 255)
		const haloIdx = (100 * width + 71) * 4;
		assert.equal(analysis.data[haloIdx + 3], 255, `${label}: enclosed yellow halo intact`);
		// Enclosed yellow flower petals inside shirt are preserved
		const flowerPetalIdx = (130 * width + 110) * 4;
		assert.equal(analysis.data[flowerPetalIdx + 3], 255, `${label}: enclosed yellow flower petal intact`);

		// Encode lossless PNG retaining full canvas extent & alignment, then verify actual MIME + alpha + contour
		const pngBuf = await sharp(Buffer.from(analysis.data), {
			raw: { width, height, channels: 4 },
		})
			.png({ compressionLevel: 9 })
			.toBuffer();

		const sniffedPng = sniffImageBytes(new Uint8Array(pngBuf));
		assert.equal(sniffedPng.mime, "image/png", `${label}: actual MIME is image/png`);
		assert.equal(sniffedPng.width, width, `${label}: canvas width alignment preserved`);
		assert.equal(sniffedPng.height, height, `${label}: canvas height alignment preserved`);

		const decodedPng = await sharp(pngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
		assert.equal(decodedPng.data[3], 0, `${label}: PNG retains transparent corner`);
		assert.equal(decodedPng.data[flowerPetalIdx + 3], 255, `${label}: PNG retains enclosed yellow flower`);

		// Verify single valid die-cut contour at 5 cm / 2 mm
		const mask = extractAlphaMaskFromRgba(new Uint8ClampedArray(decodedPng.data), width, height);
		const geometry = createDieCutGeometry(mask, 5, 1.5, 20);
		assert.ok(geometry.points.length >= 16, `${label}: valid single die-cut contour`);
		assert.ok(geometry.outerPath.startsWith("M "), `${label}: valid outerPath`);
	}
});

test("1.1 eyedropper tap on enclosed yellow detail only updates color reference and never creates an interior flood seed", () => {
	const shirt = createSyntheticYellowShirtRgba(240, 280, YELLOW_BG);
	// User taps directly on the enclosed yellow flower petal at (110, 130)
	const sampled = sampleLocalMedianColor(shirt.data, shirt.width, shirt.height, 110, 130);
	assert.deepEqual(sampled, YELLOW_BG);

	const analysis = analyzeSolidBackgroundRgba(shirt.data, shirt.width, shirt.height, {
		targetColor: sampled,
		sensitivity: SOLID_BG_DEFAULT_SENSITIVITY,
	});
	assert.equal(analysis.status, "analyzed");
	// Outer yellow removed, enclosed flower petal & halo STILL opaque!
	assert.equal(analysis.data[3], 0);
	assert.equal(analysis.data[(130 * shirt.width + 110) * 4 + 3], 255);
	assert.equal(analysis.data[(100 * shirt.width + 71) * 4 + 3], 255);
});

test("1.1 handles white, black, pastel, and already-transparent PNGs (preserving padding & white ink)", () => {
	// Transparent padded PNG with white edging -> preserve-original
	const fx = createSyntheticAsymmetricWhiteEdgedFixture(160, 120);
	const transparent = analyzeSolidBackgroundRgba(fx.rgba, fx.width, fx.height);
	assert.equal(transparent.status, "preserve-original");

	// White, black, and pastel lavender backgrounds
	for (const [name, bg] of [
		["white", [255, 255, 255]],
		["black", [12, 12, 14]],
		["pastel", [232, 218, 245]],
	]) {
		const art = createSyntheticYellowShirtRgba(180, 200, bg);
		const result = processSolidBackgroundRgba(art.data, art.width, art.height);
		assert.equal(result.status, "removed", `${name}: removed`);
		assert.equal(result.data[3], 0, `${name}: corner transparent`);
		assert.equal(result.data[(130 * 180 + 110) * 4 + 3], 255, `${name}: interior same-color flower preserved`);
	}
});

test("1.1 4-connected traversal stops at 1-px diagonal (8-connected) dark corners without leaking into interior", () => {
	const w = 60;
	const h = 60;
	const data = new Uint8ClampedArray(w * h * 4);
	// Fill with solid yellow
	for (let i = 0; i < w * h; i += 1) {
		data[i * 4] = 251;
		data[i * 4 + 1] = 240;
		data[i * 4 + 2] = 26;
		data[i * 4 + 3] = 255;
	}
	// Draw a 1-px diamond border (strictly diagonal / 8-connected corners, NO 4-connected adjacency between diamond pixels!)
	const cx = 30;
	const cy = 30;
	const r = 14;
	for (let y = 0; y < h; y += 1) {
		for (let x = 0; x < w; x += 1) {
			if (Math.abs(x - cx) + Math.abs(y - cy) === r) {
				const idx = (y * w + x) * 4;
				data[idx] = 15;
				data[idx + 1] = 15;
				data[idx + 2] = 18;
				data[idx + 3] = 255;
			}
		}
	}

	const analysis = analyzeSolidBackgroundRgba(data, w, h, { sensitivity: 48 });
	assert.equal(analysis.status, "analyzed");
	// Outside diamond is transparent
	assert.equal(analysis.data[(5 * w + 5) * 4 + 3], 0);
	// Center inside 1-px diagonal diamond is STILL fully opaque (255)!
	assert.equal(analysis.data[(cy * w + cx) * 4 + 3], 255);
	// All pixels strictly inside diamond (|x-cx|+|y-cy| < r) remain opaque
	for (let y = 0; y < h; y += 1) {
		for (let x = 0; x < w; x += 1) {
			if (Math.abs(x - cx) + Math.abs(y - cy) < r) {
				assert.equal(
					analysis.data[(y * w + x) * 4 + 3],
					255,
					`interior pixel (${x},${y}) protected by 1-px diagonal outline`
				);
			}
		}
	}
});

test("1.1 floods from every edge when subject touches border, and flags low agreement on noisy gradient", () => {
	// Subject bar splits the image horizontally touching both left & right edges,
	// leaving isolated yellow pockets at top and bottom edges.
	const w = 100;
	const h = 100;
	const split = new Uint8ClampedArray(w * h * 4);
	for (let y = 0; y < h; y += 1) {
		for (let x = 0; x < w; x += 1) {
			const idx = (y * w + x) * 4;
			const isBar = y >= 42 && y <= 58;
			split[idx] = isBar ? 20 : 251;
			split[idx + 1] = isBar ? 20 : 240;
			split[idx + 2] = isBar ? 20 : 26;
			split[idx + 3] = 255;
		}
	}
	const splitAnalysis = analyzeSolidBackgroundRgba(split, w, h);
	assert.equal(splitAnalysis.status, "analyzed");
	assert.equal(splitAnalysis.data[(10 * w + 50) * 4 + 3], 0, "top pocket flooded from top edge");
	assert.equal(splitAnalysis.data[(90 * w + 50) * 4 + 3], 0, "bottom pocket flooded from bottom edge");
	assert.equal(splitAnalysis.data[(50 * w + 50) * 4 + 3], 255, "middle subject preserved");

	// Noisy gradient negative: low perimeter agreement (< 80%)
	const gradient = new Uint8ClampedArray(w * h * 4);
	for (let y = 0; y < h; y += 1) {
		for (let x = 0; x < w; x += 1) {
			const idx = (y * w + x) * 4;
			const noise = ((x * 17 + y * 31) % 29) - 14;
			gradient[idx] = Math.max(0, Math.min(255, Math.round((x / (w - 1)) * 240) + noise));
			gradient[idx + 1] = Math.max(0, Math.min(255, Math.round((y / (h - 1)) * 220) - noise));
			gradient[idx + 2] = Math.max(0, Math.min(255, 220 - Math.round((x / (w - 1)) * 180)));
			gradient[idx + 3] = 255;
		}
	}
	const gradPerimeter = detectPerimeterBackground(gradient, w, h);
	assert.equal(gradPerimeter.isUniformSuggestion, false);
	assert.ok(gradPerimeter.agreement < 0.8);

	const gradAnalysis = analyzeSolidBackgroundRgba(gradient, w, h, { allowUncertain: true });
	assert.equal(gradAnalysis.status, "analyzed");
	assert.ok(gradAnalysis.warnings.includes("low-uniformity"));
	assert.throws(() => processSolidBackgroundRgba(gradient, w, h), /đồng màu|khung/);
});

test("1.2 clears distant noisy perimeter pixels to alpha 0 (no 1-px remnant), measures final alpha coverage, and enforces sensitivity & empty/unchanged/coverage bounds", () => {
	const w = 120;
	const h = 120;
	const data = new Uint8ClampedArray(w * h * 4);
	// Solid yellow background with a centered dark square subject
	for (let y = 0; y < h; y += 1) {
		for (let x = 0; x < w; x += 1) {
			const idx = (y * w + x) * 4;
			const inSubject = x >= 35 && x < 85 && y >= 35 && y < 85;
			data[idx] = inSubject ? 30 : 251;
			data[idx + 1] = inSubject ? 30 : 240;
			data[idx + 2] = inSubject ? 35 : 26;
			data[idx + 3] = 255;
		}
	}
	// Inject a noisy pixel along the distant edge at RGB distance ~43 (within sensitivity 48, above old 0.55*48=26.4 ramp)
	const noisyEdgeIdx = (2 * w + 2) * 4;
	data[noisyEdgeIdx] = 226;
	data[noisyEdgeIdx + 1] = 215;
	data[noisyEdgeIdx + 2] = 51; // hypot(25, 25, 25) = 43.3 <= 48

	const analysis = analyzeSolidBackgroundRgba(data, w, h, { sensitivity: 48 });
	assert.equal(analysis.status, "analyzed");
	assert.equal(
		analysis.data[noisyEdgeIdx + 3],
		0,
		"distant noisy background pixel becomes fully transparent (alpha = 0), preventing 1-px disconnected remnant"
	);
	// Die-cut contour succeeds with zero disconnected remnants
	const mask = extractAlphaMaskFromRgba(analysis.data, w, h);
	const geometry = createDieCutGeometry(mask, 5, 1.5, 20);
	assert.ok(geometry.points.length >= 4);

	// Sensitivity clamping & hex formatting
	assert.equal(clampSensitivity(0), SOLID_BG_MIN_SENSITIVITY);
	assert.equal(clampSensitivity(150), SOLID_BG_MAX_SENSITIVITY);
	assert.equal(clampSensitivity(Number.NaN), SOLID_BG_DEFAULT_SENSITIVITY);
	assert.equal(rgbToHex([251, 240, 26]), "#FBF01A");

	// Empty output (solid yellow image with no subject) -> blocked
	const allYellow = new Uint8ClampedArray(60 * 60 * 4);
	for (let i = 0; i < 60 * 60; i += 1) {
		allYellow[i * 4] = 251;
		allYellow[i * 4 + 1] = 240;
		allYellow[i * 4 + 2] = 26;
		allYellow[i * 4 + 3] = 255;
	}
	const emptyResult = analyzeSolidBackgroundRgba(allYellow, 60, 60);
	assert.equal(emptyResult.status, "analyzed");
	assert.equal(emptyResult.isEmpty, true);
	assert.equal(emptyResult.canApply, false);
	assert.ok(emptyResult.warnings.includes("empty-output"));
	assert.throws(() => processSolidBackgroundRgba(allYellow, 60, 60), /không còn phần hình/);

	// Unchanged output (targetColor completely unrelated to perimeter) -> blocked
	const unchangedResult = analyzeSolidBackgroundRgba(data, w, h, {
		targetColor: [10, 20, 240],
		sensitivity: 10,
	});
	assert.equal(unchangedResult.status, "analyzed");
	assert.equal(unchangedResult.isUnchanged, true);
	assert.equal(unchangedResult.canApply, false);
	assert.ok(unchangedResult.warnings.includes("unchanged-output"));

	// Low coverage (< 2%): tiny 4x4 yellow corner on dark image -> warns low-coverage
	const mostlyDark = new Uint8ClampedArray(100 * 100 * 4);
	for (let y = 0; y < 100; y += 1) {
		for (let x = 0; x < 100; x += 1) {
			const idx = (y * 100 + x) * 4;
			const isTinyBg = x < 6 && y < 6; // 36 / 10000 = 0.36% < 2%
			mostlyDark[idx] = isTinyBg ? 251 : 25;
			mostlyDark[idx + 1] = isTinyBg ? 240 : 25;
			mostlyDark[idx + 2] = isTinyBg ? 26 : 30;
			mostlyDark[idx + 3] = 255;
		}
	}
	const lowCov = analyzeSolidBackgroundRgba(mostlyDark, 100, 100, {
		targetColor: YELLOW_BG,
		sensitivity: 30,
	});
	assert.equal(lowCov.status, "analyzed");
	assert.ok(lowCov.removedCoverage > 0 && lowCov.removedCoverage < 0.02);
	assert.ok(lowCov.warnings.includes("low-coverage"));
	assert.equal(lowCov.canApply, true, "nonempty <2% result stays reviewable with warning");

	// High coverage (> 96%): tiny 10x10 subject on 100x100 yellow canvas -> warns high-coverage
	const tinySubject = new Uint8ClampedArray(100 * 100 * 4);
	for (let y = 0; y < 100; y += 1) {
		for (let x = 0; x < 100; x += 1) {
			const idx = (y * 100 + x) * 4;
			const isSubj = x >= 45 && x < 55 && y >= 45 && y < 55; // 100 / 10000 = 1% -> 99% removed
			tinySubject[idx] = isSubj ? 20 : 251;
			tinySubject[idx + 1] = isSubj ? 20 : 240;
			tinySubject[idx + 2] = isSubj ? 20 : 26;
			tinySubject[idx + 3] = 255;
		}
	}
	const highCov = analyzeSolidBackgroundRgba(tinySubject, 100, 100, { sensitivity: 48 });
	assert.equal(highCov.status, "analyzed");
	assert.ok(highCov.removedCoverage > 0.96);
	assert.ok(highCov.warnings.includes("high-coverage"));
	assert.equal(highCov.canApply, true, "nonempty >96% result stays reviewable with warning");
});

import { readFile } from "node:fs/promises";
import path from "node:path";
import {
	DEMO_SAMPLE_URL,
	getExportBlocker,
	getFrontSourceStateKey,
	isRecoverySessionCurrent,
	shouldPromptSolidBgReview,
} from "../../components/keychain-builder/image/inputSelection.ts";
import {
	createLocalMediaStore,
	resolveConfigForExport,
	revokeUnusedLocalUrls,
} from "../../components/keychain-builder/image/deferredUpload.ts";
import {
	cloneImageFace,
	collectReferencedBlobUrls,
	createInitialVariantState,
	createVariantBFromActive,
	deleteVariant,
	updateActiveVariant,
} from "../../components/keychain-builder/image/variantComparison.ts";
import { getFaceImageUrl } from "../../components/keychain-builder/image/imageFace.ts";
import { runDieCutGeometryRequest } from "../../components/keychain-builder/hooks/useDieCutGeometry.ts";

const root = process.cwd();

test("2.1 shouldPromptSolidBgReview & getFrontSourceStateKey skip frames, samples, transparent originals, and explicit choices while invalidating on same-original URL changes", async () => {
	// Fixed frame -> false
	assert.equal(
		shouldPromptSolidBgReview({
			shapeType: "frame",
			front: { url: "blob:opaque-1", transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
			frontAlphaKind: "opaque",
		}),
		false
	);
	// Demo sample -> false
	assert.equal(
		shouldPromptSolidBgReview({
			shapeType: "die-cut",
			front: { url: DEMO_SAMPLE_URL, transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
			isDemoSample: true,
			frontAlphaKind: "opaque",
		}),
		false
	);
	// Transparent original -> false
	assert.equal(
		shouldPromptSolidBgReview({
			shapeType: "die-cut",
			front: { url: "blob:transparent-1", transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
			frontAlphaKind: "transparent",
		}),
		false
	);
	// Saved-link reload with explicit processed choice -> false
	assert.equal(
		shouldPromptSolidBgReview({
			shapeType: "die-cut",
			front: {
				url: "https://cdn.sanity.io/images/demo/orig.jpg",
				processedUrl: "https://cdn.sanity.io/images/demo/cutout.png",
				useProcessed: true,
				transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false },
			},
			frontAlphaKind: undefined,
		}),
		false
	);
	// Restored original after confirmation -> false (never auto-removes again!)
	assert.equal(
		shouldPromptSolidBgReview({
			shapeType: "die-cut",
			front: {
				url: "blob:opaque-1",
				processedUrl: "blob:cutout-1",
				useProcessed: false,
				transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false },
			},
			frontAlphaKind: "opaque",
		}),
		false
	);
	// New opaque die-cut front -> true (prompts review, never silently mutates)
	assert.equal(
		shouldPromptSolidBgReview({
			shapeType: "die-cut",
			front: { url: "blob:opaque-1", transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
			frontAlphaKind: "opaque",
		}),
		true
	);

	// Same front.url with changed processedUrl / useProcessed produces distinct state keys
	const t = { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false };
	const k1 = getFrontSourceStateKey({ url: "blob:orig", transform: t });
	const k2 = getFrontSourceStateKey({ url: "blob:orig", processedUrl: "blob:cut1", useProcessed: true, transform: t });
	const k3 = getFrontSourceStateKey({ url: "blob:orig", processedUrl: "blob:cut1", useProcessed: false, transform: t });
	const k4 = getFrontSourceStateKey({ url: "blob:orig", processedUrl: "blob:cut2", useProcessed: true, transform: t });
	assert.equal(new Set([k1, k2, k3, k4]).size, 4);

	// Builder source uses lossless PNG registration and never auto-commits removeSolidBackground
	const builderSrc = await readFile(path.join(root, "components/keychain-builder/KeychainBuilder.tsx"), "utf8");
	assert.match(builderSrc, /keychain-front-background-removed\.png/);
	assert.doesNotMatch(builderSrc, /keychain-front-background-removed\.webp/);
	assert.doesNotMatch(builderSrc, /await removeSolidBackground\(/);

	// Editor uses layout-expanding zoom (never CSS transform: scale(zoom)) so 2x scroll reaches collar & hem
	const editorSrc = await readFile(
		path.join(root, "components/keychain-builder/controls/SolidBgRemovalEditor.tsx"),
		"utf8"
	);
	assert.match(editorSrc, /computeSolidBgDisplaySize/);
	assert.doesNotMatch(editorSrc, /transform:\s*`scale\(\$\{zoom\}\)`/);

	const fit1x = computeSolidBgDisplaySize({
		stageWidth: 680,
		stageHeight: 340,
		imageWidth: 480,
		imageHeight: 560,
		zoom: 1,
	});
	assert.ok(fit1x.width <= 664 && fit1x.height <= 324);
	const fit2x = computeSolidBgDisplaySize({
		stageWidth: 680,
		stageHeight: 340,
		imageWidth: 480,
		imageHeight: 560,
		zoom: 2,
	});
	assert.equal(fit2x.width, fit1x.baseWidth * 2);
	assert.equal(fit2x.height, fit1x.baseHeight * 2);
	assert.ok(fit2x.height > 340, "2x expands layout height beyond stage so overflow:auto scrolls cleanly");
});

test("2.2 & 2.3 failure, cancel, and stale async replies across A/B switches are rejected cleanly", async () => {
	const captured = {
		variantId: "A",
		face: "front",
		sourceUrl: "blob:orig-yellow",
		configRevision: 3,
		faceSelectionRevision: 2,
		requestId: 1,
		cancelled: false,
	};
	assert.equal(isRecoverySessionCurrent(captured, { ...captured }), true);
	// Cancelled session -> rejected
	assert.equal(isRecoverySessionCurrent({ ...captured, cancelled: true }, { ...captured }), false);
	// Switched variant A -> B -> rejected
	assert.equal(isRecoverySessionCurrent(captured, { ...captured, variantId: "B" }), false);
	// Replaced source image -> rejected
	assert.equal(isRecoverySessionCurrent(captured, { ...captured, sourceUrl: "blob:other" }), false);
	// Stale requestId -> rejected
	assert.equal(isRecoverySessionCurrent(captured, { ...captured, requestId: 2 }), false);

	// Aborted worker check returns cancelled and terminates worker
	const controller = new AbortController();
	let terminated = false;
	const workerPromise = runDieCutGeometryRequest(
		{
			mask: { width: 10, height: 10, alpha: new Uint8Array(100) },
			sizeCm: 5,
			smoothness: 4,
			paddingPx: 20,
		},
		{
			revision: 1,
			signal: controller.signal,
			createWorker: () => ({
				onmessage: null,
				onerror: null,
				postMessage: () => {
					controller.abort();
				},
				terminate: () => {
					terminated = true;
				},
			}),
		}
	);
	const outcome = await workerPromise;
	assert.equal(outcome.status, "cancelled");
	assert.equal(terminated, true);
});

test("2.3 cutout -> crop -> Undo -> original lifecycle and export asset selection across A/B variants", async () => {
	const store = createLocalMediaStore();
	const shirt = createSyntheticYellowShirtRgba(100, 100, YELLOW_BG);
	const origJpg = await sharp(Buffer.from(shirt.data), {
		raw: { width: 100, height: 100, channels: 4 },
	})
		.jpeg({ quality: 92 })
		.toBuffer();
	const cutoutPng = await sharp(Buffer.from(shirt.data), {
		raw: { width: 100, height: 100, channels: 4 },
	})
		.png()
		.toBuffer();
	const croppedPng = await sharp(Buffer.from(shirt.data), {
		raw: { width: 100, height: 100, channels: 4 },
	})
		.extract({ left: 10, top: 10, width: 80, height: 80 })
		.png()
		.toBuffer();

	const origUrl = store.register(new File([origJpg], "shirt.jpg", { type: "image/jpeg" }), "shirt.jpg", {
		width: 100,
		height: 100,
		alphaKind: "opaque",
		mime: "image/jpeg",
	});
	const cutoutUrl = store.register(
		new File([cutoutPng], "keychain-front-background-removed.png", { type: "image/png" }),
		"keychain-front-background-removed.png",
		{ width: 100, height: 100, alphaKind: "transparent", mime: "image/png" }
	);
	const croppedUrl = store.register(
		new File([croppedPng], "keychain-front-cropped.png", { type: "image/png" }),
		"keychain-front-cropped.png",
		{ width: 80, height: 80, alphaKind: "transparent", mime: "image/png" }
	);

	const baseConfig = {
		version: 1,
		ringId: "ring-01",
		shape: { type: "die-cut", paddingMm: 2, smoothness: 4 },
		sizeCm: 5,
		cutBorderPx: 20,
		acrylicId: "clear",
		printSides: 1,
		backMode: "through-acrylic",
		front: {
			url: origUrl,
			processedUrl: cutoutUrl,
			useProcessed: true,
			transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false },
		},
		material: { thicknessMm: 3 },
	};

	// Export blocker active while recovery editor is open
	const blocker = getExportBlocker({
		recoveryEditorActive: true,
		config: baseConfig,
		hasLocalBlob: (u) => store.has(u),
		dieCutReady: true,
		dieCutStatus: "ready",
		dieCutSourceStatus: "ready",
	});
	assert.equal(blocker?.code, "recovery-active");

	// 1. Active processed cutout -> export uploads BOTH original and processed assets
	const uploadedNames1 = [];
	let uploadCounter = 0;
	const mockUpload = async (file, name) => {
		uploadedNames1.push(name || file.name);
		uploadCounter += 1;
		const hex = String(uploadCounter).padStart(40, "a");
		const ext = (name || file.name).endsWith(".jpg") ? "jpg" : "png";
		return {
			image: { _type: "image", asset: { _type: "reference", _ref: `image-${hex}-100x100-${ext}` } },
			url: `https://cdn.sanity.io/images/demo/prod/${hex}-100x100.${ext}`,
		};
	};
	const exportedProcessed = await resolveConfigForExport(baseConfig, store, mockUpload);
	assert.deepEqual(uploadedNames1.sort(), ["keychain-front-background-removed.png", "shirt.jpg"]);
	assert.ok(exportedProcessed.front.image?.asset._ref);
	assert.ok(exportedProcessed.front.processedImage?.asset._ref);
	assert.equal(exportedProcessed.front.useProcessed, true);

	// 2. Restored original (useProcessed: false) -> export omits unused local cutout
	const store2 = createLocalMediaStore();
	const origUrl2 = store2.register(new File([origJpg], "shirt.jpg", { type: "image/jpeg" }), "shirt.jpg");
	const cutoutUrl2 = store2.register(
		new File([cutoutPng], "keychain-front-background-removed.png", { type: "image/png" }),
		"keychain-front-background-removed.png"
	);
	const uploadedNames2 = [];
	const exportedOrig = await resolveConfigForExport(
		{ ...baseConfig, front: { ...baseConfig.front, url: origUrl2, processedUrl: cutoutUrl2, useProcessed: false } },
		store2,
		async (file, name) => {
			uploadedNames2.push(name || file.name);
			return {
				image: { _type: "image", asset: { _type: "reference", _ref: "image-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb-100x100-jpg" } },
				url: "https://cdn.sanity.io/images/demo/prod/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb-100x100.jpg",
			};
		}
	);
	assert.deepEqual(uploadedNames2, ["shirt.jpg"]);
	assert.equal(exportedOrig.front.processedUrl, undefined);
	assert.equal(exportedOrig.front.processedImage, undefined);

	// 3. Cutout -> Crop -> Export (uploads ONLY crop) -> Undo crop (restores cutout) -> Original (restores opaque orig)
	let variantState = createInitialVariantState(baseConfig, false, "opaque");
	const preCropFront = { face: cloneImageFace(baseConfig.front), alphaKind: "opaque" };
	variantState = updateActiveVariant(variantState, (slot) => ({
		...slot,
		config: {
			...slot.config,
			front: { url: croppedUrl, transform: { ...slot.config.front.transform } },
		},
		frontAlphaKind: "transparent",
		preCropFront,
	}));

	// Clone to Variant B, delete A -> blobs still retained safely!
	variantState = createVariantBFromActive(variantState);
	variantState = deleteVariant(variantState, "A");
	const retained = collectReferencedBlobUrls(variantState);
	assert.equal(retained.has(croppedUrl), true);
	assert.equal(retained.has(cutoutUrl), true);
	assert.equal(retained.has(origUrl), true);
	const revoked = revokeUnusedLocalUrls(store, [origUrl, cutoutUrl, croppedUrl], retained);
	assert.deepEqual(revoked, []);

	// Export after crop uploads ONLY cropped PNG (omits earlier sheet & intermediate cutout)
	const store3 = createLocalMediaStore();
	const croppedUrl3 = store3.register(
		new File([croppedPng], "keychain-front-cropped.png", { type: "image/png" }),
		"keychain-front-cropped.png"
	);
	const uploadedNames3 = [];
	await resolveConfigForExport(
		{ ...variantState.slots.A.config, front: { ...variantState.slots.A.config.front, url: croppedUrl3 } },
		store3,
		async (file, name) => {
			uploadedNames3.push(name || file.name);
			return {
				image: { _type: "image", asset: { _type: "reference", _ref: "image-cccccccccccccccccccccccccccccccccccccccc-80x80-png" } },
				url: "https://cdn.sanity.io/images/demo/prod/cccccccccccccccccccccccccccccccccccccccc-80x80.png",
			};
		}
	);
	assert.deepEqual(uploadedNames3, ["keychain-front-cropped.png"]);

	// Undo crop restores the cutout face; then "Dùng ảnh gốc" restores the full opaque original
	const restoredCutoutFace = cloneImageFace(variantState.slots.A.preCropFront.face);
	assert.equal(getFaceImageUrl(restoredCutoutFace), cutoutUrl);
	const restoredOriginalFace = { ...restoredCutoutFace, useProcessed: false };
	assert.equal(getFaceImageUrl(restoredOriginalFace), origUrl);

	store.clear();
	store2.clear();
	store3.clear();
});
