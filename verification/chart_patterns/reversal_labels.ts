/* EXEC-CHART-PATTERNS CP102 (the user 2026-12-19: "aturan ini tidak bisa di hardcode ya.. harus terus di adjust berdasarkan
   jawaban saya distribusinya dimana"; "terserah dari mana, pokoknya benerin semuanya"): the answer labels of double and
   triple tops and bottoms, the input of scripts/chart_patterns/derive_limits.py.

   Reads the user's answers (labels/reversal_answers.txt), the galleries' keys (out/reversal_gallery/key-R<n>.json: which
   stock and pattern each picture was) and the user's screenshot cases (labels/reversal_cases.json). For each answered
   pattern it scans the stock again with the engine of the working tree, every limit the answers set opened (so the
   pattern is found whatever those limits are now), and reads the figures those limits judge from the engine's own checks:
   the bars between the last two extremes, how far the last one passes or stops short of the ones before (shares of the
   height), the decline into the pattern (heights), its height (ATR), the triple's neckline highs apart and its middle bottom apart from the others (shares of the
   height), the formation's length (bars, from the first extreme to the breakout, or to the bar the user looked at), and
   how many swings its legs pass over. Writes labels/reversal.json: answers and figures only, no stock, date or price.
   Rerun after every new answer set or case, then derive_limits.py --write. With --indicators it also writes every
   indicator of each picture (indicator_figures.ts) to out/indicators/reversal.json, which indicator_study.py weighs
   against the answers (CP130).

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/reversal_labels.ts */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { indicatorFigures, type Row } from './indicator_figures.ts';
import { firstBar, loadFrom, type Stock } from './replay.ts';
import { openedReversal } from './reversal_open.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), LABELS = path.join(HERE, 'labels'), DATASETS = path.join(HERE, 'datasets');
/* the profile the gallery was drawn from (its key says; Loose for the cases) with every limit derived from the answers
   opened, and legs passing over swings: the profiles' other rules (swings, containment) differ, so a pattern is looked
   up where it was seen */
const OPEN = { loose: openedReversal(FLAG_V0_LOOSE), strict: openedReversal(FLAG_V0) };
const datasetOf = new Map<string, string>();               // snapshot id -> dataset folder
for(const d of fs.readdirSync(DATASETS)){ const m = path.join(DATASETS, d, 'manifest.json'); if(fs.existsSync(m)) datasetOf.set(JSON.parse(fs.readFileSync(m, 'utf8')).snapshot_id, d) }
const scans = new Map<string, { st: Stock; ps: Pattern[] }>();
const stocks = new Map<string, Stock>();
/* the bars from WARM before the pattern's first point to SPAN after it (the engine reads at most trendLookback, ATR and
   pivot bars back, all far under WARM): a scan of the window finds the pattern as the whole history does, in a fraction
   of the time; the whole history only when the window does not find it */
const WARM = 400, SPAN = 400;
function scan(dataset: string, ticker: string, profile: 'loose' | 'strict' = 'loose', id = '', cut?: number) {
  const sk = dataset + '/' + ticker;
  if(!stocks.has(sk)) stocks.set(sk, loadFrom(path.join(DATASETS, dataset), ticker));
  const st = stocks.get(sk)!, first = firstBar(st.T, id);
  if(first >= 0){
    /* a picture's window ends at the bar it was cut at: what came after was never seen, and the scan is far shorter */
    const a = Math.max(0, first - WARM), b = Math.min(st.T.length, cut !== undefined && cut >= first ? cut + 1 : first + SPAN);
    const w: Stock = { ...st, T: st.T.slice(a, b), O: st.O.slice(a, b), H: st.H.slice(a, b), L: st.L.slice(a, b), C: st.C.slice(a, b), V: st.V.slice(a, b) };
    const ps = scanPatterns(w, OPEN[profile]).patterns as Pattern[];
    if(ps.some(q => q.id === id)) return { st: w, ps };
  }
  const k = profile + '/' + sk;
  if(!scans.has(k)) scans.set(k, { st, ps: scanPatterns(st, OPEN[profile]).patterns as Pattern[] });
  return scans.get(k)!;
}
const val = (p: Pattern, rule: string) => { const c = p.checks.find(x => x.rule === rule); return c ? Number(c.value) : null };
function legs(p: Pattern) {
  const pts = p.anchors.filter(a => a.role !== 'lead_in'), ab = pts[1].index - pts[0].index, bc = pts[pts.length - 1].index - pts[pts.length - 2].index;
  return { leg_ab: ab, leg_bc: bc, leg_bc_atr: (v => v === null ? null : Math.round(v * 1e6) / 1e6)(val(p, 'last_leg_to_height')), leg_ratio: Math.round(Math.min(ab, bc) / Math.max(ab, bc) * 1e6) / 1e6 };
}
function figures(p: Pattern, st: Stock, seenAt?: string) {
  const short = val(p, 'last_bottom_not_short'), ext = p.anchors.filter(a => a.role.startsWith('extreme')), first = ext[0];
  const end = p.times.confirmed ?? (seenAt ? st.T.findIndex(t => t >= seenAt) : st.T.length - 1);
  const r3 = (x: number | null) => x === null ? null : Math.round(x * 1e6) / 1e6;   // the limits round outward from these
  return { apart: val(p, 'bottoms_apart'), past: r3(short === null ? null : Math.max(0, -short)), short: r3(short === null ? null : Math.max(0, short)),
    prior: r3(val(p, 'prior_trend')), height_atr: r3(val(p, 'height_atr')), neck_diff: r3(val(p, 'neckline_highs_alike')), mid_diff: r3(val(p, 'middle_bottom_alike')), formation: end - first.index, wait: end - ext[ext.length - 1].index,
    /* the user on R4: "seberapa banyak candle dari titik A ke B dan ... dari titik B ke C": the first leg (first bottom to
       the first neckline high) and the last (the last neckline high to the last bottom), and the shorter against the longer */
    ...legs(p),
    /* the user's sketch on R8 ("panjang A B, Y dan X1 X2 juga diperhatikan, on equal footing with other fingerprint"): the
       closest two neighbouring bottoms and the two distances against each other (A, B; a triple), the narrowest hump and
       the two humps against each other (X1, X2); Y is the two legs above */
    pair_min: val(p, 'every_bottoms_apart'), pair_ratio: r3(val(p, 'bottoms_apart_ratio')), hump: val(p, 'hump_bars'), hump_ratio: r3(val(p, 'hump_ratio')),
    /* the user's sketch on R9 (a band between two lines A and B, no top or bottom alone outside it): a triple's highest
       bottom against its lowest, a share of the height */
    band: r3(val(p, 'bottoms_in_band')),
    skip: (p.fingerprint as Record<string, number>).skipped_points ?? 0, confirmed: p.times.confirmed !== null };
}
const items: unknown[] = [], missing: string[] = [], rows: Row[] = [], IND = process.argv.includes('--indicators');
/* the indicators at the bar the user saw last: the picture's cut, else the breakout, else the bar the user looked at */
function row(source: string, kind: string, answer: string, whole: Stock, st: Stock, p: Pattern, cut?: number, seenAt?: string, set = 'train') {
  if(!IND) return;
  const ref = cut !== undefined ? st.T.indexOf(whole.T[cut]) : p.times.confirmed ?? (seenAt ? st.T.findIndex(t => t >= seenAt) : st.T.length - 1);
  rows.push({ source, kind, type: p.type, answer, set, figures: figures(p, st, seenAt), indicators: indicatorFigures(whole, st, p, ref) });
}
const text = fs.readFileSync(path.join(LABELS, 'reversal_answers.txt'), 'utf8');
/* a picture judged again (indicator_gallery.ts --again; its key names the earlier picture in `again`): the new answer
   stands for the old one, which is left out (CP161) */
const keyOf = (tag: string) => { const f = path.join(HERE, 'out', 'reversal_gallery', `key-${tag}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null };
const replaced = new Set<string>();
for(const line of text.split('\n').filter(l => /^R\d+ /.test(l))){
  const [tag, ...rest] = line.trim().split(/\s+/), answered = new Set(rest.map(a => a.split('=')[0]));
  for(const x of (keyOf(tag)?.items ?? []) as { id: string; again?: string | null }[]) if(x.again && answered.has(x.id)) replaced.add(x.again.replace(':', ' '));
}
/* a gallery of the final test period (indicator_gallery.ts --set test, tag F<n>: F1, CP155) is answered in the same file
   and never enters the labels: no limit is derived from it. Its tag and its key must agree, so neither a renamed line
   nor a key of the other set slips a test answer into the limits */
let finalLeftOut = 0;
for(const line of text.split('\n').filter(l => /^[RF]\d+ /.test(l))){
  const [tag, ...rest] = line.trim().split(/\s+/), keyFile = path.join(HERE, 'out', 'reversal_gallery', `key-${tag}.json`), final = tag.startsWith('F');
  if(!fs.existsSync(keyFile)) throw new Error(`reversal_labels: ${keyFile} is missing (the gallery's key, kept out of Git)`);
  const key = JSON.parse(fs.readFileSync(keyFile, 'utf8')), dataset = datasetOf.get(key.snapshot_id);
  if(final !== (key.set === 'test')) throw new Error(`reversal_labels: ${tag} is ${final ? '' : 'not '}a final-test tag and its key says set ${key.set ?? 'train'}`);
  if(key.kind === 'pair') continue;                                   // a naming gallery (R5): which of two readings, no limit's answer
  if(!dataset) throw new Error(`reversal_labels: no dataset with snapshot ${key.snapshot_id}`);
  const byId = new Map(key.items.map((x: { id: string }) => [x.id, x]));
  for(const a of rest){
    const [id, answer] = a.split('='), it = byId.get(id) as { ticker: string; patternId: string; type: string } | undefined;
    if(!it) throw new Error(`reversal_labels: ${tag} ${id} is not in its key`);
    if(replaced.has(`${tag} ${id}`)) continue;
    const { st, ps } = scan(dataset, it.ticker, ((it as { profile?: string }).profile ?? key.profile) === 'strict' ? 'strict' : 'loose', it.patternId, (it as { cut?: number }).cut), p = ps.find(q => q.id === it.patternId);
    if(!p) { if(answer !== 'R') missing.push(`${tag} ${id}`); continue }
    if(final){ finalLeftOut++; row(`${tag} ${id}`, 'gallery', answer, stocks.get(dataset + '/' + it.ticker)!, st, p, (it as { cut?: number }).cut, undefined, 'test'); continue }
    /* an unsure answer (R) is kept with its figures: it counts for neither side in Loose and against the picture in
       Strict (CP159, the user 2026-12-24: "Strict tolak ragu"; scripts/chart_pattern_limits.py) */
    /* how the picture came to be shown when the engine's first way did not show it (scripts/chart_pattern_limits.py, the
       header): the gallery's key says who chose its pictures (`chosen_by`: eye, rule), a picture's own `way` that the
       engine showed it by its second way. Such a picture sets the second way's limits only */
    const via = (key.chosen_by as string | undefined) ?? ((it as { way?: number }).way === 2 ? 'second' : undefined);
    items.push({ source: `${tag} ${id}`, kind: 'gallery', type: p.type, answer, ...(via ? { via } : {}), ...figures(p, st) });
    row(`${tag} ${id}`, 'gallery', answer, stocks.get(dataset + '/' + it.ticker)!, st, p, (it as { cut?: number }).cut, undefined, key.set ?? 'train');
  }
}
const cases = JSON.parse(fs.readFileSync(path.join(LABELS, 'reversal_cases.json'), 'utf8')).cases;
for(const c of cases){
  const { st, ps } = scan(c.dataset, c.ticker, 'loose', c.id), p = ps.find(q => q.id === c.id);
  if(!p) { missing.push(c.case); continue }
  items.push({ source: c.case, kind: 'case', type: p.type, answer: c.answer, ...figures(p, st, c.seen_at) });
  row(c.case, 'case', c.answer, stocks.get(c.dataset + '/' + c.ticker)!, st, p, undefined, c.seen_at);
}
if(missing.length) throw new Error('reversal_labels: not found with the limits opened: ' + missing.join('; '));
fs.writeFileSync(path.join(LABELS, 'reversal.json'), JSON.stringify({ about: 'Answers to the galleries of double and triple tops and bottoms and the user\'s screenshot cases, with the figures the derived limits judge (verification/chart_patterns/reversal_labels.ts). No stock, date or price.', items }, null, 1) + '\n');
console.log(JSON.stringify({ items: items.length, by_answer: items.reduce((m: Record<string, number>, x: any) => ({ ...m, [x.answer]: (m[x.answer] ?? 0) + 1 }), {}), final_test_answers_left_out: finalLeftOut }));
if(IND){ const dir = path.join(HERE, 'out', 'indicators'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'reversal.json'), JSON.stringify(rows)); console.log(JSON.stringify({ indicators: rows.length, figures: Object.keys(rows[0]?.indicators ?? {}).length })) }
