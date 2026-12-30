import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { probeMedia } from "./playwright-helpers.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "..");
const OUTPUT_DIR = path.join(STUDIO_ROOT, "output");
const CAPTURES_DIR = path.join(STUDIO_ROOT, "captures");

const EXPECTED_MP4S = [
	{ file: "poc-6s-A-stable.mp4", w: 1800, h: 1080, dur: 6.0 },
	{ file: "poc-6s-B-cinematic.mp4", w: 1800, h: 1080, dur: 6.0 },
	{ file: "inut-keychain-25s-horizontal-1800x1080.mp4", w: 1800, h: 1080, dur: 25.0 },
	{ file: "inut-keychain-25s-vertical-1080x1920.mp4", w: 1080, h: 1920, dur: 25.0 },
];

function checkFaststart(mp4Path) {
	// Faststart puts 'moov' atom before 'mdat' in the first ~128KB of the file
	const fd = fs.openSync(mp4Path, "r");
	const buf = Buffer.alloc(131072);
	const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
	fs.closeSync(fd);
	const slice = buf.subarray(0, bytesRead);
	const moovIdx = slice.indexOf("moov");
	const mdatIdx = slice.indexOf("mdat");
	return moovIdx !== -1 && (mdatIdx === -1 || moovIdx < mdatIdx);
}

function checkMotionRatio(mp4Path, startSec, durSec) {
	const raw = execFileSync("ffmpeg", [
		"-v",
		"error",
		"-ss",
		String(startSec),
		"-t",
		String(durSec),
		"-i",
		mp4Path,
		"-vf",
		"scale=96:64",
		"-f",
		"rawvideo",
		"-pix_fmt",
		"gray",
		"-",
	]);
	const frameSize = 96 * 64;
	const n = Math.floor(raw.length / frameSize);
	let moving = 0;
	for (let i = 1; i < n; i++) {
		let diff = 0;
		for (let p = 0; p < frameSize; p++) {
			diff += Math.abs(raw[i * frameSize + p] - raw[(i - 1) * frameSize + p]);
		}
		if (diff / frameSize > 0.2) moving++;
	}
	return { framesChecked: n, movingPairs: moving, ratio: +(moving / Math.max(1, n - 1)).toFixed(3) };
}

const report = { verifiedAt: new Date().toISOString(), videos: [], proofs: [], ok: true };

for (const spec of EXPECTED_MP4S) {
	const fullPath = path.join(OUTPUT_DIR, spec.file);
	const sheetPath = fullPath.replace(/\.mp4$/, "-contact-sheet.png");
	if (!fs.existsSync(fullPath)) {
		report.ok = false;
		report.videos.push({ file: spec.file, error: "MISSING" });
		continue;
	}
	const meta = probeMedia(fullPath);
	const s = meta.streams?.[0];
	const dur = parseFloat(meta.format?.duration || s?.duration || "0");
	const faststart = checkFaststart(fullPath);
	const orbitWindow = spec.dur <= 7 ? [1.6, 2.8] : [14.8, 3.0];
	const motion = checkMotionRatio(fullPath, orbitWindow[0], orbitWindow[1]);
	const pass =
		s?.width === spec.w &&
		s?.height === spec.h &&
		s?.codec_name === "h264" &&
		s?.pix_fmt === "yuv420p" &&
		s?.r_frame_rate === "30/1" &&
		Math.abs(dur - spec.dur) <= 0.1 &&
		faststart &&
		fs.existsSync(sheetPath) &&
		motion.movingPairs >= 20;

	if (!pass) report.ok = false;
	report.videos.push({
		file: fullPath,
		contactSheet: sheetPath,
		width: s?.width,
		height: s?.height,
		codec: s?.codec_name,
		pixFmt: s?.pix_fmt,
		fps: s?.r_frame_rate,
		durationSec: +dur.toFixed(2),
		sizeMB: +(Number(meta.format?.size || 0) / (1024 * 1024)).toFixed(2),
		faststart,
		orbitMotion: motion,
		pass,
	});
}

for (const proofRel of [
	"desktop/proof-anngonnguky-2faces.png",
	"desktop/proof-chaybonennguoi-2faces.png",
]) {
	const p = path.join(CAPTURES_DIR, proofRel);
	const exists = fs.existsSync(p);
	if (!exists) report.ok = false;
	report.proofs.push({
		file: p,
		exists,
		sizeKB: exists ? Math.round(fs.statSync(p).size / 1024) : 0,
	});
}

const reportPath = path.join(OUTPUT_DIR, "qa-verification-report.json");
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exit(1);
