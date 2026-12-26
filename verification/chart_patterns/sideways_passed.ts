/* EXEC-CHART-PATTERNS CP221: the sideways boxes the agent's eye passed over, the second input of the sideways limits
   (scripts/chart_pattern_limits.py). On the plain charts of galleries SE1 to SE8 the agent marked every channel it saw,
   sure or doubted; what the engine finds there with its limits opened (OPEN, below: fixed, so the file does not depend on
   the limits it sets) and no mark covers for half its length is a box the eye did not see as one. Writes
   labels/sideways_passed.json: figures only, no stock, date or price.
     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/sideways_passed.ts */
import fs from 'node:fs';
import { FLAG_V0, scanPatterns } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { loadFrom } from './replay.ts';
import { marksOf, winOf } from './sideways_eye.ts';
const V = 'verification/chart_patterns/', open = { minBars: 17, maxBars: 86, minTouches: 4, minEach: 1, minSwings: 2, maxOneSide: 1, minCross: 2, maxSlope: 0.6, maxBow: 0.36, minHeightAtr: 1, maxShare: 1, minEntryBars: 0, maxHead: 1, maxHalves: 2, minTurns: 0, maxLevel: 1, maxStep: 1, maxFar: 1, minReal: 0, maxFull: 0, fullBars: 0, maxSecond: 1, minPrices: 0, minLeg: 0 };
const OPEN = { ...FLAG_V0, families: ['sideways'], sideways: { ...FLAG_V0.sideways, main: open, low: open } }, rows: string[] = [], num = (x: unknown) => +Math.abs(Number(x)).toFixed(4); let charts = 0, all = 0;
for(const tag of ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8']){ const marks = marksOf(tag);
  for(const w of JSON.parse(fs.readFileSync(V + `out/eye/windows-${tag}.json`, 'utf8')).windows){ charts++;
    const s = loadFrom(V + 'datasets/' + w.set, w.ticker), i0 = s.T.indexOf(w.from), from = Math.max(0, i0 - 300), q = Object.fromEntries((['T', 'O', 'H', 'L', 'C', 'V'] as const).map(k => [k, s[k].slice(from, i0 + winOf(tag))])), mine = marks.filter(m => m.window === w.id);
    for(const p of scanPatterns(q as never, OPEN as never).patterns){ if(p.duplicateOf || p.times.confirmed === null) continue; const a = p.anchors[0].index + from - i0, t = p.times.confirmed + from - i0; if(a < 0) continue; all++;
      if(mine.some(m => Math.min(t, m.last + 1) - Math.max(a, m.first) >= 0.5 * (t - a))) continue;
      const f = p.fingerprint; rows.push('  ' + JSON.stringify({ gallery: 'S' + tag, tf: w.set.slice(4, 6), bars: f.box_bars, touches: f.line_touches, each: Math.min(Number(f.upper_line_touches), Number(f.lower_line_touches)), swings: f.side_swings, one_side: num(f.one_side), cross: f.middle_crossings, slope: num(f.closes_slope), bow: num(f.closes_bow), height_atr: num(f.box_height_atr), share: num(f.box_height_to_range), size: num(f.box_size), entry: f.entry_bars, head: num(f.entry_height), halves: num(f.halves_apart), leg: num(f.leg_bars), turns: f.turns, level: num(f.tops_bottoms_level), step: num(f.tops_step), far: num(f.bottoms_step), real: f.real_swings, full: num(f.channel_full), second: num(f.second_touch), prices: f.price_steps })) } } }
fs.writeFileSync(V + 'labels/sideways_passed.json', '{\n "what": "EXEC CP221: sideways boxes the engine finds with its limits opened on the charts the agent marked by eye and that no mark covers (sideways_passed.ts)",\n "items": [\n' + rows.join(',\n') + '\n ]\n}\n');
console.log(JSON.stringify({ charts, engine_boxes: all, passed_over: rows.length }));
