import { getSanityServerClient } from "@/api-client/sanity-server";
import type { StoredQuoteRequest } from "@/models/quoteRequest";
import { TelegramClient } from "@/utils/telegram";
import {
	dispatchClaimedCommerceNotification,
	type CommerceSanityClient,
	type DispatchCommerceNotificationResult,
} from "@/utils/telegram/commerce-delivery.server";
import { formatQuoteRequestMessage } from "@/utils/telegram/formatQuoteRequestMessage";

export type QuoteNotificationOptions = {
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

export async function dispatchPersistedQuoteNotification(
	quoteOrId: StoredQuoteRequest | string,
	options: QuoteNotificationOptions = {}
): Promise<DispatchCommerceNotificationResult> {
	const recordId = typeof quoteOrId === "string" ? quoteOrId : quoteOrId?._id;
	if (!recordId) {
		return { sent: false, status: "claim_failed" };
	}

	const client =
		options.client ?? (getSanityServerClient() as unknown as CommerceSanityClient);

	return dispatchClaimedCommerceNotification<StoredQuoteRequest>({
		recordType: "form-nhan-bao-gia",
		recordId,
		client,
		formatMessage: (persistedQuote) => formatQuoteRequestMessage(persistedQuote),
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
