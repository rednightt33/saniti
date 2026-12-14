/* EXEC-CHART-PATTERNS F1 step 1.8: the jury of a review round, by code (no model). Reads the workflow's journal (the
   scouts' and the verifiers' answers), the round's key.json and the snapshot; writes out/round<N>/judged.json and
   prints the round's figures.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/judge.ts --round 1 --journal <the workflow's journal.jsonl>

   - A candidate is ELIGIBLE when both verifiers say eligible, NOT ELIGIBLE when both say not eligible, else DISPUTED
     (they differ, or one is unsure): disputed items go to the user.
   - Traps (lines laid where they fit nothing) must be refused and controls (clean synthetic flags) accepted: the share
     each verifier gets right says whether its verdicts mean anything.
   - Precision of the engine's candidates = eligible / all candidates (strict), with the disputed counted as half in
     the "mid" figure; per direction. Not a final-test figure: this is the training set, the loose profile.
   - Recall: every flag a scout marked on a plain window, matched to what the engine reported on the same bars (same
     direction, the engine's pole end within 6 bars of the scout's, or the two spans overlapping by half of the shorter):
     found with a breakout, found without one (seen forming or awaiting only), or missed; for the loose, the v0 and the
     v1-candidate profile. That match is generous: it also counts another structure on the same bars (round 1's
     analysis, finding 5). The STRICT match is the one to read: the engine's pole end within 2 bars of the scout's and
     its breakout after the pole end and no later than 5 bars past the mark's end. A scout's mark is itself unverified:
     recall is against the scouts, medium and high confidence apart. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, FLAG_V1_CANDIDATE, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { load } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const opt = (name: string, d = '') => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const dir = path.join(HERE, 'out', `round${opt('--round', '1')}`), journal = opt('--journal');
const key = JSON.parse(fs.readFileSync(path.join(dir, 'key.json'), 'utf8')).items as Record<string, any>;
const lines = fs.readFileSync(journal, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
const labelOf = new Map<string, string>(lines.filter(l => l.type === 'started').map(l => [l.agentId, l.label]));
const results = lines.filter(l => l.type === 'result').map(l => ({ label: labelOf.get(l.agentId) ?? String(l.label ?? l.key), value: l.result ?? l.value }));

/* ---- verifiers ---- */
type V = { id: string; plain_seen: string; verdict: 'eligible' | 'not_eligible' | 'unsure'; main_reason: string } & Record<string, unknown>;
const votes = new Map<string, { who: string; v: V }[]>();
for(const r of results) if(r.label.startsWith('verify:')) for(const it of r.value.items as V[]) votes.set(it.id, [...(votes.get(it.id) ?? []), { who: r.label.slice(-1), v: it }]);
const CHECKS = ['pole_clear', 'lines_on_swings', 'channel_parallel', 'drift_against_pole', 'proportion_ok', 'breakout_real'];
const judged: any[] = [];
const per: Record<string, Record<string, number>> = {};
const add = (g: string, k: string, n = 1) => { (per[g] ??= {})[k] = ((per[g] ??= {})[k] ?? 0) + n };
for(const [id, k] of Object.entries(key)){
  if(k.kind === 'window') continue;
  const vs = (votes.get(id) ?? []).sort((a, b) => a.who < b.who ? -1 : 1);
  if(vs.length !== 2) { add('missing', k.kind); continue }
  const [a, b] = vs.map(x => x.v.verdict);
  const jury = a === 'eligible' && b === 'eligible' ? 'eligible' : a === 'not_eligible' && b === 'not_eligible' ? 'not_eligible' : 'disputed';
  judged.push({ id, ...k, jury, verdicts: [a, b], plain: vs.map(x => x.v.plain_seen), reasons: vs.map(x => x.v.main_reason),
    checks: Object.fromEntries(CHECKS.map(c => [c, vs.map(x => x.v[c])])) });
  for(const x of vs){
    add(`verifier ${x.who}`, `${k.kind}:${x.v.verdict}`);
    if(k.kind === 'candidate') for(const c of CHECKS) if(x.v.verdict !== 'eligible' && x.v[c] === false) add('why not (checks failed, per vote)', c);
  }
  if(k.kind === 'candidate'){
    add(`jury ${k.type}`, jury); add('jury all', jury);
    add('agreement', a === b ? 'same' : (a === 'unsure' || b === 'unsure') ? 'one unsure' : 'opposite');
    const want = k.type === 'bullish_flag' ? 'bullish_flag' : 'bearish_flag';
    add('blind pass (plain picture, per vote)', vs[0].v.plain_seen === want ? 'saw the claimed flag' : vs[0].v.plain_seen);
    add('blind pass (plain picture, per vote)', vs[1].v.plain_seen === want ? 'saw the claimed flag' : vs[1].v.plain_seen);
    add(`jury by blind pass: ${vs.filter(x => x.v.plain_seen === want).length} of 2 saw it`, jury);
  }
}
const cand = judged.filter(j => j.kind === 'candidate');
const kappa = (() => {                                                     // Cohen's kappa of the two verifiers on the candidates, three classes
  const cls = ['eligible', 'not_eligible', 'unsure'], n = cand.length; let po = 0; const pa = [0, 0, 0], pb = [0, 0, 0];
  for(const j of cand){ if(j.verdicts[0] === j.verdicts[1]) po++; pa[cls.indexOf(j.verdicts[0])]++; pb[cls.indexOf(j.verdicts[1])]++ }
  const pe = cls.reduce((s, _, i) => s + pa[i] * pb[i], 0) / (n * n); return n ? (po / n - pe) / (1 - pe) : null;
})();
const rate = (g: Record<string, number> | undefined) => { const e = g?.eligible ?? 0, d = g?.disputed ?? 0, x = g?.not_eligible ?? 0, n = e + d + x; return n ? { n, eligible: e, disputed: d, not_eligible: x, precision_strict: +(e / n).toFixed(3), precision_mid: +((e + d / 2) / n).toFixed(3), precision_lenient: +((e + d) / n).toFixed(3) } : null };

/* ---- fingerprint: the eligible against the not eligible (medians), for the calibration analyst ---- */
const med = (a: number[]) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null };
const fp: Record<string, unknown> = {};
for(const f of Object.keys(cand[0]?.fingerprint ?? {})){
  const of = (jury: string) => cand.filter(j => j.jury === jury).map(j => j.fingerprint[f]).filter((x: unknown) => typeof x === 'number') as number[];
  const e = of('eligible'), x = of('not_eligible');
  fp[f] = { eligible_median: med(e), not_eligible_median: med(x), n: [e.length, x.length] };
}

/* ---- scouts: recall ---- */
const scouts = results.filter(r => r.label.startsWith('scout:')).flatMap(r => r.value.windows as { id: string; flags: any[] }[]);
const scans = new Map<string, Record<string, Pattern[]>>();
const scanOf = (ticker: string) => { if(!scans.has(ticker)){ const s = load(ticker); scans.set(ticker, { loose: scanPatterns(s, FLAG_V0_LOOSE).patterns, v0: scanPatterns(s, FLAG_V0).patterns, v1: scanPatterns(s, FLAG_V1_CANDIDATE).patterns }) } return scans.get(ticker)! };
const recall: Record<string, Record<string, number>> = {}, marks: any[] = [];
let windowsWithFlag = 0;
for(const w of scouts){
  const k = key[w.id]; if(!k) continue;
  if(w.flags.length) windowsWithFlag++;
  for(const fl of w.flags){
    const a0 = k.i0 + fl.pole_start, a1 = k.i0 + fl.pole_end, a2 = k.i0 + fl.flag_end, want = fl.direction === 'bullish' ? 'bullish_flag' : 'bearish_flag';
    const found: Record<string, string> = {};
    for(const prof of ['loose', 'v0', 'v1']){
      let best = 'missed', strict = 'missed';
      for(const p of scanOf(k.ticker)[prof]){
        if(p.type !== want) continue;
        const e0 = p.anchors[0].index, e1 = p.anchors[1].index, e2 = p.times.confirmed ?? p.times.outcome ?? p.anchors[4].index;
        const overlap = Math.min(a2, e2) - Math.max(a0, e0), shorter = Math.min(a2 - a0, e2 - e0);
        if(Math.abs(e1 - a1) <= 2 && p.times.confirmed !== null && p.times.confirmed > a1 && p.times.confirmed <= a2 + 5) strict = 'found';
        if(Math.abs(e1 - a1) <= 6 || (shorter > 0 && overlap / shorter >= 0.5)){ if(p.times.confirmed !== null) best = 'found with a breakout'; else if(best === 'missed') best = 'found, no breakout' }
      }
      found[prof] = best; found[`${prof} strict`] = strict;
      (recall[`recall ${prof}, strict: all marks`] ??= {})[strict] = ((recall[`recall ${prof}, strict: all marks`] ??= {})[strict] ?? 0) + 1;
      for(const g of [`recall ${prof}: all marks`, `recall ${prof}: ${fl.confidence} confidence`, `recall ${prof}: ${fl.direction}`, `recall ${prof}: ${k.how} windows`]) (recall[g] ??= {})[best] = ((recall[g] ??= {})[best] ?? 0) + 1;
    }
    marks.push({ window: w.id, how: k.how, ...fl, found });
  }
}
fs.writeFileSync(path.join(dir, 'judged.json'), JSON.stringify({ items: judged, scout_marks: marks }, null, 1));
const out = {
  round: opt('--round', '1'), agents: results.map(r => r.label).sort(),
  items_judged: judged.length, candidates: cand.length, cohen_kappa: kappa === null ? null : +kappa.toFixed(3),
  verifiers: Object.fromEntries(Object.entries(per).filter(([g]) => g.startsWith('verifier')).sort()),
  agreement_on_candidates: per.agreement,
  precision: { all: rate(per['jury all']), bullish_flag: rate(per['jury bullish_flag']), bearish_flag: rate(per['jury bearish_flag']) },
  blind_pass: per['blind pass (plain picture, per vote)'],
  jury_by_blind_pass: Object.fromEntries(Object.entries(per).filter(([g]) => g.startsWith('jury by blind')).sort()),
  why_not: Object.fromEntries(Object.entries(per['why not (checks failed, per vote)'] ?? {}).sort((a, b) => b[1] - a[1])),
  scouts: { windows: scouts.length, windows_with_a_flag: windowsWithFlag, marks: marks.length, recall: Object.fromEntries(Object.entries(recall).sort()) },
  fingerprint_medians: fp, missing: per.missing ?? {},
};
fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(out, null, 1));
const { fingerprint_medians: _f, ...short } = out;
console.log(JSON.stringify(short, null, 1));
