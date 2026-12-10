import type { CreateQuoteRequestInput, QuoteRequestForm } from "@/models/quoteRequest";
import { sha256Hex } from "@/utils/worker-crypto";

const QUOTE_FIELDS = new Set([
	"customerName",
	"companyBrand",
	"phone",
	"email",
	"usagePurpose",
	"usagePurposeOtherDetail",
	"quantity",
	"deviceModel",
	"receiveQuoteChannel",
	"receiveQuoteChannelOtherDetail",
	"designStatus",
	"priorityLevel",
	"urgentDate",
	"notes",
]);

export const QUOTE_IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{16,100}$/;

export class QuoteRequestError extends Error {
	constructor(
		public code: string,
		message: string,
		public status = 400
	) {
		super(message);
		this.name = "QuoteRequestError";
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalText(
	value: unknown,
	label: string,
	maxLength: number
): string | undefined {
	if (value === undefined || value === null) return undefined;
	if (typeof value !== "string") {
		throw new QuoteRequestError("INVALID_INPUT", `${label} không hợp lệ.`, 400);
	}
	const trimmed = value.trim();
	if (!trimmed) return undefined;
	if (trimmed.length > maxLength) {
		throw new QuoteRequestError("INVALID_INPUT", `${label} vượt quá độ dài cho phép.`, 400);
	}
	return trimmed;
}

function requiredText(value: unknown, label: string, maxLength: number): string {
	const parsed = optionalText(value, label, maxLength);
	if (!parsed) {
		throw new QuoteRequestError("INVALID_INPUT", "Invalid quote request", 400);
	}
	return parsed;
}

function optionalQuantity(value: unknown): number | undefined {
	if (value === undefined || value === null || value === "") return undefined;
	const parsed = typeof value === "string" ? Number(value.trim()) : value;
	if (
		typeof parsed !== "number" ||
		!Number.isFinite(parsed) ||
		!Number.isInteger(parsed) ||
		parsed < 1 ||
		parsed > 1_000_000
	) {
		throw new QuoteRequestError("INVALID_INPUT", "Số lượng không hợp lệ.", 400);
	}
	return parsed;
}

export function parseQuoteRequestInput(value: unknown): Partial<CreateQuoteRequestInput> & {
	customerName: string;
	phone: string;
	usagePurpose: CreateQuoteRequestInput["usagePurpose"];
} {
	if (!isRecord(value)) {
		throw new QuoteRequestError("INVALID_INPUT", "Invalid quote request", 400);
	}
	const unknownField = Object.keys(value).find((key) => !QUOTE_FIELDS.has(key));
	if (unknownField) {
		throw new QuoteRequestError(
			"INVALID_INPUT",
			`Quote request contains unsupported field: ${unknownField}`,
			400
		);
	}

	const customerName = requiredText(value.customerName, "Tên khách hàng", 200);
	const phone = requiredText(value.phone, "Số điện thoại", 32);
	const usagePurpose = requiredText(
		value.usagePurpose,
		"Mục đích sử dụng",
		128
	) as CreateQuoteRequestInput["usagePurpose"];

	const companyBrand = optionalText(value.companyBrand, "Công ty/Brand", 200);
	const email = optionalText(value.email, "Email", 254);
	const usagePurposeOtherDetail = optionalText(
		value.usagePurposeOtherDetail,
		"Mục đích sử dụng khác",
		2000
	);
	const quantity = optionalQuantity(value.quantity);
	const deviceModel = optionalText(value.deviceModel, "Model thiết bị", 200);
	const receiveQuoteChannel = optionalText(
		value.receiveQuoteChannel,
		"Kênh nhận báo giá",
		64
	) as CreateQuoteRequestInput["receiveQuoteChannel"] | undefined;
	const receiveQuoteChannelOtherDetail = optionalText(
		value.receiveQuoteChannelOtherDetail,
		"Kênh nhận báo giá khác",
		2000
	);
	const designStatus = optionalText(
		value.designStatus,
		"Trạng thái thiết kế",
		64
	) as CreateQuoteRequestInput["designStatus"] | undefined;
	const priorityLevel = optionalText(
		value.priorityLevel,
		"Mức độ ưu tiên",
		64
	) as CreateQuoteRequestInput["priorityLevel"] | undefined;
	const urgentDate = optionalText(value.urgentDate, "Ngày cần", 64);
	const notes = optionalText(value.notes, "Ghi chú", 2000);

	return {
		customerName,
		phone,
		usagePurpose,
		...(companyBrand !== undefined ? { companyBrand } : {}),
		...(email !== undefined ? { email } : {}),
		...(usagePurposeOtherDetail !== undefined ? { usagePurposeOtherDetail } : {}),
		...(quantity !== undefined ? { quantity } : {}),
		...(deviceModel !== undefined ? { deviceModel } : {}),
		...(receiveQuoteChannel !== undefined ? { receiveQuoteChannel } : {}),
		...(receiveQuoteChannelOtherDetail !== undefined
			? { receiveQuoteChannelOtherDetail }
			: {}),
		...(designStatus !== undefined ? { designStatus } : {}),
		...(priorityLevel !== undefined ? { priorityLevel } : {}),
		...(urgentDate !== undefined ? { urgentDate } : {}),
		...(notes !== undefined ? { notes } : {}),
	};
}

export function semanticQuoteRequestInput(
	input: Partial<CreateQuoteRequestInput> | QuoteRequestForm
): string {
	const norm = (value: unknown) =>
		typeof value === "string" ? value.trim() || null : value ?? null;
	const normQty = (value: unknown) => {
		if (value === undefined || value === null || value === "") return null;
		const num = typeof value === "string" ? Number(value.trim()) : value;
		return typeof num === "number" && Number.isFinite(num) ? num : null;
	};
	return JSON.stringify({
		customerName: norm(input.customerName),
		companyBrand: norm(input.companyBrand),
		phone: norm(input.phone),
		email: norm(input.email),
		usagePurpose: norm(input.usagePurpose),
		usagePurposeOtherDetail: norm(input.usagePurposeOtherDetail),
		quantity: normQty(input.quantity),
		deviceModel: norm(input.deviceModel),
		receiveQuoteChannel: norm(input.receiveQuoteChannel),
		receiveQuoteChannelOtherDetail: norm(input.receiveQuoteChannelOtherDetail),
		designStatus: norm(input.designStatus),
		priorityLevel: norm(input.priorityLevel),
		urgentDate: norm(input.urgentDate),
		notes: norm(input.notes),
	});
}

export function quoteIdempotencyFingerprint(
	input: Partial<CreateQuoteRequestInput> | QuoteRequestForm
): string {
	return sha256Hex(semanticQuoteRequestInput(input));
}
