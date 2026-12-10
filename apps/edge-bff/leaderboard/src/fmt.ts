/* EXEC-LEADERBOARD: the page's number and date formats, one formatter for every table (PAGE_PERFORMANCE rule 8). The
   design system's rules (decision 7): en-US digits, U+2212 minus, rupiah "Rp 8.15T" / "Rp 116.6B" / "Rp 4.2M", percent
   "+1.8%", prices with thousands commas. */
export const MINUS = '−';
export const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);
export const sg = (v: number) => (v < 0 ? MINUS : v > 0 ? '+' : '');

/** rupiah with T/B/M (signed: a + before a positive amount) */
export function rp(v: number | null | undefined, signed = false): string {
  if (!fin(v)) return '—';
  const a = Math.abs(v), s = v < 0 ? MINUS : signed && v > 0 ? '+' : '';
  const t = a >= 1e12 ? (a / 1e12).toFixed(2) + 'T' : a >= 1e9 ? (a / 1e9).toFixed(1) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(0) + 'K' : a.toFixed(0);
  return `${s}Rp ${t}`;
}
/** a short axis amount ("+10B", "−1T") */
export function rpAxis(v: number): string {
  const a = Math.abs(v), s = v < 0 ? MINUS : v > 0 ? '+' : '';
  const n = (x: number) => (Number.isInteger(+x.toFixed(2)) ? x.toFixed(0) : x.toFixed(x < 10 ? 1 : 0));
  return a >= 1e12 ? `${s}${n(a / 1e12)}T` : a >= 1e9 ? `${s}${n(a / 1e9)}B` : a >= 1e6 ? `${s}${n(a / 1e6)}M` : a === 0 ? '0' : `${s}${n(a / 1e3)}K`;
}
/** a percentage (signed by default); a value that is not zero but rounds to zero at `d` decimals reads "<0.1%" with its
    sign (C1207-D10: a figure never reads as a zero it is not) */
export function pct(v: number | null | undefined, d = 1, signed = true): string {
  if (!fin(v)) return '—';
  const s = signed ? sg(v) : v < 0 ? MINUS : '', t = Math.abs(v).toFixed(d);
  return v !== 0 && +t === 0 ? `${s}<${(1 / 10 ** d).toFixed(d)}%` : `${s}${t}%`;
}
export const num = (v: number | null | undefined, d = 0) => (fin(v) ? (v < 0 ? MINUS : '') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
export const snum = (v: number | null | undefined, d = 1) => (fin(v) ? sg(v) + Math.abs(v).toFixed(d) : '—');
export const price = (v: number | null | undefined) => (fin(v) ? Math.round(v).toLocaleString('en-US') : '—');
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
/** the up/down class of a figure */
export const cls = (v: number | null | undefined) => (fin(v) && v > 0 ? 'up' : fin(v) && v < 0 ? 'down' : '');
