/* The page: boot() runs the load sequence of report PAGE LOAD SEQUENCE 6c.4, and refresh() is the prototype's refresh
   orchestration (which cards re-render after an edit), with the table brought to the definition by run.ts.
   S1  the frame's static markup is the first paint (index.html: the layout with a ring in each data area,
       data-boot="skeleton" on the page root);
   S2  boot() reads scr.* and the boot pointer and sends at once: session, catalog and universe (If-None-Match from
       the pointer), saved screens, My metrics, watchlist;
   S3  after the session answers (an authenticated answer), the cached catalog, universe and last result are drawn from
       the browser's file cache when the pointer names them for this login; the data line says "Updating…";
   S4  304 confirms them, 200 replaces them (and stores the new bytes when they hash to the ETag);
   S5  first results: an empty screen from the universe rows (no run); a remembered screen from its cached result when
       its versions are confirmed, else POST run;
   S6  saved screens and the watchlist fill in when they answer, never blocking S5;
   S7  preview, Stock vs IHSG, counts and CSV wait until asked; S8 an edit marks the table out of date and nothing is
       sent until Screen now (EXEC-SCREENER-V21 product decision 6; run.ts, screen-gate.ts).
   ?perf=1 shows the stage marks (the Terminal's perf.ts; performance marks 'terminal:<stage>'). */
import { phoneBoxes } from '../../shared/phone-box-press.ts';   // a box on a phone comes from below, its x in sight (verification/mobile_qa/REPORT.md)
import { bindBrokerPick } from './broker-pick.ts';
import type { CatalogResponse, RunResponse, UniverseResponse, Versions } from './core/contract.ts';
import type { FileCache } from '../../terminal/src/data/rack.ts';
import { fileCache } from '../../terminal/src/data/rack.ts';
import { mark } from '../../terminal/src/app/perf.ts';
import { spin } from '../../terminal/src/ui/spin.ts';
import { ApiFailure, type Conditional, type ScreenerApi } from './api/types.ts';
import { BootCache, cacheId, sameVersions } from './api/boot-cache.ts';
import { esc } from './format.ts';
import { IC, ico } from './icons.ts';
import { canonical, ctx, definitionOf, freshUniverse, presetOf, S, sortOfWire, stateOfDefinition, ui, wireSort } from './state.ts';
import { entriesOf } from './entries.ts';
import { applyTheme, followTheme, lastScreen, panelPrefs, saveLast, savePanel } from './storage.ts';
import { onReset, readError } from '../../shared/edge-session.ts';
import { dataLine, T } from './texts.ts';
import { closeDialog, dialogOpen, openMenu, openSave, toast } from './dialogs.ts';
import { closePop, onUniverseClick, onUniverseField, openDrawer, placePop, renderUniverse, updateUniverseLight, uCountTxt } from './universe-ui.ts';
import { fitPresets, loadDefinition, onPresetClick, openSource, renderPresets } from './presets-ui.ts';
import { onBuilderClick, onBuilderField, renderConds, updateCondsLight, bSum } from './builder.ts';
import { openAddCondition } from './add-condition.ts';
import { exportCsv, onResultsChange, onResultsClick, onResultsKey, renderResults, sizePreview, sortRows } from './results.ts';
import { bindPreview, pickStock, renderDetails, resetPreview, togglePreview } from './preview.ts';
import { dataChanged, republished, retry, runHooks, schedule, screenNow, sync, useCached } from './run.ts';
import { bindScreenGate, gateHooks, renderScreen } from './screen-gate.ts';
import { initLayout } from './layout/index.ts';   // V21 layout (subagent 1)
import { afterPress, bindPress } from './press.ts';
import { bindKeepField, keepField } from './keep-field.ts';
import { loadLogos } from './logos.ts';
import { onTimeframeField } from './timeframes.ts';

phoneBoxes();

const $ = (id: string) => document.getElementById(id)!;
let boot!: BootCache;
const tags = { catalog:null as string | null, universe:null as string | null };
let confirmed = false;

/* ---- page head (the prototype's renderHeader) ------------------------------------------------------------- */
/** what renderHeader last wrote: the head and the page actions after Screen now are written only when they changed */
const headDrawn = { head:'', acts:'' };
export function renderHeader() {
  if (afterPress('header', renderHeader)) return;          // never under a pressed pointer (press.ts, ERRORS M357)
  const p = S.source?.kind === 'preset' ? presetOf(S.source.id) : null;
  const cat = ctx.catalog, d = cat?.data;
  const data = !cat ? `<span class="sbox">${spin(T.loadingData)}</span>`
    : `<span>${esc(dataLine(ctx.universe?.rows.length ?? ctx.R?.listed ?? 0, d!.evaluation_date, d!.published_at))}</span>${!confirmed ? `<span class="sbox">${spin(T.updating)}</span>` : ''}${d!.refresh === 'failed_keeping_previous' ? `<span class="pill t-warning" title="The latest publication failed its checks; the previous one is kept.">previous publication</span>` : ''}`;   // 'refreshing' is on /health only (report 8.3, 6d.4)
  const head = `<div><span class="eyebrow">Market intelligence</span><h1>Market Screener</h1>
    <p>Screen<input class="title-in" id="titleIn" value="${esc(S.name)}" size="${Math.max(8, S.name.length)}" maxlength="120" aria-label="Screen name"><span class="pill cat ${p ? 'cat-' + esc(p.category) : 'cat-Saved'} srcpill">${p ? 'Preset · ' + esc(p.category) : S.source ? 'My screen' : 'Custom screen'}${S.dirty ? ' · edited' : ''}</span><span id="dataLine" style="display:contents">${data}</span></p></div>`;
  const ph = $('pageHead');
  if (headDrawn.head !== head || !ph.querySelector('#titleIn')) keepField(ph, () => { ph.innerHTML = head; headDrawn.head = head });
  // v21 page actions: Screen now (drawn and patched in place by screen-gate.ts renderScreen, never re-created here),
  // then Add indicator (opens the Indicators window), Reset, Save, Export
  const acts = $('pageActs');
  const rest = `<button type="button" class="btn top-add" data-hd="add" title="Add a condition (Alt+A)" ${ctx.catalog ? '' : 'disabled'}>${ico(IC.plus, 's')}Add indicator</button><button class="btn" data-hd="reset">${ico(IC.reset, 's')}Reset</button><button class="btn" data-hd="save" ${ctx.catalog ? '' : 'disabled'}>${ico(IC.save, 's')}${S.source?.kind === 'saved' && S.dirty ? 'Save changes' : 'Save screen'}</button><button class="btn primary" data-hd="export" data-menu aria-haspopup="menu">${ico(IC.export, 's')}Export</button>`;
  if (headDrawn.acts !== rest || !acts.querySelector('[data-hd="export"]')) {
    for (const ch of [...acts.children]) if (!ch.classList.contains('top-screen')) ch.remove();
    acts.insertAdjacentHTML('beforeend', rest); headDrawn.acts = rest;
  }
  if (!acts.querySelector('.top-screen')) renderScreen();
}
function onHeadClick(e: Event) {
  const b = (e.target as HTMLElement).closest('[data-hd]') as HTMLElement | null; if (!b) return;
  const k = b.dataset.hd;
  // Reset is an edit like any other (EXEC-SCREENER-V21): the table stays until Screen now
  if (k === 'reset') { S.q = ''; ($('tq') as HTMLInputElement).value = ''; loadDefinition({ universe:definitionOf({ universe:freshUniverse(), cards:[], logic:'all', atLeast:2 }).universe, conditions:[], logic:'all' }, 'Untitled screen', null); toast('Screen reset — full universe, no conditions'); return }
  if (k === 'add') { openAddCondition(); return }        // the one way to add a condition (EXEC-SCREENER-ADD)
  if (k === 'save') { openSave(); return }
  if (k === 'export') openMenu(b, [
    ['Export results (CSV)', IC.dl, () => exportCsv()],
    ['Send to Backtest', IC.send, () => {}, T.sendPhase],
    null,
    ['Duplicate as new screen', IC.dup, () => { S.source = null; S.name += ' (copy)'; S.dirty = true; renderHeader(); renderPresets(); remember(); toast('Working on a copy — Save screen to keep it') }],
    ['Method & sources', IC.book, () => { S.dtab = 'method'; togglePreview(true); $('preview').scrollIntoView({ behavior:'smooth', block:'nearest' }) }],
  ]);
}

export function markDirty() { if (!S.dirty) { S.dirty = true; renderHeader() } }

/* ---- refresh orchestration (the prototype's refresh) ------------------------------------------------------- */
type Level = 'all' | 'universe' | 'universe-light' | 'conds' | 'conds-light' | 'results';
let inRefresh = false;
/** the areas asked while a pointer was pressed (press.ts): drawn once, after the click */
const heldLevels = new Set<Level>();
export function refresh(level: Level) {
  if (inRefresh) return;
  if (level !== 'results') {                  // an edit: the gate marks the table out of date, nothing is sent (run.ts)
    inRefresh = true; try { sync() } finally { inRefresh = false }
  }
  heldLevels.add(level);
  if (batching) return;                        // drawn once when the batch ends (batch)
  if (afterPress('refresh', drawHeld)) return; // the drawing waits for the press to end (press.ts, ERRORS M357)
  drawHeld();
}
/** Run `fn`, a sequence of steps that each ask a refresh (a remembered screen brought to the table and the page drawn
    for it; a new publication and the table's definition brought to it), and draw the page once at its end, at the
    widest level asked. Each step drew the whole table before, twice in one task at boot (S4 D2). The state each step
    sets is set at once, as in refresh. */
let batching = 0;
function batch(fn: () => void) {
  batching++;
  try { fn() } finally {
    if (--batching === 0 && heldLevels.size && !afterPress('refresh', drawHeld)) drawHeld();
  }
}
function drawHeld() {
  const levels = [...heldLevels]; heldLevels.clear();
  // 'all' and 'universe' draw every area; otherwise each level asked is drawn once, in the order asked
  const wide = levels.find(l => l === 'all' || l === 'universe');
  for (const l of wide ? [wide] : levels) draw(l);
}
function draw(level: Level) {
  if (inRefresh) return; inRefresh = true;
  try {
    if (level === 'all' || level === 'universe') { renderUniverse(); renderConds() }
    else if (level === 'universe-light') { updateUniverseLight(); updateCondsLight() }
    else if (level === 'conds') renderConds();
    else if (level === 'conds-light') updateCondsLight();
    else if (level === 'results') { const u = document.getElementById('uCount'); if (u) u.innerHTML = uCountTxt(); document.querySelectorAll('[data-ucount]').forEach(el => { el.innerHTML = uCountTxt() }); updateCondsLight(); const s = document.getElementById('bSum'); if (s) s.textContent = bSum() }
    if (level === 'conds' || level === 'conds-light') { const u = document.getElementById('uCount'); if (u) u.innerHTML = uCountTxt() }
    if (ctx.repick) pickFirst();
    renderHeader(); renderResults();
    if (S.preview) renderDetails();
    if (level !== 'results') remember();
    if (ctx.R && ctx.catalog && ctx.bootState !== 'results' && !ctx.running) { ctx.bootState = 'results'; $('app').dataset.boot = 'results' }
    renderScreen();
  } finally { inRefresh = false }
}
/** The prototype's repick (openSource): once the result of a just loaded preset or saved screen is there, a picked
    stock that is not among its matches (its rows, without conditions) gives way to the first of them in the table's
    order. An edit before the result arrives cancels it. */
function pickFirst() {
  const key = canonical(definitionOf());
  if (key !== ctx.repick) { ctx.repick = null; return }
  const R = ctx.R; if (!R || R.defHash !== key || ctx.running) return;
  ctx.repick = null;
  if (!S.preview) return;
  const list = R.rows.filter(r => r.status !== 'near');
  if (list.length && !list.some(r => r.ticker === S.pick)) { S.pick = sortRows(list, S.sort)[0].ticker; S.dtab = 'stock' }
}
/** the last open screen, for the next visit (scr.last) */
let rememberT: ReturnType<typeof setTimeout> | undefined, pending = false, dropped = false;
/* EXEC-MU-ACCOUNTS Phase 0 (M473): the account ended or changed ('cleared', another login): the waiting save is
   cancelled and nothing is written any more, also not by the pagehide of the reload that follows */
onReset(() => { clearTimeout(rememberT); pending = false; dropped = true });
function remember(now = false) {
  if (dropped) return;
  clearTimeout(rememberT); pending = true;
  const write = () => {
    pending = false;
    if (dropped || !ctx.catalog) return;
    saveLast({ name:S.name, definition:definitionOf(), ...(S.source?.kind === 'saved' ? { item_id:S.source.item_id } : S.source?.kind === 'preset' ? { preset:S.source.id } : {}), ...wireSort(S.sort), near:S.nearMiss });
  };
  if (now) write(); else rememberT = setTimeout(write, 400);
}
addEventListener('pagehide', () => { if (pending && !dropped) remember(true) });

/* ---- catalog and universe ---------------------------------------------------------------------------------- */
function useCatalog(c: CatalogResponse) {
  const changed = !ctx.catalog || !sameVersions(ctx.catalog.versions, c.versions);
  ctx.catalog = c; ctx.entries = entriesOf(c); ctx.byKey = new Map(ctx.entries.map(e => [e.key, e]));
  if (changed) { ctx.counts.clear(); if (ctx.R?.run && !sameVersions(ctx.R.run.versions, c.versions)) { ctx.R = null; resetPreview() } }
  mark('catalog');
}
function useUniverse(u: UniverseResponse) { ctx.universe = u; mark('universe') }

/** a worker answer at another price_data than the catalog: ask catalog and universe again (6c.5 item 3). Once per
    (answer's, catalog's) price_data pair each REASK_MS: edge-bff reads the worker's health at most once a minute
    (screener.py HEALTH_SECONDS), so until then a catalog asked again answers 304, and every run, preview or column
    answer would ask again (QA M3, ERRORS M359). */
const REASK_MS = 60_000;
let reasking = false, reasked = { pair:'', at:0 };
async function versionSeen(v: Versions) {
  if (!ctx.catalog || v.price_data === ctx.catalog.versions.price_data || reasking) return;
  const pair = `${v.price_data}|${ctx.catalog.versions.price_data}`, now = Date.now();
  if (pair === reasked.pair && now - reasked.at < REASK_MS) return;
  reasked = { pair, at:now };
  reasking = true;
  try {
    const [c, u] = await Promise.all([ctx.api.catalog(tags.catalog), ctx.api.universe(tags.universe)]);
    if (c.status === 200) { tags.catalog = c.etag; useCatalog(c.body); boot.putCatalog(ctx.login, c.bytes, c.etag, c.body) }
    if (u.status === 200) { tags.universe = u.etag; useUniverse(u.body); boot.putUniverse(ctx.login, u.bytes, u.etag, u.body) }
    batch(() => {
      refresh('all');
      if (c.status === 200 || u.status === 200) republished();   // the table's definition, never the pending edits
    });
  } catch { /* the next answer asks again */ } finally { reasking = false }
}

/** restore the last open screen once the catalog is known (its cards are mapped on the catalog's entries) */
let restored = false;
function restoreLast(cachedResult: RunResponse | null) {
  if (restored || !ctx.catalog) return; restored = true;
  const last = lastScreen();
  if (!last) { batch(() => { screenNow(); refresh('all') }); return }
  const src = last.item_id ? { kind:'saved' as const, item_id:last.item_id, revision:0 } : last.preset ? { kind:'preset' as const, id:last.preset } : null;
  const st = stateOfDefinition(last.definition);
  S.universe = st.universe; S.cards = st.cards; S.logic = st.logic; S.atLeast = st.atLeast; S.timeframe = st.timeframe; S.name = last.name || 'Untitled screen';
  S.source = src; S.dirty = false;
  S.sort = sortOfWire(last);
  S.nearMiss = !!last.near;
  // the cached result of this definition, when its versions equal the catalog's (6c.4 S5): no run; else it is run
  // (the boot restores the last screen at once: the one case besides Screen now, a saved screen, Retry and a
  // publication change that brings a definition to the table, run.ts)
  const def = definitionOf(), key = canonical(def);
  const p = boot.pointer();
  if (cachedResult && p?.last && canonical(p.last.definition) === key && sameVersions(cachedResult.versions, ctx.catalog.versions)) {
    useCached(cachedResult, def); mark('results from cache');
  }
  batch(() => { screenNow(); refresh('all') });
}

/* ---- boot (6c.4) ------------------------------------------------------------------------------------------- */
const failMsg = (e: unknown) => e instanceof ApiFailure ? e.message : T.unreachable;
async function withRetry<T>(fn: () => Promise<T>, onWait: (msg: string) => void): Promise<T> {
  for (let k = 0; ; k++) {
    try { return await fn() }
    catch (e) {
      const f = e instanceof ApiFailure ? e : null;
      if (f?.code === 'SCREENER_NOT_READY') { onWait(f.message); await sleep(Math.max(1, f.retryAfter ?? 5) * 1000); continue }
      if (f?.code === 'BUSY' && k < 2) { onWait(f.message); await sleep(1000 * (k + 1)); continue }
      if ((f?.code === 'SCREENER_UNAVAILABLE' || f?.code === 'NETWORK') && k < 1) { onWait(f.message); await sleep(2000); continue }
      throw e;
    }
  }
}
const sleep = (ms: number) => new Promise(ok => setTimeout(ok, ms));

/** a refusal of the account's plan or second factor (the shared module's kinds 'upgrade' and 'mfa'), not an outage */
const accessRefused = (e: unknown) => {
  if (!(e instanceof ApiFailure)) return false;
  const kind = readError(e.status, { error:{ code:e.code } }).kind;
  return kind === 'upgrade' || kind === 'mfa';
};
function bootFailed(msg: string, retry: boolean) {
  ctx.runError = msg; ctx.running = false;
  $('resPane').innerHTML = `<div class="empty" role="alert"><strong>The screener could not load</strong>${esc(msg)}${retry ? `<div class="acts"><button class="btn sm" data-act="reboot">${ico(IC.reset, 's')}${T.retry}</button></div>` : ''}</div>`;
  const dl = document.getElementById('dataLine'); if (dl) { dl.innerHTML = `<span class="note down">${esc(msg)}</span>`; headDrawn.head = '' }
}

export async function bootPage(api: ScreenerApi, opts: { cache?: FileCache } = {}) {
  ctx.api = api;
  mark('page script');
  applyTheme(); followTheme(() => { if (S.preview) renderDetails() });
  const pp = panelPrefs();
  S.preview = !!pp.preview; S.bOpen = pp.bOpen ?? true; S.perPage = [10, 25, 50, 100].includes(pp.perPage!) ? pp.perPage! : 25;
  S.pvView = pp.pvView === 'perf' ? 'perf' : 'chart'; S.perf = pp.perf || '6M';
  Object.assign(ui, { refresh, renderHeader, renderUniverse, renderPresets, renderConds, renderResults, renderDetails, togglePreview, pickStock, openSource, toast, markDirty, schedule, versionSeen, remember, renderScreen, screenNow, retry, dataChanged });
  runHooks.mark = mark;
  runHooks.answered = (def, bytes, r) => { if (ctx.login) boot.putResult(ctx.login, def, bytes, r) };
  bind();
  bindBrokerPick();   // the flow indicators' broker list (EXEC-SCREENER-BROKER-PICK)
  initLayout();   // V21 layout (subagent 1)
  boot = new BootCache(opts.cache ?? fileCache());
  const et = boot.etags();
  tags.catalog = et.catalog; tags.universe = et.universe;
  renderHeader(); renderUniverse(); renderConds(); renderResults();

  // S2: everything at once
  const sessionP = api.session().then(s => { ctx.login = cacheId(s); ctx.limits = s.limits ?? {}; mark('session'); return s });
  const catP = withRetry(() => api.catalog(et.catalog), m => { const dl = document.getElementById('dataLine'); if (dl) { dl.innerHTML = `<span class="sbox">${spin(esc(m))}</span>`; headDrawn.head = '' } });
  const uniP = withRetry(() => api.universe(et.universe), () => {});
  const itemsP = api.items('screen'), metricsP = api.items('metric'), watchP = api.watchlist();
  // S6: saved screens, My metrics and the watchlist fill in whenever they answer
  itemsP.then(r => { ctx.saved = r.items; renderPresets(); if (S.source?.kind === 'saved') { const s = ctx.saved.find(x => x.item_id === (S.source as any).item_id); if (s) S.source = { kind:'saved', item_id:s.item_id, revision:s.revision }; else { S.source = null; S.dirty = true } renderHeader() } })
    .catch(e => { ctx.saved = []; renderPresets(); if (!(e instanceof ApiFailure && e.status === 401)) toast(`Saved screens: ${failMsg(e)}`) });
  metricsP.then(r => { ctx.metrics = r.items }).catch(() => { ctx.metrics = [] });
  watchP.then(r => { ctx.watch = new Set(r.tickers.map(t => t.ticker)); ctx.watchError = null; renderResults() })
    .catch(e => { ctx.watch = null; ctx.watchError = failMsg(e); renderResults() });   // the disabled stars say why

  let session;
  try { session = await sessionP }
  catch (e) { bootFailed(failMsg(e), !(e instanceof ApiFailure && e.status === 401)); return }
  // the Terminal's issuer logos beside the tickers (logos.ts; the user 2026-12-06), for a signed-in page only: until the
  // list answers, and wherever it has no logo or the plan cannot read it, a stock shows its monogram
  loadLogos(api);

  // S3: cached paint, only after an authenticated answer, only for this login under the same access (cacheId)
  const cached = await boot.read(cacheId(session)).catch(() => ({ catalog:null, universe:null, result:null }));
  if (cached.catalog && !ctx.catalog) {
    useCatalog(cached.catalog); if (cached.universe) useUniverse(cached.universe);
    ctx.bootState = 'cached'; $('app').dataset.boot = 'cached';
    restoreLast(cached.result);
  }

  // S4: confirm or replace
  let cat: Conditional<CatalogResponse>, uni: Conditional<UniverseResponse>;
  try { [cat, uni] = await Promise.all([catP, uniP]) }
  catch (e) {
    // the plan (or the second factor) no longer lets this account read the Screener: nothing of the cached paint stays
    // (re-check R1-17), and the refusal's words say why
    if (accessRefused(e)) { boot.drop(); ctx.R = null; confirmed = true; bootFailed(failMsg(e), false); return }
    if (!ctx.catalog) bootFailed(failMsg(e), true); else { confirmed = true; ctx.runError = failMsg(e); refresh('results') } return
  }
  if (cat.status === 304 && !cached.catalog) cat = await api.catalog(null).catch(() => cat);     // 304 without the bytes: ask again in full
  if (uni.status === 304 && !cached.universe) uni = await api.universe(null).catch(() => uni);
  if (cat.status === 200) { tags.catalog = cat.etag; useCatalog(cat.body); boot.putCatalog(ctx.login, cat.bytes, cat.etag, cat.body).catch(() => {}) }
  if (uni.status === 200) { tags.universe = uni.etag; useUniverse(uni.body); boot.putUniverse(ctx.login, uni.bytes, uni.etag, uni.body).catch(() => {}) }
  if (!ctx.catalog) { bootFailed(T.unreachable, true); return }
  confirmed = true;
  if (!restored) restoreLast(cached.catalog && cat.status === 304 ? cached.result : null);
  else if (cat.status === 200 || uni.status === 200) batch(() => { refresh('all'); republished() })   // the table's definition at the new publication
  else renderHeader();                  // both 304: the cached paint is confirmed as drawn; only "Updating…" goes
}

/* ---- events (the prototype's delegated listeners) ---------------------------------------------------------- */
let typingT: ReturnType<typeof setTimeout> | undefined, typingEl: HTMLInputElement | null = null;
function bind() {
  bindPress(document, window);          // first: its capture listeners run before the page's own (press.ts)
  bindKeepField(document);              // typed text survives an area redraw (keep-field.ts, ERRORS M373)
  bindScreenGate();
  // Screen now's shortcuts apply a number the user typed and its 350 ms debounce has not applied yet (screen-gate.ts)
  gateHooks.flush = () => { if (typingT === undefined || !typingEl) return; clearTimeout(typingT); typingT = undefined; const t = typingEl; typingEl = null; onUniverseField(t) || onBuilderField(t) };
  $('pageHead').addEventListener('click', onHeadClick); $('pageActs').addEventListener('click', onHeadClick);
  $('pageHead').addEventListener('change', e => {
    const t = e.target as HTMLInputElement; if (t.id !== 'titleIn') return;
    const v = t.value.trim() || 'Untitled screen';
    if (v !== S.name) { S.name = v; markDirty(); remember() } else t.value = v;
  });
  $('pageHead').addEventListener('keydown', e => { const t = e.target as HTMLInputElement; if (t.id === 'titleIn' && e.key === 'Enter') t.blur() });
  $('pageHead').addEventListener('input', e => { const t = e.target as HTMLInputElement; if (t.id === 'titleIn') t.size = Math.max(8, t.value.length) });
  const onClick = (e: Event) => {
    const b = (e.target as HTMLElement).closest('button,[data-tgl]') as HTMLElement | null; if (!b) return;
    if (onUniverseClick(b) || onPresetClick(b) || onBuilderClick(b)) return;
  };
  for (const id of ['cardU', 'cardC', 'pop', 'drawerHost']) {
    const el = $(id);
    el.addEventListener('click', onClick);
    el.addEventListener('change', e => { const t = e.target as HTMLInputElement; if (t.id === 'tq' || t.id === 'pvq') return; clearTimeout(typingT); typingT = undefined; typingEl = null; onTimeframeField(t) || onUniverseField(t) || onBuilderField(t) });
    el.addEventListener('input', e => {
      const t = e.target as HTMLInputElement; if (t.type !== 'number') return;
      clearTimeout(typingT); typingEl = t; typingT = setTimeout(() => { typingT = undefined; typingEl = null; onUniverseField(t) || onBuilderField(t) }, 350);
    });
  }
  $('drawerHost').addEventListener('mousedown', e => { if ((e.target as HTMLElement).matches('[data-dwrap]')) openDrawer(false) });
  // role=tab and role=radio segments: arrow keys move between the preset category tabs and the Match choices (report
  // 9.2 accessibility); the choice re-renders its card, so the focus is put back on the chosen button
  const arrows = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement, role = t.getAttribute('role');
    if ((role !== 'tab' && role !== 'radio') || !(e.key === 'ArrowRight' || e.key === 'ArrowLeft')) return;
    const all = [...t.parentElement!.querySelectorAll<HTMLElement>(`[role="${role}"]`)], i = all.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1);
    const n = all[(i + all.length) % all.length]; e.preventDefault(); n.click();
    if (n.dataset.logic) ($('cardC').querySelector(`[data-logic="${n.dataset.logic}"]`) as HTMLElement | null)?.focus();
  };
  $('cardU').addEventListener('keydown', arrows); $('cardC').addEventListener('keydown', arrows);
  document.addEventListener('pointerdown', e => {
    const t = e.target as HTMLElement;
    if (!t.closest('#menu') && !t.closest('[data-menu]')) $('menu').hidden = true;
    if (S.pop && !t.closest('#pop') && !t.closest('[data-qf]')) closePop();
  });
  document.addEventListener('keydown', e => {
    const tag = (document.activeElement as HTMLElement | null)?.tagName || '';
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(tag) && !dialogOpen()) { e.preventDefault(); openAddCondition() }   // "/" opens Add a condition
    if (e.key === 'Escape') {
      if (!$('menu').hidden) { $('menu').hidden = true; return }
      if (dialogOpen()) { closeDialog(); return }
      if (S.pop) { closePop(); return }
      if (S.drawer) { openDrawer(false); return }
      if (S.preview && !/INPUT|TEXTAREA|SELECT/.test(tag)) togglePreview(false);
    }
  });
  addEventListener('resize', () => { fitPresets(); if (S.pop) placePop(); sizePreview() });
  addEventListener('scroll', () => { if (S.pop) placePop(); sizePreview() }, { passive:true });
  for (const id of ['resPane', 'resTools', 'bulk']) $(id).addEventListener('click', onResultsClick);
  for (const id of ['resPane', 'resTools']) $(id).addEventListener('change', onResultsChange);
  $('resPane').addEventListener('keydown', onResultsKey);
  $('resPane').addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-act="reboot"]')) location.reload() });
  const tq = $('tq') as HTMLInputElement;
  tq.addEventListener('input', () => { S.q = tq.value; renderResults() });
  tq.addEventListener('keydown', e => { if (e.key === 'Escape' && S.q) { S.q = ''; tq.value = ''; renderResults() } });
  $('tqClear').onclick = () => { S.q = ''; tq.value = ''; renderResults(); tq.focus() };
  $('cardC').addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-act="btoggle"]')) savePanel({ bOpen:S.bOpen }) });
  $('resPane').addEventListener('change', e => { if ((e.target as HTMLElement).id === 'perPage') savePanel({ perPage:S.perPage }) });
  bindPreview();
}
