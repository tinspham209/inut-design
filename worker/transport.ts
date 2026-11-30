const PRODUCTION_HOSTS = new Set(["inutdesign.com", "www.inutdesign.com"]);
const HSTS = "max-age=31536000; includeSubDomains";

export function secureProductionResponse(request: Request, response: Response): Response {
	const url = new URL(request.url);
	const forwardedProtocol =
		request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() ||
		url.protocol.slice(0, -1);
	if (forwardedProtocol !== "https" || !PRODUCTION_HOSTS.has(url.hostname)) return response;
	const headers = new Headers(response.headers);
	headers.set("Strict-Transport-Security", HSTS);
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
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
