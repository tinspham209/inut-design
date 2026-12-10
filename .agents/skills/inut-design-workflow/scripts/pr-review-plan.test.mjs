import test from "node:test";
import assert from "node:assert/strict";
import { plan, decide } from "./pr-review-plan.mjs";

test("docs", () => assert.equal(plan([".github/pull_request_template.md"]).risk, 0));
test("blog", () => assert.equal(plan(["blog/new.md", "public/search-index.json"]).risk, 1));
test("mixed escalates", () => assert.equal(plan(["blog/new.md", "utils/priceCalculator.ts"]).risk, 3));
test("unknown", () => assert.equal(plan(["tsconfig.tsbuildinfo"]).unknown.length, 1));
test("policy", () => assert.equal(plan([".agents/skills/a/SKILL.md"]).risk, 4));
test("existing page copy does not require route/SEO/build by path alone", () => {
  const result = plan(["pages/about-us/index.tsx"]);
  assert.ok(result.requiresSemanticReview);
  assert.ok(result.checks.includes("semantic-route-impact-review"));
  assert.ok(result.checks.includes("pnpm lint"));
  for (const command of ["pnpm migration:verify-routes", "pnpm migration:seo", "pnpm build:vinext"]) {
    assert.ok(!result.checks.includes(command));
  }
});
test("changed route contract requires route, SEO and build checks", () => {
  const result = plan(["pages/new-page.tsx"], { routeContractChanged: true });
  for (const command of ["pnpm migration:verify-routes", "pnpm migration:seo", "pnpm build:vinext"]) assert.ok(result.checks.includes(command));
});
test("indexing-only impact adds SEO, not runtime build", () => {
  const result = plan(["pages/about-us/index.tsx"], { indexingChanged: true });
  assert.ok(result.checks.includes("pnpm migration:seo"));
  assert.ok(!result.checks.includes("pnpm build:vinext"));
});
test("runtime impact adds build", () => assert.ok(plan(["components/common/Layout.tsx"], { runtimeChanged: true }).checks.includes("pnpm build:vinext")));
test("next config requests semantic route review", () => assert.ok(plan(["next.config.js"]).checks.includes("semantic-route-impact-review")));

const snapshot = { repository:"repo", pr:"12", head:"h", base:"b", policy:"p", requirement:"r", inputs:"i" };
const check = { id:"blog", status:"PASS", snapshot:{...snapshot}, definitionFingerprint:"trusted-command-v1" };
const good = {
  snapshot, evidence:{...snapshot}, authorized:true, scopeAllowed:true, risk:1,
  requiredCheckIds:["blog"],
  requiredCheckDefinitions:[{id:"blog", definitionFingerprint:"trusted-command-v1"}],
  requiredChecks:[check], findings:[], coverage:true, attempts:0, lockHeld:true,
  rulesSatisfied:true, provenanceVerified:true, repairable:true
};

for (const [name, patch, expected] of [
  ["ready", {}, "MERGE_READY"],
  ["ordinary", {authorized:false}, "REVIEW_ONLY"],
  ["duplicate", {duplicate:true, priorActionConfirmed:true}, "NOOP"],
  ["head moved", {evidence:{...snapshot,head:"new"}}, "BLOCKED"],
  ["base moved", {evidence:{...snapshot,base:"new"}}, "BLOCKED"],
  ["requirement changed", {evidence:{...snapshot,requirement:"new"}}, "BLOCKED"],
  ["missing check", {requiredChecks:[{status:"NOT_RUN"}]}, "BLOCKED"],
  ["stale check", {requiredChecks:[{...check,snapshot:{...snapshot,head:"old"}}]}, "BLOCKED"],
  ["scope", {scopeAllowed:false}, "BLOCKED"],
  ["provenance", {provenanceVerified:false}, "BLOCKED"],
  ["incomplete", {coverage:false}, "BLOCKED"],
  ["critical", {risk:4}, "BLOCKED"],
  ["lock", {lockHeld:false}, "BLOCKED"],
  ["rules", {rulesSatisfied:false}, "BLOCKED"],
  ["repair", {findings:[{mergeBlocking:true,status:"OPEN"}]}, "NEEDS_FIX"],
  ["exhausted", {attempts:3,findings:[{mergeBlocking:true,status:"OPEN"}]}, "BLOCKED"],
  ["advisory", {findings:[{mergeBlocking:false,status:"OPEN"}]}, "MERGE_READY"],
  ["sensitive", {findings:[{mergeBlocking:true,status:"OPEN",sensitive:true}]}, "BLOCKED"],
  ["merge readback", {alreadyMerged:true,mergeReceipt:"sha"}, "MERGED"],
  ["omitted required check", {requiredChecks:[]}, "BLOCKED"],
  ["unconfirmed duplicate", {duplicate:true}, "BLOCKED"],
  ["wrong check id", {requiredChecks:[{...check,id:"other"}]}, "BLOCKED"],
  ["cross-PR evidence", {evidence:{...snapshot,pr:"13"}}, "BLOCKED"],
  ["current envelope with stale check requirement", {requiredChecks:[{...check,snapshot:{...snapshot,requirement:"old"}}]}, "BLOCKED"],
  ["current envelope with stale check policy", {requiredChecks:[{...check,snapshot:{...snapshot,policy:"old"}}]}, "BLOCKED"],
  ["current envelope with stale check PR", {requiredChecks:[{...check,snapshot:{...snapshot,pr:"13"}}]}, "BLOCKED"],
  ["current envelope with stale check definition", {requiredChecks:[{...check,definitionFingerprint:"old-command"}]}, "BLOCKED"],
  ["changed trusted command with unchanged check ID", {requiredCheckDefinitions:[{id:"blog",definitionFingerprint:"trusted-command-v2"}]}, "BLOCKED"],
  ["missing execution snapshot", {requiredChecks:[{...check,snapshot:undefined}]}, "BLOCKED"],
  ["missing check definition", {requiredCheckDefinitions:[]}, "BLOCKED"],
  ["missing result fingerprint", {requiredChecks:[{...check,definitionFingerprint:""}]}, "BLOCKED"],
  ["duplicate definition", {requiredCheckDefinitions:[{id:"blog",definitionFingerprint:"trusted-command-v1"},{id:"blog",definitionFingerprint:"trusted-command-v1"}]}, "BLOCKED"],
  ["current check failed", {requiredChecks:[{...check,status:"FAIL"}]}, "NEEDS_FIX"],
]) test(name, () => assert.equal(decide({...good,...patch}), expected));
