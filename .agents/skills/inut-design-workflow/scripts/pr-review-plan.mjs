// Advisory deterministic planner and gate predicates. Never executes commands or writes GitHub.
export function plan(paths) {
  if (!Array.isArray(paths) || paths.length === 0 || paths.some(p=>typeof p!=="string" || !p || p.startsWith("/") || p.split("/").includes(".."))) throw new Error("Expected nonempty repository-relative paths");
  const rules=[
    [4,/^(?:\.agents\/|\.github\/(?!pull_request_template\.md$)|AGENTS\.md$|openspec\/config\.yaml$|scripts\/|artifacts\/migration\/baseline\/|worker\/|wrangler|vite\.config|package\.json$|pnpm-lock\.yaml$|\.env)/,["policy-or-infrastructure-review"]],
    [3,/^(?:pages\/api\/|pages\/checkout\/|api-client\/|sanity\/|store\/|components\/cart\/|utils\/(?:priceCalculator|analytics|umamiAnalytics)|server\/)/,["business-contract-review","pnpm lint","pnpm exec tsc --noEmit","pnpm regression:safe"]],
    [1,/^blog\/.*\.md$/,["scoped-blog-validator","pnpm migration:blog-data","pnpm migration:search-index"]],
    [1,/^(?:data\/product-pages\/|data\/blog-posts\.json$|public\/search-index\.json$|utils\/seo-constants\.ts$)/,["content-contract-review","pnpm migration:search-index"]],
    [2,/^(?:pages\/|components\/|styles\/|hooks\/|next\.config\.js$|lib\/seo-policy\.mjs$)/,["pnpm lint","pnpm exec tsc --noEmit","targeted-browser-if-rendered"]],
    [0,/^(?:README\.md$|docs\/.*\.md$|\.github\/pull_request_template\.md$)/,["static-doc-review"]]
  ];
  const checks=new Set(),unknown=[],classified=[];let risk=0;
  for(const path of [...new Set(paths)]){
    const matches=rules.filter(([,re])=>re.test(path));
    if(!matches.length){unknown.push(path);continue}
    const r=Math.max(...matches.map(([r])=>r));risk=Math.max(risk,r);classified.push({path,risk:r});
    for(const [, , commands] of matches) for(const command of commands) checks.add(command);
    if (/\.(?:ts|tsx)$/.test(path) && r===1) {checks.add("pnpm lint");checks.add("pnpm exec tsc --noEmit")}
    if (/^(?:next\.config\.js$|pages\/(?!api\/|checkout\/)|lib\/seo-policy\.mjs$)/.test(path)) {checks.add("pnpm migration:verify-routes");checks.add("pnpm migration:seo");checks.add("pnpm build:vinext")}
    if (/^(?:\.agents\/|AGENTS\.md$|openspec\/config\.yaml$)/.test(path)) checks.add("bash scripts/validate-ai-config.sh");
  }
  return {risk:unknown.length?Math.max(risk,4):risk,checks:[...checks],unknown,classified,requiresSemanticReview:true};
}

export function decide(input) {
  const {snapshot,evidence,authorized,scopeAllowed,risk,requiredCheckIds,requiredChecks,findings,coverage,attempts,lockHeld,rulesSatisfied,provenanceVerified,alreadyMerged,mergeReceipt,duplicate,repairable}=input;
  if(alreadyMerged===true && typeof mergeReceipt==="string" && mergeReceipt.length) return "MERGED";
  if(duplicate===true && input.priorActionConfirmed===true) return "NOOP";
  if(duplicate===true) return "BLOCKED";
  if(authorized!==true) return "REVIEW_ONLY";
  if(!snapshot||!evidence||!["repository","pr","head","base","policy","requirement","inputs"].every(k=>typeof snapshot[k]==="string"&&snapshot[k].length>0&&snapshot[k]===evidence[k])) return "BLOCKED";
  if(provenanceVerified!==true||scopeAllowed!==true||!Number.isInteger(risk)||risk<0||risk>=3||!Number.isInteger(attempts)||attempts<0||attempts>3||coverage!==true||!Array.isArray(findings)||!Array.isArray(requiredChecks)) return "BLOCKED";
  if(findings.some(f=>!f||typeof f.mergeBlocking!=="boolean"||typeof f.status!=="string"||f.sensitive===true)) return "BLOCKED";
  const blockers=findings.filter(f=>f.mergeBlocking&& !["FIXED","NOT_APPLICABLE"].includes(f.status));
  if(requiredChecks.some(c=>!c||!["PASS","FAIL"].includes(c.status)||c.head!==snapshot.head||c.base!==snapshot.base||c.inputs!==snapshot.inputs)) return "BLOCKED";
  if (!Array.isArray(requiredCheckIds) || requiredCheckIds.length===0 || new Set(requiredCheckIds).size!==requiredCheckIds.length || requiredChecks.length!==requiredCheckIds.length || !requiredCheckIds.every(id=>typeof id==="string" && id.length>0 && requiredChecks.filter(c=>c.id===id).length===1)) return "BLOCKED";
  const failed=requiredChecks.some(c=>c.status==="FAIL");
  if(blockers.length||failed) return attempts<3&&repairable===true?"NEEDS_FIX":"BLOCKED";
  return lockHeld===true&&rulesSatisfied===true?"MERGE_READY":"BLOCKED";
}
