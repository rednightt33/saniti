/* EXEC-TERMINAL-ALERTS A8 (the user 2026-12-17: "alert own page"; ALERTS_PAGE_MOCKUP.html, "Sudah OK"): every alert of the
   account (made in the Terminal), its log and the notification settings.
   - Alerts tab: Status (All / Active / Triggered / Paused / Stopped with their counts), ticker, kind (Price, Indicator,
     Alpha, Flow, Drawing) and a search; a 36 px table, Last triggered ▼ first, every header sortable (T9, multiple);
     ticking rows shows the bulk bar (Pause, Resume, Delete with a confirm naming them, Clear selection); a row opens the
     Terminal at its ticker and interval; ⋯ per row: Open chart, Edit (the Terminal's dialog), Duplicate, Pause / Resume,
     Delete. The foot says the plan's use ("9 of 25 alerts used").
   - Log tab: Today / 7D / 30D / All (the 90 days kept), ticker, Mark all read, Export CSV; time (WIB), alert, ticker,
     message, the data it read, what was sent.
   - Notification settings: the defaults of a new alert and the schedule (24/7, market hours, custom days and hours);
     browser notifications asked for here (a click).
   The page writes nothing it did not read: Edit and New open the Terminal's dialog (one dialog), through the session key
   edge-alert-open the Terminal reads once (shared/edge-session.ts STORAGE). */
import { sortClick, sortMark, sortNote, orderRows, type SortKey } from '../../shared/table-sort.ts';
import { cachedIssuerLogos, issuerLogoIcon } from '../../shared/issuer-logos.ts';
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
  let alerts: Alert[] = [], limits: Limits | null = null, events: AlertEvent[] = [], unread = 0, failed: string | null = null;
  let tab: 'alerts' | 'log' = 'alerts', group: M.Group | 'all' = 'all', ticker = '', kind: M.Kind | '' = '', query = '';
  let logDays = 7, logTicker = '';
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
    try { parent.postMessage({ type: 'edge-nav', route: 'terminal' }, location.origin) } catch { /* not framed */ }
    if (parent === window) toast(`${esc(t)} is set for the Terminal. Open the Terminal page to see it.`);
  }

  /* ---------- data ---------- */
  async function load() {
    try {
      const [l, g] = await Promise.all([api.list(), api.log(logDays)]);
      alerts = l.alerts; limits = l.limits; events = g.events; unread = g.unread; failed = null;
    } catch (e) { failed = msg(e, 'The alerts could not be read. Try again in a minute.') }
    for (const id of [...picked]) if (!alerts.some(a => a.alert_id === id)) picked.delete(id);
  }
  async function reload() { await load(); render() }

  /* ---------- the parts ---------- */
  const logo = (t: string) => {
    const src = issuerLogoIcon(t, logos, failedLogos);
    return src ? `<img class="lg" src="${esc(src)}" alt="" width="18" height="18" data-t="${esc(t)}">` : `<span class="lg mono" aria-hidden="true">${esc(t.slice(0, 2))}</span>`;
  };
  const sends = (a: Alert) => (['toast', 'browser', 'sound', 'email'] as const).filter(k => k === 'sound' ? !!a.notify.sound : a.notify[k])
    .map(k => `<span class="snd" title="${k === 'sound' ? `Sound: ${esc(a.notify.sound)}` : k[0].toUpperCase() + k.slice(1)}">${ic(k === 'toast' ? 'toast' : k === 'browser' ? 'browser' : k === 'sound' ? 'sound' : 'mail')}</span>`).join('');
  const statusPill = (a: Alert) => `<span class="pill ${a.status === 'active' ? 'pos' : a.status === 'paused' ? '' : 'warn'}">${M.STATUS_WORDS[a.status]}</span>`;

  function head() {
    return `<header class="head wlh"><div><h1>Alerts</h1><p class="muted">Every alert on your account: what it watches, whether it is on, and what it sent.</p></div>
      <div class="actions"><span class="pill pos" title="Price alerts read the live prices, about 10 minutes behind the exchange; Flow alerts read the published broker data"><span class="dot"></span>Live prices · about 10 min delayed</span>
      <button class="btn" data-act="settings" type="button">${ic('gear')}Notification settings</button>
      <button class="btn primary" data-act="new" type="button" title="Make an alert on a chart in the Terminal">${ic('plus')}New alert</button></div></header>`;
  }
  function tabs() {
    return `<div class="tabs" role="tablist" aria-label="Alerts and log">
      <button role="tab" data-act="tab" data-v="alerts" aria-selected="${tab === 'alerts'}" class="${tab === 'alerts' ? 'on' : ''}">Alerts<span class="cnt">${alerts.length}</span></button>
      <button role="tab" data-act="tab" data-v="log" aria-selected="${tab === 'log'}" class="${tab === 'log' ? 'on' : ''}">Log<span class="cnt">${events.length}</span>${unread ? `<span class="pill neg newn">${unread} new</span>` : ''}</button></div>`;
  }
  const tickersOf = (xs: { ticker: string }[]) => [...new Set(xs.map(x => x.ticker))].sort();
  const shown = () => alerts.filter(a => (group === 'all' || M.groupOf(a.status) === group) && (!ticker || a.ticker === ticker)
    && (!kind || M.kindOf(a) === kind) && (!query || `${a.name} ${a.ticker}`.toLowerCase().includes(query.toLowerCase())));
  const LABEL: Record<string, string> = { name: 'Alert', ticker: 'Ticker', tf: 'Interval', trigger: 'Trigger', status: 'Status', last: 'Last triggered', exp: 'Expires' };
  const valueOf = (a: Alert, k: string): string | number => k === 'name' ? a.name.toLowerCase() : k === 'ticker' ? a.ticker : k === 'tf' ? a.timeframe
    : k === 'trigger' ? a.trigger : k === 'status' ? a.status : k === 'last' ? (a.last_fired_at ? Date.parse(a.last_fired_at) : -Infinity)
    : (a.expires_at ? Date.parse(a.expires_at) : Infinity);
  const th = (k: string, l = '') => { const mk = sortMark(sort, k);
    return `<th class="sort ${l}${mk ? ' on' : ''}" data-act="sort" data-k="${k}" tabindex="0" aria-sort="${mk ? (mk.includes('▲') ? 'ascending' : 'descending') : 'none'}"><span class="thl">${LABEL[k]}${mk ? `<span class="arr">${mk}</span>` : ''}</span></th>` };

  function alertsView() {
    if (!alerts.length) return `<div class="card empty"><strong>No alerts yet</strong>Make one on a chart: right-click a drawing or an indicator, or press Alt + A in the Terminal.
      <div class="row" style="justify-content:center;margin-top:12px"><button class="btn sm" data-act="terminal">Open Terminal</button><button class="btn sm primary" data-act="new">${ic('plus')}New alert</button></div></div>`;
    const c = M.counts(alerts), rows = orderRows(shown(), sort, (x, y, key) => { const a = valueOf(x, key.k), b = valueOf(y, key.k); return (a < b ? -1 : a > b ? 1 : 0) * key.dir });
    const sel = rows.filter(a => picked.has(a.alert_id));
    const bulk = picked.size ? `<div class="bulk card" role="region" aria-label="Selected alerts"><b>${picked.size} selected</b>
      <button class="btn sm" data-act="bulk" data-v="pause">Pause</button><button class="btn sm" data-act="bulk" data-v="resume">Resume</button>
      <button class="btn sm danger" data-act="bulk" data-v="delete">Delete</button><button class="btn sm ghost" data-act="unpick">Clear selection</button></div>` : '';
    const bar = `<div class="bar1"><div class="seg" role="group" aria-label="Status">${M.GROUPS.map(([g, l]) => `<button type="button" data-act="group" data-v="${g}" class="${group === g ? 'on' : ''}" aria-pressed="${group === g}">${l} <span class="muted">${c[g]}</span></button>`).join('')}</div>
      <select class="inp sm" data-act="ticker" aria-label="Ticker"><option value="">All tickers</option>${tickersOf(alerts).map(t => `<option${t === ticker ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <select class="inp sm" data-act="kind" aria-label="Kind"><option value="">All kinds</option>${M.KINDS.map(k => `<option${k === kind ? ' selected' : ''}>${k}</option>`).join('')}</select>
      <span class="sp"></span><label class="srch">${ic('search')}<input class="inp sm" data-act="query" type="search" placeholder="Search alerts" aria-label="Search alerts" value="${esc(query)}"></label></div>`;
    const all = rows.length > 0 && sel.length === rows.length;
    const body = rows.map(a => `<tr data-id="${esc(a.alert_id)}" class="${picked.has(a.alert_id) ? 'on' : ''}">
      <td class="chk"><input type="checkbox" data-act="pick" aria-label="Select ${esc(a.name)}" ${picked.has(a.alert_id) ? 'checked' : ''}></td>
      <td class="l nm"><b>${esc(a.name)}</b><span class="sub">${esc(M.watches(a))}</span></td>
      <td class="l stk"><span class="stkw">${logo(a.ticker)}<b>${esc(a.ticker)}</b></span></td><td class="l">${esc(M.intervalWords(a.timeframe))}</td>
      <td class="l">${esc(M.TRIGGER_WORDS[a.trigger])}</td><td class="l snds">${sends(a) || '—'}</td><td class="l">${statusPill(a)}</td>
      <td class="l">${esc(M.whenWords(a.last_fired_at))}</td><td class="l">${esc(M.dateWords(a.expires_at))}</td>
      <td class="act"><button class="iconbtn sm" data-act="menu" aria-label="Actions for ${esc(a.name)}" aria-haspopup="menu">${ic('more')}</button></td></tr>`).join('');
    const none = `<tr class="norow"><td colspan="10" class="empty">No alert matches the filters. <button class="lnk" data-act="clear">Clear filters</button></td></tr>`;
    const used = limits && Number.isFinite(limits.alerts) && limits.alerts < 1e6 ? `${alerts.length} of ${limits.alerts} alerts used` : `${alerts.length} alerts`;
    return bar + bulk + `<div class="card tcard"><div class="tbl-wrap"><table class="tbl o1"><thead><tr>
      <th class="chk"><input type="checkbox" data-act="pickall" aria-label="Select every alert shown" ${all ? 'checked' : ''}></th>${th('name', 'l')}${th('ticker', 'l')}${th('tf', 'l')}${th('trigger', 'l')}
      <th class="l">Sends</th>${th('status', 'l')}${th('last', 'l')}${th('exp', 'l')}<th class="act"></th></tr></thead><tbody>${rows.length ? body : none}</tbody></table></div>
      <div class="lgd"><span>Showing ${rows.length} of ${alerts.length}${sort.length ? DOT + esc(sortNote(sort, k => LABEL[k] || k) || `sorted by ${LABEL[sort[0].k]} ${sort[0].dir < 0 ? '▼' : '▲'}`) : ''}</span><span class="sp"></span><span>${used}</span></div></div>
      <p class="muted note">Alerts made on a chart drawing follow the drawing; open the chart to move it. Removing the drawing removes its alert.</p>`;
  }
  function logView() {
    const rows = events.filter(e => !logTicker || e.ticker === logTicker);
    const bar = `<div class="bar1"><div class="seg" role="group" aria-label="Period">${LOG_DAYS.map(([d, l]) => `<button type="button" data-act="days" data-v="${d}" class="${logDays === d ? 'on' : ''}" aria-pressed="${logDays === d}">${l}</button>`).join('')}</div>
      <select class="inp sm" data-act="logticker" aria-label="Ticker"><option value="">All tickers</option>${tickersOf(events).map(t => `<option${t === logTicker ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <span class="sp"></span><button class="btn sm" data-act="readall" ${unread ? '' : 'disabled'}>${ic('check')}Mark all read</button>
      <a class="btn sm" href="${esc(api.csv(logDays))}" download>${ic('down')}Export CSV</a></div>`;
    const body = rows.map(e => `<tr data-ev="${e.event_id}" class="${e.read_at ? '' : 'unread'}"><td class="l">${esc(M.whenWords(e.fired_at))}</td>
      <td class="l nm"><b>${esc(e.alert_name)}</b></td><td class="l stk"><span class="stkw">${logo(e.ticker)}<b>${esc(e.ticker)}</b></span></td>
      <td class="l msg">${esc(e.message)}</td><td class="l">${esc(M.dataOf(e))}</td><td class="l">${esc(M.sentWords(e.sent))}</td></tr>`).join('');
    const none = `<tr class="norow"><td colspan="6" class="empty">No alert fired ${logDays === 1 ? 'today' : `in ${logDays === 90 ? 'the 90 days kept' : `${logDays} days`}`}.</td></tr>`;
    return bar + `<div class="card tcard"><div class="tbl-wrap"><table class="tbl o1"><thead><tr><th class="l">Time (WIB)</th><th class="l">Alert</th><th class="l">Ticker</th><th class="l">Message</th><th class="l">Data of</th><th class="l">Sent</th></tr></thead>
      <tbody>${rows.length ? body : none}</tbody></table></div><div class="lgd"><span>${rows.length} of ${events.length} in ${logDays === 1 ? 'today' : logDays === 90 ? '90 days' : `${logDays} days`}${DOT}the log is kept for 90 days</span></div></div>`;
  }
  function render() {
    closeMenu();
    PAGE.removeAttribute('aria-busy');
    if (failed && !alerts.length) {
      PAGE.innerHTML = head() + `<div class="card empty"><strong>The alerts could not be shown</strong>${esc(failed)}<div class="row" style="justify-content:center;margin-top:12px"><button class="btn sm" data-act="retry">Try again</button></div></div>`;
      return;
    }
    const focus = document.activeElement instanceof HTMLInputElement && document.activeElement.dataset.act === 'query';
    PAGE.innerHTML = head() + tabs() + (tab === 'alerts' ? alertsView() : logView());
    if (focus) { const q = PAGE.querySelector<HTMLInputElement>('[data-act=query]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length) } }
  }

  /* ---------- menu ---------- */
  let MENU: HTMLElement | null = null;
  function closeMenu() { MENU?.remove(); MENU = null }
  function openMenu(btn: HTMLElement, a: Alert) {
    closeMenu();
    const m = document.createElement('div'); m.className = 'pop'; m.setAttribute('role', 'menu');
    const on = a.status === 'active';
    m.innerHTML = [['open', 'Open chart'], ['edit', 'Edit…'], ['dup', 'Duplicate'], [on ? 'pause' : 'resume', on ? 'Pause' : a.status === 'paused' ? 'Resume' : 'Restart'], ['del', 'Delete…']]
      .map(([k, l]) => `<button class="menu-item" role="menuitem" data-mact="${k}"${k === 'del' ? ' style="color:var(--red)"' : ''}>${l}</button>`).join('');
    document.body.appendChild(m); MENU = m;
    const r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`;
    m.style.top = `${r.bottom + 4 + h > innerHeight - 8 ? Math.max(8, r.top - h - 4) : r.bottom + 4}px`;
    (m.querySelector('button') as HTMLElement)?.focus();
    m.onclick = async e => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-mact]')?.dataset.mact; if (!k) return;
      closeMenu();
      if (k === 'open') openTerminal(a.ticker, a.timeframe);
      else if (k === 'edit') openTerminal(a.ticker, a.timeframe, a.alert_id);
      else if (k === 'dup') await act(() => api.create(a, `${a.name} (copy)`).then(() => undefined), `Duplicated ${esc(a.name)}`);
      else if (k === 'pause') await act(() => api.patch(a, { status: 'paused' }).then(() => undefined), `Paused ${esc(a.name)}`);
      else if (k === 'resume') await act(() => api.patch(a, { status: 'active' }).then(() => undefined), `${esc(a.name)} is on again`);
      else if (k === 'del') confirmDelete([a]);
    };
    m.onkeydown = e => {
      const items = [...m.querySelectorAll<HTMLElement>('button')], i = items.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'Escape') { closeMenu(); btn.focus() }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus() }
    };
  }
  async function act(fn: () => Promise<void>, done: string, undo?: () => void) {
    try { await fn(); await reload(); toast(done, undo) } catch (e) { toast(esc(msg(e, 'Not changed. Try again in a minute.'))) }
  }

  /* ---------- dialogs ---------- */
  function dialog(label: string, inner: string, onReady: (box: HTMLElement, close: () => void) => void) {
    const back = document.createElement('div'); back.className = 'backdrop'; const opener = document.activeElement as HTMLElement | null;
    back.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-label="${esc(label)}">${inner}</div>`;
    document.body.appendChild(back);
    const box = back.firstElementChild as HTMLElement;
    const close = () => { back.remove(); removeEventListener('keydown', key, true); opener?.focus?.() };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close() }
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
    dialog(`Delete ${list.length === 1 ? 'alert' : `${list.length} alerts`}`, `<div class="dialog-head"><strong>Delete ${list.length === 1 ? `“${esc(list[0].name)}”` : `${list.length} alerts`}?</strong>
      <span class="note">${esc(names)}. Their log stays.${drawn.length ? ` The drawing${drawn.length > 1 ? 's stay' : ' stays'} on the chart without ${drawn.length > 1 ? 'their alerts' : 'its alert'}.` : ''}</span></div>
      <div class="dialog-foot"><button class="btn" data-close data-first>Cancel</button><button class="btn danger" data-ok>Delete ${list.length === 1 ? 'alert' : `${list.length} alerts`}</button></div>`,
      (box, close) => { (box.querySelector('[data-ok]') as HTMLElement).onclick = async () => {
        close(); const ids = list.map(a => a.alert_id);
        await act(() => (ids.length === 1 ? api.remove(ids[0]) : api.bulk('delete', ids).then(() => undefined)), `Deleted ${list.length === 1 ? esc(list[0].name) : `${list.length} alerts`}`);
        ids.forEach(i => picked.delete(i));
      } });
  }
  async function settingsDialog() {
    let s: Settings = {};
    try { s = (await api.settings()).settings || {} } catch (e) { toast(esc(msg(e, 'The settings could not be read. Try again in a minute.'))); return }
    const n = s.notify || { toast: true, browser: true, email: false, sound: null }, sc = s.schedule || { mode: '24/7' as const };
    const days = sc.days || [1, 2, 3, 4, 5], DAYN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const perm = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
    const permWords = perm === 'granted' ? 'Allowed in this browser' : perm === 'denied' ? 'Blocked in this browser: allow it in the browser’s site settings' : perm === 'unsupported' ? 'This browser shows no notifications' : 'Not asked yet';
    const chk = (k: string, l: string, v: boolean) => `<label class="ck"><input type="checkbox" data-n="${k}" ${v ? 'checked' : ''}>${l}</label>`;
    dialog('Notification settings', `<div class="dialog-head"><strong>Notification settings</strong><span class="note">The defaults of a new alert and when notifications may come. Alerts keep checking outside the schedule; what fires then is logged as Muted.</span></div>
      <div class="dialog-body"><fieldset class="fs"><legend>A new alert sends</legend>${chk('toast', 'A toast on the open EDGE page', n.toast)}${chk('browser', 'A browser notification', n.browser)}${chk('email', 'An email', n.email)}
        <label class="field"><span>Sound</span><select class="inp" data-n="sound"><option value="">None</option>${['chime', 'bell', 'pop'].map(x => `<option value="${x}"${n.sound === x ? ' selected' : ''}>${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select></label>
        <p class="muted perm">Browser notifications: ${esc(permWords)}${perm === 'default' ? ' <button type="button" class="btn sm" data-perm>Allow</button>' : ''}</p></fieldset>
      <fieldset class="fs"><legend>Schedule (Jakarta time)</legend><div class="seg" role="group" aria-label="Schedule">${[['24/7', '24/7'], ['market_hours', 'Market hours'], ['custom', 'Custom']].map(([v, l]) => `<button type="button" data-mode="${v}" class="${sc.mode === v ? 'on' : ''}" aria-pressed="${sc.mode === v}">${l}</button>`).join('')}</div>
        <div class="custom" ${sc.mode === 'custom' ? '' : 'hidden'}><div class="days">${DAYN.map((d, i) => `<label class="ck"><input type="checkbox" data-day="${i + 1}" ${days.includes(i + 1) ? 'checked' : ''}>${d}</label>`).join('')}</div>
        <label class="field"><span>From</span><input class="inp" type="time" data-from value="${esc(sc.from || '09:00')}"></label><label class="field"><span>To</span><input class="inp" type="time" data-to value="${esc(sc.to || '16:00')}"></label></div>
        <p class="muted err" role="alert" hidden></p></fieldset></div>
      <div class="dialog-foot"><button class="btn" data-close>Cancel</button><button class="btn primary" data-ok data-first>Save</button></div>`, (box, close) => {
      let mode = sc.mode;
      box.querySelectorAll<HTMLElement>('[data-mode]').forEach(b => b.onclick = () => { mode = b.dataset.mode as typeof mode; box.querySelectorAll('[data-mode]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)) }); (box.querySelector('.custom') as HTMLElement).hidden = mode !== 'custom' });
      const permBtn = box.querySelector<HTMLElement>('[data-perm]');
      if (permBtn) permBtn.onclick = async () => { try { await Notification.requestPermission() } catch { /* refused */ } (permBtn.parentElement as HTMLElement).textContent = `Browser notifications: ${Notification.permission === 'granted' ? 'Allowed in this browser' : 'Blocked in this browser: allow it in the browser’s site settings'}` };
      (box.querySelector('[data-ok]') as HTMLElement).onclick = async () => {
        const get = (k: string) => (box.querySelector(`[data-n="${k}"]`) as HTMLInputElement);
        const notify = { toast: get('toast').checked, browser: get('browser').checked, email: get('email').checked, sound: ((box.querySelector('[data-n="sound"]') as HTMLSelectElement).value || null) as Notify['sound'] };
        const schedule = mode === 'custom' ? { mode, days: [...box.querySelectorAll<HTMLInputElement>('[data-day]')].filter(x => x.checked).map(x => +x.dataset.day!),
          from: (box.querySelector('[data-from]') as HTMLInputElement).value, to: (box.querySelector('[data-to]') as HTMLInputElement).value } : { mode };
        try { await api.putSettings({ notify, schedule } as Settings); close(); toast('Notification settings saved') }
        catch (e) { const err = box.querySelector('.err') as HTMLElement; err.hidden = false; err.textContent = msg(e, 'Not saved. Try again in a minute.') }
      };
    });
  }

  /* ---------- events ---------- */
  PAGE.addEventListener('click', async e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'), row = (e.target as HTMLElement).closest<HTMLElement>('tr[data-id]');
    const a = row ? alerts.find(x => x.alert_id === row.dataset.id) : undefined;
    const act_ = el?.dataset.act;
    if (!act_ && a) { openTerminal(a.ticker, a.timeframe); return }             // a row opens its chart
    switch (act_) {
      case 'tab': tab = el!.dataset.v as typeof tab; render(); break;
      case 'group': group = el!.dataset.v as typeof group; render(); break;
      case 'sort': sort = sortClick(sort, el!.dataset.k!, ['name', 'ticker', 'tf', 'trigger', 'status'].includes(el!.dataset.k!)); render(); break;
      case 'pick': if (a) { picked.has(a.alert_id) ? picked.delete(a.alert_id) : picked.add(a.alert_id); render() } break;
      case 'pickall': { const ids = shown().map(x => x.alert_id), all = ids.every(i => picked.has(i)); ids.forEach(i => all ? picked.delete(i) : picked.add(i)); render(); break }
      case 'unpick': picked.clear(); render(); break;
      case 'clear': group = 'all'; ticker = ''; kind = ''; query = ''; render(); break;
      case 'menu': if (a) { e.stopPropagation(); openMenu(el!, a) } break;
      case 'bulk': {
        const ids = [...picked], list = alerts.filter(x => picked.has(x.alert_id)), v = el!.dataset.v as 'pause' | 'resume' | 'delete';
        if (v === 'delete') { confirmDelete(list); break }
        const before = list.filter(x => (v === 'pause' ? x.status === 'active' : x.status !== 'active')).map(x => x.alert_id);
        await act(() => api.bulk(v, ids).then(() => undefined), `${v === 'pause' ? 'Paused' : 'Turned on'} ${before.length} alert${before.length === 1 ? '' : 's'}`,
          v === 'pause' && before.length ? () => { void act(() => api.bulk('resume', before).then(() => undefined), 'Turned on again') } : undefined);
        break;
      }
      case 'days': logDays = +el!.dataset.v!; await reload(); break;
      case 'readall': try { await api.read(); await reload() } catch (err) { toast(esc(msg(err, 'Not marked. Try again in a minute.'))) } break;
      case 'settings': void settingsDialog(); break;
      case 'new': openTerminal(alerts[0]?.ticker || lastSymbol() || 'IHSG', undefined, 'new'); break;
      case 'terminal': openTerminal(lastSymbol() || 'IHSG'); break;
      case 'retry': PAGE.setAttribute('aria-busy', 'true'); await reload(); break;
    }
  });
  PAGE.addEventListener('change', e => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    if (el.dataset.act === 'ticker') { ticker = el.value; render() }
    else if (el.dataset.act === 'kind') { kind = el.value as typeof kind; render() }
    else if (el.dataset.act === 'logticker') { logTicker = el.value; render() }
  });
  PAGE.addEventListener('input', e => { const el = e.target as HTMLInputElement; if (el.dataset.act === 'query') { query = el.value; render() } });
  PAGE.addEventListener('keydown', e => { const th = (e.target as HTMLElement).closest<HTMLElement>('th[data-act=sort]'); if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); th.click() } });
  PAGE.addEventListener('error', e => { const img = e.target; if (img instanceof HTMLImageElement && img.dataset.t) { failedLogos.add(img.dataset.t); img.replaceWith(Object.assign(document.createElement('span'), { className: 'lg mono', textContent: img.dataset.t.slice(0, 2) })) } }, true);
  document.addEventListener('click', e => { if (MENU && !MENU.contains(e.target as Node)) closeMenu() });
  function lastSymbol() { try { return localStorage.getItem('ml.symbol') } catch { return null } }

  /* the list and the log again every 60 s while the page is seen (a firing comes from the alert worker at any time) */
  let timer = 0;
  const tick = () => { clearTimeout(timer); timer = window.setTimeout(async () => { if (document.visibilityState === 'visible' && !MENU && !document.querySelector('.backdrop')) await reload(); tick() }, 60_000) };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !MENU && !document.querySelector('.backdrop')) void reload() });

  return { async boot() { await reload(); tick() }, rerender: () => render() };
}
