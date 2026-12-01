import assert from "node:assert/strict";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";

register("./scripts/typescript-loader.mjs", pathToFileURL("./"));
const {
	authoritativeLighterOrder,
	LighterOrderError,
	parseLighterOrderInput,
	semanticLighterOrderInput,
} = await import("../../utils/lighterOrder.ts");
process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ||= "testproject";
process.env.NEXT_PUBLIC_SANITY_DATASET ||= "test";
const { createLighterOrderWithClient } = await import("../../api-client/sanity-server.ts");

const baseRequest = {
	orderItems: [
		{
			_key: "product-1-type-1",
			product: { _ref: "product-1", _type: "reference" },
			lighterType: { _ref: "type-1", _type: "reference" },
			quantity: 1,
		},
	],
	customerName: "Đoàn Mạnh Long",
	customerPhone: "0357277773",
	customerEmail: "customer@example.test",
	deliveryAddress: "đội 3 phú hoà trường phú quảng trị",
	shippingCode: "toan-quoc",
	notes: "Giao giờ hành chính",
	paymentMethod: "cod",
};
const records = {
	products: [{ _id: "product-1", name: "Bật lửa In chrome bóng - mẫu demon bốn", lighterTypeId: "type-1" }],
	types: [
		{
			_id: "type-1",
			name: "Cricket Chrome Bóng size Pocket",
			priceTiers: [
				{ quantity: 1, price: 37000 },
				{ quantity: 10, price: 35000 },
			],
		},
	],
	shipping: [
		{ _id: "fee-da-nang", name: "Đà Nẵng", slug: "da-nang", fee: 0 },
		{ _id: "fee-nationwide", name: "Toàn quốc", slug: "toan-quoc", fee: 18000 },
	],
};

const expectError = (run, code) => {
	assert.throws(run, (error) => error instanceof LighterOrderError && error.code === code);
};

test("lighter input rejects server-owned, unknown, empty and duplicate fields", () => {
	expectError(() => parseLighterOrderInput({ ...baseRequest, totalAmount: 37000 }), "INVALID_INPUT");
	expectError(() => parseLighterOrderInput({ ...baseRequest, status: "completed" }), "INVALID_INPUT");
	expectError(() => parseLighterOrderInput({ ...baseRequest, orderItems: [] }), "EMPTY_CART");
	expectError(
		() =>
			parseLighterOrderInput({
				...baseRequest,
				orderItems: [
					baseRequest.orderItems[0],
					{ ...baseRequest.orderItems[0], _key: "another-key" },
				],
			}),
		"DUPLICATE_ITEM",
	);
});

test("lighter input validates address, ids, quantity and non-monetary design fields", () => {
	expectError(() => parseLighterOrderInput({ ...baseRequest, deliveryAddress: " " }), "INVALID_INPUT");
	expectError(
		() =>
			parseLighterOrderInput({
				...baseRequest,
				orderItems: [{ ...baseRequest.orderItems[0], quantity: 0 }],
			}),
		"INVALID_INPUT",
	);
	expectError(
		() =>
			parseLighterOrderInput({
				...baseRequest,
				orderItems: [
					{
						...baseRequest.orderItems[0],
						product: { _ref: "drafts.product-1", _type: "reference" },
					},
				],
			}),
		"INVALID_INPUT",
	);
	expectError(
		() =>
			parseLighterOrderInput({
				...baseRequest,
				orderItems: [
					{
						...baseRequest.orderItems[0],
						designPreview: { previewUrl: "javascript:alert(1)", rot: 0, scale: 1, x: 0, y: 0 },
					},
				],
			}),
		"INVALID_INPUT",
	);
});

test("server pricing reproduces the affected order with nationwide shipping", () => {
	const parsed = parseLighterOrderInput(baseRequest);
	const order = authoritativeLighterOrder(parsed, records);
	assert.equal(order.orderItems[0].unitPrice, 37000);
	assert.equal(order.orderItems[0].subtotal, 37000);
	assert.equal(order.totalAmount, 37000);
	assert.equal(order.shippingFee, 18000);
	assert.equal(order.finalAmount, 55000);
	assert.equal(order.status, "pending");
	assert.equal(order.paymentStatus, "pending");
});

test("server pricing rejects unavailable refs, invalid tiers, shipping mismatch and overflow", () => {
	const parsed = parseLighterOrderInput(baseRequest);
	expectError(
		() => authoritativeLighterOrder(parsed, { ...records, products: [] }),
		"ITEM_UNAVAILABLE",
	);
	expectError(
		() =>
			authoritativeLighterOrder(
				parsed,
				{ ...records, types: [{ ...records.types[0], priceTiers: [] }] },
			),
		"CONFIGURATION_ERROR",
	);
	expectError(
		() =>
			authoritativeLighterOrder(
				{ ...parsed, shippingCode: "da-nang" },
				records,
			),
		"SHIPPING_UNAVAILABLE",
	);
	expectError(
		() =>
			authoritativeLighterOrder(
				{ ...parsed, orderItems: [{ ...parsed.orderItems[0], quantity: 9999 }] },
				{
					...records,
					types: [{ ...records.types[0], priceTiers: [{ quantity: 1, price: Number.MAX_SAFE_INTEGER }] }],
				},
			),
		"INVALID_PRICE",
	);
});

test("semantic input ignores order and catches changed replay input", () => {
	const parsed = parseLighterOrderInput(baseRequest);
	const stored = authoritativeLighterOrder(parsed, records);
	const order = {
		...stored,
		_type: "ordersLighter",
		_id: "lighter-order-test",
		orderNumber: "LIGHTER-TEST",
		orderDate: "2026-11-30T00:00:00.000Z",
	};
	assert.equal(semanticLighterOrderInput(parsed), semanticLighterOrderInput(order));
	assert.notEqual(
		semanticLighterOrderInput(parsed),
		semanticLighterOrderInput({ ...parsed, deliveryAddress: "Khác địa chỉ" }),
	);
});

test("idempotent persistence creates once and rejects a changed replay", async () => {
	let stored;
	let fetches = 0;
	let mutations = 0;
	const client = {
		async getDocument(id) {
			return stored?._id === id ? stored : undefined;
		},
		async fetch() {
			fetches++;
			return records;
		},
		async mutate(payload) {
			mutations++;
			stored = payload[0]?.createIfNotExists;
			return { results: [{ operation: "create" }] };
		},
	};
	const first = await createLighterOrderWithClient(client, baseRequest, "fixture-key-123456");
	assert.equal(first.created, true);
	assert.equal(first.order.shippingFee, 18000);
	assert.equal(first.order.finalAmount, 55000);
	const replay = await createLighterOrderWithClient(client, baseRequest, "fixture-key-123456");
	assert.equal(replay.created, false);
	assert.equal(replay.order._id, first.order._id);
	assert.equal(fetches, 1);
	assert.equal(mutations, 1);
	await assert.rejects(
		createLighterOrderWithClient(
			client,
			{ ...baseRequest, deliveryAddress: "Hà Nội" },
			"fixture-key-123456",
		),
		(error) => error instanceof LighterOrderError && error.code === "IDEMPOTENCY_CONFLICT",
	);
	await assert.rejects(
		createLighterOrderWithClient(
			client,
			{ ...baseRequest, shippingCode: "da-nang" },
			"fixture-key-123456",
		),
		(error) => error instanceof LighterOrderError && error.code === "IDEMPOTENCY_CONFLICT",
	);
	assert.equal(mutations, 1);
});

test("lighter input rejects invalid phone, email, short address, shipping, payment, quantity bounds, and non-finite designPreview", () => {
	expectError(() => parseLighterOrderInput({ ...baseRequest, customerPhone: "03572777" }), "INVALID_PHONE");
	expectError(() => parseLighterOrderInput({ ...baseRequest, customerEmail: "not-an-email" }), "INVALID_EMAIL");
	expectError(() => parseLighterOrderInput({ ...baseRequest, deliveryAddress: "ab" }), "INVALID_ADDRESS");
	expectError(() => parseLighterOrderInput({ ...baseRequest, shippingCode: "express" }), "INVALID_SHIPPING");
	expectError(() => parseLighterOrderInput({ ...baseRequest, paymentMethod: "cash" }), "INVALID_PAYMENT");
	expectError(
		() =>
			parseLighterOrderInput({
				...baseRequest,
				orderItems: [{ ...baseRequest.orderItems[0], quantity: 10000 }],
			}),
		"INVALID_INPUT",
	);
	expectError(
		() =>
			parseLighterOrderInput({
				...baseRequest,
				orderItems: [{ ...baseRequest.orderItems[0], quantity: 1.5 }],
			}),
		"INVALID_INPUT",
	);
	expectError(
		() =>
			parseLighterOrderInput({
				...baseRequest,
				orderItems: [
					{
						...baseRequest.orderItems[0],
						designPreview: {
							previewUrl: "https://example.test/preview.png",
							rot: Number.NaN,
							scale: 1,
							x: 0,
							y: 0,
						},
					},
				],
			}),
		"INVALID_INPUT",
	);
	expectError(
		() =>
			parseLighterOrderInput({
				...baseRequest,
				orderItems: [
					{
						...baseRequest.orderItems[0],
						designPreview: {
							previewUrl: "https://example.test/preview.png",
							rot: 0,
							scale: Number.POSITIVE_INFINITY,
							x: 0,
							y: 0,
						},
					},
				],
			}),
		"INVALID_INPUT",
	);
});

test("server pricing handles multi-item tier crossings, Da Nang free shipping with bank transfer, mismatched type, and invalid tier config", () => {
	const multiRecords = {
		...records,
		products: [
			...records.products,
			{ _id: "product-2", name: "Bật lửa In nhám - mẫu hai", lighterTypeId: "type-2" },
		],
		types: [
			...records.types,
			{
				_id: "type-2",
				name: "Cricket Nhám",
				priceTiers: [
					{ quantity: 1, price: 40000 },
					{ quantity: 5, price: 36000 },
				],
			},
		],
	};

	const multiParsed = parseLighterOrderInput({
		...baseRequest,
		deliveryAddress: "123 Bạch Đằng, Hải Châu, Đà Nẵng",
		shippingCode: "da-nang",
		paymentMethod: "bank_transfer",
		orderItems: [
			{
				_key: "product-1-type-1",
				product: { _ref: "product-1", _type: "reference" },
				lighterType: { _ref: "type-1", _type: "reference" },
				quantity: 10,
			},
			{
				_key: "product-2-type-2",
				product: { _ref: "product-2", _type: "reference" },
				lighterType: { _ref: "type-2", _type: "reference" },
				quantity: 5,
			},
		],
	});
	const multiOrder = authoritativeLighterOrder(multiParsed, multiRecords);
	assert.equal(multiOrder.orderItems[0].unitPrice, 35000);
	assert.equal(multiOrder.orderItems[0].subtotal, 350000);
	assert.equal(multiOrder.orderItems[1].unitPrice, 36000);
	assert.equal(multiOrder.orderItems[1].subtotal, 180000);
	assert.equal(multiOrder.totalAmount, 530000);
	assert.equal(multiOrder.shippingFee, 0);
	assert.equal(multiOrder.finalAmount, 530000);
	assert.equal(multiOrder.paymentMethod, "bank_transfer");

	const parsed = parseLighterOrderInput(baseRequest);
	expectError(
		() =>
			authoritativeLighterOrder(parsed, {
				...multiRecords,
				products: [{ ...records.products[0], lighterTypeId: "type-2" }],
			}),
		"ITEM_UNAVAILABLE",
	);
	expectError(
		() =>
			authoritativeLighterOrder(parsed, {
				...records,
				types: [
					{
						...records.types[0],
						priceTiers: [
							{ quantity: 1, price: 37000 },
							{ quantity: 1, price: 35000 },
						],
					},
				],
			}),
		"CONFIGURATION_ERROR",
	);
	expectError(
		() =>
			authoritativeLighterOrder(parsed, {
				...records,
				types: [
					{
						...records.types[0],
						priceTiers: [{ quantity: 1, price: 37000.5 }],
					},
				],
			}),
		"CONFIGURATION_ERROR",
	);
});

test("semantic input is invariant to reversed orderItems ordering", () => {
	const itemA = {
		_key: "product-1-type-1",
		product: { _ref: "product-1", _type: "reference" },
		lighterType: { _ref: "type-1", _type: "reference" },
		quantity: 2,
	};
	const itemB = {
		_key: "product-2-type-2",
		product: { _ref: "product-2", _type: "reference" },
		lighterType: { _ref: "type-2", _type: "reference" },
		quantity: 5,
	};
	const forward = parseLighterOrderInput({ ...baseRequest, orderItems: [itemA, itemB] });
	const reversed = parseLighterOrderInput({ ...baseRequest, orderItems: [itemB, itemA] });
	assert.equal(semanticLighterOrderInput(forward), semanticLighterOrderInput(reversed));
});
