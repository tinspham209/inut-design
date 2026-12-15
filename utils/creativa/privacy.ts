import { SITE_URL } from "@/utils/siteUrl";

export function isCreativaPath(path: string): boolean {
	return /^\/(?:skin|creativa)(?:\/|$)/.test(path.split("?")[0]);
}

export const CREATIVA_PRIVATE_PROPERTY =
	/customer|phone|email|address|note|capability|public.?id|order.?id|order.?number|search.?term|idempotency|print.?asset|production|fit.?reference|artwork|account.?number|account.?holder|account.?name|transfer.?content|transfer.?context/i;

export function safeCreativaUrl(input: string): string {
	if (!input) return input;
	try {
		const url = new URL(input, SITE_URL);
		const creator =
			/^\/(?:(?:api\/)?creativa|skin)(?:\/|$)/.test(url.pathname) ||
			/^\/_next\/data\/[^/]+\/(?:skin|creativa)(?:\/|$)/.test(url.pathname);
		const keychain = /^\/builder\/keychain(?:\/|$)/.test(url.pathname);
		if (keychain) {
			url.search = "";
			url.hash = "";
		} else if (creator) {
			url.pathname = url.pathname
				.replace(/^(\/(?:skin|creativa)\/order-tracking)\/[^/]+\/?$/, "$1/[id]")
				.replace(/^(\/api\/creativa\/orders)\/[A-Za-z0-9_-]{10}\/?$/, "$1/[id]")
				.replace(/^(\/_next\/data\/[^/]+\/(?:skin|creativa)\/order-tracking)\/[^/]+\.json$/, "$1/[id].json");
			url.search = "";
			url.hash = "";
		}
		return /^https?:/.test(input) ? url.toString() : `${url.pathname}${url.search}${url.hash}`;
	} catch {
		return "/skin";
	}
}
