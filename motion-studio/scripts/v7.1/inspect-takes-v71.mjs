import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const REPO = "/Users/tin.phamv/work/personal/inut-design";
const RAW_DIR = path.join(REPO, "motion-studio/output/v7.1/raw");
const WORK = "/tmp/v71-work";
const INSPECT_DIR = path.join(WORK, "inspect");
fs.mkdirSync(INSPECT_DIR, { recursive: true });

execFileSync("swiftc", ["-O", "/tmp/strip_helper.swift", "-o", "/tmp/strip_helper"], { stdio: "inherit" });

function decodeTake(movPath, outDir) {
	if (fs.existsSync(path.join(outDir, "f_0050.png"))) {
		const count = fs.readdirSync(outDir).filter((f) => f.endsWith(".png")).length;
		console.log(`Already decoded ${path.basename(movPath)} -> ${count} frames`);
		return count;
	}
	fs.rmSync(outDir, { recursive: true, force: true });
	fs.mkdirSync(outDir, { recursive: true });
	execFileSync("ffmpeg", ["-y", "-v", "error", "-i", movPath, "-vf", "fps=30", path.join(outDir, "f_%04d.png")], { stdio: "inherit" });
	const count = fs.readdirSync(outDir).filter((f) => f.endsWith(".png")).length;
	console.log(`Decoded ${path.basename(movPath)} -> ${count} frames @ 30fps`);
	return count;
}

function makeStrip(framesDir, startF, endF, step, outPng, thumbW, cols) {
	const args = [outPng, String(thumbW), String(cols)];
	for (let f = startF; f <= endF; f += step) {
		const p = path.join(framesDir, `f_${String(f).padStart(4, "0")}.png`);
		if (fs.existsSync(p)) args.push(`f${f}:${p}`);
	}
	if (args.length <= 3) return;
	execFileSync("/tmp/strip_helper", args, { stdio: "inherit" });
	console.log(`  Strip -> ${outPng} (${args.length - 3} frames: f${startF}..f${endF} step ${step})`);
}

for (const tag of ["vert", "horiz"]) {
	const dA = path.join(WORK, `${tag}-takeA`);
	const dB = path.join(WORK, `${tag}-takeB`);
	const dC = path.join(WORK, `${tag}-takeC`);
	const dD = path.join(WORK, `${tag}-takeD`);

	const cA = decodeTake(path.join(RAW_DIR, `v71-${tag}-takeA-scene1.mov`), dA);
	const cB = decodeTake(path.join(RAW_DIR, `v71-${tag}-takeB-scenes2-to-6.mov`), dB);
	const cC = decodeTake(path.join(RAW_DIR, `v71-${tag}-takeC-scenes7-8-spin.mov`), dC);
	const cD = decodeTake(path.join(RAW_DIR, `v71-${tag}-takeD-scene9-export.mov`), dD);

	const tw = tag === "vert" ? 160 : 220;
	const cols = tag === "vert" ? 8 : 6;

	// Take A (Scene 1 tilt)
	makeStrip(dA, 36, Math.min(cA, 132), 4, path.join(INSPECT_DIR, `${tag}-takeA-s1.png`), tw, cols);
	// Take B S2 drop (1-frame step right around drop!)
	makeStrip(dB, 55, Math.min(cB, 102), 2, path.join(INSPECT_DIR, `${tag}-takeB-s2-drop.png`), tw, cols);
	// Take B S4 border slider
	makeStrip(dB, 250, Math.min(cB, 345), 3, path.join(INSPECT_DIR, `${tag}-takeB-s4-border.png`), tw, cols);
	// Take B S5 ring swap (1-frame step right around Móc 7 click to catch ANY flicker!)
	makeStrip(dB, 405, Math.min(cB, 452), 2, path.join(INSPECT_DIR, `${tag}-takeB-s5-ring.png`), tw, cols);
	// Take B S6 back upload
	makeStrip(dB, 504, Math.min(cB, 616), 4, path.join(INSPECT_DIR, `${tag}-takeB-s6-back.png`), tw, cols);
	// Take C S7-S8 hero 180 spin (2-frame step across entire spin!)
	makeStrip(dC, 38, Math.min(cC, 124), 2, path.join(INSPECT_DIR, `${tag}-takeC-s78-spin.png`), tw, cols);
	// Take D S9 export (every 3 frames across Cả 2 mặt & Xuất PNG!)
	makeStrip(dD, 24, Math.min(cD, 165), 3, path.join(INSPECT_DIR, `${tag}-takeD-s9-export.png`), tw, cols);
}
console.log("=== ALL DECODE & INSPECTION STRIPS COMPLETE ===");
