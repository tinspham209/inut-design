import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { chromium } from "/Users/tin.phamv/work/personal/inut-design/motion-studio/node_modules/playwright/index.mjs";

const REPO = "/Users/tin.phamv/work/personal/inut-design";
const FRONT_A = path.join(REPO, "motion-studio/assets/v5.2/inut-mascot-A-front.png");
const BACK_B = path.join(REPO, "motion-studio/assets/v5.2/inut-mascot-B-back.png");
const PROBE_DIR = path.join(REPO, "motion-studio/output/v5.2/probe");
const CURSOR_SWIFT = path.join(REPO, "motion-studio/scripts/v5.2/cursor_helper.swift");
const CURSOR_BIN = "/tmp/cursor_helper_v52";

fs.mkdirSync(PROBE_DIR, { recursive: true });

// Compile local cursor & clipboard helper
execFileSync("swiftc", ["-O", CURSOR_SWIFT, "-o", CURSOR_BIN], { stdio: "inherit" });

function createHelper() {
	const proc = spawn(CURSOR_BIN, [], { stdio: ["pipe", "pipe", "inherit"] });
	let resolver = null;
	proc.stdout.on("data", (d) => {
		const s = d.toString();
		if (s.includes("CLIP_") && resolver) {
			const fn = resolver;
			resolver = null;
			fn(s.trim());
		}
	});
	return {
		setClipboardPng(filePath) {
			return new Promise((resolve) => {
				resolver = resolve;
				proc.stdin.write(`clip ${filePath}\n`);
			});
		},
		close() {
			try {
				proc.stdin.write("q\n");
				proc.stdin.end();
			} catch {}
			proc.kill();
		},
	};
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
	const helper = createHelper();
	const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "inut-v52-probe-"));
	const downloadsDir = path.join(PROBE_DIR, "downloads");
	fs.mkdirSync(downloadsDir, { recursive: true });

	const defaultDir = path.join(userDataDir, "Default");
	fs.mkdirSync(defaultDir, { recursive: true });
	fs.writeFileSync(
		path.join(defaultDir, "Preferences"),
		JSON.stringify(
			{
				translate: { enabled: false },
				intl: { accept_languages: "vi-VN,vi,en-US,en" },
				profile: { default_content_setting_values: { notifications: 2, clipboard: 1 } },
				browser: { has_seen_welcome_page: true, check_default_browser: false },
			},
			null,
			2
		)
	);

	const context = await chromium.launchPersistentContext(userDataDir, {
		headless: false,
		channel: "chrome",
		viewport: null,
		acceptDownloads: true,
		downloadsPath: downloadsDir,
		locale: "vi-VN",
		permissions: ["clipboard-read", "clipboard-write"],
		args: [
			"--window-size=540,887",
			"--window-position=80,33",
			"--disable-features=Translate,TranslateUI",
			"--disable-translate",
			"--disable-notifications",
			"--no-first-run",
			"--no-default-browser-check",
			"--lang=vi",
		],
	});

	try {
		const page = context.pages()[0] || (await context.newPage());
		console.log("1. Navigating to http://127.0.0.1:3001/builder/keychain ...");
		const tNav = performance.now();
		await page.goto("http://127.0.0.1:3001/builder/keychain", { waitUntil: "networkidle", timeout: 45000 });
		await sleep(1800);
		console.log("   Loaded URL:", page.url(), `in ${Math.round(performance.now() - tNav)}ms`);

		const metrics = await page.evaluate(() => ({
			screenX: window.screenX,
			screenY: window.screenY,
			outerWidth: window.outerWidth,
			outerHeight: window.outerHeight,
			innerWidth: window.innerWidth,
			innerHeight: window.innerHeight,
			dpr: window.devicePixelRatio,
			chromeTop: window.outerHeight - window.innerHeight,
		}));
		console.log("   Window metrics:", metrics);

		// Clear initial demo sample so workspace starts completely clean & ready for user paste!
		await page.locator("button:visible", { hasText: /^Ảnh$/ }).first().click();
		await sleep(350);
		const clearFrontBtn = page.locator('button[aria-label="Xóa ảnh mặt trước"]:visible').first();
		if (await clearFrontBtn.count()) {
			await clearFrontBtn.click();
			await sleep(400);
		}
		const collapse0 = page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first();
		if (await collapse0.count()) {
			await collapse0.click();
			await sleep(350);
		}
		await page.screenshot({ path: path.join(PROBE_DIR, "01-initial-empty.png") });

		// 2. Paste Front A
		await helper.setClipboardPng(FRONT_A);
		const pasteBtn = page.locator('button[aria-label="Dán ảnh"]:visible').first();
		const tPasteA = performance.now();
		await pasteBtn.click();
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().waitFor({ timeout: 15000 });
		await sleep(800);
		console.log(`2. Paste Front A ready in ${Math.round(performance.now() - tPasteA)}ms`);
		await page.screenshot({ path: path.join(PROBE_DIR, "02-front-A.png") });

		// 3. Open Khoen -> Móc 7 (gold ring)
		await page.locator("button:visible", { hasText: /^Khoen$/ }).first().click();
		await sleep(450);
		const tRing = performance.now();
		await page.locator('button[aria-label="Móc 7"]:visible').first().click();
		await sleep(700);
		console.log(`3. Gold ring Móc 7 clicked (${Math.round(performance.now() - tRing)}ms)`);
		await page.screenshot({ path: path.join(PROBE_DIR, "03-gold-ring.png") });

		// 4. Open Mặt sau -> Ảnh riêng -> Paste Back B
		await page.locator("button:visible", { hasText: /^Mặt sau$/ }).first().click();
		await sleep(450);
		await helper.setClipboardPng(BACK_B);
		await page.locator("button:visible", { hasText: /Ảnh riêng/ }).first().click();
		await sleep(400);
		const tPasteB = performance.now();
		await page.locator('button[aria-label="Dán ảnh mặt sau"]:visible').first().click();
		await page.locator("button:visible", { hasText: /Đã có ảnh/ }).first().waitFor({ timeout: 10000 });
		await sleep(700);
		console.log(`4. Paste Back B ready in ${Math.round(performance.now() - tPasteB)}ms`);
		await page.screenshot({ path: path.join(PROBE_DIR, "04-back-B-pasted.png") });

		// Collapse sheet
		const collapseBtn = page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first();
		if (await collapseBtn.count()) {
			await collapseBtn.click();
			await sleep(450);
		}
		await page.screenshot({ path: path.join(PROBE_DIR, "05-before-flip.png") });

		// 5. Drag 3D 180 deg to inspect Back B in 3D
		const canvasBox = await page.locator("canvas:visible").first().boundingBox();
		const sx = canvasBox.x + canvasBox.width * 0.72;
		const sy = canvasBox.y + canvasBox.height * 0.52;
		const dragX = -Math.round(canvasBox.height * 0.5);
		await page.mouse.move(sx, sy);
		await page.mouse.down();
		for (let i = 1; i <= 40; i++) {
			await page.mouse.move(sx + (dragX * i) / 40, sy);
			await sleep(20);
		}
		await page.mouse.up();
		await sleep(600);
		console.log("5. Dragged 3D 180 deg to Back B");
		await page.screenshot({ path: path.join(PROBE_DIR, "06-3d-back-B.png") });

		// 6. Open Tải bản xem trước -> Xuất ảnh
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().click();
		await sleep(450);
		await page.screenshot({ path: path.join(PROBE_DIR, "07-export-chooser.png") });

		const tOpenExport = performance.now();
		await page.locator('button[data-export-choice="showcase"]:visible').first().click();
		await page.locator('button[data-export-face-mode="front"]:visible').first().waitFor({ timeout: 10000 });
		// Wait for preview img
		await page.locator('div[aria-label="Ảnh xem trước sẽ xuất"] img').first().waitFor({ timeout: 10000 });
		const frontPressed = await page.locator('button[data-export-face-mode="front"]').getAttribute("aria-pressed");
		console.log(`6a. ExportDialog opened (Mặt trước aria-pressed=${frontPressed}) in ${Math.round(performance.now() - tOpenExport)}ms`);
		await sleep(300);
		await page.screenshot({ path: path.join(PROBE_DIR, "08-export-front.png") });

		// Check horizontal fit of all 4 buttons
		for (const id of ["front", "back", "both", "cutline"]) {
			const box = await page.locator(`button[data-export-face-mode="${id}"]`).boundingBox();
			console.log(`   Face button [${id}] box:`, box);
		}

		// 6b. Mặt sau
		const tBack = performance.now();
		await page.locator('button[data-export-face-mode="back"]').click();
		await page.locator('div[aria-label="Ảnh xem trước sẽ xuất"] img[alt*="Mặt sau"]').first().waitFor({ timeout: 10000 });
		console.log(`6b. Mặt sau preview rendered in ${Math.round(performance.now() - tBack)}ms`);
		await sleep(250);
		await page.screenshot({ path: path.join(PROBE_DIR, "09-export-back.png") });

		// 6c. Cả 2 mặt
		const tBoth = performance.now();
		await page.locator('button[data-export-face-mode="both"]').click();
		await page.locator('div[aria-label="Ảnh xem trước sẽ xuất"] img[alt*="Cả 2 mặt"]').first().waitFor({ timeout: 10000 });
		console.log(`6c. Cả 2 mặt preview rendered in ${Math.round(performance.now() - tBoth)}ms`);
		await sleep(250);
		await page.screenshot({ path: path.join(PROBE_DIR, "10-export-both.png") });

		// 6d. Đường viền cắt
		const tCut = performance.now();
		await page.locator('button[data-export-face-mode="cutline"]').click();
		await page.locator('div[aria-label="Ảnh xem trước sẽ xuất"] img[alt*="Đường viền cắt"]').first().waitFor({ timeout: 10000 });
		console.log(`6d. Đường viền cắt preview rendered in ${Math.round(performance.now() - tCut)}ms`);
		await sleep(250);
		await page.screenshot({ path: path.join(PROBE_DIR, "11-export-cutline.png") });

		// 6e. Click Xuất PNG and capture downloaded file
		const tDl = performance.now();
		const [download] = await Promise.all([
			page.waitForEvent("download", { timeout: 25000 }),
			page.locator("button:visible", { hasText: /^Xuất PNG$/ }).first().click(),
		]);
		const suggested = download.suggestedFilename();
		const savedCutlinePath = path.join(PROBE_DIR, suggested);
		await download.saveAs(savedCutlinePath);
		console.log(`6e. Xuất PNG download (${suggested}) completed in ${Math.round(performance.now() - tDl)}ms -> ${savedCutlinePath}`);
		await sleep(1200);
		await page.screenshot({ path: path.join(PROBE_DIR, "12-export-done.png") });
	} finally {
		helper.close();
		await context.close();
		fs.rmSync(userDataDir, { recursive: true, force: true });
	}
}

run().catch((e) => {
	console.error(e);
	process.exit(1);
});
