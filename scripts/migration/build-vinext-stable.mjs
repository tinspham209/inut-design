import { spawnSync } from "node:child_process";
import process from "node:process";

const marker = "No build output found";
const command = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

for (let attempt = 1; attempt <= 2; attempt++) {
	const result = spawnSync(command, ["exec", "vite", "build"], {
		cwd: process.cwd(),
		encoding: "utf8",
		env: process.env,
		maxBuffer: 64 * 1024 * 1024,
	});
	process.stdout.write(result.stdout || "");
	process.stderr.write(result.stderr || "");
	if (result.status === 0) process.exit(0);

	const output = `${result.stdout || ""}\n${result.stderr || ""}`;
	if (
		attempt === 1 &&
		output.includes(marker) &&
		output.includes("prerender render server exited")
	) {
		console.warn(
			"[build-vinext] Vinext/Cloudflare prerender entry race detected; retrying one clean Vite build.",
		);
		continue;
	}
	process.exit(result.status ?? 1);
}
