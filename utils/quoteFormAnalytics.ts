import { UsagePurposeValue } from "@/models/quoteRequest";
import { trackEvent } from "@/utils/analytics";
import { getCurrentConsent } from "@/utils/consent";
import { umami } from "@/utils/umamiAnalytics";

type ErrorCategory = "required" | "invalid_format" | "invalid_range" | "confirmation_required" | "other";
type FailureCategory = "network_or_transport" | "request_failed";
const productOptions = new Set<string>(Object.values(UsagePurposeValue));

// These labels describe the field, never its submitted content.
const fields = {
	customerName: "contact_identity",
	phone: "contact_phone",
	email: "contact_email",
	usagePurpose: "product",
	usagePurposeOtherDetail: "product_detail",
	quantity: "quantity",
	receiveQuoteChannel: "contact_channel",
	receiveQuoteChannelOtherDetail: "contact_channel_detail",
	designStatus: "design_status",
	urgentDate: "urgent_date",
	manualLighterHelp: "manual_lighter_confirmation",
} as const;

type Field = (typeof fields)[keyof typeof fields];
function fieldLabel(name: string): Field | undefined {
	return Object.prototype.hasOwnProperty.call(fields, name) ? fields[name as keyof typeof fields] : undefined;
}

function ruleCategory(type: unknown): ErrorCategory {
	switch (type) {
		case "required": return "required";
		case "pattern":
		case "validate": return "invalid_format";
		case "min":
		case "max":
		case "minLength":
		case "maxLength": return "invalid_range";
		default: return "other";
	}
}

function emit(
	event: "form_start" | "form_validation_error" | "form_submit_error",
	product: unknown,
	extra: { field?: Field; error_category?: ErrorCategory | FailureCategory } = {}
) {
	if (typeof window === "undefined") return;
	try {
		if (getCurrentConsent()?.analytics_storage === "denied") return;
	} catch {
		return;
	}
	const productName = typeof product === "string" && productOptions.has(product) ? product : undefined;
	// The route accepts a free-text note query param. Never include the current raw URL/referrer.
	try {
		trackEvent(event, {
			form_type: "quote_request",
			...(productName && { product_name: productName }),
			...extra,
			page_path: "/contact/form",
			page_location: `${window.location.origin}/contact/form`,
			page_referrer: "",
		});
	} catch {
		// Analytics must not affect form behavior or the other collector.
	}
	try {
		umami.track((props) => ({
			...props,
			name: event,
			url: "/contact/form",
			referrer: "",
			data: {
				formType: "quote_request",
				...(productName && { productName }),
				...extra,
			},
		}));
	} catch {
		// Analytics must not affect form behavior.
	}
}

export function createQuoteFormJourney() {
	let started = false;

	const start = (product: unknown) => {
		if (started) return;
		started = true;
		emit("form_start", product);
	};

	const validation = (product: unknown, name: string, category: ErrorCategory) => {
		const field = fieldLabel(name);
		if (field) emit("form_validation_error", product, { field, error_category: category });
	};

	return {
		start,
		validationErrors(product: unknown, errors: Record<string, { type?: unknown } | undefined>) {
			start(product);
			for (const name of Object.keys(fields)) {
				if (errors[name]) validation(product, name, ruleCategory(errors[name]?.type));
			}
		},
		nativeInvalid(product: unknown, name: string, validity: ValidityState) {
			start(product);
			const category = validity.valueMissing ? "required"
				: validity.rangeUnderflow || validity.rangeOverflow || validity.stepMismatch || validity.tooLong || validity.tooShort
					? "invalid_range"
					: validity.typeMismatch || validity.patternMismatch || validity.badInput ? "invalid_format" : "other";
			validation(product, name, category);
		},
		manualConfirmationRequired(product: unknown) {
			start(product);
			validation(product, "manualLighterHelp", "confirmation_required");
		},
		submitFailure(product: unknown, error: unknown) {
			emit("form_submit_error", product, { error_category: error instanceof TypeError ? "network_or_transport" : "request_failed" });
		},
		reset() {
			started = false;
		},
	};
}
