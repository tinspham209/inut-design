import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const outputDir = path.join(root, "public/assets/card-images");
const manifestPath = path.join(root, "data/card-image-variants.json");
const widths = [320, 640, 960];

async function walk(directory) {
	const entries = await readdir(directory, { withFileTypes: true });
	const files = await Promise.all(
		entries.map((entry) => {
			const resolved = path.join(directory, entry.name);
			return entry.isDirectory() ? walk(resolved) : [resolved];
		}),
	);
	return files.flat();
}

const servicesDir = path.join(root, "public/services");
const sourceFiles = (await walk(servicesDir)).filter((file) =>
	file.endsWith(path.join("thumbnail", path.basename(file))) && /\.(?:avif|webp|jpe?g|png)$/i.test(file),
);
const builderFiles = [
	path.join(root, "public/branding/builders/keychain-builder-card-thumbnail.avif"),
	path.join(root, "public/branding/builders/lighter-builder-card-thumbnail.avif"),
];

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });

const manifest = {};
for (const sourceFile of [...sourceFiles, ...builderFiles]) {
	const source = await readFile(sourceFile);
	const sourceHash = createHash("sha256").update(source).digest("hex").slice(0, 12);
	const publicPath = `/${path.relative(path.join(root, "public"), sourceFile).split(path.sep).join("/")}`;
	const baseName = path.basename(sourceFile, path.extname(sourceFile)).replace(/[^a-z0-9-]/gi, "-");
	for (const width of widths) {
		const image = sharp(source);
		const metadata = await image.metadata();
		const outputWidth = Math.min(width, metadata.width || width);
		const fileName = `${baseName}-${sourceHash}-${outputWidth}w.avif`;
		const outputFile = path.join(outputDir, fileName);
		await image
			.resize({ width: outputWidth, withoutEnlargement: true })
			.avif({ quality: 62, effort: 5 })
			.toFile(outputFile);
	}
	manifest[publicPath] = `${baseName}-${sourceHash}`;
}

await mkdir(path.dirname(manifestPath), { recursive: true });
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(
	`Generated ${Object.keys(manifest).length} responsive card definitions and ${
		(await readdir(outputDir)).length
	} AVIF variants.`,
);
