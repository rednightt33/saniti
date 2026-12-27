/* UD203 (ERRORS M656): the worker sleeps when nobody uses it and loads the Leaderboard's data on the first ask, answering
   503 WARMING with a wait of seconds (edge-bff app/terminal_access.py). The page's broker-group and Custom parts wait with
   words that say so and ask again after the wait (shared/warming.ts); any other refusal is shown at once. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WARM_WAIT_MS } from '../../shared/warming.ts';
import { S, W0 } from '../src/state.ts';
import * as C from '../src/ctx.ts';
import { answer, DataError, groupKey, readBase, readDaily, readGroup } from '../src/data.ts';
import { W } from '../src/words.ts';
// @ts-ignore: a plain module of the tests
import { build } from './fixture/make.mjs';

const B = build({ stocks: 40 }), BD = '2026-11-09';
const warming = () => new DataError('WARMING', 'These figures are being prepared.', 503, false, 5);
const who = { inv: 'F' as const, brk: 'sel' as const, sel: ['CC-F', 'YP-F'], cls: 'all' as const, bcl: '' };
const key = groupKey({ inv: 'F', brokers: ['CC-F', 'YP-F'], cls: 'all' });
const never = () => new Promise<never>(() => {});

beforeEach(() => {
  vi.useFakeTimers();
  S.src = { base: never, daily: never, nonregRecent: never, nonreg: never, group: never, custom: never, reset: () => {} } as never;
  S.groups.clear(); S.customs.clear(); C.retryAll();
  S.base = { ok: readBase(B.files['overview-meta'], B.files['overview-series'], B.files['leaderboard-day']) };
  S.daily = { ok: readDaily(B.files['overview-stocks']) };
  S.tab = 'flow'; S.who = { inv: 'F', brk: 'all', sel: [], cls: 'all', bcl: '' }; S.w = { ...W0 }; S.cust = { from: '', to: '', fixed: false };
});
afterEach(() => vi.useRealTimers());

describe('a worker that is waking up', () => {
  it('a 503 WARMING keeps its code and its wait', async () => {
    const e = (await answer(new Response(JSON.stringify({ error: { code: 'WARMING', message: 'prep', details: { reason: 'leaderboard_not_ready', retry_after_s: 5 } } }),
      { status: 503, headers: { 'content-type': 'application/json', 'Retry-After': '5' } })).catch(x => x)) as DataError;
    expect(e).toBeInstanceOf(DataError); expect(e.code).toBe('WARMING'); expect(e.retryAfter).toBe(5); expect(e.final).toBe(false);
  });

  it('a broker group waits with words that say the worker is preparing it, asks again after the wait, then shows it', async () => {
    let n = 0;
    S.src.group = vi.fn(async () => { n++; if (n === 1) throw warming(); return readGroup(key, B.group(key)) }) as never;
    expect(C.group(who).wait).toBe(W.loadingGroup);
    await vi.advanceTimersByTimeAsync(0);
    const w = C.group(who).wait as string;
    expect(w).toBe(W.wait.group(W.err.warming)); expect(C.isFinal(w)).toBe(false);
    await vi.advanceTimersByTimeAsync(4999); expect(S.src.group).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1); expect(S.src.group).toHaveBeenCalledTimes(2);
    expect(C.group(who).wait).toBeNull();
  });

  it('a Custom range asked again while warming; a Retry in between stops the old timer', async () => {
    S.w.f2 = 'c'; S.cust = { from: '2026-10-27', to: BD, fixed: false };
    const custom = vi.fn(async () => { throw warming() });
    S.src.custom = custom as never;
    C.custFig(false); await vi.advanceTimersByTimeAsync(0);
    expect(C.custFig(false).wait).toBe(W.wait.custom(W.err.warming));
    C.retryAll();                                                    // the person pressed Try again: a fresh ask
    C.custFig(false); await vi.advanceTimersByTimeAsync(0);
    expect(custom).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(5000);
    expect(custom).toHaveBeenCalledTimes(3);                         // only the fresh ask's timer asked again
  });

  it('still warming after 2 minutes of waits, or any other refusal, is shown as a failure with Try again', async () => {
    S.src.group = vi.fn(async () => { throw warming() }) as never;
    C.group(who); await vi.advanceTimersByTimeAsync(WARM_WAIT_MS + 1);
    expect(S.src.group).toHaveBeenCalledTimes(WARM_WAIT_MS / 5000 + 1);
    expect(C.group(who).wait).toBe(W.wait.group('These figures are being prepared.'));
    S.groups.clear(); S.shorts.clear();
    S.src.group = vi.fn(async () => { throw new DataError('LEADERBOARD_UNAVAILABLE', 'down', 503) }) as never;
    C.group(who); await vi.advanceTimersByTimeAsync(0);
    expect(S.src.group).toHaveBeenCalledTimes(1); expect(C.group(who).wait).toBe(W.wait.group('down'));
  });
});
