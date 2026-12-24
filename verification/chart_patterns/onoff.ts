/* EXEC-CHART-PATTERNS (CP22: what the engine reported before must stay): what a profile switch changes in the strict
   profile. The training set of CP_DATASET is scanned twice, with FLAG_V0 and with the override given; printed per type:
   confirmed first-of-group patterns with the override (`off`), with FLAG_V0 (`on`), and how many of `off` have no
   confirmed first-of-group pattern of the same type on the same last pole or structure point confirmed at the same bar
   in `on` (`lost`, with what became of them: confirmed at another bar, a duplicate, or absent).

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs verification/chart_patterns/onoff.ts '{"poleStartFar":false}' */
import fs from 'node:fs'; import path from 'node:path';
import { FLAG_V0, scanPatterns } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { DATA_DIR, load, setOf } from './replay.ts';
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const off = { ...FLAG_V0, ...JSON.parse(process.argv[2]) }, a: Record<string, number> = {}, b: Record<string, number> = {}, lost: Record<string, number> = {}, became: Record<string, number> = {};
let sameBarTarget = 0, targetMoved = 0;
const k1 = (p: any) => `${p.type}|${p.anchors[1].index}`;
for(const { ticker } of manifest.tickers){
  const st = load(ticker);
  const keep = (c: any) => (scanPatterns(st, c).patterns as any[]).filter(p => p.times.confirmed !== null && setOf(p, st.T, manifest.split.test_from, c.maxOutcomeBars).set === 'train');
  const A = keep(off), B = keep(FLAG_V0), bPrim = new Map<string, any[]>(), bAll = new Map<string, any[]>();
  for(const p of B){ if(!p.duplicateOf) bPrim.set(k1(p), [...(bPrim.get(k1(p)) ?? []), p]); bAll.set(k1(p), [...(bAll.get(k1(p)) ?? []), p]) }
  for(const p of A.filter(p => !p.duplicateOf)){
    a[p.type] = (a[p.type] ?? 0) + 1;
    const same = (bPrim.get(k1(p)) ?? []).find(q => q.times.confirmed === p.times.confirmed);
    if(same){ sameBarTarget++; if(same.levels.target !== p.levels.target) targetMoved++; continue }
    lost[p.type] = (lost[p.type] ?? 0) + 1;
    const why = (bPrim.get(k1(p)) ?? []).length ? 'confirmed_at_another_bar' : (bAll.get(k1(p)) ?? []).length ? 'duplicate' : 'absent'; became[why] = (became[why] ?? 0) + 1;
  }
  for(const p of B.filter(p => !p.duplicateOf)) b[p.type] = (b[p.type] ?? 0) + 1;
}
const s = (o: Record<string, number>) => Object.values(o).reduce((x, y) => x + y, 0);
for(const t of Object.keys({ ...a, ...b }).sort()) if(a[t] !== b[t] || lost[t]) console.log(t.padEnd(28), 'off', a[t] ?? 0, 'on', b[t] ?? 0, 'lost', lost[t] ?? 0);
console.log(JSON.stringify({ off: s(a), on: s(b), lost: s(lost), became, kept_at_the_same_bar: sameBarTarget, of_those_target_moved: targetMoved }));
