import type { OrderLighter } from "@/models/cart";
import { requireServerEnv } from "@/utils/server-env";
import { TelegramClient, formatOrderMessage, sendWithRetry } from "@/utils/telegram";

export async function dispatchPersistedLighterOrderNotification(
	order: OrderLighter,
	options: {
		telegram?: TelegramClient;
		chatId?: string;
		maxRetries?: number;
		baseDelayMs?: number;
	} = {},
): Promise<void> {
	const telegram =
		options.telegram || new TelegramClient(requireServerEnv("TELEGRAM_BOT_TOKEN"));
	const chatId = options.chatId || requireServerEnv("TELEGRAM_CHAT_ID");
	const result = await sendWithRetry(telegram, chatId, formatOrderMessage(order), {
		parseMode: "HTML",
		disableWebPagePreview: true,
		maxRetries:
			options.maxRetries ?? Number(process.env.TELEGRAM_MAX_RETRIES || 3),
		baseDelayMs:
			options.baseDelayMs ?? Number(process.env.TELEGRAM_RETRY_BASE_DELAY || 1000),
	});
	if (!result.success) {
		throw new Error(result.error || "Failed to send persisted lighter order notification");
	}
}
