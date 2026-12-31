import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const REPO = "/Users/tin.phamv/work/personal/inut-design";
const VOICE_WAV = "/Users/tin.phamv/Downloads/INUT-Keychain-Builder-v5.2-Thao.wav";
const OUT_DIR = path.join(REPO, "motion-studio/output/v5.2");
const RAW_AUDIO = path.join(OUT_DIR, "raw/v52-master-mix-raw.wav");
const FINAL_AUDIO = path.join(OUT_DIR, "raw/v52-master-mix.wav");
const BGM_ONLY = path.join(OUT_DIR, "raw/v52-bgm-sfx-only.wav");

const SR = 48000;
const DURATION_SEC = 29.5;
const TOTAL_SAMPLES = Math.round(SR * DURATION_SEC); // 1,416,000 exact

// Read unmodified master WAV (48kHz mono PCM -> Float32, exact 1x from t=0.000s, ZERO stretching/trimming/editing!)
const voicePcmBuf = execFileSync(
	"ffmpeg",
	["-v", "error", "-i", VOICE_WAV, "-ar", String(SR), "-ac", "1", "-f", "f32le", "-acodec", "pcm_f32le", "-"],
	{ maxBuffer: 32 * 1024 * 1024 }
);
const voiceSrc = new Float32Array(voicePcmBuf.buffer, voicePcmBuf.byteOffset, voicePcmBuf.byteLength / 4);
if (voiceSrc.length !== TOTAL_SAMPLES) {
	console.warn(`Warning: voice length ${voiceSrc.length} vs expected ${TOTAL_SAMPLES}`);
}

let rngState = 0x52c0ffee;
function rand() {
	rngState = (rngState * 1664525 + 1013904223) >>> 0;
	return (rngState / 0xffffffff) * 2 - 1;
}

function addStereo(L, R, idx, vL, vR = vL) {
	if (idx < 0 || idx >= TOTAL_SAMPLES) return;
	L[idx] += vL;
	R[idx] += vR;
}

// Measure spoken-only RMS of voiceover (exclude silences below -38 dBFS) so BGM sits cleanly 17–19 dB below voice!
function computeSpeechRms(arr) {
	const win = Math.floor(SR * 0.05);
	let sumSq = 0;
	let count = 0;
	for (let i = 0; i + win <= arr.length; i += win) {
		let wSq = 0;
		for (let j = 0; j < win; j++) wSq += arr[i + j] * arr[i + j];
		const rms = Math.sqrt(wSq / win);
		if (rms > 0.015) {
			sumSq += wSq;
			count += win;
		}
	}
	return Math.sqrt(sumSq / Math.max(1, count));
}

// --- 1. Original Minimal Warm Studio Background Bed (modern product showcase, 108 BPM) ---
// Continues gently from 0.00s all the way to 29.50s (smooth fade-in 0.25s, smooth fade-out 28.95..29.50s)
function renderMinimalBgm(bgmL, bgmR) {
	const bpm = 108;
	const beatDur = 60 / bpm; // ~0.5556s
	// Warm modern chord progression: Cmaj9 -> Am9 -> Fmaj7 -> G6
	const chords = [
		[261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
		[220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
		[174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
		[196.0, 246.94, 293.66, 329.63, 440.0],  // G6/9
	];
	const bassNotes = [130.81, 110.0, 87.31, 98.0];

	const totalBeats = Math.ceil(DURATION_SEC / beatDur) + 2;
	for (let beat = 0; beat < totalBeats; beat++) {
		const t0 = beat * beatDur;
		if (t0 >= DURATION_SEC) break;
		const bar = Math.floor(beat / 4);
		const beatInBar = beat % 4;
		const chord = chords[bar % chords.length];
		const bass = bassNotes[bar % bassNotes.length];

		// Soft warm electric-piano chord on bar downbeat (beat 0) and gentle echo on beat 2.5
		if (beatInBar === 0) {
			const dur = beatDur * 3.8;
			const len = Math.floor(dur * SR);
			const s0 = Math.floor(t0 * SR);
			for (let nIdx = 0; nIdx < chord.length; nIdx++) {
				const f = chord[nIdx];
				const strum = Math.floor(nIdx * 0.018 * SR);
				const panL = 0.65 + (nIdx % 2 === 0 ? 0.25 : -0.15);
				const panR = 1.3 - panL;
				const amp = nIdx === 0 ? 0.095 : 0.072;
				for (let i = 0; i < len; i++) {
					const t = i / SR;
					const env = Math.min(1, t / 0.015) * Math.exp(-t * 1.45);
					const tone =
						Math.sin(2 * Math.PI * f * t) +
						0.16 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 5.5);
					const v = tone * env * amp;
					addStereo(bgmL, bgmR, s0 + strum + i, v * panL, v * panR);
				}
			}
		}

		// Delicate muted marimba/kalimba arpeggio note on off-beats for subtle forward pulse
		const arpNote = chord[(beatInBar + bar) % chord.length] * 2;
		{
			const len = Math.floor(0.28 * SR);
			const s0 = Math.floor((t0 + beatDur * 0.5) * SR);
			const amp = beatInBar === 1 || beatInBar === 3 ? 0.036 : 0.022;
			const panL = beat % 2 === 0 ? 0.82 : 0.58;
			const panR = 1.4 - panL;
			for (let i = 0; i < len; i++) {
				const t = i / SR;
				const env = Math.min(1, t / 0.004) * Math.exp(-t * 11.0);
				const v = Math.sin(2 * Math.PI * arpNote * t) * env * amp;
				addStereo(bgmL, bgmR, s0 + i, v * panL, v * panR);
			}
		}

		// Round warm sub-bass on beat 0 and beat 2
		if (beatInBar === 0 || beatInBar === 2) {
			const len = Math.floor(beatDur * 1.85 * SR);
			const s0 = Math.floor(t0 * SR);
			const amp = beatInBar === 0 ? 0.13 : 0.085;
			for (let i = 0; i < len; i++) {
				const t = i / SR;
				const env = Math.min(1, t / 0.02) * Math.exp(-t * 2.2);
				const v = (Math.sin(2 * Math.PI * bass * t) * 0.88 + Math.sin(2 * Math.PI * bass * 2 * t) * 0.12) * env * amp;
				addStereo(bgmL, bgmR, s0 + i, v, v);
			}
		}

		// Ultra-soft brushed pulse on beats 0 & 2 (kick) and light wooden snap on beats 1 & 3
		if (beatInBar === 0 || beatInBar === 2) {
			const len = Math.floor(0.11 * SR);
			const s0 = Math.floor(t0 * SR);
			for (let i = 0; i < len; i++) {
				const t = i / SR;
				const f = 54 + 68 * Math.exp(-t * 36);
				const v = Math.sin(2 * Math.PI * f * t) * Math.min(1, t / 0.004) * Math.exp(-t * 24) * 0.14;
				addStereo(bgmL, bgmR, s0 + i, v, v);
			}
		} else {
			const len = Math.floor(0.045 * SR);
			const s0 = Math.floor(t0 * SR);
			let prev = 0;
			for (let i = 0; i < len; i++) {
				const t = i / SR;
				const n = rand();
				const hp = n - prev * 0.7;
				prev = n;
				const v = hp * Math.exp(-t * 90) * 0.042;
				addStereo(bgmL, bgmR, s0 + i, v * 0.9, v * 1.1);
			}
		}
	}

	// Smooth low-pass warmth filter + clean fade-in (0..0.25s) and fade-out (28.95..29.50s)
	let lpL = 0, lpR = 0;
	for (let i = 0; i < TOTAL_SAMPLES; i++) {
		lpL = lpL * 0.62 + bgmL[i] * 0.38;
		lpR = lpR * 0.62 + bgmR[i] * 0.38;
		const t = i / SR;
		let env = 1.0;
		if (t < 0.25) env *= t / 0.25;
		if (t > 28.95) env *= Math.max(0, (DURATION_SEC - t) / 0.55);
		bgmL[i] = lpL * env;
		bgmR[i] = lpR * env;
	}
}

// --- 2. Minimal Tactile SFX per Handoff ---
// "Một click nhỏ khi dán, tiếng chạm kim loại lúc đổi khoen, âm chuyển nhẹ lúc xoay, một tiếng báo khi tải xong."
// + "Dùng click nhẹ thay tiếng đệm" during 16.91-18.08s
function addSoftClick(L, R, tSec, amp = 0.16, freq = 1950) {
	const s0 = Math.floor(tSec * SR);
	const len = Math.floor(0.022 * SR);
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		const tone = Math.sin(2 * Math.PI * freq * t) * 0.65 + Math.sin(2 * Math.PI * (freq * 1.8) * t) * 0.25;
		const tap = rand() * 0.35 * Math.exp(-t * 320);
		const v = (tone + tap) * Math.min(1, t / 0.001) * Math.exp(-t * 210) * amp;
		addStereo(L, R, s0 + i, v, v);
	}
}

function addMetallicClink(L, R, tSec, baseFreq = 2680, amp = 0.16) {
	const partials = [1.0, 1.52, 2.18, 3.07];
	const weights = [1.0, 0.58, 0.32, 0.16];
	const s0 = Math.floor(tSec * SR);
	const len = Math.floor(0.38 * SR);
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		let v = 0;
		for (let p = 0; p < partials.length; p++) {
			v += Math.sin(2 * Math.PI * baseFreq * partials[p] * t) * weights[p] * Math.exp(-t * (10 + p * 4.5));
		}
		v *= Math.min(1, t / 0.0012) * amp;
		addStereo(L, R, s0 + i, v * 0.94, v * 1.06);
	}
}

function addSoftWhoosh(L, R, tStart, durSec = 1.45, amp = 0.085) {
	const s0 = Math.floor(tStart * SR);
	const len = Math.floor(durSec * SR);
	let lp = 0;
	let bp = 0;
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		const u = t / durSec;
		// Smooth bell curve peaking right around 90° mica edge pass
		const env = Math.pow(Math.sin(Math.PI * u), 1.8);
		const n = rand();
		const alpha = 0.04 + 0.10 * Math.sin(Math.PI * u);
		lp = lp + alpha * (n - lp);
		bp = bp + 0.015 * (lp - bp);
		const air = (lp - bp) * env * amp;
		// Gentle left-to-right stereo pan following rotation
		const panR = 0.35 + 0.65 * u;
		const panL = 1.3 - panR;
		addStereo(L, R, s0 + i, air * panL, air * panR);
	}
}

function addSuccessChime(L, R, tSec, amp = 0.15) {
	// Clean two-note rising studio confirmation (C6 -> G6)
	const notes = [
		{ dt: 0.0, f: 1046.5, decay: 9.5, gain: 0.85 },
		{ dt: 0.085, f: 1567.98, decay: 7.5, gain: 1.0 },
	];
	for (const n of notes) {
		const s0 = Math.floor((tSec + n.dt) * SR);
		const len = Math.floor(0.42 * SR);
		for (let i = 0; i < len; i++) {
			const t = i / SR;
			const env = Math.min(1, t / 0.004) * Math.exp(-t * n.decay);
			const tone = Math.sin(2 * Math.PI * n.f * t) + 0.22 * Math.sin(2 * Math.PI * n.f * 2 * t) * Math.exp(-t * 16);
			const v = tone * env * amp * n.gain;
			addStereo(L, R, s0 + i, v * 0.96, v * 1.04);
		}
	}
}

function renderSfx(sfxL, sfxR) {
	// 1. Soft click when pasting Front A (4.31s)
	addSoftClick(sfxL, sfxR, 4.31, 0.18, 1850);

	// 2. Subtle tap when opening Khoen (7.58s)
	addSoftClick(sfxL, sfxR, 7.58, 0.10, 1650);

	// 3. Delicate metallic ring clink when selecting gold ring Móc 7 (9.38s)
	addSoftClick(sfxL, sfxR, 9.38, 0.13, 2100);
	addMetallicClink(sfxL, sfxR, 9.40, 2650, 0.15);

	// 4. Soft click when pasting Back B (12.26s)
	addSoftClick(sfxL, sfxR, 12.26, 0.16, 1900);

	// 5. Soft airy movement whoosh during continuous 3D flip (14.22 -> 15.85s)
	addSoftWhoosh(sfxL, sfxR, 14.28, 1.50, 0.11);

	// 6. Clean light UI clicks in the 16.91-18.08s silent transition beat (replacing filler!)
	addSoftClick(sfxL, sfxR, 17.00, 0.16, 1950);
	addSoftClick(sfxL, sfxR, 17.64, 0.18, 2150);

	// 7. Ultra-light micro-clicks on the 3 export mode switches (gentle, never masking voice)
	addSoftClick(sfxL, sfxR, 20.23, 0.09, 2050);
	addSoftClick(sfxL, sfxR, 21.22, 0.09, 2150);
	addSoftClick(sfxL, sfxR, 22.58, 0.09, 2250);

	// 8. Soft click on Xuất PNG (23.78s) + bright completion chime when green "Đã xuất" appears (24.37s)
	addSoftClick(sfxL, sfxR, 23.78, 0.14, 1900);
	addSuccessChime(sfxL, sfxR, 24.37, 0.15);
}

function writeWavStereo(outPath, L, R) {
	const numFrames = L.length;
	const dataSize = numFrames * 4;
	const buf = Buffer.alloc(44 + dataSize);
	buf.write("RIFF", 0);
	buf.writeUInt32LE(36 + dataSize, 4);
	buf.write("WAVE", 8);
	buf.write("fmt ", 12);
	buf.writeUInt32LE(16, 16);
	buf.writeUInt16LE(1, 20);
	buf.writeUInt16LE(2, 22);
	buf.writeUInt32LE(SR, 24);
	buf.writeUInt32LE(SR * 4, 28);
	buf.writeUInt16LE(4, 32);
	buf.writeUInt16LE(16, 34);
	buf.write("data", 36);
	buf.writeUInt32LE(dataSize, 40);

	for (let i = 0; i < numFrames; i++) {
		const sL = Math.max(-0.99, Math.min(0.99, L[i]));
		const sR = Math.max(-0.99, Math.min(0.99, R[i]));
		buf.writeInt16LE(Math.round(sL * 32767), 44 + i * 4);
		buf.writeInt16LE(Math.round(sR * 32767), 44 + i * 4 + 2);
	}
	fs.writeFileSync(outPath, buf);
}

// Compute exact BGM gain so BGM RMS is strictly 18.0 dB quieter than Voice speech RMS (per handoff: 15-20 dB lower!)
const bgmL = new Float32Array(TOTAL_SAMPLES);
const bgmR = new Float32Array(TOTAL_SAMPLES);
const sfxL = new Float32Array(TOTAL_SAMPLES);
const sfxR = new Float32Array(TOTAL_SAMPLES);

renderMinimalBgm(bgmL, bgmR);
renderSfx(sfxL, sfxR);

const voiceSpeechRms = computeSpeechRms(voiceSrc);
let bgmSq = 0;
for (let i = 0; i < TOTAL_SAMPLES; i++) {
	const m = 0.5 * (bgmL[i] + bgmR[i]);
	bgmSq += m * m;
}
const rawBgmRms = Math.sqrt(bgmSq / TOTAL_SAMPLES);
const targetDeltaDb = -18.0; // right in the sweet spot of -15..-20 dB!
const targetBgmRms = voiceSpeechRms * Math.pow(10, targetDeltaDb / 20);
const bgmGain = targetBgmRms / Math.max(1e-6, rawBgmRms);

// Keep voice at 0.90 (-0.9 dB) so adding subtle BGM/SFX never clips voice peaks (-0.42 dBFS -> ~-1.3 dBFS peak)
const voiceGain = 0.90;
const scaledBgmGain = bgmGain * voiceGain;

const mixL = new Float32Array(TOTAL_SAMPLES);
const mixR = new Float32Array(TOTAL_SAMPLES);
const bedL = new Float32Array(TOTAL_SAMPLES);
const bedR = new Float32Array(TOTAL_SAMPLES);

for (let i = 0; i < TOTAL_SAMPLES; i++) {
	const v = i < voiceSrc.length ? voiceSrc[i] * voiceGain : 0;
	const bL = bgmL[i] * scaledBgmGain;
	const bR = bgmR[i] * scaledBgmGain;
	bedL[i] = bL + sfxL[i];
	bedR[i] = bR + sfxR[i];
	mixL[i] = v + bedL[i];
	mixR[i] = v + bedR[i];
}

writeWavStereo(RAW_AUDIO, mixL, mixR);
writeWavStereo(BGM_ONLY, bedL, bedR);

// Safety brickwall true-peak limiter ONLY above -1.0 dBTP (does NOT alter voice tone, speed, or dynamics!)
execFileSync(
	"ffmpeg",
	[
		"-y",
		"-v",
		"error",
		"-i",
		RAW_AUDIO,
		"-af",
		"alimiter=limit=0.89:attack=2:release=35:level=false",
		"-ar",
		String(SR),
		"-ac",
		"2",
		"-c:a",
		"pcm_s16le",
		FINAL_AUDIO,
	],
	{ stdio: "inherit" }
);

const voiceDb = 20 * Math.log10(voiceSpeechRms * voiceGain);
const bgmDb = 20 * Math.log10(rawBgmRms * scaledBgmGain);
console.log(`Master audio written -> ${FINAL_AUDIO}`);
console.log(`  Duration: ${(TOTAL_SAMPLES / SR).toFixed(6)}s (${TOTAL_SAMPLES} samples @ ${SR} Hz stereo)`);
console.log(`  Voice speech RMS: ${voiceDb.toFixed(2)} dBFS`);
console.log(`  BGM bed RMS:      ${bgmDb.toFixed(2)} dBFS (delta = ${(bgmDb - voiceDb).toFixed(2)} dB, target -15..-20 dB)`);
