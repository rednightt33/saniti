/* EXEC-CHART-PATTERNS (CP36): the sideways channel of the engine (sideways.ts) against the galleries' draft. The training
   set of CP_DATASET is scanned for that family alone; printed: its confirmed first-of-group breaks per length class and
   side, how many carry the lower-timeframe mark, how many follow another break of their side within 4 bars (the draft skipped those), and, for each gallery key given, whether the engine reports the break
   the user judged (same stock, same side, same bar; `near`: within 3 bars) per answer.

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs verification/chart_patterns/sideways_check.ts [key.json answers.json]... */
import fs from 'node:fs'; import path from 'node:path';
import { FLAG_V0, scanPatterns } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { DATA_DIR, load, setOf } from './replay.ts';
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8')), config = { ...FLAG_V0, families: ['sideways'] };
const by = new Map<string, { T: string[]; ps: any[] }>(), tally: Record<string, number> = {};
let total = 0, marked = 0, listed = 0, soonAfter = 0;
for(const { ticker } of manifest.tickers){
  const st = load(ticker), all = scanPatterns(st, config).patterns as any[];
  const ps = all.filter(p => p.times.confirmed !== null && !p.duplicateOf && setOf(p, st.T, manifest.split.test_from, config.maxOutcomeBars).set === 'train');
  listed += all.filter(p => setOf(p, st.T, manifest.split.test_from, config.maxOutcomeBars).set === 'train').length; by.set(ticker, { T: st.T, ps });   // the training set only
  for(const p of ps) if(ps.some(q => q !== p && q.dir === p.dir && p.times.confirmed - q.times.confirmed >= 1 && p.times.confirmed - q.times.confirmed <= 4)) soonAfter++;
  for(const p of ps){ const n = p.fingerprint.box_bars, k = `${p.type} ${n < 25 ? '15-24' : n < 40 ? '25-39' : '40-60'}`; tally[k] = (tally[k] ?? 0) + 1; total++; if(p.flags.lowerTimeframe) marked++ }
}
console.log(JSON.stringify({ confirmed: total, lower_timeframe_mark: marked, within_4_bars_after_another_of_its_side: soonAfter, all_listed_with_unbroken: listed, tally }));
const args = process.argv.slice(2);
for(let i = 0; i + 1 < args.length; i += 2){
  const key = JSON.parse(fs.readFileSync(args[i], 'utf8')).items, ans = JSON.parse(fs.readFileSync(args[i + 1], 'utf8')).answers, r: Record<string, number> = {}, rows: string[] = [];
  for(const it of key){
    const g = by.get(it.ticker)!, t = g.T.indexOf(it.patternId.split(':')[2]), mine = g.ps.filter(p => p.dir === it.d);
    const hit = mine.find(p => p.times.confirmed === t), near = mine.find(p => Math.abs(p.times.confirmed - t) <= 3);
    const k = `${ans[it.id]} ${hit ? 'found' : near ? 'near' : 'missed'}`; r[k] = (r[k] ?? 0) + 1;
    rows.push(`${it.id} ${ans[it.id]} ${it.bars}>${hit ? hit.fingerprint.box_bars : near ? 'near' : '-'}`);
  }
  console.log(path.basename(args[i]), JSON.stringify(r)); console.log(rows.join(' | '));
}
