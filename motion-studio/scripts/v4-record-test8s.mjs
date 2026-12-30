import path from "node:path";
import { chromium } from "/Users/tin.phamv/work/personal/inut-design/motion-studio/node_modules/playwright/index.mjs";
import {
	BACK_ARTWORK,
	BUILDER_URL,
	FRONT_ARTWORK,
	HumanPointer,
	RAW_V4,
	WIN_H,
	WIN_W,
	WIN_X,
	WIN_Y,
	bringChromeToFront,
	createCursorController,
	ensureDirs,
	getWindowMetrics,
	sleep,
	startScreenCapture,
} from "./v4-common.mjs";

ensureDirs();
const cursor = createCursorController();

async function main() {
	const browser = await chromium.launch({
		headless: false,
		channel: "chrome",
		args: [
			`--window-size=${WIN_W},${WIN_H}`,
			`--window-position=${WIN_X},${WIN_Y}`,
			"--disable-notifications",
			"--no-first-run",
			"--no-default-browser-check",
		],
	});

	try {
		const context = await browser.newContext({
			viewport: null,
			permissions: ["clipboard-read", "clipboard-write"],
		});
		const page = await context.newPage();
		await page.goto(BUILDER_URL, { waitUntil: "networkidle", timeout: 45000 });
		await page.waitForTimeout(2000);
		await bringChromeToFront();
		await page.waitForTimeout(300);

		const metrics = await getWindowMetrics(page);
		console.log("Window metrics:", JSON.stringify(metrics));

		// Pre-stage keychain (A + gold ring + B) via real UI so the 8s test isolates 3D flip + dual-face proof
		await cursor.setClipboardPng(FRONT_ARTWORK);
		await page.locator('button[aria-label="Dán ảnh"]:visible').first().click();
		await page.waitForTimeout(2200);

		// Select Khoen -> Móc 7 (gold round ring)
		await page.locator("button:visible", { hasText: /^Khoen$/ }).first().click();
		await page.waitForTimeout(500);
		await page.locator('button[aria-label="Móc 7"]:visible').first().click();
		await page.waitForTimeout(800);

		// Select Mặt sau -> Ảnh riêng -> paste B
		await page.locator("button:visible", { hasText: /^Mặt sau$/ }).first().click();
		await page.waitForTimeout(500);
		await page.locator("button:visible", { hasText: /Ảnh riêng/ }).first().click();
		await page.waitForTimeout(400);
		await cursor.setClipboardPng(BACK_ARTWORK);
		await page.locator('button[aria-label="Dán ảnh mặt sau"]:visible').first().click();
		await page.waitForTimeout(1800);

		// Collapse bottom customization sheet so 3D canvas has full vertical breathing room
		const collapseBtn = page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first();
		if (await collapseBtn.count()) {
			await collapseBtn.click();
			await page.waitForTimeout(600);
		}

		// Dismiss any toast if still open so stage is super clean
		const closeToast = page.locator('button[aria-label="Close"]:visible').first();
		if (await closeToast.count()) {
			await closeToast.click();
			await page.waitForTimeout(300);
		}

		const canvasBox = await page.locator("canvas:visible").first().boundingBox();
		console.log("Canvas box after staging:", JSON.stringify(canvasBox));

		const ptr = new HumanPointer(page, cursor, metrics);
		const startX = canvasBox.x + canvasBox.width * 0.78;
		const startY = canvasBox.y + canvasBox.height * 0.54;
		// Three.js OrbitControls: 180 deg = canvasHeight / 2
		const drag180 = -Math.round(canvasBox.height * 0.5);
		console.log("Planned 180-deg drag:", { startX, startY, drag180 });

		await ptr.jumpTo(startX + 40, startY + 35);
		await bringChromeToFront();
		await sleep(300);

		const outPath = path.join(RAW_V4, "test-8s-3d-flip-proof.mov");
		const rec = startScreenCapture(outPath, metrics, 11);
		const t0 = performance.now();
		const mark = (label) => console.log(`[+${((performance.now() - t0) / 1000).toFixed(2)}s] ${label}`);

		await sleep(500); // screencapture startup settle
		mark("START_HOLD_FRONT");
		await sleep(400);

		// 1. Real 3D flip drag (1.6s)
		mark("DRAG_START");
		await ptr.dragHorizontal(startX, startY, drag180, 1600, { preHoldMs: 300, postHoldMs: 100, easing: "quint" });
		mark("DRAG_END_BACK_REVEALED");

		// Move cursor gently away from noodle text so face B is unobstructed for 1.8s
		await ptr.moveTo(canvasBox.x + canvasBox.width * 0.85, canvasBox.y + canvasBox.height * 0.82, 350);
		await sleep(1650);
		mark("HOLD_BACK_DONE");

		// 2. Click Tải bản xem trước -> Tải bản duyệt 2 mặt
		const dlBtn = page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first();
		await ptr.clickLocator(dlBtn, { moveMs: 420, preClickMs: 80 });
		mark("CLICKED_EXPORT_BTN");
		await sleep(550);

		const proofBtn = page.locator('button[data-export-choice="proof"]:visible').first();
		await ptr.clickLocator(proofBtn, { moveMs: 380, preClickMs: 80 });
		mark("CLICKED_PROOF_CHOICE");

		// Move cursor gently out of dialog center while proof renders & holds
		await ptr.moveTo(metrics.innerWidth - 36, metrics.innerHeight - 36, 350);
		await sleep(2300);
		mark("PROOF_HOLD_DONE");

		const stopRes = await rec.stop();
		console.log("Screen capture stopped:", JSON.stringify(stopRes), "file:", outPath);
	} finally {
		cursor.close();
		await browser.close();
	}
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
