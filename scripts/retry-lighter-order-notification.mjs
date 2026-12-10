#!/usr/bin/env node
import { register } from "node:module";

const args = process.argv.slice(2);
const orderId = args.find((argument) => argument.startsWith("--order="))?.slice("--order=".length);
const confirmed = args.includes("--confirm-not-sent");
const usage = "node scripts/retry-lighter-order-notification.mjs --order=<lighter-order-id> --confirm-not-sent";
if (
	!orderId ||
	!/^lighter-order-[A-Za-z0-9_-]{16,100}$/.test(orderId) ||
	!confirmed ||
	args.some((argument) => !argument.startsWith("--order=") && argument !== "--confirm-not-sent")
) {
	console.error(`Usage: ${usage}`);
	process.exitCode = 1;
} else {
	try {
		register("./typescript-loader.mjs", import.meta.url);
		const { retryLighterOrderNotificationWithClient } = await import(
			"../utils/telegram/lighter-order.server.ts"
		);
		const outcome = await retryLighterOrderNotificationWithClient(orderId);
		if (!outcome.allowed) {
			console.error(outcome.message);
			process.exitCode = 1;
		} else if (!outcome.result.sent) {
			console.error(
				`Pending notification dispatch did not confirm delivery (status: ${outcome.result.status}). Inspect Sanity Studio and Telegram before following up directly.`,
			);
			process.exitCode = 1;
		} else {
			console.log(`Pending lighter order notification claimed and sent for ${outcome.orderNumber}.`);
		}
	} catch {
		console.error(
			"Retry failed. Check server environment, Sanity connectivity, and prior Telegram delivery before following up manually.",
		);
		process.exitCode = 1;
	}
}
