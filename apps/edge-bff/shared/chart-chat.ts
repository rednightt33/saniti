/* EXEC UD1034: what the AI chat in the Terminal's right panel and the chart beside it say to one another. The chat is the AI Screener's own page (ai_screener/, `?chart=1`) in a frame of the Terminal; the Terminal puts its side of this on
   its window as `edgeChatHost` before the frame opens, and the page (same origin, the admin on the beta alone) calls it. The chat never moves the chart, its timeframe or its indicators by itself: `open` is called by a person's press alone
   (the user 2026-12-29: "Tidak boleh."). */

import type { DayMark } from './day-marks.ts';
/** the chart in front: chart 1, or the one chosen of several */
export interface ChatChart { /** its ticker */ t: string; name: string; /** the timeframe as the Screener names it: "daily", "1h", "weekly" ...; "5m" it does not have */ tf: string; /** and as the Terminal writes it: "1D" */ tfName: string; /** the last day of its candles, and how the last of them closed beside the one before, in % */ to: string; chg: number; /** an IDX share */ idx: boolean; /** a coin, or another instrument of the asset door: what it is called, whether its perpetual contract is published and its spot trades with it, and the clock of its candles ("UTC") */ coin?: { name: string; pair: string; contract: boolean; spot: boolean; clock: string; /** its newest candle still runs: the prices are those of now */ live: boolean; /** the version of its logo */ logo?: string }; /** which candles it holds: another text after every change of them, the newest one's price too */ stamp: string; /** the days picked on it (Alt+B) */ days?: { from: string; to: string }; /** the days marked on it (Alt+S), from the left (day-marks.ts) */ marks?: DayMark[] }
/** Something to draw. `id` names it in the answer it belongs to */
export type Shape = { id: string; tone: 'up' | 'down' | 'ink'; /** its name on the chart */ label: string; /** where it comes from: "peak of 3 Dec" */ note: string } & (
  | { kind: 'level'; v: number; /** a zone: the peaks and bottoms that lie close to it */ lo?: number; hi?: number; /** the candle it begins at, by its key */ at?: string; /** a line that begins at a candle, not at the left edge */ from?: string }
  | { kind: 'trend'; a: { at: string; v: number }; b: { at: string; v: number }; /** where the line stands on the newest candle */ now: number }
  | { kind: 'day'; /** the candle's key */ at: string; /** of days in a row, the last of them */ to?: string; /** its number, the oldest 1 */ n: number; /** its band stands on the prices and in the panes of these indicators alone; left out: in every pane */ panes?: readonly string[] }
  | { kind: 'point'; /** the candle of a figure, marked on its own line with `label`; `of`: the indicator whose pane it stands in, where that is shown; '' is the price itself */ at: string; of: string }
  | { kind: 'note'; /** a candle with what it did in a small card: `label` its first line, `note` its second */ at: string; n: number; /** how much it matters beside the others: where the room is short, the greater ones have their card */ size: number }
  | { kind: 'band'; /** a period in which somebody bought or sold, `label` how much */ from: string; to: string; n: number }
  | { kind: 'box'; /** a trade of the past: from the candle it was bought on to the one it ended on, at these prices; `label` what it made */ from: string; to: string; buy: number; sold: number; n: number; /** the prices it was to be sold at */ goal?: number; stop?: number }
  | { kind: 'span'; /** its first and last candle */ from: string; to: string; /** its number, the closest 1 */ n: number });
export interface Candles { dates: readonly string[]; o: ArrayLike<number>; h: ArrayLike<number>; l: ArrayLike<number>; c: ArrayLike<number>; v: ArrayLike<number | null> }
/** a coin's perpetual contract on the candles (terminal/src/data/derivativeRows.ts Figures): columns, one figure a candle */
export type ContractOn = Record<string, unknown>;
/** all the chart has, for the days on which something held (ai_screener/src/over-days.ts) */
export interface ChatData extends Candles { rows?: unknown; trade?: readonly unknown[]; index?: Candles; /** of a coin: its contract, null where it could not be read; whether the newest candle still runs */ contract?: ContractOn | null; running?: boolean }
/** a figure of a period as it is read: its average, and where it went: up, down or neither */
export interface Went { v: string; w: -1 | 0 | 1 }
export interface LikePeriod { from: string; to: string; /** what the price did in it, in %, and in so many candles after it; null: not that many yet */ chg: number; later: number | null; figs: Went[] }
/** the other times of the chart in front that were like some of its candles, by the indicators shown on it alone (shared/alike.ts) */
export interface Likeness { /** the candles looked for, and how many */ from: string; to: string; n: number; /** what is compared: the indicators shown, or the price and the volume where none is */ by: { id: string; name: string; color: string }[]; figs: Went[]; /** left out: hidden on the chart, or without a figure to compare */ hidden: string[]; bare: string[];
  near: LikePeriod[]; /** where none is near: the closest, and what parts it from the picked one */ next: (LikePeriod & { at: string; went: boolean }) | null; /** the candles looked through; `late`: the indicator that begins after the chart does */ since: string; until: string; late: string | null; after: number; /** its candles were picked by their time, not by their day */ times?: boolean }
/** what the person kept of an answer: drawings of their own, told of as one. `g`: which of them; `much`: "3 lines"; `day`: when it was kept */
export interface Kept { g: string; name: string; much: string; day: string; hidden: boolean }
export interface ChatHost {
  chart(): ChatChart | null;
  /** hears another ticker, timeframe, chart in front, another setting of an indicator, and days picked or let go */
  watch(fn: () => void): void;
  /** the days are picked on the chart, as Alt+B does */
  pick(): void;
  unpick(): void;
  /** a day marked with Alt+S, taken away by its name */
  unmark?(n: string): void;
  /** the pointer stands over a chart: Alt+S pressed in the chat marks the day under it */
  hovers?(): boolean;
  /** a stock in place of the one in front: by a press of the person alone */
  open(t: string): void;
  /** what these prices are on the chart in front: each a line or a zone, with where it comes from */
  levels(xs: readonly { id: string; label: string; v: number; tone: 'up' | 'down' }[]): Shape[];
  /** the line under the bottoms or over the peaks, as the price goes; null where there is none */
  trend(): Shape | null;
  /** the candles of these keys (a day: the candle that holds it), numbered; several in a row stand as one */
  marks(keys: readonly (string | { from: string; to: string })[]): Shape[];
  /** the first and the last candle it shows now, by their keys */
  view(): { from: string; to: string } | null;
  /** the times that were like these days (none: the newest ten candles), and what the price did in so many candles after; `ids`: of the indicators shown these alone. null: the chart has not enough */
  alike(days: { from: string; to: string } | null, after: number, ids?: readonly string[]): Likeness | null;
  /** the indicators shown on the chart in front, as the service is told of them */
  shown(): { id: string; params: Record<string, unknown>; name: string }[];
  /** the other charts beside the one in front, each with the indicators shown on it: for a list of stocks, where the one in front has the indicator not (EXEC UD1052) */
  others?(): { t: string; shown: { id: string; params: Record<string, unknown> }[] }[];
  /** these stand on the chart in front, in place of those before; [] takes them off */
  show(xs: readonly Shape[]): void;
  /** these become the person's own drawings, known as one by `as`; false where the plan holds none */
  keep(xs: readonly Shape[], as?: { g: string; name: string; much: string }): boolean;
  /** those kept before on the chart in front, the newest first; hidden or shown; taken away, which is asked first where an alert reads one of them */
  kept?(): Kept[];
  veil?(g: string, hidden: boolean): void;
  drop?(g: string): void;
  /** how many times the chat was opened: from its icon, or with the Terminal */
  opened?(): number;
  /** one of them stands out, or none; `go`: the chart moves to it */
  light(id: string | null, go?: boolean): void;
  /** `tf`: candles of another length ("4h", "daily"); of a coin longer ones alone, put together from its own; null where there are none */
  data(tf?: string): Promise<ChatData | null>;
  /** the version of every logo the chart knows, a coin's too */
  logos(): Record<string, string>;
  /** a price as the chart writes it */
  price(v: number): string;
  /** what the clock of the chart says now, "2026-12-30T01:08" */
  now(): string;
  /** a page of EDGE in place of the Terminal, by a press */
  go(route: string): void;
  /** a key the Terminal answers, pressed while the focus is in the chat */
  key(e: KeyboardEvent): void;
  fold(): void;
}
export const CHAT_HOST = 'edgeChatHost';
