/* UD186 (the user 2026-12-10, a table of 28 Flow indicators): a reference line beside an indicator's own values, as Alpha
   Block Money's average, and which candles are above it. EXEC-FL-SD-REF (the user 2026-12-15): a third choice, Standard
   deviation, two lines (the mean ± k SD of the n values before the candle) and the contrast on both sides of them.
   The formulas are calc/flow.ts's (refOf, refRead, percentileOfLast: one formula with the Screener and the Backtest,
   which read computeFlow's `<k>_above`, `<k>_below` and `<k>_out`); this module draws them: the line or the band, and the
   contrast colour of the candles above the line or outside the band. */
import { REF_SKIP, percentileOfLast, refOf, refRead } from '../calc/flow';
import type { RefChoice } from '../calc/flow';
import { refLineWords } from '../../../shared/alert-words';

export { REF_SKIP, percentileOfLast, refOf };
export type { RefChoice };

/** adds `<k>_ref` (the line; a band's upper line), `<k>_lo` (a band's lower line) and `<k>_hit` (the contrast: above the
    line, or outside the band on either side, EXEC-FL-SD-REF "atas bawah"; 0 at or below the line, inside the band and
    before the line exists, UD188: "bar-bar yang tidak di atas garis" grey, as Block Money's bars before its average; null
    where the value is missing) to o for every drawn output k, when a line is chosen */
export function addRefLines(o: Record<string, any>, p: any, keys: readonly string[]): Record<string, any> {
  const c = refOf(p);
  if (!c) return o;
  for (const k of keys) {
    const x = o[k]; if (!Array.isArray(x)) continue;
    const r = refRead(x, c), hit = r.out ?? r.above;
    o[k + '_ref'] = r.line; if (r.lower) o[k + '_lo'] = r.lower;
    o[k + '_hit'] = x.map((v: number | null, t: number) => v === null ? null : hit[t] ?? 0);
  }
  return o;
}

/* UD186 (the user 2026-12-10): how a listed indicator's outputs are drawn with its reference line. A Bar Y series as bars
   takes the colour its line has (`lineInk`); a Sell bar points down (`mirror`: "kalau batangnya sel, dibuat saja turun ke
   bawah"), its figures still positive; the reference line chosen beside each series. The contrast (UD188, the user
   2026-12-10: "tidak sama seperti block money ... bar-bar yang tidak ada di average line akan di grayed out. Tolong
   disamakan"): as Alpha Block Money, every candle above its line orange and every other grey (#b0b8b4), bars and lines
   alike, on Bar Y, Bar N and FL34's STD band (its band colours give way while the contrast is on); both colours are the
   Style tab's ("Below the line", "Above the line"). EXEC-FL-SD-REF (the user 2026-12-15): a Standard deviation band is two
   lines in one colour, "+k SD (n)" and "−k SD (n)", and the contrast takes every candle outside it, above or below ("atas
   bawah"), the Style tab's colours then "Inside the band" and "Outside the band". `band`: the indicator's Reference line
   offers a band (its registry parameter `ref` has `bands`), so the lower line is always among its outputs, hidden unless
   the band is chosen (its style is made with the others when the indicator is added). Pure, so the tests read it. */
export interface RefOpts { refKeys: readonly string[]; p: any; ink: boolean; fmt: (v: number) => string; band?: boolean }
export const CONTRAST = '#ffa500', CONTRAST_GREY = '#b0b8b4';
/** a Reference line's choice as the settings that name it, its numbers inside their rules (refOf) */
export const refParams = (c: RefChoice): Record<string, unknown> => c.kind === 'avg' ? { ref:'avg', ref_avg:c.n }
  : c.kind === 'pctl' ? { ref:'pctl', ref_pct:c.q, ref_window:c.n } : { ref:'sd', ref_sd:c.k ?? 1, ref_sd_len:c.n };

export function refOutputs(list: any[], { refKeys, p, ink, fmt, band }: RefOpts): any[] {
  if (!refKeys.length) return list;
  const c = refOf(p), contrast = !!c && !!p?.ref_color, sd = c?.kind === 'sd';
  const bars = ink && list.some(o => refKeys.includes(o.k) && o.r === 'histogram'), mirrorSell = bars && refKeys.includes('sell');
  const out = list.map(o => {
    if (!refKeys.includes(o.k)) return o;
    const hist = o.r === 'histogram', x: any = { ...o, ...(hist && ink ? { lineInk:true } : {}), ...(hist && o.k === 'sell' && mirrorSell ? { mirror:true } : {}) };
    if (contrast) { delete x.paletteFixed; delete x.bandFade;
      Object.assign(x, { contrast:true, paletteFrom:o.k + '_hit', palette:[CONTRAST_GREY, CONTRAST], paletteLabels:sd ? ['Inside the band', 'Outside the band'] : ['Below the line', 'Above the line'] }) }
    return x;
  });
  // one wording with the alerts on this line (shared/alert-words.ts refLineWords)
  const words = c && refLineWords(refParams(c)), word = words?.line ?? 'Reference', lower = words?.lower ?? 'Lower line', many = refKeys.length > 1;
  for (const k of refKeys) {
    const down = k === 'sell' && mirrorSell ? { mirror:true } : {};
    out.push({ k:k + '_ref', refOf:k, label:many ? `${word} ${k}` : word, r:'line', role:'numeric_line', vis:true, w:1, rule:'', cond:'', hidden:!c, ...down });
    /* the band's lower line, in its upper line's colour (app/indicators.ts regStyle: `bandOf`) */
    if (band) out.push({ k:k + '_lo', refOf:k, bandOf:k + '_ref', label:many ? `${lower} ${k}` : lower, r:'line', role:'numeric_line', vis:true, w:1, rule:'', cond:'', hidden:!sd, ...down });
    out.push({ k:k + '_hit', label:sd ? 'Outside the band' : 'Above the line', r:'state', role:'internal_state_not_plot', vis:false, w:1, rule:'', cond:'' });
  }
  /* a pane with a Sell bar down reads its axis without a sign: each figure is a size */
  if (mirrorSell) out.forEach(o => { if (o.r !== 'state' && !o.fmt && o.scale !== 'left') Object.assign(o, { fmt:(v: number) => fmt(Math.abs(v)) }) });
  return out;
}
