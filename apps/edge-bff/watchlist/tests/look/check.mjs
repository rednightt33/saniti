/* EXEC-REFINE-23DEC UD540 A (the user 2026-12-24: "3A", the picture "Jarak rata"; UI_TABLES_LAYOUT T1, T9; KNOWN SLOP KS-40):
   the look check of the Watchlist's table, on the fixture build (a small made-up document and list store), measured from the
   rendered page at 1440, 1280, 1152 and 390 px, light and dark: every gap of a typical row equal, within 1 px, where the box
   is wide enough, and no sideways scroll there; heads wider than their figures on two lines; a sort moves no column and its
   marks stand whole beside their labels, two of them side by side as well; the KNOWN SLOP probe finds nothing on the table.

   Usage: npm run build:fixture && node tests/look/check.mjs   (SHOTS=<dir> saves a screenshot per width and theme) */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { measure } from '../../../../../docs/known-slop/probe/measure.mjs';

const app = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const { chromium } = (() => {
  for (const f of [process.env.PLAYWRIGHT_MODULE_DIR, '/opt/node-tools/node_modules', '/opt/node22/lib/node_modules', import.meta.url].filter(Boolean)) {
    try { return createRequire(f.startsWith('file:') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ }
  }
  throw new Error('check: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const dist = join(app, 'dist-fixture'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
if (!existsSync(join(dist, 'index.html'))) throw new Error('check: run `npm run build:fixture` first');
const srv = createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname, f = p.startsWith('/fonts/') ? join(app, '..', 'static', 'fonts', p.slice(7)) : join(dist, p.replace(/^\/watchlist-app\//, '') || 'index.html');
  if (!existsSync(f) || p.endsWith('favicon.ico')) { r.writeHead(404); return r.end() }
  r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'text/plain' }); r.end(readFileSync(f));
});
await new Promise(ok => srv.listen(0, ok));
const BASE = `http://localhost:${srv.address().port}/watchlist-app/`, SHOTS = process.env.SHOTS || ''; if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const b = await chromium.launch(), bad = []; let n = 0;
const must = (ok, m) => { n++; if (!ok) bad.push(m) };
/** the gaps of a typical row: each column's median text width at its side of the column (as drawn) */
const table = p => p.evaluate(() => {
  const t = document.querySelector('table.tbl'), rg = document.createRange(), box = t.parentElement;
  const ink = c => { let a = Infinity, z = -Infinity; const add = q => { if (q.width) { a = Math.min(a, q.left); z = Math.max(z, q.right) } };
    const walk = n => n.childNodes.forEach(x => { if (x.nodeType === 3) { if (x.textContent.trim()) { rg.selectNodeContents(x); add(rg.getBoundingClientRect()) } } else if (x.nodeType === 1) { if (x.matches('svg,img,.lg,.vp,.pill')) add(x.getBoundingClientRect()); else walk(x) } });
    walk(c); const q = c.getBoundingClientRect(), s = getComputedStyle(c); return z > a ? Math.min(z, q.right - parseFloat(s.paddingRight)) - Math.max(a, q.left + parseFloat(s.paddingLeft)) : 0 };
  const rows = [...t.tBodies[0].rows].filter(r => r.cells.length > 3), k = rows[0].cells.length - 1, med = v => { const s = v.filter(x => x > 0).sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
  const at = [...Array(k).keys()].map(i => { const c = rows[0].cells[i], q = c.getBoundingClientRect(), s = getComputedStyle(c), l = q.left + parseFloat(s.paddingLeft), r = q.right - parseFloat(s.paddingRight), w = med(rows.map(x => ink(x.cells[i]))); return s.textAlign === 'right' ? [r - w, r] : [l, l + w] });
  return { gaps: at.slice(1).map((x, i) => x[0] - at[i][1]), scroll: box.scrollWidth - box.clientWidth, cols: [...t.querySelectorAll('col')].map(c => c.getBoundingClientRect().width.toFixed(1)).join(' '),
    heads: [...t.tHead.rows[0].cells].map(h => { const x = h.querySelector('.thb'); if (!x) return 1; rg.selectNodeContents(x); return new Set([...rg.getClientRects()].map(q => Math.round(q.top))).size }) };
});
for (const theme of ['light', 'dark']) for (const w of [1440, 1280, 1152, 390]) {
  const p = await b.newPage({ viewport: { width: w, height: 860 } }), at = `${w} ${theme}`; p.on('pageerror', e => bad.push(`${at}: ${e.message}`));
  await p.goto(`${BASE}?theme=${theme}`); await p.waitForSelector('.page:not([aria-busy])'); await p.waitForTimeout(400);
  if (!await p.$('table.tbl')) await p.click('[data-act="view"][data-v="table"]');
  await p.waitForSelector('table.tbl.evg'); await p.waitForTimeout(150);
  const t = await table(p), spread = Math.max(...t.gaps) - Math.min(...t.gaps);
  // a head without a sort stood 1 px higher than the others (found on the beta's data, 2026-12-24)
  const tops = await p.evaluate(() => { const rg = document.createRange(); return [...document.querySelectorAll('table.tbl thead th')].filter(h => h.textContent.trim()).map(h => { rg.selectNodeContents(h.querySelector('.thb') ?? h.querySelector('.thl') ?? h); const q = [...rg.getClientRects()].filter(x => x.width); return h.querySelector('small') || new Set(q.map(x => Math.round(x.top))).size > 1 ? null : q[0].top }).filter(x => x !== null) });
  must(tops.length > 3 && Math.max(...tops) - Math.min(...tops) <= .5, `${at}: the one-line heads stand at ${tops.map(x => x.toFixed(1)).join(' ')}`);
  if (w >= 1280) must(spread <= 1, `${at}: gaps ${t.gaps.map(x => x.toFixed(1)).join(' ')}`);
  if (w >= 1152) must(t.scroll <= 0, `${at}: the table scrolls sideways by ${t.scroll} px`);
  must(t.heads.every(x => x <= 2), `${at}: a head on ${Math.max(...t.heads)} lines`);
  const slop = (await p.evaluate(measure, {})).filter(x => /TABLE|table|th|td/i.test(x.at || '') && x.level === 'fail');
  must(!slop.length, `${at}: the probe: ${slop.slice(0, 3).map(x => `${x.kind} ${x.text}`).join('; ')}`);
  if (w >= 1152) {
    for (const k of ['last', 'r1d']) { await p.click(`th[data-k="${k}"]`); await p.waitForTimeout(80) }
    const s = await table(p); must(s.cols === t.cols, `${at}: a sort moved the columns: ${t.cols} → ${s.cols}`);
    // each mark drawn whole, clear of the next head's label, under nothing
    const marks = await p.evaluate(() => [...document.querySelectorAll('th .arr')].map(m => { const q = m.getBoundingClientRect(), th = m.closest('th'), next = th.nextElementSibling?.querySelector('.thl')?.getBoundingClientRect();
      const hit = document.elementsFromPoint(q.right - 2, q.top + q.height / 2)[0], ground = hit && !m.contains(hit) ? getComputedStyle(hit).backgroundColor : 'rgba(0, 0, 0, 0)';
      return { t: m.textContent, clear: next ? next.left - q.right : 99, covered: hit !== m && ground !== 'rgba(0, 0, 0, 0)' } }));
    must(marks.length === 2 && marks.every(m => m.clear >= 1 && !m.covered), `${at}: a sort mark cut or on the next label: ${JSON.stringify(marks)}`);
  }
  if (SHOTS) await p.screenshot({ path: join(SHOTS, `wl-${w}-${theme}.png`) });
  await p.close();
}
await b.close(); srv.close();
bad.forEach(x => console.log('FAIL', x)); console.log(`${n - bad.length} of ${n} checks passed`);
process.exit(bad.length ? 1 : 0);
