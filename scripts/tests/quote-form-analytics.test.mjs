import assert from "node:assert/strict";
import test from "node:test";

process.env.NEXT_PUBLIC_ENABLE_UMAMI = "true";
process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID = "fixture-only";
const { createQuoteFormJourney } = await import("../../utils/quoteFormAnalytics.ts");
const { trackFormSubmit } = await import("../../utils/analytics.ts");

function fixture({ denied = false, gaThrows = false, noProviders = false } = {}) {
	const ga = [];
	const umami = [];
	const originals = new Map();
	const pathname = "/contact/form";
	for (const [key, value] of Object.entries({
		window: {
			location: { pathname, origin: "https://inutdesign.com", href: "https://inutdesign.com/contact/form?note=private-fixture" },
			...(!noProviders && {
				gtag: (...args) => { if (gaThrows) throw new Error("fixture failure"); ga.push(args); },
				umami: { track: (event, data) => umami.push(typeof event === "function"
					? event({ url: "/contact/form?note=private-fixture", referrer: "/other?note=private-fixture", title: "Quote" })
					: { name: event, data }) },
			}),
		},
		document: { title: "Quote", referrer: "https://inutdesign.com/?note=private-fixture" },
		localStorage: { getItem: () => JSON.stringify({ analytics_storage: denied ? "denied" : "granted" }) },
	})) {
		originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
		Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
	}
	return { ga, umami, restore: () => {
		for (const [key, value] of originals) {
			if (value) Object.defineProperty(globalThis, key, value);
			else delete globalThis[key];
		}
	} };
}

test("Quote starts once on interaction or invalid submit, and a fresh request can start again", () => {
	const f = fixture();
	try {
		const journey = createQuoteFormJourney();
		assert.equal(f.ga.length, 0);
		journey.start("moc-khoa-mica");
		journey.start("moc-khoa-mica");
		journey.validationErrors("moc-khoa-mica", { quantity: { type: "min" } });
		journey.reset();
		journey.validationErrors("sticker", { customerName: { type: "required" } });
		assert.deepEqual(f.ga.map(([, name]) => name), ["form_start", "form_validation_error", "form_start", "form_validation_error"]);
		assert.deepEqual(f.umami.map(({ name }) => name), f.ga.map(([, name]) => name));
		assert.equal(f.ga[0][2].product_name, "moc-khoa-mica");
		assert.equal(f.umami[0].data.productName, "moc-khoa-mica");
	} finally { f.restore(); }
});

test("Validation emits only allowlisted coarse labels and strips private/unrecognized content", () => {
	const f = fixture();
	try {
		const journey = createQuoteFormJourney();
		journey.validationErrors("private-fixture", {
			customerName: { type: "required", message: "private-fixture", ref: { value: "private-fixture" } },
			phone: { type: "validate", message: "private-fixture" },
			quantity: { type: "min" },
			urgentDate: { type: "private-fixture" },
			notes: { type: "required", message: "private-fixture" },
			unknown: { type: "required" },
		});
		journey.nativeInvalid("sticker", "quantity", { stepMismatch: true });
		journey.nativeInvalid("sticker", "email", { typeMismatch: true });
		journey.nativeInvalid("sticker", "notes", {});
		journey.manualConfirmationRequired("lighters-customize");
		const actual = f.ga.slice(1).map(([, name, params]) => [name, params.field, params.error_category]);
		assert.deepEqual(actual, [
			["form_validation_error", "contact_identity", "required"],
			["form_validation_error", "contact_phone", "invalid_format"],
			["form_validation_error", "quantity", "invalid_range"],
			["form_validation_error", "urgent_date", "other"],
			["form_validation_error", "quantity", "invalid_range"],
			["form_validation_error", "contact_email", "invalid_format"],
			["form_validation_error", "manual_lighter_confirmation", "confirmation_required"],
		]);
		assert.deepEqual(f.umami.slice(1).map(({ name, data }) => [name, data.field, data.error_category]), actual);
		assert.doesNotMatch(JSON.stringify([f.ga, f.umami]), /private-fixture/);
	} finally { f.restore(); }
});

test("Failed submits emit category only; existing successful form_submit contract is unchanged", () => {
	const f = fixture();
	try {
		const journey = createQuoteFormJourney();
		journey.start("moc-khoa-mica");
		journey.submitFailure("moc-khoa-mica", new TypeError("private-fixture"));
		journey.submitFailure("moc-khoa-mica", { data: "private-fixture" });
		trackFormSubmit("quote_request", "moc-khoa-mica");
		assert.deepEqual(f.ga.map(([, name]) => name), ["form_start", "form_submit_error", "form_submit_error", "form_submit"]);
		assert.deepEqual(f.umami.map(({ name }) => name), f.ga.map(([, name]) => name));
		assert.deepEqual(f.ga.slice(1, 3).map(([, , params]) => params.error_category), ["network_or_transport", "request_failed"]);
		assert.deepEqual(f.ga[3][2], { form_type: "quote_request", product_name: "moc-khoa-mica" });
		assert.deepEqual(f.umami[3].data, { formType: "quote_request", productName: "moc-khoa-mica" });
		assert.doesNotMatch(JSON.stringify([f.ga, f.umami]), /private-fixture/);
	} finally { f.restore(); }
});

test("Denied consent, missing collectors and one collector throwing are safely handled", () => {
	for (const options of [{ denied: true }, { noProviders: true }, { gaThrows: true }]) {
		const f = fixture(options);
		try {
			const journey = createQuoteFormJourney();
			assert.doesNotThrow(() => journey.start("sticker"));
			assert.doesNotThrow(() => journey.submitFailure("sticker", new Error("private-fixture")));
			assert.equal(f.ga.length, 0);
			assert.equal(f.umami.length, options.gaThrows ? 2 : 0);
		} finally { f.restore(); }
	}
});

test("Late collectors receive exactly one start before diagnostics; the first product context stays consistent", () => {
	for (const lateProvider of ["ga", "umami"]) {
		const f = fixture();
		try {
			const journey = createQuoteFormJourney();
			const ga = window.gtag;
			const umami = window.umami;
			if (lateProvider === "ga") delete window.gtag;
			else delete window.umami;
			journey.start("moc-khoa-mica");
			journey.start("sticker");
			if (lateProvider === "ga") window.gtag = ga;
			else window.umami = umami;
			journey.validationErrors("sticker", { quantity: { type: "min" } });
			journey.start("sticker");
			assert.deepEqual(f.ga.map(([, name]) => name), ["form_start", "form_validation_error"]);
			assert.deepEqual(f.umami.map(({ name }) => name), ["form_start", "form_validation_error"]);
			assert.equal(f.ga[0][2].product_name, "moc-khoa-mica");
			assert.equal(f.umami[0].data.productName, "moc-khoa-mica");
			assert.doesNotMatch(JSON.stringify([f.ga, f.umami]), /private-fixture/);
		} finally { f.restore(); }
	}
});

test("Denied consent does not consume a start; a later consent grant can start on the next attempt", () => {
	const f = fixture({ denied: true });
	try {
		const journey = createQuoteFormJourney();
		journey.start("sticker");
		journey.validationErrors("sticker", { quantity: { type: "min" } });
		assert.equal(f.ga.length, 0);
		assert.equal(f.umami.length, 0);
		localStorage.getItem = () => JSON.stringify({ analytics_storage: "granted" });
		journey.submitFailure("sticker", new TypeError("private-fixture"));
		journey.start("sticker");
		assert.deepEqual(f.ga.map(([, name]) => name), ["form_start", "form_submit_error"]);
		assert.deepEqual(f.umami.map(({ name }) => name), ["form_start", "form_submit_error"]);
		assert.doesNotMatch(JSON.stringify([f.ga, f.umami]), /private-fixture/);
	} finally { f.restore(); }
});

test("Throwing collector retries are bounded, diagnostics need a start, and the other collector continues", () => {
	const f = fixture();
	try {
		const journey = createQuoteFormJourney();
		const ga = window.gtag;
		let attempts = 0;
		window.gtag = (...args) => { attempts++; throw new Error("private-fixture"); };
		for (let i = 0; i < 5; i++) journey.start("sticker");
		assert.equal(attempts, 3);
		window.gtag = ga;
		journey.validationErrors("sticker", { quantity: { type: "min" } });
		assert.equal(f.ga.length, 0);
		assert.deepEqual(f.umami.map(({ name }) => name), ["form_start", "form_validation_error"]);
		journey.reset();
		journey.start("sticker");
		assert.deepEqual(f.ga.map(([, name]) => name), ["form_start"]);
		assert.deepEqual(f.umami.map(({ name }) => name), ["form_start", "form_validation_error", "form_start"]);
	} finally { f.restore(); }
});

test("Collectors available only when the successful submit returns start before the legacy conversion", () => {
	const f = fixture();
	try {
		const journey = createQuoteFormJourney();
		const ga = window.gtag;
		const umami = window.umami;
		delete window.gtag;
		delete window.umami;
		journey.start("moc-khoa-mica");
		window.gtag = ga;
		window.umami = umami;
		// Matches the component's last start attempt just before the existing success conversion.
		journey.start("moc-khoa-mica");
		trackFormSubmit("quote_request", "moc-khoa-mica");
		assert.deepEqual(f.ga.map(([, name]) => name), ["form_start", "form_submit"]);
		assert.deepEqual(f.umami.map(({ name }) => name), ["form_start", "form_submit"]);
	} finally { f.restore(); }
});
