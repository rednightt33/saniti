/* Every indicator EDGE offers, for the pullback research's fingerprints (the user 2026-12-17: "Kamu juga perlu tarik
   kayaknya semua indikator yang tersedia di Edge untuk 100 stiker tersebut untuk semua time frame. Ini seharusnya berguna
   untuk cari fingerprintnya"), computed with EDGE's own code at each indicator's defaults:
   - the 67 price indicators of the Terminal's registry (I01-I67, the lab ones included through the loader), every output,
     on each timeframe (1D, 4h, 1h); Alpha SMI Multitimeframe (I67; the user 2026-12-17: "Gunakan juga alpha
     multitimeframe SMA, tarik aja dulu datanya") with its three timeframes (1h, 4h, daily) read as the Terminal reads
     them (app/indicators.ts mtfInput: the chart's close keys, the session ends of the market's IHSG bars and the stock's
     own, each other timeframe at its last bar known by the chart bar's close);
   - on the daily bars only (broker data is daily), the Flow indicators the Backtest offers (the Screener registry's
     Terminal-computed FL ids that need no other data: apps/backtest-worker/tests/lookahead/flow-helpers.ts), every
     output, through the Backtest's own path (seriesOfRef), with the current broker classification (IDX_Broker_Profile)
     for the group indicators, a side parameter set to both (buy and sell), and without the reference-band outputs (their
     default reference line is off); an indicator choosing a broker group and investor types also per group and single
     investor type (Broker Strength's four seats). The Terminal's hindsight group (FL18-FL20, FL23, FL44, FL45, FL51, FL52) is not in it.
   One gzip CSV per ticker and timeframe; columns key, OHLCV, then `<key>.<output>` and `<FLxx>.<output>`. Read-only on the
   exported files; nothing is written to the repository (market data stays out of Git).
     node --experimental-strip-types --no-warnings --import ../../../apps/backtest-worker/loader/register.mjs \
       compute_all.ts DATA_DIR PROFILE_JSON OUT_DIR [TICKER...]
   MARKET=<dir holding IHSG/d1.json, i_4h.json, i_1h.json> gives the market's session ends (without it, the stock's own).
   An index is computed the same way from a DATA_DIR holding its folder (for example IHSG with the market files): its
   volume is empty, so its volume indicators are empty; written to its own OUT_DIR, apart from the stocks'.
   With CUT=0.55 (a fraction) the bars are cut first, for the causal check (causality_check.py). */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { F, DEFAULTS } from '../../../apps/edge-bff/terminal/src/calc/indicators.ts';
import { Calc } from '../../../apps/edge-bff/backtest/src/core/conditions.ts';
import type { BrokerColumns } from '../../../apps/edge-bff/backtest/src/core/datafile.ts';
import { onPriceBasis } from '../../../apps/edge-bff/backtest/src/core/datafile.ts';
import { FLOWS } from '../../../apps/backtest-worker/tests/lookahead/flow-helpers.ts';
import { installBacktestGrammar, seriesOfRef } from '../../../apps/backtest-worker/src/grammar.ts';
import { closeKey, knownKeys, sessionEnds } from '../../../apps/edge-bff/terminal/src/calc/mtf.ts';
import type { FrameBars, MtfInput } from '../../../apps/edge-bff/terminal/src/calc/mtf.ts';

installBacktestGrammar();
type Doc = { columns: string[]; rows: unknown[][] };
const read = (f: string): Doc => JSON.parse(fs.readFileSync(f, 'utf8'));
const REG = JSON.parse(fs.readFileSync(new URL('../../../apps/edge-bff/terminal/src/data/indRegistry.json', import.meta.url), 'utf8')) as { id: string; key: string }[];
const [DATA, PROFILE, OUT, ...ONLY] = process.argv.slice(2);
const CUT = process.env.CUT ? Number(process.env.CUT) : 0;
fs.mkdirSync(OUT, { recursive: true });
const missing = REG.filter(r => !F[r.key]).map(r => r.id);
if (missing.length) { console.error('indicators without a formula:', missing.join(', ')); process.exit(1) }
const prof = read(PROFILE);
const classification: Record<string, string> = Object.fromEntries(prof.rows.map(r => [String(r[0]), String(r[3])]));

/* the broker rows as the Backtest's data file holds them (verification/backtest/lookahead/real_data.ts columns()) */
function columns(br: Doc): BrokerColumns {
  const dates: string[] = [], brokers: string[] = [], at = new Map<string, number>(), inv = ['Foreign', 'Domestic'], brd = ['Regular', 'Nego', 'Tunai'];
  const D: number[] = [], B: number[] = [], I: number[] = [], M: number[] = [], V: number[][] = [[], [], [], [], [], []];
  for (const r of br.rows) {
    const d = String(r[0]), b = String(r[1]), m = String(r[3]);
    if (dates[dates.length - 1] !== d) dates.push(d);
    if (!at.has(b)) { at.set(b, brokers.length); brokers.push(b) }
    D.push(dates.length - 1); B.push(at.get(b)!); I.push(inv.indexOf(String(r[2]))); M.push(brd.indexOf(m === 'Cash' ? 'Tunai' : m));
    for (let k = 0; k < 6; k++) V[k].push(r[4 + k] === null ? NaN : Number(r[4 + k]));
  }
  const f = (a: number[]) => Float64Array.from(a);
  return { rows: D.length, dates, brokers, investor_types: inv, boards: brd, D: Int32Array.from(D), B: Int32Array.from(B), I: Uint8Array.from(I), M: Uint8Array.from(M),
    BV: f(V[0]), SV: f(V[1]), BL: f(V[2]), SL: f(V[3]), BF: f(V[4]), SF: f(V[5]) };
}

/* Besides its defaults, an indicator that chooses a broker group and the investor types (Broker Strength's four seats,
   Institutional or Retail by Foreign or Domestic) is also computed for each group option and each single investor type:
   derived from the registry's parameters, so a new indicator of that shape is covered without a change here. */
const FLOW_REG = (JSON.parse(fs.readFileSync(new URL('../../../apps/edge-bff/terminal/src/data/flowRegistry.json', import.meta.url), 'utf8')) as
  { indicators: { id: string; params: { key: string; options?: unknown[] }[] }[] }).indicators;
const optValue = (o: unknown) => Array.isArray(o) ? o[0] : o;
function seatVariants(id: string): [string, Record<string, unknown>][] {
  const ps = FLOW_REG.find(r => r.id === id)?.params ?? [];
  const g = ps.find(q => q.key === 'group'), inv = ps.find(q => q.key === 'investors');
  const out: [string, Record<string, unknown>][] = [['', {}]];
  if (g?.options?.length && inv?.options?.length)
    for (const gv of g.options.map(optValue)) for (const iv of inv.options.map(optValue)) out.push([`[${gv}.${iv}]`, { group: gv, investors: [iv] }]);
  return out;
}

const cell = (v: unknown) => v === null || v === undefined ? '' : typeof v === 'number' ? (Number.isFinite(v) ? String(v) : '') : typeof v === 'boolean' ? (v ? '1' : '0') : JSON.stringify(String(v));
const failed: string[] = [];
let files = 0, ncols = 0;
const tickers = (ONLY.length ? ONLY : fs.readdirSync(DATA)).sort();
const TFS = [['d1.json', '1D', 'daily'], ['i_4h.json', '4h', '4h'], ['i_1h.json', '1h', '1h']] as const;
// a missing volume (an index such as IHSG has none) is NaN, not 0: a volume indicator of an index is then empty, not a
// series of zeros (every stock file has its volume: checked 2026-12-18, 300 files)
const toBars = (R: unknown[][]) => ({ T: R.map(r => String(r[0])), O: R.map(r => Number(r[1])), H: R.map(r => Number(r[2])), L: R.map(r => Number(r[3])),
  C: R.map(r => Number(r[4])), V: R.map(r => r[5] === null || r[5] === undefined ? NaN : Number(r[5])) });
const MARKET = process.env.MARKET;
const marketKeys: Record<string, string[]> = {};
if (MARKET) for (const [file, , name] of TFS) { const f = path.join(MARKET, 'IHSG', file); if (fs.existsSync(f)) marketKeys[name] = read(f).rows.map(r => String(r[0])) }
/* WEEKLY=1: weekly bars from the daily ones (ISO weeks; key the week's last session, O the first open, H the highest
   high, L the lowest low, C the last close, V the sum), every price indicator but the multi-timeframe SMI (it reads
   intraday frames), written as <T>_1W.csv.gz. A weekly value is known at its week's last session: the research reads it
   from the next week on. */
if (process.env.WEEKLY) {
  for (const t of tickers) {
    const f = path.join(DATA, t, 'd1.json'); if (!fs.existsSync(f)) continue;
    const W: (string | number)[][] = [];
    let wk = '';
    for (const r of read(f).rows as (string | number)[][]) {
      const d = new Date(String(r[0]) + 'T00:00:00Z'), day = (d.getUTCDay() + 6) % 7, mon = new Date(d.getTime() - day * 86400000).toISOString().slice(0, 10);
      if (mon !== wk) { wk = mon; W.push([r[0], r[1], r[2], r[3], r[4], r[5]]) }
      else { const w = W[W.length - 1]; w[0] = r[0]; w[2] = Math.max(Number(w[2]), Number(r[2])); w[3] = Math.min(Number(w[3]), Number(r[3])); w[4] = r[4]; w[5] = w[5] === null || r[5] === null ? null as never : Number(w[5]) + Number(r[5]) }
    }
    const B = toBars(W), cols: Record<string, ArrayLike<unknown>> = {};
    for (const r of REG) {
      if (r.key === 'alpha_smi_mtf') continue;
      try { for (const [o, s] of Object.entries(F[r.key](B as never, { ...DEFAULTS[r.key] }))) if (!o.startsWith('_') && s && typeof (s as ArrayLike<unknown>).length === 'number') cols[`${r.key}.${o}`] = s as ArrayLike<unknown> }
      catch (e) { failed.push(`${t} 1W ${r.id}: ${(e as Error).message.slice(0, 120)}`) }
    }
    const names = Object.keys(cols);
    const lines = ['key,open,high,low,close,volume,' + names.join(',')];
    for (let i = 0; i < W.length; i++) lines.push([B.T[i], B.O[i], B.H[i], B.L[i], B.C[i], B.V[i], ...names.map(n => cell(cols[n][i]))].join(','));
    fs.writeFileSync(path.join(OUT, `${t}_1W.csv.gz`), zlib.gzipSync(lines.join('\n'), { level: 6 }));
    files++;
  }
  console.log(`wrote ${files} weekly files`);
  if (failed.length) { console.log(`failed (${failed.length}):`); for (const f of failed) console.log('  ' + f) }
  process.exit(0);
}
for (const t of tickers) {
  const full: Record<string, unknown[][]> = {};
  for (const [file, , name] of TFS) { const f = path.join(DATA, t, file); if (fs.existsSync(f)) full[name] = read(f).rows }
  for (const [, tf, name] of TFS) {
    if (!full[name]?.length) continue;
    // CUT (a fraction): the causal check (handoff rule 1) computes the same on the bars cut at floor(N x CUT), the other
    // timeframes' bars known by then and the broker rows up to that bar's day; causality_check.py compares every value
    // before the cut with the full run's
    const R0 = full[name], R = CUT ? R0.slice(0, Math.floor(R0.length * CUT)) : R0; if (!R.length) continue;
    const B = toBars(R);
    // the multi-timeframe input as the Terminal builds it (app/indicators.ts: MTF_BASE, MTF_ENDS, mtfClose, mtfInput)
    const ends = name === 'daily' ? undefined : sessionEnds(name, marketKeys[name] ?? [], B.T);
    const close = name === 'daily' ? B.T.map(d => d + '~') : B.T.map(k => closeKey(k, name, ends!.get(k.slice(0, 10))));
    const frames: Record<string, FrameBars> = {};
    for (const [, , other] of TFS) {
      if (other === name || !full[other]?.length) continue;
      let fr = toBars(full[other]);
      if (CUT) { const known = knownKeys(fr.T, other, ends ?? new Map()), upTo = close[close.length - 1], k = known.filter(x => x <= upTo).length;
        fr = { T: fr.T.slice(0, k), O: fr.O.slice(0, k), H: fr.H.slice(0, k), L: fr.L.slice(0, k), C: fr.C.slice(0, k), V: fr.V.slice(0, k) } }
      frames[other] = fr;
    }
    const mtf: MtfInput = { base: name, close, ends, frames };
    const cols: Record<string, ArrayLike<unknown>> = {};
    for (const r of REG) {
      try {
        const out = F[r.key]((r.key === 'alpha_smi_mtf' ? { ...B, mtf } : B) as never, { ...DEFAULTS[r.key] });
        for (const [o, s] of Object.entries(out)) {
          if (o.startsWith('_') || !s || typeof (s as ArrayLike<unknown>).length !== 'number') continue;
          cols[`${r.key}.${o}`] = s as ArrayLike<unknown>;
        }
      } catch (e) { failed.push(`${t} ${tf} ${r.id}: ${(e as Error).message.slice(0, 120)}`) }
    }
    const brp = path.join(DATA, t, 'br.json');
    if (tf === '1D' && fs.existsSync(brp)) {
      const br = read(brp), last = B.T[B.T.length - 1];
      if (CUT) br.rows = br.rows.filter(r => String(r[0]) <= last);
      const c = new Calc(B as never, undefined, { ticker: t, dates: B.T, broker: { columns: onPriceBasis(columns(br), []), classification, basis: [] } } as never);
      // defaults, except a side parameter set to both, so the buy and the sell series both exist; an output that needs
      // the reference line (value_above/below/out: the value against its own band) is left out at its default "off"
      // (the research derives a band from the value itself)
      for (const e of FLOWS) for (const [tag, extra] of seatVariants(e.id)) for (const o of e.outputs) {
        const ref = (params: Record<string, unknown>) => seriesOfRef(c, { kind: 'flow', metric: e.id, output: o, params: { ...params, ...extra } } as never, 'f') as ArrayLike<unknown> | null;
        try {
          let s: ArrayLike<unknown> | null;
          // an indicator whose side takes no "both" refuses it by its own message: its default side is kept
          try { s = ref('side' in e.defaults ? { side: 'both' } : {}) } catch (err) { if (!(err as Error).message.includes('params.side')) throw err; s = ref({}) }
          if (s) cols[`${e.id}${tag}.${o}`] = s;
        } catch (err) { const m = (err as Error).message; if (!m.includes('Reference line is "off"')) failed.push(`${t} ${tf} ${e.id}${tag}.${o}: ${m.slice(0, 120)}`) }
      }
    }
    const names = Object.keys(cols); ncols = Math.max(ncols, names.length);
    const lines = ['key,open,high,low,close,volume,' + names.join(',')];
    for (let i = 0; i < R.length; i++) lines.push([B.T[i], B.O[i], B.H[i], B.L[i], B.C[i], B.V[i], ...names.map(n => cell(cols[n][i]))].join(','));
    fs.writeFileSync(path.join(OUT, `${t}_${tf}.csv.gz`), zlib.gzipSync(lines.join('\n'), { level: 6 }));
    files++;
    console.log(`${t} ${tf} ${R.length} bars ${names.length} columns`);
  }
}
console.log(`wrote ${files} files, up to ${ncols} columns; Flow indicators: ${FLOWS.map(e => e.id).join(' ')}`);
if (failed.length) { console.log(`failed (${failed.length}):`); for (const f of failed) console.log('  ' + f) }
