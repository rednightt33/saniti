/* EXEC-CORP-ACTION F5: the data path (src/api.ts): the index, then the one file by its sha256 (asked again with a fresh
   index when it was replaced), the gateway paths with the session cookie, and refusals in plain words with their codes. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE, CorpError, FILE, live, readEvents } from '../src/api.ts';
import type { CorpApi, CorpIndex } from '../src/types.ts';
// @ts-ignore: a plain module of the tests
import { makeDoc, makeIndex } from './fixture/make.mjs';

const doc = makeDoc({ today: '2026-11-30', filler: 10 }), index: CorpIndex = makeIndex(doc);
function fakeApi(o: { idx?: CorpIndex; first?: number } = {}) {
  const calls: string[] = [];
  let first = o.first ?? 0;
  const api: CorpApi = {
    index: async () => { calls.push('index'); return o.idx ?? index },
    file: async <T>(name: string, sha: string) => {
      calls.push(name);
      expect(sha).toBe((o.idx ?? index).files[name].sha256);
      if (first) { const s = first; first = 0; throw new CorpError('CORP_ACTIONS_FILE_REPLACED', 'replaced', s) }
      return doc as T;
    },
  };
  return { api, calls };
}

describe('the file and the index', () => {
  it('names the publisher\'s file and the family\'s routes', () => {
    expect(FILE).toBe('corp_actions-events');
    expect(BASE).toBe('/api/v1/corp_actions');
    expect(Object.keys(index.files)).toEqual([FILE]);
    expect(FILE).toMatch(/^[a-z0-9][a-z0-9_-]{0,31}$/);                       // terminal-api's name rule
  });
  it('the made-up document has exactly the publisher\'s columns, aligned', () => {
    expect(doc.columns).toEqual(['t', 'type', 'ins', 'd', 'role', 'cum', 'ex', 'rec', 'pay', 'st', 'en', 'amt', 'cur', 'ro', 'rn', 'ef', 'ee',
      'pct', 'sh', 'time', 'venue', 'new', 'day_d', 'day_c', 'day_v', 'day_s', 'last_d', 'last_c', 'last_v', 'last_s', 'bonus']);
    for (const c of doc.columns) expect(doc[c], c).toHaveLength(doc.t.length);
    // + closes and loaded_round (ca-check1 I-4, B-1; the publisher writes them from this check on)
    expect(Object.keys(doc).filter(k => !doc.columns.includes(k)).sort()).toEqual(['closes', 'columns', 'events_loaded', 'loaded_round', 'means', 'outside', 'prices_through', 'round', 'schema', 'statuses', 'stocks', 'types']);
  });
  it('reads the index, then the file by its sha256', async () => {
    const { api, calls } = fakeApi(), got = await readEvents(api);
    expect(calls).toEqual(['index', FILE]);
    expect(got.doc).toBe(doc);
  });
  it('a file replaced (409) or gone (404) between the two reads is read once more with a fresh index', async () => {
    for (const status of [409, 404]) {
      const { api, calls } = fakeApi({ first: status });
      await readEvents(api);
      expect(calls).toEqual(['index', FILE, 'index', FILE]);
    }
  });
  it('a file not published is refused with what to do', async () => {
    const { api } = fakeApi({ idx: { finished_at: null, files: {} } });
    await expect(readEvents(api)).rejects.toMatchObject({ code: 'CORP_ACTIONS_FILE_NOT_PUBLISHED', status: 404 });
    await expect(readEvents(api)).rejects.toThrow(/next publisher run/);
  });
});

describe('the gateway paths and their refusals', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('asks /api/v1/corp_actions with the session cookie', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (u: string, o: any) => { urls.push(u); expect(o.credentials).toBe('same-origin'); return new Response(JSON.stringify({ files: {} }), { status: 200 }) });
    await live.index(); await live.file(FILE, 'ab'.repeat(32));
    expect(urls).toEqual(['/api/v1/corp_actions/index', `/api/v1/corp_actions/file/corp_actions-events?sha=${'ab'.repeat(32)}`]);
  });
  it('a signed-out session, the network and an unknown refusal read as plain words, CORP_ACTIONS_ by default', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 401 }));
    await expect(live.index()).rejects.toMatchObject({ code: 'SIGNED_OUT' });
    vi.stubGlobal('fetch', async () => { throw new TypeError('network') });
    await expect(live.index()).rejects.toMatchObject({ code: 'OFFLINE' });
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: { code: 'CORP_ACTIONS_UNAVAILABLE', message: 'Try later.' } }), { status: 503 }));
    await expect(live.index()).rejects.toMatchObject({ code: 'CORP_ACTIONS_UNAVAILABLE', message: 'Try later.' });
    vi.stubGlobal('fetch', async () => new Response('not json', { status: 502 }));
    await expect(live.index()).rejects.toMatchObject({ code: 'CORP_ACTIONS_UNAVAILABLE', status: 502 });
  });
  it('the logos are the Terminal\'s reference and images on this origin; none read is no logo', async () => {
    expect(live.logoSrc!('AAAA', 'v1')).toBe('/api/terminal/v1/logo/AAAA?v=v1');
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 403 }));
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    await expect(live.logos!()).resolves.toEqual({});
  });
});
