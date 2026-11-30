import { defineConfig, type Plugin } from 'vite';
import { releaseFilter } from '../shared/release-filter.mjs';

/* EXEC-CORP-ACTION F5, as the Sector Analysis page (apps/edge-bff/sector/vite.config.ts): one classic IIFE script at the end
   of <body> (the sub-app CSP forbids inline scripts); base /corp_actions-app/ (edge-bff serves it, the shell shows it in the
   Corporate Actions tab's frame). The production build writes ../static/corp_actions-app (as the Terminal's writes
   ../static/terminal-app); --mode fixture -> tests/fixture/main.ts (a small made-up document in the file's shape, for the
   look check only) into dist-fixture/, never part of the production build (tests/bundle.test.mjs). */
function classicScriptAtEnd(): Plugin {
  return {
    name: 'corp-actions-classic-script',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const tag = /\s*<script type="module" crossorigin src="([^"]+)"><\/script>/;
        const m = html.match(tag);
        if (!m) throw new Error('corp_actions build: entry script tag not found');
        return html.replace(tag, '').replace('</body>', `  <script src="${m[1]}"></script>\n</body>`);
      }
    }
  };
}
const ENTRY: Record<string, string> = { fixture: '/tests/fixture/main.ts' };
function testEntry(mode: string): Plugin {
  return {
    name: 'corp-actions-test-entry',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const from = '<script type="module" src="/src/main.ts"></script>';
        if (html.split(from).length !== 2) throw new Error('corp_actions build: production entry tag not found exactly once');
        return html.replace(from, `<script type="module" src="${ENTRY[mode]}"></script>`);
      }
    }
  };
}
export default defineConfig(({ mode }) => ({
  base: '/corp_actions-app/',
  // 3f (CONTRACT.md 8 "Lab code"): every page build applies the release filter, so a registry the page comes to import
  // never carries an item at the lab stage
  plugins: [releaseFilter({ lab: false }), ...(ENTRY[mode] ? [testEntry(mode)] : []), classicScriptAtEnd()],
  worker: { plugins: () => [releaseFilter({ lab: false })] },
  build: { outDir: ENTRY[mode] ? `dist-${mode}` : '../static/corp_actions-app', emptyOutDir: true, assetsDir: 'assets', sourcemap: false,
           target: 'es2022', cssCodeSplit: false, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } } },
}));
