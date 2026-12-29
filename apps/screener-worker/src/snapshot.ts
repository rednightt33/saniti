/* The snapshot: one rack publication in memory (report TARGET ARCHITECTURE 6.5, 6.7; MULTI-USER SCALE AND COST 6d.2,
   6d.4). Built once per publication on the builder thread, shared by every compute thread, never written anywhere.

   Built from (refresh.ts hands the decoded files over):
   - the `price` xsection file: columns t,d,o,h,l,c,v ordered by ticker then date and `tickers: [{t, pack_sha256, first,
     last, rows}]` in file order (apps/terminal-publisher/publisher.py xsection_price_doc). Each ticker's slice becomes a
     document of the pack's shape and goes through the backtest core's priceSeries, so the Terminal's and the
     Backtest's row rules apply unchanged (a row without four finite prices is dropped); the slice must hold exactly its
     entry's rows, first and last dates, and the entries must cover the columns in ticker order (else DATA_INTEGRITY);
   - the `actions` xsection file: columns t, d, type, ratio_old, ratio_new (+ amount_per_share, currency for Phase 2);
     a superset (every action since the first price year, publisher decision 1), so the price-break rule's bounds are
     applied by universe.ts distortionRemarks (EXEC-PRICE-DISTORTION, pricecheck.ts) with engine.ts ADJUSTED_HISTORY_BOUNDARY;
     the optional column `basis` (EXEC-PRICE-DISTORTION D-5, R1: the broker lot basis of a price action inside the
     broker window, publisher.py action_basis_column) gives desc.flowBasis, per ticker the ex dates inside the loaded
     broker window whose lots are not on one basis (universe.ts flowBasisDates); a file without it (R2) marks every such
     action, as a status the publisher did not measure;
   - the reference file ref/tickers.json.gz (name, type, sector, industry; TerminalClient.reference): every ticker of
     the price file must be in it (fixed key, ERRORS M250 class), else the refresh fails.
   Versions: price_data = datafile.dataVersion over (ticker, 'price', pack_sha256) of every ticker of the price file
   (6.5, the Backtest's inputs for price). E = state.json price_through (6.5 As-of policy).

   Memory layout (6.4 "one copy of the bars per replica"; TEST PLAN 10b.1 "typed views"): the bars of every ticker sit
   once in SharedArrayBuffer columns (O, H, L, C, V as Float64Array, V's null as NaN: priceSeries keeps a volume finite
   or null, so the encoding is lossless; T as Int32 indexes into one date table). F never runs on a typed view: a
   ticker's bars are materialized back into plain arrays equal value for value to priceSeries' (materialize), so every
   formula sees exactly what the Backtest's would (typed_views.test.ts holds the round trip and F bit for bit). The
   pre-warmed series (the 53 indicators at registry.ts startParams, 76 outputs, the core's declared derived series of
   the default cards (condition.ts declaredDerivedSeries), plus every series the presets name)
   are tails of tailLength(SCREENER_WITHIN_MAX) bars per (series, ticker) in one shared Float64Array, written by the
   pre-warm through the one series() path (metrics.ts) and installed in each thread's SeriesCache as pinned views.
   snapshot_digest = sha256 over the series keys, the tickers and every tail and its header (6.7 Auditability): two
   replicas at one publication log the same digest.
   EXEC-SCREENER-FLOW-CANDLES P4 (user 2026-11-07; verification/screener/P4_BROKER_DAYS.md section 3): the optional
   broker day files beside the Phase 1 files, decoded and stored once per replica by broker.ts (desc.broker: shared
   columns per ticker of this snapshot; a ticker without price is not loaded); versions.flow_data, data.flow_through
   and data.broker_window come from it, and sid names flow_data, so a change of the broker days alone is another
   snapshot (its own caches, never the previous one's answers).
   EXEC-SCREENER-FLOW-CANDLES P5a (verification/screener/P5_FLOW.md section 1): a request's view of a ticker
   (TickerView.flow) gives the core's flow series (flowmetrics.ts) the ticker's broker rows of the loaded window
   (brokerRows), the brokers' classification of the reference file `brokers` (desc.brokerClasses, read by the refresh
   beside `tickers`; FL34) and the thread's memo of computeFlow answers (one call per ticker, indicator and parameters
   per snapshot, FLOW_MEMO_KEEP of them). Flow series are computed on request, never pinned (the pre-warm views have no
   broker rows).
   EXEC-SCREENER-STOCK-LISTS (user 2026-11-09): the reference file `stock_lists` as the refresh read it
   (SnapshotReference.stockLists, stocklists.ts): each universe row carries the codes of the indices and groups it is a
   current member of (row.indices, row.groups), restricted to this snapshot's listed stocks, and desc.stockLists is the
   catalog's block (each list with its listed stocks, or REQUIRES_DATA with the reason); its sha256 is part of
   referenceHash, so a changed file is another snapshot (sid) and a refresh rebuilds on it. */
import crypto from 'node:crypto';
import { DataError, dataVersion, priceSeries } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { Columnar } from '../../edge-bff/backtest/src/core/datafile.ts';
import { ADJUSTED_HISTORY_BOUNDARY } from '../../edge-bff/backtest/src/core/engine.ts';
import { byTicker } from '../../edge-bff/backtest/src/core/signals.ts';
import { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import type { Bars } from '../../edge-bff/terminal/src/calc/indicators.ts';
import type { BrokerRef, DataStatus, Grouping, MetricRef, PatternRef, PriceBreakRemark, RowRemark, StockListsBlock, UniverseRow, Versions } from '../../edge-bff/screener/src/core/contract.ts';
import { METRICS_CATALOG } from '../../edge-bff/screener/src/core/catalog.ts';
import type { PresetDefinition } from '../../edge-bff/screener/src/core/catalog.ts';
import { bindCondition, declaredDerivedSeries } from '../../edge-bff/screener/src/core/condition.ts';
import type { XsectionNeed } from '../../edge-bff/screener/src/core/condition.ts';
import { SeriesCache, resolveSeries, scanMissingInput, series, seriesKey, tickerCalc, universeAttributes } from '../../edge-bff/screener/src/core/metrics.ts';
import type { DataVersions, ResolvedSeries, Tail, TickerBars, TickerCalc } from '../../edge-bff/screener/src/core/metrics.ts';
import type { BarField, ParamOptions } from '../../edge-bff/screener/src/core/registry.ts';
import { INDICATORS, startParams } from '../../edge-bff/screener/src/core/registry.ts';
import { resolveSignal } from '../../edge-bff/screener/src/core/transforms.ts';
import { RESTART_HORIZON, restartIndex } from '../../edge-bff/screener/src/core/restart.ts';
import { evaluationBar, round12 } from '../../edge-bff/screener/src/core/evaluate.ts';
import { returnRankAll } from '../../edge-bff/screener/src/core/xsection.ts';
import { distortionRemarks, flowBasisDates } from '../../edge-bff/screener/src/core/universe.ts';
import type { ActionRow } from '../../edge-bff/screener/src/core/universe.ts';
import type { TickerReference } from '../../backtest-worker/src/terminal.ts';
import { brokerFlowData, brokerRowsOf, brokerWindowOf, buildBrokerStore } from './broker.ts';
import { readsFlow } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { readsFrames } from '../../edge-bff/backtest/src/core/registry.ts';
import type { FlowBindContext, TickerFlow, TradeDaysLike } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import type { FlowOut } from '../../edge-bff/terminal/src/calc/flow.ts';
import type { BrokerDay, BrokerRows, BrokerStats, BrokerStore } from './broker.ts';
import { stockListsOf } from './stocklists.ts';
import type { StockListsRef } from './stocklists.ts';

export const INDEX_TICKER = 'IHSG';
export const PRICE_FILE = 'price';
export const ACTIONS_FILE = 'actions';
/** The required xsection files (report 6.5 "Phase 1 files"), the one list of them: the refresh requires these (P4 reads
    the optional broker days beside them, broker.ts), the builder decodes each into BuildInput (thread.ts), and a metric
    counts as available only over a file of this list (catalog.ts metricAvailability), never one the index merely names. */
export const PHASE1_FILES = [PRICE_FILE, ACTIONS_FILE] as const;
export type ReadFile = typeof PHASE1_FILES[number];
/** EXEC-MCAP M5-4 (the user 2026-12-14: MC1 "1A", MC7, "Bangun sektor dan screener dulu"): the files read when the
    publication indexes them and never required: a publication without one builds as before and the metrics over it
    stay REQUIRES_DATA (catalog.ts metricAvailability reads `read`, which names them only when they were read). `mcap`:
    each stock's market cap at the newest market date (publisher.py xsection_mcap_doc), the universe row's cap. */
export const MCAP_FILE = 'mcap';
/** EXEC-TRADE-FLOW-IND: `tradeflow`: every stock's trade flow of the newest sessions (publisher.py xsection_tradeflow_doc),
    the data of the Flow indicators that need it (flowRegistry.json `needs: trade_flow`); without it they stay
    REQUIRES_DATA (flowContextOf tradeFlow). */
export const TRADEFLOW_FILE = 'tradeflow';
export const OPTIONAL_FILES = [MCAP_FILE, TRADEFLOW_FILE] as const;
export type OptionalFile = typeof OPTIONAL_FILES[number];
/** The files a refresh reads from a publication's index: every required one and the optional ones it indexes. */
export const filesToRead = (index: Readonly<Record<string, unknown>>): (ReadFile | OptionalFile)[] =>
  [...PHASE1_FILES, ...OPTIONAL_FILES.filter(n => Object.prototype.hasOwnProperty.call(index, n))];

/** One state.json xsection index entry as terminal-api serves it (bucket.py xsection_index). */
export interface IndexEntry { key: string; sha256: string; bytes: number; rows: number; as_of: string | null }
/** terminal-api GET /state (bucket.py STATE_FIELDS). */
export interface PublicationState {
  finished_at: string; price_through: string | null; broker_through: string | null; broker_behind_sessions: number | null;
  xsection: Record<string, IndexEntry> | null;
  /** EXEC-MULTI-TIMEFRAME F3: state.json `intraday` (terminal-api bucket.py intraday_index), per intraday-{tf} file its
      newest session, bars a year and window; absent or null before the publisher writes it */
  intraday?: Record<string, IntradayMeta> | null;
}
export interface IntradayMeta { through: string | null; bars_per_year: number | null; window_bars: number | null }
/** One entry of the price file's `tickers` list. */
export interface TickerEntry { t: string; pack_sha256: string; first: string; last: string; rows: number }

/* ---- the descriptor (structured-cloneable; the buffers are shared, not copied) ---------------------------------- */
export interface SnapshotDesc {
  sid: string;                       // this snapshot's identity: price_data, the actions and reference contents, flow_data and the sha256 of every file read
  versions: Omit<Versions, 'definition_hash'>;
  data: Omit<DataStatus, 'refresh'>;
  finished_at: string;
  tailLength: number;
  tickers: string[];                 // every ticker of the price file, in file order (IHSG included)
  index: number;                     // IHSG's position in `tickers`
  offsets: Int32Array;               // ticker j's bars are [offsets[j], offsets[j + 1])
  O: Float64Array; H: Float64Array; L: Float64Array; C: Float64Array; V: Float64Array;   // V: NaN = null
  T: Int32Array;                     // index into `dates`
  dates: string[];                   // every date of any ticker, ascending
  missing: Uint8Array;               // per ticker: bit k set = BAR_FIELDS[k] has no finite non-zero value (metrics.ts missingInput at its last bar)
  rows: UniverseRow[];               // the listed stocks (GET /universe), ticker order, hidden ones included
  series: { ref: MetricRef; key: string }[];   // the pinned (pre-warmed) series, in order; key: metrics.ts seriesKey
  tails: Float64Array;               // (s * tickers + j) * tailLength: the tail's values (n - from of them)
  tailMeta: Int32Array;              // (s * tickers + j) * 4: n, from, firstValid, lastValid
  digest: string | null;             // set by the pre-warm's last step (snapshotDigest)
  broker: BrokerStore;               // P4: the loaded broker days (broker.ts), per ticker of `tickers`
  brokerClasses: Record<string, string>;   // P5a: broker code -> classification (reference file `brokers`; {} when not published)
  brokerList: BrokerRef[];                 // EXEC-SCREENER-BROKER-PICK: code, name, domicile of the same file (catalog data.brokers)
  stockLists: StockListsBlock;             // EXEC-SCREENER-STOCK-LISTS: catalog stock_lists (REQUIRES_DATA without a readable file)
  older?: Record<string, number>;          // of a stock whose bars start again (restarts): how many were before; its age counts them (ERRORS M1625)
  restarts: Record<string, string>;        // UD670: ticker -> its first bar after a suspension of more than RESTART_GAP market days (restart.ts), whatever its age
  flowBasis: Record<string, string[]>;     // EXEC-PRICE-DISTORTION D-5: ticker -> ex dates whose lots are not on one basis (universe.ts flowBasisDates)
  unusable: string[];                      // EXEC-MCAP check D-02: optional files read but refused by their check (left out; their metrics not available)
  trade: TradeStore | null;                // EXEC-TRADE-FLOW-IND: the stocks' trade flow of the file `tradeflow` (null: not published, or refused by its check)
}
/** EXEC-TRADE-FLOW-IND: the trade flow of every ticker of `tickers` on the file's sessions, a grid ticker x session in
    shared buffers (cell j * dates.length + k): has 1 where the file has a row, the six measures (a count the file lacks
    NaN). About 0.4 MB per 1,000 tickers and 60 sessions. */
export interface TradeStore { dates: string[]; has: Uint8Array; bv: Float64Array; sv: Float64Array; bl: Float64Array; sl: Float64Array; bf: Float64Array; sf: Float64Array }
const TRADE_COLUMNS = ['t', 'd', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'] as const;
/** The `tradeflow` file as a TradeStore, checked as the publisher writes it (dataset xsection, the eight columns of one
    length, a ticker and a date per row, no ticker and date twice, Rupiah and lots finite and not negative, a count a
    whole number or null); null without the file. A ticker the snapshot does not hold is left out. */
export function tradeStore(doc: Columnar | undefined, tickers: readonly string[]): TradeStore | null {
  if (!doc) return null;
  const bad = (m: string) => integrity(m, TRADEFLOW_FILE);
  if (doc.dataset !== undefined && doc.dataset !== 'xsection') throw bad(`The tradeflow file is a ${String(doc.dataset)} file, not xsection.`);
  for (const c of TRADE_COLUMNS) if (!doc.columns.includes(c) || !Array.isArray(doc[c])) throw bad(`The tradeflow file has no column ${c}.`);
  const col = (c: string) => doc[c] as unknown[], t = col('t'), d = col('d'), n = t.length;
  for (const c of TRADE_COLUMNS) if (col(c).length !== n) throw bad(`The tradeflow file's columns t and ${c} differ in length.`);
  for (let k = 0; k < n; k++) if (typeof t[k] !== 'string' || typeof d[k] !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d[k] as string)) throw bad(`The tradeflow file's row ${k + 1} has no ticker or no date (${JSON.stringify(t[k])}, ${JSON.stringify(d[k])}).`);
  const dates = [...new Set(d as string[])].sort(), D = dates.length, at = new Map(dates.map((x, k) => [x, k])), pos = new Map(tickers.map((x, j) => [x, j])), T = tickers.length;
  const S: TradeStore = { dates, has: shared(Uint8Array, T * D), bv: shared(Float64Array, T * D), sv: shared(Float64Array, T * D), bl: shared(Float64Array, T * D),
    sl: shared(Float64Array, T * D), bf: shared(Float64Array, T * D), sf: shared(Float64Array, T * D) };
  const seen = new Set<string>();
  for (let k = 0; k < n; k++) {
    const key = `${t[k]}|${d[k]}`;
    if (seen.has(key)) throw bad(`The tradeflow file has ${String(t[k])} on ${String(d[k])} twice.`);
    seen.add(key);
    const amount = (c: 'bv' | 'sv' | 'bl' | 'sl') => { const x = col(c)[k]; if (typeof x !== 'number' || !Number.isFinite(x) || x < 0) throw bad(`The tradeflow file's row ${k + 1} has ${c} ${JSON.stringify(x)}, not a number of 0 or more.`); return x };
    const count = (c: 'bf' | 'sf') => { const x = col(c)[k]; if (x === null) return NaN; if (typeof x !== 'number' || !Number.isInteger(x) || x < 0) throw bad(`The tradeflow file's row ${k + 1} has ${c} ${JSON.stringify(x)}, not a whole number of 0 or more or null.`); return x };
    const bv = amount('bv'), sv = amount('sv'), bl = amount('bl'), sl = amount('sl'), bf = count('bf'), sf = count('sf');
    const j = pos.get(t[k] as string); if (j === undefined) continue;
    const i = j * D + at.get(d[k] as string)!;
    S.has[i] = 1; S.bv[i] = bv; S.sv[i] = sv; S.bl[i] = bl; S.sl[i] = sl; S.bf[i] = bf; S.sf[i] = sf;
  }
  return S;
}
/** One ticker's trade flow sessions as the core reads them (flowmetrics.ts TradeDaysLike), or undefined when the store
    has none for it. */
export function tradeDaysOf(S: TradeStore | null, j: number): TradeDaysLike | undefined {
  if (!S) return undefined;
  const D = S.dates.length, o = j * D, idx: number[] = [];
  for (let k = 0; k < D; k++) if (S.has[o + k]) idx.push(k);
  if (!idx.length) return undefined;
  const cut = (a: Float64Array) => Float64Array.from(idx, k => a[o + k]);
  return { dates: idx.map(k => S.dates[k]), bv: cut(S.bv), sv: cut(S.sv), bl: cut(S.bl), sl: cut(S.sl), bf: cut(S.bf), sf: cut(S.sf) };
}
/** The reference the refresh hands the build: the tickers file, and (P5a) the brokers' classification of the reference
    file `brokers` (code -> IDX_Broker_Profile class, as the Terminal reads it), absent when it could not be read; and
    (EXEC-SCREENER-STOCK-LISTS) the lists of the reference file `stock_lists`, or the reason they are not available
    (absent: as not indexed). */
export type SnapshotReference = TickerReference & { brokerClasses?: Record<string, string>; brokerList?: BrokerRef[]; stockLists?: StockListsRef };
const FIELDS = ['O', 'H', 'L', 'C', 'V'] as const;

const integrity = (message: string, field = 'price') => new DataError('DATA_INTEGRITY', message, field);
const shared = <T extends Float64Array | Int32Array | Uint8Array>(Kind: { new(b: SharedArrayBuffer): T; BYTES_PER_ELEMENT: number }, n: number): T =>
  new Kind(new SharedArrayBuffer(Math.max(1, n) * Kind.BYTES_PER_ELEMENT));
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/* ---- groupings (the Backtest's rule; catalog.ts groupingsOf is in a backtest-worker file the image does not carry,
   so the same rule is written here over the same TickerReference and a test holds the two equal) ----------------- */
export function groupingsOf(ref: TickerReference): Grouping[] {
  const stocks = ref.tickers.filter(r => r.type === 'stock');
  return ref.groupings.map(key => {
    const counts = new Map<string, number>();
    let unclassified = 0;
    for (const r of stocks) {
      const v = r.groups[key];
      if (v === null || v === undefined) unclassified++;
      else counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    return { key, values: [...counts.keys()].sort(byTicker).map(value => ({ value, tickers: counts.get(value) as number })), unclassified };
  });
}
/** A content hash of the reference file as read (rows in file order), to tell a changed reference on an unchanged index. */
export const referenceHash = (ref: SnapshotReference): string =>
  crypto.createHash('sha256').update(JSON.stringify([ref.groupings, ref.tickers.map(r => [r.ticker, r.name, r.type, ref.groupings.map(g => r.groups[g] ?? null)]),
    // P5a: the brokers' classification too (a changed class changes FL34, so it is another snapshot); absent: as before
    ...(ref.brokerClasses ? [Object.entries(ref.brokerClasses).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)] : []),
    // EXEC-SCREENER-STOCK-LISTS: the stock-lists file's content key (a changed membership is another snapshot); absent or
    // not available: as before
    ...(ref.stockLists && 'sha256' in ref.stockLists ? [['stock_lists', ref.stockLists.sha256]] : [])])).digest('hex').slice(0, 16);

/* ---- decoding ---------------------------------------------------------------------------------------------------- */

/** The price file's `tickers` entries, checked: an object list in strictly increasing ticker order with a 64-hex
    pack_sha256, ISO first and last dates and whole rows >= 1 whose sum is the column length. */
export function tickerEntries(doc: Columnar): TickerEntry[] {
  const list = (doc as { tickers?: unknown }).tickers;
  if (!Array.isArray(list) || !list.length) throw integrity('The price file has no tickers list.');
  let prev = '', total = 0;
  const out = list.map((e: any, k: number): TickerEntry => {
    if (!e || typeof e.t !== 'string' || !/^[A-Z0-9]{1,12}$/.test(e.t) || typeof e.pack_sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(e.pack_sha256)
      || !isDate(e.first) || !isDate(e.last) || !Number.isSafeInteger(e.rows) || e.rows < 1)
      throw integrity(`The price file's tickers entry ${k + 1} is not {t, pack_sha256, first, last, rows}.`);
    if (prev && !(e.t > prev)) throw integrity(`The price file's tickers are not in ticker order (${e.t} after ${prev}).`);
    prev = e.t; total += e.rows;
    return { t: e.t, pack_sha256: e.pack_sha256, first: e.first, last: e.last, rows: e.rows };
  });
  if (total !== (doc.t as unknown[]).length) throw integrity(`The price file's tickers list counts ${total} rows; its columns hold ${(doc.t as unknown[]).length}.`);
  return out;
}

/** The actions file's rows by ticker (universe.ts ActionRow), checked. The optional `basis` column (EXEC-PRICE-DISTORTION
    D-5) is a status text or null per row; without the column the rows carry no basis (R2). The optional `basis_step`
    column (check C1207 B01) is a date or null per row: the session the action's broker lots change basis on. */
export function actionsByTicker(doc: Columnar): Map<string, ActionRow[]> {
  for (const c of ['t', 'd', 'type', 'ratio_old', 'ratio_new']) if (!doc.columns.includes(c)) throw integrity(`The actions file has no column ${c}.`, 'actions');
  const [t, d, type, ro, rn] = ['t', 'd', 'type', 'ratio_old', 'ratio_new'].map(c => doc[c] as unknown[]);
  const ap = doc.columns.includes('amount_per_share') ? doc.amount_per_share as unknown[] : null;
  const bs = doc.columns.includes('basis') ? doc.basis as unknown[] : null;
  if (bs && (!Array.isArray(bs) || bs.length !== t.length)) throw integrity(`The actions file's basis column holds ${Array.isArray(bs) ? bs.length : 'no'} values for ${t.length} rows.`, 'actions');
  const st = doc.columns.includes('basis_step') ? doc.basis_step as unknown[] : null;
  if (st && (!Array.isArray(st) || st.length !== t.length)) throw integrity(`The actions file's basis_step column holds ${Array.isArray(st) ? st.length : 'no'} values for ${t.length} rows.`, 'actions');
  const out = new Map<string, ActionRow[]>();
  const num = (v: unknown, k: number, c: string) => {
    if (v === null) return null;
    if (typeof v !== 'number' || !Number.isFinite(v)) throw integrity(`The actions file's row ${k + 1} has ${c} ${JSON.stringify(v)}, not a number or null.`, 'actions');
    return v;
  };
  for (let k = 0; k < t.length; k++) {
    if (typeof t[k] !== 'string' || !t[k] || !isDate(d[k]) || typeof type[k] !== 'string')
      throw integrity(`The actions file's row ${k + 1} is not a ticker, an ex date and a type.`, 'actions');
    if (bs && bs[k] !== null && typeof bs[k] !== 'string') throw integrity(`The actions file's row ${k + 1} has basis ${JSON.stringify(bs[k])}, not a status or null.`, 'actions');
    if (st && st[k] !== null && !isDate(st[k])) throw integrity(`The actions file's row ${k + 1} has basis_step ${JSON.stringify(st[k])}, not a date or null.`, 'actions');
    const row: ActionRow = { ticker: t[k] as string, type: type[k] as string, ex_date: d[k] as string, ratio_old: num(ro[k], k, 'ratio_old'), ratio_new: num(rn[k], k, 'ratio_new'),
      ...(ap ? { amount_per_share: num(ap[k], k, 'amount_per_share') } : {}),   // a rights issue's exercise price (EXEC-PRICE-DISTORTION)
      ...(bs ? { basis: bs[k] as string | null } : {}),                         // the broker lot basis (D-5)
      ...(st && st[k] !== null ? { basis_step: st[k] as string } : {}) };      // its broker step (C1207 B01)
    let list = out.get(row.ticker);
    if (!list) out.set(row.ticker, list = []);
    list.push(row);
  }
  return out;
}

/** The pack-shaped document of one ticker's slice (publisher.py price_pack_doc), for priceSeries. */
function sliceDoc(doc: Columnar, e: TickerEntry, at: number): Columnar {
  const cut = (c: string) => (doc[c] as unknown[]).slice(at, at + e.rows);
  const t = cut('t');
  if (!t.every(x => x === e.t)) throw integrity(`The price file's rows ${at + 1}-${at + e.rows} are not all ${e.t}, as its tickers list says.`, e.t);
  const d = cut('d');
  if (d[0] !== e.first || d[d.length - 1] !== e.last) throw integrity(`${e.t}'s rows in the price file run ${String(d[0])} to ${String(d[d.length - 1])}; its tickers entry says ${e.first} to ${e.last}.`, e.t);
  return { schema_version: 1, dataset: 'price-pack', ticker: e.t, columns: ['d', 'o', 'h', 'l', 'c', 'v'], d, o: cut('o'), h: cut('h'), l: cut('l'), c: cut('c'), v: cut('v') };
}

/** The decoded files of PHASE1_FILES by name, and what the build needs besides them. */
export interface BuildInput extends Record<ReadFile, Columnar> {
  /** EXEC-MCAP M5-4: an optional file the publication indexes (OPTIONAL_FILES), decoded; absent: not indexed */
  mcap?: Columnar;
  /** EXEC-TRADE-FLOW-IND: the optional `tradeflow` file, decoded; absent: not indexed */
  tradeflow?: Columnar;
  /** EXEC-MCAP check D-01: the sha256 of every file the build read, by name (refresh.ts `files`, the map its sameFiles
      compares): the snapshot's identity follows it; absent (a test calling buildSnapshot itself): the documents' content */
  fileShas?: Readonly<Record<string, string>>;
  /** re-check agents_20261215-mcap-r1 R1 (D-02 part 2): the optional files the builder could not read (download, gzip,
      sha256 or size), each with its reason: left out as a file refused by its content check is */
  unreadable?: readonly { file: string; reason: string }[];
  ref: SnapshotReference; state: PublicationState;
  engine: { screener_engine: string; registry: string; screener_registry: string };
  tailLength: number; capBudgetMs: number; withinMax: number;
  /** the presets: every series their enabled conditions read (bound as a run binds them, lagged sides included) is
      pinned too; a condition that does not bind (an unavailable metric) is left out and listed */
  presets: readonly PresetDefinition[];
  /** EXEC-CHART-PATTERNS CP55 B (the user 2026-12-17): the pattern-worker's build, the bars and the universe rows only:
      no series is listed, so nothing is pre-warmed and the tails are empty (the Screener's build never sets it) */
  barsOnly?: boolean;
  /** P4: the broker days read now (decoded, broker.ts decodeBrokerDay), those carried from the held snapshot's store
      and the window's days left for a follow-up refresh; none: an empty store */
  broker?: { days: readonly BrokerDay[]; carry: { from: BrokerStore; names: readonly string[] } | null; missing: number };
}
export interface BuildStats { tickers: number; stocks: number; bars: number; dropped: number; no_price: number; actions: number; series: number; skipped: { ref: string; reason: string }[]; broker: BrokerStats;
  /** EXEC-MCAP M5-4: the stock rows holding a market cap (0 without the mcap file) */
  market_cap: number;
  /** EXEC-MCAP check D-02: the optional files left out, each with the check that refused it */
  unusable: { file: string; reason: string }[] }

/** The snapshot of one publication (header), without its tails' values (prewarm fills them, snapshotDigest seals
    them). Throws DataError for anything the publisher cannot have written. */
/** EXEC-MCAP M5-4: the `mcap` file as ticker -> market cap (Rp), checked as the publisher writes it (columns t and
    market_cap, one positive finite number or null per row, no ticker twice); none without the file. */
export function marketCaps(doc: Columnar | undefined): Map<string, number> {
  const out = new Map<string, number>();
  if (!doc) return out;
  const bad = (m: string) => integrity(m, MCAP_FILE);
  if (doc.dataset !== undefined && doc.dataset !== 'xsection') throw bad(`The mcap file is a ${String(doc.dataset)} file, not xsection.`);
  for (const c of ['t', 'market_cap']) if (!doc.columns.includes(c)) throw bad(`The mcap file has no column ${c}.`);
  const t = doc.t as unknown[], v = doc.market_cap as unknown[];
  if (!Array.isArray(t) || !Array.isArray(v) || t.length !== v.length) throw bad('The mcap file\'s t and market_cap columns differ in length.');
  for (let k = 0; k < t.length; k++) {
    const x = v[k];
    if (typeof t[k] !== 'string' || out.has(t[k] as string)) throw bad(`The mcap file's row ${k + 1} has ticker ${JSON.stringify(t[k])} (not a ticker, or twice).`);
    if (x === null) continue;
    if (typeof x !== 'number' || !Number.isFinite(x) || x <= 0) throw bad(`The mcap file's row ${k + 1} has market_cap ${JSON.stringify(x)}, not a positive number or null.`);
    out.set(t[k] as string, x);
  }
  return out;
}

export async function buildSnapshot(input: BuildInput): Promise<{ desc: SnapshotDesc; entries: TickerEntry[]; stats: BuildStats }> {
  const doc = input.price;
  for (const c of ['t', 'd', 'o', 'h', 'l', 'c', 'v']) if (!doc.columns.includes(c)) throw integrity(`The price file has no column ${c}.`);
  if (doc.dataset !== undefined && doc.dataset !== 'xsection') throw integrity(`The price file is a ${String(doc.dataset)} file, not xsection.`);
  const entries = tickerEntries(doc);
  const refBy = new Map(input.ref.tickers.map(r => [r.ticker, r]));
  const outside = entries.filter(e => !refBy.has(e.t)).map(e => e.t);
  if (outside.length) throw integrity(`${outside.length} ticker(s) of the price file are not in the reference file (${outside.slice(0, 5).join(', ')}${outside.length > 5 ? ', ...' : ''}); it is written under a fixed key and may be from another run.`, 'ref');
  const index = entries.findIndex(e => e.t === INDEX_TICKER);
  if (index < 0) throw new DataError('DATA_MISSING', `The price file has no ${INDEX_TICKER} rows; the screener needs its calendar and closes.`, `${INDEX_TICKER}.price`);
  const actions = actionsByTicker(input.actions);
  // EXEC-MCAP check D-02: an optional file that fails its check is left out (its metrics not available, the reason in
  // the refresh log), as a broken stock-lists file is; the prices of the publication are still served
  const unusable: { file: string; reason: string }[] = [...(input.unreadable ?? [])];
  let caps: Map<string, number>;
  try { caps = marketCaps(input.mcap) }
  catch (e) {
    if (!(e instanceof DataError) || e.field !== MCAP_FILE) throw e;
    unusable.push({ file: MCAP_FILE, reason: e.message.slice(0, 300) }); caps = new Map();
  }
  // EXEC-TRADE-FLOW-IND: the same rule for the trade flow file (refused by its check: left out, its indicators not available)
  let trade: TradeStore | null;
  try { trade = tradeStore(input.tradeflow, entries.map(e => e.t)) }
  catch (e) {
    if (!(e instanceof DataError) || e.field !== TRADEFLOW_FILE) throw e;
    unusable.push({ file: TRADEFLOW_FILE, reason: e.message.slice(0, 300) }); trade = null;
  }

  const N = (doc.t as unknown[]).length, T = entries.length;
  const offsets = shared(Int32Array, T + 1), O = shared(Float64Array, N), H = shared(Float64Array, N), L = shared(Float64Array, N),
    C = shared(Float64Array, N), V = shared(Float64Array, N), Tix = shared(Int32Array, N), missing = shared(Uint8Array, T);
  const dateIds = new Map<string, number>(), dateList: string[] = [];
  const E = input.state.price_through && isDate(input.state.price_through) ? input.state.price_through : entries.reduce((m, e) => e.last > m ? e.last : m, '');
  const rows: UniverseRow[] = [];
  let at = 0, w = 0, dropped = 0, nActions = 0;
  const afterE: string[] = [];
  // UD670: the market's days, for the stocks whose windows start again after a long suspension (restart.ts)
  const restarts: Record<string, string> = {}, older: Record<string, number> = {};
  const market = priceSeries(INDEX_TICKER, [sliceDoc(doc, entries[index], entries.slice(0, index).reduce((n, e) => n + e.rows, 0))]).dates;
  for (let j = 0; j < T; j++) {
    const e = entries[j];
    const s = priceSeries(e.t, [sliceDoc(doc, e, at)]);
    at += e.rows; dropped += s.dropped;
    offsets[j] = w;
    // a stock back after a long suspension: its bars start there while it has too few of them for the longest window; the day's
    // change is the exchange's, against the last close whenever that was
    const back = refBy.get(e.t)!.type === 'stock' ? restartIndex(s.dates, market) : 0;
    let changeOver: number | null | undefined;
    if (back) {
      restarts[e.t] = s.dates[back];
      if (s.dates.length - back < RESTART_HORIZON) {
        if (back === s.dates.length - 1) changeOver = universeAttributes(tickerCalc({ ticker: e.t, dates: s.dates, bars: s.bars }), E).chg_1d_pct;
        older[e.t] = back;
        s.dates.splice(0, back);
        for (const k of FIELDS) (s.bars[k] as unknown[]).splice(0, back);
      }
    }
    const n = s.dates.length, b = s.bars;
    if (n && s.dates[n - 1] > E) afterE.push(e.t);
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
      const v = b.V[i]; V[w + i] = v === null || v === undefined ? NaN : v;
      const d = s.dates[i];
      let id = dateIds.get(d);
      if (id === undefined) { id = dateList.length; dateIds.set(d, id); dateList.push(d) }
      Tix[w + i] = id;
    }
    w += n;
    const r = refBy.get(e.t)!;
    if (r.type !== 'stock') continue;
    // universe attributes (report 6.7) and the remarks of P4, by the core's own functions (metrics.ts
    // universeAttributes: last close, 1D %, ADV20 = signals.ts liquidity, bars, stale; universe.ts distortionRemarks)
    const a = universeAttributes(tickerCalc({ ticker: e.t, dates: s.dates, bars: b }), E);
    const remarks: RowRemark[] = a.stale ? [{ code: 'STALE', last_bar_date: a.last_bar }] : [];
    const own = actions.get(e.t) ?? [];
    nActions += own.length;
    // EXEC-PRICE-DISTORTION: the one rule (pricecheck.ts), the Backtest's too, on every stock: one without an action row
    // is still checked for a session beyond the 35 % cap (re-check 2026-11-25: the Backtest ran it for every ticker, the
    // worker only for a ticker with actions)
    const breaks: PriceBreakRemark[] = distortionRemarks(own, s.dates, b.C, { boundary: ADJUSTED_HISTORY_BOUNDARY });
    remarks.push(...breaks);
    // the wire's numbers (round12, report 8.5): the page applies universe.ts to these very rows, the worker's S0 too
    rows.push({
      ticker: e.t, name: r.name, sector: r.groups.sector ?? null, industry: r.groups.industry ?? null,
      last: round12(a.last), chg_1d_pct: round12(changeOver ?? a.chg_1d_pct), adv20_idr: round12(a.adv20_idr), cap: caps.get(e.t) ?? null, first_bar: a.first_bar, last_bar: a.last_bar, bars: a.bars, stale: a.stale, remarks,
    });
  }
  offsets[T] = w;
  // no bar after E (6.5 as-of policy; no look-ahead): every series is cut to its tail at the ticker's last bar and the
  // core evaluates there (evaluate.ts evaluationBar), so a ticker with a bar after price_through would be read at a bar
  // its tail does not hold, or past E. A file holding one disagrees with the state of its own publication (a session
  // loaded while the publisher ran): DATA_INTEGRITY, the previous snapshot keeps serving
  if (afterE.length) throw integrity(`${afterE.length} ticker(s) of the price file have bars after the publication's price_through ${E} (${afterE.slice(0, 5).join(', ')}${afterE.length > 5 ? ', ...' : ''}); the file and the state disagree, so the publication is not loaded.`);
  // the date table in date order; the bars' indexes renumbered to it
  const order = dateList.map((d, i) => [d, i] as const).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  const renum = new Int32Array(order.length);
  order.forEach(([, old], k) => { renum[old] = k });
  for (let i = 0; i < w; i++) Tix[i] = renum[Tix[i]];
  const dates = order.map(([d]) => d);
  rows.sort((a, b) => byTicker(a.ticker, b.ticker));
  // EXEC-SCREENER-STOCK-LISTS: each listed stock's indices and groups, and the catalog block (stocklists.ts)
  const stockLists = stockListsOf(input.ref.stockLists, rows);

  const price_data = await dataVersion(entries.map(e => ({ ticker: e.t, dataset: 'price', sha256: e.pack_sha256 })));
  // P4: the broker store per ticker of this snapshot, and the versions and data it gives (broker_window last, so
  // published_at stays in the head edge-bff reads)
  const broker = buildBrokerStore(entries.map(e => e.t), input.broker?.days ?? [], input.broker?.carry ?? null, input.broker?.missing ?? 0);
  const flow_data = brokerFlowData(broker.store.days);
  const versions = { screener_engine: input.engine.screener_engine, registry: input.engine.registry, screener_registry: input.engine.screener_registry, price_data, flow_data };
  const data = { evaluation_date: E, price_through: input.state.price_through ?? E, flow_through: broker.store.dates[broker.store.dates.length - 1] ?? null,
    broker_behind_sessions: input.state.broker_behind_sessions, published_at: input.state.finished_at, ...(trade?.dates.length ? { trade_flow_through: trade.dates[trade.dates.length - 1] } : {}), broker_window: brokerWindowOf(broker.store) };
  // EXEC-PRICE-DISTORTION D-5: per listed stock, the actions inside the loaded broker window whose lots are not on one basis
  const flowBasis: Record<string, string[]> = {};
  for (const r of rows) { const ds = flowBasisDates(actions.get(r.ticker) ?? [], data.broker_window?.first ?? null, data.broker_window?.last ?? null); if (ds.length) flowBasis[r.ticker] = ds }
  const actionsSha = crypto.createHash('sha256').update(JSON.stringify([...actions.entries()])).digest('hex').slice(0, 16);
  // EXEC-MCAP check D-01: the identity follows what decides a rebuild (refresh.ts sameFiles compares the sha256 of every
  // file read): a rebuild is always another sid, so retiring the snapshot it replaces never drops the new one's install
  // and caches (a sid kept across a rebuild made every run answer 500). A build without the map hashes the documents.
  const read = [...PHASE1_FILES, ...OPTIONAL_FILES].filter(n => input[n as keyof BuildInput] !== undefined);
  const filesSha = crypto.createHash('sha256').update(JSON.stringify(input.fileShas
    ? Object.entries(input.fileShas).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
    : read.map(n => [n, crypto.createHash('sha256').update(JSON.stringify(input[n as keyof BuildInput])).digest('hex')]))).digest('hex').slice(0, 16);
  const sid = `${price_data.slice(0, 32)}:${actionsSha}:${referenceHash(input.ref)}:${flow_data ? flow_data.slice(0, 16) : '-'}:${filesSha}`;

  // the pinned series: the 53 at their start configuration (76 outputs), then the presets' (6.7 "Pre-warmed")
  const desc0 = { offsets, O, H, L, C, V, T: Tix, dates, tickers: entries.map(e => e.t), index, missing };
  const ihsg = materialize(desc0, index);
  const dv: DataVersions = { price_data, screener_engine: versions.screener_engine };
  const seen = new Set<string>(), list: { ref: MetricRef; key: string }[] = [], skipped: BuildStats['skipped'] = [];
  const opts = { capBudgetMs: input.capBudgetMs, index: ihsg };
  // a flow series is never pinned: the pre-warm's views carry no broker rows (P5a; it is computed on request)
  // EXEC-ALPHA-SMI-MTF: nor a series whose formula reads other timeframes (the snapshot holds daily bars only; it is
  // computed on request with the frames it reads, run.ts withFrames)
  const add = (r: ResolvedSeries) => { if (readsFlow(r) || readsFrames(r.ref)) return; const key = seriesKey(dv, r); if (!seen.has(key)) { seen.add(key); list.push({ ref: r.ref, key }) } };
  for (const ind of input.barsOnly ? [] : INDICATORS) {
    const params = startParams(ind, opts);
    for (const o of ind.outputs) add(resolveSeries({ kind: 'indicator', indicator: ind.id, params, output: o.key }, `start.${ind.id}.${o.key}`, opts));
  }
  // the contract-declared derived series (core condition.ts declaredDerivedSeries: the five bar fields, the prior bar
  // of the Donchian bands a price comparison reads, the lag and moving average the rising and vs-MA forms open with),
  // so every default card is a snapshot lookup (stage S2, 6.7)
  if (!input.barsOnly) for (const r of declaredDerivedSeries(opts)) add(r);
  for (const p of input.barsOnly ? [] : input.presets) {
    p.definition.conditions.forEach((c, k) => {
      if (!c.enabled) return;
      try { bindCondition(c, `presets.${p.id}.conditions[${k}]`, { ...opts, withinMax: input.withinMax, catalog: METRICS_CATALOG }).series.forEach(add) }
      catch (e) { skipped.push({ ref: `${p.id}.${c.id}`, reason: (e as Error)?.message?.slice(0, 200) ?? String(e) }) }
    });
  }
  const S = list.length;
  const desc: SnapshotDesc = {
    sid, versions, data, finished_at: input.state.finished_at, tailLength: input.tailLength, ...desc0, rows, series: list,
    tails: shared(Float64Array, S * T * input.tailLength), tailMeta: shared(Int32Array, S * T * 4), digest: null, broker: broker.store,
    brokerClasses: { ...(input.ref.brokerClasses ?? {}) },
    brokerList: [...(input.ref.brokerList ?? [])],
    stockLists,
    restarts, older, flowBasis,
    unusable: unusable.map(u => u.file),
    trade,
  };
  const stats: BuildStats = { tickers: T, stocks: rows.length, bars: w, dropped, no_price: input.ref.tickers.filter(r => r.type === 'stock' && !entries.some(e => e.t === r.ticker)).length, actions: nActions, series: S, skipped, broker: broker.stats,
    market_cap: rows.filter(r => r.cap != null).length, unusable };
  return { desc, entries, stats };
}
/** A pinned series' reference resolved again (a thread resolves the list the builder wrote): a pattern through
    transforms.ts resolveSignal, anything else through metrics.ts resolveSeries. */
export function resolvePinned(ref: MetricRef, field: string, opts: ParamOptions & { index: TickerBars }): ResolvedSeries {
  return ref.kind === 'pattern' ? resolveSignal(ref as PatternRef, field, opts) : resolveSeries(ref, field, opts);
}

/* ---- reading the bars back -------------------------------------------------------------------------------------- */
type BarsDesc = Pick<SnapshotDesc, 'offsets' | 'O' | 'H' | 'L' | 'C' | 'V' | 'T' | 'dates' | 'tickers'>;
/** What a TickerView reads: the bars and the per-ticker mask; the broker rows only on the daily snapshot (EXEC-MULTI-
    TIMEFRAME F3: an intraday frame, intraday.ts FrameDesc, has none; flow stays daily, core dailyonly.ts DAILY_ONLY). */
export type ViewDesc = BarsDesc & Pick<SnapshotDesc, 'missing'> & Partial<Pick<SnapshotDesc, 'broker'>>;
type Field = typeof FIELDS[number];
/** Ticker j's own dates, oldest first. */
function datesOf(d: BarsDesc, j: number): string[] {
  const a = d.offsets[j], n = d.offsets[j + 1] - a, T = new Array<string>(n);
  for (let i = 0; i < n; i++) T[i] = d.dates[d.T[a + i]];
  return T;
}
/** Ticker j's price column k as a plain array: numbers, and V's NaN back to null (header). */
function column(d: BarsDesc, j: number, k: Field): (number | null)[] {
  const a = d.offsets[j], n = d.offsets[j + 1] - a, src = d[k], out = new Array<number | null>(n);
  if (k === 'V') for (let i = 0; i < n; i++) { const v = src[a + i]; out[i] = Number.isNaN(v) ? null : v }
  else for (let i = 0; i < n; i++) out[i] = src[a + i];
  return out;
}
/** Ticker j's bars as plain arrays, value for value what priceSeries gave (header): O H L C numbers, V a number or
    null, T and `dates` the ticker's own dates. The dates are built at once (every evaluation reads them); each price
    column on its first read (a screen of pre-warmed series reads none of them), then kept. */
export function materialize(d: BarsDesc, j: number): TickerBars {
  const T = datesOf(d, j);
  return { ticker: d.tickers[j], dates: T, bars: lazyBars(T, k => column(d, j, k)) };
}
/** Bars whose price columns are made on their first read and then become plain data properties, so the loops of F
    that read B.C, B.H ... again and again pay no getter call (about 4% of a pre-warm, measured). */
function lazyBars(T: readonly string[], make: (k: Field) => (number | null)[]): Bars {
  const bars: Record<string, unknown> = { T };
  for (const k of FIELDS) Object.defineProperty(bars, k, { configurable: true, enumerable: true,
    get() { const v = make(k); Object.defineProperty(bars, k, { value: v, enumerable: true, writable: false, configurable: false }); return v } });
  return bars as unknown as Bars;
}

/** One ticker of a compute thread's snapshot as one request reads it (run.ts screenEnv; report 6.7: a screen of
    pre-warmed series is a lookup that reads no bar). The dates are the thread's own copy, kept for the snapshot's life
    (ThreadSnapshot.view); each price column is made on its first read and the backtest core's Calc on the first
    computation (its constructor reads the close column); `missing` answers metrics.ts missingInput from the snapshot's
    per-ticker mask (built from the same bars with the same rule, so a lookup reads no column), and scans only when the
    evaluation bar is not the last bar (the mask covers the whole history). release() drops the Calc with its memo of
    full outputs (about 25 KB per output per ticker as F returns them): the planner holds every survivor's view until
    the screen ends, so without it a request with k custom series would keep k outputs of every survivor (about
    0.2 GB for five custom conditions on the whole market); with it a request keeps at most run.ts CALC_KEEP tickers'
    outputs, plus the columns it read (at most five of every survivor, about 55 MB; making them again on every
    condition pass costs more CPU than it saves, measured). A released view computes again, the same values. */
export class TickerView implements TickerCalc {
  readonly ticker: string;
  readonly dates: readonly string[];
  readonly bars: Bars;
  private desc: ViewDesc;
  private j: number;
  private made: Calc | null = null;
  /** P5a: the ticker's broker rows of the loaded window, the classification and the thread's computeFlow memo (the core's
      flow series read them; flowmetrics.ts TickerFlow); absent on a view without them (the pre-warm's) */
  readonly flow?: TickerFlow;
  /** the thread's meter of reused work (run.ts screenEnv): the Calc's memo of full outputs reports a read of an output
      made before the measurement began */
  private reuse?: Reuse;
  constructor(desc: ViewDesc, j: number, dates: readonly string[], onColumn: () => void = () => {}, flow?: TickerFlow, reuse?: Reuse) {
    this.desc = desc; this.j = j; this.ticker = desc.tickers[j]; this.dates = dates;
    this.bars = lazyBars(dates, k => { onColumn(); return column(desc, j, k) });
    if (flow) this.flow = flow;
    if (reuse) this.reuse = reuse;
  }
  get calc(): Calc {
    if (this.made) return this.made;
    const c = new Calc(this.bars);
    if (this.reuse) c.memo = new StampedMap(this.reuse);
    return this.made = c;
  }
  /** The ticker's broker rows and distinct brokers in the loaded window (the work a flow series does grows with them;
      run.ts costUnits). */
  get flowSize(): { rows: number; brokers: number } {
    const d = this.desc;
    return d.broker ? { rows: brokerRowCount({ broker: d.broker }, this.j), brokers: brokerCounts({ broker: d.broker })[this.j] } : { rows: 0, brokers: 0 };
  }
  readonly missing = (inputs: readonly BarField[], at: number): BarField | null => {
    if (at !== this.dates.length - 1) return scanMissingInput(this, inputs, at);
    const m = this.desc.missing[this.j];
    for (const f of inputs) if (m & (1 << FIELDS.indexOf(f))) return f;
    return null;
  };
  /** Whether the view holds a Calc (outputs computed since its creation or its last release). */
  get holding(): boolean { return this.made !== null }
  release(): void { this.made = null }
}
export const barCount = (d: Pick<SnapshotDesc, 'offsets'>, j: number): number => d.offsets[j + 1] - d.offsets[j];

/* ---- pre-warm and digest ---------------------------------------------------------------------------------------- */

/** The pinned series of tickers [from, to), through the one series() path (metrics.ts, prewarm true), written into the
    shared tails. The work of one pre-warm chunk on one thread (the builder, or at a cold start every compute thread). */
export function prewarmChunk(d: SnapshotDesc, from: number, to: number, capBudgetMs: number): { ms: number; series: number } {
  const t0 = performance.now(), T = d.tickers.length, L = d.tailLength;
  const ihsg = materialize(d, d.index);
  const resolved = d.series.map((s, k) => resolvePinned(s.ref, `series[${k}]`, { capBudgetMs, index: ihsg }));
  const ctx = { versions: { price_data: d.versions.price_data, screener_engine: d.versions.screener_engine }, tailLength: L, cache: new SeriesCache(0) };
  for (let j = from; j < to; j++) {
    const tc = tickerCalc(materialize(d, j));
    for (let s = 0; s < resolved.length; s++) {
      const { tail } = series(ctx, tc, resolved[s], true);
      const cell = s * T + j, base = cell * L;
      d.tails.set(tail.values, base);
      d.tailMeta[cell * 4] = tail.n; d.tailMeta[cell * 4 + 1] = tail.from;
      d.tailMeta[cell * 4 + 2] = tail.firstValid; d.tailMeta[cell * 4 + 3] = tail.lastValid;
    }
    ctx.cache.clear();                                  // a ticker's Calc and tails go with it (metrics.ts tickerCalc)
  }
  return { ms: Math.round(performance.now() - t0), series: resolved.length };
}

/** sha256 over the pinned series' keys, the tickers and every tail with its header (header: Auditability). */
export function snapshotDigest(d: SnapshotDesc): string {
  const h = crypto.createHash('sha256');
  h.update(JSON.stringify([d.versions.price_data, d.tailLength, d.tickers, d.series.map(s => s.key)]));
  h.update(new Uint8Array(d.tailMeta.buffer, d.tailMeta.byteOffset, d.tailMeta.byteLength));
  h.update(new Uint8Array(d.tails.buffer, d.tails.byteOffset, d.tails.byteLength));
  return h.digest('hex');
}

/** Ticker j's pinned tail of series s, as a view into the shared tails (no copy). */
export function pinnedTail(d: SnapshotDesc, s: number, j: number): Tail {
  const cell = s * d.tickers.length + j, m = d.tailMeta, n = m[cell * 4], from = m[cell * 4 + 1], base = cell * d.tailLength;
  return { n, from, values: d.tails.subarray(base, base + (n - from)), firstValid: m[cell * 4 + 2], lastValid: m[cell * 4 + 3] };
}

/* ---- a compute thread's view of one snapshot ---------------------------------------------------------------------- */
export class ThreadSnapshot {
  desc: SnapshotDesc;
  cache: SeriesCache;
  dv: DataVersions;
  ihsg: TickerBars;
  ihsgCalendar: string[];
  position = new Map<string, number>();
  rows = new Map<string, UniverseRow>();
  /** ex dates of each PRICE_BREAK row's remarks (evaluate.ts priceBreakRemark) */
  breaks = new Map<string, string[]>();
  /** SeriesCache key of each pinned series */
  pinned: Set<string>;
  /** each ticker's dates, built on its first request and kept for the snapshot's life on this thread (every request
      reads them; at most one string reference per bar of the snapshot, about 10.6 MB for 1.33 M bars) */
  private dates: (readonly string[] | undefined)[];
  /** price columns made for requests on this thread (a screen of pre-warmed series makes none) */
  stats = { columns: 0 };
  constructor(desc: SnapshotDesc, lruBytes: number) {
    this.desc = desc;
    this.dates = new Array(desc.tickers.length);
    this.cache = new SeriesCache(lruBytes);
    this.dv = { price_data: desc.versions.price_data, screener_engine: desc.versions.screener_engine };
    desc.tickers.forEach((t, j) => this.position.set(t, j));
    for (const r of desc.rows) {
      this.rows.set(r.ticker, r);
      const ex = r.remarks.filter((x): x is PriceBreakRemark => x.code === 'PRICE_BREAK').map(x => x.ex_date);
      if (ex.length) this.breaks.set(r.ticker, ex);
    }
    this.ihsg = materialize(desc, desc.index);
    this.ihsgCalendar = this.ihsg.dates as string[];
    this.pinned = new Set(desc.series.map(s => s.key));
    const T = desc.tickers.length;
    desc.series.forEach((s, k) => { for (let j = 0; j < T; j++) this.cache.set(s.key, desc.tickers[j], pinnedTail(desc, k, j), true) });
  }
  bars(ticker: string): TickerBars {
    const j = this.position.get(ticker);
    if (j === undefined) throw new RangeError(`snapshot: no ticker ${ticker}`);
    return materialize(this.desc, j);
  }
  /** P4 (for P5's flow module): one ticker's broker rows from `from` to `to` (ISO dates, both included; null = open), as
      views into the shared store without a copy (broker.ts brokerRowsOf); undefined for a ticker the snapshot does not
      have. No formula: the rows as the files hold them. */
  brokerRows(ticker: string, from: string | null = null, to: string | null = null): BrokerRows | undefined {
    const j = this.position.get(ticker);
    return j === undefined ? undefined : brokerRowsOf(this.desc.broker, j, from, to);
  }
  /** A request's view of one ticker (TickerView), with this thread's copy of its dates; undefined for an unknown ticker. */
  view(ticker: string): TickerView | undefined {
    const j = this.position.get(ticker);
    if (j === undefined) return undefined;
    const dates = this.dates[j] ??= datesOf(this.desc, j);
    const w = this.desc.data.broker_window, store = this.desc.broker;
    const flow: TickerFlow = { first: w?.first ?? null, last: w?.last ?? null, classification: this.desc.brokerClasses ?? {}, memo: this.flowMemo, meter: this.contexts,
      rows: () => brokerRowsOf(store, j, w?.first ?? null, w?.last ?? null),
      ...(this.desc.trade?.dates.length ? { trade: () => tradeDaysOf(this.desc.trade, j), tradeWindow: { first: this.desc.trade.dates[0], last: this.desc.trade.dates[this.desc.trade.dates.length - 1] } } : {}) };
    return new TickerView(this.desc, j, dates, () => { this.stats.columns++ }, flow, this.reuse);
  }
  /** The thread's meter of reused work on this snapshot: its computeFlow memo and every view's Calc memo report a read
      of an entry made before the current measurement began (run.ts screenEnv learns only from series computed cold). */
  readonly reuse = new Reuse();
  /** The thread's meter of the flow windows' contexts (flowmetrics.ts TickerFlow.meter): each build's time and the rows
      it read, summed, so run.ts screenEnv takes it out of the flow series that built it and observes it on its own. */
  readonly contexts = { ms: 0, rows: 0, built: 0, context<T>(build: () => T): T {
    const t0 = performance.now(), v = build() as T & { rows?: { n: number } };
    this.ms += performance.now() - t0; this.rows += v.rows?.n ?? 0; this.built++;
    return v;
  } };
  /** The broker rows and brokers of an average ticker with broker data in the loaded window (run.ts: the S3 order's
      flow costs). */
  get avgFlowSize(): { rows: number; brokers: number } {
    if (this.perTicker === undefined) {
      const counts = brokerCounts(this.desc);
      let rows = 0, brokers = 0, n = 0;
      for (let j = 0; j < this.desc.tickers.length; j++) { const r = brokerRowCount(this.desc, j); if (r) { rows += r; brokers += counts[j]; n++ } }
      this.perTicker = { rows: n ? rows / n : 0, brokers: n ? brokers / n : 0 };
    }
    return this.perTicker;
  }
  private perTicker?: { rows: number; brokers: number };
  /** P5a: the loaded broker window as the core checks a flow condition against it (K1 depth, availability, anchors). */
  get flowContext(): FlowBindContext { return flowContextOf(this.desc) }
  /** P5a: computeFlow answers by (ticker, indicator, parameters) for this snapshot, the FLOW_MEMO_KEEP most recent (a
      few KB each: the outputs over the window's 60 candles), so one call serves every output and request. */
  readonly flowMemo = new LruMemo<FlowOut>(FLOW_MEMO_KEEP, this.reuse);
  /** A cross-section's values (stage S1, report 6.7 "pre-warmed per publication", 6.10; core screen.ts
      xsectionValues): return_rank on the fixed population depends on the snapshot alone (every listed row, never the
      request's filters, xsection.ts), so it is computed once per thread by the core's own functions on the same inputs
      screen.ts would give them (each row's close and evaluation bar) and kept for the snapshot's life; at most
      XSECTION_KEEP windows (least recently used out). undefined for another metric: screen.ts then computes it. */
  crossSection(need: XsectionNeed): ReadonlyMap<string, number | null> | undefined {
    if (need.metric !== 'return_rank') return undefined;
    let v = this.xs.get(need.key);
    if (v) { this.xs.delete(need.key); this.xs.set(need.key, v); return v }
    const E = this.desc.data.evaluation_date, closes = new Map<string, { at: number; close: ArrayLike<number | null | undefined> }>();
    for (const r of this.desc.rows) { const t = this.view(r.ticker); if (t) closes.set(r.ticker, { at: evaluationBar(t.dates, E), close: t.bars.C }) }
    v = returnRankAll(this.desc.rows, closes, need.window, E).ranks;
    this.xs.set(need.key, v);
    if (this.xs.size > XSECTION_KEEP) this.xs.delete(this.xs.keys().next().value as string);
    return v;
  }
  private xs = new Map<string, ReadonlyMap<string, number | null>>();
}
/** Cross-sections (one per window) a thread keeps per snapshot: about 844 numbers each. */
export const XSECTION_KEEP = 16;
/** P5a: computeFlow answers a thread keeps per snapshot (an answer is its outputs over the window's candles, about 1 KB
    per output: some 20 MB at most). */
export const FLOW_MEMO_KEEP = 16384;
/** What a measurement reused (QA unit B, QA4: the cost model learns only from a series computed cold): a memo stamps
    each entry with the measurement it was made in, and a read of an entry made before the current measurement began
    is counted. begin() starts a measurement. One per compute thread and snapshot. */
export class Reuse {
  private epoch = 0;
  /** reads, since begin(), of entries made before it */
  reused = 0;
  begin(): void { this.epoch++; this.reused = 0 }
  get stamp(): number { return this.epoch }
  read(made: number): void { if (made < this.epoch) this.reused++ }
}
/** A Map that reports to a Reuse meter each read of an entry made before the current measurement (a view's Calc memo). */
export class StampedMap<V> extends Map<string, V> {
  private made = new Map<string, number>();
  private meter: Reuse;
  constructor(meter: Reuse) { super(); this.meter = meter }
  get(key: string): V | undefined { const v = super.get(key); if (v !== undefined) this.meter.read(this.made.get(key) ?? 0); return v }
  set(key: string, v: V): this { this.made?.set(key, this.meter?.stamp ?? 0); return super.set(key, v) }
}
/** A memo of at most `keep` entries, the least recently used out; with a Reuse meter, a read of an entry made before the
    current measurement is reported to it. */
export class LruMemo<V> {
  private map = new Map<string, { v: V; made: number }>(); private keep: number; private meter?: Reuse;
  constructor(keep: number, meter?: Reuse) { this.keep = keep; if (meter) this.meter = meter }
  get(key: string): V | undefined {
    const e = this.map.get(key);
    if (e === undefined) return undefined;
    this.map.delete(key); this.map.set(key, e); this.meter?.read(e.made);
    return e.v;
  }
  set(key: string, v: V): void { this.map.delete(key); this.map.set(key, { v, made: this.meter?.stamp ?? 0 }); if (this.map.size > this.keep) this.map.delete(this.map.keys().next().value as string) }
  get size(): number { return this.map.size }
}
/** Ticker j's broker rows in the loaded window (the store holds the window's days only). */
export const brokerRowCount = (d: Pick<SnapshotDesc, 'broker'>, j: number): number => d.broker.offsets[j + 1] - d.broker.offsets[j];
const brokerCountsOf = new WeakMap<object, Uint16Array>();
/** Each ticker's distinct brokers in the loaded window (computed once per store: one pass over its rows). */
export function brokerCounts(d: Pick<SnapshotDesc, 'broker'>): Uint16Array {
  const s = d.broker;
  let c = brokerCountsOf.get(s);
  if (c) return c;
  const T = s.offsets.length - 1, seen = new Int32Array(Math.max(1, s.brokers.length)).fill(-1);
  c = new Uint16Array(Math.max(0, T));
  for (let j = 0; j < T; j++) for (let k = s.offsets[j]; k < s.offsets[j + 1]; k++) if (seen[s.B[k]] !== j) { seen[s.B[k]] = j; c[j]++ }
  brokerCountsOf.set(s, c);
  return c;
}
/** The loaded broker window of a snapshot as the core checks a flow condition against it (P5a): its sessions and dates,
    whether every day of the window is loaded (data.broker_window.complete) and whether the brokers' classification is
    published. */
export function flowContextOf(d: Pick<SnapshotDesc, 'data' | 'brokerClasses'> & { brokerList?: readonly BrokerRef[]; trade?: TradeStore | null }): FlowBindContext {
  const w = d.data.broker_window;
  // ERRORS M757 (A2-02): the published broker list, so a broker outside it is refused as the Backtest refuses it
  const brokers = d.brokerList?.length ? d.brokerList.map(b => b.code) : undefined;
  return { sessions: w?.sessions ?? 0, first: w?.first ?? null, last: w?.last ?? null, complete: w?.complete ?? false, classification: Object.keys(d.brokerClasses ?? {}).length > 0, ...(brokers ? { brokers } : {}),
    tradeFlow: !!d.trade?.dates.length,            // EXEC-TRADE-FLOW-IND: the publication carries the trade flow file
    // ERRORS M1403: its own sessions, which may end before or after the broker data's
    ...(d.trade?.dates.length ? { trade: { sessions: d.trade.dates.length, first: d.trade.dates[0], last: d.trade.dates[d.trade.dates.length - 1] } } : {}) };
}
