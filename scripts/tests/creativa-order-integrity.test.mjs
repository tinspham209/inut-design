import assert from "node:assert/strict";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";

register("./scripts/typescript-loader.mjs", pathToFileURL("./"));
process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ||= "testproject";
process.env.NEXT_PUBLIC_SANITY_DATASET ||= "test";

const { quoteFromRecords } = await import("../../utils/creativa/quote.server.ts");
const {
	assertCreativaIntentFingerprint,
	assertCreativaQuoteMatches,
	QuoteChanged,
} = await import("../../utils/creativa/orders.server.ts");
const { parseCheckout, CreativaError } = await import("../../utils/creativa/contracts.ts");
const { formatNotification } = await import("../../utils/creativa/notifications.server.ts");

const image = (view) => ({
	_type: "image",
	_key: `image-${view}`,
	asset: { _type: "reference", _ref: `image-abc-100x100-jpg` },
	alt: `Image ${view}`,
	view,
});
const records = {
	products: [
		{
			_id: "skin-product-1",
			_type: "creativaSkinProduct",
			_rev: "product-revision",
			_createdAt: "2026-01-01T00:00:00.000Z",
			name: "Skin Fixture",
			slug: { current: "skin-fixture" },
			active: true,
			printAssetPath: "/creativa/print/fixture.pdf",
			images: [image("top"), image("bottom"), image("interior")],
		},
	],
	models: [
		{
			_type: "creativaMacbookModel",
			_rev: "model-revision",
			_id: "model-1",
			name: "MacBook Pro",
			code: { current: "mbp" },
			active: true,
			sortOrder: 1,
		},
	],
	coverages: [
		{
			_type: "creativaSkinCoverage",
			_rev: "coverage-revision",
			_id: "coverage-1",
			name: "Mặt trên",
			description: "Bảo vệ mặt trên",
			code: "top",
			active: true,
			sortOrder: 1,
			price: 125000,
		},
	],
	shipping: [
		{
			_id: "shipping-da-nang",
			_type: "creativaShippingSettings",
			name: "Đà Nẵng",
			slug: { current: "da-nang" },
			fee: 0,
		},
		{
			_id: "shipping-nationwide",
			_type: "creativaShippingSettings",
			name: "Toàn quốc",
			slug: { current: "toan-quoc" },
			fee: 30000,
		},
	],
	bank: [],
};
const lines = [
	{
		productType: "skin-laptop",
		productId: "skin-product-1",
		selection: { modelId: "model-1", coverageId: "coverage-1" },
		quantity: 2,
	},
];

test("Creativa quote remains server-calculated and digest-bound", () => {
	const evaluation = quoteFromRecords(
		{ lines, address: "Quảng Trị", paymentMethod: "cod" },
		records,
	);
	assert.equal(evaluation.quote.merchandiseTotal, 250000);
	assert.equal(evaluation.quote.shippingFee, 30000);
	assert.equal(evaluation.quote.finalAmount, 280000);
	assert.match(evaluation.quote.digest, /^[a-f0-9]{64}$/);
	const request = parseCheckout({
		lines,
		customer: { name: "Customer", phone: "0901234567", address: "Quảng Trị" },
		paymentMethod: "cod",
		reviewedQuote: evaluation.quote,
	});
	assert.doesNotThrow(() => assertCreativaQuoteMatches(request, evaluation.quote));
	assert.throws(
		() =>
			assertCreativaQuoteMatches(
				{
					...request,
					reviewedQuote: { ...request.reviewedQuote, shippingFee: 0 },
				},
				evaluation.quote,
			),
		(error) => error instanceof QuoteChanged && error.code === "QUOTE_CHANGED",
	);
});

test("Creativa idempotency capability stays bound to one semantic input", () => {
	assert.doesNotThrow(() =>
		assertCreativaIntentFingerprint({ fingerprint: "fingerprint-a" }, "fingerprint-a"),
	);
	assert.throws(
		() => assertCreativaIntentFingerprint({ fingerprint: "fingerprint-a" }, "fingerprint-b"),
		(error) => error instanceof CreativaError && error.code === "INTENT_CONFLICT",
	);
});

test("Creativa notification formats only the persisted order breakdown", () => {
	const { quote, lines: storedLines } = quoteFromRecords(
		{ lines, address: "Quảng Trị", paymentMethod: "cod" },
		records,
	);
	const text = formatNotification({
		_id: "creativa.order.fixture",
		_type: "creativaOrder",
		_rev: "fixture",
		publicId: "Test_123",
		orderDate: "2026-11-30T12:00:00.000Z",
		status: "pending",
		paymentStatus: "pending",
		paymentMethod: "cod",
		customer: { name: "Customer", phone: "0901234567", address: "Quảng Trị" },
		lines: storedLines,
		currency: "VND",
		merchandiseTotal: quote.merchandiseTotal,
		shippingFee: quote.shippingFee,
		discount: quote.discount,
		finalAmount: quote.finalAmount,
		shipping: quote.shipping,
		bank: null,
		notifications: [],
	});
	assert.match(text, /Phí ship \(Toàn quốc\): 30\.000₫/);
	assert.match(text, /Thành tiền: 280\.000₫/);
	assert.doesNotMatch(text, /Thành tiền: 250\.000₫/);
});
