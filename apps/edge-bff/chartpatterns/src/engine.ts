/* EXEC-CHART-PATTERNS F1: the chart pattern engine, pilot patterns Bullish Flag and Bearish Flag (EXEC.md; rule sheets
   MD 03 sections 5.12 and 5.13, adapted as written below). Research stage: not wired into a page or a worker, the
   profile uncalibrated (config.ts).

   One causal replay. The bars are read once, in order; at bar t the engine knows the bars up to t and nothing later:
   - a pivot of scale s at bar i is known at bar i + s (pivots.ts); every indicator series read here is causal (the
     Terminal's own formulas, calc/indicators.ts F: one formula file for the Terminal, the workers and this engine);
   - a flag is a pole and a channel. Bullish: swing low L0, swing high H1 (the pole L0-H1), then swing low L2 and swing
     high H3 (all four confirmed pivots of one scale), then the last low L4 = the lowest low after H3 so far. The upper
     line runs through H1 and H3, the lower through L2 and L4. L4 is a running extreme, not a pivot that needs s more
     bars: a flag often breaks out within a bar or two of its last low, and a breakout that waited for that pivot would
     either be dated late or be missed (the adaptation of MD 03 5.12, whose L4 may be provisional). The pole's start
     may skip a few shallow pauses of the same scale (maxPoleSkips, maxPolePause);
   - stages: forming (the gates pass, L4 still fresh), awaiting (L4 has stood for the scale's bars), confirmed (a close
     above the upper line: geometry, target and invalidation are frozen at that bar), then reached, failed, expired or
     ambiguous from the next bar on. A close above the line while the gates fail, or before H3 was known, ends the
     candidate: no signal is ever dated before its structure was known;
   - a Bearish Flag is the same code on the mirrored view (highs and lows swapped, prices negated inside the detector
     only; every price that leaves it is a real one, and a target at or below zero ends the candidate).
   Pure module: no DOM, no Node API, no clock. */
import { F, type Bars } from '../../terminal/src/calc/indicators.ts';
import { configHash, configProblems, type FlagConfig } from './config.ts';
import { Swings, highPivotAt, lowPivotAt, type Pivot } from './pivots.ts';
import type { Anchor, Check, Dir, Pattern, PatternEvent, PatternType, Rejection, ScanResult, Stage } from './types.ts';

export const ENGINE_VERSION = 'cp-0.0.1';
type State = 'pending' | Stage | 'dead';
const TERMINAL = new Set<State>(['reached', 'failed', 'expired', 'ambiguous', 'dead']);

interface View { d: Dir; hi: Float64Array; lo: Float64Array; cl: Float64Array; op: Float64Array }
interface Cand {
  id: string; d: Dir; scale: number; scales: number[];
  xs: number; x1: number; x2: number; x3: number; ps: number; p1: number; p2: number; p3: number;
  k1: number; k2: number; k3: number; ks: number;                    // the bars at which the four pivots were known
  P: number; poleBars: number; atrRef: number; eff: number;
  x4: number; p4: number;                                           // the running last low (-1: none yet)
  state: State; reported: boolean; firstSeen: number; structureComplete: number | null;
  confirmedAt: number | null; outcomeAt: number | null;
  B: number; T: number; I: number;                                  // frozen at the breakout (view prices)
  checks: Check[]; passedAtConfirm: boolean; deadReason: string | null;
}
const num = (v: unknown): number | null => typeof v === 'number' && Number.isFinite(v) ? v : null;

/** Scan one stock's bars of one timeframe. `bars.T`, when given, names each bar: keys that sort in time order, each
    after the one before it (the core's bar keys, 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM', do). The bars must be complete,
    with finite prices above zero; a volume may be missing (NaN or null): the volume figures of the fingerprint are then
    null and `health.volumeCoverage` says how many bars had one. */
export function scanFlags(bars: Bars, config: FlagConfig): ScanResult {
  const problems = configProblems(config);
  if(problems.length) throw new Error('chart patterns: invalid profile: ' + problems.join('; '));
  const n = bars.C.length, key = (i: number) => bars.T ? bars.T[i] ?? null : null;
  const base = {
    engine: { version: ENGINE_VERSION, profile: config.profile, configHash: configHash(config) },
    input: { bars: n, first: n ? key(0) : null, last: n ? key(n - 1) : null },
  };
  let withVolume = 0;
  for(let i = 0; i < n; i++){ const w = bars.V?.[i]; if(typeof w === 'number' && Number.isFinite(w) && w >= 0) withVolume++ }
  const volumeCoverage = n ? withVolume / n : 0;
  const empty = (status: 'insufficient_history' | 'bad_data', detail: string): ScanResult =>
    ({ ...base, health: { status, detail, volumeCoverage }, patterns: [], events: [], rejections: [] });
  for(const k of ['O', 'H', 'L', 'V'] as const) if(!bars[k] || bars[k].length !== n) return empty('bad_data', `column ${k}: ${bars[k] ? bars[k].length : 'no'} values for ${n} bars`);
  if(bars.T && bars.T.length !== n) return empty('bad_data', `column T: ${bars.T.length} keys for ${n} bars`);
  if(bars.T) for(let i = 1; i < n; i++) if(!(bars.T[i - 1] < bars.T[i])) return empty('bad_data', `bar ${i} (${bars.T[i]}): its key is not after the bar before it (${bars.T[i - 1]}); keys must be unique and in time order`);
  const O = Float64Array.from(bars.O as number[]), H = Float64Array.from(bars.H as number[]),
    L = Float64Array.from(bars.L as number[]), C = Float64Array.from(bars.C as number[]);
  for(let i = 0; i < n; i++){
    const ok = [O[i], H[i], L[i], C[i]].every(v => Number.isFinite(v) && v > 0) && H[i] >= Math.max(O[i], C[i]) && L[i] <= Math.min(O[i], C[i]);
    if(!ok) return empty('bad_data', `bar ${i}${key(i) ? ' (' + key(i) + ')' : ''}: a price is missing, not above zero, or outside its high and low`);
  }
  const maxScale = Math.max(...config.scales);
  if(n < config.atrLength + 4 * maxScale + 4) return empty('insufficient_history', `${n} bars: fewer than the ${config.atrLength + 4 * maxScale + 4} the profile needs`);

  const atr = F.atr(bars, { length: config.atrLength }).atr;
  const neg = (a: Float64Array) => a.map(v => -v);
  const views: View[] = [{ d: 1, hi: H, lo: L, cl: C, op: O }, { d: -1, hi: neg(L), lo: neg(H), cl: neg(C), op: neg(O) }];
  const swings = new Map<string, Swings>();
  const live: Cand[] = [], all: Cand[] = [], byAnchors = new Map<string, Cand>();
  const events: PatternEvent[] = [], rejections: Rejection[] = [];
  const typeOf = (d: Dir): PatternType => d === 1 ? 'bullish_flag' : 'bearish_flag';
  const reject = (t: number, d: Dir, scale: number, reason: string, anchors: number[]) => {
    if(config.diagnostics && rejections.length < config.maxRejections) rejections.push({ t, dir: d, scale, reason, anchors });
  };

  /* ---- the gates that read the running last low (evaluated at bar u with L4 as it stands) ---- */
  const gates = (c: Cand, v: View, u: number): { pass: boolean; checks: Check[] } => {
    const mU = (c.p3 - c.p1) / (c.x3 - c.x1), mD = (c.p4 - c.p2) / (c.x4 - c.x2);
    const lineU = (x: number) => c.p1 + mU * (x - c.x1), lineD = (x: number) => c.p2 + mD * (x - c.x2);
    const wRef = lineU(c.x2) - c.p2, wEnd = lineU(u) - lineD(u), span = c.x4 - c.x1;
    const upperDrift = mU * span / c.P, lowerDrift = mD * span / c.P;
    let below = 0, above = 0, still = 0;
    for(let x = c.xs; x <= u; x++) if(v.hi[x] === v.lo[x]) still++;
    const tol = config.containTol * wRef;
    for(let x = c.x2; x <= u; x++) if(v.cl[x] < lineD(x) - tol) below++;
    for(let x = c.x1 + 1; x < c.x3; x++) if(v.cl[x] > lineU(x) + tol) above++;
    const ck = (rule: string, value: number, op: Check['op'], limit: number): Check =>
      ({ rule, value, op, limit, pass: op === '<=' ? value <= limit : op === '>=' ? value >= limit : op === '>' ? value > limit : value < limit });
    const checks = [
      ck('channel_width_positive', wRef / c.P, '>', 0),
      ck('channel_open_at_last_bar', wEnd / c.P, '>', 0),
      ck('rollback', (c.p1 - Math.min(c.p2, c.p4)) / c.P, '<=', config.maxRollback),
      ck('width_to_pole', wRef / c.P, '<=', config.maxWidthRatio),
      ck('lower_drift', lowerDrift, '<=', config.flatTol),
      ...(config.requireDrift ? [ck('drift_against_pole', Math.min(upperDrift, lowerDrift), '<', 0)] : []),
      ck('parallel', wRef > 0 ? Math.abs(mU - mD) * span / wRef : Infinity, '<=', config.parallelTol),
      ck('last_leg', wRef > 0 ? (c.p3 - c.p4) / wRef : 0, '>=', config.minLastLeg),
      ck('closes_below_lower_line', below, '<=', 0),
      ck('closes_above_upper_line', above, '<=', 0),
      ck('bars_without_range', still / (u - c.xs + 1), '<=', config.maxStillShare),
    ];
    return { pass: checks.every(x => x.pass), checks };
  };

  const emit = (t: number, c: Cand, type: PatternEvent['type'], detail?: string) =>
    events.push({ t, id: c.id, type, stage: c.state as PatternEvent['stage'], ...(detail ? { detail } : {}) });
  const end = (c: Cand, t: number, state: State, reason: string, announce: boolean) => {
    c.state = state; c.deadReason = reason;
    if(state !== 'dead') c.outcomeAt = t;
    if(announce && c.reported) emit(t, c, state === 'dead' ? 'dead' : 'outcome', reason);
  };

  /* ---- one bar of one candidate. `isLive` is false while a new candidate catches up on the bars between its last
     pivot and the bar that pivot became known at: nothing is announced for those bars, and a breakout in them ends the
     candidate (it happened before the structure was known) ---- */
  const step = (c: Cand, v: View, u: number, isLive: boolean) => {
    if(TERMINAL.has(c.state)) return;
    if(c.state === 'confirmed'){
      const hitT = c.d * c.T > 0 && v.hi[u] >= c.T, hitI = v.lo[u] < c.I;   // a pattern without a target (below) can fail or expire, never reach
      if(hitT && hitI) end(c, u, 'ambiguous', 'target and invalidation in one bar', isLive);
      else if(hitT) end(c, u, 'reached', 'target', isLive);
      else if(hitI) end(c, u, 'failed', 'invalidation', isLive);
      else if(u - (c.confirmedAt as number) >= config.maxOutcomeBars) end(c, u, 'expired', 'no outcome in time', isLive);
      return;
    }
    const consol = u - c.x1;
    if(consol > config.maxConsolBars || consol > config.maxDurationRatio * c.poleBars)
      return end(c, u, c.reported ? 'expired' : 'dead', 'correction too long', isLive);
    const mU = (c.p3 - c.p1) / (c.x3 - c.x1), lineU = c.p1 + mU * (u - c.x1);
    const buffer = config.breakoutBufferAtr * (num(atr[u]) ?? 0);
    if(v.cl[u] > lineU + buffer){
      if(!isLive) return end(c, u, 'dead', 'breakout before the structure was known', false);
      if(c.x4 < 0) return end(c, u, 'dead', 'breakout without a last low', true);
      const g = gates(c, v, u);
      c.checks = c.checks.filter(x => x.rule.startsWith('pole_') || x.rule.endsWith('_is_extreme')).concat(g.checks);
      if(!g.pass) return end(c, u, 'dead', 'breakout while a rule fails: ' + g.checks.filter(x => !x.pass).map(x => x.rule).join(', '), true);
      const B = lineU, T = B + config.targetK * c.P, I = Math.min(c.p2, c.p4);
      /* the target as a real price: a bearish flag's falls to zero or below when its pole is taller than the price left.
         Such a breakdown is still reported (the user 2026-12-14, CP13: "tetap laporkan"), without a target: no level at
         or below zero ever leaves the detector (materialize gives null), before the breakout or after it */
      const hasTarget = c.d * T > 0;
      c.B = B; c.T = T; c.I = I; c.confirmedAt = u; c.state = 'confirmed';
      if(c.structureComplete === null) c.structureComplete = u;
      if(!c.reported) { c.reported = true; c.firstSeen = u }
      emit(u, c, 'confirmed');
      if(v.lo[u] < I) end(c, u, 'ambiguous', 'invalidation touched on the breakout bar', true);
      else if(hasTarget && v.cl[u] >= T) { c.passedAtConfirm = true; end(c, u, 'reached', 'target passed at the breakout', true) }
      return;
    }
    if(c.x4 < 0 || v.lo[u] < c.p4) { c.x4 = u; c.p4 = v.lo[u]; c.structureComplete = null }
    if((c.p1 - Math.min(c.p2, c.p4)) / c.P > config.maxRollback) return end(c, u, c.reported ? 'failed' : 'dead', 'rollback beyond the limit', isLive);
    const g = gates(c, v, u);
    c.checks = c.checks.filter(x => x.rule.startsWith('pole_') || x.rule.endsWith('_is_extreme')).concat(g.checks);
    const stage: State = !g.pass ? 'pending' : u >= c.x4 + c.scale ? 'awaiting' : 'forming';
    if(stage === 'awaiting' && c.structureComplete === null) c.structureComplete = u;
    if(stage === c.state && (c.reported || stage === 'pending' || !isLive)) return;   // a candidate that formed during its catch-up is announced on its first live bar
    c.state = stage;
    if(!isLive) return;
    if(stage === 'pending') { if(c.reported) emit(u, c, 'stage', 'a rule fails for now') ; return }
    if(!c.reported) { c.reported = true; c.firstSeen = u; emit(u, c, 'seen') } else emit(u, c, 'stage');
  };

  /* ---- a new candidate from the swing view's last four points (L0 H1 L2 H3 in the view), at the bar H3 became known ---- */
  const propose = (v: View, sw: Pivot[], scale: number, t: number) => {
    const m = sw.length;
    if(m < 4 || sw[m - 1].kind !== 'H') return;
    const h3 = sw[m - 1], l2 = sw[m - 2], h1 = sw[m - 3];
    let s = m - 4;
    for(let k = 0; k < config.maxPoleSkips && s - 2 >= 0; k++){           // skip shallow pauses of the pole
      const lower = sw[s - 2], pauseHigh = sw[s - 1];
      if(!(lower.price < sw[s].price && pauseHigh.price < h1.price)) break;
      if(pauseHigh.price - sw[s].price > config.maxPolePause * (h1.price - lower.price)) break;
      if(h1.index - lower.index > config.maxPoleBars) break;
      s -= 2;
    }
    const l0 = sw[s], ids = [l0.index, h1.index, l2.index, h3.index];
    const anchorsKey = `${v.d}|${h1.index}|${l2.index}|${h3.index}`, seen = byAnchors.get(anchorsKey);
    if(seen) { if(seen.confirmedAt === null && !TERMINAL.has(seen.state) && !seen.scales.includes(scale)) seen.scales.push(scale); return }   // the scales that found it up to its breakout (or its end): a later one changes nothing known before
    const P = h1.price - l0.price, poleBars = h1.index - l0.index, a = num(atr[l0.index]);
    if(!(P > 0) || poleBars < 1) return reject(t, v.d, scale, 'no pole', ids);
    if(a === null || !(a > 0)) return reject(t, v.d, scale, 'ATR not ready at the pole start', ids);
    let path = 0;
    for(let x = l0.index + 1; x <= h1.index; x++) path += Math.abs(v.cl[x] - v.cl[x - 1]);
    const eff = path > 0 ? Math.abs(v.cl[h1.index] - v.cl[l0.index]) / path : 0;
    let top = -Infinity, bottom = Infinity;
    for(let x = l0.index; x <= h3.index; x++) if(x !== h1.index) top = Math.max(top, v.hi[x]);
    for(let x = h1.index; x <= h3.index; x++) if(x !== l2.index) bottom = Math.min(bottom, v.lo[x]);
    const ck = (rule: string, value: number, op: Check['op'], limit: number): Check =>
      ({ rule, value, op, limit, pass: op === '<=' ? value <= limit : value >= limit });
    const checks = [
      ck('pole_atr', P / a, '>=', config.minPoleAtr), ck('pole_bars', poleBars, '<=', config.maxPoleBars),
      ck('pole_efficiency', eff, '>=', config.minPoleEff),
      ck('pole_top_is_extreme', (top - h1.price) / P, '<=', 0), ck('first_low_is_extreme', (l2.price - bottom) / P, '<=', 0),
      ck('pole_rollback_at_first_low', (h1.price - l2.price) / P, '<=', config.maxRollback),
    ];
    const bad = checks.find(x => !x.pass);
    if(bad) return reject(t, v.d, scale, bad.rule, ids);
    const name = (i: number) => key(i) ?? String(i);
    const c: Cand = {
      id: `${typeOf(v.d)}:${name(h1.index)}:${name(l2.index)}:${name(h3.index)}`, d: v.d, scale, scales: [scale],
      xs: l0.index, x1: h1.index, x2: l2.index, x3: h3.index, ps: l0.price, p1: h1.price, p2: l2.price, p3: h3.price,
      ks: l0.knownAt, k1: h1.knownAt, k2: l2.knownAt, k3: h3.knownAt,
      P, poleBars, atrRef: a, eff, x4: -1, p4: NaN, state: 'pending', reported: false, firstSeen: -1,
      structureComplete: null, confirmedAt: null, outcomeAt: null, B: NaN, T: NaN, I: NaN, checks,
      passedAtConfirm: false, deadReason: null,
    };
    byAnchors.set(anchorsKey, c); all.push(c); live.push(c);
    for(let u = h3.index + 1; u <= t && !TERMINAL.has(c.state); u++) step(c, v, u, u === t);
  };

  /* ---- the replay ---- */
  for(let t = 0; t < n; t++){
    for(let k = 0; k < live.length; k++){
      const c = live[k];
      if(c.k3 < t) step(c, views[c.d === 1 ? 0 : 1], t, true);
    }
    for(const v of views) for(const scale of config.scales){
      const id = `${v.d}|${scale}`;
      let sw = swings.get(id); if(!sw) swings.set(id, sw = new Swings());
      const h = highPivotAt(v.hi, t, scale), l = lowPivotAt(v.lo, t, scale);
      const lastKind = sw.points[sw.points.length - 1]?.kind;
      const order = lastKind === 'H' ? [l, h] : [h, l];                   // the kind that alternates first
      for(const p of order) if(p && sw.add(p) && p.kind === 'H') propose(v, sw.points, scale, t);
    }
    for(let k = live.length - 1; k >= 0; k--) if(TERMINAL.has(live[k].state)) live.splice(k, 1);
  }

  /* ---- results: every reported candidate whose rules pass at the last bar read (forming, awaiting) or that reached a
     stage of its own (confirmed and after, or failed / expired before the breakout). A reported candidate that ended
     withdrawn (`dead`) or whose rules fail at the last bar (`pending`) is not a pattern now: its last event says so
     (type 'dead', or type 'stage' with stage 'pending') ---- */
  const feats = features(bars, atr);
  const patterns: Pattern[] = [];
  for(const c of all){
    if(!c.reported || c.state === 'dead' || c.state === 'pending') continue;
    patterns.push(materialize(c, views[c.d === 1 ? 0 : 1], n, key, feats, config.targetK));
  }
  /* one pattern per pole in an inventory: the first whose breakout was confirmed (so a confirmed one never loses its
     place later), else the first seen; the others on that pole name it */
  const groups = new Map<string, Pattern[]>();
  for(const p of patterns){ const k = `${p.dir}|${p.anchors[1].index}`; groups.set(k, [...(groups.get(k) ?? []), p]) }
  const rank = (p: Pattern) => [p.times.confirmed ?? Infinity, p.times.firstSeen, p.anchors[3].index] as const;
  for(const g of groups.values()){
    const first = g.slice().sort((a, b) => { const x = rank(a), y = rank(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || (a.id < b.id ? -1 : 1) })[0];
    for(const p of g) p.duplicateOf = p === first ? null : first.id;
  }
  patterns.sort((a, b) => a.times.firstSeen - b.times.firstSeen || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { ...base, health: { status: 'ok', detail: null, volumeCoverage }, patterns, events, rejections };
}

interface Feats { pctb: (number | null)[]; bw: (number | null)[]; rvol: (number | null)[]; ema50: (number | null)[]; adx: (number | null)[]; rsi: (number | null)[]; bbU: (number | null)[]; bbL: (number | null)[]; kU: (number | null)[]; kL: (number | null)[]; atr: (number | null)[]; V: ArrayLike<number | null | undefined>; H: ArrayLike<number | null | undefined>; L: ArrayLike<number | null | undefined> }
function features(B: Bars, atr: (number | null)[]): Feats {
  const bb = F.bollinger(B, {}), kc = F.keltner(B, {});
  return { pctb: F.bollinger_pctb(B, {}).percent_b, bw: F.bollinger_width(B, {}).bandwidth, rvol: F.rvol(B, {}).rvol,
    ema50: F.ema(B, { length: 50 }).ema, adx: F.adx(B, {}).adx, rsi: F.rsi(B, {}).rsi, bbU: bb.upper, bbL: bb.lower,
    kU: kc.upper, kL: kc.lower, atr, V: B.V, H: B.H, L: B.L };
}

function materialize(c: Cand, v: View, n: number, key: (i: number) => string | null, f: Feats, targetK: number): Pattern {
  const d = c.d, real = (p: number) => d * p, last = n - 1;
  const ref = c.confirmedAt ?? (c.outcomeAt ?? last);                    // the bar the levels and the fingerprint are read at
  const mU = (c.p3 - c.p1) / (c.x3 - c.x1), mD = c.x4 >= 0 ? (c.p4 - c.p2) / (c.x4 - c.x2) : 0;
  const lineU = (x: number) => c.p1 + mU * (x - c.x1), lineD = (x: number) => c.p2 + mD * (x - c.x2);
  const confirmed = c.confirmedAt !== null;
  const B = confirmed ? c.B : lineU(ref), I = confirmed ? c.I : Math.min(c.p2, c.p4);
  const target = confirmed ? c.T : B + targetK * c.P, atrAtRef = num(f.atr[ref]), hasTarget = d * target > 0;
  const hk = (k: 'H' | 'L'): 'H' | 'L' => d === 1 ? k : k === 'H' ? 'L' : 'H';
  const anchor = (role: string, index: number, p: number, kind: 'H' | 'L', knownAt: number, provisional = false): Anchor =>
    ({ role, index, key: key(index), price: real(p), kind: hk(kind), knownAt, provisional });
  const anchors = [
    anchor('pole_start', c.xs, c.ps, 'L', c.ks), anchor('pole_end', c.x1, c.p1, 'H', c.k1),
    anchor('channel_low_1', c.x2, c.p2, 'L', c.k2), anchor('channel_high_2', c.x3, c.p3, 'H', c.k3),
    anchor('channel_low_2', c.x4, c.p4, 'L', c.structureComplete ?? ref, !confirmed && c.structureComplete === null && !TERMINALS.has(c.state)),
  ];
  const end = Math.max(c.x4, c.x3);
  const lines = [
    { role: 'pole' as const, a: { index: c.xs, price: real(c.ps) }, b: { index: c.x1, price: real(c.p1) }, slope: real(c.P / c.poleBars) },
    { role: (d === 1 ? 'upper' : 'lower') as 'upper' | 'lower', a: { index: c.x1, price: real(c.p1) }, b: { index: end, price: real(lineU(end)) }, slope: real(mU) },
    { role: (d === 1 ? 'lower' : 'upper') as 'upper' | 'lower', a: { index: c.x1, price: real(lineD(c.x1)) }, b: { index: end, price: real(lineD(end)) }, slope: real(mD) },
  ];
  const at = Math.min(last, TERMINALS.has(c.state) ? (c.outcomeAt ?? last) : last);
  const cl = v.cl[at];
  const stage = c.state as Stage;
  const progress = confirmed && hasTarget && target > B ? (cl - B) / (target - B) : null;
  const rr = (stage === 'awaiting' || stage === 'confirmed') && hasTarget && target - cl > 0 && cl - I > 0 ? (target - cl) / (cl - I) : null;
  const pole = (lo: number, hi: number, g: (x: number) => number | null) => { let m: number | null = null; for(let x = lo; x <= hi; x++){ const w = g(x); if(w !== null && (m === null || w > m)) m = w } return m };
  const mean = (lo: number, hi: number, a: ArrayLike<number | null | undefined>) => { let s = 0, k = 0; for(let x = lo; x <= hi; x++){ const w = a[x]; if(typeof w === 'number' && Number.isFinite(w)) { s += w; k++ } } return k ? s / k : null };
  const ratio = (a: number | null, b: number | null) => a !== null && b !== null && b !== 0 ? a / b : null;
  const pb = (x: number) => { const w = num(f.pctb[x]); return w === null ? null : d === 1 ? w : 1 - w };  // view %B: 1 = the band on the pole's side
  const wRef = lineU(c.x2) - c.p2, span = Math.max(1, c.x4 - c.x1);
  const volPole = mean(c.xs + 1, c.x1, f.V), volCons = mean(c.x1 + 1, Math.max(c.x1 + 1, ref - (confirmed ? 1 : 0)), f.V);
  const half = Math.floor((ref - c.x1) / 2);
  let hi52 = -Infinity, lo52 = Infinity;
  for(let x = Math.max(0, ref - 249); x <= ref; x++){ const h = f.H[x] as number, l = f.L[x] as number; if(h > hi52) hi52 = h; if(l < lo52) lo52 = l }
  const e50 = num(f.ema50[c.xs]), e50b = c.xs >= 10 ? num(f.ema50[c.xs - 10]) : null;
  const rng = v.hi[ref] - v.lo[ref];
  const fingerprint: Record<string, number | null> = {
    pole_atr: c.P / c.atrRef, pole_pct: c.P / Math.abs(c.ps), pole_bars: c.poleBars, pole_efficiency: c.eff,
    consolidation_bars: ref - c.x1, duration_ratio: (ref - c.x1) / c.poleBars,
    rollback: (c.p1 - Math.min(c.p2, c.p4)) / c.P, width_to_pole: wRef / c.P,
    upper_drift: mU * span / c.P, lower_drift: mD * span / c.P, parallel: wRef > 0 ? Math.abs(mU - mD) * span / wRef : null,
    last_leg: wRef > 0 ? (c.p3 - c.p4) / wRef : null,
    bb_pctb_pole_max: pole(c.xs, c.x1, pb), bb_pctb_pole_end: pb(c.x1),
    bb_width_ratio: ratio(num(f.bw[ref]), num(f.bw[c.x1])),
    squeeze_at_ref: num(f.bbU[ref]) !== null && num(f.kU[ref]) !== null ? ((f.bbU[ref] as number) < (f.kU[ref] as number) && (f.bbL[ref] as number) > (f.kL[ref] as number) ? 1 : 0) : null,
    volume_consolidation_to_pole: ratio(volCons, volPole),
    volume_late_to_early: half >= 1 ? ratio(mean(c.x1 + half + 1, ref - (confirmed ? 1 : 0), f.V), mean(c.x1 + 1, c.x1 + half, f.V)) : null,
    rvol_at_ref: num(f.rvol[ref]), close_location_at_ref: rng > 0 ? (v.cl[ref] - v.lo[ref]) / rng : null,
    gap_atr_at_ref: ref > 0 && atrAtRef ? (v.op[ref] - v.cl[ref - 1]) / atrAtRef : null,
    breakout_distance_atr: confirmed && atrAtRef ? (v.cl[ref] - c.B) / atrAtRef : null,
    trend_vs_ema50_atr: e50 !== null ? d * ((d * c.ps) - e50) / c.atrRef : null,
    ema50_slope_atr: e50 !== null && e50b !== null ? d * (e50 - e50b) / c.atrRef : null,
    /* seen from the pole's side, as the %B figures are: RSI and the place in the 52-week range read 100 - x and 1 - x for
       a bearish flag. ADX is the formula's own (it is not symmetric under a mirror of the prices) */
    adx_pole_end: num(f.adx[c.x1]), rsi_pole_end: num(f.rsi[c.x1]) === null ? null : d === 1 ? f.rsi[c.x1] as number : 100 - (f.rsi[c.x1] as number),
    position_52w: hi52 > lo52 ? (d === 1 ? (v.cl[ref] - lo52) / (hi52 - lo52) : (hi52 + v.cl[ref]) / (hi52 - lo52)) : null,
  };
  const rc = real(cl), rB = real(B), rT = hasTarget ? real(target) : null;
  return {
    id: c.id, type: d === 1 ? 'bullish_flag' : 'bearish_flag', dir: d, scales: c.scales.slice().sort((a, b) => a - b), stage,
    anchors, lines,
    levels: { breakout: rB, target: rT, invalidation: real(I), height: c.P, conditional: !confirmed },
    times: { start: c.xs, firstSeen: c.firstSeen, structureComplete: c.structureComplete, confirmed: c.confirmedAt, outcome: c.outcomeAt },
    metrics: { close: rc, toBreakout: confirmed ? null : (rB - rc) / rc, toTarget: rT === null ? null : (rT - rc) / rc, progress, rr,
      ageBars: at - (c.confirmedAt ?? c.firstSeen) },
    fingerprint, checks: c.checks, duplicateOf: null,
    flags: { ...(c.passedAtConfirm ? { targetPassedAtConfirmation: true } : {}), ...(hasTarget ? {} : { noTarget: true }), ...(c.deadReason ? { deadReason: c.deadReason } : {}) },
  };
}
const TERMINALS = new Set<string>(['reached', 'failed', 'expired', 'ambiguous']);

/** The Screener's and the Backtest's view: 1 on the bar a flag's breakout was confirmed (never earlier), per type;
    a pattern hidden as a duplicate of another on the same pole does not fire a second time. */
export function flagSignals(result: ScanResult): Record<PatternType, Uint8Array> {
  const out = { bullish_flag: new Uint8Array(result.input.bars), bearish_flag: new Uint8Array(result.input.bars) };
  for(const p of result.patterns) if(p.times.confirmed !== null && !p.duplicateOf) out[p.type][p.times.confirmed] = 1;
  return out;
}
