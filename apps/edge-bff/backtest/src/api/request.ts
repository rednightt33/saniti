/* The page state as the wire request (contract.ts BacktestRequest): the cards become wire conditions with the one
   mapping in core/catalog.ts, percent fields become fractions, Rp B becomes IDR, the Benchmark select becomes
   single.benchmark, the picked stocks portfolio.tickers (in the order they were picked: the worker sorts them, PF3).
   Cards the API cannot calculate (its "Not calculated" pill) are left out, as the reference ignores them on Run; a
   card with an invalid input is refused with the core's ValidationError (shown by the page's toast). */
import type { BacktestRequest, Catalog, SignalsPreviewRequest } from '../core/contract.ts';
import { needsFlow } from '../core/catalog.ts';
import type { Card } from './types.ts';
import { toWire } from './compute.ts';
import { S, type State } from '../state.ts';
import { API, CAT } from '../env.ts';
import { DAILY, isIntradayTf } from '../core/timekey.ts';
import { ownTf } from '../timeframes.ts';

/** the reference's ARA rule: skip an entry that opens at least 20 % above the previous close */
export const ARA_GAP = 0.2;
/** the reference's Monte Carlo seed (monteCarlo: s2 = 7) */
export const MC_SEED = 7;

/* EXEC-MULTI-TIMEFRAME F4c: a card's own timeframe (timeframes.ts ownTf: only above the run's, never on a daily-only
   card) goes with its wire condition; left out, it reads the run's (a daily request is the one it always was) */
const wire = (s: State, cards: Card[], ready: (c: Card) => boolean) => cards.filter(ready).map(c => {
  const w = toWire(c), tf = ownTf(c, s.timeframe, s.tfs);
  return tf ? { ...w, timeframe: tf } as typeof w : w;
});
/** the run's timeframe as the request carries it: absent for daily (the request and its hashes are the ones before) */
const timeframeOf = (s: State) => isIntradayTf(s.timeframe) ? { timeframe: s.timeframe } : {};

export const entryOf = (s: State, ready: (c: Card) => boolean): BacktestRequest['entry'] => ({
  logic: s.logic === 'n' ? 'at_least' : s.logic, at_least: s.atLeast, window_bars: s.window, conditions: wire(s, s.conds, ready),
});

export function buildRequest(s: State, opts: { ready: (c: Card) => boolean; monteCarloRuns: number }): BacktestRequest {
  const e = s.exit;
  return {
    schema_version: 1,
    ...timeframeOf(s),
    mode: s.mode,
    ...(s.mode === 'single'
      ? { single: { ticker: s.ticker, benchmark: s.bench === 'ihsg' ? 'ihsg' : 'buy_and_hold' } }
      : { portfolio: { tickers: [...s.tickers], max_positions: s.maxPos, rank_by: s.rankBy, min_avg_value_20d_idr: s.cost.minVal * 1e9 } }),
    period: { from: s.from, to: s.to, oos_fraction: s.oos / 100 as BacktestRequest['period']['oos_fraction'] },
    entry: entryOf(s, opts.ready),
    exit: {
      atr_length: e.atrLen,
      stop: { mode: e.stopMode as BacktestRequest['exit']['stop']['mode'], pct: e.sl / 100, atr_mult: e.slAtr, reward_risk_x: e.slRR,
              line: { indicator: e.stopLine.id, output: e.stopLine.o, ...(e.stopLine.p ? { params: e.stopLine.p as Record<string, number | string | boolean> } : {}) } },
      take_profit: { mode: e.tpMode as BacktestRequest['exit']['take_profit']['mode'], pct: e.tp / 100, r_multiple: e.tpR, atr_mult: e.tpAtr },
      trailing: { mode: (e.trailMode === 'chand' ? 'chandelier' : e.trailMode) as BacktestRequest['exit']['trailing']['mode'], pct: e.trail / 100,
                  chandelier_length: e.chLen, chandelier_mult: e.chK,
                  line: { indicator: e.trailLine.id, output: e.trailLine.o, ...(e.trailLine.p ? { params: e.trailLine.p as Record<string, number | string | boolean> } : {}) } },
      max_hold_bars: e.hold,
      signals: { logic: s.exitLogic, conditions: wire(s, s.exitConds, opts.ready) },
    },
    sizing: { capital_idr: s.size.capital, allocation_fraction: s.size.alloc / 100 },
    costs: { buy_fee: s.cost.buy / 100, sell_fee: s.cost.sell / 100, slippage: s.cost.slip / 100, skip_ara_open_gap: s.cost.ara, ara_gap_fraction: ARA_GAP },
    robustness: { monte_carlo_runs: opts.monteCarloRuns, seed: MC_SEED, sensitivity: true },
  };
}

/** the request of the page's current settings */
export const currentRequest = () => buildRequest(S, { ready: c => API.ready(c), monteCarloRuns: CAT.limits.monte_carlo_runs });

/** Stage D (D6): whether an enabled card of the strategy is computed by the worker (a test card), so the chart needs the
    preview's detail. EXEC-MULTI-TIMEFRAME F4c: on an intraday run every card is (the as-of reading of its timeframe is
    the worker's one implementation: core frames.ts), so the chart's tracks all come from the detail. */
export const needsDetail = () => [...S.conds, ...S.exitConds].some(c => c.on && (c.type === 'test' || S.timeframe !== DAILY));

/** the signal preview of the current settings (cards with an invalid input are left out here: the preview shows what
    can be calculated, the run reports the error): the portfolio table's, on the picked stocks; with a test card, the
    chart's ticker's tracks too (single mode: that stock alone) */
export function previewRequest(): SignalsPreviewRequest {
  const safe = (c: Card) => { if (!API.ready(c)) return false; try { toWire(c); return true } catch { return false } };
  const tickers = S.mode === 'portfolio' ? [...S.tickers] : [S.ticker], detail = needsDetail() && tickers.includes(S.sigTicker);
  return { schema_version: 1, tickers, period: { from: S.from, to: S.to }, ...timeframeOf(S), entry: entryOf(S, safe),
    ...(detail ? { detail: { ticker: S.sigTicker, exit_signals: { logic: S.exitLogic, conditions: wire(S, S.exitConds, safe) } } } : {}) };
}

/** whether a request reads the broker files: an enabled flow condition (core/catalog.ts needsFlow) in the entry or exit
    signals, or a portfolio ranked by foreign net flow (the worker's rule, backtest-worker validate.ts checkRequest) */
export const readsFlow = (q: BacktestRequest) =>
  [...q.entry.conditions, ...q.exit.signals.conditions].some(c => c.enabled !== false && needsFlow(c)) || q.portfolio?.rank_by === 'fnet';
/** The datasets beside the prices a request reads: the broker files (readsFlow, or a Flow indicator inside a test, at any
    depth), and what the catalog says an indicator reads instead (flow_indicators `needs`: the trade flow), each with its
    own last session (ERRORS M1403; the worker's rule, backtest-worker validate.ts checkConditions) */
export function flowDataRead(q: BacktestRequest, cat: Pick<Catalog, 'flow_indicators'>): Set<string> {
  const out = new Set<string>(readsFlow(q) ? ['broker'] : []);
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== 'object') return;
    const x = v as Record<string, unknown>;
    if (x.kind === 'flow' && typeof x.metric === 'string') out.add(cat.flow_indicators?.find(i => i.id === x.metric)?.needs ?? 'broker');
    Object.values(x).forEach(walk);
  };
  for (const c of [...q.entry.conditions, ...q.exit.signals.conditions]) if (c.enabled !== false && c.kind === 'test') walk(c);
  return out;
}

/** the latest day at which every dataset a request reads is published: catalog.data_through (IHSG's last bar; later
    is PERIOD_AFTER_DATA), or the earlier flow.data_through when the request reads the broker files and flow is
    available (later is FLOW_DATA_THROUGH, backtest-worker run.ts); an intraday request (EXEC-MULTI-TIMEFRAME F4c) also
    ends by the last session of its timeframe (catalog.timeframes `last`, a UTC time: the exchange's sessions, 09:00 to
    16:15 WIB, are on the same UTC date, so its date is the session's) */
export const publishedThrough = (q: BacktestRequest, cat: Catalog) => {
  // ERRORS M1403: each dataset the conditions read ends the run by its own last session
  const reads = cat.flow.available ? flowDataRead(q, cat) : new Set<string>();
  const f = reads.has('broker') ? cat.flow.data_through : null, x = reads.has('trade_flow') ? cat.flow.trade_flow_through ?? null : null;
  const t = q.timeframe && isIntradayTf(q.timeframe) ? cat.timeframes?.find(x => x.timeframe === q.timeframe)?.last?.slice(0, 10) ?? null : null;
  return [f, x, t].reduce<string>((end, d) => d && d < end ? d : end, cat.data_through);
};
