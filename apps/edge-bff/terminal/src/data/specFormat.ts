/* EDGE Design Spec v1.2, section 6 "Format angka" (user 2026-11-01: "font size dll di standardize mengikuti design specs
   terlampir"): one set of number rules for every place an indicator appears (legend, pane axis, card).
     Pemisah ribuan koma, desimal titik (en-US); minus "−" (U+2212)
     Harga 0 desimal · Perubahan tanda + 2 desimal · Nilai transaksi Rp + T / B / M / K, at most 1 decimal
     Rasio 1-2 desimal + × · Indikator 1 desimal, parameter in parentheses: RSI (14)
   A value below 0.1 keeps three significant digits (an indicator of 0.0042 does not read 0.0).
   EXEC-TERMINAL-REFINE R10 (UD280, the user 2026-12-15: "Ok" to A, "the Terminal's short form everywhere, Rp 200M,
   Rp 13.3B, Rp 8T"): spec v1.2's "never M" (below Rp 1 billion the whole rupiah, "Rp 200,000,000") is replaced by the
   one short form the Flow Timeline already wrote; a long label widened every pane's right axis (--ax-r, app/flow.ts
   syncAxisWidths: FL02 116 px against 82-90 px). */
import { numberFormat } from './intlCache';
const NF = new Map<number, Intl.NumberFormat>();
const nf = (d: number) => { let f = NF.get(d); if (!f) NF.set(d, f = numberFormat('en-US', { minimumFractionDigits:d, maximumFractionDigits:d })); return f };
const ok = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);
const minus = (s: string) => s.replace(/^-/, '−');

/** a number with d decimals, en-US, minus sign U+2212 */
export function num(v: number | null | undefined, d = 2): string {
  return ok(v) ? minus(nf(d).format(v)) : '–';
}
/** three significant digits for a small value, else d decimals */
export function smart(v: number | null | undefined, d = 1): string {
  if (!ok(v)) return '–';
  /* EXEC-QA5-FIX (QA 2026-11-07, agent 5 F6): a floating-point remainder (an axis tick of 5.55e-17 at the zero line) is 0,
     not "5.55e-17" */
  if (Math.abs(v) < 1e-9) v = 0;
  const a = Math.abs(v);
  if (a > 0 && a < 0.1) return minus(String(Number(v.toPrecision(3))));
  return num(v, d);
}
/** Harga: 0 decimals (IDX prices are whole rupiah) */
export const price = (v: number | null | undefined) => num(v, 0);
/** Perubahan: sign and 2 decimals, "+1.23%" / "−0.40%" */
export const change = (v: number | null | undefined, d = 2) => !ok(v) ? '–' : (v > 0 ? '+' : '') + num(v, d) + '%';
/** an indicator level in percent (1 decimal, no sign): "48.2%" */
export const pctLevel = (v: number | null | undefined) => !ok(v) ? '–' : smart(v, 1) + '%';
/** a difference of two percentages, in percentage points (EXEC-TERMINAL-IND-EDIT: FL11 and FL34 change lines) */
/* EXEC-QA5-FIX (QA F7, Q4): the sign follows the number as shown, so −0.003 reads "0.00 pt", never "−0.00 pt" or "+0.00 pt" */
export const points = (v: number | null | undefined) => { if (!ok(v)) return '–'; const r = +v.toFixed(2) || 0; return (r > 0 ? '+' : '') + num(r, 2) + ' pt' };
/** a change in percent with its sign, as the level's digits: "+7.9%" / "−7.9%" / "0.0%" (QA agent 5 F8: "Change %"
    indicators showed a rise without "+") */
export const pctChange = (v: number | null | undefined) => { if (!ok(v)) return '–'; const t = pctLevel(v); return t.startsWith('−') || /^0(\.0+)?%$/.test(t) ? t : '+' + t };
/** Rasio: 2 decimals and × */
export const ratio = (v: number | null | undefined) => !ok(v) ? '–' : smart(v, 2) + '×';
/** the units of a rupiah value: the largest one the value reaches, the next one up when it rounds to 1,000 of it
    (Rp 999,960,000 reads Rp 1B, not Rp 1,000M); a thousand trillion and more keeps T with no decimal */
const RP_UNITS: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
const NF_RP = numberFormat('en-US', { maximumFractionDigits:1 }), NF_RP0 = numberFormat('en-US', { maximumFractionDigits:0 });
/** Nilai transaksi, the Terminal's one rupiah short form (R10, UD280): Rp with T, B, M or K and at most 1 decimal
    ("Rp 8T", "Rp 13.3B", "Rp 200M", "Rp 5.4M", "Rp 950"); the minus sign U+2212 before Rp. Prices are not values:
    a price keeps price() (event details write their prices whole, data/live.ts). */
export function idr(v: number | null | undefined): string {
  if (!ok(v)) return '–';
  const a = Math.abs(v), s = v < 0 && a >= 0.05 ? '−' : '';
  const j = RP_UNITS.findIndex(([k]) => a >= k);
  if (j < 0) return Math.round(a * 10) / 10 >= 1000 ? `${s}Rp 1K` : `${s}Rp ${NF_RP.format(a)}`;
  let [k, u] = RP_UNITS[j], x = Math.round(a / k * 10) / 10;
  if (x >= 1000 && j > 0) { [k, u] = RP_UNITS[j - 1]; x = Math.round(a / k * 10) / 10 }
  return `${s}Rp ${(x >= 1000 ? NF_RP0 : NF_RP).format(x)}${u}`;
}
/** Indikator: 1 decimal (a whole count with none; a small value with three significant digits) */
export const indicator = (v: number | null | undefined) => !ok(v) ? '–' : Number.isInteger(v) && Math.abs(v) >= 1000 ? num(v, 0) : smart(v, 1);

/** the rule for an indicator's unit (indRegistry `unit`, flowRegistry `unit`) */
export function byUnit(unit: string): (v: number) => string {
  const u = unit || '';
  if (/^IDR$|IDR\/tx|price_times_volume/.test(u)) return idr;
  if (/^%$|percent/.test(u)) return pctLevel;
  if (/^(x|ratio)$|^ratio_signed$/.test(u)) return ratio;
  if (/^(flag|days|0-1|streak)$/.test(u)) return v => num(v, Number.isInteger(v) ? 0 : 1);
  if (/volume|^lot\|IDR$|^lot\/tx$/.test(u)) return v => Math.abs(v) >= 1e6 ? compact(v) : num(v, Math.abs(v) < 100 ? 1 : 0);
  return indicator;
}
const CF = new Intl.NumberFormat('en-US', { notation:'compact', maximumFractionDigits:1 });
/** a large count (volume): 12.3M shares; rupiah values take idr() ("Rp" before the same letters) */
export const compact = (v: number | null | undefined) => ok(v) ? minus(CF.format(v)) : '–';

/** The registry parameters an indicator's title names: not fixed or a switch; one the registry scopes to some outputs
    (`of`: the smoothing settings of SMA, EMA, RSI, CCI, OBV; EXEC-TERMINAL-ALERTS UD338 B', the user 2026-12-17 "Option
    B prime") only while `shown` says one of them is drawn, so a chart without the smoothing lines reads as before (6A). */
export const titleParams = <P extends { k: string; type: string; of?: string[] }>(params: readonly P[], shown?: (k: string) => boolean): P[] =>
  params.filter(q => q.type !== 'fixed' && q.type !== 'boolean' && (!Array.isArray(q.of) || (!!shown && q.of.some(shown))));
/** an indicator's title with its parameters in parentheses: "RSI (14, close)" */
export const titled = (name: string, params: (string | number | null | undefined)[]) => {
  const p = params.filter(x => x !== '' && x !== null && x !== undefined).map(String);
  return p.length ? `${name} (${p.join(', ')})` : name;
};
