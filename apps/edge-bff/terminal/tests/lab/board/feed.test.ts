/* EXEC-INDICATOR-BOARD stage 2: what the Indicators tab asks, and when it asks nothing */
import { describe, expect, it } from 'vitest';
import { defaultsOf } from '../../../src/app/lab/board/columns';
import { TIMEFRAMES } from '../../../src/app/lab/board/coin';
import { AT_ONCE, type Clock, type Door, Feed, type Need } from '../../../src/app/lab/board/feed';
import { COLUMNS, DAY, STEP } from '../../../src/data/derivativeRows';

const END = Date.UTC(2026, 11, 29) / 1000, times = (step: number, n: number) => Array.from({ length:n }, (_, i) => END - (n - i) * step), flat = (t: number[]) => ({ t, o:t.map(() => 1), h:t.map(() => 1), l:t.map(() => 1), c:t.map(() => 1), v:t.map(() => 1) });
const short = () => ({ every:{ futures:true, spot:true }, paid:{ t:[], rate:[], h:[] }, candles:Object.fromEntries(Object.entries(TIMEFRAMES).map(([tf, s]) => [tf, flat(times(s, tf === '5m' ? 866 : 424))])), contract:Object.fromEntries(Object.entries(TIMEFRAMES).map(([tf, s]) => { const t = times(s, tf === '5m' ? 866 : 424); return [tf, { t, ...Object.fromEntries(COLUMNS.map(k => [k, t.map(() => 1)])) }] })) });
const named = (doc: any) => ({ doc, name:'Coin', decimals:2 }), settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve() };
function world(over: Partial<Door> = {}) {
  let on = true, now = END * 1000 + 3600_000; const log: string[] = [], turns: (() => void)[] = [], shown: ((x: boolean) => void)[] = [], waits: [number, () => void][] = [], told: string[][] = [], streams: { names: string[]; since: number; take: any; down: any; open: boolean }[] = [];
  const door: Door = { short:async t => { log.push(`short ${t}`); return named(short()) }, long:async (t, tf) => { log.push(`long ${t} ${tf}`); return { prices:[flat(times(TIMEFRAMES[tf], 2000))], contract:[] } },
    contracts:async (names, since) => { log.push(`contracts ${names.length} ${(since - END) / STEP}`); const at = Math.floor(now / 1000); return { at, coins:Object.fromEntries(names.map(t => [t, { rows:[[at - at % STEP, ...COLUMNS.slice(0, 13).map(() => 2)]], paid:{ t:[], rate:[] } }])) } },
    prices:(names, since, take, down) => { const s = { names, since, take, down, open:true }; streams.push(s); log.push(`stream ${names.length} ${(since - END) / STEP}`); return () => { s.open = false } }, ...over };
  const clock: Clock = { seen:() => on, now:() => now, every:(_ms, fn) => { const f = () => { if (on) fn() }; turns.push(f); return () => { turns.splice(turns.indexOf(f), 1) } }, onSeen:fn => { shown.push(fn); return () => { shown.splice(shown.indexOf(fn), 1) } }, after:(ms, fn) => { if (ms === 250) queueMicrotask(() => queueMicrotask(fn)); else waits.push([ms, fn]) } };
  const end = new AbortController(), feed = new Feed(door, clock, t => { told.push(t) }, end.signal);
  return { end, listeners:shown, feed, log, streams, told, waits, turns, turn:async () => { turns.forEach(f => f()); await settle() }, see:async (x: boolean) => { on = x; shown.forEach(f => f(x)); await settle() }, pass:(ms: number) => { now += ms }, take:() => log.splice(0) };
}
const need = (ticker: string, key = 'dv_funding', tf = '1h', more: any = {}, back = 0): Need => ({ ticker, key, tf, p:{ ...defaultsOf(key), ...more }, back }), names = (n: number) => Array.from({ length:n }, (_, i) => `CRYPTO:C${i}`);

describe('the feed of the Indicators tab', () => {
  it('reads one short file a coin, then holds one stream and asks one question for all of them', async () => {
    const w = world(); w.feed.show(names(11).flatMap(t => [need(t), need(t, 'rsi', '4h'), need(t, 'ema', '15m')])); await settle();
    const log = w.take(); expect(log.filter(x => x.startsWith('short'))).toHaveLength(11); expect(log.some(x => x.startsWith('long'))).toBe(false); expect(w.streams.map(s => s.names.length), 'one stream, not one more with every coin').toEqual([11]); expect(w.feed.state('CRYPTO:C3', '1h')).toBe('ready');
    w.streams.at(-1)!.take([{ t:'CRYPTO:C3', b:END, o:1, h:5, l:1, c:4, v:1 }]); expect(w.told.at(-1)).toEqual(['CRYPTO:C3']); expect(w.feed.coins.get('CRYPTO:C3')!.at('4h')!.C.at(-1)).toBe(4);
    await w.turn(); await w.turn(); expect(w.take()).toEqual(['contracts 11 6', 'contracts 11 6']);                       // the last half hour alone, of every coin at once
    w.pass(11 * 60_000); await w.turn(); expect(w.take()).toEqual(['contracts 11 0']);                                    // now and then all of today
  });
  it('asks nothing while nobody sees the page, and goes on from there when it is seen again', async () => {
    const w = world(); w.feed.show([need('CRYPTO:C0')]); await settle(); w.streams.at(-1)!.take([{ t:'CRYPTO:C0', b:END + 9 * STEP, o:1, h:1, l:1, c:1, v:1 }]); w.take();
    await w.see(false); expect(w.streams.some(s => s.open)).toBe(false); await w.turn(); w.pass(3600_000); await w.turn(); w.waits.forEach(([, f]) => f()); await settle(); expect(w.take()).toEqual([]);
    await w.see(true); const log = w.take(); expect(log.filter(x => x.startsWith('stream'))).toEqual(['stream 1 8']); expect(log.some(x => x.startsWith('contracts'))).toBe(true); expect(log.some(x => x.startsWith('short'))).toBe(false);
    w.end.abort(); await w.turn(); w.feed.show([need('CRYPTO:C9')]); await settle(); expect([w.take(), w.turns.length, w.listeners.length, w.streams.some(s => s.open)]).toEqual([[], 0, 0, false]);
  });
  it('opens a chart\'s files where there is no short one, or a setting reads further back: that timeframe alone, once', async () => {
    const w = world({ short:async t => named(t === 'CRYPTO:C0' ? null : short()) }); w.feed.show([need('CRYPTO:C0', 'rsi'), need('CRYPTO:C0', 'ema'), need('CRYPTO:C0', 'rsi', '4h'), need('CRYPTO:C1', 'ema', '1h', { length:200 }), need('CRYPTO:C1', 'ema', '4h')]); await settle();
    expect(w.take().filter(x => x.startsWith('long')).sort()).toEqual(['long CRYPTO:C0 1h', 'long CRYPTO:C0 4h', 'long CRYPTO:C1 1h']); expect(w.feed.coins.get('CRYPTO:C1')!.holds('1h')).toBe(2000); expect(w.feed.coins.get('CRYPTO:C1')!.holds('4h')).toBe(424);
    w.feed.show([need('CRYPTO:C1', 'ema', '1h', { length:100 })]); await settle(); expect(w.take().some(x => x.startsWith('long') || x.startsWith('short'))).toBe(false); expect([...w.feed.coins.keys()]).toEqual(['CRYPTO:C1']);
    w.feed.show([need('CRYPTO:C1', 'dv_strength', '4h', {}, 23)]); await settle(); expect(w.take().filter(x => x.startsWith('long'))).toEqual([]); w.feed.show([need('CRYPTO:C1', 'dv_strength', '4h', {}, 24)]); await settle(); expect(w.take().filter(x => x.startsWith('long'))).toEqual(['long CRYPTO:C1 4h']);
  });
  it('asks a failed file again after 4, 15 and 60 seconds, says so meanwhile, and holds up no other coin', async () => {
    let bad = 3; const w = world({ short:async t => { if (t === 'CRYPTO:C0' && bad-- > 0) throw new Error('away'); return named(short()) } }); w.feed.show([need('CRYPTO:C0'), need('CRYPTO:C1')]); await settle();
    expect([w.feed.state('CRYPTO:C0', '1h'), w.feed.state('CRYPTO:C1', '1h')]).toEqual(['failed', 'ready']); for (const ms of [4_000, 15_000, 60_000]) { const [at, f] = w.waits.pop()!; expect(at).toBe(ms); f(); await settle() }
    expect(w.feed.state('CRYPTO:C0', '1h')).toBe('ready'); expect(w.streams.filter(s => s.open).map(s => s.names.length)).toEqual([2]);
  });
  it('a stream the server renews is opened at once, one that broke after its wait, one that was refused never; a question that failed is asked at the next turn', async () => {
    let fail = false; const w = world(); const ask = (w.feed as any).door.contracts; (w.feed as any).door.contracts = (...a: any[]) => fail ? Promise.reject(new Error('away')) : ask(...a); w.feed.show([need('CRYPTO:C0')]); await settle();
    for (const wait of [0, 30_000]) { w.streams.at(-1)!.down(wait); const [ms, f] = w.waits.pop()!; expect(ms).toBe(wait); const n = w.streams.length; f(); expect(w.streams.length).toBe(n + 1) }
    w.streams.at(-1)!.down(null); expect(w.waits).toEqual([]); fail = true; await w.turn(); fail = false; w.take(); await w.turn(); expect(w.take()).toHaveLength(1);
  });
  it('a table longer than one question asks in parts; files half a day old are read again', async () => {
    const w = world(); w.feed.show(names(AT_ONCE + 5).map(t => need(t))); await settle(); expect(w.streams.filter(s => s.open).map(s => s.names.length)).toEqual([AT_ONCE, 5]); w.take(); await w.turn(); expect(w.take().map(x => x.split(' ')[1])).toEqual([String(AT_ONCE), '5']);
    w.pass(13 * 3600_000); await w.turn(); expect(w.take().filter(x => x.startsWith('short'))).toHaveLength(AT_ONCE + 5); await w.turn(); expect(w.take().some(x => x.startsWith('short'))).toBe(false);
  });
});
