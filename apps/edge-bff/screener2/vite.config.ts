import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { releaseFilter } from '../shared/release-filter.mjs';

/* UD665: the indicators of EDGE's own, from the registries' collection as the page is built (its catalog has names of its own: "3-Timeframe Momentum" is I67) */
const edgeIds = ['ind', 'flow'].flatMap(k => { const r = JSON.parse(readFileSync(new URL(`../terminal/src/data/${k}Registry.json`, import.meta.url), 'utf8')); return (r.indicators ?? r) as { id: string; collections?: string[] }[] })
  .filter(r => r.collections?.includes('EDGE')).map(r => r.id);

/* EXEC-SCREENER-SIMPLE, as the Pattern Scan page (pattern_scan/vite.config.ts): one classic IIFE script at the end of <body> (the sub-app CSP forbids
   inline scripts); base /screener2-app/ (a page's folder is its tab id, tests/test_page_apps_wired.py), written to ../static/screener2-app. */
function classicScriptAtEnd(): Plugin {
  return { name: 'screener2-classic-script', apply: 'build', transformIndexHtml: { order: 'post', handler(html) {
    const m = html.match(/\s*<script type="module" crossorigin src="([^"]+)"><\/script>/); if (!m) throw new Error('screener2 build: entry script tag not found');
    return html.replace(m[0], '').replace('</body>', `  <script src="${m[1]}"></script>\n</body>`) } } };
}
export default defineConfig(() => ({
  base: '/screener2-app/',
  define: { __EDGE_IDS__: JSON.stringify(edgeIds) },
  plugins: [releaseFilter({ lab: false }), classicScriptAtEnd()],
  worker: { plugins: () => [releaseFilter({ lab: false })] },
  // window.css is nested under .oldwin: written flat for the browsers of 2023 on
  build: { outDir: '../static/screener2-app', emptyOutDir: true, assetsDir: 'assets', sourcemap: false, target: 'es2022', cssTarget: ['chrome111', 'safari16.4', 'firefox113'],
           cssCodeSplit: false, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
}));
