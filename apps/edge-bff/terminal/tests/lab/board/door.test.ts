/* EXEC-INDICATOR-BOARD: what the board understands of the live service's own words (apps/edge-bff/app/live_prices.py): that it hears nothing, that the session ended, and its silence */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeDoor, type Said } from '../../../src/app/lab/board/door';
import { SignedOut } from '../../../src/app/lab/board/feed';
import { SILENT_MS } from '../../../../shared/sse';

const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve() }, said = (status: number, text = '{}') => async (): Promise<Said> => ({ ok:status < 400, status, text });
let write: (event: string, data: unknown) => void, done: () => void, status = 200, headers: Record<string, string> = {}, asked: string[] = [], hang = false;
beforeEach(() => {
  vi.useFakeTimers(); status = 200; headers = {}; asked = []; hang = false;
  vi.stubGlobal('fetch', (url: string) => { asked.push(url); if (hang) return new Promise(() => {}); return Promise.resolve(new Response(new ReadableStream({ start(c) { const to = new TextEncoder(); write = (event, data) => c.enqueue(to.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)); done = () => c.close() } }), { status, headers })) });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() });
/** a stream of one coin, and everything it told */
function open(): { told: string[]; end: () => void } { const told: string[] = [], end = makeDoor(said(200)).prices(['CRYPTO:C0'], 0, { take:b => told.push(`take ${b.length}`), live:on => told.push(`live ${on}`), down:(wait, out) => told.push(`down ${wait} ${out}`) }); return { told, end } }

describe('the door of the Indicators tab', () => {
  it('hands on what the service says of itself: with the snapshot, and with every ping after it', async () => {
    const { told, end } = open(); await settle(); const L: [unknown, boolean, string][] = [['snapshot', true, 'take 1'], ['ping', true, ''], ['ping', false, ''], ['ping', true, '']];
    for (const [event, alive] of L) { write(event as string, { bars:[{ t:'CRYPTO:C0', b:0 }], worker:alive ? { sockets_open:1 } : null, live:true }); await settle() } write('ping', { worker:{}, live:false }); await settle(); expect(told).toEqual(['take 1', 'live true', 'live true', 'live false', 'live true', 'live false']); end(); expect(told).toHaveLength(6);
  });
  it('gives a silent stream up, and one that never answers, and asks again half a minute later; a ping in time keeps it', async () => {
    const { told } = open(); await settle(); await vi.advanceTimersByTimeAsync(SILENT_MS - 1000); write('ping', { worker:{}, live:true }); await settle(); await vi.advanceTimersByTimeAsync(SILENT_MS - 1000); expect(told).toEqual(['live true']); await vi.advanceTimersByTimeAsync(1000); expect(told).toEqual(['live true', 'down 30000 false']);
    hang = true; const b = open(); await vi.advanceTimersByTimeAsync(SILENT_MS); expect(b.told).toEqual(['down 30000 false']);
  });
  it('tells a session that ended from a service that is away, and a stream that is only renewed from both', async () => {
    for (const [reason, says] of [['renew', 'down 0 false'], ['signed_out', 'down 60000 true'], ['unavailable', 'down 30000 false']]) { const a = open(); await settle(); write('end', { reason }); await settle(); expect(a.told).toEqual([says]) }
    for (const [code, more, says] of [[401, {}, 'down 60000 true'], [403, {}, 'down 60000 false'], [404, {}, 'down 60000 false'], [503, {}, 'down 30000 false'], [429, { 'Retry-After':'7' }, 'down 7000 false']] as const) { status = code; headers = more as any; const a = open(); await settle(); expect(a.told).toEqual([says]) }
    status = 200; headers = {}; const c = open(); await settle(); done(); await settle(); expect(c.told).toEqual(['down 30000 false']);
    await expect(makeDoor(said(401)).contracts(['CRYPTO:C0'], 0)).rejects.toBeInstanceOf(SignedOut); await expect(makeDoor(said(503)).contracts(['CRYPTO:C0'], 0)).rejects.not.toBeInstanceOf(SignedOut); await expect(makeDoor(said(401)).short('CRYPTO:C0')).rejects.toBeInstanceOf(SignedOut);
  });
  it('asks for the contract\'s files only where they are wanted', async () => {
    const bodies: any[] = [], door = makeDoor(async (_p, body) => { bodies.push(body); return { ok:true, status:200, text:JSON.stringify({ datasets:{} }) } }); expect(await door.long('CRYPTO:C0', '1h', false)).toEqual({ prices:[], contract:[] }); await door.long('CRYPTO:C0', '1D', true); expect(bodies.map(b => [b.timeframe, b.derivatives, b.datasets])).toEqual([['1h', undefined, []], [undefined, '1D', ['price']]]);
  });
});
