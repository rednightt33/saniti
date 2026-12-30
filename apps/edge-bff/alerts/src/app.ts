/* EXEC-TERMINAL-ALERTS A8 (the user 2026-12-17: "alert own page"; ALERTS_PAGE_MOCKUP.html, "Sudah OK"): every alert of the
   account (made in the Terminal), its log and the notification settings.
   - Alerts tab: Status (All / Active / Triggered / Paused / Stopped with their counts), ticker, kind (Price, Indicator,
     EDGE, Flow, Drawing) and a search; a 36 px table, Last triggered ▼ first, every header sortable (T9, multiple);
     ticking rows shows the bulk bar (Pause, Resume, Delete with a confirm naming them, Clear selection); a row opens the
     Terminal at its ticker and interval, in the layout its drawing or indicator is in (D17, openAlert); ⋯ per row: Open
     chart, Edit (the Terminal's dialog), Duplicate, Pause / Resume, Delete. The foot says the plan's use ("9 of 25 alerts used").
   - Log tab: Today / 7D / 30D / All (the 90 days kept), ticker, Mark all read, Export CSV; time (WIB), alert, ticker,
     message, the data it read, what was sent.
   - Notification settings: the defaults of a new alert and the schedule (24/7, market hours, custom days and hours);
     browser notifications asked for here (a click).
   The page writes nothing it did not read: Edit and New open the Terminal's dialog (one dialog), through the session key
   edge-alert-open the Terminal reads once (shared/edge-session.ts STORAGE). */
import { notCheckedWords } from '../../shared/alert-words.ts';
import { codeText } from '../../shared/instrument-code.ts';
import { sortClick, sortMark, sortNote, orderRows, type SortKey } from '../../shared/table-sort.ts';
import { cachedIssuerLogos, issuerLogoIcon } from '../../shared/issuer-logos.ts';
import { everySeen } from '../../shared/seen.ts';
import { TELEGRAM_WORDS, justLinked, linkScreen, phaseButton, telegramDefault, telegramOn, telegramWho, linkedOn, type LinkScreen, type TelegramState } from '../../shared/telegram-link.ts';
import { AlertsError, type Api } from './api.ts';
import * as M from './model.ts';
import type { Alert, AlertEvent, Limits, Notify, Settings } from './types.ts';

const esc = (t: unknown) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);
const ic = (n: string) => `<svg class="ic ic-sm" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const DOT = ' · ';
const OPEN_KEY = 'edge-alert-open';
const LOG_DAYS: [number, string][] = [[1, 'Today'], [7, '7D'], [30, '30D'], [90, 'All']];
const msg = (e: unknown, dflt: string) => (e instanceof AlertsError ? e.message : dflt);

export function start(api: Api, PAGE: HTMLElement) {
  let alerts: Alert[] = [], limits: Limits | null = null, held = 0, lineHeld = 0, events: AlertEvent[] = [], unread = 0, failed: string | null = null;
  let tab: 'alerts' | 'log' = 'alerts', group: M.Group | 'all' = 'all', ticker = '', kind: M.Kind | '' = '', query = '';
  let telegram: TelegramState | null = null;               // EXEC-ALERT-TELEGRAM: the account's Telegram, read with the settings
  let savedSettings: Settings | null = null;
  let eventsDays = 0, logBusy = false;
  const CSV_ROWS = 10000;                                    // ERRORS P2-08: app/alerts.py log_csv's cap
  let logDays = 7, logTicker = '', logQuery = '', logDir: 1 | -1 = -1, brokerThrough: string | null = null, logTotal = 0, logMore = false, stale: string | null = null;
  let sort: SortKey[] = [{ k: 'last', dir: -1 }];
  const picked = new Set<string>();
  const logos = cachedIssuerLogos(), failedLogos = new Set<string>();

  /* ---------- toast (with Undo, as the Watchlist page) ---------- */
  const TOAST = document.getElementById('toast') as HTMLElement & { _undo?: (() => void) | null };
  let toastT = 0;
  function toast(m: string, undo?: () => void) {
    clearTimeout(toastT);
    TOAST.innerHTML = `<span>${m}</span>${undo ? '<button class="btn sm ghost" data-act="undo" style="color:inherit">Undo</button>' : ''}`;
    TOAST._undo = undo || null; TOAST.classList.add('show');
    toastT = window.setTimeout(() => TOAST.classList.remove('show'), undo ? 7000 : 3200);
  }
  TOAST.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('[data-act=undo]'); if (b && TOAST._undo) { const u = TOAST._undo; TOAST._undo = null; TOAST.classList.remove('show'); u() } });

  /* ---------- the Terminal ---------- */
  function openTerminal(t: string, tf?: string, open?: string) {
    try { localStorage.setItem('ml.symbol', t); if (tf) localStorage.setItem('ml.tf', M.terminalTf(tf)); if (open) sessionStorage.setItem(OPEN_KEY, open) } catch { /* storage off */ }
    // ERRORS P-08: the interval goes with the request, so a Terminal tab already open on the ticker takes it too
    try { parent.postMessage({ type: 'edge-nav', route: 'terminal', ...(tf ? { tf: M.terminalTf(tf) } : {}) }, location.origin) } catch { /* not framed */ }
    if (parent === window) toast(`${esc(t)} is set for the Terminal. Open the Terminal page to see it.`);
  }
  /* EXEC-REFINE-23DEC D17 (the user 2026-12-23: "klik alert > langsung buka layout yang ada alert drawingnya disitu"): an
     alert's chart is the shell's to open (static/edge-app.js openAlertChart, the one rule a toast's Open chart follows too):
     the Terminal on the alert's ticker and timeframe, in the layout its drawing or indicator is in. The timeframe is not
     stored here: it is a setting of the layout open now, which may not be the alert's */
  function openAlert(a: Alert) {
    if (parent === window) { openTerminal(a.ticker, a.timeframe); return }
    try { localStorage.setItem('ml.symbol', a.ticker) } catch { /* storage off */ }
    parent.postMessage({ type: 'edge-nav', route: 'terminal', tf: M.terminalTf(a.timeframe),
      alert: { alert_id: a.alert_id, ticker: a.ticker, timeframe: a.timeframe, conditions: a.conditions } }, location.origin);
  }

  /* ---------- data ---------- */
  /* ERRORS P2-03: each read carries its number; an answer that comes after a later read was asked (another period, a refresh)
     is dropped, so the period shown is the period chosen. ERRORS P2-04: a refresh of the same period keeps the older rows the
     reader opened with Show older (merged by event id), so the place and the foot stay. */
  let loadSeq = 0;
  async function load(): Promise<boolean> {
    const seq = ++loadSeq, days = logDays;
    try {
      const [l, g] = await Promise.all([api.list(), api.log(days)]);
      if (seq !== loadSeq) return false;
      const older = days === eventsDays ? M.olderKept(events, g.events, g.since) : [];
      alerts = l.alerts; limits = l.limits; held = l.held ?? l.alerts.length; lineHeld = l.line_held ?? 0; unread = g.unread; failed = null; stale = null;
      events = [...g.events, ...older]; eventsDays = days;
      logTotal = g.total ?? g.events.length; logMore = older.length ? logMore : !!g.more;
    } catch (e) {
      if (seq !== loadSeq) return false;
      failed = msg(e, 'The alerts could not be read. Try again in a minute.');
      // ERRORS P-03: a refresh that fails while alerts are shown says that what is shown may be old
      if (alerts.length) stale = `Not refreshed at ${M.whenWords(new Date().toISOString())}: ${failed}`;
    }
    // the broker data's date for the head's pill (a Flow alert reads it); none when it cannot be read: the pill is left out;
    // and the notification settings, so their window opens at once (the user 2026-12-18: a delay before it appeared)
    const [dates, st, tg] = await Promise.allSettled([api.dates(), api.settings(), api.telegram()]);
    brokerThrough = dates.status === 'fulfilled' ? dates.value.broker_through || null : null;
    if (st.status === 'fulfilled') savedSettings = st.value.settings || {};
    if (tg.status === 'fulfilled') telegram = tg.value;
    for (const id of [...picked]) if (!alerts.some(a => a.alert_id === id)) picked.delete(id);
    return seq === loadSeq;
  }
  async function reload() { if (await load()) render() }

  /* ---------- the parts ---------- */
  const logo = (t: string) => {
    const src = issuerLogoIcon(t, logos, failedLogos);
    return src ? `<img class="lg" src="${esc(src)}" alt="" width="18" height="18" data-t="${esc(t)}">` : `<span class="lg mono" aria-hidden="true">${esc(codeText(t).slice(0, 2))}</span>`;
  };
  // UD343 (ALERTS_PAGE_MOCKUP): Active green, Paused grey, Triggered · stopped amber, Stopped · expired red
  const statusPill = (a: Alert) => a.not_checked ? `<span class="pill neg" title="${esc(notCheckedWords(a.not_checked))}">Not checked</span>` : `<span class="pill ${a.status === 'active' ? 'pos' : a.status === 'paused' ? '' : a.status === 'expired' ? 'neg' : 'warn'}">${M.STATUS_WORDS[a.status]}</span>`;
  const CH_ICON: Record<string, [string, string]> = { toast: ['toast', 'Toast'], browser: ['browser', 'Browser notification'], sound: ['sound', 'Sound'], email: ['mail', 'Email'], telegram: ['plane', 'Telegram'] };
  const via = (ks: string[]) => ks.length ? `<span class="via">${ks.map(k => `<span class="snd" title="${CH_ICON[k][1]}" aria-label="${CH_ICON[k][1]}">${ic(CH_ICON[k][0])}</span>`).join('')}</span>` : '';

  function head() {
    return `<header class="head wlh"><div><h1>Alerts</h1><p class="muted">Every alert on your account: what it watches, whether it is on, and what it sent.</p></div>
      <div class="actions"><span class="pill pos" title="Alerts read the live prices: a stock's are about 10 minutes behind the exchange, a coin's are not"><span class="dot"></span>Prices live · ~10 min delayed</span>
      ${brokerThrough ? `<span class="pill warn" title="Flow alerts read the published broker data (broker summary, Regular board)"><span class="dot"></span>Broker data to ${esc(M.dateWords(brokerThrough))}</span>` : ''}
      <button class="btn" data-act="settings" type="button">${ic('gear')}Notification settings</button>
      <button class="btn primary" data-act="new" type="button" aria-keyshortcuts="Alt+A" title="New alert on a chart in the Terminal (Alt+A)">${ic('plus')}New alert<kbd>Alt+A</kbd></button></div></header>`;
  }
  function tabs() {
    return `<div class="tabs" role="tablist" aria-label="Alerts and log">
      <button role="tab" data-act="tab" data-v="alerts" aria-selected="${tab === 'alerts'}" class="${tab === 'alerts' ? 'on' : ''}">Alerts<span class="cnt">${alerts.length}</span></button>
      <button role="tab" data-act="tab" data-v="log" aria-selected="${tab === 'log'}" class="${tab === 'log' ? 'on' : ''}">Log<span class="cnt">${logTotal}</span>${unread ? `<span class="pill neg newn">${unread} new</span>` : ''}</button></div>`;
  }
  const tickersOf = (xs: { ticker: string }[]) => [...new Set(xs.map(x => x.ticker))].sort();
  const shown = () => alerts.filter(a => (group === 'all' || M.groupOf(a.status) === group) && (!ticker || a.ticker === ticker)
    && (!kind || M.kindOf(a) === kind) && (!query || `${a.name} ${a.ticker} ${M.conditionsWords(a)}`.toLowerCase().includes(query.toLowerCase())));
  // UD343 (ALERTS_PAGE_MOCKUP): a filter is a small button that opens its choices (All tickers ▾, All kinds ▾)
  const dd = (k: string, label: string, on: boolean) => `<button class="btn sm dd${on ? ' on' : ''}" type="button" data-act="dd" data-v="${k}" aria-haspopup="menu" aria-expanded="false">${esc(label)}${ic('chev')}</button>`;
  const LABEL: Record<string, string> = { name: 'Alert', ticker: 'Ticker', tf: 'Interval', trigger: 'Trigger', status: 'Status', last: 'Last triggered', exp: 'Expires' };
  const valueOf = (a: Alert, k: string): string | number => k === 'name' ? a.name.toLowerCase() : k === 'ticker' ? a.ticker : k === 'tf' ? a.timeframe
    : k === 'trigger' ? a.trigger : k === 'status' ? a.status : k === 'last' ? (a.last_fired_at ? Date.parse(a.last_fired_at) : -Infinity)
    : (a.expires_at ? Date.parse(a.expires_at) : Infinity);
  const th = (k: string, l = '') => { const mk = sortMark(sort, k);
    return `<th class="sort ${l}${mk ? ' on' : ''}" data-act="sort" data-k="${k}" tabindex="0" aria-sort="${mk ? (mk.includes('▲') ? 'ascending' : 'descending') : 'none'}"><span class="thl">${LABEL[k]}${mk ? `<span class="arr">${mk}</span>` : ''}</span></th>` };

  // ERRORS P2-11 (d): the note stands under both tabs, as the page mockup draws it
  const PNOTE = `<div class="pnote">${ic('info')}<span>Alerts made on a chart drawing follow the drawing; open the chart to move it. Removing the drawing removes its alert.</span></div>`;
  function alertsView() {
    // UD343 (ALERTS_PAGE_MOCKUP "Keadaan lain"): the empty state's way is the Terminal (an alert is made on a chart)
    if (!alerts.length) return `<div class="card empty"><strong>No alerts yet</strong>Make one on a chart: right-click a drawing or an indicator, or press Alt+A in the Terminal.
      <div class="row" style="justify-content:center;margin-top:12px"><button class="btn sm primary" data-act="terminal">Open Terminal</button><button class="btn sm" data-act="new">New alert</button></div></div>`;
    if (ticker && !alerts.some(a => a.ticker === ticker)) ticker = '';          // a filter never outlives its choice (P-01)
    const c = M.counts(alerts), rows = orderRows(shown(), sort, (x, y, key) => { const a = valueOf(x, key.k), b = valueOf(y, key.k); return (a < b ? -1 : a > b ? 1 : 0) * key.dir });
    for (const id of [...picked]) if (!rows.some(a => a.alert_id === id)) picked.delete(id);   // a bulk action acts on what is shown (P-04)
    const sel = rows.filter(a => picked.has(a.alert_id));
    const flt = `<div class="flt"><input class="inp" data-act="query" type="search" placeholder="Search a name, ticker or condition" aria-label="Search alerts" value="${esc(query)}">
      <div class="seg sm" role="group" aria-label="Status">${M.GROUPS.map(([g, l]) => `<button type="button" data-act="group" data-v="${g}" class="${group === g ? 'on' : ''}" aria-pressed="${group === g}">${l} ${c[g]}</button>`).join('')}</div>
      ${dd('ticker', ticker || 'All tickers', !!ticker)}${dd('kind', kind || 'All kinds', !!kind)}</div>`;
    const bulk = picked.size ? `<div class="bulk" role="region" aria-label="Selected alerts"><span class="cbx on" aria-hidden="true"></span><b>${picked.size} selected</b>
      <button class="btn sm" data-act="bulk" data-v="pause">${ic('pause')}Pause</button><button class="btn sm" data-act="bulk" data-v="resume">${ic('play')}Resume</button>
      <button class="btn sm danger" data-act="bulk" data-v="delete">${ic('trash')}Delete</button><span class="grow"></span><button class="btn sm ghost" data-act="unpick">Clear selection</button></div>` : '';
    const all = rows.length > 0 && sel.length === rows.length;
    const body = rows.map(a => `<tr data-id="${esc(a.alert_id)}" class="${picked.has(a.alert_id) ? 'on' : ''}">
      <td class="chk"><input type="checkbox" data-act="pick" aria-label="Select ${esc(a.name)}" ${picked.has(a.alert_id) ? 'checked' : ''}></td>
      <td class="l two"><span class="nm">${esc(a.name)}</span><span class="cd">${esc(M.conditionsWords(a))}</span>${a.not_checked ? `<span class="cd down">${esc(notCheckedWords(a.not_checked))}</span>` : ''}</td>
      <td class="l stk"><span class="stkw">${logo(a.ticker)}<b>${esc(codeText(a.ticker))}</b></span></td><td class="l">${esc(M.intervalWords(a.timeframe, M.kindOf(a)))}</td>
      <td class="l">${esc(M.TRIGGER_WORDS[a.trigger])}</td><td class="l snds">${via(M.waysOf(a.notify)) || '—'}</td><td class="l">${statusPill(a)}</td>
      <td class="mono">${esc(M.whenWords(a.last_fired_at))}</td><td class="mono">${esc(M.dateWords(a.expires_at))}</td>
      <td class="act"><button class="iconbtn sm" data-act="menu" aria-label="Actions for ${esc(a.name)}" aria-haspopup="menu">${ic('more')}</button></td></tr>`).join('');
    const none = `<tr class="norow"><td colspan="10" class="empty">No alert matches the filters. <button class="lnk" data-act="clear">Clear filters</button></td></tr>`;
    // UD465 (ALERT_LINE_GAP_MOCKUP box 3): the plan's line alerts beside its alerts, "9 of 25 alerts used · 5 of 5 line alerts"
    const used = limits?.plan_limited ? `${held} of ${limits.alerts} alerts used${typeof limits.line_alerts === 'number' ? `${DOT}${lineHeld} of ${limits.line_alerts} line alerts` : ''}`
      : `${held} alert${held === 1 ? '' : 's'} · no limit`;
    return `<div class="card tcard">${flt}${bulk}<div class="tbl-wrap"><table class="tbl o1"><thead><tr>
      <th class="chk"><input type="checkbox" data-act="pickall" aria-label="Select every alert shown" ${all ? 'checked' : ''}></th>${th('name', 'l')}${th('ticker', 'l')}${th('tf', 'l')}${th('trigger', 'l')}
      <th class="l">Sends</th>${th('status', 'l')}${th('last')}${th('exp')}<th class="act"></th></tr></thead><tbody>${rows.length ? body : none}</tbody></table></div>
      <div class="lgd"><span>Showing ${rows.length} of ${alerts.length}${sort.length ? DOT + esc(sortNote(sort, k => LABEL[k] || k) || `sorted by ${LABEL[sort[0].k]} ${sort[0].dir < 0 ? '▼' : '▲'}`) : ''}</span><span class="sp"></span><span>${used}</span></div></div>
      ${PNOTE}`;
  }
  function logView() {
    if (logTicker && !events.some(e => e.ticker === logTicker) && !alerts.some(a => a.ticker === logTicker)) logTicker = '';
    const q = logQuery.toLowerCase();
    const rows = events.filter(e => (!logTicker || e.ticker === logTicker) && (!q || `${e.alert_name} ${e.ticker} ${e.message}`.toLowerCase().includes(q)))
      .sort((x, y) => (Date.parse(x.fired_at) - Date.parse(y.fired_at)) * logDir);
    // UD343 (ALERTS_PAGE_MOCKUP, Log): Period, a search, the ticker, then Mark all read and Export CSV at the right
    const flt = `<div class="flt"><div class="seg sm" role="group" aria-label="Period">${LOG_DAYS.map(([d, l]) => `<button type="button" data-act="days" data-v="${d}" class="${logDays === d ? 'on' : ''}" aria-pressed="${logDays === d}">${l}</button>`).join('')}</div>
      <input class="inp" data-act="logquery" type="search" placeholder="Search the log" aria-label="Search the log" value="${esc(logQuery)}">
      ${dd('logticker', logTicker || 'All tickers', !!logTicker)}<span class="grow"></span>
      <button class="btn sm" data-act="readall" ${unread ? '' : 'disabled'}>${ic('check')}Mark all read</button>
      <a class="btn sm" href="${esc(api.csv(logDays, logTicker, logQuery))}" download title="${logTotal > CSV_ROWS ? `The newest ${CSV_ROWS.toLocaleString('en-US')} firings of the period` : 'The firings of the period, as filtered'}">${ic('down')}Export CSV${logTotal > CSV_ROWS ? ` (newest ${CSV_ROWS.toLocaleString('en-US')})` : ''}</a></div>`;
    // an unread firing: a blue dot and its name bold; Sent: the channels that went as icons, what did not as pills
    const sent = (e: AlertEvent) => { const p = M.sentParts(e.sent); return (via(p.went) + p.not.map(n => `<span class="pill${/failed|not sent/i.test(n) ? ' neg' : ''}">${esc(n)}</span>`).join('')) || '—' };
    // the user 2026-12-19 ("klik row alert ya maka otomatis akan mark alert as read"): a click on an unread firing marks it read
    const body = rows.map(e => `<tr data-ev="${e.event_id}" class="${e.read_at ? 'read' : 'unread'}"${e.read_at ? '' : ' tabindex="0" title="Click to mark as read"'}><td class="l mono"><span class="ud${e.read_at ? ' read' : ''}"${e.read_at ? '' : ' title="Not read yet"'}></span>${esc(M.whenWords(e.fired_at))}</td>
      <td class="l"><span class="nm">${esc(e.alert_name)}</span></td><td class="l stk"><span class="stkw">${logo(e.ticker)}<b>${esc((e.values as { pair?: string } | undefined)?.pair ?? codeText(e.ticker))}</b></span></td>
      <td class="l msg">${esc(e.message)}</td><td class="l mono">${esc(M.dataOf(e))}</td><td class="l sent">${sent(e)}</td></tr>`).join('');
    const none = `<tr class="norow"><td colspan="6" class="empty">${q || logTicker ? 'No firing matches the search.' : `No alert fired ${logDays === 1 ? 'today' : `in ${logDays === 90 ? 'the 90 days kept' : `${logDays} days`}`}.`}</td></tr>`;
    const mk = logDir < 0 ? '▼' : '▲';
    return `<div class="card tcard">${flt}<div class="tbl-wrap"><table class="tbl o1"><thead><tr><th class="l sort on" data-act="logsort" tabindex="0" aria-sort="${logDir < 0 ? 'descending' : 'ascending'}"><span class="thl">Time (WIB)<span class="arr">${mk}</span></span></th><th class="l">Alert</th><th class="l">Ticker</th><th class="l">Message</th><th class="l">Data of</th><th class="l">Sent</th></tr></thead>
      <tbody>${rows.length ? body : none}</tbody></table></div><div class="lgd"><span>${rows.length} of ${logTicker || q ? `${events.length} loaded` : logTotal} ${logDays === 1 ? 'today' : `in ${logDays === 90 ? '90 days' : `${logDays} days`}`}${DOT}the log is kept for 90 days</span><span class="sp"></span>${logMore ? '<button class="btn sm" data-act="logmore">Show older</button>' : ''}</div></div>${PNOTE}`;
  }
  function render() {
    closeMenu();
    PAGE.removeAttribute('aria-busy');
    if (failed && !alerts.length) {
      PAGE.innerHTML = head() + `<div class="card empty"><strong>The alerts could not be shown</strong>${esc(failed)}<div class="row" style="justify-content:center;margin-top:12px"><button class="btn sm" data-act="retry">Try again</button></div></div>`;
      return;
    }
    const focus = document.activeElement instanceof HTMLInputElement && /^(query|logquery)$/.test(document.activeElement.dataset.act || '') ? document.activeElement.dataset.act : null;
    const staleBar = stale ? `<div class="stale" role="status">${ic('info')}<span>${esc(stale)}</span><button class="btn sm" data-act="retry">Try again</button></div>` : '';
    PAGE.innerHTML = head() + tabs() + staleBar + (tab === 'alerts' ? alertsView() : logView());
    if (focus) { const q = PAGE.querySelector<HTMLInputElement>(`[data-act=${focus}]`); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length) } }
  }

  /* ---------- menu ---------- */
  let MENU: HTMLElement | null = null;
  function closeMenu() { MENU?.remove(); MENU = null; PAGE.querySelectorAll('[aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false')) }
  /** a menu under its button (right-aligned when `right`), keyboard as the Watchlist page's: arrows, Esc back to the button */
  function placeMenu(m: HTMLElement, btn: HTMLElement, right: boolean) {
    document.body.appendChild(m); MENU = m; btn.setAttribute('aria-expanded', 'true');
    const r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, right ? r.right - w : r.left))}px`;
    m.style.top = `${r.bottom + 4 + h > innerHeight - 8 ? Math.max(8, r.top - h - 4) : r.bottom + 4}px`;
    ((m.querySelector('[aria-checked="true"]') ?? m.querySelector('button')) as HTMLElement | null)?.focus();
    m.addEventListener('keydown', e => {
      const items = [...m.querySelectorAll<HTMLElement>('button')], i = items.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(); btn.focus() }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus() }
    });
  }
  /** a filter's choices (UD343): "All …" first, then each value; the one in use is marked */
  function openChoices(btn: HTMLElement, options: string[], value: string, all: string, set: (v: string) => void) {
    closeMenu();
    const m = document.createElement('div'); m.className = 'pop'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', all);
    m.innerHTML = ['', ...options].map(v => `<button class="menu-item" role="menuitemradio" aria-checked="${v === value}" data-v="${esc(v)}">${v === value ? ic('check') : '<span class="ic-sp"></span>'}${esc(v || all)}</button>`).join('');
    placeMenu(m, btn, false);
    m.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-v]'); if (!b) return; closeMenu(); set(b.dataset.v || ''); render();
      (PAGE.querySelector(`[data-act=dd][data-v="${btn.dataset.v}"]`) as HTMLElement | null)?.focus() };
  }
  function openMenu(btn: HTMLElement, a: Alert) {
    closeMenu();
    // UD343 (ALERTS_PAGE_MOCKUP "Keadaan lain"): the alert's name heads its menu; each action with its icon
    const m = document.createElement('div'); m.className = 'pop'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', `Actions for ${a.name}`);
    const on = a.status === 'active';
    m.innerHTML = `<div class="menu-title">${esc(a.name)}</div>` + [['open', 'Open chart', 'terminal'], ['edit', 'Edit…', 'edit'], ['dup', 'Duplicate', 'copy'],
      on ? ['pause', 'Pause', 'pause'] : M.expiredNow(a) ? ['edit', 'Edit expiry…', 'edit'] : ['resume', a.status === 'paused' ? 'Resume' : 'Restart', 'play'], ['del', 'Delete…', 'trash']]
      .map(([k, l, i]) => `<button class="menu-item${k === 'del' ? ' danger' : ''}" role="menuitem" data-mact="${k}">${ic(i)}${l}</button>`).join('');
    placeMenu(m, btn, true);
    m.onclick = async e => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-mact]')?.dataset.mact; if (!k) return;
      closeMenu();
      if (k === 'open') openAlert(a);
      else if (k === 'edit') openTerminal(a.ticker, a.timeframe, a.alert_id);
      else if (k === 'dup') {
        // ERRORS P-06: a copy of an alert whose expiry has passed is made without it (a past expiry is refused), and says so
        const past = !!a.expires_at && Date.parse(a.expires_at) <= Date.now();
        await act(() => api.create(past ? { ...a, expires_at: null } : a, M.copyName(a.name)).then(() => undefined), `Duplicated ${esc(a.name)}${past ? ' without its past expiry' : ''}`);
      }
      else if (k === 'pause') await act(() => api.patch(a, { status: 'paused' }).then(() => undefined), `Paused ${esc(a.name)}`);
      else if (k === 'resume') await act(() => api.patch(a, { status: 'active' }).then(() => undefined), `${esc(a.name)} is on again`);
      else if (k === 'del') confirmDelete([a]);
    };
  }
  async function act(fn: () => Promise<void>, done: string | (() => string), undo?: () => void) {
    try { await fn(); await reload(); toast(typeof done === 'function' ? done() : done, undo) }
    // ERRORS P2-06: refused (changed or deleted elsewhere): the list is read again, so the next try acts on what is there
    catch (e) { toast(esc(msg(e, 'Not changed. Try again in a minute.'))); await reload() }
  }

  /* ---------- dialogs ---------- */
  function dialog(label: string, inner: string, onReady: (box: HTMLElement, close: () => void) => void, onClose?: () => void) {
    const back = document.createElement('div'); back.className = 'backdrop'; const opener = document.activeElement as HTMLElement | null;
    back.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-label="${esc(label)}">${inner}</div>`;
    document.body.appendChild(back);
    const box = back.firstElementChild as HTMLElement;
    const close = () => { back.remove(); removeEventListener('keydown', key, true); onClose?.(); opener?.focus?.() };
    const key = (e: KeyboardEvent) => {
      if ([...document.querySelectorAll('.backdrop')].pop() !== back) return;      // a window over this one has the keys
      if (e.key === 'Escape') { e.stopImmediatePropagation(); close() }
      if (e.key === 'Tab') { const f = [...box.querySelectorAll<HTMLElement>('button, input, select, a[href]')].filter(x => !x.hasAttribute('disabled')); if (!f.length) return;
        const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() } }
    };
    addEventListener('keydown', key, true);
    back.addEventListener('mousedown', e => { if (e.target === back) close() });
    box.querySelectorAll<HTMLElement>('[data-close]').forEach(b => b.onclick = close);
    onReady(box, close);
    if (matchMedia('(pointer: fine)').matches) (box.querySelector('[data-first]') as HTMLElement | null)?.focus();
  }
  function confirmDelete(list: Alert[]) {
    const names = list.slice(0, 3).map(a => a.name).join(', ') + (list.length > 3 ? ` and ${list.length - 3} more` : '');
    const drawn = list.filter(a => M.kindOf(a) === 'Drawing');
    // UD343 (ALERTS_PAGE_MOCKUP "Keadaan lain"): the names and that the log stays under the title; what happens to a drawing in
    // the body ("The drawing of “ANTM trend line break” stays on the chart without its alert.")
    const drawnWords = drawn.length === 1 ? `The drawing of “${esc(drawn[0].name)}” stays on the chart without its alert.`
      : drawn.length > 1 ? `The drawings of ${drawn.length} of them stay on the chart without their alerts.` : '';
    dialog(`Delete ${list.length === 1 ? 'alert' : `${list.length} alerts`}`, `<div class="dialog-head"><strong>Delete ${list.length === 1 ? `“${esc(list[0].name)}”` : `${list.length} alerts`}?</strong>
      <span class="note">${esc(names)}. ${list.length === 1 ? 'Its log stays.' : 'Their log stays.'}</span></div>
      ${drawnWords ? `<div class="dialog-body dmsg">${drawnWords}</div>` : ''}
      <div class="dialog-foot"><button class="btn" data-close data-first>Cancel</button><button class="btn danger" data-ok>Delete ${list.length === 1 ? 'alert' : `${list.length} alerts`}</button></div>`,
      (box, close) => { (box.querySelector('[data-ok]') as HTMLElement).onclick = async () => {
        close(); const ids = list.map(a => a.alert_id);
        await act(() => (ids.length === 1 ? api.remove(ids[0]) : api.bulk('delete', ids).then(() => undefined)), `Deleted ${list.length === 1 ? esc(list[0].name) : `${list.length} alerts`}`);
        ids.forEach(i => picked.delete(i));
      } });
  }
  /* the user 2026-12-18 ("ketika mengklik notification settings ... ada delay sekian milisecond sampai pop-up box keluar"):
     the window opened only after the settings were read from the server on the click. They are read with the page (load)
     and the window opens at once from them; a page whose settings could not be read reads them now (the one wait left). */
  async function settingsDialog() {
    let s: Settings = savedSettings ?? {};
    if (!savedSettings) {
      try { s = savedSettings = (await api.settings()).settings || {} } catch (e) { toast(esc(msg(e, 'The settings could not be read. Try again in a minute.'))); return }
    }
    const n = s.notify || { toast: true, browser: true, email: false, sound: null }, sc = s.schedule || { mode: '24/7' as const };
    const days = sc.days || [1, 2, 3, 4, 5], DAYN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const perm = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
    const permWords = perm === 'granted' ? 'Allowed in this browser' : perm === 'denied' ? 'Blocked in this browser: allow it in the browser’s site settings' : perm === 'unsupported' ? 'This browser shows no notifications' : 'Not asked yet';
    const chk = (k: string, l: string, v: boolean) => `<label class="ck"><input type="checkbox" data-n="${k}" ${v ? 'checked' : ''}>${l}</label>`;
    dialog('Notification settings', `<div class="dialog-head"><strong>Notification settings</strong><span class="note">The defaults of a new alert and when notifications may come. Alerts keep checking outside the schedule; what fires then is logged as Muted.</span></div>
      <div class="dialog-body">${telegram?.available ? '<fieldset class="fs" data-tg><legend>Telegram</legend><div data-tgbox></div></fieldset>' : ''}<fieldset class="fs"><legend>A new alert sends</legend>${chk('toast', 'A toast on the open EDGE page', n.toast)}${chk('browser', 'A browser notification', n.browser)}${chk('email', 'An email', n.email)}${telegram?.available ? '<label class="ck"><input type="checkbox" data-n="telegram"><span></span></label>' : ''}
        <label class="field"><span>Sound</span><select class="inp" data-n="sound"><option value="">None</option>${['chime', 'bell', 'pop'].map(x => `<option value="${x}"${n.sound === x ? ' selected' : ''}>${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select></label>
        <p class="muted perm">Browser notifications: ${esc(permWords)}${perm === 'default' ? ' <button type="button" class="btn sm" data-perm>Allow</button>' : ''}</p></fieldset>
      <fieldset class="fs"><legend>Schedule (Jakarta time)</legend><div class="seg" role="group" aria-label="Schedule">${[['24/7', '24/7'], ['market_hours', 'Market hours'], ['custom', 'Custom']].map(([v, l]) => `<button type="button" data-mode="${v}" class="${sc.mode === v ? 'on' : ''}" aria-pressed="${sc.mode === v}">${l}</button>`).join('')}</div>
        <div class="custom" ${sc.mode === 'custom' ? '' : 'hidden'}><div class="days">${DAYN.map((d, i) => `<label class="ck"><input type="checkbox" data-day="${i + 1}" ${days.includes(i + 1) ? 'checked' : ''}>${d}</label>`).join('')}</div>
        <label class="field"><span>From</span><input class="inp" type="time" data-from value="${esc(sc.from || '09:00')}"></label><label class="field"><span>To</span><input class="inp" type="time" data-to value="${esc(sc.to || '16:00')}"></label></div>
        <p class="muted err" role="alert" hidden></p></fieldset></div>
      <div class="dialog-foot"><button class="btn" data-close>Cancel</button><button class="btn primary" data-ok data-first>Save</button></div>`, (box, close) => {
      let mode = sc.mode;
      const failedWords = (e: unknown, other: string) => { const err = box.querySelector('.tgerr') as HTMLElement; err.hidden = false; err.textContent = msg(e, other) };
      /* EXEC-ALERT-TELEGRAM (ALERT_TELEGRAM_MOCKUP v1, box 3): the chat, its buttons (each acts at once, not on Save) and the
         choice of a new alert, drawn again when the chat is linked, tested or disconnected; the rest of the window stays */
      const tgPaint = () => {
        const at = box.querySelector<HTMLElement>('[data-tgbox]'), c = box.querySelector<HTMLInputElement>('[data-n="telegram"]'); if (!at || !c) return;
        const on = telegramOn(telegram), l = telegram?.link, off = alerts.filter(a => !a.notify.telegram).map(a => a.alert_id);
        at.innerHTML = `<div class="tgrow"><div class="who"><strong>${l ? esc(telegramWho(l)) : 'Not linked'}</strong><span class="${l && !on ? 'neg' : ''}">${on ? `Linked ${esc(linkedOn(l!.linked_at))}` : l ? TELEGRAM_WORDS.blocked : 'Link your Telegram to get alerts on your phone.'}</span></div>
          <div class="acts">${on ? '<button type="button" class="btn sm" data-tg-act="test">Send test</button>' : `<button type="button" class="btn sm" data-tg-act="link">${l ? 'Link again' : 'Link Telegram'}</button>`}${l ? '<button type="button" class="btn sm danger" data-tg-act="off">Disconnect</button>' : ''}</div></div>
          ${on && off.length ? `<button type="button" class="btn sm tgall" data-tg-act="all">Turn on for all my alerts (${off.length})</button>` : ''}<p class="tgerr" role="alert" hidden></p>`;
        c.disabled = !on; c.checked = on && c.dataset.off !== '1';
        (c.nextElementSibling as HTMLElement).textContent = on ? 'A Telegram message' : 'A Telegram message (link your Telegram first)';
        at.querySelectorAll<HTMLButtonElement>('[data-tg-act]').forEach(b => b.onclick = async () => {
          const what = b.dataset.tgAct;
          if (what === 'link') { tgLink(t => { if (s.notify && justLinked(telegram, t)) s.notify.telegram = true; telegram = t; c.dataset.off = ''; tgPaint(); toast('Telegram is linked') }, e => failedWords(e, 'Telegram cannot be linked right now. Try again in a minute.')); return }
          b.disabled = true;
          try {
            if (what === 'test') { await api.telegramTest(); toast('Test sent to Telegram') }
            else if (what === 'off') { telegram = await api.telegramOff(); toast('Telegram is disconnected') }
            else { const k = (await api.bulk('telegram_on', off)).changed; await load(); render(); toast(`Telegram is on for ${k} alert${k === 1 ? '' : 's'}`) }
            tgPaint();
          } catch (e) {
            if (e instanceof AlertsError && e.code.startsWith('TELEGRAM_')) { try { telegram = await api.telegram() } catch { /* the last reading stays */ } }
            tgPaint(); failedWords(e, 'That did not work. Try again in a minute.');
          }
        });
      };
      const tgc = box.querySelector<HTMLInputElement>('[data-n="telegram"]');
      if (tgc) { tgc.dataset.off = telegramDefault({ available: true, link: { name: '', username: null, status: 'linked', linked_at: '' } }, s.notify?.telegram) ? '' : '1'; tgc.onchange = () => { tgc.dataset.off = tgc.checked ? '' : '1' } }
      tgPaint();
      // as it is now (the bot may be blocked or stopped in Telegram since the page was read)
      if (tgc) api.telegram().then(t => { if (box.isConnected && JSON.stringify(t) !== JSON.stringify(telegram)) { telegram = t; tgPaint() } }, () => {});
      box.querySelectorAll<HTMLElement>('[data-mode]').forEach(b => b.onclick = () => { mode = b.dataset.mode as typeof mode; box.querySelectorAll('[data-mode]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)) }); (box.querySelector('.custom') as HTMLElement).hidden = mode !== 'custom' });
      const permBtn = box.querySelector<HTMLElement>('[data-perm]');
      if (permBtn) permBtn.onclick = async () => { try { await Notification.requestPermission() } catch { /* refused */ } (permBtn.parentElement as HTMLElement).textContent = `Browser notifications: ${Notification.permission === 'granted' ? 'Allowed in this browser' : 'Blocked in this browser: allow it in the browser’s site settings'}` };
      (box.querySelector('[data-ok]') as HTMLElement).onclick = async () => {
        const get = (k: string) => (box.querySelector(`[data-n="${k}"]`) as HTMLInputElement);
        const notify = { toast: get('toast').checked, browser: get('browser').checked, email: get('email').checked,
          // not linked: the choice as it was saved (the link turns it on, app/telegram_alerts.py)
          ...(get('telegram') ? { telegram: telegramOn(telegram) ? get('telegram').checked : s.notify?.telegram === true } : s.notify?.telegram !== undefined ? { telegram: s.notify.telegram } : {}), sound: ((box.querySelector('[data-n="sound"]') as HTMLSelectElement).value || null) as Notify['sound'] };
        const schedule = mode === 'custom' ? { mode, days: [...box.querySelectorAll<HTMLInputElement>('[data-day]')].filter(x => x.checked).map(x => +x.dataset.day!),
          from: (box.querySelector('[data-from]') as HTMLInputElement).value, to: (box.querySelector('[data-to]') as HTMLInputElement).value } : { mode };
        try { savedSettings = (await api.putSettings({ notify, schedule } as Settings)).settings || { notify, schedule } as Settings; close(); toast('Notification settings saved') }
        catch (e) { const err = box.querySelector('.err') as HTMLElement; err.hidden = false; err.textContent = msg(e, 'Not saved. Try again in a minute.') }
      };
    });
  }

  /** the window that links a Telegram chat (shared/telegram-link.ts), over the settings window, which stays as it was */
  function tgLink(linked: (s: TelegramState) => void, failed: (e: unknown) => void) {
    let screen: LinkScreen | null = null;
    dialog('Link Telegram', `<div class="dialog-head"><strong>Link Telegram</strong></div><div class="dialog-body"></div>
      <div class="dialog-foot"><button class="btn" data-close>Cancel</button><button class="btn primary" data-ok data-first>Open Telegram</button></div>`, (box, close) => {
      const ok = box.querySelector('[data-ok]') as HTMLButtonElement;
      screen = linkScreen({ code: api.telegramLink, state: api.telegram, onPhase: p => { ok.textContent = phaseButton(p); ok.disabled = p === 'asking' },
        linked: s => { close(); linked(s) }, failed: e => { close(); failed(e) } });
      (box.querySelector('.dialog-body') as HTMLElement).append(screen.box); ok.onclick = () => screen?.main();
    }, () => screen?.stop());
  }

  /* ---------- events ---------- */
  PAGE.addEventListener('click', async e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'), row = (e.target as HTMLElement).closest<HTMLElement>('tr[data-id]');
    const a = row ? alerts.find(x => x.alert_id === row.dataset.id) : undefined;
    const act_ = el?.dataset.act;
    // a row opens its chart; ERRORS P2-07: not from its selection cell (a click beside the box ticks it) nor its ⋯ cell
    const cell = (e.target as HTMLElement).closest('td');
    if (!act_ && a && cell?.classList.contains('chk')) { picked.has(a.alert_id) ? picked.delete(a.alert_id) : picked.add(a.alert_id); render(); return }
    if (!act_ && a && cell?.classList.contains('act')) return;
    if (!act_ && a) { openAlert(a); return }
    // the Log: a click on an unread firing marks it read (the user 2026-12-19: "klik row alert ya maka otomatis akan mark alert
    // as read"); the count and the dot follow at once, the server's answer kept (a failure puts the row back and says so)
    const ev = (e.target as HTMLElement).closest<HTMLElement>('tr[data-ev].unread');
    if (!act_ && ev) { void readOne(+ev.dataset.ev!); return }
    switch (act_) {
      case 'tab': tab = el!.dataset.v as typeof tab; render(); break;
      case 'group': group = el!.dataset.v as typeof group; render(); break;
      case 'sort': sort = sortClick(sort, el!.dataset.k!, ['name', 'ticker', 'tf', 'trigger', 'status'].includes(el!.dataset.k!)); render(); break;
      case 'pick': if (a) { picked.has(a.alert_id) ? picked.delete(a.alert_id) : picked.add(a.alert_id); render() } break;
      case 'pickall': { const ids = shown().map(x => x.alert_id), all = ids.every(i => picked.has(i)); ids.forEach(i => all ? picked.delete(i) : picked.add(i)); render(); break }
      case 'unpick': picked.clear(); render(); break;
      case 'clear': group = 'all'; ticker = ''; kind = ''; query = ''; render(); break;
      case 'menu': if (a) { e.stopPropagation(); openMenu(el!, a) } break;
      case 'dd': {
        e.stopPropagation(); const v = el!.dataset.v;
        if (MENU && el!.getAttribute('aria-expanded') === 'true') { closeMenu(); break }
        if (v === 'ticker') openChoices(el!, tickersOf(alerts), ticker, 'All tickers', x => { ticker = x });
        else if (v === 'kind') openChoices(el!, M.KINDS.filter(k => k !== 'Futures' || alerts.some(a => M.kindOf(a) === k)), kind, 'All kinds', x => { kind = x as typeof kind });
        else if (v === 'logticker') openChoices(el!, tickersOf([...events, ...alerts]), logTicker, 'All tickers', x => { logTicker = x });   // ERRORS P2-04
        break;
      }
      case 'logsort': logDir = logDir < 0 ? 1 : -1; render(); break;
      case 'logmore': {
        // ERRORS P2-02: one read at a time (the button is off while it runs), its rows merged by event id
        if (logBusy) break;
        logBusy = true; el!.setAttribute('disabled', ''); el!.setAttribute('aria-busy', 'true');
        const oldest = events.reduce((m, x) => Math.min(m, x.event_id), Infinity), days = logDays;
        try {
          const g = await api.log(days, oldest);
          if (days === logDays) { const have = new Set(events.map(x => x.event_id)); events = [...events, ...g.events.filter(x => !have.has(x.event_id))]; logMore = !!g.more }
        } catch (err) { toast(esc(msg(err, 'The older rows could not be read. Try again in a minute.'))) }
        finally { logBusy = false; render() }
        break;
      }
      case 'bulk': {
        const ids = [...picked], list = alerts.filter(x => picked.has(x.alert_id)), v = el!.dataset.v as 'pause' | 'resume' | 'delete';
        if (v === 'delete') { confirmDelete(list); break }
        const before = list.filter(x => (v === 'pause' ? x.status === 'active' : x.status !== 'active')).map(x => x.alert_id);
        // the toast says what the server changed (P-05): an expired alert is not turned on again by Resume (it needs a later
        // expiry: Edit), so it is named apart
        const expired = v === 'resume' ? list.filter(x => M.expiredNow(x)).length : 0;
        let changed = 0;
        await act(async () => { changed = (await api.bulk(v, ids))?.changed ?? before.length },
          () => `${v === 'pause' ? 'Paused' : 'Turned on'} ${changed} alert${changed === 1 ? '' : 's'}${expired ? `${DOT}${expired} expired: Edit to give a later expiry` : ''}`,
          v === 'pause' && before.length ? () => { void act(() => api.bulk('resume', before).then(() => undefined), 'Turned on again') } : undefined);
        break;
      }
      case 'days': logDays = +el!.dataset.v!; await reload(); break;
      case 'readall': try { await api.read(); await reload() } catch (err) { toast(esc(msg(err, 'Not marked. Try again in a minute.'))) } break;
      case 'settings': void settingsDialog(); break;
      case 'new': openTerminal(lastSymbol() || alerts[0]?.ticker || 'IHSG', undefined, 'new'); break;     // ERRORS P-09: the chart last open
      case 'terminal': openTerminal(lastSymbol() || 'IHSG'); break;
      case 'retry': PAGE.setAttribute('aria-busy', 'true'); await reload(); break;
    }
  });
  async function readOne(id: number) {
    const ev = events.find(x => x.event_id === id);
    if (!ev || ev.read_at) return;
    ev.read_at = new Date().toISOString(); unread = Math.max(0, unread - 1); render();
    try { await api.read([id]) }
    catch (err) { ev.read_at = null; unread += 1; render(); toast(esc(msg(err, 'Not marked. Try again in a minute.'))) }
  }
  PAGE.addEventListener('keydown', e => { const ev = (e.target as HTMLElement).closest<HTMLElement>('tr[data-ev].unread');
    if (ev && (e.key === 'Enter' || e.key === ' ') && e.target === ev) { e.preventDefault(); void readOne(+ev.dataset.ev!) } });
  PAGE.addEventListener('input', e => { const el = e.target as HTMLInputElement;
    if (el.dataset.act === 'query') { query = el.value; render() } else if (el.dataset.act === 'logquery') { logQuery = el.value; render() } });
  PAGE.addEventListener('keydown', e => { const th = (e.target as HTMLElement).closest<HTMLElement>('th[data-act=sort], th[data-act=logsort]'); if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); th.click() } });
  // UD343 (ALERTS_PAGE_MOCKUP): Alt+A is New alert, as in the Terminal (the key's place, so Option+A on a Mac works too)
  addEventListener('keydown', e => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.code !== 'KeyA' || document.querySelector('.backdrop')) return;
    e.preventDefault(); closeMenu(); openTerminal(lastSymbol() || alerts[0]?.ticker || 'IHSG', undefined, 'new');
  });
  PAGE.addEventListener('error', e => { const img = e.target; if (img instanceof HTMLImageElement && img.dataset.t) { failedLogos.add(img.dataset.t); img.replaceWith(Object.assign(document.createElement('span'), { className: 'lg mono', textContent: img.dataset.t.slice(0, 2) })) } }, true);
  document.addEventListener('click', e => { if (MENU && !MENU.contains(e.target as Node)) closeMenu() });
  function lastSymbol() { try { return localStorage.getItem('ml.symbol') } catch { return null } }

  /* the list and the log again every 60 s while the page is seen (a firing comes from the alert worker at any time) */
  everySeen(60_000, () => { if (!MENU && !document.querySelector('.backdrop')) void reload() });
  /* check round r2 P-03: EDGE hands each firing to its open pages (edge-app.js fired()), so the Log, the counts and a once
     alert's status follow the toast at once instead of at the next minute (a menu or a window open: the minute's reading) */
  let pushed = 0;
  if (window.parent !== window) addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== window.parent || e.data?.source !== 'edge' || e.data.type !== 'alert-fired') return;
    clearTimeout(pushed);
    pushed = window.setTimeout(() => { if (!MENU && !document.querySelector('.backdrop')) void reload() }, 400);
  });

  /* ERRORS M918 (TERMINAL_RIGHT_PANELS_MOCKUP section 3): the Terminal's Alerts panel opens this page at #log (Full log) or
     #settings (Notification settings…); the mark is read once from the address of the EDGE page around it and removed */
  function fromAddress() {
    let h = '';
    try { h = (top ?? window).location.hash } catch { return }
    if (h !== '#log' && h !== '#settings') return;
    try { const t = top ?? window; t.history.replaceState(t.history.state, '', t.location.pathname + t.location.search) } catch { /* not ours */ }
    if (h === '#log') { tab = 'log'; render() } else void settingsDialog();
  }
  return { async boot() { await reload(); fromAddress() }, rerender: () => render() };
}
