/* EDGE backtest contract, schema_version 1: the request the page sends, the result the worker returns, and the job and
   error shapes edge-bff relays. One file for the page (Vite), the worker (Node) and the tests; edge-bff (Python)
   stores the request and result as JSON and does not interpret them beyond the fields named in CONTRACT.md.

   Units (one convention everywhere, no percent and no "Rp miliar" on the wire):
   - money: IDR (rupiah); prices: IDR per share (index points for IHSG);
   - rates, returns, fees, slippage, allocation, OOS share, stop/target distances: fractions (0.07 = 7 %);
   - dates: exchange dates 'YYYY-MM-DD' (Asia/Jakarta trading days); the bars of an intraday run (EXEC-MULTI-TIMEFRAME)
     are named by their open on the exchange's clock 'YYYY-MM-DDTHH:MM' (core/timekey.ts), its period still by dates;
   - indicator thresholds: the indicator output's own unit (RSI 30, ADX 25);
   - price-action thresholds: dip = one-day return as a fraction (-0.03), volspike = volume ratio (2 = 2x);
   - flow thresholds: IDR (the page shows Rp B and multiplies by 1e9);
   - no NaN or Infinity on the wire: a missing number is null; an infinite profit factor is the string 'inf'.
   The page's display scale per condition is in catalog.ts (DISPLAY), so the page and the worker's sensitivity grid
   use the same numbers. */

export const SCHEMA_VERSION = 1;

/* ------------------------------------------------------------------------------------------------------------ */
/* request                                                                                                       */
/* ------------------------------------------------------------------------------------------------------------ */

export type Op = 'gt' | 'lt' | 'crosses_above' | 'crosses_below';
export type ParamValue = number | string | boolean;
export type ParamMap = Record<string, ParamValue>;

/** Registry indicator condition (I01..I53): price/volume or an output against an output of the same indicator or a value. */
export interface IndicatorCondition {
  id: string; enabled?: boolean; kind: 'indicator';
  /** EXEC-MULTI-TIMEFRAME (UD172 B, user 2026-12-07): the timeframe this condition reads, the run's (absent) or a
      higher one the catalog lists ('15m', '1h', '4h', 'daily'); its value on a bar of the run is that of its last bar
      known by then (core/frames.ts). A flow card reads the daily broker data: absent or 'daily' only. */
  timeframe?: string;
  indicator: string;                                   // registry id, e.g. 'I07'
  params?: ParamMap;                                   // accepted parameters only; missing ones take the registry default
  lhs: { type: 'price' } | { type: 'output'; output: string };
  op: Op;
  rhs: { type: 'output'; output: string } | { type: 'value'; value: number };
}
/** The page's price-action and pattern conditions (CATALOG dip, breakout, volspike, macross, macd). */
export interface PriceActionCondition {
  id: string; enabled?: boolean; kind: 'price_action';
  /** EXEC-MULTI-TIMEFRAME (UD172 B, user 2026-12-07): the timeframe this condition reads, the run's (absent) or a
      higher one the catalog lists ('15m', '1h', '4h', 'daily'); its value on a bar of the run is that of its last bar
      known by then (core/frames.ts). A flow card reads the daily broker data: absent or 'daily' only. */
  timeframe?: string;
  type: 'dip' | 'breakout' | 'volspike' | 'macross' | 'macd';
  params?: ParamMap;                                   // breakout/volspike: length; macross: fast_length, slow_length; macd: fast_length, slow_length, signal_length
  op?: string;                                         // dip: lte; breakout: close_above_high; volspike: gt; macross: golden_cross | fast_above_slow;
                                                       // macd: bullish_divergence | crosses_above_signal | histogram_positive
  value?: number;                                      // dip (fraction) and volspike (ratio) only
}
/** Flow and broker conditions on the published broker files (enabled only when catalog.flow.available is true). */
export interface FlowCondition {
  id: string; enabled?: boolean; kind: 'flow';
  /** EXEC-MULTI-TIMEFRAME (UD172 B, user 2026-12-07): the timeframe this condition reads, the run's (absent) or a
      higher one the catalog lists ('15m', '1h', '4h', 'daily'); its value on a bar of the run is that of its last bar
      known by then (core/frames.ts). A flow card reads the daily broker data: absent or 'daily' only. */
  timeframe?: string;
  type: 'fnet' | 'broker' | 'top5';
  params: { length: number; broker?: string };         // broker: the broker code for type 'broker'
  op: 'gt' | 'lt';                                     // fnet: gt | lt; broker, top5: gt
  value: number;                                       // IDR
}
/** EXEC-BACKTEST-REVAMP P1-P2: a condition in the Screener's grammar (the Screener's contract.ts Test: VALUE, STATE,
    EVENT or window over indicators, bar fields, transforms and patterns), computed per bar by the worker with the
    Screener core (apps/backtest-worker/src/grammar.ts). EVENT `within` is the condition's own window (the entry rule's
    window_bars does not widen it); references without a per-day value (universe attributes, cross-section values and
    ranks, the Screener's flow entries) are CONDITION_UNAVAILABLE. The page does not compute it (CONDITION_UNAVAILABLE
    in the browser). */
export interface TestCondition {
  id: string; enabled?: boolean; kind: 'test';
  /** EXEC-MULTI-TIMEFRAME (UD172 B, user 2026-12-07): the timeframe this condition reads, the run's (absent) or a
      higher one the catalog lists ('15m', '1h', '4h', 'daily'); its value on a bar of the run is that of its last bar
      known by then (core/frames.ts). A flow card reads the daily broker data: absent or 'daily' only. */
  timeframe?: string;
  test: Record<string, unknown>;                       // the Screener's Test, checked and completed by its validation
}
export type Condition = IndicatorCondition | PriceActionCondition | FlowCondition | TestCondition;

/** A price line a stop or a trailing stop can sit on: an output of an overlay indicator (the page's LEVEL_LINES). */
export interface LineRef { indicator: string; output: string; params?: ParamMap }

export interface BacktestRequest {
  schema_version: 1;
  /** EXEC-MULTI-TIMEFRAME (user go 2026-12-07): the bars the run trades on, 'daily' (absent: the same request and hashes
      as before) or an intraday timeframe the catalog lists (`timeframes`: '5m', '15m', '1h', '4h'). Bars, windows,
      max_hold_bars and the statistics count bars of this timeframe (UD173 B: annualised with its bars per year). */
  timeframe?: string;
  mode: 'single' | 'portfolio';
  single?: {
    ticker: string;
    benchmark: 'buy_and_hold' | 'ihsg';                // the page's Benchmark select (S.bench 'bh' | 'ihsg')
  };
  portfolio?: {
    tickers: string[];                                 // the picked stocks: 1 to limits.max_portfolio_tickers (engine.ts
                                                       // MAX_PORTFOLIO_TICKERS) distinct published stocks, in any order: the worker
                                                       // sorts them before it hashes and runs (the same set is the same request)
    max_positions: number;                             // whole number 1 to limits.max_positions (engine.ts MAX_POSITIONS); may exceed
                                                       // the stocks picked: a slot is still 1 / max_positions of equity, an idle one cash
    rank_by: 'adx' | 'fnet' | 'vol' | 'rsi';           // highest ADX(14) | biggest foreign net 5D | highest volume ratio | lowest RSI(14)
    min_avg_value_20d_idr: number;                     // >= 0; 20-day average of close x volume on the signal day
  };
  period: { from: string; to: string; oos_fraction: 0 | 0.2 | 0.3 | 0.4 };
  entry: {
    logic: 'all' | 'any' | 'at_least';
    at_least: number;                                  // whole >= 1 (used when logic = at_least; above the active count means all)
    window_bars: number;                               // whole 1-20
    conditions: Condition[];                           // enabled: false conditions are kept but not evaluated
  };
  exit: {
    atr_length: number;                                // the page's one ATR length for the stop and the target (S.exit.atrLen)
    stop: { mode: 'pct' | 'atr' | 'rr' | 'line' | 'none'; pct: number; atr_mult: number; reward_risk_x: number; line: LineRef };
    take_profit: { mode: 'pct' | 'r' | 'atr' | 'none'; pct: number; r_multiple: number; atr_mult: number };
    trailing: { mode: 'none' | 'pct' | 'chandelier' | 'line'; pct: number; chandelier_length: number; chandelier_mult: number; line: LineRef };
    max_hold_bars: number;                             // whole >= 0; 0 = off
    signals: { logic: 'any' | 'all'; conditions: Condition[] };
  };
  sizing: { capital_idr: number; allocation_fraction: number };   // allocation: single mode, (0, 1]
  costs: { buy_fee: number; sell_fee: number; slippage: number; skip_ara_open_gap: boolean; ara_gap_fraction: number };
  robustness: { monte_carlo_runs: number; seed: number; sensitivity: boolean };
}

/** What edge-bff adds to the request when it hands the job to the worker (the user never sends it). */
export interface JobContext {
  job_id: string;
  /** Trials already recorded for this strategy line (K3): every distinct variant evaluated before, with its daily
      Sharpe; the worker adds this run's variants and computes the Deflated Sharpe from the union. */
  prior_trials: { variant_hash: string; sharpe_daily: number }[];
  /** EXEC-BACKTEST-REVAMP (user K6 a, 2026-11-15): every distinct variant the owner evaluated in the last
      OWNER_TRIAL_DAYS days, across every strategy line (a search over many lines is still a search); the worker reports
      a second deflated Sharpe over them beside the line's (robustness.deflated_owner); the page shows the stricter */
  owner_trials?: { variant_hash: string; sharpe_daily: number }[];
  /** P5: the session owner's rights, set by edge-bff (none when absent) */
  rights?: string[];
}
export const OWNER_TRIAL_DAYS = 90;

/* ------------------------------------------------------------------------------------------------------------ */
/* result                                                                                                        */
/* ------------------------------------------------------------------------------------------------------------ */

export type ExitReason = 'stop_loss' | 'trailing_stop' | 'take_profit' | 'time_exit' | 'exit_signal' | 'end_of_test';
export type ExitPhase = 'open' | 'intraday' | 'close';
export type ProfitFactor = number | 'inf';

/** Daily-series statistics (page seriesStats; 252 trading days a year, rf = 0). Null where the page shows '—'. */
export interface SeriesStats {
  n_returns: number;                 // number of daily returns
  total_return: number; cagr: number; volatility: number; sharpe: number; sharpe_daily: number;
  sortino: number; max_drawdown: number; calmar: number; longest_drawdown_bars: number; ulcer_index: number;
  var_95: number; cvar_95: number;
  skew: number | null; kurtosis: number | null;     // null: no volatility (flat equity, e.g. no trade), the page's NaN '—'
  beta: number | null; alpha: number | null; correlation: number | null;   // against the primary benchmark
  best_day: number; worst_day: number; positive_days: number;
  psr_0: number | null;              // probabilistic Sharpe against 0; null as skew, or without any return
}

/** Trade statistics (page tradeStats). */
export interface TradeStats {
  n: number; wins: number; losses: number; win_rate: number; avg_win: number; avg_loss: number; payoff: number;
  profit_factor: ProfitFactor; gross_profit_idr: number; gross_loss_idr: number; net_idr: number;
  expectancy: number; expectancy_idr: number; sqn: number; expectancy_r: number;
  max_consecutive_wins: number; max_consecutive_losses: number; best: number; worst: number;
  avg_hold_bars: number; avg_hold_bars_winners: number; avg_hold_bars_losers: number; kelly: number;
  avg_mae: number; avg_mfe: number;
}

export interface Trade {
  trade_id: string;                  // '<ticker>-<entry date>-<n>' (stable for a given request and data version)
  ticker: string;
  signal_date: string;               // the bar whose close produced the entry event
  signal_event: number;              // index into events.entries[ticker].on (the entry event this trade executes)
  entry_date: string; entry_price: number;            // fill incl. slippage
  exit_date: string; exit_price: number;              // fill incl. slippage
  exit_reason: ExitReason; exit_phase: ExitPhase;
  shares: number; lots: number; bars_held: number;    // bars of the ticker, entry bar included
  cost_idr: number; proceeds_idr: number; pnl_idr: number; return: number;   // return = pnl / cost
  mae: number; mfe: number;
  initial_stop: number | null; initial_target: number | null; initial_risk_pct: number | null;
  entry_condition_ids: string[];     // entry conditions true within the window on the signal bar
  flags: {
    corporate_actions: { date: string; type: string }[];   // price-affecting actions with ex-date in (entry, exit]
    stop_and_target_same_bar: boolean;                     // both touched in one candle: stop taken (E4)
    stale_mark: boolean;                                   // the exit or a mark used a last close from an earlier day
    /** EXEC-PRICE-DISTORTION (user 2026-11-24, UD41 A, D-4): what the trade read that is distorted, the values used as
        computed (engine.ts tradeDistortions): `flow` a Flow value on the signal bar across an unsettled broker basis;
        `unadjusted`, `uncertain`, `anomaly` a price distortion in the signal window or the holding period (the
        Screener's rule, pricecheck.ts). Absent in a result computed before it. */
    distortions?: { date: string; kind: 'flow' | 'unadjusted' | 'uncertain' | 'anomaly' }[];
  };
  streak?: number;                   // place in the current run of wins or losses, 1-based (page "Win / loss streaks")
  streak_length?: number;            // length of that run
}

/** A 0/1 series on the result calendar, sent as the bars where it switches on and its true runs. */
export interface SignalTrack {
  on: number[];                      // calendar indices where it switches on (false on the ticker's previous bar)
  runs: number[];                    // flattened [start, end, start, end, ...] inclusive calendar indices where it is true
}

export interface SkippedSignal {
  ticker: string; signal_date: string; signal_event: number;
  reason: 'already_held' | 'no_slot' | 'insufficient_cash' | 'ara_open_gap' | 'below_min_value' | 'no_next_bar' | 'period_end';
}

export interface MonthlyRow {
  year: number; month: number; ret: number; benchmark_ret: number;
  ytd?: number;                      // heatmap tooltip "Year to date": the year's months compounded up to this one
}
export interface AnnualRow {
  year: number; ret: number; benchmark_ret: number; max_drawdown: number; trades_closed: number; win_rate: number | null;
  /* the heatmap's year column and its tooltip (ret above is the annual bars' last value / value before the year) */
  months_compound?: number;          // the year's monthly returns compounded
  best_month?: { month: number; ret: number }; worst_month?: { month: number; ret: number };   // first one on ties
  positive_months?: number; months?: number;
}
export interface WeekdayRow {
  weekday: 1 | 2 | 3 | 4 | 5; mean: number; median: number | null; positive_share: number; days: number;
  best: number | null; worst: number | null;   // null: no day of that weekday in the calendar
}
export interface DrawdownPeriod { peak: number; trough: number; recovery: number | null; depth: number; bars: number }  // calendar indices

export interface MonteCarlo {
  runs: number; seed: number; n_trades: number;
  scale: number;                     // trade return x scale = equity change per trade (single: allocation; portfolio: 1 / max positions)
  bands: { p05: number[]; p25: number[]; p50: number[]; p75: number[]; p95: number[] };   // growth of 1 after k trades, k = 0..n
  below_start: number[];             // share of runs below 1 after k trades
  actual: number[];                  // the backtest's own trade order
  final_returns: number[];           // per run (runs values)
  max_drawdowns: number[];           // per run
  /* the page's legends (page quant on final_returns / max_drawdowns) */
  final_return_p05?: number; final_return_p50?: number; final_return_p95?: number;
  loss_share?: number;               // "Chance of loss": share of runs with a final return below 0
  max_drawdown_p50?: number; max_drawdown_p05?: number;   // median and "95 % worst" drawdown
}
export interface SensitivityCell { sharpe: number; cagr: number; profit_factor: ProfitFactor; trades: number; max_drawdown: number }
export interface Sensitivity {
  condition_id: string;              // the first enabled entry condition with a numeric threshold (a yes/no one without a numeric setting: the next, below)
  /** what varies on x (EXEC-SENSITIVITY-FLAGS, user choice C, 2026-11-24): 'value' the condition's threshold; 'setting'
      a numeric setting of what a yes/no condition reads (its threshold compares a coded output: 0/1, -1/1, categories;
      robustness.ts codedSide), the first in registry order whose columns change the condition on the run's data
      (engine.ts columnMoves, re-check of 2026-11-25); 'none' nothing: a yes/no condition without such a setting and no
      later condition to vary, so one column (the run's own) and only the stop setting varies. Results stored before
      the change have no x_label and only 'value'. */
  x_param: 'value' | 'setting' | 'none';
  x_field: string;                   // where it sits in that condition: 'rhs.value', 'value', 'test.signal.rhs.value' (EXEC-BACKTEST-REVAMP P2);
                                     // a setting: 'params.atr_length', 'test.lhs.params.lookback_length', 'test.metric.params.top'; 'none': the threshold's place, unchanged
  x_label?: string | null;           // the setting's label in its registry ('Atr Length', 'Top N'); null for a threshold and for 'none'
  xs: number[]; xs_display: number[];                       // wire units and the page's display units (a setting: both its own value)
  y_key: 'stop_pct' | 'stop_atr_mult' | 'stop_reward_risk_x' | 'max_hold_bars';
  ys: number[]; ys_display: number[];
  base_x: number; base_y: number;    // the run's own settings (wire units)
  cells: (SensitivityCell | null)[][];   // cells[y][x]; null: a threshold the condition refuses (volspike 1 - 2 = -1), not run
}

/** A note on how the run was made (meta.warnings). count and tickers where it concerns tickers; reasons only in
    TICKERS_EXCLUDED: why each left-out stock of a portfolio could not be run (the error it gave). message is a plain
    sentence the page shows as it is (no field names); code, count, tickers and reasons are the details. */
export interface Warning {
  code: string; message: string; count?: number; tickers?: string[];
  reasons?: { ticker: string; code: string; field?: string; message: string }[];
}

export interface BacktestResult {
  schema_version: 1;
  meta: {
    engine_version: string; registry_version: string;
    data_version: string;            // sha256 over the sorted (ticker, dataset, file sha256) the run read
    request_hash: string;            // sha256 of the canonical request + engine, registry and data versions
    lineage_key: string;             // the strategy line for trial counting (K3)
    seed: number; duration_ms: number;
    mode: 'single' | 'portfolio';
    tickers: string[];               // single: [ticker]; portfolio: the picked stocks the run ran on, ticker order (TICKERS_EXCLUDED lists the others)
    benchmark: { kind: 'buy_and_hold' | 'ihsg'; ticker: string };
    data_through: string;            // the latest published bar the run could see
    /** an intraday run only (EXEC-MULTI-TIMEFRAME): its timeframe and the bars per year its statistics are annualised
        with (UD175 B: the value the manifest gave when the run read it; it shifts as sessions are added) */
    timeframe?: string; bars_per_year?: number;
    warnings: Warning[];             // PERIOD_CLIPPED, TICKERS_EXCLUDED, DATA_GAP, PRICES_RESTATED, ADJUSTED_HISTORY_BOUNDARY, ARB_NOT_MODELLED, TICK_NOT_MODELLED, SURVIVORSHIP,
                                     // FLOW_PRE_2021, FLOW_BASIS_CHANGE, FLOW_SOURCE_GAP, FLOW_ROWS_DROPPED, FLOW_CROSSING_BOARDS, FLOW_LOTS_RESTATED (EXEC-BACKTEST-REVAMP), FLOW_COVERAGE (ERRORS M1403)
    trials: {
      prior: number; this_run: number; total: number;
      /** The distinct variants this run evaluated (the run itself and the sensitivity cells), which edge-bff records
          in edge_bff.backtest_trials for the next run of the same lineage (K3). */
      variants: { variant_hash: string; sharpe_daily: number; kind: 'run' | 'sensitivity' }[];
      /** K6 a: the owner's distinct trials of the last OWNER_TRIAL_DAYS days (this run's included); null when edge-bff
          sent none (an edge-bff from before K6 a) */
      owner?: { total: number; days: number } | null;
    };
  };
  dates: string[];                   // result calendar: exchange days from the first to the last day of the period
  equity: number[];                  // IDR, after each day's close
  benchmark: number[];               // primary benchmark, IDR, scaled to the capital on the first day
  drawdown: number[];                // equity / running peak - 1
  exposure: number[];                // market value / equity after the close
  daily_returns: number[];           // equity[k] / equity[k-1] - 1, k = 1..n-1
  oos: { fraction: number; cut: number; cut_date: string | null };  // cut = page's `cut`: in-sample is equity[0..cut-1]
  stats: {
    all: SeriesStats; in_sample: SeriesStats | null; out_of_sample: SeriesStats | null; benchmark: SeriesStats;
    exposure_mean?: number;          // KPI "Exposure": mean of exposure
  };
  trade_stats: { all: TradeStats; in_sample: TradeStats; out_of_sample: TradeStats | null };
  trade_returns: { mean: number; median: number | null; sd: number; skew: number | null };   // median null: no trade
  tables: {
    monthly: MonthlyRow[]; annual: AnnualRow[]; weekday: WeekdayRow[];
    rolling_sharpe_126: (number | null)[];             // aligned with daily_returns
    drawdowns: DrawdownPeriod[];                       // five deepest, deepest first
    exit_reasons: { reason: ExitReason; trades: number; wins: number; avg_return: number; pnl_idr: number; avg_bars: number }[];
    per_ticker: {
      ticker: string; entry_signals: number; last_signal: string | null; trades: number; wins: number; pnl_idr: number;
      avg_return?: number | null; pnl_share?: number | null;   // "P&L by stock" tooltip; null without a trade
    }[];
    rolling_return_126?: (number | null)[];            // rolling-Sharpe tooltip: the same 126 returns compounded
    rolling_sharpe_126_share_above_1?: number | null;  // "Share of time above 1" over the finite points
  };
  trades: Trade[];
  events: {
    conditions: { condition_id: string; ticker: string; track: SignalTrack }[];   // entry and exit conditions
    entries: Record<string, SignalTrack>;              // combined entry rule per ticker
    exits: Record<string, SignalTrack>;                // combined exit-signal rule per ticker
    skipped: SkippedSignal[];
  };
  robustness: {
    monte_carlo: MonteCarlo | null;                    // null with fewer than 3 trades (page rule)
    sensitivity: Sensitivity | null;                   // null without a numeric threshold or when switched off
    deflated: { sr0: number | null; dsr: number | null; trials: number; sharpe_variance_from: 'trials' | 'sample' };   // null: page NaN
    /** K6 a: the same over the owner's trials of the last OWNER_TRIAL_DAYS days; null without them */
    deflated_owner?: { sr0: number | null; dsr: number | null; trials: number; sharpe_variance_from: 'trials' | 'sample' } | null;
  };
}

/** One ticker's events of a finished run, as edge-bff stores them apart from the rest (CONTRACT.md section 9, part
    events:<ticker>) and answers them on GET /api/v1/backtests/{id}/events?ticker=: that ticker's condition tracks and
    its exit-signal track (exits has that ticker only). */
export interface TickerEvents {
  conditions: BacktestResult['events']['conditions'];
  exits: BacktestResult['events']['exits'];
}
/** GET /api/v1/backtests/{id}/result: the BacktestResult without events.conditions and events.exits (edge-bff's part
    core). A single run has its ticker's TickerEvents merged back, so both are there; a portfolio run has neither, and
    the page asks /events per ticker. */
export type BacktestResultCore = Omit<BacktestResult, 'events'> & {
  events: Omit<BacktestResult['events'], 'conditions' | 'exits'> & Partial<TickerEvents>;
};

/* ------------------------------------------------------------------------------------------------------------ */
/* jobs and errors (edge-bff relays these; the worker's private API uses the same shapes)                       */
/* ------------------------------------------------------------------------------------------------------------ */

export type JobState = 'QUEUED' | 'RUNNING' | 'FINISHED' | 'FAILED' | 'CANCELLED';
export type JobPhase = 'queued' | 'loading' | 'signals' | 'backtest' | 'sensitivity' | 'monte_carlo' | 'finalizing';
export interface JobProgress { phase: JobPhase; done: number; total: number }
export interface JobStatus {
  request_id: string; state: JobState; progress: JobProgress | null;
  error: ApiError['error'] | null;
  created_at: string; started_at: string | null; finished_at: string | null;
  duration_ms: number | null; result_bytes: number | null;
}
/** Error body, edge-bff convention: {"error": {"code": ...}} plus field and message where they help. */
export interface ApiError { error: { code: string; field?: string; message?: string; details?: Record<string, unknown> } }

/** Signals preview for the portfolio table (no backtest, no trial). tickers: the picked stocks, held to the rules of
    BacktestRequest.portfolio.tickers (fields tickers and tickers[i]). */
export interface SignalsPreviewRequest {
  schema_version: 1; tickers: string[]; period: { from: string; to: string };
  timeframe?: string;                                  // as BacktestRequest.timeframe
  entry: BacktestRequest['entry'];
  /** EXEC-BACKTEST-REVAMP Stage D (D6): one of `tickers` whose condition tracks the page draws (the chart's ticker); the
      page computes its own indicator, price-action and flow cards and asks the worker for the conditions it cannot
      compute (the grammar and the point-in-time Flow indicators, which run on the worker only: CONTRACT.md 13.9).
      exit_signals: the exit signal conditions, read for this ticker only (as a run's exit.signals) */
  detail?: { ticker: string; exit_signals?: BacktestRequest['exit']['signals'] };
}
/** The tracks of the preview's detail ticker over its own bars inside the period: index 0 is its bar on `from`, the last
    its bar on `to` (from and to null: no bar inside the period). error: its data cannot serve the strategy (an error of
    signals.ts EXCLUDED_CODES; the ticker is then listed in TICKERS_EXCLUDED too). */
export interface PreviewDetail {
  ticker: string; from: string | null; to: string | null;
  conditions: { condition_id: string; track: SignalTrack }[];        // the enabled entry conditions, request order
  exit_conditions: { condition_id: string; track: SignalTrack }[];   // the enabled exit signal conditions
  entry: SignalTrack; exit: SignalTrack;                             // the combined entry and exit-signal states
  error?: { code: string; field?: string; message: string };
}
export interface SignalsPreview {
  data_version: string;
  rows: { ticker: string; entry_signals: number; last_signal: string | null }[];   // the picked stocks that are counted, ticker order
  warnings: Warning[];             // TICKERS_EXCLUDED, as the run's: the stocks left out (no published files, or their own
                                   // data cannot serve the entry rule); every stock left out is UNIVERSE_EMPTY, not a preview
  detail?: PreviewDetail;          // the request's detail ticker (Stage D, D6)
}

/** GET catalog: what the page may offer (built by the worker from its registry, catalog.ts and the published data). */
export interface Catalog {
  schema_version: 1; engine_version: string; registry_version: string;
  data_through: string;                                  // IHSG's latest published bar
  first_date: string;                                    // IHSG's first published bar
  tickers: { ticker: string; name: string | null; type: string; groups: Record<string, string | null> }[];   // name null: the
                                                         // source has none; groups: the ticker's value of each grouping (by key),
                                                         // null when unclassified
  groupings: Grouping[];                                 // the portfolio picker's filters, in the reference file's column order
  flow: {
    available: boolean; reason: string | null; brokers: string[];
    data_through: string | null;                         // the newest broker data_through of the stocks' manifests: the last day a
                                                         // flow run can reach (period.to after it: FLOW_DATA_THROUGH); null while flow is off
    trade_flow_through?: string;                         // additive (ERRORS M1403): the same of the trade flow, for a run whose conditions read it; absent when none is published
  };
  limits: Limits;
  /** EXEC-BACKTEST-REVAMP P3-P5: the Flow indicators a condition in the grammar may read ({"kind":"flow","metric":id}),
      derived from the registries: access 'admin' for the point-in-time versions (edge-bff leaves them out of the catalog
      of a session without the right flow_point_in_time; the worker refuses them without it, CONDITION_RESTRICTED),
      date_param their required anchor or start; available false with the reason for one a backtest cannot read.
      UD306, UD308, UD311 (the user 2026-12-16: "306 307 308 setuju", "Ok setuju"; ERRORS M796), for an indicator the
      grammar computes with the Screener core: `defaults`, the numbers a Backtest card opens at, the registry's over the
      whole history (the core's flowmetrics.ts catalogParams with no session cap; a Reference line's numbers each at its
      own choice's), where the Screener's catalog caps some to the sessions it holds (K1: a built-in baseline, a Reference
      line's look-back); `filled`, for each number that window can lower other than a Reference line's (those are stated
      with their line), the number a run takes when the request leaves it out at the default setup (the worker fills a
      left-out number at the core's design window, grammar.ts checkTest). The page opens a Flow condition at `defaults`
      and states a `filled` number unless it equals `filled` at the default setup (grammar.ts withBacktestDefaults). */
  flow_indicators?: { id: string; name: string; access: 'all' | 'admin'; available: boolean; reason: string | null; date_param: 'anchor' | 'start' | null;
    needs?: 'trade_flow';                                // additive (ERRORS M1403): the data it reads instead of the broker data
    defaults?: Record<string, number | string | boolean | string[]>; filled?: Record<string, number | string | boolean | string[]> }[];   // filled: {} where the window lowers nothing
  /** EXEC-BACKTEST-REVAMP Stage D (D5): the reference kinds of the Screener's grammar a backtest refuses (universe,
      xsection, rank: no per-day value without look-ahead), each with the refusal's reason (the worker's grammar.ts) */
  grammar_refusals?: Record<string, string>;
  /** EXEC-MULTI-TIMEFRAME (user go 2026-12-07): the intraday timeframes a run or a condition may read besides daily
      (always offered), from IHSG's manifest (the publisher writes IHSG with every stock), with IHSG's first and last bar
      (UTC ISO) and the bars a year the statistics are annualised with on the day (UD175 B). edge-bff leaves out the
      timeframes a session's plan does not hold (allow `timeframe`) and those at the lab stage on the live site. */
  timeframes?: { timeframe: string; first: string | null; last: string | null; bars_per_year: number | null }[];
}
/** A classification the portfolio picker filters by: a column of terminal-api's ticker reference file other than
    ticker, name and type (today sector and industry; derived from the file, never listed here). values: each value
    with its number of published stocks, in value order; unclassified: the published stocks without one (null, '' or
    'Undefined' in the file: DATABASE_SCHEMA.md IDX_Stock_Universe, 'Undefined' means no classification), never a value
    of its own. Index tickers are not counted (an index is not tradable). */
export interface Grouping { key: string; values: { value: string; tickers: number }[]; unclassified: number }
export interface Limits {
  max_positions: number; window_bars: { min: number; max: number }; monte_carlo_runs: number;
  max_portfolio_tickers: number;                         // stocks one portfolio may pick (engine.ts MAX_PORTFOLIO_TICKERS)
  max_download_bytes: number; max_broker_rows: number; timeout_seconds: number; queued_per_owner: number;
  max_conditions: number;                                // enabled conditions one list may have (entry.conditions,
                                                         // exit.signals.conditions); more is LIMIT_EXCEEDED
  /** EXEC-BACKTEST-REVAMP P3: distinct Flow series (indicator, output and parameters, completed) a request's enabled
      conditions may read, each computed on every picked stock; more is FLOW_BUDGET_EXCEEDED */
  max_flow_series: number;
  /** EXEC-MULTI-TIMEFRAME UD179 B (UD180 A, the user 2026-12-10): the different timeframes one backtest combines, daily
      counting as one (its own timeframe and every condition's; tflimit.ts); a plan's limit only (edge-bff's
      backtest.max_timeframes, sent as context.limits.max_timeframes), absent: none. More is LIMIT_EXCEEDED */
  max_timeframes?: number;
}
