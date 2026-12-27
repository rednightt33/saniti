/* UD615 B, ERRORS M1110: the words beside a return that counts the stock's own trading days (shared/own-days.ts), one text for the
   Overview, the Leaderboard and the Watchlist. */
import { describe, expect, it } from 'vitest';
import { ownDays, ownDaysTip, ownPeriodIn } from '../../shared/own-days.ts';
import { W } from '../../leaderboard/src/words.ts';

describe('a stored return says what its days are', () => {
  it('names the days of 5D, 1M and 3M, and nothing for a period that counts the market\'s', () => {
    expect(ownDays('5D')).toBe('own last 5 trading days'); expect(ownDays('1M')).toBe('own last 20 trading days'); expect(ownDays('3M')).toContain('60');
    for (const p of ['1D', 'C', '1Y', 'YTD', '']) { expect(ownDays(p), p).toBe(''); expect(ownDaysTip(p), p).toBe('') }
    expect(ownDaysTip('1M')).toMatch(/^1M counts the last 20 days the stock itself traded: .*suspended/);
  });
  it('the Leaderboard\'s return column explains 5D and 1M and leaves 1D plain', () => {
    expect(W.table.r('1M')).toMatch(/^Return 1M counts the last 20 days/); expect(W.table.r('1D')).toBe('Return 1D');
  });
  it('every stored figure over the stock\'s own days is known by its name (M1476); a day\'s figure or a rank\'s base is not', () => {
    const P = (n: string) => ownPeriodIn(n);
    expect(['Return 5D', 'Foreign net 5D', 'Foreign net 20D', 'Foreign net 5D rank', 'Volume vs 20D average', 'Volatility 20D', 'From 60D high'].map(P)).toEqual(['5D', '5D', '20D', '5D', '20D', '20D', '60D']);
    expect(['Foreign net 1D', 'RSI 14', 'Price vs EMA 200', 'Return 1D', ''].map(P)).toEqual(['', '', '', '', '']);
    expect(ownDaysTip('20D')).toMatch(/^20D counts the last 20 days the stock itself traded/);
  });
});
