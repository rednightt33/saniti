/* The page's state (the prototype's S, "state") and what the modules share: the catalog and universe of this page
   load, the current result, the API, and the renderers each module registers (ui), so the modules call each other
   without import cycles. The portable definition (report 9.5, 6.15) is built from S here: one object for run, save,
   CSV metadata and Send to Backtest. */
import type {
  CatalogPreset, CatalogResponse, Definition, Logic, ResultRow, RunResponse, SavedItem, UniverseDef, UniverseResponse,
  UniverseRow, ValueTest, Versions,
} from './core/contract.ts';
import { UNIVERSE_DEFAULTS } from './core/contract.ts';
import { companyName } from '../../shared/company-name.ts';   // UD71: a name "Pt …" shows as "PT …"
import type { ScreenerApi } from './api/types.ts';
import type { Entry } from './entries.ts';
import { fromWire, toWire, type Card } from './forms.ts';
import type { SortKey as ColSort } from '../../shared/table-sort.ts';

/** The universe as the page edits it: the wire UniverseDef (report 8.5) with metric filters kept as cards. */
export interface UState extends Omit<UniverseDef, 'metric_filters'> { filters: Card[] }
export const freshUniverse = (): UState => {
  const { metric_filters, ...u } = JSON.parse(JSON.stringify(UNIVERSE_DEFAULTS)) as UniverseDef;
  return { ...u, sectors_in:[], sectors_out:[], industries_in:[], industries_out:[], ...noLists(), filters:[] };
};
/** The universe's include and exclude lists (EXEC-SCREENER-STOCK-LISTS: the index and group filters beside sector and
    industry): an empty one means no filter and is left out of the wire. */
export const LIST_KEYS = ['sectors_in', 'sectors_out', 'industries_in', 'industries_out', 'indices_in', 'indices_out', 'groups_in', 'groups_out'] as const;
const noLists = () => ({ indices_in:[] as string[], indices_out:[] as string[], groups_in:[] as string[], groups_out:[] as string[] });

export type Source = null | { kind: 'preset'; id: string } | { kind: 'saved'; item_id: string; revision: number };
export type SortKey = 'match' | 'sym' | 'last' | 'd1' | 'adv' | 'cap' | `c:${string}`;
/** EXEC-UI-CONSISTENCY 1A (UI_TABLES_LAYOUT.md T9, multiple): the table's sort keys in order (shared/table-sort.ts); none =
    the default order, matches first by conditions met (DEFAULT_SORT, whose mark the Met header shows) */
export type TableSort = ColSort[];
export const DEFAULT_SORT: TableSort = [{ k:'match', dir:-1 }];
/** a sort as a saved screen and the last screen keep it: the first key in the older one-key field (read by older pages),
    every key in `sorts` */
export interface WireSort { key: string; dir: 'asc' | 'desc' }
export const wireSort = (keys: TableSort): { sort?: WireSort; sorts?: WireSort[] } => keys.length
  ? { sort:{ key:keys[0].k, dir:keys[0].dir > 0 ? 'asc' : 'desc' }, sorts:keys.map(x => ({ key:x.k, dir:x.dir > 0 ? 'asc' : 'desc' })) } : {};
export const sortOfWire = (v?: { sort?: WireSort; sorts?: WireSort[] } | null): TableSort =>
  (v?.sorts?.length ? v.sorts : v?.sort ? [v.sort] : []).slice(0, 3).map(x => ({ k:x.key, dir:x.dir === 'asc' ? 1 : -1 }));
export interface PageState {
  name: string; source: Source; dirty: boolean;
  universe: UState; cards: Card[]; open: Set<string>; logic: Logic; atLeast: number;
  /** EXEC-MULTI-TIMEFRAME F4 (UD172 B): the screen's base timeframe, 'daily' or one of catalog.timeframes; a card's own
      timeframe is the base or a higher one (forms.ts Card.tf; timeframes.ts) */
  timeframe: string;
  nearMiss: boolean; sort: TableSort; sel: Set<string>; pick: string | null;
  dtab: 'stock' | 'method'; pcat: string; pexp: boolean; pvView: 'chart' | 'perf'; perf: '1M' | '3M' | '6M' | '1Y';
  q: string; page: number; perPage: number; preview: boolean; bOpen: boolean; pop: string | null; drawer: boolean;
  errors: Record<string, Record<string, string>>;   // per card id: field -> message (refused in place, report 9.2)
}
export const S: PageState = {
  name:'Untitled screen', source:null, dirty:false, universe:freshUniverse(), cards:[], open:new Set(), logic:'all', atLeast:2, timeframe:'daily',
  nearMiss:false, sort:[], sel:new Set(), pick:null, dtab:'stock', pcat:'All', pexp:false, pvView:'chart', perf:'6M',
  q:'', page:1, perPage:25, preview:false, bOpen:true, pop:null, drawer:false, errors:{},
};

/** A shown row: a run's row, or a universe row while the screen has no condition (report 6c.4 S5). */
export interface Row {
  ticker: string; name: string | null; sector: string | null; industry: string | null;
  last: number | null; chg_1d_pct: number | null; adv20_idr: number | null;
  /** EXEC-MCAP M5-4: market cap (Rp) at the evaluation date; null without one (a worker before the mcap file) */
  market_cap: number | null;
  status: 'match' | 'near' | 'universe'; met: number; need: number; remarks: ResultRow['remarks']; cells: ResultRow['cells'];
  stale: boolean; last_bar_date: string;
}
export const rowOfUniverse = (u: UniverseRow): Row => ({ ticker:u.ticker, name:companyName(u.name), sector:u.sector, industry:u.industry, last:u.last,
  chg_1d_pct:u.chg_1d_pct, adv20_idr:u.adv20_idr, market_cap:u.cap ?? null, status:'universe', met:0, need:0, remarks:u.remarks, cells:[], stale:u.stale, last_bar_date:u.last_bar });
export const rowOfResult = (r: ResultRow): Row => ({ ticker:r.ticker, name:companyName(r.name), sector:r.sector, industry:r.industry, last:r.last,
  chg_1d_pct:r.chg_1d_pct, adv20_idr:r.adv20_idr, market_cap:r.market_cap ?? null, status:r.status, met:r.met, need:r.need, remarks:r.remarks, cells:r.cells, stale:r.stale, last_bar_date:r.last_bar_date });

/** The current result the table shows (the prototype's R). */
export interface Result {
  rows: Row[];                       // matches and near rows of a run; the eligible universe rows without conditions
  run: RunResponse | null;           // null while the screen has no condition (local, no run)
  defHash: string;                   // canonical JSON of the definition it answers (the page's own key; out-of-date mark)
  /** EXEC-SCREENER-V21: the definition it answers (run.ts screenedDefinition; the preview, CSV and extra columns
      describe these rows, not the page's pending edits). Optional only for results built outside run.ts. */
  def?: Definition;
  /** the screen's name when it was screened (Screen now, the boot, a saved screen): the CSV of an out-of-date table
      is named after the screen its rows answer, not the page's pending name (QA M2) */
  name?: string;
  eligible: number; listed: number; staleHidden: number; breakHidden: number;
}
export interface Ctx {
  api: ScreenerApi;
  catalog: CatalogResponse | null; universe: UniverseResponse | null;
  entries: Entry[]; byKey: Map<string, Entry>;
  R: Result | null;
  running: boolean; runError: string | null; updating: boolean; stale: boolean;
  /** EXEC-SCREENER-V21 run gate (explicit Screen now, product decision 6): the page's definition differs from the one
      the table answers or the run on its way asks; nothing is sent until Screen now (run.ts screenNow, which owns it).
      `stale` is then true as well (the table does not answer the page's definition). */
  pending: boolean;
  /** the worker's refusal of the last run, on the card its field names (report 8.8: where and how to fix) */
  refused: { id: string; message: string } | null;
  saved: SavedItem[] | null; metrics: SavedItem[] | null; watch: Set<string> | null;
  counts: Map<string, { match: number; near: number } | { error: string }>;
  login: string;
  /** the session's access.limits (api/types.ts Session.limits): EXEC-MULTI-TIMEFRAME F4 reads screener.max_timeframes */
  limits: Record<string, number | string[]>;
  /** EXEC-MULTI-TIMEFRAME F4 (decision 2026-12-09): the worker answered 503 SCREENER_NOT_READY (it is starting or
      loading a timeframe) and the page retries by itself: the results say the Screener is being prepared, not an error */
  preparing: boolean;
  bootState: 'skeleton' | 'cached' | 'results';
  /** the watchlist could not be loaded: why its buttons are disabled (null while loading or loaded) */
  watchError: string | null;
  /** a preset or saved screen was loaded with the preview open: the canonical key of its definition, until its result
      arrives and the preview moves to the first row if the picked stock is not among them (the prototype's repick) */
  repick: string | null;
}
export const ctx: Ctx = {
  api:null as unknown as ScreenerApi, catalog:null, universe:null, entries:[], byKey:new Map(), R:null,
  running:false, runError:null, updating:false, stale:false, pending:false, refused:null, saved:null, metrics:null, watch:null, counts:new Map(), login:'', limits:{}, preparing:false, bootState:'skeleton',
  watchError:null, repick:null,
};

/** The renderers and actions the modules register (app.ts wires them). */
export const ui = {
  refresh: (_level: 'all' | 'universe' | 'universe-light' | 'conds' | 'conds-light' | 'results') => {},
  renderHeader: () => {}, renderUniverse: () => {}, renderPresets: () => {}, renderConds: () => {}, renderResults: () => {},
  renderDetails: () => {}, togglePreview: (_on: boolean) => {}, pickStock: (_tk: string) => {}, openSource: (_id: string) => {},
  toast: (_m: string) => {}, markDirty: () => {}, schedule: (_now?: boolean) => {}, versionSeen: (_v: Versions) => {}, remember: (_now?: boolean) => {},
  /** EXEC-SCREENER-V21: re-draw the Screen now controls (page action, builder bar, out-of-date bar) from ctx */
  renderScreen: () => {},
  /** EXEC-SCREENER-V21 (run.ts): bring the page's definition to the table now (Screen now; an opened saved screen) */
  screenNow: () => {},
  /** EXEC-SCREENER-V21 (run.ts): send the screened definition again (Retry); never the pending edits */
  retry: () => {},
  /** QA M3 (run.ts dataChanged): a request refused DATA_VERSION_CHANGED re-runs the table once per publication pair;
      false when it already did (the caller shows its message with Retry) */
  dataChanged: () => false as boolean,
};

/** EXEC-SCREENER-V21: where the table stands against the page's definition (run.ts screenPhase). */
export type ScreenPhase = 'clean' | 'pending' | 'running' | 'error';

export const activeCards = (cards = S.cards) => cards.filter(c => c.on);
/** The card a refusal's field names: `definition.conditions[i]...` is the i-th card (definitionOf keeps card order,
    switched-off cards included); null for any other field (universe, logic). */
export function cardOfField(field: string | undefined, cards: Card[] = S.cards): Card | null {
  const m = field ? /^(?:definition\.)?conditions\[(\d+)\]/.exec(field) : null;
  return m ? cards[Number(m[1])] ?? null : null;
}
export const entryOf = (c: Card) => c.entry ? ctx.byKey.get(c.entry) : undefined;

/** What a definition holds of the page state (definitionOf, stateOfDefinition). */
export interface Shape { universe: UState; cards: Card[]; logic: Logic; atLeast: number; timeframe?: string }
/** The portable definition of the page state (report 6.15): universe, conditions in card order, logic, and the base
    timeframe when it is not daily (EXEC-MULTI-TIMEFRAME F4: a daily screen's definition does not move). */
export function definitionOf(st: Shape = S): Definition {
  const { filters, ...u } = st.universe;
  const universe: UniverseDef = {
    ...u,
    metric_filters:filters.map(f => toWire(ctx.byKey.get(f.entry || ''), f).test as ValueTest),
  };
  // empty include and exclude lists are left out of the wire (they mean "no filter")
  for (const k of LIST_KEYS) if (!universe[k]?.length) delete universe[k];
  if (!universe.metric_filters?.length) delete universe.metric_filters;
  const def: Definition = { universe, conditions:st.cards.map(c => toWire(entryOf(c), c)), logic:st.logic };
  if (st.logic === 'at_least') def.at_least = Math.max(1, Math.round(Number(st.atLeast) || 1));
  if (st.timeframe && st.timeframe !== 'daily') def.timeframe = st.timeframe;
  return def;
}
/** Canonical JSON (sorted keys): the page's own key of a definition (out-of-date mark, CSV metadata when the run has
    not answered). The worker's definition_hash is the sha256 of the resolved definition; the page never computes it. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => (v as any)[k] !== undefined).map(k => JSON.stringify(k) + ':' + canonical((v as any)[k])).join(',') + '}';
  return JSON.stringify(v);
}

/** Page state of a definition (a preset's, a saved screen's): cards from the wire, nothing adjusted (report 9.5). */
export function stateOfDefinition(def: Definition): Required<Shape> {
  const base = freshUniverse();
  const { metric_filters, ...u } = def.universe || ({} as UniverseDef);
  const universe: UState = { ...base, ...JSON.parse(JSON.stringify(u)),
    filters:(metric_filters || []).map((t, i) => fromWire({ id:'f' + i, enabled:true, test:t }, ctx.byKey)) };
  for (const k of LIST_KEYS) universe[k] = universe[k] || [];
  const cards = (def.conditions || []).map(cd => fromWire(cd, ctx.byKey));
  return { universe, cards, logic:def.logic || 'all', atLeast:def.at_least || 2, timeframe:def.timeframe || 'daily' };
}

export const presetOf = (id: string): CatalogPreset | undefined => ctx.catalog?.presets.find(p => p.id === id);
export const savedOf = (id: string): SavedItem | undefined => ctx.saved?.find(s => s.item_id === id);
/** the evaluation date E of this page load */
export const evalDate = () => ctx.catalog?.data.evaluation_date || ctx.universe?.data.evaluation_date || null;
