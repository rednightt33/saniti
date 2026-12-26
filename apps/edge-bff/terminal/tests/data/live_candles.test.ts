// EXEC-IDX-REDIS-PILOT tahap 1, 1.5 (the user 2026-12-10: "Setuju, D-1 A, D-2 sesuai saran, lanjut tahap 1"): the
// Terminal's live candles. The hand-off rule (storage wins), a bar's candle key, the newest state of a bar (seq), the
// stream's events, what a live change does to the candles (in place, or a build for a new candle; a week or month built
// again from its sessions), the badge, and the feed's connection rules (snapshot, renewal, refusal, rate limit, back-off).
import { describe, expect, it, vi } from 'vitest';
import { asBar, feedTimeframe, handOff, joinCheck, joinPart, liveKey, LiveFeed, LiveStore, retryAfterMs, SERIES_KEPT, sseEvents, timeframeMs, type LiveBar } from '../../src/data/liveFeed';
import { badgeText, planCandles, storedDay, volumePoint, wibTime } from '../../src/data/liveCandles';
import type { PriceRowLike } from '../../src/data/types';

const WIB = 25200;
/** a live bar; `iso` its open in UTC */
const bar = (tf: string, t: string, iso: string, c: number, seq = 1, extra: Partial<LiveBar> = {}): LiveBar =>
  ({ tf, t, b:Date.parse(iso) / 1000, o:c - 5, h:c + 5, l:c - 10, c, v:1000, st:'live', seq, p:null, e:null, ...extra });
const open = (iso: string) => Date.parse(iso) / 1000;
const row = (d: string, o: number, h: number, l: number, c: number, v: number | null = 100): PriceRowLike => ({ d, o, h, l, c, v });

describe('candle keys and the hand-off rule', () => {
  it('keys a daily bar by its session date on the exchange clock and an intraday bar by its open (WIB)', () => {
    expect(liveKey(bar('D', 'BBRI', '2026-12-10T02:00:00Z', 1), WIB)).toBe('2026-12-10');
    expect(liveKey(bar('D', 'BBRI', '2026-12-10T17:30:00Z', 1), WIB)).toBe('2026-12-11');   // 00:30 WIB is the next day
    expect(liveKey(bar('15m', 'BBRI', '2026-12-10T02:15:00Z', 1), WIB)).toBe('2026-12-10T09:15');
  });
  it('takes only the bars after the newest stored candle, oldest first (storage wins)', () => {
    const stored = [{ d:'2026-12-08' }, { d:'2026-12-09' }];
    const live = [bar('D', 'BBRI', '2026-12-10T02:00:00Z', 4110, 1, { p:open('2026-12-09T02:00:00Z') }), bar('D', 'BBRI', '2026-12-09T02:00:00Z', 9999)];
    const rows = handOff(stored, live, b => liveKey(b, WIB));
    expect(rows.map(r => r.d)).toEqual(['2026-12-10']);
    expect(rows[0]).toEqual({ d:'2026-12-10', o:4105, h:4115, l:4100, c:4110, v:1000 });
    expect(handOff([], live, b => liveKey(b, WIB)).map(r => r.d)).toEqual(['2026-12-09', '2026-12-10']);
  });
  it('joins the live bars only when they are a chain from the newest stored candle (solution B, ERRORS M667)', () => {
    const key = (b: LiveBar) => liveKey(b, WIB), stored = '2026-12-10T15:45';
    const b15 = (hhmm: string, p: string | null) =>
      bar('15m', 'BBRI', `2026-12-11T${hhmm}:00Z`, 4100, 1, { p:p === null ? null : open(p) });
    // 15:45 WIB (08:45Z) of the stored day is the newest stored bar; the next session's first bar links to it, also when
    // Redis no longer holds the stored day's bars (two-day TTL over a weekend)
    const next = [b15('02:00', '2026-12-10T08:45:00Z'), b15('02:15', '2026-12-11T02:00:00Z')];
    expect(joinCheck(stored, next, key)).toBeNull();
    expect(handOff([{ d:stored }], next, key).map(r => r.d)).toEqual(['2026-12-11T09:00', '2026-12-11T09:15']);
    // the first bar links to a bar newer than the stored ones: bars between are not in the feed (the stored prices lag)
    expect(joinCheck('2026-12-10T15:30', next, key)).toBe('behind');
    // a reconnect after a gap: 09:45 has no link, or links to a bar the page does not hold (09:30 missed)
    const gap = [...next, b15('02:45', null)];
    expect(joinCheck(stored, gap, key)).toBe('gap');
    expect(joinCheck(stored, [...next, b15('02:45', '2026-12-11T02:30:00Z')], key)).toBe('gap');
    // UD226 (a): the bars before the hole stay, also on a reload (handOff); the bars after it are not drawn
    expect(handOff([{ d:stored }], gap, key).map(r => r.d)).toEqual(['2026-12-11T09:00', '2026-12-11T09:15']);
    expect(joinPart(stored, gap, key).joined.map(b => key(b))).toEqual(['2026-12-11T09:00', '2026-12-11T09:15']);
    const later = [...next, b15('02:45', '2026-12-11T02:30:00Z'), b15('03:00', '2026-12-11T02:45:00Z')];
    expect(joinPart(stored, later, key)).toEqual({ joined:next, refusal:'gap' });
    // nothing joins when the first bar has no link or the stored prices are behind
    expect(joinCheck(stored, [b15('02:00', null)], key)).toBe('gap');
    expect(handOff([{ d:stored }], [b15('02:00', null), ...next.slice(1)], key)).toEqual([]);
    expect(handOff([{ d:'2026-12-10T15:30' }], next, key)).toEqual([]);
    // nothing after the stored candles: nothing to refuse
    expect(joinCheck('2026-12-11T09:15', next, key)).toBeNull();
    expect(storedDay('2026-12-10')).toBe('Thu 10 Dec');
    expect(storedDay('2026-12-10T15:45')).toBe('Thu 10 Dec 15:45');
  });
  it('streams the daily bars for a daily, weekly or monthly chart, its own timeframe for an intraday one it carries', () => {
    expect(['D', 'W', 'M'].map(t => feedTimeframe(t as any))).toEqual(['D', 'D', 'D']);
    expect(feedTimeframe('15m')).toBe('15m');
    expect(feedTimeframe('30m')).toBeNull();                           // not one of the stream's timeframes
    // an instrument of the asset door has its own source's (EXEC-CRYPTO-PAGES T3)
    expect(['30m', '15m', 'W', '2h'].map(t => feedTimeframe(t as any, 'CRYPTO:BTC'))).toEqual(['30m', '15m', 'D', null]);
  });
});

describe('the bars the page holds', () => {
  it('keeps each bar\'s highest seq: a late or repeated change never undoes a newer one', () => {
    const s = new LiveStore();
    expect(s.offer(bar('D', 'BBRI', '2026-12-10T02:00:00Z', 4110, 5))).toBe(true);
    expect(s.offer(bar('D', 'BBRI', '2026-12-10T02:00:00Z', 4000, 4))).toBe(false);          // older
    expect(s.offer(bar('D', 'BBRI', '2026-12-10T02:00:00Z', 4110, 6))).toBe(false);          // newer, nothing drawn changed
    expect(s.offer(bar('D', 'BBRI', '2026-12-10T02:00:00Z', 4120, 7))).toBe(true);
    expect(s.bars('D', 'BBRI').map(b => [b.c, b.seq])).toEqual([[4120, 7]]);
    expect(s.offer(bar('D', 'BBRI', '2026-12-10T02:00:00Z', 4120, 8, { p:5 }))).toBe(true);   // only its link changed
  });
  it('accepts only the gateway\'s shape', () => {
    expect(asBar({ tf:'D', t:'BBRI', b:1, o:1, h:1, l:1, c:1, v:null, st:'closed', seq:1 })?.st).toBe('closed');
    expect(asBar({ tf:'D', t:'BBRI', b:2, o:1, h:1, l:1, c:1, v:null, seq:1, p:1 })?.p).toBe(1);
    expect(asBar({ tf:'D', t:'BBRI', b:2, o:1, h:1, l:1, c:1, v:null, seq:1, p:'1' })?.p).toBeNull();
    expect(asBar({ tf:'D', t:'BBRI', b:1, o:1, h:1, l:1, c:'1', v:null, seq:1 })).toBeNull();
    expect(asBar({ tf:'D', t:'BBRI', b:1, o:1, h:1, l:1, c:NaN, v:null, seq:1 })).toBeNull();
  });
  it('reads complete server-sent events and keeps the unfinished rest', () => {
    const { events, rest } = sseEvents('retry: 2000\r\n\r\n: comment\nevent: bars\nid: 7\ndata: [1,\ndata: 2]\n\nevent: ping\ndata: {"wor');
    expect(events).toEqual([{ event:'bars', data:'[1,\n2]', id:'7' }]);
    expect(rest).toBe('event: ping\ndata: {"wor');
  });
});

describe('what a live change does to the candles', () => {
  const D = ['2026-12-08', '2026-12-09', '2026-12-10'];
  const at = (keys: string[]) => new Map(keys.map((k, i) => [k, i]));
  it('changes the candle the chart has, in place, from the bar\'s newest state', () => {
    const daily = [row('2026-12-08', 1, 1, 1, 1), row('2026-12-09', 1, 1, 1, 1), row('2026-12-10', 4100, 4110, 4090, 4100)];
    const plan = planCandles([bar('D', 'BBRI', '2026-12-10T02:00:00Z', 4120, 3), bar('D', 'BBRI', '2026-12-10T02:00:00Z', 4130, 4)],
      { keys:D, at:at(D), tf:'D', storedLast:'2026-12-09', offset:WIB, daily });
    expect(plan).toEqual({ changes:[{ i:2, o:4125, h:4135, l:4120, c:4130, v:1000 }], rebuild:false });
    expect(daily[2].c).toBe(4130);                                     // the row a later build or IHSG reads
  });
  it('never draws a bar of the newest stored candle or an older one', () => {
    const plan = planCandles([bar('D', 'BBRI', '2026-12-09T02:00:00Z', 1)], { keys:D, at:at(D), tf:'D', storedLast:'2026-12-09', offset:WIB });
    expect(plan).toEqual({ changes:[], rebuild:false });
  });
  it('asks for a build when a bar opens a candle the chart does not have', () => {
    const K = ['2026-12-10T09:00', '2026-12-10T09:15'];
    const plan = planCandles([bar('15m', 'BBRI', '2026-12-10T02:15:00Z', 10), bar('15m', 'BBRI', '2026-12-10T02:30:00Z', 11)],
      { keys:K, at:at(K), tf:'15m', storedLast:'2026-12-09T16:00', offset:WIB });
    expect(plan.changes.map(c => c.i)).toEqual([1]);
    expect(plan.rebuild).toBe(true);
  });
  it('changes an earlier intraday candle too (a late change of the candle before the newest)', () => {
    const K = ['2026-12-10T09:00', '2026-12-10T09:15'];
    const plan = planCandles([bar('15m', 'BBRI', '2026-12-10T02:00:00Z', 9)], { keys:K, at:at(K), tf:'15m', storedLast:'', offset:WIB });
    expect(plan.changes).toEqual([{ i:0, o:4, h:14, l:-1, c:9, v:1000 }]);
  });
  it('builds a week again from its sessions, the live one changed in place', () => {
    // weekly candles keyed by their first session: the week of Mon 30 Nov and the week of Mon 7 Dec (Mon 7 … Thu 10)
    const W = ['2026-11-30', '2026-12-07'];
    const daily = [row('2026-12-04', 1, 1, 1, 1), row('2026-12-07', 100, 120, 95, 110, 10), row('2026-12-08', 110, 130, 105, 125, 20),
      row('2026-12-09', 125, 126, 90, 100, null), row('2026-12-10', 100, 101, 99, 100, 5)];
    const plan = planCandles([{ ...bar('D', 'BBRI', '2026-12-10T02:00:00Z', 140), o:100, h:150, l:99, v:7 }],
      { keys:W, at:at(W), tf:'W', storedLast:'2026-12-09', offset:WIB, daily });
    expect(plan).toEqual({ changes:[{ i:1, o:100, h:150, l:90, c:140, v:37 }], rebuild:false });
  });
  it('asks for a build for a new session of a week or month (its row is not among the candles\' sessions)', () => {
    const W = ['2026-12-07'], daily = [row('2026-12-07', 1, 1, 1, 1)];
    expect(planCandles([bar('D', 'BBRI', '2026-12-08T02:00:00Z', 1)], { keys:W, at:at(W), tf:'W', storedLast:'2026-12-07', offset:WIB, daily }).rebuild).toBe(true);
    const M = ['2026-12-01'], mdaily = [row('2026-12-01', 1, 1, 1, 1), row('2026-12-10', 5, 9, 4, 8, null)];
    expect(planCandles([{ ...bar('D', 'BBRI', '2026-12-10T02:00:00Z', 6), v:null }], { keys:M, at:at(M), tf:'M', storedLast:'2026-12-09', offset:WIB, daily:mdaily }))
      .toEqual({ changes:[{ i:0, o:1, h:11, l:-4, c:6, v:100 }], rebuild:false });   // a session without volume adds none
  });
  it('colours a volume bar by its own candle and marks a candle without volume', () => {
    expect(volumePoint({ d:'x', o:1, c:2, v:5 })).toEqual({ time:'x', value:5, color:'rgba(0,150,109,.48)' });
    expect(volumePoint({ d:'x', o:2, c:1, v:null })).toEqual({ time:'x', value:0, color:'rgba(235,57,69,.48)', none:true });
  });
});

describe('the badge', () => {
  const at = Date.parse('2026-12-10T03:42:13Z');                     // 10:42:13 WIB
  it('says the delay and the time of the last change, and live only without a delay (SY14 A)', () => {
    expect(wibTime(at)).toBe('10:42:13');
    expect(badgeText({ status:'live', delay:{ BBRI:600 }, changedAt:{ BBRI:at } }, 'BBRI', null, '', '', at)).toBe('Delayed 10 min · updated 10:42 WIB');
    expect(badgeText({ status:'live', delay:{ BBRI:600 }, changedAt:{} }, 'BBRI', null, '', '', at)).toBe('Delayed 10 min');
    expect(badgeText({ status:'live', delay:{ BBRI:0 }, changedAt:{ BBRI:at } }, 'BBRI', null, '', '', at)).toBe('Live · updated 10:42:13 WIB');
    // a market on another clock says its own (a coin's chart is in UTC), the day too when it is not today there
    const UTC = { zone:'UTC', word:'UTC' }, coin = { delay:{ 'CRYPTO:BTC':0 }, changedAt:{ 'CRYPTO:BTC':at } };
    expect(badgeText({ status:'live', ...coin }, 'CRYPTO:BTC', null, '', '', at, UTC)).toBe('Live · updated 03:42:13 UTC');
    expect(badgeText({ status:'paused', ...coin }, 'CRYPTO:BTC', null, '', '', at + 86400_000, UTC)).toBe('Live data paused · last update 10 Dec 03:42:13 UTC');
  });
  it('says paused when the worker or the stream stopped, and nothing for a ticker the stream does not carry', () => {
    expect(badgeText({ status:'retrying', delay:{ BBRI:600 }, changedAt:{ BBRI:at } }, 'BBRI', null, '', '', at)).toBe('Live data paused · last update 10:42:13 WIB');
    expect(badgeText({ status:'paused', delay:{ BBRI:null }, changedAt:{} }, 'BBRI', null, '', '', at)).toBeNull();
    expect(badgeText({ status:'off', delay:{ BBRI:600 }, changedAt:{ BBRI:at } }, 'BBRI', null, '', '', at)).toBeNull();
    expect(badgeText({ status:'connecting', delay:{}, changedAt:{} }, 'BBRI', null, '', '', at)).toBeNull();
    // solution B: the live bars do not join the stored candles
    const live = { status:'live' as const, delay:{ BBRI:600 }, changedAt:{ BBRI:at } };
    expect(badgeText(live, 'BBRI', 'behind', '2026-12-09')).toBe('Live off · stored prices end Wed 09 Dec; back after the next price update');
    expect(badgeText(live, 'BBRI', 'gap', '2026-12-10T15:45')).toBe('Live off · live feed missed bars; back after the next price update');
    expect(badgeText(live, 'BBRI', 'gap', '2026-12-10T15:45', '2026-12-11T09:15', at))
      .toBe('Live stopped at Fri 11 Dec 09:15 · live feed missed bars; back after the next price update');
    expect(badgeText({ ...live, status:'retrying' }, 'BBRI', 'gap', '', '', at)).toBe('Live data paused · last update 10:42:13 WIB');
  });
  it('names the day when the feed last changed on another one: a page opened on a holiday does not read as current (ERRORS M1098)', () => {
    const next = Date.parse('2026-12-11T02:00:00Z');
    expect(badgeText({ status:'live', delay:{ BBRI:600 }, changedAt:{ BBRI:at } }, 'BBRI', null, '', '', next)).toBe('Delayed 10 min · updated 10 Dec 10:42 WIB');
    expect(badgeText({ status:'paused', delay:{ BBRI:600 }, changedAt:{ BBRI:at } }, 'BBRI', null, '', '', next)).toBe('Live data paused · last update 10 Dec 10:42:13 WIB');
  });
});

/* ---- the feed against a fake gateway ---- */
type Answer = { status: number; events?: string[]; hold?: boolean; headers?: Record<string, string> };
function gateway(answers: Answer[]) {
  const calls: string[] = [], sleeps: number[] = [];
  const enc = new TextEncoder();
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    calls.push(url);
    const a = answers.shift() || { status:200, events:[], hold:true };
    if (a.status !== 200) return new Response('{}', { status:a.status, headers:a.headers });
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        for (const e of a.events || []) c.enqueue(enc.encode(e));
        if (!a.hold) c.close();
        init.signal?.addEventListener('abort', () => { try { c.close() } catch { /* closed */ } });
      }
    });
    return new Response(body, { status:200, headers:{ 'Content-Type':'text/event-stream' } });
  });
  const sleep = vi.fn(async (ms: number) => { sleeps.push(ms) });
  return { fetch, sleep, calls, sleeps };
}
const ev = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
const wire = (tf: string, t: string, iso: string, c: number, seq: number) => ({ ...bar(tf, t, iso, c, seq) });
const settle = () => new Promise(r => setTimeout(r, 5));

describe('the feed', () => {
  it('opens one stream for the chart, takes its snapshot and its changes, and keeps the stream for the same request', async () => {
    const g = gateway([{ status:200, hold:true, events:[
      ev('snapshot', { tf:'D', bars:[wire('D', 'BBRI', '2026-12-10T02:00:00Z', 4110, 1)], delay_s:{ BBRI:600, IHSG:600 }, worker:true, live:true }),
      ev('bars', [wire('D', 'BBRI', '2026-12-10T02:00:00Z', 4120, 2), wire('D', 'GOTO', '2026-12-10T02:00:00Z', 1, 1)]) ] }]);
    const f = new LiveFeed({ fetch:g.fetch as any, sleep:g.sleep });
    const seen: number[] = [];
    f.onBars(b => seen.push(...b.map(x => x.c)));
    f.chart('D', 'BBRI');
    await f.ready(1000);
    await settle();
    expect(g.calls[0]).toMatch(/^\/api\/v1\/live\/bars\?tf=D&tickers=BBRI%2CIHSG$/);
    expect(seen).toEqual([4110, 4120]);                               // GOTO is not asked for: dropped
    expect(f.state.status).toBe('live');
    expect(f.state.delay).toEqual({ BBRI:600, IHSG:600 });
    f.chart('D', 'BBRI');                                             // the same request: the open stream stays
    expect(g.fetch).toHaveBeenCalledTimes(1);
    f.assets(['GOTO']);                                               // an added asset: one stream with it
    await settle();
    expect(g.calls[1]).toContain('tickers=BBRI%2CIHSG%2CGOTO');
    f.stop();
  });
  it('streams a coin with its own benchmark, the added assets after it, and says which chart it is on (EXEC-CRYPTO-PAGES T3)', async () => {
    const g = gateway([]), f = new LiveFeed({ fetch:g.fetch as any, sleep:g.sleep }), tickers = () => decodeURIComponent(g.calls.at(-1)!.split('tickers=')[1]);
    f.chart('30m', 'CRYPTO:ETH', 'CRYPTO:BTC'); await settle();
    expect([tickers(), f.on('30m', 'CRYPTO:ETH'), f.on('D', 'CRYPTO:ETH'), f.on('30m', 'CRYPTO:BTC')]).toEqual(['CRYPTO:ETH,CRYPTO:BTC', true, false, false]);
    f.assets(['CRYPTO:BTC', 'BBCA', 'CRYPTO:ETH']); await settle();
    expect(tickers()).toBe('CRYPTO:ETH,CRYPTO:BTC,BBCA');
    f.chart('30m', 'CRYPTO:ETH', 'CRYPTO:BTC'); await settle();
    expect(g.calls.length).toBe(2);                                   // the same chart again: the open stream stays, the asset too
    f.chart('30m', 'CRYPTO:BTC', null); await settle();
    expect(tickers()).toBe('CRYPTO:BTC');
    f.stop();
  });
  it('dates a snapshot by the feed (at_ms), a change that follows by the page (ERRORS M1098)', async () => {
    const at = Date.parse('2026-12-23T09:14:00Z'), now = Date.parse('2026-12-24T16:39:00Z');
    const snap = ev('snapshot', { tf:'D', bars:[wire('D', 'BBRI', '2026-12-10T02:00:00Z', 4110, 1)], delay_s:{ BBRI:600 }, at_ms:{ BBRI:at, IHSG:null }, worker:true, live:true });
    const quiet = gateway([{ status:200, hold:true, events:[snap] }]), f = new LiveFeed({ fetch:quiet.fetch as any, sleep:quiet.sleep, now:() => now });
    f.chart('D', 'BBRI'); await f.ready(1000); await settle();
    expect(badgeText(f.state, 'BBRI', null, '', '', now)).toBe('Delayed 10 min · updated 23 Dec 16:14 WIB');
    f.stop();
    const busy = gateway([{ status:200, hold:true, events:[snap, ev('bars', [wire('D', 'BBRI', '2026-12-10T02:00:00Z', 4120, 2)])] }]), h = new LiveFeed({ fetch:busy.fetch as any, sleep:busy.sleep, now:() => now });
    h.chart('D', 'BBRI'); await h.ready(1000); await settle();
    expect(h.state.changedAt.BBRI).toBe(now);
    h.stop();
  });
  it('stops for good on a refusal: the account or the site has no live prices', async () => {
    const g = gateway([{ status:403 }]);
    const f = new LiveFeed({ fetch:g.fetch as any, sleep:g.sleep });
    f.chart('D', 'BBRI');
    await f.ready(1000); await settle();
    expect(f.state.status).toBe('off');
    f.chart('15m', 'BBRI');
    await settle();
    expect(g.fetch).toHaveBeenCalledTimes(1);
    expect(g.sleeps).toEqual([]);
  });
  it('connects again at once on the gateway\'s renewal, and waits after a refusal for too many streams', async () => {
    const g = gateway([{ status:200, events:[ev('snapshot', { bars:[], delay_s:{}, worker:true }), ev('end', { reason:'renew' })] },
      { status:429, headers:{ 'Retry-After':'45' } }, { status:200, hold:true, events:[ev('snapshot', { bars:[], delay_s:{}, worker:false })] }]);
    const f = new LiveFeed({ fetch:g.fetch as any, sleep:g.sleep });
    f.chart('D', 'BBRI');
    for (let k = 0; k < 20 && g.fetch.mock.calls.length < 3; k++) await settle();
    expect(g.fetch).toHaveBeenCalledTimes(3);
    expect(g.sleeps.length).toBe(1);
    expect(Math.floor(g.sleeps[0] / 1000)).toBe(45);                 // the 429's Retry-After (and up to 0.5 s of jitter)
    await settle();
    expect(f.state.status).toBe('paused');                            // the worker is not writing
    f.stop();
  });
  it('waits what a 429 names, within 1 s and 10 minutes, else 30 s', () => {
    const r = (v?: string) => ({ headers:new Headers(v == null ? {} : { 'Retry-After':v }) });
    expect([r('45'), r('0.2'), r('99999'), r(), r('soon')].map(retryAfterMs)).toEqual([45_000, 1000, 600_000, 30_000, 30_000]);
  });
  it('backs off, doubling, while the stream keeps breaking; a signed-out end stops it', async () => {
    const g = gateway([{ status:502 }, { status:502 }, { status:200, events:[ev('end', { reason:'signed_out' })] }]);
    const f = new LiveFeed({ fetch:g.fetch as any, sleep:g.sleep });
    f.chart('D', 'BBRI');
    for (let k = 0; k < 20 && g.fetch.mock.calls.length < 3; k++) await settle();
    await settle();
    expect(g.sleeps.map(s => Math.floor(s / 1000))).toEqual([2, 4]);  // 2 s, then 4 s (and up to 0.5 s of jitter)
    expect(f.state.status).toBe('off');
    expect(g.fetch).toHaveBeenCalledTimes(3);
  });
  // UD719 (the user 2026-12-26): a timeframe or a ticker that comes back starts from the bars it had (until then the store was emptied)
  const snap = (tf: string, t: string, iso: string, c: number, seq = 1) => ({ status:200, hold:true, events:[ev('snapshot', { bars:[wire(tf, t, iso, c, seq)], delay_s:{}, worker:true })] });
  it('keeps the bars of a timeframe it leaves, and says whether a candle can have opened since', async () => {
    const g = gateway([snap('5m', 'BBRI', '2026-12-10T02:00:00Z', 1), snap('15m', 'BBRI', '2026-12-10T02:00:00Z', 1)]);
    let now = Date.parse('2026-12-10T02:03:00Z');
    const f = new LiveFeed({ fetch:g.fetch as any, sleep:g.sleep, now:() => now });
    f.chart('5m', 'BBRI');
    expect(f.upToDate('5m', 'BBRI')).toBe(false);                     // never followed: the chart waits for the snapshot
    await f.ready(1000); await settle();
    f.chart('15m', 'BBRI');
    expect(f.store.bars('5m', 'BBRI').length).toBe(1);
    now += 60_000; expect(f.upToDate('5m', 'BBRI')).toBe(true);        // 02:04, the candle of 02:00 is still the newest
    now += 60_000; expect(f.upToDate('5m', 'BBRI')).toBe(false);       // 02:05: the next one may be there
    expect(f.upToDate('15m', 'BBRI')).toBe(false);                    // followed now, its snapshot not here yet
    f.stop();
  });
  it('a stream that never answered, or a ticker it did not carry, was not followed', async () => {
    const g = gateway([{ status:502 }]), now = Date.parse('2026-12-10T02:03:00Z');
    const f = new LiveFeed({ fetch:g.fetch as any, sleep:g.sleep, now:() => now });
    f.chart('D', 'BBRI'); await settle(); f.stop();
    expect([f.upToDate('D', 'BBRI'), f.upToDate('D', 'ANTM')]).toEqual([false, false]);
  });
  it('a snapshot takes the place of older bars, so no hole stands between a visit and the next', () => {
    const s = new LiveStore(), at = (m: number, seq = 1) => ({ ...bar('5m', 'BBRI', '2026-12-10T02:00:00Z', 1, seq), b:open('2026-12-10T02:00:00Z') + m * 60 });
    [0, 5, 10].forEach(m => s.offer(at(m)));
    s.offer(bar('5m', 'ANTM', '2026-12-10T01:00:00Z', 1));
    s.trim([at(30, 2), at(35, 2)]); [30, 35].forEach(m => s.offer(at(m, 2)));
    expect(s.bars('5m', 'BBRI').map(b => (b.b - open('2026-12-10T02:00:00Z')) / 60)).toEqual([30, 35]);
    expect(s.bars('5m', 'ANTM').length).toBe(1);                      // not in the snapshot: left as it is
  });
  it('holds a bounded number of series, the ones asked for last', () => {
    const s = new LiveStore();
    for (let i = 0; i < SERIES_KEPT + 6; i++) { s.offer(bar('D', `T${i}`, '2026-12-10T02:00:00Z', 1)); s.keep([`D|T0`, `D|T${i}`]) }
    const held = Array.from({ length:SERIES_KEPT + 6 }, (_, i) => i).filter(i => s.bars('D', `T${i}`).length);
    expect(held.length).toBe(SERIES_KEPT); expect(held[0]).toBe(0); expect(held.at(-1)).toBe(SERIES_KEPT + 5);
  });
  it('knows a timeframe\'s length from its name', () => { expect(['5m', '30m', '4h', 'D', 'W', ''].map(timeframeMs)).toEqual([300_000, 1_800_000, 14_400_000, 0, 0, 0]) });
});

// EXEC-SYNC-15DES SY1b (the user 2026-12-15: "Ok A saja."): today's daily candle once an hour for a visitor.
describe('the hourly candle', () => {
  const hourlyGateway = (answers: { status: number; body?: unknown }[]) => {
    const calls: string[] = [], sleeps: number[] = [];
    let k = 0;
    const fetch = vi.fn(async (url: string) => {
      calls.push(url);
      const a = answers[Math.min(k++, answers.length - 1)];
      return new Response(a.body === undefined ? '' : JSON.stringify(a.body), { status:a.status, headers:{ 'Content-Type':'application/json' } });
    });
    const sleep = vi.fn(async (ms: number) => { sleeps.push(ms); await new Promise(r => setTimeout(r, 1)) });
    return { fetch, sleep, calls, sleeps };
  };
  it('asks the hourly route for the tickers the principal holds only, takes the candle, and asks again at next_at', async () => {
    const now = Date.parse('2026-12-10T05:25:00Z');
    const asOf = Date.parse('2026-12-10T05:00:00Z') / 1000;
    const g = hourlyGateway([{ status:200, body:{ tf:'D', as_of:asOf, next_at:asOf + 4800, bars:[wire('D', 'BBCA', '2026-12-10T02:00:00Z', 9100, asOf)] } }]);
    const f = new LiveFeed({ fetch:g.fetch as any, sleep:g.sleep, now:() => now });
    f.setMode(true);
    f.setHolds(t => t === 'BBCA');                                    // a visitor's plan: BBCA only, no IHSG
    const seen: number[] = [];
    f.onBars(b => seen.push(...b.map(x => x.c)));
    f.chart('D', 'BBCA');
    await f.ready(1000); await settle();
    expect(g.calls[0]).toBe('/api/v1/live/hourly?tickers=BBCA');      // never IHSG: it would be refused
    expect(seen).toEqual([9100]);
    expect(f.state.hourly).toEqual({ asOf, nextAt:asOf + 4800 });
    expect(g.sleeps[0]).toBeGreaterThanOrEqual((asOf + 4800) * 1000 - now);   // the next ask at next_at, not before
    expect(badgeText(f.state, 'BBCA')).toBe(`Hourly · prices as of ${wibTime(asOf * 1000)} WIB`);
    f.chart('15m', 'BBCA');                                           // an intraday chart: no hourly candle
    expect(f.state.status).toBe('off');
    f.stop();
  });
  it('stops for good on a refusal, and holds a stream to the tickers the principal holds too', async () => {
    const g = hourlyGateway([{ status:404 }]);
    const f = new LiveFeed({ fetch:g.fetch as any, sleep:g.sleep });
    f.setMode(true);
    f.chart('D', 'BBCA');
    await f.ready(1000); await settle();
    expect(f.state.status).toBe('off');
    f.chart('D', 'BBCA');
    await settle();
    expect(g.fetch).toHaveBeenCalledTimes(1);
    const s = hourlyGateway([{ status:403 }]);
    const streamed = new LiveFeed({ fetch:s.fetch as any, sleep:s.sleep });
    streamed.setHolds(t => t === 'BBCA');                              // Free at the release: BBCA only
    streamed.chart('D', 'BBCA');
    await settle();
    expect(s.calls[0]).toMatch(/^\/api\/v1\/live\/bars\?tf=D&tickers=BBCA$/);
    streamed.stop();
  });
});
