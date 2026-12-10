/* CHK1210-A2-3, A2-4 (checker of 2026-12-10): how a Flow dialog's number field reads what is typed. The field shows its
   number with the Terminal's grouping (100,000, en-US); people also type Indonesian numbers. One reading per form, never a
   silent tenfold:
   - commas in groups of three are grouping: "100,000" 100000, "1,234.5" 1234.5;
   - dots in two or more groups of three are Indonesian grouping: "1.000.000" 1000000 ("1.000.000,5" 1000000.5);
   - a comma not in groups of three is a decimal comma: "2,5" 2.5 (said in the note);
   - spaces between digits are dropped: "1 000 000" 1000000;
   - otherwise a plain decimal ("100.000" is one hundred, en-US; the note says how to type one hundred thousand);
   - anything else (letters, "0x1F", "1,,2") is not a number: the field keeps its value and says why. */
import { numberFormat } from './intlCache';

const en = (v: number) => numberFormat('en-US', { maximumFractionDigits:6 }).format(v);
export interface NumRead { value: number | null; note: string }

export function readNumText(text: string): NumRead {
  const t = String(text ?? '').trim().replace(/(\d)\s+(?=\d)/g, '$1');
  if (t === '') return { value:null, note:'Empty: the value is kept.' };
  if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return { value:Number(t.replace(/,/g, '')), note:'' };
  if (/^[-+]?\d{1,3}(\.\d{3}){2,}(,\d+)?$/.test(t)) { const v = Number(t.replace(/\./g, '').replace(',', '.')); return { value:v, note:`Read as ${en(v)}.` } }
  if (/^[-+]?\d+,\d+$/.test(t)) { const v = Number(t.replace(',', '.')); return { value:v, note:`Read as ${v} (a decimal comma).` } }
  if (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) {
    const v = Number(t);
    return { value:v, note:/^[-+]?\d{1,3}\.\d{3}$/.test(t) ? `Read as ${v}: for ${en(v * 1000)} type ${en(v * 1000)}.` : '' };
  }
  return { value:null, note:`“${t}” is not a number: the value is kept.` };
}
