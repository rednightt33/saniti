/* EXEC-SCREENER-ADD (user 2026-11-06: "saya mau cukup ada screenshot B saja, tapi di screenshot B tanpa ada tulisan open
   in detailed browser"): the one way to add a condition, the "Add a condition" window of the v21 reference (layout.js
   636-763 the window, 1004-1101 the rule and the "on the screen" test, 1206-1293 the picker), without the reference's
   "Open the detailed browser" button: the detailed Indicators window is gone from the page.
   Every door opens this window: the page action "Add indicator", Alt+A, "/", the builder's search box, its "+" and
   "Add indicator" tile, the quick chips of an empty builder (searched for that indicator) and the Add of the My metrics
   tab (opened on My metrics).
   Everything is read from the catalog: the indicators, their groups and counts, the conditions an indicator offers (its
   test forms: the card's own list), the threshold fields a condition needs with their defaults, units and limits
   (within_max), and why an indicator has no data. Validation is the card's (forms.ts cardErrors). A row is "on the
   screen" when a card produces the same wire test (forms.ts toWire), never by id (ERRORS M358). Adding is an edit like
   any other: a new card, the table out of date, no run until Screen now. The timeframe is shown as in the reference
   but cannot be chosen: the data is daily (product decisions 2-3; user 2026-11-06 "tetap di show saja, tapi dibuat
   unclickable"); 5m to 4h are greyed with their reason.
   The indicator's parameters (Length, Source, ...) are set in the row too, as on the card (user 2026-11-06, option A of
   the audit: "Seharusnya ini cukup konsisten"): the fields, their limits and their checks are the catalog's and the
   card's (entries.ts paramError), and the card added carries them. A condition on two lines of the indicator (a cross
   of two moving averages) shows the second line's parameters too ("2nd"), as the card does. */
import type { ConditionDef, ParamValue, SavedItem } from './core/contract.ts';
import { esc } from './format.ts';
import { IC, ico } from './icons.ts';
import { ctx, entryOf, S, ui } from './state.ts';
import { defaultParams, depthHint, entrySearch, flowBudget, flowSessions, flowWords, GHEAD, GORD, isFlowType, optionText, optOff, paramError, rangeText, shownParams, type Entry, type EntryParam, type Opt } from './entries.ts';
import { searchIndex, searchRank } from '../../shared/indicator-search.ts';
import { cardErrors, displayUnit, fromWire, gapFields, gapOfOpt, newCard, newCardId, optOf, syncMetric, toWire, type Card, cardReads } from './forms.ts';
import { closeDialog, dialog, toast, toastAction } from './dialogs.ts';
import { defaultOp, fieldHint, fieldMax, isSignal, measureOf, measuresFor, offersOperators, OP_WORDS, opFieldUnit, operatorTitle, opsFor, opText, plainOffered, secondOptions, seriesList, signalText, testOf, testsFor, withCmp, withMeasure, withTest, type OpState } from './operators.ts';
import { sideOf } from './texts.ts';
import { checkCard } from './builder.ts';
import { flowControlHtml, paramFieldValue, paramTitle } from './param-fields.ts';
import { tap } from '../../shared/touch-words.ts';   // UD81: touch words on a touch screen
import { edgeMark } from '../../shared/edge-mark.ts';   // UD665: the EDGE mark beside the name of EDGE's own indicators
import { onTimeframe } from '../../shared/bar-words.ts';   // ERRORS M632: an intraday condition counts bars, not sessions
import { capAllowsAdd, capText, cardTf, condSig, dailyOnlyOf, maxTimeframes, ownTf, rowTfHtml, testTf, withinUnit } from './timeframes.ts';

export const MY = 'My metrics', ON_SCREEN = '__on', ALL = 'All';
export type Sort = 'group' | 'az' | 'za';
const TIMEFRAMES = ['5m', '15m', '1h', '4h', 'Daily'];
export const NO_INTRADAY = 'No data yet: intraday bars are not in the market database.';

/* ---- the rule chosen per indicator before adding (the reference's RULE); defaults from the catalog --------------- */
type Params = Record<string, ParamValue>;
/* tf (EXEC-MULTI-TIMEFRAME F4): the row's chosen timeframe (timeframes.ts rowTfHtml); the card keeps it only above the
   screen's base (ownTf), left out it reads the base */
export interface Rule { opt: string; value: number | ''; value2: number | ''; within: number | ''; params: Params; second?: Params; op?: OpState; pick?: string; tf?: string;
  /** a gap condition's unit and Std dev sessions (EXEC-ALERT-LINE-GAP; forms.ts Card) */
  gapUnit?: Card['gapUnit']; gapN?: Card['gapN'] }
/** the condition select's choice that opens the universal operators (operators.ts; P3): the row's test is then the
    operator's, set in the Customize panel */
export const OP_OPT = '__op';
const RULE = new Map<string, Rule>();
export function ruleOf(e: Entry): Rule {
  if (H && H.e.key === e.key) return H.rule;      // the card opened from the results header (openCardCustomize)
  let r = RULE.get(e.key);
  if (!r) {
    r = { opt:e.def.opt, value:e.def.value, value2:e.def.value2, within:e.def.within, params:defaultParams(e) as Params };
    // an indicator with no condition of its own (a flow output of lots per transaction, P5c) opens on the operator
    if (!e.opts.some(o => !optOff(e, o, r!.params) && !o.pin) && offersOperators(e.ops, e)) { r.op = defaultOp(e.ops!, e, undefined, r.params); r.opt = OP_OPT }   // a Reference line condition is not its own (EXEC-FL-SD-REF)
    RULE.set(e.key, r);
  }
  return r;
}
/** tests and a new catalog: forget the rules chosen so far */
export function resetRules() { RULE.clear() }
/** a new rule option, with the value fields it needs filled from the catalog default when empty (as the card does) */
export function setOpt(e: Entry, opt: string) {
  const r = ruleOf(e);
  if (opt === OP_OPT) { if (offersOperators(e.ops, e)) { r.op ??= defaultOp(e.ops!, e, undefined, r.params); r.opt = OP_OPT } return }
  delete r.op;
  if (r.opt !== opt) { delete r.second; delete r.pick }   // the second line's defaults and a category choice belong to the condition
  r.opt = opt;
  const o = e.opts.find(x => x.key === opt);
  // a gap condition's unit and sessions are kept between above and below, and belong to it (EXEC-ALERT-LINE-GAP)
  const g = gapOfOpt(o, r); delete r.gapUnit; delete r.gapN; Object.assign(r, g);
  if (o?.value === 'input' && r.value === '') r.value = e.def.value;
  if (o?.between && r.value2 === '') r.value2 = e.def.value2 === '' ? (typeof r.value === 'number' ? r.value : 0) : e.def.value2;
}
const withinMax = () => ctx.catalog?.limits.find(l => l.name === 'within_max')?.value ?? 130;
/** the most "within" takes on this row: within_max, and on a flow indicator the broker sessions held (K1) */
const withinOf = (e: Entry) => { const S0 = flowSessions(e); return S0 == null ? withinMax() : Math.min(withinMax(), S0) };
/** on a flow indicator, the hint of a "within": about how many broker sessions the setup leaves (the worker judges) */
const withinHint = (e: Entry, params: Params, opt?: string) => e.flow ? depthHint(flowBudget(e, params, e.opts.find(o => o.key === opt)?.output), flowWords(e)) : '';
/** the card this rule adds (fresh id among the page's cards) */
export function cardOfRule(e: Entry, r = ruleOf(e)): Card {
  const c = newCard(e, S.cards.map(x => x.id), { opt:r.op ? e.def.opt : r.opt, value:r.value, value2:r.value2, within:r.within, params:{ ...r.params } as Card['params'],
    ...(r.pick !== undefined && !r.op ? { pick:r.pick } : {}),
    ...(r.gapUnit !== undefined && !r.op ? { gapUnit:r.gapUnit } : {}), ...(r.gapN !== undefined && !r.op ? { gapN:r.gapN } : {}),
    ...(r.second && !r.op ? { second:{ ...r.second } as Card['second'] } : {}), ...(r.op ? { op:r.op } : {}) });
  // the row's timeframe, only above the base, and never on a daily-only test (it reads daily whatever it holds)
  const own = ownTf(r.tf);
  if (own && !dailyOnlyOf(c)) c.tf = own;
  return c;
}
/** the condition reads two lines of the indicator, the second with its own parameters (as the card shows "2nd") */
const twoLines = (o: Opt | undefined) => !!o && (o.form === 'state_instance' || o.form === 'event_instance');
/** the rule's problems, field -> message: the card's own validation (forms.ts cardErrors) and each parameter's
    (entries.ts paramError, the card's check), keyed 'p.<key>' and 'p2.<key>' */
export function ruleErrors(e: Entry): Record<string, string> {
  const c = cardOfRule(e), out = cardErrors(e, c, withinMax());
  // a card's error under a parameter (a flow indicator's broker choice) is the row's p.<key>
  for (const k of Object.keys(out)) if (e.params.some(p => p.key === k)) { out[`p.${k}`] = `${e.params.find(p => p.key === k)!.label || k}: ${out[k].replace(/^[^:]*:\s*/, '')}`; delete out[k] }
  const lines: [string, Params][] = [['p', c.params as Params], ...(!c.op && twoLines(optOf(e, c)) ? [['p2', c.second as Params] as [string, Params]] : [])];
  for (const [k, vals] of lines) for (const p of e.params) {
    const msg = paramError(p, vals[p.key]);
    if (msg) out[`${k}.${p.key}`] = `${k === 'p2' ? '2nd ' : ''}${p.label || p.key}: ${msg}`;
  }
  // the counts of a row on an intraday timeframe are of its bars (ERRORS M632)
  const tf = cardTf(c);
  for (const k of Object.keys(out)) out[k] = onTimeframe(out[k], tf);
  return out;
}
/** a row's words in its timeframe's: sessions on daily, bars on an intraday one (ERRORS M632) */
const rowWords = (e: Entry) => { const tf = cardTf(cardOfRule(e)); return (t: string) => onTimeframe(t, tf) };

/* ---- rows ------------------------------------------------------------------------------------------------------ */
export interface AddItem {
  kind: 'ind' | 'metric'; key: string; label: string; group: string; sub: string; ok: boolean; why: string | null;
  entry: Entry | null; metric: SavedItem | null;
  /** the entry listed again under one of its collections (EDGE; EXEC-ALPHA-GROUP, the user 2026-12-06: "Muncul di
      keduanya"): shown only while the list is browsed by group, never in a search, On the screen or a sort by name */
  copy?: true;
}
const paramsText = (e: Entry) => { const ps = shownParams(e, defaultParams(e)); return ps.length ? ps.map(p => `${p.label || p.key} ${optionText(p, p.default)}`).join(' · ') : 'No parameters' };
/** a saved metric's card: its own test on its catalog entry (null when the entry is not in this catalog) */
function metricCard(m: SavedItem): { c: Card; e: Entry | null } | null {
  const test = (m.definition as { test?: unknown }).test; if (!test) return null;
  const c = fromWire({ id:newCardId(S.cards.map(x => x.id)), enabled:true, test } as ConditionDef, ctx.byKey);
  return { c, e:c.entry ? ctx.byKey.get(c.entry) ?? null : null };
}
function itemsAll(): AddItem[] {
  const ms: AddItem[] = (ctx.metrics || []).map(m => {
    const x = metricCard(m), ok = !!x?.e?.available;
    return { kind:'metric', key:'m:' + m.item_id, label:m.name, group:MY, sub:'Saved parameters', ok, why:ok ? null : (x?.e?.reason || 'Its indicator is not in this catalog.'), entry:x?.e ?? null, metric:m };
  });
  const es: AddItem[] = ctx.entries.map(e => ({ kind:'ind', key:e.key, label:e.label, group:e.group, sub:e.available ? paramsText(e) : (e.reason || 'No data'), ok:e.available, why:e.available ? null : e.reason, entry:e, metric:null }));
  const copies: AddItem[] = es.flatMap(it => (it.entry!.collections || []).map(c => ({ ...it, group:c, copy:true as const })));
  return [...ms, ...copies, ...es];
}
/** the wire test a row adds, canonical; '' when it cannot be built */
export function itemSig(it: AddItem): string {
  try {
    // EXEC-MULTI-TIMEFRAME F4: a test on its timeframe (the same test on another timeframe is another condition)
    if (it.kind === 'metric') { const t = (it.metric?.definition as { test?: unknown } | undefined)?.test; return t ? condSig(t, testTf(t)) : '' }
    if (!it.entry) return '';
    const c = cardOfRule(it.entry);
    return condSig(toWire(it.entry, c).test, cardTf(c));
  } catch { return '' }
}
/** the wire tests of the page's cards (switched off ones too: they are on the screen) */
export function screenSigs(): Set<string> {
  const out = new Set<string>();
  for (const c of S.cards) { try { out.add(condSig(toWire(entryOf(c), c).test, cardTf(c))) } catch { /* a card the page cannot write */ } }
  return out;
}
/** the catalog's collections (EDGE: the groups an entry is listed in besides its own; EXEC-ALPHA-GROUP), in the order
    the catalog first names them */
const collections = () => [...new Set(ctx.entries.flatMap(e => e.collections || []))];
/** the catalog's groups in the page's order, with their counts (counts ignore the search): the collections first (they
    hold Technical and Flow entries alike), then the categories */
export function groupsOf(): { g: string; label: string; n: number }[] {
  const seen = [...new Set(ctx.entries.map(e => e.group))], cols = collections().filter(c => !seen.includes(c));
  const order = [...GORD.filter(g => seen.includes(g)), ...seen.filter(g => !GORD.includes(g))];
  return [...cols.map(g => ({ g, label:GHEAD(g), n:ctx.entries.filter(e => e.collections?.includes(g)).length })),
    ...order.map(g => ({ g, label:GHEAD(g), n:ctx.entries.filter(e => e.group === g).length }))];
}
/** the rows shown: searched, filtered by the left panel's choice (On the screen, My metrics, or every indicator),
    sorted (by group in the catalog's order, or by name), the ones without data last */
export function listItems(q: string, g: string, sort: Sort): AddItem[] {
  const n = q.trim().toLowerCase(), on = screenSigs();
  // a collection's copies only while the list is browsed by group: a search, On the screen and a sort by name list an entry once
  let items = itemsAll().filter(it => !it.copy || (!n && g !== ON_SCREEN && sort === 'group'));
  /* EXEC-TERMINAL-REFINE R18 (the user 2026-12-15): the search shared with the Terminal and the Backtest
     (shared/indicator-search.ts, entries.ts entryFields); a saved metric by its name. The best matches first (exact,
     initials, the start of a word, the group, one typing slip, the description), then the order chosen */
  const rank = n ? new Map(items.map(it => [it, searchRank(it.entry && it.kind === 'ind' ? entrySearch(it.entry) : searchIndex({ name:it.label }), n)])) : null;
  if (rank) items = items.filter(it => rank.get(it)! > 0);
  if (g === ON_SCREEN) items = items.filter(it => it.ok && on.has(itemSig(it)));
  else if (g === MY) items = items.filter(it => it.kind === 'metric');
  else items = items.filter(it => it.kind === 'ind');
  const gi = new Map(groupsOf().map((x, i) => [x.g, i])), okFirst = (a: AddItem, b: AddItem) => Number(b.ok) - Number(a.ok);
  // a stable sort: inside a group the catalog's own order stays
  items.sort((a, b) => (rank ? rank.get(a)! - rank.get(b)! : 0) || (sort === 'group' ? ((gi.get(a.group) ?? 99) - (gi.get(b.group) ?? 99)) || okFirst(a, b)
    : okFirst(a, b) || (sort === 'za' ? b.label.localeCompare(a.label) : a.label.localeCompare(b.label))));
  return items;
}

/* ---- add and remove -------------------------------------------------------------------------------------------- */
/** add the row's condition: a new card (pending edit, no run); false with the reason when the rule is not valid */
export function addItem(it: AddItem): { ok: boolean; message: string } {
  if (!it.ok) return { ok:false, message:`${it.label}: ${it.why || 'no data'}` };
  if (it.kind === 'metric') {
    const x = it.metric && metricCard(it.metric); if (!x?.e) return { ok:false, message:`${it.label} cannot be added: its indicator is not in this catalog.` };
    x.c.metric = { item_id:it.metric!.item_id, name:it.label, params:{ ...x.c.params } };
    if (!capAllowsAdd(cardTf(x.c))) return { ok:false, message:`${it.label}: ${capText(maxTimeframes()!)}` };
    S.cards.push(x.c);
  } else {
    const e = it.entry!, er = Object.values(ruleErrors(e));
    if (er.length) return { ok:false, message:`${e.label}: ${er[0]}` };
    const c = cardOfRule(e);
    // EXEC-MULTI-TIMEFRAME F4: the plan's cap on the screen's timeframes (the worker refuses it all the same)
    if (!capAllowsAdd(cardTf(c))) return { ok:false, message:`${e.label}: ${capText(maxTimeframes()!)}` };
    S.cards.push(c);
  }
  S.bOpen = true; ui.markDirty(); ui.refresh('conds');
  return { ok:true, message:`${it.label} added${it.kind === 'ind' ? addedRule(it.entry!) : ''}` };
}
/** what the toast says after "added": the row's condition, or the operator's rule when the row adds an operator (its
    condition select reads "Operator…", which names nothing: the 20-question test, item E); '' when there is none */
function addedRule(e: Entry): string {
  const r = ruleOf(e), what = r.op && e.ops ? opText(e.ops, e, r.op, r.params as Params) : e.opts.find(o => o.key === r.opt)?.label || '';
  return what ? ` · ${rowWords(e)(what)}` : '';
}
/** remove every card that adds this row's test; returns them with their places (for Undo) */
export function removeItem(it: AddItem): { at: number; c: Card }[] {
  const sig = itemSig(it); if (!sig) return [];
  const gone: { at: number; c: Card }[] = [];
  S.cards.forEach((c, at) => { try { if (condSig(toWire(entryOf(c), c).test, cardTf(c)) === sig) gone.push({ at, c }) } catch { /* skip */ } });
  if (!gone.length) return gone;
  S.cards = S.cards.filter(c => !gone.some(x => x.c === c));
  for (const { c } of gone) delete S.errors[c.id];
  ui.markDirty(); ui.refresh('conds');
  return gone;
}
/** put removed cards back where they were (Undo) */
export function restore(gone: { at: number; c: Card }[]) {
  for (const { at, c } of gone) {
    if (S.cards.some(x => x.id === c.id)) c.id = newCardId(S.cards.map(x => x.id));
    S.cards.splice(Math.min(at, S.cards.length), 0, c);
  }
  ui.markDirty(); ui.refresh('conds');
}

/* ---- the window -------------------------------------------------------------------------------------------------- */
const FIRST_ROWS = 20;
const W = { q:'', g:ALL as string, sort:'group' as Sort, act:0, pop:null as number | null, items:[] as AddItem[], added:[] as boolean[], spyLock:0, rest:undefined as ReturnType<typeof setTimeout> | undefined, restFrom:0,
  /* user 2026-11-08 ("ketika kita klik customize ... muncul boxnya di tengah, bisa digedein, bisa dikecilin"): the Customize
     box's size and its shift from the middle, kept while the window is open (a row redraw draws the box again) */
  popBox:{ w:0, h:0, dx:0, dy:0 },
  /* user 2026-11-08 ("c. oke opsi 1"): the keyboard's row (the one Enter adds) is marked only once the keyboard is used
     (typing in the search, ↑ ↓); with the mouse no row looks hovered */
  kbd:false };
let root: HTMLElement | null = null, drawing = false;
const $q = <T extends HTMLElement>(sel: string) => root?.querySelector<T>(sel) ?? null;

/* user 2026-11-08 ("1 dan 2 benarkan"): the timeframe is one compact "Daily" control; 5m, 15m, 1h and 4h stay in its list,
   greyed, so the name column has the width (names and descriptions no longer cut). A click on it never adds the row
   (onClick: a select is the row's own control). */
const tfHtml = () => `<span class="tf-add"><select class="sel tf-sel" tabindex="-1" aria-label="Timeframe" title="Daily bars. ${esc(NO_INTRADAY)}">${TIMEFRAMES.map(t => t === 'Daily'
  ? '<option selected>Daily</option>' : `<option disabled>${t} · no data yet</option>`).join('')}</select></span>`;
/** the row's timeframe (EXEC-MULTI-TIMEFRAME F4, timeframes.ts rowTfHtml): a choice when the page serves an intraday
    timeframe; a saved metric's row adds on the screen's timeframe; the static Daily otherwise */
function rowTf(it: AddItem, i: number): string {
  try {
    if (it.kind === 'metric') { const t = (it.metric?.definition as { test?: unknown } | undefined)?.test; return rowTfHtml(t, undefined, null) ?? tfHtml() }
    const e = it.entry!, c = cardOfRule(e);
    return rowTfHtml(toWire(e, c).test, ruleOf(e).tf, `data-ai="${i}" data-af="tf"`) ?? tfHtml();
  } catch { return tfHtml() }
}
interface Field { f: 'value' | 'value2' | 'within'; lead: string; label: string; unit: string }
function fieldsOf(o: Opt | undefined, wu = 'sessions'): Field[] {
  const u = displayUnit(o?.unit), L: Field[] = [];
  if (o?.value === 'input') { if (o.between) L.push({ f:'value', lead:'from', label:'From', unit:u }, { f:'value2', lead:'to', label:'To', unit:u }); else L.push({ f:'value', lead:'value', label:'Value', unit:u }) }
  if (o?.within) L.push({ f:'within', lead:'within', label:'Within', unit:wu });
  return L;
}
const fdef = (e: Entry, f: Field['f']) => f === 'value2' ? (e.def.value2 === '' ? e.def.value : e.def.value2) : f === 'within' ? e.def.within : e.def.value;
function ruleHtml(it: AddItem, i: number): [string, string] {
  if (it.kind === 'metric') {
    const x = it.metric && metricCard(it.metric), o = x?.e ? optOf(x.e, x.c) : undefined;
    return [`<span class="rr-fixed" title="Saved with this metric">${esc(o?.label || 'Saved condition')}</span>`, '<span class="rr-none">—</span>'];
  }
  const e = it.entry!;
  return [`<span class="rr qs">${condSelect(e, i)}</span>`, `<span class="rr qt${W.pop === i ? ' open' : ''}">${settingsHtml(e, i)}</span>`];
}
/** the row's condition select: the indicator's conditions, and "Operator…" where it takes one */
function condSelect(e: Entry, i: number): string {
  const r = ruleOf(e), er = ruleErrors(e), tw = rowWords(e);
  const opOpt = offersOperators(e.ops, e) ? `<option value="${OP_OPT}" ${r.op ? 'selected' : ''} title="${esc(tw(operatorTitle(e.ops!, e, r.params)))}">Operator…</option>` : '';
  return `<select class="sel" data-af="opt" data-ai="${i}" aria-label="Condition for ${esc(e.label)}"${er.op ? ` aria-invalid="true" title="${esc(er.op)}"` : ''}>${e.opts.map(x => { const off = optOff(e, x, r.params); return `<option value="${esc(x.key)}" ${!r.op && x.key === r.opt ? 'selected' : ''} ${off ? `disabled title="${esc(tw(off))}"` : ''}>${esc(tw(x.label))}${off ? ' — not offered' : ''}</option>` }).join('')}${opOpt}</select>`;
}

/* ---- the settings column: every blue box of the row (user 2026-11-06, the HTML of ten options, then "Pokoknya kalau
   ada kotak biru lebih dari 2, berarti masuk customizable ... tinggi kolom setiap indikator harusnya sama ... tambahin
   juga parameter yang customizable ada berapa"): a box is a parameter of the indicator (and of its second line for a
   two-line condition) or a threshold field of the condition. Two boxes or fewer are shown in the row, on one line;
   more go behind a "Customize" button that shows how many there are and opens a panel (parameters, then the threshold
   under a thin rule, each with its default; Reset to default, Done; Escape closes it). The fields, their limits and
   checks are the card's either way. */
interface Box { name: string; control: string; unit: string; def: string; changed: boolean; thr: boolean; hint?: string; group?: boolean }
/** a parameter's control: the card's field (a select for options and true/false, else a number with the catalog's
    limits) */
function paramControl(e: Entry, p: EntryParam, i: number, v: ParamValue | undefined, def: ParamValue | undefined, second: boolean, err: string | undefined): string {
  const attr = second ? 'data-ap2' : 'data-ap', name = `${second ? '2nd ' : ''}${p.label || p.key}`;
  // a flow indicator's list, anchor date or broker codes (param-fields.ts)
  if (isFlowType(p)) return flowControlHtml(p, v, `${attr}="${esc(p.key)}" data-ai="${i}"`, `${name} of ${e.label}`, err || paramTitle(p, def), !!err)!;
  const common = `${attr}="${esc(p.key)}" data-ai="${i}" aria-label="${esc(name)} of ${esc(e.label)}"${err ? ` aria-invalid="true" title="${esc(err)}"` : ` title="${esc(`${rangeText(p) ? rangeText(p) + ' · ' : ''}default ${optionText(p, def as ParamValue)}`)}"`}`;
  return p.options ? `<select class="sel" ${common}>${p.options.map(x => `<option value="${esc(x)}" ${String(x) === String(v) ? 'selected' : ''}>${esc(optionText(p, x))}</option>`).join('')}</select>`
    : p.type === 'boolean' ? `<select class="sel" ${common}><option value="true" ${v === true ? 'selected' : ''}>true</option><option value="false" ${v === false ? 'selected' : ''}>false</option></select>`
    : `<input class="inp" type="number" ${p.min != null ? `min="${p.min}"` : ''} ${p.max != null ? `max="${p.max}"` : ''} step="${p.step ?? (p.integer ? 1 : 'any')}" value="${esc(Number.isFinite(v as number) ? v : '')}" style="--n:${String(v ?? '').length}" ${common}>`;
}
/** the blue boxes of a row, in order: its parameters, the second line's, then the threshold fields */
function boxesOf(e: Entry, i: number): Box[] {
  const r = ruleOf(e), c = cardOfRule(e), o = optOf(e, c), er = ruleErrors(e), out: Box[] = [], tw = rowWords(e);
  // a box's words in the row's timeframe's (ERRORS M632)
  const words = (B: Box[]) => B.map(b => ({ ...b, name:tw(b.name), def:tw(b.def), unit:tw(b.unit), ...(b.hint !== undefined ? { hint:tw(b.hint) } : {}) }));
  const d2 = !r.op && twoLines(o) ? newCard(e, [], { opt:r.opt }).second : null;
  // a list's checkbox group is a group of its own labels, never inside one label (a label names one control)
  // EXEC-FL-SD-REF: the fields the card shows (entries.ts shownParams: not the Reference line a condition sets, nor a number
  // of a line that is not chosen)
  for (const p of shownParams(e, c.params, cardReads(e, c))) out.push({ name:p.label || p.key, control:paramControl(e, p, i, c.params[p.key], p.default, false, er[`p.${p.key}`]), unit:'', def:optionText(p, p.default), changed:String(c.params[p.key]) !== String(p.default), thr:false, group:p.type === 'multi' });
  if (d2) for (const p of shownParams(e, c.second, cardReads(e, c))) out.push({ name:`2nd ${p.label || p.key}`, control:paramControl(e, p, i, c.second[p.key], d2[p.key], true, er[`p2.${p.key}`]), unit:'', def:optionText(p, d2[p.key]), changed:String(c.second[p.key]) !== String(d2[p.key]), thr:false });
  // EXEC-MULTI-TIMEFRAME F4: lengths count the bars of the row's timeframe (sessions on daily)
  const wu = withinUnit(cardTf(c));
  if (r.op && e.ops) { out.push(...opBoxes(e, r.op, i, er, c.params as Params, wu, tw)); return words(out) }
  // a category form's choice (EXEC-PINE-INDICATORS), a checkbox list as a flow list is
  if (o?.pick) out.push({ name:o.pick.label || o.pick.key, control:flowControlHtml(o.pick, c.pick, `data-af="pick" data-ai="${i}"`, `${o.pick.label || o.pick.key} of ${e.label}`, er.pick || '', !!er.pick)!,
    unit:'', def:optionText(o.pick, o.pick.default), changed:String(c.pick ?? '') !== String(o.pick.default ?? ''), thr:true, group:true });
  // a gap condition (EXEC-ALERT-LINE-GAP, ALERT_LINE_GAP_MOCKUP box 4): "At least" the amount, its unit and, in Std dev,
  // "Std dev over" N sessions (forms.ts gapFields: the card's fields)
  if (o?.form === 'gap') { out.push(...gapBoxes(e, c, i, er, wu)); return words(out) }
  for (const l of fieldsOf(o, wu)) {
    const v = r[l.f], d = fdef(e, l.f);
    const hint = l.f === 'within' ? withinHint(e, c.params as Params, c.opt) : '';
    out.push({ name:l.lead, unit:l.unit, def:hint ? `${d} · ${hint}` : String(d), changed:String(v) !== String(d), thr:true,
      control:`<input class="inp" type="number" step="${l.f === 'within' ? 1 : 'any'}"${l.f === 'within' ? ` min="1" max="${withinOf(e)}"` : ''} data-af="${l.f}" data-ai="${i}" value="${esc(v)}" style="--n:${String(v).length}" aria-label="${esc(l.label)}${l.unit ? ` (${esc(l.unit)})` : ''} for ${esc(e.label)}"${er[l.f] ? ` aria-invalid="true" title="${esc(er[l.f])}"` : ` title="default ${esc(d)}"`}>` });
  }
  return words(out);
}
/** A gap condition's boxes: its fields (forms.ts gapFields), the amount and the sessions as numbers, the unit a select;
    each field's key the card's (data-af value, gapUnit, gapN). */
function gapBoxes(e: Entry, c: Card, i: number, er: Record<string, string>, wu: string): Box[] {
  return gapFields(e, c).map(f => {
    const bad = er[f.k] ? ` aria-invalid="true" title="${esc(er[f.k])}"` : ` title="default ${esc(String(f.options?.find(x => x.v === f.def)?.t ?? f.def))}"`, label = `${esc(f.label)} for ${esc(e.label)}`;
    const control = f.options ? `<select class="sel" data-af="${f.k}" data-ai="${i}" aria-label="${label}"${bad}>${f.options.map(x => `<option value="${esc(x.v)}" ${x.v === f.v ? 'selected' : ''}>${esc(x.t)}</option>`).join('')}</select>`
      : `<input class="inp" type="number" step="${f.step}"${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''} data-af="${f.k}" data-ai="${i}" value="${esc(f.v)}" style="--n:${String(f.v).length}" aria-label="${label}"${bad}>`;
    const def = String(f.options?.find(x => x.v === f.def)?.t ?? f.def);
    return { name:f.label, control, unit:f.unit === 'sessions' ? wu : f.unit, def, changed:String(f.v) !== String(f.def), thr:true };
  });
}
/** The operator's boxes (operators.ts; every list from the catalog's operators block): the line of the indicator (when
    it has several), the measure and its arguments, the second series of a relative comparison, the test, how it
    compares, the value or range, and the sessions of a cross or window test. */
function opBoxes(e: Entry, op: OpState, i: number, er: Record<string, string>, params: Params, wu = 'sessions', tw = (t: string) => t): Box[] {
  const ops = e.ops!, out: Box[] = [], m = op.measure === 'none' ? undefined : measureOf(ops, op.measure), t = testOf(ops, op.test);
  const bad = (k: string) => er[k] ? ` aria-invalid="true" title="${esc(er[k])}"` : '';
  const sel = (f: string, label: string, list: { v: string; t: string }[], cur: string, help = '') => `<select class="sel qop" data-ao="${f}" data-ai="${i}" aria-label="${esc(tw(label))} of ${esc(e.label)}"${er['o.' + f] ? bad('o.' + f) : help ? ` title="${esc(tw(help))}"` : ''}>${list.map(x => `<option value="${esc(x.v)}" ${x.v === cur ? 'selected' : ''}>${esc(tw(x.t))}</option>`).join('')}</select>`;
  const numIn = (f: string, label: string, v: number | '', attrs = '') => `<input class="inp" type="number" step="any" ${attrs} data-ao="${f}" data-ai="${i}" value="${esc(v)}" style="--n:${String(v).length}" aria-label="${esc(tw(label))} for ${esc(e.label)}"${bad('o.' + f)}>`;
  // the lines the setup draws (a flow indicator's Buy and Sell follow its Side), and the one chosen
  const outs = seriesList(e, params).filter(x => x.drawn || x.key === op.output);
  if (seriesList(e, params).filter(x => !x.ref).length > 1) out.push({ name:'Line', control:sel('output', 'Line', outs.map(x => ({ v:x.key, t:x.label })), op.output), unit:'', def:'', changed:false, thr:true, hint:'' });
  // a pattern's 0/1 signal takes no measure (OPERATORS.md section 4, type F): no Measure box with one choice in it
  const signal = isSignal(e);
  if (!signal) out.push({ name:'Measure', control:sel('measure', 'Measure', [...(plainOffered(ops, e, op.output, params) ? [{ v:'none', t:'The value itself' }] : []), ...measuresFor(ops, e, op.output, params).map(x => ({ v:x.fn, t:x.label }))], op.measure, m?.help), unit:'', def:'', changed:false, thr:true, hint:'' });
  // on a flow series a session field takes at most the broker sessions held, and shows as a hint about how many the
  // setup leaves (K1: the worker judges the setup; its refusal is shown on the card)
  const argMax = fieldMax(ops, e, op, 'arg', withinMax(), params), nMax = fieldMax(ops, e, op, 'n', withinMax(), params) ?? withinMax();
  const argHint = e.flow ? depthHint(fieldHint(ops, e, op, 'arg', params), flowWords(e)) : '', nHint = e.flow ? depthHint(fieldHint(ops, e, op, 'n', params), flowWords(e)) : '';
  /** a measure argument counting sessions with a broker-data hint (a flow series) */
  const sessionsLeft = (key: string) => !!argHint && (key === 'length' || key === 'bars');
  for (const a of m?.args || []) {
    const lim = (a.key === 'length' || a.key === 'bars') && argMax != null ? { ...a, max:a.max != null ? Math.min(a.max, argMax) : argMax } : a;
    const p = lim as EntryParam, v = op.margs[a.key], msg = er[`o.a.${a.key}`], range = rangeText(p);
    const ctl = p.options ? `<select class="sel" data-aoa="${esc(a.key)}" data-ai="${i}" aria-label="${esc(a.label || a.key)} of ${esc(e.label)}"${msg ? ` aria-invalid="true" title="${esc(msg)}"` : ''}>${p.options.map(x => `<option value="${esc(x)}" ${String(x) === String(v) ? 'selected' : ''}>${esc(optionText(p, x))}</option>`).join('')}</select>`
      : `<input class="inp" type="number" ${p.min != null ? `min="${p.min}"` : ''} ${p.max != null ? `max="${p.max}"` : ''} step="1" data-aoa="${esc(a.key)}" data-ai="${i}" value="${esc(Number.isFinite(v as number) ? v : '')}" style="--n:${String(v ?? '').length}" aria-label="${esc(a.label || a.key)} of ${esc(e.label)}"${msg ? ` aria-invalid="true" title="${esc(msg)}"` : ` title="${esc(sessionsLeft(a.key) ? [rangeText(p), argHint].filter(Boolean).join(' · ') : `${rangeText(p) ? rangeText(p) + ' · ' : ''}default ${optionText(p, a.default as ParamValue)}`)}"`}>`;
    // the field shows its range beside its default (OPERATORS.md section 5: "the field shows its range"); on a flow series
    // the sessions the setup leaves instead of the default, which it may not open at (the 20-question test, item D: "default
    // 60" with about 50 sessions left)
    const left = sessionsLeft(a.key);
    out.push({ name:a.label || a.key, control:ctl, unit:'', def:`${optionText(p, a.default as ParamValue)}${range ? ` · ${range}` : ''}`, changed:String(v) !== String(a.default), thr:true,
      ...(left ? { hint:[range, argHint].filter(Boolean).join(' · ') } : {}) });
  }
  if (m?.second) out.push({ name:'Compared with', control:sel('by', 'Compared with', secondOptions(e, op.output, params).map(x => ({ v:x.key, t:x.label })), op.by), unit:'', def:'', changed:false, thr:true, hint:'' });
  // a pattern's tests in its own words ("Detected on at least K of the last N sessions"), the catalog's label as the option
  out.push({ name:signal ? 'Detected' : 'Check', control:sel('test', signal ? 'Detected' : 'Check', testsFor(ops, e, op, params).map(x => ({ v:x.key, t:x.label })), op.test, signal ? signalText(op.test, 'N', 'K') : t?.help), unit:'', def:'', changed:false, thr:true, hint:'' });
  if (t && !signal) {
    // what the defaults of this measure and test would be: a field set otherwise counts as changed on the Customize button
    const d0 = withTest(ops, e, { ...op, cmp:m ? m.default.cmp : op.cmp }, op.test, params);
    out.push({ name:'Condition', control:sel('cmp', 'Condition', opsFor(e, op, t, params).map(x => ({ v:x, t:OP_WORDS[x] || x })), op.cmp), unit:'', def:'', changed:op.cmp !== d0.cmp, thr:true, hint:'' });
    const u = opFieldUnit(ops, e, op, params), two = op.cmp === 'between' || op.cmp === 'outside';
    out.push({ name:two ? 'From' : 'Value', control:numIn('value', two ? 'From' : 'Value', op.value), unit:u, def:'', changed:String(op.value) !== String(d0.value), thr:true, hint:u });
    if (two) out.push({ name:'To', control:numIn('value2', 'To', op.value2), unit:u, def:'', changed:String(op.value2) !== String(d0.value2), thr:true, hint:u });
  }
  // the sessions of a cross or a window: a pattern's too (its comparison is always "detected": no Condition, no Value)
  if (t) {
    // "on at least K of the last N sessions": K first, as it reads (QA5 D4)
    if (t.count) out.push({ name:'On at least', control:numIn('k', 'Sessions passing', op.k, 'min="1" step="1"'), unit:wu, def:String(t.default?.k ?? ''), changed:String(op.k) !== String(t.default?.k ?? ''), thr:true });
    if (t.within || t.length) out.push({ name:t.count ? 'Of the last' : t.within ? 'Within' : t.key === 'streak' ? 'In a row' : 'In the last', control:numIn('n', 'Sessions', op.n, `min="1" max="${nMax}" step="1"`), unit:wu, def:`${t.default?.n ?? ''} · 1 to ${nMax}`, changed:String(op.n) !== String(t.default?.n ?? ''), thr:true,
      ...(nHint ? { hint:`1 to ${nMax} · ${nHint}` } : {}) });
  }
  return out;
}
/** an operator field changed (data-ao, data-aoa): kept in the rule's operator; a new measure or test takes its defaults */
function setOpField(el: HTMLInputElement | HTMLSelectElement): boolean {
  const f = el.dataset.ao, a = el.dataset.aoa, it = itemAt(el.dataset.ai);
  if ((f == null && a == null) || !it?.entry || it.kind !== 'ind') return false;
  const e = it.entry, r = ruleOf(e); if (!r.op || !e.ops) return false;
  const n = (x: string): number | '' => x.trim() === '' ? '' : Number(x);
  if (a != null) { const p = measureOf(e.ops, r.op.measure)?.args.find(x => x.key === a); r.op = { ...r.op, margs:{ ...r.op.margs, [a]:p?.type === 'enum' ? el.value : el.value.trim() === '' ? NaN : Number(el.value) } }; return true }
  const P = r.params;
  switch (f) {
    case 'measure': r.op = withMeasure(e.ops, e, r.op, el.value, P); break;
    case 'test': r.op = withTest(e.ops, e, r.op, el.value, P); break;
    case 'output': { const next = { ...r.op, output:el.value }; if (!secondOptions(e, el.value, P).some(x => x.key === next.by)) next.by = secondOptions(e, el.value, P)[0]?.key ?? ''; r.op = withMeasure(e.ops, e, next, measuresFor(e.ops, e, el.value, P).some(x => x.fn === next.measure) ? next.measure : plainOffered(e.ops, e, el.value, P) ? 'none' : measuresFor(e.ops, e, el.value, P)[0]?.fn ?? 'none', P); break }
    case 'by': r.op = { ...r.op, by:el.value }; break;
    case 'cmp': r.op = withCmp(e.ops, e, r.op, el.value); break;
    case 'value': case 'value2': case 'n': case 'k': r.op = { ...r.op, [f]:n(el.value) }; break;
    default: return false;
  }
  return true;
}
/** at most this many boxes are shown in the row; more go behind "Customize" */
export const INLINE_BOXES = 2;
function settingsHtml(e: Entry, i: number): string {
  const B = boxesOf(e, i);
  if (!B.length) return '<span class="rr-none">—</span>';
  const tag = (b: Box) => b.group ? 'span' : 'label';
  if (B.length <= INLINE_BOXES) return B.map(b => `<${tag(b)} class="qbox${b.changed ? ' chg' : ''}${b.thr ? ' thr' : ' qp'}"><span class="lab" title="${esc(b.name)}">${esc(b.name)}</span>${b.control}${b.unit ? `<span class="unit">${esc(b.unit)}</span>` : ''}</${tag(b)}>`).join('');
  const n = B.filter(b => b.changed).length, open = W.pop === i && i !== HOST;
  const btn = `<button type="button" class="qcus${n ? ' chg' : ''}" data-cus="${i}" aria-expanded="${open}" aria-haspopup="dialog" title="${n ? `${n} of ${B.length} fields changed` : `${B.length} fields you can change`}">${ico(IC.gear, 's')}<span class="t">${n ? 'Custom' : 'Customize'}</span><span class="n">${n ? `${n} of ${B.length} changed` : B.length}</span></button>`;
  if (!open) return btn;
  return btn + popHtml(e, i, B);
}
/** The Customize panel (one copy: the window's rows and, with `cond`, a card opened from the results header). On a flow
    indicator (user 2026-11-08, option 1) it has no "default …" column: a field's unit is in its label, its range and the
    broker sessions it leaves in its tooltip; Reset to default still brings the defaults back. */
function popHtml(e: Entry, i: number, B = boxesOf(e, i), cond = false): string {
  const tag = (b: Box) => b.group ? 'span' : 'label', bare = !!e.flow;
  const tip = (b: Box) => [b.name, b.hint !== undefined ? b.hint : `${b.unit ? b.unit + ' · ' : ''}${b.def ? 'default ' + b.def : ''}`].filter(Boolean).join(' · ');
  // an operator's line has no catalog default of its own to show: its unit, if any, instead (the select's title explains it)
  const line = (b: Box) => bare
    ? `<${tag(b)} class="qpl${b.changed ? ' chg' : ''}${b.thr ? ' thr' : ' qp'}" title="${esc(tip(b))}"><span class="lab">${esc(b.name.charAt(0).toUpperCase() + b.name.slice(1))}${b.unit ? ` (${esc(b.unit)})` : ''}</span>${b.control}</${tag(b)}>`
    : `<${tag(b)} class="qpl${b.changed ? ' chg' : ''}${b.thr ? ' thr' : ' qp'}"><span class="lab" title="${esc(b.name)}">${esc(b.name)}</span>${b.control}<span class="def">${b.hint !== undefined ? esc(b.hint) : `${b.unit ? esc(b.unit) + ' · ' : ''}default ${esc(b.def)}`}</span></${tag(b)}>`;
  const ps = B.filter(b => !b.thr), ts = B.filter(b => b.thr);
  const side = sideOf(e);
  const head = cond ? `<label class="qpl thr"><span class="lab">Condition</span>${condSelect(e, i)}</label>` : '';
  return `<span class="qpop${bare ? ' bare' : ''}" role="dialog" aria-label="Customize ${esc(e.label)}"><strong>${esc(e.label)}${side ? ` <small class="qside s-${side.side}" title="${esc(side.title)}">${esc(side.word)}</small>` : ''}<button type="button" class="qpop-x" data-cusx="${i}" aria-label="Close" title="Close (Esc)">${ico(IC.x, 's')}</button></strong>${ps.map(line).join('')}${ps.length && (ts.length || head) ? '<span class="qsep"></span>' : ''}${head}${ts.map(line).join('')}<span class="qpf"><button type="button" class="link" data-cusreset="${i}">Reset to default</button><button type="button" class="link" data-cusdone="${i}">Done</button></span></span>`;
}
/** Reset to default: the row's parameters and threshold back to the catalog's defaults (its condition stays) */
export function resetRule(e: Entry) {
  // checker SC-1: the category choice too (newCard then gives the condition's default)
  const r = ruleOf(e); r.params = defaultParams(e) as Params; delete r.second; delete r.pick;
  r.value = e.def.value; r.value2 = e.def.value2; r.within = e.def.within;
  Object.assign(r, gapOfOpt(e.opts.find(o => o.key === r.opt), {}));   // a gap condition's unit and sessions at their defaults
  if (r.op && e.ops) r.op = defaultOp(e.ops, e, undefined, r.params);
}
const firstSentence = (t: string) => (t.match(/^.*?[.!?](\s|$)/)?.[0] ?? t).trim();
/** a group's heading before its first row when the list is sorted by group (the Terminal's "TREND 12") */
function bandHtml(i: number): string {
  // a search lists the best matches first (R18): no group headings, as in the Terminal's Indicators window
  const it = W.items[i]; if (!it || W.sort !== 'group' || W.g === ON_SCREEN || W.g === MY || W.q.trim()) return '';
  if (i > 0 && W.items[i - 1].group === it.group) return '';
  const n = W.items.filter(x => x.group === it.group).length;
  return `<div class="qsec" data-sec="${esc(it.group)}" aria-hidden="true">${esc(GHEAD(it.group))}<span>${n}</span></div>`;
}
function rowHtml(it: AddItem, i: number, added: boolean): string {
  // a row without data has no controls: its name and reason take the empty columns (EXEC-SCREENER-ADD-FIT)
  const [cond, thr] = it.ok ? ruleHtml(it, i) : ['', ''];
  const act = !it.ok ? `<span class="qadd">No data</span>`
    : added ? `<button type="button" class="qact on" data-qact="${i}" tabindex="-1" aria-label="Remove ${esc(it.label)}"><span class="q-on">Added ${ico(IC.check, 's')}</span><span class="q-rm">Remove</span></button>`
    : `<button type="button" class="qact" data-qact="${i}" tabindex="-1" aria-label="Add ${esc(it.label)}">Add</button>`;
  const title = added ? `On the screen with this condition. ${tap('Click', 'Tap')} to remove it.` : it.ok ? `${tap('Click', 'Tap')} to add with the condition shown` : (it.why || 'No data');
  const editable = it.ok && it.kind === 'ind' && !!it.entry?.params.length;   // its parameters are in the settings column (no grey line)
  // a pattern's side under its name (QA of unit C item 2), in place of the grey line (a row without data keeps its reason)
  const side = it.kind === 'ind' && it.ok ? sideOf(it.entry) : null;
  /* user 2026-11-08 (the Terminal's Indicators window): the indicator's code beside its name and one sentence of what it
     is under it; a pattern keeps its side, a row without data its reason, a saved metric its note */
  const code = it.kind === 'ind' && it.entry && /^(I|FL)\d+$/.test(it.entry.key) ? `<small class="qcode">${esc(it.entry.key)}</small>` : '';
  // the indicator's definition counts the bars of the row's timeframe (ERRORS M632)
  const dw = it.kind === 'ind' && it.entry ? rowWords(it.entry) : (t: string) => t;
  const desc = it.kind === 'ind' && it.ok && it.entry?.desc ? dw(firstSentence(it.entry.desc)) : '';
  const sub = side ? `<small class="qside s-${side.side}" title="${esc(side.title)}">${esc(side.line)}</small>` : desc ? `<small class="qdesc" title="${esc(dw(it.entry!.desc))}">${esc(desc)}</small>` : editable ? '' : `<small>${esc(it.sub)}</small>`;
  return `<div role="option" id="aco${i}" class="qrow${W.kbd && i === W.act ? ' act' : ''}${it.ok ? '' : ' na'}${added ? ' isadd' : ''}" data-ai="${i}" data-rg="${esc(it.group)}" aria-selected="${i === W.act}"${it.ok ? '' : ' aria-disabled="true"'} title="${esc(title)}"><span class="qnm"><span class="qnl"><b>${esc(it.label)}</b>${edgeMark(it.entry?.collections)}${code}</span>${sub}</span>${it.ok ? rowTf(it, i) + cond + thr : ''}${act}</div>`;
}
/** a group's section, from its entries: Fundamental when every entry is a fundamental, Flow when one reads the broker
    flow (a Terminal flow indicator, or a metric of the Flow group), Technical otherwise */
function sectionOf(g: string): string {
  if (collections().includes(g) && !ctx.entries.some(e => e.group === g)) return '';     // a collection: under All indicators, no title
  const es = ctx.entries.filter(e => e.group === g);
  return es.length && es.every(e => e.kind === 'fundamental') ? 'Fundamental' : es.some(e => !!e.flow) ? 'Flow' : 'Technical';
}
function railHtml(): string {
  const btn = (g: string, inner: string, cls = '') => `<button type="button" class="qri ${cls}${W.g === g ? ' on' : ''}" data-ag="${esc(g)}" aria-pressed="${W.g === g}">${inner}</button>`;
  return btn(ON_SCREEN, `${ico(IC.check, 's')}<span class="lab">On the screen</span><span class="c">${S.cards.length}</span>`, 'q-on')
    + btn(MY, `${ico(IC.star, 's')}<span class="lab">My metrics</span><span class="c">${(ctx.metrics || []).length}</span>`, 'q-my')
    + `<div class="qrsep"></div>`
    + btn(ALL, `<span class="lab">All indicators</span><span class="c">${ctx.entries.length}</span>`)
    /* user 2026-11-08 (the Terminal's Indicators window): the groups under their section's title */
    + groupsOf().map((x, k, a) => (sectionOf(x.g) && (k === 0 || sectionOf(a[k - 1].g) !== sectionOf(x.g)) ? `<div class="qrtitle">${sectionOf(x.g)}</div>` : '')
      + btn(x.g, `<span class="lab">${esc(x.label)}</span><span class="c">${x.n}</span>`)).join('');
}
function footHtml(): string {
  const n = S.cards.length, lim = ctx.catalog?.limits.find(l => l.name === 'max_conditions'), on = S.cards.filter(c => c.on).length;
  const over = lim && on > lim.value ? ` <b class="down">${esc(lim.rule)}: switch off or remove ${on - lim.value} before Screen now.</b>` : '';
  return `<span>Alt+A or / to open · ↑ ↓ to move · Enter to add or remove · Esc to close</span><span class="qcount">${n} condition${n === 1 ? '' : 's'} on the screen${over}</span>`;
}
/** draw the rows (keeps the list's scroll and the focused field) */
function drawList() {
  if (drawing) return;
  const l = $q<HTMLElement>('#acl'); if (!l) return;
  const fa = document.activeElement as HTMLElement | null, fs = root?.contains(fa) ? fieldSel(fa) : null, fk = fs ? `${fa!.dataset.ai}|${fs}` : null;
  const st = l.scrollTop;
  W.items = listItems(W.q, W.g, W.sort); W.act = Math.min(W.act, Math.max(0, W.items.length - 1)); W.pop = null;
  const on = S.cards.length ? screenSigs() : null;                   // nothing on the screen: no row is added
  W.added = W.items.map(it => !!on && it.ok && on.has(itemSig(it)));
  // the first rows at once, the rest in later tasks, a few dozen at a time, each written when it is drawn: every row
  // holds a select and its fields, and drawing a hundred of them in one task went over 50 ms on a busy page (report
  // 6c.9; the smoke's long-task check); the flow indicators (P5c) made the list some fifty rows longer
  clearTimeout(W.rest); W.restFrom = W.items.length;
  const rows = W.items.slice(0, FIRST_ROWS).map((it, i) => bandHtml(i) + rowHtml(it, i, W.added[i]));
  drawing = true;
  try { l.innerHTML = W.items.length
    ? `<div class="qcols" aria-hidden="true"><span>Indicator</span><span>Timeframe</span><span>Condition</span><span>Parameters &amp; threshold<em>blue = you can change it</em></span><span></span></div>` + rows.join('')
    : `<p class="qwin-empty">Nothing matches “${esc(W.q)}”. Try another name, or what it measures (for example “momentum” or “volume”).</p>` } finally { drawing = false }
  if (W.items.length > FIRST_ROWS) { W.restFrom = FIRST_ROWS; W.rest = setTimeout(drawRestStep, 0) }
  $q('#acq')?.setAttribute('aria-activedescendant', W.items.length ? 'aco' + W.act : '');
  l.style.setProperty('--qcols-h', `${l.querySelector<HTMLElement>('.qcols')?.offsetHeight || 0}px`);   // a group heading sits under the column titles
  l.scrollTop = st;
  if (fk) { const [i, f] = fk.split('|'); l.querySelector<HTMLElement>(`[data-ai="${i}"]${f}`)?.focus() }
  const r = $q('#acg'); if (r) r.innerHTML = railHtml();
  const ft = $q('#acf'); if (ft) ft.innerHTML = footHtml();
}
/** the markup of the next `n` rows not drawn yet */
function restHtml(n: number): string {
  const from = W.restFrom, to = Math.min(W.items.length, from + n);
  W.restFrom = to;
  return W.items.slice(from, to).map((it, k) => bandHtml(from + k) + rowHtml(it, from + k, W.added[from + k])).join('');
}
/** rows drawn per later task (drawList) */
const REST_ROWS = 40;
function drawRestStep() {
  if (W.restFrom >= W.items.length) return;
  $q<HTMLElement>('#acl')?.insertAdjacentHTML('beforeend', restHtml(REST_ROWS));
  if (W.restFrom < W.items.length) W.rest = setTimeout(drawRestStep, 0);
}
/** the rows not drawn yet (drawList): now, before anything needs every row (a group scroll, the arrow keys) */
function drawRest() {
  clearTimeout(W.rest);
  if (W.restFrom >= W.items.length) return;
  $q<HTMLElement>('#acl')?.insertAdjacentHTML('beforeend', restHtml(Infinity));
}
/** the highlighted row (arrow keys): only the two rows change */
function moveAct(i: number) {
  W.kbd = true;
  $q(`#aco${W.act}`)?.classList.remove('act'); $q(`#aco${W.act}`)?.setAttribute('aria-selected', 'false');
  W.act = i;
  const r = $q<HTMLElement>(`#aco${i}`); r?.classList.add('act'); r?.setAttribute('aria-selected', 'true');
  $q('#acq')?.setAttribute('aria-activedescendant', 'aco' + i);
  r?.scrollIntoView({ block:'nearest' });
}
const spyMode = () => W.g !== ON_SCREEN && W.g !== MY;
function railMark(g: string) {
  W.g = g;
  root?.querySelectorAll<HTMLElement>('#acg [data-ag]').forEach(b => { const on = b.dataset.ag === g; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)) });
}
function scrollToGroup(g: string) {
  drawRest();
  const l = $q<HTMLElement>('#acl'); if (!l) return;
  /* audit U2: measured on the group's first row (a sticky heading reports its pinned place once the list is scrolled, so a
     group above could not be reached); the row lands under the column titles and its group's heading */
  const hd = l.querySelector<HTMLElement>('.qcols')?.offsetHeight || 0, r = g === ALL ? null : l.querySelector<HTMLElement>(`.qrow[data-rg="${CSS.escape(g)}"]`);
  const band = r ? (l.querySelector<HTMLElement>(`.qsec[data-sec="${CSS.escape(g)}"]`)?.offsetHeight || 0) : 0;
  W.spyLock = Date.now() + 700;
  l.scrollTop = r ? r.getBoundingClientRect().top - l.getBoundingClientRect().top + l.scrollTop - hd - band : 0;
}
function spy() {
  if (!spyMode() || Date.now() < W.spyLock) return;
  const l = $q<HTMLElement>('#acl'); if (!l) return;
  const hd = l.querySelector<HTMLElement>('.qcols')?.offsetHeight || 0, top = l.getBoundingClientRect().top;
  let cur = ALL;
  if (l.scrollTop > 8) for (const r of l.querySelectorAll<HTMLElement>('.qrow[data-rg]')) { if (r.getBoundingClientRect().bottom - top > hd + 4) { cur = r.dataset.rg!; break } }
  if (cur !== W.g) railMark(cur);
}
function toggle(i: number) {
  const it = W.items[i]; if (!it || !it.ok) return;
  W.act = i;
  if (W.added[i]) {
    const gone = removeItem(it);
    if (gone.length) toastAction(`${it.label} removed`, 'Undo', () => { restore(gone); drawList(); toast(`${it.label} restored`) });
  } else {
    const r = addItem(it); toast(r.message);
    if (!r.ok) { const f = Object.keys(it.entry ? ruleErrors(it.entry) : {})[0]; if (f) root?.querySelector<HTMLElement>(`[data-ai="${i}"]${errSel(f)}`)?.focus(); return }
  }
  const keep = (document.activeElement as HTMLElement | null)?.closest?.('.rr');
  drawRow(i);
  if (!keep) $q<HTMLInputElement>('#acq')?.focus({ preventScroll:true });   // several in a row: back to the search
}
/** a row's field as a selector (its data-af, data-ap or data-ap2), to find it again after a redraw */
function fieldSel(el: HTMLElement | null): string | null {
  const d = el?.dataset; if (!d) return null;
  const mv = d.mv != null ? `[data-mv="${CSS.escape(d.mv)}"]` : '';    // one box of a list's checkbox group
  return d.af ? `[data-af="${d.af}"]` : d.ap ? `[data-ap="${CSS.escape(d.ap)}"]${mv}` : d.ap2 ? `[data-ap2="${CSS.escape(d.ap2)}"]${mv}`
    : d.ao ? `[data-ao="${CSS.escape(d.ao)}"]` : d.aoa ? `[data-aoa="${CSS.escape(d.aoa)}"]` : null;
}
/** the field of an error key of ruleErrors */
const errSel = (k: string) => k === 'op' ? '[data-af="opt"]' : k.startsWith('o.a.') ? `[data-aoa="${CSS.escape(k.slice(4))}"]` : k.startsWith('o.') ? `[data-ao="${CSS.escape(k.slice(2))}"]` : k.startsWith('p2.') ? `[data-ap2="${CSS.escape(k.slice(3))}"]` : k.startsWith('p.') ? `[data-ap="${CSS.escape(k.slice(2))}"]` : `[data-af="${k}"]`;
/** after an add or a remove only this row and the counts change (a whole redraw with the page's own draw in one task
    went over 50 ms) */
/* A redraw removes the focused field; a field whose value changed then fires "change" while it is being removed, and
   that event would redraw again in the middle of the first redraw (Chrome: "The node to be removed is no longer a child
   of this node"). The rule was already updated from that value, so a redraw asked during a redraw is skipped
   (`drawing`, declared with the window state). */
function drawRow(i: number) {
  if (i === HOST) { drawHost(); return }
  if (drawing) return;
  drawRest();
  const it = W.items[i], el = $q<HTMLElement>(`#aco${i}`); if (!it || !el) return drawList();
  const fa = document.activeElement as HTMLElement | null, ff = el.contains(fa) ? fieldSel(fa) : null;
  W.added[i] = it.ok && screenSigs().has(itemSig(it));
  drawing = true; try { el.outerHTML = rowHtml(it, i, W.added[i]) } finally { drawing = false }
  if (W.pop === i) fitPop(i);
  if (ff) $q<HTMLElement>(`#aco${i} ${ff}`)?.focus();
  const r = $q('#acg'); if (r) r.innerHTML = railHtml();
  const ft = $q('#acf'); if (ft) ft.innerHTML = footHtml();
}

/** Open the window. `q` searches at once (a quick chip, the builder's search box); `g` opens on a panel (My metrics). */
export function openAddCondition(q = '', g: string = ALL) {
  if (!ctx.catalog) return;
  W.q = q; W.g = g; W.act = 0; W.pop = null; W.popBox = { w:0, h:0, dx:0, dy:0 }; W.kbd = false;   // user 2026-11-08: "Hoverstate hanya untuk mouse": no row is marked on opening or typing
  dialog(`<div class="dialog qwin" role="dialog" aria-label="Add a condition">
    <div class="qwin-h"><div><strong>Add a condition</strong><small>Pick the condition next to an indicator, then ${tap('click', 'tap')} the row to add it. ${tap('Click', 'Tap')} an added row to remove it. The window stays open until you close it.</small></div><button type="button" class="iconbtn sm" data-close aria-label="Close">${ico(IC.x)}</button></div>
    <div class="qwin-t"><label class="searchbox">${ico(IC.search, 's')}<input id="acq" placeholder="RSI, Stochastic, VWAP, Supertrend, breakout…" autocomplete="off" aria-label="Search indicators" role="combobox" aria-controls="acl" aria-expanded="true" value="${esc(q)}"></label>
      <label class="qwin-sort">Sort <select class="sel sm" id="acs" aria-label="Sort"><option value="group">Group</option><option value="az">Name A–Z</option><option value="za">Name Z–A</option></select></label></div>
    <div class="qwin-b"><nav class="qwin-g qrail" id="acg" aria-label="Groups"></nav><div class="qwin-split" data-wrz="split" aria-hidden="true"></div><div class="qwin-l" id="acl" role="listbox" aria-label="Indicators"></div></div>
    <div class="qwin-f" id="acf"></div>
    <span class="qwin-rz rz-l" data-wrz="l" aria-hidden="true"></span><span class="qwin-rz rz-r" data-wrz="r" aria-hidden="true"></span><span class="qwin-rz rz-b" data-wrz="b" aria-hidden="true"></span><span class="qwin-rz rz-c" data-wrz="c" aria-hidden="true"></span></div>`, o => {
    root = o.querySelector<HTMLElement>('.qwin');
    const sort = root!.querySelector<HTMLSelectElement>('#acs')!; sort.value = W.sort;
    sort.addEventListener('change', () => { W.sort = sort.value as Sort; drawList() });
    root!.querySelector<HTMLInputElement>('#acq')!.addEventListener('input', e => { W.q = (e.target as HTMLInputElement).value; W.act = 0; W.kbd = false; drawList(); const l = $q<HTMLElement>('#acl'); if (l) l.scrollTop = 0 });
    root!.querySelector('#acl')!.addEventListener('scroll', spy, { passive:true });
    root!.addEventListener('click', onClick);
    root!.addEventListener('change', onField);
    root!.addEventListener('input', onInput);
    root!.addEventListener('keydown', onKey);
    root!.addEventListener('pointerdown', onResize);
    /* audit U5: pressing Add, Done, Reset or Customize does not move the focus out of a field first: the field's change
       redrew the row and replaced the button under the pointer, so the first click was lost. The value typed is already
       in the rule (input events); the row is drawn again by the action itself */
    root!.addEventListener('mousedown', e => { if ((e.target as HTMLElement).closest('[data-qact],[data-cusdone],[data-cusreset],[data-cus],[data-cusx]')) e.preventDefault() });
    /* audit U17: with the Customize box open, a click on the dark backdrop closes the box only, not the window */
    o.querySelector('.backdrop')?.addEventListener('mousedown', e => { if (e.target === e.currentTarget && W.pop != null) { e.stopImmediatePropagation(); setPop(null, true) } }, true);
  });
  drawList();
  if (root && innerWidth > 760) root.style.minWidth = `${Math.min(winMinWidth(), innerWidth - 40)}px`;   // audit U3
  if (spyMode() && g !== ALL) { railMark(g); scrollToGroup(g) }
  $q<HTMLInputElement>('#acq')?.focus();
}
/** "Operator…" chosen on a Screen builder card (user 2026-11-08, A and B the same): Add a condition opens on that
    indicator with Operator chosen and its Customize box open, where an operator is set (QA5 D7: an operator is added
    as a new card from this window). */
export function openOperatorFor(e: Entry) {
  if (!offersOperators(e.ops, e)) return;
  openAddCondition(e.label);
  setOpt(e, OP_OPT);
  const i = W.items.findIndex(x => x.entry?.key === e.key);
  if (i < 0) return;
  W.act = i; drawList(); setPop(i);
}
function onClick(e: Event) {
  const t = e.target as HTMLElement;
  const g = t.closest<HTMLElement>('[data-ag]');
  if (g) {
    const to = g.dataset.ag!, was = spyMode(); W.g = to; W.act = 0;
    if (to === ON_SCREEN || to === MY || !was) { drawList(); const l = $q<HTMLElement>('#acl'); if (l) l.scrollTop = 0 }
    if (spyMode()) { railMark(to); scrollToGroup(to) }
    root?.querySelector<HTMLElement>(`[data-ag="${CSS.escape(to)}"]`)?.focus({ preventScroll:true });
    return;
  }
  const cus = t.closest<HTMLElement>('[data-cus]'), done = t.closest<HTMLElement>('[data-cusdone]'), reset = t.closest<HTMLElement>('[data-cusreset]');
  if (cus) { setPop(W.pop === Number(cus.dataset.cus) ? null : Number(cus.dataset.cus)); return }
  if (done || t.closest('[data-cusx]')) { setPop(null, true); return }
  if (reset) { const it = W.items[Number(reset.dataset.cusreset)]; if (it?.entry) { resetRule(it.entry); drawRow(Number(reset.dataset.cusreset)) } return }
  /* a click outside the Customize box applies it (its values are kept as they are typed) and closes it; the click does
     nothing else, as the box stands over the list (user 2026-11-08) */
  if (W.pop != null && !t.closest('.qpop')) { setPop(null); return }
  if (t.closest('select,input,.rr')) return;              // the row's own controls (a parameter's label too)
  const r = t.closest<HTMLElement>('.qrow[data-ai]'); if (r) toggle(Number(r.dataset.ai));
}
/** a rule or a threshold changed: kept per indicator; the row's "added" state follows (it compares the wire test) */
/** a parameter field's value as the card reads it (builder.ts onBuilderField): an option, true/false, or a number (NaN
    when empty, so the check names it) */
const paramValue = (p: EntryParam, el: HTMLInputElement | HTMLSelectElement): ParamValue => paramFieldValue(p, el);
/** the item a field belongs to: a row of the window, or (index -1) the card opened from the results header */
const itemAt = (ai: string | undefined): AddItem | undefined => Number(ai) === HOST && H ? H.item : W.items[Number(ai)];
/** a parameter changed: kept in the rule (the first line's or the second's) */
function setParam(el: HTMLInputElement | HTMLSelectElement): boolean {
  const key = el.dataset.ap ?? el.dataset.ap2, it = itemAt(el.dataset.ai);
  if (key == null || !it?.entry || it.kind !== 'ind') return false;
  const e = it.entry, p = e.params.find(x => x.key === key); if (!p) return false;
  const r = ruleOf(e);
  if (el.dataset.ap2 != null) r.second = { ...(r.second || cardOfRule(e).second), [key]:paramValue(p, el) } as Params;
  else r.params = { ...r.params, [key]:paramValue(p, el) };
  return true;
}
function onField(e: Event) {
  const el = e.target as HTMLInputElement | HTMLSelectElement, f = el.dataset.af, it = itemAt(el.dataset.ai);
  if (setParam(el) || setOpField(el)) { drawRow(Number(el.dataset.ai)); return }
  if (!f || !it?.entry || it.kind !== 'ind') return;
  if (f === 'opt') setOpt(it.entry, el.value);
  else if (f === 'pick') { const o = optOf(it.entry, cardOfRule(it.entry)); if (o?.pick) ruleOf(it.entry).pick = String(paramValue(o.pick, el)) }
  else if (f === 'tf') { const r = ruleOf(it.entry), own = ownTf(el.value); if (own) r.tf = own; else delete r.tf }
  else if (f === 'gapUnit') ruleOf(it.entry).gapUnit = el.value as Rule['gapUnit'];
  else { const r = ruleOf(it.entry); (r as unknown as Record<string, number | ''>)[f] = el.value.trim() === '' ? '' : Number(el.value) }
  // an operator is set in the Customize panel: it opens at once (the header's box is that panel already)
  if (f === 'opt' && el.value === OP_OPT && ruleOf(it.entry).op && Number(el.dataset.ai) !== HOST) { setPop(Number(el.dataset.ai)); return }
  drawRow(Number(el.dataset.ai));
}
function onInput(e: Event) {
  const el = e.target as HTMLInputElement, f = el.dataset.af, it = itemAt(el.dataset.ai);
  if (el.tagName === 'INPUT' && (setParam(el) || setOpField(el))) return;
  if (!f || f === 'opt' || f === 'pick' || f === 'tf' || f === 'gapUnit' || !it?.entry) return;
  const r = ruleOf(it.entry); (r as unknown as Record<string, number | ''>)[f] = el.value.trim() === '' ? '' : Number(el.value);
}
/** The open Customize panel of row `i` in the middle of the screen (user 2026-11-08: "muncul di center", "bisa dibesarkan,
    dikecilkan"), at the size the user gave it and moved by what the user dragged, kept inside the screen. It replaces
    the panel under its button, which was small and could pass the list's edge (QA of unit C item 4). */
function fitPop(i: number) {
  const pop = i === HOST ? H?.host.querySelector<HTMLElement>('.qpop') ?? null : $q<HTMLElement>(`#aco${i} .qpop`); if (!pop) return;
  if (!pop.querySelector('[data-prz]')) pop.insertAdjacentHTML('beforeend', ['l', 'r', 'b', 'c'].map(k => `<span class="qpop-rz rz-${k}" data-prz="${k}" aria-hidden="true"></span>`).join(''));
  const B = W.popBox, M = 8;
  pop.style.width = B.w ? `${Math.min(B.w, innerWidth - 2 * M)}px` : '';
  pop.style.height = B.h ? `${Math.min(B.h, innerHeight - 2 * M)}px` : '';
  const w = pop.offsetWidth, h = pop.offsetHeight;
  // the window's box sits in the middle of the screen; the header's in the middle of the results table (user 2026-11-08)
  const a = i === HOST ? H?.centre() : null, cx = a ? a.left + a.width / 2 : innerWidth / 2, cy = a ? a.top + a.height / 2 : innerHeight / 2;
  pop.style.left = `${Math.round(Math.min(Math.max(M, cx - w / 2 + B.dx), innerWidth - w - M))}px`;
  pop.style.top = `${Math.round(Math.min(Math.max(M, cy - h / 2 + B.dy), Math.max(M, innerHeight - h - M)))}px`;
}
/** the Customize box moved by its title or resized from its edges and corner; the window resized from its own edges and
    corner, and its group list's border moved (the Terminal's Indicators window) */
/** the narrowest the window can be (audit U3): its rail, the border and a list of 440 px; below 1000 px and 820 px of list
    the rows take a denser and then a stacked layout (container queries in screener.css), so nothing scrolls sideways */
function winMinWidth(): number {
  const nav = $q<HTMLElement>('#acg'); return Math.ceil((nav?.offsetWidth || 210) + 6 + 440);
}
function onResize(e: PointerEvent) {
  const t = e.target as HTMLElement, prz = t.closest<HTMLElement>('[data-prz]')?.dataset.prz, wrz = t.closest<HTMLElement>('[data-wrz]')?.dataset.wrz;
  const host = !!H && !!H.host.contains(t), at = host ? HOST : W.pop;
  const head = !prz && !wrz && at != null && t.closest('.qpop>strong') && !t.closest('button,select,input');
  if (e.button !== 0 || (!prz && !wrz && !head)) return;
  e.preventDefault(); t.setPointerCapture(e.pointerId);
  const x0 = e.clientX, y0 = e.clientY, pop = host ? H!.host.querySelector<HTMLElement>('.qpop') : W.pop != null ? $q<HTMLElement>(`#aco${W.pop} .qpop`) : null, B0 = { ...W.popBox };
  const pw = pop?.offsetWidth || 0, ph = pop?.offsetHeight || 0, win = (root ?? H?.host)!, ww = win.offsetWidth, wh = win.offsetHeight;
  const nav = $q<HTMLElement>('#acg'), nw = nav?.offsetWidth || 210;
  const move = (ev: PointerEvent) => {
    const dx = ev.clientX - x0, dy = ev.clientY - y0;
    if (head) W.popBox = { ...B0, w:B0.w || 0, h:B0.h || 0, dx:B0.dx + dx, dy:B0.dy + dy };
    else if (prz) {                                     // grows from the middle on the side dragged: the opposite edge stays
      const w = prz === 'b' ? pw : Math.max(300, pw + (prz === 'l' ? -dx : dx)), h = prz === 'l' || prz === 'r' ? ph : Math.max(160, ph + dy);
      W.popBox = { w, h:prz === 'l' || prz === 'r' ? (B0.h || 0) : h, dx:B0.dx + (prz === 'l' ? -(w - pw) / 2 : (w - pw) / 2) * (prz === 'b' ? 0 : 1), dy:B0.dy + (prz === 'l' || prz === 'r' ? 0 : (h - ph) / 2) };
    } else if (wrz === 'split') win.style.setProperty('--qnav', `${Math.max(160, Math.min(340, nw + dx))}px`);
    else {
      /* audit U3, U16: never narrower than its rail and table need (derived from the columns), never past the screen */
      const minW = Math.min(winMinWidth(), innerWidth - 40);
      if (wrz !== 'b') win.style.width = `${Math.max(minW, Math.min(innerWidth - 40, ww + 2 * (wrz === 'l' ? -dx : dx)))}px`;
      if (wrz === 'b' || wrz === 'c') win.style.height = `${Math.max(420, Math.min(innerHeight - 40, wh + 2 * dy))}px`;
    }
    if (at != null) fitPop(at);
  };
  const up = () => { t.removeEventListener('pointermove', move); t.removeEventListener('pointerup', up); t.removeEventListener('pointercancel', up) };
  t.addEventListener('pointermove', move); t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up);
}
/** open the Customize panel of row `i` (null closes it); the panel's first field takes the focus, and closing gives it
    back to the button when `back` */
function setPop(i: number | null, back = false) {
  const was = W.pop; W.pop = i;
  if (was != null && was !== i) drawRow(was);
  if (i != null) {
    drawRow(i);
    const pop = $q<HTMLElement>(`#aco${i} .qpop`);
    pop?.querySelector<HTMLElement>('input,select')?.focus({ preventScroll:true });
    pop?.scrollIntoView({ block:'nearest' });
  } else if (back && was != null) $q<HTMLElement>(`#aco${was} [data-cus]`)?.focus();
}
function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement, n = W.items.length;
  // Escape closes the Customize panel only, never the window behind it (the page's own Escape closes dialogs)
  if (e.key === 'Escape' && W.pop != null) { e.preventDefault(); e.stopPropagation(); setPop(null, true); return }
  if ((t.dataset.af || t.dataset.ap != null || t.dataset.ap2 != null || t.dataset.ao != null || t.dataset.aoa != null) && e.key === 'Enter' && t.tagName === 'INPUT') {
    // Enter in a field adds; it never removes. The value just typed can make the row the same test as a card already on
    // the screen (Length 50 + Close above SMA, in Minervini), a state the row shows only once the field is applied: a
    // toggle then removed that card unseen (ERRORS M378, live 2026-11-06). Removing stays a click on the row or Remove.
    e.preventDefault(); onField(e);
    const i = Number(t.dataset.ai);
    if (W.added[i]) { toast(`${W.items[i]?.label}: already on the screen with this condition.`); return }
    toggle(i); return;
  }
  if (t.closest('.rr')) return;
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n && (t.id === 'acq' || t.closest('#acl'))) {
    e.preventDefault(); drawRest(); moveAct((W.act + (e.key === 'ArrowDown' ? 1 : -1) + n) % n);
  } else if (e.key === 'Enter' && t.id === 'acq') { e.preventDefault(); toggle(W.act) }
}
/** the window is closed by dialogs.ts (Escape, the close button, the backdrop); forget its root then */
export const addConditionOpen = () => !!root && document.contains(root);
export function closeAddCondition() { if (addConditionOpen()) closeDialog(); root = null }

/* ---- the Customize panel opened from the results header (user 2026-11-08: "untuk indikator flow ketika kita klik ... 5
   maka yang appear adalah seperti pada screenshot ... langsung di tengah ... satu source aja"): the same panel as the
   window's rows (popHtml, boxesOf, the same handlers), on the card's own rule, in the middle of the results table. Each
   change is written to the card at once (the table waits for Screen now, as every edit); Done, ×, Escape or a click
   outside closes it. Flow indicators only (user: "No, hanya flow"); the others keep the header's own editor. ---------- */
const HOST = -1;
let H: { host: HTMLElement; c: Card; e: Entry; item: AddItem; rule: Rule; centre: () => DOMRect; back: HTMLElement | null } | null = null;
/** the card's rule as the panel keeps it */
const ruleOfCard = (e: Entry, c: Card): Rule => ({ opt:c.op ? OP_OPT : c.opt, value:c.value, value2:c.value2, within:c.within, params:{ ...c.params } as Params,
  ...(c.second ? { second:{ ...c.second } as Params } : {}), ...(c.op ? { op:{ ...c.op } } : {}),
  ...(c.gapUnit !== undefined ? { gapUnit:c.gapUnit } : {}), ...(c.gapN !== undefined ? { gapN:c.gapN } : {}) });
function writeCard() {
  if (!H) return;
  /* every field the rule gives, the rule's own optional ones (op, pick) removed when it has none (re-check of checker
     SC-1: the category choice was not written back, a field list here forgot it). A My metric link (`metric`) is the
     card's, never the rule's: it stays (re-check round 1, NEW-1 of the Screener/Backtest checker) */
  const { c, e, rule } = H, { id: _id, on: _on, entry: _entry, metric: _metric, ...f } = cardOfRule(e, rule);
  for (const k of ['op', 'pick', 'gapUnit', 'gapN'] as const) if (!(k in f)) delete (c as Partial<Card>)[k];
  Object.assign(c, f); syncMetric(c);           // the link holds while the parameters are the metric's (as the builder)
  checkCard(c); ui.markDirty(); ui.refresh('conds');
}
let hostDrawing = false;
function drawHost() {
  if (!H || hostDrawing) return;              // a blur during the redraw sends another change: one redraw at a time
  const fa = document.activeElement as HTMLElement | null, ff = H.host.contains(fa) ? fieldSel(fa) : null;
  // inside a row's settings cell (.rr.qt): the panel takes the same rules as in the window
  hostDrawing = true; try { H.host.innerHTML = `<span class="rr qt open">${popHtml(H.e, HOST, undefined, true)}</span>` } finally { hostDrawing = false }
  fitPop(HOST);
  if (ff) H.host.querySelector<HTMLElement>(ff)?.focus();
}
export function cardCustomizeOpen() { return !!H }
export function closeCardCustomize(back = true) {
  if (!H) return;
  const b = H.back; H.host.remove(); H = null;
  if (back) b?.focus({ preventScroll:true });
}
/** open the panel for card `c` (its chip `from` gets the focus back); `area`: the element it is centred on */
export function openCardCustomize(c: Card, area: HTMLElement, from: HTMLElement | null) {
  const e = entryOf(c); if (!e) return;
  closeCardCustomize(false);
  const host = document.createElement('div'); host.className = 'qwin qhost';   // .qwin: the window's panel styles
  H = { host, c, e, item:{ kind:'ind', entry:e, ok:true, label:e.label, group:e.group, sub:'' } as AddItem, rule:ruleOfCard(e, c), centre:() => area.getBoundingClientRect(), back:from };
  W.popBox = { w:0, h:0, dx:0, dy:0 };
  document.body.appendChild(host);
  host.addEventListener('change', ev => { onField(ev); writeCard() });
  host.addEventListener('input', ev => { onInput(ev); writeCard() });
  host.addEventListener('pointerdown', onResize);
  host.addEventListener('click', ev => {
    const t = ev.target as HTMLElement;
    if (t.closest('[data-cusdone],[data-cusx]')) { closeCardCustomize(); return }
    if (t.closest('[data-cusreset]') && H) { resetRule(H.e); writeCard(); drawHost() }   // H.rule is the rule ruleOf gives
  });
  host.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeCardCustomize(); return }
    const t = ev.target as HTMLElement;
    if (ev.key === 'Enter' && t.tagName === 'INPUT') { ev.preventDefault(); t.dispatchEvent(new Event('change', { bubbles:true })) }
  });
  drawHost();
  host.querySelector<HTMLElement>('.qpop input, .qpop select')?.focus({ preventScroll:true });
}
// a press outside the panel applies it (its values are already on the card) and closes it; the broker list over it is
// part of it
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', ev => { const t = ev.target as HTMLElement; if (H && !H.host.contains(t) && !t.closest('.bpk-pop')) closeCardCustomize(false) }, true);
  addEventListener('resize', () => { if (H) fitPop(HOST) });
}
