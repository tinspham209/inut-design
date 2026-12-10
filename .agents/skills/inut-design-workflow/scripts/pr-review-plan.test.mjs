import test from "node:test";
import assert from "node:assert/strict";
import { plan, decide } from "./pr-review-plan.mjs";
test("docs", () => assert.ok((()=>plan([".github/pull_request_template.md"]).risk===0)()));
test("blog", () => assert.ok((()=>plan(["blog/new.md","public/search-index.json"]).risk===1)()));
test("mixed escalates", () => assert.ok((()=>plan(["blog/new.md","utils/priceCalculator.ts"]).risk===3)()));
test("unknown", () => assert.ok((()=>plan(["tsconfig.tsbuildinfo"]).unknown.length===1)()));
test("policy", () => assert.ok((()=>plan([".agents/skills/a/SKILL.md"]).risk===4)()));
const good = {
  "snapshot": {
    "head": "h",
    "base": "b",
    "policy": "p",
    "requirement": "r",
    "inputs": "i"
  },
  "evidence": {
    "head": "h",
    "base": "b",
    "policy": "p",
    "requirement": "r",
    "inputs": "i"
  },
  "authorized": true,
  "scopeAllowed": true,
  "risk": 1,
  "requiredChecks": [
    {
      "status": "PASS",
      "head": "h",
      "base": "b",
      "inputs": "i"
    }
  ],
  "findings": [],
  "coverage": true,
  "attempts": 0,
  "lockHeld": true,
  "rulesSatisfied": true,
  "provenanceVerified": true,
  "repairable": true
};
for (const [name, patch, expected] of [
  [
    "ready",
    {},
    "MERGE_READY"
  ],
  [
    "ordinary",
    {
      "authorized": false
    },
    "REVIEW_ONLY"
  ],
  [
    "duplicate",
    {
      "duplicate": true
    },
    "NOOP"
  ],
  [
    "head moved",
    {
      "evidence": {
        "head": "new",
        "base": "b",
        "policy": "p",
        "requirement": "r",
        "inputs": "i"
      }
    },
    "BLOCKED"
  ],
  [
    "base moved",
    {
      "evidence": {
        "head": "h",
        "base": "new",
        "policy": "p",
        "requirement": "r",
        "inputs": "i"
      }
    },
    "BLOCKED"
  ],
  [
    "requirement changed",
    {
      "evidence": {
        "head": "h",
        "base": "b",
        "policy": "p",
        "requirement": "new",
        "inputs": "i"
      }
    },
    "BLOCKED"
  ],
  [
    "missing check",
    {
      "requiredChecks": [
        {
          "status": "NOT_RUN"
        }
      ]
    },
    "BLOCKED"
  ],
  [
    "stale check",
    {
      "requiredChecks": [
        {
          "status": "PASS",
          "head": "old",
          "base": "b",
          "inputs": "i"
        }
      ]
    },
    "BLOCKED"
  ],
  [
    "scope",
    {
      "scopeAllowed": false
    },
    "BLOCKED"
  ],
  [
    "provenance",
    {
      "provenanceVerified": false
    },
    "BLOCKED"
  ],
  [
    "incomplete",
    {
      "coverage": false
    },
    "BLOCKED"
  ],
  [
    "critical",
    {
      "risk": 4
    },
    "BLOCKED"
  ],
  [
    "lock",
    {
      "lockHeld": false
    },
    "BLOCKED"
  ],
  [
    "rules",
    {
      "rulesSatisfied": false
    },
    "BLOCKED"
  ],
  [
    "repair",
    {
      "findings": [
        {
          "mergeBlocking": true,
          "status": "OPEN"
        }
      ]
    },
    "NEEDS_FIX"
  ],
  [
    "exhausted",
    {
      "attempts": 3,
      "findings": [
        {
          "mergeBlocking": true,
          "status": "OPEN"
        }
      ]
    },
    "BLOCKED"
  ],
  [
    "advisory",
    {
      "findings": [
        {
          "mergeBlocking": false,
          "status": "OPEN"
        }
      ]
    },
    "MERGE_READY"
  ],
  [
    "sensitive",
    {
      "findings": [
        {
          "mergeBlocking": true,
          "status": "OPEN",
          "sensitive": true
        }
      ]
    },
    "BLOCKED"
  ],
  [
    "merge readback",
    {
      "alreadyMerged": true,
      "mergeReceipt": "sha"
    },
    "MERGED"
  ]
]) test(name, () => assert.equal(decide({...good,...patch}), expected));
