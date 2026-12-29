import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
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
/** the files beside the page's one script, each named by its content; the page asks for them once it stands (src/cards-load.ts): the cards of the answers, the chart of a pattern beside the pointer, and what a press opens (the Columns menu, "Save screen") */
const APART = [['src/over-days.ts', 'days', 'aiDays', '__DAYS__'], ['src/beside-chart.ts', 'beside', 'aiBeside', '__BESIDE__'], ['src/cards.ts', 'cards', 'aiCards', '__CARDS__'], ['src/pat-tip.ts', 'tips', 'aiTips', '__TIPS__'], ['src/panes.ts', 'panes', 'aiPanes', '__PANES__'], ['src/press.ts', 'press', 'aiPress', '__PRESS__']] as const;
function filesApart(): Plugin {
  let made: { name: string; code: string }[] = []; return { name: 'ai_screener-files-apart',
    async config() {
      const file = async ([entry, name, globalName]: (typeof APART)[number]) => { const code = (await bundle({ entryPoints: [entry], bundle: true, format: 'iife', globalName, minify: true, target: 'es2022', charset: 'utf8', write: false, legalComments: 'none', /* the lab's formulas, as in every service that computes (this page is the admin's on the beta alone) */ alias: { '@edge-lab': fileURLToPath(new URL('../terminal/src/lab/index.ts', import.meta.url)) }, define: Object.fromEntries(made.map((x, k) => [APART[k][3], JSON.stringify(x.name)])) })).outputFiles[0].text; return { name: `${name}-${createHash('sha256').update(code).digest('hex').slice(0, 8)}.js`, code } };
      // the first of them is asked for by the second, which holds its name
      made = []; made.push(await file(APART[0])); made.push(...await Promise.all(APART.slice(1).map(file))); return { define: Object.fromEntries(APART.map((x, k) => [x[3], JSON.stringify(made[k].name)])) } },
    generateBundle() { for (const x of made) this.emitFile({ type: 'asset', fileName: `assets/${x.name}`, source: x.code }) } };
}
export default defineConfig(() => ({
  base: '/ai_screener-app/',
  plugins: [filesApart(), slimSession(), releaseFilter({ lab: false }), classicScriptAtEnd()],
  worker: { plugins: () => [releaseFilter({ lab: false })] },
  build: { outDir: '../static/ai_screener-app', emptyOutDir: true, assetsDir: 'assets', sourcemap: false, target: 'es2022', cssTarget: ['chrome111', 'safari16.4', 'firefox113'],
           cssCodeSplit: false, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
}));
