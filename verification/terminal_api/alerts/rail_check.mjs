/* EXEC-TERMINAL-ALERTS A6: the Terminal's alert dialog and its right rail (Broker activity, Watchlist, Alerts) on the built
   page in Chromium, against the look checks' stand-in (terminal_look/serve.mjs) with made-up bars (no market data: the
   rows are drawn here from a fixed seed) and stand-in answers of /api/v1/alerts and /api/v1/watchlist. Fails (exit 1) on:
   no rail at the right edge, a panel that does not open from its icon or does not fold back to the rail, the Watchlist
   panel's rows or the Alerts panel's list not drawn, no red dot for an unread firing, a dialog taller than the window, a
   Create that does not send the condition built from the form (Close Crossing the value typed), a sideways scroll, or a
   page error, at 1440 and 1152 px wide; and the fixes of the visual check (ERRORS M842-M846): the dialog's two choices, a
   right-click on a line, a line on a pane with its alert, its mark and its follow-up of the pane's settings; and (ERRORS
   M850, M851) the alarm marks' icons in their circles' middle, the message in words and its chip editor; and UD343 (the
   mockups on every item): the legend's ⋯ menu, the choices' lists above the dialog and the Notifications screen.
   Usage (build the Terminal first: cd apps/edge-bff/terminal && npm run build):
     node verification/terminal_api/alerts/rail_check.mjs [OUT]          screenshots in OUT (else a new temporary directory) */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../terminal_look/serve.mjs';
import { measure } from '../../../docs/known-slop/probe/measure.mjs';      // KS-34, KS-35 (ERRORS M850, M851)
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('rail_check: playwright not found');
})();
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'rail-')), DATA = join(OUT, 'data');
mkdirSync(DATA, { recursive: true });

// made-up bars: a fixed-seed walk on weekdays, broker rows on the last 400 sessions
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const px = [], ix = [], bk = [], B = ['AK', 'BK', 'CC', 'DX', 'KZ', 'RX', 'YP', 'ZP'];
for (let t = Date.UTC(2023, 0, 2), c = 4200, k = 6800; t <= Date.UTC(2026, 11, 16); t += 86400000) {
  const d = new Date(t); if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
  const day = d.toISOString().slice(0, 10), o = c; c = Math.max(500, Math.round(o * (1 + (rnd() - 0.5) * 0.04) / 10) * 10);
  px.push([day, o, Math.max(o, c) + 10, Math.min(o, c) - 10, c, Math.round(5e7 + rnd() * 2e8)]);
  const ko = k; k = Math.round(ko * (1 + (rnd() - 0.5) * 0.02)); ix.push([day, ko, Math.max(ko, k) + 5, Math.min(ko, k) - 5, k, null]);
}
for (const r of px.slice(-400)) for (const b of B) for (const inv of ['Foreign', 'Domestic']) {
  if (rnd() < 0.6) continue; const bl = Math.round(1000 + rnd() * 9e4), sl = Math.round(1000 + rnd() * 9e4);
  bk.push([r[0], b, inv, 'Regular', bl * 100 * r[4], sl * 100 * r[4], bl, sl, false, 50, 50]);
}
writeFileSync(join(DATA, 'px_BBRI.json'), JSON.stringify({ rows: px })); writeFileSync(join(DATA, 'px_IHSG.json'), JSON.stringify({ rows: ix }));
writeFileSync(join(DATA, 'bk_BBRI.json'), JSON.stringify({ rows: bk }));
writeFileSync(join(DATA, 'brokers.json'), JSON.stringify(B.map((b, i) => [b, `${b} Sekuritas`, i % 2 ? 'Retail-heavy' : 'Institutional-heavy'])));

const failures = [], check = (what, ok, got) => { if (!ok) failures.push(`${what}: ${JSON.stringify(got)}`); console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`) };
const ALERT = { alert_id: 'a_00000000000000000001', name: 'RSI (14, close) Crossing 70', message: '{{ticker}}', ticker: 'BBRI', timeframe: '1D', conditions: [], trigger: 'bar',
  expires_at: null, notify: { toast: true, browser: true, email: false, sound: 'chime' }, status: 'active', revision: 1, created_at: '2026-12-16T03:00:00Z', updated_at: '2026-12-16T03:00:00Z', last_fired_at: null };
/* the account's alerts and watchlists, made up (no request leaves the page) */
const stub = async (page, created) => {
  await page.route('**/api/v1/alerts**', r => {
    const u = new URL(r.request().url()), m = r.request().method();
    if (u.pathname === '/api/v1/alerts/settings') return r.fulfill({ json: { settings: {} } });
    if (u.pathname === '/api/v1/alerts/log') return r.fulfill({ json: { events: [{ event_id: 1, alert_id: ALERT.alert_id, alert_name: ALERT.name, ticker: 'BBRI', timeframe: '1D', fired_at: new Date().toISOString(), bar_time: '2026-12-16', data_date: null, late: false, message: 'BBRI, 1D RSI crossed 70', sent: {}, read_at: null }], unread: 1 } });
    if (u.pathname === '/api/v1/alerts' && m === 'POST') { created.push(JSON.parse(r.request().postData())); return r.fulfill({ status: 201, json: { ...ALERT, alert_id: 'a_00000000000000000002' } }) }
    if (u.pathname === '/api/v1/alerts') return r.fulfill({ json: { alerts: [ALERT], held: 1, unread: 1, limits: { alerts: 1000, emails_day: null, conditions: 5 } } });
    return r.fulfill({ json: {} });
  });
  /* A7: the list's live quotes: BBRI on a later day than the published prices (its change against the published close
     of 16 Dec, the session it links to), BBCA none (its published close stays) */
  await page.route('**/api/v1/live/quotes**', r => r.fulfill({ json: { live: true, worker: null, quotes: [
    { t: 'BBRI', day: '2026-12-17', c: 4250, st: 'live', prev_day: '2026-12-16', prev_c: null, at_ms: Date.UTC(2026, 11, 17, 7, 35), delay_s: 600 }] } }));
  await page.route('**/api/v1/watchlist/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith('/lists')) return r.fulfill({ json: { lists: [{ id: 'wl_1', name: 'Banks', position: 0, indicators: null, tickers: [{ ticker: 'BBRI', position: 0 }, { ticker: 'BBCA', position: 1 }, { ticker: 'BMRI', position: 2 }] }], limits: [{ name: 'tickers', value: 50, unit: 'stocks', rule: 'at most 50 stocks in one list' }] } });
    if (u.pathname.endsWith('/index')) return r.fulfill({ json: { finished_at: null, files: { 'watchlist-stocks': { sha256: 'a'.repeat(64) } } } });
    if (u.pathname.includes('/file/')) return r.fulfill({ json: { prices_through: '2026-12-16', ticker: ['BBRI', 'BBCA', 'BMRI'], name: ['A', 'B', 'C'], last: [4200, 9800, 6100], r1d: [1.2, -0.5, 0] } });
    return r.fulfill({ json: {} });
  });
};
const s = await serve(DATA, 'BBRI'), browser = await playwright.chromium.launch(), errors = [];
try {
  for (const width of [1440, 1152]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } }), created = [];
    page.on('pageerror', e => errors.push(`${width}: ${e}`));
    await stub(page, created);
    await page.goto(s.origin + '/terminal-app/'); await page.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout: 30000 }); await page.waitForTimeout(2500);
    const start = await page.evaluate(() => { const r = document.getElementById('rpRail')?.getBoundingClientRect();
      return { rail: r ? [Math.round(r.right), Math.round(r.width)] : null, dot: !document.querySelector('#rpRail .badge')?.hidden, sx: document.documentElement.scrollWidth - innerWidth, btn: !!document.getElementById('alertBtn') } });
    check(`${width}: the rail at the right edge (44 px), the Alert button, no sideways scroll`, !!start.rail && start.rail[0] === width && start.rail[1] === 44 && start.btn && start.sx <= 0, start);
    check(`${width}: the red dot for an unread firing`, start.dot, start);
    /* a drag of the panel's edge moves it with the pointer: the rail is not added to the panel (it jumped 44 px wider) */
    { const own = () => page.evaluate(() => document.getElementById('brokerPanel').getBoundingClientRect().width - document.getElementById('rpRail').offsetWidth);
      if (await page.evaluate(() => document.getElementById('workspace').classList.contains('right-collapsed'))) { await page.click('#rpRail [data-view="broker"]'); await page.waitForTimeout(500) }
      const w0 = await own(), h = await page.locator('#rpResize').boundingBox();
      await page.mouse.move(h.x + h.width / 2, h.y + 200); await page.mouse.down(); await page.mouse.move(h.x + h.width / 2 - 60, h.y + 200, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(400);
      const w1 = await own(); await page.dblclick('#rpResize'); await page.waitForTimeout(300);
      check(`${width}: a drag of the panel's edge by 60 px widens the panel by 60 px (the rail not added)`, Math.abs(w1 - w0 - 60) <= 1, { w0, w1 }) }
    await page.click('#rpRail [data-view="watchlist"]'); await page.waitForTimeout(800);
    const wl = await page.evaluate(() => ({ view: document.getElementById('brokerPanel').dataset.view, rows: [...document.querySelectorAll('#wlView tbody tr')].map(tr => tr.dataset.t), on: document.querySelector('#wlView tr.on')?.dataset.t, w: Math.round(document.getElementById('wlView').getBoundingClientRect().width) }));
    check(`${width}: the Watchlist panel opens from its icon with the list's rows, the chart's ticker marked`, wl.view === 'watchlist' && wl.rows.length === 3 && wl.on === 'BBRI' && wl.w >= 240, wl);
    /* ERRORS M918 (TERMINAL_RIGHT_PANELS_MOCKUP section 2): "List Banks ▾" a 28 px field of 12 px words, the foot one line
       with the live quotes' delay and time, then the Watchlist page's link */
    const wlLook = await page.evaluate(() => { const sel = document.querySelector('#wlView .rl-ssel'), foot = document.querySelector('#wlView .rl-foot .rl-fw'), cs = sel && getComputedStyle(sel);
      const g = document.createRange(); if (foot) g.selectNodeContents(foot); const tops = foot ? new Set([...g.getClientRects()].filter(q => q.width > 0).map(q => Math.round(q.top))).size : 0;
      return { sub: document.querySelector('#wlView .rl-sub').textContent, selH: cs && Math.round(parseFloat(cs.height)), selFont: cs && cs.fontSize, footLines: tops, foot: foot?.textContent, link: document.querySelector('#wlView .rl-foot a')?.textContent, field: sel?.textContent } });
    check(`${width}: the list's count in the title, "List Banks ▾" a 28 px field, the foot on one line with the live quotes' delay and time and the Watchlist page's link (M918)`, wlLook.sub === 'Banks · 3 stocks' && wlLook.field === 'ListBanks' && wlLook.link === 'Watchlist page' && wlLook.selH === 28 && wlLook.selFont === '12px' && wlLook.footLines === 1 && /^Delayed 10 min · updated 14:35 WIB$/.test(wlLook.foot), wlLook);
    /* A7: a quote over the published close (BBRI 4,250, +50 against 16 Dec's 4,200), the published close where there is none
       (BBCA); the user 2026-12-17 ("ini perlu ada company logo disampingnya"): each symbol with its logo or monogram, in the
       middle of the symbol's line */
    const rowsNow = await page.evaluate(() => [...document.querySelectorAll('#wlView tbody tr')].map(tr => { const tds = tr.querySelectorAll('td'), lg = tds[0].querySelector('.tk-logo, .tk-mono'), b = tds[0].querySelector('b');
      const mid = (e) => { const q = e.getBoundingClientRect(); return q.top + q.height / 2 };
      return { t: tr.dataset.t, last: tds[1].textContent, chg: tds[2].textContent, logo: !!lg, dy: lg && b ? +(mid(lg) - mid(b)).toFixed(1) : null, oneLine: tds[0].getBoundingClientRect().height < 34 } }));
    const bbri = rowsNow.find(r => r.t === 'BBRI'), bbca = rowsNow.find(r => r.t === 'BBCA');
    check(`${width}: a live quote over the published close and its change against the session it links to; the published close where there is no quote`, bbri?.last === '4,250' && bbri?.chg === '50' && bbca?.last === '9,800' && bbca?.chg === '−49', rowsNow);
    check(`${width}: every symbol with its company logo (or monogram) beside it, in the middle of its line, the cell one line`, rowsNow.length === 3 && rowsNow.every(r => r.logo && r.dy !== null && Math.abs(r.dy) <= 1 && r.oneLine), rowsNow);
    await page.screenshot({ path: join(OUT, `rail_${width}_watchlist.png`) });
    await page.click('#rpRail [data-view="alerts"]'); await page.waitForTimeout(800);
    const al = await page.evaluate(() => ({ items: document.querySelectorAll('#alView .al-row').length, sub: document.querySelector('#alView .rl-sub').textContent }));
    check(`${width}: the Alerts panel lists the account's alerts`, al.items === 1 && /1 alert/.test(al.sub), al);
    await page.screenshot({ path: join(OUT, `rail_${width}_alerts.png`) });
    await page.click('#rpRail [data-view="alerts"]'); await page.waitForTimeout(500);
    const fold = await page.evaluate(() => ({ collapsed: document.getElementById('workspace').classList.contains('right-collapsed'), w: Math.round(document.getElementById('brokerPanel').getBoundingClientRect().width) }));
    check(`${width}: the open panel's icon folds it to the rail`, fold.collapsed && fold.w === 44, fold);
    await page.click('#alertBtn'); await page.waitForTimeout(500);
    const dlg = await page.evaluate(() => { const d = document.querySelector('.al-dlg')?.getBoundingClientRect(); return d ? { top: Math.round(d.top), bottom: Math.round(d.bottom), h: innerHeight } : null });
    check(`${width}: the dialog opens inside the window`, !!dlg && dlg.top >= 0 && dlg.bottom <= dlg.h, dlg);
    await page.screenshot({ path: join(OUT, `dialog_${width}.png`) });
    await page.fill('.al-dlg .al-stack input:is(.al-num,[type=number])', '4300'); await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(700);
    const sent = created.at(-1);
    check(`${width}: Create sends Close Crossing 4300 on the daily bars, once per bar`, !!sent && JSON.stringify(sent.conditions) === JSON.stringify([{ kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: { kind: 'price', field: 'close' }, op: 'crosses', rhs: { value: 4300 } } } }])
      && sent.timeframe === '1D' && sent.trigger === 'bar' && sent.name === 'Close Crossing 4,300', sent);
    await page.close();
  }
  /* ERRORS M842-M846 (the visual check of 2026-12-17 against ALERTS_MOCKUP.html, UD342 "Perbaiki semua 7"), at 1440 with
     RSI, EDGE KAMA and FL34 on the chart and an account list that keeps what is created:
     - the condition reads the indicator, then its output (M844): an EDGE indicator opens on its first signal, the outputs by kind;
     - a right-click on a line not chosen before offers its alert (M846); the drawing's dialog has one Condition row and an
       Operator row (M842), its level in the price's format (M843);
     - a horizontal line on the FL34 pane offers its alert, which reads the pane's series and keeps the pane's set, and
       carries its alarm mark (M845); a change of the pane's settings sends the alert the new series (M845). */
  { const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), created = [], patched = [], list = [ALERT];
    page.on('pageerror', e => errors.push(`fixes: ${e}`));
    await page.addInitScript(() => { if (!sessionStorage.getItem('fx')) { sessionStorage.setItem('fx', '1'); localStorage.setItem('ml.broker.collapsed', '1');
      localStorage.setItem('ml.ind.v1', JSON.stringify([{ def: 'rsi', params: {} }, { def: 'alpha_kama', params: {} }, { def: 'FL34', params: {} }])) } });
    await stub(page, created);
    await page.route('**/api/v1/alerts**', r => {
      const u = new URL(r.request().url()), m = r.request().method();
      if (u.pathname === '/api/v1/alerts' && m === 'POST') { const b = JSON.parse(r.request().postData()); created.push(b); const a = { ...ALERT, ...b, alert_id: `a_${String(list.length + 1).padStart(20, '0')}` }; list.push(a); return r.fulfill({ status: 201, json: a }) }
      if (u.pathname === '/api/v1/alerts') return r.fulfill({ json: { alerts: list, held: list.length, unread: 0, limits: { alerts: 1000, emails_day: null, conditions: 5 } } });
      if (m === 'PATCH') { const id = u.pathname.split('/').pop(), b = JSON.parse(r.request().postData()); patched.push({ id, b }); const a = list.find(x => x.alert_id === id); if (a) Object.assign(a, b, { revision: a.revision + 1 }); return r.fulfill({ json: a ?? {} }) }
      return r.fallback();
    });
    await page.goto(s.origin + '/terminal-app/'); await page.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout: 30000 }); await page.waitForTimeout(2500);
    /* ERRORS M911 (ALERTS_MOCKUP boxes 2-5): the dialog is one grid; the condition a stack of fields: what it reads (one
       field "Price · Close", or the indicator and its output side by side, or a pane's fixed box and its "Series"), the
       operator, then the drawing's fixed box (its name, its level now). The outputs are read from the output's list. */
    const state = async () => { const st = await page.evaluate(() => { const d = document.querySelector('.al-dlg'); if (!d) return null;
      const t = e => e?.querySelector('.al-pick-t, .al-v')?.textContent ?? null, k = e => e?.querySelector('.al-pick-k:not(.al-pick-pre), .al-k')?.textContent ?? null;
      const stack = d.querySelector('.al-stack'), pr = stack?.querySelector('.al-pair.al-pr'), fixed = [...(stack?.querySelectorAll('.al-fixedbox') ?? [])];
      const src = stack?.querySelector('.al-src'), series = [...(stack?.querySelectorAll('.al-pick') ?? [])].find(b => b.querySelector('.al-pick-pre'));
      const grp = pr ? t(pr.children[0]) : src ? t(src) : series ? t(fixed[0]) : null, out = pr ? t(pr.children[1]) : src ? k(src) : series ? t(series) : null;
      const level = fixed.at(-1);
      return { grp, out, labels: [...d.querySelectorAll('.al-grid > .al-l')].map(x => x.textContent).filter(Boolean), op: t(stack?.querySelector('.al-op')),
        fixed: level && level !== (series ? fixed[0] : null) ? `${t(level)} · ${k(level)}` : null, outSel: pr ? '.al-pair.al-pr > :nth-child(2)' : series ? '.al-stack .al-pick:has(.al-pick-pre)' : null,
        whole: !!pr && [...pr.querySelectorAll('.al-pick-t')].every(t => t.scrollWidth <= t.clientWidth && t.getBoundingClientRect().bottom <= t.closest('.al-pick').getBoundingClientRect().bottom) } });
      if (st?.outSel) { await page.locator(`.al-dlg ${st.outSel}`).first().click(); await page.waitForTimeout(200);
        st.outs = await page.evaluate(() => [...(document.querySelector('.al-pop')?.children ?? [])].map(e => e.classList.contains('al-pop-head') ? `— ${e.textContent} —` : e.querySelector('.al-pop-t')?.textContent ?? ''));
        await page.keyboard.press('Escape'); await page.waitForTimeout(150) } else if (st) st.outs = [];
      return st };
    // UD343 (ALERTS_MOCKUP box 1): the legend's ⋯ opens a menu: the alert first, then Settings and Remove
    await page.locator('.ind-more[aria-label*="KAMA"]').first().evaluate(b => b.click()); await page.waitForTimeout(400);
    const rowMenu = await page.evaluate(() => [...document.querySelectorAll('.ind-menu:not([hidden]) .dr-mi')].map(e => e.textContent));
    check('UD343: the legend\'s ⋯ menu offers the alert, Settings and Remove', /^Add alert on EDGE KAMA/.test(rowMenu[0] ?? '') && rowMenu.slice(1).join('|') === 'Settings…|Remove', rowMenu);
    await page.locator('.ind-menu:not([hidden]) .dr-mi').first().click(); await page.waitForTimeout(500);
    const kama = await state();
    // UD343 (ALERTS_MOCKUP boxes 5, 6 and 8): each choice a list of options with icon and words, above the dialog; Esc closes
    // the list only; the Notifications screen holds the four channels and the schedule
    const pops = {};
    for (const cls of ['al-trig', 'al-exp']) {
      await page.locator(`.al-dlg .al-pick.${cls}`).click(); await page.waitForTimeout(250);
      pops[cls] = await page.evaluate(() => { const p = document.querySelector('.al-pop'), r = p?.getBoundingClientRect(), top = r && document.elementFromPoint(r.x + r.width / 2, r.y + 20);
        return { opts: [...(p?.querySelectorAll('.al-pop-opt') ?? [])].map(e => e.querySelector('.al-pop-t').textContent), onTop: !!p && p.contains(top), hints: p?.querySelectorAll('.al-pop-h').length ?? 0 } });
      await page.keyboard.press('Escape'); await page.waitForTimeout(150);
      pops[cls].dialogStays = !!(await page.$('.al-dlg')) && !(await page.$('.al-pop'));
    }
    check('UD343: Trigger and Expiration open their lists above the dialog, with a line per trigger; Esc closes the list and keeps the dialog',
      pops['al-trig'].opts.join('|') === 'Once only|Once per bar|Once per bar close|Once per minute' && pops['al-trig'].hints === 4 && pops['al-trig'].onTop && pops['al-trig'].dialogStays
      && pops['al-exp'].opts.length === 5 && pops['al-exp'].onTop && pops['al-exp'].dialogStays, pops);
    await page.locator('.al-dlg .al-msgbtn').last().click(); await page.waitForTimeout(300);
    const ntf = await page.evaluate(() => ({ head: document.querySelector('.al-dlg .idlg-head')?.textContent.trim(), items: [...document.querySelectorAll('.al-dlg .al-ntf b')].map(e => e.textContent), sched: !!document.querySelector('.al-dlg .al-pick.al-sched') }));
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    const back = await page.evaluate(() => !!document.querySelector('.al-dlg .al-stack'));
    check('UD343: the Notifications screen holds toast, browser, email, sound and the schedule; Esc goes back to the alert',
      ntf.head === 'Notifications' && ntf.items.join('|') === 'Show toast notification|Browser notification|Send email|Play sound' && ntf.sched && back, { ...ntf, back });
    check('fixes: an EDGE indicator opens on its first signal, the indicator and its output in two choices, both names whole (UD548: one above the other where one line cuts them), the outputs by kind (M844)',
      !!kama && /^EDGE KAMA/.test(kama.grp) && kama.out === 'ENTER LONG' && kama.whole && /^— Signals · /.test(kama.outs[0] ?? '') && kama.outs.some(o => /^— Lines · /.test(o)), kama);
    await page.screenshot({ path: join(OUT, 'fix_alpha_1440.png') }); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    const cv = await page.evaluate(() => { const c = [...document.querySelectorAll('canvas')].map(c => c.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return { x: c.x, y: c.y, w: c.width, h: c.height } });
    await page.mouse.move(cv.x + cv.w * 0.4, cv.y + cv.h * 0.3); await page.keyboard.press('Alt+KeyT'); await page.waitForTimeout(200);
    await page.mouse.click(cv.x + cv.w * 0.35, cv.y + cv.h * 0.35); await page.waitForTimeout(150); await page.mouse.click(cv.x + cv.w * 0.75, cv.y + cv.h * 0.2); await page.waitForTimeout(400);
    await page.keyboard.press('Escape'); await page.mouse.click(5, 450); await page.waitForTimeout(300);
    const mx = cv.x + cv.w * 0.55, my = cv.y + cv.h * 0.275;
    await page.mouse.move(mx - 20, my + 3); await page.mouse.move(mx, my); await page.waitForTimeout(200); await page.mouse.click(mx, my, { button: 'right' }); await page.waitForTimeout(400);
    const items = await page.evaluate(() => [...document.querySelectorAll('.dr-menu.ctx:not([hidden]) .dr-mi span')].map(e => e.textContent));
    const altKey = await page.evaluate(() => document.querySelector('.dr-menu.ctx:not([hidden]) .dr-mi kbd')?.textContent ?? null);
    check('UD349 A: the line\'s alert item shows its key "Alt + A"', altKey === 'Alt + A', altKey);
    check('fixes: a right-click on a line not chosen before offers its alert first (M846)', items[0] === 'Add alert on trend line…' && items.includes('Remove 1 drawing'), items);
    await page.locator('.dr-menu.ctx:not([hidden]) .dr-mi', { hasText: 'Add alert' }).first().click(); await page.waitForTimeout(500);
    const drw = await state();
    check('fixes: the drawing\'s dialog: Condition (Price, Close) then Operator, its level in the price\'s format (M842, M843)',
      !!drw && drw.labels[0] === 'Condition' && drw.grp === 'Price' && drw.out === 'Close' && drw.op === 'Crossing' && /^Trend line · now \d{1,3}(,\d{3})*$/.test(drw.fixed ?? ''), drw);
    await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(800);          // created: the chart's mark (L8 below)
    // UD349 A (the user 2026-12-18): with the line chosen, Alt+A opens the alert on that line, not the chart's; ERRORS M995 (the
    // user 2026-12-19): the line has an alert now, so Alt+A opens that alert to edit, and the line's menu says "Edit alert on"
    await page.mouse.move(mx - 20, my + 3); await page.mouse.move(mx, my); await page.waitForTimeout(150); await page.mouse.click(mx, my); await page.waitForTimeout(300);
    await page.keyboard.press('Alt+KeyA'); await page.waitForTimeout(500);
    const altDlg = await page.evaluate(() => ({ head: document.querySelector('.al-dlg .idlg-head h2')?.textContent ?? null, name: document.querySelector('.al-dlg input[aria-label="Alert name"]')?.value ?? null, text: document.querySelector('.al-dlg .al-body')?.innerText.slice(0, 300) ?? null }));
    check('UD349 A, M995: Alt+A with the line chosen opens that line\'s alert to edit (it has one now)', /^Edit alert on/.test(altDlg.head ?? '') && (altDlg.text ?? '').startsWith(`Condition\n${created.at(-1)?.name}\n`), { altDlg, made: created.at(-1)?.name });
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await page.mouse.move(mx - 20, my + 3); await page.mouse.move(mx, my); await page.waitForTimeout(200); await page.mouse.click(mx, my, { button: 'right' }); await page.waitForTimeout(400);
    const editItem = await page.evaluate(() => document.querySelector('.dr-menu.ctx:not([hidden]) .dr-mi span')?.textContent ?? null);
    check('M995: the menu of a line that has an alert says "Edit alert on trend line…"', editItem === 'Edit alert on trend line…', editItem);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.mouse.click(5, 450); await page.waitForTimeout(300);
    const fp = await page.evaluate(() => { const r = [...document.querySelectorAll('.ind-row')].find(e => /Institutional/.test(e.textContent))?.getBoundingClientRect(); return r ? { x: r.x, y: r.y } : null });
    if (!fp) check('fixes: the FL34 pane is drawn', false, fp);
    else {
      const hx = fp.x + 600, hy = fp.y + 55;
      await page.mouse.move(hx, hy); await page.keyboard.press('Alt+KeyH'); await page.waitForTimeout(300); await page.mouse.click(hx, hy); await page.waitForTimeout(400);
      await page.keyboard.press('Escape'); await page.mouse.click(5, 450); await page.waitForTimeout(300);
      await page.mouse.move(hx + 90, hy + 3); await page.mouse.move(hx + 100, hy); await page.waitForTimeout(200); await page.mouse.click(hx + 100, hy, { button: 'right' }); await page.waitForTimeout(400);
      const pi = await page.evaluate(() => [...document.querySelectorAll('.dr-menu.ctx:not([hidden]) .dr-mi span')].map(e => e.textContent));
      check('fixes: a line on the FL34 pane offers its alert (M845)', pi[0] === 'Add alert on horizontal line…', pi);
      if (pi[0] === 'Add alert on horizontal line…') {
        await page.locator('.dr-menu.ctx:not([hidden]) .dr-mi', { hasText: 'Add alert' }).first().click(); await page.waitForTimeout(500);
        const pd = await state();
        await page.screenshot({ path: join(OUT, 'fix_pane_dialog_1440.png') });
        await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(900);
        const c = created.at(-1)?.conditions?.[0];
        check('fixes: the pane line\'s alert reads the pane\'s series (FL34 Level) and keeps the pane\'s set, daily (M845)',
          !!pd && /^Institutional vs Retail Net/.test(pd.grp) && pd.out === 'Level' && pd.outs.every(o => !/^—/.test(o)) && /%$/.test(pd.fixed ?? '')
          && c?.kind === 'drawing' && /^pane_[0-9a-f]{16}$/.test(c.drawing.set_id) && c.subject.kind === 'flow' && c.subject.metric === 'FL34' && created.at(-1).timeframe === '1D', { pd, c });
        await page.mouse.click(5, 450); await page.waitForTimeout(600);
        const marks = await page.evaluate(() => [...document.querySelectorAll('.dr-alarm')].map(b => b.getAttribute('aria-label')));
        check('fixes: the pane line carries its alarm mark (M845)', marks.some(t => /horizontal line/.test(t)), marks);
        // UI_TABLES_LAYOUT L8 (ERRORS M851): every alarm mark's clock in its circle's middle, both ways (the probe's KS-34)
        const off = (await page.evaluate(measure, {})).filter(r => r.cls === 'KS-34');
        const nMarks = await page.evaluate(() => document.querySelectorAll('.dr-alarm').length);
        check('fixes: every alarm mark\'s icon in its circle\'s middle within 1 px, on the chart and on the pane (L8, M851)', nMarks >= 2 && !off.length, { nMarks, off });
        await page.locator('.ind-row', { hasText: 'Institutional' }).locator('[data-act="cfg"]').first().evaluate(b => b.click()); await page.waitForTimeout(600);
        // a setting the alert reads (flow_params, shared/alert-output-kinds.json): one that only draws the pane (Plot) is not the alert's (M1022)
        const reads = JSON.parse(readFileSync(new URL('../../../apps/edge-bff/shared/alert-output-kinds.json', import.meta.url), 'utf8')).flow_params.FL34;
        const moved = await page.evaluate(reads => { const d = document.querySelector('.idlg:not(.al-dlg)'), at = [...d?.querySelectorAll('select[data-key], input[data-key]') ?? []].filter(x => reads.includes(x.dataset.key));
          const el = at.find(x => x.tagName === 'SELECT' && x.options.length > 1) ?? at.find(x => x.type === 'number'); if (!el) return null;
          if (el.tagName === 'SELECT') el.selectedIndex = (el.selectedIndex + 1) % el.options.length; else el.value = String(+el.value + 1);
          for (const t of ['input', 'change']) el.dispatchEvent(new Event(t, { bubbles: true })); return `${el.dataset.key} ${el.value}` }, reads);
        const okb = page.locator('.idlg:not(.al-dlg) [data-act="ok"]').first(); if (await okb.count()) await okb.click();
        await page.waitForTimeout(1800);
        const p = patched.at(-1), sub = p?.b?.conditions?.[0]?.subject;
        check('fixes: a change of the pane\'s settings sends its alert the pane\'s series as now set, the line kept (M845)',
          moved !== null && !!sub && sub.metric === 'FL34' && JSON.stringify(sub.params) !== JSON.stringify(c.subject.params) && p.b.conditions[0].drawing.drawing_id === c.drawing.drawing_id, { moved, p });
      }
    }
    /* ERRORS M850: the message in words with this alert's values, its editor with placeholders as chips named by their placeholder (box 7); no
       template code anywhere in the dialog (the probe's KS-35); what is sent stays the template the server fills */
    await page.click('#alertBtn'); await page.waitForTimeout(500);
    const words = await page.evaluate(() => document.querySelector('.al-dlg .al-msgbtn')?.textContent ?? null);
    const codesMain = (await page.evaluate(measure, { root: '.al-dlg' })).filter(r => r.cls === 'KS-35');
    await page.click('.al-dlg .al-msgbtn'); await page.waitForTimeout(400);
    const ed = await page.evaluate(() => ({ head: document.querySelector('.al-dlg .idlg-head h2')?.textContent, chips: [...document.querySelectorAll('.al-msged .al-ph')].map(c => c.textContent) }));
    const codesEd = (await page.evaluate(measure, { root: '.al-dlg' })).filter(r => r.cls === 'KS-35');
    await page.keyboard.type(' at '); await page.click('.al-dlg .al-add'); await page.waitForTimeout(200);
    await page.locator('.al-phopt').nth(2).click(); await page.waitForTimeout(200);        // Close
    await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(300);           // Apply
    const after = await page.evaluate(() => ({ head: document.querySelector('.al-dlg .idlg-head h2')?.textContent, words: document.querySelector('.al-dlg .al-msgbtn')?.textContent }));
    await page.screenshot({ path: join(OUT, 'fix_message_1440.png') });
    await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(800);            // Create
    const sent = created.at(-1)?.message;
    check('fixes: the message in words, its editor with chips named by their placeholder, no {{code}} shown, the template sent (M850)',
      /^BBRI, 1D Close Crossing [\d,]+$/.test(words ?? '') && !codesMain.length && !codesEd.length && ed.head === 'Edit message' && ed.chips.join('|') === 'ticker|interval'
      && /^Create alert on/.test(after.head ?? '') && / at [\d,]+$/.test(after.words ?? '') && sent === `{{ticker}}, {{interval}} ${created.at(-1)?.name} at {{close}}`,
      { words, codesMain, ed, codesEd, after, sent });
    await page.close();
  }
  /* 1100 px and below: no third column (the chart keeps the screen, the toolbar its own width); the drawer holds the rail */
  for (const width of [1024, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } }), created = [];
    page.on('pageerror', e => errors.push(`${width}: ${e}`));
    await stub(page, created);
    await page.goto(s.origin + '/terminal-app/'); await page.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout: 30000 }); await page.waitForTimeout(2500);
    const g = await page.evaluate(() => { const mc = document.querySelector('.main-col').getBoundingClientRect(), bar = document.querySelector('.tvbar');
      return { right: Math.round(mc.right), w: Math.round(mc.width), bar: bar.clientWidth, sx: document.documentElement.scrollWidth - innerWidth } });
    check(`${width}: the chart column reaches the screen's right edge and the toolbar keeps its width (no column for the rail)`, g.right === width && g.bar >= g.w - 2 && g.sx <= 0, g);
    if (width === 1024) {
      await page.click('#rpDrawerBtn'); await page.waitForTimeout(500);
      const d = await page.evaluate(() => { const p = document.getElementById('brokerPanel').getBoundingClientRect(), r = document.getElementById('rpRail')?.getBoundingClientRect();
        return { w: Math.round(p.width), right: Math.round(p.right), rail: r ? [Math.round(r.right), Math.round(r.width)] : null } });
      check(`${width}: the drawer opens with the rail at its right edge (404 px)`, d.w === 404 && d.right === width && !!d.rail && d.rail[0] === width && d.rail[1] === 44, d);
      await page.screenshot({ path: join(OUT, `drawer_${width}.png`) });
    }
    await page.close();
  }
  check('no page error', !errors.length, errors);
} finally { await browser.close(); s.close() }
console.log(`rail_check: screenshots in ${OUT}`);
if (failures.length) { console.error(failures.join('\n')); process.exit(1) }
