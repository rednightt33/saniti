/* EXEC-INDICATOR-BOARD stage 2: what the Indicators tab asks, and when it asks nothing */
import { describe, expect, it } from 'vitest';
import { defaultsOf } from '../../../src/app/lab/board/columns';
import { TIMEFRAMES } from '../../../src/app/lab/board/coin';
import { AT_ONCE, type Clock, type Door, Feed, type Need, SignedOut } from '../../../src/app/lab/board/feed';
import { COLUMNS, DAY, STEP } from '../../../src/data/derivativeRows';

const END = Date.UTC(2026, 11, 29) / 1000, times = (step: number, n: number) => Array.from({ length:n }, (_, i) => END - (n - i) * step), wave = (i: number) => 100 + 5 * Math.sin(i / 9) + 3 * Math.sin(i / 41), flat = (t: number[]) => ({ t, o:t.map(wave), h:t.map((_, i) => wave(i) + 1), l:t.map((_, i) => wave(i) - 1), c:t.map(wave), v:t.map(() => 1) });
const short = () => ({ through:END, every:{ futures:true, spot:true }, paid:{ t:[], rate:[], h:[] }, candles:Object.fromEntries(Object.entries(TIMEFRAMES).map(([tf, s]) => [tf, flat(times(s, tf === '5m' ? 866 : 424))])), contract:Object.fromEntries(Object.entries(TIMEFRAMES).map(([tf, s]) => { const t = times(s, tf === '5m' ? 866 : 424); return [tf, { t, ...Object.fromEntries(COLUMNS.map(k => [k, t.map(() => 1)])) }] })) });
const named = (doc: any) => ({ doc, name:'Coin', decimals:2 }), settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve() };
type To = Parameters<Door['prices']>[2];
function world(over: Partial<Door> = {}) {
  let on = true, now = END * 1000 + 3600_000; const log: string[] = [], turns: (() => void)[] = [], shown: ((x: boolean) => void)[] = [], waits: [number, () => void][] = [], told: string[][] = [], streams: { names: string[]; since: number; to: To; open: boolean }[] = [];
  const row = (at: number) => [at, ...COLUMNS.slice(0, 13).map(() => 2)], door: Door = { short:async t => { log.push(`short ${t}`); return named(short()) }, long:async (t, tf, contract) => { log.push(`long ${t} ${tf}${contract ? ' contract' : ''}`); const p = flat(times(TIMEFRAMES[tf], 2000)); return { prices:[p], contract:contract ? [{ t:p.t, ...Object.fromEntries(COLUMNS.map(k => [k, p.t.map(() => 1)])) }] : [] } },
    contracts:async (names, since) => { log.push(`contracts ${names.length} ${(since - END) / STEP}`); const at = Math.floor(now / 1000); return { at, coins:Object.fromEntries(names.map(t => [t, { rows:[row(at - at % STEP)], paid:{ t:[], rate:[] } }])) } },
    prices:(names, since, to) => { const s = { names, since, to:{ ...to, down:(wait: number, out: boolean) => { s.open = false; to.down(wait, out) } }, open:true }; streams.push(s); log.push(`stream ${names.length} ${(since - END) / STEP}`); return () => { s.open = false } }, ...over };
  const clock: Clock = { seen:() => on, now:() => now, every:(_ms, fn) => { const f = () => { if (on) fn() }; turns.push(f); return () => { turns.splice(turns.indexOf(f), 1) } }, onSeen:fn => { shown.push(fn); return () => { shown.splice(shown.indexOf(fn), 1) } }, after:(ms, fn) => { if (ms === 250) queueMicrotask(() => queueMicrotask(fn)); else waits.push([ms, fn]) } };
  const end = new AbortController(), feed = new Feed(door, clock, t => { told.push(t) }, end.signal);
  return { end, listeners:shown, feed, log, streams, told, waits, turns, row, turn:async () => { turns.forEach(f => f()); await settle() }, see:async (x: boolean) => { on = x; shown.forEach(f => f(x)); await settle() }, pass:(ms: number) => { now += ms }, take:() => log.splice(0), due:async (ms: number) => { const i = waits.findIndex(([x]) => x === ms); expect(i, `something waits ${ms} ms`).toBeGreaterThanOrEqual(0); waits.splice(i, 1)[0][1](); await settle() }, live:() => streams.filter(s => s.open) };
}
const need = (ticker: string, key = 'dv_funding', tf = '1h', more: any = {}, back = 0): Need => ({ ticker, key, tf, p:{ ...defaultsOf(key), ...more }, back }), names = (n: number) => Array.from({ length:n }, (_, i) => `CRYPTO:C${i}`), bar = (t: string, b: number, c = 1) => ({ t, b, o:1, h:5, l:1, c, v:1 });

describe('the feed of the Indicators tab', () => {
  it('reads one short file a coin, then holds one stream and asks one question for all of them', async () => {
    const w = world(); w.feed.show(names(11).flatMap(t => [need(t), need(t, 'rsi', '4h'), need(t, 'ema', '15m')])); await settle();
    const log = w.take(); expect(log.filter(x => x.startsWith('short'))).toHaveLength(11); expect(log.some(x => x.startsWith('long'))).toBe(false); expect(w.streams.map(s => s.names.length), 'one stream, not one more with every coin').toEqual([11]); expect(w.feed.state('CRYPTO:C3', '1h')).toBe('ready');
    w.streams.at(-1)!.to.take([bar('CRYPTO:C3', END, 4)]); expect(w.told.at(-1)).toEqual(['CRYPTO:C3']); expect(w.feed.coins.get('CRYPTO:C3')!.at('4h')!.C.at(-1)).toBe(4);
    await w.turn(); await w.turn(); expect(w.take()).toEqual(['contracts 11 6', 'contracts 11 6']);                       // the last half hour alone, of every coin at once
    w.pass(11 * 60_000); await w.turn(); expect(w.take()).toEqual(['contracts 11 0']);                                    // now and then all of today
  });
  it('asks nothing while nobody sees the page, and goes on from there when it is seen again', async () => {
    const w = world(); w.feed.show([need('CRYPTO:C0')]); await settle(); w.streams.at(-1)!.to.take([bar('CRYPTO:C0', END + 9 * STEP)]); w.take();
    await w.see(false); expect(w.live()).toEqual([]); await w.turn(); w.pass(3600_000); await w.turn(); for (const [, f] of w.waits.splice(0)) f(); await settle(); expect(w.take()).toEqual([]);
    await w.see(true); const log = w.take(); expect(log.filter(x => x.startsWith('stream'))).toEqual(['stream 1 8']); expect(log.some(x => x.startsWith('contracts'))).toBe(true); expect(log.some(x => x.startsWith('short'))).toBe(false);
    w.end.abort(); await w.turn(); w.feed.show([need('CRYPTO:C9')]); await settle(); expect([w.take(), w.turns.length, w.listeners.length, w.live()]).toEqual([[], 0, 0, []]);
  });
  it('opens a chart\'s files where there is no short one, or a setting that needs them: that timeframe alone, once, the contract\'s only for a contract\'s figure', async () => {
    const w = world({ short:async t => named(t === 'CRYPTO:C0' ? null : short()) }); w.feed.show([need('CRYPTO:C0', 'rsi'), need('CRYPTO:C0', 'ema'), need('CRYPTO:C0', 'rsi', '4h'), need('CRYPTO:C1', 'ema', '1h', { length:200 }), need('CRYPTO:C1', 'ema', '4h'), need('CRYPTO:C1', 'rsi', '1h', { length:15 }, 23)]); await settle();
    expect(w.take().filter(x => x.startsWith('long')).sort()).toEqual(['long CRYPTO:C0 1h contract', 'long CRYPTO:C0 4h contract', 'long CRYPTO:C1 1h']); expect(w.feed.coins.get('CRYPTO:C1')!.holds('1h')).toBeGreaterThan(424); expect(w.feed.coins.get('CRYPTO:C1')!.holds('4h')).toBe(424);
    w.feed.show([need('CRYPTO:C1', 'rsi', '1h', { length:15 }, 23)]); await settle(); expect(w.take().some(x => x.startsWith('long') || x.startsWith('short'))).toBe(false); expect([...w.feed.coins.keys()]).toEqual(['CRYPTO:C1']); expect(w.feed.coins.get('CRYPTO:C1')!.holds('1h'), 'nothing needs the longer ones any more').toBe(424);
    w.feed.show([need('CRYPTO:C1', 'dv_strength', '4h', {}, 23)]); await settle(); expect(w.take().filter(x => x.startsWith('long'))).toEqual([]); w.feed.show([need('CRYPTO:C1', 'dv_strength', '4h', {}, 24), need('CRYPTO:C1', 'ema', '1h', { length:200 })]); await settle(); expect(w.take().filter(x => x.startsWith('long'))).toEqual(['long CRYPTO:C1 4h contract', 'long CRYPTO:C1 1h']);
    w.feed.show([need('CRYPTO:C1', 'dv_ls_zscore', '1h'), need('CRYPTO:C1', 'ema', '1h', { length:200 })]); await settle(); expect(w.take().filter(x => x.startsWith('long')), 'the contract\'s too, now that a column needs it').toEqual(['long CRYPTO:C1 1h contract']); w.feed.show([need('CRYPTO:C1', 'dv_ls_zscore', '1h')]); await settle(); expect(w.take().filter(x => x.startsWith('long'))).toEqual([]);
  });
  it('asks a failed file again after 4, 15 and 60 seconds and every minute from then on, not while nobody sees the page, and holds up no other coin', async () => {
    let bad = 6, tries = 0; const w = world({ short:async t => { if (t === 'CRYPTO:C0' && ++tries && bad-- > 0) throw new Error('away'); return named(short()) } }); w.feed.show([need('CRYPTO:C0'), need('CRYPTO:C1')]); await settle();
    expect([w.feed.state('CRYPTO:C0', '1h'), w.feed.state('CRYPTO:C1', '1h')]).toEqual(['failed', 'ready']); for (const ms of [4_000, 15_000, 60_000, 60_000]) await w.due(ms); expect([tries, w.feed.state('CRYPTO:C0', '1h')]).toEqual([5, 'failed']);
    await w.see(false); await w.due(60_000); expect(tries).toBe(5); await w.see(true); expect(tries).toBe(6); await w.due(60_000); expect([tries, w.feed.state('CRYPTO:C0', '1h')]).toEqual([7, 'ready']); expect(w.live().map(s => s.names.length)).toEqual([2]);
  });
  it('files that come one after the other open the stream twice, not once each, and no coin\'s day is asked for twice', async () => {
    const open: Record<string, () => void> = {}, w = world({ short:t => new Promise(ok => { open[t] = () => ok(named(short())) }) }); w.feed.show(names(11).map(t => need(t))); await settle(); const L = names(11);
    for (const t of L) { open[t](); await settle() } expect(w.streams.map(s => s.names.length)).toEqual([1, 11]); expect(w.live()).toHaveLength(1); expect(w.take().filter(x => x.startsWith('contracts'))).toEqual(['contracts 1 0', 'contracts 10 0', 'contracts 1 6']); await w.turn(); expect(w.take()).toEqual(['contracts 11 6']);
    const slow = world({ short:t => t === 'CRYPTO:C9' ? new Promise(() => {}) : Promise.resolve(named(short())) }); slow.feed.show([need('CRYPTO:C0')]); await settle(); slow.feed.show(names(10).map(t => need(t))); await settle(); expect(slow.streams).toHaveLength(1); await slow.due(5_000); expect(slow.live().map(s => s.names.length), 'one that never comes keeps nobody waiting').toEqual([9]);
  });
  it('a stream the server renews is opened at once and is live meanwhile, one that broke after its wait; a question that failed is asked at the next turn', async () => {
    let fail = false; const w = world(); const ask = (w.feed as any).door.contracts; (w.feed as any).door.contracts = (...a: any[]) => fail ? Promise.reject(new Error('away')) : ask(...a); w.feed.show([need('CRYPTO:C0')]); await settle(); expect(w.feed.link.prices).toBe('wait'); w.streams.at(-1)!.to.live(true); expect(w.feed.link.prices).toBe('on');
    for (const [wait, says] of [[0, 'on'], [30_000, 'off'], [60_000, 'off']] as const) { w.streams.at(-1)!.to.down(wait, false); expect(w.feed.link.prices).toBe(says); const n = w.streams.length; await w.due(wait); expect(w.streams.length).toBe(n + 1) }
    fail = true; await w.turn(); fail = false; w.take(); await w.turn(); expect(w.take()).toHaveLength(1);
    /* one that broke while the page was away is opened once, not again by the wait it left behind */
    w.streams.at(-1)!.to.down(30_000, false); await w.see(false); await w.see(true); const n = w.streams.length; for (const [, f] of w.waits.splice(0)) f(); await settle(); expect([w.streams.length, w.live().length]).toEqual([n, 1]);
  });
  it('says how the service stands: nothing heard since it is asked, a service that hears nothing, a session that ended and came back', async () => {
    let answer: () => Promise<any> = async () => ({ at:null, coins:{} }); const w = world({ contracts:() => answer() }); w.feed.show([need('CRYPTO:C0')]); await settle(); expect(w.feed.link).toMatchObject({ heard:0, asked:END * 1000 + 3600_000, out:false });
    const s = w.streams.at(-1)!.to; s.take([bar('CRYPTO:C0', END)]); s.live(false); expect(w.feed.link.prices).toBe('off'); s.live(true); expect(w.feed.link.prices).toBe('on'); expect(w.told.at(-1)).toEqual([]);
    s.down(60_000, true); expect(w.feed.link).toMatchObject({ prices:'off', out:true }); await w.due(60_000); w.streams.at(-1)!.to.live(true); expect(w.feed.link).toMatchObject({ prices:'on', out:false });
    answer = async () => { throw new SignedOut() }; await w.turn(); expect(w.feed.link.out).toBe(true); answer = async () => ({ at:END + 60, coins:{ 'CRYPTO:C0':{ rows:[w.row(END)], paid:{ t:[], rate:[] } } } }); await w.turn(); expect(w.feed.link).toMatchObject({ out:false, heard:(END + 60) * 1000 });
  });
  it('one coin whose rows stopped does not make the others\' question longer, and its colour waits for rows of its own', async () => {
    const w = world(), ask = (w.feed as any).door.contracts; (w.feed as any).door.contracts = async (L: string[], since: number) => { const a = await ask(L, since); a.coins['CRYPTO:C1'] = { rows:[], paid:{ t:[], rate:[] } }; return a }; w.feed.show(names(3).map(t => need(t))); await settle(); w.streams.at(-1)!.to.live(true); w.take(); await w.turn(); await w.turn(); expect(w.take()).toEqual(['contracts 3 4', 'contracts 3 4']);
    expect(names(3).map(t => w.feed.coins.get(t)!.current(true))).toEqual([true, false, true]);
  });
  it('a table longer than one question asks in parts; files half a day old are read again, a chart\'s with them', async () => {
    const w = world(); w.feed.show(names(AT_ONCE + 5).map(t => need(t))); await settle(); expect(w.live().map(s => s.names.length)).toEqual([AT_ONCE, 5]); w.take(); await w.turn(); expect(w.take().map(x => x.split(' ')[1])).toEqual([String(AT_ONCE), '5']);
    w.pass(13 * 3600_000); await w.turn(); expect(w.take().filter(x => x.startsWith('short'))).toHaveLength(AT_ONCE + 5); await w.turn(); expect(w.take().some(x => x.startsWith('short'))).toBe(false);
    const one = world(); one.feed.show([need('CRYPTO:C0', 'ema', '1h', { length:200 })]); await settle(); one.take(); one.pass(13 * 3600_000); await one.turn(); expect(one.take().filter(x => /^(short|long)/.test(x))).toEqual(['short CRYPTO:C0', 'long CRYPTO:C0 1h']); expect(one.feed.coins.get('CRYPTO:C0')!.holds('1h')).toBeGreaterThan(424);
  });
});
