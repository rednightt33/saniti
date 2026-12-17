/* EXEC-CHART-PATTERNS: the fingerprint study of the flag (the user 2026-12-14: "Bagaimana behavior atau fingerprint
   indikator-indikator ketika tiang tersebut terjadi? Apakah kita bisa menemukan cluster flag yang berhasil dan yang
   tidak berdasarkan indikator-indikator yang tadi sudah kita sepakati?").

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/fingerprint_study.ts [--profile loose|v0|v1]

   Reads the TRAINING candidates replay.ts wrote (never the final-test set) and the snapshot's bars; writes
   out/fingerprint_study/flags-<profile>.json (outside Git: market data): per confirmed flag that is not a duplicate,
   its outcome, the random-walk chance of its target before its invalidation from the breakout close (the baseline a
   fingerprint must beat: a pattern whose target is near and whose stop is far wins more often by arithmetic alone),
   its fingerprint, a few figures of the study's own, and each indicator's path in event time (20 bars before the
   pole, the pole, the consolidation up to the breakout bar), sampled at fixed shares of each segment. Every figure
   reads bars up to the breakout bar only; the outcome is read after it and is the label, never a figure. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { F } from '../../apps/edge-bff/terminal/src/calc/indicators.ts';
import { FLAG_V0, FLAG_V0_LOOSE, FLAG_V1_CANDIDATE } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { features, num } from '../../apps/edge-bff/chartpatterns/src/features.ts';
import { DATA_DIR, load } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const opt = (name: string, d: string) => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const PROFILES = { loose: FLAG_V0_LOOSE, v0: FLAG_V0, v1: FLAG_V1_CANDIDATE } as const;
const config = PROFILES[opt('--profile', 'loose') as keyof typeof PROFILES] ?? FLAG_V0_LOOSE;
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const file = path.join(OUT, `candidates-${manifest.snapshot_id}-${config.profile}-train.json`);
const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
if(doc.set !== 'train') throw new Error('fingerprint_study: training candidates only');

const SEG = { pre: 5, pole: 9, cons: 9 };                                // samples per segment
const byTicker = new Map<string, any[]>();
for(const p of doc.patterns) if((p.type.endsWith('flag') || p.type.endsWith('pennant')) && p.times.confirmed !== null && !p.duplicateOf) byTicker.set(p.ticker, [...(byTicker.get(p.ticker) ?? []), p]);
const rows: any[] = [];
for(const [ticker, list] of byTicker){
  const s = load(ticker), bars = { T: s.T, O: s.O, H: s.H, L: s.L, C: s.C, V: s.V };
  const atr = F.atr(bars, { length: config.atrLength }).atr, f = features(bars, atr), mfi = F.mfi ? F.mfi(bars, {}) : null;
  /* the stock's own drift over the training bars: the mean 20-bar move in ATR from any day, the baseline of fwd20 (a day
     whose ATR is under 0.2% of its close, a stock that did not trade, is left out: its moves in ATR are meaningless) */
  let drift = 0, dn = 0;
  for(let x = 20; x + 20 < s.C.length && s.T[x + 20] < manifest.split.test_from; x++){ const w = num(atr[x]); if(w && w >= 0.002 * s.C[x]) { drift += (s.C[x + 20] - s.C[x]) / w; dn++ } }
  drift = dn ? drift / dn : 0;
  /* ADX at several lengths (the user 2026-12-14: "ADX-nya juga perlu dikalibrasi, dia pakai yang lengthnya berapa") */
  const ADX_N = [5, 7, 10, 14, 20];
  const adxBy = ADX_N.map(n => F.adx(bars, { di_length: n, adx_smoothing: n }));
  /* each length's usual level on this stock (its median over the training bars): what a pole's ADX is read against */
  const adxMedian = adxBy.map(A => { const w = (A.adx as (number | null)[]).filter((x, i) => typeof x === 'number' && Number.isFinite(x) && s.T[i] < manifest.split.test_from) as number[]; w.sort((x, y) => x - y); return w.length ? w[w.length >> 1] : null });
  const vol20 = (x: number) => { let a = 0, k = 0; for(let i = Math.max(0, x - 20); i < x; i++) if(Number.isFinite(s.V[i])) { a += s.V[i]; k++ } return k ? a / k : null };
  for(const p of list){
    const d = p.dir as 1 | -1, l0 = p.anchors[0].index, h1 = p.anchors[1].index, t = p.times.confirmed as number, P = Math.abs(p.anchors[1].price - p.anchors[0].price);
    const vc = (x: number) => d * s.C[x];                                  // view close
    const ind: Record<string, (x: number) => number | null> = {
      price: x => (vc(x) - d * p.anchors[0].price) / P,                    // 0 at the pole start, 1 at its end
      pctb: x => { const w = num(f.pctb[x]); return w === null ? null : d === 1 ? w : 1 - w },
      rsi: x => { const w = num(f.rsi[x]); return w === null ? null : d === 1 ? w : 100 - w },
      bandwidth: x => { const a = num(f.bw[x]), b = num(f.bw[l0]); return a !== null && b ? a / b : null },
      adx: x => num(f.adx[x]),
      volume: x => { const m = vol20(l0); return m && Number.isFinite(s.V[x]) ? s.V[x] / m : null },
    };
    const at = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => Math.round(a + (b - a) * i / (n - 1)));
    const xs = [...at(Math.max(0, l0 - 20), l0 - 1, SEG.pre), ...at(l0, h1, SEG.pole), ...at(h1 + 1, t, SEG.cons)];
    const paths = Object.fromEntries(Object.entries(ind).map(([k, g]) => [k, xs.map(x => { const w = g(x); return w === null ? null : +w.toFixed(4) })]));
    /* the study's own figures (bars up to t) */
    const mean = (a: number, b: number, g: (x: number) => number | null) => { let z = 0, k = 0; for(let x = a; x <= b; x++){ const w = g(x); if(w !== null && Number.isFinite(w)) { z += w; k++ } } return k ? z / k : null };
    const maxOf = (a: number, b: number, g: (x: number) => number | null) => { let m: number | null = null; for(let x = a; x <= b; x++){ const w = g(x); if(w !== null && (m === null || w > m)) m = w } return m };
    const own = {
      volume_pole_to_before: (() => { const a = mean(l0 + 1, h1, x => Number.isFinite(s.V[x]) ? s.V[x] : null), b = vol20(l0); return a !== null && b ? a / b : null })(),
      rsi_pole_max: maxOf(l0, h1, ind.rsi), pctb_above_band_bars: (() => { let k = 0; for(let x = l0; x <= h1; x++){ const w = ind.pctb(x); if(w !== null && w > 1) k++ } return k })(),
      ...Object.fromEntries(ADX_N.flatMap((n, k) => { const A = adxBy[k], e = num(A.adx[h1]), b0 = num(A.adx[l0]), pd = num(A.plus_di[h1]), md = num(A.minus_di[h1]);
        return [[`adx${n}_pole_end`, e], [`adx${n}_rise_over_pole`, e !== null && b0 !== null ? e - b0 : null], [`di${n}_spread_pole_end`, pd !== null && md !== null ? d * (pd - md) : null], [`adx${n}_at_breakout`, num(A.adx[t])], [`adx${n}_stock_median`, adxMedian[k]]] })),
      pctb_at_breakout: ind.pctb(t), rsi_at_breakout: ind.rsi(t), adx_at_breakout: num(f.adx[t]),
      rsi_cons_min: maxOf(h1 + 1, t, x => { const w = ind.rsi(x); return w === null ? null : -w }) !== null ? -(maxOf(h1 + 1, t, x => { const w = ind.rsi(x); return w === null ? null : -w }) as number) : null,
      mfi_pole_end: mfi ? (() => { const w = num((mfi as any).mfi?.[h1]); return w === null ? null : d === 1 ? w : 100 - w })() : null,
    };
    /* the baseline: the chance a driftless walk from the breakout close meets the target before the invalidation */
    const c = s.C[t], T = p.levels.target, I = p.levels.invalidation;
    const up = T === null ? null : Math.abs(T - c), down = Math.abs(c - I);
    const p0 = up === null || p.flags.targetPassedAtConfirmation ? null : down / (up + down);
    /* a second label, free of the target and stop geometry: the move after the breakout close, in ATR at the breakout,
       seen from the pattern's side (+ = the way it broke), after 10 and 20 bars; null where the bars run out or cross
       into the final-test period */
    const a = num(atr[t]), fwd = (h: number) => a && a >= 0.002 * c && t + h < s.C.length && s.T[t + h] < manifest.split.test_from ? d * (s.C[t + h] - c) / a : null;
    rows.push({ ticker, id: p.id, type: p.type, family: p.type.includes('tight') ? 'tight_flag' : p.type.includes('pennant') ? 'pennant' : 'flag', dir: d, date: s.T[t], stage: p.stage, passedAtConfirm: !!p.flags.targetPassedAtConfirmation,
      p0, target_to_stop: up === null ? null : up / down, bars_to_outcome: p.times.outcome === null ? null : p.times.outcome - t,
      fwd10: fwd(10), fwd20: fwd(20), base20: d * drift,
      fp: { ...p.fingerprint, ...own }, paths });
  }
}
fs.mkdirSync(path.join(OUT, 'fingerprint_study'), { recursive: true });
const name = path.join(OUT, 'fingerprint_study', `flags-${process.env.CP_DATASET ? process.env.CP_DATASET + '-' : ''}${config.profile}.json`);
fs.writeFileSync(name, JSON.stringify({ snapshot_id: manifest.snapshot_id, profile: config.profile, set: 'train', segments: SEG, rows }));
console.log(JSON.stringify({ profile: config.profile, flags: rows.length, file: path.relative(HERE, name) }));
