import assert from "node:assert/strict";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { createRuntimeApiHarness } from "../migration/runtime-api-harness.mjs";

register("./scripts/typescript-loader.mjs", pathToFileURL("./"));
const { dispatchPersistedLighterOrderNotification } = await import(
	"../../utils/telegram/lighter-order.server.ts"
);
const { default: retiredHandler } = await import(
	"../../pages/api/telegram/send-order-notification.ts"
);

const order = {
	_id: "lighter-order-test",
	_type: "ordersLighter",
	orderNumber: "LIGHTER-TEST",
	orderDate: "2026-11-30T12:51:02.000Z",
	status: "pending",
	orderItems: [
		{
			_key: "product-1-type-1",
			product: { _ref: "product-1", _type: "reference" },
			productName: "Bật lửa In chrome bóng - mẫu demon bốn",
			lighterType: { _ref: "type-1", _type: "reference" },
			lighterTypeName: "Cricket Chrome Bóng size Pocket",
			quantity: 1,
			unitPrice: 37000,
			subtotal: 37000,
		},
	],
	customerName: "ĐOÀN MẠNH LONG",
	customerPhone: "0357277773",
	customerEmail: "customer@example.test",
	deliveryAddress: "đội 3 phú hoà trường phú quảng trị",
	totalAmount: 37000,
	shippingFee: 18000,
	discount: 0,
	finalAmount: 55000,
	paymentMethod: "cod",
	paymentStatus: "pending",
};

test("persisted lighter notification formats authoritative totals only", async () => {
	let sent;
	const telegram = {
		async sendMessage(chatId, text, options) {
			sent = { chatId, text, options };
			return { success: true, messageId: 123 };
		},
	};
	await dispatchPersistedLighterOrderNotification(order, {
		telegram,
		chatId: "-100123",
		maxRetries: 1,
		baseDelayMs: 0,
	});
	assert.equal(sent.chatId, "-100123");
	assert.match(sent.text, /Phí ship: 18\.000₫/);
	assert.match(sent.text, /Thành tiền: 55\.000₫/);
	assert.doesNotMatch(sent.text, /Thành tiền: 37\.000₫/);
});

test("browser order-notification relay is retired", () => {
	const sent = {
		status: 0,
		body: null,
		headers: new Map(),
	};
	const res = {
		setHeader(name, value) {
			sent.headers.set(name, value);
		},
		status(status) {
			sent.status = status;
			return this;
		},
		json(body) {
			sent.body = body;
			return body;
		},
	};
	retiredHandler({ method: "POST" }, res);
	assert.equal(sent.status, 410);
	assert.equal(sent.body.success, false);
	assert.match(sent.body.error, /persisted orders/i);
});

for (const platform of ["worker", "node"]) {
	test(`${platform} lighter API notifies only after a newly created persisted order`, async () => {
		const runtime = await createRuntimeApiHarness({ platform });
		try {
			const send = (replay) =>
				runtime.fetch(
					new Request("https://fixture.test/api/orders/lighters", {
						method: "POST",
						headers: {
							host: "fixture.test",
							origin: "https://fixture.test",
							"content-type": "application/json",
							"idempotency-key": "fixture-idempotency-key-123",
						},
						body: JSON.stringify({ fixture: "persisted-lighter-notification", replay }),
					}),
				);
			const created = await (await send(false)).json();
			assert.equal(created.status, 200);
			assert.equal(created.writes, 1);
			assert.equal(created.notifications, 1);
			const replayed = await (await send(true)).json();
			assert.equal(replayed.status, 200);
			assert.equal(replayed.writes, 1);
			assert.equal(replayed.notifications, 0);
		} finally {
			await runtime.dispose();
		}
	});
}
