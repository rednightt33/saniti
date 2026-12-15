/* EXEC-TERMINAL-MULTICHART: the arrangements of the charts as data (UD237 "Opsi 1 OK": the picker lists them by number
   of charts). Each is a matrix of chart numbers (0 = the main chart, top left, UD240); the cells, the dividers, the
   picker and the icons are derived from it, so a new arrangement is one entry. At most 4 charts (UD240). */
export interface Arrangement { id: string; m: number[][] }
export const ARRANGEMENTS: Arrangement[] = [
  { id:'1', m:[[0]] }, { id:'2h', m:[[0, 1]] }, { id:'2v', m:[[0], [1]] },
  { id:'3h', m:[[0, 1, 2]] }, { id:'3v', m:[[0], [1], [2]] }, { id:'3l', m:[[0, 1], [0, 2]] }, { id:'3r', m:[[0, 2], [1, 2]] },
  { id:'3t', m:[[0, 0], [1, 2]] }, { id:'3b', m:[[0, 1], [2, 2]] },
  { id:'4q', m:[[0, 1], [2, 3]] }, { id:'4h', m:[[0, 1, 2, 3]] }, { id:'4l', m:[[0, 1], [0, 2], [0, 3]] }, { id:'4t', m:[[0, 0, 0], [1, 2, 3]] } ];
export const MAX_CHARTS = 4;
export const arrangement = (id: string | null | undefined) => ARRANGEMENTS.find(a => a.id === id) || null;
export const count = (a: Arrangement) => Math.max(...a.m.flat()) + 1;
export function spanOf(a: Arrangement, k: number) {
  let r0 = 9, r1 = -1, c0 = 9, c1 = -1;
  a.m.forEach((row, r) => row.forEach((v, c) => { if (v === k) { r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c) } }));
  return { r0, r1, c0, c1 };
}
/** UD247 (the user 2026-12-14: "2A"): the share of each column and each row of an arrangement, dragged at the borders
    between charts and kept with the arrangement; absent or not fitting the arrangement: equal shares */
export interface Sizes { c?: number[]; r?: number[] }
export const MIN_TRACK_PX = 120;                             // a chart dragged smaller stops at this width or height
/** the shares as given when they fit `n` tracks (each above 0, together 1), else equal ones */
export function shares(f: number[] | undefined, n: number): number[] {
  if (Array.isArray(f) && f.length === n && f.every(x => typeof x === 'number' && x > 0 && x < 1) && Math.abs(f.reduce((t, x) => t + x, 0) - 1) < 1e-6) return f;
  return Array.from({ length:n }, () => 1 / n);
}
/** whole-pixel tracks with 1 px dividers between them, in the given shares; the last track takes the remainder */
export function tracks(total: number, n: number, f?: number[]): [number, number][] {
  const free = total - (n - 1), sh = shares(f, n), out: [number, number][] = []; let x = 0, used = 0;
  for (let i = 0; i < n; i++) { const w = i === n - 1 ? free - used : Math.floor(free * sh[i] + 1e-9); out.push([x, w]); x += w + 1; used += w }
  return out;
}
/** the shares after the border between track i and i + 1 moved to `at` px from the area's start (each of the two keeps
    at least MIN_TRACK_PX, or half of their room when that is less); the other tracks keep theirs */
export function dragShares(f: number[] | undefined, n: number, total: number, i: number, at: number): number[] {
  const sh = shares(f, n).slice(), free = total - (n - 1);
  const start = sh.slice(0, i).reduce((t, x) => t + x, 0) * free + i, pair = (sh[i] + sh[i + 1]) * free;
  const min = Math.min(MIN_TRACK_PX, pair / 2), left = Math.max(min, Math.min(pair - min, at - start));
  sh[i] = left / free; sh[i + 1] = pair / free - sh[i];
  const t = sh.reduce((a, x) => a + x, 0); return sh.map(x => x / t);
}
export interface Cell { k: number; x: number; y: number; w: number; h: number }
/** the chart rectangles of an arrangement in an area of W × H px, in its shares */
export function cellsOf(a: Arrangement, W: number, H: number, sz?: Sizes): Cell[] {
  const C = tracks(W, a.m[0].length, sz?.c), R = tracks(H, a.m.length, sz?.r);
  return Array.from({ length:count(a) }, (_, k) => { const s = spanOf(a, k);
    return { k, x:C[s.c0][0], y:R[s.r0][0], w:C[s.c1][0] + C[s.c1][1] - C[s.c0][0], h:R[s.r1][0] + R[s.r1][1] - R[s.r0][0] } });
}
/** the borders between charts: a column border (between columns c and c + 1) or a row border, as segments in px */
export interface Border { axis: 'c' | 'r'; i: number; x: number; y: number; w: number; h: number }
export function bordersOf(a: Arrangement, W: number, H: number, sz?: Sizes): Border[] {
  const C = tracks(W, a.m[0].length, sz?.c), R = tracks(H, a.m.length, sz?.r), out: Border[] = [];
  for (let r = 0; r < a.m.length; r++) for (let c = 0; c < a.m[0].length - 1; c++)
    if (a.m[r][c] !== a.m[r][c + 1]) out.push({ axis:'c', i:c, x:C[c + 1][0] - 1, y:R[r][0], w:1, h:R[r][1] + (r < a.m.length - 1 ? 1 : 0) });
  for (let r = 0; r < a.m.length - 1; r++) for (let c = 0; c < a.m[0].length; c++)
    if (a.m[r][c] !== a.m[r + 1][c]) out.push({ axis:'r', i:r, x:C[c][0], y:R[r + 1][0] - 1, w:C[c][1] + (c < a.m[0].length - 1 ? 1 : 0), h:1 });
  return out;
}
/** the icon (UD238 "Opsi 1": a 1 px outline, one frame, a single divider between charts), 22 × 16 */
export function icon(a: Arrangement): string {
  const W = 22, H = 16, x = .5, y = .5, w = W - 1, h = H - 1, R = a.m.length, C = a.m[0].length, lines: string[] = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const v = a.m[r][c];
    if (c < C - 1 && a.m[r][c + 1] !== v) lines.push(`M${+(x + w * (c + 1) / C).toFixed(2)} ${+(y + h * r / R).toFixed(2)}V${+(y + h * (r + 1) / R).toFixed(2)}`);
    if (r < R - 1 && a.m[r + 1][c] !== v) lines.push(`M${+(x + w * c / C).toFixed(2)} ${+(y + h * (r + 1) / R).toFixed(2)}H${+(x + w * (c + 1) / C).toFixed(2)}`) }
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true"><rect x=".5" y=".5" width="${w}" height="${h}" rx="2"/>${lines.length ? `<path d="${lines.join('')}"/>` : ''}</svg>`;
}
