/* EXEC-CHART-PATTERNS CP218 (the user 2026-12-25: "kita perlu refine sideways channel"): the figures of a sideways box that
   the engine does not judge yet, read from the box's own bars (its start to the bar before its breakout). Heights are
   shares of the box (0 its lower line, 1 its upper line), seen from the side it breaks to (a support breakdown mirrored).
   The gallery picks by them and the answers are read against them; a rule derived from them later lives in the engine. */
import type { Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import type { Stock } from './replay.ts';
export interface BoxFigures { bars: number; body: number; bow: number; slope: number; head: number; crosses: number; inside_top: number; inside_bottom: number; levels: number }
export function boxFigures(s: Stock, p: Pattern): BoxFigures {
  const a = p.anchors[0].index, t = p.times.confirmed as number, up = p.dir === 1, n = t - a;
  const H = s.H.slice(a, t), L = s.L.slice(a, t), top = Math.max(...H), bot = Math.min(...L), h = top - bot, y = (v: number) => up ? (v - bot) / h : (top - v) / h;
  const c = s.C.slice(a, t).map(y), sorted = c.slice().sort((u, v) => u - v), q = (x: number) => sorted[Math.min(n - 1, Math.floor(x * n))], mean = (x: number[]) => x.reduce((u, v) => u + v, 0) / Math.max(1, x.length);
  const third = Math.max(1, Math.floor(n / 3)), first = mean(c.slice(0, third)), middle = mean(c.slice(third, n - third)), last = mean(c.slice(n - third));
  const my = mean(c), sx = c.map((_, j) => j / (n - 1) - 0.5), slope = sx.reduce((u, v, j) => u + v * (c[j] - my), 0) / sx.reduce((u, v) => u + v * v, 0);
  const mid = (q(0.1) + q(0.9)) / 2; let crosses = 0; for(let x = 1; x < n; x++) if((c[x] - mid) * (c[x - 1] - mid) < 0) crosses++;
  const k = Math.max(3, Math.round(n * 0.15)), rest = Math.max(...H.slice(k)) - Math.min(...L.slice(k));
  return { bars: n,
    /* the share of the box's height that holds the middle four fifths of its closes: small when a few wicks set the lines */
    body: q(0.9) - q(0.1),
    /* how far the middle third of the closes stands from the first and the last third: a bowl (-) or a dome (+) */
    bow: middle - (first + last) / 2,
    /* the least-squares slope of the closes over the box, in box heights */
    slope,
    /* the share of the height that only the first bars (15 %, at least 3) hold: a box that starts in the move before it */
    head: 1 - rest / h, crosses,
    /* the empty space between the closes and each line */
    inside_top: 1 - q(0.9), inside_bottom: q(0.1),
    /* how many different closes the box holds: a cheap stock's box can be two or three price steps tall */
    levels: new Set(s.C.slice(a, t)).size };
}
