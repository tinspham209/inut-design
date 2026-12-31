import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const REPO = "/Users/tin.phamv/work/personal/inut-design";
const HANDOFF_DIR = path.join(REPO, "motion-studio/assets/v7.1-handoff");
const OUT_DIR = path.join(REPO, "motion-studio/output/v7.1");
const RAW_DIR = path.join(OUT_DIR, "raw");
const QA_DIR = path.join(OUT_DIR, "qa");
const FONTS_DIR = path.join(REPO, "motion-studio/assets/v5.2/fonts");
const WORK_DIR = "/tmp/v71-work";

const SRT_SRC = path.join(HANDOFF_DIR, "INUT-Keychain-V7.1.srt");
const MASTER_AUDIO = path.join(RAW_DIR, "v71-master-mix.wav");
const VOICE_ONLY_AUDIO = path.join(RAW_DIR, "v71-voice-only.wav");

const FPS = 30;
const TOTAL_FRAMES = 742; // exact 24.733333s @ 30fps matching 24.720s Thao-V7.1.mp3 (<1 frame diff!)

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
		return {
			index,
			start: st,
			end: en,
			lines: lines.slice(2).map((l) => l.trim()).filter(Boolean),
		};
	});
}

function buildLiveMap(tag) {
	const fPath = (take, idx) => path.join(WORK_DIR, `${tag}-${take}`, `f_${String(idx).padStart(4, "0")}.png`);
	const maxIdx = (take) => fs.readdirSync(path.join(WORK_DIR, `${tag}-${take}`)).filter((f) => f.endsWith(".png")).length;
	const maxC = maxIdx("takeC");

	const liveMap = {};
	const mapRange = (outStart, outEnd, take, srcStart, clampMax = null) => {
		for (let f = outStart; f <= outEnd; f++) {
			let srcIdx = srcStart + (f - outStart);
			if (clampMax !== null && srcIdx > clampMax) srcIdx = clampMax;
			const p = fPath(take, srcIdx);
			if (!fs.existsSync(p)) throw new Error(`Missing source frame: ${p} (for out f=${f})`);
			liveMap[String(f)] = p;
		}
	};

	// =========================================================================
	// SURGICAL FLICKER-FREE 742-FRAME MAP (0..674 live UI; 675..741 End Card)
	// Verified 1-frame-by-1-frame against all micro transition strips!
	// =========================================================================

	// Scene 1 (0.00–2.89s, f=0..86, 87f):
	//   - Vertical: f=0..13 holds 100% spotless settled f=38 (strips Chrome window activation f24..f35!),
	//     then f=14..86 maps 1:1 to takeA f=38..110 (smooth ~54° oblique tilt stopping before back!)
	//   - Horizontal: takeA f=24..110 is spotless from frame 0!
	if (tag === "vert") {
		for (let f = 0; f <= 13; f++) liveMap[String(f)] = fPath("takeA", 38);
		mapRange(14, 86, "takeA", 38);
	} else {
		mapRange(0, 86, "takeA", 24);
	}

	if (tag === "vert") {
		// Scene 2 (2.89–6.11s, f=87..182, 96f):
		//   - f=87..118 (32f): takeB f=26..57 (empty -> real OS cursor starts moving at f=97, drops at f=118 = 3.93s!)
		//   - SKIP takeB f=58..69 (12f flat-recovery + blank + dark unlit chain!)
		//   - f=119..182 (64f): takeB f=70..133 (gleaming 3D keychain with mica + dây bi!)
		mapRange(87, 118, "takeB", 26);
		mapRange(119, 182, "takeB", 70);

		// Scene 3 (6.11–8.68s, f=183..259, 77f): continuous steady front 3D keychain -> takeB f=124..200
		mapRange(183, 259, "takeB", 124);

		// Scene 4 (8.68–10.66s, f=260..319, 60f): takeB f=256..315 (with split-stage anti-flicker on f=272..288!)
		mapRange(260, 319, "takeB", 256);

		// Scene 5 (10.66–12.20s, f=320..365, 46f):
		//   - f=320..333 (14f): takeB f=394..407 (Khoen open on dây bi -> cursor clicks Móc 7!)
		//   - SKIP single floating-charm blank-ring frame takeB f=408!
		//   - f=334..365 (32f): takeB f=409..440 (gold Móc 7 snapped in cleanly at exact same hole!)
		mapRange(320, 333, "takeB", 394);
		mapRange(334, 365, "takeB", 409);

		// Scene 6 (12.20–15.38s, f=366..460, 95f): takeB f=510..604 (Mặt sau -> Ảnh riêng -> drag & drop file 2 -> Đã có ảnh!)
		mapRange(366, 460, "takeB", 510);

		// Scenes 7 & 8 (15.38–20.40s, f=461..611, 151f — ONE SINGLE CONTINUOUS TAKE, ZERO CUTS!):
		//   - f=461 -> takeC f=32 (straight-on Front)
		//   - f=498 (16.60s) -> takeC f=69 (EXACT 90° clear mica edge!)
		//   - f=510 (17.00s, "À!") -> takeC f=81 (back face clearly readable!)
		//   - f=530 (17.67s, before "tô mì") -> takeC f=101 (EXACT 180° straight-on stop!)
		//   - f=531..611 -> takeC f=102..182 (100% rock-steady hold!)
		mapRange(461, 611, "takeC", 32, maxC);

		// Scene 9 (20.40–22.50s, f=612..674, 63f):
		//   - f=612..624 (13f): takeD f=28..40 (Xuất ảnh open -> cursor clicks Cả 2 mặt at f=624 = 20.80s!)
		//   - SKIP takeD f=41 (spinner) & idle f=42..60 (identical cursor position!)
		//   - f=625..650 (26f): takeD f=61..86 (both faces crisp -> cursor glides to Xuất PNG & clicks at f=649 = 21.63s!)
		//   - SKIP takeD f=87..136 ("Đang xuất…" wait & button color transition!)
		//   - f=651..674 (24f): takeD f=137..160 (✓ Đã xuất (Cả 2 mặt) + full bright orange Xuất PNG confirmed!)
		mapRange(612, 624, "takeD", 28);
		mapRange(625, 650, "takeD", 61);
		mapRange(651, 674, "takeD", 137);
	} else {
		// HORIZONTAL (960x760 @ 2x = 1920x1520) — exact same synchronized beats!
		// Scene 2: f=87..118 -> takeB f=30..61 (skip f=62..72 flat/blank/dark-chain!) -> f=119..182 -> takeB f=73..136
		mapRange(87, 118, "takeB", 30);
		mapRange(119, 182, "takeB", 73);

		// Scene 3: f=183..259 -> takeB f=124..200
		mapRange(183, 259, "takeB", 124);

		// Scene 4: f=260..319 -> takeB f=255..314 (split-stage anti-flicker on f=272..289!)
		mapRange(260, 319, "takeB", 255);

		// Scene 5: f=320..365 -> takeB f=394..439 (zero blank frames! Móc 7 snaps in at f=408 -> out f=334 = 11.13s!)
		mapRange(320, 365, "takeB", 394);

		// Scene 6: f=366..460 -> takeB f=510..604
		mapRange(366, 460, "takeB", 510);

		// Scenes 7 & 8: f=461..611 -> takeC f=32..maxC (clamped at motionless final frame f=138 after spin stops!)
		mapRange(461, 611, "takeC", 32, maxC - 1);

		// Scene 9:
		//   - f=612..624 -> takeD f=28..40 (skip f=41..42 spinner & idle f=43..60!)
		//   - f=625..650 -> takeD f=61..86 (skip f=87..133 "Đang xuất…" wait & transition!)
		//   - f=651..674 -> takeD f=134..157 (✓ Đã xuất (Cả 2 mặt) + bright orange Xuất PNG confirmed!)
		mapRange(612, 624, "takeD", 28);
		mapRange(625, 650, "takeD", 61);
		mapRange(651, 674, "takeD", 134);
	}

	return liveMap;
}

function buildOrientation(orientation, onlyMode) {
	const isHoriz = orientation === "horizontal";
	const tag = isHoriz ? "horiz" : "vert";
	const manifest = JSON.parse(fs.readFileSync(path.join(RAW_DIR, `v71-manifest-${tag}.json`), "utf8"));
	const fPath = (take, idx) => path.join(WORK_DIR, `${tag}-${take}`, `f_${String(idx).padStart(4, "0")}.png`);

	const s2DragEvt = manifest.takes.takeB.events.find((e) => e.name === "S2_DRAG_START");
	const s6DragEvt = manifest.takes.takeB.events.find((e) => e.name === "S6_BACK_DRAG_START");

	const cfg = {
		orientation,
		width: isHoriz ? 1920 : 1080,
		height: isHoriz ? 1080 : 1920,
		fps: FPS,
		totalFrames: TOTAL_FRAMES,
		liveMap: buildLiveMap(tag),
		borderStageFix: isHoriz
			? {
					startFrame: 272,
					dissolveStartFrame: 285,
					endFrame: 289,
					holdBeforePath: fPath("takeB", 266),
					holdAfterPath: fPath("takeB", 285),
					splitPx: 1196, // physical X dividing left 3D stage (<1196) from right sidebar (>=1196) in 1920x1520!
			  }
			: {
					startFrame: 272,
					dissolveStartFrame: 284,
					endFrame: 288,
					holdBeforePath: fPath("takeB", 267),
					holdAfterPath: fPath("takeB", 285),
					splitPx: 1216, // physical Y dividing top 3D stage (<1216) from bottom control panel (>=1216) in 1080x1920!
			  },
		frontDragGhost: {
			startFrame: isHoriz ? 96 : 97,
			endFrame: 118,
			startPt: { x: s2DragEvt.startX, y: s2DragEvt.startY },
			endPt: { x: s2DragEvt.endX, y: s2DragEvt.endY },
			viewW: isHoriz ? 960 : 540,
			viewH: isHoriz ? 760 : 960,
			label: "anngonnguky1.webp",
		},
		backDragGhost: {
			startFrame: isHoriz ? 402 : 404,
			endFrame: isHoriz ? 426 : 428,
			startPt: { x: s6DragEvt.startX, y: s6DragEvt.startY },
			endPt: { x: s6DragEvt.endX, y: s6DragEvt.endY },
			viewW: isHoriz ? 960 : 540,
			viewH: isHoriz ? 760 : 960,
			label: "anngonnguky2.webp",
		},
		scene3Anchor: isHoriz ? { x: 634, y: 802 } : { x: 540, y: 920 },
		scene3Zoom: isHoriz ? 2.22 : 1.86,
		frontArtworkPng: path.join(WORK_DIR, "anngonnguky1.png"),
		backArtworkPng: path.join(WORK_DIR, "anngonnguky2.png"),
		bothFacesPng: path.join(OUT_DIR, "INUT-Keychain-V7.1-both-faces.png"),
		inutBrandLogoPng: path.join(REPO, "motion-studio/assets/v6/inut-logo.png"),
		fontRegular: path.join(FONTS_DIR, "BeVietnamPro-Regular.ttf"),
		fontSemiBold: path.join(FONTS_DIR, "BeVietnamPro-SemiBold.ttf"),
		fontBold: path.join(FONTS_DIR, "BeVietnamPro-Bold.ttf"),
		fontExtraBold: path.join(FONTS_DIR, "BeVietnamPro-ExtraBold.ttf"),
		fontBlack: path.join(FONTS_DIR, "BeVietnamPro-Black.ttf"),
		srtCues: parseSrt(SRT_SRC),
	};

	const cfgPath = path.join(WORK_DIR, `v71-compose-${tag}.json`);
	fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));

	const binPath = "/tmp/compose-v71-bin";
	const suffix = isHoriz ? "horizontal" : "vertical";
	const variants = [
		{ mode: "full", file: path.join(OUT_DIR, `INUT-Keychain-V7.1-${suffix}.mp4`), audio: MASTER_AUDIO },
		{ mode: "nosub", file: path.join(OUT_DIR, `INUT-Keychain-V7.1-${suffix}-nosub.mp4`), audio: MASTER_AUDIO },
		{ mode: "clean", file: path.join(OUT_DIR, `INUT-Keychain-V7.1-${suffix}-clean.mp4`), audio: VOICE_ONLY_AUDIO },
	].filter((v) => onlyMode === "all" || v.mode === onlyMode);

	for (const v of variants) {
		const framesDir = path.join(WORK_DIR, `out-${tag}-${v.mode}`);
		fs.rmSync(framesDir, { recursive: true, force: true });
		run(binPath, [cfgPath, v.mode, framesDir], `Composite ${TOTAL_FRAMES} frames (${tag}/${v.mode})`);

		// Encode exact H.264 High 4.2 yuv420p 30fps CFR + AAC stereo 48kHz + faststart
		// Trim audio precisely to video stream duration (-shortest not needed if audio=24.720s & video=24.733s, both within 1/30s!)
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
			"-fps_mode",
			"cfr",
			"-r",
			String(FPS),
			"-c:a",
			"aac",
			"-b:a",
			"192k",
			"-ar",
			"48000",
			"-ac",
			"2",
			"-movflags",
			"+faststart",
			v.file,
		];
		run("ffmpeg", ffArgs, `Encode ${path.basename(v.file)}`);
	}
}

function main() {
	fs.mkdirSync(OUT_DIR, { recursive: true });
	fs.mkdirSync(QA_DIR, { recursive: true });

	const binPath = "/tmp/compose-v71-bin";
	run(
		"swiftc",
		["-O", path.join(REPO, "motion-studio/scripts/v7.1/compose-v71.swift"), "-o", binPath],
		"Compile Swift V7.1 multi-threaded compositor"
	);

	const targetOrient = process.argv[2] || "both"; // vertical | horizontal | both
	const onlyMode = process.argv[3] || "all"; // full | nosub | clean | all

	if (targetOrient === "both" || targetOrient === "vertical") {
		buildOrientation("vertical", onlyMode);
	}
	if (targetOrient === "both" || targetOrient === "horizontal") {
		buildOrientation("horizontal", onlyMode);
	}

	// Copy exact unmodified SRT into deliverables folder
	fs.copyFileSync(SRT_SRC, path.join(OUT_DIR, "INUT-Keychain-V7.1.srt"));
	console.log("\n=== V7.1 BUILD COMPLETE ===");
}

main();
