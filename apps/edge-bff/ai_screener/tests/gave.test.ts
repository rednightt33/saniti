/* What an answer gave, as it goes along with the next question, and the link to its other reading (EXEC UD1163) */
import { expect, test } from 'vitest';
import { ROWS, otherLink, periodsGiven, stocksGiven } from '../src/gave.ts';

test('stocks in the order they stand, periods from the newest, by their numbers; of many the first ten', () => {
  expect(stocksGiven(0, [])).toBe('no stock'); expect(stocksGiven(1, ['BBRI'])).toBe('1 stock, from the top: BBRI'); expect(stocksGiven(2, ['BBRI', 'ANTM'])).toBe('2 stocks, from the top: BBRI, ANTM');
  const xs = Array.from({ length: 12 }, (_, k) => `T${k}`); expect(stocksGiven(1200, xs)).toBe(`1,200 stocks, from the top: ${xs.slice(0, ROWS).join(', ')} ...`);
  expect(periodsGiven([])).toBe('no day'); expect(periodsGiven([{ at: '2026-11-24', n: 1 }, { at: '2026-12-01', to: '2026-12-03', n: 2 }])).toBe('2 periods, from the top: #2 2026-12-01 to 2026-12-03, #1 2026-11-24');
  // the oldest of them is not among the ten: told where the question says its number
  const many = Array.from({ length: 14 }, (_, k) => ({ at: `2026-11-${String(k + 10)}`, n: k + 1 })); expect(periodsGiven(many, 'kenapa yang nomor 1 itu naik?')).toMatch(/^14 periods, #1 2026-11-10 of them, from the top: #14 2026-11-23, .* #5 2026-11-14 \.\.\.$/); expect(periodsGiven(many, 'nomor 14 dan 99')).toMatch(/^14 periods, from the top/);
  expect(periodsGiven([{ at: '2026-12-18T09:00:00Z', to: '2026-12-18T09:00:00Z' }])).toBe('1 period, from the top: 2026-12-18 09:00');
});
test('the link asks in the language of the answer, and there is none where there is no other reading', () => {
  const other = { t: 'Only the new one', id: 'Hanya yang baru', en: 'Only the new one' }, esc = (t: string) => t.replace(/</g, '&lt;'); expect(otherLink({}, esc)).toBe('');
  expect(otherLink({ other, language: 'id' }, esc)).toContain('data-q="Hanya yang baru">Only the new one<'); expect(otherLink({ other, language: 'en' }, esc)).toContain('data-q="Only the new one"'); expect(otherLink({ other: { ...other, t: '<b>' } }, esc)).toContain('>&lt;b><');
});
