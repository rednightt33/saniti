// EXEC-LIVE-PARITY stage 5, step 6: every page of the live site as one account sees it, in a real browser.
// Usage: node pages_check.cjs <origin> <accounts.json> <visitor|free|paid> <folder for the pictures> [tab,tab,...]
//   accounts.json (kept out of Git): {"free": {"login": "...", "password": "..."}, "paid": {...}}
// Says, per page: the state the rail gives it (open, example, locked), whether figures are drawn, the words of a refusal, the
// requests that failed and the console's errors. Prints no password, cookie or address of a person. Reads only: it opens pages.
const { chromium } = require('playwright');
const fs = require('fs');
const [origin, file, who, out] = process.argv.slice(2);
const PAGES = process.argv[6] ? process.argv[6].split(',') : ['overview', 'sector', 'watchlist', 'terminal', 'screener2', 'radar', 'corp_actions', 'broker_pnl', 'leaderboard', 'alerts', 'pattern_scan'];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  let failed = [], errors = [];
  page.on('response', r => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url().replace(origin, '').split('?')[0]}`) });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)) });
  page.on('pageerror', e => errors.push('pageerror ' + String(e).slice(0, 200)));
  if (who !== 'visitor') {
    const { login, password } = JSON.parse(fs.readFileSync(file, 'utf8'))[who];
    await page.goto(origin + '/login', { waitUntil: 'domcontentloaded' });
    await page.locator('#auth-login').fill(login);
    await page.locator('#auth-password').fill(password);
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await page.waitForFunction(() => window.Edge && Edge.auth, null, { timeout: 30000 });
  }
  const seen = await page.evaluate(() => window.Edge?.auth ? { plan: Edge.auth.access.plan, visitor: !!Edge.auth.visitor } : null);
  console.log(JSON.stringify({ who, seen }));
  for (const tab of PAGES) {
    failed = []; errors = [];
    const t = Date.now();
    await page.goto(`${origin}/${tab}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    let first = null;
    // the page's figures: a drawn canvas or a table with rows, in the page or its frame
    const drawn = async () => {
      for (const f of page.frames()) {
        const n = await f.evaluate(() => document.querySelectorAll('canvas').length + document.querySelectorAll('tbody tr, [role=row]').length + document.querySelectorAll('svg path[d]').length / 100).catch(() => 0);
        if (n >= 3) return true;
      }
      return false;
    };
    while (Date.now() - t < 15000) { if (await drawn()) { first = Date.now() - t; break } await page.waitForTimeout(150) }
    await page.waitForTimeout(2500);
    const text = (await Promise.all(page.frames().map(f => f.locator('body').innerText().catch(() => '')))).join('\n');
    const words = (text.match(/Sign in to (?:open|see|use)[^\n]{0,60}|Upgrade[^\n]{0,60}|not (?:available|in your plan)[^\n]{0,60}|could not[^\n]{0,80}|cannot be[^\n]{0,80}|switched off[^\n]{0,60}|Example[^\n]{0,60}/gi) || []).slice(0, 4);
    await page.screenshot({ path: `${out}/${who}_${tab}.png` });
    const state = await page.evaluate(x => window.Edge?.tabState ? Edge.tabState(x) : null, tab);
    console.log(JSON.stringify({ tab, at: page.url().replace(origin, ''), state, figures_ms: first, words, failed: [...new Set(failed)].slice(0, 8), errors: [...new Set(errors)].slice(0, 4) }));
  }
  const rail = await page.locator('.side-nav > button[class*="nav-"]').evaluateAll(ns => ns.map(n => n.getAttribute('aria-label')));
  console.log(JSON.stringify({ rail }));
  await browser.close();
})().catch(e => { console.error(String(e).slice(0, 600)); process.exit(1) });
