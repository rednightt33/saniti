/* EXEC-CHART-PATTERNS CP130 (ERRORS M1013; the user 2026-12-23: "indikator lain juga"; "hanya galery wedge dan top / bottom
   pattern ya, continuatiom tidak usah dulu"): the indicators of one answered picture, for the test the plan of 2026-12-14
   asks before an indicator may become a rule ("Sidik jari: daftar lengkap", groups B to F and J: volatility, trend,
   momentum, volume, candles, the Alpha set; G broker/Flow, H market and K lower timeframes need data the engine is not
   given). The labels builders call it with --indicators and write out/indicators/<family>.json (outside Git).

   Every indicator is the Terminal's own formula (calc/indicators.ts F, candles.ts), run on the stock's bars UP TO THE BAR
   THE USER SAW and no later: a formula that rewrites its past cannot leak what came after. Every figure is seen from the
   side the pattern breaks to (a top is read as a bottom's mirror) and has no price unit: a level as its distance in ATR,
   a volume line against the 20-bar average volume. Each series is read at the first and the last extreme on the far side
   (a bottom's lows; `_a`, `_e`), their difference (`_div`, the divergence) and at the breakout bar (`_ref`). */
import { F } from '../../apps/edge-bff/terminal/src/calc/indicators.ts';
import { CANDLES, candleSignal } from '../../apps/edge-bff/backtest/src/core/candles.ts';
import type { Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import type { Stock } from './replay.ts';

type N = number | null;
const num = (v: unknown): N => typeof v === 'number' && Number.isFinite(v) ? v : null;
const sig = (x: N) => x === null || !Number.isFinite(x) ? null : Number(x.toPrecision(5));

/** `whole` is the stock's full history, `w` the bars the pattern was scanned on, `ref` the bar of `w` the user saw last */
export function indicatorFigures(whole: Stock, w: Stock, p: Pattern, ref: number): Record<string, N> {
  const at = (i: number) => whole.T.indexOf(w.T[i]), end = at(ref), d = p.dir;
  const cut = <X>(a: X[]) => a.slice(0, end + 1);
  const B = { T: cut(whole.T), O: cut(whole.O), H: cut(whole.H), L: cut(whole.L), C: cut(whole.C), V: cut(whole.V) }, C = B.C;
  const far = p.anchors.filter(a => a.role !== 'lead_in' && a.kind === (d === 1 ? 'L' : 'H') && a.index >= 0 && a.index < ref).sort((x, y) => x.index - y.index);
  const all = p.anchors.filter(a => a.role !== 'lead_in' && a.index >= 0).map(a => a.index);
  const A = at(far[0].index), E = at(far[far.length - 1].index), S = at(Math.min(...all));   // first and last far extreme, the pattern's first bar
  const run = (k: string, q = {}) => F[k](B, q) as Record<string, N[]>;
  const atr = run('atr').atr, vs = run('volume_sma', { length: 20 }).volume_sma;
  const by = (x: N, y: N) => x !== null && y !== null && y !== 0 ? x / y : null;
  const level = (s: N[]) => (i: number) => { const v = num(s[i]); return v === null ? null : by(d * (C[i] - v), num(atr[i])) };
  const slope = (s: N[]) => (i: number) => { const v = num(s[i]), b = num(s[i - 5]); return v === null || b === null ? null : by(d * (v - b), num(atr[i])) };
  const osc = (s: N[]) => (i: number) => { const v = num(s[i]); return v === null ? null : d === 1 ? v : 100 - v };
  const dir = (s: N[], unit?: (i: number) => N) => (i: number) => { const v = num(s[i]); return v === null ? null : unit ? by(d * v, unit(i)) : d * v };
  const flat = (s: N[], unit?: (i: number) => N) => (i: number) => { const v = num(s[i]); return v === null ? null : unit ? by(v, unit(i)) : v };
  const pct = (s: N[], n: number) => (i: number) => { const v = num(s[i]); if(v === null) return null; let k = 0, m = 0; for(let x = Math.max(0, i - n + 1); x <= i; x++){ const y = num(s[x]); if(y !== null){ m++; if(y <= v) k++ } } return m >= 30 ? k / m : null };
  const A1 = (i: number) => num(atr[i]), V1 = (i: number) => num(vs[i]), CL = (i: number) => C[i] / 100, VA = (i: number) => { const a = A1(i), v = V1(i); return a === null || v === null ? null : a * v };
  const macd = run('macd'), dmi = run('adx'), ar = run('aroon'), bb = run('bollinger'), kc = run('keltner'), st = run('supertrend'), sar = run('psar'), don = run('donchian'),
    ppo = run('ppo'), av = run('alpha_volatile'), as = run('alpha_stochastic'), smi = run('alpha_smi_mtf'), bw = run('bollinger_width').bandwidth, run_pctb = run('bollinger_pctb').percent_b;
  const S1: Record<string, (i: number) => N> = {
    /* trend: distance to an average or a trailing stop, slopes, strength */
    sma20: level(run('sma', { length: 20 }).sma), sma50: level(run('sma', { length: 50 }).sma), sma200: level(run('sma', { length: 200 }).sma),
    ema20: level(run('ema', { length: 20 }).ema), ema50: level(run('ema', { length: 50 }).ema), ema200: level(run('ema', { length: 200 }).ema),
    wma: level(run('wma').wma), hma: level(run('hma').hma), kama: level(run('kama').kama), alpha_kama: level(run('alpha_kama').kama), vwma: level(run('vwma').vwma),
    supertrend: level(st.supertrend), psar: level(sar.sar), donchian: level(don.basis), sma_band: dir(run('alpha_sma_band').distance_pct),
    ema20_slope: slope(run('ema', { length: 20 }).ema), ema50_slope: slope(run('ema', { length: 50 }).ema), ema200_slope: slope(run('ema', { length: 200 }).ema),
    supertrend_side: dir(st.direction), psar_side: dir(sar.direction), adx: flat(dmi.adx),
    di_spread: i => { const a = num(dmi.plus_di[i]), b = num(dmi.minus_di[i]); return a === null || b === null ? null : d * (a - b) },
    aroon: i => { const a = num(ar.aroon_up[i]), b = num(ar.aroon_down[i]); return a === null || b === null ? null : d * (a - b) },
    /* momentum */
    macd_line: dir(macd.macd, A1), macd_hist: dir(macd.histogram, A1), ppo_hist: dir(ppo.histogram), trix: dir(run('trix').trix), rsi: osc(run('rsi').rsi), stoch_rsi: osc(run('stoch_rsi').k),
    stochastic: osc(run('stochastic').k), williams: osc(run('williams_r').williams_r.map(v => num(v) === null ? null : (v as number) + 100)), roc: dir(run('roc').roc), momentum: dir(run('momentum').momentum, A1),
    cci: dir(run('cci').cci), cmo: dir(run('cmo').cmo), tsi: dir(run('tsi').tsi), ultimate: osc(run('ultimate_osc').uo), awesome: dir(run('awesome_osc').ao, A1), bop: dir(run('bop').bop),
    alpha_extract: dir(run('alpha_extract').bdo), alpha_stochastic: dir(as.wt1), alpha_smi: dir(smi.smi1),
    /* volatility */
    natr: flat(run('natr').natr), stddev: flat(run('stddev').stddev, CL), hist_vol: flat(run('hist_vol').historical_volatility), adr: flat(run('adr').adr, CL), bandwidth: flat(bw), bandwidth_rank: pct(bw, 120),
    pctb: i => { const v = num(run_pctb[i]); return v === null ? null : d === 1 ? v : 1 - v }, atr_score: flat(run('alpha_atr_score').score), alpha_volatile: dir(av.distance),
    squeeze: i => { const a = num(bb.upper[i]), b = num(kc.upper[i]), c = num(bb.lower[i]), e = num(kc.lower[i]); return a === null || b === null || c === null || e === null ? null : a < b && c > e ? 1 : 0 },
    /* volume */
    rvol: flat(run('rvol').rvol), pvo: flat(run('pvo').pvo), volume_roc: flat(run('volume_roc').volume_roc), cmf: dir(run('cmf').cmf), mfi: osc(run('mfi').mfi), chaikin: dir(run('chaikin_osc').chaikin_osc, V1),
    force: dir(run('force_index').force_index, VA), klinger: dir(run('kvo').kvo, V1), market_fi: (s => (i: number) => { const v = num(s[i]); let a = 0, k = 0; for(let x = Math.max(0, i - 19); x <= i; x++){ const y = num(s[x]); if(y !== null){ a += y; k++ } } return v === null || !k || !a ? null : v / (a / k) })(run('market_fi').market_fi),
    eom: (s => (i: number) => { const v = num(s[i]); let a = 0, k = 0; for(let x = Math.max(0, i - 59); x <= i; x++){ const y = num(s[x]); if(y !== null){ a += Math.abs(y); k++ } } return v === null || !k || !a ? null : d * v / (a / k) })(run('eom').eom),
  };
  const out: Record<string, N> = {};
  for(const [k, f] of Object.entries(S1)){
    const a = f(A), e = f(E), r = f(end);
    out[k + '_a'] = sig(a); out[k + '_e'] = sig(e); out[k + '_ref'] = sig(r); out[k + '_div'] = sig(a === null || e === null || A === E ? null : e - a);
  }
  /* the pattern as a whole: volume late against early, the breakout's volume, the cumulative volume lines over it, the
     narrowest band inside it, the share of its bars in a squeeze */
  const mean = (lo: number, hi: number, s: ArrayLike<N>) => { let a = 0, k = 0; for(let x = Math.max(0, lo); x <= hi; x++){ const v = num(s[x]); if(v !== null){ a += v; k++ } } return k ? a / k : null };
  const half = Math.floor((end - S) / 2), inV = mean(S, end - 1, B.V), len = Math.max(1, end - S);
  out.volume_late_early = sig(by(mean(S + half + 1, end - 1, B.V), mean(S, S + half, B.V)));
  out.volume_breakout = sig(by(num(B.V[end]), inV)); out.volume_before = sig(by(inV, mean(S - len, S - 1, B.V)));
  out.volume_last_first = sig(by(mean(E - 1, Math.min(end, E + 1), B.V), mean(A - 1, A + 1, B.V)));
  for(const [k, o] of [['obv', 'obv'], ['adl', 'adl'], ['pvt', 'pvt']] as const){ const s = run(k)[o], a = num(s[S]), b = num(s[end - 1]), e0 = num(s[A]), e1 = num(s[E]);
    out[k + '_pattern'] = sig(a === null || b === null ? null : by(d * (b - a), inV === null ? null : inV * len)); out[k + '_div'] = sig(e0 === null || e1 === null || A === E ? null : by(d * (e1 - e0), inV === null ? null : inV * Math.max(1, E - A))) }
  for(const k of ['nvi', 'pvi']){ const s = run(k)[k], a = num(s[S]), b = num(s[end - 1]); out[k + '_pattern'] = sig(a === null || b === null || !a ? null : d * (b / a - 1) * 100) }
  let lo: N = null, sq = 0; for(let x = S; x < end; x++){ const v = num(bw[x]); if(v !== null && (lo === null || v < lo)) lo = v; if(S1.squeeze(x) === 1) sq++ }
  out.bandwidth_narrowest = sig(by(lo, num(bw[S]))); out.squeeze_share = sig(sq / len);
  /* the price's own way (group J): how straight the bars before the pattern and inside it run, one bar's return against
     the next */
  const eff = (a: number, b: number) => { let s = 0; for(let x = a + 1; x <= b; x++) s += Math.abs(C[x] - C[x - 1]); return s > 0 ? Math.abs(C[b] - C[a]) / s : null };
  out.efficiency_pattern = sig(eff(S, end - 1)); out.efficiency_before = sig(S >= 20 ? eff(S - 20, S) : null);
  { const r: number[] = []; for(let x = Math.max(1, S); x < end; x++) r.push(C[x] / C[x - 1] - 1); const m = r.reduce((a, b) => a + b, 0) / (r.length || 1); let a = 0, b = 0; r.forEach((v, k) => { b += (v - m) ** 2; if(k) a += (v - m) * (r[k - 1] - m) }); out.autocorrelation = sig(b > 0 && r.length >= 8 ? a / b : null) }
  /* candles (group F): the named candles of the pattern's side at its last extreme (one bar either side) and at the breakout */
  const side = d === 1 ? 'bullish' : 'bearish'; let ce = 0, cr = 0;
  for(const c of CANDLES.patterns) if(c.side === side){ const s = candleSignal(B as never, c.id); if(s[E - 1] || s[E] || s[E + 1]) ce++; if(s[end]) cr++ }
  out.candles_e = ce; out.candles_ref = cr;
  return out;
}

/** the figures of a family's answered pictures, for --indicators: out/indicators/<family>.json (market data, outside Git) */
export interface Row { source: string; kind: string; type: string; answer: string; set: string; figures: Record<string, unknown>; indicators: Record<string, N> }
