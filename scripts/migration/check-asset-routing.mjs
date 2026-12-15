import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const config = readFileSync('cloudflare.config.ts', 'utf8');
const section = config.match(/runWorkerFirst:\s*\[([\s\S]*?)\]/)?.[1];
if (!section) throw new Error('Missing static routing rules');

const staticRules = [...section.matchAll(/"([^"]+)"/g)]
  .map((m) => m[1])
  .filter((r) => r.startsWith('/') || r.startsWith('!/'));

const hasProdSeoBypass =
  staticRules.includes('!/robots.txt') &&
  staticRules.includes('!/sitemap.xml') &&
  staticRules.includes('!/llms.txt');

if (!hasProdSeoBypass) {
  throw new Error('cloudflare.config.ts must unconditionally bypass /robots.txt, /sitemap.xml, and /llms.txt');
}

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.posix.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
const excluded = (p) =>
  /(?:^|\/)\.DS_Store$/.test(p) ||
  p === 'keychain/connectors/README.md' ||
  ['.assetsignore', '_headers'].includes(p);
const files = walk('public')
  .map((p) => p.slice('public/'.length))
  .filter((p) => !excluded(p));

const protectedPaths = [
  '/search',
  '/builder',
  '/builder/keychain',
  '/builder/lighters',
  '/cart/lighters',
  '/checkout/lighters',
  '/order-tracking',
  '/order-tracking/lighters/test',
  '/contact/form',
  '/skin/cart',
  '/skin/checkout',
  '/skin/order-tracking',
  '/skin/order-tracking/test',
  '/creativa/cart',
  '/creativa/checkout',
  '/creativa/order-tracking',
  '/creativa/order-tracking/test',
  '/creativa',
  '/creativa/gallery',
  '/creativa/skin-laptop',
  '/skin',
  '/skin/gallery',
  '/skin/skin-laptop',
  '/api/orders/lighters',
  '/_vinext/static-cache/index.json',
  '/_vinext/static-cache/x/_next/static/x',
  '/services/an-pham-bao-bi/decal-nhan-mac',
  '/policies-terms/thong-tin-thanh-toan',
];

function validateProductionRouting() {
  if (
    staticRules.length > 100 ||
    staticRules.some((r) => r.length >= 100) ||
    new Set(staticRules).size !== staticRules.length ||
    !staticRules.includes('/*')
  ) {
    throw new Error('[production] Invalid routing rule count, length, duplicates, or missing root rule');
  }
  const negative = staticRules
    .filter((r) => r.startsWith('!'))
    .map((r) => new RegExp('^' + r.slice(1).split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$'));
  const bypass = (url) => negative.some((pattern) => pattern.test(url));

  for (const p of protectedPaths) {
    if (bypass(p)) throw new Error(`[production] Worker path is bypassed: ${p}`);
  }
  if (!bypass('/robots.txt') || !bypass('/sitemap.xml') || !bypass('/llms.txt')) {
    throw new Error('[production] Production SEO discovery assets are not eligible for bypass');
  }
  const uncovered = files.filter((p) => !bypass('/' + p));
  if (uncovered.length) throw new Error(`[production] Public files without bypass: ${uncovered.join(', ')}`);
  return staticRules.length;
}

const prodCount = validateProductionRouting();
console.log(`Asset routing OK (production: ${prodCount} rules; ${files.length} public files; protected path samples)`);
