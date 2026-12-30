/* EXEC-ALERT-LAYOUTS gelombang 2 (the user's "jalankan gelombang 2", 2026-12-19): L1, an indicator alert follows its indicator's
   settings (UD464 nomor 5: "alert should stick to value"), and L4, a click on an alert in the Alerts panel shows its line, on
   the built Terminal in Chromium against the look checks' stand-in (terminal_look/serve.mjs) with made-up bars (no market data:
   a fixed-seed walk) and a stand-in of /api/v1/alerts that keeps what is created, changed and deleted. Fails (exit 1) on:
   - L1: an alert made from an indicator's legend menu that does not name the indicator (src: its place, its iid on the chart),
     an iid not saved with the chart's indicators, a change of the indicator's settings that does not send the alert the new
     ones with its default name renamed (or that sends one to an alert of another layout), a removal of the indicator that
     does not ask, naming the alert's ticker, and delete it;
   - L4: a click on a drawing alert's row that does not bring the line back into view, chosen and marked; an indicator alert's
     row that does not mark its legend row; a line of another layout that is not named with an Open layout button; the alert
     kept for the page that opens on its ticker not shown there; a page error.
   Usage (build the Terminal first: cd apps/edge-bff/terminal && npm run build):
     node verification/terminal_api/alerts/layouts_check.mjs [OUT]          screenshots in OUT (else a new temporary directory) */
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
  throw new Error('layouts_check: playwright not found');
})();
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'alert-layouts-')), DATA = join(OUT, 'data');
mkdirSync(DATA, { recursive: true });
let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const px = [], ix = [];
for (let t = Date.UTC(2023, 0, 2), c = 4200, k = 6800; t <= Date.UTC(2026, 11, 16); t += 86400000) {
  const d = new Date(t); if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
  const day = d.toISOString().slice(0, 10), o = c; c = Math.max(500, Math.round(o * (1 + (rnd() - 0.5) * 0.04) / 10) * 10);
  px.push([day, o, Math.max(o, c) + 10, Math.min(o, c) - 10, c, Math.round(5e7 + rnd() * 2e8)]);
  const ko = k; k = Math.round(ko * (1 + (rnd() - 0.5) * 0.02)); ix.push([day, ko, Math.max(ko, k) + 5, Math.min(ko, k) - 5, k, null]);
}
writeFileSync(join(DATA, 'px_BBRI.json'), JSON.stringify({ rows: px })); writeFileSync(join(DATA, 'px_IHSG.json'), JSON.stringify({ rows: ix }));
writeFileSync(join(DATA, 'bk_BBRI.json'), JSON.stringify({ rows: [] }));
writeFileSync(join(DATA, 'brokers.json'), JSON.stringify([['AK', 'AK Sekuritas', 'Institutional-heavy']]));

const failures = [], check = (what, ok, got) => { if (!ok) failures.push(`${what}: ${JSON.stringify(got)}`); console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`) };
const RSI_PID = '00112233445566ff', OTHER = 'lay_' + 'b'.repeat(32), base = { message: '{{ticker}}', ticker: 'BBRI', timeframe: '1D', trigger: 'bar', expires_at: null,
  notify: { toast: true, browser: false, email: false, sound: null }, status: 'active', revision: 1, created_at: '2026-12-16T03:00:00Z', updated_at: '2026-12-16T03:00:00Z', last_fired_at: null };
const s = await serve(DATA, 'BBRI'), browser = await playwright.chromium.launch(), errors = [];
s.layouts.rows.set(OTHER, { layout_id: OTHER, name: 'Swing', summary: 'D · 1 indicator', schema_version: 1, favorite: false, revision: 1, created_at: '2026-12-10T00:00:00Z', updated_at: '2026-12-10T00:00:00Z', opened_at: '2026-12-10T00:00:00Z', state: {}, grid: null });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), created = [], patched = [], deleted = [], reads = [];
  const EVENTS = [{ event_id: 41, alert_id: 'a_00000000000000000002', alert_name: 'RSI (14, close) Less Than 30', ticker: 'BBRI', timeframe: '1D', fired_at: new Date().toISOString(), bar_time: '2026-12-16', data_date: null, late: false, message: 'BBRI, 1D RSI under 30', sent: {}, read_at: null }];
  const list = [
    // an RSI alert made in another layout (its iid is the pane's here too: a copy of the layout): never followed from this page
    { ...base, alert_id: 'a_00000000000000000001', name: 'RSI (14, close) Greater Than 70', conditions: [{ kind: 'test', test: { kind: 'state', lhs: { kind: 'indicator', indicator: 'I13', output: 'rsi', params: { length: 14, source: 'close' } }, op: 'gt', rhs: { value: 70 } }, src: [{ at: 'test.lhs', iid: RSI_PID, layout_id: OTHER }] }] },
    // an RSI alert of this chart (no layout open): its row marks the RSI legend row (L4)
    { ...base, alert_id: 'a_00000000000000000002', name: 'RSI (14, close) Less Than 30', conditions: [{ kind: 'test', test: { kind: 'state', lhs: { kind: 'indicator', indicator: 'I13', output: 'rsi', params: { length: 14, source: 'close' } }, op: 'lt', rhs: { value: 30 } }, src: [{ at: 'test.lhs', iid: RSI_PID }] }] },
    // a line of the layout Swing (L4: named, with Open layout)
    { ...base, alert_id: 'a_00000000000000000003', name: 'Close Crossing trend line', conditions: [{ kind: 'drawing', subject: { kind: 'price', field: 'close' }, op: 'crosses', drawing: { set_id: 'chart', drawing_id: 'zz', layout_id: OTHER } }] },
  ];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(([pid]) => { if (!sessionStorage.getItem('fx')) { sessionStorage.setItem('fx', '1'); localStorage.setItem('ml.broker.collapsed', '1');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def: 'sma', params: { length: 20 } }, { def: 'rsi', params: {}, pid }])) } }, [RSI_PID]);
  await page.route('**/api/v1/alerts**', r => {
    const u = new URL(r.request().url()), m = r.request().method();
    if (u.pathname === '/api/v1/alerts/settings') return r.fulfill({ json: { settings: {} } });
    if (u.pathname === '/api/v1/alerts/log') return r.fulfill({ json: { events: EVENTS, unread: EVENTS.filter(x => !x.read_at).length } });
    if (u.pathname === '/api/v1/alerts/log/read') { const b = JSON.parse(r.request().postData() || '{}'); reads.push(b); for (const x of EVENTS) if (!b.ids || b.ids.includes(x.event_id)) x.read_at = new Date().toISOString(); return r.fulfill({ json: { read: 1 } }) }
    if (u.pathname === '/api/v1/alerts/bulk') { const b = JSON.parse(r.request().postData()); deleted.push(...b.ids); for (const id of b.ids) { const k = list.findIndex(x => x.alert_id === id); if (k >= 0) list.splice(k, 1) } return r.fulfill({ json: { changed: b.ids.length } }) }
    if (u.pathname === '/api/v1/alerts' && m === 'POST') { const b = JSON.parse(r.request().postData()); created.push(b); const a = { ...base, ...b, alert_id: `a_${String(list.length + 10).padStart(20, '0')}` }; list.push(a); return r.fulfill({ status: 201, json: a }) }
    if (u.pathname === '/api/v1/alerts') { const t = u.searchParams.get('ticker'); const l = t ? list.filter(a => a.ticker === t) : list; return r.fulfill({ json: { alerts: l, held: list.length, unread: EVENTS.filter(x => !x.read_at).length, limits: { alerts: 1000, emails_day: null, conditions: 5 } } }) }
    if (m === 'PATCH') { const id = u.pathname.split('/').pop(), b = JSON.parse(r.request().postData()); patched.push({ id, b }); const a = list.find(x => x.alert_id === id); if (a) Object.assign(a, b, { revision: a.revision + 1 }); return r.fulfill({ json: a ?? {} }) }
    return r.fulfill({ json: {} });
  });
  await page.route('**/api/v1/live/quotes**', r => r.fulfill({ json: { live: true, worker: null, quotes: [] } }));
  await page.route('**/api/v1/watchlist/**', r => r.fulfill({ json: { lists: [], limits: [] } }));
  const boot = async () => { await page.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout: 30000 }); await page.waitForTimeout(2500) };
  await page.goto(s.origin + '/terminal-app/'); await boot();

  /* ---- L1: an alert from the SMA's legend menu names the SMA; its iid is saved with the chart's indicators ---- */
  await page.locator('.ind-more[aria-label*="Simple Moving"]').first().evaluate(b => b.click()); await page.waitForTimeout(400);
  await page.locator('.ind-menu:not([hidden]) .dr-mi').first().click(); await page.waitForTimeout(500);
  const num = page.locator('.al-dlg .al-stack input:is(.al-num,[type=number])'); if (await num.count()) await num.first().fill('4300');
  await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(900);
  const made = created.at(-1), src = made?.conditions?.[0]?.src ?? [];
  const savedInd = await page.evaluate(() => JSON.parse(localStorage.getItem('ml.ind.v1') || '[]'));
  const smaSaved = savedInd.find(x => x.def === 'sma'), rsiSaved = savedInd.find(x => x.def === 'rsi');
  const at = src[0]?.at, srcVal = at?.split('.').reduce((o, k) => o?.[k], made?.conditions?.[0]);
  check('L1: an alert made from the SMA\'s legend names it: its place holds the SMA, its iid 16 hex, no layout (none open)',
    src.length === 1 && /^[0-9a-f]{16}$/.test(src[0].iid) && !('layout_id' in src[0]) && srcVal?.indicator === 'I01', { src, srcVal });
  check('L1: the SMA\'s iid is saved with the chart\'s indicators; a pane indicator\'s iid is its pane\'s (not saved twice)',
    smaSaved?.iid === src[0]?.iid && rsiSaved?.pid === RSI_PID && !('iid' in (rsiSaved ?? {})), savedInd);

  /* ---- L1: a change of the SMA's settings sends its alert the new length, the default name renamed ---- */
  const nameBefore = made?.name ?? '';
  await page.locator('.ind-row', { hasText: 'SMA (' }).locator('[data-act="cfg"]').first().evaluate(b => b.click()); await page.waitForTimeout(600);
  const changedTo = await page.evaluate(() => { const d = document.querySelector('.idlg:not(.al-dlg)'); const inp = d && [...d.querySelectorAll('input[type=number]')][0];
    if (!inp) return null; inp.value = '50'; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); return inp.value });
  const okb = page.locator('.idlg:not(.al-dlg) [data-act="ok"]').first(); if (await okb.count()) await okb.click();
  await page.waitForTimeout(2000);
  const p = patched.find(x => x.id === list.at(-1)?.alert_id || x.b?.conditions?.[0]?.src?.[0]?.iid === src[0]?.iid);
  const newVal = p && at.split('.').reduce((o, k) => o?.[k], p.b.conditions[0]);
  check('L1: a change of the SMA\'s length sends its alert length 50, the indicator still named, its default name with the new title',
    changedTo === '50' && newVal?.params?.length === 50 && JSON.stringify(p.b.conditions[0].src) === JSON.stringify(src) && (!/20/.test(nameBefore) || /50/.test(p.b.name ?? '')), { changedTo, p, nameBefore });
  /* the RSI of another layout's alert is never sent the settings of this chart's RSI */
  await page.locator('.ind-row', { hasText: 'RSI (' }).locator('[data-act="cfg"]').first().evaluate(b => b.click()); await page.waitForTimeout(600);
  await page.evaluate(() => { const d = document.querySelector('.idlg:not(.al-dlg)'); const inp = d && [...d.querySelectorAll('input[type=number]')][0]; if (inp) { inp.value = '21'; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })) } });
  const okr = page.locator('.idlg:not(.al-dlg) [data-act="ok"]').first(); if (await okr.count()) await okr.click();
  await page.waitForTimeout(2000);
  const rsiPatched = patched.filter(x => x.id === 'a_00000000000000000001' || x.id === 'a_00000000000000000002').map(x => x.id);
  check('L1: a change of this chart\'s RSI follows its alert on this chart, not the alert of the layout Swing that names the same iid',
    rsiPatched.includes('a_00000000000000000002') && !rsiPatched.includes('a_00000000000000000001'), rsiPatched);

  /* ---- L4: an indicator alert's row marks its legend row ---- */
  await page.click('#rpRail [data-view="alerts"]'); await page.waitForTimeout(800);
  await page.locator('#alView .al-row[data-id="a_00000000000000000002"] .nm').click(); await page.waitForTimeout(400);
  const flashRow = await page.evaluate(() => document.querySelector('.ind-row.ind-flash')?.textContent ?? null);
  check('L4: a click on the RSI alert\'s row marks the RSI\'s legend row', /RSI/.test(flashRow ?? ''), flashRow);
  await page.screenshot({ path: join(OUT, 'l4_indicator_1440.png') });
  /* ---- L4: a line of another layout is named, with Open layout ---- */
  await page.waitForTimeout(2600);
  await page.locator('#alView .al-row[data-id="a_00000000000000000003"] .nm').click(); await page.waitForTimeout(700);
  const note = await page.evaluate(() => { const t = document.querySelector('.lay-toast.show'); return t ? { text: t.querySelector('span')?.textContent, act: t.querySelector('.lay-tact')?.textContent } : null });
  check('L4: a line of the layout Swing: the note names it, with an Open layout button', note?.text === 'This alert\'s line is on the layout “Swing”.' && note?.act === 'Open layout', note);
  await page.screenshot({ path: join(OUT, 'l4_other_layout_1440.png') });

  /* ---- L4: a drawing alert's row brings its line into view, chosen, its mark marked ---- */
  await page.keyboard.press('Escape');
  const cv = await page.evaluate(() => { const c = [...document.querySelectorAll('canvas')].map(c => c.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return { x: c.x, y: c.y, w: c.width, h: c.height } });
  await page.mouse.move(cv.x + cv.w * 0.6, cv.y + cv.h * 0.3); await page.keyboard.press('Alt+KeyH'); await page.waitForTimeout(250);
  await page.mouse.click(cv.x + cv.w * 0.6, cv.y + cv.h * 0.3); await page.waitForTimeout(400);
  await page.keyboard.press('Escape'); await page.mouse.click(5, 450); await page.waitForTimeout(300);
  await page.mouse.move(cv.x + cv.w * 0.7 - 20, cv.y + cv.h * 0.3 + 3); await page.mouse.move(cv.x + cv.w * 0.7, cv.y + cv.h * 0.3); await page.waitForTimeout(200);
  await page.mouse.click(cv.x + cv.w * 0.7, cv.y + cv.h * 0.3, { button: 'right' }); await page.waitForTimeout(400);
  const item = page.locator('.dr-menu.ctx:not([hidden]) .dr-mi', { hasText: 'alert on' }).first();
  if (await item.count()) { await item.click(); await page.waitForTimeout(500); await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(900) }
  const lineAlert = list.find(a => a.conditions.some(c => c.kind === 'drawing' && !c.drawing.layout_id));
  check('L4: a horizontal line drawn and its alert made', !!lineAlert, created.at(-1));
  if (lineAlert) {
    // the chart scrolled far into the past (a sideways wheel: no press, so no drawing is moved): the line's start leaves the view
    await page.mouse.move(cv.x + cv.w * 0.5, cv.y + cv.h * 0.15);
    for (let k = 0; k < 12; k++) { await page.mouse.wheel(-1500, 0); await page.waitForTimeout(60) }
    await page.mouse.click(5, 450); await page.waitForTimeout(500);
    const before = await page.evaluate(([x, w]) => [...document.querySelectorAll('.dr-alarm')].filter(m => { const f = m.getBoundingClientRect(); return f.right > x && f.left < x + w }).length, [cv.x, cv.w]);
    await page.locator(`#alView .al-row[data-id="${lineAlert.alert_id}"] .nm`).click(); await page.waitForTimeout(700);
    /* the mark in the view, on its line: the price axis label of the line (its price in the scale's box) at the mark's height */
    const after = await page.evaluate(([x, y, w, h]) => { const f = document.querySelector('.dr-alarm.dr-flash')?.getBoundingClientRect();
      return f ? { inView: f.left >= x && f.right <= x + w + 60 && f.top >= y - 10 && f.bottom <= y + h + 10, x: Math.round(f.left), y: Math.round(f.top + f.height / 2) } : null }, [cv.x, cv.y, cv.w, cv.h]);
    /* the line's pixels at the mark's height: dark on every canvas layer at ten places across the plot (the line runs the
       whole width; candles and the SMA do not), within 3 px above or below the mark's middle */
    if (after) after.onLine = await page.evaluate(([y0, x0, w0]) => {
      const dark = (x, y) => [...document.querySelectorAll('canvas')].some(c => { const r = c.getBoundingClientRect(); if (x < r.left || x >= r.right || y < r.top || y >= r.bottom) return false;
        const k = c.width / r.width, d = c.getContext('2d')?.getImageData(Math.floor((x - r.left) * k), Math.floor((y - r.top) * k), 1, 1).data; return !!d && d[3] > 150 && d[0] + d[1] + d[2] < 200 });
      for (let dy = -3; dy <= 3; dy++) { const xs = Array.from({ length: 10 }, (_, i) => x0 + w0 * (0.12 + i * 0.07)); if (xs.every(x => dark(x, y0 + dy) || dark(x, y0 + dy + 0.5))) return dy }
      return null }, [after.y, cv.x, cv.w]);
    check('L4: a click on the line alert\'s row brings the line\'s start back into view, chosen, its alarm marked on the line (out of the view before)', before === 0 && !!after?.inView && after.onLine !== null, { before, after });
    await page.screenshot({ path: join(OUT, 'l4_drawing_1440.png') });
    /* the page that opens on the alert's ticker shows it then (edge-alert-focus, kept by the row of another ticker's alert) */
    await page.evaluate(id => sessionStorage.setItem('edge-alert-focus', id), lineAlert.alert_id);
    await page.reload(); await page.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout: 30000 });
    await page.waitForFunction(() => !!document.querySelector('.dr-alarm.dr-flash'), null, { timeout: 8000 }).catch(() => {});
    const taken = await page.evaluate(() => ({ key: sessionStorage.getItem('edge-alert-focus'), flash: !!document.querySelector('.dr-alarm.dr-flash'), marks: document.querySelectorAll('.dr-alarm').length }));
    check('L4: the alert kept for the page that opens on its ticker is shown there and the key taken', taken.key === null && taken.flash, taken);
  }

  /* ---- the user 2026-12-19: in the panel's Log, Mark all read is a button (its border, its icon) and a click on an unread
     firing marks that firing read (its dot, the tab's count) ---- */
  await page.click('#rpRail [data-view="alerts"]').catch(() => {}); await page.waitForTimeout(500);
  if (!(await page.$('#alView [data-tab="log"]'))) { await page.click('#rpRail [data-view="alerts"]'); await page.waitForTimeout(500) }
  await page.locator('#alView [data-tab="log"]').click(); await page.waitForTimeout(900);
  const mark = await page.evaluate(() => { const b = [...document.querySelectorAll('#alView .rl-btn')].find(x => /Mark all read/.test(x.textContent)); if (!b) return null;
    const cs = getComputedStyle(b); return { border: parseFloat(cs.borderTopWidth), color: cs.borderTopColor, icon: !!b.querySelector('svg'), on: !b.disabled } });
  const before = await page.evaluate(() => ({ unread: document.querySelectorAll('#alView .lg-row:not(.read)').length, count: document.querySelector('#alView .al-unread')?.textContent }));
  await page.locator('#alView .lg-row:not(.read)').first().click().catch(() => {}); await page.waitForTimeout(700);
  const afterRead = await page.evaluate(() => ({ unread: document.querySelectorAll('#alView .lg-row:not(.read)').length, count: document.querySelector('#alView .al-unread')?.textContent }));
  check('the panel\'s Log: Mark all read drawn as a button (a border, its icon), on while a firing is unread', !!mark && mark.border >= 1 && !/rgba\(0, 0, 0, 0\)/.test(mark.color) && mark.icon && mark.on, mark);
  check('the panel\'s Log: a click on the unread firing marks it read (that id sent, its dot and the tab\'s count gone)',
    before.unread === 1 && before.count === '1' && afterRead.unread === 0 && !afterRead.count && JSON.stringify(reads.at(-1)) === '{"ids":[41]}', { before, afterRead, reads });
  await page.screenshot({ path: join(OUT, 'log_read_1440.png') });

  /* ---- L1: removing the SMA asks, naming its alert's ticker, and deletes the alert ---- */
  await page.locator('.ind-more[aria-label*="Simple Moving"]').first().evaluate(b => b.click()); await page.waitForTimeout(400);
  await page.locator('.ind-menu:not([hidden]) .dr-mi', { hasText: 'Remove' }).first().click(); await page.waitForTimeout(800);
  const ask = await page.evaluate(() => document.querySelector('.lay-q')?.textContent ?? document.querySelector('.lay-modal p, [role=dialog] p')?.textContent ?? null);
  const smaAlert = list.find(a => a.conditions.some(c => (c.src ?? []).some(r => r.iid === src[0]?.iid)))?.alert_id;
  await page.locator('[data-ok]').first().click(); await page.waitForTimeout(1200);
  check('L1: removing the SMA asks first, naming its alert\'s ticker, and deletes that alert with it',
    /used in an alert \(BBRI\)/.test(ask ?? '') && !!smaAlert && deleted.includes(smaAlert), { ask, smaAlert, deleted });
  check('no page error', !errors.length, errors);
  await page.close();
} finally { await browser.close(); s.close() }
console.log(`layouts_check: screenshots in ${OUT}`);
if (failures.length) { console.error(failures.join('\n')); process.exit(1) }
