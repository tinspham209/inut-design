const PRODUCTION_HOSTS = new Set(["inutdesign.com", "www.inutdesign.com"]);
const HSTS = "max-age=31536000; includeSubDomains";
const PRIVATE_ROUTE_PREFIXES = [
	"/builder",
	"/cart",
	"/checkout",
	"/order-tracking",
	"/search",
	"/skin/cart",
	"/skin/checkout",
	"/skin/order-tracking",
	"/creativa/cart",
	"/creativa/checkout",
	"/creativa/order-tracking",
];

function stripNextDataPrefix(pathname: string): string {
	const match = pathname.match(/^\/_next\/data\/[^/]+(\/.*)\.json$/);
	return match ? match[1] : pathname;
}

export function isPrivateRoutePathname(pathname: string): boolean {
	let candidate = stripNextDataPrefix(pathname);
	try {
		candidate = decodeURIComponent(candidate);
	} catch {
		return false;
	}
	candidate = candidate.replace(/\/+$/, "") || "/";
	return PRIVATE_ROUTE_PREFIXES.some(
		(prefix) => candidate === prefix || candidate.startsWith(`${prefix}/`),
	);
}

export function applyPrivateRouteHeaders(request: Request, response: Response): Response {
	const pathname = new URL(request.url).pathname;
	if (!isPrivateRoutePathname(pathname)) return response;
	const headers = new Headers(response.headers);
	headers.set("Referrer-Policy", "no-referrer");
	headers.set("Cache-Control", "no-store");
	headers.set("X-Robots-Tag", "noindex, nofollow");
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
}

export function secureProductionResponse(request: Request, response: Response): Response {
	const secured = applyPrivateRouteHeaders(request, response);
	const url = new URL(request.url);
	const forwardedProtocol =
		request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() ||
		url.protocol.slice(0, -1);
	if (forwardedProtocol !== "https" || !PRODUCTION_HOSTS.has(url.hostname)) return secured;
	const headers = new Headers(secured.headers);
	headers.set("Strict-Transport-Security", HSTS);
	return new Response(secured.body, {
		status: secured.status,
		statusText: secured.statusText,
		headers,
	});
}

export function productionHttpsRedirect(request: Request): Response | null {
	const url = new URL(request.url);
	const forwardedProtocol =
		request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() ||
		url.protocol.slice(0, -1);
	if (forwardedProtocol !== "http" || !PRODUCTION_HOSTS.has(url.hostname)) return null;

	url.protocol = "https:";
	url.hostname = "inutdesign.com";
	url.port = "";
	return new Response(null, {
		status: 308,
		headers: {
			Location: url.toString(),
			"Cache-Control": "no-store",
		},
	});
}
