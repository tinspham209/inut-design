import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { initialKeychainConfig } from "../../components/keychain-builder/hooks/useKeychainState.ts";
import {
	buildProofMetadata,
	computeProofLayout,
	getEffectiveProofBackMode,
	normalizeConfigForProof,
	PROOF_BACK_MODE_LABELS,
	PROOF_BACKGROUND_COLOR,
	PROOF_CANVAS_HEIGHT,
	PROOF_CANVAS_WIDTH,
	PROOF_DISCLAIMER_TEXT,
	PROOF_HEADER_TEXT,
	PROOF_SIZE_HONESTY_NOTE,
	rectsOverlap,
} from "../../components/keychain-builder/render/proofMetadata.ts";
import { renderShowcasePng } from "../../components/keychain-builder/render/renderPng.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function deepFreeze(value) {
	if (value && typeof value === "object" && !Object.isFrozen(value)) {
		Object.freeze(value);
		for (const child of Object.values(value)) {
			deepFreeze(child);
		}
	}
	return value;
}

const FIXED_DATE = new Date(2026, 11, 24, 9, 55, 0);

test("buildProofMetadata covers all 5 backMode values with truthful Vietnamese labels and B02-honest sizeCm", () => {
	const modes = [
		{ acrylicId: "clear", backMode: "through-acrylic", expected: "through-acrylic", label: "Nhìn xuyên mica" },
		{ acrylicId: "clear", backMode: "mirror-front", expected: "mirror-front", label: "In đối xứng mặt trước" },
		{ acrylicId: "clear", backMode: "custom", expected: "custom", label: "Ảnh mặt sau riêng" },
		{ acrylicId: "clear", backMode: "white", expected: "white", label: "Phủ trắng" },
		{ acrylicId: "red", backMode: "material", expected: "material", label: "Màu mica đặc" },
		// Even if an opaque config carries a stale clear backMode, proof resolves effective mode to material.
		{ acrylicId: "black", backMode: "through-acrylic", expected: "material", label: "Màu mica đặc" },
	];

	for (const entry of modes) {
		const config = {
			...initialKeychainConfig,
			acrylicId: entry.acrylicId,
			backMode: entry.backMode,
			printSides: entry.backMode === "mirror-front" || entry.backMode === "custom" ? 2 : 1,
			ringId: "ring-06",
			sizeCm: 7,
			material: { thicknessMm: 5 },
		};
		const meta = buildProofMetadata(config, {
			activeVariantLabel: "Phương án B",
			createdAt: FIXED_DATE,
		});

		assert.equal(meta.header, PROOF_HEADER_TEXT);
		assert.equal(meta.disclaimer, PROOF_DISCLAIMER_TEXT);
		assert.equal(meta.effectiveBackMode, entry.expected);
		assert.equal(meta.backModeLabel, entry.label);
		assert.equal(meta.backModeDetail, PROOF_BACK_MODE_LABELS[entry.expected].detail);
		assert.equal(meta.timestampLabel, "24/12/2026 09:55");
		assert.equal(meta.activeVariantLabel, "Phương án B");

		const byId = Object.fromEntries(meta.rows.map((row) => [row.id, row]));
		assert.equal(byId.variant.value, "Phương án B");
		assert.equal(byId.size.value, "7 cm");
		assert.equal(byId.size.note, PROOF_SIZE_HONESTY_NOTE);
		assert.match(byId.size.note, /tham khảo, chưa chốt chuẩn thành phẩm B02/);
		assert.match(byId.ring.value, /Móc 6.*minh họa/);
		assert.match(byId.material.value, /5 mm/);
		assert.equal(byId.backMode.value, entry.label);
		assert.match(byId.reference.value, /^LOCAL-[0-9A-F]{8}$/);
		assert.match(meta.filename, /^inut-ban-duyet-2-mat-phuong-an-b-local-[0-9a-f]{8}\.png$/);
	}
});

test("buildProofMetadata handles die-cut shapes and omits variant row when single variant", () => {
	const dieCutConfig = {
		...initialKeychainConfig,
		shape: { type: "die-cut", paddingMm: 4, smoothness: 5 },
		sizeCm: 6,
		cutBorderPx: 32,
	};
	const meta = buildProofMetadata(dieCutConfig, { createdAt: FIXED_DATE });
	assert.equal(meta.activeVariantLabel, undefined);
	assert.equal(meta.rows.some((row) => row.id === "variant"), false);
	const shapeRow = meta.rows.find((row) => row.id === "shape");
	assert.equal(shapeRow.value, "Cắt theo ảnh");
	assert.match(shapeRow.note, /Viền cắt 3\.0 mm/);
	assert.doesNotMatch(meta.filename, /phuong-an/);
});

test("proof metadata strictly excludes prices, MOQ, production promises, access URLs, and PII", () => {
	const configWithRefs = {
		...initialKeychainConfig,
		front: {
			url: "https://cdn.sanity.io/images/secret-proj/production/private-user@example.com.png",
			image: { _type: "image", asset: { _ref: "image-secretref-512x512-png", _type: "reference" } },
			transform: { ...initialKeychainConfig.front.transform },
		},
		backCustom: {
			url: "blob:https://inutdesign.com/private-uuid-1234",
			transform: { ...initialKeychainConfig.front.transform },
		},
		backMode: "custom",
		printSides: 2,
	};
	const meta = buildProofMetadata(configWithRefs, {
		activeVariantLabel: "Phương án A",
		createdAt: FIXED_DATE,
	});
	const serialized = JSON.stringify(meta);

	// Zero access URLs, Sanity refs, blob UUIDs, or email/PII
	assert.doesNotMatch(serialized, /cdn\.sanity\.io|secret-proj|secretref|private-user|example\.com|\?design=|blob:|https?:\/\//i);
	// Zero pricing, MOQ, or production claims
	assert.doesNotMatch(serialized, /\bMOQ\b|\bVND\b|₫|\bđơn giá\b|\bbáo giá\b|\bsố lượng tối thiểu\b|\bfile RIP\b|\bsẵn sàng sản xuất\b|\bcam kết giao\b/i);
});

test("proof layout uses 1600x1080 neutral light stage, identical front/back scale rects, and zero disclaimer overlap on artwork", () => {
	assert.equal(PROOF_CANVAS_WIDTH, 1600);
	assert.equal(PROOF_CANVAS_HEIGHT, 1080);
	assert.equal(PROOF_BACKGROUND_COLOR, "#eef1f5");

	const layout = computeProofLayout();
	assert.equal(layout.width, 1600);
	assert.equal(layout.height, 1080);

	// Front and back cards & artwork stages share identical dimensions => identical renderKeychain2d scale
	assert.equal(layout.frontCardRect.width, layout.backCardRect.width);
	assert.equal(layout.frontCardRect.height, layout.backCardRect.height);
	assert.equal(layout.frontStageRect.width, layout.backStageRect.width);
	assert.equal(layout.frontStageRect.height, layout.backStageRect.height);
	assert.equal(layout.frontCardRect.y, layout.backCardRect.y);
	assert.ok(layout.frontCardRect.x < layout.backCardRect.x);

	// Header, disclaimer, spec panel, and footer sit cleanly outside both artwork stages
	const nonArtwork = [layout.headerRect, layout.disclaimerRect, layout.specPanelRect, layout.footerRect];
	for (const box of nonArtwork) {
		assert.equal(rectsOverlap(box, layout.frontStageRect), false, "front stage must not be overlapped");
		assert.equal(rectsOverlap(box, layout.backStageRect), false, "back stage must not be overlapped");
		assert.equal(rectsOverlap(box, layout.frontCardRect), false, "front card must not be overlapped");
		assert.equal(rectsOverlap(box, layout.backCardRect), false, "back card must not be overlapped");
	}
	assert.equal(rectsOverlap(layout.frontCardRect, layout.backCardRect), false);
});

test("proof helpers never mutate canonical KeychainConfig v1 and preserve all 6 showcase PNG variants", async () => {
	const frozen = deepFreeze(
		structuredClone({
			...initialKeychainConfig,
			acrylicId: "blue",
			backMode: "through-acrylic",
			printSides: 1,
			ringId: "ring-01",
		})
	);
	const before = JSON.stringify(frozen);

	assert.equal(getEffectiveProofBackMode(frozen), "material");
	const normalized = normalizeConfigForProof(frozen);
	assert.equal(normalized.backMode, "material");
	assert.equal(frozen.backMode, "through-acrylic");
	buildProofMetadata(frozen, { createdAt: FIXED_DATE });
	assert.equal(JSON.stringify(frozen), before);

	// Verify 6 showcase PNG variants remain untouched by proof feature
	const emitted = [];
	class Path {
		constructor(value) {
			this.value = value;
		}
	}
	class Canvas {
		constructor() {
			this.width = 0;
			this.height = 0;
			this.clientWidth = 400;
			this.dataset = {};
			this.context = {
				clearRect() {},
				drawImage() {},
				save() {},
				restore() {},
				translate() {},
				rotate() {},
				scale() {},
				fill() {},
				fillRect() {},
				clip() {},
				beginPath() {},
				arc() {},
				stroke() {},
			};
		}
		getContext() {
			return this.context;
		}
		toBlob(callback, type) {
			emitted.push({ width: this.width, height: this.height, type });
			callback(new Blob([`${this.width}x${this.height}`], { type }));
		}
	}
	globalThis.Path2D = Path;
	globalThis.document = { createElement: () => new Canvas() };
	globalThis.Image = class {
		set src(value) {
			this.value = value;
			queueMicrotask(() => this.onload?.());
		}
	};
	const frame = {
		viewBox: [0, 0, 50, 40],
		cutPath: "M 0 0 L 50 0 L 50 40 Z",
		printPath: "M 0 0 L 50 0 L 50 40 Z",
		hole: { cx: 25, cy: 8, radiusMm: 2 },
		source: "",
	};
	for (const scope of ["full-keychain", "charm-only"]) {
		for (const scale of [1, 2, 3]) {
			const blob = await renderShowcasePng(frame, initialKeychainConfig, undefined, scale, scope);
			assert.equal(blob.type, "image/png");
		}
	}
	assert.equal(emitted.length, 6);
});

test("revision and requestId guard discards stale async proof renders on config or variant change", async () => {
	process.env.NEXT_PUBLIC_SANITY_PROJECT_ID = "abc123";
	process.env.NEXT_PUBLIC_SANITY_DATASET = "production";
	const { createRevisionExportGuard } = await import("../../components/keychain-builder/hooks/useExportDesign.ts");
	const guard = createRevisionExportGuard();
	guard.syncRevision(1);
	const first = guard.start();
	assert.equal(first.isCurrent(), true);

	// User edits config (revision bumps) -> first in-flight proof becomes stale
	guard.syncRevision(2);
	assert.equal(first.isCurrent(), false);

	const second = guard.start();
	assert.equal(second.isCurrent(), true);

	// User switches active variant A -> B (triggers new start even before async resolves)
	const third = guard.start();
	assert.equal(second.isCurrent(), false);
	assert.equal(third.isCurrent(), true);

	// Simulate out-of-order resolution
	const committed = [];
	const resolve = (token, label) => {
		if (token.isCurrent()) committed.push(label);
	};
	resolve(second, "variant-A-stale");
	resolve(first, "rev-1-stale");
	resolve(third, "variant-B-current");
	assert.deepEqual(committed, ["variant-B-current"]);
});

test("proof renderer source stays pure 2D offscreen with zero WebGL, upload, or snapshot calls", async () => {
	const proofRendererPath = path.join(root, "components/keychain-builder/render/renderProof.ts");
	const source = await readFile(proofRendererPath, "utf8");
	const codeOnly = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
	assert.match(codeOnly, /renderKeychain2d/);
	assert.doesNotMatch(codeOnly, /three|@react-three|webgl|saveKeychainSnapshot|uploadKeychainImage|\/api\/keychain/i);
});
