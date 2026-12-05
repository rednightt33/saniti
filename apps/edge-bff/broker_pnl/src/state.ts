/* EXEC-BROKER-PNL P5: the page's state (the prototype's module variables, lines 1325-1329, 1857, 1984, 2197, 2301-2306)
   and its data: the meta file and the period files read once per publication, a filter's aggregate (debounced), one
   stock's window per ticker (a few kept), and the beta's custom periods. Everything lives in memory for the life of the
   page; nothing is kept in browser storage (as the prototype). A data arrival calls `hooks.render`. */
import * as M from './model.ts';
import { PnlError, readFile } from './api.ts';
import type { AggregateAnswer, Criterion, CustomAnswer, Figure, Meta, PageIndex, PnlApi, SidesFile, StockBundle, StocksFile } from './types.ts';
import { W } from './words.ts';

export const hooks = { render: (_keep?: boolean) => {}, toast: (_t: string) => {} };
type Load<T> = { v?: T; err?: PnlError; busy?: boolean };

export const S = {
  api: null as unknown as PnlApi,
  status: 'loading' as 'loading' | 'ready' | 'error' | 'empty',
  error: null as PnlError | null,
  index: null as PageIndex | null,
  meta: null as Meta | null,
  u: null as M.Universe | null,
  canCustom: false,
  /** the Accumulation criteria edge-bff serves (the ones this page can test, M.usable) and the figures they name */
  criteria: [] as Criterion[],
  figures: [] as Figure[],
  files: new Map<string, Load<StocksFile | SidesFile>>(),
  agg: new Map<string, Load<Map<string, M.Row>>>(),
  custom: new Map<string, Load<CustomAnswer>>(),
  stocks: new Map<string, Load<{ b: StockBundle; prep: M.StockPrep }>>(),
  F: M.fresh(),
  SEL: null as string | null,
  version: 0,
};
/* ---- the interaction state of the prototype ---- */
export const UI = {
  SORT: { k: null as string | null, dir: 1 },
  TSORT: { k: 'avg', dir: -1 },
  ISORT: { k: 'inv', dir: -1 },
  COLL: { charts: false, stocks: false } as Record<string, boolean>,
  INVSEL: null as string | null, INVT: null as string | null, INVHIDE: new Set<string>(),
  PW: 380,
};
export const PINS = { g: new Set<string>(), b: new Map<string, Set<string>>() };
export const BG = { custom: [] as { id: string; name: string; keys: Set<string> }[], seq: 0 };
export const GCOL = new Set<string>(), GSEL = new Set<string>();

/* ---- the period ---- */
export interface PerInfo { key: string; label: string; from: string; to: string; preset: boolean; sessions: number }
export const perLabel = (F: M.Filters) => (F.per === 'CUS' && F.cus ? `${M.fD(F.cus.from)} – ${M.fD(F.cus.to)}` : F.per);
/** the page's period: a preset from the meta file, or the custom dates */
export function period(F: M.Filters = S.F): PerInfo | null {
  const meta = S.meta; if (!meta) return null;
  if (F.per === 'CUS' && F.cus) {
    const n = meta.sessions.filter(d => d >= (F.cus as any).from && d <= (F.cus as any).to).length;
    return { key: 'CUS', label: perLabel(F), from: F.cus.from, to: F.cus.to, preset: false, sessions: n };
  }
  const p = meta.periods.find(x => x.key === F.per) ?? meta.periods.find(x => x.key === '3M') ?? meta.periods[0];
  return p ? { key: p.key, label: p.key, from: p.from, to: meta.as_of, preset: true, sessions: p.sessions } : null;
}
const fileKey = (kind: 'stocks' | 'sides', per: string) => `broker_pnl-${kind}-${per.toLowerCase()}`;

/* ---- loading ---- */
export async function boot(api: PnlApi) {
  S.api = api; S.status = 'loading'; S.error = null; hooks.render();
  try {
    // the criteria are not needed to show the page: a failed read leaves Accumulation at Any only
    const crit = api.criteria().catch(() => ({ figures: [], criteria: [] }));
    const [{ index, doc }, can, cr] = await Promise.all([readFile<Meta>(api, 'broker_pnl-meta'), api.can('broker_pnl_lab.custom'), crit]);
    S.index = index; S.meta = doc; S.u = M.universe(doc); S.canCustom = can; S.version++;
    S.figures = Array.isArray(cr?.figures) ? cr.figures : [];
    S.criteria = Array.isArray(cr?.criteria) ? cr.criteria.filter(M.usable) : [];
    if (!S.canCustom && S.F.per === 'CUS') S.F.per = M.DEF.per;
    if (S.F.acc !== 'all' && !crit_(S.F.acc)) S.F.acc = 'all';
    S.status = doc?.stocks?.length && doc?.periods?.length ? 'ready' : 'empty';
  } catch (e) {
    S.status = 'error'; S.error = e instanceof PnlError ? e : new PnlError('BROKER_PNL_UNAVAILABLE', W.err.unavailable, 0);
  }
  hooks.render();
}
function load<T>(map: Map<string, Load<T>>, key: string, get: () => Promise<T>) {
  const e = map.get(key); if (e && (e.v !== undefined || e.busy || e.err)) return e;
  const x: Load<T> = { busy: true }; map.set(key, x);
  get().then(v => { x.v = v; x.busy = false; S.version++; hooks.render(true) },
    err => { x.err = err instanceof PnlError ? err : new PnlError('BROKER_PNL_UNAVAILABLE', W.err.unavailable, 0); x.busy = false; S.version++; hooks.render(true) });
  return x;
}
/** forget a failed load so the next render asks again (Try again) */
export function retry(map: 'files' | 'agg' | 'custom' | 'stocks', key: string) { (S[map] as Map<string, Load<unknown>>).delete(key); S.version++; hooks.render(true) }
const file = <T>(name: string) => load(S.files as Map<string, Load<T>>, name, () => readFile<T>(S.api, name, S.index ?? undefined).then(r => { S.index = r.index; return r.doc }));
export const loadStock = (t: string) => load(S.stocks, t, () => S.api.stock(t).then(b => ({ b, prep: M.prepareStock(b, S.meta?.as_of) })));
let aggTimer = 0;
/** a filter's aggregate (Corr. and up share), asked 400 ms after the filter last changed (debounced); a 429 waits */
function aggregate(ask: { period: string; investor: string; show: string; brokers: string[]; behaviour: string }) {
  const key = JSON.stringify(ask), e = S.agg.get(key);
  if (e) return e;
  const x: Load<Map<string, M.Row>> = { busy: true }; S.agg.set(key, x);
  clearTimeout(aggTimer);
  aggTimer = window.setTimeout(() => {
    if (S.agg.get(key) !== x) return;
    const F = { ...S.F };
    S.api.aggregate(ask).then(a => { x.v = M.storedRows(a as AggregateAnswer, ask.investor, ask.show, S.u as M.Universe, F); x.busy = false; S.version++; hooks.render(true) },
      err => {
        x.busy = false; x.err = err instanceof PnlError ? err : new PnlError('BROKER_PNL_UNAVAILABLE', W.err.unavailable, 0);
        // terminal-api's queue was full: forget it and ask again after its wait (once the filter still asks for it)
        if (x.err.status === 429) setTimeout(() => { if (S.agg.get(key) === x) { S.agg.delete(key); hooks.render(true) } }, Math.min(30, x.err.retryAfter || 2) * 1000);
        S.version++; hooks.render(true);
      });
  }, 400);
  // an older pending ask is dropped: the newest filter wins
  for (const [k, v] of S.agg) if (k !== key && v.busy && v.v === undefined && !v.err) S.agg.delete(k);
  return x;
}

/** the criterion of an Accumulation choice (null: Any, or one no longer served) */
const crit_ = (id: string) => (id === 'all' ? null : S.criteria.find(c => c.id === id) ?? null);
export const criterion = crit_;

/* ---- the result of the filters ---- */
export interface Res { rows: M.Row[]; all: Map<string, M.Row>; mode: 'uw' | 'pf'; per: PerInfo | null; waiting: string | null; failed: PnlError | null; daily: 'ok' | 'wait' | 'failed' }
let memo: { key: string; res: Res } | null = null;
export function result(F: M.Filters = S.F): Res {
  const key = `${S.version}|${JSON.stringify(F)}`;
  if (memo?.key === key) return memo.res;
  const per = period(F), mode = M.modeOf(F), u = S.u as M.Universe;
  let all = new Map<string, M.Row>(), waiting: string | null = null, failed: PnlError | null = null, dailyState: Res['daily'] = 'ok';
  if (per && u) {
    if (!per.preset) {
      const ck = `${per.from}|${per.to}`, c = S.canCustom ? load(S.custom, ck, () => S.api.custom(per.from, per.to)) : null;
      if (c?.v) all = M.customRows(c.v, u, F); else if (c?.err) failed = c.err; else waiting = W.cus.loading;
    } else {
      const st = file<StocksFile>(fileKey('stocks', per.key));
      if (st.err) failed = st.err;
      else if (!st.v) waiting = W.status.loading;
      else if (!M.needsSides(F)) all = M.storedRows(st.v, F.typ, F.st, u, F);
      else {
        const sd = file<SidesFile>(fileKey('sides', per.key));
        if (sd.err) failed = sd.err;
        else if (!sd.v) waiting = W.status.loading;
        else {
          const base = M.storedRows(st.v, 'all', 'all', u, F);
          const ag = aggregate({ period: per.key, investor: F.typ, show: F.st, brokers: [...F.brk].sort(), behaviour: F.beh });
          dailyState = ag.v ? 'ok' : ag.err ? 'failed' : 'wait';
          all = M.sideRows(sd.v, base, ag.v ?? null, u, F);
        }
      }
    }
  }
  const rows = [...all.values()].filter(r => M.shown(r, F, crit_(F.acc)));
  const res: Res = { rows, all, mode, per, waiting, failed, daily: dailyState };
  memo = { key, res };
  return res;
}
/* ---- one stock under the page's filters (the cards, the side panel, the windows) ---- */
export interface Detail { state: 'ready' | 'loading' | 'failed' | 'short'; r?: M.StockResult; prep?: M.StockPrep; bundle?: StockBundle; err?: PnlError }
const dmemo = new Map<string, Detail>();
export function detail(t: string | null, F: M.Filters = S.F, per: PerInfo | null = period(F)): Detail | null {
  if (!t || !per || !S.u) return null;
  const e = loadStock(t);
  if (e.err) return { state: 'failed', err: e.err };
  if (!e.v) return { state: 'loading' };
  const key = `${S.version}|${t}|${JSON.stringify(F)}|${per.from}|${per.to}`;
  const hit = dmemo.get(key); if (hit) return hit;
  const { prep, b } = e.v, rg = M.rangeOf(prep.dates, per.from, per.to);
  const info = S.u.info.get(t) ?? { t, name: t, sector: '—', industry: null };
  const out: Detail = rg ? { state: 'ready', r: M.computeStock(prep, info, rg.s0, rg.E, F), prep, bundle: b } : { state: 'short', prep, bundle: b };
  if (dmemo.size > 24) dmemo.clear();
  dmemo.set(key, out);
  return out;
}
/** the filter in words for card subtitles (Investor, Broker) */
export const filtTxt = (F: M.Filters = S.F) => [F.typ === 'all' ? W.filt.allInv : F.typ === 'D' ? W.filt.dom : W.filt.fgn,
  !F.brk.length ? W.filt.allBrk : F.brk.length <= 2 ? F.brk.join(', ') : W.filt.brks(F.brk.length)].join(' · ');
export const isDef = (F: M.Filters, k: keyof M.Filters) => (Array.isArray(M.DEF[k]) ? (F[k] as string[]).length === 0 : F[k] === M.DEF[k]);
/** a new publication or a period change: the views and selections that name dates or rows go */
export function resetViews() { UI.INVSEL = null; UI.INVT = null }
