/* The interactive mockup of the refined old Screener (README.md). The look is this folder's; every rule (parameters,
   conditions, texts, checks, screening, sorting, CSV) is the page's own module, imported, on the dummy market. */
import * as St from '../../../../apps/edge-bff/screener/src/state.ts';
import * as En from '../../../../apps/edge-bff/screener/src/entries.ts';
import * as Fo from '../../../../apps/edge-bff/screener/src/forms.ts';
import * as Op from '../../../../apps/edge-bff/screener/src/operators.ts';
import * as Tf from '../../../../apps/edge-bff/screener/src/timeframes.ts';
import * as Cap from '../../../../apps/edge-bff/screener/src/cap-filter.ts';
import * as Tx from '../../../../apps/edge-bff/screener/src/texts.ts';
import * as Xc from '../../../../apps/edge-bff/screener/src/extra-columns.ts';
import { cellNote, cellText, kindOfCard, levelAtFlowDate, readsFlow } from '../../../../apps/edge-bff/screener/src/cell-text.ts';
import { flowControlHtml, paramFieldValue, paramTitle } from '../../../../apps/edge-bff/screener/src/param-fields.ts';
import { bindBrokerPick } from '../../../../apps/edge-bff/screener/src/broker-pick.ts';
import { csvText, metaOf } from '../../../../apps/edge-bff/screener/src/csv.ts';
import { esc, hue, nf, slug } from '../../../../apps/edge-bff/screener/src/format.ts';
import { universeView, hiddenCounts } from '../../../../apps/edge-bff/screener/src/universe-view.ts';
import { store } from '../../../../apps/edge-bff/screener/src/storage.ts';
import { orderRows, sortClick, sortMark } from '../../../../apps/edge-bff/shared/table-sort.ts';
import { onTimeframe } from '../../../../apps/edge-bff/shared/bar-words.ts';
import { listsLine } from '../../../../apps/edge-bff/screener/src/preview.ts';
import { bindPerf, perfPlot } from '../../../../apps/edge-bff/screener/src/layout/perf.ts';
import '../../../../apps/edge-bff/shared/focus-modality.ts';
import { engine } from './dummy.ts';
import FLOW from '../../../../apps/edge-bff/terminal/src/data/flowTexts.json';

const { S, ctx, ui } = St; type Card = Fo.Card; type Entry = En.Entry; type Row = St.Row;
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const boot = JSON.parse($('boot').textContent!);
ctx.catalog = boot.catalog; ctx.universe = boot.universe; ctx.entries = En.entriesOf(boot.catalog); ctx.byKey = new Map(ctx.entries.map(e => [e.key, e]));
const cat = ctx.catalog!, rowsU = ctx.universe!.rows, byTk = new Map(rowsU.map(r => [r.ticker, r]));
const eng = engine(cat.versions, cat.data), ED = cat.data.evaluation_date;
ctx.api = { run: async (r: any) => ({ body: eng.run(r.definition, r.options) }) } as any;
const LIM = (n: string) => cat.limits.find(l => l.name === n)?.value ?? 20, WMAX = LIM('within_max'), CMAX = LIM('max_conditions'), FMAX = LIM('max_metric_filters');
ctx.saved = store.get<any[]>('scrmock.saved', []); ctx.metrics = store.get<any[]>('scrmock.metrics', []); ctx.watch = new Set(store.get<string[]>('scrmock.watch', []));
const keepLists = () => { store.set('scrmock.saved', ctx.saved); store.set('scrmock.metrics', ctx.metrics); store.set('scrmock.watch', [...ctx.watch!]) };
const V = { tab: 'cond', hide: false, rename: false, detail: true, open: new Set<string>(), win: null as null | string, fav: new Set(store.get<string[]>('scrmock.fav', [])), fgrp: 'sector', fset: false, onlySec: true, addView: 'all', addQ: '', iq: '', fit: 13, fold: false, pcat: 'All', pexp: false, dv: 'why', cz: '', order: store.get<string[]>('scrmock.order', []) };

/* ---- small parts ---- */
// the page's own action icons (screener/src/icons.ts) stand in the sprite as a-<name> (build.mjs)
const lab = (i: string, t: string) => `${ic(i)}<span class="tx">${t}</span>`;
const ic = (n: string, c = '') => `<svg class="ic ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const xb = (l: string, a: string, c = '') => `<button type="button" class="iconbtn ${c}" data-a="${esc(a)}" aria-label="${esc(l)}" title="${esc(l)}">${ic('x')}</button>`;
const sw = (on: boolean, l: string, a: string) => `<button type="button" class="switch${on ? ' on' : ''}" role="switch" aria-checked="${on}" aria-label="${esc(l)}" data-a="${esc(a)}"></button>`;
const seg = (xs: [string, string][], on: string, l: string, a: string, c = 'sm') => `<div class="seg ${c}" role="group" aria-label="${esc(l)}">${xs.map(([k, t]) => `<button type="button" data-a="${esc(a + ':' + k)}"${k === on ? ' class="on"' : ''} aria-pressed="${k === on}">${esc(t)}</button>`).join('')}</div>`;
const srch = (ph: string, id: string, v = '', kbd = '') => `<label class="srch">${ic('search')}<input class="inp" type="text" id="${id}" placeholder="${ph}" aria-label="${ph}" value="${esc(v)}" autocomplete="off" spellcheck="false">${kbd ? `<kbd>${kbd}</kbd>` : ''}</label>`;
const optsH = (xs: [string, string, string?][], cur: string) => xs.map(([v, t, d]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}${d ? ` disabled title="${esc(d)}"` : ''}>${esc(t)}</option>`).join('');
const pl = (n: number, w: string) => `${nf(n)} ${w}${n === 1 ? '' : 's'}`;
const pctH = (v: number | null) => v == null ? '—' : `<span class="${+v.toFixed(2) > 0 ? 'up' : +v.toFixed(2) < 0 ? 'down' : ''}">${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}%</span>`;
const rp = (n: number | null) => { if (n == null) return '—'; const [d, u] = n >= 1e12 ? [1e12, 'T'] : n >= 1e9 ? [1e9, 'B'] : [1e6, 'M'], v = n / (d as number); return `Rp ${v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)}${u}` };
const tcase = (s: string) => /^[A-Z0-9 &.-]+$/.test(s) && s.length > 4 ? s.toLowerCase().replace(/-/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase()) : s;
const chev = '<svg class="ic" style="transform:rotate(180deg)" aria-hidden="true"><use href="#i-chevr"/></svg>';
/** draw a region again and keep the field in use, its cursor and the scroll places */
const keyOf = (e: Element) => e.id || e.tagName + [...e.attributes].filter(a => a.name.startsWith('data-') || a.name === 'aria-label').map(a => a.name + a.value).join('|');
function draw(host: HTMLElement, html: string) {
  const a = document.activeElement as HTMLInputElement | null, k = a && host.contains(a) ? keyOf(a) : null, sel = k && a && 'selectionStart' in a ? a.selectionStart : null;
  const sc = [...host.querySelectorAll('[data-sc]')].map(e => [(e as HTMLElement).dataset.sc, e.scrollTop, e.scrollLeft] as const);
  host.innerHTML = html;
  for (const [n, t, l] of sc) { const e = host.querySelector(`[data-sc="${n}"]`); if (e) { e.scrollTop = t; e.scrollLeft = l } }
  if (k) { const n = [...host.querySelectorAll<HTMLInputElement>('button,input,select,[tabindex]')].find(e => keyOf(e) === k); if (n) { n.focus({ preventScroll: true }); if (sel != null && n.type === 'text') n.setSelectionRange(sel, sel) } }
}
let toastT = 0, undoFn: (() => void) | null = null;
function toast(t: string, undo?: () => void) {
  const im = document.querySelector('.im-toast'); if (im && !undo) { im.textContent = t; im.classList.add('show') }
  else { $('toast').innerHTML = `<div class="toast" role="status"><span>${esc(t)}</span>${undo ? '<button type="button" data-a="undo">Undo</button>' : ''}</div>`; undoFn = undo || null }
  clearTimeout(toastT); toastT = window.setTimeout(() => { $('toast').innerHTML = ''; document.querySelector('.im-toast')?.classList.remove('show') }, undo ? 6000 : 2600);
}

/* ---- colours: a condition keeps its own while it lives ---- */
const colN = new Map<string, number>();
const colorOf = (id: string) => { if (!colN.has(id)) { const used = new Set(S.cards.filter(c => c.id !== id).map(c => colN.get(c.id))); let n = 0; while (used.has(n)) n++; colN.set(id, n) } return `var(--c${colN.get(id)! % 6 + 1})` };

/** the condition in words: the page's own rule text (forms.ts condRule) with its operators spelt out, then its settings by
    name (at most two; of an indicator with more, those changed from their default) */
const neg = (t: string) => t.replace(/(^|[\s(,–])-(?=\d)/g, '$1−');
const refT = (t: any): string | null => { if (!t) return null; if (t.kind === 'price') return 'Close'; if (t.kind === 'transform' && t.fn === 'lag') { const o = refT(t.of); return o && `${o} ${t.args.bars} sessions ago` }
  const e = t.kind === 'indicator' ? ctx.entries.find(x => x.key === t.indicator) : null; return e ? [e.short, ...(P => En.shownParams(e, P).map(q => P[q.key]))({ ...En.defaultParams(e), ...t.params } as any).filter(v => typeof v === 'number')].join(' ') : null };
const rawT = (t: any) => { const a = refT(t?.lhs), b = refT(t?.rhs), own = t?.rhs?.kind === 'transform' && t.rhs.fn === 'lag' && refT(t.rhs.of) === a; return a && b && (t.op === 'gt' || t.op === 'lt') ? `${a} ${t.op === 'gt' ? 'above' : 'below'} ${own ? `its own value ${t.rhs.args.bars} sessions ago` : b}` : null };
const twoOf = (e: Entry | undefined, c: Card) => { const f = !c.op && e ? Fo.optOf(e, c)?.form : ''; return f === 'state_instance' || f === 'event_instance' };
const ct = (e: Entry | undefined, c: Card, tf: string) => {
  if (c.raw) { const t = rawT(c.raw); if (t) return t }
  const u = tf === 'daily' ? 'day' : `${tf} bar`; let t = neg(Fo.condRule(e, c)).replace(/ · within (\d+)d$/, (_, n) => `, within ${n} ${u}${n === '1' ? '' : 's'}`).replace(' (event)', '');
  t = t.replace(/([−\d.,…]+) Rp B$/, 'Rp $1B').replace(/^(.*?)(?:^|\s)([−\d.,…]+)–([−\d.,…]+)(\D*)$/, (_, a, x, y, q) => { const w = /^[%×]$/.test(q.trim()) ? q.trim() : ''; return `${a ? a + ' ' : ''}between ${x}${w} and ${y}${q}` }).replace(/(^|\s)> (?=\S)/, '$1above ').replace(/(^|\s)< (?=\S)/, '$1below ').replace(/^Rp ([−\d.,…]+)B/, 'Rp $1B').replace(/^· /, '').replace(/^(\w+) \1 /i, '$1 ').replace(/\d{5,}/g, x => nf(Number(x)));
  t = t ? t[0].toUpperCase() + t.slice(1) : 'Detected'; if (tf !== 'daily') t = onTimeframe(t, tf);
  const ps = e && !c.raw ? En.shownParams(e, c.params, Fo.cardReads(e, c)) : [], two = twoOf(e, c), vs = (p: En.EntryParam) => two && c.second[p.key] !== c.params[p.key], ch = ps.filter(p => ps.length <= 2 && typeof c.params[p.key] === 'number' || vs(p) || !En.isDefP(p, c.params[p.key]));
  const set = ch.slice(0, 4).map(p => { const v = c.params[p.key]; return `${(p.label || p.key).replace(/ \([^)]*\)/g, '')} ${p.type === 'boolean' ? v ? 'on' : 'off' : neg(En.optionText(p, v)) + (vs(p) ? ` and ${neg(En.optionText(p, c.second[p.key]))}` : '')}` }).join(', ') + (ch.length > 4 ? `, and ${ch.length - 4} more` : '');
  return t + (set ? ` · ${set}` : '') + (tf !== 'daily' ? ` · ${tf} bars` : '') };

/* ---- the screen ---- */
const pending = () => !ctx.R || St.canonical(St.definitionOf()) !== ctx.R.defHash;
const check = (c: Card) => { const e = St.entryOf(c), errs = Fo.cardErrors(e, c, e?.flow ? Math.min(WMAX, En.flowSessions(e) ?? WMAX) : WMAX), old = S.errors[c.id] || {};
  for (const [k, v] of Object.entries(old)) if (k.startsWith('p!')) errs[k] = v;
  if (Object.keys(errs).length) S.errors[c.id] = errs; else delete S.errors[c.id] };
const blocked = () => { const bad = S.cards.find(c => c.on && S.errors[c.id]); if (bad) return `Fix the marked field in ${Fo.cardName(St.entryOf(bad), bad)} first.`; const n = St.activeCards().length; return n > CMAX ? `A screen takes at most ${CMAX} conditions. Switch off or remove ${n - CMAX}.` : '' };
function screenNow(silent = false) {
  const why = blocked(); if (why) { toast(why); const b = S.cards.find(c => S.errors[c.id]); if (b) { V.tab = 'cond'; V.open.add(b.id); all() } return }
  const def = St.definitionOf(), act = def.conditions.filter(c => c.enabled !== false), uv = universeView(rowsU, def.universe);
  ctx.refused = null; ctx.runError = null;
  try {
    const base = { defHash: St.canonical(def), def, name: S.name, eligible: uv.counts.eligible, listed: rowsU.length, staleHidden: 0, breakHidden: 0 };
    if (!act.length && uv.exact) ctx.R = { ...base, rows: uv.rows.map(St.rowOfUniverse), run: null };
    else { const run = eng.run(def); ctx.R = { ...base, rows: run.rows.map(r => act.length ? St.rowOfResult(r) : { ...St.rowOfResult(r), status: 'universe' as const }), run: act.length ? run : null, eligible: run.universe.eligible } }
  } catch (e: any) {
    const c = St.cardOfField(e.field); if (c) { ctx.refused = { id: c.id, message: e.message }; V.open.add(c.id) } else ctx.runError = e.message;
    toast(e.message); all(); return;
  }
  S.page = 1; S.sel.clear(); const w = document.querySelector('.tw'); if (w) w.scrollTop = 0;
  const s = shown(); if (!s.some(r => r.ticker === S.pick)) S.pick = s[0]?.ticker ?? null;
  Xc.extraKick(); all(); if (!silent) $('live').textContent = document.querySelector('.rs .big')?.textContent ?? '';
}
const tableCards = () => ctx.R?.def ? St.stateOfDefinition(ctx.R.def).cards.filter(c => c.on) : [];
const tfT = (c: Card) => Tf.cardTf(c, ctx.R?.def?.timeframe ?? 'daily');
const cellOf = (r: Row, id: string) => r.cells.find(x => x.id === id);
const sortVal = (r: Row, k: string): number | string | null => {
  if (k === 'sym') return r.ticker; if (k === 'last') return r.last; if (k === 'd1') return r.chg_1d_pct; if (k === 'adv') return r.adv20_idr; if (k === 'cap' || k === 'x:local:cap') return r.market_cap; if (k === 'match') return r.met;
  if (k === 'x:local:sector') return r.sector; if (k.startsWith('x:')) return Xc.extraSortKey(r.ticker, k.slice(2));
  const id = k.slice(2), c = tableCards().find(x => x.id === id), x = cellOf(r, id); if (!c || !x || x.status === 'na' || x.status === 'not_evaluated') return null;
  const kind = kindOfCard(c, St.entryOf(c)); return kind === 'event' ? x.bars_ago == null ? null : -x.bars_ago : kind === 'state' || x.value == null ? x.status === 'pass' ? 1 : 0 : x.value };
function shown(): Row[] {
  const R = ctx.R; if (!R) return []; const q = S.q.trim().toLowerCase();
  const rows = R.rows.filter(r => (r.status !== 'near' || S.nearMiss) && (!q || r.ticker.toLowerCase().includes(q) || (r.name || '').toLowerCase().includes(q)));
  const cmp = (a: Row, b: Row, { k, dir }: { k: string; dir: 1 | -1 }) => { const x = sortVal(a, k), y = sortVal(b, k); return x == null ? y == null ? 0 : 1 : y == null ? -1 : (typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)) * dir };
  const tie = (a: Row, b: Row) => (b.market_cap ?? 0) - (a.market_cap ?? 0) || a.ticker.localeCompare(b.ticker);
  const ord = (xs: Row[]) => orderRows(xs, S.sort.length ? S.sort as any : St.DEFAULT_SORT as any, cmp as any, tie);
  return [...ord(rows.filter(r => r.status !== 'near')), ...ord(rows.filter(r => r.status === 'near'))];
}
function load(def: any, name: string, source: St.Source, dirty = false) {
  const s = St.stateOfDefinition(def); colN.clear(); Object.assign(S, { universe: s.universe, cards: s.cards, logic: s.logic, atLeast: s.atLeast, timeframe: s.timeframe, name, source, dirty, errors: {}, sort: [] });
  s.cards.forEach(c => { colorOf(c.id); check(c) }); V.open.clear(); V.tab = 'cond'; ctx.refused = null; ctx.runError = null;
}
const edited = () => { S.dirty = true; ctx.refused = null };
Object.assign(ui, { markDirty: edited, refresh: () => all(), renderResults: () => results(), renderHeader: () => head(), renderConds: () => builder(), renderUniverse: () => bar(), schedule: () => {}, toast });

/* ---- header ---- */
const day = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
function head() {
  const p = pending(), why = blocked();
  draw($('head'), `<div class="hd-t"><h1>Market Screener</h1><p class="scn"><span>Screen</span>${V.rename ? `<input class="inp" id="rn" value="${esc(S.name)}" maxlength="60" aria-label="Screen name">` : `<button type="button" class="ttl" data-a="rename" title="${esc(S.name)}. Click to rename.">${esc(S.name)}</button>`}${kindPill()}</p></div><div class="actions">
<div class="pills"><span class="pill pos"><span class="dot"></span>Prices to ${day(ED)}</span><span class="pill warn"><span class="dot"></span>Broker data to ${day(cat.data.flow_through!)}</span></div>
<button type="button" class="btn go" data-a="add" aria-haspopup="dialog" aria-keyshortcuts="Alt+A">${ic('a-plus')}Add indicator</button><button type="button" class="btn" data-a="reset">${ic('a-reset')}Reset</button><button type="button" class="btn" data-a="save">${ic('a-save')}Save screen</button><button type="button" class="btn primary" data-a="menu:export" aria-haspopup="menu">${ic('a-export')}Export</button>
${p ? `<button type="button" class="btn primary sn${why ? '' : ' ready'}" data-a="screen" aria-keyshortcuts="Alt+S"${why ? ` title="${esc(why)}"` : ''}>${ic('a-play')}Screen now<kbd>Alt+S</kbd></button>` : `<button type="button" class="btn sn" disabled>${ic('check')}Up to date</button>`}</div>`);
  if (V.rename) { const i = $('rn') as HTMLInputElement; if (document.activeElement !== i) { i.focus(); i.select() } }
  const f = $('bl-run'); if (f) f.innerHTML = runH();
}
/** the preset's kind in its colour, as the page's title line has it */
const catOf = (k: string) => k === 'Bandarmology' ? 'Bandar' : k;
const kindPill = () => { const s = S.source, p = s?.kind === 'preset' ? St.presetOf(s.id) : null; return `<span class="pill cat c-${p ? p.category : 'My'}">${p ? 'Preset · ' + p.category : s?.kind === 'saved' ? 'My screen' : 'Custom screen'}${S.dirty && s ? ' · edited' : ''}</span>` };
/** Screen now again at the foot of the builder */
const runH = () => { const p = pending(), why = blocked(); return `<button type="button" class="btn primary${p && !why ? ' ready' : ''}" data-a="screen"${p ? '' : ' disabled'}>${ic(p ? 'a-play' : 'a-check')}${p ? 'Screen now' : 'Up to date'}</button><small class="${why ? 'bad' : ''}">${esc(p ? why || 'Runs the screen and updates the table · Alt+S' : 'Change a condition, preset or filter, then screen')}</small>` };

/* ---- filters and presets ---- */
const LISTS = { sector: ['sectors_in', 'sectors_out'], industry: ['industries_in', 'industries_out'], index: ['indices_in', 'indices_out'], group: ['groups_in', 'groups_out'] } as Record<string, [any, any]>;
const U = () => S.universe as any;
const lst = (k: string) => (U()[k] ||= []) as string[];
const gval = (k: string) => (cat.groupings.find(g => g.key === k)?.values ?? []) as { value: string; tickers: number }[];
const members = (kind: string) => cat.stock_lists.lists.filter((l: any) => l.kind === kind) as any[];
const choices = (g: string) => g === 'index' || g === 'group' ? members(g === 'index' ? 'INDEX' : 'KONGLO').map(l => ({ v: l.code, t: g === 'group' ? tcase(l.name) : l.name, n: l.tickers })) : gval(g).map(v => ({ v: v.value, t: v.value, n: v.tickers }));
const stOf = (g: string, v: string) => lst(LISTS[g][0]).includes(v) ? 'in' : lst(LISTS[g][1]).includes(v) ? 'out' : '';
const cycle = (g: string, v: string) => { const [i, o] = LISTS[g], st = stOf(g, v); U()[i] = lst(i).filter(x => x !== v); U()[o] = lst(o).filter(x => x !== v); if (!st) U()[i].push(v); else if (st === 'in') U()[o].push(v) };
const label = (g: string, none: string) => { const i = lst(LISTS[g][0]), o = lst(LISTS[g][1]), t = (v: string) => choices(g).find(c => c.v === v)?.t ?? v; return i.length ? t(i[0]) + (i.length > 1 ? ` +${i.length - 1}` : '') + (o.length ? `, not ${o.length}` : '') : o.length ? `Not ${t(o[0])}${o.length > 1 ? ` +${o.length - 1}` : ''}` : none };
const capL = () => { const v = Cap.capVal(S.universe.filters); return v === 'All' ? 'All sizes' : /^[A-Z][a-z]+$/.test(v) ? v + ' cap' : 'Cap ' + v };
const advL = (v = U().adv20_min_idr) => v ? `Value ≥ ${rp(v).replace(/\.0+(?=[TBM])|(\.\d*?)0+(?=[TBM])/, '$1')} a day` : 'Any value a day';
const mfs = () => S.universe.filters.filter(f => !Cap.isCapCard(f));
const F_GROUPS: [string, string, () => string][] = [['sector', 'Sectors', () => label('sector', '') || (U().include_unclassified ? 'Keeps unclassified' : '')], ['industry', 'Industries', () => label('industry', '')], ['index', 'Indices', () => label('index', '')], ['group', 'Groups (konglomerasi)', () => label('group', '')],
  ['liq', 'Liquidity and price', () => [U().adv20_min_idr ? advL() : '', U().price_min ? `price ≥ Rp ${nf(U().price_min)}` : '', U().min_history_bars ? `${nf(U().min_history_bars)} daily bars` : '', U().tickers?.length ? pl(U().tickers.length, 'chosen stock') : ''].filter(Boolean).join(', ')],
  ['cap', 'Market cap', () => capL() === 'All sizes' ? '' : capL()], ['metric', 'Metric filters', () => mfs().length ? pl(mfs().length, 'filter') : ''], ['quality', 'Stale stocks and price breaks', () => [U().traded_on_eval_date ? 'Stale hidden' : '', U().exclude_price_breaks ? 'Price breaks hidden' : ''].filter(Boolean).join(', ')]];
const moreN = () => ['industry', 'group', 'metric', 'quality'].filter(k => F_GROUPS.find(g => g[0] === k)![2]()).length + (U().price_min ? 1 : 0) + (U().min_history_bars ? 1 : 0) + (U().tickers?.length ? 1 : 0) + (U().include_unclassified ? 1 : 0);
const uDefault = () => St.canonical(St.definitionOf({ ...S, cards: [] }).universe) === St.canonical(St.definitionOf({ universe: St.freshUniverse(), cards: [], logic: 'all', atLeast: 2 }).universe);
const count = () => { const v = universeView(rowsU, St.definitionOf().universe); return `${v.exact ? '' : 'up to '}<b>${nf(v.counts.eligible)}</b> of ${nf(rowsU.length)} stocks` };
const usable = cat.presets.filter(p => p.availability === 'AVAILABLE').sort((a, b) => Number(b.category === 'Bandarmology') - Number(a.category === 'Bandarmology')), noData = cat.presets.filter(p => p.availability !== 'AVAILABLE');
const NA = (): [string, [string, string][]][] => { const by = new Map<string, { g: string; r: string; n: string[] }>(); for (const e of ctx.entries) { if (e.available) continue; const k = e.group + '|' + e.reason; if (!by.has(k)) by.set(k, { g: e.group, r: e.reason || 'No data yet.', n: [] }); by.get(k)!.n.push(e.label) }
  return [['Filters', NODATA.map(([x, y]) => [x, y[0].toUpperCase() + y.slice(1) + '.'])], ['Indicators', [...by.values()].map(x => [`${SEC.find(s => s[0] === x.g)?.[1] ?? x.g}: ${pl(x.n.length, 'indicator')}`, `${x.r} (${x.n.slice(0, 5).join(', ')}${x.n.length > 5 ? ', …' : ''})`])], ['Presets', [[pl(noData.length, 'preset'), noData.map(p => p.name).join(', ') + '.']]]] };
/** the filters in use as small circles: a click opens the filter; the two dashed ones switch on at once */
function circles() {
  const u = U(), hc = hiddenCounts(rowsU), o = (k: string, t: string, full: string, on = true, a = 'more:' + k) => `<button type="button" class="fcn${on ? '' : ' off'}" data-a="${a}" title="${esc(full)}" aria-label="${esc(full)}">${t}</button>`;
  return [label('sector', '') && o('sector', 'Sec', 'Sector: ' + label('sector', '')), label('industry', '') && o('industry', 'Ind', 'Industry: ' + label('industry', '')), label('index', '') && o('index', 'Idx', 'Index: ' + label('index', '')), label('group', '') && o('group', 'Grp', 'Group: ' + label('group', '')),
    u.adv20_min_idr && o('liq', 'Rp', `Liquidity: ${advL()}`), u.price_min && o('liq', 'Px', `Price: at least Rp ${nf(u.price_min)}`), u.min_history_bars && o('liq', 'Hist', `History: at least ${nf(u.min_history_bars)} daily bars`), u.tickers?.length && o('liq', 'Tkr', `Only ${pl(u.tickers.length, 'chosen stock')}`), capL() !== 'All sizes' && o('cap', 'Cap', 'Market cap: ' + capL()), ...mfs().map((f, i) => o('metric', 'F' + (i + 1), 'Metric filter: ' + Fo.condText(St.entryOf(f), f, 'daily'))),
    o('quality', 'Trd', u.traded_on_eval_date ? `Traded on ${day(ED)}: hides ${pl(hc.stale, 'stock')}. Click to show them.` : `Stocks without a trade on ${day(ED)} are shown with a remark. Click to hide ${pl(hc.stale, 'stock')}.`, !!u.traded_on_eval_date, 'uq:traded_on_eval_date'), o('quality', 'Brk', u.exclude_price_breaks ? `Price breaks: hides ${pl(hc.breaks, 'stock')}. Click to show them.` : `Stocks with a price break are shown with a remark. Click to hide ${pl(hc.breaks, 'stock')}.`, !!u.exclude_price_breaks, 'uq:exclude_price_breaks')].filter(Boolean).join('');
}
const CATS = ['All', 'Bandarmology', 'Technical', 'Fundamental', 'Combined', 'My screens'];
function bar() {
  const src = S.source, cur = src?.kind === 'preset' ? src.id : src?.kind === 'saved' ? src.item_id : '', n = moreN(), P = src?.kind === 'preset' ? St.presetOf(src.id) : null;
  const F: [string, string, string, boolean][] = [['Index', label('index', 'All'), 'index', !!label('index', '')], ['Sector', label('sector', 'All'), 'sector', !!label('sector', '')], ['Market cap', capL() === 'All sizes' ? 'All' : capL(), 'cap', capL() !== 'All sizes'], ['Liquidity', U().adv20_min_idr ? advL().replace(/^Value | a day$/g, '') : 'Any', 'adv', !!U().adv20_min_idr], ['Timeframe', Tf.tfName(S.timeframe), 'tf', S.timeframe !== 'daily']];
  const fold = `<button type="button" class="iconbtn fd" data-a="fold" aria-expanded="${!V.fold}" aria-label="${V.fold ? 'Show' : 'Fold'} the filters and presets" title="${V.fold ? 'Show' : 'Fold'} the filters and presets">${V.fold ? ic('chev') : '<svg class="ic" style="transform:rotate(180deg)" aria-hidden="true"><use href="#i-chev"/></svg>'}</button>`;
  $('bar').classList.toggle('folded', V.fold);
  if (V.fold) return draw($('bar'), `<div class="r"><button type="button" class="sumr" data-a="fold" title="Show the filters and presets"><span class="lb">Filters</span>${F.map(([l, v, , on]) => `<span class="${on ? 'on' : ''}">${l} <b>${esc(v)}</b></span>`).join('')}${P ? `<span class="on">${ic('a-star')}<b>${esc(P.name)}</b></span>` : ''}</button><span class="n" id="cnt">${count()}</span>${fold}</div>`);
  const chip = (id: string, name: string, title: string, nn: number | null, act: string, x = '', no = '') => `<span class="pcx${id === cur ? ' on' : ''}${no ? ' no' : ''}"><button type="button" class="btn pc${id === cur ? ' on' : ''}" aria-pressed="${id === cur}"${no ? ' disabled' : ` data-a="${act}:${id}"`} title="${esc(no ? `${title}\n${no}` : title)}">${ic(id === cur ? 'a-check' : 'a-plus')}${esc(name)}<i class="${nn ? 'ok' : ''}">${nn == null ? '–' : nf(nn)}</i></button>${x}</span>`;
  let xs = cat.presets.filter(p => V.pcat === 'All' || p.category === V.pcat); xs = [...xs].sort((x, y) => Number(y.availability === 'AVAILABLE') - Number(x.availability === 'AVAILABLE') || CATS.indexOf(x.category) - CATS.indexOf(y.category)); if (pfirst && cur === pfirst) xs = [...xs].sort((x, y) => Number(y.id === cur) - Number(x.id === cur));
  const sv = ctx.saved as any[], list = V.pcat === 'My screens' ? sv.map(s => chip(s.item_id, s.name, `Saved ${s.when}`, countOf(s), 'opens', `<button type="button" class="iconbtn" data-a="dups:${s.item_id}" aria-label="Duplicate ${esc(s.name)}" title="Duplicate ${esc(s.name)}">${ic('a-dup')}</button>${xb('Delete ' + s.name, 'dels:' + s.item_id)}`)).join('') || '<span class="nt">No saved screens yet. Build a screen, then press Save screen.</span>'
    : xs.map(p => p.availability === 'AVAILABLE' ? chip(p.id, p.name, p.why, p.match_count!, 'preset') : chip(p.id, p.name, p.why, null, '', '', 'Not available yet: its data is not loaded.')).join('');
  draw($('bar'), `<div class="r"><span class="lb">Filters</span><div class="fl">${F.map(([l, v, m, on]) => `<button type="button" class="btn${on ? ' set' : ''}" data-a="menu:${m}" aria-haspopup="menu" aria-expanded="false"><span class="k">${l}</span><b>${esc(v)}</b>${ic('chev')}</button>`).join('')}<button type="button" class="btn" data-a="more" aria-haspopup="dialog">${ic('filter')}More filters${n ? ` <span class="cnt">${n}</span>` : ''}</button></div>${fold}</div>
<div class="r act"><span class="lb">Active</span><div class="fl">${circles()}${uDefault() ? '' : `<button type="button" class="btn ghost sm" data-a="ureset" title="Back to the default filters">${ic('a-reset')}Reset filters</button>`}</div><button type="button" class="btn ghost sm" data-a="menu:na" aria-haspopup="dialog">Not available yet <span class="cnt g">${NA().reduce((s, g) => s + g[1].length, 0)}</span></button><span class="n" id="cnt">${count()}</span></div>
<div class="r r2${V.pexp ? ' open' : ' clip'}"><span class="lb">Presets</span>${seg(CATS.map(c => [c, catOf(c) + (c === 'My screens' && sv.length ? ` ${sv.length}` : '')] as [string, string]), V.pcat, 'Preset category', 'pcat')}<div class="fl" id="pfl">${list}</div><button type="button" class="iconbtn fd" data-a="pexp" id="pmore" aria-expanded="${V.pexp}" aria-label="${V.pexp ? 'Show fewer presets' : 'Show all presets'}" title="${V.pexp ? 'Show fewer presets' : 'Show all presets'}">${V.pexp ? '<svg class="ic" style="transform:rotate(180deg)" aria-hidden="true"><use href="#i-chev"/></svg>' : ic('chev')}</button></div>
${P ? `<div class="why c-${P.category}"><b>${esc(P.name)}</b> · ${esc(P.why)}</div>` : ''}`);
  const h = $('pfl'), on = h.querySelector<HTMLElement>('.pcx.on'); if (!V.pexp && P && on && on.offsetTop - h.offsetTop > 8 && pfirst !== cur) { pfirst = cur; bar() }
}
const cntOf = new Map<string, number | null>();
/** how many stocks a saved screen matches now */
const countOf = (s: any) => { const k = St.canonical(s.definition); if (!cntOf.has(k)) { let n: number | null = null; try { n = eng.run(s.definition).match_count } catch { /* no count */ } cntOf.set(k, n) } return cntOf.get(k)! };
let pfirst = '';

/* ---- builder ---- */
const tw = (c: Card, t: string) => onTimeframe(t, Tf.cardTf(c));
const errH = (c: Card, ...ks: string[]) => ks.map(k => `<span class="ferr" role="alert" data-er="${esc(k)}">${esc(tw(c, S.errors[c.id]?.[k] || ''))}</span>`).join('');
const inv = (c: Card, k: string) => S.errors[c.id]?.[k] ? ' aria-invalid="true"' : '';
/** a number field in the current Screener's format */
const nin = (c: Card, k: string, v: any, l: string, a = '') => `<input class="inp" type="number" step="any" data-c="${c.id}" data-k="${k}" value="${esc(v)}" aria-label="${esc(l)}" ${a}${inv(c, k)}>`;
const unit = (t: string) => t ? `<span class="unit">${esc(t)}</span>` : '';
function pfield(e: Entry, c: Card, p: En.EntryParam, second = false) {
  const v = second ? c.second[p.key] : c.params[p.key], k = (second ? '2.' : '') + p.key, at = second ? 'data-p2' : 'data-p', er = S.errors[c.id]?.['p!' + k] || S.errors[c.id]?.[k] || '', name = tw(c, (second ? '2nd ' : '') + (p.label || p.key));
  const f = En.isFlowType(p) ? flowControlHtml(p, v, `data-c="${c.id}" ${at}="${esc(p.key)}"`, name, er || paramTitle(p, p.default), !!er)
    : p.options ? `<select class="sel" data-c="${c.id}" ${at}="${esc(p.key)}">${p.options.map(x => `<option value="${esc(x)}"${String(x) === String(v) ? ' selected' : ''}>${esc(En.optionText(p, x))}</option>`).join('')}</select>`
    : p.type === 'boolean' ? `<select class="sel" data-c="${c.id}" ${at}="${esc(p.key)}">${optsH([['true', 'Yes'], ['false', 'No']], String(v))}</select>`
    : `<input class="inp" type="number" ${p.min != null ? `min="${p.min}"` : ''} ${p.max != null ? `max="${p.max}"` : ''} step="${(p as any).step ?? ((p as any).integer ? 1 : 'any')}" data-c="${c.id}" ${at}="${esc(p.key)}" value="${esc(v)}" title="${esc(En.rangeText(p))}"${er ? ' aria-invalid="true"' : ''}>`;
  const wd = En.isFlowType(p) || (p.options && Math.max(...p.options.map(x => En.optionText(p, x).length)) > 9);
  const tag = p.type === 'multi' || p.type === 'brokers' ? 'div' : 'label', d = p.type === 'boolean' ? (p.default ? 'Yes' : 'No') : En.optionText(p, p.default);
  return `<${tag} class="pf${En.isDefP(p, v) ? '' : ' chg'}${wd ? ' wd' : ''}" data-pf="${esc(k)}"><span>${esc(name)}</span>${f}<small data-d="${esc(`${Fo.defaultOffered(e) ? 'default' : 'opens at'} ${d}`)}">${er ? `<b class="down">${esc(tw(c, er))}</b>` : esc(`${Fo.defaultOffered(e) ? 'default' : 'opens at'} ${d}`)}</small></${tag}>`;
}
/** the operator's fields ("Operator…"), as the current add window lays them out */
function opPanel(e: Entry, c: Card) {
  const ops = e.ops!, op = c.op!, P = c.params, m = op.measure === 'none' ? undefined : Op.measureOf(ops, op.measure), t = Op.testOf(ops, op.test), sig = Op.isSignal(e), wu = Tf.withinUnit(Tf.cardTf(c));
  const s = (f: string, l: string, xs: [string, string][], cur: string) => `<label class="ol${Math.max(0, ...xs.map(x => x[1].length)) > 11 ? ' wd' : ''}"><span>${esc(tw(c, l))}</span><select class="sel" data-c="${c.id}" data-o="${f}"${inv(c, 'o.' + f)}>${optsH(xs.map(([a, b]) => [a, tw(c, b)]), cur)}</select></label>`;
  const n = (f: string, l: string, v: any, u: string, a = '') => `<label class="ol"><span>${esc(l)}</span><span class="vrow"><input class="inp" type="number" step="any" data-c="${c.id}" data-o="${f}" value="${esc(Number.isNaN(v) ? '' : v)}" ${a}${inv(c, 'o.' + f)}>${unit(u)}</span></label>`;
  const outs = Op.seriesList(e, P).filter(x => x.drawn || x.key === op.output), nMax = Op.fieldMax(ops, e, op, 'n', WMAX, P) ?? WMAX; let h = '';
  if (Op.seriesList(e, P).filter(x => !x.ref).length > 1) h += s('output', 'Line', outs.map(x => [x.key, x.label]), op.output);
  if (!sig) h += s('measure', 'Measure', [...(Op.plainOffered(ops, e, op.output, P) ? [['none', 'The value itself'] as [string, string]] : []), ...Op.measuresFor(ops, e, op.output, P).map(x => [x.fn, x.label] as [string, string])], op.measure);
  for (const a of m?.args || []) h += (a as any).options ? `<label class="ol"><span>${esc(a.label || a.key)}</span><select class="sel" data-c="${c.id}" data-oa="${esc(a.key)}">${(a as any).options.map((x: any) => `<option value="${esc(x)}"${String(x) === String(op.margs[a.key]) ? ' selected' : ''}>${esc(En.optionText(a as any, x))}</option>`).join('')}</select></label>`
    : `<label class="ol"><span>${esc(a.label || a.key)}</span><span class="vrow"><input class="inp" type="number" step="1" min="${(a as any).min ?? 1}" data-c="${c.id}" data-oa="${esc(a.key)}" value="${esc(Number.isNaN(op.margs[a.key] as any) ? '' : op.margs[a.key])}"${inv(c, 'o.a.' + a.key)}></span></label>`;
  if (m?.second) h += s('by', 'Compared with', Op.secondOptions(e, op.output, P).map(x => [x.key, x.label]), op.by);
  h += s('test', sig ? 'Detected' : 'Check', Op.testsFor(ops, e, op, P).map(x => [x.key, x.label]), op.test);
  if (t && !sig) { const u = Op.opFieldUnit(ops, e, op, P), two = op.cmp === 'between' || op.cmp === 'outside'; h += s('cmp', 'Condition', Op.opsFor(e, op, t, P).map(x => [x, Op.OP_WORDS[x] || x]), op.cmp) + (two ? `<div class="ol wd"><span>Range</span><span class="vrow"><input class="inp" type="number" step="any" data-c="${c.id}" data-o="value" value="${esc(op.value)}" aria-label="From"${inv(c, 'o.value')}>${unit('–')}<input class="inp" type="number" step="any" data-c="${c.id}" data-o="value2" value="${esc(op.value2)}" aria-label="To"${inv(c, 'o.value2')}>${unit(u)}</span></div>` : n('value', 'Value', op.value, u)) }
  if (t?.count) h += n('k', 'On at least', op.k, wu, 'min="1"');
  if (t && (t.within || t.length)) h += n('n', t.count ? 'Of the last' : t.within ? 'Within' : t.key === 'streak' ? 'In a row' : 'In the last', op.n, wu, `min="1" max="${nMax}"`);
  const er = Object.entries(S.errors[c.id] || {}).filter(([k]) => k.startsWith('o.')).map(x => x[1]);
  return `<div class="opp">${h}</div><span class="ferr" role="alert" data-er="o">${esc(er.join(' '))}</span>`;
}
/** the timeframe of a condition: a choice, or Daily with a lock and its reason */
const tfSel = (c: Card) => { const d = Tf.dailyOnlyOf(c), tf = Tf.cardTf(c); return d ? `<span class="tfx" title="${esc(`This condition reads ${d.why}, so it reads the daily bars.`)}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7.5h8v5.5H4zM5.5 7.5V5.5a2.5 2.5 0 0 1 5 0v2"/></svg>Daily</span>` : `<select class="sel tfs" data-c="${c.id}" data-k="tf" aria-label="Timeframe" title="The bars this condition reads">${optsH(Tf.offered().map(t => [t, Tf.tfName(t)]), tf)}</select>` };
const condSel = (e: Entry, c: Card) => `<select class="sel" data-c="${c.id}" data-k="op" aria-label="Condition">${optsH([...e.opts.map(x => [x.key, tw(c, x.label) + (x.disabled ? ' (not offered)' : ''), x.disabled || ''] as [string, string, string]), ...(Op.offersOperators(e.ops, e) ? [['operator', 'Operator…', ''] as [string, string, string]] : [])], c.op ? 'operator' : c.opt!)}</select>`;
/** the condition's own numbers */
function valsH(e: Entry, c: Card) {
  const o = Fo.optOf(e, c), wu = Tf.withinUnit(Tf.cardTf(c)); let v = ''; if (!o) return v;
  if (o.value === 'input' && o.form !== 'gap') v += `<div class="vrow">${nin(c, 'value', c.value, o.between ? 'From' : 'Value')}${o.between ? unit('–') + nin(c, 'value2', c.value2, 'To') : ''}${unit(Fo.displayUnit(o.unit))}</div>${errH(c, 'value', 'value2')}`;
  if (o.pick) v += `<div class="vrow">${flowControlHtml(o.pick, c.pick, `data-c="${c.id}" data-k="pick"`, o.pick.label || o.pick.key, '', !!S.errors[c.id]?.pick)}</div>${errH(c, 'pick')}`;
  if (o.form === 'gap') { const [a, u, n] = Fo.gapFields(e, c); v += `<div class="vrow">${unit(a.label)}${nin(c, 'value', a.v, a.label)}<select class="sel" data-c="${c.id}" data-k="gapUnit" aria-label="${esc(u.label)}">${optsH(u.options!.map(x => [x.v, x.t]), String(u.v))}</select></div>${errH(c, 'value', 'gapUnit')}${n ? `<div class="vrow">${unit(n.label)}${nin(c, 'gapN', n.v, n.label, `min="${n.min}" max="${n.max}"`)}${unit(tw(c, n.unit))}</div>${errH(c, 'gapN')}` : ''}` }
  if (o.within) v += `<div class="vrow">${unit('within')}${nin(c, 'within', c.within, 'Within ' + wu, `min="1" max="${e.flow ? Math.min(WMAX, En.flowSessions(e)!) : WMAX}"`)}${unit(wu)}</div>${errH(c, 'within')}`;
  return v;
}
function editor(e: Entry, c: Card) {
  const o = c.op ? undefined : Fo.optOf(e, c), cus = Fo.isCustom(e, c) || S.open.has(c.id) || !!S.errors[c.id]?.op, two = o && (o.form === 'state_instance' || o.form === 'event_instance'), reads = Fo.cardReads(e, c), tf = Tf.cardTf(c), only = Tf.dailyOnlyOf(c), wu = Tf.withinUnit(tf);
  const mode = !e.params.length ? '' : !Fo.defaultOffered(e) ? `<div class="l"><span>Settings</span><span class="fx">Custom</span></div>` : `<div class="l"><span>Settings</span>${seg([['d', 'Default'], ['c', 'Custom']], cus ? 'c' : 'd', 'Settings', 'mode:' + c.id)}</div>`;
  const grid = e.params.length && (cus || two) ? `<div class="pgrid">${En.shownParams(e, c.params, reads).map(p => pfield(e, c, p)).join('')}${two ? En.shownParams(e, c.second, reads).map(p => pfield(e, c, p, true)).join('') : ''}</div><div class="mm">${c.metric ? `<span class="pill">${esc(c.metric.name)}</span>` : ''}<button type="button" class="btn ghost sm" data-a="savem:${c.id}">${ic('a-star')}Save as My metric</button></div>` : '';
  const cond = condSel(e, c);
  let v = '';
  if (S.errors[c.id]?.op) v = errH(c, 'op');
  if (c.op) v = opPanel(e, c); else v += valsH(e, c);
  return `<div class="ed">${only && tf === 'daily' ? `<p class="nt">Daily only: it reads ${esc(only.why)}.</p>` : ''}${mode}${grid}${cond}${v}${levelAtFlowDate(c, e) ? `<p class="nt">${esc(Tx.levelAsOfText(cat.data))}</p>` : ''}</div>`;
}
const pendCls = (c: Card) => !c.on || pending() ? ' q' : '';
const passed = (c: Card) => { const s = pending() ? null : ctx.R?.run?.conditions.find((x: any) => x.id === c.id); return !c.on ? 'Off: not used by this screen' : s ? `<b>${nf(s.passed)}</b> of ${nf(s.exhaustive ? ctx.R!.eligible : s.evaluated)} pass` : 'Press Screen now to count the stocks' };
function cardH(c: Card) {
  const e = St.entryOf(c), n = Fo.cardName(e, c), op = V.open.has(c.id) || !!S.errors[c.id], sd = Tx.sideOf(e);
  return `<div class="cd${op ? ' op' : ''}${c.on ? '' : ' off'}" data-card="${c.id}"><i class="sq" style="background:${colorOf(c.id)}"></i><button type="button" class="nm" data-a="card:${c.id}" aria-expanded="${op}" title="${esc(tw(c, e?.desc || ''))}">${esc(n)}${sd ? ` <em class="sd ${sd.side}">${esc(sd.word)}</em>` : ''}</button>${e && !c.raw ? tfSel(c) : `<span class="tfx">${Tf.tfName(Tf.cardTf(c))}</span>`}${sw(c.on, 'Use ' + n, 'on:' + c.id)}${xb('Remove ' + n, 'del:' + c.id)}<span class="sm" data-sum>${esc(ct(e, c, Tf.cardTf(c)))}</span>${op ? e && !c.raw ? editor(e, c) : '<div class="ed"><p class="nt">This rule came with the preset. It can be switched off or removed, but its numbers cannot be changed here.</p></div>' : ''}${ctx.refused?.id === c.id ? `<span class="ferr full" role="alert">${esc(ctx.refused.message)}</span>` : ''}<span class="ps${pendCls(c)}">${passed(c)}</span></div>`;
}
const QUICK = ['I13', 'I15', 'I06', 'I09', 'I27', 'I37', 'hi52', 'bandar'];
function builder() {
  const act = St.activeCards().length, host = $('bld'); host.classList.toggle('rail', V.hide); $('g3').classList.toggle('nob', V.hide);
  if (V.hide) return draw(host, `<button type="button" class="iconbtn" data-a="hide" aria-label="Show the builder" title="Show the builder">${ic('chevr')}</button><span class="vt">${esc(S.name)} · ${pl(act, 'condition')}</span>`);
  const tab = (k: string, t: string, n: number) => `<button type="button" role="tab" data-a="tab:${k}" class="${V.tab === k ? 'on' : ''}" aria-selected="${V.tab === k}">${t}${n ? `<span class="cnt">${n}</span>` : ''}</button>`;
  let b = '';
  if (V.tab === 'cond') b = `<div class="mt"><span>Match</span>${seg([['all', 'All'], ['any', 'Any'], ['at_least', 'At least']], S.logic, 'How conditions combine', 'logic')}${S.cards.length ? `<button type="button" class="btn ghost sm" data-a="clear">Clear</button>` : ''}</div>${S.logic === 'at_least' ? `<div class="mt al"><span class="vrow"><input class="inp" type="number" min="1" max="${Math.max(1, act)}" step="1" id="atl" value="${S.atLeast}" aria-label="At least this many conditions">${unit(`of ${pl(act, 'condition')} must pass`)}</span></div>` : ''}
<button type="button" class="srch addb" data-a="add" aria-haspopup="dialog">${ic('search')}<span class="inp">Add an indicator</span><kbd>/</kbd></button>
<div class="scr" id="condList" data-sc="c">${S.cards.length ? S.cards.map(cardH).join('') + `<button type="button" class="btn addi" data-a="add" aria-haspopup="dialog">${ic('a-plus')}Add indicator</button>` : `<div class="none"><p>No conditions yet. Pick a preset above, or start with one of these:</p><div class="wrp">${QUICK.map(k => ctx.byKey.get(k)).filter(e => e?.available).map(e => `<button type="button" class="btn pc" data-a="quick:${e!.key}">${ic('a-plus')}${esc(e!.label.length > 22 ? shortOf(e!) || e!.label : e!.label)}</button>`).join('')}</div></div>`}</div>`;
  const it = (id: string, name: string, sub: string, open: string, del: string, w: string, dup = '') => `<div class="itm"><div><b title="${esc(name)}">${esc(name)}</b><small>${esc(sub)}</small></div><button type="button" class="btn sm" data-a="${open}:${esc(id)}">${w}</button>${dup ? `<button type="button" class="iconbtn" data-a="${dup}:${esc(id)}" aria-label="Duplicate ${esc(name)}" title="Duplicate ${esc(name)}">${ic('a-dup')}</button>` : ''}${xb('Delete ' + name, `${del}:${id}`)}</div>`;
  if (V.tab === 'metrics') b = `<div class="scr" data-sc="m">${ctx.metrics!.length ? ctx.metrics!.map((m: any) => it(m.item_id, m.name, metricSub(m), 'addm', 'delm', 'Add')).join('') : '<div class="none"><p>No metrics saved yet. Open a condition, choose Custom, change its numbers, then press Save as My metric.</p></div>'}</div>`;
  if (V.tab === 'saved') b = `<div class="scr" data-sc="s">${ctx.saved!.length ? ctx.saved!.map((x: any) => it(x.item_id, x.name, `${pl(x.definition.conditions.filter((c: any) => c.enabled !== false).length, 'condition')}, saved ${x.when}`, 'opens', 'dels', 'Open', 'dups')).join('') : '<div class="none"><p>No screens saved yet. Build a screen, then press Save screen.</p></div>'}</div>`;
  draw(host, `<div class="bl-h"><span class="bic">${ic('filter')}</span><b>Screen builder</b><button type="button" class="iconbtn" data-a="hide" aria-label="Hide the builder" title="Hide the builder">${chev}</button></div><div class="tabs" role="tablist">${tab('cond', 'Conditions', act)}${tab('metrics', 'My metrics', ctx.metrics!.length)}${tab('saved', 'Saved', ctx.saved!.length)}</div>${b}<div class="bl-f" id="bl-run">${runH()}</div>`);
}
const metricSub = (m: any) => { const e = ctx.byKey.get(m.entry); return e ? `${e.label}: ${En.shownParams(e, m.params).map(p => `${p.label || p.key} ${En.optionText(p, m.params[p.key])}`).join(', ')}` : '' };
/** while a number is typed: the card's words, marks and errors, without drawing its fields again */
function lite(c: Card) {
  const e = St.entryOf(c)!, er = S.errors[c.id] || {};
  for (const el of document.querySelectorAll(`[data-card="${c.id}"]`)) {
  const sm = el.querySelector('[data-sum]'), ps = el.querySelector('.ps'), nm = el.querySelector('.cd>.nm'); if (sm) sm.textContent = ct(e, c, Tf.cardTf(c)); if (ps) { ps.innerHTML = passed(c); ps.className = 'ps' + pendCls(c) } if (nm) nm.firstChild!.textContent = Fo.cardName(e, c);
  el.querySelectorAll<HTMLElement>('[data-pf]').forEach(x => { const k = x.dataset.pf!, s2 = k.startsWith('2.'), p = e.params.find(q => q.key === (s2 ? k.slice(2) : k)); if (!p) return; const m = er['p!' + k] || er[k]; x.classList.toggle('chg', !En.isDefP(p, (s2 ? c.second : c.params)[p.key])); const s = x.querySelector('small')!; s.innerHTML = m ? `<b class="down">${esc(tw(c, m))}</b>` : esc(s.dataset.d) });
  el.querySelectorAll<HTMLElement>('[data-er]').forEach(x => { const k = x.dataset.er!; x.textContent = tw(c, k === 'o' ? Object.entries(er).filter(([q]) => q.startsWith('o.')).map(q => q[1]).join(' ') : er[k] || '') });
  el.querySelectorAll<HTMLInputElement>('input[type=number]').forEach(i => { const d = i.dataset, k = d.k || (d.p ? d.p : d.p2 ? '2.' + d.p2 : d.o ? 'o.' + d.o : d.oa ? 'o.a.' + d.oa : ''); er[k] || er['p!' + k] ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid') });
  const g = el.querySelectorAll('.ed .seg button'), cus = Fo.isCustom(e, c) || S.open.has(c.id); g.forEach((b, i) => { b.classList.toggle('on', !!i === cus); b.setAttribute('aria-pressed', String(!!i === cus)) });
  }
  if (!drafts.has(c.id)) { head(); staleBar() }
}
const shortOf = (e: Entry) => e.short.length > 12 || /^[A-Z]{1,2}\d+$|_/.test(e.short) || e.short.toLowerCase() === e.label.toLowerCase() ? '' : e.short;
function field(el: HTMLInputElement | HTMLSelectElement, typing: boolean) {
  const d = el.dataset, c = S.cards.find(x => x.id === d.c) ?? drafts.get(d.c!); if (!c) return; const own = drafts.has(c.id), edited_ = () => { if (!own) edited() }, all_ = () => own ? drawAdd() : (all(), popK.startsWith('hc:') && drawPop()); const e = St.entryOf(c)!, num = (x: string) => x.trim() === '' ? '' : Number(x), done = (l = typing) => { check(c); edited_(); l ? lite(c) : all_() };
  if (d.p || d.p2) {
    const key = (d.p || d.p2)!, p = e.params.find(x => x.key === key)!, v = paramFieldValue(p, el), k = 'p!' + (d.p2 ? '2.' : '') + key, m = En.paramError(p, v as any), errs = (S.errors[c.id] ||= {});
    if (m) { errs[k] = m[0].toUpperCase() + m.slice(1); edited_(); return typing ? lite(c) : all_() } delete errs[k];
    (d.p2 ? c.second : c.params)[key] = v as any; if (!d.p2) Fo.syncMetric(c); S.open.add(c.id); return done();
  }
  if (d.oa) { const a: any = Op.measureOf(e.ops!, c.op!.measure)?.args.find(x => x.key === d.oa); c.op = { ...c.op!, margs: { ...c.op!.margs, [d.oa]: a?.type === 'enum' ? el.value : el.value.trim() === '' ? NaN : Number(el.value) } }; return done() }
  if (d.o) { const o = c.op!, P = c.params, ops = e.ops!, v = el.value;
    if (d.o === 'measure') c.op = Op.withMeasure(ops, e, o, v, P); else if (d.o === 'test') c.op = Op.withTest(ops, e, o, v, P); else if (d.o === 'cmp') c.op = Op.withCmp(ops, e, o, v); else if (d.o === 'by') c.op = { ...o, by: v };
    else if (d.o === 'output') { const nx = { ...o, output: v }, sec = Op.secondOptions(e, v, P); if (!sec.some(x => x.key === nx.by)) nx.by = sec[0]?.key ?? ''; const ms = Op.measuresFor(ops, e, v, P); c.op = Op.withMeasure(ops, e, nx, ms.some(x => x.fn === nx.measure) ? nx.measure : Op.plainOffered(ops, e, v, P) ? 'none' : ms[0]?.fn ?? 'none', P) }
    else c.op = { ...o, [d.o]: num(v) } as any; return done() }
  const k = d.k!;
  if (k === 'tf') { if (own) { c.tf = el.value; return drawAdd() } Tf.setCardTf(c, el.value); if (popK.startsWith('hc:')) drawPop(); return }
  if (k === 'op') {
    if (el.value === 'operator') { c.op = Op.defaultOp(e.ops!, e, undefined, c.params); return done() }
    delete c.op; c.opt = el.value; c.params = En.withPins(e, c.params, c.opt); const o = Fo.optOf(e, c); if (o?.pick) c.pick = String(o.pick.default ?? ''); else delete c.pick;
    const g = Fo.gapOfOpt(o, c); delete c.gapUnit; delete c.gapN; Object.assign(c, g);
    if (o?.value === 'input' && c.value === '') c.value = e.def.value; if (o?.between && c.value2 === '') c.value2 = e.def.value2 === '' ? (typeof c.value === 'number' ? c.value : 0) : e.def.value2; return done();
  }
  if (k === 'pick') { c.pick = String(paramFieldValue(Fo.optOf(e, c)!.pick!, el)); return done() }
  if (k === 'gapUnit') { c.gapUnit = el.value as any; return done() }
  (c as any)[k] = num(el.value); done();
}
function addCard(e: Entry, over: Partial<Card> = {}) {
  if (S.cards.length >= CMAX) { toast(`A screen takes at most ${CMAX} conditions.`); return null }
  const c = Fo.newCard(e, S.cards.map(x => x.id), over); if (!Fo.optOf(e, c) && e.ops) c.op = Op.defaultOp(e.ops, e, undefined, c.params);   // no condition of its own: the operator (add-condition.ts)
  colN.delete(c.id); S.cards.push(c); colorOf(c.id); check(c); V.open.add(c.id); V.tab = 'cond'; if (Tf.dailyOnlyOf(c)) delete c.tf; Tf.rebase(); edited(); return c;
}

/* ---- results ---- */
const staleT = () => pending() && ctx.R ? `${ic('info')}<span>You changed the screen. Press Screen now to update these results.</span>${blocked() ? '' : '<button type="button" class="btn sm" data-a="screen">Screen now</button>'}` : '';
const staleBar = () => { const s = $('stale'); if (!s) return; const t = staleT(); s.innerHTML = t; const h = !t; if (s.hidden !== h) { s.hidden = h; fitRows() } };
function results() {
  const R = ctx.R, host = $('res'); if (!R) return draw(host, `<div class="empty">${esc(ctx.runError || 'Press Screen now to see the results.')}</div>`);
  const cs = tableCards(), all_ = shown(), near = R.rows.filter(r => r.status === 'near').length, per = S.perPage, pages = Math.max(1, Math.ceil(all_.length / per)); S.page = Math.min(S.page, pages);
  const rows = all_.slice((S.page - 1) * per, S.page * per), xs = Xc.chosenColumns(), xdef = new Map([...Xc.availableColumns(), ...Xc.LOCAL_COLUMNS].map((d: any) => [d.id, d])), n = R.run ? R.run.match_count : R.rows.length;
  const th = (k: string, t: string, c = '', title = '', dot = '') => { const i = S.sort.findIndex(s => s.k === k), on = i >= 0 || (!S.sort.length && k === 'match' && cs.length > 0); return `<th data-ck="${esc(k)}" class="${c}${on ? ' so' : ''}" aria-sort="${on ? (i >= 0 && S.sort[i].dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-a="sort:${esc(k)}"${title ? ` title="${esc(title)}"` : ''}>${dot}<span>${esc(t)}</span>${on ? `<i class="ar">${i >= 0 ? S.sort[i].dir > 0 ? '▲' : '▼' : '▼'}${S.sort.length > 1 ? i + 1 : ''}</i>` : ''}</button></th>` };
  const cHead = (c: Card) => { const e = St.entryOf(c), s = Fo.shortParts(e, c), b = e && !shortOf(e) && !c.metric ? e.label.split(' · ')[0] : s.base, k = 'c:' + c.id, own = S.cards.find(x => x.id === c.id && x.entry === c.entry && !x.raw), tf = tfT(c);
    const pv = e && !c.op ? Fo.shortPv(e, c) + (twoOf(e, c) ? '/' + Fo.shortPv(e, { ...c, params: c.second } as Card) : '') : '', t = [neg(s.rule || ''), pv].filter(Boolean).join(' · ') || 'Edit';
    return th(k, `${b}${tf === 'daily' ? '' : ' ' + Tf.tfName(tf)}`, 'cc', `${Fo.cardName(e, c)}: ${ct(e, c, tf)}`, `<i class="sq" style="background:${colorOf(c.id)}"></i>`).replace('</th>', own ? `<button type="button" class="hv" data-a="menu:hc:${c.id}" aria-haspopup="dialog" aria-expanded="false" title="Change it here: ${esc(ct(e, c, tf))}">${esc(t)}</button></th>` : `<span class="hv">${esc(t)}</span></th>`) };
  const td = (r: Row, c: Card) => { const e = St.entryOf(c), x = cellOf(r, c.id), t = cellText(e, c, x, tfT(c)), pass = x?.status === 'pass'; return `<td class="${pass ? '' : 'no'}" title="${esc([x ? Tx.cellTitle(x, r.remarks, r.last_bar_date, readsFlow(c, e), tfT(c)) : '', cellNote(e, c, x, tfT(c))].filter(Boolean).join('\n'))}">${esc(t)}</td>` };
  const tdx = (r: Row, id: string) => { if (id === 'local:sector') return `<td class="sc">${r.sector ? `<span class="sec"><i style="background:var(--sec-${slug(r.sector)},var(--text-3))"></i>${esc(r.sector)}</span>` : '—'}</td>`; if (id === 'local:cap') return `<td>${rp(r.market_cap)}</td>`; const w = Tx.extraCellView(Xc.extraCell(r.ticker, id), xdef.get(id).format, r.remarks, ED); return `<td class="${w.tone}${w.muted ? ' no' : ''}" title="${esc(w.title)}">${esc(w.text)}</td>` };
  const headH = S.sel.size ? `<span class="big">${nf(S.sel.size)} selected</span><button type="button" class="btn" data-a="bulkw" title="Add to watchlist">${lab('watch', 'Add to watchlist')}</button><button type="button" class="btn" data-a="bulkcsv" title="Export CSV">${lab('a-export', 'Export CSV')}</button><button type="button" class="btn" disabled title="Send to Backtest: not available yet">${lab('backtest', 'Send to Backtest')}</button><button type="button" class="btn ghost" data-a="clearsel" title="Clear selection">${lab('x', 'Clear selection')}</button>`
    : `<span class="big">${R.run ? `${nf(n)} match${n === 1 ? '' : 'es'}` : pl(n, 'stock')}</span>${R.run && near ? `<span class="sw" title="Stocks that pass all but one of the conditions">${sw(S.nearMiss, 'Near misses', 'near')}Near misses ${nf(near)}</span>` : ''}${srch('Find a stock', 'fq', S.q)}<button type="button" class="btn co" data-a="menu:cols" aria-haspopup="menu" title="Columns">${lab('cols', 'Columns')}${xs.length ? ` <span class="cnt">${xs.length}</span>` : ''}</button>`;
  const need = R.run?.need ?? 0, act = cs.length;
  const empty = !rows.length ? `<div class="empty"><b>${S.q ? `No stock here matches “${esc(S.q)}”` : R.run ? `No stock meets ${act === 1 ? 'this condition' : S.logic === 'any' ? 'any of these conditions' : `all ${need} conditions`}` : 'No stock is left after the filters'}</b><p>${S.q ? '' : R.run ? 'Loosen one of the conditions, or look at the stocks that come close.' : 'Remove a filter to bring stocks back.'}</p><div class="wrp">${S.q ? '<button type="button" class="btn" data-a="clearq">Clear the search</button>' : R.run ? `${near ? `<button type="button" class="btn" data-a="near">Show near misses (${nf(near)})</button>` : ''}${act > 2 && S.logic !== 'any' ? `<button type="button" class="btn" data-a="loosen">Match at least ${act - 1}</button>` : ''}` : '<button type="button" class="btn" data-a="ureset">Reset filters</button>'}</div></div>` : '';
  const hint = !empty && !S.q && R.run && !S.nearMiss && near && all_.length < V.fit - 3 ? `<div class="more"><span>${nf(near)} more stock${near === 1 ? ' misses' : 's miss'} by one condition.</span><button type="button" class="btn sm" data-a="near">Show near misses</button></div>` : '';
  const COL: Record<string, { h: string; d: (r: Row) => string }> = { name: { h: '<th class="nmc" data-ck="name"><span>Company</span></th>', d: r => `<td class="nmc" title="${esc(r.name)}">${esc(r.name)}</td>` }, last: { h: th('last', 'Last'), d: r => `<td>${r.last == null ? '—' : nf(r.last)}</td>` }, d1: { h: th('d1', '1D'), d: r => `<td>${pctH(r.chg_1d_pct)}</td>` },
    ...(cs.length ? { match: { h: th('match', 'Met', '', 'Conditions met'), d: (r: Row) => `<td><span class="met">${cs.length <= 6 ? cs.map(c => `<i class="sq" style="background:${cellOf(r, c.id)?.status === 'pass' ? colorOf(c.id) : 'var(--border-2)'}"></i>`).join('') : ''}<b>${r.met}/${cs.length}</b></span></td>` } } : {}),
    ...Object.fromEntries(cs.map(c => ['c:' + c.id, { h: cHead(c), d: (r: Row) => td(r, c) }])), ...Object.fromEntries(xs.map(id => ['x:' + id, { h: th('x:' + id, xdef.get(id).short, id === 'local:sector' ? 'sc' : '', xdef.get(id).label), d: (r: Row) => tdx(r, id) }])), adv: { h: th('adv', 'Value, 20D', '', 'Average value traded a day, 20 sessions'), d: r => `<td>${rp(r.adv20_idr)}</td>` } };
  const at = (k: string) => { const n = V.order.indexOf(k); return n }, ks = Object.keys(COL), kept = ks.filter(k => at(k) >= 0).sort((x, y) => at(x) - at(y)); let q0 = 0; const keys = kept.length ? ks.map(k => at(k) >= 0 ? kept[q0++] : k) : ks;   // a column without a chosen place keeps its own
  draw(host, `<div class="rs-h">${headH}</div><div class="stale" id="stale" role="status"${staleT() ? '' : ' hidden'}>${staleT()}</div>
<div class="tw" id="tw" data-sc="t">${empty || `<table class="tbl${pending() ? ' old' : ''}"><thead><tr><th><input type="checkbox" id="selall" aria-label="Select all"${rows.every(r => S.sel.has(r.ticker)) ? ' checked' : ''}></th><th class="wa"></th>${th('sym', 'Symbol', 'l')}${keys.map(k => COL[k].h).join('')}</tr></thead><tbody>
${rows.map(r => `<tr class="${r.ticker === S.pick && V.detail ? 'on' : ''}${r.status === 'near' ? ' nr' : ''}" data-a="pick:${r.ticker}" tabindex="${r.ticker === (rows.some(q => q.ticker === S.pick) ? S.pick : rows[0].ticker) ? 0 : -1}" data-tk="${r.ticker}"><td><input type="checkbox" data-sel="${r.ticker}" aria-label="Select ${r.ticker}"${S.sel.has(r.ticker) ? ' checked' : ''}></td><td class="wa"><button type="button" class="iconbtn${ctx.watch!.has(r.ticker) ? ' on' : ''}" data-a="watch:${r.ticker}" aria-pressed="${ctx.watch!.has(r.ticker)}" aria-label="${ctx.watch!.has(r.ticker) ? `Remove ${r.ticker} from` : `Add ${r.ticker} to`} the watchlist" title="${ctx.watch!.has(r.ticker) ? 'Remove from the watchlist' : 'Add to the watchlist'}">${ic('watch')}</button></td><td class="l"><span class="stk"><span class="logo" aria-hidden="true">${r.ticker.slice(0, 1)}</span><span class="sym">${r.ticker}</span>${r.remarks.length ? `<i class="rk" title="${esc(Tx.rowRemarkTitle(r.remarks))}">${esc(Tx.rowRemarkLabel(r.remarks))}</i>` : ''}</span></td>${keys.map(k => COL[k].d(r)).join('')}</tr>`).join('\n')}</tbody></table>${hint}`}</div>
<div class="ft"><span>${all_.length ? `${nf((S.page - 1) * per + 1)}–${nf(Math.min(all_.length, S.page * per))} of ${nf(all_.length)}` : 'No rows'}</span>${S.sort.length ? '<button type="button" class="btn ghost sm" data-a="clearsort">Clear sort</button>' : ''}<span class="pb">Published 24 Dec, 07:42 WIB</span><div class="pgn"><span>Rows</span><select class="sel sm" id="per" aria-label="Rows per page">${optsH(['10', '25', '50', '100'].map(x => [x, x]), String(per))}</select><button type="button" class="iconbtn" data-a="page:-1" aria-label="Previous page"${S.page > 1 ? '' : ' disabled'}>${chev}</button><span>${S.page} of ${pages}</span><button type="button" class="iconbtn" data-a="page:1" aria-label="Next page"${S.page < pages ? '' : ' disabled'}>${ic('chevr')}</button></div></div>`);
  const sa = $('selall') as HTMLInputElement; if (sa) sa.indeterminate = !sa.checked && rows.some(r => S.sel.has(r.ticker)); fitRows();
}
/** whole rows only: the table is as tall as the window takes, at least 10 rows */
const RH = 30, HH = 45;   // a row and the head, px (page.css)
function fitRows() {
  const w = $('tw'); if (!w) return; const phone = $('app').clientWidth <= 760; if (phone) { w.style.height = ''; $('det').style.maxHeight = ''; return }
  const top = w.getBoundingClientRect().top + scrollY, n = Math.max(10, Math.floor((innerHeight - top - 48 - 24 - HH) / RH)); V.fit = n;
  const x = w.offsetHeight - w.clientHeight; w.style.height = `${n * RH + HH + x}px`; const d = $('det'), b = $('res'); d.style.maxHeight = $('app').clientWidth > 1220 ? b.offsetHeight + 'px' : '';
}

/* ---- the stock's detail: why it passed, or its line against the IHSG (layout/perf.ts) ---- */
function perfH(tk: string) {
  const def = ctx.R?.def ?? St.definitionOf(), p: any = eng.preview({ ...def, timeframe: 'daily', conditions: [], logic: 'all' as any }, tk), per = (S.perf || '6M') as string, n = (cat.periods as any)[per] ?? 126, c = p.bars.c as number[], b = p.ihsg_close as number[], from = c.length - 1 - n, f = p.perf[per] || {}, df = f.stock_pct != null && f.ihsg_pct != null ? f.stock_pct - f.ihsg_pct : null;
  const reb = (xs: number[]) => { let k = 100; return xs.slice(from, from + n + 1).map(x => k = x == null ? k : x / xs[from] * 100) };
  const ok = from >= 0 && c[from] != null && b[from] != null;
  return `<div class="pcard"><div class="pcard-h"><strong>${tk} vs IHSG</strong>${seg([['1M', '1M'], ['3M', '3M'], ['6M', '6M'], ['1Y', '1Y']], per, 'Period', 'per')}</div>${ok ? perfPlot([{ key: 'stock', label: tk, color: 'var(--navy)', wd: 1.8, v: reb(c), close: c.slice(from, from + n + 1), fmt: 'price', total: f.stock_pct }, { key: 'ihsg', label: 'IHSG', color: '#a1a1a1', dash: '3 3', wd: 1.2, v: reb(b), close: b.slice(from, from + n + 1), fmt: 'index', total: f.ihsg_pct }], p.bars.d.slice(from, from + n + 1)) : `<p class="nt">Not enough history for ${per}.</p>`}<p class="nt">${df == null ? 'No comparison for this period.' : `${df >= 0 ? 'Outperformed' : 'Underperformed'} IHSG by <b class="${df >= 0 ? 'up' : 'down'}">${Math.abs(df).toFixed(1)} pts</b> over ${per}. Not a screen backtest: the stock is chosen by today's screen.`}</p></div>`;
}
function detail() {
  const host = $('det'); $('g3').classList.toggle('nod', !V.detail); host.hidden = !V.detail; if (!V.detail) return;
  const u = S.pick ? byTk.get(S.pick) : undefined, look = `<div class="lk">${srch('Look up a stock', 'lkq')}${xb('Close the detail', 'closed')}</div>`;
  if (!u) return draw(host, `<div class="dt-b">${look}<p class="nt">Pick a stock in the table, or look one up.</p></div>`);
  const cs = tableCards(), r = ctx.R?.rows.find(x => x.ticker === S.pick); let row: Row = r ?? St.rowOfUniverse(u), st: string = r?.status ?? 'out', met = r?.met ?? 0, need = ctx.R?.run?.need ?? cs.length;
  if (cs.length && (!r || r.cells.some(x => x.status === 'not_evaluated'))) { const p = eng.preview(ctx.R!.def!, S.pick!); row = { ...row, cells: p.cells, remarks: p.remarks }; met = p.met; need = p.need; if (!r) st = p.met >= p.need ? 'filtered' : 'out' }
  const pill = st === 'match' ? `<span class="pill hit"><span class="dot"></span>Match ${met}/${cs.length}</span>` : st === 'near' ? `<span class="pill warn">Near miss ${met}/${cs.length}</span>` : cs.length ? `<span class="pill">${met}/${cs.length}</span>` : '';
  const h4 = st === 'match' ? 'Why it passed' : st === 'near' ? 'Why it is a near miss' : st === 'filtered' ? 'Passes, but your filters leave it out' : 'Why it did not pass';
  draw(host, `<div class="dt-b" id="dtb">${look}<div class="who"><span class="logo" style="background:hsl(${hue(u.ticker)} 45% 38%)" aria-hidden="true">${u.ticker.slice(0, 2)}</span><div><b>${u.ticker}</b>${row.sector ? `<span class="pill sec"><i style="background:var(--sec-${slug(row.sector)},var(--text-3))"></i>${esc(row.sector)}</span>` : ''}<small title="${esc(row.name)}">${esc(row.name)}</small></div></div>
<div class="px"><b>${row.last == null ? '—' : nf(row.last)}</b><span>${pctH(row.chg_1d_pct)}</span>${pill}</div>${listsLine(u as any)}${row.remarks.length ? `<p class="nt">${esc(Tx.rowRemarkTitle(row.remarks))}</p>` : ''}
<div class="seg sm dvs" role="group" aria-label="What to show">${[['why', 'a-check', 'Why it passed'], ['perf', 'a-trend', 'Stock vs IHSG']].map(([k, i, t]) => `<button type="button" data-a="dv:${k}"${V.dv === k ? ' class="on"' : ''} aria-pressed="${V.dv === k}">${ic(i)}${t}</button>`).join('')}</div>
${V.dv === 'perf' ? perfH(u.ticker) : `<div class="kvs why2"><h4>${cs.length ? h4 : 'No conditions yet'}</h4>${cs.length ? cs.map(c => { const e = St.entryOf(c), x = cellOf(row, c.id), ok = x?.status === 'pass'; return `<div class="${ok ? 'ok' : 'ko'}" title="${esc(x ? Tx.cellTitle(x, row.remarks, row.last_bar_date, readsFlow(c, e), tfT(c)) : '')}"><i class="sq" style="background:${colorOf(c.id)}"></i><span>${esc(Fo.cardName(e, c))}</span><b>${esc(cellText(e, c, x, tfT(c)))}</b>${ic(ok ? 'check' : 'x', ok ? 'yes' : 'nop')}<small>${esc(ct(e, c, tfT(c)))}</small></div>` }).join('') : '<p class="nt">Add an indicator or pick a preset, then press Screen now.</p>'}</div>`}<div class="kvs fund"><h4>Fundamentals</h4><div class="w"><span>Market cap</span><b>${rp(row.market_cap)}</b></div></div></div>
<div class="dt-f"><button type="button" class="btn" data-a="copy">${ic('a-copy')}Copy</button><button type="button" class="btn sq" data-a="term" title="Open in Terminal" aria-label="Open in Terminal">${ic('a-terminal')}</button><button type="button" class="btn sq" disabled title="Send to Backtest: not available yet" aria-label="Send to Backtest, not available yet">${ic('a-send')}</button></div>`);
}

/* ---- menus ---- */
let popA: HTMLElement | null = null, popK = '', popQ = '';
function menu(k: string, el: HTMLElement) { if (popK === k) return closePop(); closePop(); popK = k; popQ = ''; popA = el; drawPop(); el.setAttribute('aria-expanded', 'true'); ($('pop').querySelector('.srch input') as HTMLElement | null)?.focus() }
const closePop = () => { if (!popK) return; const k = popK; popK = ''; $('pop').innerHTML = ''; document.querySelector(`[data-a="menu:${k}"]`)?.setAttribute('aria-expanded', 'false') };
function drawPop() {
  const mi = (a: string, t: string, i = '', on = false, dis = '') => `<button type="button" class="menu-item${on ? ' on' : ''}" data-a="${esc(a)}"${dis ? ` disabled title="${esc(dis)}"` : ''}><span>${esc(t)}</span><i>${i}</i></button>`, ti = (t: string) => `<div class="menu-title">${t}</div>`, q = popQ.trim().toLowerCase(), hit = (t: string) => !q || t.toLowerCase().includes(q);
  const mc = (a: string, t: string, i: string, on: boolean, dis = '') => `<label class="menu-item"${dis ? ` title="${esc(dis)}"` : ''}><input type="checkbox" data-m="${esc(a)}"${on ? ' checked' : ''}${dis ? ' disabled' : ''}><span>${esc(t)}</span><i>${i}</i></label>`;
  const list = (g: string) => { const xs = choices(g).filter(c => hit(c.t)); return (choices(g).length > 9 ? srch(g === 'index' ? 'Find an index' : 'Find a sector', 'pq', popQ) : '') + `<div class="lsc" data-sc="p">${xs.map(c => mc(`${g}:${c.v}`, c.t, nf(c.n), stOf(g, c.v) === 'in')).join('') || '<div class="none">Nothing found.</div>'}</div><div class="pf-f"><button type="button" class="btn ghost sm" data-a="lclear:${g}">Clear</button><button type="button" class="btn ghost sm" data-a="more:${g}">Exclude some</button></div>` };
  const M: Record<string, () => string> = {
    index: () => list('index'), sector: () => list('sector'),
    cap: () => { const r = Cap.capRangeOf(S.universe.filters), b = Cap.bucketOf(r); return Cap.CAP_BUCKETS.map(x => mi('cap:' + x.name, x.name + ' cap', esc(Cap.capRangeText(x)), b === x.name)).join('') + mi('cap:', 'All sizes', '', b == null && r.min == null && r.max == null) + capRow(r) },
    adv: () => [0, 5e8, 1e9, 5e9, 1e10, 5e10].map(v => mi('adv:' + v, v ? `At least ${rp(v).replace('.00', '').replace('.0', '')}` : 'Any value', '', (U().adv20_min_idr || 0) === v)).join('') + advRow(),
    tf: () => Tf.offered().map(t => mi('tf:' + t, Tf.tfName(t), t === 'daily' ? '' : 'bars of the day', S.timeframe === t)).join('') + '<div class="none">The bars every condition reads. A condition can read a longer one.</div>',
    na: () => `<div class="lsc nal" data-sc="p">${NA().map(([h, xs]) => ti(h) + xs.map(([n, t]) => `<p><b>${esc(n)}</b>${esc(t)}</p>`).join('')).join('')}</div>`,
    export: () => mi('csv', 'Results as CSV') + mi('dup', 'Duplicate as new screen') + mi('method', 'Method and sources') + mi('x', 'Send to Backtest', 'Soon', false, 'Not available yet'),
    cols: () => { const on = new Set(Xc.chosenColumns()), xs = [...Xc.LOCAL_COLUMNS.map(c => ({ ...c, unavailable: c.unavailable?.() ?? null })), ...Xc.availableColumns()] as any[], gs = [...new Set(xs.map(x => x.group))]; return srch('Find a column', 'pq', popQ) + `<div class="lsc" data-sc="p">${gs.map(g => { const ys = xs.filter(x => x.group === g && hit(x.label + ' ' + x.short)); return ys.length ? ti(g) + ys.map(x => mc('col:' + x.id, x.label, '', on.has(x.id), x.unavailable || '')).join('') : '' }).join('') || '<div class="none">Nothing found.</div>'}</div><div class="pf-f"><button type="button" class="btn ghost sm" data-a="colclear">Remove all</button></div>` },
    look: () => { const xs = rowsU.filter(r => q && (r.ticker.toLowerCase().startsWith(q) || (r.name || '').toLowerCase().includes(q))).slice(0, 8); return xs.map(r => mi('look:' + r.ticker, r.ticker, esc(r.name))).join('') || '<div class="none">No stock found.</div>' },
  };
  if (popK.startsWith('hc:')) { const c = S.cards.find(x => x.id === popK.slice(3)); if (!c) return closePop(); const e = St.entryOf(c)!; draw($('pop'), `<div class="pop mn hc" role="dialog" aria-label="${esc(Fo.cardName(e, c))}" data-card="${c.id}"><div class="hc-h"><i class="sq" style="background:${colorOf(c.id)}"></i><b>${esc(Fo.cardName(e, c))}</b>${tfSel(c)}</div><div class="lsc" data-sc="p">${editor(e, c)}</div><div class="pf-f"><button type="button" class="btn sm" data-a="hdone">Close</button><button type="button" class="btn sm primary${blocked() ? '' : ' ready'}" data-a="hrun">${ic('a-play')}Screen now</button></div></div>`); return placePop() }
  draw($('pop'), `<div class="pop mn ${popK}" role="menu">${M[popK]()}</div>`); placePop();
}
function placePop() { const p = $('pop').firstElementChild as HTMLElement | null; if (!p) return; const a = popA?.isConnected ? popA : document.querySelector<HTMLElement>(popK === 'look' ? '.dt .srch' : `[data-a="menu:${popK}"]`); if (!a) return; popA = a; const r = a.getBoundingClientRect(), w = Math.max(popK === 'look' ? r.width : 0, p.offsetWidth); p.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'; if (popK === 'look') p.style.width = r.width + 'px'; const below = innerHeight - r.bottom - 12, h = p.scrollHeight; p.style.top = (h <= below || below > r.top ? r.bottom + 4 : Math.max(8, r.top - Math.min(h, r.top - 12) - 4)) + 'px'; p.style.maxHeight = Math.max(below > r.top || h <= below ? below : r.top - 12, 160) + 'px' }
const advRow = () => `<div class="vrow cr">${unit('At least Rp')}<input class="inp" type="number" min="0" step="any" data-u="adv" value="${U().adv20_min_idr ? U().adv20_min_idr / 1e9 : ''}" placeholder="any" aria-label="Value a day, at least, in billion rupiah">${unit('B a day')}</div>`;
const capRow = (r: any) => `<div class="vrow cr">${unit('Rp')}<input class="inp" type="number" min="0" step="any" data-u="capmin" value="${r.min ?? ''}" placeholder="any" aria-label="Market cap from, in trillion rupiah">${unit('–')}<input class="inp" type="number" min="0" step="any" data-u="capmax" value="${r.max ?? ''}" placeholder="any" aria-label="Market cap to, in trillion rupiah">${unit('T')}</div>`;

/* ---- windows ---- */
let back: HTMLElement | null = null;
const openWin = (k: string) => { closePop(); if (!V.win) back = document.activeElement as HTMLElement; V.win = k; drawWin(true) };
function closeWin() { V.win = null; const h = $('layer'); h.innerHTML = ''; h.hidden = true; all(); const b = back?.isConnected ? back : back ? [...document.querySelectorAll<HTMLElement>('button')].find(x => keyOf(x) === keyOf(back!)) : null; b?.focus({ preventScroll: true }) }
let dlg: { t: string; b: string; ok?: string; go?: () => string | void; p?: string } | null = null;
const ask = (d: NonNullable<typeof dlg>) => { dlg = d; openWin('dlg') };
function drawWin(first = false) {
  const h = $('layer'); h.hidden = false;
  if (V.win === 'add') { if (first) h.innerHTML = addShell(); drawAdd(); if (first) { ($('imSearch') as HTMLInputElement).focus(); bindAdd() } return }
  if (V.win === 'more') { draw(h, moreWin()); if (first) { const s = h.querySelector<HTMLElement>(`[data-fs="${V.fgrp}"]`), l = h.querySelector<HTMLElement>('.fsc')!; if (s) l.scrollTop = s.offsetTop - l.offsetTop; bindSpy(l); h.querySelector<HTMLElement>('.nav button.on')?.focus() } return }
  if (V.win === 'dlg' && dlg) { draw(h, `<div class="ov"><div class="dialog sm" style="--w:440px" role="dialog" aria-modal="true" aria-label="${esc(dlg.t)}"><div class="dialog-head"><strong>${esc(dlg.t)}</strong>${xb('Close', 'close')}${dlg.p ? `<p>${esc(dlg.p)}</p>` : ''}</div>${dlg.b ? `<div class="dialog-body">${dlg.b}</div>` : ''}<div class="dialog-foot"><span class="gr"></span>${dlg.ok ? `<button type="button" class="btn" data-a="close">Cancel</button><button type="button" class="btn primary" data-a="ok">${esc(dlg.ok)}</button>` : '<button type="button" class="btn primary" data-a="close">Done</button>'}</div></div></div>`); if (first) { const i = h.querySelector<HTMLInputElement>('.dialog-body input'); i ? (i.focus(), i.select()) : h.querySelector<HTMLElement>('.dialog-foot .primary')!.focus() } }
}

/* the Terminal's Indicators window, for the Screener */
const SEC: [string, string][] = [['EDGE', 'EDGE'], ['Trend', 'Trend'], ['Momentum', 'Momentum'], ['Volatility', 'Volatility'], ['Volume', 'Volume'], ['PriceVolume', 'Price and volume'], ['Technical', 'Price signals'], ['Candlestick', 'Candlestick patterns'], ['Flow', 'Broker and foreign flow'], ['Fundamental', 'Fundamentals']];
const inSec = (k: string) => ctx.entries.filter(e => k === 'EDGE' ? e.collections?.includes('EDGE') : e.group === k), STAR = '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 2.2l2.4 4.9 5.4.8-3.9 3.8.9 5.4L10 14.6 5.2 17.1l.9-5.4L2.2 7.9l5.4-.8z"/></svg>', CHART = '<svg class="ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 11l3.5-4 3 2.5L14 4"/></svg>', TUNE = '<svg class="ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 5h6M12 5h2M2 11h2M8 11h6"/><circle cx="10" cy="5" r="1.8"/><circle cx="6" cy="11" r="1.8"/></svg>';
const addShell = () => `<div class="im"><div class="im-box" role="dialog" aria-modal="true" aria-label="Indicators"><div class="im-head"><div class="t"><h3>Indicators</h3><p>Set the timeframe, condition and numbers on the row, then press Add. Press Remove to take it off again. The window stays open until you close it.</p></div><button type="button" class="im-x" data-a="close" aria-label="Close indicators">×</button></div>
<label class="im-search"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2 17 17"/></svg><input id="imSearch" type="text" placeholder="Search by name or what it measures" aria-label="Search indicators" autocomplete="off" spellcheck="false" value="${esc(V.addQ)}"></label>
<div class="im-body"><nav class="im-nav" id="imNav" aria-label="Groups"></nav><div class="im-split" role="separator" aria-orientation="vertical" aria-label="Width of the groups" tabindex="0"></div><div class="im-main"><div class="im-cols"><span></span><span>Indicator</span><span>Timeframe</span><span>Condition</span><span class="bl1">Numbers <i>blue = you can change it</i></span><span></span></div><div class="im-list" id="imList" role="list"></div></div></div>
<div class="im-foot"><span>/ to search · ↑ ↓ to move · Enter to add · Esc to close</span><b class="im-count" id="imCount"></b></div><div class="im-toast" role="status"></div><div class="im-rz im-rz-r"></div><div class="im-rz im-rz-b"></div><div class="im-rz im-rz-c"></div></div></div>`;
/** the row's one line: a flow indicator's list line as the Terminal's window shows it, else the first sentence */
const line1 = (e: Entry) => (FLOW as any).indicators[e.key]?.list || (e.desc.match(/^.*?[.;](?=\s|$)/s)?.[0] ?? e.desc).replace(/;$/, '.');
const onScreen = (e: Entry) => S.cards.filter(c => c.entry === e.key).length;
/** the rule a row adds: a card of its own until Add is pressed */
const drafts = new Map<string, Card>(), draftId = (e: Entry) => 'd.' + e.key;
const draftOf = (e: Entry) => { let c = drafts.get(draftId(e)); if (!c) { c = Fo.newCard(e, []); c.id = draftId(e); if (!Fo.optOf(e, c) && e.ops) c.op = Op.defaultOp(e.ops, e, undefined, c.params); if (!Tf.dailyOnlyOf(c)) c.tf = 'daily'; drafts.set(c.id, c) } return c };
const sigOf = (e: Entry | undefined, c: Card) => { try { return Tf.condSig(Fo.toWire(e, c).test, Tf.cardTf(c)) } catch { return '' } };
const imRow = (e: Entry, s: string, sigs: Map<string, string>) => { const n = onScreen(e), sh = shortOf(e), f = V.fav.has(e.key), sd = Tx.sideOf(e), k = esc(e.key), ok = e.available;
  let mid = '<span></span><span></span><span></span>', cz = '', on = '';
  if (ok) { const c = draftOf(e), reads = Fo.cardReads(e, c), ps = En.shownParams(e, c.params, reads), two = twoOf(e, c), easy = !c.op && !two && ps.length <= 2 && ps.every(p => !p.options && !En.isFlowType(p) && p.type !== 'boolean'), o = c.op ? undefined : Fo.optOf(e, c), more = c.op || !!o?.pick || ps.length > 0 && !easy, ch = ps.filter(p => !En.isDefP(p, c.params[p.key])).length; on = sigs.get(sigOf(e, c)) || '';
    const line = c.op ? '' : (easy ? ps.map(p => pfield(e, c, p)).join('') : '') + (o?.pick ? '' : valsH(e, c));
    mid = `${tfSel(c)}${condSel(e, c)}<div class="nums">${line}${more ? `<button type="button" class="btn sm czb" data-a="cz:${k}" data-s="${s}" aria-expanded="${V.cz === s + e.key}">${ic('a-gear')}Customize${ps.length ? `<i>${ps.length}</i>` : ''}${ch ? '<em>changed</em>' : ''}</button>` : line ? '' : '<span class="nt">Nothing to set</span>'}</div>`;
    if (more && V.cz === s + e.key) cz = `<div class="im-cz" data-card="${esc(c.id)}">${!easy && ps.length ? `<div class="pgrid">${ps.map(p => pfield(e, c, p)).join('')}${two ? En.shownParams(e, c.second, reads).map(p => pfield(e, c, p, true)).join('') : ''}</div>` : ''}${c.op ? opPanel(e, c) : o?.pick ? valsH(e, c) : ''}</div>` }
  return `<div class="im-row${ok ? '' : ' locked'}${on ? ' in' : ''}" role="listitem" tabindex="0" data-a="${ok ? 'addi' : 'nop'}:${k}" data-s="${s}"${ok ? ` data-card="${esc(draftId(e))}"` : ''}><button type="button" class="im-star${f ? ' on' : ''}" data-a="fav:${k}" data-s="${s}" aria-pressed="${f}" aria-label="${f ? `Remove ${esc(e.label)} from` : `Add ${esc(e.label)} to`} favorites" tabindex="-1">${STAR}</button><div><div class="nm"><span class="nmt">${esc(e.label)}</span>${sh ? `<small>${esc(sh)}</small>` : ''}${sd ? `<small class="sd ${sd.side}">${esc(sd.word)}</small>` : ''}${n ? `<em>${n} on this screen</em>` : ''}</div><div class="pa" title="${esc(ok ? e.desc : e.reason || '')}">${esc(ok ? line1(e) : 'No data yet')}</div></div>${mid}${on ? `<button type="button" class="im-add rm" data-a="del:${esc(on)}" data-s="${s}" aria-label="Remove ${esc(e.label)}">Remove</button>` : `<button type="button" class="im-add" data-a="${ok ? 'addi' : 'nop'}:${k}" data-s="${s}"${ok ? '' : ' disabled'} aria-label="Add ${esc(e.label)}">Add</button>`}</div>${cz}` };
let spyHold = 0;
function drawAdd() {
  const nav = (k: string, t: string, c = '', i = '', q = '') => `<button type="button" class="${q}${V.addView === k ? ' on' : ''}" data-a="nav:${k}"${V.addView === k ? ' aria-current="true"' : ''}>${i}<span class="lab">${t}</span>${c}</button>`, cnt = (n: number) => `<span class="cnt">${n}</span>`, ti = (t: string) => `<div class="im-title">${t}</div>`, g = (k: string) => nav(k, SEC.find(s => s[0] === k)![1]);
  draw($('imNav'), nav('on', 'On this screen', cnt(S.cards.length), CHART, 'q-on') + nav('my', 'My metrics', cnt(ctx.metrics!.length), TUNE) + nav('fav', 'Favorites', cnt(V.fav.size), STAR.replace('<svg', '<svg class="ico"'), 'q-my') + '<div class="im-sep"></div>' + nav('all', 'All indicators') + g('EDGE') + ti('Technical') + ['Trend', 'Momentum', 'Volatility', 'Volume', 'PriceVolume', 'Technical', 'Candlestick'].map(g).join('') + ti('Flow') + g('Flow') + ti('Fundamental') + g('Fundamental'));
  const sigs = new Map(S.cards.map(c => [sigOf(St.entryOf(c), c), c.id])); sigs.delete('');
  const q = V.addQ.trim(), L = $('imList'), top = L.scrollTop; let h = '';
  if (V.addView === 'on') h = S.cards.map(c => { const e = St.entryOf(c), n = Fo.cardName(e, c); return `<div class="im-row" role="listitem" tabindex="0" data-a="nop" data-card="${c.id}"><i class="sq" style="background:${colorOf(c.id)};justify-self:center"></i><div><div class="nm"><span class="nmt">${esc(n)}</span></div><div class="pa">${esc(ct(e, c, Tf.cardTf(c)))}</div></div>${e && !c.raw ? tfSel(c) + condSel(e, c) : `<span class="tfx">${Tf.tfName(Tf.cardTf(c))}</span><span></span>`}<div class="nums">${e && !c.raw && !c.op && !Fo.optOf(e, c)?.pick ? valsH(e, c) : ''}</div><button type="button" class="im-add rm" data-a="del:${c.id}" aria-label="Remove ${esc(n)}">Remove</button></div>` }).join('') || '<div class="im-empty">Nothing on this screen yet. Choose All indicators to add one.</div>';
  else if (V.addView === 'my') h = ctx.metrics!.map((m: any) => `<div class="im-row" role="listitem" tabindex="0" data-a="addm:${m.item_id}"><span></span><div><div class="nm"><span class="nmt">${esc(m.name)}</span></div><div class="pa">${esc(metricSub(m))}</div></div><span></span><span></span><span></span><button type="button" class="im-add" data-a="addm:${m.item_id}" aria-label="Add ${esc(m.name)}">Add</button></div>`).join('') || '<div class="im-empty">No metrics saved yet. Open a condition, choose Custom, change its numbers, then press Save as My metric.</div>';
  else if (V.addView === 'fav') h = ctx.entries.filter(e => V.fav.has(e.key)).map(e => imRow(e, 'fav', sigs)).join('') || '<div class="im-empty">No favorites yet. Press the star beside an indicator.</div>';
  else h = SEC.map(([k, t]) => { const xs = inSec(k).filter(e => !q || En.matches(e, q)); return xs.length && !(q && k === 'EDGE') ? `<div class="im-sec" data-sec="${k}">${t}<span class="im-sec-n">${xs.length}</span></div>${xs.map(e => imRow(e, k, sigs)).join('')}` : '' }).join('') || `<div class="im-empty">No indicator found for “${esc(q)}”. Try a shorter word.</div>`;
  draw(L, h); L.scrollTop = top; $('imCount').textContent = `${S.cards.length} of ${CMAX} conditions on this screen`;
}
const VIEWS = ['on', 'my', 'fav'];
function navTo(k: string) {
  const L = $('imList'), was = VIEWS.includes(V.addView); if (VIEWS.includes(k)) { V.addView = k; V.addQ = ''; ($('imSearch') as HTMLInputElement).value = ''; drawAdd(); L.scrollTop = 0; return }
  if (V.addQ && !L.querySelector(`[data-sec="${k}"]`)) { V.addQ = ''; ($('imSearch') as HTMLInputElement).value = '' }
  V.addView = k; if (was || !L.querySelector('[data-sec]')) { drawAdd() } drawAdd(); spyHold = Date.now() + 250; const s = k === 'all' ? null : L.querySelector<HTMLElement>(`[data-sec="${k}"]`); L.scrollTop = s ? secTop(L, s) : 0;
}
const secTop = (L: HTMLElement, s: HTMLElement) => { const n = s.nextElementSibling as HTMLElement; return n.offsetTop - L.offsetTop - s.offsetHeight };
function bindAdd() {
  const L = $('imList'), box = document.querySelector<HTMLElement>('.im-box')!, inp = $('imSearch') as HTMLInputElement;
  inp.oninput = () => { V.addQ = inp.value; V.addView = 'all'; drawAdd(); L.scrollTop = 0 };
  L.onscroll = () => { if (Date.now() < spyHold || VIEWS.includes(V.addView)) return; let k = 'all'; for (const s of L.querySelectorAll<HTMLElement>('[data-sec]')) if (secTop(L, s) <= L.scrollTop + 4) k = s.dataset.sec!; if (L.scrollTop < 4) k = 'all'; if (k !== V.addView) { V.addView = k; document.querySelectorAll<HTMLElement>('#imNav button').forEach(b => { const o = b.dataset.a === 'nav:' + k; b.classList.toggle('on', o); o ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current') }) } };
  const drag = (el: HTMLElement, mv: (dx: number, dy: number, r: DOMRect) => void) => { el.onpointerdown = ev => { if ((ev.target as HTMLElement).closest('button,input')) return; const r = box.getBoundingClientRect(), x = ev.clientX, y = ev.clientY; el.setPointerCapture(ev.pointerId); el.onpointermove = e => mv(e.clientX - x, e.clientY - y, r); el.onpointerup = () => { el.onpointermove = null }; ev.preventDefault() } };
  const at = (l: number, t: number) => { box.style.position = 'absolute'; box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, l)) + 'px'; box.style.top = Math.max(8, Math.min(innerHeight - box.offsetHeight - 8, t)) + 'px' };
  const size = (r: DOMRect, w: number, h: number) => { at(r.left, r.top); box.style.width = Math.max(560, Math.min(innerWidth - r.left - 8, w)) + 'px'; box.style.height = Math.max(400, Math.min(innerHeight - r.top - 8, h)) + 'px' };
  drag(document.querySelector('.im-head')!, (dx, dy, r) => at(r.left + dx, r.top + dy)); drag(document.querySelector('.im-rz-r')!, (dx, _d, r) => size(r, r.width + dx, r.height)); drag(document.querySelector('.im-rz-b')!, (_d, dy, r) => size(r, r.width, r.height + dy)); drag(document.querySelector('.im-rz-c')!, (dx, dy, r) => size(r, r.width + dx, r.height + dy));
  const sp = document.querySelector<HTMLElement>('.im-split')!, body = document.querySelector<HTMLElement>('.im-body')!, setN = (w: number) => body.style.setProperty('--im-nav', Math.max(160, Math.min(320, w)) + 'px'); drag(sp, (() => { let w0 = 210; sp.addEventListener('pointerdown', () => { w0 = $('imNav').offsetWidth }); return (dx: number) => setN(w0 + dx) })());
  sp.onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') setN($('imNav').offsetWidth + (e.key === 'ArrowLeft' ? -16 : 16)) };
}

/* More filters */
const NODATA: [string, string][] = [['Free float', 'no free-float data yet'], ['Board (Main, Development, Acceleration)', 'no board data yet'], ['Special notations (UMA, suspension)', 'no notation data yet'], ['Fundamentals (PER, PBV, ROE, dividend yield)', 'no financial statements yet']];
const tri = (g: string, c: { v: string; t: string; n: number }) => { const s = stOf(g, c.v); return `<button type="button" class="btn pc${s === 'in' ? ' on' : s === 'out' ? ' ex' : ''}" data-a="tri:${g}:${esc(c.v)}" aria-pressed="${s ? 'true' : 'false'}" aria-label="${esc(c.t)}: ${s === 'in' ? 'included' : s === 'out' ? 'excluded' : 'no filter'}">${s ? ic(s === 'in' ? 'check' : 'x') : ''}${esc(c.t)} <i>${nf(c.n)}</i></button>` };
function moreWin() {
  const u = U(), un = rowsU.filter(r => !r.sector).length, hc = hiddenCounts(rowsU), hint = '<span>Click to include, again to exclude, again to clear</span>';
  const ind = () => { const secs = lst('sectors_in'); let xs = choices('industry'); if (V.onlySec && secs.length) { const ok = new Set(rowsU.filter(r => secs.includes(r.sector!)).map(r => r.industry)); xs = xs.filter(x => ok.has(x.v) || stOf('industry', x.v)) } return `<div class="wrp">${xs.map(c => tri('industry', c)).join('')}</div>` };
  const vals = ctx.entries.filter(e => e.available && e.key !== Cap.CAP_ENTRY && e.opts.some(o => o.kind === 'value' && !o.disabled)), gs = SEC.filter(s => s[0] !== 'EDGE');
  const mrow = (f: Card) => { const i = S.universe.filters.indexOf(f), e = ctx.byKey.get(f.entry!)!, o = Fo.optOf(e, f), os = e.opts.filter(x => x.kind === 'value' && !x.disabled); return `<div class="mf"><select class="sel" data-f="${i}" data-fk="key" aria-label="Metric">${gs.map(([k, t]) => { const xs = vals.filter(x => x.group === k); return xs.length ? `<optgroup label="${t}">${optsH(xs.map(x => [x.key, x.label]), f.entry!)}</optgroup>` : '' }).join('')}</select><select class="sel" data-f="${i}" data-fk="op" aria-label="Comparison">${optsH(os.map(x => [x.key, x.label]), f.opt!)}</select><span class="vrow"><input class="inp" type="number" step="any" data-f="${i}" data-fk="value" value="${esc(f.value)}" aria-label="${o?.between ? 'From' : 'Value'}">${o?.between ? unit('–') + `<input class="inp" type="number" step="any" data-f="${i}" data-fk="value2" value="${esc(f.value2)}" aria-label="To">` : ''}${unit(Fo.displayUnit(o?.unit))}</span>${xb('Remove this filter', 'fdel:' + i)}</div>` };
  const B: Record<string, () => string> = {
    sector: () => `<div class="wrp">${choices('sector').map(c => tri('sector', c)).join('')}</div>${un ? `<label class="one"><input type="checkbox" data-u="unc"${u.include_unclassified ? ' checked' : ''}>Keep the ${pl(un, 'stock')} without a sector</label>` : ''}`,
    industry: ind, index: () => `<div class="wrp">${choices('index').map(c => tri('index', c)).join('')}</div>`, group: () => `<div class="wrp">${choices('group').map(c => tri('group', c)).join('')}</div><p class="nt">Groups as listed by Stockbit. They do not prove who owns or controls a company.</p>`,
    liq: () => `<div class="fr"><span>Value traded a day, 20-session average</span>${advRow()}<span>Price</span><div class="vrow cr">${unit('At least Rp')}<input class="inp" type="number" min="0" step="any" data-u="price" value="${u.price_min ?? ''}" placeholder="any" aria-label="Price, at least"></div><span>Price history</span><div class="vrow cr">${unit('At least')}<input class="inp" type="number" min="1" step="1" data-u="hist" value="${u.min_history_bars ?? ''}" placeholder="any" aria-label="Daily bars, at least">${unit('daily bars')}</div><span>Only these stocks</span><input class="inp" type="text" data-u="tickers" value="${esc((u.tickers || []).join(', '))}" placeholder="BBCA, TLKM" aria-label="Only these stocks"></div>`,
    cap: () => { const r = Cap.capRangeOf(S.universe.filters), b = Cap.bucketOf(r); return `<div class="wrp">${Cap.CAP_BUCKETS.map(x => `<button type="button" class="btn pc${b === x.name ? ' on' : ''}" aria-pressed="${b === x.name}" data-a="cap:${x.name}">${x.name} <i>${esc(Cap.capRangeText(x))}</i></button>`).join('')}</div>${capRow(r)}` },
    metric: () => `${mfs().map(mrow).join('')}<button type="button" class="btn sm" data-a="fadd"${mfs().length >= FMAX ? ` disabled title="At most ${FMAX} metric filters"` : ''}>${ic('plus')}Add a metric filter</button>`,
    quality: () => `<div class="tg"><span>Hide stocks without a trade on ${day(ED)}<small>${pl(hc.stale, 'stock')}. Shown with a remark while this is off.</small></span>${sw(!!u.traded_on_eval_date, 'Hide stale stocks', 'uq:traded_on_eval_date')}</div><div class="tg"><span>Hide stocks with a price break<small>${pl(hc.breaks, 'stock')} with a split or another jump that distorts the history.</small></span>${sw(!!u.exclude_price_breaks, 'Hide price breaks', 'uq:exclude_price_breaks')}</div>` };
  const gsS = F_GROUPS.filter(g => !V.fset || g[2]());
  return `<div class="ov"><div class="dialog" style="--w:980px" role="dialog" aria-modal="true" aria-label="More filters"><div class="dialog-head"><strong>More filters</strong>${xb('Close', 'close')}<p>Which stocks take part, before any indicator is checked.</p></div><div class="win2 fw"><nav class="nav" aria-label="Filter groups">${F_GROUPS.map(([k, t, s]) => `<button type="button" data-a="fg:${k}"${k === V.fgrp ? ' class="on" aria-current="true"' : ''}><span>${t}</span><small>${esc(s() || 'All stocks')}</small></button>`).join('')}<hr><button type="button" data-a="fg:na"${V.fgrp === 'na' ? ' class="on" aria-current="true"' : ''}><span>Not available yet</span><i>${NODATA.length}</i></button></nav>
<div class="lst fsc" data-sc="f">${gsS.map(([k, t]) => `<div class="sect" data-fs="${k}"><h3>${t} ${['sector', 'industry', 'index', 'group'].includes(k) ? hint : ''}${k === 'industry' ? `<span class="sw">Only in the chosen sectors${sw(V.onlySec, 'Only in the chosen sectors', 'onlysec')}</span>` : ''}</h3>${B[k]()}</div>`).join('') || '<div class="sect"><p class="nt">No filter is set.</p></div>'}${V.fset ? '' : `<div class="sect" data-fs="na"><h3>Not available yet</h3>${NODATA.map(([a, b]) => `<p class="na"><b>${a}</b> ${b}</p>`).join('')}</div>`}</div></div>
<div class="dialog-foot"><button type="button" class="btn" data-a="ureset">${ic('a-reset')}Reset filters</button><label class="one"><input type="checkbox" data-u="fset"${V.fset ? ' checked' : ''}>Show only filters that are set</label><span class="gr"></span><span id="fcnt">${count()}</span><button type="button" class="btn primary" data-a="close">Done</button></div></div></div>`;
}
function bindSpy(l: HTMLElement) { l.onscroll = () => { if (Date.now() < spyHold) return; const L = document.querySelector<HTMLElement>('.fsc')!; let k = ''; L.querySelectorAll<HTMLElement>('[data-fs]').forEach(s => { if (s.offsetTop - L.offsetTop <= L.scrollTop + 24) k = s.dataset.fs! }); if (L.scrollTop + L.clientHeight >= L.scrollHeight - 2) k = 'na'; if (k && k !== V.fgrp) { V.fgrp = k; document.querySelectorAll<HTMLElement>('.nav button').forEach(b => { const o = b.dataset.a === 'fg:' + k; b.classList.toggle('on', o); o ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current') }) } } }
const uLite = () => { edited(); const c = count(); if ($('cnt')) $('cnt').innerHTML = c; if ($('fcnt')) $('fcnt').innerHTML = c; head(); staleBar() };
function ufield(el: HTMLInputElement, typing: boolean) {
  const k = el.dataset.u!, u = U(), n = el.value.trim() === '' ? null : Number(el.value), ok = n == null || (Number.isFinite(n) && n >= 0);
  if (k === 'unc') { u.include_unclassified = el.checked; return edited(), redraw() } if (k === 'fset') { V.fset = el.checked; return drawWin() }
  if (k === 'tickers') { if (typing) return; const xs = el.value.toUpperCase().split(/[\s,;]+/).filter(Boolean), bad = xs.filter(x => !byTk.has(x)); u.tickers = xs.filter(x => byTk.has(x)); if (!u.tickers.length) u.tickers = null; edited(); redraw(); if (bad.length) toast(`Not an IDX stock here: ${bad.join(', ')}`); return }
  if (!ok) { el.setAttribute('aria-invalid', 'true'); return } el.removeAttribute('aria-invalid');
  if (k === 'adv') u.adv20_min_idr = n ? n * 1e9 : null; if (k === 'price') u.price_min = n || null; if (k === 'hist') u.min_history_bars = n ? Math.round(n) : null;
  if (k === 'capmin' || k === 'capmax') { const r = { ...Cap.capRangeOf(S.universe.filters), [k === 'capmin' ? 'min' : 'max']: n }; if (r.min != null && r.max != null && r.min > r.max) { el.setAttribute('aria-invalid', 'true'); return } S.universe.filters = Cap.withCapRange(S.universe.filters, r) }
  if (typing) return uLite(); edited(); redraw();
}
function ffield(el: HTMLInputElement, typing: boolean) {
  const f = S.universe.filters[Number(el.dataset.f)], k = el.dataset.fk!; if (!f) return;
  if (k === 'key') { const e = ctx.byKey.get(el.value)!; S.universe.filters[Number(el.dataset.f)] = mfOf(e, f.id) } else if (k === 'op') { f.opt = el.value; const o = Fo.optOf(ctx.byKey.get(f.entry!)!, f); if (o?.between && f.value2 === '') f.value2 = f.value } else (f as any)[k] = el.value.trim() === '' ? '' : Number(el.value);
  if (typing) return uLite(); edited(); redraw();
}
const mfOf = (e: Entry, id?: string) => { const o = e.opts.find(x => x.key === e.def.opt && x.kind === 'value' && !x.disabled) || e.opts.find(x => x.kind === 'value' && !x.disabled)!; const c = Fo.newCard(e, S.universe.filters.map(f => f.id), { opt: o.key }); if (c.value === '') c.value = 0; if (id) c.id = id; return c };

/* ---- actions ---- */
const all = () => { head(); bar(); builder(); results(); detail(); if (V.win === 'add') drawAdd() };
const redraw = () => { all(); if (V.win === 'more') drawWin(); if (popK) drawPop() };
const run = (f: () => void) => { f(); edited(); redraw() };
const download = (t: string, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000) };
const framed = (() => { try { return window.self !== window.top } catch { return true } })();   // a viewer's frame may not start a download
const csv = (rows: Row[]) => { if (framed) return toast('This preview cannot save files. Open the HTML file in your browser to export.'); const R = ctx.R!, cs = tableCards(); download(csvText(rows, cs.map(c => ({ id: c.id, text: `${Fo.cardName(St.entryOf(c), c)}: ${Fo.condText(St.entryOf(c), c, tfT(c))}` })), metaOf(R.name || S.name, R.run, { evaluation_date: ED, published_at: cat.data.published_at, versions: cat.versions })), `${slug(R.name || S.name)}-${ED}.csv`); toast(`${pl(rows.length, 'row')} exported (dummy data)`) };
const now = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), nid = () => Math.random().toString(36).slice(2, 10);
const ACT: Record<string, (a: string, el: HTMLElement) => void> = {
  screen: () => screenNow(), reset: () => { load(St.definitionOf({ universe: St.freshUniverse(), cards: [], logic: 'all', atLeast: 2 }), 'Untitled screen', null); S.q = ''; S.nearMiss = false; screenNow(true); toast('Screen reset: every stock, no conditions') },
  preset: id => { const p = St.presetOf(id)!; closePop(); load(p.definition, p.name, { kind: 'preset', id }); S.nearMiss = false; all() },
  opens: id => { const s = ctx.saved!.find((x: any) => x.item_id === id) as any; closePop(); load(s.definition, s.name, { kind: 'saved', item_id: id, revision: 1 }); screenNow(true); toast(`${s.name} opened`) },
  save: () => { const src = S.source; ask({ t: 'Save screen', p: 'Conditions, filters and the timeframe are saved, not the results.', b: `<label class="fld"><span>Name</span><input class="inp" id="sn" maxlength="60" value="${esc(src?.kind === 'preset' && !S.dirty ? S.name + ' (mine)' : S.name === 'Untitled screen' ? '' : S.name)}" placeholder="My screen"></label><p class="nt" id="snn"></p>`, ok: 'Save screen', go: () => { const n = ($('sn') as HTMLInputElement).value.trim(); if (!n) return 'Give the screen a name.'; const old = ctx.saved!.find((x: any) => x.name === n) as any, it: any = { item_id: old?.item_id || nid(), name: n, when: now(), definition: St.definitionOf() }; ctx.saved = [it, ...ctx.saved!.filter((x: any) => x !== old)]; keepLists(); S.name = n; S.source = { kind: 'saved', item_id: it.item_id, revision: 1 }; S.dirty = false; toast(`${n} saved`) } }) },
  savem: id => { const c = S.cards.find(x => x.id === id)!, e = St.entryOf(c)!; if (S.errors[id]) return toast('Fix the marked field first.'); ask({ t: 'Save as My metric', p: `${e.label} with your numbers, ready to add to any screen.`, b: `<label class="fld"><span>Name</span><input class="inp" id="mn" maxlength="40" value="${esc(`${shortOf(e) || e.label} ${Fo.shortPv(e, c)}`.trim().slice(0, 40))}"></label><p class="nt" id="snn"></p>`, ok: 'Save metric', go: () => { const n = ($('mn') as HTMLInputElement).value.trim(); if (!n) return 'Give the metric a name.'; const old = ctx.metrics!.find((x: any) => x.name === n) as any, m: any = { item_id: old?.item_id || nid(), name: n, entry: e.key, params: { ...c.params } }; ctx.metrics = [m, ...ctx.metrics!.filter((x: any) => x !== old)]; c.metric = { item_id: m.item_id, name: n, params: { ...c.params } } as any; keepLists(); toast(`${n} saved to My metrics`) } }) },
  addm: id => { const m = ctx.metrics!.find((x: any) => x.item_id === id) as any, e = ctx.byKey.get(m.entry)!; if (addCard(e, { params: { ...m.params }, metric: { item_id: id, name: m.name, params: { ...m.params } } as any })) { all(); toast(`${m.name} added`) } },
  delm: id => { const m = ctx.metrics!.find((x: any) => x.item_id === id) as any; ask({ t: `Delete ${m.name}?`, p: 'Conditions that already use it keep their numbers.', b: '', ok: 'Delete metric', go: () => { ctx.metrics = ctx.metrics!.filter((x: any) => x !== m); S.cards.forEach(c => { if (c.metric?.item_id === id) delete c.metric }); keepLists(); toast(`${m.name} deleted`) } }) },
  dels: id => { const m = ctx.saved!.find((x: any) => x.item_id === id) as any; ask({ t: `Delete ${m.name}?`, p: 'The saved screen is removed. What is open now stays.', b: '', ok: 'Delete screen', go: () => { ctx.saved = ctx.saved!.filter((x: any) => x !== m); if (S.source?.kind === 'saved' && S.source.item_id === id) S.source = null; keepLists(); toast(`${m.name} deleted`) } }) },
  tab: k => { V.tab = k; builder() }, hide: () => { V.hide = !V.hide; builder(); fitRows() }, rename: () => { V.rename = true; head() }, fold: () => { V.fold = !V.fold; bar(); fitRows() }, pexp: () => { V.pexp = !V.pexp; bar(); fitRows() }, pcat: k => { V.pcat = k; bar(); fitRows() }, dv: k => { V.dv = k; detail() }, per: k => { S.perf = k as any; detail() },
  hdone: () => { const a = popA; closePop(); a?.focus() }, hrun: () => { closePop(); if (pending()) screenNow() }, cz: k => { const e = [...document.querySelectorAll<HTMLElement>('.czb')].find(x => x === document.activeElement), s = (e?.dataset.s || '') + k; V.cz = V.cz === s ? '' : s; drawAdd() },
  dups: id => { const s = ctx.saved!.find((x: any) => x.item_id === id) as any; let n = s.name + ' copy', i = 2; while (ctx.saved!.some((x: any) => x.name === n)) n = `${s.name} copy ${i++}`; ctx.saved = [{ ...s, item_id: nid(), name: n, when: now() }, ...ctx.saved!]; keepLists(); all(); toast(`${n} saved`) },
  logic: k => run(() => { S.logic = k as any; if (k === 'at_least') S.atLeast = Math.max(1, Math.min(S.atLeast, St.activeCards().length || 1)) }),
  clear: () => { const old = S.cards, on = [...V.open]; run(() => { S.cards = []; S.errors = {}; V.open.clear() }); toast('Conditions cleared', () => run(() => { S.cards = old; old.forEach(check); on.forEach(x => V.open.add(x)) })) },
  card: id => { V.open.has(id) ? V.open.delete(id) : V.open.add(id); builder() }, on: id => run(() => { const c = S.cards.find(x => x.id === id)!; c.on = !c.on }),
  del: id => { const i = S.cards.findIndex(c => c.id === id), c = S.cards[i], n = Fo.cardName(St.entryOf(c), c); run(() => { S.cards = S.cards.filter(x => x !== c); delete S.errors[id]; Tf.rebase() }); toast(`${n} removed`, V.win ? undefined : () => run(() => { S.cards.splice(i, 0, c); check(c) })) },
  mode: a => { const [id, m] = a.split(':'), c = S.cards.find(x => x.id === id)!, e = St.entryOf(c)!; if (m === 'c') { S.open.add(id); return builder() } S.open.delete(id); const cus = Fo.isCustom(e, c) || S.errors[id]; c.params = En.withPins(e, En.defaultParams(e), c.opt); Fo.syncMetric(c); S.errors[id] = {}; check(c); if (cus) edited(); all() },
  add: () => { V.addQ = ''; V.addView = 'all'; openWin('add') }, quick: k => { const e = ctx.byKey.get(k)!; if (addCard(e)) { all(); toast(`${e.label} added`) } },
  addi: k => { const e = ctx.byKey.get(k)!, { id: _i, ...d } = draftOf(e); if (S.errors[draftId(e)]) return toast('Fix the marked field first.'); if (addCard(e, structuredClone(d))) { if (V.win) V.open.delete(S.cards[S.cards.length - 1].id); all(); toast(`${e.label} added`); const l = $('condList'); if (l) l.scrollTop = l.scrollHeight } }, nop: () => {},
  fav: k => { V.fav.has(k) ? V.fav.delete(k) : V.fav.add(k); store.set('scrmock.fav', [...V.fav]); drawAdd() }, nav: k => navTo(k),
  menu: (k, el) => { if (k.startsWith('hc:')) V.tab = 'cond'; menu(k, el) }, more: g => { if (g) V.fgrp = g; else V.fgrp = 'sector'; V.fset = false; openWin('more') }, close: () => closeWin(), undo: () => { const f = undoFn; $('toast').innerHTML = ''; f?.() },
  fg: k => { V.fgrp = k; if (V.fset) { V.fset = false; drawWin() } spyHold = Date.now() + 250; const L = document.querySelector<HTMLElement>('.fsc')!, s = L.querySelector<HTMLElement>(`[data-fs="${k}"]`); document.querySelectorAll<HTMLElement>('.nav button').forEach(b => { const o = b.dataset.a === 'fg:' + k; b.classList.toggle('on', o) }); if (s) L.scrollTop = s.offsetTop - L.offsetTop },
  tri: a => { const i = a.indexOf(':'); run(() => cycle(a.slice(0, i), a.slice(i + 1))) }, lclear: g => run(() => { for (const k of LISTS[g]) U()[k] = [] }), ureset: () => run(() => { S.universe = St.freshUniverse() }), uq: k => run(() => { U()[k] = !U()[k] }), onlysec: () => { V.onlySec = !V.onlySec; drawWin() },
  cap: n => run(() => { S.universe.filters = n ? Cap.toggleBucket(S.universe.filters, n) : Cap.withCapRange(S.universe.filters, { min: null, max: null }) }), adv: v => { run(() => { U().adv20_min_idr = Number(v) || null }); closePop() }, tf: t => { closePop(); Tf.setBase(t) },
  fadd: () => run(() => { S.universe.filters.push(mfOf(ctx.byKey.get('I13')!)) }), fdel: i => run(() => { S.universe.filters.splice(Number(i), 1) }),
  csv: () => { closePop(); csv(shown()) }, bulkcsv: () => csv(shown().filter(r => S.sel.has(r.ticker))), dup: () => { closePop(); S.name = S.name + ' copy'; S.source = null; S.dirty = false; all(); toast('Duplicated. Save it to keep it.') }, method: () => ask({ t: 'Method and sources', b: `<p class="nt">${esc(Tx.methodText(ED))}</p>` }),
  bulkw: () => { S.sel.forEach(t => ctx.watch!.add(t)); keepLists(); const n = S.sel.size; S.sel.clear(); results(); toast(`${pl(n, 'stock')} added to the watchlist`) }, clearsel: () => { S.sel.clear(); results() },
  watch: t => { const w = ctx.watch!; w.has(t) ? w.delete(t) : w.add(t); keepLists(); results(); toast(w.has(t) ? `${t} added to the watchlist` : `${t} removed from the watchlist`) },
  near: () => { S.nearMiss = !S.nearMiss; S.page = 1; if (S.nearMiss && !S.pick) S.pick = shown()[0]?.ticker ?? null; if (!S.nearMiss && ctx.R?.rows.find(r => r.ticker === S.pick)?.status === 'near') S.pick = shown()[0]?.ticker ?? null; results(); detail() }, loosen: () => { S.logic = 'at_least'; S.atLeast = St.activeCards().length - 1; edited(); screenNow(true) }, clearq: () => { S.q = ''; results() },
  sort: k => { S.sort = sortClick(S.sort as any, k, k === 'sym' || k === 'x:local:sector') as any; S.page = 1; results() }, clearsort: () => { S.sort = []; results() }, page: d => { S.page += Number(d); results(); $('tw').scrollTop = 0 }, colclear: () => { Xc.setColumns([]); redraw() },
  pick: t => { S.pick = t; V.detail = true; results(); detail() }, look: t => { S.pick = t; closePop(); results(); detail() }, closed: () => { V.detail = false; closePop(); results(); detail(); fitRows() },
  copy: () => { const u = byTk.get(S.pick!)!, t = [...document.querySelectorAll('.why2>div')].map(d => `${d.querySelector('span')!.firstChild!.textContent}: ${d.querySelector('b')!.textContent}`).join('; '); navigator.clipboard?.writeText(`${u.ticker} ${nf(u.last)} (${ED}). ${t}`).then(() => toast(`${u.ticker} copied`), () => toast('Your browser did not allow copying')) }, term: () => toast(`In EDGE this opens ${S.pick} in the Terminal`), x: () => {},
  // a button and Enter, not a form: a sandboxed viewer blocks a form's submit
  ok: () => { const m = dlg?.go?.(); if (m) { const n = $('snn'); if (n) { n.textContent = m; n.className = 'nt bad' } return } closeWin() },
  theme: t => { document.documentElement.dataset.theme = t },
};
const themeH = () => `<span id="thm">${seg([['light', 'Terang'], ['dark', 'Gelap']], document.documentElement.classList.contains('dark') ? 'dark' : 'light', 'Tema', 'theme')}</span>`;
let dragged = false, downOn: EventTarget | null = null, upOn: EventTarget | null = null; document.addEventListener('pointerdown', ev => { downOn = ev.target }, true); document.addEventListener('pointerup', ev => { upOn = ev.target }, true);
document.addEventListener('click', ev => {
  const t = ev.target as HTMLElement, a = t.closest<HTMLElement>('[data-a]');
  if (popK && t.isConnected && !t.closest('.mn,.bpk-pop') && !(popK === 'look' && t.closest('.lk')) && !(a && a.dataset.a === 'menu:' + popK)) closePop();
  if (t.classList.contains('ov') || t.classList.contains('im')) return downOn === t && upOn === t ? closeWin() : undefined;   // not at the end of a drag
  if (!a || dragged) return; const inner = t.closest('input,select,label'); if (inner && a.contains(inner) && a !== inner) return;
  const [n, ...r] = a.dataset.a!.split(':'); if (a.dataset.a === 'more') return ACT.more('', a); ACT[n]?.(r.join(':'), a);
});
const isNum = (e: any) => e.type === 'number';
document.addEventListener('input', ev => {
  const el = ev.target as HTMLInputElement, d = el.dataset;
  if (isNum(el)) { if (d.c) return field(el, true); if (d.u) return ufield(el, true); if (d.fk) return ffield(el, true); if (el.id === 'atl') { const v = Number(el.value), ok = Number.isInteger(v) && v >= 1 && v <= Math.max(1, St.activeCards().length); ok ? el.removeAttribute('aria-invalid') : el.setAttribute('aria-invalid', 'true'); if (ok) { S.atLeast = v; edited(); head(); staleBar() } } return }
  if (el.id === 'fq') { S.q = el.value; S.page = 1; results() } if (el.id === 'pq') { popQ = el.value; drawPop() } if (el.id === 'lkq') { popQ = el.value; if (!popQ.trim()) return closePop(); popK = 'look'; popA = el.closest('.srch'); drawPop() }
  if (el.id === 'sn' || el.id === 'mn') { const has = (el.id === 'sn' ? ctx.saved : ctx.metrics)!.some((x: any) => x.name === el.value.trim()); $('snn').className = 'nt'; $('snn').textContent = has ? `A ${el.id === 'sn' ? 'screen' : 'metric'} with this name exists. Saving replaces it.` : '' }
});
document.addEventListener('change', ev => {
  const el = ev.target as HTMLInputElement, d = el.dataset;
  if (d.m) { const i = d.m.indexOf(':'), k = d.m.slice(0, i), v = d.m.slice(i + 1); if (k === 'col') { const c = Xc.chosenColumns(); Xc.setColumns(el.checked ? [...c, v] : c.filter(x => x !== v)); return redraw() } return run(() => { const [a, o] = LISTS[k]; U()[o] = lst(o).filter(x => x !== v); U()[a] = lst(a).filter(x => x !== v); if (el.checked) U()[a].push(v) }) }
  if (d.sel) { el.checked ? S.sel.add(d.sel) : S.sel.delete(d.sel); return results() } if (el.id === 'selall') { const rows = [...document.querySelectorAll<HTMLElement>('tr[data-tk]')].map(r => r.dataset.tk!); rows.forEach(t => el.checked ? S.sel.add(t) : S.sel.delete(t)); return results() }
  if (el.id === 'per') { S.perPage = Number(el.value); S.page = 1; return results() } if (el.id === 'rn') return;
  if (isNum(el)) return; if (d.c) return field(el, false); if (d.u) return ufield(el, false); if (d.fk) return ffield(el, false);
});
const endRename = (keep: boolean) => { const i = $('rn') as HTMLInputElement; if (!V.rename || !i) return; V.rename = false; const n = i.value.trim(); if (keep && n && n !== S.name) { S.name = n; if (S.source) S.dirty = true } all() };
document.addEventListener('focusout', ev => { if ((ev.target as HTMLElement).id === 'rn') setTimeout(() => endRename(true)) });
document.addEventListener('keydown', ev => {
  const t = ev.target as HTMLElement, typing = /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) && !['checkbox'].includes((t as HTMLInputElement).type);
  if (t.id === 'rn' && (ev.key === 'Enter' || ev.key === 'Escape')) { ev.preventDefault(); return endRename(ev.key === 'Enter') }
  if (ev.key === 'Escape') { if (document.querySelector('.bpk-pop')) return; if (popK) { const a = popA; closePop(); a?.focus(); return } if (V.win) return closeWin() }
  if ((t.id === 'sn' || t.id === 'mn') && ev.key === 'Enter') { ev.preventDefault(); return ACT.ok('', t) }
  if (t.id === 'lkq' && ev.key === 'Enter') { const b = $('pop').querySelector<HTMLElement>('[data-a^="look:"]'); if (b) b.click(); return }
  if (popK && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && !isNum(t) && t.tagName !== 'SELECT') { const xs = [...$('pop').querySelectorAll<HTMLElement>('.menu-item:not([disabled]),.menu-item input:not([disabled])')].filter(x => x.tagName !== 'LABEL'), i = xs.indexOf(t); if (xs.length) { ev.preventDefault(); xs[(i + (ev.key === 'ArrowDown' ? 1 : -1) + xs.length) % xs.length].focus() } return }
  if (V.win === 'add') { const rows = [...document.querySelectorAll<HTMLElement>('.im-row')], i = rows.indexOf(t.closest('.im-row') as HTMLElement);
    if (ev.key === '/' && t.id !== 'imSearch') { ev.preventDefault(); return $('imSearch').focus() } if ((ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && !(t.tagName === 'SELECT' || isNum(t))) { if (t.classList.contains('im-split')) return; ev.preventDefault(); const n = i + (ev.key === 'ArrowDown' ? 1 : -1); return (n < 0 ? $('imSearch') : rows[Math.min(n, rows.length - 1)])?.focus() }
    if (ev.key === 'Enter' && t.classList.contains('im-row')) { ev.preventDefault(); return t.click() } if (ev.key === 'Enter' && t.id === 'imSearch' && V.addQ.trim()) { ev.preventDefault(); return rows[0]?.click() } }
  if (V.win && ev.key === 'Tab') { const f = [...$('layer').querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"]),input:not([disabled]),select,[tabindex="0"]')].filter(x => x.offsetParent), a = f[0], z = f[f.length - 1]; if (ev.shiftKey && t === a) { ev.preventDefault(); z.focus() } else if (!ev.shiftKey && t === z) { ev.preventDefault(); a.focus() } return }
  if (V.win) return;
  if ((ev.altKey && ev.code === 'KeyS') || ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter')) { ev.preventDefault(); if (pending()) screenNow(); return }
  if ((ev.altKey && ev.code === 'KeyA') || (ev.key === '/' && !typing)) { ev.preventDefault(); return ACT.add('', t) }
  if (t.matches?.('tr[data-tk]')) { const xs = [...document.querySelectorAll<HTMLElement>('tr[data-tk]')], i = xs.indexOf(t); if (ev.key === 'Enter') return ACT.pick(t.dataset.tk!, t); if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); const n = xs[Math.max(0, Math.min(xs.length - 1, i + (ev.key === 'ArrowDown' ? 1 : -1)))]; ACT.pick(n.dataset.tk!, n); document.querySelector<HTMLElement>(`tr[data-tk="${n.dataset.tk}"]`)?.focus() } }
});
addEventListener('resize', () => { fitRows(); if (popK) placePop() }); addEventListener('scroll', () => { if (popK) placePop() }, { passive: true });
bindBrokerPick();
{ const h = $('det'), id = h.id; h.id = 'dtb'; bindPerf(); h.id = id }   // the page's own hover and legend of "Stock vs IHSG", on the panel that stays
/* a column head is dragged to another place (layout/table.ts): the first three stay */
document.addEventListener('pointerdown', ev => {
  const h = (ev.target as HTMLElement).closest<HTMLElement>('.rs .tbl th[data-ck]'); if (!h || ev.button || h.classList.contains('l') || (ev.target as HTMLElement).closest('.hv')) return;
  const x0 = ev.clientX, k = h.dataset.ck!, w = $('tw'), keys = () => [...w.querySelectorAll<HTMLElement>('th[data-ck]:not(.l)')]; let on = false, to = -1; const mk = document.createElement('i'); mk.className = 'cdrop';
  const mv = (e: PointerEvent) => { if (!on) { if (Math.abs(e.clientX - x0) < 6) return; on = true; h.classList.add('drg'); w.append(mk) } const xs = keys(); to = xs.findIndex(x => { const q = x.getBoundingClientRect(); return e.clientX < q.left + q.width / 2 }); if (to < 0) to = xs.length; const q = (xs[to] ?? xs[xs.length - 1]).getBoundingClientRect(), a = w.getBoundingClientRect(); mk.style.left = (to < xs.length ? q.left : q.right) - a.left + w.scrollLeft - 1 + 'px'; if (e.clientX > a.right - 40) w.scrollLeft += 12 };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); mk.remove(); h.classList.remove('drg'); if (!on) return; dragged = true; setTimeout(() => { dragged = false });
    const ks = keys().map(x => x.dataset.ck!), f = ks.indexOf(k); ks.splice(f, 1); ks.splice(to > f ? to - 1 : to, 0, k); V.order = ks; store.set('scrmock.order', ks); results() };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
// the borders builder | results | detail, by the page's own rules (src/layout/panes.ts): limits, 480 px kept for the table,
// arrows (Shift: larger steps), Home or double-click for the default width, Enter on the left border folds the builder
{ type Side = 'lw' | 'rw'; const LIM = { lw: [264, 520], rw: [300, 640] }, g3 = $('g3'), host = { lw: $('bld'), rw: $('det') }, want = store.get<Record<Side, number | null>>('scrmock.panes', { lw: null, rw: null }), G = {} as Record<Side, HTMLElement>;
  const shown = (k: Side) => k === 'lw' ? !V.hide && innerWidth > 760 : V.detail && g3.clientWidth > 1172, w = (k: Side) => host[k].getBoundingClientRect().width;
  const w2 = (id: string) => $(id).getBoundingClientRect().width;
  const clamp = (k: Side, v: number) => { const o = k === 'lw' ? 'rw' : 'lw', side = o === 'lw' ? w('lw') : shown('rw') ? w('rw') : -16; return Math.round(Math.max(LIM[k][0], Math.min(LIM[k][1], g3.clientWidth - 32 - side - 480, v))) };
  const place = () => { $('res').classList.toggle('nar', w2('res') < 660); const a = g3.getBoundingClientRect(); for (const k of ['lw', 'rw'] as Side[]) { const g = G[k], r = host[k].getBoundingClientRect(); g.hidden = !shown(k); if (g.hidden) continue; g.style.left = (k === 'lw' ? r.right - a.left + 8 : r.left - a.left - 8) + 'px'; g.style.top = r.top - a.top + 'px'; g.style.height = r.height + 'px'; g.setAttribute('aria-valuenow', String(Math.round(r.width))) } };
  const apply = () => { for (const k of ['lw', 'rw'] as Side[]) want[k] == null || !shown(k) ? g3.style.removeProperty('--' + k) : g3.style.setProperty('--' + k, clamp(k, want[k]!) + 'px'); fitRows(); place() };
  const set = (k: Side, v: number | null) => { want[k] = v == null ? null : clamp(k, v); store.set('scrmock.panes', want); apply() };
  for (const [k, l] of [['lw', 'Resize the screen builder'], ['rw', 'Resize the stock detail']] as [Side, string][]) { const g = G[k] = document.createElement('div'); g.className = 'gutter'; g.dataset.k = k; g.tabIndex = 0; g.title = l + ' · double-click to reset';
    for (const [n, v] of [['role', 'separator'], ['aria-orientation', 'vertical'], ['aria-label', l], ['aria-valuemin', LIM[k][0]], ['aria-valuemax', LIM[k][1]]]) g.setAttribute(n as string, String(v));
    g.onpointerdown = ev => { if (ev.button) return; ev.preventDefault(); g.setPointerCapture(ev.pointerId); const x = ev.clientX, w0 = w(k); g.classList.add('drag'); document.body.classList.add('resizing');
      g.onpointermove = e => { want[k] = clamp(k, k === 'lw' ? w0 + e.clientX - x : w0 - e.clientX + x); apply() };
      g.onpointerup = g.onpointercancel = () => { g.onpointermove = g.onpointerup = g.onpointercancel = null; g.classList.remove('drag'); document.body.classList.remove('resizing'); store.set('scrmock.panes', want) } };
    g.ondblclick = () => set(k, null);
    g.onkeydown = ev => { const s = (ev.shiftKey ? 64 : 16) * (k === 'lw' ? 1 : -1), d: any = { ArrowRight: s, ArrowLeft: -s }; if (d[ev.key]) set(k, w(k) + d[ev.key]); else if (ev.key === 'Home') set(k, null); else if (ev.key === 'Enter' && k === 'lw') { ACT.hide('', g); document.querySelector<HTMLElement>('#bld [data-a^="hide"]')?.focus() } else return; ev.preventDefault() };
    g3.append(g) }
  let f = 0; const ro = new ResizeObserver(() => { f ||= requestAnimationFrame(() => { f = 0; place() }) }); [g3, host.lw, host.rw].forEach(x => ro.observe(x)); addEventListener('resize', apply); new MutationObserver(apply).observe(g3, { attributes: true, attributeFilter: ['class'] }); apply() }
const theme = () => { document.documentElement.classList.toggle('dark', document.documentElement.dataset.theme === 'dark'); $('thm').outerHTML = themeH() };
theme(); new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
(window as any).__m = { S, ctx, V, eng, load, screenNow, pending, all, byKey: ctx.byKey, addCard, colorOf, ACT };
const first = St.presetOf('bavg')!; load(first.definition, first.name, { kind: 'preset', id: 'bavg' }); V.open.add(S.cards[S.cards.length - 1].id); screenNow(true); requestAnimationFrame(() => { fitRows(); $('app').dataset.ready = '1' });
// a new version of the page keeps the screen that is open (claude.ai viewer)
const hot = (window as any).claude?.hot; hot?.snapshot?.(() => ({ def: St.definitionOf(), name: S.name, source: S.source })); hot?.ready?.((d: any) => { if (d?.def) { load(d.def, d.name, d.source); screenNow(true) } });
