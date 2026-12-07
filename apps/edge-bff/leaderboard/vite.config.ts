import { defineConfig, type Plugin } from 'vite';
import { releaseFilter } from '../shared/release-filter.mjs';

/* EXEC-LEADERBOARD, as the Broker P&L page (broker_pnl/vite.config.ts): one classic IIFE script at the end of <body> (the
   sub-app CSP forbids inline scripts); base /leaderboard-app/ (edge-bff serves it, the shell shows it in the Leaderboard
   tab's frame). The production build writes ../static/leaderboard-app; --mode fixture -> tests/fixture/main.ts (small
   made-up files in the publisher's shapes, for the look check only) into dist-fixture/, never part of the production
   build (tests/bundle.test.mjs). */
function classicScriptAtEnd(): Plugin {
  return {
    name: 'leaderboard-classic-script',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const tag = /\s*<script type="module" crossorigin src="([^"]+)"><\/script>/;
        const m = html.match(tag);
        if (!m) throw new Error('leaderboard build: entry script tag not found');
        return html.replace(tag, '').replace('</body>', `  <script src="${m[1]}"></script>\n</body>`);
      }
    }
  };
}
const ENTRY: Record<string, string> = { fixture: '/tests/fixture/main.ts' };
function testEntry(mode: string): Plugin {
  return {
    name: 'leaderboard-test-entry',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const from = '<script type="module" src="/src/main.ts"></script>';
        if (html.split(from).length !== 2) throw new Error('leaderboard build: production entry tag not found exactly once');
        return html.replace(from, `<script type="module" src="${ENTRY[mode]}"></script>`);
      }
    }
  };
}
export default defineConfig(({ mode }) => ({
  base: '/leaderboard-app/',
  // 3f: every page build applies the release filter (shared/release-filter.mjs)
  plugins: [releaseFilter({ lab: false }), ...(ENTRY[mode] ? [testEntry(mode)] : []), classicScriptAtEnd()],
  worker: { plugins: () => [releaseFilter({ lab: false })] },
  build: { outDir: ENTRY[mode] ? `dist-${mode}` : '../static/leaderboard-app', emptyOutDir: true, assetsDir: 'assets', sourcemap: false,
           target: 'es2022', cssCodeSplit: false, chunkSizeWarningLimit: 900,
           rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
}));
