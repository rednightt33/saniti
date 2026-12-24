/* EXEC-REFINE-17DEC RF49 (UD513 A, ERRORS M1012; the user 2026-12-19: "Oke, jalankan 70% dan perbaikan 15 dan 5 menit. By the way,
   ini efek juga ya ke 1 jam. Karna 1 jam juga jadi lama."): which indicator computation leaves the page's main thread, and the
   Web Worker that runs it (calc/computeWorker.ts, in the viewer's browser).

   A computation over the whole candle history held the chart in one block whenever it ran: at a timeframe switch, a page built
   again for a new intraday candle, a live price change (every 3 s at most, app/liveBar.ts). I68's scan was 304 ms on 2,165
   daily candles and 550 ms on 6,065 15M candles; the chart could not answer the mouse meanwhile.

   Decided by measurement, never by an indicator's name: every computation's time is kept per definition and per candle in this
   browser (COST_KEY); one expected to take a frame or more (FRAME_MS) on the chart's candles runs in the worker and the chart
   draws it when its answer comes, the others run at once as before (their values in the same frame). A definition measured for
   the first time runs on the main thread (its time is then known); one the worker cannot run (a refused answer, an error, no
   Worker in the browser) stays there. An answer for a chart built again, an indicator removed, or a computation asked again
   while it ran is not drawn (the page asks for the newest). */
import type { ComputeAnswer, ComputeJob } from '../calc/computeJob';

/** one frame at 60 Hz: work done in one go for longer than this holds the chart's next frame (a drag, the crosshair) */
export const FRAME_MS = 1000 / 60;
/** this browser's measured cost of each definition's computation, ms per candle (shared/edge-session.ts STORAGE) */
export const COST_KEY = 'ml.calc.cost';
const COST_KEEP = 200;

type CostMap = Record<string, number>;
let cost: CostMap | null = null;
const costs = (): CostMap => {
  if (cost) return cost;
  try { const m = JSON.parse(localStorage.getItem(COST_KEY) || '{}'); cost = m && typeof m === 'object' && !Array.isArray(m) ? m : {} } catch { cost = {} }
  return cost!;
};

/** the expected time (ms) of one computation of `key` on `bars` candles, from those measured in this browser; null before the first */
export function expected(key: string, bars: number): number | null {
  const c = costs()[key];
  return typeof c === 'number' && Number.isFinite(c) && c >= 0 ? c * Math.max(1, bars) : null;
}

/** a computation of `key` on `bars` candles took `ms`: its cost per candle is kept, the larger of the new one and 4/5 of the last
    (a formula that answered from its own cache, I68's scan with an unchanged close, does not make a heavy one look cheap at once;
    several quick ones in a row do) */
export function measured(key: string, bars: number, ms: number): void {
  if (!key || !(bars > 0) || !(ms >= 0) || !Number.isFinite(ms)) return;
  const m = costs(), v = ms / bars, prev = m[key];
  const next = typeof prev === 'number' && Number.isFinite(prev) ? Math.max(v, prev * .8) : v;
  const write = typeof prev !== 'number' || Math.abs(next - prev) > prev * .05;
  delete m[key]; m[key] = next;                             // the newest last: the oldest go first past COST_KEEP
  const keys = Object.keys(m); for (const k of keys.slice(0, Math.max(0, keys.length - COST_KEEP))) delete m[k];
  if (write) { try { localStorage.setItem(COST_KEY, JSON.stringify(m)) } catch { /* storage off: kept for this page's life */ } }
}

const refused = new Set<string>();
let broken = false;
/** the worker can run computations here (a browser with Web Workers, and this page's worker has not failed) */
export const available = () => !broken && typeof Worker !== 'undefined';
/** `key`'s computation on `bars` candles goes to the worker: it can, the formula has not failed there, and it is expected to
    hold a frame or more */
export const offThread = (key: string, bars: number) => available() && !refused.has(key) && (expected(key, bars) ?? 0) >= FRAME_MS;
/** the worker could not run `key` (its answer could not be sent, or the formula failed there): the main thread runs it from now */
export const refuse = (key: string) => { refused.add(key) };

/** an answer the page no longer waits for (its chart was built again): not an error, nothing to run instead */
export class Dropped extends Error { dropped = true }

let worker: Worker | null = null, seq = 0;
const waiting = new Map<number, { ok: (a: ComputeAnswer) => void; no: (e: unknown) => void; life: number }>();
const stop = (why: unknown) => {
  if (worker) { try { worker.terminate() } catch { /* gone */ } worker = null }
  for (const w of waiting.values()) w.no(why);
  waiting.clear();
};
function start(): Worker {
  if (worker) return worker;
  const w = worker = new Worker(new URL('../calc/computeWorker.ts', import.meta.url));
  w.onmessage = (e: MessageEvent<ComputeAnswer>) => {
    const h = waiting.get(e.data.id); if (!h) return;
    waiting.delete(e.data.id);
    if (e.data.error) h.no(new Error(e.data.error)); else h.ok(e.data);
  };
  /* a worker that failed to load or broke outside a job: the page computes on its main thread for its life, as before RF49 */
  w.onerror = (ev: ErrorEvent) => { ev.preventDefault?.(); broken = true; stop(new Error('the compute worker stopped: ' + (ev.message || 'no message'))) };
  return w;
}

/** run one computation in the worker for the page's life `life`. Jobs of an older life still waiting are dropped and the worker
    started again, so a timeframe switch never waits behind the chart it left. */
export function runOff(job: Omit<ComputeJob, 'id'>, life: number): Promise<ComputeAnswer> {
  if ([...waiting.values()].some(w => w.life !== life)) stop(new Dropped('the chart was built again'));
  const id = ++seq;
  return new Promise((ok, no) => {
    waiting.set(id, { ok, no, life });
    try { start().postMessage({ ...job, id }) }
    catch (err) { waiting.delete(id); no(err) }         // DataCloneError: a value the worker cannot be given
  });
}

/** the page is about to open on a chart whose kept indicators (`kept`: the stored `ml.ind.v1`) hold one that was measured heavy
    in this browser: its worker starts with the page (UD601: its script was read once the chart was built, 250 ms after the job
    was asked, and the first view waits for the answer). The candles are not known yet: about a thousand, four years of a daily
    chart, decide; a chart that turns out lighter leaves an idle worker */
export function warmUp(kept: string | null): void {
  try {
    const list = JSON.parse(kept || '[]');
    if (Array.isArray(list) && list.some(i => typeof i?.def === 'string' && offThread(i.def, 1000))) start();
  } catch { /* unreadable settings: nothing to start for */ }
}

/** for the tests: forget the measured costs and the refusals (the stored costs are read again) */
export const resetForTests = () => { cost = null; refused.clear(); broken = false; stop(new Dropped('reset')) };
