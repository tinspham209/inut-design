import assert from "node:assert/strict";
import test from "node:test";
import { getLegacySkinCopy } from "../../utils/legacy-skin-copy.ts";

const refs = [
	[
		"image-944835a4a477e494a565d2f6c159941f9dc43fab-1280x720-webp",
		"image-86070b1a27e98a0cd47470d3951fdd0f07aa3139-1280x720-webp",
	],
	[
		"image-c2a85efa3fee2c334cf0cc43196172e8e94cad2e-1280x720-webp",
		"image-601710678e186f70d6aaa442411db45b8978adbd-1280x720-webp",
	],
];
const fixture = (variant) => ({
	slug: { current: `nui-va-may-${variant}` },
	name: "Núi và mây",
	details: "Skin laptop Núi và mây",
	image: refs[variant - 2].map((_ref) => ({ asset: { _ref } })),
});

test("verified designs use distinct display names and descriptions", () => {
	const two = getLegacySkinCopy(fixture(2));
	const three = getLegacySkinCopy(fixture(3));
	assert.match(two.name, /mặt trời cam/);
	assert.match(two.description, /tông kem/);
	assert.match(three.name, /xanh đậm/);
	assert.match(three.description, /gấu trúc/);
	assert.notEqual(two.name, three.name);
	assert.notEqual(two.description, three.description);
});

test("unrelated pages retain their Sanity copy", () => {
	for (const current of ["nui-va-may", "nui-va-may-1", "skt-t1", "skt-t1-2", "constructor"]) {
		assert.equal(getLegacySkinCopy({ ...fixture(2), slug: { current } }), undefined);
	}
});

test("changed artwork or edited Sanity name/details takes precedence", () => {
	const product = fixture(2);
	assert.equal(getLegacySkinCopy({ ...product, image: fixture(3).image }), undefined);
	assert.equal(getLegacySkinCopy({ ...product, image: product.image.slice(0, 1) }), undefined);
	assert.equal(getLegacySkinCopy({ ...product, name: "Tên mới" }), undefined);
	assert.equal(getLegacySkinCopy({ ...product, details: "Mô tả mới" }), undefined);
	assert.deepEqual(getLegacySkinCopy({ ...product, image: [...product.image].reverse() }), getLegacySkinCopy(product));
});
