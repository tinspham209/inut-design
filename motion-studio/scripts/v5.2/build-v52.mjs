import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const REPO = "/Users/tin.phamv/work/personal/inut-design";
const OUT_DIR = path.join(REPO, "motion-studio/output/v5.2");
const RAW_DIR = path.join(OUT_DIR, "raw");
const ASSETS_DIR = path.join(REPO, "motion-studio/assets/v5.2");
const FONTS_DIR = path.join(ASSETS_DIR, "fonts");
const SRT_SRC = "/Users/tin.phamv/Downloads/INUT-Keychain-Builder-v5.2.srt";
const MASTER_AUDIO = path.join(RAW_DIR, "v52-master-mix.wav");
const HERO_RAW = path.join(RAW_DIR, "hero-loop-3d.mov");
const DEMO_RAW = path.join(RAW_DIR, "demo-take3.mov");
const WORK_DIR = "/tmp/v52-render-work";

const FPS = 30;
const TOTAL_FRAMES = 885; // exact 29.500s @ 30fps
const OPENING_FRAMES = 59; // frames 0..58 (0.000 -> 1.967s)
const CLOSING_FRAMES = 139; // frames 746..884 (24.867 -> 29.500s)
const CLOSING_START = TOTAL_FRAMES - CLOSING_FRAMES; // 746
const DEMO_TOTAL_FRAMES = CLOSING_START - OPENING_FRAMES; // 687 (frames 59..745)
const DEMO_PART1_FRAMES = 670; // continuous unbroken demo: 1.967 -> 24.300s (raw 0.887 -> 23.220s)
const DEMO_PART2_FRAMES = DEMO_TOTAL_FRAMES - DEMO_PART1_FRAMES; // 17 frames: 24.300 -> 24.867s (raw 24.067 -> 24.633s)

function run(cmd, args, label) {
	console.log(`> ${label}`);
	execFileSync(cmd, args, { stdio: "inherit" });
}

function parseSrt(srtPath) {
	const raw = fs.readFileSync(srtPath, "utf8").replace(/\r\n/g, "\n").trim();
	const blocks = raw.split(/\n\n+/);
	const parseTime = (ts) => {
		const [h, m, sMs] = ts.split(":");
		const [s, ms] = sMs.split(",");
		return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
	};
	return blocks.map((b) => {
		const lines = b.split("\n");
		const index = Number(lines[0].trim());
		const [st, en] = lines[1].split("-->").map((x) => parseTime(x.trim()));
		return { index, start: st, end: en, lines: lines.slice(2).map((l) => l.trim()).filter(Boolean) };
	});
}

function main() {
	fs.rmSync(WORK_DIR, { recursive: true, force: true });
	const heroAllDir = path.join(WORK_DIR, "hero-all");
	const heroFramesDir = path.join(WORK_DIR, "hero-frames");
	const demoAllDir = path.join(WORK_DIR, "demo-all");
	const demoFramesDir = path.join(WORK_DIR, "demo-frames");
	fs.mkdirSync(heroAllDir, { recursive: true });
	fs.mkdirSync(heroFramesDir, { recursive: true });
	fs.mkdirSync(demoAllDir, { recursive: true });
	fs.mkdirSync(demoFramesDir, { recursive: true });

	// 1. Decode FULL hero-loop-3d.mov sequentially at 30fps (ZERO -ss keyframe seek drift!),
	// then pick exact 198 continuous frames (139 Closing + 59 Opening = 6.600s seamless loop!)
	run(
		"ffmpeg",
		[
			"-y",
			"-v",
			"error",
			"-i",
			HERO_RAW,
			"-vf",
			`fps=${FPS},crop=760:700:160:515,scale=900:830:flags=lanczos`,
			path.join(heroAllDir, "all_%04d.png"),
		],
		"Decode full Hero 3D seamless loop sequentially at 30fps"
	);
	const heroCount = CLOSING_FRAMES + OPENING_FRAMES; // 198 frames = 6.600s
	const HERO_START_IDX = 40; // 0-based decoded frame (t ≈ 1.33s, well inside steady periodic sway)
	for (let i = 0; i < heroCount; i++) {
		const srcIdx = HERO_START_IDX + i + 1; // 1-based ffmpeg numbering
		fs.copyFileSync(
			path.join(heroAllDir, `all_${String(srcIdx).padStart(4, "0")}.png`),
			path.join(heroFramesDir, `h_${String(i + 1).padStart(4, "0")}.png`)
		);
	}
	console.log(`Prepared ${heroCount} exact sequential Hero frames (decoded #${HERO_START_IDX}..#${HERO_START_IDX + heroCount - 1})`);

	// 2. Decode FULL demo-take3.mov sequentially at 30fps (ZERO -ss keyframe seek drift!)
	// Full live Builder viewport crop (1080x1488 at y=286) scaled cleanly to 924x1273 (Lanczos)
	run(
		"ffmpeg",
		[
			"-y",
			"-v",
			"error",
			"-i",
			DEMO_RAW,
			"-vf",
			`fps=${FPS},crop=1080:1488:0:286,scale=924:1273:flags=lanczos`,
			path.join(demoAllDir, "all_%04d.png"),
		],
		"Decode full Demo take3 sequentially at 30fps (pixel-exact frame alignment)"
	);

	// Exact verified 0-based decoded frame mapping (R0=26 -> output f=59 = 1.967s):
	//   - pasteStart r=97  -> 4.333s | khoenOpen r=195 -> 7.600s | goldRing r=249 -> 9.400s
	//   - exportOpen r=505 -> 17.933s | expBack r=576 -> 20.300s | expBoth r=607 -> 21.333s
	//   - expCut     r=647 -> 22.667s | expBusy r=681 -> 23.800s
	//   - Match-frame static wait join: r=696 (diff=0.000) -> r=723 (diff=0.000) -> expDone r=724 hits 24.367s!
	const DEMO_R0 = 26;
	const DEMO_PART1_END_R = 696; // inclusive -> 671 continuous frames (r=26..696 -> output f=59..729, 1.967..24.333s)
	const DEMO_PART2_START_R = 723; // exact pixel-identical stationary frame (diff=0.000!) right before expDone r=724
	const DEMO_PART2_COUNT = DEMO_TOTAL_FRAMES - (DEMO_PART1_END_R - DEMO_R0 + 1); // 687 - 671 = 16 frames (r=723..738)

	let dIdx = 1;
	for (let r = DEMO_R0; r <= DEMO_PART1_END_R; r++) {
		fs.copyFileSync(
			path.join(demoAllDir, `all_${String(r + 1).padStart(4, "0")}.png`),
			path.join(demoFramesDir, `d_${String(dIdx++).padStart(4, "0")}.png`)
		);
	}
	for (let k = 0; k < DEMO_PART2_COUNT; k++) {
		const r = DEMO_PART2_START_R + k;
		fs.copyFileSync(
			path.join(demoAllDir, `all_${String(r + 1).padStart(4, "0")}.png`),
			path.join(demoFramesDir, `d_${String(dIdx++).padStart(4, "0")}.png`)
		);
	}
	console.log(`Prepared ${dIdx - 1} exact sequential Demo frames (expected ${DEMO_TOTAL_FRAMES}; p1=r${DEMO_R0}..${DEMO_PART1_END_R}, p2=r${DEMO_PART2_START_R}..${DEMO_PART2_START_R + DEMO_PART2_COUNT - 1})`);

	// 4. Parse unmodified V5.2 SRT verbatim from t=0
	const srtCues = parseSrt(SRT_SRC);

	// 5. Scene headlines (strictly 1 title per scene, 1 orange keyword per title, single "Xuất ảnh" across entire export scene!)
	const titles = [
		{ startFrame: 0, endFrame: 58, kind: "brand", line1: "INUT", line2: "Keychain Builder", accentWord: null },
		{ startFrame: 59, endFrame: 128, kind: "demo", line1: "Thiết kế ngay trên web", line2: null, accentWord: "ngay trên web" },
		{ startFrame: 129, endFrame: 227, kind: "demo", line1: "Dán ảnh, viền tự ôm nét", line2: null, accentWord: "Dán ảnh," },
		{ startFrame: 228, endFrame: 322, kind: "demo", line1: "Chọn kiểu khoen", line2: null, accentWord: "kiểu khoen" },
		{ startFrame: 323, endFrame: 423, kind: "demo", line1: "Hai mặt hai thiết kế", line2: null, accentWord: "Hai mặt" },
		{ startFrame: 424, endFrame: 536, kind: "demo", line1: "Xoay 3D xem mọi góc", line2: null, accentWord: "Xoay 3D" },
		{ startFrame: 537, endFrame: 745, kind: "demo", line1: "Xuất ảnh", line2: null, accentWord: "Xuất ảnh" },
		{ startFrame: 746, endFrame: 884, kind: "brand", line1: "INUT", line2: "Keychain Builder", accentWord: null },
	];

	const cfg = {
		fps: FPS,
		totalFrames: TOTAL_FRAMES,
		openingEndFrame: OPENING_FRAMES,
		closingStartFrame: CLOSING_START,
		heroFramesDir,
		demoFramesDir,
		fontRegular: path.join(FONTS_DIR, "BeVietnamPro-Regular.ttf"),
		fontSemiBold: path.join(FONTS_DIR, "BeVietnamPro-SemiBold.ttf"),
		fontBold: path.join(FONTS_DIR, "BeVietnamPro-Bold.ttf"),
		fontExtraBold: path.join(FONTS_DIR, "BeVietnamPro-ExtraBold.ttf"),
		fontBlack: path.join(FONTS_DIR, "BeVietnamPro-Black.ttf"),
		titles,
		srtCues,
	};
	const cfgPath = path.join(WORK_DIR, "compose-config.json");
	fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));

	// 6. Compile native multi-threaded Swift compositor
	const binPath = "/tmp/compose-v52-bin";
	run(
		"swiftc",
		["-O", path.join(REPO, "motion-studio/scripts/v5.2/compose-v52.swift"), "-o", binPath],
		"Compile multi-threaded Swift V5.2 compositor"
	);

	// 7. Render & encode all 3 outputs cleanly (exact 885 frames @ 30fps = 29.500s, H.264 High yuv420p, 192k AAC 48kHz)
	const variants = [
		{ mode: "full", file: path.join(OUT_DIR, "INUT-Keychain-v5.2.mp4"), includeAudio: true },
		{ mode: "nosub", file: path.join(OUT_DIR, "INUT-Keychain-v5.2-nosub.mp4"), includeAudio: true },
		{ mode: "clean", file: path.join(OUT_DIR, "INUT-Keychain-v5.2-clean.mp4"), includeAudio: true },
	];

	for (const v of variants) {
		const framesDir = path.join(WORK_DIR, `out-${v.mode}`);
		run(binPath, [cfgPath, v.mode, framesDir], `Composite ${TOTAL_FRAMES} frames (${v.mode})`);

		const ffArgs = [
			"-y",
			"-v",
			"error",
			"-framerate",
			String(FPS),
			"-i",
			path.join(framesDir, "frame_%04d.png"),
			"-i",
			MASTER_AUDIO,
			"-map",
			"0:v:0",
			"-map",
			"1:a:0",
			"-c:v",
			"libx264",
			"-profile:v",
			"high",
			"-level",
			"4.2",
			"-preset",
			"slow",
			"-crf",
			"16",
			"-pix_fmt",
			"yuv420p",
			"-r",
			String(FPS),
			"-c:a",
			"aac",
			"-b:a",
			"192k",
			"-ar",
			"48000",
			"-movflags",
			"+faststart",
			"-t",
			"29.500",
			v.file,
		];
		run("ffmpeg", ffArgs, `Encode ${path.basename(v.file)}`);
	}

	// Copy exact V5.2 SRT + two input PNGs + exported cutline PNG cleanly into OUT_DIR deliverables
	fs.copyFileSync(SRT_SRC, path.join(OUT_DIR, "INUT-Keychain-Builder-v5.2.srt"));
	fs.copyFileSync(path.join(ASSETS_DIR, "inut-mascot-A-front.png"), path.join(OUT_DIR, "INUT-Keychain-v5.2-front-A.png"));
	fs.copyFileSync(path.join(ASSETS_DIR, "inut-mascot-B-back.png"), path.join(OUT_DIR, "INUT-Keychain-v5.2-back-B.png"));
	const cutlineSrc = path.join(OUT_DIR, "INUT-Keychain-v5.2-cutline-demo-take3.png");
	if (fs.existsSync(cutlineSrc)) {
		fs.copyFileSync(cutlineSrc, path.join(OUT_DIR, "INUT-Keychain-v5.2-cutline.png"));
	}

	console.log("\n=== V5.2 BUILD COMPLETE ===");
}

main();
