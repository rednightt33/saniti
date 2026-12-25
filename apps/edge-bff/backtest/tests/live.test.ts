/* The page on live data outside the DOM: the default period end from the catalog (state.ts applyCatalog, request.ts
   publishedThrough), the live BacktestApi's answers for a refused request and an aborted preview and the order it gives
   its previews (live.ts), and the production words on the data (texts.ts). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BacktestResultCore, Catalog, SignalsPreviewRequest, Warning } from '../src/core/contract.ts';
import { legacyCard } from '../src/core/catalog.ts';
import { Compute } from '../src/api/compute.ts';
import { buildRequest, publishedThrough } from '../src/api/request.ts';
import { liveApi } from '../src/api/live.ts';
import { PUBLISHED_TEXTS, warningText } from '../src/api/texts.ts';
import { ApiFailure, isAbort, type BacktestApi } from '../src/api/types.ts';
import { setEnv } from '../src/env.ts';
import { applyCatalog, S, TEMPLATES } from '../src/state.ts';
import { CATALOG } from './smoke/stub.ts';

afterEach(() => vi.unstubAllGlobals());

/* a catalog with flow as given; the page's readiness from it (production: compute.ts) */
const withFlow = (flow: Partial<Catalog['flow']>): Catalog => ({ ...CATALOG, data_through:'2022-12-30', flow:{ ...CATALOG.flow, ...flow } });
function boot(cat: Catalog) {
  const compute = new Compute(() => cat);
  setEnv({ ready:c => compute.ready(c) } as BacktestApi, cat);
  applyCatalog();
  return S.to;
}

describe('the default period end (applyCatalog)', () => {
  const DEFAULT = S.conds;
  afterEach(() => { S.conds = DEFAULT; S.mode = 'single' });
  it('is the broker data\'s day when the default strategy reads the broker files and flow is available', () => {
    expect(S.conds.some(c => c.type === 'fnet' || c.type === 'broker')).toBe(true);           // the default entry has flow cards
    expect(boot(withFlow({ available:true, reason:null, data_through:'2022-11-30' }))).toBe('2022-11-30');
  });
  it('is catalog.data_through while flow is not available (the flow cards are not sent)', () => {
    expect(boot(withFlow({ available:false, data_through:null }))).toBe('2022-12-30');
  });
  it('is catalog.data_through for a strategy without flow cards', () => {
    S.conds = TEMPLATES['Breakout + volume']();
    expect(boot(withFlow({ available:true, reason:null, data_through:'2022-11-30' }))).toBe('2022-12-30');
  });
  it('is never after catalog.data_through', () => {
    expect(boot(withFlow({ available:true, reason:null, data_through:'2023-01-31' }))).toBe('2022-12-30');
  });
  it('counts a portfolio ranked by foreign net flow as reading the broker files (the worker\'s rule)', () => {
    const cat = withFlow({ available:true, reason:null, data_through:'2022-11-30' });
    const q = buildRequest({ ...S, mode:'portfolio', rankBy:'fnet', conds:[legacyCard('adx', 'a1')], exitConds:[] }, { ready:() => true, monteCarloRuns:0 });
    expect(publishedThrough(q, cat)).toBe('2022-11-30');
    expect(publishedThrough({ ...q, portfolio:{ ...q.portfolio!, rank_by:'adx' } }, cat)).toBe('2022-12-30');
  });
  it('is the last day of each dataset the conditions read: the trade flow by its own date, the broker data by its own, the earlier one for both (ERRORS M1403)', () => {
    const base = withFlow({ available:true, reason:null, data_through:'2022-11-30', trade_flow_through:'2022-10-31' });
    const cat = { ...base, flow_indicators:[{ id:'FLB', name:'Broker', available:true, reason:null }, { id:'FLT', name:'Trade', available:true, reason:null, needs:'trade_flow' }] } as unknown as typeof base;
    const q0 = buildRequest({ ...S, conds:[legacyCard('adx', 'a1')], exitConds:[] }, { ready:() => true, monteCarloRuns:0 });
    const reading = (...ids: string[]) => ({ ...q0, entry:{ ...q0.entry, conditions:ids.map((metric, k) => ({ id:'t' + k, kind:'test',
      test:{ kind:'value', metric:{ kind:'transform', fn:'change', of:{ kind:'flow', metric }, args:{ bars:1 } }, op:'gt', value:0 } })) } }) as unknown as typeof q0;
    expect(publishedThrough(reading('FLT'), cat)).toBe('2022-10-31');
    expect(publishedThrough(reading('FLB'), cat)).toBe('2022-11-30');
    expect(publishedThrough(reading('FLB', 'FLT'), cat)).toBe('2022-10-31');
    expect(publishedThrough(reading('FLT'), { ...cat, flow:{ ...cat.flow, trade_flow_through:undefined } } as typeof cat)).toBe('2022-12-30');
  });
});

describe('the live BacktestApi (live.ts)', () => {
  const answer = (status: number, body: unknown) => vi.stubGlobal('fetch', async (url: string, init?: RequestInit) =>
    url === '/api/v1/auth/session' ? Response.json({ csrf_token:'t' }) : Response.json(body, { status }));
  it('gives the server\'s 422 FLOW_DATA_THROUGH as the ApiFailure the page\'s toast shows (its message, code and field)', async () => {
    const message = 'The broker data is published through 2022-11-30: a run with flow conditions or ranked by foreign net flow must end on or before it (period.to is 2022-12-30).';
    answer(422, { error:{ code:'FLOW_DATA_THROUGH', field:'period.to', message } });
    const err = await liveApi({ cache:{ get:async () => null, put:async () => {} } }).submit({} as never).catch(e => e);
    expect(err).toBeInstanceOf(ApiFailure);
    expect([err.message, err.code, err.status, err.field]).toEqual([message, 'FLOW_DATA_THROUGH', 422, 'period.to']);
  });
  it('hands the preview\'s AbortSignal to fetch: an aborted preview rejects with an AbortError (nothing to show)', async () => {
    let seen: AbortSignal | undefined;
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => url === '/api/v1/auth/session' ? Promise.resolve(Response.json({ csrf_token:'t' }))
      : new Promise((_, no) => { seen = init?.signal ?? undefined; seen?.addEventListener('abort', () => no(new DOMException('aborted', 'AbortError'))) }));
    const ctl = new AbortController();
    const p = liveApi({ cache:{ get:async () => null, put:async () => {} } }).signalsPreview({} as never, { signal:ctl.signal }).catch(e => e);
    await vi.waitFor(() => expect(seen).toBe(ctl.signal));
    ctl.abort();
    expect(isAbort(await p)).toBe(true);
  });
  it('asks the Screener catalog again while the worker loads its data (503 SCREENER_NOT_READY, after its Retry-After; ERRORS M462)', async () => {
    let asks = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      if (url === '/api/v1/auth/session') return Response.json({ csrf_token:'t' });
      asks++;
      return asks === 1 ? Response.json({ error:{ code:'SCREENER_NOT_READY', message:'The screener is loading its data.' } }, { status:503, headers:{ 'Retry-After':'0' } })
        : Response.json({ evaluation_date:'2026-11-14', metrics:[] });
    });
    vi.useFakeTimers();
    const p = liveApi({ cache:{ get:async () => null, put:async () => {} } }).screenerCatalog();
    await vi.advanceTimersByTimeAsync(1000);       // the wait is at least a second, whatever the Retry-After says
    vi.useRealTimers();
    expect(await p).toEqual({ evaluation_date:'2026-11-14', metrics:[] });
    expect(asks).toBe(2);
  });
  it('gives up on the Screener catalog for a refusal that is not a wait (the page then shows the failure)', async () => {
    answer(403, { error:{ code:'FORBIDDEN', message:'No.' } });
    const err = await liveApi({ cache:{ get:async () => null, put:async () => {} } }).screenerCatalog().catch(e => e);
    expect(err).toBeInstanceOf(ApiFailure);
    expect(err.code).toBe('FORBIDDEN');
  });
  it('gives an answer whose body is cut off on the way as NETWORK without a status, which the status poll asks again (run.ts)', async () => {
    vi.stubGlobal('fetch', async (url: string) => url === '/api/v1/auth/session' ? Response.json({ csrf_token:'t' })
      : new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"state":"RUN')); c.error(new TypeError('network error')) } }),
                     { headers:{ 'Content-Type':'application/json' } }));
    const err = await liveApi({ cache:{ get:async () => null, put:async () => {} } }).status('bt_1').catch(e => e);
    expect(err).toBeInstanceOf(ApiFailure);
    expect([err.code, err.status]).toEqual(['NETWORK', 0]);
  });
  it('numbers its previews in the order they are asked, one page per client (client_order, CONTRACT.md P8, ERRORS M247)', async () => {
    const sent: { tickers: string[]; client_order: { page: string; seq: number } }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url === '/api/v1/auth/session') return Response.json({ csrf_token:'t' });
      sent.push(JSON.parse(String(init?.body)));
      return Response.json({ data_version:'v', rows:[], warnings:[] });
    });
    const cache = { get:async () => null, put:async () => {} };
    const page = liveApi({ cache }), other = liveApi({ cache });
    const q: SignalsPreviewRequest = { schema_version:1, tickers:['BBCA'], period:{ from:'2019-06-03', to:'2022-12-30' }, entry:{} as SignalsPreviewRequest['entry'] };
    await Promise.all([page.signalsPreview(q), page.signalsPreview({ ...q, tickers:['BBRI'] }), other.signalsPreview(q)]);
    const [a, b, c] = sent;
    expect(sent.map(({ client_order, ...rest }) => rest)).toEqual([q, { ...q, tickers:['BBRI'] }, q]);   // the request as given
    expect([a.client_order.seq, b.client_order.seq, c.client_order.seq]).toEqual([1, 2, 1]);
    expect(a.client_order.page).toBe(b.client_order.page);
    expect(c.client_order.page).not.toBe(a.client_order.page);
    for (const s of sent) expect(s.client_order.page).toMatch(/^[A-Za-z0-9._:-]{1,100}$/);   // edge-bff's SUBMISSION rule
  });
});

describe('the production words on the data (texts.ts)', () => {
  const W: Warning[] = [
    { code:'PERIOD_CLIPPED', message:'MAPI has no published bar before 2019-06-03.' },
    { code:'TICKERS_EXCLUDED', message:'2 ticker(s) of the universe were left out of this run.', count:2, tickers:['AAAA', 'BBBB'],
      reasons:[{ ticker:'AAAA', code:'DATA_MISSING', message:'no files' }, { ticker:'BBBB', code:'INDICATOR_OUTPUT_EMPTY', message:'no value' }] },
    { code:'DATA_GAP', message:'3 calendar day(s) without a bar.', count:3, tickers:['CCCC'] },
    { code:'SURVIVORSHIP', message:'The universe is today\'s list.' },
  ];
  it('the header names the published data, in the short form', () => {
    expect(PUBLISHED_TEXTS.dataNote(CATALOG)).toBe('Published data · long-only');
  });
  it('the Robustness warning box has every warning of the run, with the tickers it names', () => {
    const box = PUBLISHED_TEXTS.robustnessWarning({ meta:{ warnings:W } } as unknown as BacktestResultCore);
    expect(box).toBe(['⚠︎ Single market path: history happened once.', 'MAPI has no published bar before 2019-06-03.',
      '2 ticker(s) of the universe were left out of this run. Tickers: AAAA (DATA_MISSING), BBBB (INDICATOR_OUTPUT_EMPTY).',
      '3 calendar day(s) without a bar. Tickers: CCCC.', 'The universe is today\'s list.',
      'Before trusting a result: keep the out-of-sample untouched while tuning, and re-check liquidity of every fill.'].join(' '));
    expect(warningText(W[3])).toBe('The universe is today\'s list.');
  });
  it('the trial count is the server\'s, per strategy line', () => {
    expect(PUBLISHED_TEXTS.trials).toBe('for this strategy');
  });
});

/* ERRORS M821 (the user's go 2026-12-17): the page opens on a ticker the session holds (shared/opening-ticker.ts, the
   Terminal's rule), and the catalog keeps it when it lists it, so no other ticker is drawn first */
describe('the ticker the page opens on', () => {
  const stocks = CATALOG.tickers.filter(t => t.type === 'stock').map(t => t.ticker);
  const held = stocks.find(t => t !== 'MAPI')!;
  afterEach(() => { S.ticker = 'MAPI'; S.sigTicker = 'MAPI'; S.mode = 'single' });
  it('the live api: MAPI when the plan holds it or names no list, else the plan\'s first ticker', async () => {
    const session = (tickers: unknown) => vi.stubGlobal('fetch', async (url: string) => url === '/api/v1/auth/session'
      ? Response.json({ login:'u', csrf_token:'t', access:{ capabilities:['backtest.view'], limits:tickers === undefined ? {} : { 'terminal.tickers':tickers } } })
      : Response.json({}, { status:404 }));
    const { edge } = await import('../../shared/edge-session.ts');
    session([held, 'MAPI']); edge.invalidate();
    expect(await liveApi({ cache:{ get:async () => null, put:async () => {} } }).opening!()).toBe('MAPI');
    session([held]); edge.invalidate();
    expect(await liveApi({ cache:{ get:async () => null, put:async () => {} } }).opening!()).toBe(held);
    session(undefined); edge.invalidate();
    expect(await liveApi({ cache:{ get:async () => null, put:async () => {} } }).opening!()).toBe('MAPI');
  });
  it('the catalog keeps the ticker the page opened on when it lists it; else MAPI, else its first stock', () => {
    S.ticker = held; S.sigTicker = held;
    boot(CATALOG);
    expect([S.ticker, S.sigTicker]).toEqual([held, held]);
    S.ticker = 'ZZZZ-not-listed';
    boot(CATALOG);
    expect(S.ticker).toBe(stocks.includes('MAPI') ? 'MAPI' : stocks[0]);
  });
});
