/* UD715, UD720 (the user 2026-12-26): the price in an EDGE tab is the live price, the chart's own for the tab that is shown and one stream of the
   strip's for the tabs behind it (shared/strip-live.ts); how a price changes, way 8 (shared/roll-price.ts); the figures the Terminal says (app/tab.ts) */
import { describe, expect, it } from 'vitest';
import { dayOfBar, quoteOnBars, StripLive, TABS_URL, type DayBar } from '../../../shared/strip-live';
import { changedAt, priceCells, rollMs } from '../../../shared/roll-price';
import { validQuote, Workspace } from '../../../shared/workspace-tabs';
import { quoteAt, quoteOf } from '../../src/app/tab';

const DAY = 86400, at = (d: string) => Date.parse(`${d}T00:00:00Z`) / 1000;
const bar = (t: string, d: string, c: number, seq = 1, p: number | null = at(d) - DAY): DayBar => ({ t, b:at(d), c, p, seq });

describe('a tab\'s figures on the live daily bars', () => {
  const q = { d:'2026-12-25', c:100, pd:'2026-12-24', pc:80, s:'2026-12-25' };
  it('a day after the published prices is measured against the published close of the day before', () => {
    expect(quoteOnBars(q, [bar('X', '2026-12-26', 110)])).toEqual({ d:'2026-12-26', c:110, pd:'2026-12-25', pc:100, s:'2026-12-25' });
  });
  it('the published close is final: a bar of that day or an older one changes nothing', () => {
    expect(quoteOnBars(q, [bar('X', '2026-12-25', 999)])).toBeNull();
    expect(quoteOnBars(q, [bar('X', '2026-12-24', 999)])).toBeNull();
    expect(quoteOnBars({ ...q, s:undefined }, [bar('X', '2026-12-25', 999)])).toBeNull();       // figures kept before `s`: that day's close is taken as final
    expect(quoteOnBars(q, [])).toBeNull();
  });
  it('the live day goes on; the next day takes the feed\'s own close of the day before, newer than the one the tab last heard', () => {
    const live = { d:'2026-12-26', c:110, pd:'2026-12-25', pc:100, s:'2026-12-25' };
    expect(quoteOnBars(live, [bar('X', '2026-12-26', 111)])).toEqual({ ...live, c:111 });
    expect(quoteOnBars(live, [bar('X', '2026-12-26', 110)])).toBe(live);
    expect(quoteOnBars(live, [bar('X', '2026-12-26', 120), bar('X', '2026-12-27', 90)])).toEqual({ d:'2026-12-27', c:90, pd:'2026-12-26', pc:120, s:'2026-12-25' });
  });
  it('never a change across two sessions: a day whose close before is not known leaves the tab as it is', () => {
    expect(quoteOnBars(q, [bar('X', '2026-12-28', 90)])).toBeNull();
    expect(quoteOnBars(q, [bar('X', '2026-12-28', 90, 1, null)])).toBeNull();
    // after a weekend the exchange's bar links to Friday
    expect(quoteOnBars({ ...q, d:'2026-12-18', s:'2026-12-18', pd:'2026-12-17' }, [bar('X', '2026-12-21', 90, 1, at('2026-12-18'))])).toMatchObject({ pd:'2026-12-18', pc:100, c:90 });
  });
  it('a coin\'s day opens at 00:00 UTC, a share\'s at 09:00 WIB: both are that date', () => {
    expect([dayOfBar(at('2026-12-26')), dayOfBar(Date.parse('2026-12-28T02:00:00Z') / 1000)]).toEqual(['2026-12-26', '2026-12-28']);
  });
});

describe('the strip\'s one stream', () => {
  const settle = () => new Promise(r => setTimeout(r, 0));
  const stream = (events: [string, unknown][], end = false) => new Response(new ReadableStream({ start(c) {
    c.enqueue(new TextEncoder().encode(events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join(''))); if (end) c.close() } }), { status:200 });
  const wire = (t: string, d: string, c: number, seq = 1) => ({ tf:'D', t, b:at(d), o:c, h:c, l:c, c, v:1, st:'live', seq, p:at(d) - DAY, e:null });
  const made = (answers: (() => Response)[]) => {
    const got: [string, number][] = [], asked: string[] = [], waits: number[] = [];
    const live = new StripLive((t, bars) => got.push([t, bars.sort((a, b) => a.b - b.b).at(-1)!.c]), async url => { asked.push(decodeURIComponent(url)); const f = answers.shift(); if (!f) return new Promise(() => {}); return f() },
      async ms => { waits.push(ms) });
    return { live, got, asked, waits };
  };
  it('is asked once for the same tickers, a share first, and says each ticker\'s newest close', async () => {
    const m = made([() => stream([['snapshot', { bars:[wire('BBCA', '2026-12-26', 8000), wire('CRYPTO:BTC', '2026-12-26', 5)] }], ['ping', {}], ['bars', [wire('CRYPTO:BTC', '2026-12-26', 6, 2), wire('BBCA', '2026-12-26', 8000, 2)]], ['bars', [wire('CRYPTO:BTC', '2026-12-26', 4, 1)]]])]);
    m.live.want(['CRYPTO:BTC', 'BBCA', 'CRYPTO:BTC']); m.live.want(['BBCA', 'CRYPTO:BTC']);
    await settle(); await settle();
    expect(m.asked).toEqual([`${TABS_URL}BBCA,CRYPTO:BTC`]);
    expect(m.got).toEqual([['BBCA', 8000], ['CRYPTO:BTC', 5], ['CRYPTO:BTC', 6]]);      // the same close and an older state are no change
    expect(m.live.held('CRYPTO:BTC').map(b => b.c)).toEqual([6]);
    m.live.stop();
  });
  it('a refusal is not asked again until the account changes; nothing wanted asks nothing', async () => {
    const m = made([() => new Response('', { status:403 }), () => stream([])]);
    m.live.want([]); m.live.want(['BBCA']); await settle(); await settle();
    m.live.want(['BBCA', 'ANTM']); await settle();
    expect(m.asked).toHaveLength(1);
    m.live.again(); m.live.want(['BBCA']); await settle();
    expect(m.asked).toHaveLength(2); m.live.stop();
  });
  it('is made again after an error, waiting longer each time, at once at the gateway\'s own renewal, and a 429 names its wait', async () => {
    const m = made([() => new Response('', { status:502 }), () => new Response('', { status:503 }), () => new Response('', { status:429, headers:{ 'Retry-After':'45' } }), () => stream([['end', { reason:'renew' }]])]);
    m.live.want(['BBCA']); for (let i = 0; i < 12; i++) await settle();
    expect(m.asked).toHaveLength(5);
    expect(m.waits.map(w => Math.floor(w / 1000))).toEqual([2, 4, 45]);
    m.live.stop();
  });
});

describe('how a price changes (way 8)', () => {
  it('only the digits that changed move; a longer number moves none', () => {
    expect(changedAt('0.2309', '0.2321')).toEqual([4, 5]);
    expect(changedAt('96,412.35', '96,412.35')).toEqual([]);
    expect(changedAt('99,999', '100,000')).toBeNull();
  });
  it('ends before the next change is due, never too fast to see', () => {
    expect([rollMs(Infinity), rollMs(300), rollMs(50)]).toEqual([320, 240, 140]);
  });
  it('is one cell a character, and its text is the price', () => {
    expect(priceCells('8,1').replace(/<[^>]+>/g, '')).toBe('8,1');
    expect(priceCells('8,1').match(/ws-c/g)).toHaveLength(3);
  });
});

describe('what the Terminal says of its price', () => {
  const daily = [{ c:80 }, { c:100 }], days = ['2026-12-24', '2026-12-25'];
  it('an intraday chart that goes on after the published days says its last candle, the price of its label', () => {
    const M = { tf:'5m', storedDay:'2026-12-25', intraday:{ days, daily }, ohlc:[{ time:'2026-12-25T23:55', close:100 }, { time:'2026-12-26T04:00', close:112 }] };
    expect(quoteOf(M)).toEqual({ d:'2026-12-26', c:112, pd:'2026-12-25', pc:100, s:'2026-12-25' });
    expect(quoteOf({ ...M, ohlc:M.ohlc.slice(0, 1) })).toEqual({ d:'2026-12-25', c:100, pd:'2026-12-24', pc:80, s:'2026-12-25' });
  });
  it('a live price is measured against the newest close before its session', () => {
    const D = { tf:'D', storedDay:'2026-12-25', dailyClose:{ d:[...days, '2026-12-26'], c:[80, 100, 105] } };
    expect(quoteAt(D, '2026-12-26', 107)).toEqual({ d:'2026-12-26', c:107, pd:'2026-12-25', pc:100, s:'2026-12-25' });
    expect(quoteAt(D, '2026-12-27', 90)).toEqual({ d:'2026-12-27', c:90, pd:'2026-12-26', pc:105, s:'2026-12-25' });
    /* ERRORS M1522: a coin on an intraday chart after 00:00 UTC, before the files hold yesterday: against yesterday's close as the chart's own candles have it, not the day before's */
    const coin = { market:{ daysPerWeek:7 }, storedDay:'2026-12-25', intraday:{ days:['2026-12-24', '2026-12-25'], daily:[{ c:80 }, { c:100 }] }, ohlc:[{ time:'2026-12-25 23:00', close:100 }, { time:'2026-12-26 22:00', close:105 }, { time:'2026-12-26 23:00', close:111 }, { time:'2026-12-27 00:00', close:112 }] };
    expect([quoteAt(coin, '2026-12-27', 113), quoteOf(coin)]).toEqual([{ d:'2026-12-27', c:113, pd:'2026-12-26', pc:111, s:'2026-12-25' }, { d:'2026-12-27', c:112, pd:'2026-12-26', pc:111, s:'2026-12-25' }]);
    expect(quoteAt({ ...coin, ohlc:coin.ohlc.slice(0, 1) }, '2026-12-27', 113)).toBeNull();                                        // yesterday is not known: no change rather than one of two days
    expect(quoteAt({ ...coin, market:undefined, ohlc:coin.ohlc.slice(0, 1) }, '2026-12-28', 113)?.pd).toBe('2026-12-25');          // a stock over a weekend
    expect(quoteAt({ market:{ daysPerWeek:7 }, dailyClose:{ d:['2026-12-25', '2026-12-26'], c:[100, 103] } }, '2026-12-27', 113, [{ d:'2026-12-26', c:109 }, { d:'2026-12-27', c:113 }])).toEqual({ d:'2026-12-27', c:113, pd:'2026-12-26', pc:109 });   // the live bar of yesterday as it closed
    expect([quoteAt(D, '2026-12-24', 1), quoteAt({ ...D, fixedIncome:{} }, '2026-12-26', 1), quoteAt(D, '2026-12-26', 0)]).toEqual([null, null, null]);
  });
  it('the tab keeps it, and takes no other ticker\'s', () => {
    const q = { d:'2026-12-26', c:107, pd:'2026-12-25', pc:100, s:'2026-12-25' }, w = new Workspace(() => true, p => p === 'terminal');
    const t = w.open('terminal', 'BBCA')!;
    expect([validQuote({ ...q, s:'x' }), w.quote(t.id, 'BBCA', q), w.quote(t.id, 'BBCA', { ...q }), w.quote(t.id, 'ANTM', q)]).toEqual([{ d:q.d, c:q.c, pd:q.pd, pc:q.pc }, true, false, false]);
    expect(w.save().tabs[0].q).toEqual(q);
  });
});
