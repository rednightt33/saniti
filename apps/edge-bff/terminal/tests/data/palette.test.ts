/* UD1121: the pale of a colour the user chose for a bar that is full beyond its line and pale within it (data/palette.ts paleOf; app/indicators.ts palInk) */
import { describe, expect, it } from 'vitest';
import { paleOf } from '../../src/data/palette';

describe('paleOf', () => {
  it('stands beside its full colour as the bars\' own pairs do, and is opaque', () => {
    const near = (a: string, b: string) => [1, 3, 5].every(i => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) < 14);
    expect([['#089981', '#a5d8cf'], ['#f23645', '#f8b4ba']].map(([full, pale]) => near(paleOf(full), pale))).toEqual([true, true]); expect(paleOf('#000000')).toBe('#a1a1a1'); expect(paleOf('#ffffff')).toBe('#ffffff');
  });
  it('leaves what is no colour of six digits as it is', () => { expect(['var(--text)', 'rgba(0,0,0,.5)', ''].map(paleOf)).toEqual(['var(--text)', 'rgba(0,0,0,.5)', '']) });
});
