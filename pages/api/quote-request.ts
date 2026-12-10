import type { NextApiRequest, NextApiResponse } from "next";
import { createQuoteRequest } from "@/api-client/sanity-server";
import { QuoteRequestForm } from "@/models/quoteRequest";
import { QuoteRequestError } from "@/utils/quoteRequest";
import rateLimit, { getRequestRateLimitToken } from "@/utils/rateLimit";
import { validateBrowserJsonRequest } from "@/utils/server/request-guard";
import { sanitizePublicQuoteRequest } from "@/utils/telegram/commerce-delivery.server";
import { dispatchPersistedQuoteNotification } from "@/utils/telegram/quote-request.server";

const limiter = rateLimit({ interval: 60 * 1000, uniqueTokenPerInterval: 1000 });

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse<QuoteRequestForm | { error: string }>
) {
	if (req.method !== "POST") {
		return res.status(405).json({ error: "Method not allowed" });
	}
	const requestError = validateBrowserJsonRequest(req);
	if (requestError) return res.status(requestError.status).json({ error: requestError.error });

	try {
		await limiter.check(
			res as unknown as Response,
			5,
			getRequestRateLimitToken(req)
		);
	} catch {
		return res.status(429).json({ error: "Too many quote requests. Please try again later." });
	}

	const rawIdempotencyHeader = req.headers["idempotency-key"];
	const idempotencyKey =
		rawIdempotencyHeader === undefined
			? undefined
			: Array.isArray(rawIdempotencyHeader)
				? rawIdempotencyHeader[0]
				: rawIdempotencyHeader;

	try {
		const result = await createQuoteRequest(req.body, idempotencyKey);
		if (result.created) {
			try {
				await dispatchPersistedQuoteNotification(result.quote._id);
			} catch (error) {
				console.error("Failed to dispatch persisted quote notification:", {
					quoteId: result.quote._id,
					error: error instanceof Error ? error.message : "Unknown error",
				});
			}
		}
		res.setHeader("X-Quote-Created", result.created ? "true" : "false");
		return res.status(200).json(sanitizePublicQuoteRequest(result.quote));
	} catch (error) {
		if (error instanceof QuoteRequestError) {
			return res.status(error.status).json({ error: error.message });
		}
		console.error("Error creating quote request:", error);
		return res.status(500).json({ error: "Failed to submit quote request." });
	}
}
