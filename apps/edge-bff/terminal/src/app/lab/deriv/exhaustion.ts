/* EXEC-EXHAUSTION (the user 2026-12-30: "kita mau buat indikator buying exhaustion dan seller exhaustion", "coba mulai dari crypto dulu", "Bangun untuk koin"): DV20, how many of five signs say
   that the side which moved the price far from its average is running out. Pure: the figures of the contract on the candles and the candles' own prices in, a value at a candle reads that candle
   and the ones before it only.

   The price first: `far_sd` standard deviations or more from the average of `avg_len` candles, on one of the last `seen` ones; nearer than that nothing is counted. Then, for a rise (a fall is
   its mirror):
     0 fading   a new high of the move in the last `seen` candles, and the net aggressive buying of `roll` candles down to `fade_left` % of its best in the move
     1 held     a large flow the price hardly followed, as Absorption counts it, by two limits of its own
     2 closing  the price is up over half of the move and open interest is down, more than is usual: a rise on short covering
     3 liq      unusually many shorts closed by force
     4 crowd    the funding rate or the part of the accounts that is long unusually high (beyond its line, not at it: a rate that rests at the exchange's normal one is no crowd)
   1, 3 and 4 count for `seen` candles; 0 and 2 while they hold. A sign that cannot be told on a candle (no reading, or not enough candles before it) is not counted and is named in `miss`:
   not known is not "no". Where so few can be told that the mark could not be reached whatever they said (a week of a young coin has no 300 candles before it), there is no number at all: a 0 there
   read as "no exhaustion" (the check of 2026-12-30, ERRORS M1819). */
import type { absorbed, Col, ContractBars, measure, rolled } from './formulas';
import type { Params } from '../../../calc/indicators';

/** what it takes from formulas.ts, handed over by it: that module registers this one, so it cannot be imported back */
export interface Tools { absorbed: typeof absorbed; measure: typeof measure; rolled: typeof rolled }

export const SIGNS = 5, ON = ['on_fade', 'on_held', 'on_close', 'on_liq', 'on_crowd'] as const;
export const EXHAUSTION: Params = { show:'Score', mark:3, marks:true, avg_len:50, far_sd:2, on_fade:true, fade_left:50, on_held:true, held_pct:90, held_moved:50, on_close:true, close_pct:80, on_liq:true, liq_pct:97, on_crowd:true, crowd_pct:95, roll:5, trend:20, seen:5, usual_len:300 };
export const EXHAUSTION_OUTS = ['buy', 'sell', 'up', 'lo', 'r0', 'r1', 'r2', 'r3', 'r4', 'dot', 'big_b', 'big_s', 'c0', 'c1', 'c2', 'c3', 'c4', 'dotted', 'far', 'signs_b', 'signs_s', 'miss'];
/** how many signs are asked for */
export const asked = (p: Params): number => ON.filter(k => p[k] !== false).length;
export const markOf = (p: Params): number => Math.max(1, Math.floor(+p.mark || 3));

/** a sign on each candle: 1 there, 0 not there, -1 cannot be told */
type Told = Int8Array;
const count = (v: unknown, or: number, least: number) => Math.max(least, Math.floor(Number.isFinite(+(v as number)) ? +(v as number) : or));
/** there for `m` candles from one that has it; cannot be told where none of them has and this one cannot be */
function lately(v: Told, m: number): Told { let last = -m; for (let i = 0; i < v.length; i++) { if (v[i] === 1) last = i; else if (i - last < m) v[i] = 1 } return v }

export function exhaustion(D: ContractBars, p: Params, n: number, B: { C: number[]; H?: number[]; L?: number[] }, { absorbed, measure, rolled }: Tools, none?: (i: number) => boolean): Record<string, Col> {
  const out: Record<string, Col> = Object.fromEntries(EXHAUSTION_OUTS.map(k => [k, new Array(n).fill(null)])), C = B.C, H = B.H ?? C, L = B.L ?? C, { buy, sell, up, lo, dot, big_b, big_s, dotted, far, signs_b, signs_s, miss } = out;
  const A = count(p.avg_len, 50, 2), R = count(p.roll, 5, 1), T = count(p.trend, 20, 2), M = count(p.seen, 5, 1), N = count(p.usual_len, 300, 5), half = Math.max(1, Math.round(T / 2)), left = (+p.fade_left || 0) / 100, mark = markOf(p), on = ON.map(k => p[k] !== false), limit = +p.far_sd;
  /** 1 above the percentile of its last N values, -1 below the other end, 0 between; null: not enough of them */
  const beyond = (v: Col, pct: unknown): Col => measure(v, { ref:'Percentile', ref_pct:pct, ref_len:N }).st;

  /* the average and the deviation from sums taken about a price of the chart itself: about zero they would lose a small coin's spread */
  const z = new Float64Array(n).fill(NaN), base = C[0] ?? 0; let sum = 0, sq = 0;
  for (let i = 0; i < n; i++) { const x = C[i] - base; sum += x; sq += x * x; if (i >= A) { const o = C[i - A] - base; sum -= o; sq -= o * o } if (i < A - 1) continue; const m = sum / A, sd = Math.sqrt(Math.max(0, sq / A - m * m)); z[i] = sd > 1e-9 * Math.abs(C[i]) ? (x - m) / sd : 0 }

  const flow = on[0] ? rolled(D.fu, R, none) : null, held = on[1] ? absorbed(D, { roll:1, moved:p.held_moved, big_pct:p.held_pct, big_len:N }, n) : null;
  const change: Col | null = on[2] ? D.oi.map((x, i) => { const a = i >= half ? D.oi[i - half] : null; return x === null || !a ? null : x / a - 1 }) : null, less = change && beyond(change, p.close_pct);
  const rate = on[4] ? beyond(D.fr, p.crowd_pct) : null, longs = on[4] ? beyond(D.ls.map(x => x === null ? null : x / (1 + x)), p.crowd_pct) : null;
  const sides = ([1, -1] as const).map(s => {
    const best = s > 0 ? H : L, forced = on[3] ? (s > 0 ? D.sh : D.lo).map((x, i) => x === null || D.c[i] === null ? null : x * D.c[i]!) : null, many = forced && beyond(forced, p.liq_pct), near = new Int8Array(n), sign = ON.map(() => new Int8Array(n)), [fading, taken, closing, liq, crowd] = sign;
    for (let i = 0; i < n; i++) {
      near[i] = +(s * z[i] >= limit);
      if (flow) { const now = flow[i]; if (i < T || now === null) fading[i] = -1; else { let top = i - T + 1, most = 0; for (let j = top; j <= i; j++) { if (s * (best[j] - best[top]) >= 0) top = j; const f = flow[j]; if (f !== null && s * f > most) most = s * f } fading[i] = +(i - top < Math.min(M, T) && most > 0 && s * now <= most * left) } }
      if (held) taken[i] = held.big[i] === null ? -1 : +(held.big[i] === 1 && s * held.net[i]! > 0);
      if (change && less) closing[i] = less[i] === null ? -1 : +(less[i] === -1 && change[i]! < 0 && s * (C[i] - C[i - half]) > 0);
      if (forced && many) liq[i] = many[i] === null ? -1 : +(many[i] === 1 && forced[i]! > 0);
      if (rate && longs) crowd[i] = rate[i] === s || longs[i] === s ? 1 : rate[i] === null || longs[i] === null ? -1 : 0;
    }
    lately(near, M); lately(taken, M); lately(liq, M); lately(crowd, M); return { near, sign };
  }), [rise, fall] = sides;

  /* nothing before the contract's first candle: its signs are not "none" there, there is no contract */
  let i = 0; while (i < n && D.fu[i] === null && D.c[i] === null) i++;
  const need = Math.min(mark, asked(p)), told = (bits: number) => { let k = asked(p); for (; bits; bits &= bits - 1) k--; return k };
  const rows = p.show === 'Signs', r = ON.map((_, k) => out[`r${k}`]), c = ON.map((_, k) => out[`c${k}`]); let farUp = -1, farDown = -1, sinceUp = -Infinity, sinceDown = -Infinity;
  for (; i < n; i++) {
    if (Number.isNaN(z[i])) continue;
    let b = 0, w = 0, eb = 0, es = 0, mb = 0, ms = 0; for (let k = 0; k < SIGNS; k++) { if (!on[k]) continue; const x = rise.sign[k][i], y = fall.sign[k][i], bit = 1 << k; if (x === 1) { eb |= bit; b++ } else if (x < 0) mb |= bit; if (y === 1) { es |= bit; w++ } else if (y < 0) ms |= bit }
    if (z[i] >= limit) farUp = i; if (-z[i] >= limit) farDown = i; if (!rise.near[i]) b = 0; if (!fall.near[i]) w = 0;
    /* the side whose price was far last: within `seen` candles it can have been far both ways */
    const side = !rise.near[i] && !fall.near[i] ? 0 : farUp > farDown ? 1 : -1;
    up[i] = mark; lo[i] = -mark; if (told(mb) >= need) { buy[i] = b; big_b[i] = +(b >= mark) } if (told(ms) >= need) { sell[i] = -w || 0; big_s[i] = +(w >= mark) } far[i] = side; signs_b[i] = eb; signs_s[i] = es; miss[i] = side > 0 ? mb : side < 0 ? ms : mb | ms; dotted[i] = 0;
    /* one mark for each time it comes: again only after more than `seen` candles under the limit */
    if (w >= mark) { if (i - sinceDown > M) { dot[i] = w; dotted[i] = 1 } sinceDown = i } if (b >= mark) { if (i - sinceUp > M) { dot[i] = -b; dotted[i] = 1 } sinceUp = i }
    if (rows) for (let k = 0; k < SIGNS; k++) { if (!on[k]) continue; const x = eb >> k & 1, y = es >> k & 1; if (!x && !y && miss[i]! >> k & 1) continue; r[k][i] = SIGNS - 1 - k + .9; c[k][i] = x && (side >= 0 || !y) ? side > 0 ? 1 : 0 : y ? side < 0 ? 3 : 2 : 4 }
  }
  return out;
}
