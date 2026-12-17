/* EXEC-CHART-PATTERNS step 3: what follows a pole (the user 2026-12-15: after a pole many patterns are possible, and
   until one is confirmed we do not know which; the engine can give calibrated suggestions). Per pole of the training
   set (poles.ts scanPoles, the profile's pole = the user's), the first thing that happens after its end:
     tight_flag / flag / pennant   that family's breakout is confirmed on this pole (and how it ended)
     continued                     a close beyond the pole's end before any of them: the pole simply went on
     collapsed                     the price gave back more than maxRollback of the pole before any of them
     nothing                       none of these within maxConsolBars
   Read from bars after the pole's end: this is the LABEL, never a figure. A pole whose window reaches the final-test
   period is left out. Writes out/after_pole/poles-<dataset>-<profile>.json (outside Git).

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/after_pole.ts [--profile v0|loose] */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { F } from '../../apps/edge-bff/terminal/src/calc/indicators.ts';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns, scanPoles } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { DATA_DIR, load } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out', 'after_pole');
const opt = (name: string, d: string) => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const base = opt('--profile', 'v0') === 'loose' ? FLAG_V0_LOOSE : FLAG_V0, config = { ...base, families: ['flag', 'tight_flag', 'base'] };
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8')), testFrom: string = manifest.split.test_from;
const famOf = (t: string) => t.includes('tight') ? 'tight_flag' : t.includes('pennant') ? 'pennant' : t.includes('base') ? 'base' : 'flag';
const rows: any[] = [];
for(const { ticker } of manifest.tickers){
  const s = load(ticker); if(s.dropped) continue;
  const r = scanPatterns(s, config); if(r.health.status !== 'ok') continue;
  const atr = F.atr(s, { length: config.atrLength }).atr, adx7 = F.adx(s, { di_length: 7, adx_smoothing: 7 }).adx, rvol = F.rvol(s, {}).rvol;
  const byPole = new Map<string, any[]>();
  for(const p of r.patterns) if(p.times.confirmed !== null){ const k = `${p.dir}|${p.anchors[1].index}`; byPole.set(k, [...(byPole.get(k) ?? []), p]) }
  for(const pole of scanPoles(s, config)){
    const last = pole.end + config.maxConsolBars + config.maxOutcomeBars;
    if(last >= s.C.length || s.T[last] >= testFrom) continue;                // the whole window is training data
    const d = pole.dir, top = d * pole.endPrice, floor = top - config.maxRollback * pole.height;
    let first = 'nothing', at = config.maxConsolBars;
    for(let x = pole.end + 1; x <= pole.end + config.maxConsolBars; x++){
      if(d * s.C[x] > top) { first = 'continued'; at = x - pole.end; break }
      if((d === 1 ? s.L[x] : -s.H[x]) < floor) { first = 'collapsed'; at = x - pole.end; break }
    }
    const fams: Record<string, { bars: number; stage: string }> = {};
    for(const p of byPole.get(`${d}|${pole.end}`) ?? []){ const f = famOf(p.type), b = (p.times.confirmed as number) - pole.end; if(!fams[f] || b < fams[f].bars) fams[f] = { bars: b, stage: p.stage } }
    /* the base family is recorded (fams.base: a continuation breakout on this pole) but is not a "first thing": its
       breakout IS the close beyond the pole's end */
    for(const [f, v] of Object.entries(fams)) if(f !== 'base' && v.bars <= at) { first = f; at = v.bars }
    /* how the whole thing resolved (the user 2026-12-15, "Go with A dulu": the collapsed half split): within
       maxOutcomeBars after the pole's end, the first close beyond the pole's END (the move goes on: rally-base-rally for a
       pole up, drop-base-drop for a pole down) or beyond the pole's START (the pole is undone: rally-base-drop,
       drop-base-rally), else neither (a base that lasts). And the deepest give-back on the way, in poles */
    let resolve = 'neither', resolveBars = config.maxOutcomeBars, deepest = 0; const start = d * pole.startPrice;
    for(let x = pole.end + 1; x <= pole.end + config.maxOutcomeBars; x++){
      deepest = Math.max(deepest, (top - (d === 1 ? s.L[x] : -s.H[x])) / pole.height);
      if(d * s.C[x] > top) { resolve = 'goes_on'; resolveBars = x - pole.end; break }
      if(d * s.C[x] < start) { resolve = 'undone'; resolveBars = x - pole.end; break }
    }
    const a = atr[pole.knownAt] as number, k = pole.knownAt;
    rows.push({ ticker, date: s.T[k], dir: d, bars: pole.bars, atr: pole.atr, pct: pole.height / Math.abs(pole.startPrice), speed: pole.atr / pole.bars, efficiency: pole.efficiency, skips: pole.skips,
      prior: pole.priorMove, adx7: adx7[pole.end], rvol_end: rvol[pole.end], scale: pole.scale, wait: k - pole.end,
      first, first_bars: at, resolve, resolve_bars: resolveBars, deepest, first_stage: fams[first]?.stage ?? null, fams,
      fwd20: a > 0 && k + 20 < s.C.length ? d * (s.C[k + 20] - s.C[k]) / a : null });
  }
}
fs.mkdirSync(OUT, { recursive: true });
const name = path.join(OUT, `poles-${process.env.CP_DATASET ?? 'pilot'}-${base.profile}.json`);
fs.writeFileSync(name, JSON.stringify({ snapshot_id: manifest.snapshot_id, profile: base.profile, set: 'train', rows }));
console.log(JSON.stringify({ poles: rows.length, file: path.relative(HERE, name) }));
