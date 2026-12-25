/* EXEC-CHART-PATTERNS F1 steps 1.2 and 1.4: replay the engine over the price snapshot (snapshot.py), bar by bar, and
   write the candidates. Outputs go to verification/chart_patterns/out/ (ignored by Git: they hold market data).

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/replay.ts [--profile loose|v0|v1] [--probe 12] [--final-test]

   The final-test set is LOCKED (EXEC.md step 1.12): without --final-test only the training set is written and counted,
   and nothing about a final-test pattern is printed. Training = every bar the pattern's result reads (to its outcome,
   or to the end of its outcome window) is before test_from; final test = its breakout (or last evaluated) bar is on or
   after test_from; a pattern between the two is in neither (embargo). --final-test writes the final-test set to its
   own file, for the one reading at the end of the pilot.
   --probe N also runs the causality probe on real bars: for N stocks, a scan of the bars up to a cut must give exactly
   what the full scan fixes by that cut (knownBy: events, signals and every field of a confirmed pattern; the property
   the synthetic test locks, here on the snapshot). It prints pass or the first difference, never a pattern. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, FLAG_V1_CANDIDATE, knownBy, scanFlags, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';

/* CP_DATASET=<name> reads datasets/<name>/ (snapshot.py --dataset: more stocks, another timeframe); default the pilot's data/ */
const HERE = path.dirname(fileURLToPath(import.meta.url)), DATA = process.env.CP_DATASET ? path.join(HERE, 'datasets', process.env.CP_DATASET) : path.join(HERE, 'data'), OUT = path.join(HERE, 'out');
export const DATA_DIR = DATA;
const opt = (name: string, d: string) => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
/** a profile for the studies of SHAPES on bars under an hour (the crypto sets of 15 and 30 minutes, whose galleries the
    user answered): the patterns marked Lower TF are kept, which the products do not report there (EXEC CP214) */
export const everyBar = <P extends typeof FLAG_V0>(p: P): P => ({ ...p, minBarMinutesLowerTf: 0 });
const PROFILES = { loose: FLAG_V0_LOOSE, v0: FLAG_V0, v1: FLAG_V1_CANDIDATE } as const;
const config = PROFILES[opt('--profile', 'loose') as keyof typeof PROFILES] ?? FLAG_V0_LOOSE, probe = Number(opt('--probe', '0')), FINAL = process.argv.includes('--final-test');

export interface Stock { ticker: string; T: string[]; O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; dropped: number }
/** the bar a pattern id starts at: the id is <type>:<bar key>:..., and an hourly key holds a colon of its own */
export function firstBar(T: string[], id: string): number { const rest = id.slice(id.indexOf(':') + 1); return T.findIndex(t => rest.startsWith(t) && (rest.length === t.length || rest[t.length] === ':')) }
export function load(ticker: string): Stock { return loadFrom(DATA, ticker) }
/** a stock of another dataset folder (the labels read several) */
export function loadFrom(dir: string, ticker: string): Stock {
  const doc = JSON.parse(fs.readFileSync(path.join(dir, `${ticker}.json`), 'utf8'));
  const s: Stock = { ticker, T: [], O: [], H: [], L: [], C: [], V: [], dropped: 0 };
  for(const [d, o, h, l, c, v] of doc.rows as [string, number, number, number, number, number | null][]){
    const ok = [o, h, l, c].every(x => typeof x === 'number' && Number.isFinite(x) && x > 0) && h >= Math.max(o, c) && l <= Math.min(o, c);
    if(!ok) { s.dropped++; continue }                                   // counted; the replay refuses a stock with one (a dropped bar would join its neighbours)
    s.T.push(d.length > 10 ? d.slice(0, 16) : d.slice(0, 10)); s.O.push(o); s.H.push(h); s.L.push(l); s.C.push(c); s.V.push(typeof v === 'number' ? v : NaN);
  }
  return s;
}

export type SetName = 'train' | 'test' | 'embargo';
/** The set of a pattern: by the bars its result reads (module header). */
export function setOf(p: Pattern, T: string[], testFrom: string, maxOutcomeBars: number): { set: SetName; refDate: string } {
  const last = T.length - 1, ref = p.times.confirmed ?? p.times.outcome ?? last;
  const end = p.times.outcome ?? (p.times.confirmed !== null ? Math.min(last, p.times.confirmed + maxOutcomeBars) : last);
  return { set: T[ref] >= testFrom ? 'test' : T[end] < testFrom ? 'train' : 'embargo', refDate: T[ref] };
}

if(import.meta.url === `file://${process.argv[1]}`){
  const manifest = JSON.parse(fs.readFileSync(path.join(DATA, 'manifest.json'), 'utf8'));
  const testFrom: string = manifest.split.test_from, want: SetName = FINAL ? 'test' : 'train';
  fs.mkdirSync(OUT, { recursive: true });
  const rows: (Pattern & { ticker: string; set: SetName; refDate: string })[] = [];
  const count: Record<string, number> = {}, health: Record<string, number> = {};
  let hidden = 0, other = 0, noTarget = 0; const t0 = Date.now();
  for(const { ticker } of manifest.tickers){
    const s = load(ticker);
    if(s.dropped) throw new Error(`replay: ${ticker} has ${s.dropped} bars without four sound prices; the snapshot must be looked at before it is replayed`);
    const r = scanFlags(s, config);
    health[r.health.status] = (health[r.health.status] ?? 0) + 1;
    /* stocks with a bar without volume, among the bars of the wanted set only (review 2026-12-17: it read the whole series) */
    if(s.T.some((d, i) => (d.slice(0, 10) >= testFrom) === FINAL && !Number.isFinite(s.V[i]))) health.volume_gaps = (health.volume_gaps ?? 0) + 1;
    for(const p of r.patterns){
      for(const k of ['breakout', 'target', 'invalidation'] as const) if(!(p.levels[k] === null ? k === 'target' : (p.levels[k] as number) > 0)) throw new Error(`replay: ${ticker} ${p.id}: level ${k} is not above zero`);
      const { set, refDate } = setOf(p, s.T, testFrom, config.maxOutcomeBars);
      if(set !== want) { other++; continue }
      if(p.levels.target === null) noTarget++;                            // counted in the wanted set only (review 2026-12-17: it counted the locked period too)
      if(p.duplicateOf) { hidden++; continue }
      rows.push({ ...p, ticker, set, refDate });
      const k = `${set} ${p.type} ${p.times.confirmed !== null ? 'breakout' : 'no-breakout'}`;
      count[k] = (count[k] ?? 0) + 1;
    }
  }
  const name = `candidates-${manifest.snapshot_id}-${config.profile}-${want}.json`;
  /* the candidates of a large intraday set in the Loose profile are more than one string holds: the counts and the
     probe below do not read the file, so they go on without it and say so (ERRORS M1324) */
  let written = true;
  try { fs.writeFileSync(path.join(OUT, name), JSON.stringify({ snapshot_id: manifest.snapshot_id, profile: config.profile, test_from: testFrom, set: want, patterns: rows })) }
  catch(e) { if(!(e instanceof RangeError)) throw e; written = false; console.error(`replay: ${name} not written (${rows.length} candidates are more than one string holds); the counts follow`) }
  console.log(JSON.stringify({ snapshot: manifest.snapshot_id, profile: config.profile, set: want, stocks: manifest.tickers.length, health,
    patterns: rows.length, hidden_duplicates: hidden, without_target: noTarget, ms: Date.now() - t0, file: written ? `out/${name}` : null }));
  for(const k of Object.keys(count).sort()) console.log(String(count[k]).padStart(6), k);

  if(probe > 0){
    let cuts = 0;
    for(const { ticker } of manifest.tickers.slice(0, probe)){
      const s = load(ticker), full = scanFlags(s, config), n = s.C.length;
      const marks = new Set<number>(full.events.flatMap(e => [e.t, e.t - 1]));
      for(const p of full.patterns) if(p.times.confirmed !== null) { marks.add(p.times.confirmed + 1); marks.add(p.times.confirmed + 7) }
      const list = [...marks].filter(t => t > 80 && t < n).sort((a, b) => a - b), step = Math.max(1, Math.floor(list.length / 80));
      for(let k = 0; k < list.length; k += step){                         // about 80 cuts a stock, spread over what it says
        const t = list[k], cut = (a: number[]) => a.slice(0, t + 1);
        const part = scanFlags({ T: s.T.slice(0, t + 1), O: cut(s.O), H: cut(s.H), L: cut(s.L), C: cut(s.C), V: cut(s.V) }, config);
        if(JSON.stringify(knownBy(part, t)) !== JSON.stringify(knownBy(full, t))) throw new Error(`causality probe: ${ticker} cut ${t} (${s.T[t]}): a scan of the bars so far differs from what the full scan fixes by then`);
        cuts++;
      }
    }
    console.log(JSON.stringify({ causality_probe: 'pass', compares: 'knownBy (events, signals, every field of a confirmed pattern)', stocks: probe, cuts }));
  }
}
