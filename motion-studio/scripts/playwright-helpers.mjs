import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

export const DEFAULT_BASE_URL = process.env.KEYCHAIN_BASE_URL || "http://127.0.0.1:3000";
export const BUILDER_PATH = "/builder/keychain";

const BLOCKED_HOST_PATTERNS = [
	"google-analytics.com",
	"googletagmanager.com",
	"analytics.google.com",
	"umami.is",
	"cloud.umami.is",
	"clarity.ms",
	"connect.facebook.net",
	"doubleclick.net",
];

export function easeInOutCubic(t) {
	return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutCubic(t) {
	return 1 - Math.pow(1 - t, 3);
}

/**
 * Launches a local Chromium/Chrome browser with real GPU WebGL enabled
 * and strict network isolation (zero analytics, zero remote Sanity/order writes).
 */
export async function launchStudioContext({
	viewport,
	videoDir,
	videoSize,
	deviceScaleFactor = 1,
	isMobile = false,
	hasTouch = false,
}) {
	const browser = await chromium.launch({
		channel: "chrome",
		headless: true,
		args: [
			"--headless=new",
			"--use-gl=angle",
			"--use-angle=metal",
			"--enable-webgl",
			"--ignore-gpu-blocklist",
			"--disable-background-timer-throttling",
			"--disable-renderer-backgrounding",
		],
	});

	const context = await browser.newContext({
		viewport,
		deviceScaleFactor,
		isMobile,
		hasTouch,
		acceptDownloads: true,
		recordVideo: videoDir
			? {
					dir: videoDir,
					size: videoSize || viewport,
				}
			: undefined,
	});

	// Block analytics & remote mutation endpoints so zero data touches production
	await context.route("**/*", async (route) => {
		const req = route.request();
		const url = req.url();
		if (BLOCKED_HOST_PATTERNS.some((h) => url.includes(h))) {
			return route.abort();
		}
		if (url.includes("/api/keychain") && req.method() !== "GET") {
			return route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ ok: true, id: "local-studio-mock", mocked: true }),
			});
		}
		return route.continue();
	});

	const page = await context.newPage();
	return { browser, context, page };
}

/**
 * Waits for fonts, images, 3D WebGL canvas, and die-cut geometry to be idle and painted.
 */
export async function waitForBuilderReady(page) {
	await page.waitForSelector('canvas', { state: "visible", timeout: 30000 });
	// Hide Next.js dev-only indicator badge in studio captures (never touches app code)
	await page.addStyleTag({
		content: "nextjs-portal, #__next-build-watcher, [data-nextjs-toast] { display: none !important; opacity: 0 !important; }",
	}).catch(() => {});
	await page.evaluate(async () => {
		if (document.fonts && document.fonts.ready) {
			await document.fonts.ready;
		}
		await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
	});
	// Wait until no "Đang dựng" or "Đang phân tích" status is visible
	await page.waitForFunction(
		() => {
			const text = document.body.innerText || "";
			return (
				!text.includes("Đang dựng bản xem trước 3D") &&
				!text.includes("Đang tạo đường cắt") &&
				!text.includes("Đang phân tích viền") &&
				document.querySelectorAll("canvas").length > 0
			);
		},
		{ timeout: 30000 }
	);
	await waitFrames(page, 6);
}

export async function waitFrames(page, count = 3) {
	await page.evaluate(
		(n) =>
			new Promise((resolve) => {
				let i = 0;
				const step = () => {
					i++;
					if (i >= n) resolve();
					else requestAnimationFrame(step);
				};
				requestAnimationFrame(step);
			}),
		count
	);
}

export class TakeRecorder {
	constructor({ takeId, viewport, mediaSize }) {
		this.takeId = takeId;
		this.viewport = viewport;
		this.mediaSize = mediaSize;
		this.startedAt = performance.now();
		this.syncMarkerMs = 0;
		this.events = [];
		this.cursor = { x: Math.round(viewport.width * 0.5), y: Math.round(viewport.height * 0.5) };
	}

	nowMs() {
		return Math.round(performance.now() - this.startedAt);
	}

	tFromSync() {
		return Math.max(0, this.nowMs() - this.syncMarkerMs);
	}

	/**
	 * Marks a brief visual flash at top-left (24x24 bright magenta square for 100ms)
	 * so post-production can lock exact video-frame-to-event sync, and cuts before it.
	 */
	async emitSyncMarker(page) {
		await page.evaluate(() => {
			const el = document.createElement("div");
			el.id = "__studio_sync_marker__";
			el.style.cssText =
				"position:fixed;top:0;left:0;width:16px;height:16px;background:#ff00ff;z-index:999999;pointer-events:none;";
			document.body.appendChild(el);
		});
		await waitFrames(page, 2);
		this.syncMarkerMs = this.nowMs();
		this.record("sync-marker", "visual-sync-start", null, { marker: "visible" });
		await page.waitForTimeout(100);
		await page.evaluate(() => {
			document.getElementById("__studio_sync_marker__")?.remove();
		});
		await waitFrames(page, 2);
	}

	record(type, label, rect = null, meta = {}) {
		this.events.push({
			tMs: this.tFromSync(),
			rawMs: this.nowMs(),
			type,
			label,
			rect,
			cursor: { ...this.cursor },
			...meta,
		});
	}

	async moveCursor(page, targetX, targetY, durationMs = 360, steps = 22) {
		const startX = this.cursor.x;
		const startY = this.cursor.y;
		const stepDelay = Math.max(8, Math.round(durationMs / steps));
		for (let i = 1; i <= steps; i++) {
			const p = easeInOutCubic(i / steps);
			const x = startX + (targetX - startX) * p;
			const y = startY + (targetY - startY) * p;
			await page.mouse.move(x, y);
			this.cursor = { x: Math.round(x), y: Math.round(y) };
			if (i % 2 === 0 || i === steps) {
				this.record("pointer-move", "move", null);
			}
			await page.waitForTimeout(stepDelay);
		}
	}

	async clickLocator(page, locator, label, { moveMs = 340, holdMs = 80 } = {}) {
		await locator.scrollIntoViewIfNeeded();
		const box = await locator.boundingBox();
		if (!box) throw new Error(`Missing boundingBox for ${label}`);
		const cx = box.x + box.width / 2;
		const cy = box.y + box.height / 2;
		await this.moveCursor(page, cx, cy, moveMs);
		this.record("pointer-down", label, box);
		await page.mouse.down();
		await page.waitForTimeout(holdMs);
		await page.mouse.up();
		this.record("pointer-up", label, box);
		await waitFrames(page, 3);
		return box;
	}

	async dragCanvasOrbit(page, { dx, dy = 0, durationMs = 2600, steps = 90, label = "orbit-drag", startXRatio = 0.78, startYRatio = 0.52 }) {
		const canvas = page.locator("canvas").first();
		const box = await canvas.boundingBox();
		if (!box) throw new Error("3D canvas boundingBox not found");
		// Start safely inside canvas clear of toolbars/headers
		const startX = box.x + box.width * startXRatio;
		const startY = box.y + box.height * startYRatio;
		await this.moveCursor(page, startX, startY, 260);
		this.record("drag-start", label, box, { dx, dy });
		await page.mouse.down();
		const stepDelay = Math.max(12, Math.round(durationMs / steps));
		for (let i = 1; i <= steps; i++) {
			const p = easeInOutCubic(i / steps);
			const x = startX + dx * p;
			const y = startY + dy * p;
			await page.mouse.move(x, y);
			this.cursor = { x: Math.round(x), y: Math.round(y) };
			if (i % 3 === 0 || i === steps) {
				this.record("drag-move", label, box, { progress: +p.toFixed(3) });
			}
			await page.waitForTimeout(stepDelay);
		}
		await page.mouse.up();
		this.record("drag-end", label, box);
		await waitFrames(page, 4);
		return box;
	}

	save(outPath) {
		const payload = {
			takeId: this.takeId,
			viewport: this.viewport,
			mediaSize: this.mediaSize,
			syncMarkerMs: this.syncMarkerMs,
			durationMs: this.tFromSync(),
			events: this.events,
		};
		fs.writeFileSync(outPath, JSON.stringify(payload, null, 2));
		return payload;
	}
}

/**
 * Transcodes Playwright's raw WebM capture to CFR 30fps H.264 MP4 for exact frame-accurate
 * OffthreadVideo seeking in Remotion, and returns ffprobe metadata.
 */
export function transcodeWebmToCfrMp4(webmPath, mp4Path, { fps = 30 } = {}) {
	execFileSync(
		"ffmpeg",
		[
			"-y",
			"-i",
			webmPath,
			"-r",
			String(fps),
			"-c:v",
			"libx264",
			"-preset",
			"veryfast",
			"-crf",
			"14",
			"-pix_fmt",
			"yuv420p",
			"-movflags",
			"+faststart",
			"-an",
			mp4Path,
		],
		{ stdio: "pipe" }
	);
	return probeMedia(mp4Path);
}

export function probeMedia(filePath) {
	const out = execFileSync(
		"ffprobe",
		[
			"-v",
			"error",
			"-select_streams",
			"v:0",
			"-show_entries",
			"stream=width,height,r_frame_rate,avg_frame_rate,nb_frames,codec_name,pix_fmt,duration",
			"-show_entries",
			"format=duration,size",
			"-of",
			"json",
			filePath,
		],
		{ encoding: "utf8" }
	);
	return JSON.parse(out);
}
