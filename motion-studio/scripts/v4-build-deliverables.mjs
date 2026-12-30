import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = "/Users/tin.phamv/work/personal/inut-design";
const OUTPUT_V4 = path.join(REPO_ROOT, "motion-studio/output/v4");
const RAW_V4 = path.join(OUTPUT_V4, "raw");
const SCRATCH =
	"/Users/tin.phamv/.config/agy-profiles/pro3/.gemini/antigravity-cli/brain/8a0b3041-64b3-4652-b8c2-3abe7615e66d/scratch";
const OVERLAY_DIR = path.join(SCRATCH, "v4-overlays");

const RAW_TAKE = path.join(RAW_V4, "take2-flip1600ms.mov");
const VOICE_SRC =
	"/Users/tin.phamv/Downloads/ElevenLabs_2026-12-30T17_47_54_Thảo - Sweet Southern Female_pvc_s0_sim75_v4.mp3";

// Master single-take trim: ONE continuous real recording, ZERO mid-video cuts!
// Raw 0.65s -> Final 0.00s; Raw 30.15s -> Final 29.50s
const RAW_START = 0.65;
const FINAL_DURATION = 29.5;
const OUTPUT_FPS = 60;

// Clean 28s Thảo V4 audio cues (from user's regenerated ElevenLabs V4 MP3) aligned to real UI beats in take2-flip1600ms:
// Key visual timestamps in final time (raw - 0.65s):
//   0.35s Click Dán (5K)          | 0.85s 5K ready
//   5.18s Click Khoen             | 6.29s Click Móc 7 (gold ring) | 7.79s Collapse sheet
//   8.21-10.52s 3D tilt mica edge | 12.22s Click Mặt sau          | 13.19s Ảnh riêng
//   14.00s Click Dán ảnh (back)   | 14.20s Đã có ảnh              | 15.40s Collapse sheet
//   16.54s Flip mousedown         | 17.15s Mica edge 90°          | 18.28s Noodle bowl straight (mouseup)
//   20.72s End noodle hold (2.44s)| 21.30s Click Tải bản xem trước| 22.37s Click Tải bản duyệt 2 mặt
//   22.76s Dual-face proof opens  | 29.50s End
const AUDIO_SEGMENTS = [
	{ id: "a1_hook", srcIn: 0.02, srcOut: 2.68, dstStart: 0.02 },
	{ id: "a2_intro", srcIn: 2.98, srcOut: 5.73, dstStart: 2.75 },
	{ id: "a3_ring", srcIn: 6.05, srcOut: 8.30, dstStart: 5.65 },
	{ id: "a4_tilt3d", srcIn: 8.66, srcOut: 10.92, dstStart: 8.20 },
	{ id: "a5_front", srcIn: 11.24, srcOut: 12.63, dstStart: 10.65 },
	{ id: "a6_back", srcIn: 12.99, srcOut: 14.00, dstStart: 12.50 },
	{ id: "a7_reason", srcIn: 14.46, srcOut: 16.89, dstStart: 14.70 },
	{ id: "a8_noodle_eat", srcIn: 17.25, srcOut: 20.07, dstStart: 17.78 },
	{ id: "a9_proof", srcIn: 20.41, srcOut: 24.46, dstStart: 20.95 },
	{ id: "a10_cta_q", srcIn: 24.83, srcOut: 27.85, dstStart: 25.25 },
];

// Subtitles (max 2 short lines, single clean sans-serif family, positioned in real empty space,
// zero overlap with open sheets/dialogs/keychains, strictly above 15% bottom safe area)
const SUB_CUES = [
	{
		id: "sub_01_hook",
		start: 0.02,
		end: 2.68,
		lines: ["Ê, biết tui chạy 5 cây vì gì không?"],
		yCenter: 1210,
		fontSize: 40,
	},
	{
		id: "sub_02_intro",
		start: 2.75,
		end: 5.10, // hides cleanly 50ms before Khoen drawer opens at 5.15s
		lines: ["INUT vừa ra mắt công cụ", "tự thiết kế móc khóa nè!"],
		yCenter: 1210,
		fontSize: 40,
	},
	{
		id: "sub_03_ring",
		start: 5.65,
		end: 7.90,
		lines: ["Chỉ cần tải hình lên,", "chọn chiếc khoen mình thích,"],
		yCenter: 960, // empty dark stage below keychain while Khoen sheet is open
		fontSize: 38,
	},
	{
		id: "sub_04_tilt3d",
		start: 8.20,
		end: 10.46,
		lines: ["Ồ, còn xoay xem được luôn á!"],
		yCenter: 1210,
		fontSize: 40,
	},
	{
		id: "sub_05_front",
		start: 10.65,
		end: 12.04,
		lines: ["Mặt trước, tui để thành tích."],
		yCenter: 1210,
		fontSize: 40,
	},
	{
		id: "sub_06_back",
		start: 12.50,
		end: 13.55,
		lines: ["Còn mặt sau…"],
		yCenter: 830, // empty dark gap below smaller keychain while Mặt sau sheet is open
		fontSize: 40,
	},
	{
		id: "sub_07_reason",
		start: 15.00, // waits until Mặt sau sheet collapses so "Ảnh riêng · ĐÃ CÓ ẢNH" stays unobstructed
		end: 17.13, // clears right at 90° mica edge BEFORE noodle bowl appears!
		lines: ["Đây mới là lý do thật sự", "khiến tui chạy."],
		yCenter: 1210,
		fontSize: 40,
	},
	{
		id: "sub_08_noodle",
		start: 17.78, // hits RIGHT as noodle bowl settles straight (0.65s silent punchline beat!)
		end: 19.16,
		lines: ["Một tô mì!"],
		yCenter: 1210,
		fontSize: 46,
	},
	{
		id: "sub_09_eat",
		start: 19.20,
		end: 20.62,
		lines: ["Chạy để ăn mà!"],
		yCenter: 1210,
		fontSize: 42,
	},
	{
		id: "sub_10_proof_a",
		start: 20.95,
		end: 23.26,
		lines: ["À, còn tải được bản xem trước", "cả hai mặt,"],
		yCenter: 410, // clean dark upper space above ExportChoiceSheet & CustomerProofDialog
		fontSize: 38,
	},
	{
		id: "sub_11_proof_b",
		start: 23.52,
		end: 25.00,
		lines: ["để kiểm tra trước khi in nữa nè!"],
		yCenter: 410,
		fontSize: 38,
	},
	{
		id: "sub_12_cta_q",
		start: 25.25,
		end: 28.27,
		lines: ["Còn bạn, bạn sẽ để gì ở mặt sau", "chiếc móc khóa của mình?"],
		yCenter: 410,
		fontSize: 38,
	},
];

// Clean ending CTA (NO fake button — bold white title + INUT orange URL in empty dark space below proof card)
const CTA_OVERLAY = {
	id: "cta_end",
	lines: ["Tự làm móc khóa của bạn", "inutdesign.com/builder/keychain"],
	yCenter: 1435, // safely above bottom 15% (y < 1632) and cleanly below proof dialog buttons (y=1310)
	fontSize: 38,
	kind: "cta",
	start: 25.25,
	end: FINAL_DURATION,
};

function run(cmd, args, label) {
	console.log(`> ${label}`);
	execFileSync(cmd, args, { stdio: "inherit" });
}

function fmtSrtTime(sec) {
	const ms = Math.round(sec * 1000);
	const h = Math.floor(ms / 3600000);
	const m = Math.floor((ms % 3600000) / 60000);
	const s = Math.floor((ms % 60000) / 1000);
	const rem = ms % 1000;
	return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(rem).padStart(3, "0")}`;
}

function main() {
	fs.mkdirSync(OUTPUT_V4, { recursive: true });
	fs.mkdirSync(OVERLAY_DIR, { recursive: true });

	// 1. Render crisp native Vietnamese CoreText PNG overlays
	const overlaySpecs = [
		...SUB_CUES.map((c) => ({
			id: c.id,
			lines: c.lines,
			yCenter: c.yCenter,
			fontSize: c.fontSize,
			kind: "sub",
		})),
		{
			id: CTA_OVERLAY.id,
			lines: CTA_OVERLAY.lines,
			yCenter: CTA_OVERLAY.yCenter,
			fontSize: CTA_OVERLAY.fontSize,
			kind: "cta",
		},
	];
	const specPath = path.join(SCRATCH, "v4-overlay-specs.json");
	fs.writeFileSync(specPath, JSON.stringify(overlaySpecs, null, 2));

	const swiftBin = path.join(SCRATCH, "v4-render-text-overlays");
	run(
		"swiftc",
		["-O", path.join(REPO_ROOT, "motion-studio/scripts/v4-render-text-overlays.swift"), "-o", swiftBin],
		"Compile CoreText overlay renderer"
	);
	run(swiftBin, [specPath, OVERLAY_DIR], "Render Vietnamese subtitle & CTA PNGs");

	// 2. Write exact matching SRT file
	const srtLines = [];
	SUB_CUES.forEach((c, idx) => {
		srtLines.push(String(idx + 1));
		srtLines.push(`${fmtSrtTime(c.start)} --> ${fmtSrtTime(c.end)}`);
		srtLines.push(c.lines.join("\n"));
		srtLines.push("");
	});
	const srtPath = path.join(OUTPUT_V4, "INUT-Keychain-v4.srt");
	fs.writeFileSync(srtPath, srtLines.join("\n"), "utf8");
	console.log("Wrote SRT:", srtPath);

	// 3. Build clean broadcast-normalized Thảo V4 audio track (48kHz stereo WAV)
	const audioWav = path.join(SCRATCH, "v4-voice-master.wav");
	const filterParts = [];
	const mixInputs = [];
	AUDIO_SEGMENTS.forEach((seg, i) => {
		const dur = seg.srcOut - seg.srcIn;
		const fadeOutStart = Math.max(0, dur - 0.025).toFixed(3);
		const delayMs = Math.round(seg.dstStart * 1000);
		filterParts.push(
			`[0:a]atrim=start=${seg.srcIn.toFixed(3)}:end=${seg.srcOut.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.015,afade=t=out:st=${fadeOutStart}:d=0.025,adelay=${delayMs}|${delayMs},apad=whole_dur=${FINAL_DURATION.toFixed(3)}[v${i}]`
		);
		mixInputs.push(`[v${i}]`);
	});
	filterParts.push(
		`${mixInputs.join("")}amix=inputs=${AUDIO_SEGMENTS.length}:normalize=0:duration=first,highpass=f=80,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,aformat=channel_layouts=stereo,atrim=0:${FINAL_DURATION.toFixed(3)}[aout]`
	);
	run(
		"ffmpeg",
		[
			"-y",
			"-i",
			VOICE_SRC,
			"-filter_complex",
			filterParts.join(";"),
			"-map",
			"[aout]",
			"-c:a",
			"pcm_s16le",
			audioWav,
		],
		"Assemble clean 28s Thảo V4 master audio track"
	);

	// 4. Keep / re-verify CLEAN version (no text overlays, no audio) — exact 1080x1920 60fps H.264
	const cleanPath = path.join(OUTPUT_V4, "INUT-Keychain-v4-clean.mp4");
	if (!fs.existsSync(cleanPath)) {
		const baseVideoFilter = `trim=start=${RAW_START}:duration=${FINAL_DURATION},setpts=PTS-STARTPTS,fps=${OUTPUT_FPS},crop=1000:1488:0:286,scale=1080:1608:flags=lanczos,pad=1080:1920:0:96:color=#15161b,setsar=1`;
		run(
			"ffmpeg",
			[
				"-y",
				"-i",
				RAW_TAKE,
				"-vf",
				baseVideoFilter,
				"-t",
				FINAL_DURATION.toFixed(3),
				"-an",
				"-c:v",
				"libx264",
				"-profile:v",
				"high",
				"-level",
				"4.2",
				"-preset",
				"slow",
				"-crf",
				"17",
				"-pix_fmt",
				"yuv420p",
				"-movflags",
				"+faststart",
				cleanPath,
			],
			"Encode INUT-Keychain-v4-clean.mp4"
		);
	}

	// 5. Render FINAL edited video (same clean video + native Vietnamese subtitles + ending CTA + new 28s Thảo V4 AAC audio)
	const finalPath = path.join(OUTPUT_V4, "INUT-Keychain-v4-real-ui.mp4");
	const inputs = ["-i", cleanPath, "-i", audioWav];
	const allOverlays = [
		...SUB_CUES.map((c) => ({
			file: path.join(OVERLAY_DIR, `${c.id}.png`),
			start: c.start,
			end: c.end,
		})),
		{
			file: path.join(OVERLAY_DIR, `${CTA_OVERLAY.id}.png`),
			start: CTA_OVERLAY.start,
			end: CTA_OVERLAY.end,
		},
	];
	for (const ov of allOverlays) {
		inputs.push("-i", ov.file);
	}

	const ovFilters = [];
	let prevLabel = "[0:v]";
	allOverlays.forEach((ov, idx) => {
		const inIdx = idx + 2;
		const outLabel = idx === allOverlays.length - 1 ? "[vfinal]" : `[vov${idx}]`;
		ovFilters.push(
			`${prevLabel}[${inIdx}:v]overlay=0:0:enable='between(t,${ov.start.toFixed(3)},${ov.end.toFixed(3)})'${outLabel}`
		);
		prevLabel = outLabel;
	});

	run(
		"ffmpeg",
		[
			"-y",
			...inputs,
			"-filter_complex",
			ovFilters.join(";"),
			"-map",
			"[vfinal]",
			"-map",
			"1:a",
			"-c:v",
			"libx264",
			"-profile:v",
			"high",
			"-level",
			"4.2",
			"-preset",
			"slow",
			"-crf",
			"17",
			"-pix_fmt",
			"yuv420p",
			"-c:a",
			"aac",
			"-b:a",
			"192k",
			"-ar",
			"48000",
			"-movflags",
			"+faststart",
			"-shortest",
			finalPath,
		],
		"Encode INUT-Keychain-v4-real-ui.mp4"
	);

	console.log("\n=== BUILD COMPLETE ===");
	console.log("Clean:", cleanPath);
	console.log("Final:", finalPath);
	console.log("SRT:  ", srtPath);
}

main();
