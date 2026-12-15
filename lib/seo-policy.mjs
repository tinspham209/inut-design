export const PRIVATE_ROUTE_PREFIXES = [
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

export const REDIRECT_ROUTE_PREFIXES = ["/products", "/macnut", "/creatiave", "/creativa"];

export function mapSkinCutoverRoutePath(pathname) {
	return String(pathname || "/").replace(/^\/creativa(?=\/|$)/, "/skin");
}

export function mapSkinCutoverPageFile(filePath) {
	return String(filePath || "").replace(/^pages\/creativa(?=\/|\.)/, "pages/skin");
}

export function normalizePublicPath(input) {
	const [withoutQuery] = String(input || "/").split(/[?#]/, 1);
	if (!withoutQuery.startsWith("/")) return null;
	if (withoutQuery.length > 1 && withoutQuery.endsWith("/")) {
		return withoutQuery.replace(/\/+$/, "");
	}
	return withoutQuery;
}

export function matchesRoutePrefix(pathname, prefix) {
	return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isIndexablePublicPath(input) {
	const pathname = normalizePublicPath(input);
	if (!pathname || pathname.includes("?") || pathname.includes("#")) return false;
	return ![...PRIVATE_ROUTE_PREFIXES, ...REDIRECT_ROUTE_PREFIXES].some((prefix) =>
		matchesRoutePrefix(pathname, prefix),
	);
}

export function selectPublicPaths(paths) {
	return [
		...new Set(
			paths
				.map(normalizePublicPath)
				.filter((pathname) => pathname && isIndexablePublicPath(pathname)),
		),
	].sort((left, right) => left.localeCompare(right));
}

export const privateHeaderSources = [
	"/cart/:path*",
	"/checkout/:path*",
	"/order-tracking/:path*",
	"/builder/:path*",
	"/search/:path*",
	"/skin/:section(cart|checkout|order-tracking)/:path*",
	"/creativa/:section(cart|checkout|order-tracking)/:path*",
];
