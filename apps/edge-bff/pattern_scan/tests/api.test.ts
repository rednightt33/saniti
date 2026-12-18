/* EXEC-CHART-PATTERNS F3: the scan's life (src/api.ts runScan, verification/pattern_scan/CONTRACT.md section 3): a POST, then
   the key polled while the worker answers 202 with its progress; a key the worker no longer knows (404 after a restart) is
   posted again once; a newer screen stops the older one's polling. */
import { describe, expect, it } from 'vitest';
import { WARM_WAIT_MS } from '../../shared/warming.ts';
import { cachedBars, PatternScanError, runScan, warmRead } from '../src/api.ts';
import type { PatternScanApi, Result, ScanAnswer } from '../src/types.ts';

const result: Result = { profile: 'strict', engine: 'cp-0.1.0', published_at: 'x', timeframes: {}, patterns: [] };
function fake(answers: (ScanAnswer | Error)[]) {
  const asked: string[] = [];
  const next = () => { const a = answers.shift(); if (!a) throw new Error('no more answers'); if (a instanceof Error) throw a; return a };
  const api: PatternScanApi = {
    scan: async (tfs, p) => { asked.push(`scan ${tfs.join(',')} ${p}`); return next() },
    poll: async k => { asked.push(`poll ${k}`); return next() },
    stored: async (tfs, p) => { asked.push(`stored ${tfs.join(',')} ${p}`); return null },
    bars: async () => { asked.push('bars'); throw new PatternScanError('X', 'no', 503) },
    logos: async () => ({}), logoSrc: () => '', nav: () => {},
  };
  return { api, asked };
}

describe('runScan', () => {
  it('a cached screen answers at once', async () => {
    const { api, asked } = fake([{ state: 'done', key: 'a', result }]);
    expect(await runScan(api, ['1D'], 'strict', () => {}, () => false, 0)).toBe(result);
    expect(asked).toEqual(['scan 1D strict']);
  });
  it('polls while running and reports the progress', async () => {
    const seen: number[] = [];
    const { api, asked } = fake([{ state: 'running', key: 'k', progress: 0.1 }, { state: 'running', key: 'k', progress: 0.6 }, { state: 'done', key: 'k', result }]);
    expect(await runScan(api, ['4h', '1D'], 'loose', p => seen.push(p), () => false, 0)).toBe(result);
    expect(asked).toEqual(['scan 4h,1D loose', 'poll k', 'poll k']); expect(seen).toEqual([0.1, 0.6, 1]);
  });
  it('a key lost by the worker is posted again once', async () => {
    const { api, asked } = fake([{ state: 'running', key: 'k', progress: 0.1 }, new PatternScanError('NOT_FOUND', 'gone', 404), { state: 'done', key: 'k2', result }]);
    expect(await runScan(api, ['1D'], 'strict', () => {}, () => false, 0)).toBe(result);
    expect(asked).toEqual(['scan 1D strict', 'poll k', 'scan 1D strict']);
  });
  it('a refusal reaches the page with its message', async () => {
    const { api } = fake([new PatternScanError('TIMEFRAME_UNAVAILABLE', '1h bars are not in the latest publication.', 400, 'timeframes')]);
    await expect(runScan(api, ['1h'], 'strict', () => {}, () => false, 0)).rejects.toThrow('1h bars are not in the latest publication.');
  });
  it('a newer screen stops the older one\'s polling', async () => {
    const { api, asked } = fake([{ state: 'running', key: 'k', progress: 0.1 }]);
    expect(await runScan(api, ['1D'], 'strict', () => {}, () => true, 0)).toBeNull();
    expect(asked).toEqual(['scan 1D strict']);
  });
  it('a stock\'s bars are read once; a failed read is asked again', async () => {
    const { api, asked } = fake([]);
    const get = cachedBars(api);
    await expect(get('BETQ', '1D')).rejects.toThrow(); await expect(get('BETQ', '1D')).rejects.toThrow();
    expect(asked).toEqual(['bars', 'bars']);
  });
  it('the stored results: GET /stored with the timeframes and profile; none stored is null, a refusal reaches the page', async () => {
    const { live } = await import('../src/api.ts');
    const seen: string[] = [];
    const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    const answers = [reply(200, { state: 'done', key: 'k', result }), reply(200, { state: 'none', key: null, stored: {} }),
      reply(422, { error: { code: 'INVALID_INPUT', field: 'profile', message: 'profile is strict or loose.' } })];
    const was = globalThis.fetch;
    globalThis.fetch = (async (url: string) => { seen.push(String(url)); return answers.shift() as Response }) as typeof fetch;
    try {
      expect(await live.stored(['4h', '1D'], 'strict')).toEqual(result);
      expect(seen).toEqual(['/api/pattern-scan/v1/stored?timeframes=4h%2C1D&profile=strict']);
      expect(await live.stored(['1D'], 'loose')).toBeNull();
      await expect(live.stored(['1D'], 'strict')).rejects.toThrow('profile is strict or loose.');
    } finally { globalThis.fetch = was }
  });
});

/* The user 2026-12-18 ("Pattern Scan saja"): the worker sleeps when idle and the page's first request wakes it; a read
   that reaches it while it starts (503 SCREENER_NOT_READY with Retry-After) stays loading and is asked again
   (shared/warming.ts, UD203's rule), so the chart drawn when the page opens appears once the worker is up. */
describe('a worker that is starting', () => {
  const starting = (s = 3) => new PatternScanError('SCREENER_NOT_READY', 'The screener is starting.', 503, undefined, s);
  const bars = { ticker: 'BETQ', tf: '1D', t: [], o: [], h: [], l: [], c: [], v: [] } as never;
  it('a starting worker is asked again after its Retry-After, then its answer is the read\'s', async () => {
    const waits: number[] = [];
    let n = 0;
    const read = async () => { n++; if (n <= 2) throw starting(3); return 'ok' };
    expect(await warmRead(read, async ms => { waits.push(ms) })).toBe('ok');
    expect(waits).toEqual([3000, 3000]);
  });
  it('any other refusal reaches the page at once, and the waits stop at WARM_WAIT_MS', async () => {
    const waits: number[] = [];
    await expect(warmRead(async () => { throw new PatternScanError('TIMEFRAME_UNAVAILABLE', 'no 1h', 400) }, async ms => { waits.push(ms) }))
      .rejects.toThrow('no 1h');
    expect(waits).toEqual([]);
    await expect(warmRead(async () => { throw starting(30) }, async ms => { waits.push(ms) })).rejects.toThrow('starting');
    expect(waits.reduce((a, b) => a + b, 0)).toBe(WARM_WAIT_MS);
  });
  it('the chart\'s bars wait for the worker; one read per stock still', async () => {
    let n = 0;
    const { api } = fake([]);
    api.bars = async () => { n++; if (n === 1) throw starting(1); return bars };
    const get = cachedBars(api, async () => {});
    expect(await get('BETQ', '1D')).toBe(bars);
    expect(await get('BETQ', '1D')).toBe(bars);
    expect(n).toBe(2);
  });
  it('the data path keeps the code and the wait of a starting worker', async () => {
    const { live } = await import('../src/api.ts');
    const was = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ error: { code: 'SCREENER_NOT_READY', message: 'The screener is starting.' } }),
      { status: 503, headers: { 'content-type': 'application/json', 'Retry-After': '4' } })) as typeof fetch;
    try {
      const e = await live.bars('BETQ', '1D').catch(x => x);
      expect(e).toBeInstanceOf(PatternScanError); expect(e.code).toBe('SCREENER_NOT_READY'); expect(e.retryAfter).toBe(4);
    } finally { globalThis.fetch = was }
  });
});
