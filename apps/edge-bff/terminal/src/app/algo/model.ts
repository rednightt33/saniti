/* FUTURE_PLAN EDGE-ALGO-FLOW (the user 2026-12-15: "a1-a3 + a5 / ini akan menambah line flow timeline. ada toggle mau tambah
   edge algo atau tidak"): the EDGE algo file as the page reads it. The members, the lines and the marks are computed once,
   in the database (migration 20261215_100_edge_algo.sql, refresh_edge_algo; UD274 A); terminal-publisher writes them per
   stock in two parts (apps/terminal-publisher/edge_algo.py). This module only joins the parts, puts the sessions' values on
   the chart's candles and sums them from the first candle in view, as the Flow Timeline's own line (EXEC-TERMINAL-CUM). No
   rule of the algorithm lives here. Lab: the lab build only (app/algo/index.ts). */

export type AlgoState = 'ok' | 'short_history' | 'few_members' | 'none';
export interface AlgoStatus {
  state: AlgoState; from?: string; sessions?: number; followers?: number; absorbers?: number;
  window?: [string, string] | null; reason?: string;
}
export interface AlgoPart {
  schema_version: number; dataset: string; ticker: string; rule: number; through?: string; members: string[];
  picks: { columns: string[]; rows: unknown[][] };
  days: { columns: string[]; [column: string]: unknown[] };
  switch: Record<string, unknown[][]>;
  /* A4-A7 (UD309), by marked session: the pick whose followers the A4 break read, their Corr. over the last 20 sessions and
     the 60 before; A6 the members' combined cost, their
     share, their number and the largest buyers [code, side, own cost, share]; A7 the two lows, the move between them and the
     followers' net */
  break?: Record<string, [string, number, number]>;
  under?: Record<string, [number, number, number, unknown[][]]>;
  valley?: Record<string, [string, string, number, number]>;
  part: { name: 'recent' | 'older'; from?: string; to?: string; rows: number; digest?: string; older?: { digest: string; rows: number } };
  status?: AlgoStatus;
}
/** a member of a pick: a broker on one investor side (F foreign clients, D domestic clients) */
export interface Member { code: string; side: 'F' | 'D'; corr: number; share: number }
export interface Pick {
  from: string; window: [string, string] | null; sessions: number; pool: number; status: string;
  a: number | null; b: number | null; sd: number | null; n: number | null; F: Member[]; A: Member[]; S: Member[];
}
export interface Switcher { code: string; side: 'F' | 'D'; long: number; short: number; share: number }
/** A6: the members below their own cost on a marked session: their combined cost, their share of the traded value, how
    many they are and the largest buyers among them (the file carries six, edge_algo.py UNDER_SHOWN) */
export interface Under { cost: number; share: number; count: number; members: { code: string; side: 'F' | 'D'; cost: number; share: number }[] }
/** A4: on a marked session, the pick whose followers it read (chosen before both windows) and their Corr. now and before */
export interface Break { pick: string; r20: number; r60: number }
/** A7: the two lows (the second three sessions before the mark), the price move between them, the followers' net */
export interface Valley { low1: string; low2: string; move: number; net: number }
export interface Days {
  d: string[]; r: (number | null)[]; note: (string | null)[]; tv: number[]; fol: (number | null)[]; abs: (number | null)[];
  exp: (number | null)[]; gz: (number | null)[]; gm: number[]; pz: (number | null)[]; ss: (number | null)[]; sm: number[];
  /* A4-A7: the 10-session price move in SD units; A4's z; the A4, A6, A7 marks */
  pz10: (number | null)[]; bz: (number | null)[]; bm: number[]; um: number[]; vm: number[];
}
export interface AlgoData {
  ticker: string; through: string; status: AlgoStatus; picks: Pick[]; days: Days; switchers: Record<string, Switcher[]>;
  breaks: Record<string, Break>; under: Record<string, Under>; valleys: Record<string, Valley>;
  /** the older part is joined: the whole history (else the recent years only) */
  whole: boolean;
}

const DAY_KEYS = ['d', 'r', 'note', 'tv', 'fol', 'abs', 'exp', 'gz', 'gm', 'pz', 'ss', 'sm', 'pz10', 'bz', 'bm', 'um', 'vm'] as const;

function memberOf(names: string[], e: unknown[]): Member {
  const [code, side] = String(names[Number(e[0])] ?? '?:?').split(':');
  return { code, side:side === 'F' ? 'F' : 'D', corr:Number(e[1]), share:Number(e[2]) };
}
function picksOf(p: AlgoPart): Pick[] {
  const c = p.picks.columns, at = (k: string) => c.indexOf(k);
  return p.picks.rows.map(r => {
    const g = (k: string) => r[at(k)] as any, wf = g('window_from'), wt = g('window_to');
    return { from:g('from'), window:wf && wt ? [wf, wt] : null, sessions:g('sessions'), pool:g('pool'), status:g('status'),
             a:g('a'), b:g('b'), sd:g('sd'), n:g('n'), F:(g('F') || []).map((e: unknown[]) => memberOf(p.members, e)),
             A:(g('A') || []).map((e: unknown[]) => memberOf(p.members, e)), S:(g('S') || []).map((e: unknown[]) => memberOf(p.members, e)) };
  });
}
function underOf(p: AlgoPart): Record<string, Under> {
  const out: Record<string, Under> = {};
  for (const [d, [cost, share, count, list]] of Object.entries(p.under || {}))
    out[d] = { cost:Number(cost), share:Number(share), count:Number(count), members:(list || []).map(w => ({ code:String(w[0]), side:w[1] === 'F' ? 'F' : 'D', cost:Number(w[2]), share:Number(w[3]) })) };
  return out;
}
function breaksOf(p: AlgoPart): Record<string, Break> {
  const out: Record<string, Break> = {};
  for (const [d, [pick, r20, r60]] of Object.entries(p.break || {})) out[d] = { pick, r20:Number(r20), r60:Number(r60) };
  return out;
}
function valleysOf(p: AlgoPart): Record<string, Valley> {
  const out: Record<string, Valley> = {};
  for (const [d, [low1, low2, move, net]] of Object.entries(p.valley || {})) out[d] = { low1, low2, move:Number(move), net:Number(net) };
  return out;
}
function switchersOf(p: AlgoPart): Record<string, Switcher[]> {
  const out: Record<string, Switcher[]> = {};
  for (const [d, list] of Object.entries(p.switch || {}))
    out[d] = list.map(w => ({ code:String(w[0]), side:w[1] === 'F' ? 'F' : 'D', long:Number(w[2]), short:Number(w[3]), share:Number(w[4]) }));
  return out;
}

/** the parts as one history: the older part's rows first, then the recent part's; the older part is taken only when its
    digest is the one the recent part names (two publications are never joined), and a pick both hold is kept once */
export function joinParts(recent: AlgoPart, older?: AlgoPart | null): AlgoData {
  const take = !!older && !!recent.part.older && older.part.digest === recent.part.older.digest;
  const parts = take ? [older!, recent] : [recent];
  const days = Object.fromEntries(DAY_KEYS.map(k => [k, [] as unknown[]])) as unknown as Days;
  /* a part without a key (a file of an older publisher) fills it with nothing: no value, never 0 (KS-14) */
  for (const p of parts) for (const k of DAY_KEYS) (days[k] as unknown[]).push(...(p.days[k] || new Array((p.days.d || []).length).fill(null)));
  const picks: Pick[] = [];
  for (const p of parts) for (const k of picksOf(p)) if (!picks.length || k.from > picks[picks.length - 1].from) picks.push(k);
  return { ticker:recent.ticker, through:recent.through || days.d[days.d.length - 1] || '', status:recent.status || { state:'none' },
           picks, days, switchers:Object.assign({}, ...parts.map(switchersOf)), breaks:Object.assign({}, ...parts.map(breaksOf)),
           under:Object.assign({}, ...parts.map(underOf)), valleys:Object.assign({}, ...parts.map(valleysOf)),
           whole:take || !recent.part.older || recent.part.older.rows === 0 };
}

/** the pick in force on session date d (the latest pick from or before it), or null */
export function pickAt(picks: Pick[], d: string): Pick | null {
  let lo = 0, hi = picks.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (picks[m].from <= d) lo = m + 1; else hi = m }
  return lo ? picks[lo - 1] : null;
}

/** the sessions' values on the chart's candles. `candleOf(date)` is the candle that shows the session (D: its own; W/M:
    the week or month), -1 for none; with `dayOf` (an intraday chart) every candle of a day shows that day's values, as
    the Flow Timeline's own (EXEC-INTRADAY-FEATURES C4). A candle without a value (no pick that is ok yet, a gate, after
    the data) has has[i] = 0: the lines leave it out. */
export interface OnCandles {
  fol: Float64Array; abs: Float64Array; exp: Float64Array; has: Uint8Array; hasAbs: Uint8Array; hasExp: Uint8Array;
  gz: Float64Array; gm: Uint8Array; sm: Uint8Array; session: Int32Array;
  /* A4 z, the A4/A6/A7 marks, A6's cost (its marked sessions only: drawn on the price chart) */
  bz: Float64Array; bm: Uint8Array; um: Uint8Array; vm: Uint8Array; uc: Float64Array;
}
export function onCandles(days: Days, N: number, candleOf: (date: string) => number, dayOf?: Int32Array, dayDates?: string[],
                          under?: Record<string, Under>): OnCandles {
  const o: OnCandles = { fol:new Float64Array(N), abs:new Float64Array(N), exp:new Float64Array(N), has:new Uint8Array(N),
    hasAbs:new Uint8Array(N), hasExp:new Uint8Array(N), gz:new Float64Array(N).fill(NaN), gm:new Uint8Array(N), sm:new Uint8Array(N),
    session:new Int32Array(N).fill(-1), bz:new Float64Array(N).fill(NaN), bm:new Uint8Array(N), um:new Uint8Array(N),
    vm:new Uint8Array(N), uc:new Float64Array(N).fill(NaN) };
  const put = (i: number, k: number) => {
    const f = days.fol[k], a = days.abs[k], e = days.exp[k];
    if (f !== null && f !== undefined) { o.fol[i] += f; o.has[i] = 1 }
    if (a !== null && a !== undefined) { o.abs[i] += a; o.hasAbs[i] = 1 }
    if (e !== null && e !== undefined) { o.exp[i] += e; o.hasExp[i] = 1 }
    if (days.gz[k] !== null && days.gz[k] !== undefined) o.gz[i] = days.gz[k] as number;
    if (days.gm[k]) o.gm[i] = 1;
    if (days.sm[k]) o.sm[i] = 1;
    if (days.bz[k] !== null && days.bz[k] !== undefined) o.bz[i] = days.bz[k] as number;
    if (days.bm[k]) o.bm[i] = 1;
    if (days.vm[k]) o.vm[i] = 1;
    if (days.um[k]) { o.um[i] = 1; const u = under?.[days.d[k]]; if (u) o.uc[i] = u.cost }
    o.session[i] = k;
  };
  if (dayOf && dayDates) {
    const at = new Map(days.d.map((d, k) => [d, k]));
    for (let i = 0; i < N; i++) { const j = dayOf[i]; const k = j >= 0 ? at.get(dayDates[j]) : undefined; if (k !== undefined) put(i, k) }
    return o;
  }
  days.d.forEach((d, k) => { const i = candleOf(d); if (i >= 0 && i < N) put(i, k) });
  return o;
}

/** the running sum of a line from candle `start` (the first in view): a candle without a value has no point (NaN) and adds
    nothing; with `dayOf` a day is added once, on the first candle that shows it */
export function cumulative(v: Float64Array, has: Uint8Array, start: number, dayOf?: Int32Array): Float64Array {
  const out = new Float64Array(v.length).fill(NaN);
  let run = 0;
  const s0 = Math.max(0, start);
  for (let i = s0; i < v.length; i++) {
    if (!has[i]) continue;
    if (!dayOf || i === s0 || dayOf[i] !== dayOf[i - 1]) run += v[i];
    out[i] = run;
  }
  return out;
}

/** A4, A5, A6: the marked sessions in episodes (a marked session within 5 sessions of the episode's last one joins it);
    `mark` the day key of the mark (A5 sm by default) */
export interface Episode { start: string; last: string; days: string[] }
export function episodes(days: Days, mark: 'sm' | 'bm' | 'um' = 'sm'): Episode[] {
  const out: Episode[] = []; let lastK = -99;
  (days[mark] || []).forEach((m, k) => {
    if (!m) return;
    const e = out[out.length - 1];
    if (e && k - lastK <= 5) { e.last = days.d[k]; e.days.push(days.d[k]) }
    else out.push({ start:days.d[k], last:days.d[k], days:[days.d[k]] });
    lastK = k;
  });
  return out;
}

/** the first session a member held its role without a break up to pick `at` (the picks before it, newest first) */
export function memberSince(picks: Pick[], at: Pick, role: 'F' | 'A', code: string, side: string): string {
  let since = at.from;
  for (let k = picks.indexOf(at); k >= 0; k--) {
    if (picks[k][role].some(m => m.code === code && m.side === side)) since = picks[k].from; else break;
  }
  return since;
}

/** Pearson correlation of two series over the indexes where both are finite (NaN under 10) */
export function corrOf(x: ArrayLike<number>, y: ArrayLike<number>): number {
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < x.length; i++) {
    const a = x[i], b = y[i];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    n++; sx += a; sy += b; sxx += a * a; syy += b * b; sxy += a * b;
  }
  if (n < 10) return NaN;
  const d = Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
  return d > 0 ? (n * sxy - sx * sy) / d : NaN;
}

/** the fit shown in the Members window: over the 120 sessions to `end` (inclusive), the Corr. of the daily return with
    the followers' chained daily net (each session's own pick: point in time) and, given per session, the Foreign net,
    both over the session's traded value */
export function fitOf(days: Days, end: number, foreign?: (number | null)[], span = 120): { followers: number; foreign: number; sessions: number } {
  const a = Math.max(0, end - span + 1), r: number[] = [], f: number[] = [], g: number[] = [];
  for (let k = a; k <= end && k < days.d.length; k++) {
    const ok = days.r[k] !== null && days.note[k] === null && days.tv[k] > 0;
    r.push(ok ? days.r[k] as number : NaN);
    f.push(ok && days.fol[k] !== null ? (days.fol[k] as number) / days.tv[k] : NaN);
    g.push(ok && foreign && foreign[k] !== null && foreign[k] !== undefined ? (foreign[k] as number) / days.tv[k] : NaN);
  }
  return { followers:corrOf(r, f), foreign:foreign ? corrOf(r, g) : NaN, sessions:r.length };
}

/** the session index of the latest session on or before date d (-1 before the first) */
export function sessionAt(days: Days, d: string): number {
  let lo = 0, hi = days.d.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (days.d[m] <= d) lo = m + 1; else hi = m }
  return lo - 1;
}
