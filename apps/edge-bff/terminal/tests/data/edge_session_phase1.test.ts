/* EXEC-MU-ACCOUNTS Phase 1 (contract sections 2, 4b, 12): the identity moves to the stable owner key (with a one-time
   migration of the marks and stamps of the same login), and the account preferences (registry `sync`) are copied to the
   server with GET/PUT /api/v1/preferences (B1b's routes, mocked here). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkUser, identityOf, LAST_LOGIN_KEY, mergeById, noteIdentity, preferences, sessionClient, SYNC_KEYS, STORAGE } from '../../../shared/edge-session';
import { ownCopy, stampCopy } from '../../src/data/drawingsApi';

function memoryStorage() {
  const m = new Map<string, string>();
  return { get length() { return m.size }, key:(i: number) => [...m.keys()][i] ?? null, getItem:(k: string) => m.get(k) ?? null,
    setItem:(k: string, v: string) => { m.set(k, String(v)) }, removeItem:(k: string) => { m.delete(k) }, clear:() => m.clear(), m };
}
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers:{ 'Content-Type':'application/json' } });
let local: ReturnType<typeof memoryStorage>;
const listeners: Record<string, ((e: any) => void)[]> = {};
beforeEach(() => {
  local = memoryStorage(); vi.stubGlobal('localStorage', local); vi.stubGlobal('sessionStorage', memoryStorage());
  for (const k of Object.keys(listeners)) delete listeners[k];
  vi.stubGlobal('addEventListener', (t: string, fn: (e: any) => void) => { (listeners[t] ||= []).push(fn) });
  vi.stubGlobal('indexedDB', { deleteDatabase:() => { const r: any = {}; setTimeout(() => r.onsuccess?.()); return r } });
});
afterEach(() => vi.unstubAllGlobals());

describe('identity: the stable owner key (contract section 2)', () => {
  it('is owner:<key> when the session carries it, else the login; a username can never look like one', () => {
    expect(identityOf('Owner', 'u_0123456789abcdef01234567')).toBe('owner:u_0123456789abcdef01234567');
    expect(identityOf('Owner', null)).toBe('owner');
    expect(identityOf('u_0123456789abcdef01234567')).not.toBe(identityOf('x', 'u_0123456789abcdef01234567'));
  });
  it('a mark of the same login moves to the owner key once, with its drawing stamps, and clears nothing', () => {
    local.setItem(LAST_LOGIN_KEY, 'owner'); local.setItem('ml.symbol', 'BBRI');
    local.setItem('ml.drawings.BBRI', stampCopy('[{"id":"d1"}]', 'owner') as string);
    local.setItem('ml.drawings.flow.BBRI', stampCopy('[{"id":"d2"}]', 'someone') as string);
    expect(noteIdentity('Owner', 'u_0123456789abcdef01234567')).toEqual({ changed:false, same:true });
    const id = 'owner:u_0123456789abcdef01234567';
    expect([local.getItem(LAST_LOGIN_KEY), local.getItem('ml.symbol')]).toEqual([id, 'BBRI']);
    expect(ownCopy(local.getItem('ml.drawings.BBRI'), id)).toEqual([{ id:'d1' }]);
    expect(ownCopy(local.getItem('ml.drawings.flow.BBRI'), id)).toBeNull();      // another login's stamp stays another's
    expect(noteIdentity('Owner', 'u_0123456789abcdef01234567')).toEqual({ changed:false, same:true });
  });
  it('another owner key clears the previous account even when the login is the same text', () => {
    local.setItem(LAST_LOGIN_KEY, 'owner:u_aaaaaaaaaaaaaaaaaaaaaaaa'); local.setItem('scr.last', '{}');
    expect(noteIdentity('owner', 'u_bbbbbbbbbbbbbbbbbbbbbbbb')).toEqual({ changed:true, same:false });
    expect(local.getItem('scr.last')).toBeNull();
  });
  it('a page accepts its login mark with the owner key now known, and moves the stamps without writing the mark', () => {
    local.setItem(LAST_LOGIN_KEY, 'owner'); local.setItem('scr.last', '{}');
    expect(checkUser('owner', 'u_0123456789abcdef01234567')).toBe(false);
    expect([local.getItem(LAST_LOGIN_KEY), local.getItem('scr.last')]).toEqual(['owner', '{}']);
  });
  it('the page identity follows the same account from its login to its owner key (a deploy between two reads)', async () => {
    let owner: string | null = null;
    const c = sessionClient((async () => answer(200, { login:'owner', csrf_token:'t', ...(owner ? { owner_key:owner } : {}) })) as any);
    await c.session();
    expect(c.identity).toBe('owner');
    owner = 'u_0123456789abcdef01234567'; c.invalidate();
    await c.session();
    expect(c.identity).toBe('owner:u_0123456789abcdef01234567');
  });
});

describe('account preferences (contract 4b)', () => {
  it('the registry marks every synced key and only exact localStorage keys', () => {
    expect(SYNC_KEYS).toContain('edge-model-choice');
    expect(SYNC_KEYS).toContain('scr.last');
    expect(STORAGE.filter(e => e.kind === 'user').every(e => !!e.sync !== !!e.cache)).toBe(true);
  });
  function server(initial: Record<string, { value: unknown; version: number }> = {}, status = 200) {
    const rows = new Map(Object.entries(initial)), calls: { method: string; key?: string; body?: any }[] = [];
    const send = vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method || 'GET';
      if (status !== 200) return answer(status, { error:{ code:'NOT_FOUND' } });
      // the shapes of app/preferences.py (recorded in preferences.recorded.json, edge_session_prefs_recorded.test.ts)
      if (method === 'GET') { calls.push({ method }); return answer(200, { preferences:Object.fromEntries([...rows].map(([key, r]) => [key, { ...r, updated_at:'t' }])), limits:{ keys:64, value_bytes:65536, total_bytes:1048576 } }) }
      const key = decodeURIComponent(url.split('/').pop() as string), body = JSON.parse(String(init.body));
      calls.push({ method, key, body });
      const row = rows.get(key);
      if ((row?.version ?? null) !== body.version) return answer(409, { error:{ code:'PREFERENCE_CONFLICT', message:'changed', details:{ key, current:row ? { ...row, updated_at:'t' } : null } } });
      const next = { value:body.value, version:(row?.version ?? 0) + 1 }; rows.set(key, next);
      return answer(row ? 200 : 201, { key, ...next, updated_at:'t' });
    });
    return { send: send as any, rows, calls };
  }
  it('loads the server copy into storage, and uploads a local value with no server copy once for the same identity', async () => {
    local.setItem('ml.my', '[1]'); local.setItem('edge-model-choice', '"local"'); local.setItem('ml.stats.w', '300');
    const s = server({ 'edge-model-choice':{ value:'"server"', version:3 } });
    const p = preferences(s, { delayMs:0 });
    expect(await p.load({ uploadLocal:true })).toBe(true);
    expect(local.getItem('edge-model-choice')).toBe('"server"');
    expect(s.calls.filter(c => c.method === 'PUT').map(c => [c.key, c.body])).toEqual([['ml.my', { value:'[1]', version:null }]]);
    await p.load({ uploadLocal:true });
    expect(s.calls.filter(c => c.method === 'PUT')).toHaveLength(1);           // once: the server holds it now
  });
  it('ERRORS M651 (UD196 B): an answer the session carried is used without the GET; without it the GET is asked', async () => {
    const s = server({ 'edge-model-choice':{ value:'"server"', version:3 } });
    const carried = { preferences:{ 'edge-model-choice':{ value:'"carried"', version:4, updated_at:'t' } }, limits:{ keys:64, value_bytes:65536, total_bytes:1048576 } };
    const p = preferences(s, { delayMs:0 });
    expect(await p.load({ answer:carried })).toBe(true);
    expect(s.calls).toEqual([]);                                             // no second round trip
    expect(local.getItem('edge-model-choice')).toBe('"carried"');
    expect(p.state.get('edge-model-choice')).toEqual({ value:'"carried"', version:4 });
    expect(await p.load({ answer:undefined })).toBe(true);                   // an older server: the GET as before
    expect(s.calls.map(c => c.method)).toEqual(['GET']);
    expect(local.getItem('edge-model-choice')).toBe('"server"');
  });
  it('never uploads a local value of another or unknown identity', async () => {
    local.setItem('ml.my', '[1]');
    const s = server();
    await preferences(s, { delayMs:0 }).load({ uploadLocal:false });
    expect(s.calls.filter(c => c.method === 'PUT')).toEqual([]);
  });
  /* ERRORS M1096: the tab closed right after a change, before the write went out */
  it('a change the page ended before sending is sent at the next opening, not written over', async () => {
    const s = server({ 'scr.last':{ value:'{"a":1}', version:3 }, 'ml.my':{ value:'[1]', version:2 } });
    await preferences(s, { delayMs:0 }).load({ uploadLocal:true });
    local.setItem('scr.last', '{"a":2}');                                     // no note: the page is gone
    const p = preferences(s, { delayMs:0 }); await p.load({ uploadLocal:true });
    expect(local.getItem('scr.last')).toBe('{"a":2}');
    await vi.waitFor(() => expect(s.rows.get('scr.last')).toEqual({ value:'{"a":2}', version:4 }));
    expect(s.calls.filter(c => c.method === 'PUT').map(c => c.key)).toEqual(['scr.last']);
    // another device wrote since: its value wins, as in a 409
    local.setItem('scr.last', '{"a":3}'); s.rows.set('scr.last', { value:'{"other":true}', version:9 });
    await preferences(s, { delayMs:0 }).load({ uploadLocal:true }); expect(local.getItem('scr.last')).toBe('{"other":true}');
    // a state of unknown identity is never sent
    local.setItem('scr.last', '{"a":4}');
    await preferences(s, { delayMs:0 }).load({}); expect(local.getItem('scr.last')).toBe('{"other":true}');
  });
  it('a 409 of a second tab does not write an older value over the newer one of this browser', async () => {
    const s = server({ 'scr.last':{ value:'{"a":1}', version:3 } }), p = preferences(s, { delayMs:0 });
    await p.load({ uploadLocal:true });
    s.rows.set('scr.last', { value:'{"a":2}', version:4 });                   // the first tab's write
    const send = s.send; let once = true;
    (s as any).send = async (u: string, i: any) => { if (once && i?.method === 'PUT') { once = false; local.setItem('scr.last', '{"a":3}') } return send(u, i) };
    local.setItem('scr.last', '{"a":2.5}'); p.note('scr.last');
    await vi.waitFor(() => expect(s.rows.get('scr.last')).toEqual({ value:'{"a":3}', version:5 }));
    expect(local.getItem('scr.last')).toBe('{"a":3}');
  });
  it('ERRORS M1261: a list of saved screens written by two devices keeps the screens of both; a deletion on either side holds', async () => {
    const A = { id:'a', n:1 }, B = { id:'b', n:1 }, C = { id:'c', n:1 }, D = { id:'d', n:1 }, J = JSON.stringify, key = 'scrn.saved';
    const s = server({ [key]:{ value:J([A, B]), version:1 } }), p = preferences(s, { delayMs:0 });
    await p.load(); s.rows.set(key, { value:J([C, B]), version:4 });           // the other device added C and took A away
    local.setItem(key, J([D, A, { ...B, n:2 }])); p.note(key);                 // this one added D and changed B
    await vi.waitFor(() => expect(s.rows.get(key)).toEqual({ value:J([D, { ...B, n:2 }, C]), version:5 }));
    expect(local.getItem(key)).toBe(J([D, { ...B, n:2 }, C]));                 // the page reads it from the storage event
    // a save made while the first is on its way is not lost, nor does it take the other side's place
    s.rows.set(key, { value:J([C, B, A]), version:9 }); const send = s.send; let once = true;
    (s as any).send = async (u: string, i: any) => { if (once && i?.method === 'PUT') { once = false; local.setItem(key, J([{ id:'e' }, D, { ...B, n:2 }, C])) } return send(u, i) };
    local.setItem(key, J([D, { ...B, n:2 }, C, { id:'x' }])); p.note(key);
    await vi.waitFor(() => expect(JSON.parse(s.rows.get(key)!.value as string).map((x: any) => x.id).sort()).toEqual(['a', 'b', 'c', 'e']));   // D was taken away over there
    expect(mergeById(null, '{"not":"a list"}', '[]')).toBeNull(); expect(mergeById('[]', J([A]), J([B]))).toBe(J([A, B]));
  });
  it('a change is written a moment later with its version; a 409 takes the server value', async () => {
    const s = server({ 'scr.last':{ value:'{"a":1}', version:1 } });
    const p = preferences(s, { delayMs:0 });
    await p.load();
    local.setItem('scr.last', '{"a":2}'); p.note('scr.last');
    await vi.waitFor(() => expect(s.rows.get('scr.last')).toEqual({ value:'{"a":2}', version:2 }));
    s.rows.set('scr.last', { value:'{"other":true}', version:5 });            // another device wrote it
    local.setItem('scr.last', '{"a":3}'); p.note('scr.last');
    await vi.waitFor(() => expect(local.getItem('scr.last')).toBe('{"other":true}'));
    expect(s.calls.at(-1)?.body).toEqual({ value:'{"a":3}', version:2 });
  });
  it('a change made in a page frame reaches the shell as a storage event; a removal (the clean-up) is never sent', async () => {
    const s = server();
    const p = preferences(s, { delayMs:0 });
    await p.load();
    local.setItem('ml.ind.favs', '["rsi"]');
    listeners.storage.forEach(fn => fn({ key:'ml.ind.favs', newValue:'["rsi"]', storageArea:local }));
    listeners.storage.forEach(fn => fn({ key:'ml.my', newValue:null, storageArea:local }));
    listeners.storage.forEach(fn => fn({ key:'ml.stats.w', newValue:'1', storageArea:local }));
    await vi.waitFor(() => expect(s.rows.get('ml.ind.favs')?.value).toBe('["rsi"]'));
    expect(s.calls.filter(c => c.method === 'PUT').map(c => c.key)).toEqual(['ml.ind.favs']);
  });
  /* EXEC-REFINE-23DEC D11 (UD518 A): the account's copy of the open tabs, a `mine` key */
  const TABS = 'edge-workspace-account';
  it('D11: a conflict on the tabs keeps this page\'s latest state, written once more over the other browser\'s; never a loop', async () => {
    const s = server({ [TABS]:{ value:'"old"', version:1 } }), p = preferences(s, { delayMs:0 });
    await p.load();
    s.rows.set(TABS, { value:'"the other browser"', version:7 });
    local.setItem(TABS, '"mine"'); p.note(TABS);
    await vi.waitFor(() => expect(s.rows.get(TABS)).toEqual({ value:'"mine"', version:8 }));
    expect(local.getItem(TABS)).toBe('"mine"');
    expect(s.calls.filter(c => c.method === 'PUT').map(c => c.body.version)).toEqual([1, 7]);
    // a browser that writes at every step: two tries, then the next change
    const busy = vi.fn(async (_url: string, init: RequestInit = {}) => { const v = 100 + busy.mock.calls.length;
      return !init.method ? answer(200, { preferences:{}, limits:{} }) : answer(409, { error:{ code:'PREFERENCE_CONFLICT', message:'', details:{ current:{ value:'"theirs"', version:v } } } }) });
    const q = preferences({ send:busy as any }, { delayMs:0 });
    await q.load(); local.setItem(TABS, '"again"'); q.note(TABS);
    await vi.waitFor(() => expect(busy).toHaveBeenCalledTimes(3));
    await new Promise(r => setTimeout(r, 30));
    expect(busy).toHaveBeenCalledTimes(3);
    expect(local.getItem(TABS)).toBe('"again"');
  });
  it('D11: another window\'s write of the tabs is not sent a second time from this one', async () => {
    const s = server(), p = preferences(s, { delayMs:0 });
    await p.load();
    local.setItem(TABS, '"window 2"');
    listeners.storage.forEach(fn => fn({ key:TABS, newValue:'"window 2"', storageArea:local }));
    await new Promise(r => setTimeout(r, 20));
    expect(s.calls.filter(c => c.method === 'PUT')).toEqual([]);
  });
  it('D11: a sign-out\'s flush waits for the write on its way and for the change made meanwhile, each with its version', async () => {
    const s = server(), open: (() => void)[] = [];
    const slow = vi.fn(async (url: string, init: RequestInit = {}) => { if (init.method === 'PUT') await new Promise<void>(r => open.push(r)); return s.send(url, init) });
    const p = preferences({ send:slow as any }, { delayMs:0 });
    await p.load();
    local.setItem(TABS, '"first"'); p.note(TABS);
    await vi.waitFor(() => expect(open).toHaveLength(1));                      // on its way
    local.setItem(TABS, '"last"'); p.note(TABS);
    let done = false; const flushed = p.flush().then(() => { done = true });
    await new Promise(r => setTimeout(r, 10));
    expect([done, open.length]).toEqual([false, 1]);                           // one write of a key at a time
    open[0](); await vi.waitFor(() => expect(open).toHaveLength(2)); open[1]();
    await flushed;
    expect(s.rows.get(TABS)).toEqual({ value:'"last"', version:2 });
    expect(s.calls.filter(c => c.method === 'PUT').map(c => c.body)).toEqual([{ value:'"first"', version:null }, { value:'"last"', version:1 }]);
  });
  it('D11: a page that closes sends the tabs still waiting with a request that outlives it, and nothing when none waits', async () => {
    const s = server(), sent: RequestInit[] = [];
    const p = preferences({ send:((url: string, init: RequestInit = {}) => { sent.push(init); return s.send(url, init) }) as any }, { delayMs:10_000 });
    await p.load();
    p.leave(TABS);
    expect(sent.filter(i => i.method === 'PUT')).toEqual([]);
    local.setItem(TABS, '"closing"'); p.note(TABS); p.leave(TABS);
    await vi.waitFor(() => expect(s.rows.get(TABS)?.value).toBe('"closing"'));
    expect(sent.at(-1)?.keepalive).toBe(true);
  });
  it('D11: the answer of a write of an account that signed out is not taken for the next account', async () => {
    const s = server(); let let_go: () => void = () => {};
    const p = preferences({ send:(async (url: string, init: RequestInit = {}) => { if (init.method === 'PUT') await new Promise<void>(r => { let_go = r }); return s.send(url, init) }) as any }, { delayMs:0 });
    await p.load();
    local.setItem(TABS, '"account A"'); p.note(TABS);
    await new Promise(r => setTimeout(r, 10));
    p.stop(); s.rows.clear();
    await p.load();                                                           // account B, which keeps no tabs
    let_go(); await new Promise(r => setTimeout(r, 10));
    expect(p.state.has(TABS)).toBe(false);
  });
  it('M1120: a write without an answer, or answered 503, goes out again by itself, once per try and with the value of then', async () => {
    const s = server({ [TABS]:{ value:'"old"', version:1 } }), fates: ('no answer' | 503)[] = ['no answer', 'no answer', 503], sent: string[] = [];
    const send = async (url: string, init: RequestInit = {}) => {
      if (init.method !== 'PUT') return s.send(url, init);
      sent.push(JSON.parse(String(init.body)).value);
      const fate = fates.shift();
      if (sent.length === 3) local.setItem(TABS, '"b"');                       // the value moves on while the third is on its way
      if (fate === 'no answer') throw new TypeError('Failed to fetch');
      return fate ? answer(fate, { error:{ code:'X' } }) : s.send(url, init);
    };
    const p = preferences({ send:send as any }, { delayMs:0, retryMs:5 });
    await p.load(); local.setItem(TABS, '"a"'); p.note(TABS);                  // one change, nothing after it
    await vi.waitFor(() => expect(s.rows.get(TABS)).toEqual({ value:'"b"', version:2 }));
    await new Promise(r => setTimeout(r, 60));
    expect(sent).toEqual(['"a"', '"a"', '"a"', '"b"']);                        // through: nothing more
    fates.push('no answer'); local.setItem(TABS, '"c"'); p.note(TABS);
    await new Promise(r => setTimeout(r, 2)); p.stop();                        // signed out before the second try
    await new Promise(r => setTimeout(r, 40));
    expect(sent.length).toBe(5); expect(s.rows.get(TABS)?.value).toBe('"b"');
  });
  it('M1120: a refusal of the server (403, 422) is not sent again', async () => {
    const s = server(); let tries = 0;
    const p = preferences({ send:(async (url: string, init: RequestInit = {}) => { if (init.method === 'PUT') { tries++; return answer(422, { error:{ code:'PREFERENCE_LIMIT' } }) } return s.send(url, init) }) as any }, { delayMs:0, retryMs:5 });
    await p.load(); local.setItem(TABS, '"a"'); p.note(TABS);
    await new Promise(r => setTimeout(r, 40)); expect(tries).toBe(1);
  });
  it('without the route (404: switch off) nothing is read or written; after stop() nothing more is sent', async () => {
    const off = server({}, 404);
    const p = preferences(off, { delayMs:0 });
    expect(await p.load({ uploadLocal:true })).toBe(false);
    local.setItem('ml.my', '[2]'); p.note('ml.my');
    await new Promise(r => setTimeout(r, 5));
    expect(off.send).toHaveBeenCalledTimes(1);
    const s = server(), q = preferences(s, { delayMs:20 });
    await q.load(); q.note('ml.my'); q.stop();
    await new Promise(r => setTimeout(r, 40));
    expect(s.calls.filter(c => c.method === 'PUT')).toEqual([]);
  });
});
