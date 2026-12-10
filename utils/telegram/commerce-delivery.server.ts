import type { OrderLighter } from "@/models/cart";
import type { QuoteRequestForm, StoredQuoteRequest } from "@/models/quoteRequest";
import type {
	CommerceNotificationRecordType,
	CommerceTelegramNotification,
} from "@/models/telegramDelivery";
import {
	COMMERCE_TELEGRAM_TIMEOUT_MS,
	sendCommerceTelegramOnce,
	type CommerceTelegramSendOutcome,
	TelegramClient,
} from "@/utils/telegram";
import { validateTelegramCredentials } from "@/utils/telegram/validateTelegramEnv";
import { secureRandomUuid, sha256Hex } from "@/utils/worker-crypto";

const SANITY_STUDIO_DESK_URL = "https://inut-design.sanity.studio/desk";
const ALERT_TIMEOUT_MS = 3000;
const SANITY_PATCH_TIMEOUT_MS = 2500;
const MAX_CLAIM_CONFLICT_RETRIES = 3;
const MAX_RESULT_CONFLICT_RETRIES = 4;

export type CommerceSanityPatchBuilder = {
	ifRevisionId: (rev: string) => {
		set: (data: Record<string, unknown>) => {
			commit: (options?: Record<string, unknown>) => Promise<unknown>;
		};
	};
};

export type CommerceSanityClient = {
	getDocument: (id: string) => Promise<Record<string, unknown> | null | undefined>;
	patch: (id: string) => CommerceSanityPatchBuilder;
};

type NotificationAwareDoc = {
	_id: string;
	_type: string;
	_rev?: string;
	telegramNotification?: CommerceTelegramNotification;
};

export type DispatchCommerceNotificationResult = {
	sent: boolean;
	status:
		| "sent"
		| "failed"
		| "unknown"
		| "legacy"
		| "already_sent"
		| "already_claimed"
		| "dispatching"
		| "claim_failed"
		| "result_write_failed";
	messageId?: string;
	deliveryState?: "sent" | "failed" | "unknown";
	alertSent?: boolean;
};

export function createInitialCommerceNotification(): CommerceTelegramNotification {
	return { state: "pending" };
}

export function isSanityRevisionConflict(error: unknown): boolean {
	if (typeof error !== "object" || error === null) return false;
	const candidate = error as {
		statusCode?: unknown;
		response?: { statusCode?: unknown; status?: unknown };
	};
	return (
		candidate.statusCode === 409 ||
		candidate.response?.statusCode === 409 ||
		candidate.response?.status === 409
	);
}

function classifyPersistenceErrorClass(error: unknown): string {
	if (isSanityRevisionConflict(error)) return "revision_conflict";
	const candidate = error as { name?: string; statusCode?: number; errorClass?: string } | null;
	if (candidate?.errorClass) return candidate.errorClass;
	if (candidate?.name === "AbortError" || candidate?.name === "TimeoutError") return "timeout";
	if (typeof candidate?.statusCode === "number") return "http";
	if (candidate?.name === "TypeError") return "network";
	return "persistence";
}

function escapeHtml(value: unknown): string {
	return String(value ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#039;");
}

function recordDigest(recordId: string): string {
	return sha256Hex(recordId).slice(0, 16);
}

export function sanityStudioRecordUrl(
	recordType: CommerceNotificationRecordType,
	recordId: string
): string {
	return `${SANITY_STUDIO_DESK_URL}/${recordType};${encodeURIComponent(recordId)}`;
}

export function sanitizePublicLighterOrder(
	order: OrderLighter & { _rev?: string }
): OrderLighter {
	const publicOrder = { ...order };
	delete publicOrder.telegramNotification;
	delete publicOrder._rev;
	return publicOrder;
}

export function sanitizePublicQuoteRequest(
	quote: StoredQuoteRequest & { idempotencyKey?: string }
): QuoteRequestForm {
	const publicQuote = { ...quote };
	delete publicQuote.telegramNotification;
	delete publicQuote.idempotencyFingerprint;
	delete publicQuote.idempotencyKey;
	delete publicQuote._rev;
	return publicQuote as QuoteRequestForm;
}

export function formatCommerceFailureAlertMessage(input: {
	recordType: CommerceNotificationRecordType;
	recordId: string;
	status: string;
	outcome: string;
}): string {
	const studioUrl = sanityStudioRecordUrl(input.recordType, input.recordId);
	return [
		"🚨 <b>COMMERCE TELEGRAM DELIVERY ATTENTION</b>",
		`event: ${escapeHtml(input.recordType)}`,
		`status: ${escapeHtml(input.status)}`,
		`outcome: ${escapeHtml(input.outcome)}`,
		`record: <a href="${escapeHtml(studioUrl)}">Sanity Studio</a>`,
		"action: Inspect Telegram and Sanity record; follow up directly if missing. Do not blindly resend unknown outcomes.",
	].join("\n");
}

function logDiagnostic(
	logger: { info?: (...args: unknown[]) => void; warn?: (...args: unknown[]) => void; error?: (...args: unknown[]) => void } | undefined,
	level: "info" | "warn" | "error",
	payload: Record<string, unknown>
) {
	const fn = logger?.[level] ?? console[level];
	try {
		fn(JSON.stringify({ component: "commerce_telegram_delivery", ...payload }));
	} catch {
		// Never let diagnostics throw.
	}
}

export async function sendCommerceFailureAlert(input: {
	recordType: CommerceNotificationRecordType;
	recordId: string;
	status: string;
	outcome: string;
	alertTelegram?: Pick<TelegramClient, "sendMessage">;
	alertChatId?: string;
	alertBotToken?: string;
	fetchImpl?: typeof fetch;
	deadlineAt?: number;
	alertTimeoutMs?: number;
	logger?: { info?: (...args: unknown[]) => void; warn?: (...args: unknown[]) => void; error?: (...args: unknown[]) => void };
}): Promise<{ sent: boolean; reason?: string }> {
	const digest = recordDigest(input.recordId);
	try {
		let telegram = input.alertTelegram;
		let chatId = input.alertChatId;

		if (!telegram || !chatId) {
			const botToken = input.alertBotToken ?? process.env.SPX_SYNC_TELEGRAM_BOT_TOKEN;
			chatId = chatId ?? process.env.SPX_SYNC_TELEGRAM_CHAT_ID;
			const validation = validateTelegramCredentials(botToken, chatId, {
				botToken: "SPX_SYNC_TELEGRAM_BOT_TOKEN",
				chatId: "SPX_SYNC_TELEGRAM_CHAT_ID",
			});
			if (!botToken || !chatId || !validation.isValid) {
				logDiagnostic(input.logger, "warn", {
					phase: "failure_alert",
					eventType: input.recordType,
					recordDigest: digest,
					status: "not_configured",
					outcome: !botToken || !chatId ? "ALERT_NOT_CONFIGURED" : "ALERT_INVALID_CONFIG",
				});
				return { sent: false, reason: "ALERT_NOT_CONFIGURED" };
			}
			telegram = telegram ?? new TelegramClient(botToken, input.fetchImpl);
		}

		const maxTimeout = input.alertTimeoutMs ?? ALERT_TIMEOUT_MS;
		const remaining =
			input.deadlineAt !== undefined ? input.deadlineAt - Date.now() : maxTimeout;
		if (remaining < 200) {
			logDiagnostic(input.logger, "warn", {
				phase: "failure_alert",
				eventType: input.recordType,
				recordDigest: digest,
				status: "budget_exhausted",
				outcome: "ALERT_BUDGET_EXHAUSTED",
			});
			return { sent: false, reason: "ALERT_BUDGET_EXHAUSTED" };
		}

		const message = formatCommerceFailureAlertMessage(input);
		const result = await telegram.sendMessage(chatId, message, {
			parseMode: "HTML",
			disableWebPagePreview: true,
			requestTimeoutMs: Math.max(1, Math.min(maxTimeout, remaining)),
			suppressErrorLogs: true,
		});

		if (result.success) {
			return { sent: true };
		}

		logDiagnostic(input.logger, "error", {
			phase: "failure_alert",
			eventType: input.recordType,
			recordDigest: digest,
			status: "failed",
			outcome: result.diagnostic?.errorClass || "unexpected",
			...(result.diagnostic?.statusCode ? { statusCode: result.diagnostic.statusCode } : {}),
		});
		return { sent: false, reason: "ALERT_SEND_FAILED" };
	} catch {
		logDiagnostic(input.logger, "error", {
			phase: "failure_alert",
			eventType: input.recordType,
			recordDigest: digest,
			status: "failed",
			outcome: "unexpected",
		});
		return { sent: false, reason: "ALERT_UNEXPECTED_ERROR" };
	}
}

async function saveClaimedOutcome(
	client: CommerceSanityClient,
	recordId: string,
	nonce: string,
	outcome: CommerceTelegramSendOutcome
): Promise<{ saved: boolean; errorClass?: string }> {
	let lastErrorClass = "persistence";
	for (let attempt = 0; attempt < MAX_RESULT_CONFLICT_RETRIES; attempt++) {
		let current: NotificationAwareDoc | null | undefined;
		try {
			current = (await client.getDocument(recordId)) as NotificationAwareDoc | null | undefined;
		} catch (error) {
			lastErrorClass = classifyPersistenceErrorClass(error);
			return { saved: false, errorClass: lastErrorClass };
		}

		const currentNotification = current?.telegramNotification;
		if (
			!current ||
			!current._rev ||
			!currentNotification ||
			currentNotification.state !== "dispatching" ||
			currentNotification.nonce !== nonce
		) {
			return { saved: false, errorClass: "claim_lost" };
		}

		const nextNotification: CommerceTelegramNotification = {
			state: outcome.state,
			outcome: outcome.outcome,
			...(outcome.messageId ? { messageId: outcome.messageId } : {}),
		};

		try {
			await client
				.patch(current._id)
				.ifRevisionId(current._rev)
				.set({ telegramNotification: nextNotification })
				.commit({
					visibility: "sync",
					returnDocuments: false,
					timeout: SANITY_PATCH_TIMEOUT_MS,
				});
			return { saved: true };
		} catch (error) {
			lastErrorClass = classifyPersistenceErrorClass(error);
			if (!isSanityRevisionConflict(error)) {
				return { saved: false, errorClass: lastErrorClass };
			}
		}
	}
	return { saved: false, errorClass: lastErrorClass };
}

export async function dispatchClaimedCommerceNotification<T extends NotificationAwareDoc>(options: {
	recordType: CommerceNotificationRecordType;
	recordId: string;
	client: CommerceSanityClient;
	formatMessage: (doc: T) => string;
	telegram?: Pick<TelegramClient, "sendMessage">;
	chatId?: string;
	botToken?: string;
	alertTelegram?: Pick<TelegramClient, "sendMessage">;
	alertChatId?: string;
	alertBotToken?: string;
	fetchImpl?: typeof fetch;
	deadlineAt?: number;
	requestTimeoutMs?: number;
	alertTimeoutMs?: number;
	logger?: { info?: (...args: unknown[]) => void; warn?: (...args: unknown[]) => void; error?: (...args: unknown[]) => void };
}): Promise<DispatchCommerceNotificationResult> {
	const digest = recordDigest(options.recordId);
	let doc: T | null | undefined;
	let claimedNonce: string | undefined;
	let claimedDoc: T | undefined;

	for (let attempt = 0; attempt < MAX_CLAIM_CONFLICT_RETRIES; attempt++) {
		try {
			doc = (await options.client.getDocument(options.recordId)) as T | null | undefined;
		} catch (error) {
			const errorClass = classifyPersistenceErrorClass(error);
			logDiagnostic(options.logger, "error", {
				phase: "claim_read",
				eventType: options.recordType,
				recordDigest: digest,
				status: "claim_failed",
				outcome: errorClass,
			});
			const alertResult = await sendCommerceFailureAlert({
				recordType: options.recordType,
				recordId: options.recordId,
				status: "claim_failed",
				outcome: `CLAIM_READ_FAILED_${errorClass.toUpperCase()}`,
				alertTelegram: options.alertTelegram,
				alertChatId: options.alertChatId,
				alertBotToken: options.alertBotToken,
				fetchImpl: options.fetchImpl,
				deadlineAt: options.deadlineAt,
				alertTimeoutMs: options.alertTimeoutMs,
				logger: options.logger,
			});
			return { sent: false, status: "claim_failed", alertSent: alertResult.sent };
		}

		if (!doc || doc._type !== options.recordType) {
			return { sent: false, status: "claim_failed" };
		}

		const ntf = doc.telegramNotification;
		if (!ntf) {
			return { sent: false, status: "legacy" };
		}
		if (ntf.state === "sent") {
			return {
				sent: false,
				status: "already_sent",
				messageId: ntf.messageId,
			};
		}
		if (ntf.state !== "pending") {
			return {
				sent: false,
				status: attempt > 0 ? "already_claimed" : ntf.state,
			};
		}

		if (typeof doc._rev !== "string" || !doc._rev) {
			logDiagnostic(options.logger, "error", {
				phase: "claim_write",
				eventType: options.recordType,
				recordDigest: digest,
				status: "claim_failed",
				outcome: "missing_revision",
			});
			const alertResult = await sendCommerceFailureAlert({
				recordType: options.recordType,
				recordId: doc._id,
				status: "claim_failed",
				outcome: "CLAIM_MISSING_REVISION",
				alertTelegram: options.alertTelegram,
				alertChatId: options.alertChatId,
				alertBotToken: options.alertBotToken,
				fetchImpl: options.fetchImpl,
				deadlineAt: options.deadlineAt,
				alertTimeoutMs: options.alertTimeoutMs,
				logger: options.logger,
			});
			return {
				sent: false,
				status: "claim_failed",
				alertSent: alertResult.sent,
			};
		}

		const nonce = secureRandomUuid();
		const claimedNotification: CommerceTelegramNotification = {
			state: "dispatching",
			nonce,
			outcome: "DISPATCHING",
		};

		try {
			await options.client
				.patch(doc._id)
				.ifRevisionId(doc._rev)
				.set({ telegramNotification: claimedNotification })
				.commit({
					visibility: "sync",
					returnDocuments: false,
					timeout: SANITY_PATCH_TIMEOUT_MS,
				});
			claimedNonce = nonce;
			claimedDoc = doc;
			break;
		} catch (error) {
			if (isSanityRevisionConflict(error)) {
				continue;
			}
			const errorClass = classifyPersistenceErrorClass(error);
			logDiagnostic(options.logger, "error", {
				phase: "claim_write",
				eventType: options.recordType,
				recordDigest: digest,
				status: "claim_failed",
				outcome: errorClass,
			});
			const alertResult = await sendCommerceFailureAlert({
				recordType: options.recordType,
				recordId: doc._id,
				status: "claim_failed",
				outcome: `CLAIM_WRITE_FAILED_${errorClass.toUpperCase()}`,
				alertTelegram: options.alertTelegram,
				alertChatId: options.alertChatId,
				alertBotToken: options.alertBotToken,
				fetchImpl: options.fetchImpl,
				deadlineAt: options.deadlineAt,
				alertTimeoutMs: options.alertTimeoutMs,
				logger: options.logger,
			});
			return {
				sent: false,
				status: "claim_failed",
				alertSent: alertResult.sent,
			};
		}
	}

	if (!claimedNonce || !claimedDoc) {
		logDiagnostic(options.logger, "warn", {
			phase: "claim_write",
			eventType: options.recordType,
			recordDigest: digest,
			status: "claim_failed",
			outcome: "revision_conflict",
		});
		const alertResult = await sendCommerceFailureAlert({
			recordType: options.recordType,
			recordId: options.recordId,
			status: "claim_failed",
			outcome: "CLAIM_CONFLICT_EXHAUSTED",
			alertTelegram: options.alertTelegram,
			alertChatId: options.alertChatId,
			alertBotToken: options.alertBotToken,
			fetchImpl: options.fetchImpl,
			deadlineAt: options.deadlineAt,
			alertTimeoutMs: options.alertTimeoutMs,
			logger: options.logger,
		});
		return {
			sent: false,
			status: "claim_failed",
			alertSent: alertResult.sent,
		};
	}

	let sendOutcome: CommerceTelegramSendOutcome = {
		state: "failed",
		outcome: "FORMAT_ERROR",
	};

	let formattedMessage: string | undefined;
	try {
		formattedMessage = options.formatMessage(claimedDoc);
	} catch {
		formattedMessage = undefined;
	}

	if (formattedMessage !== undefined) {
		let telegram = options.telegram;
		let chatId = options.chatId;
		if (!telegram || !chatId) {
			const botToken = options.botToken ?? process.env.TELEGRAM_BOT_TOKEN;
			chatId = chatId ?? process.env.TELEGRAM_CHAT_ID;
			const validation = validateTelegramCredentials(botToken, chatId);
			if (!botToken || !chatId || !validation.isValid) {
				sendOutcome = {
					state: "failed",
					outcome: !botToken || !chatId ? "TELEGRAM_NOT_CONFIGURED" : "TELEGRAM_INVALID_CONFIG",
				};
			} else {
				telegram = telegram ?? new TelegramClient(botToken, options.fetchImpl);
				sendOutcome = await sendCommerceTelegramOnce(telegram, chatId, formattedMessage, {
					parseMode: "HTML",
					disableWebPagePreview: true,
					deadlineAt: options.deadlineAt,
					requestTimeoutMs: options.requestTimeoutMs ?? COMMERCE_TELEGRAM_TIMEOUT_MS,
				});
			}
		} else {
			sendOutcome = await sendCommerceTelegramOnce(telegram, chatId, formattedMessage, {
				parseMode: "HTML",
				disableWebPagePreview: true,
				deadlineAt: options.deadlineAt,
				requestTimeoutMs: options.requestTimeoutMs ?? COMMERCE_TELEGRAM_TIMEOUT_MS,
			});
		}
	}

	const saved = await saveClaimedOutcome(
		options.client,
		claimedDoc._id,
		claimedNonce,
		sendOutcome
	);

	if (!saved.saved) {
		logDiagnostic(options.logger, "error", {
			phase: "result_write",
			eventType: options.recordType,
			recordDigest: digest,
			status: "result_write_failed",
			deliveryState: sendOutcome.state,
			outcome: saved.errorClass || "persistence",
		});
		const alertResult = await sendCommerceFailureAlert({
			recordType: options.recordType,
			recordId: claimedDoc._id,
			status: "result_write_failed",
			outcome: `RESULT_WRITE_FAILED:${sendOutcome.outcome}`,
			alertTelegram: options.alertTelegram,
			alertChatId: options.alertChatId,
			alertBotToken: options.alertBotToken,
			fetchImpl: options.fetchImpl,
			deadlineAt: options.deadlineAt,
			alertTimeoutMs: options.alertTimeoutMs,
			logger: options.logger,
		});
		return {
			sent: sendOutcome.state === "sent",
			status: "result_write_failed",
			messageId: sendOutcome.messageId,
			deliveryState: sendOutcome.state,
			alertSent: alertResult.sent,
		};
	}

	logDiagnostic(options.logger, sendOutcome.state === "sent" ? "info" : "warn", {
		phase: "dispatch_complete",
		eventType: options.recordType,
		recordDigest: digest,
		status: sendOutcome.state,
		outcome: sendOutcome.outcome,
	});

	if (sendOutcome.state === "failed" || sendOutcome.state === "unknown") {
		const alertResult = await sendCommerceFailureAlert({
			recordType: options.recordType,
			recordId: claimedDoc._id,
			status: sendOutcome.state,
			outcome: sendOutcome.outcome,
			alertTelegram: options.alertTelegram,
			alertChatId: options.alertChatId,
			alertBotToken: options.alertBotToken,
			fetchImpl: options.fetchImpl,
			deadlineAt: options.deadlineAt,
			alertTimeoutMs: options.alertTimeoutMs,
			logger: options.logger,
		});
		return {
			sent: false,
			status: sendOutcome.state,
			deliveryState: sendOutcome.state,
			alertSent: alertResult.sent,
		};
	}

	return {
		sent: true,
		status: "sent",
		messageId: sendOutcome.messageId,
		deliveryState: "sent",
	};
}
