/* EXEC-SECTOR-ANALYSIS V11-V13 (the user 2026-11-28, register UD83-UD85: "1A, 2A (Δ tetap 1W), 3B"): the Custom range of
   Relative return, Stretched pairs and Advancers and decliners (V11), the Breadth heatmap table's "Up <range>" column
   (V12), each figure against a hand computation on the made-up fixture files (tests/fixture/make.mjs). The sheet's rules
   of V13 (the market rows without a grey band): v11.styles.test.mjs; the clicks and the pixels: tests/look/v11.mjs. */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import { allStocks, cloneState, DEFAULT_STATE, stockReturns, type Ctx, type StocksState } from '../src/ctx.ts';
import { relRows, relSpan, rsA, rsB } from '../src/cards/rs.ts';
import { pmS, rankBy, stretched } from '../src/cards/pm.ts';
import { adPeriod, audOf, audRange, breadthTable, brN } from '../src/cards/br.ts';
import { readHash } from '../src/app.ts';
import { W } from '../src/words.ts';
// @ts-ignore: a plain module of the tests
import { makeFiles } from './fixture/make.mjs';

const F = makeFiles(), meta = F.files['sector-meta'], series = F.files['sector-series'];
const data = (d = meta.dates.at(-1)) => M.makeData(meta, series, F.files[`sector-day-${d}`]);
const fileOf = (D: M.Data, sector: string) => F.files[`sector-stocks-${D.meta.sectors.find(s => s.name === sector)!.index.toLowerCase()}`];
function ctx(D = data(), S = cloneState(DEFAULT_STATE), stocks?: (sector: string) => StocksState): Ctx {
  return {
    D, S, win: false, example: false, lock(n, t = true) { S.pin = t && n === S.pin ? null : n }, redraw() {}, terminal() {},
    stocks: stocks || ((sector: string): StocksState => ({ state: 'ready', file: fileOf(D, sector) })),
  };
}
/** a stock's return over [b, e] by hand, from its sector file's closes */
function handRet(D: M.Data, t: string, b: number, e: number): number | null {
  for (const s of D.names) {
    const f = fileOf(D, s), k = f.ticker.indexOf(t); if (k < 0) continue;
    const x = f.close[k][f.dates.indexOf(D.dates[b])], y = f.close[k][f.dates.indexOf(D.dates[e])];
    return x != null && y != null && x > 0 ? (y / x - 1) * 100 : null;
  }
  return null;
}
/** up / flat / down of a group's stocks of the day over [b, e] by hand */
function handCount(D: M.Data, g: string, b: number, e: number) {
  let u = 0, f = 0, d = 0;
  for (const r of D.members(g)) { const v = handRet(D, r.t, b, e); if (v == null) continue; if (v > 0) u++; else if (v < 0) d++; else f++ }
  return { u, f, d, N: u + f + d, of: D.members(g).length };
}

describe('the stock files over a Custom range (model.ts rangeReturns, ctx.ts allStocks / stockReturns)', () => {
  it('a stock\'s return = its close on the last session ÷ its close on the session before From − 1; null without both', () => {
    const D = data(), f = fileOf(D, 'Financials'), b = D.E - 40, e = D.E - 10;
    const m = M.rangeReturns(f, D.dates, b, e);
    f.ticker.forEach((t: string, k: number) => {
      const x = f.close[k][b], y = f.close[k][e];
      expect(m.get(t), t).toBe(x != null && y != null && x > 0 ? (y / x - 1) * 100 : null);
    });
    // the thinly traded stock has no close on that session (make.mjs edgeCases): no return, so not counted
    expect(f.close[f.ticker.indexOf('XTHN')][e]).toBeNull();
    expect(m.get('XTHN')).toBeNull();
    // a date the file does not hold: no return for any stock
    expect([...M.rangeReturns({ ...f, dates: f.dates.map((x: string) => x + 'x') }, D.dates, b, e).values()].every(v => v == null)).toBe(true);
  });
  it('all eleven files or nothing: ready only when every sector\'s file is in', () => {
    const D = data();
    expect(allStocks(ctx(D)).state).toBe('ready');
    const one = (st: StocksState['state']) => (s: string): StocksState => (s === D.names[4] ? { state: st } as StocksState : { state: 'ready', file: fileOf(D, s) });
    expect(allStocks(ctx(D, undefined, one('loading'))).state).toBe('loading');
    expect(allStocks(ctx(D, undefined, one('missing'))).state).toBe('missing');
    expect(allStocks(ctx(D, undefined, one('error'))).state).toBe('error');
    // every stock of a sector file has a return; the stocks without an IDX-IC sector are in no file
    const all = allStocks(ctx(D)) as { files: Record<string, any> }, ret = stockReturns(D, all.files, D.E - 20, D.E);
    expect(D.rows.filter(r => D.names.includes(r.sec)).every(r => ret.has(r.t))).toBe(true);
    expect(D.rows.filter(r => !D.names.includes(r.sec)).map(r => ret.has(r.t))).toEqual([false, false, false]);
  });
});

describe('V11 Relative return: Custom beside 3D / 5D / 10D (UD83 "1A")', () => {
  const range = (D: M.Data) => ({ a: D.dates[D.E - 39], b: D.dates[D.E - 2] });       // first session E−39: base E−40
  it('the sector − IHSG return over the range, by hand, from the session before From to its last session', () => {
    const c = ctx(), D = c.D, E = D.E; c.S.rsAc = true; c.S.rsAr = range(D);
    const w = relSpan(c);
    expect([w.b, w.e, w.custom, w.sessions]).toEqual([E - 40, E - 2, true, 38]);
    expect(w.n).toBe(M.rangeLabel(D.dates[E - 40], D.dates[E - 2], D.ref));
    const ih = ((D.IH[E - 2] as number) / (D.IH[E - 40] as number) - 1) * 100, { rows } = relRows(c);
    for (const nm of D.names) {
      const s = D.sec(nm), hand = ((s[E - 2] as number) / (s[E - 40] as number) - 1) * 100 - ih;
      expect(rows.find(r => r.nm === nm)!.v, nm).toBeCloseTo(hand, 9);
    }
    expect(rows.map(r => r.v)).toEqual([...rows.map(r => r.v)].sort((p, q) => q - p));
    c.S.rsB = 'abs';
    const s0 = D.sec(D.names[0]);
    expect(relRows(c).rows.find(r => r.nm === D.names[0])!.v).toBeCloseTo(((s0[E - 2] as number) / (s0[E - 40] as number) - 1) * 100, 9);
  });
  it('its window adds a Custom column and ranks it; Rank change keeps its 3D / 5D / 10D window', () => {
    const c = ctx(); c.S.rsAc = true; c.S.rsAr = range(c.D); c.S.rsN = 10;
    const d = rsA.detail!(c), wc = d.cols.find(x => x.k === 'wC')!;
    expect(wc.l).toBe(W.range.custom); expect(wc.hl).toBe(true);
    expect(d.sort).toEqual({ k: 'wC', dir: -1 });
    expect(d.cols.at(-1)!.l).toBe(W.col.rank(W.range.custom));
    const byC = [...d.rows].sort((p, q) => q.wC - p.wC);
    expect(byC.map(r => r.rk)).toEqual(byC.map((_, i) => i + 1));
    expect(d.read).toContain('Custom = the range picked on the card');
    expect(d.ex!(byC[0])).toContain(relSpan(c).n as string);
    expect(rsB.detail!(c).sub).toBe(W.rsB.dSub(10, c.D.market));
    // a fixed window chosen again: the range is kept for the popover but not shown
    c.S.rsAc = false;
    expect(relSpan(c)).toMatchObject({ b: c.D.E - 10, e: c.D.E, custom: false, n: 10 });
    expect(rsA.detail!(c).cols.some(x => x.k === 'wC')).toBe(false);
  });
  it('a stored range with no session up to the page\'s date shows the window, with the card\'s note (never silently)', () => {
    const D0 = data(meta.dates[0]), c = ctx(D0); c.S.rsAc = true; c.S.rsAr = { a: meta.dates[15], b: meta.dates[19] };
    expect(relSpan(c)).toMatchObject({ custom: false, n: 5, note: W.range.none('5D') });
  });
});

describe('V11 Stretched pairs: Rank by Custom (UD83 "1A")', () => {
  it('each pair\'s spread over the range, by hand; ranked by its |spread|; its column joins the six fixed ones', () => {
    const c = ctx(), D = c.D, E = D.E; c.S.stH = 'C'; c.S.stR = { a: D.dates[E - 29], b: D.dates[E - 3] };
    const R = rankBy(c);
    expect([R.b, R.e, R.custom, R.same, R.RK]).toEqual([E - 30, E - 3, true, false, 'C']);
    const ex = (x: string) => (((D.sec(x)[E - 3] as number) / (D.sec(x)[E - 30] as number) - 1) - ((D.IH[E - 3] as number) / (D.IH[E - 30] as number) - 1)) * 100;
    const { rows } = stretched(c, []);
    expect(rows.length).toBe(55);
    for (const r of rows) { expect(r.sC).toBeCloseTo(ex(r.a) - ex(r.b), 9); expect(r.ak).toBeCloseTo(Math.abs(r.sC), 12) }
    const d = pmS.detail!(c);
    expect(d.cols.map(x => x.l)).toEqual([W.col.pair, 'Spread 1D', 'Spread 3D', 'Spread 1W', 'Spread 2W', 'Spread 1M', 'Spread 3M', 'Spread Custom']);
    expect(d.cols.filter(x => x.hl).map(x => x.k)).toEqual(['sC']);
    expect(d.sub).toContain(`ranked by |spread ${R.label}|`);
    const sorted = M.sortBy([...d.rows], [], d.sort);
    for (let i = 1; i < sorted.length; i++) expect(Math.abs(sorted[i - 1].sC)).toBeGreaterThanOrEqual(Math.abs(sorted[i].sC));
  });
  it('"Leader still ahead" / "Leader behind" keep the pairs ahead / behind over the range; a range that is the last 1M filters nothing', () => {
    const c = ctx(), D = c.D, E = D.E; c.S.stH = 'C'; c.S.stR = { a: D.dates[E - 29], b: D.dates[E - 3] };
    c.S.stF = 'up'; const up = stretched(c, []).rows;
    c.S.stF = 'dn'; const dn = stretched(c, []).rows;
    expect(up.every(r => r.sC > 0) && dn.every(r => r.sC < 0)).toBe(true);
    expect(up.length + dn.length).toBe(55);
    expect(up.length).toBeGreaterThan(0); expect(dn.length).toBeGreaterThan(0);
    // exactly the last 20 sessions: every pair reads its 1M leader first, so the filter would keep all or none (off, as 1M)
    c.S.stR = { a: D.dates[E - 19], b: D.dates[E] };
    const R = rankBy(c), s = stretched(c, []);
    expect(R.same).toBe(true); expect(s.F).toBe('all'); expect(s.rows.length).toBe(55);
    const one = stretched(c, [[D.P('1M'), '1M']]).rows;
    for (const r of one) expect(r.sC).toBeCloseTo(r.s1M, 9);
  });
  it('a stored range this date cannot show ranks by 1M with the note', () => {
    const c = ctx(data(meta.dates[0])); c.S.stH = 'C'; c.S.stR = { a: meta.dates[15], b: meta.dates[19] };
    expect(rankBy(c)).toMatchObject({ RK: '1M', custom: false, note: W.range.none('1M') });
  });
});

describe('V11 Advancers and decliners: Custom beside 1D / 1W / 1M (UD83 "1A")', () => {
  it('each sector\'s and IHSG\'s up / flat / down over the range, by hand from the stock files', () => {
    const c = ctx(), D = c.D, E = D.E; c.S.adH = 'C'; c.S.adR = { a: D.dates[E - 49], b: D.dates[E - 7] };
    const P = adPeriod(c);
    expect(P.H).toBe('C'); expect([P.sp!.b, P.sp!.e, P.sp!.sessions]).toEqual([E - 50, E - 7, 43]);
    const ret = stockReturns(D, (allStocks(c) as { files: Record<string, any> }).files, E - 50, E - 7);
    for (const g of [D.market, ...D.names]) {
      const a = audRange(c, g, ret), h = handCount(D, g, E - 50, E - 7);
      expect([a.u, a.f, a.d, a.N, a.of], g).toEqual([h.u, h.f, h.d, h.N, h.of]);
    }
    // IHSG (all): its three stocks without an IDX-IC sector have no stock file, so they are not counted, and it says so
    const m = audRange(c, D.market, ret);
    expect(m.of - m.N).toBeGreaterThanOrEqual(D.other);
    const d = brN.detail!(c);
    expect(d.title).toBe(W.brN.dTitle(W.all(D.market), P.label));
    expect(d.sub).toBe(W.brN.dSub(m.u, m.f, m.d));
    expect(d.note).toContain(W.brN.den(P.label, m.N, m.of)); expect(d.note).toContain(W.brN.otherC(D.other));
    for (const r of d.rows) expect(r.r, r.t).toBe(ret.get(r.t) ?? null);
  });
  it('a range of the last 5 sessions counts each sector as 1W does; IHSG as well, less its stocks without a sector', () => {
    const c = ctx(), D = c.D, E = D.E; c.S.adH = 'C'; c.S.adR = { a: D.dates[E - 4], b: D.dates[E] };
    const ret = stockReturns(D, (allStocks(c) as { files: Record<string, any> }).files, E - 5, E);
    for (const s of D.names) { const a = audRange(c, s, ret), w = audOf(c, s, 'r5d'); expect([a.u, a.f, a.d, a.N, a.of], s).toEqual([w.u, w.f, w.d, w.N, w.of]) }
    const a = audRange(c, D.market, ret), w = audOf(c, D.market, 'r5d'), other = D.rows.filter(r => !D.names.includes(r.sec) && r.r5d != null).length;
    expect(other).toBe(3);
    expect(a.N).toBe(w.N - other); expect(a.of).toBe(w.of);
  });
  it('while a stock file loads nothing is counted; a file not published or unreadable says so', () => {
    const D = data(), S = cloneState(DEFAULT_STATE); S.adH = 'C'; S.adR = { a: D.dates[D.E - 49], b: D.dates[D.E - 7] };
    const st = (k: StocksState['state']) => (s: string): StocksState => (s === D.names[2] ? { state: k } as StocksState : { state: 'ready', file: fileOf(D, s) });
    const d = brN.detail!(ctx(D, S, st('loading')));
    expect(d.note).toBe(W.brN.loading); expect(d.sub).toBe(''); expect(d.rows.every(r => r.r == null && r.st == null)).toBe(true);
    expect(brN.detail!(ctx(D, S, st('missing'))).note).toBe(W.brN.missing);
    expect(brN.detail!(ctx(D, S, st('error'))).note).toBe(W.brN.failed);
  });
  it('a stored range this date cannot show shows 1D, the series\' counts, with the note', () => {
    const c = ctx(data(meta.dates[0])); c.S.adH = 'C'; c.S.adR = { a: meta.dates[15], b: meta.dates[19] };
    expect(adPeriod(c)).toMatchObject({ H: 'r1d', sp: null, note: W.range.none('1D') });
  });
});

describe('V12 the Breadth heatmap table\'s "Up <range>" column (UD84 "2A", Δ EMA50 stays 1W)', () => {
  it('no column until a range is picked; then "Up <range>" right after Up 1M', () => {
    const c = ctx(), D = c.D, E = D.E;
    expect(breadthTable(c).COLS.map(x => x[0])).toEqual(['u1', 'u5', 'u21', 'e50', 'e200']);
    c.S.btU = { a: D.dates[E - 59], b: D.dates[E - 10] };
    const t = breadthTable(c);
    expect(t.COLS.map(x => x[0])).toEqual(['u1', 'u5', 'u21', 'uC', 'e50', 'e200']);
    expect(t.COLS[3][1]).toBe(W.col.up(M.rangeLabel(D.dates[E - 60], D.dates[E - 10], D.ref)));
    expect(t.wait).toBeNull(); expect(t.note).toBeNull();
  });
  it('each cell = % of the group\'s stocks up over the range (and its count), by hand; Δ EMA50 is still 1W', () => {
    const c = ctx(), D = c.D, E = D.E, line = (g: string) => M.breadthLine(D.breadth(g), 50);
    const before = breadthTable(c);
    c.S.btU = { a: D.dates[E - 59], b: D.dates[E - 10] };
    const t = breadthTable(c);
    for (const r of [t.all, ...t.rows]) {
      const h = handCount(D, r.nm, E - 60, E - 10);
      expect([r.cnt.uC, r.den.uC, r.of.uC], r.nm).toEqual([h.u, h.N, h.of]);
      expect(r.uC, r.nm).toBeCloseTo((h.u / h.N) * 100, 9);
      expect(r.dl, r.nm).toBeCloseTo((line(r.nm)[E] as number) - (line(r.nm)[E - 5] as number), 9);
      const b0 = [before.all, ...before.rows].find(x => x.nm === r.nm)!;
      for (const k of ['u1', 'u5', 'u21', 'e50', 'e200', 'dl']) expect(r[k], `${r.nm} ${k}`).toBe(b0[k]);
    }
  });
  it('the column waits, never half counted, until every stock file is in; a range this date cannot show is said', () => {
    const D = data(), S = cloneState(DEFAULT_STATE); S.btU = { a: D.dates[D.E - 59], b: D.dates[D.E - 10] };
    const t = breadthTable(ctx(D, S, s => (s === D.names[0] ? { state: 'loading' } : { state: 'ready', file: fileOf(D, s) })));
    expect(t.wait).toBe('loading'); expect([t.all, ...t.rows].every(r => r.uC == null)).toBe(true);
    const c0 = ctx(data(meta.dates[0])); c0.S.btU = { a: meta.dates[15], b: meta.dates[19] };
    const t0 = breadthTable(c0);
    expect(t0.COLS.some(x => x[0] === 'uC')).toBe(false); expect(t0.note).toBe(W.brT.upNone);
  });
});

describe('the Custom choices are kept in the address', () => {
  it('reads every new key back, of its own kind only', () => {
    const S = cloneState(DEFAULT_STATE), r = { a: '2026-09-01', b: '2026-11-10' };
    readHash(S, '#' + encodeURIComponent(JSON.stringify({ rsAc: true, rsAr: r, stH: 'C', stR: r, adH: 'C', adR: r, btU: r })));
    expect([S.rsAc, S.rsAr, S.stH, S.stR, S.adH, S.adR, S.btU]).toEqual([true, r, 'C', r, 'C', r, r]);
    readHash(S, '#' + encodeURIComponent(JSON.stringify({ rsAc: 'yes', btU: 3 })));
    expect(S.rsAc).toBe(true); expect(S.btU).toEqual(r);
  });
});
