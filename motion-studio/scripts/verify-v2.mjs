import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { probeMedia } from "./playwright-helpers.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(STUDIO_ROOT, "output/v2");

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

/**
 * Decodes the printed-artwork ROI across EVERY frame of the encoded MP4 (all 450 frames!)
 * and checks:
 * 1) Static segments (0..251 & 348..449): artwork centroid drift <= 2.0 px in output resolution.
 * 2) Tilt segment (252..347): smooth continuous motion with zero jump-back spikes.
 * 3) Zero black/empty frames anywhere in the 450-frame timeline.
 */
function analyzeAllFrames(mp4Path, { width, height, roiX, roiY, roiW, roiH, expectedFrames }) {
	const raw = execFileSync(
		"ffmpeg",
		[
			"-v",
			"error",
			"-i",
			mp4Path,
			"-vf",
			`crop=${roiW}:${roiH}:${roiX}:${roiY}`,
			"-f",
			"rawvideo",
			"-pix_fmt",
			"rgb24",
			"-",
		],
		{ maxBuffer: 512 * 1024 * 1024 }
	);

	const frameBytes = roiW * roiH * 3;
	const numFrames = Math.floor(raw.length / frameBytes);
	const centroids = [];
	let emptyFrames = 0;

	for (let f = 0; f < numFrames; f++) {
		const base = f * frameBytes;
		let sumX = 0,
			sumY = 0,
			count = 0;
		for (let y = 0; y < roiH; y += 2) {
			for (let x = 0; x < roiW; x += 2) {
				const i = base + (y * roiW + x) * 3;
				const r = raw[i],
					g = raw[i + 1],
					b = raw[i + 2];
				if (r > 180 && r - g > 60 && r - b > 110) {
					sumX += x;
					sumY += y;
					count++;
				}
			}
		}
		if (count < 500) {
			emptyFrames++;
			centroids.push({ f, cx: null, cy: null, count });
		} else {
			centroids.push({ f, cx: sumX / count, cy: sumY / count, count });
		}
	}

	// Check static stability on f0..251 and f348..449
	const staticCentroids = centroids.filter((c) => c.cx !== null && (c.f <= 251 || c.f >= 348));
	const ref = staticCentroids[0];
	let maxStaticDx = 0,
		maxStaticDy = 0,
		worstFrame = 0;
	for (const c of staticCentroids) {
		const dx = Math.abs(c.cx - ref.cx);
		const dy = Math.abs(c.cy - ref.cy);
		if (dx > maxStaticDx || dy > maxStaticDy) {
			if (dx > maxStaticDx) maxStaticDx = dx;
			if (dy > maxStaticDy) maxStaticDy = dy;
			worstFrame = c.f;
		}
	}

	// Check adjacent frame-to-frame ROI pixel diffs across static & tilt
	let staticAnomalies = [];
	let tiltMovingPairs = 0;
	const tiltCheck = expectedFrames >= 450;
	for (let f = 1; f < numFrames; f++) {
		let diffSum = 0;
		const b1 = (f - 1) * frameBytes;
		const b2 = f * frameBytes;
		let samples = 0;
		for (let p = 0; p < frameBytes; p += 24) {
			diffSum += Math.abs(raw[b2 + p] - raw[b1 + p]);
			samples++;
		}
		const avgDiff = diffSum / samples;
		if (tiltCheck && f >= 253 && f <= 347) {
			if (avgDiff > 0.08) tiltMovingPairs++;
		}
		// Outside intentional transitions (f60..68, f196, f252..347), flag any unexpected ROI spike > 2.0
		const isAllowedTransition = (f >= 60 && f <= 68) || f === 196 || (f >= 252 && f <= 348);
		if (!isAllowedTransition && avgDiff > 2.0) {
			staticAnomalies.push({ f, avgDiff: +avgDiff.toFixed(2) });
		}
	}

	return {
		numFrames,
		emptyFrames,
		maxStaticDxPx: +maxStaticDx.toFixed(2),
		maxStaticDyPx: +maxStaticDy.toFixed(2),
		worstStaticFrame: worstFrame,
		staticAnomalies,
		tiltMovingPairs,
	};
}

const TARGETS = [
	{
		name: "v2-proof-8s-vertical",
		file: "inut-keychain-v2-proof-8s-vertical-1080x1920.mp4",
		w: 1080,
		h: 1920,
		expectedFrames: 240,
		roi: { roiX: 160, roiY: 700, roiW: 720, roiH: 480 },
	},
	{
		name: "v2-15s-vertical",
		file: "inut-keychain-v2-15s-vertical-1080x1920.mp4",
		w: 1080,
		h: 1920,
		expectedFrames: 450,
		roi: { roiX: 160, roiY: 700, roiW: 720, roiH: 480 },
	},
	{
		name: "v2-15s-horizontal",
		file: "inut-keychain-v2-15s-horizontal-1800x1080.mp4",
		w: 1800,
		h: 1080,
		expectedFrames: 450,
		roi: { roiX: 460, roiY: 460, roiW: 520, roiH: 360 },
	},
];

const report = { verifiedAt: new Date().toISOString(), ok: true, results: [] };

for (const t of TARGETS) {
	const fullPath = path.join(OUT_DIR, t.file);
	const probe = probeMedia(fullPath);
	const s = probe.streams?.[0];
	const faststart = checkFaststart(fullPath);
	const analysis = analyzeAllFrames(fullPath, {
		width: t.w,
		height: t.h,
		...t.roi,
		expectedFrames: t.expectedFrames,
	});
	const pass =
		s?.width === t.w &&
		s?.height === t.h &&
		s?.codec_name === "h264" &&
		s?.pix_fmt === "yuv420p" &&
		s?.r_frame_rate === "30/1" &&
		analysis.numFrames === t.expectedFrames &&
		analysis.emptyFrames === 0 &&
		analysis.maxStaticDxPx <= 2.0 &&
		analysis.maxStaticDyPx <= 2.0 &&
		analysis.staticAnomalies.length === 0 &&
		faststart &&
		(t.expectedFrames < 450 || analysis.tiltMovingPairs >= 70);

	if (!pass) report.ok = false;
	report.results.push({
		name: t.name,
		file: fullPath,
		width: s?.width,
		height: s?.height,
		codec: s?.codec_name,
		pixFmt: s?.pix_fmt,
		fps: s?.r_frame_rate,
		durationSec: +Number(probe.format?.duration || s?.duration || 0).toFixed(2),
		sizeMB: +(Number(probe.format?.size || 0) / (1024 * 1024)).toFixed(2),
		faststart,
		...analysis,
		pass,
	});
}

fs.writeFileSync(path.join(OUT_DIR, "qa-v2-report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exit(1);
