/* EXEC-TERMINAL-ALERTS A5: the drawing geometry (apps/edge-bff/shared/alert-geometry.ts, CONTRACT.md section 3), against
   values worked out by hand: a point on the bar that holds its time, a line extended per bar (2A: weekends are not bars),
   a parallel channel's two lines, a rectangle's box, a fib level (the library's 0 at the second point), a position's
   target and stop, intraday points read as the chart's seconds, and drawings without an alert. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barIndexOf, barsPerDay, drawingSeries, keyOfTime, opsOf } from '../../edge-bff/shared/alert-geometry.ts';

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

test('a point sits on the bar that holds it; after the last bar, per bar (weekdays; intraday: the bars a day of the series)', () => {
  assert.equal(barIndexOf(DAYS, '2026-12-07'), 0);
  assert.equal(barIndexOf(DAYS, '2026-12-12'), 4);              // a Saturday: Friday's bar
  assert.equal(barIndexOf(DAYS, '2026-12-06'), null);           // before the first bar
  assert.equal(barIndexOf(DAYS, '2026-12-21'), 10);             // the Monday after: one bar on (the weekend is not a bar)
  assert.equal(barIndexOf(DAYS, '2026-12-23'), 12);
  const intra = ['2026-12-17T09:00', '2026-12-17T10:00', '2026-12-17T11:00', '2026-12-18T09:00', '2026-12-18T10:00', '2026-12-18T11:00'];
  assert.equal(barsPerDay(intra), 3);
  assert.equal(barIndexOf(intra, '2026-12-17T10:30'), 1);
  // ERRORS T-08: after the last bar a point lands on the bar of its time of day (Monday 09:00 is the first bar after
  // Friday 11:00, Monday 10:30 the second); a date alone is the start of its day (the last bar before it)
  assert.equal(barIndexOf(intra, '2026-12-21T09:00'), 6);
  assert.equal(barIndexOf(intra, '2026-12-21T10:30'), 7);
  assert.equal(barIndexOf(intra, '2026-12-22T11:00'), 11);
  assert.equal(barIndexOf(intra, '2026-12-21'), 5);
  const open = intra.slice(0, 5);                                 // the last day still open: 18 Dec 10:00 the last bar
  assert.equal(barIndexOf(open, '2026-12-18T11:00'), 5);          // the same day, later: the bar of that time
  assert.equal(barIndexOf(open, '2026-12-18T10:30'), 4);
  // ERRORS E2-08: a weekday with sessions of its own (a Friday's shorter day here) is counted by its own times
  const fri = ['2026-12-10T09:00', '2026-12-10T10:00', '2026-12-10T11:00', '2026-12-10T14:00', '2026-12-11T09:00', '2026-12-11T10:00', '2026-12-11T14:00',
    '2026-12-14T09:00', '2026-12-14T10:00', '2026-12-14T11:00', '2026-12-14T14:00'];
  assert.equal(barIndexOf(fri, '2026-12-18T14:00'), 10 + 4 * 3 + 3);   // Tue, Wed, Thu, of 4 bars (Thursday's), Friday's 3
  // ERRORS E2-01: weekly bars (keyed by their first session) and monthly bars count weeks and months after the last one
  const weeks = ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'];
  assert.equal(barIndexOf(weeks, '2026-12-30'), 4 + 2);
  assert.equal(barIndexOf(weeks, '2026-12-18'), 4);
  const months = ['2026-08-03', '2026-09-01', '2026-10-01', '2026-11-02', '2026-12-01'];
  assert.equal(barIndexOf(months, '2027-03-15'), 4 + 3);
});

test('a trend line goes on per bar to the right and starts at its first bar; an extended line reaches left too', () => {
  const pts = [{ time: '2026-12-08', price: 100 }, { time: '2026-12-10', price: 110 }];
  near(drawingSeries({ type: 'trend-line', points: pts }, DAYS)!.value!, [N, 100, 105, 110, 115, 120, 125, 130, 135, 140]);
  near(drawingSeries({ type: 'extended-line', points: pts }, DAYS)!.value!, [95, 100, 105, 110, 115, 120, 125, 130, 135, 140]);
  near(drawingSeries({ type: 'trend-line', points: pts, style: { extendLeft: true } }, DAYS)!.value!, [95, 100, 105, 110, 115, 120, 125, 130, 135, 140]);
  // a point beyond the last bar: placed per bar, the line through it
  const ahead = drawingSeries({ type: 'ray', points: [{ time: '2026-12-17', price: 50 }, { time: '2026-12-21', price: 60 }] }, DAYS)!.value!;
  near(ahead, [N, N, N, N, N, N, N, N, 50, 55]);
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
