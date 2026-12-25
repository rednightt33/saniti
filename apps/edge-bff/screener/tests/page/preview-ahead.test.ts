/* UD605, ERRORS M1087 (the user 2026-12-24: "ada jeda load di chart ketika kita klik another ticker di table"): the previews read
   before the click (src/preview-ahead.ts). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEEP, previewAhead, REST_MS } from '../../src/preview-ahead.ts';

const tick = () => vi.advanceTimersByTimeAsync(0);
beforeEach(() => { vi.useFakeTimers() });
afterEach(() => { vi.useRealTimers() });

/** a reader over a stand-in server: every ask waits until it is answered by hand */
function desk() {
  const asks: { t: string; signal: AbortSignal; ok(v?: string): void; no(e: Error): void }[] = [], d = { busy:false, version:'v1', def:'A' };
  const ahead = previewAhead({ key:t => `${t}|${d.def}`, good:a => (a as any).versions === d.version, free:() => !d.busy,
    ask:(t, signal) => new Promise((ok, no) => { asks.push({ t, signal, ok:(v = d.version) => ok({ ticker:t, versions:v } as any), no }); signal.addEventListener('abort', () => no(new DOMException('aborted', 'AbortError'))) }) });
  return { ahead, asks, d, names:() => asks.map(a => a.t) };
}

describe('the previews read before the click', () => {
  it('are asked one at a time, the likeliest first, and answer the click without a request', async () => {
    const { ahead, asks, names } = desk();
    ahead.next(['BBCA', 'BMRI', 'BBRI']); await tick();
    expect(names()).toEqual(['BBCA']);
    asks[0].ok(); await tick(); expect(names()).toEqual(['BBCA', 'BMRI']);
    asks[1].ok(); await tick(); asks[2].ok(); await tick();
    expect(ahead.take('BBCA|A')).toMatchObject({ ticker:'BBCA' });
    ahead.next(['BBCA']); await tick(); expect(names()).toHaveLength(3);          // held: not asked again
  });
  it('wait while the page asks for a click, and end when it asks another ticker; the ticker being read is joined', async () => {
    const { ahead, asks, d, names } = desk();
    d.busy = true; ahead.next(['BBCA']); await tick(); expect(names()).toEqual([]);
    d.busy = false; ahead.next(['BBCA', 'BMRI']); await tick();
    const joined = ahead.join('BBCA|A'); expect(ahead.join('BMRI|A')).toBeNull(); expect(joined).not.toBeNull();
    asks[0].ok(); expect(await joined).toMatchObject({ ticker:'BBCA' }); await tick();
    ahead.stop(); expect(asks[1].signal.aborted).toBe(true); await tick();
    expect(names()).toEqual(['BBCA', 'BMRI']);                                    // nothing goes on after a stop
    ahead.next(['TLKM']); await tick(); expect(names()).toEqual(['BBCA', 'BMRI', 'TLKM']);   // an abort is no error: no rest
  });
  it('are of one definition and one publication: another one is never handed out', async () => {
    const { ahead, asks, d, names } = desk();
    ahead.next(['BBCA']); await tick(); asks[0].ok(); await tick();
    d.def = 'B'; expect(ahead.take('BBCA|B')).toBeNull(); d.def = 'A';
    d.version = 'v2'; expect(ahead.take('BBCA|A')).toBeNull();                    // the table is at the next publication
    ahead.next(['BMRI', 'TLKM']); await tick(); asks[1].ok('v1'); await tick();   // the worker is at another one than the table
    expect([ahead.take('BMRI|A'), names()]).toEqual([null, ['BBCA', 'BMRI']]);
  });
  it('say nothing when they fail, and rest a while; a press of Retry reads its ticker afresh', async () => {
    const { ahead, asks, names } = desk();
    ahead.next(['BBCA', 'BMRI']); await tick(); const joined = ahead.join('BBCA|A'); asks[0].no(new Error('503')); expect(await joined).toBeNull(); await tick();
    ahead.next(['TLKM']); await tick(); expect(names()).toEqual(['BBCA']);
    await vi.advanceTimersByTimeAsync(REST_MS); ahead.next(['TLKM']); await tick(); expect(names()).toEqual(['BBCA', 'TLKM']);
    asks[1].ok(); await tick(); ahead.forget('TLKM|A'); expect(ahead.take('TLKM|A')).toBeNull();
  });
  it('a pointer that only crosses rows asks the one it rests on; at most KEEP are held, the least recently used leaves', async () => {
    const { ahead, names } = desk();
    for (const t of ['A1', 'A2', 'A3']) { ahead.next([t], 40); await vi.advanceTimersByTimeAsync(10) }
    await vi.advanceTimersByTimeAsync(40); expect(names()).toEqual(['A3']);
    const h = desk().ahead; for (let i = 0; i < KEEP; i++) h.keep(`T${i}`, { versions:'v1' } as any);
    h.take('T0'); h.keep('new', { versions:'v1' } as any);
    expect([!!h.take('T0'), !!h.take('T1'), !!h.take('new')]).toEqual([true, false, true]);
    h.clear(); expect(h.take('new')).toBeNull();
  });
});
