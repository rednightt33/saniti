/* EXEC-STRATEGY-ENGINE S0, acceptance: the engine on real candles against HYPEUSDT_STRATEGIES.md 8.1 (setups.json `backtest`).
     node --import ../backtest-worker/loader/register.mjs scripts/parity.ts <candles.json> [from] [to]
   candles.json: [[open time in UTC seconds, open, high, low, close], ...], 5-minute candles of HYPE on KuCoin from at least 10 days before
   `from` (2025-01-01) to `to` (2026-12-21). Market data never enters Git: read them to a folder outside it. Exit 1 on a difference. */
import fs from 'node:fs';
import { compile, read } from '../src/engine.ts';
import { KIND_NAMES, Series } from '../src/kinds.ts';
import { loadBook } from '../src/setups.ts';
import { replay } from '../src/trades.ts';

const [file, a = '2025-01-01', z = '2026-12-21'] = process.argv.slice(2), rows = JSON.parse(fs.readFileSync(file, 'utf8')) as number[][], col = (k: number) => rows.map(r => r[k]);
const x = new Series({ t: col(0), o: col(1), h: col(2), l: col(3), c: col(4) }, 3), t0 = Date.parse(a) / 1000, t1 = Date.parse(z) / 1000; let bad = 0;
const sum = (v: { r: number | null }[]) => v.reduce((s, q) => s + (q.r as number), 0);
for (const s of loadBook(KIND_NAMES).setups) for (const emergency of [false, true]) {
  const c = compile(s, x), o = replay(c, read(c).signals, .002, emergency).filter(q => q.end && q.entry_t >= t0 && q.entry_t < t1), w = o.filter(q => (q.r as number) > 0), l = o.filter(q => (q.r as number) <= 0);
  let busy = 0, value = 100; for (const q of o) { if (q.signal.t + 300 < busy) continue; busy = q.end!.t; value *= 1 + (q.ret as number) }
  const got = [o.length, w.length / o.length * 100, sum(w) / w.length, sum(l) / l.length, sum(o) / o.length, sum(w) / -sum(l)], t = s.backtest, want = t ? [t.trades, t.win_rate, t.avg_win, t.avg_loss, t.expectancy, t.profit_factor] : null;
  const same = !emergency && want ? want.every((v, k) => Math.abs(v - got[k]) < (k === 1 ? .051 : .0051)) : null; if (same === false) bad++;
  console.log(`${s.name}${emergency ? ', emergency stop' : ''}: ${got[0]} trades, win rate ${got[1].toFixed(1)}%, ${got[2].toFixed(2)}R / ${got[3].toFixed(2)}R, expectancy ${got[4].toFixed(2)}R, profit factor ${got[5].toFixed(2)}, $100 becomes $${value.toFixed(2)}, worst ${Math.min(...o.map(q => q.r as number)).toFixed(2)}R${same === null ? '' : same ? '  = the document' : '  DIFFERS'}`);
}
process.exit(bad ? 1 : 0);
