/* EXEC-TERMINAL-ALERTS A6 (the user 2026-12-17: "di sebelah kanan terminal - ada fungsi watchlist ... dan alert page";
   "suggest panel kanan di terminal appear di mana icon to open those 2 new panels"; TERMINAL_RIGHT_PANELS_MOCKUP.html,
   "Sudah baik" with the icons refined): a thin rail always at the right edge of the Terminal, live only, with three icons:
   Broker activity (the panel as it was), Watchlist and Alerts. A click opens its panel to the left of the rail, in the
   right panel's place (its width, its resize, its drawer below 1100 px); a click on the open one, or », folds the panel to
   the rail. The last panel opened is remembered (UD335 8A: the account's alert settings, `panel`).
   - Watchlist: one of the account's lists (the Watchlist page's: the same lists, the same limits), Symbol, Last, Chg, Chg%,
     sortable; a row opens its ticker; + adds the chart's ticker; the figures are the publisher's daily closes, with the
     list's live quotes over them while the panel is open (A7, UD327 A: shared/live-quote.ts, the one rule of the panel
     and the Watchlist page).
   - Alerts: the account's alerts (this ticker or all) with their status, Edit, Pause / Resume, Delete; the Log of the last
     30 days with Mark all read; a red dot on the rail's icon while a firing is unread (decision: a dot, not a count). */
import { notCheckedWords } from '../../../shared/alert-words';
import { alertsApi, expiredNow } from '../data/alertsApi';
import type { Alert, AlertEvent, AlertList } from '../data/alertsApi';
import { watchlistApi, figuresOf } from '../data/watchlistApi';
import type { StocksFile, WList } from '../data/watchlistApi';
import { askName, confirmBox, say } from '../ui/dialogs';
import { pollQuotes, quoteFigures, quoteWords, type LiveQuote, type QuoteFigures } from '../../../shared/live-quote';
import { onDispose } from './life';
import { cls, int, pct, price } from '../../../shared/fmt';
import { everySeen } from '../../../shared/seen';
import type { Ctx } from './context';
import { hasLogos, logoHtml, onLogos, store } from './context';
import { pickTicker } from './pick';
import { holdView } from './firstView';
import { gridHooks } from './gridHooks';
import { railHooks } from './railHooks';
import { chartWith } from '../../../shared/alert-open';
import { floatAt } from '../ui/floatPlace';
import { eventWords } from '../data/watchlistApi';

type Own = 'broker' | 'watchlist' | 'alerts';
/** one of the rail's own, or a further one (app/railHooks.ts) */
type View = Own | (string & {});
const ICON = (d: string) => `<svg class="ri" viewBox="0 0 28 28" aria-hidden="true">${d}</svg>`;
const ICONS: Record<Own, string> = {
  broker: ICON('<path d="M7 9h14M7 14h10M7 19h6"/>'),
  watchlist: ICON('<path d="M5 14s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="14" cy="14" r="2.5"/>'),
  alerts: ICON('<circle cx="14" cy="15" r="7"/><path d="M14 11.5V15l2.5 1.5M6.8 8.6l2.6-2.4M21.2 8.6l-2.6-2.4"/>'),
};
const TITLE: Record<Own, string> = { broker: 'Broker activity', watchlist: 'Watchlist', alerts: 'Alerts' };
const COLLAPSE = '»';
/* the panels' icons, the mockup's own (TERMINAL_RIGHT_PANELS_MOCKUP.html sprite: 16 px, stroke 1.5, ERRORS M918) */
const SV = (d: string, w = 16) => `<svg class="rl-ic" viewBox="0 0 16 16" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  plus: SV('<path d="M8 3v10M3 8h10"/>'), more: SV('<circle cx="3.5" cy="8" r="1" fill="currentColor"/><circle cx="8" cy="8" r="1" fill="currentColor"/><circle cx="12.5" cy="8" r="1" fill="currentColor"/>'),
  dbl: SV('<path d="M4 4l4 4-4 4M8.5 4l4 4-4 4"/>'), chev: SV('<path d="M4 6l4 4 4-4"/>', 13), search: SV('<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/>', 13),
  sort: SV('<path d="M5 3v10M2.5 10.5L5 13l2.5-2.5M11 13V3M8.5 5.5L11 3l2.5 2.5"/>'), ext: SV('<path d="M9 3h4v4M13 3L7.5 8.5M11.5 9.5V13H3V4.5h3.5"/>', 13),
  edit: SV('<path d="M3 13l.6-2.6L10.8 3.2l2 2-7.2 7.2z"/>', 14), pause: SV('<path d="M6 4v8M10 4v8"/>', 14), play: SV('<path d="M5 3.5v9l7-4.5z"/>', 14),
  reset: SV('<path d="M2.5 8a5.5 5.5 0 1 0 1.8-4.1M2.5 2.5v3h3"/>', 14), trash: SV('<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 9h5.8l.6-9"/>', 14),
  cal: SV('<rect x="2.5" y="3.5" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3"/>', 14),
  cog: SV('<circle cx="8" cy="8" r="2.2"/><path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M3.6 12.4l1.1-1.1M11.3 4.7l1.1-1.1"/>'),
  trend: SV('<path d="M3 12.5L13 4"/><circle cx="3" cy="12.5" r="1.4"/><circle cx="13" cy="4" r="1.4"/>', 13), wave: SV('<path d="M1.5 9c1.5-4 3-4 4.5 0s3 4 4.5 0 3-4 4-1.5"/>', 13),
  flow: SV('<path d="M3 13V9M6 13V5M9 13V7M12 13V3"/>', 13), bell: SV('<path d="M4 11V7.5a4 4 0 0 1 8 0V11l1 1.5H3zM6.5 14h3"/>', 13),
  msg: SV('<rect x="2" y="3" width="12" height="8" rx="1.5"/><path d="M5 13.5l2-2.5"/>', 13), mail: SV('<rect x="2" y="3.5" width="12" height="9" rx="1.5"/><path d="M2.5 4.5L8 9l5.5-4.5"/>', 13),
  sound: SV('<path d="M3 6.5h2.5L9 3.5v9l-3.5-3H3z"/><path d="M11.5 6a3 3 0 0 1 0 4"/>', 13),
  check: SV('<path d="M3 8.5l3 3 7-7"/>', 13),                  // Mark all read (the user 2026-12-19: plainly a button)
};
const TF_WORD: Record<string, string> = { '5m': '5m', '15m': '15m', '1h': '1h', '4h': '4h', '1D': '1D', '1W': '1W', '1M': '1M' };
const STATUS: Record<string, string> = { active: 'Active', paused: 'Paused', triggered: 'Triggered · stopped', expired: 'Stopped · expired' };
const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as Record<string, string>)[c]);
const whenText = (iso: string) => {
  const d = new Date(iso), wib = new Date(d.getTime() + 7 * 3600_000), today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const day = wib.toISOString().slice(0, 10), hm = wib.toISOString().slice(11, 16);
  return day === today ? `Today ${hm}` : `${wib.getUTCDate().toString().padStart(2, '0')} ${wib.toUTCString().slice(8, 11)} ${hm}`;
};

/** a session date as the pages write it: "Tue 16 Dec" (design system rule 5) */
const dayWords = (d: string) => { const t = new Date(d + 'T00:00:00Z'); return Number.isNaN(t.getTime()) ? d : `${t.toUTCString().slice(0, 3)} ${t.getUTCDate()} ${t.toUTCString().slice(8, 11)}` };

/** the rail's buttons (no behaviour: initRail gives it) */
/* EXEC-REFINE-17DEC RF43 (UD508, the user 2026-12-19: "tambahkan menu saja di paling atas ya ... untuk show tab atau hide tab atas",
   the mockup "ok"): at the top of the rail, set apart by a line, EDGE's pin of the top tabs. EDGE's shell owns it (static/edge-app.js
   room: it hears its click, shows it only where the tabs are, presses it while the tabs are pinned and names it Show tabs / Hide
   tabs); the page only draws it, hidden, and says when it drew it (the event "edge-room-pins"). Its bar fills while pressed. */
const ROOM_ICON = '<svg class="ri" viewBox="0 0 28 28" aria-hidden="true"><rect x="6" y="7" width="16" height="14" rx="2"/><path class="room-bar" d="M6 9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2.5H6z"/><path d="M6 11.5h16"/></svg>';
function roomPin(): HTMLButtonElement {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'rb rb-room'; b.hidden = true;
  b.setAttribute('data-room-pin', 'tabs'); b.setAttribute('data-room-words', 'show'); b.setAttribute('data-room-tip', 'own');
  b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', 'Show tabs');
  b.innerHTML = ROOM_ICON + '<span class="tip" role="tooltip">Show tabs</span>';
  const tip = b.querySelector('.tip') as HTMLElement;
  new MutationObserver(() => { const t = b.getAttribute('aria-label') || ''; if (tip.textContent !== t) tip.textContent = t }).observe(b, { attributes:true, attributeFilter:['aria-label'] });
  return b;
}
function railNav(): HTMLElement {
  const rail = document.createElement('nav'); rail.className = 'rl-rail'; rail.id = 'rpRail'; rail.setAttribute('aria-label', 'Right panels');
  rail.append(roomPin(), Object.assign(document.createElement('span'), { className:'rl-sep' }));
  const own = (['broker', 'watchlist', 'alerts'] as Own[]).map((v): [string, string, string] => [v, TITLE[v], ICONS[v]]);
  for (const [v, title, icon] of [...own, ...railHooks.more.map((m): [string, string, string] => [m.key, m.title, ICON(m.icon)])]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'rb'; b.dataset.view = v;
    b.setAttribute('aria-label', title); b.setAttribute('aria-pressed', 'false');
    b.innerHTML = icon + (v === 'alerts' ? '<i class="badge" hidden></i>' : '') + `<span class="tip" role="tooltip">${title}</span>`;
    rail.appendChild(b);
  }
  return rail;
}
/** the panel shown last (the account's alert settings, `panel`, UD335 8A), once this page read or chose it: a page built again
    in place opens on it at once and does not ask again */
let last: View | null = null;
/** a further view (the AI chat) stands open: it stays so over a change of the ticker, also between a share and a coin, which keep their folds apart (EXEC UD1045) */
let inUse = false;
/** UD604: what the Watchlist and the Alerts panel show, kept over a build in place (a ticker chosen from the list itself, a
    timeframe, a new live candle): the next build draws the panel at once as it stood, its place in the list included, and
    reads it again beside that. Without it every choice emptied the list it was made in ("Loading…"). A page that reloads
    (another account too, shared/edge-session.ts) starts without it */
interface Held {
  lists: WList[]; perList: number | null; maxLists: number | null; file: StocksFile | null; hasRadar: boolean; quotes: Map<string, LiveQuote>;
  sortK: 'ticker' | 'last' | 'chg' | 'pct'; sortDir: number; show: 'all' | 'ev' | 'radar'; wlTop: number;
  alerts: Alert[] | null; events: AlertEvent[]; logTotal: number; unread: number; tab: 'list' | 'log'; scope: 'ticker' | 'all'; aq: string; lq: string; alTop: number;
}
let held: Held | null = null;
const viewOf = (v: unknown): Own | null => v === 'broker' || v === 'watchlist' || v === 'alerts' ? v : null;

export function initRail(ctx: Ctx): void {
  const aside = document.getElementById('brokerPanel'), ws = document.getElementById('workspace'), inner = aside?.querySelector('.side-inner');
  if (!aside || !ws || !inner || document.getElementById('rpRail')) return;   // this build's rail is there already
  const ticker = ctx.SYMBOL;
  /* an instrument without broker data (a coin) has the further views alone, where there are any (EXEC UD1045); the view of the shares is kept for the next of them */
  const more = railHooks.more.map(m => m.key as View), alone = !!ctx.M.market && more.length > 0;
  let view: View = alone ? more.find(k => k === last) ?? more[0] : last ?? 'broker';
  aside.classList.add('has-rail'); ws.classList.add('has-rail'); aside.dataset.view = view;

  const rail = railNav();
  document.getElementById('rpCollapse')?.addEventListener('click', () => { inUse = false });
  rail.querySelectorAll<HTMLButtonElement>('.rb[data-view]').forEach(b => { b.onclick = () => choose(b.dataset.view as View, true) });
  aside.appendChild(rail); document.dispatchEvent(new Event('edge-room-pins'));   // RF43: EDGE paints its pin

  // the two panels, each with its own head (Broker activity keeps its own)
  const panel = (id: string, title: string, body: string) => {
    const el = document.createElement('div'); el.className = 'rl-view'; el.id = id;
    el.innerHTML = `<div class="side-head rl-head"><div class="side-title"><strong>${title}</strong><span class="rl-sub"></span></div>
      <span class="rl-acts"></span><button class="icon-btn side-toggle rl-fold" type="button" title="Collapse panel" aria-label="Collapse the ${title} panel">${IC.dbl}</button></div>${body}`;
    (el.querySelector('.rl-fold') as HTMLElement).onclick = () => (document.getElementById('rpCollapse') as HTMLElement | null)?.click();
    inner.insertBefore(el, inner.querySelector('.side-rail'));
    return el;
  };
  const wl = panel('wlView', TITLE.watchlist, `<div class="rl-ctl wl-ctl"></div><div class="side-scroll rl-scroll wl-body"></div><div class="rl-foot wl-foot"></div>`);
  const al = panel('alView', TITLE.alerts, `<div class="rl-tabs" role="tablist"><button type="button" role="tab" data-tab="list" aria-selected="true">Alerts <b class="al-n"></b></button><button type="button" role="tab" data-tab="log" aria-selected="false">Log <b class="al-unread"></b></button></div>
    <div class="rl-ctl al-ctl"></div><div class="side-scroll rl-scroll al-pane"></div><div class="rl-foot al-foot"></div>`);

  /* a further view: its panel in the same place, filled by its own module (app/railHooks.ts) */
  const heard: (() => void)[] = [], tellMore = () => heard.forEach(f => f());
  const collapsed = () => ws.classList.contains('right-collapsed') && !ws.classList.contains('rp-drawer');
  const paintRail = () => rail.querySelectorAll<HTMLButtonElement>('.rb[data-view]').forEach(b => {   // RF43: the tabs pin is EDGE's
    const on = !collapsed() && b.dataset.view === view;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
  });
  function choose(v: View, byUser: boolean) {
    if (byUser && v === view && !collapsed()) { (document.getElementById('rpCollapse') as HTMLElement | null)?.click(); paintRail(); return }
    view = last = v; aside!.dataset.view = v;
    if (collapsed()) (document.getElementById('rpExpand') as HTMLElement | null)?.click();
    inUse = more.includes(v);
    paintRail();
    if (v !== 'watchlist') stopQuotes();
    if (v === 'watchlist') holdView(loadWatchlist());     // the panel the page opens on is filled when it is first seen
    if (v === 'alerts') holdView(loadAlerts());
    tellMore();
    if (byUser && viewOf(v)) alertsApi.putSettings({ panel: v }).catch(() => {});      // remembered (8A); a plan without alerts keeps no memory
  }
  new MutationObserver(() => { paintRail(); tellMore(); if (collapsed()) stopQuotes() }).observe(ws, { attributes: true, attributeFilter: ['class'] });
  for (const m of railHooks.more) {
    const el = panel(`${m.key}View`, m.title, '<div class="rl-more-body"></div>'), q = (s: string) => el.querySelector(s) as HTMLElement;
    const f = m.mount({ el, sub:q('.rl-sub'), acts:q('.rl-acts'), body:q('.rl-more-body'), shown:() => view === m.key && !collapsed(),
      open:() => { if (view !== m.key || collapsed()) choose(m.key, false) }, fold:() => { if (view === m.key && !collapsed()) choose(m.key, true) } }, ctx);
    if (f) heard.push(f);
  }

  /* ---- the panels' parts (TERMINAL_RIGHT_PANELS_MOCKUP.html sections 2 and 3, ERRORS M918): a head of +, ⋯ and », a
     control row of small fields ("List Mining ▾", "Show All ▾", a search), menus placed by the Terminal's one rule
     (floatAt), a foot with the page's link ---- */
  let menuEl: HTMLElement | null = null, menuBtn: HTMLElement | null = null;
  const closeMenu = (refocus = false) => { if (!menuEl) return; menuEl.remove(); menuBtn?.classList.remove('on'); menuBtn?.setAttribute('aria-expanded', 'false'); if (refocus) menuBtn?.focus(); menuEl = null; menuBtn = null };
  type MI = { head?: string; sep?: boolean; t?: string; meta?: string; icon?: string; on?: boolean; danger?: boolean; act?: () => void };
  function openMenu(btn: HTMLElement, items: MI[], label: string, align: 'left' | 'right' = 'right', width = 0) {
    if (menuBtn === btn) { closeMenu(true); return }
    closeMenu();
    const m = document.createElement('div'); m.className = 'rl-menu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', label);
    if (width) m.style.width = width + 'px';
    for (const it of items) {
      if (it.sep) { m.appendChild(Object.assign(document.createElement('div'), { className: 'rl-msep' })); continue }
      if (it.head) { m.appendChild(Object.assign(document.createElement('div'), { className: 'rl-mhead', textContent: it.head })); continue }
      const b = document.createElement('button'); b.type = 'button'; b.className = `rl-mi${it.on ? ' on' : ''}${it.danger ? ' danger' : ''}`; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${it.icon ?? ''}<span class="rl-mt"></span>${it.meta !== undefined ? '<span class="rl-mm"></span>' : ''}`;
      (b.querySelector('.rl-mt') as HTMLElement).textContent = it.t ?? '';
      if (it.meta !== undefined) (b.querySelector('.rl-mm') as HTMLElement).textContent = it.meta;
      b.onclick = () => { closeMenu(true); it.act?.() };
      m.appendChild(b);
    }
    document.body.appendChild(m); menuEl = m; menuBtn = btn; btn.classList.add('on'); btn.setAttribute('aria-expanded', 'true');
    floatAt(m, btn, { align });
    (m.querySelector('.rl-mi') as HTMLElement | null)?.focus({ preventScroll: true });
    m.addEventListener('keydown', e => {
      const bs = [...m.querySelectorAll<HTMLElement>('.rl-mi')], i = bs.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length]?.focus() }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(true) }
    });
  }
  document.addEventListener('pointerdown', e => { if (menuEl && !menuEl.contains(e.target as Node) && !menuBtn?.contains(e.target as Node)) closeMenu() }, true);
  onDispose(() => closeMenu());
  const headBtn = (icon: string, label: string, onClick: (b: HTMLButtonElement) => void) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'icon-btn rl-act'; b.innerHTML = icon; b.title = label; b.setAttribute('aria-label', label);
    b.onclick = () => onClick(b); return b;
  };
  /** a small field: "List Mining ▾" (its kind in grey, its value) that opens a menu */
  const field = (k: string, v: string, label: string, onClick: (b: HTMLButtonElement) => void, cls = '') => {
    const b = document.createElement('button'); b.type = 'button'; b.className = `rl-ssel ${cls}`.trim(); b.setAttribute('aria-label', label); b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
    b.innerHTML = `${k ? '<span class="k"></span>' : ''}<span class="v"></span>${IC.chev}`;
    if (k) (b.querySelector('.k') as HTMLElement).textContent = k;
    (b.querySelector('.v') as HTMLElement).textContent = v;
    b.onclick = () => onClick(b); return b;
  };
  /** a search field of the control row, its words kept while the panel is drawn again */
  const searchField = (ph: string, value: string, onInput: (v: string) => void, open = false) => {
    const w = document.createElement('label'); w.className = `rl-sinp${open ? ' open' : ''}`; w.innerHTML = IC.search;
    const i = document.createElement('input'); i.type = 'search'; i.placeholder = ph; i.value = value; i.setAttribute('aria-label', ph); i.spellcheck = false; i.autocomplete = 'off';
    i.oninput = () => onInput(i.value); w.appendChild(i); return { w, i };
  };
  const link = (href: string, t: string) => `<a href="${href}" target="_top">${esc(t)}${IC.ext}</a>`;

  /* ---- Watchlist ---- */
  /* A7: the list's live quotes, asked only while the Watchlist panel is open (pollQuotes: every 30 s while the page is
     seen); a change repaints the table only when a shown figure changed */
  let quotes = held?.quotes ?? new Map<string, LiveQuote>(), quoteKey = '', stopPoll: (() => void) | null = null, shownSig = '';
  function stopQuotes() { stopPoll?.(); stopPoll = null; quoteKey = '' }
  function ensureQuotes(tickers: string[]) {
    const key = tickers.join(',');
    if (key === quoteKey && stopPoll) return;
    stopQuotes(); quoteKey = key;
    if (!tickers.length) return;
    // ERRORS R-04: when the live prices stop (signed out, no right), the panel is drawn again on the published closes
    stopPoll = pollQuotes(tickers, m => { quotes = m; if (view === 'watchlist' && !collapsed()) paintWatchlist() }, () => { quotes = new Map(); if (view === 'watchlist' && !collapsed()) paintWatchlist() });
  }
  onDispose(stopQuotes);
  /* the user 2026-12-17 ("ini perlu ada company logo disampingnya"): each symbol with its company logo, the Terminal's own
     (context.ts logoHtml: the logo, else its monogram); the list arrives after the chart, so the table is drawn again then */
  let wlPainted = false;
  onLogos(() => { if (wlPainted && view === 'watchlist') { shownSig = ''; paintWatchlist() } });
  let lists: WList[] = held?.lists ?? [], perList = held?.perList ?? null, maxLists = held?.maxLists ?? null, listId = store.get('ml.wl.list') || '', file: StocksFile | null = held?.file ?? null, hasRadar = held?.hasRadar ?? false;
  let sortK: Held['sortK'] = held?.sortK ?? 'pct', sortDir = held?.sortDir ?? -1, show: Held['show'] = held?.show ?? 'all', adding: string | null = null, pick = 0, lastTable = '';
  const wlCtl = wl.querySelector('.wl-ctl') as HTMLElement, wlBody = wl.querySelector('.wl-body') as HTMLElement, wlFoot = wl.querySelector('.wl-foot') as HTMLElement;
  const wlSub = wl.querySelector('.rl-sub') as HTMLElement, wlActs = wl.querySelector('.rl-acts') as HTMLElement;
  async function loadWatchlist() {
    if (!lists.length) wlBody.innerHTML = '<p class="rl-empty">Loading…</p>';
    else if (!wlPainted) { paintWatchlist(); wlBody.scrollTop = held?.wlTop ?? 0 }      // as the last build left it, then read again
    try {
      const got = await watchlistApi.lists(); lists = got.lists;
      perList = got.limits?.find(l => l.name === 'tickers')?.value ?? null;   // the plan's own numbers (app/watchlist.py limits)
      maxLists = got.limits?.find(l => l.name === 'lists')?.value ?? null;
      if (!file) {
        const idx = await watchlistApi.index(), e = idx.files['watchlist-stocks'], r = idx.files['watchlist-radar'], sha = e?.sha256 ?? e?.sha;
        if (sha) file = await watchlistApi.file('watchlist-stocks', sha);
        // the Radar's screens, only for an account that reads them (as the Watchlist page: no badge, no filter otherwise)
        const rs = r?.sha256 ?? r?.sha;
        if (file && rs) { try { const rf = await watchlistApi.file('watchlist-radar', rs); file = { ...file, radar: rf.radar ?? {}, radar_date: rf.radar_date ?? null }; hasRadar = true } catch { /* no Radar right */ } }
      }
    } catch (e: any) { wlBody.innerHTML = `<p class="rl-empty">${esc(e?.message || 'The watchlist could not be read just now.')}</p>`; return }
    shownSig = ''; paintWatchlist();
  }
  async function addTo(list: WList | undefined, t: string) {
    try {
      if (list) { const r = await watchlistApi.add(list.id, [t]); say(r.already.length ? `${t} is in ${list.name} already.` : `${t} added to ${list.name}.`) }
      else { const r = await watchlistApi.create('Watchlist', [t]); listId = r.list.id }
      adding = null; await loadWatchlist();
    } catch (e: any) { say(e?.message || 'Not added. Try again in a minute.', true) }
  }
  function paintWatchlist() {
    const list = lists.find(l => l.id === listId) ?? lists[0];
    if (list) listId = list.id;
    wlActs.innerHTML = '';
    // section 2: "+" opens the search of a ticker to add (Enter adds the first); with no list, the empty panel's button
    if (list) wlActs.appendChild(headBtn(IC.plus, `Add a ticker to ${list.name}`, () => { adding = adding === null ? '' : null; pick = 0; paintWatchlist() }));
    if (list) wlActs.appendChild(headBtn(IC.more, 'Watchlist actions', b => openMenu(b, [
      { t: 'Open Watchlist page', icon: IC.ext, act: () => { top.location.href = '/watchlist' } },
      { t: 'Rename list…', icon: IC.edit, act: async () => { try { await askName('Rename list', list.name, async n => { await watchlistApi.rename(list.id, n) }, 'Rename'); await loadWatchlist() } catch (e: any) { say(e?.message || 'Not renamed. Try again in a minute.', true) } } },
      { t: `Sort by ${({ ticker: 'Symbol', last: 'Last', chg: 'Chg', pct: 'Chg%' } as const)[sortK]}`, meta: sortDir > 0 ? '▲' : '▼', icon: IC.sort, act: () => { sortDir = -sortDir as 1 | -1; shownSig = ''; paintWatchlist() } },
      { sep: true },
      { t: 'Delete list…', icon: IC.trash, danger: true, act: async () => { try { if (await confirmBox(`Delete the list ${list.name}? It also goes from the Watchlist page.`, 'Delete')) { await watchlistApi.remove(list.id); listId = ''; await loadWatchlist() } } catch (e: any) { say(e?.message || 'Not deleted. Try again in a minute.', true) } } },
    ], 'Watchlist actions', 'right', 224)));
    wlCtl.innerHTML = '';
    if (!list) {
      wlSub.textContent = 'No list yet'; wlCtl.hidden = true;
      wlBody.innerHTML = `<div class="rl-empty c"><b>No watchlist yet</b>Lists you make here also show on the Watchlist page, and the other way round.<br><button type="button" class="rl-btn wl-first">${IC.plus}Add ${esc(ticker)} to a new list</button></div>`;
      (wlBody.querySelector('.wl-first') as HTMLElement).onclick = () => addTo(undefined, ticker);
      wlFoot.hidden = true; shownSig = ''; return;
    }
    wlCtl.hidden = false; wlFoot.hidden = false;
    wlSub.textContent = `${list.name} · ${list.tickers.length} stock${list.tickers.length === 1 ? '' : 's'}`;
    const fig = figuresOf(file);
    if (adding !== null) {
      /* the ticker search: the stocks of the publisher's file (code or name), the first five; Enter adds the one marked */
      const q = adding.trim().toUpperCase(), have = new Set(list.tickers.map(t => t.ticker));
      const hits = q ? (file?.ticker ?? []).map((t, i) => ({ t, n: file!.name[i] ?? '' })).filter(x => !have.has(x.t) && (x.t.startsWith(q) || x.n.toUpperCase().includes(q)))
        .sort((a, b) => Number(!a.t.startsWith(q)) - Number(!b.t.startsWith(q)) || a.t.localeCompare(b.t)).slice(0, 5) : [];
      pick = Math.min(pick, Math.max(0, hits.length - 1));
      const { w, i } = searchField('Add a ticker', adding, v => { adding = v; pick = 0; paintWatchlist() }, true);
      wlCtl.appendChild(w);
      i.onkeydown = e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); adding = null; paintWatchlist() }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); pick = (pick + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % Math.max(1, hits.length); paintWatchlist() }
        else if (e.key === 'Enter' && hits[pick]) { e.preventDefault(); addTo(list, hits[pick].t) }
      };
      const left = perList === null ? '' : ` · ${list.tickers.length} of ${perList}`;
      wlBody.innerHTML = `<div class="rl-menu rl-inline" role="listbox" aria-label="Add a ticker">${hits.map((h, k) => `<button type="button" class="rl-mi${k === pick ? ' hov' : ''}" role="option" data-t="${esc(h.t)}">${hasLogos() ? logoHtml(h.t, 'tk-sm') : ''}<span class="rl-mt">${esc(h.t)}</span><span class="rl-mm">${esc(h.n)}</span></button>`).join('')}
        ${hits.length ? '<div class="rl-msep"></div>' : ''}<div class="rl-mhead rl-mnote">${q && !hits.length ? 'No stock of that code or name. ' : ''}Enter adds to <b>${esc(list.name)}</b>${esc(left)}</div></div>`;
      wlBody.insertAdjacentHTML('beforeend', `<div class="rl-faded" aria-hidden="true">${lastTable}</div>`);   // section 2: the list stays seen, faded
      wlBody.querySelectorAll<HTMLElement>('[data-t]').forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => addTo(list, b.dataset.t!) });
      i.focus(); i.setSelectionRange(i.value.length, i.value.length);
      shownSig = ''; return;
    }
    wlCtl.appendChild(field('List', list.name, `List: ${list.name}`, b => openMenu(b, [
      { head: `Your lists · ${lists.length}${maxLists ? ` of ${maxLists}` : ''}` },
      ...lists.map(l => ({ t: l.name, meta: String(l.tickers.length), on: l.id === list.id, act: () => { listId = l.id; store.set('ml.wl.list', listId); show = 'all'; shownSig = ''; paintWatchlist() } })),
      { sep: true },
      { t: 'New list…', icon: IC.plus, act: async () => { try { await askName('New list', `${ticker} ideas`, async n => { const r = await watchlistApi.create(n, [ticker]); listId = r.list.id }, 'Create'); await loadWatchlist() } catch (e: any) { say(e?.message || 'Not created. Try again in a minute.', true) } } },
    ], 'Lists', 'left', 220)));
    // the Watchlist page's filters (Show: All, Corporate action, Radar for an account with the Radar)
    const SHOW = { all: 'All', ev: 'Corporate action', radar: 'Radar' } as const;
    const showB = field('Show', SHOW[show], `Show: ${SHOW[show]}`, b => openMenu(b, (['all', 'ev', ...(hasRadar ? ['radar'] : [])] as (keyof typeof SHOW)[]).map(k => ({ t: SHOW[k], on: k === show, act: () => { show = k; shownSig = ''; paintWatchlist() } })), 'Show', 'right', 200), 'rl-right');
    wlCtl.appendChild(showB);
    const evOf = (t: string) => file?.events?.[t] ?? [], rdOf = (t: string) => (hasRadar ? file?.radar?.[t] : undefined) ?? [];
    const shown: QuoteFigures[] = [];
    const all = list.tickers.map(t => {
      const base = fig.get(t.ticker) ?? { name: '', last: null, chg: null, pct: null };
      const live = quoteFigures(quotes.get(t.ticker), { last: base.last, through: file?.prices_through || '' });
      if (live) shown.push(live);
      return { t: t.ticker, name: base.name, ev: evOf(t.ticker), rd: rdOf(t.ticker), ...(live ? { last: live.last, chg: live.chg, pct: live.pct } : { last: base.last, chg: base.chg, pct: base.pct }) };
    });
    const rows = all.filter(r => show === 'all' || (show === 'ev' ? r.ev.length : r.rd.length));
    const sig = JSON.stringify([listId, sortK, sortDir, show, hasLogos(), rows.map(r => [r.t, r.last, r.chg])]);
    if (sig === shownSig && wlBody.querySelector('table')) { ensureQuotes(list.tickers.map(t => t.ticker)); return }
    shownSig = sig;
    const val = (r: typeof rows[number]) => sortK === 'ticker' ? r.t : sortK === 'last' ? r.last : sortK === 'chg' ? r.chg : r.pct;
    rows.sort((a, b) => { const x = val(a), y = val(b); if (x === null) return 1; if (y === null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * sortDir });
    const th = (k: typeof sortK, label: string, num = true) => `<th class="${num ? 'num' : ''}${sortK === k ? ' sorted' : ''}"><button type="button" data-sort="${k}" aria-sort="${sortK === k ? (sortDir > 0 ? 'ascending' : 'descending') : 'none'}">${label}${sortK === k ? `<span class="arr">${sortDir > 0 ? '▲' : '▼'}</span>` : ''}</button></th>`;
    const flags = (r: typeof rows[number]) => (r.ev.length ? `<span class="rl-flag" title="${esc(r.ev.map(eventWords).join('\n'))}"></span>` : '') + r.rd.map(x => `<span class="rl-rdr" title="Radar screen ${esc(x)}${file?.radar_date ? ` (Radar of ${esc(dayWords(file.radar_date))})` : ''}">${esc(x)}</span>`).join('');
    const none = show === 'all' ? '' : `<div class="rl-empty c">${rows.length} of ${all.length} stock${all.length === 1 ? '' : 's'} ${show === 'ev' ? `with a corporate action in the next ${file?.event_days ?? 30} days` : `pass a Radar screen${file?.radar_date ? ` (Radar of ${esc(dayWords(file.radar_date))})` : ''}`}.</div>`;
    lastTable = `<table class="rl-tbl"><thead><tr>${th('ticker', 'Symbol', false)}${th('last', 'Last')}${th('chg', 'Chg')}${th('pct', 'Chg%')}</tr></thead><tbody>${rows.map(r =>
      `<tr data-t="${esc(r.t)}" class="${r.t === ticker ? 'on' : ''}" title="${esc(r.name)}"><td class="rl-sym"><span class="rl-symw">${hasLogos() ? logoHtml(r.t, 'tk-sm') : ''}<b>${esc(r.t)}</b>${flags(r)}</span></td><td class="num">${price(r.last)}</td><td class="num ${cls(r.chg)}">${r.chg === null ? '—' : (r.chg > 0 ? '' : r.chg < 0 ? '−' : '') + price(Math.abs(r.chg))}</td><td class="num ${cls(r.pct)}">${pct(r.pct)}</td></tr>`).join('')}</tbody></table>`;
    wlBody.innerHTML = lastTable + none;
    wlBody.querySelectorAll<HTMLButtonElement>('[data-sort]').forEach(b => b.onclick = () => { const k = b.dataset.sort as typeof sortK; sortDir = sortK === k ? (-sortDir as 1 | -1) : (k === 'ticker' ? 1 : -1); sortK = k; paintWatchlist() });
    wlBody.querySelectorAll<HTMLTableRowElement>('tr[data-t]').forEach(tr => tr.onclick = () => { pickTicker(tr.dataset.t!, ticker) });
    // section 1: the prices' line with its dot, then the Watchlist page
    wlFoot.innerHTML = `<span class="rl-dot${shown.length ? '' : ' off'}"></span><span class="rl-fw">${shown.length ? esc(quoteWords(shown)) : file ? `Prices to ${esc(dayWords(file.prices_through))}` : 'Prices not loaded'}</span>${link('/watchlist', 'Watchlist page')}`;
    wlPainted = true;
    ensureQuotes(list.tickers.map(t => t.ticker));
  }

  /* ---- Alerts ---- */
  // logTotal: the 30 days' firings on the server (check round r2 P-04: the Log lists the newest page of them)
  let alerts: Alert[] = held?.alerts ?? [], events: AlertEvent[] = held?.events ?? [], logTotal = held?.logTotal ?? 0, unread = held?.unread ?? 0, tab: Held['tab'] = held?.tab ?? 'list', scope: Held['scope'] = held?.scope ?? 'ticker', aq = held?.aq ?? '', lq = held?.lq ?? '';
  let alRead = !!held?.alerts, alPainted = false;             // the alerts were read once; this build's panel was drawn
  const alCtl = al.querySelector('.al-ctl') as HTMLElement, alBody = al.querySelector('.al-pane') as HTMLElement, alFoot = al.querySelector('.al-foot') as HTMLElement;
  const alSub = al.querySelector('.rl-sub') as HTMLElement, alActs = al.querySelector('.rl-acts') as HTMLElement, badge = rail.querySelector('.badge') as HTMLElement;
  // ERRORS R2-01: the Log is read again each time it is opened (a firing and a read elsewhere can leave the count as it was)
  al.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab as typeof tab; if (tab === 'log') events = []; al.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-selected', String(x === b))); paintAlerts() });
  const paintBadge = () => {
    badge.hidden = !unread;
    const tip = rail.querySelector('.rb[data-view="alerts"] .tip') as HTMLElement;   // ERRORS R-02: the rail's button, not the panel (which carries data-view too)
    tip.textContent = unread ? `Alerts · ${unread} new in Log` : 'Alerts';
    (al.querySelector('.al-unread') as HTMLElement).textContent = unread ? String(unread) : '';
  };
  async function loadAlerts(read?: AlertList | null) {        // `read`: the list app/alerts.ts has just read, no second request
    if (alRead && !alPainted && view === 'alerts') { syncTabs(); paintAlerts(); alBody.scrollTop = held?.alTop ?? 0 }   // as the last build left it
    try {
      const r = read ?? await alertsApi.list(), was = unread; alerts = r.alerts; unread = r.unread; alRead = true;
      if (view === 'alerts' && tab === 'log') { const g = await alertsApi.log(30); events = g.events; logTotal = g.total ?? g.events.length }
      else if (unread !== was) events = [];       // ERRORS R-01: the Log is read again when it opens (the count changed)
    } catch (e: any) {
      // ERRORS R2-02: a failed refresh keeps the list it has (and says so); only an empty panel shows the failure in its place
      const m = e?.message || 'The alerts could not be read just now.';
      if (view === 'alerts' && !alerts.length) alBody.innerHTML = `<p class="rl-empty">${esc(m)}</p>`; else if (view === 'alerts') say(m, true);
      paintBadge(); return
    }
    paintBadge(); if (view === 'alerts') paintAlerts();
  }
  /** what an alert reads, as its row's icon (section 3): a drawing, a Flow, an indicator; a price alone shows none */
  const kindIcon = (a: Alert) => { const j = JSON.stringify(a.conditions);
    return a.conditions.some(c => (c as { kind?: string }).kind === 'drawing') ? `<span title="On a drawing">${IC.trend}</span>` : j.includes('"kind":"flow"') ? `<span title="Flow">${IC.flow}</span>` : j.includes('"kind":"indicator"') ? `<span title="Indicator">${IC.wave}</span>` : '' };
  const isFlow = (a: Alert) => JSON.stringify(a.conditions).includes('"kind":"flow"');
  const ST_CLS: Record<string, string> = { active: 'on', triggered: 'trig', expired: 'stop', paused: 'pause' };
  const dayOf = (iso: string) => { const d = new Date(new Date(iso).getTime() + 7 * 3600_000); return `${String(d.getUTCDate()).padStart(2, '0')} ${d.toUTCString().slice(8, 11)}` };
  const VIA: Record<string, [string, string]> = { toast: [IC.msg, 'Toast'], browser: [IC.bell, 'Browser notification'], email: [IC.mail, 'Email'], sound: [IC.sound, 'Sound'] };
  async function pauseAll() {
    const ids = alerts.filter(a => a.status === 'active').map(a => a.alert_id);
    if (!ids.length) { say('No alert is on.'); return }
    try { const r = await alertsApi.bulk('pause', ids); say(`Paused ${r.changed ?? ids.length} alert${(r.changed ?? ids.length) === 1 ? '' : 's'}.`); await loadAlerts(); ctx.alerts?.refresh() }
    catch (e: any) { say(e?.message || 'Not paused. Try again in a minute.', true) }
  }
  function paintAlerts() {
    alPainted = true;
    const active = alerts.filter(a => a.status === 'active').length, mine = alerts.filter(a => a.ticker === ticker).length;
    alSub.textContent = tab === 'log' ? 'Log · last 30 days' : `${alerts.length} alert${alerts.length === 1 ? '' : 's'} · ${active} active`;
    (al.querySelector('.al-n') as HTMLElement).textContent = String(alerts.length);
    alActs.innerHTML = '';
    alActs.appendChild(headBtn(IC.plus, `Create alert on ${ticker}`, () => ctx.alerts?.open()));
    alActs.appendChild(headBtn(IC.more, 'Alerts actions', b => openMenu(b, [
      { t: 'Open Alerts page', icon: IC.ext, act: () => { top.location.href = '/alerts' } },
      { t: 'Notification settings…', icon: IC.cog, act: () => { top.location.href = '/alerts#settings' } },
      { sep: true }, { head: 'Show' },
      { t: 'This ticker only', meta: `${ticker} · ${mine}`, on: scope === 'ticker', act: () => { scope = 'ticker'; tab = 'list'; syncTabs(); paintAlerts() } },
      { t: 'All tickers', meta: String(alerts.length), on: scope === 'all', act: () => { scope = 'all'; tab = 'list'; syncTabs(); paintAlerts() } },
      { sep: true },
      { t: 'Pause all', icon: IC.pause, act: pauseAll },
    ], 'Alerts actions', 'right', 232)));
    alCtl.innerHTML = '';
    if (tab === 'list') {
      const { w, i } = searchField('Search alerts', aq, v => { aq = v; paintList(); });
      alCtl.appendChild(w);
      alCtl.appendChild(field('', scope === 'ticker' ? `${ticker} only` : 'All tickers', 'Show', b => openMenu(b, [
        { t: 'This ticker only', meta: `${ticker} · ${mine}`, on: scope === 'ticker', act: () => { scope = 'ticker'; paintAlerts() } },
        { t: 'All tickers', meta: String(alerts.length), on: scope === 'all', act: () => { scope = 'all'; paintAlerts() } },
      ], 'Show', 'right', 220)));
      const paintList = () => {
        const q = aq.trim().toLowerCase();
        const shown = alerts.filter(a => (scope === 'all' || a.ticker === ticker) && (!q || `${a.name} ${a.ticker}`.toLowerCase().includes(q)));
        alBody.innerHTML = shown.length ? shown.map(a => {
          const off = a.status !== 'active', again = a.status === 'paused' ? 'Resume' : 'Restart';
          const acts = `<span class="acts"><button type="button" data-act="edit" title="Edit" aria-label="Edit ${esc(a.name)}">${IC.edit}</button>${a.status === 'active' ? `<button type="button" data-act="pause" title="Pause" aria-label="Pause ${esc(a.name)}">${IC.pause}</button>`
            : expiredNow(a) ? `<button type="button" data-act="edit" title="Edit expiry" aria-label="Edit the expiry of ${esc(a.name)}">${IC.cal}</button>` : `<button type="button" data-act="resume" title="${again}" aria-label="${again} ${esc(a.name)}">${a.status === 'paused' ? IC.play : IC.reset}</button>`}<button type="button" data-act="delete" title="Delete" aria-label="Delete ${esc(a.name)}">${IC.trash}</button></span>`;
          return `<div class="al-row${off ? ' off' : ''}" data-id="${a.alert_id}" tabindex="0"><div class="nm">${esc(a.name)}</div><span class="when">${esc(dayOf(a.last_fired_at ?? a.created_at))}</span>
            <div class="meta">${hasLogos() ? logoHtml(a.ticker, 'tk-sm') : ''}<b>${esc(a.ticker)}</b>${isFlow(a) ? 'Daily' : TF_WORD[a.timeframe] ?? a.timeframe}<span class="sp"></span><span class="st ${a.not_checked ? 'stop' : ST_CLS[a.status] ?? ''}"${a.not_checked ? ` title="${esc(notCheckedWords(a.not_checked))}"` : ''}>${a.not_checked ? 'Not checked' : STATUS[a.status] ?? a.status}</span>${kindIcon(a) ? `<span class="sp"></span>${kindIcon(a)}` : ''}</div>${acts}</div>`;
        }).join('') : `<p class="rl-empty c">${q ? 'No alert matches the search.' : scope === 'ticker' ? `No alert on ${esc(ticker)} yet.` : 'No alert yet.'} Make one with + or the Alert button (Alt + A).</p>`;
        const grid = gridHooks.layoutGrid;
        alBody.querySelectorAll<HTMLElement>('.al-row').forEach(li => { li.onclick = async e => {
          const a = alerts.find(x => x.alert_id === li.dataset.id)!, act = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
          try {
            if (act?.dataset.act === 'edit') ctx.alerts?.edit(a);
            else if (act?.dataset.act === 'pause' || act?.dataset.act === 'resume') { await alertsApi.patch(a.alert_id, { status: act.dataset.act === 'pause' ? 'paused' : 'active' }, a.revision); await loadAlerts() }
            else if (act?.dataset.act === 'delete') { if (await confirmBox(`Delete the alert “${a.name}”?`, 'Delete')) { await alertsApi.remove(a.alert_id); await loadAlerts(); ctx.alerts?.refresh() } }
            // EXEC-ALERT-LAYOUTS L4: the alert's line shown (another ticker's: once the Terminal opened on it)
            // (a chart of the grid that shows it already: that chart, and chart 1 keeps its ticker)
            else if (a.ticker !== ticker && grid?.held() && chartWith(grid.get(), a.ticker)) { ctx.alerts?.later(a); grid.show(chartWith(grid.get(), a.ticker)!, null) }
            else if (a.ticker !== ticker) { ctx.alerts?.later(a); pickTicker(a.ticker, ticker) }
            else await ctx.alerts?.focus(a);
          } catch (err: any) { say(err?.message || 'Not changed. Try again in a minute.', true) }
        }; li.onkeydown = e => { if (e.key === 'Enter' && e.target === li) li.click() } });
      };
      paintList(); void i;
      const counts = (['active', 'paused'] as const).map(k => alerts.filter(a => a.status === k).length), stopped = alerts.length - counts[0] - counts[1];
      alFoot.innerHTML = `<span class="rl-fw">${counts[0]} active · ${counts[1]} paused · ${stopped} stopped</span>${link('/alerts', 'Alerts page')}`;
    } else {
      const { w } = searchField('Search the log', lq, v => { lq = v; paintLog() });
      alCtl.appendChild(w);
      const read = document.createElement('button'); read.type = 'button'; read.className = 'rl-btn sm'; read.innerHTML = `${IC.check}<span>Mark all read</span>`; read.disabled = !unread;
      read.onclick = async () => { try { await alertsApi.read(); unread = 0; events = events.map(e => ({ ...e, read_at: e.read_at ?? new Date().toISOString() })); paintBadge(); paintAlerts() } catch (e: any) { say(e?.message || 'Not marked. Try again in a minute.', true) } };
      alCtl.appendChild(read);
      const paintLog = () => {
        const q = lq.trim().toLowerCase(), rows = events.filter(e => !q || `${e.alert_name} ${e.ticker} ${e.message}`.toLowerCase().includes(q));
        alBody.innerHTML = rows.length ? rows.map(e => {
          const went = Object.entries(e.sent ?? {}).filter(([, v]) => v === 'sent').map(([k]) => VIA[k]).filter(Boolean);
          return `<div class="lg-row${e.read_at ? ' read' : ''}" data-ev="${e.event_id}"${e.read_at ? '' : ' tabindex="0" title="Click to mark as read"'}><span class="u"${e.read_at ? '' : ' title="Not read yet"'}></span><div class="nm">${esc(e.alert_name)} · ${esc(e.ticker)}</div><span class="when">${esc(whenText(e.fired_at))}</span>
            <div class="msg">${esc(e.message)}${e.late ? ' · <span class="al-late">late</span>' : ''}</div>${went.length ? `<div class="via">${went.map(([ic, t]) => `<span title="${t}" aria-label="${t}">${ic}</span>`).join('')}</div>` : ''}</div>`;
        }).join('') : `<p class="rl-empty c">${q ? 'No firing matches the search.' : 'No alert has fired in the last 30 days.'}</p>`;
        /* the user 2026-12-19 ("klik row alert ya maka otomatis akan mark alert as read"): a click on an unread firing marks it
           read; the dot and the count follow at once, a failure puts it back and says so */
        alBody.querySelectorAll<HTMLElement>('.lg-row:not(.read)').forEach(row => {
          const go = async () => { const ev = events.find(x => x.event_id === +row.dataset.ev!); if (!ev || ev.read_at) return;
            ev.read_at = new Date().toISOString(); unread = Math.max(0, unread - 1); paintBadge(); paintAlerts();
            try { await alertsApi.readSome([ev.event_id]) } catch (err: any) { ev.read_at = null; unread += 1; paintBadge(); paintAlerts(); say(err?.message || 'Not marked. Try again in a minute.', true) } };
          row.onclick = () => { void go() }; row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void go() } };
        });
      };
      // check round r2 P-04: the Log lists the newest page of the 30 days; when more fired, the foot says how many are shown
      const paintFoot = () => { alFoot.innerHTML = `<span class="rl-fw">${events.length && logTotal > events.length ? `Newest ${int(events.length)} of ${int(logTotal)} · 30 days` : 'Shown: 30 days'}</span>${link('/alerts#log', 'Full log')}` };
      if (!events.length) { alBody.innerHTML = '<p class="rl-empty">Loading…</p>'; alertsApi.log(30).then(r => { if (view !== 'alerts' || tab !== 'log') return; events = r.events; logTotal = r.total ?? r.events.length; paintFoot(); paintLog() }, (e: any) => { if (view === 'alerts' && tab === 'log') alBody.innerHTML = `<p class="rl-empty">${esc(e?.message || 'The log could not be read just now.')}</p>` }); }
      else paintLog();
      paintFoot();
    }
  }
  const syncTabs = () => al.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-selected', String((x as HTMLElement).dataset.tab === tab)));
  // the dot follows new firings: read again every minute while the page is in view
  onDispose(everySeen(60_000, () => { void loadAlerts() }));       // ends with this build: left on, it kept every ended build whole in memory (ERRORS M1174)
  /* check round r2 P-03: EDGE hands each firing to its open pages (edge-app.js fired()): the badge, the Log and a once
     alert's status follow the toast at once (several firings at once: one reading) */
  let pushed = 0;
  if (window.parent !== window) addEventListener('message', (e: MessageEvent) => {
    if (e.origin !== location.origin || e.source !== window.parent || e.data?.source !== 'edge' || e.data.type !== 'alert-fired') return;
    clearTimeout(pushed); pushed = window.setTimeout(() => { alertsApi.fresh(); loadAlerts() }, 400);
  });
  /* EXEC-ALERT-LAYOUTS L1: the Terminal's own changes of the alerts (one made or edited in the dialog, one following its
     indicator's new settings, those deleted with an indicator) read again here at once, not at the next minute's look */
  let changed = 0;
  ctx.alerts?.onChange(() => { clearTimeout(changed); changed = window.setTimeout(() => { loadAlerts(ctx.alerts?.answer()) }, 300) });
  if (alRead) paintBadge();
  onDispose(() => { held = { lists, perList, maxLists, file, hasRadar, quotes, sortK, sortDir, show, wlTop:wlPainted ? wlBody.scrollTop : held?.wlTop ?? 0,
    alerts:alRead ? alerts : null, events, logTotal, unread, tab, scope, aq, lq, alTop:alPainted ? alBody.scrollTop : held?.alTop ?? 0 } });
  holdView(loadAlerts());
  paintRail();
  /* 8A: the last panel, the account's; the first view waits for it (ERRORS M1080: it opened on Broker activity and turned) */
  const open = (v: View) => { view = last = v; aside.dataset.view = v; if (v !== 'broker' && !collapsed()) choose(v, false); paintRail(); tellMore() };
  if (inUse && more.includes(view) && collapsed()) choose(view, false);
  if (alone) { paintRail(); tellMore() }
  else if (last) open(last);
  else holdView(alertsApi.settings().then(s => { if (!last) open(viewOf((s.settings as { panel?: unknown }).panel) ?? 'broker') }, () => {}));
}
