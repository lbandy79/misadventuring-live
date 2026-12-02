import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import type { Plugin } from 'vite';

/**
 * Per-route link previews. The app is a single-page app, and link scrapers
 * (Facebook, iMessage, Discord, Slack) don't run JavaScript, so every URL
 * would preview as the generic homepage. For routes that get shared on their
 * own, this writes a copy of the built index.html (e.g. dist/casting.html)
 * with that route's title and preview tags. platform/vercel.json rewrites the
 * route to that file; the React app then boots as normal.
 * Keep each title in sync with the page's document.title.
 */
const SITE_URL = 'https://themisadventuringparty.com';
const ROUTE_META: Record<string, { title: string; description: string }> = {
  casting: {
    title: 'Casting Call: Soggy Bottom Pirates | The Misadventuring Party',
    description:
      "We're casting local Orlando actors for Soggy Bottom Pirates: one shared world, small rotating crews. Apply in about five minutes.",
  },
};

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function routeMetaPages(): Plugin {
  return {
    name: 'mtp-route-meta-pages',
    apply: 'build',
    writeBundle(options) {
      const outDir = options.dir!;
      const base = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
      for (const [route, meta] of Object.entries(ROUTE_META)) {
        const title = escapeAttr(meta.title);
        const desc = escapeAttr(meta.description);
        const url = `${SITE_URL}/${route}`;
        const replacements: Array<[RegExp, string]> = [
          [/<title>[^<]*<\/title>/, `<title>${title}</title>`],
          [/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${desc}" />`],
          [/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${title}" />`],
          [/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${desc}" />`],
          [
            /<meta property="og:image" content="[^"]*" \/>/,
            `<meta property="og:image" content="${SITE_URL}/images/mtp-logo.png" />\n`
              + `    <meta property="og:url" content="${url}" />\n`
              + `    <link rel="canonical" href="${url}" />\n`
              + `    <meta name="twitter:title" content="${title}" />\n`
              + `    <meta name="twitter:description" content="${desc}" />`,
          ],
          // The logo is square; "summary" shows it whole instead of cropped.
          [/<meta name="twitter:card" content="[^"]*" \/>/, '<meta name="twitter:card" content="summary" />'],
        ];
        let html = base;
        for (const [pattern, replacement] of replacements) {
          if (!pattern.test(html)) {
            throw new Error(`[route-meta] ${route}: index.html no longer matches ${pattern}`);
          }
          html = html.replace(pattern, replacement);
        }
        fs.writeFileSync(path.join(outDir, `${route}.html`), html);
      }
    },
  };
}

/**
 * Vite config for the unified MTP platform app.
 *
 * Phase 4 scaffold — runs alongside the existing live show app
 * (misadventuring-live-starter) in the same repo so we can share
 * node_modules and src/lib without npm workspaces gymnastics.
 *
 * Run with:
 *   npm run dev:platform   - dev server on port 3001
 *   npm run build:platform - emits to dist-platform/
 */
export default defineConfig({
  plugins: [react(), routeMetaPages()],
  root: path.resolve(__dirname),
  publicDir: path.resolve(__dirname, '../public'),
  server: {
    port: 3001,
    open: true,
  },
  resolve: {
    alias: {
      // Reach back into the live-show app's shared lib (Phase 2-3 work).
      '@mtp/lib': path.resolve(__dirname, '../src/lib'),
      '@mtp/firebase': path.resolve(__dirname, '../src/firebase.ts'),
      '@mtp/themes': path.resolve(__dirname, '../src/themes'),
      '@mtp/data': path.resolve(__dirname, '../src/data'),
    },
  },
  build: {
    // Default to platform/dist so Vercel (with Root Directory = platform/)
    // finds the output without escaping the root. Override via VITE_PLATFORM_OUT_DIR
    // if you need the legacy ../dist-platform path locally.
    outDir: process.env.VITE_PLATFORM_OUT_DIR
      ? path.resolve(process.cwd(), process.env.VITE_PLATFORM_OUT_DIR)
      : path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
  },
  // Inherit env from the parent project (.env.local at repo root).
  envDir: path.resolve(__dirname, '..'),
});
