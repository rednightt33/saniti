/* WORKSPACE-TABS (PLAN.md; the user's decisions of 2026-12-10, "ok semua"; go "ok, mulai bangun tab, cache logo ikut
   dikerjakan - bangun dulu di branch"): several EDGE pages at once in one browser tab, as Chrome tabs (mockup option 1).

   The shell (static/edge-app.js) keeps its rail and its own pages (the Monitor, the account pages, a tab the account cannot
   open); this module owns a strip of tabs over the page area and one frame per tab, kept outside the shell's renderer so
   a tab's page is never reloaded by a render. The decisions it holds:
     1. at most MAX_TABS (8) tabs; + refuses with a message when full;
     2. the Terminal's ticker is the tab's own (/terminal-app/?in=edge&s=<TICKER>, terminal/src/app/tab.ts);
     3. a page opened from another page (edge-nav) opens a new tab, or the active tab when 8 are open; a tab already
        showing that page and ticker is shown instead;
     4. every open tab keeps its page loaded (KEPT_LOADED = MAX_TABS; changed by the user 2026-12-11, UD202, "Kita go
        with option A": with 4 kept, a walk through 7 tabs reloaded every one of them, while the pages kept send nothing
        while hidden and a Terminal costs about 40 MB, a light page 1-6 MB); a tab not opened since a reload loads when
        opened (a restored workspace loads only its active tab);
     5. no Ctrl+K and no "Open ticker or page" button at the tab level (the Terminal keeps its own Ctrl+K);
     6. the tab list and Recently opened are kept in this browser (WS_KEY, a `user` cache key of the registry, so a
        sign-out or another user clears it); with them each window's open tabs (UD444 C, shared/workspace-open.ts), so a
        page that keeps settings per tab keeps those of every tab still open in any window. EXEC-REFINE-23DEC D11 (UD518 A,
        the user 2026-12-23) changes it for the tabs: a copy is kept on the account and comes back at the next sign-in, on
        any browser (shared/workspace-account.ts, which holds the rules); Recently opened stays this browser's;
     7. no tabs on a phone (the shell does not mount it there).
   Measured on the beta 2026-12-10 (PLAN.md): a switch between loaded tabs takes 15-32 ms; a hidden frame keeps its size
   (visibility, not display: a frame shown again after display:none recomputed its chart, 103 ms).

   Nothing here names a page: the pages, their names and icons come from the shell's rail (mount's `pages`), so a new page
   of the rail is a tab without a change here. Every word comes from EdgeLabels.workspace (static/edge-labels.js). */
import { cachedIssuerLogos, issuerLogoIcon, issuerLogoSrc, readIssuerLogos } from './issuer-logos.ts';
import { readReferenceBytes, referenceJson, referenceRows, type RefAnswer } from './reference-file.ts';
import { COPY_EVENT, OPEN_BEAT, TAB_ID, WS_KEY, copyText, withOpen } from './workspace-open.ts';
import { ACCOUNT_KEY, ACCOUNT_WAIT, GRID_KEY, accountText, isTabSetting, layoutBack, layoutOpen, readAccount, settingsBack, settingsOf, signature } from './workspace-account.ts';

/* the saved value's key, the tab id form, the windows' open tabs (UD444 C) and the copies' hand-over (UD446 B) live in
   shared/workspace-open.ts, which the pages in the tabs import alone */
export { COPY_EVENT, OPEN_BEAT, OPEN_TTL, OPEN_WINDOWS, TAB_ID, WIN_ID, WS_KEY, copyPairs, copyText, openTabs, withOpen } from './workspace-open.ts';
export { accountPage } from './workspace-account.ts';
/* the shell's copy of the one rule for opening an alert's chart (EXEC-REFINE-23DEC D17), beside the tabs it opens in */
export { HAND, HAND_MESSAGE, alertChart, tabTicker } from './alert-open.ts';
// EXEC UD601: the Terminal's first request, sent by the shell (the page takes the answer: takeOpening)
import { HELD, askReads, keptHere, letGo, withAhead } from './opening-ask.ts';
import { codeText, isInstrumentCode } from './instrument-code.ts';
import { priceCells, rollPrice } from './roll-price.ts';
import { StripLive, quoteOnBars } from './strip-live.ts';
import { onSeen, seen } from './seen.ts';
export { OPENING_KEY, askOpening, askReads, copyOpening, dropOpening, keptAsk, keptHere, keptToken, takeOpening, withAhead } from './opening-ask.ts';
export const MAX_TABS = 8;
/** the tabs that keep their page loaded: all of them (decision 4 as changed by UD202), so it follows MAX_TABS */
export const KEPT_LOADED = MAX_TABS;
export const RECENT_MAX = 10;
export const RECENT_SHOWN = 8;
export const RESULTS_SHOWN = 8;
/** UD715: the figures a price change leaves in this browser's copy of the tabs, at most this often; and how long after EDGE was put out of
    sight its strip still follows the prices */
const PRICE_KEEP_MS = 60_000, UNSEEN_REST_MS = 60_000;
/** the page of a new tab (its search and Recently opened), never a page of the rail */
export const NEW = 'new';
/** EXEC-REFINE-17DEC RF37: the keys the shell binds inside the tabs' pages, with Alt (KeyboardEvent.code): a new tab, close
    the tab. A page's own binding of one of them wins inside that page (mount's onKey); tests/test_shell_keys.py reads this
    list and every page's sources */
export const SHELL_KEYS = { KeyT: 'new tab', KeyW: 'close the tab' } as const;
/* EXEC-CRYPTO-PAGES T2: a tab's ticker is an instrument's code: an IDX code, or an asset's CLASS:CODE (CRYPTO:BTC), kept
   whole as the tab's ticker and shown without its class (shared/instrument-code.ts). The shell of a site that offers no
   asset keeps such a tab as it keeps any ticker: its Terminal says the instrument is not there and opens its own */
const TICKER = { test:(s: string) => isInstrumentCode(s) };
export { isInstrumentCode };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** UD440 B (the user 2026-12-18, "B"): a new tab's id is unique across the browser's windows, not only in its own: 't' and
    ID_CHARS random letters or digits (36^8, about 2.8 x 10^12 ids). The Terminal keeps a tab's chart arrangement and the
    settings of its charts 2-4 by the tab's id (ml.grid `tabs`, `mc.<tab>.<k>.`), and the ids were a count kept by each
    window ('t' + 1, 2, 3 ... from the highest id restored): two EDGE windows open at once gave their new tabs the same ids
    (t3 in both), so two different tabs read and wrote one tab's settings, and a closed last tab's id was given again after
    a reload, to a new tab that then opened on the closed tab's settings. The ids saved before (t1, t2 ...) keep their form
    and stay as they are; a random id never takes one of them (a different length, and the model refuses an id it holds). */
export const ID_CHARS = 8;
export function randomTabId(bytes: (n: number) => Uint8Array = n => {
  const a = new Uint8Array(n);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') return crypto.getRandomValues(a);
  for (let i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
  return a;
}): string {
  return 't' + Array.from(bytes(ID_CHARS), b => (b % 36).toString(36)).join('');
}
/** a quote as the Terminal sends it or as it was saved, or null */
export function validQuote(q: unknown): Quote | null {
  const x = q as Partial<Quote> | null;
  return x && typeof x.d === 'string' && DAY.test(x.d) && typeof x.pd === 'string' && DAY.test(x.pd) && x.pd < x.d
    && Number.isFinite(x.c) && x.c! > 0 && Number.isFinite(x.pc) && x.pc! > 0
    ? { d:x.d, c:x.c!, pd:x.pd, pc:x.pc!, ...(typeof x.s === 'string' && DAY.test(x.s) ? { s:x.s } : {}) } : null;
}

/** a Terminal tab's last price and the close of the session before it (sent by the Terminal in the tab, terminal/src/app/tab.ts
    quoteOf; EXEC-WORKSPACE-TABS UD194, shape C6); kept with the tab so a tab not opened since a reload shows it remembered. It
    follows the live price (UD715, strip-live.ts); `s`: the last day of the published prices, whose close is final */
export interface Quote { d: string; c: number; pd: string; pc: number; s?: string }
/** how the instrument of a tab is written when it is none of the shell's own lists (UD714, ERRORS M1167: a coin): its name, the
    decimals of its price and its logo's version, sent by the Terminal in the tab (terminal/src/app/tab.ts faceOf). Kept with the
    tab and with its Recently opened entry, so a tab not opened since a reload shows it too */
export interface Face { label: string; decimals?: number; logo?: string }
/** a face as the Terminal sends it or as it was saved, or null */
export function validFace(f: unknown): Face | null {
  const x = f as Partial<Face> | null;
  if (!x || typeof x !== 'object' || typeof x.label !== 'string' || !/^[^\s<>&"'\\]{1,24}$/.test(x.label)) return null;
  return { label:x.label, ...(Number.isInteger(x.decimals) && x.decimals! >= 0 && x.decimals! <= 15 ? { decimals:x.decimals } : {}),
    ...(typeof x.logo === 'string' && /^[0-9a-f]{8,64}$/.test(x.logo) ? { logo:x.logo } : {}) };
}
/** `from` (UD439 B): the tab this one is a copy of (the menu's Duplicate), kept until a page of its kind has taken the
    source's settings for it: a page that keeps settings per tab (the Terminal: its charts 2-4 and their arrangement) gives
    the copy the source's own settings instead of the shared ones, so the copy shows what its source showed; from then on
    each tab keeps its own. UD446 B (the user 2026-12-18): taken at the moment of Duplicate by a loaded page of the copy's
    kind (COPY_EVENT), else by the next one that starts (its frame's `data-copies`), or the copy's own first page (its
    frame's `data-from`) */
export interface Tab { id: string; page: string; sym: string | null; pinned: boolean; q?: Quote; f?: Face; from?: string }
export interface Recent { page: string; sym: string | null; at: number; f?: Face }
export interface Saved { v: 1; tabs: Tab[]; active: string | null; recent: Recent[] }

/* ================================================= the model ================================================= */

/** The tabs, the active one, the selection, Recently opened and which tabs keep their page loaded. Pure: no DOM, no
    storage; `known` says whether a page exists, `symbolic` whether a page carries a ticker (the Terminal). */
export class Workspace {
  tabs: Tab[] = [];
  active: string | null = null;
  sel = new Set<string>();
  anchor: string | null = null;
  recent: Recent[] = [];
  private used = new Map<string, number>();
  private clock = 0;
  constructor(readonly known: (page: string) => boolean, readonly symbolic: (page: string) => boolean, readonly now: () => number = () => Date.now(),
    readonly newId: () => string = () => randomTabId()) {}

  /** a new tab's id (UD440 B: random, so unique across windows), never one a tab of this window holds */
  private id() {
    for (let i = 0; i < 64; i++) { const id = this.newId(); if (TAB_ID.test(id) && !this.get(id)) return id }
    let id: string; do id = randomTabId(); while (this.get(id)); return id;            // a source that keeps failing: the browser's own
  }
  get(id: string | null) { return this.tabs.find(t => t.id === id) || null }
  get current() { return this.get(this.active) }
  get full() { return this.tabs.length >= MAX_TABS }
  index(id: string) { return this.tabs.findIndex(t => t.id === id) }
  private symOf(page: string, sym: string | null) { return this.symbolic(page) && sym && TICKER.test(sym) ? sym : null }
  private order() { this.tabs.sort((a, b) => Number(b.pinned) - Number(a.pinned)) }   // stable: pinned first, own order kept

  /** a tab already showing this page (and this ticker, when one is given; any ticker of the page when `sym` is null) */
  find(page: string, sym: string | null) {
    const same = (t: Tab) => t.page === page && (sym === null || t.sym === this.symOf(page, sym));
    const cur = this.current;
    return cur && same(cur) ? cur : this.tabs.find(same) || null;
  }
  remember(page: string, sym: string | null) {
    if (page === NEW || !this.known(page)) return;
    sym = this.symOf(page, sym);
    const f = sym ? this.faceFor(sym) : undefined;
    this.recent = [{ page, sym, at:this.now(), ...(f ? { f } : {}) }, ...this.recent.filter(r => !(r.page === page && r.sym === sym))].slice(0, RECENT_MAX);
  }
  /** how an instrument is written, from any tab or entry that says it */
  private faceFor(sym: string): Face | undefined { return this.tabs.find(t => t.sym === sym && t.f)?.f ?? this.recent.find(r => r.sym === sym && r.f)?.f }
  /** the Terminal of the tab said how `sym` is written; false when nothing changed. A part it does not send (its logo list is
      not here yet) stays as it was; every tab and entry of the instrument takes it */
  face(id: string, sym: string, said: unknown) {
    const t = this.get(id), v = validFace(said);
    if (!t || !v || t.sym !== sym || !this.symbolic(t.page)) return false;
    let changed = false;
    for (const x of [...this.tabs, ...this.recent]) if (x.sym === sym) {
      const f = { ...x.f, ...v };
      if (x.f && x.f.label === f.label && x.f.decimals === f.decimals && x.f.logo === f.logo) continue;
      x.f = f; changed = true;
    }
    return changed;
  }
  /** a new tab after `after` (the active tab by default; the end when null), never among the pinned; null when full */
  open(page: string, sym: string | null = null, after: string | null | undefined = this.active, focus = true): Tab | null {
    if (this.full || (page !== NEW && !this.known(page))) return null;
    const t: Tab = { id:this.id(), page, sym:this.symOf(page, sym), pinned:false }, f = t.sym ? this.faceFor(t.sym) : undefined;
    if (f) t.f = f;
    const at = after ? this.index(after) + 1 : this.tabs.length;
    this.tabs.splice(Math.max(at <= 0 ? this.tabs.length : at, this.tabs.filter(x => x.pinned).length), 0, t);
    this.remember(t.page, t.sym);
    if (focus) this.activate(t.id);
    return t;
  }
  /** the tab shows another page (the rail, a new tab's choice) */
  navigate(id: string, page: string, sym: string | null = null) {
    const t = this.get(id);
    if (!t || (page !== NEW && !this.known(page))) return false;
    if (t.page !== page || t.sym !== this.symOf(page, sym)) delete t.q;
    if (t.page !== page) delete t.from;                    // another page: no longer a copy of its source's page (UD439 B)
    t.page = page; t.sym = this.symOf(page, sym); this.dress(t);
    this.remember(t.page, t.sym);
    return true;
  }
  /** the Terminal of the tab moved to another ticker (it says so after a choice) */
  follow(id: string, sym: string) {
    const t = this.get(id);
    if (!t || !this.symbolic(t.page) || !TICKER.test(sym) || t.sym === sym) return false;
    t.sym = sym; delete t.q; this.dress(t); this.remember(t.page, sym);
    return true;
  }
  /** a tab on another instrument is written as that one is, when a tab or an entry already says how */
  private dress(t: Tab) { delete t.f; const f = t.sym ? this.faceFor(t.sym) : undefined; if (f) t.f = f }
  /** the Terminal of the tab sent its last close for `sym`; false when nothing changed (another ticker, the same figures) */
  quote(id: string, sym: string, q: unknown) {
    const t = this.get(id), v = validQuote(q);
    if (!t || !v || t.sym !== sym || !this.symbolic(t.page)) return false;
    if (t.q && t.q.d === v.d && t.q.c === v.c && t.q.pd === v.pd && t.q.pc === v.pc && t.q.s === v.s) return false;
    t.q = v; return true;
  }
  /** a click: `only` selects the tab alone; `toggle` (Ctrl/Cmd) adds or removes it; `range` (Shift) selects from the anchor */
  activate(id: string, how: 'only' | 'toggle' | 'range' = 'only') {
    if (!this.get(id)) return;
    if (how === 'toggle' && this.sel.has(id) && this.sel.size > 1) {
      this.sel.delete(id);
      if (this.active === id) { const next = [...this.sel].pop()!; this.active = next; this.touch(next) }
      return;
    }
    if (how === 'toggle') { this.sel.add(id); this.anchor = id }
    else if (how === 'range' && this.anchor && this.get(this.anchor)) {
      const a = this.index(this.anchor), b = this.index(id);
      this.sel = new Set(this.tabs.slice(Math.min(a, b), Math.max(a, b) + 1).map(t => t.id));
    } else { this.sel = new Set([id]); this.anchor = id }
    this.active = id; this.touch(id);
  }
  private touch(id: string) { this.used.set(id, ++this.clock) }
  /** the tabs a command acts on: the selection when the tab is in it, else the tab alone; in the strip's order */
  targets(id: string) { const ids = this.sel.has(id) && this.sel.size > 1 ? [...this.sel] : [id]; return ids.filter(i => this.get(i)).sort((a, b) => this.index(a) - this.index(b)) }
  /** closes tabs; the tab beside the active one takes its place; closing the last leaves one new tab */
  close(ids: string[]) {
    const was = this.active ? this.index(this.active) : 0;
    for (const id of ids) { const i = this.index(id); if (i < 0) continue; this.remember(this.tabs[i].page, this.tabs[i].sym); this.tabs.splice(i, 1); this.used.delete(id); this.sel.delete(id) }
    if (!this.tabs.length) { this.active = null; this.open(NEW, null, null); return }
    if (!this.get(this.active)) this.activate(this.tabs[Math.min(was, this.tabs.length - 1)].id);
    else this.sel = new Set([this.active!]);
  }
  /** a copy of each tab right after it, as many as there is room for; the last copy becomes active. Returns the count.
      UD439 B: each copy names its source (`from`), so it takes the source's own settings; a copy of a copy that has not
      taken its settings yet names the first source (the copy has no settings of its own yet, and its source's have not
      changed: a page of their kind that loads takes the waiting copies first, UD446 B). */
  duplicate(ids: string[]) {
    let last: Tab | null = null, n = 0;
    for (const id of ids) {
      const t = this.get(id); if (!t || this.full) continue;
      const c: Tab = { id:this.id(), page:t.page, sym:t.sym, pinned:t.pinned, ...(t.q ? { q:{ ...t.q } } : {}), ...(t.f ? { f:{ ...t.f } } : {}), from:t.from || t.id };
      this.tabs.splice(this.index(id) + 1, 0, c); last = c; n++;
    }
    if (last) this.activate(last.id);
    return n;
  }
  /** a copy has taken its source's settings (its page has loaded once, or a page of its kind took them for it, UD446 B)
      and is its own tab from now on (UD439 B); false when the tab named no source */
  started(id: string) {
    const t = this.get(id);
    if (!t?.from) return false;
    delete t.from; return true;
  }
  pin(ids: string[], on: boolean) {
    for (const id of ids) { const t = this.get(id); if (t) t.pinned = on }
    if (on) { const moved = ids.map(i => this.get(i)!).filter(Boolean); this.tabs = [...moved, ...this.tabs.filter(t => !moved.includes(t))] }
    this.order();
  }
  /** drags tabs before or after another of the same kind (pinned or not); false when the move is not allowed */
  move(ids: string[], target: string, before: boolean) {
    const to = this.get(target), moving = ids.map(i => this.get(i)!).filter(t => t && t.pinned === to?.pinned);
    if (!to || !moving.length || moving.includes(to)) return false;
    this.tabs = this.tabs.filter(t => !moving.includes(t));
    const at = this.index(target) + (before ? 0 : 1);
    this.tabs.splice(at, 0, ...moving);
    this.order();
    return true;
  }
  /** the copies still waiting for their source's settings (UD446 B), of page `page` (any page when null) */
  waiting(page: string | null = null) { return this.tabs.filter(t => t.from && (page === null || t.page === page)) }
  /** the tabs of `loaded` (those whose page is loaded) that may take the waiting copies of `page`: the tabs showing that
      page, the copies' sources first, then the strip's order */
  hostsFor(page: string, loaded: Iterable<string>) {
    const from = new Set(this.waiting(page).map(t => t.from));
    const ok = new Set(loaded);
    return this.tabs.filter(t => t.page === page && ok.has(t.id)).sort((a, b) => Number(from.has(b.id)) - Number(from.has(a.id))).map(t => t.id);
  }
  /** the tabs whose page stays loaded: the active one and the ones used last, KEPT_LOADED at most (every tab since UD202;
      a new tab has no page) */
  loaded(): Set<string> {
    const pages = this.tabs.filter(t => t.page !== NEW);
    const by = (t: Tab) => t.id === this.active ? Infinity : this.used.get(t.id) || 0;
    return new Set(pages.sort((a, b) => by(b) - by(a)).slice(0, KEPT_LOADED).map(t => t.id));
  }
  save(): Saved { return { v:1, tabs:this.tabs.map(t => ({ ...t, ...(t.q ? { q:{ ...t.q } } : {}) })), active:this.active, recent:this.recent.slice() } }
  /** restores a saved workspace, dropping what is not valid now (an unknown page, a bad ticker, extra tabs) */
  restore(saved: unknown) {
    const s = saved as Partial<Saved> | null;
    if (!s || s.v !== 1 || !Array.isArray(s.tabs)) return false;
    const seen = new Set<string>();
    this.tabs = s.tabs.filter((t: any) => t && typeof t.id === 'string' && TAB_ID.test(t.id) && !seen.has(t.id) && seen.add(t.id)
        && typeof t.page === 'string' && (t.page === NEW || this.known(t.page)))
      .slice(0, MAX_TABS).map((t: any) => {
        const tab: Tab = { id:t.id, page:t.page, sym:this.symOf(t.page, typeof t.sym === 'string' ? t.sym : null), pinned:t.pinned === true };
        const q = tab.sym ? validQuote(t.q) : null, f = tab.sym ? validFace(t.f) : null;
        // a copy not opened before the reload still starts from its source (UD439 B)
        const from = typeof t.from === 'string' && TAB_ID.test(t.from) && t.from !== t.id ? t.from : null;
        return { ...tab, ...(q ? { q } : {}), ...(f ? { f } : {}), ...(from ? { from } : {}) };
      });
    this.order();
    this.recent = (Array.isArray(s.recent) ? s.recent : []).filter((r: any) => r && typeof r.page === 'string' && this.known(r.page) && Number.isFinite(r.at))
      .slice(0, RECENT_MAX).map((r: any) => { const sym = this.symOf(r.page, typeof r.sym === 'string' ? r.sym : null), f = sym ? validFace(r.f) : null;
        return { page:r.page, sym, at:r.at, ...(f ? { f } : {}) } });
    const active = this.get(typeof s.active === 'string' ? s.active : null) || this.tabs[0];
    if (active) this.activate(active.id);
    return this.tabs.length > 0;
  }
}

/* ================================================ the search ================================================ */

/** one instrument of the search, the Terminal's shape (terminal/src/data/live.ts instruments): ticker, name, sector,
    market, and a bond's country */
export interface Instrument { ticker: string; name: string; sector: string; market: string; place?: string }
export interface PageInfo { key: string; name: string }
export type Hit = { kind: 'page'; page: string } | { kind: 'ticker'; page: string; inst: Instrument };

/** the Terminal's ticker list (ref/tickers) and fixed income list (ref/fixed_income) as instruments, with the Terminal's
    words for the sector and the market (live.ts sectorOf, typeWord, detail) */
export function instrumentsOf(tickers: Record<string, any>[], bonds: Record<string, any>[]): Instrument[] {
  const typeWord = (t: string) => t === 'stock' ? 'Equity' : t ? t[0].toUpperCase() + t.slice(1) : 'Equity';
  const detail = (i?: string | null) => i && i !== 'common' && i !== 'Undefined' ? String(i).toUpperCase() : '';
  const sectorOf = (t: any) => t.sector && t.sector !== 'Undefined' ? t.sector : detail(t.instrument) || t.sector || (t.type === 'index' ? 'Index' : 'Other');
  return [
    ...tickers.filter(t => typeof t?.ticker === 'string').map(t => ({ ticker:t.ticker, name:t.name || t.ticker, sector:sectorOf(t), market:`IDX · ${detail(t.instrument) || typeWord(t.type)}` })),
    ...bonds.filter(b => typeof b?.ticker === 'string').map(b => ({ ticker:b.ticker, name:b.name || b.ticker, sector:'Fixed income', market:'Fixed income', ...(b.country ? { place:String(b.country) } : {}) })),
  ];
}

/** What a new tab's search finds for `q`: a page whose name a word of 3 letters or more starts; tickers as the Terminal's
    search matches them (ticker, company, sector, market), the exact ticker first, then the tickers it starts, then the
    rest in the list's order. A ticker opens its Terminal (the user 2026-12-10: "tidak usah ada tulisan backtst..
    terminal saja"), so a word that names the Terminal page and a ticker shows the tickers. */
export function search(q: string, pages: PageInfo[], insts: Instrument[], tickerPage: string, limit = RESULTS_SHOWN): Hit[] {
  const n = q.trim().toLowerCase(); if (!n) return [];
  const words = n.split(/\s+/);
  const pageHit = (p: PageInfo) => words.some(w => w.length >= 3 && (p.key.toLowerCase().startsWith(w) || p.name.toLowerCase().split(/\s+/).some(x => x.startsWith(w))));
  const found = insts.filter(r => `${r.ticker} ${r.name} ${r.sector} ${r.market} ${r.place || ''}`.toLowerCase().includes(n));
  const rank = (r: Instrument) => r.ticker.toLowerCase() === n ? 0 : r.ticker.toLowerCase().startsWith(n) ? 1 : 2;
  const tickers: Hit[] = found.map((r, i) => [r, i] as const).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([inst]) => ({ kind:'ticker', page:tickerPage, inst }));
  const named: Hit[] = pages.filter(pageHit).filter(p => !(p.key === tickerPage && tickers.length)).map(p => ({ kind:'page', page:p.key }));
  return [...named, ...tickers].slice(0, limit);
}

/* ================================================ the view ================================================== */

export interface Words {
  strip: string; add: string; newTab: string; close: string; pinned: string;
  menuDuplicate: string; menuPin: string; menuUnpin: string; menuRefresh: string; menuClose: string;
  tabsCount: string; duplicated: string; full: string; refreshed: string; heading: string; placeholder: string; searchLabel: string;
  pagesHeading: string; recentHeading: string; recentNone: string; recentOpen: string; noResults: string; noTickers: string;
  ago: { now: string; min: string; hour: string; day: string };
  /** EXEC-REFINE-17DEC RF30: the strip's pin on the Terminal (the shell writes the one that applies) */
  pinTabs: string; unpinTabs: string;
  /** a Terminal tab's price (UD194): its hover lines; {price} {date} {abs} {pct} */
  quote: { close: string; change: string; remembered: string };
  /** a tab's page while it starts (ERRORS M648, UD192 A): {name} the ticker of a Terminal tab, else the page's name */
  loading: string;
}
export interface ShellLink {
  /** the rail's pages this account is offered, in its order, with their names and icons (SVG markup of the rail) */
  pages(): (PageInfo & { icon: string })[];
  words: Words;
  /** EXEC-REFINE-17DEC RF30: the SVG of the strip's pin, the shell's own pin (static/edge-app.js), so it has one home */
  pinIcon?: string;
  /** the frame of a page (the Terminal with its ticker) */
  frameSrc(page: string, sym: string | null): string;
  frameTitle(page: string): string;
  /** whether the page shows in a frame for this account (else the shell shows its own page under the strip) */
  framed(page: string): boolean;
  /** the page that carries a ticker (the Terminal) */
  tickerPage: string;
  /** the ticker a new Terminal tab opens on (ml.symbol), or null */
  defaultSymbol(): string | null;
  /** whether the ticker list may be read (terminal.view) */
  tickersAllowed(): boolean;
  /** which tickers the account holds, for the strip's own live prices (UD715); absent: every one */
  holds?(ticker: string): boolean;
  /** the shell's address and page for the active tab: a new history entry (push) or in place (replace) */
  route(page: string, sym: string | null, how: 'push' | 'replace'): void;
  /** the active tab or its ticker changed (the shell's Statistics button follows the active Terminal) */
  changed(): void;
  /** EXEC-REFINE-23DEC D11: the account's copy of the tabs was written in this browser (ACCOUNT_KEY): the shell sends it a
      moment later; `leaving`: the page is closing, what still waits is sent at once */
  saved?(leaving: boolean): void;
}

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]!));
const X_ICON = '<svg class="ws-x-ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
const PLUS_ICON = '<svg class="ws-x-ic ws-plus-ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>';
const SEARCH_ICON = '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2L17 17"/></svg>';
const fill = (s: string, n: number) => s.replace('{n}', String(n));
/* the remembered figures of a tab not opened since a reload (the user 2026-12-11: "dengan icon refresh kali ya") */
const STALE_ICON = '<svg class="ws-stale" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.46-3.54M13 3v3h-3"/></svg>';

/* ---- a Terminal tab's figures (UD194, shape C6: the price on the left, "▲ 2.55%" coloured by direction on the right) ---- */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** en-US digits with thousands commas; a price with cents (an index) keeps two decimals */
/* EXEC-CRYPTO-PAGES T2 (ERRORS M1130's rule for the tab): a price below 1 (a coin priced in cents or less) takes the decimals
   that write SMALL_DIGITS significant digits, at least two (0.37, 0.1302, 0.0000041); two decimals wrote it "0.00" */
const SMALL_DIGITS = 6;
/* UD714: `decimals`, the ones the instrument's source writes its price with (Face) */
export const priceText = (v: number, decimals?: number) => { const a = Math.abs(v);
  if (decimals !== undefined) return v.toLocaleString('en-US', { minimumFractionDigits:decimals, maximumFractionDigits:decimals });
  if (a > 0 && a < 1) return v.toLocaleString('en-US', { minimumFractionDigits:2, maximumFractionDigits:Math.min(20, SMALL_DIGITS - 1 - Math.floor(Math.log10(a))) });
  return v.toLocaleString('en-US', Number.isInteger(v) ? { maximumFractionDigits:0 } : { minimumFractionDigits:2, maximumFractionDigits:2 }) };
/** "Wed 10 Dec 2026" */
export const dayText = (d: string) => { const [y, m, x] = d.split('-').map(Number); return `${WD[new Date(Date.UTC(y, m - 1, x)).getUTCDay()]} ${x} ${MON[m - 1]} ${y}` };
/** the daily change of a quote: its direction, the arrow text of the tab ("▲ 2.55%"), and the signed words of the hover */
export function changeOf(q: Quote, decimals?: number) {
  const abs = q.c - q.pc, pct = abs / q.pc * 100, r = Math.round(pct * 100) / 100;
  const dir = r > 0 ? 'up' : r < 0 ? 'down' : 'flat';
  const sign = (v: number) => v > 0 ? '+' : v < 0 ? '\u2212' : '';
  return { dir, arrow:`${dir === 'up' ? '\u25B2' : dir === 'down' ? '\u25BC' : '\u2013'} ${Math.abs(r).toFixed(2)}%`,
    abs:`${sign(abs)}${priceText(Math.abs(abs), decimals)}`, pct:`${sign(r)}${Math.abs(r).toFixed(2)}%` };
}
/** the rule "a figure is never cut" (UD194): a tab too narrow for its figures hides the price first, then the change */
export function fitQuotes(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('.ws-two').forEach(row => {
    const parts = [...row.querySelectorAll<HTMLElement>('[data-hide]')].sort((a, b) => +a.dataset.hide! - +b.dataset.hide!);
    parts.forEach(p => { p.hidden = false });
    const fits = () => row.scrollWidth <= row.clientWidth + 0.5;
    for (const p of parts) { if (fits()) break; p.hidden = true }
    // a part whose place is needed no more comes back (the price under a long name takes no room of its own: ERRORS M1175)
    for (const p of parts) if (p.hidden) { p.hidden = false; if (!fits()) p.hidden = true }
  });
}
/** a Terminal tab's room follows its name (`--ws-st`; .ws-tab in static/index.html adds the widest change), never its figures: a coin's
    name is longer than a share's four letters, and a price that moves changes no tab's width (ERRORS M1175) */
export function roomForNames(root: ParentNode) {
  const rows = [...root.querySelectorAll<HTMLElement>('.ws-tab')].map(tab => [tab, tab.querySelector<HTMLElement>('.ws-st')?.offsetWidth ?? 0] as const);
  for (const [tab, w] of rows) if (w) tab.style.setProperty('--ws-st', `${w}px`);
}

export interface WorkspaceApi {
  /** shows the tabs (a page of the rail) or hides them (the Monitor, the admin page): the pages stay loaded */
  show(on: boolean): void;
  /** the shell's address names a page. `load` (a page load, an address typed or pasted): the tab showing it, else a
      new tab; `pop` (the browser's Back or Forward): the tab showing it, else the active tab shows it; `go` (a button
      of the shell's own pages): the active tab shows it */
  follow(page: string, sym: string | null, how: 'load' | 'pop' | 'go'): void;
  /** the rail: the page in the active tab, or in a new tab (Ctrl/Cmd+click) */
  rail(page: string, newTab: boolean): void;
  /** another page asked for a page (edge-nav): a new tab, or the tab already showing it, or the active tab when full */
  link(page: string, sym: string | null): void;
  activeFrame(): HTMLIFrameElement | null;
  activeTab(): Tab | null;
  /** the tab of a frame's window (a message's source), or null */
  tabOfWindow(w: MessageEventSource | null): Tab | null;
  /** the account's access changed (a plan raised or lowered, read again by Edge.refresh): every answer the tabs took
      from it is read again (which pages open in a frame, the pages offered, whether tickers are searched); a page now
      open loads in its tab, a page now closed leaves it (the shell shows its example or lock page under the strip) */
  sync(): void;
  /** EXEC-REFINE-23DEC D11: the account's copy written now, of this window's tabs (the shell, before a sign-out) */
  keep(): void;
  /** removes the tabs' pages (a sign-out, another user): nothing of an account stays loaded; `forget` also removes the
      saved tabs (a sign-out: the registry has cleared them already, and nothing may write them again) */
  destroy(forget?: boolean): void;
}

/* EXEC UD601 step 3 (the user 2026-12-24, the go "Bangun semuanya"; it changes UD199's choice of 2026-12-11, hints only): the
   page a reload opens on starts to load before the session read has answered. Its frame stands in the tabs' own place from
   the start (an iframe moved in the document loads again), marked and invisible, and its page does nothing (shared/
   opening-ask.ts whenLetGo) until the tabs, once mounted for the confirmed account, show that very tab: then the frame is
   taken as the tab's (syncFrames) and let go. Everything else drops it: no session, another account, a plan without the
   page, other tabs, the shell's own page (dropEarly). */
interface EarlyFrame { host: HTMLElement; frame: HTMLIFrameElement; tab: string; src: string }
let early: EarlyFrame | null = null;
/** the tabs' place on the page: the strip and the stage the pages' frames stand in */
function hostOf(doc: Document): HTMLElement {
  const host = doc.createElement('div');
  host.className = 'app edge-ws'; host.setAttribute('data-ws', 'off');
  host.innerHTML = '<div class="ws-strip"></div><div class="ws-stage"></div>';
  doc.body.appendChild(host);
  return host;
}
/** the tab a page load at an address of `page` (with ticker `sym`, or none) will show, from the tabs this browser holds: as
    WorkspaceApi.follow finds it; null when the load would open another one */
export function tabAtLoad(saved: string | null, page: string, sym: string | null): { id: string; sym: string | null } | null {
  try {
    const m = new Workspace(() => true, p => p === page);
    if (!saved || !m.restore(JSON.parse(saved))) return null;
    const t = m.find(page, sym);
    return t && !t.from ? { id:t.id, sym:t.sym } : null;      // a copy still takes its source's settings: started as before
  } catch { return null }
}
/** starts the frame of tab `tab` at `src`, held; nothing when one is there already */
export function openEarly(tab: string, src: string, doc: Document = document) {
  if (early || doc.querySelector('.edge-ws')) return;
  const host = hostOf(doc), frame = doc.createElement('iframe'), url = new URL(src, location.href).href;
  frame.className = 'terminal-frame ws-frame'; frame.setAttribute(HELD, ''); frame.setAttribute('inert', ''); frame.setAttribute('aria-hidden', 'true');
  frame.src = url;
  host.querySelector('.ws-stage')!.appendChild(frame);
  early = { host, frame, tab, src:url };
}
/** the early frame is not the page to show: its document goes, and its place when the tabs did not take it */
export function dropEarly() {
  if (!early) return;
  early.frame.remove();
  if (early.host.getAttribute('data-ws') === 'off' && !early.host.querySelector('.ws-tabs')) early.host.remove();
  early = null;
}

/** mounts the tabs on the page (once per signed-in session), restored from this browser */
export function mount(link: ShellLink, doc: Document = document): WorkspaceApi {
  const W = link.words;
  const pageInfo = (key: string) => link.pages().find(p => p.key === key);
  const model = new Workspace(page => !!pageInfo(page), page => page === link.tickerPage);
  const frames = new Map<string, HTMLIFrameElement>();
  const frameUrl = new Map<string, string>();        // the src a frame was created with (a new one replaces a changed one)
  let shown = false, destroyed = false;

  const host = early?.host ?? hostOf(doc);
  /* EXEC-REFINE-17DEC RF30 (UD486): the strip's pin at its right end, shown on the Terminal only (static/index.html
     html[data-room-tabs]); the shell's `room` (static/edge-app.js) handles its click and writes its state and words */
  host.querySelector('.ws-strip')!.innerHTML = `<div class="ws-tabs" role="tablist" aria-label="${esc(W.strip)}"></div>
    <button type="button" class="ws-add" aria-label="${esc(W.add)}" title="${esc(W.add)}">${PLUS_ICON}</button>
    <button type="button" class="ws-room-pin" data-room-pin="tabs" aria-pressed="false" aria-label="${esc(W.pinTabs)}" title="${esc(W.pinTabs)}">${link.pinIcon || ''}</button>`;
  const strip = host.querySelector('.ws-tabs') as HTMLElement, stage = host.querySelector('.ws-stage') as HTMLElement;
  /* ERRORS M648, UD192 option A (the user 2026-12-11: "A ya"): a tab's page shows a loading ring from the moment its frame
     starts until the page has painted, on a first open, after a reload of the browser, a Refresh or a reload of the page
     itself (a Terminal's choice of ticker). The ring is the Terminal's own (spin.css: size, place, one turn in 0.15 s), so
     the Terminal's ring takes over without a jump. Every framed page, none named: the ring follows the frame's load. */
  const loadBox = doc.createElement('div');
  loadBox.className = 'ws-load'; loadBox.setAttribute('role', 'status'); loadBox.hidden = true;
  stage.appendChild(loadBox);
  const starting = new Set<string>();
  const addBtn = host.querySelector('.ws-add') as HTMLButtonElement;

  /* ---------------- storage (decision 6: this browser's value, and the account's copy) ---------------- */
  /* D11: a browser that holds no tabs of its own (after a sign-out, another browser, a sign-in: static/edge-client.js) starts
     on the account's: the tabs this account opens, each with its own chart settings, and the saved layout the Terminal had open
     (UD538 A), written back before any page loads */
  function fromAccount(): object | null {
    const a = readAccount(localStorage.getItem(ACCOUNT_KEY));
    if (!a) return null;
    const tabs = a.tabs.filter(t => t.page === NEW || (typeof t.page === 'string' && !!pageInfo(t.page) && link.framed(t.page)));
    for (const [settingKey, value] of settingsBack(a, tabs.map(t => String(t.id)), localStorage.getItem(GRID_KEY), Date.now())) localStorage.setItem(settingKey, value);
    for (const [settingKey, value] of layoutBack(a)) value === null ? localStorage.removeItem(settingKey) : localStorage.setItem(settingKey, value);
    return { v:1, tabs, active:a.active, recent:[] };
  }
  try { const own = localStorage.getItem(WS_KEY); model.restore(own ? JSON.parse(own) : fromAccount()) } catch { /* storage off or unreadable: a fresh workspace */ }
  /* UD444 C (shared/workspace-open.ts): this window's open tabs under `open`, beside the other windows' lists. The tabs a
     reload restores stay those of the window that changed its tabs last (persist); a list written again (beat) keeps the
     rest of the value as it is, and never makes a value that is not there (a sign-out in another window removed it). */
  const win = 'w' + randomTabId().slice(1);
  const readWs = (): Record<string, any> | null => { try { const o = JSON.parse(localStorage.getItem(WS_KEY) || 'null'); return o && typeof o === 'object' && !Array.isArray(o) && o.v === 1 ? o : null } catch { return null } };
  const writeWs = (o: object) => { try { localStorage.setItem(WS_KEY, JSON.stringify(o)) } catch { /* storage off: this page only */ } };
  const openIds = () => model.tabs.map(t => t.id);
  const persist = () => { writeWs({ ...model.save(), open:withOpen(readWs()?.open, win, openIds(), Date.now()) }); accountSoon() };
  const beat = () => { if (destroyed) return; const was = readWs(); if (was) writeWs({ ...was, open:withOpen(was.open, win, openIds(), Date.now()) }) };
  /* D11: the account's copy of this window's tabs. Written ACCOUNT_WAIT after the last change of the tabs or of a tab's own
     chart settings (the Terminal writes those: a storage event of its frame), when it differs from what this window last
     held; the state a window starts on is no change (a browser opened again does not replace what another saved since), but
     for tabs with a page in them on an account that keeps none yet */
  const accountNow = () => { const s = model.save();
    return accountText(s.tabs, s.active, shown, settingsOf(openIds(), new Set(s.tabs.filter(t => t.page === link.tickerPage).map(t => t.id)), Object.keys(localStorage), settingKey => localStorage.getItem(settingKey)), Date.now(), layoutOpen(settingKey => localStorage.getItem(settingKey))) };
  let accountTimer: ReturnType<typeof setTimeout> | 0 = 0, accountSig: string | null = null;
  const keepOnAccount = (always = false) => {
    if (accountTimer) clearTimeout(accountTimer);
    accountTimer = 0;
    if (destroyed) return;
    try {
      const text = accountNow(), sig = signature(text);
      if (!always && sig === accountSig) return;
      accountSig = sig; localStorage.setItem(ACCOUNT_KEY, text); link.saved?.(false);
    } catch { /* storage off or full: the account keeps the copy it has */ }
  };
  const accountSoon = () => { if (accountTimer) clearTimeout(accountTimer); accountTimer = setTimeout(keepOnAccount, ACCOUNT_WAIT) };
  const onSetting = (e: StorageEvent) => { if (isTabSetting(e.key) && e.newValue !== null) accountSoon() };
  addEventListener('storage', onSetting);
  /** the window closes: a change still waiting for the account goes out now */
  const onHide = () => { if (accountTimer) keepOnAccount(); link.saved?.(true) };
  addEventListener('pagehide', onHide);
  /** the window closes or takes its tabs down: its list goes (another window's tabs are not this window's to keep) */
  const leave = () => { const was = readWs(); if (was) writeWs({ ...was, open:withOpen(was.open, win, null, Date.now()) }) };
  const beatTimer = setInterval(beat, OPEN_BEAT);
  const onShow = (e: PageTransitionEvent) => { if (e.persisted) beat() };        // back from the browser's back-forward cache
  const onVisible = () => { if (doc.visibilityState === 'visible') beat() };    // shown again, or awake after a sleep
  addEventListener('pagehide', leave); addEventListener('pageshow', onShow);
  doc.addEventListener('visibilitychange', onVisible); doc.addEventListener('resume', beat);
  beat();

  /* ---------------- the strip ---------------- */
  const iconOf = (page: string) => page === NEW ? PLUS_ICON : pageInfo(page)?.icon || '';
  /* a Terminal tab with a ticker shows the issuer's logo in place of the page icon (the user 2026-12-11: "boleh tambahkan
     logo BBCA khusus untuk terminal saja"); every other tab keeps its page icon. The versions are the logo list this
     browser already holds (read again only by a typed search, below): an icon never reads the list, whose read counts
     against the quota; the image route counts against none. A ticker without a logo, or whose image fails, keeps the
     Terminal icon, and its image is not asked again in this page. */
  let logoVersions: Record<string, string> = cachedIssuerLogos();
  const noLogo = new Set<string>();
  const iconHtml = (t: Tab) => {
    const src = t.page !== link.tickerPage || !t.sym ? null : t.f?.logo && !noLogo.has(t.sym) ? issuerLogoSrc(t.sym, t.f.logo) : issuerLogoIcon(t.sym, logoVersions, noLogo);
    return src ? `<img class="ws-tab-logo" src="${esc(src)}" alt="" data-t="${esc(t.sym!)}" decoding="async">` : iconOf(t.page);
  };
  /** what a person reads for the instrument of a tab or an entry */
  const symText = (t: { sym: string | null; f?: Face }) => t.f?.label ?? codeText(t.sym!);
  const nameOf = (t: { page: string; sym: string | null; f?: Face }) => t.page === NEW ? W.newTab : t.sym ? `${symText(t)} · ${pageInfo(t.page)?.name || t.page}` : pageInfo(t.page)?.name || t.page;
  /* the tabs whose Terminal sent its figures since this page loaded; the others show the remembered ones in grey */
  const fresh = new Set<string>();
  const stale = (t: Tab) => !!t.q && !fresh.has(t.id);
  /* a Terminal tab with a ticker (UD194; UI-ENHANCE-BATCH item 11, the user 2026-12-12 "Option A"): the ticker above its
     price on the left, the change in its own column on the right, in the middle of the tab's height; before the Terminal
     has sent figures for the ticker, the second line names the page */
  const quotePx = (t: Tab) => { const text = priceText(t.q!.c, t.f?.decimals); return `<span class="ws-px" data-hide="1" aria-label="${esc(text)}">${priceCells(text)}</span>` };
  const quoteCh = (t: Tab) => { const c = changeOf(t.q!, t.f?.decimals); return `<span class="ws-ch ${c.dir}" data-hide="2">${esc(c.arrow)}</span>` };
  const labelOf = (t: Tab) => t.pinned ? (t.sym ? `<span class="ws-t"><b>${esc(symText(t))}</b></span>` : '')
    : t.page === link.tickerPage && t.sym ? `<span class="ws-t ws-two"><span class="ws-st"><b>${esc(symText(t))}</b>${t.q ? quotePx(t) : `<span class="ws-pg">${esc(pageInfo(t.page)?.name || t.page)}</span>`}</span>${t.q ? quoteCh(t) : ''}</span>${stale(t) ? STALE_ICON : ''}`
    : `<span class="ws-t">${t.page === NEW ? esc(W.newTab) : t.sym ? `<b>${esc(symText(t))}</b><span class="ws-pg"> · ${esc(pageInfo(t.page)?.name || t.page)}</span>` : esc(pageInfo(t.page)?.name || t.page)}</span>`;
  /** the tab's hover: its name, and a Terminal tab's figures with their dates */
  const titleOf = (t: Tab) => {
    let s = nameOf(t) + (t.pinned ? ` (${W.pinned})` : '');
    if (t.q && t.page === link.tickerPage) { const dp = t.f?.decimals, c = changeOf(t.q, dp);
      s += '\n' + W.quote.close.replace('{price}', priceText(t.q.c, dp)).replace('{date}', dayText(t.q.d))
        + '\n' + W.quote.change.replace('{abs}', c.abs).replace('{pct}', c.pct).replace('{price}', priceText(t.q.pc, dp)).replace('{date}', dayText(t.q.pd))
        + (stale(t) ? '\n' + W.quote.remembered : '') }
    return s;
  };
  function drawStrip() {
    let html = '';
    model.tabs.forEach((t, i) => {
      if (i && model.tabs[i - 1].pinned && !t.pinned) html += '<span class="ws-pin-sep" aria-hidden="true"></span>';
      const on = t.id === model.active, sel = model.sel.has(t.id) && !on;
      html += `<div class="ws-tab${on ? ' on' : ''}${sel ? ' sel' : ''}${t.pinned ? ' pin' : ''}${stale(t) && !t.pinned ? ' dim' : ''}" role="tab" tabindex="${on ? 0 : -1}" aria-selected="${on}" draggable="true"
        data-id="${t.id}" title="${esc(titleOf(t))}"><span class="ws-ic" aria-hidden="true">${iconHtml(t)}</span>${labelOf(t)}
        <button type="button" class="ws-x" data-x="${t.id}" aria-label="${esc(fill(W.close, 1).replace('{name}', nameOf(t)))}" tabindex="-1">${X_ICON}</button></div>`;
    });
    strip.innerHTML = html;
    addBtn.setAttribute('aria-disabled', String(model.full));
    addBtn.title = model.full ? fill(W.full, MAX_TABS) : W.add;
    roomForNames(strip); fitQuotes(strip);
    strip.querySelector('.ws-tab.on')?.scrollIntoView({ block:'nearest', inline:'nearest' });
    followPrices();
  }
  /* ---- UD715 (the user 2026-12-26: "harga di tab ... ini pasti tentu akan kita buat sama"; UD720 "Nomor 8"): the prices of the tabs move
     with the live price. Only the price and the change of the tabs that hold the ticker are drawn again, never the strip; the browser's
     copy of the tabs takes the figures at most once in PRICE_KEEP_MS (a price is no change of the tabs) ---- */
  const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  let keepT: ReturnType<typeof setTimeout> | 0 = 0;
  const keepPrices = () => { keepT ||= setTimeout(() => { keepT = 0; if (!destroyed) keepFigures() }, PRICE_KEEP_MS) };
  /* the figures alone, of the tabs the copy holds: which tabs it holds is the window's that changed its tabs last (persist) */
  const keepFigures = () => { const was = readWs(); if (was && Array.isArray(was.tabs)) writeWs({ ...was, tabs:was.tabs.map((x: any) => { const t = model.get(x?.id); return t?.q && t.sym === x.sym ? { ...x, q:t.q } : x }) }) };
  /** `give` a tab's new figures from the ones it shows (null: they stay), for every tab of `sym` */
  function priceOf(sym: string, give: (q: Quote | undefined) => Quote | null) {
    let whole = false;
    for (const t of model.tabs) {
      if (t.sym !== sym || t.page !== link.tickerPage) continue;
      const was = t.q, q = give(was); if (!q) continue;
      if (!model.quote(t.id, sym, q)) continue;
      keepPrices();
      if (!was || stale(t)) { fresh.add(t.id); whole = true } else if (!whole) paintQuote(t, was);
    }
    if (whole) drawStrip();                                    // a tab's first figures, or remembered ones that are live now
  }
  function paintQuote(t: Tab, was: Quote) {
    const el = strip.querySelector<HTMLElement>(`.ws-tab[data-id="${t.id}"]`), px = el?.querySelector<HTMLElement>('.ws-px'), ch = el?.querySelector<HTMLElement>('.ws-ch');
    if (!el) return;
    if (!el.matches(':hover')) el.title = titleOf(t);          // a hint that is open stays as it is; it is written anew when the pointer comes (below)
    if (!px || !ch) return;                                    // a pinned tab shows its ticker alone
    const to = priceText(t.q!.c, t.f?.decimals), wide = to.length !== px.textContent!.length, c = changeOf(t.q!, t.f?.decimals),
      still = !seen() || !!calm?.matches || doc.documentElement.dataset.roomTabs === 'hidden';      // nobody sees it move: EDGE put away, the strip slid out for the chart
    rollPrice(px, to, t.q!.c >= was.c, still || px.hidden);
    if (ch.textContent !== c.arrow) {
      const longer = ch.textContent!.length !== c.arrow.length;
      ch.className = `ws-ch ${c.dir}`; ch.textContent = c.arrow;
      if (!still && !ch.hidden && !ch.getAnimations?.().length) ch.animate?.(   // one at a time: prices in quick succession never leave it pale
        [{ opacity:.35 }, { opacity:1 }], { duration:220, easing:'cubic-bezier(.4,0,.2,1)' });
      if (longer || wide) fitQuotes(strip);
    } else if (wide) fitQuotes(strip);
  }
  /* the tabs behind the one shown: one stream of the strip's own (strip-live.ts); the ticker of the Terminal that is shown takes its
     price from that Terminal alone, once it has said one, so the tab and the chart are one price */
  const saysOwn = new Set<string>();
  const ownPrice = (sym: string) => { const cur = model.current; return !!cur && cur.sym === sym && saysOwn.has(cur.id) };
  const stripLive = new StripLive((sym, bars) => { if (!destroyed && !ownPrice(sym)) priceOf(sym, q => q ? quoteOnBars(q, bars) : null) });
  let rested: ReturnType<typeof setTimeout> | undefined, resting = false;
  function followPrices() {
    const priced = model.tabs.filter(t => t.page === link.tickerPage && t.sym && t.q && (link.holds?.(t.sym) ?? true));
    // set by the tickers, not by which tab is shown, so a change of tab opens no stream again
    stripLive.want(!destroyed && shown && !resting && priced.some(t => t.id !== model.active) ? priced.map(t => t.sym!) : []);
    // a tab that has just gone behind (or is priced for the first time) takes what the stream holds of it now
    for (const sym of new Set(priced.map(t => t.sym!))) if (!ownPrice(sym)) { const bars = stripLive.held(sym); if (bars.length) priceOf(sym, q => q ? quoteOnBars(q, bars) : null) }
  }
  const offSeen = onSeen(on => {
    clearTimeout(rested);
    if (on) { if (resting) { resting = false; followPrices() } } else rested = setTimeout(() => { resting = true; followPrices() }, UNSEEN_REST_MS);
  });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => fitQuotes(strip)).observe(strip);
  /* ERRORS M1109 (A1-F2): the Terminal hides the left menu, so a click on its tab, or on another from it, changed the width of every
     kept page, and each hidden one laid its table out again before the click showed (0.5 s on a slow laptop). A page keeps the width
     it was last shown at while it is hidden; shown again it takes the room there is. */
  const wide = new WeakMap<HTMLElement, number>();
  const widths = typeof ResizeObserver === 'function' ? new ResizeObserver(es => { for (const e of es) { const f = e.target as HTMLElement; if (f.classList.contains('on') && e.contentRect.width > 0) wide.set(f, e.contentRect.width) } }) : null;
  const holdWidth = (f: HTMLElement, on: boolean) => { const w = on ? '' : wide.has(f) ? `${wide.get(f)}px` : ''; if (f.style.width !== w) f.style.width = w };

  /* ---------------- the pages: one frame per loaded tab; a new tab's page ---------------- */
  let ntp: HTMLElement | null = null;
  /* the frame's address in full: the shell's render sets again the src of every frame whose src attribute starts with
     '/' (edge-app.js refresh, the preview's static copies), and setting it reloads the page */
  const srcOf = (t: Tab) => new URL(link.frameSrc(t.page, t.sym), location.href).href;
  /* One frame per loaded tab (decision 4): the active tab's page loads when it is shown; a tab used earlier keeps its
     page while it is among the KEPT_LOADED used last (every tab since UD202), and rests otherwise (its frame removed,
     loaded again when opened).
     A restored workspace loads only its active tab, so a page load costs what it costs today. */
  function syncFrames() {
    const keep = model.loaded();
    for (const [id, f] of frames) {
      const t = model.get(id);
      if (!t || !keep.has(id) || !link.framed(t.page) || (frameUrl.get(id) !== srcOf(t) && !(t.page === link.tickerPage && showsTab(f, t)))) {
        f.remove(); frames.delete(id); frameUrl.delete(id); starting.delete(id);
      }
    }
    const cur = model.current;
    if (shown && cur && cur.page !== NEW && link.framed(cur.page) && !frames.has(cur.id)) {
      const src = srcOf(cur), started = early && early.tab === cur.id && early.src === src ? early.frame : null;
      if (started) early = null;                             // UD601 step 3: its page is loading already
      const f = started ?? doc.createElement('iframe');
      /* UD647 (shared/opening-ask.ts): what this page asked at its last opening leaves with its frame, and the frame's document
         is asked without its own hints of the same reads. The Terminal's opening travels its own way (UD601: per tab, at a load) */
      const kept = !started && cur.page !== link.tickerPage ? keptHere(src) : [];
      f.className = 'terminal-frame ws-frame'; if (!started) f.src = kept.length ? withAhead(src) : src; f.title = link.frameTitle(cur.page);
      f.dataset.tab = cur.id;
      /* UD439 B: a copy's first page is told its source; once that page has loaded (it took the source's settings while it
         started, before its load event) the copy is its own tab, and the source is forgotten */
      if (cur.from) f.dataset.from = cur.from;
      /* UD446 B: the other copies of this page still waiting for their source's settings are offered to the page as it
         starts, before it reads or changes anything (`data-copies`); the page removes the offer once it took them. An offer
         stands for this start only. */
      const offered = model.waiting(cur.page).filter(t => t.id !== cur.id);
      if (offered.length) f.dataset.copies = copyText(offered.map(t => [t.id, t.from!]));
      const id = cur.id; starting.add(id);
      const loaded = () => { watchFrame(f, id); painted(f, id);
        if (!pageLoaded(f)) return;
        let changed = model.started(id);
        if (offered.length) { const took = !f.hasAttribute('data-copies'); f.removeAttribute('data-copies');
          if (took) for (const t of offered) changed = model.started(t.id) || changed;
          offered.length = 0 }
        if (giveCopies()) changed = true;                    // copies made while this page started
        if (changed) persist() };
      f.addEventListener('load', loaded);
      if (!started) stage.appendChild(f);
      whenDrawn(f, () => ringOff(f, id));                    // ERRORS M1146: the ring goes in the frame that first shows the page
      if (kept.length) setTimeout(() => askReads(kept), 0);   // a moment after the frame's document: where requests queue, it is not the one that waits
      widths?.observe(f);
      frames.set(cur.id, f); frameUrl.set(cur.id, src);
      if (started) { letGo(f); if (settled(f)) loaded() }     // its load event may have come before the tabs did
    }
    if (shown) dropEarly();                                  // another tab, or the shell's own page, shows
    for (const [id, f] of frames) {
      const on = shown && id === model.active;
      holdWidth(f, on); f.classList.toggle('on', on);
      if (on) { f.removeAttribute('inert'); f.removeAttribute('aria-hidden') } else { f.setAttribute('inert', ''); f.setAttribute('aria-hidden', 'true') }
    }
    host.classList.toggle('ws-under', !!cur && cur.page !== NEW && !link.framed(cur.page));   // the shell's own page shows
    drawLoad();
    // a new tab's page is drawn only while the tabs show (not under the Monitor or the admin page)
    if (cur?.page !== NEW) { ntp?.remove(); ntp = null } else if (shown) drawNew();
  }
  /** the ring over the active tab's page while that page starts */
  function drawLoad() {
    const cur = model.current, on = shown && !!cur && starting.has(cur.id) && frames.has(cur.id);
    loadBox.hidden = !on;
    if (!on) return;
    const text = W.loading.replace('{name}', cur!.page === link.tickerPage && cur!.sym ? symText(cur!) : pageInfo(cur!.page)?.name || cur!.page);
    if (loadBox.dataset.text !== text) { loadBox.dataset.text = text; loadBox.innerHTML = `<span class="ws-load-in"><span class="ws-spin" aria-hidden="true"></span>${esc(text)}</span>` }
  }
  /** ERRORS M1146: `fn` once, when the frame's own page first draws something by its script, or at the latest when its script
      has run (DOMContentLoaded): not at its load event, which waits for every picture in the page, nor two painted frames
      after it. The page and the shell are drawn by one thread in one frame, so a ring taken away here is gone in the very
      frame that first shows what the page drew. With the answers there before the page's script runs (UD647) that frame is a
      whole page, 0.2 s of drawing on Corporate Actions, and each one the ring waited for more was drawn under it.
      "By its script": a node added once the page's script stands in its body (the built pages end with it, and it runs while the
      document is still being parsed) or the document is parsed (a page whose script runs after that); what the parser added
      before is the page's empty frame. Asked each frame until the frame holds its page; given up when the frame is gone or
      after ten seconds (the load event still takes the ring away). */
  function whenDrawn(f: HTMLIFrameElement, fn: () => void) {
    const until = Date.now() + 10_000;
    const look = () => {
      if (!f.isConnected || Date.now() > until) return;
      try {
        const d = f.contentDocument, w = f.contentWindow as (Window & typeof globalThis) | null;
        if (!d || !w) return;                                  // another origin: its load event is all the shell sees
        if (pageLoaded(f)) {
          const nav = w.performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
          if (d.readyState === 'complete' || (nav?.domContentLoadedEventStart ?? 0) > 0) { fn(); return }
          const script = () => d.readyState !== 'loading' || !!d.querySelector('body > script[src]');
          let own = script(), over = false;
          const go = () => { if (over) return; over = true; drew.disconnect(); fn() };
          const drew = new w.MutationObserver(() => { if (own) go(); else own = script() });
          drew.observe(d, { childList:true, subtree:true });
          d.addEventListener('readystatechange', () => { if (!own) { drew.takeRecords(); own = true } }, { once:true });
          w.addEventListener('DOMContentLoaded', go, { once:true });
          return;
        }
      } catch { return }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }
  /** the ring over this frame's page goes */
  function ringOff(f: HTMLIFrameElement, id: string) { if (frames.get(id) === f && starting.delete(id)) drawLoad() }
  /** the page loaded: the ring goes once the frame has painted (two of its frames later), if whenDrawn has not taken it away */
  function painted(f: HTMLIFrameElement, id: string) {
    const w = f.contentWindow, done = () => ringOff(f, id);
    try { w!.requestAnimationFrame(() => w!.requestAnimationFrame(done)) } catch { done() }
  }
  /** the page's load event has passed */
  const settled = (f: HTMLIFrameElement) => { try { return pageLoaded(f) && f.contentDocument!.readyState === 'complete' } catch { return false } };
  /** the frame holds its page (not the blank document a frame starts with) */
  const pageLoaded = (f: HTMLIFrameElement) => { try { return f.contentWindow!.location.href !== 'about:blank' } catch { return true } };
  /* UD446 B (the user 2026-12-18, "B, karena itulah arti duplikat yang biasa"): a copy takes its source's settings as they
     are at the moment of Duplicate, the copies that do not open at once too. A loaded page of the copies' kind (the
     sources' own first, else another tab's) is handed the waiting copies on its window (COPY_EVENT, at once); a page that
     keeps settings per tab copies them from the browser's storage and cancels the event, and the copies are their own
     tabs from then on. Nothing here names a page: a page that keeps nothing per tab ignores the event and its copies wait
     (for the next page of their kind that starts, or their own first page). True when copies were taken. */
  function giveCopies() {
    let took = false;
    for (const page of new Set(model.waiting().map(t => t.page))) {
      const copies = model.waiting(page);
      for (const host of model.hostsFor(page, [...frames].filter(([, f]) => pageLoaded(f)).map(([fid]) => fid))) {
        let done = false;
        try { const w = frames.get(host)!.contentWindow as any;
          done = !w.dispatchEvent(new w.CustomEvent(COPY_EVENT, { cancelable:true, detail:copyText(copies.map(t => [t.id, t.from!])) })) }
        catch { /* the page is leaving: the next one */ }
        if (!done) continue;
        for (const t of copies) model.started(t.id);
        took = true; break;
      }
    }
    return took;
  }
  /* a Terminal that moved to another ticker in place keeps its frame: the frame shows the tab's page and its address
     already names the tab's ticker (ERRORS M647: a frame of another page, whose address names no ticker, is no match) */
  const showsTab = (f: HTMLIFrameElement, t: Tab) => { try {
    const now = new URL(f.contentWindow!.location.href), want = new URL(srcOf(t));
    return now.pathname === want.pathname && now.searchParams.get('s') === want.searchParams.get('s');
  } catch { return false } };

  function render(how: 'push' | 'replace' | null = 'replace') {
    if (destroyed) return;
    persist(); drawStrip(); syncFrames();
    const cur = model.current;
    if (how && cur && cur.page !== NEW) link.route(cur.page, cur.sym, how);
    link.changed();
  }

  /* ---------------- a new tab: search (the Terminal's search rows), the pages, Recently opened ---------------- */
  let insts: Instrument[] | null = null, instsP: Promise<void> | null = null, logos: Record<string, string> = {};
  const getJson = async (path: string) => { const r = await fetch(path, { credentials:'same-origin', headers:{ Accept:'application/json' } }); if (!r.ok) throw new Error(String(r.status)); return r.json() };
  const refRows = async (name: string) => referenceRows(await referenceJson(await readReferenceBytes(await getJson(`/api/terminal/v1/reference/${name}`) as RefAnswer)));
  function loadInstruments() {
    if (instsP || !link.tickersAllowed()) return instsP;
    instsP = (async () => {
      const [t, b] = await Promise.all([refRows('tickers'), refRows('fixed_income').catch(() => [])]);
      insts = instrumentsOf(t, b);
      logos = await readIssuerLogos(() => getJson('/api/terminal/v1/reference/logos')).catch(() => ({}));
      if (Object.keys(logos).length) { logoVersions = logos; drawStrip(); drawRecent() }
    })().catch(() => { insts = []; instsP = null });
    return instsP;
  }
  const ago = (at: number) => { const m = Math.round((Date.now() - at) / 60000);
    return m < 1 ? W.ago.now : m < 60 ? fill(W.ago.min, m) : m < 1440 ? fill(W.ago.hour, Math.round(m / 60)) : fill(W.ago.day, Math.round(m / 1440)) };
  /* the Terminal's search avatar (terminal/src/app/search.ts, context.ts logoHtml): the issuer's logo once the list is
     read, its two letters when it has none or its image fails */
  const avatar = (t: string) => !Object.keys(logos).length ? `<span class="ws-av">${esc(t.slice(0, 2))}</span>`
    : `<span class="ws-av has-logo">${logos[t] ? `<img class="ws-logo" src="${esc(issuerLogoSrc(t, logos[t]))}" alt="" data-t="${esc(t)}" loading="lazy" decoding="async">` : `<span class="ws-mono">${esc(t.slice(0, 2))}</span>`}</span>`;
  const hitHtml = (h: Hit, i: number, at: number) => {
    const a = i === at ? ' is-active' : '';
    if (h.kind === 'page') return `<button type="button" class="ws-row ws-row-page${a}" role="option" aria-selected="${i === at}" data-i="${i}"><span class="ws-av ws-av-page">${iconOf(h.page)}</span><span class="ws-meta"><span class="ws-ticker">${esc(pageInfo(h.page)?.name || h.page)}</span></span><span class="ws-right"></span></button>`;
    const r = h.inst;
    return `<button type="button" class="ws-row${a}" role="option" aria-selected="${i === at}" data-i="${i}">${avatar(r.ticker)}<span class="ws-meta"><span class="ws-ticker">${esc(r.ticker)}</span><span class="ws-company">${esc(r.name)}</span></span><span class="ws-right"><span class="ws-sector">${esc(r.place || r.sector)}</span><span class="ws-market">${esc(r.market)}</span></span></button>`;
  };
  function drawNew() {
    const tab = model.current!;
    if (ntp?.dataset.tab === tab.id) { drawRecent(); return }
    ntp?.remove();
    ntp = doc.createElement('div'); ntp.className = 'ws-ntp'; ntp.dataset.tab = tab.id;
    ntp.innerHTML = `<div class="ws-ntp-in"><h2>${esc(W.heading)}</h2>
      <div class="ws-q">${SEARCH_ICON}<input type="text" placeholder="${esc(W.placeholder)}" aria-label="${esc(W.searchLabel)}" role="combobox" aria-expanded="false" aria-controls="ws-res-${tab.id}" autocomplete="off" spellcheck="false"></div>
      <div class="ws-res" id="ws-res-${tab.id}" role="listbox" hidden></div>
      <div class="ws-pages" role="group" aria-label="${esc(W.pagesHeading)}">${link.pages().map(p => `<button type="button" class="ws-pgc" data-pick="${esc(p.key)}"><span class="ws-pgc-ic">${p.icon}</span>${esc(p.name)}</button>`).join('')}</div>
      <div class="ws-sec ws-recent"></div></div>`;
    stage.appendChild(ntp);
    const input = ntp.querySelector('input') as HTMLInputElement, box = ntp.querySelector('.ws-res') as HTMLElement;
    let hits: Hit[] = [], at = 0;
    const draw = () => {
      const q = input.value.trim();
      box.hidden = !q; input.setAttribute('aria-expanded', String(!!q));
      if (!q) { box.innerHTML = ''; return }
      hits = search(q, link.pages(), insts || [], link.tickerPage);
      at = Math.min(at, Math.max(hits.length - 1, 0));
      box.innerHTML = hits.length ? hits.map((h, i) => hitHtml(h, i, at)).join('')
        : `<p class="ws-empty">${esc(insts === null && link.tickersAllowed() ? '…' : !link.tickersAllowed() ? W.noTickers : W.noResults)}</p>`;
      box.querySelector('.is-active')?.scrollIntoView({ block:'nearest' });
    };
    const take = (h: Hit | undefined) => { if (!h) return; choose(tab.id, h.page, h.kind === 'ticker' ? h.inst.ticker : null) };
    input.addEventListener('input', () => { at = 0; draw(); loadInstruments()?.then(() => { if (input.isConnected) draw() }) });
    input.addEventListener('keydown', e => {
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; draw() }
      else if (e.key === 'Enter' && hits[at]) { e.preventDefault(); take(hits[at]) }
      else if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; draw() }
    });
    box.addEventListener('error', e => { const img = e.target as HTMLElement;
      if (img instanceof HTMLImageElement && img.classList.contains('ws-logo')) img.replaceWith(Object.assign(doc.createElement('span'), { className:'ws-mono', textContent:(img.dataset.t || '').slice(0, 2) })) }, true);
    /* a Recently opened logo that fails: the Terminal's icon in its place, and the image is not asked again on this page */
    const recentBox = ntp.querySelector('.ws-recent')!;
    recentBox.addEventListener('error', e => { const img = e.target as HTMLElement;
      if (!(img instanceof HTMLImageElement) || !img.classList.contains('ws-rc-logo')) return;
      noLogo.add(img.dataset.t || ''); img.outerHTML = iconOf(link.tickerPage); recentDrawn.set(recentBox, recentHtml()) }, true);
    box.addEventListener('mousemove', e => { const b = (e.target as HTMLElement).closest('[data-i]') as HTMLElement | null; if (b && +b.dataset.i! !== at) { at = +b.dataset.i!; draw() } });
    box.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('[data-i]') as HTMLElement | null; if (b) take(hits[+b.dataset.i!]) });
    ntp.addEventListener('click', e => {
      const p = (e.target as HTMLElement).closest('[data-pick]') as HTMLElement | null; if (p) { choose(tab.id, p.dataset.pick!, null); return }
      const r = (e.target as HTMLElement).closest('[data-rec]') as HTMLElement | null; if (r) { const x = model.recent[+r.dataset.rec!]; if (x) choose(tab.id, x.page, x.sym) }
    });
    drawRecent();
    /* the ticker list is read when a search is typed (above), not when the page opens: each reference read counts against
       the plan's Terminal quota (PAGE_PERFORMANCE.md rule 7), and a new tab is also used to pick a page */
    requestAnimationFrame(() => { if (shown && input.isConnected) input.focus({ preventScroll:true }) });
  }
  /* EXEC-TERMINAL-REFINE R8 (the user 2026-12-15: "Kalau kamu lihat ada emas, ada Viva. Mungkin bisa ditambahin logo dari
     emiten tersebut. Perhatikan proses efisiensi agar jangan sampai sangat lambat karna load gambar ini"): a Terminal entry
     with a ticker shows the issuer's logo in its icon box, as its tab does. Only when the logo list this browser already
     holds names a version for the ticker (cachedIssuerLogos, read again only by a typed search: an icon never reads the
     list, whose read counts against the quota), so the image is the versioned URL the browser keeps a week; at most
     RECENT_SHOWN images, lazy and decoded off the main thread, in a box of a fixed size, so nothing moves when one comes or
     fails. Without a version, or when the image fails (it is then not asked again on this page): the Terminal's icon. */
  const recentIcon = (r: Recent) => {
    const v = r.page === link.tickerPage && r.sym && !noLogo.has(r.sym) ? r.f?.logo ?? logoVersions[r.sym] : undefined;
    return v ? `<img class="ws-rc-logo" src="${esc(issuerLogoSrc(r.sym!, v))}" alt="" data-t="${esc(r.sym!)}" width="16" height="16" loading="lazy" decoding="async">` : iconOf(r.page);
  };
  const recentHtml = () => {
    const rec = model.recent.filter(r => pageInfo(r.page)).slice(0, RECENT_SHOWN);
    return `<span class="ws-h">${esc(W.recentHeading)}</span>` + (rec.length ? `<div class="ws-chips">${rec.map(r =>
      `<button type="button" class="ws-rc" data-rec="${model.recent.indexOf(r)}" title="${esc(fill(W.recentOpen, 0).replace('{name}', nameOf(r)))}"><span class="ws-ic" aria-hidden="true">${recentIcon(r)}</span><span>${r.sym ? `<b>${esc(symText(r))}</b><span class="ws-pg"> · ${esc(pageInfo(r.page)!.name)}</span>` : esc(pageInfo(r.page)!.name)}</span><span class="ws-ago">${esc(ago(r.at))}</span></button>`).join('')}</div>`
      : `<span class="ws-none">${esc(W.recentNone)}</span>`);
  };
  /* written only when it changed: a redraw of the tabs does not make the logos again (PAGE_PERFORMANCE.md rule 3); a logo
     that failed is replaced in place and the markup kept is the one shown */
  const recentDrawn = new WeakMap<Element, string>();
  function drawRecent() {
    const box = ntp?.querySelector('.ws-recent'); if (!box) return;
    const html = recentHtml();
    if (recentDrawn.get(box) !== html) { recentDrawn.set(box, html); box.innerHTML = html }
  }
  /** a new tab's choice: the tab shows the page (a new history entry, as a page switch) */
  function choose(id: string, page: string, sym: string | null) {
    if (page === link.tickerPage && !sym) sym = link.defaultSymbol();
    if (model.navigate(id, page, sym)) { model.activate(id); render('push') }
  }

  /* ---------------- commands ---------------- */
  let toastT = 0;
  function toast(text: string) {
    doc.querySelector('.ws-toast')?.remove(); clearTimeout(toastT);
    const d = doc.createElement('div'); d.className = 'ws-toast'; d.setAttribute('role', 'status'); d.textContent = text;
    host.appendChild(d); toastT = window.setTimeout(() => d.remove(), 2200);
  }
  const plural = (n: number) => n > 1 ? ` ${fill(W.tabsCount, n)}` : '';
  function newTab() {
    if (model.full) { toast(fill(W.full, MAX_TABS)); return }
    model.open(NEW, null, model.tabs[model.tabs.length - 1]?.id ?? null); render(null);
  }
  function closeTabs(ids: string[]) { model.close(ids); render() }
  function refresh(ids: string[]) {
    for (const id of ids) { const f = frames.get(id); if (f) starting.add(id); try { f?.contentWindow?.location.reload() } catch { if (f) f.src = f.src } }
    drawLoad();
    toast(`${W.refreshed}${plural(ids.length)}`);
  }

  /* ---------------- the strip's mouse and keys ---------------- */
  strip.addEventListener('click', e => {
    const x = (e.target as HTMLElement).closest('[data-x]') as HTMLElement | null;
    if (x) { e.stopPropagation(); closeTabs(model.targets(x.dataset.x!)); return }
    const w = (e.target as HTMLElement).closest('.ws-tab') as HTMLElement | null; if (!w) return;
    model.activate(w.dataset.id!, e.ctrlKey || e.metaKey ? 'toggle' : e.shiftKey ? 'range' : 'only'); render();
  });
  strip.addEventListener('error', e => {
    const img = e.target as HTMLElement;
    if (!(img instanceof HTMLImageElement) || !img.classList.contains('ws-tab-logo')) return;
    noLogo.add(img.dataset.t || ''); img.outerHTML = iconOf(link.tickerPage);
  }, true);
  strip.addEventListener('pointerover', e => { const el = (e.target as HTMLElement).closest<HTMLElement>('.ws-tab'), t = model.get(el?.dataset.id || null); if (el && t && t.q) { const s = titleOf(t); if (el.title !== s) el.title = s } });
  strip.addEventListener('mousedown', e => { const w = (e.target as HTMLElement).closest('.ws-tab') as HTMLElement | null; if (w && e.button === 1) { e.preventDefault(); closeTabs([w.dataset.id!]) } });
  strip.addEventListener('keydown', e => {
    const i = model.active ? model.index(model.active) : -1;
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && i >= 0) {
      e.preventDefault(); const t = model.tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + model.tabs.length) % model.tabs.length];
      model.activate(t.id); render(); (strip.querySelector('.ws-tab.on') as HTMLElement | null)?.focus();
    } else if ((e.key === 'Delete') && model.active) { e.preventDefault(); closeTabs(model.targets(model.active)) }
    else if ((e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) && model.active) {
      e.preventDefault(); const r = (strip.querySelector('.ws-tab.on') as HTMLElement).getBoundingClientRect(); menu(model.active, r.left, r.bottom);
    }
  });
  strip.addEventListener('contextmenu', e => {
    const w = (e.target as HTMLElement).closest('.ws-tab') as HTMLElement | null; if (!w) return;
    e.preventDefault();
    if (!model.sel.has(w.dataset.id!)) { model.activate(w.dataset.id!); render() }
    menu(w.dataset.id!, e.clientX, e.clientY);
  });
  addBtn.addEventListener('click', newTab);
  let dragId: string | null = null;
  strip.addEventListener('dragstart', e => { const w = (e.target as HTMLElement).closest('.ws-tab') as HTMLElement | null; dragId = w?.dataset.id || null; w?.classList.add('drag') });
  strip.addEventListener('dragover', e => {
    e.preventDefault(); strip.querySelectorAll('.dropL,.dropR').forEach(n => n.classList.remove('dropL', 'dropR'));
    const w = (e.target as HTMLElement).closest('.ws-tab') as HTMLElement | null, from = model.get(dragId), to = model.get(w?.dataset.id || null);
    if (!w || !from || !to || to.id === from.id || to.pinned !== from.pinned) return;
    const r = w.getBoundingClientRect(); w.classList.add(e.clientX < r.left + r.width / 2 ? 'dropL' : 'dropR');
  });
  strip.addEventListener('drop', e => {
    e.preventDefault(); const w = (e.target as HTMLElement).closest('.ws-tab') as HTMLElement | null; if (!w || !dragId) return;
    const r = w.getBoundingClientRect();
    if (model.move(model.targets(dragId), w.dataset.id!, e.clientX < r.left + r.width / 2)) render(null);
    dragId = null;
  });
  strip.addEventListener('dragend', () => { dragId = null; drawStrip() });

  /* ---------------- the right-click menu: Duplicate, Pin, Refresh, Close (the user 2026-12-10) ---------------- */
  let pop: HTMLElement | null = null;
  const closeMenu = (focusTab = false) => { pop?.remove(); pop = null; if (focusTab) (strip.querySelector('.ws-tab.on') as HTMLElement | null)?.focus() };
  function menu(id: string, x: number, y: number) {
    const ids = model.targets(id), n = ids.length, allPinned = ids.every(i => model.get(i)!.pinned);
    const items: [string, () => void][] = [
      // UD446 B: the copies are in this window's list before a page takes their settings (UD444 C), then taken at once
      [W.menuDuplicate + plural(n), () => { const k = model.duplicate(ids); persist(); giveCopies(); render(); toast(k < n ? fill(W.full, MAX_TABS) : `${W.duplicated}${plural(k)}`) }],
      [(allPinned ? W.menuUnpin : W.menuPin) + plural(n), () => { model.pin(ids, !allPinned); render(null) }],
      [W.menuRefresh + plural(n), () => refresh(ids)],
      ['-', () => {}],
      [W.menuClose + plural(n), () => closeTabs(ids)],
    ];
    closeMenu();
    pop = doc.createElement('div'); pop.className = 'ws-menu'; pop.setAttribute('role', 'menu');
    pop.innerHTML = items.map(([label], i) => label === '-' ? '<div class="ws-sep" role="separator"></div>' : `<button type="button" role="menuitem" data-i="${i}">${esc(label)}${i === 4 ? '<span class="ws-k">Alt+W</span>' : ''}</button>`).join('');
    host.appendChild(pop);
    const r = pop.getBoundingClientRect();
    pop.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`; pop.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
    pop.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('[data-i]') as HTMLElement | null; if (b) { const run = items[+b.dataset.i!][1]; closeMenu(); run() } });
    pop.addEventListener('keydown', e => {
      const bs = [...pop!.querySelectorAll('button')], i = bs.indexOf(doc.activeElement as HTMLButtonElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus() }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(true) }
    });
    (pop.querySelector('button') as HTMLElement).focus({ preventScroll:true });
  }
  doc.addEventListener('mousedown', e => { if (pop && !pop.contains(e.target as Node)) closeMenu() }, true);

  /* ---------------- Alt+T a new tab, Alt+W close (in the shell and in the tabs' pages; never in a text field) ---------------- */
  // a new tab's own search field is not a page's text field: Alt+T and Alt+W work there too
  const typing = (t: EventTarget | null) => { const el = t as HTMLElement | null; return !!el && !el.closest?.('.ws-ntp') && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) };
  /* EXEC-REFINE-17DEC RF37 (the user 2026-12-19: "Bug di terminal, alt + T malah nambah tab, bukannya trend line"): a page's
     own shortcut wins inside that page; the shell acts only on a key the page did not take (SHELL_KEYS). The shell's
     listener is on the window, in the bubble phase: the last place a key reaches, after every handler of the page's document
     and elements, whenever the page added it (the Terminal binds its drawing keys after its chart loads, after this
     listener). A page takes a key by calling preventDefault on it (tests/test_shell_keys.py reads every page's sources) */
  const onKey = (e: KeyboardEvent) => {
    if (!shown || e.defaultPrevented || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || typing(e.target)) return;
    if (e.code === 'KeyT') { e.preventDefault(); newTab() }
    else if (e.code === 'KeyW' && model.active) { e.preventDefault(); closeTabs(model.targets(model.active)) }
  };
  const view = doc.defaultView || window;
  view.addEventListener('keydown', onKey);
  function watchFrame(f: HTMLIFrameElement, id: string) {
    try { const w = f.contentWindow!, d = w.document; w.addEventListener('keydown', onKey); d.addEventListener('mousedown', () => closeMenu(), true);
      // the page leaves (a Refresh, a reload of its own): the ring shows until the next page has painted
      w.addEventListener('pagehide', () => { if (frames.get(id) === f) { starting.add(id); drawLoad() } }) }
    catch { /* another origin: never the case (every page is this site's) */ }
  }

  /* ---------------- messages of the tabs' pages: the Terminal's ticker ---------------- */
  addEventListener('message', e => {
    if (destroyed || e.origin !== location.origin || (e.data as any)?.source !== 'terminal') return;
    if ((e.data as any).type === 'price') {                      // UD715: the price its chart's label takes now
      const t = api.tabOfWindow(e.source), q = validQuote((e.data as any).quote);
      if (t && q && t.sym === String((e.data as any).symbol)) { saysOwn.add(t.id); priceOf(t.sym, () => q) }
      return;
    }
    if ((e.data as any).type !== 'symbol') return;
    const t = api.tabOfWindow(e.source); if (!t) return;
    const sym = String((e.data as any).symbol), moved = model.follow(t.id, sym);
    if (moved) { frameUrl.set(t.id, srcOf(t)); saysOwn.delete(t.id) }
    const had = t.q;
    /* its figures (UD194): fresh from now on in this page; a tab that only became fresh is drawn again, not routed */
    const quoted = model.quote(t.id, sym, (e.data as any).quote), wasStale = !fresh.has(t.id) && !!t.q, faced = model.face(t.id, sym, (e.data as any).face);
    if (t.q) fresh.add(t.id);
    if (moved) render(t.id === model.active ? 'replace' : null);
    else if (quoted && had && !wasStale && !faced) { persist(); paintQuote(t, had); followPrices() }   // the page built again on a newer price: it rolls too
    else if (quoted || wasStale || faced) { persist(); drawStrip(); if (faced) drawRecent() }
  });

  const api: WorkspaceApi = {
    sync() {
      if (destroyed) return;
      if (!link.tickersAllowed()) { insts = null; instsP = null; logos = {} }   // read again if the plan opens them again
      stripLive.stop(); stripLive.again();                                      // what the new plan holds is asked anew (drawStrip)
      ntp?.remove(); ntp = null;                                                // a new tab's pages are drawn again
      render(null);
    },
    show(on) {
      if (destroyed || on === shown) return;
      shown = on; host.setAttribute('data-ws', on ? 'on' : 'off');
      if (!on) closeMenu();
      syncFrames(); followPrices();
    },
    follow(page, sym, how) {
      if (destroyed || !pageInfo(page)) return;
      sym = page === link.tickerPage && sym && TICKER.test(sym) ? sym : null;
      const cur = model.current;
      if (cur && cur.page === page && (sym === null || cur.sym === sym)) { syncFrames(); return }
      if (how !== 'go') { const hit = model.find(page, sym); if (hit) { model.activate(hit.id); render('replace'); return } }
      const s = page === link.tickerPage ? sym || link.defaultSymbol() : null;
      if (!cur) model.open(page, s);
      else if (how === 'load' && cur.page !== NEW) { if (!model.open(page, s)) model.navigate(cur.id, page, s) }
      else model.navigate(cur.id, page, s);
      render('replace');
    },
    rail(page, newTabToo) {
      if (destroyed) return;
      const sym = page === link.tickerPage ? link.defaultSymbol() : null;
      if (newTabToo) { if (!model.open(page, sym)) { toast(fill(W.full, MAX_TABS)); return } render('push'); return }
      const cur = model.current;
      if (cur && cur.page === page) { render('push'); return }           // the page the active tab shows (back from the Monitor)
      if (!cur) model.open(page, sym); else model.navigate(cur.id, page, sym);
      render('push');
    },
    link(page, sym) {
      if (destroyed || !pageInfo(page)) return;
      const hit = model.find(page, page === link.tickerPage ? sym || link.defaultSymbol() : null);
      if (hit) { model.activate(hit.id); render('push'); return }
      const s = page === link.tickerPage ? sym || link.defaultSymbol() : null;
      if (!model.open(page, s)) model.navigate(model.active!, page, s);
      render('push');
    },
    activeFrame() { return model.active ? frames.get(model.active) || null : null },
    activeTab() { return model.current },
    keep() { keepOnAccount(true) },
    tabOfWindow(w) { for (const [id, f] of frames) if (f.contentWindow === w) return model.get(id); return null },
    destroy(forget = false) {
      if (!forget && accountTimer) keepOnAccount();           // the tabs taken down (a narrow window): what changed is kept
      destroyed = true; if (accountTimer) clearTimeout(accountTimer);
      stripLive.stop(); offSeen(); clearTimeout(rested); if (keepT) clearTimeout(keepT);
      removeEventListener('storage', onSetting); removeEventListener('pagehide', onHide);
      closeMenu(); host.remove(); frames.clear(); frameUrl.clear(); if (early?.host === host) early = null;
      view.removeEventListener('keydown', onKey);
      clearInterval(beatTimer); removeEventListener('pagehide', leave); removeEventListener('pageshow', onShow);
      doc.removeEventListener('visibilitychange', onVisible); doc.removeEventListener('resume', beat);
      if (forget) try { localStorage.removeItem(WS_KEY); localStorage.removeItem(ACCOUNT_KEY) } catch { /* storage off */ }
      else leave();                                          // the tabs taken down (a narrow window): no longer open here
    },
  };
  if (!model.tabs.length) model.open(NEW, null, null);
  try { if (readAccount(localStorage.getItem(ACCOUNT_KEY)) || model.tabs.every(t => t.page === NEW)) accountSig = signature(accountNow()) } catch { /* storage off */ }
  drawStrip();
  return api;
}
