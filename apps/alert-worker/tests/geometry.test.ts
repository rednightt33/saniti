/* EXEC-TERMINAL-ALERTS A5: the drawing geometry (apps/edge-bff/shared/alert-geometry.ts, CONTRACT.md section 3), against
   values worked out by hand: a point on the bar that holds its time, a line extended per bar (2A: weekends are not bars),
   a parallel channel's two lines, a rectangle's box, a fib level (the library's 0 at the second point), a position's
   target and stop, intraday points read as the chart's seconds, and drawings without an alert. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barIndexOf, drawingSeries, keyOfTime, opsOf } from '../../edge-bff/shared/alert-geometry.ts';

// two weeks of sessions, Monday 2026-12-07 .. Friday 2026-12-18
const DAYS = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'];
const near = (a: ArrayLike<number>, b: number[]) => { assert.equal(a.length, b.length); for (let i = 0; i < b.length; i++) assert.ok(Number.isNaN(b[i]) ? Number.isNaN(a[i]) : Math.abs(a[i] - b[i]) < 1e-9, `bar ${i}: ${a[i]} vs ${b[i]}`) };
const N = NaN;

test('a point time as a bar key: a date, a business day, the chart seconds of an intraday candle', () => {
  assert.equal(keyOfTime('2026-12-08'), '2026-12-08');
  assert.equal(keyOfTime({ year: 2026, month: 12, day: 8 }), '2026-12-08');
  assert.equal(keyOfTime(Date.parse('2026-12-08T09:15:00Z') / 1000), '2026-12-08T09:15');   // the wall clock read as UTC (chartTime.ts)
  assert.equal(keyOfTime('nope'), null);
});

/* ERRORS M1768 (the audit of 2026-12-30): the chart's own rule (lightweight-charts-drawing gn, _e), written out here as it stands in the library, against the module's */
const seconds = (k: string) => Date.parse(`${k.length > 10 ? k : k + 'T00:00'}:00Z`) / 1000;
const chartIndex = (keys: string[], key: string) => { const t = keys.map(seconds), x = seconds(key), g: number[] = []; for (let n = Math.max(1, t.length - 50); n < t.length; n++) if (t[n] > t[n - 1]) g.push(t[n] - t[n - 1]); const a = g.length ? g.sort((p, q) => p - q)[Math.floor(g.length / 2)] : 86400, r = t[t.length - 1];
  if (x >= r) return t.length - 1 + (x - r) / a; if (x < t[0]) return (x - t[0]) / a; let o = 0, i = t.length - 1; while (o < i) { const m = o + i + 1 >> 1; if (t[m] <= x) o = m; else i = m - 1 } return o };
test('a point sits on the bar that holds it; after the last bar and before the first, where the chart draws it', () => {
  assert.equal(barIndexOf(DAYS, '2026-12-07'), 0); assert.equal(barIndexOf(DAYS, '2026-12-12'), 4);              // a Saturday: Friday's bar
  assert.equal(barIndexOf(DAYS, '2026-12-06'), -1); assert.equal(barIndexOf(DAYS, '2026-12-21'), 12); assert.equal(barIndexOf([], '2026-12-21'), null);
  const intra = ['2026-12-17T09:00', '2026-12-17T10:00', '2026-12-17T11:00', '2026-12-18T09:00', '2026-12-18T10:00', '2026-12-18T11:00'], coin = Array.from({ length: 200 }, (_, i) => new Date(Date.UTC(2026, 11, 20) + i * 3600e3).toISOString().slice(0, 16)),
    weeks = ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'], months = ['2026-08-03', '2026-09-01', '2026-10-01', '2026-11-02', '2026-12-01'];
  for (const [keys, points] of [[DAYS, ['2026-11-01', '2026-12-08', '2026-12-19', '2027-02-10']], [intra, ['2026-12-01T09:00', '2026-12-17T10:30', '2026-12-18T11:00', '2026-12-21T10:30']], [coin, ['2026-11-30T05:00', '2026-12-24T07:30', '2027-01-04T00:00']], [weeks, ['2026-10-01', '2026-12-18', '2026-12-30']], [months, ['2026-01-01', '2027-03-15']]] as [string[], string[]][])
    for (const p of points) assert.ok(Math.abs(barIndexOf(keys, p)! - chartIndex(keys, p)) < 1e-9, `${keys[0]} ${p}: ${barIndexOf(keys, p)} ${chartIndex(keys, p)}`);
});

test('a line with a point in the future, or one older than the candles read, stands where the chart draws it', () => {
  const coin = Array.from({ length: 100 }, (_, i) => new Date(Date.UTC(2026, 11, 26) + i * 3600e3).toISOString().slice(0, 16)), n = coin.length, line = (a: string, p: number, b: string, q: number) => drawingSeries({ type: 'trend-line', points: [{ time: a, price: p }, { time: b, price: q }] }, coin)!.value!;
  const last = seconds(coin[n - 1]), ahead = line(coin[0], 100, '2027-01-04T00:00', 200); assert.ok(Math.abs(ahead[n - 1] - (100 + 100 * (last - seconds(coin[0])) / (seconds('2027-01-04T00:00') - seconds(coin[0])))) < 1e-9);          // A1-F6, A4-F3: over a weekend it stood at 137.5 for 125
  const old = line('2026-12-01T00:00', 50, '2026-12-27T00:00', 60); assert.ok(old.every(Number.isFinite) && Math.abs(old[24] - 60) < 1e-9 && Math.abs(old[0] - (50 + 10 * 25 / 26)) < 1e-9);                                         // A1-F7, A4-F1: no line at all, and an alert that never rang
  const box = drawingSeries({ type: 'rectangle', points: [{ time: '2026-12-01T00:00', price: 90 }, { time: '2026-12-28T00:00', price: 110 }] }, coin)!; assert.deepEqual([box.upper![0], box.upper![48], Number.isNaN(box.upper![49])], [110, 110, true]);
});

test('a trend line goes on per bar to the right and starts at its first bar; an extended line reaches left too', () => {
  const pts = [{ time: '2026-12-08', price: 100 }, { time: '2026-12-10', price: 110 }];
  near(drawingSeries({ type: 'trend-line', points: pts }, DAYS)!.value!, [N, 100, 105, 110, 115, 120, 125, 130, 135, 140]);
  near(drawingSeries({ type: 'extended-line', points: pts }, DAYS)!.value!, [95, 100, 105, 110, 115, 120, 125, 130, 135, 140]);
  near(drawingSeries({ type: 'trend-line', points: pts, style: { extendLeft: true } }, DAYS)!.value!, [95, 100, 105, 110, 115, 120, 125, 130, 135, 140]);
  // a point beyond the last bar: placed per bar, the line through it
  const ahead = drawingSeries({ type: 'ray', points: [{ time: '2026-12-17', price: 50 }, { time: '2026-12-21', price: 60 }] }, DAYS)!.value!;
  near(ahead, [N, N, N, N, N, N, N, N, 50, 52.5]);                                    // Monday stands three days on, as the chart has it (ERRORS M1768)
  assert.equal(drawingSeries({ type: 'trend-line', points: [pts[0], { time: '2026-12-08', price: 120 }] }, DAYS), null);   // vertical: no line
});

test('horizontal line and ray; a parallel channel; a rectangle between its bars or extended', () => {
  near(drawingSeries({ type: 'horizontal-line', points: [{ time: '2026-12-15', price: 12.7 }] }, DAYS)!.value!, DAYS.map(() => 12.7));
  near(drawingSeries({ type: 'horizontal-ray', points: [{ time: '2026-12-15', price: 9 }] }, DAYS)!.value!, [N, N, N, N, N, N, 9, 9, 9, 9]);
  const ch = drawingSeries({ type: 'parallel-channel', points: [{ time: '2026-12-07', price: 100 }, { time: '2026-12-09', price: 104 }, { time: '2026-12-08', price: 92 }] }, DAYS)!;
  near(ch.upper!, [100, 102, 104, 106, 108, 110, 112, 114, 116, 118]);
  near(ch.lower!, [90, 92, 94, 96, 98, 100, 102, 104, 106, 108]);
  const box = { type: 'rectangle', points: [{ time: '2026-12-09', price: 80 }, { time: '2026-12-14', price: 70 }] };
  near(drawingSeries(box, DAYS)!.upper!, [N, N, 80, 80, 80, 80, N, N, N, N]);
  near(drawingSeries(box, DAYS)!.lower!, [N, N, 70, 70, 70, 70, N, N, N, N]);
  near(drawingSeries({ ...box, style: { extendRight: true } }, DAYS)!.upper!, [N, N, 80, 80, 80, 80, 80, 80, 80, 80]);
});

test('a fib level from its later point on (0 at the second point, 1 at the first; reversed with style.reverse)', () => {
  const fib = { type: 'fib-retracement', points: [{ time: '2026-12-08', price: 200 }, { time: '2026-12-10', price: 100 }] };
  near(drawingSeries(fib, DAYS, 0.618)!.value!, [N, N, N, 161.8, 161.8, 161.8, 161.8, 161.8, 161.8, 161.8]);
  near(drawingSeries(fib, DAYS, 0)!.value!.slice(3, 4) as unknown as number[], [100]);
  near(drawingSeries({ ...fib, style: { reverse: true } }, DAYS, 0.618)!.value!.slice(3, 4) as unknown as number[], [138.2]);
  assert.equal(drawingSeries(fib, DAYS), null);                 // no level asked
});

test('a long position: target above, stop below, from its entry bar; a short position the other way round', () => {
  const long = drawingSeries({ type: 'long-position', points: [{ time: '2026-12-14', price: 1000 }], style: { profitLevel: 80, stopLevel: 30 } }, DAYS)!;
  near(long.upper!, [N, N, N, N, N, 1080, 1080, 1080, 1080, 1080]);
  near(long.lower!, [N, N, N, N, N, 970, 970, 970, 970, 970]);
  const short = drawingSeries({ type: 'short-position', points: [{ time: '2026-12-14', price: 1000 }], style: { profitLevel: 80, stopLevel: 30 } }, DAYS)!;
  near(short.upper!.slice(5) as unknown as number[], [1030, 1030, 1030, 1030, 1030]);       // the stop above
  near(short.lower!.slice(5) as unknown as number[], [920, 920, 920, 920, 920]);            // the target below
});

test('UD348 C: a position is read up to the box\'s right edge (its second point\'s bar), nothing after it', () => {
  const box = drawingSeries({ type: 'long-position', points: [{ time: '2026-12-09', price: 1000 }, { time: '2026-12-15', price: 1080 }], style: { profitLevel: 80, stopLevel: 30 } }, DAYS)!;
  near(box.upper!, [N, N, 1080, 1080, 1080, 1080, 1080, N, N, N]);
  near(box.lower!, [N, N, 970, 970, 970, 970, 970, N, N, N]);
  // a right edge drawn after the last bar: read to the last bar
  const open = drawingSeries({ type: 'short-position', points: [{ time: '2026-12-16', price: 1000 }, { time: '2026-12-31', price: 920 }], style: { profitLevel: 80, stopLevel: 30 } }, DAYS)!;
  near(open.lower!, [N, N, N, N, N, N, N, 920, 920, 920]);
});

test('drawings without an alert, and the ops each kind offers', () => {
  assert.equal(drawingSeries({ type: 'brush', points: [{ time: '2026-12-08', price: 1 }, { time: '2026-12-09', price: 2 }] }, DAYS), null);
  assert.deepEqual(opsOf('brush'), []);
  assert.deepEqual(opsOf('trend-line'), ['crosses', 'crosses_above', 'crosses_below', 'gt', 'lt']);
  assert.deepEqual(opsOf('rectangle'), ['enters', 'exits', 'inside', 'outside']);
  assert.deepEqual(opsOf('long-position'), ['target_hit', 'stop_hit']);
});
