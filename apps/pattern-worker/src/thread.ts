/* A compute or builder thread of the pattern-worker (EXEC-CHART-PATTERNS CP55 B; worker_threads). It speaks the
   screener-worker's thread protocol (apps/screener-worker/src/thread.ts), so the screener-worker's Pool runs it
   unchanged: install {sid, desc, lruBytes} (a snapshot this thread serves), install_frame {sid: its key, desc, engine}
   (an intraday frame), drop {sid}; task {seq, task} -> done {seq, outcome} | failed {seq, error}; a task's cancel flag is
   a shared Int32Array the main thread sets to the task's seq. Its tasks:
   - build: the publication's price and actions files read as every file is (TerminalClient.file: the disk cache or the
     granted URL, sha256 and size, inflated under PATTERN_MAX_INFLATED_BYTES) and the snapshot built from them with the
     bars only (snapshot.ts buildSnapshot barsOnly: the bars and the universe rows; no series pre-warmed, no broker day);
   - frame: one intraday frame from its `intraday-{tf}` file (intraday.ts buildFrame), as the screener-worker builds it;
   - patterns: one chunk of a scan (patterns.ts runPatternChunk: the chart pattern engine on each stock's bars of the
     snapshot or of one frame; the cancel flag is read between stocks).
   The screener-worker's own thread module is not loaded here (its tasks are the Screener's), and neither is the lab
   formulas' registration: nothing here computes an indicator. */
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import type { FileEntry } from '../../edge-bff/backtest/src/core/datafile.ts';
import { serialError } from '../../screener-worker/src/errors.ts';
import { errorFields, log, setLogSink } from '../../screener-worker/src/log.ts';
import { ThreadSnapshot, buildSnapshot } from '../../screener-worker/src/snapshot.ts';
import type { PublicationState, SnapshotReference } from '../../screener-worker/src/snapshot.ts';
import { FrameView, buildFrame } from '../../screener-worker/src/intraday.ts';
import type { FromThread, ThreadData, ToThread } from '../../screener-worker/src/thread.ts';
import { ChunkCancelled, runPatternChunk } from './patterns.ts';
import type { PatternTask } from './patterns.ts';

/** This module, the script the pool starts its threads with (server.ts); imported there, so the image check walks it. */
export const THREAD_SCRIPT = new URL(import.meta.url);

/** The bars-only build of one publication: its price and actions files (refresh.ts reads no other file in bars-only). */
export interface BarsBuildTask {
  kind: 'build';
  files: { price: FileEntry; actions: FileEntry };
  ref: SnapshotReference; state: PublicationState;
  engine: { screener_engine: string; registry: string; screener_registry: string };
}
/** One intraday frame from its file (url '' when the disk cache holds it), through session `through`, of the stocks the
    snapshot lists (`known`). */
export interface FrameTask { kind: 'frame'; name: string; file: FileEntry; through: string; known: string[] }
export type PatternThreadTask = BarsBuildTask | FrameTask | PatternTask;

function start(d: ThreadData): void {
  const port = parentPort!;
  setLogSink(line => port.postMessage({ type: 'log', line } satisfies FromThread));
  const snapshots = new Map<string, ThreadSnapshot>();
  const frames = new Map<string, FrameView>();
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
    const { seq } = m, task = m.task as unknown as PatternThreadTask;
    const cancelled = () => Atomics.load(d.flag, 0) === seq;
    try {
      port.postMessage({ type: 'done', seq, outcome: await perform(task, cancelled) } satisfies FromThread);
    } catch (e) {
      const stopped = cancelled() || e instanceof ChunkCancelled;
      const s = serialError(e, stopped);
      if (!s.known && !stopped) log('error', 'task_failed', { thread: d.name, task: task.kind, ...errorFields(e, true) });
      port.postMessage({ type: 'failed', seq, error: s } satisfies FromThread);
    }
  }

  async function perform(task: PatternThreadTask, cancelled: () => boolean): Promise<unknown> {
    switch (task.kind) {
      case 'build': {
        if (!client) throw new Error('build: this thread has no terminal client');
        const t0 = performance.now();
        const [price, actions] = await Promise.all([
          client.file(task.files.price, 'The price cross-sectional file', 'price'),
          client.file(task.files.actions, 'The actions cross-sectional file', 'actions'),
        ]);
        const t1 = performance.now();
        const built = await buildSnapshot({ price: price.doc, actions: actions.doc, ref: task.ref, state: task.state, engine: task.engine,
          fileShas: { price: task.files.price.sha256, actions: task.files.actions.sha256 }, tailLength: 1, capBudgetMs: 1, withinMax: 1,
          presets: [], barsOnly: true });
        return { ...built, cached: { price: price.cached, actions: actions.cached }, download_ms: Math.round(t1 - t0), decode_ms: Math.round(performance.now() - t1),
          downloads: client.stats.downloads, download_bytes: client.stats.download_bytes };
      }
      case 'frame': {
        if (!client) throw new Error('frame: this thread has no terminal client');
        const t0 = performance.now();
        const got = await client.file(task.file, `The ${task.name} cross-sectional file`, task.name);
        const t1 = performance.now();
        const desc = buildFrame(got.doc, task.file.sha256, task.through, new Set(task.known));
        return { desc, cached: got.cached, download_ms: Math.round(t1 - t0), build_ms: Math.round(performance.now() - t1) };
      }
      case 'patterns': {
        const s = snapshots.get(task.sid);
        if (!s) throw new Error(`thread ${d.name}: snapshot ${task.sid} is not installed`);
        let view: FrameView | undefined;
        if (task.frame) { view = frames.get(task.frame); if (!view) throw new Error(`thread ${d.name}: frame ${task.frame} is not installed`) }
        return runPatternChunk(task, s, view, cancelled);
      }
    }
  }
}

if (!isMainThread && (workerData as ThreadData | null)?.role) start(workerData as ThreadData);
