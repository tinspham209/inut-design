import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { chromium } from "/Users/tin.phamv/work/personal/inut-design/motion-studio/node_modules/playwright/index.mjs";

const REPO = "/Users/tin.phamv/work/personal/inut-design";
const HANDOFF_DIR = path.join(REPO, "motion-studio/assets/v7.1-handoff");
const FRONT_IMG = path.join(HANDOFF_DIR, "anngonnguky1.webp");
const BACK_IMG = path.join(HANDOFF_DIR, "anngonnguky2.webp");
const OUT_DIR = path.join(REPO, "motion-studio/output/v7.1");
const RAW_DIR = path.join(OUT_DIR, "raw");
const QA_DIR = path.join(OUT_DIR, "qa");
const CURSOR_SWIFT = path.join(REPO, "motion-studio/scripts/v6/cursor_helper_v6.swift");
const CURSOR_BIN = "/tmp/cursor_helper_v6";

const BUILDER_URL = "http://127.0.0.1:3001/builder/keychain";

const ORIENTATION = process.argv[2] === "horizontal" ? "horizontal" : "vertical";
// Display 3 (DELL P2421D, 2048x1152 @ 2x Retina at CG (-160, -1152))
const WIN_X = 120;
const WIN_Y = -1100;
const VIEW_W = ORIENTATION === "horizontal" ? 960 : 540;
const VIEW_H = ORIENTATION === "horizontal" ? 760 : 960;
const WIN_W = VIEW_W;
const WIN_H = VIEW_H + 32; // macOS --app title bar

fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(QA_DIR, { recursive: true });
if (!fs.existsSync(CURSOR_BIN)) {
	execFileSync("swiftc", ["-O", CURSOR_SWIFT, "-o", CURSOR_BIN], { stdio: "inherit" });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeInOutSine = (t) => 0.5 * (1 - Math.cos(Math.PI * t));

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

async function getWindowMetrics(page) {
	return page.evaluate(() => {
		const se = document.scrollingElement || document.documentElement;
		return {
			screenX: window.screenX,
			screenY: window.screenY,
			outerWidth: window.outerWidth,
			outerHeight: window.outerHeight,
			innerWidth: window.innerWidth,
			innerHeight: window.innerHeight,
			dpr: window.devicePixelRatio,
			chromeTop: window.outerHeight - window.innerHeight,
			scrollWidth: se.scrollWidth,
			clientWidth: se.clientWidth,
			scrollHeight: se.scrollHeight,
			clientHeight: se.clientHeight,
			scrollLeft: se.scrollLeft,
			scrollTop: se.scrollTop,
		};
	});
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
	async moveTo(targetX, targetY, durationMs = 360, arcPx = 7) {
		const startX = this.vx;
		const startY = this.vy;
		const dx = targetX - startX;
		const dy = targetY - startY;
		const steps = Math.max(12, Math.round(durationMs / 16));
		const t0 = performance.now();
		for (let i = 1; i <= steps; i++) {
			const rawT = i / steps;
			const t = easeInOutCubic(rawT);
			const len = Math.hypot(dx, dy) || 1;
			const nx = -dy / len;
			const ny = dx / len;
			const arc = Math.sin(rawT * Math.PI) * Math.min(arcPx, len * 0.05);
			const x = startX + dx * t + nx * arc;
			const y = startY + dy * t + ny * arc;
			this.vx = x;
			this.vy = y;
			const { sx, sy } = this.toScreen(x, y);
			this.cursor.warp(sx, sy);
			await this.page.mouse.move(x, y);
			const wait = t0 + (durationMs * i) / steps - performance.now();
			if (wait > 1) await sleep(wait);
		}
	}
	async dragLinear(targetX, targetY, durationMs, easingFn = easeInOutSine, onProgress = null) {
		const startX = this.vx;
		const startY = this.vy;
		const dx = targetX - startX;
		const dy = targetY - startY;
		// 60Hz drag steps so 30fps capture gets butter-smooth motion every single frame!
		const steps = Math.max(20, Math.round(durationMs / 16.6667));
		await this.page.mouse.down();
		await sleep(24);
		const t0 = performance.now();
		for (let i = 1; i <= steps; i++) {
			const u = i / steps;
			const e = easingFn(u);
			const x = startX + dx * e;
			const y = startY + dy * e;
			this.vx = x;
			this.vy = y;
			const { sx, sy } = this.toScreen(x, y);
			this.cursor.warp(sx, sy);
			await this.page.mouse.move(x, y);
			if (onProgress) onProgress(u, e, i, steps);
			const wait = t0 + (durationMs * i) / steps - performance.now();
			if (wait > 1) await sleep(wait);
		}
		await sleep(24);
		await this.page.mouse.up();
	}
	async clickAt(x, y, { moveMs = 340, preClickMs = 45, holdMs = 50 } = {}) {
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

function capturePng(metrics, outPath) {
	const vx = Math.round(metrics.screenX);
	const vy = Math.round(metrics.screenY + metrics.chromeTop);
	const vw = Math.round(metrics.innerWidth);
	const vh = Math.round(metrics.innerHeight);
	execFileSync("/usr/sbin/screencapture", ["-x", "-C", "-R", `${vx},${vy},${vw},${vh}`, outPath]);
}

function createCleanProfile(name, downloadsDir) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `inut-v71-${name}-`));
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

async function dispatchDropOnSelector(page, selector, filePath, mime = "image/webp") {
	const b64 = fs.readFileSync(filePath).toString("base64");
	const name = path.basename(filePath);
	await page.evaluate(
		({ sel, b64Data, fileName, mimeType }) => {
			const el = document.querySelector(sel);
			if (!el) throw new Error(`Drop target not found: ${sel}`);
			const bin = atob(b64Data);
			const bytes = new Uint8Array(bin.length);
			for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
			const file = new File([bytes], fileName, { type: mimeType });
			const dt = new DataTransfer();
			dt.items.add(file);
			el.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
		},
		{ sel: selector, b64Data: b64, fileName: name, mimeType: mime }
	);
}

async function dispatchDragOverOnSelector(page, selector) {
	await page.evaluate((sel) => {
		const el = document.querySelector(sel);
		if (!el) return;
		const dt = new DataTransfer();
		el.dispatchEvent(new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: dt }));
		el.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt }));
	}, selector);
}

async function dispatchDropOnBackDropzone(page, filePath) {
	const b64 = fs.readFileSync(filePath).toString("base64");
	const name = path.basename(filePath);
	await page.evaluate(
		({ b64Data, fileName }) => {
			const inputs = [...document.querySelectorAll('input[aria-label="Tải ảnh mặt sau"]')];
			const visibleInput = inputs.find((inp) => {
				const lbl = inp.closest("label");
				if (!lbl) return false;
				const r = lbl.getBoundingClientRect();
				return r.width > 0 && r.height > 0;
			}) || inputs[0];
			const dropzone = visibleInput?.closest("label")?.parentElement?.parentElement;
			if (!dropzone) throw new Error("Back dropzone not found");
			const bin = atob(b64Data);
			const bytes = new Uint8Array(bin.length);
			for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
			const file = new File([bytes], fileName, { type: "image/webp" });
			const dt = new DataTransfer();
			dt.items.add(file);
			dropzone.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
		},
		{ b64Data: b64, fileName: name }
	);
}

async function dispatchDragOverOnBackDropzone(page) {
	await page.evaluate(() => {
		const inputs = [...document.querySelectorAll('input[aria-label="Tải ảnh mặt sau"]')];
		const visibleInput = inputs.find((inp) => {
			const lbl = inp.closest("label");
			if (!lbl) return false;
			const r = lbl.getBoundingClientRect();
			return r.width > 0 && r.height > 0;
		}) || inputs[0];
		const dropzone = visibleInput?.closest("label")?.parentElement?.parentElement;
		if (!dropzone) return;
		const dt = new DataTransfer();
		dropzone.dispatchEvent(new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: dt }));
		dropzone.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt }));
	});
}

async function main() {
	const tag = ORIENTATION === "horizontal" ? "horiz" : "vert";
	const downloadsDir = path.join(RAW_DIR, `downloads-${tag}`);
	fs.mkdirSync(downloadsDir, { recursive: true });
	const cursor = createCursorController();
	const userDataDir = createCleanProfile(tag, downloadsDir);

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

	const manifest = {
		orientation: ORIENTATION,
		recordedAt: new Date().toISOString(),
		url: BUILDER_URL,
		viewport: { width: VIEW_W, height: VIEW_H, dpr: 2, physical: `${VIEW_W * 2}x${VIEW_H * 2}` },
		takes: {},
		exports: {},
	};

	try {
		const page = context.pages()[0];
		await page.waitForLoadState("networkidle").catch(() => {});
		await sleep(2400);
		bringChromeToFront();
		await sleep(300);

		const metrics = await getWindowMetrics(page);
		console.log(`[${tag}] Locked viewport metrics:`, JSON.stringify(metrics));
		if (metrics.innerWidth !== VIEW_W || metrics.innerHeight !== VIEW_H) {
			throw new Error(`Viewport mismatch: got ${metrics.innerWidth}x${metrics.innerHeight}, expected ${VIEW_W}x${VIEW_H}`);
		}
		manifest.metrics = metrics;
		const ptr = new HumanPointer(page, cursor, metrics);

		// =========================================================================
		// PRE-WARM & SETUP FOR TAKE A (Scene 1 Hook: Finished Front + Oblique Tilt!)
		// Also warms WebGL shaders, Móc 7 3D hardware mesh, and both artwork textures
		// so Take B has ZERO cold-start WebGL blanking!
		// =========================================================================
		console.log(`\n=== [${tag}] PRE-WARM & SETUP FINISHED STATE FOR TAKE A (Scene 1) ===`);
		await page.locator('input[type="file"]').first().setInputFiles(FRONT_IMG);
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().waitFor({ timeout: 20000 });
		await sleep(1200);

		// Thin border 0.5mm
		await page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first().click();
		await sleep(400);
		const bInp = page.locator('input[type="number"][aria-label="Viền cắt (mm)"]:visible').first();
		await bInp.fill("0.5");
		await bInp.press("Enter");
		await sleep(1000);

		// Switch to Móc 7 (warms 3D gold ring mesh in memory/cache!)
		await page.locator("button:visible", { hasText: /^Khoen$/ }).first().click();
		await sleep(400);
		await page.locator('button[aria-label="Móc 7"]:visible').first().click();
		await sleep(1100);

		// Upload back artwork (anngonnguky2.webp) via Ảnh riêng
		await page.locator("button:visible", { hasText: /^Mặt sau$/ }).first().click();
		await sleep(400);
		await page.locator("button:visible", { hasText: /Ảnh riêng/ }).first().click();
		await sleep(300);
		await page.locator('input[aria-label="Tải ảnh mặt sau"]').first().setInputFiles(BACK_IMG);
		await sleep(1400);

		// Collapse mobile sheet on vertical (on horizontal keep clean desktop view OR Ảnh tab!)
		if (ORIENTATION === "vertical") {
			const colBtn = page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first();
			if (await colBtn.count()) {
				await colBtn.click();
				await sleep(500);
			}
		} else {
			await page.locator("button:visible", { hasText: /^Ảnh$/ }).first().click();
			await sleep(400);
		}
		// Ensure exact Front camera preset
		await page.locator('button[aria-label="Góc nhìn mặt trước"]:visible').first().click();
		await sleep(800);

		const canvasBoxA = await page.locator("canvas").first().boundingBox();
		const drag180A = canvasBoxA.height / 2;
		const tiltPx = drag180A * 0.30; // ~54 deg oblique tilt — clearly tilts toward edge, ZERO back reveal!
		const startXA = canvasBoxA.x + canvasBoxA.width * 0.72;
		const startYA = canvasBoxA.y + canvasBoxA.height * 0.52;
		await ptr.jumpTo(startXA + 65, startYA + 55);
		bringChromeToFront();
		await sleep(300);

		// =========================================================================
		// TAKE A: Scene 1 (Finished Front -> gentle oblique tilt ~54° -> stop before back!)
		// =========================================================================
		console.log(`\n=== [${tag}] TAKE A: Scene 1 Hook (tilt=${tiltPx.toFixed(1)}px = ~54°) ===`);
		const takeAFile = path.join(RAW_DIR, `v71-${tag}-takeA-scene1.mov`);
		const eventsA = [];
		const recA = startViewportCapture(takeAFile, metrics, 7);
		const tA0 = performance.now();
		const markA = (name, extra = {}) => {
			const sec = Number(((performance.now() - tA0) / 1000).toFixed(3));
			eventsA.push({ sec, name, ...extra });
			console.log(`  [${tag} takeA +${sec.toFixed(2)}s] ${name}`);
		};

		await sleep(1700);
		markA("S1_FRONT_HOLD_READY");
		await ptr.moveTo(startXA, startYA, 320, 4);
		markA("S1_TILT_START");
		await ptr.dragLinear(startXA - tiltPx, startYA + 8, 1050, easeInOutSine);
		markA("S1_TILT_STOP_BEFORE_BACK");
		await ptr.moveTo(startXA - tiltPx + 30, startYA + 65, 250, 3);
		await sleep(1900);
		markA("S1_END");

		const stopA = await recA.stop();
		console.log(`  [${tag}] Take A done: code=${stopA.code}`);
		manifest.takes.takeA = { file: takeAFile, canvasBox: canvasBoxA, tiltPx, events: eventsA };

		// =========================================================================
		// TAKE C RIGHT NOW! (Scene 7 & 8: ONE CONTINUOUS 180° SPIN!)
		// We ALREADY have the exact finished keychain loaded (0.5mm + Móc 7 + backCustom)!
		// =========================================================================
		console.log(`\n=== [${tag}] TAKE C: Scenes 7 & 8 Hero 180° Continuous Spin ===`);
		await page.locator('button[aria-label="Góc nhìn mặt trước"]:visible').first().click();
		await sleep(600);

		// On horizontal, click real Toàn màn hình button so 3D stage is centered and HUGE!
		if (ORIENTATION === "horizontal") {
			await page.locator('button[aria-label="Toàn màn hình"]:visible').first().click();
			await sleep(800);
		}

		const canvasBoxC = await page.locator("canvas").first().boundingBox();
		const drag180C = canvasBoxC.height / 2; // Mathematically exact 180.0 deg in Three.js OrbitControls!
		const spinStartX = canvasBoxC.x + canvasBoxC.width * 0.5 + drag180C * 0.52;
		const spinEndX = spinStartX - drag180C;
		const spinY = canvasBoxC.y + canvasBoxC.height * 0.54;
		console.log(`  [${tag}] Spin canvasBox=${JSON.stringify(canvasBoxC)} | exact 180° drag=${drag180C.toFixed(2)}px (${spinStartX.toFixed(1)} -> ${spinEndX.toFixed(1)})`);

		await ptr.jumpTo(spinStartX, spinY);
		bringChromeToFront();
		await sleep(350);

		const takeCFile = path.join(RAW_DIR, `v71-${tag}-takeC-scenes7-8-spin.mov`);
		const eventsC = [];
		const recC = startViewportCapture(takeCFile, metrics, 9);
		const tC0 = performance.now();
		const markC = (name, extra = {}) => {
			const sec = Number(((performance.now() - tC0) / 1000).toFixed(3));
			eventsC.push({ sec, name, ...extra });
			console.log(`  [${tag} takeC +${sec.toFixed(2)}s] ${name}`);
		};

		await sleep(1400);
		markC("S7_SPIN_START");
		let markedEdge = false;
		let markedReveal = false;
		// Exact 2020ms smooth sine spin:
		//  - u=0.50 (90° mica edge) at +1.01s from spin start -> aligns with 16.60s!
		//  - u=0.693 (~141°, back readable!) at +1.40s from spin start -> aligns with EXACT 17.00s (f=510)!
		//  - u=1.00 (180.0° dead straight-on stop!) at +2.02s from spin start -> aligns with 17.62s (before "tô mì")!
		await ptr.dragLinear(spinEndX, spinY, 2020, easeInOutSine, (u) => {
			if (!markedEdge && u >= 0.5) {
				markedEdge = true;
				markC("S7_MICA_EDGE_90DEG");
			}
			if (!markedReveal && u >= 0.693) {
				markedReveal = true;
				markC("S8_BACK_REVEAL_1700_SYNC");
			}
		});
		markC("S8_STRAIGHT_ON_STOP_180DEG");
		// Gently drift cursor off to lower-right corner away from keychain, then hold ROCK-STEADY for 3.6s!
		await ptr.moveTo(canvasBoxC.x + canvasBoxC.width - 42, canvasBoxC.y + canvasBoxC.height - 46, 300, 4);
		await sleep(3600);
		markC("S8_HOLD_END");

		const stopC = await recC.stop();
		console.log(`  [${tag}] Take C done: code=${stopC.code}`);
		manifest.takes.takeC = { file: takeCFile, canvasBox: canvasBoxC, drag180Px: drag180C, events: eventsC };

		// Exit fullscreen on horizontal before Take D
		if (ORIENTATION === "horizontal") {
			await page.locator('button[aria-label="Thoát toàn màn hình"]:visible').first().click();
			await sleep(600);
		}

		// =========================================================================
		// TAKE D: Scene 9 (Xuất ảnh already open -> click Cả 2 mặt -> click Xuất PNG!)
		// + Save the official REAL exported dual-face PNG!
		// =========================================================================
		console.log(`\n=== [${tag}] TAKE D: Scene 9 Export Cả 2 mặt -> Xuất PNG ===`);
		await page.locator('button[aria-label="Góc nhìn mặt trước"]:visible').first().click();
		await sleep(500);
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().click();
		await sleep(350);
		const showcaseChoice = page.locator('button[data-export-choice="showcase"]:visible').first();
		if (await showcaseChoice.count()) {
			await showcaseChoice.click();
		}
		await page.locator("button:visible", { hasText: /^Xuất PNG$/ }).first().waitFor({ timeout: 15000 });
		// Ensure Mặt trước + Kèm khoen + 300 ready before Take D starts
		await page.locator('button[data-export-face-mode="front"]:visible').first().click();
		await page.locator('button[data-export-scope-mode="full-keychain"]:visible').first().click();
		await page.locator('button[data-export-scale="3"]:visible').first().click();
		await page.locator('div[aria-label="Ảnh xem trước sẽ xuất"] img').first().waitFor({ timeout: 15000 });
		await sleep(650);

		const bothBtn = page.locator('button[data-export-face-mode="both"]:visible').first();
		const bothBox = await bothBtn.boundingBox();
		const exportBtn = page.locator("button:visible", { hasText: /^Xuất PNG$/ }).first();
		await ptr.jumpTo(bothBox.x - 40, bothBox.y - 55);
		bringChromeToFront();
		await sleep(300);

		const takeDFile = path.join(RAW_DIR, `v71-${tag}-takeD-scene9-export.mov`);
		const eventsD = [];
		const recD = startViewportCapture(takeDFile, metrics, 10);
		const tD0 = performance.now();
		const markD = (name, extra = {}) => {
			const sec = Number(((performance.now() - tD0) / 1000).toFixed(3));
			eventsD.push({ sec, name, ...extra });
			console.log(`  [${tag} takeD +${sec.toFixed(2)}s] ${name}`);
		};

		await sleep(1000);
		markD("S9_DIALOG_READY");
		await ptr.clickLocator(bothBtn, { moveMs: 320 });
		markD("S9_CLICKED_BOTH_FACES");
		await page.locator('div[aria-label="Ảnh xem trước sẽ xuất"] img').first().waitFor({ timeout: 15000 });
		await sleep(1050);
		markD("S9_BOTH_PREVIEW_READY");

		const dlPromise = page.waitForEvent("download", { timeout: 30000 });
		await ptr.clickLocator(exportBtn, { moveMs: 340 });
		markD("S9_CLICKED_EXPORT_PNG");
		const dl = await dlPromise;
		const exportedPngPath = path.join(OUT_DIR, `INUT-Keychain-V7.1-both-faces-${tag}.png`);
		await dl.saveAs(exportedPngPath);
		await page.locator("a:visible", { hasText: /^Mở link$/ }).first().waitFor({ timeout: 15000 }).catch(() => {});
		markD("S9_EXPORT_CONFIRMED");
		await ptr.moveTo(bothBox.x + 120, bothBox.y - 80, 260, 4);
		await sleep(1800);
		markD("S9_END");

		const stopD = await recD.stop();
		console.log(`  [${tag}] Take D done: code=${stopD.code} | Exported PNG -> ${exportedPngPath}`);
		manifest.takes.takeD = { file: takeDFile, events: eventsD };
		manifest.exports.bothFacesPng = exportedPngPath;

		// Also export official canonical copy if vertical (primary)
		if (ORIENTATION === "vertical") {
			fs.copyFileSync(exportedPngPath, path.join(OUT_DIR, "INUT-Keychain-V7.1-both-faces.png"));
		}

		// Close Export dialog
		await page.locator('button[aria-label="Đóng"]:visible').first().click();
		await sleep(450);

		// =========================================================================
		// TAKE B: Scenes 2, 3, 4, 5, 6 (Clean Empty -> Drop Front -> Border -> Ring -> Back Upload!)
		// Reload clean URL in SAME warmed browser context so caches are hot, then clear demo sample!
		// =========================================================================
		console.log(`\n=== [${tag}] PREPARING CLEAN EMPTY BUILDER FOR TAKE B (Scenes 2 -> 6) ===`);
		await page.goto(BUILDER_URL, { waitUntil: "networkidle", timeout: 45000 });
		await sleep(1800);
		await page.locator("button:visible", { hasText: /^Ảnh$/ }).first().click();
		await sleep(300);
		const clearFrontBtn = page.locator('button[aria-label="Xóa ảnh mặt trước"]:visible').first();
		if (await clearFrontBtn.count()) {
			await clearFrontBtn.click();
			await sleep(350);
		}
		if (ORIENTATION === "vertical") {
			const colBtn2 = page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first();
			if (await colBtn2.count()) {
				await colBtn2.click();
				await sleep(450);
			}
		}
		// Wait out any toast notification so screen is 100% spotless
		await sleep(2800);

		const stageBox = await page.locator('[aria-label="Bản xem trước móc khóa"]').first().boundingBox();
		const dragStartX = ORIENTATION === "horizontal" ? stageBox.x + stageBox.width - 14 : VIEW_W - 6;
		const dragStartY = stageBox.y + stageBox.height * 0.44;
		const dropTargetX = stageBox.x + stageBox.width * 0.5;
		const dropTargetY = stageBox.y + stageBox.height * 0.48;
		await ptr.jumpTo(dragStartX, dragStartY);
		bringChromeToFront();
		await sleep(300);

		capturePng(metrics, path.join(QA_DIR, `evidence-${tag}-01-empty.png`));

		console.log(`\n=== [${tag}] TAKE B: Recording Scenes 2 -> 6 (Drop -> Border -> Ring -> Back) ===`);
		const takeBFile = path.join(RAW_DIR, `v71-${tag}-takeB-scenes2-to-6.mov`);
		const eventsB = [];
		const recB = startViewportCapture(takeBFile, metrics, 30);
		const tB0 = performance.now();
		const markB = (name, extra = {}) => {
			const sec = Number(((performance.now() - tB0) / 1000).toFixed(3));
			eventsB.push({ sec, name, ...extra });
			console.log(`  [${tag} takeB +${sec.toFixed(2)}s] ${name}`);
		};

		// --- SCENE 2 & 3: Hold empty -> drag & drop anngonnguky1.webp -> hold clean front for S2 + S3 ---
		await sleep(1200);
		markB("S2_DRAG_START", { startX: dragStartX, startY: dragStartY, endX: dropTargetX, endY: dropTargetY });
		await dispatchDragOverOnSelector(page, '[aria-label="Bản xem trước móc khóa"]');
		await ptr.moveTo(dropTargetX, dropTargetY, 760, 10);
		markB("S2_DROP_FRONT");
		await dispatchDropOnSelector(page, '[aria-label="Bản xem trước móc khóa"]', FRONT_IMG, "image/webp");
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().waitFor({ timeout: 20000 });
		await ptr.moveTo(stageBox.x + stageBox.width - 55, stageBox.y + stageBox.height - 65, 360, 5);
		markB("S2_MODEL_READY");
		// Hold 4.2s steady so both Scene 2 reveal AND Scene 3 close-up have plenty of clean real footage!
		await sleep(4200);
		markB("S3_HOLD_END");

		// --- SCENE 4: Kiểu cắt -> smooth ONE-DRAG Viền cắt 2.0 mm -> 0.5 mm -> release & hold ---
		markB("S4_START");
		const kieuCatTab = page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first();
		await ptr.clickLocator(kieuCatTab, { moveMs: 320 });
		await sleep(750);
		markB("S4_KIEU_CAT_READY");

		const slider = page.locator("span.MuiSlider-root:visible").first();
		const sBox = await slider.boundingBox();
		const thumb = page.locator("span.MuiSlider-thumb:visible").first();
		const tBox = await thumb.boundingBox();
		const thumbCx = tBox.x + tBox.width * 0.5;
		const thumbCy = tBox.y + tBox.height * 0.5;
		const targetThinX = sBox.x + 2; // 0.5 mm!

		await ptr.moveTo(thumbCx, thumbCy, 320, 4);
		await sleep(160);
		markB("S4_SLIDER_DRAG_START");
		await ptr.dragLinear(targetThinX, thumbCy, 740, easeInOutCubic);
		markB("S4_SLIDER_RELEASE_05MM");
		await ptr.moveTo(sBox.x + sBox.width * 0.78, thumbCy + 54, 260, 4);
		await sleep(2100);
		markB("S4_SETTLED");

		// --- SCENE 5: Khoen tab -> straight to Móc 7 (gold split ring) -> click & hold ---
		markB("S5_START");
		const khoenTab = page.locator("button:visible", { hasText: /^Khoen$/ }).first();
		await ptr.clickLocator(khoenTab, { moveMs: 300 });
		await sleep(750);
		markB("S5_KHOEN_OPEN_DAYBI");

		const moc7Btn = page.locator('button[aria-label="Móc 7"]:visible').first();
		await ptr.clickLocator(moc7Btn, { moveMs: 360 });
		markB("S5_CLICKED_MOC7");
		await ptr.moveTo(sBox.x + sBox.width * 0.85, thumbCy + 40, 260, 4);
		await sleep(2000);
		markB("S5_SETTLED");

		// --- SCENE 6: Mặt sau -> Ảnh riêng -> drag & drop anngonnguky2.webp (ZERO OS file dialog!) ---
		markB("S6_START");
		const backTab = page.locator("button:visible", { hasText: /^Mặt sau$/ }).first();
		await ptr.clickLocator(backTab, { moveMs: 300 });
		await sleep(650);
		markB("S6_BACK_TAB_OPEN");

		const customBackBtn = page.locator("button:visible", { hasText: /Ảnh riêng/ }).first();
		await ptr.clickLocator(customBackBtn, { moveMs: 300 });
		await sleep(600);
		markB("S6_CUSTOM_SELECTED");

		const uploadBackBtn = page.locator("label:visible", { hasText: /Tải ảnh mặt sau/ }).first();
		const ubBox = await uploadBackBtn.boundingBox();
		const backDropStartX = VIEW_W - 10;
		const backDropStartY = ubBox.y + ubBox.height * 0.5;
		const backDropEndX = ubBox.x + ubBox.width * 0.5;
		const backDropEndY = ubBox.y + ubBox.height * 0.5;

		await ptr.moveTo(backDropStartX, backDropStartY, 260, 4);
		markB("S6_BACK_DRAG_START", { startX: backDropStartX, startY: backDropStartY, endX: backDropEndX, endY: backDropEndY });
		await dispatchDragOverOnBackDropzone(page);
		await ptr.moveTo(backDropEndX, backDropEndY, 720, 6);
		markB("S6_BACK_DROP_FILE2");
		await dispatchDropOnBackDropzone(page, BACK_IMG);
		await page.locator("label:visible", { hasText: /Thay ảnh mặt sau/ }).first().waitFor({ timeout: 15000 });
		await ptr.moveTo(ubBox.x + ubBox.width + 80, ubBox.y + 45, 280, 4);
		markB("S6_BACK_UPLOADED_OK");
		await sleep(2200);
		markB("S6_END");

		const stopB = await recB.stop();
		console.log(`  [${tag}] Take B done: code=${stopB.code}`);
		manifest.takes.takeB = { file: takeBFile, stageBox, events: eventsB };

		const finalMetrics = await getWindowMetrics(page);
		manifest.finalMetrics = finalMetrics;
		const manifestPath = path.join(RAW_DIR, `v71-manifest-${tag}.json`);
		fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
		console.log(`\n=== [${tag}] ALL 4 TAKES RECORDED & SAVED -> ${manifestPath} ===`);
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
