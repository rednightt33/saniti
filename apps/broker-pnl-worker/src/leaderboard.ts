/* EXEC-LEADERBOARD (the user's decisions of 2026-12-07, recommendations 6 and 7: "grup Chosen dan kelas broker dihitung di
   broker-pnl-worker", "jendela Custom dihitung tepat oleh worker"): the Leaderboard page's on-demand figures, from the
   published broker day files held in memory, never PostgreSQL. verification/leaderboard/CONTRACT.md section 5 is the API;
   LEADERBOARD_FORMULAS.md explains every figure.

   Inputs: leaderboard-day (apps/terminal-publisher/leaderboard.py: the broker date, the stocks, every broker's class) and
   the broker day files `broker-YYYY-MM-DD` of the newest WINDOW broker dates up to that broker date, Regular board only,
   kept as typed arrays (per stock its rows: broker-side, buy value, sell value; about 0.38 MB a day on dev).

   POST /v1/leaderboard/group   {group: "<inv>|<brk>||<codes>|<cls>"} -> a broker group's net per session (market and per
                                stock), its 1/5/20-session nets and gross, its Net / value, its 5-session z-score and
                                percentile, and every stock's daily net (CONTRACT 5.1)
   POST /v1/leaderboard/custom  {from, to, group?} -> f2, f3, f5 and f6 over a range of broker dates, summed per broker
                                over the range (CONTRACT 5.2)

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
import { BrokerRegistry, TICKER, isIso } from './data.ts';
import { refusal } from './answers.ts';
import { pyRound } from './round.ts';
import { brokerDays } from './publication.ts';

export const LB_FAMILY = 'leaderboard';
export const LB_DAY = 'leaderboard-day';
export const LB_SCHEMA = 1;
export const WINDOW = 300;                         // broker dates held: the daily series and every Custom range
export const Z_WINDOW = 5, Z_BASE = 252, Z_MIN = 60;   // calculation-spec, decision 8
export const MAX_CODES = 40;                       // chosen brokers in one group
export const TOP_N = 3;
export const LB_CACHE = 8;                         // answers kept per kind (a group answer is about 3 MB of JSON)
const CLASSES = ['inst', 'ret', 'mixed', 'niche'];
const INST = 'inst', RETAIL = 'ret';
const REGULAR = 0, FOREIGN = 1;                    // broker.ts BOARDS[0], INVESTOR_TYPES[1]
const POLL_MS = 60_000;
export const GROUP = /^(f|d|all)\|(all|sel)\|\|((?:[A-Z0-9]{2})*)\|(all|inst|ret|mixed|niche)$/;
export const CUSTOM_COLUMNS = ['t', 'value', 'fbuy', 'fsell', 'dbuy', 'dsell', 'fnet', 'top3_score', 'top3_buyers', 'top3_sellers',
  'k', 'cr3', 'inst_retail', 'inst_top_broker', 'inst_top_share'];
export const GROUP_COLUMNS = ['gbuy', 'gsell', 'gnet'];

/* ---- leaderboard-day ---------------------------------------------------------------------------------------------- */
export interface LbMeta { broker_date: string; stocks: string[]; codes: string[]; cls: Map<string, string | null> }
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
  const b = d.brokers;
  if (!b || !Array.isArray(b.code) || !Array.isArray(b.cls) || b.code.length !== b.cls.length
      || !b.code.every((c: unknown) => typeof c === 'string' && /^[A-Z0-9]{2}$/.test(c))
      || !b.cls.every((c: unknown) => c === null || CLASSES.includes(c as string)))
    throw fail(`has no brokers {code, cls} of one length with classes ${CLASSES.join(', ')} or null`);
  return { broker_date: d.broker_date, stocks: [...t], codes: [...b.code], cls: new Map(b.code.map((c: string, k: number) => [c, b.cls[k]])) };
}

/* ---- one broker day, Regular rows ------------------------------------------------------------------------------- */
/** A broker day's Regular rows before the process's broker table (a thread makes it): per ticker its rows, each with the
    file's broker index b, inv 1 for a foreign client, buy and sell value. */
export interface LbRaw { name: string; date: string; sha256: string; tickers: string[]; brokers: string[]; off: Int32Array; b: Uint16Array; inv: Uint8Array; bv: Float64Array; sv: Float64Array }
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
  return { name: day.name, date: day.date, sha256: day.sha256, tickers: day.tickers, brokers: day.brokers, off, b, inv, bv, sv };
}
export const lbBuffers = (r: LbRaw): ArrayBuffer[] => [r.off, r.b, r.inv, r.bv, r.sv].map(a => a.buffer as ArrayBuffer);
/** A day kept: side id = broker id x 2 + (1 for a foreign client) on the process's broker table. */
export interface LbDayRec { name: string; date: string; sha256: string; tickers: string[]; at: Map<string, number>; off: Int32Array; side: Uint16Array; bv: Float64Array; sv: Float64Array; bytes: number }
export function lbDayFromRaw(r: LbRaw, reg: BrokerRegistry): LbDayRec {
  const ids = r.brokers.map(c => reg.id(c)), side = new Uint16Array(r.b.length);
  for (let w = 0; w < side.length; w++) side[w] = ids[r.b[w]] * 2 + r.inv[w];
  return { name: r.name, date: r.date, sha256: r.sha256, tickers: r.tickers, at: new Map(r.tickers.map((t, k) => [t, k])), off: r.off, side,
    bv: r.bv, sv: r.sv, bytes: r.off.byteLength + side.byteLength + r.bv.byteLength + r.sv.byteLength };
}

/* ---- the snapshot ---------------------------------------------------------------------------------------------- */
export interface LbSnap {
  sid: string; finished_at: string; meta: LbMeta; metaSha: string;
  dates: string[]; days: LbDayRec[];
  /** per day: the stock j of meta.stocks -> its ticker index in that day's file, or -1 (no Regular row that day) */
  pos: Int32Array[]; reg: BrokerRegistry;
}
export function lbSnapshot(o: { sid: string; finished_at: string; meta: LbMeta; metaSha: string; days: LbDayRec[]; reg: BrokerRegistry }): LbSnap {
  const pos = o.days.map(day => {
    const p = new Int32Array(o.meta.stocks.length).fill(-1);
    o.meta.stocks.forEach((t, j) => { const k = day.at.get(t); if (k !== undefined && day.off[k + 1] > day.off[k]) p[j] = k });
    return p;
  });
  return { sid: o.sid, finished_at: o.finished_at, meta: o.meta, metaSha: o.metaSha, dates: o.days.map(d => d.date), days: o.days, pos, reg: o.reg };
}
export const lbSnapshotBytes = (s: LbSnap): number => s.days.reduce((n, d) => n + d.bytes, 0) + s.pos.reduce((n, p) => n + p.byteLength, 0);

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
const invalid = (field: string, problem: string) => refusal(400, 'invalid_request', 'Check the listed fields.', { fields: [{ field, problem }] });
function object(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid('', 'the body is a JSON object');
  return raw as Record<string, unknown>;
}
export interface GroupAsk { key: string; inv: 'f' | 'd' | 'all'; brk: 'all' | 'sel'; codes: string[]; cls: string }
/** A group key (CONTRACT 5.1) checked and made canonical (the codes sorted and once). */
export function parseGroup(raw: unknown, field = 'group'): GroupAsk {
  const m = typeof raw === 'string' ? GROUP.exec(raw) : null;
  if (!m) throw invalid(field, 'a group key "<inv>|<brk>||<codes>|<cls>": inv f, d or all; brk all or sel; codes the chosen brokers (2 characters each, joined) when brk is sel; cls all, inst, ret, mixed or niche. Example: "f|sel||AKKZ|all"');
  const [, inv, brk, joined, cls] = m;
  const codes = [...new Set(joined.match(/.{2}/g) ?? [])].sort();
  if (brk === 'sel' && !codes.length) throw invalid(field, 'brk sel names at least one broker code');
  if (brk === 'sel' && codes.length > MAX_CODES) throw invalid(field, `at most ${MAX_CODES} chosen brokers`);
  if (brk === 'sel' && cls !== 'all') throw invalid(field, 'chosen brokers take cls all (a class and chosen brokers are not combined)');
  if (brk === 'all' && codes.length) throw invalid(field, 'brk all takes no codes');
  if (inv === 'all' && brk === 'all' && cls === 'all') throw invalid(field, 'all investors through all brokers nets to zero in every stock: pick an investor type, chosen brokers or a class');
  return { key: `${inv}|${brk}||${codes.join('')}|${cls}`, inv: inv as GroupAsk['inv'], brk: brk as GroupAsk['brk'], codes, cls };
}
export function groupAsk(raw: unknown): GroupAsk {
  const o = object(raw);
  const extra = Object.keys(o).filter(k => k !== 'group');
  if (extra.length) throw invalid(extra[0], 'not a field of this request (it takes group)');
  return parseGroup(o.group);
}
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
  if (unknown.length) throw invalid('group', `unknown broker code(s) ${unknown.join(', ')}: leaderboard-day brokers.code lists every broker`);
  const chosen = new Set(ask.codes), mask = new Uint8Array(reg.codes.length * 2);
  reg.codes.forEach((code, id) => {
    if (ask.brk === 'sel' && !chosen.has(code)) return;
    if (ask.cls !== 'all' && snap.meta.cls.get(code) !== ask.cls) return;
    if (ask.inv !== 'd') mask[id * 2 + 1] = 1;
    if (ask.inv !== 'f') mask[id * 2] = 1;
  });
  return mask;
}
const sumLast = (vals: Float64Array, has: Uint8Array, j: number, S: number, N: number, w: number): number | null => {
  let s = 0, any = false;
  for (let k = Math.max(0, N - w); k < N; k++) if (has[k * S + j]) { s += vals[k * S + j]; any = true }
  return any ? s : null;
};
const int = (v: number | null) => (v === null ? null : pyRound(v, 0));

/** POST /v1/leaderboard/group's answer (CONTRACT 5.1). */
export function groupAnswer(snap: LbSnap, ask: GroupAsk): Record<string, unknown> {
  const mask = sideMask(snap, ask), N = snap.days.length, S = snap.meta.stocks.length;
  const net = new Float64Array(N * S), buy = new Float64Array(N * S), sell = new Float64Array(N * S), tv = new Float64Array(N * S), has = new Uint8Array(N * S);
  for (let k = 0; k < N; k++) {
    const day = snap.days[k], pos = snap.pos[k];
    for (let j = 0; j < S; j++) {
      const p = pos[j];
      if (p < 0) continue;
      const at = k * S + j;
      has[at] = 1;
      let n = 0, b = 0, s = 0, t = 0;
      for (let r = day.off[p]; r < day.off[p + 1]; r++) {
        t += day.bv[r];
        if (mask[day.side[r]]) { n += day.bv[r] - day.sv[r]; b += day.bv[r]; s += day.sv[r] }
      }
      net[at] = n; buy[at] = b; sell[at] = s; tv[at] = t;
    }
  }
  const market = { net: [] as (number | null)[], buy: [] as (number | null)[], sell: [] as (number | null)[], turnover: [] as (number | null)[], share: [] as (number | null)[] };
  for (let k = 0; k < N; k++) {
    let n = 0, b = 0, s = 0, t = 0;
    for (let j = 0; j < S; j++) { const at = k * S + j; n += net[at]; b += buy[at]; s += sell[at]; t += tv[at] }
    market.net.push(int(n)); market.buy.push(int(b)); market.sell.push(int(s)); market.turnover.push(int(t));
    market.share.push(ratio(b + s, 2 * t));
  }
  const cols: Record<string, unknown[]> = { t: [], n1: [], n5: [], n20: [], b1: [], s1: [], b5: [], s5: [], nv5: [], nv20: [], z5: [], pctl5: [], z5_n: [] };
  const daily: Record<string, (number | null)[]> = {};
  for (let j = 0; j < S; j++) {
    let any = false;
    for (let k = 0; k < N && !any; k++) any = has[k * S + j] === 1;
    if (!any) continue;
    const t = snap.meta.stocks[j];
    const w = (v: Float64Array, n: number) => sumLast(v, has, j, S, N, n);
    const n5 = w(net, 5), n20 = w(net, 20);
    const series = Array.from({ length: N }, (_, k) => (has[k * S + j] ? net[k * S + j] : null));
    const [z, p, zn] = zscore(series);
    cols.t.push(t); cols.n1.push(int(w(net, 1))); cols.n5.push(int(n5)); cols.n20.push(int(n20));
    cols.b1.push(int(w(buy, 1))); cols.s1.push(int(w(sell, 1))); cols.b5.push(int(w(buy, 5))); cols.s5.push(int(w(sell, 5)));
    cols.nv5.push(ratio(n5, w(tv, 5))); cols.nv20.push(ratio(n20, w(tv, 20)));
    cols.z5.push(z); cols.pctl5.push(p); cols.z5_n.push(zn);
    daily[t] = series.map(v => int(v));
  }
  const brokers = snap.reg.codes.filter((_, id) => mask[id * 2] || mask[id * 2 + 1]).sort();
  return { as_of: snap.meta.broker_date, group: ask.key, dates: snap.dates, brokers, market, stocks: cols, daily: { fnet: daily } };
}

/** The sessions [a, b] of a Custom range; 400 outside the days held or without a session. */
export function lbRange(snap: LbSnap, from: string, to: string): [number, number] {
  const D = snap.dates;
  if (!D.length) throw refusal(503, 'leaderboard_not_ready', 'The worker holds no broker day yet. Fix: try again in 5 s.', { retry_after_s: 5 }, { 'retry-after': '5' });
  if (from < D[0]) throw invalid('from', `on or after ${D[0]}, the first of the ${D.length} broker dates the worker holds (the newest ${WINDOW})`);
  if (to > D[D.length - 1]) throw invalid('to', `on or before ${D[D.length - 1]}, the newest broker date (every Leaderboard figure is as of it)`);
  const a = D.findIndex(d => d >= from);
  let b = D.length - 1;
  while (b >= 0 && D[b] > to) b--;
  if (a < 0 || b < a) throw invalid('from', `a range with at least one broker date (${from} to ${to} holds none)`);
  return [a, b];
}
/** POST /v1/leaderboard/custom's answer (CONTRACT 5.2): every stock with a Regular row in the range. */
export function customAnswer(snap: LbSnap, ask: LbCustomAsk): Record<string, unknown> {
  const [a, b] = lbRange(snap, ask.from, ask.to);
  const mask = ask.group ? sideMask(snap, ask.group) : null, reg = snap.reg, cls = snap.meta.cls;
  const nets = new Float64Array(reg.codes.length), seen = new Uint8Array(reg.codes.length), rows: unknown[][] = [];
  for (let j = 0; j < snap.meta.stocks.length; j++) {
    const touched: number[] = [];
    let any = false, total = 0, fb = 0, fs = 0, db = 0, ds = 0, gb = 0, gs = 0;
    for (let k = a; k <= b; k++) {
      const p = snap.pos[k][j];
      if (p < 0) continue;
      any = true;
      const day = snap.days[k];
      for (let r = day.off[p]; r < day.off[p + 1]; r++) {
        const side = day.side[r], id = side >> 1, bv = day.bv[r], sv = day.sv[r];
        if (!seen[id]) { seen[id] = 1; touched.push(id) }
        nets[id] += bv - sv; total += bv;
        if (side & 1) { fb += bv; fs += sv } else { db += bv; ds += sv }
        if (mask && mask[side]) { gb += bv; gs += sv }
      }
    }
    if (!any) continue;
    const list: [string, number][] = touched.map(id => [reg.codes[id], nets[id]]);
    for (const id of touched) { nets[id] = 0; seen[id] = 0 }
    const [score, buyers, sellers] = top3(list, total);
    const [k, cr3] = concentration(list);
    const [instB, instS] = instTop(list, cls);
    const row: unknown[] = [snap.meta.stocks[j], int(total), int(fb), int(fs), int(db), int(ds), int(fb - fs), score, buyers, sellers, k, cr3,
      instRetail(list, cls, total), instB, instS];
    if (mask) row.push(int(gb), int(gs), int(gb - gs));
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

export type LbPhase = 'loading' | 'refreshing' | 'ready' | 'failed_keeping_previous' | 'failed' | 'not_published';
export interface LbRefreshOptions { api: TerminalApi; read: LbReader; reg: BrokerRegistry; maxFileBytes: number; onSnapshot?(s: LbSnap, before: LbSnap | null): void }
/** One publication -> the Leaderboard snapshot: leaderboard-day (GET/POST /leaderboard) and the broker day files of the
    newest WINDOW broker dates up to its broker date, a day carried from the held snapshot when its sha256 is the same;
    all or nothing (a failure keeps the previous snapshot). */
export class LbRefresher {
  private o: LbRefreshOptions; private running = false; private timer: NodeJS.Timeout | null = null; private failedFor: string | null = null;
  private retryAt = 0; private failures = 0;
  held: LbSnap | null = null; phase: LbPhase = 'loading'; lastError: { code: string | null; message: string } | null = null;
  constructor(o: LbRefreshOptions) { this.o = o }
  start(): void { void this.tick(); this.timer = setInterval(() => void this.tick(), POLL_MS); this.timer.unref?.() }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null }
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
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
      const window = [...days.keys()].filter(d => d <= meta.broker_date).sort().slice(-WINDOW);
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
      if (toRead.length) {
        const want = new Map(toRead.map(f => [f.name, f]));
        const urls = await this.o.api.grant('xsection', toRead.map(f => f.name), n => want.get(n));
        for (const raw of await this.o.read(toRead.map(f => ({ ...(urls.get(f.name) as Granted), name: f.name })))) keep.set(raw.date, lbDayFromRaw(raw, this.o.reg));
      }
      const snap = lbSnapshot({ sid, finished_at: st.finished_at, meta, metaSha: entry.sha256, days: window.map(d => keep.get(d) as LbDayRec), reg: this.o.reg });
      this.held = snap;
      this.o.onSnapshot?.(snap, held);
      this.ok();
      log('info', 'leaderboard_refresh', { published_at: st.finished_at, sid, as_of: meta.broker_date, days: window.length, days_read: toRead.length,
        bytes: lbSnapshotBytes(snap), ms: Math.round(performance.now() - t0), rss: process.memoryUsage().rss });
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
