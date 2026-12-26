/* EXEC-LEADERBOARD (the user's decisions of 2026-12-07, recommendations 6 and 7: "grup Chosen dan kelas broker dihitung di
   broker-pnl-worker", "jendela Custom dihitung tepat oleh worker"): the Leaderboard page's on-demand figures, from the
   published broker day files held in memory, never PostgreSQL. verification/leaderboard/CONTRACT.md section 5 is the API;
   LEADERBOARD_FORMULAS.md explains every figure.

   Inputs: leaderboard-day (apps/terminal-publisher/leaderboard.py: the broker date, the stocks, the universe, every
   broker's class, its `history`) and the broker day files `broker-YYYY-MM-DD` of the newest `history` broker dates up to
   that broker date (UD153, the user 2026-12-07: "(a) worker memegang 312 hari": the publisher's one number, so every
   Custom range the page offers is answered whole), Regular board only, kept as typed arrays (per stock its rows:
   broker-side, buy value, sell value; measured on the beta 2026-12-07: 135,471,110 bytes for 300 days, about 0.45 MB a
   day, log leaderboard_refresh).

   POST /v1/leaderboard/group   {group: "<inv>|<brk>||<codes>|<cls>", daily?} -> a broker group's net per session (market and per
                                stock), its 1/5/20-session nets and gross, its Net / value, its 5-session z-score and
                                percentile, and every stock's daily net (CONTRACT 5.1); since the user's "Follow toolbar"
                                (2026-12-26) the top-3 score and the concentration of the group's brokers too, in the
                                same answer, so f3 and f5 ask nothing more. `daily: false`: the same answer without every
                                stock's daily net (nine tenths of its bytes), for a tab that does not read it (EXEC.md
                                LB-SCOPE-2, UD951; the user 2026-12-27). The market of a date is every
                                ticker of its broker day file among leaderboard-day's `universe` (the common stocks), not
                                only stocks.t (check C1207-C04: a stock that traded then and not lately still counts)
   POST /v1/leaderboard/custom  {from, to, group?} -> f2, f3, f5 and f6 over a range of broker dates, summed per broker
                                over the range (CONTRACT 5.2); with a group also those of the group's trades alone

   The rules are the publisher's (leaderboard.py top_of, top3, concentration, inst_retail, inst_top, zscore), restated
   here line by line; tests/leaderboard.test.ts checks them on the same cases. */
import { Worker as Thread } from 'node:worker_threads';
import crypto from 'node:crypto';
import { DataError } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import type { BrokerDay } from '../../screener-worker/src/broker.ts';
import { decodeBrokerDay } from '../../screener-worker/src/broker.ts';
import { errorFields, log } from '../../screener-worker/src/log.ts';
import type { Granted, IndexEntry, State, TerminalApi } from './api.ts';
import { BrokerRegistry, TICKER, TICKERS, isIso, positionsOf, tickIds } from './data.ts';
import { refusal } from './answers.ts';
import { pyRound } from './round.ts';
import { brokerDays } from './publication.ts';
import { Demand } from './demand.ts';

export const LB_FAMILY = 'leaderboard';
export const LB_DAY = 'leaderboard-day';
export const LB_SCHEMA = 1;
export const Z_WINDOW = 5, Z_BASE = 252, Z_MIN = 60;   // calculation-spec, decision 8
/** broker dates held (the daily series and every Custom range): leaderboard-day's `history` (UD153: the publisher's
    NONREG_SESSIONS, the dates leaderboard-nonreg and so the Nego + Cash tab's Custom range hold); WINDOW for a file
    written before it carried one. At least the z-score's base and window; at most HISTORY_MAX (about 0.45 MB a day held:
    a guard of the worker's memory, not a choice of the page) */
export const WINDOW = 312, HISTORY_MIN = Z_BASE + Z_WINDOW, HISTORY_MAX = 600;
export const MAX_CODES = 40;                       // chosen brokers in one group
export const TOP_N = 3;
// answers kept, gzip (C1207-C01: a group answer is 0.6-3 MB of JSON, about 0.3-1.2 MB gzip; at most about 40 MB)
export const LB_CACHE = 32;
// the answer's gzip, once per answer, in the thread pool after the slot is free: level 4 takes 50-75 ms for 2.3-3.1 MB of
// JSON and is 4% larger than level 6 (170-230 ms; measured locally, check C1207-C01)
export const LB_GZIP_LEVEL = 4;
const CLASSES = ['inst', 'ret', 'mixed', 'niche'];
const INST = 'inst', RETAIL = 'ret';
const GROSS_DAYS = 5;                              // the longest gross window of a group answer (b5, s5)
const REGULAR = 0, FOREIGN = 1;                    // broker.ts BOARDS[0], INVESTOR_TYPES[1]
const POLL_MS = 60_000;
export const GROUP = /^(f|d|all)\|(all|sel)\|\|((?:[A-Z0-9]{2})*)\|(all|inst|ret|mixed|niche)$/;
/** UD162 (the user 2026-12-08: "MISAL BK broker - f investor + DX broker - d investor"): chosen brokers each with its own
    investor types, every chosen broker-side one code and its type (D, F) joined: "mix|sel||BKFDXD|all" */
export const GROUP_MIX = /^mix\|sel\|\|((?:[A-Z0-9]{2}[DF])+)\|all$/;
export const CUSTOM_COLUMNS = ['t', 'value', 'fbuy', 'fsell', 'dbuy', 'dsell', 'fnet', 'top3_score', 'top3_buyers', 'top3_sellers',
  'k', 'cr3', 'inst_retail', 'inst_top_broker', 'inst_top_share'];
/** with a group: its gross and net (f2), then f3, f5 and f6 counted on its trades alone ("Follow toolbar") */
export const GROUP_COLUMNS = ['gbuy', 'gsell', 'gnet', 'gtop3_score', 'gtop3_buyers', 'gtop3_sellers', 'gk', 'gcr3',
  'ginst_retail', 'ginst_top_broker', 'ginst_top_share'];
/** the windows (broker dates) of f3 and f5 in a group answer, the publisher's TOP3_WINDOWS and CONC_WINDOWS by name */
export const TOP3_WINDOWS: [number, string][] = [[1, '1d'], [5, '5d'], [10, '10d']];
export const CONC_WINDOWS: [number, string][] = [[1, '1d'], [5, '5d'], [20, '1m']];

/* ---- leaderboard-day ---------------------------------------------------------------------------------------------- */
export interface LbMeta { broker_date: string; stocks: string[]; codes: string[]; cls: Map<string, string | null>; universe: string[]; history: number }
/** The leaderboard-day document checked (what the worker reads of it); DATA_INTEGRITY naming what is wrong. */
export function parseLbDay(doc: unknown, name = LB_DAY): LbMeta {
  const fail = (why: string) => new DataError('DATA_INTEGRITY', `The ${name} file ${why}.`, name);
  const d = doc as Record<string, any>;
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw fail('is not a JSON object');
  if (d.schema !== LB_SCHEMA) throw fail(`has schema ${JSON.stringify(d.schema)}, not ${LB_SCHEMA}`);
  if (!isIso(d.broker_date)) throw fail('has no broker_date');
  const t = d.stocks?.t;
  if (!Array.isArray(t) || !t.every((x: unknown) => typeof x === 'string' && TICKER.test(x)) || new Set(t).size !== t.length)
    throw fail('has no list of distinct tickers in stocks.t');
  // the universe of the market sums (C1207-C04); a file written before it carried one: stocks.t
  const u = d.universe === undefined ? t : d.universe;
  if (!Array.isArray(u) || !u.every((x: unknown) => typeof x === 'string' && TICKER.test(x)))
    throw fail('has a universe that is not a list of tickers');
  const h = d.history === undefined ? WINDOW : d.history;
  if (!Number.isInteger(h) || h < HISTORY_MIN || h > HISTORY_MAX)
    throw fail(`has a history of ${JSON.stringify(d.history)} broker dates, not a whole number from ${HISTORY_MIN} (the z-score's base and window) to ${HISTORY_MAX}`);
  const b = d.brokers;
  if (!b || !Array.isArray(b.code) || !Array.isArray(b.cls) || b.code.length !== b.cls.length
      || !b.code.every((c: unknown) => typeof c === 'string' && /^[A-Z0-9]{2}$/.test(c))
      || !b.cls.every((c: unknown) => c === null || CLASSES.includes(c as string)))
    throw fail(`has no brokers {code, cls} of one length with classes ${CLASSES.join(', ')} or null`);
  return { broker_date: d.broker_date, stocks: [...t], codes: [...b.code], cls: new Map(b.code.map((c: string, k: number) => [c, b.cls[k]])),
    universe: [...new Set([...u, ...t])], history: h };
}

/* ---- one broker day, Regular rows ------------------------------------------------------------------------------- */
/* UD203 (cara 4, the user 2026-12-11; ERRORS M656): a day's buy and sell values are whole rupiah (price x shares), so
   they are kept as 48-bit whole numbers, hi (16 bits) x 2^32 + lo (32 bits): 6 bytes a value instead of 8, exact. The
   check is per day when the day is read (every value a whole number from 0 to 2^48 - 1, Rp 281 trillion): a day with any
   other value keeps 64-bit floats, so a value is never changed; the refresh log counts both kinds (days_compact,
   days_float). */
export const P32 = 4294967296, MAX48 = 2 ** 48;
/** The values as (hi, lo) when every one is a whole number in [0, 2^48), else null. */
export function pack48(v: Float64Array): [Uint16Array, Uint32Array] | null {
  const n = v.length, hi = new Uint16Array(n), lo = new Uint32Array(n);
  for (let r = 0; r < n; r++) {
    const x = v[r];
    if (!(x >= 0 && x < MAX48 && Number.isInteger(x))) return null;
    const h = Math.floor(x / P32);
    hi[r] = h; lo[r] = x - h * P32;
  }
  return [hi, lo];
}
/** A day's values: 64-bit floats (bv, sv), or (cara 4) bvH x 2^32 + bvL and svH x 2^32 + svL with bv and sv null. */
export interface LbValues { bv: Float64Array | null; sv: Float64Array | null; bvH: Uint16Array | null; bvL: Uint32Array | null; svH: Uint16Array | null; svL: Uint32Array | null }
export const bvAt = (d: LbValues, r: number): number => (d.bv !== null ? d.bv[r] : (d.bvH as Uint16Array)[r] * P32 + (d.bvL as Uint32Array)[r]);
export const svAt = (d: LbValues, r: number): number => (d.sv !== null ? d.sv[r] : (d.svH as Uint16Array)[r] * P32 + (d.svL as Uint32Array)[r]);
const valueArrays = (d: LbValues) => [d.bv, d.sv, d.bvH, d.bvL, d.svH, d.svL].filter((a): a is NonNullable<typeof a> => a !== null);
/** A broker day's Regular rows before the process's broker table (a thread makes it): per ticker its rows, each with the
    file's broker index b, inv 1 for a foreign client, buy and sell value (LbValues). */
export interface LbRaw extends LbValues { name: string; date: string; sha256: string; tickers: string[]; brokers: string[]; off: Int32Array; b: Uint16Array; inv: Uint8Array }
export function lbRaw(day: BrokerDay): LbRaw {
  const T = day.tickers.length, off = new Int32Array(T + 1);
  let n = 0;
  for (let r = 0; r < day.rows; r++) if (day.m[r] === REGULAR) n++;
  const b = new Uint16Array(n), inv = new Uint8Array(n), bv = new Float64Array(n), sv = new Float64Array(n);
  let w = 0;
  for (let k = 0; k < T; k++) {
    off[k] = w;
    for (let r = day.starts[k]; r < day.starts[k + 1]; r++) {
      if (day.m[r] !== REGULAR) continue;
      b[w] = day.b[r]; inv[w] = day.i[r] === FOREIGN ? 1 : 0; bv[w] = day.bv[r]; sv[w] = day.sv[r]; w++;
    }
  }
  off[T] = w;
  const b48 = pack48(bv), s48 = b48 && pack48(sv);
  const values: LbValues = b48 && s48 ? { bv: null, sv: null, bvH: b48[0], bvL: b48[1], svH: s48[0], svL: s48[1] }
    : { bv, sv, bvH: null, bvL: null, svH: null, svL: null };
  return { name: day.name, date: day.date, sha256: day.sha256, tickers: day.tickers, brokers: day.brokers, off, b, inv, ...values };
}
export const lbBuffers = (r: LbRaw): ArrayBuffer[] => [r.off, r.b, r.inv, ...valueArrays(r)].map(a => a.buffer as ArrayBuffer);
/** A day kept: side id = broker id x 2 + (1 for a foreign client) on the process's broker table. Check C1207-C01: the
    rows are also indexed by side (bySide: the rows of side s are order[start[s] .. start[s + 1]], rowP each row's ticker
    index), so a group's figures walk only its own sides' rows (a few brokers: about 1% of the day's rows) instead of
    every row of every stock. */
export interface LbDayRec extends LbValues {
  name: string; date: string; sha256: string;
  tick: Uint16Array;                               // UD203 cara 2: the file's tickers as ids of the process's TICKERS
  off: Int32Array; side: Uint16Array;
  start: Int32Array; order: Uint16Array | Uint32Array; rowP: Uint16Array | Uint32Array; bytes: number;
}
export function lbDayFromRaw(r: LbRaw, reg: BrokerRegistry): LbDayRec {
  const ids = r.brokers.map(c => reg.id(c)), n = r.b.length, side = new Uint16Array(n);
  let top = 0;
  for (let w = 0; w < n; w++) { side[w] = ids[r.b[w]] * 2 + r.inv[w]; if (side[w] > top) top = side[w] }
  const start = new Int32Array(top + 2), order = n <= 0xffff ? new Uint16Array(n) : new Uint32Array(n);
  const rowP = r.tickers.length <= 0xffff ? new Uint16Array(n) : new Uint32Array(n);
  for (let w = 0; w < n; w++) start[side[w] + 1]++;
  for (let sd = 0; sd <= top; sd++) start[sd + 1] += start[sd];
  const fill = start.slice(0, top + 1);
  for (let w = 0; w < n; w++) order[fill[side[w]]++] = w;
  for (let k = 0; k < r.tickers.length; k++) for (let w = r.off[k]; w < r.off[k + 1]; w++) rowP[w] = k;
  const tick = tickIds(r.tickers);
  return { name: r.name, date: r.date, sha256: r.sha256, tick, off: r.off, side,
    bv: r.bv, sv: r.sv, bvH: r.bvH, bvL: r.bvL, svH: r.svH, svL: r.svL, start, order, rowP,
    bytes: tick.byteLength + r.off.byteLength + side.byteLength + valueArrays(r).reduce((n, a) => n + a.byteLength, 0) + start.byteLength + order.byteLength + rowP.byteLength };
}

/* ---- the snapshot ---------------------------------------------------------------------------------------------- */
export interface LbSnap {
  sid: string; finished_at: string; meta: LbMeta; metaSha: string;
  dates: string[]; days: LbDayRec[];
  /** per day: the stock j of meta.stocks -> its ticker index in that day's file, or -1 (no Regular row that day) */
  pos: Int32Array[];
  /** per day: each ticker index of that day's file -> its stock j of meta.stocks, REST for a ticker of meta.universe
      that is not in meta.stocks (it counts in a group's market, never in its stocks: check C1207-C04), OUT otherwise */
  jOf: Int32Array[];
  /** per stock-day (k x S + j): 1 when the stock has a Regular row that day; its turnover (every row's buy value) */
  has: Uint8Array; tv: Float64Array;
  /** per day: the turnover of the REST tickers */
  restTv: Float64Array; reg: BrokerRegistry;
}
const REST = -1, OUT = -2;
export function lbSnapshot(o: { sid: string; finished_at: string; meta: LbMeta; metaSha: string; days: LbDayRec[]; reg: BrokerRegistry }): LbSnap {
  const pos = o.days.map(day => {
    const p = positionsOf(day.tick, o.meta.stocks);
    for (let j = 0; j < p.length; j++) if (p[j] >= 0 && !(day.off[p[j] + 1] > day.off[p[j]])) p[j] = -1;
    return p;
  });
  const S = o.meta.stocks.length, N = o.days.length;
  // per ticker id of TICKERS: its stock j, REST for a ticker of the universe outside stocks.t, OUT otherwise
  const jById = new Int32Array(TICKERS.size).fill(OUT);
  for (const t of o.meta.universe) { const id = TICKERS.idOf(t); if (id !== undefined) jById[id] = REST }
  o.meta.stocks.forEach((t, j) => { const id = TICKERS.idOf(t); if (id !== undefined) jById[id] = j });
  const has = new Uint8Array(N * S), tv = new Float64Array(N * S), restTv = new Float64Array(N);
  const jOf = o.days.map((day, k) => {
    const out = new Int32Array(day.tick.length);
    for (let p = 0; p < day.tick.length; p++) {
      let sum = 0;
      for (let r = day.off[p]; r < day.off[p + 1]; r++) sum += bvAt(day, r);
      const j = jById[day.tick[p]];
      out[p] = j;
      if (j >= 0) { if (day.off[p + 1] > day.off[p]) { has[k * S + j] = 1; tv[k * S + j] = sum } }
      else if (j === REST) restTv[k] += sum;
    }
    return out;
  });
  return { sid: o.sid, finished_at: o.finished_at, meta: o.meta, metaSha: o.metaSha, dates: o.days.map(d => d.date), days: o.days, pos, jOf, has, tv, restTv, reg: o.reg };
}
export const lbSnapshotBytes = (s: LbSnap): number => s.days.reduce((n, d) => n + d.bytes, 0) + s.pos.reduce((n, p) => n + p.byteLength, 0)
  + s.jOf.reduce((n, p) => n + p.byteLength, 0) + s.has.byteLength + s.tv.byteLength + s.restTv.byteLength;

/* ---- the rules (leaderboard.py) ------------------------------------------------------------------------------------ */
const byCode = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** The n brokers with the largest score above 0, largest first, equal scores by code (Terminal flow.ts topOf). */
export function topOf(nets: [string, number][], n = TOP_N): [string, number][] {
  return nets.filter(x => x[1] > 0).sort((x, y) => y[1] - x[1] || byCode(x[0], y[0])).slice(0, n);
}
/** (score, buyers, sellers): (sum of the top buyers' nets + sum of the top sellers' nets) / total buy x 100 (FL24). */
export function top3(nets: [string, number][], totalBuy: number): [number | null, string[], string[]] {
  const buyers = topOf(nets), sellers = topOf(nets.map(([c, v]) => [c, -v] as [string, number])).map(([c, v]) => [c, -v] as [string, number]);
  const sum = buyers.reduce((s, x) => s + x[1], 0) + sellers.reduce((s, x) => s + x[1], 0);
  return [ratio(sum, totalBuy), buyers.map(x => x[0]), sellers.map(x => x[0])];
}
export function ratio(a: number | null, b: number | null, scale = 100, digits = 4): number | null {
  return a === null || b === null || !b ? null : pyRound(a / b * scale, digits);
}
/** (k, cr3): brokers with a positive net and the top 3's share of their net (0-1; null without any). */
export function concentration(nets: [string, number][]): [number, number | null] {
  const pos = nets.map(x => x[1]).filter(v => v > 0).sort((x, y) => y - x);
  if (!pos.length) return [0, null];
  const top = pos.slice(0, TOP_N).reduce((s, v) => s + v, 0), all = pos.reduce((s, v) => s + v, 0);
  return [pos.length, pyRound(top / all, 6)];
}
export function instRetail(nets: [string, number][], cls: Map<string, string | null>, totalBuy: number): number | null {
  let inst = 0, ret = 0;
  for (const [c, v] of nets) { const k = cls.get(c); if (k === INST) inst += v; else if (k === RETAIL) ret += v }
  return ratio(inst - ret, totalBuy);
}
export function instTop(nets: [string, number][], cls: Map<string, string | null>): [string | null, number | null] {
  const pos = topOf(nets.filter(([c]) => cls.get(c) === INST), Infinity);
  if (!pos.length) return [null, null];
  return [pos[0][0], pyRound(pos[0][1] / pos.reduce((s, x) => s + x[1], 0) * 100, 4)];
}
/** f3 of a group's trades over the stock's whole buy (leaderboard.py of_investor): null, never 0, when none of its brokers
    traded on net (nobody balanced anything) */
export function groupTop3(nets: [string, number][], totalBuy: number): [number | null, string[], string[]] {
  const own = nets.filter(x => x[1] !== 0);
  return own.length ? top3(own, totalBuy) : [null, [], []];
}
/** f6 of a group's trades: null when no broker of the two classes traded on net */
export function groupInstRetail(nets: [string, number][], cls: Map<string, string | null>, totalBuy: number): number | null {
  return nets.some(([c, v]) => v !== 0 && (cls.get(c) === INST || cls.get(c) === RETAIL)) ? instRetail(nets, cls, totalBuy) : null;
}
/** (z, percentile, comparators) of the newest 5-session sum against the non-null sums of the previous 252 (a sum with a
    null is skipped), at least 60; z with the sample SD (null when 0), the percentile = share strictly below x 100. */
export function zscore(series: (number | null)[], window = Z_WINDOW, base = Z_BASE, minimum = Z_MIN): [number | null, number | null, number] {
  const sums: (number | null)[] = series.map((_, j) => {
    if (j < window - 1) return null;
    let s = 0;
    for (let q = j - window + 1; q <= j; q++) { const v = series[q]; if (v === null) return null; s += v }
    return s;
  });
  const now = sums.length ? sums[sums.length - 1] : null;
  if (now === null) return [null, null, 0];
  const past = sums.slice(Math.max(0, sums.length - 1 - base), -1).filter((s): s is number => s !== null);
  if (past.length < minimum) return [null, null, past.length];
  const mean = past.reduce((a, b) => a + b, 0) / past.length;
  const sd = Math.sqrt(past.reduce((a, b) => a + (b - mean) ** 2, 0) / (past.length - 1));
  return [sd > 0 ? pyRound((now - mean) / sd, 4) : null, pyRound(100 * past.filter(s => s < now).length / past.length, 2), past.length];
}

/* ---- requests -------------------------------------------------------------------------------------------------------- */
/** 400 invalid_request naming the field; `say`, for a refusal the person can cause from the page, is its sentence for
    the person (answers.ts: plain words, no internal name) */
const invalid = (field: string, problem: string, say?: string) =>
  refusal(400, 'invalid_request', 'Check the listed fields.', { fields: [{ field, problem }], ...(say ? { say } : {}) });
function object(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid('', 'the body is a JSON object');
  return raw as Record<string, unknown>;
}
/** `sides`: a mixed group's investor types per chosen broker (UD162); absent: every broker of the group takes `inv` */
export interface GroupAsk { key: string; inv: 'f' | 'd' | 'all' | 'mix'; brk: 'all' | 'sel'; codes: string[]; cls: string; sides?: Map<string, 'f' | 'd' | 'all'> }
const sideOf = (s: Set<string>): 'f' | 'd' | 'all' => (s.size === 2 ? 'all' : s.has('F') ? 'f' : 'd');
/** A mixed group (UD162) checked and made canonical: the broker-sides sorted and once; when every chosen broker has the
    same investor types it is the plain key of that type ("mix|sel||AKFKZF|all" is "f|sel||AKKZ|all"), so one group has
    one key and one cached answer. */
function mixGroup(joined: string, field: string): GroupAsk {
  const by = new Map<string, Set<string>>();
  for (const x of joined.match(/.{3}/g) ?? []) (by.get(x.slice(0, 2)) ?? by.set(x.slice(0, 2), new Set()).get(x.slice(0, 2)) as Set<string>).add(x[2]);
  const codes = [...by.keys()].sort();
  if (codes.length > MAX_CODES) throw invalid(field, `at most ${MAX_CODES} chosen brokers`);
  const kinds = new Set(codes.map(c => sideOf(by.get(c) as Set<string>)));
  if (kinds.size === 1) { const inv = [...kinds][0]; return { key: `${inv}|sel||${codes.join('')}|all`, inv, brk: 'sel', codes, cls: 'all' } }
  return { key: `mix|sel||${codes.map(c => [...(by.get(c) as Set<string>)].sort().map(s => c + s).join('')).join('')}|all`, inv: 'mix', brk: 'sel', codes, cls: 'all',
    sides: new Map(codes.map(c => [c, sideOf(by.get(c) as Set<string>)])) };
}
/** A group key (CONTRACT 5.1) checked and made canonical (the codes sorted and once). */
export function parseGroup(raw: unknown, field = 'group'): GroupAsk {
  const mx = typeof raw === 'string' ? GROUP_MIX.exec(raw) : null;
  if (mx) return mixGroup(mx[1], field);
  const m = typeof raw === 'string' ? GROUP.exec(raw) : null;
  if (!m) throw invalid(field, 'a group key "<inv>|<brk>||<codes>|<cls>": inv f, d or all; brk all or sel; codes the chosen brokers (2 characters each, joined) when brk is sel; cls all, inst, ret, mixed or niche. Example: "f|sel||AKKZ|all". Chosen brokers each with its own investor types: "mix|sel||BKFDXD|all" (each broker code followed by D or F)');
  const [, inv, brk, joined, cls] = m;
  const codes = [...new Set(joined.match(/.{2}/g) ?? [])].sort();
  if (brk === 'sel' && !codes.length) throw invalid(field, 'brk sel names at least one broker code');
  if (brk === 'sel' && codes.length > MAX_CODES) throw invalid(field, `at most ${MAX_CODES} chosen brokers`);
  if (brk === 'sel' && cls !== 'all') throw invalid(field, 'chosen brokers take cls all (a class and chosen brokers are not combined)');
  if (brk === 'all' && codes.length) throw invalid(field, 'brk all takes no codes');
  if (inv === 'all' && brk === 'all' && cls === 'all') throw invalid(field, 'all investors through all brokers nets to zero in every stock: pick an investor type, chosen brokers or a class');
  return { key: `${inv}|${brk}||${codes.join('')}|${cls}`, inv: inv as GroupAsk['inv'], brk: brk as GroupAsk['brk'], codes, cls };
}
/** a group request: `daily` false leaves every stock's daily net out of the answer; absent or true: the whole answer */
export interface GroupRequest extends GroupAsk { daily: boolean }
export function groupAsk(raw: unknown): GroupRequest {
  const o = object(raw);
  const extra = Object.keys(o).filter(k => k !== 'group' && k !== 'daily');
  if (extra.length) throw invalid(extra[0], 'not a field of this request (it takes group and daily)');
  if (o.daily !== undefined && typeof o.daily !== 'boolean') throw invalid('daily', 'true or false: whether the answer carries every stock\'s daily net (absent: true)');
  return { ...parseGroup(o.group), daily: o.daily !== false };
}
/** the key an answer is kept, joined and logged under: an answer without the daily nets is another answer */
export const answerKey = (ask: GroupAsk | GroupRequest | LbCustomAsk): string => ('daily' in ask && !ask.daily ? `${ask.key} short` : ask.key);
export interface LbCustomAsk { from: string; to: string; group: GroupAsk | null; key: string }
export function lbCustomAsk(raw: unknown): LbCustomAsk {
  const o = object(raw);
  const extra = Object.keys(o).filter(k => !['from', 'to', 'group'].includes(k));
  if (extra.length) throw invalid(extra[0], 'not a field of this request (it takes from, to and group)');
  if (!isIso(o.from)) throw invalid('from', 'a date YYYY-MM-DD');
  if (!isIso(o.to)) throw invalid('to', 'a date YYYY-MM-DD');
  if ((o.from as string) > (o.to as string)) throw invalid('from', 'on or before to');
  const group = o.group === undefined || o.group === null ? null : parseGroup(o.group);
  return { from: o.from as string, to: o.to as string, group, key: `${o.from} ${o.to} ${group?.key ?? '-'}` };
}

/* ---- the figures ------------------------------------------------------------------------------------------------------- */
/** The group's sides (side id -> 1); 400 for a chosen code no broker table holds. */
export function sideMask(snap: LbSnap, ask: GroupAsk): Uint8Array {
  const reg = snap.reg, known = new Set([...snap.meta.codes, ...reg.codes]);
  const unknown = ask.codes.filter(c => !known.has(c));
  if (unknown.length) throw invalid('group', `unknown broker code(s) ${unknown.join(', ')}: leaderboard-day brokers.code lists every broker`,
    `Unknown broker code${unknown.length > 1 ? 's' : ''} ${unknown.join(', ')}. Pick brokers from the broker list.`);
  const chosen = new Set(ask.codes), mask = new Uint8Array(reg.codes.length * 2);
  reg.codes.forEach((code, id) => {
    if (ask.brk === 'sel' && !chosen.has(code)) return;
    if (ask.cls !== 'all' && snap.meta.cls.get(code) !== ask.cls) return;
    const inv = ask.sides?.get(code) ?? ask.inv;        // a mixed group: the broker's own types (UD162)
    if (inv !== 'd') mask[id * 2 + 1] = 1;
    if (inv !== 'f') mask[id * 2] = 1;
  });
  return mask;
}
/** the newest w dates' sum of stock j, null without a row in them; `from`: the first date `vals` holds */
const sumLast = (vals: Float64Array, has: Uint8Array, j: number, S: number, N: number, w: number, from = 0): number | null => {
  let s = 0, any = false;
  for (let k = Math.max(0, N - w); k < N; k++) if (has[k * S + j]) { s += vals[(k - from) * S + j]; any = true }
  return any ? s : null;
};
const int = (v: number | null) => (v === null ? null : pyRound(v, 0));

/** f3 and f5 of a group ("Follow toolbar", the user 2026-12-26): per stock the group's net per broker over the newest 1, 5,
    10 and 20 broker dates, then the rules of every investor on those nets. Only the group's own rows of the newest 20
    dates are walked, once (about 1/16 of the walk of the answer itself), so the answer that f1, f2 and f4 already ask for
    carries them and no request is added. Returns what writes stock j's columns. */
function groupBrokers(snap: LbSnap, sides: number[]): (j: number, total: (n: number) => number | null, cols: Record<string, unknown[]>) => void {
  const N = snap.days.length, S = snap.meta.stocks.length, codes = snap.reg.codes;
  // by code, so equal nets rank by code as topOf ranks them
  const ids = [...new Set(sides.map(sd => sd >> 1))].sort((a, b) => byCode(codes[a], codes[b])), at = new Int32Array(codes.length).fill(-1), G = ids.length;
  ids.forEach((id, g) => { at[id] = g });
  const windows = [...new Set([...TOP3_WINDOWS, ...CONC_WINDOWS].map(x => x[0]))].sort((a, b) => a - b);
  const net = new Float64Array(G * S), kept = new Map<number, Float64Array>(), last = windows[windows.length - 1];
  for (let back = 1; back <= last; back++) {
    const k = N - back;
    if (k >= 0) {
      const day = snap.days[k], jOf = snap.jOf[k];
      for (const sd of sides) {
        if (sd + 1 >= day.start.length) continue;
        const g = at[sd >> 1];
        for (let q = day.start[sd]; q < day.start[sd + 1]; q++) {
          const r = day.order[q], j = jOf[day.rowP[r]];
          if (j >= 0) net[j * G + g] += bvAt(day, r) - svAt(day, r);
        }
      }
    }
    if (windows.includes(back)) kept.set(back, back === last ? net : net.slice());
  }
  /* one pass over the group's brokers per stock and window: the 3 largest buyers and sellers, how many bought and how much.
     The rules of topOf, top3 and concentration without a list or a sort per stock (844 stocks x 4 windows an answer); the
     tests compare every figure with those functions */
  const top = { b: [-1, -1, -1], s: [-1, -1, -1], n: 0, sum: 0, cr: 0, score: 0, any: false };
  const put3 = (list: number[], a: Float64Array, base: number, g: number, v: number, sign: number) => {
    let i = 2;
    if (list[2] >= 0 && a[base + list[2]] * sign >= v) return;
    while (i > 0 && (list[i - 1] < 0 || a[base + list[i - 1]] * sign < v)) { list[i] = list[i - 1]; i-- }
    list[i] = g;
  };
  const scan = (a: Float64Array, base: number) => {
    top.b.fill(-1); top.s.fill(-1); top.n = 0; top.sum = 0; top.any = false;
    for (let g = 0; g < G; g++) {
      const v = a[base + g];
      if (v > 0) { top.n++; top.sum += v; put3(top.b, a, base, g, v, 1) } else if (v < 0) put3(top.s, a, base, g, -v, -1); else continue;
      top.any = true;
    }
    let b = 0, s = 0;
    for (let i = 0; i < TOP_N; i++) { if (top.b[i] >= 0) b += a[base + top.b[i]]; if (top.s[i] >= 0) s += a[base + top.s[i]] }
    top.cr = b; top.score = b + s;
  };
  const names = (list: number[]) => { const out: string[] = []; for (const g of list) if (g >= 0) out.push(codes[ids[g]]); return out };
  const T3 = new Map(TOP3_WINDOWS), CN = new Map(CONC_WINDOWS);
  return (j, total, cols) => {
    const put = (c: string, v: unknown) => (cols[c] ??= []).push(v);
    for (const n of windows) {
      const t = total(n), t3 = T3.get(n), cn = CN.get(n);
      if (t !== null) scan(kept.get(n) as Float64Array, j * G);
      if (t3) {
        const has = t !== null && top.any;
        put(`top3_score_${t3}`, has ? ratio(top.score, t) : null); put(`top3_buyers_${t3}`, has ? names(top.b) : []); put(`top3_sellers_${t3}`, has ? names(top.s) : []);
      }
      if (cn) { put(`k_${cn}`, t === null ? null : top.n); put(`cr3_${cn}`, t === null || !top.n ? null : pyRound(top.cr / top.sum, 6)) }
    }
  };
}

/** POST /v1/leaderboard/group's answer (CONTRACT 5.1). The group's rows are read by side (LbDayRec bySide): only the
    sides of the group, each row added to its stock (or to the market alone, for a ticker of the universe the day file
    holds outside stocks.t). Whole-rupiah sums, so the order of the additions changes no figure. `daily` false: the daily
    nets are still summed (the z-score reads them) and not written. */
export function groupAnswer(snap: LbSnap, ask: GroupAsk & { daily?: boolean }): Record<string, unknown> {
  const whole = ask.daily !== false;
  const mask = sideMask(snap, ask), N = snap.days.length, S = snap.meta.stocks.length, has = snap.has, tv = snap.tv;
  const sides: number[] = [];
  for (let sd = 0; sd < mask.length; sd++) if (mask[sd]) sides.push(sd);
  /* the gross per stock is read over GROSS_DAYS at most (b1, s1, b5, s5), so only those dates keep it: 2.2 MB fewer per
     answer at 844 stocks and 312 dates than a gross of every date, and a third of the writes of the walk below */
  const net = new Float64Array(N * S), g0 = Math.max(0, N - GROSS_DAYS), buy = new Float64Array((N - g0) * S), sell = new Float64Array((N - g0) * S);
  const market = { net: [] as (number | null)[], buy: [] as (number | null)[], sell: [] as (number | null)[], turnover: [] as (number | null)[], share: [] as (number | null)[] };
  for (let k = 0; k < N; k++) {
    const day = snap.days[k], jOf = snap.jOf[k], base = k * S, gross = k >= g0, gb = (k - g0) * S;
    let n = 0, b = 0, s = 0, t = snap.restTv[k];
    for (const sd of sides) {
      if (sd + 1 >= day.start.length) continue;
      for (let q = day.start[sd]; q < day.start[sd + 1]; q++) {
        const r = day.order[q], j = jOf[day.rowP[r]], bv = bvAt(day, r), sv = svAt(day, r);
        if (j === OUT) continue;
        n += bv - sv; b += bv; s += sv;                    // the market: every stock of the universe (REST too)
        if (j < 0) continue;
        net[base + j] += bv - sv;
        if (gross) { buy[gb + j] += bv; sell[gb + j] += sv }
      }
    }
    for (let j = 0; j < S; j++) t += tv[base + j];
    market.net.push(int(n)); market.buy.push(int(b)); market.sell.push(int(s)); market.turnover.push(int(t));
    market.share.push(ratio(b + s, 2 * t));
  }
  const cols: Record<string, unknown[]> = { t: [], n1: [], n5: [], n20: [], b1: [], s1: [], b5: [], s5: [], nv5: [], nv20: [], z5: [], pctl5: [], z5_n: [] };
  const brokersOf = groupBrokers(snap, sides);
  const daily: Record<string, (number | null)[]> = {};
  for (let j = 0; j < S; j++) {
    let any = false;
    for (let k = 0; k < N && !any; k++) any = has[k * S + j] === 1;
    if (!any) continue;
    const t = snap.meta.stocks[j];
    const w = (v: Float64Array, n: number) => sumLast(v, has, j, S, N, n, v === buy || v === sell ? g0 : 0);
    const n5 = w(net, 5), n20 = w(net, 20);
    // the daily series and its published form in one pass (a whole-rupiah sum is its own rounding)
    const series: (number | null)[] = new Array(N), out: (number | null)[] = whole ? new Array(N) : [];
    for (let k = 0; k < N; k++) {
      const v = has[k * S + j] ? net[k * S + j] : null;
      series[k] = v;
      if (whole) out[k] = v === null || Number.isInteger(v) ? v : int(v);
    }
    const [z, p, zn] = zscore(series);
    cols.t.push(t); cols.n1.push(int(w(net, 1))); cols.n5.push(int(n5)); cols.n20.push(int(n20));
    cols.b1.push(int(w(buy, 1))); cols.s1.push(int(w(sell, 1))); cols.b5.push(int(w(buy, 5))); cols.s5.push(int(w(sell, 5)));
    cols.nv5.push(ratio(n5, w(tv, 5))); cols.nv20.push(ratio(n20, w(tv, 20)));
    cols.z5.push(z); cols.pctl5.push(p); cols.z5_n.push(zn);
    brokersOf(j, n => w(tv, n), cols);
    if (whole) daily[t] = out;
  }
  const brokers = snap.reg.codes.filter((_, id) => mask[id * 2] || mask[id * 2 + 1]).sort();
  return { as_of: snap.meta.broker_date, group: ask.key, dates: snap.dates, brokers, market, stocks: cols, ...(whole ? { daily: { fnet: daily } } : {}) };
}

/** The sessions [a, b] of a Custom range; 400 outside the days held or without a session. */
export function lbRange(snap: LbSnap, from: string, to: string): [number, number] {
  const D = snap.dates;
  if (!D.length) throw refusal(503, 'leaderboard_not_ready', 'The worker holds no broker day yet. Fix: try again in 5 s.', { retry_after_s: 5 }, { 'retry-after': '5' });
  if (from < D[0]) throw invalid('from', `on or after ${D[0]}, the first of the ${D.length} broker dates the worker holds (the newest ${snap.meta.history}, leaderboard-day's history)`,
    `The range starts before ${D[0]}, the oldest broker date the Leaderboard holds. Pick a start on or after ${D[0]}.`);
  if (to > D[D.length - 1]) throw invalid('to', `on or before ${D[D.length - 1]}, the newest broker date (every Leaderboard figure is as of it)`,
    `The range ends after ${D[D.length - 1]}, the newest broker date. Pick an end on or before ${D[D.length - 1]}.`);
  const a = D.findIndex(d => d >= from);
  let b = D.length - 1;
  while (b >= 0 && D[b] > to) b--;
  if (a < 0 || b < a) throw invalid('from', `a range with at least one broker date (${from} to ${to} holds none)`,
    `The range ${from} to ${to} holds no broker date. Pick a range with at least one session.`);
  return [a, b];
}
/** POST /v1/leaderboard/custom's answer (CONTRACT 5.2): every stock with a Regular row in the range. */
export function customAnswer(snap: LbSnap, ask: LbCustomAsk): Record<string, unknown> {
  const [a, b] = lbRange(snap, ask.from, ask.to);
  const mask = ask.group ? sideMask(snap, ask.group) : null, reg = snap.reg, cls = snap.meta.cls;
  const nets = new Float64Array(reg.codes.length), own = new Float64Array(mask ? reg.codes.length : 0), seen = new Uint8Array(reg.codes.length), rows: unknown[][] = [];
  for (let j = 0; j < snap.meta.stocks.length; j++) {
    const touched: number[] = [];
    let any = false, total = 0, fb = 0, fs = 0, db = 0, ds = 0, gb = 0, gs = 0;
    for (let k = a; k <= b; k++) {
      const p = snap.pos[k][j];
      if (p < 0) continue;
      any = true;
      const day = snap.days[k];
      for (let r = day.off[p]; r < day.off[p + 1]; r++) {
        const side = day.side[r], id = side >> 1, bv = bvAt(day, r), sv = svAt(day, r);
        if (!seen[id]) { seen[id] = 1; touched.push(id) }
        nets[id] += bv - sv; total += bv;
        if (side & 1) { fb += bv; fs += sv } else { db += bv; ds += sv }
        if (mask && mask[side]) { gb += bv; gs += sv; own[id] += bv - sv }
      }
    }
    if (!any) continue;
    const list: [string, number][] = touched.map(id => [reg.codes[id], nets[id]]);
    const mine: [string, number][] = mask ? touched.filter(id => own[id] !== 0).map(id => [reg.codes[id], own[id]]) : [];
    for (const id of touched) { nets[id] = 0; seen[id] = 0; if (mask) own[id] = 0 }
    const [score, buyers, sellers] = top3(list, total);
    const [k, cr3] = concentration(list);
    const [instB, instS] = instTop(list, cls);
    const row: unknown[] = [snap.meta.stocks[j], int(total), int(fb), int(fs), int(db), int(ds), int(fb - fs), score, buyers, sellers, k, cr3,
      instRetail(list, cls, total), instB, instS];
    if (mask) row.push(int(gb), int(gs), int(gb - gs), ...groupTop3(mine, total), ...concentration(mine), groupInstRetail(mine, cls, total), ...instTop(mine, cls));
    rows.push(row);
  }
  return { as_of: snap.meta.broker_date, from: snap.dates[a], to: snap.dates[b], sessions: b - a + 1, group: ask.group?.key ?? null,
    columns: [...CUSTOM_COLUMNS, ...(mask ? GROUP_COLUMNS : [])], rows };
}

/* ---- the refresh ---------------------------------------------------------------------------------------------------- */
export type LbReader = (files: (Granted & { name: string })[]) => Promise<LbRaw[]>;
export const inlineLb = (client: TerminalClient): LbReader => files => Promise.all(files.map(async f => {
  const { doc } = await client.file({ url: f.url, sha256: f.sha256, bytes: f.bytes }, `The ${f.name} broker file`, f.name);
  return lbRaw(decodeBrokerDay(doc, f.name, f.sha256));
}));
/** Broker day files read in a thread of its own (lb-thread.ts) under heapMb, each day transferred as it is read. */
export function lbInThread(options: Record<string, unknown>, heapMb: number): LbReader {
  return files => new Promise((resolve, reject) => {
    const w = new Thread(new URL('./lb-thread.ts', import.meta.url), { workerData: { files: files.map(f => ({ name: f.name, url: f.url, sha256: f.sha256, bytes: f.bytes })), options },
      resourceLimits: { maxOldGenerationSizeMb: heapMb } });
    const out: LbRaw[] = [];
    let settled = false;
    const fail = (e: Error) => { if (!settled) { settled = true; reject(e) } void w.terminate() };
    w.on('message', (m: { type: string; raw?: LbRaw; error?: { code: string | null; message: string; field: string | null } }) => {
      if (m.type === 'day') out.push(m.raw as LbRaw);
      else if (m.type === 'done') { settled = true; resolve(out); void w.terminate() }
      else if (m.type === 'error') {
        const er = m.error as NonNullable<typeof m.error>;
        fail(er.code && /^DATA_/.test(er.code) ? new DataError(er.code as 'DATA_INTEGRITY', er.message, er.field ?? undefined) : new Error(er.message));
      }
    });
    w.once('error', e => fail(new DataError('DATA_UNAVAILABLE', `The Leaderboard's broker day files could not be read (the reading thread stopped: ${(e as { code?: string }).code ?? (e as Error).name}).`, 'broker_days')));
    w.once('exit', code => fail(new DataError('DATA_UNAVAILABLE', `The Leaderboard's reading thread ended (${code}) before it answered.`, 'broker_days')));
  });
}

/** idle (UD203): nothing held, no request asked for it lately; the next request loads it */
export type LbPhase = 'idle' | 'loading' | 'refreshing' | 'ready' | 'failed_keeping_previous' | 'failed' | 'not_published';
export interface LbRefreshOptions {
  api: TerminalApi; read: LbReader; reg: BrokerRegistry; maxFileBytes: number; onSnapshot?(s: LbSnap, before: LbSnap | null): void;
  /** UD207: whether a file is in the disk cache by sha256 (BROKER_PNL_CACHE_DIR): such a day is read without a grant */
  has?(sha256: string): Promise<boolean>;
  /** UD203 (demand.ts): when the Leaderboard is asked for (absent: loaded at start, polled all day, never let go) */
  demand?: Demand;
}
/** One publication -> the Leaderboard snapshot: leaderboard-day (GET/POST /leaderboard) and the broker day files of the
    newest `history` broker dates up to its broker date, a day carried from the held snapshot when its sha256 is the same;
    all or nothing (a failure keeps the previous snapshot). UD203: with BROKER_PNL_IDLE_POLL_S above 0 it loads on the
    first request that names the Leaderboard, polls only while requests come and lets its days go after
    BROKER_PNL_IDLE_DROP_S without one (publication.ts Refresher, the same rule; logs leaderboard_poll_paused,
    leaderboard_poll_resumed, leaderboard_released). */
export class LbRefresher {
  private o: LbRefreshOptions; private running = false; private timer: NodeJS.Timeout | null = null; private failedFor: string | null = null;
  private retryAt = 0; private failures = 0; private paused = false;
  held: LbSnap | null = null; phase: LbPhase; lastError: { code: string | null; message: string } | null = null;
  readonly demand: Demand;
  constructor(o: LbRefreshOptions) { this.o = o; this.demand = o.demand ?? new Demand(0, 0); this.phase = this.demand.lazy ? 'idle' : 'loading' }
  start(): void { if (!this.demand.lazy) void this.tick(); this.timer = setInterval(() => this.poll(), POLL_MS); this.timer.unref?.() }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null }
  /** UD203: a request names the Leaderboard: a part idle or never loaded polls (and so loads) at once */
  touch(): void {
    const was = this.demand.touch();
    if (was && this.paused) { this.paused = false; log('info', 'leaderboard_poll_resumed', {}) }
    if (was || !this.held) void this.tick();
  }
  poll(): void {
    if (this.demand.expired() && this.held && !this.running) { this.release(); return }
    if (this.demand.active()) { void this.tick(); return }
    if (!this.paused && this.demand.lastUsed) { this.paused = true; log('info', 'leaderboard_poll_paused', { idle_s: this.demand.idleFor() }) }
  }
  /** UD203: the Leaderboard's days let go; the next request loads them again */
  release(): void {
    const h = this.held;
    if (!h || this.running) return;
    this.held = null; this.phase = 'idle';
    log('info', 'leaderboard_released', { sid: h.sid, idle_s: this.demand.idleFor(), bytes: lbSnapshotBytes(h), rss: process.memoryUsage().rss });
  }
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    if (!this.held && this.phase === 'idle') this.phase = 'loading';
    try { await this.refresh() } catch (e) { log('error', 'leaderboard_refresh_crashed', errorFields(e, true)) } finally { this.running = false }
  }
  private async refresh(): Promise<void> {
    let st: State;
    try { st = await this.o.api.state() } catch (e) { log('warn', 'leaderboard_state_unavailable', errorFields(e)); return }
    const held = this.held;
    if (held && st.finished_at === held.finished_at) return;
    if (this.failedFor === st.finished_at && Date.now() < this.retryAt) return;
    const t0 = performance.now();
    if (held) this.phase = 'refreshing';
    try {
      // a terminal-api that does not serve the family yet (404, or 403 before PAGE_FILE_SERVICES names it) is "not
      // published", as an empty index is: the Broker P&L routes are not disturbed and nothing is retried in a loop
      let files: Record<string, IndexEntry> = {};
      try { files = (await this.o.api.pageIndex(LB_FAMILY)).files }
      catch (e) { if (!(e instanceof DataError && [403, 404].includes((e.details as { status?: number } | undefined)?.status ?? 0))) throw e }
      const entry = files[LB_DAY];
      if (!entry) {
        if (!held) this.phase = 'not_published';
        this.lastError = null;
        log('info', 'leaderboard_not_published', { published_at: st.finished_at });
        return;
      }
      this.cap(LB_DAY, entry);
      let meta: LbMeta;
      if (held && held.metaSha === entry.sha256) meta = held.meta;
      else {
        const g = await this.o.api.grant(LB_FAMILY, [LB_DAY], n => (n === LB_DAY ? entry : undefined));
        meta = parseLbDay(await this.o.api.readJson(g.get(LB_DAY) as Granted, 'The leaderboard-day file'));
      }
      const days = brokerDays(st.xsection);
      const window = [...days.keys()].filter(d => d <= meta.broker_date).sort().slice(-meta.history);
      if (window[window.length - 1] !== meta.broker_date)
        throw new DataError('DATA_UNAVAILABLE', `The publication of ${st.finished_at} indexes no broker day file of the broker date ${meta.broker_date}; the publisher writes it with leaderboard-day.`, 'broker_days');
      for (const d of window) this.cap(`broker-${d}`, days.get(d) as IndexEntry);
      const sid = crypto.createHash('sha256').update([entry.sha256, ...window.map(d => `${d}:${(days.get(d) as IndexEntry).sha256}`)].join('\n')).digest('hex').slice(0, 16);
      if (held && held.sid === sid) { held.finished_at = st.finished_at; this.ok(); return }
      const mine = new Map((held?.days ?? []).map(r => [r.date, r]));
      const keep = new Map<string, LbDayRec>(), toRead: (IndexEntry & { name: string })[] = [];
      for (const d of window) {
        const e = days.get(d) as IndexEntry & { name: string }, r = mine.get(d);
        if (r && r.sha256 === e.sha256) keep.set(d, r); else toRead.push(e);
      }
      let fromDisk = 0;
      if (toRead.length) {
        const want = new Map(toRead.map(f => [f.name, f]));
        const onDisk = new Set<string>();
        if (this.o.has) for (const f of toRead) if (await this.o.has(f.sha256)) onDisk.add(f.name);
        const readWith = async (skip: Set<string>) => {
          const ask = toRead.filter(f => !skip.has(f.name)).map(f => f.name);
          const urls = ask.length ? await this.o.api.grant('xsection', ask, n => want.get(n)) : new Map<string, Granted>();
          return this.o.read(toRead.map(f => skip.has(f.name) ? { name: f.name, url: '', sha256: f.sha256, bytes: f.bytes } : { ...(urls.get(f.name) as Granted), name: f.name }));
        };
        let raws;
        try { raws = await readWith(onDisk); fromDisk = onDisk.size }
        catch (e) { if (!onDisk.size) throw e; raws = await readWith(new Set()) }   // a disk copy failed its check: grant all
        for (const raw of raws) keep.set(raw.date, lbDayFromRaw(raw, this.o.reg));
      }
      const snap = lbSnapshot({ sid, finished_at: st.finished_at, meta, metaSha: entry.sha256, days: window.map(d => keep.get(d) as LbDayRec), reg: this.o.reg });
      this.held = snap;
      this.o.onSnapshot?.(snap, held);
      this.ok();
      // UD203 cara 4: the days held as 48-bit whole numbers and those kept as floats (a value not whole, or of Rp 281 T)
      const compact = snap.days.filter(d => d.bv === null).length;
      log('info', 'leaderboard_refresh', { published_at: st.finished_at, sid, as_of: meta.broker_date, days: window.length, days_read: toRead.length, days_from_disk: fromDisk,
        days_compact: compact, days_float: snap.days.length - compact, tickers: TICKERS.size, bytes: lbSnapshotBytes(snap), ms: Math.round(performance.now() - t0), rss: process.memoryUsage().rss });
    } catch (e) {
      if (this.failedFor === st.finished_at) this.failures++; else { this.failedFor = st.finished_at; this.failures = 1 }
      this.retryAt = Date.now() + POLL_MS * 2 ** Math.min(this.failures - 1, 4);
      this.phase = this.held ? 'failed_keeping_previous' : 'failed';
      const x = e as { code?: string; message?: string };
      this.lastError = { code: typeof x?.code === 'string' ? x.code : null, message: typeof x?.message === 'string' ? x.message : String(e) };
      log('error', 'leaderboard_refresh_failed', { ...errorFields(e, !(e instanceof DataError)), keeping_previous: !!this.held, ms: Math.round(performance.now() - t0) });
    }
  }
  private cap(name: string, e: IndexEntry): void {
    if (e.bytes > this.o.maxFileBytes)
      throw new DataError('DATA_INTEGRITY', `The ${name} file has ${e.bytes} bytes; BROKER_PNL_MAX_FILE_BYTES allows ${this.o.maxFileBytes}.`, name);
  }
  private ok(): void { this.phase = 'ready'; this.failedFor = null; this.failures = 0; this.lastError = null }
}
