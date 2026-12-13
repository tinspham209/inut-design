/* eslint-disable camelcase */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { register } from "node:module";
import test from "node:test";
import { pathToFileURL } from "node:url";

register("./scripts/typescript-loader.mjs", pathToFileURL("./"));

process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ||= "testproject";
process.env.NEXT_PUBLIC_SANITY_DATASET ||= "test";
process.env.NEXT_PUBLIC_ENABLE_UMAMI = "true";
process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID = "test-umami-site";

function installAnalyticsEnvironment({ gtagImpl, umamiImpl } = {}) {
	const gaCalls = [];
	const umamiCalls = [];
	const storage = () => {
		const values = new Map();
		return {
			getItem: (key) => values.get(key) ?? null,
			setItem: (key, value) => values.set(key, String(value)),
			removeItem: (key) => values.delete(key),
		};
	};

	globalThis.localStorage = storage();
	globalThis.sessionStorage = storage();
	globalThis.document = {
		referrer: "https://inutdesign.com/san-pham/lighters",
		title: "Đặt hàng Bật lửa",
	};
	globalThis.window = {
		location: {
			pathname: "/checkout/lighters",
			href: "https://inutdesign.com/checkout/lighters",
		},
		gtag: gtagImpl ?? ((...args) => gaCalls.push(args)),
		umami: {
			track: umamiImpl ?? ((...args) => umamiCalls.push(args)),
			identify: () => undefined,
		},
	};

	return { gaCalls, umamiCalls };
}

test("trackAbandonedCheckout and trackUmamiAbandonedCheckout emit only event name and line-item count", async () => {
	const { gaCalls, umamiCalls } = installAnalyticsEnvironment();
	const { trackAbandonedCheckout } = await import("../../utils/analytics.ts");
	const { trackUmamiAbandonedCheckout } = await import("../../utils/umamiAnalytics.ts");

	const markerPhone = "0900000123";
	const markerAddress = "MARKER-ADDR-123-TEST";
	const markerProduct = "MARKER-PRODUCT-NAME";

	// Pass extra runtime args to prove runtime boundary ignores PII/items even if called untyped
	trackAbandonedCheckout(2, markerPhone, [{ name: markerProduct, quantity: 3 }], markerAddress);
	trackUmamiAbandonedCheckout(4, markerPhone, [{ name: markerProduct, quantity: 1 }], markerAddress);

	assert.equal(gaCalls.length, 1);
	assert.deepEqual(gaCalls[0], ["event", "abandoned_checkout", { item_count: 2 }]);
	assert.deepEqual(Object.keys(gaCalls[0][2]), ["item_count"]);

	assert.equal(umamiCalls.length, 2);
	assert.deepEqual(umamiCalls[0], ["abandoned_checkout", { itemCount: 2 }]);
	assert.deepEqual(Object.keys(umamiCalls[0][1]), ["itemCount"]);
	assert.deepEqual(umamiCalls[1], ["abandoned_checkout", { itemCount: 4 }]);
	assert.deepEqual(Object.keys(umamiCalls[1][1]), ["itemCount"]);

	const serializedPayloads = JSON.stringify({ gaCalls, umamiCalls });
	assert.equal(serializedPayloads.includes(markerPhone), false);
	assert.equal(serializedPayloads.includes(markerAddress), false);
	assert.equal(serializedPayloads.includes(markerProduct), false);

	// Invalid / negative values normalize to safe non-negative integer
	trackAbandonedCheckout(-3);
	trackUmamiAbandonedCheckout(Number.NaN);
	assert.deepEqual(gaCalls[1], ["event", "abandoned_checkout", { item_count: 0 }]);
	assert.deepEqual(umamiCalls[2], ["abandoned_checkout", { itemCount: 0 }]);
});

test("trackAbandonedCheckout isolates synchronous gtag/umami errors so callers are never blocked", async () => {
	const { umamiCalls } = installAnalyticsEnvironment({
		gtagImpl: () => {
			throw new Error("GA_BLOCKED_SYNCHRONOUSLY");
		},
	});
	const { trackAbandonedCheckout } = await import("../../utils/analytics.ts");

	assert.doesNotThrow(() => trackAbandonedCheckout(3));
	assert.equal(umamiCalls.length, 1);
	assert.deepEqual(umamiCalls[0], ["abandoned_checkout", { itemCount: 3 }]);

	installAnalyticsEnvironment({
		gtagImpl: () => {
			throw new Error("GA_BLOCKED_SYNCHRONOUSLY");
		},
		umamiImpl: () => {
			throw new Error("UMAMI_BLOCKED_SYNCHRONOUSLY");
		},
	});
	assert.doesNotThrow(() => trackAbandonedCheckout(1));
});

test("formatAbandonedCheckoutMessage preserves phone, optional address, items, total and timestamp", async () => {
	const { formatAbandonedCheckoutMessage } = await import(
		"../../utils/telegram/formatAbandonedCheckoutMessage.ts"
	);

	const withAddress = formatAbandonedCheckoutMessage({
		customerPhone: "0900000123",
		deliveryAddress: "123 Đường Marker, Đà Nẵng",
		orderItems: [
			{
				productId: "prod-1",
				productName: "Bật lửa Marker A",
				lighterTypeName: "Cricket",
				quantity: 2,
				unitPrice: 37000,
				subtotal: 74000,
			},
		],
		totalAmount: 74000,
		abandonedAt: "2026-12-13T14:00:00.000Z",
		pagePath: "/checkout/lighters",
	});

	assert.match(withAddress, /0900000123/);
	assert.match(withAddress, /123 Đường Marker, Đà Nẵng/);
	assert.match(withAddress, /Bật lửa Marker A/);
	assert.match(withAddress, /74\.000₫/);

	const withoutAddress = formatAbandonedCheckoutMessage({
		customerPhone: "0900000123",
		deliveryAddress: undefined,
		orderItems: [
			{
				productId: "prod-1",
				productName: "Bật lửa Marker A",
				quantity: 1,
				unitPrice: 37000,
				subtotal: 37000,
			},
		],
		totalAmount: 37000,
		abandonedAt: "2026-12-13T14:00:00.000Z",
		pagePath: "/checkout/lighters",
	});

	assert.match(withoutAddress, /0900000123/);
	assert.match(withoutAddress, /N\/A/);
});

test("POST /api/telegram/send-abandoned-checkout-notification forwards phone and optional address via mocked transport", async () => {
	const prevBotToken = process.env.TELEGRAM_BOT_TOKEN;
	const prevChatId = process.env.TELEGRAM_CHAT_ID;
	const prevOrigin = process.env.NEXT_PUBLIC_SITE_URL;
	const prevFetch = globalThis.fetch;

	process.env.TELEGRAM_BOT_TOKEN = ["123456789", "A".repeat(35)].join(":");
	process.env.TELEGRAM_CHAT_ID = "-1001234567890";
	process.env.NEXT_PUBLIC_SITE_URL = "https://inutdesign.com";

	const telegramRequests = [];
	globalThis.fetch = async (url, init) => {
		telegramRequests.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
		return new Response(JSON.stringify({ ok: true, result: { message_id: 4242 } }), {
			status: 200,
			headers: { "content-type": "application/json" },
		});
	};

	try {
		const { default: handler } = await import(
			"../../pages/api/telegram/send-abandoned-checkout-notification.ts"
		);

		const createMockRes = () => {
			const headers = new Map();
			const result = { statusCode: 200, body: null };
			const res = {
				setHeader: (k, v) => headers.set(k, v),
				status: (code) => {
					result.statusCode = code;
					return res;
				},
				json: (payload) => {
					result.body = payload;
					return res;
				},
			};
			return { res, result };
		};

		const reqWithAddress = {
			method: "POST",
			headers: {
				origin: "https://inutdesign.com",
				"content-type": "application/json",
				"x-forwarded-for": "198.51.100.11",
			},
			body: {
				customerPhone: "0900000123",
				deliveryAddress: "456 Đường Thử Nghiệm, Q.1",
				orderItems: [
					{
						productId: "prod-1",
						productName: "Bật lửa Test",
						lighterTypeName: "BIC",
						quantity: 3,
						unitPrice: 30000,
						subtotal: 90000,
					},
				],
				totalAmount: 90000,
				abandonedAt: "2026-12-13T14:05:00.000Z",
				pagePath: "/checkout/lighters",
			},
		};
		const { res: res1, result: out1 } = createMockRes();
		await handler(reqWithAddress, res1);
		assert.equal(out1.statusCode, 200);
		assert.deepEqual(out1.body, { success: true, messageId: 4242 });

		const reqWithoutAddress = {
			...reqWithAddress,
			headers: {
				...reqWithAddress.headers,
				"x-forwarded-for": "198.51.100.12",
			},
			body: {
				...reqWithAddress.body,
				deliveryAddress: undefined,
			},
		};
		const { res: res2, result: out2 } = createMockRes();
		await handler(reqWithoutAddress, res2);
		assert.equal(out2.statusCode, 200);
		assert.deepEqual(out2.body, { success: true, messageId: 4242 });

		assert.equal(telegramRequests.length, 2);
		assert.match(telegramRequests[0].body.text, /0900000123/);
		assert.match(telegramRequests[0].body.text, /456 Đường Thử Nghiệm, Q\.1/);
		assert.match(telegramRequests[1].body.text, /0900000123/);
		assert.match(telegramRequests[1].body.text, /N\/A/);
	} finally {
		globalThis.fetch = prevFetch;
		if (prevBotToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
		else process.env.TELEGRAM_BOT_TOKEN = prevBotToken;
		if (prevChatId === undefined) delete process.env.TELEGRAM_CHAT_ID;
		else process.env.TELEGRAM_CHAT_ID = prevChatId;
		if (prevOrigin === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
		else process.env.NEXT_PUBLIC_SITE_URL = prevOrigin;
	}
});

test("pages/checkout/lighters.tsx separates analytics count from Telegram payload and isolates errors", async () => {
	const checkoutSource = await readFile(
		new URL("../../pages/checkout/lighters.tsx", import.meta.url),
		"utf8",
	);
	const hookSource = await readFile(
		new URL("../../hooks/useTelegramAbandonedCheckoutNotification.ts", import.meta.url),
		"utf8",
	);

	assert.match(checkoutSource, /trackAbandonedCheckout\(items\.length\)/);
	assert.doesNotMatch(
		checkoutSource,
		/trackAbandonedCheckout\([^)]*(?:customerPhone|deliveryAddress|payload)/,
	);
	assert.match(checkoutSource, /try\s*\{\s*trackAbandonedCheckout\(items\.length\);\s*\}\s*catch/);
	assert.match(checkoutSource, /sendNotificationKeepAlive\(payload\)/);
	assert.match(checkoutSource, /sendAbandonedCheckoutNotification\(payload\)/);
	assert.match(hookSource, /keepalive:\s*true/);
	assert.match(hookSource, /\/telegram\/send-abandoned-checkout-notification/);
});
