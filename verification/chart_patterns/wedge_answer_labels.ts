/* EXEC-CHART-PATTERNS CP109 (the user 2026-12-20: "Ok, wedge dulu.. galeri"; on doubles 2026-12-19: "aturan ini tidak
   bisa di hardcode ya.. harus terus di adjust berdasarkan jawaban saya distribusinya dimana"): the answer labels of
   falling and rising wedges, the input of scripts/chart_pattern_limits.py, as reversal_labels.ts is for the doubles.

   Reads the user's answers (labels/wedge_answers.txt), the galleries' keys (out/wedge_gallery/key-<tag>.json: which
   stock and pattern each picture was) and the user's screenshot cases (labels/wedge_cases.json). For each answered wedge
   it scans the bars around it with the engine of the working tree, every wedge limit opened, and reads from the engine's
   own checks the figures those limits judge: its size (ATR), its length to the breakout and to its last high, how open it
   is where the price leaves, how long the price stays on one side, how far the last low dips under the lower line, the
   last leg against the width, the two lines' spans and drifts, the shortest and the last leg in bars, the last low
   against the low before it, and the bars from the close that left the wedge to the breakout. Writes labels/wedge.json:
   answers and figures, no stock, date or price. With --indicators it also writes every indicator of each picture
   (indicator_figures.ts) to out/indicators/wedge.json, which indicator_study.py weighs against the answers (CP130).

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/wedge_answer_labels.ts */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { emptyRun, lineFit } from '../../apps/edge-bff/chartpatterns/src/consolidation.ts';
import { indicatorFigures, type Row } from './indicator_figures.ts';
import { firstBar, loadFrom, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), LABELS = path.join(HERE, 'labels'), DATASETS = path.join(HERE, 'datasets');
const OPEN_W = { minHeightAtr: 0, minBars: 1, maxBars: 5000, minOpenWidth: 0, maxOneSide: 1, containTol: 1, minLastLeg: 0, minAnchorSpan: 0, minConverge: 0,
  maxDrift: 20, minLegBars: 1, minLastLegBars: 1, maxLastLowAbove: 5, maxWaitBars: 500, maxWaitShare: 5000, emptyOver: 0.3, maxEmptyRun: 1, levelFloor: 0, maxLevelHeight: 1000000, lineTol: 0, tidyMax: 100, maxSkip: 2 };
const opened = (P: typeof FLAG_V0) => ({ ...P, families: ['consolidation'], consolidation: { ...P.consolidation, wedge: { ...P.consolidation.wedge, ...OPEN_W } } });
const OPEN = { loose: opened(FLAG_V0_LOOSE), strict: opened(FLAG_V0) };
/* the galleries drawn from Strict (their keys may not say) */
const STRICT_TAGS = new Set(['W1', 'D1']), CLAIM_READ = new Set(['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7', 'I8', 'I9']);
const datasetOf = new Map<string, string>();
for(const d of fs.readdirSync(DATASETS)){ const m = path.join(DATASETS, d, 'manifest.json'); if(fs.existsSync(m)) datasetOf.set(JSON.parse(fs.readFileSync(m, 'utf8')).snapshot_id, d) }
const stocks = new Map<string, Stock>(), full = new Map<string, Pattern[]>();
/* the bars from WARM before the wedge's first point to SPAN after it; the whole history only when that does not find it */
const WARM = 400, SPAN = 700;
function find(dataset: string, ticker: string, profile: 'loose' | 'strict', id: string, cut?: number) {
  const sk = dataset + '/' + ticker;
  if(!stocks.has(sk)) stocks.set(sk, loadFrom(path.join(DATASETS, dataset), ticker));
  const st = stocks.get(sk)!, first = firstBar(st.T, id);
  if(first >= 0){
    /* a picture's window ends at the bar it was cut at: what came after was never seen, and the scan is far shorter */
    const a = Math.max(0, first - WARM), b = Math.min(st.T.length, cut !== undefined && cut >= first ? cut + 1 : first + SPAN);
    const w: Stock = { ...st, T: st.T.slice(a, b), O: st.O.slice(a, b), H: st.H.slice(a, b), L: st.L.slice(a, b), C: st.C.slice(a, b), V: st.V.slice(a, b) };
    const p = (scanPatterns(w, OPEN[profile]).patterns as Pattern[]).find(q => q.id === id);
    if(p) return { st: w, p };
  }
  const k = profile + '/' + sk;
  if(!full.has(k)) full.set(k, scanPatterns(st, OPEN[profile]).patterns as Pattern[]);
  const p = full.get(k)!.find(q => q.id === id);
  return p ? { st, p } : null;
}
const val = (p: Pattern, rule: string) => { const c = p.checks.find(x => x.rule === rule); return c ? Number(c.value) : null };
/* the shares of the width that may count as empty (scripts/chart_pattern_limits.py wedge_share picks one) */
const SHARES = Array.from({ length: 13 }, (_, i) => 0.16 + 0.02 * i);
const r6 = (x: number | null) => x === null || !Number.isFinite(x) ? null : Math.round(x * 1e6) / 1e6;
/* the bar a picture was cut at, as its key says (the breakout the user saw): the length and the wait are read there. A
   gallery whose key does not say (W1 and D1, drawn by engines that broke out on the sloping line or waited without a
   limit) says nothing about those two limits */
function figures(p: Pattern, st: Stock, seenAt?: string, cutKey?: string | null) {
  const f = p.fingerprint as Record<string, number | null>, first = p.anchors[0].index;
  const cutAt = cutKey ? st.T.indexOf(cutKey) : -1;
  const end = cutAt >= 0 ? cutAt : p.times.confirmed ?? (seenAt ? st.T.findIndex(t => t >= seenAt) : st.T.length - 1);
  /* the bar the price left the wedge, as the engine reads it (its own figure, so a label and its gate say the same) */
  const left = first + (f.bars_inside ?? end - first);
  const open = val(p, 'open_where_price_leaves'), us = val(p, 'upper_anchor_span'), ls = val(p, 'lower_anchor_span');
  /* the empty space for each share of the width that may count as empty: chart_pattern_limits.py picks the share */
  const line = (role: string) => { const q = p.lines.find(l => l.role === role)!; return (x: number) => q.a.price + q.slope * (x - q.a.index) };
  const empties = left > first && p.lines.some(l => l.role === 'upper') && p.lines.some(l => l.role === 'lower')
    ? Object.fromEntries(SHARES.map(o => [o.toFixed(2), r6(emptyRun(first, left, line('upper'), line('lower'), st.H, st.L, o) / (left - first))])) : null;
  const own = val(p, 'no_empty_space');                                  // the same figure as the engine's own check
  if(empties && own !== null && p.times.confirmed !== null && Math.abs(empties['0.30']! - own) > 1e-6) throw new Error(`wedge_answer_labels: ${p.id} empty space ${empties['0.30']}, the engine ${own}`);
  /* the length and the wait are read at the breakout (or the bar the user looked at): unconfirmed, they say nothing */
  const at = cutKey === undefined ? (p.times.confirmed !== null || seenAt) : cutAt >= 0;
  return { size: r6(val(p, 'size_atr')), bars_min: r6(val(p, 'formation_bars')), length: at ? end - first : null, open: r6(open), converge: r6(open === null ? null : 1 - open),
    one_side: r6(val(p, 'price_fills_the_pattern')), empty_runs: empties, below: r6(val(p, 'last_low_above_lower_line')), last_leg_share: r6(val(p, 'last_leg')),
    span: r6(us === null || ls === null ? null : Math.min(us, ls)), drift: r6(Math.max(Math.abs(f.upper_drift ?? 0), Math.abs(f.lower_drift ?? 0))),
    shortest_leg: r6(val(p, 'shortest_leg_bars')), last_leg: r6(val(p, 'last_leg_bars')), last_low_short: r6(val(p, 'last_low_reaches_previous_low')),
    /* the longest over the shortest of its three distances (CP144) */
    gap_ratio: r6(f.gap_ratio ?? null),
    /* how far the floor moves over the wedge, a share of the opening height (CP147): chart_pattern_limits.py picks the fall
       at or under which a floor is level, and the height such a wedge may have */
    floor_fall: r6(f.floor_fall ?? null),
    /* the bars it waited after leaving the wedge against the bars it spent inside (I1 i18) */
    wait: at ? end - left : null, wait_share: at && left > first ? r6((end - left) / (left - first)) : null, confirmed: p.times.confirmed !== null };
}
/* the drawings a case's wedge was picked from, as the profile finds them (same breakout bar, same type; core.ts): how far
   each close past a line is (widths), the touches and the bars; `wanted` the one the user drew. chart_pattern_limits.py
   derives from them how far past a line a close may be and still stand on it (lineTol, CP142) */
function drawings(st: Stock, id: string) {
  const first = firstBar(st.T, id), a = Math.max(0, first - WARM), b = Math.min(st.T.length, first + SPAN), cutOf = (x: number[]) => x.slice(a, b);
  const w: Stock = { ...st, T: st.T.slice(a, b), O: cutOf(st.O), H: cutOf(st.H), L: cutOf(st.L), C: cutOf(st.C), V: cutOf(st.V) };
  return Object.fromEntries(([['strict', FLAG_V0], ['loose', FLAG_V0_LOOSE]] as const).map(([name, P]) => {
    const all = scanPatterns(w, { ...P, families: ['consolidation'] }).patterns as Pattern[], me = all.find(p => p.id === id && p.times.confirmed !== null);
    if(!me) return [name, null];
    const root = me.duplicateOf ?? me.id, group = all.filter(p => (p.id === root || p.duplicateOf === root) && p.type === me.type && p.times.confirmed === me.times.confirmed);
    return [name, group.map(p => {
      const line = (role: string) => { const q = p.lines.find(l => l.role === role)!; return (x: number) => q.a.price + q.slope * (x - q.a.index) }, x0 = p.anchors[0].index;
      const e = Math.max(x0 + (p.fingerprint.bars_inside as number), p.anchors[p.anchors.length - 1].index + 1);
      const { past, touches } = lineFit(x0, e, p.times.confirmed!, line('upper'), line('lower'), w.H, w.L, w.C, Math.min(...P.scales), P.consolidation.wedge.containTol);
      return { wanted: p === me, past: past.map(r6), touches, bars: e - x0 };
    })];
  }));
}
const CASES = JSON.parse(fs.readFileSync(path.join(LABELS, 'wedge_cases.json'), 'utf8')).cases, OF = new Set(CASES.map((c: { of?: string }) => c.of).filter(Boolean));   // a gallery picture that is a case counts once, as the case
const items: unknown[] = [], missing: string[] = [], rows: Row[] = [], IND = process.argv.includes('--indicators');
/* the indicators at the bar the user saw last: the picture's cut, else the breakout, else the bar the user looked at */
function row(source: string, kind: string, answer: string, whole: Stock, st: Stock, p: Pattern, figs: Record<string, unknown>, cut?: number, seenAt?: string, set = 'train') {
  if(!IND) return;
  const ref = cut !== undefined ? st.T.indexOf(whole.T[cut]) : p.times.confirmed ?? (seenAt ? st.T.findIndex(t => t >= seenAt) : st.T.length - 1);
  rows.push({ source, kind, type: p.type, answer, set, figures: figs, indicators: indicatorFigures(whole, st, p, ref) });
}
const ANSWERS = fs.readFileSync(path.join(LABELS, 'wedge_answers.txt'), 'utf8').split('\n').filter(l => /^[A-Z]\d+ /.test(l));
/* a picture shown again (indicator_gallery.ts --again, gallery I8, CP148): its new answer stands for the old one, an
   unsure one too; the key of the later gallery names the earlier picture */
const again = new Set<string>();
for(const line of ANSWERS){
  const [tag, ...rest] = line.trim().split(/\s+/), keyFile = path.join(HERE, 'out', 'wedge_gallery', `key-${tag}.json`);
  if(!fs.existsSync(keyFile)) continue;
  const answered = new Set(rest.map(a => a.split('=')[0]));
  for(const x of JSON.parse(fs.readFileSync(keyFile, 'utf8')).items as { id: string; again?: string | null }[]) if(x.again && answered.has(x.id)) again.add(x.again.replace(':', ' '));
}
for(const line of ANSWERS){
  const [tag, ...rest] = line.trim().split(/\s+/), keyFile = path.join(HERE, 'out', 'wedge_gallery', `key-${tag}.json`);
  /* D1 was drawn by the engine of CP93, whose last low followed the price without a limit: the same points' last low now
     stands elsewhere, so its answers (several about that last point, "titik terakhir janggal") describe no figure of the
     engine's wedges today */
  if(tag === 'D1') continue;
  if(!fs.existsSync(keyFile)) throw new Error(`wedge_answer_labels: ${keyFile} is missing (the gallery's key, kept out of Git)`);
  const key = JSON.parse(fs.readFileSync(keyFile, 'utf8')), dataset = datasetOf.get(key.snapshot_id ?? key.snapshot);
  if(!dataset) throw new Error(`wedge_answer_labels: no dataset with snapshot ${key.snapshot_id}`);
  /* a gallery of the final test set sets no limit until its claim has been read; I1's, I2's and I3's were (CP132,
     CP134, CP135), so their answers are training answers from then on, and the next confirmation shows pictures of its own */
  const locked = key.set === 'test' && !CLAIM_READ.has(tag);
  if(locked && !IND) continue;
  const profile = key.profile === 'strict' || STRICT_TAGS.has(tag) ? 'strict' : 'loose';
  const byId = new Map(key.items.map((x: { id: string }) => [x.id, x]));
  for(const a of rest){
    const [id, answer] = a.split('='), it = byId.get(id) as { ticker: string; patternId: string; cut_date_index?: number; cut?: number } | undefined;
    if(again.has(`${tag} ${id}`)) continue;                             // answered again later
    if(answer === 'R' && !IND) continue;                                // unsure: counts for neither side of a limit
    if(!it) throw new Error(`wedge_answer_labels: ${tag} ${id} is not in its key`);
    const cutIdx = it.cut_date_index ?? it.cut;
    const got = find(dataset, it.ticker, profile, it.patternId, cutIdx) ?? find(dataset, it.ticker, profile === 'strict' ? 'loose' : 'strict', it.patternId, cutIdx);
    if(!got) { if(answer !== 'R') missing.push(`${tag} ${id}`); continue }
    const whole = stocks.get(dataset + '/' + it.ticker)!;
    const figs = figures(got.p, got.st, undefined, typeof cutIdx === 'number' ? whole.T[cutIdx] ?? null : null);
    if(answer !== 'R' && !locked && !OF.has(`${tag} ${id}`)) items.push({ source: `${tag} ${id}`, kind: 'gallery', type: got.p.type, answer, ...figs });
    row(`${tag} ${id}`, 'gallery', answer, whole, got.st, got.p, figs, typeof cutIdx === 'number' ? cutIdx : undefined, undefined, locked ? 'test' : 'train');
  }
}
for(const c of CASES){
  const got = find(c.dataset, c.ticker, 'loose', c.id);
  if(!got) { missing.push(c.case); continue }
  items.push({ source: c.case, kind: 'case', type: got.p.type, answer: c.answer, ...figures(got.p, got.st, c.seen_at),
    ...(c.answer === 'Y' ? { drawings: drawings(stocks.get(c.dataset + '/' + c.ticker)!, c.id) } : {}) });
  row(c.case, 'case', c.answer, stocks.get(c.dataset + '/' + c.ticker)!, got.st, got.p, figures(got.p, got.st, c.seen_at), undefined, c.seen_at);
}
/* a wedge the engine no longer draws on the same points (the engine changed since the gallery) has no figures: listed,
   not guessed; a case must be found */
const missedCases = missing.filter(m => !/^[A-Z]\d+ /.test(m));
if(missedCases.length) throw new Error('wedge_answer_labels: a case is not found with the limits opened: ' + missedCases.join('; '));
fs.writeFileSync(path.join(LABELS, 'wedge.json'), JSON.stringify({ about: 'Answers to the wedge galleries and the user\'s wedge screenshot cases, with the figures the derived limits judge (verification/chart_patterns/wedge_answer_labels.ts). No stock, date or price.', not_found: missing, items }, null, 1) + '\n');
console.log(JSON.stringify({ items: items.length, not_found: missing.length, by_answer: items.reduce((m: Record<string, number>, x: any) => ({ ...m, [x.answer]: (m[x.answer] ?? 0) + 1 }), {}) }));
if(IND){ const dir = path.join(HERE, 'out', 'indicators'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'wedge.json'), JSON.stringify(rows)); console.log(JSON.stringify({ indicators: rows.length, figures: Object.keys(rows[0]?.indicators ?? {}).length })) }
