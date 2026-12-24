/* EXEC UD559 steps 1 and 2 (ERRORS M1043; the user's go 2026-12-24: "Bangun semuanya"): an opening of the Terminal asks the data
   service once (the ticker's files and the reference lists in one /bundle), repeats a 503 once by itself, and takes the
   answer the EDGE shell asked for with the same text before the page ran (shared/opening-ask.ts). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LISTS, liveData } from '../../src/data/live';
import { sha256Hex } from '../../src/data/rack';
import { askOpening, dropOpening, fromShell, HOLD_MS, keepAsk, keptAsk, OPENING_KEY, OPENING_URL, ownTab, takeOpening, withAsk } from '../../../shared/opening-ask';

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

describe('an opening asks the data service once (M1043)', () => {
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

describe('the shell sends what this tab asked last (UD559 step 2)', () => {
  it('the page keeps its request; sent again by the shell it is not asked a second time', async () => {
    const kept = framed(), asked = await service();
    await liveData('MAPI');
    const text = keptAsk(kept.get(OPENING_KEY) ?? null, 't1a2b', 'MAPI')!;
    expect(JSON.parse(text)).toEqual(bundles(asked)[0].body);
    asked.length = 0;
    askOpening(text, 't');
    expect((await liveData('MAPI')).ohlc.map(b => b.close)).toEqual(C);
    expect(asked.length).toBe(1);                              // the shell's own request, no other
  });
  it('another ticker or timeframe than the kept one: the page asks itself', async () => {
    const kept = framed(), asked = await service();
    await liveData('MAPI'); const text = keptAsk(kept.get(OPENING_KEY)!, 't1a2b')!; asked.length = 0;
    askOpening(text, 't');
    await liveData('BBCA');
    expect(bundles(asked).map(a => a.body.ticker)).toEqual(['MAPI', 'BBCA']);
    asked.length = 0; askOpening(text, 't');
    await liveData('MAPI', '15m' as any);
    expect(bundles(asked).map(a => a.body.timeframe ?? null)).toEqual([null, '15m']);
    expect(JSON.parse(keptAsk(kept.get(OPENING_KEY)!, 't1a2b')!).timeframe).toBe('15m');
  });
  it('a refused early request is nobody\'s: the page asks itself', async () => {
    framed(); const asked = await service({ busy:1 });
    askOpening(JSON.stringify({ ticker:'MAPI', datasets:['price', 'broker', 'events', 'yield'], packs:true, references:LISTS }), 't');
    expect((await liveData('MAPI')).ohlc.length).toBe(3);
    expect(bundles(asked).length).toBe(2);
  });
  it('a timeframe switched in place is what the next opening asks', async () => {
    const kept = framed(); await service();
    await liveData('MAPI'); await liveData('MAPI', '1h' as any, 'yield', true);
    expect(JSON.parse(keptAsk(kept.get(OPENING_KEY)!, 't1a2b')!)).toMatchObject({ timeframe:'1h', references:[...LISTS] });
  });
  it('one taker, the same text only, and not after HOLD_MS', async () => {
    const f = (async () => new Response('{}')) as any; let at = 1_000; const now = () => at;
    askOpening('a', 't', f, now); expect(takeOpening('b', now)).toBeNull();
    expect(await (await takeOpening('a', now)!)!.text()).toBe('{}'); expect(takeOpening('a', now)).toBeNull();
    askOpening('a', 't', f, now); at += HOLD_MS + 1; expect(takeOpening('a', now)).toBeNull();
    at = 1_000; askOpening('a', 't', f, now); dropOpening(); expect(takeOpening('a', now)).toBeNull();
  });
  it('each tab keeps its own, the newest eight; a ticker the tab does not name is no match', () => {
    let raw: string | null = null;
    for (let i = 0; i < 10; i++) raw = withAsk(raw, `t${i}`, JSON.stringify({ ticker:`T${i}` }));
    expect(JSON.parse(raw!).asks.map((a: string[]) => a[0])).toEqual(['t9', 't8', 't7', 't6', 't5', 't4', 't3', 't2']);
    expect(keptAsk(raw, 't9', 'T9')).toBe('{"ticker":"T9"}');
    expect([keptAsk(raw, 't9', 'BBCA'), keptAsk(raw, 't1'), keptAsk('{', 't9'), keptAsk(null, 't9'), keptAsk('{"v":1,"asks":[["t9","no json"]]}', 't9')]).toEqual([null, null, null, null, null]);
  });
  it('outside the shell nothing is kept or taken', () => {
    const alone: any = { localStorage:{ getItem:() => null, setItem:vi.fn() }, location:{ origin:'x' } }; alone.parent = alone;
    keepAsk('{"ticker":"MAPI"}', alone);
    expect([ownTab(alone), fromShell('a', alone), alone.localStorage.setItem.mock.calls.length]).toEqual([null, null, 0]);
    const other = { ...alone, parent:{ get location() { throw new Error('another origin') } } };
    expect(ownTab(other)).toBeNull();
  });
});
