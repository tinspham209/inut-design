import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	BUILDER_PATH,
	DEFAULT_BASE_URL,
	TakeRecorder,
	launchStudioContext,
	transcodeWebmToCfrMp4,
	waitForBuilderReady,
	waitFrames,
} from "./playwright-helpers.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "..");
const DESIGNS_DIR = path.join(STUDIO_ROOT, "assets/designs");
const CAPTURES_DIR = path.join(STUDIO_ROOT, "captures/desktop");
fs.mkdirSync(CAPTURES_DIR, { recursive: true });

const DESIGN1_FRONT = path.join(DESIGNS_DIR, "anngonnguky1.png");
const DESIGN1_BACK = path.join(DESIGNS_DIR, "anngonnguky2.png");
const DESIGN2_FRONT = path.join(DESIGNS_DIR, "chaybonennguoi1.png");
const DESIGN2_BACK = path.join(DESIGNS_DIR, "chaybonennguoi2.png");

const VIEWPORT = { width: 1500, height: 900 };
const VIDEO_SIZE = { width: 1500, height: 900 };

async function dragSliderValue(page, recorder, slider, fromRatio, toRatio, label) {
	const box = await slider.boundingBox();
	if (!box) throw new Error(`Missing slider box for ${label}`);
	const startX = box.x + box.width * fromRatio;
	const endX = box.x + box.width * toRatio;
	const cy = box.y + box.height / 2;
	await recorder.moveCursor(page, startX, cy, 260, 14);
	recorder.record("pointer-down", label, box);
	await page.mouse.down();
	const steps = 36;
	for (let i = 1; i <= steps; i++) {
		const p = i / steps;
		const x = startX + (endX - startX) * p;
		await page.mouse.move(x, cy);
		recorder.cursor = { x: Math.round(x), y: Math.round(cy) };
		if (i % 3 === 0 || i === steps) {
			recorder.record("pointer-move", label, box);
		}
		await page.waitForTimeout(32);
	}
	await page.mouse.up();
	recorder.record("pointer-up", label, box);
	await waitForBuilderReady(page);
}

async function runTake1Design1() {
	console.log("[DESKTOP-T1] Launching Chrome for Design 1 (Ăn ngon ngủ kỹ chạy đều)...");
	const { browser, context, page } = await launchStudioContext({
		viewport: VIEWPORT,
		videoDir: CAPTURES_DIR,
		videoSize: VIDEO_SIZE,
		deviceScaleFactor: 2,
	});
	const recorder = new TakeRecorder({
		takeId: "desktop-take1-anngonnguky",
		viewport: VIEWPORT,
		mediaSize: VIDEO_SIZE,
	});

	try {
		await page.goto(`${DEFAULT_BASE_URL}${BUILDER_PATH}`, { waitUntil: "domcontentloaded", timeout: 45000 });
		await waitForBuilderReady(page);
		const panel = page.locator('[data-desktop-right-panel="true"]');

		// Measure layout metrics
		const canvasBox = await page.locator("canvas").first().boundingBox();
		const uploadBtn = panel.locator('label[aria-label*="mặt trước"]').first();
		const uploadBox = await uploadBtn.boundingBox();
		recorder.record("layout-metrics", "dom-rects", canvasBox, { canvasBox, uploadBox });

		// Emit visual sync marker
		await recorder.emitSyncMarker(page);

		// BEAT A: Upload Front PNG (anngonnguky1.png)
		recorder.record("phase", "upload-front-start", uploadBox);
		await recorder.moveCursor(page, uploadBox.x + uploadBox.width / 2, uploadBox.y + uploadBox.height / 2, 420);
		recorder.record("pointer-down", "click-upload-front", uploadBox);
		await page.waitForTimeout(90);
		recorder.record("pointer-up", "click-upload-front", uploadBox);
		const frontInput = panel.locator('label[aria-label*="mặt trước"] input[type="file"]').first();
		await frontInput.setInputFiles(DESIGN1_FRONT);
		await waitForBuilderReady(page);
		await page.waitForTimeout(900);
		recorder.record("phase", "upload-front-done", canvasBox);

		// BEAT B: Open Kiểu cắt -> set border to 0.5mm first (cut out), then smooth drag 0.5mm -> 2.5mm -> 2.0mm
		const cutTab = panel.getByRole("tab", { name: "Kiểu cắt" });
		await recorder.clickLocator(page, cutTab, "click-tab-cut", { moveMs: 320 });
		await waitFrames(page, 4);

		// Quietly set starting border to 0.5mm so the continuous expansion drag is super dramatic
		const borderSpin = panel.getByRole("spinbutton", { name: "Viền cắt (mm)" });
		await borderSpin.fill("0.5");
		await borderSpin.press("Enter");
		await waitForBuilderReady(page);
		await page.waitForTimeout(450);

		const sliderTrack = panel.locator('.MuiSlider-root').first();
		const sliderBox = await sliderTrack.boundingBox();
		recorder.record("phase", "border-drag-start", sliderBox);
		// Slider range is 0.5mm..6.0mm; 2.0mm is at (2.0-0.5)/(6.0-0.5) = 0.273
		await dragSliderValue(page, recorder, sliderTrack, 0.02, 0.30, "drag-border-mm");
		// Ensure exact 2.0mm value
		await borderSpin.fill("2");
		await borderSpin.press("Enter");
		await waitForBuilderReady(page);
		await page.waitForTimeout(700);
		recorder.record("phase", "border-drag-done", sliderBox);

		// BEAT C: Open Khoen -> Switch Móc 6 (silver ball-chain) -> Móc 7 (gold 3D split ring)
		const ringTab = panel.getByRole("tab", { name: "Khoen" });
		await recorder.clickLocator(page, ringTab, "click-tab-ring", { moveMs: 320 });
		await waitFrames(page, 4);

		const ring7Btn = panel.getByRole("button", { name: "Móc 7" });
		const ring7Box = await ring7Btn.boundingBox();
		recorder.record("phase", "ring-switch-start", ring7Box, { ring7Box });
		await recorder.clickLocator(page, ring7Btn, "click-ring-07", { moveMs: 380, holdMs: 90 });
		await waitFrames(page, 8);
		await page.waitForTimeout(900);
		recorder.record("phase", "ring-switch-done", ring7Box);

		// BEAT D: Open Mặt sau -> Ảnh riêng -> Upload anngonnguky2.png
		const backTab = panel.getByRole("tab", { name: "Mặt sau" });
		await recorder.clickLocator(page, backTab, "click-tab-back", { moveMs: 320 });
		await waitFrames(page, 4);

		const customBackBtn = panel.getByRole("button", { name: /Ảnh riêng/i });
		await recorder.clickLocator(page, customBackBtn, "click-back-custom", { moveMs: 320 });
		await waitFrames(page, 4);

		const backUploadLabel = panel.locator('label', { hasText: /Tải ảnh mặt sau/i }).first();
		const backUploadBox = await backUploadLabel.boundingBox();
		recorder.record("phase", "upload-back-start", backUploadBox);
		await recorder.moveCursor(page, backUploadBox.x + backUploadBox.width / 2, backUploadBox.y + backUploadBox.height / 2, 340);
		const backInput = panel.locator('input[aria-label="Tải ảnh mặt sau"]');
		await backInput.setInputFiles(DESIGN1_BACK);
		await waitForBuilderReady(page);
		await page.waitForTimeout(850);
		recorder.record("phase", "upload-back-done", backUploadBox);

		// BEAT E: Hero 180-deg 3D Orbit Drag (Front -> Glossy Acrylic Edge -> Back!)
		const orbitDx = -Math.round(canvasBox.width * 1.14);
		recorder.record("phase", "orbit-flip-start", canvasBox);
		await recorder.dragCanvasOrbit(page, {
			dx: orbitDx,
			dy: -14,
			durationMs: 2800,
			steps: 96,
			startXRatio: 0.82,
			startYRatio: 0.52,
			label: "orbit-front-to-back",
		});
		recorder.record("phase", "orbit-flip-done", canvasBox);

		await recorder.moveCursor(page, canvasBox.x + canvasBox.width * 0.85, canvasBox.y + canvasBox.height * 0.82, 260, 12);
		await page.waitForTimeout(1400);
		recorder.record("phase", "hold-back-done", canvasBox);

		// BEAT F: Export Dual-Face Customer Proof ("Tải bản xem trước" -> "Tải bản duyệt 2 mặt" -> Download real PNG!)
		const exportCta = panel.getByRole("button", { name: /Tải bản xem trước/i });
		recorder.record("phase", "export-flow-start", await exportCta.boundingBox());
		await recorder.clickLocator(page, exportCta, "click-export-cta", { moveMs: 360 });
		await page.waitForSelector('[data-export-choice="proof"]', { state: "visible", timeout: 10000 });
		await page.waitForTimeout(450);

		const proofChoiceBtn = page.locator('[data-export-choice="proof"]');
		await recorder.clickLocator(page, proofChoiceBtn, "click-proof-choice", { moveMs: 320 });
		await page.waitForSelector('[data-proof-preview-img="true"]', { state: "visible", timeout: 25000 });
		await page.waitForTimeout(700);

		const downloadProofBtn = page.getByRole("button", { name: "Tải ảnh bản duyệt" });
		const [download] = await Promise.all([
			page.waitForEvent("download", { timeout: 15000 }),
			recorder.clickLocator(page, downloadProofBtn, "click-download-proof", { moveMs: 300 }),
		]);
		const proofSavedPath = path.join(CAPTURES_DIR, "proof-anngonnguky-2faces.png");
		await download.saveAs(proofSavedPath);
		console.log(`[DESKTOP-T1] Real dual-face proof downloaded -> ${proofSavedPath}`);
		await page.waitForTimeout(700);
		recorder.record("phase", "export-flow-done", null, { proofSavedPath });

		// Close proof dialog & capture crisp 3/4 oblique hero shot of Design 1 for finale
		await page.getByRole("button", { name: "Đóng" }).first().click();
		await waitFrames(page, 6);
		await page.getByRole("button", { name: "Góc nhìn nghiêng 3/4" }).click();
		await waitFrames(page, 10);
		await page.waitForTimeout(500);
		await page.screenshot({ path: path.join(CAPTURES_DIR, "hero-design1-oblique.png") });
		// Also crop clean 3D stage screenshot
		await page.locator("canvas").first().screenshot({ path: path.join(CAPTURES_DIR, "hero-design1-stage.png") });

		const video = page.video();
		await context.close();
		const webmPath = await video.path();
		const mp4Path = path.join(CAPTURES_DIR, "take1-design1.mp4");
		const meta = transcodeWebmToCfrMp4(webmPath, mp4Path, { fps: 30 });
		recorder.save(path.join(CAPTURES_DIR, "take1-events.json"));
		console.log("[DESKTOP-T1] Complete!", meta.streams?.[0]);
	} finally {
		await browser.close();
	}
}

async function runTake2Design2() {
	console.log("[DESKTOP-T2] Launching Chrome for Design 2 (Chạy bộ nên người)...");
	const { browser, context, page } = await launchStudioContext({
		viewport: VIEWPORT,
		videoDir: CAPTURES_DIR,
		videoSize: VIDEO_SIZE,
		deviceScaleFactor: 2,
	});
	const recorder = new TakeRecorder({
		takeId: "desktop-take2-chaybonennguoi",
		viewport: VIEWPORT,
		mediaSize: VIDEO_SIZE,
	});

	try {
		await page.goto(`${DEFAULT_BASE_URL}${BUILDER_PATH}`, { waitUntil: "domcontentloaded", timeout: 45000 });
		await waitForBuilderReady(page);
		const panel = page.locator('[data-desktop-right-panel="true"]');

		// Prep Design 2 with both faces + Móc 3 (silver 3D split-ring) for crisp contrast with Design 1's gold!
		const frontInput = panel.locator('label[aria-label*="mặt trước"] input[type="file"]').first();
		await frontInput.setInputFiles(DESIGN2_FRONT);
		await waitForBuilderReady(page);
		await page.waitForTimeout(500);

		await panel.getByRole("tab", { name: "Khoen" }).click();
		await waitFrames(page, 3);
		await panel.getByRole("button", { name: "Móc 3" }).click();
		await waitFrames(page, 5);

		await panel.getByRole("tab", { name: "Mặt sau" }).click();
		await waitFrames(page, 3);
		await panel.getByRole("button", { name: /Ảnh riêng/i }).click();
		await waitFrames(page, 3);
		await panel.locator('input[aria-label="Tải ảnh mặt sau"]').setInputFiles(DESIGN2_BACK);
		await waitForBuilderReady(page);
		await page.waitForTimeout(600);

		// Return to Khoen tab & Front preset so hanging ring axis matches Design 1
		await panel.getByRole("tab", { name: "Khoen" }).click();
		await waitFrames(page, 3);
		await page.getByRole("button", { name: "Góc nhìn mặt trước" }).click();
		await waitFrames(page, 8);

		const canvasBox = await page.locator("canvas").first().boundingBox();
		recorder.record("layout-metrics", "dom-rects", canvasBox, { canvasBox });

		await recorder.emitSyncMarker(page);

		// Hold front briefly, then smooth tactile 3/4 tilt + full flip to showcase Design 2
		recorder.record("phase", "d2-front-hold", canvasBox);
		await page.waitForTimeout(650);

		const orbitDx = -Math.round(canvasBox.width * 1.14);
		recorder.record("phase", "d2-orbit-start", canvasBox);
		await recorder.dragCanvasOrbit(page, {
			dx: orbitDx,
			dy: -16,
			durationMs: 2400,
			steps: 84,
			startXRatio: 0.80,
			startYRatio: 0.52,
			label: "d2-orbit-flip",
		});
		recorder.record("phase", "d2-orbit-done", canvasBox);
		await page.waitForTimeout(900);

		// Also save real dual-face proof & oblique hero stage for Design 2!
		await page.getByRole("button", { name: "Góc nhìn nghiêng 3/4" }).click();
		await waitFrames(page, 10);
		await page.waitForTimeout(400);
		await page.locator("canvas").first().screenshot({ path: path.join(CAPTURES_DIR, "hero-design2-stage.png") });
		await page.screenshot({ path: path.join(CAPTURES_DIR, "hero-design2-oblique.png") });

		const exportCta = panel.getByRole("button", { name: /Tải bản xem trước/i });
		await exportCta.click();
		await page.waitForSelector('[data-export-choice="proof"]', { state: "visible", timeout: 10000 });
		await page.locator('[data-export-choice="proof"]').click();
		await page.waitForSelector('[data-proof-preview-img="true"]', { state: "visible", timeout: 25000 });
		const [download] = await Promise.all([
			page.waitForEvent("download", { timeout: 15000 }),
			page.getByRole("button", { name: "Tải ảnh bản duyệt" }).click(),
		]);
		const proof2Path = path.join(CAPTURES_DIR, "proof-chaybonennguoi-2faces.png");
		await download.saveAs(proof2Path);
		console.log(`[DESKTOP-T2] Real dual-face proof 2 downloaded -> ${proof2Path}`);

		const video = page.video();
		await context.close();
		const webmPath = await video.path();
		const mp4Path = path.join(CAPTURES_DIR, "take2-design2.mp4");
		const meta = transcodeWebmToCfrMp4(webmPath, mp4Path, { fps: 30 });
		recorder.save(path.join(CAPTURES_DIR, "take2-events.json"));
		console.log("[DESKTOP-T2] Complete!", meta.streams?.[0]);
	} finally {
		await browser.close();
	}
}

await runTake1Design1();
await runTake2Design2();
