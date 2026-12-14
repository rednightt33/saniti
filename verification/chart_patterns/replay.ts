/* EXEC-CHART-PATTERNS F1 steps 1.2 and 1.4: replay the engine over the price snapshot (snapshot.py), bar by bar, and
   write the candidates. Outputs go to verification/chart_patterns/out/ (ignored by Git: they hold market data).

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/replay.ts [--profile loose|v0] [--probe 12]

   --probe N also runs the causality probe on real bars: for N stocks, a scan of the bars up to a cut must give exactly
   the events the full scan dates up to that cut (the property the synthetic test locks, here on the snapshot). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, flagSignals, scanFlags, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), DATA = path.join(HERE, 'data'), OUT = path.join(HERE, 'out');
const opt = (name: string, d: string) => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const config = opt('--profile', 'loose') === 'v0' ? FLAG_V0 : FLAG_V0_LOOSE, probe = Number(opt('--probe', '0'));

export interface Stock { ticker: string; T: string[]; O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; dropped: number }
export function load(ticker: string): Stock {
  const doc = JSON.parse(fs.readFileSync(path.join(DATA, `${ticker}.json`), 'utf8'));
  const s: Stock = { ticker, T: [], O: [], H: [], L: [], C: [], V: [], dropped: 0 };
  for(const [d, o, h, l, c, v] of doc.rows as [string, number, number, number, number, number | null][]){
    const ok = [o, h, l, c].every(x => typeof x === 'number' && Number.isFinite(x) && x > 0) && h >= Math.max(o, c) && l <= Math.min(o, c);
    if(!ok) { s.dropped++; continue }                                   // a bar the source holds without four sound prices is not a bar
    s.T.push(d.slice(0, 10)); s.O.push(o); s.H.push(h); s.L.push(l); s.C.push(c); s.V.push(typeof v === 'number' ? v : NaN);
  }
  return s;
}

if(import.meta.url === `file://${process.argv[1]}`){
  const manifest = JSON.parse(fs.readFileSync(path.join(DATA, 'manifest.json'), 'utf8'));
  const testFrom: string = manifest.split.test_from;
  fs.mkdirSync(OUT, { recursive: true });
  const rows: (Pattern & { ticker: string; set: 'train' | 'test'; refDate: string })[] = [];
  const count: Record<string, number> = {}, health: Record<string, number> = {};
  let dropped = 0, hidden = 0; const t0 = Date.now();
  for(const { ticker } of manifest.tickers){
    const s = load(ticker); dropped += s.dropped;
    const r = scanFlags(s, config);
    health[r.health.status] = (health[r.health.status] ?? 0) + 1;
    for(const p of r.patterns){
      if(p.duplicateOf) { hidden++; continue }
      const ref = p.times.confirmed ?? p.times.outcome ?? s.T.length - 1, refDate = s.T[ref], set = refDate >= testFrom ? 'test' : 'train';
      rows.push({ ...p, ticker, set, refDate });
      const k = `${set} ${p.type} ${p.times.confirmed !== null ? 'breakout' : 'no-breakout'} ${p.stage}`;
      count[k] = (count[k] ?? 0) + 1;
    }
  }
  const name = `candidates-${manifest.snapshot_id}-${config.profile}.json`;
  fs.writeFileSync(path.join(OUT, name), JSON.stringify({ snapshot_id: manifest.snapshot_id, profile: config.profile, test_from: testFrom, patterns: rows }));
  console.log(JSON.stringify({ snapshot: manifest.snapshot_id, profile: config.profile, stocks: manifest.tickers.length, health,
    bars_dropped: dropped, patterns: rows.length, hidden_duplicates: hidden, ms: Date.now() - t0, file: `out/${name}` }));
  for(const k of Object.keys(count).sort()) console.log(String(count[k]).padStart(6), k);

  if(probe > 0){
    let cuts = 0, events = 0;
    for(const { ticker } of manifest.tickers.slice(0, probe)){
      const s = load(ticker), full = scanFlags(s, config), n = s.C.length, sig = flagSignals(full);
      const marks = [...new Set(full.events.flatMap(e => [e.t, e.t - 1]))].filter(t => t > 80 && t < n).sort((a, b) => a - b);
      const step = Math.max(1, Math.floor(marks.length / 60));           // about 60 cuts a stock, spread over its events
      for(let k = 0; k < marks.length; k += step){
        const t = marks[k], cut = (a: number[]) => a.slice(0, t + 1);
        const part = scanFlags({ T: s.T.slice(0, t + 1), O: cut(s.O), H: cut(s.H), L: cut(s.L), C: cut(s.C), V: cut(s.V) }, config);
        const want = full.events.filter(e => e.t <= t);
        if(JSON.stringify(part.events) !== JSON.stringify(want)) throw new Error(`causality probe: ${ticker} cut ${t} (${s.T[t]}): events differ`);
        const ps = flagSignals(part);
        for(const k2 of ['bullish_flag', 'bearish_flag'] as const) for(let i = 0; i <= t; i++) if(ps[k2][i] !== sig[k2][i]) throw new Error(`causality probe: ${ticker} cut ${t}: signal ${k2} differs at ${i}`);
        cuts++; events += want.length;
      }
    }
    console.log(JSON.stringify({ causality_probe: 'pass', stocks: probe, cuts, events_compared: events }));
  }
}
