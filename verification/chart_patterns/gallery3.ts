/* EXEC-CHART-PATTERNS: two galleries for the user after gallery R2b (2026-12-15; CP22 "kita jalankan opsi A untuk
   detect screenshot A dan B saya tadi", CP23 "Betul, ini menambah RBR/ DBD - bisa siapkan lagi galerinya if needed").
   Training set of the dataset named by CP_DATASET, pictures cut at the breakout bar, no ticker, date or price.

   --kind cup: 24 cups (and inverted cups) of the loose profile's candidates file: 4 classes of the handle's length
     against the cup (up to 5%, to 12%, to 25%, more) x 3 classes of its depth against the cup's depth (up to 0.20, to
     0.35, more) x 2. The key also holds where the handle's low lies in the handle (the user's sketch A, a small bowl:
     the low in the middle; sketch B, a drift down from the right rim: the low at the end). Answers "C1 c01=Y ..."
     (Y cup and handle, B only a break of resistance, N neither, R unsure).
   --kind touch: 24 continuation bases (Rally-Base-Rally, Drop-Base-Drop) from a scan made here with a wider net than
     the rule (bases up to 80 bars and 6 legs), whose base touches one level two or three times: side (the breakout
     side, the far side) x touches (2, 3 or more) x length (within today's rule, longer) x 3. A touch = a bar that is
     the extreme of two bars either side, within half an ATR (at the leg's start) of the base's extreme, at least 5 bars
     from the touch before. Answers "T1 t01=Y ..." (Y a base, N not, L too long, R unsure).
   --kind bowl (the user 2026-12-15: "Cup dan nama triangle"): 24 cups of every name from the loose profile's
     candidates file, to judge the BOWL alone (round 2: the verifiers refused most cups for a W, an M or a spike where
     a round bowl should be): 4 classes of how well a parabola fits the closes between the lips (R2 up to 0.4, to 0.6,
     to 0.8, more) x 3 classes of the largest swing inside the bowl against its depth (up to 0.25, to 0.45, more) x 2.
     Answers "M1 m01=Y ..." (Y a bowl, N not a bowl, R unsure).
   --kind cup2 (the user 2026-12-15: "Galeri cup lagi", CP25): 24 cups from the loose profile's candidates, 4 of each of
     six groups: the cups the fill floor 0.6 -> 0.5 added to the strict profile; V-like bowls (fill up to 0.53, round);
     and cups the strict profile refuses for ONE limit only: depth under 5 ATR, lips more than 0.15 of the depth apart,
     a handle deeper than half the cup, an advance before the left lip under 0.5 depths. Answers "C2 k01=Y ...".
   --kind cup3 (the user 2026-12-15, CP27: "Ideally yang seperti INTP harus muncul. Jadi go with 1"): cups of the loose
     profile, training set of the dataset in CP_DATASET, that the strict profile refuses for ONE of three limits only:
     depth under 5 ATR, fill under 0.5, handle longer than half the cup; 4 of each. Answers "C3D d01=Y ..." on the
     daily set and "C3H h01=Y ..." on the 1-hour set.
   --kind bbpole (the user 2026-12-15, CP28 and CP29: "Bollinger ... tools tambahan untuk mendeteksi potensial yang
     mungkin saat ini terlewat"; "Ukur dan galeri dulu"): moves that close outside the Bollinger band (20, 2). A band
     run = closes outside one band, each at most 2 bars after the one before, at least 2 of them; its move = from the
     lowest low of the 10 bars before the first such close to the highest high up to the bar after the last (mirrored
     for the lower band). Counted against the poles the engine reports (scanPoles, strict and loose profile; "found" =
     a pole of that side covers at least half of the move's bars) and 18 of the moves the strict profile misses are
     drawn, 3 thirds of size x 2 sides x 3, with the bands. Training set. Answers "B1 b01=Y ...".
   --kind bandadd (the user 2026-12-15, CP30: "Ya bangun dulu saja, baru nanti kasih galeri lagi"): what the band pole
     finder (pole.ts bandPole) adds: confirmed patterns of the strict profile's candidates file whose pole came from
     the band (fingerprint pole_from_band or leg_from_band = 1), 4 groups (tight flag; flag and pennant; base;
     continuation) x 2 sides x 3, drawn with the bands. Answers "B2 a01=Y ..." (Y pole and pattern, T the pole is no
     pole, P the pole is one but the pattern is not, R unsure).
   --kind tfpause (the user 2026-12-16, CP31: "Galeri tight flag dulu"): tight flags of the strict profile's candidates
     file by the length of the pause (bars from the pole's end to the breakout bar): 4 classes (3-4, 5-6, 7-10, 11 or
     more) x pole source (the swings, the band finder) x 3, sides mixed. Answers "F1 f01=Y ..." (Y a clear flag, K not
     clear but may be, N no flag, R unsure).
   --kind rectmiss (CP24's last item: "rectangles the scouts marked and the engine misses"): the round-2 scouts'
     rectangle marks (out/round2/judged.json, unverified marks of a model) against the strict profile's candidates file
     as it is now: a mark is `rectangle` when a confirmed rectangle of either side breaks out inside it (to 5 bars past
     its end), `other name` when a confirmed pattern of another type does (the mark's side), else `none`. The `none`
     marks are drawn: the marked bars between two black lines at their highest high and lowest low, 8 bars after.
     Answers "K1 r01=Y ..." (Y a rectangle, L another pattern, N no pattern, R unsure).
   --kind longbase (the user 2026-12-16, CP34 "1": the four misses of gallery K1; r16, a Drop-Base-Rally, ended as "base
     too long" at the cap of 30 bars): bases the strict profile confirms only when the cap of a base's length is 46 bars
     and 3.5 legs (today 30 bars and 2.5 legs; a continuation base that touches a level already has 46), scanned here
     (base family only): 6 of each of the four names. Answers "L1 l01=Y ..." (Y a base pattern, P too long, N no
     pattern, R unsure).
   --kind sideways (the user 2026-12-16, CP35: "Rancang sideway channel"; reports/pattern_standards.md section 7): a
     DRAFT of the sideways channel and its break, made here, not in the engine. A bar t breaks a channel when its close
     is above the highest high (or under the lowest low) of the N bars before it, for the longest N from 60 down to 15
     (3 weeks, the floor under which a range is a flag) whose bars are sideways: Choppiness Index over the N bars at
     least 61.8 (the stated standard) and the net move of the closes at most 0.35 of the box's height. One break per
     box (the next is searched from 5 bars on). Counted against the strict profile's confirmed patterns of the same
     side within 3 bars of the break ("named" = the engine already reports something there). 24 drawn: 3 classes of
     length (15-24, 25-39, 40-60) x 2 sides x 4, half of each cell where the engine reports nothing when there are
     enough. Second draft (W2, after the user's answers to W1): each line of the box is also touched at least
     twice. Answers "W2 w01=Y ..." (Y a sideways channel and its break, K the channel yes but its box is wrong, N no
     sideways channel, R unsure); the first draft's key is out/gallery3/key-sideways-w1.json.
   --kind rbdlong (the user 2026-12-16, CP37 "Opsi C"; gallery L1 accepted 2 of 6 Rally-Base-Drops with a long base): the
     confirmed Rally-Base-Drops of the strict profile, training set: 16 with a long base (over 30 bars or 2.5 legs; those
     of L1 left out) and 8 within the old caps, to tell a problem of the length from one of the name. Answers
     "D1 d01=Y ..." (Y worth reporting, P the base is too long, N no pattern, R unsure).
   --kind pstart2 (CP37; L1 l22 and S1's choice C: the pole or leg should start at the start of the whole rally): 24
     confirmed patterns with a pole or a leg (12 of the base family, 12 flags, tight flags and waves; half with the far
     start up to 20 bars back, half further), each drawn with the start A (the engine's), B (the furthest lower low within
     60 bars back, no high at the pole's end between, from which the move still has the pole's least efficiency) and C
     (the lowest low within 60 bars back, no such high between). Answers "S2 s01=B ..." (A, B, C, X = none).
   --kind faradd (the user 2026-12-16, CP39 "B"): the patterns the pole's far start added (config poleStartFar, gallery
     S2): confirmed first-of-group patterns of the pole families, strict profile, training set, with no confirmed pattern
     of their type on the same pole end with the far start off. 6 each of flags and pennants, tight flags, continuation
     waves and bases. Answers "N1 n01=Y ..." (Y pole and pattern fine, T the pole's start is wrong, P the pole yes, the
     pattern no, R unsure).
   --kind pstart (the user 2026-12-15: "Lanjut titik awal tiang"): where a pole starts. The six poles the user marked
     "tiang ada, titik awal salah" in the pole gallery (found again by date) and six more short poles (up to 9 bars) of
     the loose profile, each drawn up to three times with a different start: A the engine's; B the lowest low of the
     10 bars before it; C the lowest low of the 35 bars before it (both only back to a high at the pole's end). Answers "S1 s01=B ..."
     (A, B, C, or X none of them, with a note).
   Every picture has a note box (the user 2026-12-15: "untuk next HTML maybe kasih box agar saya bisa comment di pict
   nya"); the notes follow the answers in the copied text, one line a picture. The key goes to out/gallery3/key-<kind>.json.

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/gallery3.ts --kind cup|touch --out <file.html> [--seed 5] */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns, scanPoles } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { rng } from './items.ts';
import { renderSvg } from './render.ts';
import { DATA_DIR, load, setOf, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const opt = (name: string, d = '') => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const target = opt('--out'), seed = Number(opt('--seed', '5')), kind = opt('--kind');
if(!target || !['cup', 'touch', 'bowl', 'cup2', 'cup3', 'pstart', 'bbpole', 'bandadd', 'tfpause', 'rectmiss', 'longbase', 'sideways', 'rbdlong', 'pstart2', 'faradd'].includes(kind)) throw new Error('gallery3: --kind cup|touch|bowl|cup2|cup3|pstart|bbpole|bandadd|tfpause --out <file.html>');
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const stocks = new Map<string, Stock>(), stock = (t: string) => { if(!stocks.has(t)) stocks.set(t, load(t)); return stocks.get(t)! };
const r = rng(seed), picked: any[] = [], cells: any[][] = [];
let poolSize = 0;

if(kind === 'cup'){
  const doc = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-flag-v0-loose-uncalibrated-train.json`), 'utf8'));
  const pool = doc.patterns.filter((p: any) => p.type.includes('cup') && p.times.confirmed !== null && !p.duplicateOf);
  poolSize = pool.length;
  const wC = (x: number) => x <= 0.05 ? 0 : x <= 0.12 ? 1 : x <= 0.25 ? 2 : 3, dC = (x: number) => x <= 0.2 ? 0 : x <= 0.35 ? 1 : 2;
  for(const p of pool){ const f = p.fingerprint, a = p.anchors; p.k = { handle_bars: f.handle_bars, cup_bars: f.cup_bars, handle_to_cup_bars: f.handle_to_cup_bars, handle_depth: f.handle_depth,
    handle_low_position: f.handle_bars > 0 ? (a[3].index - a[2].index) / f.handle_bars : null, cup_fill: f.cup_fill, lips_diff: f.lips_diff, width_class: wC(f.handle_to_cup_bars), depth_class: dC(f.handle_depth) } }
  for(let a = 0; a < 4; a++) for(let b = 0; b < 3; b++) cells.push(pool.filter((p: any) => p.k.width_class === a && p.k.depth_class === b));
  for(const cell of cells) for(let n = 0; n < 2 && cell.length; n++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]);
} else if(kind === 'pstart'){
  const doc = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-flag-v0-loose-uncalibrated-train.json`), 'utf8'));
  const starts = (st: Stock, d: number, s0: number, e: number) => {
    const hi = (x: number) => d === 1 ? st.H[x] : -st.L[x], lo = (x: number) => d === 1 ? st.L[x] : -st.H[x], top = hi(e);
    let best = lo(s0), bx = s0, B = s0;
    for(let x = s0 - 1; x >= Math.max(0, s0 - 35); x--){
      if(hi(x) >= top) break;
      if(lo(x) < best){ best = lo(x); bx = x }
      if(s0 - x === 10) B = bx;
    }
    if(s0 - bx <= 10) B = bx;
    return { A: s0, B, C: bx, px: (x: number) => d === 1 ? st.L[x] : st.H[x], end: d === 1 ? st.H[e] : st.L[e] };
  };
  const mk = (ticker: string, d: number, s0: number, e: number, src: string) => { const st = stock(ticker), c = starts(st, d, s0, e); return { ticker, type: d === 1 ? 'pole_up' : 'pole_down', id: `pole:${st.T[s0]}:${st.T[e]}`, dir: d, e, c,
    k: { source: src, pole_bars: e - s0, B_back: s0 - c.B, C_back: s0 - c.C, B_gain: Math.abs(c.px(c.B) - c.px(s0)) / Math.abs(c.end - c.px(s0)), C_gain: Math.abs(c.px(c.C) - c.px(s0)) / Math.abs(c.end - c.px(s0)) } } };
  /* the six "S" poles of the pole gallery, by date (its key holds indices of the pilot's data) */
  const old = JSON.parse(fs.readFileSync(path.join(OUT, 'pole_gallery', 'key.json'), 'utf8')).items, PILOT = path.join(HERE, 'data');
  for(const id of ['p02', 'p05', 'p11', 'p15', 'p24', 'p27']){
    const it = old.find((x: any) => x.id === id), rows = JSON.parse(fs.readFileSync(path.join(PILOT, `${it.ticker}.json`), 'utf8')).rows;
    if(!manifest.tickers.some((t: any) => t.ticker === it.ticker)) { console.error(`pstart: ${id} not in this dataset`); continue }
    const st = stock(it.ticker), a = st.T.indexOf(rows[it.pole_start][0]), b = st.T.indexOf(rows[it.pole_end][0]);
    if(a < 0 || b < 0) { console.error(`pstart: ${id} dates not found`); continue }
    picked.push(mk(it.ticker, it.dir, a, b, id));
  }
  const seen = new Set<string>(), pool: any[] = [];
  for(const p of doc.patterns) if(p.type.includes('tight')){
    const a = p.anchors[0].index, b = p.anchors[1].index, k = `${p.ticker}|${a}|${b}`; if(seen.has(k) || b - a > 9) continue; seen.add(k);
    const q = mk(p.ticker, p.dir, a, b, 'sample'); if(q.c.C !== a) pool.push(q);
  }
  poolSize = pool.length;
  for(let n = 0; n < 6 && pool.length; n++) picked.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
} else if(kind === 'rbdlong'){
  const doc = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-flag-v0-uncalibrated-train.json`), 'utf8'));
  const shown = new Set<string>(JSON.parse(fs.readFileSync(path.join(OUT, 'gallery3', 'key-longbase.json'), 'utf8')).items.map((x: any) => `${x.ticker}|${x.patternId}`));
  const pool = doc.patterns.filter((p: any) => p.type === 'rally_base_drop' && p.times.confirmed !== null && !p.duplicateOf && !shown.has(`${p.ticker}|${p.id}`))
    .map((p: any) => { const f = p.fingerprint, ratio = f.base_bars / f.leg_bars; return { ...p, k: { long: f.base_bars > 30 || ratio > 2.5 ? 1 : 0, base_bars: f.base_bars, leg_bars: f.leg_bars, base_to_leg: ratio, leg_atr: f.leg_atr, base_depth: f.base_depth ?? null, band: f.leg_from_band ?? null, stage: p.stage } } });
  poolSize = pool.length; console.error(JSON.stringify({ rally_base_drop: pool.length, long: pool.filter((p: any) => p.k.long).length }));
  for(const [lg, n] of [[1, 16], [0, 8]]){ const cell = pool.filter((p: any) => p.k.long === lg); for(let i = 0; i < n && cell.length; i++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]) }
} else if(kind === 'pstart2'){
  const doc = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-flag-v0-uncalibrated-train.json`), 'utf8')), BACK = 60, minEff = FLAG_V0.minPoleEff;
  const seen = new Set<string>(), pool: any[] = [];
  for(const p of doc.patterns){
    if(p.times.confirmed === null || p.duplicateOf) continue;
    const a0 = p.anchors.find((x: any) => x.role === 'pole_start' || x.role === 'leg_start'), a1 = p.anchors.find((x: any) => x.role === 'pole_end' || x.role === 'leg_end');
    if(!a0 || !a1 || a1.index <= a0.index) continue;
    const st = stock(p.ticker), d = a1.price > a0.price ? 1 : -1, s0 = a0.index, e = a1.index, k = `${p.ticker}|${d}|${e}`; if(seen.has(k)) continue; seen.add(k);
    const hi = (x: number) => d === 1 ? st.H[x] : -st.L[x], lo = (x: number) => d === 1 ? st.L[x] : -st.H[x], top = hi(e), px = (x: number) => d === 1 ? st.L[x] : st.H[x], end = d === 1 ? st.H[e] : st.L[e];
    const eff = (x: number) => { let path = 0; for(let i = x + 1; i <= e; i++) path += Math.abs(st.C[i] - st.C[i - 1]); return path > 0 ? Math.abs(st.C[e] - st.C[x]) / path : 0 };
    let best = lo(s0), C = s0, B = s0;
    for(let x = s0 - 1; x >= Math.max(0, s0 - BACK); x--){ if(hi(x) >= top) break; if(lo(x) < best){ best = lo(x); C = x; if(eff(x) >= minEff) B = x } }
    if(C === s0) continue;
    const gain = (x: number) => Math.abs(px(x) - px(s0)) / Math.abs(end - px(s0));
    /* the deepest pullback between the far start and the engine's start, as a share of the whole move */
    let run = lo(C), pull = 0; for(let x = C; x <= s0; x++){ run = Math.max(run, hi(x)); pull = Math.max(pull, run - lo(x)) }
    pool.push({ ticker: p.ticker, type: d === 1 ? 'pole_up' : 'pole_down', id: `pole:${st.T[s0]}:${st.T[e]}`, dir: d, e, c: { A: s0, B, C, px, end },
      k: { source: p.type, family: /base/.test(p.type) ? 'base' : 'pole', pole_bars: e - s0, B_back: s0 - B, C_back: s0 - C, B_gain: gain(B), C_gain: gain(C), A_eff: eff(s0), B_eff: eff(B), C_eff: eff(C), C_pullback: pull / (top - lo(C)) } });
  }
  poolSize = pool.length; console.error(JSON.stringify({ poles_with_a_far_start: pool.length, base: pool.filter(p => p.k.family === 'base').length, far: pool.filter(p => p.k.C_back > 20).length, B_differs: pool.filter(p => p.c.B !== p.c.C).length }));
  for(const fam of ['base', 'pole']) for(const far of [0, 1]){ const cell = pool.filter(p => p.k.family === fam && (p.k.C_back > 20 ? 1 : 0) === far); for(let i = 0; i < 6 && cell.length; i++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]) }
} else if(kind === 'faradd'){
  const on = { ...FLAG_V0, families: ['flag', 'tight_flag', 'base', 'wave'] }, off = { ...on, poleStartFar: false }, pool: any[] = [];
  const fam = (t: string) => /tight/.test(t) ? 'tight' : /flag|pennant/.test(t) ? 'flag' : /continuation/.test(t) ? 'wave' : 'base';
  for(const { ticker } of manifest.tickers){
    const st = stock(ticker), tr = (c: any) => (scanPatterns(st, c).patterns as any[]).filter(p => p.times.confirmed !== null && !p.duplicateOf && setOf(p, st.T, manifest.split.test_from, c.maxOutcomeBars).set === 'train');   // the final-test set stays locked
    const had = new Set(tr(off).map(p => `${p.type}|${p.anchors[1].index}`));
    for(const p of tr(on)) if(!had.has(`${p.type}|${p.anchors[1].index}`)){ const f = p.fingerprint; pool.push({ ...p, ticker, k: { family: fam(p.type), pole_bars: p.anchors[1].index - p.anchors[0].index, pole_atr: f.pole_atr ?? f.leg_atr ?? null, pole_efficiency: f.pole_efficiency ?? f.leg_efficiency ?? null, stage: p.stage } }) }
  }
  poolSize = pool.length; const tally: Record<string, number> = {}; for(const p of pool) tally[p.k.family] = (tally[p.k.family] ?? 0) + 1; console.error(JSON.stringify({ added_by_far_start: pool.length, by_family: tally }));
  for(const f of ['flag', 'tight', 'wave', 'base']){ const cell = pool.filter(p => p.k.family === f); for(let n = 0; n < 6 && cell.length; n++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]) }
} else if(kind === 'bbpole'){
  const moves: any[] = [], tally = { runs: 0, v0: 0, loose_only: 0, missed: 0 };
  for(const { ticker } of manifest.tickers){
    const st = stock(ticker), n = st.C.length, up: (number | null)[] = new Array(n).fill(null), dn: (number | null)[] = new Array(n).fill(null), atr: number[] = new Array(n).fill(NaN);
    let sum = 0, sq = 0, tr = 0;
    for(let i = 0; i < n; i++){
      sum += st.C[i]; sq += st.C[i] ** 2; if(i >= 20){ sum -= st.C[i - 20]; sq -= st.C[i - 20] ** 2 }
      if(i >= 19){ const m = sum / 20, sd = Math.sqrt(Math.max(0, sq / 20 - m * m)); up[i] = m + 2 * sd; dn[i] = m - 2 * sd }
      const r1 = i ? Math.max(st.H[i] - st.L[i], Math.abs(st.H[i] - st.C[i - 1]), Math.abs(st.L[i] - st.C[i - 1])) : st.H[i] - st.L[i];
      tr += r1; if(i >= 14) tr -= i - 14 ? Math.max(st.H[i - 14] - st.L[i - 14], Math.abs(st.H[i - 14] - st.C[i - 15]), Math.abs(st.L[i - 14] - st.C[i - 15])) : st.H[0] - st.L[0];
      atr[i] = i >= 13 ? tr / 14 : NaN;
    }
    const lastTrain = st.T.findIndex(t => t >= manifest.split.test_from), stop = (lastTrain < 0 ? n : lastTrain) - 30;   // the final-test set stays locked
    const P0 = scanPoles(st, FLAG_V0), P1 = scanPoles(st, FLAG_V0_LOOSE);
    for(const d of [1, -1]){
      const out = (i: number) => up[i] !== null && (d === 1 ? st.C[i] > up[i]! : st.C[i] < dn[i]!);
      for(let i = 20; i < stop; i++){
        if(!out(i)) continue;
        let last = i, cnt = 1;
        for(let x = i + 1; x < stop && x - last <= 2; x++) if(out(x)) { last = x; cnt++ }
        const first = i; i = last;
        if(cnt < 2) continue;
        let s0 = first, e = first;
        for(let x = Math.max(0, first - 10); x <= first; x++) if(d === 1 ? st.L[x] < st.L[s0] : st.H[x] > st.H[s0]) s0 = x;
        for(let x = first; x <= Math.min(stop - 1, last + 1); x++) if(d === 1 ? st.H[x] > st.H[e] : st.L[x] < st.L[e]) e = x;
        if(e <= s0 || !(atr[s0] > 0)) continue;
        const covers = (P: any[]) => P.some(q => q.dir === d && Math.min(q.end, e) - Math.max(q.start, s0) >= 0.5 * (e - s0));
        const by = covers(P0) ? 'v0' : covers(P1) ? 'loose_only' : 'missed', h = Math.abs((d === 1 ? st.H[e] - st.L[s0] : st.L[e] - st.H[s0])) / atr[s0];
        tally.runs++; (tally as any)[by]++;
        const a = { role: 'pole_start', index: s0, price: d === 1 ? st.L[s0] : st.H[s0], kind: 'L', knownAt: s0 }, b = { role: 'pole_end', index: e, price: d === 1 ? st.H[e] : st.L[e], kind: 'H', knownAt: e };
        if(by !== 'v0') moves.push({ ticker, type: d === 1 ? 'pole_up' : 'pole_down', id: `bb:${st.T[s0]}:${st.T[e]}`, dir: d, anchors: [a, b], lines: [{ role: 'pole', a, b, slope: (b.price - a.price) / (e - s0) }], times: { confirmed: null }, levels: {}, e, bands: [up, dn],
          k: { found_by: by, closes_outside: cnt, move_bars: e - s0, move_atr: h } });
      }
    }
  }
  poolSize = moves.length;
  console.error(JSON.stringify({ band_runs: tally, sizes_missed_atr: (() => { const z = moves.map(m => m.k.move_atr).sort((a, b) => a - b); return [z[Math.floor(z.length / 4)], z[Math.floor(z.length / 2)], z[Math.floor(3 * z.length / 4)]].map(v => +v.toFixed(1)) })() }));
  const z = moves.map(m => m.k.move_atr).sort((a, b) => a - b), q1 = z[Math.floor(z.length / 3)], q2 = z[Math.floor(2 * z.length / 3)];
  for(const d of [1, -1]) for(let c = 0; c < 3; c++) cells.push(moves.filter(m => m.dir === d && (m.k.move_atr < q1 ? 0 : m.k.move_atr < q2 ? 1 : 2) === c));
  for(const cell of cells) for(let n = 0; n < 3 && cell.length; n++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]);
} else if(kind === 'bandadd'){
  const doc = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-flag-v0-uncalibrated-train.json`), 'utf8'));
  const pool = doc.patterns.filter((p: any) => p.times.confirmed !== null && !p.duplicateOf && (p.fingerprint.pole_from_band === 1 || p.fingerprint.leg_from_band === 1));
  const groupOf = (t: string) => t.includes('tight_flag') ? 0 : t.includes('flag') || t.includes('pennant') ? 1 : t.startsWith('continuation') ? 3 : 2;
  const tally: Record<string, number> = {};
  for(const p of pool){
    const f = p.fingerprint; tally[p.type] = (tally[p.type] ?? 0) + 1;
    p.k = { g: groupOf(p.type), dir: p.dir, pole_atr: f.pole_atr ?? f.leg_atr, pole_bars: f.pole_bars ?? f.leg_bars, pole_efficiency: f.pole_efficiency ?? f.leg_efficiency, bb_pctb_pole_max: f.bb_pctb_pole_max ?? null };
    const st = stock(p.ticker), n = st.C.length, up: (number | null)[] = new Array(n).fill(null), dn: (number | null)[] = new Array(n).fill(null);
    let sum = 0, sq = 0;
    for(let i = 0; i < n; i++){
      sum += st.C[i]; sq += st.C[i] ** 2; if(i >= 20){ sum -= st.C[i - 20]; sq -= st.C[i - 20] ** 2 }
      if(i >= 19){ const m = sum / 20, sd = Math.sqrt(Math.max(0, sq / 20 - m * m)); up[i] = m + 2 * sd; dn[i] = m - 2 * sd }
    }
    p.bands = [up, dn];
  }
  poolSize = pool.length; console.error(JSON.stringify({ from_band_confirmed: pool.length, by_type: tally }));
  const up = (p: any) => /bullish|_up$|rally$/.test(p.type);
  for(let g = 0; g < 4; g++) for(const d of [true, false]) cells.push(pool.filter((p: any) => p.k.g === g && up(p) === d));
  for(const cell of cells) for(let n = 0; n < 3 && cell.length; n++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]);
} else if(kind === 'tfpause'){
  const doc = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-flag-v0-uncalibrated-train.json`), 'utf8'));
  const pool = doc.patterns.filter((p: any) => p.type.includes('tight_flag') && p.times.confirmed !== null && !p.duplicateOf);
  const cls = (b: number) => b <= 4 ? 0 : b <= 6 ? 1 : b <= 10 ? 2 : 3, tally = [0, 0, 0, 0];
  for(const p of pool){ const f = p.fingerprint; tally[cls(f.consolidation_bars)]++;
    p.k = { pause_bars: f.consolidation_bars, c: cls(f.consolidation_bars), from_band: f.pole_from_band ?? 0, pole_atr: f.pole_atr, pole_bars: f.pole_bars, rollback: f.rollback, duration_ratio: f.duration_ratio } }
  poolSize = pool.length; console.error(JSON.stringify({ tight_flags: pool.length, by_pause_class: tally }));
  for(let c = 0; c < 4; c++) for(const b of [0, 1]) cells.push(pool.filter((p: any) => p.k.c === c && p.k.from_band === b));
  for(const cell of cells) for(let n = 0; n < 3 && cell.length; n++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]);
} else if(kind === 'rectmiss'){
  const marks = JSON.parse(fs.readFileSync(path.join(OUT, 'round2', 'judged.json'), 'utf8')).scout_marks.filter((m: any) => m.group === 'rectangle');
  const K = JSON.parse(fs.readFileSync(path.join(OUT, 'round2', 'key.json'), 'utf8'));
  if(K.snapshot_id !== manifest.snapshot_id) throw new Error('rectmiss: the round-2 key is of another dataset');
  const doc = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-flag-v0-uncalibrated-train.json`), 'utf8')), by = new Map<string, any[]>();
  for(const p of doc.patterns) if(p.times.confirmed !== null && !p.duplicateOf) by.set(p.ticker, [...(by.get(p.ticker) ?? []), p]);
  const tally: Record<string, number> = { rectangle: 0, other_name: 0, none: 0 };
  for(const m of marks){
    const w = K.items[m.window], st = stock(w.ticker), a0 = w.i0 + m.start, a1 = w.i0 + m.end, d = m.direction === 'up' ? 1 : -1;
    if(st.T[Math.min(st.T.length - 1, a1 + 8)] >= manifest.split.test_from) continue;                                   // the final-test set stays locked
    const hit = (by.get(w.ticker) ?? []).filter(p => a0 < p.times.confirmed && p.times.confirmed <= a1 + 5);
    const found = hit.some(p => p.type.startsWith('rectangle')) ? 'rectangle' : hit.some(p => p.dir === d) ? 'other_name' : 'none';
    tally[found]++;
    if(found !== 'none') continue;
    let hi = -Infinity, lo = Infinity; for(let x = a0; x <= a1; x++){ hi = Math.max(hi, st.H[x]); lo = Math.min(lo, st.L[x]) }
    const pt = (x: number, price: number, kind: string) => ({ role: 'mark', index: x, price, kind, knownAt: x });
    const tl = pt(a0, hi, 'H'), tr = pt(a1, hi, 'H'), bl = pt(a0, lo, 'L'), br = pt(a1, lo, 'L');
    picked.push({ ticker: w.ticker, type: 'rectangle_mark', id: `mark:${m.window}:${m.start}`, dir: d, anchors: [bl, tl, tr, br], lines: [{ role: 'upper', a: tl, b: tr, slope: 0 }, { role: 'lower', a: bl, b: br, slope: 0 }],
      times: { confirmed: null }, levels: {}, e: a1, k: { window: m.window, bars: a1 - a0, confidence: m.confidence, scout_side: m.direction } });
  }
  poolSize = marks.length; console.error(JSON.stringify({ scout_rectangle_marks: marks.length, now: tally }));
} else if(kind === 'longbase'){
  const A = { ...FLAG_V0, families: ['base'] }, B = { ...A, base: { ...A.base, maxBaseBars: 46, maxBaseToLeg: 3.5 } }, pool: any[] = [];
  for(const { ticker } of manifest.tickers){
    const st = stock(ticker), tr = (c: any) => (scanPatterns(st, c).patterns as any[]).filter(p => p.times.confirmed !== null && !p.duplicateOf && setOf(p, st.T, manifest.split.test_from, c.maxOutcomeBars).set === 'train');   // the final-test set stays locked
    const had = new Set(tr(A).map(p => `${p.type}|${p.anchors[1].index}`));
    for(const p of tr(B)) if(!had.has(`${p.type}|${p.anchors[1].index}`)){ const f = p.fingerprint; pool.push({ ...p, ticker, k: { base_bars: f.base_bars, base_to_leg: f.base_bars / f.leg_bars, leg_atr: f.leg_atr, base_depth: f.base_depth ?? null } }) }
  }
  poolSize = pool.length; const tally: Record<string, number> = {}; for(const p of pool) tally[p.type] = (tally[p.type] ?? 0) + 1; console.error(JSON.stringify({ added_by_cap_46: pool.length, by_type: tally }));
  for(const t of ['drop_base_rally', 'rally_base_drop', 'rally_base_rally', 'drop_base_drop']) cells.push(pool.filter(p => p.type === t));
  for(const cell of cells) for(let n = 0; n < 6 && cell.length; n++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]);
} else if(kind === 'sideways'){
  const doc = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-flag-v0-uncalibrated-train.json`), 'utf8')), by = new Map<string, any[]>();
  for(const p of doc.patterns) if(p.times.confirmed !== null && !p.duplicateOf) by.set(p.ticker, [...(by.get(p.ticker) ?? []), p]);
  const pool: any[] = [], tally = { breaks: 0, named: 0, unnamed: 0 }, names: Record<string, number> = {};
  for(const { ticker } of manifest.tickers){
    const st = stock(ticker), n = st.C.length, tr: number[] = new Array(n).fill(0), cum: number[] = new Array(n + 1).fill(0);
    for(let i = 0; i < n; i++){ tr[i] = i ? Math.max(st.H[i] - st.L[i], Math.abs(st.H[i] - st.C[i - 1]), Math.abs(st.L[i] - st.C[i - 1])) : st.H[i] - st.L[i]; cum[i + 1] = cum[i] + tr[i] }
    const lastTrain = st.T.findIndex(t => t >= manifest.split.test_from), stop = (lastTrain < 0 ? n : lastTrain) - 10;   // the final-test set stays locked
    for(let t = 61; t < stop; t++){
      let hi = -Infinity, lo = Infinity, found = 0;
      const his: number[] = [], los: number[] = [];
      for(let N = 1; N <= 60; N++){ hi = Math.max(hi, st.H[t - N]); lo = Math.min(lo, st.L[t - N]); his[N] = hi; los[N] = lo }
      for(let N = 60; N >= 15 && !found; N--){
        const h = his[N], l = los[N], d = st.C[t] > h ? 1 : st.C[t] < l ? -1 : 0;
        if(!d || !(h > l)) continue;
        const chop = 100 * Math.log10((cum[t] - cum[t - N]) / (h - l)) / Math.log10(N);
        if(!(chop >= 61.8 && Math.abs(st.C[t - 1] - st.C[t - N]) <= 0.35 * (h - l))) continue;
        /* W2 (the user 2026-12-16: "seberapa banyak candle menyentuh tapi tidak close di upper/ lower line BEBERAPA KALI"):
           each line is touched at least twice: a touch = bars reaching within 0.15 of the box's height of the line (none
           closes beyond it: the line is the extreme), touches more than 2 bars apart counted apart */
        const touches = (up: boolean) => { let k = 0, last = -99; for(let x = t - N; x < t; x++) if(up ? st.H[x] >= h - 0.15 * (h - l) : st.L[x] <= l + 0.15 * (h - l)){ if(x - last > 2) k++; last = x } return k };
        if(Math.min(touches(true), touches(false)) >= 2) found = N;
      }
      if(!found) continue;
      const N = found, h = his[N], l = los[N], d = st.C[t] > h ? 1 : -1, a0 = t - N, a1 = t - 1;
      const hit = (by.get(ticker) ?? []).filter(p => p.dir === d && Math.abs(p.times.confirmed - t) <= 3);
      tally.breaks++; if(hit.length) tally.named++; else tally.unnamed++;
      for(const ty of new Set(hit.map(p => p.type))) names[ty as string] = (names[ty as string] ?? 0) + 1;
      const pt = (x: number, price: number, kind: string) => ({ role: 'box', index: x, price, kind, knownAt: x });
      const tl = pt(a0, h, 'H'), trr = pt(a1, h, 'H'), bl = pt(a0, l, 'L'), br = pt(a1, l, 'L');
      pool.push({ ticker, type: d === 1 ? 'resistance_breakout' : 'support_breakdown', id: `sideways:${st.T[a0]}:${st.T[t]}`, dir: d, anchors: [bl, tl, trr, br], lines: [{ role: 'upper', a: tl, b: trr, slope: 0 }, { role: 'lower', a: bl, b: br, slope: 0 }],
        times: { confirmed: t }, levels: { breakout: d === 1 ? h : l, target: null, invalidation: null }, e: t,
        k: { bars: N, c: N < 25 ? 0 : N < 40 ? 1 : 2, d, named: hit.length ? 1 : 0, engine_names: [...new Set(hit.map(p => p.type))].join(',') } });
      t += 4;
    }
  }
  poolSize = pool.length; console.error(JSON.stringify({ sideways_breaks: tally, by_length: [0, 1, 2].map(c => pool.filter(p => p.k.c === c).length), engine_names: names }));
  for(let c = 0; c < 3; c++) for(const d of [1, -1]) for(const nm of [0, 1]) cells.push(pool.filter(p => p.k.c === c && p.k.d === d && p.k.named === nm));
  for(const cell of cells) for(let n = 0; n < 2 && cell.length; n++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]);
} else if(kind === 'cup3'){
  /* scanned here, cups only (the 1-hour set's whole candidates file is too large to write) */
  const k0 = FLAG_V0.cup, config = { ...FLAG_V0_LOOSE, families: ['cup'] }, pool: any[] = [];
  for(const { ticker } of manifest.tickers){
    const st = stock(ticker);
    for(const p of scanPatterns(st, config).patterns as any[]){
      if(p.times.confirmed === null || p.duplicateOf || setOf(p, st.T, manifest.split.test_from, config.maxOutcomeBars).set !== 'train') continue;   // the final-test set stays locked
      pool.push({ ...p, ticker });
    }
  }
  for(const p of pool){
    const f = p.fingerprint, fails: string[] = [];
    if(f.depth_atr < k0.minDepthAtr) fails.push('shallow'); if(f.cup_fill < k0.minFill) fails.push('fill_low'); if(f.handle_to_cup_bars > k0.maxHandleRatio) fails.push('handle_long');
    const rest = Math.abs(f.lips_diff) <= k0.lipTol && f.cup_bars >= k0.minCupBars && f.bottom_position >= k0.minBottomPos && f.bottom_position <= 1 - k0.minBottomPos && f.bowl_round >= k0.minBowlR2
      && f.handle_depth >= k0.minHandleDepth && f.handle_depth <= k0.maxHandleDepth && f.prior_advance >= k0.minPriorAdvance;
    const g = rest && fails.length === 1 ? ['shallow', 'fill_low', 'handle_long'].indexOf(fails[0]) : -1;
    p.k = { group: fails.length === 1 ? fails[0] : null, depth_atr: f.depth_atr, cup_fill: f.cup_fill, handle_to_cup_bars: f.handle_to_cup_bars, handle_bars: f.handle_bars, cup_bars: f.cup_bars, bowl_round: f.bowl_round, handle_depth: f.handle_depth, g };
  }
  poolSize = pool.filter((p: any) => p.k.g >= 0).length;
  for(let g = 0; g < 3; g++) cells.push(pool.filter((p: any) => p.k.g === g));
  for(const cell of cells) for(let n = 0; n < 4 && cell.length; n++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]);
} else if(kind === 'cup2'){
  const doc = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-flag-v0-loose-uncalibrated-train.json`), 'utf8')), k0 = FLAG_V0.cup;
  const pool = doc.patterns.filter((p: any) => p.type.includes('cup') && p.times.confirmed !== null && !p.duplicateOf);
  for(const p of pool){
    const f = p.fingerprint, fails: string[] = [];
    if(f.depth_atr < k0.minDepthAtr) fails.push('depth_atr'); if(Math.abs(f.lips_diff) > k0.lipTol) fails.push('lips');
    if(f.handle_depth > k0.maxHandleDepth) fails.push('handle_depth'); if(f.prior_advance < k0.minPriorAdvance) fails.push('prior_advance');
    const rest = f.cup_bars >= k0.minCupBars && f.bottom_position >= k0.minBottomPos && f.bottom_position <= 1 - k0.minBottomPos && f.cup_fill >= k0.minFill && f.bowl_round >= k0.minBowlR2
      && f.handle_depth >= k0.minHandleDepth && f.handle_to_cup_bars <= k0.maxHandleRatio;
    const g = !rest || fails.length > 1 ? -1 : fails.length === 1 ? 2 + ['depth_atr', 'lips', 'handle_depth', 'prior_advance'].indexOf(fails[0]) : f.cup_fill <= 0.53 && f.bowl_round >= 0.8 ? 1 : f.cup_fill < 0.6 ? 0 : -1;
    p.k = { group: ['added_by_fill', 'v_like', 'shallow', 'lips_apart', 'handle_deep', 'small_advance'][g] ?? null, depth_atr: f.depth_atr, lips_diff: f.lips_diff, handle_depth: f.handle_depth, prior_advance: f.prior_advance,
      cup_fill: f.cup_fill, bowl_round: f.bowl_round, bottom_position: f.bottom_position, cup_bars: f.cup_bars, handle_bars: f.handle_bars, g };
  }
  poolSize = pool.filter((p: any) => p.k.g >= 0).length;
  for(let g = 0; g < 6; g++) cells.push(pool.filter((p: any) => p.k.g === g));
  for(const cell of cells) for(let n = 0; n < 4 && cell.length; n++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]);
} else if(kind === 'bowl'){
  const doc = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-flag-v0-loose-uncalibrated-train.json`), 'utf8'));
  const pool = doc.patterns.filter((p: any) => p.type.includes('cup') && p.times.confirmed !== null && !p.duplicateOf);
  poolSize = pool.length;
  const rC = (x: number) => x <= 0.4 ? 0 : x <= 0.6 ? 1 : x <= 0.8 ? 2 : 3, sC = (x: number) => x <= 0.25 ? 0 : x <= 0.45 ? 1 : 2;
  for(const p of pool){
    const st = stock(p.ticker), a = p.anchors[0].index, c = p.anchors[2].index, n = c - a + 1, y: number[] = [];
    for(let x = a; x <= c; x++) y.push(p.dir * st.C[x]);
    /* least squares y = b0 + b1 t + b2 t^2 on t in [-1, 1]: R2 of the fit */
    const t = y.map((_, i) => 2 * i / (n - 1) - 1), S = (f: (i: number) => number) => { let z = 0; for(let i = 0; i < n; i++) z += f(i); return z };
    const s0 = n, s2 = S(i => t[i] ** 2), s4 = S(i => t[i] ** 4), sy = S(i => y[i]), sty = S(i => t[i] * y[i]), st2y = S(i => t[i] ** 2 * y[i]), s1 = S(i => t[i]), s3 = S(i => t[i] ** 3);
    const M = [[s0, s1, s2], [s1, s2, s3], [s2, s3, s4]], R = [sy, sty, st2y];
    const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const col = (k: number) => M.map((row, i) => row.map((v, j) => j === k ? R[i] : v)), d0 = det(M), b = [0, 1, 2].map(k => det(col(k)) / d0);
    const mean = sy / n, ssT = S(i => (y[i] - mean) ** 2), ssR = S(i => (y[i] - (b[0] + b[1] * t[i] + b[2] * t[i] ** 2)) ** 2);
    /* the largest swing inside the bowl: a rise from a low and back down again (the middle of a W), against the depth */
    let swing = 0, lo = Infinity, best = 0; const depth = Math.min(p.dir * p.anchors[0].price, p.dir * p.anchors[2].price) - p.dir * p.anchors[1].price;   // in the view
    for(let i = 1; i < n - 1; i++){ if(y[i] < lo){ lo = y[i]; best = 0 } best = Math.max(best, y[i] - lo); swing = Math.max(swing, Math.min(best, best - (y[i] - lo))) }
    const f = p.fingerprint;
    p.k = { bowl_r2: ssT > 0 ? 1 - ssR / ssT : 0, bowl_opens_up: b[2] > 0, bowl_swing: depth > 0 ? swing / depth : null, cup_bars: f.cup_bars, cup_fill: f.cup_fill, bottom_position: f.bottom_position, lips_diff: f.lips_diff,
      handle_bars: f.handle_bars, r2_class: rC(ssT > 0 ? 1 - ssR / ssT : 0), swing_class: sC(depth > 0 ? swing / depth : 9) };
  }
  for(let a = 0; a < 4; a++) for(let b = 0; b < 3; b++) cells.push(pool.filter((p: any) => p.k.r2_class === a && p.k.swing_class === b));
  for(const cell of cells) for(let n = 0; n < 2 && cell.length; n++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]);
} else {
  const config = { ...FLAG_V0, families: ['base'], base: { ...FLAG_V0_LOOSE.base, minBaseBars: FLAG_V0.base.minBaseBars, maxBaseBars: 80, maxBaseToLeg: 6 } };
  const pool: any[] = [], rule = FLAG_V0.base;
  for(const { ticker } of manifest.tickers){
    const s = stock(ticker);
    for(const p of scanPatterns(s, config).patterns as any[]){
      if(!['rally_base_rally', 'drop_base_drop'].includes(p.type) || p.times.confirmed === null || p.duplicateOf) continue;
      if(setOf(p, s.T, manifest.split.test_from, config.maxOutcomeBars).set !== 'train') continue;       // the final-test set stays locked
      const d = p.dir, e = p.anchors[1].index, u = p.times.confirmed, f = p.fingerprint, P = Math.abs(p.anchors[1].price - p.anchors[0].price), tol = 0.5 * P / f.leg_atr;
      const hi = (x: number) => d === 1 ? s.H[x] : -s.L[x], lo = (x: number) => d === 1 ? s.L[x] : -s.H[x];
      let top = -Infinity, bot = Infinity; for(let x = e + 1; x < u; x++){ top = Math.max(top, hi(x)); bot = Math.min(bot, lo(x)) }
      const touches = (v: (x: number) => number, lvl: number, sg: number) => { let n = 0, last = -99;
        for(let x = e; x < u; x++){ let ext = Math.abs(v(x) - lvl) <= tol; for(let j = Math.max(e, x - 2); ext && j <= Math.min(u - 1, x + 2); j++) if(sg * (v(j) - v(x)) > 0) ext = false;
          if(ext && x - last >= 5){ n++; last = x } } return n };
      const near = touches(hi, Math.max(top, hi(e)), 1), far = touches(lo, bot, -1);
      if(Math.max(near, far) < 2) continue;
      const side = near >= far ? 0 : 1, n = Math.max(near, far), long = f.base_bars > rule.maxBaseBars || f.base_bars > rule.maxBaseToLeg * f.leg_bars ? 1 : 0;
      pool.push({ ...p, ticker, k: { base_bars: f.base_bars, leg_bars: f.leg_bars, base_to_leg_bars: f.base_to_leg_bars, base_depth: f.base_depth, base_efficiency: f.base_efficiency, base_height_to_leg: f.base_height_to_leg,
        touches_breakout_side: near, touches_far_side: far, side_class: side, touch_class: n >= 3 ? 1 : 0, long_class: long } });
    }
  }
  poolSize = pool.length;
  for(let a = 0; a < 2; a++) for(let b = 0; b < 2; b++) for(let c = 0; c < 2; c++) cells.push(pool.filter(p => p.k.side_class === a && p.k.touch_class === b && p.k.long_class === c));
  for(const cell of cells) for(let n = 0; n < 3 && cell.length; n++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]);
}
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }
const NAME: Record<string, string> = { cup_and_handle: 'Cup and Handle', inverted_cup_and_handle: 'Inverted Cup and Handle', pole_up: 'tiang naik', rectangle_mark: 'tidak ada (ditandai pengintai sebagai rectangle)', resistance_breakout: 'sideway channel, tembus ke atas (rancangan)', support_breakdown: 'sideway channel, tembus ke bawah (rancangan)', pole_down: 'tiang turun', cup_breakout: 'Cup Breakout', cup_short_handle: 'Cup, Short Handle', inverted_cup_short_handle: 'Inverted Cup, Short Handle', inverted_cup_breakout: 'Inverted Cup Breakout', rally_base_rally: 'Rally-Base-Rally', drop_base_drop: 'Drop-Base-Drop' };
const intraday = manifest.timeframe !== '1D', letter = kind === 'cup' ? 'c' : kind === 'cup3' ? (intraday ? 'h' : 'd') : kind === 'pstart' || kind === 'pstart2' ? 's' : kind === 'rbdlong' ? 'd' : kind === 'faradd' ? 'n' : kind === 'bbpole' ? 'b' : kind === 'bandadd' ? 'a' : kind === 'tfpause' ? 'f' : kind === 'rectmiss' ? 'r' : kind === 'longbase' ? 'l' : kind === 'sideways' ? 'w' : kind === 'cup2' ? 'k' : kind === 'bowl' ? 'm' : 't', shots: string[] = [], key: any[] = [];
picked.forEach((p, i) => {
  if(kind === 'pstart' || kind === 'pstart2'){
    const st = stock(p.ticker), c = p.c, opts = [['A', c.A], ...(c.B !== c.A ? [['B', c.B]] : []), ...(c.C !== c.A && c.C !== c.B ? [['C', c.C]] : [])] as [string, number][];
    const first = Math.min(c.A, c.B, c.C);
    shots.push(opts.map(([nm, x]) => { const a = { role: 'pole_start', index: x, price: c.px(x), kind: 'L', knownAt: x }, b = { role: 'pole_end', index: p.e, price: c.end, kind: 'H', knownAt: p.e };
      const fake: any = { anchors: [a, b], lines: [{ role: 'pole', a, b, slope: (b.price - a.price) / (b.index - a.index) }], times: { confirmed: null }, levels: {} };
      return `<div style="font:600 15px Inter,system-ui,sans-serif;line-height:1.6;padding:6px 8px 0">Pilihan ${nm}${nm === 'A' ? ' (mesin sekarang)' : ''}</div>` + renderSvg(st, fake, { lines: true, hideAfter: p.e + 3, before: 30 + (x - first), after: 4, width: 640, height: 250 }) }).join(''));
  } else if(kind === 'bbpole') shots.push(renderSvg(stock(p.ticker), p, { lines: true, hideAfter: p.e + 3, before: 45, after: 4, width: 640, height: 380, bands: p.bands }));
  else if(kind === 'rectmiss') shots.push(renderSvg(stock(p.ticker), p, { lines: true, hideAfter: p.e + 8, before: 45, after: 2, width: 640, height: 380 }));
  else if(kind === 'sideways') shots.push(renderSvg(stock(p.ticker), p, { lines: true, hideAfter: p.e, before: 40, after: 8, width: 640, height: 380 }));
  else if(kind === 'bandadd') shots.push(renderSvg(stock(p.ticker), p, { lines: true, hideAfter: p.times.confirmed, before: 30, after: 8, width: 640, height: 380, bands: p.bands }));
  else
  shots.push(renderSvg(stock(p.ticker), p, { lines: true, hideAfter: p.times.confirmed, after: 8, width: 640, height: 380 }));
  key.push({ id: letter + String(i + 1).padStart(2, '0'), ticker: p.ticker, type: p.type, patternId: p.id, ...p.k });
});
fs.mkdirSync(path.join(OUT, 'gallery3'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'gallery3', `key-${kind}${kind === 'cup3' ? (intraday ? '-1h' : '-1d') : ''}.json`), JSON.stringify({ kind, seed, snapshot_id: manifest.snapshot_id, pool: poolSize, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const imgs: string[] = [];
for(let k = 0; k < shots.length; k += 12){
  const part = shots.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, i) => `<div id="g${i}" style="display:${kind === 'pstart' || kind === 'pstart2' ? 'block;width:640px' : 'inline-block'};line-height:0">${x}</div>`).join('') + '</body>');
  for(let i = 0; i < part.length; i++) imgs.push((await page.locator(`#g${i}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const items = key.map((k, i) => ({ id: k.id, dir: NAME[k.type] ?? k.type.split('_').map((w: string) => w[0].toUpperCase() + w.slice(1)).join(' '), img: imgs[i] }));
const TXT = kind === 'cup'
  ? { title: 'Galeri cup and handle', tag: 'C1', q: 'Apakah ini cup and handle (pegangannya cukup lebar dan cukup dalam), atau hanya harga menembus resistance?',
      lead: 'Garis biru putus-putus = jalur bibir kiri, dasar, bibir kanan dan titik terendah pegangan; garis hitam mendatar = bibir kanan yang ditembus; segitiga ungu = candle breakout. Pegangan = candle di antara bibir kanan dan candle breakout.',
      btn: [['Y', 'Cup and handle'], ['B', 'Hanya tembus resistance'], ['N', 'Bukan keduanya'], ['R', 'Ragu']] }
  : kind === 'pstart' ? { title: 'Galeri titik awal tiang', tag: 'S1', q: 'Garis biru putus-putus = tiang. Pilihan mana yang titik AWAL tiangnya benar?',
      lead: 'Chart yang sama digambar dua atau tiga kali, masing-masing dengan titik awal tiang yang berbeda; ujung tiangnya sama. Bila tidak ada yang benar, pilih "Tidak ada" dan tulis di kotak catatan di mana seharusnya (atau kirim screenshot yang Anda coret).',
      btn: [['A', 'A'], ['B', 'B'], ['C', 'C (bila ada)'], ['X', 'Tidak ada']] }
  : kind === 'pstart2' ? { title: 'Galeri titik awal tiang: awal seluruh rally', tag: 'S2', q: 'Garis biru putus-putus = tiang atau kaki. Pilihan mana yang titik AWAL-nya benar?',
      lead: 'Tiang (flag, tight flag, gelombang lanjutan) atau kaki (pola base) dari pola yang sudah dilaporkan mesin. Pilihan A = awal menurut mesin sekarang. Pilihan B = low lebih rendah yang paling jauh (sampai 60 candle ke belakang) yang geraknya masih cukup lurus untuk disebut tiang. Pilihan C = low terendah sampai 60 candle ke belakang, selurus apa pun. Bila B atau C sama dengan pilihan lain, hanya satu yang digambar. Chart berhenti 3 candle sesudah ujung tiang. Bila tidak ada yang benar, pilih "Tidak ada" dan tulis di catatan.',
      btn: [['A', 'A'], ['B', 'B'], ['C', 'C (bila ada)'], ['X', 'Tidak ada']] }
  : kind === 'faradd' ? { title: 'Galeri pola tambahan dari awal tiang yang jauh', tag: 'N1', q: 'Apakah tiangnya (dari titik awal ini) dan polanya layak dilaporkan?',
      lead: 'Pola yang BARU muncul karena aturan titik awal tiang (galeri S2): tiang kini mulai dari titik rendah terjauh yang geraknya masih cukup lurus, paling panjang 35 candle. Dengan awal tiang yang lama pola ini tidak dilaporkan. Garis biru putus-putus = tiang (atau kaki) dan garis pola; garis hitam = batas yang ditembus; segitiga ungu = candle breakout. 6 flag / pennant, 6 tight flag, 6 gelombang lanjutan, 6 pola base, diacak.',
      btn: [['Y', 'Tiang dan pola layak'], ['T', 'Awal tiang salah'], ['P', 'Tiang ya, pola bukan'], ['R', 'Ragu']] }
  : kind === 'rbdlong' ? { title: 'Galeri Rally-Base-Drop', tag: 'D1', q: 'Apakah ini Rally-Base-Drop yang layak dilaporkan?',
      lead: 'Rally-Base-Drop = kaki naik, base mendatar, lalu harga ditutup di BAWAH base (berbalik turun). 16 gambar ber-base panjang (lebih dari 30 candle atau 2,5 kali panjang kaki) dan 8 gambar ber-base biasa, diacak. Garis biru putus-putus = kaki; garis hitam = batas base yang ditembus; segitiga ungu = candle breakdown. Bila pola lain, tulis namanya di kotak catatan.',
      btn: [['Y', 'Ya, layak'], ['P', 'Base terlalu panjang'], ['N', 'Bukan pola'], ['R', 'Ragu']] }
  : kind === 'bbpole' ? { title: 'Galeri tiang lewat Bollinger Band', tag: 'B1', q: 'Apakah gerak yang ditandai garis biru ini layak disebut tiang?',
      lead: 'Gerak yang ditutup di luar pita Bollinger (garis oranye, 20 candle, 2 simpangan baku) minimal dua kali, dan TIDAK ditemukan mesin profil ketat sekarang. Garis biru putus-putus = gerak yang akan dianggap tiang. Chart berhenti 3 candle sesudah ujungnya. Pilih "Awal/ujung salah" bila tiangnya ada tetapi titiknya keliru.',
      btn: [['Y', 'Ya, tiang'], ['N', 'Bukan tiang'], ['S', 'Awal/ujung salah'], ['R', 'Ragu']] }
  : kind === 'bandadd' ? { title: 'Galeri pola dari tiang Bollinger', tag: 'B2', q: 'Apakah tiangnya layak disebut tiang, dan polanya layak dilaporkan?',
      lead: 'Pola yang BARU muncul karena pencari tiang Bollinger: tiangnya terlalu kecil untuk aturan lama, tetapi ditutup di luar pita Bollinger (garis oranye) minimal tiga kali. Garis biru putus-putus = tiang dan garis pola; garis hitam = batas yang ditembus; segitiga ungu = candle breakout.',
      btn: [['Y', 'Tiang dan pola layak'], ['T', 'Tiangnya bukan tiang'], ['P', 'Tiang ya, pola bukan'], ['R', 'Ragu']] }
  : kind === 'tfpause' ? { title: 'Galeri tight flag menurut panjang jeda', tag: 'F1', q: 'Apakah jeda sesudah tiang ini terbaca sebagai flag?',
      lead: 'Tight flag = tiang, satu jeda (koreksi), lalu breakout. Garis biru putus-putus = tiang dan garis jeda; garis hitam = batas yang ditembus; segitiga ungu = candle breakout. Jedanya dari sangat pendek (3 candle) sampai panjang; nilai apakah jedanya cukup untuk disebut flag.',
      btn: [['Y', 'Ya, flag jelas'], ['K', 'Kurang jelas, but maybe'], ['N', 'Bukan flag'], ['R', 'Ragu']] }
  : kind === 'rectmiss' ? { title: 'Galeri rectangle yang terlewat', tag: 'K1', q: 'Apakah daerah di antara dua garis ini rectangle yang layak dilaporkan?',
      lead: 'Daerah yang oleh agen pengintai ditandai sebagai rectangle (harga bolak-balik di antara dua level mendatar), tetapi mesin sekarang TIDAK melaporkan pola apa pun yang breakout di sana. Kotak (garis hitam dan biru putus-putus) = daerah yang ditandai, dari high tertinggi sampai low terendahnya. Chart berlanjut 8 candle sesudah daerah itu. Bila pola lain, tulis namanya di kotak catatan.',
      btn: [['Y', 'Ya, rectangle'], ['L', 'Pola lain'], ['N', 'Bukan pola'], ['R', 'Ragu']] }
  : kind === 'longbase' ? { title: 'Galeri base yang panjang', tag: 'L1', q: 'Apakah ini pola base yang layak dilaporkan, meski base-nya panjang?',
      lead: 'Pola base (kaki, base mendatar, breakout) yang sekarang TIDAK dilaporkan karena base-nya lebih panjang dari batas (30 candle atau 2,5 kali panjang kaki) dan baru muncul bila batasnya dinaikkan ke 46 candle. Garis biru putus-putus = kaki; garis hitam = batas base yang ditembus; segitiga ungu = candle breakout.',
      btn: [['Y', 'Ya, layak'], ['P', 'Base terlalu panjang'], ['N', 'Bukan pola'], ['R', 'Ragu']] }
  : kind === 'sideways' ? { title: 'Galeri sideway channel (rancangan)', tag: 'W2', q: 'Apakah kotak ini sideway channel, dan candle terakhir menembusnya?',
      lead: 'RANCANGAN kedua, belum ada di mesin. Kotak = rentang harga mendatar (15 sampai 60 candle) yang batas atas dan batas bawahnya masing-masing disentuh minimal dua kali tanpa ditutup di luarnya; segitiga ungu = candle yang ditutup di luar kotak (resistance breakout atau support breakdown). Pilih "Kotaknya salah" bila sideway-nya ada tetapi batas atau panjang kotaknya keliru, dan tulis di catatan.',
      btn: [['Y', 'Ya, sideway + tembus'], ['K', 'Sideway ya, kotak salah'], ['N', 'Bukan sideway'], ['R', 'Ragu']] }
  : kind === 'cup3' ? { title: `Galeri batas cup (${intraday ? '1 jam' : 'harian'})`, tag: intraday ? 'C3H' : 'C3D', q: 'Lihat SELURUH polanya: apakah ini cup yang layak dilaporkan?',
      lead: 'Cup yang sekarang DITOLAK profil ketat oleh satu batas saja: terlalu dangkal, isi mangkuk kurang (dasar berupa tusukan), atau pegangan lebih panjang dari setengah mangkuk. Garis biru putus-putus = bibir kiri, dasar, bibir kanan, titik terendah pegangan; garis hitam = bibir kanan yang ditembus; segitiga ungu = candle breakout. Bila bukan, tulis alasannya.',
      btn: [['Y', 'Ya, cup'], ['N', 'Bukan cup'], ['R', 'Ragu']] }
  : kind === 'cup2' ? { title: 'Galeri cup, putaran 2', tag: 'C2', q: 'Lihat SELURUH polanya (mangkuk, pegangan, breakout): apakah ini cup yang layak?',
      lead: 'Garis biru putus-putus = jalur bibir kiri, dasar, bibir kanan dan titik terendah pegangan; garis hitam mendatar = bibir kanan yang ditembus, mulai dari tepi mangkuk; segitiga ungu = candle breakout. Bila bukan, tulis alasannya di kotak catatan (mis. terlalu dangkal, bentuk V, bibir tidak sejajar, pegangan terlalu dalam, tidak ada kenaikan sebelumnya).',
      btn: [['Y', 'Ya, cup'], ['N', 'Bukan cup'], ['R', 'Ragu']] }
  : kind === 'bowl' ? { title: 'Galeri mangkuk cup', tag: 'M1', q: 'Lihat MANGKUKNYA saja (dari bibir kiri ke bibir kanan; abaikan pegangan): apakah bentuknya mangkuk yang layak?',
      lead: 'Garis biru putus-putus = jalur bibir kiri, dasar, bibir kanan dan titik terendah pegangan; garis hitam mendatar = bibir kanan yang ditembus; segitiga ungu = candle breakout.',
      btn: [['Y', 'Ya, mangkuk'], ['N', 'Bukan mangkuk'], ['R', 'Ragu']] }
  : { title: 'Galeri base dengan dua atau tiga sentuhan', tag: 'T1', q: 'Apakah koreksi sesudah tiang ini layak disebut base (menyentuh satu level dua atau tiga kali)?',
      lead: 'Garis biru putus-putus = tiang; garis hitam mendatar = batas base yang ditembus; segitiga ungu = candle breakout. Base = candle di antara ujung tiang dan candle breakout.',
      btn: [['Y', 'Ya, base'], ['N', 'Bukan'], ['L', 'Terlalu panjang'], ['R', 'Ragu']] };
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${TXT.title}</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}button{font:inherit;padding:10px 16px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}
button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}
.done{background:#eefaf3;border-color:#9ad3b0}kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>${TXT.title}</h1><p>${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga). ${TXT.lead}${kind === 'rectmiss' ? '' : ' Chart berhenti di candle breakout.'}</p>
<div class="card"><div id="hd" style="font-weight:600;margin-bottom:6px"></div><img id="im" alt="chart"><div style="margin-top:10px;font-weight:600">${TXT.q}</div>
<div class="row">${TXT.btn.map(([v, t], n) => `<button data-v="${v}" class="grow ans">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" placeholder="Catatan untuk gambar ini (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items)},KEY='cp-g3-${kind}-'+'${TXT.tag}',TAG='${TXT.tag}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.ans')];
try{A=JSON.parse(localStorage.getItem(KEY)||'{}');N=JSON.parse(localStorage.getItem(KEY+'-n')||'{}')}catch(e){}
function text(){return TAG+' '+ITEMS.filter(x=>A[x.id]).map(x=>x.id+'='+A[x.id]).join(' ')+ITEMS.filter(x=>N[x.id]).map(x=>'\\n'+x.id+': '+N[x.id]).join('')}
function show(){const it=ITEMS[i];$('hd').textContent=(i+1)+' / '+ITEMS.length+' · mesin menyebut ini: '+it.dir;$('im').src='data:image/jpeg;base64,'+it.img;
 for(const b of B)b.classList.toggle('on',A[it.id]===b.dataset.v);$('nt').value=N[it.id]||'';$('pv').disabled=i===0;$('nx').disabled=i===ITEMS.length-1||!A[it.id];
 $('ta').value=text();const all=ITEMS.every(x=>A[x.id]);$('fin').classList.toggle('done',all);$('ft').textContent=all?'Selesai. Salin teks ini lalu tempel ke chat:':'Jawaban Anda (terisi sendiri)'}
function ans(v){A[ITEMS[i].id]=v;try{localStorage.setItem(KEY,JSON.stringify(A))}catch(e){}if(i<ITEMS.length-1){i++;show()}else{show();$('fin').scrollIntoView({behavior:'smooth'});$('ta').focus();$('ta').select()}}
for(const b of B)b.onclick=()=>ans(b.dataset.v);$('pv').onclick=()=>{if(i>0){i--;show()}};$('nx').onclick=()=>{if(i<ITEMS.length-1){i++;show()}};
$('nt').oninput=()=>{const v=$('nt').value.trim();if(v)N[ITEMS[i].id]=v;else delete N[ITEMS[i].id];try{localStorage.setItem(KEY+'-n',JSON.stringify(N))}catch(e){}$('ta').value=text()};
document.addEventListener('keydown',e=>{if(e.target===$('nt'))return;const b=B[Number(e.key)-1];if(b)ans(b.dataset.v)});
$('cp').onclick=async()=>{$('ta').focus();$('ta').select();try{await navigator.clipboard.writeText($('ta').value);$('msg').textContent='Tersalin.'}catch(e){$('msg').textContent='Teks sudah terpilih: tekan Ctrl+C / Cmd+C.'}};
const first=ITEMS.findIndex(x=>!A[x.id]);i=first<0?ITEMS.length-1:first;show();</script></main></body></html>`;
fs.writeFileSync(target, html);
console.log(JSON.stringify({ kind, items: items.length, pool: poolSize, cells: cells.map(c => c.length), kb: Math.round(html.length / 1024), file: target }));
