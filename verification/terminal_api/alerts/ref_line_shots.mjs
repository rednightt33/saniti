/* UD545 (the user 2026-12-23, two screenshots: FL14 Concentration HHI with its Percentile line, FL17 Buy VWAP · Rolling with the
   price 2 standard deviations away; "Go, bangun keduanya"): the two alerts in the Terminal's real dialog, on made-up bars and
   broker rows (no market data), for the user before the deploy. Checks what is offered: the tests of the drawn line in the
   list, in the line's own words; Above or Below By on a price only, its amount above 0; the condition it sends.
   Usage (build the Terminal first): node verification/terminal_api/alerts/ref_line_shots.mjs OUT   (exit 1 on a difference) */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from '../terminal_look/serve.mjs';

const playwright = createRequire(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'noop.js'))('playwright');
const OUT = process.argv[2] || 'ref-line-shots', DATA = join(OUT, 'data');
mkdirSync(DATA, { recursive: true });
const P = n => join(OUT, n + '.png');
const browser = await playwright.chromium.launch(), log = [];
const step = async (what, fn) => { try { await fn() } catch (e) { log.push(`${what}: ${String(e.message).split('\n')[0]}`); console.log('NOT REACHED', what, String(e.message).split('\n')[0]) } };
const clipOf = async (page, sels, pad = 10) => page.evaluate(([sels, pad]) => { const r = sels.flatMap(s => [...document.querySelectorAll(s)]).filter(e => e.offsetWidth).map(e => e.getBoundingClientRect());
  if (!r.length) return null; const x = Math.max(0, Math.min(...r.map(a => a.x)) - pad), y = Math.max(0, Math.min(...r.map(a => a.y)) - pad);
  return { x, y, width: Math.min(innerWidth - x, Math.max(...r.map(a => a.right)) + pad - x), height: Math.min(innerHeight - y, Math.max(...r.map(a => a.bottom)) + pad - y) } }, [sels, pad]);
const region = async (page, sels, name, pad) => { const c = await clipOf(page, sels, pad); if (!c) throw new Error(`nothing of ${sels.join(', ')}`); await page.screenshot({ path: P(name), clip: c }) };
const el = async (page, sel, name) => { const e = page.locator(sel).first(); await e.waitFor({ timeout: 4000 }); await e.screenshot({ path: P(name) }) };

try {
  
  let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const px = [], ix = [], bk = [], B = ['AK', 'BK', 'CC', 'DX', 'KZ', 'RX', 'YP', 'ZP'];
  for (let t = Date.UTC(2023, 0, 2), c = 4200, k = 6800; t <= Date.UTC(2026, 11, 17); t += 86400000) {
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
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => log.push(`terminal page error: ${e}`));
  await page.addInitScript(() => { if (!sessionStorage.getItem('v')) { sessionStorage.setItem('v', '1'); localStorage.setItem('ml.broker.collapsed', '1');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def: 'FL17', params: {} }, { def: 'FL14', params: { ref: 'pctl' } }, { def: 'FL04', params: { ref: 'sd' } }])) } });
  let sent = null;
  await page.route('**/api/v1/alerts**', r => {
    const u = new URL(r.request().url()), m = r.request().method();
    if (u.pathname === '/api/v1/alerts/settings') return r.fulfill({ json: { settings: { notify: { toast: true, browser: true, email: false, sound: 'chime' }, schedule: { mode: '24/7' } } } });
    if (u.pathname === '/api/v1/alerts/log') return r.fulfill({ json: { events: [], unread: 0 } });
    if (u.pathname === '/api/v1/alerts' && m === 'POST') { sent = JSON.parse(r.request().postData()); return r.fulfill({ status: 201, json: { ...sent, alert_id: 'a_1', revision: 1, status: 'active' } }) }
    if (u.pathname === '/api/v1/alerts') return r.fulfill({ json: { alerts: [], held: 9, line_held: 5, unread: 0, limits: { alerts: 25, line_alerts: 5, emails_day: 20, conditions: 5, plan_limited: true } } });
    return r.fulfill({ json: {} });
  });
  await page.route('**/api/v1/live/quotes**', r => r.fulfill({ json: { live: true, worker: null, quotes: [] } }));
  await page.route('**/api/v1/watchlist/**', r => r.fulfill({ json: { lists: [], limits: [] } }));
  await page.goto(s.origin + '/terminal-app/'); await page.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout: 30000 }); await page.waitForTimeout(3000);
  const esc = async (n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150) } };
  const pickOpt = async (btnSel, text) => { await page.locator(btnSel).first().click(); await page.waitForTimeout(250); await page.locator('.al-pop .al-pop-opt', { hasText: text }).first().click(); await page.waitForTimeout(250) };
  const fresh = async () => { await esc(2); await page.click('#alertBtn'); await page.waitForTimeout(500) };

  const eq = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) { log.push(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`); console.log('DIFFERENT', log.at(-1)) } };
  const texts = sel => page.locator(sel).evaluateAll(e => e.filter(x => x.offsetWidth).map(x => x.textContent.trim()));

  await step('the chart', async () => { await page.screenshot({ path: P('chart') }) });
  await step('Close Above or Below By 2 std dev FL17', async () => {
    await fresh();
    await page.locator('.al-dlg .al-op').first().click(); await page.waitForTimeout(250); await el(page, '.al-pop', 'ops'); await esc();
    await pickOpt('.al-dlg .al-op', 'Above or Below By');
    // UD546: the line's heading is its indicator, its row its output; a Flow line comes with 2 Std dev over 20 bars
    eq('UD546: a Flow line comes with 2 Std dev', await page.locator('.al-dlg .al-pair.al-pn .al-pick-t').first().textContent(), 'Std dev');
    const amount = page.locator('.al-dlg .al-pair.al-pn input').first();
    await amount.fill('0'); await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(200);
    eq('an amount of 0 is not sent', [sent, /more than 0/.test((await texts('.al-dlg .al-err')).join(' '))], [null, true]);
    await amount.fill('2'); await page.waitForTimeout(150);
    eq('M1027: the refusal goes with the change', await texts('.al-dlg .al-err'), []);
    await page.mouse.move(2, 895); await el(page, '.al-dlg', 'either_by');
    await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(400);
    const t = sent.conditions[0].test; eq('the condition', [t.kind, t.op, t.metric.fn, t.metric.of.metric, t.metric.args.unit, -t.value === t.value2, Math.abs(t.value2 - 2) < 1e-9], ['value', 'outside', 'gap', 'FL17', 'sd', true, true]);
    console.log(sent.name);
  });
  /* an indicator with a drawn line: its group first, then its outputs under their kind's heading (box 4) */
  const outputs = async (group, shot) => { await fresh(); sent = null;
    await page.locator('.al-dlg .al-stack .al-src').first().click(); await page.waitForTimeout(250); await el(page, '.al-pop', `${shot}_source`); await page.locator('.al-pop .al-pop-opt', { hasText: group }).first().click(); await page.waitForTimeout(250);
    await page.waitForTimeout(1800);                                       // the toast of the alert made before is gone
    await page.mouse.move(2, 895); await el(page, '.al-dlg', shot);
    eq(`${shot}: the output reads whole`, await page.locator('.al-dlg .al-pr > :last-child .al-pick-t').evaluate(v => v.scrollWidth <= v.clientWidth), true);
    await page.locator('.al-dlg .al-pr button').nth(1).click(); await page.waitForTimeout(250); await el(page, '.al-pop', `${shot}_list`);
    const list = await texts('.al-pop .al-pop-opt'); await esc(); return list };
  await step('FL14 above its Percentile line', async () => {
    eq('FL14 offers', await outputs('Above Percentile 90', 'ref_pctl'), ['Above Percentile 90 (40)', 'Below Percentile 90 (40)', 'Buy − Sell']);
    await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(400);
    eq('the output', sent.conditions[0].test.signal.lhs.output, 'asym_above'); console.log(sent.name);
  });
  await step('FL04 against its Standard deviation band', async () => {
    eq('FL04 offers', await outputs('Buy above', 'ref_sd'), [...['Buy', 'Sell'].flatMap(k => [`${k} above +1 SD (120)`, `${k} below −1 SD (120)`, `${k} outside ±1 SD (120)`]), 'Buy', 'Sell']);
    await page.locator('.al-dlg .al-pr button').nth(1).click(); await page.waitForTimeout(250); await page.locator('.al-pop .al-pop-opt', { hasText: 'Buy outside' }).click(); await page.waitForTimeout(250);
    await page.mouse.move(2, 895); await el(page, '.al-dlg', 'ref_sd_out');
    await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(400); console.log(sent.name);
  });
  await page.close(); await s.close?.();
} finally { await browser.close() }
if (log.length) console.log(log.join('\n'));
process.exit(log.length ? 1 : 0);
