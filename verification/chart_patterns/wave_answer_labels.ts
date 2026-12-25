/* EXEC-CHART-PATTERNS CP113: the answer labels of continuation type A (wave.ts with wave.box.on), the input of
   scripts/chart_pattern_limits.py, as wedge_answer_labels.ts is for the wedges. Reads labels/wave_answers.txt (C2 and
   later type A galleries; C1 judged the old wave and enters only through the cases), the keys in out/wave_gallery and
   labels/wave_cases.json; scans the bars around each pattern with type A on and its limits opened; writes labels/wave.json:
   answers and the figures the box limits judge (the box's span, against the pole, its slope, depth, the move against the
   pole before it, the pole's height and length), no stock, date or price.

   The pole is the one the engine reads now (CP188: the box reading's own pole reader, wave.box.cut with the form and
   the floor of calibration.ts WAVE_POLE_CUT, which come from labels/pole_cut.json alone). A picture is found by its id
   as it was drawn (the cut off), then read on the same top with the cut on: a pole the reader cuts has another id.
   wave.json records the reader it was read with (pole_cut); scripts/chart_pattern_limits.py refuses it when the
   answers to T3 give another. Gallery T3's pictures enter too (labels/pole_cut.json and the key in out/pole_cut_gallery):
   a picture whose cut pole the user called right or fine is an accepted continuation on that pole, read at the bar the
   picture ended at.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/wave_answer_labels.ts */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { loadFrom, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), LABELS = path.join(HERE, 'labels'), DATASETS = path.join(HERE, 'datasets');
const OPEN_A = { on: 1, minTouchTop: 0, minTouchBottom: 0, minBoxShape: 0, minShapeHeightAtr: 0, minPoleAtr: 0, maxPriorMove: 50, maxPoleBars: 5000, minBoxBars: 1, minBoxPole: 0, maxBoxBars: 5000, maxBoxDepth: 5, maxBoxSlope: 20 };
const opened = (P: typeof FLAG_V0, closeTop: number, cut = P.wave.box.cut) => ({ ...P, families: ['wave'], wave: { ...P.wave, box: { ...P.wave.box, ...OPEN_A, closeTop, cut } } });
/* a picture is read as the engine that drew it read the box (CP117): galleries C2 to C4 with the top at the box's
   highest high (wave.box.closeTop 0); later keys say their closeTop; the cases as the profiles read them */
const HIGH_TOP = new Set(['C2', 'C3', 'C4']);
const OPEN = { loose: [opened(FLAG_V0_LOOSE, 0), opened(FLAG_V0_LOOSE, 1)], strict: [opened(FLAG_V0, 0), opened(FLAG_V0, 1)] };
/* the same with the pole reader off: how the pictures were drawn */
const DRAWN = { loose: [opened(FLAG_V0_LOOSE, 0, 0), opened(FLAG_V0_LOOSE, 1, 0)], strict: [opened(FLAG_V0, 0, 0), opened(FLAG_V0, 1, 0)] };
const endOf = (p: Pattern) => p.anchors.find(a => a.role === 'pole_end')!.index;
/* the pattern the engine reads now on the top of the one that was drawn: the same type, top and kind of box (continued
   or not) AND confirmed on the same bar (both unconfirmed counts as the same): the box the user saw. A top whose box the
   engine now ends elsewhere is another structure, not the picture judged: it is listed as not found, never read on its
   first candidate (re-check rc1 B2-2, ERRORS M1331: C4 c21 and C8 c05 stood in the labels as boxes of 20 and 17 bars
   where the user saw 62 and 129) */
const now = (list: Pattern[], p0: Pattern) => { const c = list.filter(q => q.type === p0.type && !q.id.includes(':ltf') && endOf(q) === endOf(p0) && q.fingerprint.box_continued === p0.fingerprint.box_continued); return c.find(q => q.times.confirmed === p0.times.confirmed) ?? null };
/* the galleries drawn from Strict (their keys may not say) */
const STRICT_TAGS = new Set<string>();
const datasetOf = new Map<string, string>();
for(const d of fs.readdirSync(DATASETS)){ const m = path.join(DATASETS, d, 'manifest.json'); if(fs.existsSync(m)) datasetOf.set(JSON.parse(fs.readFileSync(m, 'utf8')).snapshot_id, d) }
const stocks = new Map<string, Stock>(), full = new Map<string, Pattern[]>();
/* the bars from WARM before the wedge's first point to SPAN after it; the whole history only when that does not find it */
const WARM = 600, SPAN = 600;
function find(dataset: string, ticker: string, profile: 'loose' | 'strict', id: string, ct: number) {
  const sk = dataset + '/' + ticker;
  if(!stocks.has(sk)) stocks.set(sk, loadFrom(path.join(DATASETS, dataset), ticker));
  const st = stocks.get(sk)!, first = st.T.indexOf(id.split(':')[1] ?? '');
  if(first >= 0){
    const a = Math.max(0, first - WARM), b = Math.min(st.T.length, first + SPAN);
    const w: Stock = { ...st, T: st.T.slice(a, b), O: st.O.slice(a, b), H: st.H.slice(a, b), L: st.L.slice(a, b), C: st.C.slice(a, b), V: st.V.slice(a, b) };
    const p0 = (scanPatterns(w, DRAWN[profile][ct]).patterns as Pattern[]).find(q => q.id === id);
    if(p0){ const p = now(scanPatterns(w, OPEN[profile][ct]).patterns as Pattern[], p0); return p ? { st: w, p } : null }
  }
  const k = profile + '/' + ct + '/' + sk;
  if(!full.has(k)){ full.set(k, scanPatterns(st, OPEN[profile][ct]).patterns as Pattern[]); full.set('drawn/' + k, scanPatterns(st, DRAWN[profile][ct]).patterns as Pattern[]) }
  const p0 = full.get('drawn/' + k)!.find(q => q.id === id), p = p0 ? now(full.get(k)!, p0) : null;
  return p ? { st, p } : null;
}
const val = (p: Pattern, rule: string) => { const c = p.checks.find(x => x.rule === rule); return c ? Number(c.value) : null };
const r6 = (x: number | null) => x === null || !Number.isFinite(x) ? null : Math.round(x * 1e6) / 1e6;
/* the bar a picture was cut at, as its key says (the breakout the user saw): the length and the wait are read there. A
   gallery whose key does not say (W1 and D1, drawn by engines that broke out on the sloping line or waited without a
   limit) says nothing about those two limits */
function figures(p: Pattern) {
  const f = p.fingerprint as Record<string, number | null>, r6 = (x: number | null | undefined) => x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e6) / 1e6;
  return { box_bars: r6(f.box_bars), box_pole: r6(f.box_to_pole), slope: r6(f.box_slope === null || f.box_slope === undefined ? null : Math.abs(f.box_slope)), depth: r6(f.box_depth),
    prior: r6(f.prior_move), pole_atr: r6(f.pole_atr), pole_bars: r6(f.pole_bars), pole_whole_bars: r6(f.pole_whole_bars), touches_top: r6(f.box_touches_top), touches_bottom: r6(f.box_touches_bottom), box_shape: r6(f.box_shape), box_shape_height: r6(f.box_shape_height), confirmed: p.times.confirmed !== null };
}
const items: unknown[] = [], missing: string[] = [];
for(const line of fs.readFileSync(path.join(LABELS, 'wave_answers.txt'), 'utf8').split('\n').filter(l => /^[A-Z]\d+ /.test(l))){
  const [tag, ...rest] = line.trim().split(/\s+/), keyFile = path.join(HERE, 'out', 'wave_gallery', `key-${tag}.json`);
  if(tag === 'C1') continue;                                          // the old wave; its corrections are cases
  if(!fs.existsSync(keyFile)) throw new Error(`wave_answer_labels: ${keyFile} is missing (the gallery's key, kept out of Git)`);
  const key = JSON.parse(fs.readFileSync(keyFile, 'utf8')), dataset = datasetOf.get(key.snapshot_id ?? key.snapshot);
  if(!dataset) throw new Error(`wave_answer_labels: no dataset with snapshot ${key.snapshot_id}`);
  const profile = key.profile === 'strict' || STRICT_TAGS.has(tag) ? 'strict' : 'loose';
  const byId = new Map(key.items.map((x: { id: string }) => [x.id, x]));
  for(const a of rest){
    const [id, answer] = a.split('='), it = byId.get(id) as { ticker: string; patternId: string; cut_date_index?: number; cut?: number } | undefined;
    if(answer === 'R' || answer === 'T' || answer === 'S') continue;   // T (C7) the touch points, S (C8) the double or triple drawn are wrong: the picture says nothing of the limits
    if(!it) throw new Error(`wave_answer_labels: ${tag} ${id} is not in its key`);
    const ct = key.closeTop ?? (HIGH_TOP.has(tag) ? 0 : 1);
    const got = find(dataset, it.ticker, profile, it.patternId, ct) ?? find(dataset, it.ticker, profile === 'strict' ? 'loose' : 'strict', it.patternId, ct);
    if(!got) { missing.push(`${tag} ${id}`); continue }
    items.push({ source: `${tag} ${id}`, kind: 'gallery', type: got.p.type, answer, ...figures(got.p) });
  }
}
for(const c of JSON.parse(fs.readFileSync(path.join(LABELS, 'wave_cases.json'), 'utf8')).cases){
  const got = find(c.dataset, c.ticker, 'loose', c.id, c.closeTop ?? FLAG_V0_LOOSE.wave.box.closeTop);
  if(!got) { missing.push(c.case); continue }
  items.push({ source: c.case, kind: 'case', type: got.p.type, answer: c.answer, ...figures(got.p) });
}
/* gallery T3 (CP187, CP188): the pictures of the box reader whose cut pole the user called right or fine, read at the bar
   the picture ended at with the limits opened; a picture the engine reads on another pole than T3 showed says nothing */
const T3 = JSON.parse(fs.readFileSync(path.join(LABELS, 'pole_cut.json'), 'utf8')).t3 as { id: string; reader: string; answer: string; new_bars: number }[];
const t3Key = path.join(HERE, 'out', 'pole_cut_gallery', 'key-T3.json');
if(!fs.existsSync(t3Key)) throw new Error(`wave_answer_labels: ${t3Key} is missing (the gallery's key, kept out of Git)`);
const t3Items = new Map((JSON.parse(fs.readFileSync(t3Key, 'utf8')).items as { id: string; set: string; ticker: string; pole_end: number; cut: number }[]).map(x => [x.id, x]));
for(const t of T3){
  if(t.reader !== 'box' || (t.answer !== 'B' && t.answer !== 'K')) continue;
  const it = t3Items.get(t.id)!, sk = it.set + '/' + it.ticker;
  if(!stocks.has(sk)) stocks.set(sk, loadFrom(path.join(DATASETS, it.set), it.ticker));
  const st = stocks.get(sk)!, n = it.cut + 1, bars = { ...st, T: st.T.slice(0, n), O: st.O.slice(0, n), H: st.H.slice(0, n), L: st.L.slice(0, n), C: st.C.slice(0, n), V: st.V.slice(0, n) };
  const p = (scanPatterns(bars, OPEN.strict[FLAG_V0.wave.box.closeTop]).patterns as Pattern[]).find(q => q.type.startsWith('continuation_') && !q.id.includes(':ltf') && endOf(q) === it.pole_end && q.fingerprint.box_continued === 0);
  if(!p || p.fingerprint.pole_bars !== t.new_bars) { missing.push(`T3 ${t.id}`); continue }
  items.push({ source: `T3 ${t.id}`, kind: 'gallery', type: p.type, answer: 'Y', ...figures(p) });
}
/* a wedge the engine no longer draws on the same points (the engine changed since the gallery) has no figures: listed,
   not guessed; a case must be found */
const missedCases = missing.filter(m => !/^[A-Z]\d+ [cp]\d+$/.test(m));
if(missedCases.length) throw new Error('wave_answer_labels: a case is not found with the limits opened: ' + missedCases.join('; '));
fs.writeFileSync(path.join(LABELS, 'wave.json'), JSON.stringify({ about: 'Answers to the continuation type A galleries and the user\'s type A cases, with the figures the derived limits judge (verification/chart_patterns/wave_answer_labels.ts). No stock, date or price. pole_cut: the pole reader the pictures were read with (wave.box.cut and its form, CP188).', pole_cut: { cut: FLAG_V0.wave.box.cut, cutShare: FLAG_V0.wave.box.cutShare, cutBars: FLAG_V0.wave.box.cutBars, cutSize: FLAG_V0.wave.box.cutSize, cutMinAtr: FLAG_V0.wave.box.cutMinAtr }, not_found: missing, items }, null, 1) + '\n');
console.log(JSON.stringify({ items: items.length, not_found: missing.length, by_answer: items.reduce((m: Record<string, number>, x: any) => ({ ...m, [x.answer]: (m[x.answer] ?? 0) + 1 }), {}) }));
