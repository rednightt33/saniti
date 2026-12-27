/* ERRORS M1478, UD670: where a stock's bars start again after a long suspension (core/restart.ts), and that the publisher's rule
   (apps/terminal-publisher/restart.py) has the same numbers. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error: no Node types in the page's tsconfig; vitest runs in Node
import { readFileSync } from 'node:fs';
import { RESTART_GAP, RESTART_HORIZON, daysFrom, restartIndex } from '../src/core/restart.ts';

const day = (i: number) => new Date(Date.UTC(2023, 0, 2 + Math.floor(i / 5) * 7 + (i % 5))).toISOString().slice(0, 10);   // weekdays
const M = Array.from({ length: 400 }, (_, i) => day(i));

describe('where a stock starts again', () => {
  it('after more than 60 market days without a bar, not after 60', () => {
    expect(restartIndex([M[0], M[1], M[62]], M)).toBe(0);                      // 60 days away
    expect(restartIndex([M[0], M[1], M[63]], M)).toBe(2);                      // 61
    expect(restartIndex(M, M)).toBe(0); expect(restartIndex([], M)).toBe(0); expect(restartIndex([M[5]], M)).toBe(0);
  });
  it('at the newest of several gaps, and by the day on intraday keys', () => {
    const own = [M[0], M[100], M[101], M[300], M[301], M[302]];
    expect(restartIndex(own, M)).toBe(3);
    const keys = own.flatMap(d => [`${d}T09:00`, `${d}T13:00`]);
    expect(restartIndex(keys, M.flatMap(d => [`${d}T09:00`, `${d}T13:00`]))).toBe(6);
    expect(daysFrom(keys, 6)).toBe(3); expect(daysFrom(own, 3)).toBe(3);
  });
  it('has the numbers of the publisher', () => {
    const py = readFileSync(new URL('../../../terminal-publisher/restart.py', import.meta.url), 'utf8') as string;
    const n = (k: string) => +(new RegExp(`^${k} = (\\d+)`, 'm').exec(py)?.[1] ?? NaN);
    expect([n('GAP'), n('HORIZON')]).toEqual([RESTART_GAP, RESTART_HORIZON]);
  });
});
