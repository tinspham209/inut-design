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
const CURSOR_SWIFT = path.join(REPO, "motion-studio/scripts/v6/cursor_helper_v6.swift");
const CURSOR_BIN = "/tmp/cursor_helper_v6";

const BUILDER_URL = "http://127.0.0.1:3001/builder/keychain";
// Display 3 (DELL P2421D, 2048x1152 @ 2x Retina) -> exact 540x960 CSS px (1080x1920 physical px) pure viewport!
const WIN_X = 120;
const WIN_Y = -1100;
const WIN_W = 540;
const WIN_H = 992; // 960 viewport + 32 macOS --app titlebar

fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(QA_DIR, { recursive: true });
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

	async moveTo(targetX, targetY, durationMs = 360, arcPx = 8) {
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

	async clickAt(x, y, { moveMs = 340, preClickMs = 50, holdMs = 55 } = {}) {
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
	// Capture EXACT pure Builder viewport (excludes 32pt macOS titlebar) at 2x Retina -> 1080x1920!
	const vx = Math.round(metrics.screenX);
	const vy = Math.round(metrics.screenY + metrics.chromeTop);
	const vw = Math.round(metrics.innerWidth);
	const vh = Math.round(metrics.innerHeight);
	const region = `${vx},${vy},${vw},${vh}`;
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
		stop() {
			return donePromise;
		},
	};
}

function captureEvidencePng(metrics, outPath) {
	const vx = Math.round(metrics.screenX);
	const vy = Math.round(metrics.screenY + metrics.chromeTop);
	const vw = Math.round(metrics.innerWidth);
	const vh = Math.round(metrics.innerHeight);
	execFileSync("/usr/sbin/screencapture", ["-x", "-C", "-R", `${vx},${vy},${vw},${vh}`, outPath]);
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

async function launchCleanBuilder(name, downloadsDir) {
	const userDataDir = createCleanProfile(name, downloadsDir);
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
	return { context, userDataDir };
}

async function exportCurrentVariantPng(page, destPath) {
	await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().click();
	await sleep(350);
	await page.locator('button[data-export-choice="showcase"]:visible').first().click();
	await page.locator("button:visible", { hasText: /^Xuất PNG$/ }).first().waitFor({ timeout: 10000 });
	await sleep(600);
	// Ensure: Mặt trước + Kèm khoen + 300
	await page.locator('button[data-export-face-mode="front"]:visible').first().click();
	await page.locator('button[data-export-scope-mode="full-keychain"]:visible').first().click();
	await page.locator('button[data-export-scale="3"]:visible').first().click();
	await sleep(650);

	const dlPromise = page.waitForEvent("download", { timeout: 25000 });
	await page.locator("button:visible", { hasText: /^Xuất PNG$/ }).first().click();
	const openLinkBtn = page.locator("a:visible", { hasText: /^Mở link$/ }).first();
	await openLinkBtn.waitFor({ timeout: 25000 });
	const shareHref = await openLinkBtn.getAttribute("href");
	const dl = await dlPromise;
	await dl.saveAs(destPath);
	await sleep(400);
	return { destPath, shareHref, suggestedName: dl.suggestedFilename() };
}

async function dispatchRealDrop(page, filePath) {
	const fileBuf = fs.readFileSync(filePath);
	const b64 = fileBuf.toString("base64");
	const fileName = path.basename(filePath);
	await page.evaluate(
		({ b64Data, name }) => {
			const stage = document.querySelector('[aria-label="Bản xem trước móc khóa"]');
			const bin = atob(b64Data);
			const bytes = new Uint8Array(bin.length);
			for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
			const file = new File([bytes], name, { type: "image/png" });
			const dt = new DataTransfer();
			dt.items.add(file);
			stage.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
		},
		{ b64Data: b64, name: fileName }
	);
}

async function main() {
	const downloadsDir = path.join(RAW_DIR, "downloads");
	fs.mkdirSync(downloadsDir, { recursive: true });
	const cursor = createCursorController();
	const manifest = {
		recordedAt: new Date().toISOString(),
		url: BUILDER_URL,
		viewport: { width: WIN_W, height: 960, dpr: 2, physical: "1080x1920", chromeFlags: ["--app", "--hide-scrollbars"] },
		exports: {},
		evidenceFrames: {},
		takes: {},
	};

	const { context, userDataDir } = await launchCleanBuilder("prod", downloadsDir);
	try {
		const page = context.pages()[0];
		await page.waitForLoadState("networkidle").catch(() => {});
		await sleep(2400);
		bringChromeToFront();
		await sleep(400);

		const metrics = await getWindowMetrics(page);
		console.log("Locked production viewport metrics:", JSON.stringify(metrics));
		if (metrics.innerWidth !== 540 || metrics.innerHeight !== 960 || metrics.clientWidth !== 540 || metrics.clientHeight !== 960) {
			throw new Error(`Unexpected viewport metrics: ${JSON.stringify(metrics)}`);
		}
		manifest.metrics = metrics;
		const ptr = new HumanPointer(page, cursor, metrics);

		// =========================================================================
		// STEP 0: Export initial mockup PNG for Scene 2 (default: die-cut 2.0mm + Móc 6 dây bi)
		// =========================================================================
		console.log("\n=== STEP 0: Exporting Scene 2 initial mockup PNG (dây bi + 2.0mm) ===");
		await page.locator('input[type="file"]').first().setInputFiles(LOGO_PNG);
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().waitFor({ timeout: 15000 });
		await sleep(1000);
		const scene2Png = path.join(RAW_DIR, "keychain-scene2-initial.png");
		const exp0 = await exportCurrentVariantPng(page, scene2Png);
		manifest.exports.scene2Initial = exp0;
		console.log("  Saved Scene 2 initial mockup:", exp0.destPath);
		await page.locator('button[aria-label="Đóng"]:visible').first().click();
		await sleep(400);

		// Reload clean initial page and clear demo sample so workspace starts 100% spotless
		await page.goto(BUILDER_URL, { waitUntil: "networkidle", timeout: 45000 });
		await sleep(1800);
		await page.locator("button:visible", { hasText: /^Ảnh$/ }).first().click();
		await sleep(300);
		const clearBtn = page.locator('button[aria-label="Xóa ảnh mặt trước"]:visible').first();
		if (await clearBtn.count()) {
			await clearBtn.click();
			await sleep(350);
		}
		await page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first().click();
		await sleep(500);
		// Wait out any toast
		await sleep(2800);

		// Park cursor off-right edge (ready to drag PNG in from adjacent side window!)
		await ptr.jumpTo(536, 405);
		bringChromeToFront();
		await sleep(250);

		// Evidence Frame #1: Clean empty Chọn ảnh / Dán state (zero scrollbars, zero clipped buttons)
		const ev1 = path.join(QA_DIR, "evidence-01-chon-anh.png");
		captureEvidencePng(metrics, ev1);
		manifest.evidenceFrames.chonAnh = ev1;
		console.log("  Captured QA Evidence #1:", ev1);

		// =========================================================================
		// TAKE 1: Continuous Live Builder Flow — Scenes 4, 5, 6, 7, 8 (~34s)
		// =========================================================================
		console.log("\n=== TAKE 1: Recording Scenes 4 -> 8 (live Builder, 1080x1920 @ 2x) ===");
		const take1File = path.join(RAW_DIR, "v6-take1-scenes4-to-8.mov");
		const take1Events = [];
		const rec1 = startViewportCapture(take1File, metrics, 36);
		const t1Start = performance.now();
		const mark1 = (name, extra = {}) => {
			const sec = Number(((performance.now() - t1Start) / 1000).toFixed(3));
			take1Events.push({ sec, name, ...extra });
			console.log(`  [take1 +${sec.toFixed(2)}s] ${name}`);
		};

		// --- SCENE 4: Empty hold (0.0 -> 1.8s) -> Drag PNG from right edge & drop -> 3D renders ---
		await sleep(1400);
		mark1("S4_EMPTY_READY");
		await sleep(500);

		// Drag enters from right edge (x=536 -> 270, y=405 -> 430) over 0.72s
		mark1("S4_DRAG_ENTER", { startX: 536, startY: 405, endX: 270, endY: 430 });
		await page.evaluate(() => {
			const stage = document.querySelector('[aria-label="Bản xem trước móc khóa"]');
			const dt = new DataTransfer();
			stage.dispatchEvent(new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: dt }));
			stage.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt }));
		});
		await ptr.moveTo(270, 430, 720, 12);
		mark1("S4_DROP_PNG");
		await dispatchRealDrop(page, LOGO_PNG);
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().waitFor({ timeout: 15000 });
		// Move cursor gently out of way to lower-right of stage
		await ptr.moveTo(455, 650, 400, 6);
		mark1("S4_MODEL_READY");
		await sleep(1900);

		// --- SCENE 5: Kiểu cắt -> Cắt theo ảnh -> Viền cắt (2.0 mm -> 0.5 mm single smooth drag!) ---
		mark1("S5_START");
		const kieuCatTab = page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first();
		await ptr.clickLocator(kieuCatTab, { moveMs: 360 });
		await sleep(500);
		mark1("S5_KIEU_CAT_OPEN");

		const slider = page.locator("span.MuiSlider-root:visible").first();
		const sBox = await slider.boundingBox();
		const thumb = page.locator("span.MuiSlider-thumb:visible").first();
		const tBox = await thumb.boundingBox();
		const thumbCx = tBox.x + tBox.width * 0.5;
		const thumbCy = tBox.y + tBox.height * 0.5;
		const targetThinX = sBox.x + 2; // 0.5 mm!

		await ptr.moveTo(thumbCx, thumbCy, 340, 5);
		await sleep(120);
		mark1("S5_SLIDER_DOWN", { startX: thumbCx, endX: targetThinX, y: thumbCy });
		await page.mouse.down();
		await sleep(40);
		{
			const dragDurMs = 780;
			const steps = Math.round(dragDurMs / 16);
			const td0 = performance.now();
			let capturedEv2 = false;
			for (let i = 1; i <= steps; i++) {
				const rawT = i / steps;
				const eased = easeInOutCubic(rawT);
				const x = thumbCx + (targetThinX - thumbCx) * eased;
				ptr.vx = x;
				ptr.vy = thumbCy;
				const { sx, sy } = ptr.toScreen(x, thumbCy);
				cursor.warp(sx, sy);
				await page.mouse.move(x, thumbCy);
				if (!capturedEv2 && i === Math.round(steps * 0.55)) {
					capturedEv2 = true;
					mark1("S5_SLIDER_MID_DRAG");
				}
				const wait = td0 + (dragDurMs * i) / steps - performance.now();
				if (wait > 1) await sleep(wait);
			}
		}
		await sleep(40);
		await page.mouse.up();
		mark1("S5_SLIDER_UP_05MM");
		// Move cursor slightly down-right away from slider thumb so thin border & 0.5 mm readout shine cleanly
		await ptr.moveTo(468, 720, 260, 4);
		await sleep(1700);
		mark1("S5_SETTLED");

		// --- SCENE 6: Mở Khoen (starts dây bi Móc 6) -> Móc 7 (khoen tròn vàng) -> Móc 8 (móc càng cua) ---
		mark1("S6_START");
		const khoenTab = page.locator("button:visible", { hasText: /^Khoen$/ }).first();
		await ptr.clickLocator(khoenTab, { moveMs: 300 });
		await sleep(550);
		mark1("S6_KHOEN_OPEN_DAYBI");

		const moc7Btn = page.locator('button[aria-label="Móc 7"]:visible').first();
		await ptr.clickLocator(moc7Btn, { moveMs: 360 });
		mark1("S6_RING_ROUND_MOC7");
		await sleep(950);

		const moc8Btn = page.locator('button[aria-label="Móc 8"]:visible').first();
		await ptr.clickLocator(moc8Btn, { moveMs: 320 });
		mark1("S6_RING_THIRD_MOC8");
		await ptr.moveTo(460, 740, 260, 4);
		await sleep(1400);
		mark1("S6_SETTLED");

		// --- SCENE 7: Thêm -> + So sánh A/B -> create B from A -> B to Khung có sẵn -> Tròn ---
		mark1("S7_START");
		const moreBtn = page.locator('[data-builder-more-button="true"]:visible').first();
		await ptr.clickLocator(moreBtn, { moveMs: 380 });
		await sleep(340);
		mark1("S7_MORE_OPEN");

		const createBItem = page.locator('li[role="menuitem"]:visible', { hasText: /So sánh A\/B/ }).first();
		await ptr.clickLocator(createBItem, { moveMs: 280 });
		await sleep(600);
		mark1("S7_VARIANT_B_CREATED");

		const kieuCatTab2 = page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first();
		await ptr.clickLocator(kieuCatTab2, { moveMs: 340 });
		await sleep(360);

		const khungBtn = page.locator("button:visible", { hasText: /Khung có sẵn/ }).first();
		await ptr.clickLocator(khungBtn, { moveMs: 280 });
		await sleep(400);
		mark1("S7_FRAME_GRID_OPEN");

		const circleBtn = page.locator('button[aria-label="Tròn"]:visible').first();
		await ptr.clickLocator(circleBtn, { moveMs: 300 });
		mark1("S7_VARIANT_B_CIRCLE");
		await ptr.moveTo(460, 680, 260, 4);
		await sleep(1500);
		mark1("S7_SETTLED");

		// --- SCENE 8: Thêm -> Đối chiếu A/B (both A die-cut & B circle shown together!) ---
		mark1("S8_START");
		await ptr.clickLocator(moreBtn, { moveMs: 380 });
		await sleep(320);
		const openCompareItem = page.locator('li[role="menuitem"]:visible', { hasText: /Đối chiếu A\/B/ }).first();
		await ptr.clickLocator(openCompareItem, { moveMs: 280 });
		mark1("S8_COMPARE_CLICKED");

		// Wait for both comparison 2D previews to render
		await page.locator('[data-compare-card="A"] img:visible').first().waitFor({ timeout: 10000 });
		await page.locator('[data-compare-card="B"] img:visible').first().waitFor({ timeout: 10000 });
		await sleep(500);
		mark1("S8_COMPARE_BOTH_READY");

		// Gentle pointer sweep highlighting Card A then Card B while keeping both simultaneously visible!
		const cardA = await page.locator('[data-compare-card="A"]:visible').first().boundingBox();
		const cardB = await page.locator('[data-compare-card="B"]:visible').first().boundingBox();
		await ptr.moveTo(cardA.x + cardA.width * 0.78, cardA.y + cardA.height * 0.48, 420, 6);
		mark1("S8_HIGHLIGHT_A");
		await sleep(1100);
		await ptr.moveTo(cardB.x + cardB.width * 0.78, cardB.y + cardB.height * 0.48, 440, 6);
		mark1("S8_HIGHLIGHT_B");
		await sleep(2200);
		mark1("S8_HOLD_END");

		// Capture Evidence Frame #3 while Compare A/B dialog is open & settled
		const ev3 = path.join(QA_DIR, "evidence-03-so-sanh-AB.png");
		captureEvidencePng(metrics, ev3);
		manifest.evidenceFrames.soSanhAB = ev3;
		console.log("  Captured QA Evidence #3:", ev3);

		const stop1 = await rec1.stop();
		console.log(`  Take 1 complete: code=${stop1.code} file=${take1File}`);
		manifest.takes.take1 = { file: take1File, region: rec1.region, events: take1Events };

		// =========================================================================
		// EXPORT PNG B (Circle + Móc 8) AND PNG A (Die-cut 0.5mm + Móc 8) BEFORE TESTING HEART!
		// =========================================================================
		console.log("\n=== EXPORTING REAL PNG B (Tròn) & PNG A (Cắt theo logo) ===");
		await page.locator("button:visible", { hasText: /^Đóng$/ }).first().click();
		await sleep(400);

		// Currently active: PA B (Circle, Móc 8) -> Export PNG B first!
		const pngBPath = path.join(OUT_DIR, "INUT-Keychain-v6-B-tron.png");
		const expB = await exportCurrentVariantPng(page, pngBPath);
		manifest.exports.variantB = expB;
		console.log("  Exported real PNG B (Tròn):", expB.destPath, "link:", expB.shareHref);
		await page.locator('button[aria-label="Đóng"]:visible').first().click();
		await sleep(400);

		// Switch to PA A (Die-cut 0.5mm, Móc 8) -> Export PNG A and KEEP ExportDialog open with green bar ready for Scene 9!
		await page.locator('[data-variant-slot="A"]:visible').first().click();
		await sleep(600);
		const pngAPath = path.join(OUT_DIR, "INUT-Keychain-v6-A-cat-theo-logo.png");
		const expA = await exportCurrentVariantPng(page, pngAPath);
		manifest.exports.variantA = expA;
		console.log("  Exported real PNG A (Cắt theo logo):", expA.destPath, "link:", expA.shareHref);

		// Verify Sao chép button is visible & ready for Scene 9!
		const copyBtn = page.locator("button:visible", { hasText: /^Sao chép$/ }).first();
		await copyBtn.waitFor({ timeout: 5000 });
		const copyBox = await copyBtn.boundingBox();
		await ptr.jumpTo(copyBox.x - 95, copyBox.y - 38);
		bringChromeToFront();
		await sleep(300);

		// =========================================================================
		// TAKE 2: Scene 9 (real Sao chép link click) + Scene 10 (real Heart frame selection) (~14s)
		// =========================================================================
		console.log("\n=== TAKE 2: Recording Scene 9 (Copy Link) & Scene 10 (Heart Frame) ===");
		const take2File = path.join(RAW_DIR, "v6-take2-scenes9-and-10.mov");
		const take2Events = [];
		const rec2 = startViewportCapture(take2File, metrics, 15);
		const t2Start = performance.now();
		const mark2 = (name, extra = {}) => {
			const sec = Number(((performance.now() - t2Start) / 1000).toFixed(3));
			take2Events.push({ sec, name, ...extra });
			console.log(`  [take2 +${sec.toFixed(2)}s] ${name}`);
		};

		// --- SCENE 9: ExportDialog already open -> move cleanly to Sao chép -> click -> Đã chép! ---
		await sleep(800);
		mark2("S9_DIALOG_READY");
		await ptr.clickLocator(copyBtn, { moveMs: 360 });
		mark2("S9_CLICKED_COPY_LINK");
		await page.locator("button:visible", { hasText: /^Đã chép$/ }).first().waitFor({ timeout: 3000 });
		mark2("S9_COPIED_CONFIRMED");
		await sleep(1400);

		// Transition cleanly to PA B (Khung có sẵn already open on Tròn) for Scene 10 Heart click!
		await page.locator('button[aria-label="Đóng"]:visible').first().click();
		await sleep(400);
		await page.locator('[data-variant-slot="B"]:visible').first().click();
		await sleep(600);
		// Ensure Kiểu cắt tab is expanded showing Khung có sẵn grid with Tròn active
		const heartBtn = page.locator('button[aria-label="Trái tim"]:visible').first();
		if (!(await heartBtn.count())) {
			await page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first().click();
			await sleep(400);
			await page.locator("button:visible", { hasText: /Khung có sẵn/ }).first().click();
			await sleep(400);
		}
		await heartBtn.waitFor({ timeout: 5000 });
		const hBox = await heartBtn.boundingBox();
		await ptr.jumpTo(hBox.x + 110, hBox.y - 60);
		await sleep(700);
		mark2("S10_HEART_READY_BEFORE_CLICK");

		// Click Trái tim cleanly!
		await ptr.clickLocator(heartBtn, { moveMs: 320 });
		mark2("S10_CLICKED_HEART");
		await ptr.moveTo(468, 620, 260, 4);
		await sleep(2400);
		mark2("S10_HEART_SETTLED");

		const stop2 = await rec2.stop();
		console.log(`  Take 2 complete: code=${stop2.code} file=${take2File}`);
		manifest.takes.take2 = { file: take2File, region: rec2.region, events: take2Events };

		// =========================================================================
		// EXPORT PNG C (Heart + Móc 8, same scope Kèm khoen, same resolution 300!)
		// =========================================================================
		console.log("\n=== EXPORTING REAL PNG C (Trái tim) ===");
		const pngCPath = path.join(OUT_DIR, "INUT-Keychain-v6-C-trai-tim.png");
		const expC = await exportCurrentVariantPng(page, pngCPath);
		manifest.exports.variantC = expC;
		console.log("  Exported real PNG C (Trái tim):", expC.destPath, "link:", expC.shareHref);

		// Also extract QA Evidence Frame #2 (mid-drag Viền cắt) directly from take1 right at S5_SLIDER_MID_DRAG!
		const midDragEvt = take1Events.find((e) => e.name === "S5_SLIDER_MID_DRAG");
		const ev2 = path.join(QA_DIR, "evidence-02-keo-vien.png");
		if (midDragEvt) {
			execFileSync("ffmpeg", [
				"-y",
				"-v",
				"error",
				"-ss",
				String(midDragEvt.sec.toFixed(3)),
				"-i",
				take1File,
				"-frames:v",
				"1",
				ev2,
			]);
			manifest.evidenceFrames.keoVien = ev2;
			console.log("  Extracted QA Evidence #2 (mid-drag Viền cắt):", ev2);
		}

		// Final layout check
		const finalMetrics = await getWindowMetrics(page);
		manifest.finalMetrics = finalMetrics;
		console.log("Final viewport metrics check:", JSON.stringify(finalMetrics));

		const manifestPath = path.join(RAW_DIR, "v6-capture-manifest.json");
		fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
		console.log("\n=== V6 LIVE CAPTURE & 3 PNG EXPORTS COMPLETE ===");
		console.log("Manifest:", manifestPath);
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
