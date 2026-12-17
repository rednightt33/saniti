import { defineConfig, type Plugin } from 'vite';
import { labProbe, releaseFilter } from '../shared/release-filter.mjs';

/* As the Watchlist page (apps/edge-bff/watchlist/vite.config.ts): one classic IIFE script at the end of <body> (the
   sub-app CSP forbids inline scripts); base /alerts-app/ (edge-bff serves it, the shell shows it in the Alerts tab's frame).
   Every page build applies the release filter (3f): the registries the page reads never carry an item at the lab stage. */
function classicScriptAtEnd(): Plugin {
  return {
    name: 'alerts-classic-script',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const tag = /\s*<script type="module" crossorigin src="([^"]+)"><\/script>/;
        const m = html.match(tag);
        if (!m) throw new Error('alerts build: entry script tag not found');
        return html.replace(tag, '').replace('</body>', `  <script src="${m[1]}"></script>\n</body>`);
      }
    }
  };
}
/* ERRORS M841 (the visual check of 2026-12-17, UD342 "Perbaiki semua 7"): the page names what an alert watches from the
   registries, so a build without the lab items named an alert on a lab indicator by its id ("Indicator · I63") on the
   beta, where the admin makes alerts on them in the Terminal's lab build. As the Backtest: the public build (dist/,
   base /alerts-app/) carries released items only; --mode lab keeps every item, into dist-lab/, which edge-bff serves at
   /alerts-app/lab/ to the admin on the beta only (app/main.py page_app, ALERTS_LAB_APP). */
export default defineConfig(({ mode }) => {
  const lab = mode === 'lab';
  return {
    base: lab ? '/alerts-app/lab/' : '/alerts-app/',
    plugins: [releaseFilter({ lab }), classicScriptAtEnd(), labProbe({ lab })],
    worker: { plugins: () => [releaseFilter({ lab })] },
    build: { outDir: lab ? 'dist-lab' : 'dist', emptyOutDir: true, assetsDir: 'assets', sourcemap: false, target: 'es2022',
             cssCodeSplit: false, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
  };
});
