import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "..");
const V3_CAP = path.join(STUDIO_ROOT, "captures/v3");
const V3_OUT = path.join(STUDIO_ROOT, "output/v3");
const argVoice = process.argv.find((a) => a.startsWith("--voice="))?.split("=")[1] || "adam";
const VOICE_SRC = path.join(V3_CAP, argVoice === "thao" ? "voice-thao-v3.mp3" : "voice-launch-v3.mp3");
const CLIPS_DIR = path.join(V3_CAP, argVoice === "thao" ? "voice-clips-thao" : "voice-clips");
fs.mkdirSync(CLIPS_DIR, { recursive: true });
fs.mkdirSync(V3_OUT, { recursive: true });

const SR = 48000;
const DURATION_SEC = 30.0;
const TOTAL_SAMPLES = Math.round(SR * DURATION_SEC);

const VOICE_PROFILES = {
	adam: [
		{ id: "line1_5k", srcStart: 1.04, srcEnd: 3.02, placeAt: 0.12, text: "Ê, biết tui chạy năm cây vì gì không?" },
		{ id: "line2_inut", srcStart: 3.30, srcEnd: 5.92, placeAt: 2.65, text: "INUT vừa ra mắt công cụ tự thiết kế móc khóa!" },
		{ id: "line3_border", srcStart: 6.24, srcEnd: 9.35, placeAt: 5.55, text: "Tải hình lên… ồ, viền ôm theo nét vẽ luôn!" },
		{ id: "line4_twofaces", srcStart: 9.72, srcEnd: 12.86, placeAt: 11.10, text: "Mặt trước, tui để thành tích. Mặt sau thì được chọn một hình khác." },
		{ id: "line5_reason", srcStart: 13.26, srcEnd: 15.55, placeAt: 15.25, text: "Còn đây… mới là lý do tui chạy." },
		{ id: "line6_noodle", srcStart: 15.90, srcEnd: 16.74, placeAt: 18.78, text: "Một tô mì!" },
		{ id: "line7a_coffee", srcStart: 17.52, srcEnd: 18.96, placeAt: 22.05, text: "Đứa chạy vì cà phê." },
		{ id: "line7b_banhmi", srcStart: 19.22, srcEnd: 20.52, placeAt: 23.75, text: "Đứa lại chạy vì bánh mì." },
		{ id: "line8_cta", srcStart: 20.86, srcEnd: 22.72, placeAt: 26.25, text: "Còn bạn… sẽ để gì ở mặt sau?" },
	],
	thao: [
		{ id: "line1_5k", srcStart: 0.00, srcEnd: 2.29, placeAt: 0.10, text: "Ê, biết tui chạy năm cây vì gì không?" },
		{ id: "line2_inut", srcStart: 2.67, srcEnd: 5.21, placeAt: 2.60, text: "INUT vừa ra mắt công cụ tự thiết kế móc khóa!" },
		{ id: "line3_border", srcStart: 5.70, srcEnd: 9.14, placeAt: 5.25, text: "Tải hình lên… ồ, viền ôm theo nét vẽ luôn!" },
		{ id: "line4_twofaces", srcStart: 9.58, srcEnd: 12.96, placeAt: 10.95, text: "Mặt trước, tui để thành tích. Mặt sau thì được chọn một hình khác." },
		{ id: "line5_reason", srcStart: 13.48, srcEnd: 15.67, placeAt: 15.30, text: "Còn đây… mới là lý do tui chạy." },
		{ id: "line6_noodle", srcStart: 16.05, srcEnd: 17.49, placeAt: 18.72, text: "Một tô mì!" },
		{ id: "line7a_coffee", srcStart: 17.64, srcEnd: 19.27, placeAt: 22.00, text: "Đứa chạy vì cà phê." },
		{ id: "line7b_banhmi", srcStart: 19.51, srcEnd: 20.87, placeAt: 23.72, text: "Đứa lại chạy vì bánh mì." },
		{ id: "line8_cta", srcStart: 21.27, srcEnd: 23.12, placeAt: 26.15, text: "Còn bạn… sẽ để gì ở mặt sau?" },
	],
};
const VOICE_SEGMENTS = VOICE_PROFILES[argVoice] || VOICE_PROFILES.adam;

function extractMonoFloat32(mp3Path, startSec, endSec, outWav) {
	const dur = Math.max(0.1, endSec - startSec);
	execFileSync(
		"ffmpeg",
		[
			"-y",
			"-v",
			"error",
			"-ss",
			startSec.toFixed(3),
			"-t",
			dur.toFixed(3),
			"-i",
			mp3Path,
			"-ar",
			String(SR),
			"-ac",
			"1",
			"-af",
			"highpass=f=85,afade=t=in:st=0:d=0.015,afade=t=out:st=" + Math.max(0, dur - 0.025).toFixed(3) + ":d=0.025",
			outWav,
		],
		{ stdio: "pipe" }
	);
	const pcm = execFileSync(
		"ffmpeg",
		["-v", "error", "-i", outWav, "-f", "f32le", "-acodec", "pcm_f32le", "-"],
		{ maxBuffer: 20 * 1024 * 1024 }
	);
	return new Float32Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 4);
}

// Deterministic PRNG for noise bursts (foley rustles, hi-hats, pen trace)
let rngState = 0x12345678;
function rand() {
	rngState = (rngState * 1664525 + 1013904223) >>> 0;
	return (rngState / 0xffffffff) * 2 - 1;
}

function addStereo(L, R, sampleIdx, valL, valR = valL) {
	if (sampleIdx < 0 || sampleIdx >= TOTAL_SAMPLES) return;
	L[sampleIdx] += valL;
	R[sampleIdx] += valR;
}

// --- 1. Procedural 120 BPM Warm Acoustic-LoFi Launch Groove ---
function renderGroove(musicL, musicR) {
	const beatDur = 0.5; // 120 BPM = 0.5s/beat
	// Chord progression (Fmaj7 -> G6 -> Em7 -> Am7), warm Rhodes/marimba vibes
	const chords = [
		[174.61, 220.0, 261.63, 329.63], // Fmaj7
		[196.0, 246.94, 293.66, 329.63], // G6
		[164.81, 196.0, 246.94, 293.66], // Em7
		[220.0, 261.63, 329.63, 392.0], // Am7
	];
	const bassNotes = [87.31, 98.0, 82.41, 110.0];

	// Start groove at 2.5s (beat 5) through 29.8s, with dramatic dropout 17.7s-18.1s
	for (let beat = 5; beat < 60; beat++) {
		const t0 = beat * beatDur;
		// Hard music dropout in 17.7..18.7s for suspense + punchline bowl clink
		if (t0 >= 17.5 && t0 < 18.8) continue;
		const isThinSection = t0 >= 15.0 && t0 < 17.5;
		const bar = Math.floor((beat - 5) / 4);
		const beatInBar = (beat - 5) % 4;
		const chord = chords[bar % chords.length];
		const bassFreq = bassNotes[bar % bassNotes.length];

		// Warm Kick on beats 0 & 2 (softened in thin section)
		if (beatInBar === 0 || beatInBar === 2) {
			const kickAmp = isThinSection ? 0.14 : 0.28;
			const len = Math.floor(0.16 * SR);
			const s0 = Math.floor(t0 * SR);
			for (let i = 0; i < len; i++) {
				const t = i / SR;
				const f = 52 + 115 * Math.exp(-t * 34);
				const env = Math.exp(-t * 20) * Math.min(1, t * 400);
				const v = Math.sin(2 * Math.PI * f * t) * env * kickAmp;
				addStereo(musicL, musicR, s0 + i, v, v);
			}
		}

		// Crisp rimshot / soft clap on beats 1 & 3 (omit in thin section)
		if (!isThinSection && (beatInBar === 1 || beatInBar === 3)) {
			const len = Math.floor(0.09 * SR);
			const s0 = Math.floor(t0 * SR);
			for (let i = 0; i < len; i++) {
				const t = i / SR;
				const env = Math.exp(-t * 42);
				const rim = Math.sin(2 * Math.PI * 410 * t) * 0.4 + Math.sin(2 * Math.PI * 980 * t) * 0.25;
				const noise = rand() * 0.45 * Math.exp(-t * 55);
				const v = (rim + noise) * env * 0.14;
				addStereo(musicL, musicR, s0 + i, v * 0.92, v * 1.08);
			}
		}

		// Gentle 8th-note shaker/hi-hat
		for (let sub = 0; sub < 2; sub++) {
			const ts = t0 + sub * 0.25;
			if (ts >= 17.65 && ts < 18.8) continue;
			const hatAmp = isThinSection ? 0.025 : sub === 0 ? 0.05 : 0.032;
			const len = Math.floor(0.045 * SR);
			const s0 = Math.floor(ts * SR);
			let prev = 0;
			for (let i = 0; i < len; i++) {
				const t = i / SR;
				const n = rand();
				const hp = n - prev; // simple highpass
				prev = n;
				const v = hp * Math.exp(-t * 80) * hatAmp;
				addStereo(musicL, musicR, s0 + i, v * (sub === 0 ? 1.1 : 0.85), v * (sub === 0 ? 0.85 : 1.1));
			}
		}

		// Warm plucked Rhodes/marimba chord on bar downbeat & beat 2.5 syncopation
		if (!isThinSection && (beatInBar === 0 || beatInBar === 2)) {
			const chordAmp = beatInBar === 0 ? 0.075 : 0.052;
			const len = Math.floor(0.85 * SR);
			const s0 = Math.floor(t0 * SR);
			for (let nIdx = 0; nIdx < chord.length; nIdx++) {
				const f = chord[nIdx];
				const panL = 0.65 + (nIdx % 2 === 0 ? 0.35 : -0.2);
				const panR = 1.3 - panL;
				const strum = Math.floor(nIdx * 0.012 * SR);
				for (let i = 0; i < len; i++) {
					const t = i / SR;
					const env = Math.exp(-t * 4.2) * Math.min(1, t * 180);
					const tone = Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 9);
					const v = tone * env * chordAmp;
					addStereo(musicL, musicR, s0 + strum + i, v * panL, v * panR);
				}
			}
		}

		// Warm round bass note on beat 0 & 2
		if (!isThinSection && (beatInBar === 0 || beatInBar === 2)) {
			const len = Math.floor(0.45 * SR);
			const s0 = Math.floor(t0 * SR);
			for (let i = 0; i < len; i++) {
				const t = i / SR;
				const env = Math.exp(-t * 4.5) * Math.min(1, t * 120);
				const v = (Math.sin(2 * Math.PI * bassFreq * t) * 0.8 + Math.sin(2 * Math.PI * bassFreq * 2 * t) * 0.2) * env * 0.14;
				addStereo(musicL, musicR, s0 + i, v, v);
			}
		}
	}

	// Smooth music fade-out around dropout (17.60..17.75) and end (29.2..30.0)
	for (let i = 0; i < TOTAL_SAMPLES; i++) {
		const t = i / SR;
		let mult = 1;
		if (t >= 17.6 && t <= 18.75) {
			if (t < 17.72) mult = (17.72 - t) / 0.12;
			else if (t < 18.65) mult = 0;
			else mult = (t - 18.65) / 0.1;
		}
		if (t > 29.2) mult *= Math.max(0, (30.0 - t) / 0.8);
		musicL[i] *= mult;
		musicR[i] *= mult;
	}
}

// --- 2. Tactile Foley SFX (Metallic ring, footsteps, pen trace, gold click, bowl clink, ice, paper) ---
function addMetallicClink(L, R, tSec, baseFreq = 2650, amp = 0.24, decay = 9.5) {
	const partials = [1, 1.48, 2.13, 3.04];
	const amps = [1.0, 0.6, 0.35, 0.18];
	const s0 = Math.floor(tSec * SR);
	const len = Math.floor(0.42 * SR);
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		let v = 0;
		for (let p = 0; p < partials.length; p++) {
			v += Math.sin(2 * Math.PI * baseFreq * partials[p] * t) * amps[p] * Math.exp(-t * (decay + p * 4));
		}
		v *= Math.min(1, t * 900) * amp;
		addStereo(L, R, s0 + i, v * 0.96, v * 1.04);
	}
}

function addSoftThud(L, R, tSec, freq = 135, amp = 0.26) {
	const s0 = Math.floor(tSec * SR);
	const len = Math.floor(0.11 * SR);
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		const f = freq * Math.exp(-t * 16) + 48;
		const v = (Math.sin(2 * Math.PI * f * t) + rand() * 0.18 * Math.exp(-t * 45)) * Math.exp(-t * 28) * Math.min(1, t * 500) * amp;
		addStereo(L, R, s0 + i, v, v);
	}
}

function addCrispClick(L, R, tSec, amp = 0.28) {
	const s0 = Math.floor(tSec * SR);
	const len = Math.floor(0.024 * SR);
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		const v = (Math.sin(2 * Math.PI * 1850 * t) * 0.6 + rand() * 0.5) * Math.exp(-t * 220) * amp;
		addStereo(L, R, s0 + i, v, v);
	}
}

function addPenTrace(L, R, tStart, durSec, amp = 0.085) {
	const s0 = Math.floor(tStart * SR);
	const len = Math.floor(durSec * SR);
	let lp = 0;
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		const env = Math.sin(Math.PI * (t / durSec));
		const n = rand();
		lp = lp * 0.72 + n * 0.28;
		const bp = lp - n * 0.18;
		const mod = 0.7 + 0.3 * Math.sin(2 * Math.PI * 11 * t);
		const v = bp * env * mod * amp;
		addStereo(L, R, s0 + i, v, v * 0.95);
	}
}

function addBowlChopstickClink(L, R, tSec) {
	// Resonant ceramic noodle bowl tap (1940 Hz + 3720 Hz) + woody click
	addCrispClick(L, R, tSec, 0.25);
	addMetallicClink(L, R, tSec + 0.004, 1940, 0.34, 11.0);
}

function addIceClink(L, R, tSec) {
	addMetallicClink(L, R, tSec, 3400, 0.18, 16);
	addMetallicClink(L, R, tSec + 0.055, 4150, 0.14, 18);
	addMetallicClink(L, R, tSec + 0.11, 2950, 0.11, 15);
}

function addPaperRustle(L, R, tSec) {
	const s0 = Math.floor(tSec * SR);
	const len = Math.floor(0.28 * SR);
	let prev = 0;
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		const env = Math.sin(Math.PI * (t / 0.28)) * (0.65 + 0.35 * Math.sin(2 * Math.PI * 26 * t));
		const n = rand();
		const hp = n - prev * 0.7;
		prev = n;
		const v = hp * env * 0.13;
		addStereo(L, R, s0 + i, v * 1.05, v * 0.95);
	}
}

function renderSfx(sfxL, sfxR) {
	// 0-2.5s: Opening metallic glint + two soft running footsteps + key ring jingle
	addMetallicClink(sfxL, sfxR, 0.14, 2900, 0.22, 11);
	addSoftThud(sfxL, sfxR, 0.45, 110, 0.18);
	addSoftThud(sfxL, sfxR, 0.92, 105, 0.16);
	addMetallicClink(sfxL, sfxR, 1.55, 3250, 0.14, 14);

	// 2.5s: File drop into Builder
	addSoftThud(sfxL, sfxR, 2.70, 140, 0.24);

	// 5.2-7.6s: Orange die-cut trace pen sound
	addPenTrace(sfxL, sfxR, 5.25, 2.15, 0.08);

	// 9.50s (f285): Crisp click + gold ring metallic chime (zero voice overlap!)
	addCrispClick(sfxL, sfxR, 9.50, 0.32);
	addMetallicClink(sfxL, sfxR, 9.53, 2480, 0.28, 7.5);

	// 13.35s: File B.png drop into Mặt sau
	addSoftThud(sfxL, sfxR, 13.35, 150, 0.22);

	// 18.62s (f559): Authentic chopstick clink on ceramic bowl right as VÌ TÔ MÌ NÀY lands!
	addBowlChopstickClink(sfxL, sfxR, 18.62);

	// 22.10s: Iced coffee cubes clink as Cà phê keychain lands
	addIceClink(sfxL, sfxR, 22.10);

	// 23.75s: Crisp paper bag rustle as Bánh mì keychain lands
	addPaperRustle(sfxL, sfxR, 23.75);
}

function writeWavStereo(outPath, L, R) {
	const numFrames = L.length;
	const dataSize = numFrames * 4; // 2 ch * 16-bit PCM
	const buf = Buffer.alloc(44 + dataSize);
	buf.write("RIFF", 0);
	buf.writeUInt32LE(36 + dataSize, 4);
	buf.write("WAVE", 8);
	buf.write("fmt ", 12);
	buf.writeUInt32LE(16, 16);
	buf.writeUInt16LE(1, 20); // PCM
	buf.writeUInt16LE(2, 22); // stereo
	buf.writeUInt32LE(SR, 24);
	buf.writeUInt32LE(SR * 4, 28);
	buf.writeUInt16LE(4, 32);
	buf.writeUInt16LE(16, 34);
	buf.write("data", 36);
	buf.writeUInt32LE(dataSize, 40);

	for (let i = 0; i < numFrames; i++) {
		const sL = Math.max(-0.98, Math.min(0.98, L[i]));
		const sR = Math.max(-0.98, Math.min(0.98, R[i]));
		buf.writeInt16LE(Math.round(sL * 32767), 44 + i * 4);
		buf.writeInt16LE(Math.round(sR * 32767), 44 + i * 4 + 2);
	}
	fs.writeFileSync(outPath, buf);
}

function formatSrtTime(sec) {
	const ms = Math.round(sec * 1000);
	const h = Math.floor(ms / 3600000);
	const m = Math.floor((ms % 3600000) / 60000);
	const s = Math.floor((ms % 60000) / 1000);
	const r = ms % 1000;
	return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(r).padStart(3, "0")}`;
}

async function run() {
	console.log("[V3-AUDIO] Slicing ElevenLabs voiceover into 9 exact beat-locked WAVs...");
	const voiceBuf = new Float32Array(TOTAL_SAMPLES);
	const duckEnvelope = new Float32Array(TOTAL_SAMPLES).fill(1.0);
	const srtLines = [];
	const timelineAudioMeta = [];

	for (let idx = 0; idx < VOICE_SEGMENTS.length; idx++) {
		const seg = VOICE_SEGMENTS[idx];
		const clipPath = path.join(CLIPS_DIR, `${seg.id}.wav`);
		const samples = extractMonoFloat32(VOICE_SRC, seg.srcStart, seg.srcEnd, clipPath);
		const startSample = Math.floor(seg.placeAt * SR);
		const durSec = samples.length / SR;

		for (let i = 0; i < samples.length && startSample + i < TOTAL_SAMPLES; i++) {
			voiceBuf[startSample + i] += samples[i] * 0.92;
		}

		// Duck music by -14 dB (0.20x linear) during speech with 120ms smooth attack/release
		const pad = Math.floor(0.12 * SR);
		const dStart = Math.max(0, startSample - pad);
		const dEnd = Math.min(TOTAL_SAMPLES - 1, startSample + samples.length + pad);
		for (let i = dStart; i <= dEnd; i++) {
			let factor = 0.22; // -13.2 dB duck
			if (i < startSample) {
				const p = (i - dStart) / Math.max(1, pad);
				factor = 1.0 - p * 0.78;
			} else if (i > startSample + samples.length) {
				const p = (i - (startSample + samples.length)) / Math.max(1, pad);
				factor = 0.22 + p * 0.78;
			}
			duckEnvelope[i] = Math.min(duckEnvelope[i], factor);
		}

		srtLines.push(
			`${idx + 1}\n${formatSrtTime(seg.placeAt)} --> ${formatSrtTime(seg.placeAt + durSec)}\n${seg.text}\n`
		);
		timelineAudioMeta.push({
			id: seg.id,
			startSec: +seg.placeAt.toFixed(2),
			endSec: +(seg.placeAt + durSec).toFixed(2),
			startFrame: Math.round(seg.placeAt * 30),
			endFrame: Math.round((seg.placeAt + durSec) * 30),
			text: seg.text,
		});
	}

	// Render 120 BPM groove + tactile Foley SFX
	console.log("[V3-AUDIO] Synthesizing 120 BPM studio groove + Foley SFX...");
	const musicL = new Float32Array(TOTAL_SAMPLES);
	const musicR = new Float32Array(TOTAL_SAMPLES);
	const sfxL = new Float32Array(TOTAL_SAMPLES);
	const sfxR = new Float32Array(TOTAL_SAMPLES);
	renderGroove(musicL, musicR);
	renderSfx(sfxL, sfxR);

	// Mix 1: Voiced Master (Voice + Ducked Groove + Foley SFX)
	const mixVoicedL = new Float32Array(TOTAL_SAMPLES);
	const mixVoicedR = new Float32Array(TOTAL_SAMPLES);
	// Mix 2: Clean No-Voice Master (Full Groove + Foley SFX)
	const mixCleanL = new Float32Array(TOTAL_SAMPLES);
	const mixCleanR = new Float32Array(TOTAL_SAMPLES);

	for (let i = 0; i < TOTAL_SAMPLES; i++) {
		const duck = duckEnvelope[i];
		mixVoicedL[i] = Math.tanh((voiceBuf[i] + musicL[i] * duck * 0.65 + sfxL[i] * 0.85) * 0.92);
		mixVoicedR[i] = Math.tanh((voiceBuf[i] + musicR[i] * duck * 0.65 + sfxR[i] * 0.85) * 0.92);

		mixCleanL[i] = Math.tanh((musicL[i] * 0.72 + sfxL[i] * 0.95) * 0.92);
		mixCleanR[i] = Math.tanh((musicR[i] * 0.72 + sfxR[i] * 0.95) * 0.92);
	}

	const suffix = argVoice === "thao" ? "-thao" : "";
	const rawVoiced = path.join(V3_CAP, `master-mix-voiced${suffix}-raw.wav`);
	const rawClean = path.join(V3_CAP, "master-mix-clean-raw.wav");
	const finalVoiced = path.join(V3_CAP, `master-mix-voiced${suffix}.wav`);
	const finalClean = path.join(V3_CAP, "master-mix-clean.wav");

	writeWavStereo(rawVoiced, mixVoicedL, mixVoicedR);
	writeWavStereo(rawClean, mixCleanL, mixCleanR);

	// True-peak limit to -1.5 dBTP (strictly below -1 dBTP per handoff!) via FFmpeg alimiter
	for (const [src, dst] of [
		[rawVoiced, finalVoiced],
		[rawClean, finalClean],
	]) {
		execFileSync(
			"ffmpeg",
			[
				"-y",
				"-v",
				"error",
				"-i",
				src,
				"-af",
				"alimiter=limit=0.84:attack=3:release=40:level=false",
				"-ar",
				String(SR),
				"-ac",
				"2",
				dst,
			],
			{ stdio: "pipe" }
		);
	}

	const srtPath = path.join(V3_OUT, `inut-keychain-launch-v3${suffix}.srt`);
	fs.writeFileSync(srtPath, srtLines.join("\n"));
	fs.writeFileSync(path.join(V3_CAP, `voice-schedule${suffix}.json`), JSON.stringify(timelineAudioMeta, null, 2));
	console.log(`[V3-AUDIO] Mastered (${argVoice}) voiced + clean WAVs and SRT saved -> ${finalVoiced}`);
	console.log(timelineAudioMeta);
}

run().catch((err) => {
	console.error("[V3-AUDIO] Failed:", err);
	process.exit(1);
});
