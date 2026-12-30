import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(STUDIO_ROOT, "..");
const SAMPLES_DIR = path.join(REPO_ROOT, "public/keychain/samples");
const OUT_DIR = path.join(STUDIO_ROOT, "assets");

fs.mkdirSync(OUT_DIR, { recursive: true });

const CANVAS_W = 1200;
const CANVAS_H = 1440;
const TARGET_H = 1280;
const TOP_MARGIN = 84;

async function trimAndAlign(srcPath, dstPath) {
	const trimmed = sharp(srcPath).ensureAlpha().trim({ threshold: 10 });
	const trimmedBuf = await trimmed.png().toBuffer();
	const meta = await sharp(trimmedBuf).metadata();

	const scale = Math.min((CANVAS_W - 120) / meta.width, TARGET_H / meta.height);
	const newW = Math.round(meta.width * scale);
	const newH = Math.round(meta.height * scale);

	const resizedBuf = await sharp(trimmedBuf)
		.resize(newW, newH, { fit: "inside", kernel: sharp.kernel.lanczos3 })
		.png()
		.toBuffer();

	const left = Math.round((CANVAS_W - newW) / 2);
	const top = TOP_MARGIN + Math.round((TARGET_H - newH) / 2);

	await sharp({
		create: {
			width: CANVAS_W,
			height: CANVAS_H,
			channels: 4,
			background: { r: 0, g: 0, b: 0, alpha: 0 },
		},
	})
		.composite([{ input: resizedBuf, left, top }])
		.png({ compressionLevel: 6 })
		.toFile(dstPath);

	return { src: path.basename(srcPath), dst: dstPath, orig: [meta.width, meta.height], placed: [newW, newH, left, top] };
}

async function computeOverlapReport(frontPath, backPath, overlapOutPath) {
	const [f, b] = await Promise.all([
		sharp(frontPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
		sharp(backPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
	]);
	const w = f.info.width;
	const h = f.info.height;
	const out = Buffer.alloc(w * h * 4);
	let frontOnly = 0;
	let backOnly = 0;
	let both = 0;

	for (let i = 0; i < w * h; i++) {
		const fa = f.data[i * 4 + 3] > 20;
		const ba = b.data[i * 4 + 3] > 20;
		const idx = i * 4;
		if (fa && ba) {
			both++;
			out[idx] = 88;
			out[idx + 1] = 214;
			out[idx + 2] = 141;
			out[idx + 3] = 220;
		} else if (fa) {
			frontOnly++;
			out[idx] = 244;
			out[idx + 1] = 122;
			out[idx + 2] = 40;
			out[idx + 3] = 200;
		} else if (ba) {
			backOnly++;
			out[idx] = 84;
			out[idx + 1] = 160;
			out[idx + 2] = 255;
			out[idx + 3] = 200;
		}
	}

	await sharp(out, { raw: { width: w, height: h, channels: 4 } })
		.png()
		.toFile(overlapOutPath);

	const union = both + frontOnly + backOnly;
	const backInsideFront = both / Math.max(1, both + backOnly);
	const iou = both / Math.max(1, union);
	return {
		canvas: [w, h],
		iou: +iou.toFixed(3),
		backInsideFrontRatio: +backInsideFront.toFixed(3),
		bothPixels: both,
		frontOnlyPixels: frontOnly,
		backOnlyPixels: backOnly,
		overlapPreview: overlapOutPath,
	};
}

const frontSrc = path.join(SAMPLES_DIR, "INUT-RGB.png");
const backSrc = path.join(SAMPLES_DIR, "INUT-CMYK.png");
const frontDst = path.join(OUT_DIR, "front-inut-rgb.png");
const backDst = path.join(OUT_DIR, "back-inut-cmyk.png");
const overlapDst = path.join(OUT_DIR, "silhouette-overlap.png");

const r1 = await trimAndAlign(frontSrc, frontDst);
const r2 = await trimAndAlign(backSrc, backDst);
const overlap = await computeOverlapReport(frontDst, backDst, overlapDst);

const report = { front: r1, back: r2, overlap };
fs.writeFileSync(path.join(OUT_DIR, "artwork-report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
