/* EXEC-BROKER-PNL P5: the page's state (the prototype's module variables, lines 1325-1329, 1857, 1984, 2197, 2301-2306)
   and its data: the meta file and the price returns read at boot, the period files read once per publication, a
   filter's aggregate (debounced), one stock's window per ticker (a few kept), and the beta's custom periods. Everything
   lives in memory for the life of the page, but two view choices, the Depth vs size chart's Top 30 / Top 100 / All (UD130,
   "kept per viewer") and the ticker search's Group by sector (search.ts), in this browser's localStorage (shared/edge-session.ts
   STORAGE, kind browser), and the issuer logo list the pages share (shared/issuer-logos.ts).

   Two kinds of drawing (the user 2026-12-06: "wrong in terms of interaction, bahkan yang tidak memerlukan perhitungan"):
   new data or new filters redraw the page (`hooks.render`); a view-state change redraws only what shows it: a selection
   (`hooks.select`: the table row's mark, the scatter's marker, the selected stock's cards, a window that shows it), a
   stock's data arriving (`hooks.stock`), a group opened or closed (`hooks.group`) or made, renamed or removed
   (`hooks.groups`), the inventory chart's pick or hidden layers (`hooks.inv`), the scatter's Top N (`hooks.top`). */
import { pickSummary } from '../../shared/broker-picker.ts';
import { warmDelay } from '../../shared/warming.ts';
import * as M from './model.ts';
import type { SortKey } from '../../shared/table-sort.ts';
import { PnlError, readFile } from './api.ts';
import type { AggregateAnswer, Criterion, CustomAnswer, Figure, Meta, PageIndex, PnlApi, ReturnsFile, SidesFile, StockBundle, StocksFile } from './types.ts';
import { W } from './words.ts';
import { logosArrived, wireLogos } from './logos.ts';

/* ---- the Depth vs size chart's top N (UD130, the user 2026-12-06: "Top 30 / 100 / Semua"; Top 30 first) ---- */
export const TOP_KEY = 'edge.broker_pnl.scatter';
export const TOPS = ['30', '100', 'all'] as const;
export type Top = typeof TOPS[number];
function readTop(): Top {
  try { const v = localStorage.getItem(TOP_KEY); return (TOPS as readonly string[]).includes(v as string) ? (v as Top) : '30' } catch { return '30' }
}
/** the stocks drawn in full: 30, 100 or every one */
export const topN = (v: Top) => (v === 'all' ? Infinity : +v);

export const hooks = {
  render: (_keep?: boolean) => {}, toast: (_t: string) => {},
  select: (_t: string) => {}, stock: (_t: string) => {}, group: (_key: string) => {}, groups: () => {}, inv: () => {}, top: () => {},
  /** a page filter set (the filter bar or a window's strip: filters.ts) and the page's Custom period */
  setF: (_k: keyof M.Filters, _v: unknown) => {}, setCustom: (_r: { from: string; to: string }) => {},
  /** several page filters set at once, one drawing (UD162: the Broker picker sets the broker-sides, the class and the Investor type) */
  setFs: (_p: Partial<M.Filters>) => {},
};
/** a read kept for the life of the page; `loud`: its arrival redraws the page (a drawing waits for it) */
/** `warm`: how many times the worker answered "warming" (UD203, shared/warming.ts): the read stays busy and is asked again */
type Load<T> = { v?: T; err?: PnlError; busy?: boolean; loud?: boolean; warm?: number; waited?: number };
const asErr = (err: unknown) => (err instanceof PnlError ? err : new PnlError('BROKER_PNL_UNAVAILABLE', W.err.unavailable, 0));

export const S = {
  api: null as unknown as PnlApi,
  status: 'loading' as 'loading' | 'ready' | 'error' | 'empty',
  error: null as PnlError | null,
  index: null as PageIndex | null,
  meta: null as Meta | null,
  /** the price returns to the newest price date (UD129, broker_pnl-returns): null when the publication has none yet or
      it could not be read (retErr) */
  ret: null as M.Returns | null,
  retNotes: [] as string[],
  retErr: null as PnlError | null,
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
  /** the viewer's sort keys (T9, multiple; empty: the list's default order): the Stocks table, the cost card's and the
      inventory card's broker lists */
  SORT: [] as SortKey[],
  TSORT: [] as SortKey[],
  ISORT: [] as SortKey[],
  COLL: { charts: false, stocks: false } as Record<string, boolean>,
  INVSEL: null as string | null, INVT: null as string | null, INVHIDE: new Set<string>(),
  /** the inventory window's own choices (UD142): its layers (4, 10, all), the least share of a layer, the ranking, and the
      brokers added to the layers (kept while the window is open) */
  INVADD: [] as string[],
  TOP: readTop(),
};
/* UD154 (the user 2026-12-07: "'milik jendela sendiri' berlaku juga untuk pilihan tampilan ini"; check C1207-H06): a
   window works on the page's view choices (the cards' code is the window's), so it takes a copy of every one of them when
   it opens and gives the copy back when it closes. Every key of UI is a view choice (the Depth vs size Top N, the
   inventory's selected and hidden layers, the sorts, the folded cards), so a new one is covered with no list to keep;
   the page cannot change them while a window is open (the window is modal). */
export type View = typeof UI;
const viewSig = (u: View) => JSON.stringify(u, (_k, x) => (x instanceof Set ? [...x].sort() : x));
/** the page's view choices as they are now */
export const viewCopy = (): View => structuredClone(UI);
/** the page's view choices put back as `v` (the Top N kept for the next visit as well); true when one differed, so the
    page's cards are drawn again */
export function viewRestore(v: View): boolean {
  const changed = viewSig(UI) !== viewSig(v);
  Object.assign(UI, structuredClone(v));
  if (changed) setTop(UI.TOP);
  return changed;
}
/** a Top choice of the Depth vs size chart, kept for the next visit of this browser */
export function setTop(v: string) {
  if (!(TOPS as readonly string[]).includes(v)) return;
  UI.TOP = v as Top;
  try { localStorage.setItem(TOP_KEY, v) } catch { /* storage off: kept for this page only */ }
}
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
export const RETURNS_FILE = 'broker_pnl-returns';
/** the returns file the index names (null: the publication has none yet), or the error that kept it from the page */
async function readReturns(api: PnlApi, ix: PageIndex): Promise<ReturnsFile | PnlError | null> {
  if (!ix?.files?.[RETURNS_FILE]) return null;
  try { return (await readFile<ReturnsFile>(api, RETURNS_FILE, ix)).doc }
  catch (e) { return e instanceof PnlError ? e : new PnlError('BROKER_PNL_UNAVAILABLE', W.err.unavailable, 0) }
}
function setReturns(r: ReturnsFile | PnlError | null) {
  const doc = r instanceof PnlError ? null : r;
  S.retErr = r instanceof PnlError ? r : null;
  S.ret = M.returnsOf(doc);
  S.retNotes = Array.isArray(doc?.notes) ? doc.notes.map(String) : [];
}
/** Try again after the returns could not be read (the table's note) */
export async function retryReturns() {
  const api = S.api;
  try { const ix = await api.index(); S.index = ix; setReturns(await readReturns(api, ix)) }
  catch (e) { setReturns(e instanceof PnlError ? e : new PnlError('BROKER_PNL_UNAVAILABLE', W.err.unavailable, 0)) }
  S.version++; hooks.render(true);
}
/** the newest price date: the returns file's (UD129); an older publication's meta named it */
export const pricesThrough = () => S.ret?.through ?? S.meta?.prices_through ?? null;
export async function boot(api: PnlApi) {
  S.api = api; S.status = 'loading'; S.error = null; hooks.render();
  try {
    // the criteria are not needed to show the page: a failed read leaves Accumulation at Any only
    const crit = api.criteria().catch(() => ({ figures: [], criteria: [] }));
    // the index once, then the meta and the price returns side by side (UD129: the returns are not needed to show the
    // page; a publication without them shows no price columns, a failed read says so under the table)
    const ix = await api.index();
    const [{ index, doc }, ret, can, cr] = await Promise.all([readFile<Meta>(api, 'broker_pnl-meta', ix), readReturns(api, ix),
      api.can('broker_pnl_lab.custom'), crit]);
    S.index = index; S.meta = doc; M.dataYear(doc.prices_through); S.u = M.universe(doc); S.canCustom = can; S.version++;
    setReturns(ret);
    S.figures = Array.isArray(cr?.figures) ? cr.figures : [];
    S.criteria = Array.isArray(cr?.criteria) ? cr.criteria.filter(M.usable) : [];
    if (!S.canCustom && S.F.per === 'CUS') S.F.per = M.DEF.per;
    if (S.F.acc !== 'all' && !crit_(S.F.acc)) S.F.acc = 'all';
    S.status = doc?.stocks?.length && doc?.periods?.length ? 'ready' : 'empty';
  } catch (e) {
    S.status = 'error'; S.error = e instanceof PnlError ? e : new PnlError('BROKER_PNL_UNAVAILABLE', W.err.unavailable, 0);
  }
  hooks.render();
  // the issuer logos after the first drawing: the monograms drawn take them in place (logos.ts)
  if (S.status === 'ready' && api.logos && api.logoSrc) { wireLogos(api.logoSrc); void api.logos().then(logosArrived, () => undefined) }
}
/** a read kept for the life of the page; its arrival redraws the page (`done`: what shows it alone, for a stock's data,
    which no figure of the table or the scatter reads: the version stays, the stock's cards and windows are drawn;
    `quiet`: a read ahead of a press, check C1207-H04, which redraws nothing unless a drawing asked for it meanwhile) */
function load<T>(map: Map<string, Load<T>>, key: string, get: () => Promise<T>, done?: () => void, quiet = false) {
  const e = map.get(key);
  if (e && (e.v !== undefined || e.busy || e.err)) { if (e.busy && !done && !quiet) e.loud = true; return e }
  const x: Load<T> = { busy: true, loud: !done && !quiet }; map.set(key, x);
  const arrived = () => { if (x.loud) { S.version++; hooks.render(true) } else if (done) done(); else S.version++ };
  const ask = () => get().then(v => { x.v = v; x.busy = false; arrived() },
    err => {
      const e = asErr(err), wait = warmDelay(e.code, e.retryAfter, x.waited ?? 0);
      // UD203: the worker is waking or loading: the read stays busy, its waiting words say so, and it is asked again
      if (wait !== null) { x.warm = (x.warm ?? 0) + 1; x.waited = (x.waited ?? 0) + wait; if (x.warm === 1) arrived(); setTimeout(() => { if (map.get(key) === x) void ask() }, wait); return }
      x.err = e; x.busy = false; arrived();
    });
  void ask();
  return x;
}
/** forget a failed load so the next render asks again (Try again) */
export function retry(map: 'files' | 'agg' | 'custom' | 'stocks', key: string) {
  (S[map] as Map<string, Load<unknown>>).delete(key);
  if (map === 'stocks') { hooks.stock(key); return }
  S.version++; hooks.render(true);
}
const file = <T>(name: string, quiet = false) => load(S.files as Map<string, Load<T>>, name, () => readFile<T>(S.api, name, S.index ?? undefined).then(r => { S.index = r.index; return r.doc }), undefined, quiet);
/** check C1207-H04: a period button pressed (pointerdown, a click's worth before the click; PAGE_PERFORMANCE rule 7: only
    what the viewer is about to open) reads its files ahead: the stocks file, and the sides file when the filters `F`
    need it. A preset only (a Custom period is asked on Apply) */
export function prefetchPeriod(per: string, F: M.Filters = S.F) {
  if (S.status !== 'ready' || !(M.PRESETS as readonly string[]).includes(per)) return;
  file<StocksFile>(fileKey('stocks', per), true);
  if (M.needsSides(F)) file<SidesFile>(fileKey('sides', per), true);
}
/** one stock's data on the page's sessions (the meta's: its window counts the period's sessions, not its price days,
    check C1207-G02) */
export const loadStock = (t: string) => load(S.stocks, t, () => S.api.stock(t).then(b => ({ b, prep: M.prepareStock(b, S.meta?.as_of, S.meta?.sessions) })), () => hooks.stock(t));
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
    const send = () => S.api.aggregate(ask).then(a => { x.v = M.storedRows(a as AggregateAnswer, ask.investor, ask.show, S.u as M.Universe, F); x.busy = false; S.version++; hooks.render(true) },
      err => {
        const e = asErr(err), wait = warmDelay(e.code, e.retryAfter, x.waited ?? 0);
        // UD203: the worker is waking or loading: still busy ("being computed"), asked again after its wait while the
        // filter still asks for it
        if (wait !== null) { x.warm = (x.warm ?? 0) + 1; x.waited = (x.waited ?? 0) + wait; setTimeout(() => { if (S.agg.get(key) === x) void send() }, wait); return }
        x.busy = false; x.err = e;
        // terminal-api's queue was full: forget it and ask again after its wait (once the filter still asks for it)
        if (x.err.status === 429) setTimeout(() => { if (S.agg.get(key) === x) { S.agg.delete(key); hooks.render(true) } }, Math.min(30, x.err.retryAfter || 2) * 1000);
        S.version++; hooks.render(true);
      });
    void send();
  }, 400);
  // an older pending ask is dropped: the newest filter wins
  for (const [k, v] of S.agg) if (k !== key && v.busy && v.v === undefined && !v.err) S.agg.delete(k);
  return x;
}

/** the criterion of an Accumulation choice (null: Any, or one no longer served) */
const crit_ = (id: string) => (id === 'all' ? null : S.criteria.find(c => c.id === id) ?? null);
export const criterion = crit_;

/* ---- the result of the filters ---- */
/** `absent`: the broker-sides chosen without a trade or a position in the period (UD188, M.absentSides) */
export interface Res { rows: M.Row[]; all: Map<string, M.Row>; mode: 'uw' | 'pf'; per: PerInfo | null; waiting: string | null; failed: PnlError | null; daily: 'ok' | 'wait' | 'failed'; absent: string[] }
/** the results kept: the page's and an open window's own filters (the user 2026-12-06: a window does not change the page)
    are both drawn on a data arrival, so one kept result would be computed again each time */
const memo = new Map<string, Res>();
export function result(F: M.Filters = S.F): Res {
  const key = `${S.version}|${JSON.stringify(F)}`;
  const hit = memo.get(key); if (hit) return hit;
  const per = period(F), mode = M.modeOf(F), u = S.u as M.Universe;
  let all = new Map<string, M.Row>(), waiting: string | null = null, failed: PnlError | null = null, dailyState: Res['daily'] = 'ok', absent: string[] = [];
  if (per && u) {
    if (!per.preset) {
      const ck = `${per.from}|${per.to}`, c = S.canCustom ? load(S.custom, ck, () => S.api.custom(per.from, per.to)) : null;
      if (c?.v) { all = M.customRows(c.v, u, F); if (F.brk.length) absent = M.absentSides(F, M.activeSides(c.v)) } else if (c?.err) failed = c.err; else waiting = c?.warm ? W.cus.warming : W.cus.loading;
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
          if (F.brk.length) absent = M.absentSides(F, M.activeSides(sd.v));
        }
      }
    }
  }
  // the Universe filter (sector, industry, index) is a test of the stock: local, no request (the user 2026-12-06)
  const c = M.accApplied(F, S.criteria, S.figures);   // UD152: none while the group is every broker-side
  const rows = [...all.values()].filter(r => M.shown(r, F, c) && M.uniPass(r, F.uni, u ?? { member: new Map() }));
  const res: Res = { rows, all, mode, per, waiting, failed, daily: dailyState, absent };
  // a result still waiting is not kept: what it waits for (a pending aggregate) can be dropped by a newer ask, and a kept
  // result would not ask again (look check F3: three quick Behaviour changes asked the aggregate twice)
  if (!waiting && dailyState !== 'wait') { if (memo.size >= 4) memo.delete(memo.keys().next().value as string); memo.set(key, res) }
  return res;
}
/** the result a view shows (check C1207-H03, H04): its filters' own once they are read; while they are read (a period's
    file, a Custom period, a worker's answer), the last result the view showed, its `stale` the words of what is awaited
    and `label` the period it covers, so the table, the scatter and the cards keep their figures, marked pending,
    instead of emptying (and the table never says "0 stocks" for a period it is still computing). A failure is shown
    as itself. `view`: 'page', or a window's id (fwOpen forgets a window's) */
export type Shown = Res & { stale?: string | null; label?: string };
const SHOWN = new Map<string, { res: Res; label: string }>();
export function resultShown(view: string, F: M.Filters = S.F): Shown {
  const res = result(F);
  if (!res.waiting) { if (!res.failed) SHOWN.set(view, { res, label: perLabel(F) }); return res }
  const old = SHOWN.get(view);
  return old ? { ...old.res, stale: res.waiting, label: old.label } : res;
}
export const forgetShown = (view: string) => SHOWN.delete(view);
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
  !F.brk.length ? W.filt.allBrk : F.bcl ? pickSummary(M.brkPick(F)) : F.brk.length <= 2 ? F.brk.join(', ') : W.filt.brks(F.brk.length)].join(' · ');
export const isDef = (F: M.Filters, k: keyof M.Filters) => (Array.isArray(M.DEF[k]) ? (F[k] as string[]).length === 0 : F[k] === M.DEF[k]);
/** a new publication or a period change: the views and selections that name dates or rows go */
export function resetViews() { UI.INVSEL = null; UI.INVT = null }
