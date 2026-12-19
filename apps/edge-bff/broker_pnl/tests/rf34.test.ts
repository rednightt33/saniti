/* Round 5 U3, RF34 (the user 2026-12-19 on the Terminal's Broker inventory window, UD487 C: "mulai dari 2018 saja agar tidak
   ada blank space merah spt terlampir"; the same class here): the "Who holds the inventory" card and window open where the
   stock's close starts when their period starts before it (cards.ts invHome; invChart's default view, Reset and a double-click
   on the date axis); the sessions before stay reachable. The browser step: tests/look/check.mjs "RF34". */
import { describe, expect, it } from 'vitest';
import { INV_MIN_X, invHome } from '../src/cards.ts';
import { closeStart } from '../src/lw.ts';
import cardsSrc from '../src/cards.ts?raw';
import lwSrc from '../src/lw.ts?raw';

const N = NaN;
const ps = (lead: number, n: number) => Array.from({ length: n }, (_, i) => (i < lead ? N : 1000 + i));

describe('RF34: where the inventory chart\'s default view starts', () => {
  it('a close there from the period\'s first session: the whole period (nothing changes)', () => {
    expect(invHome(ps(0, 63), Array(63).fill(5))).toEqual({ x0: 0, early: -1 });
  });
  it('the close starting later than the broker data (prices from session 12, lots held from session 0): from the first close, the lots before it named', () => {
    expect(invHome(ps(12, 63), Array(63).fill(5))).toEqual({ x0: 12, early: 0 });
    // lots from session 7 only
    expect(invHome(ps(12, 63), Array.from({ length: 63 }, (_, i) => (i < 7 ? 0 : 3)))).toEqual({ x0: 12, early: 7 });
  });
  it('a stock listed inside the period (no close and no lots before its first session): from the first close, nothing named', () => {
    expect(invHome(ps(40, 63), Array.from({ length: 63 }, (_, i) => (i < 40 ? 0 : 9)))).toEqual({ x0: 40, early: -1 });
  });
  it('a close that starts in the last sessions: at least the chart\'s narrowest span stays in view', () => {
    expect(INV_MIN_X).toBe(4);
    expect(invHome(ps(61, 63), Array(63).fill(0)).x0).toBe(63 - 1 - INV_MIN_X);
    expect(invHome(ps(3, 5), Array(5).fill(0)).x0).toBe(0);
  });
  it('no close at all: the whole period', () => {
    expect(invHome(ps(20, 20), Array(20).fill(4))).toEqual({ x0: 0, early: -1 });
  });
  it('the chart opens on it, Reset and a double-click on the date axis go back to it, its limits keep every session', () => {
    const fn = cardsSrc.slice(cardsSrc.indexOf('export function invChart'), cardsSrc.indexOf('interface InvCol'));
    expect(fn).toMatch(/const H = invHome\(PS, tot\)/);
    expect(fn).toMatch(/dateView\(id, [^;]*, H\.x0 \? HOME : FF\)/);
    expect(fn).toMatch(/view: \(\) => \(\{ z, F: LIM \}\)/);
    expect(fn).toMatch(/\.\.\.\(H\.x0 \? \{ home: \(\) => HOME, atDefault: atHome, toDefault: \(\) => HOME \} : \{\}\)/);
    expect(fn).toMatch(/const LIM: DWin = H\.x0 \? \{ x0: 0, x1: n - 1,/);
    // no year or date written in code for it
    expect(fn).not.toMatch(/20(1[6-9]|2\d)-\d\d/);
  });
  it('the Close and avg cost chart opens by the same rule: its last 63 sessions, from the first close when that is later', () => {
    const has = (lead: number) => (i: number) => i >= lead;
    expect([closeStart(has(0), 63), closeStart(has(43), 63), closeStart(has(63), 63), closeStart(has(61), 63)]).toEqual([0, 43, 0, 58]);
    expect(lwSrc).toMatch(/from: L0 \+ Math\.max\(0, n - 63, closeStart\(i => hasClose\(s0 \+ i\), n\)\) - 0\.5/);
    expect(cardsSrc).toMatch(/const x0 = closeStart\(i => M\.fin\(ps\[i\]\), ps\.length, min\)/);
  });
});
