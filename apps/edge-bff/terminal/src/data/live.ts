/* Live data: the pre-published files of the rack (bucket terminal-display) reached through EDGE's /api/terminal
   gateway (FRONTEND_HANDOFF.md). The page asks for presigned URLs and downloads the gzip JSON files itself.
   Everything is mapped into the reference page's own shapes (types.ts). */
import { onSeen } from '../../../shared/seen';
import { openingTicker } from '../../../shared/opening-ticker';
import { fromShell, keepAsk } from '../../../shared/opening-ask';
import { codeText, isAssetCode } from '../../../shared/instrument-code';
import type { AlgoRef, AssetBar, Bar, Combo, CompareSpec, InsiderTx, Instrument, Known, Locks, Market, MarketData, MarketEvent, Point, Recheck, TradeFlowDay, VolumePoint } from './types';
import { barRows, brokerData, download, onPriceBasis, priceRows, rowsOf, type PriceRow, type WorkerAnswer } from './worker';
import { INTEGRITY_MESSAGE, isIntegrity, type FileRef } from './rack';
import { basisRows, lotFactor, tradedSteps, type BasisRow } from '../../../shared/price-basis';
import { NotPublished } from './notPublished';
import { aggregateRows, alignCandles, alignCandlesCarry, buckets, candleOf, dayOfCandles, dayOfKey, isIntraday, type Timeframe, slotsAhead } from './timeframe';
import { fileStats, mark } from '../app/perf';
import { LockedData } from '../app/locked';
import { inCell } from '../app/gridHooks';
import { algoHooks } from '../app/algoHooks';
import { accessText, edge, isAccessRefusal, readError, SessionError } from '../../../shared/edge-session';
import { numberFormat } from './intlCache';
import { feedTimeframe, handOff, HOURLY_CAPABILITY, liveFeed, liveKey, LIVE_CAPABILITY, type LiveBar } from './liveFeed';
import { volumePoint } from './liveCandles';

const API = '/api/terminal/v1';
/* track guest (decision 1 of 2026-11-19, "1a"): the Terminal is the page a visitor without an account opens; its session
   read then answers with the guest plan's access (shared/edge-session.ts allowGuest) */
edge.allowGuest();

/** `code` DATA_INTEGRITY: a file was not the one terminal-api announced (rack.ts IntegrityError; `detail` what differed,
    never a URL) */
export class TerminalError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  readonly detail: string | undefined;
  constructor(message: string, status = 0, code?: string, detail?: string) { super(message); this.status = status; this.code = code; this.detail = detail }
}

/* the compare list of the reference's Add Series panel, with its colours; offered when the ticker is published */
const COMPARE: CompareSpec[] = [
  { id:'ihsg', symbol:'IHSG', name:'Composite Index', color:'#0070f3' },
  { id:'bbca', symbol:'BBCA', name:'Bank Central Asia', color:'#7928ca' },
  { id:'bbri', symbol:'BBRI', name:'Bank Rakyat Indonesia', color:'#7c5cff' },
  { id:'bmri', symbol:'BMRI', name:'Bank Mandiri', color:'#f59e0b' },
  { id:'tlkm', symbol:'TLKM', name:'Telkom Indonesia', color:'#ef4444' },
  { id:'asii', symbol:'ASII', name:'Astra International', color:'#14b8a6' },
  { id:'unvr', symbol:'UNVR', name:'Unilever Indonesia', color:'#8b5cf6' },
  { id:'goto', symbol:'GOTO', name:'GoTo Gojek Tokopedia', color:'#10b981' },
  { id:'antm', symbol:'ANTM', name:'Aneka Tambang', color:'#06b6d4' },
  { id:'excl', symbol:'EXCL', name:'XL Axiata', color:'#ec4899' }
];

/* idx_event_annotation corporate actions → the reference's event types; the date role names the tooltip row */
const EVENT_TYPE: Record<string, string> = {
  DIVIDEND:'dividend', STOCK_SPLIT:'stocksplit', REVERSE_SPLIT:'reversesplit', RIGHT_ISSUE:'rightissue',
  BONUS_SHARE:'bonus', RUPS:'rups', TENDER_OFFER:'tenderoffer', WARRANT:'warrant'
};
const EVENT_TITLE: Record<string, string> = {
  dividend:'Dividend', stocksplit:'Stock split', reversesplit:'Reverse split', rightissue:'Rights issue',
  bonus:'Bonus shares', rups:'RUPS', tenderoffer:'Tender offer', warrant:'Warrant'
};
/* one detail value as the reference tooltip writes it (Rp 25 / share, 2.50%, 2026-08-28); null → Unavailable */
export const UNAVAILABLE = 'Unavailable';
/* U4 (user 2026-10-26: "format dd mmmm yyyy ... cukup dibagian label annotations", English): every ISO date inside an
   event label reads "03 December 2025", also inside a period ("… – …") or a meeting time */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const longDates = (text: string) => text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g,
  (all, y, m, d) => +m >= 1 && +m <= 12 ? `${d} ${MONTHS[+m - 1]} ${y}` : all);
export function detailText(value: unknown, kind: string): string {
  if (value === null || value === undefined || value === '') return UNAVAILABLE;
  if (typeof value !== 'number') return longDates(String(value));
  const idr = (n: number) => 'Rp ' + numberFormat('en-US').format((Number.isInteger(n) ? n : +n.toFixed(2)));
  if (kind === 'idr_per_share') return idr(value) + ' / share';
  if (kind === 'idr') return idr(value);
  if (kind === 'pct') return value.toFixed(2) + '%';
  if (kind === 'shares') return numberFormat('en-US').format(Math.round(value));
  return String(value);
}
const roleLabel = (role: string) => role.toLowerCase().split('_').map((w, i) => i ? w : w[0].toUpperCase() + w.slice(1)).join(' ');

/* EXEC-MU-ACCOUNTS Phase 0 (M471): session, CSRF and the error contract from the shared module
   (apps/edge-bff/shared/edge-session.ts): a plan refusal (CAPABILITY_REQUIRED, PLAN_EXPIRED, LIMIT_REACHED, MFA_REQUIRED)
   is shown as its message, not as "answered 403"; only a 401 asks to sign in again; a 403 CSRF_INVALID is repeated once.
   `csrf` is kept for the callers' signatures: the shared module sets the header itself. */
const SIGN_IN = 'Sign in to EDGE first, then open the Terminal tab again.';
/* EXEC-MU-ACCOUNTS re-check R2-32: a plan none of whose tickers is published (the ticker list is whole since decision 1
   of 2026-11-19, track guest; the page opens only a ticker the plan holds) */
const NO_TICKER = 'No ticker of your EDGE plan is published yet. Upgrade the plan to open others; you are still signed in.';
/* 3c check C3-9: the same for a visitor without an account, who has no plan and is not signed in */
const NO_TICKER_VISITOR = 'No ticker open to visitors is published yet. Sign in or create an EDGE account to open others.';
/* ERRORS M1081 (the user 2026-12-24, UD601 step 1): a request the data service could not answer in time (503: two openings of the
   same account, or a busy moment) is asked once more by itself after this long, instead of ending the opening with a message
   and a reload. Every request here only reads, and a grant refused with 503 was rolled back, so nothing counts twice. */
export const AGAIN_MS = 500;
/* `early`: the answer the shell asked for with this very text before the page ran (shared/opening-ask.ts); null when it has
   none or the service refused it, and the page then asks itself */
async function api(path: string, _csrf: string, body?: unknown, early: Promise<Response | null> | null = null) {
  const ask = () => edge.send(API + path, body === undefined ? {}
    : { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) });
  let res: Response;
  try {
    res = (early && await early) || await ask();
    if (res.status === 503) { await new Promise(ok => setTimeout(ok, AGAIN_MS)); res = await ask() }
  } catch (e) { throw sessionFailure(e) }
  let data: any = null;
  try { data = await res.json() } catch(e) {}
  if (!res.ok) {
    const info = readError(res.status, data, res.headers.get('Retry-After'));
    const msg = data && (data.message || (data.error && (data.error.code || data.error)));
    /* re-check R1-1: edge-bff relays every terminal-api refusal in the contract's shape with EDGE's own words (a
       terminal-api 401 or 403 about its own account is 503 TERMINAL_UNAVAILABLE): those words, never the code */
    const words = data && typeof data.error === 'object' && data.error && !info.legacy ? info.message : '';
    throw new TerminalError(res.status === 401 ? SIGN_IN
      : isAccessRefusal(info) ? accessText(info) as string
      : words ? words
      : res.status === 429 ? `Download limit reached: ${msg || 'try again later'}.`
      : `The terminal data service answered ${res.status}${msg ? ` (${msg})` : ''}.`, res.status, info.code);
  }
  return data;
}

async function session(): Promise<string> {
  try { return (await edge.session()).csrf }
  catch (e) {
    throw sessionFailure(e);
  }
}

/* track guest (decision 1 of 2026-11-19: "user tetap bisa search ticker, tapi ketika dia klik ticker selain bbca maka akan
   keluar pop up box"): what the principal does not hold, derived from what the server says it holds, never from a list
   here: a ticker outside its terminal.tickers (no list: every ticker), an indicator or Flow indicator the catalog route
   does not list for it (`*` holds every one, so no catalog is read), a feature flag it lacks. An answer without
   `access` (a server before the catalog) locks nothing, as before; a catalog that cannot be read locks its kind. */
export async function lockRules(): Promise<Locks> {
  const a = edge.access(), guest = edge.guest;
  if (!a) return { guest, ticker:() => false, item:() => false, feature:() => false, dataset:() => false };
  const all = a.capabilities.includes('*'), tickers = edge.limit('terminal.tickers');
  /* the data sets too (ERRORS M819): a data set is an item of the catalog (kind dataset, UD215 A), read with the others */
  const held: Record<'indicator' | 'flow_indicator' | 'dataset', Set<string>> = { indicator:new Set(), flow_indicator:new Set(), dataset:new Set() };
  if (!all) await Promise.all((['indicator', 'flow_indicator', 'dataset'] as const).map(kind => edge.catalog(kind)
    .then(c => { held[kind] = new Set(c.entries.map(e => e.id)) }, () => {})));
  return { guest, ticker:t => Array.isArray(tickers) && !tickers.includes(t), item:(kind, id) => !all && !held[kind].has(id),
    feature:cap => !edge.can(cap), dataset:id => all || held.dataset.has(id) };
}
/* a session that could not be read: a plan refusal's message, EDGE out of reach, or the sign-in sentence */
function sessionFailure(e: unknown): unknown {
  if (!(e instanceof SessionError)) return e;
  if (!e.error) return new TerminalError(e.message, 0);
  return new TerminalError(isAccessRefusal(e.error) ? e.message : SIGN_IN, e.error.status, e.error.code);
}

/* EXEC-TERMINAL-UI-1026 U6: one call gives every file of the displayed ticker (terminal-api /bundle) */
type Dataset = 'price' | 'broker' | 'events' | 'yield' | 'trade_flow';
/* EXEC-TERMINAL-SPEED step 2: with packs the price is one file and the broker the archive plus the last two years (5
   objects instead of 21); each file carries its sha256, the key of the browser cache */
/* UD601 step 1: `lists`, the reference lists the page still needs, answered in the same transaction as the ticker's files: an
   opening used to ask five things of the data service, which it answers one at a time per account (ERRORS M1081) */
const bundleBody = (ticker: string, datasets: Dataset[], timeframe?: string, algo = false, lists: readonly string[] = []) =>
  /* FUTURE_PLAN EDGE-ALGO-FLOW: the chart's own ticker in the lab build (algoHooks.algo) also asks its EDGE algo parts */
  ({ ticker, datasets, packs:true, ...(timeframe ? { timeframe } : {}), ...(algo ? { algo:true } : {}), ...(lists.length ? { references:lists } : {}) });
async function bundle(ticker: string, datasets: Dataset[], csrf: string, timeframe?: string, algo = false, lists: readonly string[] = [],
                      early: Promise<Response | null> | null = null) {
  const answer = await api('/bundle', csrf, bundleBody(ticker, datasets, timeframe, algo, lists), early);
  // EXEC-MU-RUNTIME T7: each file with the sha256 and size /bundle announces; the worker draws only bytes that match both
  const refs = (name: Dataset): FileRef[] => (answer.datasets?.[name]?.files || []).map((f: any) =>
    ({ url:f.url, sha:f.sha256, bytes:f.bytes, name:`${name}/${f.pack || f.year || 'all'}` }));
  // EXEC-TERMINAL-FRESH: each dataset's own last date (a session after the broker's has no broker data yet, not zero)
  const through = { price:answer.datasets?.price?.data_through ?? undefined, broker:answer.datasets?.broker?.data_through ?? undefined };
  /* EXEC-INTRADAY-FEATURES C3: the asked timeframe's files (archive, then the current period) and how to read them; the
     timeframes the ticker has, for the buttons */
  const day = answer.datasets?.intraday;
  const intraday: FileRef[] | undefined = day ? (day.files || []).map((f: any) => ({ url:f.url, sha:f.sha256, bytes:f.bytes, name:`intraday/${f.part}` })) : undefined;
  const meta = day ? { barsPerYear:day.bars_per_year ?? undefined, first:day.first ?? undefined, last:day.last ?? undefined } : undefined;
  /* live checker after the switch-on (F1): every dataset the server answered as locked for this principal, read from the
     answer (no list here), and the history window of a capped price */
  const locked = Object.entries(answer.datasets || {}).filter(([, d]: [string, any]) => d && d.locked === true).map(([n]) => n);
  const cut = answer.datasets?.price?.cut;
  const history = cut && Number.isFinite(cut.history_days) && typeof cut.after === 'string'
    ? { days:cut.history_days as number, after:cut.after as string } : undefined;
  return { price:refs('price'), broker:refs('broker'), events:refs('events'), through, intraday, offset:day?.utc_offset_seconds ?? 0, meta,
           locked, history,
           timeframes:(answer.timeframes || {}) as Record<string, { first?: string; last?: string; rows?: number; bars_per_year?: number }>,
           // EXEC-FI-TERMINAL: a government bond: its yield files beside its price files, and what it is
           yieldFiles:refs('yield'), kind:(answer.kind || 'equity') as string, instrument:answer.instrument as any,
           tradeFlow:refs('trade_flow'),       // EXEC-TRADE-FLOW-IND: only when asked (loadTradeFlow)
           algo:answer.datasets?.algo as AlgoRef | undefined,
           // each list's announcement, as GET /reference/<name> answers it ({unavailable:true}: that route says why)
           lists:(answer.references || {}) as Record<string, any> };
}

/* EXEC-FI-TERMINAL (user go 2026-11-01): a bond's files as a price job reads them: the chosen metric's files (the yield by
   default, or the bond's price) in the place of the price files; a bond has no broker or events files */
async function bondBundle(ticker: string, metric: 'yield' | 'price', csrf: string) {
  const f = await bundle(ticker, ['yield', 'price'], csrf);
  return { ...f, price:metric === 'yield' ? f.yieldFiles : f.price, broker:[], events:[], intraday:undefined,
           locked:f.locked.filter(n => n !== 'broker' && n !== 'events'),
           through:{ price:undefined, broker:undefined } };
}

/* U7: the files are downloaded, inflated and parsed by one Web Worker (worker.ts); its answers arrive in stages.
   Without Worker support the same functions run here. */
type BrokerAnswer = Omit<Extract<WorkerAnswer, { type:'broker' | 'brokerAll' }>, 'id' | 'type'>;
/* broker: the recent years (F5), brokerAll: the whole history, read after them */
interface Job { price: Promise<PriceRow[]>; bars: Promise<PriceRow[] | undefined>; broker: Promise<BrokerAnswer>; brokerAll: Promise<BrokerAnswer>; events: Promise<Record<string, unknown>[]>;
  /** the share basis of the ticker's lots, from the events file (shared/price-basis.ts; ERRORS M1401) */
  basis: Promise<BasisRow[]> }
let worker: Worker | null = null, jobs = 0;
const waiting = new Map<number, Record<string, [(v: any) => void, (e: any) => void]>>();
/** 3f checker SERVE-4 (the lab gaps' optional row; the user's go 2026-11-22): every stage still waiting ends with `err`,
    and the map is emptied (the worker's error handler below; exported for its test). */
export function failAll(w: Map<number, Record<string, [(v: any) => void, (e: any) => void]>>, err: unknown) {
  for (const stages of w.values()) Object.values(stages).forEach(([, no]) => no(err));
  w.clear();
}
function run(files: Files, tf: Timeframe = 'D', onto?: string[]): Job {
  const stage = <T>() => { let ok!: (v: T) => void, no!: (e: any) => void; const p = new Promise<T>((a, b) => { ok = a; no = b }); p.catch(() => {}); return { p, ok, no } };
  const price = stage<PriceRow[]>(), bars = stage<PriceRow[] | undefined>(), broker = stage<any>(), brokerAll = stage<any>(), events = stage<Record<string, unknown>[]>(), basis = stage<BasisRow[]>();
  const job: Job = { price:price.p, bars:bars.p, broker:broker.p, brokerAll:brokerAll.p, events:events.p, basis:basis.p };
  const groups = (ds: string[]) => tf === 'W' || tf === 'M' ? buckets(ds, tf) : null;
  if (typeof Worker === 'undefined') {
    (async () => {
      const brokerDocs = Promise.all(files.broker.map(download)), eventDocs = Promise.all(files.events.map(download));
      brokerDocs.catch(() => {}); eventDocs.catch(() => {});      // read below, after the price; no unhandled rejection (as worker.ts)
      const rows = priceRows(await Promise.all(files.price.map(download))); price.ok(rows);
      bars.ok(files.intraday?.length ? barRows(await Promise.all(files.intraday.map(download)), files.offset || 0) : undefined);
      const ds = onto || rows.map(r => r.d), lots = await eventDocs.then(basisRows, () => [] as BasisRow[]);
      const all = brokerData(onPriceBasis(await brokerDocs, lots, rows), ds, groups(ds)); broker.ok(all); brokerAll.ok(all);
      events.ok((await eventDocs).flatMap(rowsOf)); basis.ok(lots);
    })().catch(e => [price, bars, broker, brokerAll, events, basis].forEach(s => s.no(e)));
    return job;
  }
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url));
    worker.onmessage = (e: MessageEvent<WorkerAnswer>) => {
      if (e.data.type === 'stats') { fileStats(e.data.files); return }
      const w = waiting.get(e.data.id); if (!w) return;
      const { id, type, ...data } = e.data as any;
      if (type === 'error') {
        const err = new TerminalError(data.message, data.status, data.code, data.detail);
        Object.values(w).forEach(([, no]) => no(err)); waiting.delete(id); return;
      }
      if (type === 'price' && w.bars) { w.bars[0](data.bars); delete w.bars }
      if (type === 'events' && w.basis) { w.basis[0](data.basis || []); delete w.basis }
      w[type][0](type === 'price' ? data.rows : type === 'events' ? data.rows : data);
      delete w[type]; if (!Object.keys(w).length) waiting.delete(id);
    };
    /* a worker that fails to load or throws outside a job answered nothing, so the chart stayed silent: every waiting
       stage now ends with the data-unavailable error the page shows, and the next job starts a new worker (as the
       Backtest's loader does, backtest/src/api/live.ts) */
    worker.onerror = (ev: ErrorEvent) => {
      ev.preventDefault?.();
      failAll(waiting, new TerminalError('The data could not be read. Reload the page to try again.', 0, 'DATA_UNAVAILABLE'));
      worker?.terminate(); worker = null;
    };
  }
  const id = ++jobs;
  waiting.set(id, { price:[price.ok, price.no], bars:[bars.ok, bars.no], broker:[broker.ok, broker.no], brokerAll:[brokerAll.ok, brokerAll.no], events:[events.ok, events.no], basis:[basis.ok, basis.no] });
  worker.postMessage({ id, price:files.price, broker:files.broker, events:files.events, intraday:files.intraday, offset:files.offset, tf, dates:onto, priceFirst:inCell() });
  return job;
}

/* EXEC-MU-RUNTIME T7: a job whose files fail their check (DATA_INTEGRITY: bytes unlike the sha256 and size /bundle
   announced) runs once more on a new /bundle (`again`, the same request). A content key never names other bytes (ERRORS
   M250), so a mismatch is a stale answer or a damaged transfer, which the new answer and download mend; the stages still
   waiting (every stage the failure ended) take the new job's answers. A failure of the second job, or any other error,
   reaches the page as it is, a failed check with the plain INTEGRITY_MESSAGE. */
type Files = { price: FileRef[]; broker: FileRef[]; events: FileRef[]; intraday?: FileRef[]; offset?: number };
/* a failed check as the page shows it (TerminalError, INTEGRITY_MESSAGE); its detail goes to the console once */
const logged = new WeakSet<object>();
function integrityFailure(e: any) {
  if (!isIntegrity(e)) return e;
  if (e.detail && !logged.has(e)) { logged.add(e); console.warn(`terminal: a data file failed its check: ${e.detail}`) }
  return e instanceof TerminalError ? e : new TerminalError(INTEGRITY_MESSAGE, 0, 'DATA_INTEGRITY', e.detail);
}
function checked(files: Files, again: () => Promise<Files>, tf: Timeframe = 'D', onto?: string[]): Job {
  const first = run(files, tf, onto);
  /* review of T7 (2026-10-29): the sessions the new job puts its broker data on are the ones the page draws: `onto`, else
     the first job's price once it was read (the chart keeps that price), else (the price failed too) the new job's own.
     A publication between the two answers can move the price's sessions (the year window, a corrected session); the
     new answer's own sessions would then shift every Flow value against the chart's candles. */
  const drawn = onto ? Promise.resolve(onto) : first.price.then(rows => rows.map(r => r.d), () => undefined);
  let second: Promise<Job> | null = null;
  const stage = <K extends keyof Job>(k: K): Job[K] => {
    const p = (first[k] as Promise<unknown>).catch(e => {
      if (!isIntegrity(e)) throw e;
      integrityFailure(e);                                     // logs what differed
      // one new /bundle per job, whichever stage failed first
      second ||= Promise.all([again(), drawn]).then(([f, on]) => run(f, tf, on));
      return second.then(j => j[k] as Promise<unknown>).catch(e2 => { throw integrityFailure(e2) });
    }) as Job[K];
    p.catch(() => {});
    return p;
  };
  return { price:stage('price'), bars:stage('bars'), broker:stage('broker'), brokerAll:stage('brokerAll'), events:stage('events'), basis:stage('basis') };
}

/* one ticker's datasets, checked (one new /bundle on a failed check) */
/* `clock`: the chart's offset from UTC, for another ticker's intraday bars: their candles are found by the same moment, so they
   are keyed on the chart's clock, never on their own (ERRORS M1162: a coin's bars, on UTC, stood 7 hours off on a stock's chart) */
async function load(ticker: string, datasets: Dataset[], csrf: string, tf: Timeframe = 'D', onto?: string[], first?: Files, timeframe?: string, clock?: number) {
  const again = async (): Promise<Files> => { const f = await bundle(ticker, datasets, csrf, timeframe); return clock === undefined ? f : { ...f, offset:clock } };
  return checked(first || await again(), again, tf, onto);
}

/* EXEC-ALPHA-SMI-MTF F1 (UD252): one timeframe's bars of a ticker for an indicator that reads timeframes besides the
   chart's (EDGE SMI Multitimeframe): the daily rows of its price files, or an intraday timeframe's bars, read by the same
   checked job as the chart's (the browser's file cache holds the bytes: a second ask downloads nothing). null when the
   ticker has none of that timeframe or the plan does not hold it (the indicator's line is then empty and says why). The
   last FRAME_CAP asked are kept for the page's life. */
export interface FrameRows { T: string[]; O: number[]; H: number[]; L: number[]; C: number[] }
const FRAMES = new Map<string, Promise<FrameRows | null>>(), FRAME_CAP = 12;
const frameOfRows = (rows: PriceRow[]): FrameRows => ({ T:rows.map(r => r.d), O:rows.map(r => r.o), H:rows.map(r => r.h), L:rows.map(r => r.l), C:rows.map(r => r.c) });
export function frameRows(ticker: string, tf: string): Promise<FrameRows | null> {
  const k = `${ticker}|${tf}`, had = FRAMES.get(k);
  if (had) return had;
  const p = (async () => {
    const csrf = await session();
    if (tf === 'daily') return frameOfRows(await (await load(ticker, ['price'], csrf, 'D')).price);
    const bars = await (await load(ticker, ['price'], csrf, tf as Timeframe, undefined, undefined, tf)).bars;
    return bars?.length ? frameOfRows(bars) : null;
  })();
  p.catch(() => FRAMES.delete(k));
  FRAMES.set(k, p);
  while (FRAMES.size > FRAME_CAP) FRAMES.delete(FRAMES.keys().next().value as string);
  return p;
}

/* a published file outside a job (the reference files), read on the page: a failed check asks its announcement once
   more (`attempt` asks terminal-api again), then shows INTEGRITY_MESSAGE */
async function once<T>(attempt: () => Promise<T>): Promise<T> {
  try { return await attempt() }
  catch (e) {
    if (!isIntegrity(e)) throw e;
    integrityFailure(e);                                       // logs what differed
    try { return await attempt() } catch (e2) { throw integrityFailure(e2) }
  }
}

async function prices(ticker: string, csrf: string) {
  return (await load(ticker, ['price'], csrf)).price;
}

/* a series on the chart's sessions: the last close on or before each session (forward fill); sessions before its
   first close have no point */
function alignTo(dates: string[], rows: { d: string; c: number }[], ends: string[] = dates): Point[] {
  // EXEC-TERMINAL-WM: a weekly or monthly candle takes the value at its last session (`ends`), labelled with its first
  const out: Point[] = []; let k = 0, last: number | null = null;
  dates.forEach((t, i) => {
    while (k < rows.length && rows[k].d <= ends[i]) { last = rows[k].c; k++ }
    if (last !== null) out.push({ time:t, value:last });
  });
  return out;
}

/** IHSG on every candle of the chart (Statistics → Relative performance), from its closes on the candles (`aligned`, the
    last ones): a candle before its first close takes its first close. None at all when IHSG has no close on or before
    the chart's last candle (ERRORS M565: every point was NaN then, and the panel wrote NaN into its lines) */
export function ihsgOnCandles(dates: string[], aligned: Point[]): Point[] {
  if (!aligned.length) return [];
  const first = aligned[0].value, lead = dates.length - aligned.length;
  return dates.map((t, i) => aligned[i - lead] ?? { time:t, value:first });
}

/* EXEC-INTRADAY-FEATURES C3: another ticker's bars on the chart's candles by key; a candle it did not trade repeats its
   last close; candles before its first bar are left out */
export function alignBars(keys: string[], rows: PriceRow[]): Bar[] {
  const out: Bar[] = [];
  let last: number | null = null, k = 0;
  for (const t of keys) {
    /* the closes of the bars before this candle, those between two candles too: the 4-hour bars of two markets never open at the
       same moment, and looked up by their opens alone they were one flat line (ERRORS M1162) */
    while (k < rows.length && rows[k].d < t) last = rows[k++].c;
    const r = k < rows.length && rows[k].d === t ? rows[k++] : null;
    if (r) { out.push({ time:t, open:r.o, high:r.h, low:r.l, close:r.c }); last = r.c }
    else if (last !== null) out.push({ time:t, open:last, high:last, low:last, close:last });
  }
  return out;
}

/* U5 (user 2026-10-26: "automatically load chart dan panel bawah.. lalu panel kiri dan kanan akan load kalau user
   buka/expand the panel"): the page draws as soon as the price is read; the broker data (Flow, Broker activity) and
   the events follow through `later`, IHSG (Statistics, Relative performance) only when that panel asks for it. */
const REFERENCES = new Map<string, Promise<any[]>>();      // the reference lists this page read (liveData)
/** the reference lists a page's load reads (liveData `reference`); tests/test_first_reads.py compares */
export const LISTS = ['tickers', 'brokers', 'logos', 'fixed_income'] as const;
/* EXEC-CRYPTO-PAGES T2 (the user's go 2026-12-25): the lists of the asset shelf (terminal-api README "The asset shelf"): the
   instruments that are not IDX securities (a coin first) and their logos. Read only by a principal that holds the data set
   `assets` (lab: the beta's owner; on the live site nobody). A holder of everything ('*', known from the session answer
   alone) asks them in the opening's one request with the others; any other holder is known only once its catalog is read
   (lockRules), after that request left, and asks them by their own route */
export const ASSET_LISTS = ['assets', 'asset_logos'] as const;
export const ASSET_DATASET = 'assets';
type ListName = typeof LISTS[number] | typeof ASSET_LISTS[number];
/** the market of an instrument of the asset door, from its manifest's `instrument` block (apps/asset-publisher): every
    property the page reads of it is data. Without the block (a manifest from before the publisher wrote it) the page
    would have to guess the market's days and clock, so the instrument is not drawn */
export function marketOf(code: string, i: any): Market | null {
  const m = i?.market;
  if (!m || typeof m.name !== 'string' || !(m.days_per_year > 0) || !(m.days_per_week > 0)) return null;
  const own = typeof i.symbol === 'string' && i.symbol ? i.symbol : codeText(code), pair = pairText(i.pair), b = i.benchmark, bPair = pairText(b?.pair);
  return { name:m.name, label:pair || own, venue:i.venue || '', pair, quote:i.quote || '', unit:own, priceDecimals:decimalsOf(i.price_decimals),
    timezone:m.timezone || 'UTC', utcOffsetSeconds:Number(m.utc_offset_seconds) || 0, daysPerYear:m.days_per_year, daysPerWeek:m.days_per_week,
    benchmark:b && isAssetCode(b.ticker) && b.ticker !== code
      ? { ticker:b.ticker, label:bPair || b.symbol || codeText(b.ticker), name:b.name || b.symbol || codeText(b.ticker), pair:bPair } : null };
}
/** a pair as its exchange names it (BTCUSDT): a manifest from before 2026-12-26 writes the exchange before it (BINANCE:BTCUSDT; ERRORS M1166) */
const pairText = (pair: unknown) => typeof pair === 'string' ? codeText(pair) : '';
/** the decimals a source gives, or null for none (a price drawn with more than MOST_DECIMALS is beyond a number's own digits) */
const MOST_DECIMALS = 15, decimalsOf = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= MOST_DECIMALS ? n : null;
const OPENING_SETS: Dataset[] = ['price', 'broker', 'events', 'yield'];
/* The loads this page keeps: the files' announcement and the worker's answers of a ticker on a timeframe, for REUSE_MS after they
   were read or found unchanged. Two readers:
   - EXEC-IDX-REDIS-PILOT tahap 1 (1.5): a chart built again for a new live candle (main.ts liveRebuild, `reuse`): only the page is
     built again, never the downloads and the broker parsing. Later, a new /bundle (a publication of the evening takes the place of
     the live candles: the hand-off rule).
   - UD719 (the user 2026-12-26: "ketika kita switch ke another ticker dan kita revisit the previous ticker, itu loadnya lebih cepat.
     Hampir sekejap ... bukan hanya untuk kripto, tapi juga untuk aset saham"; ERRORS M1173): a ticker or a timeframe that was open
     in this page a moment ago is built from what is kept, without waiting for the network. Its /bundle is asked all the same, beside
     the chart (`recheck`): that is what counts the opening as before, and what tells whether a publication, or a right, changed
     meanwhile; then the page is built again on the new files.
   What stays is bounded, for every EDGE tab is a page of its own in one browser process: the newest VISITS_KEPT loads (a chart of
   the multi-chart: 2) and at most VISITS_BYTES of them (a stock with its brokers' history is some 20 to 50 MB, a coin one or two),
   the two newest always: the ticker in view and the one before it. A page nobody sees for UNSEEN_MS keeps the one in view only. */
const REUSE_MS = 30 * 60_000;
export const VISITS_KEPT = 8, VISITS_BYTES = 150_000_000, UNSEEN_MS = 60_000;
/** `ready` null: the data service announced newer files (`first`), and nothing has read them yet */
interface Visit { first: any; ready: any; at: number; bytes?: number }
const VISITS = new Map<string, Visit>();
/** what a value holds in memory, roughly: typed arrays by their length, a long list by some of its rows */
export function weigh(v: unknown, seen = new Set<object>()): number {
  if (typeof v !== 'object' || v === null || seen.has(v)) return 8;
  seen.add(v);
  if (ArrayBuffer.isView(v)) return v.byteLength;
  if (Array.isArray(v)) {
    const step = Math.max(1, Math.floor(v.length / 24)); let sum = 0, n = 0;
    for (let i = 0; i < v.length; i += step, n++) sum += weigh(v[i], seen);
    return 16 + (n ? sum / n * v.length : 0);
  }
  return Object.values(v).reduce((t: number, x) => t + weigh(x, seen), 24);
}
/** the kept loads, oldest first, that go: beyond `most` of them, or beyond `bytes`; the `least` newest stay */
export function visitsToDrop(kept: [string, number][], most: number, bytes: number, least = 2): string[] {
  let total = 0;
  return kept.slice().reverse().filter(([, b], i) => { total += b; return i >= least && (i >= most || total > bytes) }).map(([key]) => key);
}
function trimVisits(most = inCell() ? 2 : VISITS_KEPT, least = 2) {
  for (const key of visitsToDrop([...VISITS].map(([k, v]) => [k, v.bytes ?? 0]), most, VISITS_BYTES, least)) VISITS.delete(key);
}
function keepVisit(key: string, v: Visit) {
  VISITS.delete(key); VISITS.set(key, v); trimVisits();
  const job: Job | undefined = v.ready?.job;
  if (!job || v.bytes !== undefined) return;
  void Promise.allSettled([job.brokerAll, job.price, job.bars, job.events, job.basis]).then(([all, ...rest]) => {
    /* a part that could not be read is read again at the next visit, as ever */
    if ([all, ...rest].some(r => r.status === 'rejected')) { if (VISITS.get(key) === v) VISITS.delete(key); return }
    /* the whole history holds the recent years' as well: one answer is kept, and a load that comes back draws once */
    job.broker = job.brokerAll;
    v.bytes = [all, ...rest].reduce((t, r) => t + (r.status === 'fulfilled' ? weigh(r.value) : 0), 0);
    trimVisits();
  });
}
let unseen: ReturnType<typeof setTimeout> | undefined;
if (typeof document !== 'undefined') onSeen(on => { clearTimeout(unseen); if (!on) unseen = setTimeout(() => trimVisits(1, 1), UNSEEN_MS) });
/** what a /bundle announces, as a text: two answers that say the same are the same data */
const announced = (f: any) => JSON.stringify([[f.price, f.broker, f.events, f.intraday, f.yieldFiles].map(l => (l || []).map((x: FileRef) => x.sha || x.name)),
  (f.algo?.files || []).map((x: any) => x.sha256), f.through, f.locked, f.history ?? null, f.kind, f.instrument ?? null, f.timeframes, f.meta ?? null]);
/** the benchmarks' rows the page read, for the next ticker they are compared with: IHSG was read again at every change of ticker.
    `through`: the last date of the chart they were read for; a chart with newer prices reads them again */
const BENCHES = new Map<string, { through: string; at: number; rows: Promise<PriceRow[]> }>(), BENCHES_KEPT = 4;
/** what the assets of a class are compared with, as the last one said: the live prices of the next one need not wait for its answer */
const CLASS_BENCH = new Map<string, string | null>(), classOf = (code: string) => code.slice(0, code.indexOf(':'));
/* the broker structures a worker answered on the stored sessions, on every candle of a chart that also holds live ones (a
   daily, weekly or monthly chart: the worker did not see the live sessions). A live candle has no broker rows (its
   session is after the broker data: the Flow shows it as such, flowTo stays) */
function onAllCandles<T extends { combos: any[]; flow?: any }>(b: T, n: number): T {
  const short = b.combos.some(c => c.net.length < n) || (b.flow && b.flow.N < n);
  if (!short) return b;
  const grow = <A extends Float64Array | Uint8Array>(a: A, make: (n: number) => A): A => { if (a.length >= n) return a; const out = make(n); out.set(a); return out };
  return { ...b, combos:b.combos.map(c => c.net.length < n ? { ...c, net:grow(c.net, k => new Float64Array(k)) } : c),
    ...(b.flow && b.flow.N < n ? { flow:{ ...b.flow, N:n, has:grow(b.flow.has, k => new Uint8Array(k)) } } : {}) };
}
/* what the opening page hears while it loads (not on a build in place): `asked`, the ticker the rights chose, as its /bundle
   is asked for (main.ts askEarly); `known` (ERRORS M821), that answer, before any file is read (main.ts tickerKnown) */
export interface Opening { asked?: (ticker: string) => void; known?: (r: Known) => void }
/** the open ticker's trade flow (loadTradeFlow), kept over a timeframe change */
let KEPT_FLOW: { key: string; rows: Promise<TradeFlowDay[]> } | null = null;
export async function liveData(stored: string | null, tf: Timeframe = 'D', bondMetric: 'yield' | 'price' = 'yield', again = false, reuse = false,
                               opening: Opening = {}): Promise<MarketData> {
  const asked = tf;
  const csrf = await session();
  mark('session');
  const locksP = lockRules();
  /* EXEC-MU-RUNTIME T5/T7: a reference file the publication's refs index names comes with its sha256 and size, and is
     checked and cached as a data file; without them (an older terminal-api or publication) it is the fixed-key copy no
     index describes, read as it comes */
  const refFile = (a: any, name: string): string | FileRef => a && (a.sha256 != null || a.bytes != null)
    ? { url:a.url, sha:a.sha256, bytes:a.bytes, name:`ref/${name}` } : a?.url;
  /* EXEC-TERMINAL-SESSION-TOGGLE item 2: a timeframe or a ticker built in place (main.ts switchTo, `again`) takes the reference
     lists the page's last load read; a load of the page reads them (a failed read is asked again next time) */
  const everything = !!edge.access()?.capabilities.includes('*');   // holds every data set, the asset shelf's included
  const openingLists: readonly ListName[] = everything ? [...LISTS, ...ASSET_LISTS] : LISTS;
  const lists = openingLists.filter(name => !(again && REFERENCES.has(name)));
  /* track guest: a remembered ticker the plan does not hold never locks the page: the first ticker of the plan instead */
  const planTickers = edge.limit('terminal.tickers');
  const firstHeld = Array.isArray(planTickers) ? planTickers[0] : undefined;
  const guess = openingTicker([stored, 'MAPI'], planTickers) || stored || 'MAPI';   // ERRORS M821: the Backtest's rule too
  const want = isIntraday(tf) ? tf : undefined;                // EXEC-INTRADAY-FEATURES C3
  const visitKey = `${stored}|${asked}|${bondMetric}`, held = again ? VISITS.get(visitKey) : undefined;
  const reusing = held && (held.ready || reuse) && Date.now() - held.at < REUSE_MS ? held : null, revisit = !!reusing && !reuse;
  /* the files of the remembered ticker and the reference lists are asked for in one request (UD601), which needs nothing but
     the session: before the catalog of a plan is read (the locks below). The remembered ticker's first answer also asks for a
     bond's yield files, so a bond needs no second /bundle (a stock has none) */
  const algo = !!algoHooks.algo;                              // FUTURE_PLAN EDGE-ALGO-FLOW: the lab build's EDGE algo parts
  /* UD601 step 2: what a load of this page asks, as a text: the shell sent it already when the last opening of this tab asked
     the same (shared/opening-ask.ts); a timeframe built in place has the lists, and what the next load asks is kept all the same */
  const opens = JSON.stringify(bundleBody(guess, OPENING_SETS, want, algo, openingLists));
  const guessP = reusing ? Promise.resolve(reusing.first)
    : bundle(guess, OPENING_SETS, csrf, want, algo, lists, again || inCell() ? null : fromShell(opens))
      .then(f => { if (!inCell()) keepAsk(opens); return f })
      // a terminal-api from before the lists refuses them (400), and one from before the bonds refuses `yield`: as before
      .catch((e: any) => e?.status === 400 ? bundle(guess, OPENING_SETS, csrf, want, algo) : Promise.reject(e))
      .catch((e: any) => e?.status === 400 ? bundle(guess, ['price', 'broker', 'events'], csrf, want, algo) : Promise.reject(e));
  guessP.catch(() => {});
  /* UD719: a kept load is drawn now; what the data service says of it today is known a moment later (main.ts switchTo) */
  const recheck: Promise<Recheck> | undefined = !revisit ? undefined : bundle(guess, OPENING_SETS, csrf, want, algo).then((f): Recheck => {
    if (announced(f) === announced(reusing!.first)) { reusing!.at = Date.now(); return 'same' }
    keepVisit(visitKey, { first:f, ready:null, at:Date.now() });       // the build that follows reads the new files from this answer
    return 'changed';
  }, (e: any): Recheck => { if (e?.status !== 401 && e?.status !== 403 && e?.status !== 404) return 'same'; VISITS.delete(visitKey); return 'refused' });
  if (revisit && !inCell()) keepAsk(opens);
  opening.asked?.(guess);
  const reference = (name: ListName) => {
    let rows = again ? REFERENCES.get(name) : undefined;
    if (!rows) {
      /* the announcement that came with the ticker's files, for the first try only: a file that fails its check is announced
         again by its own route, as is a list the answer does not hold (another ticker's refusal, an older terminal-api) */
      let given = reusing ? null : guessP.then(f => f.lists[name], () => null);
      rows = once(async () => {
        const with_ = await given; given = null;
        return rowsOf(await download(refFile(with_?.url ? with_ : await api(`/reference/${name}`, csrf), name)));
      });
      rows.catch(() => REFERENCES.delete(name));
    }
    REFERENCES.set(name, rows);
    return rows;
  };
  const tickersP = reference('tickers'), brokerRefP = reference('brokers');
  /* EXEC-TERMINAL-LOGO: ticker → logo version (sha256 prefix); a ticker without one shows its monogram */
  const versions = (rows: any[]) => Object.fromEntries(rows.map((r: any) => [r.ticker, String(r.sha256).slice(0, 12)]));
  const stockLogosP: Promise<Record<string, string>> = reference('logos').then(versions, () => ({}));
  /* a promise awaited later gets its handler at once: the ticker list is awaited only after the locks (below), and a
     refusal of it meanwhile would otherwise be an unhandled rejection besides the error liveData throws (fix-int2, M490) */
  brokerRefP.catch(() => {}); tickersP.catch(() => {});
  const locks = await locksP;
  /* EXEC-IDX-REDIS-PILOT tahap 1: the live stream opens beside the files (its first snapshot is waited for below, at most
     LIVE_WAIT_MS), for an account that holds the live prices (the beta's owner: lab stage, UD215) */
  /* ERRORS M819: an item key is never in the session answer, so the catalog decides (locks.dataset), '*' holding all */
  const idOf = (key: string) => key.split(':')[1];
  const streamed = !!locks.dataset?.(idOf(LIVE_CAPABILITY)), hourly = !streamed && !!locks.dataset?.(idOf(HOURLY_CAPABILITY));  // SY1b
  liveFeed.setMode(hourly);
  liveFeed.setHolds(t => !Array.isArray(planTickers) || planTickers.includes(t));    // the session's terminal.tickers
  const live = streamed || hourly ? liveFeed : null;
  /* EXEC-CRYPTO-PAGES T3: an instrument of the asset door is streamed too, for a holder of its data set, never as the hourly
     candle (that one is the IDX's). What it is compared with is in its /bundle answer, so its stream opens once that is here
     (`bench`); until then a stream that is already this chart's stays, any other ends */
  const askLive = (t: Timeframe, sym: string, isBond: boolean, bench?: string | null) => {
    const coin = isAssetCode(sym), ftf = live && !isBond && (!coin || streamed && holdsAssets) ? feedTimeframe(t, sym) : null;
    if (coin && ftf && bench === undefined && live!.on(ftf, sym)) return ftf;
    if (coin && bench === undefined && CLASS_BENCH.has(classOf(sym))) { const known = CLASS_BENCH.get(classOf(sym))!; bench = known === sym ? null : known }
    if (ftf && (!coin || bench !== undefined)) live!.chart(ftf, sym, coin ? bench : 'IHSG'); else liveFeed.stop();
    return ftf };
  const holdsAssets = !!locks.dataset?.(ASSET_DATASET);
  askLive(tf, guess, false);
  /* EXEC-FI-TERMINAL: the government bonds (ref/fixed_income), a group of their own in the search */
  const bondsP = reference('fixed_income').catch(() => []) as Promise<any[]>;
  /* EXEC-CRYPTO-PAGES T2: the asset list and its logos, for a holder of the data set. A list that cannot be read is no list:
     the page opens with the stocks and bonds, and an asset asked for says it is not a ticker here (ERRORS M1106) */
  const assetsP = (holdsAssets ? reference('assets').catch(() => []) : Promise.resolve([])) as Promise<any[]>;
  const logosP = !holdsAssets ? stockLogosP
    : Promise.all([stockLogosP, reference('asset_logos').then(versions, () => ({}))]).then(([a, b]) => ({ ...a, ...b }));
  const metric = bondMetric;                                  // a bond's metric (main.ts: remembered as ml.fi.metric)
  type Answer = Awaited<ReturnType<typeof bundle>>;
  const asBond = (f: Answer) => ({ ...f, price:metric === 'yield' ? f.yieldFiles : f.price, broker:[], events:[],
    intraday:undefined, through:{ price:undefined, broker:undefined } });
  /* a ticker's /bundle answer → its files and the started job (downloads begin in the worker at once) */
  const prepare = async (sym: string, first: Answer, isBond: boolean) => {
    /* M327: a bond's first answer without the chosen metric's files (the stock-only fallback above) is not read as an
       empty chart: the bond's own two datasets are asked for once more */
    const files = !isBond ? first : (metric === 'yield' ? first.yieldFiles : first.price).length ? asBond(first)
      : await bondBundle(sym, metric, csrf);
    // a ticker without the asked intraday timeframe shows its daily chart and says so (`note`; a bond has none)
    const intraday = !!want && !!files.intraday?.length;
    const tfx: Timeframe = want && !intraday ? 'D' : tf;
    const job = isBond ? checked(files, () => bondBundle(sym, metric, csrf), tfx)
      : await load(sym, ['price', 'broker', 'events'], csrf, tfx, undefined, files, intraday ? want : undefined);
    return { files, intraday, tf:tfx, job };
  };
  /* ERRORS M333: the remembered ticker's files start downloading as soon as its /bundle answers, beside the ticker list
     (a 200 answer means the ticker is published, and it says whether it is a bond); before, the download
     waited for the ticker list's own download (up to ~2 s on a first visit) */
  const isBondAnswer = (f: Answer) => f.kind === 'fixed_income' || f.yieldFiles.length > 0;   // only a bond has yield files
  const isAssetAnswer = (f: Answer) => f.kind === 'asset';                                    // its manifest says so
  const early = reusing?.ready ? Promise.resolve(reusing.ready as Awaited<ReturnType<typeof prepare>>) : guessP.then(f => prepare(guess, f, isBondAnswer(f)));
  early.catch(() => {});
  /* ERRORS M821: from this same answer (the ticker below is `guess` whenever it is published: the same candidates in the
     same order) */
  if (opening.known && !reusing) Promise.all([guessP, early]).then(([f, r]) =>
    opening.known!({ symbol:guess, bond:isBondAnswer(f), ...(isAssetAnswer(f) ? { asset:true, label:marketOf(guess, f.instrument)?.label ?? codeText(guess) } : {}),
                     timeframes:Object.keys(r.files.timeframes || {}), tf:r.tf }), () => {});
  const tickers = await tickersP as { ticker: string; name: string; type: string; sector: string | null; instrument?: string | null }[];
  const bonds = await bondsP;
  const bondOf = new Map(bonds.map((b: any) => [b.ticker as string, b]));
  const assets = (await assetsP).filter((a: any) => isAssetCode(a.ticker)) as { ticker: string; name?: string; market?: string; symbol?: string; venue?: string; pair?: string; price_decimals?: number | null }[];
  const nameOfAsset = (a: { ticker: string; symbol?: string; pair?: string }) => pairText(a.pair) || a.symbol || codeText(a.ticker);
  const assetOf = new Map(assets.map(a => [a.ticker, a]));
  const known = new Set([...tickers.map(t => t.ticker), ...bondOf.keys(), ...assetOf.keys()]);
  /* the search's right column: the market each instrument trades in, from its own data (the ticker list's `type`, a bond
     from ref/fixed_income); a bond's upper line names its country (user 2026-11-01: "ini obligasi, tapi kenapa IDX equity?") */
  const typeWord = (t: string) => t === 'stock' ? 'Equity' : t ? t[0].toUpperCase() + t.slice(1) : 'Equity';
  /* EXEC-UNIVERSE-BROKER S1.4: the ticker list's instrument (TradingView's type detail) names a security that is not a
     common share, e.g. 'etf' -> ETF; 'common' and 'Undefined' (no detail) keep the type word */
  const detail = (i?: string | null) => i && i !== 'common' && i !== 'Undefined' ? i.toUpperCase() : '';
  const sectorOf = (t: typeof tickers[number]) => t.sector && t.sector !== 'Undefined' ? t.sector
    : detail(t.instrument) || (t.type === 'index' ? 'Index' : t.sector === 'Undefined' || !t.sector ? 'Other' : t.sector);
  /* track guest: every ticker of the list is searchable; one the plan does not hold is marked (search.ts opens the box) */
  const lockedOf = (t: string) => locks.ticker(t) ? { locked:true } : {};
  /* EXEC-CRYPTO-PAGES T2: `group`, the market an instrument stands under in the search; an asset's is its class as its list
     names it (asset_class.class_name), with the exchange its candles come from in the place of a sector (a coin has no
     category yet: step S1) and its pair as what a person reads (UD714) */
  const OTHER_MARKET = 'Other';
  const instruments: Instrument[] = [...tickers.map(t => [t.ticker, t.name || t.ticker, sectorOf(t), 0,
      { market:`IDX · ${detail(t.instrument) || typeWord(t.type)}`, group:'IDX', ...lockedOf(t.ticker) }] as Instrument),
    ...bonds.map((b: any) => [b.ticker, b.name || b.ticker, 'Fixed income', 0, { market:'Fixed income', group:'Fixed income', place:b.country || undefined, ...lockedOf(b.ticker) }] as Instrument),
    ...assets.map(a => { const symbol = a.symbol || codeText(a.ticker), market = a.market || OTHER_MARKET, decimals = decimalsOf(a.price_decimals);
      return [a.ticker, a.name || symbol, market, 0, { market, group:market, place:a.venue || undefined, label:nameOfAsset(a), symbol, ...(decimals === null ? {} : { decimals }), ...lockedOf(a.ticker) }] as Instrument })];
  /* the markets of the search, in the order of its choices: the exchange's own, each asset class, the bonds */
  const markets = [...new Set([...(tickers.length ? ['IDX'] : []), ...assets.map(a => a.market || OTHER_MARKET), ...(bonds.length ? ['Fixed income'] : [])])];
  const open = (t: string | null | undefined) => !!t && known.has(t) && !locks.ticker(t);
  /* ERRORS M821: the candidates of `guess`, in its order (the plan's first ticker included), so the ticker drawn first
     (opening.known) is the ticker loaded whenever it is published */
  const SYMBOL = [stored, 'MAPI', firstHeld].find(open) ?? tickers.find(t => open(t.ticker))?.ticker ?? bonds.find((b: any) => open(b.ticker))?.ticker;
  if (!SYMBOL) throw new TerminalError(edge.guest ? NO_TICKER_VISITOR : NO_TICKER);
  const bond = bondOf.get(SYMBOL);
  const asset = assetOf.has(SYMBOL);
  const isIndex = tickers.some(t => t.ticker === SYMBOL && t.type === 'index');     // EXEC-IHSG-FLOW
  /* the ticker's own request failed, its repeat too (api, AGAIN_MS): that is the message; asked again here it would be the same
     question for a third and a fourth time (M1081) */
  const first = SYMBOL === guess ? await guessP : null;
  const ready = first && isBondAnswer(first) === !!bond ? await early
    : await prepare(SYMBOL, await bundle(SYMBOL, bond ? ['yield', 'price'] : asset ? ['price'] : ['price', 'broker', 'events'], csrf, want, algo && !bond && !asset), !!bond);
  const { files, intraday, job } = ready;
  /* EXEC-CRYPTO-PAGES T2: an instrument of the asset door is drawn with its market's own properties, or not at all */
  const market = asset ? marketOf(SYMBOL, files.instrument) : null;
  if (asset && !market) throw new TerminalError(`${nameOfAsset(assetOf.get(SYMBOL)!)} cannot be shown yet: its market's days and clock are not published.`);
  tf = ready.tf;
  if (first) keepVisit(visitKey, reusing?.ready ? reusing : { first, ready, at:Date.now() });
  if (market) CLASS_BENCH.set(classOf(SYMBOL), market.benchmark?.ticker ?? SYMBOL);
  const feedTf = askLive(tf, SYMBOL, !!bond, market?.benchmark?.ticker ?? null);

  mark('ticker list and bundle');
  const storedRows = await job.price;                      // daily sessions
  const storedBars = intraday ? (await job.bars) || [] : null;   // the intraday candles, keyed by their open time (WIB)
  mark('price read');
  /* EXEC-IDX-REDIS-PILOT tahap 1: the hand-off rule (storage wins): a ticker's live bars after its newest stored candle */
  /* UD719: a ticker that was open a moment ago comes back with the live bars it had, and the stream's snapshot moves its newest
     candle on in place; when a candle has opened meanwhile, the chart waits for it */
  if (feedTf && !(revisit && live!.upToDate(feedTf, SYMBOL))) { await live!.ready(); mark('live snapshot') }
  const offset = files.offset || 0;
  const keyOf = (b: LiveBar) => liveKey(b, offset);
  const withLive = <T extends { d: string }>(ticker: string, base: T[]): (T | PriceRow)[] => {
    const add = feedTf ? handOff(base, live!.store.bars(feedTf, ticker), keyOf) : [];
    return add.length ? [...base, ...add] : base;
  };
  const rows = (intraday ? storedRows : withLive(SYMBOL, storedRows)) as PriceRow[];
  const bars = storedBars ? withLive(SYMBOL, storedBars) as PriceRow[] : null;
  const storedLast = (storedBars || storedRows).at(-1)?.d ?? '';
  const NAME = market?.label ?? SYMBOL, textOf = (code: string) => { const a = assetOf.get(code); return a ? nameOfAsset(a) : codeText(code) };   // what a person reads for a code
  if (!rows.length && !bars?.length) throw new TerminalError(`No price data is published for ${NAME}.`);
  /* EXEC-TERMINAL-WM: the chart's candles (daily, or built from the daily sessions); `ends` = each candle's last session.
     EXEC-INTRADAY-FEATURES C3: an intraday candle's session is its key's date; `dayOf` = the daily session each candle
     shows for the daily figures (Flow, Bandar, Broker, a daily-only indicator; C4, timeframe.ts dayOfCandles) */
  const sessions = rows.map(r => r.d), groups = buckets(sessions, intraday ? 'D' : tf);
  const candles = bars || aggregateRows(rows, tf), ends = bars ? bars.map(b => dayOfKey(b.d)) : groups.ends;
  const dayOf = bars ? dayOfCandles(bars.map(b => b.d), sessions) : undefined;
  const ohlc: Bar[] = candles.map(r => ({ time:r.d, open:r.o, high:r.h, low:r.l, close:r.c }));
  const volume: VolumePoint[] = candles.map(volumePoint);
  const lineData: Point[] = ohlc.map(b => ({ time:b.time, value:b.close }));
  const dates = ohlc.map(b => b.time), N = dates.length;
  /* intraday: another ticker's bars of the same timeframe (IHSG, a compare series, an added asset); read once a load (a
     live change aligns them again: M.live) */
  const read = new Map<string, Promise<PriceRow[]>>();
  const readOnce = (key: string, f: () => Promise<PriceRow[]>) => { let p = read.get(key);
    if (!p) { p = f(); read.set(key, p); p.catch(() => read.delete(key)) } return p };
  const barsOf = async (ticker: string) => ticker === SYMBOL && bars ? bars
    : readOnce(`bars|${ticker}`, async () => (await (await load(ticker, ['price'], csrf, 'D', undefined, undefined, want, offset)).bars) || []);
  const dailyOf = (ticker: string) => readOnce(`daily|${ticker}`, () => prices(ticker, csrf));
  /* the candle a date falls on: intraday, the first candle of the first session on or after it */
  const firstCandleOn = (d: string) => { let lo = 0, hi = N; while (lo < hi) { const m = (lo + hi) >> 1; if (ends[m] < d) lo = m + 1; else hi = m } return lo };
  const barOf = (d: string) => intraday ? (N ? dates[Math.min(firstCandleOn(d), N - 1)] : null) : candleOf(d, groups, sessions);
  /* the daily figures on the candles: a session's values on the candles that show it (dayOf), its broker rows' first and
     last session as candle indices. EXEC-REFINE-17DEC RF49 (ERRORS M1012): one plain loop per combination; the typed array's
     `from` with a function per candle held the page 134-142 ms at a 15M switch (AALI, 6,065 candles), the loop 10 times less */
  const onTheCandles = <T extends { combos: any[]; flowFrom: number; flowTo: number; flow?: any }>(b: T): T => {
    if (!dayOf) return onAllCandles(b, N);
    let from = N, to = -1;
    dayOf.forEach((d, i) => { if (d >= 0 && d >= b.flowFrom && d <= b.flowTo) { if (i < from) from = i; to = i } });
    const n = dayOf.length;
    return { ...b, flowFrom:from, flowTo:to, combos:b.combos.map(c => {
      const src = c.net, out = new Float64Array(n);
      for (let i = 0; i < n; i++) { const d = dayOf[i]; if (d >= 0) out[i] = src[d] || 0 }
      return { ...c, net:out };
    }) };
  };

  /* the benchmark for Statistics → Relative performance: IHSG for an IDX security; for an instrument of the asset door the
     one its market names (`market.benchmark`, from data: BTCUSDT for a coin), or none (the benchmark itself, a class
     without one). Sessions before its first close take its first close */
  const BENCH = market ? market.benchmark?.ticker ?? null : 'IHSG';
  const benchName = market ? market.benchmark?.name ?? '' : 'Composite Index';
  let ihsgP: Promise<{ d: string; c: number }[]> | null = null;
  const benchKey = `${BENCH}|${intraday ? want : 'D'}|${intraday ? offset : 0}`, benchThrough = String((intraday ? files.meta?.last : files.through.price) ?? '');
  const benchRows = (): Promise<PriceRow[]> => {
    const have = BENCHES.get(benchKey);
    if (have && have.through >= benchThrough && Date.now() - have.at < REUSE_MS) return have.rows;
    const kept = { through:benchThrough, at:Date.now(), rows:(intraday ? barsOf(BENCH!) : dailyOf(BENCH!)) as Promise<PriceRow[]> };
    BENCHES.delete(benchKey); BENCHES.set(benchKey, kept);
    for (const old of [...BENCHES.keys()].slice(0, Math.max(0, BENCHES.size - BENCHES_KEPT))) BENCHES.delete(old);
    kept.rows.catch(() => { if (BENCHES.get(benchKey) === kept) BENCHES.delete(benchKey) });
    return kept.rows;
  };
  const ihsgRows = () => ihsgP ||= SYMBOL === BENCH ? Promise.resolve(intraday ? bars! : rows) : benchRows();
  const loadIhsg = async (): Promise<Point[]> => {
    // 3e: a principal that does not hold IHSG (a visitor, the free plan: decision D3) is never sent to ask for it
    if (SYMBOL !== BENCH && locks.ticker(BENCH!)) throw new LockedData({ kind:'ticker', id:BENCH!, name:benchName });
    return ihsgOnCandles(dates, alignTo(dates, withLive(BENCH!, await ihsgRows()), intraday ? dates : ends));
  };

  /* broker files: Flow Timeline (net per broker × investor type × board) and Broker activity (every broker date, EXEC-BROKER-FULL) */
  const brokerOf = async (stage: Promise<BrokerAnswer>) => {
    const b = onTheCandles(await stage);
    const brokerTypes = new Map((await brokerRefP.catch(() => [])).map((r: any) => [r.code, r.type] as [string, string]));
    return {
      combos:b.combos.map(c => ({ ...c, tilt:0 })) as Combo[], flowFrom:b.flowFrom, flowTo:b.flowTo, flow:b.flow,
      broker:{ dates:b.dates, rows:(d: number) => b.rows[d] || [], label:SYMBOL,
               category:(code: string) => brokerTypes.get(code) === 'Foreign' ? 'F' : 'L' }
    };
  };
  const broker = brokerOf(job.broker), brokerAll = brokerOf(job.brokerAll);
  broker.catch(() => {}); brokerAll.catch(() => {});

  const catalog = COMPARE.filter(c => known.has(c.symbol));
  const loadCompare = async (id: string) => {
    const spec = catalog.find(c => c.id === id); if (!spec) return [];
    const series = spec.symbol === BENCH ? await ihsgRows() : intraday ? await barsOf(spec.symbol) : spec.symbol === SYMBOL ? rows : await prices(spec.symbol, csrf);
    return alignTo(dates, series, intraday ? dates : ends);
  };

  /* EXEC-TERMINAL-ASSETS (user 2026-10-28: "ketika kita add asset, maka yang keluar adalah search box exactly sama seperti
     kalau kita search ticker ... maksimal 2"; "Menambah aset hanya menambah flow timeline di bawah"): any published ticker
     as candles on the chart's candles, and its broker files as Flow Timeline combos on the chart's sessions (the worker
     puts them there, `dates`); the right panel stays the chart's own ticker */
  /* 3e (the 3e checker TL-1): an added asset the principal does not hold (its ticker, or broker data for its Flow
     Timeline) is never asked for; the loaders reject with LockedData, as the IHSG of Statistics does, so every caller
     (the restore of the last visit, the + search, the settings' Symbol) says Locked and opens the box */
  const tickerLock = (t: string) => new LockedData({ kind:'ticker', id:t, name:instruments.find(i => i[0] === t)?.[1] || t });
  const brokerLocked = (files.locked || []).includes('broker');            // the chart's answer: broker data is closed
  const loadAsset = async (ticker: string): Promise<AssetBar[]> => {
    if (locks.ticker(ticker)) throw tickerLock(ticker);
    if (!known.has(ticker)) return [];
    /* EXEC-FI-TERMINAL (user 2026-11-01: a bond as a comparison on a stock chart): its yield file alone (one pack), on the
       chart's candles with the 3-session carry; a bond has no intraday bars */
    if (bondOf.has(ticker)) {
      if (intraday) return [];
      const ask = async () => { const f = await bundle(ticker, ['yield'], csrf);
        return { ...f, price:f.yieldFiles, broker:[], events:[], intraday:undefined, through:{ price:undefined, broker:undefined } } };
      return alignCandlesCarry(sessions, groups, await checked(await ask(), ask, 'D').price);
    }
    if (intraday) return alignBars(dates, withLive(ticker, await barsOf(ticker)) as PriceRow[]);
    const daily = ticker === SYMBOL ? rows : await dailyOf(ticker);
    return alignCandles(sessions, groups, withLive(ticker, daily) as PriceRow[]);
  };
  const loadAssetFlow = async (ticker: string) => {
    if (locks.ticker(ticker)) throw tickerLock(ticker);
    if (brokerLocked) throw new LockedData({ kind:'feature', id:'terminal.dataset:broker', name:'Broker data' });
    const files = await bundle(ticker, ['broker'], csrf);
    const asset = await load(ticker, ['broker'], csrf, intraday ? 'D' : tf, sessions, files);   // a broker-only answer: no price or events files
    const part = async (stage: Promise<BrokerAnswer>) => {
      const b = onTheCandles(await stage);
      return { combos:b.combos.map(c => ({ ...c, tilt:0 })) as Combo[], flowFrom:b.flowFrom, flowTo:b.flowTo };
    };
    const recent = part(asset.broker), all = part(asset.brokerAll);
    recent.catch(() => {}); all.catch(() => {});
    return { recent, all, through:files.through.broker };
  };

  const loadEvents = async (): Promise<MarketEvent[]> => (await job.events).flatMap((r: any, k) => {
    const type = r.family === 'CORPORATE_ACTION' ? EVENT_TYPE[r.type] : undefined;
    if (!type || r.d < (intraday ? ends[0] : sessions[0])) return [];
    // the marker sits on the candle that holds the first session on or after the date; a date still to come has no candle:
    // it stands after the last one (it was drawn on the last candle, as if it had happened that day: ERRORS M1098)
    const ahead = N ? slotsAhead(r.d, ends[N - 1], tf, intraday ? Math.max(1, Math.round(N / Math.max(1, sessions.length))) : 1) : 0;
    const at = ahead ? undefined : barOf(r.d) ?? undefined;
    /* T9 (user 2026-10-26): the published detail rows; a value the source leaves blank shows "Unavailable" */
    const rows: [string, string][] = Array.isArray(r.detail)
      ? r.detail.map(([label, value, kind]: [string, unknown, string]) => [label, detailText(value, kind)] as [string, string])
      : [[roleLabel(r.role || 'Date'), longDates(r.d)]];
    if (r.instrument) rows.push(['Instrument', r.instrument]);
    return [{ id:`${SYMBOL}-${type}-${r.d}-${k}`, type, date:r.d, label:longDates(r.d), at, ...(ahead ? { ahead } : {}), title:r.title || EVENT_TITLE[type], rows }];
  });

  /* EXEC-TERMINAL-FLOW-IND: Insider Net Change reads the insider rows of the same events file; Institutional vs Retail
     Net the brokers' classification (absent from a reference file published before it: no list, no value) */
  /* EXEC-QA5-FIX (QA 2026-11-07, F2-03): a ticker with no events file published has no insider rows to read; that is "not
     available", not a flat "Rp 0" (the indicator says so) */
  const loadInsider = async (): Promise<InsiderTx[]> => { if (!files.events?.length) throw new NotPublished('no events file'); return (await job.events).flatMap((r: any) =>
    r.family === 'INSIDER' && (r.action === 'BUY' || r.action === 'SELL') && Number.isFinite(r.value) ? [{ d:r.d, value:r.action === 'BUY' ? r.value : -r.value }] : []) };
  /* EXEC-TRADE-FLOW-IND: the ticker's trade flow, asked once, the first time an indicator reads it (never with the
     opening: PAGE_PERFORMANCE.md rule 7, no read that counts in the quota for a visitor who draws no such indicator).
     A locked dataset rejects as the other locked reads do; a ticker without a file (an index, a bond, a stock listed
     before the source's first date and not traded since) or a data service that does not know the dataset yet has none
     (NotPublished); any other failure is a read that may be asked again, so it is not kept (ERRORS M1406). Its lots are as
     traded: they are put on the newest share basis here, by the corporate actions of the events file, so a candle of
     several sessions adds lots of one basis (ERRORS M1401; events that cannot be read leave them as traded) */
  /* ERRORS M1406 (A5-F2): kept while the ticker is open, so a timeframe change, which builds the page's data again, asks no new /bundle
     (each counts four files of files_per_hour). `flowKey`: the ticker and what is published of it (the price and broker files'
     dates and the events file the lots' basis comes from), so a new publication is read again */
  const flowKey = [SYMBOL, files.through.price, files.through.broker, ...files.events.map(f => f.sha)].join('|');
  if (!again || KEPT_FLOW?.key !== flowKey) KEPT_FLOW = null;   // `again`: built in place (a timeframe change); a load of the page reads it anew
  const loadTradeFlow = (): Promise<TradeFlowDay[]> => { if (KEPT_FLOW?.key === flowKey) return KEPT_FLOW.rows; const p = (async () => {
    const [f, lots] = await Promise.all([bundle(SYMBOL, ['trade_flow'], csrf).catch(e => { throw e?.status === 400 || e?.status === 404 ? new NotPublished('trade flow') : e }),
      job.basis.catch(() => [] as BasisRow[])]);
    if (f.locked.includes('trade_flow')) throw new LockedData({ kind:'feature', id:'terminal.dataset:trade_flow', name:'Trade flow data' });
    if (!f.tradeFlow.length) throw new NotPublished('no trade flow file');
    const factor = lotFactor(tradedSteps(lots));
    const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : 0, cnt = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null;
    return (await Promise.all(f.tradeFlow.map(download))).flatMap(rowsOf).filter((r: any) => typeof r.d === 'string')
      .map((r: any) => ({ d:r.d.slice(0, 10), bv:num(r.bv), sv:num(r.sv), bl:num(r.bl), sl:num(r.sl), bf:cnt(r.bf), sf:cnt(r.sf) }))
      .map(r => { const k = factor(r.d); return k === 1 ? r : { ...r, bl:r.bl * k, sl:r.sl * k } })
      .sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0);
  })(); const kept = KEPT_FLOW = { key:flowKey, rows:p }; p.catch(e => { if (!(e instanceof NotPublished) && KEPT_FLOW === kept) KEPT_FLOW = null }); return p };
  const brokerInfo = brokerRefP.then((rows: any[]) => Object.fromEntries(rows.filter(r => typeof r.code === 'string').map(r => [r.code,
    { name: typeof r.name === 'string' ? r.name : '', cls: typeof r.classification === 'string' ? r.classification : null }])), () => ({}));
  /* a list that could not be read rejects (ERRORS M1406: it read as "no classification published") */
  const brokerClass = brokerRefP.then((rows: any[]) => Object.fromEntries(rows.filter(r => typeof r.classification === 'string').map(r => [r.code, r.classification])));
  brokerClass.catch(() => {});

  return {
    /* ERRORS M333: the logo list arrives after the chart (main.ts setLogos); a bond shows its country's flag */
    mode:'live', symbol:SYMBOL, ...(storedRows.length ? { storedDay:storedRows[storedRows.length - 1].d } : {}), ...(recheck ? { recheck } : {}), instruments, markets, locks, ohlc, volume, lineData, catalog, loadCompare, ihsg:[], ...(BENCH ? { loadIhsg } : {}), logosLater:logosP,
    ...(market ? { market } : {}),
    countries:Object.fromEntries(bonds.filter((b: any) => b.country).map((b: any) => [b.ticker, b.country])),
    loadInsider, brokerClass, brokerInfo,
    ...(bond || isIndex || asset ? {} : { loadTradeFlow }),     // the day's trades by size are an IDX share's (no file for a bond, an index or an instrument of the asset door)
    loadAsset, loadAssetFlow, isBond:(t: string) => bondOf.has(t), isAsset:(t: string) => assetOf.has(t),
    combos:[], flowSource:'real', flowFrom:N,
    ...(files.algo && !bond && !asset ? { algo:files.algo } : {}),     // FUTURE_PLAN EDGE-ALGO-FLOW (lab build only)
    broker: { dates:[], rows:() => [], label:SYMBOL, category:() => 'L' },
    later: { broker, brokerAll },
    tf, endDates:ends, barOf,
    // EXEC-INV-AUTO: the Corr. of Broker inventory's defaults; EXEC-REFINE-23DEC D22: the candles of the Broker inventory window
    dailyClose:{ d:sessions, c:rows.map(r => r.c), o:rows.map(r => r.o), h:rows.map(r => r.h), l:rows.map(r => r.l) },
    through: files.through,
    // EXEC-INTRADAY-FEATURES C3-C4: the timeframes the ticker has, and on an intraday chart the daily sessions behind
    // the daily figures, the session each candle shows (dayOf) and the timeframe's bars per year
    timeframes:Object.keys(files.timeframes || {}),
    yearBars:Object.values(files.timeframes || {}).flatMap(s => typeof s?.bars_per_year === 'number' && s.bars_per_year > 0 ? [s.bars_per_year] : []),
    // a locked timeframe is not "not published": the page opens the lock box instead (main.ts lockedPage)
    // a ticker asked for (an address typed or kept) that no list holds: the chart in its place says so (ERRORS M1106)
    ...(stored && !known.has(stored) && stored !== SYMBOL ? { note:`${textOf(stored)} is not a ticker in EDGE; showing ${NAME}.` }
      : want && !intraday && !(files.locked || []).includes('intraday') ? { note:`No ${want.toUpperCase()} data is published for ${NAME}; showing the daily chart.` } : {}),
    lockedData:files.locked || [], ...(files.history ? { history:files.history } : {}),
    // a principal without the broker data has no Flow input at all (as a bond): no Flow Timeline, readout or broker panel
    ...((files.locked || []).includes('broker') ? { later:undefined } : {}),
    ...(intraday && dayOf ? { intraday:{ dayOf, days:sessions, daily:rows, barsPerYear:files.meta?.barsPerYear, first:files.meta?.first, last:files.meta?.last } } : {}),
    loadEvents,
    ...(isIndex ? { index:true as const } : {}),
    ...(feedTf ? { live:{ tf:feedTf, offset, storedLast, bench:BENCH, ...(intraday ? {} : { daily:rows }), ihsg:loadIhsg, asset:loadAsset } } : {}),
    ...(bond ? { fixedIncome:{ metric, name:bond.name || SYMBOL, country:bond.country || '',
                               units:{ yield:bond.yield_unit ?? undefined, price:bond.price_unit ?? undefined } }, later:undefined } : {}),
    // an instrument of the asset door has no broker or events files: no Flow input at all, as a bond
    ...(asset ? { later:undefined } : {}),
    ...(asset || bond ? { noEvents:true as const } : {}),
    // the broker-action gauge has no approved formula yet; the Bandar detector's sums and verdict live in Top brokers
    // (EXEC-BANDAR-MERGE, user 2026-11-01: "Pakai opsi 10 ya Tarik tambang")
    hide: { brokerGauge:true, bandar:true }
  };
}
