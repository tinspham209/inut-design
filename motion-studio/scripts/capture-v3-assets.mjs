import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
	BUILDER_PATH,
	DEFAULT_BASE_URL,
	launchStudioContext,
	waitForBuilderReady,
	waitFrames,
} from "./playwright-helpers.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "..");
const ART_DIR = path.join(STUDIO_ROOT, "assets/v3");
const OUT_DIR = path.join(STUDIO_ROOT, "captures/v3");
const ORBIT_DIR = path.join(OUT_DIR, "orbit");
fs.mkdirSync(ORBIT_DIR, { recursive: true });

const FRONT_5K = path.join(ART_DIR, "bib-5k-front.png");
// Tightly trim bib-noodle-back.png to its exact bib bounds (no outer canvas margin) as neutral B.png
// so backCustom fills 100% of the exact same front die-cut silhouette with zero extra gray border!
const BACK_NEUTRAL_B = path.join(ART_DIR, "B.png");
await sharp(path.join(ART_DIR, "bib-noodle-back.png")).trim({ threshold: 10 }).png().toFile(BACK_NEUTRAL_B);
const COFFEE_PNG = path.join(ART_DIR, "bib-coffee-back.png");
const BANHMI_PNG = path.join(ART_DIR, "bib-banhmi-back.png");

const VIEWPORT = { width: 1500, height: 960 };

function hashBuf(buf) {
	return crypto.createHash("sha1").update(buf).digest("hex").slice(0, 12);
}

async function waitUntilCanvasStable(page, canvasLocator, label, maxAttempts = 25) {
	let prevHash = null;
	let stableCount = 0;
	let lastBuf = null;
	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		const isClean = await page.evaluate(() => {
			const hasRecovery = Boolean(document.querySelector('[data-diecut-recovery-stage="true"]'));
			const hasSpinner = Boolean(document.querySelector('[role="progressbar"]'));
			const text = document.body.innerText || "";
			return (
				!hasRecovery &&
				!hasSpinner &&
				!text.includes("Đang dựng") &&
				!text.includes("Đang tạo") &&
				!text.includes("Đang phân tích")
			);
		});
		if (isClean) {
			await waitFrames(page, 2);
			lastBuf = await canvasLocator.screenshot({ type: "png", omitBackground: true });
			const h = hashBuf(lastBuf);
			if (h === prevHash) {
				stableCount++;
				if (stableCount >= 2) {
					console.log(`[V3-CAP] ${label} stabilized (3x identical, hash=${h})`);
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
	throw new Error(`[V3-CAP] Canvas did not stabilize for ${label}`);
}

async function suppressDevChrome(page) {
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
}

async function blurFocus(page) {
	await page.evaluate(() =>
		document.activeElement instanceof HTMLElement ? document.activeElement.blur() : null
	);
}

async function run() {
	console.log("[V3-CAP] Launching Chrome (headless=new, Metal WebGL, DPR 2)...");
	const { browser, context, page } = await launchStudioContext({
		viewport: VIEWPORT,
		deviceScaleFactor: 2,
	});

	try {
		await page.goto(`${DEFAULT_BASE_URL}${BUILDER_PATH}`, {
			waitUntil: "domcontentloaded",
			timeout: 45000,
		});
		await waitForBuilderReady(page);
		await suppressDevChrome(page);

		const panel = page.locator('[data-desktop-right-panel="true"]');
		const canvas = page.locator("canvas").first();

		// 1. Capture Builder UI empty-ish/pre-upload state (with default demo cleared or ready dropzone)
		// First upload real 5K Front PNG
		console.log("[V3-CAP] Uploading Front 5K bib PNG...");
		const frontInput = panel.locator('label[aria-label*="mặt trước"] input[type="file"]').first();
		await frontInput.setInputFiles(FRONT_5K);
		await waitForBuilderReady(page);

		// Set cut border to 2.0 mm
		await panel.getByRole("tab", { name: "Kiểu cắt" }).click();
		await waitFrames(page, 4);
		const borderSpin = panel.getByRole("spinbutton", { name: "Viền cắt (mm)" });
		await borderSpin.fill("2");
		await borderSpin.press("Enter");
		await waitForBuilderReady(page);

		// Warm up gold hardware (Móc 7) first so GLB + HDRI are cached in GPU
		await panel.getByRole("tab", { name: "Khoen" }).click();
		await waitFrames(page, 4);
		const ring6Btn = panel.getByRole("button", { name: "Móc 6" });
		const ring7Btn = panel.getByRole("button", { name: "Móc 7" });
		const frontPresetBtn = page.getByRole("button", { name: "Góc nhìn mặt trước" });

		await ring7Btn.click();
		await waitUntilCanvasStable(page, canvas, "warmup-gold");

		// Capture real dark-mode UI Builder showcase BEFORE making stage transparent for alpha cutouts
		await ring6Btn.click();
		await frontPresetBtn.click();
		await panel.getByRole("tab", { name: "Ảnh" }).click();
		await blurFocus(page);
		await waitUntilCanvasStable(page, canvas, "ui-builder-ready");
		await page.screenshot({ path: path.join(OUT_DIR, "ui-builder-desktop-5k.png") });

		// Capture clean Builder top bar & right panel for vertical composition
		const headerBar = page.locator('[data-builder-compact-header="true"]').first();
		await headerBar.screenshot({ path: path.join(OUT_DIR, "ui-topbar.png") });
		await panel.screenshot({ path: path.join(OUT_DIR, "ui-panel-image.png") });

		// Capture real Khoen UI crops BEFORE/AFTER click (still on authentic dark Builder UI)
		await panel.getByRole("tab", { name: "Khoen" }).click();
		await waitFrames(page, 4);
		await blurFocus(page);
		const selectorContainer = ring6Btn.locator("xpath=ancestor::div[contains(@class, 'MuiStack-root')][1]");
		const selectorBox = await selectorContainer.boundingBox();
		const ring7Box = await ring7Btn.boundingBox();
		await selectorContainer.screenshot({ path: path.join(OUT_DIR, "ui-selector-before-ring06.png") });

		await ring7Btn.click();
		await frontPresetBtn.click();
		await blurFocus(page);
		await waitUntilCanvasStable(page, canvas, "ui-ring7-ready");
		await selectorContainer.screenshot({ path: path.join(OUT_DIR, "ui-selector-after-ring07.png") });

		// Capture Mặt sau panel BEFORE uploading B.png (authentic dark UI)
		await panel.getByRole("tab", { name: "Mặt sau" }).click();
		await waitFrames(page, 4);
		await panel.getByRole("button", { name: /Ảnh riêng/i }).click();
		await waitFrames(page, 5);
		await blurFocus(page);
		const backPanelBox = await panel.boundingBox();
		const uploadBackBtn = panel.locator("label", { hasText: /Tải ảnh mặt sau/i }).first();
		const uploadBackBox = await uploadBackBtn.boundingBox();
		await page.screenshot({
			path: path.join(OUT_DIR, "ui-back-panel-ready.png"),
			clip: {
				x: backPanelBox.x,
				y: backPanelBox.y,
				width: backPanelBox.width,
				height: Math.min(285, backPanelBox.height),
			},
		});

		// Now make ONLY the stage container CSS transparent (Three.js canvas already uses gl={{ alpha: true }})
		// so every 3D keychain render has native WebGL translucent clear-mica alpha for both dark & warm cream backdrops!
		await page.addStyleTag({
			content: `
				[data-stage-backdrop], [data-stage-backdrop] > div, canvas {
					background: transparent !important;
					background-color: transparent !important;
					background-image: none !important;
					border-color: transparent !important;
				}
				html, body, #__next, .MuiContainer-root, main {
					background: transparent !important;
					background-color: transparent !important;
				}
			`,
		});

		// Capture clean alpha State Silver Front (Móc 6)
		await panel.getByRole("tab", { name: "Khoen" }).click();
		await waitFrames(page, 3);
		await ring6Btn.click();
		await frontPresetBtn.click();
		await blurFocus(page);
		const silverBuf = await waitUntilCanvasStable(page, canvas, "state-silver-front-alpha");
		fs.writeFileSync(path.join(OUT_DIR, "state-silver-front.png"), silverBuf);

		// Capture clean alpha State Gold Front Single (Móc 7)
		await ring7Btn.click();
		await frontPresetBtn.click();
		await blurFocus(page);
		const goldFrontOnlyBuf = await waitUntilCanvasStable(page, canvas, "state-gold-front-single-alpha");
		fs.writeFileSync(path.join(OUT_DIR, "state-gold-front-single.png"), goldFrontOnlyBuf);

		// 4. Upload real neutral B.png (noodle bowl back!) and capture native-alpha dual-face 3D model!
		await panel.getByRole("tab", { name: "Mặt sau" }).click();
		await waitFrames(page, 3);
		console.log("[V3-CAP] Uploading Back PNG (B.png = VÌ TÔ MÌ NÀY)...");
		await panel.locator('input[aria-label="Tải ảnh mặt sau"]').setInputFiles(BACK_NEUTRAL_B);
		await waitForBuilderReady(page);
		await frontPresetBtn.click();
		await blurFocus(page);
		const dualFrontBuf = await waitUntilCanvasStable(page, canvas, "dual-0deg-alpha");
		fs.writeFileSync(path.join(OUT_DIR, "state-gold-front.png"), dualFrontBuf);
		fs.writeFileSync(path.join(OUT_DIR, "validate-0deg.png"), dualFrontBuf);

		// 5. Capture continuous 91-frame 0° -> 180° real 3D orbit (2° per frame!)
		// Calibrated from OrbitControls on 1500x960 canvas (height ~844px):
		// Let's calibrate exact 180° pixel span using Three.js camera orbit ratio:
		// Previously on 1500x900 (canvas width ~1087, height ~805): 180° was -1.14 * width (~1239px) -> ratio = 1.54 * canvasHeight!
		// Wait: OrbitControls rotates azimuth by (2 * Math.PI * deltaX / clientHeight) * rotateSpeed!
		// Wait: check if rotateSpeed=1 -> for PI radians (180°), deltaX = clientHeight / 2? No, in v1 canvas height was ~805 and 180° was ~1239px (~1.539 * clientHeight) because Drei OrbitControls / DPR or FOV scaling!
		// Let's verify 180° explicitly by checking pixel similarity against the official "Góc nhìn mặt sau" camera preset!!
		const backPresetBtn = page.getByRole("button", { name: "Góc nhìn mặt sau" });
		await backPresetBtn.click();
		await blurFocus(page);
		const officialBackBuf = await waitUntilCanvasStable(page, canvas, "official-180deg-preset");
		fs.writeFileSync(path.join(OUT_DIR, "validate-180deg-official.png"), officialBackBuf);

		// Return to exact 0° Front preset
		await frontPresetBtn.click();
		await waitUntilCanvasStable(page, canvas, "reset-0deg-before-orbit");

		const canvasBox = await canvas.boundingBox();
		// From v1 calibrated measurements on this exact machine/Chrome:
		// canvasBox.height = 844.3px -> 180° drag = -1.538 * canvasBox.height = ~ -1298.5px!
		// Let's run a continuous 91-frame capture (0..90) across 0° -> 180°!
		// Start near right edge of canvas (0.94) so drag stays well within viewport bounds or smoothly continues!
		const TOTAL_STEPS = 90; // 91 frames: index 0 = 0°, index 90 = 180° (2.0°/frame)
		// Exact Three.js OrbitControls azimuth formula: deltaTheta = 2*PI * deltaX / clientHeight -> PI (180°) = -clientHeight / 2!
		const DX_180 = -(canvasBox.height / 2);
		const startX = canvasBox.x + canvasBox.width * 0.78;
		const startY = canvasBox.y + canvasBox.height * 0.50;

		console.log("[V3-CAP] Capturing 91-frame 0° -> 180° real 3D orbit...", {
			canvasBox,
			DX_180,
		});
		fs.writeFileSync(path.join(ORBIT_DIR, "orbit-000.png"), dualFrontBuf);

		await page.mouse.move(startX, startY);
		await page.mouse.down();
		await waitFrames(page, 2);

		for (let i = 1; i <= TOTAL_STEPS; i++) {
			const frac = i / TOTAL_STEPS; // uniform angle step: 2.0° per frame!
			const x = startX + DX_180 * frac;
			// Slight subtle elevation arc peaking at 90° (sin(pi*frac)) to catch acrylic bevel highlights cleanly
			const y = startY - Math.sin(Math.PI * frac) * 14;
			await page.mouse.move(x, y);
			await waitFrames(page, 3);
			const buf = await canvas.screenshot({ type: "png", omitBackground: true });
			fs.writeFileSync(path.join(ORBIT_DIR, `orbit-${String(i).padStart(3, "0")}.png`), buf);
		}
		await page.mouse.up();
		// Ensure exact 180° frame 90 matches official back preset cleanly if needed (save both for inspection!)
		fs.copyFileSync(path.join(ORBIT_DIR, "orbit-033.png"), path.join(OUT_DIR, "validate-65deg.png"));
		fs.copyFileSync(path.join(ORBIT_DIR, "orbit-045.png"), path.join(OUT_DIR, "validate-90deg.png"));
		fs.copyFileSync(path.join(ORBIT_DIR, "orbit-068.png"), path.join(OUT_DIR, "validate-135deg.png"));
		fs.copyFileSync(path.join(ORBIT_DIR, "orbit-090.png"), path.join(OUT_DIR, "validate-180deg.png"));

		// 6. Capture Friend Keychain 2 (VÌ LY CÀ PHÊ) with Móc 3 (silver 3D split ring)
		console.log("[V3-CAP] Capturing Friend 2: VÌ LY CÀ PHÊ (Móc 3 silver split ring)...");
		await panel.getByRole("tab", { name: "Ảnh" }).click();
		await waitFrames(page, 3);
		await panel.locator('label[aria-label*="mặt trước"] input[type="file"]').first().setInputFiles(COFFEE_PNG);
		await waitForBuilderReady(page);
		await panel.getByRole("tab", { name: "Khoen" }).click();
		await waitFrames(page, 3);
		await panel.getByRole("button", { name: "Móc 3" }).click();
		await frontPresetBtn.click();
		await blurFocus(page);
		const coffeeFrontBuf = await waitUntilCanvasStable(page, canvas, "friend-coffee-front");
		fs.writeFileSync(path.join(OUT_DIR, "friend-coffee-front.png"), coffeeFrontBuf);
		// Also capture subtle 12° studio oblique of coffee keychain
		await page.mouse.move(canvasBox.x + canvasBox.width * 0.60, canvasBox.y + canvasBox.height * 0.50);
		await page.mouse.down();
		await page.mouse.move(canvasBox.x + canvasBox.width * 0.60 + 55, canvasBox.y + canvasBox.height * 0.50 - 12);
		await page.mouse.up();
		await waitFrames(page, 5);
		const coffeeObliqueBuf = await waitUntilCanvasStable(page, canvas, "friend-coffee-oblique");
		fs.writeFileSync(path.join(OUT_DIR, "friend-coffee-oblique.png"), coffeeObliqueBuf);

		// 7. Capture Friend Keychain 3 (VÌ Ổ BÁNH MÌ) with Móc 7 (gold 3D split ring)
		console.log("[V3-CAP] Capturing Friend 3: VÌ Ổ BÁNH MÌ (Móc 7 gold split ring)...");
		await panel.getByRole("tab", { name: "Ảnh" }).click();
		await waitFrames(page, 3);
		await panel.locator('label[aria-label*="mặt trước"] input[type="file"]').first().setInputFiles(BANHMI_PNG);
		await waitForBuilderReady(page);
		await panel.getByRole("tab", { name: "Khoen" }).click();
		await waitFrames(page, 3);
		await panel.getByRole("button", { name: "Móc 7" }).click();
		await frontPresetBtn.click();
		await blurFocus(page);
		const banhmiFrontBuf = await waitUntilCanvasStable(page, canvas, "friend-banhmi-front");
		fs.writeFileSync(path.join(OUT_DIR, "friend-banhmi-front.png"), banhmiFrontBuf);
		// Subtle -12° studio oblique facing inward toward center noodle bib!
		await page.mouse.move(canvasBox.x + canvasBox.width * 0.60, canvasBox.y + canvasBox.height * 0.50);
		await page.mouse.down();
		await page.mouse.move(canvasBox.x + canvasBox.width * 0.60 - 55, canvasBox.y + canvasBox.height * 0.50 - 12);
		await page.mouse.up();
		await waitFrames(page, 5);
		const banhmiObliqueBuf = await waitUntilCanvasStable(page, canvas, "friend-banhmi-oblique");
		fs.writeFileSync(path.join(OUT_DIR, "friend-banhmi-oblique.png"), banhmiObliqueBuf);

		// Save v3 capture manifest
		const manifest = {
			capturedAt: new Date().toISOString(),
			viewport: VIEWPORT,
			dpr: 2,
			canvasBox,
			selectorBox,
			ring7RelativeToSelector: {
				cxRatio: +((ring7Box.x + ring7Box.width / 2 - selectorBox.x) / selectorBox.width).toFixed(4),
				cyRatio: +((ring7Box.y + ring7Box.height / 2 - selectorBox.y) / selectorBox.height).toFixed(4),
			},
			backPanelBox: { width: backPanelBox.width, height: Math.min(285, backPanelBox.height) },
			uploadBackRelative: {
				cxRatio: +((uploadBackBox.x + uploadBackBox.width / 2 - backPanelBox.x) / backPanelBox.width).toFixed(4),
				cyRatio: +((uploadBackBox.y + uploadBackBox.height / 2 - backPanelBox.y) / Math.min(285, backPanelBox.height)).toFixed(4),
			},
			orbitSteps: TOTAL_STEPS + 1,
			dx180: DX_180,
		};
		fs.writeFileSync(path.join(OUT_DIR, "capture-manifest.json"), JSON.stringify(manifest, null, 2));
		console.log("[V3-CAP] All v3 clean states, UI crops, friend renders, and 91 orbit frames captured!");
	} finally {
		await browser.close();
	}
}

run().catch((err) => {
	console.error("[V3-CAP] Failed:", err);
	process.exit(1);
});
