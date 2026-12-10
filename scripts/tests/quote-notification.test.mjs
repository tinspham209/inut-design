import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { createRuntimeApiHarness } from "../migration/runtime-api-harness.mjs";

register("./scripts/typescript-loader.mjs", pathToFileURL("./"));
process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ||= "testproject";
process.env.NEXT_PUBLIC_SANITY_DATASET ||= "test";

const { createQuoteRequestWithClient } = await import("../../api-client/sanity-server.ts");
const { QuoteRequestError } = await import("../../utils/quoteRequest.ts");
const { formatQuoteRequestMessage } = await import(
	"../../utils/telegram/formatQuoteRequestMessage.ts"
);
const { sanitizePublicQuoteRequest } = await import(
	"../../utils/telegram/commerce-delivery.server.ts"
);
const { dispatchPersistedQuoteNotification } = await import(
	"../../utils/telegram/quote-request.server.ts"
);

function createQuoteSanityClient() {
	const docs = new Map();
	let rev = 1;
	let failMutate = false;

	return {
		docs,
		setFailMutate(value) {
			failMutate = value;
		},
		async getDocument(id) {
			const doc = docs.get(id);
			return doc ? structuredClone(doc) : undefined;
		},
		async mutate(mutations) {
			if (failMutate) throw new Error("SANITY_UNAVAILABLE");
			const results = [];
			for (const mutation of mutations) {
				if (mutation.createIfNotExists) {
					const doc = mutation.createIfNotExists;
					if (docs.has(doc._id)) {
						results.push({ operation: "none" });
					} else {
						docs.set(doc._id, structuredClone({ ...doc, _rev: `rev-${rev++}` }));
						results.push({ operation: "create" });
					}
				} else if (mutation.create) {
					const doc = mutation.create;
					docs.set(doc._id, structuredClone({ ...doc, _rev: `rev-${rev++}` }));
					results.push({ operation: "create" });
				}
			}
			return { results };
		},
		patch(id) {
			let expectedRev;
			let fields = {};
			return {
				ifRevisionId(r) {
					expectedRev = r;
					return this;
				},
				set(data) {
					fields = data;
					return this;
				},
				async commit() {
					const current = docs.get(id);
					if (!current || current._rev !== expectedRev) {
						const err = new Error("Revision mismatch");
						err.statusCode = 409;
						throw err;
					}
					const next = structuredClone({ ...current, ...fields, _rev: `rev-${rev++}` });
					docs.set(id, next);
					return next;
				},
			};
		},
	};
}

const baseQuoteInput = {
	customerName: "Nguyễn Văn Báo Giá",
	companyBrand: "INUT Test Co",
	phone: "0901234567",
	email: "quote@example.test",
	usagePurpose: "sticker",
	quantity: 100,
	receiveQuoteChannel: "zalo",
	designStatus: "have-design",
	notes: "Cần báo giá gấp <test>",
};

test("quote creation initializes durable notification state atomically and dispatches from persisted record", async () => {
	const client = createQuoteSanityClient();
	client.setFailMutate(true);
	await assert.rejects(
		createQuoteRequestWithClient(client, baseQuoteInput, "quote-key-atomic-123456"),
		/SANITY_UNAVAILABLE/,
	);
	assert.equal(client.docs.size, 0);

	client.setFailMutate(false);
	const { quote, created } = await createQuoteRequestWithClient(
		client,
		baseQuoteInput,
		"quote-key-atomic-123456",
	);
	assert.equal(created, true);
	assert.deepEqual(quote.telegramNotification, { state: "pending" });
	assert.ok(quote.idempotencyFingerprint);

	const publicQuote = sanitizePublicQuoteRequest(quote);
	assert.equal("telegramNotification" in publicQuote, false);
	assert.equal("idempotencyFingerprint" in publicQuote, false);
	assert.equal("_rev" in publicQuote, false);

	let sentMessage = "";
	let telegramCalls = 0;
	const dispatchRes = await dispatchPersistedQuoteNotification(quote._id, {
		client,
		telegram: {
			async sendMessage(_chatId, text) {
				telegramCalls += 1;
				sentMessage = text;
				return { success: true, messageId: 321 };
			},
		},
		chatId: "-100123",
	});
	assert.equal(dispatchRes.sent, true);
	assert.equal(telegramCalls, 1);
	assert.match(sentMessage, /Nguyễn Văn Báo Giá/);
	assert.match(sentMessage, /&lt;test&gt;/);
	assert.match(sentMessage, /https:\/\/inut-design\.sanity\.studio\/desk\/form-nhan-bao-gia;/);

	// Re-dispatching the same quote does not send again
	const replayDispatch = await dispatchPersistedQuoteNotification(quote._id, {
		client,
		telegram: {
			async sendMessage() {
				telegramCalls += 1;
				return { success: true, messageId: 322 };
			},
		},
		chatId: "-100123",
	});
	assert.equal(replayDispatch.sent, false);
	assert.equal(replayDispatch.status, "already_sent");
	assert.equal(telegramCalls, 1);
});

test("quote idempotency handles concurrent retries, changed-input conflicts, new submissions, and keyless old clients", async () => {
	const client = createQuoteSanityClient();

	// Equivalent concurrent retries with the same key
	const [first, second] = await Promise.all([
		createQuoteRequestWithClient(client, baseQuoteInput, "quote-concurrent-key-1234"),
		createQuoteRequestWithClient(client, baseQuoteInput, "quote-concurrent-key-1234"),
	]);
	assert.equal(first.quote._id, second.quote._id);
	assert.equal([first.created, second.created].filter(Boolean).length, 1);
	assert.equal(client.docs.size, 1);

	// Same key with different semantic input -> 409 conflict without altering stored quote
	await assert.rejects(
		createQuoteRequestWithClient(
			client,
			{ ...baseQuoteInput, quantity: 200 },
			"quote-concurrent-key-1234",
		),
		(error) => error instanceof QuoteRequestError && error.status === 409 && error.code === "IDEMPOTENCY_CONFLICT",
	);
	assert.equal((await client.getDocument(first.quote._id)).quantity, 100);

	// New deliberate submission with a new key -> creates separate quote even with identical inputs
	const deliberateNew = await createQuoteRequestWithClient(
		client,
		baseQuoteInput,
		"quote-new-submission-5678",
	);
	assert.equal(deliberateNew.created, true);
	assert.notEqual(deliberateNew.quote._id, first.quote._id);
	assert.equal(client.docs.size, 2);

	// Older client without a key -> compatible and creates distinct records
	const keylessOne = await createQuoteRequestWithClient(client, baseQuoteInput);
	const keylessTwo = await createQuoteRequestWithClient(client, baseQuoteInput);
	assert.equal(keylessOne.created, true);
	assert.equal(keylessTwo.created, true);
	assert.notEqual(keylessOne.quote._id, keylessTwo.quote._id);
	assert.equal(client.docs.size, 4);
});

test("formatQuoteRequestMessage formats persisted fields safely", () => {
	const msg = formatQuoteRequestMessage({
		_id: "quote-request-abc",
		createdAt: "2026-12-10T05:00:00.000Z",
		customerName: "A <B> & C",
		phone: "0901234567",
		email: "a@example.test",
		usagePurpose: "sticker",
		receiveQuoteChannel: "phone",
		quantity: 10,
	});
	assert.match(msg, /A &lt;B&gt; &amp; C/);
	assert.match(msg, /quote-request-abc/);
});

test("QuoteRequestForm no longer invokes the legacy quote relay", async () => {
	const source = await readFile(
		new URL("../../components/contact/QuoteRequestForm.tsx", import.meta.url),
		"utf8",
	);
	assert.doesNotMatch(source, /useTelegramQuoteNotification/);
	assert.doesNotMatch(source, /send-quote-notification/);
	assert.match(source, /trackFormSubmit\("quote_request"/);
});

test("abandoned checkout route retains its existing sendWithRetry caller policy", async () => {
	const source = await readFile(
		new URL("../../pages/api/telegram/send-abandoned-checkout-notification.ts", import.meta.url),
		"utf8",
	);
	assert.match(source, /sendWithRetry/);
	assert.doesNotMatch(source, /sendCommerceTelegramOnce/);
	assert.doesNotMatch(source, /dispatchClaimedCommerceNotification/);
});

for (const platform of ["worker", "node"]) {
	test(`${platform} quote API, legacy relay, validation, rate limit, and response redaction`, async () => {
		const runtime = await createRuntimeApiHarness({ platform });
		try {
			const postQuote = (body, headers = {}, ip = "198.51.100.77") =>
				runtime.fetch(
					new Request("https://fixture.test/api/quote-request", {
						method: "POST",
						headers: {
							host: "fixture.test",
							origin: "https://fixture.test",
							"content-type": "application/json",
							"cf-connecting-ip": ip,
							"x-forwarded-for": ip,
							...headers,
						},
						body: JSON.stringify(body),
					}),
				);

			// 1. Old client without idempotency key + legacy relay call -> 1 server notification, relay returns 200 non-sending
			const oldClientRes = await (await postQuote(baseQuoteInput, {}, "198.51.100.71")).json();
			assert.equal(oldClientRes.status, 200);
			assert.equal(oldClientRes.writes, 1);
			assert.equal(oldClientRes.notifications, 1);
			assert.equal("telegramNotification" in oldClientRes.body, false);
			assert.equal("idempotencyFingerprint" in oldClientRes.body, false);
			assert.equal("_rev" in oldClientRes.body, false);

			const relayRes = await (
				await runtime.fetch(
					new Request("https://fixture.test/api/telegram/send-quote-notification", {
						method: "POST",
						headers: {
							host: "fixture.test",
							origin: "https://fixture.test",
							"content-type": "application/json",
						},
						body: JSON.stringify({ quoteData: oldClientRes.body }),
					}),
				)
			).json();
			assert.equal(relayRes.status, 200);
			assert.equal(relayRes.body.success, true);
			assert.equal(relayRes.notifications, 0);

			// 2. Updated client with idempotency key -> create, replay, and 409 conflict
			const key = "quote-submit-key-00001";
			const created = await (
				await postQuote(baseQuoteInput, { "idempotency-key": key }, "198.51.100.72")
			).json();
			assert.equal(created.status, 200);
			assert.equal(created.writes, 1);
			assert.equal(created.notifications, 1);
			assert.equal("telegramNotification" in created.body, false);
			assert.equal("idempotencyFingerprint" in created.body, false);

			const replayed = await (
				await postQuote(baseQuoteInput, { "idempotency-key": key }, "198.51.100.72")
			).json();
			assert.equal(replayed.status, 200);
			assert.equal(replayed.writes, 0);
			assert.equal(replayed.notifications, 0);
			assert.equal(replayed.body._id, created.body._id);

			const conflicted = await (
				await postQuote({ ...baseQuoteInput, quantity: 999 }, { "idempotency-key": key }, "198.51.100.72")
			).json();
			assert.equal(conflicted.status, 409);
			assert.equal(conflicted.notifications, 0);

			// 3. Telegram failure does NOT fail customer submission
			const telegramFailRes = await (
				await postQuote(baseQuoteInput, {
					"idempotency-key": "quote-submit-key-00002",
					"x-fixture-telegram-fail": "true",
				}, "198.51.100.73")
			).json();
			assert.equal(telegramFailRes.status, 200);
			assert.equal(telegramFailRes.writes, 1);
			assert.equal(telegramFailRes.body.customerName, baseQuoteInput.customerName);

			// 4. Validation & malformed idempotency key -> 400
			const invalidBody = await (
				await postQuote({ customerName: "Missing Phone" }, {}, "198.51.100.78")
			).json();
			assert.equal(invalidBody.status, 400);
			assert.equal(invalidBody.writes, 0);

			const badKey = await (
				await postQuote(baseQuoteInput, {
					"idempotency-key": "short",
				}, "198.51.100.79")
			).json();
			assert.equal(badKey.status, 400);
			assert.equal(badKey.writes, 0);

			// 5. Rate limit enforcement on /api/quote-request (limiter allows 4 before >= 5 triggers 429)
			const rateIp = "198.51.100.90";
			for (let i = 0; i < 4; i++) {
				const ok = await (
					await postQuote(baseQuoteInput, {
						"idempotency-key": `quote-rate-limit-key-${i}-${"x".repeat(12)}`,
					}, rateIp)
				).json();
				assert.equal(ok.status, 200);
			}
			const limited = await (
				await postQuote(baseQuoteInput, {
					"idempotency-key": `quote-rate-limit-key-over-${"x".repeat(12)}`,
				}, rateIp)
			).json();
			assert.equal(limited.status, 429);
		} finally {
			await runtime.dispose();
		}
	});
}
