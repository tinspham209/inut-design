import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { FRAMES, RINGS } from "../../data/keychain/catalog.ts";
import { initialKeychainConfig } from "../../components/keychain-builder/hooks/useKeychainState.ts";
import { dieCutFrameSvg } from "../../components/keychain-builder/geometry/frameSvg.ts";
import {
	ACRYLIC_BEVEL_THICKNESS_MM,
	BALL_CHAIN_DIMENSIONS_MM,
	buildBallChainLayout,
	buildHardwareAssemblyLayout,
	DEFAULT_CHAIN_LINK_COUNT,
	getDefaultCameraDistance,
	getHardware3dKind,
	getHardwareMetalForRing,
	getHardwareMetalPreset,
	getWorldHoleAnchor,
	GLTF_METERS_TO_MM,
	HARDWARE_3D_ASSET_URLS,
	HARDWARE_3D_PART_DIMENSIONS_MM,
	HARDWARE_METAL_PRESETS,
	isEnhanced3dPreviewEnabled,
	JUMPRING_LUG_CLEARANCE_MM,
	KEYCHAIN_HDRI_URL,
	MAX_JUMPRING_WIRE_SCALE,
	metersToMillimeters,
	RING_HARDWARE_3D_KIND,
	RING_HARDWARE_MAPPING,
} from "../../components/keychain-builder/preview/hardware3d.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const assetDir = path.join(root, "public/keychain/3d");

const EXPECTED_ASSETS = [
	{
		file: "xbox360-splitring-web.glb",
		bytes: 88_696,
		sha256: "7b6aed87e85b40bd1b889c0cd9f17aeb3fad6111c5af8137f37a76232d675d78",
		part: "splitring",
		expectedDimsMm: [
			HARDWARE_3D_PART_DIMENSIONS_MM.splitring.outerDiameterMm,
			HARDWARE_3D_PART_DIMENSIONS_MM.splitring.outerDiameterMm,
			HARDWARE_3D_PART_DIMENSIONS_MM.splitring.thicknessMm,
		],
	},
	{
		file: "xbox360-jumpring-web.glb",
		bytes: 29_100,
		sha256: "c308f8328698b74d1187f3ab786579d50cf1365210a4eec33e49b2c08717f2e5",
		part: "jumpring",
		expectedDimsMm: [
			7.08,
			HARDWARE_3D_PART_DIMENSIONS_MM.jumpring.outerDiameterMm,
			HARDWARE_3D_PART_DIMENSIONS_MM.jumpring.wireDiameterMm,
		],
	},
	{
		file: "xbox360-link-web.glb",
		bytes: 24_044,
		sha256: "c9bb0310fb1e1aed8a3dde3d78c3a65773807fd4966210f110a1b28641704f4d",
		part: "link",
		expectedDimsMm: [
			HARDWARE_3D_PART_DIMENSIONS_MM.link.outerWidthMm,
			HARDWARE_3D_PART_DIMENSIONS_MM.link.outerLengthMm,
			HARDWARE_3D_PART_DIMENSIONS_MM.link.wireDiameterMm,
		],
	},
	{
		file: "hotel_room_1k.hdr",
		bytes: 1_572_830,
		sha256: "a9cbe87f526df3a70041edcdbef86c95dda1cde961c5c69b1c84633d2f703fa7",
	},
];

function parseGlb(buffer) {
	assert.ok(buffer.byteLength >= 28, "GLB buffer shorter than header + first chunk header");
	const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
	const magic = view.getUint32(0, true);
	const version = view.getUint32(4, true);
	const length = view.getUint32(8, true);
	assert.equal(magic, 0x46546c67, "invalid GLB magic (expected 'glTF')");
	assert.equal(version, 2, "expected GLB v2");
	assert.equal(length, buffer.byteLength, "GLB header length must match file byte length");

	const jsonChunkLength = view.getUint32(12, true);
	const jsonChunkType = view.getUint32(16, true);
	assert.equal(jsonChunkType, 0x4e4f534a, "first GLB chunk must be JSON");
	const jsonStart = 20;
	const jsonEnd = jsonStart + jsonChunkLength;
	const jsonText = buffer.subarray(jsonStart, jsonEnd).toString("utf8").replace(/\0+$/, "");
	const gltf = JSON.parse(jsonText);

	const binHeaderOffset = jsonEnd;
	assert.ok(binHeaderOffset + 8 <= buffer.byteLength, "GLB missing BIN chunk header");
	const binChunkLength = view.getUint32(binHeaderOffset, true);
	const binChunkType = view.getUint32(binHeaderOffset + 4, true);
	assert.equal(binChunkType, 0x004e4942, "second GLB chunk must be BIN");
	assert.equal(binHeaderOffset + 8 + binChunkLength, buffer.byteLength, "GLB BIN chunk must span remainder of file");

	const positionAccessorIndex = gltf.meshes?.[0]?.primitives?.[0]?.attributes?.POSITION;
	assert.equal(typeof positionAccessorIndex, "number", "GLB mesh primitive must include POSITION accessor");
	const positionAccessor = gltf.accessors[positionAccessorIndex];
	assert.equal(positionAccessor.min?.length, 3, "POSITION accessor must define min[3]");
	assert.equal(positionAccessor.max?.length, 3, "POSITION accessor must define max[3]");

	return { gltf, min: positionAccessor.min, max: positionAccessor.max };
}

function deepFreeze(value) {
	if (value && typeof value === "object" && !Object.isFrozen(value)) {
		Object.freeze(value);
		for (const child of Object.values(value)) {
			deepFreeze(child);
		}
	}
	return value;
}

const sampleFrame = {
	viewBox: [10, 4, 80, 100],
	cutPath: "M 10 4 L 90 4 L 90 104 L 10 104 Z",
	printPath: "M 14 8 L 86 8 L 86 100 L 14 100 Z",
	hole: { cx: 50, cy: 14, radiusMm: 2 },
	source: "<svg></svg>",
};

const sampleDieCutFrame = dieCutFrameSvg({
	path: "M 0 0 L 40 0 L 40 50 L 0 50 Z",
	outerPath: "M 0 0 L 40 0 L 40 50 L 0 50 Z",
	hole: { cx: 20, cy: 5, radiusMm: 2 },
	widthMm: 40,
	heightMm: 50,
	artBoundsMm: { x: 4, y: 10, width: 32, height: 34 },
	imageBoundsMm: { x: 4, y: 10, width: 32, height: 34 },
});

test("public/keychain/3d contains only the 4 audited assets with exact SHA-256 hashes and GLB/HDR bounds", async () => {
	const entries = (await readdir(assetDir)).sort();
	assert.deepEqual(entries, EXPECTED_ASSETS.map((asset) => asset.file).sort());

	let totalBytes = 0;
	let glbBytes = 0;

	for (const expected of EXPECTED_ASSETS) {
		const buffer = await readFile(path.join(assetDir, expected.file));
		assert.equal(buffer.byteLength, expected.bytes, `unexpected byte count for ${expected.file}`);
		totalBytes += buffer.byteLength;

		const actualSha256 = createHash("sha256").update(buffer).digest("hex");
		assert.equal(actualSha256, expected.sha256, `SHA-256 mismatch for ${expected.file}`);

		if (expected.file.endsWith(".glb")) {
			glbBytes += buffer.byteLength;
			assert.equal(HARDWARE_3D_ASSET_URLS[expected.part], `/keychain/3d/${expected.file}`);
			const { gltf, min, max } = parseGlb(buffer);
			assert.equal(gltf.extensionsRequired?.length ?? 0, 0, `${expected.file} must not require glTF extensions`);
			assert.equal(gltf.meshes.length, 1, `${expected.file} must contain a single mesh`);

			const dimsMm = [
				(max[0] - min[0]) * GLTF_METERS_TO_MM,
				(max[1] - min[1]) * GLTF_METERS_TO_MM,
				(max[2] - min[2]) * GLTF_METERS_TO_MM,
			];
			const centerMm = [
				((max[0] + min[0]) / 2) * GLTF_METERS_TO_MM,
				((max[1] + min[1]) / 2) * GLTF_METERS_TO_MM,
				((max[2] + min[2]) / 2) * GLTF_METERS_TO_MM,
			];

			for (let axis = 0; axis < 3; axis += 1) {
				assert.ok(
					Math.abs(dimsMm[axis] - expected.expectedDimsMm[axis]) <= 0.1,
					`${expected.file} axis ${axis} dimension ${dimsMm[axis].toFixed(3)} mm drifted from ${expected.expectedDimsMm[axis]} mm`,
				);
				assert.ok(
					Math.abs(centerMm[axis]) <= 0.05,
					`${expected.file} axis ${axis} center ${centerMm[axis].toFixed(4)} mm should be near origin`,
				);
			}
		} else {
			assert.equal(KEYCHAIN_HDRI_URL, `/keychain/3d/${expected.file}`);
			const header = buffer.subarray(0, 256).toString("ascii");
			assert.ok(header.startsWith("#?RADIANCE\n"), "HDR file must start with #?RADIANCE header");
			assert.match(header, /FORMAT=32-bit_rle_rgbe/);
			assert.match(header, /-Y 512 \+X 1024/);
		}
	}

	assert.equal(glbBytes, 141_840);
	assert.equal(totalBytes, 1_714_670);
});

test("isEnhanced3dPreviewEnabled respects NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED and ?legacy3d=1 override", () => {
	assert.equal(isEnhanced3dPreviewEnabled({}, ""), true);
	assert.equal(isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: undefined }, ""), true);
	assert.equal(isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: "" }, ""), true);
	assert.equal(isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: "true" }, ""), true);
	assert.equal(isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: " TRUE " }, ""), true);
	assert.equal(isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: "false" }, ""), false);
	assert.equal(isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: " FALSE " }, ""), false);
	assert.equal(isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: "false" }, "?design=abc"), false);

	assert.equal(isEnhanced3dPreviewEnabled({}, "?legacy3d=1"), false);
	assert.equal(isEnhanced3dPreviewEnabled({}, "legacy3d=1"), false);
	assert.equal(isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: "true" }, "?design=abc&legacy3d=1"), false);
	assert.equal(isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: "true" }, "?legacy3d=0"), true);
	assert.equal(isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: "true" }, "?legacy3d=true"), true);
	assert.equal(isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: "true" }, "?legacy3d=2"), true);
	assert.equal(isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: "true" }, "?design=abc"), true);
});

test("ring mapping covers ring-01..ring-10 completely while preserving unapproved-demo catalog flags", () => {
	const catalogIds = RINGS.map((ring) => ring.id).sort();
	const mappedIds = Object.keys(RING_HARDWARE_MAPPING).sort();
	const kindIds = Object.keys(RING_HARDWARE_3D_KIND).sort();
	assert.deepEqual(mappedIds, catalogIds);
	assert.deepEqual(kindIds, catalogIds);
	assert.equal(catalogIds.length, 10);

	assert.equal(getHardwareMetalForRing("ring-01"), "silver");
	assert.equal(getHardwareMetalForRing("ring-03"), "silver");
	assert.equal(getHardwareMetalForRing("ring-04"), "silver");
	assert.equal(getHardwareMetalForRing("ring-06"), "silver");
	assert.equal(getHardwareMetalForRing("ring-07"), "gold");

	assert.equal(getHardware3dKind("ring-01"), "glb");
	assert.equal(getHardware3dKind("ring-03"), "glb");
	assert.equal(getHardware3dKind("ring-04"), "glb");
	assert.equal(getHardware3dKind("ring-06"), "ball-chain");
	assert.equal(getHardware3dKind("ring-07"), "glb");

	for (const spriteRing of ["ring-02", "ring-05", "ring-08", "ring-09", "ring-10"]) {
		assert.equal(getHardwareMetalForRing(spriteRing), null, `${spriteRing} must fall back to 2D sprite`);
		assert.equal(getHardware3dKind(spriteRing), "sprite", `${spriteRing} must use sprite 3D kind`);
	}

	for (const unknown of ["", "ring-00", "ring-11", "toString", "__proto__"]) {
		assert.equal(getHardwareMetalForRing(unknown), null, `unknown id ${unknown} must return null`);
		assert.equal(getHardware3dKind(unknown), "sprite", `unknown id ${unknown} must fall back to sprite`);
	}

	for (const ring of RINGS) {
		assert.equal(ring.demo, true);
		assert.equal(ring.approval, "unapproved-demo");
	}

	for (const finish of ["silver", "gold"]) {
		const preset = getHardwareMetalPreset(finish);
		assert.deepEqual(preset, HARDWARE_METAL_PRESETS[finish]);
		assert.match(preset.color, /^#[0-9a-f]{6}$/i);
		assert.equal(preset.metalness, 1.0);
		assert.ok(preset.roughness > 0 && preset.roughness < preset.fallbackRoughness && preset.fallbackRoughness < 1);
		assert.ok(preset.envMapIntensity > 0);
	}
});

test("hardware assembly uses single m->mm scale, hole-threaded jump ring, and non-coplanar alternating links", () => {
	assert.equal(GLTF_METERS_TO_MM, 1000);
	assert.equal(metersToMillimeters(0.02452), 24.52);

	const layout = buildHardwareAssemblyLayout(sampleFrame, 5);
	assert.equal(layout.rootScale, 1000);
	assert.equal(layout.linkCount, DEFAULT_CHAIN_LINK_COUNT);
	assert.equal(layout.links.length, 2);
	assert.equal(layout.parts.length, 4);
	assert.deepEqual(layout.jumpring.rotationRad, [0, Math.PI / 2, 0]);
	assert.deepEqual(layout.splitring.rotationRad, [0, 0, 0]);

	// Jump ring bottom inner edge must pass inside the Ø4 mm acrylic hole ([-2 mm, +2 mm]),
	// while top inner edge clears the lug top wall and bevels cleanly.
	const jr = HARDWARE_3D_PART_DIMENSIONS_MM.jumpring;
	const jrScaleYZ = layout.jumpring.scale?.[1] ?? 1;
	const jrInnerBottomMm = layout.jumpring.positionMm[1] - jr.innerRadiusMm * jrScaleYZ;
	const jrInnerTopMm = layout.jumpring.positionMm[1] + jr.innerRadiusMm * jrScaleYZ;
	const lugTopDistMm = (sampleFrame.hole.cy - sampleFrame.viewBox[1]) * layout.anchor.worldPerUnit;
	assert.ok(jrInnerBottomMm > 0 && jrInnerBottomMm < sampleFrame.hole.radiusMm);
	assert.ok(jrInnerTopMm >= lugTopDistMm + JUMPRING_LUG_CLEARANCE_MM - 1e-9);

	// Adjacent parts in chain alternate orthogonally around Y (0 vs pi/2).
	const [link0, link1] = layout.links;
	assert.deepEqual(link0.rotationRad, [0, 0, 0]);
	assert.deepEqual(link1.rotationRad, [0, Math.PI / 2, 0]);
	assert.notEqual(link0.rotationRad[1], layout.jumpring.rotationRad[1]);
	assert.notEqual(link1.rotationRad[1], link0.rotationRad[1]);
	assert.notEqual(layout.splitring.rotationRad[1], link1.rotationRad[1]);

	// Strict Y ordering and verified interlink contact with zero large gaps.
	assert.ok(layout.jumpring.positionMm[1] < link0.positionMm[1]);
	assert.ok(link0.positionMm[1] < link1.positionMm[1]);
	assert.ok(link1.positionMm[1] < layout.splitring.positionMm[1]);

	const lk = HARDWARE_3D_PART_DIMENSIONS_MM.link;
	const sr = HARDWARE_3D_PART_DIMENSIONS_MM.splitring;
	const linkStepOverlapMm = (2 * lk.innerHalfHeightMm) - (link1.positionMm[1] - link0.positionMm[1]);
	assert.ok(linkStepOverlapMm >= 0 && linkStepOverlapMm <= 0.5, `unexpected link overlap ${linkStepOverlapMm} mm`);
	const topLinkToSplitInnerDelta = (layout.splitring.positionMm[1] - sr.innerRadiusMm) - (link1.positionMm[1] + lk.innerHalfHeightMm);
	assert.ok(Math.abs(topLinkToSplitInnerDelta) < 1e-9);

	// Single m->mm conversion invariant: positionMeters * rootScale === positionMm.
	for (const part of layout.parts) {
		for (let axis = 0; axis < 3; axis += 1) {
			assert.ok(
				Math.abs(part.positionMeters[axis] * layout.rootScale - part.positionMm[axis]) < 1e-9,
				`${part.id} axis ${axis} mismatch between positionMeters and positionMm`,
			);
		}
	}

	// Custom link counts clamp cleanly and keep alternating Y rotations.
	const clamped = buildHardwareAssemblyLayout(sampleFrame, 5, { linkCount: 0 });
	assert.equal(clamped.linkCount, 1);
	const multi = buildHardwareAssemblyLayout(sampleFrame, 5, { linkCount: 4 });
	assert.deepEqual(
		multi.links.map((item) => item.rotationRad[1]),
		[0, Math.PI / 2, 0, Math.PI / 2],
	);
});

test("hole anchor matches KeychainMesh/RingPlane math; splitring/link stay scale-invariant while jumpring clears 5mm & 10cm lugs and camera frames full assembly", () => {
	const jr = HARDWARE_3D_PART_DIMENSIONS_MM.jumpring;
	const sr = HARDWARE_3D_PART_DIMENSIONS_MM.splitring;
	for (const frame of [sampleFrame, sampleDieCutFrame]) {
		const [minX, minY, viewWidth, viewHeight] = frame.viewBox;
		const layoutsBySize = new Map();

		for (const sizeCm of [3, 5, 10]) {
			const anchor = getWorldHoleAnchor(frame, sizeCm);
			const expectedWorldPerUnit = (sizeCm * 10) / Math.max(viewWidth, viewHeight);
			assert.equal(anchor.worldPerUnit, expectedWorldPerUnit);
			assert.equal(anchor.x, (frame.hole.cx - (minX + viewWidth / 2)) * expectedWorldPerUnit);
			assert.equal(anchor.y, (minY + viewHeight / 2 - frame.hole.cy) * expectedWorldPerUnit);
			assert.equal(anchor.z, 0);
			assert.equal(anchor.holeRadiusMm, frame.hole.radiusMm);

			for (const thicknessMm of [3, 5]) {
				const config = { ...initialKeychainConfig, sizeCm, material: { thicknessMm } };
				const layout = buildHardwareAssemblyLayout(frame, config.sizeCm, { thicknessMm });
				assert.equal(layout.rootScale, GLTF_METERS_TO_MM);
				assert.deepEqual(layout.anchor, anchor);

				// Split ring and chain links stay strictly unscaled (1:1 mm) across all sizes & thicknesses.
				assert.deepEqual(layout.splitring.scale, [1, 1, 1]);
				for (const link of layout.links) {
					assert.deepEqual(link.scale, [1, 1, 1]);
				}

				// Jump ring clears both Z thickness (+ bevels) and Y lug wall above the Ø4 mm hole.
				const [scaleX, scaleY, scaleZ] = layout.jumpring.scale ?? [1, 1, 1];
				assert.equal(scaleX, scaleY);
				assert.ok(scaleZ >= 1 && scaleZ <= MAX_JUMPRING_WIRE_SCALE);
				const innerDiaMm = jr.innerRadiusMm * 2 * scaleY;
				const requiredZ = thicknessMm + ACRYLIC_BEVEL_THICKNESS_MM * 2 + JUMPRING_LUG_CLEARANCE_MM;
				const lugTopDistMm = Math.max(anchor.holeRadiusMm, (frame.hole.cy - minY) * anchor.worldPerUnit);
				const innerTopMm = layout.jumpring.positionMm[1] + jr.innerRadiusMm * scaleY;
				assert.ok(innerDiaMm >= requiredZ - 1e-9, `${sizeCm}cm/${thicknessMm}mm jump ring inner dia ${innerDiaMm} < ${requiredZ}`);
				assert.ok(innerTopMm >= lugTopDistMm + JUMPRING_LUG_CLEARANCE_MM - 1e-9, `${sizeCm}cm/${thicknessMm}mm jump ring clips lug top`);

				// Default camera distance fits charm + full split ring inside vertical FOV.
				const camDist = getDefaultCameraDistance(frame, sizeCm, thicknessMm);
				const halfVisibleY = camDist * Math.tan((44 * Math.PI) / 360);
				const topMm = anchor.y + layout.splitring.positionMm[1] + sr.outerRadiusMm;
				assert.ok(halfVisibleY >= topMm, `${sizeCm}cm/${thicknessMm}mm splitring top ${topMm} clipped at z=${camDist}`);
				if (sizeCm <= 5) {
					assert.ok(camDist >= 165 && camDist <= 175, `expected near-baseline distance for ${sizeCm}cm/${thicknessMm}mm, got ${camDist}`);
				} else {
					assert.ok(camDist > 200, `expected pulled-back distance for ${sizeCm}cm/${thicknessMm}mm, got ${camDist}`);
				}

				layoutsBySize.set(`${sizeCm}-${thicknessMm}`, layout);
			}
		}

		// Adjacent chain-link spacing and split-ring contact stay constant regardless of artwork size.
		const baseline = layoutsBySize.get("3-3");
		const baseLinkDelta = baseline.links[1].positionMm[1] - baseline.links[0].positionMm[1];
		const baseSplitDelta = baseline.splitring.positionMm[1] - baseline.links[1].positionMm[1];
		for (const [key, candidate] of layoutsBySize.entries()) {
			assert.equal(candidate.rootScale, baseline.rootScale, `rootScale changed for ${key}`);
			assert.ok(Math.abs((candidate.links[1].positionMm[1] - candidate.links[0].positionMm[1]) - baseLinkDelta) < 1e-9, `link spacing changed for ${key}`);
			assert.ok(Math.abs((candidate.splitring.positionMm[1] - candidate.links[1].positionMm[1]) - baseSplitDelta) < 1e-9, `splitring spacing changed for ${key}`);
		}

		// Specifically confirm 5 mm expands jump ring cleanly past the 5.5 mm bevelled slab.
		assert.ok((layoutsBySize.get("3-5").jumpring.scale?.[1] ?? 1) > 1.2);

		const anchor3 = layoutsBySize.get("3-3").anchor;
		const anchor10 = layoutsBySize.get("10-5").anchor;
		assert.ok(Math.abs(anchor10.y / anchor3.y - 10 / 3) < 1e-9);
	}

	assert.throws(() => getWorldHoleAnchor({ ...sampleFrame, viewBox: [0, 0, 0, 0] }, 5), /viewBox|Invalid/);
	assert.throws(() => getWorldHoleAnchor(sampleFrame, 0), /sizeCm|Invalid/);
	assert.throws(() => getWorldHoleAnchor(sampleFrame, Number.NaN), /sizeCm|Invalid/);
});

test("hardware 3D helpers never mutate canonical KeychainConfig or inject visualization keys", () => {
	const cases = [
		{ ...initialKeychainConfig, ringId: "ring-01", sizeCm: 3, material: { thicknessMm: 3 }, acrylicId: "clear" },
		{ ...initialKeychainConfig, ringId: "ring-07", sizeCm: 5, material: { thicknessMm: 5 }, acrylicId: "red" },
		{ ...initialKeychainConfig, ringId: "ring-06", sizeCm: 10, material: { thicknessMm: 5 }, acrylicId: "black" },
	];

	for (const rawConfig of cases) {
		const frozenConfig = deepFreeze(structuredClone(rawConfig));
		const frozenFrame = deepFreeze(structuredClone(sampleFrame));
		const before = JSON.stringify(frozenConfig);

		isEnhanced3dPreviewEnabled({ NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED: "true" }, "?legacy3d=1");
		const finish = getHardwareMetalForRing(frozenConfig.ringId);
		if (finish) {
			getHardwareMetalPreset(finish);
		}
		getWorldHoleAnchor(frozenFrame, frozenConfig.sizeCm);
		buildHardwareAssemblyLayout(frozenFrame, frozenConfig.sizeCm);

		const after = JSON.stringify(frozenConfig);
		assert.equal(after, before);
		assert.doesNotMatch(after, /legacy3d|hotel_room|xbox360|envMap|metalness|roughness|glb|hdri/i);
	}
});

test("procedural ball-chain (ring-06) clears bevelled acrylic thickness and lug walls across all 18 frames x [3,5,10]cm x [2,3,4,5]mm", async () => {
	assert.equal(FRAMES.length, 18);
	for (const frameMeta of FRAMES) {
		const svg = await readFile(path.join(root, "public", frameMeta.src), "utf8");
		const vbMatch = svg.match(/viewBox="([^"]+)"/);
		const holeTag = svg.match(/<circle[^>]*id="hole"[^>]*>/)?.[0] || svg.match(/<[^>]*id="hole"[^>]*>/)?.[0];
		assert.ok(vbMatch && holeTag, `missing viewBox or hole in ${frameMeta.src}`);
		const viewBox = vbMatch[1].trim().split(/[ ,]+/).map(Number);
		const cx = Number(holeTag.match(/cx="([^"]+)"/)[1]);
		const cy = Number(holeTag.match(/cy="([^"]+)"/)[1]);
		const frame = { viewBox, cutPath: "M0 0", printPath: "M0 0", hole: { cx, cy, radiusMm: 2 }, source: svg };

		for (const sizeCm of [3, 5, 10]) {
			for (const thicknessMm of [2, 3, 4, 5]) {
				const layout = buildBallChainLayout(frame, sizeCm, { thicknessMm });
				const zHalfAcrylicMm = thicknessMm / 2 + ACRYLIC_BEVEL_THICKNESS_MM;

				// Physical dimensions never scale with sizeCm
				assert.equal(layout.beadRadiusMm, BALL_CHAIN_DIMENSIONS_MM.beadRadiusMm);
				assert.equal(layout.beadPitchMm, BALL_CHAIN_DIMENSIONS_MM.beadPitchMm);
				assert.equal(layout.wireRadiusMm, BALL_CHAIN_DIMENSIONS_MM.wireRadiusMm);
				assert.equal(layout.clasp.lengthMm, BALL_CHAIN_DIMENSIONS_MM.claspLengthMm);
				assert.equal(layout.clasp.radiusMm, BALL_CHAIN_DIMENSIONS_MM.claspRadiusMm);
				assert.ok(layout.beadRadiusMm * 2 < frame.hole.radiusMm * 2, "bead diameter fits through Ø4 mm hole");
				assert.ok(layout.beads.length >= 21 && layout.beads.length <= 45, `${frameMeta.id} ${sizeCm}cm/${thicknessMm}mm bead count ${layout.beads.length}`);
				assert.equal(layout.links.length, layout.beads.length + 1, "one wire link per adjacent span plus two clasp-end connectors");

				// Hole center anchor bead
				assert.deepEqual(layout.beads[0].positionMm, [0, 0, 0]);

				// Every bead & link midpoint clears the acrylic slab (either inside the Ø4 mm hole, outside ±Z faces, or above lugTopDistanceMm)
				for (const bead of layout.beads) {
					const [, y, z] = bead.positionMm;
					const insideHole = Math.abs(y) + layout.beadRadiusMm <= frame.hole.radiusMm + 1e-6;
					const clearsZ = Math.abs(z) - layout.beadRadiusMm >= zHalfAcrylicMm + 0.5;
					const clearsY = y - layout.beadRadiusMm >= layout.lugTopDistanceMm + 0.5;
					assert.ok(
						insideHole || clearsZ || clearsY,
						`${frameMeta.id} ${sizeCm}cm/${thicknessMm}mm bead at [${bead.positionMm.map((v) => v.toFixed(2)).join(",")}] clips acrylic (zHalf=${zHalfAcrylicMm}, lugTop=${layout.lugTopDistanceMm.toFixed(2)})`,
					);
				}

				for (const link of layout.links) {
					const [mx, my, mz] = link.midpointMm;
					const insideHole = Math.abs(my) + layout.wireRadiusMm <= frame.hole.radiusMm + 1e-6 && Math.abs(mx) + layout.wireRadiusMm <= frame.hole.radiusMm + 1e-6;
					const clearsZ = Math.abs(mz) - layout.wireRadiusMm >= zHalfAcrylicMm + 0.5;
					const clearsY = my - layout.wireRadiusMm >= layout.lugTopDistanceMm + 0.5;
					assert.ok(
						insideHole || clearsZ || clearsY,
						`${frameMeta.id} ${sizeCm}cm/${thicknessMm}mm link at [${link.midpointMm.map((v) => v.toFixed(2)).join(",")}] clips acrylic`,
					);
				}

				// Barrel clasp sits cleanly above the lug top wall and inside default camera distance
				assert.ok(layout.clasp.positionMm[1] - layout.clasp.radiusMm > layout.lugTopDistanceMm + 10);
				const camDist = getDefaultCameraDistance(frame, sizeCm, thicknessMm, 44, 165, "ring-06");
				const halfVisibleY = camDist * Math.tan((44 * Math.PI) / 360);
				const topMm = layout.anchor.y + layout.topYmm;
				assert.ok(halfVisibleY >= topMm, `${frameMeta.id} ${sizeCm}cm/${thicknessMm}mm ball-chain top ${topMm.toFixed(1)} clipped at z=${camDist}`);
			}
		}
	}
});

test("BallChainModel3D uses Strict-Mode-safe useEffect resource lifecycle and fixed InstancedMesh capacity", async () => {
	const source = await readFile(path.join(root, "components/keychain-builder/preview/BallChainModel3D.tsx"), "utf8");
	assert.match(source, /export const BALL_CHAIN_MAX_BEADS = 96;/);
	assert.match(source, /export const BALL_CHAIN_MAX_LINKS = 97;/);
	assert.match(source, /args=\{\[resources\.beadGeometry, resources\.material, BALL_CHAIN_MAX_BEADS\]\}/);
	assert.match(source, /args=\{\[resources\.linkGeometry, resources\.material, BALL_CHAIN_MAX_LINKS\]\}/);
	assert.match(source, /beadMesh\.count = beadCount;/);
	assert.match(source, /linkMesh\.count = linkCount;/);
	assert.doesNotMatch(source, /useMemo\(\(\) => \{[\s\S]*?new SphereGeometry/);
	assert.doesNotMatch(source, /useMemo\(\(\) => \{[\s\S]*?new MeshStandardMaterial/);
	assert.match(source, /created\.beadGeometry\.dispose\(\);[\s\S]*?created\.linkGeometry\.dispose\(\);[\s\S]*?created\.claspGeometry\.dispose\(\);[\s\S]*?created\.material\.dispose\(\);/);
});

test("new die-cut cubic contour extrudes with 1 open Ø4 mm hole, aligned UVs, and mapped ring 01/03/04/06/07 clearance at 3/5/10 cm and 2/3/5 mm", async () => {
	const { SVGLoader } = await import("three/examples/jsm/loaders/SVGLoader.js");
	const { ExtrudeGeometry } = await import("three");
	const { createDieCutGeometry } = await import("../../components/keychain-builder/geometry/dieCut.ts");
	const { dieCutFrameSvg } = await import("../../components/keychain-builder/geometry/frameSvg.ts");
	const { splitExtrudeMaterialGroups } = await import("../../components/keychain-builder/geometry/extrudeMaterialGroups.ts");
	const { mapCenteredGeometryToFrameUv } = await import("../../components/keychain-builder/geometry/frameUv.ts");
	const { createSyntheticAsymmetricWhiteEdgedFixture } = await import("./keychain-geometry-oracle.mjs");

	const prevDomParser = globalThis.DOMParser;
	globalThis.DOMParser = class {
		parseFromString(svgText) {
			const paths = [...svgText.matchAll(/<path\s+id="([^"]+)"\s+d="([^"]+)"\s*\/>/g)].map(([, id, d]) => ({
				nodeType: 1,
				nodeName: "path",
				id,
				style: {},
				childNodes: [],
				hasAttribute: (k) => k === "d" || k === "id",
				getAttribute: (k) => (k === "d" ? d : k === "id" ? id : null),
			}));
			const vb = svgText.match(/viewBox="([^"]+)"/)?.[1] || "";
			return {
				documentElement: {
					nodeType: 1,
					nodeName: "svg",
					style: {},
					childNodes: paths,
					hasAttribute: (k) => k === "viewBox",
					getAttribute: (k) => (k === "viewBox" ? vb : null),
				},
				querySelectorAll: () => [],
			};
		}
	};

	try {
		const fx = createSyntheticAsymmetricWhiteEdgedFixture(200, 150);
		const mask = { width: fx.width, height: fx.height, alpha: fx.alpha };
		for (const sizeCm of [3, 5, 10]) {
			const geo = createDieCutGeometry(mask, sizeCm, 1.0, 20);
			const frame = dieCutFrameSvg(geo);
			const parsed = new SVGLoader().parse(frame.source);
			const cutPath = parsed.paths.find((p) => p.userData?.node?.id === "cut");
			assert.ok(cutPath, `SVGLoader parses #cut at ${sizeCm}cm`);
			const shapes = SVGLoader.createShapes(cutPath);
			assert.equal(shapes.length, 1);
			assert.equal(shapes[0].holes.length, 1, "single open Ø4 mm hole in extruded die-cut");
			const [minX, minY, viewWidth, viewHeight] = frame.viewBox;
			const scale = (sizeCm * 10) / Math.max(viewWidth, viewHeight);
			for (const thicknessMm of [2, 3, 5]) {
				const extrude = new ExtrudeGeometry(shapes[0], {
					depth: thicknessMm / scale,
					bevelEnabled: true,
					bevelSegments: 2,
					steps: 1,
					bevelSize: 0.25 / scale,
					bevelThickness: 0.25 / scale,
					curveSegments: 12,
				});
				const groups = splitExtrudeMaterialGroups(extrude.groups);
				assert.equal(groups.length, 3);
				extrude.scale(scale, -scale, scale);
				extrude.translate(-(minX + viewWidth / 2) * scale, (minY + viewHeight / 2) * scale, -thicknessMm / 2);
				const pos = extrude.getAttribute("position");
				for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 120))) {
					const [u, v] = mapCenteredGeometryToFrameUv(pos.getX(i), pos.getY(i), viewWidth * scale, viewHeight * scale);
					assert.ok(u >= -0.02 && u <= 1.02 && v >= -0.02 && v <= 1.02, `UV within frame bounds: (${u}, ${v})`);
				}
				for (const ringId of ["ring-01", "ring-03", "ring-04", "ring-06", "ring-07"]) {
					if (getHardware3dKind(ringId) === "ball-chain") {
						const bc = buildBallChainLayout(frame, sizeCm, { thicknessMm });
						assert.ok(bc.beads.length > 0);
					} else {
						const asm = buildHardwareAssemblyLayout(frame, sizeCm, { thicknessMm });
						assert.ok(Number.isFinite(asm.anchor.x) && Number.isFinite(asm.anchor.y));
					}
				}
				extrude.dispose();
			}
		}
	} finally {
		globalThis.DOMParser = prevDomParser;
	}
});
