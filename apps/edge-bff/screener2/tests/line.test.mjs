/* The line of a stock's closes (src/line.ts), made by the service and drawn by the page. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINE_DAYS, lineOf, pointsOf } from '../src/line.ts';

describe('the line of the newest closes', () => {
  it('is as long as the Watchlist\'s, keeps the highs and the lows, and spans its box', () => {
    const py = new URL('../../../terminal-publisher/watchlist.py', import.meta.url); try { expect(readFileSync(py, 'utf8')).toContain(`TREND_SESSIONS = ${LINE_DAYS} `) } catch (e) { if (e.code !== 'ENOENT') throw e }
    const xs = [100, 110, null, 90, 105], l = lineOf(xs); expect(l).toHaveLength(4); const p = pointsOf(l, 64, 24).split(' ').map(q => q.split(',').map(Number)); expect(p[0][0]).toBe(0); expect(p[3][0]).toBe(64); expect(p[1][1]).toBe(1.5); expect(p[2][1]).toBe(22.5); expect(p[0][1]).toBeGreaterThan(p[3][1]);
  });
  it('a price that never moved is a flat line in the middle; one close is no line', () => { expect(new Set(pointsOf(lineOf([5, 5, 5]), 10, 24).split(' ').map(q => q.split(',')[1])).size).toBe(1); expect(lineOf([7])).toBe(''); expect(lineOf([])).toBe('') });
});
