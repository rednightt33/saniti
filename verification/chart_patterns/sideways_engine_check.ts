/* EXEC-CHART-PATTERNS CP221: the engine of the working tree against the answered sideways boxes (sideways_answer_labels.ts).
   For each answered box: does the engine show the same one (breakout within 3 bars, start within 5 bars or a fifth of its
   length), only the same breakout, or neither; by answer and by the size the engine reads. A box the user accepted should
   be shown, one the user called unsure or refused should not. Prints counts, and with --list each box.
     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/sideways_engine_check.ts [--loose] [--list] */
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { answered } from './sideways_answer_labels.ts';
const P = process.argv.includes('--loose') ? FLAG_V0_LOOSE : FLAG_V0, count: Record<string, Record<string, number>> = {}; let markRight = 0, marked = 0;
for(const x of answered()){
  const from = Math.max(0, x.a - 400), q = Object.fromEntries((['T', 'O', 'H', 'L', 'C', 'V'] as const).map(k => [k, x.s[k].slice(from, Math.min(x.s.C.length, x.t + 12))]));
  const shown = scanPatterns(q as never, { ...P, families: ['sideways'] }).patterns.filter(p => !p.duplicateOf && p.times.confirmed !== null).map(p => ({ a: p.anchors[0].index + from, t: p.times.confirmed! + from, low: p.flags.lowerTimeframe === true }));
  const n = x.t - x.a, same = shown.find(b => Math.abs(b.t - x.t) <= 3 && Math.abs(b.a - x.a) <= Math.max(5, 0.2 * n)), brk = shown.find(b => Math.abs(b.t - x.t) <= 3);
  const row = count[{ Y: 'Y right', F: 'F lower tf', R: 'R unsure' }[x.answer] ?? 'refused'] ??= { boxes: 0, same_box: 0, same_breakout: 0, neither: 0 };
  row.boxes++; row[same ? 'same_box' : brk ? 'same_breakout' : 'neither']++;
  if(same && 'YF'.includes(x.answer)){ marked++; markRight += +(same.low === (x.answer === 'F')) }
  if(process.argv.includes('--list')) console.log(x.id, x.answer, n, same ? 'same' : brk ? `start ${brk.a - x.a}, break ${brk.t - x.t}` : 'none');
}
console.table(count); console.log(`lower timeframe mark right for ${markRight} of ${marked} accepted boxes shown`);
