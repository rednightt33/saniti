/* KS-38 (ERRORS M911; the user 2026-12-18: "Sebelum kamu deploy, saya minta screenshot hasil pengecekan disandingkan dengan
   mockup yang tadi sudah kita agree"): every box of the two agreed mockups beside the build in the same state, one picture
   per box (docs/known-slop/probe/side_by_side.mjs), for the user before the deploy.
   - the mockups' figures are shot from the files (ALERTS_MOCKUP.html, ALERTS_PAGE_MOCKUP.html, or the copies given);
   - the Terminal's states on its built page against the look checks' stand-in (terminal_look/serve.mjs), with made-up bars and
     made-up alerts (no market data), as rail_check.mjs: the legend's menu, a trend line's menu, its dialog, a channel and a
     movement, an Alpha's outputs, a line on the FL34 pane, Trigger, Expiration, Message, Notifications, the delete question,
     the rail's Alerts panel;
   - the Alerts page's on its built page with page_check.mjs's made-up rows (the table with two ticked, the Log, a row's menu,
     the empty state, the delete question);
   - the toast and the email from files given (tests/test_alerts_page.py with EDGE_SHOT_DIR writes toast.png; the email is
     drawn from app/alerts.py by email_shot.py).
   Usage (build the Terminal and the Alerts page first):
     node verification/terminal_api/alerts/mockup_pairs.mjs OUT [--dialog FILE] [--page FILE] [--shots DIR]
   OUT gets mock_*.png, build_*.png and sbs_NN.png; the notes of each pair are this file's, written after looking. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { serve } from '../terminal_look/serve.mjs';
import { compose } from '../../../docs/known-slop/probe/side_by_side.mjs';

const playwright = createRequire(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'noop.js'))('playwright');
const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null };
const OUT = args[0] && !args[0].startsWith('--') ? args[0] : 'mockup-pairs', HERE = new URL('.', import.meta.url).pathname;
const DIALOG_MOCK = opt('--dialog') || join(HERE, 'ALERTS_MOCKUP.html'), PAGE_MOCK = opt('--page') || join(HERE, 'ALERTS_PAGE_MOCKUP.html');
// ERRORS M918: every mockup the user agreed for the work; the right panels' (it replaced box 11 of ALERTS_MOCKUP)
const PANELS_MOCK = opt('--panels') || join(HERE, 'TERMINAL_RIGHT_PANELS_MOCKUP.html');
const SHOTS = opt('--shots') || OUT, DATA = join(OUT, 'data');
mkdirSync(DATA, { recursive: true });
const P = n => join(OUT, n + '.png'), notes = JSON.parse(readFileSync(join(HERE, 'mockup_pairs_notes.json'), 'utf8'));

const browser = await playwright.chromium.launch(), log = [];
const step = async (what, fn) => { try { await fn() } catch (e) { log.push(`${what}: ${String(e.message).split('\n')[0]}`); console.log('NOT REACHED', what, String(e.message).split('\n')[0]) } };
const clipOf = async (page, sels, pad = 10) => page.evaluate(([sels, pad]) => { const r = sels.flatMap(s => [...document.querySelectorAll(s)]).filter(e => e.offsetWidth).map(e => e.getBoundingClientRect());
  if (!r.length) return null; const x = Math.max(0, Math.min(...r.map(a => a.x)) - pad), y = Math.max(0, Math.min(...r.map(a => a.y)) - pad);
  return { x, y, width: Math.min(innerWidth - x, Math.max(...r.map(a => a.right)) + pad - x), height: Math.min(innerHeight - y, Math.max(...r.map(a => a.bottom)) + pad - y) } }, [sels, pad]);
const region = async (page, sels, name, pad) => { const c = await clipOf(page, sels, pad); if (!c) throw new Error(`nothing of ${sels.join(', ')}`); await page.screenshot({ path: P(name), clip: c }) };
const el = async (page, sel, name) => { const e = page.locator(sel).first(); await e.waitFor({ timeout: 4000 }); await e.screenshot({ path: P(name) }) };

try {
  /* ---------- 1. the mockups' figures ---------- */
  { const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await page.goto('file://' + DIALOG_MOCK); await page.waitForTimeout(600);
    const ids = await page.evaluate(() => { const r = []; document.querySelectorAll('section.sec').forEach(s => s.querySelectorAll('.dlg, .fig > :not(.lbl):not(.cap), .frame').forEach((e, j) => { e.dataset.shot = `${s.id}_${j}`; r.push(`${s.id}_${j}`) })); return r });
    for (const id of ids) await step(`mockup ${id}`, async () => { await page.locator(`[data-shot="${id}"]`).screenshot({ path: P(`mock_${id}`) }) });
    await page.close();
    const pg = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await pg.goto('file://' + PAGE_MOCK); await pg.waitForTimeout(600);
    await step('page mockup', async () => {
      await pg.locator('.shell').screenshot({ path: P('mock_page_alerts') });
      await pg.click('.mk-note [data-tab="log"]'); await pg.waitForTimeout(300); await pg.locator('.shell').screenshot({ path: P('mock_page_log') });
      const st = pg.locator('.sec2 .stage'); for (let i = 0; i < await st.count(); i++) await st.nth(i).screenshot({ path: P(`mock_page_stage${i}`) });
      const pop = pg.locator('.sec2 .pop'); await pop.screenshot({ path: P('mock_page_menu') });
      await pg.locator('.sec2 .card').first().screenshot({ path: P('mock_page_empty') });
      await pg.locator('.sec2 .dialog').screenshot({ path: P('mock_page_confirm') });
    });
    await pg.close();
    // the right panels' mockup: its sections, and each small panel of sections 2 and 3 (left to right, top to bottom)
    const rp = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await rp.goto('file://' + PANELS_MOCK); await rp.waitForTimeout(600);
    await step('right panels mockup', async () => {
      for (const id of ['r1', 'r4']) await rp.locator(`#${id} .frame`).first().screenshot({ path: P(`mock_rp_${id}`) });
      for (const id of ['r2', 'r3']) { const minis = rp.locator(`#${id} .mini`); for (let i = 0; i < await minis.count(); i++) await minis.nth(i).screenshot({ path: P(`mock_rp_${id}_${i}`) }) }
    });
    await rp.close();
  }

  /* ---------- 2. the Terminal (made-up bars, as rail_check.mjs) ---------- */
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
  const s = await serve(DATA, 'BBRI');
  const ALERT = { alert_id: 'a_00000000000000000001', name: 'RSI (14, close) Crossing 70', message: '{{ticker}}, {{interval}} {{name}}', ticker: 'BBRI', timeframe: '1D', conditions: [], trigger: 'bar',
    expires_at: null, notify: { toast: true, browser: true, email: false, sound: 'chime' }, status: 'active', revision: 1, created_at: '2026-12-16T03:00:00Z', updated_at: '2026-12-16T03:00:00Z', last_fired_at: null };
  const list = [ALERT];
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => log.push(`terminal page error: ${e}`));
  await page.addInitScript(() => { if (!sessionStorage.getItem('v')) { sessionStorage.setItem('v', '1'); localStorage.setItem('ml.broker.collapsed', '1');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def: 'rsi', params: {} }, { def: 'bollinger', params: {} }, { def: 'alpha_kama', params: {} }, { def: 'FL34', params: {} }])) } });
  await page.route('**/api/v1/alerts**', r => {
    const u = new URL(r.request().url()), m = r.request().method();
    if (u.pathname === '/api/v1/alerts/settings') return r.fulfill({ json: { settings: { notify: { toast: true, browser: true, email: false, sound: 'chime' }, schedule: { mode: 'market_hours' } } } });
    if (u.pathname === '/api/v1/alerts/log') return r.fulfill({ json: { events: [], unread: 0 } });
    if (u.pathname === '/api/v1/alerts' && m === 'POST') { const b = JSON.parse(r.request().postData()); const a = { ...ALERT, ...b, alert_id: `a_${String(list.length + 1).padStart(20, '0')}`, revision: 1, status: 'active' }; list.push(a); return r.fulfill({ status: 201, json: a }) }
    if (u.pathname === '/api/v1/alerts') return r.fulfill({ json: { alerts: list, held: list.length, unread: 0, limits: { alerts: 25, emails_day: 20, conditions: 5, plan_limited: true } } });
    if (m === 'PATCH') { const id = u.pathname.split('/').pop(), a = list.find(x => x.alert_id === id); return r.fulfill({ json: a ?? {} }) }
    if (m === 'DELETE') return r.fulfill({ status: 204, body: '' });
    return r.fulfill({ json: {} });
  });
  await page.route('**/api/v1/live/quotes**', r => r.fulfill({ json: { live: true, worker: null, quotes: [] } }));
  await page.route('**/api/v1/watchlist/**', r => r.fulfill({ json: { lists: [], limits: [] } }));
  await page.goto(s.origin + '/terminal-app/'); await page.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout: 30000 }); await page.waitForTimeout(3000);
  const dlg = async name => { await page.mouse.move(2, 895); await page.waitForTimeout(100); await el(page, '.al-dlg', name) };
  const esc = async (n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150) } };
  const pickOpt = async (btnSel, text) => { await page.locator(btnSel).first().click(); await page.waitForTimeout(250); await page.locator('.al-pop .al-pop-opt', { hasText: text }).first().click(); await page.waitForTimeout(250) };

  await step('box 1: the legend menu', async () => {
    // with the mouse, as a person opens it (a click from a script would show the keyboard's focus mark)
    const rowAt = await page.evaluate(() => { const r = document.querySelector('.ind-more[aria-label*="Relative Strength"]').parentElement.getBoundingClientRect(); return { x: r.x + 12, y: r.y + r.height / 2 } });
    await page.mouse.move(rowAt.x, rowAt.y); await page.waitForTimeout(250);      // the row's ⋯ shows on its hover
    const at = await page.evaluate(() => { const q = document.querySelector('.ind-more[aria-label*="Relative Strength"]').getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 } });
    await page.mouse.move(at.x, at.y); await page.waitForTimeout(150); await page.mouse.click(at.x, at.y); await page.waitForTimeout(400);
    const first = page.locator('.ind-menu:not([hidden]) .dr-mi').first(); await first.hover(); await page.waitForTimeout(150);
    const m = await clipOf(page, ['.ind-menu:not([hidden])'], 0);
    await page.screenshot({ path: P('build_s1_0'), clip: { x: Math.max(0, m.x - 340), y: Math.max(0, m.y - 110), width: m.width + 520, height: m.height + 230 } }); await esc();
  });
  const cv = await page.evaluate(() => { const c = [...document.querySelectorAll('canvas')].map(c => c.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return { x: c.x, y: c.y, w: c.width, h: c.height } });
  await step('box 1 and 2: a trend line, its menu and its dialog', async () => {
    await page.mouse.move(cv.x + cv.w * 0.4, cv.y + cv.h * 0.3); await page.keyboard.press('Alt+KeyT'); await page.waitForTimeout(200);
    await page.mouse.click(cv.x + cv.w * 0.35, cv.y + cv.h * 0.35); await page.waitForTimeout(150); await page.mouse.click(cv.x + cv.w * 0.75, cv.y + cv.h * 0.2); await page.waitForTimeout(400);
    await esc(); await page.mouse.click(5, 450); await page.waitForTimeout(300);
    const mx = cv.x + cv.w * 0.55, my = cv.y + cv.h * 0.275;
    await page.mouse.move(mx - 20, my + 3); await page.mouse.move(mx, my); await page.waitForTimeout(200); await page.mouse.click(mx, my, { button: 'right' }); await page.waitForTimeout(400);
    const m = await clipOf(page, ['.dr-menu.ctx:not([hidden])'], 0);
    await page.screenshot({ path: P('build_s1_1'), clip: { x: Math.max(0, m.x - 420), y: Math.max(0, m.y - 140), width: m.width + 440, height: m.height + 180 } });
    await page.locator('.dr-menu.ctx:not([hidden]) .dr-mi', { hasText: 'Add alert' }).first().click(); await page.waitForTimeout(500);
    await dlg('build_s2_1');
    await page.locator('.al-dlg .al-op').first().click(); await page.waitForTimeout(250); await region(page, ['.al-dlg', '.al-pop'], 'build_s2_0', 8); await esc();
    await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(900);
    await page.mouse.click(5, 450); await page.waitForTimeout(500);
    const mark = page.locator('.dr-alarm').first(); await mark.hover(); await page.waitForTimeout(500);
    await region(page, ['.dr-alarm', '.dr-tip:not([hidden]), .ttip:not([hidden]), [role=tooltip]'], 'build_s1_2', 60);
  });
  await step('box 3: a channel and a movement', async () => {
    await page.click('#alertBtn'); await page.waitForTimeout(500);
    await pickOpt('.al-dlg .al-op', 'Entering Channel');
    const sides = page.locator('.al-dlg .al-pair.al-eq .al-pick'); if (await sides.count()) {
      await sides.nth(0).click(); await page.waitForTimeout(200); await page.locator('.al-pop .al-pop-opt', { hasText: 'Upper' }).first().click().catch(() => esc()); await page.waitForTimeout(200);
      await sides.nth(1).click(); await page.waitForTimeout(200); await page.locator('.al-pop .al-pop-opt', { hasText: 'Lower' }).first().click().catch(() => esc()); await page.waitForTimeout(200) }
    await page.click('.al-dlg .al-addc'); await page.waitForTimeout(300);
    await pickOpt('.al-dlg .al-src >> nth=1', 'RSI');
    await pickOpt('.al-dlg .al-op >> nth=1', 'Moving Up');
    const nums = page.locator('.al-dlg .al-pair.al-pn input'); await nums.nth(0).fill('10'); await nums.nth(1).fill('5');
    await pickOpt('.al-dlg .al-exp', '1 month');
    await dlg('build_s3_1');
    await page.locator('.al-dlg .al-op').first().click(); await page.waitForTimeout(250); await el(page, '.al-pop', 'build_s3_0'); await esc(); await esc();
  });
  await step('box 4: an Alpha and its outputs', async () => {
    await page.locator('.ind-more[aria-label*="KAMA"]').first().evaluate(b => b.click()); await page.waitForTimeout(400);
    await page.locator('.ind-menu:not([hidden]) .dr-mi').first().click(); await page.waitForTimeout(500);
    await page.locator('.al-dlg .al-pair.al-pr > :nth-child(2)').first().click(); await page.waitForTimeout(300);
    await region(page, ['.al-dlg .al-stack', '.al-pop'], 'build_s4_0', 12); await esc();
    const out = page.locator('.al-dlg .al-pair.al-pr > :nth-child(2)').first(); await out.click(); await page.waitForTimeout(250);
    const st = page.locator('.al-pop .al-pop-head', { hasText: 'States' }); if (await st.count()) { await page.locator('.al-pop .al-pop-head:has-text("States") + .al-pop-opt').click(); await page.waitForTimeout(250);
      await pickOpt('.al-dlg .al-stack .al-pair.al-pr ~ .al-pick, .al-dlg .al-stack .al-pair.al-pn .al-pick', 'Holds for');
      await el(page, '.al-dlg .al-stack', 'build_s4_2') } else await esc();
    const out2 = page.locator('.al-dlg .al-pair.al-pr > :nth-child(2)').first(); await out2.click(); await page.waitForTimeout(250);
    const ct = page.locator('.al-pop .al-pop-head', { hasText: 'Categories' }); if (await ct.count()) { await page.locator('.al-pop .al-pop-head:has-text("Categories") + .al-pop-opt').click(); await page.waitForTimeout(250);
      await el(page, '.al-dlg .al-stack', 'build_s4_3') } else await esc();
    await esc(2);
  });
  await step('box 5: a line on the FL34 pane', async () => {
    const fp = await page.evaluate(() => { const r = [...document.querySelectorAll('.ind-row')].find(e => /Institutional/.test(e.textContent))?.getBoundingClientRect(); return r ? { x: r.x, y: r.y } : null });
    const hx = fp.x + 600, hy = fp.y + 55;
    await page.mouse.move(hx, hy); await page.keyboard.press('Alt+KeyH'); await page.waitForTimeout(300); await page.mouse.click(hx, hy); await page.waitForTimeout(400);
    await esc(); await page.mouse.click(5, 450); await page.waitForTimeout(300);
    await page.mouse.move(hx + 90, hy + 3); await page.mouse.move(hx + 100, hy); await page.waitForTimeout(200); await page.mouse.click(hx + 100, hy, { button: 'right' }); await page.waitForTimeout(400);
    await page.locator('.dr-menu.ctx:not([hidden]) .dr-mi', { hasText: 'Add alert' }).first().click(); await page.waitForTimeout(500);
    await dlg('build_s5_1');
    await page.locator('.al-dlg .al-trig').click(); await page.waitForTimeout(250); await region(page, ['.al-dlg', '.al-pop'], 'build_s5_2', 8); await esc(); await esc();
  });
  await step('boxes 6-8: Trigger, Expiration, Message, Notifications', async () => {
    await page.click('#alertBtn'); await page.waitForTimeout(500);
    await page.locator('.al-dlg .al-stack input').first().fill('4,300'.replace(',', ''));
    await page.locator('.al-dlg .al-trig').click(); await page.waitForTimeout(250); await el(page, '.al-pop', 'build_s6_1'); await esc();
    await page.locator('.al-dlg .al-exp').click(); await page.waitForTimeout(250); await el(page, '.al-pop', 'build_s6_2'); await esc();
    await page.locator('.al-dlg .al-msgbtn').first().click(); await page.waitForTimeout(300);
    await page.locator('.al-dlg .al-add').click(); await page.waitForTimeout(250); await dlg('build_s7_1');
    await page.click('.al-dlg .al-backbtn'); await page.waitForTimeout(300);
    await page.locator('.al-dlg .al-msgbtn').last().click(); await page.waitForTimeout(300);
    await page.locator('.al-dlg .al-sched').click(); await page.waitForTimeout(250); await region(page, ['.al-dlg', '.al-pop'], 'build_s8_1', 8); await esc();
    await esc(2);
  });
  await step('box 9: removing a drawing with an alert', async () => {
    const mx = cv.x + cv.w * 0.55, my = cv.y + cv.h * 0.275;
    await page.mouse.move(mx - 20, my + 3); await page.mouse.move(mx, my); await page.waitForTimeout(200); await page.mouse.click(mx, my, { button: 'right' }); await page.waitForTimeout(400);
    await page.locator('.dr-menu.ctx:not([hidden]) .dr-mi', { hasText: 'Remove' }).first().click(); await page.waitForTimeout(400);
    await el(page, '.lay-dlg', 'build_s9_0'); await esc();
  });
  await step('box 11: the rail\'s Alerts panel', async () => {
    await esc(2); await page.locator('#rpRail [data-view="alerts"]').click({ timeout: 8000 }); await page.waitForTimeout(800); await el(page, '#brokerPanel', 'build_s11_0');
  });
  await page.close();

  /* ---------- 2b. the right panels (TERMINAL_RIGHT_PANELS_MOCKUP sections 1-4) on made-up lists and alerts ---------- */
  await step('the right panels', async () => {
    const T = ['BBRI', 'MBMA', 'INCO', 'ANTM', 'PTBA', 'UNTR', 'MDKA', 'ADRO', 'ITMG', 'TINS', 'MEDC', 'MPMX', 'MTEL'];
    const N = ['Bank Rakyat Indonesia', 'Merdeka Battery', 'Vale Indonesia', 'Aneka Tambang', 'Bukit Asam', 'United Tractors', 'Merdeka Copper', 'Alamtri', 'Indo Tambangraya', 'Timah', 'Medco Energi', 'Mitra Pinasthika', 'Dayamitra Telekom.'];
    const stocks = { prices_through: '2026-12-16', ticker: T, name: N, last: [4200, 392, 3490, 2560, 2710, 24800, 1605, 2240, 23150, 1035, 1290, 1180, 640],
      r1d: [1.2, 3.16, 1.16, 0.39, 0, -0.1, -0.93, -1.32, -1.8, -2.36, 0.5, -0.4, 0.8], events: { INCO: [['RUPS', '2026-12-19', '']] }, event_days: 30 };
    const lists = [{ id: 'wl_1', name: 'Mining', position: 0, indicators: null, tickers: ['BBRI', 'MBMA', 'INCO', 'ANTM', 'PTBA', 'UNTR', 'MDKA', 'ADRO', 'ITMG', 'TINS'].map((t, i) => ({ ticker: t, position: i })) },
      { id: 'wl_2', name: 'Banks', position: 1, indicators: null, tickers: [{ ticker: 'BBRI', position: 0 }] }, { id: 'wl_3', name: 'Short-term ideas', position: 2, indicators: null, tickers: [] }];
    const iso = ms => new Date(ms).toISOString(), now = Date.now();
    const mkA = (id, name, t, tf, st, cond, last) => ({ ...ALERT, alert_id: `a_${String(id).padStart(20, '0')}`, name, ticker: t, timeframe: tf, status: st, conditions: [cond], last_fired_at: last, created_at: iso(now - 9 * 864e5) });
    const dc = { kind: 'drawing', subject: { kind: 'price', field: 'close' }, op: 'crosses', drawing: { set_id: 'chart', drawing_id: 'd' } };
    const ic = { kind: 'test', test: { kind: 'event', signal: { lhs: { kind: 'indicator', indicator: 'I13', output: 'rsi' }, op: 'crosses', rhs: { value: 70 } } } };
    const fc = { kind: 'test', test: { kind: 'event', signal: { lhs: { kind: 'flow', metric: 'FL34', output: 'value' }, op: 'crosses_above', rhs: { value: 12.7 } } } };
    const AL = [mkA(1, 'BBRI trend line break', 'BBRI', '1D', 'active', dc, iso(now - 864e5)), mkA(2, 'Institutional vs Retail Net Crossing Up 12.7%', 'BBRI', '1D', 'active', fc, iso(now - 864e5)),
      mkA(3, 'RSI (14, close) Crossing 70', 'BBCA', '1D', 'triggered', ic, iso(now - 2 * 864e5)), mkA(4, 'Alpha KAMA ENTER LONG', 'TLKM', '1h', 'active', ic, iso(now - 3 * 864e5)),
      mkA(5, 'Close Entering Channel BB (20, 2)', 'BBRI', '15m', 'expired', ic, iso(now - 8 * 864e5)), mkA(6, 'WT1 Currently Oversold · holds 3 bars', 'ADRO', '4h', 'paused', ic, iso(now - 9 * 864e5))];
    const EV = [{ event_id: 3, alert_id: AL[0].alert_id, alert_name: AL[0].name, ticker: 'BBRI', timeframe: '1D', fired_at: iso(now - 3600e3), bar_time: '2026-12-17', data_date: null, late: false, message: 'Close 4,260 crossed the line at 4,248 · 1D bar of Thu 17 Dec', sent: { toast: 'sent', browser: 'sent' }, read_at: null },
      { event_id: 2, alert_id: AL[1].alert_id, alert_name: AL[1].name, ticker: 'BBRI', timeframe: '1D', fired_at: iso(now - 7200e3), bar_time: null, data_date: '2026-12-16', late: false, message: 'Crossing Up 12.7% (now 13.4%) · broker data of Tue 16 Dec', sent: { browser: 'sent', email: 'sent' }, read_at: null },
      { event_id: 1, alert_id: AL[2].alert_id, alert_name: AL[2].name, ticker: 'BBCA', timeframe: '1D', fired_at: iso(now - 2 * 864e5), bar_time: '2026-12-16', data_date: null, late: false, message: 'RSI 70.8 crossed 70 on the 1D bar of Tue 16 Dec. Once only: stopped.', sent: { browser: 'sent', email: 'sent' }, read_at: iso(now - 864e5) }];
    const s2 = await serve(DATA, 'BBRI');
    const shotPanel = async (pg, name) => { await pg.mouse.move(2, 895); await pg.waitForTimeout(150); await pg.locator('#brokerPanel').screenshot({ path: P(name) }) };
    const open = async (empty = false) => {
      const pg = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
      pg.on('pageerror', e => log.push(`panels page error: ${e}`));
      await pg.addInitScript(() => { if (!sessionStorage.getItem('v')) { sessionStorage.setItem('v', '1'); localStorage.setItem('ml.broker.collapsed', '0'); localStorage.setItem('ml.wl.list', 'wl_1') } });
      await pg.route('**/api/v1/alerts**', r => { const u = new URL(r.request().url());
        if (u.pathname === '/api/v1/alerts/settings') return r.fulfill({ json: { settings: {} } });
        if (u.pathname === '/api/v1/alerts/log') return r.fulfill({ json: { events: EV, unread: 2 } });
        if (u.pathname === '/api/v1/alerts') return r.fulfill({ json: { alerts: AL, held: AL.length, unread: 2, limits: { alerts: 25, emails_day: 20, conditions: 5, plan_limited: true } } });
        return r.fulfill({ json: {} }) });
      await pg.route('**/api/v1/live/quotes**', r => r.fulfill({ json: { live: false, worker: null, quotes: [] } }));
      await pg.route('**/api/v1/watchlist/**', r => { const u = new URL(r.request().url());
        if (u.pathname.endsWith('/lists')) return r.fulfill({ json: { lists: empty ? [] : lists, limits: [{ name: 'tickers', value: 50, unit: 'stocks', rule: '' }, { name: 'lists', value: 20, unit: 'lists', rule: '' }] } });
        if (u.pathname.endsWith('/index')) return r.fulfill({ json: { finished_at: null, files: { 'watchlist-stocks': { sha256: 'a'.repeat(64) }, 'watchlist-radar': { sha256: 'b'.repeat(64) } } } });
        if (u.pathname.includes('/file/watchlist-radar')) return r.fulfill({ json: { radar_date: '2026-12-16', radar: { PTBA: ['S6'] } } });
        if (u.pathname.includes('/file/')) return r.fulfill({ json: stocks });
        return r.fulfill({ json: {} }) });
      await pg.goto(s2.origin + '/terminal-app/'); await pg.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout: 30000 }); await pg.waitForTimeout(2500);
      await pg.click('#rpRail [data-view="watchlist"]'); await pg.waitForTimeout(900);
      return pg;
    };
    let pg = await open();
    await shotPanel(pg, 'build_rp_r1');
    await pg.locator('#wlView .rl-ssel').first().click(); await pg.waitForTimeout(250); await region(pg, ['#brokerPanel', '.rl-menu'], 'build_rp_r2_0', 0); await pg.keyboard.press('Escape');
    await pg.locator('#wlView .rl-act').first().click(); await pg.waitForTimeout(200); await pg.keyboard.type('ME'); await pg.waitForTimeout(300); await shotPanel(pg, 'build_rp_r2_1'); await pg.keyboard.press('Escape');
    await pg.locator('#wlView .rl-ssel.rl-right').click(); await pg.waitForTimeout(200); await pg.locator('.rl-menu .rl-mi', { hasText: 'Radar' }).click(); await pg.waitForTimeout(300);
    await pg.locator('#wlView .rl-act').nth(1).click(); await pg.waitForTimeout(250); await region(pg, ['#brokerPanel', '.rl-menu'], 'build_rp_r2_3', 0); await pg.keyboard.press('Escape');
    await pg.click('#rpRail [data-view="alerts"]'); await pg.waitForTimeout(900);
    await pg.locator('#alView .al-row').nth(1).hover(); await pg.waitForTimeout(150); await pg.locator('#brokerPanel').screenshot({ path: P('build_rp_r3_0') });
    await pg.click('#alView [data-tab="log"]'); await pg.waitForTimeout(700); await shotPanel(pg, 'build_rp_r3_1');
    await pg.click('#alView [data-tab="list"]'); await pg.waitForTimeout(300);
    await pg.locator('#alView .rl-act').nth(1).click(); await pg.waitForTimeout(250); await region(pg, ['#brokerPanel', '.rl-menu'], 'build_rp_r3_2', 0); await pg.keyboard.press('Escape');
    await pg.click('#rpRail [data-view="alerts"]'); await pg.waitForTimeout(500);       // folded: the rail alone
    await pg.locator('#brokerPanel').screenshot({ path: P('build_rp_r4') });
    await pg.close();
    pg = await open(true); await shotPanel(pg, 'build_rp_r2_2'); await pg.close();
    await s2.close?.();
  });
  await s.close?.();

  /* ---------- 3. the Alerts page (page_check.mjs's made-up rows) ---------- */
  const DIST = new URL('../../../apps/edge-bff/alerts/dist/', import.meta.url).pathname;
  const now = Date.now(), iso = ms => new Date(ms).toISOString(), notify = { toast: true, browser: true, email: false, sound: 'chime' };
  const mk = (id, name, ticker, tf, status, trig, cond, last, exp, n = notify) => ({ alert_id: `a_${String(id).padStart(20, '0')}`, name, message: '{{ticker}}, {{interval}} at {{close}}',
    ticker, timeframe: tf, conditions: [cond], trigger: trig, expires_at: exp, notify: n, status, revision: 1, created_at: iso(now - 864e5), updated_at: iso(now - 864e5), last_fired_at: last });
  const price = { kind: 'test', test: { kind: 'event', signal: { lhs: { kind: 'price', field: 'close' }, op: 'crosses', rhs: { value: 2548 } } } };
  const rsi = { kind: 'test', test: { kind: 'state', lhs: { kind: 'indicator', indicator: 'I13', output: 'rsi' }, op: 'gt', rhs: { value: 70 } } };
  const alpha = { kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: { kind: 'indicator', indicator: 'I58', output: 'long' }, op: 'crosses_above', rhs: { value: 0.5 } } } };
  const flow = { kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: { kind: 'flow', metric: 'FL34', output: 'value' }, op: 'crosses_above', rhs: { value: 12.7 } } } };
  const drawing = { kind: 'drawing', subject: { kind: 'price', field: 'close' }, op: 'crosses', drawing: { set_id: 's', drawing_id: 'd' } };
  const ALERTS = [
    { ...mk(1, 'AAAQ trend line break', 'AAAQ', '1D', 'active', 'bar', drawing, iso(now - 3600e3), null), drawing_kinds: { 's/d': 'trend-line' } },
    mk(2, 'Alpha KAMA ENTER LONG', 'BBBQ', '1h', 'active', 'bar_close', alpha, iso(now - 7200e3), iso(now + 30 * 864e5)),
    mk(3, 'Institutional vs Retail Net Crossing Up 12.7%', 'AAAQ', '1D', 'active', 'bar', flow, iso(now - 9000e3), null, { ...notify, sound: null, email: true }),
    mk(4, 'RSI (14, close) Crossing 70', 'CCCQ', '1D', 'triggered', 'once', rsi, iso(now - 864e5), null),
    mk(5, 'Close Crossing 4,310', 'DDDQ', '15m', 'expired', 'bar', price, iso(now - 8 * 864e5), iso(now - 7 * 864e5), { ...notify, browser: false, sound: null }),
    mk(6, 'Close Crossing 1,050', 'EEEQ', '4h', 'paused', 'minute', price, null, null),
  ];
  const EVENTS = [
    { event_id: 3, alert_id: ALERTS[0].alert_id, alert_name: ALERTS[0].name, ticker: 'AAAQ', timeframe: '1D', fired_at: iso(now - 3600e3), bar_time: '2026-12-17', data_date: null, late: false, data_words: '1D bar of Thu 17 Dec', message: 'Close 2,560 crossed the trend line at 2,548', sent: { toast: 'sent', browser: 'sent' }, read_at: null },
    { event_id: 2, alert_id: ALERTS[2].alert_id, alert_name: ALERTS[2].name, ticker: 'AAAQ', timeframe: '1D', fired_at: iso(now - 9000e3), bar_time: null, data_date: '2026-12-16', late: false, data_words: 'Broker data of Wed 16 Dec', message: 'Net % 13.4% crossed up 12.7%', sent: { toast: 'sent', email: 'email_failed' }, read_at: iso(now - 8000e3) },
    { event_id: 1, alert_id: ALERTS[5].alert_id, alert_name: ALERTS[5].name, ticker: 'EEEQ', timeframe: '4h', fired_at: iso(now - 4 * 864e5), bar_time: '2026-12-13 09:00', data_date: null, late: false, data_words: '4h bar of Sat 13 Dec, 09:00', message: 'Close 1,052 crossed 1,050', sent: { toast: 'muted_schedule' }, read_at: iso(now - 3 * 864e5) },
  ];
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
  const pageOf = async (alerts) => {
    const pg = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await pg.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.pathname.startsWith('/alerts-app/')) { const f = join(DIST, u.pathname.slice('/alerts-app/'.length) || 'index.html'); return r.fulfill({ status: 200, contentType: TYPES[extname(f)] || 'application/octet-stream', body: readFileSync(existsSync(f) ? f : join(DIST, 'index.html')) }) }
      if (u.pathname === '/api/v1/auth/session') return r.fulfill({ json: { csrf_token: 'c'.repeat(32), login: 'admin', access: { capabilities: ['*'] } } });
      if (u.pathname === '/api/v1/alerts/log') return r.fulfill({ json: { events: alerts.length ? EVENTS : [], unread: alerts.length ? 1 : 0, total: alerts.length ? 3 : 0 } });
      if (u.pathname === '/api/v1/alerts/settings') return r.fulfill({ json: { settings: { notify, schedule: { mode: 'market_hours' } } } });
      if (u.pathname === '/api/v1/alerts/bulk') return r.fulfill({ json: { changed: 2 } });
      if (u.pathname === '/api/v1/alerts') return r.fulfill({ json: { alerts, held: alerts.length, unread: 1, limits: { alerts: 25, emails_day: 20, conditions: 5, plan_limited: true } } });
      if (u.pathname === '/api/terminal/v1/state') return r.fulfill({ json: { price_through: '2026-12-17', broker_through: '2026-12-16' } });
      return r.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
    });
    await pg.goto('http://edge.test/alerts-app/'); await pg.waitForTimeout(1200); return pg;
  };
  await step('the Alerts page', async () => {
    const pg = await pageOf(ALERTS);
    const boxes = pg.locator('tbody tr[data-id] input[data-act=pick]'); await boxes.nth(0).check(); await boxes.nth(1).check(); await pg.mouse.move(5, 890);
    await pg.screenshot({ path: P('build_page_alerts') });
    await pg.click('tbody tr[data-id] [data-act=menu]'); await pg.waitForTimeout(250); await el(pg, '.pop', 'build_page_menu'); await pg.keyboard.press('Escape');
    await pg.click('.bulk [data-v=delete]'); await pg.waitForTimeout(250); await el(pg, '.dialog', 'build_page_confirm'); await pg.keyboard.press('Escape');
    await pg.click('.bulk [data-v=pause]'); await pg.waitForTimeout(600); await el(pg, '#toast', 'build_page_toast');
    await pg.click('[data-act=tab][data-v=log]'); await pg.waitForTimeout(300); await pg.mouse.move(5, 890); await pg.screenshot({ path: P('build_page_log') });
    await pg.close();
    const pe = await pageOf([]); await el(pe, '.card.empty', 'build_page_empty'); await pe.close();
  });

  /* ---------- 4. the pairs ---------- */
  const T = k => (existsSync(P(k)) ? P(k) : null), S = k => (existsSync(join(SHOTS, k)) ? join(SHOTS, k) : null);
  const pairs = [
    ['1 · Membuat alert: menu legend', 'mock_s1_0', ['build_s1_0']],
    ['1 · Membuat alert: menu klik kanan garis, dan tanda alarm', 'mock_s1_1', ['build_s1_1', 'build_s1_2']],
    ['2 · Dialog: harga terhadap garis gambar', 'mock_s2_1', ['build_s2_1', 'build_s2_0']],
    ['3 · Dialog: indikator, channel, AND, movement', 'mock_s3_1', ['build_s3_1', 'build_s3_0']],
    ['4 · Dialog: sinyal, keadaan, kategori Alpha', 'mock_s4_0', ['build_s4_0', 'build_s4_2', 'build_s4_3']],
    ['5 · Dialog: garis di panel Flow (FL34)', 'mock_s5_1', ['build_s5_1', 'build_s5_2']],
    ['6 · Trigger', 'mock_s6_1', ['build_s6_1']],
    ['6 · Expiration', 'mock_s6_2', ['build_s6_2']],
    ['7 · Message dan placeholder', 'mock_s7_1', ['build_s7_1']],
    ['8 · Notifications', 'mock_s8_1', ['build_s8_1']],
    ['9 · Menghapus gambar yang punya alert', 'mock_s9_0', ['build_s9_0']],
    ['10 · Toast', 'mock_s10_1', [S('toast.png')], { build: 1 }],
    ['10 · Email', 'mock_s10_3', [S('email.png')]],
    ['Panel kanan 1 · Rel ikon dan panel Watchlist di Terminal', 'mock_rp_r1', ['build_rp_r1']],
    ['Panel kanan 2 · Watchlist: pilihan list', 'mock_rp_r2_0', ['build_rp_r2_0']],
    ['Panel kanan 2 · Watchlist: + mencari ticker', 'mock_rp_r2_1', ['build_rp_r2_1']],
    ['Panel kanan 2 · Watchlist: belum ada list', 'mock_rp_r2_2', ['build_rp_r2_2']],
    ['Panel kanan 2 · Watchlist: menu ⋯ dan Show Radar', 'mock_rp_r2_3', ['build_rp_r2_3']],
    ['Panel kanan 3 · Alerts: daftar (kursor di baris kedua)', 'mock_rp_r3_0', ['build_rp_r3_0']],
    ['Panel kanan 3 · Alerts: Log', 'mock_rp_r3_1', ['build_rp_r3_1']],
    ['Panel kanan 3 · Alerts: menu ⋯', 'mock_rp_r3_2', ['build_rp_r3_2']],
    ['Panel kanan 4 · Panel dilipat', 'mock_rp_r4', ['build_rp_r4']],
    ['Halaman Alerts: tab Alerts (dua baris dipilih)', 'mock_page_alerts', ['build_page_alerts']],
    ['Halaman Alerts: tab Log', 'mock_page_log', ['build_page_log']],
    ['Halaman Alerts: menu baris', 'mock_page_menu', ['build_page_menu']],
    ['Halaman Alerts: keadaan kosong', 'mock_page_empty', ['build_page_empty']],
    ['Halaman Alerts: toast setelah aksi massal', 'mock_page_stage0', ['build_page_toast']],
    ['Halaman Alerts: konfirmasi hapus', 'mock_page_confirm', ['build_page_confirm']],
  ].map(([title, mock, builds, dsf]) => ({ title, mock: T(mock), build: builds.map(b => (b && b.startsWith('/') ? b : b && T(b))).filter(Boolean), notes: notes[title] ?? [], ...(dsf ? { dsf } : {}) }));
  const files = await compose(pairs, OUT, { mockLabel: 'Mockup yang disepakati', buildLabel: 'Hasil build' });
  console.log(files.join('\n'));
} finally { await browser.close() }
if (log.length) console.log('NOT REACHED:\n' + log.join('\n'));
