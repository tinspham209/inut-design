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
const ASSETS_DIR = path.join(STUDIO_ROOT, "assets");
const CAPTURES_DIR = path.join(STUDIO_ROOT, "captures/poc");
fs.mkdirSync(CAPTURES_DIR, { recursive: true });

const FRONT_PNG = path.join(ASSETS_DIR, "designs/anngonnguky1.png");
const BACK_PNG = path.join(ASSETS_DIR, "designs/anngonnguky2.png");

const VIEWPORT = { width: 1500, height: 900 };
const VIDEO_SIZE = { width: 1500, height: 900 };

async function run() {
	console.log("[POC] Launching Chrome with GPU WebGL...");
	const { browser, context, page } = await launchStudioContext({
		viewport: VIEWPORT,
		videoDir: CAPTURES_DIR,
		videoSize: VIDEO_SIZE,
		deviceScaleFactor: 2,
	});

	const recorder = new TakeRecorder({
		takeId: "poc-6s-desktop",
		viewport: VIEWPORT,
		mediaSize: VIDEO_SIZE,
	});

	try {
		const url = `${DEFAULT_BASE_URL}${BUILDER_PATH}`;
		console.log(`[POC] Navigating to ${url}`);
		await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
		await waitForBuilderReady(page);

		// Verify WebGL is actually active (not 2D fallback)
		const has3DCanvas = await page.evaluate(() => {
			const c = document.querySelector("canvas");
			return Boolean(c && c.width > 100 && c.height > 100);
		});
		if (!has3DCanvas) {
			throw new Error("3D WebGL canvas did not initialize!");
		}

		const panel = page.locator('[data-desktop-right-panel="true"]');

		// 1. Upload real Front PNG (INUT-RGB) so isDemoSample=false
		console.log("[POC] Uploading Front PNG (INUT-RGB)...");
		const frontInput = panel.locator('label[aria-label*="mặt trước"] input[type="file"]').first();
		await frontInput.setInputFiles(FRONT_PNG);
		await waitForBuilderReady(page);
		await page.waitForTimeout(800);

		// Set cut border to 2.0mm in Kiểu cắt tab for crisp acrylic edge
		const cutTab = panel.getByRole("tab", { name: "Kiểu cắt" });
		await cutTab.click();
		await waitFrames(page, 3);
		const borderInput = panel.getByRole("spinbutton", { name: "Viền cắt (mm)" });
		if (await borderInput.isVisible()) {
			await borderInput.fill("2");
			await borderInput.press("Enter");
			await waitForBuilderReady(page);
			await page.waitForTimeout(500);
		}

		// 2. Switch to Mặt sau tab -> Ảnh riêng -> Upload real Back PNG (INUT-CMYK)
		console.log("[POC] Uploading Back PNG (INUT-CMYK)...");
		const backTab = panel.getByRole("tab", { name: "Mặt sau" });
		await backTab.click();
		await waitFrames(page, 3);

		const customBackBtn = panel.getByRole("button", { name: /Ảnh riêng/i });
		await customBackBtn.click();
		await waitFrames(page, 3);

		const backInput = panel.locator('input[aria-label="Tải ảnh mặt sau"]');
		await backInput.setInputFiles(BACK_PNG);
		await waitForBuilderReady(page);
		await page.waitForTimeout(900);

		// 3. Open Khoen tab so ring buttons are visible, ensure Móc 6 (silver ball-chain) is selected
		console.log("[POC] Opening Khoen tab & resetting camera to Front...");
		const ringTab = panel.getByRole("tab", { name: "Khoen" });
		await ringTab.click();
		await waitFrames(page, 3);

		const ring6Btn = panel.getByRole("button", { name: "Móc 6" });
		const ring7Btn = panel.getByRole("button", { name: "Móc 7" });
		await ring6Btn.click();
		await waitFrames(page, 6);

		// Ensure Front camera preset is active
		const frontPresetBtn = page.getByRole("button", { name: "Góc nhìn mặt trước" });
		await frontPresetBtn.click();
		await waitFrames(page, 8);
		await page.waitForTimeout(500);

		// Measure key DOM regions for Remotion coordinate transform
		const canvasBox = await page.locator("canvas").first().boundingBox();
		const ring6Box = await ring6Btn.boundingBox();
		const ring7Box = await ring7Btn.boundingBox();
		const previewRegionBox = await page.locator('[aria-label="Bản xem trước móc khóa"]').first().boundingBox().catch(() => canvasBox);

		recorder.record("layout-metrics", "dom-rects", canvasBox, {
			canvasBox,
			previewRegionBox,
			ring6Box,
			ring7Box,
		});

		// Take pre-take front inspection PNG
		await page.screenshot({ path: path.join(CAPTURES_DIR, "inspect-front.png") });

		// Park cursor near canvas right-center before sync
		await page.mouse.move(canvasBox.x + canvasBox.width * 0.72, canvasBox.y + canvasBox.height * 0.42);
		recorder.cursor = {
			x: Math.round(canvasBox.x + canvasBox.width * 0.72),
			y: Math.round(canvasBox.y + canvasBox.height * 0.42),
		};

		// === BEGIN RECORDED POC ACTION ===
		console.log("[POC] Emitting sync marker and executing 6s POC take...");
		await recorder.emitSyncMarker(page);

		// 0.0s - 0.55s: Lead-in hold showing front with Móc 6 (silver ball-chain)
		recorder.record("phase", "lead-in-front", canvasBox, { ring: "ring-06" });
		await page.waitForTimeout(550);

		// 0.55s - 1.65s: Move cursor to Móc 7 (gold 3D split ring) and click
		recorder.record("phase", "ring-switch-start", ring7Box, { from: "ring-06", to: "ring-07" });
		await recorder.clickLocator(page, ring7Btn, "click-ring-07", { moveMs: 380, holdMs: 80 });
		await waitFrames(page, 6);
		recorder.record("phase", "ring-switch-done", ring7Box, { activeRing: "ring-07" });

		// Hold 650ms so viewer absorbs gold 3D hardware change
		await page.waitForTimeout(650);

		// 2.2s - 5.1s: Smooth 3D OrbitControls drag from Front -> 3/4 Edge -> Back (full 180 deg)
		// Calibrated from inspect-back.png: ~0.56*width = ~90 deg, so ~1.14*width = ~180 deg
		const orbitDx = -Math.round(canvasBox.width * 1.14);
		recorder.record("phase", "orbit-flip-start", canvasBox, { orbitDx });
		await recorder.dragCanvasOrbit(page, {
			dx: orbitDx,
			dy: -12,
			durationMs: 2900,
			steps: 96,
			startXRatio: 0.82,
			startYRatio: 0.52,
			label: "orbit-front-to-back",
		});
		recorder.record("phase", "orbit-flip-done", canvasBox);

		// Move cursor slightly away from center of mascot so face B is unobstructed
		await recorder.moveCursor(
			page,
			canvasBox.x + canvasBox.width * 0.82,
			canvasBox.y + canvasBox.height * 0.78,
			260,
			14
		);

		// 5.3s - 7.3s: Steady hold on Face B (INUT-CMYK)
		recorder.record("phase", "hold-back-face", canvasBox);
		await page.screenshot({ path: path.join(CAPTURES_DIR, "inspect-back.png") });
		await page.waitForTimeout(1900);
		recorder.record("phase", "take-end", canvasBox);

		const video = page.video();
		await context.close();
		const webmPath = await video.path();
		const mp4Path = path.join(CAPTURES_DIR, "poc-take.mp4");
		console.log(`[POC] Transcoding ${webmPath} -> ${mp4Path}...`);
		const meta = transcodeWebmToCfrMp4(webmPath, mp4Path, { fps: 30 });

		const eventsPath = path.join(CAPTURES_DIR, "events.json");
		const savedEvents = recorder.save(eventsPath);
		console.log("[POC] Capture complete!", {
			mp4Path,
			eventsPath,
			durationMs: savedEvents.durationMs,
			videoStream: meta.streams?.[0],
		});
	} finally {
		await browser.close();
	}
}

run().catch((err) => {
	console.error("[POC] Capture failed:", err);
	process.exit(1);
});
