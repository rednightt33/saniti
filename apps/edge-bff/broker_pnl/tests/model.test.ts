/* EXEC-BROKER-PNL P6: the page's figures (src/model.ts). The walk of one broker-side against numbers computed by hand
   (a basis factor, a sell beyond the lots held, a holding at the end: CONTRACT.md section 4); every per-stock figure of
   the made-up data against the prototype's own compute() (tests/proto.mjs) for many filters, whether the page reads it
   from the stored figures of the stocks file, from the per-side file and the aggregate (a Behaviour or Broker filter),
   from a custom period's answer, or walks the stock itself; the filters, the periods and the formats. */
import { describe, expect, it } from 'vitest';
// @ts-ignore: node's own modules in a test (no @types/node in this page; vitest runs on node)
import { readdirSync, readFileSync } from 'node:fs';
// @ts-ignore: as above
import { fileURLToPath } from 'node:url';
import * as M from '../src/model.ts';
import type { Criterion, Meta, ReturnsFile, StockBundle } from '../src/types.ts';
// the Accumulation criteria as edge-bff serves them (catalog/broker_pnl_criteria.json); the prototype's own thresholds
// (proto.mjs ACC_T) are the reference they are compared with
import CRIT from '../../catalog/broker_pnl_criteria.json';
const crit = (F: M.Filters) => (CRIT.criteria as Criterion[]).find(c => c.id === F.acc) ?? null;
import { aggregate, build, custom, makeReturns } from './fixture/files.ts';
// @ts-ignore: plain modules of the tests
import { protoCompute } from './proto.mjs';

/* ---------- the walk against a hand computation ---------- */
const days = ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09', '2026-01-12', '2026-01-13'];
const close = [1000, 990, 1010, 1200, 1100, 900, 900];
// one broker-side XA-D (Regular rows): buys before a rights issue on 2026-01-08 whose lots factor is 2 (status terms)
const hand: StockBundle = {
  ticker: 'AAAA', site: 'beta', from: '2026-01-05', through: { price: '2026-01-13', broker: '2026-01-13' },
  price: { columns: ['d', 'o', 'h', 'l', 'c'], d: days, o: close, h: close, l: close, c: close },
  broker: { columns: ['d', 'b', 'i', 'bv', 'sv', 'bl', 'sl'],
    d: ['2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09', '2026-01-12', '2026-01-13', '2026-01-13'],
    b: ['XA', 'XA', 'XA', 'XA', 'XA', 'XA', 'XB'], i: ['D', 'D', 'D', 'D', 'D', 'D', 'F'],
    // 10 lots at 1000; 10 at 1100 (both before ex: 20 lots at 500 and 20 at 550 on the published basis); a sell of 30 at
    // 1200 with 40 held; 5 bought at 1050 (2 sold the same day at 1040: net 5 = 7 - 2); a sell of 20 at 900 with 15 held
    // (5 beyond the holding); 8 bought at 950; XB-F bought and sold 4 lots: no net, its buy value still counts as traded
    bv: [10 * 100 * 1000, 10 * 100 * 1100, 0, 7 * 100 * 1050, 0, 8 * 100 * 950, 4 * 100 * 900], sv: [0, 0, 30 * 100 * 1200, 2 * 100 * 1040, 20 * 100 * 900, 0, 4 * 100 * 905],
    bl: [10, 10, 0, 7, 0, 8, 4], sl: [0, 0, 30, 2, 20, 0, 4] },
  basis: { columns: ['ex', 'type', 'factor', 'status'], ex: ['2026-01-08', '2025-06-02', '2026-01-12'], type: ['RIGHT_ISSUE', 'STOCK_SPLIT', 'BONUS_SHARE'], factor: [2, 5, 1.5], status: ['terms', 'terms', 'pending'] } as any,
};
describe('the walk of one broker-side (CONTRACT.md 4)', () => {
  const prep = M.prepareStock(hand), s = prep.sides.find(x => x.key === 'XA-D') as M.SideSeries;
  it('brings the lots and prices before a terms action to the published basis, and nothing else', () => {
    // 2026-01-06/07 before the rights issue's ex date: lots x 2, price / 2; the earlier split is before every row; the
    // pending bonus share has no factor yet (status not terms)
    expect(Array.from(s.net)).toEqual([0, 20, 20, -30, 5, -20, 8]);
    expect(Array.from(s.px)).toEqual([0, 500, 550, 1200, 1050, 900, 950]);
    expect(M.factorAt(M.basisOf(hand.basis), '2026-01-07')).toBe(2);
    expect(M.factorAt(M.basisOf(hand.basis), '2026-01-08')).toBe(1);
    // check C1207 (B01): a broker step row (the lots change basis on 2026-01-07, before the split's ex date 2026-01-09:
    // a range downloaded again after it) is a terms row keyed on the step, the split's own row same: the factor applies
    // to the dates before the step only, as the publisher writes it (publisher.py broker_step)
    const step = { columns: ['ex', 'type', 'factor', 'status', 'step_of'], ex: ['2026-01-07', '2026-01-09'], type: ['STOCK_SPLIT', 'STOCK_SPLIT'],
      factor: [2, 1], status: ['terms', 'same'], step_of: ['2026-01-09', null] } as any;
    expect(['2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09'].map(d => M.factorAt(M.basisOf(step), d))).toEqual([2, 1, 1, 1]);
    expect(prep.sides.map(x => x.key)).toEqual(['XA-D']);              // XB-F netted to 0: no side
    expect(prep.tv[6]).toBe(8 * 100 * 950 + 4 * 100 * 900);             // but its buy value is traded value
  });
  it('gives the figures computed by hand', () => {
    const p = M.walk('AAAA', s, prep.close, 1, 7, true) as M.Pos;
    // avg: 500 -> (500x20 + 550x20)/40 = 525; sell 30 of 40 at 1200: realized 30 x 675 x 100; 10 left at 525;
    // buy 5 at 1050: avg (525x10 + 1050x5)/15 = 700; sell 20 with 15 held: 15 x 200 x 100 more, 0 left; buy 8 at 950
    expect(p.inv).toBe(8); expect(p.avg).toBe(950);
    expect(p.real).toBe(30 * 675 * 100 + 15 * 200 * 100);
    expect(p.buyL).toBe(53); expect(p.sellL).toBe(50);
    expect(p.buyV).toBe(20 * 500 * 100 + 20 * 550 * 100 + 5 * 1050 * 100 + 8 * 950 * 100);
    expect(p.sellV).toBe(30 * 1200 * 100 + 20 * 900 * 100);
    expect(p.unreal).toBe(8 * 100 * (900 - 950)); expect(p.pct).toBeCloseTo(900 / 950 - 1, 12);
    expect(p.st).toBe('uw');
    // up days: close >= the session before (01-07 up, 01-08 up, 01-13 equal: up); down: 01-06, 01-09, 01-12
    expect(p.bv).toEqual({ dipadd: 20 * 500 * 100 + 5 * 1050 * 100, dipsell: 20 * 900 * 100, rallyadd: 20 * 550 * 100 + 8 * 950 * 100, rallysell: 30 * 1200 * 100 });
    expect(p.beh).toBe('rallysell');
    expect(p.net).toBe(20 * 500 * 100 + 20 * 550 * 100 - 30 * 1200 * 100 + 5 * 1050 * 100 - 20 * 900 * 100 + 8 * 950 * 100);
    expect(Array.from(p.invS as Float64Array)).toEqual([20, 40, 10, 15, 0, 8]);
    expect(Array.from(p.gnet as Float64Array)).toEqual([20 * 500 * 100, 20 * 550 * 100, -30 * 1200 * 100, 5 * 1050 * 100, -20 * 900 * 100, 8 * 950 * 100]);
  });
  it('skips a side that neither bought nor sold on net in the period, and starts every period at 0 lots (UD116)', () => {
    expect(M.walk('AAAA', s, prep.close, 6, 7)?.inv).toBe(8);
    expect(M.walk('AAAA', { ...s, net: new Float64Array(7), px: new Float64Array(7) }, prep.close, 1, 7)).toBeNull();
    // from the sell of 30: nothing held, so nothing realized on it; then 5 bought at 1050 and 5 of the 20 sold at 900
    const q = M.walk('AAAA', s, prep.close, 3, 7) as M.Pos;
    expect(q.real).toBe(5 * (900 - 1050) * 100); expect(q.sellL).toBe(50); expect(q.inv).toBe(8);
  });
});

/* ---------- every figure against the prototype's compute() ---------- */
const B = build(), TICKERS = Object.keys(B.preps);
const STK = Object.fromEntries(TICKERS.map(t => [t, { P: B.preps[t].close, tv: B.preps[t].tv, pos: B.preps[t].sides }]));
const FIGS = ['nUW', 'nPF', 'held', 'uwLoss', 'uwCost', 'pfGain', 'pfCost', 'realized', 'lossD', 'lossF', 'gainD', 'gainF', 'hInv', 'hCost', 'unr', 'netL', 'netV',
  'upShare', 'netF', 'corr', 'gCost', 'gDist', 'depth', 'gainPct', 'near', 'val', 'n', 'dpt', 'vD', 'vF', 'last', 'chg'] as const;
function same(a: any, b: any, figs: readonly string[], rel = 1e-9, where = '', abs = 1e-6) {
  for (const f of figs) {
    const x = a[f], y = b[f];
    if (!Number.isFinite(y)) { expect(Number.isFinite(x), `${where} ${f}: ${x} vs ${y}`).toBe(false); continue }
    expect(Math.abs(x - y) <= Math.max(abs, Math.abs(y) * rel), `${where} ${f}: ${x} vs ${y}`).toBe(true);
  }
}
const FILTERS: Partial<M.Filters>[] = [{}, { st: 'uw' }, { st: 'pf' }, { typ: 'D' }, { typ: 'F', st: 'uw' }, { beh: 'dipadd' }, { beh: 'rallysell', st: 'pf' }, { brk: ['XA-D', 'XC-F', 'XE-D'] }, { brk: ['XB-F'], typ: 'F', beh: 'dipsell' }, { acc: 'net' }, { acc: 'weak' }, { acc: 'steady' }, { tk: ['AAAA', 'CCCC'] }];
describe('the per-stock figures equal the prototype\'s compute()', () => {
  for (const key of ['20D', '3M', 'YTD']) for (const f of FILTERS) {
    it(`${key} ${JSON.stringify(f)}: the stock's own walk (cards, stock window)`, () => {
      const F = { ...M.fresh(), ...f } as M.Filters, p = B.meta.periods.find(x => x.key === key) as any;
      const rg = M.rangeOf(B.preps.AAAA.dates, p.from, B.meta.as_of) as { s0: number; E: number };
      const ref = protoCompute(STK, TICKERS, F, rg.s0, rg.E);
      const mine = new Map(TICKERS.map(t => [t, M.computeStock(B.preps[t], B.u.info.get(t) as M.StockInfo, rg.s0, rg.E, F).row]));
      for (const t of TICKERS) same(mine.get(t), ref.aggs.get(t), FIGS, 1e-9, t);
      expect([...mine.values()].filter(r => M.shown(r, F, crit(F))).map(r => r.t)).toEqual(ref.rows.map((r: any) => r.t));
    });
  }
  for (const key of ['1M', '6M']) for (const f of [{}, { st: 'uw' }, { typ: 'F', st: 'pf' }] as Partial<M.Filters>[]) {
    it(`${key} ${JSON.stringify(f)}: the stored figures of the stocks file`, () => {
      const F = { ...M.fresh(), ...f } as M.Filters, p = B.meta.periods.find(x => x.key === key) as any;
      const rg = M.rangeOf(B.preps.AAAA.dates, p.from, B.meta.as_of) as { s0: number; E: number }, ref = protoCompute(STK, TICKERS, F, rg.s0, rg.E);
      const rows = M.storedRows(B.files[`broker_pnl-stocks-${key.toLowerCase()}`] as any, F.typ, F.st, B.u, F);
      for (const t of TICKERS) same(rows.get(t), ref.aggs.get(t), FIGS, 2e-5, t, 1e-4);  // the file rounds (Rp to 0 dp, prices to 2, ratios to 6)
      expect([...rows.values()].filter(r => M.shown(r, F, crit(F))).map(r => r.t)).toEqual(ref.rows.map((r: any) => r.t));
    });
  }
  for (const f of [{ beh: 'dipadd' }, { brk: ['XA-D', 'XC-F', 'XE-D'] }, { brk: ['XB-F', 'XD-D'], beh: 'rallyadd', st: 'uw' }, { typ: 'D', beh: 'dipsell', st: 'pf' }] as Partial<M.Filters>[]) {
    it(`3M ${JSON.stringify(f)}: the per-side file with the aggregate's Corr. and up share`, () => {
      const F = { ...M.fresh(), ...f } as M.Filters, p = B.meta.periods.find(x => x.key === '3M') as any;
      const rg = M.rangeOf(B.preps.AAAA.dates, p.from, B.meta.as_of) as { s0: number; E: number }, ref = protoCompute(STK, TICKERS, F, rg.s0, rg.E);
      const base = M.storedRows(B.files['broker_pnl-stocks-3m'] as any, 'all', 'all', B.u, F);
      const ask = { period: '3M', investor: F.typ, show: F.st, brokers: F.brk, behaviour: F.beh };
      const daily = M.storedRows(aggregate(B, ask) as any, F.typ, F.st, B.u, F), rows = M.sideRows(B.files['broker_pnl-sides-3m'] as any, base, daily, B.u, F);
      for (const t of TICKERS) if (ref.aggs.get(t).held || rows.has(t)) same(rows.get(t) ?? {}, ref.aggs.get(t), FIGS, 2e-5, t, 1e-4);
      expect([...rows.values()].filter(r => M.shown(r, F, crit(F))).map(r => r.t).sort()).toEqual(ref.rows.map((r: any) => r.t).sort());
      // before the aggregate answers: the same figures, Corr. and up share unknown
      const early = M.sideRows(B.files['broker_pnl-sides-3m'] as any, base, null, B.u, F);
      for (const r of early.values()) { expect(r.corr).toBeNaN(); expect(r.upShare).toBeNaN() }
    });
  }
  it('a custom period: the answer\'s per-side rows and per-stock closes and traded values', () => {
    const from = B.meta.sessions[B.meta.sessions.length - 45], to = B.meta.sessions[B.meta.sessions.length - 6];
    for (const f of [{}, { st: 'uw' }, { brk: ['XA-D', 'XB-F'], beh: 'dipadd' }] as Partial<M.Filters>[]) {
      const F = { ...M.fresh(), ...f } as M.Filters, rg = M.rangeOf(B.preps.AAAA.dates, from, to) as { s0: number; E: number }, ref = protoCompute(STK, TICKERS, F, rg.s0, rg.E);
      const rows = M.customRows(custom(B, from, to), B.u, F);
      for (const t of TICKERS) if (ref.aggs.get(t).held || rows.has(t)) same(rows.get(t) ?? {}, ref.aggs.get(t), FIGS, 2e-5, t + JSON.stringify(f), 1e-4);
    }
  });
  it('the cards\' positions are the prototype\'s, lots held per session included', () => {
    const F = { ...M.fresh(), st: 'uw' } as M.Filters, p = B.meta.periods.find(x => x.key === '3M') as any;
    const rg = M.rangeOf(B.preps.CCCC.dates, p.from, B.meta.as_of) as { s0: number; E: number }, ref = protoCompute(STK, TICKERS, F, rg.s0, rg.E, 'CCCC');
    const mine = M.computeStock(B.preps.CCCC, B.u.info.get('CCCC') as M.StockInfo, rg.s0, rg.E, F);
    expect(mine.positions.map(p => p.key)).toEqual(ref.detail.positions.map((p: any) => p.key));
    mine.positions.forEach((p, k) => { const q = ref.detail.positions[k]; same(p, q, ['inv', 'avg', 'buyL', 'sellL', 'real', 'unreal', 'pct', 'buyAvg', 'sellAvg']); expect(p.beh).toBe(q.beh); expect(Array.from(p.invS as Float64Array)).toEqual(Array.from(q.invS)) });
  });
});

/* ---------- filters, periods, formats ---------- */
describe('filters and periods', () => {
  it('needs the per-side file only for a Behaviour or Broker filter', () => {
    expect(M.needsSides(M.fresh())).toBe(false);
    expect(M.needsSides({ ...M.fresh(), typ: 'F', st: 'pf', acc: 'net' })).toBe(false);
    expect(M.needsSides({ ...M.fresh(), beh: 'dipadd' })).toBe(true);
    expect(M.needsSides({ ...M.fresh(), brk: ['XA-D'] })).toBe(true);
  });
  it('the main page\'s Custom holds at most the 3M preset\'s sessions (UD127), read from the meta file', () => {
    expect(M.mainCustomMax([{ key: '1M', sessions: 21 }, { key: '3M', sessions: 63 }])).toBe(63);
    expect(M.mainCustomMax([{ key: '3M', sessions: 61 }])).toBe(61);
    expect(M.mainCustomMax(undefined)).toBe(63);
    const d = ['2026-01-02', '2026-01-05', '2026-01-06', '2026-01-07'];
    expect(M.customLen(d, { from: '2026-01-05', to: '2026-01-07' })).toBe(3);
  });
  it('the accumulation tests (F-11) fail when a figure is unknown', () => {
    const r = { held: 3, n: 2, t: 'AAAA', netF: 0.07, chg: -0.01, upShare: 0.61 } as M.Row, F = M.fresh();
    const on = (acc: string) => { const G = { ...F, acc }; return [G, crit(G)] as const };
    expect(M.shown(r, ...on('net'))).toBe(true);
    expect(M.shown({ ...r, netF: 0.05 }, ...on('net'))).toBe(false);
    expect(M.shown(r, ...on('weak'))).toBe(true);
    expect(M.shown({ ...r, chg: 0.01 }, ...on('weak'))).toBe(false);
    expect(M.shown(r, ...on('steady'))).toBe(true);
    expect(M.shown({ ...r, upShare: NaN }, ...on('steady'))).toBe(false);
    expect(M.shown({ ...r, held: 0 }, F)).toBe(false);
    expect(M.shown({ ...r, n: 0 }, { ...F, st: 'uw' })).toBe(false);
    expect(M.shown(r, { ...F, tk: ['BBBB'] })).toBe(false);
  });
  it('a period in a stock\'s sessions: never its first session, at least 3 sessions', () => {
    const d = ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09'];
    expect(M.rangeOf(d, '2026-01-01', '2026-01-09')).toEqual({ s0: 1, E: 5 });
    expect(M.rangeOf(d, '2026-01-07', '2026-01-08')).toBeNull();
    expect(M.rangeOf(d, '2026-01-06', '2026-01-08')).toEqual({ s0: 1, E: 4 });
  });
  it('a custom range is snapped to sessions, swapped when reversed and widened to 3 sessions (prototype BP-I08)', () => {
    const d = B.meta.sessions;
    expect(M.snapCustom(d, '2026-10-03', '2026-11-15')).toEqual({ from: '2026-10-05', to: '2026-11-09' });
    expect(M.snapCustom(d, '2026-11-15', '2026-10-03')).toEqual({ from: '2026-10-05', to: '2026-11-09' });
    expect(M.snapCustom(d, '2026-10-20', '2026-10-20')).toEqual({ from: '2026-10-20', to: '2026-10-22' });
    expect(M.snapCustom(d, '2024-01-01', '2025-01-03').from).toBe(d[1]);
  });
  it('the universe: names through the display rule, both sides of every broker', () => {
    expect(B.u.info.get('BBBB')?.name).toBe('PT Contoh Beta Tbk');
    expect(B.u.keys.slice(0, 2)).toEqual(['XA-D', 'XA-F']);
  });
  it('formats: minus U+2212, Rp, lots, percent', () => {
    expect(M.fRp(-4.04e9)).toBe('−Rp 4.0B'); expect(M.fRp(1.234e12)).toBe('+Rp 1.23T'); expect(M.fRp(NaN)).toBe('—');
    expect(M.fK(-12345)).toBe('−12K'); expect(M.fK(1500)).toBe('+1.5K'); expect(M.fKu(2.5e7)).toBe('25M');
    expect(M.fPct(-0.1234, 1)).toBe('−12.3%'); expect(M.fPct(0.00001)).toBe('0.00%');
    expect(M.fyv(4.04e9)).toBe('4.04B'); expect(M.fD('2026-11-09')).toBe('9 Nov'); expect(M.fDW('2026-11-09')).toBe('Mon 9 Nov');
  });
  it('EXEC-UI-CONSISTENCY decision 7: the shared formats (shared/fmt.ts) under the page\'s units', () => {
    expect(M.fPx(10250.4)).toBe('10,250'); expect(M.fPx(NaN)).toBe('—'); expect(M.fLots(-1234567)).toBe('−1,234,567');
    expect(M.fRp(0)).toBe('Rp 0'); expect(M.fRp(523000)).toBe('+Rp 523,000'); expect(M.fRp(-4.2e6, false)).toBe('−Rp 4.2M'); expect(M.fRp(8.15e12, false)).toBe('Rp 8.15T');
    expect(M.fPct(0.0178)).toBe('+1.78%'); expect(M.fPct(0.0004, 1)).toBe('0.0%'); expect(M.fPct(-0.0004, 1)).toBe('0.0%'); expect(M.fPct(0.267, 1, false)).toBe('26.7%');
    expect(M.sg(-1)).toBe('−'); expect(M.MINUS).toBe('−');
    expect(M.cls(2)).toBe('up'); expect(M.cls(-2)).toBe('down'); expect(M.cls(0)).toBe('zero'); expect(M.cls(NaN)).toBe('zero');
  });
  it('a group\'s lots-weighted cost and its distance from the close (F-36)', () => {
    const ps = [{ inv: 10, avg: 100, unreal: -100, real: 5 }, { inv: 30, avg: 120, unreal: -900, real: 0 }, { inv: 0, avg: 0, unreal: 0, real: 7 }] as M.Pos[];
    const a = M.groupAgg(ps, 110);
    expect(a.inv).toBe(40); expect(a.avg).toBe(115); expect(a.pct).toBeCloseTo(110 / 115 - 1, 12); expect(a.real).toBe(12); expect(a.held).toBe(2);
  });
});

/* ---------- check C1207-G02: one stock on the period's sessions, not on its own price days ---------- */
describe('check C1207-G02: a stock is walked on the page\'s sessions', () => {
  // eight sessions; the stock has no close on 01-08 and 01-09 (a suspension, one broker row on 01-09 all the same) and a
  // price date 01-10 that is no session (a market day without broker data): its close still carries into 01-12
  const ses = ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09', '2026-01-12', '2026-01-13', '2026-01-14'];
  const pd = ['2026-01-02', '2026-01-05', '2026-01-06', '2026-01-07', '2026-01-10', '2026-01-12', '2026-01-13', '2026-01-14'];
  const pc = [95, 100, 98, 99, 97, 97, 101, 100];
  const sus: StockBundle = { ticker: 'SUSP', site: 'beta', from: '2026-01-05', through: { price: '2026-01-14', broker: '2026-01-14' },
    price: { columns: ['d', 'o', 'h', 'l', 'c'], d: pd, o: pc, h: pc, l: pc, c: pc },
    broker: { columns: ['d', 'b', 'i', 'bv', 'sv', 'bl', 'sl'], d: ['2026-01-06', '2026-01-09', '2026-01-13'], b: ['XA', 'XA', 'XA'], i: ['D', 'D', 'D'],
      bv: [10 * 100 * 98, 4 * 100 * 99, 0], sv: [0, 0, 6 * 100 * 101], bl: [10, 4, 0], sl: [0, 0, 6] }, basis: null };
  it('takes the sessions as its axis, its last close on the sessions without one, and marks them', () => {
    const p = M.prepareStock(sus, '2026-01-14', ses);
    expect(p.dates).toEqual(ses);
    expect(Array.from(p.close)).toEqual([100, 98, 99, 99, 99, 97, 101, 100]);     // 01-08/09 carry 99, 01-12 its own 97
    expect(Array.from(p.own)).toEqual([1, 1, 1, 0, 0, 1, 1, 1]);
    // the broker row on 01-09 (no close that day) is walked, as the SQL walks it, on an up session
    const s = p.sides[0];
    expect(Array.from(s.net)).toEqual([0, 10, 0, 0, 4, 0, -6, 0]);
    const w = M.walk('SUSP', s, p.close, 1, 8) as M.Pos;
    expect(w.buyL).toBe(14); expect(w.bv.rallyadd).toBe(4 * 100 * 99);
  });
  it('counts every session of the period: the up share over 7, not over its 5 closes; Corr. skips the sessions without a close', () => {
    const p = M.prepareStock(sus, '2026-01-14', ses), rg = M.rangeOf(p.dates, '2026-01-06', '2026-01-14') as { s0: number; E: number };
    expect(rg.E - rg.s0).toBe(7);
    const R = M.computeStock(p, { t: 'SUSP', name: 'SUSP', sector: '', industry: null }, rg.s0, rg.E, M.fresh());
    expect(R.row.upShare).toBe(2 / 7);                                               // the net buys of 01-06 and 01-09
    expect(R.row.last).toBe(100); expect(R.row.chg).toBe(100 / 100 - 1);             // the close before 01-06 is 01-05's
  });
  it('Corr. leaves out a session without the stock\'s own close (the SQL\'s null return), not a return of 0', () => {
    // 31 sessions, no close on 10 and 11 (carried): Corr. equals the one over the 29 sessions with a close, as before
    const N = 31, own = Uint8Array.from({ length: N }, (_, i) => (i === 10 || i === 11 ? 0 : 1)), close = new Float64Array(N), tv = new Float64Array(N);
    for (let i = 0; i < N; i++) { close[i] = own[i] ? 100 + ((i * 7) % 11) - 5 : close[i - 1]; tv[i] = 1e6 + i * 1e4 }
    const gd = Float64Array.from({ length: N - 1 }, (_, i) => ((i * 13) % 7) * 1e4 - 3e4);
    const keep = [...Array(N).keys()].filter(i => own[i]), gk = keep.slice(1).map(i => gd[i - 1]);
    const masked = M.daily(gd, close, tv, 1, N, own), bare = M.daily(gd, close, tv, 1, N);
    const ref = M.daily(gk, keep.map(i => close[i]), keep.map(i => tv[i]), 1, keep.length);
    expect(masked.corr).toBeCloseTo(ref.corr, 12);
    expect(Math.abs(bare.corr - ref.corr)).toBeGreaterThan(1e-6);
    expect(masked.upShare).toBe(M.upCount(gd, N - 1) / (N - 1));                     // the up share over every session
  });
  it('a stock listed inside the period: NaN before its first close, its first day walked as up (the SQL\'s coalesce(..., true))', () => {
    const late: StockBundle = { ...sus, price: { columns: ['d', 'o', 'h', 'l', 'c'], d: ses.slice(5), o: [97, 101, 100], h: [97, 101, 100], l: [97, 101, 100], c: [97, 101, 100] },
      broker: { columns: ['d', 'b', 'i', 'bv', 'sv', 'bl', 'sl'], d: ['2026-01-12'], b: ['XA'], i: ['D'], bv: [5 * 100 * 97], sv: [0], bl: [5], sl: [0] } };
    const p = M.prepareStock(late, '2026-01-14', ses), rg = M.rangeOf(p.dates, '2026-01-06', '2026-01-14') as { s0: number; E: number };
    expect(Number.isNaN(p.close[4])).toBe(true); expect(p.close[5]).toBe(97);
    expect(p.ohlc?.o[5]).toBe(97); expect(Number.isNaN(p.ohlc?.o[4] as number)).toBe(true);
    const w = M.walk('LATE', p.sides[0], p.close, rg.s0, rg.E) as M.Pos;
    expect(w.bv.rallyadd).toBe(5 * 100 * 97);
    const R = M.computeStock(p, { t: 'LATE', name: 'LATE', sector: '', industry: null }, rg.s0, rg.E, M.fresh());
    expect(Number.isNaN(R.row.chg)).toBe(true); expect(R.W).toBe(7);
    expect(M.costCross(Array.from(p.close.subarray(1)), 200)).toBe(5);        // the closest close, never a session before the listing
  });
});

/* ---------- check C1207-G03: the float dust of a full sell holds nothing ---------- */
describe('check C1207-G03: a broker-side left with float dust lots is flat', () => {
  const close = [1000, 960, 795, 795];
  // 35 lots bought at 960, then 34.99999999999999 sold (Feature 05 stores lots such as 74.99999999999999): about 1e-14 left
  const dust = { code: 'AD', side: 'D' as const, key: 'AD-D', net: Float64Array.from([0, 35, -34.99999999999999, 0]), px: Float64Array.from([0, 960, 900, 0]) };
  const real = { code: 'BK', side: 'F' as const, key: 'BK-F', net: Float64Array.from([0, 0.5, 0, 0]), px: Float64Array.from([0, 980, 0, 0]) };
  it('the walk clears a holding below LOT_DUST (inventory and cost 0, flat), and keeps a real fraction of a lot', () => {
    expect(35 - 34.99999999999999).toBeGreaterThan(0);
    const p = M.walk('BRPT', dust, close, 1, 4, true) as M.Pos;
    expect(p.inv).toBe(0); expect(p.avg).toBe(0); expect(p.st).toBe('flat'); expect(p.unreal).toBe(0); expect(Number.isNaN(p.pct)).toBe(true);
    expect(Array.from(p.invS as Float64Array)).toEqual([35, 0, 0]);
    const q = M.walk('BRPT', real, close, 1, 4) as M.Pos;
    expect(q.inv).toBe(0.5); expect(q.st).toBe('uw');
  });
  it('every reader of a side counts one below LOT_DUST as flat: the sums, the Nearest cost, the sides file, a Custom answer', () => {
    const p = M.walk('BRPT', dust, close, 1, 4, true) as M.Pos, q = M.walk('BRPT', real, close, 1, 4, true) as M.Pos;
    const { sums } = M.sumSides([p, q], M.fresh());
    expect(sums.nUW).toBe(1); expect(sums.nearest).toBe(980); expect(sums.hInv).toBe(0.5);
    // a published file the walk wrote before the dust was cleared: status uw, inv_lots 0 at 4 decimals, avg 960
    const u = M.universe({ schema_version: 1, as_of: '2026-01-08', periods: [], sessions: [], stocks: [{ t: 'BRPT', name: 'B', sector: 'S', industry: null }], brokers: ['AD', 'BK'] } as Meta);
    const cols = ['period_start', 'ticker', 'broker', 'investor_type', 'inv_lots', 'avg_cost', 'buy_lots', 'buy_value', 'sell_lots', 'sell_value', 'realized_value', 'dip_buy', 'dip_sell', 'rally_buy', 'rally_sell', 'net_value', 'last_close', 'status', 'behaviour', 'unrealized_value'];
    const rows = [['2026-01-06', 'BRPT', 'AD', 'D', 0, 960, 35, 3360000, 35, 3150000, -210000, 3360000, 3150000, 0, 0, 210000, 795, 'uw', 'dipadd', 0],
      ['2026-01-06', 'BRPT', 'BK', 'F', 0.5, 980, 0.5, 49000, 0, 0, 0, 49000, 0, 0, 0, 49000, 795, 'uw', 'dipadd', -9250]];
    const base = new Map([['BRPT', { t: 'BRPT', last: 795, chg: -0.2, tv: 1e9 } as M.Row]]);
    for (const r of [M.sideRows({ columns: cols, rows }, base, null, u, M.fresh()).get('BRPT'),
      M.customRows({ from: '2026-01-06', to: '2026-01-08', sessions: ['2026-01-06', '2026-01-07', '2026-01-08'], columns: [...cols, 'daily_net_value'], rows: rows.map(x => [...x, [0, 0, 0]]) }, u, M.fresh()).get('BRPT')]) {
      expect(r?.nUW).toBe(1); expect(r?.nearest).toBe(980); expect(r?.held).toBe(1);
    }
  });
  it('the SQL clears it with the same number: the newest migration that defines feature_09_walk_step', () => {
    const dir = fileURLToPath(new URL('../../../../database/migrations/', import.meta.url));
    const newest = readdirSync(dir).filter(f => f.endsWith('.sql')).sort()
      .filter(f => /FUNCTION public\.feature_09_walk_step\(/.test(readFileSync(dir + f, 'utf8'))).pop() as string;
    const src = readFileSync(dir + newest, 'utf8');
    expect(newest).toBe('20261207_120_feature_09_lot_dust.sql');
    expect(M.LOT_DUST).toBe(1e-6);
    expect(src).toContain('IF inv < 1e-6 THEN');
  });
});

/* ---------- check C1207-G04: the stocks whose broker basis is open are named ---------- */
describe('check C1207-G04: the open broker-basis actions of the meta', () => {
  const block = { columns: ['t', 'ex', 'type', 'factor', 'status', 'decided'], rows: [
    ['FORU', '2026-09-22', 'RIGHT_ISSUE', 1, 'unresolved', '2026-10-13'], ['VKTR', '2026-10-07', 'STOCK_SPLIT', 1, 'unresolved', null],
    ['MGLV', '2026-11-03', 'BONUS_SHARE', 1, 'pending', null], ['BBCA', '2026-06-02', 'STOCK_SPLIT', 5, 'terms', '2026-06-20'], ['BBRI', '2026-05-02', 'STOCK_SPLIT', 1, 'same', '2026-05-20'],
    ['FORU', '2026-03-02', 'BONUS_SHARE', 1, 'pending', null]] };
  it('keeps the pending and unresolved actions by stock, by ex date, read by the column names (a decided basis is not open)', () => {
    const o = M.openBasis(block);
    expect([...o.keys()].sort()).toEqual(['FORU', 'MGLV', 'VKTR']);
    expect(o.get('FORU')?.map(b => b.ex)).toEqual(['2026-03-02', '2026-09-22']);
    expect(M.openBasis({ columns: ['status', 'ex', 't'], rows: [['pending', '2026-01-05', 'AAAA']] }).get('AAAA')?.[0].ex).toBe('2026-01-05');
    expect(M.openBasis(null).size).toBe(0); expect(M.openBasis({ rows: 3 }).size).toBe(0);
    expect(M.universe({ schema_version: 1, as_of: '2026-11-09', periods: [], sessions: [], stocks: [{ t: 'FORU', name: 'F', sector: 'S', industry: null }], brokers: [], basis: block } as Meta).open.get('VKTR')?.[0].status).toBe('unresolved');
  });
  it('an action falls in a period when its ex date is after the period\'s first session and on or before its last', () => {
    const o = M.openBasis(block);
    expect(M.openIn(o.get('FORU'), '2026-08-11', '2026-11-09').map(b => b.ex)).toEqual(['2026-09-22']);   // 3M: FORU mixes two bases
    expect(M.openIn(o.get('FORU'), '2026-10-13', '2026-11-09')).toEqual([]);                              // 20D: after its ex date
    expect(M.openIn(o.get('VKTR'), '2026-10-07', '2026-11-09')).toEqual([]);                              // from the ex date on: one basis
    expect(M.openIn(o.get('MGLV'), '2026-10-13', '2026-11-03')).toHaveLength(1);                          // the ex date the last session
    expect(M.openIn(undefined, '2026-01-01', '2026-12-31')).toEqual([]);
  });
});

describe('an up session is a group net of at least 1 rupiah (UD131, ERRORS M593)', () => {
  it('a float zero, a fraction of a rupiah and a negative net are not up; 1 rupiah and more are', () => {
    expect(M.UP_MIN_NET).toBe(1);
    expect(M.upCount([1e-7, -1e-7, 0.5, 0.999999, -3, 1, 2, 5e6], 8)).toBe(3);
    const close = [100, 101, 102, 103, 104, 105];
    expect(M.daily([1e-7, 0.5, 1, -1e-7, 2], close, null, 1, 6).upShare).toBe(2 / 5);
  });
  it('the SQL counts with the same number: the newest migration that defines feature_09_stock_figures', () => {
    const dir = fileURLToPath(new URL('../../../../database/migrations/', import.meta.url));
    const newest = readdirSync(dir).filter(f => f.endsWith('.sql')).sort()
      .filter(f => /FUNCTION public\.feature_09_stock_figures\(/.test(readFileSync(dir + f, 'utf8'))).pop() as string;
    const src = readFileSync(dir + newest, 'utf8');
    expect(newest).toBe('20261206_051_feature_09_up_rule.sql');
    expect(src).toContain(`count(*) FILTER (WHERE g.v >= ${M.UP_MIN_NET}) AS up`);
    expect(src).not.toContain('FILTER (WHERE g.v > 0) AS up,');
  });
});

/* ---------- UD129: the price returns to the newest price date; UD130: the Depth vs size chart's top N ---------- */
describe('the price returns (UD129) and the Depth vs size top N (UD130)', () => {
  it('the horizons, their labels and their count are the file\'s only', () => {
    const B = build(), f = B.files['broker_pnl-returns'] as ReturnsFile, r = M.returnsOf(f) as M.Returns;
    expect(r.horizons.map(h => h.key)).toEqual(['1W', '1M', '3M', 'YTD']);
    expect(r.through).toBe('2026-11-20'); expect(r.broker).toBe('2026-11-09');
    // a file with other horizons gives other columns: the page names none
    expect((M.returnsOf(makeReturns(B.bundles, '2026-11-09', [['2W', 10], ['6M', 126]])) as M.Returns).horizons.map(h => h.key)).toEqual(['2W', '6M']);
    // a horizon whose column the file lacks is left out; no file (a publication before UD129) gives none
    expect((M.returnsOf({ ...f, columns: f.columns.map(c => (c === 'r_3m' ? 'other' : c)) }) as M.Returns).horizons.map(h => h.key)).toEqual(['1W', '1M', 'YTD']);
    expect(M.returnsOf(null)).toBeNull();
    expect((B.files['broker_pnl-meta'] as Meta).prices_through).toBeUndefined();
  });
  it('a return is the close over the horizon\'s start close, minus 1; NaN (shown "—") without a start close or a row', () => {
    const B = build({ extra: 1 }), f = B.files['broker_pnl-returns'] as ReturnsFile, r = M.returnsOf(f) as M.Returns;
    const c = (B.bundles.AAAA as StockBundle).price.c, n = c.length;
    expect(M.retOf(r, 'AAAA', 0)).toBeCloseTo(c[n - 1] / c[n - 6] - 1, 6);
    expect(M.retOf(r, 'AAAA', 2)).toBeCloseTo(c[n - 1] / c[n - 64] - 1, 6);
    expect(f.horizons[3].from).toBe('2025-12-31');
    // Z000 listed 30 sessions before the newest price: its 1W and 1M are known, its 3M and YTD have no start close
    expect([0, 1, 2, 3].map(i => M.fin(M.retOf(r, 'Z000', i)))).toEqual([true, true, false, false]);
    expect(M.retOf(r, 'NOPE', 0)).toBeNaN();
    expect(M.retOf(null, 'AAAA', 0)).toBeNaN();
  });
  it('the top N by size: the largest |val| first (the loss underwater, the gain in profit), ties by ticker; All is every one', () => {
    const pts = [{ t: 'A', val: -5 }, { t: 'B', val: -50 }, { t: 'D', val: -20 }, { t: 'C', val: -20 }];
    expect([...M.topBySize(pts, 2)]).toEqual(['B', 'C']);
    expect([...M.topBySize([{ t: 'A', val: 9 }, { t: 'B', val: 3 }], 1)]).toEqual(['A']);
    expect(M.topBySize(pts, Infinity).size).toBe(4);
    expect(M.topBySize(pts, 0).size).toBe(0);
  });
});
