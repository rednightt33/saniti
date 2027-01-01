/* Breakout Quality (EXEC-BREAKOUT-ABSORB, the user 2026-12-31: "Yes, selain breakout tadi ada absorption untuk saham juga kan. Itu juga dibangun"): a close beyond a resistance or a support, and how
   many of five supports it had on that very candle. Then whether it held: `hold` candles on without a close back inside. The supports are counted once, on the breakout's own candle; that it held or
   failed, and that the price came back to the level (the retest), is said on the candle on which it is known, never before. One rule for a coin (its supports: app/lab/deriv/formulas.ts), a share
   (app/lab/shares/breakout.ts) and a price structure without supports, of the prices alone. */
import { F, type Params } from './indicators';
import { swingsV2, type SwingV2 } from './edgeIndicators';

type Col = (number | null)[];
/** from how many supports (signs) a breakout (exhaustion) is strong */
export const markOf = (p: Params): number => Math.max(1, Math.floor(+p.mark || 3));
/** a whole number of at least `least`, or the usual one */
export const count = (v: unknown, or: number, least: number) => Math.max(least, Math.floor(Number.isFinite(+(v as number)) ? +(v as number) : or));

/** how high a bar stands in its row on a candle without a breakout; a breakout's fills its row (.9) */
const THIN = .34;
export const SUPPORTS = 5, BREAK_ON = ['on_flow', 'on_vol', 'on_clear', 'on_oi', 'on_spot'] as const;
export const BREAKOUT: Params = { show:'Score', quiet:'Empty', mark:3, marks:'All', mark_style:'Badge', level:true, next:true, level_by:'V2 Structure', len:20, smi_k_length:14, smi_d_length:5, smi_ema_length:5, smi_threshold:20, one_signal_per_level:true, retest:true, retest_within:20, retest_atr:.1, retest_away:.5, fund:true, fund_pct:80, hold:5, on_flow:true, flow_pct:80, on_vol:true, vol_pct:80, on_clear:true, clear_atr:.5, on_oi:true, oi_pct:70, on_spot:true, spot_pct:70, usual_len:300 };
export const BREAK_OUTS = ['bar', 'up', 'lo', 'r0', 'r1', 'r2', 'r3', 'r4', 'dot', 'dotted', 'pale', 'tone', 'c0', 'c1', 'c2', 'c3', 'c4', 'side', 'bits', 'miss', 'level', 'play', 'origin', 'state', 'age', 'hi', 'low', 'dist', 'rec_k', 'rec_n', 'hi_from', 'low_from', 'r5', 'r6', 'c5', 'c6', 're', 're_i', 're_at', 're_age', 're_s', 'was', 'was_s', 'hot', 'rate'];
/** V2: the levels are the last confirmed swing high (resistance) and swing low (support) of EDGE Price Structure V2, each broken once; V1: the high and low of the last candles */
export const byStructure = (p: Params): boolean => String(p.level_by).startsWith('V2');
/** where a breakout is found: on candle i, to which side, at which level and from which candle that level comes; and the levels a later candle would have to close beyond */
interface Source { start: number; at(i: number): [1 | -1, number, number] | null; next(i: number): [number | null, number | null, number | null, number | null] }
/** what Price Structure V2 says of these candles with these settings, where the caller has read it already */
export interface Read { out: Record<string, Col>; swings: SwingV2[] }
function structure(C: ArrayLike<number>, H: ArrayLike<number>, L: ArrayLike<number>, p: Params, read?: Read): Source {
  const n = C.length, its = { smi_k_length:count(p.smi_k_length, 14, 1), smi_d_length:count(p.smi_d_length, 5, 1), smi_ema_length:count(p.smi_ema_length, 5, 1), smi_threshold:+p.smi_threshold, one_signal_per_level:p.one_signal_per_level !== false }, o = read?.out ?? (F as any).alpha_price_structure_v2({ O:C, H, L, C, V:C }, its) as Record<string, Col>;
  const swings = read?.swings ?? swingsV2({ H, L, C } as never, its).swings, highs = swings.filter(s => s.high).map(s => s.i), lows = swings.filter(s => !s.high).map(s => s.i); let h = 0, l = 0;
  const next: [number | null, number | null, number | null, number | null][] = [], from: [number, number][] = [], open = [false, false], once = p.one_signal_per_level !== false; let a = -1, b = -1;
  for (let i = 0; i < n; i++) {
    if (once && o.break_high[i] === 1) open[0] = false; if (once && o.break_low[i] === 1) open[1] = false;
    /* a swing is known some candles after it was made: its level begins on its own candle, not on a later one that came to the same price (ERRORS M1987) */
    if (o.confirmed_high[i] === 1) { a = highs[h++]; open[0] = true } if (o.confirmed_low[i] === 1) { b = lows[l++]; open[1] = true }
    from.push([a, b]); next.push([open[0] ? o.swing_high[i] : null, open[0] ? a : null, open[1] ? o.swing_low[i] : null, open[1] ? b : null]);
  }
  return { start:1, at:i => o.break_high[i] === 1 ? [1, o.swing_high[i - 1]!, from[i - 1][0]] : o.break_low[i] === 1 ? [-1, o.swing_low[i - 1]!, from[i - 1][1]] : null, next:i => next[i] };
}
/** a support of a breakout to side s on candle i: 1 there, 0 not, -1 cannot be told */
export type Support = (i: number, s: 1 | -1, /** how far beyond the level, in ATR */ far: number) => number;
/** the mean true range of the last 14 candles */
export function atr14(C: ArrayLike<number>, H: ArrayLike<number>, L: ArrayLike<number>): Float64Array { const n = C.length, out = new Float64Array(n).fill(NaN), tr = new Float64Array(n); let sum = 0; for (let i = 0; i < n; i++) { const p = i ? C[i - 1] : C[0]; tr[i] = Math.max(H[i] - L[i], Math.abs(H[i] - p), Math.abs(L[i] - p)); sum += tr[i]; if (i >= 14) sum -= tr[i - 14]; if (i >= 14) out[i] = sum / 14 } return out }

function range(C: ArrayLike<number>, H: ArrayLike<number>, L: ArrayLike<number>, len: number): Source {
  /** the highest high and the lowest low of the `len` candles that end on t, by where they stand */
  const memo = new Map<number, [number, number]>(), edge = (t: number): [number, number] => { const had = memo.get(t); if (had) return had; let a = t - len + 1, b = a; for (let j = a + 1; j <= t; j++) { if (H[j] >= H[a]) a = j; if (L[j] <= L[b]) b = j } memo.set(t, [a, b]); return [a, b] };
  return { start:len, at:i => { const [a, b] = edge(i - 1); return C[i] > H[a] ? [1, H[a], a] : C[i] < L[b] ? [-1, L[b], b] : null }, next:i => { const [a, b] = edge(i); return [H[a], a, L[b], b] } };
}
export function breakout(C: ArrayLike<number>, H: ArrayLike<number>, L: ArrayLike<number>, p: Params, supports: readonly Support[], keys: readonly string[] = BREAK_ON, /** funding crowded to the side of the breakout: said beside the score, never counted */ crowded?: Support, read?: Read): Record<string, Col> {
  const n = C.length, out: Record<string, Col> = Object.fromEntries(BREAK_OUTS.map(k => [k, new Array(n).fill(null)])), len = count(p.len, 20, 2), hold = count(p.hold, 5, 1), mark = markOf(p), on = keys.map(k => p[k] !== false), rows = String(p.show).toLowerCase() === 'signs', atr = atr14(C, H, L);
  /** how the breakouts before it ended, the strong ones and the others: [held, all], only those that had ended by then */
  const record: [number, number][] = [[0, 0], [0, 0]]; let rec = [0, 0];
  /** strong (1) or not (0); -1: supports that cannot be told decide it, and it stands in neither count (ERRORS M1841: most "weak" ones of a share were of years without HAKA/HAKI) */
  const kind = (b: { q: number; miss: number }): number => { if (b.q >= mark) return 1; let m = b.q; for (let x = b.miss; x; x &= x - 1) m++; return m < mark ? 0 : -1 };
  const settle = (b: { q: number; miss: number }, held: boolean) => { const r = record[kind(b)]; if (r) { r[1]++; if (held) r[0]++ } };
  const v2 = byStructure(p), src = v2 ? structure(C, H, L, p, read) : range(C, H, L, len);
  let now: { i: number; s: 1 | -1; at: number; from: number; q: number; bits: number; miss: number; far: number } | null = null; const last = { 1:-Infinity, [-1]:-Infinity } as Record<number, number>;
  /* the retest of the last breakout: once the price had left the level, the first candle that comes back to it and closes on the breakout's side held it; one that closes back inside lost it */
  let hot = -1;
  const back = p.retest === true, within = count(p.retest_within, 20, 1), touch = +p.retest_atr || 0, away = +p.retest_away || 0; let w: { i: number; s: 1 | -1; at: number; left: boolean; res: 0 | 1 | -1; k: number } | null = null;
  const retest = (i: number) => { if (!w) return; const q = w, a = atr[q.i], beyond = q.s * (C[i] - q.at);
    /* `tie`: exactly half an ATR is half an ATR, however the sum was rounded (ERRORS M1845) */
    const tie = 1e-9 * a; if (i > q.i) { if (beyond < 0) { if (!q.left) { w = null; return } /* it never left the level: no retest, the breakout failed (M1846) */ if (q.res !== 1 || i - q.i <= hold) { q.res = -1; q.k = i } else { w = null; return } } else if (!q.res) { if (q.left && q.s * ((q.s > 0 ? L : H)[i] - q.at) <= touch * a + tie) { q.res = 1; q.k = i } else if (beyond >= away * a - tie) q.left = true } }
    out.re[i] = q.res; out.re_i[i] = q.i; out.re_at[i] = q.at; out.re_age[i] = i - q.i; out.re_s[i] = q.s; if (rows) { out.r5[i] = -.5; out.c5[i] = !q.res ? 4 : (q.s > 0 ? 2 : 0) + +(q.res > 0) }
    if (q.res < 0 || (q.res ? i >= Math.max(q.i + hold, q.k + 2) : i - q.i >= within)) w = null };
  /* a candle without a breakout, where the reader asks for it (UD1107): which supports there are, by that candle alone, a thin bar in each one's row: green to the buying side, red to the selling side. What is large
     to either side (volume) takes the side of the price of that candle; a clear break needs a level that was broken */
  const thin = rows && p.quiet === 'Thin bars', quiet = (i: number) => supports.forEach((f, k) => { if (!on[k]) return; const u = f(i, 1, -Infinity), d = f(i, -1, -Infinity); if (u < 0) return;
    const way = u > 0 && d > 0 ? Math.sign(C[i] - C[i - 1]) : u > 0 ? 1 : d > 0 ? -1 : 0; out[`r${k}`][i] = SUPPORTS - 1 - k + THIN; out[`c${k}`][i] = way > 0 ? 3 : way < 0 ? 1 : 4 });
  let known = false;      // from the first level on
  for (let i = src.start; i < n; i++) {
    const hit = src.at(i), s = hit?.[0] ?? 0; [out.hi[i], out.hi_from[i], out.low[i], out.low_from[i]] = src.next(i); known ||= !v2 || out.hi[i] !== null || out.low[i] !== null;
    /* a level the close already stands beyond is no resistance (support): only a new close from within breaks it (V2, a swing confirmed late; ERRORS M1843) */
    if (out.hi[i] !== null && C[i] > out.hi[i]!) out.hi[i] = out.hi_from[i] = null; if (out.low[i] !== null && C[i] < out.low[i]!) out.low[i] = out.low_from[i] = null;
    if (known) { out.bar[i] = 0; out.up[i] = mark; out.lo[i] = -mark; if (rows) { out.r0[i] = SUPPORTS - .1; out.c0[i] = 5 /* no colour: between two breakouts a row is empty, and a pane with nothing in view has no scale to put the names of its rows on */ } }
    /* V1: a run of new highs is one breakout: the next one counts after as many candles without a close beyond as it takes to hold, or once this one has failed. V2: a level is broken once */
    if (hit && s && (v2 || !(now && now.s === s) && i - last[s] > hold)) { let bits = 0, miss = 0; const far = s * (C[i] - hit[1]) / atr[i]; supports.forEach((f, k) => { if (!on[k]) return; const x = f(i, s, far); if (x > 0) bits |= 1 << k; else if (x < 0) miss |= 1 << k }); let q = 0; for (let x = bits; x; x &= x - 1) q++;
      /* the one before it may end on this very candle: closed back inside its level by the breakout to the other side, or held by its age. Told here (`was`, `was_s`), for the pane goes on with the new one (ERRORS M1833) */
      if (now) { const f = now.s * (C[i] - now.at) < 0; if (f || i - now.i >= hold) { out.was[i] = f ? -1 : 1; out.was_s[i] = now.s; settle(now, !f); if (f) last[now.s] = -Infinity } }
      now = { i, s, at:hit[1], from:hit[2], q, bits, miss, far }; rec = [...record[kind(now)] ?? [0, 0]]; out.dot[i] = s * (q || 1e-9); out.dotted[i] = p.marks === 'Off' || p.marks === 'Strong' && q < mark ? 0 : 1; out.pale[i] = +(q < mark) }
    if (back) { if (now?.i === i) w = { i, s:now.s, at:now.at, left:now.far >= away - 1e-9, res:0, k:-1 }; retest(i) }
    if (now?.i === i && crowded && p.fund !== false) { hot = crowded(i, now.s, now.far); if (hot > 0) out.hot[i] = 1 }
    if (s) last[s] = i; if (!now) { if (thin && known) quiet(i); continue }
    if (crowded && p.fund !== false && hot >= 0) { out.rate[i] = hot; if (rows) { out.r6[i] = -1.5; out.c6[i] = hot } }
    const age = i - now.i, failed = now.s * (C[i] - now.at) < 0, held = !failed && age >= hold, up = now.s > 0, strong = now.q >= mark;
    out.side[i] = now.s; out.bits[i] = now.bits; out.miss[i] = now.miss; out.level[i] = now.at; out.play[i] = now.i; out.origin[i] = now.from; out.age[i] = age; out.dist[i] = now.far; out.rec_k[i] = rec[0]; out.rec_n[i] = rec[1]; out.state[i] = failed ? -1 : held ? 1 : 0; out.bar[i] = now.s * now.q; out.tone[i] = failed ? 4 : (up ? 2 : 0) + +strong;
    if (rows) for (let k = 0; k < SUPPORTS; k++) if (on[k] && !(now.miss >> k & 1)) { out[`r${k}`][i] = SUPPORTS - 1 - k + .9; out[`c${k}`][i] = now.bits >> k & 1 ? (up ? 2 : 0) + +!failed : 4 }
    if (failed || held) settle(now, held);
    if (failed) last[now.s] = -Infinity;      // back inside: the next close beyond is a breakout of its own
    if (failed || held) now = null;
  }
  /* while the newest candle runs (`running`, said by the page) the levels are the ones it has to close beyond itself, those from before it; its own high and low belong to the next one's (ERRORS M1853) */
  const z = n - 1; if (p.running && z > 0 && out.dot[z] === null) { const c = C[z]; for (const [k, from, s] of [['hi', 'hi_from', 1], ['low', 'low_from', -1]] as const) { const v = out[k][z - 1], has = v !== null && s * (c - v) <= 0; out[k][z] = has ? v : null; out[from][z] = has ? out[from][z - 1] : null } }
  return out;
}
/** whether the breakout to side `s` ended so (1 held, -1 failed) on candle i: the one that runs, or the one before it that another breakout ended on that very candle */
export const endedAt = (o: Record<string, Col>, i: number, s: number, how: number): boolean => o.state[i] === how && o.side[i] === s || o.was[i] === how && o.was_s[i] === s;
/** whether the price came back to the level of a breakout to side `s` on candle i and closed on its right side */
export const retestAt = (o: Record<string, Col>, i: number, s: number): boolean => o.re[i] === 1 && o.re_s[i] === s && !(o.re[i - 1] === 1 && o.re_i[i - 1] === o.re_i[i]);
/** the lines of the broken levels, one for each breakout: from the high (low) that was broken to where it is known how it ended. `daily`: an intraday chart of a day's figures has no candle to begin from */
export interface Level { from: number; to: number; price: number; up: boolean; strong: boolean; end: number; /** a level not broken yet, by its name */ next?: string; /** the candle that came back to it, and whether it held there */ retest?: { at: number; ok: boolean } }
export function levelsOf(raw: any, p: Params, daily = false): Level[] {
  if (!raw?.play) return []; const out: Level[] = [], n = raw.play.length, mark = markOf(p), z = n - 1;
  if (p.next !== false && z >= 0) for (const [k, f, up, name] of [['hi', 'hi_from', true, 'Resistance'], ['low', 'low_from', false, 'Support']] as const) if ((raw[k][z] ?? null) !== null) out.push({ from:daily ? Math.max(0, n - 40) : raw[f][z], to:z, price:raw[k][z], up, strong:false, end:0, next:name });
  if (p.level === false) return out;
  /* a retest that held at first and whose breakout failed after it is one that failed */
  const came = new Map<number, { at: number; ok: boolean; touched: boolean }>(); if (raw.re) for (let i = 0; i < n; i++) if (raw.re[i]) { const id = raw.re_i[i], had = came.get(id); if (!had) came.set(id, { at:i, ok:raw.re[i] > 0, touched:raw.re[i] > 0 }); else if (raw.re[i] < 0) had.ok = false }
  for (let i = 0; i < n; i++) { const id = raw.play[i]; if (id === null) continue; let j = i; while (j + 1 < n && raw.play[j + 1] === id) j++; const strong = Math.abs(raw.bar[i]) >= mark; if (p.marks !== 'Strong' || strong) out.push({ from:daily ? i : raw.origin[i], to:j, price:raw.level[i], up:raw.side[i] > 0, strong, end:raw.state[j], ...(came.has(id) && (came.get(id)!.touched || raw.state[j] >= 0) ? { retest:came.get(id) } : {}) }); i = j }
  return out;
}
