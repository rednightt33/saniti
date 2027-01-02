/* A condition reads the day's candles or a shorter timeframe's (the user 2026-12-26: "setiap indikator itu bisa dipilih
   spesifik dia mau pakai time frame yang mana"). On a shorter one every "day" of the catalog's words is one candle. */
import { DAY } from './keys.ts';
import type { Opt } from './api.ts';
export const TF: Record<string, string> = { [DAY]: 'Daily', '4h': '4 hours', '1h': '1 hour', '15m': '15 minutes', '5m': '5 minutes' };
/** a name inside a sentence: "sector gain vs IHSG", and "RSI" as it is */
export const low = (t: string): string => /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
export const step = (tf: string) => tf === DAY ? 'day' : 'candle';
/** the catalog's words, on a timeframe */
export const inTf = (t: string, tf: string): string => tf === DAY ? t : t.replace(/\bToday's\b/g, "The last candle's").replace(/\btoday's\b/g, "the last candle's").replace(/\bDaily move\b/g, 'Candle move').replace(/\bdaily move\b/g, 'move of a candle').replace(/(\d+)-day\b/g, '$1-candle').replace(/\btrading days\b/g, 'candles').replace(/\bdays\b/g, 'candles').replace(/\bDays\b/g, 'Candles').replace(/\bday\b/g, 'candle').replace(/\btoday\b/g, 'the last candle');
/** a choice's name: "3 months" of daily candles is 63 of them, and 63 of the shorter ones ask the same of those */
export const optT = (o: Opt, tf: string): string => { const n = tf !== DAY && /month|week|year/i.test(o.t) ? Object.values(o.s ?? {}).find(x => typeof x === 'number') : undefined; return n ? `${n} candles` : inTf(o.t, tf) };
