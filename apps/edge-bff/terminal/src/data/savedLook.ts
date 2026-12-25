/* What an indicator of the chart keeps of its settings (ERRORS M1405, C1-F1; M1408, B2-F1). The page kept the whole style and
   every parameter, defaults included, so nothing told a default from a choice: a default changed later (a colour, a fill, the
   periods of a year on another timeframe) never reached a chart saved before it. An entry marked `d: 1` holds only what
   differs from the defaults; opening it puts the rest on the defaults of that moment. An entry without the mark was saved
   whole: its values equal to a default of its time are read as the default (once: the next save marks it).
   Pure: plain objects in, plain objects out (app/indicators.ts entryOf, dropStale). */

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** the parts of `now` that differ from `base`, deep; undefined when none does */
function differ(now: any, base: any): any {
  if (!isObj(now) || !isObj(base)) return same(now, base) ? undefined : now;
  const out: Record<string, any> = {};
  for (const k of Object.keys(now)) { const d = differ(now[k], base[k]); if (d !== undefined) out[k] = d }
  return Object.keys(out).length ? out : undefined;
}
/** a style as its difference from the definition's own (`base`). A colour a broker's line was given for this ticker (`auto`,
    not changed by the user) is no choice and is given again on opening. A changed fill keeps its first line's entry beside it,
    by which a page from before this rule knows the fill was drawn when it was saved (indicators.ts styleKnown) */
export function styleDiff(style: any, base: any, fillLine?: string): Record<string, any> {
  const s = isObj(style?.out) ? { ...style, out:Object.fromEntries(Object.entries<any>(style.out).map(([k, x]) => {
    if (!isObj(x) || x.auto === undefined) return [k, x];
    const { auto, color, ...rest } = x; return [k, color === auto ? rest : { ...rest, color }] })) } : style;
  const d = differ(s, base) || {};
  if (d.fill && fillLine && s.out?.[fillLine] && !d.out?.[fillLine]) d.out = { ...(d.out || {}), [fillLine]:{ on:s.out[fillLine].on } };
  return d;
}
/** a settings field whose default follows the timeframe: `byTf` says whether a value is one of those defaults */
export interface TfField { key: string; def?: unknown; byTf?: (v: unknown) => boolean }
/** the parameters without those that stand on this timeframe's own default */
export const paramsKept = (params: Record<string, any>, fields: readonly TfField[]): Record<string, any> => {
  const drop = new Set(fields.filter(f => f.byTf && params[f.key] === f.def).map(f => f.key));
  return drop.size ? Object.fromEntries(Object.entries(params).filter(([k]) => !drop.has(k))) : params;
};
/** an entry saved whole: the parameters that stand on a default of any timeframe go back to "the default" */
export const paramsRead = (params: Record<string, any>, fields: readonly TfField[]): Record<string, any> => {
  const drop = new Set(fields.filter(f => f.byTf?.(params[f.key])).map(f => f.key));
  return drop.size ? Object.fromEntries(Object.entries(params).filter(([k]) => !drop.has(k))) : params;
};
/** an entry saved whole, of an indicator whose default look has changed since (`was` the old one, `now` the new): what still
    stands on the old look goes back to the default. An output is on the old look when every part of it that changed still has
    its old value (one the user had changed keeps all of it); the fill follows only with an output that was */
export function lookRead(style: any, was: any, now: any): any {
  if (!isObj(style) || !isObj(style.out) || same(was, now)) return style;
  const out: Record<string, any> = {}; let old = false;
  for (const [k, x] of Object.entries<any>(style.out)) {
    const w = was.out?.[k], n = now.out?.[k];
    const moved = isObj(x) && isObj(w) && isObj(n) ? [...new Set([...Object.keys(w), ...Object.keys(n)])].filter(q => !same(w[q], n[q])) : [];
    if (moved.length && moved.every(q => same(x[q], w[q]))) { old = true; out[k] = Object.fromEntries(Object.entries(x).filter(([q]) => !moved.includes(q))) }
    else out[k] = x;
  }
  if (!old) return style;
  const { fill, ...rest } = style;
  return { ...rest, out, ...(fill !== undefined && !(same(fill, was.fill) && !same(was.fill, now.fill)) ? { fill } : {}) };
}
