import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "/Users/tin.phamv/work/personal/inut-design/motion-studio/node_modules/playwright/index.mjs";

const REPO = "/Users/tin.phamv/work/personal/inut-design";
const PREFLIGHT_DIR = path.join(REPO, "motion-studio/output/v6/preflight");
const LOGO_PNG = path.join(REPO, "motion-studio/assets/v5.2/inut-mascot-A-front.png");
const TARGET_URL = process.env.BUILDER_URL || "https://inutdesign.com/builder/keychain";

fs.mkdirSync(PREFLIGHT_DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function createCleanProfile(tag) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `inut-v6-probe-${tag}-`));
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

async function measureLayout(page, label) {
	const data = await page.evaluate(() => {
		const se = document.scrollingElement || document.documentElement;
		const body = document.body;
		const root = document.querySelector('[data-keychain-builder-root="true"]');
		const layoutMain = document.querySelector('[data-keychain-compact-layout="true"]');
		const nextDiv = document.getElementById("__next");
		const measureEl = (el, name) => {
			if (!el) return null;
			const cs = getComputedStyle(el);
			const r = el.getBoundingClientRect();
			return {
				name,
				tag: el.tagName,
				clientWidth: el.clientWidth,
				scrollWidth: el.scrollWidth,
				dx: el.scrollWidth - el.clientWidth,
				clientHeight: el.clientHeight,
				scrollHeight: el.scrollHeight,
				dy: el.scrollHeight - el.clientHeight,
				scrollLeft: el.scrollLeft,
				scrollTop: el.scrollTop,
				overflowX: cs.overflowX,
				overflowY: cs.overflowY,
				rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
			};
		};

		// Find ALL elements that actually have scrollable overflow AND visible scrollbars
		const scrollables = [];
		for (const el of document.querySelectorAll("*")) {
			const cs = getComputedStyle(el);
			const canScrollY = (cs.overflowY === "auto" || cs.overflowY === "scroll") && el.scrollHeight > el.clientHeight + 1;
			const canScrollX = (cs.overflowX === "auto" || cs.overflowX === "scroll") && el.scrollWidth > el.clientWidth + 1;
			if (canScrollY || canScrollX) {
				const r = el.getBoundingClientRect();
				if (r.width > 0 && r.height > 0) {
					scrollables.push({
						tag: el.tagName,
						role: el.getAttribute("role"),
						aria: el.getAttribute("aria-label"),
						dataAttrs: Array.from(el.attributes).filter((a) => a.name.startsWith("data-")).map((a) => `${a.name}=${a.value}`),
						dx: el.scrollWidth - el.clientWidth,
						dy: el.scrollHeight - el.clientHeight,
						overflowX: cs.overflowX,
						overflowY: cs.overflowY,
						scrollbarWidth: cs.scrollbarWidth,
						rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
					});
				}
			}
		}

		// Also check bottom buttons clipping
		const chooseBtn = document.querySelector('[data-primary-cta]');
		const pasteBtn = document.querySelector('[data-secondary-cta]');
		const rectOf = (el) => {
			if (!el) return null;
			const r = el.getBoundingClientRect();
			return {
				text: el.textContent?.trim(),
				x: Math.round(r.x),
				y: Math.round(r.y),
				w: Math.round(r.width),
				h: Math.round(r.height),
				bottom: Math.round(r.bottom),
				clippedBottom: r.bottom > window.innerHeight + 0.5,
				clippedRight: r.right > window.innerWidth + 0.5,
			};
		};

		return {
			url: location.href,
			title: document.title,
			window: {
				screenX: window.screenX,
				screenY: window.screenY,
				outerWidth: window.outerWidth,
				outerHeight: window.outerHeight,
				innerWidth: window.innerWidth,
				innerHeight: window.innerHeight,
				dpr: window.devicePixelRatio,
				chromeTop: window.outerHeight - window.innerHeight,
			},
			scrollingElement: measureEl(se, "scrollingElement"),
			body: measureEl(body, "body"),
			nextDiv: measureEl(nextDiv, "__next"),
			layoutMain: measureEl(layoutMain, "layoutMain"),
			builderRoot: measureEl(root, "builderRoot"),
			primaryCta: rectOf(chooseBtn),
			secondaryCta: rectOf(pasteBtn),
			scrollables,
		};
	});
	console.log(`\n--- [${label}] ---`);
	console.log(`  URL: ${data.url}`);
	console.log(`  Window: outer=${data.window.outerWidth}x${data.window.outerHeight} inner=${data.window.innerWidth}x${data.window.innerHeight} dpr=${data.window.dpr} pos=(${data.window.screenX},${data.window.screenY}) chromeTop=${data.window.chromeTop}`);
	console.log(`  scrollingElement: cw=${data.scrollingElement?.clientWidth} sw=${data.scrollingElement?.scrollWidth} (dx=${data.scrollingElement?.dx}) ch=${data.scrollingElement?.clientHeight} sh=${data.scrollingElement?.scrollHeight} (dy=${data.scrollingElement?.dy}) scroll=(${data.scrollingElement?.scrollLeft},${data.scrollingElement?.scrollTop})`);
	console.log(`  builderRoot: cw=${data.builderRoot?.clientWidth} sw=${data.builderRoot?.scrollWidth} ch=${data.builderRoot?.clientHeight} sh=${data.builderRoot?.scrollHeight}`);
	console.log(`  primaryCta:`, JSON.stringify(data.primaryCta));
	console.log(`  secondaryCta:`, JSON.stringify(data.secondaryCta));
	console.log(`  scrollables (${data.scrollables.length}):`, JSON.stringify(data.scrollables));
	return data;
}

function captureWindowPng(win, outPng) {
	const region = `${Math.round(win.screenX)},${Math.round(win.screenY)},${Math.round(win.outerWidth)},${Math.round(win.outerHeight)}`;
	execFileSync("/usr/sbin/screencapture", ["-x", "-R", region, outPng]);
	return region;
}

async function runProbe({ name, winX, winY, winW, winH, useAppMode = false }) {
	console.log(`\n================ PROBE: ${name} (${winW}x${winH} at ${winX},${winY} app=${useAppMode}) ================`);
	const profileDir = createCleanProfile(name);
	const args = [
		`--window-size=${winW},${winH}`,
		`--window-position=${winX},${winY}`,
		"--disable-features=Translate,TranslateUI",
		"--disable-translate",
		"--disable-notifications",
		"--no-first-run",
		"--no-default-browser-check",
		"--lang=vi",
	];
	if (useAppMode) {
		args.push(`--app=${TARGET_URL}`);
	}

	const context = await chromium.launchPersistentContext(profileDir, {
		headless: false,
		channel: "chrome",
		viewport: null,
		locale: "vi-VN",
		permissions: ["clipboard-read", "clipboard-write"],
		ignoreDefaultArgs: ["--enable-automation", "--no-sandbox"],
		args,
	});

	const report = { name, config: { winX, winY, winW, winH, useAppMode, url: TARGET_URL }, states: {} };
	try {
		const page = context.pages()[0] || (await context.newPage());
		if (!useAppMode) {
			await page.goto(TARGET_URL, { waitUntil: "networkidle", timeout: 45000 });
		} else {
			await page.waitForLoadState("networkidle", { timeout: 45000 }).catch(() => {});
		}
		await sleep(2200);
		try {
			execFileSync("osascript", ["-e", 'tell application "Google Chrome" to activate']);
		} catch {}
		await sleep(400);

		const initial = await measureLayout(page, `${name}:01_initial_loaded`);
		report.states.initial = initial;
		captureWindowPng(initial.window, path.join(PREFLIGHT_DIR, `${name}-01-initial.png`));
		await page.screenshot({ path: path.join(PREFLIGHT_DIR, `${name}-01-initial-pw.png`) });

		// Check if Menlo / login redirect blocked us
		if (!initial.url.includes("inutdesign.com/builder/keychain") && !initial.url.includes("127.0.0.1")) {
			console.log(`  !! REDIRECTED TO: ${initial.url}`);
			return report;
		}

		// Clear demo sample to reach empty Chọn ảnh / Dán state
		const anhTab = page.locator("button:visible", { hasText: /^Ảnh$/ }).first();
		if (await anhTab.count()) {
			await anhTab.click();
			await sleep(400);
			const clearBtn = page.locator('button[aria-label="Xóa ảnh mặt trước"]:visible').first();
			if (await clearBtn.count()) {
				await clearBtn.click();
				await sleep(400);
			}
			const collapseBtn = page.locator('button[aria-label="Thu gọn bảng tùy chỉnh"]:visible').first();
			if (await collapseBtn.count()) {
				await collapseBtn.click();
				await sleep(450);
			}
		}

		const emptyState = await measureLayout(page, `${name}:02_empty_choose_paste`);
		report.states.empty = emptyState;
		captureWindowPng(emptyState.window, path.join(PREFLIGHT_DIR, `${name}-02-empty.png`));

		// Hover + move across empty state to verify (0,0) scroll stability
		await page.mouse.move(emptyState.window.innerWidth * 0.5, emptyState.window.innerHeight * 0.5);
		await sleep(150);
		await page.mouse.move(emptyState.window.innerWidth - 4, emptyState.window.innerHeight - 10);
		await sleep(250);
		const emptyHover = await measureLayout(page, `${name}:02b_empty_edge_hover`);
		report.states.emptyHover = emptyHover;
		captureWindowPng(emptyHover.window, path.join(PREFLIGHT_DIR, `${name}-02b-empty-hover.png`));

		// Upload PNG via file input (for quick preflight of subsequent states)
		const fileInput = page.locator('input[type="file"]').first();
		await fileInput.setInputFiles(LOGO_PNG);
		await page.locator("button:visible", { hasText: /Tải bản xem trước/ }).first().waitFor({ timeout: 15000 });
		await sleep(1200);
		const afterUpload = await measureLayout(page, `${name}:03_after_upload`);
		report.states.afterUpload = afterUpload;
		captureWindowPng(afterUpload.window, path.join(PREFLIGHT_DIR, `${name}-03-uploaded.png`));

		// Open Kiểu cắt -> Viền cắt
		await page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first().click();
		await sleep(500);
		const cutState = await measureLayout(page, `${name}:04_kieu_cat_vien`);
		report.states.cut = cutState;
		captureWindowPng(cutState.window, path.join(PREFLIGHT_DIR, `${name}-04-cut.png`));

		// Open Khoen
		await page.locator("button:visible", { hasText: /^Khoen$/ }).first().click();
		await sleep(500);
		const khoenState = await measureLayout(page, `${name}:05_khoen`);
		report.states.khoen = khoenState;
		captureWindowPng(khoenState.window, path.join(PREFLIGHT_DIR, `${name}-05-khoen.png`));

		// Open Thêm -> + So sánh A/B -> create B -> change B to Khung có sẵn -> Tròn
		await page.locator('[data-builder-more-button="true"]:visible').first().click();
		await sleep(400);
		const menuState = await measureLayout(page, `${name}:06_more_menu`);
		report.states.moreMenu = menuState;
		captureWindowPng(menuState.window, path.join(PREFLIGHT_DIR, `${name}-06-more-menu.png`));

		await page.locator('li[role="menuitem"]:visible', { hasText: /So sánh A\/B/ }).first().click();
		await sleep(600);
		await page.locator("button:visible", { hasText: /^Kiểu cắt$/ }).first().click();
		await sleep(450);
		await page.locator("button:visible", { hasText: /Khung có sẵn/ }).first().click();
		await sleep(450);
		await page.locator('button[aria-label="Tròn"]:visible').first().click();
		await sleep(700);
		const variantBState = await measureLayout(page, `${name}:07_variant_B_circle`);
		report.states.variantB = variantBState;
		captureWindowPng(variantBState.window, path.join(PREFLIGHT_DIR, `${name}-07-variantB-circle.png`));

		// Open Thêm -> Đối chiếu A/B
		await page.locator('[data-builder-more-button="true"]:visible').first().click();
		await sleep(350);
		await page.locator('li[role="menuitem"]:visible', { hasText: /Đối chiếu A\/B/ }).first().click();
		await sleep(1800);
		const compareState = await measureLayout(page, `${name}:08_compare_dialog`);
		report.states.compare = compareState;
		captureWindowPng(compareState.window, path.join(PREFLIGHT_DIR, `${name}-08-compare.png`));

		// Close compare dialog
		await page.locator('button:visible', { hasText: /^Đóng$/ }).first().click();
		await sleep(400);

		// Test Heart frame
		await page.locator('button[aria-label="Trái tim"]:visible').first().click();
		await sleep(700);
		const heartState = await measureLayout(page, `${name}:09_heart_frame`);
		report.states.heart = heartState;
		captureWindowPng(heartState.window, path.join(PREFLIGHT_DIR, `${name}-09-heart.png`));

		return report;
	} finally {
		await context.close();
		fs.rmSync(profileDir, { recursive: true, force: true });
	}
}

async function main() {
	const results = [];
	// Probe 1: 540x960 pure CSS content viewport in --app mode on Display 3 (2048x1152 @ 2x)
	// Chrome --app title bar is ~28pt -> 540x988 window gives ~540x960 CSS px viewport (1080x1920 physical px!)
	results.push(
		await runProbe({
			name: "live-app-540x960-disp3",
			winX: 100,
			winY: -1100,
			winW: 540,
			winH: 988,
			useAppMode: true,
		})
	);

	// Probe 2: Also test 540x887 normal Chrome on Main Display (for comparison with V5.2!)
	results.push(
		await runProbe({
			name: "live-norm-540x887-main",
			winX: 80,
			winY: 33,
			winW: 540,
			winH: 887,
			useAppMode: false,
		})
	);

	fs.writeFileSync(path.join(PREFLIGHT_DIR, "preflight-report.json"), JSON.stringify(results, null, 2));
	console.log("\nSaved preflight report:", path.join(PREFLIGHT_DIR, "preflight-report.json"));
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
