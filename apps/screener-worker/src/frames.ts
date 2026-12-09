/* EXEC-MULTI-TIMEFRAME F3 (the user's go 2026-12-07, "A - jalankan"): the intraday frames one replica holds, on the
   main thread. A frame (intraday.ts) is one timeframe's newest window_bars bars of every stock, built from the
   publication's `intraday-{tf}` file; nothing is loaded until a request reads the timeframe.

   The rules (the user's answers in the EXEC.md register):
   - UD152 (2026-12-07, "3 frame ok"): at most FRAMES_HELD = 3 frames are kept at once, under the replica's limit of
     2.75 GB (verification/screener/intraday_memory/RESULTS.md: about 75 MB kept per frame, up to 120 MB more while a
     whole-market request reads one); a frame no request used for FRAME_IDLE_MS (15 minutes) is released. A frame not
     held takes the place of the least recently used idle one.
   - UD153 A (2026-12-07): a screen that reads more intraday timeframes than FRAMES_HELD holds the extra frames only
     while it runs, then the replica goes back to FRAMES_HELD. "Either way a request for a timeframe that is not held
     waits until the held one has no running screen": a request whose frames do not fit beside the frames in use waits
     until enough of them are idle (room), within the same wait as a load (below).
   - A frame in use is never released: a request holds a lease (acquire .. release) from before its cost estimate until
     its thread has answered, as the daily snapshot is held through its grace (server.ts swap). A request waiting for
     room holds nothing, so two waiting requests never hold each other up.
   So the frames held never exceed max(FRAMES_HELD, the timeframes of one running screen), whatever the traffic.
   - A publication change makes the frames of a file or session no snapshot names any more stale: an idle one is
     released at once, one in use when its last request ends (prune).
   - A request waits at most FRAME_WAIT_MS (never past its deadline) for room and for a frame being loaded; past it, it
     is refused 503 SCREENER_NOT_READY with
     Retry-After FRAME_RETRY_SECONDS (edge-bff relays it; the user 2026-12-09: a delay is fine, the page says the
     Screener is being prepared) and the load goes on, so the retry finds it. A file that fails its checks
     (DATA_INTEGRITY) is not loaded again for FRAME_FAILED_MS.
   - Loading (server.ts FrameHost.load) runs on a builder thread, one at a time and behind the refresh's own build
     (BuilderLock): the builder's peak (about 310 MB for a frame, 354 MB for the daily build) never adds up.
   Logs: frame_loaded {timeframe, sha256, through, tickers, bars, bytes, ms}, frame_released {timeframe, reason}. */
import { DataError } from '../../edge-bff/backtest/src/core/datafile.ts';
import { isIntradayTf, tfMinutes } from '../../edge-bff/backtest/src/core/timekey.ts';
import type { CatalogTimeframe } from '../../edge-bff/screener/src/core/contract.ts';
import type { TickerBars } from '../../edge-bff/screener/src/core/metrics.ts';
import { refuse } from './errors.ts';
import { frameAvgBars, frameFile } from './intraday.ts';
import type { FrameDesc } from './intraday.ts';
import { errorFields, log } from './log.ts';
import { materialize } from './snapshot.ts';
import type { IndexEntry, PublicationState } from './snapshot.ts';

export const FRAMES_HELD = 3;                   // UD152
export const FRAME_IDLE_MS = 15 * 60_000;       // UD152
export const FRAME_WAIT_MS = 8_000;             // within SCREENER_DEADLINE_MS (20 s), leaving the screen its time
export const FRAME_RETRY_SECONDS = 5;           // Retry-After of a request that waited FRAME_WAIT_MS
export const FRAME_FAILED_MS = 60_000;          // a file that failed its checks is not loaded again before this

/* ---- what a publication serves ------------------------------------------------------------------------------------ */
/** The intraday timeframes a publication serves: timeframe -> the index entry of its `intraday-{tf}` file (state.json
    xsection; publisher.py intraday_xsection_name), derived from the index, never a list here. A file above
    SCREENER_MAX_FILE_BYTES is not served (`over`: the catalog leaves its timeframe out and validate.ts refuses it, where
    loading it would fail the request). */
export function intradayIndex(xsection: PublicationState['xsection'], maxFileBytes: number): { served: Record<string, IndexEntry>; over: string[] } {
  const served: Record<string, IndexEntry> = {}, over: string[] = [];
  for (const [name, e] of Object.entries(xsection ?? {})) {
    const tf = name.startsWith('intraday-') ? name.slice(9) : null;
    if (!tf || !isIntradayTf(tf) || frameFile(tf) !== name) continue;
    if (e.bytes > maxFileBytes) { over.push(tf); continue }
    served[tf] = e;
  }
  return { served, over };
}
/** catalog.timeframes (contract.ts CatalogTimeframe), ascending by length: through = the newest session with bars,
    cut at the snapshot's evaluation date E (a frame holds no bar after it), bars_per_year and window_bars as state.json
    `intraday` names them (null when it does not). Equal on every replica: derived from the publication only. */
export function catalogTimeframes(served: Record<string, IndexEntry>, meta: PublicationState['intraday'], E: string): CatalogTimeframe[] {
  return Object.keys(served).sort((a, b) => tfMinutes(a) - tfMinutes(b)).map(tf => {
    const m = meta?.[tf], last = served[tf].as_of ?? m?.through ?? null;
    return { timeframe: tf, through: last === null ? null : last < E ? last : E, bars_per_year: m?.bars_per_year ?? null, window_bars: m?.window_bars ?? null };
  });
}

/* ---- one frame a request reads -------------------------------------------------------------------------------------- */
/** A frame to hold: its timeframe, the file's index entry, the session it is read through (the snapshot's E) and the
    stocks the snapshot lists (buildFrame's `known`). */
export interface FrameSource { tf: string; entry: IndexEntry; through: string; known: readonly string[] }
/** The frame's identity as the request key names it (intraday.ts FrameDesc.fid: the file and the session). */
export const frameId = (s: Pick<FrameSource, 'entry' | 'through'>): string => `${s.entry.sha256}:${s.through}`;
/** The key the compute threads hold a frame by (pool.ts installs; never a snapshot's sid, which is hex). */
export const frameKey = (s: Pick<FrameSource, 'tf' | 'entry' | 'through'>): string => `frame:${s.tf}:${frameId(s)}`;

/** What the store asks of the app (server.ts): load builds the frame on a builder thread (grant or disk cache,
    download, verify, decode, buildFrame); install puts it on every compute thread (all-or-nothing); drop removes it. */
export interface FrameHost {
  load(src: FrameSource): Promise<FrameDesc>;
  install(key: string, desc: FrameDesc): Promise<void>;
  drop(key: string): void;
}
/** A frame as the main thread holds it: the threads' key, and the cost estimate's IHSG bars and mean bars. */
export interface HeldFrame { key: string; tf: string; desc: FrameDesc; index: TickerBars | undefined; avgBars: number }
export interface Lease { frames: ReadonlyMap<string, HeldFrame>; release(): void }
const NO_LEASE: Lease = Object.freeze({ frames: new Map<string, HeldFrame>(), release: () => {} });

interface Entry { key: string; tf: string; frame: HeldFrame | null; loading: Promise<HeldFrame> | null; users: number; lastUse: number; stale: boolean }
export interface StoreOptions { held?: number; idleMs?: number; waitMs?: number; now?: () => number }

export class FrameStore {
  private entries = new Map<string, Entry>();
  private waiters: (() => void)[] = [];
  private failed = new Map<string, { error: unknown; until: number }>();
  private timer: NodeJS.Timeout | null = null;
  private host: FrameHost;
  readonly held: number; readonly idleMs: number; readonly waitMs: number;
  private now: () => number;
  stats = { loaded: 0, released: 0, waited_out: 0, failed: 0 };
  constructor(host: FrameHost, o: StoreOptions = {}) {
    this.host = host; this.held = o.held ?? FRAMES_HELD; this.idleMs = o.idleMs ?? FRAME_IDLE_MS; this.waitMs = o.waitMs ?? FRAME_WAIT_MS;
    this.now = o.now ?? (() => performance.now());
  }
  /** The idle release, checked every minute at most (never keeps the process alive). */
  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.sweep(), Math.min(this.idleMs, 60_000));
    this.timer.unref?.();
  }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null }

  /** Holds every frame `sources` names until the lease is released: one already held at once; one not held once there
      is room for it beside the frames in use (UD153 A), then after its load. Waits at most `waitMs` in all, never past
      `deadlineAt` (a now() time). Throws SCREENER_NOT_READY when the room or a load outlasts the wait (a load goes on),
      or the load's own error. */
  async acquire(sources: readonly FrameSource[], deadlineAt = Infinity): Promise<Lease> {
    if (!sources.length) return NO_LEASE;
    const keys = sources.map(frameKey), want = new Set(keys);
    for (const key of keys) {
      const f = this.failed.get(key);
      if (f && f.until > this.now()) throw f.error;
      if (f) this.failed.delete(key);
    }
    const wait = Math.max(0, Math.min(this.waitMs, deadlineAt - this.now()));
    let timer: NodeJS.Timeout | null = null;
    const out = new Promise<'out'>(ok => { timer = setTimeout(() => ok('out'), wait); timer.unref?.() });
    const taken: Entry[] = [];
    try {
      // room: the frames not held fit beside the frames in use (a request waiting here holds nothing)
      for (;;) {
        const missing = sources.filter((s, i) => !this.entries.has(keys[i]));
        if (!missing.length || this.room(missing.length, want, sources.length)) break;
        if (await Promise.race([this.changed(), out]) === 'out') {
          this.stats.waited_out++;
          const tfs = missing.map(s => s.tf);
          throw refuse('SCREENER_NOT_READY', `The ${tfs.join(', ')} bars wait for a running screen to finish on this server (it holds ${this.held} intraday timeframes at once); retry in ${FRAME_RETRY_SECONDS} s.`, undefined,
            { retry_after_seconds: FRAME_RETRY_SECONDS, timeframes: tfs });
        }
      }
      sources.forEach((s, i) => {
        let e = this.entries.get(keys[i]);
        if (!e) {
          e = { key: keys[i], tf: s.tf, frame: null, loading: null, users: 0, lastUse: this.now(), stale: false };
          this.entries.set(e.key, e);
          e.loading = this.load(e, s);
          e.loading.catch(() => {});               // its waiters read the error; one that waited out must not crash
        }
        e.users++; e.lastUse = this.now();
        taken.push(e);
      });
      const pending = taken.filter(e => !e.frame);
      if (pending.length) {
        const r = await Promise.race([Promise.all(pending.map(e => e.loading as Promise<HeldFrame>)), out]);
        if (r === 'out') {
          this.stats.waited_out++;
          const tfs = pending.filter(e => !e.frame).map(e => e.tf);
          throw refuse('SCREENER_NOT_READY', `The ${tfs.join(', ')} bars are being prepared on this server; retry in ${FRAME_RETRY_SECONDS} s.`, undefined,
            { retry_after_seconds: FRAME_RETRY_SECONDS, timeframes: tfs });
        }
      }
      const frames = new Map(taken.map(e => [e.tf, e.frame as HeldFrame]));
      let done = false;
      return { frames, release: () => { if (done) return; done = true; for (const e of taken) this.unuse(e) } };
    } catch (err) {
      for (const e of taken) this.unuse(e);
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  /** Resolves at the next change of the frames held or in use (a release, a load's end, a drop). */
  private changed(): Promise<void> { return new Promise(ok => this.waiters.push(ok)) }
  private notify(): void { const w = this.waiters; this.waiters = []; for (const ok of w) ok() }
  private async load(e: Entry, s: FrameSource): Promise<HeldFrame> {
    const t0 = this.now();
    try {
      const desc = await this.host.load(s);
      await this.host.install(e.key, desc);
      const frame: HeldFrame = { key: e.key, tf: s.tf, desc, index: desc.index >= 0 ? materialize(desc, desc.index) : undefined, avgBars: frameAvgBars(desc) };
      e.frame = frame; e.loading = null;
      this.stats.loaded++;
      log('info', 'frame_loaded', { timeframe: s.tf, sha256: s.entry.sha256, through: s.through, tickers: desc.stats.tickers, bars: desc.stats.bars,
        dropped_rows: desc.stats.dropped, after_rows: desc.stats.after, bytes: desc.stats.bytes, held: this.entries.size, ms: Math.round(this.now() - t0) });
      // a publication change while it loaded, with nobody waiting any more
      if (e.users === 0 && (e.stale || this.entries.size > this.held)) this.drop(e, e.stale ? 'publication' : 'held');
      this.notify();
      return frame;
    } catch (err) {
      this.entries.delete(e.key);
      this.stats.failed++;
      if (err instanceof DataError && err.code === 'DATA_INTEGRITY') this.failed.set(e.key, { error: err, until: this.now() + FRAME_FAILED_MS });
      log('error', 'frame_failed', { timeframe: s.tf, sha256: s.entry.sha256, through: s.through, ...errorFields(err, !(err instanceof DataError)) });
      this.notify();
      throw err;
    }
  }
  private unuse(e: Entry): void {
    e.users = Math.max(0, e.users - 1); e.lastUse = this.now();
    if (e.users || !e.frame) return;
    if (e.stale) this.drop(e, 'publication');
    else this.trim();
    this.notify();                                 // a frame became idle: a request waiting for room may go on
  }
  /** Room for `n` frames not held for a request reading `size` timeframes (`want`): at most max(FRAMES_HELD, size)
      frames (UD152; UD153 A: one screen's extra frames), the least recently used idle frames outside `want` released
      to make it. False, releasing nothing, when the frames in use leave no room (the request waits). */
  private room(n: number, want: ReadonlySet<string>, size: number): boolean {
    const cap = Math.max(this.held, size);
    let idle = 0;
    for (const e of this.entries.values()) if (!e.users && e.frame && !want.has(e.key)) idle++;
    if (this.entries.size - idle + n > cap) return false;
    while (this.entries.size + n > cap && this.dropOldestIdle('held', want)) { /* next */ }
    return true;
  }
  /** After a request: back to FRAMES_HELD frames when an extra one is idle (UD153 A). */
  private trim(): void { while (this.entries.size > this.held && this.dropOldestIdle('held')) { /* next */ } }
  private dropOldestIdle(reason: string, keep?: ReadonlySet<string>): boolean {
    let oldest: Entry | null = null;
    for (const e of this.entries.values()) if (!e.users && e.frame && !keep?.has(e.key) && (!oldest || e.lastUse < oldest.lastUse)) oldest = e;
    if (!oldest) return false;
    this.drop(oldest, reason);
    return true;
  }
  private drop(e: Entry, reason: string): void {
    if (this.entries.get(e.key) !== e) return;
    this.entries.delete(e.key);
    this.host.drop(e.key);
    this.stats.released++;
    log('info', 'frame_released', { timeframe: e.tf, reason, held: this.entries.size, idle_s: Math.round((this.now() - e.lastUse) / 1000) });
    this.notify();
  }
  /** Releases the frames no request used for idleMs (UD152). */
  sweep(): void {
    const t = this.now();
    for (const e of [...this.entries.values()]) if (!e.users && e.frame && t - e.lastUse >= this.idleMs) this.drop(e, 'idle');
  }
  /** A publication change: the frames whose key no held snapshot names are stale (idle ones released now). */
  prune(wanted: ReadonlySet<string>): void {
    for (const e of [...this.entries.values()]) {
      if (wanted.has(e.key)) continue;
      e.stale = true;
      if (!e.users && e.frame) this.drop(e, 'publication');
    }
  }
  /** The frames held, for the logs and the tests. */
  view(): { timeframe: string; key: string; users: number; loading: boolean; idle_ms: number; bytes: number | null }[] {
    const t = this.now();
    return [...this.entries.values()].map(e => ({ timeframe: e.tf, key: e.key, users: e.users, loading: !e.frame, idle_ms: Math.round(t - e.lastUse), bytes: e.frame?.desc.stats.bytes ?? null }));
  }
}

/* ---- one builder at a time ----------------------------------------------------------------------------------------- */
/** The replica's builder threads one at a time: the refresh's build (from build to its install or abandon) and each
    frame's load, so their heap peaks never add up (RESULTS.md: 310 MB for a frame, 354 MB for the daily build). */
export class BuilderLock {
  private tail: Promise<void> = Promise.resolve();
  /** Waits for the lock; the function returned releases it (once). */
  async acquire(): Promise<() => void> {
    let free!: () => void;
    const mine = new Promise<void>(ok => { free = ok });
    const before = this.tail;
    this.tail = before.then(() => mine);
    await before;
    let done = false;
    return () => { if (!done) { done = true; free() } };
  }
  async run<T>(work: () => Promise<T>): Promise<T> {
    const release = await this.acquire();
    try { return await work() } finally { release() }
  }
}
