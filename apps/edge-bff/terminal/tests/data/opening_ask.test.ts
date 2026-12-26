/* EXEC UD601 steps 1 and 2 (ERRORS M1081; the user's go 2026-12-24: "Bangun semuanya"): an opening of the Terminal asks the data
   service once (the ticker's files and the reference lists in one /bundle), repeats a 503 once by itself, and takes the
   answer the EDGE shell asked for with the same text before the page ran (shared/opening-ask.ts). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LISTS, liveData } from '../../src/data/live';
import { sha256Hex } from '../../src/data/rack';
import { alertsApi } from '../../src/data/alertsApi';
import { endOpeningReads } from '../../src/data/layoutsApi';
import { edge } from '../../../shared/edge-session';
import { askOpening, copyOpening, dropOpening, fromShell, HOLD_MS, keepAgain, keepAsk, keepReads, keptAsk, keptToken, noteReads, OPENING_KEY, OPENING_URL, ownTab, readAhead, readRefused, takeOpening, withAsk } from '../../../shared/opening-ask';

const gz = async (doc: unknown) => new Uint8Array(await new Response(new Blob([JSON.stringify(doc)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
const D = ['2026-10-01', '2026-10-02', '2026-10-03'], C = [800, 810, 820];
const PRICE = { schema_version:1, dataset:'price-pack', ticker:'MAPI', columns:['d', 'o', 'h', 'l', 'c', 'v'], d:D, o:C, h:C, l:C, c:C, v:[1, 1, 1] };
const REFS: Record<string, unknown> = {
  tickers:{ columns:['ticker', 'name', 'type', 'sector'], ticker:['MAPI', 'BBCA'], name:['Mitra Adiperkasa', 'Bank Central Asia'], type:['stock', 'stock'], sector:['Consumer', 'Finance'] },
  brokers:{ columns:['code', 'name', 'type'], code:['AK'], name:['UBS'], type:['Foreign'] },
  logos:{ columns:['ticker', 'sha256'], ticker:['MAPI'], sha256:['a'.repeat(64)] },
  fixed_income:{ columns:['ticker', 'name', 'country'], ticker:['ID10Y'], name:['Indonesia 10Y'], country:['Indonesia'] } };
type Asked = { url: string; body?: any };
/* the data service: `merged` whether its /bundle knows `references` (an older one refuses the key with 400); `missing` lists it
   cannot answer; `busy` how many /bundle asks it answers 503 before one is served */
async function service(o: { merged?: boolean; missing?: string[]; busy?: number } = {}) {
  const price = await gz(PRICE), sha = await sha256Hex(price), files: Record<string, Uint8Array> = { 'https://bucket.test/price':price }, asked: Asked[] = [];
  for (const [name, doc] of Object.entries(REFS)) files[`https://bucket.test/${name}`] = await gz(doc);
  let busy = o.busy ?? 0;
  const list = (name: string) => ({ url:`https://bucket.test/${name}`, sha256:null, bytes:null, rows:1 });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (files[url]) return new Response(files[url].slice());
    if (url === '/api/v1/auth/session') return Response.json({ csrf_token:'t' });
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    asked.push({ url, body });
    const ref = url.match(/\/reference\/(\w+)$/)?.[1];
    if (ref) return o.missing?.includes(ref) ? Response.json({ error:'unknown_reference' }, { status:404 }) : Response.json(list(ref));
    if (url !== OPENING_URL) return new Response('', { status:404 });
    if (busy-- > 0) return Response.json({ error:'service_unavailable' }, { status:503 });
    if (body.references && o.merged === false) return Response.json({ error:'invalid_request' }, { status:400 });
    return Response.json({ ticker:body.ticker, datasets:Object.fromEntries(body.datasets.map((d: string) => [d, d === 'price'
      ? { data_through:D[2], files:[{ url:'https://bucket.test/price', sha256:sha, bytes:price.byteLength, rows:3, pack:'price' }] } : { files:[], data_through:null }])),
      ...(body.references ? { references:Object.fromEntries(body.references.map((n: string) => [n, o.missing?.includes(n) ? { unavailable:true } : list(n)])) } : {}) });
  });
  return asked;
}
/* the page in the shell's frame: a window whose parent is the shell, with the shell's own functions, and one storage */
function framed(tab: string | null = 't1a2b') {
  const kept = new Map<string, string>(), localStorage = { getItem:(k: string) => kept.get(k) ?? null, setItem:(k: string, v: string) => { kept.set(k, v) } };
  const parent: any = { location:{ origin:'https://edge.test' }, EdgeWorkspace:{ takeOpening } };
  vi.stubGlobal('window', { parent, location:{ origin:'https://edge.test' }, localStorage, frameElement:{ getAttribute:(n: string) => n === 'data-tab' ? tab : null } });
  return kept;
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); dropOpening() });
const bundles = (asked: Asked[]) => asked.filter(a => a.url === OPENING_URL);

describe('an opening asks the data service once (M1081)', () => {
  it('the ticker\'s files and every reference list come in one request', async () => {
    const asked = await service(), M = await liveData('MAPI');
    expect(M.ohlc.map(b => b.close)).toEqual(C);
    expect(asked).toEqual([{ url:OPENING_URL, body:{ ticker:'MAPI', datasets:['price', 'broker', 'events', 'yield'], packs:true, references:[...LISTS] } }]);
    expect(M.instruments.map(r => r[0]).sort()).toEqual(['BBCA', 'ID10Y', 'MAPI']);
    expect(await M.logosLater).toEqual({ MAPI:'aaaaaaaaaaaa' });
  });
  it('a data service from before it: the files as before, each list by its own route', async () => {
    const asked = await service({ merged:false }), M = await liveData('MAPI');
    expect(M.ohlc.length).toBe(3);
    expect(bundles(asked).map(a => !!a.body.references)).toEqual([true, false]);
    expect(asked.filter(a => a.url.includes('/reference/')).map(a => a.url.split('/').pop()).sort()).toEqual([...LISTS].sort());
  });
  it('a list the answer does not hold is asked by its own route, the others are not', async () => {
    const asked = await service({ missing:['fixed_income'] }), M = await liveData('MAPI');
    expect(M.instruments.map(r => r[0]).sort()).toEqual(['BBCA', 'MAPI']);
    expect(asked.map(a => a.url)).toEqual([OPENING_URL, '/api/terminal/v1/reference/fixed_income']);
  });
  it('a timeframe built in place asks no list again', async () => {
    const asked = await service(); await liveData('MAPI'); asked.length = 0;
    await liveData('MAPI', 'W', 'yield', true);
    expect(asked.map(a => a.body?.references ?? null)).toEqual([null]);
  });
  it('a 503 is asked once more by itself; a second one is the message', async () => {
    const once = await service({ busy:1 });
    expect((await liveData('MAPI')).ohlc.length).toBe(3); expect(bundles(once).length).toBe(2);
    const twice = await service({ busy:9 });
    expect((await liveData('MAPI').catch(e => e)).status).toBe(503); expect(bundles(twice).length).toBe(2);
  });
});

describe('the trade flow, asked when an indicator reads it (ERRORS M1406, M1401)', () => {
  /* the service above plus its trade_flow answers, in turn: an HTTP status, 'none' (no file), 'locked', or a file */
  async function withTrade(turns: (number | 'none' | 'locked' | 'file')[]) {
    await service(); const base = fetch, doc = await gz({ schema_version:1, dataset:'trade_flow', ticker:'MAPI', year:2026, columns:['d', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'], d:D, bv:[1, 2, 3], sv:[3, 2, 1], bl:[1, 1, 1], sl:[1, 1, 1], bf:[1, null, 1], sf:[1, 1, 1] });
    const sha = await sha256Hex(doc); let asked = 0;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url === 'https://bucket.test/trade') return new Response(doc.slice());
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      if (url !== OPENING_URL || !body?.datasets?.includes('trade_flow')) return base(url, init);
      const t = turns[Math.min(asked++, turns.length - 1)];
      if (typeof t === 'number') return Response.json({ error:'x' }, { status:t });
      return Response.json({ ticker:'MAPI', datasets:{ trade_flow:t === 'locked' ? { locked:true, capability:'terminal.dataset:trade_flow' } : { data_through:D[2], files:t === 'file' ? [{ year:'2026', url:'https://bucket.test/trade', sha256:sha, bytes:doc.byteLength, rows:3 }] : [] } } });
    });
    return { M:await liveData('MAPI'), asked:() => asked };
  }
  const why = async (p: Promise<unknown>) => (await p.then(() => null, e => e))?.constructor?.name;
  it('a read that failed is told apart from "nothing published" and is asked again; the rows come then', async () => {
    const { M, asked } = await withTrade([429, 429, 'file']);
    const first = await M.loadTradeFlow!().catch(e => e);
    expect(first).toBeInstanceOf(Error); expect(first.constructor.name).not.toBe('NotPublished');
    let rows: any = null; for (let k = 0; k < 4 && !rows; k++) rows = await M.loadTradeFlow!().catch(() => null);
    expect(rows.map((r: any) => [r.d, r.bv, r.bf])).toEqual([[D[0], 1, 1], [D[1], 2, null], [D[2], 3, 1]]);
    const n = asked(); await M.loadTradeFlow!(); expect(asked()).toBe(n);            // read once: kept
  });
  it('no file, and a data service that does not know the dataset, are "not published" and are not asked again', async () => {
    for (const t of ['none', 400] as const) { const { M, asked } = await withTrade([t]);
      expect(await why(M.loadTradeFlow!()), String(t)).toBe('NotPublished'); const n = asked();
      expect(await why(M.loadTradeFlow!())).toBe('NotPublished'); expect(asked()).toBe(n) }
  });
  it('a timeframe changed in place asks it no second time; a load of the page does (ERRORS M1406, A5-F2)', async () => {
    const { M, asked } = await withTrade(['file']); const rows = await M.loadTradeFlow!(); expect(asked()).toBe(1);
    const W = await liveData('MAPI', 'W' as any, 'yield', true); expect(await W.loadTradeFlow!()).toBe(rows); expect(asked()).toBe(1);
    const D2 = await liveData('MAPI'); await D2.loadTradeFlow!(); expect(asked()).toBe(2);
  });
  it('a locked dataset says so', async () => { const { M } = await withTrade(['locked']); expect(await why(M.loadTradeFlow!())).toBe('LockedData') });
});

describe('the shell sends what this tab asked last (UD601 step 2)', () => {
  it('the page keeps its request; sent again by the shell it is not asked a second time', async () => {
    const kept = framed(), asked = await service();
    await liveData('MAPI');
    const ask = keptAsk(kept.get(OPENING_KEY) ?? null, 't1a2b', 'MAPI')!;
    expect(JSON.parse(ask.body)).toEqual(bundles(asked)[0].body);
    asked.length = 0;
    askOpening(ask, 't');
    expect((await liveData('MAPI')).ohlc.map(b => b.close)).toEqual(C);
    expect(asked.length).toBe(1);                              // the shell's own request, no other
  });
  it('another ticker or timeframe than the kept one: the page asks itself', async () => {
    const kept = framed(), asked = await service();
    await liveData('MAPI'); const ask = keptAsk(kept.get(OPENING_KEY)!, 't1a2b')!; asked.length = 0;
    askOpening(ask, 't');
    await liveData('BBCA');
    expect(bundles(asked).map(a => a.body.ticker)).toEqual(['MAPI', 'BBCA']);
    asked.length = 0; askOpening(ask, 't');
    await liveData('MAPI', '15m' as any);
    expect(bundles(asked).map(a => a.body.timeframe ?? null)).toEqual([null, '15m']);
    expect(JSON.parse(keptAsk(kept.get(OPENING_KEY)!, 't1a2b')!.body).timeframe).toBe('15m');
  });
  it('a refused early request is nobody\'s: the page asks itself', async () => {
    framed(); const asked = await service({ busy:1 });
    askOpening({ body:JSON.stringify({ ticker:'MAPI', datasets:['price', 'broker', 'events', 'yield'], packs:true, references:LISTS }), reads:[] }, 't');
    expect((await liveData('MAPI')).ohlc.length).toBe(3);
    expect(bundles(asked).length).toBe(2);
  });
  it('a timeframe switched in place is what the next opening asks', async () => {
    const kept = framed(); await service();
    await liveData('MAPI'); await liveData('MAPI', '1h' as any, 'yield', true);
    expect(JSON.parse(keptAsk(kept.get(OPENING_KEY)!, 't1a2b')!.body)).toMatchObject({ timeframe:'1h', references:[...LISTS] });
  });
  it('one taker, the same text only, and not after HOLD_MS', async () => {
    const f = (async () => new Response('{}')) as any; let at = 1_000; const now = () => at, a = { body:'a', reads:['/api/v1/alerts'] };
    for (const what of ['a', '/api/v1/alerts']) {
      askOpening(a, 't', f, now); expect(takeOpening('b', null, now)).toBeNull();
      expect(await (await takeOpening(what, null, now)!)!.text()).toBe('{}'); expect(takeOpening(what, null, now)).toBeNull();
      askOpening(a, 't', f, now); at += HOLD_MS + 1; expect(takeOpening(what, null, now)).toBeNull();
      at = 1_000; askOpening(a, 't', f, now); dropOpening(); expect(takeOpening(what, null, now)).toBeNull();
    }
  });
  it('a request ends with its taker, with the account, and when nobody took it by HOLD_MS (a stream would stay open)', () => {
    vi.useFakeTimers();
    try {
      const signals: Record<string, AbortSignal> = {}, f = ((url: string, init: RequestInit) => { signals[url] = init.signal!; return new Promise(() => {}) }) as any;
      const ask = { body:'a', reads:['/api/v1/live/bars?tf=D', '/api/v1/alerts'] }, over = () => ask.reads.map(u => signals[u].aborted);
      askOpening(ask, 't', f); const taker = new AbortController(); takeOpening(ask.reads[0], taker.signal);
      expect(over()).toEqual([false, false]); taker.abort(); expect(over()).toEqual([true, false]);
      dropOpening(); expect(over()).toEqual([true, true]);
      askOpening(ask, 't', f); takeOpening(ask.reads[0]); vi.advanceTimersByTime(HOLD_MS + 200);
      expect(over()).toEqual([false, true]);                 // taken: the page's own, whatever its age
    } finally { vi.useRealTimers() }
  });
  it('ERRORS M1145: when the Terminal\'s opening is over, a read the shell sent that the page did not ask is ended; so is the answer to a /bundle text the page no longer asks', () => {
    const kept = framed(), signals: Record<string, AbortSignal> = {}, f = ((url: string, init: RequestInit) => { signals[String(init.body ?? url)] = init.signal!; return new Promise(() => {}) }) as any;
    const ask = { body:JSON.stringify({ ticker:'MAPI', timeframe:'D' }), reads:['/api/v1/live/bars?tf=D', '/api/v1/alerts', '/api/v1/terminal/drawings'] };
    kept.set(OPENING_KEY, withAsk(null, 't1a2b', ask));
    const over = () => [ask.body, ...ask.reads].map(k => signals[k].aborted);
    askOpening(ask, 't', f);
    noteReads(); readAhead(ask.reads[0]); readAhead('/api/v1/alerts/settings');   // the page asks the bars and something new, not the other two
    expect(over()).toEqual([false, false, false, false]);
    keepAsk(JSON.stringify({ ticker:'MAPI', timeframe:'1h' }));                    // and another /bundle than the kept one
    expect(over()).toEqual([true, false, false, false]);
    keepReads();
    expect(over()).toEqual([true, false, true, true]);                             // the taken read is the page's own
    expect(keptAsk(kept.get(OPENING_KEY)!, 't1a2b')!.reads).toEqual([ask.reads[0], '/api/v1/alerts/settings']);
  });
  it('each tab keeps its own, the newest eight; a ticker the tab does not name is no match', () => {
    let raw: string | null = null;
    for (let i = 0; i < 10; i++) raw = withAsk(raw, `t${i}`, { body:JSON.stringify({ ticker:`T${i}` }) });
    expect(JSON.parse(raw!).asks.map((a: string[]) => a[0])).toEqual(['t9', 't8', 't7', 't6', 't5', 't4', 't3', 't2']);
    expect(keptAsk(raw, 't9', 'T9')).toEqual({ body:'{"ticker":"T9"}', reads:[] });
    raw = withAsk(raw, 't9', { reads:['/api/v1/alerts', '/api/v1/alerts', 'https://elsewhere.test/api/v1/x', '//elsewhere.test/api/', 7 as any] });
    expect(keptAsk(raw, 't9', 'T9')).toEqual({ body:'{"ticker":"T9"}', reads:['/api/v1/alerts'] });   // this site's own reads, once
    expect([keptAsk(raw, 't9', 'BBCA'), keptAsk(raw, 't1'), keptAsk('{', 't9'), keptAsk(null, 't9'), keptAsk('{"v":1,"asks":[["t9","no json"]]}', 't9')]).toEqual([null, null, null, null, null]);
  });
  it('the write token of the asking session is kept with the asks, only a token\'s text, until another session asks', () => {
    const T = 'a1'.repeat(32), body = '{"ticker":"MAPI"}';
    let raw = withAsk(null, 't1', { body }, T);
    expect(keptToken(raw)).toBe(T);
    raw = withAsk(raw, 't2', { reads:['/api/v1/alerts'] }); expect(keptToken(raw)).toBe(T);          // the reads of the same opening
    raw = withAsk(raw, 't1', { body }, 'b2'.repeat(32)); expect(keptToken(raw)).toBe('b2'.repeat(32));
    for (const bad of ['', 'short', 'x\r\nEvil: 1'.padEnd(40, 'x'), 'a'.repeat(201)]) expect(keptToken(withAsk(null, 't1', { body }, bad))).toBe('');
    expect([keptToken(null), keptToken('{'), keptToken('{"token":7}'), keptToken('{"v":1,"asks":[]}')]).toEqual(['', '', '', '']);
  });
  it('outside the shell nothing is kept or taken', () => {
    const alone: any = { localStorage:{ getItem:() => null, setItem:vi.fn() }, location:{ origin:'x' } }; alone.parent = alone;
    keepAsk('{"ticker":"MAPI"}', alone);
    expect([ownTab(alone), fromShell('a', null, alone), alone.localStorage.setItem.mock.calls.length]).toEqual([null, null, 0]);
    const other = { ...alone, parent:{ get location() { throw new Error('another origin') } } };
    expect(ownTab(other)).toBeNull();
  });
});

describe('the account\'s reads of an opening (UD601 steps 2 and 4)', () => {
  const LIST = { alerts:[], held:0, unread:0, limits:{} };
  /* an EDGE that answers every read, and what was asked of it */
  function account() {
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url);
      return url === '/api/v1/auth/session' ? Response.json({ csrf_token:'t' }) : Response.json(url.endsWith('/settings') ? { settings:{} } : LIST);
    });
    return asked;
  }
  const reads = (asked: string[]) => asked.filter(u => u !== '/api/v1/auth/session');
  const opening = async () => { noteReads(); edge.ahead = { take:readAhead, refused:readRefused }; alertsApi.prime(); await Promise.all([alertsApi.list(), alertsApi.settings(), alertsApi.list()]); await alertsApi.settings(); keepReads(); endOpeningReads() };
  afterEach(() => { edge.ahead = null; endOpeningReads(); alertsApi.fresh() });

  it('one read serves every part that asks while the page is built; once it is shown the next one asks again', async () => {
    framed(); const asked = account();
    await opening();
    expect(reads(asked)).toEqual(['/api/v1/alerts', '/api/v1/alerts/settings']);
    await alertsApi.list();
    expect(reads(asked).length).toBe(3);
  });
  it('what an opening read is what the shell sends at the next, and the page asks none of it again', async () => {
    const kept = framed(), asked = account(); keepAsk('{"ticker":"MAPI"}');
    await opening();
    const ask = keptAsk(kept.get(OPENING_KEY)!, 't1a2b', 'MAPI')!;
    expect(ask.reads).toEqual(['/api/v1/alerts', '/api/v1/alerts/settings']);
    asked.length = 0; askOpening(ask, 't');
    const shell = copyOpening('/api/v1/alerts')!;            // the shell's own unread count reads the same answer
    await opening();
    expect(await (await shell)!.json()).toEqual(LIST);
    expect(reads(asked).sort()).toEqual([OPENING_URL, '/api/v1/alerts', '/api/v1/alerts/settings'].sort());
    expect(keptAsk(kept.get(OPENING_KEY)!, 't1a2b')).toEqual(ask);
  });
  it('a read the site refused is not sent ahead at the next opening', async () => {
    const kept = framed(); keepAsk('{"ticker":"MAPI"}');
    vi.stubGlobal('fetch', async (url: string) => url === '/api/v1/auth/session' ? Response.json({ csrf_token:'t' }) : url.endsWith('/settings') ? Response.json({ error:{ code:'NOT_FOUND' } }, { status:404 }) : Response.json(LIST));
    noteReads(); edge.ahead = { take:readAhead, refused:readRefused }; alertsApi.prime();
    await alertsApi.list(); await alertsApi.settings().catch(() => {}); keepReads();
    expect(keptAsk(kept.get(OPENING_KEY)!, 't1a2b')!.reads).toEqual(['/api/v1/alerts']);
  });
  it('a write, or EDGE saying that an alert fired, during the opening: the next read is a new one', async () => {
    framed(); const asked = account();
    noteReads(); alertsApi.prime(); await alertsApi.list(); alertsApi.fresh(); await alertsApi.list();
    expect(reads(asked).filter(u => u === '/api/v1/alerts').length).toBe(2);
  });
  it('a timeframe changed in place takes the place of the one kept; what the opening did not ask is not added', () => {
    const kept = framed(); keepAsk('{"ticker":"MAPI"}');
    noteReads(); readAhead('/api/v1/live/bars?tf=D&tickers=MAPI'); readAhead('/api/v1/alerts'); keepReads();
    noteReads(); readAhead('/api/v1/live/bars?tf=15m&tickers=MAPI'); readAhead('/api/v1/alerts/telegram'); keepAgain();
    expect(keptAsk(kept.get(OPENING_KEY)!, 't1a2b')!.reads).toEqual(['/api/v1/live/bars?tf=15m&tickers=MAPI', '/api/v1/alerts']);
    readAhead('/api/v1/x');                                  // after the opening nothing is noted
    keepReads();
    expect(keptAsk(kept.get(OPENING_KEY)!, 't1a2b')!.reads.length).toBe(2);
  });
});
