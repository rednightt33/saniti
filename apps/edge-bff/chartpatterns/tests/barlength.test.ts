/* EXEC-CHART-PATTERNS PS-R8, CP68 A: the bar length the engine reads from the keys (barlength.ts) and the profile's
   minBarMinutes (config.ts) that holds a type back on bars shorter than its limit. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BarLength, DAY_MINUTES, FLAG_V0, barMinutes, configHash, configProblems } from '../src/index.ts';

test('bar length: a date key is a day; an intraday key the most common gap of a date, T or space', () => {
  assert.equal(barMinutes(['2026-12-15', '2026-12-16', '2026-12-17']), DAY_MINUTES);
  assert.equal(barMinutes(['2026-12-15']), DAY_MINUTES, 'one date key tells a day');
  /* 1h with the lunch break (11:00 -> 13:00) and a bar without a trade (14:00 missing): 60 is the most common gap */
  const hour = ['2026-12-15T09:00', '2026-12-15T10:00', '2026-12-15T11:00', '2026-12-15T13:00', '2026-12-15T15:00', '2026-12-15T16:00',
    '2026-12-16T09:00', '2026-12-16T10:00'];
  assert.equal(barMinutes(hour), 60);
  assert.equal(barMinutes(hour.map(k => k.replace('T', ' '))), 60, "the rows' 'YYYY-MM-DD HH:MM'");
  assert.equal(barMinutes(['2026-12-15T09:00:00', '2026-12-15T09:15:00', '2026-12-15T09:30:00']), 15, 'seconds are read');
  assert.equal(barMinutes(['2026-12-15T09:00', '2026-12-15T13:00', '2026-12-16T09:00', '2026-12-16T13:00']), 240, '4h: two bars a date');
  /* the night between two dates is no gap: one bar a date with a time tells nothing */
  assert.equal(barMinutes(['2026-12-15T09:00', '2026-12-16T09:00', '2026-12-17T09:00']), null);
});

test('bar length: equally common gaps give the shorter; a gap that is not positive and an unreadable key read nothing', () => {
  assert.equal(barMinutes(['2026-12-15T09:00', '2026-12-15T09:30', '2026-12-15T09:45']), 15, 'one 30 and one 15: the shorter');
  assert.equal(barMinutes(['2026-12-15T09:15', '2026-12-15T09:00', '2026-12-15T09:05', '2026-12-15T09:10']), 5, 'a step back counts for nothing');
  for(const keys of [[], ['b0000', 'b0001'], ['2026-12-15T24:00', '2026-12-15T24:15'], ['2026-12-15T09:60', '2026-12-15T10:15'], ['20261215', '20261216'], ['2026-12-15T09:00']])
    assert.equal(barMinutes(keys), null, JSON.stringify(keys));
  assert.equal(barMinutes(undefined), null); assert.equal(barMinutes(null), null);
  /* an unreadable key breaks the run of its date: the gap over it is not read */
  assert.equal(barMinutes(['2026-12-15T09:00', 'x', '2026-12-15T09:05', '2026-12-15T09:10']), 5);
});

test('bar length, causal: fed one key at a time, the length at bar t reads the keys up to t only', () => {
  const keys = ['2026-12-15T09:00', '2026-12-15T09:15', '2026-12-15T09:30', '2026-12-15T11:30', '2026-12-15T11:45'], b = new BarLength(), got: (number | null)[] = [];
  for(const k of keys) { b.push(k); got.push(b.minutes) }
  assert.deepEqual(got, [null, 15, 15, 15, 15]);
  assert.deepEqual(keys.map((_, t) => barMinutes(keys.slice(0, t + 1))), got);
});

test('profile: minBarMinutes is validated (pattern types, whole minutes 1 to a day) and part of the hash', () => {
  assert.deepEqual(configProblems(FLAG_V0), []);
  assert.deepEqual(configProblems({ ...FLAG_V0, minBarMinutes: {} }), [], 'no limit: every type on every bar');
  for(const bad of [{ tight_flag: 60 }, { bullish_tight_flag: 0 }, { bullish_tight_flag: 1441 }, { bullish_tight_flag: 30.5 }, { bullish_tight_flag: '60' }, [60], null])
    assert.ok(configProblems({ ...FLAG_V0, minBarMinutes: bad as unknown as Record<string, number> }).some(x => x.startsWith('minBarMinutes:')), JSON.stringify(bad));
  assert.notEqual(configHash(FLAG_V0), configHash({ ...FLAG_V0, minBarMinutes: { bullish_tight_flag: 60 } }));
  assert.notEqual(configHash(FLAG_V0), configHash({ ...FLAG_V0, minBarMinutes: {} }));
});
