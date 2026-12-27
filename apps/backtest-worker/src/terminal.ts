/* The backtest worker's market-data client: terminal-api (apps/terminal-api/app/main.py) and the presigned bucket
   files it hands out are the only way the worker reads market data (CONTRACT.md sections 1-2). No Postgres, no
   bucket credentials.

   POST {TERMINAL_URL}/api/terminal/v1/bundle {ticker, datasets, packs: true} with header x-terminal-proxy-key =
   TERMINAL_PROXY_KEY (the gateway key, D-U1: terminal-api counts the requests against its TERMINAL_PROXY_SUBSCRIBER
   account) answers, per dataset, data_through, first_year and every published file (oldest first; packs: the price
   pack, the broker archive plus the yearly broker files after it) as {year, url, sha256, bytes, rows, pack?}, and
   expires_in_seconds, the URLs' lifetime (main.py grant: the subscriber's url_ttl_seconds). EXEC-MULTI-TIMEFRAME: with
   `timeframe` it answers that timeframe's intraday files too (datasets.intraday: its archive and current period, the
   bars per year and the exchange's UTC offset; datasets may then be empty, the intraday bars alone) and every
   timeframe of the ticker (`timeframes`). The files are downloaded
   from their presigned URLs without any credential, checked against that sha256 and size, inflated and decoded by the
   shared core (datafile.ts), so the worker reads the bars the Terminal draws.
   terminal-api answers errors as {error: code, message} (400 invalid_request also lists fields): 404 unknown_ticker,
   401 proxy_key_rejected / session_ended, 429 quota_exceeded; GET /reference/{tickers|brokers} answers {url} only
   (no sha256: a reference file cannot be checked against a manifest); GET /manifest/{ticker} answers the ticker's
   manifest per dataset (data_through, the years' sha256, bytes, rows and first and last row dates) without granting a
   file (no quota, no audit row, no URL); /bundle and /reference count every file they grant in the subscriber's quota
   and write an audit row (main.py grant, reference).

   Errors are DataError (datafile.ts): a ticker, dataset or file that is not published is DATA_MISSING; a file that is
   not what the manifest says is DATA_INTEGRITY; terminal-api or the bucket refusing or failing (4xx other than 404,
   5xx after the retries, network) is DATA_UNAVAILABLE. Only network errors and 5xx are retried (backoff base x 2^k);
   a 4xx never is. The key is sent only to terminal-api and never written to a message or a log line; presigned URLs
   (temporary credentials in their query) are not logged either.

   Cache: files by sha256 (content addressed, so a cached file can never belong to another data version), the verified
   gzip bytes in memory (this client's, LRU, byte budget) and optionally on disk (one directory every client on it
   shares, the other threads' and replicas' too, with one byte budget for the directory and least recently used by any
   of them; DiskCache); a cached file is checked again (sha256, size) every time it is used, a damaged disk copy is
   dropped and downloaded again. A download in flight is shared by the callers of the same file and URL only: another
   /bundle answer's URL for the file can have expired, and its 403 must never reach a caller whose own URL is valid
   (load.ts asks a new answer on a 403).

   What the client accepts from terminal-api and the bucket (a wrong or compromised answer must not turn the worker into
   a client of anything else, nor fill its memory):
   - a file or reference URL must be on the bucket origin BACKTEST_FILE_ORIGIN (scheme, host and port; a host may
     start with '*.' as in the CSP host-source the edge-bff pages allow for the same downloads, connect-src
     https://*.t3.storageapi.dev); any other URL is DATA_INTEGRITY and is never requested;
   - a body is read as a stream and dropped once it passes its size: a data file's manifest bytes (DATA_INTEGRITY),
     anything else BACKTEST_MAX_FILE_BYTES (a reference file: DATA_INTEGRITY; a terminal-api answer: DATA_UNAVAILABLE);
   - a file inflates to at most BACKTEST_MAX_FILE_BYTES (datafile.ts, DATA_INTEGRITY).

   Configuration (optionsFromEnv; no value is assumed, the limits are measured in the dev E2E, K7b):
   TERMINAL_URL (an origin without user name or password), TERMINAL_PROXY_KEY (>= 32 characters, as terminal-api and
   edge-bff require), BACKTEST_CACHE_BYTES, BACKTEST_DOWNLOAD_CONCURRENCY (HTTP requests in flight),
   BACKTEST_DOWNLOAD_RETRIES (retries after the first try), BACKTEST_RETRY_BASE_MS, BACKTEST_HTTP_TIMEOUT_MS (per
   request), BACKTEST_FILE_ORIGIN, BACKTEST_MAX_FILE_BYTES, optional BACKTEST_CACHE_DIR with BACKTEST_CACHE_DIR_BYTES. */
import { mkdir, readFile, readdir, rename, stat, unlink, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DataError, brokerBasis, brokerColumns, brokerGaps, brokerRows, corporateActions, dataVersion, decodeColumnar, inflateVerified, onPriceBasis,
  intradaySeries, priceSeries, tradeFlowDays,
} from '../../edge-bff/backtest/src/core/datafile.ts';
import type { BasisAction, BrokerColumns, BrokerGap, BrokerRow, Columnar, CorporateAction, FileEntry, PriceSeries, TradeDays } from '../../edge-bff/backtest/src/core/datafile.ts';
import { flowData } from '../../edge-bff/backtest/src/core/flow.ts';
import type { FlowData } from '../../edge-bff/backtest/src/core/flow.ts';
import { isIsoDate } from '../../edge-bff/backtest/src/core/signals.ts';
import { barKey, inPeriod, isIntradayTf } from '../../edge-bff/backtest/src/core/timekey.ts';

export const API = '/api/terminal/v1';
export const PROXY_HEADER = 'x-terminal-proxy-key';
export const TICKER = /^[A-Z0-9]{1,12}$/;                  // terminal-api TICKER
/* EXEC-TRADE-FLOW-IND: `trade_flow`, a stock's trade flow by session, read only by a run whose conditions need it */
export type Dataset = 'price' | 'broker' | 'events' | 'trade_flow';
export const DATASETS: readonly Dataset[] = ['price', 'broker', 'events', 'trade_flow'];
/** The datasets a ticker may lack without the load failing: the publisher writes an events file only for a ticker with
    events, and a trade flow file only for a stock the source has trades of */
const OPTIONAL_DATASETS: readonly string[] = ['events', 'trade_flow'];
/** The file sets a /bundle answer can name: the datasets asked, and the intraday files of the timeframe asked. */
export type FileSet = Dataset | 'intraday';
/** A timeframe of a ticker as /bundle lists it (`timeframes`; `first`/`last` the bars' open times in UTC ISO). */
export interface TimeframeInfo { first: string | null; last: string | null; rows: number | null; bars_per_year: number | null }

export interface TerminalOptions {
  url: string;                       // terminal-api base URL (TERMINAL_URL), without the API path
  proxyKey: string;                  // TERMINAL_PROXY_KEY
  cacheBytes: number;                // memory cache budget (bytes of gzip files); 0 = no memory cache
  cacheDir?: string;                 // disk cache directory
  cacheDirBytes?: number;            // disk cache budget, required with cacheDir
  concurrency: number;               // HTTP requests in flight (terminal-api and bucket together)
  retries: number;                   // retries of a network error or a 5xx answer
  retryBaseMs: number;               // backoff: retryBaseMs x 2^k before retry k (0-based)
  timeoutMs: number;                 // per HTTP request, body included
  fileOrigin: string;                // the origin every file and reference URL must have (BACKTEST_FILE_ORIGIN, fileOriginOf)
  maxFileBytes: number;              // the most bytes of one body that is not a data file, and of any inflated file
  fetch?: typeof fetch;              // tests
  log?: (event: string, fields: Record<string, unknown>) => void;
}

/** The options from the environment; a missing or invalid variable is a configuration error naming the variable
    (never its value). */
export function optionsFromEnv(env: Record<string, string | undefined> = process.env): TerminalOptions {
  const need = (k: string) => { const v = (env[k] ?? '').trim(); if (!v) throw new Error(`${k} is required.`); return v };
  const whole = (k: string, min: number) => {
    const v = Number(need(k));
    if (!Number.isSafeInteger(v) || v < min) throw new Error(`${k} must be a whole number of at least ${min}.`);
    return v;
  };
  const url = need('TERMINAL_URL').replace(/\/+$/, '');
  if (!/^https?:\/\/[^/?#]+$/.test(url)) throw new Error('TERMINAL_URL must be an http(s) origin without a path.');
  // credentials in the URL would reach the start log (config.ts describeConfig) and fetch refuses them anyway
  let parsed: URL | null = null;
  try { parsed = new URL(url) } catch { /* refused below */ }
  if (!parsed) throw new Error('TERMINAL_URL must be an http(s) origin without a path.');
  if (parsed.username || parsed.password) throw new Error('TERMINAL_URL must not contain a user name or password.');
  const proxyKey = need('TERMINAL_PROXY_KEY');
  if (proxyKey.length < 32) throw new Error('TERMINAL_PROXY_KEY must be at least 32 characters.');
  const fileOrigin = need('BACKTEST_FILE_ORIGIN');
  if (!fileOriginOf(fileOrigin)) throw new Error(FILE_ORIGIN_FORMAT);
  const cacheDir = (env.BACKTEST_CACHE_DIR ?? '').trim() || undefined;
  return {
    url, proxyKey, cacheBytes: whole('BACKTEST_CACHE_BYTES', 0), cacheDir, cacheDirBytes: cacheDir ? whole('BACKTEST_CACHE_DIR_BYTES', 1) : undefined,
    concurrency: whole('BACKTEST_DOWNLOAD_CONCURRENCY', 1), retries: whole('BACKTEST_DOWNLOAD_RETRIES', 0),
    retryBaseMs: whole('BACKTEST_RETRY_BASE_MS', 0), timeoutMs: whole('BACKTEST_HTTP_TIMEOUT_MS', 1),
    fileOrigin, maxFileBytes: whole('BACKTEST_MAX_FILE_BYTES', 1),
  };
}

/* ---- the bucket origin -------------------------------------------------------------------------------------------- */
const FILE_ORIGIN_FORMAT = 'BACKTEST_FILE_ORIGIN must be scheme://host[:port], http or https, the host lowercase and optionally starting with *. (as the CSP host-source https://*.t3.storageapi.dev).';
/** An origin pattern as a CSP host-source without a path: scheme, host (a leading '*.' matches one or more labels, never
    the bare suffix) and port (none: the scheme's default port only). Null when the text is not one. */
export function fileOriginOf(pattern: string): ((url: string) => boolean) | null {
  const m = /^(https?):\/\/(\*\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*)(?::(\d{1,5}))?$/.exec(pattern);
  if (!m) return null;
  const [, scheme, wild, host, port = ''] = m;
  if (port && (+port < 1 || +port > 65535)) return null;
  const defaultPort = (p: string) => p === '' || (scheme === 'https' && p === '443') || (scheme === 'http' && p === '80');
  return (url: string) => {
    let u: URL;
    try { u = new URL(url) } catch { return false }
    if (u.protocol !== `${scheme}:` || u.username || u.password) return false;
    if (port ? u.port !== port && !(defaultPort(port) && u.port === '') : u.port !== '') return false;
    return wild ? u.hostname.endsWith(`.${host}`) : u.hostname === host;
  };
}

/* ---- results -------------------------------------------------------------------------------------------------- */
/** A file a load read: what data_version is computed over, plus what it was. */
export interface ReadFile { ticker: string; dataset: FileSet; sha256: string; bytes: number; rows: number | null; year: number | null; pack: string | null; cached: boolean }
export interface LoadedTicker {
  ticker: string;
  prices: PriceSeries | null;                    // 'price' read
  broker_rows: BrokerRow[] | null;               // 'broker' read (null as well with keepBrokerRows: false)
  broker_columns?: BrokerColumns | null;         // 'broker' read with keepBrokerColumns (P3: a Flow indicator in the grammar)
  broker_gaps: BrokerGap[] | null;               // the publisher's gap markers
  flow: FlowData | null;                         // 'price' and 'broker' read: flow.ts on the ticker's price bars
  corporate_actions: CorporateAction[] | null;   // 'events' read; a ticker without events has an empty list
  broker_basis?: BasisAction[] | null;           // 'events' read: the price actions' broker basis (P9, datafile brokerBasis)
  trade_flow?: TradeDays | null;                 // 'trade_flow' read: the sessions (empty for a ticker without a file)
  /** EXEC-MULTI-TIMEFRAME: the bars of the timeframe asked (null: none asked, or none published), keyed on the exchange's
      clock (datafile intradaySeries), with the bars a year the manifest gives that timeframe */
  intraday?: { timeframe: string; series: PriceSeries | null; bars_per_year: number | null } | null;
  /** every intraday timeframe of the ticker (/bundle `timeframes`) */
  timeframes?: Record<string, TimeframeInfo>;
  data_through: Partial<Record<FileSet, string | null>>;   // per dataset, as the manifest has it
  first_year: Partial<Record<FileSet, number | null>>;
  generated_at: string | null;                   // the manifest's generated_at
  files: ReadFile[];
}
export interface Loaded {
  tickers: Record<string, LoadedTicker>;         // in the order asked
  files: ReadFile[];                             // every file read, sorted by ticker, dataset, sha256
  data_version: string;                          // datafile.ts dataVersion over `files`
}
export interface LoadOptions { keepBrokerRows?: boolean; keepBrokerColumns?: boolean; timeframe?: string }   // false: only the flow is kept (portfolio memory); columns: P3; timeframe: its intraday bars too
/** A row of terminal-api's ticker reference file. groups: the ticker's value of every other column (the file's
    classifications, today sector and industry; PF6), null when it has none: a value that is not a string, '', or
    'Undefined' (DATABASE_SCHEMA.md IDX_Stock_Universe."Sector"/"Industry": the source gives no classification; the
    publisher stores it as the table has it, so the reader sets it apart). */
export interface TickerRef { ticker: string; name: string | null; type: string | null; groups: Record<string, string | null> }
/** The ticker reference file: its rows, and the keys of `groups` in the file's column order (the catalog's groupings). */
export interface TickerReference { groupings: string[]; tickers: TickerRef[] }
/** The value of a classification column, null when it is unclassified (TickerRef groups). */
export const classification = (v: unknown): string | null => typeof v === 'string' && v !== '' && v !== 'Undefined' ? v : null;
/** classification: IDX_Broker_Profile's label (Institutional-heavy, Retail-heavy, Mixed, Niche) where the reference file
    has the column (FL34 and the class: broker scopes, EXEC-BACKTEST-REVAMP P3), else null. */
export interface BrokerRef { code: string; name: string | null; type: string | null; classification?: string | null }
/** EXEC-BACKTEST-LOAD (user 2026-10-27, K1): the publisher run the published files belong to (terminal-api GET /state:
    state.json, written last by each run) and the newest price and broker dates of the whole tables at that run. */
export interface Publication { finished_at: string; price_through: string | null; broker_through: string | null;
  /** EXEC-TRADE-FLOW-IND: the newest session of the trade flow the run published (state.json trade_flow_through), null
      when the publication carries none (an older publisher, or no table yet) */
  trade_flow_through?: string | null }

/** The caller's freshness check (CONTRACT.md sections 2-3, FLOW_DATA_CHECK.md): a dataset whose manifest data_through is
    before `to` (or has none) cannot serve a period that ends on `to`. */
export function checkDataThrough(t: LoadedTicker, dataset: Dataset, to: string): void {
  const through = t.data_through[dataset];
  if (!through || through < to)
    throw new DataError('DATA_UNAVAILABLE', `${t.ticker} ${dataset} is published through ${through ?? 'no date'}; the period ends on ${to}.`, `${t.ticker}.${dataset}`, { data_through: through ?? null, to });
}
/** What a /bundle answer says is not published for the datasets asked: the first dataset other than events without any
    file (the publisher writes an events file only for a ticker with events, so no events file = no corporate action),
    as the DataError loadTicker raises for it; null when every dataset has its files. */
export function unpublished(b: { ticker: string; datasets: Partial<Record<FileSet, { files: readonly unknown[] }>>; intraday?: { timeframe: string } | null }, datasets: readonly FileSet[]): DataError | null {
  for (const name of datasets) if (!OPTIONAL_DATASETS.includes(name) && !b.datasets[name]?.files.length)
    return name === 'intraday'
      ? new DataError('DATA_MISSING', `No ${b.intraday?.timeframe ?? 'intraday'} bars are published for ${b.ticker}.`, `${b.ticker}.intraday`)
      : new DataError('DATA_MISSING', `No ${name} file is published for ${b.ticker}.`, `${b.ticker}.${name}`);
  return null;
}
/** The caller's range check: the ticker has a price bar inside [from, to] (an intraday bar of the day `to` too, timekey.ts). */
export function checkPriceRange(t: LoadedTicker, from: string, to: string, series: PriceSeries | null | undefined = t.prices): void {
  const d = series?.dates;   // EXEC-MULTI-TIMEFRAME: an intraday run's own bars (LoadedTicker.intraday)
  if (!d || !d.some(x => inPeriod(x, from, to)))
    throw new DataError('DATA_MISSING', `${t.ticker} has no published price bar from ${from} to ${to}.`, t.ticker, { from, to, first: d?.[0] ?? null, last: d?.[d.length - 1] ?? null });
}

/* ---- plumbing -------------------------------------------------------------------------------------------------- */
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** At most n tasks at a time, first come first served. */
class Gate {
  private free: number; private queue: (() => void)[] = [];
  constructor(n: number) { this.free = n }
  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.free > 0) this.free--; else await new Promise<void>(ok => this.queue.push(ok));
    try { return await task() } finally { const next = this.queue.shift(); if (next) next(); else this.free++ }
  }
}

class MemoryCache {
  private map = new Map<string, Uint8Array>(); private budget: number; size = 0;
  constructor(budget: number) { this.budget = budget }
  get(sha: string): Uint8Array | undefined {
    const v = this.map.get(sha);
    if (v) { this.map.delete(sha); this.map.set(sha, v) }          // most recently used last
    return v;
  }
  has(sha: string): boolean { return this.map.has(sha) }            // no use: the order is kept
  set(sha: string, v: Uint8Array): void {
    if (v.byteLength > this.budget) return;
    this.delete(sha);
    this.map.set(sha, v); this.size += v.byteLength;
    for (const [k, old] of this.map) { if (this.size <= this.budget) break; this.map.delete(k); this.size -= old.byteLength }
  }
  delete(sha: string): void { const v = this.map.get(sha); if (v) { this.map.delete(sha); this.size -= v.byteLength } }
}

/** Files <sha256>.json.gz in one directory that every client on it shares: the job, preview and HTTP threads (each has
    its own client), a thread started again after kill(), another replica on the same volume. A preview and the run
    after it read the same files on two threads, so a file one of them downloaded must serve the other (no second
    download, no second /bundle answer for it). The directory is therefore the truth and this instance's index
    (sha256 -> bytes and last use, as this instance last saw them) only a hint:
    - has and get look at the file itself: one another client put is adopted, one another client removed is forgotten
      and a miss (ENOENT is never an error);
    - the budget is the directory's total, not this instance's: after every put the directory is listed (one readdir;
      a name not seen before is stat'ed once), since files other clients put since this instance last looked are in
      no view of its own, and while the total is over the budget the least recently used files are removed;
    - a put never removes the file it put, nor one another download (another client's or this one's) put while it was
      writing (a name the listing taken before its rename did not have): two clients that put at once would otherwise
      each remove the other's file and leave neither, when the two together are over the budget. The directory can
      then be over the budget until the next put, by the files put at once;
    - a *.tmp is a write in flight, neither counted nor removed, unless it was not written for STALE_TMP_MS: a live
      write changes its time with every chunk and renames it at once, so such a file is one that kill() (a timeout, a
      preview whose caller left, shutdown) cut off before its rename, and nothing else would ever remove it;
    - recency is a file's modification time, which its write sets and every use refreshes (touch, a memory hit too), so
      least recently used means by any client; a candidate's time is checked (stat) against the time it was queued
      with before it is removed, because another client, or this one, may have used it since, and one used meanwhile
      takes its new place in the order;
    - a directory that cannot be created (EACCES, ENOTDIR, a volume not mounted) is no disk cache, as cacheBytes 0 is
      no memory cache, never a failed load: has and get answer a miss, put fails (fetchFile logs terminal_cache_error
      and the load goes on), and the next call tries to create it again.
    A file appears only by the rename of a whole one (a reader never sees half a file) and every copy is checked when it
    is used (fetchFile: inflateVerified), so a race between clients can cost a download, never an error or a wrong file. */
const CACHED = /^([0-9a-f]{64})\.json\.gz$/, WRITING = /^[0-9a-f]{64}\.json\.gz\.\d+\.[0-9a-z]*\.tmp$/;   // put's names
const STALE_TMP_MS = 60 * 60 * 1000;            // a *.tmp not written for this long was cut off by kill() (above)
const gone = (e: unknown) => (e as { code?: string })?.code === 'ENOENT';
type Seen = { bytes: number; used: number };      // used: the file's modification time (ms), as last seen
class DiskCache {
  private index = new Map<string, Seen>(); private ready: Promise<void> | null = null; private fitting: Promise<void> = Promise.resolve();
  private dir: string; private budget: number;
  constructor(dir: string, budget: number) { this.dir = dir; this.budget = budget }
  private file = (sha: string) => path.join(this.dir, `${sha}.json.gz`);
  /** The directory, created once; a failure is not kept, so the next call tries again. */
  private init(): Promise<void> { return this.ready ||= mkdir(this.dir, { recursive: true }).then(() => {}, e => { this.ready = null; throw e }) }
  /** The directory's cached files (sha256) and the *.tmp of put's writes. */
  private async list(): Promise<{ cached: Set<string>; writing: string[] }> {
    const cached = new Set<string>(), writing: string[] = [];
    for (const name of await readdir(this.dir)) { const m = CACHED.exec(name); if (m) cached.add(m[1]); else if (WRITING.test(name)) writing.push(name) }
    return { cached, writing };
  }
  async has(sha: string): Promise<boolean> {
    try { await this.init(); const s = await stat(this.file(sha)); this.index.set(sha, { bytes: s.size, used: s.mtimeMs }); return true }
    catch { this.index.delete(sha); return false }                     // never put, removed by another client, no directory: a miss
  }
  async get(sha: string): Promise<Uint8Array | null> {
    try { await this.init() } catch { return null }                    // no directory: a miss
    let b: Uint8Array;
    try { b = new Uint8Array(await readFile(this.file(sha))) }
    catch (e) { if (gone(e)) this.index.delete(sha); else await this.drop(sha); return null }
    this.index.set(sha, { bytes: b.byteLength, used: Date.now() });
    await this.touch(sha);
    return b;
  }
  /** The file was used now (read from disk or from a memory cache): every client's least recently used sees it. The
      index entry is replaced, never changed in place: fit compares a candidate's time with the one it queued. */
  async touch(sha: string): Promise<void> {
    const now = new Date();
    try { await utimes(this.file(sha), now, now); const s = this.index.get(sha); if (s) this.index.set(sha, { bytes: s.bytes, used: now.getTime() }) }
    catch (e) { if (gone(e)) this.index.delete(sha) }                  // removed meanwhile: its next use is a miss
  }
  async put(sha: string, bytes: Uint8Array): Promise<void> {
    await this.init();                                                  // no directory: the put fails, the load goes on
    if (bytes.byteLength > this.budget) return;
    const tmp = `${this.file(sha)}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    // the files there before the rename, listed while the file is written: any other is put meanwhile and this put keeps it
    const listed = this.list(); listed.catch(() => {});
    let before: Set<string>;
    try { await writeFile(tmp, bytes); before = (await listed).cached; await rename(tmp, this.file(sha)) }   // a reader never sees half a file
    catch (e) { await unlink(tmp).catch(() => {}); throw e }           // no *.tmp left behind: no budget counts one
    // a file put meanwhile by another download (another URL, another client) is one name in the listing: counted once
    this.index.set(sha, { bytes: bytes.byteLength, used: Date.now() });
    const fit = this.fitting.then(() => this.fit(sha, before));        // one at a time: each lists the puts before it
    this.fitting = fit.catch(() => {});
    await fit;
  }
  /** The directory's files brought within the budget, least recently used removed first; `kept` (just put) and a file
      that is not in `before` (put by another client while `kept` was written) never. */
  private async fit(kept: string, before: Set<string>): Promise<void> {
    const { cached: names, writing } = await this.list(), stale = Date.now() - STALE_TMP_MS;
    await Promise.all(writing.map(async name => {                       // a write kill() cut off: removed once stale
      const at = path.join(this.dir, name), s = await stat(at).catch(() => null);
      if (s && s.mtimeMs < stale) await unlink(at).catch(() => {});
    }));
    for (const sha of [...this.index.keys()]) if (!names.has(sha)) this.index.delete(sha);   // removed by another client
    await Promise.all([...names].filter(sha => !this.index.has(sha)).map(async sha => {      // put by another client
      try { const s = await stat(this.file(sha)); this.index.set(sha, { bytes: s.size, used: s.mtimeMs }) } catch { /* removed meanwhile */ }
    }));
    let total = 0;
    for (const s of this.index.values()) total += s.bytes;
    if (total <= this.budget) return;
    // [sha, bytes, used] as they are now: a use while this runs (touch) replaces the index entry, never these
    type Queued = [string, number, number];
    const queue = [...this.index].filter(([sha]) => sha !== kept && before.has(sha)).map(([sha, s]): Queued => [sha, s.bytes, s.used]).sort((a, b) => a[2] - b[2]);
    const checked = new Set<string>();
    while (total > this.budget && queue.length) {
      let [sha, bytes, used] = queue.shift() as Queued;
      if (!checked.has(sha)) {                                          // its time as the directory has it now, once
        checked.add(sha);
        const s = await stat(this.file(sha)).catch(() => null);
        if (!s) { this.index.delete(sha); total -= bytes; continue }    // removed meanwhile
        total += s.size - bytes; bytes = s.size;
        this.index.set(sha, { bytes, used: s.mtimeMs });
        if (s.mtimeMs !== used) {                                       // used (or put again) since: its new place in the order
          let lo = 0, hi = queue.length;
          while (lo < hi) { const mid = (lo + hi) >> 1; if (queue[mid][2] <= s.mtimeMs) lo = mid + 1; else hi = mid }
          queue.splice(lo, 0, [sha, bytes, s.mtimeMs]);
          continue;
        }
      }
      await this.drop(sha); total -= bytes;
    }
  }
  async drop(sha: string): Promise<void> {
    this.index.delete(sha);
    await unlink(this.file(sha)).catch(() => {});                       // removed already (another client): the same
  }
}

interface Answer { status: number; bytes: Uint8Array }
interface BundleFile extends FileEntry { rows?: number; year?: number; pack?: string; part?: string }
interface BundleDataset { data_through: string | null; first_year: number | null; files: BundleFile[] }
/** granted_at: the client's monotonic clock (performance.now(), ms) when the /bundle request was sent; terminal-api
    presigns the URLs after it, so an age counted from it is never less than theirs. expires_in_seconds: the URLs'
    lifetime as answered, null when the answer has none (usable is then false). */
interface Bundle {
  ticker: string; generated_at: string | null; granted_at: number; expires_in_seconds: number | null; datasets: Partial<Record<FileSet, BundleDataset>>;
  /** EXEC-MULTI-TIMEFRAME: the timeframe asked (its files are datasets.intraday), how its bars are read */
  intraday: { timeframe: string; bars_per_year: number | null; utc_offset_seconds: number | null } | null;
  timeframes: Record<string, TimeframeInfo>;
}

const json = (b: Uint8Array): any => { try { return JSON.parse(new TextDecoder().decode(b)) } catch { return null } };
/** The most bytes a body may have by its status, and the error when it has more (http reads no further). */
type Cap = (status: number) => { bytes: number; error: () => DataError };
/** A body read as a stream, dropped once it passes the cap (the connection is cancelled; nothing more is buffered). */
async function readBody(res: Response, cap: ReturnType<Cap>): Promise<Uint8Array> {
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > cap.bytes) { await res.body?.cancel().catch(() => {}); throw cap.error() }
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const parts: Uint8Array[] = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > cap.bytes) { await reader.cancel().catch(() => {}); throw cap.error() }
    parts.push(value);
  }
  const out = new Uint8Array(n); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength }
  return out;
}
const upstream = (b: Uint8Array) => {
  const j = json(b), code = j && typeof j.error === 'string' ? j.error : null, message = j && typeof j.message === 'string' ? j.message : null;
  return { code, message };
};

/* ---- the client ------------------------------------------------------------------------------------------------ */
export class TerminalClient {
  private o: TerminalOptions; private gate: Gate; private mem: MemoryCache; private disk: DiskCache | null;
  private fetch: typeof fetch; private inflight = new Map<string, Promise<{ doc: Columnar; cached: boolean }>>();   // sha256 + URL
  private onBucket: (url: string) => boolean;
  stats = { bundles: 0, downloads: 0, download_bytes: 0, cache_hits: 0, retries: 0 };

  constructor(o: TerminalOptions) {
    for (const [k, min] of [['cacheBytes', 0], ['concurrency', 1], ['retries', 0], ['retryBaseMs', 0], ['timeoutMs', 1], ['maxFileBytes', 1]] as const)
      if (!Number.isSafeInteger(o[k]) || (o[k] as number) < min) throw new Error(`TerminalClient: ${k} must be a whole number of at least ${min}.`);
    if (!o.url || !o.proxyKey) throw new Error('TerminalClient: url and proxyKey are required.');
    const onBucket = typeof o.fileOrigin === 'string' ? fileOriginOf(o.fileOrigin) : null;
    if (!onBucket) throw new Error('TerminalClient: fileOrigin must be an origin pattern (fileOriginOf).');
    this.onBucket = onBucket;
    if (o.cacheDir && !(Number.isSafeInteger(o.cacheDirBytes) && (o.cacheDirBytes as number) >= 1)) throw new Error('TerminalClient: cacheDirBytes is required with cacheDir.');
    this.o = { ...o, url: o.url.replace(/\/+$/, '') };
    this.gate = new Gate(o.concurrency); this.mem = new MemoryCache(o.cacheBytes);
    this.disk = o.cacheDir ? new DiskCache(o.cacheDir, o.cacheDirBytes as number) : null;
    this.fetch = o.fetch ?? globalThis.fetch;
  }
  private log(event: string, fields: Record<string, unknown>) { try { this.o.log?.(event, fields) } catch { /* logging never fails a load */ } }

  /** One HTTP exchange with the retry rule: network errors (timeouts included) and 5xx are retried, anything else is
      answered as it is. The body is read inside the attempt, so a connection lost mid-body is a network error; a body
      over its cap is the cap's error at once (never retried, never read to its end). */
  private async http(url: string, init: RequestInit, what: string, field: string | undefined, cap: Cap): Promise<Answer> {
    for (let attempt = 0; ; attempt++) {
      let answer: Answer | null = null, failure = '';
      try {
        answer = await this.gate.run(async () => {
          const res = await this.fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(this.o.timeoutMs) });
          return { status: res.status, bytes: await readBody(res, cap(res.status)) };
        });
      } catch (e) { if (e instanceof DataError) throw e; failure = (e as Error)?.name || 'Error' }
      if (answer && answer.status < 500) return answer;
      if (attempt >= this.o.retries) {
        const why = answer ? `answered ${answer.status}` : `could not be reached (${failure})`;
        throw new DataError('DATA_UNAVAILABLE', `${what} ${why}${attempt ? ` after ${attempt + 1} tries` : ''}.`, field, answer ? { status: answer.status, ...upstream(answer.bytes) } : { network: failure });
      }
      this.stats.retries++;
      this.log('terminal_retry', { what, attempt: attempt + 1, ...(answer ? { status: answer.status } : { error: failure }) });
      await sleep(this.o.retryBaseMs * 2 ** attempt);
    }
  }

  private async api(method: 'GET' | 'POST', p: string, body: unknown, what: string, field?: string): Promise<any> {
    const headers: Record<string, string> = { [PROXY_HEADER]: this.o.proxyKey, accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const max = this.o.maxFileBytes, cap: Cap = () => ({ bytes: max, error: () => new DataError('DATA_UNAVAILABLE', `${what}: terminal-api answered more than ${max} bytes.`, field) });
    const a = await this.http(this.o.url + API + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, what, field, cap);
    if (a.status === 200) {
      const j = json(a.bytes);
      if (!j || typeof j !== 'object') throw new DataError('DATA_UNAVAILABLE', `${what}: terminal-api answered something that is not JSON.`, field);
      return j;
    }
    const u = upstream(a.bytes), said = u.code ? ` (${u.code}${u.message ? `: ${u.message}` : ''})` : '';
    throw new DataError(a.status === 404 ? 'DATA_MISSING' : 'DATA_UNAVAILABLE', `${what}: terminal-api answered ${a.status}${said}.`, field, { status: a.status, ...u });
  }

  /** terminal-api /bundle of one ticker (packs: true), checked for the shape the decoders rely on. */
  async bundle(ticker: string, datasets: readonly Dataset[], timeframe?: string): Promise<Bundle> {
    if (typeof ticker !== 'string' || !TICKER.test(ticker)) throw new DataError('DATA_MISSING', `${JSON.stringify(ticker)} is not a ticker terminal-api publishes.`, 'ticker');
    const asked = [...new Set(datasets)];
    if (timeframe !== undefined && !isIntradayTf(timeframe)) throw new TypeError(`bundle: ${JSON.stringify(timeframe)} is not an intraday timeframe.`);
    if ((!asked.length && timeframe === undefined) || asked.some(d => !DATASETS.includes(d))) throw new TypeError(`bundle: datasets must be some of ${DATASETS.join(', ')} (none only with a timeframe).`);
    const t0 = Date.now(), granted_at = performance.now();
    this.stats.bundles++;
    const b = await this.api('POST', '/bundle', { ticker, datasets: asked, packs: true, ...(timeframe !== undefined ? { timeframe } : {}) }, `The data of ${ticker}`, ticker);
    const bad = (why: string) => new DataError('DATA_INTEGRITY', `terminal-api /bundle for ${ticker}: ${why}.`, ticker);
    if (b.ticker !== ticker) throw bad(`answered for ${JSON.stringify(b.ticker)}`);
    if (!b.datasets || typeof b.datasets !== 'object') throw bad('no datasets');
    const ttl = b.expires_in_seconds;
    const out: Bundle = { ticker, generated_at: typeof b.generated_at === 'string' ? b.generated_at : null, granted_at,
      expires_in_seconds: typeof ttl === 'number' && Number.isFinite(ttl) && ttl >= 0 ? ttl : null, datasets: {}, intraday: null, timeframes: {} };
    const fileOf = (name: string) => (f: any, k: number): BundleFile => {
      if (!f || typeof f.url !== 'string' || !/^https?:\/\//.test(f.url) || typeof f.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(f.sha256)
        || !Number.isSafeInteger(f.bytes) || f.bytes < 0) throw bad(`${name} file ${k + 1} has no valid url, sha256 or bytes`);
      if (!this.onBucket(f.url)) throw bad(`${name} file ${k + 1} is not on the bucket origin ${this.o.fileOrigin} (BACKTEST_FILE_ORIGIN)`);
      return { url: f.url, sha256: f.sha256, bytes: f.bytes, ...(Number.isSafeInteger(f.rows) ? { rows: f.rows } : {}),
               ...(Number.isSafeInteger(f.year) ? { year: f.year } : {}), ...(typeof f.pack === 'string' ? { pack: f.pack } : {}),
               ...(typeof f.part === 'string' ? { part: f.part } : {}) };
    };
    for (const name of asked) {
      const ds = b.datasets[name];
      if (!ds || !Array.isArray(ds.files)) throw bad(`no ${name} entry`);
      out.datasets[name] = { data_through: typeof ds.data_through === 'string' ? ds.data_through : null, first_year: Number.isSafeInteger(ds.first_year) ? ds.first_year : null, files: ds.files.map(fileOf(name)) };
    }
    const whole = (v: unknown, least: number) => Number.isSafeInteger(v) && (v as number) >= least ? v as number : null;
    if (timeframe !== undefined) {
      // EXEC-MULTI-TIMEFRAME: the timeframe's files (archive first, then the current period); none when the ticker has
      // no bar of it; a plan's lock is never read as "none"
      const x = b.datasets.intraday;
      if (!x || x.timeframe !== timeframe) throw bad(`no intraday entry of ${timeframe}`);
      if (x.locked) throw new DataError('DATA_UNAVAILABLE', `terminal-api did not grant the ${timeframe} bars of ${ticker} (${String(x.capability ?? 'locked')}).`, `${ticker}.intraday`);
      if (!Array.isArray(x.files)) throw bad('no intraday files');
      out.datasets.intraday = { data_through: typeof x.last === 'string' ? x.last : null, first_year: null, files: x.files.map(fileOf('intraday')) };
      out.intraday = { timeframe, bars_per_year: whole(x.bars_per_year, 1), utc_offset_seconds: Number.isSafeInteger(x.utc_offset_seconds) ? x.utc_offset_seconds : null };
    }
    if (b.timeframes && typeof b.timeframes === 'object') for (const [tf, v] of Object.entries(b.timeframes as Record<string, any>)) {
      if (!isIntradayTf(tf) || !v || typeof v !== 'object') continue;
      out.timeframes[tf] = { first: typeof v.first === 'string' ? v.first : null, last: typeof v.last === 'string' ? v.last : null, rows: whole(v.rows, 0), bars_per_year: whole(v.bars_per_year, 1) };
    }
    const sets = Object.keys(out.datasets) as FileSet[];
    this.log('terminal_bundle', { ticker, datasets: asked, ...(timeframe !== undefined ? { timeframe } : {}), files: sets.reduce((n, d) => n + (out.datasets[d]?.files.length ?? 0), 0), ms: Date.now() - t0 });
    return out;
  }

  /** Whether b's presigned URLs can still serve a download started now: b's age plus the longest one HTTP request may
      take (timeoutMs, BACKTEST_HTTP_TIMEOUT_MS, body included) is under their lifetime. The bucket checks a URL when
      the request reaches it, so the timeout is also the margin for a request that waits for a free slot
      (concurrency); one that waits longer, or a retry of it, can still find its URL expired (the bucket's 403, on
      which load.ts asks a new answer once). */
  usable(b: Bundle): boolean {
    return b.expires_in_seconds !== null && performance.now() - b.granted_at + this.o.timeoutMs < b.expires_in_seconds * 1000;
  }

  /** Whether every file b names is in the memory or the disk cache, so loading b needs none of its URLs: file()
      checks each copy again when it is used, and one that fails its check (or was dropped meanwhile) is downloaded
      from its URL, whose 403 once expired load.ts answers with a new /bundle. */
  async cached(b: Bundle): Promise<boolean> {
    for (const ds of Object.values(b.datasets)) for (const f of (ds as BundleDataset).files)
      if (!this.mem.has(f.sha256) && !(this.disk && await this.disk.has(f.sha256))) return false;
    return true;
  }

  /** One file: from the cache (checked again) or downloaded from its presigned URL without credentials, then checked
      against its sha256 and size (inflateVerified) and kept in the cache. A download in flight is joined only by a
      caller of the same URL (the header: Cache). */
  async file(f: FileEntry, what: string, field?: string): Promise<{ doc: Columnar; cached: boolean }> {
    const k = `${f.sha256} ${f.url}`;
    let p = this.inflight.get(k);
    if (!p) {
      p = this.fetchFile(f, what, field).finally(() => this.inflight.delete(k));
      this.inflight.set(k, p);
    }
    return p;
  }
  private async fetchFile(f: FileEntry, what: string, field?: string): Promise<{ doc: Columnar; cached: boolean }> {
    for (const where of ['memory', 'disk'] as const) {
      const bytes = where === 'memory' ? this.mem.get(f.sha256) : this.disk ? await this.disk.get(f.sha256) : null;
      if (!bytes) continue;
      try {
        const doc = await inflateVerified(bytes, f, what, this.o.maxFileBytes);
        if (where === 'disk') this.mem.set(f.sha256, bytes); else await this.disk?.touch(f.sha256);   // a use: every client's recency
        this.stats.cache_hits++;
        this.log('terminal_file', { what, bytes: f.bytes, cached: where });
        return { doc, cached: true };
      } catch {                                                         // a damaged copy is never used: drop it and download
        if (where === 'memory') this.mem.delete(f.sha256); else await this.disk?.drop(f.sha256);
      }
    }
    const t0 = Date.now();
    // no header: the URL is the only credential; the file has its manifest size, an error answer at most maxFileBytes
    const cap: Cap = status => status === 200
      ? { bytes: f.bytes, error: () => new DataError('DATA_INTEGRITY', `${what} has more than the ${f.bytes} bytes its manifest says.`, field) }
      : { bytes: this.o.maxFileBytes, error: () => new DataError('DATA_UNAVAILABLE', `${what}: the bucket answered ${status} with more than ${this.o.maxFileBytes} bytes.`, field, { status }) };
    const a = await this.http(f.url, { method: 'GET' }, what, field, cap);
    if (a.status !== 200) {
      const missing = a.status === 404;
      throw new DataError(missing ? 'DATA_MISSING' : 'DATA_UNAVAILABLE', missing ? `${what} is named by the manifest but not in the bucket (404).`
        : `${what}: the bucket refused the presigned URL (${a.status}${a.status === 403 ? '; it may have expired' : ''}).`, field, { status: a.status });
    }
    this.stats.downloads++; this.stats.download_bytes += a.bytes.byteLength;
    let doc: Columnar;
    try { doc = await inflateVerified(a.bytes, f, what, this.o.maxFileBytes) }
    catch (e) { if (e instanceof DataError && !e.field) e.field = field; throw e }
    this.mem.set(f.sha256, a.bytes);
    if (this.disk) await this.disk.put(f.sha256, a.bytes).catch(e => this.log('terminal_cache_error', { error: (e as { code?: string })?.code ?? (e as Error)?.name }));
    this.log('terminal_file', { what, bytes: f.bytes, ms: Date.now() - t0, cached: false });
    return { doc, cached: false };
  }

  /** One ticker's datasets, decoded. Every dataset asked must have a file (DATA_MISSING otherwise), except events: the
      publisher writes an events file only for a ticker with events (no file = no corporate action). */
  async loadTicker(ticker: string, datasets: readonly Dataset[], opts: LoadOptions = {}): Promise<LoadedTicker> {
    const b = await this.bundle(ticker, datasets, opts.timeframe), files: ReadFile[] = [], docs: Partial<Record<FileSet, Columnar[]>> = {};
    const t: LoadedTicker = { ticker, prices: null, broker_rows: null, broker_gaps: null, flow: null, corporate_actions: null,
      data_through: {}, first_year: {}, generated_at: b.generated_at, files, timeframes: b.timeframes };
    // a timeframe without bars of this ticker is no error here: the caller decides (load.ts: the run's own timeframe is
    // DATA_MISSING, a higher one a condition reads is TIMEFRAME_UNAVAILABLE in the engine)
    const none = unpublished(b, (Object.keys(b.datasets) as FileSet[]).filter(n => n !== 'intraday'));
    if (none) throw none;
    await Promise.all((Object.keys(b.datasets) as FileSet[]).map(async name => {
      const ds = b.datasets[name] as BundleDataset;
      t.data_through[name] = ds.data_through; t.first_year[name] = ds.first_year;
      docs[name] = await Promise.all(ds.files.map(async f => {
        const label = `${ticker} ${name} ${name === 'intraday' ? `${b.intraday?.timeframe} ${f.part ?? 'all'}` : f.pack ?? f.year ?? 'all'}`;
        const { doc, cached } = await this.file(f, label, `${ticker}.${name}`);
        files.push({ ticker, dataset: name, sha256: f.sha256, bytes: f.bytes, rows: f.rows ?? null, year: f.year ?? null, pack: f.pack ?? null, cached });
        return doc;
      }));
    }));
    if (docs.price) t.prices = priceSeries(ticker, docs.price);
    if (b.intraday) {
      const x = b.intraday, d = docs.intraday ?? [];
      if (d.length && x.utc_offset_seconds === null) throw new DataError('DATA_INTEGRITY', `terminal-api /bundle for ${ticker}: the ${x.timeframe} bars have no utc_offset_seconds.`, `${ticker}.intraday`);
      t.intraday = { timeframe: x.timeframe, series: d.length ? intradaySeries(ticker, x.timeframe, d, x.utc_offset_seconds as number) : null, bars_per_year: x.bars_per_year };
    }
    if (docs.events) { t.corporate_actions = corporateActions(docs.events); t.broker_basis = brokerBasis(docs.events, t.corporate_actions) }
    if (docs.trade_flow) t.trade_flow = tradeFlowDays(ticker, docs.trade_flow);
    if (docs.broker) {
      const rows = brokerRows(docs.broker), gaps = brokerGaps(docs.broker);
      // P9: the columns the grammar's Flow indicators read have their lots on the published prices' basis
      if (opts.keepBrokerColumns) t.broker_columns = onPriceBasis(brokerColumns(docs.broker), t.broker_basis ?? []);
      t.broker_gaps = gaps;
      if (opts.keepBrokerRows !== false) t.broker_rows = rows;
      if (t.prices) t.flow = flowData(rows, t.prices.dates, gaps);
    }
    files.sort(byFile);
    return t;
  }

  /** Several tickers (each once, in the order asked), at most `concurrency` of them in flight; the first error stops the
      load (no further ticker is started) and is thrown. */
  async loadTickers(tickers: readonly string[], datasets: readonly Dataset[], opts: LoadOptions = {}): Promise<Loaded> {
    const list = [...new Set(tickers)], out: (LoadedTicker | undefined)[] = new Array(list.length);
    let next = 0, failed: unknown = null;
    const lane = async () => {
      while (!failed && next < list.length) {
        const k = next++;
        try { out[k] = await this.loadTicker(list[k], datasets, opts) } catch (e) { failed ||= e }
      }
    };
    await Promise.all(Array.from({ length: Math.min(this.o.concurrency, list.length) }, lane));
    if (failed) throw failed;
    const loaded = out as LoadedTicker[], files = loaded.flatMap(t => t.files).sort(byFile);
    return { tickers: Object.fromEntries(loaded.map(t => [t.ticker, t])), files, data_version: await dataVersion(files) };
  }

  /** One ticker's manifest (terminal-api GET /manifest/{ticker}) without granting any file: data_through per dataset, as
      /bundle reports it, and last_bar, the date of the newest row of its yearly price files (the newest `last` of the
      price years: publisher.py publish writes each file's last row date; the price pack /bundle hands out holds the
      same rows, publish_packs), null without a price file. A ticker terminal-api does not publish is DATA_MISSING
      (its 404). */
  async manifest(ticker: string): Promise<{ ticker: string; data_through: Partial<Record<Dataset, string | null>>; last_bar: string | null; intraday: Record<string, { last_session: string | null; bars_per_year: number | null }> }> {
    if (typeof ticker !== 'string' || !TICKER.test(ticker)) throw new DataError('DATA_MISSING', `${JSON.stringify(ticker)} is not a ticker terminal-api publishes.`, 'ticker');
    const m = await this.api('GET', `/manifest/${ticker}`, undefined, `The manifest of ${ticker}`, ticker);
    const bad = (why: string) => new DataError('DATA_INTEGRITY', `terminal-api /manifest for ${ticker}: ${why}.`, ticker);
    if (m.ticker !== ticker || !m.datasets || typeof m.datasets !== 'object') throw bad(`not the manifest of ${ticker}`);
    const data_through: Partial<Record<Dataset, string | null>> = {};
    for (const name of DATASETS) if (m.datasets[name]) data_through[name] = typeof m.datasets[name].data_through === 'string' ? m.datasets[name].data_through : null;
    const years = m.datasets.price?.years ?? {};
    if (!years || typeof years !== 'object' || Array.isArray(years)) throw bad('the price years are not a list of files');
    let last_bar: string | null = null;
    for (const [y, f] of Object.entries(years as Record<string, { last?: unknown }>)) {
      if (!f || typeof f.last !== 'string' || !isIsoDate(f.last)) throw bad(`the price file of ${y} has no last date`);
      if (last_bar === null || f.last > last_bar) last_bar = f.last;
    }
    // EXEC-MULTI-TIMEFRAME: each intraday timeframe's newest session (its last bar on the exchange's clock)
    const intraday: Record<string, { last_session: string | null; bars_per_year: number | null }> = {};
    if (m.intraday && typeof m.intraday === 'object') for (const [tf, v] of Object.entries(m.intraday as Record<string, any>)) {
      if (!isIntradayTf(tf) || !v || typeof v !== 'object') continue;
      const at = typeof v.last === 'string' ? Date.parse(v.last) : NaN, off = v.utc_offset_seconds;
      intraday[tf] = { last_session: Number.isFinite(at) && Number.isSafeInteger(off) ? barKey(at / 1000, off).slice(0, 10) : null,
        bars_per_year: Number.isSafeInteger(v.bars_per_year) && v.bars_per_year >= 1 ? v.bars_per_year : null };
    }
    return { ticker, data_through, last_bar, intraday };
  }

  /** The publication the files belong to (terminal-api GET /state; no file granted, no quota). null when terminal-api
      cannot say (an older terminal-api without the route, or state.json unreadable): a caller then keeps nothing it
      derives. */
  async publication(): Promise<Publication | null> {
    let j: any;
    try { j = await this.api('GET', '/state', undefined, 'The publication state') }
    catch (e) { if (e instanceof DataError) return null; throw e }
    if (!j || typeof j.finished_at !== 'string' || !j.finished_at) return null;
    const day = (v: unknown) => typeof v === 'string' && isIsoDate(v) ? v : null;
    return { finished_at: j.finished_at, price_through: day(j.price_through), broker_through: day(j.broker_through), trade_flow_through: day(j.trade_flow_through) };
  }

  /** A reference list (terminal-api /reference/{name}): the tickers with name, type and every other column as a
      grouping (TickerReference; ticker, name and type are required, any further column is read by name, PF6), or the
      brokers with name and type. */
  async reference(name: 'tickers'): Promise<TickerReference>;
  async reference(name: 'brokers'): Promise<BrokerRef[]>;
  async reference(name: 'tickers' | 'brokers'): Promise<TickerReference | BrokerRef[]> {
    if (name !== 'tickers' && name !== 'brokers') throw new TypeError('reference: tickers or brokers.');
    const what = `The ${name} reference`, j = await this.api('GET', `/reference/${name}`, undefined, what, name);
    if (typeof j.url !== 'string' || !/^https?:\/\//.test(j.url)) throw new DataError('DATA_INTEGRITY', `${what}: terminal-api answered no URL.`, name);
    if (!this.onBucket(j.url)) throw new DataError('DATA_INTEGRITY', `${what}: terminal-api answered a URL that is not on the bucket origin ${this.o.fileOrigin} (BACKTEST_FILE_ORIGIN).`, name);
    // no manifest gives a reference file's size: BACKTEST_MAX_FILE_BYTES caps the download and the inflated document
    const max = this.o.maxFileBytes;
    const a = await this.http(j.url, { method: 'GET' }, what, name, () => ({ bytes: max, error: () => new DataError('DATA_INTEGRITY', `${what} has more than ${max} bytes, the most one file may have.`, name, { max_file_bytes: max }) }));
    if (a.status !== 200) throw new DataError(a.status === 404 ? 'DATA_MISSING' : 'DATA_UNAVAILABLE', `${what}: the bucket answered ${a.status}.`, name, { status: a.status });
    const doc = await decodeColumnar(a.bytes, what, max);
    const keys = name === 'tickers' ? ['ticker', 'name', 'type'] : ['code', 'name', 'type'];
    for (const k of keys) if (!doc.columns.includes(k)) throw new DataError('DATA_INTEGRITY', `${what}: column ${k} is missing.`, name);
    const c = keys.map(k => doc[k] as unknown[]), str = (v: unknown) => typeof v === 'string' ? v : null;
    const groupings = name === 'tickers' ? doc.columns.filter(k => !keys.includes(k)) : [];
    const cls = name === 'brokers' && doc.columns.includes('classification') && Array.isArray(doc.classification) ? doc.classification as unknown[] : null;
    const rows = c[0].map((id, i) => {
      if (typeof id !== 'string' || !id) throw new DataError('DATA_INTEGRITY', `${what}: row ${i + 1} has no ${keys[0]}.`, name);
      if (name === 'brokers') return { code: id, name: str(c[1][i]), type: str(c[2][i]), classification: cls ? str(cls[i]) : null };
      const groups: Record<string, string | null> = {};
      for (const g of groupings) groups[g] = classification((doc[g] as unknown[])[i]);
      return { ticker: id, name: str(c[1][i]), type: str(c[2][i]), groups };
    });
    return name === 'tickers' ? { groupings, tickers: rows as TickerRef[] } : rows as BrokerRef[];
  }
}

const byFile = (a: ReadFile, b: ReadFile) => a.ticker < b.ticker ? -1 : a.ticker > b.ticker ? 1 : a.dataset < b.dataset ? -1 : a.dataset > b.dataset ? 1 : a.sha256 < b.sha256 ? -1 : a.sha256 > b.sha256 ? 1 : 0;
