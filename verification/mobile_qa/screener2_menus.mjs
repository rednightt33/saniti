/* Every menu of the new Screener on a phone, upright and lying: whole at the sides, its x and its foot in sight, closed by the x. QA_SHELL_FILE as crawl.mjs (shell_site.py). */
import { readFileSync } from 'node:fs';
import { loadPlaywright } from '../../docs/known-slop/probe/slop_probe.mjs';
const O = readFileSync(process.env.QA_SHELL_FILE, 'utf8').trim(), b = await loadPlaywright().chromium.launch(), rest = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
for (const [w, h] of [[393, 664], [800, 330]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }), p = await c.newPage(); p.setDefaultTimeout(6000); await p.route('https://fonts.*/*', r => r.abort());
  await p.goto(O + '/monitor'); await p.locator('#auth-login').fill('owner'); await p.locator('#auth-password').fill('local-test-password'); await p.getByRole('button', { name: 'Sign In', exact: true }).tap(); await p.locator('#auth-login').waitFor({ state: 'detached' }); await rest(1200);
  await p.goto(O + '/screener2'); const f = await (await p.waitForSelector('iframe[src*="/screener2-app/"]')).contentFrame(); await f.locator('[data-a^="menu:"]').first().waitFor(); await rest(1500);
  const all = await f.evaluate(() => [...new Set([...document.querySelectorAll('[data-a^="menu:"]')].filter(e => e.checkVisibility()).map(e => e.dataset.a))]);
  for (const a of all) { const t = f.locator(`[data-a="${a}"]:visible`).first(); await t.scrollIntoViewIfNeeded(); await t.tap(); await rest(600);
    const r = await f.evaluate(() => { const e = document.querySelector('#pop .pf-win'); if (!e) return null; const q = e.getBoundingClientRect(), x = e.querySelector('.pw-x').getBoundingClientRect(), t = document.elementFromPoint(x.left + 22, x.top + 22); return { name: e.getAttribute('aria-label'), box: [q.left, q.top, innerWidth - q.right, innerHeight - q.bottom].map(Math.round), x: !!t?.closest('.pw-x'), title: Math.round(e.querySelector('.pw-h>strong').getBoundingClientRect().left) } });
    if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/s2_${w}_${a.replace(/\W/g, '_')}.png` }); if (r) { await f.locator('#pop .pw-x').tap(); await rest(400) } const shut = !await f.locator('#pop .pf-win').count(), ok = !!r && r.x && shut && !r.box[0] && !r.box[2] && !r.box[3] && r.box[1] >= 0 && r.title >= 12; if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', w, a, JSON.stringify(r), shut) }
  await c.close();
}
await b.close(); process.exit(bad ? 1 : 0);
