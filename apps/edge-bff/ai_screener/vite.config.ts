import { fileURLToPath } from 'node:url';
import { build as bundle } from 'esbuild';
import { defineConfig, type Plugin } from 'vite';
import { filesApart } from '../shared/files-apart.mjs';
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
const APART = [['src/add.ts', 'add', 'aiAdd', '__ADD__'], ['src/parts.ts', 'parts', 'aiParts', '__PARTS__'], ['src/phone.ts', 'phone', 'aiPhone', '__PHONE__'], ['src/measure-card.ts', 'measure', 'aiMeasure', '__MEASURE__'], ['src/over-days.ts', 'days', 'aiDays', '__DAYS__'], ['src/beside-chart.ts', 'beside', 'aiBeside', '__BESIDE__'], ['src/cards.ts', 'cards', 'aiCards', '__CARDS__'], ['src/pat-tip.ts', 'tips', 'aiTips', '__TIPS__'], ['src/panes.ts', 'panes', 'aiPanes', '__PANES__'], ['src/press.ts', 'press', 'aiPress', '__PRESS__'], ['src/talk.ts', 'talk', 'aiTalk', '__TALK__'], ['src/whole.ts', 'whole', 'aiWhole', '__WHOLE__']] as const;
/* the lab's formulas, as in every service that computes (this page is the admin's on the beta alone) */
const LAB = { alias: { '@edge-lab': fileURLToPath(new URL('../terminal/src/lab/index.ts', import.meta.url)) } };
export default defineConfig(() => ({
  base: '/ai_screener-app/',
  plugins: [filesApart(bundle, APART, LAB) as Plugin, slimSession(), releaseFilter({ lab: false }), classicScriptAtEnd()],
  worker: { plugins: () => [releaseFilter({ lab: false })] },
  build: { outDir: '../static/ai_screener-app', emptyOutDir: true, assetsDir: 'assets', sourcemap: false, target: 'es2022', cssTarget: ['chrome111', 'safari16.4', 'firefox113'],
           cssCodeSplit: false, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
}));
