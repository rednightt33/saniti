import '@edge-lab';
import fs from 'node:fs';
import { all, alarmOf, rings } from '/tmp/claude-0/s/462163595906/scratchpad/lean/apps/asset-indicator-worker/src/alarm.ts';
const d = JSON.parse(fs.readFileSync('/tmp/claude-0/s/462163595906/scratchpad/replay/in.json', 'utf8')), coin: Record<string, any> = {};
for (const [k, v] of Object.entries<any>(d.coins)) { const values = new Map<string, any>(); for (const [n, x] of Object.entries<any>(v)) if (n.includes('.')) { const [a, b] = n.split('.'); if (!values.has(a)) values.set(a, {}); values.get(a)[b] = x.map((y: any) => y === true ? 1 : y === false ? 0 : y) } coin[k] = { bars: { t: v.t, o: v.open, h: v.high, l: v.low, c: v.close, v: v.volume ?? v.t.map(() => 0) }, values } }
const P = (output: string | null) => ({ indicator: 'price', output }), c = (indicator: string, output: string | null, op: string, level: number | null, more: any = {}) => ({ indicator, output, compare: 'value', op, level, ...more }), over = (how: string, n: number) => ({ how, n });
const high = (n: number) => c('price', null, 'above', null, { than: { ...P('high'), over: over('max', n), before: 1 } }), btc = (op: string) => c('price', null, op, 0, { over: over('change', 24), ticker: 'CRYPTO:BTC' }), trap = c('dv_trap', 'big_s', 'above', 0, { within: 24 }), oi = c('dv_open_interest', 'change', 'below', 0), ema = { indicator: 'ema', output: 'ema' };
const RULE: Record<string, any> = {
  10: { conditions: [c('price', null, 'crosses_above', null, { than: ema }), c('dv_funding', 'rate', 'below', 0, { over: over('sum', 8) }), c('dv_open_interest', 'oi', 'above', 0, { over: over('change', 24) })] },
  11: { conditions: [high(24), c('dv_funding', 'paid', 'below', 0, { within: 24 }), c('dv_open_interest', 'oi', 'above', 0, { over: over('change', 24) }), btc('above')] },
  26: { conditions: [trap, c('price', 'high', 'above', null, { than: ema }), high(3), oi, btc('below')] },
  34: { conditions: [trap, c('price', 'low', 'below', null, { than: ema, within: 6 }), c('price', null, 'above', null, { than: { indicator: 'dv_trap', output: 'in_s' } }), c('price', null, 'above', null, { than: ema }), high(3), c('dv_cvd_spot', 'delta', 'above', 0), oi] },
  24: { conditions: [high(3), c('dv_taker_futures', 'pct', 'above', 50), oi], setup: { within: 11, conditions: [c('price', 'low', 'below', null, { than: ema }), { ...trap }] } },
  18: { conditions: [high(6), c('dv_cvd_spot', 'delta', 'above', 0, { over: over('sum', 4) })], setup: { within: 12, conditions: [c('rsi', 'rsi', 'below', 25.0001, { within: 12 }), c('dv_open_interest', 'change', 'below', -2.9999), c('dv_ls_zscore', 'z', 'below', 0)] } },
  31: { conditions: [c('price', null, 'below', null, { than: { ...P('low'), setup: true } })], setup: { within: 6, conditions: [c('dv_liquidations', 'bar_s', 'above', 0)] } },
  33: { conditions: [c('price', null, 'above', null, { than: { ...P(null), over: over('mean', 200) } }), c('rsi', 'rsi', 'below', 35.0001, { within: 12 }), high(3), c('dv_funding', 'rate', 'below', 10.9501)] },
};
const tot: Record<string, number[]> = {};
for (const [k, want] of Object.entries<number[]>(d.entries)) {
  const [sid, name] = k.split(' '), a = alarmOf({ id: sid, tickers: null, timeframe: '1h', match: 'all', ...RULE[sid] }); if (typeof a === 'string') { console.log(a); continue }
  const own = coin[name].bars, of = all(a).map(q => { const x = q.ticker ? coin[q.ticker.split(':')[1]] : coin[name]; return { tf: '1h', bars: x.bars, values: x.values, from: 1, n: 720 } });
  const got = rings(a, own, of, 1, 0).at, from = got.length ? Math.min(...want, ...got) : 0, both = want.filter(t => got.includes(t)).length; void from;
  const t = tot[sid] ??= [0, 0, 0]; t[0] += want.length; t[1] += both; t[2] += got.length - both;
  if (want.length !== both) console.log(k, 'not rung:', want.filter(x => !got.includes(x)).map(x => new Date(x * 1000).toISOString().slice(5, 16)).slice(0, 6).join(' '));
}
console.log('strategy: entries, rang at the same close, rang besides'); for (const [k, v] of Object.entries(tot)) console.log(k, v.join(' ')); console.log('all', Object.values(tot).reduce((a, v) => a.map((x, i) => x + v[i]), [0, 0, 0]).join(' ')); process.exit(0);
