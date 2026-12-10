import type { NextApiRequest, NextApiResponse } from "next";
import rateLimit from "@/utils/rateLimit";
import {
	browserRateLimitToken,
	validateBrowserJsonRequest,
} from "@/utils/server/request-guard";
import { QuoteRequestForm } from "@/models/quoteRequest";

const limiter = rateLimit({
	interval: 60 * 1000, // 1 minute
	uniqueTokenPerInterval: 500,
});

interface SendQuoteNotificationRequest {
	quoteData: QuoteRequestForm;
}

interface SendQuoteNotificationResponse {
	success: boolean;
	messageId?: number;
	error?: string;
}

/**
 * Legacy compatibility relay for previously loaded browser clients.
 * Quote creation (/api/quote-request) now owns server-side Telegram dispatch;
 * this endpoint validates the request and returns a non-sending 200 response
 * so open clients do not fail or trigger duplicate Telegram messages.
 * POST /api/telegram/send-quote-notification
 */
export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse<SendQuoteNotificationResponse>
) {
	if (req.method !== "POST") {
		return res.status(405).json({ success: false, error: "Method not allowed" });
	}
	const requestError = validateBrowserJsonRequest(req);
	if (requestError) {
		return res.status(requestError.status).json({ success: false, error: requestError.error });
	}
	try {
		await limiter.check(res as unknown as Response, 10, browserRateLimitToken(req));
	} catch {
		return res.status(429).json({ success: false, error: "Rate limit exceeded" });
	}

	const { quoteData } = (req.body || {}) as Partial<SendQuoteNotificationRequest>;
	if (!quoteData || typeof quoteData !== "object") {
		return res.status(400).json({
			success: false,
			error: "Missing quoteData in request body",
		});
	}

	const requiredFields = ["customerName", "phone", "usagePurpose"] as const;
	for (const field of requiredFields) {
		if (!quoteData[field]) {
			return res.status(400).json({
				success: false,
				error: `Missing required field: ${field}`,
			});
		}
	}

	return res.status(200).json({ success: true });
}
