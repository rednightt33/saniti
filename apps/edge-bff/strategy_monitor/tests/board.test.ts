/* EXEC-INDICATOR-BOARD stage 3: the Indicators tab without its page: a column's settings and words, and the picture the worker makes of coins */
import { describe, expect, it } from 'vitest';
import { Coin, TIMEFRAMES } from '../../terminal/src/app/lab/board/coin.ts';
import { COLUMNS as KEYS, defaultsOf, figuresOf, isContract, paramsOf } from '../../terminal/src/app/lab/board/columns.ts';
import { foldCandles } from '../../terminal/src/app/lab/board/fold.ts';
import type { Link } from '../../terminal/src/app/lab/board/feed.ts';
import { COLUMNS } from '../../terminal/src/data/derivativeRows.ts';
import { late, standing } from '../src/board/ctx.ts';
import { frameOf, needsOf } from '../src/board/frame.ts';
import { banded, seriesOf, standOf, timesOut } from '../../terminal/src/app/lab/board/cell.ts';
import { measure } from '../../terminal/src/app/lab/deriv/formulas.ts';
import { nameOf, alsoColumn, chipOf, type Column, column, figureOf, FIRST, formOf, formsOf, inksOf, limitText, ownOf, placeOf, ruleOf, sentence, setParam } from '../src/board/model.ts';
import type { Frame, Want } from '../src/board/protocol.ts';
import { Sheet } from '../src/board/sheet.ts';

/** the last minutes of a day: files hold whole days, what comes after them is live (coin.ts) */
const NOW = Date.UTC(2026, 0, 20, 23, 57) / 1000, plain = (c: Column, who = '', others = false) => sentence(c, who, others).map(x => x[0]).join('');
/** candles of `step` seconds up to now, whose close is f(i): i counted back from the running one, 0 */
const candles = (step: number, f: (back: number) => number, n = 400) => { const last = Math.floor(NOW / step) * step, B = Array.from({ length: n }, (_, k) => n - 1 - k), c = B.map(f); return { t: B.map(b => last - b * step), o: c, h: c.map(x => x + .1), l: c.map(x => x - .1), c, v: c.map(() => 1) } };
const coin = (tfs: Record<string, ReturnType<typeof candles>>) => { const x = new Coin(); for (const [tf, d] of Object.entries(tfs)) x.long(tf, [d], []); x.meet(); return x };
const sheetOf = (o: Record<string, Coin>) => new Sheet(new Map(Object.entries(o)), t => t.split(':').pop()!), wantOf = (columns: Column[], tickers: string[], x: Partial<Want> = {}): Want => ({ id: 1, tickers, columns, pick: { ticker: tickers[0], u: columns[0].u }, tf: null, list: 'ev', now: false, ...x }), LINK: Link = { prices: 'on', heard: NOW * 1000, asked: NOW * 1000 - 9e5, out: false }, feed = { state: () => 'ready' as const, link: LINK };
/** flat, then falling to now: RSI is far under 30 */
const falling = (b: number) => b > 12 ? 100 + (b % 2) * .4 : 100 - (12 - b) * 2, flat = (b: number) => 100 + (b % 2) * .4;

describe('a column', () => {
  it('starts with the agreed 17, each coloured by a rule', () => { const L = FIRST(); expect(L).toHaveLength(17); expect(new Set(L.map(c => c.u)).size).toBe(17); for (const c of L) expect(plain(c)).toMatch(/ is coloured when | shows Y when /) });
  it('says its rule', () => {
    expect(plain(column('rsi', 'rsi', '1h'))).toBe('Every ticker is coloured when RSI 1h is above 70 or below 30.'); expect(plain(column('price_action_buy', 'signal', '1h'))).toBe('Every ticker shows Y when EDGE Price Action 1h was breaking above level A or B, now or up to 3 candles ago. Else N.');
    const c = column('dv_short_interest', 'short', '1h'); expect(plain(c)).toBe('Every ticker is coloured when Short Accounts 1h is above the 95th or below the 5th percentile of its last 300 candles.'); expect(plain({ ...c, side: 'low' }, 'BTC')).toBe('BTC is coloured when Short Accounts 1h is below the 5th percentile of its last 300 candles.'); setParam(c, 'ref', 'Off'); expect(plain(c)).toMatch(/^No colour: the Reference line is off/); expect(limitText(c)).toBe('Off');
  });
  it('Absorption against Bollinger Bands (UD1146): the sentence and the limit under the title say so', () => {
    const [l, s] = ['took_l', 'took_s'].map(k => column('dv_absorption', k, '1h', { ref: 'Bollinger Bands' })); expect([l, s].map(c => plain(c))).toEqual(['Every ticker is coloured when Selling absorbed 1h is far more than usual: outside its Bollinger Bands (20 candles, 2 standard deviations).', 'Every ticker is coloured when Buying absorbed 1h is far more than usual: outside its Bollinger Bands (20 candles, 2 standard deviations).']);
    setParam(l, 'ref_sd', 2.5); expect([limitText(l), limitText(l, true), limitText(column('dv_absorption', 'took_l', '1h'))]).toEqual(['BB 20, 2.5', 'BB 2.5', 'Pct 95']);
  });
  it('Exhaustion: coloured from the number of signs marked, red where buyers run out and green where sellers do', () => {
    const [b, s] = ['buy', 'sell'].map(k => column('dv_exhaustion', k, '1h', { mark: 2 })); expect([b, s].map(c => plain(c))).toEqual(['Every ticker is coloured when Buyer exhaustion 1h is at 2 signs or more.', 'Every ticker is coloured when Seller exhaustion 1h is at 2 signs or more.']);
    expect([b, s].map(c => [inksOf(c).up, limitText(c), limitText(c, true)])).toEqual([['r', '2+ signs', '2+'], ['g', '2+ signs', '2+']]); expect('show' in b.p || 'marks' in b.p).toBe(false);
    /* a count of signs is no distance: it is written as it is, "4 of 5", and is the stronger the more signs there are */ expect([formsOf(b), formOf(b)]).toEqual([['value', 'sd', 'pct'], 'value']); const count = (v: number) => timesOut({ v: [v], up: [3], lo: [-3], side: new Int8Array(1), raw: {} }, 0, true)!; expect(count(3)).toBe(1); expect(count(-5)).toBeGreaterThan(count(4));
  });
  it('Break Swing: Y when a swing was broken in the candles asked, green up and red down; as a condition it is read on both sides', () => {
    const c = column('price_structure_break', 'signal', '1h'), low = column('price_structure_break', 'signal', '1h', { dir: 'Swing Low' }), both = column('price_structure_break', 'signal', '1h', { dir: 'Both' }); expect(plain(c)).toBe('Every ticker shows Y when Break Swing High 1h was closing above its last confirmed swing high, now or up to 3 candles ago. Else N.'); expect([c, low, both].map(q => [limitText(q), inksOf(q).up, inksOf(q).down])).toEqual([['▲', 'g', 'r'], ['▼', 'g', 'r'], ['▲▼', 'g', 'r']]);
    /* rises, falls and rises again beyond where it turned; 4 candles ago */ const wave = (b: number) => b > 4 ? 100 + 10 * Math.sin(b / 9) : 118 - b, S = sheetOf({ A: coin({ '1h': candles(3600, wave) }) }), cellOf = (q: Column) => S.cell(q, 'A', feed.state); const at = S.series(c, 'A')!.side.lastIndexOf(1), ago = S.series(c, 'A')!.side.length - 1 - at; expect(ago).toBeGreaterThan(0); expect(cellOf({ ...c, keep: ago })).toMatchObject({ text: 'Y', x: { ago, side: 1 } }); expect(cellOf({ ...c, keep: ago - 1 })).toMatchObject({ text: 'N', x: null }); expect(cellOf({ ...low, keep: ago }).text).toBe('N');
    for (const key of ['price_action_buy', 'price_structure_break']) expect(alsoColumn({ key, k: 'signal', tf: '1h', side: 'low', n: 95 }).p.dir).toBe('Both');
  });
  it('says it where a figure of two sides is extreme on its own side alone, whatever the indicator (the audit of 2026-12-30, A5)', () => {
    expect(plain(column('dv_funding', 'rate', '1h'))).toMatch(/ is above the 95th or below the 5th percentile of its last 300 candles, each on its own side of 0\.$/); expect(plain({ ...column('dv_trap', 'share', '15m', { show: 'Long %' }), side: 'low' })).toMatch(/below the 5th percentile of its last 300 candles, and below 50%\.$/);
    expect(plain({ ...column('dv_strength', 'fut', '1h'), side: 'high' })).toMatch(/, and above 0\.$/); expect(plain(column('dv_taker_futures', 'share', '1h', { show: 'Flow share', ref: 'Standard deviation' }))).toMatch(/standard deviations, each on its own side of 50%\.$/); expect(plain(column('dv_taker_futures', 'imb', '1h', { show: 'Imbalance' }))).toMatch(/ is backed by a net above the 95th or below the 5th percentile of its last 100 candles\.$/); expect([['Imbalance', 'imb'], ['Flow share', 'share'], ['Value (USDT)', 'buy'], ['Net (USDT)', 'net']].map(([show, k]) => [column('dv_taker_spot', k, '1h', { show }).k, nameOf(column('dv_taker_spot', k, '1h', { show }))])).toEqual([['imb', 'Spot Imbalance'], ['share', 'Spot Flow Share'], ['buy', 'Spot bought'], ['net', 'Spot Net']]); for (const c of [column('dv_liquidations', 'long', '1h'), column('dv_open_interest', 'oi', '1h', { show: 'Value' }), column('ema', 'away', '1h'), column('rsi', 'rsi', '1h')]) expect(plain(c)).not.toMatch(/own side|, and (above|below)/);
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
  it('a condition is judged as it stood when the candle closed, never by what its own candle came to later (A4)', () => {
    /* flat for days, and in the last 10 minutes of one hour, 4 hours ago, the price falls by a fifth: RSI of that hour ends far under 30 */
    const fell = Math.floor(NOW / 3600) * 3600 - 4 * 3600 + 50 * 60, five = candles(300, b => { const t = Math.floor(NOW / 300) * 300 - b * 300; return (t < fell ? 100 : 80) + (b * 7919 % 101) / 60 }, 860), A = coin({ '5m': five, ...Object.fromEntries(['15m', '1h', '4h'].map(tf => [tf, foldCandles(five, TIMEFRAMES[tf], 0)])) }), S = sheetOf({ A });
    const low = (tf: string) => ({ key: 'rsi', k: 'rsi', tf, side: 'low' as const, n: 95 }), held = (tf: string, own: string) => five.t.filter((t, i) => (t + 300) % TIMEFRAMES[own] === 0 && t >= fell - 3600 && t < fell + 1200 && S.also(low(tf), 'A', own, own === '5m' ? i : S.bars('A', own)!.t.indexOf(Math.floor(t / TIMEFRAMES[own]) * TIMEFRAMES[own]))).map(t => (t - fell) / 60);
    expect(held('1h', '5m')).toEqual([0, 5, 10, 15]); expect(held('4h', '15m')).toEqual([5]); expect(held('15m', '5m')).toEqual([0, 5, 10, 15]);        // from the 5 minutes of the fall on; of a quarter of an hour, at the end of the one it fell in
    const n = S.bars('A', '5m')!.t.length; expect(S.also(low('1h'), 'A', '5m', n - 1)).toBe(S.series(alsoColumn(low('1h')), 'A')!.side.at(-1)! < 0);
  });
  it('a one-sided figure is in order by its size, whichever way its bar is drawn (A2)', () => {
    const rows = (size: number) => { const d = candles(3600, b => 100 + (b % 7)), row: Record<string, number> = { c: 100, f: -5e3, fu: -5e5, s: -1e3, su: -1e5, oi: 1e6, ls: 1.4, fr: 1e-4, lo: 100, sh: 100, tp: 1.2, fv: 2e6, sv: 5e5, xl: 1e3, xs: 1e3, yl: 1e3, ys: 1e3, tl: 1e6, ts: 1e6, el: 101, es: 99 }, still = new Set(['c', 'ls', 'fr', 'tp', 'oi']);
      const doc = { every: { futures: true, spot: true }, paid: { t: [], rate: [], h: [] }, t: d.t, ...Object.fromEntries(COLUMNS.map(k => [k, d.t.map((_, i) => row[k] * (still.has(k) ? 1 : i === d.t.length - 1 ? size : 1 + (i % 5) * .1))])) }; const x = new Coin(); x.long('1h', [d], [doc]); x.meet(); return x };
    const S = sheetOf({ LARGE: rows(9), SMALL: rows(3) }); let told = 0; for (const key of KEYS.filter(isContract)) for (const show of [defaultsOf(key).show, 'USDT', 'Value', 'Volume']) for (const f of figuresOf(key, { ...defaultsOf(key), show }).filter(q => q.one)) {
      const c = column(key, f.k, '1h', show ? { show } : {}); if (c.k !== f.k) continue; const [a, b] = ['LARGE', 'SMALL'].map(t => S.value(c, t)!); if (!a && !b) continue; expect(a, `${key} ${f.k}`).toBeGreaterThan(b); expect(b, `${key} ${f.k}`).toBeGreaterThan(0); expect(S.place(c, 'LARGE')!.above, `${key} ${f.k}`).toBe(1); told++ } expect(told).toBeGreaterThanOrEqual(8);
  });
  it('before the live figures are here a cell says the last one of its files, and is no extreme of now (V1)', () => {
    const x = new Coin(); x.long('1h', [candles(3600, falling)], []); const S = sheetOf({ A: x }), c = column('rsi', 'rsi', '1h'), y = column('alpha_volatile', 'signal', '1h'), wait = { state: feed.state, link: { ...LINK, prices: 'wait' as const } }, F = frameOf(wantOf([c, y], ['A']), S, wait, NOW);
    expect(F.cells[`${c.u}|A`]).toMatchObject({ s: 'ok', x: null, old: true }); expect(F.cells[`${c.u}|A`].text).toMatch(/^\d/); expect(F.cells[`${y.u}|A`]).toMatchObject({ text: '–', x: null }); expect(F.detail).toMatchObject({ old: true, x: null }); expect(F.events![0].since).not.toBeNull(); expect(F.about.A.live).toBe(false);
    x.meet(); const G = frameOf(wantOf([c, y], ['A']), S, feed, NOW); expect(G.cells[`${c.u}|A`]).toMatchObject({ x: { ago: 0, side: -1 }, old: false }); expect(G.about.A.live).toBe(true);
  });
  it('says how fresh it is: "Live" only of prices and futures figures that come in', () => {
    const at = (t: number) => ({ at: t, rows: t, live: true }), F = (link: Partial<Link>, more: Partial<Frame> = {}) => ({ about: { A: at(NOW - 120), B: at(NOW - 120) }, priced: NOW - 120, link: { ...LINK, ...link }, ...more }) as unknown as Frame, say = (f: Frame | null) => standing(f, NOW * 1000).slice(0, 2).join(' | ');
    expect(say(F({}))).toBe('pos | Live, 06:57 WIB'); expect(say(null)).toBe(' | Loading'); expect(say(F({ prices: 'wait' }))).toBe(' | Getting live prices'); expect(say(F({ prices: 'wait' }, { priced: 0, about: {} }))).toBe(' | Loading'); expect(say(F({ prices: 'off' }))).toBe('warn | No live prices, last 06:55 WIB'); expect(say(F({ out: true }))).toBe('warn | Signed out, last 06:55 WIB');
    expect(say(F({}, { priced: NOW - 500 }))).toBe('warn | Prices late, last 06:48 WIB'); expect(say(F({ heard: NOW * 1000 - 2e5 }))).toBe('warn | Futures late, last 06:53 WIB'); expect(say(F({ heard: 0 }))).toBe('warn | No futures figures'); expect(say(F({ heard: 0, asked: NOW * 1000 - 5e3 }))).toBe('pos | Live, 06:57 WIB'); expect(say(F({ heard: 0, asked: 0 }))).toBe('pos | Live, 06:57 WIB');
    const one = F({}, { about: { A: at(NOW - 120), B: { at: NOW - 900, rows: NOW - 120 }, C: { at: NOW - 60, rows: NOW - 900 }, D: { at: NOW - 60, rows: 0 } } as any }); expect(['A', 'B', 'C', 'D', 'Z'].map(t => late(one, t, NOW * 1000))).toEqual(['', 'last price 06:42 WIB', 'last futures figures 06:42 WIB', '', '']); expect(late({ ...one, link: { ...LINK, prices: 'off' } }, 'B', NOW * 1000)).toBe('');
  });
  it('lets go of what no picture asked for any more: a setting that was tried, a column that was removed (M-2)', () => {
    const S = sheetOf({ A: coin({ '1h': candles(3600, falling), '5m': candles(300, flat) }) }), size = () => (S as any).kept.size as number; for (let i = 0; i < 40; i++) frameOf(wantOf([column('rsi', 'rsi', '1h', { over: 60 + i })], ['A']), S, feed, NOW); expect(size()).toBeLessThanOrEqual(4);
  });
  it('the map says of a row that is not read yet that it is not, and the picture how many cells wait', () => {
    const c = column('rsi', 'rsi', '1h'), S = sheetOf({ A: coin({ '1h': candles(3600, falling) }) }), F = frameOf(wantOf([c], ['A', 'NEW'], { list: 'map' }), S, { ...feed, state: t => t === 'NEW' ? 'loading' : 'ready' }, NOW); expect(F.map!.rows.map(x => x.state)).toEqual(['ready', 'loading']); expect([F.wait, F.lost]).toEqual([1, 0]);
  });
  it('Latest: where it became extreme in 24 hours, once each time; the map: the hours it was', () => {
    const S = sheetOf({ A: coin({ '1h': candles(3600, falling) }) }), c = column('rsi', 'rsi', '1h'), E = S.events(c, 'A', NOW - 86400), n = S.series(c, 'A')!.side.slice(-24).filter(x => x < 0).length; expect(E).toHaveLength(1); expect(E[0].side).toBe(-1); expect(E[0].since).toBeLessThan(0); expect(n).toBeGreaterThan(3);
    const from = Math.floor(NOW / 3600) * 3600 - 23 * 3600, m = S.hours(c, 'A', from, NOW, feed.state)!; expect(m.side.filter(x => x < 0)).toHaveLength(n); expect(m.side[23]).toBe(-1); expect(m.side[0]).toBe(0); const long = sheetOf({ A: coin({ '4h': candles(14400, falling) }) }).hours({ ...c, tf: '4h' }, 'A', from, NOW, feed.state)!; expect(long.side[23]).toBe(-1); expect(long.n.every(x => x <= 1)).toBe(true);
  });
  /* the user 2026-12-30: "display as a raw value. Display as current standard deviation berapa, ... percentile, display as ratio 1, sekian x if applicable" */
  it('a cell writes its figure in the form asked, of the candle it was farthest out on, with how long ago that was', () => {
    /* over 70 and then, 6 candles ago, far under 30; now back between */
    const back = (b: number) => b > 40 ? 100 + (b % 2) * .4 : b > 12 ? 100 + (40 - b) * .05 : b > 5 ? 100 - (13 - b) * 3 : 82 + (6 - b) * (b % 2 ? 1 : 1.6), S = sheetOf({ A: coin({ '1h': candles(3600, back) }) }), c = { ...column('rsi', 'rsi', '1h'), keep: 20 }, cellOf = (q: Column, now = false) => S.cell(q, 'A', feed.state, now), s = S.series(c, 'A')!, last = s.v.length - 1;
    const low = [...s.side].slice(-21).map((x, i) => x < 0 ? s.v[last - 20 + i]! : 99), ago = 20 - low.indexOf(Math.min(...low)), q = cellOf(c); expect(q.far).toMatchObject({ ago, side: -1 }); expect(q.x!.ago).toBeLessThan(ago); expect(q.text).toBe(`${((50 - s.v[last - ago]!) / 20).toFixed(1)}×`); expect(q.v).toBeCloseTo((50 - s.v[last - ago]!) / 20, 9);
    expect(cellOf({ ...c, as: 'value' }).text).toBe(s.v[last - ago]!.toFixed(1)); expect(cellOf({ ...c, as: 'sd' }).text).toMatch(/^−\d+\.\d SD$/); expect(cellOf({ ...c, as: 'pct' }).text).toMatch(/^P\d/); expect(cellOf({ ...c, as: 'value' }, true)).toMatchObject({ text: s.v[last]!.toFixed(1), far: { ago } }); expect(S.detail(c, 'A')!.far).toEqual({ ago, text: s.v[last - ago]!.toFixed(1), times: q.text });
    /* nothing out of its band in that time: the running figure, no colour */ expect(cellOf({ ...c, keep: 0 })).toMatchObject({ far: null, x: null, text: `${(Math.abs(s.v[last]! - 50) / 20).toFixed(1)}×` });
    /* a ticker's own form; the column is still in one order */ const o = structuredClone(c); o.own.A = { ...ownOf(o), as: 'value' }; expect(cellOf(o).text).toBe(s.v[last - ago]!.toFixed(1)); expect(cellOf(o).v).toBeCloseTo(q.v!, 9);
  });
  it('the farther out, the stronger its colour: from the limit to three times it', () => {
    const at = (to: number) => { const S = sheetOf({ A: coin({ '1h': candles(3600, b => b ? 100 + Math.sin(b) : 100 + to) }) }), c = column('ema', 'away', '1h', { ref_len: 100, ref_sd: 2 }); return S.cell(c, 'A', feed.state).far?.deep ?? -1 }, D = [0, 2, 2.5, 3, 4, 5, 30].map(at); expect(D[0]).toBe(-1); expect(D.at(-1)).toBe(5); expect(D.every((d, i) => !i || d >= D[i - 1])).toBe(true); expect(new Set(D).size).toBeGreaterThan(3);
  });
  it('a form is offered only where it can be said: no ratio without a limit, and no form of a word', () => {
    expect(formsOf(column('alpha_extract', 'signal', '1h'))).toEqual([]); expect(formsOf(column('dv_liquidations', 'long', '1h'))).toEqual(['value', 'sd', 'pct', 'ratio']); for (const ref of ['Off', 'Average']) { const c = { ...column('dv_liquidations', 'long', '1h', { ref }), as: 'ratio' as const }; expect(formsOf(c)).not.toContain('ratio'); expect(formOf(c)).toBe('value') }
    const top = (k: string, ref_of: string) => formOf(column('dv_ls_top', k, '1h', { ref_of })); expect([top('top', 'Top traders'), top('all', 'Top traders'), top('all', 'All accounts'), top('top', 'All accounts')]).toEqual(['ratio', 'value', 'ratio', 'value']); for (const ref of ['Off', 'Bollinger Bands', 'Percentile']) expect(formOf(column('dv_absorption', 'took_l', '5m', { ref })), ref).toBe('ratio'); expect(formOf(column('dv_absorption', 'took_l', '5m', { ref: 'Average' }))).toBe('value');
  });
  it('of every indicator with a band, what is coloured is beyond 1×, and its SD and percentile are those its Reference line is drawn by', () => {
    let z = 11; const r = () => (z = z * 16807 % 2147483647) / 2147483647, n = 900, d = candles(3600, b => 100 + 10 * Math.sin(b / 40) + r() * 2, n), g: Record<string, () => number> = { ls: () => 1 + r(), fr: () => (r() - .4) * 1e-4, tp: () => 1 + r(), oi: () => 1e6 * (1 + r()), el: () => 101, es: () => 99, fv: () => 2e6 * (1 + r()), sv: () => 1e6 * (1 + r()) };
    const doc = { every: { futures: true, spot: true }, paid: { t: [], rate: [], h: [] }, t: d.t, ...Object.fromEntries(COLUMNS.map(k => [k, d.t.map((_, i) => k === 'c' ? d.c[i] : /^(f|s|fu|su)$/.test(k) ? (r() - .5) * 1e6 * (r() > .95 ? 4 : 1) : g[k]?.() ?? (r() > .6 ? r() ** 4 * 1e5 : 0))])) }, x = new Coin(); x.long('1h', [d], [doc]); x.meet(); const b = x.at('1h')!; let lit = 0; const seen = new Set<string>();
    for (const key of KEYS) for (const show of paramsOf(key).find(q => q.k === 'show')?.opts ?? [undefined]) for (const ref of ['Percentile', 'Standard deviation', 'Bollinger Bands', 'Off']) { if (ref === 'Bollinger Bands' && !paramsOf(key).find(q => q.k === 'ref')?.opts?.includes(ref)) continue; const p = { ...defaultsOf(key), ...(show ? { show } : {}), ref }; for (const f of figuresOf(key, p)) if (banded(key, f.k, p)) {
      const s = seriesOf(key, p, f.k, b as any); s.v.forEach((v, i) => { const t = timesOut(s, i, !!f.one); if (!s.side[i] || t === null) return; lit++; seen.add(key); if (!(t > 1 - 1e-9)) throw new Error(`${key} ${f.k} ${show} ${ref}: coloured at ${t}× on ${i}`) }) } }
    expect(lit).toBeGreaterThan(2000); expect(seen.size).toBeGreaterThanOrEqual(17);
    const v = seriesOf('dv_open_interest', defaultsOf('dv_open_interest'), 'oi', b as any).v, m = measure(v, { ref: 'Standard deviation', ref_sd: 1, ref_len: 120 }); for (const i of [300, 555, 899]) expect(standOf(v, i, 120)!.sd).toBeCloseTo(m.score[i]!, 6);
  });
  it('a figure among many equal ones is neither high nor low', () => { const S = sheetOf({ A: coin({ '1h': candles(3600, () => 100) }) }); expect(S.place(column('ema', 'away', '1h'), 'A')).toEqual({ above: 0, below: 0 }) });
  it('asks for the files of every column, condition and chart, and nothing of a contract a coin has not', () => {
    const S = sheetOf({ A: coin({ '1h': candles(3600, flat) }) }), c = column('rsi', 'rsi', '1h'), d = column('dv_funding', 'rate', '1h'); c.also = [{ key: 'ema', k: 'away', tf: '4h', side: 'high', n: 95 }]; const N = needsOf(wantOf([c, d], ['A', 'NEW'], { tf: '1D' }), S).map(x => `${x.ticker} ${x.key} ${x.tf} ${x.back}`);
    expect(N).toEqual(['A rsi 1h 23', 'A ema 4h 6', 'A rsi 1D 80', 'A ema 4h 486', 'NEW rsi 1h 23', 'NEW ema 4h 6', 'NEW dv_funding 1h 23']);
    expect(needsOf(wantOf([{ ...c, keep: 40 }], ['NEW'], { pick: null }), S).map(x => x.back)).toEqual([40, 11]);
  });
  it('sends the chart again only when it changed', () => { const A = coin({ '1h': candles(3600, flat) }), S = sheetOf({ A }), w = wantOf([column('rsi', 'rsi', '1h')], ['A']); expect('drawn' in frameOf(w, S, feed, NOW)).toBe(true); expect('drawn' in frameOf(w, S, feed, NOW)).toBe(false); expect('drawn' in frameOf(w, S, feed, NOW, true)).toBe(true); A.version++; expect('drawn' in frameOf(w, S, feed, NOW)).toBe(true) });
});
