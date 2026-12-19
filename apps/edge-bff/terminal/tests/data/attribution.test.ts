/* EXEC-REFINE-17DEC RF30 (UD486, the user 2026-12-18): the footer "Charts by TradingView" gives way to the chart library's own
   attribution logo in the price chart's corner (src/app/attribution.ts). The page draws the library's mark, link and title
   itself (the library builds its logo only in the lowest pane: app/attribution.ts says why); this test holds them equal to the
   installed lightweight-charts, so an upgrade that changes its logo or link fails here. The place (the price pane's bottom
   left, 10 px in; the maximised pane's) and "no footer" are measured in the browser: look_check11 "RF30". */
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOGO_SVG, LOGO_TITLE, logoHref } from '../../src/app/attribution';

const ROOT = new URL('../../', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, ROOT), 'utf8');
const LIB = read('node_modules/lightweight-charts/dist/lightweight-charts.development.mjs');

describe('RF30: the library\'s attribution logo (app/attribution.ts)', () => {
  it('the mark is the library\'s own svg, byte for byte', () => {
    const svg = /\nconst svg = `([^`]+)`;/.exec(LIB)?.[1];
    expect(svg).toBeTruthy();
    expect(LOGO_SVG).toBe(svg);
  });
  it('the link and its title are the library\'s: TradingView with its campaign marks and the page as the source', () => {
    expect(LIB).toContain("`https://www.tradingview.com/?utm_medium=lwc-link&utm_campaign=lwc-chart${this._private__getUTMSource()}`");
    expect(LIB).toContain("'&utm_source=' + url.hostname + url.pathname");
    expect(LIB).toContain(`.title = '${LOGO_TITLE}'`);
    expect(logoHref({ hostname:'edge-bff-dev.up.railway.app', pathname:'/terminal-app/' }))
      .toBe('https://www.tradingview.com/?utm_medium=lwc-link&utm_campaign=lwc-chart&utm_source=edge-bff-dev.up.railway.app/terminal-app/');
    expect(logoHref({ hostname:'', pathname:'/x/index.html' })).toBe('https://www.tradingview.com/?utm_medium=lwc-link&utm_campaign=lwc-chart');
  });
  it('its place and size are the library\'s (left 10 px, bottom 10 px, 35 × 19, its light colours), in the page\'s style sheet', () => {
    const css = /a#tv-attr-logo\{([^}]+)\}/.exec(LIB)?.[1] || '';
    const mine = /\n\.tv-logo\{([^}]+)\}/.exec(read('src/styles/terminal.css'))?.[1] || '';
    for (const d of ['--fill:#131722', '--stroke:#fff', 'position:absolute', 'left:10px', 'bottom:10px', 'height:19px', 'width:35px', 'z-index:3']) {
      expect(css).toContain(d); expect(mine).toContain(d);
    }
  });
  it('the page has no footer and the library\'s own logo stays off on every chart (one logo, drawn by the page)', () => {
    expect(read('index.html').replace(/<!--[\s\S]*?-->/g, '')).not.toMatch(/<footer|Charts by TradingView/);
    expect(read('src/styles/terminal.css')).not.toMatch(/(^|[\s,}])\.foot[\s{,]/m);
    expect(read('src/app/chart.ts')).toMatch(/attributionLogo: false/);
    for (const f of ['src/app/chart.ts', 'src/app/flow.ts', 'src/app/assets.ts']) expect(read(f)).not.toMatch(/attributionLogo: ?true/);
    expect(read('src/app/chart.ts')).toMatch(/attributionLogo\(chart\)/);
  });
});
