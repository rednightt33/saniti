/* What each condition of Merah A said at every candle: `raw` true by itself, `seen` the stage counted in the setup's order, `near` how close (0 to 1). */
import { HOUR, indicators, run, STEP, volOf, walk, wtOf, type Ind } from '../core.ts';
export const N = 8200, END = 1798386000 + 300 * 60 * 3;
export function facts() {
  const x: Ind = indicators(walk(1891, N, 62, .00235, END, 3)), b = x.b, v = volOf(x, 50, 50), w = wtOf(x, 3), seen = new Int8Array(N), raw = Array.from({ length: 4 }, () => new Uint8Array(N)), near = Array.from({ length: 4 }, () => new Float32Array(N)), hj = new Int32Array(N), c01 = (q: number) => Math.max(0, Math.min(1, q));
  const res = run(x, 'A', N - 1, 1, seen);
  for (let i = 1; i < N; i++) { const t = b.t[i], j = x.h.at.get(t - t % HOUR)! - (t % HOUR === HOUR - STEP ? 0 : 1); hj[i] = j; if (j < 0) continue; const d = v.d[j], lo = v.lo[j], hi = v.hi[j], sh = x.sh[i], red = b.c[i - 1] < b.o[i - 1];
    if (d !== null && lo !== null && hi !== null) { raw[0][i] = v.out[j] === 1 ? 1 : 0; near[0][i] = c01(1 - (d - lo) / (hi - lo)) } if (sh !== null) { raw[1][i] = b.c[i] > sh ? 1 : 0; near[1][i] = c01(1 - (sh / b.c[i] - 1) * 100 / 3) } if (w[i] !== null) { raw[2][i] = (w[i] as number) < -50 ? 1 : 0; near[2][i] = c01((60 - (w[i] as number)) / 110) }
    raw[3][i] = red && b.c[i] > b.o[i] && b.c[i] >= b.o[i - 1] ? 1 : 0; near[3][i] = raw[3][i] ? 1 : red ? c01(1 - (b.o[i - 1] / b.c[i] - 1) * 100) * .9 : .3 }
  return { x, v, w, seen, raw, near, hj, trades: res.trades };
}
