#!/usr/bin/env node
/**
 * Repeatable synthetic 5-case INUT workshop test-pack generator.
 * Writes STRICTLY under gitignored `test-results/keychain-workshop-test-pack/`
 * (refuses any output path outside `test-results/` or inside `public/`).
 *
 * Usage:
 *   node scripts/generate-keychain-workshop-test-pack.mjs
 *   node scripts/generate-keychain-workshop-test-pack.mjs --out test-results/custom-pack
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

register(pathToFileURL(path.resolve("scripts/typescript-loader.mjs")).href);

const { DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT } = await import(
	"../data/keychain/workshopProfiles.ts"
);
const { DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT, evaluateProductionRolloutGate } = await import(
	"../data/keychain/workshopRollout.ts"
);
const { buildCutlineSvg } = await import("../components/keychain-builder/pilot/cutlineSvg.ts");
const { getPlannedPilotFiles } = await import("../components/keychain-builder/pilot/eligibility.ts");
const { buildPilotManifestV1, buildPilotReadmeVi, buildPilotZipFilename } = await import(
	"../components/keychain-builder/pilot/manifest.ts"
);
const {
	dpiToPixelsPerMeter,
	injectPngPhysChunk,
} = await import("../components/keychain-builder/pilot/printLayers.ts");
const { computeSha256Hex } = await import("../components/keychain-builder/pilot/sha256.ts");
const { createStoreZip } = await import("../components/keychain-builder/pilot/zipCodec.ts");
const { verifyPilotZipArchive } = await import(
	"../components/keychain-builder/pilot/buildPilotPackage.ts"
);

const ROOT = process.cwd();
const TEST_RESULTS_ROOT = path.resolve(ROOT, "test-results");
const PUBLIC_ROOT = path.resolve(ROOT, "public");

function resolveRealPathForCandidate(targetPath) {
	const unresolvedParts = [];
	let current = targetPath;
	while (!fs.existsSync(current)) {
		const parent = path.dirname(current);
		if (parent === current) break;
		unresolvedParts.unshift(path.basename(current));
		current = parent;
	}
	const baseReal = fs.existsSync(current) ? fs.realpathSync(current) : current;
	return unresolvedParts.length > 0 ? path.join(baseReal, ...unresolvedParts) : baseReal;
}

function parseOutDir() {
	const idx = process.argv.indexOf("--out");
	let raw = "test-results/keychain-workshop-test-pack";
	if (idx >= 0) {
		const next = process.argv[idx + 1];
		if (!next || next.trim() === "" || next.startsWith("--")) {
			throw new Error("Flag --out requires a non-empty directory path inside test-results/.");
		}
		raw = next;
	}
	const resolved = path.resolve(ROOT, raw);
	const realTarget = resolveRealPathForCandidate(resolved);
	const realPublic = resolveRealPathForCandidate(PUBLIC_ROOT);
	const realTestResults = resolveRealPathForCandidate(TEST_RESULTS_ROOT);
	if (
		resolved === PUBLIC_ROOT ||
		resolved.startsWith(`${PUBLIC_ROOT}${path.sep}`) ||
		realTarget === realPublic ||
		realTarget.startsWith(`${realPublic}${path.sep}`)
	) {
		throw new Error(`Refusing to write workshop test-pack inside public/: ${resolved}`);
	}
	if (
		(resolved !== TEST_RESULTS_ROOT && !resolved.startsWith(`${TEST_RESULTS_ROOT}${path.sep}`)) ||
		(realTarget !== realTestResults && !realTarget.startsWith(`${realTestResults}${path.sep}`))
	) {
		throw new Error(
			`Refusing to write workshop test-pack outside gitignored test-results/: ${resolved} (resolved: ${realTarget})`,
		);
	}
	return realTarget;
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
	let c = n;
	for (let k = 0; k < 8; k += 1) {
		c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	}
	CRC_TABLE[n] = c >>> 0;
}

function crc32Buf(buf) {
	let c = 0xffffffff;
	for (let i = 0; i < buf.length; i += 1) {
		c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
	}
	return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
	const len = Buffer.alloc(4);
	len.writeUInt32BE(data.length, 0);
	const t = Buffer.from(type, "ascii");
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32Buf(Buffer.concat([t, data])), 0);
	return Buffer.concat([len, t, data, crc]);
}

function makeSyntheticPng(width, height, fillRgba, dpi = 300) {
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr[8] = 8; // bit depth
	ihdr[9] = 6; // RGBA
	const rowLen = 1 + width * 4;
	const raw = Buffer.alloc(height * rowLen);
	for (let y = 0; y < height; y += 1) {
		const rowOffset = y * rowLen;
		raw[rowOffset] = 0; // filter none
		for (let x = 0; x < width; x += 1) {
			const px = rowOffset + 1 + x * 4;
			const [r, g, b, a] = fillRgba(x, y, width, height);
			raw[px] = r;
			raw[px + 1] = g;
			raw[px + 2] = b;
			raw[px + 3] = a;
		}
	}
	const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	const base = new Uint8Array(
		Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", deflateSync(raw)), pngChunk("IEND", Buffer.alloc(0))]),
	);
	return dpi > 0 ? injectPngPhysChunk(base, dpi) : base;
}

const CASES = [
	{
		id: "case-01-diecut-alpha-white-semi",
		titleVi: "Die-cut alpha + vùng trắng đục + bán trong suốt",
		designRevision: 1,
		variantId: "A",
		config: {
			version: 1,
			acrylicId: "clear",
			material: { thicknessMm: 3 },
			shape: { type: "die-cut", paddingMm: 2, smoothness: 1 },
			sizeCm: 5,
			cutBorderPx: 20,
			ringId: "ring-01",
			backMode: "mirror-front",
			front: { url: "blob:local/case01-front", naturalWidth: 1000, naturalHeight: 1000, transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
		},
		frame: {
			viewBox: [0, 0, 50, 50],
			cutPath: "M 20 0 H 30 V 10 H 46 V 46 H 4 V 10 H 20 Z",
			printPath: "M 20 0 H 30 V 10 H 46 V 46 H 4 V 10 H 20 Z",
			hole: { cx: 25, cy: 5, radiusMm: 2 },
		},
		accent: [244, 122, 40],
	},
	{
		id: "case-02-frame-heart-custom-back",
		titleVi: "Khung heart (viewBox gốc khác 0,0) + mặt sau custom bất đối xứng",
		designRevision: 2,
		variantId: "A",
		config: {
			version: 1,
			acrylicId: "clear",
			material: { thicknessMm: 4 },
			shape: { type: "frame", frameId: "heart" },
			sizeCm: 6,
			cutBorderPx: 20,
			ringId: "ring-02",
			backMode: "custom",
			front: { url: "blob:local/case02-front", naturalWidth: 1200, naturalHeight: 1200, transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
			backCustom: { url: "blob:local/case02-back", naturalWidth: 1200, naturalHeight: 1200, transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
		},
		frame: {
			viewBox: [-10, -5, 60, 55],
			cutPath: "M -10 -5 H 50 V 50 H -10 Z",
			printPath: "M -8 -3 H 48 V 48 H -8 Z",
			hole: { cx: 20, cy: 2, radiusMm: 2 },
		},
		accent: [56, 189, 248],
	},
	{
		id: "case-03-frame-white-backing",
		titleVi: "Khung chuẩn mặt sau phủ trắng (solid-fill-backing-draft)",
		designRevision: 3,
		variantId: "A",
		config: {
			version: 1,
			acrylicId: "clear",
			material: { thicknessMm: 3 },
			shape: { type: "frame", frameId: "circle" },
			sizeCm: 5,
			cutBorderPx: 20,
			ringId: "ring-01",
			backMode: "white",
			front: { url: "blob:local/case03-front", naturalWidth: 1000, naturalHeight: 1000, transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
		},
		frame: {
			viewBox: [0, 0, 50, 50],
			cutPath: "M 0 0 H 50 V 50 H 0 Z",
			printPath: "M 2 2 H 48 V 48 H 2 Z",
			hole: { cx: 25, cy: 6, radiusMm: 2 },
		},
		accent: [52, 211, 153],
	},
	{
		id: "case-04-diecut-mirror-front",
		titleVi: "Die-cut in 2 mặt mirror-front",
		designRevision: 4,
		variantId: "A",
		config: {
			version: 1,
			acrylicId: "clear",
			material: { thicknessMm: 5 },
			shape: { type: "die-cut", paddingMm: 2, smoothness: 1 },
			sizeCm: 4,
			cutBorderPx: 20,
			ringId: "ring-03",
			backMode: "mirror-front",
			front: { url: "blob:local/case04-front", naturalWidth: 900, naturalHeight: 900, transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
		},
		frame: {
			viewBox: [0, 0, 40, 40],
			cutPath: "M 15 0 H 25 V 8 H 38 V 38 H 2 V 8 H 15 Z",
			printPath: "M 15 0 H 25 V 8 H 38 V 38 H 2 V 8 H 15 Z",
			hole: { cx: 20, cy: 4, radiusMm: 2 },
		},
		accent: [167, 139, 250],
	},
	{
		id: "case-05-variant-b-comparison",
		titleVi: "Biến thể B đối chiếu A/B",
		designRevision: 5,
		variantId: "B",
		variantLabel: "Phương án B",
		config: {
			version: 1,
			acrylicId: "clear",
			material: { thicknessMm: 3 },
			shape: { type: "frame", frameId: "square" },
			sizeCm: 5,
			cutBorderPx: 20,
			ringId: "ring-06",
			backMode: "custom",
			front: { url: "blob:local/case05-front", naturalWidth: 1000, naturalHeight: 1000, transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
			backCustom: { url: "blob:local/case05-back", naturalWidth: 1000, naturalHeight: 1000, transform: { xMm: 0, yMm: 0, scale: 1, rotation: 0, flipX: false } },
		},
		frame: {
			viewBox: [0, 0, 50, 50],
			cutPath: "M 0 0 H 50 V 50 H 0 Z",
			printPath: "M 2 2 H 48 V 48 H 2 Z",
			hole: { cx: 25, cy: 6, radiusMm: 2 },
		},
		accent: [251, 191, 36],
	},
];

const ROLE_MAP = {
	"cut/cutline.svg": { role: "cut-vector", mimeType: "image/svg+xml" },
	"print/front.png": { role: "print-front", mimeType: "image/png" },
	"print/back.png": { role: "print-back", mimeType: "image/png" },
	"print/white-mask.png": { role: "white-mask-front", mimeType: "image/png" },
	"print/white-mask-back.png": { role: "white-mask-back", mimeType: "image/png" },
	"preview/proof.png": { role: "reference-proof", mimeType: "image/png" },
	"readme.txt": { role: "readme", mimeType: "text/plain; charset=utf-8" },
};

const outDir = parseOutDir();
fs.mkdirSync(outDir, { recursive: true });

const rolloutGate = evaluateProductionRolloutGate({
	profile: DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT,
	env: {},
});
const utf8 = new TextEncoder();
const generatedAtIso = "2026-12-24T00:00:00.000Z";
const summaryItems = [];

function parseCutPolygonMm(cutPath, viewBox, widthMm, heightMm) {
	const [vbX, vbY, vbW, vbH] = viewBox;
	const scaleX = vbW > 0 ? widthMm / vbW : 1;
	const scaleY = vbH > 0 ? heightMm / vbH : 1;
	const tokens = cutPath.match(/[MLHVZmlhvz]|-?\d*\.?\d+/g) ?? [];
	const pts = [];
	let i = 0;
	let cmd = "";
	let cx = 0;
	let cy = 0;
	const pushPoint = (x, y) => {
		pts.push([(x - vbX) * scaleX, (y - vbY) * scaleY]);
	};
	while (i < tokens.length) {
		const t = tokens[i];
		if (/^[MLHVZmlhvz]$/.test(t)) {
			cmd = t;
			i += 1;
			if (cmd === "Z" || cmd === "z") continue;
		}
		if (cmd === "M" || cmd === "L") {
			cx = Number(tokens[i]);
			cy = Number(tokens[i + 1]);
			i += 2;
			pushPoint(cx, cy);
		} else if (cmd === "H") {
			cx = Number(tokens[i]);
			i += 1;
			pushPoint(cx, cy);
		} else if (cmd === "V") {
			cy = Number(tokens[i]);
			i += 1;
			pushPoint(cx, cy);
		} else {
			break;
		}
	}
	return pts;
}

function isPointInPolygon(px, py, polygon) {
	if (polygon.length < 3) return true;
	let inside = false;
	for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
		const [xi, yi] = polygon[i];
		const [xj, yj] = polygon[j];
		const intersect =
			yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
		if (intersect) inside = !inside;
	}
	return inside;
}

for (const tc of CASES) {
	const cutline = buildCutlineSvg(tc.frame, tc.config.sizeCm);
	const outputDpi = DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT.printTargetDpi;
	const pxW = Math.round((cutline.widthMm * outputDpi) / 25.4);
	const pxH = Math.round((cutline.heightMm * outputDpi) / 25.4);
	const [ar, ag, ab] = tc.accent;
	const cutPolygonMm = parseCutPolygonMm(
		tc.frame.cutPath,
		tc.frame.viewBox,
		cutline.widthMm,
		cutline.heightMm,
	);

	const frontPng = makeSyntheticPng(pxW, pxH, (x, y, w, h) => {
		const inside = x > w * 0.2 && x < w * 0.8 && y > h * 0.25 && y < h * 0.8;
		if (!inside) return [0, 0, 0, 0];
		if (x > w * 0.35 && x < w * 0.5 && y > h * 0.4 && y < h * 0.55) return [255, 255, 255, 255];
		if (x > w * 0.55 && x < w * 0.7 && y > h * 0.4 && y < h * 0.55) return [ar, ag, ab, 140];
		return [ar, ag, ab, 255];
	}, outputDpi);

	const whiteMaskMode = tc.config.backMode === "white" ? "solid-fill-backing-draft" : "artwork-alpha";
	const holeCxPx = (cutline.holeCxMm / cutline.widthMm) * pxW;
	const holeCyPx = (cutline.holeCyMm / cutline.heightMm) * pxH;
	const holeRadiusPx = (cutline.holeRadiusMm / cutline.widthMm) * pxW;
	const holeRadiusSq = holeRadiusPx * holeRadiusPx;
	let coveredPixelCount = 0;
	let eligiblePixelCount = 0;
	let opaqueWhitePixelCount = 0;
	let semiTransparentPixelCount = 0;
	const whiteMaskFrontPng = makeSyntheticPng(pxW, pxH, (x, y, w, h) => {
		const xMm = ((x + 0.5) / w) * cutline.widthMm;
		const yMm = ((y + 0.5) / h) * cutline.heightMm;
		if (!isPointInPolygon(xMm, yMm, cutPolygonMm)) return [0, 0, 0, 0];
		const dx = x + 0.5 - holeCxPx;
		const dy = y + 0.5 - holeCyPx;
		const inHole = dx * dx + dy * dy <= holeRadiusSq;
		if (inHole) return [0, 0, 0, 0];
		eligiblePixelCount += 1;
		if (whiteMaskMode === "solid-fill-backing-draft") {
			coveredPixelCount += 1;
			return [255, 255, 255, 255];
		}
		const inside = x > w * 0.2 && x < w * 0.8 && y > h * 0.25 && y < h * 0.8;
		if (!inside) return [0, 0, 0, 0];
		coveredPixelCount += 1;
		if (x > w * 0.35 && x < w * 0.5 && y > h * 0.4 && y < h * 0.55) {
			opaqueWhitePixelCount += 1;
		} else if (x > w * 0.55 && x < w * 0.7 && y > h * 0.4 && y < h * 0.55) {
			semiTransparentPixelCount += 1;
		}
		return [255, 255, 255, 255];
	}, outputDpi);
	const computedCoveragePercent =
		eligiblePixelCount > 0
			? Math.round((coveredPixelCount / eligiblePixelCount) * 1000) / 10
			: 0;

	const proofPng = makeSyntheticPng(1600, 1080, (x, y) => {
		if (y % 200 < 2 || x % 200 < 2) return [225, 228, 235, 255];
		return [244, 245, 248, 255];
	}, 0);

	const plannedFiles = getPlannedPilotFiles(tc.config.acrylicId, tc.config.backMode);
	const revisions = {
		designRevision: tc.designRevision,
		geometryRevision: tc.designRevision,
		activeVariantId: tc.variantId,
		...(tc.variantLabel ? { activeVariantLabel: tc.variantLabel } : {}),
		geometryAlgorithmRevision:
			tc.config.shape.type === "die-cut"
				? "synthetic-hand-authored-test-pack-v1"
				: "frame-svg-normalized-v1",
	};

	const readmeText = buildPilotReadmeVi({
		designRef: `SYNTH-${tc.id.toUpperCase()}`,
		revisions,
		widthMm: cutline.widthMm,
		heightMm: cutline.heightMm,
		holeDiameterMm: cutline.holeRadiusMm * 2,
		pixelWidth: pxW,
		pixelHeight: pxH,
		outputDpi,
		effectiveBackMode: tc.config.backMode,
		whiteMaskFrontMode: whiteMaskMode,
		frontDpiLabel: `${outputDpi} DPI (synthetic test-pack)`,
		warnings: [],
		filePaths: plannedFiles,
		blockers: DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT.unresolvedBlockers,
	});

	const payload = [
		{ path: "cut/cutline.svg", bytes: utf8.encode(cutline.svg) },
		{ path: "preview/proof.png", bytes: proofPng },
		{ path: "print/front.png", bytes: frontPng },
		{ path: "print/white-mask.png", bytes: whiteMaskFrontPng },
		{ path: "readme.txt", bytes: utf8.encode(readmeText) },
	];
	if (plannedFiles.includes("print/back.png")) {
		payload.push({ path: "print/back.png", bytes: frontPng });
	}
	if (plannedFiles.includes("print/white-mask-back.png")) {
		payload.push({ path: "print/white-mask-back.png", bytes: whiteMaskFrontPng });
	}

	const manifestFiles = [];
	for (const entry of payload) {
		const meta = ROLE_MAP[entry.path];
		manifestFiles.push({
			role: meta.role,
			path: entry.path,
			mimeType: meta.mimeType,
			bytes: entry.bytes.length,
			sha256: await computeSha256Hex(entry.bytes),
		});
	}

	const baseMaskStats = {
		mode: whiteMaskMode,
		alphaThreshold: 16,
		holeExcluded: true,
		colorSpace: "rgba-white-on-transparent",
		coveredPixelCount,
		opaqueWhitePixelCount,
		semiTransparentPixelCount,
		coveragePercent: computedCoveragePercent,
		holeArtCollision: false,
		holeCollisionPixelCount: 0,
		noteVi: "Thống kê tính trực tiếp từ buffer raster synthetic đã đục lỗ Ø4 mm (nháp, chờ B06).",
	};

	const manifest = buildPilotManifestV1({
		snapshot: {
			guard: {
				requestId: tc.designRevision,
				designRevision: tc.designRevision,
				geometryRevision: tc.designRevision,
				activeVariantId: tc.variantId,
			},
			config: tc.config,
			frame: tc.frame,
			activeVariantLabel: tc.variantLabel,
			activeView: "front",
			isDemoSample: false,
			dimensions: null,
			frontDpi: null,
			backDpi: null,
			whiteMask: null,
			preflight: null,
			profile: DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
			rolloutGate,
			createdAt: new Date(generatedAtIso),
		},
		eligibility: {
			eligible: true,
			hardBlocks: [],
			warnings: [],
			infos: [],
			allIssues: [],
			plannedFiles,
			summaryVi: "Synthetic test-pack",
		},
		cutline,
		raster: {
			outputDpi,
			pixelWidth: pxW,
			pixelHeight: pxH,
			pixelsPerMeter: dpiToPixelsPerMeter(outputDpi),
		},
		whiteMaskFrontStats: baseMaskStats,
		whiteMaskBackStats: plannedFiles.includes("print/white-mask-back.png") ? baseMaskStats : null,
		files: manifestFiles,
		generatedAtIso,
	});

	const zipBytes = createStoreZip([
		...payload,
		{ path: "manifest.json", bytes: utf8.encode(`${JSON.stringify(manifest, null, 2)}\n`) },
	]);
	const verify = await verifyPilotZipArchive(zipBytes, {
		expectedEntryPaths: plannedFiles,
		expectedOutputDpi: outputDpi,
	});
	if (!verify.ok) {
		throw new Error(`Test-pack verification failed for ${tc.id}: ${verify.errors.join("; ")}`);
	}

	const filename = `${tc.id}--${buildPilotZipFilename(manifest.designRef, tc.designRevision)}`;
	const zipPath = path.join(outDir, filename);
	fs.writeFileSync(zipPath, zipBytes);

	// Double-check archive integrity with system `unzip -t` when available
	let unzipOk = true;
	try {
		execFileSync("unzip", ["-t", zipPath], { stdio: "pipe" });
	} catch {
		unzipOk = false;
	}
	if (!unzipOk) {
		throw new Error(`unzip -t failed for ${zipPath}`);
	}

	const zipSha256 = await computeSha256Hex(zipBytes);
	summaryItems.push({
		id: tc.id,
		titleVi: tc.titleVi,
		filename,
		bytes: zipBytes.length,
		sha256: zipSha256,
		widthMm: cutline.widthMm,
		heightMm: cutline.heightMm,
		holeDiameterMm: cutline.holeRadiusMm * 2,
		pixelWidth: pxW,
		pixelHeight: pxH,
		outputDpi,
		whiteMaskMode,
		entryCount: verify.entryPaths.length,
		verifyPilotZipArchiveOk: verify.ok,
		unzipTestOk: unzipOk,
		rolloutGateState: manifest.rolloutGate?.state ?? null,
		productionExportAllowed: manifest.rolloutGate?.productionExportAllowed ?? false,
	});
}

const summary = {
	generatedAtIso,
	status: "READY_FOR_PHYSICAL_FACTORY_SIGN_OFF",
	approval: "unapproved-draft",
	verifiedBlockerCount: rolloutGate.verifiedBlockerCount,
	totalBlockerCount: rolloutGate.totalBlockerCount,
	pendingPhysicalBlockers: [...rolloutGate.blockedBy],
	pendingPhysicalDevices: [...rolloutGate.pendingPhysicalDevices],
	casesCount: summaryItems.length,
	verifiedCount: summaryItems.filter((i) => i.verifyPilotZipArchiveOk && i.unzipTestOk).length,
	items: summaryItems,
};
fs.writeFileSync(
	path.join(outDir, "test-pack-summary.json"),
	`${JSON.stringify(summary, null, 2)}\n`,
);

const checklistLines = [
	"# Workshop Synthetic Test-Pack Checklist (INTERNAL_DRAFT_ONLY)",
	"",
	`- Trạng thái: \`${summary.status}\` (\`${summary.approval}\`, \`${summary.verifiedBlockerCount}/${summary.totalBlockerCount} B01–B13\`)`,
	`- Thiết bị vật lý chờ kiểm chứng: \`${summary.pendingPhysicalDevices.join(", ")}\``,
	`- Số gói đã kiểm định: **${summary.verifiedCount}/${summary.casesCount}** (\`verifyPilotZipArchive\` + \`unzip -t\`)`,
	"",
	"| Case | File ZIP | Kích thước (mm) | Raster (px @ DPI) | Mask Mode | Entry | SHA-256 (12 ký tự) | Verify |",
	"| --- | --- | --- | --- | --- | --- | --- | --- |",
	...summaryItems.map(
		(i) =>
			`| \`${i.id}\` | \`${i.filename}\` | ${i.widthMm.toFixed(1)}×${i.heightMm.toFixed(1)} | ${i.pixelWidth}×${i.pixelHeight} @ ${i.outputDpi} | \`${i.whiteMaskMode}\` | ${i.entryCount} | \`${i.sha256.slice(0, 12)}\` | PASS |`,
	),
	"",
];
fs.writeFileSync(path.join(outDir, "test-pack-checklist.md"), checklistLines.join("\n"));

console.log(
	`Generated and verified ${summary.verifiedCount}/${summary.casesCount} workshop test-pack ZIPs in ${path.relative(ROOT, outDir)}`,
);
