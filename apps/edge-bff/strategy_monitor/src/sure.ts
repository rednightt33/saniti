/* How sure the figures of Stats are (EXEC-STRATEGY-ENGINE UD1179, mockup v19; the user 2027-01-02: "additional stats yang memang useful. Misalkan seperti confidence CI, profit factor ... I imagine gambarnya kurva", "CI % profit and loss dan CI expectancy"). The trades are drawn
   anew many times, as many as there are and each as often as chance has it: how far a figure moves from draw to draw is how far these trades pin it down. The same trades give the same curve every time. */
import { num } from '../../shared/fmt.ts';
import { niceStep, stepDecimals } from '../../shared/chart-zoom.ts';
import { fall, sums, type Done } from './report.ts';
import { sg } from './model.ts';

/** fewer trades say nothing of how sure a figure is; fewer won or lost ones (EDGE's own least for a range, app/counted.py LEAST_CI) nothing of their average */
export const LEAST = 10, LEAST_KIND = 5, DRAWS = 2000;
export type Fig = 'each' | 'win' | 'loss' | 'won' | 'factor' | 'fall';
/** `even`: where it neither makes nor loses, null where there is no such point; `v`: what the draws gave, in order; `hi` is Infinity for a profit factor of draws that lost nothing */
export interface Sure { k: Fig; name: string; now: number; lo: number; hi: number; even: number | null; v: Float64Array }
export interface Told { figs: Sure[]; /** of a hundred draws, how many made money */ good: number; /** how many trades it takes until the range of the expectancy leaves zero out; null where it does not make money */ needs: number | null }

/** Student's t for 95%, as app/counted.py student: the same range of an expectancy wherever EDGE shows one */
export const student = (n: number, z = 1.959964) => z + (z ** 3 + z) / (4 * n) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * n ** 2) + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * n ** 3);
/** the share of the draws under 95% of them, at each end. Of few trades the plain 2.5% promises too much (measured: 89 to 92 of 100 at ten trades); it is taken as far out as Student's t is from the normal (Hesterberg's expanded percentile) */
export const tail = (n: number) => { const x = Math.sqrt(n / (n - 1)) * student(n - 1), t = 1 / (1 + .2316419 * x); return .3989422804 * Math.exp(-x * x / 2) * t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))) };
const random = (a: number) => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };

/** null: too few trades, or all of them won or all lost */
export function told(T: readonly Done[]): Told | null {
  const n = T.length, s = sums(T); if (n < LEAST || s.win === null || s.loss === null) return null;
  const r = random(20270102), x = T.map(q => q.pct), V = Object.fromEntries((['each', 'win', 'loss', 'won', 'factor', 'fall'] as const).map(k => [k, new Float64Array(DRAWS)])) as Record<Fig, Float64Array>, wins = x.filter(q => q > 0).length;
  let free = -Infinity; const own = T.filter(q => q.t >= free && (free = q.end, true)).map(q => q.pct);      // those the balance went through, as report.ts line
  for (let d = 0; d < DRAWS; d++) {
    let up = 0, dn = 0, w = 0, b = 1, top = 1, f = 0;
    for (let i = 0; i < n; i++) { const p = x[r() * n | 0]; if (p > 0) { up += p; w++ } else dn -= p }
    for (let i = 0; i < own.length; i++) { b *= 1 + own[r() * own.length | 0] / 100; if (b > top) top = b; else f = Math.min(f, b / top - 1) }
    V.each[d] = (up - dn) / n; V.win[d] = w ? up / w : NaN; V.loss[d] = w < n ? -dn / (n - w) : NaN; V.won[d] = 100 * w / n; V.factor[d] = dn ? up / dn : Infinity; V.fall[d] = 100 * f;
  }
  const one = (k: Fig, name: string, now: number, even: number | null, m = n): Sure => { const v = V[k].filter(q => !Number.isNaN(q)).sort(), i = Math.floor(v.length * tail(m)); return { k, name, now, lo: v[i], hi: v[v.length - 1 - i], even, v } };
  const sd = Math.sqrt(x.reduce((q, p) => q + (p - s.each!) ** 2, 0) / (n - 1)), wide = (m: number) => student(m - 1) * sd / Math.sqrt(m), each = { ...one('each', 'Expectancy', s.each!, 0), lo: s.each! - wide(n), hi: s.each! + wide(n) };
  let needs: number | null = null; if (s.each! > 0) { needs = LEAST_KIND; while (needs < 1000 && wide(needs) >= s.each!) needs++ }
  return { good: 100 * V.each.filter(q => q > 0).length / DRAWS, needs, figs: [each, ...(wins >= LEAST_KIND ? [one('win', 'Avg win', s.win, null, wins)] : []), ...(n - wins >= LEAST_KIND ? [one('loss', 'Avg loss', s.loss, null, n - wins)] : []), one('won', 'Won', s.won!, 100 * -s.loss / (s.win - s.loss)), one('factor', 'Profit factor', s.factor!, 1), one('fall', 'Deepest fall', fall(T), null)] };
}
export const says = (k: Fig, v: number, d = k === 'each' || k === 'factor' ? 2 : k === 'won' ? 0 : 1) => k === 'factor' ? num(v, d) : k === 'won' ? `${num(v, d)}%` : `${sg(v, d)}%`;
export const range = (q: Sure) => { const d = q.k === 'factor' ? 1 : undefined; return q.hi === Infinity ? `${says(q.k, q.lo, d)} or more` : `${says(q.k, q.lo, d)} to ${says(q.k, q.hi, d)}` };
/** what it comes to, in a line */
export const verdict = (q: Sure) => q.lo > 0 ? 'Makes money even at its low end' : q.hi < 0 ? 'Loses money even at its high end' : q.now > 0 ? 'Its low end loses: may still be luck' : 'Loses so far: may still be bad luck';

/** the curve of a figure, smoothed: how often the draws gave each value. `at`: the value under a place, and of a hundred draws how many were worse */
export function curve(q: Sure, W: number, H: number): { svg: string; at: (px: number) => { v: number; worse: number }; T: number; B: number } {
  const v = q.v.filter(Number.isFinite), n = v.length, at = (p: number) => v[Math.min(n - 1, Math.floor(n * p))], a = Math.min(at(.004), q.lo, q.now), z = Math.max(at(q.k === 'factor' ? .975 : .996), q.now, q.hi === Infinity ? -Infinity : q.hi),      // the trades' own figure may lie outside: a fall is small when they came in a lucky order
     flat = z - a < 1e-6, pad = flat ? Math.max(.1, Math.abs(q.now) * .1) : (z - a) * .04;
  const x0 = Math.min(a, q.even ?? a) - pad, x1 = Math.max(z, q.even ?? z) + pad * (q.k === 'factor' ? 3 : 1), m = v.reduce((s, x) => s + x, 0) / n, sd = Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / n), iq = (at(.75) - at(.25)) / 1.34, h = Math.max((x1 - x0) / 120, 1.2 * (iq ? Math.min(sd, iq) : sd) * n ** -.2);
  const N = 120, P = Array.from({ length: N + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / N; let s = 0; for (let j = 0; j < n; j += 2) s += Math.exp(-.5 * ((x - v[j]) / h) ** 2); return [x, s] }), top = Math.max(...P.map(p => p[1]));
  const T = 34, B = H - 22, L = 4, X = (x: number) => L + (x - x0) / (x1 - x0) * (W - 2 * L), line = P.map(([x, y]) => `${X(x).toFixed(1)} ${(B - y / top * (B - T - 4)).toFixed(1)}`).join('L'), area = `M${X(x0).toFixed(1)} ${B}L${line}V${B}Z`, lo = X(Math.max(q.lo, x0)), hi = X(Math.min(q.hi, x1)), e = q.even === null ? 0 : X(q.even);
  const st = niceStep(x1 - x0, Math.max(2, Math.min(6, Math.floor(W / 62)))), d = stepDecimals(st), ticks: number[] = []; for (let t = Math.ceil(x0 / st) * st; t <= x1 + 1e-9; t += st) ticks.push(+t.toFixed(6));
  const sides: [string, number, number][] = q.even === null ? [[q.k === 'win' ? 'up' : q.k === 'loss' ? 'dn' : 'nn', 0, W]] : [['dn', 0, Math.max(0, e)], ['up', e, W - e]], up = (x: number, c: string) => `<line class="${c}" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${T - 6}" y2="${B}"/>`;
  return { T, B, at: px => { const x = x0 + Math.max(0, Math.min(1, (px - L) / (W - 2 * L))) * (x1 - x0); return { v: x, worse: 100 * q.v.filter(y => y < x).length / q.v.length } }, svg: `<svg class="suc" width="${W}" height="${H}" role="img" aria-label="${q.name}: ${says(q.k, q.now)} on these trades, 95% confidence ${range(q)}"><defs>${sides.map(([c, x, w]) => `<clipPath id="su${c}"><rect x="${x}" y="0" width="${w}" height="${H}"/></clipPath>`).join('')}<clipPath id="subd"><rect x="${lo}" y="0" width="${Math.max(0, hi - lo)}" height="${H}"/></clipPath></defs>${
    sides.map(([c]) => `<g class="${c}" clip-path="url(#su${c})"><path class="ar" d="${area}"/><path class="ar" clip-path="url(#subd)" d="${area}"/><path class="cu" d="M${line}"/></g>`).join('')}<line class="zero" x1="${L}" x2="${W - L}" y1="${B}" y2="${B}"/>${q.even === null ? '' : up(e, 'be')}${up(X(q.now), 'nw')}<path class="rg" d="M${lo.toFixed(1)} ${T - 16}v8m0-4H${hi.toFixed(1)}m0-4v8"/><text class="rt" x="${Math.min(W - 92, Math.max(92, (lo + hi) / 2)).toFixed(1)}" y="${T - 20}" text-anchor="middle">95% confidence: ${range(q)}</text>${
    ticks.map(t => [X(t), q.k === 'factor' ? num(t, d) : `${t < 0 ? '−' : ''}${num(Math.abs(t), d)}%`] as const).filter(([x, s]) => x > s.length * 4.2 && x < W - s.length * 4.2).map(([x, s]) => `<text class="ax" x="${x.toFixed(1)}" y="${H - 5}" text-anchor="middle">${s}</text>`).join('')}</svg>` };
}
