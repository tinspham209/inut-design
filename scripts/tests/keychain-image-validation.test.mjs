import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import {
	decodeBase64Image,
	validateKeychainImage,
} from "../../utils/keychain/imageValidation.ts";
import { processSolidBackgroundRgba } from "../../components/keychain-builder/image/removeSolidBackground.ts";
import { createSyntheticAsymmetricWhiteEdgedFixture } from "./keychain-geometry-oracle.mjs";

const fixture = async (format, width = 64, height = 32) =>
	sharp({
		create: {
			width,
			height,
			channels: 4,
			background: { r: 255, g: 30, b: 10, alpha: 0.5 },
		},
	})[format]().toBuffer();

test("accepts bounded PNG, JPEG, and WebP worker uploads", async () => {
	for (const [format, mime] of [
		["png", "image/png"],
		["jpeg", "image/jpeg"],
		["webp", "image/webp"],
	]) {
		const input = new Uint8Array(await fixture(format));
		const validated = validateKeychainImage(input, mime);
		assert.equal(validated.format, format);
		assert.equal(validated.width, 64);
		assert.equal(validated.height, 32);
		assert.equal(decodeBase64Image(Buffer.from(input).toString("base64")).byteLength, input.byteLength);
	}
});

test("rejects declared format mismatches, malformed base64, and corrupt bytes", async () => {
	const png = new Uint8Array(await fixture("png"));
	assert.throws(() => validateKeychainImage(png, "image/jpeg"), /INVALID_IMAGE/);
	assert.throws(() => decodeBase64Image("%%%"), /INVALID_BASE64/);
	assert.throws(() => validateKeychainImage(new TextEncoder().encode("not an image"), "image/png"), /INVALID_IMAGE/);
});

test("rejects browser output above the Worker dimensions and pixel ceiling", async () => {
	const oversized = new Uint8Array(await fixture("png", 2300, 1500));
	assert.throws(
		() => validateKeychainImage(new Uint8Array(Buffer.concat([
			Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
			Buffer.alloc(8),
		])), "image/png"),
		/INVALID_IMAGE/,
	);
	assert.throws(() => validateKeychainImage(oversized, "image/png"), /INVALID_IMAGE/);
});

test("decodes exact bytes at the 10 MiB boundary without a regex stack overflow", () => {
	const bytes = Buffer.alloc(10 * 1024 * 1024, 0xa5);
	assert.deepEqual(decodeBase64Image(bytes.toString("base64")), bytes);
});

test("enforces standard canonical padding, alphabet and trailing bits", () => {
	for (const value of ["AA==", "/w==", "AAA=", "//8=", "AAAA", "aGVsbG8="]) {
		assert.equal(Buffer.from(decodeBase64Image(value)).toString("base64"), value);
	}
	for (const value of ["", "A", "AAA", "====", "A===", "AA=A", "AB==", "AAB=", "//9=", "/x==", " AA==", "AA==\n", "AAA\n", "AAA\r", "AA\r\n", "__==", "AA==AAAA"]) {
		assert.throws(() => decodeBase64Image(value), /INVALID_BASE64/, value);
	}
});

test("removeSolidBackground preserves transparent padded PNGs and opaque white edging while removing solid opaque black/white backgrounds", () => {
	// 1. Padded transparent PNG with opaque white edging -> preserved untouched (no crop/re-encode)
	const fx = createSyntheticAsymmetricWhiteEdgedFixture(160, 120);
	const transparentResult = processSolidBackgroundRgba(fx.rgba, fx.width, fx.height);
	assert.equal(transparentResult.status, "preserve-original");

	// 2. Solid opaque white background around colored subject -> background removed locally
	const makeOpaqueBg = (bgRgb) => {
		const w = 80;
		const h = 80;
		const data = new Uint8ClampedArray(w * h * 4);
		for (let y = 0; y < h; y += 1) {
			for (let x = 0; x < w; x += 1) {
				const o = (y * w + x) * 4;
				const inBody = x >= 20 && x < 60 && y >= 20 && y < 60;
				data[o] = inBody ? 240 : bgRgb[0];
				data[o + 1] = inBody ? 90 : bgRgb[1];
				data[o + 2] = inBody ? 30 : bgRgb[2];
				data[o + 3] = 255;
			}
		}
		return { data, w, h };
	};
	const opaqueWhite = makeOpaqueBg([255, 255, 255]);
	const whiteRemoved = processSolidBackgroundRgba(opaqueWhite.data, opaqueWhite.w, opaqueWhite.h);
	assert.equal(whiteRemoved.status, "removed");
	assert.ok(whiteRemoved.removedPixels > 0);
	assert.equal(whiteRemoved.data[3], 0, "corner background pixel becomes transparent");
	assert.equal(whiteRemoved.data[(40 * 80 + 40) * 4 + 3], 255, "center subject remains opaque");

	// 3. Solid opaque black background around colored subject -> background removed locally
	const opaqueBlack = makeOpaqueBg([0, 0, 0]);
	const blackRemoved = processSolidBackgroundRgba(opaqueBlack.data, opaqueBlack.w, opaqueBlack.h);
	assert.equal(blackRemoved.status, "removed");
	assert.equal(blackRemoved.data[3], 0);
	assert.equal(blackRemoved.data[(40 * 80 + 40) * 4 + 3], 255);

	// 4. Uniform colorful opaque background (e.g., blue) -> also removed cleanly via perimeter sampling
	const colorfulUniform = makeOpaqueBg([40, 140, 210]);
	const blueRemoved = processSolidBackgroundRgba(colorfulUniform.data, colorfulUniform.w, colorfulUniform.h);
	assert.equal(blueRemoved.status, "removed");
	assert.equal(blueRemoved.data[3], 0);
	assert.equal(blueRemoved.data[(40 * 80 + 40) * 4 + 3], 255);

	// 5. Non-uniform colorful gradient opaque background -> throws actionable Vietnamese error
	const gradient = new Uint8ClampedArray(80 * 80 * 4);
	for (let y = 0; y < 80; y += 1) {
		for (let x = 0; x < 80; x += 1) {
			const o = (y * 80 + x) * 4;
			gradient[o] = Math.round((x / 79) * 255);
			gradient[o + 1] = Math.round((y / 79) * 255);
			gradient[o + 2] = 255 - Math.round((x / 79) * 200);
			gradient[o + 3] = 255;
		}
	}
	assert.throws(() => processSolidBackgroundRgba(gradient, 80, 80), /đồng màu|khung/);
});
