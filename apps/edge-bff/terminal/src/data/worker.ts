/* Web Worker (EXEC-TERMINAL-UI-1026 U7, user 2026-10-26: "Pembacaan data dipindah ke proses latar browser (Web Worker),
   supaya layar tidak membeku"): downloads the presigned files of one ticker, inflates and parses them, and builds the
   broker structures off the page's main thread. It answers in stages (U5: chart first, then the Flow panel): `price`
   as soon as the price files are read, then `broker`, then `events`. Every download starts at once (the URLs live
   120 s). The shapes match what live.ts built before on the main thread. */
import type { BrokerRow } from './types';
import { boardIndex, investorIndex, type FlowRows } from '../calc/flow';
import { buckets, type Buckets, type Timeframe } from './timeframe';
import { barRows, priceRows, type PriceRow } from '../../../shared/price-rows';
import { fileCache, readVerified, type FileRef } from './rack';
import { basisRows, brokerSteps, lotFactor, scaledLots, type BasisRow } from '../../../shared/price-basis';

/** one file to read: its presigned URL and, from /bundle, the sha256 (the browser cache key) and size of its bytes
    (EXEC-MU-RUNTIME T7: rack.ts FileRef, checked by readVerified) */
export type { FileRef } from './rack';
/** `dates` (EXEC-TERMINAL-ASSETS): the daily sessions of the chart's own ticker; with it the broker files of another ticker
    (an added asset's Flow Timeline) are put on those sessions, and its price is not read */
export interface WorkerJob { id: number; price: FileRef[]; broker: FileRef[]; events: FileRef[]; tf?: Timeframe; dates?: string[];
  /** EXEC-INTRADAY-FEATURES C3: the intraday files of the chart's timeframe and the exchange's offset from UTC (seconds) */
  intraday?: FileRef[]; offset?: number;
  /** ERRORS M703: the broker and events files start after the price is read (chart 2-4 of a multi-chart Terminal) */
  priceFirst?: boolean }
/** EXEC-TERMINAL-SPEED step 1: what each download cost, for ?perf=1 */
export interface FileStat { name: string; ms: number; bytes: number; cached: boolean }
/* the price rows and their reading are shared with the other pages that draw candles (shared/price-rows.ts, CP70 B) */
export { barRows, priceRows, type PriceRow };
export interface WorkerCombo { broker: string; investor: string; board: string; gross: number; net: Float64Array }
export type WorkerAnswer =
  | { id: number; type: 'price'; rows: PriceRow[]; bars?: PriceRow[] }
  | { id: number; type: 'broker' | 'brokerAll'; combos: WorkerCombo[]; flowFrom: number; flowTo: number; dates: string[]; rows: BrokerRow[][]; flow: FlowRows }
  | { id: number; type: 'events'; rows: Record<string, unknown>[]; basis: BasisRow[] }
  | { id: number; type: 'stats'; files: FileStat[] }
  /** `code` DATA_INTEGRITY: a file was not the one /bundle announced (rack.ts IntegrityError, `detail` what differed) */
  | { id: number; type: 'error'; message: string; status: number; code?: string; detail?: string };

interface Columnar { columns: string[]; [k: string]: any }

/* EXEC-TERMINAL-SPEED step 3 (user 2026-10-26: "Cache boleh, tapi jangan sampai cache itu terlalu menjadi besar"): the
   files are kept in the browser (IndexedDB) under the sha256 of their bytes, the least recently used going first. Since
   EXEC-BACKTEST-LOAD (K3) the cache and the download (asked again on a cut-off body or a 5xx, ERRORS M251) are the module
   every rack page shares (rack.ts), and since EXEC-MU-RUNTIME T7 so is the check: a file is drawn and stored only when
   its bytes have the size and sha256 /bundle announced, from the network or the cache (readVerified; before T7 a
   mismatched download was drawn and only not stored, the size was never checked and a cached copy was never checked
   again). */
const cache = fileCache();
export const stats: FileStat[] = [];

/* gzip JSON from a presigned URL (or the browser cache), checked first (rack.ts readVerified: IntegrityError when the
   bytes are not the announced file); a bare URL is a file no index describes, read unchecked, and a body the browser
   already inflated is read as is */
export async function download(file: string | FileRef): Promise<Columnar> {
  const ref = typeof file === 'string' ? { url:file } : file, t0 = performance.now();
  const { bytes, cached } = await readVerified(file, cache);
  stats.push({ name:ref.name || ref.url.split('?')[0].split('/').slice(-2).join('/'), ms:Math.round(performance.now() - t0), bytes:bytes.byteLength, cached });
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('gzip'));
    return JSON.parse(await new Response(stream).text());
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

const board = (m: string) => /nego/i.test(m) ? 'Nego' : /cash|tunai/i.test(m) ? 'Cash' : 'Regular';

/* Flow Timeline: net value (buy − sell) per broker × investor type × board on each session of the chart; Broker
   activity: the summary rows of every broker date in the files. EXEC-BROKER-FULL (user 2026-11-01: "kita pindahkan
   langsung saja ke storage", go "4. Go"): the panels read the whole broker history, like the Flow Timeline; the
   two-year limit of B1 (2026-10-26, PANEL_YEARS) is gone. */
export function brokerData(docs: Columnar[], dates: string[], groups: Buckets | null = null) {
  // EXEC-TERMINAL-WM: with groups, a session's net goes to its weekly or monthly candle (`groups.of`)
  const N = groups ? groups.starts.length : dates.length, idx = new Map(dates.map((t, i) => [t, groups ? groups.of[i] : i]));
  const combos = new Map<string, WorkerCombo>(), byDate = new Map<string, BrokerRow[]>();
  let flowFrom = N, flowTo = -1;                      // first and last session with broker rows
  for (const doc of docs) {
    const { d, b, i: inv, m, bv, sv, bl, sl } = doc;
    for (let k = 0; k < d.length; k++) {
      const brd = board(m[k]);
      const row: BrokerRow = [b[k], inv[k], brd, bv[k] || 0, sv[k] || 0, bl[k] || 0, sl[k] || 0];
      (byDate.get(d[k]) || byDate.set(d[k], []).get(d[k])!).push(row);
      const i = idx.get(d[k]); if (i === undefined) continue;
      if (i < flowFrom) flowFrom = i;
      if (i > flowTo) flowTo = i;
      const key = `${row[0]}|${row[1]}|${brd}`;
      let c = combos.get(key);
      if (!c) combos.set(key, c = { broker:row[0], investor:row[1], board:brd, gross:0, net:new Float64Array(N) });
      c.net[i] += row[3] - row[4]; c.gross += row[3] + row[4];
    }
  }
  const all = [...byDate.keys()].sort();
  return { combos:[...combos.values()], flowFrom, flowTo, dates:all, rows:all.map(t => byDate.get(t)!), flow:flowRowsOf(docs, idx, N, !!groups) };
}

/* ERRORS M1402 (B3-F6, B4-F8, B5-F12; UD619): the broker lots of the documents on the published prices' share basis, once
   for every reader of them (the Flow indicators, the windows, the right panel), by the decisions the publisher wrote in
   the events file (shared/price-basis.ts), as the Backtest reads them: PRDA (1:5) showed its brokers' cost at 3,000 beside
   a price of 540. Rupiah and counts are untouched, so a net value or a ratio of Rupiah reads as before. A ticker without
   an action after a date of its files keeps its columns as they are. */
export function onPriceBasis(docs: Columnar[], basis: readonly BasisRow[], prices: readonly { d: string; c: number }[]): Columnar[] {
  if (!basis.length) return docs;
  let sessions: [string, number, number][] = [];
  if (basis.some(b => b.status === 'pending')) {
    const day = new Map<string, [number, number]>();
    for (const doc of docs) for (let k = 0; k < doc.d.length; k++) {
      if (board(doc.m[k]) !== 'Regular') continue;
      const s = day.get(doc.d[k]) || [0, 0];
      s[0] += (doc.bv[k] || 0) + (doc.sv[k] || 0); s[1] += (doc.bl[k] || 0) + (doc.sl[k] || 0); day.set(doc.d[k], s);
    }
    sessions = prices.flatMap(p => { const s = day.get(p.d); return s && s[1] > 0 ? [[p.d, s[0] / (100 * s[1]), p.c] as [string, number, number]] : [] });
  }
  const steps = brokerSteps(basis, sessions);
  if (!steps.length) return docs;
  return docs.map(doc => { const f = lotFactor(steps); return { ...doc, bl:scaledLots(doc.bl, doc.d, f), sl:scaledLots(doc.sl, doc.d, f) } });
}

/* EXEC-TERMINAL-FLOW-IND (user go 2026-10-30): the raw broker rows for the Flow indicators (calc/flow.ts FlowRows), one
   typed array per column, on the chart's candles (a weekly or monthly candle holds its sessions' rows). bf/sf are NaN in
   a file published before the transaction counts (the formulas that need them then give null). */
/* The check of 2026-12-23 (D19): on a weekly or monthly chart a candle holds several days, so its rows also carry their own
   day (`day`, YYYYMMDD): a period picked on the chart counts its own days, not the whole candles it touches */
export type DayRows = FlowRows & { day?: Int32Array };
export function flowRowsOf(docs: Columnar[], idx: Map<string, number>, N: number, days = false): DayRows {
  let n = 0;
  const codes = new Set<string>();
  for (const doc of docs) for (let k = 0; k < doc.d.length; k++) if (idx.has(doc.d[k])) { n++; codes.add(doc.b[k]) }
  const brokers = [...codes].sort(), at = new Map(brokers.map((b, k) => [b, k]));
  const R: DayRows = { n, N, t:new Int32Array(n), b:new Uint16Array(n), inv:new Uint8Array(n), brd:new Uint8Array(n),
    bv:new Float64Array(n), sv:new Float64Array(n), bl:new Float64Array(n), sl:new Float64Array(n), bf:new Float64Array(n), sf:new Float64Array(n),
    brokers, has:new Uint8Array(N), ...(days ? { day:new Int32Array(n) } : {}) };
  let j = 0;
  for (const doc of docs) {
    const { d, b, i: inv, m, bv, sv, bl, sl, bf, sf } = doc;
    for (let k = 0; k < d.length; k++) {
      const t = idx.get(d[k]); if (t === undefined) continue;
      R.t[j] = t; R.b[j] = at.get(b[k])!; R.inv[j] = investorIndex(inv[k]); R.brd[j] = boardIndex(m[k]);
      R.bv[j] = bv[k] || 0; R.sv[j] = sv[k] || 0; R.bl[j] = bl[k] || 0; R.sl[j] = sl[k] || 0;
      R.bf[j] = bf && bf[k] != null ? bf[k] : NaN; R.sf[j] = sf && sf[k] != null ? sf[k] : NaN;
      if (R.day) R.day[j] = dayNumber(d[k]);
      R.has[t] = 1; j++;
    }
  }
  return R;
}
const dayNumber = (d: string) => Number(d.slice(0, 10).replace(/-/g, ''));
/** the rows of the days from..to (dates, both included; no `to`: to the end) on the same candles; the rows as they are when
    they carry no day of their own (a daily chart: a row's candle is its day) */
export function rowsOfDays(R: DayRows, from: string, to: string | null): DayRows {
  if (!R.day) return R;
  const a = dayNumber(from), z = to ? dayNumber(to) : Infinity, keep: number[] = [];
  for (let k = 0; k < R.n; k++) if (R.day[k] >= a && R.day[k] <= z) keep.push(k);
  const pick = <T extends Int32Array | Uint16Array | Uint8Array | Float64Array>(x: T): T => { const o = new (x.constructor as any)(keep.length) as T; keep.forEach((k, j) => { o[j] = x[k] }); return o };
  const has = new Uint8Array(R.N); for (const k of keep) has[R.t[k]] = 1;
  return { n:keep.length, N:R.N, t:pick(R.t), b:pick(R.b), inv:pick(R.inv), brd:pick(R.brd), bv:pick(R.bv), sv:pick(R.sv), bl:pick(R.bl), sl:pick(R.sl), bf:pick(R.bf), sf:pick(R.sf),
    brokers:R.brokers, has, day:pick(R.day) };
}
/** the buffers of a FlowRows, to move it to the page without a copy */
export const flowBuffers = (R: DayRows): ArrayBuffer[] =>
  [R.t, R.b, R.inv, R.brd, R.bv, R.sv, R.bl, R.sl, R.bf, R.sf, R.has, ...(R.day ? [R.day] : [])].map(a => a.buffer as ArrayBuffer);

export const rowsOf = (doc: Columnar) => {
  const n = doc[doc.columns[0]].length;
  return Array.from({ length:n }, (_, i) => Object.fromEntries(doc.columns.map(c => [c, doc[c][i]])));
};

/** one job: the files read and answered stage by stage (`post`); `dl` downloads a file (the tests pass their own) */
export async function runJob(data: WorkerJob, post: (answer: WorkerAnswer, transfer?: Transferable[]) => void, dl: (f: FileRef) => Promise<Columnar> = download) {
    const download = dl;
    const { id, price, broker, events, tf, dates:onto, intraday, offset, priceFirst } = data;
    const fail = (err: any) => post({ id, type:'error', message:err?.message || 'The terminal could not read its data.', status:err?.status || 0,
      ...(typeof err?.code === 'string' ? { code:err.code } : {}), ...(typeof err?.detail === 'string' ? { detail:err.detail } : {}) });
    /* EXEC-TERMINAL-1026B F5 (user 2026-10-26: "dimuat di awal tahun, tapi setelah terload maka sistem akan otomatis meload
       seluruh data"): the broker files (about 98 % of a ticker's bytes) come newest first: the last RECENT years are read
       and answered (`broker`), then the older years follow by themselves and the whole history is answered
       (`brokerAll`). The price (about 0.03 MB for all years) is read at once: the chart keeps one fixed timeline. */
    const RECENT = 2;
    const recent = broker.slice(-RECENT), older = broker.slice(0, -RECENT);
    /* ERRORS M703 (the user's go 2026-12-14, item C): chart 2-4 of a multi-chart Terminal (`priceFirst`) downloads its
       broker and events files after its price, so its candles do not wait behind them (they share the browser's
       connections with chart 1's); chart 1 and the Terminal of one chart start them together, as before */
    let recentDocs!: Promise<Columnar[]>, eventDocs!: Promise<Columnar[]>;
    const startRest = () => { recentDocs = Promise.all(recent.map(download)); eventDocs = Promise.all(events.map(download));
      recentDocs.catch(() => {}); eventDocs.catch(() => {}) };      // read below, after the price; no unhandled rejection
    if (!priceFirst) startRest();
    let rows: PriceRow[], bars: PriceRow[] | undefined;
    try {
      const barDocs = intraday?.length ? Promise.all(intraday.map(download)) : null;
      barDocs?.catch(() => {});
      rows = priceRows(await Promise.all(price.map(download)));
      if (barDocs) bars = barRows(await barDocs, offset || 0);
    } catch (err) { return fail(err) }
    post({ id, type:'price', rows, ...(bars ? { bars } : {}) });
    if (priceFirst) startRest();
    /* ERRORS M1080: the events (a few KB) are answered as they come, not behind the broker rows: the chart gives them a rail
       of its own height. Their failure is still said after the broker rows (a failure ends the stages still waiting) */
    let eventsFailed: { err: unknown } | null = null;
    const eventsSaid = eventDocs.then(d => post({ id, type:'events', rows:d.flatMap(rowsOf), basis:basisRows(d) })).catch(err => { eventsFailed = { err } });
    /* ERRORS M1402: the lots' basis is in the events file (a few KB, asked with the broker files); one that cannot be read
       leaves the lots as loaded, and its failure is said below */
    const basisP = eventDocs.then(basisRows, () => [] as BasisRow[]);
    // the broker data goes on the daily sessions; weekly and monthly candles group them (an intraday chart maps the daily
    // figures onto its candles on the page, timeframe.ts dayOfCandles)
    const dates = onto || rows.map(r => r.d), groups = tf === 'W' || tf === 'M' ? buckets(dates, tf) : null;
    let latest: Columnar[];
    try {
      latest = await recentDocs;
      const b = brokerData(onPriceBasis(latest, await basisP, rows), dates, groups);
      post({ id, type:'broker', ...b }, [...b.combos.map(c => c.net.buffer), ...flowBuffers(b.flow)]);
    } catch (err) { return fail(err) }
    await eventsSaid;
    if (eventsFailed) fail((eventsFailed as { err: unknown }).err);
    try {
      const all = brokerData(onPriceBasis([...await Promise.all(older.map(download)), ...latest], await basisP, rows), dates, groups);
      post({ id, type:'brokerAll', ...all }, [...all.combos.map(c => c.net.buffer), ...flowBuffers(all.flow)]);
    } catch (err) { fail(err) }
    post({ id, type:'stats', files:stats.splice(0) });
}

/* the worker side; skipped when the module is imported by the tests */
const scope = globalThis as any;
if (typeof scope.WorkerGlobalScope !== 'undefined' && scope instanceof scope.WorkerGlobalScope) {
  scope.onmessage = (e: MessageEvent<WorkerJob>) => runJob(e.data, (answer, transfer = []) => scope.postMessage(answer, transfer));
}
