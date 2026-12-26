/* EXEC-CHART-PATTERNS CP174 (the user 2026-12-24: "continuation patternnya itu seperti kepala cangkul ... Ada 2 kepala
   cangkul dan ada yang straight out horizontal", "pattern ini lebih diperuntukkan untuk buy on pullback", "A adalah
   panjang cankulnya dan X adalah seberapa dalam pullbacknya"; a blade too short is refused and the signal comes while the
   pause forms, CP173): gallery P1, the first look at the hoe INSIDE its pause.

   The pole is the engine's own, and the engine has two readers of it; half the pictures come from each, so that the
   answers say which one is a hoe's handle (the reader is kept in the key, not shown):
     flag   poles.ts scanPoles: the flags' pole (pole.ts findPole, Strict: at most maxPoleBars bars, at least minPoleEff
            straight), the one the user judged in the pole gallery of 2026-12-15
     move   wave.ts, the continuation box's pole (CP115: from the start of the whole move, no straightness rule), read
            with the box's own rules opened so that every pole is reported
   The engine's files are not touched. After the pole's end the blade is walked
   bar by bar while it lives: no close beyond the pole's end (it went on) and no low at or beyond the pole's start (the
   pole is undone), at most wave.box.maxBoxBars bars. At a bar t of the blade:
     A      t minus the pole's end, in bars; a_ratio = A over the pole's bars
     X      the blade's deepest point under the pole's end, as a share of the pole's height
     lean   the slope of the blade's closes over its span, in poles (wave.ts boxSlope, read at t + 1); level while its
            size is at most the profile's wave.box.maxBoxSlope, slanting when it leans further against the pole
   A bar is left out when the engine's own rule on bars without a range fails there (maxStillShare, from the pole's start).
   One state a pole and a cell, at most KEEP states a cell (a random sample of them); 24 pictures: 2 readers x 3 lengths
   (a_ratio 0.1-0.3, 0.3-0.8, 0.8-2) x 4 depths (X 0.05-0.25, 0.25-0.45, 0.45-0.65, 0.65-0.95), the form level or slanting
   in turn where the cell has both. The grid is the sample's design, spread evenly over A and X so that the answers can
   place a limit anywhere in it; it is not a limit, and nothing of it enters the engine.
   Training set only: the pole, the cut and the blade's end are all before the dataset's test_from. Each picture is cut
   at t; nothing after it is drawn. The key (stock, bars, figures, what the blade did after, what the engine of today
   reports at t) is written to out/pullback_gallery/key-<tag>.json, outside Git.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/pullback_gallery.ts --tag P1 --out verification/chart_patterns/out/gallery_P1.html \
       [--sets idx_1h_300,idx_4h_300,idx_1d_300] [--seed 5] [--stocks 0]

   --engine (gallery P2, CP176; the user 2026-12-24 on HYPEUSDT 15m: "ini yang saya maksud 1 dan 2 harusnya ter-detect"):
   the pictures are the continuations the ENGINE shows inside their pause, by its own reading (wave.ts, the reading of a
   pole of pole.ts and a correction of any shape, id ending :ltf; Strict), not a grid over poles: every bar at which the
   engine's events say that reading is shown (forming or awaiting) is a state, with the same A, X and lean. The cells: the
   class (stocks, crypto) x 4 lengths x 3 depths. The lengths' edges are the engine's own: the first bar it shows a
   correction (wave.minBars + 1), the first bar the engine before CP175 had dropped it (wave.box.minBoxBars + 1), the last
   bar it shows one (wave.maxBars + 1), and the geometric middle of each span; the depths are thirds of the pole. Each
   picked picture is checked against the engine itself at its cut (bars up to the cut only): the reading is shown there
   and is no duplicate; with --old <a checkout of the engine before the change> the key also holds whether that engine
   showed it. --states-out <file> writes the states of the sets read and stops; --states-in <files> draws from them (the
   sets are read in several processes).

   --around (galleries P3 and P4, CP177 to CP180): the pictures lie around the limit of the blade's length
   (wave.minReach of Strict, derived from the answers): the engine is read with that one limit opened, and the pictures
   are spread over four bands of the correction's reach, two under the limit and two over it (0.4, 0.7, 1, 1.3 and 1.6
   times the limit), by three kinds of reach (mostly bars, both, mostly depth: thirds of the angle between the two), so
   that the next answers test the limit where it stands. The reach is the engine's (CP182): the correction's bars over
   the pole's bars and how far the last close is below the pole's end over the pole's height. Gallery P3 was drawn with
   the first figure of that limit (the correction's bars over the pole's bars alone, by three depths) and P4 with the
   second (the depth to the pause's lowest low), before CP179 and CP182 replaced them.

   --listed (gallery P5, CP184; the user 2026-12-24: "kasih saya HTML baru kira-kira seperti apa yang mesin tersebut
   bisa detect untuk continuation ini"): what the engine of this checkout lists as a Continuation, as a page would see
   it at a random moment: both readings (the box and main's), Strict, every rule on. Of every listed continuation one
   bar it is shown at, at random; the pictures are drawn from them with a chance in proportion to how many bars each
   is shown (nothing is spread or chosen by a figure), 12 a class of market, the class's timeframes in equal shares,
   one stock a picture. A picture is kept only when the whole engine, read on the bars up to its cut alone, lists that
   reading as shown and not as a duplicate; the pole is the one that reading states.

   --listed --poles (gallery T1, CP185; the user 2026-12-24 on P5: three poles "kurang oke karna zig zag", "khusus
   untuk continuation kita build separte engine to detect pole specific for continuation"): the question is the pole
   alone. The poles of the continuations the engine lists (both readers, each pole once), spread over three lengths of
   the pole (under 15 bars, 15 to 49, 50 and more) and four bands of how straight its closes run (the R2 of the closes
   on time: under 0.6, to 0.75, to 0.9, above), a picture a cell and class; the spread is the sample's design and no
   limit of the engine. The picture is the listed continuation at one bar it is shown at, as in --listed.
   With --cm <x> (gallery T2, CP186) the poles are spread instead around x, the figure the answers of P5 and T1 point
   at: the largest move of the closes against the pole inside it, in average true ranges of the 14 bars up to the
   pole's start (bands at 0.4, 0.7, 0.85, 1, 1.2, 1.6 and 3 times x; two pictures a band and class), so that the next
   answers test that figure where it would stand.

   --outcomes-out <file> (CP180): for every pole of the sets read, with that limit opened, how its correction ended and
   the figures at each bar it was shown (the correction's bars over the pole's and its depth over the pole's height),
   for measuring how often a continuation shown at a given reach goes on (--part test: the poles that start in the
   dataset's test period, read on the whole series; nothing is drawn from them); and at the bar Strict first shows it, what the
   bars up to it say (the pole's height and speed in average ranges, the pause's volume against the pole's, the pause's
   lean, the move before the pole, where the last close sits between the pause's low and the pole's end, how long ago
   the low was, the last bar's direction), for finding what tells a pause that goes on.

       ... pullback_gallery.ts --engine --tag P2 --out verification/chart_patterns/out/gallery_P2.html \
         --sets idx_1h_300,idx_4h_300,idx_1d_300,binance_15m_40,binance_30m_40,binance_1h_40,binance_4h_40 [--old <dir>] */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0 as SHIPPED, scanPatterns, scanPoles } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { rng } from './items.ts';
import { everyBar, loadFrom, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const opt = (name: string, d = '') => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const TAG = opt('--tag', 'P1'), target = opt('--out'), seed = Number(opt('--seed', '5')), SETS = opt('--sets', 'idx_1h_300,idx_4h_300,idx_1d_300').split(','), ONLY = Number(opt('--stocks', '0'));
const ENGINE = process.argv.includes('--engine'), OLD_DIR = opt('--old'), STATES_OUT = opt('--states-out'), STATES_IN = opt('--states-in');
const TESTPART = opt('--part') === 'test', LISTED = process.argv.includes('--listed'), POLES = process.argv.includes('--poles');
/* --listed --kinds <cut>,<whole>,<main> (gallery P6, CP188): how many pictures of each kind: the box reading on a pole its own reader cut, the box reading on the whole move, main's reading */
const KINDS = opt('--kinds') ? opt('--kinds').split(',').map(Number) : null;
/* --listed --quads <blade over pole>,<depth>,<per cell> (gallery T4, CP190): only box readings on a cut pole, spread over
   four cells: the blade at the cut at least <blade over pole> times the red pole's bars or not, the pullback at least
   <depth> of the red pole or not; <per cell> pictures a cell. The question is which pole is right (the red one or the
   whole move). The two values are the sample's design, no limit of the engine */
const QUADS = opt('--quads') ? opt('--quads').split(',').map(Number) : null;
/* --redraw <tag,...> (gallery Q1, CP204 (4), ERRORS M1328): the box readings of galleries already judged, drawn again as
   the engine reads them now: the breakout line at the level a close must pass (the box's highest high), not at the
   pole's end, and X from that level. Only the pictures whose line or X differs from what was shown; each item of the
   key names the picture it was (`from`). It reads the keys, never new bars of the test period, and its answers judge
   the drawing: they set no limit (set redraw) */
/* --listed --pause <from>,<to> (gallery L1, CP207 (a)): only main's reading, at the bars its pause has lasted <from> to
   <to> bars since the pole's end: the pauses the box refuses, listed past wave.maxBars since ERRORS M1326 and never judged */
const PAUSE = opt('--pause') ? opt('--pause').split(',').map(Number) : null;
const REDRAW = opt('--redraw') ? opt('--redraw').split(',') : null;
const POLE_BARS = [1, 15, 50, Infinity], POLE_R2 = [0, 0.6, 0.75, 0.9, 1.0001];
const CM = Number(opt('--cm', '0')), CMB = [0.4, 0.7, 0.85, 1, 1.2, 1.6, 3].map(x => x * CM);
/* the final test period (each dataset's test_from on) is read for two things only: the outcomes' counts (--outcomes-out),
   and ONE kind of picture, the final-test gallery of what the engine lists (--listed, a tag F<n>; CP191): its key says
   set test and its answers never set a limit (scripts/chart_pattern_limits.py pullback_items refuses them) */
const FINAL = TESTPART && LISTED && /^F\d+$/.test(TAG);
if(TESTPART && !FINAL && (target || STATES_OUT || !opt('--outcomes-out'))) throw new Error('pullback_gallery: --part test only measures outcomes (--outcomes-out) or draws the final-test gallery (--listed --tag F<n>): no other picture is drawn from the test period');
if(!target && !STATES_OUT && !TESTPART) throw new Error('pullback_gallery: --out <file.html> (or --states-out <file.json>)');
const FLAG_V0 = everyBar(SHIPPED);                                        // the crypto sets are of 15 and 30 minutes (CP214)
const box = FLAG_V0.wave.box, LEVEL = box.maxBoxSlope;
/* --engine: the continuation reader alone, Strict; the lengths' edges from the profile (the header) */
const AROUND = process.argv.includes('--around'), LIMIT = FLAG_V0.wave.minReach, OUTCOMES = opt('--outcomes-out');
const SHOWS = (AROUND || OUTCOMES ? { ...FLAG_V0, wave: { ...FLAG_V0.wave, minReach: 0 } } : FLAG_V0) as typeof FLAG_V0;
const WAVE = { ...SHOWS, families: ['wave'] } as typeof FLAG_V0;
const SHARES = [0.4, 0.7, 1, 1.3, 1.6].map(x => x * LIMIT);
const A0 = FLAG_V0.wave.minBars + 1, A1 = box.minBoxBars + 1, A2 = FLAG_V0.wave.maxBars + 1;
const BARS = [A0, Math.round(Math.sqrt(A0 * A1)), A1, Math.round(Math.sqrt(A1 * A2)), A2 + 1], THIRDS = [0, 1 / 3, 2 / 3, 1];
/* the pole as the Strict box reading finds it; the box's own rules opened (they are what the answers will set) */
const OPEN = { ...FLAG_V0, families: ['wave'], wave: { ...FLAG_V0.wave, box: { ...box, minBoxBars: 1, minBoxPole: 0, maxBoxDepth: 1, maxBoxSlope: 20, minTouchTop: 0, minTouchBottom: 0 } } };
const LENGTHS = [0.1, 0.3, 0.8, 2], DEPTHS = [0.05, 0.25, 0.45, 0.65, 0.95], MIN_BARS = 3, KEEP = 300;
const bandOf = (edges: number[], v: number) => edges.findIndex((e, k) => k < edges.length - 1 && v >= e && v < edges[k + 1]);
type Src = 'flag' | 'move' | 'engine';
type Form = 'level' | 'slant' | 'rise';
type Cls = 'stock' | 'crypto';
interface State { src: Src; set: string; tf: string; ticker: string; dir: 1 | -1; l0: number; h1: number; known: number; poleBars: number; t: number; A: number; ratio: number; X: number; lean: number; form: Form; len: number;
  end: 'went_on' | 'undone' | 'too_long' | 'other'; endAt: number; depth?: number; cls?: Cls; id?: string; key?: number; cm?: number;
  /* --listed --kinds (gallery P6, CP188): whether the box reading's pole is cut from the whole move (a hint at collection, the fact at the cut), and the whole move */
  cutHint?: boolean; kind?: 'cut' | 'whole' | 'main'; whole?: { bars: number; price: number };
  /* a box reading: the breakout level the engine reports at the cut (real price), and with --redraw the picture it was */
  level?: number; from?: string }

/** the blade's lean at the cut t, as wave.ts boxSlope reads it one bar later (the closes after the pole's end up to t;
    only up to the blade's low when that low comes in its second half) */
function leanAt(cl: (x: number) => number, h1: number, t: number, lowAt: number, P: number): number {
  const a = h1 + 1, u = t + 1, half = a + (u - a) / 2, end = lowAt >= a && lowAt < u && lowAt >= half ? lowAt + 1 : u, n = end - a;
  if(n < 3) return 0;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for(let x = a; x < end; x++){ const k = x - a; sx += k; sy += cl(x); sxx += k * k; sxy += k * cl(x) }
  return (n * sxy - sx * sy) / (n * sxx - sx * sx) * n / P;
}

let listedBars = 0, pauseBars = 0;                                          // --pause: the bars any continuation is listed, and those of the pauses asked
const outcomes: { set: string; d: number; pb: number; end: string; n: number; sig: Record<string, number> | null; sh: number[][] }[] = [];
/** the average true range over 14 bars at each bar (the bars up to it), for the outcome figures */
const ATRS = new WeakMap<Stock, number[]>();
function atrOf(s: Stock): number[] {
  let a = ATRS.get(s); if(a) return a;
  a = []; let sum = 0; const tr: number[] = [];
  for(let i = 0; i < s.C.length; i++){ tr.push(i ? Math.max(s.H[i] - s.L[i], Math.abs(s.H[i] - s.C[i - 1]), Math.abs(s.L[i] - s.C[i - 1])) : s.H[i] - s.L[i]); sum += tr[i]; if(i >= 14) sum -= tr[i - 14]; a.push(sum / Math.min(i + 1, 14)) }
  ATRS.set(s, a); return a;
}
const r = rng(seed + (STATES_OUT ? [...SETS.join(',')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7) : 0)), stocks = new Map<string, Stock>(), cells = new Map<string, { list: State[]; seen: number }>(), counts = { poles: 0, states: 0 };
const manifests: Record<string, { snapshot_id: string; test_from: string; timeframe: string; cls: Cls }> = {};
const stockOf = (set: string, ticker: string) => stocks.get(`${set}|${ticker}`) ?? stocks.set(`${set}|${ticker}`, loadFrom(path.join(HERE, 'datasets', set), ticker)).get(`${set}|${ticker}`)!;
if(STATES_IN) for(const file of STATES_IN.split(',')){
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  Object.assign(manifests, doc.manifests); counts.poles += doc.counts.poles; counts.states += doc.counts.states;
  for(const [k, c] of doc.cells as [string, { list: State[]; seen: number }][]){ const had = cells.get(k) ?? cells.set(k, { list: [], seen: 0 }).get(k)!; had.list.push(...c.list); had.seen += c.seen }
}
for(const set of STATES_IN || REDRAW ? [] : SETS){
  const dir = path.join(HERE, 'datasets', set), man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const cls: Cls = String(man.source ?? '').includes('Binance') ? 'crypto' : 'stock';
  manifests[set] = { snapshot_id: man.snapshot_id, test_from: man.split.test_from, timeframe: man.timeframe, cls };
  const tickers: string[] = man.tickers.map((x: { ticker: string }) => x.ticker);
  for(const ticker of ONLY ? tickers.slice(0, ONLY) : tickers){
    const s = loadFrom(dir, ticker);
    if(s.dropped || s.C.length < 300) continue;
    const cutN = s.T.findIndex(k => k >= man.split.test_from), n = TESTPART ? (cutN < 0 ? 0 : s.C.length) : cutN < 0 ? s.C.length : cutN;
    if(n < 300) continue;
    const bars = { T: s.T.slice(0, n), O: s.O.slice(0, n), H: s.H.slice(0, n), L: s.L.slice(0, n), C: s.C.slice(0, n), V: s.V.slice(0, n) };
    const seenPole = new Set<string>();
    const walk = (src: Src, d: 1 | -1, i0: number, price0: number, i1: number, price1: number, known: number) => {
      if(seenPole.has(`${src}|${d}|${i0}|${i1}`)) return;
      seenPole.add(`${src}|${d}|${i0}|${i1}`);
      const lo = (x: number) => d === 1 ? s.L[x] : -s.H[x], cl = (x: number) => d * s.C[x];
      const top = d * price1, base = d * price0, P = top - base, poleBars = i1 - i0;
      if(!(P > 0) || poleBars < 1) return;
      /* the walk: every bar the blade lives; its end read to the end of the training bars */
      const alive: { t: number; X: number; lean: number }[] = [];
      let low = Infinity, lowAt = -1, end: State['end'] | null = null, endAt = -1, still = 0;
      for(let x = i0; x <= i1; x++) if(s.H[x] === s.L[x]) still++;
      for(let t = i1 + 1; t < n; t++){
        if(s.H[t] === s.L[t]) still++;
        if(lo(t) < low){ low = lo(t); lowAt = t }
        if(low <= base){ end = 'undone'; endAt = t; break }
        if(cl(t) > top){ end = 'went_on'; endAt = t; break }
        if(t - i1 > box.maxBoxBars){ end = 'too_long'; endAt = t; break }
        if(t >= known && t - i1 >= MIN_BARS && still / (t - i0 + 1) <= FLAG_V0.maxStillShare) alive.push({ t, X: (top - low) / P, lean: leanAt(cl, i1, t, lowAt, P) });
      }
      if(end === null || !alive.length) return;                          // the blade is still open at the training set's end: its label is not known
      counts.poles++;
      /* one state a pole, a form and a length: a random one of its bars there */
      const pick = new Map<string, { t: number; X: number; lean: number; seen: number }>();
      for(const q of alive){
        const len = bandOf(LENGTHS, (q.t - i1) / poleBars), depth = bandOf(DEPTHS, q.X);
        const form: Form | null = Math.abs(q.lean) <= LEVEL ? 'level' : q.lean < 0 ? 'slant' : null;
        if(len < 0 || depth < 0 || !form) continue;
        const k = `${src}|${len}|${depth}|${form}`, had = pick.get(k), seen = (had?.seen ?? 0) + 1;
        if(!had || r() < 1 / seen) pick.set(k, { ...q, seen }); else had.seen = seen;
      }
      for(const [k, q] of pick){
        const [, len, depth, form] = k.split('|');
        const st: State = { src, set, tf: man.timeframe, ticker, dir: d, l0: i0, h1: i1, known, poleBars, t: q.t, A: q.t - i1, ratio: (q.t - i1) / poleBars, X: q.X, lean: q.lean,
          form: form as Form, len: Number(len), depth: Number(depth), end, endAt };
        const cell = cells.get(k) ?? cells.set(k, { list: [], seen: 0 }).get(k)!; cell.seen++; counts.states++;
        if(cell.list.length < KEEP) cell.list.push(st); else { const j = Math.floor(r() * cell.seen); if(j < KEEP) cell.list[j] = st }
      }
    };
    if(ENGINE && LISTED){
      /* what a page lists: every continuation of either reading, at the bars its events say it is shown */
      const evs = new Map<string, { t: number; type: string; stage: string; detail?: string }[]>();
      const res = scanPatterns(bars, WAVE), cutIds = new Set(res.patterns.filter(p => !p.id.includes(':ltf') && Number(p.fingerprint.pole_whole_bars) > Number(p.fingerprint.pole_bars)).map(p => p.id));
      for(const e of res.events) if(e.id.startsWith('continuation_')) (evs.get(e.id) ?? evs.set(e.id, []).get(e.id)!).push(e);
      const at = new Map(s.T.slice(0, n).map((k, i) => [k, i])), KL = s.T[0].length, poleSeen = new Set<string>();
      for(const [id, list] of evs){
        const shown: number[] = []; let end: State['end'] = 'other', endAt = n - 1;
        for(let k = 0; k < list.length; k++){
          const e = list[k], next = list[k + 1]?.t ?? n;
          if(e.type === 'confirmed'){ end = 'went_on'; endAt = e.t; break }
          if(e.type === 'outcome' || e.type === 'dead'){ end = e.detail === 'the pole is undone' ? 'undone' : e.detail === 'correction too long' ? 'too_long' : (e.detail ?? '').startsWith('breakout while a rule fails') ? 'went_on' : 'other'; endAt = e.t; break }
          if(e.stage === 'forming' || e.stage === 'awaiting') for(let t = e.t; t < next; t++) shown.push(t);
        }
        if(TESTPART){
          /* the final test period's own patterns only: the pole starts on or after test_from (as the outcomes' counts) */
          const rest0 = id.slice(id.indexOf(':') + 1), p0 = at.get(rest0.slice(0, KL));
          if(p0 === undefined || p0 < cutN) continue;
        }
        if(PAUSE){
          const rest = id.slice(id.indexOf(':') + 1), i1 = at.get(rest.slice(KL + 1, 2 * KL + 1));
          if(i1 === undefined) throw new Error(`pullback_gallery: cannot read the pole of ${id} (${set} ${ticker})`);
          const all = shown.splice(0); listedBars += all.length;
          if(id.includes(':ltf')) shown.push(...all.filter(t => t - i1 >= PAUSE[0] && t - i1 <= PAUSE[1]));
          pauseBars += shown.length;
        }
        if(!shown.length) continue;
        if(POLES){
          /* the pole of this reading (its id names the pole's two ends), once a stock; its length and how straight its closes run */
          const rest = id.slice(id.indexOf(':') + 1), i0 = at.get(rest.slice(0, KL)), i1 = at.get(rest.slice(KL + 1, 2 * KL + 1));
          if(i0 === undefined || i1 === undefined || !(i1 > i0)) throw new Error(`pullback_gallery: cannot read the pole of ${id} (${set} ${ticker})`);
          if(poleSeen.has(`${i0}|${i1}`)) continue;
          poleSeen.add(`${i0}|${i1}`);
          let sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0; const m = i1 - i0 + 1;
          for(let x = i0; x <= i1; x++){ const k = x - i0, y = s.C[x]; sx += k; sy += y; sxx += k * k; sxy += k * y; syy += y * y }
          const den = (m * sxx - sx * sx) * (m * syy - sy * sy), r2 = den > 0 ? (m * sxy - sx * sy) ** 2 / den : 0;
          /* the largest move of the closes against the pole inside it, in the average true range at the pole's start */
          const dd = id.startsWith('continuation_up:') ? 1 : -1, a0 = atrOf(s)[i0]; let run = -Infinity, back = 0;
          for(let x = i0; x <= i1; x++){ run = Math.max(run, dd * s.C[x]); back = Math.max(back, run - dd * s.C[x]) }
          const cm = a0 > 0 ? back / a0 : 0, len = CM ? bandOf(CMB, cm) : bandOf(POLE_BARS, i1 - i0), band = CM ? 0 : bandOf(POLE_R2, r2);
          if(len < 0 || band < 0) continue;
          counts.poles++; counts.states++;
          const k = `${cls}|${len}|${band}`, cell = cells.get(k) ?? cells.set(k, { list: [], seen: 0 }).get(k)!; cell.seen++;
          const st: State = { src: 'engine', set, tf: man.timeframe, ticker, dir: id.startsWith('continuation_up:') ? 1 : -1, l0: i0, h1: i1, known: -1, poleBars: i1 - i0, t: shown[Math.floor(r() * shown.length)], A: 0, ratio: 0, X: 0, lean: 0, form: 'level', len, depth: band, end, endAt, cls, id, cm };
          if(cell.list.length < KEEP) cell.list.push(st); else { const j = Math.floor(r() * cell.seen); if(j < KEEP) cell.list[j] = st }
          continue;
        }
        counts.poles++; counts.states += shown.length;
        /* one bar of its shown life at random; drawn later with a chance in proportion to that life (a weighted
           reservoir: the largest keys r^(1/weight) are kept) */
        const t = shown[Math.floor(r() * shown.length)], key = Math.pow(r(), 1 / shown.length), k = `${cls}|${set}`;
        const cell = cells.get(k) ?? cells.set(k, { list: [], seen: 0 }).get(k)!; cell.seen += shown.length;
        cell.list.push({ src: 'engine', set, tf: man.timeframe, ticker, dir: id.startsWith('continuation_up:') ? 1 : -1, l0: -1, h1: -1, known: -1, poleBars: 0, t, A: 0, ratio: 0, X: 0, lean: 0, form: 'level', len: 0, depth: 0, end, endAt, cls, id, key, cutHint: cutIds.has(id) });
        if(cell.list.length > KEEP){ let m = 0; for(let j = 1; j < cell.list.length; j++) if(cell.list[j].key! < cell.list[m].key!) m = j; cell.list.splice(m, 1) }
      }
    } else if(ENGINE){
      /* the engine's own reading: every bar its events say a short reading is shown, to the reading's end */
      const at = new Map(s.T.slice(0, n).map((k, i) => [k, i])), KL = s.T[0].length, evs = new Map<string, { t: number; type: string; stage: string; detail?: string }[]>();
      for(const e of scanPatterns(bars, WAVE).events) if(e.id.includes(':ltf')) (evs.get(e.id) ?? evs.set(e.id, []).get(e.id)!).push(e);
      for(const [id, list] of evs){
        const d: 1 | -1 = id.startsWith('continuation_up:') ? 1 : -1, rest = id.slice(id.indexOf(':') + 1), i0 = at.get(rest.slice(0, KL)), i1 = at.get(rest.slice(KL + 1, 2 * KL + 1));
        if(i0 === undefined || i1 === undefined || !(i1 > i0)) throw new Error(`pullback_gallery: cannot read the pole of ${id} (${set} ${ticker})`);
        if(TESTPART && i0 < cutN) continue;                                 // the test period's own poles only
        const lo = (x: number) => d === 1 ? s.L[x] : -s.H[x], cl = (x: number) => d * s.C[x], top = d === 1 ? s.H[i1] : -s.L[i1], base = lo(i0), P = top - base;
        if(!(P > 0)) throw new Error(`pullback_gallery: no pole height for ${id} (${set} ${ticker})`);
        const shown: number[] = []; let end: State['end'] | null = null, endAt = -1;
        for(let k = 0; k < list.length && end === null; k++){
          const e = list[k], next = list[k + 1]?.t ?? n;
          if(e.type === 'confirmed'){ end = 'went_on'; endAt = e.t }
          else if(e.type === 'outcome' || e.type === 'dead'){
            const why = e.detail ?? '';
            end = why === 'the pole is undone' ? 'undone' : why === 'correction too long' ? 'too_long' : why.startsWith('breakout while a rule fails') ? 'went_on' : null; endAt = e.t;
            if(end === null) throw new Error(`pullback_gallery: an ending this tool does not know: ${why} (${id})`);
          }
          else if(e.stage === 'forming' || e.stage === 'awaiting') for(let t = e.t; t < next; t++) shown.push(t);
        }
        if(end === null || !shown.length) continue;                        // still open at the training set's end: its label is not known
        counts.poles++;
        const lows: number[] = [], lowAts: number[] = []; let low = Infinity, lowAt = -1;
        for(let t = i1 + 1; t <= shown[shown.length - 1]; t++){ if(lo(t) < low){ low = lo(t); lowAt = t } lows[t] = low; lowAts[t] = lowAt }
        const now = (t: number) => Math.max(0, (top - cl(t)) / P);          // how far the last close is below the pole's end (the engine's reach, CP182)
        if(OUTCOMES){
          /* the bar Strict first shows this correction (its reach at the limit), and what the bars up to it say */
          const ts = shown.find(t => Math.hypot((t - 1 - i1) / (i1 - i0), now(t)) >= LIMIT), r4 = (x: number) => Math.round(1e4 * x) / 1e4;
          let sig: Record<string, number> | null = null;
          if(ts !== undefined){
            const A = atrOf(s), pb = i1 - i0, mean = (a: number, b: number) => { let v = 0; for(let x = a; x <= b; x++) v += s.V[x]; return v / (b - a + 1) }, back = Math.max(0, i0 - 3 * pb);
            const vp = mean(i0 + 1, i1), vc = mean(i1 + 1, ts), lowT = lows[ts];
            sig = { dt: ts - i1, X: r4((top - lowT) / P), pole_atr: A[i0] > 0 ? r4(P / A[i0]) : -1, pole_speed: A[i0] > 0 ? r4(P / A[i0] / pb) : -1, vol_pause_to_pole: vp > 0 ? r4(vc / vp) : -1,
              lean: r4(leanAt(cl, i1, ts, lowAts[ts], P)), before: r4((cl(i0) - cl(back)) / P), bounce: top > lowT ? r4((cl(ts) - lowT) / (top - lowT)) : -1,
              since_low: r4((ts - lowAts[ts]) / (ts - i1)), last_up: cl(ts) > cl(ts - 1) ? 1 : 0 };
          }
          outcomes.push({ set, d, pb: i1 - i0, end, n: endAt - i1, sig, sh: shown.map(t => [t - i1, r4((top - lows[t]) / P), r4(now(t))]) });
        }
        const pick = new Map<string, { t: number; X: number; lean: number; seen: number }>();
        for(const t of shown){
          const X = (top - lows[t]) / P, lean = leanAt(cl, i1, t, lowAts[t], P), cp = (t - 1 - i1) / (i1 - i0), len = AROUND ? bandOf(SHARES, Math.hypot(cp, now(t))) : bandOf(BARS, t - i1), depth = AROUND ? Math.min(2, Math.floor(Math.atan2(now(t), cp) / (Math.PI / 6))) : bandOf(THIRDS, X);
          if(len < 0 || depth < 0) continue;
          const k = `${cls}|${len}|${depth}`, had = pick.get(k), seen = (had?.seen ?? 0) + 1;
          if(!had || r() < 1 / seen) pick.set(k, { t, X, lean, seen }); else had.seen = seen;
        }
        for(const [k, q] of pick){
          const [, len, depth] = k.split('|');
          const st: State = { src: 'engine', set, tf: man.timeframe, ticker, dir: d, l0: i0, h1: i1, known: i1, poleBars: i1 - i0, t: q.t, A: q.t - i1, ratio: (q.t - i1) / (i1 - i0), X: q.X, lean: q.lean,
            form: Math.abs(q.lean) <= LEVEL ? 'level' : q.lean < 0 ? 'slant' : 'rise', len: Number(len), depth: Number(depth), end, endAt, cls, id };
          const cell = cells.get(k) ?? cells.set(k, { list: [], seen: 0 }).get(k)!; cell.seen++; counts.states++;
          if(cell.list.length < KEEP) cell.list.push(st); else { const j = Math.floor(r() * cell.seen); if(j < KEEP) cell.list[j] = st }
        }
      }
    } else {
      for(const e of scanPoles(bars, FLAG_V0)) walk('flag', e.dir, e.start, e.startPrice, e.end, e.endPrice, e.knownAt);
      for(const p of scanPatterns(bars, OPEN).patterns){
        if(p.type !== 'continuation_up' && p.type !== 'continuation_down' || p.id.includes(':ltf')) continue;   // every reading of main (':ltf', ':ltf:near', ':ltf:band'; ERRORS M1321)
        const a0 = p.anchors.find(a => a.role === 'pole_start'), a1 = p.anchors.find(a => a.role === 'pole_end');
        if(a0 && a1) walk('move', p.dir, a0.index, a0.price, a1.index, a1.price, a1.knownAt);
      }
    }
    stocks.set(`${set}|${ticker}`, s);
  }
}
if(OUTCOMES) fs.writeFileSync(OUTCOMES, JSON.stringify(outcomes));
if(TESTPART && !FINAL){ console.log(JSON.stringify({ outcomes_out: OUTCOMES, part: 'test', sets: SETS, poles: outcomes.length })); process.exit(0) }
if(STATES_OUT){
  fs.mkdirSync(path.dirname(STATES_OUT), { recursive: true });
  fs.writeFileSync(STATES_OUT, JSON.stringify({ manifests, counts, cells: [...cells] }));
  console.log(JSON.stringify({ states_out: STATES_OUT, sets: SETS, poles: counts.poles, states: counts.states, ...(PAUSE ? { listed_bars: listedBars, pause_bars: pauseBars } : {}) }));
  process.exit(0);
}
/* 24 cells. Each wants a timeframe and a direction (the timeframes in equal shares; three of four a pole up: the user
   buys the pullback, the pole down is its mirror), dealt at random, and a form in turn; one stock a picture */
const SRCS: Src[] = ['flag', 'move'], FORMS: Form[] = ['level', 'slant'], N = SRCS.length * (LENGTHS.length - 1) * (DEPTHS.length - 1);
const deal = <T,>(xs: T[]) => { for(let k = xs.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [xs[k], xs[j]] = [xs[j], xs[k]] } return xs };
const wantSets = deal(Array.from({ length: N }, (_, k) => SETS[k % SETS.length])), wantDirs = deal(Array.from({ length: N }, (_, k) => (k % 4 === 3 ? -1 : 1) as 1 | -1));
const picked: State[] = [], usedStock = new Set<string>(), sizes: Record<string, number> = {};
/* what an engine reports at the cut of a state: the bars up to the cut only (the engine of this checkout, Strict, every
   family; with --old the engine of that checkout too) */
type Scan = typeof scanPatterns;
const OLD: { scanPatterns: Scan; FLAG_V0: typeof FLAG_V0 } | null = OLD_DIR ? await import(path.join(OLD_DIR, 'apps/edge-bff/chartpatterns/src/index.ts')) : null;
const SHOWN = new Set(['forming', 'awaiting']);
function reported(scan: Scan, cfg: typeof FLAG_V0, s: Stock, q: State) {
  const n = q.t + 1, bars = { T: s.T.slice(0, n), O: s.O.slice(0, n), H: s.H.slice(0, n), L: s.L.slice(0, n), C: s.C.slice(0, n), V: s.V.slice(0, n) };
  return scan(bars, cfg).patterns.filter(p => p.dir === q.dir && (SHOWN.has(p.stage) || p.stage === 'confirmed' && (p.times.confirmed ?? 0) > q.h1)
    && p.anchors.some(a => a.index >= q.l0 && a.index <= q.t) && p.anchors[p.anchors.length - 1].index >= q.h1 - 2)
    .map(p => ({ type: p.type, stage: p.stage, id: p.id, lowerTf: p.flags.lowerTimeframe === true, anchors: p.anchors.map(a => a.index) }));
}
const proof = new Map<State, { now: ReturnType<typeof reported>; old: ReturnType<typeof reported> | null }>();
const listedSkips: Record<string, number> = {};
/* a candidate of --listed is a picture only when the whole engine, read on the bars up to its cut alone, lists that
   reading as shown and not as a duplicate; its pole is the one that reading states */
function listedAt(q: State): boolean {
  const s = stockOf(q.set, q.ticker), m = q.t + 1;
  const p = scanPatterns({ T: s.T.slice(0, m), O: s.O.slice(0, m), H: s.H.slice(0, m), L: s.L.slice(0, m), C: s.C.slice(0, m), V: s.V.slice(0, m) }, REDRAW ? { ...FLAG_V0, families: ['wave'] } as typeof FLAG_V0 : FLAG_V0).patterns.find(x => x.id === q.id && SHOWN.has(x.stage) && !x.duplicateOf);
  const a0 = p?.anchors.find(a => a.role === 'pole_start'), a1 = p?.anchors.find(a => a.role === 'pole_end');
  if(!p || !a0 || !a1 || !(a1.index > a0.index)) return false;
  const d = q.dir, lo = (x: number) => d === 1 ? s.L[x] : -s.H[x], cl = (x: number) => d * s.C[x], top = d === 1 ? s.H[a1.index] : -s.L[a1.index], P = top - lo(a0.index);
  let low = Infinity, lowAt = -1; for(let t = a1.index + 1; t <= q.t; t++) if(lo(t) < low){ low = lo(t); lowAt = t }
  if(!(P > 0) || lowAt < 0) return false;
  const lean = leanAt(cl, a1.index, q.t, lowAt, P);
  Object.assign(q, { l0: a0.index, h1: a1.index, known: a1.knownAt ?? a1.index, poleBars: a1.index - a0.index, A: q.t - a1.index, ratio: (q.t - a1.index) / (a1.index - a0.index), X: (top - low) / P, lean,
    form: Math.abs(lean) <= LEVEL ? 'level' : lean < 0 ? 'slant' : 'rise' });
  const wb = Number(p.fingerprint.pole_whole_bars);
  q.kind = q.id!.includes(':ltf') ? 'main' : wb > q.poleBars ? 'cut' : 'whole';
  if(q.kind === 'cut') q.whole = { bars: wb, price: Number(p.fingerprint.pole_whole_price) };
  /* the box's own line and depth, as its rules read them (ERRORS M1328: the pictures drew the pole's end) */
  if(q.kind !== 'main'){ q.level = p.levels.breakout; q.X = (d * p.levels.breakout - low) / P }
  if(!REDRAW) proof.set(q, { now: reported(scanPatterns, FLAG_V0, s, q), old: null });
  return true;
}
const redrawn = { box: 0, same: 0, gone: [] as string[] };
if(REDRAW) for(const tag of REDRAW){
  const doc = JSON.parse(fs.readFileSync(path.join(OUT, 'pullback_gallery', `key-${tag}.json`), 'utf8'));
  Object.assign(manifests, doc.sets);
  for(const it of doc.items) if(it.reading === 'box'){
    redrawn.box++;
    const q: State = { src: 'engine', set: it.set, tf: it.timeframe, ticker: it.ticker, dir: it.dir, l0: it.pole_start, h1: it.pole_end, known: it.pole_end_known, poleBars: it.pole_bars, t: it.cut, A: it.A, ratio: it.a_ratio, X: it.X, lean: it.lean, form: it.form,
      len: it.cell.length, depth: it.cell.depth, end: it.after.end, endAt: it.cut + it.after.bars_after_cut, cls: it.class, id: it.engine_id, from: `${tag} ${it.id}` };
    if(!listedAt(q)){ redrawn.gone.push(q.from!); continue }
    const s = stockOf(q.set, q.ticker), end = q.dir === 1 ? s.H[q.h1] : s.L[q.h1];
    if(Math.abs(q.level! - end) <= 1e-9 * Math.abs(end)) redrawn.same++; else picked.push(q);
  }
} else if(ENGINE && LISTED && POLES){
  const classes = [...new Set(Object.values(manifests).map(m => m.cls))].sort().reverse() as Cls[], NL = CM ? CMB.length - 1 : POLE_BARS.length - 1, NB = CM ? 2 : POLE_R2.length - 1, per = NL * NB;
  for(const cls of classes){
    const sets = Object.keys(manifests).filter(k => manifests[k].cls === cls).sort(), wSets = deal(Array.from({ length: per }, (_, k) => sets[k % sets.length]));
    let turn = 0;
    for(let len = 0; len < NL; len++) for(let band = 0; band < NB; band++){
      const ck = `${cls}|${len}|${CM ? 0 : band}`, cell = cells.get(ck) ?? { list: [], seen: 0 }, wantSet = wSets[turn++];
      sizes[ck] = cell.seen;
      const free = cell.list.filter(q => !usedStock.has(q.ticker));
      for(const q of [...deal(free.filter(q => q.set === wantSet)), ...deal(free.filter(q => q.set !== wantSet))].slice(0, 12)){
        if(!listedAt(q)){ listedSkips[q.set] = (listedSkips[q.set] ?? 0) + 1; continue }
        picked.push(q); usedStock.add(q.ticker); break;
      }
    }
  }
} else if(ENGINE && LISTED && QUADS){
  const classes = [...new Set(Object.values(manifests).map(m => m.cls))].sort().reverse() as Cls[], [QA, QX, PERQ] = QUADS, got: Record<string, number> = {};
  const cellOf = (ratio: number, X: number) => `${ratio >= QA ? 'long' : 'short'}|${X >= QX ? 'deep' : 'shallow'}`;
  classes.forEach((cls, ci) => {
    const want = (c: string) => Math.floor(PERQ / classes.length) + ((ci + ['long|deep', 'long|shallow', 'short|deep', 'short|shallow'].indexOf(c)) % classes.length < PERQ % classes.length ? 1 : 0);
    const all = Object.keys(manifests).filter(k => manifests[k].cls === cls).flatMap(set => cells.get(`${cls}|${set}`)?.list ?? []).filter(q => q.cutHint && !q.id!.includes(':ltf')).sort((a, b) => b.key! - a.key!);
    for(const q of all){
      if(usedStock.has(q.ticker)) continue;
      /* a hint of the cell from the id's pole and the bars up to the cut, to spare a scan; the fact is read by listedAt */
      const s = stockOf(q.set, q.ticker), KL = s.T[0].length, rest = q.id!.slice(q.id!.indexOf(':') + 1), i0 = s.T.indexOf(rest.slice(0, KL)), i1 = s.T.indexOf(rest.slice(KL + 1, 2 * KL + 1));
      if(i0 < 0 || i1 <= i0 || q.t <= i1) continue;
      const lo = (x: number) => q.dir === 1 ? s.L[x] : -s.H[x], top = q.dir === 1 ? s.H[i1] : -s.L[i1]; let low = Infinity; for(let x = i1 + 1; x <= q.t; x++) low = Math.min(low, lo(x));
      const hint = cellOf((q.t - i1) / (i1 - i0), (top - low) / (top - lo(i0)));
      if((got[cls + hint] ?? 0) >= want(hint)) continue;
      if(!listedAt(q)){ listedSkips[q.set] = (listedSkips[q.set] ?? 0) + 1; continue }
      const cell = cellOf(q.ratio, q.X);
      if(q.kind !== 'cut' || (got[cls + cell] ?? 0) >= want(cell)) continue;
      got[cls + cell] = (got[cls + cell] ?? 0) + 1; q.len = q.ratio >= QA ? 1 : 0; q.depth = q.X >= QX ? 1 : 0; picked.push(q); usedStock.add(q.ticker);
    }
  });
  for(const [k, n] of Object.entries(got)) sizes[k] = n;
  for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }
} else if(ENGINE && LISTED && KINDS){
  /* gallery P6 (CP188): what the engine lists now, by kind. In each class the candidates of every set together, in the
     order of the weighted draw (in proportion to the bars each is listed); a kind takes pictures until its share is
     full. The kind is read at the picture's cut by the whole engine (listedAt); the hint only spares a scan */
  const classes = [...new Set(Object.values(manifests).map(m => m.cls))].sort().reverse() as Cls[], NAMES = ['cut', 'whole', 'main'] as const;
  classes.forEach((cls, ci) => {
    const want = Object.fromEntries(NAMES.map((k, j) => [k, Math.floor(KINDS[j] / classes.length) + ((ci + j) % classes.length < KINDS[j] % classes.length ? 1 : 0)])) as Record<typeof NAMES[number], number>;
    const all = Object.keys(manifests).filter(k => manifests[k].cls === cls).flatMap(set => { const c = cells.get(`${cls}|${set}`); sizes[`${cls}|${set}`] = c?.seen ?? 0; return c?.list ?? [] }).sort((a, b) => b.key! - a.key!);
    for(const q of all){
      if(NAMES.every(k => want[k] <= 0)) break;
      if(usedStock.has(q.ticker)) continue;
      const hint = q.id!.includes(':ltf') ? 'main' : q.cutHint ? 'cut' : null;
      if(hint ? want[hint] <= 0 : want.cut <= 0 && want.whole <= 0) continue;
      if(!listedAt(q)){ listedSkips[q.set] = (listedSkips[q.set] ?? 0) + 1; continue }
      if(want[q.kind!] <= 0) continue;
      want[q.kind!]--; picked.push(q); usedStock.add(q.ticker);
    }
    sizes[`${cls}|left`] = NAMES.reduce((a, k) => a + want[k], 0);
  });
  for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }
} else if(ENGINE && LISTED){
  const classes = [...new Set(Object.values(manifests).map(m => m.cls))].sort().reverse() as Cls[], PER = 12;
  for(const cls of classes){
    const sets = Object.keys(manifests).filter(k => manifests[k].cls === cls).sort();
    sets.forEach((set, si) => {
      const cell = cells.get(`${cls}|${set}`) ?? { list: [], seen: 0 }, want = Math.floor(PER / sets.length) + (si < PER % sets.length ? 1 : 0);
      sizes[`${cls}|${set}`] = cell.seen;
      let got = 0;
      for(const q of [...cell.list].sort((a, b) => b.key! - a.key!)){
        if(got >= want) break;
        if(usedStock.has(q.ticker)) continue;
        if(!listedAt(q)){ listedSkips[set] = (listedSkips[set] ?? 0) + 1; continue }
        picked.push(q); usedStock.add(q.ticker); got++;
      }
    });
  }
} else if(ENGINE){
  /* the engine's own gallery: the classes x the lengths x the depths; in each class the timeframes in equal shares and
     three of four a pole up, dealt at random; one stock a picture. A state is taken only when the engine, read on the
     bars up to its cut alone, lists that very reading as shown (a duplicate of another reading is not a picture) */
  const classes = [...new Set(Object.values(manifests).map(m => m.cls))].sort().reverse() as Cls[], LENS = AROUND ? SHARES : BARS, per = (LENS.length - 1) * (THIRDS.length - 1);
  for(const cls of classes){
    const sets = Object.keys(manifests).filter(k => manifests[k].cls === cls).sort();
    const wSets = deal(Array.from({ length: per }, (_, k) => sets[k % sets.length])), wDirs = deal(Array.from({ length: per }, (_, k) => (k % 4 === 3 ? -1 : 1) as 1 | -1));
    let turn = 0;
    for(let len = 0; len < LENS.length - 1; len++) for(let depth = 0; depth < THIRDS.length - 1; depth++){
      const cell = cells.get(`${cls}|${len}|${depth}`) ?? { list: [], seen: 0 }, wantSet = wSets[turn], wantDir = wDirs[turn]; turn++;
      sizes[`${cls}|${len}|${depth}`] = cell.seen;
      const free = cell.list.filter(q => !usedStock.has(q.ticker));
      const order = [...deal(free.filter(q => q.set === wantSet && q.dir === wantDir)), ...deal(free.filter(q => q.set !== wantSet && q.dir === wantDir)), ...deal(free.filter(q => q.set === wantSet && q.dir !== wantDir)), ...deal(free.filter(q => q.set !== wantSet && q.dir !== wantDir))];
      for(const q of order.slice(0, 8)){
        const s = stockOf(q.set, q.ticker), now = reported(scanPatterns, SHOWS, s, q);
        if(!now.some(p => p.id === q.id && SHOWN.has(p.stage))) continue;
        proof.set(q, { now, old: OLD ? reported(OLD.scanPatterns, OLD.FLAG_V0, s, q) : null });
        picked.push(q); usedStock.add(q.ticker); break;
      }
    }
  }
}
let turn = 0;
if(!ENGINE) SRCS.forEach((src, si) => { for(let len = 0; len < LENGTHS.length - 1; len++) for(let depth = 0; depth < DEPTHS.length - 1; depth++){
  const of = (form: Form) => cells.get(`${src}|${len}|${depth}|${form}`) ?? { list: [], seen: 0 };
  for(const form of FORMS) sizes[`${src}|${len}|${depth}|${form}`] = of(form).seen;
  const first = FORMS[(si + len + depth) % 2], wantSet = wantSets[turn], wantDir = wantDirs[turn]; turn++;
  for(const form of [first, FORMS.find(f => f !== first)!]){
    const free = of(form).list.filter(s => !usedStock.has(s.ticker));
    const pool = [free.filter(s => s.set === wantSet && s.dir === wantDir), free.filter(s => s.dir === wantDir), free.filter(s => s.set === wantSet), free].find(x => x.length);
    if(!pool) continue;
    const s = pool[Math.floor(r() * pool.length)]; picked.push(s); usedStock.add(s.ticker); break;
  }
} });
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }

/* ---- the picture: candles to the cut; the pole red, the blade's lean blue, the pole's two levels dashed; A along the
   top, X at the right (the user's sketch) ---- */
function draw(s: Stock, q: State): string {
  const W = 680, H = 400, padL = 8, padR = 96, padT = 34, padB = 10, last = q.t, w0 = q.whole ? q.h1 - q.whole.bars : q.l0, i0 = Math.max(0, w0 - Math.max(12, Math.round((q.t - w0) * 0.18))), slots = last - i0 + 1;
  let lo = Infinity, hi = -Infinity; for(let i = i0; i <= last; i++){ lo = Math.min(lo, s.L[i]); hi = Math.max(hi, s.H[i]) }
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
  const pw = W - padL - padR, ph = H - padT - padB, X = (i: number) => padL + (i - i0 + 0.5) / slots * pw, Y = (v: number) => padT + (hi - v) / (hi - lo) * ph, f = (v: number) => v.toFixed(1);
  const cw = Math.max(1, Math.min(9, pw / slots * 0.62)), up = q.dir === 1;
  const p0 = up ? s.L[q.l0] : s.H[q.l0], p1 = up ? s.H[q.h1] : s.L[q.h1];
  let ext = up ? Infinity : -Infinity; for(let i = q.h1 + 1; i <= q.t; i++) ext = up ? Math.min(ext, s.L[i]) : Math.max(ext, s.H[i]);
  let g = `<rect width="${W}" height="${H}" fill="#fff"/>`;
  for(let k = 1; k < 5; k++) g += `<line x1="${padL}" x2="${W - padR}" y1="${f(padT + ph * k / 5)}" y2="${f(padT + ph * k / 5)}" stroke="#f2f2f2"/>`;
  for(let i = i0; i <= last; i++){
    const c = s.C[i] >= s.O[i] ? '#089981' : '#f23645', x = X(i);
    g += `<line x1="${f(x)}" x2="${f(x)}" y1="${f(Y(s.H[i]))}" y2="${f(Y(s.L[i]))}" stroke="${c}"/><rect x="${f(x - cw / 2)}" y="${f(Y(Math.max(s.O[i], s.C[i])))}" width="${f(cw)}" height="${f(Math.max(1, Math.abs(Y(s.O[i]) - Y(s.C[i]))))}" fill="${c}"/>`;
  }
  /* the pole's two levels */
  g += `<line x1="${f(X(q.l0))}" x2="${f(X(last) + 10)}" y1="${f(Y(p0))}" y2="${f(Y(p0))}" stroke="#8f8f8f" stroke-width="1.2" stroke-dasharray="5 4"/>`
    + `<line x1="${f(X(q.h1))}" x2="${f(X(last) + 10)}" y1="${f(Y(p1))}" y2="${f(Y(p1))}" stroke="#8f8f8f" stroke-width="1.2" stroke-dasharray="5 4"/>`;
  /* a box: the line a close must pass, at the box's highest high */
  if(q.level !== undefined){ const y = Y(q.level), x0 = X(q.h1), right = X(last) - x0 > 150;
    g += `<line x1="${f(x0)}" x2="${f(X(last) + 10)}" y1="${f(y)}" y2="${f(y)}" stroke="#111" stroke-width="2"/>`
      + `<text x="${f(right ? x0 + 6 : x0 - 6)}" y="${f(up ? y - 6 : y + 15)}" text-anchor="${right ? 'start' : 'end'}" font-family="Inter,Arial,sans-serif" font-size="11.5" font-weight="700" fill="#111">garis breakout</text>` }
  /* the whole move the pole was read from (CP188: kept by the engine, shown here thin for comparison) */
  if(q.whole) g += `<line x1="${f(X(w0))}" y1="${f(Y(q.whole.price))}" x2="${f(X(q.h1))}" y2="${f(Y(p1))}" stroke="${QUADS ? '#6b6b6b' : '#9a9a9a'}" stroke-width="${QUADS ? 2.2 : 1.3}" stroke-dasharray="6 5"/>`;
  /* the pole */
  g += `<line x1="${f(X(q.l0))}" y1="${f(Y(p0))}" x2="${f(X(q.h1))}" y2="${f(Y(p1))}" stroke="#e5484d" stroke-width="2.4"/>`;
  /* the blade: the fitted line of its closes */
  { const a = q.h1 + 1, n = q.t - a + 1;
    if(n >= 2){ let sx = 0, sy = 0, sxx = 0, sxy = 0; for(let x = a; x <= q.t; x++){ const k = x - a; sx += k; sy += s.C[x]; sxx += k * k; sxy += k * s.C[x] }
      const m = (n * sxy - sx * sy) / (n * sxx - sx * sx), b = (sy - m * sx) / n;
      g += `<line x1="${f(X(a))}" y1="${f(Y(b))}" x2="${f(X(q.t))}" y2="${f(Y(b + m * (n - 1)))}" stroke="#0070f3" stroke-width="2.4"/>`; } }
  /* A: along the top */
  { const y = padT - 12, x0 = X(q.h1), x1 = X(q.t);
    g += `<path d="M${f(x0)} ${y + 5} V${y} H${f(x1)} V${y + 5}" fill="none" stroke="#0070f3" stroke-width="1.6"/>`
      + `<text x="${f(Math.min((x0 + x1) / 2, W - padR - 60))}" y="${y - 5}" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="12" font-weight="600" fill="#0070f3">A = ${q.A} candle (${q.ratio.toFixed(2).replace('.', ',')}× tiang)</text>`; }
  /* X: at the right, from the pole's end to the blade's deepest point */
  { const x = X(last) + 18, y0 = Y(q.level ?? p1), y1 = Y(ext);
    g += `<path d="M${f(x - 5)} ${f(y0)} H${f(x)} V${f(y1)} H${f(x - 5)}" fill="none" stroke="#7928ca" stroke-width="1.6"/>`
      + `<text x="${f(x + 6)}" y="${f((y0 + y1) / 2 + 4)}" font-family="Inter,Arial,sans-serif" font-size="12" font-weight="600" fill="#7928ca">X = ${Math.round(q.X * 100)}%</text>`
      + `<text x="${f(x + 6)}" y="${f((y0 + y1) / 2 + 18)}" font-family="Inter,Arial,sans-serif" font-size="10.5" fill="#7928ca">dari tiang</text>`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}

const TF: Record<string, string> = { '1h': '1 jam', '4h': '4 jam', '1D': 'harian', '15m': '15 menit', '30m': '30 menit' };
const ORDER = ['15m', '30m', '1h', '4h', '1D'], tfs = [...new Set(Object.values(manifests).map(m => m.timeframe))].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).map(t => TF[t] ?? t), before = Object.values(manifests).map(m => m.test_from.slice(0, 4)).sort()[0];
const KIND: Record<Cls, string> = { stock: 'saham', crypto: 'kripto' };
const svgs: string[] = [], key: unknown[] = [], items: { id: string; dir: string }[] = [];
picked.forEach((q, i) => {
  const id = 'p' + String(i + 1).padStart(2, '0'), s = stockOf(q.set, q.ticker), pr = proof.get(q);
  svgs.push(draw(s, q));
  items.push({ id, dir: `${q.cls ? KIND[q.cls] + ', ' : ''}tiang ${q.dir === 1 ? 'naik' : 'turun'}, candle ${TF[q.tf] ?? q.tf}` });
  key.push({ id, pole_reader: q.src, set: q.set, timeframe: q.tf, ticker: q.ticker, dir: q.dir, form: q.form, cell: { length: q.len, depth: q.depth }, pole_start: q.l0, pole_end: q.h1, pole_end_known: q.known, pole_bars: q.poleBars, cut: q.t,
    keys: { pole_start: s.T[q.l0], pole_end: s.T[q.h1], cut: s.T[q.t] }, A: q.A, a_ratio: +q.ratio.toFixed(4), X: +q.X.toFixed(4), lean: +q.lean.toFixed(4),
    after: { end: q.end, bars_after_cut: q.endAt - q.t }, ...(REDRAW ? {} : { engine_today: pr ? pr.now : reported(scanPatterns, FLAG_V0, s, q) }), corr_bars: q.A - 1, corr_pole: (q.A - 1) / q.poleBars,
    ...(AROUND ? (() => { const top = q.dir === 1 ? s.H[q.h1] : -s.L[q.h1], base = q.dir === 1 ? s.L[q.l0] : -s.H[q.l0], reach = Math.hypot((q.A - 1) / q.poleBars, Math.max(0, (top - q.dir * s.C[q.t]) / (top - base))); return { reach, over_the_limit: reach >= LIMIT } })() : {}),
    ...(q.cls ? { class: q.cls, engine_id: q.id } : {}), ...(LISTED ? { reading: q.id!.includes(':ltf') ? 'main' : 'box' } : {}), ...(q.kind ? { kind: q.kind, pole_whole_bars: q.whole?.bars ?? q.poleBars } : {}), ...(q.from ? { from: q.from } : {}), ...(q.level !== undefined ? { breakout_over_pole_end: +(q.dir * (q.level - (q.dir === 1 ? s.H[q.h1] : s.L[q.h1])) / Math.abs((q.dir === 1 ? s.H[q.h1] : s.L[q.h1]) - (q.dir === 1 ? s.L[q.l0] : s.H[q.l0]))).toFixed(4) } : {}), ...(q.cm !== undefined ? { pole_cm_atr: q.cm } : {}),
    ...(pr?.old ? { engine_before: pr.old, before_showed_it: pr.old.some(p => (p.type === 'continuation_up' || p.type === 'continuation_down') && SHOWN.has(p.stage) && p.anchors.includes(q.h1)) } : {}) });
});
fs.mkdirSync(path.join(OUT, 'pullback_gallery'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'pullback_gallery', `key-${TAG}.json`), JSON.stringify({ tag: TAG, seed, set: REDRAW ? 'redraw' : FINAL ? 'test' : 'train', ...(REDRAW ? { redraw: REDRAW, redrawn } : {}), sets: manifests, level_lean: LEVEL, ...(ENGINE ? { engine: true, ...(LISTED ? { listed: true, skipped_not_listed_at_the_cut: listedSkips, ...(POLES ? { poles: true, ...(CM ? { cm: CM, cm_bands: CMB } : {}), pole_bars: POLE_BARS.map(x => Number.isFinite(x) ? x : null), pole_r2: POLE_R2 } : {}) } : {}), ...(AROUND ? { around: LIMIT, shares: SHARES } : { bars: BARS }), depths: THIRDS } : { lengths: LENGTHS, depths: DEPTHS }), keep: KEEP, counts, cell_sizes: sizes, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const imgs: string[] = [];
for(let k = 0; k < svgs.length; k += 12){
  const part = svgs.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, j) => `<div id="g${j}" style="display:inline-block;line-height:0">${x}</div>`).join('') + '</body>');
  for(let j = 0; j < part.length; j++) imgs.push((await page.locator(`#g${j}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const BTN = [['Y', 'Ya, kepala cangkul: layak di sini'], ['P', 'Bukan: cangkul terlalu pendek (A)'], ['L', 'Bukan: cangkul terlalu panjang (A)'], ['D', 'Bukan: pullback terlalu dalam (X)'], ['T', 'Bukan: tiang salah'], ['N', 'Bukan pola'], ['R', 'Ragu']];
const BTNS = REDRAW ? [['Y', 'Ya, kepala cangkul: layak di sini'], ['G', 'Bukan: garis breakout salah tempat (tulis di catatan)'], ...BTN.slice(1)] : QUADS ? [['B', 'Tiang MERAH yang benar'], ['L', 'Tiang ABU-ABU (dari awal seluruh gerakan) yang benar'], ['K', 'Dua-duanya oke'], ['S', 'Dua-duanya salah'], ['R', 'Ragu']] : POLES ? [['Y', 'Tiang oke'], ['V', 'Tiang sangat oke'], ['Z', 'Kurang oke: zigzag, kurang lurus'], ['S', 'Salah: awal atau ujung tiang salah tempat'], ['N', 'Bukan tiang'], ['R', 'Ragu']] : BTN;
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri ${POLES ? 'tiang' : 'kepala cangkul'} (${TAG})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}
textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}.done{background:#eefaf3;border-color:#9ad3b0}
kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Galeri ${POLES ? 'tiang' : 'kepala cangkul'} (${TAG})</h1><p>${REDRAW ? `${items.length} gambar Continuation kotak yang <b>sudah pernah Anda nilai</b> di galeri ${REDRAW.join(' dan ')}, digambar ulang <b>seperti mesin membacanya</b>. Yang dulu salah gambar: garis breakout ditaruh di ujung tiang, padahal mesin menunggu harga menutup di atas <b>puncak kotak</b>. <b>Garis hitam tebal = garis breakout mesin</b>. Garis putus-putus abu-abu = ujung dan kaki tiang (garis yang dulu Anda lihat). Garis merah = tiang; garis abu-abu tipis miring = seluruh gerakan. Garis biru = arah pullback. A = panjang pullback; <b>X sekarang diukur dari garis breakout</b> ke titik terdalam. Tiap gambar berhenti di tengah jeda, tanpa nama, tanggal atau harga.` : POLES ? `${items.length} gambar dari harga nyata saham dan kripto (pasangan Binance), tanpa nama, tanggal atau harga, sebelum ${before}. Semuanya Continuation yang <b>ditampilkan mesin branch sekarang</b>. Kali ini pertanyaannya <b>HANYA TIANGNYA</b> (garis merah): apakah tiang itu lurus dan layak, atau zigzag. Tiang sengaja disebar ${CM ? 'dari yang hampir tanpa gerakan balik di dalamnya sampai yang gerakan baliknya besar' : 'dari pendek sampai panjang dan dari sangat lurus sampai berkelok'}, supaya arti "tiang lurus" bisa dihitung dari jawaban Anda. Garis biru, A dan X hanya untuk konteks. Tiang turun adalah cerminnya.` : ENGINE
  ? `${items.length} gambar dari harga nyata ${[...new Set(picked.map(q => q.cls === 'crypto' ? 'kripto (pasangan Binance)' : 'saham'))].join(' dan ')} (tanpa nama, tanggal atau harga), candle ${tfs.length > 1 ? tfs.slice(0, -1).join(', ') + ' dan ' + tfs[tfs.length - 1] : tfs[0]}${FINAL ? '' : `, sebelum ${before}`}. ${AROUND ? 'Semua gambar adalah kandidat Continuation di <b>SEKITAR BATAS PANJANG</b> kepala cangkul: sebagian sekarang disaring mesin karena kepala cangkulnya masih terlalu pendek dibanding tiang, sebagian lolos; gambar sengaja tidak memberi tahu yang mana. Gambar BERHENTI DI TENGAH JEDA, apa yang terjadi sesudahnya tidak digambar.' : LISTED && QUADS ? `Semua gambar adalah Continuation yang <b>DITAMPILKAN MESIN DI BRANCH SEKARANG</b> dan yang tiangnya DIPOTONG pembaca tiang baru. Tiap gambar punya dua tiang: <b>merah = tiang yang dipakai mesin</b> (mulai sesudah gerakan balik panjang terakhir) dan <b>abu-abu putus-putus = seluruh gerakan</b> (tiang lama). Di P6 Anda menandai dua gambar "tiang mulai dari panah saya" (awal garis abu-abu). Galeri ini bertanya hal itu saja: <b>tiang mana yang benar</b>. Gambar sengaja disebar: cangkul pendek atau panjang dibanding tiang merah, dan pullback dangkal atau dalam dibanding tiang merah, supaya dari jawaban Anda bisa dihitung kapan mesin harus memakai tiang abu-abu. Gambar BERHENTI DI TENGAH JEDA.` : LISTED && KINDS ? `Semua gambar adalah yang <b>DITAMPILKAN MESIN DI BRANCH SEKARANG</b> sebagai Continuation (profil Strict, sama dengan halaman), tepat pada candle terakhir gambar, sesudah tiang merah dinyalakan dan batas kotak diturunkan ulang. Isinya sengaja dibagi: <b>${KINDS[0]} gambar yang tiangnya dipotong pembaca tiang baru</b> (di gambar itu ada garis abu-abu tipis putus-putus = seluruh gerakan, tiang lama, hanya sebagai pembanding), ${KINDS[1]} gambar yang tiangnya tetap seluruh gerakan, dan ${KINDS[2]} gambar dari pembaca tiang pendek yang tidak diubah. Di dalam tiap kelompok gambar diambil acak. Gambar BERHENTI DI TENGAH JEDA, apa yang terjadi sesudahnya tidak digambar.` : PAUSE ? `Semua gambar adalah yang <b>DITAMPILKAN MESIN DI BRANCH SEKARANG</b> sebagai Continuation (profil Strict), tepat pada candle terakhir gambar. Khusus galeri ini: hanya cangkul yang sudah berjalan <b>LAMA, lebih dari ${PAUSE[0] - 1} candle</b>, dan bentuknya bukan kotak mendatar (miring melawan tiang atau terlalu dalam). Dulu mesin berhenti menampilkannya di candle ke-${FLAG_V0.wave.maxBars}; sekarang ia tampil sampai ${box.maxBoxBars} candle, dan jenis ini belum pernah Anda nilai. Gambar diambil <b>ACAK</b> dari semua yang tampil, tidak dipilih menurut angka apa pun. Kalau jedanya sudah kelamaan sehingga tidak lagi terbaca sebagai istirahat dari tiang itu, tekan <b>"cangkul terlalu panjang"</b>. Gambar BERHENTI DI TENGAH JEDA, apa yang terjadi sesudahnya tidak digambar.` : LISTED ? 'Semua gambar adalah yang <b>DITAMPILKAN MESIN DI BRANCH SEKARANG</b> sebagai Continuation (profil Strict, sama dengan halaman), tepat pada candle terakhir gambar. Gambar diambil <b>ACAK</b> dari semua yang tampil, tidak dipilih dan tidak disebar menurut angka apa pun: kira-kira beginilah isi daftar Continuation kalau mesin ini naik. Gambar BERHENTI DI TENGAH JEDA, apa yang terjadi sesudahnya tidak digambar.' : 'Semua gambar adalah yang <b>DITAMPILKAN MESIN</b> (setelah perbaikan hari ini) sebagai Continuation, tepat pada candle terakhir gambar: gambar BERHENTI DI TENGAH JEDA, apa yang terjadi sesudahnya tidak digambar.'} Garis merah = tiang menurut mesin. Garis biru = arah mata cangkul sampai candle terakhir. Dua garis putus-putus abu-abu = ujung dan kaki tiang; jeda masih hidup selama harga belum tutup melewati ujung tiang dan belum menyentuh kaki tiang. <b>A</b> (biru, di atas) = panjang cangkul, dalam candle dan dibanding panjang tiang. <b>X</b> (ungu, di kanan) = dalamnya pullback, dalam persen tinggi tiang. ${AROUND ? `Panjang kepala cangkul disebar dari ${SHARES[0].toFixed(2).replace('.', ',')}× sampai ${SHARES[SHARES.length - 1].toFixed(2).replace('.', ',')}× panjang tiang, dari pullback dangkal sampai dalam, supaya batas "cukup panjang" bisa dihitung dari jawaban Anda.` : LISTED ? '' : `Gambar disebar rata dari cangkul terpendek sampai terpanjang yang ditampilkan mesin (${BARS[0]} sampai ${BARS[BARS.length - 1] - 1} candle) dan dari pullback dangkal sampai dalam, supaya batasnya bisa dihitung dari jawaban Anda.`} Tiang turun adalah cerminnya (pullback-nya naik).`
  : `${items.length} gambar dari harga nyata saham (tanpa nama saham, tanggal atau harga), candle ${tfs.length > 1 ? tfs.slice(0, -1).join(', ') + ' dan ' + tfs[tfs.length - 1] : tfs[0]}, sebelum ${before}. Setiap gambar BERHENTI DI TENGAH JEDA: candle terakhir adalah saat mesin akan memberi tahu Anda, apa yang terjadi sesudahnya tidak digambar. Garis merah = tiang (dari pembaca tiang mesin). Garis biru = arah mata cangkul sampai candle terakhir. Dua garis putus-putus abu-abu = ujung dan kaki tiang; jeda masih hidup selama harga belum tutup melewati ujung tiang dan belum menyentuh kaki tiang. <b>A</b> (biru, di atas) = panjang cangkul, dalam candle dan dibanding panjang tiang. <b>X</b> (ungu, di kanan) = dalamnya pullback, dalam persen tinggi tiang. Gambar sengaja disebar dari cangkul sangat pendek sampai sangat panjang, dangkal sampai dalam, miring dan mendatar, supaya batasnya bisa dihitung dari jawaban Anda. Tiang turun adalah cerminnya (pullback-nya naik).`}</p>
<div class="card"><div id="hd" style="font-weight:600;margin-bottom:6px"></div><img id="im" alt="chart"><div style="margin-top:10px;font-weight:600">${REDRAW ? 'Dengan garis breakout hitam ini, dan berhenti di candle terakhir: apakah ini kepala cangkul yang layak ditandai (buy on pullback)?' : QUADS ? 'Kalau berhenti di candle terakhir ini: tiang mana yang benar untuk Continuation ini?' : POLES ? 'Lihat garis merah saja: apakah ini tiang yang layak untuk Continuation?' : 'Kalau berhenti di candle terakhir ini: apakah ini kepala cangkul yang layak ditandai (buy on pullback)?'}</div>
<div class="row">${BTNS.map(([v, t], n) => `<button data-v="${v}" class="grow ans">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" placeholder="Catatan untuk gambar ini (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items.map((x, i) => ({ id: x.id, dir: x.dir, img: imgs[i] })))},KEY='cp-pullback-${TAG}',TAG='${TAG}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.ans')];
try{A=JSON.parse(localStorage.getItem(KEY)||'{}');N=JSON.parse(localStorage.getItem(KEY+'-n')||'{}')}catch(e){}
function text(){return TAG+' '+ITEMS.filter(x=>A[x.id]).map(x=>x.id+'='+A[x.id]).join(' ')+ITEMS.filter(x=>N[x.id]).map(x=>'\\n'+x.id+': '+N[x.id]).join('')}
function show(){const it=ITEMS[i];$('hd').textContent=(i+1)+' / '+ITEMS.length+' · '+it.dir;$('im').src='data:image/jpeg;base64,'+it.img;
 for(const b of B)b.classList.toggle('on',A[it.id]===b.dataset.v);$('nt').value=N[it.id]||'';$('pv').disabled=i===0;$('nx').disabled=i===ITEMS.length-1||!A[it.id];
 $('ta').value=text();const all=ITEMS.every(x=>A[x.id]);$('fin').classList.toggle('done',all);$('ft').textContent=all?'Selesai. Salin teks ini lalu tempel ke chat:':'Jawaban Anda (terisi sendiri)'}
function ans(v){A[ITEMS[i].id]=v;try{localStorage.setItem(KEY,JSON.stringify(A))}catch(e){}if(i<ITEMS.length-1){i++;show()}else{show();$('fin').scrollIntoView({behavior:'smooth'});$('ta').focus();$('ta').select()}}
for(const b of B)b.onclick=()=>ans(b.dataset.v);$('pv').onclick=()=>{if(i>0){i--;show()}};$('nx').onclick=()=>{if(i<ITEMS.length-1){i++;show()}};
$('nt').oninput=()=>{const v=$('nt').value.trim();if(v)N[ITEMS[i].id]=v;else delete N[ITEMS[i].id];try{localStorage.setItem(KEY+'-n',JSON.stringify(N))}catch(e){}$('ta').value=text()};
document.addEventListener('keydown',e=>{if(e.target===$('nt'))return;const b=B[Number(e.key)-1];if(b)ans(b.dataset.v)});
$('cp').onclick=async()=>{$('ta').focus();$('ta').select();try{await navigator.clipboard.writeText($('ta').value);$('msg').textContent='Tersalin.'}catch(e){$('msg').textContent='Teks sudah terpilih: tekan Ctrl+C / Cmd+C.'}};
const first=ITEMS.findIndex(x=>!A[x.id]);i=first<0?ITEMS.length-1:first;show();</script></main></body></html>`;
fs.writeFileSync(target, html);
console.log(JSON.stringify({ tag: TAG, items: items.length, poles: counts.poles, states: counts.states, empty: Object.entries(sizes).filter(([, n]) => !n).map(([k]) => k), kb: Math.round(html.length / 1024), file: target }));
