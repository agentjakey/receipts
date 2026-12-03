import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import config from './wrapped.config.ts';
import { CSP, cloudflareHeaders, siteHeaders, vercelJson } from './scripts/lib/headers.ts';
import { withOwner } from './scripts/lib/owner.ts';
import { assertNoToken } from './scripts/lib/no-token.ts';

assertNoToken('vite');

// Build-time overrides for hosts that serve the site from a subpath (GitHub Pages:
// https://<user>.github.io/<repo>/). Both are read once, here, at build time.
//   WRAPPED_BASE=/receipts/                         asset base path (default /)
//   WRAPPED_SITE_URL=https://<user>.github.io/receipts   overrides config.siteUrl
const BASE = process.env.WRAPPED_BASE || '/';
// Tests only: build from another snapshot file.
const SNAPSHOT_OVERRIDE = process.env.WRAPPED_SNAPSHOT;
const SITE_URL = (process.env.WRAPPED_SITE_URL || config.siteUrl).replace(/\/$/, '');

/** Import .yaml files as plain objects, resolved at build time. */
function yamlPlugin(demo: boolean): Plugin {
  return {
    name: 'wrapped-yaml',
    transform(code, id) {
      if (!/\.ya?ml$/.test(id)) return null;
      return { code: `export default ${JSON.stringify(withOwner(YAML.parse(code), demo))};`, map: null };
    },
  };
}

/** Link preview meta (Open Graph, Twitter), written into index.html at build time from the
 *  same snapshot and content the site uses. og:image is absolute once config.siteUrl is set. */
function metaPlugin(snapshotPath: string, contentFile: string, demo: boolean): Plugin {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return {
    name: 'wrapped-meta',
    transformIndexHtml(html) {
      const snap = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
      const content = withOwner(YAML.parse(fs.readFileSync(contentFile, 'utf8')), demo);
      const name: string = content.owner?.display_name ?? snap.user.login;
      const year = String(snap.window.year);
      const total = Number(snap.contributions.total).toLocaleString('en-US');
      const fill = (s: string) => s.replaceAll('{{name}}', name).replaceAll('{{year}}', year).replaceAll('{{total}}', total);
      const title = `${name}, ${year}`;
      const desc = fill(content.copy?.share?.description ?? '{{name}}, {{year}} in review.');
      const base = SITE_URL;
      const img = `${base}/share/og.png`;
      const tags = [
        `<meta name="description" content="${esc(desc)}" />`,
        `<meta property="og:type" content="website" />`,
        `<meta property="og:title" content="${esc(title)}" />`,
        `<meta property="og:description" content="${esc(desc)}" />`,
        ...(base ? [`<meta property="og:url" content="${esc(base)}/" />`] : []),
        `<meta property="og:image" content="${esc(img)}" />`,
        `<meta property="og:image:width" content="1200" />`,
        `<meta property="og:image:height" content="627" />`,
        `<meta property="og:image:alt" content="${esc(`${title}: ${total} contributions, as a receipt.`)}" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
        `<meta name="twitter:title" content="${esc(title)}" />`,
        `<meta name="twitter:description" content="${esc(desc)}" />`,
        `<meta name="twitter:image" content="${esc(img)}" />`,
        `<meta name="theme-color" content="#eeeae0" />`,
        ...(config.allowIndexing ? [] : [`<meta name="robots" content="noindex, nofollow" />`]),
      ];
      return html.replace('<title>Wrapped</title>', [`<title>${esc(title)}</title>`, ...tags].join('\n    '));
    },
  };
}

/** The CSP again as a <meta> tag, for hosts that can't set headers (GitHub Pages). Same
 *  policy minus frame-ancestors, which browsers ignore in meta. Build only: the dev server
 *  needs inline scripts for hot reload. */
function cspMetaPlugin(): Plugin {
  const policy = CSP.split('; ').filter((d) => !d.startsWith('frame-ancestors')).join('; ');
  return {
    name: 'wrapped-csp-meta',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
    },
  };
}

/** Host config for the static output: dist/vercel.json and dist/_headers. */
function headersPlugin(): Plugin {
  return {
    name: 'wrapped-headers',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'vercel.json', source: JSON.stringify(vercelJson(config.allowIndexing), null, 2) + '\n' });
      this.emitFile({ type: 'asset', fileName: '_headers', source: cloudflareHeaders(config.allowIndexing) });
    },
  };
}

// `vite build --mode demo` bundles the synthetic fixture instead of the real data.
// The choice happens at build time; nothing is read from the environment at runtime.
export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  const contentDir = demo ? config.fixture.content : config.paths.content;
  const contentFile = path.resolve(contentDir, `${config.year}.yaml`);
  const snapshotFile = path.resolve(SNAPSHOT_OVERRIDE || (demo ? config.fixture.snapshot : config.paths.snapshot));
  return {
    base: BASE,
    plugins: [react(), tailwindcss(), yamlPlugin(demo), metaPlugin(snapshotFile, contentFile, demo), cspMetaPlugin(), headersPlugin()],
    preview: { headers: siteHeaders({ allowIndexing: config.allowIndexing, https: false }) },
    resolve: {
      alias: {
        '@snapshot': snapshotFile,
        '@content': contentFile,
      },
    },
    define: {
      __HAS_AUDIO__: JSON.stringify(fs.existsSync('public/audio/loop.mp3')),
      __DEMO__: JSON.stringify(demo),
      __SITE_URL__: JSON.stringify(SITE_URL),
      // Only what the browser needs: no file paths or fixture setup in the bundle.
      __CLIENT_CONFIG__: JSON.stringify({ disabledSlides: config.disabledSlides, durationsMs: config.durationsMs, defaultDurationMs: config.defaultDurationMs, bookLinks: config.bookLinks, makeYourOwn: config.makeYourOwn }),
    },
    // No data: URLs: every asset ships as a file so the CSP can stay 'self' only.
    build: { target: 'es2022', sourcemap: false, assetsInlineLimit: 0 },
    test: { include: ['tests/**/*.test.ts'], environment: 'node' },
  };
});
