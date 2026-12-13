/* UD203 (ERRORS M656): the worker sleeps when nobody uses it and loads a page's data on the first ask, answering 503
   WARMING with a wait of seconds (edge-bff app/terminal_access.py). The page keeps such a read as loading and asks again
   after the wait (shared/warming.ts) while its waits stay under WARM_WAIT_MS (UD207: 2 minutes, counted in time); any other refusal is shown at once. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WARM_WAIT_MS, warmDelay } from '../../shared/warming.ts';
import { PnlError, live } from '../src/api.ts';
import { S, hooks, loadStock } from '../src/state.ts';
import { build } from './fixture/files.ts';

const warming = () => new PnlError('WARMING', 'These figures are being prepared.', 503, 5);

describe('a worker that is waking up', () => {
  beforeEach(() => { vi.useFakeTimers(); S.stocks.clear() });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() });

  it('the shared rule waits the named seconds (1 to 30, 5 when none) and gives up after WARM_WAIT_MS of waits', () => {
    expect(warmDelay('WARMING', 5, 0)).toBe(5000);
    expect(warmDelay('WARMING', null, 0)).toBe(5000);
    expect(warmDelay('WARMING', 600, 0)).toBe(30000);
    expect(warmDelay('WARMING', 5, WARM_WAIT_MS - 1)).toBe(5000);
    expect(warmDelay('WARMING', 5, WARM_WAIT_MS)).toBeNull();
    for (const code of ['TERMINAL_UNAVAILABLE', 'LIMIT_REACHED', undefined]) expect(warmDelay(code, 5, 0)).toBeNull();
  });

  it('the data path keeps the code and the wait of a warming refusal', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { code: 'WARMING', message: 'prep', details: { reason: 'broker_pnl_not_ready', retry_after_s: 5 } } }),
      { status: 503, headers: { 'content-type': 'application/json', 'Retry-After': '5' } })));
    const e = await live.stock('AAAA').catch(x => x);
    expect(e).toBeInstanceOf(PnlError); expect(e.code).toBe('WARMING'); expect(e.retryAfter).toBe(5);
  });

  it('a read the worker answers "warming" stays loading and is asked again after the wait, then shows its data', async () => {
    const B = build(), drawn: string[] = [];
    let n = 0;
    const stock = vi.fn(async (t: string) => { n++; if (n <= 2) throw warming(); return B.bundles[t] });
    S.api = { stock } as never; S.meta = B.meta as never;
    hooks.stock = t => drawn.push(t);
    const x = loadStock('AAAA');
    await vi.advanceTimersByTimeAsync(0);
    expect(x.busy).toBe(true); expect(x.err).toBeUndefined(); expect(x.warm).toBe(1);
    expect(drawn).toEqual(['AAAA']);                                   // drawn once as "loading", not as a failure
    await vi.advanceTimersByTimeAsync(4999); expect(stock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1); expect(stock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(5000);
    expect(stock).toHaveBeenCalledTimes(3); expect(x.busy).toBe(false); expect(x.v?.prep.dates.length).toBeGreaterThan(0);
    expect(loadStock('AAAA')).toBe(x);                                 // kept: no fourth read
  });

  it('a worker still warming after 2 minutes, or any other refusal, is shown as a failure; one that loads in 50 s is waited for', async () => {
    const stock = vi.fn(async () => { throw warming() });
    S.api = { stock } as never;
    const x = loadStock('BBBB');
    await vi.advanceTimersByTimeAsync(WARM_WAIT_MS - 1);
    expect(x.busy).toBe(true);                                         // still waiting just before 2 minutes
    await vi.advanceTimersByTimeAsync(2);
    expect(stock).toHaveBeenCalledTimes(WARM_WAIT_MS / 5000 + 1); expect(x.busy).toBe(false); expect(x.err?.code).toBe('WARMING');
    // UD207: the load measured from sleep (34-47 s) is inside the wait; before, the 8 tries ended at 40 s
    const B = build(); let n = 0;
    S.api = { stock: vi.fn(async (t: string) => { if (++n <= 10) throw warming(); return B.bundles[t] }) } as never; S.meta = B.meta as never;
    const z = loadStock('AAAA');
    await vi.advanceTimersByTimeAsync(50_000);
    expect(z.busy).toBe(false); expect(z.err).toBeUndefined();
    const other = vi.fn(async () => { throw new PnlError('TERMINAL_UNAVAILABLE', 'down', 503) });
    S.api = { stock: other } as never;
    const y = loadStock('CCCC');
    await vi.advanceTimersByTimeAsync(0);
    expect(other).toHaveBeenCalledTimes(1); expect(y.err?.code).toBe('TERMINAL_UNAVAILABLE');
  });
});
