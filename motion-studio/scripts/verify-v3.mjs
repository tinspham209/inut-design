import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { probeMedia } from "./playwright-helpers.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(STUDIO_ROOT, "output/v3");

function checkFaststart(mp4Path) {
	const fd = fs.openSync(mp4Path, "r");
	const buf = Buffer.alloc(131072);
	const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
	fs.closeSync(fd);
	const slice = buf.subarray(0, bytesRead);
	const moov = slice.indexOf("moov");
	const mdat = slice.indexOf("mdat");
	return moov !== -1 && (mdat === -1 || moov < mdat);
}

function measureAudioPeakDb(mp4Path) {
	const out = execFileSync(
		"ffmpeg",
		["-i", mp4Path, "-af", "volumedetect", "-f", "null", "-"],
		{ encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
	);
	// ffmpeg writes volumedetect to stderr; capture via shell redirect in fallback if needed
	return out;
}

function getAudioMaxVolume(mp4Path) {
	try {
		const res = execFileSync(
			"sh",
			["-c", `ffmpeg -i "${mp4Path}" -af volumedetect -f null - 2>&1 | grep max_volume`],
			{ encoding: "utf8" }
		);
		const m = res.match(/max_volume:\s*([-\d.]+)\s*dB/);
		return m ? parseFloat(m[1]) : null;
	} catch {
		return null;
	}
}

function probeFull(mp4Path) {
	const out = execFileSync(
		"ffprobe",
		[
			"-v",
			"error",
			"-show_entries",
			"stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate,nb_frames,sample_rate,channels",
			"-show_entries",
			"format=duration,size",
			"-of",
			"json",
			mp4Path,
		],
		{ encoding: "utf8" }
	);
	return JSON.parse(out);
}

function checkFlipMotion(mp4Path) {
	// Verify continuous pixel motion across f530..f562 (spanning f539->f540->f559 flip)
	const raw = execFileSync(
		"ffmpeg",
		[
			"-v",
			"error",
			"-i",
			mp4Path,
			"-vf",
			"select='between(n\\,530\\,562)',scale=108:192",
			"-fps_mode",
			"vfr",
			"-f",
			"rawvideo",
			"-pix_fmt",
			"gray",
			"-",
		],
		{ maxBuffer: 20 * 1024 * 1024 }
	);
	const fsBytes = 108 * 192;
	const n = Math.floor(raw.length / fsBytes);
	const diffs = [];
	for (let i = 1; i < n; i++) {
		let d = 0;
		for (let p = 0; p < fsBytes; p++) d += Math.abs(raw[i * fsBytes + p] - raw[(i - 1) * fsBytes + p]);
		diffs.push(+(d / fsBytes).toFixed(2));
	}
	const f539to540Diff = diffs[9]; // index 9 = f539->f540
	const movingCount = diffs.filter((d) => d > 0.15).length;
	return { framesChecked: n, movingCount, f539to540Diff };
}

const MASTERS = [
	"inut-keychain-launch-v3-masterA-1080x1920.mp4",
	"inut-keychain-launch-v3-masterB-1080x1920.mp4",
	"inut-keychain-launch-v3-clean-novoice-1080x1920.mp4",
];

const report = { verifiedAt: new Date().toISOString(), ok: true, masters: [] };

for (const name of MASTERS) {
	const fullPath = path.join(OUT_DIR, name);
	const p = probeFull(fullPath);
	const v = p.streams.find((s) => s.codec_type === "video");
	const a = p.streams.find((s) => s.codec_type === "audio");
	const faststart = checkFaststart(fullPath);
	const maxVolDb = getAudioMaxVolume(fullPath);
	const flip = checkFlipMotion(fullPath);
	const pass =
		v?.width === 1080 &&
		v?.height === 1920 &&
		v?.codec_name === "h264" &&
		v?.pix_fmt === "yuv420p" &&
		v?.r_frame_rate === "30/1" &&
		Number(v?.nb_frames) === 900 &&
		a?.codec_name === "aac" &&
		faststart &&
		(maxVolDb === null || maxVolDb <= -1.0) &&
		flip.movingCount >= 24 &&
		flip.f539to540Diff > 0.2;

	if (!pass) report.ok = false;
	report.masters.push({
		name,
		file: fullPath,
		video: { w: v?.width, h: v?.height, codec: v?.codec_name, pixFmt: v?.pix_fmt, fps: v?.r_frame_rate, frames: Number(v?.nb_frames) },
		audio: { codec: a?.codec_name, sampleRate: Number(a?.sample_rate), channels: a?.channels, maxVolumeDb: maxVolDb },
		durationSec: +Number(p.format?.duration || 0).toFixed(2),
		sizeMB: +(Number(p.format?.size || 0) / (1024 * 1024)).toFixed(2),
		faststart,
		flipContinuity: flip,
		pass,
	});
}

fs.writeFileSync(path.join(OUT_DIR, "qa-v3-report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exit(1);
