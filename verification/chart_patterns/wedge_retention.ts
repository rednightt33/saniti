/* EXEC-CHART-PATTERNS, Refine: wedges (CP89, the user 2026-12-19 "Go, toleransi 10%"): does the engine now report the
   wedges the user accepted in the galleries? For every picture of the galleries' keys (out/wedge_gallery/key-<tag>.json)
   the stock is scanned again (consolidation family, the profile named) and the wedge on the same confirmed points is
   looked up: confirmed at the gallery's cut bar, confirmed at another bar, listed but not confirmed (its stage, its
   reason and the rules that fail), or not listed. With the answers given, the table is per answer: the yes kept and the
   not-yes removed. Reads the dataset (CP_DATASET) and the keys; prints only.

     CP_DATASET=idx_1d_300 node … verification/chart_patterns/wedge_retention.ts [--profile loose|v0] 'W4=w01=Y w02=Y …' 'V1=…' */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { load } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), pi = args.indexOf('--profile'), profile = pi >= 0 ? args[pi + 1] : 'loose', verbose = args.includes('--verbose');
const cfg = { ...(profile === 'v0' ? FLAG_V0 : FLAG_V0_LOOSE), families: ['consolidation'] };
const sets = args.filter(a => /^[WV]\d=/.test(a)).map(a => [a.slice(0, 2), Object.fromEntries(a.slice(3).trim().split(/\s+/).map(x => x.split('=')))] as [string, Record<string, string>]);
const tail = (id: string) => id.slice(id.indexOf(':') + 1).replace(/:near$|:band$/g, '');
const tally: Record<string, Record<string, number>> = {};
for(const [tag, ans] of sets){
  const key = JSON.parse(fs.readFileSync(path.join(HERE, 'out', 'wedge_gallery', `key-${tag}.json`), 'utf8'));
  for(const it of key.items){
    if(it.distances === undefined) continue;                        // W1: cut at the engine's old breakout, no cut bar
    const st = load(it.ticker), ps = (scanPatterns(st, cfg).patterns as Pattern[]).filter(p => (p.type === 'falling_wedge' || p.type === 'rising_wedge') && tail(p.id) === tail(it.patternId));
    const p = ps.find(x => x.times.confirmed !== null) ?? ps[0];
    const how = !p ? 'not listed' : p.times.confirmed === it.cut_date_index ? 'confirmed at the cut' : p.times.confirmed !== null ? 'confirmed at another bar' : `listed, ${p.stage}`;
    const a = ans[it.id] === 'Y' ? 'yes' : 'not yes';
    ((tally[a] ??= {})[how] ??= 0), tally[a][how]++;
    if(verbose && how !== 'confirmed at the cut') console.log(tag + it.id, ans[it.id], how, p ? JSON.stringify({ at: p.times.confirmed, cut: it.cut_date_index, reason: p.flags.deadReason, fails: p.checks.filter(c => !c.pass).map(c => `${c.rule} ${Number(c.value).toFixed(2)}`), last: p.anchors[p.anchors.length - 1].index }) : '');
  }
}
console.log(JSON.stringify({ profile: cfg.profile, tally }, null, 1));
