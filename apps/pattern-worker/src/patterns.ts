/* EXEC-CHART-PATTERNS F3 (the user 2026-12-17: "Gas both."): Pattern Scan, the worker's half
   (verification/pattern_scan/CONTRACT.md sections 1 and 2). The market is scanned on request for the chart patterns of
   the EDGE engine (apps/edge-bff/chartpatterns, `scanPatterns`, profile FLAG_V0 "strict" or FLAG_V0_LOOSE "loose") on
   the bars the worker already holds: the daily snapshot for `1D` (each stock's newest DAILY_SCAN_BARS bars), the
   intraday frames (the screener-worker's frames.ts, `intraday-4h`, `intraday-1h`, `intraday-15m`) for `4h`, `1h` and
   `15m` (every bar the frame holds; 15m: EXEC-CHART-PATTERNS PS-R3, CP63, the user 2026-12-18: "15"). The engine reads
   each bar's length from the keys it is given (chartpatterns barlength.ts), so the bars go to it with their own keys:
   a tight flag is never reported on 15m (CP68 A), by the engine's profile, not by a rule here.
   CP55 B (the user 2026-12-17: "B — Worker hanya untuk halaman Pattern Scan"): moved from the screener-worker into the
   pattern-worker (apps/pattern-worker), a service of its own, so the worker the Screener uses computes no pattern.

   - Threads: a scan of one timeframe is split into chunks of stocks (`patterns` tasks, thread.ts), run in the pool's
     system lane, at most `slots` chunks at once over every scan (PATTERN_THREADS: every thread of this worker scans).
     The engine never runs on the HTTP thread. A chunk returns its rows as one JSON fragment, so the main thread joins
     strings and the answer is packed with zlib's asynchronous gzip (off the event loop).
   - Data versions (CP56): each timeframe of a result names `data_version` (dataVersion below), which edge-bff derives
     from terminal-api's /state the same way, so it knows whether a stored result is of the newest data without asking
     this worker, and `finished_at`, when its scan ended.
   - Cache: a timeframe's scan is kept by (timeframe, the snapshot's sid and, for an intraday timeframe, the frame's
     identity, the profile, the engine's identity (version.ts CHART_PATTERNS_VERSION, given by the host: CP71 A) and its
     profile's configHash), shared by every caller; a request
     names the scans of its timeframes by one key (`/v1/patterns/{key}`). The first caller after a publication waits
     (202 with the share of stocks scanned), the next ones read the cache (200).
   - Life: a scan of a snapshot that is no longer the current one stops at the swap (its chunks cancelled through the
     pool, the threads keep running) and every scan of a retired snapshot is dropped with it; the page then gets 404
     NOT_FOUND and posts again (CONTRACT.md section 2). A chunk that fails (a thread that stopped, a deadline) is tried
     again CHUNK_TRIES times, then its stocks count as skipped `scan_failed`.
   - Skipped stocks (Result.timeframes[tf].skipped): `stale` (its last daily bar is before the publication's session:
     a suspended stock's patterns would be read at an old bar), `no_bars` (no bar of the timeframe), the engine's own
     `insufficient_history` and `bad_data`, `engine_error`, `scan_failed`.
   Row fields and keep rules: CONTRACT.md section 2 "Row". Bar keys in the rows: 1D 'YYYY-MM-DD', intraday
   'YYYY-MM-DD HH:MM' (the frame's key 'YYYY-MM-DDTHH:MM', the exchange's clock, WIB, with a space). */
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { FLAG_V0, FLAG_V0_LOOSE, configHash, endKind, endReason, scanPatterns } from '../../edge-bff/chartpatterns/src/index.ts';
import type { EndKind, Pattern, PatternConfig } from '../../edge-bff/chartpatterns/src/index.ts';
import type { Bars } from '../../edge-bff/terminal/src/calc/indicators.ts';
import type { TickerBars } from '../../edge-bff/screener/src/core/metrics.ts';
import { HttpError, refuse } from '../../screener-worker/src/errors.ts';
import { errorFields, log } from '../../screener-worker/src/log.ts';
import { materialize } from '../../screener-worker/src/snapshot.ts';
import type { IndexEntry, SnapshotDesc, ThreadSnapshot } from '../../screener-worker/src/snapshot.ts';
import type { FrameView } from '../../screener-worker/src/intraday.ts';
import { packCandles, packFrom } from '../../edge-bff/shared/candle-pack.ts';
import type { FrameSource, Lease } from '../../screener-worker/src/frames.ts';
import { ScreenerError } from '../../edge-bff/screener/src/core/errors.ts';

/** A chunk stopped by its cancel flag (a publication swap stopped its scan): the thread answers it as cancelled. */
export class ChunkCancelled extends Error { constructor() { super('cancelled'); this.name = 'ChunkCancelled' } }

/** The page's timeframes, in one fixed order: the daily, then the intraday from the longest (CONTRACT.md: 1 to all of
    them; the page orders its own display); 1D is the daily snapshot, the others a frame (15m: CP63, the user
    2026-12-18). */
export const PATTERN_TFS = ['1D', '4h', '1h', '15m'] as const;
export type PatternTf = typeof PATTERN_TFS[number];
export const PROFILES: Record<'strict' | 'loose', PatternConfig> = { strict: FLAG_V0, loose: FLAG_V0_LOOSE };
export type Profile = keyof typeof PROFILES;
/** a daily scan reads each stock's newest bars only: the longest formation is about 250 bars (cup.maxCupBars), so 600
    hold every family with its lead-in, at about 0.12 s a stock (CONTRACT.md; the task's measure) */
export const DAILY_SCAN_BARS = 600;
/** a closed pattern (reached, failed, expired) is kept while its outcome bar is among the newest this many bars */
export const KEEP_CLOSED_BARS = 30;
/** rvol: the newest bar's volume against the mean of this many bars before it */
export const RVOL_BARS = 20;
/** the cost model of a chunk: about 0.2 ms of one thread per bar a stock is scanned on (0.1 s for 500 bars, 0.3 s for
    1,500), and a chunk of about CHUNK_MS, so a cancel or a screen waits at most that long for a thread */
export const MS_PER_BAR = 0.2;
export const CHUNK_MS = 2500;
export const CHUNK_DEADLINE_MS = 120_000;      // a chunk's deadline in the pool (from its submission)
export const CHUNK_TRIES = 3;
export const RETRY_MS = 1000;
export const FRAME_GIVE_UP_MS = 5 * 60_000;    // a frame still loading after this fails the scan (the page posts again)
export const SCANS_KEEP = 16;                  // finished scans kept (4 timeframes x 2 profiles x 2 snapshots)
export const REQUESTS_KEEP = 256;              // request keys kept (each a list of scan keys)
export const PACKED_KEEP = 8;                  // packed (gzip) done answers kept
const SIDEWAYS = new Set(['resistance_breakout', 'support_breakdown']);
const FLAGGISH = /_(flag|pennant)$/;           // the flags, the tight flags and the pennants (CONTRACT.md vol_ratio)
const ACTIVE = new Set(['forming', 'awaiting', 'confirmed']);

/** A bar key as the page reads it: daily as it is, intraday with a space for the T ('2026-12-14 13:00'). */
export const barKeyOut = (k: string): string => k.length > 10 ? `${k.slice(0, 10)} ${k.slice(11)}` : k;
const price = (x: number | null | undefined): number | null => typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null;
const ratio = (x: number | null | undefined): number | null => typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 1e6) / 1e6 : null;

/* ---- one row (CONTRACT.md "Row") --------------------------------------------------------------------------------- */
export interface PatternRow {
  ticker: string; name: string | null; sector: string | null; tf: PatternTf;
  id: string; type: string; dir: 1 | -1; stage: string; textbook: boolean; lower_tf: boolean;
  box_bars: number | null; vol_ratio: number | null;
  t_start: string | null; t_seen: string | null; t_complete: string | null; t_confirmed: string | null; t_outcome: string | null;
  close: number | null; breakout: number | null; target: number | null; invalidation: number | null; height: number | null;
  end_kind: EndKind | null; end_reason: string | null;
  to_breakout: number | null; to_target: number | null; progress: number | null; rr: number | null; age_bars: number;
  anchors: { role: string; t: string | null; price: number | null; kind: 'H' | 'L'; provisional: boolean }[];
  lines: { role: string; a: { t: string | null; price: number | null }; b: { t: string | null; price: number | null } }[];
  value20: number | null; rvol: number | null;
}
/** The rows of one stock's scan: the first pattern of each group (duplicateOf null) whose stage at the newest bar is
    forming, awaiting or confirmed, or that closed (reached, failed, expired; ambiguous as failed) on one of the newest
    KEEP_CLOSED_BARS bars. Every figure from the bars given (T, C, V: the scan's own) and the newest close. */
export function patternRows(patterns: readonly Pattern[], T: readonly string[], C: readonly (number | null)[], V: readonly (number | null)[],
  stock: { ticker: string; name: string | null; sector: string | null; value20: number | null }, tf: PatternTf): PatternRow[] {
  const n = T.length, last = n - 1, close = C[last] as number;
  const key = (i: number | null): string | null => i === null || i < 0 || i > last ? null : barKeyOut(T[i]);
  const rvol = rvolAt(V, last);
  const out: PatternRow[] = [];
  for (const p of patterns) {
    if (p.duplicateOf !== null) continue;
    const stage = p.stage === 'ambiguous' ? 'failed' : p.stage;
    if (!ACTIVE.has(stage) && !(p.times.outcome !== null && p.times.outcome >= n - KEEP_CLOSED_BARS)) continue;
    /* CP83 (the user 2026-12-18, "Setuju usulan"): how the pattern ended (src/outcome.ts of the engine) and the reason in
       plain words; a pattern that ended before its breakout has no target and no invalidation, the levels it never reached */
    const d = p.dir, confirmed = p.times.confirmed !== null, L = p.levels, ended = endKind(p.stage, confirmed);
    const noBreak = ended === 'no_breakout', target = noBreak ? null : L.target, inval = noBreak ? null : L.invalidation;
    const progressDen = target === null ? 0 : d * (target - L.breakout);
    const rrNum = target === null ? 0 : d * (target - close), rrDen = inval === null ? 0 : d * (close - inval);
    out.push({
      ticker: stock.ticker, name: stock.name, sector: stock.sector, tf,
      id: p.id, type: p.type, dir: d, stage, textbook: p.flags.textbook === true, lower_tf: p.flags.lowerTimeframe === true,
      box_bars: SIDEWAYS.has(p.type) && typeof p.fingerprint.box_bars === 'number' ? p.fingerprint.box_bars : null,
      vol_ratio: FLAGGISH.test(p.type) ? ratio(p.fingerprint.volume_consolidation_to_pole) : null,
      t_start: key(p.times.start), t_seen: key(p.times.firstSeen), t_complete: key(p.times.structureComplete),
      t_confirmed: key(p.times.confirmed), t_outcome: key(p.times.outcome),
      close: price(close), breakout: price(L.breakout), target: price(target), invalidation: price(inval), height: price(L.height),
      end_kind: ended, end_reason: endReason(p.stage, confirmed, p.flags.deadReason, d),
      to_breakout: confirmed ? null : ratio((L.breakout - close) / close),
      to_target: target === null ? null : ratio((target - close) / close),
      progress: confirmed && progressDen > 0 ? ratio(d * (close - L.breakout) / progressDen) : null,
      rr: ACTIVE.has(stage) && rrNum > 0 && rrDen > 0 ? ratio(rrNum / rrDen) : null,
      age_bars: last - (p.times.confirmed ?? p.times.firstSeen),
      anchors: [...p.anchors].sort((a, b) => a.index - b.index).map(a => ({ role: a.role, t: key(a.index), price: price(a.price), kind: a.kind, provisional: a.provisional })),
      lines: p.lines.map(l => ({ role: l.role, a: { t: key(l.a.index), price: price(l.a.price) }, b: { t: key(l.b.index), price: price(l.b.price) } })),
      value20: stock.value20, rvol,
    });
  }
  return out;
}
/** CP241: the candles the first view of a stock's rows needs, packed (shared/candle-pack.ts): the bars the scan read, so the chart shows
    what the patterns were found on. null: no row, or a bar without a price. */
export function candlesOf(rows: readonly PatternRow[], bars: Bars) {
  if (!rows.length) return null;
  const T = bars.T as string[], at = new Map(T.map((t, i) => [barKeyOut(t), i])), n = T.length;
  const spans = rows.map(r => { const xs = [r.t_start, ...r.anchors.map(a => a.t)].map(t => (t === null ? undefined : at.get(t))).filter((x): x is number => x !== undefined); return xs.length ? [Math.min(...xs), Math.max(...xs)] as const : [n - 1, n - 1] as const });
  return packCandles(T, bars.O, bars.H, bars.L, bars.C, packFrom(spans, n));
}
/** The newest bar's volume over the mean of the RVOL_BARS bars before it; null without all of them or a zero mean. */
export function rvolAt(V: readonly (number | null)[], last: number): number | null {
  if (last < RVOL_BARS) return null;
  const v = V[last];
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  let s = 0;
  for (let i = last - RVOL_BARS; i < last; i++) { const x = V[i]; if (typeof x !== 'number' || !Number.isFinite(x)) return null; s += x }
  return s > 0 ? ratio(v / (s / RVOL_BARS)) : null;
}

/* ---- the thread's half --------------------------------------------------------------------------------------------- */
/** One chunk of a timeframe's scan: these stocks (universe order), on the snapshot `sid` and, for an intraday
    timeframe, the frame installed under `frame` (frames.ts frameKey); maxBars: the newest bars a stock is scanned on
    (null: every bar the frame holds). */
export interface PatternTask { kind: 'patterns'; sid: string; tf: PatternTf; frame: string | null; profile: Profile; tickers: string[]; maxBars: number | null }
/** candles: the packed candles of each stock with a row (CP241), as `"TICKER":{...}` parts joined */
export interface PatternChunk { kind: 'patterns'; json: string; candles: string; rows: number; scanned: number; skipped: Record<string, number>; busy_ms: number }
export function runPatternChunk(task: PatternTask, snap: ThreadSnapshot, frame: FrameView | undefined, cancelled: () => boolean): PatternChunk {
  const t0 = performance.now(), config = PROFILES[task.profile];
  const parts: string[] = [], candles: string[] = [], skipped: Record<string, number> = {};
  const skip = (reason: string) => { skipped[reason] = (skipped[reason] ?? 0) + 1 };
  let rows = 0, scanned = 0, failures = 0;
  for (const ticker of task.tickers) {
    if (cancelled()) throw new ChunkCancelled();
    const row = snap.rows.get(ticker);
    if (!row) { skip('not_listed'); continue }
    if (row.stale) { skip('stale'); continue }
    let tb: TickerBars | undefined;
    if (task.tf === '1D') { const j = snap.position.get(ticker); tb = j === undefined ? undefined : materialize(snap.desc, j) }
    else tb = frame?.view(ticker);
    const n = tb ? tb.dates.length : 0;
    if (!tb || !n) { skip('no_bars'); continue }
    // UD670: no pattern reaches over a suspension of more than 60 market days (screener core restart.ts), however long ago it ended
    const back = snap.desc.restarts?.[ticker];
    let from = task.maxBars ? Math.max(0, n - task.maxBars) : 0;
    if (back) while (from < n && tb.dates[from].slice(0, 10) < back) from++;
    if (from >= n) { skip('no_bars'); continue }
    const B = tb.bars, cut = <T>(xs: ArrayLike<T>) => Array.prototype.slice.call(xs, from) as T[];
    const bars: Bars = { T: tb.dates.slice(from), O: cut(B.O), H: cut(B.H), L: cut(B.L), C: cut(B.C), V: cut(B.V) };
    try {
      const r = scanPatterns(bars, config);
      if (r.health.status !== 'ok') { skip(r.health.status); continue }
      scanned++;
      const found = patternRows(r.patterns, bars.T as string[], bars.C as (number | null)[], bars.V as (number | null)[],
        { ticker, name: row.name, sector: row.sector, value20: row.adv20_idr ?? null }, task.tf);
      for (const x of found) parts.push(JSON.stringify(x));
      const pack = candlesOf(found, bars); if (pack) candles.push(`${JSON.stringify(ticker)}:${JSON.stringify(pack)}`);
      rows += found.length;
    } catch (e) {
      // one stock the engine cannot read is skipped, never the chunk (the first error of a chunk is logged)
      skip('engine_error');
      if (!failures++) log('error', 'pattern_engine_failed', { ticker, timeframe: task.tf, profile: task.profile, ...errorFields(e, true) });
    }
  }
  return { kind: 'patterns', json: parts.join(','), candles: candles.join(','), rows, scanned, skipped, busy_ms: Math.round(performance.now() - t0) };
}

/* ---- the main thread's half ---------------------------------------------------------------------------------------- */
/** What a scan reads of a snapshot as the HTTP thread holds it (server.ts Snap): files, the sha256 of each daily file it
    was built from (price: the data version's daily part) */
export interface ScanSnap { sid: string; desc: SnapshotDesc; intraday: Record<string, IndexEntry>; files: Record<string, string> }
/** A timeframe's facts in a result (CONTRACT.md section 2); data_version and finished_at: CP56 */
export interface TfMeta { as_of: string | null; stocks: number; scanned: number; skipped: { reason: string; count: number }[]; data_version: string; finished_at: string | null }
export interface PatternHost {
  /** a chunk in the pool's system lane (server.ts) */
  submit(task: PatternTask, cost: number, deadlineAt: number): { promise: Promise<{ outcome: unknown }>; cancel(): void };
  /** frames.ts FrameStore.acquire: the frames held for the scan as a screen holds them */
  acquire(sources: readonly FrameSource[]): Promise<Lease>;
  /** chunks running at once over every scan */
  slots: number;
  /** tests: stocks per chunk (else from the cost model) */
  chunk?: number;
  /** finished scans kept (PATTERN_SCANS_KEEP; SCANS_KEEP when absent) */
  keep?: number;
  /** the chart pattern engine's identity (CP71 A: version.ts CHART_PATTERNS_VERSION, derived from the engine's files):
      every result's `engine`, and a part of each scan's key. Given here, so the compute threads, which import this
      module, never hash the files. */
  engine: string;
}
interface TfScan {
  key: string; tf: PatternTf; profile: Profile; snap: ScanSnap;
  state: 'running' | 'done' | 'failed';
  total: number; done: number; chunks: number;
  parts: string[]; candles: string[]; rows: number; scanned: number; skipped: Record<string, number>; asOf: string | null;
  dataVersion: string; finishedAt: string | null;
  error: unknown; stopped: boolean; jobs: Set<{ cancel(): void }>; startedAt: number;
}
export interface PatternRequest { key: string; profile: Profile; scans: string[] }
export type PatternAnswer = { status: 200; gzip: Uint8Array; etag: string } | { status: 202; body: { state: 'running'; key: string; progress: number } };

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
/** CP56: the data version of a timeframe's scan: the first 32 hex of sha256("<tf>|<price file sha256>|<intraday-{tf}
    file sha256, empty for 1D>") over the publication's xsection index. edge-bff computes it from terminal-api's /state
    by the same rule (app/pattern_scan.py data_version; tests hold the two equal), so a stored result is known to be of
    the newest data without waking this worker. The 1D rows read the price file; a 4h, 1h or 15m row reads its intraday file
    cut at the price file's session, and the daily universe (stale, ADV20). */
export const dataVersion = (tf: PatternTf, priceSha: string, intradaySha: string | null): string => sha([tf, priceSha, intradaySha ?? ''].join('|')).slice(0, 32);
const gzipAsync = (b: Buffer) => new Promise<Buffer>((ok, no) => zlib.gzip(b, { level: 6 }, (e, out) => e ? no(e) : ok(out)));
const pause = (ms: number) => new Promise<void>(ok => { const t = setTimeout(ok, ms); t.unref?.() });

/** The body of POST /v1/patterns, checked (422 INVALID_INPUT naming the field otherwise). */
export function patternRequest(body: unknown): { timeframes: PatternTf[]; profile: Profile } {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw refuse('INVALID_INPUT', 'The body is a JSON object {timeframes, profile}.', 'body');
  const extra = Object.keys(b).filter(k => k !== 'timeframes' && k !== 'profile');
  if (extra.length) throw refuse('INVALID_INPUT', `${extra[0]} is not a field of a pattern scan (timeframes, profile).`, extra[0]);
  const tfs = b.timeframes;
  if (!Array.isArray(tfs) || tfs.length < 1 || tfs.length > PATTERN_TFS.length || tfs.some(t => !(PATTERN_TFS as readonly unknown[]).includes(t)) || new Set(tfs).size !== tfs.length)
    throw refuse('INVALID_INPUT', `timeframes is a list of 1 to ${PATTERN_TFS.length} different timeframes of ${PATTERN_TFS.join(', ')} (right: ["1D", "4h"]; wrong: ["1D", "1D"] or ["1d"]).`, 'timeframes');
  if (b.profile !== 'strict' && b.profile !== 'loose') throw refuse('INVALID_INPUT', 'profile is strict or loose.', 'profile');
  return { timeframes: PATTERN_TFS.filter(t => tfs.includes(t)), profile: b.profile };
}
/** 400 TIMEFRAME_UNAVAILABLE naming the timeframes of `tfs` the snapshot's publication does not serve (an intraday one
    without its `intraday-{tf}` file). */
export function refuseUnserved(s: ScanSnap, tfs: readonly string[], field: string): void {
  const missing = tfs.filter(tf => tf !== '1D' && !s.intraday[tf]);
  if (!missing.length) return;
  const served = PATTERN_TFS.filter(tf => tf === '1D' || s.intraday[tf]);
  throw new HttpError(400, 'TIMEFRAME_UNAVAILABLE', `This publication does not serve the ${missing.join(', ')} bars; choose among ${served.join(', ')}.`, {}, field, { timeframes: missing, served });
}

export class PatternScans {
  private host: PatternHost;
  private scans = new Map<string, TfScan>();
  private requests = new Map<string, PatternRequest>();
  private packed = new Map<string, { gzip: Uint8Array; etag: string }>();
  private packing = new Map<string, Promise<{ gzip: Uint8Array; etag: string }>>();   // one gzip per answer at a time
  private free: number;
  private waiters: (() => void)[] = [];
  stats = { started: 0, done: 0, failed: 0, stopped: 0 };
  constructor(host: PatternHost) { this.host = host; this.free = Math.max(1, host.slots) }

  /** The scan key of one timeframe on snapshot s (throws TIMEFRAME_UNAVAILABLE for one it does not serve). */
  private scanKey(s: ScanSnap, tf: PatternTf, profile: Profile): string {
    const data = tf === '1D' ? s.sid : `${s.sid}|${s.intraday[tf].sha256}:${s.desc.data.evaluation_date}`;
    return sha([tf, data, profile, this.host.engine, configHash(PROFILES[profile])].join('|')).slice(0, 32);
  }
  /** POST: every timeframe's scan started or joined (a failed one started again); the request's key. */
  start(s: ScanSnap, tfs: readonly PatternTf[], profile: Profile): PatternRequest {
    refuseUnserved(s, tfs, 'timeframes');
    const keys = tfs.map(tf => {
      const k = this.scanKey(s, tf, profile), had = this.scans.get(k);
      if (!had || had.state === 'failed') this.launch(k, s, tf, profile);
      else { this.scans.delete(k); this.scans.set(k, had) }          // recently used
      return k;
    });
    const key = sha(JSON.stringify([profile, ...keys])).slice(0, 32);
    const req = { key, profile, scans: keys };
    this.requests.delete(key); this.requests.set(key, req);
    while (this.requests.size > REQUESTS_KEEP) this.requests.delete(this.requests.keys().next().value as string);
    return req;
  }
  /** GET: the request a POST gave, while every scan it names is still held. */
  get(key: string): PatternRequest | undefined {
    const req = this.requests.get(key);
    if (!req) return undefined;
    if (req.scans.some(k => !this.scans.has(k))) { this.requests.delete(key); return undefined }
    return req;
  }
  /** 200 with the packed result when every scan is done, 202 with the progress while one runs; a failed scan's error. */
  async answer(req: PatternRequest): Promise<PatternAnswer> {
    const xs = req.scans.map(k => this.scans.get(k));
    if (xs.some(x => !x)) throw new HttpError(404, 'NOT_FOUND', 'This scan is no longer held (a new publication or a restart); post the scan again.', {}, 'key');
    const scans = xs as TfScan[];
    const failed = scans.find(x => x.state === 'failed');
    if (failed) throw failed.error;
    if (scans.some(x => x.state === 'running')) {
      const total = scans.reduce((a, x) => a + x.total, 0), done = scans.reduce((a, x) => a + x.done, 0);
      return { status: 202, body: { state: 'running', key: req.key, progress: total ? Math.floor(done / total * 1000) / 1000 : 0 } };
    }
    const published = scans[0].snap.desc.data.published_at, id = `${req.key}|${published}`;
    const hit = this.packed.get(id);
    if (hit) { this.packed.delete(id); this.packed.set(id, hit); return { status: 200, ...hit } }
    let pending = this.packing.get(id);
    if (!pending) {
      const timeframes = Object.fromEntries(scans.map(x => [x.tf, this.meta(x)]));
      const head = { profile: req.profile, engine: this.host.engine, published_at: published, timeframes };
      const result = `${JSON.stringify(head).slice(0, -1)},"patterns":[${scans.map(x => x.parts.join(',')).filter(Boolean).join(',')}],"candles":{${scans.map(x => `${JSON.stringify(x.tf)}:{${x.candles.join(',')}}`).join(',')}}}`;
      const json = Buffer.from(`{"state":"done","key":${JSON.stringify(req.key)},"result":${result}}`);
      pending = gzipAsync(json).then(gz => {
        const out = { gzip: new Uint8Array(gz), etag: `"${sha(id)}"` };
        this.packed.set(id, out);
        while (this.packed.size > PACKED_KEEP) this.packed.delete(this.packed.keys().next().value as string);
        return out;
      }).finally(() => this.packing.delete(id));
      this.packing.set(id, pending);
    }
    return { status: 200, ...await pending };
  }
  private meta(x: TfScan): TfMeta {
    return { as_of: x.asOf, stocks: x.total, scanned: x.scanned,
      skipped: Object.entries(x.skipped).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([reason, count]) => ({ reason, count })),
      data_version: x.dataVersion, finished_at: x.finishedAt };
  }
  /** A publication swap: the running scans of every other snapshot stop (their chunks cancelled) and go. */
  stopOthers(sid: string): void { for (const x of [...this.scans.values()]) if (x.snap.sid !== sid && x.state === 'running') this.stop(x) }
  /** A retired snapshot: its scans go, running or not. */
  dropSnapshot(sid: string): void { for (const x of [...this.scans.values()]) if (x.snap.sid === sid) this.stop(x) }
  close(): void { for (const x of [...this.scans.values()]) this.stop(x) }
  private stop(x: TfScan): void {
    if (this.scans.get(x.key) === x) this.scans.delete(x.key);
    if (x.state !== 'running' || x.stopped) return;
    x.stopped = true;
    for (const j of x.jobs) j.cancel();
    x.jobs.clear();
    this.wake();
  }
  /** Scans held and the chunk slots, for the logs and the tests. */
  view(): { held: { key: string; tf: string; profile: string; sid: string; state: string; done: number; total: number }[]; free: number; slots: number } {
    return { held: [...this.scans.values()].map(x => ({ key: x.key, tf: x.tf, profile: x.profile, sid: x.snap.sid, state: x.state, done: x.done, total: x.total })), free: this.free, slots: Math.max(1, this.host.slots) };
  }

  private launch(key: string, s: ScanSnap, tf: PatternTf, profile: Profile): void {
    const x: TfScan = { key, tf, profile, snap: s, state: 'running', total: s.desc.rows.length, done: 0, chunks: 0, parts: [], candles: [], rows: 0, scanned: 0,
      skipped: {}, asOf: tf === '1D' ? s.desc.data.evaluation_date : null, error: null, stopped: false, jobs: new Set(), startedAt: performance.now(),
      dataVersion: dataVersion(tf, s.files.price ?? '', tf === '1D' ? null : s.intraday[tf]?.sha256 ?? null), finishedAt: null };
    this.scans.delete(key); this.scans.set(key, x);
    this.trim();
    this.stats.started++;
    log('info', 'patterns_start', { key, timeframe: tf, profile, data_version: s.desc.versions.price_data, stocks: x.total });
    this.run(x).then(() => {
      x.state = 'done'; x.finishedAt = new Date().toISOString(); this.stats.done++;
      this.trim();
    }, e => {
      if (x.stopped) { this.stats.stopped++; return }
      x.state = 'failed'; x.error = e; this.stats.failed++;
      log('error', 'patterns_failed', { key, timeframe: tf, profile, ...errorFields(e, !(e instanceof HttpError) && (e as Error)?.name !== 'ScreenerError') });
    }).finally(() => {
      log(x.state === 'done' ? 'info' : 'warn', 'patterns', { key, timeframe: tf, profile, data_version: s.desc.versions.price_data, status: x.stopped ? 'stopped' : x.state,
        stocks: x.total, scanned: x.scanned, skipped: x.skipped, rows: x.rows, chunks: x.chunks, ms: Math.round(performance.now() - x.startedAt) });
    });
  }
  /** Finished scans beyond SCANS_KEEP go, the least recently used first (a running one is never dropped). */
  private trim(): void {
    let over = [...this.scans.values()].filter(x => x.state !== 'running').length - (this.host.keep ?? SCANS_KEEP);
    for (const x of [...this.scans.values()]) { if (over <= 0) break; if (x.state !== 'running') { this.scans.delete(x.key); over-- } }
  }
  private async slot(x: TfScan): Promise<boolean> {
    while (!this.free) { if (x.stopped) return false; await new Promise<void>(ok => this.waiters.push(ok)) }
    if (x.stopped) return false;
    this.free--;
    return true;
  }
  private release(): void { this.free++; this.wake() }
  private wake(): void { const w = this.waiters; this.waiters = []; for (const ok of w) ok() }

  private async run(x: TfScan): Promise<void> {
    const s = x.snap, tickers = s.desc.rows.map(r => r.ticker);
    let lease: Lease | null = null;
    try {
      let frame: string | null = null, bars = DAILY_SCAN_BARS;
      if (x.tf !== '1D') {
        lease = await this.frame(x);
        const held = lease.frames.get(x.tf);
        if (!held) throw new Error(`patterns: the ${x.tf} frame is not held`);
        frame = held.key; bars = Math.max(1, held.avgBars);
        const ds = held.desc.dates;
        x.asOf = ds.length ? barKeyOut(ds[ds.length - 1]) : null;
      }
      if (x.stopped) throw new Error('stopped');
      const size = Math.max(1, this.host.chunk ?? Math.min(200, Math.round(CHUNK_MS / (MS_PER_BAR * bars))));
      const chunks: string[][] = [];
      for (let a = 0; a < tickers.length; a += size) chunks.push(tickers.slice(a, a + size));
      x.chunks = chunks.length;
      const out: (PatternChunk | null)[] = new Array(chunks.length).fill(null);
      let next = 0;
      const lane = async () => {
        for (;;) {
          const k = next++;
          if (k >= chunks.length || x.stopped) return;
          if (!await this.slot(x)) return;
          try { out[k] = await this.chunk(x, { kind: 'patterns', sid: s.sid, tf: x.tf, frame, profile: x.profile, tickers: chunks[k], maxBars: x.tf === '1D' ? DAILY_SCAN_BARS : null }, bars) }
          finally { this.release() }
          x.done += chunks[k].length;
        }
      };
      await Promise.all(Array.from({ length: Math.min(chunks.length, Math.max(1, this.host.slots)) }, lane));
      if (x.stopped) throw new Error('stopped');
      for (const [k, c] of out.entries()) {
        if (!c) { x.skipped.scan_failed = (x.skipped.scan_failed ?? 0) + chunks[k].length; continue }
        if (c.json) x.parts.push(c.json);
        if (c.candles) x.candles.push(c.candles);
        x.rows += c.rows; x.scanned += c.scanned;
        for (const [r, n] of Object.entries(c.skipped)) x.skipped[r] = (x.skipped[r] ?? 0) + n;
      }
    } finally { lease?.release() }
  }
  /** The frame of an intraday timeframe held for the scan, waited for while it loads (the store refuses
      SCREENER_NOT_READY after its own wait; asked again every second, FRAME_GIVE_UP_MS at most). */
  private async frame(x: TfScan): Promise<Lease> {
    const s = x.snap, until = performance.now() + FRAME_GIVE_UP_MS;
    for (;;) {
      if (x.stopped) throw new Error('stopped');
      refuseUnserved(s, [x.tf], 'timeframes');
      try { return await this.host.acquire([{ tf: x.tf, entry: s.intraday[x.tf], through: s.desc.data.evaluation_date, known: s.desc.tickers }]) }
      catch (e) {
        if (!(e instanceof ScreenerError && e.code === 'SCREENER_NOT_READY') || performance.now() > until) throw e;
        await pause(1000);
      }
    }
  }
  /** One chunk through the pool, tried again on a failure (a busy queue, a deadline, a thread that stopped); null when
      every try failed (its stocks count as scan_failed) or the scan stopped. */
  private async chunk(x: TfScan, task: PatternTask, bars: number): Promise<PatternChunk | null> {
    const cost = Math.max(1, Math.round(task.tickers.length * bars * MS_PER_BAR));
    for (let attempt = 1; attempt <= CHUNK_TRIES && !x.stopped; attempt++) {
      const job = this.host.submit(task, cost, performance.now() + CHUNK_DEADLINE_MS);
      x.jobs.add(job);
      try { return (await job.promise).outcome as PatternChunk }
      catch (e) {
        if (x.stopped) return null;
        log('warn', 'patterns_chunk_failed', { key: x.key, timeframe: x.tf, attempt, tickers: task.tickers.length, ...errorFields(e, false) });
        if (attempt < CHUNK_TRIES) await pause(RETRY_MS * attempt);
      } finally { x.jobs.delete(job) }
    }
    return null;
  }
}
