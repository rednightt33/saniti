/* UD186 (the user 2026-12-10, a table of 28 Flow indicators): a reference line beside an indicator's own values, as Alpha
   Block Money's average, and which candles are above it.
   - Average: the mean of the last n values up to the candle, the candle included, only where all n exist (a gap starts
     it again): calc/flow.ts meanOfLast, the rule FL14's 10-day line had.
   - Percentile: the q-th percentile of the last n values up to the candle (linear interpolation between the closest ranks,
     Excel PERCENTILE.INC), only where all n exist.
   Both read the candle and the ones before it, never a later one. The line and the colour are drawn by the Terminal only;
   no Screener or Backtest value reads them. */
import { meanOfLast } from '../calc/flow';
import type { Series } from '../calc/flow';

export interface RefChoice { kind: 'avg' | 'pctl'; n: number; q: number }

/** the reference line chosen in p (`ref`, `ref_avg`, `ref_pct`, `ref_window`), or null when it is off */
export function refOf(p: any): RefChoice | null {
  const k = p?.ref;
  if (k === 'avg') { const n = Math.floor(Number(p.ref_avg)); return { kind:'avg', n:n >= 2 ? n : 20, q:0 } }
  if (k === 'pctl') { const n = Math.floor(Number(p.ref_window)), q = Number(p.ref_pct); return { kind:'pctl', n:n >= 2 ? n : 40, q:q > 0 && q < 100 ? q : 90 } }
  return null;
}

/** the q-th percentile of the last n values up to t, t included; missing unless all n are present */
export function percentileOfLast(x: Series, n: number, q: number): Series {
  const out: Series = new Array(x.length).fill(null);
  if (!(n >= 1) || !(q >= 0 && q <= 100)) return out;
  /* CHK1210-A4-8: the window kept sorted as it moves (one value out, one in, each placed by a binary search), not sorted
     again at every candle: 60,000 intraday candles at n = 250 took 2.5 s */
  const h = (n - 1) * q / 100, lo = Math.floor(h), w: number[] = [];
  const at = (v: number) => { let a = 0, b = w.length; while (a < b) { const m = (a + b) >> 1; if (w[m] < v) a = m + 1; else b = m } return a };
  for (let t = 0; t < x.length; t++) {
    const v = x[t];
    if (v === null) { w.length = 0; continue }            // a gap starts the window again
    if (w.length === n) w.splice(at(x[t - n] as number), 1);
    w.splice(at(v), 0, v);
    if (w.length === n) out[t] = lo + 1 < n ? w[lo] + (h - lo) * (w[lo + 1] - w[lo]) : w[lo];
  }
  return out;
}

export function refLine(x: Series, c: RefChoice): Series { return c.kind === 'avg' ? meanOfLast(x, c.n) : percentileOfLast(x, c.n, c.q) }

/** whether each value is above its line: 1 above, 0 at or below or before the line exists (UD188: "bar-bar yang tidak di atas
    garis" grey, as Block Money's bars before its average), null where the value is missing */
export const aboveLine = (x: Series, line: Series): Series => x.map((v, t) => v === null ? null : line[t] === null ? 0 : v > (line[t] as number) ? 1 : 0);

/** the outputs a reference line is drawn for: the indicator's own series, not its helper lines */
export const REF_SKIP = new Set(['change', 'upper', 'lower', 'band', 'zero']);

/** adds `<k>_ref` (the line) and `<k>_hit` (above it) to o for every drawn output k, when a line is chosen */
export function addRefLines(o: Record<string, any>, p: any, keys: readonly string[]): Record<string, any> {
  const c = refOf(p);
  if (!c) return o;
  for (const k of keys) {
    const x = o[k]; if (!Array.isArray(x)) continue;
    const line = refLine(x, c); o[k + '_ref'] = line; o[k + '_hit'] = aboveLine(x, line);
  }
  return o;
}

/* UD186 (the user 2026-12-10): how a listed indicator's outputs are drawn with its reference line. A Bar Y series as bars
   takes the colour its line has (`lineInk`); a Sell bar points down (`mirror`: "kalau batangnya sel, dibuat saja turun ke
   bawah"), its figures still positive; the reference line chosen beside each series. The contrast (UD188, the user
   2026-12-10: "tidak sama seperti block money ... bar-bar yang tidak ada di average line akan di grayed out. Tolong
   disamakan"): as Alpha Block Money, every candle above its line orange and every other grey (#b0b8b4), bars and lines
   alike, on Bar Y, Bar N and FL34's STD band (its band colours give way while the contrast is on); both colours are the
   Style tab's ("Below the line", "Above the line"). Pure, so the tests read it. */
export interface RefOpts { refKeys: readonly string[]; p: any; ink: boolean; fmt: (v: number) => string }
export const CONTRAST = '#ffa500', CONTRAST_GREY = '#b0b8b4';

export function refOutputs(list: any[], { refKeys, p, ink, fmt }: RefOpts): any[] {
  if (!refKeys.length) return list;
  const c = refOf(p), contrast = !!c && !!p?.ref_color;
  const bars = ink && list.some(o => refKeys.includes(o.k) && o.r === 'histogram'), mirrorSell = bars && refKeys.includes('sell');
  const out = list.map(o => {
    if (!refKeys.includes(o.k)) return o;
    const hist = o.r === 'histogram', x: any = { ...o, ...(hist && ink ? { lineInk:true } : {}), ...(hist && o.k === 'sell' && mirrorSell ? { mirror:true } : {}) };
    if (contrast) { delete x.paletteFixed; delete x.bandFade;
      Object.assign(x, { contrast:true, paletteFrom:o.k + '_hit', palette:[CONTRAST_GREY, CONTRAST], paletteLabels:['Below the line', 'Above the line'] }) }
    return x;
  });
  const word = !c ? 'Reference' : c.kind === 'avg' ? `Average ${c.n}` : `Percentile ${c.q} (${c.n})`;
  for (const k of refKeys) out.push({ k:k + '_ref', refOf:k, label:refKeys.length > 1 ? `${word} ${k}` : word, r:'line', role:'numeric_line', vis:true, w:1, rule:'', cond:'', hidden:!c,
    ...(k === 'sell' && mirrorSell ? { mirror:true } : {}) }, { k:k + '_hit', label:'Above the line', r:'state', role:'internal_state_not_plot', vis:false, w:1, rule:'', cond:'' });
  /* a pane with a Sell bar down reads its axis without a sign: each figure is a size */
  if (mirrorSell) out.forEach(o => { if (o.r !== 'state' && !o.fmt && o.scale !== 'left') Object.assign(o, { fmt:(v: number) => fmt(Math.abs(v)) }) });
  return out;
}
