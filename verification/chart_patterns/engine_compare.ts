/* Two engines on the same real bars: what each reports, and the milliseconds each takes (ERRORS M1339: the refined engine
   went to the beta at twice the time a stock, because the checks before the deploy compared patterns and not time).
   The other engine is a folder written by
     git archive <commit> apps/edge-bff/chartpatterns apps/edge-bff/terminal/src/calc | tar -x -C <folder>
   Run from the repository root (the sets of `datasets/` are not in Git; REFINE_HANDOFF.md says how they are made):
     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/engine_compare.ts --other <folder> [--seconds 60] [--seed 1] [--same] idx_1d_300 idx_1h_300 ...
   Each scan is a window of 300 to 1,600 bars of one stock, ending at the last bar or cut at a random one (so patterns that
   still wait are compared too), in Strict and in Loose. It prints, per set: the scans, the rows shown before and after
   per type where they differ, and the milliseconds a scan, other > this. With --same (a change that must change nothing)
   any difference, down to an event or a figure, is printed and the exit code is 1. */
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadFrom } from './replay.ts';
const args = process.argv.slice(2), opt = (k: string, d?: string) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1] };
const other = opt('--other'), secs = +opt('--seconds', '60')!, seed = +opt('--seed', '1')!, si = args.indexOf('--same'), same = si >= 0; if(same) args.splice(si, 1);
if(!other || !args.length) { console.error('usage: engine_compare.ts --other <folder> [--seconds n] [--seed n] [--same] <set> ...'); process.exit(2) }
const at = (root: string) => import(resolve(root, 'apps/edge-bff/chartpatterns/src/index.ts')), A = await at(other), B = await at('.');
/* a mark written false and a mark not written say the same */
const text = (x: { patterns: { flags: object }[]; events: unknown[] }) => JSON.stringify([x.patterns.map(p => ({ ...p, flags: Object.fromEntries(Object.entries(p.flags).filter(([, v]) => v !== false)) })), x.events]);
let r = seed, bad = 0; const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
for(const set of args){
  const dir = `verification/chart_patterns/datasets/${set}`, names = readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'manifest.json').map(f => f.slice(0, -5)), t0 = Date.now(), rows: Record<string, [number, number]> = {};
  let scans = 0, msA = 0, msB = 0, differ = 0;
  while(Date.now() - t0 < secs * 1000 / args.length){
    const name = names[Math.floor(rnd() * names.length)], s = loadFrom(dir, name) as unknown as Record<string, unknown[]>, n = s.C.length;
    const end = Math.min(n, Math.max(120, Math.floor(n * (rnd() < .3 ? 1 : .2 + .8 * rnd())))), from = Math.max(0, end - 300 - Math.floor(rnd() * 1300));
    const q = Object.fromEntries(['T', 'O', 'H', 'L', 'C', 'V'].map(k => [k, s[k].slice(from, end)])) as never;
    for(const profile of ['FLAG_V0', 'FLAG_V0_LOOSE']){
      const t = performance.now(), a = A.scanPatterns(q, A[profile]), u = performance.now(), b = B.scanPatterns(q, B[profile]); msA += u - t; msB += performance.now() - u; scans++;
      [a, b].forEach((x, i) => { for(const p of x.patterns) if(p.duplicateOf === null) (rows[p.type] ??= [0, 0])[i]++ });
      const x = text(a), y = text(b);
      if(x !== y){ differ++; if(same && differ <= 3){ let k = 0; while(x[k] === y[k]) k++; console.log(`  ${name} ${profile} bars ${from} to ${end}\n    other ${x.slice(Math.max(0, k - 160), k + 100)}\n    this  ${y.slice(Math.max(0, k - 160), k + 100)}`) } }
    }
  }
  const moved = Object.entries(rows).filter(([, [a, b]]) => a !== b).map(([t, [a, b]]) => `${t} ${a} > ${b}`).join(', '), total = Object.values(rows).reduce((x, y) => [x[0] + y[0], x[1] + y[1]], [0, 0]);
  console.log(`${set}: ${scans} scans, rows shown ${total[0]} > ${total[1]}, ${differ ? `${differ} scans differ` : 'the same to the last figure'}${moved ? ` (${moved})` : ''}; ${(msA / scans).toFixed(0)} > ${(msB / scans).toFixed(0)} ms a scan`);
  bad += differ;
}
process.exit(same && bad ? 1 : 0);
