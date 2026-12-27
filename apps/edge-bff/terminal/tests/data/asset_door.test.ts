/* EXEC-CRYPTO-PAGES T2 (the user's go 2026-12-25, "Go langkah 3"): an instrument of the asset door (a coin first) in the
   Terminal's data layer. What the page reads of it comes from its data (the asset list, its /bundle answer's `instrument`),
   never from the name of its class: the second class here (METAL) is made up to show that. fetch is answered here: the
   session, the catalog route, terminal-api's /reference and /bundle, and the files; vitest runs without Worker, so live.ts
   reads the files on the page. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ASSET_CODE, IDX_CODE, codeText, isAssetCode, isInstrumentCode } from '../../../shared/instrument-code';
import { isTimeframe, minutesTf, isYearDefault, periodsPerYear, tfSeconds, tfText } from '../../src/data/timeframe';
import { parseInterval } from '../../src/app/grid/interval';
import { cssText } from '../../src/app/context';
import { rankInstruments } from '../../src/data/searchRank';
import { priceText, roomiest, widestPriceText } from '../../src/data/priceFormat';
import { onIntradayCandles } from '../../src/app/drawings';
import { faceOf, tabSymbol } from '../../src/app/tab';
import { sha256Hex } from '../../src/data/rack';
// @ts-expect-error node builtins have no types in this project (the test runs in node)
import { readFileSync } from 'node:fs';

const gz = async (doc: unknown) => new Uint8Array(await new Response(new Blob([JSON.stringify(doc)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
const sha = sha256Hex;
const days = (n: number) => Array.from({ length:n }, (_, k) => `2026-10-${String(k + 1).padStart(2, '0')}`);
const priceDoc = (ticker: string, closes: number[]) => ({ schema_version:1, dataset:'price-pack', ticker, columns:['d', 'o', 'h', 'l', 'c', 'v'],
  d:days(closes.length), o:closes, h:closes, l:closes, c:closes, v:closes.map(() => 1000) });
const columnar = (cols: string[], rows: unknown[][]) => ({ columns:cols, ...Object.fromEntries(cols.map((c, k) => [c, rows.map(r => r[k])])) });

const TICKERS = columnar(['ticker', 'name', 'type', 'sector'], [['MAPI', 'Mitra Adiperkasa', 'stock', 'Consumer'], ['LINK', 'Link Net', 'stock', 'Infrastructures'], ['IHSG', 'Composite', 'index', null]]);
const ASSET_COLUMNS = ['ticker', 'name', 'type', 'market', 'symbol', 'venue', 'pair', 'quote', 'calendar', 'categories', 'rank', 'first', 'last', 'timeframes', 'price_decimals'];
const asset = (t: string, name: string, market: string, symbol: string, venue: string, quote: string, rank: number, decimals: number | null = null) =>
  [t, name, t.split(':')[0].toLowerCase(), market, symbol, venue, symbol + quote, quote, '24/7 UTC', [], rank, '2024-01-01', '2026-10-05', ['30m', '1h'], decimals];
const ASSETS = columnar(ASSET_COLUMNS, [asset('CRYPTO:BTC', 'Bitcoin', 'Crypto', 'BTC', 'Binance', 'USDT', 1), asset('CRYPTO:PEPE', 'Pepe', 'Crypto', 'PEPE', 'Binance', 'USDT', 2, 8),
  asset('CRYPTO:LINK', 'Chainlink', 'Crypto', 'LINK', 'Bybit', 'USDT', 3), asset('METAL:XAU', 'Gold', 'Metals', 'XAU', 'OANDA', 'USD', 1)]);
const MARKET = { timezone:'UTC', utc_offset_seconds:0, days_per_year:365, days_per_week:7 };
const BTC = { ticker:'CRYPTO:BTC', symbol:'BTC', name:'Bitcoin', pair:'BTCUSDT' };
const instrument = (symbol: string, market: string, benchmark: unknown, quote = 'USDT', venue = 'Binance') =>
  ({ asset_class:'X', symbol, name:symbol, venue, pair:symbol + quote, quote, calendar:'24/7 UTC', market:{ name:market, ...MARKET }, benchmark });
const INSTRUMENTS: Record<string, unknown> = { 'CRYPTO:BTC':instrument('BTC', 'Crypto', null), 'CRYPTO:PEPE':instrument('PEPE', 'Crypto', BTC),
  'CRYPTO:LINK':instrument('LINK', 'Crypto', BTC, 'USDT', 'Bybit'), 'METAL:XAU':instrument('XAU', 'Metals', null, 'USD', 'OANDA') };
const CLOSES: Record<string, number[]> = { MAPI:[800, 810, 820], IHSG:[7000, 7100, 7200], 'CRYPTO:BTC':[90000, 91000, 92000, 93000, 94000], 'CRYPTO:PEPE':[.0000040, .0000041, .0000042, .0000043, .0000044],
  'CRYPTO:LINK':[12, 12.4, 12.8, 13, 13.2], 'METAL:XAU':[4400, 4410, 4420, 4430, 4440] };

/* EDGE and terminal-api as the page sees them. `capabilities`: the session's; `datasets`: what the catalog route lists for a
   principal without '*'; `holds`: whether terminal-api serves the asset shelf to it (else 403, as on the live site);
   `instruments`: the manifest's instrument block per asset (to take one away); `live`: the bars of edge-bff's live stream (a
   snapshot of the asked tickers; without it the site has no stream, 404) */
async function world(o: { capabilities: string[]; datasets?: string[]; holds?: boolean; instruments?: Record<string, unknown>; live?: any[]; missing?: Set<string> }) {
  vi.resetModules();
  const files: Record<string, Uint8Array> = {}, asked: string[] = [], bundles: any[] = [];
  const put = async (url: string, doc: unknown) => { const b = await gz(doc); files[url] = b; return { url, sha256:await sha(b), bytes:b.byteLength, rows:1 } };
  const holds = o.holds ?? true, shelf = (n: string) => n === 'assets' || n === 'asset_logos';
  const refs: Record<string, unknown> = { tickers:TICKERS, brokers:columnar(['code', 'name', 'type'], []), logos:columnar(['ticker', 'sha256'], []),
    fixed_income:columnar(['ticker', 'name', 'country'], [['ID10Y', 'Indonesia 10Y', 'Indonesia']]), assets:ASSETS, asset_logos:columnar(['ticker', 'sha256'], [['CRYPTO:BTC', 'a'.repeat(64)]]) };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers:{ 'Content-Type':'application/json' } });
  const NO = { error:{ code:'FORBIDDEN', message:'no', details:{ capability:'terminal.dataset:assets' } } };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u === '/api/v1/auth/session') return json({ authenticated:true, login:'a', owner_key:'u_1', csrf_token:'t', access:{ plan:'x', role:'user', status:'active', mfa_ok:true, seed:false,
      owner_key:'u_1', next:null, version:'db-0123456789ab', capabilities:o.capabilities, limits:{} } });
    const cat = /^\/api\/v1\/catalog\/(.+)$/.exec(u);
    if (cat) return json({ kind:cat[1], entries:(cat[1] === 'dataset' ? o.datasets || [] : []).map(id => ({ id, stage:'lab' })) });
    const stream = /^\/api\/v1\/live\/bars\?tf=(\w+)&tickers=(.+)$/.exec(u);
    if (stream) asked.push(`live ${stream[1]} ${decodeURIComponent(stream[2])}`);
    if (stream && o.live) {
      const names = decodeURIComponent(stream[2]).split(','), bars = o.live.filter(b => b.tf === stream[1] && names.includes(b.t));
      const text = `event: snapshot\ndata: ${JSON.stringify({ tf:stream[1], bars, delay_s:Object.fromEntries(names.map(t => [t, 0])), worker:{}, live:true })}\n\n`;
      return new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(text)) } }), { status:200, headers:{ 'Content-Type':'text/event-stream' } });
    }
    const ref = /^\/api\/terminal\/v1\/reference\/(\w+)$/.exec(u);
    if (ref) { asked.push(`reference ${ref[1]}`); return shelf(ref[1]) && !holds ? json(NO, 403) : json(await put(`https://bucket.test/ref/${ref[1]}`, refs[ref[1]])) }
    if (u === '/api/terminal/v1/bundle') {
      const body = JSON.parse(String(init!.body)); bundles.push(body); asked.push(`bundle ${body.ticker}`);
      if (isAssetCode(body.ticker) && !holds) return json(NO, 403);
      const closes = CLOSES[body.ticker]; if (!closes) return json({ error:'not_found' }, 404);
      const datasets: Record<string, unknown> = {};
      for (const d of body.datasets) datasets[d] = d === 'price' ? { data_through:'2026-10-05', files:[{ ...(await put(`https://bucket.test/${body.ticker}/price`, priceDoc(body.ticker, closes))), pack:'price' }] } : { files:[], data_through:null };
      const references = body.references ? Object.fromEntries(await Promise.all(body.references.map(async (n: string) =>
        [n, shelf(n) && !holds ? { unavailable:true } : await put(`https://bucket.test/ref/${n}`, refs[n])]))) : undefined;
      const inst = (o.instruments || INSTRUMENTS)[body.ticker];
      return json({ ticker:body.ticker, datasets, ...(isAssetCode(body.ticker) ? { kind:'asset', instrument:inst, timeframes:{ '30m':{ rows:10 }, '1h':{ rows:5 } } } : {}), ...(references ? { references } : {}) });
    }
    if (o.missing?.has(u)) return json({}, 404);
    if (files[u]) return new Response(files[u].slice());
    return json({}, 404);
  });
  const { liveData, LISTS, ASSET_LISTS } = await import('../../src/data/live');
  return { liveData, LISTS, ASSET_LISTS, asked, bundles };
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() });

describe('the code of an instrument (shared/instrument-code.ts)', () => {
  it('is the rule of catalog/instrument_codes.json, and no code is both', () => {
    const rule = JSON.parse(readFileSync(new URL('../../../catalog/instrument_codes.json', import.meta.url), 'utf8'));
    expect([IDX_CODE.source, ASSET_CODE.source]).toEqual([rule.idx, rule.asset]);
    for (const ok of ['BBRI', 'IHSG', 'ID10Y', 'A', 'CRYPTO:BTC', 'METAL:XAU', 'CRYPTO:CMC90001', 'CRYPTO:1INCH']) expect(isInstrumentCode(ok), ok).toBe(true);
    for (const bad of ['', 'bbri', 'crypto:BTC', 'CRYPTO:', ':BTC', 'C:BTC', 'CRYPTO:BTC:X', 'CRYPTO:btc', 'ABCDEFGHIJKLM', 'BB RI', null, 7]) expect(isInstrumentCode(bad), String(bad)).toBe(false);
    expect([isAssetCode('LINK'), isAssetCode('CRYPTO:LINK')]).toEqual([false, true]);
    expect([codeText('CRYPTO:BTC'), codeText('BBRI')]).toEqual(['BTC', 'BBRI']);
  });
  it('is what a tab\'s address and the drawings\' requests take', () => {
    expect([tabSymbol('?in=edge&s=CRYPTO:PEPE'), tabSymbol('?s=crypto:pepe'), tabSymbol('?s=bbri'), tabSymbol('?s=CRYPTO:'), tabSymbol('?s=A B')]).toEqual(['CRYPTO:PEPE', 'CRYPTO:PEPE', 'BBRI', null, null]);
    const api = readFileSync(new URL('../../src/data/drawingsApi.ts', import.meta.url), 'utf8');
    expect(api).toMatch(/export const TICKER = \{ test:\(s: string\) => isInstrumentCode\(s\) \};/);
  });
});

describe('a holder of everything (the beta\'s owner) opens a coin', () => {
  it('in one /bundle with the asset lists, and the page\'s facts are the instrument\'s own data', async () => {
    const w = await world({ capabilities:['*'] });
    const M = await w.liveData('CRYPTO:PEPE');
    // the opening's one request asks the stock lists and the shelf's; nothing is asked by its own route
    expect(w.bundles[0].references).toEqual([...w.LISTS, ...w.ASSET_LISTS]);
    expect(w.asked.filter(a => a.startsWith('reference'))).toEqual([]);
    expect(M.symbol).toBe('CRYPTO:PEPE');
    expect(M.market).toEqual({ name:'Crypto', label:'PEPEUSDT', venue:'Binance', pair:'PEPEUSDT', quote:'USDT', unit:'PEPE', priceDecimals:null, timezone:'UTC', utcOffsetSeconds:0, daysPerYear:365, daysPerWeek:7,
      benchmark:{ ticker:'CRYPTO:BTC', label:'BTCUSDT', name:'Bitcoin', pair:'BTCUSDT' } });
    // no broker or events data: no Flow input at all (as a bond), no events rail
    expect([M.later, M.noEvents, M.fixedIncome, M.algo]).toEqual([undefined, true, undefined, undefined]);
    expect(M.timeframes).toEqual(['30m', '1h']);
    expect(M.ohlc.map(b => b.close)).toEqual(CLOSES['CRYPTO:PEPE']);
    expect([M.isAsset!('CRYPTO:BTC'), M.isAsset!('MAPI'), M.isBond!('CRYPTO:BTC')]).toEqual([true, false, false]);
    expect(await M.logosLater).toEqual({ 'CRYPTO:BTC':'a'.repeat(12) });
  });
  it('lists every market\'s instruments with its market, its exchange and what a person reads for it', async () => {
    const M = await (await world({ capabilities:['*'] })).liveData('CRYPTO:PEPE');
    const row = (t: string) => M.instruments.find(r => r[0] === t);
    expect(row('CRYPTO:PEPE')).toEqual(['CRYPTO:PEPE', 'Pepe', 'Crypto', 0, { market:'Crypto', group:'Crypto', place:'Binance', label:'PEPEUSDT', symbol:'PEPE', decimals:8 }]);
    expect(row('METAL:XAU')![4]).toEqual({ market:'Metals', group:'Metals', place:'OANDA', label:'XAUUSD', symbol:'XAU' });
    expect(row('MAPI')![4]).toEqual({ market:'IDX · Equity', group:'IDX' });
    expect(row('ID10Y')![4]).toEqual({ market:'Fixed income', group:'Fixed income', place:'Indonesia' });
    // the search's choices: the exchange's own, each asset class as its data names it, the bonds
    expect(M.markets).toEqual(['IDX', 'Crypto', 'Metals', 'Fixed income']);
    // a coin and a stock that share a symbol are two instruments
    expect([row('LINK')![1], row('CRYPTO:LINK')![1]]).toEqual(['Link Net', 'Chainlink']);
  });
  it('compares it with the benchmark its market names, read from the shelf; the benchmark itself and a class without one are compared with nothing', async () => {
    let w = await world({ capabilities:['*'] });
    let M = await w.liveData('CRYPTO:PEPE');
    const series = await M.loadIhsg!();
    expect(series.map(p => p.value)).toEqual(CLOSES['CRYPTO:BTC']);
    expect(w.asked).toContain('bundle CRYPTO:BTC');
    expect(w.asked).not.toContain('bundle IHSG');
    for (const own of ['CRYPTO:BTC', 'METAL:XAU']) {
      w = await world({ capabilities:['*'] }); M = await w.liveData(own);
      expect([own, M.loadIhsg, M.market!.benchmark]).toEqual([own, undefined, null]);
    }
    expect(M.market).toMatchObject({ name:'Metals', label:'XAUUSD', quote:'USD', venue:'OANDA' });
  });
  it('does not draw an asset whose manifest says nothing of its market, and says so', async () => {
    const w = await world({ capabilities:['*'], instruments:{ ...INSTRUMENTS, 'CRYPTO:PEPE':{ symbol:'PEPE', quote:'USDT' } } });
    const e = await w.liveData('CRYPTO:PEPE').catch(x => x);
    expect(e.message).toBe("PEPEUSDT cannot be shown yet: its market's days and clock are not published.");
  });
  it('keeps a stock\'s page as it was: IHSG, broker data, no market', async () => {
    const w = await world({ capabilities:['terminal.view'], datasets:['price', 'broker', 'events'] });
    const M = await w.liveData('MAPI');
    expect([M.market, M.noEvents, typeof M.loadIhsg, !!M.later]).toEqual([undefined, undefined, 'function', true]);
    expect((await M.loadIhsg!()).map(p => p.value)).toEqual(CLOSES.IHSG);
  });
});

describe('who reads the asset shelf', () => {
  it('a plan that holds the data set asks the lists by their own route, after its catalog is read', async () => {
    const w = await world({ capabilities:['terminal.view'], datasets:['price', 'assets'] });
    const M = await w.liveData('MAPI');
    expect(w.bundles[0].references).toEqual([...w.LISTS]);                  // the opening's request is every account's
    expect(w.asked.filter(a => a.startsWith('reference')).sort()).toEqual(['reference asset_logos', 'reference assets']);
    expect(M.instruments.some(r => r[0] === 'CRYPTO:BTC')).toBe(true);
  });
  it('a principal without it asks nothing of the shelf, and a remembered coin opens the stock with a line that says why', async () => {
    const w = await world({ capabilities:['terminal.view'], datasets:['price'], holds:false });
    const M = await w.liveData('CRYPTO:PEPE');
    expect(w.asked.filter(a => /asset/.test(a))).toEqual([]);
    expect(w.asked.filter(a => a === 'bundle CRYPTO:PEPE')).toHaveLength(1);    // the remembered ticker's one request, refused
    expect([M.symbol, M.note, M.markets]).toEqual(['MAPI', 'PEPE is not a ticker in EDGE; showing MAPI.', ['IDX', 'Fixed income']]);
    expect(M.instruments.some(r => isAssetCode(r[0]))).toBe(false);
  });
  it('a holder of everything on a site whose shelf is closed (the live site) opens the stock too', async () => {
    const w = await world({ capabilities:['terminal.view', 'terminal.multichart'], datasets:['price'], holds:false });
    const M = await w.liveData('CRYPTO:BTC');
    expect([M.symbol, M.market]).toEqual(['MAPI', undefined]);
  });
});

describe('the market\'s own days, prices and words', () => {
  it('a daily chart\'s year is the market\'s trading days; the exchange\'s stays 252', () => {
    expect([periodsPerYear('D'), periodsPerYear('D', undefined, 365), periodsPerYear('W', undefined, 365), periodsPerYear('M', undefined, 365)]).toEqual([252, 365, 52, 12]);
    expect([periodsPerYear('1h', 8760, 365), periodsPerYear('1h', undefined, 365), periodsPerYear('1h')]).toEqual([8760, 365, 252]);
    /* the default of an annualised figure (ERRORS M1408: worked out at every build, never written into the shared registry)
       takes the market's own days, and they are a default there, not a choice to keep */
    const ind = readFileSync(new URL('../../src/app/indicators.ts', import.meta.url), 'utf8');
    expect(ind).toContain("def:periodsPerYear((ctx.M.tf || 'D') as Timeframe, ctx.M.intraday?.barsPerYear, ctx.M.market?.daysPerYear), byTf:v => isYearDefault(v, ctx.M.yearBars, ctx.M.market?.daysPerYear)");
    expect([isYearDefault(365), isYearDefault(365, [], 365), isYearDefault(360, [], 365), isYearDefault(252, [], 365), isYearDefault(8760, [8760], 365)]).toEqual([false, true, false, true, true]);
  });
  it('the search ranks an asset by the symbol a person types, beside a stock of the same letters', () => {
    const rows = [['LINK', 'Link Net', 'Infrastructures', 0, { market:'IDX · Equity', group:'IDX' }], ['BTPS', 'Bank BTPN Syariah', 'Financials', 0, { market:'IDX · Equity', group:'IDX' }],
      ['CRYPTO:BTC', 'Bitcoin', 'Crypto', 0, { market:'Crypto', group:'Crypto', place:'Binance', label:'BTCUSDT', symbol:'BTC' }],
      ['CRYPTO:LINK', 'Chainlink', 'Crypto', 0, { market:'Crypto', group:'Crypto', place:'Bybit', label:'LINKUSDT', symbol:'LINK' }]] as any[];
    expect(rankInstruments(rows, 'btc').map(r => r[0])).toEqual(['CRYPTO:BTC']);
    expect(rankInstruments(rows, 'link').map(r => r[0])).toEqual(['LINK', 'CRYPTO:LINK']);          // both typed whole: the list's order
    expect(rankInstruments(rows, 'bt').map(r => r[0])).toEqual(['BTPS', 'CRYPTO:BTC']);
    expect(rankInstruments(rows, 'bybit').map(r => r[0])).toEqual(['CRYPTO:LINK']);
    expect(rankInstruments(rows, 'crypto').map(r => r[0])).toEqual(['CRYPTO:BTC', 'CRYPTO:LINK']);    // the market's name, not the code's class
  });
  it('the price axis is given the room of the instrument\'s longest price', () => {
    const bars = [{ high:.0000044, low:.0000011, close:.000004 }, { high:.0000041, low:.0000012, close:.000004 }];
    expect(widestPriceText(bars, 9)).toBe('0.000004400');
    expect(widestPriceText([{ high:10125, low:9875 }], 0)).toBe('10,125');
    expect(widestPriceText([{ close:7123.45 }], 2)).toBe(priceText(7123.45, 2));
    expect(widestPriceText([], 2)).toBe('');
  });
  it('a timeframe is whichever an instrument has: the grid, the interval box and a layout\'s summary keep no list of their own', () => {
    expect(['D', 'W', 'M', '5m', '30m', '2h', '4h'].every(isTimeframe)).toBe(true);
    expect(['', 'd', '1D', '30', 'm', '5x', null].some(isTimeframe)).toBe(false);
    expect(['5m', '15m', '30m', '1h', '4h', 'D', 'W', 'M', 'x'].map(tfSeconds)).toEqual([300, 900, 1800, 3600, 14400, 86400, 604800, 2678400, 0]);
    expect([5, 15, 30, 60, 90, 240].map(minutesTf)).toEqual(['5m', '15m', '30m', '1h', '90m', '4h']);
    expect([tfText('30m'), tfText('D'), tfText(''), tfText('zz')]).toEqual(['30M', 'D', '', '']);
    // the interval box asks the chosen chart which timeframes it has: a coin's 30M is one, a stock's is not
    const coin = (tf: string) => ['5m', '15m', '30m', '1h', '4h'].includes(tf), stock = (tf: string) => ['5m', '15m', '1h', '4h'].includes(tf);
    expect(parseInterval('30', coin)).toEqual({ tf:'30m', hint:'30 minutes' });
    expect(parseInterval('30', stock)).toEqual({ hint:'30 minutes · not available' });
    expect(parseInterval('30')).toEqual({ hint:'30 minutes · not available' });           // no chart to ask: the timeframes every IDX security has
    expect([parseInterval('60', coin).tf, parseInterval('1h', stock).tf, parseInterval('2h', coin).tf, parseInterval('0', coin).tf, parseInterval('1d', coin).tf]).toEqual(['1h', '1h', undefined, undefined, 'D']);
    for (const f of ['../../src/app/grid/coordinator.ts', '../../src/app/grid/index.ts', '../../src/app/grid/cell.ts', '../../src/app/layouts.ts'])
      expect(readFileSync(new URL(f, import.meta.url), 'utf8'), f).not.toMatch(/'15m'\s*:/);
    expect(cssText('A"B\\C')).toBe('A\\"B\\\\C');
  });
  it('a drawing\'s day without a candle starts where the market\'s day starts', () => {
    const point = (json: string) => JSON.parse(json)[0].points[0].time;
    const drawn = JSON.stringify([{ id:'d1', points:[{ time:'2026-10-09', price:1 }] }]);
    const keys = ['2026-10-01T00:00', '2026-10-01T01:00'];
    expect(point(onIntradayCandles(drawn, keys, '00:00'))).toBe(point(onIntradayCandles(JSON.stringify([{ id:'d1', points:[{ time:'2026-10-09', price:1 }] }]), ['2026-10-09T00:00'])));
    expect(point(onIntradayCandles(drawn, keys))).not.toBe(point(onIntradayCandles(drawn, keys, '00:00')));       // the exchange's 09:00, as before
  });
});

/* EXEC-CRYPTO-PAGES T3: the live candles of an instrument of the asset door, through the stream of every live price */
describe('a coin\'s live candles', () => {
  const day = (t: string, d: string, c: number) => { const b = Date.parse(d + 'T00:00:00Z') / 1000; return { tf:'D', t, b, o:c, h:c, l:c, c, v:5, st:'live', seq:b, p:b - 86400, e:b + 86400 } };
  const PEPE = [day('CRYPTO:PEPE', '2026-10-05', 9), day('CRYPTO:PEPE', '2026-10-06', .0000050), day('CRYPTO:PEPE', '2026-10-07', .0000051)];
  it('follow its stored days (the stored day wins), in one stream with what its market compares it with', async () => {
    const w = await world({ capabilities:['*'], live:[...PEPE, day('CRYPTO:BTC', '2026-10-06', 95000)] }), M = await w.liveData('CRYPTO:PEPE');
    expect(w.asked.filter(a => a.startsWith('live'))).toEqual(['live D CRYPTO:PEPE,CRYPTO:BTC']);
    expect(M.ohlc.slice(-3).map(b => [b.time, b.close])).toEqual([['2026-10-05', .0000044], ['2026-10-06', .0000050], ['2026-10-07', .0000051]]);
    expect([M.live!.tf, M.live!.storedLast, M.live!.bench]).toEqual(['D', '2026-10-05', 'CRYPTO:BTC']);
    // the benchmark's own live day is on its candles too, the last one kept on a day it has none
    expect((await M.live!.ihsg()).slice(-3).map(p => p.value)).toEqual([94000, 95000, 95000]);
  });
  it('are asked alone for the benchmark itself, and for a class without one', async () => {
    for (const own of ['CRYPTO:BTC', 'METAL:XAU']) {
      const w = await world({ capabilities:['*'], live:[] }), M = await w.liveData(own);
      expect([w.asked.filter(a => a.startsWith('live')), M.live!.bench]).toEqual([[`live D ${own}`], null]);
    }
  });
  it('a stock beside it is as it was: IHSG with it, WIB', async () => {
    const w = await world({ capabilities:['*'], live:[] }), M = await w.liveData('MAPI');
    expect([w.asked.filter(a => a.startsWith('live')), M.live!.bench]).toEqual([['live D MAPI,IHSG'], 'IHSG']);
  });
  it('are not asked without the live prices, nor by who holds the hourly candle only', async () => {
    for (const datasets of [['assets'], ['assets', 'live_hourly']]) {
      const w = await world({ capabilities:['terminal.view'], datasets, live:PEPE }), M = await w.liveData('CRYPTO:PEPE');
      expect([M.symbol, M.live, w.asked.filter(a => a.startsWith('live')), M.ohlc.at(-1)!.time]).toEqual(['CRYPTO:PEPE', undefined, [], '2026-10-05']);
    }
  });
});

/* ERRORS M1162: another instrument's intraday bars on the chart's candles, whatever the hours the two markets keep */
describe('an added instrument\'s intraday bars', () => {
  const row = (d: string, c: number) => ({ d, o:c, h:c, l:c, c, v:1 });
  it('stand at the candle of the same moment, and between two candles the last close before the candle holds', async () => {
    const { alignBars } = await import('../../src/data/live');
    const keys = ['2026-10-05T09:00', '2026-10-05T13:30', '2026-10-06T09:00'];
    // a 24-hour market's 4-hour bars, on the chart's clock: they never open when the stock's do
    const other = ['2026-10-05T07:00', '2026-10-05T11:00', '2026-10-05T15:00', '2026-10-05T23:00', '2026-10-06T07:00', '2026-10-06T11:00'].map((d, k) => row(d, 10 + k));
    expect(alignBars(keys, other).map(b => b.close)).toEqual([10, 11, 14]);
    // the same hours: bar for bar, a missing one holds the last close; nothing before the first bar
    expect(alignBars(keys, [row(keys[1], 5)]).map(b => [b.time, b.close])).toEqual([[keys[1], 5], [keys[2], 5]]);
    expect(alignBars(keys, keys.map((d, k) => row(d, k + 1))).map(b => b.close)).toEqual([1, 2, 3]);
    expect(alignBars(keys, [])).toEqual([]);
  });
});

/* UD714 (the user 2026-12-26: "kalau pairnya adalah BTCUSDT then we should display it as BTCUSDT", "kalau bisa decimal di samakan dengan
   yang ada di price feed"; ERRORS M1165, M1166) */
describe('an instrument is written as its exchange and its source write it', () => {
  const of = async (extra: Record<string, unknown>) => (await import('../../src/data/live')).marketOf('CRYPTO:UNI', { ...(instrument('UNI', 'Crypto', { ...BTC, pair:'BINANCE:BTCUSDT' }) as any), ...extra })!;
  it('its pair without the exchange, also from a manifest that writes it; its own symbol where there is no pair, or for what its volume counts', async () => {
    expect([(await of({})).label, (await of({ pair:'BINANCE:UNIUSDT' })).label, (await of({ pair:'BINANCE:UNIUSDT' })).pair, (await of({ pair:'' })).label]).toEqual(['UNIUSDT', 'UNIUSDT', 'UNIUSDT', 'UNI']);
    const m = await of({ symbol:'SANC', pair:'BYBIT:CLOUDUSDT' });           // a renamed coin: the pair its exchange has
    expect([m.label, m.unit, m.benchmark!.label, m.benchmark!.pair]).toEqual(['CLOUDUSDT', 'SANC', 'BTCUSDT', 'BTCUSDT']);
  });
  it('the decimals of the source, or null for none it gives and what is no count of decimals', async () => {
    const got = await Promise.all([3, 0, 13, null, undefined, '3', 2.5, -1, 16].map(async n => (await of({ price_decimals:n })).priceDecimals));
    expect(got).toEqual([3, 0, 13, null, null, null, null, null, null]);
  });
  it('the axis gets the room of the widest digits, not of the highest price\'s own', () => {
    const width = (d: string) => d === '1' ? 5 : d === '4' ? 8 : 7;
    expect(roomiest('50,311.17', width)).toBe('44,444.44');
    expect(roomiest('0.00000387', () => 7)).toBe('0.00000000');
  });
  it('its name, decimals and logo go to the tab of the EDGE shell; a stock\'s tab is written by the shell itself', () => {
    const M = { market:{ label:'UNIUSDT', priceDecimals:3 as number | null } };
    expect([faceOf(M), faceOf(M, 'ab12cd34ef56'), faceOf({ market:{ label:'NEWUSDT', priceDecimals:null } }), faceOf({}, 'ab12cd34ef56')])
      .toEqual([{ label:'UNIUSDT', decimals:3 }, { label:'UNIUSDT', decimals:3, logo:'ab12cd34ef56' }, { label:'NEWUSDT' }, null]);
  });
  it('a search finds it by its pair and by its own symbol, a renamed one too', () => {
    const rows = [['UNIC', 'Uni-Charm', 'Consumer', 0, { market:'IDX · Equity' }], ['CRYPTO:UNI', 'Uniswap', 'Crypto', 0, { market:'Crypto', label:'UNIUSDT', symbol:'UNI' }],
      ['CRYPTO:SANC', 'Sanctum', 'Crypto', 0, { market:'Crypto', label:'CLOUDUSDT', symbol:'SANC' }]] as any[];
    const first = (q: string) => rankInstruments(rows, q)[0]?.[0];
    expect([first('uni'), first('UNIUSDT'), first('sanc'), first('cloud'), first('unic')]).toEqual(['CRYPTO:UNI', 'CRYPTO:UNI', 'CRYPTO:SANC', 'CRYPTO:SANC', 'UNIC']);
  });
});

/* UD719, ERRORS M1173 (the user 2026-12-26: "ketika kita switch ke another ticker dan kita revisit the previous ticker, itu loadnya lebih cepat.
   Hampir sekejap ... bukan hanya untuk kripto, tapi juga untuk aset saham") */
describe('a ticker that was open in this page a moment ago', () => {
  const visits = async (w: Awaited<ReturnType<typeof world>>, t: string, again = true) => { const from = w.asked.length, M = await w.liveData(t, 'D', 'yield', again); return { M, asked:() => w.asked.slice(from) } };
  it('comes back from what the page kept, a stock and a coin alike; its opening is asked once, beside it', async () => {
    const w = await world({ capabilities:['*'] });
    const first = await visits(w, 'CRYPTO:PEPE', false); await visits(w, 'MAPI'); await visits(w, 'CRYPTO:BTC');
    for (const t of ['CRYPTO:PEPE', 'MAPI', 'CRYPTO:BTC', 'MAPI']) {
      const { M, asked } = await visits(w, t);
      expect(await M.recheck, t).toBe('same');
      expect([t, M.symbol, asked().filter(a => a.startsWith('bundle')), M.ohlc.map(b => b.close)]).toEqual([t, t, [`bundle ${t}`], CLOSES[t]]);
    }
    expect(first.M.recheck).toBeUndefined();                          // nothing kept: read as it always was
    expect((await visits(w, 'CRYPTO:PEPE', false)).M.recheck).toBeUndefined();    // a load of the page keeps nothing of the last
  });
  it('a newer publication, a new word for its market or a right that is gone is told; any other failure leaves what is drawn', async () => {
    const instruments: Record<string, any> = structuredClone(INSTRUMENTS), o = { capabilities:['*'], instruments, holds:true }, w = await world(o);
    await visits(w, 'CRYPTO:PEPE', false); await visits(w, 'MAPI');
    instruments['CRYPTO:PEPE'].venue = 'Bybit';
    const { M } = await visits(w, 'CRYPTO:PEPE');
    expect([M.market!.venue, await M.recheck]).toEqual(['Binance', 'changed']);
    const from = w.asked.length, N = await w.liveData('CRYPTO:PEPE', 'D', 'yield', true, true);          // main.ts liveRebuild: from that same answer
    expect([N.market!.venue, w.asked.slice(from).filter(a => a.startsWith('bundle'))]).toEqual(['Bybit', []]);
    await visits(w, 'MAPI');
    const closes = CLOSES['CRYPTO:PEPE']; delete CLOSES['CRYPTO:PEPE'];                                   // the data service knows it no more
    try { expect(await (await visits(w, 'CRYPTO:PEPE')).M.recheck).toBe('refused') } finally { CLOSES['CRYPTO:PEPE'] = closes }
  });
  it('a load of which a part could not be read is not kept: the next visit reads it again', async () => {
    const missing = new Set(['https://bucket.test/CRYPTO:PEPE/price']), w = await world({ capabilities:['*'], missing });
    await visits(w, 'MAPI', false);
    await expect(w.liveData('CRYPTO:PEPE', 'D', 'yield', true)).rejects.toThrow();
    missing.clear();
    const { M } = await visits(w, 'CRYPTO:PEPE');
    expect([M.recheck, M.ohlc.map(b => b.close)]).toEqual([undefined, CLOSES['CRYPTO:PEPE']]);
  });
  it('the benchmark is read once for the tickers compared with it', async () => {
    const w = await world({ capabilities:['*'] });
    for (const t of ['MAPI', 'CRYPTO:PEPE', 'MAPI', 'CRYPTO:LINK', 'MAPI']) await (await visits(w, t)).M.loadIhsg!();
    expect(w.asked.filter(a => a === 'bundle IHSG')).toHaveLength(1);
    expect(w.asked.filter(a => a === 'bundle CRYPTO:BTC')).toHaveLength(1);
  });
  it('keeps the two newest whatever they weigh, else a bounded number of a bounded weight', async () => {
    const { visitsToDrop, weigh } = await import('../../src/data/live');
    const kept = (n: number, b: number): [string, number][] => Array.from({ length:n }, (_, i) => [`t${i}`, b]);
    expect(visitsToDrop(kept(8, 1), 8, 100)).toEqual([]);
    expect(visitsToDrop(kept(10, 1), 8, 100).sort()).toEqual(['t0', 't1']);
    expect(visitsToDrop(kept(5, 40), 8, 100).sort()).toEqual(['t0', 't1', 't2']);
    expect(visitsToDrop(kept(3, 900), 8, 100)).toEqual(['t0']);
    expect(visitsToDrop(kept(3, 900), 1, 100, 1).sort()).toEqual(['t0', 't1']);    // a page nobody sees: the one in view
    const rows = Array.from({ length:1000 }, () => ({ d:'2026-12-10', c:1 }));
    expect(weigh(new Float64Array(1000))).toBe(8000);
    expect(weigh(rows)).toBeGreaterThan(30_000); expect(weigh(rows)).toBeLessThan(60_000);
    const loop: any = { a:1 }; loop.self = loop; expect(weigh(loop)).toBeLessThan(100);
  });
});
