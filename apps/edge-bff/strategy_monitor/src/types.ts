/* What edge-bff answers (app/strategy.py; apps/strategy-worker README.md "Routes"). Times are UTC seconds; every word of a condition
   and every figure is the engine's. */
import type { LinkCode, TelegramState } from '../../shared/telegram-link.ts';
export type Nn = number | null;
export type Side = 'long' | 'short';
export interface CondRow { n: number; name: string; rule: string; met: boolean; turn: boolean; near: number; now: string; needs: string; val: string; short: string; at: Nn;
  /** the indicator it reads, what it waits for there, on which candles; whether it holds now by itself (all absent from an engine before 2026-12-28) */ ind?: string; ind_s?: string; ind_a?: string; /** its whole name in the Terminal's list, where `ind` is shorter */ ind_f?: string; ev?: string; tf?: string; holds?: boolean;
  /** no trigger: it must hold on the signal's own candle */ active?: true; /** one of several that must hold together on one earlier candle: the words over them in the list */ grp?: string; /** which step before the signal's own it is of: two steps may have the same words */ step?: number; /** a trigger that stood at the candle before already: it has to begin anew before the setup signals (UD1170) */ passed?: true; part?: { done: number; of: number; next: number } }
export interface Plan { price: number; stop: number; dist_pct: number; target: Nn; emergency: Nn; too_far: boolean; size_usd?: number; risk_usd?: number }
/** whose strategy a setup is: the AI trader, the name it gave it, and the version that stands on the table */
export interface AiOf { trader: string; key: string; version: number }
/** a strategy of the owner's own research: its version, and what is written beside it (UD1170) */
export interface OwnOf { version: number; remark: string | null }
/** all: [trades, won %, average win %, average loss %, a trade %, its 95% interval from, to, profit factor] on past candles, after costs */
export interface Counted { since: Nn; all: [number, Nn, Nn, Nn, Nn, Nn, Nn, Nn] }
/** a strategy of an AI trader as it can be put on the table; `on`: the coins it stands there on, null: it does not. A coin without `all` is not counted yet. tier: 95 its whole 95% interval is above 0, 80 it meets the owner's figures for a launch, 0 neither, -1 too few trades */
export interface Offer { setup: string; trader: string; name: string; version: number; newest: Nn; side: Side; timeframe: string; hours: number; stop_atr: number; target_atr: number; title: string; on: string[] | null; risk_pct: number; mode: 'paper' | 'signals'; coins: OfferCoin[] }
export interface OfferCoin { ticker: string; since?: Nn; all: Counted['all'] | null; tier?: 95 | 80 | 0 | -1 }
export interface Added { trader: string; name: string; version: number; coins: string[]; title: string; risk_pct: number; mode: 'paper' | 'signals' }
export interface Row { ticker: string; setup: string; name: string; side: Side; order: 'sequence' | 'together'; stage: number; score: number; signal: boolean; left_s: Nn; conditions: CondRow[]; scores: { t: number; v: number }[]; plan: Plan | null;
  /** of a row that signals: why paper did not take it, null: it did; missing: not written yet */ skipped_for?: Skip | null; /** of a row that signals: when it goes in, by the candle of its own engine */ enters_t?: number; /** its switch: a signal opens a trade (UD1005) */ trade?: boolean; /** the trigger that has passed gave its signal */ given?: true; /** of an AI trader's strategy: whose, and which version; the timeframe it is judged on; how long a trade is held */ ai?: AiOf; own?: OwnOf; tf?: string; hours?: number; /** what EDGE counted of its rule on this coin, when it was put on the table */ past?: Counted | null }
export interface Forming { t: number; o: number; h: number; l: number; c: number }
export interface Ticker { ticker: string; symbol: string; name: string; pair: string; venue: string; decimals: number | null; candle_t: Nn; price: Nn; forming: Forming | null; live: boolean; stopped: boolean; error: string | null }
export interface Mark { n: number; t: number; pane: Nn; v: number; below?: boolean }
export interface Facts { from: Nn; to: Nn; marks: Mark[]; segs: { n: number; a: number; b: number; v: number }[]; met: { name: string; t: number }[]; /** what was active on the signal's candle, by name */ active?: string[] }
export type Skip = 'signals_only' | 'stop_too_far' | 'already_open' | 'max_open' | 'day_loss' | 'paused' | 'late' | 'not_watched' | 'coin_held' | 'taken_back' | 'no_price';
export type End = 'target' | 'stop' | 'time' | 'emergency';
export interface Trade { id: number; ticker: string; setup: string; version: number; side: Side; close: number; dist_pct: number; facts: Facts; status: 'entering' | 'open' | 'closed' | 'skipped'; skipped_for: Skip | null; signal_t: number; /** when it goes in at the earliest */ due?: number; gone: boolean;
  entry_t: Nn; entry: Nn; stop: Nn; target: Nn; emergency: Nn; until: Nn; size_usd: Nn; risk_usd: Nn; leverage: Nn; exit: Nn; ended_t: Nn; ended_by: End | null; result_pct: Nn; result_r: Nn; result_usd: Nn; price?: number; /** of a strategy of an AI trader: its name, on the table or not; and the digits its prices are written with where no engine tells the coin's */ name?: string | null; decimals?: number; /** the candle whose close a stop waits for; touch: it ends the trade at its price */ close_tf?: string | null }
export interface Record_ { trades: number; win_rate: Nn; avg_win: Nn; avg_loss: Nn; expectancy: Nn; profit_factor: Nn }
export interface Setup { id: string; name: string; side: Side; overshoot: number; /** seconds from the close of a signal to its entry; 0: at the next open */ enters_after?: number; /** what of the fees stands in its 1R, in percent */ fees?: number; /** the coins its AI puts more or less risk on than on the others, times the setting */ risks?: Record<string, number>; backtest: Record_ | null; ai?: AiOf; own?: OwnOf }
export interface Settings { setups: Record<string, { mode: 'signals' | 'paper'; risk_pct: number; max_leverage: number }>; balance: number; max_open: number; day_loss_pct: number; telegram: { signal: boolean; closed: boolean; stopped: boolean } }
/** the chat the engine's messages go to, and the name of the bot that writes in it */
export interface Telegram extends TelegramState { bot: string | null }
export interface State { tickers: Ticker[]; /** the setups whose engine stands still on a coin another one goes on reading */ behind?: string[]; reachable: boolean; /** whose engine gives no answer right now */ silent?: string[]; /** rows an engine cannot judge for more than five minutes: "Pantulan funding on ETH" */ unread?: string[]; /** messages of the last day that never reached the chat */ telegram_missed?: number; /** the coins whose contract a row reads and whose figures stopped coming, and the close the newest are of */ futures_late?: { coins: string[]; since: number } | null; rows: Row[]; running: Trade[]; setups: Setup[]; totals: { result_usd: number; size_usd: number; risk_usd: number; open: number; closed_today: number; balance: number };
  settings: Settings; /** whether the messages reach somebody; `off`: this server has no bot */ telegram: 'off' | 'none' | 'blocked' | 'linked'; paused: boolean; /** which direction may open new trades; both closed: paused */ sides: Sides; revision: number; over: string; fee_pct: number; /** strategies of the AI traders can be put on the table here */ adds?: boolean }
export type Sides = Record<Side, boolean>;
/** a switch turned: what the server keeps now */
export interface Switched { settings: Settings; paused: boolean; sides: Sides; revision: number }
export interface Past { trades: Trade[]; record: Record<string, Record_> }
export interface BarsAnswer { ticker: string; decimals: number; t0: number; step: number; n: number; skip: [number, number][]; o: number[]; h: number[]; l: number[]; c: number[] }
export interface PaneAnswer { n: number; /** of a condition that must be active: the list gives it a dot, no number; `on`: it holds at the last candle */ active?: true; on?: boolean; name: string; /** the indicator, as the table names it (absent from an engine before UD993) */ short?: string; kind: 'dots' | 'line'; tf_s: number; now: string; decimals: number; below: boolean; ref: Nn; t: number[]; v: Nn[]; band: Nn[] | null; hot: (0 | 1)[] | null; met: [number, number][] }
/** `side` null and no pane: the setup of an old trade, watched no longer */
export interface ChartAnswer { ticker: string; setup: string; side: Side | null; candle_t: number; from_t: number; panes: PaneAnswer[]; lines: { name: string; tf_s: number; t: number[]; v: Nn[] }[]; levels: { n: number; active?: true; v: number; word: string }[]; facts: Facts }
export interface Api { state(): Promise<State>; past(): Promise<Past>; bars(ticker: string, trade: number | null): Promise<BarsAnswer>; chart(ticker: string, setup: string, trade: number | null): Promise<ChartAnswer>;
  save(settings: Settings, revision: number): Promise<{ settings: Settings; revision: number }>; pause(side: Side, paused: boolean): Promise<Switched>; trade(ticker: string, setup: string, on: boolean): Promise<Switched>; terminal(ticker: string): void;
  /** any route of this origin, its answer as it came; status 0: none came */ ask(path: string, body?: unknown): Promise<{ ok: boolean; status: number; text: string }>;
  offer(trader: string, name: string): Promise<Offer>; count(trader: string, name: string, ticker: string): Promise<OfferCoin>; add(o: Added): Promise<{ setup: string }>; takeOff(setup: string): Promise<{ setup: string }>;
  telegram(): Promise<Telegram>; telegramLink(): Promise<LinkCode>; telegramTest(): Promise<unknown>; telegramOff(): Promise<Telegram> }
