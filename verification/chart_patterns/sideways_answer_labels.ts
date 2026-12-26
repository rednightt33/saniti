/* EXEC-CHART-PATTERNS CP221: the answer labels of the sideways channel, the input of scripts/chart_pattern_limits.py, as
   reversal_labels.ts is for the doubles. Reads the user's answers as pasted (labels/sideways_answers.txt), the galleries'
   keys (out/key-SE<n>.json, out/key-SM<n>.json: the engine's own boxes) and the agent's marks (labels/eye_sideways*), and takes each answered box from its marked start
   to the bar before its breakout. Its lines are the engine's (the highest and the lowest candle body, sideways.ts), not the
   ones drawn, and its figures come from the engine's own reader (boxFigures). Writes labels/sideways.json: answers and
   figures, no stock, date or price. SE1 had no button for a lower timeframe: its notes "lower TF" are read as F.
     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/sideways_answer_labels.ts */
import fs from 'node:fs';
import { FLAG_V0 } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { boxFigures, boxTurns, entryBars, halvesApart, levelOf, pricesOf, realSwings, stepOf } from '../../apps/edge-bff/chartpatterns/src/sideways.ts';
import { F } from '../../apps/edge-bff/terminal/src/calc/indicators.ts';
import { loadFrom, type Stock } from './replay.ts';
import { marksOf, range } from './sideways_eye.ts';
const V = 'verification/chart_patterns/', text = fs.readFileSync(V + 'labels/sideways_answers.txt', 'utf8').split('\n').filter(l => !l.startsWith('#'));
const answers = new Map<string, string>(), num = (x: number) => +x.toFixed(4);
for(const l of text) for(const m of l.matchAll(/\b([a-z]\d\d)=([A-Z])\b/g)) answers.set(m[1], m[2]);
for(const l of text) { const m = l.match(/^([a-z]\d\d): lower tf$/i); if(m && answers.get(m[1]) === 'Y') answers.set(m[1], 'F') }
/** each answered box of the galleries: the stock, its first bar and its breakout bar on it */
export function answered() {
  const out: { id: string; gallery: string; answer: string; sure: string; set: string; ticker: string; s: Stock; a: number; t: number; dir: number }[] = [];
  for(const tag of ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8']){
    const wins = Object.fromEntries(JSON.parse(fs.readFileSync(V + `out/eye/windows-${tag}.json`, 'utf8')).windows.map((w: { id: string }) => [w.id, w])), marks = marksOf(tag);
    for(const k of JSON.parse(fs.readFileSync(V + `out/key-S${tag}.json`, 'utf8')).items){ const m = marks[k.box], w = wins[m.window], s = loadFrom(V + 'datasets/' + w.set, w.ticker) as Stock, a = s.T.indexOf(w.from) + m.first, answer = answers.get(k.id);
      if(!answer) throw new Error(`sideways_answer_labels: no answer for ${k.id}`);
      out.push({ id: k.id, gallery: 'S' + tag, answer, sure: m.sure, set: w.set, ticker: w.ticker, s, a, t: a + k.bars, dir: k.dir }) }
  }
  /* the galleries of the engine's own boxes (sideways_gallery.ts): the key names the box */
  for(const tag of ['SM1', 'SM2', 'SM3', 'SM4', 'SM5', 'SM6', 'SM7', 'SM8']) for(const k of JSON.parse(fs.readFileSync(V + `out/key-${tag}.json`, 'utf8')).items){ const s = loadFrom(V + 'datasets/' + k.set, k.ticker) as Stock, answer = answers.get(k.id);
    if(!answer) throw new Error(`sideways_answer_labels: no answer for ${k.id}`);
    out.push({ id: k.id, gallery: tag, answer, sure: 'E', set: k.set, ticker: k.ticker, s, a: s.T.indexOf(k.start), t: s.T.indexOf(k.breakout), dir: k.dir }) }
  /* a box the user drew on a gallery's picture: g17, "ini bisa jadi fat sideways, start dr garis merah": the same breakout, its
     start at the low the red line begins at, 36 candles before the box shown */
  /* t01, "line atas mulai dari titik merah eharusnya": the red line starts 12 candles after the box shown, at its first top, and the
     price closes over it 3 candles before the breakout shown */
  for(const c of [{ of: 'g17', id: 'g17 (the user\'s red lines)', back: 36, early: 0 }, { of: 't01', id: 't01 (the user\'s red line)', back: -12, early: 3 }, { of: 'v16', id: 'v16 (the user\'s red lines)', back: -5, early: 0 }]){ const x = out.find(q => q.id === c.of)!; out.push({ ...x, id: c.id, answer: 'Y', sure: 'U', a: x.a - c.back, t: x.t - c.early }) }
  /* two boxes the user drew on HYPE/USDT 15 minutes in the Terminal (2026-12-26, with gallery SM7): the bars between their red lines,
     to the first close outside them */
  if(fs.existsSync(V + 'datasets/hype_15m/HYPEUSDT.json')){
    const s = loadFrom(V + 'datasets/hype_15m', 'HYPEUSDT') as Stock, at = (t: string) => s.T.indexOf(t);
    for(const [id, from, to] of [['HYPE 15m 21-22 Dec (the user\'s red lines)', '2026-12-21T20:30', '2026-12-22T05:15'], ['HYPE 15m 11-13 Dec (the user\'s red lines)', '2026-12-11T21:45', '2026-12-13T00:00']]) out.push({ id, gallery: 'SM7', answer: 'Y', sure: 'U', set: 'hype_15m', ticker: 'HYPEUSDT', s, a: at(from), t: at(to), dir: -1 });
  }
  return out;
}
/** the boxes the user refused with a reason, and the figure that reads it. g04: "garis horizontal tidak sejajar dengan titik panah
    biru": its first half stops short of the upper line, its second never comes back to the lower one. s13: "bukan fat,
    tidak nyentuh hirozhtal line bbrp kali dan tdk sejajar": one bottom at the lower line, the other a fifth of the height over it.
    The four of gallery SM6 not accepted, all broken downwards: "yang ragu adalah A dan B biasanya tidak menyentuh (either close atau
    wicknya) garis horizontal yang sama. Misal A 97 tapi B 92": their tops */
const PRAISED = new Set(['s01', 's21', 's23']);   // the user's own words under them: "ok, fat sideways", "ini bagus", "bagus juga"; cases, so no limit may refuse them
const NAMED: Record<string, string> = { g04: 'halves', s13: 'level', u02: 'far', u03: 'far', u08: 'far', u15: 'far' };
if(process.argv[1]?.endsWith('sideways_answer_labels.ts')){
  const items = answered().map(x => { const { s, a, t } = x, atr = F.atr(s as never, { length: 14 }).atr as (number | null)[]; let top = s.C[a], bot = s.C[a]; for(let i = a + 1; i < t; i++){ top = Math.max(top, s.O[i], s.C[i]); bot = Math.min(bot, s.O[i], s.C[i]) }
    const v = { d: 1 as const, hi: s.H as never, lo: s.L as never, cl: s.C as never, op: s.O as never }, f = boxFigures(v, a, t - 1, top, bot, atr[t - 1] ?? 0, FLAG_V0.sideways), z = boxTurns(v, a, t - 1, top, bot, FLAG_V0.sideways.legShare);
    return { id: x.id, gallery: x.gallery, kind: x.sure === 'U' || PRAISED.has(x.id) ? 'case' : 'gallery', ...(x.sure === 'U' ? { drawn: true } : {}), source: x.id, answer: x.answer, ...(NAMED[x.id] ? { named: NAMED[x.id] } : {}), tf: x.set.startsWith('idx_') ? x.set.slice(4, 6) : x.set.split('_')[1], bars: f.bars, touches: f.touches, each: Math.min(f.up, f.down), swings: f.swings, one_side: num(f.oneSide), cross: f.cross, slope: num(Math.abs(f.slope)), bow: num(Math.abs(f.bow)), height_atr: num(f.heightAtr), share: num(f.share), size: num(f.size), entry: entryBars(v, a, top, bot, FLAG_V0.sideways.sideZone), head: num(f.head), halves: num(halvesApart(v, a, t - 1, top, bot)), leg: num(z.leg), turns: z.turns, level: f.share >= FLAG_V0.sideways.fatFrom ? num(levelOf(v, a, t - 1, top, bot, FLAG_V0.sideways.levelShare)) : 0, step: num(stepOf(v, a, t - 1, top, bot, FLAG_V0.sideways.legShare, x.dir >= 0 ? 'top' : 'low')), far: num(stepOf(v, a, t - 1, top, bot, FLAG_V0.sideways.legShare, x.dir >= 0 ? 'low' : 'top')), second: num(levelOf(v, a, t - 1, top, bot, FLAG_V0.sideways.levelShare)), prices: pricesOf(v, a, t - 1), ...(({ real, held, full }) => ({ real: held ? real : 0, full: held ? num(full) : 1 }))(realSwings(v, a, t - 1, top, bot, FLAG_V0.sideways.swingShare)) } });
  fs.writeFileSync(V + 'labels/sideways.json', '{\n "what": "EXEC CP221: the answered sideways boxes and the figures the engine reads on them (sideways_answer_labels.ts). answer: Y right, F right but a lower timeframe, M leans or bends, N no, R unsure",\n "items": [\n' + items.map(x => '  ' + JSON.stringify(x)).join(',\n') + '\n ]\n}\n');
  console.log(items.length, 'boxes');
}
