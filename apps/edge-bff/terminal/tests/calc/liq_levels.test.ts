/* Liquidation Levels (DV22, EXEC UD1178): the formula against a count by hand and against one written apart (loops over everything, no trees), the same on a past that is cut off, and the definition the chart reads */
import { describe, expect, it, test, vi } from 'vitest';
import { GRAIN, Heat, LEVERAGES, levelPrice, levelsOf, standing, zonesOf, type LiqBar, type LiqRow } from '../../src/app/lab/deriv/liqLevels';
import { liqLevelsDef, LIQ_INPUTS } from '../../src/app/lab/deriv/liqLevelsDef';
import { heatPoints, LiqLevelsPaint } from '../../src/app/lab/deriv/liqLevelsPaint';
import REG from '../../src/app/lab/deriv/registry.json';

const H = 3600, DAY = 86400, T0 = Date.UTC(2026, 9, 1) / 1000, rnd = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(77);
const row = (i: number, c: number, more: Partial<LiqRow> = {}): LiqRow => ({ t:T0 + i * H, end:T0 + (i + 1) * H, c, oi:1000, xl:0, xs:0, yl:0, ys:0, ...more }), bar = (i: number, h: number, l: number): LiqBar => ({ t:T0 + i * H, end:T0 + (i + 1) * H, h, l });
/** a walk of `n` hours: closes, the candles round them, and who opened and closed */
function walk(n: number, size = .006) { const rows: LiqRow[] = [], bars: LiqBar[] = []; let c = 100, oi = 1e5; for (let i = 0; i < n; i++) { const o = c; c *= 1 + size * (rnd() - .5) * 2; const up = rnd() < .5 ? rnd() * 900 : 0, down = rnd() < .5 ? rnd() * 900 : 0, long = rnd(); oi += up - down;
  rows.push(row(i, c, { oi, xl:up * long, xs:up * (1 - long), yl:down * (1 - long), ys:down * long })); bars.push(bar(i, Math.max(o, c) * (1 + size * rnd() * .5), Math.min(o, c) * (1 - size * rnd() * .5))) } return { rows, bars } }
/** every level that stands after the last candle, counted again without the trees and the sums of logarithms */
function plain(rows: LiqRow[], bars: LiqBar[], levs: number[], days: number) { const out = new Map<string, number>(), end = bars[bars.length - 1].end;
  rows.forEach((r, i) => { const up = r.xl! + r.xs!; if (!up) return; if (r.t + days * DAY < end && bars.some(b => b.t >= r.t + days * DAY)) return; const entry = ((rows[i - 1]?.c ?? r.c!) + r.c!) / 2; let w = up / r.oi!; for (const q of rows.slice(i + 1)) { const d = q.yl! + q.ys!; w *= 1 - d / (q.oi! - q.xl! - q.xs! + d) }
    const after = bars.filter(b => b.t >= r.end), first = after[0]?.t ?? Infinity, inside = rows.slice(i + 1).filter(q => q.end <= first).map(q => q.c!);
    for (const lev of levs) for (const side of [0, 1] as const) { const p = levelPrice(side, entry, lev); if (after.every(b => side ? b.h < p : b.l > p) && inside.every(c => side ? c < p : c > p)) out.set(`${side}|${lev}|${r.t}`, w) } }); return out }

describe('the levels', () => {
  it('stand where a position of that leverage is closed: 100 at 10x goes at 90.45 and 109.45', () => {
    expect([levelPrice(0, 100, 10), levelPrice(1, 100, 10), levelPrice(0, 100, 50), levelPrice(1, 100, 50)].map(x => +x.toFixed(2))).toEqual([90.45, 109.45, 98.49, 101.49]);
  });
  it('are known from the candle after their row, lose what is closed, and end at the candle that reaches them', () => {
    /* 100 opened at 100 in hour 1; a tenth of everything closed in hour 3; the low of hour 5 reaches the long's 98.49 and no more */
    const rows = [row(0, 100), row(1, 100, { xl:60, xs:40 }), row(2, 100), row(3, 100, { oi:900, yl:100 }), row(4, 100, { oi:900 }), row(5, 99, { oi:900 }), row(6, 99, { oi:900 })], bars = [0, 1, 2, 3, 4].map(i => bar(i, 100.2, 99.8)).concat(bar(5, 100, 98.4), bar(6, 99.5, 98.6)), L = levelsOf(rows, bars, [50], 7), by = (s: number) => L.list.find(x => x.side === s)!;
    expect(L.list.map(x => [x.side, x.a, x.b])).toEqual([[0, 2, 5], [1, 2, 7]]); expect(by(1).q * L.left[2]).toBeCloseTo(.1, 12); expect(by(1).q * L.left[3]).toBeCloseTo(.09, 12); expect(standing(L).map(x => [x.side, +x.w.toFixed(6)])).toEqual([[1, .09]]);
  });
  it('of a position older than the days asked are left out, on the candle it grows too old', () => {
    const rows = Array.from({ length:80 }, (_, i) => row(i, 100, i === 5 ? { xl:10 } : {})), bars = rows.map((_, i) => bar(i, 100.1, 99.9)); expect(levelsOf(rows, bars, [25], 1).list.map(x => [x.a, x.b])).toEqual([[6, 29], [6, 29]]); expect(levelsOf(rows, bars, [25], 30).list.map(x => x.b)).toEqual([80, 80]);
  });
  it('are those of a count written apart, on a thousand hours and on the days made of them', () => {
    const { rows, bars } = walk(1000), all = [...LEVERAGES]; for (const days of [2, 7, 30]) for (const [name, B] of [['hours', bars], ['days', Array.from({ length:41 }, (_, d) => bars.slice(d * 24, d * 24 + 24)).filter(x => x.length === 24).map((x): LiqBar => ({ t:x[0].t, end:x[23].end, h:Math.max(...x.map(b => b.h)), l:Math.min(...x.map(b => b.l)) }))]] as const) {
      const R = rows.filter(r => r.end <= B[B.length - 1].end), mine = new Map(standing(levelsOf(R, B, all, days)).map(x => [`${x.side}|${x.lev}|${x.t}`, x.w])), other = plain(R, B, all, days); expect([...mine.keys()].sort(), `${name} ${days}d`).toEqual([...other.keys()].sort()); expect(mine.size).toBeGreaterThan(20); for (const [k, w] of other) expect(mine.get(k)! / w).toBeCloseTo(1, 9) }
  });
  it('of a day count the hours left of it: a day\'s candle alone does not say that the price came back', () => {
    /* in at 100 in the first hour, 98 in the third: the long of 100x is gone although no later day reaches it */
    const rows = Array.from({ length:48 }, (_, i) => row(i, i === 2 ? 98 : 100, i === 0 ? { xl:10 } : {})), days = [0, 1].map((d): LiqBar => ({ t:T0 + d * DAY, end:T0 + (d + 1) * DAY, h:100.1, l:d ? 99.9 : 97.9 })); expect(levelsOf(rows, days, [100], 7).list.map(x => x.side)).toEqual([1]);
  });
  it('on a candle are the same whatever comes after it', () => {
    const { rows, bars } = walk(600), whole = new Heat(levelsOf(rows, bars, [25, 50, 100], 7), .2); let looked = 0;
    for (const cut of [150, 333, 480]) { const part = new Heat(levelsOf(rows.slice(0, cut), bars.slice(0, cut), [25, 50, 100], 7), .2); for (const side of [0, 1] as const) for (let k = 350; k < 700; k++) { const a = whole.at(side, k)?.[cut - 1] ?? 0, b = part.at(side, k)?.[cut - 1] ?? 0; if (a || b) { looked++; expect(a / b).toBeCloseTo(1, 5) } } } expect(looked).toBeGreaterThan(100);
  });
});
describe('the heatmap and the zones', () => {
  const { rows, bars } = walk(700), L = levelsOf(rows, bars, [25, 50, 100], 7), now = standing(L), price = rows[699].c!;
  it('add up what stands in a step of price on each candle, and nothing where all of it is gone', () => {
    const heat = new Heat(L, .25); let gone = 0; for (const side of [0, 1] as const) for (let k = 300; k < 560; k++) { const r = heat.at(side, k), mine = L.list.filter(x => x.side === side && Math.floor(x.price / .25) === k); if (!mine.some(x => x.a < 700)) { expect(r).toBeNull(); continue }
      for (const i of [60, 300, 555, 699]) { const want = mine.filter(x => x.a <= i && i < x.b).reduce((s, x) => s + x.q * L.left[i], 0); if (want) expect(r![i] / want).toBeCloseTo(1, 5); else { expect(r![i]).toBe(0); gone++ } } } expect(gone).toBeGreaterThan(20); expect(heat.full).toBeGreaterThan(0);
  });
  it('are the fullest, apart from one another, longs under the price and shorts over it', () => {
    for (const side of [0, 1] as const) { const Z = zonesOf(now, side, price, 3), all = now.filter(x => x.side === side).reduce((s, x) => s + x.w, 0); expect(Z.length).toBe(3); expect(zonesOf(now, side, price, 1)).toEqual(Z.slice(0, 1));
      const s = [...Z].sort((a, b) => a.lo - b.lo); s.forEach((z, i) => { expect(side ? z.hi > price : z.lo < price).toBe(true); expect(z.hi - z.lo).toBeLessThanOrEqual(9.001 * price * GRAIN); if (i) expect(z.lo).toBeGreaterThanOrEqual(s[i - 1].hi - 1e-9);
        expect(z.w).toBeCloseTo(now.filter(x => x.side === side && x.price >= z.lo - 1e-9 && x.price < z.hi - 1e-9 && (side ? x.price > price : x.price < price)).reduce((t, x) => t + x.w, 0), 9); expect(z.w).toBeLessThanOrEqual(all + 1e-12) }) }
  });
});
describe('the definition', () => {
  const r = (REG as any[]).find(x => x.id === 'DV22'), keys = (n: number) => Array.from({ length:n }, (_, i) => new Date((T0 + i * H) * 1000).toISOString().slice(0, 16)), { rows, bars } = walk(500);
  const api = (more: any = {}): any => ({ symbol:'CRYPTO:BTC', tf:'1h', live:true, spot:true, keys:keys(500), view:() => [0, 499], hl:() => undefined, price:(v: number) => v.toFixed(2), bars:() => ({ H:bars.map(b => b.h), L:bars.map(b => b.l), C:rows.map(x => x.c) }), ...more });
  const contract = (more: any = {}) => (tf: string): any => ({ tf, state:'ready', version:1, late:false, begins:() => T0 - 90 * DAY, between:(a: number, b: number) => rows.filter(x => x.t >= a && x.t < b), ...more }), def = (a = api(), c = contract()) => liqLevelsDef(r, {}, a, c) as any, p = Object.fromEntries(LIQ_INPUTS.map(q => [q.key, q.def]));
  it('opens with the three views, Zones first, 25x to 100x and seven days, and says so in its title', () => {
    expect(LIQ_INPUTS.map(q => [q.key, q.def])).toEqual([['view', 'zones'], ['lev', ['25', '50', '100']], ['days', 7], ['top', 3]]); expect((LIQ_INPUTS[0] as any).options).toEqual(['zones', 'profile', 'heatmap']); expect(def().title(p)).toBe('Liquidation Levels (est., 25/50/100x, 7d)'); expect(def().title({ ...p, lev:['100', '10'], days:99 })).toBe('Liquidation Levels (est., 10/100x, 30d)');
  });
  it('counts the same levels as the formula alone, and only the zones again when the price moves inside its candle', () => {
    let asked = 0; const close = rows.map(x => x.c!), d = def(api({ bars:() => ({ H:bars.map(b => b.h), L:bars.map(b => b.l), C:close }) }), contract({ between:() => { asked++; return rows } })), a = d.compute(p)._liq; expect(a.now).toEqual(standing(levelsOf(rows, bars, [25, 50, 100], 7))); d.compute({ ...p, view:'heatmap' }); close[499] *= 1.0001; const b = d.compute(p)._liq; expect([asked, b.price]).toEqual([1, close[499]]); expect(b.levels).toBe(a.levels);
  });
  it('speaks of the nearest zone of each side, and says why there is none', () => {
    (globalThis as any).document = { documentElement:{ classList:{ contains:() => false } } }; const d = def(), raw = d.compute(p), z = raw._liq.zones, near = (s: number) => z.filter((q: any) => q.side === s).map((q: any) => (q.lo + q.hi) / 2).sort((a: number, b: number) => Math.abs(a - rows[499].c!) - Math.abs(b - rows[499].c!))[0];
    expect(d.note(0, raw, p).replace(/<[^>]+>/g, '')).toMatch(new RegExp(`^Nearest zone: longs ${near(0).toFixed(2)} \\(−\\d+\\.\\d%\\) · shorts ${near(1).toFixed(2)} \\(\\+\\d+\\.\\d%\\)$`));
    (globalThis as any).document = { documentElement:{ classList:{ contains:() => true } } }; expect(d.note(0, raw, p).replace(/<[^>]+>/g, '')).toMatch(/^longs&nbsp;−\d+\.\d% · shorts&nbsp;\+\d+\.\d%$/);
    const say = (x: any, q = p) => x.note(0, x.compute(q), q); expect([say(def(api({ live:false }))), say(d, { ...p, lev:[] }), say(def(api(), contract({ state:'loading' }))), say(def(api(), contract({ state:'none' }))), say(def(api(), contract({ state:'failed' })))]).toEqual(['Needs live data', 'Choose a leverage in the settings', 'Loading', 'No futures data for this coin', 'Could not be loaded: trying again']); delete (globalThis as any).document;
  });
});

describe('the heatmap as a picture', () => {
  const two = { list:[{ side:0 as const, lev:25, price:101, t:0, a:1, b:4, q:1 }, { side:1 as const, lev:25, price:131, t:0, a:2, b:5, q:.5 }, { side:1 as const, lev:50, price:104, t:0, a:3, b:5, q:.5 }], left:new Float64Array([1, 1, 1, .5, .5]), n:5 };
  test('a point for each candle and step: the colour of its side, as strong as what stood there, nothing before the first level; what both sides hold is laid over one another', () => {
    const heat = new Heat(two, 10), px = heatPoints(heat, 10, 4)!, w = 4, at = (i: number, k: number) => [...px.slice(4 * ((13 - k) * w + i - 1), 4 * ((13 - k) * w + i - 1) + 4)], strength = (v: number) => Math.trunc(255 * (.05 + .8 * Math.min(1, v / heat.full) ** 1.5)), near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(1);
    expect([heat.first, px.length]).toEqual([1, 4 * 4 * 4]); expect(heatPoints(heat, 40, 4)).toBe(null); expect([at(1, 13)[3], at(1, 11)[3], at(4, 12)[3]]).toEqual([0, 0, 0]);
    near(at(1, 10)[3], strength(heat.at(0, 10)![1])); near(at(2, 13)[3], strength(heat.at(1, 13)![2])); expect(at(1, 10).slice(0, 3)).not.toEqual(at(2, 13).slice(0, 3)); const both = at(3, 10), a = strength(.5) / 255, b = strength(.25) / 255; near(both[3], 255 * (b + a * (1 - b)));
  });
  test('while the chart moves its grain stays; anew once it stands still, a few tiles at a drawing, and the picture of before is shown until the new one is whole', () => {
    vi.useFakeTimers(); let later = 0; vi.stubGlobal('window', globalThis); vi.stubGlobal('requestAnimationFrame', () => ++later);
    try { const p = Object.create(LiqLevelsPaint.prototype) as any, v = { levels:two } as any, made: number[] = []; let drawn = 0; Object.assign(p, { pic:null, next:null, rest:0, still:false, update:() => { drawn++ }, span:() => [0, 4], tile:(_: unknown, m: number) => { made.push(m); return null } });
      const first = p.picture(v, 10, 1); expect([first.heat.step, made.length, later]).toEqual([10, 5, 0]); expect(p.picture(v, 20, 1)).toBe(first); vi.advanceTimersByTime(119); expect(drawn).toBe(0); expect(p.picture(v, 25, 1)).toBe(first); vi.advanceTimersByTime(120); expect([drawn, made.length]).toEqual([1, 5]);
      expect([p.picture(v, 25, 1), p.picture(v, 25, 1)]).toEqual([first, first]); expect([made.length, later]).toEqual([9, 2]); const next = p.picture(v, 25, 1); expect([next.heat.step, made.length, later]).toEqual([25, 10, 2]); expect(p.picture(v, 20, 1)).toBe(next); expect(p.picture(v, 25, 1)).toBe(next); vi.advanceTimersByTime(500); expect(drawn).toBe(1);
      /* a grain that no longer reads, and other levels, are begun at once and shown the same way */
      expect([p.picture(v, 100, 1), p.picture(v, 100, 1)]).toEqual([next, next]); expect(p.picture(v, 100, 1).heat.step).toBe(100); const other = { levels:{ ...two } } as any, was = p.picture(v, 100, 1); expect([p.picture(other, 100, 1), p.picture(other, 100, 1)]).toEqual([was, was]); expect(p.picture(other, 100, 1).of).toBe(other.levels);
    } finally { vi.useRealTimers(); vi.unstubAllGlobals() }
  });
});
