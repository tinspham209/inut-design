import { getSanityServerClient } from "@/api-client/sanity-server";
import type { OrderLighter } from "@/models/cart";
import { formatOrderMessage, TelegramClient } from "@/utils/telegram";
import {
	dispatchClaimedCommerceNotification,
	type CommerceSanityClient,
	type DispatchCommerceNotificationResult,
} from "@/utils/telegram/commerce-delivery.server";

export type LighterOrderNotificationOptions = {
	client?: CommerceSanityClient;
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
	logger?: {
		info?: (...args: unknown[]) => void;
		warn?: (...args: unknown[]) => void;
		error?: (...args: unknown[]) => void;
	};
};

export type LighterRetryOutcome =
	| { allowed: true; result: DispatchCommerceNotificationResult; orderNumber: string }
	| {
			allowed: false;
			code:
				| "ORDER_NOT_FOUND"
				| "LEGACY_RECORD_UNSUPPORTED"
				| "ALREADY_SENT"
				| "UNCERTAIN_OR_IN_FLIGHT"
				| "DEFINITE_FAILURE_MANUAL_FOLLOWUP";
			message: string;
	  };

/**
 * Hardened retry entry point for scripts/retry-lighter-order-notification.mjs.
 * Never bypasses durable delivery claims: refuses legacy, already-sent, unknown,
 * dispatching, and failed records without calling Telegram, and routes only pending
 * records through the revision-guarded claim.
 */
export async function retryLighterOrderNotificationWithClient(
	orderId: string,
	options: LighterOrderNotificationOptions = {}
): Promise<LighterRetryOutcome> {
	const client =
		options.client ?? (getSanityServerClient() as unknown as CommerceSanityClient);
	const doc = (await client.getDocument(orderId)) as
		| (OrderLighter & { _id: string; _type: string })
		| null
		| undefined;
	if (!doc || doc._type !== "ordersLighter") {
		return {
			allowed: false,
			code: "ORDER_NOT_FOUND",
			message: "Lighter order not found.",
		};
	}

	const ntf = doc.telegramNotification;
	if (!ntf) {
		return {
			allowed: false,
			code: "LEGACY_RECORD_UNSUPPORTED",
			message:
				"Refusing retry: legacy order has no durable notification state. Inspect Telegram history and follow up with customer directly.",
		};
	}
	if (ntf.state === "sent") {
		return {
			allowed: false,
			code: "ALREADY_SENT",
			message: `Refusing retry: notification already sent (messageId: ${ntf.messageId || "unknown"}).`,
		};
	}
	if (ntf.state === "unknown" || ntf.state === "dispatching") {
		return {
			allowed: false,
			code: "UNCERTAIN_OR_IN_FLIGHT",
			message: `Refusing retry: notification state is ${ntf.state}. Inspect Telegram and Sanity Studio; follow up directly with customer.`,
		};
	}
	if (ntf.state === "failed") {
		return {
			allowed: false,
			code: "DEFINITE_FAILURE_MANUAL_FOLLOWUP",
			message:
				"Refusing retry: notification failed with provider rejection. Inspect Sanity Studio and follow up directly with customer.",
		};
	}

	const result = await dispatchPersistedLighterOrderNotification(orderId, {
		...options,
		client,
	});
	return {
		allowed: true,
		result,
		orderNumber: doc.orderNumber,
	};
}

export async function dispatchPersistedLighterOrderNotification(
	orderOrId: OrderLighter | string,
	options: LighterOrderNotificationOptions = {}
): Promise<DispatchCommerceNotificationResult> {
	const recordId = typeof orderOrId === "string" ? orderOrId : orderOrId?._id;
	if (!recordId) {
		return { sent: false, status: "claim_failed" };
	}

	const client =
		options.client ?? (getSanityServerClient() as unknown as CommerceSanityClient);

	return dispatchClaimedCommerceNotification<OrderLighter & { _id: string; _type: string }>({
		recordType: "ordersLighter",
		recordId,
		client,
		formatMessage: (persistedOrder) => formatOrderMessage(persistedOrder),
		telegram: options.telegram,
		chatId: options.chatId,
		botToken: options.botToken,
		alertTelegram: options.alertTelegram,
		alertChatId: options.alertChatId,
		alertBotToken: options.alertBotToken,
		fetchImpl: options.fetchImpl,
		deadlineAt: options.deadlineAt,
		requestTimeoutMs: options.requestTimeoutMs,
		alertTimeoutMs: options.alertTimeoutMs,
		logger: options.logger,
	});
}
