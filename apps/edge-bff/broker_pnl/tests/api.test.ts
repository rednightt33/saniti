/* EXEC-BROKER-PNL P6: the page's data path (src/api.ts): same origin, the session cookie, the files by their sha256, the
   POST routes with the session's CSRF token, a file replaced between the index and its read asked once more, a plan's
   refusal shown as its own sentence, the main page's Custom capability read from the session. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { edge } from '../../shared/edge-session.ts';
import { PnlError, live, readFile } from '../src/api.ts';

const SHA = 'a'.repeat(64), SHA2 = 'b'.repeat(64);
let calls: { url: string; init: RequestInit }[] = [];
const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
function serve(answer: (url: string, init: RequestInit) => Response) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => { calls.push({ url, init }); return answer(url, init) }));
}
beforeEach(() => { calls = [] });
afterEach(() => vi.unstubAllGlobals());

describe('the data path', () => {
  it('reads the index, then the file by its sha256, same origin', async () => {
    serve(url => (url.endsWith('/index') ? json(200, { finished_at: null, files: { 'broker_pnl-meta': { sha256: SHA, bytes: 1, rows: 1, as_of: '2026-11-09' } } }) : json(200, { as_of: '2026-11-09' })));
    const r = await readFile(live, 'broker_pnl-meta');
    expect(r.doc).toEqual({ as_of: '2026-11-09' });
    expect(calls.map(c => c.url)).toEqual(['/api/v1/broker_pnl/index', `/api/v1/broker_pnl/file/broker_pnl-meta?sha=${SHA}`]);
    expect(calls.every(c => c.init.credentials === 'same-origin')).toBe(true);
  });
  it('a file replaced between the index and its read is asked once more with a fresh index', async () => {
    let n = 0;
    serve(url => {
      if (url.endsWith('/index')) return json(200, { files: { 'broker_pnl-stocks-3m': { sha256: n++ ? SHA2 : SHA } } });
      return url.includes(SHA) ? json(409, { error: { code: 'BROKER_PNL_FILE_REPLACED', message: 'replaced' } }) : json(200, { rows: [] });
    });
    expect((await readFile(live, 'broker_pnl-stocks-3m')).doc).toEqual({ rows: [] });
    expect(calls.filter(c => c.url.endsWith('/index')).length).toBe(2);
  });
  it('a file not published says so', async () => {
    serve(() => json(200, { files: {} }));
    await expect(readFile(live, 'broker_pnl-sides-3m')).rejects.toMatchObject({ code: 'BROKER_PNL_FILE_NOT_PUBLISHED', status: 404 });
  });
  it('the aggregate and the custom period are POSTs with the session\'s CSRF token', async () => {
    serve(url => (url === '/api/v1/auth/session' ? json(200, { login: 'owner', owner_key: 'o1', csrf_token: 'tok', access: { capabilities: ['*'] } }) : json(200, { columns: [], rows: [] })));
    await live.aggregate({ period: '3M', investor: 'all', show: 'uw', brokers: ['XA-D'], behaviour: 'dipadd' });
    await live.custom('2026-09-01', '2026-10-15');
    const posts = calls.filter(c => c.init.method === 'POST');
    expect(posts.map(c => c.url)).toEqual(['/api/v1/broker_pnl/aggregate', '/api/v1/broker_pnl_lab/custom']);
    expect(posts.every(c => (c.init.headers as Record<string, string>)['X-CSRF-Token'] === 'tok')).toBe(true);
    expect(JSON.parse(posts[0].init.body as string)).toEqual({ period: '3M', investor: 'all', show: 'uw', brokers: ['XA-D'], behaviour: 'dipadd' });
    expect(JSON.parse(posts[1].init.body as string)).toEqual({ from: '2026-09-01', to: '2026-10-15' });
  });
  it('one stock is a GET of its ticker', async () => {
    serve(() => json(200, { ticker: 'AAAA' }));
    await live.stock('AAAA');
    expect(calls[0].url).toBe('/api/v1/broker_pnl/stock/AAAA');
  });
  it('a plan refusal keeps its own sentence; a full queue keeps its wait', async () => {
    serve(() => json(403, { error: { code: 'CAPABILITY_REQUIRED', message: 'Broker P&L is not part of your EDGE plan.', details: { capability: 'broker_pnl.view' } } }));
    await expect(live.stock('AAAA')).rejects.toMatchObject({ code: 'CAPABILITY_REQUIRED', status: 403 });
    serve(() => json(429, { error: { code: 'LIMIT_REACHED', message: 'wait', details: { retry_after_s: 7 } } }, { 'Retry-After': '7' }));
    const e = await live.stock('AAAA').catch(x => x);
    expect(e).toBeInstanceOf(PnlError); expect(e.retryAfter).toBe(7);
  });
  it('a Custom period terminal-api refuses as too long says to pick a shorter one (CONTRACT.md section 5)', async () => {
    serve(url => (url === '/api/v1/auth/session' ? json(200, { login: 'owner', owner_key: 'o1', csrf_token: 'tok', access: { capabilities: ['*'] } })
      : json(400, { error: { code: 'INVALID_INPUT', message: 'Check the fields.', details: { reason: 'custom_range_too_long', fields: ['from'] } } })));
    const e = await live.custom('2025-01-02', '2026-11-09').catch(x => x);
    expect(e).toBeInstanceOf(PnlError); expect(e.status).toBe(400); expect(e.message).toMatch(/too long for one calculation/);
    serve(url => (url === '/api/v1/auth/session' ? json(200, { login: 'owner', owner_key: 'o1', csrf_token: 'tok', access: { capabilities: ['*'] } })
      : json(400, { error: { code: 'INVALID_INPUT', message: 'Check the fields.', details: { reason: 'something_else' } } })));
    expect((await live.custom('2026-01-02', '2026-11-09').catch(x => x)).message).toBe('Check the fields.');
  });
  it('reads the main page\'s Custom capability from the session (the admin\'s * holds it; the live site holds no beta key)', async () => {
    edge.invalidate();
    serve(() => json(200, { login: 'owner', owner_key: 'o1', csrf_token: 't', access: { capabilities: ['broker_pnl.view'] } }));
    expect(await live.can('broker_pnl_lab.custom')).toBe(false);
    edge.invalidate();
    serve(() => json(200, { login: 'owner', owner_key: 'o1', csrf_token: 't', access: { capabilities: ['*'] } }));
    expect(await live.can('broker_pnl_lab.custom')).toBe(true);
  });
  it('the issuer logos are the Terminal\'s reference and images on this origin; none read is no logo (monograms)', async () => {
    expect(live.logoSrc!('AAAA', 'v1')).toBe('/api/terminal/v1/logo/AAAA?v=v1');
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    serve(() => json(403, { error: { code: 'TERMINAL_FORBIDDEN', message: 'no' } }));
    await expect(live.logos!()).resolves.toEqual({});
    expect(calls.map(c => c.url)).toEqual(['/api/terminal/v1/reference/logos']);
    // the list: the reference answers a presigned URL, the file names each ticker's logo version
    const ref = 'https://bucket.t3.storageapi.dev/v1/ref/logos.json';
    serve(url => (url.endsWith('/reference/logos') ? json(200, { url: ref, sha256: null }) : json(200, { ticker: ['AAAA', 'BBBB'], sha256: ['aaaa0001aaaa0001', ''] })));
    await expect(live.logos!()).resolves.toEqual({ AAAA: 'aaaa0001aaaa' });
  });
});
