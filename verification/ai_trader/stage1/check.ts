// check_job.py's second half: the worker's answers against the Terminal's formulas over the database's rows
import fs from 'node:fs';
import { Rows } from './apps/edge-bff/terminal/src/data/derivativeRows.ts';
import { TF_S } from './apps/asset-indicator-worker/src/bars.ts';
import { ITEMS } from './apps/asset-indicator-worker/src/catalog.ts';
import { compute, yearBarsOf } from './apps/asset-indicator-worker/src/compute.ts';
import { readAll } from './apps/asset-indicator-worker/src/sheet.ts';
const { data } = JSON.parse(fs.readFileSync('in.json', 'utf8')), iso = (t: number) => new Date(t * 1000).toISOString().slice(0, 16); let bad = 0;
const say = (ok: boolean, s: string) => { if (!ok) bad++; console.log(`${ok ? 'OK ' : 'BAD'} ${s}`) };
const bars = (rows: number[][]) => ({ t: rows.map(r => r[0]), o: rows.map(r => r[1]), h: rows.map(r => r[2]), l: rows.map(r => r[3]), c: rows.map(r => r[4]), v: rows.map(r => r[5] ?? 0) });
const PRICE = ITEMS.filter(x => x.source === 'price' && x.key !== 'chart_patterns'), CONTRACT = ITEMS.filter(x => x.source === 'contract');
// 1. the candles' indicators: the worker's series at the newest 30 candles the database holds, value by value
for (const [ticker, d] of Object.entries<any>(data)) for (const [tf, series] of Object.entries<any>(d.series)) {
  const b = bars(d.price[tf]), last = b.t.at(-1)!, frames = Object.fromEntries(['1h', '4h', '1D'].map(k => [k, bars(d.price[k])])), c = compute({ tf, bars: b, contract: null, frames, yearBars: yearBarsOf(TF_S[tf]) }, PRICE);
  let n = 0, candles = 0; const off: string[] = [];
  for (const x of PRICE) { const s = series[x.key], v = c.values.get(x.key); if (!s || !v) continue;
    for (const o of x.outs) { const at = (t: number) => { const i = s.t.indexOf(t); return i < 0 ? undefined : s.values[o.k]?.[i] }, own = (t: number) => { const i = b.t.lastIndexOf(t), y = v[o.k]?.[i]; return typeof y === 'number' && Number.isFinite(y) ? y : null };
      for (const t of b.t.slice(-30)) { let a = at(t), e: number | null = own(t); if (a === undefined) continue;
        if (o.kind === 'running' || o.kind === 'compound') { const t0 = b.t.at(-31)!, a0 = at(t0), e0 = own(t0); if (a0 == null || e0 == null || a == null || e == null) continue; if (o.kind === 'running') { a = a - a0; e = e - e0 } else { a = a / a0; e = e / e0 } }
        n++; const size = Math.max(...b.t.slice(-30).map(q => Math.abs(own(q) ?? 0)), 1e-12); if (a === null || e === null ? a !== e : Math.abs(a - e) > 2e-5 * (o.kind === 'running' ? Math.max(size, Math.abs(own(b.t.at(-31)!) ?? 0)) : size)) { if (!off.some(q => q.startsWith(`${x.key}.${o.k} `))) off.push(`${x.key}.${o.k} ${iso(t)} worker ${a} database ${e}`) } } } }
  const s0 = series.rsi; b.t.slice(-300).forEach((t, i) => { const k = s0.t.indexOf(t); if (k >= 0) { candles++; if (Math.abs(s0.close[k] - b.c[b.t.length - Math.min(300, b.t.length) + i]) > 1e-9 * s0.close[k]) off.push(`close ${iso(t)}`) } });
  say(!off.length && n > 1000, `${ticker} ${tf}: ${n} values of ${PRICE.length} indicators over the 30 candles to ${iso(last)}, ${candles} closes; ${off.length} differ${off.length ? ': ' + off.slice(0, 6).join('; ') : ''}`);
}
// 2. the contract's indicators as the sheet reads them now: from the database's 5 minutes, which its live service writes itself
for (const [ticker, d] of Object.entries<any>(data)) for (const tf of ['5m', '15m', '1h']) {
  const f = d.sheet.frames.find((x: any) => x.tf === tf), s = TF_S[tf], open = f.closed_at - s, stored = d.price[tf].map((r: number[]) => r[0]), end = stored.at(-1);
  // the coin's own candles; and at 5 minutes no further back than the published files, which begin with the month before this one
  const month = new Date(open * 1000), begin = tf === '5m' ? Date.UTC(month.getUTCFullYear(), month.getUTCMonth() - 1, 1) / 1000 : 0, first = Math.max(begin, d.contract[0][0] - d.contract[0][0] % s + s);
  const all = [...stored, ...d.live_t[tf].filter((x: number) => x > end)].filter((x: number) => x <= open), t = all.filter((x: number) => x >= first).slice(-(tf === '5m' ? 11640 : 1e9));
  const rows = new Rows(s); rows.addLive(d.contract.filter((r: any) => r[0] < f.closed_at && r[0] >= begin), { t: d.paid.map((r: any) => r[0]), rate: d.paid.map((r: any) => r[1]), h: d.paid.map((r: any) => r[2]) }); const fig = { ...(rows.on(t, false) as any), step: s, lsBefore: rows.ratiosBefore(t[0]) }, b = { t, o: fig.c, h: fig.c, l: fig.c, c: fig.c, v: t.map(() => 0) } as any;
  const got = readAll(CONTRACT, compute({ tf, bars: b, contract: fig, frames: {}, yearBars: 1 }, CONTRACT), b, tf); let n = 0, ranks = 0; const off: string[] = [];
  for (const x of CONTRACT) for (const o of got.get(x.key) ?? []) { const w = f.readings[x.key]?.[o.k], r = o.r as any; if (!w || o.kind === 'line') continue;
    // the newest reading may have come to the database after the worker read it, or the other way round: only readings of the same candle are compared
    if ((w.late ?? 0) !== (r.late ?? 0)) continue;
    for (const k of o.kind === 'figure' ? ['v', 'prev'] : o.kind === 'running' ? ['change'] : o.kind === 'state' ? ['v'] : ['on']) { n++; const a = w[k], e = r[k]; if (typeof a === 'number' && typeof e === 'number' ? Math.abs(a - e) > 2e-3 * Math.max(1e-9, Math.abs(a), Math.abs(e)) : a !== e) off.push(`${x.key}.${o.k}.${k} worker ${a} database ${e}`) }
    // the funding rate and the liquidations before the 5 minutes come from candles of each length: their ranks are not those of the sums
    if (o.kind === 'figure' && !/funding|liquid/.test(x.key) && typeof w.pct === 'number' && typeof r.pct === 'number') { ranks++; if (Math.abs(w.pct - r.pct) > 1.5) off.push(`${x.key}.${o.k} rank worker ${w.pct} database ${r.pct}`) } }
  say(!off.length && n > 20, `${ticker} ${tf} contract to ${iso(f.contract_at ?? 0)}: ${n} values and ${ranks} ranks; ${off.length} differ${off.length ? ': ' + off.slice(0, 6).join('; ') : ''}`);
}
// 3. a few figures to hold beside the chart's own legend on the beta
for (const [ticker, d] of Object.entries<any>(data)) { const f = d.sheet.frames.find((x: any) => x.tf === '1h'), r = f.readings, v = (k: string, o: string) => r[k]?.[o]?.v; console.log(`LEGEND ${ticker} 1h, the candle of ${iso(f.closed_at - 3600)} UTC: close ${f.candle.close}, RSI ${v('rsi', 'rsi')}, EMA ${v('ema', 'ema')}, ADX ${v('adx', 'adx')}, EDGE Stochastic ${v('alpha_stochastic', 'wt1')}, EDGE Volatile ${v('alpha_volatile', 'distance')}, funding ${v('dv_funding', 'rate')} % a year, long accounts ${v('dv_long_short', 'ls')} %, open interest ${v('dv_open_interest', 'oi')}, shorts liquidated ${v('dv_liquidations', 'short')} USDT`) }
console.log(bad ? `VERDICT FAIL ${bad}` : 'VERDICT PASS'); process.exit(bad ? 1 : 0);
