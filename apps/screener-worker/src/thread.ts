/* A compute or builder thread (worker_threads; report TARGET ARCHITECTURE 6.4 "Threads"): every screen, preview, counts
   entry and pre-warm chunk runs off the HTTP thread, so /health, /ready, the catalog and cache hits stay answered
   while a screen computes. The builder is a thread of the same module started for one refresh: it downloads (or reads
   from the disk cache by sha256), verifies (inflateVerified: sha256 and size) and decodes the files, builds the next
   snapshot and pre-warms it while the compute threads keep serving the current one (6.4); at a cold start the compute
   threads pre-warm with it (6d.4: "split over the K threads").

   Messages (main -> thread): install {sid, desc, lruBytes} (a snapshot this thread serves; its pinned tails become
   views into the shared buffers); drop {sid}; task {seq, task} -> done {seq, outcome} | failed {seq, error}. A task's
   cancel flag is a shared Int32Array the main thread sets to the task's seq (the caller left, or its deadline passed);
   plan.ts checks it between tickers. A thread that does not stop is terminated (pool.ts) and a new one is started.
   EXEC-SCREENER-FLOW-CANDLES P4 (user 2026-11-07): a build also reads the broker days the refresh planned (cached or
   granted), each checked and kept as typed columns as soon as it is read (broker.ts decodeBrokerDay: one parsed
   document at a time, never all of them), and carries the others from the held snapshot's store (task.broker.from).
   EXEC-MULTI-TIMEFRAME F3: a builder also builds one intraday frame (task `frame`: the `intraday-{tf}` file read as
   every file is, then intraday.ts buildFrame); a compute thread holds the frames frames.ts installs (install_frame
   {sid: its key, desc, engine}; drop {sid} removes a snapshot or a frame) as FrameViews, and a run, counts or preview
   task names the frames it reads (task.frames: timeframe -> key).
   EXEC-CHART-PATTERNS F3: a `patterns` task is one chunk of a Pattern Scan (patterns.ts runPatternChunk: the chart
   pattern engine on each stock's bars of the snapshot or of one frame; the cancel flag is read between stocks). */
import '@edge-lab';                         // the lab formulas' one registration point (loader/resolve.mjs, 3f TR-2)
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import type { PresetDefinition } from '../../edge-bff/screener/src/core/catalog.ts';
import { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import type { TerminalOptions } from '../../backtest-worker/src/terminal.ts';
import type { FileEntry } from '../../edge-bff/backtest/src/core/datafile.ts';
import { serialError } from './errors.ts';
import { errorFields, log, setLogSink } from './log.ts';
import { runPreview } from './preview.ts';
import type { PreviewTask } from './preview.ts';
import { CancelledRun, isCancelled, runTask } from './run.ts';
import type { CountsEntryOut, CountsTask, RunOutcome, RunTask, ThreadEnv } from './run.ts';
import { OPTIONAL_FILES, ThreadSnapshot, buildSnapshot, prewarmChunk, snapshotDigest } from './snapshot.ts';
import type { OptionalFile, PublicationState, ReadFile, SnapshotDesc, SnapshotReference } from './snapshot.ts';
import { decodeBrokerDay } from './broker.ts';
import { FrameView, buildFrame } from './intraday.ts';
import type { FrameDesc } from './intraday.ts';
import { runPatternChunk } from './patterns.ts';
import type { PatternTask } from './patterns.ts';
import type { BrokerStore } from './broker.ts';

/** P4: the broker days of one build (refresh.ts brokerPlan): read (from the disk cache or a granted URL), carried from
    the held snapshot's store, and how many of the window wait for a follow-up refresh. */
export interface BrokerBuild { read: { name: string; date: string; file: FileEntry }[]; carry: string[]; from: BrokerStore | null; missing: number }
export interface BuildTask {
  kind: 'build';
  files: Record<ReadFile, FileEntry> & Partial<Record<OptionalFile, FileEntry>>;   // + the optional files indexed (EXEC-MCAP M5-4)
  broker: BrokerBuild;
  ref: SnapshotReference; state: PublicationState;       // P5a: with the brokers' classification when it was read
  engine: { screener_engine: string; registry: string; screener_registry: string };
  tailLength: number; presets: PresetDefinition[];
}
export interface PrewarmTask { kind: 'prewarm'; desc: SnapshotDesc; from: number; to: number }
export interface DigestTask { kind: 'digest'; desc: SnapshotDesc }
/** EXEC-MULTI-TIMEFRAME F3: one intraday frame from its file (url '' when the disk cache holds it), through session
    `through`, of the stocks the snapshot lists (`known`). */
export interface FrameTask { kind: 'frame'; name: string; file: FileEntry; through: string; known: string[] }
export type Task = RunTask | CountsTask | PreviewTask | BuildTask | PrewarmTask | DigestTask | FrameTask | PatternTask;

export interface ThreadData { role: 'compute' | 'builder'; name: string; env: ThreadEnv; terminal: Omit<TerminalOptions, 'fetch' | 'log'> | null; flag: Int32Array }
export type ToThread =
  | { type: 'install'; sid: string; desc: SnapshotDesc; lruBytes: number }
  | { type: 'install_frame'; sid: string; desc: FrameDesc; engine: string }
  | { type: 'drop'; sid: string }
  | { type: 'task'; seq: number; task: Task };
export type FromThread =
  | { type: 'installed'; sid: string; ms: number }
  | { type: 'install_failed'; sid: string; error: ReturnType<typeof serialError> }
  | { type: 'done'; seq: number; outcome: unknown }
  | { type: 'failed'; seq: number; error: ReturnType<typeof serialError> }
  | { type: 'log'; line: string };

function start(d: ThreadData): void {
  const port = parentPort!;
  setLogSink(line => port.postMessage({ type: 'log', line } satisfies FromThread));
  const snapshots = new Map<string, ThreadSnapshot>();
  const frames = new Map<string, FrameView>();          // EXEC-MULTI-TIMEFRAME F3: by frames.ts frameKey
  const client = d.terminal ? new TerminalClient({ ...d.terminal, log: (event, fields) => log('info', event, { thread: d.name, ...fields }) }) : null;
  let chain: Promise<void> = Promise.resolve();
  port.on('message', (m: ToThread) => { chain = chain.then(() => handle(m)) });

  async function handle(m: ToThread): Promise<void> {
    if (m.type === 'install' || m.type === 'install_frame') {
      try {
        const t0 = performance.now();
        if (m.type === 'install') snapshots.set(m.sid, new ThreadSnapshot(m.desc, m.lruBytes));
        else frames.set(m.sid, new FrameView(m.desc, m.engine));
        port.postMessage({ type: 'installed', sid: m.sid, ms: Math.round(performance.now() - t0) } satisfies FromThread);
      } catch (e) {
        log('error', 'install_failed', { thread: d.name, ...errorFields(e, true) });
        port.postMessage({ type: 'install_failed', sid: m.sid, error: serialError(e) } satisfies FromThread);
      }
      return;
    }
    if (m.type === 'drop') { snapshots.delete(m.sid); frames.delete(m.sid); return }
    const { seq, task } = m;
    const cancelled = () => Atomics.load(d.flag, 0) === seq;
    try {
      const outcome = await perform(task, cancelled);
      const transfer = outcome && typeof outcome === 'object' && (outcome as { gzip?: unknown }).gzip instanceof Uint8Array ? [((outcome as { gzip: Uint8Array }).gzip).buffer as ArrayBuffer] : [];
      port.postMessage({ type: 'done', seq, outcome } satisfies FromThread, transfer);
    } catch (e) {
      const stopped = cancelled() || e instanceof CancelledRun || isCancelled(e);
      const s = serialError(e, stopped);
      if (!s.known && !stopped) log('error', 'task_failed', { thread: d.name, task: task.kind, ...errorFields(e, true) });
      port.postMessage({ type: 'failed', seq, error: s } satisfies FromThread);
    }
  }

  async function perform(task: Task, cancelled: () => boolean): Promise<unknown> {
    switch (task.kind) {
      case 'build': {
        if (!client) throw new Error('build: this thread has no terminal client');
        const t0 = performance.now();
        // every file of the worker's one file list (snapshot.ts PHASE1_FILES, and OPTIONAL_FILES when indexed), decoded by name into the build's input,
        // and beside them the broker days to read (P4), each checked as soon as it is read
        const b = task.broker;
        // EXEC-MCAP M5-4: and the optional files the refresh found indexed (snapshot.ts OPTIONAL_FILES), by name
        // re-check agents_20261215-mcap-r1 R1 (D-02 part 2): an optional file that cannot be read (download, gzip, sha256)
        // is left out with its reason, as one refused by its content check is; a required file still fails the build
        const unreadable: { file: string; reason: string }[] = [];
        const optional = new Set<string>(OPTIONAL_FILES);
        const all = Object.keys(task.files) as (ReadFile | OptionalFile)[];
        const read = await Promise.all(all.map(n => client.file(task.files[n] as FileEntry, `The ${n} cross-sectional file`, n).then(r => r, (e: unknown) => {
          if (!optional.has(n)) throw e;
          unreadable.push({ file: n, reason: (e instanceof Error ? e.message : String(e)).slice(0, 300) }); return null;
        })));
        const names = all.filter((_, k) => read[k] !== null);
        const [got, days] = await Promise.all([
          Promise.resolve(read.filter((r): r is NonNullable<typeof r> => r !== null)),
          Promise.all(b.read.map(async r => decodeBrokerDay((await client.file(r.file, `The ${r.name} cross-sectional file`, r.name)).doc, r.name, r.file.sha256))),
        ]);
        const byName = <T>(f: (k: number) => T) => Object.fromEntries(names.map((n, k) => [n, f(k)])) as Record<ReadFile, T> & Partial<Record<OptionalFile, T>>;
        const t1 = performance.now();
        if (b.carry.length && !b.from) throw new Error('build: broker days to carry without the held store');
        const built = await buildSnapshot({ ...byName(k => got[k].doc), ref: task.ref, state: task.state, engine: task.engine, fileShas: byName(k => (task.files[names[k]] as FileEntry).sha256), unreadable,
          tailLength: task.tailLength, capBudgetMs: d.env.capBudgetMs, withinMax: d.env.withinMax, presets: task.presets,
          broker: { days, carry: b.carry.length ? { from: b.from as BrokerStore, names: b.carry } : null, missing: b.missing } });
        return { ...built, cached: byName(k => got[k].cached), download_ms: Math.round(t1 - t0), decode_ms: Math.round(performance.now() - t1), downloads: client.stats.downloads, download_bytes: client.stats.download_bytes };
      }
      case 'frame': {
        if (!client) throw new Error('frame: this thread has no terminal client');
        const t0 = performance.now();
        const got = await client.file(task.file, `The ${task.name} cross-sectional file`, task.name);
        const t1 = performance.now();
        const desc = buildFrame(got.doc, task.file.sha256, task.through, new Set(task.known));
        return { desc, cached: got.cached, download_ms: Math.round(t1 - t0), build_ms: Math.round(performance.now() - t1) };
      }
      case 'prewarm': return prewarmChunk(task.desc, task.from, task.to, d.env.capBudgetMs);
      case 'digest': return { digest: snapshotDigest(task.desc) };
      case 'run': case 'counts': return runTask(task, snapshot(task.sid), d.env, cancelled, frameViews(task.frames));
      case 'preview': return runPreview(task, snapshot(task.sid), d.env, frameViews(task.frames));
      // EXEC-CHART-PATTERNS F3: one chunk of a Pattern Scan (patterns.ts), on the snapshot or one installed frame
      case 'patterns': return runPatternChunk(task, snapshot(task.sid), task.frame ? frameViews({ [task.tf]: task.frame })!.get(task.tf) : undefined, cancelled);
      case 'counts_list': {
        // each definition on its own; a failure is that entry's error, the others are still counted (8.6)
        const snap = snapshot(task.sid), views = frameViews(task.frames), out: CountsEntryOut[] = [], observe: RunOutcome['observe'] = [];
        for (const item of task.items) {
          if (cancelled()) throw new CancelledRun();
          try {
            const o = runTask({ ...item, kind: 'counts', sid: task.sid, options: { exhaustive: false, explain: false }, queue_ms: 0, s0_ms: 0, versions: snap.desc.versions, data: snap.desc.data }, snap, d.env, cancelled, views);
            out.push({ item_id: item.item_id, match_count: o.match_count, near_count: o.near_count, busy_ms: o.busy_ms });
            observe.push(...o.observe);
          } catch (e) {
            if (cancelled() || isCancelled(e)) throw e;
            const s = serialError(e);
            if (!s.known) log('error', 'counts_entry_failed', { thread: d.name, item_id: item.item_id, ...errorFields(e, true) });
            out.push({ item_id: item.item_id, error: s.error });
          }
        }
        return { kind: 'counts_list', counts: out, observe };
      }
    }
  }
  /** The frames a task reads (timeframe -> key), each installed on this thread (frames.ts holds them while it runs). */
  function frameViews(keys: Record<string, string> | undefined): Map<string, FrameView> | undefined {
    if (!keys) return undefined;
    const out = new Map<string, FrameView>();
    for (const [tf, key] of Object.entries(keys)) {
      const v = frames.get(key);
      if (!v) throw new Error(`thread ${d.name}: frame ${key} is not installed`);
      out.set(tf, v);
    }
    return out;
  }
  function snapshot(sid: string): ThreadSnapshot {
    const s = snapshots.get(sid);
    if (!s) throw new Error(`thread ${d.name}: snapshot ${sid} is not installed`);
    return s;
  }
}

if (!isMainThread && (workerData as ThreadData | null)?.role) start(workerData as ThreadData);
