/* EXEC-TERMINAL-ALERTS A8: the Alerts page (apps/edge-bff/alerts, build it first: cd apps/edge-bff/alerts && npm run
   build) in Chromium on made-up alerts and a made-up log (no market data): every request is answered here, so no server
   runs. Checks, at 1440, 1152, 390 and 360 px and in the dark theme: no sideways scroll and no page error; the status
   counts; 36 px rows; ticking two rows shows the bulk bar and Delete asks with their names; a row's menu opens inside the
   window; the Log tab with its unread mark and the data dates; the notification settings dialog inside the window; and
   UD343 (the user 2026-12-17: "UD343 ikuti mockup untuk semua item"): the head's two data pills and New alert with Alt+A, the
   conditions in words under a name, a Flow alert's Daily, an expired alert's red pill, the note with its ⓘ, a filter as a
   button that opens its choices, the bulk bar's icons and Clear selection at the right, the delete confirm's sentence on a
   drawing, the row menu's title, and in the Log the blue unread dot, the channels as icons and the reasons as pills.
     node verification/terminal_api/alerts/page_check.mjs [OUT]
   Screenshots go to OUT (default: a new temporary folder). */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';

const require = createRequire(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'noop.js'));
const { chromium } = require('playwright');
const DIST = new URL('../../../apps/edge-bff/alerts/dist/', import.meta.url).pathname;
if (!existsSync(join(DIST, 'index.html'))) throw new Error('page_check: build the page first (cd apps/edge-bff/alerts && npm run build)');
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'alerts-page-'));
const failures = [], errors = [];
const check = (name, ok, got) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failures.push(`${name}: ${JSON.stringify(got)}`) };

const now = Date.now(), iso = ms => new Date(ms).toISOString();
const notify = { toast: true, browser: true, email: false, sound: 'chime' };
const mk = (id, name, ticker, tf, status, trig, cond, last, exp) => ({ alert_id: `a_${String(id).padStart(20, '0')}`, name, message: '{{ticker}}, {{interval}} at {{close}}',
  ticker, timeframe: tf, conditions: [cond], trigger: trig, expires_at: exp, notify, status, revision: 1, created_at: iso(now - 864e5), updated_at: iso(now - 864e5), last_fired_at: last });
const price = { kind: 'test', test: { kind: 'event', signal: { lhs: { kind: 'price', field: 'close' }, op: 'crosses', rhs: { value: 2548 } } } };
// the conditions as the Terminal writes them (terminal/src/app/alertModel.ts lineCondition, signalCondition)
const rsi = { kind: 'test', test: { kind: 'state', lhs: { kind: 'indicator', indicator: 'I13', output: 'rsi' }, op: 'gt', rhs: { value: 70 } } };
const alpha = { kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: { kind: 'indicator', indicator: 'I58', output: 'long' }, op: 'crosses_above', rhs: { value: 0.5 } } } };
const flow = { kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: { kind: 'flow', metric: 'FL34', output: 'value' }, op: 'crosses_above', rhs: { value: 12.7 } } } };
const drawing = { kind: 'drawing', subject: { kind: 'price', field: 'close' }, op: 'crosses', drawing: { set_id: 's', drawing_id: 'd' } };
const ALERTS = [
  { ...mk(1, 'AAAQ trend line break', 'AAAQ', '1D', 'active', 'bar', drawing, iso(now - 3600e3), null), drawing_kinds: { 's/d': 'trend-line' } },
  // the audit of 2026-12-30 (ERRORS M1767): one that is not being checked now, which the page called Active
  { ...mk(2, 'Alpha KAMA ENTER LONG', 'BBBQ', '1h', 'active', 'bar_close', alpha, iso(now - 7200e3), iso(now + 30 * 864e5)), not_checked: { why: 'live_stopped', since: '2026-12-30T03:05:00Z' } },
  mk(3, 'Institutional vs Retail Net Crossing Up 12.7%', 'AAAQ', '1D', 'active', 'bar', flow, iso(now - 9000e3), null),
  mk(4, 'RSI (14, close) Crossing 70', 'CCCQ', '1D', 'triggered', 'once', rsi, iso(now - 864e5), null),
  mk(5, 'Close Crossing 4,310', 'DDDQ', '15m', 'expired', 'bar', price, iso(now - 8 * 864e5), iso(now - 7 * 864e5)),
  mk(6, 'Close Crossing 1,050', 'EEEQ', '4h', 'paused', 'minute', price, null, null),
];
const EVENTS = [
  { event_id: 3, alert_id: ALERTS[0].alert_id, alert_name: ALERTS[0].name, ticker: 'AAAQ', timeframe: '1D', fired_at: iso(now - 3600e3), bar_time: '2026-12-17', data_date: null, late: false, data_words: '1D bar of Thu 17 Dec', message: 'Close 2,560 crossed the line at 2,548', sent: { toast: 'sent', browser: 'sent' }, read_at: null },
  { event_id: 2, alert_id: ALERTS[2].alert_id, alert_name: ALERTS[2].name, ticker: 'AAAQ', timeframe: '1D', fired_at: iso(now - 9000e3), bar_time: null, data_date: '2026-12-16', late: false, data_words: 'Broker data of Wed 16 Dec', message: 'Net % 13.4% crossed 12.7%', sent: { toast: 'sent', email: 'email_failed' }, read_at: iso(now) },
  { event_id: 1, alert_id: ALERTS[5].alert_id, alert_name: ALERTS[5].name, ticker: 'EEEQ', timeframe: '4h', fired_at: iso(now - 4 * 864e5), bar_time: '2026-12-13 09:00', data_date: null, late: false, data_words: '4h bar of Sat 13 Dec, 09:00', message: 'Not sent: outside the schedule', sent: { toast: 'muted_schedule' }, read_at: iso(now) },
];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

const browser = await chromium.launch();
try {
  for (const [w, h, dark] of [[1440, 900, false], [1152, 800, false], [390, 844, false], [360, 740, true]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(`${w}: ${e.message}`));
    if (dark) await page.addInitScript(() => localStorage.setItem('edge-auth-monitor-theme', 'dark'));
    const deleted = [];
    await page.route('**/*', async r => {
      const u = new URL(r.request().url()), m = r.request().method();
      if (u.pathname.startsWith('/alerts-app/')) {
        const f = join(DIST, u.pathname.slice('/alerts-app/'.length) || 'index.html');
        return r.fulfill({ status: 200, contentType: TYPES[extname(f)] || 'application/octet-stream', body: readFileSync(existsSync(f) ? f : join(DIST, 'index.html')) });
      }
      if (u.pathname === '/api/v1/auth/session') return r.fulfill({ json: { csrf_token: 'c'.repeat(32), login: 'admin', access: { capabilities: ['*'] } } });
      if (u.pathname === '/api/v1/alerts/log') return r.fulfill({ json: { events: EVENTS, unread: 1 } });
      if (u.pathname === '/api/v1/alerts/settings') return r.fulfill({ json: { settings: { notify, schedule: { mode: 'market_hours' } } } });
      if (u.pathname === '/api/v1/alerts/bulk') { deleted.push(JSON.parse(r.request().postData())); return r.fulfill({ json: { changed: 2 } }) }
      if (u.pathname === '/api/v1/alerts') return r.fulfill({ json: { alerts: ALERTS, held: 6, unread: 1, limits: { alerts: 25, emails_day: 20, conditions: 5, plan_limited: true } } });
      if (u.pathname === '/api/terminal/v1/state') return r.fulfill({ json: { price_through: '2026-12-17', broker_through: '2026-12-16' } });
      if (u.pathname.startsWith('/fonts/')) return r.fulfill({ status: 200, contentType: 'text/css', body: '' });
      return r.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
    });
    await page.goto('http://edge.test/alerts-app/');
    await page.waitForSelector('table tbody tr[data-id]');
    const g = await page.evaluate(() => ({ sx: document.documentElement.scrollWidth - innerWidth, rows: [...document.querySelectorAll('tbody tr[data-id]')].map(r => Math.round(r.getBoundingClientRect().height)),
      counts: [...document.querySelectorAll('[data-act=group]')].map(b => b.textContent.trim()), used: document.querySelector('.lgd')?.textContent || '' }));
    check(`${w}: no sideways scroll of the page, six rows, the status counts, the plan's use`, g.sx <= 0 && g.rows.length === 6 && g.counts.join('|') === 'All 6|Active 3|Triggered 1|Paused 1|Stopped 1' && /6 of 25 alerts used/.test(g.used), g);
    const nc = await page.evaluate(() => { const r = document.querySelector('tr[data-id$="2"]'), l = r.querySelector('.cd.nc'), b = l?.getBoundingClientRect(), td = l?.closest('td').getBoundingClientRect(); return { pill: r.querySelector('.pill').textContent, cls: r.querySelector('.pill').className, line: l?.textContent, color: l && getComputedStyle(l).color, other: getComputedStyle(r.querySelector('.cd')).color, inside: !!b && b.right <= td.right + .5 && l.scrollWidth <= l.clientWidth && getComputedStyle(l).whiteSpace === 'normal' } });
    check(`${w}: an alert that is not being checked says so, since when and why`, nc.pill === 'Not checked' && /neg/.test(nc.cls) && nc.line === 'Not checked since 30 Dec 10:05 WIB: its live price has stopped. It cannot fire until this passes.' && nc.color !== nc.other && nc.inside, nc);
    if (!dark) check(`${w}: rows 36 px or more (two lines: the name and what it watches)`, g.rows.every(x => x >= 36), g.rows);
    const ud = await page.evaluate(() => ({ pills: [...document.querySelectorAll('.head .pill')].map(p => [p.className, p.textContent.trim()]),
      kbd: document.querySelector('[data-act=new] kbd')?.textContent, keys: document.querySelector('[data-act=new]')?.getAttribute('aria-keyshortcuts'),
      cd: [...document.querySelectorAll('tbody tr[data-id] .cd:not(.nc)')].map(e => e.textContent), tf: [...document.querySelectorAll('tbody tr[data-id]')].map(r => r.cells[3].textContent),
      expired: [...document.querySelectorAll('tbody .pill')].find(p => p.textContent === 'Stopped · expired')?.className, note: !!document.querySelector('.pnote .ic') }));
    check(`${w}: UD343 the data pills, New alert with Alt+A, the conditions in words, Flow's Daily, the expired red pill, the note`,
      ud.pills[0]?.[1] === 'Prices live · ~10 min delayed' && /\bwarn\b/.test(ud.pills[1]?.[0]) && ud.pills[1]?.[1] === 'Broker data to Wed 16 Dec' && ud.kbd === 'Alt+A' && ud.keys === 'Alt+A'
      && ud.cd.includes('Close Crossing trend line') && ud.cd.includes('RSI Greater Than 70') && ud.tf[ud.cd.findIndex(x => /^Institutional/.test(x))] === 'Daily'
      && /\bneg\b/.test(ud.expired || '') && ud.note, ud);
    await page.click('[data-act=dd][data-v=ticker]');
    const dd = await page.evaluate(() => [...document.querySelectorAll('.pop [role=menuitemradio]')].map(b => b.textContent));
    await page.locator('.pop [role=menuitemradio]', { hasText: 'AAAQ' }).click();
    const fl = await page.evaluate(() => ({ rows: document.querySelectorAll('tbody tr[data-id]').length, btn: document.querySelector('[data-act=dd][data-v=ticker]')?.textContent }));
    check(`${w}: UD343 a filter is a button that opens its choices (All tickers, then each)`, dd.join('|') === 'All tickers|AAAQ|BBBQ|CCCQ|DDDQ|EEEQ' && fl.rows === 2 && fl.btn === 'AAAQ', { dd, fl });
    await page.click('[data-act=dd][data-v=ticker]'); await page.locator('.pop [role=menuitemradio]', { hasText: 'All tickers' }).click();
    await page.screenshot({ path: join(OUT, `alerts_${w}${dark ? '_dark' : ''}.png`), fullPage: true });
    const boxes = await page.locator('tbody tr[data-id] input[data-act=pick]');
    await boxes.nth(0).check(); await boxes.nth(1).check();
    const bulk = await page.evaluate(() => { const b = document.querySelector('.bulk'), last = b?.lastElementChild?.getBoundingClientRect(), r = b?.getBoundingClientRect();
      return { text: [...(b?.children || [])].map(e => e.textContent.trim()).filter(Boolean).join('|'), icons: b?.querySelectorAll('button .ic').length, right: r && last ? Math.round(r.right - last.right) : null } });
    check(`${w}: two rows ticked show the bulk bar, its actions with icons and Clear selection at the right`,
      bulk.text === '2 selected|Pause|Resume|Delete|Clear selection' && bulk.icons === 3 && bulk.right !== null && bulk.right <= 32, bulk);
    await page.click('.bulk [data-v=delete]');
    const dlg = await page.evaluate(() => { const d = document.querySelector('.dialog'); const r = d?.getBoundingClientRect(); return d ? { text: d.textContent.replace(/\s+/g, ' '), inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth } : null });
    check(`${w}: Delete asks with the alerts' names, inside the window, and says the drawing stays without its alert`, !!dlg && dlg.inside && /Delete 2 alerts\?/.test(dlg.text) && dlg.text.includes('AAAQ trend line break')
      && dlg.text.includes('The drawing of “AAAQ trend line break” stays on the chart without its alert.'), dlg);
    await page.keyboard.press('Escape');
    await page.click('tbody tr[data-id] [data-act=menu]');
    const menu = await page.evaluate(() => { const m = document.querySelector('.pop'); const r = m?.getBoundingClientRect(); return m ? { title: m.querySelector('.menu-title')?.textContent, icons: m.querySelectorAll('button .ic').length, items: [...m.querySelectorAll('button')].map(b => b.textContent), inside: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight } : null });
    check(`${w}: a row's menu (its name, then Open chart, Edit, Duplicate, Pause, Delete with icons) inside the window`, !!menu && menu.inside && menu.items.join('|') === 'Open chart|Edit…|Duplicate|Pause|Delete…'
      && menu.icons === 5 && !!menu.title, menu);
    await page.keyboard.press('Escape');
    await page.click('[data-act=tab][data-v=log]');
    const log = await page.evaluate(() => ({ rows: [...document.querySelectorAll('tbody tr[data-ev]')].map(r => [r.className, [...r.cells].map(c => c.textContent.trim()), r.querySelector('.ud:not(.read)') ? 'dot' : '', r.querySelectorAll('.via .ic').length]),
      sx: document.documentElement.scrollWidth - innerWidth, search: !!document.querySelector('[data-act=logquery]'), sort: document.querySelector('th[data-act=logsort]')?.textContent }));
    check(`${w}: the Log with its blue unread dot, the data it read, the channels as icons and the reasons as pills, its search and Time sort`,
      log.rows.length === 3 && log.rows[0][0] === 'unread' && log.rows[0][2] === 'dot' && log.rows[0][3] === 2 && log.rows[1][2] === '' && log.rows[1][1][4] === 'Broker data of Wed 16 Dec'
      && log.rows[1][1][5] === 'Email failed' && log.rows[1][3] === 1 && log.rows[2][1][5] === 'Muted' && log.search && log.sort === 'Time (WIB)▼' && log.sx <= 0, log);
    await page.screenshot({ path: join(OUT, `log_${w}${dark ? '_dark' : ''}.png`), fullPage: true });
    await page.click('[data-act=settings]');
    await page.waitForSelector('.dialog');
    const st = await page.evaluate(() => { const r = document.querySelector('.dialog').getBoundingClientRect(); return { inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, mode: document.querySelector('[data-mode].on')?.textContent } });
    check(`${w}: the notification settings inside the window, the schedule as saved`, st.inside && st.mode === 'Market hours', st);
    await page.screenshot({ path: join(OUT, `settings_${w}${dark ? '_dark' : ''}.png`) });
    await page.keyboard.press('Escape');
    // Alt+A opens New alert (the Terminal's dialog, through the session key it reads once)
    await page.keyboard.press('Alt+KeyA');
    const alt = await page.evaluate(() => sessionStorage.getItem('edge-alert-open'));
    check(`${w}: UD343 Alt+A asks the Terminal for a new alert`, alt === 'new', alt);
    await page.close();
  }
  check('no page error', !errors.length, errors);
} finally { await browser.close() }
console.log(`page_check: screenshots in ${OUT}`);
if (failures.length) { console.error(failures.join('\n')); process.exit(1) }
