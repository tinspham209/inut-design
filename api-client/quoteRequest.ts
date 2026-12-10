import { CreateQuoteRequestInput, QuoteRequestForm } from "../models/quoteRequest";

export const quoteRequestApi = {
	async create(
		input: CreateQuoteRequestInput,
		idempotencyKey?: string
	): Promise<QuoteRequestForm> {
		const headers: Record<string, string> = { "Content-Type": "application/json" };
		if (idempotencyKey) {
			headers["Idempotency-Key"] = idempotencyKey;
		}
		const response = await fetch("/api/quote-request", {
			method: "POST",
			headers,
			body: JSON.stringify(input),
		});
		if (!response.ok) {
			const payload: unknown = await response.json().catch(() => null);
			throw new Error(
				typeof (payload as { error?: unknown })?.error === "string"
					? (payload as { error: string }).error
					: "Failed to submit quote request."
			);
		}
		return response.json();
	},
};
