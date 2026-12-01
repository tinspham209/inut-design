/* eslint-disable camelcase */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	buildSpxSyncNote,
	decideFailedSpxSync,
	decideSuccessfulSpxSync,
	formatSpxEventTimeGmt7,
	inspectSpxAdminNotesMarkers,
	removeLegacySpxAdminNotesBlock,
	sanitizeSpxDescription,
	SPX_NOTES_END_MARKER,
	SPX_NOTES_START_MARKER,
} from "../utils/spx/admin-notes.ts";
import {
	authorizeSpxCronRequest,
	buildDraftPublishMutations,
	classifySanityError,
	getPublishedOrderId,
	getSpxSyncHttpStatus,
	mapWithConcurrency,
	SANITY_DRAFT_ORDERS_QUERY,
	SPX_ELIGIBLE_ORDERS_QUERY,
	stripServerManagedSpxFields,
} from "../utils/spx/sync.ts";
import {
	fetchSpxTracking,
	normalizeSpxProviderResponse,
	parseSpxTrackingInput,
	SPX_MAX_CODE_LENGTH,
	SPX_MAX_RESPONSE_BYTES,
	SPX_MAX_TRACKING_RECORDS,
	SPX_TRACKING_ENDPOINT,
} from "../utils/spx/tracking.ts";
import { SPX_SYNC_ERROR_CODES } from "../models/spxTracking.ts";
import {
	SPX_CHECKPOINT_ID, SPX_DRAFT_BATCH_SIZE, SPX_ORDER_BATCH_SIZE,
	createSpxBudget,
} from "../utils/spx/checkpoint.ts";
import { createSpxRepository } from "../api-client/spx-sync.ts";
import { formatSpxSyncErrorMessage } from "../utils/telegram/formatSpxSyncErrorMessage.ts";
import { sendWithRetry, TelegramClient } from "../utils/telegram/index.ts";
import { validateTelegramCredentials } from "../utils/telegram/validateTelegramEnv.ts";
import {
	conflictingStatusFixture,
	deliveredFixture,
	descriptionOnlyReturnFixture,
	emptyRecordsFixture,
	EVENT_TIMESTAMPS,
	invalidCodeFixture,
	invalidTimestampFixture,
	malformedResponseFixture,
	returnedFixture,
	returningFixture,
	TRACKING_CODES,
	unsortedHistoryFixture,
} from "./fixtures/spx-tracking-fixtures.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ||= "test-project";
process.env.NEXT_PUBLIC_SANITY_DATASET ||= "test";
const { runAuthorizedSpxSync, default: cronHandler } = await import(
	"../pages/api/cron/sync-spx-orders.ts"
);
let passed = 0;

async function test(name, callback) {
	await callback();
	passed += 1;
	console.log(`✓ ${name}`);
}

function snapshotFrom(fixture, trackingNumber = TRACKING_CODES.delivered) {
	const result = normalizeSpxProviderResponse(fixture, trackingNumber);
	assert.equal(result.kind, "success");
	return result.snapshot;
}

function eligibleOrder(overrides = {}) {
	return {
		_id: "synthetic-order-id",
		_rev: "synthetic-revision",
		_createdAt: "2026-08-28T00:00:00.000Z",
		status: "in_transit",
		trackingNumber: TRACKING_CODES.delivered,
		...overrides,
	};
}

function draftOrder(id, overrides = {}) {
	return {
		_id: `drafts.${id}`,
		_rev: `revision-${id}`,
		_type: "ordersLighter",
		_createdAt: "2026-08-28T00:00:00.000Z",
		_updatedAt: "2026-08-28T01:00:00.000Z",
		orderNumber: `ORDER-${id}`,
		status: "pending",
		orderItems: [{ _key: "item-1", quantity: 1 }],
		customerName: "Must not appear in compact output",
		customerPhone: "0900000000",
		...overrides,
	};
}

function processedOrderResult(orderId, overrides = {}) {
	return {
		result: { orderId, result: "unchanged" },
		checked: 1,
		changed: 0,
		completed: 0,
		cancelled: 0,
		unchanged: 1,
		skipped: 0,
		failed: 0,
		attentionRequired: 0,
		transientProviderFailure: false,
		sanityFailure: false,
		failures: [],
		...overrides,
	};
}

function authorizedRunInput(dependencies) {
	const now = Date.now();
	return {
		startedAt: new Date(now),
		responseDeadlineAt: now + 29000,
		workDeadlineAt: now + 25000,
		dependencies: {
			readCheckpoint: async () => ({ _id: SPX_CHECKPOINT_ID, _rev: "checkpoint-rev", version: 1, drafts: null, orders: null }),
			saveCheckpoint: async () => undefined,
			...dependencies,
		},
	};
}

await test("parses raw, lowercase, URL-key, named, and encoded SPX inputs", () => {
	assert.deepEqual(parseSpxTrackingInput(` ${TRACKING_CODES.delivered.toLowerCase()} `), {
		kind: "valid",
		trackingNumber: TRACKING_CODES.delivered,
	});
	assert.deepEqual(parseSpxTrackingInput("SPXVN06384354474A"), {
		kind: "valid",
		trackingNumber: "SPXVN06384354474A",
	});
	assert.deepEqual(
		parseSpxTrackingInput("https://spx.vn/track?SPXVN06141276865A"),
		{ kind: "valid", trackingNumber: "SPXVN06141276865A" }
	);
	assert.deepEqual(
		parseSpxTrackingInput("https://spx.vn/track?spx_tn=spxvn06141276865a"),
		{ kind: "valid", trackingNumber: "SPXVN06141276865A" }
	);
	assert.equal(
		parseSpxTrackingInput(`https://spx.vn/track?${TRACKING_CODES.delivered}`).kind,
		"valid"
	);
	assert.equal(
		parseSpxTrackingInput(
			`https://www.spx.vn/track?spx_tn=${TRACKING_CODES.delivered}`
		).kind,
		"valid"
	);
	assert.equal(
		parseSpxTrackingInput(
			`https://spx.vn/track?${encodeURIComponent(TRACKING_CODES.delivered)}`
		).kind,
		"valid"
	);
});

await test("rejects wrong hosts, protocols, whitespace, ambiguity, and oversized codes", () => {
	assert.deepEqual(parseSpxTrackingInput(`http://spx.vn/track?${TRACKING_CODES.delivered}`), {
		kind: "skip",
		reason: "not_spx",
	});
	assert.deepEqual(parseSpxTrackingInput(`https://example.com/?${TRACKING_CODES.delivered}`), {
		kind: "skip",
		reason: "not_spx",
	});
	assert.equal(parseSpxTrackingInput("SPXVN123 456").kind, "skip");
	assert.deepEqual(
		parseSpxTrackingInput(
			`https://spx.vn/track?a=${TRACKING_CODES.delivered}&b=${TRACKING_CODES.returning}`
		),
		{ kind: "skip", reason: "ambiguous_spx" }
	);
	assert.equal(parseSpxTrackingInput(`SPXVN${"1".repeat(33)}`).kind, "skip");
	assert.equal(
		parseSpxTrackingInput(`SPXVN${"1".repeat(32)}A`).kind,
		"valid"
	);
	assert.equal(`SPXVN${"1".repeat(32)}A`.length, SPX_MAX_CODE_LENGTH);
});

await test("accepts repeated occurrences of the same SPX code", () => {
	assert.deepEqual(
		parseSpxTrackingInput(
			`https://spx.vn/track?${TRACKING_CODES.delivered}&spx_tn=${TRACKING_CODES.delivered}`
		),
		{ kind: "valid", trackingNumber: TRACKING_CODES.delivered }
	);
});

await test("normalizes delivered and returning fixtures without PII", () => {
	const delivered = normalizeSpxProviderResponse(deliveredFixture, TRACKING_CODES.delivered);
	const returning = normalizeSpxProviderResponse(returningFixture, TRACKING_CODES.returning);
	assert.equal(delivered.kind, "success");
	assert.equal(delivered.snapshot.shouldComplete, true);
	assert.equal(delivered.snapshot.shouldCancel, false);
	assert.equal(delivered.snapshot.eventCode, "F980");
	assert.equal(returning.kind, "success");
	assert.equal(returning.snapshot.shouldComplete, false);
	assert.equal(returning.snapshot.shouldCancel, false);
	assert.deepEqual(Object.keys(delivered.snapshot).sort(), [
		"description",
		"eventAt",
		"eventCode",
		"eventTimestamp",
		"fingerprint",
		"group",
		"shouldCancel",
		"shouldComplete",
		"status",
		"subgroup",
		"trackingNumber",
	]);
});

await test("cancels only for canonical Return/Returned; Returning and description-only text never cancel", () => {
	const cancelled = normalizeSpxProviderResponse(returnedFixture, TRACKING_CODES.returned);
	assert.equal(cancelled.kind, "success");
	assert.equal(cancelled.snapshot.shouldCancel, true);
	assert.equal(cancelled.snapshot.shouldComplete, false);
	assert.equal(cancelled.snapshot.status, "Return / Returned");
	assert.equal(cancelled.snapshot.description, "Đơn hàng đã hoàn trả thành công");

	const stillReturning = normalizeSpxProviderResponse(
		returningFixture,
		TRACKING_CODES.returning
	);
	assert.equal(stillReturning.snapshot.shouldCancel, false);

	const descriptionOnly = normalizeSpxProviderResponse(
		descriptionOnlyReturnFixture,
		TRACKING_CODES.delivered
	);
	assert.equal(descriptionOnly.kind, "success");
	assert.equal(descriptionOnly.snapshot.description, "Đơn hàng đã hoàn trả thành công");
	assert.equal(descriptionOnly.snapshot.shouldCancel, false);
	assert.equal(descriptionOnly.snapshot.shouldComplete, false);

	const tolerantCanonical = normalizeSpxProviderResponse(
		{
			...returnedFixture,
			data: {
				...returnedFixture.data,
				order_info: {
					tracking_code_group_name: " Re-turn ",
					tracking_code_subgroup_name: "re turned",
				},
			},
		},
		TRACKING_CODES.returned
	);
	assert.equal(tolerantCanonical.kind, "success");
	assert.equal(tolerantCanonical.snapshot.shouldCancel, true);
	assert.equal(tolerantCanonical.snapshot.group, "Return");
	assert.equal(tolerantCanonical.snapshot.subgroup, "Returned");
	assert.equal(tolerantCanonical.snapshot.status, "Return / Returned");
	assert.equal(
		buildSpxSyncNote(tolerantCanonical.snapshot).split("\n")[0],
		"tracking order status: Return / Returned - Đơn hàng đã hoàn trả thành công"
	);
});

await test("treats a Delivered group with Returned subgroup as a conflict, never cancels or completes", () => {
	const fixture = {
		retcode: 0,
		data: {
			order_info: {
				tracking_code_group_name: "Delivered",
				tracking_code_subgroup_name: "Returned",
			},
			sls_tracking_info: {
				records: [
					{
						tracking_code: "CONFLICT2",
						tracking_name: "Delivered",
						seller_description: "conflicting synthetic event",
						milestone_name: "Delivered",
						actual_time: EVENT_TIMESTAMPS.newest,
					},
				],
			},
		},
	};
	assert.deepEqual(normalizeSpxProviderResponse(fixture, TRACKING_CODES.delivered), {
		kind: "data_error",
		errorCode: SPX_SYNC_ERROR_CODES.STATUS_CONFLICT,
	});
});

await test("selects the newest valid record independently of array order", () => {
	const result = normalizeSpxProviderResponse(
		unsortedHistoryFixture,
		TRACKING_CODES.delivered
	);
	assert.equal(result.kind, "success");
	assert.equal(result.snapshot.eventCode, "NEWEST");
	assert.equal(result.snapshot.eventTimestamp, EVENT_TIMESTAMPS.newest);
});

await test("fails safe for equal-timestamp Delivered and Return events in either order", () => {
	const deliveredRecord = deliveredFixture.data.sls_tracking_info.records[0];
	const returnRecord = returningFixture.data.sls_tracking_info.records[0];
	for (const records of [
		[deliveredRecord, returnRecord],
		[returnRecord, deliveredRecord],
	]) {
		const fixture = {
			retcode: 0,
			data: {
				order_info: {
					tracking_code_group_name: "Delivered",
					tracking_code_subgroup_name: "Delivered",
				},
				sls_tracking_info: { records },
			},
		};
		assert.deepEqual(normalizeSpxProviderResponse(fixture, TRACKING_CODES.delivered), {
			kind: "data_error",
			errorCode: SPX_SYNC_ERROR_CODES.STATUS_CONFLICT,
		});
	}
});

await test("rejects mixed valid and invalid timestamps before completion", () => {
	const fixture = {
		retcode: 0,
		data: {
			order_info: {
				tracking_code_group_name: "Delivered",
				tracking_code_subgroup_name: "Delivered",
			},
			sls_tracking_info: {
				records: [
					deliveredFixture.data.sls_tracking_info.records[0],
					{
						...returningFixture.data.sls_tracking_info.records[0],
						actual_time: -1,
					},
				],
			},
		},
	};
	assert.deepEqual(normalizeSpxProviderResponse(fixture, TRACKING_CODES.delivered), {
		kind: "invalid_response",
		errorCode: SPX_SYNC_ERROR_CODES.INVALID_RESPONSE,
	});
});

await test("classifies retcode, empty records, missing fields, timestamps, and conflicts", () => {
	assert.deepEqual(
		normalizeSpxProviderResponse(invalidCodeFixture, TRACKING_CODES.delivered),
		{ kind: "data_error", errorCode: SPX_SYNC_ERROR_CODES.NOT_FOUND }
	);
	for (const fixture of [
		emptyRecordsFixture,
		malformedResponseFixture,
		invalidTimestampFixture,
	]) {
		assert.deepEqual(normalizeSpxProviderResponse(fixture, TRACKING_CODES.delivered), {
			kind: "invalid_response",
			errorCode: SPX_SYNC_ERROR_CODES.INVALID_RESPONSE,
		});
	}
	assert.deepEqual(
		normalizeSpxProviderResponse(conflictingStatusFixture, TRACKING_CODES.delivered),
		{ kind: "data_error", errorCode: SPX_SYNC_ERROR_CODES.STATUS_CONFLICT }
	);
	assert.deepEqual(
		normalizeSpxProviderResponse(
			{
				...deliveredFixture,
				data: {
					...deliveredFixture.data,
					sls_tracking_info: {
						records: Array.from(
							{ length: SPX_MAX_TRACKING_RECORDS + 1 },
							() => deliveredFixture.data.sls_tracking_info.records[0]
						),
					},
				},
			},
			TRACKING_CODES.delivered
		),
		{ kind: "invalid_response", errorCode: SPX_SYNC_ERROR_CODES.INVALID_RESPONSE }
	);
});

await test("uses the fixed endpoint and retries one transient HTTP failure", async () => {
	let attempts = 0;
	const result = await fetchSpxTracking(TRACKING_CODES.delivered, {
		maxAttempts: 2,
		timeoutMs: 100,
		deadlineAt: Date.now() + 1000,
		fetchImpl: async (url) => {
			attempts += 1;
			const parsed = new URL(url);
			assert.equal(`${parsed.origin}${parsed.pathname}`, SPX_TRACKING_ENDPOINT);
			assert.equal(parsed.searchParams.get("spx_tn"), TRACKING_CODES.delivered);
			assert.equal(parsed.searchParams.get("language_code"), "vi");
			if (attempts === 1) return { ok: false, status: 503 };
			return { ok: true, status: 200, json: async () => deliveredFixture };
		},
	});
	assert.equal(attempts, 2);
	assert.equal(result.kind, "success");
});

await test("classifies timeout, network, HTTP, and invalid JSON failures deterministically", async () => {
	const timeoutResult = await fetchSpxTracking(TRACKING_CODES.delivered, {
		maxAttempts: 1,
		timeoutMs: 10,
		deadlineAt: Date.now() + 100,
		fetchImpl: async (_url, options) =>
			new Promise((_resolve, reject) => {
				options.signal.addEventListener("abort", () => {
					const error = new Error("synthetic abort");
					error.name = "AbortError";
					reject(error);
				});
			}),
	});
	assert.deepEqual(timeoutResult, {
		kind: "transient_error",
		errorCode: SPX_SYNC_ERROR_CODES.TIMEOUT,
	});

	const networkResult = await fetchSpxTracking(TRACKING_CODES.delivered, {
		maxAttempts: 1,
		fetchImpl: async () => {
			throw new Error("synthetic network failure");
		},
	});
	assert.equal(networkResult.errorCode, SPX_SYNC_ERROR_CODES.NETWORK_ERROR);

	const httpResult = await fetchSpxTracking(TRACKING_CODES.delivered, {
		maxAttempts: 1,
		fetchImpl: async () => ({ ok: false, status: 400 }),
	});
	assert.equal(httpResult.errorCode, SPX_SYNC_ERROR_CODES.HTTP_ERROR);

	const jsonResult = await fetchSpxTracking(TRACKING_CODES.delivered, {
		maxAttempts: 1,
		fetchImpl: async () => ({
			ok: true,
			status: 200,
			json: async () => {
				throw new Error("synthetic invalid JSON");
			},
		}),
	});
	assert.equal(jsonResult.errorCode, SPX_SYNC_ERROR_CODES.INVALID_RESPONSE);

	const oversizedResult = await fetchSpxTracking(TRACKING_CODES.delivered, {
		maxAttempts: 1,
		fetchImpl: async () => ({
			ok: true,
			status: 200,
			headers: { get: () => null },
			text: async () => "x".repeat(SPX_MAX_RESPONSE_BYTES + 1),
		}),
	});
	assert.equal(oversizedResult.errorCode, SPX_SYNC_ERROR_CODES.INVALID_RESPONSE);
});

await test("builds a dedicated marker-free SPX snapshot", () => {
	const snapshot = snapshotFrom(deliveredFixture);
	const note = buildSpxSyncNote(snapshot);
	assert.equal(note.includes(SPX_NOTES_START_MARKER), false);
	assert.equal(note.includes(SPX_NOTES_END_MARKER), false);
	assert.equal(
		note,
		[
			"tracking order status: Delivered - Giao hàng thành công",
			"updated_time: 2026-08-28T17:05:41+07:00",
			"updated_by: spx-cron-job",
		].join("\n")
	);
});

await test("migrates one valid legacy block with minimum boundary cleanup", () => {
	const original = `prefix\n${SPX_NOTES_START_MARKER}\nold\n${SPX_NOTES_END_MARKER}\nsuffix`;
	const migrated = removeLegacySpxAdminNotesBlock(original);
	assert.equal(migrated.kind, "removed");
	assert.equal(migrated.adminNotes, "prefix\nsuffix");
	assert.deepEqual(removeLegacySpxAdminNotesBlock("manual only"), { kind: "none" });

	const snapshot = { ...snapshotFrom(deliveredFixture), shouldComplete: false };
	const migratedOrder = eligibleOrder({
		adminNotes: migrated.adminNotes,
		spxSyncNote: buildSpxSyncNote(snapshot),
		spxTrackingNumber: snapshot.trackingNumber,
		spxTrackingStatus: snapshot.status,
		spxTrackingEventCode: snapshot.eventCode,
		spxTrackingEventAt: snapshot.eventAt,
	});
	assert.equal(decideSuccessfulSpxSync(migratedOrder, snapshot).type, "no_change");
});

await test("leaves partial, reversed, nested, and duplicate legacy markers untouched", () => {
	const malformed = [
		SPX_NOTES_START_MARKER,
		SPX_NOTES_END_MARKER,
		`${SPX_NOTES_END_MARKER}\n${SPX_NOTES_START_MARKER}`,
		`${SPX_NOTES_START_MARKER}\n${SPX_NOTES_START_MARKER}\n${SPX_NOTES_END_MARKER}`,
		`${SPX_NOTES_START_MARKER}\n${SPX_NOTES_END_MARKER}\n${SPX_NOTES_END_MARKER}`,
		`manual ${SPX_NOTES_START_MARKER}\nlegacy\n${SPX_NOTES_END_MARKER}`,
	];
	malformed.forEach((notes) => {
		assert.equal(inspectSpxAdminNotesMarkers(notes).kind, "malformed");
		assert.deepEqual(removeLegacySpxAdminNotesBlock(notes), { kind: "malformed" });
	});
});

await test("sanitizes marker injection, controls, multiline text, and length", () => {
	const sanitized = sanitizeSpxDescription(
		`Dòng 1\n${SPX_NOTES_START_MARKER}\u0000 Dòng 2 ${"x".repeat(400)}`
	);
	assert.equal(sanitized.includes(SPX_NOTES_START_MARKER), false);
	assert.equal(sanitized.includes("\n"), false);
	assert.equal(Array.from(sanitized).length, 240);
});

await test("formats SPX event time at a deterministic GMT+7 date boundary", () => {
	assert.equal(
		formatSpxEventTimeGmt7(EVENT_TIMESTAMPS.dateBoundary),
		"2026-01-02T01:30:00+07:00"
	);
});

await test("makes deterministic no-op, tracking-change, error, and recovery decisions", () => {
	const snapshot = snapshotFrom(deliveredFixture);
	const note = buildSpxSyncNote(snapshot);
	const stored = eligibleOrder({
		adminNotes: "manual only",
		spxSyncNote: note,
		spxTrackingNumber: snapshot.trackingNumber,
		spxTrackingStatus: snapshot.status,
		spxTrackingEventCode: snapshot.eventCode,
		spxTrackingEventAt: snapshot.eventAt,
	});
	const nonDeliveredSnapshot = { ...snapshot, shouldComplete: false };
	assert.equal(decideSuccessfulSpxSync(stored, nonDeliveredSnapshot).type, "no_change");

	const missingNote = decideSuccessfulSpxSync(
		eligibleOrder({
			adminNotes: "manual only",
			spxTrackingNumber: snapshot.trackingNumber,
			spxTrackingStatus: snapshot.status,
			spxTrackingEventCode: snapshot.eventCode,
			spxTrackingEventAt: snapshot.eventAt,
		}),
		nonDeliveredSnapshot
	);
	assert.equal(missingNote.type, "status_changed");
	assert.equal(missingNote.set.spxSyncNote, note);
	assert.equal(Object.hasOwn(missingNote.set, "adminNotes"), false);

	const differentNote = decideSuccessfulSpxSync(
		{ ...stored, spxSyncNote: "stale automated snapshot" },
		nonDeliveredSnapshot
	);
	assert.equal(differentNote.type, "status_changed");
	assert.equal(differentNote.set.spxSyncNote, note);

	const replacementSnapshot = {
		...nonDeliveredSnapshot,
		trackingNumber: TRACKING_CODES.replacement,
		fingerprint: nonDeliveredSnapshot.fingerprint.replace(
			TRACKING_CODES.delivered,
			TRACKING_CODES.replacement
		),
	};
	assert.equal(
		decideSuccessfulSpxSync(stored, replacementSnapshot).type,
		"status_changed"
	);

	const newError = decideFailedSpxSync(stored, SPX_SYNC_ERROR_CODES.TIMEOUT);
	assert.equal(newError.shouldMutate, true);
	const sameErrorOrder = { ...stored, spxSyncError: SPX_SYNC_ERROR_CODES.TIMEOUT };
	assert.equal(
		decideFailedSpxSync(sameErrorOrder, SPX_SYNC_ERROR_CODES.TIMEOUT).shouldMutate,
		false
	);
	assert.equal(
		decideSuccessfulSpxSync(sameErrorOrder, nonDeliveredSnapshot).type,
		"clear_error"
	);
});

await test("builds one atomic delivered decision with valid legacy migration", () => {
	const legacyNotes =
		`manual prefix\n${SPX_NOTES_START_MARKER}\nold snapshot\n` +
		`${SPX_NOTES_END_MARKER}\nmanual suffix`;
	const decision = decideSuccessfulSpxSync(
		eligibleOrder({ adminNotes: legacyNotes }),
		snapshotFrom(deliveredFixture)
	);
	assert.equal(decision.type, "complete_order");
	assert.equal(decision.set.status, "completed");
	assert.equal(decision.set.spxTrackingNumber, TRACKING_CODES.delivered);
	assert.equal(decision.set.spxSyncNote, buildSpxSyncNote(snapshotFrom(deliveredFixture)));
	assert.equal(decision.set.adminNotes, "manual prefix\nmanual suffix");
});

await test("updates and completes despite malformed legacy markers", () => {
	const malformedNotes = `${SPX_NOTES_START_MARKER}\nmanual cleanup required`;
	const decision = decideSuccessfulSpxSync(
		eligibleOrder({
			adminNotes: malformedNotes,
			spxSyncError: SPX_SYNC_ERROR_CODES.TIMEOUT,
		}),
		snapshotFrom(deliveredFixture)
	);
	assert.equal(decision.type, "complete_order");
	assert.equal(decision.set.status, "completed");
	assert.equal(typeof decision.set.spxSyncNote, "string");
	assert.equal(Object.hasOwn(decision.set, "adminNotes"), false);
	assert.deepEqual(decision.unset, ["spxSyncError"]);
	assert.equal(decision.attentionErrorCode, SPX_SYNC_ERROR_CODES.MARKER_ERROR);
});

await test("provider errors preserve the last successful notes", () => {
	const order = eligibleOrder({
		adminNotes: `${SPX_NOTES_START_MARKER}\nlegacy\n${SPX_NOTES_END_MARKER}`,
		spxSyncNote: "last successful snapshot",
	});
	const decision = decideFailedSpxSync(order, SPX_SYNC_ERROR_CODES.TIMEOUT);
	assert.deepEqual(decision.set, { spxSyncError: SPX_SYNC_ERROR_CODES.TIMEOUT });
	assert.equal(Object.hasOwn(decision.set, "adminNotes"), false);
	assert.equal(Object.hasOwn(decision.set, "spxSyncNote"), false);
});

await test("builds one atomic cancellation decision only for canonical Return/Returned", () => {
	const cancelSnapshot = snapshotFrom(returnedFixture, TRACKING_CODES.returned);
	assert.equal(cancelSnapshot.shouldCancel, true);
	const note = buildSpxSyncNote(cancelSnapshot);
	assert.equal(
		note.split("\n")[0],
		"tracking order status: Return / Returned - Đơn hàng đã hoàn trả thành công"
	);

	const freshOrder = eligibleOrder({ trackingNumber: TRACKING_CODES.returned });
	const freshDecision = decideSuccessfulSpxSync(freshOrder, cancelSnapshot);
	assert.equal(freshDecision.type, "cancel_order");
	assert.equal(freshDecision.shouldMutate, true);
	assert.equal(freshDecision.set.status, "cancelled");
	assert.equal(freshDecision.set.spxTrackingStatus, "Return / Returned");
	assert.equal(freshDecision.set.spxSyncNote, note);
});

await test("keeps Return/Returning in_transit and never cancels on description text alone", () => {
	const returningSnapshot = snapshotFrom(returningFixture, TRACKING_CODES.returning);
	assert.equal(returningSnapshot.shouldCancel, false);
	const returningDecision = decideSuccessfulSpxSync(
		eligibleOrder({ trackingNumber: TRACKING_CODES.returning }),
		returningSnapshot
	);
	assert.notEqual(returningDecision.type, "cancel_order");
	assert.equal(Object.hasOwn(returningDecision.set, "status"), false);

	const descriptionOnlySnapshot = snapshotFrom(
		descriptionOnlyReturnFixture,
		TRACKING_CODES.delivered
	);
	assert.equal(descriptionOnlySnapshot.shouldCancel, false);
	const descriptionOnlyDecision = decideSuccessfulSpxSync(
		eligibleOrder(),
		descriptionOnlySnapshot
	);
	assert.notEqual(descriptionOnlyDecision.type, "cancel_order");
	assert.equal(Object.hasOwn(descriptionOnlyDecision.set, "status"), false);
});

await test("reconciles a stored Return/Returned order to cancelled even with unchanged metadata and note", () => {
	const cancelSnapshot = snapshotFrom(returnedFixture, TRACKING_CODES.returned);
	const note = buildSpxSyncNote(cancelSnapshot);
	const alreadyReconciledLookingOrder = eligibleOrder({
		trackingNumber: TRACKING_CODES.returned,
		spxSyncNote: note,
		spxTrackingNumber: cancelSnapshot.trackingNumber,
		spxTrackingStatus: cancelSnapshot.status,
		spxTrackingEventCode: cancelSnapshot.eventCode,
		spxTrackingEventAt: cancelSnapshot.eventAt,
	});
	const decision = decideSuccessfulSpxSync(alreadyReconciledLookingOrder, cancelSnapshot);
	assert.equal(decision.type, "cancel_order");
	assert.equal(decision.shouldMutate, true);
	assert.equal(decision.set.status, "cancelled");
});

await test("enforces bounded published-only discovery and bounded concurrency", async () => {
	assert.equal(SANITY_DRAFT_ORDERS_QUERY.includes('_type == "ordersLighter"'), true);
	assert.equal(SANITY_DRAFT_ORDERS_QUERY.includes('_id in path("drafts.**")'), true);
	assert.equal(SANITY_DRAFT_ORDERS_QUERY.includes("{\n  ...\n}"), true);
	assert.equal(SANITY_DRAFT_ORDERS_QUERY.includes("status =="), false);
	assert.equal(SANITY_DRAFT_ORDERS_QUERY.includes("trackingNumber"), false);
	assert.equal(SPX_ELIGIBLE_ORDERS_QUERY.includes('!(_id in path("drafts.**"))'), true);
	assert.equal(SPX_ELIGIBLE_ORDERS_QUERY.includes("[0...11]"), true);
	assert.equal(SANITY_DRAFT_ORDERS_QUERY.includes("[0...9]"), true);
	assert.equal(SPX_ELIGIBLE_ORDERS_QUERY.includes("spxSyncNote"), true);

	let active = 0;
	let maxActive = 0;
	const results = await mapWithConcurrency([1, 2, 3, 4, 5, 6], 2, async (value) => {
		active += 1;
		maxActive = Math.max(maxActive, active);
		await new Promise((resolve) => setTimeout(resolve, 2));
		active -= 1;
		return value * 2;
	});
	assert.deepEqual(results, [2, 4, 6, 8, 10, 12]);
	assert.equal(maxActive, 2);
});

await test("builds a revision-guarded atomic draft publish transaction", () => {
	const draft = draftOrder("publish-me", {
		customCompleteField: { nested: ["preserved"] },
	});
	const mutations = buildDraftPublishMutations(draft);
	assert.equal(getPublishedOrderId(draft._id), "publish-me");
	assert.equal(getPublishedOrderId("publish-me"), null);
	assert.deepEqual(mutations[0], {
		patch: {
			id: "drafts.publish-me",
			ifRevisionID: "revision-publish-me",
			set: { spxCronPublishGuard: "revision-publish-me" },
		},
	});
	assert.equal(mutations[1].createOrReplace._id, "publish-me");
	assert.equal(mutations[1].createOrReplace._type, "ordersLighter");
	assert.deepEqual(mutations[1].createOrReplace.customCompleteField, {
		nested: ["preserved"],
	});
	assert.equal("_rev" in mutations[1].createOrReplace, false);
	assert.equal("_updatedAt" in mutations[1].createOrReplace, false);
	assert.deepEqual(mutations[2], { delete: { id: "drafts.publish-me" } });
	assert.throws(
		() => buildDraftPublishMutations({ ...draft, _type: "otherType" }),
		/INVALID_ORDERS_LIGHTER_DRAFT/
	);
	assert.throws(
		() => buildDraftPublishMutations({ ...draft, _id: "published-id" }),
		/INVALID_ORDERS_LIGHTER_DRAFT/
	);
});

await test("runs cleanly with no drafts and no eligible SPX orders", async () => {
	let publishCalls = 0;
	let alertCalls = 0;
	const result = await runAuthorizedSpxSync(
		authorizedRunInput({
			getDraftOrders: async () => [],
			publishDraftOrder: async () => {
				publishCalls += 1;
			},
			getEligibleOrders: async () => [],
			processEligibleOrder: async () => {
				throw new Error("No order should be processed");
			},
			sendAlert: async (failures) => {
				alertCalls += 1;
				assert.deepEqual(failures, []);
				return { status: "not_required" };
			},
		})
	);
	assert.equal(result.httpStatus, 200);
	assert.deepEqual(result.publishing, {
		queried: 0,
		attempted: 0,
		published: 0,
		failed: 0,
	});
	assert.equal(result.summary.checked, 0);
	assert.equal(publishCalls, 0);
	assert.equal(alertCalls, 1);
});

await test("publishes drafts before SPX discovery so new records participate", async () => {
	const drafts = [draftOrder("new-a"), draftOrder("new-b")];
	const published = [];
	const processed = [];
	const result = await runAuthorizedSpxSync(
		authorizedRunInput({
			getDraftOrders: async () => drafts,
			publishDraftOrder: async (draft) => {
				published.push(getPublishedOrderId(draft._id));
			},
			getEligibleOrders: async () => {
				assert.deepEqual(published.sort(), ["new-a", "new-b"]);
				return [eligibleOrder({ _id: "new-a" })];
			},
			processEligibleOrder: async (order) => {
				processed.push(order._id);
				return processedOrderResult(order._id);
			},
			sendAlert: async (failures) => {
				assert.deepEqual(failures, []);
				return { status: "not_required" };
			},
		})
	);
	assert.equal(result.httpStatus, 200);
	assert.deepEqual(result.publishing, {
		queried: 2,
		attempted: 2,
		published: 2,
		failed: 0,
	});
	assert.deepEqual(processed, ["new-a"]);
	assert.equal(result.summary.queried, 1);
	assert.equal(result.summary.checked, 1);
});

await test("bounds concurrent Sanity draft publish mutations", async () => {
	let active = 0;
	let maxActive = 0;
	const result = await runAuthorizedSpxSync(
		authorizedRunInput({
			getDraftOrders: async () =>
				Array.from({ length: 7 }, (_, index) => draftOrder(`bounded-${index}`)),
			publishDraftOrder: async () => {
				active += 1;
				maxActive = Math.max(maxActive, active);
				await new Promise((resolve) => setTimeout(resolve, 2));
				active -= 1;
			},
			getEligibleOrders: async () => [],
			processEligibleOrder: async () => {
				throw new Error("No order should be processed");
			},
			sendAlert: async () => ({ status: "not_required" }),
		})
	);
	assert.equal(result.publishing.published, 7);
	assert.equal(maxActive, 3);
});

await test("continues SPX work after a draft conflict and returns compact non-PII failure output", async () => {
	const drafts = [draftOrder("conflict"), draftOrder("published")];
	let spxDiscoveryCalls = 0;
	let spxProcessCalls = 0;
	let alertCalls = 0;
	const result = await runAuthorizedSpxSync(
		authorizedRunInput({
			getDraftOrders: async () => drafts,
			publishDraftOrder: async (draft) => {
				if (draft._id === "drafts.conflict") {
					const error = new Error("synthetic conflict");
					error.statusCode = 409;
					throw error;
				}
			},
			getEligibleOrders: async () => {
				spxDiscoveryCalls += 1;
				return [eligibleOrder({ _id: "published" })];
			},
			processEligibleOrder: async (order) => {
				spxProcessCalls += 1;
				return processedOrderResult(order._id);
			},
			sendAlert: async (failures, summary, publishing) => {
				alertCalls += 1;
				assert.equal(failures.length, 1);
				assert.equal(failures[0].phase, "sanity_publish");
				assert.equal(
					failures[0].errorCode,
					SPX_SYNC_ERROR_CODES.SANITY_DRAFT_REVISION_CONFLICT
				);
				assert.equal(summary.failed, 1);
				assert.equal(publishing.failed, 1);
				return { status: "sent" };
			},
		})
	);
	assert.equal(result.httpStatus, 500);
	assert.equal(result.error, "sanity_publish_failed");
	assert.equal(spxDiscoveryCalls, 1);
	assert.equal(spxProcessCalls, 1);
	assert.equal(alertCalls, 1);
	assert.deepEqual(result.publishing, {
		queried: 2,
		attempted: 2,
		published: 1,
		failed: 1,
	});
	assert.equal(result.results[0].orderId, "conflict");
	assert.equal(result.results[0].result, "draft_publish_conflict");
	const compactOutput = JSON.stringify(result);
	assert.equal(compactOutput.includes("Must not appear"), false);
	assert.equal(compactOutput.includes("0900000000"), false);
	assert.equal(compactOutput.includes("orderItems"), false);
});

await test("aborts after draft discovery failure and sends one Sanity publish alert", async () => {
	let publishCalls = 0;
	let spxDiscoveryCalls = 0;
	let alertCalls = 0;
	const result = await runAuthorizedSpxSync(
		authorizedRunInput({
			getDraftOrders: async () => {
				throw new Error("synthetic draft query failure");
			},
			publishDraftOrder: async () => {
				publishCalls += 1;
			},
			getEligibleOrders: async () => {
				spxDiscoveryCalls += 1;
				return [];
			},
			processEligibleOrder: async () => {
				throw new Error("No order should be processed");
			},
			sendAlert: async (failures) => {
				alertCalls += 1;
				assert.deepEqual(failures, [
					{
						phase: "sanity_publish",
						errorCode: SPX_SYNC_ERROR_CODES.SANITY_DRAFT_QUERY_ERROR,
					},
				]);
				return { status: "sent" };
			},
		})
	);
	assert.equal(result.httpStatus, 500);
	assert.equal(result.error, "sanity_draft_query_failed");
	assert.equal(result.summary.failed, 1);
	assert.equal(publishCalls, 0);
	assert.equal(spxDiscoveryCalls, 0);
	assert.equal(alertCalls, 1);
});

await test("processes a bounded backlog after publishing without capacity alerts", async () => {
	let processCalls = 0;
	let alertCalls = 0;
	const result = await runAuthorizedSpxSync(
		authorizedRunInput({
			getDraftOrders: async () => [draftOrder("capacity")],
			publishDraftOrder: async () => undefined,
			getEligibleOrders: async () =>
				Array.from({ length: 26 }, (_, index) =>
					eligibleOrder({ _id: `capacity-${index}` })
				),
			processEligibleOrder: async () => {
				processCalls += 1;
				return processedOrderResult("unexpected");
			},
			sendAlert: async (failures, _summary, publishing) => {
				alertCalls += 1;
				assert.deepEqual(failures, []);
				assert.equal(publishing.published, 1);
				return { status: "not_required" };
			},
		})
	);
	assert.equal(result.httpStatus, 200);
	assert.equal(result.error, undefined);
	assert.equal(result.hasMore, true);
	assert.equal(result.summary.queried, 26);
	assert.equal(result.publishing.published, 1);
	assert.equal(processCalls, SPX_ORDER_BATCH_SIZE);
	assert.equal(alertCalls, 1);

	const combined = await runAuthorizedSpxSync(
		authorizedRunInput({
			getDraftOrders: async () => [draftOrder("capacity-failure")],
			publishDraftOrder: async () => {
				throw new Error("synthetic publish failure before capacity check");
			},
			getEligibleOrders: async () =>
				Array.from({ length: 26 }, (_, index) =>
					eligibleOrder({ _id: `combined-capacity-${index}` })
				),
			processEligibleOrder: async (order) => processedOrderResult(order._id),
			sendAlert: async () => ({ status: "sent" }),
		})
	);
	assert.equal(combined.httpStatus, 500);
	assert.equal(combined.error, "sanity_publish_failed");
	assert.equal(combined.hasMore, true);
});

await test("combines draft-publish and SPX failures into one alert and prefers HTTP 500", async () => {
	let alertCalls = 0;
	const result = await runAuthorizedSpxSync(
		authorizedRunInput({
			getDraftOrders: async () => [draftOrder("publish-failure")],
			publishDraftOrder: async () => {
				throw new Error("synthetic publish failure");
			},
			getEligibleOrders: async () => [eligibleOrder({ _id: "spx-failure" })],
			processEligibleOrder: async (order) =>
				processedOrderResult(order._id, {
					result: {
						orderId: order._id,
						result: "provider_error",
						errorCode: SPX_SYNC_ERROR_CODES.TIMEOUT,
					},
					unchanged: 0,
					failed: 1,
					attentionRequired: 1,
					transientProviderFailure: true,
					failures: [
						{
							phase: "spx_api",
							errorCode: SPX_SYNC_ERROR_CODES.TIMEOUT,
							orderId: order._id,
						},
					],
				}),
			sendAlert: async (failures) => {
				alertCalls += 1;
				assert.deepEqual(
					new Set(failures.map((failure) => failure.phase)),
					new Set(["sanity_publish", "spx_api"])
				);
				return { status: "sent" };
			},
		})
	);
	assert.equal(result.httpStatus, 500);
	assert.equal(result.error, "sanity_publish_failed");
	assert.equal(result.summary.failed, 2);
	assert.equal(result.summary.attentionRequired, 2);
	assert.equal(alertCalls, 1);
});

await test("aggregates malformed legacy markers as non-provider attention", async () => {
	let observedFailures = [];
	const result = await runAuthorizedSpxSync(
		authorizedRunInput({
			getDraftOrders: async () => [],
			publishDraftOrder: async () => {
				throw new Error("No draft publish expected");
			},
			getEligibleOrders: async () => [eligibleOrder({ _id: "marker-attention" })],
			processEligibleOrder: async (order) =>
				processedOrderResult(order._id, {
					result: {
						orderId: order._id,
						result: "completed",
						errorCode: SPX_SYNC_ERROR_CODES.MARKER_ERROR,
					},
					changed: 1,
					completed: 1,
					unchanged: 0,
					attentionRequired: 1,
					failures: [
						{
							phase: "orchestration",
							errorCode: SPX_SYNC_ERROR_CODES.MARKER_ERROR,
							orderId: order._id,
						},
					],
				}),
			sendAlert: async (failures) => {
				observedFailures = failures;
				return { status: "sent" };
			},
		})
	);
	assert.equal(result.httpStatus, 200);
	assert.equal(result.summary.changed, 1);
	assert.equal(result.summary.completed, 1);
	assert.equal(result.summary.failed, 0);
	assert.equal(result.summary.attentionRequired, 1);
	assert.equal(observedFailures[0].errorCode, SPX_SYNC_ERROR_CODES.MARKER_ERROR);
});

await test("aggregates cancelled orders into the cron summary with a compact Return/Returned result", async () => {
	let alertCalls = 0;
	const result = await runAuthorizedSpxSync(
		authorizedRunInput({
			getDraftOrders: async () => [],
			publishDraftOrder: async () => {
				throw new Error("No draft publish expected");
			},
			getEligibleOrders: async () => [eligibleOrder({ _id: "return-cancelled" })],
			processEligibleOrder: async (order) =>
				processedOrderResult(order._id, {
					result: {
						orderId: order._id,
						result: "cancelled",
						spxStatus: "Return / Returned",
					},
					changed: 1,
					cancelled: 1,
					unchanged: 0,
				}),
			sendAlert: async () => {
				alertCalls += 1;
				return { status: "not_required" };
			},
		})
	);
	assert.equal(result.httpStatus, 200);
	assert.equal(result.summary.queried, 1);
	assert.equal(result.summary.changed, 1);
	assert.equal(result.summary.cancelled, 1);
	assert.equal(result.summary.completed, 0);
	assert.deepEqual(result.results, [
		{ orderId: "return-cancelled", result: "cancelled", spxStatus: "Return / Returned" },
	]);
	assert.equal(alertCalls, 1);
});

await test("strips crafted SPX metadata from order creation input", () => {
	const sanitized = stripServerManagedSpxFields({
		customerName: "Synthetic",
		spxSyncNote: "injected automated snapshot",
		spxTrackingNumber: TRACKING_CODES.delivered,
		spxTrackingStatus: "Delivered",
		spxTrackingEventCode: "F980",
		spxTrackingEventAt: "2026-01-01T00:00:00.000Z",
		spxSyncError: SPX_SYNC_ERROR_CODES.TIMEOUT,
	});
	assert.deepEqual(sanitized, { customerName: "Synthetic" });
});

await test("classifies auth, HTTP policies, revision conflicts, and Sanity timeouts", () => {
	const compare = (left, right) => left === right;
	assert.equal(authorizeSpxCronRequest("GET", "secret", "secret", compare), "method_not_allowed");
	assert.equal(authorizeSpxCronRequest("POST", undefined, "secret", compare), "server_misconfigured");
	assert.equal(authorizeSpxCronRequest("POST", "secret", "wrong", compare), "unauthorized");
	assert.equal(authorizeSpxCronRequest("POST", "secret", "secret", compare), "authorized");
	assert.equal(getSpxSyncHttpStatus({}), 200);
	assert.equal(getSpxSyncHttpStatus({ capacityOverflow: true }), 409);
	assert.equal(getSpxSyncHttpStatus({ sanityFailure: true }), 500);
	assert.equal(getSpxSyncHttpStatus({ transientProviderFailure: true }), 502);
	assert.equal(
		classifySanityError({ statusCode: 409 }, "update"),
		SPX_SYNC_ERROR_CODES.SANITY_REVISION_CONFLICT
	);
	assert.equal(
		classifySanityError({ response: { statusCode: 409 } }, "draft_publish"),
		SPX_SYNC_ERROR_CODES.SANITY_DRAFT_REVISION_CONFLICT
	);
	assert.equal(
		classifySanityError({ name: "AbortError" }, "draft_query"),
		SPX_SYNC_ERROR_CODES.SANITY_DRAFT_QUERY_TIMEOUT
	);
	assert.equal(
		classifySanityError({ message: "request timed out" }, "draft_publish"),
		SPX_SYNC_ERROR_CODES.SANITY_DRAFT_PUBLISH_TIMEOUT
	);
	assert.equal(
		classifySanityError({ message: "request timeout" }, "query"),
		SPX_SYNC_ERROR_CODES.SANITY_QUERY_TIMEOUT
	);
	assert.equal(
		classifySanityError({ name: "AbortError" }, "update"),
		SPX_SYNC_ERROR_CODES.SANITY_UPDATE_TIMEOUT
	);
	assert.equal(
		classifySanityError(
			{ code: "ESOCKETTIMEDOUT", message: "Socket timed out on request" },
			"query"
		),
		SPX_SYNC_ERROR_CODES.SANITY_QUERY_TIMEOUT
	);
});

await test("formats one bounded HTML-safe Telegram alert with ten-order cap", () => {
	const failures = Array.from({ length: 14 }, (_, index) => ({
		phase: index % 2 ? "spx_api" : "sanity_update",
		errorCode: index % 2 ? SPX_SYNC_ERROR_CODES.TIMEOUT : SPX_SYNC_ERROR_CODES.SANITY_UPDATE_ERROR,
		orderId: `order-${index}<unsafe>`,
		orderNumber: `ORDER-${index}<unsafe>`,
	}));
	const message = formatSpxSyncErrorMessage({
		runTime: new Date("2026-08-28T10:00:00.000Z"),
		environment: "production<script>",
		summary: {
			queried: 14,
			checked: 14,
			changed: 2,
			completed: 1,
			cancelled: 2,
			unchanged: 0,
			skipped: 0,
			failed: 14,
			attentionRequired: 14,
		},
		publishing: {
			queried: 3,
			attempted: 3,
			published: 2,
			failed: 1,
		},
		failures,
	});
	assert.equal(message.length <= 3500, true);
	assert.equal(message.includes("<script>"), false);
	assert.equal(message.includes("&lt;unsafe&gt;"), true);
	assert.equal(message.includes("4 additional affected order(s) omitted"), true);
	assert.equal((message.match(/<a href=/g) || []).length, 10);
	assert.equal(message.includes("publishing: 3 queried / 3 attempted / 2 published / 1 failed"), true);
	assert.equal(message.includes("2 cancelled"), true);
});

await test("groups multiple failure categories for the same affected order", () => {
	const failures = Array.from({ length: 6 }, (_, index) => [
		{
			phase: "spx_api",
			errorCode: SPX_SYNC_ERROR_CODES.TIMEOUT,
			orderId: `order-${index}`,
		},
		{
			phase: "sanity_update",
			errorCode: SPX_SYNC_ERROR_CODES.SANITY_UPDATE_ERROR,
			orderId: `order-${index}`,
		},
	]).flat();
	const message = formatSpxSyncErrorMessage({
		runTime: new Date("2026-08-28T10:00:00.000Z"),
		environment: "production",
		summary: {
			queried: 6,
			checked: 6,
			changed: 0,
			completed: 0,
			cancelled: 0,
			unchanged: 0,
			skipped: 0,
			failed: 6,
			attentionRequired: 6,
		},
		failures,
	});
	assert.equal((message.match(/<a href=/g) || []).length, 6);
	assert.equal(message.includes("additional affected order"), false);
	assert.equal(message.includes("SPX_TIMEOUT, SANITY_UPDATE_ERROR"), true);
});

await test("validates dedicated server-only Telegram credentials", () => {
	const validToken = `123456:${"A".repeat(35)}`;
	assert.equal(validateTelegramCredentials(validToken, "-100123").isValid, true);
	assert.equal(validateTelegramCredentials("bad", "chat").isValid, false);
});

await test("creates a cold-start checkpoint through mocked Sanity and classifies failures safely", async () => {
	const keys = ["NEXT_PUBLIC_SANITY_PROJECT_ID", "NEXT_PUBLIC_SANITY_DATASET", "SANITY_TOKEN"];
	const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
	Object.assign(process.env, {
		NEXT_PUBLIC_SANITY_PROJECT_ID: "fixture",
		NEXT_PUBLIC_SANITY_DATASET: "test",
		SANITY_TOKEN: "synthetic-token",
	});
	try {
		const requests = [];
		const repository = createSpxRepository(async (input, init) => {
			requests.push({ input: String(input), init });
			if (init.method === "GET") return Response.json({ result: null });
			const { mutations } = JSON.parse(init.body);
			return Response.json({
				results: [{
					document: { ...mutations[0].create, _rev: "synthetic-revision" },
				}],
			});
		});
		const checkpoint = await repository.readCheckpoint(1000);
		assert.equal(checkpoint._id, SPX_CHECKPOINT_ID);
		assert.equal(checkpoint.version, 1);
		assert.equal(requests.length, 2);
		assert.equal(requests[0].init.method, "GET");
		assert.equal(requests[1].init.method, "POST");
		assert.equal(JSON.parse(requests[1].init.body).mutations[0].create._id, SPX_CHECKPOINT_ID);

		for (const [phase, responseFor] of [
			["checkpoint_read", async () => new Response("sensitive response text", { status: 403 })],
			["checkpoint_create", async () => Response.json({ result: null })],
		]) {
			const failingRepository = createSpxRepository(async (_input, init) => {
				if (phase === "checkpoint_create" && init.method === "GET") {
					return Response.json({ result: null });
				}
				return phase === "checkpoint_create"
					? new Response("sensitive response text", { status: 401 })
					: responseFor();
			});
			await assert.rejects(
				failingRepository.readCheckpoint(1000),
				(error) => error.phase === phase &&
					error.statusCode === (phase === "checkpoint_read" ? 403 : 401) &&
					error.message === "SPX_CHECKPOINT_OPERATION_FAILED" &&
					!error.message.includes("sensitive"),
			);
		}

		const runtimeRepository = createSpxRepository(async () => {
			throw new TypeError("sensitive network detail", { cause: { code: "ENOTFOUND" } });
		});
		await assert.rejects(
			runtimeRepository.readCheckpoint(1000),
			(error) => error.phase === "checkpoint_read" &&
					error.errorClass === "network" &&
					error.networkReason === "dns" &&
					error.message === "SPX_CHECKPOINT_OPERATION_FAILED",
		);
		const redirectRepository = createSpxRepository(async (_input, init) => {
			assert.equal(init.redirect, "manual");
			return new Response(null, { status: 302, headers: { location: "https://redirect.invalid" } });
		});
		await assert.rejects(
			redirectRepository.readCheckpoint(1000),
			(error) => error.phase === "checkpoint_read" &&
				error.statusCode === 302 && error.errorClass === "redirect",
		);

		const invalidRepository = createSpxRepository(async (_input, init) =>
			init.method === "GET"
				? Response.json({ result: null })
				: Response.json({ results: [{ document: { _id: "unexpected" } }] }));
		await assert.rejects(
			invalidRepository.readCheckpoint(1000),
			(error) => error.phase === "checkpoint_validate" && error.errorClass === "invalid_checkpoint",
		);

		const saveRepository = createSpxRepository(async () =>
			new Response("sensitive response text", { status: 500 }));
		await assert.rejects(
			saveRepository.saveCheckpoint({
				_id: SPX_CHECKPOINT_ID, _rev: "revision", version: 1, drafts: null, orders: null,
			}, 1000),
			(error) => error.phase === "checkpoint_save" && error.statusCode === 500,
		);
	} finally {
		for (const key of keys) {
			if (original[key] === undefined) delete process.env[key];
			else process.env[key] = original[key];
		}
	}
});

await test("logs the create phase when cold-start checkpoint mutation fails", async () => {
	const keys = [
		"NEXT_PUBLIC_SANITY_PROJECT_ID",
		"NEXT_PUBLIC_SANITY_DATASET",
		"SANITY_TOKEN",
		"SPX_SYNC_TELEGRAM_BOT_TOKEN",
		"SPX_SYNC_TELEGRAM_CHAT_ID",
	];
	const originalEnv = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
	const originalConsoleError = console.error;
	const diagnosticLogs = [];
	Object.assign(process.env, {
		NEXT_PUBLIC_SANITY_PROJECT_ID: "fixture",
		NEXT_PUBLIC_SANITY_DATASET: "test",
		SANITY_TOKEN: "synthetic-token",
		SPX_SYNC_TELEGRAM_BOT_TOKEN: "",
		SPX_SYNC_TELEGRAM_CHAT_ID: "",
	});
	console.error = (...args) => diagnosticLogs.push(args.join(" "));
	try {
		const now = Date.now();
		const result = await runAuthorizedSpxSync({
			startedAt: new Date(now),
			workDeadlineAt: now + 25000,
			responseDeadlineAt: now + 29000,
			fetchImpl: async (input, init) => {
				assert.equal(init.redirect, "manual");
				return init.method === "GET"
					? Response.json({ result: null })
					: new Response("sensitive mutation response", { status: 403 });
			},
		});
		assert.equal(result.httpStatus, 500);
		assert.equal(result.error, "checkpoint_failed");
		assert.equal(result.alert.status, "not_configured");
		assert.deepEqual(diagnosticLogs.map((entry) => JSON.parse(entry)), [{
			route: "/api/cron/sync-spx-orders",
			phase: "checkpoint_create",
			statusCode: 403,
			errorClass: "http",
		}]);
		assert.equal(diagnosticLogs.join("\n").includes("sensitive"), false);
		assert.equal(diagnosticLogs.join("\n").includes("synthetic-token"), false);
	} finally {
		console.error = originalConsoleError;
		for (const key of keys) {
			if (originalEnv[key] === undefined) delete process.env[key];
			else process.env[key] = originalEnv[key];
		}
	}
});

await test("Telegram fetch reports redacted HTTP, timeout, and network diagnostics", async () => {
	const token = `123456:${"A".repeat(35)}`;
	let capturedRequest;
	const httpClient = new TelegramClient(token, async (input, init) => {
		capturedRequest = { input: String(input), init };
		return Response.json(
			{ ok: false, error_code: 401, description: "sensitive response detail" },
			{ status: 401 },
		);
	});
	const httpResult = await sendWithRetry(httpClient, "-100123", "test", {
		maxRetries: 1,
		requestTimeoutMs: 1200,
		suppressErrorLogs: true,
	});
	assert.equal(capturedRequest.init.redirect, "manual");
	assert.equal(capturedRequest.input.includes(token), true);
	assert.equal(httpResult.error, "TELEGRAM_SEND_FAILED");
	assert.deepEqual(httpResult.diagnostic, {
		statusCode: 401,
		errorCode: 401,
		errorClass: "http",
	});
	assert.equal(JSON.stringify(httpResult).includes(token), false);
	assert.equal(JSON.stringify(httpResult).includes("sensitive response detail"), false);
	const redirectClient = new TelegramClient(token, async (_input, init) => {
		assert.equal(init.redirect, "manual");
		return new Response(null, { status: 302, headers: { location: "https://redirect.invalid" } });
	});
	const redirectResult = await redirectClient.sendMessage("chat", "test");
	assert.equal(redirectResult.error, "TELEGRAM_SEND_FAILED");
	assert.deepEqual(redirectResult.diagnostic, { statusCode: 302, errorClass: "redirect" });

	const originalFetch = globalThis.fetch;
	let defaultFetchCalls = 0;
	try {
		globalThis.fetch = async (_input, init) => {
			defaultFetchCalls++;
			assert.equal(init.redirect, "manual");
			return Response.json({ ok: true, result: { message_id: 7 } });
		};
		const defaultClient = new TelegramClient(token);
		assert.equal((await defaultClient.sendMessage("chat", "test")).success, true);
		assert.equal(defaultFetchCalls, 1);
	} finally {
		globalThis.fetch = originalFetch;
	}

	for (const [error, errorClass] of [
		[new DOMException("sensitive timeout", "TimeoutError"), "timeout"],
		[new TypeError(`redirect rejected for ${token}`), "network"],
		[new TypeError("sensitive network detail", { cause: { code: "ECONNRESET" } }), "network"],
	]) {
		const client = new TelegramClient(token, async () => { throw error; });
		const result = await sendWithRetry(client, "chat", "test", {
			maxRetries: 1,
			suppressErrorLogs: true,
		});
		assert.equal(result.error, "TELEGRAM_SEND_FAILED");
		assert.equal(result.diagnostic.errorClass, errorClass);
		if (error.cause?.code === "ECONNRESET") assert.equal(result.diagnostic.networkReason, "connection_reset");
		assert.equal(JSON.stringify(result).includes(token), false);
		assert.equal(JSON.stringify(result).includes("sensitive"), false);
	}
});

await test("Sanity server adapters resolve each request's environment lazily", async () => {
	const keys = ["NEXT_PUBLIC_SANITY_PROJECT_ID", "NEXT_PUBLIC_SANITY_DATASET", "SANITY_TOKEN"];
	const originalEnv = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
	try {
		const sanity = await import("../api-client/sanity-server.ts");
		const keychain = await import("../api-client/keychain-server.ts");
		for (const [suffix, token] of [["first", "synthetic-token-first"], ["second", "synthetic-token-second"]]) {
			process.env.NEXT_PUBLIC_SANITY_PROJECT_ID = `fixture-${suffix}`;
			process.env.NEXT_PUBLIC_SANITY_DATASET = `dataset-${suffix}`;
			process.env.SANITY_TOKEN = token;
			for (const client of [
				sanity.getSanityServerClient(),
				sanity.default,
				keychain.getKeychainServerClient(),
			]) {
				const config = client.config();
				assert.equal(config.projectId, `fixture-${suffix}`);
				assert.equal(config.dataset, `dataset-${suffix}`);
				assert.equal(config.token, token);
			}
		}
	} finally {
		for (const key of keys) {
			if (originalEnv[key] === undefined) delete process.env[key];
			else process.env[key] = originalEnv[key];
		}
	}
});

await test("bounds Telegram retries, request timeout, and insufficient budget", async () => {
	let attempts = 0;
	let observedTimeout = 0;
	const client = {
		sendMessage: async (_chatId, _message, options) => {
			attempts += 1;
			observedTimeout = options.requestTimeoutMs;
			return attempts === 1
				? { success: false, error: "synthetic" }
				: { success: true, messageId: 1 };
		},
	};
	const result = await sendWithRetry(client, "1", "message", {
		maxRetries: 2,
		baseDelayMs: 1,
		requestTimeoutMs: 50,
		deadlineAt: Date.now() + 500,
		suppressErrorLogs: true,
	});
	assert.equal(result.success, true);
	assert.equal(attempts, 2);
	assert.equal(observedTimeout <= 50, true);

	let exhaustedAttempts = 0;
	const exhausted = await sendWithRetry(
		{
			sendMessage: async () => {
				exhaustedAttempts += 1;
				return { success: false };
			},
		},
		"1",
		"message",
		{ deadlineAt: Date.now() - 1, suppressErrorLogs: true }
	);
	assert.equal(exhausted.error, "TELEGRAM_BUDGET_EXHAUSTED");
	assert.equal(exhaustedAttempts, 0);
});

await test("keeps route auth before external calls and Sanity mutations guarded/change-only", async () => {
	const routeSource = await readFile(
		path.join(repositoryRoot, "pages/api/cron/sync-spx-orders.ts"),
		"utf8"
	);
	const sanitySource = await readFile(
		path.join(repositoryRoot, "api-client/spx-sync.ts"),
		"utf8"
	);
	assert.equal(
		routeSource.indexOf("authorizeSpxCronRequest") <
			routeSource.lastIndexOf("runAuthorizedSpxSync({"),
		true
	);
	assert.equal(sanitySource.includes("visibility=sync"), true);
	assert.equal(sanitySource.includes("buildDraftPublishMutations(draft)"), true);
	assert.equal(sanitySource.includes("ifRevisionID: order._rev"), true);
	assert.equal(sanitySource.includes("returnDocuments = false"), true);
	assert.equal(sanitySource.includes("if (!decision.shouldMutate) return Promise.resolve(null)"), true);
});

await test("counts all cron transport attempts including init, failed lookups, writes and alerts", async () => {
	const savedEnv = { ...process.env };
	const originalConsoleError = console.error;
	const diagnosticLogs = [];
	console.error = (...args) => diagnosticLogs.push(args.join(" "));
	Object.assign(process.env, {
		NEXT_PUBLIC_SANITY_PROJECT_ID: "fixture", NEXT_PUBLIC_SANITY_DATASET: "test",
		SANITY_TOKEN: "synthetic-token",
		SPX_SYNC_TELEGRAM_BOT_TOKEN: "123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghi",
		SPX_SYNC_TELEGRAM_CHAT_ID: "-1001234567890",
	});
	let calls = 0;
	let telegramCalls = 0;
	let checkpointSaved = false;
	let checkpoint = null;
	const fetchImpl = async (input, init) => {
		calls++;
		assert.equal(init.redirect, "manual", "redirect hops must not escape accounting");
		const url = new URL(input);
		if (url.hostname === "spx.vn") return new Response("temporary", { status: 503 });
		if (url.hostname === "api.telegram.org") {
			telegramCalls++;
			return new Response("temporary", { status: 503 });
		}
		assert.equal(url.hostname, "fixture.api.sanity.io");
		if (url.pathname.includes("/query/")) {
			const query = url.searchParams.get("query");
			if (query.includes("_id == $id")) return Response.json({ result: checkpoint });
			if (query.includes('!(_id in path("drafts.**"))')) {
				return Response.json({ result: Array.from({ length: SPX_ORDER_BATCH_SIZE + 1 }, (_, i) =>
					eligibleOrder({ _id: `order-${String(i).padStart(2, "0")}` })) });
			}
			return Response.json({ result: Array.from({ length: SPX_DRAFT_BATCH_SIZE + 1 }, (_, i) => draftOrder(`draft-${i}`)) });
		}
		const { mutations } = JSON.parse(init.body);
		if (mutations[0].create) {
			checkpoint = { ...mutations[0].create, _rev: "initial" };
			return Response.json({ results: [{ document: checkpoint }] });
		}
		const patch = mutations[0].patch;
		assert.ok(patch.ifRevisionID);
		if (patch.id === SPX_CHECKPOINT_ID) {
			checkpointSaved = true;
			checkpoint = { ...checkpoint, ...patch.set, _rev: "next" };
		}
		return Response.json({ results: [] });
	};
	try {
		const now = Date.now();
		const result = await runAuthorizedSpxSync({
			startedAt: new Date(now), workDeadlineAt: now + 25000, responseDeadlineAt: now + 29000, fetchImpl,
		});
		assert.equal(result.httpStatus, 502);
		assert.equal(result.hasMore, true);
		assert.equal(result.publishing.attempted, 8);
		assert.equal(result.summary.checked, 10);
		assert.equal(telegramCalls, 2);
		assert.equal(calls, 45);
		assert.equal(checkpointSaved, true);
		assert.equal(checkpoint.orders.id, "order-09");
		assert.equal(checkpoint.drafts.id, "drafts.draft-7");
		assert.equal(result.alert.status, "failed");
		assert.equal(result.alert.errorCode, "TELEGRAM_SEND_FAILED");
		const telegramDiagnostic = diagnosticLogs.map((entry) => JSON.parse(entry))
			.find((entry) => entry.phase === "telegram_alert");
		assert.deepEqual(telegramDiagnostic, {
			route: "/api/cron/sync-spx-orders",
			phase: "telegram_alert",
			statusCode: 503,
			errorClass: "http",
		});
		assert.equal(diagnosticLogs.join("\n").includes("synthetic-token"), false);
		assert.equal(diagnosticLogs.join("\n").includes("0900000000"), false);
		const budget = createSpxBudget(async () => new Response());
		for (let i = 0; i < 45; i++) await budget.fetch("https://fixture.test");
		assert.throws(() => budget.fetch("https://fixture.test"), /BUDGET_EXHAUSTED/);
		assert.equal(budget.used, 45);
	} finally {
		console.error = originalConsoleError;
		for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
		Object.assign(process.env, savedEnv);
	}
});

await test("saved cursors reach persistent later candidates after cold starts and wrap safely", async () => {
	let checkpoint = { _id: SPX_CHECKPOINT_ID, _rev: "r0", version: 1, drafts: null, orders: null };
	const orders = Array.from({ length: 23 }, (_, i) => eligibleOrder({ _id: `order-${String(i).padStart(2, "0")}` }));
	const drafts = Array.from({ length: 18 }, (_, i) => draftOrder(`draft-${String(i).padStart(2, "0")}`));
	const checked = [];
	const attempted = [];
	const page = (items, cursor, limit) => items.filter((item) =>
		item._createdAt <= cursor.cutoff &&
		(item._createdAt > cursor.createdAt || (item._createdAt === cursor.createdAt && item._id > cursor.id))
	).slice(0, limit + 1);
	const run = () => runAuthorizedSpxSync(authorizedRunInput({
		readCheckpoint: async () => structuredClone(checkpoint),
		saveCheckpoint: async (next) => {
			assert.equal(next._rev, checkpoint._rev);
			checkpoint = structuredClone({ ...next, _rev: `${checkpoint._rev}x` });
		},
		getDraftOrders: async (_, cursor) => page(drafts, cursor, 8),
		getEligibleOrders: async (_, cursor) => page(orders, cursor, 10),
		publishDraftOrder: async (draft) => { attempted.push(draft._id); throw new Error("persistent failure"); },
		processEligibleOrder: async (order) => { checked.push(order._id); return processedOrderResult(order._id); },
		sendAlert: async () => ({ status: "sent" }),
	}));
	assert.equal((await run()).hasMore, true);
	assert.equal((await run()).hasMore, true);
	assert.equal((await run()).hasMore, false);
	assert.deepEqual(checked, orders.map((order) => order._id));
	assert.deepEqual(attempted, drafts.map((draft) => draft._id));
	assert.equal(checkpoint.orders, null);
	assert.equal(checkpoint.drafts, null);
	await run();
	assert.equal(checked[23], "order-00");
});

await test("deadline deferral does not advance over untouched rows or create provider failures", async () => {
	const originalNow = Date.now;
	let time = originalNow();
	const now = time;
	const orders = Array.from({ length: 11 }, (_, i) => eligibleOrder({ _id: `order-${i}` }));
	let checkpoint;
	try {
		Date.now = () => time;
		const result = await runAuthorizedSpxSync({
			...authorizedRunInput({
				getDraftOrders: async () => [],
				getEligibleOrders: async () => orders,
				processEligibleOrder: async (order) => {
					time = now + 25000;
					return processedOrderResult(order._id);
				},
				saveCheckpoint: async (next) => { checkpoint = next; },
				sendAlert: async (failures) => { assert.deepEqual(failures, []); return { status: "not_required" }; },
			}),
			startedAt: new Date(now),
		});
		assert.equal(result.httpStatus, 200);
		assert.equal(result.hasMore, true);
		assert.equal(result.summary.checked, 1);
		assert.equal(checkpoint.orders.id, "order-0");
	} finally { Date.now = originalNow; }
});

await test("checkpoint read and stale writes fail closed without claiming saved progress", async () => {
	const originalConsoleError = console.error;
	const diagnosticLogs = [];
	console.error = (...args) => diagnosticLogs.push(args.join(" "));
	try {
		for (const phase of ["readCheckpoint", "saveCheckpoint"]) {
			let saved = false;
			const result = await runAuthorizedSpxSync(authorizedRunInput({
				getDraftOrders: async () => [],
				getEligibleOrders: async () => [],
				saveCheckpoint: async () => { saved = true; },
				[phase]: async () => {
					throw Object.assign(new Error("cursor=private customer=0900000000"), { statusCode: 409 });
				},
				sendAlert: async (failures) => {
					assert.equal(failures[0].errorCode, SPX_SYNC_ERROR_CODES.CHECKPOINT_ERROR);
					return { status: "failed", errorCode: "TELEGRAM_SEND_FAILED" };
				},
			}));
			assert.equal(result.httpStatus, 500);
			assert.equal(result.error, "checkpoint_failed");
			assert.equal(result.alert.errorCode, "TELEGRAM_SEND_FAILED");
			assert.equal(saved, false);
		}
		const diagnostics = diagnosticLogs.map((entry) => JSON.parse(entry));
		assert.deepEqual(diagnostics.map((entry) => entry.phase), ["checkpoint_read", "checkpoint_save"]);
		assert.deepEqual(diagnostics.map((entry) => entry.statusCode), [409, 409]);
		assert.equal(diagnosticLogs.join("\n").includes("private"), false);
		assert.equal(diagnosticLogs.join("\n").includes("0900000000"), false);
	} finally {
		console.error = originalConsoleError;
	}
});

await test("logs unexpected order orchestration failures without order data", async () => {
	const originalConsoleError = console.error;
	const diagnosticLogs = [];
	console.error = (...args) => diagnosticLogs.push(args.join(" "));
	try {
		const result = await runAuthorizedSpxSync(authorizedRunInput({
			getDraftOrders: async () => [],
			getEligibleOrders: async () => [eligibleOrder({ _id: "private-order-id", orderNumber: "PRIVATE-ORDER" })],
			processEligibleOrder: async () => { throw new Error("customer=0900000000 cursor=private"); },
			sendAlert: async () => ({ status: "sent" }),
		}));
		assert.equal(result.httpStatus, 500);
		assert.equal(result.error, "orchestration_failed");
		assert.deepEqual(diagnosticLogs.map((entry) => JSON.parse(entry).phase), ["orchestration"]);
		assert.equal(diagnosticLogs.join("\n").includes("private"), false);
		assert.equal(diagnosticLogs.join("\n").includes("0900000000"), false);
		assert.equal(diagnosticLogs.join("\n").includes("PRIVATE-ORDER"), false);
	} finally {
		console.error = originalConsoleError;
	}
});

await test("cron handler rejects GET and invalid credentials before any transport call", async () => {
	const originalFetch = globalThis.fetch;
	const originalSecret = process.env.SPX_SYNC_SECRET;
	let calls = 0;
	globalThis.fetch = async () => { calls++; throw new Error("Auth must precede transport"); };
	process.env.SPX_SYNC_SECRET = "synthetic-secret";
	try {
		for (const [method, headers, status] of [["GET", {}, 405], ["POST", {}, 401], ["POST", { "x-cron-secret": "wrong" }, 401]]) {
			const response = {
				headers: {},
				setHeader(name, value) { this.headers[name] = value; },
				status(code) { this.code = code; return this; },
				json(body) { this.body = body; return this; },
			};
			await cronHandler({ method, headers }, response);
			assert.equal(response.code, status);
			assert.equal(response.body.telegramAlert, "not_required");
		}
		assert.equal(calls, 0);
	} finally {
		globalThis.fetch = originalFetch;
		if (originalSecret === undefined) delete process.env.SPX_SYNC_SECRET;
		else process.env.SPX_SYNC_SECRET = originalSecret;
	}
});

console.log(`\nSPX regression passed: ${passed} deterministic checks`);
