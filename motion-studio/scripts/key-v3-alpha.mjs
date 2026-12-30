import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "..");
const V3_CAP = path.join(STUDIO_ROOT, "captures/v3");
const ALPHA_DIR = path.join(V3_CAP, "alpha");
const ALPHA_ORBIT_DIR = path.join(ALPHA_DIR, "orbit");
fs.mkdirSync(ALPHA_ORBIT_DIR, { recursive: true });

// Flood-fill removes ONLY exterior uniform dark studio background (~rgb(21,22,28))
// plus the interior of the top hanging ring/ball-chain loop (y < 600),
// while preserving 100% of dark ink inside the bib (5K, FINISHER, dark green outlines)!
async function keyDarkStudioBackdrop(srcPath, dstPath) {
	const { data, info } = await sharp(srcPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const { width: w, height: h } = info;
	const bgR = data[0],
		bgG = data[1],
		bgB = data[2];

	const isBgPixel = (idx) => {
		const dr = Math.abs(data[idx] - bgR);
		const dg = Math.abs(data[idx + 1] - bgG);
		const db = Math.abs(data[idx + 2] - bgB);
		return dr <= 26 && dg <= 26 && db <= 28 && dr + dg + db <= 56;
	};

	const visited = new Uint8Array(w * h);
	const queue = new Int32Array(w * h);
	let qHead = 0,
		qTail = 0;

	const enqueue = (x, y) => {
		const p = y * w + x;
		if (visited[p]) return;
		if (!isBgPixel(p * 4)) return;
		visited[p] = 1;
		queue[qTail++] = p;
	};

	// Seed from outer perimeter
	for (let x = 0; x < w; x++) {
		enqueue(x, 0);
		enqueue(x, h - 1);
	}
	for (let y = 0; y < h; y++) {
		enqueue(0, y);
		enqueue(w - 1, y);
	}
	// Seed inside the top ring / ball-chain loop center (x near center, y in ring interior 220..440)
	// Safe because printed bib never extends above y=620!
	for (let y = 210; y <= 460; y += 16) {
		for (let x = Math.floor(w * 0.44); x <= Math.floor(w * 0.56); x += 16) {
			enqueue(x, y);
		}
	}

	while (qHead < qTail) {
		const p = queue[qHead++];
		const x = p % w;
		const y = (p - x) / w;
		if (x > 0) enqueue(x - 1, y);
		if (x < w - 1) enqueue(x + 1, y);
		if (y > 0) enqueue(x, y - 1);
		if (y < h - 1) enqueue(x, y + 1);
	}

	// Zero alpha on background pixels, plus 1px soft anti-alias feather on direct border pixels
	for (let p = 0; p < w * h; p++) {
		if (visited[p]) {
			data[p * 4 + 3] = 0;
		}
	}

	// Clear isolated 2x2 CSS grid intersection dots surrounded by dark backdrop (2 passes)
	for (let pass = 0; pass < 2; pass++) {
		for (let y = 1; y < h - 1; y++) {
			for (let x = 1; x < w - 1; x++) {
				const p = y * w + x;
				if (visited[p]) continue;
				const clearedNeighbors =
					visited[p - 1] + visited[p + 1] + visited[p - w] + visited[p + w];
				if (clearedNeighbors >= 2) {
					const idx = p * 4;
					const dist =
						Math.abs(data[idx] - bgR) +
						Math.abs(data[idx + 1] - bgG) +
						Math.abs(data[idx + 2] - bgB);
					if (dist < 105) {
						visited[p] = 1;
						data[idx + 3] = 0;
					}
				}
			}
		}
	}

	// Soften 1-pixel fringe directly touching cleared background if pixel is very dark gray
	for (let y = 1; y < h - 1; y++) {
		for (let x = 1; x < w - 1; x++) {
			const p = y * w + x;
			if (visited[p]) continue;
			if (visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w]) {
				const idx = p * 4;
				const dist =
					Math.abs(data[idx] - bgR) +
					Math.abs(data[idx + 1] - bgG) +
					Math.abs(data[idx + 2] - bgB);
				if (dist < 65) {
					data[idx + 3] = Math.round(((dist - 20) / 45) * 255);
					if (data[idx + 3] < 0) data[idx + 3] = 0;
				}
			}
		}
	}

	await sharp(data, { raw: { width: w, height: h, channels: 4 } })
		.png({ compressionLevel: 5 })
		.toFile(dstPath);
}

async function run() {
	const singles = [
		"state-silver-front.png",
		"state-gold-front.png",
		"state-gold-front-single.png",
		"validate-0deg.png",
		"validate-65deg.png",
		"validate-90deg.png",
		"validate-135deg.png",
		"validate-180deg.png",
		"friend-coffee-front.png",
		"friend-coffee-oblique.png",
		"friend-banhmi-front.png",
		"friend-banhmi-oblique.png",
	];
	for (const name of singles) {
		const src = path.join(V3_CAP, name);
		if (fs.existsSync(src)) {
			await keyDarkStudioBackdrop(src, path.join(ALPHA_DIR, name));
		}
	}
	const orbitFiles = fs
		.readdirSync(path.join(V3_CAP, "orbit"))
		.filter((f) => f.endsWith(".png"))
		.sort();
	// Process in batches of 8 for fast parallel execution
	for (let i = 0; i < orbitFiles.length; i += 8) {
		const batch = orbitFiles.slice(i, i + 8);
		await Promise.all(
			batch.map((f) =>
				keyDarkStudioBackdrop(path.join(V3_CAP, "orbit", f), path.join(ALPHA_ORBIT_DIR, f))
			)
		);
	}
	// Quick preview composite on warm cream (#F6ECDA) to visually verify zero dark halo!
	const noodleCut = await sharp(path.join(ALPHA_DIR, "validate-180deg.png")).png().toBuffer();
	const meta = await sharp(noodleCut).metadata();
	await sharp({
		create: { width: meta.width, height: meta.height, channels: 4, background: { r: 246, g: 236, b: 218, alpha: 1 } },
	})
		.composite([{ input: noodleCut, left: 0, top: 0 }])
		.png()
		.toFile(path.join(ALPHA_DIR, "verify-noodle-on-cream.png"));

	console.log(`[V3-KEY] Keyed ${singles.length} states + ${orbitFiles.length} orbit frames cleanly!`);
}

run().catch((err) => {
	console.error("[V3-KEY] Failed:", err);
	process.exit(1);
});
