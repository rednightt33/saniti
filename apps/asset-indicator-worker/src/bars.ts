/* The candles of one timeframe: columns, times in UTC seconds, oldest first, closed candles only. A candle that never traded is
   missing, not filled. The keys are the Terminal's ('YYYY-MM-DDTHH:MM' by the coin's clock, UTC; a day 'YYYY-MM-DD'), so a formula
   that reads the calendar (an anchored average, another timeframe) reads it as on the chart. */
import { barKey } from '../../edge-bff/shared/price-rows.ts';

export const STEP = 300, HOUR = 3600, DAY = 86400;
/** the timeframes of a sheet, by the data's names; every one is published and summed live by asset-redis-worker */
export const TF_S: Readonly<Record<string, number>> = { '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1D': DAY };
export const TIMEFRAMES = Object.keys(TF_S);

export interface Bars { t: number[]; o: number[]; h: number[]; l: number[]; c: number[]; v: number[] }
export const COLS = ['t', 'o', 'h', 'l', 'c', 'v'] as const;
export const empty = (): Bars => ({ t: [], o: [], h: [], l: [], c: [], v: [] });
export const slice = (b: Bars, from: number, to = b.t.length): Bars => Object.fromEntries(COLS.map(k => [k, b[k].slice(from, to)])) as unknown as Bars;
export const keyOf = (t: number, tf: string): string => tf === '1D' ? new Date(t * 1000).toISOString().slice(0, 10) : barKey(t, 0);

/** the readings a value is compared with: 30 days of candles, at least 180 of them (a day or 4 hours give too few in a month) */
export const WINDOW_DAYS = 30, WINDOW_LEAST = 180;
export const windowOf = (tf: string): number => Math.max(WINDOW_LEAST, Math.round(WINDOW_DAYS * DAY / TF_S[tf]));
