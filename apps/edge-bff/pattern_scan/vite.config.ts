import { defineConfig, type Plugin } from 'vite';
import { releaseFilter } from '../shared/release-filter.mjs';

/* EXEC-CHART-PATTERNS F3, as the Leaderboard page (leaderboard/vite.config.ts): one classic IIFE script at the end of
   <body> (the sub-app CSP forbids inline scripts); base /pattern_scan-app/ (edge-bff serves it, the shell shows it in the
   Pattern Scan tab's frame; a page's folder is its tab id, tests/test_page_apps_wired.py). The production build writes
   ../static/pattern_scan-app; the look check serves it with made-up data (tests/look/serve.mjs, tests/fixture/make.mjs),
   never part of the build (tests/bundle.test.mjs). */
function classicScriptAtEnd(): Plugin {
  return {
    name: 'pattern-scan-classic-script',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const tag = /\s*<script type="module" crossorigin src="([^"]+)"><\/script>/;
        const m = html.match(tag);
        if (!m) throw new Error('pattern_scan build: entry script tag not found');
        return html.replace(tag, '').replace('</body>', `  <script src="${m[1]}"></script>\n</body>`);
      }
    }
  };
}
export default defineConfig(() => ({
  base: '/pattern_scan-app/',
  // 3f: every page build applies the release filter (shared/release-filter.mjs)
  plugins: [releaseFilter({ lab: false }), classicScriptAtEnd()],
  worker: { plugins: () => [releaseFilter({ lab: false })] },
  build: { outDir: '../static/pattern_scan-app', emptyOutDir: true, assetsDir: 'assets', sourcemap: false, target: 'es2022',
           cssCodeSplit: false, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
}));
