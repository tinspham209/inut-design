import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { createRuntimeApiHarness } from "../migration/runtime-api-harness.mjs";

register("./scripts/typescript-loader.mjs", pathToFileURL("./"));
process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ||= "testproject";
process.env.NEXT_PUBLIC_SANITY_DATASET ||= "test";

const {
	COMMERCE_TELEGRAM_TIMEOUT_MS,
	TelegramClient,
	sendCommerceTelegramOnce,
	sendWithRetry,
} = await import("../../utils/telegram/index.ts");
const {
	createInitialCommerceNotification,
	dispatchClaimedCommerceNotification,
	sanitizePublicLighterOrder,
} = await import("../../utils/telegram/commerce-delivery.server.ts");
const {
	dispatchPersistedLighterOrderNotification,
	retryLighterOrderNotificationWithClient,
} = await import("../../utils/telegram/lighter-order.server.ts");
const { default: retiredHandler } = await import(
	"../../pages/api/telegram/send-order-notification.ts"
);
const { createLighterOrderWithClient } = await import("../../api-client/sanity-server.ts");

function createMemorySanityClient(initialDocs = [], options = {}) {
	const docs = new Map();
	let revCounter = 1;
	for (const doc of initialDocs) {
		docs.set(doc._id, structuredClone({ _rev: `rev-${revCounter++}`, ...doc }));
	}
	let failGet = false;
	let failPatch = false;
	let failMutate = false;
	let conflictOnceOnPatch = false;

	return {
		docs,
		setFailGet(value) {
			failGet = value;
		},
		setFailPatch(value) {
			failPatch = value;
		},
		setFailMutate(value) {
			failMutate = value;
		},
		setConflictOnceOnPatch(value) {
			conflictOnceOnPatch = value;
		},
		async getDocument(id) {
			if (failGet) throw new Error("SANITY_READ_UNAVAILABLE");
			const found = docs.get(id);
			return found ? structuredClone(found) : undefined;
		},
		async fetch() {
			return options.records;
		},
		async mutate(mutations) {
			if (failMutate) throw new Error("SANITY_MUTATE_UNAVAILABLE");
			const results = [];
			for (const mutation of mutations) {
				if (mutation.createIfNotExists) {
					const doc = mutation.createIfNotExists;
					if (docs.has(doc._id)) {
						results.push({ operation: "none" });
					} else {
						docs.set(doc._id, structuredClone({ ...doc, _rev: `rev-${revCounter++}` }));
						results.push({ operation: "create" });
					}
				} else if (mutation.create) {
					const doc = mutation.create;
					if (docs.has(doc._id)) {
						const err = new Error("Document already exists");
						err.statusCode = 409;
						throw err;
					}
					docs.set(doc._id, structuredClone({ ...doc, _rev: `rev-${revCounter++}` }));
					results.push({ operation: "create" });
				}
			}
			return { results };
		},
		patch(id) {
			let expectedRev;
			let fields = {};
			return {
				ifRevisionId(rev) {
					expectedRev = rev;
					return this;
				},
				set(data) {
					fields = data;
					return this;
				},
				async commit() {
					if (options.onPatchCommit) {
						await options.onPatchCommit(id, expectedRev, fields);
					}
					if (conflictOnceOnPatch) {
						conflictOnceOnPatch = false;
						const current = docs.get(id);
						if (current) {
							docs.set(id, { ...current, _rev: `rev-${revCounter++}` });
						}
						const err = new Error("Revision mismatch");
						err.statusCode = 409;
						throw err;
					}
					if (failPatch) {
						const err = new Error("SANITY_WRITE_UNAVAILABLE");
						err.statusCode = 503;
						throw err;
					}
					const current = docs.get(id);
					if (!current || current._rev !== expectedRev) {
						const err = new Error("Revision mismatch");
						err.statusCode = 409;
						throw err;
					}
					const updated = structuredClone({
						...current,
						...fields,
						_rev: `rev-${revCounter++}`,
					});
					docs.set(id, updated);
					return updated;
				},
			};
		},
	};
}

const baseOrder = {
	_id: "lighter-order-test-1234567890",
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
	telegramNotification: createInitialCommerceNotification(),
};

test("persisted lighter notification dispatches through durable claim and formats authoritative totals", async () => {
	const sanityClient = createMemorySanityClient([baseOrder]);
	let sent;
	let sends = 0;
	const telegram = {
		async sendMessage(chatId, text, options) {
			sends += 1;
			sent = { chatId, text, options };
			return { success: true, messageId: 123 };
		},
	};
	const first = await dispatchPersistedLighterOrderNotification(baseOrder._id, {
		client: sanityClient,
		telegram,
		chatId: "-100123",
	});
	assert.equal(first.sent, true);
	assert.equal(first.status, "sent");
	assert.equal(first.messageId, "123");
	assert.equal(sends, 1);
	assert.equal(sent.chatId, "-100123");
	assert.equal(sent.options.requestTimeoutMs, COMMERCE_TELEGRAM_TIMEOUT_MS);
	assert.match(sent.text, /Phí ship: 18\.000₫/);
	assert.match(sent.text, /Thành tiền: 55\.000₫/);
	assert.doesNotMatch(sent.text, /Thành tiền: 37\.000₫/);

	const persisted = await sanityClient.getDocument(baseOrder._id);
	assert.deepEqual(persisted.telegramNotification, {
		state: "sent",
		outcome: "DELIVERED",
		messageId: "123",
	});

	const second = await dispatchPersistedLighterOrderNotification(baseOrder._id, {
		client: sanityClient,
		telegram,
		chatId: "-100123",
	});
	assert.equal(second.sent, false);
	assert.equal(second.status, "already_sent");
	assert.equal(sends, 1);
});

test("lighter order initializes notification state atomically and fails cleanly when persistence fails", async () => {
	const records = {
		products: [{ _id: "product-1", name: "Bật lửa mẫu 1", lighterTypeId: "type-1" }],
		types: [{ _id: "type-1", name: "Chrome", priceTiers: [{ quantity: 1, price: 37000 }] }],
		shipping: [
			{ _id: "fee-dn", name: "Đà Nẵng", slug: "da-nang", fee: 0 },
			{ _id: "fee-tq", name: "Toàn quốc", slug: "toan-quoc", fee: 18000 },
		],
	};
	const input = {
		orderItems: [
			{
				_key: "product-1-type-1",
				product: { _ref: "product-1", _type: "reference" },
				lighterType: { _ref: "type-1", _type: "reference" },
				quantity: 1,
			},
		],
		customerName: "Nguyen Van A",
		customerPhone: "0901234567",
		deliveryAddress: "123 Le Loi, Quang Tri",
		shippingCode: "toan-quoc",
		paymentMethod: "cod",
	};

	const failingClient = createMemorySanityClient([], { records });
	failingClient.setFailMutate(true);
	await assert.rejects(
		createLighterOrderWithClient(failingClient, input, "fixture-order-key-123456"),
		/SANITY_MUTATE_UNAVAILABLE/,
	);
	assert.equal(failingClient.docs.size, 0);

	const client = createMemorySanityClient([], { records });
	const created = await createLighterOrderWithClient(client, input, "fixture-order-key-123456");
	assert.equal(created.created, true);
	assert.deepEqual(created.order.telegramNotification, { state: "pending" });

	const publicOrder = sanitizePublicLighterOrder(created.order);
	assert.equal("telegramNotification" in publicOrder, false);
	assert.equal("_rev" in publicOrder, false);

	const replay = await createLighterOrderWithClient(client, input, "fixture-order-key-123456");
	assert.equal(replay.created, false);
	assert.equal(replay.order._id, created.order._id);
});

test("competing dispatchers allow at most one active claim and one Telegram call", async () => {
	const sanityClient = createMemorySanityClient([baseOrder]);
	let telegramCalls = 0;
	const telegram = {
		async sendMessage() {
			telegramCalls += 1;
			await new Promise((resolve) => setTimeout(resolve, 20));
			return { success: true, messageId: 456 };
		},
	};
	const [resA, resB] = await Promise.all([
		dispatchPersistedLighterOrderNotification(baseOrder._id, {
			client: sanityClient,
			telegram,
			chatId: "-100123",
		}),
		dispatchPersistedLighterOrderNotification(baseOrder._id, {
			client: sanityClient,
			telegram,
			chatId: "-100123",
		}),
	]);
	assert.equal(telegramCalls, 1);
	assert.equal([resA.sent, resB.sent].filter(Boolean).length, 1);
});

test("claim retry succeeds after unrelated revision bump and blocks Telegram when persistence is unavailable", async () => {
	const sanityClient = createMemorySanityClient([baseOrder]);
	sanityClient.setConflictOnceOnPatch(true);
	let telegramCalls = 0;
	const telegram = {
		async sendMessage() {
			telegramCalls += 1;
			return { success: true, messageId: 789 };
		},
	};
	const retriedClaim = await dispatchPersistedLighterOrderNotification(baseOrder._id, {
		client: sanityClient,
		telegram,
		chatId: "-100123",
	});
	assert.equal(retriedClaim.sent, true);
	assert.equal(telegramCalls, 1);

	const unavailableClient = createMemorySanityClient([baseOrder]);
	unavailableClient.setFailPatch(true);
	let unavailableTelegramCalls = 0;
	let alerts = 0;
	const claimBlocked = await dispatchPersistedLighterOrderNotification(baseOrder._id, {
		client: unavailableClient,
		telegram: {
			async sendMessage() {
				unavailableTelegramCalls += 1;
				return { success: true, messageId: 1 };
			},
		},
		chatId: "-100123",
		alertTelegram: {
			async sendMessage() {
				alerts += 1;
				return { success: true, messageId: 2 };
			},
		},
		alertChatId: "-100999",
	});
	assert.equal(claimBlocked.sent, false);
	assert.equal(claimBlocked.status, "claim_failed");
	assert.equal(claimBlocked.alertSent, true);
	assert.equal(unavailableTelegramCalls, 0);
	assert.equal(alerts, 1);
});

test("interrupted in-flight dispatching state and failed result-write never automatically resend", async () => {
	const inFlightOrder = {
		...baseOrder,
		telegramNotification: {
			state: "dispatching",
			nonce: "nonce-123",
			outcome: "DISPATCHING",
		},
	};
	const inFlightClient = createMemorySanityClient([inFlightOrder]);
	let telegramCalls = 0;
	const inFlightRes = await dispatchPersistedLighterOrderNotification(baseOrder._id, {
		client: inFlightClient,
		telegram: {
			async sendMessage() {
				telegramCalls += 1;
				return { success: true, messageId: 1 };
			},
		},
		chatId: "-100123",
	});
	assert.equal(inFlightRes.sent, false);
	assert.equal(inFlightRes.status, "dispatching");
	assert.equal(telegramCalls, 0);

	// Telegram confirms delivery, but saving result fails -> remains dispatching and triggers SPX alert
	const resultWriteClient = createMemorySanityClient([baseOrder], {
		onPatchCommit(_id, _rev, fields) {
			if (fields.telegramNotification?.state === "sent") {
				resultWriteClient.setFailPatch(true);
			}
		},
	});
	let resultAlerts = 0;
	let resultAlertBody = "";
	const resultWriteOutcome = await dispatchPersistedLighterOrderNotification(baseOrder._id, {
		client: resultWriteClient,
		telegram: {
			async sendMessage() {
				return { success: true, messageId: 888 };
			},
		},
		chatId: "-100123",
		alertTelegram: {
			async sendMessage(_chatId, text) {
				resultAlerts += 1;
				resultAlertBody = text;
				return { success: true, messageId: 999 };
			},
		},
		alertChatId: "-100999",
	});
	assert.equal(resultWriteOutcome.status, "result_write_failed");
	assert.equal(resultWriteOutcome.deliveryState, "sent");
	assert.equal(resultWriteOutcome.alertSent, true);
	assert.equal(resultAlerts, 1);
	assert.match(resultAlertBody, /RESULT_WRITE_FAILED/);
	assert.doesNotMatch(resultAlertBody, /0357277773|ĐOÀN MẠNH LONG/);
	const docAfter = await resultWriteClient.getDocument(baseOrder._id);
	assert.equal(docAfter.telegramNotification.state, "dispatching");
});

test("commerce single-attempt policy classifies outcomes conservatively and alerts without leaks or recursion", async () => {
	const token = `123456:${"A".repeat(35)}`;
	const cases = [
		{
			name: "accepted-then-timeout",
			fetchImpl: async (_url, init) => {
				assert.ok(init.signal);
				throw new DOMException("Timed out after accept", "TimeoutError");
			},
			expectedState: "unknown",
			expectedOutcome: "TRANSPORT_OUTCOME_UNKNOWN",
		},
		{
			name: "5xx",
			fetchImpl: async () => Response.json({ ok: false, description: "Bad Gateway" }, { status: 502 }),
			expectedState: "unknown",
			expectedOutcome: "PROVIDER_OUTCOME_UNKNOWN_502",
		},
		{
			name: "200-invalid-json",
			fetchImpl: async () => new Response("not-json", { status: 200 }),
			expectedState: "unknown",
			expectedOutcome: "PROVIDER_OUTCOME_UNKNOWN_200",
		},
		{
			name: "400-non-json-proxy",
			fetchImpl: async () => new Response("<html>proxy error</html>", { status: 400 }),
			expectedState: "unknown",
			expectedOutcome: "PROVIDER_OUTCOME_UNKNOWN_400",
		},
		{
			name: "clear-400-rejection",
			fetchImpl: async () =>
				Response.json({ ok: false, error_code: 400, description: "Bad Request" }, { status: 400 }),
			expectedState: "failed",
			expectedOutcome: "PROVIDER_REJECTED_400",
		},
		{
			name: "confirmed-success",
			fetchImpl: async () =>
				Response.json({ ok: true, result: { message_id: 54321 } }, { status: 200 }),
			expectedState: "sent",
			expectedOutcome: "DELIVERED",
		},
	];

	for (const testCase of cases) {
		let calls = 0;
		const client = new TelegramClient(token, async (url, init) => {
			calls += 1;
			return testCase.fetchImpl(url, init);
		});
		const outcome = await sendCommerceTelegramOnce(client, "-100123", "hello");
		assert.equal(calls, 1, `${testCase.name}: must attempt at most once`);
		assert.equal(outcome.state, testCase.expectedState, testCase.name);
		assert.equal(outcome.outcome, testCase.expectedOutcome, testCase.name);
	}

	// Accepted-then-timeout -> marks unknown, triggers 1 SPX alert with Studio link, no customer details/credentials, and alert failure never recurses
	const sanityClient = createMemorySanityClient([baseOrder]);
	const logs = [];
	const logger = {
		info: (m) => logs.push(m),
		warn: (m) => logs.push(m),
		error: (m) => logs.push(m),
	};
	let alertCalls = 0;
	let capturedAlertText = "";
	const res = await dispatchClaimedCommerceNotification({
		recordType: "ordersLighter",
		recordId: baseOrder._id,
		client: sanityClient,
		formatMessage: () => "sensitive customer 0357277773",
		telegram: new TelegramClient(token, async () => {
			throw new DOMException("Timeout", "TimeoutError");
		}),
		chatId: "-100123",
		alertTelegram: {
			async sendMessage(_chatId, text) {
				alertCalls += 1;
				capturedAlertText = text;
				return { success: false, diagnostic: { statusCode: 403, errorClass: "http" } };
			},
		},
		alertChatId: "-100999",
		logger,
	});
	assert.equal(res.status, "unknown");
	assert.equal(res.alertSent, false);
	assert.equal(alertCalls, 1);
	assert.match(capturedAlertText, /https:\/\/inut-design\.sanity\.studio\/desk\/ordersLighter;lighter-order-test-1234567890/);
	assert.doesNotMatch(capturedAlertText, /0357277773|ĐOÀN MẠNH LONG|-100123|-100999|123456:/);
	assert.doesNotMatch(logs.join("\n"), /0357277773|ĐOÀN MẠNH LONG|-100123|-100999|123456:/);

	// Shared sendWithRetry keeps existing default behavior for other callers
	let retryAttempts = 0;
	const retryRes = await sendWithRetry(
		{
			async sendMessage() {
				retryAttempts += 1;
				return { success: false, error: "TELEGRAM_SEND_FAILED" };
			},
		},
		"-100123",
		"spx alert",
		{ maxRetries: 2, baseDelayMs: 1, suppressErrorLogs: true },
	);
	assert.equal(retryAttempts, 2);
	assert.equal(retryRes.attempts, 2);
});

test("hardened retry script refuses legacy, unknown, dispatching, failed, and already-sent records", async () => {
	const legacyOrder = {
		...baseOrder,
		_id: "lighter-order-legacy-1234567890",
		telegramNotification: undefined,
	};
	const unknownOrder = {
		...baseOrder,
		_id: "lighter-order-unknown-1234567890",
		telegramNotification: { state: "unknown", outcome: "TRANSPORT_OUTCOME_UNKNOWN" },
	};
	const sentOrder = {
		...baseOrder,
		_id: "lighter-order-sent-1234567890",
		telegramNotification: { state: "sent", messageId: "555", outcome: "DELIVERED" },
	};
	const pendingOrder = {
		...baseOrder,
		_id: "lighter-order-pending-1234567890",
		telegramNotification: createInitialCommerceNotification(),
	};

	const client = createMemorySanityClient([legacyOrder, unknownOrder, sentOrder, pendingOrder]);
	let telegramCalls = 0;
	const telegram = {
		async sendMessage() {
			telegramCalls += 1;
			return { success: true, messageId: 901 };
		},
	};

	const legacyRes = await retryLighterOrderNotificationWithClient(legacyOrder._id, {
		client,
		telegram,
		chatId: "-100123",
	});
	assert.equal(legacyRes.allowed, false);
	assert.equal(legacyRes.code, "LEGACY_RECORD_UNSUPPORTED");

	const unknownRes = await retryLighterOrderNotificationWithClient(unknownOrder._id, {
		client,
		telegram,
		chatId: "-100123",
	});
	assert.equal(unknownRes.allowed, false);
	assert.equal(unknownRes.code, "UNCERTAIN_OR_IN_FLIGHT");

	const sentRes = await retryLighterOrderNotificationWithClient(sentOrder._id, {
		client,
		telegram,
		chatId: "-100123",
	});
	assert.equal(sentRes.allowed, false);
	assert.equal(sentRes.code, "ALREADY_SENT");
	assert.equal(telegramCalls, 0);

	// Pending unattempted record can be claimed once, then refused thereafter
	const pendingRes = await retryLighterOrderNotificationWithClient(pendingOrder._id, {
		client,
		telegram,
		chatId: "-100123",
	});
	assert.equal(pendingRes.allowed, true);
	assert.equal(pendingRes.result.sent, true);
	assert.equal(telegramCalls, 1);

	const secondPendingRes = await retryLighterOrderNotificationWithClient(pendingOrder._id, {
		client,
		telegram,
		chatId: "-100123",
	});
	assert.equal(secondPendingRes.allowed, false);
	assert.equal(secondPendingRes.code, "ALREADY_SENT");
	assert.equal(telegramCalls, 1);
});

test("Sanity schemas keep only minimal notification fields and hide technical fields in Studio UI", async () => {
	const [lighterSchema, quoteSchema] = await Promise.all([
		readFile(new URL("../../sanity/schemas/ordersLighter.js", import.meta.url), "utf8"),
		readFile(new URL("../../sanity/schemas/formNhanBaoGia.js", import.meta.url), "utf8"),
	]);
	for (const source of [lighterSchema, quoteSchema]) {
		assert.match(source, /name:\s*"telegramNotification"/);
		assert.match(source, /name:\s*"nonce"[\s\S]*?readOnly:\s*true[\s\S]*?hidden:\s*true/);
		for (const removed of ["intentId", "attempts", "attemptedAt", "completedAt", "errorClass", "statusCode", "errorCode"]) {
			assert.doesNotMatch(source, new RegExp(`name:\\s*"${removed}"`));
		}
	}
	assert.match(quoteSchema, /name:\s*"idempotencyFingerprint"[\s\S]*?readOnly:\s*true[\s\S]*?hidden:\s*true/);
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
	test(`${platform} lighter API notifies only after a newly created persisted order and redacts internal state`, async () => {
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
			assert.equal("telegramNotification" in created.body, false);
			assert.equal("_rev" in created.body, false);
			const replayed = await (await send(true)).json();
			assert.equal(replayed.status, 200);
			assert.equal(replayed.writes, 1);
			assert.equal(replayed.notifications, 0);
			assert.equal("telegramNotification" in replayed.body, false);

			const telegramUnavailable = await (
				await runtime.fetch(
					new Request("https://fixture.test/api/orders/lighters", {
						method: "POST",
						headers: {
							host: "fixture.test",
							origin: "https://fixture.test",
							"content-type": "application/json",
							"idempotency-key": "fixture-idempotency-key-fail-123",
							"x-fixture-telegram-fail": "true",
						},
						body: JSON.stringify({ fixture: "persisted-lighter-notification", replay: false }),
					}),
				)
			).json();
			assert.equal(telegramUnavailable.status, 200);
			assert.equal(telegramUnavailable.writes, 1);
			assert.equal(telegramUnavailable.notifications, 0);
			assert.equal(telegramUnavailable.body.orderNumber, "LIGHTER-FIXTURE");
		} finally {
			await runtime.dispose();
		}
	});
}
