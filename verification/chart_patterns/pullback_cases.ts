/* EXEC-CHART-PATTERNS CP175: the cases the user named for the continuation as a pullback to buy
   (labels/pullback.json `cases`), read by the engine of this checkout. A case holds when, with the bars up to its
   `shown_through` bar alone, the engine lists the reading `id` as shown (forming or awaiting), in every profile. The
   patterns marked Lower TF are kept on the 15 minute bars of these cases (replay.ts everyBar): the products do not
   report them there since CP214. The bars are in datasets/<dataset>/ (outside Git; binance_klines.py or snapshot.py pulls them); a case whose dataset is
   not on disk is reported as not read, never as held.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/pullback_cases.ts */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { everyBar, loadFrom } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const cases: { case: string; dataset: string; ticker: string; id: string; shown_through: string }[] = JSON.parse(fs.readFileSync(path.join(HERE, 'labels/pullback.json'), 'utf8')).cases;
let bad = 0;
for(const c of cases){
  const dir = path.join(HERE, 'datasets', c.dataset);
  if(!fs.existsSync(path.join(dir, `${c.ticker}.json`))){ console.log(`NOT READ  ${c.ticker} ${c.id}: datasets/${c.dataset} is not on disk`); bad++; continue }
  const s = loadFrom(dir, c.ticker), at = s.T.indexOf(c.shown_through);
  if(at < 0){ console.log(`NOT READ  ${c.ticker} ${c.id}: no bar ${c.shown_through}`); bad++; continue }
  const n = at + 1, bars = { T: s.T.slice(0, n), O: s.O.slice(0, n), H: s.H.slice(0, n), L: s.L.slice(0, n), C: s.C.slice(0, n), V: s.V.slice(0, n) };
  for(const [name, cfg] of [['strict', everyBar(FLAG_V0)], ['loose', everyBar(FLAG_V0_LOOSE)]] as const){
    /* shown = listed while it forms AND not hidden as the duplicate of another reading (ERRORS M1325: the tool read the stage alone and called a hidden reading held) */
    const p = scanPatterns(bars, cfg).patterns.find(x => x.id === c.id), ok = !!p && (p.stage === 'forming' || p.stage === 'awaiting') && !p.duplicateOf;
    if(!ok) bad++;
    console.log(`${ok ? 'HELD     ' : 'NOT SHOWN'} ${name.padEnd(6)} ${c.ticker} ${c.id} at ${c.shown_through}: ${p ? p.stage + (p.duplicateOf ? ', hidden as a duplicate of ' + p.duplicateOf : '') : 'not listed'}`);
  }
}
if(bad) process.exit(1);
