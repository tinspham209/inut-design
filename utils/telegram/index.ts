/* eslint-disable camelcase */
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { SendOrderNotificationRequest } from "./telegram.types";
import { SITE_URL } from "@/utils/siteUrl";

const VIETNAM_TIMEZONE = "Asia/Ho_Chi_Minh";

export type TelegramFailureDiagnostic = {
	statusCode?: number;
	errorCode?: number;
	errorClass: "http" | "redirect" | "telegram_api" | "timeout" | "network" | "invalid_response" | "unexpected";
	networkReason?: "dns" | "connection_refused" | "connection_reset" | "connection_timeout" | "tls" | "unknown";
};

type TelegramApiResponse = {
	ok?: boolean;
	result?: { message_id?: number };
	error_code?: number;
};

function safeTelegramErrorCode(value: unknown): number | undefined {
	return Number.isInteger(value) && typeof value === "number" && value >= 0 && value <= 999
		? value
		: undefined;
}

function classifyTelegramFetchError(error: unknown): TelegramFailureDiagnostic {
	const candidate = error as { name?: string; cause?: { code?: unknown } } | null;
	const name = candidate?.name;
	if (name === "AbortError" || name === "TimeoutError") return { errorClass: "timeout" };
	if (name === "TypeError") {
		let networkReason: TelegramFailureDiagnostic["networkReason"];
		switch (candidate?.cause?.code) {
			case "ENOTFOUND":
			case "EAI_AGAIN": networkReason = "dns"; break;
			case "ECONNREFUSED": networkReason = "connection_refused"; break;
			case "ECONNRESET": networkReason = "connection_reset"; break;
			case "ETIMEDOUT":
			case "UND_ERR_CONNECT_TIMEOUT": networkReason = "connection_timeout"; break;
			case "CERT_HAS_EXPIRED":
			case "ERR_TLS_CERT_ALTNAME_INVALID": networkReason = "tls"; break;
			default: if (candidate?.cause) networkReason = "unknown";
		}
		return { errorClass: "network", ...(networkReason ? { networkReason } : {}) };
	}
	return { errorClass: "unexpected" };
}

/**
 * Telegram Bot API client
 */
export class TelegramClient {
	private baseUrl: string;
	private fetchImpl: typeof fetch;

	constructor(botToken: string, fetchImpl: typeof fetch = fetch) {
		this.baseUrl = `https://api.telegram.org/bot${botToken}`;
		this.fetchImpl = fetchImpl;
	}

	/**
	 * Send a text message to a chat
	 */
	async sendMessage(
		chatId: string | number,
		text: string,
		options?: {
			parseMode?: "HTML" | "Markdown" | "MarkdownV2";
			disableWebPagePreview?: boolean;
			disableNotification?: boolean;
			replyMarkup?: {
				inline_keyboard?: Array<Array<{ text: string; callback_data?: string; url?: string }>>;
			};
			requestTimeoutMs?: number;
			suppressErrorLogs?: boolean;
		}
	): Promise<{
		success: boolean;
		messageId?: number;
		error?: string;
		providerRejected?: boolean;
		diagnostic?: TelegramFailureDiagnostic;
	}> {
		try {
		const response = await this.fetchImpl(`${this.baseUrl}/sendMessage`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				chat_id: chatId, text, parse_mode: options?.parseMode || "HTML",
				disable_web_page_preview: options?.disableWebPagePreview ?? false,
				disable_notification: options?.disableNotification ?? false,
				reply_markup: options?.replyMarkup,
			}),
			redirect: "manual",
			signal: AbortSignal.timeout(Math.max(1, options?.requestTimeoutMs || 1200)),
		});
		if (response.status >= 300 && response.status < 400) {
			await response.body?.cancel();
			return {
				success: false,
				error: "TELEGRAM_SEND_FAILED",
				diagnostic: { statusCode: response.status, errorClass: "redirect" },
			};
		}
		let data: TelegramApiResponse;
		try {
			data = await response.json() as TelegramApiResponse;
		} catch {
			return {
				success: false,
				error: "TELEGRAM_SEND_FAILED",
				diagnostic: {
					statusCode: response.status,
					errorClass: response.ok ? "invalid_response" : "http",
				},
			};
		}
		if (!response.ok) {
			return {
				success: false,
				error: "TELEGRAM_SEND_FAILED",
				...(data?.ok === false ? { providerRejected: true } : {}),
				diagnostic: {
					statusCode: response.status,
					errorCode: safeTelegramErrorCode(data?.error_code),
					errorClass: "http",
				},
			};
		}
		if (data?.ok && typeof data.result?.message_id === "number") {
			return { success: true, messageId: data.result.message_id };
		}
		return {
			success: false,
			error: "TELEGRAM_SEND_FAILED",
			...(data?.ok === false ? { providerRejected: true } : {}),
			diagnostic: {
				statusCode: response.status,
				errorCode: safeTelegramErrorCode(data?.error_code),
				errorClass: "telegram_api",
			},
		};
		} catch (error) {
		const diagnostic = classifyTelegramFetchError(error);
		if (!options?.suppressErrorLogs) {
			console.error(JSON.stringify({ route: "telegram", phase: "send_message", ...diagnostic }));
		}
			return {
				success: false,
			error: "TELEGRAM_SEND_FAILED",
			diagnostic,
			};
		}
	}

	/**
	 * Get bot information (for testing)
	 */
	async getMe(): Promise<any> {
		const response = await this.fetchImpl(`${this.baseUrl}/getMe`, { redirect: "manual" });
		if (response.status >= 300 && response.status < 400) {
			await response.body?.cancel();
			throw new Error("TELEGRAM_GET_ME_REDIRECT_REJECTED");
		}
		if (!response.ok) throw new Error("TELEGRAM_GET_ME_FAILED");
		return response.json();
	}
}

/**
 * Retry failed Telegram notification with exponential backoff.
 * Keeps API concerns encapsulated alongside the TelegramClient.
 */
export async function sendWithRetry(
	client: TelegramClient,
	chatId: string | number,
	message: string,
	options?: {
		parseMode?: "HTML" | "Markdown" | "MarkdownV2";
		disableWebPagePreview?: boolean;
		disableNotification?: boolean;
		replyMarkup?: any;
		maxRetries?: number; // default 3
		baseDelayMs?: number; // default 1000
		requestTimeoutMs?: number;
		deadlineAt?: number;
		suppressErrorLogs?: boolean;
	}
): Promise<{ success: boolean; messageId?: number; error?: string; diagnostic?: TelegramFailureDiagnostic; attempts: number }> {
	const {
		parseMode = "HTML",
		disableWebPagePreview = true,
		disableNotification = false,
		replyMarkup,
		maxRetries = 3,
		baseDelayMs = 1000,
		requestTimeoutMs,
		deadlineAt,
		suppressErrorLogs = false,
	} = options || {};

	let attempt = 0;
	let lastError: string | undefined;
	let lastDiagnostic: TelegramFailureDiagnostic | undefined;

	while (attempt < maxRetries) {
		if (deadlineAt && Date.now() >= deadlineAt) {
			return {
				success: false,
				error: "TELEGRAM_BUDGET_EXHAUSTED",
				attempts: attempt,
			};
		}
		attempt += 1;
		const result = await client.sendMessage(chatId, message, {
			parseMode,
			disableWebPagePreview,
			disableNotification,
			replyMarkup,
			requestTimeoutMs: deadlineAt
				? Math.max(1, Math.min(requestTimeoutMs || 5000, deadlineAt - Date.now()))
				: requestTimeoutMs,
			suppressErrorLogs,
		});
		if (result.success) {
			if (attempt > 1 && !suppressErrorLogs) {
				console.log(`[Telegram] sendWithRetry succeeded on attempt ${attempt}`);
			}
			return { success: true, messageId: result.messageId, attempts: attempt };
		}
		lastError = result.error;
		lastDiagnostic = result.diagnostic;
		if (!suppressErrorLogs) {
			console.warn(JSON.stringify({
				route: "telegram",
				phase: "send_message",
				attempt,
				...lastDiagnostic,
			}));
		}
		if (attempt < maxRetries) {
			const delay = baseDelayMs * Math.pow(2, attempt - 1);
			if (deadlineAt && Date.now() + delay >= deadlineAt) {
				return {
					success: false,
					error: "TELEGRAM_BUDGET_EXHAUSTED",
					attempts: attempt,
				};
			}
			await new Promise((r) => setTimeout(r, delay));
		}
	}

	return { success: false, error: lastError || "TELEGRAM_SEND_FAILED", diagnostic: lastDiagnostic, attempts: attempt };
}

export const COMMERCE_TELEGRAM_TIMEOUT_MS = 10_000;

export type CommerceTelegramSendOutcome = {
	state: "sent" | "failed" | "unknown";
	outcome: string;
	messageId?: string;
};

/**
 * Single-attempt Telegram delivery policy for commerce order and quote flows.
 * Uses a bounded 10s timeout and conservatively classifies ambiguous outcomes as unknown
 * so automatic retries never duplicate accepted messages.
 */
export async function sendCommerceTelegramOnce(
	client: Pick<TelegramClient, "sendMessage">,
	chatId: string | number,
	message: string,
	options?: {
		parseMode?: "HTML" | "Markdown" | "MarkdownV2";
		disableWebPagePreview?: boolean;
		disableNotification?: boolean;
		deadlineAt?: number;
		requestTimeoutMs?: number;
	}
): Promise<CommerceTelegramSendOutcome> {
	const maxTimeout = options?.requestTimeoutMs ?? COMMERCE_TELEGRAM_TIMEOUT_MS;
	const remaining =
		options?.deadlineAt !== undefined ? options.deadlineAt - Date.now() : maxTimeout;
	if (remaining <= 0) {
		return {
			state: "failed",
			outcome: "DEADLINE_BEFORE_SEND",
		};
	}

	const requestTimeoutMs = Math.max(1, Math.min(maxTimeout, remaining));
	let result: Awaited<ReturnType<TelegramClient["sendMessage"]>>;
	try {
		result = await client.sendMessage(chatId, message, {
			parseMode: options?.parseMode ?? "HTML",
			disableWebPagePreview: options?.disableWebPagePreview ?? true,
			disableNotification: options?.disableNotification ?? false,
			requestTimeoutMs,
			suppressErrorLogs: true,
		});
	} catch {
		return {
			state: "unknown",
			outcome: "TRANSPORT_OUTCOME_UNKNOWN",
		};
	}

	if (result.success && typeof result.messageId === "number") {
		return {
			state: "sent",
			outcome: "DELIVERED",
			messageId: String(result.messageId),
		};
	}

	if (result.success) {
		return {
			state: "unknown",
			outcome: "PROVIDER_OUTCOME_UNKNOWN",
		};
	}

	const diagnostic = result.diagnostic;
	const statusCode = diagnostic?.statusCode;
	const errorCode = diagnostic?.errorCode;
	const errorClass = diagnostic?.errorClass || "unexpected";

	const isClear4xxRejection =
		typeof statusCode === "number" &&
		statusCode >= 400 &&
		statusCode < 500 &&
		statusCode !== 408 &&
		(result.providerRejected === true || errorCode !== undefined);
	const isClearTelegramApiRejection =
		errorClass === "telegram_api" &&
		(result.providerRejected === true || errorCode !== undefined);

	if (isClear4xxRejection || isClearTelegramApiRejection) {
		return {
			state: "failed",
			outcome: statusCode ? `PROVIDER_REJECTED_${statusCode}` : "PROVIDER_REJECTED",
		};
	}

	if (errorClass === "timeout" || errorClass === "network") {
		return {
			state: "unknown",
			outcome: "TRANSPORT_OUTCOME_UNKNOWN",
		};
	}

	return {
		state: "unknown",
		outcome: statusCode ? `PROVIDER_OUTCOME_UNKNOWN_${statusCode}` : "PROVIDER_OUTCOME_UNKNOWN",
	};
}

/**
 * Format order data into Telegram message
 */
export interface OrderNotificationData {
	orderNumber: string;
	orderDate: string;
	customerName: string;
	customerPhone: string;
	customerEmail?: string;
	deliveryAddress?: string;
	orderItems: Array<{
		productName: string;
		variantName: string;
		quantity: number;
		unitPrice: number;
		subtotal: number;
	}>;
	totalAmount: number;
	shippingFee: number;
	discount: number;
	finalAmount: number;
	paymentMethod: "cod" | "bank_transfer";
	paymentStatus: string;
	notes?: string;
}

/**
 * Format order message for Telegram
 * Accepts raw OrderLighter (with only references) and optionally maps to resolve names.
 * If names are not provided, falls back to reference IDs.
 */
export function formatOrderMessage(order: SendOrderNotificationRequest["orderData"]): string {
	const emoji = {
		order: "🔥",
		customer: "👤",
		customerName: "🧑",
		phone: "📱",
		email: "📧",
		address: "🏠",
		products: "📦",
		money: "💰",
		payment: "💳",
		notes: "📝",
		link: "🔗",
	} as const;

	// Helpers
	const sanitize = (value?: string) =>
		(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").trim();

	const formatPrice = (amount: number): string => amount.toLocaleString("vi-VN") + "₫";

	const paymentMethodLabel =
		order.paymentMethod === "cod" ? "COD (Tiền mặt)" : "Chuyển khoản ngân hàng";

	const orderDate = new Date(order.orderDate).toLocaleString("vi-VN", {
		timeZone: VIETNAM_TIMEZONE,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
	});

	const itemsText = order.orderItems
		.map((item, index) => {
			const productName = item.productName || "Sản phẩm";
			const typeName = item.lighterTypeName || "Loại";
			return (
				`${index + 1}. <b>${productName}</b>\n` +
				`   • Loại: ${typeName}` +
				`\n   • SL: ${item.quantity} × ${formatPrice(item.unitPrice)} = ${formatPrice(
					item.subtotal
				)}`
			);
		})
		.join("\n");

	const orderId = order._id;
	let sanityStudioUrl = `https://inut-design.sanity.studio/desk/ordersLighter`;
	if (orderId) {
		sanityStudioUrl += `;${orderId}`;
	}
	const orderTrackingUrl = `${SITE_URL}/order-tracking/lighters/${encodeURIComponent(
		order.orderNumber
	)}`;
	const message = `
${emoji.order} <b>ĐƠN HÀNG MỚI</b>
━━━━━━━━━━━━━━━━━━

<b>Mã đơn hàng:</b> <code>${sanitize(order.orderNumber)}</code>
<b>Loại:</b> Bật lửa ${emoji.order}
<b>Thời gian:</b> ${orderDate}

${emoji.customer} <b>THÔNG TIN KHÁCH HÀNG</b>
━━━━━━━━━━━━━━━━━━
• ${emoji.customerName} <b>:</b> ${sanitize(order.customerName)}
• ${emoji.phone} <b>:</b> <code>${sanitize(order.customerPhone)}</code>${
		order.customerEmail ? `\n• ${emoji.email} <b>:</b> ${sanitize(order.customerEmail)}` : ""
	}${
		order.deliveryAddress ? `\n• ${emoji.address} <b>:</b> ${sanitize(order.deliveryAddress)}` : ""
	}

${emoji.products} <b>CHI TIẾT ĐƠN HÀNG</b>
━━━━━━━━━━━━━━━━━━
${itemsText}

${emoji.money} <b>TỔNG KẾT</b>
━━━━━━━━━━━━━━━━━━
• Tạm tính: ${formatPrice(order.totalAmount)}
• Phí ship: ${formatPrice(order.shippingFee)}
• Giảm giá: ${formatPrice(order.discount)}
• <b>Thành tiền: ${formatPrice(order.finalAmount)}</b>

${emoji.payment} <b>Thanh toán:</b> ${paymentMethodLabel}
${order.notes ? `\n${emoji.notes} <b>Ghi chú:</b> ${sanitize(order.notes)}` : ""}

${emoji.link} Xem trong Sanity Studio: ${sanitize(sanityStudioUrl)}
${emoji.link} Xem trong INUT Order Tracking: ${sanitize(orderTrackingUrl)}
`.trim();

	return message;
}

/**
 * Format test message
 */
export function formatTestMessage(): string {
	return `
🧪 <b>Test Telegram Bot</b>

Inut Design Order Bot đã được cấu hình thành công!

Bot sẽ tự động gửi thông báo khi có đơn hàng mới.

Thời gian test: ${new Date().toLocaleString("vi-VN", { timeZone: VIETNAM_TIMEZONE })}
`.trim();
}

/**
 * Retry failed Telegram notification
 */
