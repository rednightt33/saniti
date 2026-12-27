/* EXEC-MULTI-TIMEFRAME F3 (the user's go 2026-12-07, "A - jalankan"; UD172 B, UD174 A, UD176 A): one intraday
   timeframe of the Screener, a "frame", built from the publisher's `xsection/intraday-{tf}` file (publisher.py
   intraday_xsection_doc: the newest window_bars bars of every published ticker, IHSG included, ordered by ticker then
   time; `tickers` [{t, first, last, rows, ...}] in file order).

   - buildFrame (a builder thread): every ticker's rows through the backtest core's own rule (datafile.ts
     intradaySeries: four finite prices or the row is dropped, v a number or null, keys strictly increasing, keyed on the
     exchange's clock with the file's utc_offset_seconds), so the Screener and the Backtest read one bar the same way.
     A bar of a session after `through` (the daily publication's price_through) is left out: a screen evaluates at the
     last completed bar of session E (screen.ts ScreenFrame), and the frame holds nothing it may not read. The bars are
     written into shared buffers (one copy per replica, read by every compute thread), as the daily snapshot's are
     (snapshot.ts SnapshotDesc): about 44 bytes a bar.
   - windowStart (UD176 A): a ticker with window_bars rows or more had older bars cut by the window; its first key is
     where a value that reads the whole history starts (condition.ts WINDOW_START_IN_LOOKBACK). Fewer rows: the window
     holds its whole history, no remark.
   - FrameView (a compute thread): a ticker's bars as the core reads them (snapshot.ts TickerView over the frame's
     buffers, each ticker's keys made on its first request and kept for the frame's life on the thread).
   - frames.ts (the main thread) loads a frame on a builder thread when a request reads its timeframe, installs it on
     every compute thread and releases it (UD177, UD178 A).
   Nothing here is pre-warmed: a frame's series are computed for the request and kept in the thread's series LRU. */
import { DataError, intradaySeries } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { Columnar } from '../../edge-bff/backtest/src/core/datafile.ts';
import { dayOf, isIntradayTf } from '../../edge-bff/backtest/src/core/timekey.ts';
import type { DataVersions, TickerBars } from '../../edge-bff/screener/src/core/metrics.ts';
import { RESTART_HORIZON, daysFrom, restartIndex } from '../../edge-bff/screener/src/core/restart.ts';
import { INDEX_TICKER, TickerView, materialize } from './snapshot.ts';

/** The intraday file's name of a timeframe (publisher.py intraday_xsection_name; the state.json xsection key). */
export const frameFile = (tf: string): string => `intraday-${tf}`;
const FIELDS = ['O', 'H', 'L', 'C', 'V'] as const;
const integrity = (message: string, field: string) => new DataError('DATA_INTEGRITY', message, field);
const shared = <T extends Float64Array | Int32Array | Uint8Array>(Kind: { new(b: SharedArrayBuffer): T; BYTES_PER_ELEMENT: number }, n: number): T =>
  new Kind(new SharedArrayBuffer(Math.max(1, n) * Kind.BYTES_PER_ELEMENT));

/** One frame (structured-cloneable; the buffers are shared, not copied). Its bars are read with snapshot.ts's helpers
    (the same layout as SnapshotDesc's bars: `dates` the frame's keys). */
export interface FrameDesc {
  /** the frame's identity: the file's sha256 and the session it is read through */
  fid: string;
  timeframe: string;
  sha256: string;
  through: string;
  bars_per_year: number | null;
  window_bars: number;
  utc_offset_seconds: number;
  tickers: string[];                 // the file's tickers that have a bar through `through`, file order
  index: number;                     // IHSG's position in `tickers`, -1 when it has no bar of the timeframe
  offsets: Int32Array;               // ticker j's bars are [offsets[j], offsets[j + 1])
  O: Float64Array; H: Float64Array; L: Float64Array; C: Float64Array; V: Float64Array;   // V: NaN = null
  T: Int32Array;                     // index into `dates`
  dates: string[];                   // every key of any ticker, ascending
  missing: Uint8Array;               // per ticker: bit k set = FIELDS[k] has no finite non-zero value (snapshot.ts's rule)
  windowStart: (string | null)[];    // per ticker: its first key when the window cut older bars (UD176 A)
  /** the file's `sessions` (the quality table's failed and before-depth sessions inside its span), as published; the
      data status shows them (the Backtest does not drop them either) */
  sessions: { incomplete: string[]; before_depth: string[] };
  stats: { tickers: number; bars: number; dropped: number; after: number; bytes: number };
}

interface FrameEntry { t: string; rows: number; first: unknown; last: unknown }
/** The file's tickers list, checked against its rows (each entry's rows run in file order and sum to the file). */
function frameEntries(doc: Columnar, tf: string): FrameEntry[] {
  const list = doc.tickers;
  if (!Array.isArray(list)) throw integrity(`The ${frameFile(tf)} file has no tickers list.`, frameFile(tf));
  let sum = 0;
  const seen = new Set<string>();
  for (const e of list as FrameEntry[]) {
    if (!e || typeof e.t !== 'string' || !e.t || !Number.isInteger(e.rows) || e.rows < 0 || seen.has(e.t))
      throw integrity(`The ${frameFile(tf)} file's tickers list holds an entry that is not {t, rows} of a new ticker: ${JSON.stringify(e).slice(0, 120)}.`, frameFile(tf));
    seen.add(e.t); sum += e.rows;
  }
  const n = (doc.t as unknown[] | undefined)?.length ?? -1;
  if (sum !== n) throw integrity(`The ${frameFile(tf)} file's tickers list counts ${sum} rows; the file has ${n}.`, frameFile(tf));
  return list as FrameEntry[];
}

/** An `intraday-{tf}` document -> the frame of the stocks the daily snapshot lists (`known`) and IHSG, through session
    `through`. Throws DataError for anything the publisher cannot have written. */
export function buildFrame(doc: Columnar, sha256: string, through: string, known: ReadonlySet<string>): FrameDesc {
  const tf = doc.timeframe;
  if (doc.dataset !== 'intraday' || typeof tf !== 'string' || !isIntradayTf(tf)) throw integrity(`The file is not an intraday cross-section (dataset ${JSON.stringify(doc.dataset)}, timeframe ${JSON.stringify(tf)}).`, 'intraday');
  const name = frameFile(tf);
  for (const c of ['t', 'ts', 'o', 'h', 'l', 'c', 'v']) if (!doc.columns.includes(c) || !Array.isArray(doc[c])) throw integrity(`The ${name} file has no column ${c}.`, name);
  const offset = doc.utc_offset_seconds, windowBars = doc.window_bars;
  if (!Number.isInteger(offset)) throw integrity(`The ${name} file has no utc_offset_seconds.`, name);
  if (!Number.isInteger(windowBars) || (windowBars as number) < 1) throw integrity(`The ${name} file has no window_bars.`, name);
  const perYear = typeof doc.bars_per_year === 'number' && Number.isFinite(doc.bars_per_year) && doc.bars_per_year > 0 ? doc.bars_per_year : null;
  const entries = frameEntries(doc, tf);
  const col = (c: string) => doc[c] as unknown[];
  const tCol = col('t');
  // pass 1: each kept ticker's bars by the backtest core's rule, cut at `through`
  const kept: { t: string; s: ReturnType<typeof intradaySeries>; cut: boolean }[] = [];
  let at = 0, dropped = 0, after = 0, N = 0;
  for (const e of entries) {
    const from = at; at += e.rows;
    if (!(e.t === INDEX_TICKER || known.has(e.t)) || !e.rows) continue;
    for (let i = from; i < at; i++) if (tCol[i] !== e.t) throw integrity(`The ${name} file's rows ${from + 1}-${at} are not all ${e.t}, as its tickers list says.`, e.t);
    const slice = (c: string) => col(c).slice(from, at);
    let s: ReturnType<typeof intradaySeries>;
    try {
      s = intradaySeries(e.t, tf, [{ schema_version: 1, dataset: 'intraday', timeframe: tf, columns: ['t', 'o', 'h', 'l', 'c', 'v'], t: slice('ts'), o: slice('o'), h: slice('h'), l: slice('l'), c: slice('c'), v: slice('v') }], offset as number);
    } catch (err) {
      // every row of the ticker lacks a price: the ticker has no bar of the timeframe (the core's rule), not a broken file
      if (err instanceof DataError && err.code === 'DATA_MISSING') { dropped += e.rows; continue }
      throw err;
    }
    dropped += s.dropped;
    let n = s.dates.length;
    while (n && dayOf(s.dates[n - 1]) > through) n--;
    after += s.dates.length - n;
    if (!n) continue;
    if (n < s.dates.length) { s.dates.length = n; for (const k of FIELDS) (s.bars[k] as unknown[]).length = n }
    kept.push({ t: e.t, s, cut: e.rows >= (windowBars as number) });
    N += n;
  }
  // UD670: a stock back after a long suspension starts again on every timeframe (restart.ts); the market's days are IHSG's here
  const market = kept.find(k => k.t === INDEX_TICKER)?.s.dates ?? [];
  if (market.length) for (const k of kept) {
    if (k.t === INDEX_TICKER) continue;
    const back = restartIndex(k.s.dates, market);
    if (!back || daysFrom(k.s.dates, back) >= RESTART_HORIZON) continue;
    k.s.dates.splice(0, back);
    for (const f of FIELDS) (k.s.bars[f] as unknown[]).splice(0, back);
    N -= back; k.cut = false;                                  // its first bar is the day it came back, not where the window cuts
  }
  // pass 2: the shared buffers
  const K = kept.length;
  const offsets = shared(Int32Array, K + 1), O = shared(Float64Array, N), H = shared(Float64Array, N), L = shared(Float64Array, N),
    C = shared(Float64Array, N), V = shared(Float64Array, N), Tix = shared(Int32Array, N), missing = shared(Uint8Array, K);
  const keyIds = new Map<string, number>(), keys: string[] = [];
  const windowStart: (string | null)[] = [];
  let w = 0;
  kept.forEach(({ s, cut }, j) => {
    offsets[j] = w;
    const n = s.dates.length, b = s.bars;
    let mask = 0;
    for (let k = 0; k < FIELDS.length; k++) {
      const xs = b[FIELDS[k]];
      let has = false;
      for (let i = 0; i < n && !has; i++) { const v = xs[i]; has = typeof v === 'number' && Number.isFinite(v) && v !== 0 }
      if (!has) mask |= 1 << k;
    }
    missing[j] = mask;
    for (let i = 0; i < n; i++) {
      O[w + i] = b.O[i] as number; H[w + i] = b.H[i] as number; L[w + i] = b.L[i] as number; C[w + i] = b.C[i] as number;
      const v = b.V[i]; V[w + i] = v === null || v === undefined ? NaN : v as number;
      const d = s.dates[i];
      let id = keyIds.get(d);
      if (id === undefined) { id = keys.length; keyIds.set(d, id); keys.push(d) }
      Tix[w + i] = id;
    }
    windowStart.push(cut ? s.dates[0] : null);
    w += n;
  });
  offsets[K] = w;
  // keys ascending (they sort as times, timekey.ts): renumber T to the sorted order
  const order = keys.map((k, i) => [k, i] as const).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  const rank = new Int32Array(keys.length);
  order.forEach(([, i], r) => { rank[i] = r });
  for (let i = 0; i < N; i++) Tix[i] = rank[Tix[i]];
  const tickers = kept.map(k => k.t);
  const bytes = N * (5 * 8 + 4) + (K + 1) * 4 + K;
  const sess = (doc.sessions ?? {}) as Record<string, unknown>;
  const dateList = (v: unknown) => Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x <= through) : [];
  return {
    fid: `${sha256}:${through}`, timeframe: tf, sha256, through, bars_per_year: perYear, window_bars: windowBars as number,
    utc_offset_seconds: offset as number, tickers, index: tickers.indexOf(INDEX_TICKER), offsets, O, H, L, C, V, T: Tix,
    dates: order.map(([k]) => k), missing, windowStart,
    sessions: { incomplete: dateList(sess.incomplete), before_depth: dateList(sess.before_depth) }, stats: { tickers: K, bars: N, dropped, after, bytes },
  };
}

/** A compute thread's view of one frame: a ticker's bars (TickerView over the shared buffers: the core's Calc, lazy
    columns, missingInput from the frame's mask), IHSG's bars, the frame's data version and the mean bars per ticker (the
    cost model's length). It holds no series cache: a request computes a frame's series into the thread's series LRU of
    the snapshot it runs on (run.ts screenEnv; SCREENER_CACHE_BYTES is not raised for the frames, measured 2026-12-07,
    verification/screener/intraday_memory/RESULTS.md): an entry's key carries the frame's own data version, the file's
    sha256 (metrics.ts seriesKey), so a daily and an intraday series of one ticker never share an entry, and an intraday
    entry is never pinned (the LRU evicts it first). */
export class FrameView {
  readonly desc: FrameDesc;
  readonly dv: DataVersions;
  readonly index: TickerBars | undefined;
  readonly avgBars: number;
  private position = new Map<string, number>();
  private dates: (readonly string[] | undefined)[];
  constructor(desc: FrameDesc, screenerEngine: string) {
    this.desc = desc;
    this.dv = { price_data: desc.sha256, screener_engine: screenerEngine };
    desc.tickers.forEach((t, j) => this.position.set(t, j));
    this.dates = new Array(desc.tickers.length);
    this.index = desc.index >= 0 ? materialize(desc, desc.index) : undefined;
    this.avgBars = frameAvgBars(desc);
  }
  has(ticker: string): boolean { return this.position.has(ticker) }
  /** A request's view of one ticker on the frame (its Calc's memo reports to `reuse`, the thread's meter of reused
      work, as a daily view's does); undefined when it has no bar here. */
  view(ticker: string, reuse?: ConstructorParameters<typeof TickerView>[5]): TickerView | undefined {
    const j = this.position.get(ticker);
    if (j === undefined) return undefined;
    const d = this.desc, a = d.offsets[j], n = d.offsets[j + 1] - a;
    let dates = this.dates[j];
    if (!dates) { const T = new Array<string>(n); for (let i = 0; i < n; i++) T[i] = d.dates[d.T[a + i]]; this.dates[j] = dates = T }
    return new TickerView(d, j, dates, undefined, undefined, reuse);
  }
  /** The ticker's first key when the window cut older bars (UD176 A), else undefined. */
  windowStart(ticker: string): string | undefined {
    const j = this.position.get(ticker);
    return j === undefined ? undefined : this.desc.windowStart[j] ?? undefined;
  }
}
/** The mean bars per ticker of a frame (the cost model's length of a series computed on it). */
export const frameAvgBars = (d: Pick<FrameDesc, 'tickers' | 'stats'>): number => d.tickers.length ? d.stats.bars / d.tickers.length : 0;
