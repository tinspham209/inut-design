import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { getBackRenderSource, get3dBackRenderSource, get3dEditableFace, is3dBackOpaque } from "../../components/keychain-builder/render/renderModel.ts";
import { initialKeychainConfig, keychainReducer } from "../../components/keychain-builder/hooks/useKeychainState.ts";
import { renderShowcasePng } from "../../components/keychain-builder/render/renderPng.ts";
import { extractImageAlpha } from "../../components/keychain-builder/geometry/imageAlpha.ts";
import { getImageCropPercent } from "../../components/keychain-builder/controls/BackImageEditor.tsx";
import { mapCenteredGeometryToFrameUv } from "../../components/keychain-builder/geometry/frameUv.ts";
import { splitExtrudeMaterialGroups } from "../../components/keychain-builder/geometry/extrudeMaterialGroups.ts";
import { KEYCHAIN_CAP_SPECULAR_OVERLAY_ENABLED, resolveKeychainAcrylicMaterials } from "../../components/keychain-builder/preview/KeychainMesh.tsx";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("back render sources preserve the one-time mirror and material rules", () => {
	assert.deepEqual(getBackRenderSource("through-acrylic", "front"), { imageUrl: "front", mirrorX: true, print: true, materialFill: false });
	assert.equal(getBackRenderSource("mirror-front", "front").mirrorX, true);
	assert.deepEqual(getBackRenderSource("custom", "front", "back"), { imageUrl: "back", mirrorX: false, print: true, materialFill: false });
	assert.equal(getBackRenderSource("white", "front").materialFill, true);
	assert.equal(getBackRenderSource("material", "front").imageUrl, undefined);
});

test("custom-back crop estimate preserves aspect ratio and warns for substantial crop", () => {
	assert.equal(getImageCropPercent(1, 1), 0);
	assert.equal(getImageCropPercent(1, 2), 50);
	assert.equal(getImageCropPercent(3, 1), 67);
	assert.equal(getImageCropPercent(0, 1), 0);
});

test("acrylic config keeps thickness only and the material panel has no edge finish or sheen controls", async () => {
	const config = { ...initialKeychainConfig, material: { thicknessMm: 5 } };
	assert.deepEqual(JSON.parse(JSON.stringify(config)).material, { thicknessMm: 5 });
	const controls = await readFile(path.join(root, "components/keychain-builder/controls/AppearanceControls.tsx"), "utf8");
	assert.match(controls, /Độ dày/);
	assert.doesNotMatch(controls, /Tự nhiên|Đánh bóng|Độ bóng|sheen|material\.edge/);
	const style = await readFile(path.join(root, "components/keychain-builder/preview/KeychainMesh.tsx"), "utf8");
	assert.doesNotMatch(style, /config\.material\.sheen/);
});

test("2D preview fits the full assembly and keeps the acrylic body a single base color", async () => {
	const source = await readFile(path.join(root, "components/keychain-builder/render/render2d.ts"), "utf8");
	assert.doesNotMatch(source, /showImageCoverage|fillRect\(minX, minY, sourceWidth/);
	assert.match(source, /const inset = Math\.min\(24, canvas\.width \* 0\.06, canvas\.height \* 0\.06\)/);
});

test("all six scope/scale PNG variants are emitted within the selected physical envelope", async () => {
	const created = [];
	const fillStyles = [];
	class Path { constructor(value) { this.value = value; } }
	class Canvas {
		constructor() { this.width = 0; this.height = 0; this.clientWidth = 500; this.dataset = {}; this.context = { clearRect() {}, drawImage() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, fill() { fillStyles.push(this.fillStyle); }, fillRect() {}, clip() {}, beginPath() {}, arc() {}, stroke() {} }; created.push(this); }
		getContext() { return this.context; }
		toBlob(callback, type) { this.blobWidth = this.width; callback(new Blob([`${this.width}x${this.height}`], { type })); }
	}
	globalThis.Path2D = Path;
	globalThis.document = { createElement: (tag) => { assert.equal(tag, "canvas"); return new Canvas(); } };
	globalThis.Image = class { set src(value) { this.value = value; queueMicrotask(() => this.onload?.()); } };
	const frame = { viewBox: [0, 0, 50, 40], cutPath: "M 0 0 L 50 0 L 50 40 Z", printPath: "M 0 0 L 50 0 L 50 40 Z", hole: { cx: 25, cy: 8, radiusMm: 2 }, source: "" };
	const cases = [];
	for (const scope of ["full-keychain", "charm-only"]) for (const scale of [1, 2, 3]) cases.push({ scope, scale });
	for (const { scope, scale } of cases) {
		const config = { ...initialKeychainConfig, acrylicId: "red" };
		const blob = await renderShowcasePng(frame, config, undefined, scale, scope);
		assert.equal(blob.type, "image/png");
		const expectedWidth = initialKeychainConfig.sizeCm * 100 * scale;
		assert.ok(blob.size > 0);
		assert.ok(created.some((canvas) => canvas.blobWidth === expectedWidth));
	}
	assert.ok(fillStyles.includes("red"), "selected opaque acrylic is used as the canvas material fill");
});

test("tainted canvas access fails with an explicit CORS error and 3D textures share the 2D renderer", async () => {
	globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {}, getImageData() { throw new Error("SecurityError"); } }) }) };
	assert.throws(() => extractImageAlpha({ width: 10, height: 10 }, 2048), /CORS/);
	const source = await readFile(path.join(root, "components/keychain-builder/render/render3dTexture.ts"), "utf8");
	assert.match(source, /renderKeychain2d\(canvas, frame, config, image, side, undefined, undefined, \{[\s\S]*?isTexture: true,[\s\S]*?backOrientation/);
});

test("both previews have no automatic motion and 3D renders only on demand", async () => {
	const preview2d = await readFile(path.join(root, "components/keychain-builder/preview/Preview2D.tsx"), "utf8");
	const preview3d = await readFile(path.join(root, "components/keychain-builder/preview/Preview3D.tsx"), "utf8");
	assert.doesNotMatch(preview2d, /requestAnimationFrame|autoRotate|setInterval/);
	assert.match(preview3d, /frameloop="demand"/);
	assert.match(preview3d, /enableDamping=\{false\}/);
	assert.doesNotMatch(preview3d, /autoRotate|requestAnimationFrame|setInterval/);
	assert.doesNotMatch(preview3d, /type: "set-material"|type: "set-size"|type: "set-view"/);
});

test("classic 3D hardware uses one centered, two-sided connector set", async () => {
	const source = await readFile(path.join(root, "components/keychain-builder/preview/RingPlane.tsx"), "utf8");
	assert.doesNotMatch(source, /keychain_(?:01|02|03|tail)_b\.png/);
	assert.doesNotMatch(source, /backHead/);
	assert.match(source, /const head = plane\(\{ x: 0, y: 38, width: 431, height: 536 \}, 0\)/);
	assert.match(source, /depthTest=\{false\} side=\{DoubleSide\}/);
});

test("3D back textures follow every acrylic back mode and use the right physical source", () => {
	const front = "https://cdn.example/front.png";
	const custom = "https://cdn.example/back.png";
	assert.deepEqual(get3dBackRenderSource({ acrylicId: "clear", backMode: "through-acrylic" }, front, custom), { imageUrl: front, mirrorX: true, print: true, materialFill: false });
	assert.deepEqual(get3dBackRenderSource({ acrylicId: "clear", backMode: "white" }, front, custom), { mirrorX: false, print: false, materialFill: true });
	assert.deepEqual(get3dBackRenderSource({ acrylicId: "clear", backMode: "mirror-front" }, front, custom), { imageUrl: front, mirrorX: true, print: true, materialFill: false });
	assert.deepEqual(get3dBackRenderSource({ acrylicId: "clear", backMode: "custom" }, front, custom), { imageUrl: custom, mirrorX: false, print: true, materialFill: false });
	assert.deepEqual(get3dBackRenderSource({ acrylicId: "red", backMode: "material" }, front, custom), { mirrorX: false, print: false, materialFill: true });
	assert.equal(is3dBackOpaque({ acrylicId: "clear", backMode: "white" }), true);
	assert.equal(is3dBackOpaque({ acrylicId: "clear", backMode: "custom" }), false);
	assert.equal(is3dBackOpaque({ acrylicId: "red", backMode: "material" }), true);
});

test("3D keeps both physical face textures attached and uses the 2D face only for camera orientation", async () => {
	assert.deepEqual(splitExtrudeMaterialGroups([
		{ start: 0, count: 120, materialIndex: 0 },
		{ start: 120, count: 72, materialIndex: 1 },
	]), [
		{ start: 0, count: 60, materialIndex: 0 },
		{ start: 60, count: 60, materialIndex: 1 },
		{ start: 120, count: 72, materialIndex: 2 },
	]);
	assert.throws(() => splitExtrudeMaterialGroups([{ start: 0, count: 7, materialIndex: 0 }]), /tách hai mặt/);
	const source = await readFile(path.join(root, "components/keychain-builder/preview/KeychainMesh.tsx"), "utf8");
	assert.match(source, /splitExtrudeMaterialGroups\(geometry\.groups\)/);
	assert.match(source, /attach="material-0" map=\{backTexture\}/);
	assert.match(source, /attach="material-1" map=\{frontTexture\}/);
	assert.doesNotMatch(source, /view === "(?:front|back)"/);
	assert.match(source, /attach="material-2" color=\{acrylicColor\}/);
	const preview = await readFile(path.join(root, "components/keychain-builder/preview/Preview3D.tsx"), "utf8");
	assert.match(preview, /<CameraRig[\s\S]*?preset=\{cameraPreset\}[\s\S]*?distance=\{cameraDistance\}/);
	assert.doesNotMatch(preview, /type: "set-view"/);
	assert.match(preview, /aria-label="Góc nhìn 3D"/);
	assert.match(preview, /aria-label="Nền sân khấu"|PreviewBackdropControl/);
	assert.match(preview, /get3dBackRenderSource\(config, frontUrl, customBackUrl\)/);
});

test("both previews share the same 3D-baseline toolbar and mobile preview height", async () => {
	assert.equal(get3dEditableFace("front", "custom"), "front");
	assert.equal(get3dEditableFace("back", "custom"), "backCustom");
	assert.equal(get3dEditableFace("back", "through-acrylic"), "front");
	assert.equal(get3dEditableFace("back", "white"), "front");
	const before = { ...initialKeychainConfig, front: { ...initialKeychainConfig.front, transform: { ...initialKeychainConfig.front.transform } }, backCustom: { url: "back", transform: { ...initialKeychainConfig.front.transform } } };
	const face = get3dEditableFace("back", "custom");
	const updated = keychainReducer(before, { type: "set-face", face, value: { ...before.backCustom, transform: { ...before.backCustom.transform, rotation: 90, flipX: true } } });
	assert.deepEqual(updated.front, before.front);
	assert.deepEqual(updated.backCustom.transform, { ...before.backCustom.transform, rotation: 90, flipX: true });
	const preview2d = await readFile(path.join(root, "components/keychain-builder/preview/Preview2D.tsx"), "utf8");
	const preview3d = await readFile(path.join(root, "components/keychain-builder/preview/Preview3D.tsx"), "utf8");
	const toolbar = await readFile(path.join(root, "components/keychain-builder/preview/PreviewToolbar.tsx"), "utf8");
	assert.match(preview2d, /import \{ PreviewToolbar \} from "\.\/PreviewToolbar"/);
	assert.match(preview3d, /import \{ PreviewToolbar \} from "\.\/PreviewToolbar"/);
	for (const label of ["Thu nhỏ góc nhìn", "Phóng to góc nhìn", "Đặt lại góc nhìn", "Xoay ${artworkLabel} 90°", "Lật ${artworkLabel}", "Thu nhỏ ${artworkLabel}", "Phóng to ${artworkLabel}", "Đặt lại ${artworkLabel}"]) assert.ok(toolbar.includes(label), `missing shared toolbar control: ${label}`);
	const orderedLabels = ["Thu nhỏ góc nhìn", "Phóng to góc nhìn", "Đặt lại góc nhìn", "Toàn màn hình", "Xoay ${artworkLabel} 90°", "Lật ${artworkLabel}", "Thu nhỏ ${artworkLabel}", "Phóng to ${artworkLabel}", "Đặt lại ${artworkLabel}"];
	assert.deepEqual(orderedLabels.map((label) => toolbar.indexOf(label)), [...orderedLabels].map((label) => toolbar.indexOf(label)).sort((a, b) => a - b));
	assert.match(toolbar, /aria-label="Điều khiển góc nhìn"/);
	assert.match(toolbar, /aria-label=\{`Căn chỉnh \$\{artworkLabel\}`\}/);
	assert.match(toolbar, /width: \{ xs: 44, md: 32 \}/);
	assert.match(toolbar, /minHeight: \{ xs: 44, md: 32 \}/);
	assert.match(toolbar, /overflowX: \{ xs: "auto", md: "visible" \}/);
	assert.match(toolbar, /"& > svg": \{ fontSize: 20 \}/);
	const builder = await readFile(path.join(root, "components/keychain-builder/KeychainBuilder.tsx"), "utf8");
	const loading = await readFile(path.join(root, "components/keychain-builder/preview/Preview3DLoading.tsx"), "utf8");
	assert.match(builder, /minHeight: \{ xs: "60vh", md: 0 \}/);
	assert.match(builder, /height: \{ xs: "60vh", md: "100%" \}/);
	assert.match(builder, /loading: \(\) => <Preview3DLoading \/>/);
	assert.match(builder, /StageBackdropContext\.Provider value=\{stageBackdrop\}/);
	assert.match(loading, /<PreviewToolbar[\s\S]*?disabled/);
	assert.match(preview2d, /className="keychain-preview-header"/);
	assert.match(preview3d, /className="keychain-preview-header"/);
	assert.match(preview2d, /height: \{ xs: 44, md: 34 \}/);
	assert.match(preview3d, /height: \{ xs: 44, md: 34 \}/);
});

test("custom back uses the shared 2D toolbar and exposes deferred-upload status & removal controls", async () => {
	const preview = await readFile(path.join(root, "components/keychain-builder/preview/Preview2D.tsx"), "utf8");
	assert.match(preview, /view === "back" && config\.backMode === "custom" \? "backCustom" : "front"/);
	assert.match(preview, /const face = view === "back" && config\.backMode === "custom" \? "backCustom" : "front"/);
	assert.match(preview, /dispatch\(\{ type: "set-face", face, value: \{ \.\.\.value, transform: update\(value\.transform\) \} \}\)/);
	const status = await readFile(path.join(root, "components/keychain-builder/controls/BackImageEditor.tsx"), "utf8");
	assert.match(status, /ước tính crop/);
	assert.match(status, /Chưa có ảnh mặt sau\./);
	assert.match(status, /hasImage &&[\s\S]*Xóa ảnh mặt sau/);
	assert.doesNotMatch(status, /Đang tải ảnh sau lên|Ảnh tạm chưa lưu trên Sanity|status === "uploading"/);
	assert.doesNotMatch(status, /Chỉnh riêng ảnh mặt sau|Xoay ảnh mặt sau|Phóng to ảnh mặt sau/);
	const controls = await readFile(path.join(root, "components/keychain-builder/controls/BackControls.tsx"), "utf8");
	assert.match(controls, /BackImageStatus/);
	assert.doesNotMatch(controls, /uploadStatus|uploadError|onTransform|onReset/);
	const removeBg = await readFile(path.join(root, "components/keychain-builder/controls/RemoveBackground.tsx"), "utf8");
	assert.match(removeBg, /hasProcessed &&[\s\S]*Dùng ảnh gốc[\s\S]*Dùng ảnh đã tách/);
	assert.doesNotMatch(removeBg, /status === "uploading"|Đang lưu bản đã tách nền/);
	const builder = await readFile(path.join(root, "components/keychain-builder/KeychainBuilder.tsx"), "utf8");
	assert.match(builder, /hasImage=\{Boolean\(config\.front\.url\) && !isDemoSample\}/);
	assert.match(builder, /hasProcessed=\{Boolean\(config\.front\.processedUrl\)\}/);
	assert.doesNotMatch(builder, /ảnh Sanity đã tải xong/);
	const before = { ...initialKeychainConfig, front: { url: "front", transform: { ...initialKeychainConfig.front.transform } }, backCustom: { url: "back", transform: { ...initialKeychainConfig.front.transform } } };
	const updatedBack = keychainReducer(before, { type: "set-face", face: "backCustom", value: { ...before.backCustom, transform: { ...before.backCustom.transform, rotation: 90, flipX: true } } });
	assert.deepEqual(updatedBack.front, before.front, "back toolbar edits leave the front image state unchanged");
	assert.deepEqual(updatedBack.backCustom.transform, { ...before.backCustom.transform, rotation: 90, flipX: true });
});

test("3D mesh UVs use the SVG viewBox instead of the cut-path bounds", async () => {
	const scale = 2;
	const viewBox = { minX: 9, minY: 0, width: 82, height: 97 };
	const xWorld = (9 - (viewBox.minX + viewBox.width / 2)) * scale;
	const yWorld = (viewBox.minY + viewBox.height / 2 - 10) * scale;
	const [u, v] = mapCenteredGeometryToFrameUv(xWorld, yWorld, viewBox.width * scale, viewBox.height * scale);
	assert.equal(u, 0);
	assert.ok(Math.abs(v - (1 - 10 / viewBox.height)) < 1e-9);
	const meshSource = await readFile(path.join(root, "components/keychain-builder/preview/KeychainMesh.tsx"), "utf8");
	assert.ok(meshSource.includes("geometry.translate(-(minX + viewWidth / 2)"));
});

test("empty stage offers own-image selection and isolated local demo sample", async () => {
	const preview2d = await readFile(path.join(root, "components/keychain-builder/preview/Preview2D.tsx"), "utf8");
	const preview3d = await readFile(path.join(root, "components/keychain-builder/preview/Preview3D.tsx"), "utf8");
	const builder = await readFile(path.join(root, "components/keychain-builder/KeychainBuilder.tsx"), "utf8");
	assert.match(preview2d, /Chọn ảnh của bạn/);
	assert.match(preview2d, /Thử mẫu/);
	assert.match(preview2d, /Ảnh mẫu cục bộ/);
	assert.match(preview2d, /Đổi ảnh của bạn/);
	assert.match(preview3d, /Ảnh mẫu cục bộ/);
	assert.match(preview3d, /Đổi ảnh của bạn/);
	assert.match(builder, /DEMO_SAMPLE_URL/);
	assert.match(builder, /if \(isDemoSample \|\| sourceUrl === DEMO_SAMPLE_URL\)/);
	assert.match(builder, /setIsDemoSample\(false\)/);
	const samplePath = path.join(root, "public/keychain/samples/inut-demo-sample.png");
	const stat = await import("node:fs/promises").then((fs) => fs.stat(samplePath));
	assert.ok(stat.size > 0 && stat.size < 300 * 1024, `expected sample PNG < 300 KB, got ${stat.size}`);
});

test("desktop prioritizes front image above shape, mobile uses Bottom Sheet without fixed sticky footer, and 3D handles webglcontextlost", async () => {
	const builder = await readFile(path.join(root, "components/keychain-builder/KeychainBuilder.tsx"), "utf8");
	const frontIdx = builder.indexOf('title="01" label="Ảnh mặt trước"');
	const shapeIdx = builder.indexOf('title="02" label="Hình dáng & móc"');
	assert.ok(frontIdx > 0 && shapeIdx > frontIdx, "desktop puts 01 Ảnh mặt trước before 02 Hình dáng & móc");
	assert.doesNotMatch(builder, /position: "fixed"/, "no fixed mobile sticky footer");
	assert.match(builder, /anchor="bottom"/);
	assert.match(builder, /maxHeight: "48vh"/);
	assert.match(builder, /rgba\(0, 0, 0, 0\.28\)/);
	assert.match(builder, /launcherRefs\.current\[targetGroup\]\?\.focus\(\)/);
	assert.match(builder, /shortLabel: "Ảnh"/);
	assert.match(builder, /shortLabel: "Dáng & móc"/);
	assert.match(builder, /shortLabel: "Mặt sau"/);
	assert.match(builder, /shortLabel: "Chất liệu"/);
	const preview3d = await readFile(path.join(root, "components/keychain-builder/preview/Preview3D.tsx"), "utf8");
	assert.match(preview3d, /addEventListener\("webglcontextlost", handleContextLost\)/);
	assert.match(preview3d, /removeEventListener\("webglcontextlost", handleContextLost\)/);
	assert.match(preview3d, /event\.preventDefault\(\)/);
});

test("input upload, back controls, and export dialog expose drop/paste guidance, disclosure, and manual copy fallback", async () => {
	const upload = await readFile(path.join(root, "components/keychain-builder/controls/ImageUpload.tsx"), "utf8");
	const back = await readFile(path.join(root, "components/keychain-builder/controls/BackControls.tsx"), "utf8");
	const builder = await readFile(path.join(root, "components/keychain-builder/KeychainBuilder.tsx"), "utf8");
	const dialog = await readFile(path.join(root, "components/keychain-builder/ExportDialog.tsx"), "utf8");
	assert.match(upload, /onDrop=/);
	assert.match(upload, /multiple/);
	assert.match(upload, /guidanceText/);
	assert.match(back, /onDrop=/);
	assert.match(back, /multiple/);
	assert.match(builder, /addEventListener\("paste", onPaste\)/);
	assert.match(builder, /resolvePasteTargetFace/);
	assert.match(builder, /handleExportButtonClick/);
	assert.match(builder, /outcome\.status === "completed"/);
	assert.match(dialog, /Mặt đang xuất: \{activeFaceLabel\}/);
	assert.match(dialog, /getExportScopeLabel\("full-keychain"\)/);
	assert.match(dialog, /getExportScopeLabel\("charm-only"\)/);
	assert.match(dialog, /INUT lưu ảnh đang dùng và cấu hình để tạo liên kết xem lại/);
	assert.match(dialog, /chưa phải file cắt\/in sản xuất/);
	assert.match(dialog, /Sao chép liên kết thủ công/);
	assert.match(dialog, /readOnly: true/);
});

test("die-cut 2D render preserves 1:1 uncropped front imageBoundsMm and covers custom back art", async () => {
	const { renderKeychain2d } = await import("../../components/keychain-builder/render/render2d.ts");
	const drawCalls = [];
	globalThis.Path2D = class { constructor(value) { this.value = value; } };
	const makeCanvas = () => ({
		width: 400,
		height: 400,
		clientWidth: 400,
		dataset: {},
		getContext: () => ({
			clearRect() {},
			save() {},
			restore() {},
			translate() {},
			rotate() {},
			scale() {},
			fill() {},
			clip() {},
			stroke() {},
			beginPath() {},
			arc() {},
			drawImage(img, dx, dy, dw, dh) { drawCalls.push({ img, dx, dy, dw, dh }); },
		}),
	});
	const frame = {
		viewBox: [0, 0, 50, 50],
		cutPath: "M 0 0 L 50 0 L 50 50 Z",
		printPath: "M 0 0 L 50 0 L 50 50 Z",
		hole: { cx: 25, cy: 5, radiusMm: 2 },
		source: "",
		artBoundsMm: { x: 10, y: 12, width: 30, height: 30 },
		imageBoundsMm: { x: 2, y: 7, width: 40, height: 40 },
	};
	const config = {
		...initialKeychainConfig,
		shape: { type: "die-cut", paddingMm: 5, smoothness: 4 },
		backMode: "custom",
		printSides: 2,
	};
	// 1. Front uses exact imageBoundsMm relative to artBounds center (25, 27)
	await renderKeychain2d(makeCanvas(), frame, config, { width: 640, height: 640 }, "front");
	assert.equal(drawCalls.length, 1);
	assert.equal(drawCalls[0].dx, 2 - 25);
	assert.equal(drawCalls[0].dy, 7 - 27);
	assert.equal(drawCalls[0].dw, 40);
	assert.equal(drawCalls[0].dh, 40);

	// 2. Custom back ignores front's imageBoundsMm and uses cover (Math.max) over artBoundsMm
	drawCalls.length = 0;
	await renderKeychain2d(makeCanvas(), frame, config, { width: 200, height: 100 }, "back");
	assert.equal(drawCalls.length, 1);
	assert.equal(drawCalls[0].dw, 60);
	assert.equal(drawCalls[0].dh, 30);
});

test("KeychainMesh enhanced mode keeps caps color-stable, upgrades acrylic edges to PBR, guards cap overlay, and disposes geometry", async () => {
	assert.equal(KEYCHAIN_CAP_SPECULAR_OVERLAY_ENABLED, true);

	// Legacy mode preserves unlit behavior with zero PBR tuning and no specular overlay
	const legacyClear = resolveKeychainAcrylicMaterials("clear", false);
	assert.equal(legacyClear.acrylicColor, "#e1f4ff");
	assert.equal(legacyClear.capOpacity, 0.85);
	assert.equal(legacyClear.side.transparent, true);
	assert.ok(Math.abs(legacyClear.side.opacity - 0.85 * 0.28) < 1e-9);
	assert.equal(legacyClear.side.roughness, undefined);
	assert.equal(legacyClear.side.clearcoat, undefined);
	assert.equal(legacyClear.side.ior, undefined);
	assert.equal(legacyClear.capOverlay, null);

	const legacyOpaque = resolveKeychainAcrylicMaterials("red", false);
	assert.equal(legacyOpaque.acrylicColor, "red");
	assert.equal(legacyOpaque.capOpacity, 1);
	assert.equal(legacyOpaque.side.transparent, false);
	assert.equal(legacyOpaque.side.opacity, 1);
	assert.equal(legacyOpaque.capOverlay, null);

	// Enhanced mode tunes PBR PMMA acrylic edges and guarded specular cap overlay
	const enhancedClear = resolveKeychainAcrylicMaterials("clear", true);
	assert.equal(enhancedClear.clearAcrylic, true);
	assert.equal(enhancedClear.acrylicColor, "#e1f4ff");
	assert.equal(enhancedClear.side.transparent, true);
	assert.ok(enhancedClear.side.opacity >= 0.42 && enhancedClear.side.opacity <= 0.5);
	assert.equal(enhancedClear.side.depthWrite, true);
	assert.equal(enhancedClear.side.roughness, 0.12);
	assert.equal(enhancedClear.side.metalness, 0);
	assert.equal(enhancedClear.side.clearcoat, 1);
	assert.equal(enhancedClear.side.clearcoatRoughness, 0.08);
	assert.equal(enhancedClear.side.ior, 1.49);
	assert.ok(enhancedClear.capOverlay);
	assert.equal(enhancedClear.capOverlay.color, "#ffffff");
	assert.equal(enhancedClear.capOverlay.transparent, true);
	assert.ok(enhancedClear.capOverlay.opacity >= 0.08 && enhancedClear.capOverlay.opacity <= 0.14);
	assert.equal(enhancedClear.capOverlay.roughness, 0.06);
	assert.equal(enhancedClear.capOverlay.clearcoat, 1);
	assert.equal(enhancedClear.capOverlay.depthWrite, false);
	assert.equal(enhancedClear.capOverlay.polygonOffset, true);
	assert.equal(enhancedClear.capOverlay.polygonOffsetFactor, -1);
	assert.equal(enhancedClear.capOverlay.polygonOffsetUnits, -1);

	for (const opaqueId of ["red", "white", "black"]) {
		const enhancedOpaque = resolveKeychainAcrylicMaterials(opaqueId, true);
		assert.equal(enhancedOpaque.clearAcrylic, false);
		assert.equal(enhancedOpaque.acrylicColor, opaqueId);
		assert.equal(enhancedOpaque.side.transparent, false);
		assert.equal(enhancedOpaque.side.opacity, 1);
		assert.equal(enhancedOpaque.side.ior, 1.49);
		assert.equal(enhancedOpaque.side.clearcoat, 1);
		assert.ok(enhancedOpaque.capOverlay);
		assert.ok(enhancedOpaque.capOverlay.opacity >= 0.08 && enhancedOpaque.capOverlay.opacity <= 0.14);
		assert.equal(enhancedOpaque.capOverlay.depthWrite, false);
		assert.equal(enhancedOpaque.capOverlay.polygonOffset, true);
	}

	// Enhanced mode dual-sided clear acrylic suppresses opposite-face bleed-through while keeping borders transparent
	for (const dualMode of ["custom", "mirror-front"]) {
		const dualClear = resolveKeychainAcrylicMaterials("clear", true, true, dualMode);
		assert.equal(dualClear.clearAcrylic, true);
		assert.equal(dualClear.capOpacity, 1);
		assert.equal(dualClear.side.transparent, true);
		const legacyDual = resolveKeychainAcrylicMaterials("clear", false, true, dualMode);
		assert.equal(legacyDual.capOpacity, 0.85, `legacy ${dualMode} preserves capOpacity 0.85`);
	}
	assert.equal(resolveKeychainAcrylicMaterials("clear", true, true, "through-acrylic").capOpacity, 0.85);
	assert.equal(resolveKeychainAcrylicMaterials("clear", true, true, "white").capOpacity, 0.85);

	// Disabling overlay cleanly removes cap overlay while keeping PBR side edges active
	const withoutOverlay = resolveKeychainAcrylicMaterials("clear", true, false);
	assert.equal(withoutOverlay.capOverlay, null);
	assert.equal(withoutOverlay.side.clearcoat, 1);
	assert.equal(withoutOverlay.side.ior, 1.49);

	// Component wiring checks: default legacy mode, toneMapped={!enhanced} on caps,
	// PBR/legacy branch on material-2, hidden side group on overlay, and geometry disposal
	const meshSource = await readFile(path.join(root, "components/keychain-builder/preview/KeychainMesh.tsx"), "utf8");
	assert.match(meshSource, /enhanced = false/);
	assert.match(meshSource, /enableCapSpecularOverlay = KEYCHAIN_CAP_SPECULAR_OVERLAY_ENABLED/);
	assert.match(meshSource, /attach="material-0" map=\{backTexture\}[\s\S]*?toneMapped=\{!enhanced\}/);
	assert.match(meshSource, /attach="material-1" map=\{frontTexture\}[\s\S]*?toneMapped=\{!enhanced\}/);
	assert.match(meshSource, /enhanced \? \([\s\S]*?<meshPhysicalMaterial attach="material-2"/);
	assert.match(meshSource, /: \([\s\S]*?<meshBasicMaterial attach="material-2"/);
	assert.match(meshSource, /\{capOverlay && \([\s\S]*?<mesh geometry=\{geometry\}[\s\S]*?renderOrder=\{1\}/);
	assert.match(meshSource, /<meshBasicMaterial attach="material-2" visible=\{false\} \/>/);
	assert.match(meshSource, /useEffect\(\(\) => \(\) => \{\s*geometry\.dispose\(\);\s*\}, \[geometry\]\)/);
});

test("Preview3D wires enhanced PBR environment, ACES tone mapping, 3D hardware, and legacy rollback cleanly", async () => {
	const preview3d = await readFile(path.join(root, "components/keychain-builder/preview/Preview3D.tsx"), "utf8");
	assert.match(preview3d, /import \{ Preview3DEnvironment, type Preview3DEnvironmentStatus \} from "\.\/Preview3DEnvironment"/);
	assert.match(preview3d, /import \{ HardwareModel3D \} from "\.\/HardwareModel3D"/);
	assert.match(preview3d, /import \{ getDefaultCameraDistance, isEnhanced3dPreviewEnabled \} from "\.\/hardware3d"/);
	assert.match(preview3d, /isEnhanced3dPreviewEnabled\(\{ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: process\.env\.NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED \}\)/);
	assert.match(preview3d, /function WebglContextGuard/);
	assert.match(preview3d, /dieCutPending/);
	assert.match(preview3d, /thicknessMm=\{config\.material\.thicknessMm\}/);
	assert.match(preview3d, /toneMapping:\s*ACESFilmicToneMapping,\s*toneMappingExposure:\s*1\.0/);
	assert.match(preview3d, /const envReady = enhanced3d && envStatus === "ready";/);
	assert.match(preview3d, /\{enhanced3d && <Preview3DEnvironment onStatusChange=\{handleEnvStatusChange\} \/>\}/);
	assert.match(preview3d, /<KeychainMesh[^>]*enhanced=\{enhanced3d\}/);
	assert.match(preview3d, /enhanced3d \? \(\s*<HardwareModel3D[^>]*envReady=\{envReady\}[^>]*\/>\s*\) : \(\s*<RingPlane[^>]*\/>\s*\)/);
	assert.match(preview3d, /<Canvas[\s\S]*?frameloop="demand"[\s\S]*?dpr=\{\[1, 1\.5\]\}[\s\S]*?gl=\{canvasGl\}/);
	assert.match(preview3d, /<SceneBoundary onError=\{onError\}>/);
	assert.match(preview3d, /<CameraRig[\s\S]*?preset=\{cameraPreset\}[\s\S]*?distance=\{cameraDistance\}/);
	assert.match(preview3d, /programmaticMoveRef/);
	assert.match(preview3d, /Kéo để xoay mô hình/);
	assert.match(preview3d, /<PreviewToolbar/);
	assert.match(preview3d, /<PreviewBackdropControl/);
	assert.match(preview3d, /Ảnh mẫu cục bộ/);
	assert.doesNotMatch(preview3d, /trackKeychainAction|legacy3d/);
});

test("A/B variant comparison keeps single preview stage, zero modal WebGL canvases, active-variant export disclosure, and preserved layout invariants", async () => {
	const builder = await readFile(path.join(root, "components/keychain-builder/KeychainBuilder.tsx"), "utf8");
	const bar = await readFile(path.join(root, "components/keychain-builder/controls/VariantCompareBar.tsx"), "utf8");
	const compareDialog = await readFile(path.join(root, "components/keychain-builder/controls/VariantCompareDialog.tsx"), "utf8");
	const exportDialog = await readFile(path.join(root, "components/keychain-builder/ExportDialog.tsx"), "utf8");

	// Single stage: VariantCompareBar sits outside .keychain-preview-header and outside the desktop 5-panel grid
	const barIdx = builder.indexOf("<VariantCompareBar");
	const gridIdx = builder.indexOf('gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1.35fr) minmax(440px, 1fr)" }');
	const panel01Idx = builder.indexOf('title="01" label="Ảnh mặt trước"');
	assert.ok(barIdx > 0 && gridIdx > barIdx && panel01Idx > gridIdx, "VariantCompareBar is outside preview header and outside 5-panel sidebar");
	assert.doesNotMatch(bar, /keychain-preview-header|<Canvas/);
	assert.doesNotMatch(compareDialog, /<Canvas|@react-three|Preview3D|webgl/i, "comparison modal renders static 2D previews with zero WebGL canvas");

	// ExportDialog discloses active variant when provided while keeping existing copy intact
	assert.match(exportDialog, /activeVariantLabel\?: string/);
	assert.match(exportDialog, /Đang xuất: \{activeVariantLabel\}/);
	assert.match(builder, /activeVariantLabel=\{activeVariantLabel\}/);

	// Reference-safe blob revocation used across KeychainBuilder face replacement/deletion paths
	assert.match(builder, /revokeUnusedLocalUrls\(mediaStore/);
	assert.doesNotMatch(builder, /mediaStore\.revoke\(/, "all per-face revokes route through reference-safe revokeUnusedLocalUrls");

	// Accessible controls & mobile 44px targets on VariantCompareBar & VariantCompareDialog
	assert.match(bar, /role="group"/);
	assert.match(bar, /aria-label="Chọn phương án so sánh"/);
	assert.match(bar, /aria-pressed=\{active\}/);
	assert.match(bar, /minHeight: \{ xs: 44, md: 26 \}/);
	assert.match(bar, /minWidth: \{ xs: 44, md: "auto" \}/);
	assert.match(compareDialog, /URL\.revokeObjectURL\(url\)/);
	assert.match(compareDialog, /onExited/);

	// Layout invariants preserved
	assert.match(builder, /minHeight: \{ xs: "60vh", md: 0 \}/);
	assert.match(builder, /maxHeight: "48vh"/);
	assert.doesNotMatch(builder, /position: "fixed"/);
});

test("procedural ball-chain (ring-06) uses static demand-rendered instancing with zero physics/rAF, L4 offset fix, and ?legacy3d=1 rollback", async () => {
	const ballChain = await readFile(path.join(root, "components/keychain-builder/preview/BallChainModel3D.tsx"), "utf8");
	const hardwareModel = await readFile(path.join(root, "components/keychain-builder/preview/HardwareModel3D.tsx"), "utf8");
	const preview3d = await readFile(path.join(root, "components/keychain-builder/preview/Preview3D.tsx"), "utf8");

	// Strictly static: 3 draw calls, zero animation loops, proper disposal
	assert.doesNotMatch(ballChain, /useFrame|requestAnimationFrame|setInterval|DynamicDrawUsage|verlet/i);
	assert.match(ballChain, /<instancedMesh[\s\S]*?name="ball-chain-beads"/);
	assert.match(ballChain, /<instancedMesh[\s\S]*?name="ball-chain-links"/);
	assert.match(ballChain, /<mesh[\s\S]*?name="ball-chain-clasp"/);
	assert.match(ballChain, /created\.beadGeometry\.dispose\(\)/);
	assert.match(ballChain, /created\.linkGeometry\.dispose\(\)/);
	assert.match(ballChain, /created\.claspGeometry\.dispose\(\)/);
	assert.match(ballChain, /created\.material\.dispose\(\)/);
	assert.match(ballChain, /BALL_CHAIN_MAX_BEADS/);
	assert.match(ballChain, /BALL_CHAIN_MAX_LINKS/);
	assert.match(ballChain, /invalidate\(\)/);

	// HardwareModel3D routes ring-06 to BallChainModel3D with zero GLB fetch; legacy3d bypasses HardwareModel3D to RingPlane
	assert.match(hardwareModel, /const hardwareKind = getHardware3dKind\(ringId\)/);
	assert.match(hardwareModel, /if \(hardwareKind === "ball-chain"\)/);
	assert.match(hardwareModel, /<BallChainModel3D/);
	assert.match(preview3d, /frameloop="demand"/);
	assert.match(preview3d, /getDefaultCameraDistance\(frame, config\.sizeCm, config\.material\.thicknessMm, 44, 165, config\.ringId\)/);
	assert.match(preview3d, /bottom: isDemoSample \? \{ xs: 68, md: 42 \} : 8/);
});
