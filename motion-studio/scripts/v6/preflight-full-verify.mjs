import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "/Users/tin.phamv/work/personal/inut-design/motion-studio/node_modules/playwright/index.mjs";

const REPO = "/Users/tin.phamv/work/personal/inut-design";
const OUT_DIR = path.join(REPO, "motion-studio/output/v6/preflight/verified");
const LOGO_PNG = path.join(REPO, "motion-studio/assets/v5.2/inut-mascot-A-front.png");
const BUILDER_URL = "http://127.0.0.1:3001/builder/keychain";

fs.mkdirSync(OUT_DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function createCleanProfile(tag, downloadsDir) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `inut-v6-pre-${tag}-`));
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

async function launchCleanBuilder(tag, downloadsDir) {
	const profileDir = createCleanProfile(tag, downloadsDir);
	// Pure 540x960 CSS px viewport @ 2x Retina = 1080x1920 physical px on Display 3 (2048x1152 @ 2x)
	// Window height = 960 + 32 (macOS --app title bar) = 992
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
	return { context, profileDir };
}

async function auditState(page, stepName) {
	const m = await page.evaluate(() => {
		const se = document.scrollingElement || document.documentElement;
		const root = document.querySelector('[data-keychain-builder-root="true"]');
		const c1 = document.querySelector("[data-primary-cta]")?.getBoundingClientRect();
		const c2 = document.querySelector("[data-secondary-cta]")?.getBoundingClientRect();
		const win = {
			screenX: window.screenX,
			screenY: window.screenY,
			outerWidth: window.outerWidth,
			outerHeight: window.outerHeight,
			innerWidth: window.innerWidth,
			innerHeight: window.innerHeight,
			dpr: window.devicePixelRatio,
			chromeTop: window.outerHeight - window.innerHeight,
		};
		return {
			win,
			se: {
				cw: se.clientWidth,
				sw: se.scrollWidth,
				ch: se.clientHeight,
				sh: se.scrollHeight,
				sl: se.scrollLeft,
				st: se.scrollTop,
			},
			root: root ? { cw: root.clientWidth, ch: root.clientHeight } : null,
			primaryCta: c1
				? {
						text: document.querySelector("[data-primary-cta]")?.textContent?.trim(),
						x: Math.round(c1.x),
						y: Math.round(c1.y),
						bottom: Math.round(c1.bottom),
						right: Math.round(c1.right),
						clipped: c1.bottom > window.innerHeight || c1.right > window.innerWidth,
				  }
				: null,
			secondaryCta: c2
				? {
						text: document.querySelector("[data-secondary-cta]")?.textContent?.trim(),
						x: Math.round(c2.x),
						y: Math.round(c2.y),
						bottom: Math.round(c2.bottom),
						right: Math.round(c2.right),
						clipped: c2.bottom > window.innerHeight || c2.right > window.innerWidth,
				  }
				: null,
		};
	});

	// Capture pure Builder viewport directly via macOS screencapture (exact region excluding title bar!)
	const vx = Math.round(m.win.screenX);
	const vy = Math.round(m.win.screenY + m.win.chromeTop);
	const vw = Math.round(m.win.innerWidth);
	const vh = Math.round(m.win.innerHeight);
	const outPng = path.join(OUT_DIR, `${stepName}.png`);
	execFileSync("/usr/sbin/screencapture", ["-x", "-R", `${vx},${vy},${vw},${vh}`, outPng]);

	console.log(
		`[${stepName}] inner=${m.win.innerWidth}x${m.win.innerHeight}@${m.win.dpr}x | se: ${m.se.cw}x${m.se.ch} sh=${m.se.sh} scroll=(${m.se.sl},${m.se.st}) | primary=${m.primaryCta?.text}@b=${m.primaryCta?.bottom} clipped=${m.primaryCta?.clipped}`
	);
	return { stepName, ...m, screenshot: outPng };
}

async function dispatchRealDrop(page, filePath) {
	const fileBuf = fs.readFileSync(filePath);
	const b64 = fileBuf.toString("base64");
	const fileName = path.basename(filePath);

	// 1. Fire dragover on the real preview Paper stage so orange highlight appears
	await page.evaluate(() => {
		const stage = document.querySelector('[aria-label="Bản xem trước móc khóa"]');
		if (!stage) throw new Error("Stage not found");
		const dt = new DataTransfer();
		stage.dispatchEvent(new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: dt }));
		stage.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt }));
	});
	await sleep(300);

	// 2. Fire drop with real PNG File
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
	const downloadsDir = path.join(OUT_DIR, "downloads");
	fs.mkdirSync(downloadsDir, { recursive: true });
	const { context, profileDir } = await launchCleanBuilder("full", downloadsDir);
	const report = { states: [], rings: {}, shareLinkTest: null };

	try {
		const page = context.pages()[0];
		await page.waitForLoadState("networkidle").catch(() => {});
		await sleep(2200);
		try {
			execFileSync("osascript", ["-e", 'tell application "Google Chrome" to activate']);
		} catch {}
		await sleep(300);

		// 1. Clear demo sample -> empty Chọn ảnh / Dán state
		await page.locator("button:visible", { hasText: /^Ảnh$/ }).first().click();
		await sleep(300);
		const clearBtn = page.locator('button[aria-label="Xóa ảnh mặt trước"]:visible').first();
		if (await clearBtn.count()) {
			await clearBtn.click();
			await sleep(350);
		}
		await page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first().click();
		await sleep(450);

		report.states.push(await auditState(page, "01-empty-choose-paste"));

		// Verify edge hover + focus on Chọn ảnh causes ZERO scroll shift
		await page.mouse.move(538, 956);
		await sleep(200);
		await page.mouse.move(270, 480);
		await sleep(150);
		report.states.push(await auditState(page, "01b-empty-after-hover"));

		// 2. Test REAL dragover + drop of PNG onto Builder stage!
		await page.evaluate(() => {
			const stage = document.querySelector('[aria-label="Bản xem trước móc khóa"]');
			const dt = new DataTransfer();
			stage.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt }));
		});
		await sleep(200);
		report.states.push(await auditState(page, "02a-dragover-highlight"));

		await dispatchRealDrop(page, LOGO_PNG);
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().waitFor({ timeout: 15000 });
		await sleep(1200);
		report.states.push(await auditState(page, "02b-after-real-drop"));

		// 3. Test Kiểu cắt -> Cắt theo ảnh -> Viền cắt slider drag (2.0 mm -> 0.5 mm)
		await page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first().click();
		await sleep(450);
		report.states.push(await auditState(page, "03a-vien-cat-2mm"));

		// Locate slider thumb and track; drag from 2.0 mm to 0.5 mm (left end!)
		const slider = page.locator('span.MuiSlider-root:visible').first();
		const sBox = await slider.boundingBox();
		const thumb = page.locator('span.MuiSlider-thumb:visible').first();
		const tBox = await thumb.boundingBox();
		console.log("  Slider box:", sBox, "Thumb box:", tBox);
		await page.mouse.move(tBox.x + tBox.width / 2, tBox.y + tBox.height / 2);
		await page.mouse.down();
		// Move slowly toward left (0.5 mm) and check mid-drag value!
		const targetX = sBox.x + 2;
		const startX = tBox.x + tBox.width / 2;
		const cy = tBox.y + tBox.height / 2;
		for (let i = 1; i <= 10; i++) {
			const x = startX + ((targetX - startX) * i) / 10;
			await page.mouse.move(x, cy);
			await sleep(45);
			if (i === 5) {
				const midVal = await page.locator('input[type="number"][aria-label="Viền cắt (mm)"]:visible').first().inputValue();
				console.log("  Mid-drag Viền cắt value:", midVal);
				report.states.push(await auditState(page, "03b-vien-cat-mid-drag"));
			}
		}
		await page.mouse.up();
		await sleep(900);
		const endVal = await page.locator('input[type="number"][aria-label="Viền cắt (mm)"]:visible').first().inputValue();
		console.log("  Post-drag Viền cắt value:", endVal);
		report.states.push(await auditState(page, "03c-vien-cat-thin-0.5mm"));

		// Also test 1.0 mm to compare visually with 0.5 mm and 2.0 mm
		const x1mm = sBox.x + sBox.width * ((1.0 - 0.5) / (6.0 - 0.5));
		await page.mouse.click(x1mm, cy);
		await sleep(900);
		const val1mm = await page.locator('input[type="number"][aria-label="Viền cắt (mm)"]:visible').first().inputValue();
		console.log("  1.0mm Viền cắt value:", val1mm);
		report.states.push(await auditState(page, "03d-vien-cat-1mm"));

		// 4. Test Khoen: ring-06 (dây bi) -> ring-03 (khoen tròn bạc) -> ring-07 (khoen tròn vàng) -> ring-08 (móc càng cua) -> ring-02 (móc bấm tròn)
		await page.locator("button:visible", { hasText: /^Khoen$/ }).first().click();
		await sleep(450);
		report.states.push(await auditState(page, "04a-khoen-ring06-daybi"));

		for (const r of [
			{ label: "Móc 3", file: "04b-khoen-ring03-tronbac" },
			{ label: "Móc 7", file: "04c-khoen-ring07-tronvang" },
			{ label: "Móc 8", file: "04d-khoen-ring08-cangcua" },
			{ label: "Móc 2", file: "04e-khoen-ring02-bamtron" },
		]) {
			await page.locator(`button[aria-label="${r.label}"]:visible`).first().click();
			await sleep(650);
			report.states.push(await auditState(page, r.file));
		}

		// Set back to Móc 7 (Gold split ring) or Móc 8 for A/B test
		await page.locator('button[aria-label="Móc 7"]:visible').first().click();
		await sleep(500);

		// 5. Thêm -> + So sánh A/B -> Variant B -> Khung có sẵn -> Tròn
		await page.locator('[data-builder-more-button="true"]:visible').first().click();
		await sleep(350);
		report.states.push(await auditState(page, "05a-more-menu"));
		await page.locator('li[role="menuitem"]:visible', { hasText: /So sánh A\/B/ }).first().click();
		await sleep(550);
		await page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first().click();
		await sleep(400);
		await page.locator("button:visible", { hasText: /Khung có sẵn/ }).first().click();
		await sleep(400);
		await page.locator('button[aria-label="Tròn"]:visible').first().click();
		await sleep(800);
		report.states.push(await auditState(page, "05b-variantB-circle"));

		// 6. Thêm -> Đối chiếu A/B
		await page.locator('[data-builder-more-button="true"]:visible').first().click();
		await sleep(350);
		await page.locator('li[role="menuitem"]:visible', { hasText: /Đối chiếu A\/B/ }).first().click();
		await sleep(1600);
		report.states.push(await auditState(page, "06-compare-AB-dialog"));
		await page.locator("button:visible", { hasText: /^Đóng$/ }).first().click();
		await sleep(400);

		// 7. Switch to PA A, open Xuất ảnh, click Xuất PNG, verify real share link + Sao chép!
		await page.locator('[data-variant-slot="A"]:visible').first().click();
		await sleep(500);
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().click();
		await sleep(400);
		await page.locator('button[data-export-choice="showcase"]:visible').first().click();
		await page.locator("button:visible", { hasText: /^Xuất PNG$/ }).first().waitFor({ timeout: 10000 });
		await sleep(900);
		report.states.push(await auditState(page, "07a-export-dialog-ready"));

		const dlPromise = page.waitForEvent("download", { timeout: 25000 }).catch(() => null);
		await page.locator("button:visible", { hasText: /^Xuất PNG$/ }).first().click();
		// Wait for link anchor "Mở link" to appear!
		const openLinkBtn = page.locator('a:visible', { hasText: /^Mở link$/ }).first();
		await openLinkBtn.waitFor({ timeout: 25000 });
		await sleep(500);
		const shareHref = await openLinkBtn.getAttribute("href");
		const dl = await dlPromise;
		if (dl) {
			await dl.saveAs(path.join(OUT_DIR, "preflight-export-A.png"));
		}
		report.states.push(await auditState(page, "07b-export-done-link-ready"));

		// Click Sao chép
		await page.locator("button:visible", { hasText: /^Sao chép$/ }).first().click();
		await sleep(400);
		const copiedVisible = await page.locator("button:visible", { hasText: /^Đã chép$/ }).count();
		report.states.push(await auditState(page, "07c-export-link-copied"));
		console.log(`  Share link generated: ${shareHref} | Đã chép visible: ${copiedVisible > 0}`);

		// Close ExportDialog
		await page.locator('button[aria-label="Đóng"]:visible').first().click();
		await sleep(400);

		// 8. Test Heart Frame
		await page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first().click();
		await sleep(350);
		await page.locator("button:visible", { hasText: /Khung có sẵn/ }).first().click();
		await sleep(350);
		await page.locator('button[aria-label="Trái tim"]:visible').first().click();
		await sleep(800);
		report.states.push(await auditState(page, "08-heart-frame"));

		// 9. Verify opening the generated share link in a BRAND NEW CLEAN profile!
		if (shareHref) {
			const cleanUrl = shareHref.startsWith("http")
				? shareHref.replace(/^https?:\/\/[^/]+/, "http://127.0.0.1:3001")
				: `http://127.0.0.1:3001${shareHref}`;
			const cleanProf = createCleanProfile("verify-link", downloadsDir);
			const ctx2 = await chromium.launchPersistentContext(cleanProf, {
				headless: false,
				channel: "chrome",
				viewport: null,
				ignoreDefaultArgs: ["--enable-automation", "--no-sandbox"],
				args: [
					"--window-size=540,992",
					"--window-position=720,-1100",
					`--app=${cleanUrl}`,
					"--hide-scrollbars",
					"--disable-features=Translate,TranslateUI",
					"--no-first-run",
					"--lang=vi",
				],
			});
			try {
				const p2 = ctx2.pages()[0];
				await p2.waitForLoadState("networkidle").catch(() => {});
				await sleep(3000);
				const hasTwoInLink = (await p2.locator('[data-variant-slot="B"]').count()) > 0;
				const readyText = await p2.locator("button:visible", { hasText: /Tải bản xem trước/ }).count();
				const linkAudit = await auditState(p2, "09-verify-share-link-clean-window");
				report.shareLinkTest = {
					originalHref: shareHref,
					testedUrl: cleanUrl,
					loadedReady: readyText > 0,
					opensTwoVariants: hasTwoInLink,
					audit: linkAudit,
				};
				console.log("  Clean-window link verification:", JSON.stringify({ loadedReady: readyText > 0, opensTwoVariants: hasTwoInLink }));
			} finally {
				await ctx2.close();
				fs.rmSync(cleanProf, { recursive: true, force: true });
			}
		}

		fs.writeFileSync(path.join(OUT_DIR, "preflight-verified-report.json"), JSON.stringify(report, null, 2));
		console.log("\n=== FULL PREFLIGHT VERIFICATION COMPLETE ===");
	} finally {
		await context.close();
		fs.rmSync(profileDir, { recursive: true, force: true });
	}
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
