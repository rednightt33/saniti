/* The market data of one job or preview, through terminal.ts (CONTRACT.md section 2), within the limits:
   1. the /bundle manifest of every ticker first (no file downloaded yet). A group marked skipUnpublished (a portfolio's
      picked stocks) leaves out a ticker that terminal-api does not publish (404) or that has no file of a dataset asked
      (events aside: terminal.ts unpublished), listed in Loaded.excluded (lead decision 2026-10-26: no published files,
      DATA_MISSING, leaves the ticker out of a portfolio run); in any other group that is the run's DATA_MISSING. Then
      hooks.planned sees the manifests of the tickers that stay (a check on their data_through before any download),
      and a run that would read more than limits.max_download_bytes (the manifest sizes of every file it reads, cached
      or not, so the answer does not depend on the cache) or more than limits.max_broker_rows (the manifest row counts
      of the broker files) is refused before any download: LIMIT_EXCEEDED, 422;
   2. then each ticker's files, decoded by terminal.ts loadTicker from that same manifest while its presigned URLs can
      still serve the download (terminal.ts usable: the manifest's age plus BACKTEST_HTTP_TIMEOUT_MS is under the
      URLs' lifetime, expires_in_seconds) or every file it names is cached (terminal.ts cached: no URL is needed),
      else from a new /bundle answer asked right before the ticker's download: step 1 of many tickers and the
      downloads before a ticker's can take longer than the lifetime. A URL that has expired all the same when its
      file is fetched (the bucket answers 403; a cached copy that fails its check is downloaded) is fetched again
      once from a new /bundle answer. So a ticker costs one /bundle answer, or two once its manifest is too old and a
      file of it is not cached, three with a 403.
      A new answer is the run's data, from a later publish too: its files are the ones read (data_version), they take
      the place of the ticker's step-1 files in the totals, which are checked before its download, and the totals
      are checked again on the files actually read.
   Cancellation is checked between tickers; progress counts tickers (a left-out ticker counts as done once its
   manifest is read). data_version is datafile.ts dataVersion over every file read (CONTRACT section 2).
   EXEC-MULTI-TIMEFRAME F2: a group with a `timeframe` reads that timeframe's intraday bars with its datasets (a run on
   intraday bars: a ticker without them is DATA_MISSING, or left out under skipUnpublished, as for a dataset); a group
   marked `frame` reads only the bars of a higher timeframe a condition reads (Loaded.frames; a ticker without them is
   no error here: the engine answers TIMEFRAME_UNAVAILABLE for the conditions that read it), and only for the tickers
   the other groups keep. Their files count in the same limits. */
import { DataError, dataVersion } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { Limits } from '../../edge-bff/backtest/src/core/contract.ts';
import { Cancelled } from '../../edge-bff/backtest/src/core/engine.ts';
import type { Exclusion } from '../../edge-bff/backtest/src/core/engine.ts';
import { TerminalClient, unpublished } from './terminal.ts';
import type { Dataset, FileSet, LoadedTicker, ReadFile, TerminalOptions } from './terminal.ts';
import { WorkerError } from './errors.ts';

export type Bundle = Awaited<ReturnType<TerminalClient['bundle']>>;

/** A TerminalClient whose loadTicker can start from a /bundle answer already fetched, so a ticker's manifest is not
    asked for twice: loadMarket plans, right before a ticker's load, its step-1 answer while that is usable, else the
    new one it asked. Any other bundle() call goes to terminal-api as usual. */
export class PlannedClient extends TerminalClient {
  private planned = new Map<string, Bundle>();
  constructor(o: TerminalOptions) { super(o) }
  plan(b: Bundle, datasets: readonly Dataset[], timeframe?: string) { this.planned.set(key(b.ticker, datasets, timeframe), b) }
  async bundle(ticker: string, datasets: readonly Dataset[], timeframe?: string): Promise<Bundle> {
    const k = key(ticker, datasets, timeframe), b = this.planned.get(k);
    if (b) { this.planned.delete(k); return b }
    return super.bundle(ticker, datasets, timeframe);
  }
}
const key = (ticker: string, datasets: readonly Dataset[], timeframe?: string) => `${ticker}|${[...datasets].sort().join(',')}|${timeframe ?? ''}`;
/** The key of a higher timeframe's bars in Loaded.frames. */
export const frameKey = (ticker: string, timeframe: string) => `${ticker}|${timeframe}`;

export interface LoadGroup {
  tickers: readonly string[]; datasets: readonly Dataset[];
  skipUnpublished?: boolean;     // a ticker without published files is left out (Loaded.excluded), not an error
  brokerColumns?: boolean;       // keep the broker rows as columns (a Flow indicator in the grammar reads them, P3)
  timeframe?: string;            // EXEC-MULTI-TIMEFRAME: the intraday bars of this timeframe too
  frame?: boolean;               // the bars of a higher timeframe alone (datasets []), for the tickers the other groups keep
}
export interface Loaded {
  tickers: Map<string, LoadedTicker>;
  frames: Map<string, LoadedTicker>;   // frameKey(ticker, timeframe): the frame groups' bars
  excluded: Exclusion[];         // the skipUnpublished tickers left out, with their DATA_MISSING, in the order asked
  files: ReadFile[];
  data_version: string;
  bytes: number;                 // manifest bytes of every file read
  broker_rows: number;           // manifest rows of every broker file read
}
export interface LoadHooks {
  shouldStop?(): boolean;
  progress?(done: number, total: number): void;
  /** the manifests of the tickers that are loaded, after step 1 and before any file is downloaded */
  planned?(bundles: ReadonlyMap<string, Bundle>): void | Promise<void>;
}

/** The files a /bundle answer names, as totals() counts them. */
const filesOf = (b: Bundle) => (Object.entries(b.datasets) as [FileSet, { files: { bytes: number; rows?: number }[] }][])
  .flatMap(([dataset, ds]) => ds.files.map(f => ({ dataset, bytes: f.bytes, rows: f.rows ?? null })));
function totals(files: readonly { dataset: string; bytes: number; rows?: number | null }[], what: string) {
  let bytes = 0, rows = 0;
  for (const f of files) {
    bytes += f.bytes;
    if (f.dataset === 'broker') {
      if (!Number.isSafeInteger(f.rows)) throw new DataError('DATA_INTEGRITY', `${what}: a broker file has no row count in its manifest.`, what);
      rows += f.rows as number;
    }
  }
  return { bytes, rows };
}
function within(limits: Pick<Limits, 'max_download_bytes' | 'max_broker_rows'>, t: { bytes: number; rows: number }, field: string, tickers: number): void {
  if (t.bytes > limits.max_download_bytes)
    throw new WorkerError(422, 'LIMIT_EXCEEDED', `This run would read ${t.bytes} bytes of published files for ${tickers} ticker(s); the limit is ${limits.max_download_bytes}. Choose fewer stocks or switch off the conditions that need broker data.`,
      field, { limit: 'max_download_bytes', allowed: limits.max_download_bytes, needed: t.bytes });
  if (t.rows > limits.max_broker_rows)
    throw new WorkerError(422, 'LIMIT_EXCEEDED', `This run would read ${t.rows} broker rows for ${tickers} ticker(s); the limit is ${limits.max_broker_rows}. Choose fewer stocks or switch off the conditions that need broker data.`,
      field, { limit: 'max_broker_rows', allowed: limits.max_broker_rows, needed: t.rows });
}

/** At most n tasks at a time over the items, in order; the first error stops new tasks and is thrown, and so does
    enough() answering true (the tasks in flight finish). */
async function lanes<T>(items: readonly T[], n: number, task: (item: T, k: number) => Promise<void>, enough?: () => boolean): Promise<void> {
  let next = 0, failed: unknown = null;
  const lane = async () => {
    while (!failed && next < items.length && !enough?.()) {
      const k = next++;
      try { await task(items[k], k) } catch (e) { failed ||= e }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, lane));
  if (failed) throw failed;
}

export async function loadMarket(client: PlannedClient, groups: readonly LoadGroup[], limits: Pick<Limits, 'max_download_bytes' | 'max_broker_rows'>,
  field: string, concurrency: number, hooks: LoadHooks = {}): Promise<Loaded> {
  const stop = () => { if (hooks.shouldStop?.()) throw new Cancelled() };
  const jobs = groups.flatMap(g => [...new Set(g.tickers)].map(ticker => ({ ticker, datasets: g.datasets, skip: !!g.skipUnpublished,
    columns: !!g.brokerColumns, timeframe: g.timeframe, frame: !!g.frame })));
  for (const j of jobs) if (j.frame && (j.timeframe === undefined || j.datasets.length))
    throw new TypeError('loadMarket: a frame group reads one timeframe\'s bars alone (a timeframe, no dataset).');
  const total = jobs.length;
  let done = 0;
  hooks.progress?.(0, total);
  // 1. manifests, the tickers without published files, and the limits on the manifests
  const bundles: (Bundle | null)[] = new Array(total).fill(null), gone: (Exclusion | null)[] = new Array(total).fill(null);
  await lanes(jobs, concurrency, async (j, k) => {
    stop();
    let b: Bundle;
    try { b = await client.bundle(j.ticker, j.datasets, j.timeframe) }
    catch (e) {
      if (!(j.skip && e instanceof DataError && e.code === 'DATA_MISSING')) throw e;
      if (!j.frame) gone[k] = { ticker: j.ticker, code: e.code, field: e.field, message: e.message };
      return;
    }
    // a frame's missing bars are the engine's to answer (TIMEFRAME_UNAVAILABLE), the run's own are a missing dataset
    const none = j.frame ? null : unpublished(b, j.timeframe !== undefined ? [...j.datasets, 'intraday'] : j.datasets);
    if (none && !j.skip) throw none;
    if (none) gone[k] = { ticker: j.ticker, code: none.code, field: none.field, message: none.message };
    else bundles[k] = b;
  });
  const excluded = gone.filter((x): x is Exclusion => x !== null), left = new Set(excluded.map(x => x.ticker));
  // a frame job of a ticker left out (or without an answer) reads nothing; it counts as done
  const kept = jobs.map((j, k) => ({ ...j, bundle: j.frame && left.has(j.ticker) ? null : bundles[k] }))
    .filter((j): j is typeof j & { bundle: Bundle } => j.bundle !== null);
  done = total - kept.length;
  const count = new Set(kept.map(j => j.ticker)).size;      // tickers, as the limits' messages count them
  if (done) hooks.progress?.(done, total);
  await hooks.planned?.(new Map(kept.filter(j => !j.frame).map(j => [j.ticker, j.bundle])));
  let reading = totals(kept.flatMap(j => filesOf(j.bundle)), field);
  within(limits, reading, field, count);
  // 2. the files, decoded, from the step-1 manifest while it is usable, else from a new one
  const out = new Map<string, LoadedTicker>(), frames = new Map<string, LoadedTicker>();
  await lanes(kept, concurrency, async j => {
    stop();
    let b = j.bundle;
    const again = async () => {                  // a new manifest; its files replace the ticker's in the totals
      const n = await client.bundle(j.ticker, j.datasets, j.timeframe), was = totals(filesOf(b), field), now = totals(filesOf(n), field);
      reading = { bytes: reading.bytes - was.bytes + now.bytes, rows: reading.rows - was.rows + now.rows };
      within(limits, reading, field, count);
      b = n;
    };
    const load = () => {
      client.plan(b, j.datasets, j.timeframe);
      return client.loadTicker(j.ticker, j.datasets, { keepBrokerRows: false, keepBrokerColumns: j.columns, ...(j.timeframe !== undefined ? { timeframe: j.timeframe } : {}) });
    };
    // a ticker whose every file is cached needs no URL: its step-1 answer serves it however old (review COST-1)
    if (!client.usable(b) && !(await client.cached(b))) await again();
    let t: LoadedTicker;
    try { t = await load() }
    catch (e) {
      // a URL that expired all the same (its request waited for a slot or was retried): once more from a new manifest
      if (!(e instanceof DataError && e.code === 'DATA_UNAVAILABLE' && e.details?.status === 403)) throw e;
      stop();
      await again();
      t = await load();
    }
    if (j.frame) frames.set(frameKey(j.ticker, j.timeframe as string), t); else out.set(j.ticker, t);
    hooks.progress?.(++done, total);
  });
  const files = [...out.values(), ...frames.values()].flatMap(t => t.files);
  const sum = totals(files, field);
  within(limits, sum, field, count);
  return { tickers: out, frames, excluded, files, data_version: await dataVersion(files), bytes: sum.bytes, broker_rows: sum.rows };
}

/** The date the broker data is published through: the newest broker data_through among the stocks' manifests
    (terminal-api /manifest, no file granted, no quota: main.py manifest). The publisher writes its broker data_through
    into the manifest of every stock whose files it changes, so a stock without new files (a suspended one) keeps an
    older date and only the newest is the broker data's date. A stock terminal-api does not publish (404) has none;
    null when no stock has one. `until`: a check needs only whether the data reaches that date, so no further manifest
    is asked once one reaches it (the answer is then at least `until`); an answer before `until` is exact, since every
    stock was asked.
    Not cached (lead decision 2026-10-26: cache it per publish if a publish marker in terminal-api's answers is exact;
    none is). The value changes only when the publisher rewrites a stock's manifest, and a run rewrites only the
    manifests of the tickers it touched (publisher.py run: the tickers of the files it planned and of the packs it
    rebuilt), each with that run's broker data_through. What terminal-api answers that could mark a publish:
    - a manifest's generated_at (/manifest, /bundle) changes with that ticker's manifest only. IHSG's is rewritten only
      by a run that touches IHSG (one of its files planned, or its packs rebuilt): not by a broker-range run (stocks
      only), an events run without an IHSG event, or a daily run that publishes new broker rows without a new IHSG
      price (the morning run after the evening one), and each of these can write a newer broker data_through into the
      stocks it touches; no other ticker is touched by every run that changes the broker data either;
    - /reference answers a presigned URL only. The reference files are rewritten by every run (publish_refs) but with
      the same bytes for the same universe (encode: gzip mtime 0), and their Last-Modified is the bucket's header, not
      terminal-api's answer; a run that fails after its manifests and before publish_refs leaves them as they were;
    - state.json finished_at, which terminal-api's own manifest cache follows (bucket.py _fresh), is not served.
    A cache keyed on any of them could keep an old date after a publish, so the catalog asks every stock's manifest
    each time (edge-bff keeps the catalog for a minute) and a check stops at the first manifest that reaches its date. */
export async function brokerDataThrough(client: TerminalClient, stocks: readonly string[], concurrency: number, shouldStop?: () => boolean, until?: string): Promise<string | null> {
  let newest: string | null = null;
  await lanes(stocks, concurrency, async t => {
    if (shouldStop?.()) throw new Cancelled();
    let d: string | null | undefined;
    try { d = (await client.manifest(t)).data_through.broker }
    catch (e) { if (e instanceof DataError && e.code === 'DATA_MISSING') return; throw e }
    if (typeof d === 'string' && (newest === null || d > newest)) newest = d;
  }, () => until !== undefined && newest !== null && newest >= until);
  return newest;
}
