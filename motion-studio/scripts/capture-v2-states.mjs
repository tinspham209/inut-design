import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import {
	BUILDER_PATH,
	DEFAULT_BASE_URL,
	launchStudioContext,
	waitForBuilderReady,
	waitFrames,
} from "./playwright-helpers.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "..");
const ARTWORK_PATH = path.join(STUDIO_ROOT, "assets/designs/anngonnguky1.png");
const OUT_DIR = path.join(STUDIO_ROOT, "captures/v2");
const TILT_DIR = path.join(OUT_DIR, "tilt");
fs.mkdirSync(TILT_DIR, { recursive: true });

// High-DPI stable desktop viewport for maximum 3D WebGL canvas resolution
const VIEWPORT = { width: 1500, height: 960 };

function hashBuf(buf) {
	return crypto.createHash("sha1").update(buf).digest("hex").slice(0, 12);
}

/**
 * Waits until 3 consecutive canvas screenshots spaced 100ms apart are byte-identical
 * and no loader / diecut recovery overlay exists.
 */
async function waitUntilCanvasStable(page, canvasLocator, label, maxAttempts = 25) {
	let prevHash = null;
	let stableCount = 0;
	let lastBuf = null;

	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		const isClean = await page.evaluate(() => {
			const hasRecovery = Boolean(document.querySelector('[data-diecut-recovery-stage="true"]'));
			const hasSpinner = Boolean(document.querySelector('[role="progressbar"]'));
			const text = document.body.innerText || "";
			const hasBusyText =
				text.includes("Đang dựng") ||
				text.includes("Đang tạo") ||
				text.includes("Đang phân tích");
			return !hasRecovery && !hasSpinner && !hasBusyText;
		});

		if (isClean) {
			await waitFrames(page, 2);
			lastBuf = await canvasLocator.screenshot({ type: "png" });
			const h = hashBuf(lastBuf);
			if (h === prevHash) {
				stableCount++;
				if (stableCount >= 2) {
					// 3 consecutive identical samples (initial + 2 matches)
					console.log(`[V2] ${label} stabilized (3x identical, hash=${h}, attempt=${attempt})`);
					return lastBuf;
				}
			} else {
				prevHash = h;
				stableCount = 0;
			}
		} else {
			prevHash = null;
			stableCount = 0;
		}
		await page.waitForTimeout(100);
	}
	throw new Error(`[V2] Canvas did not stabilize for ${label}`);
}

async function run() {
	console.log("[V2] Launching Chrome (headless=new, Metal WebGL, DPR 2)...");
	const { browser, context, page } = await launchStudioContext({
		viewport: VIEWPORT,
		deviceScaleFactor: 2,
	});

	const log = [];
	const recordLog = (step, data = {}) => {
		log.push({ ts: new Date().toISOString(), step, ...data });
		console.log(`[V2] ${step}`, Object.keys(data).length ? data : "");
	};

	try {
		await page.goto(`${DEFAULT_BASE_URL}${BUILDER_PATH}`, {
			waitUntil: "domcontentloaded",
			timeout: 45000,
		});
		await waitForBuilderReady(page);

		// Suppress toasts, tooltips, focus rings, and caret in capture environment only
		await page.addStyleTag({
			content: `
				nextjs-portal, #__next-build-watcher, [data-nextjs-toast],
				.MuiSnackbar-root, .MuiTooltip-popper {
					display: none !important;
					opacity: 0 !important;
				}
				* { caret-color: transparent !important; }
			`,
		});

		const panel = page.locator('[data-desktop-right-panel="true"]');
		const canvas = page.locator("canvas").first();

		// 1. Upload original PNG once
		recordLog("upload-front-png", { file: path.basename(ARTWORK_PATH) });
		const frontInput = panel.locator('label[aria-label*="mặt trước"] input[type="file"]').first();
		await frontInput.setInputFiles(ARTWORK_PATH);
		await waitForBuilderReady(page);

		// 2. Lock border at 2.0 mm in Kiểu cắt BEFORE any state capture
		await panel.getByRole("tab", { name: "Kiểu cắt" }).click();
		await waitFrames(page, 4);
		const borderSpin = panel.getByRole("spinbutton", { name: "Viền cắt (mm)" });
		await borderSpin.fill("2");
		await borderSpin.press("Enter");
		await waitForBuilderReady(page);

		// 3. Open Khoen tab and warm up BOTH rings (ring-06 silver ball-chain & ring-07 gold split-ring)
		await panel.getByRole("tab", { name: "Khoen" }).click();
		await waitFrames(page, 4);

		const ring6Btn = panel.getByRole("button", { name: "Móc 6" });
		const ring7Btn = panel.getByRole("button", { name: "Móc 7" });
		const frontPresetBtn = page.getByRole("button", { name: "Góc nhìn mặt trước" });

		// Warm up gold GLB first so all 3D hardware models & HDRI are cached in GPU
		recordLog("warmup-ring-07");
		await ring7Btn.click();
		await waitUntilCanvasStable(page, canvas, "warmup-ring-07");

		// Switch back to silver ball-chain (ring-06) + Front camera preset
		recordLog("capture-state-B-silver");
		await ring6Btn.click();
		await frontPresetBtn.click();
		// Blur focus so no focus-visible outline appears in UI crop
		await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : null));
		const stateBBuf = await waitUntilCanvasStable(page, canvas, "state-B-silver");
		fs.writeFileSync(path.join(OUT_DIR, "state-B-silver.png"), stateBBuf);

		// Capture clean UI crop of the Khoen selector grid BEFORE click (Móc 6 active)
		const selectorContainer = ring6Btn.locator("xpath=ancestor::div[contains(@class, 'MuiStack-root')][1]");
		const selectorBox = await selectorContainer.boundingBox();
		const ring7Box = await ring7Btn.boundingBox();
		const ring6Box = await ring6Btn.boundingBox();
		await selectorContainer.screenshot({ path: path.join(OUT_DIR, "selector-before-ring06.png") });
		recordLog("captured-selector-before", { selectorBox, ring6Box, ring7Box });

		// 4. Switch to gold split-ring (ring-07) + Front camera preset -> State C
		recordLog("capture-state-C-gold");
		await ring7Btn.click();
		await frontPresetBtn.click();
		await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : null));
		const stateCBuf = await waitUntilCanvasStable(page, canvas, "state-C-gold");
		fs.writeFileSync(path.join(OUT_DIR, "state-C-gold.png"), stateCBuf);
		await selectorContainer.screenshot({ path: path.join(OUT_DIR, "selector-after-ring07.png") });
		recordLog("captured-selector-after");

		// 5. Capture State D: 48 smooth cosine-eased frames tilting 0° -> 22° from State C!
		// In OrbitControls with enableDamping=false, 180° = ~canvasBox.width * 1.14 px.
		// Therefore 22° = (22 / 180) * canvasBox.width * 1.14 = ~0.1393 * canvasBox.width px!
		const canvasBox = await canvas.boundingBox();
		const totalSteps = 48; // f252..f299 (indices 0..47, where 0 is 0° and 47 is ~22°)
		const dxFor22Deg = -canvasBox.width * 0.065; // exact ~22° gentle tilt showcasing 3mm acrylic edge cleanly
		const dyForSubtlePitch = -canvasBox.height * 0.015; // subtle ~2° elevation so gold ring catches studio light

		const startX = canvasBox.x + canvasBox.width * 0.65;
		const startY = canvasBox.y + canvasBox.height * 0.50;

		recordLog("capture-state-D-tilt-start", { totalSteps, dxFor22Deg: +dxFor22Deg.toFixed(1), canvasBox });

		// Frame 0 is exact State C (0°)
		fs.writeFileSync(path.join(TILT_DIR, "tilt-00.png"), stateCBuf);

		await page.mouse.move(startX, startY);
		await page.mouse.down();
		await waitFrames(page, 2);

		for (let i = 1; i < totalSteps; i++) {
			const t = i / (totalSteps - 1); // 0 -> 1
			const eased = 0.5 - 0.5 * Math.cos(Math.PI * t); // exact cosine ease from handoff!
			const x = startX + dxFor22Deg * eased;
			const y = startY + dyForSubtlePitch * eased;
			await page.mouse.move(x, y);
			// Wait for Three.js frameloop="demand" to render the updated camera angle
			await waitFrames(page, 3);
			const frameBuf = await canvas.screenshot({ type: "png" });
			const name = `tilt-${String(i).padStart(2, "0")}.png`;
			fs.writeFileSync(path.join(TILT_DIR, name), frameBuf);
		}

		await page.mouse.up();
		recordLog("capture-state-D-tilt-done", { framesSaved: totalSteps });

		// Save capture manifest with exact selector relative button coordinates
		const manifest = {
			capturedAt: new Date().toISOString(),
			viewport: VIEWPORT,
			dpr: 2,
			artwork: ARTWORK_PATH,
			canvasBox,
			selectorBox,
			ring7RelativeToSelector: {
				x: ring7Box.x - selectorBox.x,
				y: ring7Box.y - selectorBox.y,
				width: ring7Box.width,
				height: ring7Box.height,
				cxRatio: +((ring7Box.x + ring7Box.width / 2 - selectorBox.x) / selectorBox.width).toFixed(4),
				cyRatio: +((ring7Box.y + ring7Box.height / 2 - selectorBox.y) / selectorBox.height).toFixed(4),
			},
			tiltFrames: totalSteps,
			dxFor22Deg,
			log,
		};
		fs.writeFileSync(path.join(OUT_DIR, "capture-manifest.json"), JSON.stringify(manifest, null, 2));
		console.log("[V2] All clean states & 48 tilt frames captured successfully!");
	} finally {
		await browser.close();
	}
}

run().catch((err) => {
	console.error("[V2] Capture failed:", err);
	process.exit(1);
});
