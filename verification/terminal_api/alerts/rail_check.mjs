/* EXEC-TERMINAL-ALERTS A6: the Terminal's alert dialog and its right rail (Broker activity, Watchlist, Alerts) on the built
   page in Chromium, against the look checks' stand-in (terminal_look/serve.mjs) with made-up bars (no market data: the
   rows are drawn here from a fixed seed) and stand-in answers of /api/v1/alerts and /api/v1/watchlist. Fails (exit 1) on:
   no rail at the right edge, a panel that does not open from its icon or does not fold back to the rail, the Watchlist
   panel's rows or the Alerts panel's list not drawn, no red dot for an unread firing, a dialog taller than the window, a
   Create that does not send the condition built from the form (Close Crossing the value typed), a sideways scroll, or a
   page error, at 1440 and 1152 px wide.
   Usage (build the Terminal first: cd apps/edge-bff/terminal && npm run build):
     node verification/terminal_api/alerts/rail_check.mjs [OUT]          screenshots in OUT (else a new temporary directory) */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../terminal_look/serve.mjs';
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
    const wlLook = await page.evaluate(() => { const sel = document.querySelector('#wlView .rl-sel'), foot = document.querySelector('#wlView .rl-foot span'), cs = sel && getComputedStyle(sel);
      const g = document.createRange(); if (foot) g.selectNodeContents(foot); const tops = foot ? new Set([...g.getClientRects()].filter(q => q.width > 0).map(q => Math.round(q.top))).size : 0;
      return { sub: document.querySelector('#wlView .rl-sub').textContent, selH: cs && Math.round(parseFloat(cs.height)), selFont: cs && cs.fontSize, footLines: tops, foot: foot?.textContent } });
    check(`${width}: the list's count against the plan's limit in the title, the Terminal's select, the foot on one line with the live quotes' delay and time`, wlLook.sub === 'Banks · 3 of 50 stocks' && wlLook.selH === 28 && wlLook.selFont === '12px' && wlLook.footLines === 1 && /^Delayed 10 min · updated 14:35 WIB$/.test(wlLook.foot), wlLook);
    /* A7: a quote over the published close (BBRI 4,250, +50 against 16 Dec's 4,200), the published close where there is none
       (BBCA); the user 2026-12-17 ("ini perlu ada company logo disampingnya"): each symbol with its logo or monogram, in the
       middle of the symbol's line */
    const rowsNow = await page.evaluate(() => [...document.querySelectorAll('#wlView tbody tr')].map(tr => { const tds = tr.querySelectorAll('td'), lg = tds[0].querySelector('.tk-logo, .tk-mono'), b = tds[0].querySelector('b');
      const mid = (e) => { const q = e.getBoundingClientRect(); return q.top + q.height / 2 };
      return { t: tr.dataset.t, last: tds[1].textContent, chg: tds[2].textContent, logo: !!lg, dy: lg && b ? +(mid(lg) - mid(b)).toFixed(1) : null, oneLine: tds[0].getBoundingClientRect().height < 34 } }));
    const bbri = rowsNow.find(r => r.t === 'BBRI'), bbca = rowsNow.find(r => r.t === 'BBCA');
    check(`${width}: a live quote over the published close and its change against the session it links to; the published close where there is no quote`, bbri?.last === '4,250' && bbri?.chg === '+50' && bbca?.last === '9,800' && bbca?.chg === '−49', rowsNow);
    check(`${width}: every symbol with its company logo (or monogram) beside it, in the middle of its line, the cell one line`, rowsNow.length === 3 && rowsNow.every(r => r.logo && r.dy !== null && Math.abs(r.dy) <= 1 && r.oneLine), rowsNow);
    await page.screenshot({ path: join(OUT, `rail_${width}_watchlist.png`) });
    await page.click('#rpRail [data-view="alerts"]'); await page.waitForTimeout(800);
    const al = await page.evaluate(() => ({ items: document.querySelectorAll('#alView .al-item').length, sub: document.querySelector('#alView .rl-sub').textContent }));
    check(`${width}: the Alerts panel lists the account's alerts`, al.items === 1 && /1 alert/.test(al.sub), al);
    await page.screenshot({ path: join(OUT, `rail_${width}_alerts.png`) });
    await page.click('#rpRail [data-view="alerts"]'); await page.waitForTimeout(500);
    const fold = await page.evaluate(() => ({ collapsed: document.getElementById('workspace').classList.contains('right-collapsed'), w: Math.round(document.getElementById('brokerPanel').getBoundingClientRect().width) }));
    check(`${width}: the open panel's icon folds it to the rail`, fold.collapsed && fold.w === 44, fold);
    await page.click('#alertBtn'); await page.waitForTimeout(500);
    const dlg = await page.evaluate(() => { const d = document.querySelector('.al-dlg')?.getBoundingClientRect(); return d ? { top: Math.round(d.top), bottom: Math.round(d.bottom), h: innerHeight } : null });
    check(`${width}: the dialog opens inside the window`, !!dlg && dlg.top >= 0 && dlg.bottom <= dlg.h, dlg);
    await page.screenshot({ path: join(OUT, `dialog_${width}.png`) });
    await page.fill('.al-dlg input[type=number]', '4300'); await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(700);
    const sent = created.at(-1);
    check(`${width}: Create sends Close Crossing 4300 on the daily bars, once per bar`, !!sent && JSON.stringify(sent.conditions) === JSON.stringify([{ kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: { kind: 'price', field: 'close' }, op: 'crosses', rhs: { value: 4300 } } } }])
      && sent.timeframe === '1D' && sent.trigger === 'bar' && sent.name === 'Close Crossing 4,300', sent);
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
