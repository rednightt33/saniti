/* CHART_INTERACTIONS C12, a finger on the Terminal's own small charts (Institutional vs Retail, Broker inventory, the Foreign × Domestic map; panels and windows): the shared module's
   (apps/edge-bff/shared/chart-zoom.ts `fingers`), on a phone, tried with verification/charts/finger.mjs. The main chart is lightweight-charts' and has its own. Then a mouse on the same six.
     cd apps/edge-bff/terminal && npm run build, then: node verification/terminal_api/terminal_look/finger_check.mjs [DATA]      (without DATA: made-up rows of one stock) */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadPlaywright } from '../../../docs/known-slop/probe/slop_probe.mjs';
import { fingerCheck, pointerCheck } from '../../charts/finger.mjs';
import { serve } from './serve.mjs';

/** three years of a made-up stock, its index and twelve brokers, in export_rows.py's shapes */
function madeUp() {
  const D = mkdtempSync(join(tmpdir(), 'finger-')), save = (n, o) => writeFileSync(join(D, n), JSON.stringify(o)); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, days = []; for (const d = new Date(Date.now() - 2.4 * 365 * 864e5); d < Date.now() - 864e5; d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6) days.push(d.toISOString().slice(0, 10));
  const px = p => days.map(d => { const o = p; p = Math.max(50, Math.round(p * (1 + (r() - .5) * .04))); return [d, o, Math.max(o, p) + 20, Math.min(o, p) - 20, p, Math.round(1e8 * (.5 + r()))] }), P = px(4000), B = ['YP', 'PD', 'XL', 'CC', 'NI', 'BK', 'AK', 'ZP', 'YU', 'KZ', 'RX', 'CS'], bk = [];
  P.forEach(([d, , , , c]) => { for (const b of B) for (const i of ['Domestic', 'Foreign']) { const l = Math.round(1e5 * r()), m = Math.round(1e5 * r()); bk.push([d, b, i, 'RG', l * 100 * c, m * 100 * c, l, m, false, 40, 40]) } });
  save('px_BBRI.json', { rows:P }); save('px_IHSG.json', { rows:px(7000) }); save('bk_BBRI.json', { rows:bk }); save('brokers.json', B.map((b, i) => [b, `${b} Sekuritas`, ['Retail-heavy', 'Institutional-heavy', 'Mixed', 'Niche'][i % 4]])); return D;
}
const S = await serve(process.argv[2] || madeUp(), 'BBRI'), { chromium } = loadPlaywright(), b = await chromium.launch(); let bad = 0;
const p = await (await b.newContext({ viewport:{ width:390, height:844 }, hasTouch:true, isMobile:true })).newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => { bad++; console.log('FAIL', e.message) });
await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.broker.collapsed', '0') } });
await p.goto(S.origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(3000);
const marked = () => p.evaluate(() => [...document.querySelectorAll('*')].filter(e => e.__fingersOn).map((e, i) => { e.dataset.fg = 'fg' + i; const r = e.getBoundingClientRect(); return { id:'fg' + i, name:(e.closest('.fw')?.dataset.win ? `window ${e.closest('.fw').dataset.win}, ` : 'panel, ') + (e.closest('[id]')?.id ?? '') + ' ' + e.className, box:[r.width, r.height] } }));
const tried = new Set(), all = async (inside = '') => { for (const { id, name, box } of await marked()) { if (box[0] < 100 || box[1] < 60 || inside && (!name.startsWith('window') || tried.has(name))) continue; tried.add(name); let wrong; try { wrong = await fingerCheck(p, `[data-fg="${id}"]`) } catch (e) { wrong = [String(e).split('\n')[0]] } if (wrong.length) bad++; console.log(wrong.length ? 'FAIL' : 'ok  ', name, wrong.join('; ')) } };
await p.tap('#rpDrawerBtn'); await p.waitForFunction(() => ['#irBody .ir-plot svg', '#invBody .inv-plot svg', '#fdBody .fdm-zoom svg'].every(q => document.querySelector(q)), null, { timeout:20000 }).catch(() => {}); await p.waitForTimeout(1200); await all();
/* the same three as windows of their own: the panel that opened one makes way for it, and comes back when it closes */
const say = (w, c) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', w) }, panel = () => p.evaluate(() => !!document.querySelector('.workspace.rp-drawer'));
for (const body of ['ir', 'fd', 'inv']) {
  await p.evaluate(s => document.getElementById(s + 'Body').closest('.st').querySelector('.st-pop').click(), body); await p.waitForTimeout(1800); say(`window ${body}: in front of the panel it was opened from`, !await panel() && await p.evaluate(() => { const w = document.querySelector('.fw'), r = w.getBoundingClientRect(); return w.contains(document.elementFromPoint(Math.min(innerWidth - 20, r.left + r.width / 2), r.top + r.height / 2)) }));
  await all('.fw'); await p.evaluate(() => document.querySelector('.fw .fw-head [data-act="close"]').click()); await p.waitForTimeout(700); say(`window ${body}: closed, the panel is back`, await panel());
}
await p.evaluate(() => document.querySelector('#rpDrawerBtn').click()); await p.waitForTimeout(300); say('folded by its own button it stays away', !await panel());
/* a mouse on a desktop: what it did before */
const d = await (await b.newContext({ viewport:{ width:1440, height:900 } })).newPage(); d.setDefaultTimeout(9000); d.on('pageerror', e => { bad++; console.log('FAIL', e.message) }); await d.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.broker.collapsed', '0') } });
await d.goto(S.origin + '/terminal-app/'); await d.waitForFunction(() => ['#irBody .ir-plot svg', '#invBody .inv-plot svg', '#fdBody .fdm-zoom svg'].every(q => document.querySelector(q)), null, { timeout:40000 }).catch(() => {}); await d.waitForTimeout(1500);
const under = async (sel, name, o) => { let wrong; try { wrong = await pointerCheck(d, sel, o) } catch (e) { wrong = [String(e).split('\n')[0]] } say(`mouse, ${name}${wrong.length ? `: ${wrong.join('; ')}` : ''}`, !wrong.length) };
for (const [sel, name] of [['#irBody .ir-plot', 'panel ir'], ['#invBody .inv-plot', 'panel inv'], ['#fdBody .fdm-zoom', 'panel fd']]) await under(sel, name);
for (const [body, sel] of [['ir', '.fw .ir-pane'], ['fd', '.fw .pw-fd-map'], ['inv', '.fw .iw-pane']]) { await d.evaluate(s => document.getElementById(s + 'Body').closest('.st').querySelector('.st-pop').click(), body); await d.waitForTimeout(1800); await under(sel, `window ${body}`, { drag:body !== 'ir' }); await d.evaluate(() => document.querySelector('.fw .fw-head [data-act="close"]').click()); await d.waitForTimeout(400) }
await b.close(); S.close(); console.log(tried.size, 'charts'); if (tried.size < 6) bad++; console.log(bad ? `FAILED: ${bad}` : 'ALL OK'); process.exit(bad ? 1 : 0);
