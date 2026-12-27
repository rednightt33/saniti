/* EXEC-CHART-PATTERNS, Refine: wedges (CP195, the user 2026-12-19 "Go, toleransi 10%"): does the engine now report the
   wedges the user accepted in the galleries? For every picture of the galleries' keys (out/wedge_gallery/key-<tag>.json)
   the stock is scanned again (consolidation family, the profile named) and the wedge on the same confirmed points is
   looked up: confirmed at the gallery's cut bar, confirmed at another bar, listed but not confirmed (its stage, its
   reason and the rules that fail), or not listed. With the answers given, the table is per answer: the yes kept and the
   not-yes removed. Reads the dataset (CP_DATASET) and the keys; prints only.

     CP_DATASET=idx_1d_300 node … verification/chart_patterns/wedge_retention.ts [--profile loose|v0] [--verbose] [--figures] 'W4=w01=Y w02=Y …' 'V1=…' */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { load } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), pi = args.indexOf('--profile'), profile = pi >= 0 ? args[pi + 1] : 'loose', verbose = args.includes('--verbose'), figures = args.includes('--figures');
const cfg = { ...(profile === 'v0' ? FLAG_V0 : FLAG_V0_LOOSE), families: ['consolidation'] };
const sets = args.filter(a => /^[WVD]\d=/.test(a)).map(a => [a.slice(0, 2), Object.fromEntries(a.slice(3).trim().split(/\s+/).map(x => x.split('=')))] as [string, Record<string, string>]);
const tail = (id: string) => id.slice(id.indexOf(':') + 1).replace(/:near$|:band$/g, '');
const tally: Record<string, Record<string, number>> = {};
for(const [tag, ans] of sets){
  const key = JSON.parse(fs.readFileSync(path.join(HERE, 'out', 'wedge_gallery', `key-${tag}.json`), 'utf8'));
  for(const it of key.items){
    if(it.distances === undefined && tag[0] !== 'D') continue;      // W1: cut at the engine's old breakout, no cut bar
    if(tag[0] === 'D' && it.class !== 'add') continue;               // D: the pictures the build adds are today's wedges; the removed ones are not
    const st = load(it.ticker), ps = (scanPatterns(st, cfg).patterns as Pattern[]).filter(p => (p.type === 'falling_wedge' || p.type === 'rising_wedge') && tail(p.id) === tail(it.patternId));
    const p = ps.find(x => x.times.confirmed !== null) ?? ps[0];
    const how = !p ? 'not listed' : p.times.confirmed !== null && (tag[0] === 'D' || p.times.confirmed === it.cut_date_index) ? 'confirmed at the cut' : p.times.confirmed !== null ? 'confirmed at another bar' : `listed, ${p.stage}`;
    const a = ans[it.id] === 'Y' ? 'yes' : 'not yes';
    if(figures && p?.times.confirmed != null){ const f = p.fingerprint as Record<string, number>;      // --figures: one line per wedge confirmed now, for the comparison of yes and not-yes
      /* the largest move back inside the last leg (from the leg's running extreme to a later bar's far side), as a share of the pattern's height: a swing the points do not carry */
      const d = p.dir, A = p.anchors, e = A[A.length - 1], h2 = A[A.length - 2], height = Math.max(...A.map(x => x.price)) - Math.min(...A.map(x => x.price));
      let run = d * (d === 1 ? st.L[h2.index] : st.H[h2.index]), back = 0;
      for(let j = h2.index + 1; j <= e.index; j++){ back = Math.max(back, (d * (d === 1 ? st.H[j] : st.L[j]) - run) / height); run = Math.min(run, d * (d === 1 ? st.L[j] : st.H[j])) }
      /* how long the last point kept moving after the close first left the wedge through its breakout-side line (the bar the lines are judged at) */
      const bl = p.lines.find(l => l.role === (d === 1 ? 'upper' : 'lower'))!, at = (x: number) => bl.a.price + bl.slope * (x - bl.a.index);
      let left = -1; for(let j = h2.index + 1; j <= e.index; j++) if(d * (st.C[j] - at(j)) > 0) { left = j; break }
      const moved = left < 0 ? 0 : e.index - left, legAtLeft = left < 0 ? e.index - h2.index : left - h2.index;
      console.log(['FIG', tag + it.id, ans[it.id], f.points, f.last_leg_bars, f.shortest_leg_bars, f.last_low_vs_previous_low?.toFixed(3), f.convergence?.toFixed(2), f.upper_anchor_span_share?.toFixed(2), f.lower_anchor_span_share?.toFixed(2), f.formation_bars, f.longest_one_side_share?.toFixed(2), back.toFixed(3), moved, (moved / (e.index - A[0].index)).toFixed(2)].join(' ')) }
    ((tally[a] ??= {})[how] ??= 0), tally[a][how]++;
    if(verbose && how !== 'confirmed at the cut') console.log(tag + it.id, ans[it.id], how, p ? JSON.stringify({ at: p.times.confirmed, cut: it.cut_date_index, reason: p.flags.deadReason, fails: p.checks.filter(c => !c.pass).map(c => `${c.rule} ${Number(c.value).toFixed(2)}`), last: p.anchors[p.anchors.length - 1].index }) : '');
  }
}
console.log(JSON.stringify({ profile: cfg.profile, tally }, null, 1));
