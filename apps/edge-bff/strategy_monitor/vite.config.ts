import { defineConfig, type Plugin } from 'vite';
import { releaseFilter } from '../shared/release-filter.mjs';

/* EXEC-STRATEGY-ENGINE S2, as the AI Screener's (ai_screener/vite.config.ts): one classic IIFE script at the end of <body> (the sub-app CSP forbids inline
   scripts); base /strategy_monitor-app/ (a page's folder is its tab id, tests/test_page_apps_wired.py), written to ../static/strategy_monitor-app. */
function classicScriptAtEnd(): Plugin {
  return { name: 'strategy_monitor-classic-script', apply: 'build', transformIndexHtml: { order: 'post', handler(html) {
    const m = html.match(/\s*<script type="module" crossorigin src="([^"]+)"><\/script>/); if (!m) throw new Error('strategy_monitor build: entry script tag not found');
    return html.replace(m[0], '').replace('</body>', `  <script src="${m[1]}"></script>\n</body>`) } } };
}
export default defineConfig(() => ({
  base: '/strategy_monitor-app/',
  plugins: [releaseFilter({ lab: false }), classicScriptAtEnd()],
  worker: { plugins: () => [releaseFilter({ lab: false })] },
  build: { outDir: '../static/strategy_monitor-app', emptyOutDir: true, assetsDir: 'assets', sourcemap: false, target: 'es2022', cssTarget: ['chrome111', 'safari16.4', 'firefox113'],
           cssCodeSplit: false, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
}));
