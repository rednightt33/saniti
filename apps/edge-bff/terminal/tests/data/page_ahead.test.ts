/* UD647 (the user 2026-12-25: "Usulan 1 saja"; PAGE_PERFORMANCE.md section 5): what a page read at its last opening leaves with the
   click that opens it, for every page, as the Terminal's does since UD601 (shared/opening-ask.ts). The page's side (the one door
   its reads pass, what it notes and when its opening is over) and the shell's (what it sends, who takes it). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readdirSync, readFileSync } from 'node:fs';
import { sessionClient } from '../../../shared/edge-session';
import { askReads, dropOpening, forgetPageOpening, HOLD_MS, keptAsk, keptHere, keptReads, OPENING_KEY, pageAhead, pageKey, pageRead, partOf, takeOpening, withAhead, withAsk } from '../../../shared/opening-ask';

type Win = any;
/* a page in a tab's frame: its own window, the shell as its parent, one storage for both */
function frame(path = '/sector-app/', kept = new Map<string, string>(), tab: string | null = 't1a2b'): Win {
  const on: Record<string, (() => void)[]> = {};
  const w: Win = { location:{ origin:'https://edge.test', pathname:path }, localStorage:{ getItem:(k: string) => kept.get(k) ?? null, setItem:(k: string, v: string) => { kept.set(k, v) } },
    frameElement:{ getAttribute:(n: string) => n === 'data-tab' ? tab : null }, addEventListener:(n: string, fn: () => void) => { (on[n] ||= []).push(fn) },
    press:(n = 'pointerdown') => (on[n] || []).forEach(fn => fn()), kept };
  w.parent = { location:{ origin:'https://edge.test' }, EdgeWorkspace:{ takeOpening }, Edge:{ auth:{ csrf_token:'a1'.repeat(16) } } };
  return w;
}
const ok = (text: string) => new Response(text, { status:200 });
const INDEX = '/api/v1/sector/index', META = '/api/v1/sector/file/sector-meta?sha=aa', DAY = '/api/v1/sector/file/sector-day-2026-12-23?sha=bb';
let asked: string[] = [];
beforeEach(() => { vi.useFakeTimers(); asked = []; vi.stubGlobal('fetch', vi.fn(async (url: string) => { asked.push(url); return ok('page:' + url) })) });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); dropOpening(); forgetPageOpening() });
const rest = () => vi.advanceTimersByTimeAsync(450);
/** the page opens as a page-file page does: its index, then the files the index names */
async function opens(w: Win) { const first = await (await pageRead(INDEX, undefined, w)).text(); const rest = await Promise.all([META, DAY].map(u => pageRead(u, undefined, w).then(r => r.text()))); return [first, ...rest] }
const keptOf = (w: Win, src: string) => keptReads(w.kept.get(OPENING_KEY) ?? null, src);

/* ERRORS M1147: every page's bundle takes these modules in, and two pages check their built bundle for a host that is not this
   site's (leaderboard and pattern_scan, tests/bundle.test.mjs: skipped where the page is not built). `pageKey` parsed an address
   against a made-up base, `http://edge.invalid`, and that text went into every bundle. Read here from the source, built or not. */
describe('the shared modules every page takes in', () => {
  it('name no host: no address with a scheme in their code (the SVG namespace aside)', () => {
    const dir = new URL('../../../shared/', import.meta.url);
    const code = (name: string) => readFileSync(new URL(name, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(l => l.replace(/(^|\s)\/\/.*$/, '')).join('\n');
    const named = readdirSync(dir).filter(n => n.endsWith('.ts')).flatMap(n => (code(n).match(/https?:\/\/(?!www\.w3\.org)[^\s'"`]*/g) ?? []).map(u => `${n}: ${u}`));
    expect(named).toEqual([]);
  });
  it('a page\'s entry is named by its path, whatever the address looks like', () => {
    expect(['/sector-app/', '/sector-app/?ahead=1#x', 'https://edge.test/sector-app/?ahead=1', 'HTTPS://edge.test:8443/sector-app/', '//edge.test/sector-app/', '', 'sector-app/', 'https://edge.test'].map(pageKey))
      .toEqual(['@/sector-app/', '@/sector-app/', '@/sector-app/', '@/sector-app/', '@/sector-app/', '', '', '']);
  });
});

describe('a page notes what it reads while it opens', () => {
  it('from its first read until its reads have rested: the index, then the files asked after it answered', async () => {
    const w = frame();
    expect(await opens(w)).toEqual([INDEX, META, DAY].map(u => 'page:' + u));
    expect(keptOf(w, '/sector-app/')).toEqual([]);                             // not over yet
    await rest();
    expect(keptOf(w, '/sector-app/')).toEqual([INDEX, META, DAY]);
    await pageRead('/api/v1/sector/file/sector-stocks-idxhealth?sha=cc', undefined, w);   // what the person opened later is not the opening
    await rest();
    expect(keptOf(w, '/sector-app/')).toEqual([INDEX, META, DAY]);
  });
  it('a read on its way holds the opening open however long it takes', async () => {
    const w = frame(); let answer: (r: Response) => void = () => {};
    vi.stubGlobal('fetch', vi.fn((url: string) => url === INDEX ? new Promise<Response>(r => { answer = r }) : Promise.resolve(ok(url))));
    const index = pageRead(INDEX, undefined, w);
    await vi.advanceTimersByTimeAsync(3000);                                    // a slow line: nothing is kept without the files
    answer(ok('i')); await index;
    await pageRead(META, undefined, w); await rest();
    expect(keptOf(w, '/sector-app/')).toEqual([INDEX, META]);
  });
  it('the person\'s first press or key ends it: what they ask for is theirs', async () => {
    for (const how of ['pointerdown', 'keydown']) {
      forgetPageOpening();
      const w = frame();
      await pageRead(INDEX, undefined, w);
      w.press(how);
      await pageRead(META, undefined, w); await rest();
      expect(keptOf(w, '/sector-app/')).toEqual([INDEX]);
    }
  });
  it('a read the site refused is not kept; nor anything after ten seconds', async () => {
    const w = frame();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === META ? new Response('', { status:409 }) : ok(url)));
    await pageRead(INDEX, undefined, w); expect((await pageRead(META, undefined, w)).status).toBe(409); await rest();
    expect(keptOf(w, '/sector-app/')).toEqual([INDEX]);
    forgetPageOpening();
    const slow = frame('/radar-app/'); vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
    void pageRead(INDEX, undefined, slow);
    await vi.advanceTimersByTimeAsync(10_050);
    expect(keptOf(slow, '/radar-app/')).toEqual([INDEX]);
    void pageRead(META, undefined, slow);
    expect(keptOf(slow, '/radar-app/')).toEqual([INDEX]);
  });
  it('outside the shell (a page opened alone, another origin) it is a plain fetch and nothing is kept', async () => {
    const alone: Win = frame(); alone.parent = alone;
    expect(await (await pageRead(INDEX, undefined, alone)).text()).toBe('page:' + INDEX);
    const other: Win = { ...frame(), parent:{ get location(): never { throw new Error('another origin') } } };
    await pageRead(INDEX, undefined, other); await rest();
    expect([alone.kept.size, other.kept.size, asked]).toEqual([0, 0, [INDEX, INDEX]]);
    expect(await (await pageRead(INDEX, undefined, null)).text()).toBe('page:' + INDEX);   // no window at all (a unit test of a page)
  });
  it('each page keeps its own under its document\'s path, beside the Terminal\'s tabs; the newest sixteen pages', () => {
    let raw: string | null = null;
    for (let i = 0; i < 8; i++) raw = withAsk(raw, `t${i}`, { body:JSON.stringify({ ticker:`T${i}` }) });
    for (let i = 0; i < 18; i++) raw = withAsk(raw, pageKey(`/p${i}-app/`), { reads:[`/api/v1/p${i}/index`] });
    const keys = JSON.parse(raw!).asks.map((a: string[]) => a[0]);
    expect(keys.filter((k: string) => !k.startsWith('@'))).toEqual(['t7', 't6', 't5', 't4', 't3', 't2', 't1', 't0']);   // no tab pushed out by a page
    expect(keys.filter((k: string) => k.startsWith('@')).length).toBe(16);
    expect([keptReads(raw, '/p17-app/'), keptReads(raw, '/p0-app/'), keptAsk(raw, 't7', 'T7')?.body]).toEqual([['/api/v1/p17/index'], [], '{"ticker":"T7"}']);
    // the entry is the document's path, whatever the address carries
    expect([pageKey('/sector-app/'), pageKey('https://edge.test/sector-app/?ahead=1'), pageKey(withAhead('/terminal-app/?in=edge'))]).toEqual(['@/sector-app/', '@/sector-app/', '@/terminal-app/']);
    expect([withAhead('/sector-app/'), withAhead('/x-app/?a=1')]).toEqual(['/sector-app/?ahead=1', '/x-app/?a=1&ahead=1']);
    // only this site's own reads are ever sent
    raw = withAsk(null, '@/x-app/', { reads:['/api/v1/x/index', 'https://elsewhere.test/api/x', '//elsewhere.test/api/', '/login', 7 as any] });
    expect(keptReads(raw, '/x-app/')).toEqual(['/api/v1/x/index']);
    expect([keptReads(null, '/x-app/'), keptReads('{', '/x-app/'), keptReads(raw, 'http://[')]).toEqual([[], [], []]);
    // the shell reads it from the browser; a browser whose storage is off keeps none
    expect(keptHere('/x-app/?ahead=1', { localStorage:{ getItem:() => raw } })).toEqual(['/api/v1/x/index']);
    expect([keptHere('/x-app/', { localStorage:{ getItem:() => { throw new Error('off') } } }), keptHere('/x-app/', null)]).toEqual([[], []]);
  });
});

describe('the shell sends them as the page\'s frame starts', () => {
  const shell = () => { const sent: string[] = []; return { sent, f:(async (url: string) => { sent.push(url); return url.includes('gone') ? new Response('', { status:409 }) : ok('shell:' + url) }) as unknown as typeof fetch } };
  it('the page takes each answer when it asks the same address, and asks none of them itself', async () => {
    const w = frame(); await opens(w); await rest();
    forgetPageOpening(); asked = [];
    const s = shell(), again = frame('/sector-app/', w.kept, 't9z8y');           // the same page in a new tab: another tab id, the same entry
    expect(askReads(keptOf(w, withAhead('/sector-app/')), s.f)).toBe(true);
    expect(await opens(again)).toEqual([INDEX, META, DAY].map(u => 'shell:' + u));
    expect([s.sent, asked]).toEqual([[INDEX, META, DAY], []]);
    await rest();
    expect(keptOf(again, '/sector-app/')).toEqual([INDEX, META, DAY]);          // and it is what the next opening sends
  });
  it('a newer publication: the page asks the new file itself, and that is what the next opening sends', async () => {
    const w = frame(); await opens(w); await rest();
    forgetPageOpening(); asked = [];
    const s = shell(), NEW = '/api/v1/sector/file/sector-day-2026-12-24?sha=dd';
    askReads(keptOf(w, '/sector-app/'), s.f);
    await pageRead(INDEX, undefined, w); await pageRead(META, undefined, w);
    expect(await (await pageRead(NEW, undefined, w)).text()).toBe('page:' + NEW);
    await rest();
    expect([asked, keptOf(w, '/sector-app/')]).toEqual([[NEW], [INDEX, META, NEW]]);
  });
  it('an answer that is no success is nobody\'s: the page asks itself', async () => {
    const s = shell(), w = frame(), GONE = '/api/v1/sector/file/gone?sha=ee';
    askReads([GONE], s.f);
    expect(await (await pageRead(GONE, undefined, w)).text()).toBe('page:' + GONE);
    expect([s.sent, asked]).toEqual([[GONE], [GONE]]);
  });
  it('two tabs started one after the other keep their answers; nothing is held past HOLD_MS; nothing is sent for nothing', async () => {
    const s = shell();
    askReads(['/api/v1/a/index'], s.f); askReads(['/api/v1/b/index'], s.f);
    expect([!!takeOpening('/api/v1/a/index'), !!takeOpening('/api/v1/b/index'), takeOpening('/api/v1/a/index')]).toEqual([true, true, null]);
    askReads(['/api/v1/c/index'], s.f);
    await vi.advanceTimersByTimeAsync(HOLD_MS + 200);
    expect(takeOpening('/api/v1/c/index')).toBeNull();
    expect([askReads([], s.f), askReads(['https://elsewhere.test/x'], s.f), s.sent.length]).toEqual([false, false, 3]);
  });
});

/* ERRORS M1145 (found 2026-12-25 on the beta: Pattern Scan's second opening left /reference/logos answered and unread for 20 s):
   the shell sends what the page asked last time; a page that holds a file from that visit does not ask for it again */
describe('what the shell sent and the page did not ask', () => {
  const LOGOS = '/api/terminal/v1/reference/logos';
  /* the shell's requests: `open` answers nothing (a body nobody reads); each says when it was ended */
  const shell = (open: string[] = []) => { const ended: string[] = [];
    const f = ((url: string, init: RequestInit) => new Promise<Response>(res => { init.signal!.addEventListener('abort', () => ended.push(url)); if (!open.includes(url)) res(ok('shell')) })) as unknown as typeof fetch;
    return { f, ended } };
  it('ends when the page\'s opening is over, long before HOLD_MS; what the page took stays its own and the next opening sends less', async () => {
    const w = frame(), s = shell([LOGOS]);
    w.kept.set(OPENING_KEY, withAsk(null, pageKey('/sector-app/'), { reads:[INDEX, META, LOGOS] }));   // the visit before read the logos file too
    askReads(keptOf(w, '/sector-app/'), s.f);
    expect([await (await pageRead(INDEX, undefined, w)).text(), await (await pageRead(META, undefined, w)).text()]).toEqual(['shell', 'shell']);
    expect(s.ended).toEqual([]);                                                // the opening is not over
    await rest();
    expect(s.ended).toEqual([LOGOS]);
    expect(keptOf(w, '/sector-app/')).toEqual([INDEX, META]);
    expect(takeOpening(LOGOS)).toBeNull();
    await vi.advanceTimersByTimeAsync(HOLD_MS + 200);
    expect(s.ended).toEqual([LOGOS]);                                           // once
  });
  it('the same at the person\'s first press, and for a read the page asked itself after a write', async () => {
    const w = frame('/watchlist-app/'), LISTS = '/api/v1/watchlist/lists', INDEX2 = '/api/v1/watchlist/index', s = shell();
    w.kept.set(OPENING_KEY, withAsk(null, pageKey('/watchlist-app/'), { reads:[INDEX2, LISTS, LOGOS] }));
    askReads(keptOf(w, '/watchlist-app/'), s.f);
    expect(await (await pageRead(INDEX2, undefined, w)).text()).toBe('shell');
    await pageRead(LISTS, { method:'POST', body:'{}' }, w);                       // the page's first list: the shell's answer to LISTS is older
    expect(await (await pageRead(LISTS, undefined, w)).text()).toBe('page:' + LISTS);
    w.press();
    expect(s.ended.sort()).toEqual([LOGOS, LISTS].sort());
  });
  it('nothing of another page is ended, and a page outside the shell ends nothing', async () => {
    const kept = new Map<string, string>(), a = frame('/sector-app/', kept), s = shell([INDEX, '/api/v1/overview/index']);
    kept.set(OPENING_KEY, withAsk(withAsk(null, pageKey('/overview-app/'), { reads:['/api/v1/overview/index'] }), pageKey('/sector-app/'), { reads:[INDEX] }));
    askReads(['/api/v1/overview/index'], s.f); askReads([INDEX], s.f);            // two tabs start one after the other
    await pageRead(META, undefined, a); await rest();                             // the Sector page asked something else this time
    expect(s.ended).toEqual([INDEX]);
    forgetPageOpening();
    const alone = frame('/overview-app/', kept, null); alone.parent = alone;
    await pageRead('/api/v1/overview/index', undefined, alone); await rest();
    expect(s.ended).toEqual([INDEX]);
  });
});

describe('a write while the page opens', () => {
  it('the reads of the part it wrote to are asked by the page from then on; another part\'s are still the shell\'s', async () => {
    const w = frame('/watchlist-app/'), LISTS = '/api/v1/watchlist/lists', INDEX2 = '/api/v1/watchlist/index', LOGOS = '/api/terminal/v1/reference/logos';
    const client = sessionClient((async (url: string, init?: RequestInit) => { asked.push(`${init?.method || 'GET'} ${url}`); return url === '/api/v1/auth/session' ? Response.json({ authenticated:true, login:'o', csrf_token:'t'.repeat(32) }) : ok('page') }) as unknown as typeof fetch);
    client.ahead = pageAhead(w);
    askReads([INDEX2, LISTS, LOGOS], (async () => ok('shell')) as unknown as typeof fetch);
    expect(await (await client.send(INDEX2)).text()).toBe('shell');             // before the write
    await client.send(LISTS, { method:'POST', body:'{}' });                        // the page makes its first list
    expect(await (await client.send(LISTS)).text()).toBe('page');                // the shell asked before the list existed
    expect(await (await client.send(LOGOS)).text()).toBe('shell');               // another part of the site
    await rest();
    expect(keptOf(w, '/watchlist-app/')).toEqual([INDEX2, LISTS, LOGOS]);        // all three are what it reads when it opens
    expect(asked.filter(a => a.includes('/watchlist/'))).toEqual([`POST ${LISTS}`, `GET ${LISTS}`]);
  });
  it('a write by a plain fetch counts the same, and a part is the address up to its third name', async () => {
    const w = frame('/x-app/');
    askReads(['/api/v1/x/list'], (async () => ok('shell')) as unknown as typeof fetch);
    await pageRead('/api/v1/x/list/7', { method:'post', body:'{}' }, w);          // the page's very first request
    expect(await (await pageRead('/api/v1/x/list', undefined, w)).text()).toBe('page:/api/v1/x/list');
    expect([partOf('/api/v1/alerts/log?x=1'), partOf('/api/pattern-scan/v1/stored'), partOf('/api/terminal/v1/state#a'), partOf('/api/v1')]).toEqual(['/api/v1/alerts', '/api/pattern-scan/v1', '/api/terminal/v1', '/api/v1']);
  });
});

describe('a page that reads through the session client passes the same door', () => {
  it('its reads are taken, counted and kept; a write is never sent ahead nor kept', async () => {
    const w = frame('/alerts-app/'), page: string[] = [];
    const client = sessionClient((async (url: string, init?: RequestInit) => { page.push(`${init?.method || 'GET'} ${url}`); return url === '/api/v1/auth/session' ? Response.json({ authenticated:true, login:'o', csrf_token:'t'.repeat(32) }) : ok('page') }) as unknown as typeof fetch);
    client.ahead = pageAhead(w);
    askReads(['/api/v1/alerts'], (async () => ok('shell')) as unknown as typeof fetch);
    const [a, b, c] = await Promise.all([client.send('/api/v1/alerts'), client.send('/api/v1/alerts/log'), client.send('/api/v1/alerts/log')]);
    expect([await a.text(), await b.text(), await c.text()]).toEqual(['shell', 'page', 'page']);
    await client.send('/api/v1/alerts/a_1', { method:'DELETE' });
    await rest();
    expect(keptOf(w, '/alerts-app/')).toEqual(['/api/v1/alerts', '/api/v1/alerts/log']);
    expect(page.filter(p => p.startsWith('GET /api/v1/alerts'))).toEqual(['GET /api/v1/alerts/log', 'GET /api/v1/alerts/log']);
  });
});
