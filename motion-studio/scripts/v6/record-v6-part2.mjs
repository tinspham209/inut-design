import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { chromium } from "/Users/tin.phamv/work/personal/inut-design/motion-studio/node_modules/playwright/index.mjs";

const REPO = "/Users/tin.phamv/work/personal/inut-design";
const LOGO_PNG = path.join(REPO, "motion-studio/assets/v5.2/inut-mascot-A-front.png");
const OUT_DIR = path.join(REPO, "motion-studio/output/v6");
const RAW_DIR = path.join(OUT_DIR, "raw");
const QA_DIR = path.join(OUT_DIR, "qa");
const CURSOR_BIN = "/tmp/cursor_helper_v6";

const BUILDER_URL = "http://127.0.0.1:3001/builder/keychain";
const WIN_X = 120;
const WIN_Y = -1100;
const WIN_W = 540;
const WIN_H = 992;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function createCursorController() {
	const proc = spawn(CURSOR_BIN, [], { stdio: ["pipe", "pipe", "inherit"] });
	return {
		warp(sx, sy) {
			proc.stdin.write(`w ${sx.toFixed(2)} ${sy.toFixed(2)}\n`);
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

function bringChromeToFront() {
	try {
		execFileSync("osascript", ["-e", 'tell application "Google Chrome" to activate']);
	} catch {}
}

function easeInOutCubic(t) {
	return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

async function getWindowMetrics(page) {
	return page.evaluate(() => ({
		screenX: window.screenX,
		screenY: window.screenY,
		outerWidth: window.outerWidth,
		outerHeight: window.outerHeight,
		innerWidth: window.innerWidth,
		innerHeight: window.innerHeight,
		dpr: window.devicePixelRatio,
		chromeTop: window.outerHeight - window.innerHeight,
		scrollWidth: document.scrollingElement.scrollWidth,
		clientWidth: document.scrollingElement.clientWidth,
		scrollHeight: document.scrollingElement.scrollHeight,
		clientHeight: document.scrollingElement.clientHeight,
		scrollLeft: document.scrollingElement.scrollLeft,
		scrollTop: document.scrollingElement.scrollTop,
	}));
}

class HumanPointer {
	constructor(page, cursor, metrics) {
		this.page = page;
		this.cursor = cursor;
		this.metrics = metrics;
		this.vx = metrics.innerWidth * 0.5;
		this.vy = metrics.innerHeight * 0.5;
	}
	toScreen(vx, vy) {
		return {
			sx: this.metrics.screenX + vx,
			sy: this.metrics.screenY + this.metrics.chromeTop + vy,
		};
	}
	async jumpTo(vx, vy) {
		this.vx = vx;
		this.vy = vy;
		const { sx, sy } = this.toScreen(vx, vy);
		this.cursor.warp(sx, sy);
		await this.page.mouse.move(vx, vy);
	}
	async moveTo(targetX, targetY, durationMs = 340, arcPx = 7) {
		const startX = this.vx;
		const startY = this.vy;
		const dx = targetX - startX;
		const dy = targetY - startY;
		const steps = Math.max(10, Math.round(durationMs / 16));
		const startTime = performance.now();
		for (let i = 1; i <= steps; i++) {
			const rawT = i / steps;
			const t = easeInOutCubic(rawT);
			const len = Math.hypot(dx, dy) || 1;
			const nx = -dy / len;
			const ny = dx / len;
			const arc = Math.sin(rawT * Math.PI) * Math.min(arcPx, len * 0.06);
			const x = startX + dx * t + nx * arc;
			const y = startY + dy * t + ny * arc;
			this.vx = x;
			this.vy = y;
			const { sx, sy } = this.toScreen(x, y);
			this.cursor.warp(sx, sy);
			await this.page.mouse.move(x, y);
			const wait = startTime + (durationMs * i) / steps - performance.now();
			if (wait > 1) await sleep(wait);
		}
	}
	async clickLocator(locator, opts = {}) {
		const box = await locator.boundingBox();
		if (!box) throw new Error("Target locator has no bounding box");
		const cx = box.x + box.width * (opts.offsetX ?? 0.5);
		const cy = box.y + box.height * (opts.offsetY ?? 0.5);
		await this.moveTo(cx, cy, opts.moveMs ?? 320);
		await sleep(45);
		await this.page.mouse.down();
		await sleep(50);
		await this.page.mouse.up();
		return { x: cx, y: cy, box };
	}
}

function startViewportCapture(outputMovPath, metrics, durationSeconds) {
	try {
		if (fs.existsSync(outputMovPath)) fs.unlinkSync(outputMovPath);
	} catch {}
	const vx = Math.round(metrics.screenX);
	const vy = Math.round(metrics.screenY + metrics.chromeTop);
	const vw = Math.round(metrics.innerWidth);
	const vh = Math.round(metrics.innerHeight);
	const region = `${vx},${vy},${vw},${vh}`;
	const args = ["-v", "-C", "-x", "-R", region, "-V", String(durationSeconds), outputMovPath];
	const proc = spawn("/usr/sbin/screencapture", args, { stdio: ["ignore", "pipe", "pipe"] });
	let stderr = "";
	proc.stderr.on("data", (d) => (stderr += d.toString()));
	const donePromise = new Promise((resolve) => proc.once("exit", (code) => resolve({ code, stderr })));
	return { proc, region, stop: () => donePromise };
}

function createCleanProfile(name, downloadsDir) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `inut-v6-${name}-`));
	const def = path.join(dir, "Default");
	fs.mkdirSync(def, { recursive: true });
	fs.writeFileSync(
		path.join(def, "Preferences"),
		JSON.stringify({
			translate: { enabled: false },
			translate_blocked_languages: ["vi", "en"],
			intl: { accept_languages: "vi-VN,vi,en-US,en" },
			download: { default_directory: downloadsDir, prompt_for_download: false },
			download_bubble: { partial_view_enabled: false },
			profile: { default_content_setting_values: { notifications: 2, clipboard: 1 } },
			browser: { has_seen_welcome_page: true, check_default_browser: false },
		})
	);
	return dir;
}

async function exportCurrentVariantPng(page, destPath) {
	await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().click();
	await sleep(350);
	await page.locator('button[data-export-choice="showcase"]:visible').first().click();
	await page.locator("button:visible", { hasText: /^Xuất PNG$/ }).first().waitFor({ timeout: 10000 });
	await sleep(700);
	await page.locator('button[data-export-face-mode="front"]:visible').first().click();
	await page.locator('button[data-export-scope-mode="full-keychain"]:visible').first().click();
	await page.locator('button[data-export-scale="3"]:visible').first().click();
	// Wait until preview img inside ExportDialog finishes rendering and Xuất PNG is enabled!
	await page.locator('div[aria-label="Ảnh xem trước sẽ xuất"] img').first().waitFor({ timeout: 15000 });
	await sleep(600);

	const dlPromise = page.waitForEvent("download", { timeout: 35000 });
	await page.locator("button:visible", { hasText: /^Xuất PNG$/ }).first().click();
	const dl = await dlPromise;
	await dl.saveAs(destPath);
	const openLinkBtn = page.locator("a:visible", { hasText: /^Mở link$/ }).first();
	await openLinkBtn.waitFor({ timeout: 15000 });
	const shareHref = await openLinkBtn.getAttribute("href");
	await sleep(400);
	return { destPath, shareHref, suggestedName: dl.suggestedFilename() };
}

async function main() {
	const downloadsDir = path.join(RAW_DIR, "downloads-p2");
	fs.mkdirSync(downloadsDir, { recursive: true });
	const cursor = createCursorController();
	const userDataDir = createCleanProfile("prod-p2", downloadsDir);
	const context = await chromium.launchPersistentContext(userDataDir, {
		headless: false,
		channel: "chrome",
		viewport: null,
		acceptDownloads: true,
		downloadsPath: downloadsDir,
		locale: "vi-VN",
		permissions: ["clipboard-read", "clipboard-write"],
		ignoreDefaultArgs: ["--enable-automation", "--no-sandbox"],
		args: [
			`--window-size=${WIN_W},${WIN_H}`,
			`--window-position=${WIN_X},${WIN_Y}`,
			`--app=${BUILDER_URL}`,
			"--hide-scrollbars",
			"--disable-features=Translate,TranslateUI",
			"--disable-translate",
			"--disable-notifications",
			"--no-first-run",
			"--no-default-browser-check",
			"--lang=vi",
		],
	});

	try {
		const page = context.pages()[0];
		await page.waitForLoadState("networkidle").catch(() => {});
		await sleep(2200);
		bringChromeToFront();
		await sleep(300);

		const metrics = await getWindowMetrics(page);
		const ptr = new HumanPointer(page, cursor, metrics);

		// Recreate exact state of Variant A: inut-mascot-A-front.png, die-cut 0.5mm, Móc 8 (móc càng cua)
		await page.locator('input[type="file"]').first().setInputFiles(LOGO_PNG);
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().waitFor({ timeout: 15000 });
		await sleep(900);

		// Set Viền cắt = 0.5 mm
		await page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first().click();
		await sleep(400);
		const borderInput = page.locator('input[type="number"][aria-label="Viền cắt (mm)"]:visible').first();
		await borderInput.fill("0.5");
		await borderInput.press("Enter");
		await sleep(900);

		// Set Khoen = Móc 8
		await page.locator("button:visible", { hasText: /^Khoen$/ }).first().click();
		await sleep(400);
		await page.locator('button[aria-label="Móc 8"]:visible').first().click();
		await sleep(700);

		// Create PA B (so ExportDialog header authentically shows "Xuất ảnh [Phương án A]"!)
		await page.locator('[data-builder-more-button="true"]:visible').first().click();
		await sleep(300);
		await page.locator('li[role="menuitem"]:visible', { hasText: /So sánh A\/B/ }).first().click();
		await sleep(500);
		// Set PA B to Khung có sẵn -> Tròn (so Scene 10 starts from PA B Tròn -> clicks Trái tim!)
		await page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first().click();
		await sleep(350);
		await page.locator("button:visible", { hasText: /Khung có sẵn/ }).first().click();
		await sleep(350);
		await page.locator('button[aria-label="Tròn"]:visible').first().click();
		await sleep(700);

		// Switch back to PA A -> Export real PNG A (die-cut 0.5mm, Móc 8) and keep ExportDialog open!
		await page.locator('[data-variant-slot="A"]:visible').first().click();
		await sleep(800);
		const pngAPath = path.join(OUT_DIR, "INUT-Keychain-v6-A-cat-theo-logo.png");
		const expA = await exportCurrentVariantPng(page, pngAPath);
		console.log("  Exported real PNG A:", expA.destPath, "link:", expA.shareHref);

		// Prepare cursor near Sao chép button for Scene 9
		const copyBtn = page.locator("button:visible", { hasText: /^Sao chép$/ }).first();
		await copyBtn.waitFor({ timeout: 5000 });
		const copyBox = await copyBtn.boundingBox();
		await ptr.jumpTo(copyBox.x - 95, copyBox.y - 38);
		bringChromeToFront();
		await sleep(300);

		// === TAKE 2: Scene 9 (real Sao chép -> Đã chép) + Scene 10 (real Trái tim click!) ===
		console.log("\n=== TAKE 2: Recording Scene 9 (Sao chép link) & Scene 10 (Trái tim) ===");
		const take2File = path.join(RAW_DIR, "v6-take2-scenes9-and-10.mov");
		const take2Events = [];
		const rec2 = startViewportCapture(take2File, metrics, 16);
		const t2Start = performance.now();
		const mark2 = (name, extra = {}) => {
			const sec = Number(((performance.now() - t2Start) / 1000).toFixed(3));
			take2Events.push({ sec, name, ...extra });
			console.log(`  [take2 +${sec.toFixed(2)}s] ${name}`);
		};

		await sleep(900);
		mark2("S9_DIALOG_READY");
		await ptr.clickLocator(copyBtn, { moveMs: 360 });
		mark2("S9_CLICKED_COPY_LINK");
		await page.locator("button:visible", { hasText: /^Đã chép$/ }).first().waitFor({ timeout: 3000 });
		mark2("S9_COPIED_CONFIRMED");
		await sleep(1600);

		// Close ExportDialog, switch to PA B (Khung có sẵn -> Tròn already open!)
		await page.locator('button[aria-label="Đóng"]:visible').first().click();
		await sleep(400);
		await page.locator('[data-variant-slot="B"]:visible').first().click();
		await sleep(600);
		const heartBtn = page.locator('button[aria-label="Trái tim"]:visible').first();
		if (!(await heartBtn.count())) {
			await page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first().click();
			await sleep(350);
			await page.locator("button:visible", { hasText: /Khung có sẵn/ }).first().click();
			await sleep(350);
		}
		await heartBtn.waitFor({ timeout: 5000 });
		const hBox = await heartBtn.boundingBox();
		await ptr.jumpTo(hBox.x + 115, hBox.y - 68);
		await sleep(900);
		mark2("S10_HEART_READY_BEFORE_CLICK");

		await ptr.clickLocator(heartBtn, { moveMs: 340 });
		mark2("S10_CLICKED_HEART");
		await ptr.moveTo(468, 590, 260, 4);
		await sleep(2600);
		mark2("S10_HEART_SETTLED");

		const stop2 = await rec2.stop();
		console.log(`  Take 2 complete: code=${stop2.code} file=${take2File}`);

		// === EXPORT REAL PNG C (Heart + Móc 8, Kèm khoen, 300, Mặt trước) ===
		console.log("\n=== EXPORTING REAL PNG C (Trái tim) ===");
		const pngCPath = path.join(OUT_DIR, "INUT-Keychain-v6-C-trai-tim.png");
		const expC = await exportCurrentVariantPng(page, pngCPath);
		console.log("  Exported real PNG C:", expC.destPath, "link:", expC.shareHref);

		// Save complete manifest merging Take 1 + Take 2 + all 4 real exported PNGs + 3 QA evidence frames
		const manifest = {
			recordedAt: new Date().toISOString(),
			url: BUILDER_URL,
			viewport: { width: 540, height: 960, dpr: 2, physical: "1080x1920", chromeFlags: ["--app", "--hide-scrollbars"] },
			metrics,
			exports: {
				scene2Initial: { destPath: path.join(RAW_DIR, "keychain-scene2-initial.png") },
				variantA: expA,
				variantB: {
					destPath: path.join(OUT_DIR, "INUT-Keychain-v6-B-tron.png"),
					shareHref: "http://127.0.0.1:3001/builder/keychain?design=2ca3269d-0e64-4b93-b404-807eae607975",
				},
				variantC: expC,
			},
			evidenceFrames: {
				chonAnh: path.join(QA_DIR, "evidence-01-chon-anh.png"),
				keoVien: path.join(QA_DIR, "evidence-02-keo-vien.png"),
				soSanhAB: path.join(QA_DIR, "evidence-03-so-sanh-AB.png"),
			},
			takes: {
				take1: {
					file: path.join(RAW_DIR, "v6-take1-scenes4-to-8.mov"),
					events: [
						{ sec: 1.4, name: "S4_EMPTY_READY" },
						{ sec: 1.9, name: "S4_DRAG_ENTER" },
						{ sec: 2.67, name: "S4_DROP_PNG" },
						{ sec: 3.48, name: "S4_MODEL_READY" },
						{ sec: 5.38, name: "S5_START" },
						{ sec: 6.45, name: "S5_KIEU_CAT_OPEN" },
						{ sec: 6.92, name: "S5_SLIDER_DOWN" },
						{ sec: 7.47, name: "S5_SLIDER_MID_DRAG" },
						{ sec: 7.99, name: "S5_SLIDER_UP_05MM" },
						{ sec: 9.95, name: "S5_SETTLED" },
						{ sec: 9.95, name: "S6_START" },
						{ sec: 10.96, name: "S6_KHOEN_OPEN_DAYBI" },
						{ sec: 11.48, name: "S6_RING_ROUND_MOC7" },
						{ sec: 12.89, name: "S6_RING_THIRD_MOC8" },
						{ sec: 14.56, name: "S6_SETTLED" },
						{ sec: 14.56, name: "S7_START" },
						{ sec: 15.44, name: "S7_MORE_OPEN" },
						{ sec: 16.51, name: "S7_VARIANT_B_CREATED" },
						{ sec: 18.24, name: "S7_FRAME_GRID_OPEN" },
						{ sec: 18.71, name: "S7_VARIANT_B_CIRCLE" },
						{ sec: 20.48, name: "S7_SETTLED" },
						{ sec: 20.48, name: "S8_START" },
						{ sec: 21.78, name: "S8_COMPARE_CLICKED" },
						{ sec: 22.37, name: "S8_COMPARE_BOTH_READY" },
						{ sec: 22.8, name: "S8_HIGHLIGHT_A" },
						{ sec: 24.35, name: "S8_HIGHLIGHT_B" },
						{ sec: 26.55, name: "S8_HOLD_END" },
					],
				},
				take2: { file: take2File, region: rec2.region, events: take2Events },
			},
		};
		const manifestPath = path.join(RAW_DIR, "v6-capture-manifest.json");
		fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
		console.log("\n=== V6 PART 2 COMPLETE — MANIFEST SAVED ===", manifestPath);
	} finally {
		cursor.close();
		await context.close();
		fs.rmSync(userDataDir, { recursive: true, force: true });
	}
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
