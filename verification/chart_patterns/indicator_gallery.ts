/* EXEC-CHART-PATTERNS CP130 (the user 2026-12-23: "indikator lain juga"; "hanya galery wedge dan top / bottom pattern ya"):
   the pictures that answer indicator_study.py. No indicator refused the wrong pictures at a price worth paying, but how far
   the breakout closes beyond the 20-bar average (ATR, `ema20_ref`) followed the user's eye on wedges: of those the
   Loose limits pass, 77 of 78 at 2.4 or more were accepted and 58 of 78 at 1.8 or less. Half the pictures here are weak breakouts (1.8 or less), half
   strong ones (2.4 or more), in a random order; the page does not say which (the key does), so the answers stay blind.
     --family wedge     the final test set (breakouts from test_from on; reports/final_test.md read its outcomes
                        once, no answer or limit ever came from it): it confirms the wedge's figure.
                        These answers never set a limit (the key says set: test; the labels builder leaves them out).
     --family reversal  double and triple tops and bottoms from the training set, none shown before: there no indicator
                        separated and only four wrong pictures are left, so more answers come first.
   The Strict profile (the pages' default), the engine of the working tree, each picture cut at its breakout bar.

     --rest <seed>      the stocks the gallery of that seed did not draw from (I1: seed 31): the final test period with
                        pictures of stocks never shown, for the next check of the engine (I2, CP132)
     --plain            no weak and strong halves: whatever the engine reports, at random, as the pages would show it

     --changed <n>      with --plain, what CP140 changed is judged on its own: n wedges now shown by another drawing than
                        the first one found, n that are reported only since a wedge's size counts its first low, the rest
                        (24 - 2n) as before (I5, CP141)

     --tidy <n>         with --plain, what CP142 and CP144 changed: n wedges now shown by another drawing than with no
                        tolerance at the lines (wedge.lineTol 0), and of the rest half carry the mark tidy, half have
                        their longest distance at least UNEVEN times the shortest (I6, CP145)

     --tall <n>         with --plain, the height of a wedge against the slope of its floor (the flatter of its two lines; I7,
                        CP147): n wedges at least --tall-from ATR tall whose floor moves at most --flat-to of the opening
                        height over the wedge, and of the rest half as tall with a floor that slopes more, half lower with
                        a floor as flat. Nothing in a picture tells its part

     --first <n>        with --plain, the share of a wedge's length its first swing takes (the bars from its first point to
                        its second, against the bars inside; I9, CP151): up to n wedges at least --long-from ATR tall (as
                        --tall-from when not given) on a floor that moves at most --flat-to whose first swing takes at
                        least --first-from (a third) of the wedge; of the rest half at least --tall-from ATR tall on such a
                        floor with a shorter first swing, half as tall with as long a first swing on a floor that slopes
                        more. (I9 was drawn while the engine held such wedges to a height, with that limit off; the
                        engine holds them to none since it returned to the checkpoint, CP153)

     --close <n>        with --family reversal --plain, the triples by their closer pair of tops or bottoms (R8, CP154, the
                        user on R7 r23), from every stock of the set: up to n triples whose closer pair stands at most
                        --close-to bars apart (8), up to --near (n) whose closer pair is further apart yet under the
                        engine's own limit for the last pair
                        (reversal.minSeparation), and the rest triples with every pair at that limit or over

     --thirds <figure>  with --family reversal --plain, the triples the engine shows by one figure of their fingerprint (R9,
                        CP160: time_symmetry, the shorter of the two distances between neighbouring tops or bottoms against
                        the longer, after the user's sketch on R8), from every stock of the set: the triples not shown
                        before are parted into three equal parts by that figure and a third of the pictures comes from
                        each, so the page is what the engine shows and the low and the high end are both there.
                        `ema20_e` is no fingerprint figure: the close at the last top or bottom against its 20-bar
                        average, in ATR, as indicator_figures.ts reads it (R11, CP162)

     --again <list>     pictures answered before, drawn again by the engine as it is, to be judged again (I8, CP148): a list
                        of gallery and picture, "S1:w20,K1:k01". Each is read from its key (stock, pattern id, the bar it was
                        cut at); a picture the limits refuse today is still drawn (the wedge's limits opened; for a
                        double or triple the limits of reversal_open.ts, R10, CP161). The key says which earlier picture
                        each one is (`again`): its new answer stands for the old one (reversal_labels.ts leaves the old out)

     --triples <n>      with --plain, n of the pictures are triples (one in twenty by chance: R7, CP137)

     --picks <file>     with --family reversal: the pictures a list names, [{ ticker, patternId, cut, class }], each drawn as
                        --again draws one (the limits the answers set opened, so a picture the limits refuse is drawn too),
                        yet as new pictures: nothing stands for an earlier answer. For pictures a judge other than the
                        engine's limits chose (R12, CP166: the agent's own eye on triple-top candidates, the user
                        2026-12-24: "kasih ke saya untuk saya validasi apakah menurut mata kamu pattern tersebut indeed
                        triple top"). The key keeps each picture's class; the page does not show it
     --by rule          with --picks: the list was drawn by figures alone, not by an eye (R13, CP166: what the limits would
                        let through with the R12 answers in, in three bands of the move before); the page says so

     --set test         with --family reversal: the final test period (breakouts from test_from on), from every stock,
                        for the close of the fine-tune (F1, CP155). The key says set: test and the tag starts with F;
                        reversal_labels.ts keeps these answers out of the labels, so they never set a limit

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/indicator_gallery.ts --family wedge --tag I1 --out verification/chart_patterns/out/gallery_I1.html [--seed 5] */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { F } from '../../apps/edge-bff/terminal/src/calc/indicators.ts';
import { rng } from './items.ts';
import { firstBar } from './replay.ts';
import { openedReversal } from './reversal_open.ts';
import { renderSvg } from './render.ts';
import { DATA_DIR, load, setOf, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const opt = (name: string, d = '') => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const FAMILY = opt('--family'), WEDGE = FAMILY === 'wedge', TAG = opt('--tag'), target = opt('--out'), seed = Number(opt('--seed', '5')), REST = opt('--rest'), PLAIN = process.argv.includes('--plain'), TRIPLES = Number(opt('--triples', '0')), CHANGED = Number(opt('--changed', '0')), TIDY = Number(opt('--tidy', '0')), UNEVEN = 3, AGAIN = opt('--again'), PICKS = opt('--picks'), BY_RULE = opt('--by') === 'rule', SECOND = process.argv.includes('--second'), TALL = Number(opt('--tall', '0')), TALL_FROM = Number(opt('--tall-from', '8')), FLAT_TO = Number(opt('--flat-to', '0.25')), FIRST = Number(opt('--first', '0')), FIRST_FROM = Number(opt('--first-from', String(1 / 3))), LONG_FROM = Number(opt('--long-from', String(TALL_FROM))), THIRDS = opt('--thirds'), CLOSE = Number(opt('--close', '0')), CLOSE_TO = Number(opt('--close-to', '8')), NEAR = Number(opt('--near', String(CLOSE)));
if(!TAG || !target || !['wedge', 'reversal'].includes(FAMILY)) throw new Error('indicator_gallery: --family wedge|reversal --tag <tag> --out <file.html>');
const TEST = WEDGE || opt('--set') === 'test';
if(!WEDGE && TEST !== /^F\d+$/.test(TAG)) throw new Error('indicator_gallery: a double or triple gallery of the final test period has a tag F<n>, and only that one (reversal_labels.ts keeps F tags out of the labels)');
const FOLDER = WEDGE ? 'wedge_gallery' : 'reversal_gallery', SET = TEST ? 'test' : 'train', WEAK = 1.8, STRONG = 2.4, PER = 12;
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8')), cfg = { ...FLAG_V0, families: [WEDGE ? 'consolidation' : 'reversal'] };
const NAME: Record<string, string> = WEDGE ? { falling_wedge: 'Falling Wedge', rising_wedge: 'Rising Wedge' }
  : { double_bottom: 'Double Bottom', double_top: 'Double Top', triple_bottom: 'Triple Bottom', triple_top: 'Triple Top' };
const seen = new Set<string>();
for(const f of fs.existsSync(path.join(OUT, FOLDER)) ? fs.readdirSync(path.join(OUT, FOLDER)) : []) if(/^key-.*\.json$/.test(f) && f !== `key-${TAG}.json`)
  for(const x of JSON.parse(fs.readFileSync(path.join(OUT, FOLDER, f), 'utf8')).items ?? []) for(const id of [x.patternId, x.A_id, x.B_id]) if(x.ticker && id) seen.add(x.ticker + ' ' + id);
const r = rng(seed);
type Item = Pattern & { ticker: string; slot?: string; from?: string; profile?: string; group: string; floorFall: number | null; firstLeg: number | null; legShare: number | null; closer?: number | null; redrawn: boolean; grown: boolean; moved: boolean; offset: number; ema20_ref: number; sma50_e: number | null; third?: number | null; lt: number; way?: number };
const pools: Record<string, Item[]> = {}, stocks = new Map<string, Stock>(), count: Record<string, number> = { weak: 0, middle: 0, strong: 0 };
/* only the bars a set needs: the test set from 450 bars before it (the engine's longest look back), the training set up to
   its end; a random half of the stocks is far more than 24 pictures need */
const shuffled = (draw: () => number): string[] => manifest.tickers.map((x: { ticker: string }) => [draw(), x.ticker] as [number, string]).sort((a: [number, string], b: [number, string]) => a[0] - b[0]).map((x: [number, string]) => x[1]);
/* --close reads every stock: a triple with two tops or bottoms a few bars apart is rare (6 in a random half, R8) */
if(SECOND && (WEDGE || AGAIN || PICKS || !cfg.reversal.tripleSecond)) throw new Error('indicator_gallery: --second draws the triples the engine shows by its second way: --family reversal, no --again or --picks, and a profile that has one');
const tickers = AGAIN || PICKS ? [] : REST ? shuffled(rng(Number(REST))).slice(150) : CLOSE || THIRDS || SECOND || (TEST && !WEDGE) ? shuffled(r) : shuffled(r).slice(0, 150);
for(const ticker of tickers){
  const all = load(ticker); if(all.dropped) continue;
  const split = all.T.findIndex(t => t >= manifest.split.test_from); if(split < 0) continue;
  const a = TEST ? Math.max(0, split - 450) : 0, b = TEST ? all.T.length : split;
  const st: Stock = { ...all, T: all.T.slice(a, b), O: all.O.slice(a, b), H: all.H.slice(a, b), L: all.L.slice(a, b), C: all.C.slice(a, b), V: all.V.slice(a, b) };
  stocks.set(ticker, st);
  const atr = F.atr(all, {}).atr, e20 = F.ema(all, { length: 20 }).ema, s50 = F.sma(all, { length: 50 }).sma;
  const away = (s: (number | null)[], i: number, d: number) => typeof s[i] === 'number' && typeof atr[i] === 'number' && (atr[i] as number) > 0 ? d * (all.C[i] - (s[i] as number)) / (atr[i] as number) : null;
  const found = scanPatterns(st, cfg).patterns as Pattern[];
  /* the triples the first way reads (config.ts tripleSecond; the user 2026-12-24): one that is not among them is shown by
     the second way, and its key says so (`way`), so its answer sets the second way's limits only (reversal_labels.ts) */
  const firstWay = WEDGE || !cfg.reversal.tripleSecond ? null : new Set((scanPatterns(st, { ...cfg, reversal: { ...cfg.reversal, tripleSecond: null } }).patterns as Pattern[]).filter(x => x.times.confirmed !== null).map(x => x.id));
  /* the drawings shown when any close past a line counts as outside it (before CP142) */
  const strictLine = TIDY ? new Set((scanPatterns(st, { ...cfg, consolidation: { ...cfg.consolidation, wedge: { ...cfg.consolidation.wedge, lineTol: 0 } } }).patterns as Pattern[]).filter(x => !x.duplicateOf).map(x => x.id)) : null;
  for(const p of found){
    /* every drawing of this wedge: one shown before under another drawing is not a new picture */
    const same = p.duplicateOf ? [] : found.filter(x => x === p || x.duplicateOf === p.id);
    if(!NAME[p.type] || p.times.confirmed === null || p.duplicateOf || same.some(x => seen.has(ticker + ' ' + x.id)) || setOf(p, st.T, manifest.split.test_from, cfg.maxOutcomeBars).set !== SET) continue;
    const cut = p.times.confirmed, far = p.anchors.filter(x => x.role !== 'lead_in' && x.kind === (p.dir === 1 ? 'L' : 'H') && x.index < cut).map(x => x.index), v = away(e20, cut + a, p.dir);
    if(v === null) continue;
    const group = v <= WEAK ? 'weak' : v >= STRONG ? 'strong' : 'middle'; count[group]++;
    /* the drawing shown before CP140: five points before four, then the first seen, then the fewest points passed over */
    const rank = (x: Pattern) => [x.anchors.length === 5 ? 0 : 1, x.times.firstSeen, x.fingerprint.skipped_points ?? 0], before = (x: Pattern, y: Pattern) => { const m = rank(x), n = rank(y); for(let i = 0; i < 3; i++) if(m[i] !== n[i]) return (m[i] as number) - (n[i] as number); return 0 };
    const redrawn = WEDGE && same.filter(x => x.type === p.type && x.times.confirmed === cut).sort(before)[0] !== p; if(redrawn) count.redrawn = (count.redrawn ?? 0) + 1;
    /* reported only since the size counts the first low: between the two highs alone it stays under the limit */
    const lows = p.anchors.filter(x => x.kind === (p.dir === 1 ? 'L' : 'H')), first = p.anchors[0], up = p.lines.find(l => l.role === (p.dir === 1 ? 'upper' : 'lower'));
    const Z = (p.fingerprint.size_pct as number) * Math.abs(lows[0].price), size = up && first === lows[0] ? Math.max(Z, p.dir * (up.a.price + up.slope * (first.index - up.a.index) - first.price)) : Z;
    const grown = WEDGE && (p.fingerprint.size_atr as number) * Z / size < cfg.consolidation.wedge.minHeightAtr; if(grown) count.grown = (count.grown ?? 0) + 1;
    const moved = strictLine !== null && !strictLine.has(p.id), gap = p.fingerprint.gap_ratio ?? null; if(moved) count.moved = (count.moved ?? 0) + 1;
    /* the floor: the line the wedge leans on (a falling wedge's lower line). floor_fall: how far it moves over the wedge, a share
       of the opening height; first_leg_share: the first high against the first low, a share of the whole range of the wedge */
    const side = (role: string) => { const q = p.lines.find(l => l.role === role); return q ? (x: number) => p.dir * (q.a.price + q.slope * (x - q.a.index)) : null }, lineU = side(p.dir === 1 ? 'upper' : 'lower'), lineD = side(p.dir === 1 ? 'lower' : 'upper');
    const own = p.anchors.filter(x => x.role !== 'lead_in'), x0 = own[0].index, x1 = x0 + ((p.fingerprint.bars_inside as number) ?? 0), h1 = own.find(x => x.kind === (p.dir === 1 ? 'H' : 'L')), l1 = own.find(x => x.kind === (p.dir === 1 ? 'L' : 'H'));
    let top = -Infinity, bot = Infinity; for(let x = x0; x <= x1 && x < st.T.length; x++){ top = Math.max(top, p.dir === 1 ? st.H[x] : -st.L[x]); bot = Math.min(bot, p.dir === 1 ? st.L[x] : -st.H[x]) }
    const floorFall = WEDGE && lineU && lineD ? (lineD(x0) - lineD(x1)) / (lineU(x0) - lineD(x0)) : null, firstLeg = h1 && l1 && top > bot ? Math.abs(h1.price - l1.price) / (top - bot) : null;
    const tall = (p.fingerprint.size_atr as number) >= TALL_FROM, level = floorFall !== null && floorFall <= FLAT_TO;
    /* the first swing: the bars from the wedge's first point to its second, a share of the bars inside */
    const legShare = own.length > 1 && x1 > x0 ? (own[1].index - x0) / (x1 - x0) : null, long = legShare !== null && legShare >= FIRST_FROM;
    /* a triple's closer pair: the fewest bars between two neighbouring tops or bottoms */
    const ext = p.anchors.filter(x => x.role.startsWith('extreme')), closer = ext.length > 2 ? Math.min(...ext.slice(1).map((x, i) => x.index - ext[i].index)) : null;
    /* --thirds: a figure of the fingerprint, or ema20_e, the close at the last top or bottom against the 20-bar average
       in ATR (indicator_figures.ts `ema20_e`: R11, CP162) */
    const third = !THIRDS ? null : THIRDS === 'ema20_e' ? away(e20, Math.max(...far) + a, p.dir) : typeof p.fingerprint[THIRDS] === 'number' ? p.fingerprint[THIRDS] as number : null;
    const way = firstWay !== null && p.type.startsWith('triple') && !firstWay.has(p.id) ? 2 : 1;
    const cell = SECOND ? (way === 2 ? 'second' : 'middle') : THIRDS ? (closer !== null && third !== null ? 'triple' : 'middle') : CLOSE ? (closer === null ? 'middle' : closer <= CLOSE_TO ? 'close' : closer < cfg.reversal.minSeparation ? 'near' : 'apart') : FIRST ? (floorFall === null || legShare === null ? 'middle' : level && long ? ((p.fingerprint.size_atr as number) >= LONG_FROM ? 'long_flat' : 'middle') : !tall ? 'middle' : level ? 'short_flat' : long ? 'long_sloped' : 'middle') : TALL ? (floorFall === null ? 'middle' : tall && level ? 'tall_flat' : tall ? 'tall_sloped' : level ? 'low_flat' : 'middle') : TIDY ? (moved ? 'moved' : p.flags.tidy ? 'tidy' : gap !== null && gap >= UNEVEN ? 'uneven' : 'middle') : CHANGED ? (grown ? 'grown' : redrawn ? 'redrawn' : 'as_before') : TRIPLES ? (p.type.startsWith('triple') ? 'triple' : 'double') : PLAIN ? 'any' : group;
    if(cell === 'middle') continue;
    let lt = cut;
    if(WEDGE) lt = Math.min(cut, p.anchors[0].index + (p.fingerprint.bars_inside as number));   // the bar the price left the wedge, as the engine read it
    (pools[`${cell} ${p.dir}`] ??= []).push({ ...p, ticker, group: TALL || FIRST || CLOSE || THIRDS || SECOND ? cell : group, floorFall, firstLeg, legShare, closer, redrawn, grown, moved, offset: a, ema20_ref: v, sma50_e: away(s50, Math.max(...far) + a, p.dir), third, lt, way });
  }
}
/* --thirds: the triples in three equal parts by the figure, tops and bottoms kept apart inside each part */
const cuts: number[] = [];
if(THIRDS){
  const all = [...(pools['triple 1'] ?? []), ...(pools['triple -1'] ?? [])].sort((x, y) => (x.third as number) - (y.third as number));
  delete pools['triple 1']; delete pools['triple -1'];
  all.forEach((p, i) => { const g = i < all.length / 3 ? 'low' : i < 2 * all.length / 3 ? 'mid' : 'high'; p.group = g; (pools[`${g} ${p.dir}`] ??= []).push(p) });
  if(all.length >= 3) cuts.push(all[Math.ceil(all.length / 3) - 1].third as number, all[Math.ceil(2 * all.length / 3) - 1].third as number);
}
console.log(JSON.stringify({ snapshot: manifest.snapshot_id, set: SET, stocks: stocks.size, breakouts: count, pools: Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, v.length])) }));
const picked: Item[] = [], used = new Set<string>();
/* --again: the picture by its key, on the bars up to the bar it was cut at, as the engine draws that pattern today */
if(AGAIN || PICKS){
  if(PICKS && (WEDGE || AGAIN)) throw new Error('indicator_gallery: --picks goes with --family reversal and without --again');
  const w = cfg.consolidation.wedge, opened = { ...cfg, consolidation: { ...cfg.consolidation, wedge: { ...w, minHeightAtr: 0, minBars: 1, maxBars: 5000, minOpenWidth: 0, maxOneSide: 1, containTol: 1, minLastLeg: 0, minAnchorSpan: 0, minConverge: 0,
    maxDrift: 20, minLegBars: 1, minLastLegBars: 1, maxLastLowAbove: 5, maxWaitBars: 500, maxWaitShare: 5000, maxEmptyRun: 1 } } };
  /* a double or triple: the limits its answers set, opened; then the same of Loose, for a picture of a Loose gallery
     (R1 to R3) that Strict does not read even so. The key keeps which profile found it (reversal_labels.ts reads it) */
  const tries: [typeof cfg, string][] = WEDGE ? [[cfg, 'strict'], [opened, 'strict']] : [[cfg, 'strict'], [openedReversal(cfg), 'strict'], [openedReversal({ ...FLAG_V0_LOOSE, families: cfg.families }), 'loose']];
  type Named = { ticker: string; patternId: string; cut?: number; cut_date_index?: number; class?: string };
  const named: [string, Named | undefined][] = PICKS ? (JSON.parse(fs.readFileSync(PICKS, 'utf8')) as Named[]).map((x, n) => [`pick${n}`, x])
    : AGAIN.split(',').map(ref => { const [tag, old] = ref.split(':'); return [ref, (JSON.parse(fs.readFileSync(path.join(OUT, FOLDER, `key-${tag}.json`), 'utf8')).items as (Named & { id: string })[]).find(x => x.id === old)] });
  for(const [ref, it] of named){
    if(!it) throw new Error(`indicator_gallery: ${ref} is in no key`);
    if(PICKS && seen.has(it.ticker + ' ' + it.patternId)) throw new Error(`indicator_gallery: ${ref} was shown before`);
    const all = load(it.ticker), f = firstBar(all.T, it.patternId), c = it.cut_date_index ?? it.cut, a = Math.max(0, f - 450), b = Math.min(all.T.length, typeof c === 'number' && c >= f ? c + 1 : f + 700);
    const st: Stock = { ...all, T: all.T.slice(a, b), O: all.O.slice(a, b), H: all.H.slice(a, b), L: all.L.slice(a, b), C: all.C.slice(a, b), V: all.V.slice(a, b) };
    const hit = tries.map(([k, name]) => ({ name, p: (scanPatterns(st, k).patterns as Pattern[]).find(x => x.id === it.patternId) })).find(x => x.p), p = hit?.p;
    if(!p) throw new Error(`indicator_gallery: ${ref} is not found by the engine`);
    const cut = p.times.confirmed ?? st.T.length - 1;
    stocks.set(ref, st);
    picked.push({ ...p, times: { ...p.times, confirmed: cut }, ticker: it.ticker, slot: ref, ...(PICKS ? {} : { from: ref }), profile: hit!.name, group: PICKS ? it.class ?? 'pick' : 'again', floorFall: null, firstLeg: null, legShare: null, redrawn: false, grown: false, moved: false, offset: a, ema20_ref: 0, sma50_e: null, lt: Math.min(cut, p.anchors[0].index + ((p.fingerprint.bars_inside as number) ?? 0)) });
  }
}
const nLong = Math.min(FIRST, (pools['long_flat 1']?.length ?? 0) + (pools['long_flat -1']?.length ?? 0));
const size = (c: string) => (pools[`${c} 1`]?.length ?? 0) + (pools[`${c} -1`]?.length ?? 0), nClose = Math.min(CLOSE, size('close')), nNear = Math.min(NEAR, size('near'));
const parts: [string, number][] = SECOND ? [['second', 2 * PER]] : THIRDS ? [['low', 2 * PER / 3], ['mid', 2 * PER / 3], ['high', 2 * PER / 3]] : CLOSE ? [['close', nClose], ['near', nNear], ['apart', 2 * PER]] : FIRST ? [['long_flat', nLong], ['short_flat', Math.ceil((2 * PER - nLong) / 2)], ['long_sloped', Math.floor((2 * PER - nLong) / 2)]] : TALL ? [['tall_flat', TALL], ['tall_sloped', PER - TALL / 2], ['low_flat', PER - TALL / 2]] : TIDY ? [['moved', TIDY], ['tidy', PER - TIDY / 2], ['uneven', PER - TIDY / 2]] : CHANGED ? [['redrawn', CHANGED], ['grown', CHANGED], ['as_before', 2 * (PER - CHANGED)]] : TRIPLES ? [['double', 2 * PER - TRIPLES], ['triple', TRIPLES]] : PLAIN ? [['any', 2 * PER]] : [['weak', PER], ['strong', PER]];
/* never two pictures of one stock over the same bars: the engine can report one double or triple twice, with another bar
   as its neckline point (ERRORS M1311; R8 drew such a pair before this) */
const span = (p: Item) => [p.offset + p.anchors[0].index, p.offset + (p.times.confirmed ?? p.anchors[p.anchors.length - 1].index)];
const clash = (p: Item) => picked.some(q => q.ticker === p.ticker && span(p)[0] <= span(q)[1] && span(q)[0] <= span(p)[1]);
for(const [group, many] of parts) for(let i = 0; i < many && (!CLOSE || picked.length < 2 * PER); i++){   // up and down in turn, one stock once where it can
  const cell = [pools[`${group} ${i % 2 ? 1 : -1}`], pools[`${group} ${i % 2 ? -1 : 1}`]].find(c => c?.some(p => !clash(p))); if(!cell) break;
  const free = cell.filter(p => !clash(p)), fresh = free.filter(p => !used.has(p.ticker)), from = fresh.length ? fresh : free, p = from[Math.floor(r() * from.length)];
  cell.splice(cell.indexOf(p), 1); used.add(p.ticker); picked.push(p) }
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }
const svgs: string[] = [], key: unknown[] = [], items: { id: string; dir: string }[] = [], letter = WEDGE ? 'i' : 'r';
picked.forEach((p, i) => {
  const id = letter + String(i + 1).padStart(2, '0'), cut = p.times.confirmed as number, hs = p.anchors.filter(x => x.kind === (p.dir === 1 ? 'H' : 'L')), hi2 = hs[hs.length - 1];
  svgs.push(renderSvg(stocks.get(p.slot ?? p.ticker)!, p, { lines: true, hideAfter: cut, after: 8, width: 640, height: 380, ...(WEDGE ? { level: { from: hi2.index, price: hi2.price }, linesTo: p.lt } : {}) }));
  items.push({ id, dir: NAME[p.type] + (TIDY && p.flags.tidy ? ' · tanda RAPI' : '') });   // the mark as a page would show it (the user 2026-12-23: "coba pasang tanda rapi dan kirimkan lagi sample")
  key.push({ id, ticker: p.ticker, type: p.type, class: p.group, again: p.from ?? null, ...(p.profile ? { profile: p.profile } : {}), ...(p.way === 2 ? { way: 2 } : {}), redrawn: p.redrawn, grown: p.grown, moved: p.moved, tidy: p.flags.tidy ?? null, gap_ratio: p.fingerprint.gap_ratio ?? null, floor_fall: p.floorFall, first_leg_share: p.firstLeg, first_swing_bars_share: p.legShare, closer_pair_bars: p.closer ?? null, ...(typeof p.third === 'number' ? { third: Number(p.third.toFixed(3)) } : {}), patternId: p.id, cut: cut + p.offset, ema20_ref: p.ema20_ref, sma50_e: p.sma50_e, fingerprint: p.fingerprint, checks: p.checks });
});
fs.mkdirSync(path.join(OUT, FOLDER), { recursive: true });
fs.writeFileSync(path.join(OUT, FOLDER, `key-${TAG}.json`), JSON.stringify({ tag: TAG, seed, profile: 'strict', set: SET, snapshot_id: manifest.snapshot_id, ...(PICKS ? { chosen_by: BY_RULE ? 'rule' : 'eye' } : {}), ...(THIRDS ? { thirds: THIRDS, thirds_up_to: cuts } : {}), items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const imgs: string[] = [];
for(let k = 0; k < svgs.length; k += 12){
  const part = svgs.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, j) => `<div id="g${j}" style="display:inline-block;line-height:0">${x}</div>`).join('') + '</body>');
  for(let j = 0; j < part.length; j++) imgs.push((await page.locator(`#g${j}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const BTN = WEDGE ? [['Y', 'Ya, wedge'], ['G', 'Bukan: garis tidak pas'], ['S', 'Bukan: tidak menyempit'], ['O', 'Bukan: pola lain'], ['N', 'Bukan pola'], ['R', 'Ragu']]
  : [['Y', 'Ya, layak'], ['P', 'Bukan: titik salah'], ['L', 'Bukan: neckline salah'], ['O', 'Bukan: pola lain'], ['N', 'Bukan pola'], ['R', 'Ragu']];
const WHAT = WEDGE ? 'wedge' : 'double / triple top-bottom', ASK = WEDGE ? 'Apakah ini wedge yang layak dilaporkan?' : PICKS ? 'Apakah ini pola yang benar dan layak dilaporkan?' : 'Apakah pola yang disebut mesin ini layak dilaporkan?';
const MARKS = WEDGE ? 'Dua garis hitam = garis pola, digambar sampai candle saat harga keluar dari wedge; titik biru = titik pembentuk; garis merah = level breakout; segitiga ungu = candle breakout.'
  : 'Titik biru = titik pembentuk pola; garis hitam = neckline (level breakout); segitiga ungu = candle breakout.';
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri ${WHAT} (${TAG})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}
textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}.done{background:#eefaf3;border-color:#9ad3b0}
kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Galeri ${WHAT} (${TAG})</h1><p>${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian${PICKS && BY_RULE ? ', sebelum 2025, tidak ada yang pernah Anda lihat. Gambar-gambar ini dipilih oleh ANGKA saja (bukan mata AI, bukan batas Strict yang sekarang) dan sengaja campuran: sebagian menurut angka kuat, sebagian lemah. Nilai apa adanya; yang lemah memang diharapkan Anda tolak.' : PICKS ? ', sebelum 2025, tidak ada yang pernah Anda lihat. Gambar-gambar ini BUKAN hasil batas mesin Strict: dipilih oleh mata AI sendiri dari kandidat yang bisa dibaca mesin dengan batas dibuka.' : AGAIN ? '. Semua gambar ini pernah Anda nilai di galeri sebelumnya; di sini digambar ulang oleh mesin terbaru. Nilai lagi seperti melihatnya pertama kali: jawaban baru menggantikan jawaban lama.' : `, ${WEDGE ? 'tahun 2025 ke atas (set ujian akhir): belum pernah dipakai untuk mengatur batas' : 'sebelum 2025'}, tidak ada yang pernah Anda lihat. Ini hasil mesin terbaru di branch, profil Strict.${SECOND ? ' Semua gambar ini triple yang BARU terbaca lewat jalur kedua: pola yang lebih kecil atau lebih rapat dari batas biasa, tetapi didahului gerakan besar. Tanpa jalur kedua, tidak satu pun dari gambar ini dilaporkan.' : ''}`} ${MARKS} Chart berhenti di candle breakout. Nilai dari bentuknya.${WEDGE ? '' : ' Jawaban "Ragu" dihitung menolak untuk profil Strict (keputusan Anda 24 Des 2026).'}${TIDY ? ' Tanda RAPI di judul = jarak antartitik (A ke C, B ke D, C ke E) hampir sama panjang; tanda ini tidak menolak apa pun.' : ''}</p>
<div class="card"><div id="hd" style="font-weight:600;margin-bottom:6px"></div><img id="im" alt="chart"><div style="margin-top:10px;font-weight:600">${ASK}</div>
<div class="row">${BTN.map(([v, t], n) => `<button data-v="${v}" class="grow ans">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" placeholder="Catatan untuk gambar ini (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items.map((x, i) => ({ id: x.id, dir: x.dir, img: imgs[i] })))},KEY='cp-ind-${TAG}',TAG='${TAG}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.ans')];
try{A=JSON.parse(localStorage.getItem(KEY)||'{}');N=JSON.parse(localStorage.getItem(KEY+'-n')||'{}')}catch(e){}
function text(){return TAG+' '+ITEMS.filter(x=>A[x.id]).map(x=>x.id+'='+A[x.id]).join(' ')+ITEMS.filter(x=>N[x.id]).map(x=>'\\n'+x.id+': '+N[x.id]).join('')}
function show(){const it=ITEMS[i];$('hd').textContent=(i+1)+' / '+ITEMS.length+' · ${PICKS && BY_RULE ? 'kandidat' : PICKS ? 'AI menyebut ini' : 'mesin menyebut ini'}: '+it.dir;$('im').src='data:image/jpeg;base64,'+it.img;
 for(const b of B)b.classList.toggle('on',A[it.id]===b.dataset.v);$('nt').value=N[it.id]||'';$('pv').disabled=i===0;$('nx').disabled=i===ITEMS.length-1||!A[it.id];
 $('ta').value=text();const all=ITEMS.every(x=>A[x.id]);$('fin').classList.toggle('done',all);$('ft').textContent=all?'Selesai. Salin teks ini lalu tempel ke chat:':'Jawaban Anda (terisi sendiri)'}
function ans(v){A[ITEMS[i].id]=v;try{localStorage.setItem(KEY,JSON.stringify(A))}catch(e){}if(i<ITEMS.length-1){i++;show()}else{show();$('fin').scrollIntoView({behavior:'smooth'});$('ta').focus();$('ta').select()}}
for(const b of B)b.onclick=()=>ans(b.dataset.v);$('pv').onclick=()=>{if(i>0){i--;show()}};$('nx').onclick=()=>{if(i<ITEMS.length-1){i++;show()}};
$('nt').oninput=()=>{const v=$('nt').value.trim();if(v)N[ITEMS[i].id]=v;else delete N[ITEMS[i].id];try{localStorage.setItem(KEY+'-n',JSON.stringify(N))}catch(e){}$('ta').value=text()};
document.addEventListener('keydown',e=>{if(e.target===$('nt'))return;const b=B[Number(e.key)-1];if(b)ans(b.dataset.v)});
$('cp').onclick=async()=>{$('ta').focus();$('ta').select();try{await navigator.clipboard.writeText($('ta').value);$('msg').textContent='Tersalin.'}catch(e){$('msg').textContent='Teks sudah terpilih: tekan Ctrl+C / Cmd+C.'}};
const first=ITEMS.findIndex(x=>!A[x.id]);i=first<0?ITEMS.length-1:first;show();</script></main></body></html>`;
fs.writeFileSync(target, html);
console.log(JSON.stringify({ tag: TAG, items: items.length, kb: Math.round(html.length / 1024), file: target }));
