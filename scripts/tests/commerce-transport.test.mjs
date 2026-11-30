import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { createRuntimeApiHarness } from "../migration/runtime-api-harness.mjs";

register("./scripts/typescript-loader.mjs", pathToFileURL("./"));

const { productionHttpsRedirect, secureProductionResponse } = await import(
	"../../worker/transport.ts"
);

test("production HTTP commerce requests redirect to the canonical HTTPS apex", () => {
	for (const path of [
		"/checkout/lighters",
		"/api/orders/lighters",
		"/api/creativa/quote",
		"/api/creativa/orders",
	]) {
		const response = productionHttpsRedirect(
			new Request(`http://inutdesign.com${path}?source=facebook`, { method: "POST" }),
		);
		assert.equal(response?.status, 308, path);
		assert.equal(
			response?.headers.get("location"),
			`https://inutdesign.com${path}?source=facebook`,
			path,
		);
	}
	const proxied = productionHttpsRedirect(
		new Request("https://inutdesign.com/api/orders/lighters", {
			headers: { "x-forwarded-proto": "http" },
		}),
	);
	assert.equal(proxied?.status, 308);
});

test("production redirect preserves only HTTPS apex traffic and unrelated hosts", () => {
	assert.equal(
		productionHttpsRedirect(new Request("https://inutdesign.com/checkout/lighters")),
		null,
	);
	assert.equal(
		productionHttpsRedirect(new Request("http://preview.inutdesign.com/checkout/lighters")),
		null,
	);
	assert.equal(
		productionHttpsRedirect(new Request("http://example.test/checkout/lighters")),
		null,
	);
	const www = productionHttpsRedirect(new Request("http://www.inutdesign.com/checkout/lighters"));
	assert.equal(www?.headers.get("location"), "https://inutdesign.com/checkout/lighters");
});

test("public responses advertise HSTS", async () => {
	const headers = await readFile(new URL("../../public/_headers", import.meta.url), "utf8");
	assert.match(headers, /Strict-Transport-Security:\s*max-age=31536000;\s*includeSubDomains/);
	const response = secureProductionResponse(
		new Request("https://inutdesign.com/checkout/lighters"),
		new Response("checkout", { status: 200 }),
	);
	assert.equal(
		response.headers.get("strict-transport-security"),
		"max-age=31536000; includeSubDomains",
	);
	assert.equal(
		secureProductionResponse(
			new Request("https://example.test/checkout"),
			new Response("external"),
		).headers.has("strict-transport-security"),
		false,
	);
});

for (const platform of ["worker", "node"]) {
	test(`${platform} commerce APIs reject same-host HTTP origins before business logic`, async () => {
		const runtime = await createRuntimeApiHarness({ platform });
		try {
			for (const path of [
				"/api/orders/lighters",
				"/api/creativa/quote",
				"/api/creativa/orders",
			]) {
				const response = await runtime.fetch(
					new Request(`https://fixture.test${path}`, {
						method: "POST",
						headers: {
							host: "fixture.test",
							origin: "http://fixture.test",
							"content-type": "application/json",
						},
						body: JSON.stringify({}),
					}),
				);
				const payload = await response.json();
				assert.equal(payload.status, 403, path);
				assert.equal(payload.writes, 0, path);
				assert.notEqual(payload.body?.error?.code, "EMPTY_CART", path);
				assert.notEqual(payload.body?.error?.code, "INVALID_CAPABILITY", path);
			}
		} finally {
			await runtime.dispose();
		}
	});
}
