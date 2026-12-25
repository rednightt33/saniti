/* The published market-data files (terminal-publisher -> bucket terminal-display -> terminal-api presigned URLs)
   decoded for the backtest. One module for the worker and the page, with the Terminal's reading rules
   (edge-bff/terminal/src/data/worker.ts priceRows, brokerData), so the chart and the backtest see the same bars, and the
   checks a backtest needs on top of them (CONTRACT.md section 2): a file is used only when its bytes match the
   manifest's sha256 and size; dates must be strictly increasing after the files are merged; anything else the
   publisher cannot have written is DATA_INTEGRITY, never repaired.

   File format (apps/terminal-publisher/publisher.py `encode`): gzip (level 9, mtime 0) of compact JSON, one columnar
   document {schema_version: 1, dataset, ticker, year, units, columns, <column>: [...]} per file:
     price/{ticker}/{year}, pack/{ticker}/price          dataset price | price-pack       d,o,h,l,c,v (v null: an index)
     broker/{ticker}/{year}, pack/{ticker}/broker-archive dataset broker | broker-archive d,b,i,m,bv,sv,bl,sl; gap
     events/{ticker}/all                                 dataset events                   EVENT_COLUMNS (d, role, family, type, ...)
     trade_flow/{ticker}/{year}                          dataset trade_flow               d,bv,sv,bl,sl,bf,sf (EXEC-TRADE-FLOW-IND)
     ref/tickers, ref/brokers                            no dataset                       ticker,name,type, then the groupings
                                                                                          (sector,industry; PF6) / code,name,type
   Broker units: bv, sv in IDR; bl, sl lots (verification/backtest/FLOW_DATA_CHECK.md). The index is IHSG (the one
   'index' row of IDX_Stock_Universe, verification/terminal_api/INTEGRITY.md; the publisher codes no ticker).
   Pure module: crypto.subtle, DecompressionStream, TextDecoder/TextEncoder and Blob only (Node 22 and browsers). */
import type { Bars } from '../../../terminal/src/calc/indicators.ts';
import { barKey } from './timekey.ts';

export const SCHEMA_VERSION = 1;                       // publisher.py SCHEMA_VERSION
export const INDEX_TICKER = 'IHSG';

export type DataCode = 'DATA_MISSING' | 'DATA_INTEGRITY' | 'DATA_UNAVAILABLE';
/** Market data that is not there (DATA_MISSING), not what the publisher wrote (DATA_INTEGRITY) or could not be fetched
    now (DATA_UNAVAILABLE). edge-bff answers 424 with the code (CONTRACT.md section 11). */
export class DataError extends Error {
  code: DataCode; field?: string; details?: Record<string, unknown>;
  constructor(code: DataCode, message: string, field?: string, details?: Record<string, unknown>) {
    super(message); this.name = 'DataError'; this.code = code; this.field = field; this.details = details;
  }
}
const integrity = (message: string, field?: string) => new DataError('DATA_INTEGRITY', message, field);

/** One file as terminal-api /bundle names it (year: a yearly file; pack: 'price' | 'broker-archive'). */
export interface FileEntry { url: string; sha256: string; bytes: number; rows?: number; year?: number; pack?: string }
/** A decoded columnar document: every name in `columns` is an array of the same length. */
export interface Columnar { schema_version?: number; columns: string[]; [column: string]: unknown }

/* ---- bytes -> document ------------------------------------------------------------------------------------- */
const hex = (buf: ArrayBuffer) => { let s = ''; for (const b of new Uint8Array(buf)) s += b.toString(16).padStart(2, '0'); return s };
export const sha256Bytes = async (raw: Uint8Array): Promise<string> => hex(await crypto.subtle.digest('SHA-256', raw as BufferSource));

/** The inflated bytes; reading stops once they pass maxBytes (DATA_INTEGRITY), so a small file that inflates to a huge
    one (a gzip bomb) never fills the memory. */
async function gunzip(raw: Uint8Array, maxBytes: number, what: string): Promise<Uint8Array> {
  const reader = new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const parts: Uint8Array[] = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new DataError('DATA_INTEGRITY', `${what} inflates to more than ${maxBytes} bytes, the most one file may have.`, undefined, { max_inflated_bytes: maxBytes });
    }
    parts.push(value);
  }
  const out = new Uint8Array(n); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength }
  return out;
}

/** gzip JSON bytes -> a checked columnar document, without a hash check. Only for a file no manifest describes
    (terminal-api /reference answers a URL without sha256); data files go through inflateVerified. maxBytes: the most
    bytes the file may inflate to (the worker's BACKTEST_MAX_FILE_BYTES); more is DATA_INTEGRITY, and inflating stops
    there. */
export async function decodeColumnar(raw: Uint8Array, what = 'file', maxBytes = Infinity): Promise<Columnar> {
  if (!(raw.byteLength >= 2 && raw[0] === 0x1f && raw[1] === 0x8b)) throw integrity(`${what} is not a gzip file.`);
  let doc: unknown;
  try { doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await gunzip(raw, maxBytes, what))) }
  catch (e) { if (e instanceof DataError) throw e; throw integrity(`${what} is not valid gzip JSON.`) }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw integrity(`${what} is not a JSON object.`);
  const d = doc as Columnar;
  if (d.schema_version !== undefined && d.schema_version !== SCHEMA_VERSION)
    throw integrity(`${what} has schema_version ${JSON.stringify(d.schema_version)}; this reader knows ${SCHEMA_VERSION}.`);
  if (!Array.isArray(d.columns) || !d.columns.length || !d.columns.every(c => typeof c === 'string') || new Set(d.columns).size !== d.columns.length)
    throw integrity(`${what} has no valid column list.`);
  let n = -1;
  for (const c of d.columns) {
    const a = d[c];
    if (!Array.isArray(a)) throw integrity(`${what}: column ${c} is missing.`);
    if (n >= 0 && a.length !== n) throw integrity(`${what}: column ${c} has ${a.length} values, ${d.columns[0]} has ${n}.`);
    n = a.length;
  }
  return d;
}

/** A downloaded file -> its document, after the bytes are checked against the manifest's size and sha256 (a cached or
    downloaded file that does not match is DATA_INTEGRITY, never used); maxBytes as in decodeColumnar (the manifest
    gives the gzip size only). */
export async function inflateVerified(raw: Uint8Array, f: { sha256: string; bytes: number }, what = 'file', maxBytes = Infinity): Promise<Columnar> {
  if (raw.byteLength !== f.bytes) throw integrity(`${what} has ${raw.byteLength} bytes; the manifest says ${f.bytes}.`);
  const sha = await sha256Bytes(raw);
  if (sha !== String(f.sha256).toLowerCase()) throw integrity(`${what} does not match its manifest sha256.`);
  return decodeColumnar(raw, what, maxBytes);
}

/* ---- shared checks ------------------------------------------------------------------------------------------ */
const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** A memo of checked date strings (a broker year repeats each date ~100 times). */
function dateCheck(): (s: unknown) => boolean {
  const seen = new Map<string, boolean>();
  return s => {
    if (typeof s !== 'string') return false;
    let ok = seen.get(s);
    if (ok === undefined) {
      const t = ISO.test(s) ? Date.parse(`${s}T00:00:00Z`) : NaN;
      ok = Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
      seen.set(s, ok);
    }
    return ok;
  };
}
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function cols(doc: Columnar, names: readonly string[], what: string): unknown[][] {
  if (!doc || !Array.isArray(doc.columns)) throw integrity(`${what} is not a columnar document.`);
  return names.map(c => {
    if (!doc.columns.includes(c) || !Array.isArray(doc[c])) throw integrity(`${what}: column ${c} is missing.`);
    return doc[c] as unknown[];
  });
}
function kind(doc: Columnar, datasets: readonly string[], ticker: string | null, what: string): void {
  if (doc.dataset !== undefined && !datasets.includes(doc.dataset as string)) throw integrity(`${what} is a ${String(doc.dataset)} file, not ${datasets.join(' or ')}.`);
  if (ticker !== null && doc.ticker !== undefined && doc.ticker !== ticker) throw integrity(`${what} belongs to ${String(doc.ticker)}, not ${ticker}.`);
}
/** The documents in the order of their first date (a pack and yearly files may come in any order); their rows are then
    read as one sequence, which must be strictly increasing (price) or non-decreasing (broker) by date. */
const byFirstDate = <T extends { first: string }>(parts: T[]): T[] => parts.sort((a, b) => a.first < b.first ? -1 : a.first > b.first ? 1 : 0);

/* ---- price ---------------------------------------------------------------------------------------------------- */
export const PRICE_COLUMNS = ['d', 'o', 'h', 'l', 'c', 'v'] as const;
/** A ticker's published bars, as they are (no adjusted close). bars.T = dates; V is null where the file has no volume. */
export interface PriceSeries { ticker: string; dates: string[]; bars: Bars; dropped: number }

/** Price documents (the price pack or yearly files) -> the ticker's bars. As the Terminal's priceRows: a row without
    four finite prices (o, h, l, c) is dropped (counted in `dropped`), v is kept as published (null stays null). On top:
    every date a real 'YYYY-MM-DD', v a number or null, and the merged rows strictly increasing by date (a date twice,
    within a file or across files, or out of order is DATA_INTEGRITY). No bar at all is DATA_MISSING. */
export function priceSeries(ticker: string, docs: Columnar[]): PriceSeries {
  const isDate = dateCheck();
  const parts = docs.map((doc, k) => {
    const what = `${ticker} price file ${k + 1}`;
    kind(doc, ['price', 'price-pack'], ticker, what);
    const [d, o, h, l, c, v] = cols(doc, PRICE_COLUMNS, what);
    return { what, first: d.length ? String(d[0]) : '', d, o, h, l, c, v };
  }).filter(p => p.d.length);
  const dates: string[] = [], O: number[] = [], H: number[] = [], L: number[] = [], C: number[] = [], V: (number | null)[] = [];
  let dropped = 0, prev = '';
  for (const p of byFirstDate(parts)) for (let k = 0; k < p.d.length; k++) {
    const day = p.d[k];
    if (!isDate(day)) throw integrity(`${p.what}: ${JSON.stringify(day)} is not a date.`, ticker);
    if (prev && !((day as string) > prev))
      throw integrity(`${ticker}: price date ${day as string} ${day === prev ? 'appears twice' : `comes after ${prev}`} in the published files.`, ticker);
    prev = day as string;
    const vol = p.v[k];
    if (vol !== null && !fin(vol)) throw integrity(`${p.what}: the volume of ${prev} is ${JSON.stringify(vol)}, not a number or null.`, ticker);
    const ohlc = [p.o[k], p.h[k], p.l[k], p.c[k]];
    if (!ohlc.every(fin)) { dropped++; continue }
    dates.push(prev); O.push(ohlc[0] as number); H.push(ohlc[1] as number); L.push(ohlc[2] as number); C.push(ohlc[3] as number); V.push(vol as number | null);
  }
  if (!dates.length) throw new DataError('DATA_MISSING', `No price bar is published for ${ticker}.`, ticker);
  return { ticker, dates, bars: { O, H, L, C, V, T: dates }, dropped };
}

/* ---- trade flow (EXEC-TRADE-FLOW-IND) ---------------------------------------------------------------------------- */
/* publisher.py trade_flow_doc: dataset 'trade_flow', one row per session: the Regular board's trades of the whole day by
   the side whose order came last, bv and sv the aggressive buys' and sells' Rupiah, bl and sl their lots as traded, bf
   and sf their trades (null where the source has no count). */
export const TRADE_FLOW_COLUMNS = ['d', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'] as const;
/** A ticker's trade flow by session, in date order, as the Screener's flow series read it
    (screener/src/core/flowmetrics.ts TradeDaysLike); bf and sf NaN where the file has no count. */
export interface TradeDays { dates: string[]; bv: Float64Array; sv: Float64Array; bl: Float64Array; sl: Float64Array; bf: Float64Array; sf: Float64Array }
/** Trade flow documents (yearly files, in any order) -> the ticker's sessions. Every date a real 'YYYY-MM-DD', the merged
    rows strictly increasing by date (a date twice or out of order is DATA_INTEGRITY), Rupiah and lots finite and not
    negative, a count a whole number of 0 or more or null. No document, or no row: an empty series (a ticker without
    trade flow is not an error: the indicators that read it have no value on it). */
export function tradeFlowDays(ticker: string, docs: Columnar[]): TradeDays {
  const isDate = dateCheck();
  const parts = docs.map((doc, k) => {
    const what = `${ticker} trade flow file ${k + 1}`;
    kind(doc, ['trade_flow'], ticker, what);
    const [d, bv, sv, bl, sl, bf, sf] = cols(doc, TRADE_FLOW_COLUMNS, what);
    return { what, first: d.length ? String(d[0]) : '', d, v: [bv, sv, bl, sl], n: [bf, sf] };
  }).filter(p => p.d.length);
  const dates: string[] = [], V: number[][] = [[], [], [], [], [], []];
  let prev = '';
  for (const p of byFirstDate(parts)) for (let k = 0; k < p.d.length; k++) {
    const day = p.d[k];
    if (!isDate(day)) throw integrity(`${p.what}: ${JSON.stringify(day)} is not a date.`, ticker);
    if (prev && !((day as string) > prev))
      throw integrity(`${ticker}: trade flow date ${day as string} ${day === prev ? 'appears twice' : `comes after ${prev}`} in the published files.`, ticker);
    prev = day as string;
    p.v.forEach((a, j) => { const x = a[k]; if (!fin(x) || x < 0) throw integrity(`${p.what}: ${TRADE_FLOW_COLUMNS[1 + j]} of ${prev} is ${JSON.stringify(x)}, not a number of 0 or more.`, ticker); V[j].push(x) });
    p.n.forEach((a, j) => { const x = a[k]; if (x !== null && !(fin(x) && Number.isInteger(x) && x >= 0)) throw integrity(`${p.what}: ${TRADE_FLOW_COLUMNS[5 + j]} of ${prev} is ${JSON.stringify(x)}, not a whole number of 0 or more or null.`, ticker); V[4 + j].push(x === null ? NaN : x as number) });
    dates.push(prev);
  }
  const f = (a: number[]) => Float64Array.from(a);
  return { dates, bv: f(V[0]), sv: f(V[1]), bl: f(V[2]), sl: f(V[3]), bf: f(V[4]), sf: f(V[5]) };
}

/* ---- intraday price (EXEC-MULTI-TIMEFRAME F0) ------------------------------------------------------------------ */
/* publisher.py intraday_doc: dataset 'intraday', columns t,o,h,l,c,v, t = the bar's open time in seconds since
   1970-01-01 UTC; one archive file and one current-period file per ticker and timeframe (terminal-api /bundle
   `datasets.intraday`, parts 'archive' and 'current', in that order of time). */
export const INTRADAY_COLUMNS = ['t', 'o', 'h', 'l', 'c', 'v'] as const;

/** Intraday documents of one timeframe -> the ticker's bars keyed on the exchange's clock (timekey.ts barKey with the
    manifest's utc_offset_seconds), with priceSeries' rules: a row without four finite prices is dropped (counted), v a
    number or null, keys strictly increasing across the merged files (a bar twice, or out of order, is DATA_INTEGRITY),
    no bar at all DATA_MISSING. A document of another timeframe or ticker is DATA_INTEGRITY. */
export function intradaySeries(ticker: string, timeframe: string, docs: Columnar[], utcOffsetSeconds: number): PriceSeries {
  if (!Number.isInteger(utcOffsetSeconds) || Math.abs(utcOffsetSeconds) > 14 * 3600) throw integrity(`${ticker}: utc_offset_seconds ${JSON.stringify(utcOffsetSeconds)} is not an offset.`, ticker);
  const parts = docs.map((doc, k) => {
    const what = `${ticker} ${timeframe} file ${k + 1}`;
    kind(doc, ['intraday'], ticker, what);
    if (doc.timeframe !== undefined && doc.timeframe !== timeframe) throw integrity(`${what} is a ${String(doc.timeframe)} file, not ${timeframe}.`, ticker);
    const [t, o, h, l, c, v] = cols(doc, INTRADAY_COLUMNS, what);
    return { what, first: t.length ? String(t[0]).padStart(12, '0') : '', t, o, h, l, c, v };
  }).filter(p => p.t.length);
  const dates: string[] = [], O: number[] = [], H: number[] = [], L: number[] = [], C: number[] = [], V: (number | null)[] = [];
  let dropped = 0, prev = -Infinity;
  for (const p of byFirstDate(parts)) for (let k = 0; k < p.t.length; k++) {
    const t = p.t[k];
    if (typeof t !== 'number' || !Number.isInteger(t) || t <= 0) throw integrity(`${p.what}: ${JSON.stringify(t)} is not a bar time.`, ticker);
    if (!(t > prev)) throw integrity(`${ticker}: the ${timeframe} bar of ${barKey(t, utcOffsetSeconds)} ${t === prev ? 'appears twice' : 'is out of order'} in the published files.`, ticker);
    prev = t;
    const vol = p.v[k];
    if (vol !== null && !fin(vol)) throw integrity(`${p.what}: the volume of ${barKey(t, utcOffsetSeconds)} is ${JSON.stringify(vol)}, not a number or null.`, ticker);
    const ohlc = [p.o[k], p.h[k], p.l[k], p.c[k]];
    if (!ohlc.every(fin)) { dropped++; continue }
    dates.push(barKey(t, utcOffsetSeconds)); O.push(ohlc[0] as number); H.push(ohlc[1] as number); L.push(ohlc[2] as number); C.push(ohlc[3] as number); V.push(vol as number | null);
  }
  if (!dates.length) throw new DataError('DATA_MISSING', `No ${timeframe} bar is published for ${ticker}.`, ticker);
  return { ticker, dates, bars: { O, H, L, C, V, T: dates }, dropped };
}

/* ---- broker --------------------------------------------------------------------------------------------------- */
export const BROKER_COLUMNS = ['d', 'b', 'i', 'm', 'bv', 'sv', 'bl', 'sl'] as const;
/* the values Feature 05 allows (CHECK constraints of feature_05_foreign_domestic_broker_detail) and the only ones the
   published files hold (FLOW_DATA_CHECK.md); the Terminal reads investor and board by pattern (flow.ts normInvestor,
   worker.ts board), so a value outside them would be read differently by its live and its manual path: refused */
export const INVESTORS = ['Foreign', 'Domestic'] as const;
export const BOARDS = ['Regular', 'Nego', 'Tunai'] as const;
/** One broker row: date, broker code, investor type (Foreign/Domestic, the source investor identity), market board
    (Regular/Nego/Tunai), buy and sell value (IDR), buy and sell lots. */
export interface BrokerRow { d: string; b: string; i: string; m: string; bv: number; sv: number; bl: number; sl: number }
/** A date and board where the source's buy and sell totals differ (publisher `gap`, source_balance_gap, ERRORS M157). */
export interface BrokerGap { d: string; m: string }

/** Broker documents (the broker archive pack and yearly files) -> rows ordered by date. Checked: dates, a non-empty
    broker code, investor and board among the Feature 05 values, four finite values >= 0 (Feature 05 CHECK), dates
    non-decreasing within and across files, and one row per (date, broker, investor, board) (the Feature 05 key; a row
    in two files, e.g. a stale archive overlapping a yearly file, is DATA_INTEGRITY, where the Terminal would add it
    twice). All documents must belong to one ticker. The transaction counts bf and sf (EXEC-BACKTEST-REVAMP P3) are read
    by name where a file has them: a number of at least 0, or null; a row without one has NaN (never 0). */
function eachBrokerRow(docs: Columnar[], visit: (d: string, b: string, i: string, m: string, bv: number, sv: number, bl: number, sl: number, bf: number, sf: number) => void): void {
  const isDate = dateCheck(), keys = new Set<string>(), owners = new Set<unknown>();
  const parts = docs.map((doc, k) => {
    const what = `broker file ${k + 1}${doc && typeof doc.ticker === 'string' ? ` of ${doc.ticker}` : ''}`;
    kind(doc, ['broker', 'broker-archive'], null, what);
    if (doc.ticker !== undefined) owners.add(doc.ticker);
    const opt = (c: string) => Array.isArray(doc.columns) && doc.columns.includes(c) && Array.isArray(doc[c]) ? doc[c] as unknown[] : null;
    return { what, first: Array.isArray(doc.d) && doc.d.length ? String(doc.d[0]) : '', c: cols(doc, BROKER_COLUMNS, what), bf: opt('bf'), sf: opt('sf') };
  }).filter(p => p.c[0].length);
  if (owners.size > 1) throw integrity(`The broker files belong to different tickers (${[...owners].join(', ')}).`);
  let prev = '';
  for (const p of byFirstDate(parts)) {
    const [d, b, i, m, bv, sv, bl, sl] = p.c;
    const count = (col: unknown[] | null, k: number, at: () => string, name: string): number => {
      const x = col ? col[k] : null;
      if (x === null || x === undefined) return NaN;
      if (!fin(x) || (x as number) < 0) throw integrity(`${at()}: ${name} must be a number of at least 0 or null.`);
      return x as number;
    };
    for (let k = 0; k < d.length; k++) {
      const day = d[k], at = () => `${p.what}, row ${k + 1}`;
      if (!isDate(day)) throw integrity(`${at()}: ${JSON.stringify(day)} is not a date.`);
      if ((day as string) < prev) throw integrity(`${p.what}: broker date ${day as string} comes after ${prev}.`);
      prev = day as string;
      if (typeof b[k] !== 'string' || !b[k]) throw integrity(`${at()}: no broker code.`);
      if (!(INVESTORS as readonly unknown[]).includes(i[k])) throw integrity(`${at()}: investor type ${JSON.stringify(i[k])} is not ${INVESTORS.join(' or ')}.`);
      if (!(BOARDS as readonly unknown[]).includes(m[k])) throw integrity(`${at()}: board ${JSON.stringify(m[k])} is not ${BOARDS.join(', ')}.`);
      const v = [bv[k], sv[k], bl[k], sl[k]];
      if (!v.every(x => fin(x) && x >= 0)) throw integrity(`${at()}: buy/sell value and lots must be numbers of at least 0.`);
      const key = `${prev}|${b[k]}|${i[k]}|${m[k]}`;
      if (keys.has(key)) throw integrity(`${p.what}: the broker row ${key} appears twice in the published files.`);
      keys.add(key);
      visit(prev, b[k] as string, i[k] as string, m[k] as string, v[0] as number, v[1] as number, v[2] as number, v[3] as number,
        count(p.bf, k, at, 'bf'), count(p.sf, k, at, 'sf'));
    }
  }
}
export function brokerRows(docs: Columnar[]): BrokerRow[] {
  const out: BrokerRow[] = [];
  eachBrokerRow(docs, (d, b, i, m, bv, sv, bl, sl) => { out.push({ d, b, i, m, bv, sv, bl, sl }) });
  return out;
}

/** EXEC-BACKTEST-REVAMP P3: a ticker's broker rows as columns, the shape the Screener's flow series read
    (screener/src/core/flowmetrics.ts BrokerRowsLike; brokerFlowRows turns it into the Terminal's FlowRows): D indexes
    dates, B brokers, I investor_types, M boards; ordered by date, then the files' order; bf and sf NaN where the file
    has no count. About 56 bytes a row, against an object per row in brokerRows (K9 b memory budget), so a run keeps it
    for every ticker whose conditions read the Flow indicators. Same checks as brokerRows. */
export interface BrokerColumns {
  rows: number; dates: string[]; brokers: string[]; investor_types: string[]; boards: string[];
  D: Int32Array; B: Int32Array; I: Uint8Array; M: Uint8Array;
  BV: Float64Array; SV: Float64Array; BL: Float64Array; SL: Float64Array; BF: Float64Array; SF: Float64Array;
  /** the columns as traded, before onPriceBasis scaled them (set only when it scaled something): on a bar before an
      action's `decided` date the Flow values across it are computed from these, as the data of that day had them
      (backtest-worker grammar.ts, pit/series.ts; EXEC-PRICE-DISTORTION R3, re-check 2026-11-25) */
  traded?: BrokerColumns;
}
export function brokerColumns(docs: Columnar[]): BrokerColumns {
  const dates: string[] = [], brokers: string[] = [], bAt = new Map<string, number>();
  const investor_types = [...INVESTORS] as string[], boards = [...BOARDS] as string[];
  const D: number[] = [], B: number[] = [], I: number[] = [], M: number[] = [], V: number[][] = [[], [], [], [], [], []];
  eachBrokerRow(docs, (d, b, i, m, bv, sv, bl, sl, bf, sf) => {
    if (dates[dates.length - 1] !== d) dates.push(d);
    let j = bAt.get(b);
    if (j === undefined) { j = brokers.length; brokers.push(b); bAt.set(b, j) }
    D.push(dates.length - 1); B.push(j); I.push(investor_types.indexOf(i)); M.push(boards.indexOf(m));
    V[0].push(bv); V[1].push(sv); V[2].push(bl); V[3].push(sl); V[4].push(bf); V[5].push(sf);
  });
  const f = (a: number[]) => Float64Array.from(a);
  return { rows: D.length, dates, brokers, investor_types, boards, D: Int32Array.from(D), B: Int32Array.from(B), I: Uint8Array.from(I), M: Uint8Array.from(M),
    BV: f(V[0]), SV: f(V[1]), BL: f(V[2]), SL: f(V[3]), BF: f(V[4]), SF: f(V[5]) };
}

/** The publisher's gap markers of broker documents ([[date, board], ...]); a document without `gap` has none. */
export function brokerGaps(docs: Columnar[]): BrokerGap[] {
  const isDate = dateCheck(), out: BrokerGap[] = [];
  docs.forEach((doc, k) => {
    if (doc.gap === undefined) return;
    if (!Array.isArray(doc.gap)) throw integrity(`broker file ${k + 1}: gap is not a list.`);
    for (const g of doc.gap) {
      if (!Array.isArray(g) || g.length !== 2 || !isDate(g[0]) || !(BOARDS as readonly unknown[]).includes(g[1]))
        throw integrity(`broker file ${k + 1}: gap entry ${JSON.stringify(g)} is not [date, board].`);
      out.push({ d: g[0], m: g[1] });
    }
  });
  return out.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
}

/* ---- events --------------------------------------------------------------------------------------------------- */
/* Corporate actions that change the share count, so the published history is back-adjusted across them (CONTRACT
   D-K4) and a trade held across one is flagged: idx_event_annotation event_type values (stockbit_corporate_action
   CHECK; stockbit_events.py CORP_TYPES annotates each of them on its ex date, role EX_DATE). STOCK_DIVIDEND (shares
   paid as a dividend) is published but not titled by the publisher; it changes the share count like BONUS_SHARE.
   Not listed: DIVIDEND (cash), RUPS, TENDER_OFFER, WARRANT, PUBLIC_EXPOSE and INSIDER_TRANSACTION. */
export const PRICE_ACTION_TYPES: readonly string[] = ['STOCK_SPLIT', 'REVERSE_SPLIT', 'BONUS_SHARE', 'RIGHT_ISSUE', 'STOCK_DIVIDEND'];
export interface CorporateAction { date: string; type: string }

/** Events documents -> the price-affecting corporate actions (family CORPORATE_ACTION, type in PRICE_ACTION_TYPES) on
    their annotation date (the ex date), oldest first. */
export function corporateActions(docs: Columnar[]): CorporateAction[] {
  const isDate = dateCheck(), out: CorporateAction[] = [];
  docs.forEach((doc, k) => {
    const what = `events file ${k + 1}`;
    kind(doc, ['events'], null, what);
    const [d, family, type] = cols(doc, ['d', 'family', 'type'], what);
    for (let j = 0; j < d.length; j++) {
      if (family[j] !== 'CORPORATE_ACTION' || !PRICE_ACTION_TYPES.includes(type[j] as string)) continue;
      if (!isDate(d[j])) throw integrity(`${what}, row ${j + 1}: ${JSON.stringify(d[j])} is not a date.`);
      out.push({ date: d[j] as string, type: type[j] as string });
    }
  });
  return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}

/* ---- the broker basis (EXEC-BACKTEST-REVAMP P9) ------------------------------------------------------------------ */
/* Option A (user 2026-11-16: "A dulu", then "opsi A"; ERRORS M450, M458 item 2): the publisher measures, per
   price-affecting corporate action, whether the broker prices and the published prices are on one basis across it, and
   writes the decision into the events file (`basis`, apps/terminal-publisher/publisher.py broker_basis):
   - terms: the published prices carry the action and the broker lots do not (a rights issue); the lots of every date
     before the ex date are multiplied by `factor`, so the broker prices are on the prices' basis (onPriceBasis);
   - same: one basis on both sides (factor 1); pending: its window after the ex date is not complete yet; unresolved:
     neither.
   `price` says whether the published close carries the action (adjusted) or was not reloaded after it (raw, ERRORS D22).
   `decided` (Stage C2, user 2026-11-16 "A", ERRORS M459): the date the decision holds from (ex + the rule's window
   days); a reader treats the action as undecided on every date before it (backtest-worker basis.ts), whatever its
   status says. An events file published before P9 has no block: its actions read as unresolved (factor 1), so a Flow
   value across them is left empty, as a value whose basis is not known. */
export const BASIS_STATUSES = ['terms', 'same', 'pending', 'unresolved'] as const;
export type BasisStatus = typeof BASIS_STATUSES[number];
export interface BasisAction { ex: string; type: string; factor: number; status: BasisStatus; price: 'adjusted' | 'raw' | null; decided: string;
  /** the factor of the action's terms (the block's `terms` column; EXEC-PRICE-DISTORTION reads it when `price` is null:
      engine.ts priceDistortions); absent in an older block or a test's */
  terms?: number | null }
/** the publisher's window (publisher.py BASIS_WINDOW_DAYS), read from a block's rule when it has one */
export const BASIS_WINDOW_DAYS = 21;
const plusDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);

/** The actions with an unknown basis (an events file without the block). */
export const unknownBasis = (actions: readonly CorporateAction[]): BasisAction[] =>
  actions.map(a => ({ ex: a.date, type: a.type, factor: 1, status: 'unresolved' as const, price: null, decided: a.date }));

/** Events documents -> the broker basis of the ticker's price actions, oldest first (unknownBasis of `actions` when no
    document carries the block). */
export function brokerBasis(docs: Columnar[], actions: readonly CorporateAction[]): BasisAction[] {
  const isDate = dateCheck(), out: BasisAction[] = [];
  let found = false;
  docs.forEach((doc, k) => {
    const b = (doc as { basis?: unknown }).basis;
    if (b === undefined) return;
    found = true;
    const what = `events file ${k + 1}, basis`;
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw integrity(`${what} is not an object.`);
    const [ex, type, factor, status, price] = cols(b as Columnar, ['ex', 'type', 'factor', 'status', 'price'], what);
    // `decided` (Stage C2): a block without the column (none is published) reads ex + the rule's window
    const rule = (b as { rule?: { window_days?: unknown } }).rule, days = typeof rule?.window_days === 'number' ? rule.window_days : BASIS_WINDOW_DAYS;
    const dec = Array.isArray((b as { decided?: unknown }).decided) ? (b as { decided: unknown[] }).decided : null;
    const termsCol = Array.isArray((b as { terms?: unknown }).terms) ? (b as { terms: unknown[] }).terms : null;
    for (let j = 0; j < ex.length; j++) {
      const f = factor[j], st = status[j], pr = price[j], d = dec ? dec[j] : isDate(ex[j]) ? plusDays(ex[j] as string, days) : null;
      if (!isDate(ex[j]) || !PRICE_ACTION_TYPES.includes(type[j] as string) || typeof f !== 'number' || !Number.isFinite(f) || f <= 0
          || !(BASIS_STATUSES as readonly unknown[]).includes(st) || !(pr === null || pr === 'adjusted' || pr === 'raw') || !isDate(d) || (d as string) < (ex[j] as string))
        throw integrity(`${what}, row ${j + 1}: ${JSON.stringify([ex[j], type[j], f, st, pr, d])} is not an action's basis.`);
      const tf = termsCol ? termsCol[j] : null;
      out.push({ ex: ex[j] as string, type: type[j] as string, factor: st === 'terms' ? f : 1, status: st as BasisStatus, price: pr as BasisAction['price'], decided: d as string,
        ...(termsCol ? { terms: typeof tf === 'number' && Number.isFinite(tf) && tf > 0 ? tf : null } : {}) });
    }
  });
  return found ? out.sort((a, b) => a.ex < b.ex ? -1 : a.ex > b.ex ? 1 : 0) : unknownBasis(actions);
}

/** The broker columns with their lots on the published prices' basis: the buy and sell lots of each date multiplied by
    the factors of the `terms` actions after it (rupiah and transaction counts unchanged), so a broker price (value /
    lots) compares with the close. The columns themselves when no action is scaled; else the scaled columns keep the
    traded ones (`traded`). */
export function onPriceBasis(c: BrokerColumns, basis: readonly BasisAction[]): BrokerColumns {
  const scaled = basis.filter(a => a.status === 'terms' && a.factor !== 1);
  if (!scaled.length || !c.rows) return c;
  const F = c.dates.map(d => scaled.reduce((f, a) => a.ex > d ? f * a.factor : f, 1));
  return { ...c, BL: Float64Array.from(c.BL, (x, k) => x * F[c.D[k]]), SL: Float64Array.from(c.SL, (x, k) => x * F[c.D[k]]), traded: c.traded ?? c };
}

/* ---- alignment and version ------------------------------------------------------------------------------------ */
/** The value of the last date on or before each calendar date, null before the first date (the Terminal's alignTo:
    benchmark and compare lines on the result calendar, D-X2). `dates` strictly increasing (a PriceSeries). */
export function asOf(dates: readonly string[], values: ArrayLike<number | null>, calendar: readonly string[]): (number | null)[] {
  if (values.length !== dates.length) throw new RangeError(`asOf: ${dates.length} dates but ${values.length} values.`);
  return calendar.map(t => {
    let lo = 0, hi = dates.length - 1, j = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (dates[mid] <= t) { j = mid; lo = mid + 1 } else hi = mid - 1 }
    return j < 0 ? null : values[j] ?? null;
  });
}

/** CONTRACT.md section 2: data_version = lowercase hex sha256 of the UTF-8 text made of the distinct lines
    `ticker \t dataset \t file sha256` of every file a run read (dataset: price | broker | events, the /bundle name),
    sorted (JavaScript string order) and joined with '\n' (no trailing newline). */
export async function dataVersion(files: readonly { ticker: string; dataset: string; sha256: string }[]): Promise<string> {
  const lines = [...new Set(files.map(f => {
    const parts = [f.ticker, f.dataset, f.sha256];
    if (parts.some(s => typeof s !== 'string' || !s || /[\t\n]/.test(s))) throw new TypeError(`dataVersion: invalid file ${JSON.stringify(f)}.`);
    return parts.join('\t');
  }))].sort();
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(lines.join('\n')) as BufferSource));
}
