import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const manifestScript = fileURLToPath(new URL('./generate-static-manifest.mjs', import.meta.url));
const seoScript = fileURLToPath(new URL('./generate-seo-artifacts.mjs', import.meta.url));

const createFixtureRoot = (prefix) => mkdtempSync(path.join(tmpdir(), prefix));
const save = (root, file, value) => {
  const target = path.join(root, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify(value));
};
const run = (root, script, args = []) =>
  spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, NEXT_PUBLIC_SITE_URL: 'https://example.test' },
  });

const oldPath = '/san-pham/skin-laptop/old';
const newPath = '/san-pham/skin-laptop/new';

// 1. Primary Vinext mode (default without .next/)
const vinextRoot = createFixtureRoot('inut-current-slugs-vinext-');
try {
  save(vinextRoot, 'artifacts/migration/baseline/routes.json', {
    routes: [
      { path: '/' },
      { path: '/search' },
      { path: '/san-pham/skin-laptop/[slug]' },
      { path: '/order-tracking/lighters/[slug]' },
    ],
  });
  save(vinextRoot, 'artifacts/migration/baseline/slugs.json', { paths: [oldPath], validation: { status: 'pass' } });
  save(vinextRoot, 'artifacts/migration/runtime/current-slugs.json', { paths: [newPath], validation: { status: 'pass' } });
  save(vinextRoot, 'dist/server/vinext-prerender.json', {
    routes: [
      { route: '/', status: 'rendered' },
      { route: newPath, status: 'rendered' },
      { route: '/search', status: 'skipped', reason: 'ssr' },
      { route: '/order-tracking/lighters/:slug', status: 'skipped', reason: 'ssr' },
      { route: '/api/orders/lighters', status: 'skipped', reason: 'api' },
    ],
  });

  if (run(vinextRoot, manifestScript).status !== 0 || run(vinextRoot, seoScript).status !== 0) {
    throw new Error('Vinext primary mode did not accept current added/removed slug and SSR public route');
  }
  const manifestReport = JSON.parse(
    readFileSync(path.join(vinextRoot, 'artifacts/migration/runtime/static/manifest.json'), 'utf8'),
  );
  if (manifestReport.source !== 'vinext' || manifestReport.generatedCount !== 3) {
    throw new Error(`Unexpected Vinext manifest report: ${JSON.stringify(manifestReport)}`);
  }
  const sitemap = readFileSync(path.join(vinextRoot, 'public/sitemap.xml'), 'utf8');
  if (!sitemap.includes(newPath) || sitemap.includes(oldPath)) {
    throw new Error('SEO used the stale baseline');
  }

  save(vinextRoot, 'dist/server/vinext-prerender.json', {
    routes: [
      { route: '/', status: 'rendered' },
      { route: oldPath, status: 'rendered' },
      { route: '/search', status: 'skipped', reason: 'ssr' },
    ],
  });
  if (run(vinextRoot, manifestScript, ['--source=vinext']).status === 0) {
    throw new Error('Stale Vinext build passed reconciliation');
  }

  save(vinextRoot, 'dist/server/vinext-prerender.json', {
    routes: [
      { route: '/', status: 'rendered' },
      { route: newPath, status: 'rendered' },
      { route: '/search', status: 'skipped', reason: 'ssr' },
    ],
  });
  save(vinextRoot, 'artifacts/migration/runtime/current-slugs.json', { paths: [newPath], validation: { status: 'fail' } });
  if (run(vinextRoot, manifestScript).status === 0 || run(vinextRoot, seoScript).status === 0) {
    throw new Error('Invalid inventory was accepted in Vinext mode');
  }
} finally {
  rmSync(vinextRoot, { recursive: true, force: true });
}

// 2. Standalone Next.js fallback mode (explicit --source=next and auto-fallback when only .next/ exists)
const nextRoot = createFixtureRoot('inut-current-slugs-next-');
try {
  save(nextRoot, 'artifacts/migration/baseline/routes.json', {
    routes: [{ path: '/' }, { path: '/san-pham/skin-laptop/[slug]' }],
  });
  save(nextRoot, 'artifacts/migration/baseline/slugs.json', { paths: [oldPath], validation: { status: 'pass' } });
  save(nextRoot, 'artifacts/migration/runtime/current-slugs.json', { paths: [newPath], validation: { status: 'pass' } });
  save(nextRoot, '.next/server/pages-manifest.json', { '/': 'index.js' });
  save(nextRoot, '.next/prerender-manifest.json', { routes: { [newPath]: {} } });

  if (run(nextRoot, manifestScript).status !== 0 || run(nextRoot, manifestScript, ['--source=next']).status !== 0) {
    throw new Error('Next fallback mode did not accept current added/removed slug');
  }
  const fallbackReport = JSON.parse(
    readFileSync(path.join(nextRoot, 'artifacts/migration/runtime/static/manifest.json'), 'utf8'),
  );
  if (fallbackReport.source !== 'next') {
    throw new Error('Expected Next fallback source in manifest report');
  }

  save(nextRoot, '.next/prerender-manifest.json', { routes: { [oldPath]: {} } });
  if (run(nextRoot, manifestScript, ['--source=next']).status === 0) {
    throw new Error('Stale Next build passed reconciliation');
  }

  save(nextRoot, 'artifacts/migration/runtime/current-slugs.json', { paths: [newPath], validation: { status: 'fail' } });
  if (run(nextRoot, manifestScript, ['--source=next']).status === 0) {
    throw new Error('Invalid inventory was accepted in Next fallback mode');
  }
} finally {
  rmSync(nextRoot, { recursive: true, force: true });
}

console.log('Current slug fixtures passed: Vinext primary + Next fallback (added, removed, stale build, invalid inventory)');
