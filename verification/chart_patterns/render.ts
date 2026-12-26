/* EXEC-CHART-PATTERNS F1 step 1.5: one standard picture per candidate, as an SVG string (a browser turns it into a PNG).
   Every picture has the same size, the same number of bars before the pattern and the same price padding, so that a
   reviewer's eye is not led by the scale. `lines: false` gives the plain chart (candles only); `hideAfter` cuts the
   chart at a bar (the breakout bar: the reviewer must not see what happened next); a line, an anchor or a level that
   was built from a bar after the cut is not drawn and does not set the price range (review finding R10). No ticker, date or price is printed
   unless `labels` asks for it: a reviewer judges the shape. */
import type { Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import type { Stock } from './replay.ts';

export interface RenderOptions { lines: boolean; hideAfter: number; before?: number; after?: number; width?: number; height?: number; labels?: boolean; title?: string;
  /** the "formed" picture: the target and the invalidation level drawn from the breakout bar on (only with bars after it shown) */
  levels?: boolean;
  /** extra lines over the candles (Bollinger bands): one value a bar, null where there is none; they do not set the price range */
  bands?: ArrayLike<number | null>[];
  /** one level line (red) from a bar to the cut, e.g. the last high a breakout must close above; it sets the price range */
  level?: { from: number; price: number };
  /** the pattern's lines stop at this bar instead of the breakout bar (a picture cut later than the lines hold) */
  linesTo?: number;
  /** points to mark (orange rings), e.g. the bars a box's lines count as touches (CP122); only those shown are drawn */
  marks?: { index: number; price: number }[];
  /** the pole's own colour, drawn as a full line (the red pole of a drop-base-drop); the other lines stay as they are */
  poleColor?: string;
  /** the bars from each anchor to the next, written at the middle of the line that joins them (CP226: a sideways box's legs) */
  counts?: boolean;
  /** a zigzag to draw (CP124: a box's double or triple): a thin orange line through the points, orange rings on the alike
      points, grey ones on the troughs or highs between */
  zigzag?: { index: number; price: number; alike: boolean }[] }
export function renderSvg(s: Stock, p: Pattern, o: RenderOptions): string {
  const W = o.width ?? 720, H = o.height ?? 420, padL = 8, padR = 8, padT = o.title ? 26 : 8, padB = 8;
  const start = p.anchors[0].index, last = Math.min(o.hideAfter, s.C.length - 1);
  const i0 = Math.max(0, start - (o.before ?? 45)), slots = (last - i0 + 1) + (o.after ?? 12);
  let lo = Infinity, hi = -Infinity;
  for(let i = i0; i <= last; i++){ lo = Math.min(lo, s.L[i]); hi = Math.max(hi, s.H[i]) }
  const shown = (i: number) => i >= 0 && i <= last, anchorsShown = p.anchors.every(a => shown(a.index));
  if(o.lines && p.times.confirmed !== null && shown(p.times.confirmed)) { lo = Math.min(lo, p.levels.breakout); hi = Math.max(hi, p.levels.breakout) }
  if(o.lines && o.levels && p.times.confirmed !== null && p.times.confirmed < last && p.levels.target !== null && Math.abs(p.levels.target - p.levels.breakout) < (hi - lo) * 1.5) { lo = Math.min(lo, p.levels.target); hi = Math.max(hi, p.levels.target) }
  if(o.level && shown(o.level.from)) { lo = Math.min(lo, o.level.price); hi = Math.max(hi, o.level.price) }
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
  const pw = W - padL - padR, ph = H - padT - padB;
  const X = (i: number) => padL + (i - i0 + 0.5) / slots * pw, Y = (v: number) => padT + (hi - v) / (hi - lo) * ph;
  const cw = Math.max(1, Math.min(9, pw / slots * 0.62)), f = (v: number) => v.toFixed(1);
  let g = `<rect width="${W}" height="${H}" fill="#fff"/>`;
  for(let k = 1; k < 5; k++) g += `<line x1="${padL}" x2="${W - padR}" y1="${f(padT + ph * k / 5)}" y2="${f(padT + ph * k / 5)}" stroke="#f0f0f0"/>`;
  for(let i = i0; i <= last; i++){
    const up = s.C[i] >= s.O[i], c = up ? '#089981' : '#f23645', x = X(i);
    g += `<line x1="${f(x)}" x2="${f(x)}" y1="${f(Y(s.H[i]))}" y2="${f(Y(s.L[i]))}" stroke="${c}"/>`
      + `<rect x="${f(x - cw / 2)}" y="${f(Y(Math.max(s.O[i], s.C[i])))}" width="${f(cw)}" height="${f(Math.max(1, Math.abs(Y(s.O[i]) - Y(s.C[i]))))}" fill="${c}"/>`;
  }
  for(const band of o.bands ?? []){
    let d = '';
    for(let i = i0; i <= last; i++){ const w = band[i]; if(w === null || w === undefined || !(w > lo && w < hi)) { d += ' '; continue } d += `${d.endsWith(' ') || !d ? 'M' : 'L'}${f(X(i))} ${f(Y(w))}` }
    g += `<path d="${d}" fill="none" stroke="#f5a623" stroke-width="1.2"/>`;
  }
  if(o.lines){
    const end = Math.min(last, o.linesTo ?? p.times.confirmed ?? last);
    for(const l of p.lines){
      if(l.role === 'pole' ? !(shown(l.a.index) && shown(l.b.index)) : !anchorsShown) continue;   // the channel lines are built from every anchor, the last low included
      const m = l.slope, at = (x: number) => l.a.price + m * (x - l.a.index), b = l.role === 'pole' ? l.b.index : end;
      g += `<line x1="${f(X(l.a.index))}" y1="${f(Y(l.a.price))}" x2="${f(X(b))}" y2="${f(Y(at(b)))}" stroke="${l.role === 'pole' ? o.poleColor ?? '#0070f3' : '#171717'}" stroke-width="${l.role === 'pole' && o.poleColor ? 2.4 : 1.6}"${l.role === 'pole' && !o.poleColor ? ' stroke-dasharray="3 3"' : ''}/>`;
    }
    if(!p.lines.some(l => l.role === 'pole') && anchorsShown)                // a reversal's shape: its anchors joined in time order
      g += `<polyline points="${p.anchors.map(a => f(X(a.index)) + ',' + f(Y(a.price))).join(' ')}" fill="none" stroke="#0070f3" stroke-width="1.3" stroke-dasharray="3 3"/>`;
    if(o.counts) p.anchors.slice(1).forEach((b, j) => { const a = p.anchors[j]; g += `<text x="${f((X(a.index) + X(b.index)) / 2 + 5)}" y="${f((Y(a.price) + Y(b.price)) / 2 + 4)}" font-family="Inter,Arial" font-size="13" font-weight="700" fill="#d9480f" stroke="#fff" stroke-width="3" paint-order="stroke">${b.index - a.index}</text>` });
    for(const a of p.anchors) if(a.index >= 0 && a.index <= last)
      g += `<circle cx="${f(X(a.index))}" cy="${f(Y(a.price))}" r="3.4" fill="${a.provisional ? '#fff' : '#0070f3'}" stroke="#0070f3" stroke-width="1.4"/>`;
    if(p.times.confirmed !== null && p.times.confirmed <= last){
      const x = X(p.times.confirmed), y = Y(p.dir === 1 ? s.L[p.times.confirmed] : s.H[p.times.confirmed]) + (p.dir === 1 ? 10 : -10);
      g += `<path d="M${f(x)} ${f(y)} l-5 ${p.dir === 1 ? 8 : -8} h10z" fill="#7928ca"/>`;
    }
  }
  if(o.lines && o.levels && p.times.confirmed !== null && p.times.confirmed < last){
    const x0 = X(p.times.confirmed), x1 = X(last);
    for(const [v, c] of [[p.levels.target, p.dir === 1 ? '#089981' : '#f23645'], [p.levels.invalidation, '#6b6b6b']] as [number | null, string][])
      if(v !== null && v > lo && v < hi) g += `<line x1="${f(x0)}" x2="${f(x1)}" y1="${f(Y(v))}" y2="${f(Y(v))}" stroke="${c}" stroke-width="1.3" stroke-dasharray="5 4"/>`;
  }
  if(o.level && shown(o.level.from)) g += `<line x1="${f(X(o.level.from))}" x2="${f(X(last))}" y1="${f(Y(o.level.price))}" y2="${f(Y(o.level.price))}" stroke="#e5484d" stroke-width="1.5"/>`;
  const zz = (o.zigzag ?? []).filter(m => shown(m.index));
  if(zz.length > 1) g += `<polyline points="${zz.map(m => f(X(m.index)) + ',' + f(Y(m.price))).join(' ')}" fill="none" stroke="#f59e0b" stroke-width="1.6"/>`;
  for(const m of zz) g += `<circle cx="${f(X(m.index))}" cy="${f(Y(m.price))}" r="5" fill="#fff" fill-opacity="0.6" stroke="${m.alike ? '#f59e0b' : '#8f8f8f'}" stroke-width="2.2"/>`;
  for(const m of o.marks ?? []) if(shown(m.index) && m.price > lo && m.price < hi)
    g += `<circle cx="${f(X(m.index))}" cy="${f(Y(m.price))}" r="5" fill="none" stroke="#f59e0b" stroke-width="2.2"/>`;
  if(o.title) g += `<text x="${padL}" y="17" font-family="Inter,Arial,sans-serif" font-size="12" fill="#171717">${o.title.replace(/[<&>]/g, '')}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}

/** A plain window of bars (candles only) for the scouts, with a bar ruler along the bottom (0 = the window's first bar)
    so that a scout can say where a pattern is. Nothing names the stock, the dates or the prices. */
export function renderWindow(s: Stock, i0: number, bars: number, o: { width?: number; height?: number } = {}): string {
  const W = o.width ?? 900, H = o.height ?? 420, padL = 8, padR = 8, padT = 8, padB = 26;
  const last = Math.min(s.C.length - 1, i0 + bars - 1);
  let lo = Infinity, hi = -Infinity;
  for(let i = i0; i <= last; i++){ lo = Math.min(lo, s.L[i]); hi = Math.max(hi, s.H[i]) }
  if(o.level && shown(o.level.from)) { lo = Math.min(lo, o.level.price); hi = Math.max(hi, o.level.price) }
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
  const pw = W - padL - padR, ph = H - padT - padB, f = (v: number) => v.toFixed(1);
  const X = (i: number) => padL + (i - i0 + 0.5) / bars * pw, Y = (v: number) => padT + (hi - v) / (hi - lo) * ph;
  const cw = Math.max(1, Math.min(9, pw / bars * 0.62));
  let g = `<rect width="${W}" height="${H}" fill="#fff"/>`;
  for(let k = 0; k < bars; k += 10){
    g += `<line x1="${f(X(i0 + k))}" x2="${f(X(i0 + k))}" y1="${padT}" y2="${padT + ph}" stroke="#f0f0f0"/>`
      + `<text x="${f(X(i0 + k))}" y="${H - 8}" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="11" fill="#6b6b6b">${k}</text>`;
  }
  for(let i = i0; i <= last; i++){
    const up = s.C[i] >= s.O[i], c = up ? '#089981' : '#f23645', x = X(i);
    g += `<line x1="${f(x)}" x2="${f(x)}" y1="${f(Y(s.H[i]))}" y2="${f(Y(s.L[i]))}" stroke="${c}"/>`
      + `<rect x="${f(x - cw / 2)}" y="${f(Y(Math.max(s.O[i], s.C[i])))}" width="${f(cw)}" height="${f(Math.max(1, Math.abs(Y(s.O[i]) - Y(s.C[i]))))}" fill="${c}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
