/* One publication of the Terminal, read with the clients of the two workers that read it already (their rules: the key
   goes to terminal-api alone, every file on the bucket's origin, its size and sha256 checked, retries with a pause).
   Needed: price, actions, the stocks' names, every broker day of the window. The rest may be missing from a publication:
   its figures are then missing too, with the reason in the log and in the table. One that is named but cannot be fetched
   fails the round, which is tried again in a minute (a table without it would stand until the next publication); only a
   `lenient` round, after two failed ones, goes on without it, so it never holds the prices back for long. */
import crypto from 'node:crypto';
import { DataError } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { Columnar } from '../../edge-bff/backtest/src/core/datafile.ts';
import { indicatorTimeframes } from '../../edge-bff/backtest/src/core/registry.ts';
import { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import { TerminalApi as PageApi } from '../../broker-pnl-worker/src/api.ts';
import { brokerDayDate, decodeBrokerDay, type BrokerDay } from '../../screener-worker/src/broker.ts';
import { buildFrame, type FrameDesc } from '../../screener-worker/src/intraday.ts';
import { errorFields, log } from '../../screener-worker/src/log.ts';
import { TerminalApi } from '../../screener-worker/src/refresh.ts';
import { referenceHash, type IndexEntry, type PublicationState, type SnapshotReference } from '../../screener-worker/src/snapshot.ts';
import { STOCK_LISTS_REASONS, parseStockLists } from '../../screener-worker/src/stocklists.ts';
import { readCatalog } from './build.ts';
import { PAST_DAYS } from './past.ts';
import type { SeriesDef } from './calc.ts';
import type { Config } from './config.ts';
import type { PriceDoc } from './prices.ts';
import type { DayRef } from './flows.ts';
import type { Page } from './page.ts';
import { PAGES, pageInds, type PageDocs } from './pages.ts';

/** the broker days read: as many as a figure against its own past asks for (past.ts); every other figure reads the newest BASE_DAYS of them (build.ts) */
export const BROKER_DAYS = PAST_DAYS;
/** the trade flow of as many days, and the file of 60 days it stands beside until the publisher writes it (UD948) */
const TRADE = ['tradeflow-long', 'tradeflow'];
/** the Radar's result days read: as many as its publisher keeps a board of (apps/terminal-publisher/radar.py BOARD_DATES) */
export const RADAR_DAYS = 20;
/** `boards`: the newest result day first */
export interface RadarDocs { meta: any; boards: any[] }
export interface Docs { state: PublicationState; ref: SnapshotReference; files: Record<string, string>; price: Columnar; actions: Columnar; mcap?: Columnar; tradeflow?: Columnar; broker: BrokerDay[]; radar: RadarDocs | null; /** the files of other EDGE pages whose figures are indicators here (pages.ts) */ pages: PageDocs; unreadable: { file: string; reason: string; /** it could not be had now, not: its content is wrong */ later?: boolean }[]; frames(known: ReadonlySet<string>, through: string): Promise<FrameDesc[]> }

export class Publication {
  private client: TerminalClient; private api: TerminalApi; private pages: PageApi; private onBucket: (u: string) => boolean; private series: readonly SeriesDef[]; private lenient: boolean; private timeframes = readCatalog().timeframes; private catalog = readCatalog();
  constructor(cfg: Config, series: readonly SeriesDef[], o: { lenient?: boolean; fetch?: typeof fetch } = {}) {
    const fetcher = o.fetch; this.series = series; this.lenient = !!o.lenient;
    const t = cfg.terminal, api = { url: t.url, proxyKey: t.proxyKey, retries: t.retries, retryBaseMs: t.retryBaseMs, timeoutMs: t.timeoutMs, maxBytes: 64_000_000, ...(fetcher ? { fetch: fetcher } : {}) };
    this.client = new TerminalClient({ ...t, ...(fetcher ? { fetch: fetcher } : {}) }); this.api = new TerminalApi({ ...api, concurrency: t.concurrency }); this.pages = new PageApi({ ...api, fileOrigin: t.fileOrigin }); this.onBucket = this.pages.fileOrigin;
  }
  state(): Promise<PublicationState> { return this.api.state() }
  /** the lists refused or not to be had in this round. A refusal may end by itself: the engine and the live site's terminal-api deploy at the same moment, and the older one still answers that a new page's files are not
      this service's (2026-12-27, ERRORS M1716). So they are asked for again (server.ts AGAIN), and the round says "the same" while nothing changed */
  readonly refused: string[] = [];
  /** every broker day the publication names, the oldest first: far more than a table reads (flows.ts) */
  brokerDays(st: PublicationState): DayRef[] { return Object.entries(st.xsection ?? {}).flatMap(([n, x]) => { const d = brokerDayDate(n); return d ? [{ date: d, sha256: x.sha256 }] : [] }).sort((a, b) => a.date < b.date ? -1 : 1) }
  /** a broker's class by its code, as `read` found it */
  classes: Record<string, string> = {};
  /** some of those days, one after the other: a few links at a time, for they live for minutes */
  async *readBrokerDays(st: PublicationState, days: readonly DayRef[]): AsyncGenerator<BrokerDay> {
    const index = st.xsection ?? {}; for (let k = 0; k < days.length; k += 16) { const names = days.slice(k, k + 16).map(d => `broker-${d.date}`), g = await this.pages.grant('xsection', names, n => index[n] as any), docs = await Promise.all(names.map(n => this.client.file({ url: g.get(n)?.url ?? '', sha256: index[n].sha256, bytes: index[n].bytes }, `The ${n} file`, n)));
      for (const [j, n] of names.entries()) yield decodeBrokerDay(docs[j].doc, n, index[n].sha256) }
  }
  /** the file of every daily bar (prices.ts), by what it holds */
  priceSha(st: PublicationState): string | null { return st.xsection?.price?.sha256 ?? null }
  async readPrices(st: PublicationState): Promise<PriceDoc> { const index = st.xsection as any, g = await this.pages.grant('xsection', ['price'], n => index[n]); return (await this.client.file({ url: g.get('price')?.url ?? '', sha256: index.price.sha256, bytes: index.price.bytes }, 'The price file', 'price')).doc as unknown as PriceDoc }
  /** what a publication may lack: null when it is not there or not this service's to read (404, 403) or, in a lenient round, not to be had */
  private async maybe<T>(name: string, get: () => Promise<T>): Promise<T | null> {
    try { return await get() } catch (e) { const d = e as DataError & { details?: { status?: number; upstream?: string } }; log('warn', 'file_left_out', { name, ...errorFields(e) }); if (d.code === 'DATA_UNAVAILABLE' && !(d.details?.status === 403 && d.details.upstream) && !this.lenient) throw e; if (d.code === 'DATA_UNAVAILABLE') this.refused.push(name); return null }
  }
  private async reference(name: string): Promise<{ sha256: string; doc: Columnar } | null> {
    return this.maybe(name, async () => { const r = await this.api.referenceFile(name); if (!r.sha256 || !r.bytes || !this.onBucket(r.url)) throw new DataError('DATA_MISSING', `The ${name} reference is not indexed, or not on the bucket.`, name); return { sha256: r.sha256, doc: (await this.client.file({ url: r.url, sha256: r.sha256, bytes: r.bytes }, `The ${name} reference`, name)).doc } });
  }
  private async refs(): Promise<SnapshotReference> {
    const tickers = await this.client.reference('tickers'), b = await this.reference('brokers'), l = await this.reference('stock_lists'), d = b?.doc as any, text = (v: any, k: number) => typeof v?.[k] === 'string' && v[k] ? v[k] as string : undefined;
    let stockLists: any = { reason: STOCK_LISTS_REASONS.not_indexed }; if (l) try { stockLists = { sha256: l.sha256, lists: parseStockLists(l.doc as any) } } catch (e) { log('warn', 'stock_lists_unavailable', errorFields(e)); stockLists = { reason: STOCK_LISTS_REASONS.unreadable } }
    const brokerList = Array.isArray(d?.code) ? d.code.flatMap((c: any, k: number) => typeof c === 'string' && c ? [{ code: c, name: text(d.name, k) ?? '', ...(text(d.type, k) ? { type: text(d.type, k) } : {}), ...(text(d.classification, k) ? { cls: text(d.classification, k) } : {}) }] : []) : [];
    return { ...tickers, ...(brokerList.length ? { brokerList, brokerClasses: Object.fromEntries(brokerList.filter((x: any) => x.cls).map((x: any) => [x.code, x.cls])) } : {}), stockLists };
  }
  private async radarIndex(): Promise<Record<string, IndexEntry>> {
    return await this.maybe('radar', async () => { const x = (await this.pages.pageIndex('radar' as any)).files, boards = Object.keys(x).filter(n => /^radar-board-\d{4}-\d\d-\d\d$/.test(n)).sort().slice(-RADAR_DAYS); return boards.length && x['radar-meta'] ? { 'radar-meta': x['radar-meta'] as IndexEntry, ...Object.fromEntries(boards.map(n => [n, x[n] as IndexEntry])) } : {} }) ?? {};
  }
  /** The files the catalog takes from other EDGE pages (pages.ts), by the page. A page's figures stand under the day of the broker data or of the prices: its files of an earlier day (its refresh failed, or is not done yet)
      are left out until they are made */
  private async pageIndexes(day: Record<Page['day'], string | null | undefined>): Promise<[string, Record<string, IndexEntry>][]> {
    const out: [string, Record<string, IndexEntry>][] = []; for (const [k, p] of Object.entries(PAGES)) {
      const x = await this.maybe(k, async () => (await this.pages.pageIndex(k as any)).files) ?? {}, there = p.files(pageInds(this.catalog, k), Object.keys(x)).filter(n => x[n]), late = there.filter(n => x[n].as_of !== day[p.day]);
      if (late.length) log('warn', 'file_left_out', { name: k, reason: `${late.length} files are of ${x[late[0]].as_of}, the ${p.day} data of ${day[p.day]}` }); out.push([k, Object.fromEntries(there.filter(n => !late.includes(n)).map(n => [n, x[n] as IndexEntry]))]) }
    return out;
  }
  /** What the publication names, read when `held` (the files of the table in use) differs; null when it is the same. */
  async read(st: PublicationState, held: Record<string, string> | null): Promise<Docs | null> {
    const index = st.xsection ?? {}, defs = this.series, tfs = [...new Set([...defs.flatMap(d => [d.ref, d.lhs, d.rhs, d.now, d.ev]).filter(Boolean).flatMap(r => indicatorTimeframes(r, '').map(x => String(x.timeframe))), ...this.timeframes])].filter(tf => index[`intraday-${tf}`]);
    for (const n of ['price', 'actions']) if (!index[n]) throw new DataError('DATA_UNAVAILABLE', `The publication of ${st.finished_at} names no ${n} file.`, n);
    const days = Object.keys(index).filter(n => /^broker-\d{4}-\d\d-\d\d$/.test(n)).sort().slice(-BROKER_DAYS), flow = TRADE.find(n => index[n]), names = ['price', 'actions', ...['mcap', flow ?? ''].filter(n => index[n]), ...tfs.map(tf => `intraday-${tf}`), ...days];
    const ref = await this.refs(); this.classes = ref.brokerClasses ?? {}; const radar = await this.radarIndex(), shown = await this.pageIndexes({ broker: days.at(-1)?.slice('broker-'.length), price: st.price_through }), files: Record<string, string> = { reference: referenceHash(ref), brokers: crypto.createHash('sha256').update(JSON.stringify(ref.brokerList ?? [])).digest('hex'), ...Object.fromEntries([...names.map(n => [n, index[n].sha256]), ...[radar, ...shown.map(x => x[1])].flatMap(x => Object.entries(x)).map(([n, e]) => [n, e.sha256]), ...this.refused.map(n => [`${n}, its list`, 'refused'])]) };
    if (held && Object.keys(held).length === Object.keys(files).length && Object.entries(files).every(([n, s]) => held[n] === s)) return null;
    const url = new Map<string, string>(), missing: string[] = [];
    for (const n of names) if (!await this.client.cached({ ticker: 'XSECTION', generated_at: null, granted_at: 0, expires_in_seconds: null, datasets: { price: { data_through: null, first_year: null, files: [{ url: '', sha256: index[n].sha256, bytes: index[n].bytes }] } } } as never)) missing.push(n);
    /** a presigned link lives for minutes: each batch is asked for just before it is read */
    const link = async (batch: string[]) => { const ask = batch.filter(n => missing.includes(n)); if (ask.length) for (const [n, g] of await this.pages.grant('xsection', ask, n => index[n] as any)) url.set(n, g.url) };
    const doc = async (n: string) => (await this.client.file({ url: url.get(n) ?? '', sha256: index[n].sha256, bytes: index[n].bytes }, `The ${n} file`, n)).doc, unreadable: Docs['unreadable'] = [];
    const optional = async <T>(n: string, f: () => Promise<T>): Promise<T | undefined> => {
      // its link may have expired (403) or the bucket be away: a failed round; a file whose content is wrong stays wrong: left out
      try { return await f() } catch (e) { if ((e as DataError).code === 'DATA_UNAVAILABLE' && !this.lenient) throw e; const reason = String((e as Error).message).slice(0, 300); log('warn', 'file_left_out', { name: n, reason }); unreadable.push({ file: n, reason, ...((e as DataError).code === 'DATA_UNAVAILABLE' ? { later: true } : {}) }); return undefined }
    };
    await link(['price', 'actions', 'mcap', ...TRADE].filter(n => names.includes(n)));
    const price = await doc('price'), actions = await doc('actions'), mcap = index.mcap && await optional('mcap', () => doc('mcap')), tradeflow = flow && await optional(flow, () => doc(flow)), broker: BrokerDay[] = [];
    // a broker day that cannot be read fails the round: a window with a hole in it would give other figures than the Terminal's
    for (let k = 0; k < days.length; k += 16) { const part = days.slice(k, k + 16); await link(part); broker.push(...await Promise.all(part.map(async n => decodeBrokerDay(await doc(n), n, index[n].sha256)))) }
    const boards = Object.keys(radar).length ? await optional('radar', async () => { const g = await this.pages.grant('radar' as any, Object.keys(radar), n => radar[n] as any), days: any[] = [];
      // one after the other, the newest first, and of each only what a list is made of: a board carries every measure of every stock as well
      for (const n of Object.keys(radar).filter(n => n !== 'radar-meta').sort().reverse()) { const { date, stocks, rows: { filter, stock, level, gate, status, run_day } } = await this.pages.readJson(g.get(n)!, `The Radar board of ${n.slice(-10)}`) as any; days.push({ date, stocks: { ticker: stocks.ticker }, rows: { filter, stock, level, gate, status, run_day } }) }
      return { meta: await this.pages.readJson(g.get('radar-meta')!, 'The Radar list'), boards: days } }) : undefined;
    const pages: PageDocs = {}; for (const [k, x] of shown) for (const n of Object.keys(x)) { const f = await optional(n, async () => PAGES[k].read(n, await this.pages.readJson((await this.pages.grant(k as any, [n], y => x[y])).get(n)!, `The ${n} file`))); if (f) pages[n] = f }
    return { state: st, ref, files, price, actions, ...(mcap ? { mcap } : {}), ...(tradeflow ? { tradeflow } : {}), broker, radar: boards ?? null, pages, unreadable,
      // one after the other: each file is a hundred megabytes while it is read
      frames: async (known, through) => { const out: FrameDesc[] = []; for (const tf of tfs) { const n = `intraday-${tf}`, f = await optional(n, async () => { await link([n]); return buildFrame(await doc(n), index[n].sha256, through, known) }); if (f) out.push(f) } return out } };
  }
}
