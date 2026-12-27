/* CP241: the candles a scan hands over: the packed form opens to the very bars it was made from, a pack holds the first view of each
   of its stock's patterns, and a finished scan's answer carries the packs of the stocks with a row and of no other. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { historyBars, openCandles, packCandles, packFrom, PACK_MOST, PACK_PAD } from '../../edge-bff/shared/candle-pack.ts';
import { candlesOf, type PatternRow } from '../src/patterns.ts';

const day = (i: number) => new Date(Date.UTC(2026, 0, 2) + i * 864e5).toISOString().slice(0, 10);
const made = (n: number, key: (i: number) => string, f = 1) => { const T: string[] = [], O: number[] = [], H: number[] = [], L: number[] = [], C: number[] = []; let p = 1000;
  for (let i = 0; i < n; i++) { const o = p, c = Math.max(50, p + ((i * 37) % 11 - 5) * 5); T.push(key(i)); O.push(o * f); C.push(c * f); H.push((Math.max(o, c) + 5) * f); L.push((Math.min(o, c) - 5) * f); p = c } return { T, O, H, L, C } };

test('a pack opens to the bars it was made from: daily with holidays, intraday across days, whole prices and split-adjusted ones (to 4 decimals, as the rows)', () => {
  const hours = ['09:00', '10:00', '11:00', '13:30', '14:30'];
  for (const [name, b] of [['daily', made(300, i => day(i + 2 * Math.floor(i / 5)))], ['intraday', made(300, i => `${day(Math.floor(i / 5))}T${hours[i % 5]}`)], ['adjusted', made(120, day, 0.125)], ['a third', made(120, day, 1 / 3)]] as const) {
    const from = 17, p = packCandles(b.T, b.O, b.H, b.L, b.C, from)!, r = openCandles(JSON.parse(JSON.stringify(p)));
    assert.deepEqual(r.t, b.T.slice(from).map(t => t.replace('T', ' ')), name);
    for (const [k, x] of [['o', b.O], ['h', b.H], ['l', b.L], ['c', b.C]] as const) r[k].forEach((v, i) => assert.ok(Math.abs(v - x[from + i]) <= (name === 'a third' ? 5.1e-5 : 1e-9), `${name} ${k} ${i}: ${v} ${x[from + i]}`));
  }
});
test('a bar without a price, or none left, is no pack; an answer whose lists do not agree is refused', () => {
  const b = made(30, day), O = b.O.slice() as (number | null)[]; O[20] = null;
  assert.equal(packCandles(b.T, O, b.H, b.L, b.C, 0), null); assert.ok(packCandles(b.T, O, b.H, b.L, b.C, 21)); assert.equal(packCandles(b.T, b.O, b.H, b.L, b.C, 30), null);
  const p = packCandles(b.T, b.O, b.H, b.L, b.C, 0)!; assert.throws(() => openCandles({ ...p, o: p.o.slice(1) }), /do not agree/); assert.throws(() => openCandles({ ...p, t0: 'yesterday' }), /bar key/);
});
test('the first bar of a pack: the first view of the pattern that reaches furthest back, at most PACK_MOST bars', () => {
  assert.equal(packFrom([[900, 940]], 1000), 900 - historyBars(40) - PACK_PAD);
  assert.equal(packFrom([[900, 940], [700, 800]], 1000), 700 - historyBars(100) - PACK_PAD);
  assert.equal(packFrom([[50, 90]], 1000), 0); assert.equal(packFrom([[2000, 3000]], 4000), 4000 - PACK_MOST);
});
test('the candles of a stock: from its rows, none without a row', () => {
  const b = made(500, day), row = (a: number, z: number) => ({ t_start: b.T[a], anchors: [{ role: 'x', t: b.T[a], price: 1, kind: 'L', provisional: false }, { role: 'y', t: b.T[z], price: 1, kind: 'H', provisional: false }] }) as unknown as PatternRow;
  const p = candlesOf([row(440, 480), row(460, 470)], b as never)!;
  assert.equal(p.t0, b.T[440 - 120 - PACK_PAD]); assert.equal(openCandles(p).t.at(-1), b.T[499]); assert.equal(candlesOf([], b as never), null);
});
