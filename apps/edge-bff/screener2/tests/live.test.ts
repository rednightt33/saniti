/* The page's side of the wire: what is sent of a screen, how a refusal reaches the person, and the words of a timeframe. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ask, Cond } from '../src/api.ts';
import { DAY, atTf, fits, seriesKey, unitOf } from '../src/keys.ts';
import { inTf, optT } from '../src/tf.ts';

const cond = (x: Partial<Cond> = {}): Cond => ({ id: 'a', i: 'I02', f: 'n1', op: 'gt', v: 0, v2: null, n: 1, p: { period: 6 }, sh: 0, br: 'YP', two: 0, pick: '', tf: '15m', on: true, td: true, ...x });
const ask: Ask = { logic: 'all', need: 2, conds: [cond()], uni: { only: [], idx: [], sec: [], ind: [], grp: [], cap: [null, null], adv: 1, price: 50, stale: false, brk: false, radar: {}, radar_min: null, radar_day: 0, liquid: false } };
let sent: { url: string; init: any }[] = [], reply: () => Response;
beforeEach(() => { sent = []; vi.stubGlobal('fetch', (url: any, init: any) => { const u = String(url); if (/auth\/session/.test(u)) return Promise.resolve(Response.json({ login: 'owner', csrf: 'c'.repeat(32), csrf_token: 'c'.repeat(32) })); sent.push({ url: u, init }); return Promise.resolve(reply()) }) });
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() });
const mod = () => import('../src/live.ts');

describe('what is sent', () => {
  it('leaves the page\'s own marks out and keeps the timeframe', async () => {
    const { wire } = await mod(), w = wire(ask); expect(w.conds[0]).toEqual({ id: 'a', i: 'I02', f: 'n1', op: 'gt', v: 0, v2: null, n: 1, p: { period: 6 }, sh: 0, br: 'YP', two: 0, pick: '', tf: '15m' }); expect(w.need).toBe(1); expect(wire({ ...ask, logic: 'some' }).need).toBe(2);
    expect(wire({ ...ask, conds: [cond({ g: 'g1' })], uni: { ...ask.uni, not: { idx: ['LQ45'] } } })).toMatchObject({ conds: [{ g: 'g1' }], uni: { not: { idx: ['LQ45'] } } });
    // every other field of a condition goes with it, one that is added later too: left out in silence, the answer would be to another question (ERRORS M1517)
    const all = { ...cond({ g: 'g1', past: 'sd', avg: { k: 'all', n: '' } }), later: 1 } as Cond; expect(Object.keys(all).filter(k => !(k in wire({ ...ask, conds: [all] }).conds[0]))).toEqual(['on', 'td']);
    // and every part of the screen itself: its columns were left out from the day there were any, so none ever came back (ERRORS M2038)
    const whole = { ...ask, shape: 'x', cols: [{ i: 'I13', f: 'n1', p: { period: 2 } }], later: 1 } as Ask; expect(Object.keys(whole).filter(k => !(k in wire(whole)))).toEqual([]);
    reply = () => Response.json({ rows: [], cols: [] }); await (await mod()).api.screen(whole); expect(JSON.parse(sent.at(-1)!.init.body).cols).toEqual([{ i: 'I13', f: 'n1', p: { period: 2 } }]);
  });
  it('writes a time in WIB, and nothing for one it cannot read', async () => { const { wib } = await mod(); expect(wib('2026-12-24T00:42:21Z')).toBe('24 Dec, 07:42 WIB'); expect(wib('')).toBe('') });
});
describe('what comes back', () => {
  it('a company name follows EDGE\'s rule', async () => { reply = () => Response.json([['AADI', 'Pt Adaro Andalan Indonesia Tbk']]); const { api } = await mod(); expect(await api.find('aa')).toEqual([['AADI', 'PT Adaro Andalan Indonesia Tbk']]); expect(sent[0].url).toBe('/api/screener2/v1/find?q=aa') });
  it('a refusal in words is said as it is, an answer without words is not shown raw', async () => {
    const { api } = await mod(); reply = () => Response.json({ error: { code: 'INVALID_SCREEN', field: 'conds[0].v', message: 'Send the number to compare RSI with.' } }, { status: 400 });
    await expect(api.catalog()).rejects.toThrow('Send the number to compare RSI with.'); reply = () => new Response('<html>gateway</html>', { status: 502 }); await expect(api.catalog()).rejects.toThrow(/did not answer/); await expect(api.catalog()).rejects.toBeInstanceOf((await import('../src/api.ts')).Said);
    reply = () => Response.json({ error: { code: 'UNAUTHENTICATED' } }, { status: 401 }); await expect(api.catalog()).rejects.toThrow(/session ended/); reply = () => { throw new TypeError('offline') }; await expect(api.catalog()).rejects.toThrow(/connection/);
  });
});
describe('a service that is starting', () => {
  const busy = () => Response.json({ error: { code: 'SCREENER_NOT_READY', message: 'The Screener is calculating its first table.' } }, { status: 503, headers: { 'Retry-After': '5' } });
  afterEach(() => { vi.useRealTimers() });
  it('is asked again after its own wait, by a read and by a screen, and the page says so', async () => {
    const { api, onPreparing } = await mod(); vi.useFakeTimers(); const told = vi.fn(); onPreparing(told); let n = 0;
    reply = () => ++n < 3 ? busy() : Response.json([['AADI', 'x']]); const found = api.find('aa'); await vi.advanceTimersByTimeAsync(4_900); expect(n).toBe(1); await vi.advanceTimersByTimeAsync(5_200); expect(await found).toHaveLength(1); expect(n).toBe(3); expect(told).toHaveBeenCalledTimes(2);
    n = 0; reply = () => ++n < 2 ? busy() : Response.json([7]); const counted = api.counts([ask]); await vi.advanceTimersByTimeAsync(5_100); expect(await counted).toEqual([7]);
  });
  it('is told in its own words after two minutes; a service that is gone, at once', async () => {
    const { api } = await mod(); vi.useFakeTimers(); let n = 0; reply = () => { n++; return busy() }; const x = expect(api.catalog()).rejects.toThrow('The Screener is calculating its first table.'); await vi.advanceTimersByTimeAsync(121_000); await x; expect(n).toBe(25);
    n = 0; reply = () => { n++; return Response.json({ error: { code: 'SCREENER_UNAVAILABLE', message: 'The Screener cannot be reached.' } }, { status: 503, headers: { 'Retry-After': '30' } }) }; await expect(api.catalog()).rejects.toThrow('cannot be reached'); expect(n).toBe(1);
  });
});
describe('a timeframe', () => {
  it('names its figure and says candles where the day says days', () => {
    expect(atTf('I02.n1:6', DAY)).toBe('I02.n1:6'); expect(atTf('I02.n1:6', '15m')).toBe('I02.n1:6^15m'); expect(inTf('OBV vs its 20-day average', '1h')).toBe('OBV vs its 20-candle average'); expect(inTf('Days', DAY)).toBe('Days'); expect(inTf('ADR (Average Daily Range)', '1h')).toBe('ADR (Average Daily Range)');
    expect(optT({ t: '52 weeks', s: { '~length': 252 } }, '15m')).toBe('252 candles'); expect(optT({ t: '52 weeks', s: { '~length': 252 } }, DAY)).toBe('52 weeks'); expect(optT({ t: 'This year', s: { anchor: 'Year' } }, '4h')).toBe('This year');
  });
  it('a period longer than the candles kept is not offered', () => { const f = { through: '2026-12-23', per_year: 5647, window: 1500 }; expect(fits({ anchor: 'Year' }, f)).toBe(false); expect(fits({ anchor: 'Quarter' }, f)).toBe(true); expect(fits({ length: 252 }, f)).toBe(true); expect(fits(undefined, f)).toBe(true); expect(fits({ anchor: 'Year' }, null)).toBe(true); expect(fits({ anchor: 'Year' }, { ...f, per_year: NaN })).toBe(false) });
  it('a unit chosen is the main figure\'s only', () => { const i: any = { id: 'X', p: [{ k: 'm', o: [{ t: 'a', u: '%' }, { t: 'b', u: 'Rp B' }] }], f: [{ k: 'n1', u: 'x' }, { k: 'n2', u: 'brokers' }] }; expect(unitOf(i, i.f[0], { m: 1 })).toBe('Rp B'); expect(unitOf(i, i.f[1], { m: 1 })).toBe('brokers'); expect(seriesKey(i, { f: 'n1', p: { m: 1 } })).toBe('X.n1:1') });
});
