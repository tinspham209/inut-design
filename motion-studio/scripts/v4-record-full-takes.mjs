import fs from "node:fs";
import os from "node:os";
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

function createCleanChromeProfileDir(takeName) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `inut-v4-${takeName}-`));
	const defaultDir = path.join(dir, "Default");
	fs.mkdirSync(defaultDir, { recursive: true });
	const prefs = {
		translate: { enabled: false },
		translate_blocked_languages: ["vi", "en"],
		intl: { accept_languages: "vi-VN,vi,en-US,en" },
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

async function recordSingleTake(takeName, flipDurationMs) {
	console.log(`\n========== RECORDING ${takeName} (flip=${flipDurationMs}ms) ==========`);
	const userDataDir = createCleanChromeProfileDir(takeName);
	const context = await chromium.launchPersistentContext(userDataDir, {
		headless: false,
		channel: "chrome",
		viewport: null,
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

	const events = [];
	try {
		const page = context.pages()[0] || (await context.newPage());

		// Pre-warm fonts, WebGL shaders, HDRI env, then reload clean so initial state is pristine & fast
		await page.goto(BUILDER_URL, { waitUntil: "networkidle", timeout: 45000 });
		await page.waitForTimeout(2200);
		await page.reload({ waitUntil: "networkidle", timeout: 45000 });
		await page.waitForTimeout(1800);
		await bringChromeToFront();
		await page.waitForTimeout(300);

		const metrics = await getWindowMetrics(page);
		const ptr = new HumanPointer(page, cursor, metrics);

		// Pre-load Front Artwork A (bib-5k-front.png) into macOS clipboard BEFORE recording starts
		await cursor.setClipboardPng(FRONT_ARTWORK);

		const pasteFrontBtn = page.locator('button[aria-label="Dán ảnh"]:visible').first();
		const pasteFrontBox = await pasteFrontBtn.boundingBox();
		if (!pasteFrontBox) throw new Error("Front paste button not visible");

		// Position pointer just above-left of Dán button so click lands cleanly within first 0.35s
		await ptr.jumpTo(pasteFrontBox.x + pasteFrontBox.width * 0.22 - 32, pasteFrontBox.y - 38);
		await bringChromeToFront();
		await sleep(250);

		const rawFile = path.join(RAW_V4, `${takeName}.mov`);
		const rec = startScreenCapture(rawFile, metrics, 34);
		const t0 = performance.now();
		const mark = (name, extra = {}) => {
			const sec = Number(((performance.now() - t0) / 1000).toFixed(3));
			events.push({ sec, name, ...extra });
			console.log(`  [+${sec.toFixed(2)}s] ${name}`);
		};

		// Settle 0.65s so screencapture starts cleanly before Beat 1
		await sleep(650);
		mark("START_ACTION");

		// === BEAT 1 (0.0–5.8s): Click "Dán" in first 0.35s -> 5K bib appears cleanly ===
		await ptr.clickLocator(pasteFrontBtn, { moveMs: 250, preClickMs: 40, holdMs: 50 });
		mark("CLICKED_PASTE_FRONT_5K");

		await ptr.moveTo(metrics.innerWidth * 0.84, metrics.innerHeight * 0.72, 380);
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().waitFor({ timeout: 10000 });
		mark("FRONT_5K_READY");
		// Hold 5K cleanly during opening hook + INUT intro
		await sleep(3700);

		// === BEAT 2 (5.8–9.2s): Open Khoen -> select gold round ring (Móc 7) ONCE -> collapse ===
		const khoenTab = page.locator("button:visible", { hasText: /^Khoen$/ }).first();
		await ptr.clickLocator(khoenTab, { moveMs: 420, preClickMs: 60 });
		mark("CLICKED_KHOEN_TAB");
		await sleep(480);

		const goldRingBtn = page.locator('button[aria-label="Móc 7"]:visible').first();
		await ptr.clickLocator(goldRingBtn, { moveMs: 400, preClickMs: 70 });
		mark("CLICKED_GOLD_RING_MOC7");

		// Let eye clearly register gold ring change right under cursor before moving away
		await sleep(950);

		const collapseAfterRing = page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first();
		if (await collapseAfterRing.count()) {
			await ptr.clickLocator(collapseAfterRing, { moveMs: 360, preClickMs: 50 });
			mark("COLLAPSED_SHEET_AFTER_RING");
			await sleep(420);
		}

		// === BEAT 3 (9.2–12.8s): Gentle 3D tilt (~22°) to show translucent mica edge, return dead-front ===
		const canvasBox = await page.locator("canvas:visible").first().boundingBox();
		if (!canvasBox) throw new Error("3D canvas missing");
		const tiltStartX = canvasBox.x + canvasBox.width * 0.68;
		const tiltY = canvasBox.y + canvasBox.height * 0.54;

		mark("TILT_3D_START");
		await ptr.moveTo(tiltStartX, tiltY, 360, 6);
		await sleep(140);
		await page.mouse.down();
		await sleep(30);
		{
			const steps = 42;
			const tStart = performance.now();
			for (let i = 1; i <= steps; i++) {
				const rawT = i / steps;
				const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
				const x = tiltStartX - 36 * t;
				const y = tiltY + Math.sin(rawT * Math.PI) * 1.0;
				ptr.vx = x;
				ptr.vy = y;
				const { sx, sy } = ptr.toScreen(x, y);
				cursor.warp(sx, sy);
				await page.mouse.move(x, y);
				const wait = tStart + (700 * i) / steps - performance.now();
				if (wait > 1) await sleep(wait);
			}
			await sleep(340);
			const tBack = performance.now();
			for (let i = 1; i <= steps; i++) {
				const rawT = i / steps;
				const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
				const x = tiltStartX - 36 + 36 * t;
				const y = tiltY;
				ptr.vx = x;
				ptr.vy = y;
				const { sx, sy } = ptr.toScreen(x, y);
				cursor.warp(sx, sy);
				await page.mouse.move(x, y);
				const wait = tBack + (640 * i) / steps - performance.now();
				if (wait > 1) await sleep(wait);
			}
		}
		await sleep(60);
		await page.mouse.up();
		mark("TILT_3D_END");
		// Short clean beat on dead-front 5K during "Mặt trước, tui để thành tích."
		await sleep(1100);

		// === BEAT 4 (12.8–16.6s): Open Mặt sau -> Ảnh riêng -> load B to clipboard -> Dán ảnh -> collapse ===
		const matSauTab = page.locator("button:visible", { hasText: /^Mặt sau$/ }).first();
		await ptr.clickLocator(matSauTab, { moveMs: 400, preClickMs: 60 });
		mark("CLICKED_MAT_SAU_TAB");
		await sleep(380);

		await cursor.setClipboardPng(BACK_ARTWORK);

		const anhRiengBtn = page.locator("button:visible", { hasText: /Ảnh riêng/ }).first();
		await ptr.clickLocator(anhRiengBtn, { moveMs: 340, preClickMs: 60 });
		mark("CLICKED_ANH_RIENG");
		await sleep(340);

		const pasteBackBtn = page.locator('button[aria-label="Dán ảnh mặt sau"]:visible').first();
		await ptr.clickLocator(pasteBackBtn, { moveMs: 340, preClickMs: 60 });
		mark("CLICKED_PASTE_BACK_NOODLE");

		await page.locator("button:visible", { hasText: /Đã có ảnh/ }).first().waitFor({ timeout: 8000 });
		mark("BACK_CUSTOM_READY");
		await sleep(680);

		const collapseAfterBack = page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first();
		if (await collapseAfterBack.count()) {
			await ptr.clickLocator(collapseAfterBack, { moveMs: 340, preClickMs: 50 });
			mark("COLLAPSED_SHEET_AFTER_BACK");
			await sleep(450);
		}

		// === BEAT 5 (16.6–22.0s): LOCKED 1× REAL 3D FLIP DRAG + >=2.0s NOODLE HOLD ===
		const canvasBoxFlip = await page.locator("canvas:visible").first().boundingBox();
		const flipStartX = canvasBoxFlip.x + canvasBoxFlip.width * 0.69;
		const flipStartY = canvasBoxFlip.y + canvasBoxFlip.height * 0.56;
		const drag180 = -Math.round(canvasBoxFlip.height * 0.5);

		mark("FLIP_PRE_MOVE", { flipStartX, flipStartY, drag180, flipDurationMs });
		await ptr.moveTo(flipStartX, flipStartY, 360, 6);
		await sleep(320); // >=0.3s beat before mousedown per Section 05
		mark("FLIP_MOUSEDOWN");
		await page.mouse.down();
		await sleep(40);
		{
			const steps = Math.max(30, Math.round(flipDurationMs / 16));
			const tDrag = performance.now();
			for (let i = 1; i <= steps; i++) {
				const rawT = i / steps;
				const eased = rawT < 0.5 ? 16 * Math.pow(rawT, 5) : 1 - Math.pow(-2 * rawT + 2, 5) / 2;
				const x = flipStartX + drag180 * eased;
				const y = flipStartY + Math.sin(rawT * Math.PI) * 1.2;
				ptr.vx = x;
				ptr.vy = y;
				const { sx, sy } = ptr.toScreen(x, y);
				cursor.warp(sx, sy);
				await page.mouse.move(x, y);
				const wait = tDrag + (flipDurationMs * i) / steps - performance.now();
				if (wait > 1) await sleep(wait);
			}
		}
		await sleep(90);
		await page.mouse.up();
		mark("FLIP_MOUSEUP_NOODLE_REVEALED");

		// Gently move cursor off the noodle artwork after release, then hold unobstructed >= 2.0s
		await ptr.moveTo(canvasBoxFlip.x + canvasBoxFlip.width * 0.86, canvasBoxFlip.y + canvasBoxFlip.height * 0.84, 340);
		await sleep(2100);
		mark("NOODLE_HOLD_DONE");

		// === BEAT 6 (22.0–30.0s): Open Tải bản xem trước -> Tải bản duyệt 2 mặt -> Hold ===
		const dlBtn = page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first();
		await ptr.clickLocator(dlBtn, { moveMs: 400, preClickMs: 70 });
		mark("CLICKED_EXPORT_BTN");
		await sleep(520);

		const proofChoiceBtn = page.locator('button[data-export-choice="proof"]:visible').first();
		await ptr.clickLocator(proofChoiceBtn, { moveMs: 360, preClickMs: 70 });
		mark("CLICKED_PROOF_CHOICE");

		await ptr.moveTo(metrics.innerWidth - 30, metrics.innerHeight - 30, 340);
		await page.locator('img[data-proof-preview-img="true"]:visible').first().waitFor({ timeout: 10000 });
		mark("PROOF_IMAGE_RENDERED");

		await sleep(5200);
		mark("PROOF_HOLD_DONE");

		const stopRes = await rec.stop();
		console.log(`  Capture finished: code=${stopRes.code} file=${rawFile}`);
		return { takeName, flipDurationMs, rawFile, metrics, events };
	} finally {
		await context.close();
		fs.rmSync(userDataDir, { recursive: true, force: true });
	}
}

async function main() {
	const onlyArg = process.argv.slice(2);
	const manifestPath = path.join(RAW_V4, "takes-manifest.json");
	const existing = fs.existsSync(manifestPath)
		? JSON.parse(fs.readFileSync(manifestPath, "utf8")).takes || []
		: [];
	const specs = [
		{ name: "take1-flip1200ms", ms: 1200 },
		{ name: "take2-flip1600ms", ms: 1600 },
		{ name: "take3-flip2000ms", ms: 2000 },
	];
	const resultsByName = new Map(existing.map((t) => [t.takeName, t]));
	try {
		for (const spec of specs) {
			if (onlyArg.length > 0 && !onlyArg.includes(spec.name)) continue;
			const res = await recordSingleTake(spec.name, spec.ms);
			resultsByName.set(spec.name, res);
			await sleep(700);
		}
	} finally {
		cursor.close();
	}
	const results = specs.map((s) => resultsByName.get(s.name)).filter(Boolean);
	fs.writeFileSync(
		manifestPath,
		JSON.stringify({ recordedAt: new Date().toISOString(), url: BUILDER_URL, takes: results }, null, 2)
	);
	console.log("\nSaved takes manifest:", manifestPath);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
