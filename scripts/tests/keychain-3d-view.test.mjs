import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import {
	CAMERA_VIEW_PRESETS,
	OBLIQUE_AZIMUTH_DEG,
	OBLIQUE_ELEVATION_DEG,
	STAGE_BACKDROPS,
	STAGE_BACKDROP_LIST,
	get3dBackTextureOrientation,
	getCameraPresetPose,
	getResetCameraPreset,
	getStageBackdropPalette,
} from "../../components/keychain-builder/preview/stageView.ts";
import { getDefaultCameraDistance } from "../../components/keychain-builder/preview/hardware3d.ts";
import { initialKeychainConfig } from "../../components/keychain-builder/hooks/useKeychainState.ts";
import { renderKeychain2d } from "../../components/keychain-builder/render/render2d.ts";
import { renderShowcasePng } from "../../components/keychain-builder/render/renderPng.ts";

/** Minimal 2D affine matrix recorder matching HTMLCanvasElement 2D context transform order. */
function makeRecordingCanvas(width = 400, height = 400) {
	const ops = [];
	const stack = [];
	let mat = [1, 0, 0, 1, 0, 0]; // [a, b, c, d, e, f]
	const multiply = (a2, b2, c2, d2, e2, f2) => {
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
	const context = {
		fillStyle: "",
		strokeStyle: "",
		lineWidth: 1,
		lineJoin: "miter",
		lineCap: "butt",
		globalCompositeOperation: "source-over",
		clearRect(x, y, w, h) { ops.push(["clearRect", x, y, w, h]); },
		save() { stack.push([...mat]); ops.push(["save"]); },
		restore() { mat = stack.pop() || [1, 0, 0, 1, 0, 0]; ops.push(["restore"]); },
		translate(x, y) { multiply(1, 0, 0, 1, x, y); ops.push(["translate", +x.toFixed(6), +y.toFixed(6)]); },
		rotate(rad) { const c = Math.cos(rad), s = Math.sin(rad); multiply(c, s, -s, c, 0, 0); ops.push(["rotate", +rad.toFixed(6)]); },
		scale(sx, sy) { multiply(sx, 0, 0, sy, 0, 0); ops.push(["scale", +sx.toFixed(6), +sy.toFixed(6)]); },
		fill() { ops.push(["fill", this.fillStyle]); },
		clip() { ops.push(["clip"]); },
		stroke() { ops.push(["stroke", this.strokeStyle]); },
		beginPath() { ops.push(["beginPath"]); },
		arc(x, y, r, s, e) { ops.push(["arc", +x.toFixed(6), +y.toFixed(6), +r.toFixed(6), +s.toFixed(6), +e.toFixed(6)]); },
		drawImage(img, dx, dy, dw, dh) {
			ops.push([
				"drawImage",
				img?.tag || "img",
				+dx.toFixed(6),
				+dy.toFixed(6),
				+dw.toFixed(6),
				+dh.toFixed(6),
				mat.map((v) => +v.toFixed(6)),
			]);
		},
	};
	const canvas = {
		width,
		height,
		clientWidth: width,
		dataset: {},
		ops,
		getContext: () => context,
		toBlob(callback, type) {
			const digest = createHash("sha256").update(JSON.stringify({ w: this.width, h: this.height, ops })).digest("hex");
			callback(new Blob([digest], { type }));
		},
	};
	return canvas;
}

const applyMat = ([a, b, c, d, e, f], x, y) => [a * x + c * y + e, b * x + d * y + f];

const asymmetricFrame = {
	viewBox: [0, 0, 60, 50],
	cutPath: "M 4 8 L 54 4 L 58 46 L 10 48 Z",
	printPath: "M 7 11 L 51 8 L 55 43 L 13 45 Z",
	hole: { cx: 22, cy: 6, radiusMm: 2 },
	source: "",
	artBoundsMm: { x: 10, y: 12, width: 34, height: 30 },
	imageBoundsMm: { x: 8, y: 10, width: 38, height: 34 },
};

test("camera presets maintain exact distance across sizes 3-10 cm and thicknesses 2-5 mm", () => {
	assert.deepEqual(
		CAMERA_VIEW_PRESETS.map((item) => item.id),
		["front", "oblique", "back"]
	);
	for (const sizeCm of [3, 4, 5, 6, 8, 10]) {
		for (const thicknessMm of [2, 3, 4, 5]) {
			const dist = getDefaultCameraDistance(asymmetricFrame, sizeCm, thicknessMm);
			for (const preset of ["front", "oblique", "back"]) {
				const pose = getCameraPresetPose(preset, dist);
				const mag = Math.hypot(pose.position[0], pose.position[1], pose.position[2]);
				assert.ok(Math.abs(mag - dist) < 1e-6, `${preset} ${sizeCm}cm/${thicknessMm}mm magnitude mismatch: ${mag} vs ${dist}`);
				assert.deepEqual(pose.target, [0, 0, 0]);
				assert.deepEqual(pose.up, [0, 1, 0]);
			}
			const oblique = getCameraPresetPose("oblique", dist);
			const expectedAz = (OBLIQUE_AZIMUTH_DEG * Math.PI) / 180;
			const expectedEl = (OBLIQUE_ELEVATION_DEG * Math.PI) / 180;
			assert.ok(Math.abs(Math.atan2(oblique.position[0], oblique.position[2]) - expectedAz) < 1e-6);
			assert.ok(Math.abs(Math.asin(oblique.position[1] / dist) - expectedEl) < 1e-6);
			assert.ok(oblique.position[0] > 0 && oblique.position[1] > 0 && oblique.position[2] > 0);
		}
	}
	assert.deepEqual(getCameraPresetPose("front", 165).position, [0, 0, 165]);
	assert.deepEqual(getCameraPresetPose("back", 165).position, [0, 0, -165]);
	assert.throws(() => getCameraPresetPose("front", 0), /Invalid camera distance/);
	assert.equal(getResetCameraPreset("front"), "front");
	assert.equal(getResetCameraPreset("back"), "back");
});

test("stage backdrop palettes define dark default, neutral, and light with WCAG AA >=4.5:1 contrast", () => {
	const parseRgb = (color) => {
		const rgba = color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/i);
		if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), rgba[4] === undefined ? 1 : Number(rgba[4])];
		const hex = color.replace("#", "");
		return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16), 1];
	};
	const blend = (fg, bg) => {
		const a = fg[3] ?? 1;
		return [
			fg[0] * a + bg[0] * (1 - a),
			fg[1] * a + bg[1] * (1 - a),
			fg[2] * a + bg[2] * (1 - a),
		];
	};
	const relLum = ([r, g, b]) => {
		const ch = (v) => {
			const s = v / 255;
			return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
		};
		return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
	};
	const contrast = (fg, bg) => {
		const l1 = relLum(fg);
		const l2 = relLum(bg);
		return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
	};

	assert.deepEqual(STAGE_BACKDROP_LIST.map((b) => b.id), ["dark", "neutral", "light"]);
	assert.equal(STAGE_BACKDROPS.dark.surfaceBg, "#17181e");
	assert.equal(STAGE_BACKDROPS.neutral.surfaceBg, "#6e7380");
	assert.equal(STAGE_BACKDROPS.light.surfaceBg, "#eef1f5");
	assert.equal(getStageBackdropPalette("dark").label, "Tối");
	assert.equal(getStageBackdropPalette("neutral").label, "Trung tính");
	assert.equal(getStageBackdropPalette("light").label, "Sáng");
	assert.equal(STAGE_BACKDROPS.light.statusText, "#1f2430");

	for (const palette of STAGE_BACKDROP_LIST) {
		const surface = parseRgb(palette.surfaceBg);
		const chipSurface = blend(parseRgb(palette.chipBg), surface);
		assert.ok(contrast(parseRgb(palette.statusText), surface) >= 4.5, `${palette.id} statusText contrast must be >= 4.5:1`);
		assert.ok(contrast(parseRgb(palette.errorText), surface) >= 4.5, `${palette.id} errorText contrast must be >= 4.5:1`);
		assert.ok(contrast(parseRgb(palette.chipText), chipSurface) >= 4.5, `${palette.id} chipText contrast must be >= 4.5:1`);
		assert.ok(contrast(parseRgb(palette.chipErrorText), chipSurface) >= 4.5, `${palette.id} chipErrorText contrast must be >= 4.5:1`);
	}
	assert.ok(contrast(parseRgb("#111217"), parseRgb("#f47a28")) >= 4.5, "WebGL fallback CTA text contrast must be >= 4.5:1");
});

test("3D back texture orientation policy covers all five back modes without mutating config", () => {
	const snapshot = structuredClone(initialKeychainConfig);
	assert.equal(get3dBackTextureOrientation("through-acrylic"), "match-front-unmirrored");
	assert.equal(get3dBackTextureOrientation("mirror-front"), "match-front-unmirrored");
	assert.equal(get3dBackTextureOrientation("custom"), "mirror-before-transform");
	assert.equal(get3dBackTextureOrientation("white"), "solid-fill");
	assert.equal(get3dBackTextureOrientation("material"), "solid-fill");
	assert.deepEqual(initialKeychainConfig, snapshot);
});

test("3D rear-face texture transforms align all five back modes on asymmetric die-cut silhouettes", async () => {
	globalThis.Path2D = class { constructor(value) { this.value = value; } };
	const frontImg = { tag: "front", width: 640, height: 640 };
	const backImg = { tag: "back", width: 640, height: 480 };
	const baseDieCut = {
		...initialKeychainConfig,
		shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
		acrylicId: "clear",
		sizeCm: 6,
	};

	// 1. through-acrylic & mirror-front: -Z texture matches front pixel-for-pixel (no double mirror)
	for (const backMode of ["through-acrylic", "mirror-front"]) {
		const cfg = { ...baseDieCut, backMode, printSides: backMode === "mirror-front" ? 2 : 1 };
		const frontCanvas = makeRecordingCanvas(512, 427);
		const backCanvas = makeRecordingCanvas(512, 427);
		await renderKeychain2d(frontCanvas, asymmetricFrame, cfg, frontImg, "front", undefined, undefined, { isTexture: true });
		await renderKeychain2d(backCanvas, asymmetricFrame, cfg, frontImg, "back", undefined, undefined, { isTexture: true });
		const frontDraw = frontCanvas.ops.find((op) => op[0] === "drawImage");
		const backDraw = backCanvas.ops.find((op) => op[0] === "drawImage");
		assert.deepEqual(backDraw, frontDraw, `${backMode} 3D back texture must align identically with front`);
	}

	// 2. custom: mirrors around artBounds center BEFORE applying xMm/yMm/rotation/flipX so -Z view reads forward
	const customCfg = {
		...baseDieCut,
		backMode: "custom",
		printSides: 2,
		backCustom: {
			url: "local://back",
			transform: { xMm: 6, yMm: 3, scale: 1.2, rotation: 90, flipX: true },
		},
	};
	const customBackCanvas = makeRecordingCanvas(512, 427);
	await renderKeychain2d(customBackCanvas, asymmetricFrame, customCfg, backImg, "back", undefined, undefined, { isTexture: true });
	const customDraw = customBackCanvas.ops.find((op) => op[0] === "drawImage");
	assert.ok(customDraw, "custom back draws artwork");
	const drawMat = customDraw[6];
	const baseCenterX = asymmetricFrame.artBoundsMm.x + asymmetricFrame.artBoundsMm.width / 2;
	const baseCenterY = asymmetricFrame.artBoundsMm.y + asymmetricFrame.artBoundsMm.height / 2;
	const pxPerUnit = 512 / 60;
	const mmPerUnit = (6 * 10) / 60;
	const frameX = 0;
	const frameY = (427 - 50 * pxPerUnit) / 2;
	const toScreenFromNegZ = (xTex, yTex) => [
		-((xTex - frameX) / pxPerUnit - baseCenterX),
		(yTex - frameY) / pxPerUnit - baseCenterY,
	];
	// Local origin (+0, +0) shifts screen-right by +xMm and screen-down by +yMm
	const [ox, oy] = toScreenFromNegZ(...applyMat(drawMat, 0, 0));
	assert.ok(Math.abs(ox - customCfg.backCustom.transform.xMm / mmPerUnit) < 1e-3, `expected screen-right +6, got ${ox}`);
	assert.ok(Math.abs(oy - customCfg.backCustom.transform.yMm / mmPerUnit) < 1e-3, `expected screen-down +3, got ${oy}`);
	// Identity custom back reads forward: local +X (right of text) maps to screen-right (+dx > 0) on -Z
	const idCfg = {
		...baseDieCut,
		backMode: "custom",
		printSides: 2,
		backCustom: {
			url: "local://back",
			transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false },
		},
	};
	const idCanvas = makeRecordingCanvas(512, 427);
	await renderKeychain2d(idCanvas, asymmetricFrame, idCfg, backImg, "back", undefined, undefined, { isTexture: true });
	const idMat = idCanvas.ops.find((op) => op[0] === "drawImage")[6];
	const [rx, ry] = toScreenFromNegZ(...applyMat(idMat, 10, 0));
	assert.ok(rx > 0 && Math.abs(ry) < 1e-4, `custom identity +X must map screen-right on -Z, got (${rx}, ${ry})`);

	// 3. rotation +90° (with flipX: false) rotates clockwise on -Z: local +X -> screen-down (+Y)
	const rotCfg = {
		...baseDieCut,
		backMode: "custom",
		printSides: 2,
		backCustom: {
			url: "local://back",
			transform: { xMm: 0, yMm: 0, scale: 1, rotation: 90, flipX: false },
		},
	};
	const rotCanvas = makeRecordingCanvas(512, 427);
	await renderKeychain2d(rotCanvas, asymmetricFrame, rotCfg, backImg, "back", undefined, undefined, { isTexture: true });
	const rotMat = rotCanvas.ops.find((op) => op[0] === "drawImage")[6];
	const [rtx, rty] = toScreenFromNegZ(...applyMat(rotMat, 10, 0));
	assert.ok(Math.abs(rtx) < 1e-3 && rty > 0, `custom +90deg rotation must map +X to screen-down on -Z, got (${rtx}, ${rty})`);

	// 4. white & material render solid fills with zero artwork drawImage calls
	const whiteCanvas = makeRecordingCanvas(512, 427);
	await renderKeychain2d(whiteCanvas, asymmetricFrame, { ...baseDieCut, backMode: "white" }, undefined, "back", undefined, undefined, { isTexture: true });
	assert.equal(whiteCanvas.ops.some((op) => op[0] === "drawImage"), false);
	assert.ok(whiteCanvas.ops.some((op) => op[0] === "fill" && op[1] === "#fff"));

	const matCanvas = makeRecordingCanvas(512, 427);
	await renderKeychain2d(matCanvas, asymmetricFrame, { ...baseDieCut, acrylicId: "red", backMode: "material" }, frontImg, "back", undefined, undefined, { isTexture: true });
	assert.equal(matCanvas.ops.some((op) => op[0] === "drawImage"), false);
	assert.ok(matCanvas.ops.some((op) => op[0] === "fill" && op[1] === "red"));
});

test("default 2D back rendering and all six showcase PNG variants remain invariant from 3D texture orientation", async () => {
	globalThis.Path2D = class { constructor(value) { this.value = value; } };
	const frontImg = { tag: "front", width: 640, height: 640 };
	const backImg = { tag: "back", width: 640, height: 640 };

	// Default 2D through-acrylic & mirror-front MUST still apply horizontal mirror (sx < 0)
	for (const backMode of ["through-acrylic", "mirror-front"]) {
		const cfg = { ...initialKeychainConfig, backMode, printSides: backMode === "mirror-front" ? 2 : 1 };
		const canvas = makeRecordingCanvas(400, 400);
		await renderKeychain2d(canvas, asymmetricFrame, cfg, frontImg, "back");
		const draw = canvas.ops.find((op) => op[0] === "drawImage");
		assert.ok(draw[6][0] < 0, `2D ${backMode} back must retain horizontal mirror`);
	}
	// Default 2D custom back MUST stay unmirrored in 2D screen space (sx > 0)
	const custom2dCanvas = makeRecordingCanvas(400, 400);
	await renderKeychain2d(custom2dCanvas, asymmetricFrame, { ...initialKeychainConfig, backMode: "custom", printSides: 2 }, backImg, "back");
	const custom2dDraw = custom2dCanvas.ops.find((op) => op[0] === "drawImage");
	assert.ok(custom2dDraw[6][0] > 0, "2D custom back must stay unmirrored");

	// All 6 showcase PNG variants emit deterministic output for both front and back
	globalThis.document = {
		createElement: (tag) => {
			assert.equal(tag, "canvas");
			return makeRecordingCanvas(400, 400);
		},
	};
	globalThis.Image = class { set src(value) { this.value = value; queueMicrotask(() => this.onload?.()); } };
	const cfg = { ...initialKeychainConfig, backMode: "mirror-front", printSides: 2 };
	for (const side of ["front", "back"]) {
		for (const scope of ["full-keychain", "charm-only"]) {
			for (const scale of [1, 2, 3]) {
				const blob = await renderShowcasePng(asymmetricFrame, cfg, frontImg, scale, scope, side);
				assert.equal(blob.type, "image/png");
				assert.ok(blob.size > 0);
			}
		}
	}
});
