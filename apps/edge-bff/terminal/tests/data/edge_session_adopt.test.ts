/* ERRORS M703 (the user's go 2026-12-14, item B): chart 2-4 of a multi-chart Terminal take the session chart 1's page
   read (shared/edge-session.ts adopt) instead of reading /api/v1/auth/session again; the checks of identity run on it as
   on a read of the page's own, and the page reads its own when there is none to take (a visitor) or taking it failed. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionClient } from '../../../shared/edge-session';

function memoryStorage() {
  const m = new Map<string, string>();
  return { get length() { return m.size }, key:(i: number) => [...m.keys()][i] ?? null, getItem:(k: string) => m.get(k) ?? null,
    setItem:(k: string, v: string) => { m.set(k, String(v)) }, removeItem:(k: string) => { m.delete(k) }, clear:() => m.clear() };
}
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers:{ 'Content-Type':'application/json' } });
beforeEach(() => { vi.stubGlobal('localStorage', memoryStorage()); vi.stubGlobal('sessionStorage', memoryStorage()); vi.stubGlobal('window', { addEventListener() {} }) });
afterEach(() => { vi.unstubAllGlobals() });

describe('a chart frame takes its opener\'s session', () => {
  const body = { login:'owner', owner_key:'ok_1', csrf_token:'csrf-1', access:{ capabilities:['*'] } };
  it('uses the opener\'s answer: no read of its own, the same login, token and identity', async () => {
    const openerFetch = vi.fn(async () => answer(200, body)) as unknown as typeof fetch;
    const opener = sessionClient(openerFetch);
    const frameFetch = vi.fn(async () => answer(200, body)) as unknown as typeof fetch;
    const frame = sessionClient(frameFetch);
    frame.adopt(async () => { const s = await opener.session(); return { raw:s.raw, version:opener.version } });
    const s = await frame.session();
    expect(s.login).toBe('owner'); expect(s.csrf).toBe('csrf-1'); expect(frame.identity).toBe('owner:ok_1');
    expect(frameFetch).not.toHaveBeenCalled(); expect(openerFetch).toHaveBeenCalledTimes(1);
  });
  it('a visitor opener (nothing to take): the frame reads its own', async () => {
    const frameFetch = vi.fn(async () => answer(200, body)) as unknown as typeof fetch;
    const frame = sessionClient(frameFetch);
    frame.adopt(async () => null);
    expect((await frame.session()).login).toBe('owner');
    expect(frameFetch).toHaveBeenCalledTimes(1);
  });
  it('the opener\'s read fails: the frame reads its own', async () => {
    const frameFetch = vi.fn(async () => answer(200, body)) as unknown as typeof fetch;
    const frame = sessionClient(frameFetch);
    frame.adopt(async () => { throw new TypeError('the opener went away') });
    expect((await frame.session()).csrf).toBe('csrf-1');
    expect(frameFetch).toHaveBeenCalledTimes(1);
  });
  it('only before the first read: a page that already read its session keeps it', async () => {
    const frameFetch = vi.fn(async () => answer(200, body)) as unknown as typeof fetch;
    const frame = sessionClient(frameFetch);
    await frame.session();
    const from = vi.fn(async () => ({ raw:{ ...body, csrf_token:'other' }, version:null }));
    frame.adopt(from);
    expect((await frame.session()).csrf).toBe('csrf-1'); expect(from).not.toHaveBeenCalled();
  });
});

/* ERRORS M821 B (the user's go 2026-12-17): a page in EDGE's frame takes the answer the shell already holds
   (window.parent.Edge: its session answer, or the visitor's), only on its first read and only from the same origin */
describe('a page in EDGE\'s frame takes the shell\'s answer', () => {
  const body = { login:'owner', owner_key:'ok_1', csrf_token:'csrf-1', access:{ capabilities:['*'], version:'v7' } };
  const visitor = { visitor:true, access:{ capabilities:['terminal.view'], version:'g3' } };
  const inShell = (Edge: unknown, origin = 'https://app.example') => vi.stubGlobal('window',
    { addEventListener() {}, location:{ origin:'https://app.example' }, parent:{ location:{ origin }, Edge } });
  it('an account: the shell\'s answer, no read of its own', async () => {
    inShell({ auth:body, visitorAccess:async () => null });
    const page = sessionClient(vi.fn(async () => answer(200, body)) as unknown as typeof fetch);
    const s = await page.session();
    expect(s.csrf).toBe('csrf-1'); expect(page.identity).toBe('owner:ok_1');
  });
  it('an account: the page\'s fetch is never called', async () => {
    inShell({ auth:body, visitorAccess:async () => null });
    const f = vi.fn(async () => answer(200, body)) as unknown as typeof fetch;
    const page = sessionClient(f);
    await page.session(); await page.session();
    expect(f).not.toHaveBeenCalled();
  });
  it('a visitor, on a page that allows visitors: the shell\'s visitor answer, no session or guest read', async () => {
    const visitorAccess = vi.fn(async () => visitor);
    inShell({ auth:null, visitorAccess });
    const f = vi.fn(async () => answer(401, { error:{ code:'UNAUTHENTICATED' } })) as unknown as typeof fetch;
    const page = sessionClient(f); page.allowGuest();
    const s = await page.session();
    expect(page.guest).toBe(true); expect((s.access as any)?.capabilities).toEqual(['terminal.view']);
    expect(f).not.toHaveBeenCalled(); expect(visitorAccess).toHaveBeenCalledTimes(1);
  });
  it('a visitor, on a page that does not allow visitors: its own read (the sign-in answer)', async () => {
    inShell({ auth:null, visitorAccess:async () => visitor });
    const f = vi.fn(async () => answer(401, { error:{ code:'UNAUTHENTICATED', message:'Sign in' } })) as unknown as typeof fetch;
    const page = sessionClient(f);
    await expect(page.session()).rejects.toThrow();
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('another origin, or no shell: its own read', async () => {
    inShell({ auth:body }, 'https://other.example');
    const f1 = vi.fn(async () => answer(200, body)) as unknown as typeof fetch;
    await sessionClient(f1).session(); expect(f1).toHaveBeenCalledTimes(1);
    inShell(undefined);
    const f2 = vi.fn(async () => answer(200, body)) as unknown as typeof fetch;
    await sessionClient(f2).session(); expect(f2).toHaveBeenCalledTimes(1);
  });
  it('only the first read: after the session ended (a 401) the page asks the server, not the shell\'s copy', async () => {
    inShell({ auth:body, visitorAccess:async () => null });
    const f = vi.fn(async (url: any) => String(url).includes('/auth/session') ? answer(401, { error:{ code:'UNAUTHENTICATED' } })
      : answer(401, { error:{ code:'UNAUTHENTICATED' } })) as unknown as typeof fetch;
    const page = sessionClient(f);
    await page.session();
    await page.send('/api/v1/something');                   // the session ended: 401, the page forgets it
    await expect(page.session()).rejects.toThrow();
    expect(vi.mocked(f).mock.calls.map(c => String(c[0]))).toContain('/api/v1/auth/session');
  });
});
