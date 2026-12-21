/* eslint-disable camelcase -- External analytics field names are provider contracts. */
import assert from "node:assert/strict";
import test from "node:test";

// All collector calls are captured by in-memory sinks; no network or real order.
process.env.NEXT_PUBLIC_ENABLE_UMAMI = "true";
process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID = "fixture-only";

const { trackCreativa, trackCreativaPage } = await import("../../utils/creativa/analytics.ts");
const { analyticsPayload, dispatchCreativaPurchase } = await import("../../utils/creativa/purchase.ts");

function browserFixture(consent = "granted") {
	const ga4 = [];
	const umami = [];
	const session = new Map();
	const originals = new Map();
	const pathname = "/skin/skin-laptop/fixture";
	for (const [key, value] of Object.entries({
		window: {
			location: { pathname, href: `https://inutdesign.com${pathname}?private=fixture#fragment` },
			gtag: (...args) => ga4.push(args),
			umami: { track: (...args) => umami.push(args) },
		},
		document: { title: "Skin test", referrer: "https://inutdesign.com/skin?private=fixture" },
		localStorage: { getItem: () => JSON.stringify({ analytics_storage: consent }) },
		sessionStorage: {
			getItem: (key) => session.get(key) ?? null,
			setItem: (key, value) => session.set(key, value),
		},
	})) {
		originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
		Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
	}
	return {
		ga4,
		umami,
		restore: () => {
			for (const [key, descriptor] of originals) {
				if (descriptor) Object.defineProperty(globalThis, key, descriptor);
				else delete globalThis[key];
			}
		},
	};
}

const transactionId = "f".repeat(64);
const lineKey = "a".repeat(32);
const order = {
	merchandiseTotal: 200000,
	shippingFee: 30000,
	discount: 0,
	finalAmount: 230000,
	customer: { name: "fixture not for telemetry" },
	lines: [{
		lineKey,
		productId: "product-1",
		productName: "Fixture skin",
		productType: "skin-laptop",
		selection: { modelId: "model-1", coverageId: "coverage-1", coverageCode: "top" },
		quantity: 2,
		unitPrice: 100000,
		subtotal: 200000,
	}],
};

test("Skin model and coverage events use identical storefront on GA4 and Umami", () => {
	const fixture = browserFixture();
	try {
		trackCreativa("product_option_change", {
			product_id: "product-1", model_id: "model-1", action: "model",
			storefront: "creativa", customer_phone: "fixture",
		});
		trackCreativa("product_option_change", { product_id: "product-1", coverage_id: "coverage-1", action: "coverage" });
		assert.equal(fixture.ga4.length, 2);
		assert.equal(fixture.umami.length, 2);
		for (const [index, action] of ["model", "coverage"].entries()) {
			const [kind, event, ga] = fixture.ga4[index];
			const [umamiEvent, u] = fixture.umami[index];
			assert.equal(kind, "event");
			assert.equal(event, "product_option_change");
			assert.equal(umamiEvent, event);
			assert.equal(ga.storefront, "skin");
			assert.equal(u.storefront, "skin");
			assert.equal(ga.action, action);
			assert.equal(u.action, action);
			assert.equal(ga.currency, "VND");
			assert.equal(u.currency, "VND");
			assert.equal(ga.customer_phone, undefined);
			assert.equal(u.customer_phone, undefined);
			assert.doesNotMatch(ga.page_location, /private=|#fragment/);
		}
	} finally {
		fixture.restore();
	}
});

test("Skin page_view sends GA4 storefront without adding a duplicate Umami pageview", () => {
	const fixture = browserFixture();
	try {
		trackCreativaPage("/skin/skin-laptop/fixture?private=fixture");
		assert.equal(fixture.ga4.length, 1);
		assert.equal(fixture.umami.length, 0);
		assert.equal(fixture.ga4[0][1], "page_view");
		assert.equal(fixture.ga4[0][2].storefront, "skin");
		assert.equal(fixture.ga4[0][2].page_path, "/skin/skin-laptop/fixture");
	} finally {
		fixture.restore();
	}
});

test("Skin purchase and line events retain their payload contract and deduplicate", () => {
	const fixture = browserFixture();
	try {
		const ga = analyticsPayload(order, transactionId, "ga4", "purchase");
		const u = analyticsPayload(order, transactionId, "umami", "purchase");
		const line = analyticsPayload(order, transactionId, "umami", `purchase_item.${lineKey}`);
		for (const payload of [ga, u, line]) {
			assert.equal(payload.data.storefront, "skin");
			assert.equal(payload.data.currency, "VND");
			assert.equal(payload.data.transaction_id, transactionId);
			assert.equal(payload.data.order_state, "placed");
			assert.equal(payload.data.customer, undefined);
		}
		assert.equal(ga.data.value, 200000);
		assert.equal(ga.items[0].quantity, 2);
		assert.equal(u.data.final_amount, 230000);
		assert.equal(line.data.subtotal, 200000);
		const result = { created: true, order, analyticsTransactionId: transactionId };
		dispatchCreativaPurchase(result);
		dispatchCreativaPurchase(result);
		assert.equal(fixture.ga4.length, 1);
		assert.deepEqual(fixture.umami.map(([event]) => event), ["purchase", "purchase_item"]);
		assert.equal(fixture.ga4[0][2].storefront, "skin");
		assert.ok(fixture.umami.every(([, data]) => data.storefront === "skin"));
	} finally {
		fixture.restore();
	}
});

test("Denied consent still suppresses Skin emitters", () => {
	const fixture = browserFixture("denied");
	try {
		trackCreativa("product_option_change", { action: "model" });
		trackCreativaPage("/skin");
		dispatchCreativaPurchase({ created: true, order, analyticsTransactionId: "e".repeat(64) });
		assert.equal(fixture.ga4.length, 0);
		assert.equal(fixture.umami.length, 0);
	} finally {
		fixture.restore();
	}
});
