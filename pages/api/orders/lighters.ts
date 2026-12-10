import type { NextApiRequest, NextApiResponse } from "next";
import { createLighterOrder } from "@/api-client/sanity-server";
import { OrderLighter } from "@/models/cart";
import { LighterOrderError } from "@/utils/lighterOrder";
import { sanitizePublicLighterOrder } from "@/utils/telegram/commerce-delivery.server";
import { dispatchPersistedLighterOrderNotification } from "@/utils/telegram/lighter-order.server";
import rateLimit, { getRequestRateLimitToken } from "@/utils/rateLimit";
import { validateBrowserJsonRequest } from "@/utils/server/request-guard";

type ApiResponse = OrderLighter | { error: string };

const limiter = rateLimit({ interval: 60 * 1000, uniqueTokenPerInterval: 1000 });

export default async function handler(req: NextApiRequest, res: NextApiResponse<ApiResponse>) {
	if (req.method !== "POST") {
		return res.status(405).json({ error: "Method not allowed" });
	}
	const requestError = validateBrowserJsonRequest(req);
	if (requestError) return res.status(requestError.status).json({ error: requestError.error });

	try {
		await limiter.check(
			res as unknown as globalThis.Response,
			10,
			getRequestRateLimitToken(req)
		);
	} catch {
		return res.status(429).json({ error: "Too many order attempts. Please try again later." });
	}

	const idempotencyHeader = req.headers["idempotency-key"];
	const idempotencyKey = Array.isArray(idempotencyHeader)
		? idempotencyHeader[0]
		: idempotencyHeader;
	if (!idempotencyKey || !/^[A-Za-z0-9_-]{16,100}$/.test(idempotencyKey)) {
		return res.status(400).json({ error: "Invalid idempotency key" });
	}

	try {
		const result = await createLighterOrder(req.body, idempotencyKey);
		if (result.created) {
			try {
				await dispatchPersistedLighterOrderNotification(result.order._id || result.order);
			} catch (error) {
				console.error("Failed to send persisted lighter order notification:", {
					orderId: result.order._id,
					orderNumber: result.order.orderNumber,
					error: error instanceof Error ? error.message : "Unknown error",
				});
			}
		}
		res.setHeader("X-Order-Created", result.created ? "true" : "false");
		return res.status(200).json(sanitizePublicLighterOrder(result.order));
	} catch (error) {
		if (error instanceof LighterOrderError) {
			return res.status(error.status).json({ error: error.message });
		}
		console.error("Error creating lighter order:", error);
		return res.status(500).json({ error: "Failed to create order. Please try again." });
	}
}
