/* Finds a SYNTHETIC instance of an engine type for the Terminal's drawing tests (apps/edge-bff/terminal/tests/calc/
   cp_instances.ts INSTANCES), on the seeded walks of tests/calc/cp_walk.ts (made-up prices, never market data). Used when
   the engine no longer shows an instance there, for example after its limits were derived again from the user's gallery
   answers (ERRORS M1312). An instance is the walk of a seed cut six bars after a breakout the Strict profile shows, still
   "confirmed" at the cut, with no other shown pattern of its type from 30 bars before its start. Usage, from the root:
     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/pattern_scan/find_cp_instance.ts <type> [<type> ...] [--seeds 300] [--take 5]
   prints per type the first --take instances as [seed, bars, breakout bar], lowest seed first. Take the first one the
   drawing test passes with (tests/calc/chart_patterns_draw.test.ts) and write it in INSTANCES; a type whose instance is
   not the mockup's any more is listed in MOCKUP_GONE there. */
import { FLAG_V0, scanPatterns } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { walk } from '../../apps/edge-bff/terminal/tests/calc/cp_walk.ts';

const args = process.argv.slice(2), opt = (k: string, d: number) => { const i = args.indexOf(k); return i < 0 ? d : Number(args[i + 1]) };
const seeds = opt('--seeds', 300), take = opt('--take', 5), AFTER = 6, BARS = 1500;
const types = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if(!types.length) throw new Error('name at least one type');
const found = new Map<string, [number, number, number][]>(types.map(t => [t, []]));
const head = (B: ReturnType<typeof walk>, n: number) => ({ T: B.T.slice(0, n), O: B.O.slice(0, n), H: B.H.slice(0, n), L: B.L.slice(0, n), C: B.C.slice(0, n), V: B.V.slice(0, n) });
for(let seed = 1; seed <= seeds && [...found.values()].some(f => f.length < take); seed++) {
  const B = walk(seed, BARS), all = scanPatterns(B, FLAG_V0).patterns;
  for(const t of types) {
    if(found.get(t)!.length >= take) continue;
    for(const p of all) {
      if(p.type !== t || p.duplicateOf || p.times.confirmed === null || p.times.confirmed + AFTER > BARS) continue;
      const c = p.times.confirmed, cut = scanPatterns(head(B, c + AFTER), FLAG_V0).patterns, mine = cut.filter(q => q.type === t && !q.duplicateOf);
      const x = mine.find(q => q.times.confirmed === c && q.stage === 'confirmed');
      if(!x || mine.some(q => q !== x && (q.times.outcome ?? q.times.confirmed ?? c + AFTER) >= x.times.start - 30)) continue;
      found.get(t)!.push([seed, c + AFTER, c]); break;
    }
  }
}
for(const [t, f] of found) console.log(`${t}: ${f.map(x => `[${x.join(', ')}]`).join(' ') || 'none in ' + seeds + ' seeds'}`);
