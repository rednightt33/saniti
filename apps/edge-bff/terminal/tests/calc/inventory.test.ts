/* EXEC-ASSET-DERIVATIVES UD1040 (the user 2026-12-29: "loaders versi yang sama, tapi bentuknya timeline, seperti broker inventory", "ok, buat yang overlay juga") */
import { describe, expect, it } from 'vitest';
import { inventory } from '../../src/app/lab/deriv/inventory';
import { inventoryDef, LINES_OF } from '../../src/app/lab/deriv/inventoryDef';
import { spell } from '../../src/app/lab/deriv/period';
import REG from '../../src/app/lab/deriv/registry.json';

const rnd = (() => { let s = 31; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), N = 240, T0 = Date.UTC(2026, 9, 1) / 1000, line = (f: (i: number) => number | null) => Array.from({ length:N }, (_, i) => f(i));
const D: any = { c:line(i => 80 + 5 * Math.sin(i / 20)), xl:line(() => rnd() * 50), xs:line(() => rnd() * 40), yl:line(() => rnd() * 45), ys:line(() => rnd() * 30), s:line(() => rnd() - .5), su:line(() => 100 * (rnd() - .5)), oi:[] as number[] };
let open = 1e5; for (let i = 0; i < N; i++) D.oi.push(open += D.xl[i] + D.xs[i] - D.yl[i] - D.ys[i]);
const sum = (f: (i: number) => number, a: number, b: number) => { let t = 0; for (let i = a; i <= b; i++) t += f(i); return t };

describe('what built up since a candle', () => {
  it('is what was opened less what was closed, each candle at its own price, and longs and shorts are the change of open interest', () => {
    for (const usdt of [true, false]) { const I = inventory(D, 40, 199, usdt), w = (i: number) => usdt ? D.c[i] : 1;
      for (const i of [40, 77, 199]) { expect(I.longs[i]).toBeCloseTo(sum(k => (D.xl[k] - D.yl[k]) * w(k), 40, i), 6); expect(I.shorts[i]).toBeCloseTo(sum(k => (D.xs[k] - D.ys[k]) * w(k), 40, i), 6); expect(I.spot[i]).toBeCloseTo(sum(k => usdt ? D.su[k] : D.s[k], 40, i), 9); expect(I.longs[i]! + I.shorts[i]!).toBeCloseTo(I.oi[i]!, 4) }
      if (!usdt) expect(I.oi[199]).toBeCloseTo(D.oi[199] - D.oi[39], 6); expect([I.longs[39], I.longs[200], I.candles, I.gaps]).toEqual([null, null, 160, 0]) }
    const first = inventory(D, 0, N - 1, false); expect(first.oi[0]).toBeCloseTo(D.xl[0] + D.xs[0] - D.yl[0] - D.ys[0], 9);                    // the first candle there is: what was open before it is not known, what it added is
  });
  it('goes on over a candle nobody can split, which open interest still counts, and says how many there were', () => {
    const E = { ...D, xl:D.xl.map((x: number, i: number) => i === 60 ? null : x) }, I = inventory(E, 40, N - 1, false), J = inventory(D, 40, N - 1, false); expect([I.longs[60], I.gaps, I.candles]).toEqual([I.longs[59], 1, 200]); expect(I.oi).toEqual(J.oi);
    expect(I.oi[100]! - I.longs[100]! - I.shorts[100]!).toBeCloseTo(D.oi[60] - D.oi[59], 6);
    const hole = { ...D, ...Object.fromEntries(['c', 'oi', 'xl', 'xs', 'yl', 'ys', 's', 'su'].map(k => [k, D[k].map((x: any, i: number) => i === 70 || i === N - 1 ? null : x)])) }, H = inventory(hole as any, 40, N - 1, false);
    expect([H.longs[70] === H.longs[69], H.spot[70] === H.spot[69], H.longs[N - 1], H.spot[N - 1]]).toEqual([true, true, null, null]); expect(H.oi[N - 2]).toBeCloseTo(D.oi[N - 2] - D.oi[39], 6);       // a missing candle keeps the line; the newest, not known yet, has none
  });
  it('starts spot where its data begin, and has none without a pair', () => {
    const late = inventory({ ...D, su:D.su.map((x: number, i: number) => i < 90 ? null : x) }, 40, N - 1, true); expect([late.spotFrom, late.spot[89], late.spot[90]]).toEqual([90, null, D.su[90]]); const none = inventory({ ...D, su:line(() => null), s:line(() => null) }, 40, N - 1, true); expect([none.spotFrom, none.spot.every(x => x === null)]).toEqual([null, true]);
  });
});

describe('Futures & Spot Inventory on the chart', () => {
  const keys = Array.from({ length:N }, (_, i) => new Date((T0 + i * 3600) * 1000).toISOString().slice(0, 16).replace('T', ' ')), contract = { state:'ready', version:1, on:() => D } as any; let view: [number, number] = [100, N - 1];
  const make = (key: string, over: any = {}) => inventoryDef((REG as any[]).find(r => r.key === key), { inputs:[] }, { symbol:'CRYPTO:HYPE', tf:'1h', live:true, keys, view:() => view, hl:() => undefined, price:String, ...over } as any, () => over.contract ?? contract, 'HYPE', v => v.toFixed(2), v => v.toFixed(0)) as any;
  const pane = make('dv_inventory'), price = make('dv_inventory_price');
  it('counts from the first candle in view to the newest, from a picked one to its end, or on to the newest', () => {
    const at = (raw: any) => [raw.inv_l.findIndex((x: any) => x !== null), raw.inv_l.filter((x: any) => x !== null).length]; expect(at(pane.compute({}))).toEqual([100, 140]); view = [120, 150]; expect(at(pane.compute({}))).toEqual([120, 120]); expect(pane.viewKey({})).toBe('120');
    const p = { start:keys[50], end:keys[73].slice(0, 14) + '59' }; expect(at(pane.compute(p))).toEqual([50, 24]); expect(at(pane.compute({ ...p, until:'latest' }))).toEqual([50, 190]); expect(pane.viewKey(p)).toBeNull(); expect(pane.spanOn(p)).toEqual([50, 73]); expect(at(pane.compute({ start:'2026-10-03', end:'2026-10-04' }))).toEqual([48, 48]);
    expect(pane.pickPeriod('2026-10-03', '2026-10-04', ['2026-10-03 05:00', '2026-10-04 07:00'])).toEqual({ start:'2026-10-03 05:00', end:'2026-10-04 07:59' }); expect(at(pane.compute({ start:'2027-05-01', end:'2027-05-02' }))).toEqual([-1, 0]); view = [100, N - 1];
  });
  it('draws the lines that are chosen: in its pane under a colour legend, on the price chart against the right axis beside a box', () => {
    const outs = (d: any, p: any) => d.outsOf(p).map((o: any) => o.k); expect(outs(pane, {})).toEqual(['inv_oi', 'inv_l', 'inv_s', 'inv_b']); expect(outs(pane, { show:'spot' })).toEqual(['inv_b']); expect(outs(price, { show:'futures', shortOn:false })).toEqual(['inv_oi', 'inv_l']);
    expect(price.outsOf({}).every((o: any) => o.scale === 'right' && o.fmt(5) === '+5.00' && o.fmt(-5) === '-5.00')).toBe(true); expect(pane.outsOf({}).some((o: any) => o.scale)).toBe(false); expect([typeof price.box, pane.box, typeof pane.keys, price.keys]).toEqual(['function', undefined, 'function', undefined]);
    expect(pane.keys({ spotOn:false }).map((k: any) => k[2])).toEqual(LINES_OF.slice(0, 3).map(w => w.words)); expect((REG as any[]).find(r => r.key === 'dv_inventory').outs.map((o: any) => [o.k, o.colors[0]])).toEqual(expect.arrayContaining(LINES_OF.map(w => [w.out, w.c])));
    const asked = (d: any, p: any) => d.inputs.filter((q: any) => !q.when || q.when(p)).map((q: any) => q.key); expect(asked(pane, {})).toEqual(['start', 'end', 'show', 'unit', 'longOn', 'shortOn', 'oiOn', 'spotOn']); expect(asked(price, { show:'spot' })).toEqual(['start', 'end', 'show', 'unit', 'spotOn', 'box']);
  });
  it('always says since when, that the split is an estimate, and what is missing', () => {
    const raw = pane.compute({ start:'2026-10-03', end:'2026-10-04' }); expect(pane.note(60, raw, {})).toBe('3 Oct – 4 Oct 2026 · longs and shorts are estimates'); expect(pane.note(10, raw, {})).toContain('before the start'); expect(pane.title({ unit:'Coins' })).toBe('Futures & Spot Inventory (HYPE, Binance)');
    const gaps = make('dv_inventory', { contract:{ ...contract, on:() => ({ ...D, xl:D.xl.map((x: any, i: number) => i % 10 ? x : null), su:line(() => null) }) } }), g = gaps.compute({}); expect(gaps.note(150, g, {})).toMatch(/not known in 10% of the period: longs and shorts miss that part · No spot data in this period$/); expect(gaps.note(150, g, { show:'futures' })).not.toContain('spot');
    expect([['loading', 'Loading'], ['failed', 'Could not be loaded: trying again'], ['none', 'No futures data for this coin']].map(([state, text]) => { const d = make('dv_inventory', { contract:{ ...contract, state } }); return d.note(5, d.compute({}), {}) === text })).toEqual([true, true, true]); expect(spell(T0, Infinity)).toBe('from 1 Oct 2026');
  });
  it('its box names each line with its net and its last day, and hides or shows it', () => {
    const raw = price.compute({}), html: string = price.box(raw, {}), text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); for (const w of LINES_OF) { const v = raw[w.out], now = v[N - 1]; expect(html).toContain(`data-hl="${w.name}"`); expect(text).toContain(`${now > 0 ? '+' : ''}${now.toFixed(2)}`); const day = now - v[N - 25]; expect(text).toContain(`${day > 0 ? '+' : ''}${day.toFixed(2)}`); expect(html).toContain(`data-param="${w.on}" data-v="false"`) }
    expect(text).toContain('Futures (longs and shorts are estimates)'); expect(price.box(raw, { show:'spot' })).not.toContain('data-hl="Longs"'); expect(price.box(raw, { longOn:false })).toContain('aria-label="Show longs on the chart"'); expect(price.note(150, raw, {})).toBe(''); expect(price.note(150, raw, { box:false })).toMatch(/^from .*<b style="color:#b45309">Longs<\/b>/);
  });
});
