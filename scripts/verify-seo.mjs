#!/usr/bin/env node

import { readFileSync, existsSync } from "fs";
import { join, resolve } from "path";
import { PRIVATE_ROUTE_PREFIXES, REDIRECT_ROUTE_PREFIXES } from "../lib/seo-policy.mjs";

const ROOT = resolve(process.argv[2] || process.cwd());
const ROBOTS_PATH = join(ROOT, "public", "robots.txt");
const SITEMAP_PATH = join(ROOT, "public", "sitemap.xml");
const SEARCH_INDEX_PATH = join(ROOT, "public", "search-index.json");

let exitCode = 0;
const fail = (msg) => { console.error("  ✗ " + msg); exitCode = 1; };
const pass = (msg) => { console.log("  ✓ " + msg); };

function assertRobotsTxt(content) {
	console.log("\n[robots.txt]");

	if (!content.includes("Disallow: /*.avif$")) {
		pass("Public AVIF assets are crawlable");
	} else {
		fail("Public AVIF assets are blocked");
	}

	if (!content.includes("Disallow: /_next/static/")) {
		pass("Next static resources are crawlable");
	} else {
		fail("Next static resources are blocked");
	}

	if (content.includes("Disallow: /_next/image")) {
		pass("Disallow: /_next/image present");
	} else {
		fail("Missing Disallow: /_next/image");
	}

	if (/User-agent: OAI-SearchBot[\s\S]*?Allow: \//.test(content)) {
		pass("OAI-SearchBot is allowed");
	} else {
		fail("Missing OAI-SearchBot allow policy");
	}

	if (/User-agent: GPTBot[\s\S]*?Allow: \//.test(content)) {
		pass("GPTBot policy remains allowed");
	} else {
		fail("GPTBot policy changed unexpectedly");
	}

	if (content.includes("Allow: /")) {
		pass("Allow: / present");
	} else {
		fail("Missing Allow: /");
	}

	if (content.includes("Host: https://inutdesign.com")) {
		pass("Host: https://inutdesign.com present");
	} else {
		fail("Missing Host: https://inutdesign.com");
	}

	if (content.includes("Sitemap: https://inutdesign.com/sitemap.xml")) {
		pass("Sitemap: https://inutdesign.com/sitemap.xml present");
	} else {
		fail("Missing Sitemap URL");
	}
}

function assertSitemapXml(content) {
	console.log("\n[sitemap.xml]");

	const urls = [...content.matchAll(/<loc>(.+?)<\/loc>/g)].map((m) => m[1]);

	if (urls.length > 0) {
		pass(`${urls.length} URLs found in sitemap`);
	} else {
		fail("No URLs found in sitemap");
	}

	const searchUrls = urls.filter((u) => u.includes("/search"));
	if (searchUrls.length === 0) {
		pass("/search excluded from sitemap");
	} else {
		fail(`Found ${searchUrls.length} /search URL(s) in sitemap: ${searchUrls[0]}`);
	}

	const queryParamUrls = urls.filter((u) => u.includes("?"));
	if (queryParamUrls.length === 0) {
		pass("No query-parameter URLs in sitemap");
	} else {
		fail(`Found ${queryParamUrls.length} query-parameter URL(s) in sitemap`);
	}

	const disallowedPrefixes = [...PRIVATE_ROUTE_PREFIXES, ...REDIRECT_ROUTE_PREFIXES];
	const exposedOperational = urls.filter((url) => {
		const pathname = new URL(url).pathname;
		return disallowedPrefixes.some(
			(prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
		);
	});
	if (exposedOperational.length === 0) {
		pass("Operational and redirect routes excluded from sitemap");
	} else {
		fail(`Found non-public route(s) in sitemap: ${exposedOperational.slice(0, 5).join(", ")}`);
	}

	const expected = [
		"https://inutdesign.com",
		"https://inutdesign.com/blog",
		"https://inutdesign.com/contact",
		"https://inutdesign.com/san-pham",
		"https://inutdesign.com/san-pham/skin-laptop",
		"https://inutdesign.com/san-pham/skin-nut-phim",
		"https://inutdesign.com/services",
		"https://inutdesign.com/skin",
		"https://inutdesign.com/skin/gallery",
		"https://inutdesign.com/skin/skin-laptop",
		"https://inutdesign.com/skin/skin-laptop/huong-dan-su-dung",
		"https://inutdesign.com/skin/skin-laptop/huong-dan-su-dung/cach-tu-dan-skin-macbook-tai-nha",
	];
	for (const url of expected) {
		if (urls.includes(url)) {
			pass(`${url} in sitemap`);
		} else {
			fail(`${url} missing from sitemap`);
		}
	}
}

function assertSearchIndex(content) {
	console.log("\n[search-index.json]");
	let index;
	try {
		index = JSON.parse(content);
	} catch {
		fail("Search index is not valid JSON");
		return;
	}
	if (index.schemaVersion === 1 && index.documentsHash && index.sourceCommit) {
		pass("Search index metadata present");
	} else {
		fail("Missing search index schema metadata");
	}
	if (Array.isArray(index.documents) && index.documents.length > 0 && index.documents.length === index.documentCount) {
		pass(`${index.documents.length} search documents match documentCount`);
	} else {
		fail("Search index count does not match documents");
		return;
	}
	const urls = index.documents.map((document) => document.url);
	if (new Set(urls).size === urls.length) pass("Search URLs are unique");
	else fail("Search index contains duplicate URLs");
	const prohibited = new Set(["body", "customer", "order", "upload", "token", "secret", "shareLink", "_ref", "_type"]);
	const leaked = index.documents.some((document) => Object.keys(document).some((field) => prohibited.has(field)));
	if (!leaked) pass("Search index excludes prohibited fields");
	else fail("Search index contains a prohibited field");
}

function main() {
	console.log(`🔍 SEO smoke test — ${ROOT}\n`);

	if (!existsSync(ROBOTS_PATH)) {
		fail(`robots.txt not found at ${ROBOTS_PATH}`);
	} else {
		const robots = readFileSync(ROBOTS_PATH, "utf-8");
		assertRobotsTxt(robots);
	}

	if (!existsSync(SITEMAP_PATH)) {
		fail(`sitemap.xml not found at ${SITEMAP_PATH}`);
	} else {
		const sitemap = readFileSync(SITEMAP_PATH, "utf-8");
		assertSitemapXml(sitemap);
	}

	if (!existsSync(SEARCH_INDEX_PATH)) {
		fail(`search-index.json not found at ${SEARCH_INDEX_PATH}`);
	} else {
		assertSearchIndex(readFileSync(SEARCH_INDEX_PATH, "utf-8"));
	}

	console.log(exitCode === 0 ? "\n✅ All SEO smoke tests passed.\n" : `\n❌ ${exitCode} SEO smoke test(s) failed.\n`);
	process.exit(exitCode);
}

main();
