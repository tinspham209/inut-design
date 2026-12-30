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
const CAPTURES_DIR = path.join(STUDIO_ROOT, "captures/mobile");
fs.mkdirSync(CAPTURES_DIR, { recursive: true });

const DESIGN1_FRONT = path.join(DESIGNS_DIR, "anngonnguky1.png");
const DESIGN1_BACK = path.join(DESIGNS_DIR, "anngonnguky2.png");
const DESIGN2_FRONT = path.join(DESIGNS_DIR, "chaybonennguoi1.png");
const DESIGN2_BACK = path.join(DESIGNS_DIR, "chaybonennguoi2.png");

// Native mobile 9:16 portrait capture (540x960 < 900px md breakpoint -> exact mobile UI, full-bleed 9:16!)
const VIEWPORT = { width: 540, height: 960 };
const VIDEO_SIZE = { width: 540, height: 960 };

async function runMobileTake1() {
	console.log("[MOBILE-T1] Launching Chrome (390x694 mobile) for Design 1...");
	const { browser, context, page } = await launchStudioContext({
		viewport: VIEWPORT,
		videoDir: CAPTURES_DIR,
		videoSize: VIDEO_SIZE,
		deviceScaleFactor: 2,
		isMobile: true,
		hasTouch: false,
	});
	const recorder = new TakeRecorder({
		takeId: "mobile-take1-anngonnguky",
		viewport: VIEWPORT,
		mediaSize: VIDEO_SIZE,
	});

	try {
		await page.goto(`${DEFAULT_BASE_URL}${BUILDER_PATH}`, { waitUntil: "domcontentloaded", timeout: 45000 });
		await waitForBuilderReady(page);
		const mobileTablist = page.locator('[role="tablist"][aria-label="Nhóm tùy chỉnh móc khóa"]').first();
		const mobileBody = page.locator('[data-mobile-sheet-body="true"]');
		const canvasBox = await page.locator("canvas").first().boundingBox();
		recorder.record("layout-metrics", "dom-rects", canvasBox, { canvasBox });

		await recorder.emitSyncMarker(page);

		// Open Ảnh tab & upload Front PNG
		recorder.record("phase", "m-upload-front-start", canvasBox);
		await recorder.clickLocator(page, mobileTablist.getByRole("tab", { name: "Ảnh" }), "m-tab-image", { moveMs: 280 });
		await waitFrames(page, 6);
		const frontInput = mobileBody.locator('label[aria-label*="mặt trước"] input[type="file"]').first();
		await frontInput.setInputFiles(DESIGN1_FRONT);
		await waitForBuilderReady(page);
		await page.waitForTimeout(850);
		recorder.record("phase", "m-upload-front-done", canvasBox);

		// Kiểu cắt -> set 0.5mm then animate to 2.0mm
		await recorder.clickLocator(page, mobileTablist.getByRole("tab", { name: "Kiểu cắt" }), "m-tab-cut", { moveMs: 280 });
		await waitFrames(page, 6);
		const borderSpin = mobileBody.getByRole("spinbutton", { name: "Viền cắt (mm)" });
		await borderSpin.fill("0.5");
		await borderSpin.press("Enter");
		await waitForBuilderReady(page);
		await page.waitForTimeout(400);

		recorder.record("phase", "m-border-start", canvasBox);
		for (const val of ["1", "1.5", "2"]) {
			await borderSpin.fill(val);
			await borderSpin.press("Enter");
			await waitForBuilderReady(page);
			await page.waitForTimeout(320);
		}
		await page.waitForTimeout(550);
		recorder.record("phase", "m-border-done", canvasBox);

		// Khoen -> Móc 7 (gold 3D split ring)
		await recorder.clickLocator(page, mobileTablist.getByRole("tab", { name: "Khoen" }), "m-tab-ring", { moveMs: 280 });
		await waitFrames(page, 6);
		const ring7Btn = mobileBody.getByRole("button", { name: "Móc 7" });
		const ring7Box = await ring7Btn.boundingBox();
		recorder.record("phase", "m-ring-start", ring7Box, { ring7Box });
		await recorder.clickLocator(page, ring7Btn, "m-click-ring-07", { moveMs: 320 });
		await waitFrames(page, 8);
		await page.waitForTimeout(900);
		recorder.record("phase", "m-ring-done", ring7Box);

		// Mặt sau -> Ảnh riêng -> upload anngonnguky2.png
		await recorder.clickLocator(page, mobileTablist.getByRole("tab", { name: "Mặt sau" }), "m-tab-back", { moveMs: 280 });
		await waitFrames(page, 6);
		await recorder.clickLocator(page, mobileBody.getByRole("button", { name: /Ảnh riêng/i }), "m-back-custom", { moveMs: 280 });
		await waitFrames(page, 5);
		recorder.record("phase", "m-upload-back-start", canvasBox);
		await mobileBody.locator('input[aria-label="Tải ảnh mặt sau"]').setInputFiles(DESIGN1_BACK);
		await waitForBuilderReady(page);
		await page.waitForTimeout(750);
		recorder.record("phase", "m-upload-back-done", canvasBox);

		// Collapse mobile sheet so 3D canvas expands tall & dramatic for the 180-deg flip!
		const collapseBtn = page.getByRole("button", { name: /Thu gọn/i }).first();
		if (await collapseBtn.isVisible()) {
			await recorder.clickLocator(page, collapseBtn, "m-collapse-sheet", { moveMs: 240 });
			await page.waitForTimeout(350);
		}

		const expandedCanvasBox = await page.locator("canvas").first().boundingBox();
		const orbitDx = -Math.round(expandedCanvasBox.height * 1.15);
		recorder.record("phase", "m-orbit-start", expandedCanvasBox);
		await recorder.dragCanvasOrbit(page, {
			dx: orbitDx,
			dy: -10,
			durationMs: 2700,
			steps: 90,
			startXRatio: 0.84,
			startYRatio: 0.50,
			label: "m-orbit-front-to-back",
		});
		recorder.record("phase", "m-orbit-done", expandedCanvasBox);
		await page.waitForTimeout(1400);
		recorder.record("phase", "m-hold-back-done", expandedCanvasBox);

		const video = page.video();
		await context.close();
		const webmPath = await video.path();
		const mp4Path = path.join(CAPTURES_DIR, "mobile-take1-design1.mp4");
		const meta = transcodeWebmToCfrMp4(webmPath, mp4Path, { fps: 30 });
		recorder.save(path.join(CAPTURES_DIR, "mobile-take1-events.json"));
		console.log("[MOBILE-T1] Complete!", meta.streams?.[0]);
	} finally {
		await browser.close();
	}
}

async function runMobileTake2() {
	console.log("[MOBILE-T2] Launching Chrome (390x694 mobile) for Design 2...");
	const { browser, context, page } = await launchStudioContext({
		viewport: VIEWPORT,
		videoDir: CAPTURES_DIR,
		videoSize: VIDEO_SIZE,
		deviceScaleFactor: 2,
		isMobile: true,
		hasTouch: false,
	});
	const recorder = new TakeRecorder({
		takeId: "mobile-take2-chaybonennguoi",
		viewport: VIEWPORT,
		mediaSize: VIDEO_SIZE,
	});

	try {
		await page.goto(`${DEFAULT_BASE_URL}${BUILDER_PATH}`, { waitUntil: "domcontentloaded", timeout: 45000 });
		await waitForBuilderReady(page);
		const mobileTablist = page.locator('[role="tablist"][aria-label="Nhóm tùy chỉnh móc khóa"]').first();
		const mobileBody = page.locator('[data-mobile-sheet-body="true"]');

		// Prep Design 2 with Móc 3 (silver split ring) + custom back
		await mobileTablist.getByRole("tab", { name: "Ảnh" }).click();
		await waitFrames(page, 6);
		await mobileBody.locator('label[aria-label*="mặt trước"] input[type="file"]').first().setInputFiles(DESIGN2_FRONT);
		await waitForBuilderReady(page);

		await mobileTablist.getByRole("tab", { name: "Khoen" }).click();
		await waitFrames(page, 6);
		await mobileBody.getByRole("button", { name: "Móc 3" }).click();
		await waitFrames(page, 6);

		await mobileTablist.getByRole("tab", { name: "Mặt sau" }).click();
		await waitFrames(page, 6);
		await mobileBody.getByRole("button", { name: /Ảnh riêng/i }).click();
		await waitFrames(page, 5);
		await mobileBody.locator('input[aria-label="Tải ảnh mặt sau"]').setInputFiles(DESIGN2_BACK);
		await waitForBuilderReady(page);

		const collapseBtn = page.getByRole("button", { name: /Thu gọn/i }).first();
		if (await collapseBtn.isVisible()) {
			await collapseBtn.click();
			await page.waitForTimeout(350);
		}
		await page.getByRole("button", { name: "Góc nhìn mặt trước" }).click();
		await waitFrames(page, 8);

		const canvasBox = await page.locator("canvas").first().boundingBox();
		recorder.record("layout-metrics", "dom-rects", canvasBox, { canvasBox });

		await recorder.emitSyncMarker(page);
		recorder.record("phase", "m2-front-hold", canvasBox);
		await page.waitForTimeout(600);

		const orbitDx = -Math.round(canvasBox.height * 1.15);
		recorder.record("phase", "m2-orbit-start", canvasBox);
		await recorder.dragCanvasOrbit(page, {
			dx: orbitDx,
			dy: -10,
			durationMs: 2400,
			steps: 80,
			startXRatio: 0.84,
			startYRatio: 0.50,
			label: "m2-orbit-flip",
		});
		recorder.record("phase", "m2-orbit-done", canvasBox);
		await page.waitForTimeout(900);

		const video = page.video();
		await context.close();
		const webmPath = await video.path();
		const mp4Path = path.join(CAPTURES_DIR, "mobile-take2-design2.mp4");
		const meta = transcodeWebmToCfrMp4(webmPath, mp4Path, { fps: 30 });
		recorder.save(path.join(CAPTURES_DIR, "mobile-take2-events.json"));
		console.log("[MOBILE-T2] Complete!", meta.streams?.[0]);
	} finally {
		await browser.close();
	}
}

await runMobileTake1();
await runMobileTake2();
