import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import sharp from "sharp";
import { probeMedia } from "./playwright-helpers.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "..");
const ENTRY_POINT = path.join(STUDIO_ROOT, "src/index.ts");
const PUBLIC_DIR = path.join(STUDIO_ROOT, "captures");
const OUTPUT_DIR = path.join(STUDIO_ROOT, "output");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

const argOnly = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] || "all";

const JOBS_BY_GROUP = {
	poc: [
		{ id: "PocA-Stable", outName: "poc-6s-A-stable.mp4", cols: 4, rows: 3 },
		{ id: "PocB-Cinematic", outName: "poc-6s-B-cinematic.mp4", cols: 4, rows: 3 },
	],
	full: [
		{ id: "Full25s-Horizontal", outName: "inut-keychain-25s-horizontal-1800x1080.mp4", cols: 5, rows: 5 },
		{ id: "Full25s-Vertical", outName: "inut-keychain-25s-vertical-1080x1920.mp4", cols: 5, rows: 5 },
	],
};

async function generateContactSheet(mp4Path, sheetPath, { cols = 4, rows = 3, tileW = 440 } = {}) {
	const meta = probeMedia(mp4Path);
	const dur = parseFloat(meta.format?.duration || meta.streams?.[0]?.duration || "6");
	const stream = meta.streams?.[0];
	const aspect = (stream?.width || 1800) / (stream?.height || 1080);
	const tileH = Math.round(tileW / aspect);
	const totalTiles = cols * rows;
	const pad = 8;

	const composites = [];
	for (let i = 0; i < totalTiles; i++) {
		const t = totalTiles === 1 ? 0 : (i / (totalTiles - 1)) * Math.max(0.05, dur - 0.05);
		const frameNum = Math.round(t * 30);
		const buf = execFileSync(
			"ffmpeg",
			[
				"-v",
				"error",
				"-ss",
				t.toFixed(3),
				"-i",
				mp4Path,
				"-frames:v",
				"1",
				"-vf",
				`scale=${tileW}:${tileH}`,
				"-f",
				"image2pipe",
				"-vcodec",
				"png",
				"-",
			],
			{ maxBuffer: 20 * 1024 * 1024 }
		);
		const badgeSvg = Buffer.from(
			`<svg width="${tileW}" height="${tileH}" xmlns="http://www.w3.org/2000/svg">
				<rect x="8" y="8" width="138" height="24" rx="5" fill="rgba(16,17,22,0.78)" />
				<text x="16" y="24" font-family="Menlo, Monaco, monospace" font-size="13" font-weight="700" fill="#ffffff">${t.toFixed(2)}s  f=${frameNum}</text>
			</svg>`
		);
		const labeled = await sharp(buf).composite([{ input: badgeSvg, top: 0, left: 0 }]).png().toBuffer();
		const col = i % cols;
		const row = Math.floor(i / cols);
		composites.push({
			input: labeled,
			left: pad + col * (tileW + pad),
			top: pad + row * (tileH + pad),
		});
	}

	const sheetW = pad + cols * (tileW + pad);
	const sheetH = pad + rows * (tileH + pad);
	await sharp({
		create: {
			width: sheetW,
			height: sheetH,
			channels: 4,
			background: { r: 20, g: 21, b: 27, alpha: 1 },
		},
	})
		.composite(composites)
		.png({ compressionLevel: 6 })
		.toFile(sheetPath);
	return sheetPath;
}

function ensureFaststart(mp4Path) {
	const tmp = mp4Path.replace(/\.mp4$/, ".faststart.mp4");
	execFileSync(
		"ffmpeg",
		["-y", "-i", mp4Path, "-c", "copy", "-movflags", "+faststart", tmp],
		{ stdio: "pipe" }
	);
	fs.renameSync(tmp, mp4Path);
}

async function run() {
	const jobs =
		argOnly === "poc"
			? JOBS_BY_GROUP.poc
			: argOnly === "full"
				? JOBS_BY_GROUP.full
				: [...JOBS_BY_GROUP.poc, ...JOBS_BY_GROUP.full];

	console.log(`[RENDER] Bundling Remotion project (${ENTRY_POINT})...`);
	const serveUrl = await bundle({
		entryPoint: ENTRY_POINT,
		publicDir: PUBLIC_DIR,
	});

	const results = [];
	for (const job of jobs) {
		console.log(`[RENDER] Rendering ${job.id} -> ${job.outName}...`);
		const composition = await selectComposition({
			serveUrl,
			id: job.id,
		});
		const outPath = path.join(OUTPUT_DIR, job.outName);
		await renderMedia({
			composition,
			serveUrl,
			codec: "h264",
			pixelFormat: "yuv420p",
			crf: 18,
			outputLocation: outPath,
			muted: true,
			concurrency: 4,
		});
		ensureFaststart(outPath);
		const probe = probeMedia(outPath);
		const sheetPath = outPath.replace(/\.mp4$/, "-contact-sheet.png");
		await generateContactSheet(outPath, sheetPath, {
			cols: job.cols,
			rows: job.rows,
			tileW: composition.width > composition.height ? 440 : 260,
		});
		const stream = probe.streams?.[0];
		results.push({
			id: job.id,
			file: outPath,
			contactSheet: sheetPath,
			width: stream?.width,
			height: stream?.height,
			codec: stream?.codec_name,
			pixFmt: stream?.pix_fmt,
			fps: stream?.r_frame_rate,
			durationSec: Number(probe.format?.duration || stream?.duration || 0).toFixed(2),
			sizeMB: (Number(probe.format?.size || 0) / (1024 * 1024)).toFixed(2),
		});
		console.log(`[RENDER] Done ${job.id}:`, results[results.length - 1]);
	}

	const summaryPath = path.join(OUTPUT_DIR, `render-summary-${argOnly}.json`);
	fs.writeFileSync(summaryPath, JSON.stringify(results, null, 2));
	console.log(`[RENDER] Summary saved to ${summaryPath}`);
}

run().catch((err) => {
	console.error("[RENDER] Failed:", err);
	process.exit(1);
});
