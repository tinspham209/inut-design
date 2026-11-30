/** @type {import('next-sitemap').IConfig} */
import { PRIVATE_ROUTE_PREFIXES, REDIRECT_ROUTE_PREFIXES } from "./lib/seo-policy.mjs";

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://inutdesign.com").replace(
	/\/+$/,
	""
);
const migrationExcludedRoutes = [...PRIVATE_ROUTE_PREFIXES, ...REDIRECT_ROUTE_PREFIXES].flatMap(
	(route) => [route, `${route}/*`],
);
const nextSitemapConfig = {
	siteUrl,
	generateIndexSitemap: false,
	exclude: migrationExcludedRoutes,

	generateRobotsTxt: true,
	robotsTxtOptions: {
		policies: [
			{
				userAgent: "*",
				allow: "/",
				disallow: [
					"/*?updated-max=*",
					"/signup",
					"/_next/image",
					"/apple-app-site-association",
					"/.well-known/",
				],
				host: siteUrl,
				siteMap: `${siteUrl}/sitemap.xml`,
			},
			{ userAgent: "Mediapartners-Google", allow: "/search", disallow: "*archive.html" },
			// AI Search Crawlers — allow full indexing for AI-powered search visibility
			{ userAgent: "GPTBot", allow: "/" },
			{ userAgent: "OAI-SearchBot", allow: "/" },
			{ userAgent: "ChatGPT-User", allow: "/" },
			{ userAgent: "anthropic-ai", allow: "/" },
			{ userAgent: "ClaudeBot", allow: "/" },
			{ userAgent: "PerplexityBot", allow: "/" },
		],
	},
};

export default nextSitemapConfig;
