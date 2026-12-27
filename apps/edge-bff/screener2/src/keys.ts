/* The name of a series, the same in series.json (the generator), the table and a request: indicator, filter and the
   numbers of the settings chosen, in the catalog's order; a second length, a choice, a broker behind it.
   "FL11.n1:3:1:0@YP" = Net Flow / Turnover, value, One broker, 5 days, Regular, broker YP. */
export interface Catalog { timeframes: string[]; indicators: Ind[]; missing: [string, string][] }
export interface Opt { t: string; s: Record<string, unknown>; b?: 1; u?: string }
export interface Filter { k: string; kind: 'number' | 'line' | 'signal'; l: string; u?: string; ch?: boolean; x?: boolean; a?: string; b?: string; two?: 1; st?: 1; pick?: { v: string; t: string }[]; past?: Past; /** the settings the Terminal starts with, where they are others than the default ones here: a comparison with its own past starts with them */ start?: Record<string, number> }
export interface Ind { id: string; n: string; h: string; g: string; sub: string; desc: string; p: { k: string; l: string; d: number; o: Opt[] }[]; f: Filter[]; beta?: 1; now?: 1 }
/** The unit of a filter's figure. A setting may change it ("Top 3, in %" or in rupiah), but only of the figure the indicator is
    about, its first filter: "how many brokers" stays a number of brokers. */
export const unitOf = (i: { p: Ind['p']; f: { k: string }[] }, f: { k: string; u?: string }, p: Record<string, number>): string => (f.k === i.f[0].k ? i.p.map(q => q.o[p[q.k]].u).find(Boolean) : undefined) ?? f.u ?? '';
/** the most days a person may ask back ("within N days") */
export const WITHIN = 20;
/** A figure against the stock's own past (UD948), as the Terminal's Reference line has it: standard deviations from its average, its place among its days, above or under its average. Of each: the number it starts with and of how
    many days; the days before today are what a deviation is measured by, a place and an average count today */
export type PastKind = 'sd' | 'pct' | 'avg'; export type Past = Partial<Record<PastKind, [number | null, number]>>;
/** the most days back such a comparison may have held ("in the last N days"): as many are kept */
export const PAST_WHEN = 10;
export const pastKey = (key: string, k: PastKind): string => `${key}!${k}`;
/** stands before the name of a class of brokers in a series' list of brokers; calc.ts puts the class's brokers there */
export const CLASS = 'class:';
/** stands for "this broker" in series.json; calc.ts gives the broker it computes this name */
export const BROKER = 'YP';
export const seriesKey = (i: Pick<Ind, 'id' | 'p'>, c: { f: string; p: Record<string, number>; two?: number; pick?: string }): string =>
  `${i.id}.${c.f}${i.p.map(q => ':' + c.p[q.k]).join('')}${c.two === undefined ? '' : '~' + c.two}${c.pick ? '=' + c.pick : ''}`;
/** the broker of the figures a broker has in a stock it did not trade in the window: often 0, not "no figure" */
export const NOBODY = '';
export const brokerKey = (key: string, broker: string): string => `${key}@${broker}`;
/** A condition reads the day's candles or those of a shorter timeframe (catalog.json `timeframes`, the day first). A figure of a
    shorter one carries it behind its name: "I02.n1:5^15m" = the distance to the EMA 50 of the 15-minute candles. */
export const DAY = 'daily';
export const atTf = (key: string, tf: string): string => tf === DAY ? key : `${key}^${tf}`;
/** what is published of a shorter timeframe: its newest day, its candles a year and the most kept of a stock */
export interface FrameInfo { through: string; per_year: number; window: number }
const PERIODS: Record<string, number> = { Week: 52, Month: 12, Quarter: 4, Year: 1 };
/** a setting that counts from the start of a week, month, quarter or year needs all of its candles: a period longer than the
    candles kept is not calculated on that timeframe, and not offered (a year of 15-minute candles is 5,647, kept are 1,500) */
export const fits = (settings: Record<string, unknown> | undefined, f: FrameInfo | null | undefined): boolean => { const n = PERIODS[String(settings?.anchor)]; return !f || !n || f.per_year / n <= f.window };
