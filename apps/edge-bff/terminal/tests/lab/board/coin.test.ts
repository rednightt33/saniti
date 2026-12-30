/* EXEC-INDICATOR-BOARD stage 2: a coin filled from its short file and the live 5 minutes since says what a chart of the Terminal says from its long files and the same live service */
import { describe, expect, it } from 'vitest';
import { seriesOf } from '../../../src/app/lab/board/cell';
import { Coin, LIVE_DAYS, type LiveBar, type Read, span, TIMEFRAMES, type Timed } from '../../../src/app/lab/board/coin';
import { COLUMNS as KEYS, defaultsOf, figuresOf, isContract } from '../../../src/app/lab/board/columns';
import { type Candles, foldCandles } from '../../../src/app/lab/board/fold';
import { heldOn } from '../../../src/app/lab/deriv/held';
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
const asks = (key: string, more: any = {}, tf = '1h', back = 0): Read => ({ key, tf, p:{ ...defaultsOf(key), ...more }, back });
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
    for (const tf of ['5m', '15m', '1h']) for (const key of KEYS) { const p = defaultsOf(key); if (!x.enough(asks(key, {}, tf))) { expect(key).toBe('dv_ls_zscore'); continue }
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
    const p = (key: string, back: number, more: any = {}, tf = '1h', held = 424) => span(asks(key, more, tf, back))! <= held;
    expect([p('dv_strength', 23), p('dv_strength', 24), p('dv_strength', 300, { ref:'Off' }), p('dv_strength', 5, {}, '4h', 406), p('dv_strength', 6, {}, '4h', 406), p('dv_strength', 3, {}, '1D', 401)]).toEqual([true, false, false, true, false, false]);
    expect([p('dv_absorption', 23), p('dv_absorption', 0, { ref:'Percentile' }), p('dv_liquidations', 123), p('dv_liquidations', 124), p('rsi', 124), p('rsi', 125), p('dv_ls_zscore', 220, {}, '4h', 406), p('dv_ls_zscore', 221, {}, '4h', 406)]).toEqual([true, false, true, false, true, false, true, false]);
    expect([p('dv_trap', 0, { days:7 }), p('dv_ls_zscore', 0), p('rsi', 0, { over:90 }), p('dv_liquidations', 0, { ref_len:900 })]).toEqual([true, false, true, false]); expect(KEYS.filter(isContract).filter(k => !p(k, 0))).toEqual(['dv_ls_zscore']);
    expect(span({ key:'ema', tf:'5m', p:{}, back:0 })).toBe(300); expect([span(asks('rsi', { length:15 })), span(asks('ema', { length:200 })), span(asks('ema', { length:9 }))]).toEqual([null, null, 300]);
  });
  it('asks for a chart\'s files only where they would change a figure, keeps of them no more than that takes, and lets them go again (the audit of 2026-12-30, M-1)', () => {
    const x = filled(), full = new Coin(); full.short(SHORT); for (const tf of ['15m', '1h']) full.long(tf, [FULL[tf].candles], []); for (const c of [full]) { c.prices(price.filter(b => b.b >= END)); c.figures(since(END), paid) }
    for (const [key, more, tf] of [['rsi', { length:15 }, '1h'], ['rsi', { length:21 }, '15m'], ['ema', { length:50 }, '1h'], ['stochastic', { k_length:40 }, '1h'], ['ema', { length:200 }, '1h'], ['ema', { length:200 }, '15m']] as [string, any, string][]) {
      const of = asks(key, more, tf, 23), k = figuresOf(key, of.p)[0].k, a = seriesOf(key, of.p, k, x.at(tf)!), b = seriesOf(key, of.p, k, full.at(tf)!), off = Math.max(...Array.from({ length:24 }, (_, i) => Math.abs(a.v.at(-1 - i)! - b.v.at(-1 - i)!)));
      expect([key, more, x.enough(of)], `${off} from a chart's`).toEqual([key, more, key !== 'ema' || more.length !== 200]); if (x.enough(of)) expect(off).toBeLessThan(2e-3);
    }
    const slow = asks('ema', { length:200 }, '1h', 23), before = x.at('1h')!; x.long('1h', [FULL['1h'].candles], [{ every, ...cols(FULL['1h'].rows), paid }], [slow]); expect(x.enough(slow, true)).toBe(true); expect(x.holds('1h')).toBeGreaterThan(424); expect(x.holds('1h')).toBeLessThan(FULL['1h'].candles.t.length);
    const a = seriesOf('ema', slow.p, 'away', x.at('1h')!), b = seriesOf('ema', slow.p, 'away', full.at('1h')!); for (let i = 1; i <= 24; i++) { expect(a.v.at(-i)!).toBeCloseTo(b.v.at(-i)!, 2); expect(a.side.at(-i)).toBe(b.side.at(-i)) } expect(x.at('1h')!.D!.f.length).toBe(x.at('1h')!.t.length); expect(x.at('1h')!.D!.f.at(-300)).toBeCloseTo(before.D!.f.at(-300)!, 6);
    x.release('1h'); expect([x.holds('1h'), x.at('1h')!.C]).toEqual([424, before.C]);
  }, 30_000);
  it('counts what is open of 1, 2 and 3 days from the 5 minutes, whatever the candles: the same moment is the same figure in every timeframe (A1)', () => {
    const x = filled(), rows = five.map((r, i) => ({ t:t[i], end:t[i] + STEP, c:r[0], oi:raw[i].oi, xl:r[13], xs:r[14], yl:r[15], ys:r[16] })); let told = 0;
    for (const days of [1, 2, 3]) for (const tf of ['5m', '15m', '1h', '4h', '1D']) {
      const b = x.at(tf)!, step = TIMEFRAMES[tf], got = b.D!.held!(days), want = heldOn(rows, days, b.t, b.t.map(q => q + step)); let exact = Math.floor((3 - days) * DAY / step);
      for (let i = 1; i <= Math.max(1, exact); i++) for (const side of ['tl', 'ts'] as const) { const u = got[side].at(-i), w = want[side].at(-i); if (w === null || u === null || Math.abs(u! - w!) > 1e-6 * Math.max(1, Math.abs(w!))) throw new Error(`${days} days, ${tf}, ${i - 1} candles ago, ${side}: ${u}, from every 5 minutes ${w}`); told++ }
    }
    expect(told).toBeGreaterThan(1500);
    const now = ['5m', '15m', '1h', '4h', '1D'].map(tf => { const h = x.at(tf)!.D!.held!(2); return +(100 * h.tl.at(-1)! / (h.tl.at(-1)! + h.ts.at(-1)!)).toFixed(6) }); expect(new Set(now).size).toBe(1);
  }, 30_000);
  it('has the account ratio in the first minutes of a candle: the last one known, a quarter of an hour old at the most (A3)', () => {
    const at = (cut: number) => { const x = new Coin(); x.short(SHORT); x.prices(price.filter(b => b.b >= END)); x.figures(since(END).map(r => r[0]! > cut ? r.map((v, k) => k === 7 ? null : v) : r), paid); return x }, last = t[t.length - 1], ls = (back: number) => LIVE.at(-1 - back)![7];
    for (const tf of ['5m', '15m', '1h']) { expect(at(last - STEP).at(tf)!.D!.ls.at(-1), tf).toBe(ls(1)); expect(at(last - 3 * STEP).at(tf)!.D!.ls.at(-1), tf).toBe(ls(3)) } for (const tf of ['5m', '1h']) expect(at(last - 4 * STEP).at(tf)!.D!.ls.at(-1), `${tf}: the Terminal's own rows stop at the same reading`).toBeNull(); expect(at(last - STEP).at('5m')!.D!.ls.at(-2)).toBe(ls(1)); expect(at(last - 2 * STEP).at('5m')!.D!.ls.at(-2), 'a closed candle is not filled').toBeNull();
  });
  it('gives the candles as they stood at a moment that is past: what a coin had that knew nothing after it (A4)', () => {
    const x = filled(); for (const end of [END + 3 * 3600 + 5 * 60, END + 4 * 3600, END + 6 * 3600 + 40 * 60, END + 1500]) {
      const then = new Coin(); then.short(SHORT); then.prices(price.filter(b => b.b >= END && b.b < end)); then.figures(since(END).filter(r => r[0]! < end), paid);
      for (const tf of ['15m', '1h', '4h', '1D']) {
        const a = x.stood(tf, end)!, b = then.at(tf)!, near = (u: any, w: any) => u === w || typeof u === 'number' && typeof w === 'number' && Math.abs(u - w) <= 1e-6 * Math.max(1, Math.abs(w)); expect(a.t, tf).toEqual(b.t); for (const k of ['T', 'O', 'H', 'L', 'C', 'V'] as (keyof Timed)[]) expect((a[k] as any[]).every((u, i) => near(u, (b[k] as any[])[i])), `${tf} ${k}`).toBe(true);
        for (const key of KEYS) { const p = defaultsOf(key); for (const f of figuresOf(key, p)) { const u = seriesOf(key, p, f.k, a), w = seriesOf(key, p, f.k, b); if (!near(u.v.at(-1), w.v.at(-1)) || u.side.at(-1) !== w.side.at(-1)) throw new Error(`${key} ${f.k} ${tf} as of ${new Date(end * 1000).toISOString()}: ${u.v.at(-1)} (${u.side.at(-1)}), it was ${w.v.at(-1)} (${w.side.at(-1)})`) } }
      }
    }
    /* of the days in the files too, as far back as their 5 minutes go */
    const mid = END - DAY + 5 * 3600 + 25 * 60, old = x.stood('4h', mid)!, own = price.filter(b => b.b >= END - DAY + 4 * 3600 && b.b < mid); expect([old.O.at(-1), old.C.at(-1)]).toEqual([own[0].o, own.at(-1)!.c]); expect(old.H.at(-1)).toBeCloseTo(Math.max(...own.map(b => b.h)), 9); expect(old.D!.f.at(-1)).toBeCloseTo(raw.filter((_, i) => t[i] >= END - DAY + 4 * 3600 && t[i] < mid).reduce((n, q) => n + q.net, 0), 4);
    expect(x.stood('1h', END - 5 * DAY + 600)).toBeNull(); expect(x.stood('1h', END - 5 * DAY)!.t.at(-1)).toBe(END - 5 * DAY - 3600);
  }, 60_000);
  it('a coin that nobody traded in the last minutes of the day does not ask for the whole of it again, and contract rows that end early are asked for from there', () => {
    const cut = (c: any, k: number) => Object.fromEntries(Object.entries(c).map(([n, v]: any) => [n, Array.isArray(v) ? v.slice(0, -k) : v])), quiet = new Coin(); quiet.short({ ...SHORT, candles:{ ...SHORT.candles, '5m':cut(SHORT.candles['5m'], 3), '15m':cut(SHORT.candles['15m'], 1) } }); expect([quiet.from, quiet.reach()]).toEqual([END, END]);
    const early = new Coin(); early.short({ ...SHORT, through:END - DAY, contract:Object.fromEntries(Object.entries(SHORT.contract).map(([tf, c]) => [tf, cut(c, DAY / TIMEFRAMES[tf])])) }); expect([early.from, early.reach()]).toEqual([END, END - DAY]);
    early.prices(price.filter(b => b.b >= END)); early.figures(since(END - DAY), paid); const a = early.at('1h')!.D!, b = filled().at('1h')!.D!; for (const [k, n] of [['f', 40], ['oi', 40], ['ls', 40], ['tl', 8], ['ts', 8]] as const) for (let i = 1; i <= n; i++) expect((a as any)[k].at(-i), `${k}, ${i}`).toBeCloseTo((b as any)[k].at(-i), 3);
  });
  it('is of now only once the live service has spoken: of its prices, and for the contract\'s figures of its rows', () => {
    const x = new Coin(); x.short(SHORT); expect([x.current(false), x.current(true), x.last()]).toEqual([false, false, END - STEP]); const v = x.version; x.meet(); expect(x.version).toBe(v + 1); expect([x.current(false), x.current(true)]).toEqual([true, false]); x.figures(since(END), paid); expect(x.current(true)).toBe(true); x.prices(price.filter(b => b.b >= END)); expect(x.last()).toBe(price.at(-1)!.b);
  });
});
