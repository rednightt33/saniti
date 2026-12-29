/* EXEC UD1034: what the AI chat in the Terminal's right panel and the chart beside it say to one another. The chat is the AI Screener's own page (ai_screener/, `?chart=1`) in a frame of the Terminal; the Terminal puts its side of this on
   its window as `edgeChatHost` before the frame opens, and the page (same origin, the admin on the beta alone) calls it. The chat never moves the chart, its timeframe or its indicators by itself: `open` is called by a person's press alone
   (the user 2026-12-29: "Tidak boleh."). */

/** the chart in front: chart 1, or the one chosen of several */
export interface ChatChart { /** its ticker */ t: string; name: string; /** the timeframe as the Screener names it: "daily", "1h", "weekly" ...; "5m" it does not have */ tf: string; /** and as the Terminal writes it: "1D" */ tfName: string; /** the last day of its candles, and how the last of them closed beside the one before, in % */ to: string; chg: number; /** an IDX share: what the chat is about today */ idx: boolean; /** the days picked on it (Alt+B) */ days?: { from: string; to: string } }
/** Something to draw. `id` names it in the answer it belongs to */
export type Shape = { id: string; tone: 'up' | 'down' | 'ink'; /** its name on the chart */ label: string; /** where it comes from: "peak of 3 Dec" */ note: string } & (
  | { kind: 'level'; v: number; /** a zone: the peaks and bottoms that lie close to it */ lo?: number; hi?: number; /** the candle it begins at, by its key */ at?: string }
  | { kind: 'trend'; a: { at: string; v: number }; b: { at: string; v: number }; /** where the line stands on the newest candle */ now: number }
  | { kind: 'day'; /** the candle's key */ at: string; /** its number, the oldest 1 */ n: number });
export interface Candles { dates: readonly string[]; o: ArrayLike<number>; h: ArrayLike<number>; l: ArrayLike<number>; c: ArrayLike<number>; v: ArrayLike<number | null> }
/** all the chart has, for the days on which something held (ai_screener/src/over-days.ts) */
export interface ChatData extends Candles { rows?: unknown; trade?: readonly unknown[]; index?: Candles }
export interface ChatHost {
  chart(): ChatChart | null;
  /** hears another ticker, timeframe, chart in front, and days picked or let go */
  watch(fn: () => void): void;
  /** the days are picked on the chart, as Alt+B does */
  pick(): void;
  unpick(): void;
  /** a stock in place of the one in front: by a press of the person alone */
  open(t: string): void;
  /** what these prices are on the chart in front: each a line or a zone, with where it comes from */
  levels(xs: readonly { id: string; label: string; v: number; tone: 'up' | 'down' }[]): Shape[];
  /** the line under the bottoms or over the peaks, as the price goes; null where there is none */
  trend(): Shape | null;
  /** the candles of these keys (a day: the candle that holds it), numbered */
  marks(keys: readonly string[]): Shape[];
  /** these stand on the chart in front, in place of those before; [] takes them off */
  show(xs: readonly Shape[]): void;
  /** these become the person's own drawings; false where the plan holds none */
  keep(xs: readonly Shape[]): boolean;
  /** one of them stands out, or none; `go`: the chart moves to it */
  light(id: string | null, go?: boolean): void;
  data(): Promise<ChatData | null>;
  /** a page of EDGE in place of the Terminal, by a press */
  go(route: string): void;
  /** a key the Terminal answers, pressed while the focus is in the chat */
  key(e: KeyboardEvent): void;
  fold(): void;
}
export const CHAT_HOST = 'edgeChatHost';
