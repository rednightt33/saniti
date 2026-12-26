/* CP241: the candles of the rows in view, read before a click (src/ahead.ts): asked together and once each, held for a click, and the
   chart's own road where they are missing, start after the pattern, or cannot be read. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { packCandles } from '../../shared/candle-pack.ts';
import { ASK_MOST, GATHER_MS, KEEP, makeAhead } from '../src/ahead.ts';
import type { Profile, Row, Tf } from '../src/types.ts';

const T = Array.from({ length: 80 }, (_, i) => new Date(Date.UTC(2026, 0, 2) + i * 864e5).toISOString().slice(0, 10)), P = T.map((_, i) => 1000 + i);
const pack = packCandles(T, P, P.map(x => x + 5), P.map(x => x - 5), P)!;
const row = (ticker: string, tf: Tf = '1D') => ({ ticker, tf }) as Row;
const fake = (give: (tf: Tf, tickers: string[]) => Record<string, any> | Error) => {
  const asked: [string, Partial<Record<Tf, string[]>>][] = [];
  return { asked, candles: async (prof: Profile, by: Partial<Record<Tf, string[]>>) => { asked.push([prof, by]); const out: any = {}; for (const [tf, ts] of Object.entries(by)) { const x = give(tf as Tf, ts as string[]); if (x instanceof Error) throw x; out[tf] = x } return { versions: { '1D': 'v1' }, candles: out } } };
};
beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis) });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() });

describe('makeAhead', () => {
  it('asks the rows drawn together, whatever their timeframes, each stock once', async () => {
    const api = fake((_, ts) => Object.fromEntries(ts.map(t => [t, pack]))), a = makeAhead(api); a.reset('loose');
    a.want([row('AAAA'), row('BBBB', '4h')]); a.want([row('AAAA'), row('CCCC')]);
    expect(api.asked).toEqual([]); await vi.advanceTimersByTimeAsync(GATHER_MS);
    expect(api.asked).toEqual([['loose', { '1D': ['AAAA', 'CCCC'], '4h': ['BBBB'] }]]);
    a.want([row('AAAA'), row('CCCC')]); await vi.advanceTimersByTimeAsync(GATHER_MS); expect(api.asked.length).toBe(1);
    const b = a.get(row('AAAA'), T[10]); expect(b).not.toBeInstanceOf(Promise); expect((b as any).t).toEqual(T); expect((b as any).c).toEqual(P); expect((b as any).tf).toBe('1D');
  });
  it('splits a long list into requests of ASK_MOST stocks', async () => {
    const api = fake(() => ({})), a = makeAhead(api); a.reset('strict'); a.want(Array.from({ length: ASK_MOST + 7 }, (_, i) => row(`T${i}`))); await vi.advanceTimersByTimeAsync(GATHER_MS);
    expect(api.asked.map(x => x[1]['1D']!.length)).toEqual([ASK_MOST, 7]);
  });
  it('candles of another scan than the one shown are left out: the chart takes its own road', async () => {
    const api = fake((_, ts) => Object.fromEntries(ts.map(t => [t, pack]))), a = makeAhead(api);
    a.reset('strict', { '1D': 'v2' }); expect(await a.get(row('AAAA'), null)).toBe(null); a.reset('strict', { '1D': 'v1' }); expect(await a.get(row('AAAA'), null)).not.toBe(null);
  });
  it('holds at most KEEP packs, the least recently used leave first', async () => {
    const api = fake((_, ts) => Object.fromEntries(ts.map(t => [t, pack]))), a = makeAhead(api); a.reset('strict'); a.want(Array.from({ length: KEEP }, (_, i) => row(`T${i}`))); await vi.advanceTimersByTimeAsync(GATHER_MS);
    const n = api.asked.length; void a.get(row('T0'), null); a.want([row('NEW')]); await vi.advanceTimersByTimeAsync(GATHER_MS); expect(api.asked.length).toBe(n + 1);
    expect(a.get(row('T0'), null)).not.toBeInstanceOf(Promise); expect(a.get(row('T1'), null)).toBeInstanceOf(Promise);
  });
  it('a click before they came waits for the request under way, and asks at once when there is none', async () => {
    const api = fake((_, ts) => Object.fromEntries(ts.map(t => [t, pack]))), a = makeAhead(api); a.reset('strict');
    const b = a.get(row('AAAA'), null); expect(b).toBeInstanceOf(Promise); expect(api.asked.length).toBe(1); expect(((await b) as any).t.length).toBe(80);
  });
  it('the chart\'s own road: no candles kept, candles that start after the pattern, a broken pack', async () => {
    const api = fake(() => ({ LATE: pack, BAD: { ...pack, o: [1] } })), a = makeAhead(api); a.reset('strict'); a.want([row('NONE'), row('LATE'), row('BAD')]); await vi.advanceTimersByTimeAsync(GATHER_MS);
    expect(a.get(row('NONE'), T[5])).toBe(null); expect(a.get(row('LATE'), '2025-12-30')).toBe(null); expect(a.get(row('LATE'), T[0])).not.toBe(null); expect(a.get(row('BAD'), T[5])).toBe(null);
  });
  it('a failed read is forgotten (asked again later); another result starts anew', async () => {
    let bad = true; const api = fake((_, ts) => (bad ? new Error('down') : Object.fromEntries(ts.map(t => [t, pack])))), a = makeAhead(api); a.reset('strict');
    expect(await a.get(row('AAAA'), null)).toBe(null); bad = false; expect(((await a.get(row('AAAA'), null)) as any).t.length).toBe(80);
    a.reset('loose'); void a.get(row('AAAA'), null); expect(api.asked.at(-1)).toEqual(['loose', { '1D': ['AAAA'] }]); expect(api.asked.length).toBe(3);
  });
});
