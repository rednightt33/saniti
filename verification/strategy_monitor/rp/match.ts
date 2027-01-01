/* The ten private strategies of HYPE (EXEC-STRATEGY-ENGINE UD1170) by the worker's own judge and its own count, beside the trades their research found: each has to give the same ones, hour and result. The rules are those of scripts/strategy/rules; the
   candles and the trades stand in the two packages the owner handed in (2026-12-31 and 2027-01-01), unpacked outside Git: real market data. From apps/asset-indicator-worker:
   node --experimental-strip-types --no-warnings --import ../backtest-worker/loader/register.mjs ../../verification/strategy_monitor/rp/match.ts <EDGE_RP_Long_HYPE> <EDGE_RP_Short_HYPE> */
import fs from 'node:fs';
import path from 'node:path';
import { all, rings } from '../../../apps/asset-indicator-worker/src/alarm.ts';
import { windowOf } from '../../../apps/asset-indicator-worker/src/bars.ts';
import { ruleOf, walked } from '../../../apps/asset-indicator-worker/src/replay.ts';
const RULES = new URL('../../../scripts/strategy/rules/', import.meta.url), when = (s: number) => new Date(s * 1000).toISOString().slice(0, 16).replace('T', ' '); let bad = 0;
const rules = fs.readdirSync(RULES).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(new URL(f, RULES), 'utf8'))).sort((a, b) => +a.setup.slice(3) - +b.setup.slice(3));
for (const dir of process.argv.slice(2)) {
  const D = JSON.parse(fs.readFileSync(path.join(dir, 'uji/data_uji.json'), 'utf8')), want = fs.readFileSync(path.join(dir, 'uji/trade_acuan_mesin_edge.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split(',')), past = (q: any, tf: string) => ({ tf, bars: q.bars, values: new Map(Object.entries(q.values)), from: 0, n: windowOf(tf) }) as any;
  for (const x of rules) {
    const mine = want.filter(q => q[1] === x.title); if (!mine.length) continue; const tf = x.entry.timeframe, H = past(D[tf] ?? D.HYPE, tf), r: any = ruleOf({ id: x.setup, entry: { ...x.entry, coins: null }, hours: x.hold_hours }); if (typeof r === 'string') { console.log(x.setup, x.title, r); bad++; continue }
    const got = rings(r.alarm, H.bars, all(r.alarm).map(c => c.ticker ? past(D.BTC, c.timeframe ?? tf) : H), 0, 0), t = walked(r, H.bars, got.at, (H.values.get('atr') as any).atr, () => null, { cost_pct: .1, least_reward: 0 }).trades, at = new Map(mine.map(q => [q[3], +q[5]])), same = t.filter(([s, v]: number[]) => Math.abs((at.get(when(s)) ?? NaN) - v) < .002).length, ok = same === at.size && t.length === at.size; if (!ok) bad++;
    console.log(ok ? 'SAME' : 'NOT THE SAME', x.setup, x.title, `${t.length} trades, ${at.size} in the research, ${same} equal`);
  }
}
process.exitCode = bad ? 1 : 0;
