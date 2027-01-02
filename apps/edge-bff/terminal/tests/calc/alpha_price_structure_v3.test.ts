/* EDGE Price Structure V3 (EXEC UD1160): its swings and breaks against V2, what becomes of a break against a plain count written another way, its drawing against its outputs, and the words of its title */
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULTS, DRAWINGS, F, SAYS } from '../../src/calc/indicators';
import '../../src/lab/index';
import { chipAt, endOf, labelAt, swingName } from '../../src/app/structureMarks';
import { priceText } from '../../src/data/priceText';

/* the registry as it is written: the public build leaves a lab entry out */
const REG = JSON.parse(readFileSync(new URL('../../src/data/indRegistry.json', import.meta.url), 'utf8')) as any[];
type Col = (number | null)[];
const KEY = 'alpha_price_structure_v3', V2 = 'alpha_price_structure_v2', N = 5000, rnd = (() => { let s = 4242; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), g = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(6.2832 * rnd());
const C: number[] = []; let px = 3000; for (let i = 0; i < N; i++) { px *= Math.exp(g() * .009 + Math.sin(i / 21) * .003); C.push(Math.round(px / 5) * 5) }
const H = C.map(c => c + 5 * Math.round(rnd() * 5)), L = C.map(c => c - 5 * Math.round(rnd() * 5)), bars = (n = N): any => ({ O:C.slice(0, n), H:H.slice(0, n), L:L.slice(0, n), C:C.slice(0, n), V:C.slice(0, n).map(() => 1), T:C.slice(0, n).map((_, i) => String(i)) });
const run = (p: any = {}, n = N) => F[KEY](bars(n), p) as unknown as Record<string, Col>, v2 = (p: any = {}) => F[V2](bars(), p) as unknown as Record<string, Col>, draw = (p: any = {}, n = N) => DRAWINGS[KEY](bars(n), p).structure!, on = (c: Col) => c.flatMap((v, i) => v === 1 ? [i] : []);
const atr = (i: number) => Array.from({ length:14 }, (_, k) => i - k).reduce((a, j) => a + Math.max(H[j] - L[j], Math.abs(H[j] - C[j - 1]), Math.abs(L[j] - C[j - 1])), 0) / 14;

describe('what it counts', () => {
  const o = run(), s = v2();
  it('the swings and the breaks are V2\'s, with its own settings too', () => {
    for (const p of [{}, { smi_threshold:35, smi_k_length:10 }, { one_signal_per_level:false }]) { const a = run(p), b = v2(p); for (const k of ['break_high', 'break_low', 'confirmed_high', 'confirmed_low', 'swing_high', 'swing_low', 'high_unbroken']) expect(a[k], k).toEqual(b[k]) }
    expect(on(o.break_high).length + on(o.break_low).length).toBeGreaterThan(40);
  });
  it('a break has held after five candles without a close back inside, and failed with the first one; each break ends once', () => {
    const want: Record<string, number[]> = { held_high:[], held_low:[], failed_high:[], failed_low:[] }, all = [...on(o.break_high).map(i => [i, 1]), ...on(o.break_low).map(i => [i, -1])].sort((a, b) => a[0] - b[0]);
    all.forEach(([i, side], k) => { const at = (side > 0 ? s.swing_high : s.swing_low)[i - 1]!, next = all[k + 1]?.[0] ?? Infinity; for (let j = i + 1; j <= i + 5 && j < N; j++) { const back = side * (C[j] - at) < 0, name = side > 0 ? 'high' : 'low'; if (back) { want[`failed_${name}`].push(j); return } if (j === i + 5) { want[`held_${name}`].push(j); return } if (j === next) { /* another break took its place before it was told */ return } } });
    for (const k of Object.keys(want)) expect(on(o[k]), k).toEqual(want[k]); expect(want.held_high.length + want.held_low.length).toBeGreaterThan(8); expect(want.failed_high.length + want.failed_low.length).toBeGreaterThan(8);
  });
  it('a retest: once the price had left the level by half an ATR, the first candle of the next twenty that comes back within a tenth of one and closes on the far side', () => {
    const breaks = [...on(o.break_high).map(i => [i, 1]), ...on(o.break_low).map(i => [i, -1])].sort((a, b) => a[0] - b[0]), want: Record<number, number[]> = { 1:[], [-1]:[] };
    breaks.forEach(([i, side], k) => { const at = (side > 0 ? s.swing_high : s.swing_low)[i - 1]!, a = atr(i), until = breaks[k + 1]?.[0] ?? Infinity; let left = side * (C[i] - at) / a >= .5 - 1e-9; for (let j = i + 1; j <= i + 20 && j < N && j < until; j++) { const far = side * (C[j] - at); if (far < 0) return; if (left && side * ((side > 0 ? L : H)[j] - at) <= .1 * a + 1e-9 * a) { want[side].push(j); return } if (far >= .5 * a - 1e-9 * a) left = true } });
    expect(on(o.retest_high)).toEqual(want[1]); expect(on(o.retest_low)).toEqual(want[-1]); expect(want[1].length + want[-1].length).toBeGreaterThan(8);
  });
  it('the structure: both last swings higher, both lower, or one of each, from the second of each side on', () => {
    const hs: number[] = [], ls: number[] = []; for (let i = 0; i < N; i++) { if (s.confirmed_high[i] === 1) hs.push(s.swing_high[i]!); if (s.confirmed_low[i] === 1) ls.push(s.swing_low[i]!); const two = (x: number[]) => x.length < 2 ? null : +(x.at(-1)! > x.at(-2)!), a = two(hs), b = two(ls); if (s.break_high[i] === null) continue; expect([o.high_class[i], o.low_class[i], o.structure[i]]).toEqual([a, b, a === null || b === null ? null : a + b]) }
    expect(new Set(o.structure.filter(x => x !== null)).size).toBe(3);
  });
  it('reads a candle and the ones before it only', () => { for (const n of [700, 1203]) { const cut = run({}, n); for (const k of Object.keys(o)) expect(cut[k], k).toEqual(o[k].slice(0, n)) } });
  it('a candle without a price ends one run and begins another, and prices in another unit answer the same', () => {
    const b = bars(); b.C = b.C.slice(); b.C[800] = null; const x = F[KEY](b, {}) as unknown as Record<string, Col>; expect(x.break_high[800]).toBeNull(); for (const k of Object.keys(o)) expect(x[k].slice(0, 800), k).toEqual(o[k].slice(0, 800));
    const tiny = (v: number[]) => v.map(y => y / 2 ** 40), t = F[KEY]({ O:tiny(C), H:tiny(H), L:tiny(L), C:tiny(C), V:C } as any, {}) as unknown as Record<string, Col>; for (const k of Object.keys(o)) if (!/^swing/.test(k)) expect(t[k], k).toEqual(o[k]);
  });
});
describe('what it draws', () => {
  const o = run(), d = draw();
  it('every confirmed swing by its name on its own candle, and the one being formed with a question mark', () => {
    const done = d.swings.filter(x => !x.open); expect(done.length).toBe(on(o.confirmed_high).length + on(o.confirmed_low).length); for (const x of done) expect((x.high ? H : L)[x.i]).toBe(x.price); expect(d.swings.filter(x => x.open).length).toBeLessThanOrEqual(1);
    for (const high of [true, false]) { const xs = done.filter(x => x.high === high); xs.forEach((x, k) => expect(x.up).toBe(k ? x.price > xs[k - 1].price : null)) }
    expect([swingName({ i:0, price:1, high:true, up:true }, 'HH / HL'), swingName({ i:0, price:1, high:true, up:false }, 'HH / HL'), swingName({ i:0, price:1, high:false, up:true, open:true }, 'HH / HL'), swingName({ i:0, price:1, high:false, up:null }, 'HH / HL'), swingName({ i:0, price:1, high:false, up:true }, 'Swing High')]).toEqual(['HH', 'LH', 'HL?', 'L', 'Swing Low']);
  });
  it('a level begins on the candle of its swing, one line and one arrow for each break; one that was lost, at once or at its retest, is grey, and "Held" leaves those out', () => {
    const lines = d.levels.filter(l => !l.next), at = new Set(d.swings.map(x => `${x.i} ${x.price} ${x.high}`)); expect(lines.length).toBe(d.breaks.length); expect(d.breaks.map(b => b.i)).toEqual([...on(o.break_high), ...on(o.break_low)].sort((a, b) => a - b)); for (const l of lines) { expect(at.has(`${l.from} ${l.price} ${l.up}`), `${l.from} ${l.price}`).toBe(true); if (l.retest && !l.retest.ok) expect(l.end).toBe(-1) }
    expect(d.breaks.map(b => b.failed)).toEqual(lines.map(l => l.end === -1)); const held = draw({ level:'Held' }); expect(held.levels.filter(l => !l.next)).toEqual(lines.filter(l => l.end >= 0)); expect(held.breaks).toEqual(d.breaks.filter(b => !b.failed)); expect(held.breaks.length).toBeLessThan(d.breaks.length);
    const off = draw({ level:'Off', next:false, retest:false, line:false, words:'Off' }); expect([off.levels, off.breaks, off.line, off.words]).toEqual([[], [], false, 'Off']); expect(draw({ retest:false }).levels.some(l => l.retest)).toBe(false);
  });
  it('the next ones are the last swings no close has gone beyond', () => { for (const n of [500, 900, 1300, N]) { const x = run({}, n), z = n - 1, next = draw({}, n).levels.filter(l => l.next), want = [...(x.high_unbroken[z] === 1 && C[z] <= x.swing_high[z]! ? [['Resistance', x.swing_high[z]]] : []), ...(x.low_unbroken[z] === 1 && C[z] >= x.swing_low[z]! ? [['Support', x.swing_low[z]]] : [])]; expect(next.map(l => [l.next, l.price])).toEqual(want) } });
  it('each broken level is given one word, Held or Failed, and a ring only where the price came back to it (the user 2027-01-01: "either held or failed"); none while it runs', () => {
    const lines = d.levels.filter(l => !l.next), ends = lines.map(l => ({ l, e:endOf(l) })); expect(new Set(ends.map(x => x.e.word).filter(Boolean))).toEqual(new Set(['Held', 'Failed']));
    for (const { l, e } of ends) { expect(e.word).toBe(l.end < 0 ? 'Failed' : l.end > 0 ? 'Held' : null); expect(e.ring).toBe(!!l.retest); expect(e.at).toBe(l.retest ? l.retest.at : l.to) }
    /* a break whose first candles are not over yet says nothing, also where its retest has been; its word comes with the candle that decides it */
    const some = d.breaks.filter(b => b.i > 200).slice(0, 12); let waited = 0; for (const b of some) { const now = draw({}, b.i + 1).levels.filter(l => !l.next).at(-1)!; expect([endOf(now).word, now.end]).toEqual([null, 0]); waited++ } expect(waited).toBe(12);
  });
  it('a label takes the nearest place that covers nothing, inside the pane, and none where all is taken; a chip keeps clear of what stands at the edge', () => {
    expect(labelAt(100, 200, 40, true, [])).toEqual([100, 207]); expect(labelAt(100, 200, 40, false, [])).toEqual([100, 179]); const [x, y] = labelAt(100, 200, 40, true, [[60, 205, 140, 230]])!; expect(x - 20 > 140 || y >= 230 || y + 15 <= 205).toBe(true); expect(labelAt(100, 200, 40, true, [], [[95, 150, 105, 260]])![0]).not.toBe(100);
    expect(labelAt(4, 200, 40, true, [], [], 400)![0]).toBe(23); expect(labelAt(398, 200, 40, true, [], [], 400)![0]).toBe(377); expect(labelAt(100, 200, 40, true, [[0, 0, 400, 400]])).toBe(null);
    /* candles all about the mark: along its own line rather than far off it, and never before the line begins */
    const wall: [number, number, number, number][] = [[150, 100, 400, 300]], on = labelAt(200, 200, 40, true, [], wall, 400, 20)!; expect(on[1]).toBe(207); expect(on[0] + 20).toBeLessThan(150); expect(labelAt(200, 200, 40, true, [], wall, 400, 130)).toBe(null);
    expect([chipAt(200, 300, 400, true, []), chipAt(200, 300, 400, false, [])]).toEqual([180, 203]); const t = chipAt(200, 300, 400, true, [[310, 170, 330, 190]]); expect(t + 17 <= 170).toBe(true);
  });
});
describe('what its title says', () => {
  it('the structure, and each level, told as broken once a close went beyond it', () => {
    const o = run() as any; let seen = new Set<string>(); for (let i = 0; i < N; i++) { const t = SAYS[KEY](o, i, priceText).map(x => x.t); if (o.swing_high[i] === null && o.swing_low[i] === null) { expect(t).toEqual(['No swing yet']); continue }
      const whole = o.structure[i] !== null; if (whole) { expect(t[0]).toBe(o.structure[i] === 2 ? 'Bullish (HH + HL)' : o.structure[i] === 0 ? 'Bearish (LH + LL)' : o.high_class[i] ? 'Mixed (HH + LL)' : 'Mixed (LH + HL)'); seen.add(t[0]) } if (o.swing_high[i] !== null) expect(t).toContain(`resistance ${priceText(o.swing_high[i])}${o.high_unbroken[i] ? '' : ' broken'}`); if (o.swing_low[i] !== null) expect(t).toContain(`support ${priceText(o.swing_low[i])}${o.low_unbroken[i] ? '' : ' broken'}`) }
    expect(seen.size).toBe(4);
  });
  it('its row names the settings the formula takes, and marks the others as drawing alone', () => { const r = REG.find(x => x.key === KEY), calc = Object.keys(DEFAULTS[KEY]); expect(r.params.filter((p: any) => !p.drawn).map((p: any) => p.k).sort()).toEqual(calc.sort()); for (const p of r.params) if (!p.drawn) expect(p.def, p.k).toBe(DEFAULTS[KEY][p.k]) });
});
