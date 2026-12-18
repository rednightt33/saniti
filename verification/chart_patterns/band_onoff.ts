/* EXEC-CHART-PATTERNS (CP30, CP22): what the band pole finder (pole.ts bandPole) changes in the strict profile. The
   training set of CP_DATASET is scanned twice, with the finder and without; printed per type: confirmed first-of-group
   patterns without, with, and how many of those without are no longer first of their group with it (`lost`; what
   they became: the duplicate of a band pattern, or absent). CP22: what the engine reported before must stay.

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs verification/chart_patterns/band_onoff.ts */
import fs from 'node:fs'; import path from 'node:path';
import { FLAG_V0, scanPatterns } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { DATA_DIR, load, setOf } from './replay.ts';
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const off = { ...FLAG_V0, bandPole: null }, a: Record<string, number> = {}, b: Record<string, number> = {}, lost: Record<string, number> = {}, lostBecame: Record<string, number> = {}; const ex: string[] = [];
for(const { ticker } of manifest.tickers){
  const st = load(ticker);
  const keep = (c: any) => (scanPatterns(st, c).patterns as any[]).filter(p => p.times.confirmed !== null && setOf(p, st.T, manifest.split.test_from, c.maxOutcomeBars).set === 'train');
  const A = keep(off), B = keep(FLAG_V0), bPrim = new Map(B.filter(p => !p.duplicateOf).map(p => [p.id, p])), bAll = new Map(B.map(p => [p.id, p]));
  for(const p of A.filter(p => !p.duplicateOf)){ a[p.type] = (a[p.type] ?? 0) + 1; if(!bPrim.has(p.id)){ lost[p.type] = (lost[p.type] ?? 0) + 1; const q = bAll.get(p.id); const why = q ? 'duplicate_of:' + (bAll.get(q.duplicateOf)?.fingerprint.pole_from_band ?? bAll.get(q.duplicateOf)?.fingerprint.leg_from_band ?? '?') : 'absent'; lostBecame[why] = (lostBecame[why] ?? 0) + 1; if(ex.length < 6) ex.push(`${p.type} ${why}`) } }
  for(const p of B.filter(p => !p.duplicateOf)) b[p.type] = (b[p.type] ?? 0) + 1;
}
const s = (o: Record<string, number>) => Object.values(o).reduce((x, y) => x + y, 0);
for(const t of Object.keys(b).sort()) if(a[t] !== b[t] || lost[t]) console.log(t.padEnd(28), a[t] ?? 0, b[t], 'lost', lost[t] ?? 0);
console.log('total', s(a), s(b), 'lost', s(lost), JSON.stringify(lostBecame), ex);
