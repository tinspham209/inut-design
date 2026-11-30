import { ShippingFee } from "@/models/shippingFee";

export type ShippingResolution =
	| { status: "loading" }
	| { status: "error"; error: unknown }
	| { status: "unresolved"; reason: "address_required" | "configuration_invalid" | "fee_unavailable" }
	| { status: "resolved"; fee: ShippingFee };

export function normalizeShippingAddress(str: string) {
	return str
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "") // remove diacritics
		.replace(/[đĐ]/g, "d")
		.trim();
}

function validFee(value: ShippingFee | undefined): value is ShippingFee {
	return Boolean(
		value &&
			typeof value._id === "string" &&
			value._id.trim() &&
			typeof value.name === "string" &&
			Number.isSafeInteger(value.fee) &&
			value.fee >= 0
	);
}

export function shippingCodeForAddress(
	address: string | undefined,
): "da-nang" | "toan-quoc" {
	const norm = normalizeShippingAddress(address || "");
	return /(^|[^a-z])da\s*nang([^a-z]|$)/.test(norm) || norm.includes("danang")
		? "da-nang"
		: "toan-quoc";
}

export function resolveShippingFee(
	address: string | undefined,
	fees: ShippingFee[],
	options: { loading?: boolean; error?: unknown } = {},
): ShippingResolution {
	if (options.loading) return { status: "loading" };
	if (options.error) return { status: "error", error: options.error };
	const norm = normalizeShippingAddress(address || "");
	if (norm.length < 3) return { status: "unresolved", reason: "address_required" };

	const slug = shippingCodeForAddress(norm);
	const matches = fees.filter((fee) => fee.slug === slug);
	if (matches.length !== 1) {
		return {
			status: "unresolved",
			reason: matches.length > 1 ? "configuration_invalid" : "fee_unavailable",
		};
	}
	const fee = matches[0];
	if (!validFee(fee)) return { status: "unresolved", reason: "configuration_invalid" };
	return { status: "resolved", fee };
}

export function detectShippingFee(address: string, fees: ShippingFee[]): ShippingFee | undefined {
	const resolution = resolveShippingFee(address, fees);
	return resolution.status === "resolved" ? resolution.fee : undefined;
}

export function formatShippingFee(fee?: number) {
	if (fee == null) return "—";
	return fee.toLocaleString("vi-VN") + "₫";
}
