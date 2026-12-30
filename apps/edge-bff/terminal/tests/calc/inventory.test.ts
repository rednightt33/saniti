/* EXEC-ASSET-DERIVATIVES UD1040 (the user 2026-12-29: "loaders versi yang sama, tapi bentuknya timeline, seperti broker inventory", "ok, buat yang overlay juga"), and the audit of the
   same day (ERRORS M1692): counted over the period's own rows, on every timeframe the same */
import { describe, expect, it } from 'vitest';
import { inventory, newest, type InventoryRow } from '../../src/app/lab/deriv/inventory';
import { inventoryDef, LINES_OF } from '../../src/app/lab/deriv/inventoryDef';
import { spell } from '../../src/app/lab/deriv/period';
import REG from '../../src/app/lab/deriv/registry.json';
import { Rows, rowSeconds, sumRows, COLUMNS, type Row } from '../../src/data/derivativeRows';

const rnd = (() => { let s = 31; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), H = 3600, DAY = 86400, T0 = Date.UTC(2026, 9, 1) / 1000, N = 24 * 45;
let open = 1e5; const R: InventoryRow[] = Array.from({ length:N }, (_, i) => { const [xl, xs, yl, ys] = [50, 40, 45, 30].map(k => rnd() * k); return { t:T0 + i * H, c:80 + 5 * Math.sin(i / 20), xl, xs, yl, ys, oi:open += xl + xs - yl - ys, s:rnd() - .5, su:100 * (rnd() - .5) } });
const at = (i: number) => T0 + i * H, sum = (f: (r: InventoryRow) => number, a: number, b: number) => R.slice(a, b).reduce((t, r) => t + f(r), 0), without = (i: number, ...keys: (keyof InventoryRow)[]) => R.map((r, k) => k === i ? { ...r, ...Object.fromEntries(keys.map(x => [x, null])) } : r);

describe('what built up since a moment', () => {
  it('is what was opened less what was closed, each row at its own price, and longs and shorts split the change of open interest', () => {
    for (const usdt of [true, false]) { const I = inventory(R.slice(38), at(40), at(200), usdt, H), w = (r: InventoryRow) => usdt ? r.c! : 1; expect([I.t.length, I.t[0], I.t[159]]).toEqual([160, at(40), at(199)]);
      for (const i of [0, 37, 159]) { expect(I.longs[i]).toBeCloseTo(sum(r => (r.xl! - r.yl!) * w(r), 40, 41 + i), 6); expect(I.shorts[i]).toBeCloseTo(sum(r => (r.xs! - r.ys!) * w(r), 40, 41 + i), 6); expect(I.spot[i]).toBeCloseTo(sum(r => usdt ? r.su! : r.s!, 40, 41 + i), 9); expect(I.longs[i]! + I.shorts[i]!).toBeCloseTo(I.oi[i]!, 4) }
      if (!usdt) expect(I.oi[159]).toBeCloseTo(R[199].oi! - R[39].oi!, 6); expect(I.unsplit).toBeLessThan(1e-4 * I.most); expect(I.hole).toBeNull() }
    expect(inventory(R, T0, at(1), false, H).oi[0]).toBeCloseTo(R[0].xl! + R[0].xs! - R[0].yl! - R[0].ys!, 9);                    // the first row there is: what was open before it is not known, what it added is
  });
  it('says how much of open interest\'s change nobody can be named for, in the unit that is shown', () => {
    const I = inventory(without(60, 'xl'), at(40), at(200), false, H), moved = R[60].oi! - R[59].oi!; expect([I.longs[20], I.shorts[20]]).toEqual([I.longs[19], I.shorts[19]]); expect(I.unsplit).toBeCloseTo(Math.abs(moved), 6); expect(newest(I.oi)! - newest(I.longs)! - newest(I.shorts)!).toBeCloseTo(moved, 6);
    expect(inventory(without(60, 'xl'), at(40), at(200), true, H).unsplit).toBeCloseTo(Math.abs(moved) * R[60].c!, 3);
    /* readings that are missing inside a longer row: its parts are the sum of those that are known, and add up to less than it moved (BTC, 22 May 2021) */
    const J = inventory(R.map((r, i) => i === 60 ? { ...r, xl:r.xl! + 500 } : r), at(40), at(200), false, H); expect(J.unsplit).toBeCloseTo(500, 6);
  });
  it('has no longs and no shorts where nobody is known, rather than 0; and keeps its line over a row that is missing, not over the newest', () => {
    const none = inventory(R.map(r => ({ ...r, xl:null })), at(40), at(200), false, H); expect([newest(none.longs), newest(none.shorts)]).toEqual([null, null]); expect(newest(none.oi)).toBeCloseTo(R[199].oi! - R[39].oi!, 6);
    const all = ['c', 'oi', 'xl', 'xs', 'yl', 'ys', 's', 'su'] as const, one = without(70, ...all), I = inventory(one.map((r, i) => i === 199 ? { ...r, ...Object.fromEntries(all.map(k => [k, null])) } as InventoryRow : r), at(40), at(200), false, H);
    expect([I.longs[30] === I.longs[29], I.spot[30] === I.spot[29], I.longs[159], I.spot[159]]).toEqual([true, true, null, null]); expect(I.oi[158]).toBeCloseTo(R[198].oi! - R[39].oi!, 6);
  });
  it('knows where the data of futures and of spot begin, and the longest time without any', () => {
    const late = inventory(R.map((r, i) => i < 90 ? { ...r, oi:null, xl:null, xs:null, yl:null, ys:null } : i < 120 ? { ...r, su:null } : r), at(40), at(200), true, H); expect([late.futuresFrom, at(120)]).toEqual([at(90), at(120)]); expect(late.spotFrom).toBe(at(40));
    expect(inventory(R.map(r => ({ ...r, su:null })), at(40), at(200), true, H).spotFrom).toBeNull(); expect(inventory(R.filter((_, i) => i < 60 || i >= 130), at(40), at(200), false, H).hole).toEqual([at(60), at(130)]);
  });
});

/** a contract of these rows on any timeframe, as the page has one */
const row = (r: InventoryRow): Row => COLUMNS.map(k => (r as any)[k] ?? (k === 'f' ? 0 : null));
const contractOf = (rows: InventoryRow[], more: any = {}) => (tf: string) => { const step = Math.max(H, rowSeconds(tf)), S = new Rows(step), by = new Map<number, Row[]>(); for (const r of rows) by.set(r.t - r.t % step, [...by.get(r.t - r.t % step) ?? [], row(r)]);
  const keys = [...by.keys()], cols = keys.map(k => sumRows(by.get(k)!)); S.addFile({ t:keys, ...Object.fromEntries(COLUMNS.map((name, k) => [name, cols.map(c => c[k])])) }); return { state:'ready', version:1, tf:step === H ? '1h' : tf === '4h' ? '4h' : 'D', late:false, quietSince:() => ({ oi:null, ls:null }), begins:() => S.begins(), between:(a: number, b: number) => S.between(a, b), ...more } as any };
const keysOf = (tf: string) => { const all = R.map(r => new Date(r.t * 1000)), iso = (d: Date) => d.toISOString(); return [...new Set(tf === '1h' ? all.map(d => iso(d).slice(0, 16).replace('T', ' ')) : tf === '4h' ? all.filter(d => d.getUTCHours() % 4 === 0).map(d => iso(d).slice(0, 16).replace('T', ' ')) : tf === 'D' ? all.map(d => iso(d).slice(0, 10))
  : tf === 'M' ? all.map(d => `${iso(d).slice(0, 7)}-01`) : all.map(d => iso(new Date(d.getTime() - (d.getUTCDay() + 6) % 7 * 864e5)).slice(0, 10)))].sort() };
let view: [number, number] = [100, N - 1];
const make = (key: string, tf = '1h', over: any = {}) => { const keys = over.keys ?? keysOf(tf); return inventoryDef((REG as any[]).find(r => r.key === key), { inputs:[] }, { symbol:'CRYPTO:HYPE', tf, live:true, spot:true, keys, view:() => [Math.min(view[0], keys.length - 1), keys.length - 1], hl:() => undefined, price:String, ...over } as any, over.contract ?? contractOf(R), 'HYPE', v => v.toFixed(2), v => v.toFixed(0)) as any };
const ends = (raw: any) => LINES_OF.map(w => newest(raw[w.out])), text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('Futures & Spot Inventory on the chart', () => {
  const pane = make('dv_inventory'), price = make('dv_inventory_price'), keys = keysOf('1h');
  it('counts from the first candle in view to the newest, from a picked one to its end, or on to the newest', () => {
    const span = (raw: any) => [raw.inv_l.findIndex((x: any) => x !== null), raw.inv_l.filter((x: any) => x !== null).length]; expect(span(pane.compute({}))).toEqual([100, N - 100]); view = [120, 150]; expect(span(pane.compute({}))).toEqual([120, N - 120]); expect(pane.viewKey({})).toBe('120');
    const p = { start:keys[50], end:keys[73].slice(0, 14) + '59' }; expect(span(pane.compute(p))).toEqual([50, 24]); expect(span(pane.compute({ ...p, until:'latest' }))).toEqual([50, N - 50]); expect(pane.viewKey(p)).toBeNull(); expect(pane.spanOn(p)).toEqual([50, 73]); expect(span(pane.compute({ start:'2026-10-03', end:'2026-10-04' }))).toEqual([48, 48]);
    expect(pane.pickPeriod('2026-10-03', '2026-10-04', ['2026-10-03 05:00', '2026-10-04 07:00'])).toEqual({ start:'2026-10-03 05:00', end:'2026-10-04 07:59' }); view = [100, N - 1];
    expect(span(pane.compute({ end:'2026-10-12' }))).toEqual([100, 288 - 100]);                                                          // an end typed without a start
    const none = (q: any) => { const raw = pane.compute(q); return [ends(raw), pane.note(5, raw, {})] }; expect(none({ start:'2027-05-01', end:'2027-05-02' })).toEqual([[null, null, null, null], 'No futures data in this period']); expect(none({ start:'2026-10-12', end:'2026-10-05' })[1]).toBe('The period ends before it starts');
  });
  it('counts the period that was picked and not the candles it lies in: the same figures on every timeframe', () => {
    for (const p of [{ start:'2026-10-14', end:'2026-10-20' }, { start:'2026-10-14 05:00', end:'2026-10-14 09:59' }, { start:'2026-10-14', end:'2026-10-20', until:'latest' }]) for (const unit of ['USDT', 'Coins']) {
      const [a, b] = p.end.length > 10 ? [24 * 13 + 5, 24 * 13 + 10] : [24 * 13, p.until ? N : 24 * 20], w = (r: InventoryRow) => unit === 'Coins' ? 1 : r.c!, want = [sum(r => (r.xl! - r.yl!) * w(r), a, b), sum(r => (r.xs! - r.ys!) * w(r), a, b), 0, sum(r => unit === 'Coins' ? r.s! : r.su!, a, b)]; want[2] = want[0] + want[1];
      for (const tf of ['1h', '4h', 'D', 'W', 'M']) { const d = make('dv_inventory_price', tf), got = ends(d.compute({ ...p, unit })); got.forEach((v, i) => expect(v, `${tf} ${unit} ${p.start} ${LINES_OF[i].name}`).toBeCloseTo(want[i], 3)); expect(d.compute({ ...p, unit })._to).toBe(p.until ? Infinity : at(b)) }
    }
  });
  it('keeps the rows between two candles of a coin that trades little', () => {
    const thin = keys.filter((_, i) => i % 7 !== 3), d = make('dv_inventory', '1h', { keys:thin }), p = { start:keys[200], end:keys[399].slice(0, 14) + '59', unit:'Coins' }; expect(newest(d.compute(p).inv_l)).toBeCloseTo(sum(r => r.xl! - r.yl!, 200, 400), 6);
    const raw = d.compute(p), of = (i: number) => raw.inv_l[thin.indexOf(keys[i])]; expect(thin.includes(keys[206])).toBe(false); expect([of(205), of(207)].map((v, i) => v - sum(r => r.xl! - r.yl!, 200, [206, 208][i])).every(v => Math.abs(v) < 1e-6)).toBe(true);      // with the candle after it: a closed candle does not change
    const short = d.compute({ start:keys[200], end:keys[206].slice(0, 14) + '59', unit:'Coins' }); expect(short.inv_l[thin.indexOf(keys[205])]).toBeCloseTo(sum(r => r.xl! - r.yl!, 200, 207), 6); expect(short.inv_l[thin.indexOf(keys[207])]).toBeNull();
  });
  it('has no figure on the weeks and months before the data, and the right ones after them', () => {
    for (const tf of ['W', 'M']) { const more = [...(tf === 'W' ? ['2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21'] : ['2026-07-01', '2026-08-01', '2026-09-01']), ...keysOf(tf)], was = view; view = [0, more.length - 1]; const d = make('dv_inventory', tf, { keys:more }), raw = d.compute({ unit:'Coins' }); view = was;
      expect(raw.inv_oi[0]).toBeNull(); expect(raw.inv_l[1]).toBeNull(); expect(newest(raw.inv_oi)).toBeCloseTo(R[N - 1].oi! - 1e5, 5); expect(d.note(more.length - 1, raw, { unit:'Coins' })).toContain('Futures counted from 1 Oct 2026: the data begins there');
      const D = new Rows(DAY); D.addFile({ t:R.filter((_, i) => i % 24 === 0).map(r => r.t), c:R.filter((_, i) => i % 24 === 0).map(r => r.c), xl:R.filter((_, i) => i % 24 === 0).map(r => r.xl) }); expect(D.on(more.map(k => Date.parse(k) / 1000), true).xl[0]).toBeNull() }
  });
  it('stops at the end of the chart\'s last candle when the contract\'s figures run ahead of its prices', () => {
    for (const [tf, k, b] of [['1h', N - 60, N - 60], ['D', 40, 24 * 40], ['W', 5, 24 * (4 + 4 * 7)], ['M', 1, 24 * 31]] as [string, number, number][]) { const d = make('dv_inventory_price', tf, { keys:keysOf(tf).slice(0, k) }), p = { unit:'Coins', start:'2026-10-14', end:'2026-10-14', until:'latest' }, raw = d.compute(p);
      expect(newest(raw.inv_l), tf).toBeCloseTo(sum(r => r.xl! - r.yl!, 24 * 13, b), 6); expect(newest(raw._day.longs), tf).toBeCloseTo(sum(r => r.xl! - r.yl!, b - 24, b), 6); expect(d.note(k - 1, raw, { ...p, box:false })).toMatch(/^from 14 Oct 2026 /) }
  });
  it('its 24 hours are the last 24 hours of the period on every timeframe, and none of a shorter one', () => {
    const cells = (d: any, p: any) => [...d.box(d.compute(p), p).matchAll(/<td class="(?:up|down|)">([^<]*)<\/td>/g)].map(m => m[1]), day = (a: number, b: number) => sum(r => r.xl! - r.yl!, a, b), written = (v: number) => (v > 0 ? '+' : '') + v.toFixed(2);
    for (const tf of ['1h', '4h', 'D', 'W', 'M']) { const d = make('dv_inventory_price', tf); expect(cells(d, { unit:'Coins', start:'2026-10-14', end:'2026-10-20' })[1], tf).toBe(written(day(24 * 19, 24 * 20))); expect(cells(d, { unit:'Coins', start:'2026-10-14', end:'2026-10-20', until:'latest' })[1], tf).toBe(written(day(N - 24, N)));
      expect(cells(d, { unit:'Coins', start:'2026-10-14 05:00', end:'2026-10-14 09:59' })[1], tf).toBe('—') }
    expect(price.box(price.compute({ start:'2026-10-14', end:'2026-10-20' }), {})).toContain('The change over the last 24 hours of the period');
  });
  it('draws the lines that are chosen: in its pane under a colour legend, on the price chart against the right axis beside a box', () => {
    const outs = (d: any, p: any) => d.outsOf(p).map((o: any) => o.k); expect(outs(pane, {})).toEqual(['inv_oi', 'inv_l', 'inv_s', 'inv_b']); expect(outs(pane, { show:'spot' })).toEqual(['inv_b']); expect(outs(price, { show:'futures', shortOn:false })).toEqual(['inv_oi', 'inv_l']);
    expect(price.outsOf({}).every((o: any) => o.scale === 'right' && o.fmt(5) === '+5.00' && o.fmt(-5) === '-5.00')).toBe(true); expect(pane.outsOf({}).some((o: any) => o.scale)).toBe(false); expect([typeof price.box, pane.box, typeof pane.keys, price.keys]).toEqual(['function', undefined, 'function', undefined]);
    expect(pane.keys({ spotOn:false }).map((k: any) => k[2])).toEqual(LINES_OF.slice(0, 3).map(w => w.words(false))); expect((REG as any[]).find(r => r.key === 'dv_inventory').outs.map((o: any) => [o.k, o.colors[0]])).toEqual(expect.arrayContaining(LINES_OF.map(w => [w.out, w.c])));
    const asked = (d: any, p: any) => d.inputs.filter((q: any) => !q.when || q.when(p)).map((q: any) => q.key); expect(asked(pane, {})).toEqual(['start', 'end', 'show', 'unit', 'longOn', 'shortOn', 'oiOn', 'spotOn']); expect(asked(price, { show:'spot' })).toEqual(['start', 'end', 'show', 'unit', 'spotOn', 'box']);
  });
  it('calls the change of open interest exact in coins alone', () => { const says = (unit: string) => pane.keys({ unit }).find((k: any) => k[0] === 'inv_oi')[2]; expect([says('Coins'), says('USDT')]).toEqual(['Perubahan open interest (tepat)', 'Perubahan open interest (koin × harga saat itu)']) });
  it('always says since when, that the split is an estimate, and what is missing', () => {
    const raw = pane.compute({ start:'2026-10-03', end:'2026-10-04' }); expect(pane.note(60, raw, {})).toBe('3 Oct – 4 Oct 2026 · longs and shorts are estimates'); expect(pane.note(10, raw, {})).toBe('3 Oct – 4 Oct 2026 · before the start'); expect(pane.title({ unit:'Coins' })).toBe('Futures & Spot Inventory (HYPE, Binance)'); expect(pane.note(60, raw, { show:'spot' })).toBe('3 Oct – 4 Oct 2026');
    const says = (rows: InventoryRow[], p: any = {}, over: any = {}) => { const d = make('dv_inventory', '1h', { contract:contractOf(rows, over.late ? { late:true } : {}), ...over }); return d.note(N - 1, d.compute(p), p) };
    expect(says(R.map((r, i) => i % 10 ? r : { ...r, xl:null }), { unit:'Coins' })).toMatch(/ · [\d.]+ HYPE of the change in open interest could not be split into longs and shorts \(missing data\)$/);
    expect(says(R.map((r, i) => i < 300 ? { ...r, oi:null, xl:null, xs:null, yl:null, ys:null } : r))).toContain('Futures counted from 13 Oct 2026 12:00: the data begins there'); expect(says(R.map((r, i) => i < 300 ? { ...r, su:null } : r))).toContain('Spot counted from 13 Oct 2026 12:00: the data begins there');
    expect(says(R.map(r => ({ ...r, su:null })))).toContain('No spot data in this period'); expect(says(R, {}, { spot:false })).toContain('No Binance spot pair for this coin'); expect(says(R.filter((_, i) => i < 240 || i >= 480))).toContain('No futures data 11 Oct – 20 Oct 2026'); expect(says(R, {}, { late:true })).toContain('Live figures are late'); expect(says(R, { start:'2026-10-03', end:'2026-10-04' }, { late:true })).not.toContain('late');
    expect([['loading', 'Loading'], ['failed', 'Could not be loaded: trying again'], ['none', 'No futures data for this coin']].map(([state, words]) => { const d = make('dv_inventory', '1h', { contract:contractOf(R, { state }) }); return d.note(5, d.compute({}), {}) === words })).toEqual([true, true, true]); expect(spell(T0, Infinity)).toBe('from 1 Oct 2026');
  });
  it('its box names each line with its net, and hides or shows it; without the box the row in the legend says as much', () => {
    const raw = price.compute({}), html: string = price.box(raw, {}), words = text(html); for (const w of LINES_OF) { const now = newest(raw[w.out])!; expect(html).toContain(`data-hl="${w.name}"`); expect(words).toContain(`${now > 0 ? '+' : ''}${now.toFixed(2)}`); expect(html).toContain(`data-param="${w.on}" data-v="false"`) }
    expect(words).toContain('Futures (longs and shorts are estimates)'); expect(html).toContain('always as many longs as shorts'); expect(price.box(raw, { show:'spot' })).not.toContain('data-hl="Longs"'); expect(price.box(raw, { longOn:false })).toContain('aria-label="Show longs on the chart"'); expect(price.note(150, raw, {})).toBe('');
    expect(price.note(150, raw, { box:false })).toMatch(/^from .*<b style="color:#b45309">Longs<\/b>.* · longs and shorts are estimates$/);
  });
});
