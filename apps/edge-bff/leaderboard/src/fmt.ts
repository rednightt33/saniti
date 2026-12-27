/* EXEC-LEADERBOARD: the page's number and date formats, one formatter for every table (PAGE_PERFORMANCE rule 8). The
   numbers are EDGE's shared ones (shared/fmt.ts, design system rule 7; EXEC-UI-CONSISTENCY decision 7, the user
   2026-12-12: "7 OK"): en-US digits, U+2212 minus, rupiah "Rp 8.15T" / "Rp 116.6B" / "Rp 4.2M", prices with thousands
   commas. The page keeps only what adds to them: a percent that never reads as a zero it is not (C1207-D10), a signed
   count, a ratio "10.1×" and the short axis amounts; and its dates. */
import { MINUS, sign, num, int, price, rp, amount, cls, pct as sharedPct } from '../../shared/fmt.ts';
export { MINUS, sign, num, int, price, rp, amount, cls };
export const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

/** a signed rupiah amount in a narrow column: the shared `rp`, an amount under Rp 1 million in thousands ("+Rp 691.3K"), so
    that it is no wider than the others (it was the column's widest: "+Rp 691,325") */
export function rpCol(v: number | null | undefined): string {
  if (!fin(v) || Math.abs(v) >= 999_950 || Math.abs(v) < 1000) return rp(v, true);
  return `${sign(v)}Rp ${(Math.abs(v) / 1e3).toFixed(1)}K`;
}
/** a short axis amount ("+10B", "−1T", "+500K"): a tick at a round step drops its zero decimals, and an amount under
    Rp 1 million keeps its K (the shared `amount` reads "0" there, which would name several ticks alike). `net` false: a value
    traded, which has no direction, takes no "+" (M1097) */
export function rpAxis(v: number, net = true): string {
  const a = Math.abs(v), s = net || v < 0 ? sign(v) : '';
  const n = (x: number) => (Number.isInteger(+x.toFixed(2)) ? x.toFixed(0) : x.toFixed(x < 10 ? 1 : 0));
  return a >= 1e12 ? `${s}${n(a / 1e12)}T` : a >= 1e9 ? `${s}${n(a / 1e9)}B` : a >= 1e6 ? `${s}${n(a / 1e6)}M` : a === 0 ? '0' : `${s}${n(a / 1e3)}K`;
}
/** a percentage in percent units: the shared `pct` (signed) or, unsigned (a share), its digits with "%"; a value that is
    not zero but rounds to zero at `d` decimals reads "<0.1%" with its sign (C1207-D10: a figure never reads as a zero it
    is not) */
export function pctNz(v: number | null | undefined, d = 1, signed = true): string {
  if (!fin(v)) return '—';
  if (v !== 0 && +Math.abs(v).toFixed(d) === 0) return `${signed ? sign(v) : v < 0 ? MINUS : ''}<${(1 / 10 ** d).toFixed(d)}%`;
  return signed ? sharedPct(v, d) : num(v, d) + '%';
}
/** a signed figure without a unit ("+1.2", "−3"): the shared sign and digits */
export const snum = (v: number | null | undefined, d = 1) => (fin(v) ? sign(v) + num(Math.abs(v), d) : '—');
/** a ratio "10.1×"; above zero but below 0.001 it reads "<0.001×" (C1207-D10: 4.17e-05 read "0.000×", a zero it is not) */
export const times = (v: number | null | undefined) => (!fin(v) ? '—' : v > 0 && v < 0.0005 ? '<0.001×' : v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : v >= 0.01 ? 2 : 3) + '×');

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const parts = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return { y, m, dd, w: new Date(Date.UTC(y, m - 1, dd)).getUTCDay() } };
/** "9 Nov" */
export const dShort = (d: string | null | undefined) => { if (!d) return '—'; const p = parts(d); return `${p.dd} ${MON[p.m - 1]}` };
/** "Mon 9 Nov" */
export const dDay = (d: string | null | undefined) => { if (!d) return '—'; const p = parts(d); return `${DOW[p.w]} ${p.dd} ${MON[p.m - 1]}` };
/** "9 Nov 2026" */
export const dLong = (d: string | null | undefined) => { if (!d) return '—'; const p = parts(d); return `${p.dd} ${MON[p.m - 1]} ${p.y}` };
