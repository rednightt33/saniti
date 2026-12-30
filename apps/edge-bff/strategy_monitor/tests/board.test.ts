/* EXEC-INDICATOR-BOARD stage 3: the Indicators tab without its page: a column's settings and words, and the picture the worker makes of coins */
import { describe, expect, it } from 'vitest';
import { Coin } from '../../terminal/src/app/lab/board/coin.ts';
import { frameOf, needsOf } from '../src/board/frame.ts';
import { alsoColumn, chipOf, type Column, column, FIRST, inksOf, limitText, ownOf, placeOf, ruleOf, sentence, setParam } from '../src/board/model.ts';
import type { Want } from '../src/board/protocol.ts';
import { Sheet } from '../src/board/sheet.ts';

/** the last minutes of a day: files hold whole days, what comes after them is live (coin.ts) */
const NOW = Date.UTC(2026, 0, 20, 23, 57) / 1000, plain = (c: Column, who = '', others = false) => sentence(c, who, others).map(x => x[0]).join('');
/** candles of `step` seconds up to now, whose close is f(i): i counted back from the running one, 0 */
const candles = (step: number, f: (back: number) => number, n = 400) => { const last = Math.floor(NOW / step) * step, B = Array.from({ length: n }, (_, k) => n - 1 - k), c = B.map(f); return { t: B.map(b => last - b * step), o: c, h: c.map(x => x + .1), l: c.map(x => x - .1), c, v: c.map(() => 1) } };
const coin = (tfs: Record<string, ReturnType<typeof candles>>) => { const x = new Coin(); for (const [tf, d] of Object.entries(tfs)) x.long(tf, [d], []); return x };
const sheetOf = (o: Record<string, Coin>) => new Sheet(new Map(Object.entries(o)), t => t.split(':').pop()!), wantOf = (columns: Column[], tickers: string[], x: Partial<Want> = {}): Want => ({ id: 1, tickers, columns, pick: { ticker: tickers[0], u: columns[0].u }, tf: null, list: 'ev', ...x }), feed = { state: () => 'ready' as const, heard: 0 };
/** flat, then falling to now: RSI is far under 30 */
const falling = (b: number) => b > 12 ? 100 + (b % 2) * .4 : 100 - (12 - b) * 2, flat = (b: number) => 100 + (b % 2) * .4;

describe('a column', () => {
  it('starts with the agreed 17, each coloured by a rule', () => { const L = FIRST(); expect(L).toHaveLength(17); expect(new Set(L.map(c => c.u)).size).toBe(17); for (const c of L) expect(plain(c)).toMatch(/ is coloured when | shows Y when /) });
  it('says its rule', () => {
    expect(plain(column('rsi', 'rsi', '1h'))).toBe('Every ticker is coloured when RSI 1h is above 70 or below 30.'); expect(plain(column('price_action_buy', 'signal', '1h'))).toBe('Every ticker shows Y when EDGE Price Action 1h was breaking above level A or B, now or up to 3 candles ago. Else N.');
    const c = column('dv_short_interest', 'short', '1h'); expect(plain(c)).toBe('Every ticker is coloured when Short Accounts 1h is above the 95th or below the 5th percentile of its last 300 candles.'); expect(plain({ ...c, side: 'low' }, 'BTC')).toBe('BTC is coloured when Short Accounts 1h is below the 5th percentile of its last 300 candles.'); setParam(c, 'ref', 'Off'); expect(plain(c)).toMatch(/^No colour: the Reference line is off/); expect(limitText(c)).toBe('Off');
  });
  it('gives its colours over with what it shows, also those of a ticker of its own, but not a colour chosen by hand', () => {
    const c = column('alpha_price_structure_v2', 'away', '1h'); c.own.A = ownOf(c); c.own.B = { ...ownOf(c), up: 'a' }; expect(inksOf(c)).toEqual({ up: 'g', down: 'r' }); setParam(c, 'show', 'Support'); expect([c.up, c.down, c.own.A.up, c.own.A.down, c.own.B.up]).toEqual(['r', 'g', 'r', 'g', 'a']);
  });
  it('one ticker\'s settings: the rest is the column\'s, and a chip says what is not', () => {
    const c = column('dv_trap', 'share', '15m', { show: 'Long %' }); c.own.H = ownOf(c); c.own.H.p.ref_pct = 98; expect(ruleOf(c, 'H').p.show).toBe('Long %'); expect(ruleOf(c, 'X').p.ref_pct).toBe(95); expect(chipOf(c, ruleOf(c, 'H'))).toBe('98');
    const y = column('alpha_volatile', 'signal', '1h'); y.own.H = { ...ownOf(y), keep: 10 }; expect(chipOf(y, ruleOf(y, 'H'))).toBe('10c'); y.own.H = { ...ownOf(y), also: [{ key: 'rsi', k: 'rsi', tf: '1h', side: 'low', n: 95 }] }; expect(chipOf(y, ruleOf(y, 'H'))).toBe('+1');
  });
});

describe('the picture', () => {
  it('a cell: coloured now, how unusual, and what a ticker without the figure shows', () => {
    const S = sheetOf({ A: coin({ '1h': candles(3600, falling) }), B: coin({ '1h': candles(3600, flat) }) }), c = column('rsi', 'rsi', '1h'), d = column('dv_funding', 'rate', '1h'), F = frameOf(wantOf([c, d], ['A', 'B']), S, feed, NOW);
    expect(F.cells[`${c.u}|A`]).toMatchObject({ s: 'ok', x: { ago: 0, side: -1 } }); expect(F.cells[`${c.u}|A`].r).toBeGreaterThan(.9); expect(F.cells[`${c.u}|B`].x).toBeNull(); expect(F.cells[`${d.u}|A`].s).toBe('no'); expect(F.about.A.change).toBeLessThan(-15); expect(F.detail!.met).toEqual([true]);
    expect(frameOf(wantOf([c, d], ['A', 'B']), S, { ...feed, state: () => 'failed' }, NOW).cells[`${c.u}|A`].s).toBe('ok'); expect(frameOf(wantOf([c], ['Z']), S, { ...feed, state: () => 'loading' }, NOW).cells[`${c.u}|Z`].s).toBe('wait'); expect(frameOf(wantOf([c], ['Z']), S, { ...feed, state: () => 'failed' }, NOW).cells[`${c.u}|Z`].s).toBe('lost');
  });
  it('stays coloured as many candles as asked, and only on the side asked', () => {
    const back = (b: number) => b > 13 ? 100 + (b % 2) * .4 : b > 1 ? 100 - (13 - b) * 2 : 104, S = sheetOf({ A: coin({ '1h': candles(3600, back) }) }), c = column('rsi', 'rsi', '1h'); expect(S.extreme(c, 'A')).toEqual({ ago: 2, side: -1 }); expect(S.extreme({ ...c, keep: 1 }, 'A')).toBeNull(); expect(S.extreme({ ...c, side: 'high' }, 'A')).toBeNull(); c.own.A = { ...ownOf(c), keep: 0 }; expect(S.extreme(c, 'A')).toBeNull();
  });
  it('"Only if also" reads the other indicator on its own candles, at that candle\'s moment', () => {
    const S = sheetOf({ A: coin({ '1h': candles(3600, falling), '5m': candles(300, flat), '4h': candles(14400, falling) }), B: coin({ '1h': candles(3600, falling), '4h': candles(14400, flat) }) }), c = column('rsi', 'rsi', '1h'); c.also = [{ key: 'rsi', k: 'rsi', tf: '4h', side: 'low', n: 95 }]; expect(S.extreme(c, 'A')).toEqual({ ago: 0, side: -1 }); expect(S.extreme(c, 'B')).toBeNull(); expect(S.detail(c, 'B')!.met).toEqual([true, false]); c.also = [{ key: 'rsi', k: 'rsi', tf: '5m', side: 'low', n: 95 }]; expect(S.extreme(c, 'A')).toBeNull();
    /* the 5-minute candle that closes the hour, never one after it */
    const T = [0, 300, 600, 3300, 3600]; expect(T[placeOf(T, 0 + 3600 - 1)]).toBe(3300); expect(placeOf(T, -1)).toBe(-1);
    const d = S.drawn({ ...c, also: [{ key: 'rsi', k: 'rsi', tf: '4h', side: 'low', n: 95 }] }, 'A', '1h')!; expect(d.parts).toHaveLength(2); expect(d.parts[0].t).toBeNull(); expect(d.parts[1].t).toHaveLength(400); expect(d.lit[399]).toBe(-1); expect(S.drawn(c, 'A', '4h')!.lit.every(x => x === 0)).toBe(true);
    expect(alsoColumn({ key: 'dv_funding', k: 'rate', tf: '1h', side: 'low', n: 90 }).p).toMatchObject({ ref: 'Percentile', ref_pct: 90 });
  });
  it('Latest: where it became extreme in 24 hours, once each time; the map: the hours it was', () => {
    const S = sheetOf({ A: coin({ '1h': candles(3600, falling) }) }), c = column('rsi', 'rsi', '1h'), E = S.events(c, 'A', NOW - 86400), n = S.series(c, 'A')!.side.slice(-24).filter(x => x < 0).length; expect(E).toHaveLength(1); expect(E[0].side).toBe(-1); expect(E[0].since).toBeLessThan(0); expect(n).toBeGreaterThan(3);
    const from = Math.floor(NOW / 3600) * 3600 - 23 * 3600, m = S.hours(c, 'A', from, NOW)!; expect(m.side.filter(x => x < 0)).toHaveLength(n); expect(m.side[23]).toBe(-1); expect(m.side[0]).toBe(0); const long = sheetOf({ A: coin({ '4h': candles(14400, falling) }) }).hours({ ...c, tf: '4h' }, 'A', from, NOW)!; expect(long.side[23]).toBe(-1); expect(long.n.every(x => x <= 1)).toBe(true);
  });
  it('a figure among many equal ones is neither high nor low', () => { const S = sheetOf({ A: coin({ '1h': candles(3600, () => 100) }) }); expect(S.place(column('ema', 'away', '1h'), 'A')).toEqual({ above: 0, below: 0 }) });
  it('asks for the files of every column, condition and chart, and nothing of a contract a coin has not', () => {
    const S = sheetOf({ A: coin({ '1h': candles(3600, flat) }) }), c = column('rsi', 'rsi', '1h'), d = column('dv_funding', 'rate', '1h'); c.also = [{ key: 'ema', k: 'away', tf: '4h', side: 'high', n: 95 }]; const N = needsOf(wantOf([c, d], ['A', 'NEW'], { tf: '1D' }), S).map(x => `${x.ticker} ${x.key} ${x.tf} ${x.back}`);
    expect(N).toEqual(['A rsi 1h 23', 'A ema 4h 6', 'A rsi 1D 80', 'A ema 4h 486', 'NEW rsi 1h 23', 'NEW ema 4h 6', 'NEW dv_funding 1h 23']);
    expect(needsOf(wantOf([{ ...c, keep: 40 }], ['NEW'], { pick: null }), S).map(x => x.back)).toEqual([40, 11]);
  });
  it('sends the chart again only when it changed', () => { const A = coin({ '1h': candles(3600, flat) }), S = sheetOf({ A }), w = wantOf([column('rsi', 'rsi', '1h')], ['A']); expect('drawn' in frameOf(w, S, feed, NOW)).toBe(true); expect('drawn' in frameOf(w, S, feed, NOW)).toBe(false); expect('drawn' in frameOf(w, S, feed, NOW, true)).toBe(true); A.version++; expect('drawn' in frameOf(w, S, feed, NOW)).toBe(true) });
});
