/* EXEC-CHART-PATTERNS: the continuation wave (the user 2026-12-15, with a sketch of a leg, a correction and a further
   leg: "di garis merah a lot can happen, pattern flag, triangle, dll ... apakah engine sudah enough to detect this kind
   of patterns regardless what happen di garis merah?" Measured: 62% of poles go on past their end within 60 bars and
   the named patterns signal only half of those). Written for the side that breaks UP; core.ts mirrors it.

   A pole (pole.ts: the flags' own pole and checks), then a correction of ANY shape that does not undo the pole (its
   low stays above the pole's start), lasting minBars to maxBars, then a close beyond the pole's end. The line is the
   pole's end, a level fixed by a pivot. Target = that level + poleTargetK x pole; invalidation = the correction's low.
   What happened inside the correction is not this detector's business: engine.ts names the patterns confirmed there
   (`flags.inside`). A close beyond the pole's end before minBars is the pole going on, not a wave. One signal per pole
   end. It is the LATEST signal of a pole: a flag or a tight flag on the same pole fires earlier. */
import { allPass, check, stated, stillBars, type Cand, type Detector, type Draft, type Env, type Rule, type View } from './core.ts';
import { num } from './features.ts';
import { findPole, poleFingerprint, priorMove } from './pole.ts';
import { highPivotAt, lowPivotAt, type Pivot } from './pivots.ts';

/* TYPE A (config.wave.box.on, CP112; the user 2026-12-20 with two sketches: "Continuation pattern itu ada 2 basically.
   Ada yang A dan ada yang B. Tipe A kuncinya ada dalam menentukan panjang poll dan menentukan titik konsolidasi di kotak
   hitamnya"; type B, a correction leaning against the pole, is the flag, tight flag and pennant, "Opsi A"):
   - the pole runs from the start of the whole move: the lowest low since the price was last above the pole's top (at
     most box.lookback bars back), moved on to the latest low within box.eqTol of the pole of that lowest one (a flat base
     before a rise ends where the rise starts; C1 c02, c11, c14: the engine took a late small swing). The pole is at least
     box.minPoleAtr ATR, and the move against it before is at most maxPriorMove poles (C1 c05, c09: a bounce inside a fall
     is no pole);
   - the box: every bar after the pole's top up to the breakout; its span X from box.minBoxBars to box.maxBoxBars, its low
     at most box.maxBoxDepth of the pole under the top, and sideways: the slope of its closes (least squares, over its
     span) at most box.maxBoxSlope of the pole either way (leaning further it is type B);
   - the breakout: a close above the box's top. In both profiles (box.closeTop 0, CP118) the top is the pole's top or
     the highest HIGH of the bars after it, whichever is higher. With box.closeTop 1 (built, OFF in both profiles; asked
     again in CP205) it is the highest CLOSE: the user reads the box at the candles' bodies, not their wicks (CP117, C4
     c04: "salah kotak", Opsi A);
   - with box.closeTop 1 only (OFF in both profiles): a breakout that falls back into its box does not start a new pole: the box goes on from its start (CP117, Opsi A,
     the user 2026-12-20: "kalau breakout gagal dan harga kembali ke kotak, pole tetap ... dan kotak tetap mulai dari
     ..."). On the swing high a box's breakout made, a continued box is proposed beside the new pole's: the same pole
     and the same start, its top the highest close of the whole box (the failed breakout's closes included), its low the
     lowest low since its start; it confirms only when every breakout of the box before its own fell back into it (a
     close to or below that breakout's level; back_in_box). The breakout that held keeps the reading of a new pole after
     it (C1 c02), and the new pole read on the peak of a breakout that fell back is refused (breakout_held). A close
     above the top while a box rule fails (a box too young) ends the box as before: the next top is the pole's end.
   - the continuation's own pole reader (CP185 to CP188; the user 2026-12-24 on gallery P5: "tiang disini kurang oke karna
     zig zag ... khusus untuk continuation kita build separte engine to detect pole specific for continuation", on T2
     "salah di awal tiangnya" with an arrow at the high of the move against the pole inside it, and on gallery T3 the
     pole that starts after that move right or fine on 15 of 19 pictures; CP188, the user 2026-12-24: "Tiang MERAH
     (tiang baru, mulai sesudah gerakan balik panjang terakhir) jadi tiang yang ditampilkan DAN jadi dasar semua aturan
     kotak continuation ... Tiang ABU-ABU (seluruh gerakan, tiang lama) tetap DISIMPAN di mesin secara internal"): the
     whole move is no pole when a long move against it stands inside it. The pole then starts after the last such move
     (poleCuts, read to its last start), when that pole is still at least box.cutMinAtr ATR; a pole cut smaller stays
     whole (T3 p10, p11: "tiang lama yang benar"). Every rule of the box (its checks, depth, length, slope, target) is
     measured on that pole; the whole move is kept in the candidate's data and stated in the fingerprint
     (pole_whole_bars, pole_whole_price, pole_whole_height), read by no rule and shown by no page. box.cut 0 reads the
     whole move as before. The floor box.cutMinAtr is the reader's own, from the answers to gallery T3 alone: the box's
     limits are derived from labels read with this pole, never the other way round (calibration.ts WAVE_POLE_CUT). */
/** the box reading's pole: its start, height and checks, and the whole move it was read from (whole: its start and price) */
export interface BoxPole { l0: { index: number; price: number }; P: number; whole: { index: number; price: number }; checks: ReturnType<typeof check>[] }
/** the starts the pole is read from, one after the other, when moves against it stand inside [at, top] (CP187, CP188):
    an episode against the pole is the bars from a close to the next close above it; it counts when it lasts at least
    cutShare of the pole's bars and at least cutBars bars, and its closes fall at least cutSize of the pole's height. The
    pole then starts at the lowest low of the LAST such episode, and the rule is read again on that shorter pole. Only
    bars up to the pole's top are read. */
export function poleCuts(v: View, at: number, top: number, k: { cut: number; cutShare: number; cutBars: number; cutSize: number; cutMinAtr?: number }): number[] {
  const out: number[] = [];
  if(k.cut !== 1 || !(k.cutShare > 0)) return out;
  for(let start = at; out.length < 50; ){
    const n = top - start, P = v.hi[top] - v.lo[start];
    let next = -1;
    for(let x = start; x < top; ){
      let e = x + 1, b = x;
      while(e <= top && v.cl[e] <= v.cl[x]){ if(v.cl[e] < v.cl[b]) b = e; e++ }
      if(e === x + 1){ x++; continue }
      const end = Math.min(e, top);
      let low = x; for(let y = x; y < Math.min(e, top + 1); y++) if(v.lo[y] < v.lo[low]) low = y;
      if(end - x >= Math.max(k.cutBars, k.cutShare * n) && v.cl[x] - v.cl[b] >= k.cutSize * P && low > start && top - low >= 2) next = low;
      x = end;
    }
    if(next < 0) break;
    out.push(start = next);
  }
  return out;
}
/** the whole move a short reading's pole belongs to (CP188 "tetap DISIMPAN di mesin secara internal untuk setiap pola";
    CP205 (3)): the start the box's reader finds for the same top when it lies before the pole's own start and beyond its
    price; else the pole is the whole move. No rule reads it */
function wholeOf(l0: { index: number; price: number }, box: BoxPole | { refused: string }): { wholeX: number; wholeP: number } {
  const w = 'refused' in box ? l0 : box.whole;
  return w.index < l0.index && w.price < l0.price ? { wholeX: w.index, wholeP: w.price } : { wholeX: l0.index, wholeP: l0.price };
}
export function boxPole(env: Env, v: View, h1: Pick<Pivot, 'index' | 'price'>): BoxPole | { refused: string } {
  const k = env.config.wave.box, stop = Math.max(0, h1.index - k.lookback);
  let from = stop;
  for(let x = h1.index - 1; x >= stop; x--) if(v.hi[x] > h1.price) { from = x + 1; break }
  if(h1.index - from < 2) return { refused: 'box: no move before the pole\'s top' };
  let lo = Infinity;
  for(let x = from; x < h1.index; x++) lo = Math.min(lo, v.lo[x]);
  const tol = k.eqTol * (h1.price - lo);
  let at = from;
  for(let x = from; x < h1.index; x++) if(v.lo[x] <= lo + tol) at = x;
  const read = (s: number) => {
    const P = h1.price - v.lo[s], a = num(env.atr[s]), poleBars = h1.index - s;
    return !(P > 0) || a === null || !(a > 0) ? null : { l0: { index: s, price: v.lo[s] }, P, whole: { index: at, price: v.lo[at] }, checks: [
      check('pole_atr', P / a, '>=', k.minPoleAtr),
      check('prior_move', priorMove(v, s, v.lo[s], poleBars, P, env.config.priorMoveBars), '<=', k.maxPriorMove),
      check('pole_bars', poleBars, '<=', k.maxPoleBars),
    ] };
  };
  /* the pole: from the last start poleCuts reads, when that pole is at least cutMinAtr ATR; else the whole move (T3
     p10 and p11, the user: "tiang lama yang benar"; CP188: "p10 dan p11 tetap tiang lama") */
  const cuts = poleCuts(v, at, h1.index, k), s = cuts.length ? cuts[cuts.length - 1] : at, a = num(env.atr[s]);
  return read(a !== null && a > 0 && (h1.price - v.lo[s]) / a >= k.cutMinAtr ? s : at) ?? { refused: 'box: no pole height or no ATR' };
}
/** the box's top over the bars before u (CP117): the pole's top (its high: the pole's end, not a bar of the box) or the
    highest CLOSE of the bars after it, whichever is higher; a wick inside the box is not its top. Read from the closes
    alone, the bar after almost every pole's top closed above that bar's close and broke the box after one or two bars
    (the labels of C3 and C4 with the limits opened: accepted boxes of 1 and 2 bars) */
const topOf = (v: View, a: number, pa: number, u: number) => { let t = pa; for(let x = a + 1; x < u; x++) t = Math.max(t, v.cl[x]); return t };
const highTop = (v: View, a: number, pa: number, u: number) => { let t = pa; for(let x = a + 1; x < u; x++) t = Math.max(t, v.hi[x]); return t };
/** the top as the candidate's profile reads it (data.ct, from wave.box.closeTop when it was proposed) */
const boxTop = (c: Cand, v: View, u: number) => (c.data.ct === 0 ? highTop : topOf)(v, c.pts[1].x, c.pts[1].p, u);
/** the box whose breakout made h1: of the earlier tops whose box broke out by h1 and passed the box rules at that
    breakout, the latest breakout, of those on one bar the earliest top (the longest box): the start of a continued box
    and the level a new pole on h1 needs to have held (CP117). The breakout is read as the life cycle reads it (a close above the box's top plus the buffer;
    the box expired past maxBoxBars or undone at the pole's start before it is no box); its gates are wave's own */
function brokenBox(env: Env, v: View, h1: Pivot) {
  const k = env.config.wave.box, s = h1.scale;
  /* every high pivot of h1's scale before it, the earliest first (the swing view keeps only the higher of two highs in a
     row, and the box that broke out may have started on the one it dropped: HEAL 2020, 3 June) */
  let best: { h0: Pivot; pole: BoxPole; b: number; Bb: number } | null = null;
  for(let i = Math.max(s, h1.index - k.maxBoxBars - 1); i < h1.index; i++){
    const h0 = highPivotAt(v.hi, i + s, s);
    if(!h0) continue;
    const pole = boxPole(env, v, h0);
    if('refused' in pole || pole.checks.some(x => !x.pass)) continue;
    let lo = Infinity, lx = -1;
    for(let x = h0.index + 1; x <= h1.index; x++){
      const top = topOf(v, h0.index, h0.price, x);
      if(x - 1 - h0.index > k.maxBoxBars || lo <= pole.l0.price) break;
      if(v.cl[x] > top + env.config.breakoutBufferAtr * (num(env.atr[x]) ?? 0)){
        if(lx < 0) break;
        const c = { pts: [{ x: pole.l0.index, p: pole.l0.price }, { x: h0.index, p: h0.price }], x4: lx, p4: lo, data: { P: pole.P, ct: 1 } } as unknown as Cand;
        /* the box still stands at h1: its pole not undone since (a low under its start), as the life cycle ends it */
        let under = false; for(let y = x; y <= h1.index && !under; y++) under = v.lo[y] <= pole.l0.price;
        if(!under && allPass(boxGates(env, c, v, x)) && (!best || x > best.b)) best = { h0, pole, b: x, Bb: top };
        break;
      }
      if(v.lo[x] < lo){ lo = v.lo[x]; lx = x }
    }
  }
  return best;
}
/** the zigzag in the box (CP120): the touches of its top and of its bottom over the bars after the pole's top and before
    u (a bar whose high, or low, comes within box.touchZone of the box's height of the line, "candle menyentuh";
    touches more than box.touchGap bars apart count apart; sideways.ts counts its own the same way with its own zone) */
function touches(env: Env, c: Cand, v: View, u: number) {
  const a = c.pts[1].x, top = boxTop(c, v, u), low = c.x4 >= 0 ? c.p4 : top, zone = env.config.wave.box.touchZone * (top - low), gap = env.config.wave.box.touchGap;
  let up = 0, down = 0, lu = -Infinity, ld = -Infinity;
  for(let x = a + 1; x < u; x++){
    if(v.hi[x] >= top - zone){ if(x - lu > gap) up++; lu = x }
    if(v.lo[x] <= low + zone){ if(x - ld > gap) down++; ld = x }
  }
  return { up, down };
}
/** the box as a double or triple top or bottom (CP124, the user 2026-12-20: "jarak antara titik zigzag atas bawahnya juga
    perlu dipertimbangkan. kita ambil saja logik penentuan double top double bottom, triple top, dan triple bottom. Dan
    kita aplikasikan logic tersebut untuk BOX konsolidasinya. Tinggal dicari polnya saja"). reversal.ts's rules and its
    derived limits (config.reversal), read on the swing points of the candidate's scale inside the box, known by u: two
    tops (the pole's top the first of them) or two bottoms at least minSeparation bars apart, the later one short of the
    earlier by at most maxLastShort of the height and past it by at most maxLastPast, the height (a top to the trough
    between, a bottom to the high between) at least minH ATR (the box's own, wave.box.minShapeHeightAtr, derived from
    the continuation answers: a reversal's 3 ATR refused 24 of the 68 boxes the user took), the first leg at least
    dtMinLegAB bars and the last dtMinLegBC; a third alike to them (extremumTol) and apart again makes a triple. The
    structure kept is the one with the most points, then the tallest: n 0 none, 2 a double, 3 a triple; h its height
    (ATR); side 1 the tops, -1 the bottoms (view); xs its points' bars, mids the bars between them (the trough or the
    high) */
interface Shape { n: number; h: number; side: number; xs: number[]; mids: number[] }
function boxShape(env: Env, c: Cand, v: View, u: number, minH: number): Shape {
  const r = env.config.reversal, sc = c.scale, a = c.pts[1].x, atr = num(env.atr[a]);
  if(atr === null || !(atr > 0)) return { n: 0, h: 0, side: 0, xs: [], mids: [] };
  const tops: { x: number; p: number }[] = [{ x: a, p: c.pts[1].p }], bots: { x: number; p: number }[] = [];
  for(let x = a + 1; x + sc <= u - 1; x++){
    const h = highPivotAt(v.hi, x + sc, sc); if(h) tops.push({ x, p: h.price });
    const l = lowPivotAt(v.lo, x + sc, sc); if(l) bots.push({ x, p: l.price });
  }
  /* one side: dir 1 the tops (a trough between), -1 the bottoms (a high between); in "depth" terms a top is high */
  let best: Shape = { n: 0, h: 0, side: 0, xs: [], mids: [] };
  const side = (pts: { x: number; p: number }[], dir: 1 | -1) => {
    for(let i = 0; i < pts.length; i++){
      let n = 1, first = pts[i], prev = pts[i], h = 0;
      const xs = [first.x], mids: number[] = [];
      for(let j = i + 1; j < pts.length; j++){
        const q = pts[j];
        if(q.x - prev.x < r.minSeparation) continue;
        let mid = dir === 1 ? Infinity : -Infinity, mx = prev.x;
        for(let x = prev.x + 1; x < q.x; x++){ const w = dir === 1 ? v.lo[x] : v.hi[x]; if(dir === 1 ? w < mid : w > mid){ mid = w; mx = x } }
        const ext = dir === 1 ? Math.max(first.p, q.p) : Math.min(first.p, q.p), M = dir * (ext - mid);
        if(!(M > 0) || M / atr < minH) continue;
        const short = dir * (first.p - q.p) / M, past = dir * (q.p - first.p) / M;
        if(short > r.maxLastShort || past > r.maxLastPast) continue;
        if(n >= 2 && Math.abs(prev.p - q.p) / M > r.extremumTol) continue;
        if(mx - prev.x < r.dtMinLegAB || q.x - mx < r.dtMinLegBC) continue;
        n++; prev = q; h = Math.max(h, M / atr); xs.push(q.x); mids.push(mx);
        if(n >= 3) break;
      }
      /* the structure kept: the most points, then the tallest */
      if(n >= 2 && (n > best.n || (n === best.n && h > best.h))) best = { n, h, side: dir, xs, mids };
    }
  };
  side(tops, 1); side(bots, -1);
  return best;
}
/** the box rules at bar u (a breakout's bar or the bar read), the box from the pole's top (pts[1]) to u - 1; the ones that
    read every bar are asked last (core.ts Rule) */
function boxGates(env: Env, c: Cand, v: View, u: number): Rule[] {
  const k = env.config.wave, l0 = c.pts[0], h1 = c.pts[1];
  const g: Rule[] = [
    check('box_bars', u - 1 - h1.x, '>=', k.box.minBoxBars),
    /* the box against the pole (C2: "X terlalu pendek" also on a 30-bar box after a 221-bar pole) */
    check('box_to_pole', (u - 1 - h1.x) / Math.max(1, h1.x - l0.x), '>=', k.box.minBoxPole),
    () => check('box_depth', (boxTop(c, v, u) - c.p4) / c.data.P, '<=', k.box.maxBoxDepth),
    () => check('box_sideways', Math.abs(boxSlope(c, v, u)), '<=', k.box.maxBoxSlope),
    () => check('bars_without_range', stillBars(v, l0.x, u) / (u - l0.x + 1), '<=', env.config.maxStillShare),
  ];
  /* the box as a double or triple (CP124): a limit of 0 reads nothing */
  if(k.box.minBoxShape > 0) g.push(() => check('box_double_or_triple', boxShape(env, c, v, u, k.box.minShapeHeightAtr).n, '>=', k.box.minBoxShape));
  /* the zigzag on both sides (CP120, CP122): the touches of the box's breakout line and of its far line; a limit of 0
     reads nothing */
  if(k.box.minTouchTop > 0 || k.box.minTouchBottom > 0){
    if(k.box.minTouchTop > 0) g.push(() => check('box_touches_top', touches(env, c, v, u).up, '>=', k.box.minTouchTop));
    if(k.box.minTouchBottom > 0) g.push(() => check('box_touches_bottom', touches(env, c, v, u).down, '>=', k.box.minTouchBottom));
  }
  /* a box that a close passed before u (a breakout that fell back, or a poke while a rule failed, which the box goes on
     from: goesOn): every such poke came back into the box. A poke starts when a close passes the box's top as it stood
     (plus the buffer) and ends when a close comes back to or below that level; the last one must have ended (its lowest
     close since, against its level, at or below 0): a poke that held is no box to go on from (the closes above it are
     its run). A box no close passed has no such rule */
  g.push(() => {
    let top = c.pts[1].p, on = false, B = NaN, m = Infinity;
    for(let x = c.pts[1].x + 1; x < u && c.data.ct !== 0; x++){
      if(!on && v.cl[x] > top + env.config.breakoutBufferAtr * (num(env.atr[x]) ?? 0)){ on = true; B = top; m = Infinity }
      else if(on){ m = Math.min(m, v.cl[x]); if(v.cl[x] <= B) on = false }
      top = Math.max(top, v.cl[x]);
    }
    return Number.isFinite(B) ? check('back_in_box', (m - B) / c.data.P, '<=', 0) : null;
  });
  /* a new pole on the peak of an earlier box's breakout: that breakout held (no close back to or below its level since) */
  if(c.data.hb !== undefined) g.push(() => { let mh = Infinity; for(let x = c.data.hb + 1; x < u; x++) mh = Math.min(mh, v.cl[x]); return check('breakout_held', (c.data.hB - mh) / c.data.P, '<', 0) });
  return g;
}
/** the slope of the box's closes (least squares) in poles over its span, + rising in the view. When the box's low comes
    in its second half the closes are read only up to that low: the climb from it to the breakout is the breakout's, and
    would flatten a correction that leans against the pole (type B) into a sideways box */
function boxSlope(c: Cand, v: View, u: number): number {
  const a = c.pts[1].x + 1, half = a + (u - a) / 2, end = c.x4 >= a && c.x4 < u && c.x4 >= half ? c.x4 + 1 : u, n = end - a;
  if(n < 3) return 0;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for(let x = a; x < end; x++){ const t = x - a; sx += t; sy += v.cl[x]; sxx += t * t; sxy += t * v.cl[x] }
  const m = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  return m * n / c.data.P;
}

/** the continued box on the swing high h1 a box's breakout made (CP117): the pole and the start of that box, a third
    point at h1 (the failed breakout's high; the life cycle starts after it), its low the lowest since the box's start */
function continued(env: Env, v: View, h1: Pivot, got: ReturnType<typeof brokenBox>): Draft[] {
  if(!got || got.b > h1.index) return [];
  const { h0, pole } = got;
  let lo = Infinity, lx = -1;
  for(let x = h0.index + 1; x <= h1.index; x++) if(v.lo[x] < lo){ lo = v.lo[x]; lx = x }
  const name = (i: number) => env.key(i) ?? String(i), type = v.d === 1 ? 'continuation_up' as const : 'continuation_down' as const;
  return [{ id: `${type}:${name(pole.l0.index)}:${name(h0.index)}:${name(h1.index)}`, type, anchorsKey: `box|${pole.l0.index}|${h0.index}|${h1.index}`,
    pts: [{ role: 'pole_start', x: pole.l0.index, p: pole.l0.price, kind: 'L', knownAt: h1.knownAt }, { role: 'pole_end', x: h0.index, p: h0.price, kind: 'H', knownAt: h1.knownAt },
      { role: 'failed_breakout', x: h1.index, p: h1.price, kind: 'H', knownAt: h1.knownAt }],
    runRole: 'correction_low', x4: lx, p4: lo,
    data: { P: pole.P, box: 1, ct: 1, cont: 1, b: got.b, atrRef: num(env.atr[pole.l0.index]) ?? 0, poleBars: h0.index - pole.l0.index, wholeX: pole.whole.index, wholeP: pole.whole.price }, staticChecks: pole.checks }];
}

/** the blade of main's reading at bar u (CP177 "kepala cangkul itu panjang enough, baru ke titik dia terdetek"; CP179
    "A: lama dan dalam"; CP182 "A: sembunyikan dulu"): from the pole's end to the price now, as one distance: the
    correction's bars over the pole's bars, and how far the last close is below the pole's end over the pole's height. A
    correction whose price has climbed back to the pole's end has a short blade again and leaves the list until the
    price pulls back (a long level one stays: its bars alone carry it). On the bar that breaks out there is no pullback
    left to measure, so the breakout is judged by the furthest the blade reached on the bars before it at which the
    correction could be shown: a correction that was long enough before names the continuation, one that never was
    does not (the flag family reads it). */
function reach(env: Env, c: Cand, v: View, u: number): number {
  const l0 = c.pts[0], h1 = c.pts[1], pb = h1.x - l0.x, P = c.data.P;
  const at = (x: number) => Math.hypot((x - 1 - h1.x) / pb, Math.max(0, (h1.p - v.cl[x]) / P));
  if(!(v.cl[u] > h1.p + env.config.breakoutBufferAtr * (num(env.atr[u]) ?? 0))) return at(u);
  /* only the bars at which the correction could be listed count (wave.minBars bars of correction): a dip on the first
     bars after the pole, which no bar ever showed, does not name a continuation at its breakout (re-check rc1 B1-4,
     ERRORS M1327: 12 of 202 confirmed short readings on 8 daily stocks had never been shown) */
  let best = 0; for(let x = h1.x + 1 + env.config.wave.minBars; x < u; x++) best = Math.max(best, at(x));
  return best;
}

/** whether the box reading shows, at bar u, the correction after the top a short reading stands on: the box this top
    proposed (its pole found and passed, carried in the short reading's data) is not over (wave.over) and its own rules
    pass at u (boxGates, on the same top and the same low). The box is judged by the rules it is shown by, at each bar:
    a correction the box takes for a while and then refuses goes back to the short reading */
function boxOf(env: Env, c: Cand, u: number): Cand | null {
  const k = env.config.wave.box, h1 = c.pts[1];
  if(c.data.boxP === undefined || c.x4 < 0 || u - 1 - h1.x > k.maxBoxBars || c.p4 <= c.data.boxLp) return null;
  /* the scale is the short reading's own (the same top, found at the same scale): the box's shape rule reads it
     (boxShape; without it the rule failed here whenever box.minBoxShape was on, and both readings showed; re-check rc1 A1-6) */
  const b = { pts: [{ x: c.data.boxL, p: c.data.boxLp }, h1], x4: c.x4, p4: c.p4, scale: c.scale, scales: c.scales,
    data: { P: c.data.boxP, ct: k.closeTop, ...(c.data.boxHb !== undefined ? { hb: c.data.boxHb, hB: c.data.boxHB } : {}) } } as unknown as Cand;
  return b;
}
function boxShows(env: Env, c: Cand, v: View, u: number): boolean {
  const b = boxOf(env, c, u);
  return b !== null && allPass(boxGates(env, b, v, u));
}

/** the rules of either reading at bar u (Detector.gates and passes) */
function rulesAt(env: Env, c: Cand, v: View, u: number): Rule[] {
  const k = env.config.wave, l0 = c.pts[0], h1 = c.pts[1];
  if(c.x4 < 0) return [check('correction', 0, '>=', 1)];
  if(c.data.box === 1) return boxGates(env, c, v, u);
  const g: Rule[] = [
    check('correction_bars', u - 1 - h1.x, '>=', k.minBars),
    /* the blade is long enough against its handle (CP177, CP179, CP182): see reach() */
    () => check('correction_reach', reach(env, c, v, u), '>=', k.minReach),
    check('correction_holds_above_the_pole_start', (l0.p - c.p4) / c.data.P, '<', 0),
    () => check('bars_without_range', stillBars(v, l0.x, u) / (u - l0.x + 1), '<=', env.config.maxStillShare),
  ];
  /* the hand-over between the two readings (CP129, CP175): a correction that has reached the box's minimum is the box
     reading's at every bar that reading shows it, and this reading's at every other bar: one of the two shows a
     correction that lives, whatever its shape (a correction leaning against the pole or deeper than the box's limit is
     no box, and was shown by neither after the box's minimum; ERRORS M1320) */
  if(c.data.ltf === 1 && u - 1 - h1.x >= k.box.minBoxBars) g.push(() => check('box_reading_shows_it', boxShows(env, c, v, u) ? 1 : 0, '<=', 0));
  return g;
}

/** main's reading (CP129: kept as it is): a pole of pole.ts, a correction of any shape above the pole's start, lasting
    wave.minBars to wave.maxBars, a close beyond the pole's end. With type A on (wave.box.on 1) it carries the mark
    lowerTimeframe when its correction is shorter than the box's minimum at the breakout, and from that minimum on it
    shows the correction only at the bars the box reading does not (gates, box_reading_shows_it; CP175) */
function shortReading(env: Env, v: View, sw: Pivot[], m: number, box = boxPole(env, v, sw[m - 1])): ReturnType<Detector['propose']> {
    const h1 = sw[m - 1], pole = findPole(env, v, sw, m - 1), l0 = pole.l0, anchors = [l0.index, h1.index];
    if('refused' in pole) return [{ refused: pole.refused, anchors }];
    let top = -Infinity;
    for(let x = l0.index; x < h1.index; x++) top = Math.max(top, v.hi[x]);
    const staticChecks = [...pole.checks, check('pole_top_is_extreme', (top - h1.price) / pole.P, '<=', 0)];
    const bad = staticChecks.find(x => !x.pass);
    if(bad) return [{ refused: bad.rule, anchors }];
    const name = (i: number) => env.key(i) ?? String(i), type = v.d === 1 ? 'continuation_up' as const : 'continuation_down' as const;
    return [{ id: `${type}:${name(l0.index)}:${name(h1.index)}`, type, anchorsKey: anchors.join('|'),
      pts: [{ role: 'pole_start', x: l0.index, p: l0.price, kind: 'L', knownAt: l0.knownAt }, { role: 'pole_end', x: h1.index, p: h1.price, kind: 'H', knownAt: h1.knownAt }],
      runRole: 'correction_low', data: { P: pole.P, poleBars: pole.poleBars, atrRef: pole.atrRef, eff: pole.eff, skips: pole.skips, prior: pole.prior, band: pole.band, ...wholeOf(l0, box) }, staticChecks } satisfies Draft];
}

export const wave: Detector = {
  family: 'wave', usesPole: true,
  /* the box may take over from the short reading on the breakout bar itself: the correction was shown, as the short one */
  shownFirst: c => c.data.ltf === 1,
  propose(env, v, sw, _t) {
    const m = sw.length;
    if(m < 2 || sw[m - 1].kind !== 'H') return [];
    if(env.config.wave.box.on === 1){
      /* the main timeframe's reading (type A, a box of at least minBoxBars) and, beside it, the reading of main for a
         correction shorter than that box: potentially a pattern of a lower timeframe (CP129, the user 2026-12-20:
         "Existing machine in terms of how it defines continuation up and down kalau pendek sbg (potentially lower TF).
         Sekaligus menambah atau mengupgrade mesin agar bisa mendetect pattern B di sebagai continunation main TF") */
      const h1 = sw[m - 1], pole = boxPole(env, v, h1), ct = env.config.wave.box.closeTop;
      const boxed = !('refused' in pole) && pole.checks.every(x => x.pass), br = boxed && ct === 1 ? brokenBox(env, v, h1) : null;
      /* the short reading carries the box this top proposes (its pole's start and height, and the breakout it stands
         on), to read at each bar whether the box reading shows the correction (boxShows, the hand-over in gates) */
      const taken = boxed ? { boxL: pole.l0.index, boxLp: pole.l0.price, boxP: pole.P, ...(br ? { boxHb: br.b, boxHB: br.Bb } : {}) } : {};
      const short = shortReading(env, v, sw, m, pole).map(d => 'refused' in d ? d : { ...d, id: d.id + ':ltf', data: { ...d.data, ltf: 1, ...taken } });
      if('refused' in pole) return [{ refused: pole.refused, anchors: [h1.index] }, ...(ct === 1 ? continued(env, v, h1, brokenBox(env, v, h1)) : []), ...short];
      const anchors = [pole.l0.index, h1.index], bad = pole.checks.find(x => !x.pass);
      if(bad) return [{ refused: 'box: ' + bad.rule, anchors }, ...(ct === 1 ? continued(env, v, h1, brokenBox(env, v, h1)) : []), ...short];
      const name = (i: number) => env.key(i) ?? String(i), type = v.d === 1 ? 'continuation_up' as const : 'continuation_down' as const;
      return [{ id: `${type}:${name(pole.l0.index)}:${name(h1.index)}`, type, anchorsKey: `box|${anchors.join('|')}`,
        pts: [{ role: 'pole_start', x: pole.l0.index, p: pole.l0.price, kind: 'L', knownAt: h1.knownAt }, { role: 'pole_end', x: h1.index, p: h1.price, kind: 'H', knownAt: h1.knownAt }],
        runRole: 'correction_low', data: { P: pole.P, box: 1, ct, atrRef: num(env.atr[pole.l0.index]) ?? 0, poleBars: h1.index - pole.l0.index, wholeX: pole.whole.index, wholeP: pole.whole.price, ...(br ? { hb: br.b, hB: br.Bb } : {}) }, staticChecks: pole.checks } satisfies Draft, ...continued(env, v, h1, br), ...short];
    }
    return shortReading(env, v, sw, m);
  },
  line: (c, x, v) => c.data.box === 1 ? boxTop(c, v, x) : c.pts[1].p,
  /* while the box reading shows the pause, the pause is the box's: a close above the pole's end that has not passed the
     box's own line (its highest high) is no breakout, and the short reading is not ended by it (it stays, hidden by its
     check box_reading_shows_it) and takes the pause back when the box lets go. Before, that close ended the short
     reading ("breakout while a rule fails"), and when the box later refused the pause nobody showed it or named its
     breakout (re-check rc1 A1-3, ERRORS M1329: 293 tops in Strict; the user 2026-12-25: "Bangun perbaikannya").
     A close beyond the box's line is the box's breakout: the short reading is judged then as before */
  holds(env, c, v, u) {
    if(c.data.ltf !== 1 || u - 1 - c.pts[1].x < env.config.wave.box.minBoxBars) return false;
    const b = boxOf(env, c, u);
    if(b === null || !allPass(boxGates(env, b, v, u))) return false;
    return !(v.cl[u] > boxTop(b, v, u) + env.config.breakoutBufferAtr * (num(env.atr[u]) ?? 0));
  },
  gates: (env, c, v, u) => stated(rulesAt(env, c, v, u)),
  passes: (env, c, v, u) => allPass(rulesAt(env, c, v, u)),
  over(env, c, _v, u) {
    const k = env.config.wave, l0 = c.pts[0], h1 = c.pts[1];
    if(c.data.box === 1){
      if(u - 1 - h1.x > k.box.maxBoxBars) return { how: 'expired', reason: 'correction too long' };
      if(c.x4 >= 0 && c.p4 <= l0.p) return { how: 'failed', reason: 'the pole is undone' };
      return null;
    }
    /* how long the pause may run. The user 2026-12-24 (CP173): "bisa berjalan mendatar selama tidak menembus titik
       terendah atau tertinggi dari polnya": no length ends it by itself. With the box reading on, the short reading is
       the one that shows a pause the box refuses (a leaning or deep one, CP175), so it runs as long as a box may
       (box.maxBoxBars), not wave.maxBars: a leaning pause of more than wave.maxBars bars was shown by neither (ERRORS
       M1326, BBRI 1h October to November 2026). With the box reading off, wave.maxBars as before */
    if(u - 1 - h1.x > (k.box.on === 1 ? Math.max(k.maxBars, k.box.maxBoxBars) : k.maxBars)) return { how: 'expired', reason: 'correction too long' };
    /* with type A on, a correction that reaches the box's minimum is the box reading's while that reading shows it: a
       rule of gates (box_reading_shows_it), not an end, so that this reading shows the correction the box refuses */
    if(c.x4 >= 0 && c.p4 <= l0.p) return { how: 'failed', reason: 'the pole is undone' };
    return null;
  },
  /* the short reading under type A: potentially a pattern of a lower timeframe (CP129), as sideways.ts marks its short
     boxes: a correction shorter than the box's minimum, at its breakout or, while it waits, now (CP205 (2)): the bars the
     box rules count (gates: u - 1 less the pole's end). One that runs on to that minimum or past it without being a box
     (CP175) is the main timeframe's and loses the mark there */
  lowerTimeframe: (env, c, ref) => c.data.ltf === 1 && ref - 1 - c.pts[1].x < env.config.wave.box.minBoxBars,
  measure: c => ({ M: c.data.P, I: c.x4 >= 0 ? c.p4 : c.pts[0].p, pole: true }),
  lines(c, end, level) {
    const l0 = c.pts[0], h1 = c.pts[1];
    if(c.data.box === 1){
      /* the box: its top and its low, from the pole's top. The top is the breakout level the pattern reports: frozen at
         the breakout, and before it the box's top now (boxTop, a high inside the box above the pole's end included), so
         that the line drawn is the level a close must pass (re-check rc1 B4-1, ERRORS M1328: it was the pole's end) */
      const top = Number.isFinite(c.B) ? c.B : level !== undefined && Number.isFinite(level) ? level : h1.p, low = c.x4 >= 0 ? c.p4 : h1.p;
      return [{ role: 'pole', a: [l0.x, l0.p], b: [h1.x, h1.p] }, { role: 'neckline', a: [h1.x, top], b: [end, top] }, { role: 'box_low', a: [h1.x, low], b: [end, low] }];
    }
    return [{ role: 'pole', a: [l0.x, l0.p], b: [h1.x, h1.p] }, { role: 'neckline', a: [h1.x, h1.p], b: [end, h1.p] }];
  },
  fingerprint(_env, c, v, f, ref) {
    const l0 = c.pts[0], h1 = c.pts[1], confirmed = c.confirmedAt !== null, last = confirmed ? ref - 1 : ref;
    /* kept internally by both readings (CP205 (3), the user 2026-12-25: "Catatan internal dilengkapi untuk semua pola
       continuation; tidak ada yang berubah di halaman"): no rule reads them, no page shows them.
       The whole move the pole was read from (CP188): its bars to the pole's end (its start is that many bars before the
       pole_end anchor), the price it starts at and its height; equal to the pole's own when the pole is the whole move */
    const whole = { pole_whole_bars: h1.x - (c.data.wholeX ?? l0.x), pole_whole_price: c.d * (c.data.wholeP ?? l0.p), pole_whole_height: h1.p - (c.data.wholeP ?? l0.p) };
    /* inside the pause (CP180, CP183): how far the last close is below the pole's end, in pole heights, and how often a
       correction shown at that distance went on in the training sets, each reading by its own counts (config wave.chance:
       another pole, another line to pass); null once the pattern has broken out or ended */
    const chance = (share: readonly number[]) => {
      if(confirmed || c.outcomeAt !== null) return { price_below_pole_end: null, chance_goes_on: null };
      const now = Math.max(0, (h1.p - v.cl[last]) / c.data.P);
      return { price_below_pole_end: now, chance_goes_on: share.length ? share[Math.min(share.length - 1, Math.floor(now / _env.config.wave.chance.step))] : null };
    };
    if(c.data.box === 1) return {
      pole_bars: h1.x - l0.x, pole_atr: c.data.atrRef > 0 ? c.data.P / c.data.atrRef : null,
      ...whole, ...chance(_env.config.wave.chance.box),
      box_bars: last - h1.x, box_to_pole: (last - h1.x) / Math.max(1, h1.x - l0.x),
      box_depth: c.x4 >= 0 ? (boxTop(c, v, last + 1) - c.p4) / c.data.P : null, box_slope: boxSlope(c, v, last + 1),
      box_low_position: c.x4 >= 0 && last > h1.x ? (c.x4 - h1.x) / (last - h1.x) : null,
      prior_move: priorMove(v, l0.x, l0.p, h1.x - l0.x, c.data.P, _env.config.priorMoveBars),
      /* 1: a continued box (the box went on after a breakout that fell back into it, CP117) */
      box_continued: c.data.cont === 1 ? 1 : 0,
      /* the zigzag (CP120): the touches of the box's top, of its bottom, and the more touched */
      ...(() => { const t = touches(_env, c, v, last + 1); return { box_touches_top: t.up, box_touches_bottom: t.down, box_touches: Math.max(t.up, t.down) } })(),
      /* the box as a double (2) or triple (3) top or bottom by reversal.ts's rules, 0 none (CP124) */
      /* and its points, for a chart (galleries; CP124): the side (1 the breakout line's, -1 the far line's), the bars of
         the alike points and of the troughs or highs between them, null where there is none */
      ...(() => { const b = boxShape(_env, c, v, last + 1, 0); return { box_shape: b.n, box_shape_height: b.h, box_shape_side: b.side,
        box_shape_x1: b.xs[0] ?? null, box_shape_x2: b.xs[1] ?? null, box_shape_x3: b.xs[2] ?? null, box_shape_m1: b.mids[0] ?? null, box_shape_m2: b.mids[1] ?? null } })(),
    };
    let path = 0; for(let x = h1.x + 1; x <= last; x++) path += Math.abs(v.cl[x] - v.cl[x - 1]);
    return {
      ...poleFingerprint(c, v, f, ref, l0, h1, c.x4 >= 0 ? c.p4 : null),
      /* the correction: its length, where its low stands in it (0 at once, 1 at the end), and how straight it ran */
      correction_bars: last - h1.x, correction_low_position: c.x4 >= 0 && last > h1.x ? (c.x4 - h1.x) / (last - h1.x) : null,
      correction_efficiency: path > 0 ? Math.abs(v.cl[last] - v.cl[h1.x]) / path : null,
      ...whole, ...chance(_env.config.wave.chance.share),
    };
  },
  /* type A: one pattern per breakout: the boxes that break out on one bar are one structure, read from the earliest top
     (the longest box; C1 c03 and c07: later highs inside one box proposed poles of their own, and a smaller box nested
     in it broke out on the same bar); a box that broke out and the next one are two (C1 c02: a pause in the rise, then
     the box); before a breakout, one per pole's start */
  /* the short reading under type A (ltf) joins type A's group on its breakout bar, after it: one pattern per breakout,
     the main timeframe's first (CP129) */
  /* before a breakout the boxes of one whole move are one structure, read from the earliest top that still lives (the
     longest box): the pole reader (CP188) may start each top's pole elsewhere inside that move, and one move then showed
     several open boxes with targets of their own (re-check rc1 A2-1, ERRORS M1329: 6 of 81 moves on 100 daily stocks, 0
     before the reader). The whole move's start is the pole's start when the pole is not cut */
  group: c => c.data.box === 1 || (c.data.ltf === 1 && c.confirmedAt !== null) ? (c.confirmedAt !== null ? `bc${c.confirmedAt}` : `bo${c.data.wholeX ?? c.pts[0].x}`) : String(c.pts[1].x),
  /* one signal a top for the main timeframe (re-check rc1 A1-4, ERRORS M1329: the short reading confirmed, and later the
     box of the same top on its own higher line, 69 tops in Strict): of the readings of one top the earliest breakout is
     the pattern, the others name it. A short reading marked potentially of a lower timeframe is that timeframe's own
     and stays beside the main timeframe's box (CP129) */
  /* a short reading that ended without a breakout is one of its top's readings whichever is shown, the box or the short one that
     broke out: it stood beside the latter as a second pattern (check round 2026-12-26, E2-3) */
  same: (c, env) => {
    const at = `${c.pts[1].x}${c.pts.length > 2 ? ':' + c.pts[2].x : ''}`;   // a continued box (CP117) is the box after a failed breakout: its own signal
    if(c.data.ltf !== 1) return at;
    if(c.confirmedAt === null) return c.outcomeAt === null ? at : [at, 'l' + at];
    return c.confirmedAt - 1 - c.pts[1].x < env.config.wave.box.minBoxBars ? 'l' + at : at;
  },
  order: c => c.data.box === 1 ? [0, c.pts[1].x, c.pts.length > 2 ? c.pts[2].x : 0] : c.data.ltf === 1 ? [1, c.firstSeen, -c.pts[0].x] : [c.firstSeen, -c.pts[0].x],
};
