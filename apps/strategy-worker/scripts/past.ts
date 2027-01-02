/* EXEC-STRATEGY-ENGINE UD1177: the past of Merah trade by trade, for the Stats of the page (edge_bff.strategy_past): the trades of HYPEUSDT_STRATEGIES.md 8.1, as parity.ts counts them, in percent after costs.
     node --import ../backtest-worker/loader/register.mjs scripts/past.ts <candles.json> <out.json> [from] [to]        (candles.json: see parity.ts; both files stay outside Git)
   Written to the table by scripts/strategy/ai_strategy.sh '{"mode": "PAST_FILE", "files": ["merah"]}' <log> <folder of out.json>. */
import fs from 'node:fs';
import { compile, read } from '../src/engine.ts';
import { KIND_SPECS, Series } from '../src/kinds.ts';
import { loadBook } from '../src/setups.ts';
import { replay } from '../src/trades.ts';

const [file, out, a = '2025-01-01', z = '2026-12-21'] = process.argv.slice(2), rows = JSON.parse(fs.readFileSync(file, 'utf8')) as number[][], col = (k: number) => rows.map(r => r[k]), t0 = Date.parse(a) / 1000, t1 = Date.parse(z) / 1000;
const x = new Series({ t: col(0), o: col(1), h: col(2), l: col(3), c: col(4) }, 3);
const past = loadBook(KIND_SPECS).setups.map(s => {
  const c = compile(s, x), o = replay(c, read(c).signals, .002, false).filter(q => q.end && q.entry_t >= t0 && q.entry_t < t1);
  if (s.backtest && o.length !== s.backtest.trades) throw new Error(`${s.name}: ${o.length} trades, the document has ${s.backtest.trades}`);
  return { setup: s.id, version: s.version, ticker: 'CRYPTO:HYPE', since: t0, until: t1, source: 'KuCoin HYPE-USDT, without the emergency stop, as HYPEUSDT_STRATEGIES.md 8.1', trades: o.map(q => [q.entry_t, q.end!.t, Math.round(q.ret! * 1e6) / 1e4, q.end!.why] as [number, number, number, string]) };
});
fs.writeFileSync(out, JSON.stringify(past));
for (const p of past) {
  let busy = 0, v = 100, apart = 0;
  for (const [t, e, pct] of p.trades) { if (t < busy) { apart++; continue } busy = e; v *= 1 + pct / 100 }
  console.log(p.setup, p.trades.length, 'trades', apart, 'while one was open', `$100 becomes $${v.toFixed(2)}`, JSON.stringify(p.trades[0]));
}
