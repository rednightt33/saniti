/* How a live candle moves (CHART_INTERACTIONS.md C17, the user 2026-12-11: "Opsi 2 ya"): the pure part of the glide. */
import { describe, expect, it } from 'vitest';
import { between, easeOut, flatAt, GLIDE_MS, offGrid, realOf, type Shape, tooSlow } from '../../src/data/liveMotion';

const from: Shape = { o:4100, h:4125, l:4075, c:4100, v:1000 };
const to: Shape = { o:4100, h:4175, l:4075, c:4150, v:3000 };

describe('the glide of a live candle', () => {
  it('takes a quarter of a second, starts fast, ends slow and never passes its target', () => {
    expect(GLIDE_MS).toBe(250);
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(.5)).toBeGreaterThan(.5);
    expect(easeOut(2)).toBe(1);
    expect(easeOut(-1)).toBe(0);
    let last = -1;
    for (let k = 0; k <= 1; k += .05) { const e = easeOut(k); expect(e).toBeGreaterThanOrEqual(last); expect(e).toBeLessThanOrEqual(1); last = e }
  });
  it('is the candle as drawn at the start and the real candle at the end, and between them on the way', () => {
    expect(between(from, to, 1)).toBe(to);
    expect(between(from, to, 3)).toBe(to);
    const mid = between(from, to, .4);
    expect(mid.c).toBeGreaterThan(from.c); expect(mid.c).toBeLessThan(to.c);
    expect(mid.h).toBeGreaterThan(from.h); expect(mid.h).toBeLessThan(to.h);
    expect(mid.v).toBeGreaterThan(from.v); expect(mid.v).toBeLessThan(to.v);
    expect(mid.o).toBe(to.o);
    expect(between(from, to, 0).c).toBeCloseTo(from.c, 3);
  });
  it('never draws a wick inside its body, going up or down, and never past the real high and low', () => {
    const down: Shape = { o:4100, h:4125, l:4000, c:4010, v:5000 };
    for (const target of [to, down]) for (let k = 0; k < 1; k += .03) {
      const s = between(from, target, k);
      expect(s.h).toBeGreaterThanOrEqual(Math.max(s.o, s.c));
      expect(s.l).toBeLessThanOrEqual(Math.min(s.o, s.c));
      expect(s.h).toBeLessThanOrEqual(Math.max(from.h, target.h));
      expect(s.l).toBeGreaterThanOrEqual(Math.min(from.l, target.l));
      expect(s.v).toBeGreaterThanOrEqual(0);
    }
  });
  it('grows a new candle from its open', () => {
    const born = flatAt(4100);
    expect(born).toEqual({ o:4100, h:4100, l:4100, c:4100, v:0 });
    const s = between(born, to, .5);
    expect(s.o).toBe(4100); expect(s.c).toBeGreaterThan(4100); expect(s.l).toBeLessThanOrEqual(4100);
  });
  it('keeps a value on its way off the round numbers an axis tick can have, so only it names its real price', () => {
    expect(offGrid(4125, 4150)).not.toBe(4125);
    expect(offGrid(4125, 4150)).toBeCloseTo(4125, 4);
    expect(offGrid(4150, 4150)).toBe(4150);                       // arrived: the real price itself
    expect(offGrid(4123.4567891, 4150)).toBe(4123.4567891);
    for (let k = 0; k < 1; k += .01) { const c = between(from, to, k).c; expect(+c.toFixed(6)).not.toBe(c) }
    const drawn = between(from, to, .3).c;
    expect(realOf(drawn, [[drawn, 4150]])).toBe(4150);            // the last-price label reads the real price
    expect(realOf(4125, [[drawn, 4150]])).toBe(4125);             // a tick label stays what it is
    expect(realOf(4125, [])).toBe(4125);
  });
});

describe('the countdown to the candle close', () => {
  it('counts to the bar end plus the feed delay, in whole seconds', async () => {
    const { closesIn, countdownText } = await import('../../src/data/liveMotion');
    const end = 1_800_000_000, delay = 600;
    expect(closesIn(end, delay, (end + delay - 3215) * 1000)).toBe(3215);
    expect(closesIn(end, delay, (end + delay - 3215) * 1000 + 400)).toBe(3215);      // 3214.6 s left still reads 53:35
    // A8-02 (check round agents_20261215-flupdate-r1): 00:00 for the candle's last second, then nothing
    expect(closesIn(end, delay, (end + delay) * 1000)).toBe(0);
    expect(closesIn(end, delay, (end + delay + 0.9) * 1000)).toBe(0);
    expect(countdownText(0)).toBe('00:00');
    expect(closesIn(end, delay, (end + delay + 1) * 1000)).toBeNull();               // the moment has passed
    expect(closesIn(end, delay, (end + delay + 30) * 1000)).toBeNull();
    expect(closesIn(null, delay, 0)).toBeNull();                                     // the end is not known
    expect(closesIn(end, null, 0)).toBeNull();                                       // the delay is not known
    expect(countdownText(3215)).toBe('53:35');
    expect(countdownText(7)).toBe('00:07');
    expect(countdownText(5 * 3600 + 53 * 60 + 35)).toBe('05:53:35');
  });
});

it('a glide whose frames came slower than 30 a second is told from one with a late frame in it (ERRORS M1698)', () => { expect([[16, 17, 17, 16], [33, 33, 33, 33], [17, 17, 90, 17], [50, 50, 66], [80, 80], []].map(tooSlow)).toEqual([false, false, false, true, false, false]) });
