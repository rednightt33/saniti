/* The Broker P&L figures of every stock, computed here with the page's own functions (apps/edge-bff/broker_pnl/src/
   model.ts: walk, sumSides, daily, factorAt), the one TypeScript walk that equals the SQL to the bit (dev job e80d0618,
   verification/broker_pnl/walk_check), over the inputs the SQL reads (verification/broker_pnl/CONTRACT.md section 4):

   - the walk of a broker-side (model.ts walk) over the sessions of a range [a, b] of the meta's axis, fed per session
     with n = n0 x F and px = p0 / F (rowNet, rowPx: the SQL's (buy_lots - sell_lots) x coalesce(bf.f, 1) and price /
     coalesce(bf.f, 1)) and with the close array [seed, ff[a], ..., ff[b]] (snapshot.ts): walk's up test,
     close[d] >= close[d - 1], is then the SQL's coalesce(close >= previous close, true) (a session without its own
     close carries the last one, so it is up; before a stock's first close every value is -Infinity, so it is up), and
     its last close is the SQL's lastc. A stock without any close on or before b has no position (the SQL's join on
     lastc). Sides are walked in (broker, investor type) order, the SQL's ORDER BY.
   - feature_09_positions = walkStock over a range; refresh_feature_09's five presets = buildPreset (positions and the
     series of every stock that has one);
   - feature_09_stock_figures for one (investor, show) = aggregate: the sides of a broker pick (a code: both of its
     sides; CODE-D or CODE-F: one) and a behaviour, per stock under the investor key, summed by model.ts sumSides (the
     counts, losses, gains and costs over every side of the investor key; the rest over the sides of the show key, in
     (broker, investor type) order, the SQL's sums), up share and Corr. by model.ts daily over the group's net value per
     session (the kept sides' n x px x 100, the walk's own day value) against the session's return and traded value. A
     session's return is the SQL's daily_return: its own close over the previous close, null without its own close
     (daily skips a session whose traded value it is given as 0: maskedTv) or without a previous close (-Infinity);
   - feature_09_stock_days for a range = the series rows of customStocks.
   Nothing here rounds: answers.ts writes the values the way terminal-api does. */
import { BKEYS, daily, fresh, sumSides, walk } from '../../edge-bff/broker_pnl/src/model.ts';
import type { Filters, Pos, SideLike } from '../../edge-bff/broker_pnl/src/model.ts';
import type { DayView, Preset, Snapshot } from './snapshot.ts';

/** a row's net lots on the published prices' basis: the SQL's n */
export const rowNet = (n0: number, f: number): number => n0 * f;
/** the price of its net side on that basis: the SQL's px */
export const rowPx = (p0: number, f: number): number => p0 / f;
export const ST = ['flat', 'uw', 'pf'] as const;
const stCode = (s: string): number => (s === 'uw' ? 1 : s === 'pf' ? 2 : 0);
const behCode = (b: string): number => BKEYS.indexOf(b as typeof BKEYS[number]);

/** How a computation reads a session's broker day (the snapshot's memory, or an old day read for a Custom range). */
export type DayAt = (k: number) => DayView;
export const memoryDays = (snap: Snapshot): DayAt => k => {
  const v = snap.memory[k];
  if (!v) throw new Error(`figures: session ${snap.S[k]} is not held in memory`);
  return v;
};

/** Reused buffers of one computation (one per running request; never shared between two at once). */
export class Scratch {
  local = new Int32Array(65536).fill(-1);
  mark = new Uint8Array(65536);
  buf = new Float64Array(1 << 14);
  gd = new Float64Array(512);
  need(n: number): Float64Array { if (this.buf.length < n) this.buf = new Float64Array(Math.max(n, this.buf.length * 2)); return this.buf }
}

/** The close array of stock j over [a, b] (index 0 the seed, i the session a + i - 1). */
export function closeArray(snap: Snapshot, j: number, a: number, b: number): Float64Array {
  const W = b - a + 1, A = new Float64Array(W + 1), ff = snap.ff[j];
  A[0] = a > 0 ? ff[a - 1] : snap.before[j];
  for (let i = 1; i <= W; i++) A[i] = ff[a + i - 1];
  return A;
}

/** The stock's traded value per session of [a, b] (index as closeArray), 0 where the session has no own close or the
    stock no row: daily() then leaves that session out of Corr., as the SQL leaves out a null return. */
export function maskedTv(snap: Snapshot, j: number, a: number, b: number, dayAt: DayAt): Float64Array {
  const W = b - a + 1, T = new Float64Array(W + 1), own = snap.own[j];
  for (let i = 1; i <= W; i++) {
    if (Number.isNaN(own[a + i - 1])) continue;
    const v = dayAt(a + i - 1), fi = v.map[j];
    if (fi >= 0) T[i] = v.rec.tv[fi];
  }
  return T;
}

/** The broker-sides stock j traded on net within [a, b], in (broker, investor type) order. */
function sidesOf(snap: Snapshot, j: number, a: number, b: number, dayAt: DayAt, scr: Scratch): number[] {
  const ids: number[] = [], local = scr.local;
  for (let k = a; k <= b; k++) {
    const v = dayAt(k), fi = v.map[j];
    if (fi < 0) continue;
    const { off, side } = v.rec;
    for (let r = off[fi]; r < off[fi + 1]; r++) if (local[side[r]] < 0) { local[side[r]] = 0; ids.push(side[r]) }
  }
  const codes = snap.reg.codes;
  ids.sort((x, y) => { const cx = codes[x >> 1], cy = codes[y >> 1]; return cx < cy ? -1 : cx > cy ? 1 : (x & 1) - (y & 1) });
  ids.forEach((s, i) => { local[s] = i });
  return ids;
}

export interface StockWalk { A: Float64Array; positions: Pos[]; sides: number[] }
/** Every broker-side of stock j walked over [a, b] (feature_09_positions for one stock); null when the stock has no
    close on or before b. keepDaily: each position's day values (gnet, one per session). */
export function walkStock(snap: Snapshot, j: number, a: number, b: number, dayAt: DayAt, keepDaily: boolean, scr: Scratch): StockWalk | null {
  const A = closeArray(snap, j, a, b), W = b - a + 1;
  if (!(A[W] > -Infinity)) return null;
  const ids = sidesOf(snap, j, a, b, dayAt, scr);
  const positions: Pos[] = [];
  if (ids.length) {
    const L = W + 1, n = ids.length * L, buf = scr.need(2 * n);
    buf.fill(0, 0, 2 * n);
    const f = snap.F[j], local = scr.local;
    for (let k = a; k <= b; k++) {
      const v = dayAt(k), fi = v.map[j];
      if (fi < 0) continue;
      const { off, side, n0, p0 } = v.rec, fk = f ? f[k] : 1, at = k - a + 1;
      for (let r = off[fi]; r < off[fi + 1]; r++) {
        const i = local[side[r]] * L + at;
        buf[i] = rowNet(n0[r], fk); buf[n + i] = rowPx(p0[r], fk);
      }
    }
    const t = snap.stocks[j];
    ids.forEach((s, li) => {
      const p = walk(t, { code: snap.reg.code(s), side: snap.reg.investor(s), key: snap.reg.key(s), net: buf.subarray(li * L, li * L + L), px: buf.subarray(n + li * L, n + li * L + L) }, A, 1, L, keepDaily);
      if (p) positions.push(p);
    });
    for (const s of ids) local[s] = -1;
  }
  return { A, positions, sides: ids };
}

/** The sum of the stock's traded value over [a, b] in session order (the SQL's traded_value) and whether it has a
    Regular row there (the SQL's st). */
function tradedOf(j: number, a: number, b: number, dayAt: DayAt): { tv: number; regular: boolean } {
  let tv = 0, regular = false;
  for (let k = a; k <= b; k++) {
    const v = dayAt(k), fi = v.map[j];
    if (fi < 0) continue;
    tv += v.rec.tv[fi];
    if (v.rec.regular[fi]) regular = true;
  }
  return { tv, regular };
}

/** One preset period walked for every stock (refresh_feature_09's Position and Series rows of the period). */
export function buildPreset(snap: Snapshot, key: string, from: string, scr = new Scratch()): Preset {
  const t0 = performance.now(), a = snap.sIdx.get(from) as number, b = snap.S.length - 1, W = b - a + 1, nT = snap.stocks.length;
  const dayAt = memoryDays(snap);
  const start = new Int32Array(nT + 1), last = new Float64Array(nT).fill(NaN), chg = new Float64Array(nT).fill(NaN), tv = new Float64Array(nT).fill(NaN);
  const cols = { side: [] as number[], inv: [] as number[], avg: [] as number[], buyL: [] as number[], sellL: [] as number[], real: [] as number[], unreal: [] as number[], net: [] as number[], st: [] as number[], beh: [] as number[] };
  let holding = 0, stocks = 0;
  for (let j = 0; j < nT; j++) {
    start[j] = cols.side.length;
    const w = walkStock(snap, j, a, b, dayAt, false, scr);
    if (!w || !w.positions.length) continue;
    stocks++;
    for (const p of w.positions) {
      cols.side.push(snap.reg.id(p.code) * 2 + (p.side === 'F' ? 1 : 0));
      cols.inv.push(p.inv); cols.avg.push(p.avg); cols.buyL.push(p.buyL); cols.sellL.push(p.sellL); cols.real.push(p.real);
      cols.unreal.push(p.unreal); cols.net.push(p.net); cols.st.push(stCode(p.st)); cols.beh.push(behCode(p.beh));
      if (p.inv > 0) holding++;
    }
    last[j] = w.A[W];
    chg[j] = w.A[0] > 0 ? w.A[W] / w.A[0] - 1 : NaN;
    tv[j] = tradedOf(j, a, b, dayAt).tv;
  }
  start[nT] = cols.side.length;
  return { key, a, b, W, start, side: Uint16Array.from(cols.side), inv: Float64Array.from(cols.inv), avg: Float64Array.from(cols.avg),
    buyL: Float64Array.from(cols.buyL), sellL: Float64Array.from(cols.sellL), real: Float64Array.from(cols.real), unreal: Float64Array.from(cols.unreal),
    net: Float64Array.from(cols.net), st: Uint8Array.from(cols.st), beh: Uint8Array.from(cols.beh), last, chg, tv,
    sides: cols.side.length, holding, stocks, ms: Math.round(performance.now() - t0) };
}

/* ---- the aggregate (feature_09_stock_figures for one investor key and show key) ------------------------------- */
export interface AggregateAsk { period: string; investor: 'all' | 'D' | 'F'; show: 'all' | 'uw' | 'pf'; brokers: string[]; behaviour: string }
export interface StockFigures {
  ticker: string; sides: number; nUW: number; nPF: number; uwLoss: number; uwCost: number; pfGain: number; pfCost: number;
  realized: number; nearest: number; lossD: number; lossF: number; gainD: number; gainF: number; hInv: number; hCost: number;
  unr: number; netL: number; netV: number; tv: number; upShare: number; corr: number; chg: number; last: number;
}
interface Side extends SideLike { id: number }

/** The per-stock figures of a preset under a broker pick and a behaviour, for one investor key and show key, in ticker
    order; only the stocks with at least one such side under the investor key (the SQL's base rows). */
export function aggregate(snap: Snapshot, p: Preset, ask: AggregateAsk, scr = new Scratch()): StockFigures[] {
  const codes = new Set(ask.brokers.filter(x => !x.includes('-'))), keys = new Set(ask.brokers.filter(x => x.includes('-')));
  const all = !ask.brokers.length, beh = ask.behaviour === 'all' ? -1 : behCode(ask.behaviour);
  const F: Filters = { ...fresh(), st: ask.show };          // investor, brokers and behaviour applied below, per side
  const dayAt = memoryDays(snap), reg = snap.reg, out: StockFigures[] = [];
  if (scr.gd.length < p.W) scr.gd = new Float64Array(p.W);
  const gd = scr.gd.subarray(0, p.W), mark = scr.mark;
  for (let j = 0; j < snap.stocks.length; j++) {
    const list: Side[] = [];
    for (let q = p.start[j]; q < p.start[j + 1]; q++) {
      const id = p.side[q], inv = reg.investor(id);
      if (!all && !codes.has(reg.code(id)) && !keys.has(reg.key(id))) continue;
      if (beh >= 0 && p.beh[q] !== beh) continue;
      if (ask.investor !== 'all' && inv !== ask.investor) continue;
      list.push({ id, key: reg.key(id), side: inv, inv: p.inv[q], avg: p.avg[q], buyL: p.buyL[q], sellL: p.sellL[q], real: p.real[q],
        unreal: p.unreal[q], st: ST[p.st[q]], beh: BKEYS[p.beh[q]], net: p.net[q] });
    }
    if (!list.length) continue;
    const { sums, kept } = sumSides(list, F);
    gd.fill(0);
    if (kept.length) {
      for (const s of kept as Side[]) mark[s.id] = 1;
      const f = snap.F[j];
      for (let k = p.a; k <= p.b; k++) {
        const v = dayAt(k), fi = v.map[j];
        if (fi < 0) continue;
        const { off, side, n0, p0 } = v.rec, fk = f ? f[k] : 1;
        for (let r = off[fi]; r < off[fi + 1]; r++) if (mark[side[r]]) gd[k - p.a] += rowNet(n0[r], fk) * rowPx(p0[r], fk) * 100;
      }
      for (const s of kept as Side[]) mark[s.id] = 0;
    }
    const d = daily(gd, closeArray(snap, j, p.a, p.b), maskedTv(snap, j, p.a, p.b, dayAt), 1, p.W + 1);
    out.push({ ticker: snap.stocks[j], sides: list.length, ...sums, tv: p.tv[j], upShare: d.upShare, corr: d.corr, chg: p.chg[j], last: p.last[j] });
  }
  return out;
}

/* ---- a Custom range (feature_09_positions and feature_09_stock_days over [a, b]) ------------------------------- */
export interface CustomStock { ticker: string; prev: number; last: number; close: Float64Array; tv: Float64Array }
/** Stock j over a Custom range: its positions with their day values, and its series row (null when the stock has no
    Regular row in the range or no close on or before b, the SQL's st and lastc). */
export function customStock(snap: Snapshot, j: number, a: number, b: number, dayAt: DayAt, scr: Scratch): { positions: Pos[]; stock: CustomStock | null; A: Float64Array | null } {
  const w = walkStock(snap, j, a, b, dayAt, true, scr);
  if (!w) return { positions: [], stock: null, A: null };
  const W = b - a + 1, { regular } = tradedOf(j, a, b, dayAt);
  if (!regular) return { positions: w.positions, stock: null, A: w.A };
  const tv = new Float64Array(W);
  for (let k = a; k <= b; k++) { const v = dayAt(k), fi = v.map[j]; if (fi >= 0) tv[k - a] = v.rec.tv[fi] }
  return { positions: w.positions, A: w.A, stock: { ticker: snap.stocks[j], prev: w.A[0], last: w.A[W], close: w.A.subarray(1), tv } };
}
