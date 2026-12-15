import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkPrerenderOutput } from './check-prerender-output.mjs';
const root = mkdtempSync(path.join(tmpdir(), 'inut-output-gate-'));
try {
  const cache = path.join(root, '.cloudflare/output/v1/workers/default/assets/_vinext/static-cache');
  mkdirSync(cache, { recursive: true });
  mkdirSync(path.join(root, 'dist/server'), { recursive: true });
  mkdirSync(path.join(root, 'scripts/migration'), { recursive: true });
  mkdirSync(path.join(root, 'artifacts/migration/runtime'), { recursive: true });
  const id = 'a'.repeat(64), buildId = 'fixture';
  const save = (file, value) => writeFileSync(file, JSON.stringify(value));
  const manifest = { buildId, routes: [{ router: 'pages', status: 'rendered', route: '/', revalidate: false }] };
  save(path.join(root, 'dist/server/vinext-prerender.json'), manifest);
  save(path.join(root, 'scripts/migration/prerender-route-inventory.json'), { publicPages: ['pages/index.tsx'] });
  save(path.join(root, 'artifacts/migration/runtime/current-slugs.json'), { paths: [], validation: { status: 'pass' } });
  save(path.join(cache, 'index.json'), { [id]: { kind: 'pages' } });
  const next = { buildId, page: '/', props: { pageProps: {} } };
  const html = (head) => `<html><head>${head}</head><body><script id="__NEXT_DATA__">${JSON.stringify(next)}</script></body></html>`;
  const data = { html: html('<meta name="robots" content="index,follow">'), pageData: next.props };
  save(path.join(cache, `${id}.pages`), data);
  if (checkPrerenderOutput(root) !== 1) throw new Error('Valid fixture failed');
  for (const head of [
    '<meta name="robots" content="noindex,nofollow">',
    "<META CONTENT='follow, NOINDEX' NAME='GoogleBot'>",
    '<meta name=robots content=none>',
    '<meta name="robots" content="index,follow"><meta name="robots" content="noindex">',
  ]) {
    save(path.join(cache, `${id}.pages`), { ...data, html: html(head) });
    let rejected = false;
    try { checkPrerenderOutput(root); } catch (error) { rejected = /Non-indexable public prerender/.test(error.message); }
    if (!rejected) throw new Error(`Non-indexable HTML fixture was accepted: ${head}`);
  }
  for (const head of [
    '<meta name="robots" content="index,follow">',
    '<meta name="robots" content="nosnippet,nofollow">',
    '<meta name="otherbot" content="noindex">',
    `<!-- <meta name="robots" content="noindex"> --><script>const example = '<meta name="robots" content="noindex">';</script>`,
  ]) {
    save(path.join(cache, `${id}.pages`), { ...data, html: html(head) });
    if (checkPrerenderOutput(root) !== 1) throw new Error(`Indexable HTML fixture failed: ${head}`);
  }
  next.page = '/skin/skin-laptop/[slug]';
  next.query = { slug: 'macbook-air', secret: 'do-not-log' };
  save(path.join(root, 'scripts/migration/prerender-route-inventory.json'), { publicPages: ['pages/index.tsx', 'pages/skin/skin-laptop/[slug].tsx'] });
  save(path.join(cache, `${id}.pages`), { ...data, html: html('<meta name="robots" content="noindex">') });
  try {
    checkPrerenderOutput(root);
    throw new Error('Dynamic noindex fixture was accepted');
  } catch (error) {
    if (!error.message.includes('/skin/skin-laptop/[slug] (slug: macbook-air)') || error.message.includes('do-not-log')) throw error;
  }
  next.query.slug = 'bad\nslug';
  save(path.join(cache, `${id}.pages`), { ...data, html: html('<meta name="robots" content="noindex">') });
  try {
    checkPrerenderOutput(root);
    throw new Error('Unsafe slug fixture was accepted');
  } catch (error) {
    if (!error.message.includes('Non-indexable public prerender') || error.message.includes('bad\nslug')) throw error;
  }
  next.page = '/';
  delete next.query;
  save(path.join(cache, `${id}.pages`), data);
  for (const prohibitedRoute of ['/checkout/lighters', '/skin/cart', '/skin/checkout', '/skin/order-tracking']) {
    manifest.routes[0].route = prohibitedRoute;
    save(path.join(root, 'dist/server/vinext-prerender.json'), manifest);
    let rejected = false;
    try { checkPrerenderOutput(root); } catch { rejected = true; }
    if (!rejected) throw new Error(`Prohibited route fixture was accepted: ${prohibitedRoute}`);
  }
  console.log('Prerender output gate fixtures passed');
} finally { rmSync(root, { recursive: true, force: true }); }
