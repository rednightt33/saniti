/* EXEC-CHART-PATTERNS F1 step 1.5: one standard picture per candidate, as an SVG string (a browser turns it into a PNG).
   Every picture has the same size, the same number of bars before the pattern and the same price padding, so that a
   reviewer's eye is not led by the scale. `lines: false` gives the plain chart (candles only); `hideAfter` cuts the
   chart at a bar (the breakout bar: the reviewer must not see what happened next). No ticker, date or price is printed
   unless `labels` asks for it: a reviewer judges the shape. */
import type { Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import type { Stock } from './replay.ts';

export interface RenderOptions { lines: boolean; hideAfter: number; before?: number; after?: number; width?: number; height?: number; labels?: boolean; title?: string }
export function renderSvg(s: Stock, p: Pattern, o: RenderOptions): string {
  const W = o.width ?? 720, H = o.height ?? 420, padL = 8, padR = 8, padT = o.title ? 26 : 8, padB = 8;
  const start = p.anchors[0].index, last = Math.min(o.hideAfter, s.C.length - 1);
  const i0 = Math.max(0, start - (o.before ?? 45)), slots = (last - i0 + 1) + (o.after ?? 12);
  let lo = Infinity, hi = -Infinity;
  for(let i = i0; i <= last; i++){ lo = Math.min(lo, s.L[i]); hi = Math.max(hi, s.H[i]) }
  if(o.lines) for(const v of [p.levels.breakout]) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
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
  if(o.lines){
    const end = Math.min(last, p.times.confirmed ?? last);
    for(const l of p.lines){
      const m = l.slope, at = (x: number) => l.a.price + m * (x - l.a.index), b = l.role === 'pole' ? l.b.index : end;
      g += `<line x1="${f(X(l.a.index))}" y1="${f(Y(l.a.price))}" x2="${f(X(b))}" y2="${f(Y(at(b)))}" stroke="${l.role === 'pole' ? '#0070f3' : '#171717'}" stroke-width="1.6"${l.role === 'pole' ? ' stroke-dasharray="3 3"' : ''}/>`;
    }
    for(const a of p.anchors) if(a.index >= 0 && a.index <= last)
      g += `<circle cx="${f(X(a.index))}" cy="${f(Y(a.price))}" r="3.4" fill="${a.provisional ? '#fff' : '#0070f3'}" stroke="#0070f3" stroke-width="1.4"/>`;
    if(p.times.confirmed !== null && p.times.confirmed <= last){
      const x = X(p.times.confirmed), y = Y(p.dir === 1 ? s.L[p.times.confirmed] : s.H[p.times.confirmed]) + (p.dir === 1 ? 10 : -10);
      g += `<path d="M${f(x)} ${f(y)} l-5 ${p.dir === 1 ? 8 : -8} h10z" fill="#7928ca"/>`;
    }
  }
  if(o.title) g += `<text x="${padL}" y="17" font-family="Inter,Arial,sans-serif" font-size="12" fill="#171717">${o.title.replace(/[<&>]/g, '')}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
