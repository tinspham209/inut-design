import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "..");
const V2_DIR = path.join(STUDIO_ROOT, "captures/v2");
const ARTWORK_A = path.join(STUDIO_ROOT, "assets/designs/anngonnguky1.png");
const STATE_B = path.join(V2_DIR, "state-B-silver.png");
const STATE_C = path.join(V2_DIR, "state-C-gold.png");

/**
 * Detects the exact bounding box & centroid of the printed noodle-bowl artwork
 * using its distinctive orange/green chroma signature (excludes dark stage,
 * clear acrylic edge, silver ball-chain, and gold split ring).
 */
async function measureArtworkChromaBox(imgPath, minYFraction = 0) {
	const { data, info } = await sharp(imgPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const { width: w, height: h } = info;
	const startY = Math.floor(h * minYFraction);
	let minX = w,
		maxX = -1,
		minY = h,
		maxY = -1;
	let sumX = 0,
		sumY = 0,
		count = 0;

	for (let y = startY; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const i = (y * w + x) * 4;
			const r = data[i];
			const g = data[i + 1];
			const b = data[i + 2];
			const a = data[i + 3];
			if (a < 128) continue;

			// Strict orange hand-drawn outer contour & text accents (zero overlap with gold/silver metal!)
			const isOrange = r > 185 && r - g > 65 && r - b > 120;

			if (isOrange) {
				if (x < minX) minX = x;
				if (x > maxX) maxX = x;
				if (y < minY) minY = y;
				if (y > maxY) maxY = y;
				sumX += x;
				sumY += y;
				count++;
			}
		}
	}

	if (count < 500) {
		throw new Error(`Too few artwork chroma pixels (${count}) detected in ${imgPath}`);
	}

	const bw = maxX - minX + 1;
	const bh = maxY - minY + 1;
	return {
		imageSize: { width: w, height: h },
		bbox: { minX, minY, maxX, maxY, width: bw, height: bh },
		boxCenter: { x: +(minX + bw / 2).toFixed(2), y: +(minY + bh / 2).toFixed(2) },
		massCenter: { x: +(sumX / count).toFixed(2), y: +(sumY / count).toFixed(2) },
		pixelCount: count,
	};
}

/**
 * Measures the full non-background silhouette (including top hanging ring/chain)
 * to verify top clearance >= 8% for both silver ball-chain and gold split ring.
 */
async function measureFullObjectTopY(imgPath) {
	const { data, info } = await sharp(imgPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const { width: w, height: h } = info;
	// Sample background color from corner
	const bgR = data[0],
		bgG = data[1],
		bgB = data[2];
	let minY = h,
		maxY = -1;
	for (let y = 20; y < h - 20; y++) {
		for (let x = 20; x < w - 20; x++) {
			const i = (y * w + x) * 4;
			const dr = Math.abs(data[i] - bgR);
			const dg = Math.abs(data[i + 1] - bgG);
			const db = Math.abs(data[i + 2] - bgB);
			if (dr + dg + db > 38) {
				if (y < minY) minY = y;
				if (y > maxY) maxY = y;
			}
		}
	}
	return { topY: minY, bottomY: maxY, height: maxY - minY + 1 };
}

async function run() {
	const [mA, mB, mC, objB, objC] = await Promise.all([
		measureArtworkChromaBox(ARTWORK_A, 0),
		measureArtworkChromaBox(STATE_B, 0.36),
		measureArtworkChromaBox(STATE_C, 0.36),
		measureFullObjectTopY(STATE_B),
		measureFullObjectTopY(STATE_C),
	]);

	// Master reference is B. Compute exact uniform scale factors for A and C to match B's printed artwork width/height.
	const scaleAtoB = +(((mB.bbox.width / mA.bbox.width) + (mB.bbox.height / mA.bbox.height)) / 2).toFixed(6);
	const scaleCtoB = +(((mB.bbox.width / mC.bbox.width) + (mB.bbox.height / mC.bbox.height)) / 2).toFixed(6);

	// Distance from printed artwork center to top of hanging hardware (in B's coordinate units!)
	const silverTopAboveCenterPx = +(mB.boxCenter.y - objB.topY).toFixed(2);
	const goldTopAboveCenterPx = +((mC.boxCenter.y - objC.topY) * scaleCtoB).toFixed(2);

	const alignment = {
		computedAt: new Date().toISOString(),
		master: "B",
		A: { ...mA, scaleToB: scaleAtoB },
		B: { ...mB, fullObject: objB, topAboveCenterPx: silverTopAboveCenterPx },
		C: { ...mC, fullObject: objC, scaleToB: scaleCtoB, topAboveCenterPxScaled: goldTopAboveCenterPx },
		maxHardwareAboveCenterPx: Math.max(silverTopAboveCenterPx, goldTopAboveCenterPx),
	};

	fs.writeFileSync(path.join(V2_DIR, "alignment.json"), JSON.stringify(alignment, null, 2));
	console.log(JSON.stringify(alignment, null, 2));
}

run().catch((err) => {
	console.error("[ALIGN] Failed:", err);
	process.exit(1);
});
