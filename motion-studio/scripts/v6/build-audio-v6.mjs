import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const REPO = "/Users/tin.phamv/work/personal/inut-design";
const VOICE_MP3 = path.join(
	REPO,
	"motion-studio/assets/v6-handoff/ElevenLabs_2026-12-31T04_32_45_Thảo - Sweet Southern Female_pvc_s0_sim75_v4.mp3"
);
const RAW_DIR = path.join(REPO, "motion-studio/output/v6/raw");
fs.mkdirSync(RAW_DIR, { recursive: true });

const RAW_MIX = path.join(RAW_DIR, "v6-master-mix-raw.wav");
const FINAL_MIX = path.join(RAW_DIR, "v6-master-mix.wav");
const VOICE_ONLY = path.join(RAW_DIR, "v6-voice-only.wav");
const BGM_SFX_ONLY = path.join(RAW_DIR, "v6-bgm-sfx-only.wav");

const SR = 48000;
const EXPECTED_SAMPLES = 1904640; // exact 39.680000s @ 48 kHz

// Decode official ElevenLabs MP3 at 1.0x from t=0.000s without any stretching/editing
const voicePcmBuf = execFileSync(
	"ffmpeg",
	["-v", "error", "-i", VOICE_MP3, "-ar", String(SR), "-ac", "1", "-f", "f32le", "-acodec", "pcm_f32le", "-"],
	{ maxBuffer: 64 * 1024 * 1024 }
);
const voiceSrc = new Float32Array(voicePcmBuf.buffer, voicePcmBuf.byteOffset, voicePcmBuf.byteLength / 4);
if (voiceSrc.length !== EXPECTED_SAMPLES) {
	throw new Error(`Decoded voice samples ${voiceSrc.length} !== expected ${EXPECTED_SAMPLES}`);
}
const TOTAL_SAMPLES = voiceSrc.length;
const DURATION_SEC = TOTAL_SAMPLES / SR; // 39.680000s exact

let rng = 0x6c0ffee7;
function rand() {
	rng = (rng * 1664525 + 1013904223) >>> 0;
	return (rng / 0xffffffff) * 2 - 1;
}

function addStereo(L, R, idx, vL, vR = vL) {
	if (idx < 0 || idx >= TOTAL_SAMPLES) return;
	L[idx] += vL;
	R[idx] += vR;
}

function computeSpeechRms(arr) {
	const win = Math.floor(SR * 0.05);
	let sumSq = 0;
	let count = 0;
	for (let i = 0; i + win <= arr.length; i += win) {
		let wSq = 0;
		for (let j = 0; j < win; j++) wSq += arr[i + j] * arr[i + j];
		if (Math.sqrt(wSq / win) > 0.015) {
			sumSq += wSq;
			count += win;
		}
	}
	return Math.sqrt(sumSq / Math.max(1, count));
}

// ============================================================================
// 1. Original Procedural Studio BGM with exact V6 dramatic music cuts:
//    - 0.00 -> 1.44s: playful warm intro -> CUT on "nhẹ" (1.44 -> 2.74s silent)
//    - 2.74 -> 11.58s: playful building groove -> CUT 11.58 -> 12.08s
//    - 12.10 -> 32.86s: bright upbeat fresh groove (Solution / Builder live!)
//    - 32.86 -> 33.86s: short comic cut on "À mà em ơi…"
//    - 33.88 -> 39.68s: warm upbeat finale resolving cleanly after "nhé!" (39.50s)
// ============================================================================
function bgmEnvelopeAt(t) {
	// Smooth 18ms anti-click ramps around every dramatic cut
	const ramp = 0.018;
	const clamp01 = (x) => Math.max(0, Math.min(1, x));
	if (t < 0.04) return clamp01(t / 0.04);
	// Cut 1: on "nhẹ" (1.44 -> 2.72s)
	if (t >= 1.44 && t < 2.72) {
		if (t < 1.44 + ramp) return 1 - (t - 1.44) / ramp;
		if (t > 2.72 - ramp) return (t - (2.72 - ramp)) / ramp;
		return 0;
	}
	// Cut 2: per handoff 11.58 -> 12.08s
	if (t >= 11.58 && t < 12.08) {
		if (t < 11.58 + ramp) return 1 - (t - 11.58) / ramp;
		if (t > 12.08 - ramp) return (t - (12.08 - ramp)) / ramp;
		return 0;
	}
	// Cut 3: short comic break during "À mà em ơi…" (32.86 -> 33.86s)
	if (t >= 32.86 && t < 33.86) {
		if (t < 32.86 + ramp) return 1 - (t - 32.86) / ramp;
		if (t > 33.86 - ramp) return (t - (33.86 - ramp)) / ramp;
		return 0;
	}
	// Clean tail fade ONLY after 39.50s ("nhé!" ends cleanly at 39.50s!)
	if (t > 39.35) {
		return clamp01((DURATION_SEC - t) / (DURATION_SEC - 39.35));
	}
	return 1.0;
}

function renderBgm(bgmL, bgmR) {
	const bpm = 114;
	const beatDur = 60 / bpm; // ~0.5263s

	// Section A (0..12.08s): playful cheeky groove (Dm9 - G13 - Cmaj9 - A7sus4)
	const chordsA = [
		[293.66, 349.23, 440.0, 523.25], // Dm7
		[246.94, 329.63, 392.0, 440.0],  // G6/9
		[261.63, 329.63, 392.0, 493.88], // Cmaj7
		[220.0, 293.66, 329.63, 392.0],  // A7sus4
	];
	const bassA = [146.83, 98.0, 130.81, 110.0];

	// Section B (12.08..39.68s): bright fresh uplifting INUT major groove (Fmaj9 - G6 - Em7 - Am9)
	const chordsB = [
		[349.23, 440.0, 523.25, 659.25], // Fmaj9
		[392.0, 493.88, 587.33, 659.25], // G6
		[329.63, 392.0, 493.88, 587.33], // Em7
		[261.63, 329.63, 392.0, 493.88], // Cmaj7/Am9 lift
	];
	const bassB = [174.61, 196.0, 164.81, 130.81];

	const totalBeats = Math.ceil(DURATION_SEC / beatDur) + 2;
	for (let beat = 0; beat < totalBeats; beat++) {
		const t0 = beat * beatDur;
		if (t0 >= DURATION_SEC) break;
		const isBright = t0 >= 12.05;
		const bar = Math.floor(beat / 4);
		const beatInBar = beat % 4;
		const chord = isBright ? chordsB[bar % chordsB.length] : chordsA[bar % chordsA.length];
		const bass = isBright ? bassB[bar % bassB.length] : bassA[bar % bassA.length];

		// Warm Rhodes / plucked chord stab on beat 0 (and light upbeat syncopation on beat 2.5 in Bright mode!)
		if (beatInBar === 0 || (isBright && beatInBar === 2)) {
			const dur = beatInBar === 0 ? beatDur * 2.6 : beatDur * 1.6;
			const len = Math.floor(dur * SR);
			const s0 = Math.floor(t0 * SR);
			const ampScale = beatInBar === 0 ? 1.0 : 0.62;
			for (let nIdx = 0; nIdx < chord.length; nIdx++) {
				const f = chord[nIdx];
				const strum = Math.floor(nIdx * 0.014 * SR);
				const panL = 0.62 + (nIdx % 2 === 0 ? 0.24 : -0.14);
				const panR = 1.24 - panL;
				const amp = (nIdx === 0 ? 0.088 : 0.068) * ampScale;
				for (let i = 0; i < len; i++) {
					const t = i / SR;
					const env = Math.min(1, t / 0.012) * Math.exp(-t * (isBright ? 1.85 : 2.5));
					const tone =
						Math.sin(2 * Math.PI * f * t) +
						0.18 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 6.0);
					const v = tone * env * amp;
					addStereo(bgmL, bgmR, s0 + strum + i, v * panL, v * panR);
				}
			}
		}

		// Playful marimba / kalimba pluck on off-beats
		const arpIdx = (beatInBar + bar) % chord.length;
		const arpFreq = chord[arpIdx] * (isBright ? 2.0 : 1.5);
		{
			const len = Math.floor(0.24 * SR);
			const s0 = Math.floor((t0 + beatDur * 0.5) * SR);
			const amp = isBright ? 0.042 : 0.032;
			const panL = beat % 2 === 0 ? 0.8 : 0.55;
			const panR = 1.35 - panL;
			for (let i = 0; i < len; i++) {
				const t = i / SR;
				const env = Math.min(1, t / 0.003) * Math.exp(-t * 13.0);
				const v = Math.sin(2 * Math.PI * arpFreq * t) * env * amp;
				addStereo(bgmL, bgmR, s0 + i, v * panL, v * panR);
			}
		}

		// Warm bouncy bass
		if (beatInBar === 0 || beatInBar === 2) {
			const len = Math.floor(beatDur * 1.45 * SR);
			const s0 = Math.floor(t0 * SR);
			const amp = beatInBar === 0 ? 0.125 : 0.085;
			for (let i = 0; i < len; i++) {
				const t = i / SR;
				const env = Math.min(1, t / 0.015) * Math.exp(-t * 2.8);
				const v = (Math.sin(2 * Math.PI * bass * t) * 0.86 + Math.sin(2 * Math.PI * bass * 2 * t) * 0.14) * env * amp;
				addStereo(bgmL, bgmR, s0 + i, v, v);
			}
		}

		// Soft kick & crisp light finger-snap / hi-hat groove
		if (beatInBar === 0 || beatInBar === 2) {
			const len = Math.floor(0.095 * SR);
			const s0 = Math.floor(t0 * SR);
			for (let i = 0; i < len; i++) {
				const t = i / SR;
				const f = 56 + 72 * Math.exp(-t * 38);
				const v = Math.sin(2 * Math.PI * f * t) * Math.min(1, t / 0.003) * Math.exp(-t * 26) * (isBright ? 0.15 : 0.11);
				addStereo(bgmL, bgmR, s0 + i, v, v);
			}
		} else {
			const len = Math.floor(0.045 * SR);
			const s0 = Math.floor(t0 * SR);
			let prev = 0;
			for (let i = 0; i < len; i++) {
				const t = i / SR;
				const n = rand();
				const hp = n - prev * 0.72;
				prev = n;
				const v = hp * Math.exp(-t * 85) * (isBright ? 0.048 : 0.036);
				addStereo(bgmL, bgmR, s0 + i, v * 0.9, v * 1.1);
			}
		}
	}

	// Clean resonant final chord hit at 38.90s resolving cleanly right after "nhé!" (39.50s -> 39.68s)
	{
		const finalChord = [261.63, 329.63, 392.0, 493.88, 587.33]; // Cmaj9
		const s0 = Math.floor(38.88 * SR);
		const len = TOTAL_SAMPLES - s0;
		for (let nIdx = 0; nIdx < finalChord.length; nIdx++) {
			const f = finalChord[nIdx];
			const strum = Math.floor(nIdx * 0.015 * SR);
			for (let i = 0; i < len - strum; i++) {
				const t = i / SR;
				const env = Math.min(1, t / 0.015) * Math.exp(-t * 2.4);
				const v = Math.sin(2 * Math.PI * f * t) * env * 0.085;
				addStereo(bgmL, bgmR, s0 + strum + i, v, v);
			}
		}
	}

	// Warm gentle lowpass + exact V6 cut envelopes
	let lpL = 0,
		lpR = 0;
	for (let i = 0; i < TOTAL_SAMPLES; i++) {
		lpL = lpL * 0.58 + bgmL[i] * 0.42;
		lpR = lpR * 0.58 + bgmR[i] * 0.42;
		const env = bgmEnvelopeAt(i / SR);
		bgmL[i] = lpL * env;
		bgmR[i] = lpR * env;
	}
}

// ============================================================================
// 2. Crisp Broadcast SFX synced to V6 storyboard (NEVER overlapping speech onset!)
// ============================================================================
function addChatTing(L, R, tSec, freq = 1318.5, amp = 0.14) {
	// Clean glassy messenger ting (E6 + B6 overtone)
	const s0 = Math.floor(tSec * SR);
	const len = Math.floor(0.26 * SR);
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		const env = Math.min(1, t / 0.003) * Math.exp(-t * 14.0);
		const v = (Math.sin(2 * Math.PI * freq * t) * 0.8 + Math.sin(2 * Math.PI * freq * 1.5 * t) * 0.28 * Math.exp(-t * 10)) * env * amp;
		addStereo(L, R, s0 + i, v * 0.96, v * 1.04);
	}
}

function addChatPop(L, R, tSec, baseFreq = 460, amp = 0.15) {
	// Short clean upward pitch-sweep bubble pop (~45ms)
	const s0 = Math.floor(tSec * SR);
	const len = Math.floor(0.055 * SR);
	let phase = 0;
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		const f = baseFreq + 520 * Math.pow(t / 0.055, 0.75);
		phase += (2 * Math.PI * f) / SR;
		const env = Math.min(1, t / 0.004) * Math.exp(-t * 68);
		const v = Math.sin(phase) * env * amp;
		addStereo(L, R, s0 + i, v, v);
	}
}

function addErrorBonk(L, R, tSec, amp = 0.16) {
	// Subtle macOS-like short two-tone soft error bonk (F4 -> C#4)
	const notes = [
		{ dt: 0, f: 349.23, d: 0.075 },
		{ dt: 0.065, f: 277.18, d: 0.13 },
	];
	for (const n of notes) {
		const s0 = Math.floor((tSec + n.dt) * SR);
		const len = Math.floor(n.d * SR);
		for (let i = 0; i < len; i++) {
			const t = i / SR;
			const env = Math.min(1, t / 0.004) * Math.exp(-t * 24);
			const v = (Math.sin(2 * Math.PI * n.f * t) * 0.78 + Math.sin(2 * Math.PI * n.f * 2 * t) * 0.22) * env * amp;
			addStereo(L, R, s0 + i, v, v);
		}
	}
}

function addWhoosh(L, R, tStart, durSec = 0.42, amp = 0.14) {
	const s0 = Math.floor(tStart * SR);
	const len = Math.floor(durSec * SR);
	let lp = 0,
		bp = 0;
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		const u = t / durSec;
		const env = Math.pow(Math.sin(Math.PI * u), 1.6);
		const n = rand();
		const alpha = 0.06 + 0.18 * Math.sin(Math.PI * u);
		lp += alpha * (n - lp);
		bp += 0.02 * (lp - bp);
		const air = (lp - bp) * env * amp;
		const panR = 0.3 + 0.7 * u;
		addStereo(L, R, s0 + i, air * (1.3 - panR), air * panR);
	}
}

function addSliderSlide(L, R, tStart, durSec = 0.48, amp = 0.065) {
	// Soft smooth tactile sliding whisper
	const s0 = Math.floor(tStart * SR);
	const len = Math.floor(durSec * SR);
	let lp = 0;
	let phase = 0;
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		const u = t / durSec;
		const env = Math.sin(Math.PI * u);
		const f = 920 - 380 * u; // pitch glides down gently as border gets thinner
		phase += (2 * Math.PI * f) / SR;
		lp = lp * 0.86 + rand() * 0.14;
		const v = (Math.sin(phase) * 0.45 + lp * 0.35) * env * amp;
		addStereo(L, R, s0 + i, v, v);
	}
}

function addSoftClick(L, R, tSec, freq = 1950, amp = 0.15) {
	const s0 = Math.floor(tSec * SR);
	const len = Math.floor(0.022 * SR);
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		const tone = Math.sin(2 * Math.PI * freq * t) * 0.65 + Math.sin(2 * Math.PI * freq * 1.8 * t) * 0.25;
		const tap = rand() * 0.3 * Math.exp(-t * 320);
		const v = (tone + tap) * Math.min(1, t / 0.001) * Math.exp(-t * 210) * amp;
		addStereo(L, R, s0 + i, v, v);
	}
}

function addCheckTick(L, R, tSec, amp = 0.14) {
	// Crisp rising 2-note confirmation tick (G5 -> C6)
	const notes = [
		{ dt: 0, f: 783.99, g: 0.75 },
		{ dt: 0.065, f: 1046.5, g: 1.0 },
	];
	for (const n of notes) {
		const s0 = Math.floor((tSec + n.dt) * SR);
		const len = Math.floor(0.22 * SR);
		for (let i = 0; i < len; i++) {
			const t = i / SR;
			const env = Math.min(1, t / 0.003) * Math.exp(-t * 16);
			const v = Math.sin(2 * Math.PI * n.f * t) * env * amp * n.g;
			addStereo(L, R, s0 + i, v, v);
		}
	}
}

function addMetallicClink(L, R, tSec, baseFreq = 2680, amp = 0.15) {
	const partials = [1.0, 1.54, 2.21, 3.09];
	const weights = [1.0, 0.56, 0.3, 0.14];
	const s0 = Math.floor(tSec * SR);
	const len = Math.floor(0.32 * SR);
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		let v = 0;
		for (let p = 0; p < partials.length; p++) {
			v += Math.sin(2 * Math.PI * baseFreq * partials[p] * t) * weights[p] * Math.exp(-t * (11 + p * 4.5));
		}
		v *= Math.min(1, t / 0.0012) * amp;
		addStereo(L, R, s0 + i, v * 0.94, v * 1.06);
	}
}

function addTickTock(L, R, tSec, amp = 0.11) {
	addSoftClick(L, R, tSec, 1480, amp);
	addSoftClick(L, R, tSec + 0.24, 1180, amp * 0.92);
}

function renderSfx(sfxL, sfxR) {
	// Scene 1: tiny ting right before "chị sửa nhẹ..." (0.90s -> place at 0.84s in silence!)
	addChatTing(sfxL, sfxR, 0.84, 1396.9, 0.13);

	// Scene 2: accelerating short pops tucked ~50ms BEFORE each customer line
	addChatPop(sfxL, sfxR, 2.68, 440, 0.14);
	addChatPop(sfxL, sfxR, 4.20, 490, 0.14);
	addChatPop(sfxL, sfxR, 5.52, 540, 0.15);
	addChatPop(sfxL, sfxR, 7.10, 580, 0.12);
	addChatPop(sfxL, sfxR, 7.56, 510, 0.14);

	// Scene 3: subtle error bonk when Mockup_FINAL_chot_that.png hits
	addErrorBonk(sfxL, sfxR, 10.84, 0.15);

	// Scene 4: light whoosh pulling desktop off + subtle drop pop
	addWhoosh(sfxL, sfxR, 12.02, 0.42, 0.15);
	addChatPop(sfxL, sfxR, 14.07, 520, 0.13);

	// Scene 5: light slider glide + green checkmark tick once border updated
	addSliderSlide(sfxL, sfxR, 17.34, 0.52, 0.07);
	addCheckTick(sfxL, sfxR, 18.08, 0.13);

	// Scene 6: two light metallic clinks locked to exact ring switch frames (f=611=20.37s & f=642=21.40s)
	addMetallicClink(sfxL, sfxR, 20.36, 2580, 0.14);
	addMetallicClink(sfxL, sfxR, 21.39, 3120, 0.14);

	// Scene 7: crisp transition pulse on creating B (23.48s) + light tap on Circle B (25.44s)
	addCheckTick(sfxL, sfxR, 23.48, 0.11);
	addSoftClick(sfxL, sfxR, 25.44, 1850, 0.12);

	// Scene 8: two light pops (A & B) + subtle tick-tock beat
	addChatPop(sfxL, sfxR, 28.17, 520, 0.12);
	addChatPop(sfxL, sfxR, 29.02, 600, 0.12);
	addTickTock(sfxL, sfxR, 29.56, 0.1);

	// Scene 9: crisp click on Sao chép -> Đã chép (30.48s) + warm ding on "Chị chọn mẫu A nhé 😍" (31.65s)
	addSoftClick(sfxL, sfxR, 30.48, 2150, 0.15);
	addChatTing(sfxL, sfxR, 31.65, 1568.0, 0.14);

	// Scene 10: pop on Heart switch (34.95s)
	addChatPop(sfxL, sfxR, 34.95, 580, 0.15);

	// Scene 11: subtle clean taps for the 3 exported PNGs (35.61, 36.12, 36.62)
	addSoftClick(sfxL, sfxR, 35.60, 1750, 0.08);
	addSoftClick(sfxL, sfxR, 36.12, 1950, 0.08);
	addSoftClick(sfxL, sfxR, 36.62, 2200, 0.09);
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

const bgmL = new Float32Array(TOTAL_SAMPLES);
const bgmR = new Float32Array(TOTAL_SAMPLES);
const sfxL = new Float32Array(TOTAL_SAMPLES);
const sfxR = new Float32Array(TOTAL_SAMPLES);

renderBgm(bgmL, bgmR);
renderSfx(sfxL, sfxR);

const voiceSpeechRms = computeSpeechRms(voiceSrc);
let bgmSq = 0;
let bgmActiveCount = 0;
for (let i = 0; i < TOTAL_SAMPLES; i++) {
	const m = 0.5 * (bgmL[i] + bgmR[i]);
	if (Math.abs(m) > 1e-4) {
		bgmSq += m * m;
		bgmActiveCount++;
	}
}
const rawBgmRms = Math.sqrt(bgmSq / Math.max(1, bgmActiveCount));
const targetDeltaDb = -18.5; // Voice always crystal clear above BGM!
const targetBgmRms = voiceSpeechRms * Math.pow(10, targetDeltaDb / 20);
const bgmGain = targetBgmRms / Math.max(1e-6, rawBgmRms);

const voiceGain = 0.9;
const scaledBgmGain = bgmGain * voiceGain;

const mixL = new Float32Array(TOTAL_SAMPLES);
const mixR = new Float32Array(TOTAL_SAMPLES);
const vOnlyL = new Float32Array(TOTAL_SAMPLES);
const vOnlyR = new Float32Array(TOTAL_SAMPLES);
const bedL = new Float32Array(TOTAL_SAMPLES);
const bedR = new Float32Array(TOTAL_SAMPLES);

for (let i = 0; i < TOTAL_SAMPLES; i++) {
	const v = voiceSrc[i] * voiceGain;
	vOnlyL[i] = v;
	vOnlyR[i] = v;
	const bL = bgmL[i] * scaledBgmGain;
	const bR = bgmR[i] * scaledBgmGain;
	bedL[i] = bL + sfxL[i];
	bedR[i] = bR + sfxR[i];
	mixL[i] = v + bedL[i];
	mixR[i] = v + bedR[i];
}

writeWavStereo(RAW_MIX, mixL, mixR);
writeWavStereo(VOICE_ONLY, vOnlyL, vOnlyR);
writeWavStereo(BGM_SFX_ONLY, bedL, bedR);

// Gentle true-peak safety limiter at -1.0 dBTP (preserves exact voice dynamics & timing!)
execFileSync(
	"ffmpeg",
	[
		"-y",
		"-v",
		"error",
		"-i",
		RAW_MIX,
		"-af",
		"alimiter=limit=0.89:attack=2:release=35:level=false",
		"-ar",
		String(SR),
		"-ac",
		"2",
		"-c:a",
		"pcm_s16le",
		FINAL_MIX,
	],
	{ stdio: "inherit" }
);

const voiceDb = 20 * Math.log10(voiceSpeechRms * voiceGain);
const bgmDb = 20 * Math.log10(rawBgmRms * scaledBgmGain);
console.log(`V6 Master audio ready -> ${FINAL_MIX}`);
console.log(`  Duration:        ${DURATION_SEC.toFixed(6)}s (${TOTAL_SAMPLES} samples @ ${SR} Hz stereo)`);
console.log(`  Voice RMS:       ${voiceDb.toFixed(2)} dBFS`);
console.log(`  Active BGM RMS:  ${bgmDb.toFixed(2)} dBFS (delta = ${(bgmDb - voiceDb).toFixed(2)} dB)`);
console.log(`  Voice-only stem: ${VOICE_ONLY}`);
