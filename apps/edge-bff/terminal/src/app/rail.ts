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
import { alertsApi, expiredNow } from '../data/alertsApi';
import type { Alert, AlertEvent } from '../data/alertsApi';
import { watchlistApi, figuresOf } from '../data/watchlistApi';
import type { StocksFile, WList } from '../data/watchlistApi';
import { askName, confirmBox, say } from '../ui/dialogs';
import { pollQuotes, quoteFigures, quoteWords, type LiveQuote, type QuoteFigures } from '../../../shared/live-quote';
import { onDispose } from './life';
import { cls, pct, price } from '../../../shared/fmt';
import type { Ctx } from './context';
import { hasLogos, logoHtml, onLogos, store } from './context';
import { followTab } from './tab';

type View = 'broker' | 'watchlist' | 'alerts';
const ICON = (d: string) => `<svg class="ri" viewBox="0 0 28 28" aria-hidden="true">${d}</svg>`;
const ICONS: Record<View, string> = {
  broker: ICON('<path d="M7 9h14M7 14h10M7 19h6"/>'),
  watchlist: ICON('<path d="M5 14s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="14" cy="14" r="2.5"/>'),
  alerts: ICON('<circle cx="14" cy="15" r="7"/><path d="M14 11.5V15l2.5 1.5M6.8 8.6l2.6-2.4M21.2 8.6l-2.6-2.4"/>'),
};
const TITLE: Record<View, string> = { broker: 'Broker activity', watchlist: 'Watchlist', alerts: 'Alerts' };
const COLLAPSE = '»';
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

export function initRail(ctx: Ctx): void {
  const aside = document.getElementById('brokerPanel'), ws = document.getElementById('workspace'), inner = aside?.querySelector('.side-inner');
  if (!aside || !ws || !inner || document.getElementById('rpRail')) return;
  const ticker = ctx.SYMBOL;
  let view: View = 'broker';
  aside.classList.add('has-rail'); ws.classList.add('has-rail'); aside.dataset.view = view;

  // the rail
  const rail = document.createElement('nav'); rail.className = 'rl-rail'; rail.id = 'rpRail'; rail.setAttribute('aria-label', 'Right panels');
  for (const v of ['broker', 'watchlist', 'alerts'] as View[]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'rb'; b.dataset.view = v;
    b.setAttribute('aria-label', TITLE[v]); b.setAttribute('aria-pressed', 'false');
    b.innerHTML = ICONS[v] + (v === 'alerts' ? '<i class="badge" hidden></i>' : '') + `<span class="tip" role="tooltip">${TITLE[v]}</span>`;
    b.onclick = () => choose(v, true);
    rail.appendChild(b);
  }
  aside.appendChild(rail);

  // the two panels, each with its own head (Broker activity keeps its own)
  const panel = (v: 'watchlist' | 'alerts', body: string) => {
    const el = document.createElement('div'); el.className = 'rl-view'; el.id = v === 'watchlist' ? 'wlView' : 'alView';
    el.innerHTML = `<div class="side-head rl-head"><div class="side-title"><strong>${TITLE[v]}</strong><span class="rl-sub"></span></div>
      <span class="rl-acts"></span><button class="icon-btn side-toggle rl-fold" type="button" title="Collapse panel" aria-label="Collapse the ${TITLE[v]} panel">${COLLAPSE}</button></div>${body}`;
    (el.querySelector('.rl-fold') as HTMLElement).onclick = () => (document.getElementById('rpCollapse') as HTMLElement | null)?.click();
    inner.insertBefore(el, inner.querySelector('.side-rail'));
    return el;
  };
  const wl = panel('watchlist', `<div class="rl-ctl wl-ctl"></div><div class="side-scroll rl-scroll wl-body"></div><div class="rl-foot wl-foot"></div>`);
  const al = panel('alerts', `<div class="rl-tabs" role="tablist"><button type="button" role="tab" data-tab="list" aria-selected="true">Alerts <b class="al-n"></b></button><button type="button" role="tab" data-tab="log" aria-selected="false">Log <b class="al-unread"></b></button></div>
    <div class="rl-ctl al-ctl"></div><div class="side-scroll rl-scroll al-pane"></div><div class="rl-foot al-foot"></div>`);

  const collapsed = () => ws.classList.contains('right-collapsed') && !ws.classList.contains('rp-drawer');
  const paintRail = () => rail.querySelectorAll<HTMLButtonElement>('.rb').forEach(b => {
    const on = !collapsed() && b.dataset.view === view;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
  });
  function choose(v: View, byUser: boolean) {
    if (byUser && v === view && !collapsed()) { (document.getElementById('rpCollapse') as HTMLElement | null)?.click(); paintRail(); return }
    view = v; aside!.dataset.view = v;
    if (collapsed()) (document.getElementById('rpExpand') as HTMLElement | null)?.click();
    paintRail();
    if (v !== 'watchlist') stopQuotes();
    if (v === 'watchlist') loadWatchlist();
    if (v === 'alerts') loadAlerts();
    if (byUser) alertsApi.putSettings({ panel: v }).catch(() => {});      // remembered (8A); a plan without alerts keeps no memory
  }
  new MutationObserver(() => { paintRail(); if (collapsed()) stopQuotes() }).observe(ws, { attributes: true, attributeFilter: ['class'] });
  alertsApi.settings().then(s => { const p = (s.settings as { panel?: View }).panel; if (p && p !== 'broker' && ['watchlist', 'alerts'].includes(p)) { view = p; aside.dataset.view = p; if (!collapsed()) choose(p, false) } paintRail() }, () => paintRail());

  /* ---- Watchlist ---- */
  /* A7: the list's live quotes, asked only while the Watchlist panel is open (pollQuotes: every 30 s while the page is
     seen); a change repaints the table only when a shown figure changed */
  let quotes = new Map<string, LiveQuote>(), quoteKey = '', stopPoll: (() => void) | null = null, shownSig = '';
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
  let lists: WList[] = [], perList: number | null = null, listId = store.get('ml.wl.list') || '', file: StocksFile | null = null, sortK: 'ticker' | 'last' | 'chg' | 'pct' = 'pct', sortDir = -1;
  const wlCtl = wl.querySelector('.wl-ctl') as HTMLElement, wlBody = wl.querySelector('.wl-body') as HTMLElement, wlFoot = wl.querySelector('.wl-foot') as HTMLElement;
  const wlSub = wl.querySelector('.rl-sub') as HTMLElement, wlActs = wl.querySelector('.rl-acts') as HTMLElement;
  async function loadWatchlist() {
    wlBody.innerHTML = '<p class="rl-empty">Loading…</p>';
    try {
      const got = await watchlistApi.lists(); lists = got.lists;
      perList = got.limits?.find(l => l.name === 'tickers')?.value ?? null;   // the plan's own number (app/watchlist.py limits)
      if (!file) { const idx = await watchlistApi.index(), e = idx.files['watchlist-stocks']; const sha = e?.sha256 ?? e?.sha; if (sha) file = await watchlistApi.file('watchlist-stocks', sha) }
    } catch (e: any) { wlBody.innerHTML = `<p class="rl-empty">${esc(e?.message || 'The watchlist could not be read just now.')}</p>`; return }
    paintWatchlist();
  }
  function paintWatchlist() {
    const list = lists.find(l => l.id === listId) ?? lists[0];
    if (list) listId = list.id;
    wlCtl.innerHTML = ''; wlActs.innerHTML = '';
    const add = document.createElement('button'); add.type = 'button'; add.className = 'icon-btn rl-act'; add.textContent = '+';
    add.title = `Add ${ticker} to ${list ? list.name : 'a new list'}`; add.setAttribute('aria-label', add.title);
    add.onclick = async () => {
      try {
        if (list) { const r = await watchlistApi.add(list.id, [ticker]); say(r.already.length ? `${ticker} is in ${list.name} already.` : `${ticker} added to ${list.name}.`) }
        else await watchlistApi.create('Watchlist', [ticker]);
        await loadWatchlist();
      } catch (e: any) { say(e?.message || 'Not added. Try again in a minute.', true) }
    };
    wlActs.appendChild(add);
    /* the Watchlist page, from the head (the foot keeps one line for the prices' date at the panel's narrowest width) */
    const page = document.createElement('a'); page.className = 'icon-btn rl-act'; page.href = '/watchlist'; page.target = '_top';
    page.title = 'Open the Watchlist page'; page.setAttribute('aria-label', page.title);
    page.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h4v4M13 3 7.5 8.5M11 9.5V13H3V5h3.5"/></svg>';
    if (list) wlActs.appendChild(page);
    if (!list) {
      wlSub.textContent = 'No list yet';
      wlBody.innerHTML = `<div class="rl-empty"><p><strong>No watchlist yet</strong></p><p>Lists you make here also show on the Watchlist page, and the other way round.</p><button type="button" class="idlg-btn wl-first">Add ${esc(ticker)} to a new list</button></div>`;
      (wlBody.querySelector('.wl-first') as HTMLElement).onclick = () => add.click();
      wlFoot.innerHTML = '<a href="/watchlist" target="_top">Watchlist page</a>';
      return;
    }
    wlSub.textContent = `${list.name} · ${list.tickers.length}${perList ? ` of ${perList}` : ''} stock${list.tickers.length === 1 && !perList ? '' : 's'}`;
    const s = document.createElement('select'); s.className = 'rp-sel rl-sel'; s.setAttribute('aria-label', 'List');
    for (const l of lists) s.add(new Option(`${l.name} (${l.tickers.length})`, l.id, false, l.id === list.id));
    s.add(new Option('New list…', '__new'));
    s.onchange = async () => {
      if (s.value === '__new') { await askName('New list', `${ticker} ideas`, async n => { const r = await watchlistApi.create(n, [ticker]); listId = r.list.id }, 'Create'); await loadWatchlist(); return }
      listId = s.value; store.set('ml.wl.list', listId); paintWatchlist();
    };
    const more = document.createElement('select'); more.className = 'rp-sel rl-sel rl-more'; more.setAttribute('aria-label', 'List actions');
    for (const [v, t] of [['', '…'], ['rename', 'Rename list…'], ['delete', 'Delete list…']]) more.add(new Option(t, v, false, v === ''));
    more.onchange = async () => {
      const act = more.value; more.value = '';
      try {
        if (act === 'rename') await askName('Rename list', list.name, async n => { await watchlistApi.rename(list.id, n) }, 'Rename');
        if (act === 'delete' && await confirmBox(`Delete the list ${list.name}? It also goes from the Watchlist page.`, 'Delete')) { await watchlistApi.remove(list.id); listId = '' }
      } catch (e: any) { say(e?.message || 'Not changed. Try again in a minute.', true) }
      await loadWatchlist();
    };
    wlCtl.append(s, more);
    const fig = figuresOf(file), shown: QuoteFigures[] = [];
    const rows = list.tickers.map(t => {
      const base = fig.get(t.ticker) ?? { name: '', last: null, chg: null, pct: null };
      const live = quoteFigures(quotes.get(t.ticker), { last: base.last, through: file?.prices_through || '' });
      if (live) shown.push(live);
      return { t: t.ticker, name: base.name, ...(live ? { last: live.last, chg: live.chg, pct: live.pct } : { last: base.last, chg: base.chg, pct: base.pct }) };
    });
    const sig = JSON.stringify([listId, sortK, sortDir, hasLogos(), rows.map(r => [r.t, r.last, r.chg])]);
    if (sig === shownSig && wlBody.querySelector('table')) { ensureQuotes(list.tickers.map(t => t.ticker)); return }
    shownSig = sig;
    const val = (r: typeof rows[number]) => sortK === 'ticker' ? r.t : sortK === 'last' ? r.last : sortK === 'chg' ? r.chg : r.pct;
    rows.sort((a, b) => { const x = val(a), y = val(b); if (x === null) return 1; if (y === null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * sortDir });
    const th = (k: typeof sortK, label: string, num = true) => `<th class="${num ? 'num' : ''}"><button type="button" data-sort="${k}" aria-sort="${sortK === k ? (sortDir > 0 ? 'ascending' : 'descending') : 'none'}">${label}${sortK === k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`;
    wlBody.innerHTML = `<table class="rl-tbl"><thead><tr>${th('ticker', 'Symbol', false)}${th('last', 'Last')}${th('chg', 'Chg')}${th('pct', 'Chg%')}</tr></thead><tbody>${rows.map(r =>
      `<tr data-t="${esc(r.t)}" class="${r.t === ticker ? 'on' : ''}" title="${esc(r.name)}"><td class="rl-sym"><span class="rl-symw">${hasLogos() ? logoHtml(r.t, 'tk-sm') : ''}<b>${esc(r.t)}</b></span></td><td class="num">${price(r.last)}</td><td class="num ${cls(r.chg)}">${r.chg === null ? '—' : (r.chg > 0 ? '+' : r.chg < 0 ? '−' : '') + price(Math.abs(r.chg))}</td><td class="num ${cls(r.pct)}">${pct(r.pct)}</td></tr>`).join('')}</tbody></table>`;
    wlBody.querySelectorAll<HTMLButtonElement>('[data-sort]').forEach(b => b.onclick = () => { const k = b.dataset.sort as typeof sortK; sortDir = sortK === k ? (-sortDir as 1 | -1) : (k === 'ticker' ? 1 : -1); sortK = k; paintWatchlist() });
    wlBody.querySelectorAll<HTMLTableRowElement>('tr[data-t]').forEach(tr => tr.onclick = () => { const t = tr.dataset.t!; if (t !== ticker) { store.set('ml.symbol', t); followTab(t); location.reload() } });
    wlFoot.innerHTML = `<span>${shown.length ? esc(quoteWords(shown)) : file ? `Prices to ${esc(dayWords(file.prices_through))} · daily close` : 'Prices not loaded'}</span>`;
    wlPainted = true;
    ensureQuotes(list.tickers.map(t => t.ticker));
  }

  /* ---- Alerts ---- */
  let alerts: Alert[] = [], events: AlertEvent[] = [], unread = 0, tab: 'list' | 'log' = 'list', scope: 'ticker' | 'all' = 'ticker';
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
  async function loadAlerts() {
    try {
      const r = await alertsApi.list(), was = unread; alerts = r.alerts; unread = r.unread;
      if (view === 'alerts' && tab === 'log') events = (await alertsApi.log(30)).events;
      else if (unread !== was) events = [];       // ERRORS R-01: the Log is read again when it opens (the count changed)
    } catch (e: any) {
      // ERRORS R2-02: a failed refresh keeps the list it has (and says so); only an empty panel shows the failure in its place
      const m = e?.message || 'The alerts could not be read just now.';
      if (view === 'alerts' && !alerts.length) alBody.innerHTML = `<p class="rl-empty">${esc(m)}</p>`; else if (view === 'alerts') say(m, true);
      paintBadge(); return
    }
    paintBadge(); if (view === 'alerts') paintAlerts();
  }
  function paintAlerts() {
    const active = alerts.filter(a => a.status === 'active').length;
    alSub.textContent = `${alerts.length} alert${alerts.length === 1 ? '' : 's'} · ${active} active`;
    (al.querySelector('.al-n') as HTMLElement).textContent = String(alerts.length);
    alActs.innerHTML = '';
    const add = document.createElement('button'); add.type = 'button'; add.className = 'icon-btn rl-act'; add.textContent = '+';
    add.title = `Create alert on ${ticker}`; add.setAttribute('aria-label', add.title); add.onclick = () => ctx.alerts?.open();
    alActs.appendChild(add);
    alCtl.innerHTML = '';
    if (tab === 'list') {
      const s = document.createElement('select'); s.className = 'rp-sel rl-sel'; s.setAttribute('aria-label', 'Show');
      s.add(new Option(`This ticker only · ${ticker} (${alerts.filter(a => a.ticker === ticker).length})`, 'ticker', false, scope === 'ticker'));
      s.add(new Option(`All tickers (${alerts.length})`, 'all', false, scope === 'all'));
      s.onchange = () => { scope = s.value as typeof scope; paintAlerts() };
      alCtl.appendChild(s);
      const shown = alerts.filter(a => scope === 'all' || a.ticker === ticker);
      alBody.innerHTML = shown.length ? `<ul class="al-list">${shown.map(a => `<li data-id="${a.alert_id}" class="al-item ${a.status}">
          <div class="al-top"><span class="al-name">${esc(a.name)}</span><span class="al-date">${esc(whenText(a.created_at))}</span></div>
          <div class="al-meta"><b>${esc(a.ticker)}</b> · ${TF_WORD[a.timeframe] ?? a.timeframe} · <span class="al-st">${STATUS[a.status] ?? a.status}</span></div>
          <div class="al-row-acts"><button type="button" data-act="edit">Edit</button><button type="button" data-act="${a.status === 'active' ? 'pause' : expiredNow(a) ? 'edit' : 'resume'}">${a.status === 'active' ? 'Pause' : expiredNow(a) ? 'Edit expiry' : a.status === 'paused' ? 'Resume' : 'Restart'}</button><button type="button" data-act="delete">Delete</button></div></li>`).join('')}</ul>`
        : `<p class="rl-empty">${scope === 'ticker' ? `No alert on ${esc(ticker)} yet.` : 'No alert yet.'} Make one with + or the Alert button (Alt + A).</p>`;
      alBody.querySelectorAll<HTMLElement>('.al-item').forEach(li => li.onclick = async e => {
        const a = alerts.find(x => x.alert_id === li.dataset.id)!, act = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
        try {
          if (act?.dataset.act === 'edit') ctx.alerts?.edit(a);
          else if (act?.dataset.act === 'pause' || act?.dataset.act === 'resume') { await alertsApi.patch(a.alert_id, { status: act.dataset.act === 'pause' ? 'paused' : 'active' }, a.revision); await loadAlerts() }
          else if (act?.dataset.act === 'delete') { if (await confirmBox(`Delete the alert “${a.name}”?`, 'Delete')) { await alertsApi.remove(a.alert_id); await loadAlerts(); ctx.alerts?.refresh() } }
          else if (a.ticker !== ticker) { store.set('ml.symbol', a.ticker); followTab(a.ticker); location.reload() }
        } catch (err: any) { say(err?.message || 'Not changed. Try again in a minute.', true) }
      });
      const counts = (['active', 'paused'] as const).map(k => alerts.filter(a => a.status === k).length), stopped = alerts.length - counts[0] - counts[1];
      alFoot.innerHTML = `<span>${counts[0]} active · ${counts[1]} paused · ${stopped} stopped</span>`;
    } else {
      const read = document.createElement('button'); read.type = 'button'; read.className = 'idlg-btn rl-small'; read.textContent = 'Mark all read'; read.disabled = !unread;
      read.onclick = async () => { try { await alertsApi.read(); unread = 0; events = events.map(e => ({ ...e, read_at: e.read_at ?? new Date().toISOString() })); paintBadge(); paintAlerts() } catch (e: any) { say(e?.message || 'Not marked. Try again in a minute.', true) } };
      alCtl.appendChild(read);
      if (!events.length) { alBody.innerHTML = '<p class="rl-empty">Loading…</p>'; alertsApi.log(30).then(r => { if (view !== 'alerts' || tab !== 'log') return; events = r.events; if (events.length) paintAlerts(); else alBody.innerHTML = '<p class="rl-empty">No alert has fired in the last 30 days.</p>' }, (e: any) => { if (view === 'alerts' && tab === 'log') alBody.innerHTML = `<p class="rl-empty">${esc(e?.message || 'The log could not be read just now.')}</p>` }); }
      else alBody.innerHTML = `<ul class="al-list al-log">${events.map(e => `<li class="al-item${e.read_at ? '' : ' unread'}">
          <div class="al-top"><span class="al-name">${esc(e.alert_name)} · ${esc(e.ticker)}</span><span class="al-date">${esc(whenText(e.fired_at))}</span></div>
          <div class="al-meta">${esc(e.message)}${e.late ? ' · <span class="al-late">late</span>' : ''}</div></li>`).join('')}</ul>`;
      alFoot.innerHTML = '<span>Shown: 30 days</span>';
    }
  }
  // the dot follows new firings: read again every minute while the page is in view
  const poll = () => { if (document.visibilityState === 'visible') loadAlerts() };
  setInterval(poll, 60_000); document.addEventListener('visibilitychange', poll);
  loadAlerts();
  paintRail();
}
