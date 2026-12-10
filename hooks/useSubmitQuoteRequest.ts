import useSWRMutation from "swr/mutation";
import { quoteRequestApi } from "@/api-client/quoteRequest";
import { CreateQuoteRequestInput, QuoteRequestForm } from "@/models/quoteRequest";

export type SubmitQuoteRequestArg =
	| CreateQuoteRequestInput
	| {
			input: CreateQuoteRequestInput;
			idempotencyKey?: string;
	  };

function isWrappedSubmitArg(
	arg: SubmitQuoteRequestArg
): arg is { input: CreateQuoteRequestInput; idempotencyKey?: string } {
	return (
		typeof arg === "object" &&
		arg !== null &&
		"input" in arg &&
		typeof (arg as { input?: unknown }).input === "object" &&
		(arg as { input?: unknown }).input !== null
	);
}

export function useSubmitQuoteRequest() {
	const { trigger, isMutating, error, reset } = useSWRMutation<
		QuoteRequestForm,
		Error,
		string,
		SubmitQuoteRequestArg
	>("submit-quote-request", async (_key, { arg }) => {
		if (isWrappedSubmitArg(arg)) {
			return await quoteRequestApi.create(arg.input, arg.idempotencyKey);
		}
		return await quoteRequestApi.create(arg);
	});

	return {
		submit: trigger,
		isSubmitting: isMutating,
		error,
		reset,
	};
}
