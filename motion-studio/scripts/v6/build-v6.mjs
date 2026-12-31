import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const REPO = "/Users/tin.phamv/work/personal/inut-design";
const OUT_DIR = path.join(REPO, "motion-studio/output/v6");
const RAW_DIR = path.join(OUT_DIR, "raw");
const QA_DIR = path.join(OUT_DIR, "qa");
const HANDOFF_DIR = path.join(REPO, "motion-studio/assets/v6-handoff");
const FONTS_DIR = path.join(REPO, "motion-studio/assets/v5.2/fonts");

const SRT_SRC = path.join(HANDOFF_DIR, "INUT-Keychain-Builder-v6.srt");
const MASTER_AUDIO = path.join(RAW_DIR, "v6-master-mix.wav");
const VOICE_ONLY_AUDIO = path.join(RAW_DIR, "v6-voice-only.wav");
const TAKE1_MOV = path.join(RAW_DIR, "v6-take1-scenes4-to-8.mov");
const TAKE2_MOV = path.join(RAW_DIR, "v6-take2-scenes9-and-10.mov");

const WORK_DIR = "/tmp/v6-work";
const TAKE1_DIR = path.join(WORK_DIR, "take1");
const TAKE2_DIR = path.join(WORK_DIR, "take2");

const FPS = 30;
const TOTAL_FRAMES = 1191; // exact 39.700s @ 30fps matching 39.680s voiceover (<1 frame error!)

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
	// Per V6 Handoff: "Tin chat đã trùng lời thì không đốt thêm sub cùng nội dung. Giữ SRT riêng."
	// Cues 1..5 (Scene 1 & 2 chat bubbles) and Cues 19..20 (Scene 10A chat bubbles) already appear verbatim as chat bubbles!
	const chatDuplicateIndices = new Set([1, 2, 3, 4, 5, 19, 20]);
	return blocks.map((b) => {
		const lines = b.split("\n");
		const index = Number(lines[0].trim());
		const [st, en] = lines[1].split("-->").map((x) => parseTime(x.trim()));
		return {
			index,
			start: st,
			end: en,
			lines: lines.slice(2).map((l) => l.trim()).filter(Boolean),
			skipInMaster: chatDuplicateIndices.has(index),
		};
	});
}

function main() {
	fs.mkdirSync(OUT_DIR, { recursive: true });
	fs.mkdirSync(QA_DIR, { recursive: true });
	fs.mkdirSync(TAKE1_DIR, { recursive: true });
	fs.mkdirSync(TAKE2_DIR, { recursive: true });

	// 1. Ensure both raw takes are decoded sequentially at exact 30fps CFR (ZERO -ss keyframe drift!)
	if (!fs.existsSync(path.join(TAKE1_DIR, "f_0900.png"))) {
		run("ffmpeg", ["-y", "-v", "error", "-i", TAKE1_MOV, "-vf", `fps=${FPS}`, path.join(TAKE1_DIR, "f_%04d.png")], "Decode Take 1 @ 30fps");
	}
	if (!fs.existsSync(path.join(TAKE2_DIR, "f_0200.png"))) {
		run("ffmpeg", ["-y", "-v", "error", "-i", TAKE2_MOV, "-vf", `fps=${FPS}`, path.join(TAKE2_DIR, "f_%04d.png")], "Decode Take 2 @ 30fps");
	}

	const t1 = (idx) => path.join(TAKE1_DIR, `f_${String(idx).padStart(4, "0")}.png`);
	const t2 = (idx) => path.join(TAKE2_DIR, `f_${String(idx).padStart(4, "0")}.png`);

	// 2. Build pixel-exact 1.0x real-time live footage frame map (output frame -> real Builder PNG)
	// Verified directly against /tmp/v6-keyframes-strip.png and /tmp/v6-s7s8-check.png!
	const liveMap = {};
	const mapRange = (outStart, outEnd, srcFn, srcStart) => {
		for (let f = outStart; f <= outEnd; f++) {
			const srcIdx = srcStart + (f - outStart);
			const p = srcFn(srcIdx);
			if (!fs.existsSync(p)) throw new Error(`Missing source frame: ${p}`);
			liveMap[String(f)] = p;
		}
	};

	// Scene 4 (12.08–15.91s, f=362..476, 115f): T1 f=16..130
	//   - f=395 (13.17s) -> T1 f=49 (drag enters right edge!)
	//   - f=422 (14.07s) -> T1 f=76 (real drop!)
	//   - f=432 (14.40s, BEFORE 14.50s!) -> T1 f=86 (real 3D keychain rendered!)
	mapRange(362, 476, t1, 16);

	// Scene 5 (15.91–19.45s, f=477..582, 106f): T1 f=166..271
	//   - f=489 (16.30s) -> T1 f=178 (Kiểu cắt open: 2 mm)
	//   - f=519 (17.30s) -> T1 f=208 (slider drag begins!)
	//   - f=539 (17.97s) -> T1 f=228 (thin 0.5 mm clear mica border settled!)
	mapRange(477, 582, t1, 166);

	// Scene 6 (19.45–22.41s, f=583..671, 89f):
	//   - Strictly skips the 2f ring-07 load (T1 336..337) & 10f ring-08 WebGL canvas blank (T1 379..388) so ZERO canvas flash occurs!
	//   - 6A (f=583..610, 28f) -> T1 f=308..335 (Khoen open on dây bi, pointer moves & clicks Móc 7!)
	//   - 6B (f=611..638, 28f) -> T1 f=338..365 (Móc 7 gold round ring settled right at 20.37s -> pointer moves toward Móc 8!)
	//   - 6C (f=639..641,  3f) -> T1 f=376..378 (pointer clicks Móc 8!)
	//   - 6D (f=642..671, 30f) -> T1 f=389..418 (Móc 8 lobster clasp settled cleanly at 21.40s -> holds steady with ZERO canvas flash!)
	mapRange(583, 610, t1, 308);
	mapRange(611, 638, t1, 338);
	mapRange(639, 641, t1, 376);
	mapRange(642, 671, t1, 389);

	// Scene 7 (22.41–26.38s, f=672..790, 119f):
	//   - 7A (f=672..703, 32f) -> T1 f=436..467 (Thêm -> + So sánh A/B click right alongside die-cut A!)
	//   - 7B (f=704..790, 87f) -> T1 f=496..582 (PA A | PA B live, A retained, Kiểu cắt -> Khung có sẵn -> Tròn at f=763 = 25.43s!)
	mapRange(672, 703, t1, 436);
	mapRange(704, 790, t1, 496);

	// Scene 8 (26.38–30.12s, f=791..902, 112f): T1 f=638..749
	//   - f=803 (26.77s) -> T1 f=650 (Đối chiếu A/B dialog fully rendered with BOTH A & B!)
	//   - f=846 (28.20s) -> real pointer highlights Card A, f=872 (29.07s) -> highlights Card B!
	mapRange(791, 902, t1, 638);

	// Scene 9A (30.12–30.71s, f=903..920, 18f): T2 f=26..43
	//   - f=914 (30.47s) -> T2 f=37 (real Sao chép clicked -> Đã chép green pill confirmed!)
	mapRange(903, 920, t2, 26);

	// Scene 10B (34.55–35.61s, f=1037..1067, 31f): T2 f=152..182
	//   - f=1049 (34.97s) -> T2 f=164 (real Trái tim clicked -> 3D Heart keychain live!)
	mapRange(1037, 1067, t2, 152);

	const srtCues = parseSrt(SRT_SRC);
	const cfg = {
		fps: FPS,
		totalFrames: TOTAL_FRAMES,
		take1Dir: TAKE1_DIR,
		take2Dir: TAKE2_DIR,
		liveMap,
		scene2InitialPng: path.join(RAW_DIR, "keychain-scene2-initial.png"),
		logoMascotPng: path.join(REPO, "motion-studio/assets/v5.2/inut-mascot-A-front.png"),
		inutBrandLogoPng: path.join(REPO, "motion-studio/assets/v6/inut-logo.png"),
		pngA: path.join(OUT_DIR, "INUT-Keychain-v6-A-cat-theo-logo.png"),
		pngB: path.join(OUT_DIR, "INUT-Keychain-v6-B-tron.png"),
		pngC: path.join(OUT_DIR, "INUT-Keychain-v6-C-trai-tim.png"),
		fontRegular: path.join(FONTS_DIR, "BeVietnamPro-Regular.ttf"),
		fontSemiBold: path.join(FONTS_DIR, "BeVietnamPro-SemiBold.ttf"),
		fontBold: path.join(FONTS_DIR, "BeVietnamPro-Bold.ttf"),
		fontExtraBold: path.join(FONTS_DIR, "BeVietnamPro-ExtraBold.ttf"),
		fontBlack: path.join(FONTS_DIR, "BeVietnamPro-Black.ttf"),
		srtCues,
	};

	const cfgPath = path.join(WORK_DIR, "v6-compose-config.json");
	fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));

	// 3. Compile multi-threaded native Swift V6 compositor
	const binPath = "/tmp/compose-v6-bin";
	run(
		"swiftc",
		["-O", path.join(REPO, "motion-studio/scripts/v6/compose-v6.swift"), "-o", binPath],
		"Compile Swift V6 multi-threaded compositor"
	);

	// 4. Composite & encode all deliverables
	//   - INUT-Keychain-v6.mp4        (Master: full motion graphics + BGM/SFX + non-duplicate subtitles)
	//   - INUT-Keychain-v6-nosub.mp4  (Full motion graphics + BGM/SFX, zero burned-in SRT subtitles)
	//   - INUT-Keychain-v6-clean.mp4  ("Bản sạch không nhạc/chữ": clean visuals, voice-only audio, ZERO BGM/SFX & ZERO text overlays!)
	const onlyMode = process.argv[2] || "all";
	const variants = [
		{ mode: "full", file: path.join(OUT_DIR, "INUT-Keychain-v6.mp4"), audio: MASTER_AUDIO },
		{ mode: "nosub", file: path.join(OUT_DIR, "INUT-Keychain-v6-nosub.mp4"), audio: MASTER_AUDIO },
		{ mode: "clean", file: path.join(OUT_DIR, "INUT-Keychain-v6-clean.mp4"), audio: VOICE_ONLY_AUDIO },
	].filter((v) => onlyMode === "all" || v.mode === onlyMode);

	for (const v of variants) {
		const framesDir = path.join(WORK_DIR, `out-${v.mode}`);
		fs.rmSync(framesDir, { recursive: true, force: true });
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
			v.audio,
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
			v.file,
		];
		run("ffmpeg", ffArgs, `Encode ${path.basename(v.file)}`);
	}

	// Copy exact unmodified V6 SRT into deliverables folder
	fs.copyFileSync(SRT_SRC, path.join(OUT_DIR, "INUT-Keychain-Builder-v6.srt"));

	// Generate visual QA contact sheet of the ACTUAL ENCODED master MP4 (every ~1.25s = 32 frames across 39.68s)
	const masterMp4 = path.join(OUT_DIR, "INUT-Keychain-v6.mp4");
	if (fs.existsSync(masterMp4)) {
		run(
			"ffmpeg",
			[
				"-y",
				"-v",
				"error",
				"-i",
				masterMp4,
				"-vf",
				"fps=0.8,scale=270:480,tile=8x4",
				"-frames:v",
				"1",
				path.join(QA_DIR, "qa-master-contact-sheet.png"),
			],
			"Generate QA contact sheet from encoded master MP4"
		);
	}

	console.log("\n=== V6 BUILD COMPLETE ===");
}

main();
