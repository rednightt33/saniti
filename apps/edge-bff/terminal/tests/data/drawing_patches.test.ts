/* EXEC-REFINE-17DEC RF44 (ERRORS M1006): the drawing library's formatters that run on every frame of a pan or a zoom use one
   formatter per locale and option set, as the Terminal's own (src/data/intlCache.ts). The build patches them (drawing-patches.mjs,
   applied by vite.config.ts, each found exactly once, or the build fails); here the patched library is read: no formatter is made inside
   those two functions any more, and each replacement gives the text the library gave. */
import { describe, expect, it } from 'vitest';
import { DRAWING_FORMATTERS, DRAWING_PATCHES } from '../../drawing-patches.mjs';

const lib = Object.values(import.meta.glob('../../node_modules/lightweight-charts-drawing/dist/lightweight-charts-drawing.es.js', { query:'?raw', import:'default', eager:true }))[0] as string;

describe('the drawing library\'s per-frame formatters (RF44)', () => {
  it('each patched text is in the library exactly once', () => {
    for (const [what, from] of DRAWING_PATCHES as [string, string, string][]) expect(lib.split(from).length - 1, what).toBe(1);
  });
  it('after the patches, the time label and the fixed number make no formatter of their own', () => {
    let out = lib; for (const [, from, to] of DRAWING_PATCHES as [string, string, string][]) out = out.replace(from, to);
    const fmt = out.slice(out.indexOf('formatTime: ('), out.indexOf('timeInfo: ()'));
    expect(fmt).not.toMatch(/new Intl\./);
    expect(out).not.toContain('Math.abs(e).toLocaleString("en-US"');
  });
  it('the cached formatters give the library\'s own text', () => {
    // eslint-disable-next-line no-new-func
    const { __tmMonth, __tmFixed } = new Function(DRAWING_FORMATTERS + 'return { __tmMonth, __tmFixed };')();
    const d = new Date(Date.UTC(2026, 8, 7, 14, 15));
    expect(__tmMonth('en-US').format(d)).toBe(new Intl.DateTimeFormat('en-US', { month:'short', timeZone:'UTC' }).format(d));
    expect(__tmMonth('en-US')).toBe(__tmMonth('en-US'));
    for (const [v, t] of [[1234.5678, 2], [0.5, 0], [98765.4, 1]] as const)
      expect(__tmFixed(t).format(Math.abs(-v))).toBe(Math.abs(-v).toLocaleString('en-US', { minimumFractionDigits:t, maximumFractionDigits:t }));
  });
});
