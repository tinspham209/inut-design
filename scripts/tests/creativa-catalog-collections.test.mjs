import assert from "node:assert/strict";
import test from "node:test";
import { parseCatalogCursor } from "../../api-client/creativa-catalog.ts";
import { CREATIVA_COLLECTIONS } from "../../data/creativa/collections.ts";

const cursor = (overrides) => Buffer.from(JSON.stringify({
	v: 1,
	q: "skin",
	at: "2026-12-10T00:00:00Z",
	id: "published-design",
	...overrides,
})).toString("base64url");

test("legacy unfiltered cursors still work for the matching search", () => {
	assert.equal(parseCatalogCursor(cursor({}), "skin")?.id, "published-design");
	assert.throws(() => parseCatalogCursor(cursor({}), "other"), { code: "INVALID_CURSOR" });
	assert.throws(() => parseCatalogCursor(cursor({}), "skin", "soc"), { code: "INVALID_CURSOR" });
});

test("a filtered cursor cannot be reused in another group or unfiltered list", () => {
	const grouped = cursor({ group: "soc" });
	assert.equal(parseCatalogCursor(grouped, "skin", "soc")?.group, "soc");
	assert.throws(() => parseCatalogCursor(grouped, "skin", "hoa"), { code: "INVALID_CURSOR" });
	assert.throws(() => parseCatalogCursor(grouped, "skin"), { code: "INVALID_CURSOR" });
});

test("curated collections have unique ids and no duplicate design assignment", () => {
	const ids = CREATIVA_COLLECTIONS.map(({ id }) => id);
	const slugs = CREATIVA_COLLECTIONS.flatMap(({ slugs }) => slugs);
	assert.equal(new Set(ids).size, ids.length);
	assert.equal(new Set(slugs).size, slugs.length);
	assert.ok(slugs.every((slug) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)));
});
