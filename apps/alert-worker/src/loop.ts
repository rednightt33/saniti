/* EXEC-TERMINAL-ALERTS A5: the evaluation loop. Every ALERT_EVAL_SECONDS, every readable alert of every site: the bars
   of its (ticker, timeframe) (market.ts, one frame per pair and reading, built once for every alert on it), each condition
   on every bar (conditions.ts), their AND, and the trigger (engine.ts step); the firings and states go to the site
   (sites.ts) for edge-bff's next exchange. A condition's reading is kept while the bars (the frame's stamp) and the
   alert (its definition and its drawings' geometry) stay the same, so a quiet market costs a manifest check and a Redis
   read per pair, not a computation. One pair that fails (its files, its data) is logged and passed over; the others go on. */
import type { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import type { GrammarLimits } from '../../backtest-worker/src/grammar.ts';
import { dataDaysOf, readCondition } from './conditions.ts';
import type { ConditionRead } from './conditions.ts';
import { step } from './engine.ts';
import type { AlertState, Evaluated, Values } from './engine.ts';
import { buildFrame } from './market.ts';
import type { Frame, HistorySource, LiveSource } from './market.ts';
import { SITES } from './sites.ts';
import type { HeldAlert, Site, Sites } from './sites.ts';

const r12 = (x: unknown): number | null => typeof x === 'number' && Number.isFinite(x) ? Number(x.toPrecision(12)) : null;
const at = (s: ConditionRead['value'] | ConditionRead['target'], i: number): number | null => s === null ? null : typeof s === 'number' ? r12(s) : r12(s[i]);

/** An alert on a frame: its conditions' AND per bar, the message values, a Flow alert's data dates. */
export function evaluate(a: HeldAlert, f: Frame, state: AlertState | null, limits?: GrammarLimits): { e: Evaluated; prev: AlertState['prev'] } {
  const c: Calc = f.calc, n = c.n, prev = { ...(state?.prev ?? {}) };
  const reads = a.conditions.map((cond, k) => readCondition(c, cond, `conditions[${k}]`, { limits, prev }));
  const signal = new Uint8Array(n);
  for (let i = 0; i < n; i++) signal[i] = +reads.every(r => r.signal[i] === 1);
  const first = reads[0], C = c.bars.C;
  const values = (i: number): Values => ({ close: r12(C[i]), value: first ? at(first.value, i) : null, target: first ? at(first.target, i) : null, time: f.keys[i] });
  return { e: { keys: f.keys, closeMs: f.closeMs, signal, values, dataDays: a.reads_flow ? dataDaysOf(c) : null, intraday: a.reads_flow && a.reads_bars }, prev: Object.keys(prev).length ? prev : undefined };
}

/** One reading's report. `read`: the alerts whose conditions were computed again (a stamp or a definition they had not
    read), the rest kept their reading; `ms` its time (EXEC-ALERT-LINE-GAP L2 and L7: the load test's and /health's measure). */
export interface CycleReport { alerts: number; pairs: number; read: number; firings: number; failed: number; ms: number }
type Log = (level: 'info' | 'warn' | 'error', event: string, fields?: Record<string, unknown>) => void;

export class Evaluator {
  private kept = new Map<string, { stamp: string; look: string; e: Evaluated; prev: AlertState['prev'] }>();
  private running = false;
  last: CycleReport | null = null;
  lastAt: number | null = null;
  private sites: Sites; private src: HistorySource; private live: LiveSource | null;
  private o: { limits?: GrammarLimits; now?: () => number; log?: Log; concurrency?: number };
  constructor(sites: Sites, src: HistorySource, live: LiveSource | null, o: { limits?: GrammarLimits; now?: () => number; log?: Log; concurrency?: number } = {}) {
    this.sites = sites; this.src = src; this.live = live; this.o = o;
  }

  /** One reading of every alert; null while the previous one still runs. */
  async cycle(): Promise<CycleReport | null> {
    if (this.running) return null;
    this.running = true;
    const now = this.o.now ?? Date.now, t0 = now(), log = this.o.log ?? (() => {});
    const report: CycleReport = { alerts: 0, pairs: 0, read: 0, firings: 0, failed: 0, ms: 0 };
    try {
      const groups = new Map<string, { ticker: string; timeframe: string; flow: boolean; mixed: boolean; items: [Site, HeldAlert][] }>();
      for (const site of SITES) for (const a of this.sites.alerts(site)) {
        if (a.error) continue;
        // a frame per (ticker, timeframe, what its alerts read): the bars with the live bar; the broker data without it; both,
        // the live bar against the latest published Flow values (market.ts buildFrame `mixed`)
        const mixed = a.reads_flow && a.reads_bars, k = `${a.ticker}|${a.timeframe}|${a.reads_flow}|${mixed}`;
        let g = groups.get(k);
        if (!g) groups.set(k, g = { ticker: a.ticker, timeframe: a.timeframe, flow: a.reads_flow, mixed, items: [] });
        g.items.push([site, a]);
        report.alerts++;
      }
      const seen = new Set<string>(), list = [...groups.values()], once = new Map<string, Promise<unknown>>();
      let next = 0;
      const lane = async () => {
        while (next < list.length) {
          const g = list[next++];
          report.pairs++;
          let f: Frame | null;
          try { f = await buildFrame(g.ticker, g.timeframe, g.flow, this.src, this.live, now(), once, g.mixed) }
          catch (e) { report.failed++; log('warn', 'alert_frame_failed', { ticker: g.ticker, timeframe: g.timeframe, error: (e as Error).name, message: (e as Error).message }); continue }
          if (!f) continue;
          for (const [site, a] of g.items) {
            const key = `${site}:${a.alert_id}`;
            seen.add(key);
            try {
              let k = this.kept.get(key);
              if (!k || k.stamp !== f.stamp || k.look !== a.look) {
                const r = evaluate(a, f, a.state, this.o.limits);
                report.read++;
                k = { stamp: f.stamp, look: a.look, ...r };
                this.kept.set(key, k);
              }
              const out = step(a.alert_id, a.trigger, k.e, a.state, now());
              const state = k.prev ? { ...out.state, prev: k.prev } : out.state;
              for (const x of out.firings) if (k.prev) x.state = { ...x.state, prev: k.prev };
              this.sites.record(site, a.alert_id, out.firings, state);
              report.firings += out.firings.length;
            } catch (e) {
              report.failed++;
              log('warn', 'alert_evaluation_failed', { site, alert_id: a.alert_id, error: (e as Error).name, code: (e as { code?: string }).code ?? null, message: (e as Error).message });
            }
          }
        }
      };
      await Promise.all(Array.from({ length: Math.max(1, Math.min(this.o.concurrency ?? 4, list.length)) }, lane));
      for (const k of this.kept.keys()) if (!seen.has(k)) this.kept.delete(k);
    } finally {
      this.running = false;
      report.ms = now() - t0;
      this.last = report; this.lastAt = now();
    }
    return report;
  }
}
