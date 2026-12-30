import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import { labProbe, releaseFilter } from '../shared/release-filter.mjs';

/* EXEC-STRATEGY-ENGINE S2, as the AI Screener's (ai_screener/vite.config.ts): one classic IIFE script at the end of <body> (the sub-app CSP forbids inline
   scripts); base /strategy_monitor-app/ (a page's folder is its tab id, tests/test_page_apps_wired.py), written to ../static/strategy_monitor-app.
   EXEC-INDICATOR-BOARD stage 3: `npm run build` makes two builds, as the Terminal's. The lab one (--mode lab), into ../static/strategy_monitor-app-lab, has the Indicators tab
   ('@edge-lab-board'), which reads the lab's indicators and EDGE Volatile's formula (UD666); edge-bff serves it at /strategy_monitor-app/lab/ only to the admin on the beta. */
function classicScriptAtEnd(): Plugin {
  return { name: 'strategy_monitor-classic-script', apply: 'build', transformIndexHtml: { order: 'post', handler(html) {
    const m = html.match(/\s*<script type="module" crossorigin src="([^"]+)"><\/script>/); if (!m) throw new Error('strategy_monitor build: entry script tag not found');
    return html.replace(m[0], '').replace('</body>', `  <script src="${m[1]}"></script>\n</body>`) } } };
}
const at = (f: string) => fileURLToPath(new URL(f, import.meta.url));
export const pageConfig = ({ lab = false } = {}) => ({
  base: lab ? '/strategy_monitor-app/lab/' : '/strategy_monitor-app/',
  plugins: [releaseFilter({ lab }), classicScriptAtEnd(), labProbe({ lab })],
  worker: { plugins: () => [releaseFilter({ lab })] },
  resolve: { alias: { '@edge-lab-board': at(lab ? './src/board/index.ts' : './src/board/none.ts') } },
  build: { outDir: lab ? '../static/strategy_monitor-app-lab' : '../static/strategy_monitor-app', emptyOutDir: true, assetsDir: 'assets', sourcemap: false, target: 'es2022', cssTarget: ['chrome111', 'safari16.4', 'firefox113'],
           cssCodeSplit: false, rollupOptions: { output: { format: 'iife' as const, inlineDynamicImports: true } } },
});
export default defineConfig(({ mode }) => pageConfig({ lab: mode === 'lab' }));
