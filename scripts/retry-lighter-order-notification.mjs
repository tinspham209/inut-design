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
		const [{ getLighterOrderById }, { dispatchPersistedLighterOrderNotification }] =
			await Promise.all([
				import("../api-client/sanity-server.ts"),
				import("../utils/telegram/lighter-order.server.ts"),
			]);
		const order = await getLighterOrderById(orderId);
		await dispatchPersistedLighterOrderNotification(order);
		console.log(`Persisted lighter order notification retried for ${order.orderNumber}.`);
	} catch {
		console.error(
			"Retry failed. Check server environment, Sanity connectivity, and prior Telegram delivery before retrying.",
		);
		process.exitCode = 1;
	}
}
