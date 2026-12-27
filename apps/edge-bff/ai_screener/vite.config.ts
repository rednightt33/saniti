import { defineConfig, type Plugin } from 'vite';
import { releaseFilter } from '../shared/release-filter.mjs';
import { slimSession } from '../shared/slim-session.mjs';

/* EXEC-SCREENER-SIMPLE UD929, as the new Screener's (screener2/vite.config.ts): one classic IIFE script at the end of <body> (the sub-app CSP forbids inline
   scripts); base /ai_screener-app/ (a page's folder is its tab id, tests/test_page_apps_wired.py), written to ../static/ai_screener-app. */
function classicScriptAtEnd(): Plugin {
  return { name: 'ai_screener-classic-script', apply: 'build', transformIndexHtml: { order: 'post', handler(html) {
    const m = html.match(/\s*<script type="module" crossorigin src="([^"]+)"><\/script>/); if (!m) throw new Error('ai_screener build: entry script tag not found');
    return html.replace(m[0], '').replace('</body>', `  <script src="${m[1]}"></script>\n</body>`) } } };
}
export default defineConfig(() => ({
  base: '/ai_screener-app/',
  plugins: [slimSession(), releaseFilter({ lab: false }), classicScriptAtEnd()],
  worker: { plugins: () => [releaseFilter({ lab: false })] },
  build: { outDir: '../static/ai_screener-app', emptyOutDir: true, assetsDir: 'assets', sourcemap: false, target: 'es2022', cssTarget: ['chrome111', 'safari16.4', 'firefox113'],
           cssCodeSplit: false, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
}));
