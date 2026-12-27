/* EXEC-CHART-PATTERNS, Refine: Falling Wedge (the user 2026-12-19, CP192: "Tarik data dan galeri"): gallery W1.
   Training set of the dataset named by CP_DATASET (the breakout and every bar its result reads before test_from),
   pictures cut at the breakout bar, no ticker, date or price. Consolidation family only, strict profile, and the strict
   profile with ONE limit of the falling wedge opened (the pattern cup3 and longbase used: what a limit refuses, alone):

     A  name     6  confirmed descending triangles (breaking up) whose lower line leans DOWN by 0.03 to flatTol of the
                    width (shapeOf reads it level): 3 thirds of that lean x 2. A wedge or a triangle?
     B  span     5  falling wedges confirmed only with minAnchorSpan 0.2 (strict 0.4: a line is trusted only near its two
                    points): the span share 0.3-0.4 (3) and 0.2-0.3 (2)
     C  converge 6  falling wedges confirmed only with minConverge 0 (strict 0.3): the width shrinks 0-0.15 (3) and
                    0.15-0.3 (3): a wedge or a falling channel?
     D  steep    4  falling wedges confirmed only with maxDrift 2 (strict 1.25): a line falls more than 1.25 widths
     E  now      3  falling wedges the strict profile confirms today (the control)

   "Confirmed only with" = a confirmed first-of-group falling wedge of the opened scan whose anchors no confirmed pattern
   of the strict scan has. Under each picture a closed box holds its fingerprint (the user 2026-12-19: "pattern yg mau di
   refine menurut engine along its fingerprint"): the shape's measures and the indicator values at the breakout bar,
   never the outcome (marks come from the shape, CHART_PATTERNS.md section 5). Answers "W1 w01=Y ..." (Y a falling wedge,
   T a triangle, S a falling channel, N no pattern, R unsure), a note box per picture. The key (stock, pattern, class,
   fingerprint) goes to out/wedge_gallery/key-W1.json (since the user's word of 2026-12-19, "fingerprint you save it saja
   yourself untuk hemat token, tidak perlu tulis di html nanti", the fingerprint is kept in the key only, not in the page); --stats prints the counts only.

   Gallery W2 (--tag W2; the user 2026-12-19: "Merah level breakout", "X jarak antar titik", "Jarak minimal, which kita
   belum tau berapa, we need to find out berdasarkan data latihan"; falling and rising wedge only): what is the smallest
   distance between a wedge's points the eye still accepts? Loose profile's confirmed falling wedges of the training set,
   by two distances in bars: S the shortest leg between two consecutive points (the last low included) and X the distance
   between the two points of the upper line. The cells cross them, so the answers can say which of the two decides. Each
   picture is cut at the user's breakout, the first close above the last high (the red level line), not at the engine's
   close above the falling line; a wedge whose close never gets there within 60 bars, or that first closes below its
   invalidation level, is left out. The box shows the shape's measures and every distance, no outcome.

   Gallery W3 (--tag W3; the user 2026-12-19 after W2: "jarak D dan E jgua perlu di take into account untuk setiap
   conclusion", then "Buat galeri W3"): W2's answers never took a last leg (D the last high to E the last low) of 3 bars
   or fewer and nearly always took 9 or more; 4 to 8 was mixed. W3 is W2's pool with that leg at 4 to 10 bars, one cell a
   bar count, every other leg at least 4 bars and the upper line's points at least 15 bars apart (so the last leg is the
   only short distance in the picture).

   Gallery W4 (--tag W4; the user 2026-12-19: "Ini tuh bukan hanya masalah jarak candle loh ... fingerprint bukan hanya
   jarak antar candle", then "Buat galeri W4"): after the distances, 16 of the 55 labelled pictures with a last leg of 5
   bars or more were not a yes and no figure of the fingerprint says why (wedge_labels.py). W4 is 24 wedges of W2's pool
   drawn at random among those whose distances are sound (shortest leg at least 4 bars, last leg at least 5), none shown
   in W2 or W3, so the other figures vary freely; a refusal names its reason (W the wick of a point is too long, G the
   lines do not fit the points or the price cuts through them, S the lines do not converge, E the last low is odd, N no
   pattern for another reason, R unsure), so an error class without a figure gets a name. V1 and later (the user
   2026-12-19: "Galeri rising wedge dulu") are the same draw of RISING wedges, the mirror: the red level is the last low
   and the picture is cut at the first close below it. W5 and later (the user
   2026-12-19: "coba tarik sample lagi") are the same draw again, without any picture an earlier gallery showed.

   Gallery D1 (--tag D1; after the build of CP195, the user 2026-12-19 on CP196 (1): "B", Strict stays stricter): what the
   build adds and removes in the Strict profile, the pages' default. --before <candidates file of replay.ts made on the
   engine before the build, Strict, training set>. Added: a wedge the engine confirms now whose points no wedge
   confirmed before (16 pictures, falling and rising, cut at its breakout bar, the red line its level). Removed: a wedge
   confirmed before that no pattern on the same points confirms now (8 pictures, drawn as the old engine reported it).

   Gallery G1 (--tag G1; the user 2026-12-19: "Sampe sini latest good point, dibawah sini lo ngaco. Ini udah bener",
   with galleries W5 and V1): the engine rebuilt as those galleries were made; G1 is the engine's own output drawn the
   same way (12 falling and 12 rising wedges at random, Loose, none shown before; the lines as far as the bar the close
   left the wedge, the red level, cut at the breakout bar).

   Gallery U1 (--tag U1; the user 2026-12-19 after CP197: "Buat galeri U7"): the Loose wedges the bound U7 ends (the last
   point followed the price for more than 24 bars after the close left the wedge). --before <the Loose candidates file
   made before U7>. 16 pictures (10 falling, 6 rising) of wedges confirmed before that the engine now ends with U7's
   reason, drawn as they were reported: cut at the breakout bar, the red line the breakout level.

   Gallery S1 (--tag S1; CP96, the user 2026-12-19: "A", after AALI 1H, a rising wedge whose lines pass over a swing):
   the Loose wedges the engine finds only when a line may pass over swing points (consolidation.wedge.maxSkip = --skip,
   2 by default; points passed over stay inside the lines), on points no wedge had with maxSkip 0. 12 falling and 12
   rising at random, drawn as G1.

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/wedge_gallery.ts --out verification/chart_patterns/out/gallery_W1.html [--seed 5] [--stats] */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { rng } from './items.ts';
import { renderSvg } from './render.ts';
import { DATA_DIR, load, setOf, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const opt = (name: string, d = '') => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const target = opt('--out'), seed = Number(opt('--seed', '5')), statsOnly = process.argv.includes('--stats'), TAG = opt('--tag', 'W1');
if(!/^[WVDUGS][1-9]$/.test(TAG)) throw new Error('wedge_gallery: --tag W1 to W9 (W4 and later: a fresh random sample of sound distances), V1 to V9 (the same sample of rising wedges) or D1 to D9 (what the build adds and removes, with --before)');
const RUN = TAG[0] === 'U', DIFF = TAG[0] === 'D' || RUN, BEFORE = opt('--before');
if(DIFF && !BEFORE) throw new Error('wedge_gallery: --tag D1 needs --before <candidates file of the engine before the build>');
const SKIP = TAG[0] === 'S', BOTH = TAG[0] === 'G' || SKIP, RISING = TAG[0] === 'V', TYPE = RISING ? 'rising_wedge' : 'falling_wedge';
if(!target && !statsOnly) throw new Error('wedge_gallery: --out <file.html> (or --stats)');
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const K = FLAG_V0.consolidation, strict = { ...FLAG_V0, families: ['consolidation'] };
const open = (o: Partial<typeof K>) => ({ ...strict, consolidation: { ...K, ...o } });
const VARIANTS = { span: open({ minAnchorSpan: 0.2 }), converge: open({ minConverge: 0 }), steep: open({ maxDrift: 2 }) };
type Item = Pattern & { ticker: string; cls: string; sub: number; engine: string; why: string; cut?: number; lt?: number; level?: { from: number; price: number }; dist?: Record<string, number> };
const pools: Record<string, Item[]> = TAG === 'W1' ? { name: [], span: [], converge: [], steep: [], now: [] } : {};
/* W2: the cells, S (shortest leg) x X (bars between the upper line's two points); [S from, S to, X from, X to, pictures] */
const W3 = TAG === 'W3', W4 = BOTH || DIFF || RISING || Number(TAG.slice(1)) >= 4, OTHER_LEGS = 4, UPPER_APART = 15, SOUND_LEG = 4, SOUND_LAST_LEG = 5;
const seen = new Set<string>();                    // W4: the patterns the user already answered
if(W4) for(const t of (BOTH ? ['W2', 'W3', 'W4', 'W5', 'V1', 'D1', 'U1', 'G1', 'G2', 'G3', 'S1', 'S2', 'S3'] : RISING ? [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => 'V' + n) : ['W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'W9']).filter(t => t !== TAG)){ const f = path.join(OUT, 'wedge_gallery', `key-${t}.json`); if(fs.existsSync(f)) for(const x of JSON.parse(fs.readFileSync(f, 'utf8')).items) seen.add(x.ticker + ' ' + x.patternId) }
const CELLS: [number, number, number, number, number][] = W4 ? [[SOUND_LEG, 999, 0, 999, 24]] : W3 ? [4, 5, 6, 7, 8, 9, 10].map(d => [d, d, UPPER_APART, 999, d <= 8 ? 4 : 2]) : [
  [1, 1, 0, 999, 2], [2, 3, 0, 14, 3], [2, 3, 15, 20, 3], [2, 3, 21, 30, 3], [2, 3, 31, 999, 2],
  [4, 5, 0, 14, 3], [4, 5, 15, 20, 3], [4, 5, 21, 30, 3], [4, 5, 31, 999, 2],
  [6, 8, 0, 20, 3], [6, 8, 21, 30, 2], [6, 8, 31, 999, 1],
  [9, 12, 0, 30, 2], [9, 12, 31, 999, 1], [13, 999, 0, 999, 2]];
const loose = { ...FLAG_V0_LOOSE, families: ['consolidation'] }, WAIT = 60, reach = { same_bar: 0, later: 0, never: 0 };
const tally = { stocks: 0, strict_falling_wedge: 0, strict_descending_triangle_up: 0, descending_lower_leans_down: 0, of_those_converging_30: 0,
  expired_while_a_rule_fails: 0, of_those_hiding_a_twin_whose_rules_pass: 0 };
const tail = (id: string) => id.slice(id.indexOf(':') + 1);
const stocks = new Map<string, Stock>();
const WEDGES = new Set(['falling_wedge', 'rising_wedge']), NAME: Record<string, string> = { falling_wedge: 'Falling Wedge', rising_wedge: 'Rising Wedge' };
const old: (Pattern & { ticker: string })[] = DIFF ? JSON.parse(fs.readFileSync(BEFORE, 'utf8')).patterns.filter((p: Pattern) => p.times.confirmed !== null) : [];
const oldWedge = new Set(old.filter(p => WEDGES.has(p.type)).map(p => p.ticker + ' ' + tail(p.id)));
for(const { ticker } of manifest.tickers){
  const st = load(ticker); if(st.dropped) continue; stocks.set(ticker, st); tally.stocks++;
  if(DIFF){
    if(RUN){
      const ended = new Set((scanPatterns(st, loose).patterns as Pattern[]).filter(p => WEDGES.has(p.type) && p.times.confirmed === null && p.flags.deadReason === 'the last low ran on after the price left the wedge').map(p => tail(p.id)));
      for(const p of old) if(p.ticker === ticker && WEDGES.has(p.type) && ended.has(tail(p.id))){
        const side = p.anchors.filter(a => a.kind === (p.dir === 1 ? 'H' : 'L')), last = side[side.length - 1];
        (pools[`gone_${p.type}`] ??= []).push({ ...p, cls: 'run', sub: 0, engine: `${NAME[p.type]} · dibuang aturan 24 candle`, why: '', level: { from: last.index, price: last.price } });
      }
      continue;
    }
    const now = (scanPatterns(st, strict).patterns as Pattern[]).filter(p => p.times.confirmed !== null && !p.duplicateOf && setOf(p, st.T, manifest.split.test_from, strict.maxOutcomeBars).set === 'train');
    const kept = new Set(now.map(p => tail(p.id)));
    for(const p of now) if(WEDGES.has(p.type) && !oldWedge.has(ticker + ' ' + tail(p.id))){
      const side = p.anchors.filter(a => a.kind === (p.dir === 1 ? 'H' : 'L')), last = side[side.length - 1];
      (pools[`add_${p.type}`] ??= []).push({ ...p, ticker, cls: 'add', sub: 0, engine: `${NAME[p.type]} · BARU dilaporkan (aturan baru)`, why: '', level: { from: last.index, price: last.price } });
    }
    for(const p of old) if(p.ticker === ticker && WEDGES.has(p.type) && !kept.has(tail(p.id)))
      (pools[`gone_${p.type}`] ??= []).push({ ...p, cls: 'gone', sub: 0, engine: `${NAME[p.type]} · TIDAK LAGI dilaporkan (aturan baru)`, why: '' });
    continue;
  }
  if(TAG !== 'W1'){
    /* S: the wedges only a line passing over swing points finds (their tails unknown to the scan with maxSkip 0) */
    const KL = FLAG_V0_LOOSE.consolidation, skipCfg = { ...loose, consolidation: { ...KL, wedge: { ...KL.wedge, maxSkip: Number(opt('--skip', '2')) } } };
    const plainW = SKIP ? (scanPatterns(st, loose).patterns as Pattern[]).filter(p => WEDGES.has(p.type) && p.times.confirmed !== null) : [];
    const plain = SKIP ? new Set(plainW.map(p => tail(p.id))) : null;
    /* 'swap': a group (one direction, one last high) where maxSkip 0 already confirmed a wedge, now drawn on other points */
    const plainGroups = new Set(plainW.filter(p => !p.duplicateOf).map(p => p.dir + ' ' + p.anchors.filter(a => a.kind === (p.dir === 1 ? 'H' : 'L')).pop()!.index));
    for(const p of scanPatterns(st, SKIP ? skipCfg : loose).patterns as Pattern[]){
      if(plain && (plain.has(tail(p.id)) || !((p.fingerprint as Record<string, number>).skipped_points > 0))) continue;
      if((BOTH ? p.type !== 'falling_wedge' && p.type !== 'rising_wedge' : p.type !== TYPE) || p.times.confirmed === null || p.duplicateOf || setOf(p, st.T, manifest.split.test_from, loose.maxOutcomeBars).set !== 'train') continue;
      /* the rising wedge is the mirror: its breakout line is the lower one, its last point a high, its breakout a close BELOW the last low */
      const hs = p.anchors.filter(a => a.kind === (p.dir === 1 ? 'H' : 'L')), ls = p.anchors.filter(a => a.kind === (p.dir === 1 ? 'L' : 'H')), hi1 = hs[0], hi2 = hs[hs.length - 1], at = p.times.confirmed;
      let cut = -1;                                    // the user's breakout: the first close above the last high
      for(let u = at; u <= Math.min(st.C.length - 1, at + WAIT) && st.T[u] < manifest.split.test_from; u++){
        if(p.dir * (st.C[u] - hi2.price) > 0) { cut = u; break }
        if(p.dir * (st.C[u] - p.levels.invalidation) < 0) break;
      }
      if(cut < 0) { reach.never++; continue } reach[cut === at ? 'same_bar' : 'later']++;
      const legs = p.anchors.slice(1).map((a, i) => a.index - p.anchors[i].index), S = Math.min(...legs), X = hi2.index - hi1.index;
      const DE = legs[legs.length - 1], rest = Math.min(...legs.slice(0, -1));
      const sub = W4 ? (S >= SOUND_LEG && DE >= SOUND_LAST_LEG && !seen.has(ticker + ' ' + p.id) ? 0 : -1) : W3 ? (rest >= OTHER_LEGS ? CELLS.findIndex(([d, , x0]) => DE === d && X >= x0) : -1) : CELLS.findIndex(([s0, s1, x0, x1]) => S >= s0 && S <= s1 && X >= x0 && X <= x1);
      const dist: Record<string, number> = { last_leg: DE, shortest_leg: S, upper_points: X, lower_points: ls[ls.length - 1].index - ls[0].index, last_point_to_breakout: cut - p.anchors[p.anchors.length - 1].index, length_to_breakout: cut - p.anchors[0].index };
      legs.forEach((v, i) => { dist[`leg_${i + 1}`] = v });
      /* the bar the close left the wedge through its sloping line: the lines are drawn as far as that bar, as in W4, W5 and V1 */
      const bl = p.lines.find(l => l.role === (p.dir === 1 ? 'upper' : 'lower'))!; let lt = cut;
      for(let u = hi2.index + 1; u <= cut; u++) if(p.dir * (st.C[u] - (bl.a.price + bl.slope * (u - bl.a.index))) > 0) { lt = u; break }
      (pools[BOTH ? `g${p.dir}_${sub}` : `c${sub}`] ??= []).push({ ...p, ticker, cls: SKIP ? (plainGroups.has(p.dir + ' ' + hi2.index) ? 'swap' : 'new') : 'dist', sub, engine: (p.dir === -1 ? 'Rising' : 'Falling') + ' Wedge (profil Loose' + (SKIP ? ', garis melompati titik' : '') + ')', why: '', cut, lt, level: { from: hi2.index, price: hi2.price }, dist });
    }
    continue;
  }
  const train = (c: typeof strict) => (scanPatterns(st, c).patterns as Pattern[]).filter(p => setOf(p, st.T, manifest.split.test_from, c.maxOutcomeBars).set === 'train');   // the final-test period stays out
  const base = train(strict), confirmed = (ps: Pattern[]) => ps.filter(p => p.times.confirmed !== null && !p.duplicateOf);
  const had = new Set(confirmed(base).map(p => tail(p.id)));
  for(const p of confirmed(base)){
    const f = p.fingerprint as Record<string, number>;
    if(p.type === 'falling_wedge') { tally.strict_falling_wedge++; pools.now.push({ ...p, ticker, cls: 'now', sub: 0, engine: 'Falling Wedge', why: 'Dilaporkan mesin sekarang (profil Strict).' }) }
    if(p.type === 'descending_triangle_up'){
      tally.strict_descending_triangle_up++;
      if(f.lower_drift <= -0.03){
        tally.descending_lower_leans_down++; if(f.convergence >= K.minConverge) tally.of_those_converging_30++;
        pools.name.push({ ...p, ticker, cls: 'name', sub: f.lower_drift > -0.07 ? 0 : f.lower_drift > -0.11 ? 1 : 2, engine: 'Descending Triangle',
          why: 'Mesin membaca garis bawahnya datar (turun kurang dari 15% lebar pola), jadi menamainya triangle.' });
      }
    }
  }
  /* ERRORS M1301: a pattern listed as ended before its breakout while one of its rules fails, and the twins it hides */
  for(const p of base) if(p.times.confirmed === null && !p.duplicateOf && (p.stage === 'expired' || p.stage === 'failed') && p.checks.some(c => !c.pass)){
    tally.expired_while_a_rule_fails++;
    if(base.some(q => q.duplicateOf === p.id && q.checks.every(c => c.pass))) tally.of_those_hiding_a_twin_whose_rules_pass++;
  }
  for(const [cls, cfg] of Object.entries(VARIANTS)) for(const p of confirmed(train(cfg))){
    if(p.type !== 'falling_wedge' || had.has(tail(p.id))) continue;
    const f = p.fingerprint as Record<string, number>;
    if(cls === 'span'){ const s = Math.min(f.upper_anchor_span_share, f.lower_anchor_span_share); if(!(s < K.minAnchorSpan)) continue;
      pools.span.push({ ...p, ticker, cls, sub: s >= 0.3 ? 0 : 1, engine: 'tidak dilaporkan (profil Strict)', why: 'Ditolak satu aturan: dua titik pembentuk salah satu garis terlalu berdekatan dibanding panjang pola (kurang dari 40%).' }) }
    else if(cls === 'converge'){ if(!(f.convergence < K.minConverge)) continue;
      pools.converge.push({ ...p, ticker, cls, sub: f.convergence < 0.15 ? 0 : 1, engine: 'tidak dilaporkan (profil Strict)', why: 'Ditolak satu aturan: kedua garis hampir sejajar (menyempit kurang dari 30%).' }) }
    else { if(!(Math.max(Math.abs(f.upper_drift), Math.abs(f.lower_drift)) > K.maxDrift)) continue;
      pools.steep.push({ ...p, ticker, cls, sub: 0, engine: 'tidak dilaporkan (profil Strict)', why: 'Ditolak satu aturan: salah satu garis turun lebih dari 1,25 kali lebar pola (terlalu curam).' }) }
  }
}
const sizes = Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, { pool: v.length, by_sub: [0, 1, 2].map(s => v.filter(p => p.sub === s).length) }]));
console.log(JSON.stringify(DIFF ? { snapshot: manifest.snapshot_id, set: 'train', profile: RUN ? 'loose' : 'strict', pools: sizes } : TAG === 'W1' ? { snapshot: manifest.snapshot_id, set: 'train', before: manifest.split.test_from, ...tally, pools: sizes }
  : { snapshot: manifest.snapshot_id, set: 'train', before: manifest.split.test_from, stocks: tally.stocks, close_above_last_high: reach, cells: CELLS.map(([s0, s1, x0, x1, n], i) => ({ [W3 ? 'last_leg' : 'S']: [s0, s1], X: [x0, x1], pool: pools[`c${i}`]?.length ?? 0, shown: n })) }));
if(statsOnly) process.exit(0);

/* the sample: fixed seed, one stock at most once while a cell has another */
const r = rng(seed), picked: Item[] = [], used = new Set<string>();
const take = (cell: Item[], n: number) => { for(let i = 0; i < n && cell.length; i++){
  const fresh = cell.filter(p => !used.has(p.ticker)), from = fresh.length ? fresh : cell, p = from[Math.floor(r() * from.length)];
  cell.splice(cell.indexOf(p), 1); used.add(p.ticker); picked.push(p) } };
const cell = (cls: string, sub: number) => pools[cls].filter(p => p.sub === sub);
if(BOTH) { take(pools.g1_0 ?? [], 12); take(pools['g-1_0'] ?? [], 12) }
else if(RUN) { take(pools.gone_falling_wedge ?? [], 10); take(pools.gone_rising_wedge ?? [], 6) }
else if(DIFF) { take(pools.add_falling_wedge ?? [], 10); take(pools.add_rising_wedge ?? [], 6); take(pools.gone_falling_wedge ?? [], 4); take(pools.gone_rising_wedge ?? [], 4) }
else if(TAG !== 'W1') CELLS.forEach(([, , , , n], i) => take(pools[`c${i}`] ?? [], n));
else {
  for(const s of [0, 1, 2]) take(cell('name', s), 2);
  take(cell('span', 0), 3); take(cell('span', 1), 2);
  take(cell('converge', 0), 3); take(cell('converge', 1), 3);
  take(cell('steep', 0), 4); take(cell('now', 0), 3);
}
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }

/* the fingerprint shown: the shape's measures first, then the indicator values at the breakout bar. No outcome. */
const pct = (v: number) => `${(v * 100).toFixed(0)}%`, x2 = (v: number) => v.toFixed(2).replace('.', ','), whole = (v: number) => String(Math.round(v));
const FP: [string, string, (v: number) => string][] = [
  ['upper_drift', 'Garis atas: titik kedua lebih rendah (× lebar pola)', v => x2(-v)], ['lower_drift', 'Garis bawah: titik kedua lebih rendah (× lebar pola)', v => x2(-v)],
  ['convergence', 'Lebar menyempit sampai breakout', pct], ['formation_bars', 'Panjang pola (candle)', whole], ['points', 'Titik pembentuk (4 atau 5)', whole],
  ['upper_anchor_span_share', 'Rentang dua titik garis atas (bagian panjang pola)', pct], ['lower_anchor_span_share', 'Rentang dua titik garis bawah (bagian panjang pola)', pct],
  ['size_atr', 'Lebar pola (× ATR)', x2], ['size_pct', 'Lebar pola (bagian harga)', pct], ['longest_one_side_share', 'Harga paling lama di satu sisi (bagian pola)', pct],
  ['prior_move', 'Gerak 60 candle sebelum pola (× lebar; minus = turun)', x2], ['trend_vs_ema50_atr', 'Awal pola terhadap EMA50 (× ATR)', x2],
  ['volume_late_to_early', 'Volume paruh akhir / paruh awal pola', x2], ['bb_width_ratio', 'Lebar Bollinger di breakout / di awal pola', x2],
  ['rvol_at_ref', 'Volume relatif candle breakout', x2], ['breakout_distance_atr', 'Jarak tutup breakout di atas garis (× ATR)', x2], ['breakout_thrust_atr', 'Dorongan candle breakout (× ATR)', x2],
  ['close_location_at_ref', 'Letak tutup di dalam candle breakout', pct], ['adx_at_ref', 'ADX di breakout', whole], ['rsi_at_ref', 'RSI di breakout', whole], ['position_52w', 'Posisi dalam rentang 52 minggu', pct],
];
/* W2: the distances in bars first, then the shape's measures only (the indicator values of W1 belong to the engine's own breakout bar) */
const DIST: [string, string][] = [['shortest_leg', 'Jarak terpendek antara dua titik berurutan (candle)'], ['upper_points', 'Jarak dua titik garis atas (candle)'], ['lower_points', 'Jarak dua titik garis bawah (candle)'],
  ['leg_1', 'Titik 1 ke titik 2 (candle)'], ['leg_2', 'Titik 2 ke titik 3 (candle)'], ['leg_3', 'Titik 3 ke titik 4 (candle)'], ['leg_4', 'Titik 4 ke titik 5 (candle)'],
  ['last_point_to_breakout', 'Titik terakhir ke breakout (candle)'], ['length_to_breakout', 'Panjang pola sampai breakout (candle)']];
const SHAPE = new Set(['upper_drift', 'lower_drift', 'convergence', 'points', 'size_atr', 'size_pct', 'prior_move', 'trend_vs_ema50_atr']);
const shots: string[] = [], key: unknown[] = [], items: { id: string; dir: string; why: string; fp: [string, string][] }[] = [];
picked.forEach((p, i) => {
  const id = 'w' + String(i + 1).padStart(2, '0'), f = p.fingerprint as Record<string, number | null>;
  const cut = p.cut ?? (p.times.confirmed as number);
  shots.push(renderSvg(stocks.get(p.ticker)!, p.cut === undefined ? p : { ...p, times: { ...p.times, confirmed: cut } }, { lines: true, hideAfter: cut, after: 8, width: 640, height: 380, level: p.level, linesTo: p.cut === undefined ? undefined : p.lt ?? p.times.confirmed as number }));
  const rows = FP.filter(([k]) => (!p.dist || SHAPE.has(k)) && typeof f[k] === 'number' && Number.isFinite(f[k] as number)).map(([k, label, fmt]) => [label, fmt(f[k] as number)] as [string, string]);
  items.push({ id, dir: p.engine, why: p.why, fp: [...DIST.filter(([k]) => p.dist?.[k] !== undefined).map(([k, label]) => [label, String(p.dist![k])] as [string, string]), ...rows] });
  key.push({ id, ticker: p.ticker, type: p.type, patternId: p.id, class: p.cls, sub: p.sub, stage: p.stage, ...(p.dist ? { cell: CELLS[p.sub], distances: p.dist, cut_date_index: cut } : {}), fingerprint: f });
});
fs.mkdirSync(path.join(OUT, 'wedge_gallery'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'wedge_gallery', `key-${TAG}.json`), JSON.stringify({ tag: TAG, seed, snapshot_id: manifest.snapshot_id, pools: sizes, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const imgs: string[] = [];
for(let k = 0; k < shots.length; k += 12){
  const part = shots.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, i) => `<div id="g${i}" style="display:inline-block;line-height:0">${x}</div>`).join('') + '</body>');
  for(let i = 0; i < part.length; i++) imgs.push((await page.locator(`#g${i}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const BTN = W4 ? [['Y', DIFF || BOTH ? 'Ya, wedge' : RISING ? 'Ya, rising wedge' : 'Ya, falling wedge'], ['W', 'Bukan: sumbu titik terlalu panjang'], ['G', 'Bukan: garis tidak pas'], ['S', 'Bukan: tidak menyempit'], ['E', DIFF || BOTH ? 'Bukan: titik terakhir janggal' : RISING ? 'Bukan: puncak terakhir janggal' : 'Bukan: low terakhir janggal'], ['N', 'Bukan: alasan lain'], ['R', 'Ragu']]
  : [['Y', 'Ya, falling wedge'], ['T', 'Bukan: triangle'], ['S', 'Bukan: saluran turun'], ['N', 'Bukan pola'], ['R', 'Ragu']];
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri wedge (${TAG})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}
button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}
.done{background:#eefaf3;border-color:#9ad3b0}kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}
details{margin-top:10px;border:1px solid #e6e6e6;border-radius:8px;padding:8px 10px}summary{cursor:pointer;font-weight:600;min-height:28px}
table{border-collapse:collapse;width:100%;margin-top:6px}td{padding:4px 0;border-top:1px solid #f0f0f0}td:last-child{text-align:right;font-variant-numeric:tabular-nums;padding-left:12px;white-space:nowrap}#why{color:#6b6b6b;margin:6px 0 0}</style></head><body><main>
<h1>Galeri ${SKIP ? 'garis melompati titik,' : BOTH ? 'hasil mesin,' : RUN ? 'aturan 24 candle,' : DIFF ? 'perubahan' : RISING ? 'rising' : 'falling'} wedge (${TAG})</h1><p>${SKIP ? `${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025, profil Loose. Semua ini wedge BARU yang hanya ditemukan kalau garis boleh MELOMPATI titik ayun di tengah (seperti AALI 1 jam: garis atas dari puncak 4 Sep ke puncak 18 Sep, melewati puncak 10 Sep yang tetap di bawah garis). Mesin sekarang tidak melaporkannya. 12 falling dan 12 rising, acak. Dua garis hitam = garis pola, digambar sampai candle saat harga keluar dari wedge; titik biru = titik pembentuk garis (titik yang dilompati tidak diberi titik biru); garis merah = level breakout (puncak terakhir untuk falling, low terakhir untuk rising); segitiga ungu = candle pertama yang ditutup melewati garis merah. Chart berhenti di candle itu. Kalau garisnya tidak pas dengan cara mata Anda menariknya, pilih "garis tidak pas". Nilai dari bentuknya.` : BOTH ? `${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025. Ini HASIL MESIN SEKARANG (profil Loose), dibuat dengan cara yang sama seperti galeri W5 dan V1: 12 falling wedge dan 12 rising wedge, acak, tidak ada yang pernah Anda lihat. Dua garis hitam = garis pola, digambar sampai candle saat harga keluar dari wedge; titik biru = titik pembentuknya; garis merah = level breakout (puncak terakhir untuk falling, low terakhir untuk rising); segitiga ungu = candle pertama yang ditutup melewati garis merah. Chart berhenti di candle itu. Nilai dari bentuknya.` : RUN ? `${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025, profil Loose. Semua ini wedge yang kemarin masih dilaporkan dan SEKARANG DIBUANG oleh aturan baru: sesudah harga tutup di luar garis miring wedge, titik terakhir masih terus mengikuti harga lebih dari 24 candle. Dua garis hitam = garis pola; titik biru = titik pembentuknya; garis merah = level breakout (puncak terakhir untuk falling, low terakhir untuk rising); segitiga ungu = candle breakout. Chart berhenti di candle itu. Pertanyaannya: menurut mata Anda, apakah ini wedge yang layak dilaporkan? Jawaban Ya berarti aturan 24 candle salah membuangnya. Nilai dari bentuknya.` : DIFF ? `${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025, profil Strict (bawaan halaman). Ini yang berubah karena aturan wedge baru. Judul tiap gambar menyebut: BARU dilaporkan (dulu tidak dikenali sebagai wedge, sekarang ya) atau TIDAK LAGI dilaporkan (dulu wedge, sekarang dibuang). Dua garis hitam = garis pola; titik biru = titik pembentuknya; segitiga ungu = candle breakout; garis merah (hanya di gambar BARU) = level breakout, yaitu puncak terakhir (falling) atau low terakhir (rising). Chart berhenti di candle breakout. Untuk SEMUA gambar pertanyaannya sama: menurut mata Anda, apakah ini wedge yang layak dilaporkan? Jadi di gambar TIDAK LAGI, jawaban "Ya" berarti mesin salah membuangnya. Nilai dari bentuknya.` : RISING ? `${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025. Semuanya rising wedge menurut mesin (profil Loose): dua garis yang sama-sama naik dan makin menyempit, lalu harga turun. Diambil acak di antara yang jarak antar titiknya sudah wajar. Dua garis hitam = garis pola; titik biru = titik pembentuknya; garis merah = low terakhir (level breakdown); segitiga ungu = candle pertama yang ditutup di bawah garis merah. Chart berhenti di candle itu. Kalau bukan rising wedge, pilih alasannya (alasan lain atau ragu: tulis di kotak catatan). Nilai dari bentuknya.` : TAG === 'W1' ? `${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025. Falling wedge = dua garis yang sama-sama turun dan makin menyempit, lalu harga ditutup di atas garis atas. Dua garis hitam = garis pola menurut mesin; titik biru = titik pembentuknya; segitiga ungu = candle breakout. Chart berhenti di candle breakout. Isinya: pola yang sekarang dinamai Descending Triangle padahal garis bawahnya agak turun, pola yang sekarang ditolak oleh satu aturan saja, dan beberapa falling wedge yang sudah dilaporkan. Nilai dari bentuknya.` : `${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025. Semuanya falling wedge menurut mesin (profil Loose), ${W4 ? 'diambil acak di antara yang jarak antar titiknya sudah wajar.' : 'dipilih supaya jarak antar titiknya beragam: dari titik yang sangat berdekatan sampai yang berjauhan.'} Dua garis hitam = garis pola; titik biru = titik pembentuknya; garis merah = puncak terakhir (level breakout); segitiga ungu = candle pertama yang ditutup di atas garis merah. Chart berhenti di candle itu. ${W4 ? 'Kalau bukan falling wedge, pilih alasannya (alasan lain atau ragu: tulis di kotak catatan).' : ''}${W3 ? 'Di galeri ini yang beragam adalah jarak dari puncak terakhir ke low terakhir (4 sampai 10 candle); titik lain berjarak wajar.' : ''} ${W4 ? 'Yang dicari: apa lagi, selain jarak, yang membuat sebuah wedge tidak layak.' : 'Yang dicari: seberapa dekat titik-titiknya boleh berada supaya masih layak disebut falling wedge.'} Nilai dari bentuknya.`}</p>
<div class="card"><div id="hd" style="font-weight:600;margin-bottom:6px"></div><img id="im" alt="chart"><div style="margin-top:10px;font-weight:600">Apakah ini ${DIFF || BOTH ? '' : RISING ? 'rising ' : 'falling '}wedge yang layak dilaporkan?</div>
<div class="row">${BTN.map(([v, t], n) => `<button data-v="${v}" class="grow ans">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" placeholder="Catatan untuk gambar ini (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items.map((x, i) => ({ id: x.id, dir: x.dir, img: imgs[i] })))},KEY='cp-wedge-${TAG}',TAG='${TAG}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.ans')];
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
console.log(JSON.stringify({ tag: TAG, items: items.length, classes: picked.map(p => p.cls + p.sub).sort().join(' '), kb: Math.round(html.length / 1024), file: target }));
