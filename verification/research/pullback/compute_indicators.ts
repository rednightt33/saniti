/* The pullback research's indicators, computed with the Terminal's own code (apps/edge-bff/terminal/src/calc/indicators.ts
   and the lab module the loader registers), so every value is the one the chart draws (the user 2026-12-17: "indikator-
   indikator yang relevan, termasuk juga indikator alpha divergence dan alpha price structure V2 untuk setiap
   timeframenya"). Defaults of each indicator; one CSV per ticker and timeframe, every output a column. Read-only on the
   exported files; nothing is written to the repository (market data stays out of Git).
     node --experimental-strip-types --no-warnings --import ../../../apps/backtest-worker/loader/register.mjs \
       compute_indicators.ts DATA_DIR OUT_DIR */
import fs from 'node:fs';
import path from 'node:path';
import { F, DEFAULTS } from '../../../apps/edge-bff/terminal/src/calc/indicators.ts';

const KEYS = ['price_action_buy', 'price_action_sell', 'alpha_extract', 'alpha_stochastic', 'alpha_volatile', 'alpha_sma_band',
  'alpha_divergence', 'alpha_price_structure_v2', 'alpha_price_structure', 'alpha_atr_score'];
const [DATA, OUT] = [process.argv[2], process.argv[3]];
fs.mkdirSync(OUT, { recursive: true });
const missing = KEYS.filter(k => !F[k]);
if (missing.length) { console.error('missing indicators:', missing.join(', ')); process.exit(1) }
let files = 0;
for (const t of fs.readdirSync(DATA).sort()) {
  for (const [file, tf] of [['d1.json', '1D'], ['i_4h.json', '4h'], ['i_1h.json', '1h']] as const) {
    const p = path.join(DATA, t, file);
    if (!fs.existsSync(p)) continue;
    const doc = JSON.parse(fs.readFileSync(p, 'utf8')) as { rows: (string | number)[][] };
    const R = doc.rows; if (!R.length) continue;
    const B = { T: R.map(r => String(r[0])), O: R.map(r => Number(r[1])), H: R.map(r => Number(r[2])), L: R.map(r => Number(r[3])),
      C: R.map(r => Number(r[4])), V: R.map(r => Number(r[5])) };
    const cols: Record<string, (number | null)[]> = {};
    for (const k of KEYS) {
      const out = F[k](B, { ...DEFAULTS[k] });
      for (const [o, s] of Object.entries(out)) if (!o.startsWith('_')) cols[`${k}.${o}`] = s as (number | null)[];
    }
    const names = Object.keys(cols);
    const lines = ['key,open,high,low,close,volume,' + names.join(',')];
    for (let i = 0; i < R.length; i++) lines.push([B.T[i], B.O[i], B.H[i], B.L[i], B.C[i], B.V[i], ...names.map(n => cols[n][i] ?? '')].join(','));
    fs.writeFileSync(path.join(OUT, `${t}_${tf}.csv`), lines.join('\n'));
    files++;
  }
}
console.log(`wrote ${files} files; indicators: ${KEYS.join(', ')}`);
