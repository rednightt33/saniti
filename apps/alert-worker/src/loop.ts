/* EXEC-TERMINAL-ALERTS A5: the evaluation loop. Every ALERT_EVAL_SECONDS, every readable alert of every site: the bars
   of its (ticker, timeframe) (market.ts, one frame per pair and reading, built once for every alert on it), each condition
   on every bar (conditions.ts), their AND, and the trigger (engine.ts step); the firings and states go to the site
   (sites.ts) for edge-bff's next exchange. A condition's reading is kept while the bars (the frame's stamp) and the
   alert (its definition and its drawings' geometry) stay the same, so a quiet market costs a manifest check and a Redis
   read per pair, not a computation. One pair that fails (its files, its data) is logged and passed over; the others go on.

   What a reading computes and keeps (EXEC-ALERT-LINE-GAP, the load test of 2026-12-18; README "What a reading costs"):
   - the series of a condition on every bar, as before (an indicator's newest value is its value on the whole history);
   - the signal and the message values only on the bars the alert's state has not read (tailOf): step reads no other bar;
   - a kept reading holds those and the frame's keys and closes, nothing of the frame's Calc; the Calc lets go of what it
     computed when its alerts are read (conditions.ts releaseCalc). */
import type { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import type { GrammarLimits } from '../../backtest-worker/src/grammar.ts';
import { dataDaysOf, momentary, readCondition, readingLabel, releaseCalc, tellsAFlag } from './conditions.ts';
import type { AlertCondition, ConditionRead } from './conditions.ts';
import { step } from './engine.ts';
import { readsPrice, touched } from './touch.ts';
import type { Began, Touch } from './touch.ts';
import type { AlertState, Evaluated, Values } from './engine.ts';
import { buildFrame } from './market.ts';
import type { Blind, Frame, HistorySource, LiveSource } from './market.ts';
import { readsDay, type ContractNeed } from './contract.ts';
import { SITES, heldOf } from './sites.ts';
import type { HeldAlert, Site, Sites } from './sites.ts';
import { BlindError, isAsset } from './coins.ts';
import type { CoinSource } from './coins.ts';

const r12 = (x: unknown): number | null => typeof x === 'number' && Number.isFinite(x) ? Number(x.toPrecision(12)) : null;
const at = (s: ConditionRead['value'] | ConditionRead['target'], i: number): number | null => s === null ? null : typeof s === 'number' ? r12(s) : r12(s[i]);

/** The newest bar key a state has read (`seen` for the bars, `day` for the broker data; the older of the two when it has
    both), or null for a state that has read nothing. engine.ts step fires only on bars after it and on the newest bar
    (tests/engine.test.ts "a reading fires only on the bars after what its state has read"), so a kept reading holds the
    message values of those bars alone. */
export function floorOf(state: AlertState | null): string | null {
  const seen = state?.seen, day = state?.day;
  return seen === undefined ? day ?? null : day === undefined || seen < day ? seen : day;
}
/** whether floor `a` is older than `b` (null: nothing read yet, so only the newest bar is read: never older) */
const before = (a: string | null, b: string | null): boolean => a !== null && (b === null || a < b);

/** The bars of a reading whose message values are kept: `from` on, the bars after `floor`, the oldest key the state can
    stand at from here on: what it has read and, for a part it has not read yet (a first reading), where step starts it
    (the newest closed bar; with broker data, the newest data date). Always the newest bar. */
export function tailOf(keys: readonly string[], closeMs: readonly (number | null)[], dataDays: ArrayLike<number> | null, state: AlertState | null): { from: number; floor: string } {
  const n = keys.length, last = n - 1, closed = n ? keys[closeMs[last] === null ? last - 1 : last] ?? '' : '';
  let data: string | undefined;
  if (dataDays) for (let i = last; i >= 0; i--) if (dataDays[i]) { data = keys[i]; break }
  const seen = state?.seen ?? closed, day = dataDays ? state?.day ?? data : undefined, floor = day === undefined || seen < day ? seen : day;
  let lo = 0, hi = Math.max(0, last);
  while (lo < hi) { const m = (lo + hi) >> 1; if (keys[m] > floor) hi = m; else lo = m + 1 }
  // UD470 B: a Flow alert's first reading may fire its newest data date (engine.ts step), so that date's values are kept
  if (dataDays && state?.day === undefined && data !== undefined) { const i = keys.indexOf(data); if (i >= 0 && i < lo) lo = i }
  // the candles whose broker data is still waited for (ERRORS M1836)
  if (dataDays) for (const k of state?.open ?? []) { const i = keys.indexOf(k); if (i >= 0 && i < lo) lo = i }
  return { from: lo, floor };
}

/** The message values of the kept bars. Made here, outside evaluate: a function made inside it would hold everything
    evaluate's other functions name (the frame's Calc and every series computed on it) for as long as the reading is kept. */
function keptValues(alertId: string, from: number, tail: readonly Values[]): (i: number) => Values {
  return i => {
    const v = tail[i - from];
    if (!v) throw new RangeError(`alert ${alertId}: the values of bar ${i} are not kept (from bar ${from}, ${tail.length} bars).`);
    return { ...v };
  };
}

/** An alert on a frame: its conditions' AND per bar, the message values, a Flow alert's data dates.
    What it answers holds nothing of the frame's Calc (EXEC-ALERT-LINE-GAP, the load test of 2026-12-18: a kept reading
    that held its series held every indicator of its pair, 89 KB an alert): the keys and closes the frame's alerts
    share, and the signal and the message values of the bars the state has not read yet (`from` on: those after `floor`,
    always the newest bar). Before `from` the signal is 0 and `values` throws: step never reads there, and the loop reads
    an alert again when its state went back. */
export function evaluate(a: HeldAlert, f: Frame, state: AlertState | null, limits?: GrammarLimits, before?: Began | null): { e: Evaluated; prev: AlertState['prev']; floor: string; dark: boolean; never: boolean } {
  const c: Calc = f.calc, n = c.n, prev = { ...(state?.prev ?? {}) };
  const keys = f.keys, dataDays = a.reads_flow ? dataDaysOf(c, a.reads_day) : null, { from, floor } = tailOf(keys, f.closeMs, dataDays, state);
  // each condition's signal on the bars from `from` (conditions.ts ReadContext.from), and their AND there
  const reads = a.conditions.map((cond, k) => readCondition(c, cond, `conditions[${k}]`, { limits, prev, from }));
  let signal: Uint8Array;
  if (reads.length === 1) signal = reads[0].signal;
  else {
    signal = new Uint8Array(n);
    for (let i = from; i < n; i++) { let on = 1; for (let k = 0; k < reads.length; k++) if (reads[k].signal[i] !== 1) { on = 0; break } signal[i] = on }
  }
  // a futures indicator, and one of a share, is read when its candle has closed: a coin's frame holds no other (coins.ts), a share's has the candle of the running day
  if (a.reads_contract) for (let i = from; i < n; i++) if (f.closeMs[i] === null) signal[i] = 0;
  const first = reads[0], C = c.bars.C, label = readingLabel(a.conditions[0]);
  const tail: Values[] = [];
  // what holds or happens has no figure to tell: its 1 beside 0.5 said nothing (ERRORS M1840)
  const flag = tellsAFlag(a.conditions[0]);
  for (let i = from; i < n; i++) tail.push({ close: r12(C[i]), value: first && !flag ? at(first.value, i) : null, target: first && !flag ? at(first.target, i) : null, time: keys[i], ...(label ? { label } : {}), ...(f.pair ? { pair: f.pair } : {}) });
  /* a price alert keeps the bars its state has not read and the one before them (step names the newest closed one), not the frame's whole list: with hundreds of (ticker, timeframe) those lists were most of what the engine
     held (ERRORS M1764). An alert that reads the broker data looks for its data dates further back and keeps them all */
  const last = n - 1, live = n > 0 && f.closeMs[last] === null, b = c.bars, forming: Began | null = live && [b.H[last], b.L[last], C[last]].every(Number.isFinite) ? { k: keys[last], h: b.H[last], l: b.L[last], c: C[last] } : null;
  /* what the price reached and left again (touch.ts, UD1071): the forming candle and the one that closed since the last reading. Once and Once per bar count from the alert's first reading on (`began`), Once per minute from the
     reading before (`before`): it rings while the price is there, not for the rest of the candle */
  const touch = new Map<number, Touch>(), minute = a.trigger === 'minute';
  if (a.trigger !== 'bar_close' && !a.reads_contract && !f.why && state?.seen !== undefined && (minute ? before : state.began) && (!a.reads_flow || a.reads_bars) && a.conditions.some(readsPrice))
    for (const i of live ? [last - 1, last] : [last]) if (i >= from && i >= 0 && signal[i] !== 1 && (minute || state.fired !== keys[i]) && (!minute || keys[i] >= before!.k)) {
      const t = touched(a.conditions, f, i, (minute ? before : state.began)!, limits); if (t) touch.set(i, t);
    }
  const cut = dataDays ? 0 : Math.max(0, from - 1), part = <T>(x: ArrayLike<T> & { slice(a: number): unknown }) => cut ? x.slice(cut) as typeof x : x;
  return { e: { keys: part(keys as string[]), closeMs: part(f.closeMs), signal: part(signal), values: keptValues(a.alert_id, from - cut, tail), dataDays, intraday: a.reads_flow && a.reads_bars, forming, ...(a.reads_contract && isAsset(a.ticker) && a.conditions.some(momentary) ? { past: true } : {}), ...(touch.size ? { touch: new Map([...touch].map(([i, t]) => [i - cut, { price: r12(t.price)!, value: r12(t.value), target: r12(t.target) }])) } : {}) }, prev: Object.keys(prev).length ? prev : undefined, floor, dark: !a.reads_flow && reads.some(r => r.dark), never: !a.reads_flow && reads.some(r => r.never) };
}

/** One reading's report. `read`: the alerts whose conditions were computed again (a stamp or a definition they had not
    read), the rest kept their reading; `ms` its time (EXEC-ALERT-LINE-GAP L2 and L7: the load test's and /health's measure). */
export interface CycleReport { alerts: number; pairs: number; read: number; firings: number; failed: number; ms: number }
type Log = (level: 'info' | 'warn' | 'error', event: string, fields?: Record<string, unknown>) => void;

export class Evaluator {
  private kept = new Map<string, { stamp: string; look: string; e: Evaluated; prev: AlertState['prev']; floor: string; dark: boolean }>();
  private running = false;
  last: CycleReport | null = null;
  lastAt: number | null = null;
  /** when the reading now running started (null between readings): check round r2 L-02 */
  startedAt: number | null = null;
  private sites: Sites; private src: HistorySource; private live: LiveSource | null;
  /** the coins' candles (EXEC-COIN-ALERTS); without it their alerts wait */
  private coins: Pick<CoinSource, 'frame'> & Partial<Pick<CoinSource, 'sweep'>> | null;
  private o: { limits?: GrammarLimits; now?: () => number; log?: Log; concurrency?: number };
  constructor(sites: Sites, src: HistorySource, live: LiveSource | null, o: { limits?: GrammarLimits; now?: () => number; log?: Log; concurrency?: number; coins?: Pick<CoinSource, 'frame'> & Partial<Pick<CoinSource, 'sweep'>> | null } = {}) {
    this.coins = o.coins ?? null; this.sites = sites; this.src = src; this.live = live; this.o = o;
  }

  /** Whether an alert that is about to be made can ever ring on what there is (ERRORS M1769): null when it can, or when that cannot be known now (a source is away); else why not, in words for the person. */
  async lacking(ticker: string, timeframe: string, conditions: readonly AlertCondition[]): Promise<string | null> {
    const now = (this.o.now ?? Date.now)(), h = heldOf({ alert_id: `a_${'0'.repeat(20)}`, ticker, timeframe, trigger: 'bar_close', conditions, state: null }, undefined, this.o.limits), name = ticker.split(':').pop();
    if (!h || h.error || h.reads_flow && !readsDay(h.conditions)) return null;
    let f: Frame | null;
    try { f = isAsset(ticker) ? this.coins ? await this.coins.frame(ticker, timeframe, h.reads_contract, now, new Map()) : null : await buildFrame(ticker, timeframe, h.reads_flow, this.src, this.live, now, new Map(), false, h.reads_day) }
    catch (e) { const why = e instanceof BlindError ? e.why : null; return why === 'no_contract' ? `${name} has no futures contract whose figures are recorded, so an alert on them could never ring.` : why === 'no_data' ? `There are no ${timeframe} candles of ${name} to read.` : null }
    if (!f) return isAsset(ticker) ? null : `There are no ${timeframe} candles of ${name} to read.`;
    if (h.reads_flow && !dataDaysOf(f.calc, h.reads_day).some(x => x === 1)) { for (const c of f.built()) releaseCalc(c); return `${name} has no day with ${h.reads_day ? 'both its brokers and its HAKA/HAKI' : 'its brokers\' trades'} published, so this alert could never ring.` }
    const n = f.keys.length, r = evaluate(h, f, null, this.o.limits); for (const c of f.built()) releaseCalc(c);
    return !r.never ? null : `${name} has ${n.toLocaleString('en-US')} candles on ${timeframe}, too few for what this alert reads, so it could not ring. Take a shorter timeframe, or fewer candles in the indicator's settings.`;
  }
  /** the alerts of a (ticker, timeframe) that could not be read at all */
  private unread(items: readonly [Site, HeldAlert][], why: Blind, now: number, e?: Error): void { for (const [site, a] of items) this.sites.see(site, a.alert_id, why, now, e?.message) }

  /** One reading of every alert; null while the previous one still runs. */
  async cycle(): Promise<CycleReport | null> {
    if (this.running) return null;
    this.running = true;
    const now = this.o.now ?? Date.now, t0 = now(), log = this.o.log ?? (() => {});
    this.startedAt = t0;                // check round r2 L-02: a reading still running is seen (/health, the watchdog)
    const report: CycleReport = { alerts: 0, pairs: 0, read: 0, firings: 0, failed: 0, ms: 0 };
    try {
      const groups = new Map<string, { ticker: string; timeframe: string; flow: boolean; mixed: boolean; contract: ContractNeed | null; day: boolean; items: [Site, HeldAlert][] }>();
      for (const site of SITES) for (const a of this.sites.alerts(site)) {
        if (a.error) continue;
        // a frame per (ticker, timeframe, what its alerts read): the bars with the live bar; the broker data without it; both,
        // the live bar against the latest published Flow values (market.ts buildFrame `mixed`)
        const mixed = a.reads_flow && a.reads_bars, k = `${a.ticker}|${a.timeframe}|${a.reads_flow}|${mixed}|${a.reads_contract}|${a.reads_day}`;
        let g = groups.get(k);
        if (!g) groups.set(k, g = { ticker: a.ticker, timeframe: a.timeframe, flow: a.reads_flow, mixed, contract: a.reads_contract, day: a.reads_day, items: [] });
        g.items.push([site, a]);
        report.alerts++;
      }
      const seen = new Set<string>(), list = [...groups.values()], once = new Map<string, Promise<unknown>>();
      // ERRORS M2070: the broker data of a stock is let go when the last of its groups is read and none compares it with the live price (`mixed`: read at every price)
      const files = (g: { ticker: string; day: boolean }) => `${g.ticker}|${g.day}`, left = new Map<string, number>();
      for (const g of list) if (g.flow) left.set(files(g), (left.get(files(g)) ?? 0) + (g.mixed ? Infinity : 1));
      const done = (g: (typeof list)[number]) => { if (!g.flow) return; const n = left.get(files(g))! - 1; left.set(files(g), n); if (!n) this.src?.release?.(g.ticker, 'D', g.day) };
      let next = 0;
      const lane = async () => {
        while (next < list.length) {
          const g = list[next++];
          report.pairs++;
          let f: Frame | null;
          try { f = isAsset(g.ticker) ? this.coins ? await this.coins.frame(g.ticker, g.timeframe, g.contract, now(), once) : null : await buildFrame(g.ticker, g.timeframe, g.flow, this.src, this.live, now(), once, g.mixed, g.day, g.mixed) }
          catch (e) { done(g); report.failed++; this.unread(g.items, e instanceof BlindError ? e.why : 'failed', now(), e as Error); log('warn', 'alert_frame_failed', { ticker: g.ticker, timeframe: g.timeframe, error: (e as Error).name, message: (e as Error).message }); continue }
          if (!f) { done(g); this.unread(g.items, 'no_data', now()); continue }
          for (const [site, a] of g.items) {
            const key = `${site}:${a.alert_id}`;
            seen.add(key);
            try {
              let k = this.kept.get(key);
              // read again when the bars or the alert changed, or when its state went back before what the reading kept
              // (edge-bff handed an older one: an alert taken out of the feed and put back between two readings)
              if (!k || k.stamp !== f.stamp || k.look !== a.look || before(floorOf(a.state), k.floor)) {
                if (f.light) f = await buildFrame(g.ticker, g.timeframe, g.flow, this.src, this.live, now(), once, g.mixed, g.day) ?? f;
                const r = evaluate(a, f, a.state, this.o.limits, k?.look === a.look ? k.e.forming : null);
                report.read++;
                k = { stamp: f.stamp, look: a.look, ...r };
                this.kept.set(key, k);
              }
              const out = step(a.alert_id, a.trigger, k.e, a.state, now(), !f.why);
              if (k.e.touch && a.trigger === 'minute') k.e = { ...k.e, touch: undefined };         // told once: the price is not there any more
              const state = k.prev ? { ...out.state, prev: k.prev } : out.state;
              for (const x of out.firings) if (k.prev) x.state = { ...x.state, prev: k.prev };
              this.sites.record(site, a.alert_id, out.firings, state, a.def); this.sites.see(site, a.alert_id, f.why ?? (k.dark ? 'no_figure' : null), now());
              report.firings += out.firings.length;
            } catch (e) {
              report.failed++; this.sites.see(site, a.alert_id, 'failed', now(), (e as Error).message);
              log('warn', 'alert_evaluation_failed', { site, alert_id: a.alert_id, error: (e as Error).name, code: (e as { code?: string }).code ?? null, message: (e as Error).message });
            }
          }
          for (const c of f.built()) releaseCalc(c);
          done(g);
        }
      };
      await Promise.all(Array.from({ length: Math.max(1, Math.min(this.o.concurrency ?? 4, list.length)) }, lane));
      for (const k of this.kept.keys()) if (!seen.has(k)) this.kept.delete(k);
      this.coins?.sweep?.(now()); this.src?.sweep?.(now());
    } finally {
      this.running = false; this.startedAt = null;
      report.ms = now() - t0;
      this.last = report; this.lastAt = now();
    }
    return report;
  }
}
