/* eslint-disable camelcase -- Analytics event names and properties are provider contracts. */
import { UsagePurposeValue } from "@/models/quoteRequest";
import { trackEvent } from "@/utils/analytics";
import { getCurrentConsent } from "@/utils/consent";
import envConst from "@/utils/env-const";
import { getUmamiRuntimeConfig } from "@/utils/public-env";
import { umami } from "@/utils/umamiAnalytics";

type ErrorCategory = "required" | "invalid_format" | "invalid_range" | "confirmation_required" | "other";
type FailureCategory = "network_or_transport" | "request_failed";
type Provider = "ga" | "umami";
type ProviderSelection = Record<Provider, boolean>;
type DispatchOutcome = "accepted" | "unavailable" | "failed" | "skipped";
const providers: Provider[] = ["ga", "umami"];
const MAX_START_FAILURES = 3;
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

function safeProduct(product: unknown): string | undefined {
	return typeof product === "string" && productOptions.has(product) ? product : undefined;
}

// "accepted" means the configured collector function was invoked without throwing,
// not that a hosted analytics service has received or processed the event.
function emit(
	event: "form_start" | "form_validation_error" | "form_submit_error",
	product: unknown,
	selection: ProviderSelection,
	extra: { field?: Field; error_category?: ErrorCategory | FailureCategory } = {}
): Record<Provider, DispatchOutcome> {
	const result: Record<Provider, DispatchOutcome> = { ga: "skipped", umami: "skipped" };
	if (typeof window === "undefined") return result;
	try {
		if (getCurrentConsent()?.analytics_storage === "denied") return result;
	} catch {
		return result;
	}
	const productName = safeProduct(product);
	// The route accepts a free-text note query param. Never include the current raw URL/referrer.
	if (selection.ga) {
		try {
			if (typeof window.gtag !== "function") {
				result.ga = "unavailable";
			} else {
				trackEvent(event, {
					form_type: "quote_request",
					...(productName && { product_name: productName }),
					...extra,
					page_path: "/contact/form",
					page_location: `${window.location.origin}/contact/form`,
					page_referrer: "",
				});
				result.ga = "accepted";
			}
		} catch {
			result.ga = "failed";
		}
	}
	if (selection.umami) {
		try {
			const config = getUmamiRuntimeConfig(
				envConst.ENABLE_UMAMI, envConst.UMAMI_WEBSITE_ID, envConst.UMAMI_HOST_URL
			);
			if (!config.configured || typeof window.umami?.track !== "function") {
				result.umami = "unavailable";
			} else {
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
				result.umami = "accepted";
			}
		} catch {
			result.umami = "failed";
		}
	}
	return result;
}

export function createQuoteFormJourney() {
	let started: ProviderSelection = { ga: false, umami: false };
	let failures: Record<Provider, number> = { ga: 0, umami: 0 };
	let firstProduct: { value?: string } | undefined;

	const start = (product: unknown) => {
		if (!firstProduct) firstProduct = { value: safeProduct(product) };
		const result = emit("form_start", firstProduct.value, {
			ga: !started.ga && failures.ga < MAX_START_FAILURES,
			umami: !started.umami && failures.umami < MAX_START_FAILURES,
		});
		for (const provider of providers) {
			if (result[provider] === "accepted") started[provider] = true;
			if (result[provider] === "failed") failures[provider]++;
		}
	};

	const validation = (product: unknown, name: string, category: ErrorCategory) => {
		const field = fieldLabel(name);
		if (field) emit("form_validation_error", product, started, { field, error_category: category });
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
			start(product);
			emit("form_submit_error", product, started, { error_category: error instanceof TypeError ? "network_or_transport" : "request_failed" });
		},
		reset() {
			started = { ga: false, umami: false };
			failures = { ga: 0, umami: 0 };
			firstProduct = undefined;
		},
	};
}
