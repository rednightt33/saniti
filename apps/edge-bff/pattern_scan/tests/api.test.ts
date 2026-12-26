/* EXEC-CHART-PATTERNS F3: the scan's life (src/api.ts runScan, verification/pattern_scan/CONTRACT.md section 3): a POST, then
   the key polled while the worker answers 202 with its progress; a key the worker no longer knows (404 after a restart) is
   posted again once; a newer screen stops the older one's polling. */
import { describe, expect, it } from 'vitest';
import { WARM_WAIT_MS } from '../../shared/warming.ts';
import { cachedBars, PatternScanError, POLL_AGAIN, runScan, runServedScan, unservedOf, warmRead } from '../src/api.ts';
import { historyBars } from '../src/model.ts';
import type { PatternScanApi, Result, ScanAnswer, Tf } from '../src/types.ts';

const result: Result = { profile: 'strict', engine: 'cp-0.1.0', published_at: 'x', timeframes: {}, patterns: [] };
function fake(answers: (ScanAnswer | Error)[]) {
  const asked: string[] = [];
  const next = () => { const a = answers.shift(); if (!a) throw new Error('no more answers'); if (a instanceof Error) throw a; return a };
  const api: PatternScanApi = {
    scan: async (tfs, p) => { asked.push(`scan ${tfs.join(',')} ${p}`); return next() },
    poll: async k => { asked.push(`poll ${k}`); return next() },
    stored: async (tfs, p) => { asked.push(`stored ${tfs.join(',')} ${p}`); return null },
    bars: async () => { asked.push('bars'); throw new PatternScanError('X', 'no', 503) },
    candles: async () => ({ candles: {} }),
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
  it('a poll the server could not answer is asked again, and given up after POLL_AGAIN in a row (ERRORS M1430)', async () => {
    const down = () => new PatternScanError('PATTERN_SCAN_UNAVAILABLE', 'down', 503), run = { state: 'running' as const, key: 'k', progress: 0.1 };
    const a = fake([run, down(), down(), run, down(), { state: 'done', key: 'k', result }]); expect(await runScan(a.api, ['1D'], 'strict', () => {}, () => false, 0)).toEqual(result);
    const b = fake([run, ...Array.from({ length: POLL_AGAIN + 1 }, down), { state: 'done', key: 'k', result }]); await expect(runScan(b.api, ['1D'], 'strict', () => {}, () => false, 0)).rejects.toThrow('down');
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
  it('the stored results: GET /stored with the timeframes and profile; the ones a Screen would bring up to date (PS-R12); none stored is null, a refusal reaches the page', async () => {
    const { live } = await import('../src/api.ts');
    const seen: string[] = [];
    const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    const facts = { as_of: '2026-12-14', stocks: 900, scanned: 900, skipped: [] };
    // 4h of the newest data, 1D older (fresh false), 1h not known (fresh null: terminal-api not read), 15m none stored
    const some: Result = { ...result, timeframes: { '4h': facts, '1D': facts, '1h': facts } };
    const answers = [reply(200, { state: 'done', key: 'k', result, stored: {} }),
      reply(200, { state: 'done', key: 'k', result: some, stored: { '4h': { fresh: true }, '1D': { fresh: false }, '1h': { fresh: null } } }),
      reply(200, { state: 'none', key: null, stored: {} }),
      reply(422, { error: { code: 'INVALID_INPUT', field: 'profile', message: 'profile is strict or loose.' } })];
    const was = globalThis.fetch;
    globalThis.fetch = (async (url: string) => { seen.push(String(url)); return answers.shift() as Response }) as typeof fetch;
    try {
      expect(await live.stored(['4h', '1D'], 'strict')).toEqual({ result, stale: ['4h', '1D'] });
      expect(seen).toEqual(['/api/pattern-scan/v1/stored?timeframes=4h%2C1D&profile=strict']);
      expect(await live.stored(['15m', '1h', '4h', '1D'], 'strict')).toEqual({ result: some, stale: ['15m', '1D'] });
      expect(await live.stored(['1D'], 'loose')).toBeNull();
      await expect(live.stored(['1D'], 'strict')).rejects.toThrow('profile is strict or loose.');
    } finally { globalThis.fetch = was }
  });
});

/* The user 2026-12-18 ("Pattern Scan saja"): the worker sleeps when idle; opening the page does not wake it (PS-R12: only
   the Screen button or Alt+S does), and a read that reaches it while it starts (503 SCREENER_NOT_READY with Retry-After)
   stays loading and is asked again (shared/warming.ts, UD203's rule). */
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
  it('the data path keeps the code and the wait of a starting service', async () => {
    const { live } = await import('../src/api.ts');
    const was = globalThis.fetch;
    globalThis.fetch = (async (url: string) => String(url).includes('/auth/session') ? json(200, SESSION)
      : new Response(JSON.stringify({ error: { code: 'WARMING', message: 'The data is loading.' } }), { status: 503, headers: { 'content-type': 'application/json', 'Retry-After': '4' } })) as typeof fetch;
    try {
      const e = await live.bars('BETQ', '1D').catch(x => x);
      expect(e).toBeInstanceOf(PatternScanError); expect(e.code).toBe('WARMING'); expect(e.retryAfter).toBe(4);
    } finally { globalThis.fetch = was }
  });
});

/* CP70 B (the user 2026-12-18: "B"): the chart's candles from the stock's published files through terminal-api's /bundle,
   the Terminal's path (its reading: shared/price-rows.ts), never the worker's /bars */
const SESSION = { authenticated: true, login: 'look', owner_key: 'u_look', csrf_token: 'csrf-look', access: { capabilities: ['*'] } };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
/** the publisher's encoding: gzip JSON */
const gz = async (doc: unknown) => new Uint8Array(await new Response(new Blob([JSON.stringify(doc)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
describe('the candles from the published files (CP70 B)', () => {
  const daily = { columns: ['d', 'o', 'h', 'l', 'c', 'v'], d: ['2026-12-11', '2026-12-10', '2026-12-14'], o: [2, 1, 3], h: [2.5, 1.5, 3.5], l: [1.5, 0.5, 2.5], c: [2.2, 1.2, 3.2], v: [10, 20, 30] };
  // 15m bars: their open in UTC seconds, the exchange 7 hours east (09:00 WIB = 02:00 UTC)
  const t0 = Date.UTC(2026, 11, 14, 2, 0) / 1000;
  const fifteen = { columns: ['t', 'o', 'h', 'l', 'c', 'v'], t: [t0, t0 + 900], o: [5, 6], h: [6, 7], l: [4, 5], c: [5.5, 6.5], v: [1, 2] };
  async function withFetch<T>(bundle: (body: any) => Response, run: (asked: any[]) => Promise<T>): Promise<T> {
    const asked: any[] = [], was = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      if (String(url).includes('/auth/session')) return json(200, SESSION);
      const body = JSON.parse(String(init?.body || '{}')); asked.push({ url: String(url), body, csrf: (init?.headers as any)?.['X-CSRF-Token'] }); return bundle(body);
    }) as typeof fetch;
    try { return await run(asked) } finally { globalThis.fetch = was }
  }
  it('1D: POST /api/terminal/v1/bundle for the price files; each file read by its content, the rows oldest first', async () => {
    const { bundleBars } = await import('../src/api.ts');
    const read = async (a: any) => { expect(a).toEqual({ url: 'https://x.t3.storageapi.dev/p.json.gz?sig', sha256: 'a'.repeat(64), bytes: 99 }); return gz(daily) };
    const b = await withFetch(() => json(200, { datasets: { price: { files: [{ url: 'https://x.t3.storageapi.dev/p.json.gz?sig', sha256: 'a'.repeat(64), bytes: 99, pack: 'price' }] } } }),
      async asked => { const r = await bundleBars('BETQ', '1D', null, read); expect(asked).toEqual([{ url: '/api/terminal/v1/bundle', body: { ticker: 'BETQ', datasets: ['price'], packs: true }, csrf: 'csrf-look' }]); return r });
    expect(b.t).toEqual(['2026-12-10', '2026-12-11', '2026-12-14']); expect(b.l).toEqual([0.5, 1.5, 2.5]); expect(b.held).toBe(3);
  });
  it('15m: the timeframe\'s intraday parts, keyed as the rows of a pattern ("YYYY-MM-DD HH:MM" WIB)', async () => {
    const { bundleBars } = await import('../src/api.ts');
    const b = await withFetch(() => json(200, { datasets: { intraday: { timeframe: '15m', utc_offset_seconds: 25200, files: [{ url: '/api/terminal/v1/cut/BETQ/intraday?sha256=x', sha256: null, bytes: null, part: 'cut' }] } } }),
      async asked => { const r = await bundleBars('BETQ', '15m', '2026-12-14', async () => gz(fifteen)); expect(asked[0].body).toEqual({ ticker: 'BETQ', datasets: [], packs: true, timeframe: '15m' }); return r });
    expect(b.t).toEqual(['2026-12-14 09:00', '2026-12-14 09:15']); expect(b.tf).toBe('15m');
  });
  it('a dataset the plan does not hold answers locked: its message, no file read', async () => {
    const { bundleBars } = await import('../src/api.ts');
    let read = 0;
    const e = await withFetch(() => json(200, { datasets: { intraday: { timeframe: '1h', locked: true, capability: 'terminal.dataset:intraday' } } }),
      () => bundleBars('BETQ', '1h', null, async () => { read++; return gz(fifteen) }).catch(x => x));
    expect(e).toBeInstanceOf(PatternScanError); expect(e.code).toBe('LOCKED');
    expect(e.message).toBe('Intraday charts is not in your plan. The 1h candles need it; choose 1D in Candles to see the pattern on daily candles.');
    expect(read).toBe(0);
  });
  it('a file that is not the announced one: the checksum message', async () => {
    const { bundleBars } = await import('../src/api.ts');
    const e = await withFetch(() => json(200, { datasets: { price: { files: [{ url: '/x', sha256: 'b'.repeat(64), bytes: 1 }] } } }),
      () => bundleBars('BETQ', '1D', null, async () => { throw new Error('reference file: not the announced bytes') }).catch(x => x));
    expect(e.code).toBe('DATA_UNAVAILABLE'); expect(e.message).toMatch(/checksum/);
  });
  it('the window: the newest year, or as far back as the first view of the pattern needs (D5), at most MOST_BARS', async () => {
    const { windowRows, CHART_BARS, MOST_BARS, barsOf } = await import('../src/api.ts');
    const rows = Array.from({ length: 9000 }, (_, i) => ({ d: `k${String(i).padStart(4, '0')}` })), at = (i: number) => `k${String(i).padStart(4, '0')}`;
    expect(windowRows(rows, '1D').length).toBe(CHART_BARS['1D']);
    expect(windowRows(rows, '1D', at(8960)).length).toBe(CHART_BARS['1D']);                    // 40 bars: 120 of history is in the year
    // 300 bars to the newest (a long cup and its breakout): three times as many before it (they were cut at three windows, 750)
    expect(windowRows(rows, '1D', at(8700))[0].d).toBe(at(8700 - 3 * 300 - 10));
    for (const [tf, len] of [['1D', 200], ['4h', 260], ['1h', 700], ['15m', 1100]] as const) {
      const w = windowRows(rows, tf, at(9000 - len)), i = w.findIndex(x => x.d === at(9000 - len));
      expect(i, tf).toBeGreaterThanOrEqual(historyBars(len - 1));                                // the first view's history, whole
    }
    expect(windowRows(rows, '15m', at(5000)).length).toBe(MOST_BARS);
    expect(windowRows(rows.slice(0, 90), '1D', at(40)).length).toBe(90);                       // a young stock: what exists
    const b = barsOf('BETQ', '4h', [{ d: '2026-12-14T09:00', o: 1, h: 2, l: 0.5, c: 1.5, v: null }], null);
    expect(b.t).toEqual(['2026-12-14 09:00']);
  });
});

/* CP76 (the user 2026-12-18: "Diubah: halaman tetap memindai timeframe yang tersedia, lalu menulis bahwa 15m sedang tidak
   ada"): a timeframe the publication does not serve (400 TIMEFRAME_UNAVAILABLE, details {timeframes, served}: edge-bff's
   app/pattern_scan.py start_scan and the worker's patterns.ts) is left out and the others are screened. */
describe('a timeframe the publication does not serve (CP76)', () => {
  const na = (missing: Tf[], served: Tf[]) => new PatternScanError('TIMEFRAME_UNAVAILABLE', `This publication does not serve the ${missing.join(', ')} bars; choose among ${served.join(', ')}.`,
    400, 'timeframes', null, { timeframes: missing, served });
  it('the screen leaves it out and screens the others; `missing` names it', async () => {
    const seen: number[] = [];
    const { api, asked } = fake([na(['15m'], ['1D', '4h', '1h']), { state: 'running', key: 'k', progress: 0.3 }, { state: 'done', key: 'k', result }]);
    expect(await runServedScan(api, ['15m', '1h', '4h', '1D'], 'strict', p => seen.push(p), () => false, 0)).toEqual({ result, missing: ['15m'] });
    expect(asked).toEqual(['scan 15m,1h,4h,1D strict', 'scan 1h,4h,1D strict', 'poll k']);
    expect(seen).toEqual([0, 0.3, 1]);
  });
  it('any timeframe, not only 15m: two left out, from the worker while its scan is polled too', async () => {
    const { api, asked } = fake([{ state: 'running', key: 'k', progress: 0.1 }, na(['1h', '4h'], ['1D', '15m']), { state: 'done', key: 'k2', result }]);
    expect(await runServedScan(api, ['15m', '1h', '4h', '1D'], 'loose', () => {}, () => false, 0)).toEqual({ result, missing: ['1h', '4h'] });
    expect(asked).toEqual(['scan 15m,1h,4h,1D loose', 'poll k', 'scan 15m,1D loose']);
  });
  it('none of the chosen served: the refusal reaches the page with its message; any other refusal at once', async () => {
    const one = fake([na(['15m'], ['1D', '4h', '1h'])]);
    await expect(runServedScan(one.api, ['15m'], 'strict', () => {}, () => false, 0)).rejects.toThrow('This publication does not serve the 15m bars; choose among 1D, 4h, 1h.');
    expect(one.asked).toEqual(['scan 15m strict']);
    const other = fake([new PatternScanError('PATTERN_SCAN_UNAVAILABLE', 'The pattern scan service did not answer.', 503)]);
    await expect(runServedScan(other.api, ['15m', '1D'], 'strict', () => {}, () => false, 0)).rejects.toThrow('did not answer');
    expect(other.asked).toEqual(['scan 15m,1D strict']);
    // a refusal without its details is not read as one timeframe less
    const bare = fake([new PatternScanError('TIMEFRAME_UNAVAILABLE', 'no 15m', 400, 'timeframes')]);
    await expect(runServedScan(bare.api, ['15m', '1D'], 'strict', () => {}, () => false, 0)).rejects.toThrow('no 15m');
  });
  it('unservedOf: the timeframes asked outside `served`, else the ones `timeframes` names; [] for another code', () => {
    expect(unservedOf(na(['15m'], ['1D', '4h', '1h']), ['15m', '1h', '1D'])).toEqual(['15m']);
    expect(unservedOf(new PatternScanError('TIMEFRAME_UNAVAILABLE', 'x', 400, 'timeframes', null, { timeframes: ['4h'] }), ['4h', '1D'])).toEqual(['4h']);
    expect(unservedOf(new PatternScanError('INVALID_INPUT', 'x', 422, 'timeframes', null, { timeframes: ['4h'] }), ['4h'])).toEqual([]);
    expect(unservedOf(new Error('x'), ['4h'])).toEqual([]);
  });
  it('the data path keeps the refusal\'s details (edge-bff\'s answer)', async () => {
    const { live } = await import('../src/api.ts');
    const was = globalThis.fetch;
    const body = { error: { code: 'TIMEFRAME_UNAVAILABLE', field: 'timeframes', message: 'This publication does not serve the 15m bars; choose among 1D, 4h, 1h.', details: { timeframes: ['15m'], served: ['1D', '4h', '1h'] } } };
    globalThis.fetch = (async (url: string) => String(url).includes('/auth/session') ? json(200, SESSION) : json(400, body)) as typeof fetch;
    try {
      const e = await live.scan(['15m', '1D'], 'strict').catch(x => x);
      expect(e).toBeInstanceOf(PatternScanError); expect(e.code).toBe('TIMEFRAME_UNAVAILABLE'); expect(e.details).toEqual({ timeframes: ['15m'], served: ['1D', '4h', '1h'] });
      expect(unservedOf(e, ['15m', '1D'])).toEqual(['15m']);
    } finally { globalThis.fetch = was }
  });
});
