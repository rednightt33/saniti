import { defineConfig, type Plugin } from 'vite';
import { releaseFilter } from '../shared/release-filter.mjs';

/* EXEC-SCREENER-SIMPLE, as the Pattern Scan page (pattern_scan/vite.config.ts): one classic IIFE script at the end of <body> (the sub-app CSP forbids
   inline scripts); base /screener2-app/ (a page's folder is its tab id, tests/test_page_apps_wired.py), written to ../static/screener2-app. */
function classicScriptAtEnd(): Plugin {
  return { name: 'screener2-classic-script', apply: 'build', transformIndexHtml: { order: 'post', handler(html) {
    const m = html.match(/\s*<script type="module" crossorigin src="([^"]+)"><\/script>/); if (!m) throw new Error('screener2 build: entry script tag not found');
    return html.replace(m[0], '').replace('</body>', `  <script src="${m[1]}"></script>\n</body>`) } } };
}
export default defineConfig(() => ({
  base: '/screener2-app/',
  plugins: [releaseFilter({ lab: false }), classicScriptAtEnd()],
  worker: { plugins: () => [releaseFilter({ lab: false })] },
  // window.css is nested under .oldwin: written flat for the browsers of 2023 on
  build: { outDir: '../static/screener2-app', emptyOutDir: true, assetsDir: 'assets', sourcemap: false, target: 'es2022', cssTarget: ['chrome111', 'safari16.4', 'firefox113'],
           cssCodeSplit: false, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
}));
