/* EXEC-ALERT-TELEGRAM (KS-38; ALERT_TELEGRAM_MOCKUP.html v1, "ini sudah cocok" 2026-12-23): "Send to Telegram" in the Terminal's
   alert dialog and in the Alerts page's Notification settings, on the built pages, made-up bars and a stand-in of
   /api/v1/alerts/telegram whose chat is linked, blocked or absent as each step needs (no market data, no Telegram).
   - each state's figure of the mockup beside the build's, one picture per state (docs/known-slop/probe/side_by_side.mjs), and
     both measured: the place, size, font, colour, border and radius of every part;
   - every interaction: link (the code, Open Telegram, Start, back to the alert that was being made), Cancel, Esc, an expired
     code, a refusal, test, turn on for all, disconnect, save; 1440, 390 and 360 px, light and dark on the Alerts page.
   Usage (build the Terminal and the Alerts page first): node verification/terminal_api/alerts/telegram_pairs.mjs OUT   (exit 1 on a failure) */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { serve } from '../terminal_look/serve.mjs';
import { compose } from '../../../docs/known-slop/probe/side_by_side.mjs';
import { measure as slops } from '../../../docs/known-slop/probe/measure.mjs';

const playwright = createRequire(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'noop.js'))('playwright');
const OUT = process.argv[2] || 'telegram-pairs', HERE = new URL('.', import.meta.url).pathname, DATA = join(OUT, 'data');
mkdirSync(DATA, { recursive: true });
const P = n => join(OUT, n + '.png'), log = [], browser = await playwright.chromium.launch();
const bad = (what, detail) => { log.push(what); console.log('FAIL', what, detail === undefined ? '' : JSON.stringify(detail)) };
const eq = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad(what, { got, want }) };
const step = async (what, fn) => { try { await fn() } catch (e) { bad(`${what}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`) } };

/* every part of a figure: its place in the window and its look. `root` runs in the page (a shadow root for the mockup). */
const PARTS = { term: ['.idlg-head', '.al-subhead span', '.al-ntf', '.al-ntf-l .idlg-cb', '.al-ntf-l b', '.al-ntf-l span span', '.al-ntf-x button', '.al-ntf-sched', '.al-foot-note', '.tg-qr', '.tg-steps li', '.tg-steps i', '.tg-wait', '.idlg-foot', '.idlg-foot .idlg-btn'],
  set: ['.dialog-head strong', '.fs legend', '.tgrow', '.tgrow strong', '.tgrow span', '.tgrow .btn', '.tgall'] };
const measure = (el, sels) => { const root = el.shadowRoot || el, box = (el.shadowRoot ? root.firstElementChild : el).getBoundingClientRect(), out = {};
  for (const s of sels) out[s] = [...root.querySelectorAll(s)].filter(e => e.offsetWidth).map(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e);
    return { x: Math.round(r.x - box.x), y: Math.round(r.y - box.y), w: Math.round(r.width), h: Math.round(r.height), font: `${c.fontSize} ${c.fontWeight}`, color: c.color, bg: c.backgroundColor, line: `${c.borderTopWidth} ${c.borderTopWidth === '0px' ? '' : c.borderTopColor}`, radius: c.borderTopLeftRadius, text: e.children.length ? undefined : e.textContent.trim() } });
  return { w: Math.round(box.width), h: Math.round(box.height), parts: out } };
const mocks = {}, builds = {};
const compare = name => { const a = mocks[name], b = builds[name]; if (!a || !b) { bad(`${name}: not measured`); return }
  const lines = []; if (a.w !== b.w || a.h !== b.h) lines.push(`window ${a.w}×${a.h} → ${b.w}×${b.h}`);
  for (const s of Object.keys(a.parts)) { const m = a.parts[s], n = b.parts[s]; if (m.length !== n.length) { lines.push(`${s}: ${m.length} → ${n.length}`); continue }
    m.forEach((x, i) => { const y = n[i], d = Object.keys(x).filter(k => typeof x[k] === 'number' ? Math.abs(x[k] - y[k]) > 1 : x[k] !== y[k]); if (d.length) lines.push(`${s}[${i}] ${d.map(k => `${k} ${x[k]} → ${y[k]}`).join(', ')}`) }) }
  console.log(`== ${name}: ${lines.length ? '' : 'the same'}`); for (const l of lines) console.log('   ' + l); return lines };

/* the account's Telegram as the server would answer it */
const WHO = { name: 'Daniel', username: 'daniel_example', linked_at: '2026-12-23T03:12:00+00:00' };
const TG = { available: true, link: null, codes: 0, life: 600e3, refuse: false, calls: [] };
const tgState = () => ({ available: TG.available, link: TG.link });
const refuse = (r, status, code, message) => r.fulfill({ status, json: { error: { code, message } } });
function telegram(r, u, m) {
  if (!u.pathname.startsWith('/api/v1/alerts/telegram')) return false;
  const what = u.pathname.slice('/api/v1/alerts/telegram'.length); TG.calls.push(`${m} ${what}`);
  if (what === '/link') { if (TG.refuse) { refuse(r, 503, 'TELEGRAM_NOT_READY', 'Telegram cannot be linked right now. Wait a minute, then try again.'); return true }
    TG.codes++; r.fulfill({ json: { url: `https://t.me/edge_alerts_example_bot?start=${'A'.repeat(42)}${TG.codes}`, expires_at: new Date(Date.now() + TG.life).toISOString() } }); return true }
  if (what === '/test') { if (TG.link?.status !== 'linked') refuse(r, 409, 'TELEGRAM_BLOCKED', 'Telegram cannot reach you: the EDGE Alerts bot is blocked. Unblock it in Telegram, then link again.'); else r.fulfill({ json: { sent: true } }); return true }
  if (m === 'DELETE') TG.link = null;
  r.fulfill({ json: tgState() }); return true;
}
/** the known slops of the open window (docs/known-slop probe): a FAIL row fails, a look row is printed */
const slop = async (page, root, what) => { for (const r of await page.evaluate(slops, { root, frame: null })) if (r.level === 'fail') bad(`${what}: ${r.cls} ${r.kind}`, r); else console.log('look', what, r.cls, r.kind, r.at, r.text, r.px) };
const shot = async (loc, name) => { await loc.first().waitFor({ timeout: 5000 }); await loc.first().screenshot({ path: P(name) }) };

const mock = async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await page.goto('file://' + join(HERE, 'ALERT_TELEGRAM_MOCKUP.html')); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400);
  for (const k of ['off', 'link', 'on', 'blocked']) { const l = page.locator(`[data-term="${k}"]`); mocks[`term_${k}`] = await l.evaluate(measure, PARTS.term); await shot(l, `mock_term_${k}`) }
  for (const k of ['off', 'on']) { const l = page.locator(`[data-set="${k}"]`); mocks[`set_${k}`] = await l.evaluate(measure, PARTS.set); await shot(l, `mock_set_${k}`) }
  await page.close();
};

/* ---------- the Terminal ---------- */
const terminal = async (width) => {
  const full = width === 1440, page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(6000); page.on('pageerror', e => bad(`terminal page error: ${e}`));
  await page.addInitScript(() => { window.__opened = []; window.open = (u, t, f) => { window.__opened.push([u, t, f]); return null } });
  let sent = null;
  Object.assign(TG, { available: true, link: null, life: 600e3, refuse: false });
  await page.route('**/api/v1/alerts**', r => {
    const u = new URL(r.request().url()), m = r.request().method();
    if (telegram(r, u, m)) return;
    if (u.pathname === '/api/v1/alerts/settings') return r.fulfill({ json: { settings: { notify: { toast: true, browser: true, email: false, telegram: false, sound: 'chime' }, schedule: { mode: '24/7' } } } });
    if (u.pathname === '/api/v1/alerts/log') return r.fulfill({ json: { events: [], unread: 0 } });
    if (u.pathname === '/api/v1/alerts' && m === 'POST') { sent = JSON.parse(r.request().postData()); return r.fulfill({ status: 201, json: { ...sent, alert_id: 'a_1', revision: 1, status: 'active' } }) }
    if (u.pathname === '/api/v1/alerts') return r.fulfill({ json: { alerts: [], held: 0, line_held: 0, unread: 0, limits: { alerts: 25, line_alerts: 5, emails_day: 20, conditions: 5, plan_limited: true } } });
    return r.fulfill({ json: {} });
  });
  await page.route('**/qrcode-generator.js', r => r.fulfill({ contentType: 'text/javascript', body: readFileSync(join(HERE, '../../../apps/edge-bff/static/qrcode-generator.js')) }));
  await page.route('**/api/v1/live/quotes**', r => r.fulfill({ json: { live: true, worker: null, quotes: [] } }));
  await page.route('**/api/v1/watchlist/**', r => r.fulfill({ json: { lists: [], limits: [] } }));
  await page.goto(S.origin + '/terminal-app/'); await page.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout: 30000 }); await page.waitForTimeout(1500);
  const dlg = page.locator('.al-dlg'), row = page.locator('.al-ntf', { hasText: 'Send to Telegram' });
  const fresh = async () => { for (let i = 0; i < 3 && await dlg.count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(100) } await page.evaluate(() => document.getElementById('alertBtn').click()); await dlg.waitFor() };
  const open = async () => { await page.click('[data-fk="notifications"]'); await page.waitForTimeout(250) };
  const take = async name => { await page.mouse.move(2, 895); await slop(page, '.al-dlg', `${width} ${name}`); if (full) { builds[`term_${name}`] = await dlg.evaluate(measure, PARTS.term); await shot(dlg, `build_term_${name}`) } else await dlg.screenshot({ path: P(`term_${name}_${width}`) });
    const over = await dlg.evaluate(e => { const r = e.getBoundingClientRect(), b = e.querySelector('.idlg-body'); return { out: r.left < 0 || r.right > innerWidth || r.bottom > innerHeight, wide: b.scrollWidth > b.clientWidth } }); eq(`${width} ${name}: the dialog fits`, over, { out: false, wide: false });
    if (name !== 'link') eq(`${width} ${name}: Schedule stands at the middle of its field`, await page.evaluate(() => { const c = e => { const r = document.querySelector(e).getBoundingClientRect(); return r.y + r.height / 2 }; return Math.abs(c('.al-ntf-sched .al-l') - c('.al-ntf-sched button')) <= 1 }), true) };
  const rowState = () => row.evaluate(e => ({ on: e.querySelector('input').checked, off: e.querySelector('input').disabled, btn: e.querySelector('button')?.textContent ?? null }));

  await step(`${width} not linked`, async () => { await fresh(); await page.locator('.al-dlg input[type="number"], .al-dlg .al-num').first().fill('4321'); await open(); eq('row', await rowState(), { on: false, off: true, btn: 'Link Telegram' }); await take('off') });
  await step(`${width} link`, async () => {
    await row.locator('button').click(); await page.locator('.tg-screen[data-phase="waiting"] .tg-qr svg').waitFor(); await take('link');
    eq('the wait line', /^Waiting for Start in Telegram\. The code works once, until \d\d:\d\d WIB\.$/.test((await page.locator('.tg-wait').textContent()).trim()), true);
    await page.click('.al-dlg [data-act="ok"]'); const opened = await page.evaluate(() => window.__opened);
    eq('Open Telegram opens the link', opened.map(o => [o[0].startsWith('https://t.me/edge_alerts_example_bot?start='), o[1], o[2]]), [[true, '_blank', 'noopener']]);
    TG.link = { ...WHO, status: 'linked' };
    await page.waitForFunction(() => document.querySelector('.al-subhead span')?.textContent === 'Notifications', null, { timeout: 5000 }); await take('on');
    eq('linked: Telegram on for this alert', await rowState(), { on: true, off: false, btn: null });
    eq('the focus stands on it', await page.evaluate(() => document.activeElement?.dataset?.fk), 'telegram');
    await page.click('.al-dlg [data-act="ok"]');
    eq('the row of the alert', await page.locator('[data-fk="notifications"] .al-msgtxt').textContent(), 'Toast, Browser, Telegram, Sound');
    await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(400);
    eq('the alert sent keeps what was typed before linking', [sent?.notify?.telegram, sent?.name.includes('4,321')], [true, true]);
  });
  if (full) {
    await step('a new alert after linking has Telegram on', async () => { await fresh(); eq('row', await page.locator('[data-fk="notifications"] .al-msgtxt').textContent(), 'Toast, Browser, Telegram, Sound') });
    await step('blocked meanwhile: read when the screen opens', async () => { TG.link = { ...WHO, status: 'blocked' }; await open(); await page.waitForTimeout(300); eq('row', await rowState(), { on: false, off: true, btn: 'Link again' }); await take('blocked') });
    await step('Cancel and Esc go back one screen, the code is no longer asked for', async () => {
      await row.locator('button').click(); await page.locator('.tg-screen[data-phase="waiting"]').waitFor(); await page.click('.al-dlg [data-act="cancel"]'); eq('Cancel', await page.locator('.al-subhead span').textContent(), 'Notifications');
      await row.locator('button').click(); await page.locator('.tg-screen[data-phase="waiting"]').waitFor(); await page.keyboard.press('Escape'); eq('Esc', await page.locator('.al-subhead span').textContent(), 'Notifications');
      const n = TG.calls.length; await page.waitForTimeout(3000); eq('no reading after it closed', TG.calls.length, n) });
    await step('an expired code', async () => { TG.life = 1000; await row.locator('button').click(); await page.locator('.tg-screen[data-phase="expired"]').waitFor({ timeout: 8000 });
      await dlg.screenshot({ path: P('build_term_expired') }); eq('words', [(await page.locator('.tg-wait').textContent()).trim(), await page.locator('.al-dlg [data-act="ok"]').textContent()], ['The code has expired. Press New code to get another one.', 'New code']);
      TG.life = 600e3; const n = TG.codes; await page.click('.al-dlg [data-act="ok"]'); await page.locator('.tg-screen[data-phase="waiting"]').waitFor(); eq('a new code', [TG.codes, await page.locator('.al-dlg [data-act="ok"]').textContent()], [n + 1, 'Open Telegram']); await page.keyboard.press('Escape') });
    await step('a refusal', async () => { TG.refuse = true; await row.locator('button').click(); await page.waitForTimeout(400);
      eq('said under the notifications', [await page.locator('.al-subhead span').textContent(), await page.locator('.al-err').textContent(), await page.locator('.al-dlg [data-act="ok"]').isEnabled()], ['Notifications', 'Telegram cannot be linked right now. Wait a minute, then try again.', true]); TG.refuse = false });
    await step('a site without a bot', async () => { TG.available = false; TG.link = null; await page.keyboard.press('Escape'); await open(); await page.waitForTimeout(300); eq('no row', await row.count(), 0) });
  }
  await page.close();
};

/* ---------- the Alerts page ---------- */
const DIST = join(HERE, '../../../apps/edge-bff/alerts/dist/'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const settingsPage = async (width, dark) => {
  const full = width === 1440 && !dark, tag = `${width}${dark ? '_dark' : ''}`, page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(5000); page.on('pageerror', e => bad(`alerts page error: ${e}`));
  if (dark) await page.addInitScript(() => { localStorage.setItem('edge-auth-monitor-theme', 'dark') });
  await page.addInitScript(() => { window.open = () => null });
  const now = Date.now(), iso = ms => new Date(ms).toISOString(), saved = []; let bulk = null;
  let settings = { notify: { toast: true, browser: true, email: false, telegram: false, sound: null }, schedule: { mode: '24/7' } };
  const alerts = Array.from({ length: 12 }, (_, i) => ({ alert_id: `a_${String(i).padStart(20, '0')}`, name: `Close Crossing ${1000 + i}`, message: '', ticker: 'AAAQ', timeframe: '1D', trigger: 'bar', expires_at: null, status: 'active', revision: 1,
    conditions: [{ kind: 'test', test: { kind: 'event', signal: { lhs: { kind: 'price', field: 'close' }, op: 'crosses', rhs: { value: 1000 + i } } } }], notify: { toast: true, browser: true, email: false, sound: 'chime' }, created_at: iso(now), updated_at: iso(now), last_fired_at: iso(now - i * 1e6) }));
  Object.assign(TG, { available: true, link: null, life: 600e3, refuse: false });
  await page.route('**/*', async r => {
    const u = new URL(r.request().url()), m = r.request().method();
    if (u.pathname.startsWith('/alerts-app/')) { const f = join(DIST, u.pathname.slice('/alerts-app/'.length) || 'index.html'); return r.fulfill({ contentType: TYPES[extname(f)] || 'application/octet-stream', body: readFileSync(f) }) }
    if (/^\/(qrcode-generator\.js|fonts\/)/.test(u.pathname)) { try { return r.fulfill({ contentType: TYPES[extname(u.pathname)] || 'font/woff2', body: readFileSync(join(HERE, '../../../apps/edge-bff/static', u.pathname)) }) } catch { /* 404 below */ } }
    if (u.pathname === '/api/v1/auth/session') return r.fulfill({ json: { csrf_token: 'c'.repeat(32), login: 'admin', access: { capabilities: ['*'] } } });
    if (telegram(r, u, m)) return;
    if (u.pathname === '/api/v1/alerts/log') return r.fulfill({ json: { events: [{ event_id: 1, alert_id: alerts[0].alert_id, alert_name: alerts[0].name, ticker: 'AAAQ', timeframe: '1D', fired_at: iso(now - 1e6), bar_time: '2026-12-17', data_date: null, late: false, data_words: '1D bar of Thu 17 Dec', message: 'x', sent: { toast: 'sent', telegram: 'sent' }, read_at: iso(now) },
      { event_id: 2, alert_id: alerts[1].alert_id, alert_name: alerts[1].name, ticker: 'AAAQ', timeframe: '1D', fired_at: iso(now - 2e6), bar_time: '2026-12-17', data_date: null, late: false, data_words: '1D bar of Thu 17 Dec', message: 'x', sent: { telegram: 'telegram_blocked' }, read_at: iso(now) }], unread: 0, total: 2 } });
    if (u.pathname === '/api/v1/alerts/settings') { if (m === 'PUT') { const b = JSON.parse(r.request().postData()); saved.push(b); settings = { ...settings, ...b } } return r.fulfill({ json: { settings } }) }
    if (u.pathname === '/api/v1/alerts/bulk') { bulk = JSON.parse(r.request().postData()); for (const a of alerts) if (bulk.ids.includes(a.alert_id)) a.notify.telegram = true; return r.fulfill({ json: { changed: bulk.ids.length } }) }
    if (u.pathname === '/api/v1/alerts') return r.fulfill({ json: { alerts, held: 12, unread: 0, limits: { alerts: 25, emails_day: 20, conditions: 5, plan_limited: true } } });
    if (u.pathname === '/api/terminal/v1/state') return r.fulfill({ json: { price_through: '2026-12-17', broker_through: '2026-12-16' } });
    return r.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
  });
  await page.goto('http://edge.test/alerts-app/'); await page.locator('tbody tr[data-id]').first().waitFor(); await page.waitForTimeout(400);
  const dlg = page.locator('.dialog').first(), who = () => page.locator('.tgrow').evaluate(e => [...e.querySelectorAll('strong, .who span, button')].map(x => x.textContent)), box = page.locator('[data-n="telegram"]');
  const take = async name => { await page.mouse.move(2, 895); await page.waitForTimeout(100); await slop(page, '.dialog', `${tag} ${name}`); if (full) { builds[`set_${name}`] = await dlg.evaluate(measure, PARTS.set); await shot(dlg, `build_set_${name}`) } else await dlg.screenshot({ path: P(`set_${name}_${tag}`) });
    eq(`${tag} ${name}: the window fits`, await dlg.evaluate(e => { const r = e.getBoundingClientRect(); return { out: r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight, wide: e.scrollWidth > e.clientWidth, page: document.documentElement.scrollWidth > innerWidth } }), { out: false, wide: false, page: false }) };
  await step(`${tag} settings, not linked`, async () => { await page.click('[data-act=settings]'); eq('who', await who(), ['Not linked', 'Link your Telegram to get alerts on your phone.', 'Link Telegram']);
    eq('the choice waits for a link', [await box.isDisabled(), await box.isChecked(), await page.locator('label:has([data-n="telegram"])').textContent()], [true, false, 'A Telegram message (link your Telegram first)']); await take('off') });
  await step(`${tag} link over the settings`, async () => {
    await page.uncheck('[data-n="browser"]'); await page.click('[data-tg-act="link"]'); await page.locator('.tg-screen[data-phase="waiting"] .tg-qr svg').waitFor(); await slop(page, '.backdrop:last-child .dialog', `${tag} link`); await page.locator('.dialog').nth(1).screenshot({ path: P(`set_link_${tag}`) });
    await page.keyboard.press('Escape'); eq('Esc closes only the window on top', await page.locator('.dialog').count(), 1);
    await page.click('[data-tg-act="link"]'); await page.locator('.tg-screen[data-phase="waiting"]').waitFor(); TG.link = { ...WHO, status: 'linked' };
    await page.waitForFunction(() => document.querySelectorAll('.dialog').length === 1, null, { timeout: 5000 });
    eq('who', await who(), ['Daniel (@daniel_example)', 'Linked 23 Dec 2026', 'Send test', 'Disconnect']);
    eq('the choice is on, the other choices as they were left', [await box.isEnabled(), await box.isChecked(), await page.isChecked('[data-n="browser"]')], [true, true, false]);
    await page.check('[data-n="browser"]'); await take('on') });
  if (full) {
    await step('test, all, save', async () => {
      await page.click('[data-tg-act="test"]'); await page.locator('#toast', { hasText: 'Test sent to Telegram' }).waitFor();
      eq('all', await page.locator('[data-tg-act="all"]').textContent(), 'Turn on for all my alerts (12)');
      await page.click('[data-tg-act="all"]'); await page.locator('#toast', { hasText: 'Telegram is on for 12 alerts' }).waitFor(); eq('bulk', [bulk.action, bulk.ids.length, await page.locator('[data-tg-act="all"]').count()], ['telegram_on', 12, 0]);
      await page.click('.dialog [data-ok]'); await page.waitForTimeout(300); eq('saved', saved.at(-1)?.notify, { toast: true, browser: true, email: false, telegram: true, sound: null });
      eq('the table names it', await page.locator('tbody tr[data-id]').first().locator('.snd').evaluateAll(e => e.map(x => x.title)), ['Toast', 'Browser notification', 'Sound', 'Telegram']);
      await page.screenshot({ path: P('page_table') }); });
    await step('blocked, and disconnect', async () => { TG.link = { ...WHO, status: 'blocked' }; await page.click('[data-act=settings]'); await page.waitForTimeout(300);
      eq('who', await who(), ['Daniel (@daniel_example)', 'Telegram cannot reach you: the EDGE Alerts bot is blocked. Unblock it in Telegram, then link again.', 'Link again', 'Disconnect']); await dlg.screenshot({ path: P('build_set_blocked') });
      await page.click('[data-tg-act="off"]'); await page.waitForTimeout(300); eq('gone', await who(), ['Not linked', 'Link your Telegram to get alerts on your phone.', 'Link Telegram']);
      await page.click('.dialog [data-ok]'); await page.waitForTimeout(300); eq('a choice kept while nothing is linked', saved.at(-1)?.notify.telegram, true); });
    await step('a refusal', async () => { TG.refuse = true; await page.click('[data-act=settings]'); await page.click('[data-tg-act="link"]'); await page.waitForTimeout(400); eq('said in the group', [await page.locator('.dialog').count(), await page.locator('.tgerr').textContent()], [1, 'Telegram cannot be linked right now. Wait a minute, then try again.']); await page.keyboard.press('Escape'); TG.refuse = false });
    await step('the Log', async () => { await page.click('[data-act=tab][data-v=log]'); await page.waitForTimeout(200); eq('sent', await page.locator('tbody tr[data-ev]').evaluateAll(r => r.map(x => [[...x.querySelectorAll('.via .snd')].map(s => s.title), x.querySelector('td.sent .pill')?.textContent ?? null])), [[['Toast', 'Telegram'], null], [[], 'Telegram not sent: the bot is blocked']]); await page.screenshot({ path: P('page_log') }) });
    await step('a site without a bot', async () => { TG.available = false; TG.link = null; await page.reload(); await page.locator('tbody tr[data-id]').first().waitFor(); await page.waitForTimeout(300); await page.click('[data-act=settings]'); eq('nothing about Telegram', /Telegram/.test(await dlg.textContent()), false) });
  }
  await page.close();
};

let S;
try {
  let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, px = [];
  for (let t = Date.UTC(2025, 0, 2), c = 4200; t <= Date.UTC(2026, 11, 17); t += 86400000) { const d = new Date(t); if (d.getUTCDay() % 6 === 0) continue; const o = c; c = Math.max(500, Math.round(o * (1 + (rnd() - 0.5) * 0.04) / 10) * 10);
    px.push([d.toISOString().slice(0, 10), o, Math.max(o, c) + 10, Math.min(o, c) - 10, c, Math.round(5e7 + rnd() * 2e8)]) }
  for (const f of ['px_BBRI.json', 'px_IHSG.json']) writeFileSync(join(DATA, f), JSON.stringify({ rows: px }));
  writeFileSync(join(DATA, 'bk_BBRI.json'), JSON.stringify({ rows: [] }));
  S = await serve(DATA, 'BBRI');
  // the stand-in of the account is one: the pages run one after another
  await mock();
  for (const w of [1440, 390, 360]) await terminal(w);
  await settingsPage(1440); await settingsPage(1440, true); await settingsPage(390); await settingsPage(360);
  for (const k of ['term_off', 'term_link', 'term_on', 'term_blocked', 'set_off', 'set_on']) compare(k);
  const files = await compose([['Dialog alert · belum ditautkan', 'term_off'], ['Dialog alert · menautkan', 'term_link'], ['Dialog alert · sudah ditautkan', 'term_on'], ['Dialog alert · bot diblokir', 'term_blocked'], ['Notification settings · belum ditautkan', 'set_off'], ['Notification settings · sudah ditautkan', 'set_on']]
    .map(([title, k]) => ({ title, mock: P(`mock_${k}`), build: [P(`build_${k}`)] })), OUT, { mockLabel: 'Mockup yang disepakati', buildLabel: 'Hasil build' });
  console.log(files.join('\n'));
} finally { await S?.close?.(); await browser.close() }
console.log(log.length ? `${log.length} FAILED` : 'PASS'); process.exit(log.length ? 1 : 0);
