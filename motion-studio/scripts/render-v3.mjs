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
const OUT_DIR = path.join(STUDIO_ROOT, "output/v3");
fs.mkdirSync(OUT_DIR, { recursive: true });

const argOnly = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] || "proofs";

const JOBS = {
	proofs: [
		{
			id: "V3-Proof-Opening-0to5s",
			outName: "v3-proof-opening-0to5s.mp4",
			frames: [0, 9, 18, 45, 74, 78, 92, 105, 130, 148],
		},
		{
			id: "V3-Proof-Reveal-11to21s",
			outName: "v3-proof-reveal-11to21s.mp4",
			frames: [0, 45, 72, 95, 120, 185, 209, 210, 216, 224, 229, 260, 300],
		},
	],
	masters: [
		{
			id: "V3-MasterA-Voiced",
			outName: "inut-keychain-launch-v3-masterA-1080x1920.mp4",
			frames: [0, 18, 74, 98, 175, 225, 285, 286, 390, 405, 539, 540, 546, 559, 600, 675, 728, 820, 884, 899],
		},
		{
			id: "V3-MasterB-Voiced",
			outName: "inut-keychain-launch-v3-masterB-1080x1920.mp4",
			frames: [0, 18, 45, 74, 98, 285, 286, 539, 559, 728, 820, 899],
		},
		{
			id: "V3-MasterA-CleanNoVoice",
			outName: "inut-keychain-launch-v3-clean-novoice-1080x1920.mp4",
			frames: [0, 74, 285, 286, 546, 559, 728, 820],
		},
	],
	thao: [
		{
			id: "V3-MasterA-Thao",
			outName: "inut-keychain-launch-v3-masterA-thao-1080x1920.mp4",
			frames: [0, 18, 74, 98, 175, 225, 285, 286, 390, 405, 539, 540, 546, 559, 600, 675, 728, 820, 884, 899],
		},
		{
			id: "V3-MasterB-Thao",
			outName: "inut-keychain-launch-v3-masterB-thao-1080x1920.mp4",
			frames: [0, 18, 45, 74, 98, 285, 286, 539, 559, 728, 820, 899],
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

async function generateFrameSheet(mp4Path, frameIndices, sheetPath, { cols = 5, tileW = 260 } = {}) {
	const tileH = Math.round((tileW * 1920) / 1080);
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
		const badge = Buffer.from(
			`<svg width="${tileW}" height="${tileH}" xmlns="http://www.w3.org/2000/svg">
				<rect x="6" y="6" width="132" height="22" rx="5" fill="rgba(16,17,22,0.82)" />
				<text x="12" y="21" font-family="Menlo, Monaco, monospace" font-size="12" font-weight="700" fill="#fff">f=${String(f).padStart(3, "0")}  ${t}s</text>
			</svg>`
		);
		const labeled = await sharp(buf).composite([{ input: badge, top: 0, left: 0 }]).png().toBuffer();
		composites.push({
			input: labeled,
			left: pad + (i % cols) * (tileW + pad),
			top: pad + Math.floor(i / cols) * (tileH + pad),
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
		argOnly === "proofs"
			? JOBS.proofs
			: argOnly === "masters"
				? JOBS.masters
				: argOnly === "thao"
					? JOBS.thao
					: [...JOBS.proofs, ...JOBS.masters, ...JOBS.thao];
	console.log(`[V3-RENDER] Bundling ${ENTRY_POINT}...`);
	const serveUrl = await bundle({ entryPoint: ENTRY_POINT, publicDir: PUBLIC_DIR });

	const summary = [];
	for (const job of jobs) {
		console.log(`[V3-RENDER] Rendering ${job.id} -> ${job.outName}...`);
		const composition = await selectComposition({ serveUrl, id: job.id });
		const outPath = path.join(OUT_DIR, job.outName);
		await renderMedia({
			composition,
			serveUrl,
			codec: "h264",
			pixelFormat: "yuv420p",
			crf: 17,
			outputLocation: outPath,
			muted: false,
			concurrency: 4,
		});
		ensureFaststart(outPath);
		const probe = probeMedia(outPath);
		const sheetPath = outPath.replace(/\.mp4$/, "-sheet.png");
		await generateFrameSheet(outPath, job.frames, sheetPath, {
			cols: job.frames.length <= 12 ? 4 : 5,
			tileW: 250,
		});
		const stream = probe.streams?.[0];
		summary.push({
			id: job.id,
			file: outPath,
			sheet: sheetPath,
			width: stream?.width,
			height: stream?.height,
			fps: stream?.r_frame_rate,
			nbFrames: Number(stream?.nb_frames),
			durationSec: Number(probe.format?.duration || stream?.duration || 0).toFixed(2),
			sizeMB: (Number(probe.format?.size || 0) / (1024 * 1024)).toFixed(2),
		});
		console.log(`[V3-RENDER] Done ${job.id}:`, summary[summary.length - 1]);
	}

	fs.writeFileSync(path.join(OUT_DIR, `render-summary-${argOnly}.json`), JSON.stringify(summary, null, 2));
}

run().catch((err) => {
	console.error("[V3-RENDER] Failed:", err);
	process.exit(1);
});
