import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const rawArgs = process.argv.slice(2).filter((arg) => arg !== "--");
const rebuild = rawArgs.includes("--rebuild");
const verify = rawArgs.includes("--verify");
const forwardedArgs = rawArgs.filter((arg) => !["--rebuild", "--verify", "--prebuilt"].includes(arg));

const channel = process.env.DEPLOYMENT_CHANNEL?.trim() || "production";
if (channel !== "production") {
	console.error(`Local deploy requires DEPLOYMENT_CHANNEL=production (received "${channel}").`);
	process.exit(1);
}

const childEnv = {
	...process.env,
	DEPLOYMENT_CHANNEL: "production",
};

function runPnpmExec(args) {
	const result = spawnSync("pnpm", ["exec", ...args], {
		cwd: root,
		stdio: "inherit",
		env: childEnv,
	});
	if (result.error) throw result.error;
	if (result.status !== 0) process.exit(result.status ?? 1);
}

if (rebuild) {
	runPnpmExec(["vinext-cloudflare", "deploy", ...forwardedArgs]);
	process.exit(0);
}

const bundleDir = path.join(root, ".cloudflare/output/v1/workers/default");
if (!existsSync(bundleDir)) {
	console.error(
		"Missing prebuilt Cloudflare bundle at .cloudflare/output/v1/workers/default. Run `pnpm release:local` (or `pnpm build:vinext`) first.",
	);
	process.exit(1);
}

const manifestPath = path.join(root, "artifacts/migration/release/release-manifest.json");
if (!existsSync(manifestPath)) {
	console.error(
		"Missing release manifest at artifacts/migration/release/release-manifest.json. Run `pnpm release:local` first.",
	);
	process.exit(1);
}

let manifest;
try {
	manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
} catch (error) {
	console.error(`Invalid release manifest JSON at ${manifestPath}: ${error.message}`);
	process.exit(1);
}

const currentHeadSha = execFileSync("git", ["rev-parse", "HEAD"], {
	cwd: root,
	encoding: "utf8",
}).trim();

if (!manifest?.commitSha || manifest.commitSha !== currentHeadSha) {
	console.error(
		`Release manifest commitSha (${manifest?.commitSha ?? "missing"}) does not match current HEAD (${currentHeadSha}). Run \`pnpm release:local\` before deploying.`,
	);
	process.exit(1);
}

if (manifest.channel !== "production") {
	console.error(
		`Release manifest channel (${manifest.channel ?? "missing"}) must be "production". Run \`pnpm release:local\` before deploying.`,
	);
	process.exit(1);
}

if (verify) {
	const checks = [
		["scripts/migration/check-prerender-routes.mjs"],
		["scripts/migration/check-asset-routing.mjs"],
		["scripts/migration/check-prerender-output.mjs"],
		["scripts/migration/generate-static-manifest.mjs", "--source=vinext"],
	];
	for (const checkArgs of checks) {
		const result = spawnSync(process.execPath, checkArgs, {
			cwd: root,
			stdio: "inherit",
			env: childEnv,
		});
		if (result.error) throw result.error;
		if (result.status !== 0) process.exit(result.status ?? 1);
	}
}

runPnpmExec(["cf", "deploy", "--prebuilt", ...forwardedArgs]);
