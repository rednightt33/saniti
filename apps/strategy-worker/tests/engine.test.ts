/* EXEC-STRATEGY-ENGINE S0: the engine against the research's own reading, against itself on data cut at a candle, and against a
   shorter history. The figures of HYPEUSDT_STRATEGIES.md 8.1 on real candles: scripts/parity.ts (market data never enters Git). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { higher } from '../src/bars.ts';
import { compile, read } from '../src/engine.ts';
import { scoreAt } from '../src/nearness.ts';
import { isActive } from '../src/setups.ts';
import { atrAt, plan } from '../src/trades.ts';
import { chart, row, signalOut } from '../src/view.ts';
import { book, EXTRA, reference, series, slice, T0, walk, without } from './made-up.ts';

const DAY = 288;
test('the four setups give the research script\'s signals, stops and ATR, on five made-up markets', () => {
  let n = 0;
  for (const seed of [1891, 7, 42, 303, 9001]) {
    const b = walk(seed, 60 * DAY), x = series(b);
    for (const s of book.setups) {
      const c = compile(s, x), got = read(c).signals, want = reference(b, s.id); n += want.length;
      assert.deepEqual(got.map(q => q.t), want.map(q => q.t), `${s.id}, seed ${seed}: the signals' candles`);
      got.forEach((q, k) => { const p = plan(c, q.extreme, want[k].atr, b.c[q.i]); assert.equal(q.extreme, want[k].low); assert.ok(Math.abs(p.dist_pct - want[k].dist) < 1e-9); if (s.target && 'atr' in s.target) assert.equal(atrAt(c, q.i), want[k].atr) });
    }
  }
  assert.ok(n > 60, `only ${n} signals compared`);
});

test('nothing at a candle reads a later one: stage, events, score, row and signals on data cut there', () => {
  const b = walk(11, 40 * DAY), x = series(b);
  for (const s of [...book.setups, ...EXTRA]) {
    const c = compile(s, x), r = read(c), spots = [...r.signals.slice(-6).flatMap(q => [q.i, q.i + 1]), ...Array.from({ length: 14 }, (_, k) => 15 * DAY + k * 487 + 3)].filter(i => i > 12 * DAY && i < b.t.length);
    for (const i of spots) {
      const cut = compile(s, series(slice(b, 0, i + 1))), q = read(cut);
      assert.equal(q.stage[i], r.stage[i], `${s.id} at ${i}: stage`); assert.equal(q.count[i], r.count[i], `${s.id} at ${i}: events`);
      assert.deepEqual(q.signals.map(z => [z.i, z.extreme]), r.signals.filter(z => z.i <= i).map(z => [z.i, z.extreme]), `${s.id} at ${i}: signals`);
      assert.equal(scoreAt(cut, q, i), scoreAt(c, r, i), `${s.id} at ${i}: score`);
      const w = row(cut, q, 'CRYPTO:TEST'); assert.equal(w.score, scoreAt(c, r, i)); assert.equal(w.signal, r.signals.some(z => z.i === i));
    }
  }
});

test('30 days of candles say what the whole history says', () => {
  const b = walk(77, 120 * DAY), x = series(b), W = 30 * DAY; let n = 0;
  for (const s of book.setups) {
    const r = read(compile(s, x));
    for (const i of [...r.signals.filter(q => q.i > W).filter((_, k) => k % 3 === 0).map(q => q.i), 50 * DAY + 17, 90 * DAY + 101]) {
      const c = compile(s, series(slice(b, i + 1 - W, i + 1))), q = read(c); n++;
      assert.equal(q.stage[W - 1], r.stage[i], `${s.id} at ${i}`);
      const a = r.signals.find(z => z.i === i), z = q.signals.find(y => y.i === W - 1); assert.equal(z?.extreme, a?.extreme);
    }
  }
  assert.ok(n > 15);
});

test('other setups run from data alone: conditions that hold together, and the four turned over to the short side', () => {
  const b = walk(5, 150 * DAY), x = series(b);
  for (const s of EXTRA) {
    const c = compile(s, x), r = read(c); assert.ok(r.signals.length > 2, `${s.id}: ${r.signals.length} signals`);
    for (const q of r.signals) { const p = plan(c, q.extreme, atrAt(c, q.i), b.c[q.i]); assert.ok(p.stop > p.price && (p.target === null || p.target < p.price) && (p.emergency as number) > p.stop, `${s.id}: a short's stop lies over its price, its target under`); assert.ok(q.extreme >= b.h[q.i]) }
    const w = row(c, r, 'CRYPTO:TEST'); assert.equal(w.conditions.length, 4); if (s.order === 'together') { assert.equal(w.left_s, null); assert.ok(w.conditions.every(q => q.turn)) }
  }
  // together: a signal is the first candle on which all hold, not every candle
  const c = compile(EXTRA[0], x), r = read(c), all = (i: number) => c.slots.every(q => q.chains[0][0].cond.met(i));
  for (const q of r.signals) { assert.ok(all(q.i)); assert.ok(!all(q.i - 1)) }
});

test('another coin runs the same way: a price over 80,000 and one under 0.001', () => {
  for (const [p, vol, dec] of [[88200, .0021, 1], [.00042, .0026, 8]] as const) {
    const b = walk(19, 60 * DAY, p, vol, dec), x = series(b, dec);
    for (const s of book.setups) { const c = compile(s, x), r = read(c); assert.deepEqual(r.signals.map(q => q.t), reference(b, s.id).map(q => q.t)); const w = row(c, r, 'CRYPTO:TEST'), g = chart(c, r, b.t.length - 900, b.t.length - 1);
      assert.ok(w.conditions.every(q => !/NaN|undefined|Infinity/.test(JSON.stringify(q)))); assert.ok(g.panes.every(q => q.v.some(v => v !== null && v !== 0)), 'a pane of a small price keeps its figures') }
  }
});

test('missing candles: hours go by the clock, and no signal is lost where the candles are there', () => {
  const b = walk(1891, 30 * DAY), h = higher(without(b, i => i % 12 === 11), 3600), full = higher(b, 3600);
  assert.deepEqual(h.t, full.t);
  // the hour's last candle never traded: the hour is closed by the clock, at the next candle's open
  assert.equal(h.closed[10], -1); assert.equal(h.closed[11], 0); assert.equal(h.ends[10], 1);
  assert.equal(T0 % 86400, 0);
  for (const s of book.setups) assert.doesNotThrow(() => { const c = compile(s, series(without(b, i => i % 97 < 3 || i % 12 === 0))); const r = read(c); row(c, r, 'CRYPTO:TEST'); chart(c, r, 0, c.x.b.t.length - 1); r.signals.forEach(q => signalOut(c, q, 'CRYPTO:TEST')) });
});

test('a signal carries what its chart needs: each condition with its time, in order', () => {
  const b = walk(1891, 60 * DAY), x = series(b); let n = 0;
  for (const s of book.setups) { const c = compile(s, x); for (const q of read(c).signals) { const o = signalOut(c, q, 'CRYPTO:TEST'); n++;
    assert.equal(o.facts.met.length, 4); assert.equal(o.facts.marks.length, 4); assert.ok(o.facts.met.every((m, k) => !k || m.t >= o.facts.met[k - 1].t)); assert.equal(o.facts.met[3].t, q.t + 300); assert.equal(o.facts.marks[3].below, true); assert.ok((o.facts.from as number) < q.t) } }
  assert.ok(n > 10);
});

test('a condition with two roads is named by the one that met it, in the row and in the stored facts', () => {
  const names = new Set<string>(); let waiting = 0;
  for (const seed of [1891, 7, 42, 303, 9001, 11, 77]) { const b = walk(seed, 60 * DAY), x = series(b), c = compile(book.setups.find(s => s.id === 'merah_d')!, x), r = read(c);
    for (const q of r.signals) { const via = q.group!.via[1], want = via ? 'Buy A 5m' : 'Breakout 5m'; names.add(want); assert.equal(signalOut(c, q, 'CRYPTO:TEST').facts.met[1].name, want); const cut = compile(c.setup, series(slice(b, 0, q.i + 1))), w = row(cut, read(cut), 'CRYPTO:TEST'); assert.equal(w.conditions[1].name, want) }
    const w = row(c, r, 'CRYPTO:TEST'); if (w.stage < 2) { waiting++; assert.ok(['Breakout 5m', 'Bull div 5m', 'Buy A 5m'].includes(w.conditions[1].name), w.conditions[1].name); assert.match(w.conditions[1].rule, /swing high, or a bull divergence then buy A/i) } }
  assert.deepEqual([...names].sort(), ['Breakout 5m', 'Buy A 5m']); assert.ok(waiting > 0);
});
test('one dot of two: the row says what is done and how near the next one is, never that the counted dot is the next one', () => {
  const c = compile(book.setups.find(s => s.id === 'merah_a')!, series(walk(1891, 60 * DAY))), r = read(c); let n = 0;
  for (let i = 20 * DAY; i < 60 * DAY && n < 40; i++) if (!r.stage[i] && r.count[i] === 1) { const cut = compile(c.setup, series(slice(c.x.b, 0, i + 1))), q = row(cut, read(cut), 'T').conditions[0]; n++; i += 7;
    assert.deepEqual([q.part!.done, q.part!.of], [1, 2]); assert.ok(q.part!.next < 1, `${q.part!.next}`); assert.ok(Math.abs(q.near - Math.min(.99, (1 + q.part!.next) / 2)) < .0011); assert.equal(q.val, '1 of 2') }
  assert.ok(n > 5);
});
test('the score: met conditions in full, the one in turn by its nearness, the later ones nothing', () => {
  const b = walk(1891, 45 * DAY), c = compile(book.setups[0], series(b)), r = read(c);
  for (let i = 20 * DAY; i < b.t.length; i += 211) { const k = r.stage[i], v = scoreAt(c, r, i); if (k === 4) assert.equal(v, 100); else { assert.ok(v >= Math.floor(k * 25) && v <= (k + 1) * 25, `stage ${k}, score ${v}`) } }
  const i = r.signals[r.signals.length - 1].i; assert.equal(scoreAt(c, r, i), 100); assert.ok(scoreAt(c, r, i + 1) < 100, 'a used group no longer counts');
});
test('UD988: triggers in order beside conditions that must be active: the first candle on which all is so, waited for a while, once per group', () => {
  let n = 0, waited = 0, late = 0;
  for (const seed of [5, 77, 303]) for (const id of ['mixed', 'one_trigger']) {
    const x = series(walk(seed, 150 * DAY)), s = EXTRA.find(q => q.id === id)!, c = compile(s, x), r = read(c), t = x.b.t, wait = s.wait_hours! * 3600;
    // the triggers alone: when is each group through?
    const on = c.active.map(k => c.slots[k].chains[0][0].cond), all = (i: number) => on.every(q => q.met(i));
    const done = id === 'one_trigger' ? t.map((_, i) => i).filter(i => { const own = x.of('15m').at(i); return i > 0 && own !== x.of('15m').at(i - 1) && c.slots[c.chain[0]].chains[0][0].cond.holds!(own) }) : read(compile({ ...s, conditions: s.conditions.filter(q => !isActive(q)), wait_hours: undefined }, x)).signals.map(q => q.i);
    const first = (i: number) => { let k = i; while (k < t.length && t[k] < t[i] + 300 + wait) { if (all(k)) return k; k++ } return -1 }, got = new Set(r.signals.map(q => q.i));
    if (id === 'mixed') for (const i of done) { const k = first(i); if (k < 0) { late++; continue } assert.ok(got.has(k), `${id}, seed ${seed}: through at ${i}, all active at ${k}`); if (k > i) waited++ }
    for (const q of r.signals) { n++; assert.ok(all(q.i), 'every active condition holds on the signal\'s candle'); assert.equal(scoreAt(c, r, q.i), 100); const g = q.group!, i = g.at[g.k - 1]; assert.equal(g.k, c.chain.length); assert.equal(first(i), q.i, `${id}, seed ${seed}: the first such candle after its last trigger at ${i}, within ${s.wait_hours} hours`) }
    if (id === 'one_trigger') assert.ok(r.signals.some(q => q.i === q.group!.at[0]), 'one trigger alone signals on the candle that met it');
  }
  assert.ok(n > 40 && waited > 5 && late > 0, `${n} signals, ${waited} waited for, ${late} given up`);
});
test('UD988: what the page is told while the chain waits: the triggers kept, the active ones as they are now, the hours left', () => {
  const x = series(walk(303, 150 * DAY)), s = EXTRA.find(q => q.id === 'mixed')!, c = compile(s, x), r = read(c); let seen = 0;
  for (let i = 30 * DAY; i < x.b.t.length && seen < 12; i++) if (r.stage[i] === 2 && !r.signals.some(q => q.i === i)) {
    const cut = compile(s, series(slice(x.b, 0, i + 1))), q = read(cut), w = row(cut, q, 'T'); seen++;
    assert.deepEqual(w.conditions.map(k => [k.active ?? false, k.n]), [[true, 1], [false, 2], [false, 3], [true, 4]]); assert.ok(w.conditions[1].met && w.conditions[2].met && !w.signal && w.score < 100 && w.score >= 50);
    assert.ok(!(w.conditions[0].met && w.conditions[3].met)); for (const k of [0, 3]) assert.equal(w.conditions[k].turn, !w.conditions[k].met);
    assert.equal(w.left_s, x.b.t[q.group!.at[1]] + 300 + 6 * 3600 - (x.b.t[i] + 300)); const f = chart(cut, q, 0, i).facts; i += 5; assert.deepEqual(f.marks.map(m => m.n), [2, 3]); assert.equal(f.active, undefined);
  }
  assert.ok(seen > 3); const q = r.signals[0], o = signalOut(c, q, 'T'); assert.deepEqual(o.facts.active, ['EMA 100 1h', 'EMA 50 5m']); assert.equal(o.facts.met.length, 2);
});
