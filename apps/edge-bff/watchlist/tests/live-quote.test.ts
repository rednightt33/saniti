// EXEC-TERMINAL-ALERTS A7 (UD327 A, UD334 B): the one rule the Terminal's Watchlist panel and the Watchlist page use to
// show a list's live quotes over the published closes (shared/live-quote.ts, WATCHLIST_FORMULAS.md section 3).
import { describe, expect, it } from 'vitest';
import { quoteFigures, quoteWords, type LiveQuote } from '../../shared/live-quote.ts';

const q = (over: Partial<LiveQuote> = {}): LiveQuote => ({ t: 'BBCA', day: '2026-12-17', c: 5550, st: 'live',
  prev_day: '2026-12-16', prev_c: null, at_ms: Date.UTC(2026, 11, 17, 7, 35), delay_s: 600, ...over });

describe('a quote over the published close', () => {
  it('is shown only when its day is after the published date', () => {
    expect(quoteFigures(q(), { last: 5500, through: '2026-12-16' })?.last).toBe(5550);
    expect(quoteFigures(q({ day: '2026-12-16' }), { last: 5500, through: '2026-12-16' })).toBeNull();   // the close is final
    expect(quoteFigures(undefined, { last: 5500, through: '2026-12-16' })).toBeNull();
  });
  it("measures the change from the session before the quote's day: Redis's close first, else the published one of that date", () => {
    const fromPub = quoteFigures(q(), { last: 5500, through: '2026-12-16' })!;
    expect(fromPub.chg).toBe(50); expect(fromPub.pct).toBeCloseTo(0.9091, 4);
    const fromRedis = quoteFigures(q({ prev_c: 5525 }), { last: 5500, through: '2026-12-16' })!;
    expect(fromRedis.chg).toBe(25);
  });
  it('shows no change across two sessions when the published file is older than the session before', () => {
    const f = quoteFigures(q({ prev_day: '2026-12-16' }), { last: 5400, through: '2026-12-15' })!;
    expect(f.last).toBe(5550); expect(f.chg).toBeNull(); expect(f.pct).toBeNull();
  });
  it('without a published file, takes the close Redis holds or none', () => {
    expect(quoteFigures(q({ prev_c: 5500 }), { last: null, through: '' })!.chg).toBe(50);
    expect(quoteFigures(q(), { last: null, through: '' })!.chg).toBeNull();
  });
});

describe('the words of the shown quotes', () => {
  it("say the delay as the Terminal's badge does, with the newest update on the exchange's clock", () => {
    const a = quoteFigures(q(), { last: 5500, through: '2026-12-16' })!;
    const b = quoteFigures(q({ t: 'BBRI', at_ms: Date.UTC(2026, 11, 17, 7, 30) }), { last: 4000, through: '2026-12-16' })!;
    expect(quoteWords([a, b])).toBe('Delayed 10 min · updated 14:35 WIB');
    expect(quoteWords([{ ...a, delay_s: null }])).toBe('Live · updated 14:35 WIB');
    expect(quoteWords([])).toBe('');
  });
});
