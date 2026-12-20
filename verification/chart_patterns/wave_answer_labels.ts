/* EXEC-CHART-PATTERNS CP113: the answer labels of continuation type A (wave.ts with wave.box.on), the input of
   scripts/chart_pattern_limits.py, as wedge_answer_labels.ts is for the wedges. Reads labels/wave_answers.txt (C2 and
   later type A galleries; C1 judged the old wave and enters only through the cases), the keys in out/wave_gallery and
   labels/wave_cases.json; scans the bars around each pattern with type A on and its limits opened; writes labels/wave.json:
   answers and the figures the box limits judge (the box's span, against the pole, its slope, depth, the move against the
   pole before it, the pole's height and length), no stock, date or price.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/wave_answer_labels.ts */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { loadFrom, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), LABELS = path.join(HERE, 'labels'), DATASETS = path.join(HERE, 'datasets');
const OPEN_A = { on: 1, minTouchTop: 0, minTouchBottom: 0, minBoxShape: 0, minShapeHeightAtr: 0, minPoleAtr: 0, maxPriorMove: 50, maxPoleBars: 5000, minBoxBars: 1, minBoxPole: 0, maxBoxBars: 5000, maxBoxDepth: 5, maxBoxSlope: 20 };
const opened = (P: typeof FLAG_V0, closeTop: number) => ({ ...P, families: ['wave'], wave: { ...P.wave, box: { ...P.wave.box, ...OPEN_A, closeTop } } });
/* a picture is read as the engine that drew it read the box (CP117): galleries C2 to C4 with the top at the box's
   highest high (wave.box.closeTop 0); later keys say their closeTop; the cases as the profiles read them */
const HIGH_TOP = new Set(['C2', 'C3', 'C4']);
const OPEN = { loose: [opened(FLAG_V0_LOOSE, 0), opened(FLAG_V0_LOOSE, 1)], strict: [opened(FLAG_V0, 0), opened(FLAG_V0, 1)] };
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
    const p = (scanPatterns(w, OPEN[profile][ct]).patterns as Pattern[]).find(q => q.id === id);
    if(p) return { st: w, p };
  }
  const k = profile + '/' + ct + '/' + sk;
  if(!full.has(k)) full.set(k, scanPatterns(st, OPEN[profile][ct]).patterns as Pattern[]);
  const p = full.get(k)!.find(q => q.id === id);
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
    prior: r6(f.prior_move), pole_atr: r6(f.pole_atr), pole_bars: r6(f.pole_bars), touches_top: r6(f.box_touches_top), touches_bottom: r6(f.box_touches_bottom), box_shape: r6(f.box_shape), box_shape_height: r6(f.box_shape_height), confirmed: p.times.confirmed !== null };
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
/* a wedge the engine no longer draws on the same points (the engine changed since the gallery) has no figures: listed,
   not guessed; a case must be found */
const missedCases = missing.filter(m => !/^[A-Z]\d+ c\d+$/.test(m));
if(missedCases.length) throw new Error('wave_answer_labels: a case is not found with the limits opened: ' + missedCases.join('; '));
fs.writeFileSync(path.join(LABELS, 'wave.json'), JSON.stringify({ about: 'Answers to the continuation type A galleries and the user\'s type A cases, with the figures the derived limits judge (verification/chart_patterns/wave_answer_labels.ts). No stock, date or price.', not_found: missing, items }, null, 1) + '\n');
console.log(JSON.stringify({ items: items.length, not_found: missing.length, by_answer: items.reduce((m: Record<string, number>, x: any) => ({ ...m, [x.answer]: (m[x.answer] ?? 0) + 1 }), {}) }));
