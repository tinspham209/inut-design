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

fs.mkdirSync(OUT_DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function createCleanProfile(tag, downloadsDir) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `inut-v71-pre-${tag}-`));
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

async function auditState(page, label) {
	const m = await page.evaluate(() => {
		const se = document.scrollingElement || document.documentElement;
		const c1 = document.querySelector("[data-primary-cta]")?.getBoundingClientRect();
		const canvas = document.querySelector("canvas")?.getBoundingClientRect();
		return {
			win: {
				screenX: window.screenX,
				screenY: window.screenY,
				outerWidth: window.outerWidth,
				outerHeight: window.outerHeight,
				innerWidth: window.innerWidth,
				innerHeight: window.innerHeight,
				dpr: window.devicePixelRatio,
				chromeTop: window.outerHeight - window.innerHeight,
			},
			se: {
				cw: se.clientWidth,
				sw: se.scrollWidth,
				ch: se.clientHeight,
				sh: se.scrollHeight,
				sl: se.scrollLeft,
				st: se.scrollTop,
			},
			canvas: canvas
				? {
						x: Math.round(canvas.x),
						y: Math.round(canvas.y),
						w: Math.round(canvas.width),
						h: Math.round(canvas.height),
				  }
				: null,
			primaryCta: c1
				? {
						text: document.querySelector("[data-primary-cta]")?.textContent?.trim(),
						bottom: Math.round(c1.bottom),
						right: Math.round(c1.right),
						clipped: c1.bottom > window.innerHeight || c1.right > window.innerWidth,
				  }
				: null,
		};
	});
	const vx = Math.round(m.win.screenX);
	const vy = Math.round(m.win.screenY + m.win.chromeTop);
	const vw = Math.round(m.win.innerWidth);
	const vh = Math.round(m.win.innerHeight);
	const shot = path.join(OUT_DIR, `${label}.png`);
	execFileSync("/usr/sbin/screencapture", ["-x", "-R", `${vx},${vy},${vw},${vh}`, shot]);
	console.log(
		`[${label}] inner=${m.win.innerWidth}x${m.win.innerHeight}@${m.win.dpr}x | se=${m.se.cw}x${m.se.ch} scrollWH=${m.se.sw}x${m.se.sh} scroll=(${m.se.sl},${m.se.st}) | canvas=${JSON.stringify(m.canvas)} | cta=${m.primaryCta?.text}@b=${m.primaryCta?.bottom} clipped=${m.primaryCta?.clipped}`
	);
	return { label, ...m, shot };
}

async function main() {
	const downloadsDir = path.join(OUT_DIR, "downloads");
	fs.mkdirSync(downloadsDir, { recursive: true });
	const profileDir = createCleanProfile("live", downloadsDir);
	// Display 3 (DELL P2421D): (-160, -1152, 2048, 1152) @ 2x Retina
	const context = await chromium.launchPersistentContext(profileDir, {
		headless: false,
		channel: "chrome",
		viewport: null,
		acceptDownloads: true,
		downloadsPath: downloadsDir,
		locale: "vi-VN",
		permissions: ["clipboard-read", "clipboard-write"],
		ignoreDefaultArgs: ["--enable-automation", "--no-sandbox"],
		args: [
			"--window-size=540,992",
			"--window-position=120,-1100",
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

	const report = { url: BUILDER_URL, states: [], exportInfo: null };
	try {
		const page = context.pages()[0];
		await page.waitForLoadState("networkidle").catch(() => {});
		await sleep(2500);
		try {
			execFileSync("osascript", ["-e", 'tell application "Google Chrome" to activate']);
		} catch {}
		await sleep(300);

		report.states.push(await auditState(page, "00-initial"));

		// Upload front artwork (anngonnguky1.webp)
		await page.locator('input[type="file"]').first().setInputFiles(FRONT_IMG);
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().waitFor({ timeout: 20000 });
		await sleep(1500);
		report.states.push(await auditState(page, "01-front-loaded"));

		// Check border adjustment (Kiểu cắt -> Viền cắt thinner)
		await page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first().click();
		await sleep(500);
		report.states.push(await auditState(page, "02a-border-default"));
		const borderInput = page.locator('input[type="number"][aria-label="Viền cắt (mm)"]:visible').first();
		const defaultBorderVal = await borderInput.inputValue();
		console.log("Default border mm:", defaultBorderVal);
		await borderInput.fill("0.8");
		await borderInput.press("Enter");
		await sleep(1000);
		report.states.push(await auditState(page, "02b-border-08mm"));

		// Check Khoen options
		await page.locator("button:visible", { hasText: /^Khoen$/ }).first().click();
		await sleep(500);
		const ringButtons = await page.locator('button[aria-label^="Móc "]:visible').evaluateAll((els) =>
			els.map((el) => ({ label: el.getAttribute("aria-label"), pressed: el.getAttribute("aria-pressed") }))
		);
		console.log("Visible rings:", JSON.stringify(ringButtons));
		await page.locator('button[aria-label="Móc 7"]:visible').first().click();
		await sleep(800);
		report.states.push(await auditState(page, "03-ring-moc7"));

		// Open Mặt sau -> Ảnh riêng -> upload anngonnguky2.webp
		await page.locator("button:visible", { hasText: /^Mặt sau$/ }).first().click();
		await sleep(500);
		report.states.push(await auditState(page, "04a-back-tab-open"));

		await page.locator("button:visible", { hasText: /Ảnh riêng/ }).first().click();
		await sleep(400);
		report.states.push(await auditState(page, "04b-back-custom-selected"));

		await page.locator('input[aria-label="Tải ảnh mặt sau"]').first().setInputFiles(BACK_IMG);
		await sleep(1600);
		report.states.push(await auditState(page, "04c-back-uploaded-check-if-autoflipped"));

		// Check if camera is still Front or auto-flipped to Back!
		const presetStates = await page.locator('[aria-label="Góc nhìn 3D"] button').evaluateAll((els) =>
			els.map((el) => ({ text: el.textContent?.trim(), pressed: el.getAttribute("aria-pressed") }))
		);
		console.log("Camera presets after back upload:", JSON.stringify(presetStates));

		// Collapse bottom panel so 3D canvas is huge & clean!
		const collapseBtn = page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first();
		if (await collapseBtn.count()) {
			await collapseBtn.click();
			await sleep(500);
		}
		report.states.push(await auditState(page, "05a-front-collapsed-before-spin"));

		// Test 3D orbit drag: drag horizontally across canvas to rotate 180 deg to back!
		const canvasBox = await page.locator("canvas").first().boundingBox();
		console.log("Canvas box (collapsed):", JSON.stringify(canvasBox));
		const startX = canvasBox.x + canvasBox.width * 0.78;
		const midY = canvasBox.y + canvasBox.height * 0.50;

		// Measure how many px of horizontal mouse drag equals 180 deg!
		// Try dragging 260px left first, take mid-edge & end shots
		await page.mouse.move(startX, midY);
		await page.mouse.down();
		const totalDrag = 340;
		for (let i = 1; i <= 40; i++) {
			await page.mouse.move(startX - (totalDrag * i) / 40, midY);
			await sleep(25);
			if (i === 18) {
				report.states.push(await auditState(page, "05b-spin-edge-check"));
			}
		}
		await page.mouse.up();
		await sleep(400);
		report.states.push(await auditState(page, "05c-spin-after-340px"));

		// Also click "Sau" preset to compare exact straight-on 180-deg back view!
		await page.locator('button[aria-label="Góc nhìn mặt sau"]:visible').first().click();
		await sleep(500);
		report.states.push(await auditState(page, "05d-preset-sau-exact-back"));

		// Check "Trước" preset
		await page.locator('button[aria-label="Góc nhìn mặt trước"]:visible').first().click();
		await sleep(500);

		// Test Xuất ảnh -> Cả 2 mặt -> Xuất PNG!
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().click();
		await sleep(400);
		const showcaseBtn = page.locator('button[data-export-choice="showcase"]:visible').first();
		if (await showcaseBtn.count()) {
			await showcaseBtn.click();
		}
		await page.locator("button:visible", { hasText: /^Xuất PNG$/ }).first().waitFor({ timeout: 15000 });
		await sleep(700);
		report.states.push(await auditState(page, "06a-export-dialog-open"));

		await page.locator('button[data-export-face-mode="both"]:visible').first().click();
		await sleep(1000);
		report.states.push(await auditState(page, "06b-export-both-selected"));

		// Wait for preview image to load
		await page.locator('div[aria-label="Ảnh xem trước sẽ xuất"] img').first().waitFor({ timeout: 20000 });
		await sleep(600);
		report.states.push(await auditState(page, "06c-export-both-preview-ready"));

		const dlPromise = page.waitForEvent("download", { timeout: 35000 });
		await page.locator("button:visible", { hasText: /^Xuất PNG$/ }).first().click();
		const dl = await dlPromise;
		const bothPngPath = path.join(OUT_DIR, "preflight-export-both.png");
		await dl.saveAs(bothPngPath);
		const openLinkBtn = page.locator("a:visible", { hasText: /^Mở link$/ }).first();
		await openLinkBtn.waitFor({ timeout: 20000 }).catch(() => {});
		const shareHref = (await openLinkBtn.count()) ? await openLinkBtn.getAttribute("href") : null;
		await sleep(500);
		report.states.push(await auditState(page, "06d-export-both-done"));
		report.exportInfo = { bothPngPath, suggestedName: dl.suggestedFilename(), shareHref };
		console.log("Exported BOTH PNG:", JSON.stringify(report.exportInfo));

		fs.writeFileSync(path.join(OUT_DIR, "preflight-report.json"), JSON.stringify(report, null, 2));
		console.log("=== PREFLIGHT COMPLETE ===");
	} finally {
		await context.close();
		fs.rmSync(profileDir, { recursive: true, force: true });
	}
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
