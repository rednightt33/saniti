/* EXEC-INDICATOR-BOARD stage 3: what the tab's page and its worker say to each other. The worker (worker.ts) holds the coins and computes; the page draws and has the session. */
import type { Series } from '../../../terminal/src/app/lab/board/cell.ts';
import type { Asset, Said } from '../../../terminal/src/app/lab/board/door.ts';
import type { Link } from '../../../terminal/src/app/lab/board/feed.ts';
import type { Column } from './model.ts';

export type Extreme = { ago: number; side: 1 | -1 } | null;
export type List = 'ev' | 'map';
/** what the page shows: the worker answers this and nothing more */
export interface Want { /** a picture says which of these it answers */ id: number; tickers: string[]; columns: Column[]; pick: { ticker: string; u: string } | null; /** the chart's candles, where another timeframe than the column's was chosen */ tf: string | null; list: List; /** a cell writes the running figure, not the one that was farthest out */ now: boolean }

/** `no`: not shown for this ticker; `wait`: its files are on their way; `lost`: they could not be read */
/** the candle a figure was farthest out of its band on, of those that still count; `deep`: how strongly that is coloured, 0 to 5, null: it cannot be said how far */
export type Far = { ago: number; side: 1 | -1; deep: number | null } | null;
export interface Cell { s: 'ok' | 'no' | 'wait' | 'lost'; /** the figure in the column's form: where it was farthest out, else the running one */ text: string; /** as it stood at the last close */ last: string; /** when it was last extreme */ x: Extreme; far: Far; /** what the column is sorted by */ v: number | null; /** how unusual among its last 300, 0 to 1 */ r: number | null; /** of the end of the files: the live figures are not here yet, so it is no extreme of now */ old: boolean }
export interface About { name: string; decimals: number | null; /** has futures and spot figures; null: not known yet */ contract: boolean | null; price: number | null; change: number | null; /** the live candles, and its contract's rows, have come after the files */ live: boolean; /** when its newest 5 minutes of prices and of futures figures opened (s), 0: not known, or it has none */ at: number; rows: number; /** its files end before the live candles begin */ hole: boolean }
/** a candle a column became extreme on */
export interface Found { ticker: string; u: string; ago: number; side: 1 | -1; /** when it opened */ at: number; /** what the price did since, in % */ since: number | null; text: string }
export interface HourRow { ticker: string; side: (0 | 1 | -1)[]; /** extreme candles in the hour */ n: number[]; /** of its files: nothing is known of its hours until they are read */ state: 'loading' | 'ready' | 'failed' }
export interface HourMap { u: string; /** when the first of the 24 hours began */ from: number; rows: HourRow[] }
export interface Detail { /** as Cell.old */ old: boolean; now: string; last: string; /** the parts of its last 300 candles it is above and below, 0 to 1 */ place: { above: number; below: number } | null; x: Extreme; /** where it was farthest out: when, its figure and how many times its limit */ far: { ago: number; text: string; times: string } | null; /** the column's own limit, then each condition beside it */ met: boolean[] }
/** one indicator of the chart: the picked column, then the conditions beside it. `t`: when its own candles opened, where they are not the chart's */
export interface Part { c: Column; s: Series | null; t: number[] | null }
export interface Drawn { ticker: string; u: string; tf: string; decimals: number | null; t: number[]; O: number[]; H: number[]; L: number[]; C: number[]; /** where the column's rule held */ lit: Int8Array; parts: Part[] }
export interface Frame { of: number; about: Record<string, About>; /** `${column}|${ticker}` */ cells: Record<string, Cell>; /** null: not asked for */ events: Found[] | null; map: HourMap | null; /** columns whose figures are not here yet, and those that could not be read, of all that are shown */ wait: number; lost: number; detail: Detail | null; /** undefined: as it was sent last */ drawn?: Drawn | null; /** the newest price candle's open of all */ priced: number; link: Link }

export type ToWorker = { want: Want } | { seen: boolean } | { said: number; answer: Said } | { assets: true };
export type FromWorker = { frame: Frame } | { ask: number; path: string; body?: unknown } | { assets: Asset[] | null };
