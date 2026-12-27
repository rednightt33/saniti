/* EXEC-CHART-PATTERNS CP217 (the user 2026-12-25: "Apakah kita perlu dua pattern ini? ... current in terms of how the machine
   detect continuation pattern sudah bisa mengcater kedua pattern tersebut better"): of every base (rally-base-rally,
   drop-base-drop, drop-base-rally, rally-base-drop) and every sideways break the engine confirms, is the same structure
   already shown as a continuation, and what are the ones that are not?

     CP_SET=idx_1d_300 [BARS=1500] node --experimental-strip-types --no-warnings=ExperimentalWarning \
       --import ./apps/backtest-worker/loader/register.mjs verification/chart_patterns/overlap_study.ts --part 0/3 > out/overlap-....json

   The Base family left the engine after this study (the user 2026-12-25: "hapus base"): its rows need the engine of
   1c7269ffb or older; the sideways rows run on any.

   Read per pattern P (first of its group, Strict), at its breakout bar t:
   - `cont`: a continuation of the same direction, first of its group, whose pause (the pole's end to its breakout, or to
     the bar it ended or the newest) shares at least half of the shorter of the two pauses, and which was listed no later
     than t + NEAR bars. `gap`: its breakout bar less t (null: it had none).
   - `other`: any other pattern of the same direction that broke out within NEAR bars of t, by type.
   - `before`: for a sideways box, the move into it in box heights: the close at its start against the farthest close of
     the 60 bars before, on the side it breaks from (+: the box pauses a move its breakout goes on with; -: turns).
   - the trade as the page draws it: in at the close of t, out at the target, the invalidation (the first bar that touches
     either; both in one bar: the invalidation) or the close 60 bars on; `ret` in % of the entry, in the pattern's direction.
   - `rnd`: the mean of the same trade on up to 10 other stocks at the same bar date, the distances in ATR (the market's move). */
import { readdirSync } from 'node:fs';
import { F } from '../../apps/edge-bff/terminal/src/calc/indicators.ts';
import { FLAG_V0, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { loadFrom } from './replay.ts';
const set = process.env.CP_SET ?? 'idx_1d_300', BARS = Number(process.env.BARS ?? 1500), NEAR = 5, [part, parts] = (process.argv[process.argv.indexOf('--part') + 1] ?? '0/1').split('/').map(Number);
const dir = `verification/chart_patterns/datasets/${set}`, names = readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'manifest.json').map(f => f.slice(0, -5)).sort();
interface S { T: string[]; O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; atr: (number | null)[]; at: Map<string, number> }
const all = new Map<string, S>();
for(const n of names){ const s = loadFrom(dir, n) as unknown as S, a = Math.max(0, s.C.length - BARS), q = { T: s.T.slice(a), O: s.O.slice(a), H: s.H.slice(a), L: s.L.slice(a), C: s.C.slice(a), V: s.V.slice(a) } as S; q.atr = F.atr(q as never, { length: FLAG_V0.atrLength }).atr as (number | null)[]; q.at = new Map(q.T.map((t, i) => [t, i])); all.set(n, q) }
let seed = 11 + part; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
/** the trade: % in direction d, from the close of bar t, target and stop as prices; null when the series ends first */
function trade(s: S, t: number, d: number, target: number, stop: number): number | null {
  const e = s.C[t];
  for(let x = t + 1; x <= t + 60; x++){ if(x >= s.C.length) return null;
    if(d > 0 ? s.L[x] < stop : s.H[x] > stop) return 100 * d * (stop - e) / e;
    if(d > 0 ? s.H[x] >= target : s.L[x] <= target) return 100 * d * (target - e) / e }
  return 100 * d * (s.C[t + 60] - e) / e;
}
const BASE = new Set(['rally_base_rally', 'drop_base_drop', 'drop_base_rally', 'rally_base_drop']), SIDE = new Set(['resistance_breakout', 'support_breakdown']);
const pause = (p: Pattern, n: number): [number, number] => { const k = p.type.includes('breakout') && SIDE.has(p.type) || p.type === 'support_breakdown' ? 0 : 1; return [p.anchors[k].index, p.times.confirmed ?? p.times.outcome ?? n - 1] };
const rows: unknown[] = []; const counts: Record<string, number> = {};
for(let i = part; i < names.length; i += parts){
  const s = all.get(names[i])!, n = s.C.length; if(n < 200) continue;
  const shown = scanPatterns(s as never, FLAG_V0).patterns.filter(p => p.duplicateOf === null), conts = shown.filter(p => p.type.startsWith('continuation'));
  for(const p of shown) if(p.times.confirmed !== null) counts[p.type] = (counts[p.type] ?? 0) + 1;
  for(const p of shown){
    const t = p.times.confirmed; if(t === null || !(BASE.has(p.type) || SIDE.has(p.type) || p.type.startsWith('continuation'))) continue;
    const [a, b] = pause(p, n), mine = p.type.startsWith('continuation');
    let cont: Pattern | null = null, best = 0;
    if(!mine) for(const c of conts) if(c.dir === p.dir && c.times.firstSeen <= t + NEAR){ const [x, y] = pause(c, n), share = (Math.min(b, y) - Math.max(a, x)) / Math.max(1, Math.min(b - a, y - x)); if(share >= 0.5 && y >= t - NEAR && share > best){ best = share; cont = c } }
    const other = mine ? [] : [...new Set(shown.filter(c => c !== p && c.dir === p.dir && !c.type.startsWith('continuation') && !BASE.has(c.type) && !SIDE.has(c.type) && c.times.confirmed !== null && Math.abs(c.times.confirmed - t) <= NEAR).map(c => c.type))];
    const d = p.dir, h = Math.abs(p.levels.height), from = Math.max(0, a - 60); let far = s.C[a]; for(let x = from; x < a; x++) far = d > 0 ? Math.min(far, s.C[x]) : Math.max(far, s.C[x]);
    let opp = s.C[a]; for(let x = from; x < a; x++) opp = d > 0 ? Math.max(opp, s.C[x]) : Math.min(opp, s.C[x]);
    const ret = p.levels.target === null ? null : trade(s, t, d, p.levels.target, p.levels.invalidation), at = s.atr[t];
    let r = 0, k = 0;
    if(ret !== null && at) for(let j = 0; j < 40 && k < 10; j++){ const o = all.get(names[Math.floor(rnd() * names.length)])!, u = o === s ? undefined : o.at.get(s.T[t]); if(u === undefined || !o.atr[u]) continue; const g = o.atr[u]! / at, e = o.C[u], z = trade(o, u, d, e + (p.levels.target! - s.C[t]) * g, e + (p.levels.invalidation - s.C[t]) * g); if(z !== null){ r += z * (at / s.C[t]) / (o.atr[u]! / e); k++ } }
    rows.push({ s: names[i], id: p.id, type: p.type, dir: d, t: s.T[t], start: s.T[a], bars: b - a, ltf: p.flags.lowerTimeframe === true, box: p.fingerprint.box_bars ?? null,
      cont: cont ? cont.id : null, cstage: cont?.stage ?? null, cltf: cont?.flags.lowerTimeframe === true, gap: cont && cont.times.confirmed !== null ? cont.times.confirmed - t : null, seenBefore: cont ? t - cont.times.firstSeen : null, share: +best.toFixed(2), other,
      before: h > 0 ? +((d * (s.C[a] - far)) / h).toFixed(2) : null, against: h > 0 ? +((d * (opp - s.C[a])) / h).toFixed(2) : null, ret: ret === null ? null : +ret.toFixed(2), rnd: k ? +(r / k).toFixed(2) : null });
  }
}
process.stdout.write(JSON.stringify({ set, part, counts, rows }));
