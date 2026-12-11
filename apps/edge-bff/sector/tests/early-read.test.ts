/* ERRORS M651 (UD196 A): shared/early-read.ts, used by Sector Analysis, the Market Overview and the Radar to read their
   newest dated file together with meta */
import { describe, expect, it } from 'vitest';
import { earlyRead, newestListed } from '../../shared/early-read.ts';

describe('the newest dated file of an index', () => {
  it('takes the newest date of the prefix only, and null when none is listed', () => {
    const files = { 'overview-meta': {}, 'overview-day-2026-12-09': {}, 'overview-day-2026-12-10': {}, 'overview-day-x': {}, 'radar-board-2027-01-01': {} };
    expect(newestListed(files, 'overview-day-')).toBe('2026-12-10');
    expect(newestListed(files, 'sector-day-')).toBeNull();
    expect(newestListed(undefined, 'overview-day-')).toBeNull();
  });
});

describe('a read started early', () => {
  it('gives the started read for its date and reads another date anew', async () => {
    const asked: string[] = [], e = earlyRead('2026-12-10', async d => { asked.push(d); return d });
    expect(asked).toEqual(['2026-12-10']);                    // started at once, before anything is taken
    expect(await e.take('2026-12-10')).toBe('2026-12-10');
    expect(await e.take('2026-12-09')).toBe('2026-12-09');
    expect(asked).toEqual(['2026-12-10', '2026-12-09']);
  });
  it('a guess not taken drops its failure; a guess taken reports it', async () => {
    const fail = () => earlyRead('2026-12-10', async () => { throw new Error('gone') });
    // the Node process of the test run, read through globalThis (the page's tsconfig has no Node types: ERRORS M652)
    const proc = (globalThis as any).process;
    let unhandled = 0; const on = () => { unhandled++ }; proc.on('unhandledRejection', on);
    const a = fail(); await new Promise(r => setTimeout(r, 0));
    await expect(fail().take('2026-12-10')).rejects.toThrow('gone');
    proc.off('unhandledRejection', on); expect(unhandled).toBe(0); void a;
  });
  it('no guess: every take reads', async () => {
    const asked: string[] = [], e = earlyRead<string>(null, async d => { asked.push(d); return d });
    expect(asked).toEqual([]); expect(await e.take('2026-12-01')).toBe('2026-12-01');
  });
});
