/* EXEC-CHART-PATTERNS F3: the scan's life (src/api.ts runScan, verification/pattern_scan/CONTRACT.md section 3): a POST, then
   the key polled while the worker answers 202 with its progress; a key the worker no longer knows (404 after a restart) is
   posted again once; a newer screen stops the older one's polling. */
import { describe, expect, it } from 'vitest';
import { cachedBars, PatternScanError, runScan } from '../src/api.ts';
import type { PatternScanApi, Result, ScanAnswer } from '../src/types.ts';

const result: Result = { profile: 'strict', engine: 'cp-0.1.0', published_at: 'x', timeframes: {}, patterns: [] };
function fake(answers: (ScanAnswer | Error)[]) {
  const asked: string[] = [];
  const next = () => { const a = answers.shift(); if (!a) throw new Error('no more answers'); if (a instanceof Error) throw a; return a };
  const api: PatternScanApi = {
    scan: async (tfs, p) => { asked.push(`scan ${tfs.join(',')} ${p}`); return next() },
    poll: async k => { asked.push(`poll ${k}`); return next() },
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
});
