/* EXEC-INDICATOR-BOARD stage 3: every column of the board has the Terminal's words, settings and pane, with its first settings and with every choice of each */
import { describe, expect, it } from 'vitest';
import { seriesOf } from '../../../src/app/lab/board/cell';
import { COLUMNS, defaultsOf, figuresOf, isContract, paramsOf } from '../../../src/app/lab/board/columns';
import { axisText, fieldsOf, figureText, noteOf, paneOf, said, shownOf, titleOf } from '../../../src/app/lab/board/words';
import { heldOn } from '../../../src/app/lab/deriv/held';
import { COLUMNS as ROWS } from '../../../src/data/derivativeRows';

const N = 420, wave = (i: number, k = 1) => Math.sin(i / 7 + k) + Math.sin(i / 31 + k * 2), C = Array.from({ length:N }, (_, i) => 100 + 4 * wave(i));
const B: any = { T:C.map((_, i) => `2026-01-01 ${i}`), O:C.map(c => c - .2), H:C.map(c => c + 1), L:C.map(c => c - 1), C, V:C.map(() => 1000), D:{ step:3600, lsBefore:[], quiet:{ futures:false, spot:false }, paid:C.map((_, i) => i % 8 ? 0 : 1e-4 * wave(i)), gap:C.map(() => 8), held:(d: number) => heldOn([], d, C.map((_, i) => i * 3600), C.map((_, i) => (i + 1) * 3600)), ...Object.fromEntries(ROWS.map((k, j) => [k, C.map((c, i) => k === 'c' ? c : k === 'ls' ? 1.5 + .3 * wave(i, j) : k === 'fr' ? 1e-4 * wave(i, j) : 900 + 300 * wave(i, j))])) } };
/** the first settings, then one after the other every choice of each */
const every = (key: string) => [{}, ...paramsOf(key).flatMap(q => (q.opts ?? []).map(o => ({ [q.k]:o })))].map(x => ({ ...defaultsOf(key), ...x }));

describe('the words of the board', () => {
  /* EDGE Volatile is its public face in a test (vite.config.ts releaseFilter, UD666): its own pane is drawn by the page's look check (strategy_monitor/tests/look/board.mjs) */
  it.each(COLUMNS.filter(key => key !== 'alpha_volatile'))('%s: a title, figures and a pane whose lines are the indicator\'s own', key => {
    for (const p of every(key)) for (const f of figuresOf(key, p)) {
      const what = `${key} ${JSON.stringify(p)} ${f.k}`, s = seriesOf(key, p, f.k, B), pane = paneOf(key, 'BTC', '1h', p), last = N - 1;
      expect(titleOf(key, 'BTC', '1h', p), what).not.toMatch(/undefined|null|NaN/); expect(figureText(key, 'BTC', '1h', p, f.k, s.v[last]), what).not.toMatch(/undefined|null|NaN/); expect(axisText(key, 'BTC', '1h', p, 1.5), what).not.toMatch(/undefined|null|NaN/); expect(String(noteOf(key, last, s, p)), what).not.toMatch(/undefined|NaN/);
      expect(pane.under.length + pane.over.length, what).toBeGreaterThan(0); for (const l of [...pane.under, ...pane.over]) { expect(l.k in s.raw || ['away', 'up', 'lo'].includes(l.k), `${what} ${l.k}`).toBe(true); if (l.palette) expect(l.from! in s.raw, `${what} ${l.k} colours`).toBe(true) }
    }
  });
  it('Exhaustion: its bars and the two lines of the mark, without the dots that stand on the Terminal\'s price', () => {
    const p = defaultsOf('dv_exhaustion'); expect(paneOf('dv_exhaustion', 'BTC', '1h', p).under.map(l => [l.k, l.bars, l.limit])).toEqual([['buy', true, false], ['sell', true, false], ['up', false, true], ['lo', false, true]]); expect(figureText('dv_exhaustion', 'BTC', '1h', p, 'sell', -3)).toBe('3 signs');
  });
  it('names a figure as the Terminal writes it', () => {
    const f = (key: string, k: string, v: number, x = {}) => figureText(key, 'BTC', '1h', { ...defaultsOf(key), ...x }, k, v);
    expect(f('dv_liquidations', 'short', 797240)).toBe('$797.24K'); expect(f('rsi', 'rsi', 81.44)).toBe('81.4'); expect(f('ema', 'away', 3.704)).toBe('+3.70%'); expect(f('alpha_price_structure_v2', 'away', -1.854)).toBe('−1.85%'); expect(f('rsi', 'rsi', null as any)).toBe('–');
  });
  it('asks only the settings a choice leaves in use, and none beyond what the formula takes', () => {
    const p = defaultsOf('dv_short_interest'), keys = (x = {}) => shownOf('dv_short_interest', { ...p, ...x }).map(q => q.k); expect(keys()).toContain('ref_pct'); expect(keys()).not.toContain('ref_sd'); expect(keys({ ref:'Standard deviation' })).toContain('ref_sd'); expect(keys({ ref:'Off' }).filter(k => k.startsWith('ref_'))).toEqual([]);
    expect(shownOf('ema', defaultsOf('ema')).map(q => q.k)).toContain('ref_sd'); for (const key of COLUMNS.filter(isContract)) for (const q of fieldsOf(key)) if (/_pct$/.test(q.k)) expect(q.max, `${key} ${q.k}`).toBe(99.9);
    const on = fieldsOf('dv_short_interest').find(q => q.k === 'ref')!; expect(said(on, 'Percentile')).toBe('Percentile');
  });
});
