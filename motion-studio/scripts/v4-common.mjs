import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const REPO_ROOT = "/Users/tin.phamv/work/personal/inut-design";
export const ASSETS_V3 = path.join(REPO_ROOT, "motion-studio/assets/v3");
export const FRONT_ARTWORK = path.join(ASSETS_V3, "bib-5k-front.png");
export const BACK_ARTWORK = path.join(ASSETS_V3, "bib-noodle-back.png");
export const OUTPUT_V4 = path.join(REPO_ROOT, "motion-studio/output/v4");
export const RAW_V4 = path.join(OUTPUT_V4, "raw");
export const CURSOR_HELPER =
	"/Users/tin.phamv/.config/agy-profiles/pro3/.gemini/antigravity-cli/brain/8a0b3041-64b3-4652-b8c2-3abe7615e66d/scratch/cursor_helper";

export const BUILDER_URL = "http://127.0.0.1:3123/builder/keychain";
export const WIN_X = 80;
export const WIN_Y = 33;
export const WIN_W = 500;
export const WIN_H = 887;

export function sleep(ms) {
	return new Promise((r) => setTimeout(r, ms));
}

export function ensureDirs() {
	fs.mkdirSync(RAW_V4, { recursive: true });
}

export function createCursorController() {
	const proc = spawn(CURSOR_HELPER, [], { stdio: ["pipe", "pipe", "inherit"] });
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

export async function getWindowMetrics(page) {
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

export async function bringChromeToFront() {
	try {
		execFileSync("osascript", ["-e", 'tell application "Google Chrome" to activate']);
	} catch {}
}

// Smooth cubic ease-in-out
function easeInOutCubic(t) {
	return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// Smooth quintic ease-in-out (slow start, faster middle across mica edge, slow landing)
function easeInOutQuint(t) {
	return t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
}

export class HumanPointer {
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

	async moveTo(targetX, targetY, durationMs = 450, arcPx = 8) {
		const startX = this.vx;
		const startY = this.vy;
		const dx = targetX - startX;
		const dy = targetY - startY;
		const steps = Math.max(8, Math.round(durationMs / 16));
		const startTime = performance.now();
		for (let i = 1; i <= steps; i++) {
			const rawT = i / steps;
			const t = easeInOutCubic(rawT);
			// Gentle natural arc perpendicular to path
			const len = Math.hypot(dx, dy) || 1;
			const nx = -dy / len;
			const ny = dx / len;
			const arc = Math.sin(rawT * Math.PI) * Math.min(arcPx, len * 0.08);
			const x = startX + dx * t + nx * arc;
			const y = startY + dy * t + ny * arc;
			this.vx = x;
			this.vy = y;
			const { sx, sy } = this.toScreen(x, y);
			this.cursor.warp(sx, sy);
			await this.page.mouse.move(x, y);
			const targetTime = startTime + (durationMs * i) / steps;
			const wait = targetTime - performance.now();
			if (wait > 1) await sleep(wait);
		}
	}

	async clickAt(x, y, { moveMs = 420, preClickMs = 70, holdMs = 55 } = {}) {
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

	async dragHorizontal(startX, startY, deltaX, durationMs = 1600, { preHoldMs = 300, postHoldMs = 120, easing = "quint" } = {}) {
		await this.moveTo(startX, startY, 380, 6);
		if (preHoldMs > 0) await sleep(preHoldMs);
		await this.page.mouse.down();
		await sleep(40);
		const steps = Math.max(24, Math.round(durationMs / 16));
		const t0 = performance.now();
		for (let i = 1; i <= steps; i++) {
			const rawT = i / steps;
			const eased = easing === "cubic" ? easeInOutCubic(rawT) : easeInOutQuint(rawT);
			const x = startX + deltaX * eased;
			// Keep horizontal axis clean (minimal natural micro-drift <= 1.5px)
			const y = startY + Math.sin(rawT * Math.PI) * 1.2;
			this.vx = x;
			this.vy = y;
			const { sx, sy } = this.toScreen(x, y);
			this.cursor.warp(sx, sy);
			await this.page.mouse.move(x, y);
			const targetTime = t0 + (durationMs * i) / steps;
			const wait = targetTime - performance.now();
			if (wait > 1) await sleep(wait);
		}
		if (postHoldMs > 0) await sleep(postHoldMs);
		await this.page.mouse.up();
	}
}

export function startScreenCapture(outputMovPath, metrics, durationSeconds = 11) {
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
	const startEpochMs = Date.now();
	const donePromise = new Promise((resolve) => {
		proc.once("exit", (code) => resolve({ code, stderr }));
	});
	return {
		proc,
		region,
		startEpochMs,
		async stop() {
			// Let screencapture finish its -V duration naturally so macOS finalizes the .mov cleanly
			return donePromise;
		},
	};
}
