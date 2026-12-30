/* EXEC-INDICATOR-BOARD stage 2: a coin filled from its short file and the live 5 minutes since says what a chart of the Terminal says from its long files and the same live service */
import { describe, expect, it } from 'vitest';
import { seriesOf } from '../../../src/app/lab/board/cell';
import { Coin, enough, LIVE_DAYS, type LiveBar, TIMEFRAMES } from '../../../src/app/lab/board/coin';
import { COLUMNS as KEYS, defaultsOf, figuresOf, isContract } from '../../../src/app/lab/board/columns';
import { type Candles, foldCandles } from '../../../src/app/lab/board/fold';
import { COLUMNS, DAY, positions, type Row, Rows, STEP, sumRows, trapped } from '../../../src/data/derivativeRows';

const rnd = (() => { let s = 3; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), g = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(6.2832 * rnd());
/* 75 days of 5 minutes, all known; the files end at `END`, and it is 7 h 23 min of the day after */
const T0 = Date.UTC(2026, 9, 15) / 1000, END = T0 + 74 * DAY, NOW = END + 7 * 3600 + 23 * 60, n = Math.floor((NOW - T0) / STEP) + 1, t = Array.from({ length:n }, (_, i) => T0 + i * STEP);
const price: LiveBar[] = []; let c = 100; for (const b of t) { const o = c; c *= Math.exp(g() * .002); price.push({ b, o, h:Math.max(o, c) * 1.0005, l:Math.min(o, c) * .9995, c, v:1e3 * Math.exp(g()) }) }
let oi = 1e6; const raw = t.map((_, i) => { const net = g() * 1e4, was = oi; oi = Math.max(5e5, oi + g() * 5e3); return { c:price[i].c, net, oi, moved:i ? oi - was : null, before:i ? was : null } }), open = trapped(raw.map((r, i) => ({ t:t[i], c:r.c, moved:r.moved, before:r.before, net:r.net })));
const five: Row[] = raw.map((r, i) => { const p = r.c, live: Record<string, number | null> = { c:p, f:r.net, fu:r.net * p, s:r.net * .2, su:r.net * .2 * p, oi:r.oi, ls:1.3 + Math.sin(i / 500) * .3 + g() * .01, fr:1e-4 * (1 + Math.sin(i / 300)), lo:rnd() < .3 ? 50 * rnd() : 0, sh:rnd() < .3 ? 50 * rnd() : 0, tp:t[i] < END - DAY ? 1.2 + g() * .02 : null, fv:9e4 * p, sv:2e4 * p }, who = positions(r.moved, r.net), h = open[i] ?? [null, null, null, null];
  return [...COLUMNS.slice(0, 13).map(k => live[k] ?? null), ...who, ...h] });
const paid = { t:t.filter(x => x % 28800 === 0), rate:t.filter(x => x % 28800 === 0).map((_, i) => 1e-4 * (1 + i % 3)), h:t.filter(x => x % 28800 === 0).map(() => 8) }, every = { futures:true, spot:true };
/** the published rows of a timeframe up to END: summed from the 5 minutes, as the publisher does */
const rowsOf = (step: number) => { const by = new Map<number, Row[]>(); five.forEach((r, i) => { if (t[i] < END) { const k = t[i] - t[i] % step; (by.get(k) ?? by.set(k, []).get(k)!).push(r) } }); return [...by].map(([k, L]): [number, Row] => [k, step === STEP ? L[0] : sumRows(L)]) };
const cols = (rows: [number, Row][]) => ({ t:rows.map(([k]) => k), ...Object.fromEntries(COLUMNS.map((name, k) => [name, rows.map(([, r]) => r[k])])) }) as any, candles = (step: number): Candles => { const L = price.filter(x => x.b < END); return foldCandles({ t:L.map(x => x.b), o:L.map(x => x.o), h:L.map(x => x.h), l:L.map(x => x.l), c:L.map(x => x.c), v:L.map(x => x.v!) }, step, T0) };
const FULL = Object.fromEntries(Object.entries(TIMEFRAMES).map(([tf, step]) => [tf, { rows:rowsOf(step), candles:candles(step) }])), tail = (x: any, k: number) => Object.fromEntries(Object.entries(x).map(([name, v]: any) => [name, v.slice(-k)]));
/** the short file, as board.py cuts it */
const keep = (tf: string) => Math.max(400 + DAY / TIMEFRAMES[tf], Math.floor((3 * DAY + 600) / TIMEFRAMES[tf]));
const SHORT = { through:END, every, paid, candles:Object.fromEntries(Object.entries(FULL).map(([tf, f]) => [tf, tail(f.candles, keep(tf))])), contract:Object.fromEntries(Object.entries(FULL).map(([tf, f]) => [tf, tail(cols(f.rows), keep(tf))])) };
const LIVE = five.map((r, i) => [t[i], ...r.slice(0, 13).map((v, k) => COLUMNS[k] === 'tp' ? null : v)] as (number | null)[]), since = (from: number) => LIVE.filter(r => r[0]! >= from);
const filled = () => { const x = new Coin(); x.short(SHORT); x.prices(price.filter(b => b.b >= END)); x.figures(since(END), paid); return x };

describe('a coin of the Indicators tab', () => {
  it('has the candles and the contract\'s figures of a chart, today\'s included, without asking the live service for the days before', () => {
    const x = filled(); expect([x.from, x.reach(), x.hole(NOW), x.hole(END + 4 * DAY)]).toEqual([END, END, false, true]);
    for (const [tf, step] of Object.entries(TIMEFRAMES)) {
      const b = x.at(tf)!, chart = new Rows(step); chart.addFile({ every, ...cols(FULL[tf].rows), paid }); chart.addLive(since(END - 5 * DAY), paid);
      const all = foldCandles({ t, o:price.map(y => y.o), h:price.map(y => y.h), l:price.map(y => y.l), c:price.map(y => y.c), v:price.map(y => y.v!) }, step, T0), k = b.C.length, starts = all.t.slice(-k), want = chart.on(starts, false) as any;
      expect(b.T.at(-1), tf).toBe(new Date(starts.at(-1)! * 1000).toISOString().slice(0, tf === '1D' ? 10 : 16)); for (const [mine, theirs] of [['O', 'o'], ['H', 'h'], ['L', 'l'], ['C', 'c']] as const) expect(b[mine], `${tf} ${mine}`).toEqual(all[theirs].slice(-k)); b.V.forEach((v, i) => expect(v).toBeCloseTo(all.v[all.t.length - k + i], 6));
      const at = Math.max(0, k - 400); for (const name of [...COLUMNS, 'paid', 'gap'] as const) for (let i = at; i < k; i++) { const a = (b.D as any)[name][i], w = want[name][i]; if (a === null || w === null ? a !== w : Math.abs(a - w) > 1e-6 * Math.max(1, Math.abs(w))) throw new Error(`${tf} ${name} candle ${b.T[i]}: ${a}, the chart has ${w}`) }
    }
  }, 30_000);
  it('gives every column as it is first set the cell a chart\'s longer history gives, now and over the last day', () => {
    const x = filled(), long = new Coin(); long.short(SHORT); for (const [tf, f] of Object.entries(FULL)) long.long(tf, [f.candles], [{ every, ...cols(f.rows), paid }]); long.prices(price.filter(b => b.b >= END)); long.figures(since(END), paid); let cells = 0;
    for (const tf of ['5m', '15m', '1h']) for (const key of KEYS) { const p = defaultsOf(key); if (!enough(key, p, tf, x.holds(tf))) { expect(key).toBe('dv_ls_zscore'); continue }
      for (const f of figuresOf(key, p)) { const a = seriesOf(key, p, f.k, x.at(tf)!), b = seriesOf(key, p, f.k, long.at(tf)!), day = DAY / TIMEFRAMES[tf];
        for (let i = 1; i <= day; i++) { const u = a.v.at(-i)!, w = b.v.at(-i)!; cells++; if (a.side.at(-i) !== b.side.at(-i) || (u === null) !== (w === null) || u !== null && Math.abs(u - w) > 2e-3 * Math.max(1, Math.abs(w))) throw new Error(`${key} ${f.k} ${tf}, ${i} candles ago: ${u} (${a.side.at(-i)}), a chart has ${w} (${b.side.at(-i)})`) } } }
    expect(cells).toBeGreaterThan(8_000);
  }, 60_000);
  it('takes a running candle again and again, a corrected one too, and says that something is new only then', () => {
    const x = filled(), v = x.version, last = LIVE.at(-1)!; x.figures([last], paid); x.prices([]); expect(x.version).toBe(v);
    const before = x.at('1h')!; expect(x.at('1h')).toBe(before); x.figures([[...last.slice(0, 2), last[2]! + 500, ...last.slice(3)]], paid); const after = x.at('1h')!; expect(after.D!.f.at(-1)! - before.D!.f.at(-1)!).toBeCloseTo(500, 6); expect(after.D!.f.at(-2)).toBe(before.D!.f.at(-2));
    const b = price.at(-1)!; x.prices([{ ...b, c:b.c * 2, h:b.c * 2 }]); expect([x.at('1D')!.C.at(-1), x.at('5m')!.H.at(-1)]).toEqual([b.c * 2, b.c * 2]); expect(x.at('1D')!.C.length).toBe(before === after ? 0 : x.holds('1D') + 1);
  });
  it('without a short file reads a chart\'s, and asks the live service for the days what is open is counted over', () => {
    const x = new Coin(); expect(x.at('1h')).toBeNull(); x.long('1h', [FULL['1h'].candles], [{ every, ...cols(FULL['1h'].rows), paid }]); expect([x.from, x.reach(), x.at('5m')]).toEqual([END, END - LIVE_DAYS * DAY, null]);
    x.prices(price.filter(b => b.b >= END)); x.figures(since(x.reach()), paid); const a = x.at('1h')!, b = filled().at('1h')!; expect(a.D!.tl!.at(-1)).toBeCloseTo(b.D!.tl!.at(-1)!, 4); expect(a.D!.tl!.at(-1)).not.toBeNull();
    const own = new Coin(); own.long('15m', [FULL['15m'].candles], []); expect([own.contract, own.at('15m')!.D]).toEqual([false, undefined]);
  });
  it('counts windows that stand on each other, and the candles read before the newest', () => {
    const p = (key: string, back: number, more: any = {}, tf = '1h', held = 424) => enough(key, { ...defaultsOf(key), ...more }, tf, held, back);
    expect([p('dv_strength', 23), p('dv_strength', 24), p('dv_strength', 300, { ref:'Off' }), p('dv_strength', 5, {}, '4h', 406), p('dv_strength', 6, {}, '4h', 406), p('dv_strength', 3, {}, '1D', 401)]).toEqual([true, false, false, true, false, false]);
    expect([p('dv_absorption', 23), p('dv_absorption', 0, { ref:'Percentile' }), p('dv_liquidations', 123), p('dv_liquidations', 124), p('rsi', 124), p('rsi', 125), p('dv_ls_zscore', 220, {}, '4h', 406), p('dv_ls_zscore', 221, {}, '4h', 406)]).toEqual([true, false, true, false, true, false, true, false]);
    expect(enough('ema', {}, '5m', 866)).toBe(true);          // the setting that is not said is the first one
  });
  it('knows which settings read further back than the short file', () => {
    const p = (key: string, more: any = {}) => enough(key, { ...defaultsOf(key), ...more }, '1h', 424);
    expect([p('ema'), p('ema', { length:200 }), p('ema', { length:5 }), p('dv_trap'), p('dv_trap', { days:7 }), p('dv_ls_zscore'), p('rsi', { over:90 }), p('dv_liquidations', { ref_len:900 })]).toEqual([true, false, true, true, false, false, true, false]);
    expect([enough('dv_ls_zscore', defaultsOf('dv_ls_zscore'), '4h', 406), KEYS.filter(isContract).filter(k => !p(k))]).toEqual([true, ['dv_ls_zscore']]);
  });
});
