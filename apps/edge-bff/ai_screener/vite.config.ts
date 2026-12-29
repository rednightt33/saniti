import { createHash } from 'node:crypto';
import { build as bundle } from 'esbuild';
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
/** src/cards.ts as a file of its own beside the page's one script, named by its content; the page asks for it once it stands (src/cards-load.ts) */
function cardsApart(): Plugin {
  let code = '', name = ''; return { name: 'ai_screener-cards',
    async config() { code = (await bundle({ entryPoints: ['src/cards.ts'], bundle: true, format: 'iife', globalName: 'aiCards', minify: true, target: 'es2022', charset: 'utf8', write: false, legalComments: 'none' })).outputFiles[0].text; name = `cards-${createHash('sha256').update(code).digest('hex').slice(0, 8)}.js`; return { define: { __CARDS__: JSON.stringify(name) } } },
    generateBundle() { this.emitFile({ type: 'asset', fileName: `assets/${name}`, source: code }) } };
}
export default defineConfig(() => ({
  base: '/ai_screener-app/',
  plugins: [cardsApart(), slimSession(), releaseFilter({ lab: false }), classicScriptAtEnd()],
  worker: { plugins: () => [releaseFilter({ lab: false })] },
  build: { outDir: '../static/ai_screener-app', emptyOutDir: true, assetsDir: 'assets', sourcemap: false, target: 'es2022', cssTarget: ['chrome111', 'safari16.4', 'firefox113'],
           cssCodeSplit: false, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
}));
