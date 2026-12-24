import assert from "node:assert/strict";
import test from "node:test";
import { isKeychainPath, safeKeychainUrl, sanitizeKeychainProperties } from "../../utils/keychain/privacy.ts";

test("identifies the keychain route without matching unrelated paths", () => {
	assert.equal(isKeychainPath("/builder/keychain?design=private-id"), true);
	assert.equal(isKeychainPath("/builder/lighters"), false);
});

test("removes design queries, fragments, and public asset URLs from telemetry context", () => {
	assert.equal(safeKeychainUrl("https://inutdesign.com/builder/keychain?design=private-id#preview"), "https://inutdesign.com/builder/keychain");
	assert.equal(safeKeychainUrl("https://cdn.sanity.io/images/project/dataset/image-id-2000x2000-png"), "");
	assert.equal(safeKeychainUrl("/builder/keychain?design=private-id"), "/builder/keychain");
});

test("keeps only allow-listed anonymous event fields", () => {
	assert.deepEqual(sanitizeKeychainProperties({ ring_id: "ring-01", mode: "custom", url: "https://cdn.sanity.io/private", design_id: "private-id", query: "private-id", scale: 3 }), { ring_id: "ring-01", mode: "custom", scale: 3 });
});

test("GA and Umami emit one sanitized action without duplicating automatic page views", async () => {
	process.env.NEXT_PUBLIC_ENABLE_UMAMI = "true";
	process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID = "test-site";
	const ga = []; const umami = [];
	const storage = () => { const values = new Map(); return { getItem: (key) => values.get(key) || null, setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key) }; };
	globalThis.localStorage = storage(); globalThis.sessionStorage = storage();
	globalThis.window = {
		location: { pathname: "/builder/keychain", href: "https://inutdesign.com/builder/keychain?design=private-id" },
		gtag: (...args) => ga.push(args),
		umami: { track: (...args) => umami.push(args) },
	};
	globalThis.document = { referrer: "https://inutdesign.com/builder/keychain?design=referrer-id", title: "Keychain" };
	const { trackKeychainAction } = await import("../../utils/keychainAnalytics.ts");
	const { trackPageView } = await import("../../utils/analytics.ts");
	trackKeychainAction("keychain_export", { scale: 3, design_id: "private-id", image_url: "https://cdn.sanity.io/private" });
	assert.equal(ga.length, 1); assert.equal(umami.length, 1);
	assert.deepEqual(ga[0][2], { scale: 3, page_path: "/builder/keychain", page_location: "https://inutdesign.com/builder/keychain", page_referrer: "https://inutdesign.com/builder/keychain" });
	assert.deepEqual(umami[0][1], { scale: 3 });
	trackPageView("/builder/keychain?design=private-id", "Keychain");
	assert.equal(ga[1][2].page_path, "/builder/keychain");
	assert.equal(ga[1][2].page_location, "https://inutdesign.com/builder/keychain");
	assert.equal(umami.length, 1);
	globalThis.window.gtag = undefined; globalThis.window.umami = undefined;
	assert.doesNotThrow(() => trackKeychainAction("keychain_export", { scale: 1 }));
});

test("demo sample activation and stale export discards do not emit real-artwork funnel events", async () => {
	const { readFile } = await import("node:fs/promises");
	const path = await import("node:path");
	const builder = await readFile(path.resolve("components/keychain-builder/KeychainBuilder.tsx"), "utf8");
	const trySampleBlock = builder.slice(builder.indexOf("const onTrySample"), builder.indexOf("const onRing"));
	assert.doesNotMatch(trySampleBlock, /trackKeychainAction\(/, "onTrySample emits zero analytics events");
	assert.doesNotMatch(trySampleBlock, /mediaStore\.register/, "onTrySample never registers in LocalMediaStore");
	const onExportBlock = builder.slice(builder.indexOf("const onExport ="), builder.indexOf("const renderFrontContent"));
	assert.match(onExportBlock, /if \(outcome\.status === "completed"\)\s*\{[\s\S]*?setLastExportedFace\(session\.view\);[\s\S]*?trackKeychainAction\("keychain_export"/, "stale export never emits keychain_export success or false face confirmation");
});

test("A/B variant comparison controls emit zero new analytics events and preserve allowlist", async () => {
	const { readFile } = await import("node:fs/promises");
	const path = await import("node:path");
	const bar = await readFile(path.resolve("components/keychain-builder/controls/VariantCompareBar.tsx"), "utf8");
	const dialog = await readFile(path.resolve("components/keychain-builder/controls/VariantCompareDialog.tsx"), "utf8");
	const helper = await readFile(path.resolve("components/keychain-builder/image/variantComparison.ts"), "utf8");
	const builder = await readFile(path.resolve("components/keychain-builder/KeychainBuilder.tsx"), "utf8");
	assert.doesNotMatch(bar, /trackKeychainAction|umami|gtag/);
	assert.doesNotMatch(dialog, /trackKeychainAction|umami|gtag/);
	assert.doesNotMatch(helper, /trackKeychainAction|umami|gtag/);
	const variantHandlersBlock = builder.slice(
		builder.indexOf("const handleCreateVariantB"),
		builder.indexOf("const compareSnapshot")
	);
	assert.doesNotMatch(variantHandlersBlock, /trackKeychainAction\(/, "variant create/switch/delete handlers emit zero analytics events");
});

test("customer proof flow keeps zero upload, blocks demo analytics, and uses allowlisted customer-proof variant", async () => {
	const { readFile } = await import("node:fs/promises");
	const path = await import("node:path");
	const builder = await readFile(path.resolve("components/keychain-builder/KeychainBuilder.tsx"), "utf8");
	const dialog = await readFile(path.resolve("components/keychain-builder/CustomerProofDialog.tsx"), "utf8");
	const renderProofBlock = builder.slice(
		builder.indexOf("const renderCustomerProof ="),
		builder.indexOf("const routeToExportBlocker =")
	);
	assert.doesNotMatch(renderProofBlock, /resolveConfigForExport|saveKeychainSnapshot|uploadKeychainImage|exportDesign/);
	assert.match(renderProofBlock, /if \(isDemoSampleRef\.current\) return;/);
	assert.match(renderProofBlock, /trackKeychainAction\("keychain_export",\s*\{\s*variant:\s*"customer-proof",\s*result\s*\}\)/);
	assert.doesNotMatch(dialog, /saveKeychainSnapshot|uploadKeychainImage|fetch\(|umami|gtag|trackKeychainAction/);
});
