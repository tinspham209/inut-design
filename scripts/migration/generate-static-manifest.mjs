import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { mapSkinCutoverRoutePath } from "../../lib/seo-policy.mjs";

const root = process.cwd();
const outputPath = path.join(root, "artifacts/migration/runtime/static/manifest.json");
const vinextPrerenderPath = "dist/server/vinext-prerender.json";
const nextPagesManifestPath = ".next/server/pages-manifest.json";
const nextPrerenderManifestPath = ".next/prerender-manifest.json";

async function json(relativePath) {
	return JSON.parse(await readFile(path.join(root, relativePath), "utf8"));
}

function sorted(values) {
	return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}

function isPublicRoute(route) {
	return (
		typeof route === "string" &&
		route.startsWith("/") &&
		!route.startsWith("/api/") &&
		!route.includes("[") &&
		!route.includes(":") &&
		!["/404", "/500", "/_app", "/_document", "/_error"].includes(route)
	);
}

function resolveSource() {
	const sourceArg = process.argv.find((arg) => arg.startsWith("--source="));
	if (sourceArg) {
		const requested = sourceArg.slice("--source=".length);
		if (requested !== "vinext" && requested !== "next") {
			throw new Error(`Unsupported --source=${requested}; expected vinext or next.`);
		}
		return requested;
	}
	if (existsSync(path.join(root, vinextPrerenderPath))) return "vinext";
	if (existsSync(path.join(root, nextPagesManifestPath))) return "next";
	return "vinext";
}

async function readGeneratedRoutes(source) {
	if (source === "vinext") {
		const vinextPrerender = await json(vinextPrerenderPath);
		if (!Array.isArray(vinextPrerender?.routes)) {
			throw new Error(`Invalid Vinext prerender manifest at ${vinextPrerenderPath}`);
		}
		return sorted(
			vinextPrerender.routes
				.filter(
					(entry) =>
						entry?.status === "rendered" ||
						(entry?.status === "skipped" && entry?.reason === "ssr"),
				)
				.map((entry) => entry.path ?? entry.route)
				.filter(isPublicRoute),
		);
	}

	const [pagesManifest, prerenderManifest] = await Promise.all([
		json(nextPagesManifestPath),
		json(nextPrerenderManifestPath),
	]);
	return sorted([
		...Object.keys(pagesManifest).filter(isPublicRoute),
		...Object.keys(prerenderManifest.routes ?? {}).filter(isPublicRoute),
	]);
}

const source = resolveSource();
const [routes, slugs, generated] = await Promise.all([
	json("artifacts/migration/baseline/routes.json"),
	json("artifacts/migration/runtime/current-slugs.json"),
	readGeneratedRoutes(source),
]);

if (slugs.validation?.status !== "pass" || !Array.isArray(slugs.paths)) {
	throw new Error("Current slug inventory is invalid");
}

const expected = sorted([
	...routes.routes
		.filter((route) => !route.path.includes("["))
		.map((route) => mapSkinCutoverRoutePath(route.path)),
	...slugs.paths,
]);
const missing = expected.filter((route) => !generated.includes(route));
const unexpected = generated.filter((route) => !expected.includes(route));
const report = {
	schemaVersion: 1,
	source,
	generatedAt: new Date().toISOString(),
	expectedCount: expected.length,
	generatedCount: generated.length,
	expected,
	generated,
	missing,
	unexpected,
	status: missing.length || unexpected.length ? "fail" : "pass",
};

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);

if (report.status !== "pass") {
	console.error(
		`Static manifest (${source}) differs from baseline: ${missing.length} missing, ${unexpected.length} unexpected.`,
	);
	process.exitCode = 1;
} else {
	console.log(`Static manifest (${source}) reconciled ${generated.length} generated public paths.`);
}
