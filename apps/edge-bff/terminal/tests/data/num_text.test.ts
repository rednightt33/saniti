// CHK1210-A2-3, A2-4: how a Flow dialog's number field reads what is typed (data/numText.ts)
import { describe, expect, it } from 'vitest';
import { readNumText } from '../../src/data/numText';

describe('number field text', () => {
  it('grouping commas, Indonesian dotted grouping, a decimal comma, spaces', () => {
    expect(readNumText('100,000')).toEqual({ value:100000, note:'' });
    expect(readNumText('1,234.5').value).toBe(1234.5);
    expect(readNumText('1.000.000').value).toBe(1000000);
    expect(readNumText('1.000.000,5').value).toBe(1000000.5);
    expect(readNumText('2,5')).toEqual({ value:2.5, note:'Read as 2.5 (a decimal comma).' });
    expect(readNumText('1 000 000').value).toBe(1000000);
    expect(readNumText('  250000 ').value).toBe(250000);
    expect(readNumText('-5').value).toBe(-5);
    expect(readNumText('0.1234567').value).toBe(0.1234567);
  });
  it('one hundred, not one hundred thousand, for "100.000" (en-US), and the note says so', () => {
    const r = readNumText('100.000'); expect(r.value).toBe(100); expect(r.note).toMatch(/type 100,000/);
  });
  it('not a number keeps the value', () => {
    for (const t of ['abc', '0x1F', '1,,2', '1e15', '']) expect(readNumText(t).value, t).toBeNull();
  });
});
