import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "/Users/tin.phamv/work/personal/inut-design/motion-studio/node_modules/playwright/index.mjs";

const REPO = "/Users/tin.phamv/work/personal/inut-design";
const HANDOFF_DIR = path.join(REPO, "motion-studio/assets/v7.1-handoff");
const OUT_DIR = path.join(REPO, "motion-studio/output/v7.1/preflight");
const FRONT_IMG = path.join(HANDOFF_DIR, "anngonnguky1.webp");
const BACK_IMG = path.join(HANDOFF_DIR, "anngonnguky2.webp");
const BUILDER_URL = "http://127.0.0.1:3001/builder/keychain";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function createCleanProfile(tag) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `inut-v71-probe-${tag}-`));
	const def = path.join(dir, "Default");
	fs.mkdirSync(def, { recursive: true });
	fs.writeFileSync(
		path.join(def, "Preferences"),
		JSON.stringify({
			translate: { enabled: false },
			translate_blocked_languages: ["vi", "en"],
			intl: { accept_languages: "vi-VN,vi,en-US,en" },
			profile: { default_content_setting_values: { notifications: 2, clipboard: 1 } },
			browser: { has_seen_welcome_page: true, check_default_browser: false },
		})
	);
	return dir;
}

async function inspectOverflow(page) {
	return page.evaluate(() => {
		const se = document.scrollingElement || document.documentElement;
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		const culprits = [];
		for (const el of document.querySelectorAll("*")) {
			const r = el.getBoundingClientRect();
			if (r.width > 0 && r.height > 0 && (r.right > vw + 0.5 || r.bottom > vh + 0.5)) {
				const st = getComputedStyle(el);
				culprits.push({
					tag: el.tagName,
					cls: (el.className || "").toString().slice(0, 60),
					text: (el.textContent || "").trim().slice(0, 30),
					right: Number(r.right.toFixed(1)),
					bottom: Number(r.bottom.toFixed(1)),
					pos: st.position,
					ov: st.overflow,
				});
			}
		}
		return {
			inner: `${vw}x${vh}`,
			se: { cw: se.clientWidth, sw: se.scrollWidth, ch: se.clientHeight, sh: se.scrollHeight, sl: se.scrollLeft, st: se.scrollTop },
			culprits: culprits.slice(0, 10),
		};
	});
}

async function testViewport(tag, w, h) {
	const prof = createCleanProfile(tag);
	const ctx = await chromium.launchPersistentContext(prof, {
		headless: false,
		channel: "chrome",
		viewport: null,
		locale: "vi-VN",
		ignoreDefaultArgs: ["--enable-automation", "--no-sandbox"],
		args: [
			`--window-size=${w},${h + 32}`,
			`--window-position=120,-1100`,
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
		const page = ctx.pages()[0];
		await page.waitForLoadState("networkidle").catch(() => {});
		await sleep(2200);
		try { execFileSync("osascript", ["-e", 'tell application "Google Chrome" to activate']); } catch {}
		await sleep(250);

		const ov = await inspectOverflow(page);
		console.log(`[${tag} ${w}x${h}] overflow:`, JSON.stringify(ov));

		// Upload front + set thin border 0.5mm + Móc 7 + upload back
		await page.locator('input[type="file"]').first().setInputFiles(FRONT_IMG);
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().waitFor({ timeout: 20000 });
		await sleep(1000);

		// Check slider step & range!
		const kieuCatTab = page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first();
		if (await kieuCatTab.count()) {
			await kieuCatTab.click();
			await sleep(350);
		}
		const sliderInfo = await page.evaluate(() => {
			const inp = document.querySelector('input[type="number"][aria-label="Viền cắt (mm)"]');
			const range = document.querySelector('span.MuiSlider-root input[type="range"]');
			return {
				numMin: inp?.min,
				numMax: inp?.max,
				numStep: inp?.step,
				numVal: inp?.value,
				rangeMin: range?.min,
				rangeMax: range?.max,
				rangeStep: range?.step,
				rangeVal: range?.value,
			};
		});
		console.log(`[${tag}] sliderInfo:`, JSON.stringify(sliderInfo));

		// Drag slider to minimum (0.5mm)
		const slider = page.locator("span.MuiSlider-root:visible").first();
		const sBox = await slider.boundingBox();
		const thumb = page.locator("span.MuiSlider-thumb:visible").first();
		const tBox = await thumb.boundingBox();
		await page.mouse.move(tBox.x + tBox.width / 2, tBox.y + tBox.height / 2);
		await page.mouse.down();
		await page.mouse.move(sBox.x + 2, tBox.y + tBox.height / 2, { steps: 10 });
		await page.mouse.up();
		await sleep(900);
		const afterBorder = await page.locator('input[type="number"][aria-label="Viền cắt (mm)"]:visible').first().inputValue();
		console.log(`[${tag}] after slider drag min border:`, afterBorder);

		// Select Móc 7
		const khoenTab = page.locator("button:visible", { hasText: /^Khoen$/ }).first();
		if (await khoenTab.count()) { await khoenTab.click(); await sleep(350); }
		await page.locator('button[aria-label="Móc 7"]:visible').first().click();
		await sleep(700);

		// Select Mặt sau -> Ảnh riêng -> upload back
		const backTab = page.locator("button:visible", { hasText: /^Mặt sau$/ }).first();
		if (await backTab.count()) { await backTab.click(); await sleep(350); }
		await page.locator("button:visible", { hasText: /Ảnh riêng/ }).first().click();
		await sleep(300);
		await page.locator('input[aria-label="Tải ảnh mặt sau"]').first().setInputFiles(BACK_IMG);
		await sleep(1400);

		const winM = await page.evaluate(() => ({
			sx: window.screenX,
			sy: window.screenY,
			top: window.outerHeight - window.innerHeight,
			w: window.innerWidth,
			h: window.innerHeight,
			canvas: document.querySelector("canvas")?.getBoundingClientRect().toJSON(),
		}));
		console.log(`[${tag}] winM:`, JSON.stringify(winM));

		execFileSync("/usr/sbin/screencapture", [
			"-x",
			"-R",
			`${Math.round(winM.sx)},${Math.round(winM.sy + winM.top)},${Math.round(winM.w)},${Math.round(winM.h)}`,
			path.join(OUT_DIR, `probe-${tag}-front.png`),
		]);

		// Check desktop fullScreen button on PreviewToolbar!
		if (w >= 900) {
			const ov2 = await inspectOverflow(page);
			console.log(`[${tag}] desktop overflow after back:`, JSON.stringify(ov2.se));

			// Open Export Dialog and screenshot desktop export dialog too!
			await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().click();
			await sleep(350);
			const scBtn = page.locator('button[data-export-choice="showcase"]:visible').first();
			if (await scBtn.count()) await scBtn.click();
			await page.locator("button:visible", { hasText: /^Xuất PNG$/ }).first().waitFor({ timeout: 10000 });
			await page.locator('button[data-export-face-mode="both"]:visible').first().click();
			await page.locator('div[aria-label="Ảnh xem trước sẽ xuất"] img').first().waitFor({ timeout: 15000 });
			await sleep(500);
			execFileSync("/usr/sbin/screencapture", [
				"-x",
				"-R",
				`${Math.round(winM.sx)},${Math.round(winM.sy + winM.top)},${Math.round(winM.w)},${Math.round(winM.h)}`,
				path.join(OUT_DIR, `probe-${tag}-export.png`),
			]);
		}
	} finally {
		await ctx.close();
		fs.rmSync(prof, { recursive: true, force: true });
	}
}

async function main() {
	await testViewport("vert-540x960", 540, 960);
	await testViewport("horiz-960x760", 960, 760);
}

main().catch((e) => { console.error(e); process.exit(1); });
