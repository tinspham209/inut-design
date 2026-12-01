import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const errors = [];

for (const file of ["public/sitemap.xml", "public/robots.txt"]) {
	const content = await readFile(path.join(root, file), "utf8");
	if (!content.includes("https://inutdesign.com")) errors.push(`${file} lost the production host.`);
	if (/workers\.dev|trycloudflare|preview\./i.test(content)) {
		errors.push(`${file} contains a preview hostname.`);
	}
}

const searchIndex = await readFile(path.join(root, "public/search-index.json"), "utf8").catch(() => "");
if (/workers\.dev|trycloudflare|preview\./i.test(searchIndex)) {
	errors.push("public/search-index.json contains a preview hostname.");
}

const cfConfig = await readFile(path.join(root, "cloudflare.config.ts"), "utf8");
if (!/previewUrls:\s*false/.test(cfConfig)) {
	errors.push("cloudflare.config.ts must disable previewUrls (previewUrls: false).");
}
if (
	!cfConfig.includes('DEPLOYMENT_CHANNEL: bindings.text("production")') ||
	cfConfig.includes("PREVIEW_SITE_URL")
) {
	errors.push("cloudflare.config.ts must hardcode production DEPLOYMENT_CHANNEL without PREVIEW_SITE_URL.");
}
if (
	!cfConfig.includes("!/robots.txt") ||
	!cfConfig.includes("!/sitemap.xml") ||
	!cfConfig.includes("!/llms.txt")
) {
	errors.push("cloudflare.config.ts must bypass /robots.txt, /sitemap.xml, and /llms.txt unconditionally.");
}

const nextConfig = await readFile(path.join(root, "next.config.js"), "utf8");
if (nextConfig.includes('deploymentChannel === "preview"') || !nextConfig.includes("privateHeaderSources")) {
	errors.push("next.config.js must remove preview X-Robots-Tag control while retaining privateHeaderSources.");
}

const headersFile = await readFile(path.join(root, "public/_headers"), "utf8");
if (/x-robots-tag/i.test(headersFile)) {
	errors.push("public/_headers must not set X-Robots-Tag.");
}

if (errors.length) {
	console.error(`SEO host check failed (${errors.length}):`);
	for (const error of errors) console.error(`- ${error}`);
	process.exitCode = 1;
} else {
	console.log("SEO host invariants passed: production canonical host retained, preview URLs disabled.");
}
