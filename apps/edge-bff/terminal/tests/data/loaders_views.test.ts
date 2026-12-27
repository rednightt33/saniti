// UD658 (the user 2026-12-26: "kita pakai indikator loader saja ... akan ada 4 tab"; "Terbuka, bangun semua"): Loaders' four
// views, the groups the user makes, the eyes and Hide overlay, on made-up broker rows through the Terminal's own definitions,
// and the pure figures of data/loadersView.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initFlowIndicators, pickedEnd } from '../../src/app/flowIndicators';
import { flowRows, loadersTable, type FlowContext } from '../../src/calc/flow';
import { GROUPS_MAX, GROUP_COLORS, LOAD_COLORS, MINE_COLORS, SELL_COLORS, SHAPES, asOne, clearColors, holdColors, releaseColors, combinedRow, dayCap, groupName, groupsOf, netDays, niceStep, perPrice, shapeOf, withGroup } from '../../src/data/loadersView';
import REG from '../../src/data/flowRegistry.json';

const N = 30, DATES = Array.from({ length:N }, (_, k) => new Date(Date.UTC(2026, 0, 5 + k + 2 * Math.floor(k / 5))).toISOString().slice(0, 10)), CLOSE = DATES.map((_, k) => 1000 + 10 * k);
/* A and B load, C buys and sells the same, D and E sell; A and B at different prices of a day (B buys 20 under the close) */
const ROWS = DATES.flatMap((d, k) => { const r = (b: string, i: string, m: string, bl: number, sl: number, off = 0) => ({ d, b, i, m, bl, sl, bv:bl * 100 * (CLOSE[k] + off), sv:sl * 100 * (CLOSE[k] + off), bf:1, sf:1 });
  return [r('A', 'Foreign', 'Regular', 500 + k, 100), r('A', 'Domestic', 'Regular', 10, 0), r('A', 'Foreign', 'Nego', 9000, 0), r('B', 'Domestic', 'Regular', k % 3 ? 300 : 0, k % 3 ? 0 : 50, -20), r('C', 'Foreign', 'Regular', 70, 70), r('D', 'Domestic', 'Regular', 20, 400), r('E', 'Foreign', 'Regular', 5, 200)] });
const at = new Map(DATES.map((d, k) => [d, k])), RS = flowRows(ROWS, N, d => at.get(d) ?? -1), FC: FlowContext = { rows:RS, dates:DATES, close:CLOSE, volume:DATES.map(() => 1), insider:[], classification:{} };
const invHL = new Set<string>(), G = globalThis as any; let D: any;
const ctx: any = { M:{ intraday:null, tf:'D', volume:DATES.map(() => ({ value:1 })), index:false, broker:{ dates:DATES }, mode:'live' }, dates:DATES, closes:CLOSE, idxByTime:at,
  chart:{ timeScale:() => ({ getVisibleLogicalRange:() => ({ from:0, to:N - 1 }), subscribeVisibleLogicalRangeChange() {} }) }, flowRows:RS, brokerEnd:N - 1, SYMBOL:'TST', invHL, BOARDS:[], INVESTORS:[],
  brokerShared:{ ready:() => true, autoPick:() => [], invSel:new Set(), pick() {} } };
beforeAll(() => { G.document ??= { addEventListener() {} }; G.window ??= { addEventListener() {} }; D = initFlowIndicators(ctx).find((d: any) => d.id === 'FL51') });
afterAll(() => invHL.clear());
const P = (over: any = {}) => ({ ...Object.fromEntries(D.inputs.filter((f: any) => f.kind !== 'fixed').map((f: any) => [f.key, f.def])), side:'both', top:'3', lines:true, start:DATES[2], end:DATES[25], ...over });
const Q = { boards:['Regular'], investors:['Foreign', 'Domestic'], start:DATES[2], end:DATES[25] };
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('a group is its brokers read as one (data/loadersView.ts)', () => {
  it('net lots add up, the average is weighted by the lots bought, the days are the group\'s own', () => {
    const one = (b: string) => combinedRow(FC, Q, [b])!, g = combinedRow(FC, Q, ['A', 'B'])!;
    expect(g.lots).toBe(one('A').lots + one('B').lots);
    const sum = (b: string[], c: 'bl' | 'bv') => ROWS.filter(r => b.includes(r.b) && r.m === 'Regular' && r.d >= Q.start && r.d <= Q.end).reduce((t, r) => t + r[c], 0);
    expect(g.cost).toBeCloseTo(sum(['A', 'B'], 'bv') / (100 * sum(['A', 'B'], 'bl')), 9);
    expect(g.cost).toBeGreaterThan(one('B').cost!); expect(g.cost).toBeLessThan(one('A').cost!);
    expect(g.days).toBe(24); expect(g.buyDays).toBe(24); expect(one('B').buyDays).toBeLessThan(24);
  });
  it('one broker read alone is the row the box lists', () => {
    const T = loadersTable(FC, { ...Q, side:'both', top:'3' });
    for (const x of T.rows) { const r = combinedRow(FC, Q, [x.b])!; expect([r.lots, r.cost, r.dist, r.buyDays, r.days]).toEqual([x.lots, x.cost, x.dist, x.buyDays, x.days]) }
  });
  it('a group that nets to 0, or that did not trade, has no row; the candles with data stay the market\'s', () => {
    expect(combinedRow(FC, Q, ['C'])).toBeNull(); expect(combinedRow(FC, Q, ['Z'])).toBeNull(); expect(combinedRow(FC, Q, [])).toBeNull();
    expect(asOne(RS, ['A']).has).toBe(RS.has);
  });
});

describe('lots per price and per day', () => {
  it('a day is one figure over its boards and investor types, at the average price of its side', () => {
    const d = netDays(RS, ['A', 'B', 'C', 'D'], Q, 2, 25), k = 7;
    expect(d.get('A')!.find(x => x.t === k)).toEqual({ t:k, net:500 + k + 10 - 100, price:CLOSE[k] });       // Nego not counted
    expect(d.get('B')!.find(x => x.t === 6)).toEqual({ t:6, net:-50, price:CLOSE[6] - 20 });                 // a day it sold: the price it sold at
    expect(d.get('C')).toEqual([]); expect(d.get('D')!.every(x => x.net < 0)).toBe(true);
    expect(d.get('A')!.length).toBe(24);
    expect([...d.get('A')!].reduce((t, x) => t + x.net, 0)).toBe(combinedRow(FC, Q, ['A'])!.lots);
  });
  it('the bars of a side add up to its days, each day in one price step', () => {
    const days = netDays(RS, ['B'], Q, 2, 25).get('B')!, up = perPrice(days, 25, true), dn = perPrice(days, 25, false);
    const lots = (m: Map<number, { lots: number }>) => [...m.values()].reduce((t, x) => t + x.lots, 0);
    expect(lots(up) - lots(dn)).toBe(combinedRow(FC, Q, ['B'])!.lots);
    expect([...up.values(), ...dn.values()].flatMap(x => x.t).sort((a, b) => a - b)).toEqual(days.map(x => x.t));
  });
  it('a round step at least as large as asked; a few very large days do not flatten the others', () => {
    expect([.3, 1, 1.2, 2.1, 3, 7, 11, 24, 26, 260].map(niceStep)).toEqual([.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 500]); expect(niceStep(NaN)).toBe(1);
    const v = Array.from({ length:40 }, (_, i) => 10 + i % 5); expect(dayCap(v)).toBe(14); expect(dayCap([...v, 900])).toBeLessThan(20); expect(dayCap([])).toBe(1);
  });
});

describe('the groups the user makes', () => {
  it('two brokers or more, three groups at most, each its own colour while it lives', () => {
    expect(withGroup([], ['A'])).toBeNull();
    let gs = withGroup([], ['A', 'B'])!; gs = withGroup(gs, ['D', 'E'])!; gs = withGroup(gs, ['A', 'D'])!; expect(gs.map(g => g.c)).toEqual([0, 1, 2]);
    expect(withGroup(gs, ['B', 'E'])).toBeNull(); expect(gs.length).toBe(GROUPS_MAX);
    expect(withGroup(gs.filter(g => g.c !== 1), ['B', 'E'])!.map(g => g.c)).toEqual([0, 2, 1]);      // the freed colour
  });
  it('what a saved chart holds is read with care', () => {
    expect(groupsOf({ groups:[{ c:0, m:['A', 'A', 'B', 3] }, { c:0, m:['D'] }, { c:7, m:['D'] }, { c:1, m:[] }, null, { c:2, m:['E'], on:false }] })).toEqual([{ c:0, m:['A', 'B'], on:true }, { c:2, m:['E'], on:false }]);
    expect(groupsOf({})).toEqual([]); expect(groupsOf({ groups:'x' })).toEqual([]);
  });
  it('named by its brokers', () => { expect([['NI'], ['NI', 'OD'], ['NI', 'OD', 'CC']].map(groupName)).toEqual(['NI', 'NI + OD', 'NI + 2 more']) });
});

describe('Loaders\' four views', () => {
  it('Lines first, as before; an unknown view is Lines; none of the choices is in the registry (the Screener\'s and the Backtest\'s source)', () => {
    expect(SHAPES[0]).toBe('lines'); expect(P().shape).toBe('lines'); expect(shapeOf({ shape:'x' })).toBe('lines');
    const own = ['shape', 'names', 'band', 'loadOn', 'sellOn', 'groups'], reg = (REG as any).indicators.find((r: any) => r.id === 'FL51').params.map((q: any) => q.key);
    expect(own.every(k => D.inputs.some((f: any) => f.key === k))).toBe(true); expect(own.some(k => reg.includes(k))).toBe(false);
  });
  it('Lines draws a cost line per broker; the other three none, on the same rows', () => {
    const has = (raw: any) => raw._labels.map((_: string, j: number) => raw[`b${j + 1}`].some((v: any) => v !== null)), lines = D.compute(P());
    expect(has(lines).every(Boolean)).toBe(true);
    for (const shape of SHAPES.slice(1)) { const raw = D.compute(P({ shape })); expect(has(raw).some(Boolean)).toBe(false); expect(raw._box.rows.map((x: any) => x.b)).toEqual(lines._box.rows.map((x: any) => x.b)) }
  });
  it('an eye off takes its list off the chart in every view, and leaves its rows in the box', () => {
    const lines = D.compute(P({ sellOn:false })), nl = lines._box.nl;
    lines._labels.forEach((_: string, j: number) => expect(lines[`b${j + 1}`].some((v: any) => v !== null)).toBe(j < nl));
    const z = D.compute(P({ shape:'zone', loadOn:false })); expect(z._lv.zones.map((x: any) => x.id)).toEqual(['s']);
    expect(z._lv.ents.filter((e: any) => e.side === 'l').every((e: any) => !e.on)).toBe(true);
    expect(text(D.box(z, P({ shape:'zone', loadOn:false })))).toContain('Top 2 loaders (net buyers) A');
  });
  it('Zone only: the loaders, the sellers and the groups together, each average the box\'s own figure', () => {
    const p = P({ shape:'zone', groups:[{ c:0, m:['A', 'B'], on:true }, { c:1, m:['D', 'E'], on:false }] }), raw = D.compute(p), z = Object.fromEntries(raw._lv.zones.map((x: any) => [x.id, x]));
    expect(Object.keys(z)).toEqual(['l', 's', 'g0']);                                                        // the group whose eye is off has none
    expect(z.g0.cost).toBe(combinedRow(FC, Q, ['A', 'B'])!.cost); expect(z.g0.dist).toBe(combinedRow(FC, Q, ['A', 'B'])!.dist);
    expect(z.l.lo).toBeLessThanOrEqual(z.l.cost); expect(z.l.hi).toBeGreaterThanOrEqual(z.l.cost);
    const html = D.box(raw, p); expect(text(html)).toContain('Your groups · 2 A + B'); expect(text(html)).toContain('D + E');
    expect(html.match(/ldb-eye off/g)).toHaveLength(1); expect(html).toContain('data-geye="0"');
  });
  it('a group holds a broker the box does not list, with that broker\'s own row', () => {
    const p = P({ side:'load', top:'3', shape:'days', groups:[{ c:0, m:['A', 'D'], on:true }] }), raw = D.compute(p), g = raw._lv.ents.find((e: any) => e.id === 'g0');
    expect(raw._box.rows.some((x: any) => x.b === 'D')).toBe(false); expect(g.rows.D.lots).toBe(combinedRow(FC, Q, ['D'])!.lots);
    expect(g.days.length).toBeGreaterThan(0); expect(D.box(raw, p, [], { grpOpen:[0] })).toMatch(/data-hl="D" class="ldb-gm/);
  });
  it('the box: the four tabs, Hide overlay while a period is picked, Broker labels outside Lines, the loaders warm and the sellers cool', () => {
    const html = (o: any) => { const p = P(o); return D.box(D.compute(p), p) };
    expect(text(html({}))).toContain('Lines Profile + days Profile + zone Zone only');
    expect(html({})).toContain('data-param="band" data-not="1">Hide overlay'); expect(html({ band:false })).toContain('data-param="band" data-not="1" checked>');
    expect(html({ start:'view', end:'view' })).not.toContain('Hide overlay'); expect(pickedEnd(P())).toBe(DATES[25]);
    expect(html({})).not.toContain('Broker labels'); expect(html({ shape:'days' })).toContain('Broker labels'); expect(html({ shape:'days' })).not.toContain('Cost lines');
    expect(html({ shape:'days' })).toContain(`--c:${LOAD_COLORS[0]}`); expect(html({ shape:'days' })).toContain(`--c:${SELL_COLORS[0]}`);
  });
  it('sorted: the groups keep their place on top and sort among themselves', () => {
    const p = P({ groups:[{ c:0, m:['D', 'E'], on:true }, { c:1, m:['A', 'B'], on:true }] }), raw = D.compute(p), order = (dir: 1 | -1) => [...D.box(raw, p, [{ k:'lots', dir }]).matchAll(/data-g="(\d)"/g)].map(m => m[1]);
    expect(order(-1)).toEqual(['1', '0']); expect(order(1)).toEqual(['0', '1']);
  });
  it('a picked period is shaded in every view (def.pickSpan), in Loaders\' own colour', () => {
    for (const shape of SHAPES) expect(D.pickSpan(P({ shape }))).toEqual([DATES[2], DATES[25]]);
    expect(D.pickSpan(P({ start:'view', end:'view' }))).toBeNull(); expect(D.spanColor).toMatch(/^#[0-9a-f]{6}$/); expect(D.spanColor).not.toBe('#0070f3');
  });
});

describe('what the first pictures did not show (the author\'s own reading, 2026-12-26)', () => {
  /** the same definition on another chart */
  const on = (over: any, rows = ROWS, N2 = N, dates = DATES) => { const m = new Map(dates.map((d, k) => [d, k])); return initFlowIndicators({ ...ctx, flowRows:flowRows(rows, N2, d => m.get(d) ?? -1), ...over }).find((d: any) => d.id === 'FL51') as any };
  it('the view starts before the broker data: the drawing starts where the box\'s head says the figures do', () => {
    const d = on({}, ROWS.filter(r => r.d >= DATES[9])), p = P({ start:'view', end:'view', shape:'days' }), raw = d.compute(p);
    expect([raw._box.s, raw._lv.s, raw._lv.e]).toEqual([0, 9, N - 1]); expect(d.box(raw, p)).toContain(raw._lv.day(9));
  });
  it('an intraday chart: a day before its first candle has no place, a day\'s candles are its own', () => {
    const dayOf = Array.from({ length:40 }, (_, i) => 20 + Math.floor(i / 4)), M = { ...ctx.M, intraday:{ days:DATES, daily:DATES.map((d, k) => ({ d, c:CLOSE[k], v:1 })), dayOf } };
    const d = on({ M, dates:dayOf.map((k, i) => `${DATES[k]}T${10 + i % 4}:00`) }), raw = d.compute(P({ shape:'days' }));
    expect([19, 20, 22, 29].map(raw._lv.candles)).toEqual([null, [0, 3], [8, 11], [36, 39]]); expect(raw._lv.ents[0].days.length).toBe(24);
  });
  it('the legend has no complaint where the box lists brokers with a cost, whatever the view and the eyes', () => {
    for (const o of [{ shape:'days' }, { shape:'combo' }, { shape:'zone' }, { loadOn:false, sellOn:false }]) { const p = P({ start:'view', end:'view', ...o }); expect(D.note(N - 1, D.compute(p), p)).toBe('') }
  });
  it('a group\'s broker the box does not list can be highlighted: it is there, not drawn by itself', () => {
    const raw = D.compute(P({ side:'load', shape:'days', groups:[{ c:0, m:['A', 'D'], on:true }] })), e = raw._lv.ents.filter((x: any) => x.id === 'D');
    expect(e).toHaveLength(1); expect([e[0].on, e[0].net, e[0].days.length > 0]).toEqual([false, combinedRow(FC, Q, ['D'])!.lots, true]);
  });
  it('Cost held says so in the cards; a weekly chart counts weeks', () => {
    expect(D.compute(P({ shape:'zone' }))._lv).toMatchObject({ costWord:'Avg buy', unit:'Days' }); expect(D.compute(P({ shape:'zone', cost:'model' }))._lv.costWord).toBe('Cost held');
    expect(on({ M:{ ...ctx.M, tf:'W' } }).compute(P({ shape:'days' }))._lv.unit).toBe('Weeks');
  });
  it('a stock\'s whole history: a group\'s figures ask for its brokers\' rows alone', () => {
    const many = Array.from({ length:1400 }, (_, k) => new Date(Date.UTC(2020, 0, 1 + k)).toISOString().slice(0, 10)), at2 = new Map(many.map((d, k) => [d, k]));
    const rows = many.flatMap((d, k) => Array.from({ length:90 }, (_, b) => ({ d, b:`B${b}`, i:b % 2 ? 'Foreign' : 'Domestic', m:'Regular', bl:100 + b, sl:90 + (k + b) % 20, bv:1e6, sv:1e6, bf:1, sf:1 }))), R = flowRows(rows, 1400, d => at2.get(d) ?? -1);
    asOne(R, ['B1']); const t0 = performance.now(); for (let i = 0; i < 15; i++) { asOne(R, ['B1', `B${i + 2}`]); netDays(R, ['B1', 'B2'], {}, 0, 1399) } expect(performance.now() - t0).toBeLessThan(400);
    expect(asOne(R, ['B1', 'B2']).n).toBe(2800);
  });
});

/* UD660 (the user 2026-12-26: "warnanya benar-benar sulit untuk dibaca. Across broker"; "Pakai Usulan 1") */
describe('the brokers\' colours', () => {
  /** OKLab, times 100, of a colour as seen, or as a red-blind (`p`) or green-blind (`d`) eye sees it (Machado 2009, severity 1) */
  const BLIND = { d:[[.367322, .860646, -.227968], [.280085, .672501, .047413], [-.01182, .04294, .968881]], p:[[.152286, 1.052583, -.204868], [.114503, .786281, .099216], [-.003882, -.048116, 1.051998]] };
  const lab = (hex: string, eye?: 'd' | 'p') => { let v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); if (eye) v = BLIND[eye].map(r => Math.max(0, Math.min(1, r.reduce((s, m, i) => s + m * v[i], 0))));
    const [l, m, s] = [[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566], [.0883024619, .2817188376, .6299787005]].map(r => Math.cbrt(r.reduce((t, k, i) => t + k * v[i], 0)));
    return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s] };
  const apart = (a: string, b: string, eye?: 'd' | 'p') => { const p = lab(a, eye), q = lab(b, eye); return 100 * Math.hypot(...p.map((x, i) => x - q[i])) };
  const nearest = (l: readonly string[], eye?: 'd' | 'p') => Math.min(...l.flatMap((a, i) => l.slice(0, i).map(b => apart(a, b, eye))));
  it('the first five of a side are told apart, by a colour-blind eye too, and none is taken for a candle', () => {
    expect(apart('#9a3412', '#c2571a')).toBeLessThan(15);                                            // the scale: two browns of the colours before
    for (const side of [LOAD_COLORS, SELL_COLORS]) { const five = side.slice(0, 5); expect(nearest(five)).toBeGreaterThan(14); for (const eye of ['d', 'p'] as const) expect(nearest(five, eye)).toBeGreaterThan(8);
      expect(nearest(side)).toBeGreaterThan(9); for (const c of five) for (const candle of ['#089981', '#f23645']) expect(apart(c, candle), c).toBeGreaterThan(10) }
    expect(nearest([...LOAD_COLORS.slice(0, 3), ...SELL_COLORS.slice(0, 3)])).toBeGreaterThan(15);     // the box opens with three of each
    for (const g of GROUP_COLORS) for (const c of [...LOAD_COLORS.slice(0, 5), ...SELL_COLORS.slice(0, 5), ...MINE_COLORS]) expect(apart(g, c), g + c).toBeGreaterThan(14);
  });
  const E = (l: string[], s: string[] = [], x: string[] = []) => [...l.map((id, j) => ({ id, side:'l', c:LOAD_COLORS[j] })), ...s.map((id, j) => ({ id, side:'s', c:SELL_COLORS[j] })), ...x.map((id, j) => ({ id, side:'x', c:MINE_COLORS[j] }))];
  const hold = (o: string, ...a: Parameters<typeof E>) => { const e = E(...a); holdColors(o, e); return Object.fromEntries(e.map(q => [q.id, q.c])) };
  it('a broker keeps its colour while it is listed, whatever its place; a new one takes the first free', () => {
    releaseColors('a'); clearColors(); const one = hold('a', ['NI', 'OD', 'CC'], ['ZP', 'AK']); expect([one.NI, one.OD, one.CC, one.ZP, one.AK]).toEqual([...LOAD_COLORS.slice(0, 3), ...SELL_COLORS.slice(0, 2)]);
    const two = hold('a', ['CC', 'XL', 'NI'], ['AK', 'KZ']); expect([two.CC, two.NI, two.AK]).toEqual([one.CC, one.NI, one.AK]); expect([two.XL, two.KZ]).toEqual([LOAD_COLORS[1], SELL_COLORS[0]]);
    const mine = hold('a', [], [], ['P', 'Q', 'R']); expect(hold('a', [], [], ['Q', 'R'])).toEqual({ Q:mine.Q, R:mine.R });     // one taken off moves no other
  });
  it('a list of five or fewer stays within the five that are told apart best; two Loaders give a broker one colour', () => {
    releaseColors('a'); clearColors(); const ten = [...'ABCDEFGHIJ'], all = hold('a', ten); expect(new Set(Object.values(all)).size).toBe(10);
    const few = hold('a', ['H', 'B', 'J']); expect(few.B).toBe(all.B); expect(Object.values(few).every(c => LOAD_COLORS.indexOf(c) < 5)).toBe(true); expect(new Set(Object.values(few)).size).toBe(3);
    expect(hold('b', ['J', 'K'])).toMatchObject({ J:few.J }); releaseColors('b'); clearColors();
  });
  it('a group\'s broker the box does not list keeps the group\'s colour', () => { const e = [{ id:'D', side:'x', c:GROUP_COLORS[1], listed:false }]; holdColors('a', e); expect(e[0].c).toBe(GROUP_COLORS[1]); releaseColors('a') });
});
