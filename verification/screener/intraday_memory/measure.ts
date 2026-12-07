/* EXEC-MULTI-TIMEFRAME F3, "Memori (diukur dulu, angka disetujui sebelum dibangun penuh)": the memory of one Screener
   intraday frame (apps/screener-worker/src/intraday.ts) at the real size, measured before the worker's full wiring.

   Data: a synthetic `intraday-{tf}` file shaped as publisher.py intraday_xsection_doc writes it, TICKERS stocks plus IHSG,
   WINDOW bars each (the publisher's INTRADAY_XSECTION_BARS; every ticker full, the worst case), prices a random walk
   with IDX tick sizes, volumes whole shares. Steps, each in a worker thread under the worker's own heap limit
   (SCREENER_THREAD_HEAP_MB 512, resourceLimits as pool.ts sets them):
     1. builder: gzip bytes and inflated bytes (against SCREENER_MAX_FILE_BYTES 24,000,000 and SCREENER_MAX_INFLATED_BYTES
        150,000,000), decode (datafile.ts decodeColumnar, as the refresh does), buildFrame; the heap after each step and
        the peak, sampled; the shared bytes the frame keeps;
     2. compute: one thread installs the frame (FrameView), views every ticker and computes four series on each through
        the core (metrics.ts series: RSI 14, SMA 20, EMA 200, MACD 12/26/9 line), holding every view to the end (the
        planner holds survivors) and releasing each Calc after its ticker (run.ts CALC_KEEP keeps at most a few); the
        heap before and after, and the series cache's bytes.
   Run: node --experimental-strip-types --no-warnings=ExperimentalWarning --expose-gc \
          --import ./apps/backtest-worker/loader/register.mjs verification/screener/intraday_memory/measure.ts [tf] [tickers] [window]
   Output: one JSON line per step, then a summary line. */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { gzipSync } from 'node:zlib';
import { performance } from 'node:perf_hooks';

const HEAP_MB = 512;
const MB = (b: number) => Math.round(b / 1048576 * 10) / 10;
const heap = () => { const gc = (globalThis as { gc?: () => void }).gc; gc?.(); gc?.(); const m = process.memoryUsage(); return { heap_used_mb: MB(m.heapUsed), external_mb: MB(m.external), array_buffers_mb: MB(m.arrayBuffers), rss_mb: MB(m.rss) } };

function tick(p: number): number { return p < 200 ? 1 : p < 500 ? 2 : p < 2000 ? 5 : p < 5000 ? 10 : 25 }
function synthDoc(tf: string, tickers: number, window: number): Record<string, unknown> {
  const minutes = Number(tf.slice(0, -1)) * (tf.endsWith('h') ? 60 : 1);
  const perSession = Math.max(1, Math.floor(330 / minutes));
  const names = Array.from({ length: tickers }, (_, i) => 'A' + i.toString(36).toUpperCase().padStart(3, '0'));
  names.push('IHSG'); names.sort();
  const cols: Record<string, unknown[]> = { t: [], ts: [], o: [], h: [], l: [], c: [], v: [] };
  const list: Record<string, unknown>[] = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const sessions = Math.ceil(window / perSession) + 1;
  const start = Date.UTC(2026, 11, 4) / 1000 - 2 * 3600;     // 09:00 WIB of the last session
  for (const t of names) {
    let p = t === 'IHSG' ? 7000 + rnd() * 500 : Math.round(50 + rnd() * 9000);
    const ts: number[] = [];
    for (let s = sessions - 1; s >= 0 && ts.length < window; s--) {
      const day = start - s * 86400;
      for (let k = 0; k < perSession; k++) ts.push(day + k * minutes * 60);
    }
    const mine = ts.slice(-window);
    for (const x of mine) {
      const step = t === 'IHSG' ? 0.5 : tick(p);
      const o = p, c = Math.max(step, Math.round((p + (rnd() - 0.5) * 6 * step) / step) * step);
      const h = Math.max(o, c) + step * Math.floor(rnd() * 3), l = Math.max(step, Math.min(o, c) - step * Math.floor(rnd() * 3));
      cols.t.push(t); cols.ts.push(x); cols.o.push(t === 'IHSG' ? Math.round(o * 1000) / 1000 : o); cols.h.push(h); cols.l.push(l); cols.c.push(c);
      cols.v.push(t === 'IHSG' ? Math.round(rnd() * 2e9) : Math.round(rnd() * 5e6) * 100);
      p = c;
    }
    list.push({ t, first: mine[0], last: mine.at(-1), rows: mine.length, last_session: '2026-12-04', daily_last_session: '2026-12-04', lagging: false });
  }
  return { schema_version: 1, dataset: 'intraday', name: `intraday-${tf}`, timeframe: tf, timezone: 'Asia/Jakarta', utc_offset_seconds: 25200,
    bars_per_year: 252 * perSession, window_bars: window, columns: ['t', 'ts', 'o', 'h', 'l', 'c', 'v'], ...cols, tickers: list,
    sessions: { incomplete: [], before_depth: [] } };
}

async function builder(raw: Uint8Array, sha: string): Promise<void> {
  const { decodeColumnar } = await import('../../../apps/edge-bff/backtest/src/core/datafile.ts');
  const { buildFrame } = await import('../../../apps/screener-worker/src/intraday.ts');
  let peak = 0;
  const sample = setInterval(() => { peak = Math.max(peak, process.memoryUsage().heapUsed) }, 5);
  const before = heap();
  let t0 = performance.now();
  let doc: Record<string, unknown> | null = await decodeColumnar(raw, 'intraday', 150_000_000) as Record<string, unknown>;
  const decodeMs = performance.now() - t0;
  peak = Math.max(peak, process.memoryUsage().heapUsed);
  const afterDecode = { ...process.memoryUsage() };
  const known = new Set((doc.tickers as { t: string }[]).map(e => e.t));
  t0 = performance.now();
  const desc = buildFrame(doc as never, sha, '2026-12-04', known);
  const buildMs = performance.now() - t0;
  peak = Math.max(peak, process.memoryUsage().heapUsed);
  doc = null;
  clearInterval(sample);
  await new Promise(r => setTimeout(r, 50));    // let the decode's promise chain settle before the heap is read
  const after = heap();
  parentPort!.postMessage({ step: 'builder', before, heap_after_decode_mb: MB(afterDecode.heapUsed), heap_peak_mb: MB(peak),
    after_drop: after, decode_ms: Math.round(decodeMs), build_ms: Math.round(buildMs), stats: desc.stats, keys: desc.dates.length, desc });
}

async function compute(desc: never): Promise<void> {
  await import('@edge-lab');
  const { FrameView } = await import('../../../apps/screener-worker/src/intraday.ts');
  const { SeriesCache, resolveIndicator, series, tailLength } = await import('../../../apps/edge-bff/screener/src/core/metrics.ts');
  const before = heap();
  const view = new FrameView(desc, new SeriesCache(89_478_485), 'engine')   // one thread's LRU share at K = 2 (README);
  const refs = [
    { indicator: 'I13', params: { length: 14 }, output: 'rsi' },
    { indicator: 'I01', params: { length: 20 }, output: 'sma' },
    { indicator: 'I02', params: { length: 200 }, output: 'ema' },
    { indicator: 'I06', params: {}, output: 'macd' },
  ].map(r => resolveIndicator({ kind: 'indicator', ...r } as never, 'm', { capBudgetMs: 1e9 }));
  const ctx = { versions: view.dv, tailLength: tailLength(130), cache: view.cache };
  const held = [];
  const t0 = performance.now();
  let peak = 0;
  for (const t of (desc as { tickers: string[] }).tickers) {
    const v = view.view(t)!;
    for (const r of refs) series(ctx as never, v as never, r);
    v.release();
    held.push(v);
    peak = Math.max(peak, process.memoryUsage().heapUsed);
  }
  const ms = performance.now() - t0;
  const after = heap();
  const views = held.length;
  held.length = 0;                                  // the request ends: its views go, the frame's dates and cache stay
  const afterRequest = heap();
  // a second request of the same series: every tail from the cache (the thread's steady state)
  const t1 = performance.now();
  for (const t of (desc as { tickers: string[] }).tickers) { const v = view.view(t)!; for (const r of refs) series(ctx as never, v as never, r) }
  const cachedMs = performance.now() - t1;
  parentPort!.postMessage({ step: 'compute', before, after, after_request: afterRequest, heap_peak_mb: MB(peak), ms: Math.round(ms),
    cached_ms: Math.round(cachedMs), views,
    series_cache: { lru_mb: MB(view.cache.bytes.lru), total_mb: MB(view.cache.bytes.total) } });
}

if (!isMainThread) {
  const w = workerData as { kind: string; raw?: Uint8Array; sha?: string; desc?: never };
  (w.kind === 'builder' ? builder(w.raw!, w.sha!) : compute(w.desc!)).catch(e => { parentPort!.postMessage({ step: 'error', error: String(e?.stack ?? e) }) });
} else {
  const [tf = '15m', tickersArg = '845', windowArg = '1500'] = process.argv.slice(2);
  const t0 = performance.now();
  const doc = synthDoc(tf, Number(tickersArg), Number(windowArg));
  const json = Buffer.from(JSON.stringify(doc));
  const gz = gzipSync(json, { level: 6 });
  const rows = (doc.t as unknown[]).length;
  console.log(JSON.stringify({ step: 'file', timeframe: tf, tickers: Number(tickersArg) + 1, window_bars: Number(windowArg), rows,
    inflated_bytes: json.length, gzip_bytes: gz.length, synth_ms: Math.round(performance.now() - t0) }));
  const run = (data: Record<string, unknown>) => new Promise<Record<string, any>>((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: data, resourceLimits: { maxOldGenerationSizeMb: HEAP_MB } });
    w.once('message', m => { resolve(m); void w.terminate() });
    w.once('error', reject);
  });
  const mainBefore = heap();
  const b = await run({ kind: 'builder', raw: new Uint8Array(gz), sha: 's'.repeat(64) });
  if (b.step === 'error') { console.log(JSON.stringify(b)); process.exit(1) }
  const { desc, ...bOut } = b;
  console.log(JSON.stringify(bOut));
  const c = await run({ kind: 'compute', desc });
  console.log(JSON.stringify(c));
  const mainAfter = heap();
  console.log(JSON.stringify({ step: 'main', before: mainBefore, after_frame_held: mainAfter, shared_frame_mb: MB(b.stats.bytes) }));
}
