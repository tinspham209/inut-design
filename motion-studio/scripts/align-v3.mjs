import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "..");
const V3_CAP = path.join(STUDIO_ROOT, "captures/v3");
const ART_5K = path.join(STUDIO_ROOT, "assets/v3/bib-5k-front.png");

/**
 * Measures the exact printed cream bib rectangle (excluding hardware ring/chain above)
 * using the INUT orange racing border (#F47A28) signature.
 */
async function measureBibBox(imgPath, minYFrac = 0) {
	const { data, info } = await sharp(imgPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const { width: w, height: h } = info;
	const y0 = Math.floor(h * minYFrac);
	let minX = w,
		maxX = -1,
		minY = h,
		maxY = -1;
	let count = 0;

	for (let y = y0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const i = (y * w + x) * 4;
			const r = data[i],
				g = data[i + 1],
				b = data[i + 2],
				a = data[i + 3];
			if (a < 180) continue;
			// Strict INUT orange border (#F47A28)
			if (r > 200 && r - g > 70 && r - b > 140) {
				if (x < minX) minX = x;
				if (x > maxX) maxX = x;
				if (y < minY) minY = y;
				if (y > maxY) maxY = y;
				count++;
			}
		}
	}
	const bw = maxX - minX + 1;
	const bh = maxY - minY + 1;
	return {
		imageSize: { width: w, height: h },
		bbox: { minX, minY, maxX, maxY, width: bw, height: bh },
		center: { x: +(minX + bw / 2).toFixed(2), y: +(minY + bh / 2).toFixed(2) },
		pixelCount: count,
	};
}

async function measureAlphaBounds(imgPath) {
	const { data, info } = await sharp(imgPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const { width: w, height: h } = info;
	let minX = w,
		maxX = -1,
		minY = h,
		maxY = -1;
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			if (data[(y * w + x) * 4 + 3] > 20) {
				if (x < minX) minX = x;
				if (x > maxX) maxX = x;
				if (y < minY) minY = y;
				if (y > maxY) maxY = y;
			}
		}
	}
	return { minX, minY, maxX, maxY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

const [flat5k, silver, gold, back180, alphaSilver, alphaGold] = await Promise.all([
	measureBibBox(ART_5K, 0),
	measureBibBox(path.join(V3_CAP, "state-silver-front.png"), 0.34),
	measureBibBox(path.join(V3_CAP, "state-gold-front.png"), 0.34),
	measureBibBox(path.join(V3_CAP, "validate-180deg.png"), 0.34),
	measureAlphaBounds(path.join(V3_CAP, "state-silver-front.png")),
	measureAlphaBounds(path.join(V3_CAP, "state-gold-front.png")),
]);

// Copy flat 5K into captures/v3 so staticFile serves it cleanly
fs.copyFileSync(ART_5K, path.join(V3_CAP, "flat-5k-front.png"));

const alignment = {
	computedAt: new Date().toISOString(),
	flat5k,
	silver: { ...silver, alphaBounds: alphaSilver, topAboveCenterPx: +(silver.center.y - alphaSilver.minY).toFixed(2) },
	gold: { ...gold, alphaBounds: alphaGold, topAboveCenterPx: +(gold.center.y - alphaGold.minY).toFixed(2) },
	back180,
};
fs.writeFileSync(path.join(V3_CAP, "alignment.json"), JSON.stringify(alignment, null, 2));
console.log(JSON.stringify(alignment, null, 2));
