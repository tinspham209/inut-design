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
const OUT_DIR = path.join(STUDIO_ROOT, "output/v2");
fs.mkdirSync(OUT_DIR, { recursive: true });

const argOnly = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] || "proof";

const JOBS = {
	proof: [
		{
			id: "V2-Proof8s-Vertical",
			outName: "inut-keychain-v2-proof-8s-vertical-1080x1920.mp4",
			transitionFrames: [59, 60, 67, 68, 194, 195, 196, 197],
		},
	],
	final: [
		{
			id: "V2-15s-Vertical",
			outName: "inut-keychain-v2-15s-vertical-1080x1920.mp4",
			muted: true,
			transitionFrames: [0, 59, 60, 67, 68, 150, 194, 195, 196, 197, 252, 275, 299, 324, 348, 360, 449],
		},
		{
			id: "V2-15s-Horizontal",
			outName: "inut-keychain-v2-15s-horizontal-1800x1080.mp4",
			muted: true,
			transitionFrames: [0, 59, 60, 67, 68, 150, 194, 195, 196, 197, 252, 275, 299, 324, 348, 360, 449],
		},
	],
	voiced: [
		{
			id: "V2-20s-Voiced-Vertical",
			outName: "inut-keychain-v2-20s-voiced-vertical-1080x1920.mp4",
			muted: false,
			transitionFrames: [0, 105, 106, 114, 243, 302, 303, 344, 412, 478, 490, 599],
		},
		{
			id: "V2-20s-Voiced-Horizontal",
			outName: "inut-keychain-v2-20s-voiced-horizontal-1800x1080.mp4",
			muted: false,
			transitionFrames: [0, 105, 106, 114, 243, 302, 303, 344, 412, 478, 490, 599],
		},
	],
};

function ensureFaststart(mp4Path) {
	const tmp = mp4Path.replace(/\.mp4$/, ".faststart.mp4");
	execFileSync("ffmpeg", ["-y", "-i", mp4Path, "-c", "copy", "-movflags", "+faststart", tmp], {
		stdio: "pipe",
	});
	fs.renameSync(tmp, mp4Path);
}

async function generateFrameContactSheet(mp4Path, frameIndices, sheetPath, { cols = 4, tileW = 360 } = {}) {
	const meta = probeMedia(mp4Path);
	const stream = meta.streams?.[0];
	const aspect = (stream?.width || 1080) / (stream?.height || 1920);
	const tileH = Math.round(tileW / aspect);
	const pad = 8;
	const rows = Math.ceil(frameIndices.length / cols);

	const composites = [];
	for (let i = 0; i < frameIndices.length; i++) {
		const f = frameIndices[i];
		const t = (f / 30).toFixed(2);
		const buf = execFileSync(
			"ffmpeg",
			[
				"-v",
				"error",
				"-i",
				mp4Path,
				"-vf",
				`select=eq(n\\,${f}),scale=${tileW}:${tileH}`,
				"-fps_mode",
				"vfr",
				"-frames:v",
				"1",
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
				<rect x="8" y="8" width="136" height="24" rx="5" fill="rgba(16,17,22,0.82)" />
				<text x="16" y="24" font-family="Menlo, Monaco, monospace" font-size="13" font-weight="700" fill="#ffffff">f=${String(f).padStart(3, "0")}  ${t}s</text>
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

	await sharp({
		create: {
			width: pad + cols * (tileW + pad),
			height: pad + rows * (tileH + pad),
			channels: 4,
			background: { r: 20, g: 21, b: 27, alpha: 1 },
		},
	})
		.composite(composites)
		.png({ compressionLevel: 6 })
		.toFile(sheetPath);
}

async function run() {
	const jobs =
		argOnly === "proof"
			? JOBS.proof
			: argOnly === "final"
				? JOBS.final
				: argOnly === "voiced"
					? JOBS.voiced
					: [...JOBS.proof, ...JOBS.final, ...JOBS.voiced];
	console.log(`[V2-RENDER] Bundling ${ENTRY_POINT}...`);
	const serveUrl = await bundle({ entryPoint: ENTRY_POINT, publicDir: PUBLIC_DIR });

	const summary = [];
	for (const job of jobs) {
		console.log(`[V2-RENDER] Rendering ${job.id} -> ${job.outName}...`);
		const composition = await selectComposition({ serveUrl, id: job.id });
		const outPath = path.join(OUT_DIR, job.outName);
		await renderMedia({
			composition,
			serveUrl,
			codec: "h264",
			pixelFormat: "yuv420p",
			crf: 17,
			outputLocation: outPath,
			muted: job.muted ?? true,
			concurrency: 4,
		});
		ensureFaststart(outPath);
		const probe = probeMedia(outPath);
		const stream = probe.streams?.[0];
		const sheetPath = outPath.replace(/\.mp4$/, "-transitions-sheet.png");
		await generateFrameContactSheet(outPath, job.transitionFrames, sheetPath, {
			cols: job.transitionFrames.length <= 8 ? 4 : 5,
			tileW: composition.width > composition.height ? 420 : 280,
		});
		summary.push({
			id: job.id,
			file: outPath,
			contactSheet: sheetPath,
			width: stream?.width,
			height: stream?.height,
			codec: stream?.codec_name,
			pixFmt: stream?.pix_fmt,
			fps: stream?.r_frame_rate,
			nbFrames: Number(stream?.nb_frames),
			durationSec: Number(probe.format?.duration || stream?.duration || 0).toFixed(2),
			sizeMB: (Number(probe.format?.size || 0) / (1024 * 1024)).toFixed(2),
		});
		console.log(`[V2-RENDER] Done ${job.id}:`, summary[summary.length - 1]);
	}

	fs.writeFileSync(path.join(OUT_DIR, `render-summary-${argOnly}.json`), JSON.stringify(summary, null, 2));
}

run().catch((err) => {
	console.error("[V2-RENDER] Failed:", err);
	process.exit(1);
});
