// check_job.py's second half: the worker's answer against the engine and the research's own reading, both over the database's candles
import fs from 'node:fs';
import { compile, read } from './apps/strategy-worker/src/engine.ts';
import { row } from './apps/strategy-worker/src/view.ts';
import { book, reference, series } from './apps/strategy-worker/tests/made-up.ts';
const { now, one, bars, db } = JSON.parse(fs.readFileSync('in.json', 'utf8')), iso = (t: number) => new Date(t * 1000).toISOString().slice(0, 16); let bad = 0;
const say = (ok: boolean, s: string) => { if (!ok) bad++; console.log(`${ok ? 'OK ' : 'BAD'} ${s}`) };
// the worker's candles of 28 days against the database's
const wt: number[] = []; let t = bars.t0; const skip = new Map(bars.skip); for (let i = 0; i < bars.n; i++) { if (i) t += 300 * (1 + ((skip.get(i) as number) ?? 0)); wt.push(t) }
const own = new Map(db.map((r: number[]) => [r[0], r])), last = db[db.length - 1][0]; let both = 0, off = 0, only = 0;
wt.forEach((q, i) => { const r = own.get(q) as number[] | undefined; if (!r) { if (q <= last) only++; return } both++; if ([bars.o[i], bars.h[i], bars.l[i], bars.c[i]].some((v, k) => Math.abs(v - r[k + 1]) > 1e-9 * v)) off++ });
const lost = db.filter((r: number[]) => r[0] >= wt[0] && !new Set(wt).has(r[0])).length;
say(!off && !only && !lost && both > 0, `candles: ${both} in both, ${off} differ, ${only} only at the worker, ${lost} only in the database; database to ${iso(last)}, worker to ${iso(wt[wt.length - 1])}`);
// the database's candles, and after its newest one the worker's (Redis: the cron has not written them yet)
const add = wt.map((q, i) => [q, bars.o[i], bars.h[i], bars.l[i], bars.c[i]]).filter(r => r[0] > last), all = [...db, ...add], col = (k: number) => all.map((r: number[]) => r[k]);
const b = { t: col(0), o: col(1), h: col(2), l: col(3), c: col(4) }, x = series(b, one.decimals); console.log(`OUT ${all.length} candles from ${iso(b.t[0])} to ${iso(b.t[b.t.length - 1])}, ${add.length} of them not in the database yet`);
say(b.t[b.t.length - 1] === one.candle_t, `the newest candle is the worker's: ${iso(one.candle_t)}, ${now.at - one.candle_t - 300} s after its close; live ${one.live}, error ${one.error}`);
for (const s of book.setups) {
  const c = compile(s, x), r = read(c), w = row(c, r, one.ticker), got = now.rows.find((q: any) => q.setup === s.id && q.ticker === one.ticker);
  say(JSON.stringify(w) === JSON.stringify(got), `${s.name}: stage ${got.stage} of ${got.conditions.length}, score ${got.score}, conditions met ${got.conditions.filter((q: any) => q.met).length} (recomputed ${w.stage}, ${w.score})`);
  const sent = now.signals.filter((q: any) => q.setup === s.id && q.ticker === one.ticker).map((q: any) => q.t ?? q.signal_t), mine = r.signals.map(q => q.t), ref = reference(b, s.id).map(q => q.t);
  say(sent.join() === mine.join() && mine.join() === ref.join(), `${s.name}: ${sent.length} signals from the worker, ${mine.length} by the engine, ${ref.length} by the research's reading${sent.length ? ', the newest ' + iso(sent[sent.length - 1]) : ''}`);
}
console.log(bad ? `VERDICT FAIL ${bad}` : 'VERDICT PASS'); process.exit(bad ? 1 : 0);
