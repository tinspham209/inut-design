import assert from "node:assert/strict";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";

register("./scripts/typescript-loader.mjs", pathToFileURL("./"));
const {
	calculateUnitPrice,
	calculateItemTotal,
	calculateCartTotal,
	calculateCartItemCount,
	calculatePriceBreakdown,
	formatPrice,
	formatPriceTier,
	getPriceTierOptions,
} = await import("../../utils/priceCalculator.ts");

const sortedTiers = [
	{ quantity: 1, price: 37000 },
	{ quantity: 5, price: 35000 },
	{ quantity: 10, price: 32000 },
];

test("calculateUnitPrice guards empty tiers, non-positive, and non-finite quantities", () => {
	assert.equal(calculateUnitPrice([], 1), 0);
	assert.equal(calculateUnitPrice(null, 1), 0);
	assert.equal(calculateUnitPrice(sortedTiers, 0), 0);
	assert.equal(calculateUnitPrice(sortedTiers, -5), 0);
	assert.equal(calculateUnitPrice(sortedTiers, Number.NaN), 0);
	assert.equal(calculateUnitPrice(sortedTiers, Number.POSITIVE_INFINITY), 0);
	assert.equal(calculateUnitPrice(sortedTiers, Number.NEGATIVE_INFINITY), 0);
});

test("calculateUnitPrice selects highest applicable tier for sorted, unsorted, and below-min quantities", () => {
	assert.equal(calculateUnitPrice(sortedTiers, 1), 37000);
	assert.equal(calculateUnitPrice(sortedTiers, 4), 37000);
	assert.equal(calculateUnitPrice(sortedTiers, 5), 35000);
	assert.equal(calculateUnitPrice(sortedTiers, 7), 35000);
	assert.equal(calculateUnitPrice(sortedTiers, 10), 32000);
	assert.equal(calculateUnitPrice(sortedTiers, 25), 32000);

	const unsortedTiers = [
		{ quantity: 10, price: 32000 },
		{ quantity: 1, price: 37000 },
		{ quantity: 5, price: 35000 },
	];
	assert.equal(calculateUnitPrice(unsortedTiers, 7), 35000);
	assert.deepEqual(
		unsortedTiers.map((t) => t.quantity),
		[10, 1, 5],
	);

	const highMinTiers = [
		{ quantity: 10, price: 25000 },
		{ quantity: 3, price: 30000 },
	];
	assert.equal(calculateUnitPrice(highMinTiers, 2), 30000);
});

test("calculateItemTotal calculates product and guards negative or non-finite inputs", () => {
	assert.equal(calculateItemTotal(35000, 5), 175000);
	assert.equal(calculateItemTotal(0, 5), 0);
	assert.equal(calculateItemTotal(35000, 0), 0);
	assert.equal(calculateItemTotal(-1000, 2), 0);
	assert.equal(calculateItemTotal(1000, -2), 0);
	assert.equal(calculateItemTotal(Number.NaN, 2), 0);
	assert.equal(calculateItemTotal(1000, Number.NaN), 0);
	assert.equal(calculateItemTotal(Number.POSITIVE_INFINITY, 2), 0);
	assert.equal(calculateItemTotal(1000, Number.POSITIVE_INFINITY), 0);
	assert.equal(calculateItemTotal(Number.NEGATIVE_INFINITY, 2), 0);
});

test("calculateCartTotal and calculateCartItemCount sum empty and populated carts", () => {
	assert.equal(calculateCartTotal([]), 0);
	assert.equal(calculateCartTotal([{ subtotal: 37000 }, { subtotal: 175000 }]), 212000);

	assert.equal(calculateCartItemCount([]), 0);
	assert.equal(calculateCartItemCount([{ quantity: 1 }, { quantity: 5 }]), 6);
});

test("calculatePriceBreakdown applies defaults, adjustments, and clamps finalAmount at zero", () => {
	assert.deepEqual(calculatePriceBreakdown(100000), {
		subtotal: 100000,
		shippingFee: 0,
		discount: 0,
		finalAmount: 100000,
	});
	assert.deepEqual(calculatePriceBreakdown(100000, 18000, 10000), {
		subtotal: 100000,
		shippingFee: 18000,
		discount: 10000,
		finalAmount: 108000,
	});
	assert.deepEqual(calculatePriceBreakdown(10000, 0, 50000), {
		subtotal: 10000,
		shippingFee: 0,
		discount: 50000,
		finalAmount: 0,
	});
});

test("formatPrice and formatPriceTier format VND currency and singular/plural labels", () => {
	assert.equal(formatPrice(0), "0₫");
	assert.equal(formatPrice(37000), "37.000₫");
	assert.equal(formatPrice(1250000), "1.250.000₫");

	assert.equal(formatPriceTier({ quantity: 1, price: 37000 }), "1pc - 37.000₫");
	assert.equal(formatPriceTier({ quantity: 5, price: 35000 }), "5pcs - 35.000₫");
});

test("getPriceTierOptions returns ascending options without mutating input array", () => {
	const unsorted = [
		{ quantity: 10, price: 32000 },
		{ quantity: 1, price: 37000 },
		{ quantity: 5, price: 35000 },
	];
	const options = getPriceTierOptions(unsorted);
	assert.deepEqual(options, [
		{ quantity: 1, price: 37000, label: "1pc - 37.000₫" },
		{ quantity: 5, price: 35000, label: "5pcs - 35.000₫" },
		{ quantity: 10, price: 32000, label: "10pcs - 32.000₫" },
	]);
	assert.deepEqual(
		unsorted.map((t) => t.quantity),
		[10, 1, 5],
	);
});
