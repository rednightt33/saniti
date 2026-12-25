/* EXEC-CHART-PATTERNS CP205 (3) (the user 2026-12-25: "Catatan internal dilengkapi untuk semua pola continuation; tidak ada
   yang berubah di halaman"): how a continuation the BOX reading shows inside its pause ended, for the box's own table of
   chance_goes_on (calibration.ts WAVE_CHANCE.box). The table of the short reading is not used for it: another pole, another
   line to pass. Read from the engine's own events, the wave family alone, Strict:
     shown     the bars at which the box reading is forming or awaiting (its rules pass);
     went_on   the box breaks out (confirmed, or the close passes its line while a rule fails);
     undone    a low (high, for a fall) beyond the pole's start; too_long: past wave.box.maxBoxBars;
     sh        [bars since the pole's end, 0, how far the last close is below the pole's end in pole heights], per shown bar.
   A box still open at the last bar is left out. `m` is the pole's start: the tops of one move that share it.

     node --experimental-strip-types --import ./apps/backtest-worker/loader/register.mjs verification/chart_patterns/box_outcomes.ts \
       --set idx_1d_300 [--part test] [--shard 0/2] --out <file outside Git>

   train (default): the bars before the set's test_from; test: every bar, the poles that start from test_from on (they set
   nothing). verification/chart_patterns/pullback_outcome_counts.py --box-train/--box-test keeps the counts. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0 as SHIPPED, scanPatterns } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { everyBar, loadFrom } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), opt = (k: string, d = '') => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1] };
const set = opt('--set'), test = opt('--part', 'train') === 'test', out = opt('--out'), [sh, of] = opt('--shard', '0/1').split('/').map(Number), D = path.join(HERE, 'datasets', set);
if(!set || !out) throw new Error('box_outcomes: give --set and --out');
const man = JSON.parse(fs.readFileSync(path.join(D, 'manifest.json'), 'utf8')), from: string = man.split.test_from;
if(!from) throw new Error(`box_outcomes: ${set} states no test_from`);
const FLAG_V0 = everyBar(SHIPPED);                                        // the crypto sets are of 15 and 30 minutes (CP214)
const WAVE = { ...FLAG_V0, families: ['wave'] } as typeof FLAG_V0, rows: unknown[] = [];
const names = fs.readdirSync(D).filter(f => f.endsWith('.json') && f !== 'manifest.json').map(f => f.slice(0, -5)).sort().filter((_, i) => i % of === sh);
for(const t of names){
  const s = loadFrom(D, t), T = Array.from(s.T), cut = T.findIndex(k => k >= from), n = test ? T.length : cut < 0 ? T.length : cut;
  if(n < 60 || (test && cut < 0)) continue;
  const bars = { T: s.T.slice(0, n), O: s.O.slice(0, n), H: s.H.slice(0, n), L: s.L.slice(0, n), C: s.C.slice(0, n), V: s.V.slice(0, n) };
  const at = new Map(T.map((k, i) => [k, i])), KL = T[0].length, evs = new Map<string, { t: number; type: string; stage: string; detail?: string }[]>();
  for(const e of scanPatterns(bars, WAVE).events) if(e.id.startsWith('continuation_') && !e.id.includes(':ltf')) (evs.get(e.id) ?? evs.set(e.id, []).get(e.id)!).push(e);
  for(const [id, list] of evs){
    const d = id.startsWith('continuation_up') ? 1 : -1, rest = id.slice(id.indexOf(':') + 1), i0 = at.get(rest.slice(0, KL)), i1 = at.get(rest.slice(KL + 1, 2 * KL + 1));
    if(i0 === undefined || i1 === undefined) throw new Error(`box_outcomes: ${id} names no bar of ${t}`);
    if(test && i0 < cut) continue;
    const shown: number[] = []; let end: string | null = null;
    for(let k = 0; k < list.length && end === null; k++){
      const e = list[k], next = list[k + 1]?.t ?? n, why = e.detail ?? '';
      if(e.type === 'confirmed') end = 'went_on';
      else if(e.type === 'outcome' || e.type === 'dead') end = why === 'the pole is undone' ? 'undone' : why === 'correction too long' ? 'too_long' : why.startsWith('breakout while a rule fails') ? 'went_on' : 'other:' + why;
      else if(e.stage === 'forming' || e.stage === 'awaiting') for(let x = e.t; x < next; x++) shown.push(x);
    }
    if(end === null || !shown.length) continue;
    if(end.startsWith('other')) throw new Error(`box_outcomes: ${id} ended by "${end.slice(6)}", which no count names`);
    const top = d === 1 ? s.H[i1] : -s.L[i1], P = top - (d === 1 ? s.L[i0] : -s.H[i0]);
    rows.push({ set, d, pb: i1 - i0, end, m: `${t}|${d}|${i0}`, sh: shown.map(x => [x - i1, 0, Math.round(1e4 * Math.max(0, (top - d * s.C[x]) / P)) / 1e4]) });
  }
}
fs.writeFileSync(out, JSON.stringify(rows)); console.log(set, test ? 'test' : 'train', `${sh}/${of}`, 'stocks', names.length, 'boxes shown and ended', rows.length);
