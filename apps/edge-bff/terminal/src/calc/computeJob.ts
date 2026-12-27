/* EXEC-REFINE-17DEC RF49 (UD513 A, ERRORS M1012; the user 2026-12-19: "Oke, jalankan 70% dan perbaikan 15 dan 5 menit. By the way,
   ini efek juga ya ke 1 jam"): one registry indicator's computation, as the page's app/indicators.ts regDef runs it, written so
   it runs the same in the page and in its Web Worker (calc/computeWorker.ts). Pure: the formula maps (F, DRAWINGS, SETTLE) are
   the calc modules', with the lab formulas registered by whoever imports '@edge-lab' first (the worker does; the page's
   main.ts does). The page does what needs its own state before and after: it builds the bars (the daily sessions of an intraday
   chart, the other timeframes' bars an indicator reads) and puts a daily-only indicator's values on the candles.

   One job, one set of bars: the compute and the drawing read the same arrays, so a formula that keeps its last answer by the
   bars it read (I68's scan, calc/edgeIndicators.ts cpScan) answers the drawing from it, as in the page. */
import { DRAWINGS, F, type Bars, type Out, type Params } from './indicators';
import './edgeIndicators';      // I61-I68 in F and DRAWINGS
import { SETTLE, settled, type SettleRun } from './settle';
import type { MtfInput } from './mtf';

export interface ComputeJob {
  id: number;
  /** the registry entry's key (F[key], DRAWINGS[key], SETTLE[key]) */
  key: string;
  params: Params;
  /** the bars the formula reads: the chart's candles, or the daily sessions of an intraday chart (`daily`) */
  bars: Bars;
  /** the candles the drawing reads when they are not `bars` (a daily-only indicator on an intraday chart) */
  drawBars?: Bars;
  /** the other timeframes an indicator reads (calc/mtf.ts), beside the bars */
  mtf?: MtfInput;
  /** a settle rule's part the page decides: the outputs' required inputs and the bars its second computation leaves out */
  settle?: { need: string; cut: number };
  /** the drawing too (DRAWINGS[key]) */
  drawing: boolean;
}
export interface ComputeAnswer { id: number; out?: Out; runs?: SettleRun[]; drawing?: unknown; ms?: number; error?: string }

export function computeJob(job: ComputeJob, now: () => number = () => performance.now()): ComputeAnswer {
  const t0 = now(), fn = F[job.key];
  if (!fn) return { id:job.id, error:`no formula for ${job.key}` };
  const B = job.mtf ? { ...job.bars, mtf:job.mtf } as Bars : job.bars;
  let out: Out, runs: SettleRun[] | undefined;
  const rule = job.settle && SETTLE[job.key];
  if (rule) ({ out, runs } = settled(fn, B, job.params, rule, job.settle!.need, job.settle!.cut));
  else out = fn(B, job.params);
  const draw = job.drawing && DRAWINGS[job.key] ? DRAWINGS[job.key](job.drawBars || job.bars, job.params) : null;
  return { id:job.id, out, runs, drawing:draw, ms:now() - t0 };
}
