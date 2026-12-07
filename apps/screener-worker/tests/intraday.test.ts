/* EXEC-MULTI-TIMEFRAME F3: the Screener's intraday frame (src/intraday.ts) from a publisher-shaped `intraday-{tf}` file
   (publisher.py intraday_xsection_doc): the bars the backtest core reads (datafile.ts intradaySeries), cut at the
   daily publication's session, in shared buffers; windowStart where the window cut older bars (UD151 A). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DataError, intradaySeries } from '../../edge-bff/backtest/src/core/datafile.ts';
import { SeriesCache } from '../../edge-bff/screener/src/core/metrics.ts';
import { buildFrame, frameFile, FrameView } from '../src/intraday.ts';

const cache = () => new SeriesCache(1 << 20);

const OFFSET = 7 * 3600;   // WIB
/** The bar open times (seconds, UTC) of `per` bars of `minutes` each from 09:00 WIB on each session. */
function times(sessions: string[], per: number, minutes: number): number[] {
  const out: number[] = [];
  for (const s of sessions) {
    const [y, m, d] = s.split('-').map(Number);
    for (let i = 0; i < per; i++) out.push(Date.UTC(y, m - 1, d, 9, i * minutes) / 1000 - OFFSET);
  }
  return out;
}
const SESSIONS = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
interface Spec { t: string; sessions?: string[]; per?: number; v?: (i: number) => number | null; bad?: number[] }
/** An `intraday-15m`-shaped document; prices follow the row number so every value is checkable. */
function xsection(specs: Spec[], windowBars = 1500, tf = '15m'): Record<string, unknown> {
  const cols: Record<string, unknown[]> = { t: [], ts: [], o: [], h: [], l: [], c: [], v: [] };
  const tickers: Record<string, unknown>[] = [];
  for (const sp of [...specs].sort((a, b) => a.t < b.t ? -1 : 1)) {
    const ts = times(sp.sessions ?? SESSIONS, sp.per ?? 4, 15);
    ts.forEach((x, i) => {
      const p = 100 + i, bad = sp.bad?.includes(i);
      cols.t.push(sp.t); cols.ts.push(x);
      cols.o.push(p); cols.h.push(p + 2); cols.l.push(p - 1); cols.c.push(bad ? null : p + 1);
      cols.v.push(sp.v ? sp.v(i) : 1000 + i);
    });
    tickers.push({ t: sp.t, first: ts[0], last: ts[ts.length - 1], rows: ts.length });
  }
  return { schema_version: 1, dataset: 'intraday', name: frameFile(tf), timeframe: tf, timezone: 'Asia/Jakarta',
    utc_offset_seconds: OFFSET, bars_per_year: 4791.2, window_bars: windowBars, columns: ['t', 'ts', 'o', 'h', 'l', 'c', 'v'],
    ...cols, tickers, sessions: { incomplete: ['2026-12-02', '2026-12-09'], before_depth: [] } };
}
const KNOWN = new Set(['AAAA', 'BBBB', 'CCCC', 'EMPT']);
const code = (fn: () => unknown, c: string) => assert.throws(fn, (e: unknown) => e instanceof DataError && e.code === c);

test('a frame holds the known stocks and IHSG with the backtest core\'s bars, keyed on the exchange clock', () => {
  const doc = xsection([{ t: 'AAAA' }, { t: 'BBBB', sessions: SESSIONS.slice(1) }, { t: 'IHSG' }, { t: 'ZZZZ' }]);
  const f = buildFrame(doc as never, 's'.repeat(64), '2026-12-04', KNOWN);
  assert.deepEqual(f.tickers, ['AAAA', 'BBBB', 'IHSG']);           // ZZZZ is not in the daily snapshot
  assert.equal(f.index, 2);
  assert.equal(f.timeframe, '15m'); assert.equal(f.bars_per_year, 4791.2); assert.equal(f.window_bars, 1500);
  assert.equal(f.fid, `${'s'.repeat(64)}:2026-12-04`);
  assert.ok(f.O.buffer instanceof SharedArrayBuffer && f.T.buffer instanceof SharedArrayBuffer && f.offsets.buffer instanceof SharedArrayBuffer);
  assert.deepEqual([...f.dates], [...f.dates].sort());               // ascending, unique
  assert.equal(new Set(f.dates).size, f.dates.length);
  assert.equal(f.dates[0], '2026-12-01T09:00');
  const view = new FrameView(f, cache(), 'e');
  for (const t of ['AAAA', 'BBBB']) {
    const from = (doc.t as string[]).indexOf(t), n = (doc.tickers as { t: string; rows: number }[]).find(e => e.t === t)!.rows;
    const cut = (c: string) => (doc[c] as unknown[]).slice(from, from + n);
    const want = intradaySeries(t, '15m', [{ columns: ['t', 'o', 'h', 'l', 'c', 'v'], t: cut('ts'), o: cut('o'), h: cut('h'), l: cut('l'), c: cut('c'), v: cut('v') }], OFFSET);
    const got = view.view(t)!;
    assert.deepEqual([...got.dates], want.dates);
    for (const k of ['O', 'H', 'L', 'C', 'V'] as const) assert.deepEqual([...got.bars[k]], [...want.bars[k]], `${t} ${k}`);
    assert.equal(got.calc.bars, got.bars);
  }
  assert.equal(view.view('ZZZZ'), undefined); assert.equal(view.has('IHSG'), true);
  assert.equal(view.index!.dates.length, 16);
  assert.deepEqual(view.dv, { price_data: 's'.repeat(64), screener_engine: 'e' });
  assert.equal(view.avgBars, (16 + 12 + 16) / 3);
  assert.deepEqual(f.sessions, { incomplete: ['2026-12-02'], before_depth: [] });   // a session after `through` is not shown
  assert.equal(f.stats.bytes, f.stats.bars * 44 + 4 * 4 + 3);
});

test('bars of a session after the daily publication are left out (counted), not read', () => {
  const doc = xsection([{ t: 'AAAA' }, { t: 'CCCC', sessions: ['2026-12-04'] }, { t: 'IHSG' }]);
  const f = buildFrame(doc as never, 'x', '2026-12-03', KNOWN);
  assert.deepEqual(f.tickers, ['AAAA', 'IHSG']);                     // CCCC only traded after the cut
  assert.equal(f.stats.after, 4 + 4 + 4);
  assert.ok(f.dates.every(d => d.slice(0, 10) <= '2026-12-03'));
  const v = new FrameView(f, cache(), 'e').view('AAAA')!;
  assert.equal(v.dates.at(-1), '2026-12-03T09:45'); assert.equal(v.bars.C.length, 12);
});

test('UD151 A: windowStart is the first key only where the window cut older bars', () => {
  const doc = xsection([{ t: 'AAAA' }, { t: 'BBBB', sessions: SESSIONS.slice(2) }, { t: 'IHSG' }], 16);
  const f = buildFrame(doc as never, 'x', '2026-12-04', KNOWN);
  const view = new FrameView(f, cache(), 'e');
  assert.equal(view.windowStart('AAAA'), '2026-12-01T09:00');        // 16 rows = window_bars: older bars were cut
  assert.equal(view.windowStart('BBBB'), undefined);                 // 8 rows: its whole history
  assert.equal(view.windowStart('NOPE'), undefined);
});

test('a row without four prices is dropped by the core\'s rule; a ticker with none has no bar; the mask follows the bars', () => {
  const doc = xsection([{ t: 'AAAA', bad: [3, 7] }, { t: 'EMPT', bad: Array.from({ length: 16 }, (_, i) => i) },
    { t: 'BBBB', v: () => null }, { t: 'IHSG' }]);
  const f = buildFrame(doc as never, 'x', '2026-12-04', KNOWN);
  assert.deepEqual(f.tickers, ['AAAA', 'BBBB', 'IHSG']);
  assert.equal(f.stats.dropped, 2 + 16);
  const view = new FrameView(f, cache(), 'e');
  assert.equal(view.view('AAAA')!.dates.length, 14);
  assert.equal(view.view('BBBB')!.missing(['C', 'V'], 15), 'V');      // no volume at all: the mask, as the daily snapshot's
  assert.equal(view.view('AAAA')!.missing(['C', 'V'], 13), null);
  assert.deepEqual([...view.view('BBBB')!.bars.V], new Array(16).fill(null));
});

test('a file the publisher cannot have written is DATA_INTEGRITY', () => {
  const ok = () => xsection([{ t: 'AAAA' }, { t: 'IHSG' }]);
  const build = (d: Record<string, unknown>) => buildFrame(d as never, 'x', '2026-12-04', KNOWN);
  code(() => build({ ...ok(), dataset: 'price' }), 'DATA_INTEGRITY');
  code(() => build({ ...ok(), timeframe: '1d' }), 'DATA_INTEGRITY');
  code(() => build({ ...ok(), window_bars: 0 }), 'DATA_INTEGRITY');
  code(() => build({ ...ok(), utc_offset_seconds: 'x' }), 'DATA_INTEGRITY');
  const short = ok(); (short.tickers as { rows: number }[])[0].rows = 15;
  code(() => build(short), 'DATA_INTEGRITY');                         // the list counts 31 rows, the file has 32
  const swapped = ok(); (swapped.tickers as { rows: number }[])[0].rows = 15; (swapped.tickers as { rows: number }[])[1].rows = 17;
  code(() => build(swapped), 'DATA_INTEGRITY');                       // AAAA's 16th row belongs to IHSG
  const twice = ok(); (twice.ts as number[])[1] = (twice.ts as number[])[0];
  code(() => build(twice), 'DATA_INTEGRITY');                         // a bar twice (the core's rule)
  const noCol = ok(); delete noCol.ts; (noCol.columns as string[]).splice(1, 1);
  code(() => build(noCol), 'DATA_INTEGRITY');
});

test('the frame crosses to a compute thread without copying its bars', () => {
  const f = buildFrame(xsection([{ t: 'AAAA' }, { t: 'IHSG' }]) as never, 'x', '2026-12-04', KNOWN);
  const c = structuredClone(f);
  c.C[0] = 999;
  assert.equal(f.C[0], 999);                                          // one buffer, read by every thread
});
