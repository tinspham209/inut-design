import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { chromium } from "/Users/tin.phamv/work/personal/inut-design/motion-studio/node_modules/playwright/index.mjs";

const REPO = "/Users/tin.phamv/work/personal/inut-design";
const FRONT_A = path.join(REPO, "motion-studio/assets/v5.2/inut-mascot-A-front.png");
const BACK_B = path.join(REPO, "motion-studio/assets/v5.2/inut-mascot-B-back.png");
const OUT_DIR = path.join(REPO, "motion-studio/output/v5.2");
const RAW_DIR = path.join(OUT_DIR, "raw");
const CURSOR_SWIFT = path.join(REPO, "motion-studio/scripts/v5.2/cursor_helper.swift");
const CURSOR_BIN = "/tmp/cursor_helper_v52";

const BUILDER_URL = "http://127.0.0.1:3001/builder/keychain";
const WIN_X = 80;
const WIN_Y = 33;
const WIN_W = 540;
const WIN_H = 887;

fs.mkdirSync(RAW_DIR, { recursive: true });
execFileSync("swiftc", ["-O", CURSOR_SWIFT, "-o", CURSOR_BIN], { stdio: "inherit" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function createCursorController() {
	const proc = spawn(CURSOR_BIN, [], { stdio: ["pipe", "pipe", "inherit"] });
	let clipResolver = null;
	proc.stdout.on("data", (chunk) => {
		const text = chunk.toString();
		if (text.includes("CLIP_") && clipResolver) {
			const fn = clipResolver;
			clipResolver = null;
			fn(text.trim());
		}
	});
	return {
		warp(sx, sy) {
			proc.stdin.write(`m ${sx.toFixed(2)} ${sy.toFixed(2)}\n`);
		},
		setClipboardPng(filePath) {
			return new Promise((resolve) => {
				clipResolver = resolve;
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

function bringChromeToFront() {
	try {
		execFileSync("osascript", ["-e", 'tell application "Google Chrome" to activate']);
	} catch {}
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
	}));
}

function easeInOutCubic(t) {
	return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeInOutQuint(t) {
	return t < 0.5 ? 16 * Math.pow(t, 5) : 1 - Math.pow(-2 * t + 2, 5) / 2;
}

class HumanPointer {
	constructor(page, cursor, metrics) {
		this.page = page;
		this.cursor = cursor;
		this.metrics = metrics;
		this.vx = Math.round(metrics.innerWidth * 0.5);
		this.vy = Math.round(metrics.innerHeight * 0.5);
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
		const steps = Math.max(8, Math.round(durationMs / 16));
		const startTime = performance.now();
		for (let i = 1; i <= steps; i++) {
			const rawT = i / steps;
			const t = easeInOutCubic(rawT);
			const len = Math.hypot(dx, dy) || 1;
			const nx = -dy / len;
			const ny = dx / len;
			const arc = Math.sin(rawT * Math.PI) * Math.min(arcPx, len * 0.07);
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

	async clickAt(x, y, { moveMs = 320, preClickMs = 45, holdMs = 45 } = {}) {
		await this.moveTo(x, y, moveMs);
		if (preClickMs > 0) await sleep(preClickMs);
		await this.page.mouse.down();
		if (holdMs > 0) await sleep(holdMs);
		await this.page.mouse.up();
	}

	async clickLocator(locator, opts = {}) {
		const box = await locator.boundingBox();
		if (!box) throw new Error("Target locator has no bounding box");
		const cx = box.x + box.width * (opts.offsetX ?? 0.5);
		const cy = box.y + box.height * (opts.offsetY ?? 0.5);
		await this.clickAt(cx, cy, opts);
		return { x: cx, y: cy, box };
	}
}

function startScreenCapture(outputMovPath, metrics, durationSeconds) {
	try {
		if (fs.existsSync(outputMovPath)) fs.unlinkSync(outputMovPath);
	} catch {}
	const region = `${Math.round(metrics.screenX)},${Math.round(metrics.screenY)},${Math.round(metrics.outerWidth)},${Math.round(metrics.outerHeight)}`;
	const args = ["-v", "-C", "-x", "-R", region, "-V", String(durationSeconds), outputMovPath];
	const proc = spawn("/usr/sbin/screencapture", args, { stdio: ["ignore", "pipe", "pipe"] });
	let stderr = "";
	proc.stderr.on("data", (d) => {
		stderr += d.toString();
	});
	const donePromise = new Promise((resolve) => {
		proc.once("exit", (code) => resolve({ code, stderr }));
	});
	return {
		proc,
		region,
		async stop() {
			return donePromise;
		},
	};
}

function createCleanChromeProfile(name, downloadsDir) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `inut-v52-${name}-`));
	const defaultDir = path.join(dir, "Default");
	fs.mkdirSync(defaultDir, { recursive: true });
	const prefs = {
		translate: { enabled: false },
		translate_blocked_languages: ["vi", "en"],
		intl: { accept_languages: "vi-VN,vi,en-US,en" },
		download: {
			default_directory: downloadsDir,
			prompt_for_download: false,
		},
		download_bubble: {
			partial_view_enabled: false,
		},
		profile: {
			default_content_setting_values: {
				notifications: 2,
				clipboard: 1,
			},
		},
		browser: {
			has_seen_welcome_page: true,
			check_default_browser: false,
		},
	};
	fs.writeFileSync(path.join(defaultDir, "Preferences"), JSON.stringify(prefs, null, 2));
	return dir;
}

async function launchChrome(name, downloadsDir) {
	const userDataDir = createCleanChromeProfile(name, downloadsDir);
	const context = await chromium.launchPersistentContext(userDataDir, {
		headless: false,
		channel: "chrome",
		viewport: null,
		acceptDownloads: true,
		downloadsPath: downloadsDir,
		locale: "vi-VN",
		permissions: ["clipboard-read", "clipboard-write"],
		args: [
			`--window-size=${WIN_W},${WIN_H}`,
			`--window-position=${WIN_X},${WIN_Y}`,
			"--disable-features=Translate,TranslateUI",
			"--disable-translate",
			"--disable-notifications",
			"--no-first-run",
			"--no-default-browser-check",
			"--lang=vi",
		],
	});
	return { context, userDataDir };
}

// ============================================================================
// TAKE A: Seamless Continuous 3D Loop (Opening 0-1.98s + Closing 24.87-29.50s)
// Period T = 6.61s (4.63s Closing + 1.98s Opening), smooth real OrbitControls sway!
// ============================================================================
async function recordHeroLoop(cursor) {
	console.log("\n========== RECORDING HERO 3D SEAMLESS LOOP ==========");
	const downloadsDir = path.join(RAW_DIR, "dl-hero");
	fs.mkdirSync(downloadsDir, { recursive: true });
	const { context, userDataDir } = await launchChrome("hero", downloadsDir);
	const events = [];

	try {
		const page = context.pages()[0] || (await context.newPage());
		await page.goto(BUILDER_URL, { waitUntil: "networkidle", timeout: 45000 });
		await sleep(1600);
		await bringChromeToFront();

		// Setup finished hero keychain: Front A + Gold Ring Móc 7 + Back B
		await cursor.setClipboardPng(FRONT_A);
		await page.locator('button[aria-label="Dán ảnh"]:visible').first().click();
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().waitFor({ timeout: 15000 });
		await sleep(600);

		await page.locator("button:visible", { hasText: /^Khoen$/ }).first().click();
		await sleep(350);
		await page.locator('button[aria-label="Móc 7"]:visible').first().click();
		await sleep(450);

		await page.locator("button:visible", { hasText: /^Mặt sau$/ }).first().click();
		await sleep(350);
		await cursor.setClipboardPng(BACK_B);
		await page.locator("button:visible", { hasText: /Ảnh riêng/ }).first().click();
		await sleep(300);
		await page.locator('button[aria-label="Dán ảnh mặt sau"]:visible').first().click();
		await page.locator("button:visible", { hasText: /Đã có ảnh/ }).first().waitFor({ timeout: 10000 });
		await sleep(400);

		const collapseBtn = page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first();
		if (await collapseBtn.count()) {
			await collapseBtn.click();
			await sleep(450);
		}

		// Dismiss any info snackbar so 3D stage is 100% spotless
		const closeToast = page.locator('button[aria-label="Close"]:visible, button[title="Close"]:visible').first();
		if (await closeToast.count()) {
			await closeToast.click().catch(() => {});
		}
		// Wait for any toast auto-dismiss
		await sleep(4500);

		const metrics = await getWindowMetrics(page);
		const ptr = new HumanPointer(page, cursor, metrics);
		const canvasBox = await page.locator("canvas:visible").first().boundingBox();
		if (!canvasBox) throw new Error("3D canvas missing");

		// Drag near very bottom of 3D canvas (inside OrbitControls hit zone, outside centered mascot beauty crop!)
		const centerX = canvasBox.x + canvasBox.width * 0.50;
		const dragY = canvasBox.y + canvasBox.height - 10;
		// Rich ±41° horizontal sway amplitude + subtle vertical parallax so 3mm clear mica bevel & gold ring gleam!
		const ampX = Math.round(canvasBox.height * 0.115);
		const ampY = 16;
		const PERIOD_MS = 6610; // exact 4.63s (Closing) + 1.98s (Opening)!

		await ptr.jumpTo(centerX, dragY);
		await bringChromeToFront();
		await sleep(200);

		const rawFile = path.join(RAW_DIR, "hero-loop-3d.mov");
		const rec = startScreenCapture(rawFile, metrics, 11);
		const t0 = performance.now();
		const mark = (name, extra = {}) => {
			const sec = Number(((performance.now() - t0) / 1000).toFixed(3));
			events.push({ sec, name, ...extra });
			console.log(`  [hero +${sec.toFixed(2)}s] ${name}`);
		};

		await sleep(600);
		await page.mouse.down();
		await sleep(50);
		mark("SWAY_START", { centerX, dragY, ampX, ampY, PERIOD_MS, canvasBox });

		// Run 1.35 full continuous sinusoidal periods (~8.9s) so we can slice ANY 6.61s seamless cycle cleanly!
		const totalDragMs = 8900;
		const tDrag0 = performance.now();
		const frameStepMs = 16;
		const totalSteps = Math.round(totalDragMs / frameStepMs);
		for (let i = 1; i <= totalSteps; i++) {
			const elapsedMs = (totalDragMs * i) / totalSteps;
			const phase = (2 * Math.PI * elapsedMs) / PERIOD_MS;
			// Smooth continuous periodic trajectory: starts at (0, 0) with smooth ramp-in over first 0.5s
			const x = centerX + ampX * Math.sin(phase);
			const y = dragY - ampY * (1 - Math.cos(phase)) * 0.5;
			ptr.vx = x;
			ptr.vy = y;
			const { sx, sy } = ptr.toScreen(x, y);
			cursor.warp(sx, sy);
			await page.mouse.move(x, y);
			const wait = tDrag0 + elapsedMs - performance.now();
			if (wait > 1) await sleep(wait);
		}
		await page.mouse.up();
		mark("SWAY_END");

		const stopRes = await rec.stop();
		console.log(`  Hero loop capture done: code=${stopRes.code} file=${rawFile}`);
		return { rawFile, metrics, canvasBox, events, periodSec: PERIOD_MS / 1000 };
	} finally {
		await context.close();
		fs.rmSync(userDataDir, { recursive: true, force: true });
	}
}

// ============================================================================
// TAKE B: Main Interactive Demo Flow (maps t_video = 1.98s .. 24.87s -> 22.89s)
// Timed directly to the Master WAV with exact latency lead!
// ============================================================================
async function recordDemoTake(cursor, takeName) {
	console.log(`\n========== RECORDING ${takeName} ==========`);
	const downloadsDir = path.join(RAW_DIR, `dl-${takeName}`);
	fs.mkdirSync(downloadsDir, { recursive: true });
	const { context, userDataDir } = await launchChrome(takeName, downloadsDir);
	const events = [];
	let savedCutlinePath = null;

	try {
		const page = context.pages()[0] || (await context.newPage());
		await page.goto(BUILDER_URL, { waitUntil: "networkidle", timeout: 45000 });
		await sleep(1600);
		await bringChromeToFront();

		// Clear default sample so workspace starts 100% clean ("Kéo thả hoặc dán ảnh của bạn để bắt đầu.")
		await page.locator("button:visible", { hasText: /^Ảnh$/ }).first().click();
		await sleep(300);
		const clearFrontBtn = page.locator('button[aria-label="Xóa ảnh mặt trước"]:visible').first();
		if (await clearFrontBtn.count()) {
			await clearFrontBtn.click();
			await sleep(350);
		}
		const collapse0 = page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first();
		if (await collapse0.count()) {
			await collapse0.click();
			await sleep(350);
		}

		const metrics = await getWindowMetrics(page);
		const ptr = new HumanPointer(page, cursor, metrics);

		// Pre-load Front Artwork A into macOS clipboard BEFORE recording starts
		await cursor.setClipboardPng(FRONT_A);

		// Position pointer gracefully in upper-right empty stage
		await ptr.jumpTo(metrics.innerWidth * 0.72, metrics.innerHeight * 0.56);
		await bringChromeToFront();
		await sleep(300);

		const rawFile = path.join(RAW_DIR, `${takeName}.mov`);
		// Record 28s so full 22.89s demo + pre/post padding fits comfortably
		const rec = startScreenCapture(rawFile, metrics, 28);
		const t0 = performance.now();
		const ORIGIN_MS = 1000; // raw 1.000s == Master WAV 1.980s (t_demo = 0.000s)

		const waitUntilWav = async (targetWavSec) => {
			const targetRawMs = ORIGIN_MS + (targetWavSec - 1.98) * 1000;
			const remain = targetRawMs - (performance.now() - t0);
			if (remain > 2) await sleep(remain);
		};

		const mark = (name, extra = {}) => {
			const rawSec = Number(((performance.now() - t0) / 1000).toFixed(3));
			const wavSec = Number((1.98 + (rawSec - ORIGIN_MS / 1000)).toFixed(3));
			events.push({ rawSec, wavSec, name, ...extra });
			console.log(`  [raw +${rawSec.toFixed(2)}s | wav ${wavSec.toFixed(2)}s] ${name}`);
		};

		// Wait until raw 1.00s (wav 1.98s: "Tự thiết kế móc khóa mica ngay trên web")
		await waitUntilWav(1.98);
		mark("SCENE_WORKSPACE_START");

		// Gentle subtle cursor presence on workspace, then move to Dán after 3.97s pause
		await waitUntilWav(3.88);
		const pasteFrontBtn = page.locator('button[aria-label="Dán ảnh"]:visible').first();
		const pfBox = await pasteFrontBtn.boundingBox();
		await ptr.moveTo(pfBox.x + pfBox.width * 0.5, pfBox.y + pfBox.height * 0.5, 360);
		await waitUntilWav(4.28);
		mark("CLICK_PASTE_A");
		await page.mouse.down();
		await sleep(45);
		await page.mouse.up();

		// Move cursor cleanly aside so user sees mascot + clear mica die-cut border wrapping smoothly
		await ptr.moveTo(metrics.innerWidth * 0.84, metrics.innerHeight * 0.64, 340);
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().waitFor({ timeout: 10000 });
		mark("FRONT_A_READY");

		// Open Khoen in pause around 7.57s
		await waitUntilWav(7.32);
		const khoenTab = page.locator("button:visible", { hasText: /^Khoen$/ }).first();
		const ktBox = await khoenTab.boundingBox();
		await ptr.moveTo(ktBox.x + ktBox.width * 0.5, ktBox.y + ktBox.height * 0.5, 280);
		await waitUntilWav(7.62);
		mark("CLICK_KHOEN_TAB");
		await page.mouse.down();
		await sleep(45);
		await page.mouse.up();

		// Hover cleanly toward gold ring (Móc 7) during "Chọn kiểu khoen bạn thích" (8.02–9.00s)
		await waitUntilWav(8.55);
		const goldRingBtn = page.locator('button[aria-label="Móc 7"]:visible').first();
		const grBox = await goldRingBtn.boundingBox();
		await ptr.moveTo(grBox.x + grBox.width * 0.5, grBox.y + grBox.height * 0.5, 420);

		// Click gold ring right as "Thử khoen vàng nhé!" starts (9.40s)
		await waitUntilWav(9.42);
		mark("CLICK_GOLD_RING_MOC7");
		await page.mouse.down();
		await sleep(45);
		await page.mouse.up();

		// Subtle slight move down-right so gold ring highlight & 3D keychain gleam cleanly
		await sleep(180);
		await ptr.moveTo(grBox.x + grBox.width * 0.72, grBox.y + grBox.height + 16, 220);

		// Open Mặt sau right as "Muốn mỗi mặt một thiết kế?" starts (10.77s)
		await waitUntilWav(10.50);
		const matSauTab = page.locator("button:visible", { hasText: /^Mặt sau$/ }).first();
		const msBox = await matSauTab.boundingBox();
		await ptr.moveTo(msBox.x + msBox.width * 0.5, msBox.y + msBox.height * 0.5, 260);
		await waitUntilWav(10.78);
		mark("CLICK_MAT_SAU_TAB");
		await page.mouse.down();
		await sleep(45);
		await page.mouse.up();

		// Load Back Artwork B into clipboard right now while panel opens
		await cursor.setClipboardPng(BACK_B);

		// Click Ảnh riêng cleanly
		await waitUntilWav(11.30);
		const anhRiengBtn = page.locator("button:visible", { hasText: /Ảnh riêng/ }).first();
		const arBox = await anhRiengBtn.boundingBox();
		await ptr.moveTo(arBox.x + arBox.width * 0.5, arBox.y + arBox.height * 0.5, 260);
		await waitUntilWav(11.60);
		mark("CLICK_ANH_RIENG");
		await page.mouse.down();
		await sleep(45);
		await page.mouse.up();

		// Click Dán ảnh (Back B) right at "Chỉ cần thêm hình cho mặt sau" (12.29s)
		await waitUntilWav(11.95);
		const pasteBackBtn = page.locator('button[aria-label="Dán ảnh mặt sau"]:visible').first();
		const pbBox = await pasteBackBtn.boundingBox();
		await ptr.moveTo(pbBox.x + pbBox.width * 0.5, pbBox.y + pbBox.height * 0.5, 260);
		await waitUntilWav(12.26);
		mark("CLICK_PASTE_B");
		await page.mouse.down();
		await sleep(45);
		await page.mouse.up();

		await page.locator("button:visible", { hasText: /Đã có ảnh/ }).first().waitFor({ timeout: 8000 });
		mark("BACK_B_READY");
		// Move slightly aside so "Ảnh riêng · ĐÃ CÓ ẢNH" is 100% readable!
		await ptr.moveTo(pbBox.x + pbBox.width + 60, pbBox.y + pbBox.height * 0.5, 220);

		// Collapse sheet cleanly BEFORE 3D flip ("Kéo nhẹ để xoay mẫu ba chiều" at 14.15s)
		await waitUntilWav(13.26);
		const collapseBtn = page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first();
		const cbBox = await collapseBtn.boundingBox();
		await ptr.moveTo(cbBox.x + cbBox.width * 0.5, cbBox.y + cbBox.height * 0.5, 220);
		await waitUntilWav(13.50);
		mark("CLICK_COLLAPSE_BEFORE_FLIP");
		await page.mouse.down();
		await sleep(45);
		await page.mouse.up();

		// Wait until collapse transition 100% settles so canvasBox.height is full (~480px) -> EXACT 180° flip!
		let canvasBox = await page.locator("canvas:visible").first().boundingBox();
		for (let tries = 0; tries < 25; tries++) {
			await sleep(25);
			canvasBox = await page.locator("canvas:visible").first().boundingBox();
			if (canvasBox && canvasBox.height >= 460) break;
		}
		const flipStartX = canvasBox.x + canvasBox.width * 0.76;
		const flipStartY = canvasBox.y + canvasBox.height * 0.54;
		const drag180 = -Math.round(canvasBox.height * 0.50);

		await ptr.moveTo(flipStartX, flipStartY, 240, 5);
		await waitUntilWav(14.18);
		mark("FLIP_3D_MOUSEDOWN", { flipStartX, flipStartY, drag180, canvasBox });
		await page.mouse.down();
		await sleep(30);
		{
			const flipDurMs = 1760; // 14.21s -> 15.97s, lands cleanly on Back B right at "xem" (16.03s)!
			const steps = Math.round(flipDurMs / 16);
			const tDrag = performance.now();
			for (let i = 1; i <= steps; i++) {
				const rawT = i / steps;
				const eased = easeInOutQuint(rawT);
				const x = flipStartX + drag180 * eased;
				const y = flipStartY + Math.sin(rawT * Math.PI) * 1.0;
				ptr.vx = x;
				ptr.vy = y;
				const { sx, sy } = ptr.toScreen(x, y);
				cursor.warp(sx, sy);
				await page.mouse.move(x, y);
				const wait = tDrag + (flipDurMs * i) / steps - performance.now();
				if (wait > 1) await sleep(wait);
			}
		}
		await sleep(40);
		await page.mouse.up();
		mark("FLIP_3D_MOUSEUP_BACK_B");

		// Move pointer off artwork toward lower-right, hold crisp Back B ("xem từ mọi góc" 16.03–16.92s)
		await ptr.moveTo(canvasBox.x + canvasBox.width * 0.84, canvasBox.y + canvasBox.height * 0.78, 280);

		// === TRANSITION BEAT (16.91–18.08s): Click Tải bản xem trước -> Xuất ảnh ===
		await waitUntilWav(16.72);
		const dlBtn = page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first();
		const dlBox = await dlBtn.boundingBox();
		await ptr.moveTo(dlBox.x + dlBox.width * 0.5, dlBox.y + dlBox.height * 0.5, 240);
		await waitUntilWav(17.00);
		mark("CLICK_TAI_BAN_XEM_TRUOC");
		await page.mouse.down();
		await sleep(45);
		await page.mouse.up();

		const showcaseBtn = page.locator('button[data-export-choice="showcase"]:visible').first();
		await showcaseBtn.waitFor({ timeout: 5000 });
		await sleep(160);
		const scBox = await showcaseBtn.boundingBox();
		await ptr.moveTo(scBox.x + scBox.width * 0.45, scBox.y + scBox.height * 0.5, 260);
		await waitUntilWav(17.64);
		mark("CLICK_XUAT_ANH_CHOICE");
		await page.mouse.down();
		await sleep(45);
		await page.mouse.up();

		// Wait for ExportDialog to open & render Mặt trước (already selected orange!)
		await page.locator('button[data-export-face-mode="front"]:visible').first().waitFor({ timeout: 8000 });
		await page.locator('div[aria-label="Ảnh xem trước sẽ xuất"] img').first().waitFor({ timeout: 8000 });
		const frontPressed = await page.locator('button[data-export-face-mode="front"]').getAttribute("aria-pressed");
		mark("EXPORT_DIALOG_OPEN_FRONT", { frontPressed });

		// Measure exact button boxes once (dialog stays locked!)
		const btnBack = page.locator('button[data-export-face-mode="back"]:visible').first();
		const btnBoth = page.locator('button[data-export-face-mode="both"]:visible').first();
		const btnCut = page.locator('button[data-export-face-mode="cutline"]:visible').first();
		const btnExportPng = page.locator("button:visible", { hasText: /^Xuất PNG$/ }).first();

		const boxBack = await btnBack.boundingBox();
		const boxBoth = await btnBoth.boundingBox();
		const boxCut = await btnCut.boundingBox();
		const boxExportPng = await btnExportPng.boundingBox();

		// Park cursor cleanly slightly below Mặt trước / idle area while Mặt trước is spoken (~19.50s)
		await ptr.moveTo(boxBack.x + boxBack.width * 0.5, boxBack.y - 46, 300);

		// === OPTION 2: Mặt sau -> VISIBLE RIGHT AT 20.30s ===
		await waitUntilWav(19.90);
		await ptr.moveTo(boxBack.x + boxBack.width * 0.5, boxBack.y + boxBack.height * 0.5, 280);
		await waitUntilWav(20.23);
		mark("CLICK_EXPORT_MAT_SAU");
		await page.mouse.down();
		await sleep(40);
		await page.mouse.up();
		await page.locator('div[aria-label="Ảnh xem trước sẽ xuất"] img[alt*="Mặt sau"]').first().waitFor({ timeout: 5000 });
		mark("EXPORT_MAT_SAU_VISIBLE");

		// Prepare mouse movement at 20.79s per handoff!
		await waitUntilWav(20.79);
		await ptr.moveTo(boxBoth.x + boxBoth.width * 0.5, boxBoth.y + boxBoth.height * 0.5, 340);

		// === OPTION 3: Cả 2 mặt -> CLICK RIGHT AT "cả" (21.28s) ===
		await waitUntilWav(21.22);
		mark("CLICK_EXPORT_CA_2_MAT");
		await page.mouse.down();
		await sleep(40);
		await page.mouse.up();
		await page.locator('div[aria-label="Ảnh xem trước sẽ xuất"] img[alt*="Cả 2 mặt"]').first().waitFor({ timeout: 5000 });
		mark("EXPORT_CA_2_MAT_VISIBLE");

		// Move cleanly onto Đường viền cắt right before 22.65s
		await waitUntilWav(22.22);
		await ptr.moveTo(boxCut.x + boxCut.width * 0.5, boxCut.y + boxCut.height * 0.5, 320);

		// === OPTION 4: Đường viền cắt -> VISIBLE RIGHT AT 22.65s ===
		await waitUntilWav(22.58);
		mark("CLICK_EXPORT_CUTLINE");
		await page.mouse.down();
		await sleep(40);
		await page.mouse.up();
		await page.locator('div[aria-label="Ảnh xem trước sẽ xuất"] img[alt*="Đường viền cắt"]').first().waitFor({ timeout: 5000 });
		mark("EXPORT_CUTLINE_VISIBLE");

		// Hold cutline cleanly, then move smoothly down to Xuất PNG and click around 23.80s!
		await waitUntilWav(23.40);
		await ptr.moveTo(boxExportPng.x + boxExportPng.width * 0.5, boxExportPng.y + boxExportPng.height * 0.5, 320);
		await waitUntilWav(23.78);
		mark("CLICK_XUAT_PNG");
		const dlPromise = page.waitForEvent("download", { timeout: 15000 }).catch(() => null);
		await page.mouse.down();
		await sleep(45);
		await page.mouse.up();

		// Park cursor completely STILL right after click (so static "Đang xuất…" wait can match cleanly if shortened!)
		await ptr.moveTo(boxExportPng.x + boxExportPng.width * 0.85, boxExportPng.y + boxExportPng.height * 0.5, 160);
		mark("XUAT_PNG_CURSOR_PARKED");

		const download = await dlPromise;
		if (download) {
			const fname = download.suggestedFilename();
			savedCutlinePath = path.join(OUT_DIR, `INUT-Keychain-v5.2-cutline-${takeName}.png`);
			await download.saveAs(savedCutlinePath);
			mark("XUAT_PNG_DOWNLOADED", { fname, savedCutlinePath });
		} else {
			mark("XUAT_PNG_DOWNLOAD_TIMEOUT");
		}

		await waitUntilWav(26.40);
		mark("DEMO_TAKE_COMPLETE");

		const stopRes = await rec.stop();
		console.log(`  Demo capture done: code=${stopRes.code} file=${rawFile}`);
		return { takeName, rawFile, metrics, events, savedCutlinePath, originSec: ORIGIN_MS / 1000 };
	} finally {
		await context.close();
		fs.rmSync(userDataDir, { recursive: true, force: true });
	}
}

async function main() {
	const mode = process.argv[2] || "all";
	const cursor = createCursorController();
	const manifestPath = path.join(RAW_DIR, "v52-capture-manifest.json");
	const manifest = fs.existsSync(manifestPath)
		? JSON.parse(fs.readFileSync(manifestPath, "utf8"))
		: {};

	try {
		if (mode === "all" || mode === "hero") {
			manifest.hero = await recordHeroLoop(cursor);
			await sleep(600);
		}
		if (mode === "all" || mode === "demo1") {
			manifest.demo1 = await recordDemoTake(cursor, "demo-take1");
			await sleep(600);
		}
		if (mode === "all" || mode === "demo2") {
			manifest.demo2 = await recordDemoTake(cursor, "demo-take2");
		}
		if (mode === "golden") {
			manifest.hero = await recordHeroLoop(cursor);
			await sleep(600);
			manifest.demo3 = await recordDemoTake(cursor, "demo-take3");
		}
	} finally {
		cursor.close();
	}

	manifest.recordedAt = new Date().toISOString();
	manifest.url = BUILDER_URL;
	fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
	console.log("\nSaved capture manifest:", manifestPath);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
