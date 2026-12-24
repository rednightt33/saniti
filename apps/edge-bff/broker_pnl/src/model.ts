/* EXEC-BROKER-PNL P5: the page's pure functions (the unit tests' target): number and date formats, periods, the broker
   basis (UD122), the walk of one broker-side (CONTRACT.md section 4, the prototype's compute() lines 1365-1397), the
   per-stock aggregate (the prototype's figures F-09..F-24), the rows of the table from the publisher's files, from the
   per-side file under a Behaviour or Broker filter, and from a custom period's answer, and the show and accumulation
   tests. Lots are lots, Rp values are rupiah (lots x 100 shares x price), prices are rupiah per share. */
import { classKeys, classPick, classWord, isClass, type BrokerPick, type PickBroker } from '../../shared/broker-picker.ts';
import { companyName } from '../../shared/company-name.ts';
import { niceStep } from '../../shared/chart-zoom.ts';
import { MINUS, cls as upDown, int, num as fNum, pct, price, rp, sign } from '../../shared/fmt.ts';
import type { Columnar, Cond, Criterion, CustomAnswer, Figure, Meta, ReturnHorizon, ReturnsFile, StockBundle } from './types.ts';

export { niceStep };
export { MINUS };
/* ================= formats: the shared ones (shared/fmt.ts, design system rule 7; EXEC-UI-CONSISTENCY decision 7, the
   user 2026-12-12: "7 OK"), with the page's units on top: ratios as percents, lots in K and M, the grey of a zero ========= */
export const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const sg = sign;
/** a price (rupiah per share): "10,250" */
export const fPx = (v: number) => price(v);
/** a count of lots: "1,234,500", "−5" */
export const fLots = (v: number) => int(v);
/** a ratio as a percent: 0.1234 -> "+12.34%" (`signed` false: "12.34%"); a value that rounds to zero at `d` decimals is
    "0.00%", never "+0.00%" */
export function fPct(v: number, d = 2, signed = true): string {
  if (!fin(v)) return '—';
  const x = Math.abs(v * 100) < 0.5 * 10 ** -d ? 0 : v * 100;
  return signed ? pct(x, d) : fNum(x, d) + '%';
}
/** rupiah: "+Rp 1.23T", "−Rp 4.0B", "Rp 0" (`signed` false: no "+") */
export const fRp = (v: number, signed = true): string => (fin(v) ? rp(v, signed) : '—');
/** lots, short: "+1.5K", "−12K", "25M" */
export function fK(v: number): string {
  if (!fin(v)) return '—';
  const a = Math.abs(v), s = sign(v);
  if (a >= 1e7) return s + (a / 1e6).toFixed(0) + 'M';
  if (a >= 1e6) return s + (a / 1e6).toFixed(1) + 'M';
  if (a >= 1e4) return s + (a / 1e3).toFixed(0) + 'K';
  if (a >= 1e3) return s + (a / 1e3).toFixed(1) + 'K';
  return s + Math.round(a);
}
export const fKu = (v: number) => fK(v).replace('+', '');
/** the colour class of a figure: the shared "up" or "down", and "zero" (grey) for a zero or a missing one */
export const cls = (v: number) => upDown(v) || 'zero';
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
export function niceR(lo: number, hi: number, n: number) { const st = niceStep(hi - lo || 1, n); return { lo: Math.floor(lo / st) * st, hi: Math.ceil(hi / st) * st, st } }
/** a value in Rp for an axis: 4.04B, 63.9B, 1T (at most three significant digits) */
export function fyv(v: number): string {
  const [d, u] = v >= 1e12 ? [1e12, 'T'] : v >= 1e9 ? [1e9, 'B'] : v >= 1e6 ? [1e6, 'M'] : [1e3, 'K'];
  const x = v / (d as number);
  return (x >= 100 ? x.toFixed(0) : x >= 10 ? String(+x.toFixed(1)) : String(+x.toFixed(2))) + u;
}
/* ================= dates (ISO strings, UTC) ================= */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dt = (iso: string) => new Date(iso + 'T00:00:00Z');
/** the year of the page's data (its prices' date, state.ts): a date of another year is written with its own (ERRORS M1100: a
    Custom range of 2025 read "1 Oct – 28 Nov" as this year's) */
let YEAR = 0;
export const dataYear = (iso: string | undefined | null) => { YEAR = iso ? +iso.slice(0, 4) : 0 };
/** 9 Nov; 9 Nov 2025 when that is not the data's year */
export const fD = (iso: string | undefined | null) => (iso ? `${dt(iso).getUTCDate()} ${MON[dt(iso).getUTCMonth()]}${YEAR && dt(iso).getUTCFullYear() !== YEAR ? ' ' + dt(iso).getUTCFullYear() : ''}` : '—');
/** 9 Nov 2026 */
export const fDY = (iso: string | undefined | null) => (iso ? `${dt(iso).getUTCDate()} ${MON[dt(iso).getUTCMonth()]} ${dt(iso).getUTCFullYear()}` : '—');
/** Mon 9 Nov */
export const fDW = (iso: string | undefined | null) => (iso ? `${WD[dt(iso).getUTCDay()]} ${fD(iso)}` : '—');
export const addDays = (iso: string, k: number) => { const x = dt(iso); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10) };

/* ================= periods ================= */
export const PRESETS = ['20D', '1M', '3M', '6M', 'YTD'] as const;
export const MINW = 3;                       // a period holds at least 3 sessions (every chart draws a line over it)
export interface Per { key: string; from: string; to: string }
/** [s0, E) of a period in ascending dates: s0 the first date >= from (never 0: the session before it gives the period's
    price change and the first day's direction), E one past the last date <= to; null when fewer than MINW sessions */
export function rangeOf(dates: readonly string[], from: string, to: string): { s0: number; E: number } | null {
  let s0 = dates.findIndex(d => d >= from);
  if (s0 < 0) return null;
  s0 = Math.max(1, s0);
  let E = dates.length;
  while (E > 0 && dates[E - 1] > to) E--;
  return E - s0 >= MINW ? { s0, E } : null;
}
/** a custom range snapped to sessions (prototype setCusRaw 2252): the earlier date forward to a session, the later back to
    one, reversed dates swapped, widened to MINW sessions, never the first session (its day before is unknown) */
/** the sessions a custom period holds on these dates */
export const customLen = (dates: readonly string[], r: { from: string; to: string }) => dates.filter(d => d >= r.from && d <= r.to).length;
/** the longest custom period of the main page (UD127, the user 2026-12-05: "Untuk custom buat 3 bulan saja"): the
    sessions of the 3M preset, read from the meta file, the same 63 sessions terminal-api's MAX_CUSTOM_SESSIONS holds */
export const mainCustomMax = (periods: readonly { key: string; sessions: number }[] | undefined) => periods?.find(p => p.key === '3M')?.sessions ?? 63;
export function snapCustom(dates: readonly string[], a: string, b: string): { from: string; to: string } | null {
  if (dates.length < MINW + 1) return null;
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  let s = dates.findIndex(d => d >= lo); if (s < 0) s = dates.length - 1;
  let e = dates.length - 1; while (e > 0 && dates[e] > hi) e--;
  s = Math.max(1, Math.min(s, dates.length - 1)); e = Math.max(s, Math.min(dates.length - 1, e));
  if (e - s + 1 < MINW) { e = Math.min(dates.length - 1, s + MINW - 1); s = Math.max(1, e - MINW + 1) }
  return { from: dates[s], to: dates[e] };
}

/* ================= the broker basis (UD122; CONTRACT.md 0 and 2.2) ================= */
export interface Basis { ex: string; f: number }
/** the `terms` actions of an events file's basis block: their ex date and lot factor */
export function basisOf(block: StockBundle['basis']): Basis[] {
  if (!block || !Array.isArray(block.ex)) return [];
  const out: Basis[] = [];
  block.ex.forEach((ex, k) => { const f = block.factor?.[k]; if (block.status?.[k] === 'terms' && typeof ex === 'string' && fin(f) && f > 0) out.push({ ex, f }) });
  return out;
}
/** the product of the factors of the `terms` actions after date d: a broker row of d has lots x f and prices / f */
export const factorAt = (basis: readonly Basis[], d: string) => basis.reduce((p, b) => (b.ex > d ? p * b.f : p), 1);

/* ================= one stock's data, prepared for the walk ================= */
export interface SideSeries { code: string; side: 'D' | 'F'; key: string; net: Float64Array; px: Float64Array }
export interface StockPrep {
  /** dates: the page's sessions from the window's first date to `to` (prepareStock); close: the stock's last final close
      on or before each session (NaN before its first); own: 1 on a session with the stock's own final close */
  t: string; dates: string[]; close: Float64Array; own: Uint8Array;
  /** the open, high and low of the sessions with their own close (NaN on the others); null when the data has none */
  ohlc: { o: Float64Array; h: Float64Array; l: Float64Array } | null;
  /** the traded value of each session: the sum of the Regular board's broker buy values (CONTRACT.md 2.1 traded_value) */
  tv: Float64Array;
  sides: SideSeries[];
  from: string; basisLocked: boolean;
}
/** the stock answer of edge-bff as arrays per session: each broker-side's net lots and the price of its net side
    (CONTRACT.md 4: buy value / (buy lots x 100) on a net-buy day, sell value / (sell lots x 100) on a net-sell day), the
    basis factor applied (lots x f, price / f).
    The sessions are the period's, not the stock's price days (check C1207-G02: a stock without a close on a session, a
    suspension, counted fewer sessions than the table and divided its up share by them; its window's Custom dates snapped
    to its price days): `sessions` the meta's (the SQL's feature_09_sessions, the broker-pnl-worker's axis, book.ts),
    from the window's first date (`b.from`) to `to`; without them, the dates of the stock's own prices and broker rows.
    A session without the stock's own close carries its last final close, a price date between two sessions included
    (the SQL's and the worker's forward fill: an up session for the walk, no return for Corr.); before its first, NaN */
export function prepareStock(b: StockBundle, to?: string, sessions?: readonly string[]): StockPrep {
  const P = b.price, B = b.broker, lo = typeof b.from === 'string' ? b.from : '';
  const pk = P.d.map((_, k) => k).filter(k => typeof P.d[k] === 'string' && fin(P.c[k])).sort((x, y) => (P.d[x] < P.d[y] ? -1 : P.d[x] > P.d[y] ? 1 : 0));
  const dates = sessions?.length ? sessions.filter(d => d >= lo && (!to || d <= to))
    : [...new Set([...pk.map(k => P.d[k]), ...(B?.d ?? [])])].filter(d => typeof d === 'string' && (!to || d <= to)).sort();
  const n = dates.length, at = new Map(dates.map((d, i) => [d, i]));
  const close = new Float64Array(n).fill(NaN), own = new Uint8Array(n);
  const o = new Float64Array(n).fill(NaN), h = new Float64Array(n).fill(NaN), l = new Float64Array(n).fill(NaN);
  let r = 0, last = NaN, okOhlc = true, owned = 0;
  for (let i = 0; i < n; i++) {
    for (; r < pk.length && P.d[pk[r]] <= dates[i]; r++) {
      const k = pk[r]; last = P.c[k];
      if (P.d[k] !== dates[i]) continue;
      own[i] = 1; owned++;
      const oo = P.o?.[k], hh = P.h?.[k], ll = P.l?.[k];
      if (fin(oo) && fin(hh) && fin(ll) && hh >= Math.max(oo, last) && ll <= Math.min(oo, last)) { o[i] = oo; h[i] = hh; l[i] = ll } else okOhlc = false;
    }
    close[i] = last;
  }
  const ohlc = okOhlc && owned ? { o, h, l } : null;
  const basis = basisOf(b.basis), tv = new Float64Array(n), by = new Map<string, SideSeries>();
  for (let k = 0; k < (B?.d?.length ?? 0); k++) {
    const i = at.get(B.d[k]); if (i === undefined) continue;
    const bv = +B.bv[k] || 0, sv = +B.sv[k] || 0, bl = +B.bl[k] || 0, sl = +B.sl[k] || 0;
    tv[i] += bv;
    const net = bl - sl; if (!net) continue;
    const side = B.i[k] === 'F' ? 'F' : 'D', key = `${B.b[k]}-${side}`;
    let s = by.get(key);
    if (!s) by.set(key, (s = { code: B.b[k], side, key, net: new Float64Array(n), px: new Float64Array(n) }));
    const px = net > 0 ? bv / (bl * 100) : sv / (sl * 100), f = factorAt(basis, B.d[k]);
    s.net[i] += net * f; s.px[i] = px / f;
  }
  return { t: b.ticker, dates, close, own, ohlc, tv, sides: [...by.values()].sort((a, c) => a.key.localeCompare(c.key)), from: b.from, basisLocked: !!b.basis_locked };
}

/* ================= the walk of one broker-side (CONTRACT.md 4; prototype 1367-1385) ================= */
export const BKEYS = ['dipadd', 'dipsell', 'rallyadd', 'rallysell'] as const;
export type Beh = typeof BKEYS[number];
export interface Pos {
  t: string; code: string; side: 'D' | 'F'; key: string;
  inv: number; avg: number;                 // lots held at the end, their average cost (Rp per share; 0 when none)
  buyL: number; buyV: number; sellL: number; sellV: number;   // lots, and Rp values (lots x 100 x price)
  buyAvg: number; sellAvg: number;          // Rp per share
  real: number; unreal: number; pct: number;
  net: number;                              // Σ n x price x 100 (Rp)
  st: 'uw' | 'pf' | 'flat'; beh: Beh;
  bv: Record<Beh, number>;
  invS: Float64Array | null; gnet: Float64Array | null;
}
/** the lots below which a broker-side holds nothing (check C1207-G03): a millionth of a lot (0.0001 share), far below the
    least anyone can hold (a share, 0.01 lot; a basis factor makes lots fractional but never below a share) and far above
    the float dust of a sum of lots (Feature 05 stores lots such as 74.99999999999999, so a full sell can leave about
    1e-14 lots, which counted the side as underwater or in profit and gave it a Nearest cost). The walk clears a holding
    a sell leaves below it, as feature_09_walk_step does (migration 20261207_120), and the readers of a published side
    (sideRows, customRows) count one below it as flat */
export const LOT_DUST = 1e-6;
/** one broker-side over sessions [s0, E) of its arrays: null when it neither bought nor sold on net (prototype I-01). A
    session is up when its close is not below the one before; with no close before (NaN: the stock's first close, or none
    yet) it is up, as the SQL's coalesce(close >= previous close, true) and the worker's -Infinity */
export function walk(t: string, s: Pick<SideSeries, 'code' | 'side' | 'key' | 'net' | 'px'>, close: ArrayLike<number>, s0: number, E: number, keepDaily = false): Pos | null {
  let inv = 0, avg = 0, real = 0, bD = 0, sD = 0, bU = 0, sU = 0, buyL = 0, buyV = 0, sellL = 0, sellV = 0, netV = 0;
  const W = E - s0, invS = keepDaily ? new Float64Array(W) : null, gnet = keepDaily ? new Float64Array(W) : null;
  for (let d = s0; d < E; d++) {
    const n = s.net[d], x = s.px[d], up = d > 0 && !(close[d] < close[d - 1]);
    if (n > 0) { avg = (avg * inv + x * n) / (inv + n); inv += n; buyL += n; buyV += n * x * 100 }
    else if (n < 0) { const q = -n; sellL += q; sellV += q * x * 100; const m = Math.min(q, inv); real += m * (x - avg) * 100; inv -= m; if (inv < LOT_DUST) { inv = 0; avg = 0 } }
    const v = Math.abs(n) * x * 100; netV += n * x * 100;
    if (n > 0) { if (up) bU += v; else bD += v } else if (n < 0) { if (up) sU += v; else sD += v }
    if (invS) invS[d - s0] = inv;
    if (gnet) gnet[d - s0] = n * x * 100;
  }
  if (!buyL && !sellL) return null;
  const last = close[E - 1], st = inv > 0 ? (last < avg ? 'uw' : 'pf') : 'flat';
  const bv = { dipadd: bD, dipsell: sD, rallyadd: bU, rallysell: sU };
  let beh: Beh = 'dipadd'; for (const k of BKEYS) if (bv[k] > bv[beh]) beh = k;
  return { t, code: s.code, side: s.side, key: s.key, inv, avg, buyL, buyV, sellL, sellV, buyAvg: buyL ? buyV / (buyL * 100) : 0, sellAvg: sellL ? sellV / (sellL * 100) : 0,
    real, unreal: inv > 0 ? inv * 100 * (last - avg) : 0, pct: inv > 0 ? last / avg - 1 : NaN, net: netV, st, beh, bv, invS, gnet };
}

/* ================= filters ================= */
/** acc: 'all' (Any) or the id of an Accumulation criterion (catalog/broker_pnl_criteria.json, served by edge-bff) */
/** uni: the Universe filter's picks (the user 2026-12-06: "filter by sektor, by industry, ataupun by index"), each
    `<group>:<value>` of UNI_GROUPS (uniKey); none: every stock */
/** `brk` the broker-sides the Broker filter holds (empty: every broker); `bcl` its class choice when a whole class was
    picked ("niche:DF", UD162), empty otherwise */
export interface Filters { per: string; cus: { from: string; to: string } | null; st: 'all' | 'uw' | 'pf'; beh: 'all' | Beh; typ: 'all' | 'D' | 'F'; acc: string; brk: string[]; bcl: string; tk: string[]; uni: string[] }
export const DEF: Filters = Object.freeze({ per: '3M', cus: null, st: 'all', beh: 'all', typ: 'all', acc: 'all', brk: [] as string[], bcl: '', tk: [] as string[], uni: [] as string[] }) as Filters;
export const fresh = (): Filters => ({ ...DEF, brk: [], tk: [], uni: [] });
/** a broker-side passes the Investor and Broker filters (prototype matchBase 1345; the Client filter is dropped, UD118) */
export const matchBase = (p: { side: string; key: string }, F: Filters) => (F.typ === 'all' || p.side === F.typ) && (!F.brk.length || F.brk.includes(p.key));
export const modeOf = (F: Filters): 'uw' | 'pf' => (F.st === 'pf' ? 'pf' : 'uw');
/** whether the files' stored combinations hold the filter (investor x show), or the sides file (and the aggregate) are needed */
export const needsSides = (F: Filters) => F.beh !== 'all' || F.brk.length > 0;

/* ================= the per-stock row (prototype agg, 1362-1414) ================= */
export interface Row {
  t: string; name: string; sector: string; industry: string | null;
  last: number; chg: number;
  nUW: number; nPF: number; held: number;
  uwLoss: number; uwCost: number; pfGain: number; pfCost: number; realized: number; nearest: number;
  lossD: number; lossF: number; gainD: number; gainF: number;
  hInv: number; hCost: number; unr: number; netL: number; netV: number;
  tv: number; corr: number; upShare: number;
  netF: number; gCost: number; gDist: number; depth: number; gainPct: number; near: number;
  val: number; n: number; dpt: number; vD: number; vF: number;
}
export interface SideLike { key: string; side: string; inv: number; avg: number; buyL: number; sellL: number; real: number; unreal: number; st: string; beh: string; net: number }
/** the sums of the sides of one stock that pass the filters (prototype 1389-1396): the status counts over every side the
    Investor, Broker and Behaviour filters keep, the rest over the sides whose status the Show filter keeps too */
export function sumSides(sides: readonly SideLike[], F: Filters) {
  const a = { nUW: 0, nPF: 0, uwLoss: 0, uwCost: 0, pfGain: 0, pfCost: 0, realized: 0, nearest: Infinity, lossD: 0, lossF: 0, gainD: 0, gainF: 0, hInv: 0, hCost: 0, unr: 0, netL: 0, netV: 0 };
  const kept: SideLike[] = [];
  for (const p of sides) {
    if (!matchBase(p, F) || (F.beh !== 'all' && p.beh !== F.beh)) continue;
    if (p.st === 'uw') { a.nUW++; a.uwLoss += p.unreal; a.uwCost += p.inv * 100 * p.avg; a.nearest = Math.min(a.nearest, p.avg); if (p.side === 'D') a.lossD += p.unreal; else a.lossF += p.unreal }
    if (p.st === 'pf') { a.nPF++; a.pfGain += p.unreal; a.pfCost += p.inv * 100 * p.avg; if (p.side === 'D') a.gainD += p.unreal; else a.gainF += p.unreal }
    if (F.st === 'all' || F.st === p.st) {
      kept.push(p); a.realized += p.real; a.netL += p.buyL - p.sellL; a.netV += p.net;
      if (p.inv > 0) { a.hInv += p.inv; a.hCost += p.inv * p.avg; a.unr += p.unreal }
    }
  }
  return { sums: a, kept };
}
export interface StockInfo { t: string; name: string; sector: string; industry: string | null }
/** a row from its sums and the stock's period figures (traded value, close, price change; Corr. and up share when known) */
export function finishRow(info: StockInfo, s: ReturnType<typeof sumSides>['sums'], o: { last: number; chg: number; tv: number; corr: number; upShare: number }, F: Filters): Row {
  const mode = modeOf(F), held = s.nUW + s.nPF;
  const gCost = s.hInv ? s.hCost / s.hInv : NaN, depth = s.uwCost ? s.uwLoss / s.uwCost : NaN, gainPct = s.pfCost ? s.pfGain / s.pfCost : NaN;
  return {
    ...info, ...s, last: o.last, chg: o.chg, held, tv: o.tv, corr: o.corr, upShare: o.upShare,
    netF: fin(o.tv) && o.tv > 0 ? s.netV / o.tv : NaN, gCost, gDist: fin(gCost) ? o.last / gCost - 1 : NaN, depth, gainPct,
    near: fin(s.nearest) ? s.nearest / o.last - 1 : NaN,
    val: mode === 'uw' ? s.uwLoss : s.pfGain, n: mode === 'uw' ? s.nUW : s.nPF, dpt: mode === 'uw' ? depth : gainPct,
    vD: mode === 'uw' ? s.lossD : s.gainD, vF: mode === 'uw' ? s.lossF : s.gainF,
  };
}
/** Corr. of the daily return with the group's net value over the traded value (F-14), and the up share (F-23), from the
    group's net value per period session `gd` (index 0 = s0) and the stock's closes and traded values */
/** the least group net value (rupiah) of an up session (UD131, the user 2026-12-06: "hari baru dihitung naik kalau beli
    bersihnya minimal Rp1"; ERRORS M593): a session where every trade was at one price nets to exactly 0 rupiah, and its float
    sum (about +-1e-7) must not count. The same number is feature_09_stock_figures' `g.v >= 1` (migration 20261206_051);
    tests/model.test.ts compares the two. */
export const UP_MIN_NET = 1;
/** the up sessions of a group's net values per session: those of at least UP_MIN_NET rupiah */
export function upCount(gd: ArrayLike<number>, W: number) { let up = 0; for (let i = 0; i < W; i++) if (gd[i] >= UP_MIN_NET) up++; return up }
/** `own`: 1 on a session with the stock's own close (StockPrep.own); a session without one has no return (the SQL's
    daily_return is null there, check C1207-G02) and is left out of Corr., as one without a traded value or a close before */
export function daily(gd: ArrayLike<number>, close: ArrayLike<number>, tv: ArrayLike<number> | null, s0: number, E: number, own: ArrayLike<number> | null = null) {
  const W = E - s0, up = upCount(gd, W);
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, tvW = 0, ok = !!tv;
  if (tv) for (let d = s0; d < E; d++) { const v = tv[d]; if (!(v >= 0)) { ok = false; break } tvW += v }
  for (let d = s0; d < E && tv; d++) {
    if (!(tv[d] > 0) || !(close[d - 1] > 0) || (own && !own[d])) continue;
    const x = close[d] / close[d - 1] - 1, y = gd[d - s0] / tv[d];
    n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
  }
  const vx = sxx - (sx * sx) / n, vy = syy - (sy * sy) / n;
  return { upShare: W ? up / W : NaN, corr: n >= 20 && vx > 0 && vy > 0 ? (sxy - (sx * sy) / n) / Math.sqrt(vx * vy) : NaN, tv: ok && tvW ? tvW : NaN };
}
/* ================= the Accumulation criteria (the user 2026-12-05: one place to add a criterion or change its numbers) =================
   Each criterion is data: catalog/broker_pnl_criteria.json, checked by edge-bff at start (app/pnl_criteria.py) and served
   to the page (GET /api/v1/broker_pnl/criteria). The page names no criterion: the buttons, their tooltips and the test of
   a row come from that answer. Only the figures a criterion may test are code, here. */
/** the per-stock figures by their file id (catalog/broker_pnl_criteria.json `figures`; tests/criteria.test.ts keeps the
    two lists equal): a new figure is computed here first, then listed in the file */
export const FIGURES: Readonly<Record<string, (r: Row) => number>> = Object.freeze({
  net_share: (r: Row) => r.netF, price_change: (r: Row) => r.chg, up_share: (r: Row) => r.upShare, corr: (r: Row) => r.corr,
  cost_distance: (r: Row) => r.gDist, depth: (r: Row) => r.depth, gain_share: (r: Row) => r.gainPct,
  held_sides: (r: Row) => r.held, underwater_sides: (r: Row) => r.nUW, profit_sides: (r: Row) => r.nPF,
});
const OPS: Readonly<Record<string, (a: number, b: number) => boolean>> = Object.freeze({ '>=': (a: number, b: number) => a >= b, '>': (a: number, b: number) => a > b, '<=': (a: number, b: number) => a <= b, '<': (a: number, b: number) => a < b });
const bound = (c: Criterion, w: Cond) => (w.param !== undefined ? c.params?.[w.param] : w.value);
/** whether the page can test a criterion: every condition names a figure it computes, a known op and a number (a file
    newer than an open page's code: the criterion is left out rather than hiding every row) */
export const usable = (c: Criterion) => Array.isArray(c?.when) && c.when.length > 0 && (c.logic === 'all' || c.logic === 'any')
  && c.when.every(w => w.figure in FIGURES && w.op in OPS && fin(bound(c, w) as number));
/** a row passes a criterion (F-11): its conditions joined by its logic; a figure not known yet fails its condition. No
    criterion (Any) passes every row */
export function passes(r: Row, c: Criterion | null | undefined): boolean {
  if (!c) return true;
  const one = (w: Cond) => { const v = FIGURES[w.figure]?.(r), b = bound(c, w) as number; return fin(v) && fin(b) && OPS[w.op](v, b) };
  return c.logic === 'any' ? c.when.some(one) : c.when.every(one);
}
/** a criterion's label or tooltip with each {param} written in the unit of the figure it is compared with (a share as a
    percentage: 0.06 is 6%) */
export function critText(text: string, c: Criterion, figures: readonly Figure[]): string {
  const unit = new Map(figures.map(f => [f.id, f.unit]));
  return text.replace(/\{([^{}]*)\}/g, (all, name: string) => {
    const v = c.params?.[name], w = c.when.find(x => x.param === name);
    if (!fin(v)) return all;
    return w && unit.get(w.figure) === 'share' ? `${+(v * 100).toFixed(2)}%` : `${+v.toFixed(4)}`;
  });
}

/* UD152 (the user 2026-12-07: "tombol Accumulation dinonaktifkan dengan catatan 'pilih tipe investor atau broker dulu'";
   check C1207-G01, H10): with every broker-side of a stock in the group, each lot one side bought and another sold, so the
   group's net, its share of net-buying sessions, its Corr. and its cost read rounding residue, not a side of the trade
   (3M at the defaults: Net buy and Bought on weakness 0 stocks, Steady buying 219 of 849 on a residue). Which criteria
   that switches off is the file's: each figure marked `reads_group_net` (catalog/broker_pnl_criteria.json), so a new
   criterion over such a figure is off there too and one over the positions (depth, the sides in profit) stays on. */
/** the group is every broker-side of the stock: no Investor, Broker or Behaviour filter and Show All (the sides kept,
    sumSides; the lots pane's netsOut is the same group) */
export const wholeGroup = (F: Pick<Filters, 'typ' | 'brk' | 'beh' | 'st'>) => F.typ === 'all' && !F.brk.length && F.beh === 'all' && F.st === 'all';
/** criterion c names a figure that reads the group's own net (`reads_group_net` in the served figures) */
export function readsGroupNet(c: Criterion, figures: readonly Figure[]): boolean {
  const g = new Set(figures.filter(f => f.reads_group_net === true).map(f => f.id));
  return c.when.some(w => g.has(w.figure));
}
/** criterion c is switched off under the filters F (its button greyed with the note, its test not applied) */
export const accOff = (c: Criterion | null | undefined, F: Filters, figures: readonly Figure[]) => !!c && wholeGroup(F) && readsGroupNet(c, figures);
/** the criterion the filters apply: F.acc's, none (Any) for Any or one switched off (accOff) */
export function accApplied(F: Filters, criteria: readonly Criterion[], figures: readonly Figure[]): Criterion | null {
  const c = F.acc === 'all' ? null : criteria.find(x => x.id === F.acc) ?? null;
  return c && !accOff(c, F, figures) ? c : null;
}

/** whether a row is listed (F-24): someone holds (Show All) or someone in the chosen status, the Ticker filter, the
    Accumulation criterion chosen (F-11; `c` the criterion of F.acc, null for Any) */
export function shown(r: Row, F: Filters, c: Criterion | null = null): boolean {
  return (F.st === 'all' ? r.held > 0 : r.n > 0) && (!F.tk.length || F.tk.includes(r.t)) && passes(r, c);
}

/* ================= one stock walked (the cards, the stock window, the tests' reference) ================= */
export interface StockResult { row: Row; positions: Pos[]; all: Pos[]; s0: number; E: number; W: number; gd: Float64Array }
/** every broker-side of one stock over [s0, E) under the filters: the row of the table and the positions the cards list
    (prototype compute() for one ticker) */
export function computeStock(prep: StockPrep, info: StockInfo, s0: number, E: number, F: Filters): StockResult {
  const W = E - s0, all: Pos[] = [], gd = new Float64Array(W);
  for (const s of prep.sides) {
    if (!matchBase(s, F)) continue;
    const p = walk(prep.t, s, prep.close, s0, E, true);
    if (p && (F.beh === 'all' || p.beh === F.beh)) all.push(p);
  }
  const { sums, kept } = sumSides(all, F);
  for (const p of kept as Pos[]) for (let i = 0; i < W; i++) gd[i] += (p.gnet as Float64Array)[i];
  const dl = daily(gd, prep.close, prep.tv, s0, E, prep.own), last = prep.close[E - 1];
  const row = finishRow(info, sums, { last, chg: last / prep.close[s0 - 1] - 1, tv: dl.tv, corr: dl.corr, upShare: dl.upShare }, F);
  return { row, positions: kept as Pos[], all, s0, E, W, gd };
}

/** the group's net lots per period session (the price chart's lots pane): the sum of the net lots of the broker-sides
    `keys` over [s0, s0 + W), index 0 = s0 */
export function groupNetLots(prep: Pick<StockPrep, 'sides'>, keys: ReadonlySet<string>, s0: number, W: number): Float64Array {
  const g = new Float64Array(W);
  for (const s of prep.sides) if (keys.has(s.key)) for (let i = 0; i < W; i++) g[i] += s.net[s0 + i];
  return g;
}
/** the group nets out (the user 2026-12-06: "net lotsnya kok kosong yah"): its sides traded in the period, yet its
    net lots are 0 every session. On one board every lot one broker-side bought, another sold, so a group of every
    broker-side of a stock (Show All, Investor All, every broker) sums to exactly 0 each session: the pane says so instead
    of drawing a flat line. A basis factor leaves float dust, hence the half lot. */
export const netsOut = (g: ArrayLike<number>, positions: readonly Pick<Pos, 'buyL' | 'sellL'>[]) =>
  positions.some(p => p.buyL || p.sellL) && Array.prototype.every.call(g, (v: number) => Math.abs(v) < 0.5);

/** the big-day arrows of a net-lots series (the stock window's price, 2F option D): a big day is one whose net lots are at
    least a quarter of `mx` (the series' largest, the lots pane's solid bars); one arrow per run of consecutive big days of
    one sign, on the run's biggest day (`at`), with the run's total and its length. The series is the lots pane's (UD188,
    ERRORS M641: the rows clicked, else the group), so a broker clicked gets its own arrows */
export function bigRuns(v: ArrayLike<number>, mx: number): { at: number; sum: number; days: number }[] {
  const out: { at: number; sum: number; days: number }[] = [], big = (i: number) => Math.abs(v[i]) >= mx * 0.25 && v[i] !== 0;
  let i = 0;
  while (i < v.length) {
    if (!big(i)) { i++; continue }
    const sg = Math.sign(v[i]); let j = i, sum = 0, pk = i;
    while (j < v.length && big(j) && Math.sign(v[j]) === sg) { sum += v[j]; if (Math.abs(v[j]) > Math.abs(v[pk])) pk = j; j++ }
    out.push({ at: pk, sum, days: j - i }); i = j;
  }
  return out;
}

/* ================= who holds the inventory: a broker-side's Corr., the layers (the user 2026-12-06, UD142) ============== */
/** a broker-side's Corr. over the period (UD142 definition A): the page's Corr. (daily, F-14) of a group of this one side:
    the Pearson correlation of its net value per session over the session's traded value with the session's price
    return, on the sessions with a traded value and a close before, NaN under 20 of them. `p.gnet` (walk with
    keepDaily) holds its net value per period session, index 0 = s0. Kept per side: computed once per stock and period */
const SIDE_CORR = new WeakMap<Pos, number>();
export function sideCorr(p: Pick<Pos, 'gnet'> & object, prep: Pick<StockPrep, 'close' | 'tv'> & Partial<Pick<StockPrep, 'own'>>, s0: number, E: number): number {
  const hit = SIDE_CORR.get(p as Pos); if (hit !== undefined) return hit;
  const v = p.gnet ? daily(p.gnet, prep.close, prep.tv, s0, E, prep.own ?? null).corr : NaN;
  SIDE_CORR.set(p as Pos, v); return v;
}
/** a window's working set of broker-sides (the user 2026-12-06: "remove all broker ... start from scratch"): null every
    side (All brokers), [] none, else only the sides named, in the positions' order */
export const workingSet = <T extends { key: string }>(ps: readonly T[], keys: readonly string[] | null): T[] => (keys === null ? ps.slice() : ps.filter(p => keys.includes(p.key)));
/** how the holders are ranked for the layers and the list: Lots (and Share, the same order), Avg (highest first), vs cost
    (deepest below cost first), Corr. (highest first; unknown last) */
export const INV_RANKS = ['inv', 'share', 'avg', 'dist', 'corr'] as const;
export type InvRank = typeof INV_RANKS[number];
/** the holders at the period's end, the layers drawn and the rest ("Other"): the first `n` of the holders by `rank`
    whose share of the lots held is at least `minShare`; every key of `keep` (the selected broker, the brokers added in
    the window) is a layer whatever its rank or share, in place of the last ones; the rest are Other */
export function invLayers(positions: readonly Pos[], o: { n: number; minShare?: number; keep?: readonly string[]; rank?: InvRank; corr?: (p: Pos) => number } = { n: 10 }) {
  const rank = o.rank ?? 'inv', cv = (p: Pos) => { const c = o.corr?.(p); return fin(c) ? c : -Infinity };
  const by: Record<InvRank, (a: Pos, b: Pos) => number> = {
    inv: (a, b) => b.inv - a.inv, share: (a, b) => b.inv - a.inv, avg: (a, b) => b.avg - a.avg,
    dist: (a, b) => (fin(a.pct) ? a.pct : 0) - (fin(b.pct) ? b.pct : 0), corr: (a, b) => cv(b) - cv(a),
  };
  const hold = positions.filter(p => p.inv > 0 && p.invS).sort((a, b) => by[rank](a, b) || b.inv - a.inv || (a.key < b.key ? -1 : 1));
  const tot = hold.reduce((s, p) => s + p.inv, 0), keep = new Set((o.keep ?? []).filter(k => hold.some(p => p.key === k)));
  const big = hold.filter(p => keep.has(p.key) || !o.minShare || p.inv / tot >= o.minShare);
  const n = Number.isFinite(o.n) ? Math.max(0, o.n) : big.length, kept = big.filter(p => keep.has(p.key));
  const free = Math.max(0, n - kept.length), top = big.filter((p, i) => keep.has(p.key) || big.slice(0, i).filter(q => !keep.has(q.key)).length < free);
  return { hold, top, rest: hold.filter(p => !top.includes(p)), tot };
}
/** the broker-sides that held lots in the period and hold none at its end: the chart's "Other" counts them, so its height is what
    was held at each session (ERRORS M1100: MMIX's stack read 1,018K on 13 Oct, 1,340K held) */
export const invGone = (positions: readonly Pos[]): Pos[] => positions.filter(p => !(p.inv > 0) && !!p.invS && (p.invS as ArrayLike<number> & { some(f: (v: number) => boolean): boolean }).some(v => v > 0));

/* ================= the rows of the table from the published files ================= */
/** {column: index} of a columnar document; a column it lacks is -1 (its value reads null) */
export function cols(c: Columnar | null | undefined): Record<string, number> {
  const out: Record<string, number> = {}; (c?.columns ?? []).forEach((n, i) => (out[n] = i)); return out;
}
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
const at = (row: unknown[], k: number | undefined) => (k === undefined || k < 0 ? null : row[k]);
/** lists: the index lists of the meta (null: the publication has none, an older one or the lists could not be read);
    member: per ticker the codes of the lists it is in */
export interface Universe { info: Map<string, StockInfo>; brokers: string[]; keys: string[]; lists: StockLists | null; member: Map<string, Set<string>>; open: Map<string, OpenBasis[]>;
  /** UD162: the brokers as the shared picker lists them (code, name, class); `classes` whether the meta named any class */
  profile: PickBroker[]; classes: boolean }
/** one index list of broker_pnl-meta `lists` (the publisher's, from the Terminal's stock lists): its code, its name, the
    date its members are as of, and its members among the page's stocks */
export interface StockList { code: string; name: string; as_of: string | null; tickers: string[] }
export interface StockLists { as_of: string | null; lists: StockList[] }
/** the meta's `lists` block ({columns: [code, name, as_of, tickers], rows}) read by its column names; null when absent
    or not that shape */
export function stockLists(block: unknown): StockLists | null {
  const b = block as { as_of?: unknown; columns?: unknown; rows?: unknown } | null;
  if (!b || !Array.isArray(b.columns) || !Array.isArray(b.rows)) return null;
  const c = cols(b as Columnar), lists: StockList[] = [];
  for (const r of b.rows as unknown[][]) {
    const code = at(r, c.code), tk = at(r, c.tickers);
    if (typeof code !== 'string' || !code || !Array.isArray(tk)) continue;
    const name = at(r, c.name), asOf = at(r, c.as_of);
    lists.push({ code, name: typeof name === 'string' && name ? name : code, as_of: typeof asOf === 'string' ? asOf : null, tickers: tk.filter((t): t is string => typeof t === 'string') });
  }
  return { as_of: typeof b.as_of === 'string' ? b.as_of : lists.reduce<string | null>((m, l) => (l.as_of && (!m || l.as_of > m) ? l.as_of : m), null), lists };
}
/** a corporate action whose broker basis is open (check C1207-G04): the publisher's basis decision is `pending` or
    `unresolved`, so the walk reads its stock's lots and prices before the ex date unscaled (factor 1) */
export interface OpenBasis { t: string; ex: string; type: string; status: string }
export const OPEN_BASIS = ['pending', 'unresolved'] as const;
/** the meta's `basis` block ({columns: [t, ex, type, factor, status, decided], rows}) read by its column names: per
    stock its open actions, by ex date; empty when the block is absent or not that shape */
export function openBasis(block: unknown): Map<string, OpenBasis[]> {
  const b = block as { columns?: unknown; rows?: unknown } | null, out = new Map<string, OpenBasis[]>();
  if (!b || !Array.isArray(b.columns) || !Array.isArray(b.rows)) return out;
  const c = cols(b as Columnar);
  for (const r of b.rows as unknown[][]) {
    const t = at(r, c.t), ex = at(r, c.ex), st = at(r, c.status), ty = at(r, c.type);
    if (typeof t !== 'string' || typeof ex !== 'string' || !(OPEN_BASIS as readonly unknown[]).includes(st)) continue;
    (out.get(t) ?? out.set(t, []).get(t) as OpenBasis[]).push({ t, ex, type: typeof ty === 'string' ? ty : '', status: st as string });
  }
  out.forEach(l => l.sort((x, y) => (x.ex < y.ex ? -1 : x.ex > y.ex ? 1 : 0)));
  return out;
}
/** the open actions that fall inside a period: an ex date after its first session and on or before its last, so the
    period walks rows on both sides of it on two bases (before the first session, or after the last: one basis) */
export const openIn = (list: readonly OpenBasis[] | undefined, from: string, to: string) => (list ?? []).filter(b => b.ex > from && b.ex <= to);
/** the stocks and broker-sides of the meta file (UD119: common stocks; a name through the display rule, UD71), its
    index lists, and the stocks whose broker basis is open (check C1207-G04) */
export function universe(meta: Meta): Universe {
  const info = new Map<string, StockInfo>();
  for (const s of meta.stocks ?? []) if (s && typeof s.t === 'string') info.set(s.t, { t: s.t, name: companyName(s.name ?? null) || s.t, sector: s.sector || '—', industry: s.industry ?? null });
  const brokers = [...new Set((meta.brokers ?? []).filter(b => typeof b === 'string'))].sort();
  const lists = stockLists((meta as { lists?: unknown }).lists), member = new Map<string, Set<string>>();
  for (const l of lists?.lists ?? []) for (const t of l.tickers) (member.get(t) ?? member.set(t, new Set()).get(t) as Set<string>).add(l.code);
  const profile = brokerProfile(meta, brokers);
  return { info, brokers, keys: brokers.flatMap(b => [`${b}-D`, `${b}-F`]), lists, member, open: openBasis((meta as { basis?: unknown }).basis), profile, classes: profile.some(p => p.cls) };
}
/** UD162: the meta's broker_profile read by position against its `brokers` (name and class each); a broker without one,
    or a publication before it: its code as its name, no class */
export function brokerProfile(meta: Pick<Meta, 'brokers' | 'broker_profile'>, brokers: readonly string[]): PickBroker[] {
  const p = meta.broker_profile, at = new Map<string, number>();
  (meta.brokers ?? []).forEach((b, i) => { if (typeof b === 'string' && !at.has(b)) at.set(b, i) });
  return brokers.map(code => {
    const i = at.get(code), n = p && i != null ? p.name?.[i] : null, c = p && i != null ? p.cls?.[i] : null;
    return { code, name: typeof n === 'string' && n ? n : code, cls: isClass(c) ? c : null };
  });
}
/** UD162: the Broker filter's class choice ("niche:DF") read back; null for none or another shape */
export const bclOf = (v: string): BrokerPick | null => classPick(v);
/** UD162: what the Broker filter holds, as the picker reads it */
export const brkPick = (F: Pick<Filters, 'brk' | 'bcl'>): BrokerPick => bclOf(F.bcl) ?? { cls: null, sides: ['D', 'F'], keys: [...F.brk] };
/** UD162: the picker's result as filters: the broker-sides it names (a class: every member's sides of the types chosen,
    from the meta's broker list, so the same on every period), the class kept for its words, and Investor type All (the
    type is set per broker while Chosen, the user 2026-12-08: "OK") */
export function brkFilters(p: BrokerPick, profile: readonly PickBroker[]): Partial<Filters> {
  if (p.cls) return { brk: classKeys(profile, p.cls, p.sides), bcl: classWord(p), typ: 'all' };
  if (p.keys.length) return { brk: [...new Set(p.keys)].sort(), bcl: '', typ: 'all' };
  return { brk: [], bcl: '' };
}

/* ================= the Universe filter: sector, industry, index (the user 2026-12-06) ================= */
export const UNI_GROUPS = ['sector', 'industry', 'index'] as const;
export type UniGroup = typeof UNI_GROUPS[number];
export const uniKey = (g: UniGroup, v: string) => `${g}:${v}`;
export const uniSplit = (k: string): [UniGroup, string] | null => { const i = k.indexOf(':'), g = k.slice(0, i) as UniGroup; return i > 0 && (UNI_GROUPS as readonly string[]).includes(g) ? [g, k.slice(i + 1)] : null };
/** one choice of the filter: its group, its value, its label and how many of the page's stocks it holds */
export interface UniOpt { g: UniGroup; v: string; label: string; n: number }
/** every choice, from the data only (the meta's stocks and lists: a new sector, industry or list is a new choice): the
    sectors and industries by name, the lists in the file's order; a choice no stock holds is left out */
export function uniOptions(u: Pick<Universe, 'info' | 'lists'>): UniOpt[] {
  const count = (k: (s: StockInfo) => string | null) => { const m = new Map<string, number>(); u.info.forEach(s => { const v = k(s); if (v) m.set(v, (m.get(v) ?? 0) + 1) }); return [...m].sort((a, b) => a[0].localeCompare(b[0])) };
  const out: UniOpt[] = [];
  for (const [v, n] of count(s => (s.sector && s.sector !== '—' ? s.sector : null))) out.push({ g: 'sector', v, label: v, n });
  for (const [v, n] of count(s => s.industry)) out.push({ g: 'industry', v, label: v, n });
  for (const l of u.lists?.lists ?? []) { const n = l.tickers.filter(t => u.info.has(t)).length; if (n) out.push({ g: 'index', v: l.code, label: l.name, n }) }
  return out;
}
/** a stock passes the Universe filter: a choice of each group picked matches it (OR within a group, AND across the
    groups); a stock in no list matches no index choice */
export function uniPass(s: { t: string; sector: string; industry: string | null }, picks: readonly string[], u: Pick<Universe, 'member'>): boolean {
  if (!picks.length) return true;
  const by: Partial<Record<UniGroup, string[]>> = {};
  for (const k of picks) { const x = uniSplit(k); if (x) (by[x[0]] ??= []).push(x[1]) }
  if (by.sector && !by.sector.includes(s.sector)) return false;
  if (by.industry && !(s.industry != null && by.industry.includes(s.industry))) return false;
  if (by.index) { const m = u.member.get(s.t); if (!m || !by.index.some(c => m.has(c))) return false }
  return true;
}
const infoOf = (u: Universe, t: string): StockInfo => u.info.get(t) ?? { t, name: t, sector: '—', industry: null };
/** the stored figures of the stocks file (or an aggregate answer) for one investor and show key, by ticker */
export function storedRows(file: Columnar, investor: string, show: string, u: Universe, F: Filters): Map<string, Row> {
  const c = cols(file), out = new Map<string, Row>();
  for (const r of file?.rows ?? []) {
    if (c.investor_key !== undefined && at(r, c.investor_key) != null && at(r, c.investor_key) !== investor) continue;
    if (c.show_key !== undefined && at(r, c.show_key) != null && at(r, c.show_key) !== show) continue;
    const t = String(at(r, c.ticker)), g = (k: string) => num(at(r, c[k]));
    const nearest = g('nearest_cost');
    const sums = { nUW: g('n_uw') || 0, nPF: g('n_pf') || 0, uwLoss: g('uw_loss') || 0, uwCost: g('uw_cost') || 0, pfGain: g('pf_gain') || 0, pfCost: g('pf_cost') || 0,
      realized: g('realized') || 0, nearest: fin(nearest) && nearest > 0 ? nearest : Infinity, lossD: g('loss_d') || 0, lossF: g('loss_f') || 0, gainD: g('gain_d') || 0, gainF: g('gain_f') || 0,
      hInv: g('held_lots') || 0, hCost: g('held_cost') || 0, unr: g('unrealized') || 0, netL: g('group_net_lots') || 0, netV: g('net_value') || 0 };
    out.set(t, finishRow(infoOf(u, t), sums, { last: g('last_close'), chg: g('price_change'), tv: g('traded_value'), corr: g('corr'), upShare: g('up_share') }, F));
  }
  return out;
}
/** one broker-side of a published file (the sides file, a Custom answer) as the sums read it: one holding less than
    LOT_DUST holds nothing (flat, no cost, no unrealized), whatever status the file gives it (check C1207-G03: a file the
    walk wrote before it cleared the float dust of a full sell lists such a side as underwater or in profit) */
function sideOf(r: unknown[], c: Record<string, number>): SideLike {
  const side = at(r, c.investor_type) === 'F' ? 'F' : 'D', g = (k: string) => num(at(r, c[k])), inv = g('inv_lots') || 0, held = inv >= LOT_DUST;
  return { key: `${at(r, c.broker)}-${side}`, side, inv: held ? inv : 0, avg: held ? g('avg_cost') || 0 : 0, buyL: g('buy_lots') || 0, sellL: g('sell_lots') || 0,
    real: g('realized_value') || 0, unreal: held ? g('unrealized_value') || 0 : 0, st: held ? String(at(r, c.status) ?? 'flat') : 'flat', beh: String(at(r, c.behaviour) ?? 'dipadd'), net: g('net_value') || 0 };
}
/** UD188 (the user 2026-12-10: "Kalau seandainya user memilih broker yang tidak ada trade atau position, ya nanti di
    remark aja ... pada saat dia load"; UD165 b's greyed switches undone): the broker-sides of a period's rows (its sides
    file, a Custom answer) that bought, sold or held lots in it, read once per answer. Derived from the rows the page
    shows, so a preset and a Custom period are told the same way */
const ACTIVE = new WeakMap<object, Set<string>>();
export function activeSides(a: Columnar | null | undefined): Set<string> {
  if (!a) return new Set();
  const hit = ACTIVE.get(a); if (hit) return hit;
  const c = cols(a), out = new Set<string>();
  for (const r of a.rows ?? []) { const s = sideOf(r, c); if (s.buyL || s.sellL || s.inv > 0) out.add(s.key) }
  ACTIVE.set(a, out); return out;
}
/** the broker-sides chosen (the Broker filter) without a trade or a position in the period: each one chosen by hand; a
    class only when none of its members has one (a class's quiet members are not a choice of the viewer's) */
export function absentSides(F: Pick<Filters, 'brk' | 'bcl'>, active: ReadonlySet<string>): string[] {
  const out = F.brk.filter(k => !active.has(k));
  return F.bcl && out.length < F.brk.length ? [] : out;
}
/** the rows of a Behaviour or Broker filter from the per-side file (prototype compute over the stored sides): the stock's
    close, price change and traded value from the stocks file, Corr. and up share from the aggregate (`daily`) when known */
export function sideRows(sides: Columnar, base: Map<string, Row>, daily: Map<string, Row> | null, u: Universe, F: Filters): Map<string, Row> {
  const c = cols(sides), by = new Map<string, SideLike[]>();
  for (const r of sides?.rows ?? []) {
    const t = String(at(r, c.ticker)), s = sideOf(r, c);
    (by.get(t) ?? by.set(t, []).get(t) as SideLike[]).push(s);
  }
  const out = new Map<string, Row>();
  for (const [t, list] of by) {
    const b = base.get(t); if (!b) continue;
    const { sums } = sumSides(list, F), d = daily?.get(t);
    out.set(t, finishRow(infoOf(u, t), sums, { last: b.last, chg: b.chg, tv: b.tv, corr: d ? d.corr : NaN, upShare: d ? d.upShare : NaN }, F));
  }
  return out;
}
/** the rows of a custom period from terminal-api's per-side answer (daily_net_value per session) and its per-stock block
    (closes from the session before the period, traded values per session); Corr. and the price figures are "—" when the
    answer has no per-stock block */
export function customRows(a: CustomAnswer, u: Universe, F: Filters): Map<string, Row> {
  const c = cols(a), W = a.sessions?.length ?? 0, by = new Map<string, { list: SideLike[]; gd: Float64Array; lastSide: number }>();
  for (const r of a.rows ?? []) {
    const t = String(at(r, c.ticker)), s = sideOf(r, c);
    let e = by.get(t); if (!e) by.set(t, (e = { list: [], gd: new Float64Array(W), lastSide: num(at(r, c.last_close)) }));
    e.list.push(s);
    const keep = matchBase(s, F) && (F.beh === 'all' || s.beh === F.beh) && (F.st === 'all' || F.st === s.st), dn = at(r, c.daily_net_value);
    if (keep && Array.isArray(dn)) for (let i = 0; i < W; i++) e.gd[i] += +dn[i] || 0;
  }
  const sc = cols(a.stocks ?? null), stock = new Map<string, unknown[]>();
  for (const r of a.stocks?.rows ?? []) stock.set(String(at(r, sc.ticker)), r);
  const out = new Map<string, Row>();
  for (const [t, e] of by) {
    const { sums } = sumSides(e.list, F), r = stock.get(t);
    let last = e.lastSide, chg = NaN, tv = NaN, corr = NaN, upShare = NaN;
    upShare = W ? upCount(e.gd, W) / W : NaN;
    if (r) {
      const close = at(r, sc.close), tvs = at(r, sc.traded_value), prev = num(at(r, sc.prev_close));
      if (Array.isArray(close) && close.length === W && fin(prev)) {
        const P = Float64Array.from([prev, ...close.map(v => +(v as number))]), T = Array.isArray(tvs) && tvs.length === W ? Float64Array.from([0, ...tvs.map(v => +(v as number))]) : null;
        const dl = daily(e.gd, P, T, 1, W + 1);
        last = P[W]; chg = last / prev - 1; tv = dl.tv; corr = dl.corr;
      }
    }
    out.set(t, finishRow(infoOf(u, t), sums, { last, chg, tv, corr, upShare }, F));
  }
  return out;
}

/* ================= the cost lines and groups (prototype 1796, 2206) ================= */
/** where a cost line starts: the last (fractional) session the close crossed or touched it; else the closest session */
export function costCross(PS: ArrayLike<number>, c: number): number {
  for (let i = PS.length - 1; i > 0; i--) { const a = PS[i - 1] - c, b = PS[i] - c; if (b === 0) return i; if (a === 0) return i - 1; if (a * b < 0) return i - 1 + a / (a - b) }
  // the closest close (a session before the stock's first close has none: NaN)
  let k = -1; for (let i = 0; i < PS.length; i++) if (fin(PS[i]) && (k < 0 || Math.abs(PS[i] - c) <= Math.abs(PS[k] - c))) k = i; return Math.max(0, k);
}
/** a group's lots, lots-weighted average cost, its distance from the close, and its P&L sums (F-36); `last` the close */
export function groupAgg(ps: readonly Pos[], last: number) {
  const h = ps.filter(p => p.inv > 0), inv = h.reduce((s, p) => s + p.inv, 0), avg = inv ? h.reduce((s, p) => s + p.inv * p.avg, 0) / inv : NaN;
  return { inv, avg, pct: fin(avg) ? last / avg - 1 : NaN, unreal: ps.reduce((s, p) => s + (p.unreal || 0), 0), real: ps.reduce((s, p) => s + (p.real || 0), 0), n: ps.length, held: h.length };
}

/* ================= the price returns (UD129: broker_pnl-returns, to the newest price date) ================= */
export interface Returns { through: string | null; broker: string | null; horizons: ReturnHorizon[]; by: Map<string, number[]> }
/** the returns file as {ticker: [its return per horizon, NaN when none]}, with the horizons in the file's order (the
    publisher's RETURNS): the page shows the horizons the file holds and names none itself; a horizon whose column the
    file lacks is left out */
export function returnsOf(f: ReturnsFile | null | undefined): Returns | null {
  if (!f || !Array.isArray(f.horizons)) return null;
  const c = cols(f), hs = f.horizons.filter(h => h && typeof h.key === 'string' && typeof h.column === 'string' && c[h.column] !== undefined);
  const by = new Map<string, number[]>();
  for (const r of f.rows ?? []) by.set(String(at(r, c.ticker)), hs.map(h => num(at(r, c[h.column]))));
  return { through: f.prices_through ?? null, broker: f.broker_through ?? null, horizons: hs, by };
}
/** a stock's return over horizon k of `ret` (NaN: none, or the stock is not in the file) */
export const retOf = (ret: Returns | null, t: string, k: number) => ret?.by.get(t)?.[k] ?? NaN;

/* ================= the Depth vs size chart's top N (UD130) ================= */
/** the stocks drawn in full and labelled: the n largest by the size the chart shows (|val|: the loss in the underwater
    view, the gain in the profit view), ties by ticker; n = Infinity draws every one */
export function topBySize<T extends { t: string; val: number }>(pts: readonly T[], n: number): Set<string> {
  const ranked = [...pts].sort((a, b) => Math.abs(b.val) - Math.abs(a.val) || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
  return new Set(ranked.slice(0, Number.isFinite(n) ? Math.max(0, n) : ranked.length).map(p => p.t));
}
