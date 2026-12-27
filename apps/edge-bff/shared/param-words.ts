/* An indicator's parameters in words (ERRORS M1413, B2-F12): the registry's labels are made from the parameter keys
   ("Di Length", "Rsi Length") and its choices are keys too ("rolling_sma"). One reading for every page that shows them
   (the Terminal's settings and titles, the Backtest's cards), derived from the registry itself, so a new row is covered:
   an abbreviation is a word the registry writes in capitals in a short name, a parameter's label or a line's name (never a
   mark's text: "ENTER LONG" is a signal, not an abbreviation). The registry file is not changed: the Screener's and the
   Backtest's engine versions are made from it. */
export interface WordRow { short?: string; outs?: { label?: string; r?: string }[]; params?: { label?: string }[] }

const CAPS = /\b[A-Z]{2,6}\b/g;
export function abbreviationsOf(rows: readonly WordRow[]): Set<string> {
  const out = new Set<string>();
  for (const r of rows) for (const t of [r.short, ...(r.outs || []).filter(o => o.r !== 'marker').map(o => o.label), ...(r.params || []).map(p => p.label)])
    for (const w of String(t ?? '').match(CAPS) || []) out.add(w);
  return out;
}
/** "Di Length" → "DI Length"; a word the registry does not abbreviate stays as it is */
export const paramLabel = (label: string, abbr: ReadonlySet<string>): string =>
  String(label ?? '').replace(/\b[A-Z][a-z]+\b/g, w => abbr.has(w.toUpperCase()) ? w.toUpperCase() : w);
/** a choice's key in words: "rolling_sma" → "rolling SMA", "HL_RANGE" → "HL range"; a choice that is no key ("SMA", "close") stays */
export const optionWords = (v: string, abbr: ReadonlySet<string>): string => !/^[A-Za-z0-9]+(_[A-Za-z0-9]+)+$/.test(v) ? v
  : v.split('_').map(w => abbr.has(w.toUpperCase()) ? w.toUpperCase() : w.toLowerCase()).join(' ');
/** a large round number short ("100000000" → "100M"), only where nothing is lost; another one grouped ("1,234,567") */
export function shortNumber(v: number): string {
  if (!Number.isFinite(v) || Math.abs(v) < 1e6) return String(v);
  for (const [k, u] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M']] as const) { const x = v / k; if (Math.abs(x) >= 1 && Math.round(x * 100) / 100 === x) return `${x}${u}` }
  return v.toLocaleString('en-US');
}
/** a parameter's value as a title names it */
export const valueWords = (v: unknown, abbr: ReadonlySet<string>): string | number | null | undefined =>
  typeof v === 'number' ? (Math.abs(v) >= 1e6 ? shortNumber(v) : v) : typeof v === 'string' ? optionWords(v, abbr) : v as null | undefined;
