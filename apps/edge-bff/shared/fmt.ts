/* The number formats of every EDGE page (design system rule 7; EXEC-UI-CONSISTENCY decision 7, the user 2026-12-12:
   "7 OK": one shared number formatter in every module, the Backtest's id-ID exception ended).
   en-US digits, U+2212 minus, percent "+1.78%", rupiah "Rp 8.15T" / "Rp 116.6B" / "Rp 4.2M", prices with thousands
   commas. The reference is `.claude/skills/edge-design-system/assets/edge-ds.js`; a page imports these and keeps no copy
   of its own (apps/edge-bff/tests/test_shared_fmt.py refuses a page-level copy of pct, rp, amount or price). */
export const MINUS = '−';
/* one cached formatter per number of decimals: toLocaleString builds a new one on each call (about 16 µs against
   0.35 µs; ERRORS M653: the Corporate Actions table formats about 19,000 rows) */
const NF = new Map<number, Intl.NumberFormat>();
const nf = (d: number) => { let f = NF.get(d); if (!f) { f = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); NF.set(d, f) } return f };
/** "+", "−" or "" */
export const sign = (v: number) => (v > 0 ? '+' : v < 0 ? MINUS : '');
/** a plain number with `d` decimals (default 2) and thousands commas: "1,234.50", "−0.30"; null → "—" */
export function num(v: number | null | undefined, d = 2): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const t = nf(d).format(Math.abs(v));
  return (v < 0 && Number(Math.abs(v).toFixed(d)) !== 0 ? MINUS : '') + t;   // a value that rounds to 0 takes no sign
}
/** a percent already in percent units, signed: "+1.78%", "−0.40%", "0.00%" (a value that rounds to 0); null → "—" */
export function pct(v: number | null | undefined, d = 2): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const t = Math.abs(v).toFixed(d);
  return (Number(t) === 0 ? '' : sign(v)) + t + '%';                          // "0.00%", never "−0.00%"
}
/** a price: rounded, thousands commas ("10,250"); null → "—" */
export const price = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '—' : nf(0).format(Math.round(v)));
/** the unit is chosen after rounding: the largest of T, B, M whose rounded value is at least 1 */
export function scaled(a: number, decimals: (u: string, x: number) => number): string | null {
  for (const [u, k] of [['T', 1e12], ['B', 1e9], ['M', 1e6]] as const) {
    const x = a / k, d = decimals(u, x), r = Number(x.toFixed(d));
    if (r >= 1) return r.toFixed(d) + u;
  }
  return null;
}
/** rupiah: "Rp 8.15T", "Rp 116.6B", "−Rp 4.2M"; `signed` writes "+" too; null → "—" */
export function rp(v: number | null | undefined, signed = false): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const a = Math.abs(v), s = signed ? sign(v) : v < 0 ? MINUS : '';
  return s + 'Rp ' + (scaled(a, u => (u === 'T' ? 2 : 1)) || nf(0).format(Math.round(a)));
}
/** a figure without a unit that runs into the millions (a score, a push of volume): "−2.8M", "25.90T" */
export const millions = (v: number): string => rp(v).replace('Rp ', '');
/** a short amount inside a tile or a bar row: "+1.23T", "−523B"; under Rp 1 million "0"; null → "—" */
export function amount(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a < 1e6) return '0';
  return sign(v) + scaled(a, (u, x) => (u === 'T' ? (x >= 9.995 ? 1 : 2) : 0));
}
/** a count or volume with thousands commas ("1,234,500"); null → "—" */
export const int = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '—' : (v < 0 && Math.round(Math.abs(v)) !== 0 ? MINUS : '') + nf(0).format(Math.round(Math.abs(v))));
/** the class of a figure's colour: "up", "down" or "" */
export const cls = (v: number | null | undefined) => (v == null ? '' : v > 0 ? 'up' : v < 0 ? 'down' : '');
