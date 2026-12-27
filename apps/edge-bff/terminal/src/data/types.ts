/* The data the terminal draws, in the reference page's own shapes (03-terminal-right-panel.html). Two sources fill it:
   fixture.ts (the reference's synthetic generator, for the 1:1 check) and live.ts (the published files of the rack). */
import type { FlowRows } from '../calc/flow';
import type { Timeframe } from './timeframe';

export interface Bar { time: string; open: number; high: number; low: number; close: number }
export interface Point { time: string; value: number }
/** EXEC-FI-TERMINAL: a candle of an added asset. A bond on a stock chart may carry its last close onto a session it did
    not trade (`carriedFrom`: the date the value comes from) or have no value on a candle (`gap`: the line breaks there;
    its numbers are NaN) */
export interface AssetBar extends Bar { carriedFrom?: string; gap?: boolean }
/** `none`: the source has no volume for the candle (an index); `value` is then 0 for the histogram only */
export interface VolumePoint extends Point { color: string; none?: boolean }

/** [ticker, name, sector, last price, where] — the reference's INSTRUMENTS row (the price only seeds the fixture);
    `where` (live): the market it trades in ("IDX · Equity", "Fixed income") and a bond's country, for the search */
export interface InstrumentPlace { market: string; place?: string; locked?: boolean;
  /** EXEC-CRYPTO-PAGES T2: the market's own name, the choice it stands under in the search (IDX, Fixed income, or an asset
      class as its data names it: Crypto); and, for an instrument whose code is not what a person reads (an asset's
      CLASS:CODE), what it is called: the pair its prices are of, as its exchange names it (BTCUSDT; UD714, the user
      2026-12-26: "kalau pairnya adalah BTCUSDT then we should display it as BTCUSDT"), its own symbol (BTC, which a search
      finds it by too) and the decimals its source writes its price with */
  group?: string; label?: string; symbol?: string; decimals?: number }
/** EXEC-CRYPTO-PAGES T2 (decision D7): what the page reads of an instrument of the asset door, from its /bundle answer (its
    manifest's `instrument`, written by apps/asset-publisher from asset_catalog, asset_class and the calendar), never from
    the name of its class: a new class is covered by its data. Absent for an IDX security and a bond, whose page is as it
    was (the exchange's days and clock, IHSG) */
export interface Market {
  /** the market as the search and the page name it (asset_class.class_name: Crypto) */
  name: string;
  /** what a person reads in the place of its code: the pair its prices are of (BTCUSDT for CRYPTO:BTC), else its own symbol */
  label: string;
  /** the decimals its source writes its price with (UNIUSDT 3), or null: the page derives them from the prices */
  priceDecimals: number | null;
  /** where its candles come from: the exchange and its pair (Binance, BTCUSDT) */
  venue: string; pair: string;
  /** the currency of its prices (USDT) and what its volume counts (the asset itself: BTC) */
  quote: string; unit: string;
  /** the clock of its candles and its seconds east of UTC */
  timezone: string; utcOffsetSeconds: number;
  /** the trading days of a year (the annual figure of a daily series) and of a week (a week's candles, a weekday table) */
  daysPerYear: number; daysPerWeek: number;
  /** the instrument it is compared with (Statistics, Relative performance), or null: the benchmark itself, a class without one */
  benchmark: { ticker: string; label: string; name: string; pair: string } | null;
}
/** track guest (decision 1 of 2026-11-19): what the principal does not hold, read from its session answer's access and
    the catalog route (live.ts lockRules), never from a list in the page. `guest`: a visitor without an account (the box
    says sign in), else an account (the box says upgrade). A locked item opens the box (locked.ts) */
export interface Locks {
  guest: boolean;
  ticker(ticker: string): boolean;
  item(kind: 'indicator' | 'flow_indicator', id: string): boolean;
  feature(capability: string): boolean;
  /** whether the principal holds a Terminal data set (terminal.dataset:<id>), read from the catalog route (kind dataset,
      UD215 A): the session answer lists flags only, so edge.can() is true for an item key under '*' alone (ERRORS M819).
      Optional so a fixture without it holds none. */
  dataset?(id: string): boolean;
}
export type Instrument = [string, string, string, number, InstrumentPlace?];

/** one compare series of the Add Series panel */
export interface CompareSpec { id: string; symbol: string; name: string; color: string }

/** one broker × investor type × board with its daily net value per session of the chart */
export interface Combo { broker: string; investor: string; board: string; gross: number; tilt: number; net: Float64Array }

/** a broker summary row: [broker, investor, board, buyValue, sellValue, buyLots, sellLots] */
export type BrokerRow = [string, string, string, number, number, number, number];

/** `at`: the session the marker sits on when the event date is not a session (live data); the tooltip shows `date` */
export interface MarketEvent { id: string; type: string; date: string; at?: string; title: string; rows: [string, string][];
  /** the date as the tooltip writes it (live: "03 December 2025"); the fixture shows `date` as the reference does */
  label?: string;
  /** a date after the last candle (a coming ex date): how many candles ahead (timeframe.ts slotsAhead); it has no `at` */
  ahead?: number }

/** EXEC-TERMINAL-ASSETS: an added asset's broker flow on the chart's sessions, the recent years first (as LateBroker) */
export interface AssetFlowPart { combos: Combo[]; flowFrom: number; flowTo: number }
export interface AssetFlow { recent: Promise<AssetFlowPart>; all: Promise<AssetFlowPart>; through?: string }

/** live broker data that arrives after the first draw: the recent years first, then the whole history (F5) */
/** flow (EXEC-TERMINAL-FLOW-IND): the raw broker rows on the chart's candles, for the Flow indicators (calc/flow.ts) */
export interface LateBroker { combos: Combo[]; flowFrom: number; flowTo: number; broker: MarketData['broker']; flow?: FlowRows }

/** an insider transaction of the events file: its date and signed value (BUY +, SELL −; IDR) */
export interface InsiderTx { d: string; value: number }
/** EXEC-TRADE-FLOW-IND: one session of a stock's trade flow (the dataset `trade_flow`): the aggressive buys' and the
    aggressive sells' Rupiah, lots and trades (null: the source has no count) */
export interface TradeFlowDay { d: string; bv: number; sv: number; bl: number; sl: number; bf: number | null; sf: number | null }

/** FUTURE_PLAN EDGE-ALGO-FLOW (lab): the ticker's EDGE algo parts as /bundle {"algo": true} answers them (terminal-api
    datasets.algo): the parts to read and the newest pick's state, or a lock (not the admin) */
export interface AlgoRef {
  locked?: boolean; capability?: string; reason?: string; rule?: number | null; through?: string | null; from?: string | null;
  status?: { state: 'ok' | 'short_history' | 'few_members' | 'none'; reason?: string; from?: string; sessions?: number;
             followers?: number; absorbers?: number } | null;
  files?: { part: 'recent' | 'older'; url: string; sha256: string; bytes: number; rows: number }[];
}
/** a kept load against the data service's answer now: the same data, a newer publication, or no longer this principal's */
export type Recheck = 'same' | 'changed' | 'refused';
export interface MarketData {
  mode: 'fixture' | 'live';
  symbol: string;
  instruments: Instrument[];
  /** live (EXEC-CRYPTO-PAGES T2): the markets of `instruments` (each one's `group`), in the order the search offers them */
  markets?: string[];
  /** live (track guest): what the principal does not hold; absent in the fixture (nothing locked) */
  locks?: Locks;
  /** live (live checker after the switch-on, F1; TEMPORARY until 3e builds the lock prompts): the datasets the server
      answered as locked for this principal (/bundle `locked`: broker, events, yield, intraday or any later one); their
      panels are left out, never shown as empty or zero */
  lockedData?: string[];
  /** live: the history window the server cut the price to (/bundle price `cut`), shown as a note on the chart */
  history?: { days: number; after: string };
  ohlc: Bar[];
  volume: VolumePoint[];
  lineData: Point[];
  /** compare series offered in the Add Series panel, and their values aligned to the chart's sessions */
  catalog: CompareSpec[];
  loadCompare(id: string): Promise<Point[]>;
  /** fixture only: every compare series, built up front as the reference does */
  rawSeries?: Record<string, Point[]>;
  /** IHSG aligned to the chart's sessions (Statistics, Relative performance); live: empty, read with loadIhsg when
      the Statistics panel is open */
  ihsg: Point[];
  loadIhsg?(): Promise<Point[]>;
  /** live: the broker data, after the first draw (Flow Timeline, then Broker activity when its panel is open) */
  later?: { broker: Promise<LateBroker>; brokerAll: Promise<LateBroker> };
  /** EXEC-TERMINAL-FLOW-IND, live: the insider transactions of the events file, and each broker's classification
      (ref/brokers `classification`: Institutional-heavy, Retail-heavy, Mixed, Niche) */
  loadInsider?: () => Promise<InsiderTx[]>;
  /** EXEC-TRADE-FLOW-IND, live: the ticker's trade flow by session, asked the first time an indicator reads it (a second
      request beside the opening's: no visitor without such an indicator pays for it). Rejects with LockedData when the
      principal does not hold the dataset, with an error when none is published. */
  loadTradeFlow?: () => Promise<TradeFlowDay[]>;
  brokerClass?: Promise<Record<string, string>>;
  /** UD166 (the user 2026-12-09, option 1 "Kode + nama"): each broker's name and class (ref/brokers `name`,
      `classification`), for the broker code lists; absent: the lists show codes only */
  brokerInfo?: Promise<Record<string, { name: string; cls: string | null }>>;
  combos: Combo[];
  flowSource: 'synthetic' | 'real';
  /** first session index that has broker data (0 in the fixture) */
  flowFrom: number;
  /** Broker activity panel: its sessions (ascending) and the summary rows of each */
  broker: { dates: string[]; rows(d: number): BrokerRow[]; label: string; category(code: string): string };
  loadEvents(): Promise<MarketEvent[]>;
  /** live: the instrument has no events (no events file is published for its kind: a bond, an instrument of the asset
      door): no marker and no rail under the dates */
  noEvents?: true;
  /** live: ticker → logo version for /logo/{ticker}?v=…; absent in the fixture (the reference has no logos) */
  logos?: Record<string, string>;
  /** live (ERRORS M333): the same list, arriving after the chart (the chart does not wait for it) */
  logosLater?: Promise<Record<string, string>>;
  /** the last session of the published daily prices, whose close is final (app/tab.ts quoteOf) */
  storedDay?: string;
  /** the data was kept from a moment ago (UD719): what the data service says of it now */
  recheck?: Promise<Recheck>;
  /** live: a government bond's country (ref/fixed_income), for its flag */
  countries?: Record<string, string>;
  /** live (EXEC-TERMINAL-WM): the timeframe of the candles, each candle's last session date and the candle that holds
      a date (drawings, G1); absent in the fixture (daily) */
  tf?: Timeframe;
  endDates?: string[];
  barOf?(date: string): string | null;
  /** live (EXEC-TERMINAL-FRESH): each dataset's last date from the manifest; sessions after `broker` have no broker
      data yet. Absent in the fixture. */
  through?: { price?: string; broker?: string };
  /** live (EXEC-TERMINAL-ASSETS): an added asset's candles on the chart's candles, and its Flow Timeline data; absent in
      the fixture (its Add Series panel stays the reference's) */
  loadAsset?(ticker: string): Promise<AssetBar[]>;
  /** EXEC-FI-TERMINAL: a government bond (ref/fixed_income): as an added asset its yield, without a Flow Timeline */
  isBond?(ticker: string): boolean;
  /** EXEC-CRYPTO-PAGES T2: an instrument of the asset door (the asset list): as an added asset its candles, without a Flow
      Timeline (it has no broker data) */
  isAsset?(ticker: string): boolean;
  loadAssetFlow?(ticker: string): Promise<AssetFlow>;
  /** live (EXEC-INTRADAY-FEATURES C3): the intraday timeframes the ticker has (its /bundle answer) */
  timeframes?: string[];
  /** live: the bars of a year of each of them (the default of an annualised figure's periods, app/indicators.ts) */
  yearBars?: number[];
  /** live: why the chart is not the timeframe asked (the ticker lacks it) */
  note?: string;
  /** live, on an intraday chart (C3-C4): the daily sessions behind the daily figures, their price rows, the session each
      candle shows (timeframe.ts dayOfCandles), the timeframe's bars per year and its first and last bar */
  /** live (EXEC-INV-AUTO): the daily sessions' closes behind any timeframe (Broker inventory's Corr. reads daily returns;
      a weekly or monthly chart's candles are not sessions). Absent in the fixture (its candles are the sessions) */
  dailyClose?: { d: string[]; c: number[]; o?: number[]; h?: number[]; l?: number[] };
  intraday?: { dayOf: Int32Array; days: string[]; daily: { d: string; o: number; h: number; l: number; c: number; v: number | null }[];
    barsPerYear?: number; first?: string; last?: string };
  /** EXEC-FI-TERMINAL (user go 2026-11-01): the chart is a government bond: the metric drawn (yield by default, or its
      price), its units (`PCTDY`: a US bill's price is a discount quote) and where it is from; no broker, events or
      intraday data */
  fixedIncome?: { metric: 'yield' | 'price'; name: string; country: string; units: { yield?: string; price?: string } };
  /** EXEC-CRYPTO-PAGES T2: the chart is an instrument of the asset door (a coin first): its market's properties, from its
      data. It has no broker or events data (`later` is absent, as for a bond); its live candles are `live`, as a stock's */
  market?: Market;
  /** EXEC-ASSET-DERIVATIVES: the coin's perpetual contract, when its figures are published; `spot`: its spot trades too */
  perpetual?: { contract: string; venue: string; spot: boolean };
  /** EXEC-IHSG-FLOW (user go 2026-11-03): the ticker is an index (ref/tickers type 'index'): its broker rows are the market
      aggregate, so lots and average prices are not one security's (data/inputs.ts 'single') */
  index?: true;
  /** what the live page cannot show yet (approved formulas pending); the fixture shows everything */
  hide: { brokerGauge: boolean; bandar: boolean };
  /** EXEC-IDX-REDIS-PILOT tahap 1 (1.5): the live candles of this chart (data/liveFeed.ts). `tf` the stream's timeframe
      (D for a daily, weekly or monthly chart), `offset` the exchange's offset from UTC (intraday keys), `storedLast` the
      newest stored candle key of the ticker (the hand-off rule: a live bar counts only after it), `daily` the daily rows the
      chart's candles are built from (stored, then live) on a daily, weekly or monthly chart, `bench` the ticker Statistics
      compares with (IHSG, or its own market's; null: none), `ihsg` and `asset` that one and an added asset on the candles
      again with their live bars. Absent without the live feed. */
  live?: { tf: string; offset: number; storedLast: string; bench: string | null; daily?: PriceRowLike[];
           ihsg: () => Promise<Point[]>; asset: (ticker: string) => Promise<AssetBar[]> };
  /** FUTURE_PLAN EDGE-ALGO-FLOW (lab build only): the EDGE algo parts of the ticker (app/algo) */
  algo?: AlgoRef;
}
export interface PriceRowLike { d: string; o: number; h: number; l: number; c: number; v: number | null }

/** ERRORS M821: what the page knows once the ticker's /bundle answered, before any file is read (main.ts tickerKnown): the
    ticker the person holds, whether it is a bond, its timeframes and the one the chart will show */
export interface Known {
  symbol: string;
  bond: boolean;
  /** EXEC-CRYPTO-PAGES T2: an instrument without broker data that is not a bond (an asset of the asset door), and what a
      person reads for it (its own symbol, from its manifest) */
  asset?: boolean; label?: string;
  timeframes: string[];
  tf: Timeframe;
}
