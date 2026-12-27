import { createClient } from "@sanity/client";
import {
	CreateLighterOrderResponse,
	OrderLighter,
} from "@/models/cart";
import type { CreateQuoteRequestResponse, StoredQuoteRequest } from "@/models/quoteRequest";
import {
	authoritativeLighterOrder,
	LighterOrderError,
	parseLighterOrderInput,
	semanticLighterOrderInput,
	type LighterPricingRecords,
} from "@/utils/lighterOrder";
import {
	parseQuoteRequestInput,
	QUOTE_IDEMPOTENCY_KEY_PATTERN,
	quoteIdempotencyFingerprint,
	QuoteRequestError,
	semanticQuoteRequestInput,
} from "@/utils/quoteRequest";
import { requireServerEnv } from "@/utils/server-env";
import { createInitialCommerceNotification } from "@/utils/telegram/commerce-delivery.server";
import { secureRandomUuid, sha256Hex } from "@/utils/worker-crypto";

export function getSanityServerClient() {
	if (typeof window !== "undefined") throw new Error("Server-only Sanity adapter");
	return createClient({
		projectId: requireServerEnv("NEXT_PUBLIC_SANITY_PROJECT_ID"),
		dataset: requireServerEnv("NEXT_PUBLIC_SANITY_DATASET"),
		token: requireServerEnv("SANITY_TOKEN"),
		apiVersion: "2022-09-19",
		useCdn: false,
	});
}

type LighterOrderClient = {
	getDocument: (id: string) => Promise<unknown>;
	fetch: <T>(query: string, params: Record<string, unknown>) => Promise<T>;
	mutate: (
		mutations: Array<Record<string, unknown>>,
		options: Record<string, unknown>,
	) => Promise<{ results?: Array<{ operation?: string }> }>;
};

function generateOrderNumber(prefix: string): string {
	const currentTime = new Date();
	const dateStr =
		currentTime.getFullYear().toString() +
		(currentTime.getMonth() + 1).toString().padStart(2, "0") +
		currentTime.getDate().toString().padStart(2, "0") +
		currentTime.getHours().toString().padStart(2, "0") +
		currentTime.getMinutes().toString().padStart(2, "0") +
		currentTime.getSeconds().toString().padStart(2, "0");
	const randomDigit = Math.floor(Math.random() * 11);

	return `${prefix}-${dateStr}${randomDigit}`;
}

export async function createLighterOrderWithClient(
	client: LighterOrderClient,
	value: unknown,
	idempotencyKey: string
): Promise<CreateLighterOrderResponse> {
	const input = parseLighterOrderInput(value);
	const orderId = `lighter-order-${idempotencyKey}`;
	const existing = (await client.getDocument(orderId)) as OrderLighter | undefined;
	if (existing) {
		if (existing._type !== "ordersLighter" ||
			semanticLighterOrderInput(existing) !== semanticLighterOrderInput(input)) {
			throw new LighterOrderError(
				"IDEMPOTENCY_CONFLICT",
				"Mã đặt hàng đã được sử dụng cho thông tin đơn khác.",
				409,
			);
		}
		return { order: existing, created: false };
	}

	const productIds = [...new Set(input.orderItems.map((item) => item.product._ref))];
	const typeIds = [...new Set(input.orderItems.map((item) => item.lighterType._ref))];
	const records = await client.fetch<LighterPricingRecords>(
		`{
			"products": *[_type == "lighterProducts" &&
				!(_id in path("drafts.**")) && !(_id in path("versions.**")) &&
				_id in $productIds]{
				_id,
				name,
				"lighterTypeId": lighterType._ref
			},
			"types": *[_type == "lighterType" &&
				!(_id in path("drafts.**")) && !(_id in path("versions.**")) &&
				_id in $typeIds]{
				_id,
				name,
				priceTiers[]{quantity, price}
			},
			"shipping": *[_type == "shippingFee" &&
				!(_id in path("drafts.**")) && !(_id in path("versions.**")) &&
				slug.current in ["da-nang", "toan-quoc"]]{
				_id,
				name,
				fee,
				"slug": slug.current,
				note
			}
		}`,
		{ productIds, typeIds },
	);
	const authoritative = authoritativeLighterOrder(input, records);
	const orderNumber = generateOrderNumber("LIGHTER");
	const newOrder = {
		_id: orderId,
		...authoritative,
		_type: "ordersLighter",
		orderNumber,
		orderDate: new Date().toISOString(),
		telegramNotification: createInitialCommerceNotification(),
	};

	// Ask Sanity for the mutation result so concurrent requests can distinguish
	// the one that created the document from idempotent replays.
	const mutationResult = await client.mutate(
		[{ createIfNotExists: newOrder }],
		{ returnDocuments: false, returnFirst: true, visibility: "sync" }
	);
	const order = (await client.getDocument(newOrder._id)) as OrderLighter | undefined;
	if (!order) {
		throw new Error("Order was not available after idempotent create");
	}
	const created = mutationResult.results?.[0]?.operation === "create";
	if (
		!created &&
		semanticLighterOrderInput(order) !== semanticLighterOrderInput(input)
	) {
		throw new LighterOrderError(
			"IDEMPOTENCY_CONFLICT",
			"Mã đặt hàng đã được sử dụng cho thông tin đơn khác.",
			409,
		);
	}

	return {
		order,
		created,
	};
}

export async function createLighterOrder(
	value: unknown,
	idempotencyKey: string,
): Promise<CreateLighterOrderResponse> {
	return createLighterOrderWithClient(
		getSanityServerClient() as unknown as LighterOrderClient,
		value,
		idempotencyKey,
	);
}

type QuoteRequestClient = {
	getDocument: (id: string) => Promise<unknown>;
	mutate: (
		mutations: Array<Record<string, unknown>>,
		options: Record<string, unknown>,
	) => Promise<{ results?: Array<{ operation?: string }> }>;
};

export async function createQuoteRequestWithClient(
	client: QuoteRequestClient,
	value: unknown,
	idempotencyKey?: string,
): Promise<CreateQuoteRequestResponse> {
	const parsed = parseQuoteRequestInput(value);
	const fingerprint = quoteIdempotencyFingerprint(parsed);

	if (idempotencyKey !== undefined) {
		if (!QUOTE_IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
			throw new QuoteRequestError("INVALID_IDEMPOTENCY_KEY", "Invalid idempotency key", 400);
		}
		const quoteId = `quote-request-${sha256Hex(idempotencyKey)}`;
		const existing = (await client.getDocument(quoteId)) as StoredQuoteRequest | undefined;
		if (existing) {
			const matches =
				existing._type === "form-nhan-bao-gia" &&
				(existing.idempotencyFingerprint
					? existing.idempotencyFingerprint === fingerprint
					: semanticQuoteRequestInput(existing) === semanticQuoteRequestInput(parsed));
			if (!matches) {
				throw new QuoteRequestError(
					"IDEMPOTENCY_CONFLICT",
					"Mã gửi yêu cầu đã được sử dụng cho thông tin báo giá khác.",
					409,
				);
			}
			return { quote: existing, created: false };
		}

		const newQuote: StoredQuoteRequest = {
			_id: quoteId,
			_type: "form-nhan-bao-gia",
			createdAt: new Date().toISOString(),
			...parsed,
			idempotencyFingerprint: fingerprint,
			telegramNotification: createInitialCommerceNotification(),
		};

		const mutationResult = await client.mutate(
			[{ createIfNotExists: newQuote }],
			{ returnDocuments: false, returnFirst: true, visibility: "sync" },
		);
		const quote = (await client.getDocument(quoteId)) as StoredQuoteRequest | undefined;
		if (!quote) {
			throw new Error("Quote request was not available after idempotent create");
		}
		const created = mutationResult.results?.[0]?.operation === "create";
		const matches =
			quote._type === "form-nhan-bao-gia" &&
			(quote.idempotencyFingerprint
				? quote.idempotencyFingerprint === fingerprint
				: semanticQuoteRequestInput(quote) === semanticQuoteRequestInput(parsed));
		if (!created && !matches) {
			throw new QuoteRequestError(
				"IDEMPOTENCY_CONFLICT",
				"Mã gửi yêu cầu đã được sử dụng cho thông tin báo giá khác.",
				409,
			);
		}
		return { quote, created };
	}

	const quoteId = `quote-request-${secureRandomUuid()}`;
	const newQuote: StoredQuoteRequest = {
		_id: quoteId,
		_type: "form-nhan-bao-gia",
		createdAt: new Date().toISOString(),
		...parsed,
		idempotencyFingerprint: fingerprint,
		telegramNotification: createInitialCommerceNotification(),
	};
	await client.mutate(
		[{ create: newQuote }],
		{ returnDocuments: false, returnFirst: true, visibility: "sync" },
	);
	const quote = (await client.getDocument(quoteId)) as StoredQuoteRequest | undefined;
	if (!quote) {
		throw new Error("Quote request was not available after create");
	}
	return { quote, created: true };
}

export async function createQuoteRequest(
	value: unknown,
	idempotencyKey?: string,
): Promise<CreateQuoteRequestResponse> {
	return createQuoteRequestWithClient(
		getSanityServerClient() as unknown as QuoteRequestClient,
		value,
		idempotencyKey,
	);
}

export async function getLighterOrderById(id: string): Promise<OrderLighter> {
	if (!/^lighter-order-[A-Za-z0-9_-]{16,100}$/.test(id)) {
		throw new LighterOrderError("INVALID_ORDER_ID", "Mã nội bộ đơn hàng không hợp lệ.", 400);
	}
	const order = (await getSanityServerClient().getDocument(id)) as OrderLighter | undefined;
	if (!order || order._type !== "ordersLighter") {
		throw new LighterOrderError("ORDER_NOT_FOUND", "Không tìm thấy đơn hàng.", 404);
	}
	return order;
}

export async function updateOrderStatus(
	orderId: string,
	status: OrderLighter["status"]
): Promise<unknown> {
	return getSanityServerClient().patch(orderId).set({ status }).commit();
}

export async function uploadImageAssetToSanity(
	file: Blob | Uint8Array,
	options: { filename?: string; contentType?: string } = {}
): Promise<{ _type: string; asset: { _ref: string; _type: string } }> {
	if (typeof window !== "undefined") throw new Error("Server-only Sanity adapter");
	const projectId = requireServerEnv("NEXT_PUBLIC_SANITY_PROJECT_ID");
	const dataset = requireServerEnv("NEXT_PUBLIC_SANITY_DATASET");
	const token = requireServerEnv("SANITY_TOKEN");
	const contentType =
		options.contentType || (file instanceof Blob && file.type) || "application/octet-stream";
	const url = new URL(
		`https://${projectId}.api.sanity.io/v2022-09-19/assets/images/${encodeURIComponent(dataset)}`
	);
	if (options.filename) {
		url.searchParams.set("filename", options.filename);
	}
	const body =
		file instanceof Blob
			? await file.arrayBuffer()
			: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);

	const response = await fetch(url.toString(), {
		method: "POST",
		headers: {
			Authorization: `Bearer ${token}`,
			"Content-Type": contentType,
		},
		body: body as ArrayBuffer,
	});
	if (!response.ok) {
		throw new Error(`Sanity image upload failed (${response.status})`);
	}
	const payload = (await response.json()) as { document?: { _id?: string } };
	const assetId = payload?.document?._id;
	if (!assetId) {
		throw new Error("Sanity image upload response missing document._id");
	}

	return {
		_type: "image",
		asset: {
			_ref: assetId,
			_type: "reference",
		},
	};
}

// Preserve the default client surface while deferring configuration until a request uses it.
const serverClient = new Proxy({} as ReturnType<typeof createClient>, {
	get(_target, property) {
		const client = getSanityServerClient();
		const value = Reflect.get(client, property);
		return typeof value === "function" ? value.bind(client) : value;
	},
});

export default serverClient;
