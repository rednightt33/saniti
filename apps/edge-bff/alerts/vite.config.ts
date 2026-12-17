import { defineConfig, type Plugin } from 'vite';
import { releaseFilter } from '../shared/release-filter.mjs';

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
export default defineConfig(() => ({
  base: '/alerts-app/',
  plugins: [releaseFilter({ lab: false }), classicScriptAtEnd()],
  worker: { plugins: () => [releaseFilter({ lab: false })] },
  build: { outDir: 'dist', emptyOutDir: true, assetsDir: 'assets', sourcemap: false, target: 'es2022',
           cssCodeSplit: false, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
}));
