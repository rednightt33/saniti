// EXEC-TERMINAL-ALERTS A7 (UD327 A, UD334 B): the one rule the Terminal's Watchlist panel and the Watchlist page use to
// show a list's live quotes over the published closes (shared/live-quote.ts, WATCHLIST_FORMULAS.md section 3).
import { describe, expect, it, vi } from 'vitest';
import { pollQuotes, quoteFigures, quoteWords, type LiveQuote } from '../../shared/live-quote.ts';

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

/* ERRORS R-04 (the 21-item check of 2026-12-17): a failed answer, or the route saying the live prices are off, leaves no old
   live figure on the screen: the page gets an empty set and goes back to the published closes */
describe('the poll when the live prices fail', () => {
  it('keeps young figures through one failed answer (R2-05), drops them after a second and after live: false', async () => {
    const ok = { ok: true, status: 200, json: async () => ({ live: true, quotes: [{ t: 'AAAQ', day: '2026-12-17', c: 10 }] }) };
    const bad = { ok: false, status: 503, json: async () => ({}) };
    const answers = [ok, bad, bad, ok, { ok: true, status: 200, json: async () => ({ live: false, quotes: [] }) }];
    const got: number[] = [], real = globalThis.fetch, doc = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
    vi.useFakeTimers();
    globalThis.fetch = (async () => answers.shift()) as unknown as typeof fetch;
    try {
      const stop = pollQuotes(['AAAQ'], m => { got.push(m.size) });
      await vi.advanceTimersByTimeAsync(10);          // ok: 1
      await vi.advanceTimersByTimeAsync(31_000);      // 503 30 s after: kept (no call)
      await vi.advanceTimersByTimeAsync(61_000);      // 503 again, 90 s after the last answer: dropped (0)
      await vi.advanceTimersByTimeAsync(61_000);      // ok again: 1
      await vi.advanceTimersByTimeAsync(31_000);      // live: false: dropped at once (0)
      stop();
      expect(got).toEqual([1, 0, 1, 0]);
    } finally { globalThis.fetch = real; vi.useRealTimers(); (globalThis as { document?: unknown }).document = doc }
  });
});
