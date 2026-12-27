/* EXEC-LEADERBOARD: the page's only data path and the only module that knows the files' field names (the coordinator,
   2026-12-07: "Keep every fetch and every field access in ONE data module, so that a field rename at merge touches one
   file"). The wire shapes are verification/leaderboard/CONTRACT.md's. Every read goes to edge-bff on this origin with this
   EDGE session (app/leaderboard.py):
   - /api/v1/leaderboard/overview: the Overview files the page reads (overview-meta: names and sectors; overview-series:
     the IHSG line and series.flow; overview-stocks: every stock's daily foreign net per broker date), under leaderboard.view;
   - /api/v1/leaderboard: leaderboard-day (every stock's flow figures of the broker date, the brokers, the index lists; at
     load), leaderboard-nonreg-recent (the Nego and Cash rows of the newest 60 broker dates with the year's series of b1
     and b3; when the Nego + Cash tab opens) and leaderboard-nonreg (the year's rows; only for a Custom range before the
     recent rows or a broker filter on that tab, CONTRACT.md 3.1);
     leaderboard-investor (f3, f5 and f6 on the foreign or the domestic clients' trades alone; only when a panel follows
     the toolbar, CONTRACT.md 2.1);
   - POST /api/v1/leaderboard/group and /custom: the worker's answers (a broker group; a Custom range).
   A file is asked for with its sha256 (the index names it), so a newer publication is a new URL; a file replaced (409) or
   gone (404) between the index and the file is asked once more with a fresh index, as the Broker P&L page does.
   Nothing here makes up a figure: a field the files do not carry stays null, and a part with no file is a Wait naming it. */
import { byCode } from '../../shared/broker-picker.ts';
import { accessText, edge, isAccessRefusal, readError } from '../../shared/edge-session.ts';
import { pageAhead, pageRead } from '../../shared/opening-ask.ts';   // UD647: a read the shell sent ahead is taken, and noted for the next opening
import { companyName } from '../../shared/company-name.ts';
import type { Base, Brokers, BrokerFigs, ClassFigs, Cls, Custom, CustomFig, Group, GroupStock, Inv, InvestorFigs, NonReg, NRRow, Num, Series, Side, Stock, Wait } from './types.ts';
import type { Tab } from './state.ts';
import { W } from './words.ts';

/* UD647 (shared/opening-ask.ts): the reads this page makes through the session client while it opens are taken from the shell
   when it sent them ahead, and noted for the next opening */
edge.ahead = pageAhead();

export class DataError extends Error {
  /** `final`: a refusal of the request itself (400): asking again gives the same answer, so the page offers no "Try again";
      `retryAfter`: the seconds edge-bff names (Retry-After), read by the warming rule (UD203, shared/warming.ts) */
  constructor(public code: string, message: string, public status: number, public final = false, public retryAfter: number | null = null) { super(message) }
}
/** the words of a 400 refusal (C1207-C02 page side): the reason edge-bff relays (`details.reason` when it is a sentence,
    not a code such as invalid_request), else edge-bff's own `details.expected` per field, else a plain sentence that
    names the field; never "Some fields are not valid" alone, which names neither the problem nor the fix */
export function refusalText(details: Record<string, unknown>): string {
  const fields = Array.isArray(details.fields) ? details.fields.filter((x): x is string => typeof x === 'string') : [];
  const sentence = (v: unknown) => (typeof v === 'string' && /\s/.test(v.trim()) ? v.trim() : '');
  const said = (f: string | undefined, why: string) => { const own = f && why.toLowerCase().startsWith(f.toLowerCase() + ':') ? why.slice(f.length + 1).trim() : why; return f ? W.err.refusedWhy(f, own) : own };
  const reason = sentence(details.reason);
  if (reason) return said(fields[0], reason);
  const exp = details.expected && typeof details.expected === 'object' ? details.expected as Record<string, unknown> : {};
  const own = fields.map(f => [f, sentence(exp[f])] as const).filter(([, t]) => t);
  if (own.length) return own.map(([f, t]) => said(f, t)).join(' ');
  return W.err.refused(fields);
}
interface FileEntry { sha256: string; bytes?: number; rows?: number; as_of?: string | null }
interface Index { finished_at?: string | null; files: Record<string, FileEntry> }
/** the transport (tests pass their own): GET a JSON document, POST a JSON body */
export interface Transport { get<T>(url: string): Promise<T>; post<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> }

/** a Response read as the page reads it: its JSON, or the DataError of a refusal (exported for the tests) */
export async function answer<T>(r: Response): Promise<T> {
  if (r.status === 401) throw new DataError('SIGNED_OUT', W.err.signedOut, 401);
  let body: any = null;
  try { body = await r.json() } catch { body = null }
  if (!r.ok) {
    const info = readError(r.status, body, r.headers.get('Retry-After'));
    if (isAccessRefusal(info)) throw new DataError(info.code, accessText(info) as string, r.status);
    const e = body?.error;
    if (r.status === 400) throw new DataError(e?.code || 'INVALID_INPUT', refusalText(info.details), 400, true);
    throw new DataError(e?.code || 'LEADERBOARD_UNAVAILABLE', e?.message || W.err.unavailable, r.status, false, info.retryAfter);
  }
  return body as T;
}
export const live: Transport = {
  async get<T>(url: string) {
    let r: Response;
    try { r = await pageRead(url, { credentials: 'same-origin', headers: { accept: 'application/json' } }) } catch { throw new DataError('OFFLINE', W.err.offline, 0) }
    return answer<T>(r);
  },
  async post<T>(url: string, body: unknown, signal?: AbortSignal) {
    let r: Response;
    try { r = await edge.send(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body), signal }) }
    catch (e) { if ((e as Error)?.name === 'AbortError') throw e; throw new DataError('OFFLINE', W.err.offline, 0) }
    return answer<T>(r);
  },
};

export const LEADERBOARD = '/api/v1/leaderboard';
export const OVERVIEW = `${LEADERBOARD}/overview`;
export const FILES = { meta: 'overview-meta', series: 'overview-series', stocks: 'overview-stocks', day: 'leaderboard-day', investor: 'leaderboard-investor', nonreg: 'leaderboard-nonreg', recent: 'leaderboard-nonreg-recent' };

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const n = (v: unknown): Num => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const s = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const codes = (v: unknown): string[] => arr(v).filter((x): x is string => typeof x === 'string' && !!x);
const strs = (v: unknown): string[] => arr(v).map(x => String(x));

/** a family's index and files, each file read once per sha256 */
class Family {
  private index: Promise<Index> | null = null;
  private files = new Map<string, Promise<any>>();
  constructor(private t: Transport, private base: string) {}
  ix(fresh = false): Promise<Index> {
    if (fresh || !this.index) this.index = this.t.get<Index>(`${this.base}/index`).catch(e => { this.index = null; throw e });
    return this.index;
  }
  async has(name: string) { return !!(await this.ix()).files?.[name] }
  async file<T>(name: string): Promise<T> {
    for (let again = true; ; again = false) {
      const ix = await this.ix(!again), e = ix.files?.[name];
      if (!e) throw new DataError('NOT_PUBLISHED', W.err.notPublished(name), 404);
      const k = `${name}@${e.sha256}`;
      if (!this.files.has(k)) this.files.set(k, this.t.get<T>(`${this.base}/file/${encodeURIComponent(name)}?sha=${e.sha256}`).catch(err => { this.files.delete(k); throw err }));
      try { return await this.files.get(k) }
      catch (err) { if (again && err instanceof DataError && (err.status === 409 || err.status === 404)) continue; throw err }
    }
  }
}

/* ============================== the readers: wire shape -> the page's shapes ============================== */

const CLS: Record<string, Cls> = { inst: 'inst', 'institutional-heavy': 'inst', ret: 'ret', 'retail-heavy': 'ret', mixed: 'mixed', niche: 'niche' };
/** leaderboard-day `brokers`: code, name, domicile (the code's colour only, decision 11), class (decision 5) */
export function readBrokers(b: any): Brokers {
  const code = codes(b?.code), type = arr(b?.type), cl = arr(b?.cls);
  return {
    code, name: code.map((_, i) => s(arr(b?.name)[i])),
    type: code.map((_, i) => (type[i] === 'foreign' ? 'F' : type[i] === 'domestic' ? 'D' : null)),
    cls: code.map((_, i) => CLS[String(cl[i] ?? '').toLowerCase()] ?? 'mixed'),
  };
}

/** f3 of a stock per window from columns named top3_*_<w> (leaderboard-day, leaderboard-investor, a group answer) */
const top3Of = (st: any, i: number): Pick<BrokerFigs, 'tb' | 'top3'> => {
  const c = (k: string) => n(st[k]?.[i]), l = (w: string) => ({ b: codes(st[`top3_buyers_${w}`]?.[i]), s: codes(st[`top3_sellers_${w}`]?.[i]) });
  return { tb: { 1: c('top3_score_1d'), 5: c('top3_score_5d'), 10: c('top3_score_10d') }, top3: { 1: l('1d'), 5: l('5d'), 10: l('10d') } };
};
/** f5 of a stock per window from columns k_<w> and cr3_<w> (leaderboard-investor, a group answer) */
const concOf = (st: any, i: number): BrokerFigs['conc'] => { const c = (w: string) => ({ k: n(st[`k_${w}`]?.[i]), cr3: n(st[`cr3_${w}`]?.[i]) }); return { 1: c('1d'), 5: c('5d'), 20: c('1m') } };
/** f6 of a stock per window from columns inst_*_<w> (leaderboard-day, leaderboard-investor) */
const classOf = (st: any, i: number): ClassFigs => {
  const c = (k: string) => n(st[k]?.[i]);
  return { ir: { 5: c('inst_retail_5d'), 20: c('inst_retail_20d') },
    inst: { 5: { t: s(st.inst_top_broker_5d?.[i]), share: c('inst_top_share_5d') }, 20: { t: s(st.inst_top_broker_20d?.[i]), share: c('inst_top_share_20d') } } };
};
/** leaderboard-investor (CONTRACT.md 2.1): one investor type's f3, f5 and f6 per stock */
export function readInvestor(doc: any): InvestorFigs {
  const t = strs(doc?.t), side = (k: 'F' | 'D') => new Map(t.map((x, i) => [x, { ...top3Of(doc?.[k] ?? {}, i), conc: concOf(doc?.[k] ?? {}, i), ...classOf(doc?.[k] ?? {}, i) }]));
  return { F: side('F'), D: side('D') };
}

/** the page's base: overview-meta (names, sectors), overview-series (series.flow, IHSG) and leaderboard-day (every
    stock's figures at the broker date, CONTRACT.md section 2) */
export function readBase(meta: any, series: any, day: any): Base {
  const mt = arr(meta?.stocks?.ticker), name = new Map<string, string>(), sec = new Map<string, string>();
  mt.forEach((t: string, i: number) => { const nm = s(meta.stocks.name?.[i]); if (nm) name.set(t, companyName(nm)); const sc = s(meta.stocks.sector?.[i]); if (sc) sec.set(t, sc) });
  const st = day?.stocks ?? {}, tick = strs(st.t), conc = day?.concentration ?? {};
  const c = (k: string, i: number) => n(st[k]?.[i]);
  const cc = (w: string, i: number) => ({ k: n(conc[w]?.k?.[i]), cr3: n(conc[w]?.cr3?.[i]) });
  const stocks: Stock[] = tick.map((t, i) => ({
    t, name: name.get(t) ?? t, sector: sec.get(t) ?? W.otherSector, industry: s(st.industry?.[i]),
    close: c('close', i), r1: c('r1d', i), r5: c('r5d', i), r20: c('r1m', i), size: c('size', i),
    v1: c('value_1d', i), v5: c('value_5d', i), v10: c('value_10d', i), v20: c('value_1m', i),
    fn1: c('fnet_1d', i), fn5: c('fnet_5d', i), fn20: c('fnet_1m', i), fnv5: c('fnv_5d', i), fnv20: c('fnv_1m', i),
    fb1: c('fbuy_1d', i), fs1: c('fsell_1d', i), fb5: c('fbuy_5d', i), fs5: c('fsell_5d', i),
    db1: c('dbuy_1d', i), ds1: c('dsell_1d', i), db5: c('dbuy_5d', i), ds5: c('dsell_5d', i),
    ...top3Of(st, i),
    z5: c('foreign_z5', i), p5: c('foreign_pctl5', i), dp5: c('domestic_pctl5', i), z5n: c('z5_n', i),
    conc: { 1: conc['1'] ? cc('1', i) : { k: c('buyers_1d', i), cr3: c('cr3_1d', i) }, 5: cc('5', i), 20: cc('20', i) },
    ...classOf(st, i),
  }));
  const flow = series?.flow ?? {};
  const sectors = [...new Set(arr(meta?.sectors).map((x: any) => s(x?.name)).filter(Boolean) as string[])];
  for (const x of stocks) if (!sectors.includes(x.sector)) sectors.push(x.sector);
  return {
    brokerDate: s(day?.broker_date) ?? s(meta?.broker_through) ?? '', pricesThrough: s(day?.price_date) ?? s(meta?.prices_through) ?? '',
    sessions: codes(day?.sessions), stocks, byT: new Map(stocks.map((x, i) => [x.t, i])), sectors,
    lists: arr(day?.index?.lists).map((x: any) => ({ code: String(x?.code ?? ''), name: String(x?.name ?? x?.code ?? ''), members: codes(x?.tickers) })).filter(x => x.code),
    listsAsOf: s(day?.index?.as_of),
    flow: { dates: codes(flow.dates), buy: arr(flow.foreign_buy).map(n), sell: arr(flow.foreign_sell).map(n), turnover: arr(flow.turnover).map(n) },
    ihsg: { dates: codes(series?.dates), close: arr(series?.index?.IHSG).map(n) },
    brokers: day?.brokers ? readBrokers(day.brokers) : null,
    notes: strs(day?.notes),
  };
}

/** overview-stocks: every stock's foreign-client net per broker date (`fnet` on `fnet_dates`, CONTRACT.md 4.2) and its
    close per price date (`close` on `dates`: the price line of a stock's window) */
export function readDaily(doc: any): { fnet: Series; close: Series } {
  const fnet = new Map<string, Num[]>(), close = new Map<string, Num[]>();
  arr(doc?.ticker).forEach((k: string, i: number) => { fnet.set(k, arr(doc.fnet?.[i]).map(n)); close.set(k, arr(doc.close?.[i]).map(n)) });
  return { fnet: { dates: codes(doc?.fnet_dates), byT: fnet }, close: { dates: codes(doc?.dates), byT: close } };
}

const sides = (v: unknown): Side[] => arr(v).map((x: any) => (Array.isArray(x) ? { b: String(x[0] ?? ''), f: (x[1] === 'F' || x[1] === 'D' ? x[1] : null) as Side['f'], v: n(x[2]) } : null)).filter((x): x is Side => !!x && !!x.b);
/** leaderboard-nonreg-recent's series (CONTRACT.md 3.1): the market's value per board and session, and each stock's from
    its sparse [[session index, value], ...] (dense here, aligned to `sessions`) */
function readSeries(doc: any, n: number): Pick<NonReg, 'market' | 'daily'> {
  const m = doc?.market, d = doc?.daily;
  if (!m || !d) return { market: null, daily: null };
  const dense = (v: unknown) => { const a = new Array<number>(n).fill(0); for (const p of arr(v)) { const i = Array.isArray(p) ? p[0] : -1, x = Array.isArray(p) ? n0(p[1]) : 0; if (Number.isInteger(i) && i >= 0 && i < n) a[i] += x } return a };
  const board = (b: any) => new Map(Object.keys(b && typeof b === 'object' ? b : {}).map(t => [t, dense(b[t])]));
  const line = (v: unknown) => Array.from({ length: n }, (_, i) => n0(arr(v)[i]));
  return { market: { nego: line(m.nego), cash: line(m.cash) }, daily: { nego: board(d.nego), cash: board(d.cash) } };
}
const n0 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
/** leaderboard-nonreg and leaderboard-nonreg-recent: columns and rows, one row per stock, broker date and board
    (CONTRACT.md section 3), and the recent file's `from` and series */
export function readNonReg(doc: any): NonReg {
  const cols = strs(doc?.columns), ix = (k: string) => cols.indexOf(k);
  const I = { d: ix('d'), t: ix('t'), board: ix('board'), value: ix('value'), price: ix('price'), close: ix('close'), prem: ix('prem_pct'), fb: ix('fbuy'), fs: ix('fsell'), single: ix('single'), buyers: ix('buyers'), sellers: ix('sellers') };
  const at = (r: any[], k: number) => (k < 0 ? undefined : r[k]);
  const rows: NRRow[] = [];
  for (const r of arr(doc?.rows)) {
    if (!Array.isArray(r)) continue;
    const board = at(r, I.board) === 'nego' ? 'nego' : at(r, I.board) === 'cash' ? 'cash' : null, v = n(at(r, I.value)), d = s(at(r, I.d)), t = s(at(r, I.t));
    if (!board || !d || !t || !(v && v > 0)) continue;
    const sg = at(r, I.single);
    rows.push({ d, t, board, v, px: n(at(r, I.price)), close: n(at(r, I.close)), prem: n(at(r, I.prem)), fb: n(at(r, I.fb)), fs: n(at(r, I.fs)),
                buyers: sides(at(r, I.buyers)), sellers: sides(at(r, I.sellers)), single: sg === true ? true : sg === false ? false : null });
  }
  rows.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  const sessions = codes(doc?.sessions);
  return { sessions, rows, notes: strs(doc?.notes), from: s(doc?.from) ?? sessions[0] ?? rows[0]?.d ?? '', ...readSeries(doc, sessions.length) };
}

/** a worker group answer (CONTRACT.md 5.1) */
export function readGroup(key: string, doc: any): Group {
  const m = doc?.market ?? {}, st = doc?.stocks ?? {}, fn = doc?.daily?.fnet, dates = codes(doc?.dates);
  const stocks = new Map<string, GroupStock>(), figs = Array.isArray(st.top3_score_1d);
  strs(st.t).forEach((t, i) => stocks.set(t, { n1: n(st.n1?.[i]), n5: n(st.n5?.[i]), n20: n(st.n20?.[i]), b1: n(st.b1?.[i]), s1: n(st.s1?.[i]), b5: n(st.b5?.[i]), s5: n(st.s5?.[i]), nv5: n(st.nv5?.[i]), nv20: n(st.nv20?.[i]), z5: n(st.z5?.[i]), p5: n(st.pctl5?.[i]),
    figs: figs ? { ...top3Of(st, i), conc: concOf(st, i) } : null }));
  const daily = new Map<string, Num[]>();
  if (fn && typeof fn === 'object') for (const t of Object.keys(fn)) daily.set(t, arr(fn[t]).map(n));
  return {
    key, asOf: s(doc?.as_of),
    market: { dates, net: arr(m.net).map(n), buy: arr(m.buy).map(n), sell: arr(m.sell).map(n), turnover: arr(m.turnover).map(n), share: arr(m.share).map(n) },
    stocks, daily: daily.size ? { dates, byT: daily } : null,
  };
}

/** a worker Custom answer (CONTRACT.md 5.2): columns and rows */
export function readCustom(doc: any, from: string, to: string): Custom {
  const cols = strs(doc?.columns), byT = new Map<string, CustomFig>(), group = cols.includes('gtop3_score');
  for (const r of arr(doc?.rows)) {
    if (!Array.isArray(r)) continue;
    const g = (k: string) => { const i = cols.indexOf(k); return i < 0 ? undefined : r[i] };
    const t = s(g('t')); if (!t) continue;
    byT.set(t, { value: n(g('value')), fb: n(g('fbuy')), fs: n(g('fsell')), db: n(g('dbuy')), ds: n(g('dsell')), fn: n(g('fnet')), tb: n(g('top3_score')),
      top3b: codes(g('top3_buyers')), top3s: codes(g('top3_sellers')), k: n(g('k')), cr3: n(g('cr3')), ir: n(g('inst_retail')),
      instTop: s(g('inst_top_broker')), instShare: n(g('inst_top_share')), gb: n(g('gbuy')), gs: n(g('gsell')), gn: n(g('gnet')),
      g: group ? { tb: n(g('gtop3_score')), top3b: codes(g('gtop3_buyers')), top3s: codes(g('gtop3_sellers')), k: n(g('gk')), cr3: n(g('gcr3')),
        ir: n(g('ginst_retail')), instTop: s(g('ginst_top_broker')), instShare: n(g('ginst_top_share')) } : null });
  }
  return { from: s(doc?.from) ?? from, to: s(doc?.to) ?? to, sessions: n(doc?.sessions) ?? 0, byT };
}

/* ============================== the page's data: what is loaded, when ============================== */

/** `brokers`: the chosen broker-sides ("BK-F", "DX-D"; UD162: each chosen broker with its own investor types), empty for
    every broker; `inv` the investor type of a group of every broker (or a class) */
export interface GroupAsk { inv: Inv; brokers: string[]; cls: Cls }
/** the worker's group key (CONTRACT.md 5.1): <inv>|<brk>||<codes>|<cls> */
export function groupKey(g: GroupAsk): string {
  if (!g.brokers.length) return `${g.inv === 'F' ? 'f' : g.inv === 'D' ? 'd' : 'all'}|all|||${g.cls}`;
  // chosen brokers: one investor type for all of them is the plain key ("f|sel||AKYP|all"); their own types the mixed key
  // ("mix|sel||AKDAKFBKF|all", each code with D or F, sorted), as the worker makes it canonical (CONTRACT.md 5.1)
  const by = byCode(g.brokers), codes = [...by.keys()], kind = (s: Set<string>) => (s.size === 2 ? 'all' : s.has('F') ? 'f' : 'd');
  const kinds = new Set(codes.map(c => kind(by.get(c) as Set<string>)));
  if (kinds.size === 1) return `${[...kinds][0]}|sel||${codes.join('')}|all`;
  return `mix|sel||${codes.map(c => [...(by.get(c) as Set<string>)].sort().map(s => c + s).join('')).join('')}|all`;
}

/** the page's data, each part loaded once (DATA_MAPPING.md 5.3: the parts a tab needs load when it opens) */
export function source(t: Transport = live) {
  const ov = new Family(t, OVERVIEW), lb = new Family(t, LEADERBOARD);
  const parts = new Map<string, Promise<any>>();
  const once = <T>(k: string, f: () => Promise<T>): Promise<T> => {
    if (!parts.has(k)) parts.set(k, f().catch(e => { parts.delete(k); throw e }));
    return parts.get(k) as Promise<T>;
  };
  const wait = (what: string): Wait => ({ wait: W.wait.notPublished(what) });
  const src = {
    base: () => once('base', async (): Promise<Base | Wait> => {
      /* ERRORS M651 (UD196 A): the day file is read with the Overview files, not after them (its index entry is known as
         soon as the index is): one round trip less before the figures */
      const [meta, series, day] = await Promise.all([ov.file<any>(FILES.meta), ov.file<any>(FILES.series),
        lb.has(FILES.day).then(has => (has ? lb.file<any>(FILES.day) : null))]);
      if (day === null) return wait(W.what.figs);
      return readBase(meta, series, day);
    }),
    daily: () => once('daily', async (): Promise<{ fnet: Series; close: Series } | Wait> => (await ov.has(FILES.stocks)) ? readDaily(await ov.file<any>(FILES.stocks)) : wait(W.what.daily)),
    /** f3, f5 and f6 of one client investor type: read when a panel follows the toolbar, never when the page opens */
    investor: () => once('investor', async (): Promise<InvestorFigs | Wait> => (await lb.has(FILES.investor)) ? readInvestor(await lb.file<any>(FILES.investor)) : wait(W.what.investor)),
    /** what the Nego + Cash tab reads when it opens: the recent file (the full one while a publication has no recent) */
    nonregRecent: () => once('nonregRecent', async (): Promise<NonReg | Wait> => {
      const name = (await lb.has(FILES.recent)) ? FILES.recent : (await lb.has(FILES.nonreg)) ? FILES.nonreg : null;
      return name ? readNonReg(await lb.file<any>(name)) : wait(W.what.nonreg);
    }),
    /** the year's rows: a Custom range before the recent rows, a broker filter on the Nego + Cash tab */
    nonreg: () => once('nonreg', async (): Promise<NonReg | Wait> => (await lb.has(FILES.nonreg)) ? readNonReg(await lb.file<any>(FILES.nonreg)) : wait(W.what.nonreg)),
    /** a broker group's figures; `daily` false: without every stock's daily net, nine tenths of the answer (UD951) */
    group: (g: GroupAsk, daily = true) => { const k = groupKey(g); return once(`g:${k}:${daily}`, async (): Promise<Group> => readGroup(k, await t.post<any>(`${LEADERBOARD}/group`, daily ? { group: k } : { group: k, daily }))) },
    custom: (from: string, to: string, g?: GroupAsk) => {
      const k = g ? groupKey(g) : '';
      return once(`c:${from}:${to}:${k}`, async (): Promise<Custom> => readCustom(await t.post<any>(`${LEADERBOARD}/custom`, k ? { from, to, group: k } : { from, to }), from, to));
    },
    /** forget the parts (a Retry after a failure) */
    reset: () => parts.clear(),
    /** what a tab reads when it opens (`g`: the toolbar's group, when it is the worker's), read before the press (ERRORS M1088, UD607: the reader waited 0.36-0.48 s for a file
        of 0.5-1.1 MB after it). The tab's own ask then takes the same promise, so a file is read once; a failure is not
        shown: the part is forgotten and the tab asks by itself. No plan counts these files (one per publication). */
    ahead: (tab: Tab, g?: GroupAsk): void => { const parts = tab === 'who' ? [src.daily(), ...(g ? [src.group(g)] : [])] : tab === 'blk' ? [src.nonregRecent()] : []; for (const p of parts) p.catch(() => { /* the tab asks again */ }) },
  };
  return src;
}
export type Source = ReturnType<typeof source>;
