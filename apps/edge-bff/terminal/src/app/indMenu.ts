/* EXEC-IND-CARDS IC1 (user go 2026-11-01: "jalankan TERMINAL-IND-CARDS as well"; mockup
   verification/terminal_api/indicator_cards/indicator_cards_review.html, approved 2026-11-01 with the bigger star): the
   indicator menu as TradingView's "Indicators, metrics, and strategies": groups on the left (Favorites, All, the
   technical categories, the Flow families), a list with a favourite star, name and code, group, place and unit, a short
   tooltip on hover (decision "1A"). EXEC-IND-DIALOG (2026-11-06): restyled as the Screener's "Add a condition" window and
   the card button removed with the cards (EXEC-TERMINAL-LOOK 2B). Live page only; the
   fixture keeps the reference's popover (1:1 check). Nothing is listed by hand: the rows come from the Terminal's
   registries (indRegistry.json, flowRegistry.json). */
import type { Ctx } from './context';
import type { Preset } from '../data/presetsApi';
import type { Locks } from '../data/types';
import { $, store } from './context';
import { draggable, fitInView, shiftOf } from './draggable';
import { readParams } from '../data/unreadParams';
import { flowRegWithLab, oneSecurity } from './flowIndicators';
import { flowLab } from './flowLab';
import { ALL_INPUTS, fits, inputsOf, needsOf, type Input } from '../data/inputs';
import { askLocked, lockMark } from './locked';
import { rankSearch, searchCache } from '../../../shared/indicator-search';
import { edgeMark } from '../../../shared/edge-mark';
import { FLOW_TEXTS } from '../data/flowMeaning';

/** collections: the extra groups that also list the item (the registries' `collections`, e.g. ["EDGE"]; EXEC-ALPHA-GROUP) */
/** key, outs: the registry's key and the names of a technical indicator's lines ("adx"; "ADX", "+DI", "−DI"), searched
    (EXEC-TERMINAL-REFINE R18) */
/** na: listed but not available on this instrument, with the words that say why: the row is muted and nothing on it can be
    pressed (EXEC-CRYPTO-PAGES T2, the user 2026-12-25) */
export interface MenuItem { id: string; name: string; group: string; kind: 'Technical' | 'Flow' | 'Base'; place: string; unit: string; tip: string; short?: string; release?: string; collections?: string[]; key?: string; outs?: string[]; na?: string; why?: string }
/** ERRORS M1858: the id the chart holds a row's indicator under (indicators.ts DEFS): a Flow indicator's own code, any other's registry key. Never its name: a coin's
    Exhaustion (DV20) and a share's (FL901) have the same one, and the menu added whichever stood last in the list */
export const chartId = (i: { id: string; key?: string }): string => i.key || i.id;
/** an instrument without broker data (a coin, a bond): what its Flow rows, families and headings say */
export const NO_FLOW = 'IDX stocks only';
export const NO_FLOW_WHY = 'Broker flow data exists for IDX stocks only.';
/** EXEC-ASSET-DERIVATIVES: a coin without what an indicator of its perpetual contract reads: listed, muted, with the reason; on any other
    instrument such an indicator is not listed at all */
const NO_CONTRACT: Partial<Record<Input, [string, string]>> = { perp:['No futures data', 'Futures data is not collected for this coin yet.'], perpSpot:['No Binance spot pair', 'This coin has no spot pair on Binance, so its spot trades have no buyer or seller side.'] };
const lacks = (r: any, have: ReadonlySet<Input>) => { if (!r.needs || !have.has('asset')) return null; const k = (have.has('perp') ? r.needs : ['perp']).find((n: Input) => !have.has(n)) as Input | undefined; return k ? NO_CONTRACT[k] ?? null : null };
/** a registry entry's collections (indRegistry.json and flowRegistry.json `collections`: the groups that list it besides
    its own category or family; EXEC-ALPHA-GROUP, the user 2026-12-06: "kita buat satu grouping indikator, isinya adalah
    indikator alpha", answered "Muncul di keduanya") */
const collectionsOf = (r: any): { collections?: string[] } => Array.isArray(r.collections) && r.collections.length ? { collections:r.collections.map(String) } : {};
/** the collections of the menu's rows, in the order the registries first name them */
export const collectionNames = (items: MenuItem[]): string[] => [...new Set(items.flatMap(i => i.collections || []))];

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' } as Record<string, string>)[c]);
const FAV_KEY = 'ml.ind.favs', SIZE_KEY = 'ml.ind.box', NAV_KEY = 'ml.ind.navw';

/** where a Flow indicator is drawn (flowRegistry `place`): its own pane, the price axis, or a mark under the candles */
export const flowPlace = (place: string) => place === 'pane' ? 'Panel' : 'Overlay';

/** EXEC-TERMINAL-IND-EDIT (user 2026-11-05): indicators the menu no longer offers. Their definitions stay (calc, the
    registries, Backtest and Screener are untouched), so a chart that already has one restores and draws it
    (indicators.ts restore reads DEFS, not the menu). I37 and I41: "1A" (Terminal menu only); FL07, FL35, FL36: review A1
    ("hide"; FL07's calculation is still used by FL09). */
export const MENU_HIDDEN: ReadonlySet<string> = new Set(['I37', 'I41', 'FL07', 'FL35', 'FL36']);

/** the menu's rows from the registries: the technical indicators by category, the base volume histogram, and the Flow
    indicators by family, in the registries' order */
/** the menu's rows for a ticker with the inputs `have` (ERRORS M332: an indicator the ticker cannot feed is not offered,
    data/inputs.ts; a bond: no volume).
    EXEC-CRYPTO-PAGES T2 (the user 2026-12-25: "indikator FL, flow ... kalau current selected asset adalah crypto, ataupun
    di luar saham Indonesia, maka it should be muted warnanya dan tidak bisa diklik"): an instrument without broker data
    still lists the Flow indicators, each marked `na`; the menu draws them muted and adds none. An index, which has broker
    data, keeps its own rule (the Flow indicators built on one security are left out, EXEC-IHSG-FLOW). */
export function menuItems(indReg: any[], flowReg: { families: string[]; indicators: any[] }, have: ReadonlySet<Input> = ALL_INPUTS): MenuItem[] {
  const group = (cat: string) => cat === 'PriceVolume' ? 'Price & Volume' : cat.replace(/([a-z])([A-Z])/g, '$1 & $2');
  const out: MenuItem[] = indReg.filter(r => !MENU_HIDDEN.has(r.id) && (fits(needsOf({ reg:r }), have) || lacks(r, have))).map(r => ({ ...(lacks(r, have) ? { na:lacks(r, have)![0], why:lacks(r, have)![1] } : {}), id:r.id, name:r.name, group:group(r.cat), kind:'Technical', place:r.zone === 'overlay' ? 'Overlay' : 'Panel',
    unit:r.unit || '', tip:r.tip || '', short:r.short || '', ...(r.release ? { release:r.release } : {}), ...collectionsOf(r),
    key:r.key || '', outs:(r.outs || []).map((o: any) => o.label).filter(Boolean) }));
  const vol = out.findIndex(i => i.group === 'Volume');
  if (have.has('V')) out.splice(vol < 0 ? out.length : vol, 0, { id:'VOL', name:'Volume', group:'Volume', kind:'Base', place:'Panel', unit:'shares',
    tip:'Batang volume transaksi harian di bagian bawah chart harga.' });
  const noFlow = !have.has('flow');
  /* a family the list does not name comes after the others: an entry under one was left out of the window and its search without a word (ERRORS M1979) */
  for (const f of new Set([...flowReg.families, ...flowReg.indicators.map(x => x.family as string)])) for (const r of flowReg.indicators.filter(x => x.family === f))
    if (!MENU_HIDDEN.has(r.id) && (noFlow || fits(needsOf({ flow:true, single:oneSecurity(r) }), have))) out.push({ ...(noFlow ? { na:NO_FLOW } : {}), id:r.id, name:r.name, group:f, kind:'Flow', place:flowPlace(r.place), unit:r.unit || '', tip:r.tip || '', ...(r.release ? { release:r.release } : {}), ...collectionsOf(r) });
  return out;
}

/** EXEC-MU-ACCOUNTS "A preview release stage" (the user 2026-11-23: a new indicator on the live site for the admin only,
    "user paid tidak bisa lihat"): an entry the page build marks `release` (shared/release-filter.mjs marks a preview
    item, in both builds; a lab entry carries no mark) that the catalog does not list for the principal (live.ts lockRules) is left
    out of the menu, its search included, rather than shown locked as a released item outside the plan is. A catalog
    that cannot be read locks its kind, so the entry stays out (fail closed). */
export const heldBack = (i: MenuItem, locks: Locks | undefined) =>
  !!i.release && i.kind !== 'Base' && !!locks?.item(i.kind === 'Flow' ? 'flow_indicator' : 'indicator', i.id);
/** the menu's rows for a principal: menuItems without the entries held back for it (heldBack); the one list the menu,
    its search, its favourites and its lock box read (check of steps 2-3, P1: the filter is tested through this) */
export const menuRows = (indReg: any[], flowReg: { families: string[]; indicators: any[] }, have: ReadonlySet<Input>, locks: Locks | undefined): MenuItem[] =>
  menuItems(indReg, flowReg, have).filter(i => !heldBack(i, locks));

/** the rows a group (or a search) shows: a search looks at the name, code, group and kind of every row */
export type KindFilter = 'all' | 'Technical' | 'Flow';
/** user 2026-11-01 ("tambahkan opsi untuk filter by indicator group type"): the group type, Technical (with the base
    volume) or Flow, narrows every view, a search included */
export const ofKind = (i: MenuItem, kind: KindFilter) => kind === 'all' || (kind === 'Flow' ? i.kind === 'Flow' : i.kind !== 'Flow');
export function visibleItems(items: MenuItem[], group: string, query: string, favs: Set<string>, kind: KindFilter = 'all'): MenuItem[] {
  return visibleAll(items.filter(i => ofKind(i, kind)), group, query, favs);
}
/** user 2026-11-01: a unit as text, not as a formula ("0–100", "lot / IDR", "−1 to 1") */
export function unitText(u: string): string {
  const exact: Record<string, string> = { '0-100':'0–100', '0-1':'0–1', '-1..1':'−1 to 1', index_0_100:'0–100', index_minus100_0:'−100–0',
    index_minus100_100:'−100–100', price_times_volume:'IDR', diff:'difference' };
  if (exact[u]) return exact[u];
  if (/^percent/.test(u)) return '%';
  if (/^price_difference/.test(u)) return 'price change';
  if (/^ratio/.test(u)) return 'ratio';
  if (/^formula_defined/.test(u)) return 'as the formula';
  if (/price_weighted_volume|volume_weighted/.test(u)) return 'volume × price';
  if (/volume|^shares$/.test(u)) return 'volume';
  if (u === 'range_per_volume') return 'range / volume';
  if (u === 'index_cumulative') return 'cumulative';
  return u.replace('|', ' / ').replace(/_/g, ' ');
}
/* EXEC-TERMINAL-REFINE R18 (the user 2026-12-15: "ADX" found nothing): the search shared with the Screener and the Backtest
   (shared/indicator-search.ts): the name, short name, code, key and lines first (exact, initials, the start of a word),
   then the group, then a word one typing slip away; words are matched from their start ("rsi" does not find
   "Persistence", QA round 3 agent 5 L7), and an exact short name or code comes first (QA M9) */
export const menuSearch = searchCache((i: MenuItem) => ({ name:i.name, short:i.short, id:i.id, key:i.key, outputs:i.outs,
  groups:[i.group, i.kind, ...(i.collections || [])] }));
function visibleAll(items: MenuItem[], group: string, query: string, favs: Set<string>): MenuItem[] {
  if (query.trim()) return rankSearch(items, query, menuSearch);
  if (group === 'fav') return items.filter(i => favs.has(i.id));
  if (group === 'all') return items;
  const [k, g] = [group.slice(0, 1), group.slice(2)];
  if (k === 'c') return items.filter(i => i.collections?.includes(g));        // a collection: Technical and Flow alike
  return items.filter(i => (k === 'f' ? i.kind === 'Flow' : i.kind !== 'Flow') && i.group === g);
}

/** a row's grey line: the indicator's default settings from its registry ("Length 20 · Source close"); a select shows its
    option label, a list of every option "All", a token default its plain words */
export function defaultsText(id: string, indReg: any[], flowReg: { indicators: any[] }): string {
  const tech = indReg.find(r => r.id === id);
  if (tech) return readParams(tech.key, tech.params || []).filter((q: any) => q.type !== 'fixed' && !q.drawn).map((q: any) => `${q.label} ${Array.isArray(q.def) ? q.def.join(', ') : q.def}`).join(' · ');
  const flow = flowReg.indicators.find(r => r.id === id);
  if (!flow) return '';
  return (flow.params || []).filter((q: any) => q.kind !== 'fixed' && q.default !== undefined && q.default !== '' && q.default !== '-').map((q: any) => {
    let v = q.default;
    if (Array.isArray(v)) v = q.options && v.length === q.options.length ? 'All' : v.join(', ');
    else if (q.options) { const o = q.options.find((x: any) => Array.isArray(x) ? x[0] === v : x === v); if (Array.isArray(o)) v = o[1] }
    if (typeof v === 'boolean') v = v ? 'On' : 'Off';
    if (v === 'top3_net_buy_20') v = 'Top 3 net buyers';
    if (v === 'auto_c') v = 'Auto (2 net buyers, 1 net seller)';
    return `${q.label} ${v}`;
  }).join(' · ');
}

const PRESET_ICON = '<svg class="ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5h8v13l-4-3-4 3z"/></svg>';
const STAR = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z"/></svg>';
const CHECK = '<svg class="ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m3 8.5 3 3 7-7"/></svg>';

/* EXEC-IND-DIALOG (user go 2026-11-06: "Klik selalu menambah. Kalau klik kasih semacam notifikasi saja bahwa indikator
   added"): the Screener's "Add a condition" layout without condition, threshold or card; groups On the chart, Favorites,
   All indicators, then Technical and Flow; a click on a row or Add always adds and shows "<name> added" */
export function initIndMenu(ctx: Ctx) {
  const { IND_REG, Ind, volCtl } = ctx;
  const items = menuRows(IND_REG as any[], flowRegWithLab() as any, inputsOf(ctx.M), ctx.M.locks);
  const groupsOf = (kind: 'Technical' | 'Flow') => [...new Set(items.filter(i => kind === 'Flow' ? i.kind === 'Flow' : i.kind !== 'Flow').map(i => i.group))];
  let favs = new Set<string>();
  try { favs = new Set(JSON.parse(store.get(FAV_KEY) || '[]')) } catch { /* none saved */ }
  const saveFavs = () => store.set(FAV_KEY, JSON.stringify([...favs]));
  // a favourite the menu no longer lists (MENU_HIDDEN, or not available for this ticker) does not count: the menu opens on
  // All rather than on an empty Favorites view
  let group = items.some(i => !i.na && favs.has(i.id)) ? 'fav' : 'all', query = '';

  const btn = $('indBtn'), old = $('indPop');
  old.hidden = true;
  const dlg = document.createElement('div');
  dlg.className = 'im'; dlg.id = 'indMenu'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true');
  dlg.setAttribute('aria-label', 'Indicators'); dlg.hidden = true;
  dlg.innerHTML = `<div class="im-box">
      <div class="im-head"><div class="t"><h3>Indicators</h3><p>Click a row to add it to the chart. Remove an indicator from its line on the chart. The window stays open until you close it.</p></div>
        <button type="button" class="im-x" aria-label="Close indicators">×</button></div>
      <label class="im-search"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2 17 17"/></svg>
        <input type="search" id="imSearch" placeholder="RSI, MACD, Top Brokers, Broker Inventory…" autocomplete="off" aria-label="Search indicators"></label>
      <div class="im-body"><nav class="im-nav" aria-label="Indicator groups"></nav><div class="im-split" role="separator" aria-orientation="vertical" aria-label="Resize the group list" tabindex="0"></div>
        <div class="im-main"><div class="im-cols" aria-hidden="true"><span></span><span>Indicator</span><span></span></div><div class="im-list" role="list"></div></div></div>
      <div class="im-foot"><span>/ to search · ↑ ↓ to move · Enter to add · Esc to close</span><b class="im-count"></b></div>
      <div class="im-toast" role="status" aria-live="polite"></div>
      <div class="im-rz im-rz-r" aria-hidden="true"></div><div class="im-rz im-rz-b" aria-hidden="true"></div>
      <div class="im-rz im-rz-c" role="button" tabindex="0" aria-label="Resize the indicators box; double-click to fill the window" title="Drag to resize · double-click to fill the window"></div>
    </div>`;
  draggable(dlg.querySelector('.im-box'), dlg.querySelector('.im-head'));      // user 2026-11-01: moved by its header
  document.body.appendChild(dlg);
  const nav = dlg.querySelector('.im-nav') as HTMLElement, list = dlg.querySelector('.im-list') as HTMLElement;
  const search = dlg.querySelector('#imSearch') as HTMLInputElement, toast = dlg.querySelector('.im-toast') as HTMLElement;
  const countEl = dlg.querySelector('.im-count') as HTMLElement;
  const tip = document.createElement('div'); tip.className = 'im-tip'; tip.hidden = true; document.body.appendChild(tip);

  const onChart = (i: MenuItem) => i.kind === 'Base' ? (volCtl.removed ? 0 : 1) : Ind.countOf(chartId(i));
  const view = (g: string, q: string) => g === 'chart' && !q.trim() ? items.filter(i => onChart(i) > 0) : visibleItems(items, g, q, favs);
  const navHtml = () => {
    const b = (id: string, label: string, n: number, cls = '', ico = '', off = '') => off
      ? `<button type="button" data-g="${esc(id)}" class="na" aria-disabled="true" title="${esc(off)}"><span class="lab">${label}</span><span class="cnt">${n}</span></button>`
      : `<button type="button" data-g="${esc(id)}" class="${cls}${group === id && !query ? ' on' : ''}">${ico}<span class="lab">${label}</span><span class="cnt">${n}</span></button>`;
    const flow = groupsOf('Flow');
    /* a family none of whose indicators this instrument can draw: shown, muted, not a place to go (the user 2026-12-25) */
    const offOf = (g: string, kind = 'Flow') => { const rows = items.filter(i => i.kind === kind && i.group === g); return rows.length && rows.every(i => i.na) ? rows[0].why || NO_FLOW_WHY : '' };
    const noFlow = flow.length > 0 && flow.every(g => offOf(g));
    return b('chart', 'On the chart', items.reduce((t, i) => t + onChart(i), 0), 'q-on', CHECK)
      + (P() ? b('presets', 'My presets', P()!.list().length, 'q-pre', PRESET_ICON) : '')
      + b('fav', 'Favorites', view('fav', '').length, 'q-my', STAR.replace('<svg ', '<svg class="ico" '))
      + `<div class="im-sep"></div>${b('all', 'All indicators', items.length)}`
      // a collection (EDGE) under All indicators, before the Technical and Flow groups: it holds both kinds
      + collectionNames(items).map(c => b(`c:${c}`, esc(c), view(`c:${c}`, '').length)).join('')
      + `<div class="im-title">Technical</div>${groupsOf('Technical').map(g => b(`t:${g}`, esc(g), view(`t:${g}`, '').length, '', '', offOf(g, 'Technical'))).join('')}`
      + (flow.length ? `<div class="im-title">Flow${noFlow ? `<span class="im-only">${esc(NO_FLOW)}</span>` : ''}</div>${flow.map(g => b(`f:${g}`, esc(g), view(`f:${g}`, '').length, '', '', offOf(g))).join('')}` : '');
  };
  /* EXEC-TERMINAL-LOOK-2 (user 2026-11-06: "kalau di HTML contoh maka dia bisa scroll semua indikator, dan panel disebelah
     kiri tetap mengikuti"): outside On the chart, Favorites and a search the list holds every indicator under its group's
     heading; a group on the left jumps to its heading and the group in view is marked on the left (Screener v16 qSpyMode) */
  const spyMode = () => group !== 'chart' && group !== 'fav' && group !== 'presets' && !query.trim();
  const keyOf = (i: MenuItem) => `${i.kind === 'Flow' ? 'f' : 't'}:${i.group}`;
  /* every group in the nav's order with its rows: the collections first (their rows are listed again under their own
     group, "Muncul di keduanya"), then Technical, then Flow */
  const ordered = (): { k: string; i: MenuItem }[] => [
    ...collectionNames(items).flatMap(c => items.filter(i => i.collections?.includes(c)).map(i => ({ k:`c:${c}`, i }))),
    ...[...groupsOf('Technical').map(g => `t:${g}`), ...groupsOf('Flow').map(g => `f:${g}`)].flatMap(k => items.filter(i => keyOf(i) === k).map(i => ({ k, i })))];
  let spyLock = 0;
  const mark = (g: string) => {
    group = g;
    nav.querySelectorAll<HTMLElement>('[data-g]').forEach(b => { const on = b.dataset.g === g; b.classList.toggle('on', on); if (on) b.scrollIntoView({ block:'nearest', inline:'nearest' }) });
  };
  const secTop = (h: HTMLElement) => { const r = h.nextElementSibling as HTMLElement | null; return r ? Math.max(0, r.offsetTop - list.offsetTop - h.offsetHeight - 6) : 0 };
  const spy = () => {
    if (!spyMode() || Date.now() < spyLock) return;
    const top = list.scrollTop + 2; let cur = '';
    // a sticky heading reports where it is stuck, so each group's place is read from its first row
    list.querySelectorAll<HTMLElement>('.im-sec').forEach(h => { if (secTop(h) <= top) cur = h.dataset.sec as string });
    if (list.scrollTop < 2 && group === 'all') return;            // "All indicators" stays marked at the top
    /* QA (2026-11-06): at the end of the list the last short groups never reach the top; the group clicked stays marked,
       else the last group */
    if (list.scrollTop + list.clientHeight >= list.scrollHeight - 2) { const secs = [...list.querySelectorAll<HTMLElement>('.im-sec')].map(h => h.dataset.sec as string);
      const last = secs[secs.length - 1]; if (secs.indexOf(group) > secs.indexOf(cur)) return; if (last) { mark(last); return } }
    if (cur && cur !== group) mark(cur);
  };
  const scrollToGroup = (g: string) => {
    spyLock = Date.now() + 400;
    const h = g === 'all' ? null : list.querySelector<HTMLElement>(`.im-sec[data-sec="${CSS.escape(g)}"]`);
    list.scrollTop = h ? secTop(h) : 0;
  };
  const render = () => {
    const keep = nav.scrollTop;
    nav.innerHTML = navHtml(); nav.scrollTop = keep;
    /* EXEC-IND-PRESETS: My presets lists the owner's presets; a search shows the presets it matches above the indicators */
    const ps = P(), q = query.trim().toLowerCase();
    if (ps && group === 'presets' && !q) {
      const all = ps.list();
      list.innerHTML = ps.loading() && !all.length ? '<div class="im-empty">Loading…</div>' : ps.error() ? `<div class="im-empty">${esc(ps.error())}</div>`
        : all.length ? all.map(presetRow).join('') : '<div class="im-empty">No presets yet. On the chart, open an indicator\'s Settings (or its row) and choose Save as preset to keep it with its filters.</div>';
      countEl.textContent = `${all.length} preset${all.length === 1 ? '' : 's'}`;
      return;
    }
    const hits = ps && q ? ps.list().filter(p => (ps.defName(p) ? `${p.name} ${p.summary} ${ps.defName(p)} ${p.def_id}` : p.name).toLowerCase().includes(q)) : [];   // I-1: a preset not available here is found by its own name only
    const spying = spyMode(), rows = spying ? ordered() : view(group, query).map(i => ({ k:keyOf(i), i })), wide = !spying;
    let last = '';
    /* EXEC-IND-NAV B1 (user 2026-11-07: "B1 ok"): every group heading carries how many indicators it holds */
    const counts = new Map<string, number>(); rows.forEach(({ k }) => counts.set(k, (counts.get(k) || 0) + 1));
    const secName = (k: string, i: MenuItem) => k.startsWith('c:') ? k.slice(2) : `${i.kind === 'Flow' ? 'Flow · ' : ''}${i.group}`;
    const cnt = (k: number) => `<span class="im-sec-n">${k}</span>`;
    list.innerHTML = (hits.length ? `<div class="im-sec" role="presentation">My presets${cnt(hits.length)}</div>${hits.map(presetRow).join('')}${rows.length ? `<div class="im-sec" role="presentation">Indicators${cnt(rows.length)}</div>` : ''}` : '')
      + (rows.length ? rows.map(({ k, i }) => {
      const head = spying && k !== last ? `<div class="im-sec" data-sec="${esc(k)}" role="presentation">${esc(secName(k, i))}${cnt(counts.get(k) || 0)}${i.na && k.startsWith('f:') ? `<span class="im-only">${esc(i.na)}</span>` : ''}</div>` : '';
      last = k;
      return head + rowHtml(i, wide);
    }).join('') : hits.length ? '' : `<div class="im-empty">${group === 'fav' && !query ? 'No favorites yet: star an indicator to keep it here.' : group === 'chart' && !query ? 'No indicator on the chart yet.' : 'No indicators match.'}</div>`);
    const n = items.reduce((t, i) => t + onChart(i), 0);
    countEl.textContent = `${n} indicator${n === 1 ? '' : 's'} on the chart`;
  };
  const rowHtml = (i: MenuItem, wide: boolean) => {
      /* EXEC-IND-PRESETS (user 2026-11-06: "C bisa di-replace dengan indikator definition, bagian D remove entirely"): the
         grey line is the indicator's definition; the Place · Unit column is gone. EXEC-TERMINAL-REFINE R7 (the user
         2026-12-15, the red boxes: the line cut with "..."): a Flow indicator's line is its own sentence, the definition's
         first (at most 95 characters), shown whole (class whole: on a narrow window it wraps, never cut); the tooltip
         keeps the full definition */
      const n = onChart(i), fav = favs.has(i.id), line = i.kind === 'Flow' ? FLOW_TEXTS[i.id]?.list || flowLab.line?.(i.id) || '' : '', d = line || i.tip || '', lock = locked(i);
      /* not available on this instrument: the row is read, not used (no tab stop, no star, no Add); why is in its heading,
         its tooltip and the button's title */
      if (i.na) return `<div class="im-row na" role="listitem" aria-disabled="true" data-id="${esc(i.id)}"><button type="button" class="im-star${fav ? ' on' : ''}" disabled aria-label="Favorites: ${esc(i.na)}">${STAR}</button>`
        + `<div><div class="nm"><span class="nmt">${esc(i.name)}</span>${edgeMark(i.collections)}<small>${esc(i.id)}</small></div>`
        + `<div class="pa${line ? ' whole' : ''}">${esc(i.why || d)}</div></div>`
        + `<button type="button" class="im-add" disabled title="${esc(i.why || NO_FLOW_WHY)}" aria-label="Add ${esc(i.name)}: ${esc(i.na)}">Add</button></div>`;
      return `<div class="im-row${lock ? ' locked' : ''}" role="listitem" tabindex="0" data-id="${esc(i.id)}"><button type="button" class="im-star${fav ? ' on' : ''}" data-star="${esc(i.id)}" aria-pressed="${fav}" aria-label="${fav ? 'Remove from' : 'Add to'} favorites">${STAR}</button>`
        + `<div><div class="nm"><span class="nmt">${esc(i.name)}</span>${edgeMark(i.collections)}${i.kind === 'Base' ? '' : `<small>${esc(i.id)}</small>`}${lock ? lockMark('im-lock') : ''}${n ? `<em>${i.kind === 'Base' ? 'On chart' : `${n} on chart`}</em>` : ''}</div>`
        + `<div class="pa${line ? ' whole' : ''}" title="${esc(i.tip || d)}">${esc(d || (i.kind === 'Base' ? 'Volume bars under the price chart' : ''))}</div></div>`
        + `<button type="button" class="im-add" data-add="${esc(i.id)}" aria-label="Add ${esc(i.name)}">Add</button></div>`;
  };
  const P = () => ctx.presets || null;
  const presetRow = (p: Preset) => {
    const nm = P()!.defName(p), gone = !nm;
    return `<div class="im-row im-prow${gone ? ' gone' : ''}" role="listitem" tabindex="0" data-preset="${esc(p.preset_id)}"><button type="button" class="im-star${p.favorite ? ' on' : ''}" data-pstar="${esc(p.preset_id)}" aria-pressed="${p.favorite}" aria-label="${p.favorite ? 'Remove from' : 'Add to'} favorites">${STAR}</button>`
      /* checker I-1 (2026-11-23): a preset of an indicator this build does not hold (a lab one on the live site, or one
         removed) says only that it is not available here, with its own name, never its saved summary (which names it) */
      + `<div><div class="nm"><span class="nmt">${esc(p.name)}</span><small>${gone ? 'not available here' : `${esc(nm)} · ${esc(p.def_id)}`}</small></div>`
      + `<div class="pa" title="${gone ? '' : esc(p.summary)}">${gone ? '' : esc(p.summary)}</div></div>`
      + `<div class="im-pact"><button type="button" class="im-more" data-pmenu="${esc(p.preset_id)}" aria-haspopup="menu" aria-label="More for ${esc(p.name)}">⋯</button>`
      + `<button type="button" class="im-add" data-padd="${esc(p.preset_id)}" aria-label="Add ${esc(p.name)}"${gone ? ' disabled' : ''}>Add</button></div></div>`;
  };
  const presetOf = (id: string) => P()?.list().find(p => p.preset_id === id) || null;
  /* the ⋯ menu of a preset: Rename, Update from chart, Delete */
  const pmenu = document.createElement('div'); pmenu.className = 'im-pmenu'; pmenu.hidden = true; pmenu.setAttribute('role', 'menu');
  dlg.appendChild(pmenu);
  const closePmenu = () => { if (!pmenu.hidden) { pmenu.hidden = true; (pmenu as any).owner?.focus?.() } };
  const openPmenu = (b: HTMLElement, p: Preset) => {
    pmenu.innerHTML = `<button type="button" role="menuitem" data-pm="rename">Rename…</button><button type="button" role="menuitem" data-pm="update">Update from chart</button><button type="button" role="menuitem" class="warn" data-pm="delete">Delete…</button>`;
    (pmenu as any).owner = b; (pmenu as any).preset = p; pmenu.hidden = false;
    const r = b.getBoundingClientRect(), w = pmenu.offsetWidth;
    pmenu.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px'; pmenu.style.top = Math.min(r.bottom + 4, innerHeight - pmenu.offsetHeight - 8) + 'px';
    (pmenu.querySelector('button') as HTMLElement).focus();
  };
  pmenu.addEventListener('click', async (e: any) => {
    const a = e.target.closest('[data-pm]')?.dataset.pm, p = (pmenu as any).preset as Preset; if (!a || !p) return;
    pmenu.hidden = true; const ps = P()!;
    if (a === 'rename') await ps.rename(p); else if (a === 'update') await ps.update(p); else await ps.remove(p);
    render();
  });
  pmenu.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); closePmenu(); return }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const bs = [...pmenu.querySelectorAll<HTMLElement>('button')], k = bs.indexOf(document.activeElement as HTMLElement);
    e.preventDefault(); bs[(k + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus();
  });
  document.addEventListener('pointerdown', e => { if (!pmenu.hidden && !pmenu.contains(e.target as Node)) pmenu.hidden = true }, true);
  const byId = (id: string) => items.find(i => i.id === id)!;
  /* track guest: what the catalog does not list for the principal (live.ts lockRules); the base volume is not an item */
  function locked(i: MenuItem) {
    return i.kind !== 'Base' && !!ctx.M.locks?.item(i.kind === 'Flow' ? 'flow_indicator' : 'indicator', i.id);
  }
  let toastTimer: any = 0;
  const note = (text: string) => {
    toast.textContent = text; toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 1600);
  };
  const add = (i: MenuItem) => {
    if (i.na) return;                                          // listed for this instrument, never added
    // track guest (decision 1 of 2026-11-19): an indicator the principal does not hold opens the box (locked.ts)
    if (locked(i)) { askLocked({ kind:i.kind === 'Flow' ? 'flow_indicator' : 'indicator', id:i.id, name:i.name }); return }
    if (i.kind === 'Base') { if (volCtl.removed) volCtl.setRemoved(false); note(volCtl.removed ? `${i.name} could not be added` : `${i.name} is on the chart`) }
    else { const id = chartId(i), before = Ind.countOf(id); Ind.add(id); note(Ind.countOf(id) > before ? `${i.name} added` : `${i.name} could not be added`) }
    render();
    (list.querySelector(`.im-row[data-id="${CSS.escape(i.id)}"]`) as HTMLElement | null)?.focus({ preventScroll:true });
  };
  const showTip = (row: HTMLElement) => {
    const i = byId(row.dataset.id as string);
    if (!i.tip && !i.na) { hideTip(); return }
    tip.innerHTML = `<b>${esc(i.name)}</b>${i.na ? `<i class="na">${esc(i.why || NO_FLOW_WHY)}</i>` : ''}${esc(i.tip)}`;
    tip.hidden = false;
    const r = (row.querySelector('.nmt') as HTMLElement).getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    let l = r.left; if (l + w > innerWidth - 8) l = innerWidth - w - 8;
    let t = r.bottom + 6; if (t + h > innerHeight - 8) t = r.top - h - 6;
    tip.style.left = Math.max(8, l) + 'px'; tip.style.top = Math.max(8, t) + 'px';
  };
  const hideTip = () => { tip.hidden = true };
  const open = (o: boolean) => {
    dlg.hidden = !o; btn.setAttribute('aria-expanded', String(o)); hideTip();
    if (o) { query = ''; search.value = ''; render(); fitInView(dlg.querySelector('.im-box')); search.focus()
      const ps = P(); if (ps) { ps.onChange = () => { if (!dlg.hidden) render() }; ps.refresh() } }
    else { pmenu.hidden = true; btn.focus() }
  };

  btn.addEventListener('click', (e: Event) => { e.stopImmediatePropagation(); open(dlg.hidden) }, true);
  (dlg.querySelector('.im-x') as HTMLElement).onclick = () => open(false);
  dlg.addEventListener('pointerdown', (e: any) => { if (e.target === dlg) open(false) });   // the backdrop
  nav.addEventListener('click', (e: any) => {
    const b = e.target.closest('[data-g]'); if (!b || b.classList.contains('na')) return;
    const to = b.dataset.g, wasSpy = spyMode();
    query = ''; search.value = '';
    if (to === 'chart' || to === 'fav' || to === 'presets') { group = to; render(); list.scrollTop = 0; return }
    group = to;
    if (!wasSpy) render();                    // from a filtered view back to the full list
    mark(to); scrollToGroup(to);
  });
  list.addEventListener('scroll', spy, { passive:true });
  search.addEventListener('input', () => { query = search.value; render(); list.scrollTop = 0 });
  initResize(dlg.querySelector('.im-box') as HTMLElement, dlg.querySelector('.im-body') as HTMLElement);
  search.addEventListener('keydown', (e: KeyboardEvent) => {
    const first = list.querySelector('.im-row[data-id]:not(.na)') as HTMLElement | null;
    if (e.key === 'Enter' && first) { e.preventDefault(); add(byId(first.dataset.id as string)); search.focus() }
    else if (e.key === 'ArrowDown' && first) { e.preventDefault(); first.focus() }
  });
  list.addEventListener('click', (e: any) => {
    const ps = P(), pst = e.target.closest('[data-pstar]'), pm = e.target.closest('[data-pmenu]'), pr = e.target.closest('.im-row[data-preset]');
    if (ps && pst) { const p = presetOf(pst.dataset.pstar); if (p) ps.star(p); return }
    if (ps && pm) { const p = presetOf(pm.dataset.pmenu); if (p) openPmenu(pm, p); return }
    if (ps && pr) { const p = presetOf(pr.dataset.preset); if (p) { ps.add(p); render() } return }
    const s = e.target.closest('[data-star]');
    if (s) { const id = s.dataset.star; favs.has(id) ? favs.delete(id) : favs.add(id); saveFavs(); render(); return }
    const r = e.target.closest('.im-row[data-id]:not(.na)'); if (r) add(byId(r.dataset.id));
  });
  list.addEventListener('keydown', (e: any) => {
    const r = e.target.closest('.im-row[data-id]:not(.na),.im-row[data-preset]'); if (!r) return;
    if (e.key === 'Enter' || e.key === ' ') { if (e.target.closest('button')) return; e.preventDefault()
      if (r.dataset.preset) { const p = presetOf(r.dataset.preset); if (p) { P()?.add(p); render() } } else add(byId(r.dataset.id)) }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const all = [...list.querySelectorAll('.im-row[data-id]:not(.na),.im-row[data-preset]')] as HTMLElement[], k = all.indexOf(r);
      if (e.key === 'ArrowUp' && k === 0) search.focus(); else all[Math.max(0, Math.min(all.length - 1, k + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
    }
  });
  list.addEventListener('pointerover', (e: any) => {
    const n = e.target.closest('.im-row[data-id] .nm');
    n ? showTip(n.closest('.im-row')) : hideTip();
  });
  list.addEventListener('pointerleave', hideTip); list.addEventListener('scroll', hideTip, { passive:true });
  document.addEventListener('keydown', e => {
    if (dlg.hidden) return;
    if (e.key === 'Escape') { open(false); return }
    if (e.key === '/' && document.activeElement !== search && !(e.target as HTMLElement).closest?.('input,textarea,select')) { e.preventDefault(); search.focus() }
  });
  volCtl.onChange = () => { if (!dlg.hidden) render() };
  Ind.onChange = () => { if (!dlg.hidden) render() };
  return { dlg, items };
}

/* user 2026-11-01 (Opsi A): the box is resized by its right edge, its bottom edge and its bottom-right corner (a
   double-click on the corner fills the window, again restores it), and the group list by the divider beside it. The
   sizes are kept in the browser. The left edge stays where it is while the right side grows. */
function initResize(box: HTMLElement, body: HTMLElement) {
  const MIN_W = 560, MIN_H = 380, NAV_MIN = 140, NAV_MAX = 360;
  const read = (k: string) => { try { return JSON.parse(store.get(k) || 'null') } catch { return null } };
  const apply = (w: number, h: number) => {
    box.style.width = Math.round(Math.max(MIN_W, Math.min(innerWidth - 16, w))) + 'px';
    box.style.height = Math.round(Math.max(MIN_H, Math.min(innerHeight - 16, h))) + 'px';
  };
  const saved = read(SIZE_KEY);
  if (saved && saved.w && saved.h) apply(saved.w, saved.h);
  const navW = read(NAV_KEY);
  if (typeof navW === 'number') body.style.setProperty('--im-nav', Math.max(NAV_MIN, Math.min(NAV_MAX, navW)) + 'px');
  const shift = () => shiftOf(box);
  let before: { w: number; h: number; t: string } | null = null;
  const drag = (el: HTMLElement, onMove: (dx: number, dy: number, r0: DOMRect) => void, done: () => void) =>
    el.addEventListener('pointerdown', (e: PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId);
      const r0 = box.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
      const move = (ev: PointerEvent) => onMove(ev.clientX - x0, ev.clientY - y0, r0);
      const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); done() };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
    });
  const save = () => { const r = box.getBoundingClientRect(); store.set(SIZE_KEY, JSON.stringify({ w:r.width, h:r.height })) };
  /* the box is centred: growing by d moves both edges d/2, so it is shifted d/2 to keep its left and top edges */
  const resizeBy = (r0: DOMRect, dw: number, dh: number, t0: number[]) => {
    apply(r0.width + dw, r0.height + dh);
    const r = box.getBoundingClientRect();
    box.style.translate = `${t0[0] + (r.width - r0.width) / 2}px ${t0[1] + (r.height - r0.height) / 2}px`;
  };
  for (const [sel, wx, hy] of [['.im-rz-r', 1, 0], ['.im-rz-b', 0, 1], ['.im-rz-c', 1, 1]] as const) {
    const el = box.querySelector(sel) as HTMLElement; let t0 = [0, 0];
    el.addEventListener('pointerdown', () => { t0 = shift() }, true);
    drag(el, (dx, dy, r0) => resizeBy(r0, dx * wx, dy * hy, t0), save);
  }
  const corner = box.querySelector('.im-rz-c') as HTMLElement;
  const toggleFull = () => {
    if (before) { box.style.width = before.w + 'px'; box.style.height = before.h + 'px'; box.style.translate = before.t; before = null }
    else { const r = box.getBoundingClientRect(); before = { w:r.width, h:r.height, t:box.style.translate }; box.style.translate = ''; apply(innerWidth - 16, innerHeight - 16) }
    save();
  };
  corner.addEventListener('dblclick', toggleFull);
  corner.addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Enter') toggleFull() });
  const split = body.querySelector('.im-split') as HTMLElement; let n0 = 0;
  split.addEventListener('pointerdown', () => { n0 = (body.querySelector('.im-nav') as HTMLElement).getBoundingClientRect().width }, true);
  const setNav = (w: number) => { const v = Math.round(Math.max(NAV_MIN, Math.min(NAV_MAX, w))); body.style.setProperty('--im-nav', v + 'px'); store.set(NAV_KEY, String(v)) };
  drag(split, dx => setNav(n0 + dx), () => {});
  split.addEventListener('keydown', (e: KeyboardEvent) => {
    const w = (body.querySelector('.im-nav') as HTMLElement).getBoundingClientRect().width;
    if (e.key === 'ArrowLeft') setNav(w - 16); else if (e.key === 'ArrowRight') setNav(w + 16);
  });
}
