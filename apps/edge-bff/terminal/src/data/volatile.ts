/* UD664: EDGE Volatile's bars as the site gives them to the indicator's holders (edge-bff app/volatile.py): the market's shares,
   the same on every stock, and one stock's levels. Kept while the page is open, the market's asked again after KEEP_MS. */
import { LayoutApiError, savedClient } from './layoutsApi';

export interface VolatileMarket { through: string; d: string[]; up: (number | null)[]; dn: (number | null)[] }
export interface VolatileStock { ticker: string; through: string; from: string; d: string[]; v: number[] }
/** 'missing': the stock is not measured (not an IDX stock, too new); 'locked': the account does not hold the indicator */
export type Refused = 'missing' | 'locked' | 'failed';
export const refusedAs = (e: unknown): Refused => { const s = e instanceof LayoutApiError ? e.status : 0; return s === 404 || s === 400 ? 'missing' : s === 401 || s === 403 ? 'locked' : 'failed' };

const call = savedClient('/api/v1/volatile', 'indicator'), KEEP_MS = 10 * 60_000;
const kept = new Map<string, { at: number; answer: Promise<any> }>();
function ask<T>(path: string): Promise<T> {
  const k = kept.get(path); if (k && Date.now() - k.at < KEEP_MS) return k.answer;
  const answer = call<T>('GET', path), mine = { at:Date.now(), answer };
  kept.set(path, mine); answer.catch(() => { if (kept.get(path) === mine) kept.delete(path) });
  while (kept.size > 40) kept.delete(kept.keys().next().value!);
  return answer;
}
export const volatileMarket = () => ask<VolatileMarket>('/market');
export const volatileStock = (ticker: string) => ask<VolatileStock>(`/stock/${encodeURIComponent(ticker)}`);
