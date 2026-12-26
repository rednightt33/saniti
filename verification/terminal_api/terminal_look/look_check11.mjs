/* Alignment check (user 2026-11-07: "Saya pikir masalah alignment seperti ini sudah dicek ... Tapi kenapa masih bisa
   kebobolan?"). Measures what earlier checks did not: where text actually starts and whether its ink sits in the middle of
   its band, read from the rendered pixels, plus every toggle's thumb in its track and the right-panel rows (EXEC-RP-LOOK).
   Fails (exit 1) on: a text start more than 1px off its column, ink more than 1px off its band's middle, a thumb more than
   0.5px off its track's middle, a market choice not at its row's right (the panels and the Foreign × Domestic window,
   EXEC-FD-WINDOW). Writes look11_*.png to the output directory.
   Usage (M472: no machine or session paths; build the Terminal first, cd apps/edge-bff/terminal && npm run build):
     node verification/terminal_api/terminal_look/look_check11.mjs [OUT] [DATA]
   OUT   where the screenshots go: the argument, else $LOOK_OUT, else a new temporary directory (printed);
   DATA  the exported rows (px_BBRI, px_IHSG, bk_BBRI, brokers, ix_BBRI_5m/15m/1h/4h .json): the argument, else $LOOK_DATA,
         else OUT/look. A missing file is named and the check does not start (ERRORS M1001).
         export_rows.py beside this file writes them, read-only (python3 .../export_rows.py DATA)
   Playwright is taken from beside this file, else from the global npm folder ($PLAYWRIGHT_MODULE_DIR to name another). */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { needFiles, serve } from './serve.mjs';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('look_check11: playwright not found (npm i -g playwright, or set PLAYWRIGHT_MODULE_DIR)');
})();
const { chromium, devices } = playwright;
const SP = process.argv[2] || process.env.LOOK_OUT || mkdtempSync(join(tmpdir(), 'look11-'));
mkdirSync(SP, { recursive:true });
/* ERRORS M680: the checks of the newest candles (C1207-I03, UD188 first state) read the state where the prices run past
   the broker data ("No broker data yet"), which an export only has between the evening's price load and the broker
   round. An export taken after the broker round (both through the same day) failed them whatever the code. The check
   now makes that state itself: when the broker rows reach the newest price day, a copy of DATA leaves that day out. */
function priceRunsPastBroker(src) {
  const bkFile = join(src, 'bk_BBRI.json'), pxFile = join(src, 'px_BBRI.json');
  if (!existsSync(bkFile) || !existsSync(pxFile)) return src;
  const last = JSON.parse(readFileSync(pxFile, 'utf8')).rows.at(-1)?.[0], bk = JSON.parse(readFileSync(bkFile, 'utf8')).rows;
  if (!last || !bk.length || bk.at(-1)[0] < last) return src;
  const out = join(SP, 'look-data'); mkdirSync(out, { recursive:true });
  for (const f of readdirSync(src)) copyFileSync(join(src, f), join(out, f));
  writeFileSync(join(out, 'bk_BBRI.json'), JSON.stringify({ rows:bk.filter(r => r[0] < last) }));
  console.log(`look_check11: broker rows of ${last} left out (the prices run past the broker data), copy in ${out}`);
  return out;
}
const DATA = priceRunsPastBroker(process.argv[3] || process.env.LOOK_DATA || join(SP, 'look'));
console.log(`look_check11: screenshots in ${SP}, data from ${DATA}`);
needFiles(DATA, ['px_BBRI.json', 'px_IHSG.json', 'bk_BBRI.json', 'brokers.json', ...['5m', '15m', '1h', '4h'].map(tf => `ix_BBRI_${tf}.json`)]);
const { origin, close, lock:LOCK, algo:ALGO, drawings:DRAWN } = await serve(DATA, 'BBRI');
const b = await chromium.launch(); const errs = [], R = {}, bad = [];
const check = (name, ok, got) => { if (!ok) bad.push(`${name}: ${JSON.stringify(got)}`) };

/* UD427 A (the user 2026-12-17): a C20 badge's text is white on a dark fill and the ink on a light one, by contrast. The
   ideal text of a fill (WCAG contrast with white and with the ink #171717, the higher wins: apps/edge-bff/terminal/src/data/
   brokerAgg.ts badgeInk), and the tone of the text drawn inside each badge of a colour in a part of the screen, read from the
   pixels: a badge is a run of at least 9 pixel rows each holding 6 or more pixels of its fill (a row through a short code
   such as "BB" keeps few: the letters take most of it), and its columns those
   where at least half of the run's rows are of its fill (the widest group of them, gaps of 3 px or less: a line of the
   same colour crossing those rows fills a column in 1-3 rows only, and the text's letters leave a column half filled);
   inside it (2 px in from its edges) a pixel lighter than the fill is white text, a darker one is the ink. */
const wcag = h => { const v = h.match(/[0-9a-f]{2}/gi).map(x => parseInt(x, 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] };
const wcagRatio = (a, b2) => { const x = wcag(a), y = wcag(b2); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) };
const idealInk = fill => wcagRatio(fill, '#ffffff') >= wcagRatio(fill, '#171717') ? '#ffffff' : '#171717';
async function badgeTones(p, clip, cols) {
  const png = await p.screenshot({ clip });
  return p.evaluate(async ([data, cols]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const W = c.width, H = c.height, d = g.getImageData(0, 0, W, H).data, L = k => 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2];
    return cols.map(hex => {
      const q = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), fl = 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2];
      const is = k => Math.abs(d[k] - q[0]) + Math.abs(d[k + 1] - q[1]) + Math.abs(d[k + 2] - q[2]) <= 6;
      // a row another badge covers is that badge's: the axis's labels may overlap by 4 rows, and a light neighbour's fill read as white text
      const near = cols.filter(o => o !== hex).map(o => [1, 3, 5].map(i => parseInt(o.slice(i, i + 2), 16)));
      const covered = (yy, x0, x1) => near.some(o => { let n = 0; for (let x = x0; x <= x1; x++) { const k = (yy * W + x) * 4; if (Math.abs(d[k] - o[0]) + Math.abs(d[k + 1] - o[1]) + Math.abs(d[k + 2] - o[2]) <= 6) n++ } return n >= 6 });
      const rows = []; for (let y = 0; y < H; y++) { let n = 0, x0 = W, x1 = -1; for (let x = 0; x < W; x++) if (is((y * W + x) * 4)) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x) } rows.push(n >= 6 ? [x0, x1] : null) }
      const out = [];
      for (let y = 0; y < H; y++) { if (!rows[y]) continue; let e = y; while (e + 1 < H && rows[e + 1]) e++;
        if (e - y + 1 >= 9) {
          const full = []; for (let x = 0; x < W; x++) { let n = 0; for (let yy = y; yy <= e; yy++) if (is((yy * W + x) * 4)) n++; if (n * 2 >= e - y + 1) full.push(x) }
          let best = [0, -1]; for (let i = 0, a = 0; i < full.length; i++) { if (i && full[i] - full[i - 1] > 4) a = i; if (full[i] - full[a] > best[1] - best[0]) best = [full[a], full[i]] }
          if (best[1] - best[0] < 12) { y = e; continue }
          const x0 = best[0] + 2, x1 = best[1] - 2; let lighter = 0, darker = 0, lo = 255, hi = 0;
          for (let yy = y + 2; yy <= e - 2; yy++) if (!covered(yy, x0, x1)) for (let x = x0; x <= x1; x++) { const k = (yy * W + x) * 4; if (is(k)) continue; const l = L(k); lo = Math.min(lo, l); hi = Math.max(hi, l); if (l > fl + 20) lighter++; else if (l < fl - 20) darker++ }
          out.push({ y, h:e - y + 1, x:[best[0], best[1]], lighter, darker, lo:Math.round(lo), hi:Math.round(hi) }) }
        y = e }
      return { hex, badges:out };
    });
  }, [png.toString('base64'), cols]);
}
/* the same reading inside boxes the page gives (an svg badge's rect, page coordinates): [{ hex, x, y, width, height }] */
async function boxTones(p, boxes) {
  const out = [];
  for (const bx of boxes) {
    const png = await p.screenshot({ clip:{ x:bx.x, y:bx.y, width:bx.width, height:bx.height } });
    out.push(await p.evaluate(async ([data, hex]) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const W = c.width, H = c.height, d = g.getImageData(0, 0, W, H).data, L = k => 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2];
      const q = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), fl = 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2];
      let lighter = 0, darker = 0, lo = 255, hi = 0;
      for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { const k = (y * W + x) * 4; if (Math.abs(d[k] - q[0]) + Math.abs(d[k + 1] - q[1]) + Math.abs(d[k + 2] - q[2]) <= 6) continue;
        const l = L(k); lo = Math.min(lo, l); hi = Math.max(hi, l); if (l > fl + 20) lighter++; else if (l < fl - 20) darker++ }
      return { hex, badges:[{ h:H, lighter, darker, lo:Math.round(lo), hi:Math.round(hi) }] };
    }, [png.toString('base64'), bx.hex]));
  }
  return out;
}
/* white text: mostly lighter pixels, some near white; the ink: mostly darker, some near #171717 (a grey #8f8f8f text, M890,
   reaches neither: its pixels stop at 143) */
const toneOk = (fill, t) => t.badges.length > 0 && t.badges.every(x => idealInk(fill) === '#ffffff' ? x.lighter >= 15 && x.darker * 4 <= x.lighter && x.hi >= 200
  : x.darker >= 15 && x.lighter * 4 <= x.darker && x.lo <= 90);

/* the ink of a band: space from its top line to the first dark pixel row and from the last one to its bottom line */
async function ink(p, sel, i = 0) {
  const el = (await p.$$(sel))[i]; if (!el) return null;
  await el.scrollIntoViewIfNeeded().catch(() => {});
  const bb = await el.boundingBox(), vp = p.viewportSize();
  if (!bb || !bb.height || bb.y < 0 || bb.y + bb.height > vp.height) return null;   // a heading out of view is not measured
  const png = await p.screenshot({ clip:bb });
  return p.evaluate(async ([data, h]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, sc = c.height / h;
    const lum = k => 0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2];
    const bg = lum((Math.floor(c.height / 2) * c.width + 2) * 4);
    const rows = [];
    for (let y = 0; y < c.height; y++) { let n = 0; for (let x = 0; x < c.width; x++) if (bg - lum((y * c.width + x) * 4) > 60) n++; rows.push(n) }
    const isLine = n => n > c.width * 0.6;                     // the band's own border lines are not ink
    let top = 0; while (top < rows.length && isLine(rows[top])) top++;
    let bot = rows.length - 1; while (bot > 0 && isLine(rows[bot])) bot--;
    const yy = rows.map((n, y) => n && !isLine(n) ? y : -1).filter(y => y >= 0);
    if (!yy.length) return null;
    return { above:+((yy[0] - top) / sc).toFixed(1), below:+((bot - yy[yy.length - 1]) / sc).toFixed(1) };
  }, [png.toString('base64'), bb.height]);
}

/* EXEC-TERMINAL-REFINE R1 (UD277 "Opsi 3b", the user 2026-12-15): the Institutional vs Retail section's choices beside its
   three figures (Now, vs mean, Outside band), no headline row under them. No blank space (UI_TABLES_LAYOUT.md T3; the user's
   black box): the two columns start and end on one line, the choices' first label (or row) at the top and last segment at
   the bottom, the figures from the top to the bottom of their column (narrow) or each beside its row (wide), the segments to
   their column's right edge and the figures to the section's right edge. Narrow (the 316 and 280 px panels, the phone's
   drawer): each label above its segment, the segments on one edge; wide (480 px): label and segment on one line. Now bold
   (600+) and at least 20 px, green above 0 and red below; no text cut, wrapped or outside its box. */
/* "panel" in these measures is the panel's own width: on the live page the aside also holds the rail of Broker activity,
   Watchlist and Alerts at its right edge (EXEC-TERMINAL-ALERTS A6, 44 px), which is not the panel's */
const irTop = p => p.evaluate(() => {
  const body = document.getElementById('irBody'), top = body?.querySelector('.ir-top'); if (!top) return null;
  const R = e => e.getBoundingClientRect(), mid = e => R(e).top + R(e).height / 2, ctls = top.querySelector('.ir-ctls'), stats = top.querySelector('.ir-stats'), c = R(ctls), s = R(stats), b = R(body);
  const labs = [...ctls.querySelectorAll('.ir-lab')], segs = [...ctls.querySelectorAll('.seg')], st = [...stats.querySelectorAll('.ir-st')];
  const now = stats.querySelector('.ir-st-now .ir-stv'), cs = getComputedStyle(now);
  const texts = [...top.querySelectorAll('.ir-lab, .seg button, .ir-stl, .ir-stv')];
  return { panel:Math.round(R(document.getElementById('brokerPanel')).width - (document.getElementById('rpRail')?.offsetWidth || 0)), wide:top.classList.contains('wide'), labels:labs.map(l => l.textContent), stl:st.map(e => e.querySelector('.ir-stl').textContent),
    topDy:+(s.top - c.top).toFixed(1), botDy:+(s.bottom - c.bottom).toFixed(1), segBot:+(c.bottom - R(segs.at(-1)).bottom).toFixed(1), firstTop:+(Math.min(R(labs[0]).top, R(segs[0]).top) - c.top).toFixed(1),
    statsTop:+(R(st[0]).top - s.top).toFixed(1), statsBot:+(s.bottom - R(st.at(-1)).bottom).toFixed(1),
    rowAlign:[+(mid(st[1]) - mid(segs[0])).toFixed(1), +(mid(st[2]) - mid(segs[1])).toFixed(1), +(mid(st[0]) - (c.top + c.height / 2)).toFixed(1)],
    segRight:segs.map(g => +(c.right - R(g).right).toFixed(1)), statsRight:+(b.right - s.right).toFixed(1), segLeft:segs.map(g => +R(g).left.toFixed(1)),
    labelAbove:labs.map((l, k) => +(R(segs[k]).top - R(l).bottom).toFixed(1)), rowMid:labs.map((l, k) => +(mid(l) - mid(segs[k])).toFixed(1)),
    nowSize:parseFloat(cs.fontSize), nowWeight:+cs.fontWeight, nowVal:now.textContent, nowCls:now.className,
    // cut: wider than its box; wrapped: its text on more than one line (a Range's line boxes, not the box's height: a button is taller than its text)
    over:texts.filter(e => { const g = document.createRange(); g.selectNodeContents(e); const ts = [...g.getClientRects()].filter(q => q.width > 0).map(q => q.top).sort((a, b) => a - b);
      return e.scrollWidth > e.clientWidth + 1 || ts.some((t, k) => k > 0 && t - ts[k - 1] > 2) }).map(e => e.textContent),
    headline:!!body.querySelector('.ir-now'), topOver:top.scrollWidth > top.clientWidth + 1 || R(top).right > b.right + 0.5 };
});
const irTopOk = (m, wide) => !!m && m.wide === wide && /^Rolling (days|weeks|months)$/.test(m.labels[0]) && m.labels[1] === 'Display' && m.stl.join() === 'Now,vs mean,Outside band'
  && Math.abs(m.topDy) <= 1 && Math.abs(m.botDy) <= 1 && Math.abs(m.segBot) <= 1 && Math.abs(m.firstTop) <= 1 && m.segRight.every(x => Math.abs(x) <= 1) && Math.abs(m.statsRight) <= 1
  && Math.abs(m.segLeft[0] - m.segLeft[1]) <= 1
  && (wide ? m.rowMid.every(x => Math.abs(x) <= 1) && m.rowAlign.every(x => Math.abs(x) <= 1.5) : m.labelAbove.every(x => x >= 0 && x <= 6) && Math.abs(m.statsTop) <= 1.5 && Math.abs(m.statsBot) <= 1.5)
  && m.nowSize >= 20 && m.nowWeight >= 600 && (m.nowVal === '—' || (/^\+/.test(m.nowVal) ? /\bup\b/.test(m.nowCls) : /^−/.test(m.nowVal) ? /\bdown\b/.test(m.nowCls) : true))
  && !m.over.length && !m.headline && !m.topOver;

for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['phone', devices['iPhone 13']]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push(nm + ' ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.broker.collapsed', '0'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL03', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  const r = R[nm] = {};

  // 1. Indicators window: one start line for the column header, the group headings and the names; text in the band's middle
  await p.click('#indBtn'); await p.waitForSelector('#indMenu:not([hidden])'); await p.click('#indMenu [data-g="all"]'); await p.waitForTimeout(300);
  r.starts = await p.evaluate(() => {
    const x = el => { if (!el || !el.offsetWidth) return null; const rg = document.createRange(); rg.selectNodeContents(el); const rc = [...rg.getClientRects()][0]; return rc ? Math.round(rc.left * 10) / 10 : null };
    return { col:x(document.querySelector('.im-cols span:nth-child(2)')), sec:[...document.querySelectorAll('.im-list .im-sec')].slice(0, 3).map(x), name:x(document.querySelector('.im-row[data-id] .nmt')) };
  });
  [...r.starts.sec, r.starts.col].filter(v => v !== null).forEach((v, k) => check(`${nm} start ${k}`, Math.abs(v - r.starts.name) <= 1, r.starts));
  r.bands = { cols:await ink(p, '.im-cols'), sec1:await ink(p, '.im-list .im-sec', 0), sec2:await ink(p, '.im-list .im-sec', 1) };
  for (const [k, v] of Object.entries(r.bands)) if (v) check(`${nm} band ${k}`, Math.abs(v.above - v.below) <= 1, v);
  await p.screenshot({ path:`${SP}/look11_${nm}_ind.png`, clip:await p.locator('.im-main').boundingBox() });
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);

  // 1b. EXEC-PANE-ORDER: a pane's Move up / Move down centred on its title's line, between the drawing toolbar and the row
  const paneRow = await p.$('.ind-row.in-pane');
  if (paneRow) {
    const rb = await paneRow.boundingBox(); await p.mouse.move(rb.x + rb.width / 2, rb.y + rb.height + 30); await p.waitForTimeout(250);
    r.move = await p.evaluate(() => { const m = [...document.querySelectorAll('.ind-move')].find(x => getComputedStyle(x).opacity === '1'); if (!m) return null;
      const row = [...document.querySelectorAll('.ind-row.in-pane')].find(x => Math.abs(x.getBoundingClientRect().top - m.getBoundingClientRect().top) < 30), k = row.querySelector('.ind-k').getBoundingClientRect(), mb = m.getBoundingClientRect(), bar = document.querySelector('.dr-bar')?.getBoundingClientRect();
      return { dy:+((mb.top + mb.height / 2) - (k.top + k.height / 2)).toFixed(1), row:+(row.getBoundingClientRect().left - mb.right).toFixed(1), bar:bar ? +(mb.left - bar.right).toFixed(1) : 0 } });
    check(`${nm} pane move buttons`, r.move && Math.abs(r.move.dy) <= 1 && r.move.row >= 0 && r.move.bar >= 0, r.move);
    /* EXEC-REFINE-17DEC RF10 (the user 2026-12-17: "tambah X here to remove indicator. Ensure alignment baik"): Move up,
       Move down and Remove on one line, their middles within 0.5 px, the same size, border, corners and colours, 2 px
       apart, each with a 24 px hit at least (a touch screen's 32 px tall), the group clear of the drawing toolbar and of the
       title's text; Remove takes the indicator off by the legend's path and Ctrl+Z brings it back */
    r.rf10 = await p.evaluate(() => { const m = [...document.querySelectorAll('.ind-move')].find(x => getComputedStyle(x).opacity === '1'); if (!m) return null;
      const bs = [...m.querySelectorAll('button')], q = bs.map(x => x.getBoundingClientRect()), cs = bs.map(x => getComputedStyle(x)), hit = bs.map(x => getComputedStyle(x, '::before'));
      const row = [...document.querySelectorAll('.ind-row.in-pane')].find(x => Math.abs(x.getBoundingClientRect().top - m.getBoundingClientRect().top) < 30), tx = row.querySelector('.ind-k').getBoundingClientRect().left;
      const bar = m.parentElement.querySelector(':scope > .dr-bar'), br = bar && bar.offsetWidth ? bar.getBoundingClientRect().right : null, mb = m.getBoundingClientRect();
      return { labels:bs.map(x => x.dataset.label), mids:q.map(x => +(x.top + x.height / 2).toFixed(2)), sizes:q.map(x => [+x.width.toFixed(1), +x.height.toFixed(1)]),
        gaps:q.slice(1).map((x, k) => +(x.left - q[k].right).toFixed(1)), look:cs.map(c => [c.borderTopWidth, c.borderTopColor, c.borderRadius, c.backgroundColor, c.color].join()),
        hit:hit.map((h, k) => [+(q[k].width - 2 * parseFloat(getComputedStyle(bs[k]).borderLeftWidth) - parseFloat(h.left) - parseFloat(h.right)).toFixed(1), +(q[k].height - 2 * parseFloat(getComputedStyle(bs[k]).borderTopWidth) - parseFloat(h.top) - parseFloat(h.bottom)).toFixed(1)]),
        toBar:br === null ? null : +(mb.left - br).toFixed(1), toText:+(tx - mb.right).toFixed(1), del:bs[2]?.dataset.act, aria:bs[2]?.getAttribute('aria-label') } });
    const R10 = r.rf10, coarse = nm === 'phone';
    check(`${nm} RF10: Move up, Move down and Remove on one line, middles within 0.5 px, one look, 2 px apart, hits 24 px tall (32 px on a touch screen) and at least 22 px wide (EXEC-REFINE-23DEC D1: 20 px buttons, clear of the axis line), clear of the toolbar and the title`,
      !!R10 && R10.labels.join() === 'Move up,Move down,Remove' && R10.del === 'del' && /^Remove /.test(R10.aria) && Math.max(...R10.mids) - Math.min(...R10.mids) <= 0.5
        && new Set(R10.sizes.map(String)).size === 1 && new Set(R10.look).size === 1 && R10.gaps.every(g => Math.abs(g - 2) <= 0.5)
        && R10.hit.every(([w, h]) => w >= 22 && h >= (coarse ? 32 : 24)) && (R10.toBar === null || R10.toBar >= 2) && R10.toText >= 2, R10);
    if (!coarse) {
      const n0 = await p.$$eval('.ind-row.in-pane', x => x.length);
      await p.locator('.ind-move.on button[data-act="del"]').click(); await p.waitForTimeout(400);
      const n1 = await p.$$eval('.ind-row.in-pane', x => x.length);
      await p.keyboard.press('Control+z'); await p.waitForTimeout(600);
      const n2 = await p.$$eval('.ind-row.in-pane', x => x.length);
      r.rf10del = { n0, n1, n2 };
      check(`${nm} RF10: Remove takes the pane's indicator off and Ctrl+Z brings it back`, n0 >= 1 && n1 === n0 - 1 && n2 === n0, r.rf10del);
      await p.mouse.move(rb.x + rb.width / 2, rb.y + rb.height + 30); await p.waitForTimeout(300);   // the pointer back in the pane, as before
    }
  }
  /* EXEC-QA5-FIX (2026-11-07): an added indicator shows its value on the last candle (a slip once hid every Flow output:
     its "show" flag fell inside a comment, and no other check read the legend's value) */
  r.legend = await p.evaluate(() => [...document.querySelectorAll('.ind-row.in-pane')].map(x => x.querySelector(':scope > b')?.textContent || ''));
  check(`${nm} indicator value shown`, r.legend.length > 0 && r.legend.every(t => /\d/.test(t) && !/^No |^Needs |^Before /.test(t)), r.legend);
  /* EXEC-LEGEND-HIDE (2026-11-08): the legend's last button hides every indicator name (price and panes) and reads its
     count, its text in the middle of the button; a second click brings them back */
  { const shown0 = await p.evaluate(() => [...document.querySelectorAll('.ind-row')].filter(r => r.offsetWidth).length);
    await p.click('.legend-fold'); await p.waitForTimeout(250);
    r.legendHide = await p.evaluate(() => { const b = document.querySelector('.legend-fold'), t = b.querySelector('span'), br = b.getBoundingClientRect(), tr = t?.getBoundingClientRect();
      return { rows:[...document.querySelectorAll('.ind-row')].filter(r => r.offsetWidth).length, n:t?.textContent, dy:tr ? +((tr.top + tr.height / 2) - (br.top + br.height / 2)).toFixed(1) : null } });
    await p.click('.legend-fold'); await p.waitForTimeout(250);
    r.legendHide.back = await p.evaluate(() => [...document.querySelectorAll('.ind-row')].filter(r => r.offsetWidth).length);
    check(`${nm} legend hide`, r.legendHide.rows === 0 && +r.legendHide.n === shown0 && Math.abs(r.legendHide.dy) <= 1 && r.legendHide.back === shown0, { shown0, ...r.legendHide }) }
  // 2. every visible toggle: the thumb in the middle of its track (the Events window open for its master switch)
  await p.click('#evBtn'); await p.waitForTimeout(300);
  r.toggles = await p.evaluate(() => [...document.querySelectorAll('.toggle')].filter(t => t.offsetWidth).map(t => {
    const a = t.querySelector('.track').getBoundingClientRect(), h = t.querySelector('.thumb').getBoundingClientRect();
    return [t.querySelector('input')?.id, +((h.top + h.height / 2) - (a.top + a.height / 2)).toFixed(2)];
  }));
  r.toggles.forEach(([id, dy]) => check(`${nm} toggle ${id}`, Math.abs(dy) <= 0.5, dy));
  await p.screenshot({ path:`${SP}/look11_${nm}_ev.png`, clip:await p.locator('#evPop .ev-head').boundingBox() });
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);

  // 3. right panel (desktop): the period row alone; the market choice at its row's right; Net / Gross first; labels
  if (nm === 'd1440') {
    r.rows = await p.evaluate(() => {
      const right = sel => { const e = document.querySelector(sel); if (!e) return null; const row = e.parentElement.getBoundingClientRect(), x = e.getBoundingClientRect(); return +(row.right - x.right).toFixed(1) };
      return { fd:right('#fdBoard'), acc:right('#accBoard'), bsBoard:right('#bsBoard'), accPeriodHasSelect:!!document.querySelector('#accRange select'),
        bsFirst:document.querySelector('#bsBoard')?.parentElement.firstElementChild.id, accHint:document.querySelector('#accHint').textContent,
        fdLabels:[...document.querySelectorAll('.fdm-eq span, .fdm-row.h span')].map(e => e.textContent).filter(Boolean) };
    });
    for (const k of ['fd', 'acc', 'bsBoard']) check(`row ${k}`, r.rows[k] !== null && Math.abs(r.rows[k]) <= 1, r.rows[k]);
    // and each control row is one line: every child on the same top (the market choice does not drop to a line of its own)
    r.oneLine = await p.evaluate(() => Object.fromEntries(['#fdBoard', '#accBoard', '#bsBoard'].map(s => { const row = document.querySelector(s)?.parentElement;
      return [s, row ? new Set([...row.children].filter(c => c.offsetWidth).map(c => Math.round(c.getBoundingClientRect().top))).size === 1 : null] })));
    for (const [k, v] of Object.entries(r.oneLine)) check(`one line ${k}`, v === true, v);
    check('acc period row', !r.rows.accPeriodHasSelect, r.rows.accPeriodHasSelect);
    // EXEC-RP-LOOK R3/R7: Top brokers' ratio badge on the period row; no tooltip on the map's points
    // R8: no ratio badge; the ladder's marked step carries the ratio in its tooltip
    // R9 (2026-11-08): the ladder's tooltip is the ratio and the verdict's badge only; R10: no level row, no lane caption
    r.accRatio = await p.evaluate(() => ({ badges:document.querySelectorAll('.acc-ratio').length, tip:document.querySelector('.acc-ladder')?.dataset.tip || null,
      lv:document.querySelectorAll('.acc-lv').length, cap:document.querySelectorAll('.acc-cap').length }));
    check('acc ladder tooltip', r.accRatio.badges === 0 && /^[+−]?\d+\.\d{2}% · <span class="tag (acc|dist|neu)( big)?">(Big )?(Acc|Dist|Neutral)<\/span>$/.test(r.accRatio.tip || '') && !r.accRatio.lv && !r.accRatio.cap, r.accRatio);
    r.mapTips = await p.evaluate(() => document.querySelectorAll('.fdm-pt[data-tip], .fdm-pt [data-tip], .fdm-pt[title]').length);
    check('map points without tooltip', r.mapTips === 0, r.mapTips);
    check('bs first', r.rows.bsFirst === 'bsMode', r.rows.bsFirst);
    check('acc hint', !/net|Acc|Dist|Neutral|Regular/.test(r.rows.accHint), r.rows.accHint);
    check('fd labels', !r.rows.fdLabels.some(t => /^[XY] |Top N|X foreign|Y dom/.test(t)), r.rows.fdLabels);
    // the readout folds, stays folded after a reload, and opens again
    const sec = p.locator('.st[data-sec="fdmap"]'); await sec.scrollIntoViewIfNeeded();
    await p.click('.fdm-fold'); await p.waitForTimeout(200);
    r.fold = { stored:await p.evaluate(() => localStorage.getItem('ml.fd.readout')), hidden:await p.$eval('#fdmDetail', e => e.hidden), line:await p.$eval('.fdm-fold', e => e.textContent) };
    await p.screenshot({ path:`${SP}/look11_fd_folded.png`, clip:await sec.boundingBox() });
    await p.reload(); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
    r.fold.after_reload = await p.$eval('#fdmDetail', e => e.hidden);
    await p.locator('.fdm-fold').scrollIntoViewIfNeeded(); await p.click('.fdm-fold'); await p.waitForTimeout(200);
    r.fold.reopened = await p.$eval('#fdmDetail', e => !e.hidden);
    check('fold', r.fold.stored === '0' && r.fold.hidden && r.fold.after_reload && r.fold.reopened, r.fold);
    for (const s of ['bs', 'acc', 'fdmap']) { const l = p.locator(`.st[data-sec="${s}"]`); await l.scrollIntoViewIfNeeded(); await p.screenshot({ path:`${SP}/look11_${s}.png`, clip:await l.boundingBox() }) }
    // EXEC-FD-WINDOW: the Foreign × Domestic window's control row is one line with its Board choice at the right, and its
    // table's column header sits in the middle of its band
    const fdPop = p.locator('.st[data-sec="fdmap"] .st-pop'); await fdPop.scrollIntoViewIfNeeded(); await fdPop.click();
    await p.waitForSelector('.fw .pw-fdw'); await p.waitForTimeout(300);
    r.fdWin = await p.evaluate(() => { const row = document.querySelector('.fw:has(.pw-fdw) .pw-ctl'), sel = row.querySelector('select');
      return { oneLine:new Set([...row.children].map(c => Math.round(c.getBoundingClientRect().top))).size === 1, right:+(row.getBoundingClientRect().right - sel.getBoundingClientRect().right).toFixed(1) } });
    check('fd window row', r.fdWin.oneLine && Math.abs(r.fdWin.right) <= 1, r.fdWin);
    r.fdWin.head = await ink(p, '.fw .pw-fdt thead tr');
    if (r.fdWin.head) check('fd window table header', Math.abs(r.fdWin.head.above - r.fdWin.head.below) <= 1, r.fdWin.head);
    // UD185: Institutional vs Retail: the section's control row (window, display) is one line and its heading's text sits in
    // the middle of its band; its window's control row is one line with its Board choice at the right
    const irSec = p.locator('.st[data-sec="ir"]'); await irSec.scrollIntoViewIfNeeded(); await p.waitForTimeout(200);
    // each control named by its label (the user 2026-12-10: "ini filter mesti di tambah label"); R1 (UD277): the three
    // figures beside them, no blank space, no headline row, at the default 316 px panel (narrow)
    r.ir = await p.evaluate(() => ({ shown:!document.querySelector('.st[data-sec="ir"]').hidden }));
    r.ir.top = await irTop(p);
    r.ir.head = await ink(p, '.st[data-sec="ir"] .st-head');
    check('ir section (R1, 316 px panel): the choices beside Now, vs mean and Outside band, labels above the segments, no blank space, Now bold and large', r.ir.shown && irTopOk(r.ir.top, false), r.ir);
    /* the user 2026-12-11 (SS1, red box): no formula line under the Rolling chart (its STD band keeps its line) */
    r.irRow = await p.evaluate(() => { const sub = document.querySelector('#irBody .rp-sub');
      return { panel:Math.round(document.getElementById('brokerPanel').getBoundingClientRect().width - (document.getElementById('rpRail')?.offsetWidth || 0)), formula:!!sub && !sub.hidden && sub.getBoundingClientRect().height > 0 } });
    check('ir section: no formula line under the Rolling chart', !r.irRow.formula, r.irRow);
    if (r.ir.head) check('ir section heading', Math.abs(r.ir.head.above - r.ir.head.below) <= 1, r.ir.head);
    await p.screenshot({ path:`${SP}/look11_ir.png`, clip:await irSec.boundingBox() });
    /* CHK1210-A5-5 (PAGE_PERFORMANCE section 3): a view change (zoom on the chart) redraws the section's figures within the
       view-change budget (100 ms) and keeps its controls as the same elements; a choice still redraws them */
    await p.evaluate(() => { window.__irBtn = document.querySelector('#irBody .ir-ctls button[data-k="w"]'); window.__irOut = document.querySelector('#irBody .ir-out').innerHTML });
    { // a point of the chart's plot that no open window covers (the Foreign × Domestic window is open here); not on a price
      // axis, where the wheel zooms the prices (app/smoothNav.ts, CHART_INTERACTIONS.md C15)
      const pt = await p.evaluate(() => { const c = document.querySelector('#chart').getBoundingClientRect(), n = document.querySelector('#chart').__smoothNav;
        const lw = n ? n.chart.priceScale('left').width() : 120, rw = n ? n.chart.priceScale('right').width() : 80;
        for (let fy = .2; fy < .8; fy += .1) for (let fx = .1; fx < .9; fx += .1) { const x = c.left + c.width * fx, y = c.top + c.height * fy;
          if (x < c.left + lw + 4 || x > c.right - rw - 4) continue;
          if (document.elementFromPoint(x, y)?.closest('#chart')) return { x, y } } return null });
      if (pt) { await p.mouse.move(pt.x, pt.y); for (let k = 0; k < 3; k++) { await p.mouse.wheel(0, -300); await p.waitForTimeout(80) } }   // zoomed in: fewer candles
      await p.mouse.move(1, 1); await p.waitForTimeout(1200) }
    r.irView = await p.evaluate(() => ({ same:!!window.__irBtn && document.contains(window.__irBtn) && window.__irBtn === document.querySelector('#irBody .ir-ctls button[data-k="w"]'),
      redrawn:document.querySelector('#irBody .ir-out').innerHTML !== window.__irOut, ms:+document.getElementById('irBody').dataset.drawMs }));
    check('ir section: a view change redraws the figures within 100 ms and keeps the controls', r.irView.same && r.irView.redrawn && r.irView.ms <= 100, r.irView);
    await irSec.locator('.st-pop').click(); await p.waitForSelector('.fw[data-win="ir"] .ir-wctl'); await p.waitForTimeout(300);
    // EXEC-IR-TIDY: the row is the labelled groups (Period with Chart view, Investors, Board), the Board choice at the right
    r.irWin = await p.evaluate(() => { const row = document.querySelector('.fw[data-win="ir"] .ir-wctl'), sels = row.querySelectorAll('select'), sel = sels[sels.length - 1];
      return { oneLine:new Set([...row.children].map(c => { const b = c.getBoundingClientRect(); return Math.round(b.top + b.height / 2) })).size === 1, right:+(row.getBoundingClientRect().right - sel.getBoundingClientRect().right).toFixed(1) } });
    check('ir window row', r.irWin.oneLine && Math.abs(r.irWin.right) <= 1, r.irWin);
    await p.click('.fw[data-win="ir"] [data-act=close]'); await p.waitForTimeout(200);
    await p.screenshot({ path:`${SP}/look11_fd_window.png`, clip:await p.locator('.fw:has(.pw-fdw)').boundingBox() });
  }
  await ctx.close();
}
/* EXEC-QA5-FIX (re-test 2026-11-07, N1): at the right panel's minimum width (260 px) no figure of a panel table runs into
   its neighbour (two decimals once did: "−57.56%+30.44%−27.12%"): every cell's text fits its cell */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('narrow ' + e.message));
  await p.addInitScript(() => { localStorage.setItem('ml.broker.collapsed', '0'); localStorage.setItem('ml.broker.w', '260') });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  R.narrow = await p.evaluate(() => ({ panel:Math.round(document.getElementById('brokerPanel').getBoundingClientRect().width - (document.getElementById('rpRail')?.offsetWidth || 0)),
    over:[...document.querySelectorAll('.fdm-row span, .rp-t td, .rp-t th')].filter(e => e.offsetWidth && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent).slice(0, 8) }));
  check('narrow panel cells fit', R.narrow.panel <= 270 && !R.narrow.over.length, R.narrow);
  /* the user 2026-12-11 (SS1, black box), then R1 (UD277): in a tight panel each label above its segment, the segments on one
     edge; in a panel as wide as the user's (480 px) label and segment on one line; the figures beside them in both */
  for (const w of [480, 400]) { const c2 = await b.newContext({ viewport:{ width:1440, height:900 } }), q = await c2.newPage(); q.on('pageerror', e => errs.push('ir ' + w + ' ' + e.message));
    await q.addInitScript(w => { localStorage.setItem('ml.broker.collapsed', '0'); localStorage.setItem('ml.broker.w', String(w)) }, w);
    await q.goto(origin + '/terminal-app/'); await q.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await q.waitForTimeout(2500);
    const irS = q.locator('.st[data-sec="ir"]'); await irS.scrollIntoViewIfNeeded(); await q.waitForTimeout(300);
    /* R1 (UD277): a 480 px panel (the user's wide panel) takes the wide layout, a 400 px one the narrow; both without blank space */
    R['irWide' + w] = await irTop(q);
    check(`ir section (R1, ${w} px panel): ${w === 480 ? 'wide, label and segment on one line, Now beside two rows of figures' : 'narrow, labels above the segments'}, no blank space`, irTopOk(R['irWide' + w], w === 480), R['irWide' + w]);
    await q.screenshot({ path:`${SP}/look11_ir_${w}.png`, clip:await irS.boundingBox() });
    await c2.close() }
  { const irS = p.locator('.st[data-sec="ir"]'); await irS.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    R.irNarrow = await irTop(p);
    check('ir section (R1, 260 px panel): narrow, segments on one edge, the figures beside them, no blank space, nothing cut', irTopOk(R.irNarrow, false), R.irNarrow);
    await p.screenshot({ path:`${SP}/look11_ir_260.png`, clip:await irS.boundingBox() }) }

  await ctx.close() }
/* EXEC-FLOW-NEW-3 (user 2026-11-08): FL51 Loaders' floating box. Its head (title, period, two buttons) is one line with its
   text in the middle of the band; the box sits inside the chart and stays there after a drag past the chart's edge; the
   table's first column starts where the head's title starts. EXEC-RP-LOOK-2 B: a settings dialog's open control has no
   border line, only the soft shadow of the Indicators window's search box. */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('box ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL51', params:{ lines:true } }, { def:'FL52', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(3000);
  const geo = () => p.evaluate(() => { const box = document.querySelector('.ind-box[data-def="FL51"]'), st = document.querySelector('.chart-legend').parentElement.getBoundingClientRect(), r = box.getBoundingClientRect(), head = box.querySelector('.ldb-head');
    return { inside:r.left >= st.left && r.top >= st.top && r.right <= st.right && r.bottom <= st.bottom, inWin:r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      headLines:new Set([...head.children].map(c => Math.round(c.getBoundingClientRect().top + c.getBoundingClientRect().height / 2))).size,
      col:(() => { const th = box.querySelector('.ldb-t th'), mk = box.querySelector('.ldb-b'), t0 = head.querySelector('b').getBoundingClientRect().left;
        return [th.getBoundingClientRect().left + parseFloat(getComputedStyle(th).paddingLeft) - t0, mk.getBoundingClientRect().left + parseFloat(getComputedStyle(mk).paddingLeft) - t0].map(v => +v.toFixed(1)) })(), rows:box.querySelectorAll('.ldb-t tbody tr').length } });
  R.box = { first:await geo(), head:await ink(p, '.ind-box[data-def="FL51"] .ldb-head b') };
  /* FL52's box (user 2026-11-08; its head two rows since the user 2026-12-07, SS of the box: title, start date and × on the
     first, the switches on the second, each row one line): inside the chart, not over the Loaders box, its text start under
     the title. The user 2026-12-07 ("ketika di klik tidak exactly appear di tengah layar", "5. OK"): the boxes open in the
     middle of the price pane, the second beside the first, the two centred as one group, each on the pane's middle line */
  R.inv = await p.evaluate(() => { const b = document.querySelector('.ind-box[data-def="FL52"]'), l = document.querySelector('.ind-box[data-def="FL51"]'), st = document.querySelector('.chart-legend').parentElement.getBoundingClientRect();
    const r = b.getBoundingClientRect(), q = l.getBoundingClientRect(), head = b.querySelector('.ldb-head'), t0 = head.querySelector('b').getBoundingClientRect().left, th = b.querySelector('.ldb-t th');
    const line = el => el ? new Set([...el.children].map(c => Math.round(c.getBoundingClientRect().top + c.getBoundingClientRect().height / 2))).size : null;
    const axis = document.querySelector('#chart table tr')?.lastElementChild?.getBoundingClientRect().width ?? 0, mid = x => x.top + x.height / 2;
    const gl = Math.min(r.left, q.left), gr = Math.max(r.right, q.right);
    return { rows:[line(head.querySelector('.ldb-h1')), line(head.querySelector('.ldb-h2'))], headRows:head.children.length,
      inside:r.left >= st.left && r.right <= st.right && r.top >= st.top && r.bottom <= st.bottom, apart:r.right <= q.left || r.left >= q.right || r.bottom <= q.top || r.top >= q.bottom,
      col:+(th.getBoundingClientRect().left + parseFloat(getComputedStyle(th).paddingLeft) - t0).toFixed(1),
      w:Math.round(r.width), beside:r.left >= q.right || r.right <= q.left, dMid:+(mid(r) - mid(q)).toFixed(1),
      dCentre:+((gl + gr) / 2 - (st.left + (st.width - axis) / 2)).toFixed(1) } });
  check('inventory box head two rows of one line each, inside the chart, apart from the Loaders box, columns under the title', R.inv.headRows === 2 && R.inv.rows[0] === 1 && R.inv.rows[1] === 1
    && R.inv.inside && R.inv.apart && Math.abs(R.inv.col) <= 1, R.inv);
  check('the Loaders and Broker Inventory boxes open side by side, centred as one group in the chart area (within 3 px), on one middle line, the inventory box compact (under 360 px)',
    R.inv.beside && Math.abs(R.inv.dCentre) <= 3 && Math.abs(R.inv.dMid) <= 2 && R.inv.w < 360, R.inv);
  const h = await p.locator('.ind-box[data-def="FL51"] .ldb-head b').boundingBox(); await p.mouse.move(h.x + 4, h.y + 4); await p.mouse.down(); await p.mouse.move(h.x + 900, h.y + 900, { steps:5 }); await p.mouse.up();
  R.box.dragged = await geo();
  /* user 2026-11-08: a box dragged may leave the chart (over the whole Terminal) but never the window */
  check('loaders box head one line, inside the chart, dragged inside the window, rows', R.box.first.headLines === 1 && R.box.first.inside && R.box.dragged.inWin && !R.box.dragged.inside && R.box.first.rows >= 1, R.box);
  /* option E's row is one line; the box resizes from its right edge and its bottom edge and keeps inside the chart; a box
     smaller than its table scrolls (user 2026-11-08) */
  R.box.ctlLines = await p.$eval('.ind-box[data-def="FL51"] .ldb-ctl', c => new Set([...c.children].map(x => Math.round(x.getBoundingClientRect().top))).size);
  { const bb = await p.locator('.ind-box[data-def="FL51"]').boundingBox();
    await p.mouse.move(bb.x + bb.width - 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.move(bb.x + bb.width - 42, bb.y + bb.height / 2, { steps:4 }); await p.mouse.up();
    const b2 = await p.locator('.ind-box[data-def="FL51"]').boundingBox();
    await p.mouse.move(b2.x + b2.width / 2, b2.y + b2.height - 2); await p.mouse.down(); await p.mouse.move(b2.x + b2.width / 2, b2.y + b2.height - 122, { steps:4 }); await p.mouse.up();
    const b3 = await p.locator('.ind-box[data-def="FL51"]').boundingBox();
    R.box.resize = { w:[Math.round(bb.width), Math.round(b2.width)], h:[Math.round(b2.height), Math.round(b3.height)], scrolls:await p.$eval('.ind-box[data-def="FL51"] .ldb-scroll', e => e.scrollHeight > e.clientHeight), inside:(await geo()).inWin } }
  check('loaders box option E row one line, resizes from right and bottom, scrolls, inside', R.box.ctlLines === 1 && R.box.resize.w[1] < R.box.resize.w[0] - 30
    && R.box.resize.h[1] < R.box.resize.h[0] - 100 && R.box.resize.scrolls && R.box.resize.inside, R.box);
  check('loaders box columns start under the head title', R.box.first.col.every(v => Math.abs(v) <= 1), R.box.first.col);
  check('loaders box head ink centred', !R.box.head || Math.abs(R.box.head.above - R.box.head.below) <= 1, R.box.head);
  // B: the open settings control
  await p.evaluate(() => (document.querySelector('.ind-row[data-def="FL51"] [data-act="cfg"]')).click());
  await p.waitForSelector('.idlg select.idlg-in, .idlg .idlg-cbtn', { timeout:5000 }).catch(() => {});
  R.focus = await p.evaluate(() => { const el = document.querySelector('.idlg select.idlg-in, .idlg .idlg-cbtn'); if (!el) return null; el.focus(); const cs = getComputedStyle(el);
    return { border:cs.borderTopColor, shadow:cs.boxShadow !== 'none', outline:cs.outlineStyle } });
  check('settings open control: no border line, soft shadow', !!R.focus && /rgba\(0, 0, 0, 0\)|transparent/.test(R.focus.border) && R.focus.shadow && R.focus.outline === 'none', R.focus);
  await ctx.close() }
/* EXEC-INV-AUTO (user 2026-12-07, "B, B"; AGENTS.md "EDGE Terminal look": a new switch and control row enter the check):
   - each box's period is one switch "Select on chart" (track 30 x 17, knob 13, the knob in the middle of its track, off
     by default); the Loaders head one line; FL52's head two rows (the user 2026-12-07: the title, the start date and ×,
     then the Auto-pick and Select on chart switches);
   - the choices mark the selected one with a 2 px underline in the text colour (the others none), bold; Cost lines is a
     checkbox;
   - a box's height is its content's (no empty space under the rows): Top 3 shorter than Top 10, the last row's bottom at
     the box's bottom (2 px for the border), unless the box reached the pane and scrolls;
   - the legend row of FL51 and FL52 has a box button between Save as preset and Remove, on the row's line, pressed while
     the box shows; it hides and shows the box; a row without a box has none;
   - EXEC-TERMINAL-INV-UI (user 2026-12-07, B and "A, ketiganya"; then "1A OK", "4 OK" and the SS of the box): the lists
     keep the user's brokers and add the rule's (3 net buyers with the highest Corr. and 2 net sellers of the 20 most
     active), each marked with a circled A (14 x 14, in its code's line); a click on the A keeps the broker; × takes
     brokers off; after the view moves the brokers taken off are not back and the kept one stays; Auto-pick is a switch:
     off, the list does not follow the view; on again, the added ones are taken off and the rule's of the view added, the
     kept one first;
   - FL52's box: compact, its three columns one width; a click on a row highlights its line (the others fade), Ctrl+click
     adds one, Esc or the same click again clears; each line's value on a badge of its colour on the price axis (only the
     highlighted ones while some are); its legend is its title alone (no broker, no value);
   - the right panel's Broker inventory: the rule's 5 chips, each with its A on its top border (inside its width, over no
     other chip), no value cut; the Auto-pick switch after the chips; Keep, ×, off and on again as the box;
   - FL23 in its pane: the rule's 5 lines, its legend names each broker with the A of the added ones, its row has an Auto
     button (between Save as preset and Remove), and a click on an A keeps that broker. An FL23 saved before this rule (an
     explicit list without brokers_auto: the old rule's frozen pick) opens as the rule's list (user 2026-12-07, Opsi B),
     once: after a Keep and a reload the kept broker is still the user's. */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:1300 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('inv ' + e.message));   // a tall window: the price pane holds the boxes unscrolled beside FL03's pane
  await p.addInitScript(() => { if (!sessionStorage.getItem('i')) { sessionStorage.setItem('i', '1'); localStorage.setItem('ml.broker.collapsed', '0');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL03', params:{} }, { def:'FL51', params:{ lines:true } }, { def:'FL52', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(3500);
  const I = R.invAuto = {};
  const sw = def => p.evaluate(d => { const box = document.querySelector(`.ind-box[data-def="${d}"]`), s = box?.querySelector('.ldb-sw'); if (!s) return null;
    const t = s.querySelector('.ldb-sw-t').getBoundingClientRect(), k = s.querySelector('.ldb-sw-t i').getBoundingClientRect(), head = box.querySelector('.ldb-head');
    return { on:s.getAttribute('aria-checked'), role:s.getAttribute('role'), text:s.textContent.trim(), track:[+t.width.toFixed(1), +t.height.toFixed(1)], knob:[+k.width.toFixed(1), +k.height.toFixed(1)],
      dy:+((k.top + k.height / 2) - (t.top + t.height / 2)).toFixed(2), left:+(k.left - t.left).toFixed(1), bg:getComputedStyle(s.querySelector('.ldb-sw-t')).backgroundColor,
      headLines:new Set([...head.children].map(c => Math.round(c.getBoundingClientRect().top + c.getBoundingClientRect().height / 2))).size,
      acts:new Set([...head.querySelector('.ldb-acts').children].map(c => Math.round(c.getBoundingClientRect().top + c.getBoundingClientRect().height / 2))).size } }, def);
  for (const d of ['FL51']) { const s = I[d] = await sw(d);
    check(`${d} box: one switch "Select on chart", off, 30 x 17 track, 13 px knob in its middle, head one line`, !!s && s.role === 'switch' && s.on === 'false' && s.text === 'Select on chart'
      && s.track[0] === 30 && s.track[1] === 17 && s.knob[0] === 13 && s.knob[1] === 13 && Math.abs(s.dy) <= 0.5 && Math.abs(s.left - 2) <= 0.5 && s.headLines === 1 && s.acts === 1, s) }
  /* the user's option 4 of 2026-12-07 (commit 0af0b2ca): Show, Top and Investor are compact dropdowns, the name and the
     value in one font size on one line (the underlined choices before it) */
  I.seg = await p.evaluate(() => [...document.querySelectorAll('.ind-box[data-def="FL51"] .ldb-dd')].map(x => { const n = x.querySelector('.ldb-dd-n'), v = x.querySelector('.ldb-dd-v'), mid = e => { const q = e.getBoundingClientRect(); return q.top + q.height / 2 };
    return [n.textContent, v.textContent, getComputedStyle(n).fontSize, getComputedStyle(v).fontSize, +(mid(n) - mid(v)).toFixed(2), !!x.querySelector('select[data-param]')] }));
  check('Loaders choices: Show, Top and Investor as dropdowns, name and value in one font size on one line', I.seg.map(x => x[0]).join() === 'Show,Top,Investor'
    && I.seg.every(([, , fn, fv, dy, sel]) => fn === fv && Math.abs(dy) <= 0.5 && sel), I.seg);
  I.chk = await p.evaluate(() => { const c = document.querySelector('.ind-box[data-def="FL51"] .ldb-chk input'); return c ? { type:c.type, on:c.checked, text:c.parentElement.textContent.trim() } : null });
  check('Loaders Cost lines is a checkbox, on', !!I.chk && I.chk.type === 'checkbox' && I.chk.on && I.chk.text === 'Cost lines', I.chk);
  /* the box fits its content */
  const fit = def => p.evaluate(d => { const box = document.querySelector(`.ind-box[data-def="${d}"]`), sc = box.querySelector('.ldb-scroll'), last = sc.lastElementChild.getBoundingClientRect(), r = box.getBoundingClientRect();
    return { h:Math.round(r.height), gap:+(r.bottom - last.bottom).toFixed(1), scrolls:sc.scrollHeight > sc.clientHeight + 1, rows:box.querySelectorAll('.ldb-t tbody tr:not(.ldb-grp)').length } }, def);
  const top = async n => { await p.selectOption('.ind-box[data-def="FL51"] select[data-param="top"]', n); await p.waitForTimeout(400); return fit('FL51') };
  I.top10 = await top('10'); await p.screenshot({ path:`${SP}/look11_inv_loaders_top10.png`, clip:await p.locator('.ind-box[data-def="FL51"]').boundingBox() });
  I.top3 = await top('3'); await p.screenshot({ path:`${SP}/look11_inv_loaders_top3.png`, clip:await p.locator('.ind-box[data-def="FL51"]').boundingBox() });
  check('Loaders box fits its rows: Top 3 shorter than Top 10, no space under the last row', I.top3.h < I.top10.h && I.top3.gap <= 2 && (I.top10.scrolls || I.top10.gap <= 2) && !I.top3.scrolls, I);
  /* FL52's box (the user 2026-12-07, SS of the box, "1A OK", "4 OK"): the rule's 5 (3 net buyers with the highest Corr.
     and 2 net sellers of the 20 most active), each with its circled A; a head of two rows; the three columns one width; a
     click on a row highlights its line (the others fade), Ctrl+click adds one, Esc or the same click again clears; each
     line's value on the price axis in its colour (only the highlighted ones while some are); Keep, ×, the view moved;
     Auto-pick off freezes the list, on chooses again */
  const swOf = (def, text) => p.evaluate(([d, tx]) => { const box = document.querySelector(`.ind-box[data-def="${d}"]`), s = [...(box?.querySelectorAll('.ldb-sw') ?? [])].find(x => x.textContent.trim() === tx); if (!s) return null;
    const t = s.querySelector('.ldb-sw-t').getBoundingClientRect(), k = s.querySelector('.ldb-sw-t i').getBoundingClientRect();
    return { on:s.getAttribute('aria-checked'), role:s.getAttribute('role'), track:[+t.width.toFixed(1), +t.height.toFixed(1)], knob:[+k.width.toFixed(1), +k.height.toFixed(1)], dy:+((k.top + k.height / 2) - (t.top + t.height / 2)).toFixed(2) } }, [def, text]);
  const invBox = () => p.evaluate(() => { const box = document.querySelector('.ind-box[data-def="FL52"]'), mid = e => { const q = e.getBoundingClientRect(); return q.top + q.height / 2 };
    const rows = [...box.querySelectorAll('.ldb-t tbody tr[data-hl]')].map(tr => { const b = tr.querySelector('.ldb-b'), am = tr.querySelector('.ldb-am:not(.is-kept)'), km = tr.querySelector('.ldb-am.is-kept'), q = am?.getBoundingClientRect();
      return { code:b?.textContent, col:b ? getComputedStyle(b).getPropertyValue('--c').trim() : null, auto:!!am, size:q ? [Math.round(q.width), Math.round(q.height)] : null, txt:am ? (am.querySelector('svg circle') && am.querySelector('svg path') ? 'A' : am.textContent) : null,
        round:am ? getComputedStyle(am).borderRadius : null, dy:am ? +(mid(am) - mid(b)).toFixed(2) : null, hl:tr.classList.contains('ldb-hl'), dim:tr.classList.contains('ldb-dim'), kept:!!km, keptOp:km ? +getComputedStyle(km).opacity : null } });
    const h1 = box.querySelector('.ldb-h1'), h2 = box.querySelector('.ldb-h2'), x = h1?.querySelector('.ldb-x'), hr = box.querySelector('.ldb-head').getBoundingClientRect();
    const line = el => el ? new Set([...el.children].map(c => Math.round(mid(c)))).size : null;
    return { rows, h1Line:line(h1), h2Line:line(h2), h2Below:!!h1 && !!h2 && h2.getBoundingClientRect().top >= h1.getBoundingClientRect().bottom - 0.5,
      xRight:x ? +(hr.right - x.getBoundingClientRect().right).toFixed(1) : null,
      sws:[...(h2?.querySelectorAll('.ldb-sw') ?? [])].map(s => ({ text:s.textContent.trim(), on:s.getAttribute('aria-checked') })),
      th:[...box.querySelectorAll('.ldb-inv thead th')].slice(0, 3).map(t => +t.getBoundingClientRect().width.toFixed(1)),
      cut:[...box.querySelectorAll('.ldb-inv th, .ldb-inv td')].some(c => c.scrollWidth > c.clientWidth + 0.5),
      blank:+(box.getBoundingClientRect().right - box.querySelector('.ldb-inv').getBoundingClientRect().right).toFixed(1),
      pad:[...box.querySelectorAll('.ldb-inv thead th')].slice(1, 3).map(t => getComputedStyle(t).paddingLeft + '/' + getComputedStyle(t).paddingRight) } });
  /* the price axis of the price pane: how many pixels of each colour (the badges' fill is the line's colour) */
  const axisInk = async cols => { const ax = await p.evaluate(() => { const tr = document.querySelector('#chart table tr'), td = tr?.lastElementChild; if (!td) return null; const q = td.getBoundingClientRect(); return { x:q.left, y:q.top, width:q.width, height:q.height } });
    if (!ax) return null; const png = await p.screenshot({ clip:ax });
    return p.evaluate(async ([data, cols]) => { const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
      const rgb = s => { const t = document.createElement('canvas').getContext('2d'); t.fillStyle = s; t.fillRect(0, 0, 1, 1); return t.getImageData(0, 0, 1, 1).data };
      return cols.map(s => { const r = rgb(s); let n = 0; for (let k = 0; k < d.length; k += 4) if (Math.abs(d[k] - r[0]) + Math.abs(d[k + 1] - r[1]) + Math.abs(d[k + 2] - r[2]) < 40) n++; return n }) }, [png.toString('base64'), cols]) };
  I.inv5 = await fit('FL52'); I.box0 = await invBox(); I.swSel = await swOf('FL52', 'Select on chart'); I.swAuto = await swOf('FL52', 'Auto-pick');
  I.amInk = await ink(p, '.ind-box[data-def="FL52"] .ldb-am');
  await p.screenshot({ path:`${SP}/look11_inv_fl52_box.png`, clip:await p.locator('.ind-box[data-def="FL52"]').boundingBox() });
  /* the user 2026-12-08: the A drawn (an svg circle and letter: always in the middle), 13 px, smaller than the text A of 14 */
  check('Broker Inventory box: the rule\'s 5 (3 + 2), each with a drawn A in its circle (13 x 13, in the row\'s line, centred)', I.inv5.rows === 5
    && I.box0.rows.every(r => r.auto && r.size?.[0] === 13 && r.size?.[1] === 13 && r.round === '50%' && r.txt === 'A' && Math.abs(r.dy) <= 0.5)
    && (!I.amInk || Math.abs(I.amInk.above - I.amInk.below) <= 1), [I.inv5, I.box0.rows, I.amInk]);
  check('Broker Inventory head: two rows; the title, start date and × on the first (× at the right); Auto-pick (on) then Select on chart (off) on the second',
    I.box0.h1Line === 1 && I.box0.h2Line === 1 && I.box0.h2Below && I.box0.xRight !== null && I.box0.xRight <= 10
    && I.box0.sws.map(s => s.text).join() === 'Auto-pick,Select on chart' && I.box0.sws[0].on === 'true' && I.box0.sws[1].on === 'false', I.box0);
  check('Broker Inventory switches: role switch, 30 x 17 track, 13 px knob in its middle', [I.swSel, I.swAuto].every(s => s && s.role === 'switch' && s.track[0] === 30 && s.track[1] === 17
    && s.knob[0] === 13 && s.knob[1] === 13 && Math.abs(s.dy) <= 0.5), [I.swSel, I.swAuto]);
  /* the user 2026-12-08: the columns as the Loaders table (8 px padding each side), no blank space right of the table,
     also in a box the user dragged wider (415 px, the user's screenshot) */
  /* EXEC-REFINE-23DEC D21 (UI_TABLES_LAYOUT T1): one gap between every two of its columns, read from the typical (median) row, at
     the box's own width and after its right edge is dragged 120 px wider and back */
  const wideOf = () => p.evaluate(() => { const b = document.querySelector('.ind-box[data-def="FL52"]'), t = b.querySelector('.ldb-inv'), R = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect() };
    const rows = [...t.querySelectorAll('tr[data-hl]')], med = v => { const x = [...v].sort((a, c) => a - c), m = x.length >> 1; return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2 }, n = 3;
    const w = [...Array(n)].map((_, c) => med(rows.map(q => R(q.cells[c]).width))), e = [...Array(n)].map((_, c) => { const q = R(rows[0].cells[c]); return c ? [q.right - w[c], q.right] : [q.left, q.left + w[c]] }), g = b.querySelector('.rz-r').getBoundingClientRect();
    return { blank:+(b.getBoundingClientRect().right - t.getBoundingClientRect().right).toFixed(1), w:Math.round(b.getBoundingClientRect().width), gaps:e.slice(1).map((q, k) => +(q[0] - e[k][1]).toFixed(1)), cut:[...t.querySelectorAll('th, td')].some(c => c.scrollWidth > c.clientWidth + 0.5), at:[g.left + 2, g.top + g.height / 2] } });
  const dragW = async dx => { const [x, y] = (await wideOf()).at; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx, y, { steps:6 }); await p.mouse.up(); await p.waitForTimeout(300) };
  I.own = await wideOf(); await dragW(120); I.wide = await wideOf(); await dragW(-120);
  check('Broker Inventory table: the gaps between its columns equal, no header or value cut, no blank space right of the table (its own width, and its right edge dragged 120 px wider)',
    I.box0.th.length === 3 && !I.box0.cut && I.box0.blank <= 6 && I.wide.w === I.own.w + 120 && [I.own, I.wide].every(x => x.blank <= 6 && !x.cut && Math.max(...x.gaps) - Math.min(...x.gaps) <= 1.5), { own:I.own, wide:I.wide });
  /* the price axis: every line's value badge in its colour; a highlight keeps only the highlighted ones */
  const cols = I.box0.rows.map(r => r.col);
  await p.mouse.move(5, 5); await p.waitForTimeout(300); I.axis0 = await axisInk(cols);
  const [c0, c1] = I.box0.rows.map(r => r.code);
  await p.click(`.ind-box[data-def="FL52"] tr[data-hl="${c0}"] td:nth-child(2)`); await p.waitForTimeout(300); I.hl1 = await invBox();
  await p.mouse.move(5, 5); await p.waitForTimeout(200); I.axis1 = await axisInk(cols);
  await p.click(`.ind-box[data-def="FL52"] tr[data-hl="${c1}"] td:nth-child(2)`, { modifiers:['Control'] }); await p.waitForTimeout(300); I.hl2 = await invBox();
  await p.mouse.move(5, 5); await p.waitForTimeout(200);
  await p.screenshot({ path:`${SP}/look11_inv_fl52_highlight.png`, clip:await p.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return { x:r.left, y:r.top, width:r.width, height:Math.min(r.height, 760) } }) });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); I.hlEsc = await invBox();
  await p.click(`.ind-box[data-def="FL52"] tr[data-hl="${c0}"] td:nth-child(2)`); await p.waitForTimeout(200);
  await p.click(`.ind-box[data-def="FL52"] tr[data-hl="${c0}"] td:nth-child(2)`); await p.waitForTimeout(300); I.hlAgain = await invBox();
  const hlOf = B => B.rows.filter(r => r.hl).map(r => r.code).join(), dimN = B => B.rows.filter(r => r.dim).length;
  check('a click on a row highlights its broker alone (the others faded), Ctrl+click adds one, Esc clears, the same click again clears',
    hlOf(I.hl1) === c0 && dimN(I.hl1) === 4 && hlOf(I.hl2) === [c0, c1].join() && dimN(I.hl2) === 3 && !hlOf(I.hlEsc) && !dimN(I.hlEsc) && !hlOf(I.hlAgain) && !dimN(I.hlAgain),
    { hl1:hlOf(I.hl1), hl2:hlOf(I.hl2), esc:hlOf(I.hlEsc), again:hlOf(I.hlAgain) });
  check('the price axis: each line\'s value on a badge of its colour; with one highlighted, only its badge', !!I.axis0 && I.axis0.every(n => n >= 40)
    && !!I.axis1 && I.axis1[0] >= 40 && I.axis1.slice(1).every(n => n < 10), { cols, axis0:I.axis0, axis1:I.axis1 });
  /* Keep, ×, the view moved */
  const kept = I.box0.rows[1].code;
  /* EXEC-FEATURE-ADD-17DEC FA4: the grouped table keeps the kept row where its net puts it, under the pointer: the pointer
     leaves before the faded A is read (its hover shows it whole) */
  await p.click(`.ind-box[data-def="FL52"] tbody tr[data-hl="${kept}"] .ldb-am`); await p.mouse.move(5, 5); await p.waitForTimeout(300); I.box1 = await invBox();
  check('Keep: a click on the A keeps the broker (its A faded, UD170; the others keep theirs)', I.box1.rows.length === 5 && I.box1.rows.find(r => r.code === kept)?.auto === false
    && I.box1.rows.find(r => r.code === kept)?.kept === true && I.box1.rows.find(r => r.code === kept)?.keptOp < 0.5 && I.box1.rows.filter(r => r.auto).length === 4, I.box1.rows);
  // UD170 (the user 2026-12-09): the faded A clicked again gives the broker back to Auto-pick; a third click keeps it again
  await p.click('.ind-box[data-def="FL52"] tbody tr .ldb-am.is-kept'); await p.waitForTimeout(300); I.box1back = await invBox();
  check('UD170: the faded A clicked again gives the broker back to Auto-pick (its A bright again)', I.box1back.rows.find(r => r.code === kept)?.auto === true
    && !I.box1back.rows.some(r => r.kept) && I.box1back.rows.length === 5, I.box1back.rows);
  await p.click(`.ind-box[data-def="FL52"] tbody tr .ldb-am[data-keep="${kept}"]`); await p.waitForTimeout(300); I.box1 = await invBox();
  const gone = [];
  for (let k = 0; k < 2; k++) { const c = await p.evaluate(kp => [...document.querySelectorAll('.ind-box[data-def="FL52"] tbody tr[data-hl]')].find(tr => tr.querySelector('.ldb-b').textContent !== kp)?.querySelector('[data-rmb]')?.dataset.rmb, kept);
    gone.push(c); await p.click(`.ind-box[data-def="FL52"] [data-rmb="${c}"]`); await p.waitForTimeout(250) }
  I.inv3 = await fit('FL52');
  await p.screenshot({ path:`${SP}/look11_inv_fl52_user3.png`, clip:await p.locator('.ind-box[data-def="FL52"]').boundingBox() });
  check('Broker Inventory box: 3 after two removals, shorter, fitted', I.inv3.rows === 3 && I.inv3.h < I.inv5.h && I.inv5.gap <= 2 && I.inv3.gap <= 2, I);
  /* the view moves (zoomed out): the rule's brokers of the new view are added; the ones taken off are not */
  /* EXEC-FEATURE-ADD-17DEC and ERRORS M883: the view is moved through the chart's own range (before, the wheel at the
     chart's middle scrolled the Loaders box and the view never moved, so these steps passed without it; then a wheel at a
     free point moved the view past the newest candle or onto years with no broker rows: the BBRI export holds 112 broker
     sessions, 2026-06-02 to 2026-11-09, at price candles 1297-1410 of 1432, where the rule has no broker to pick). Each
     view keeps the newest candles, so it holds broker sessions whatever the export's length */
  const setView = (lo, hi) => p.evaluate(([lo, hi]) => { const ts = document.querySelector('#chart').__smoothNav?.chart.timeScale(); const r = ts.getVisibleLogicalRange();
    ts.setVisibleLogicalRange({ from:r.to - lo, to:r.to - hi }) }, [lo, hi]);
  const cb = await p.locator('#chart').boundingBox();
  I.viewBefore = await p.evaluate(() => JSON.stringify(document.querySelector('#chart').__smoothNav?.chart.timeScale().getVisibleLogicalRange()));
  await setView(400, 0);                                                    // zoomed out: 400 candles to the newest
  await p.mouse.move(cb.x + cb.width + 40, cb.y + 10); await p.waitForTimeout(1400); I.box2 = await invBox();
  I.viewAfter = await p.evaluate(() => JSON.stringify(document.querySelector('#chart').__smoothNav?.chart.timeScale().getVisibleLogicalRange()));
  check('the view moved (the steps below read a new view)', I.viewBefore !== I.viewAfter, { before:I.viewBefore, after:I.viewAfter });
  check('after the view moves: the kept broker stays, the ones taken off are not added again, at most 10', I.box2.rows.some(r => r.code === kept && !r.auto)
    && !I.box2.rows.some(r => gone.includes(r.code)) && I.box2.rows.length >= 3 && I.box2.rows.length <= 10, { gone, kept, box2:I.box2.rows.map(r => r.code) });
  /* Auto-pick off: the list stays as it is when the view moves; on: the kept broker first and the rule's of the view */
  await p.click('.ind-box[data-def="FL52"] .ldb-sw[data-act="autooff"]'); await p.waitForTimeout(400); I.frozen = await invBox(); I.swOff = await swOf('FL52', 'Auto-pick');
  await setView(150, 0);                                                    // zoomed in again, the newest candles kept
  await p.mouse.move(cb.x + cb.width + 40, cb.y + 10); await p.waitForTimeout(1400); I.frozenMoved = await invBox();
  /* the same brokers (the grouped table orders them by their net, which follows the view: FA4) */
  check('Auto-pick off: the switch shows off and the list does not follow the view', I.swOff?.on === 'false' && I.frozenMoved.rows.map(r => r.code).sort().join() === I.frozen.rows.map(r => r.code).sort().join(),
    { sw:I.swOff, before:I.frozen.rows.map(r => r.code), after:I.frozenMoved.rows.map(r => r.code) });
  await p.click('.ind-box[data-def="FL52"] .ldb-sw[data-act="repick"]'); await p.waitForTimeout(400); I.box3 = await invBox();
  /* EXEC-FEATURE-ADD-17DEC FA4: the box's table is grouped Net accum / Net dist, each from its largest net, so the kept broker
     is where its net puts it (the list's own order stays: the lines and the right panel) */
  check('Auto-pick on again: the kept broker (no A) and the rule\'s 5 of the view, marked A', I.box3.rows.some(r => r.code === kept && !r.auto)
    && I.box3.rows.length >= 5 && I.box3.rows.length <= 6 && I.box3.rows.filter(r => r.code !== kept).every(r => r.auto) && I.box3.sws[0].on === 'true', I.box3.rows);
  /* the legend's box button */
  const leg = def => p.evaluate(d => { const r = document.querySelector(`.ind-row[data-def="${d}"]`); if (!r) return null; const acts = [...r.querySelectorAll(':scope > [data-act]')].map(x => x.dataset.act);
    const bx = r.querySelector(':scope > [data-act="box"]'), del = r.querySelector(':scope > [data-act="del"]'), mid = e => { const q = e.getBoundingClientRect(); return q.top + q.height / 2 };
    return { acts, pressed:bx?.getAttribute('aria-pressed') ?? null, label:bx?.getAttribute('aria-label') ?? null, dy:bx ? +(mid(bx) - mid(del)).toFixed(2) : null,
      shown:!document.querySelector(`.ind-box[data-def="${d}"]`)?.hidden } }, def);
  const row51 = await p.locator('.ind-row[data-def="FL51"]').boundingBox(); await p.mouse.move(row51.x + 20, row51.y + row51.height / 2); await p.waitForTimeout(300);
  I.leg = { FL51:await leg('FL51'), FL52:await leg('FL52'), FL03:await leg('FL03') };
  I.legText = await p.evaluate(() => document.querySelector('.ind-row[data-def="FL52"] > b')?.textContent.replace(/\s+/g, ' ').trim() ?? null);
  await p.screenshot({ path:`${SP}/look11_inv_legend.png`, clip:{ x:row51.x - 4, y:row51.y - 30, width:Math.min(900, row51.width + 220), height:row51.height + 60 } });
  for (const d of ['FL51', 'FL52']) { const L = I.leg[d], k = L.acts.indexOf('box');
    /* EXEC-FEATURE-ADD-17DEC FA1: the pick button sits between the box button and Remove */
    check(`${d} legend: a box button, then the pick button, then Add broker (UD651), before Remove (after Settings and Save as preset), on the row's line, pressed while shown`, k > 0 && L.acts[k + 1] === 'pick' && L.acts[k + 2] === 'addb' && L.acts[k + 3] === 'del' && k > L.acts.indexOf('cfg')
      && L.pressed === 'true' && L.label === 'Hide the box' && Math.abs(L.dy) <= 0.5 && L.shown, L) }
  /* the user 2026-12-07 (SS: "hilangkan yang saya kotakin, tidak perlu ada value indicatornya"): FL52's legend is its title
     alone, no broker and no value (the box lists them) */
  check('FL52 legend: its title alone, no broker codes or values', !!I.legText && !/\d/.test(I.legText.replace(/FL52/, '')) && !I.box0.rows.some(r => I.legText.includes(r.code)), I.legText);
  check('a legend row without a box has no box button', !!I.leg.FL03 && !I.leg.FL03.acts.includes('box'), I.leg.FL03);
  await p.click('.ind-row[data-def="FL51"] > [data-act="box"]'); await p.waitForTimeout(300); I.hid = await leg('FL51');
  await p.click('.ind-row[data-def="FL51"] > [data-act="box"]'); await p.waitForTimeout(300); I.shownAgain = await leg('FL51');
  check('the legend box button hides and shows the box', !I.hid.shown && I.hid.pressed === 'false' && I.hid.label === 'Show the box' && I.shownAgain.shown && I.shownAgain.pressed === 'true', [I.hid, I.shownAgain]);
  /* the right panel's Broker inventory: the rule's 5 with their circled A, the Auto-pick switch after the chips */
  const inv = p.locator('.st[data-sec="inv"]'); await inv.scrollIntoViewIfNeeded(); await p.waitForTimeout(200);
  const panel = () => p.evaluate(() => { const chips = [...document.querySelectorAll('#invLegend .rp-chip')], a = document.querySelector('#invLegend .rp-autosw'), mid = e => { const q = e.getBoundingClientRect(); return q.top + q.height / 2 };
    const last = chips.at(-1);
    return { n:chips.length, codes:chips.map(c => c.dataset.b), clipped:chips.some(c => { const v = c.querySelector('b'); return v.scrollWidth > v.clientWidth + 0.5 }), kept:chips.map(c => !!c.querySelector('.rp-am.is-kept')), marks:chips.map(c => { const m = c.querySelector('.rp-am:not(.is-kept)'); if (!m) return null; const q = m.getBoundingClientRect(), r = c.getBoundingClientRect();
        return [Math.round(q.width), Math.round(q.height), +(mid(m) - mid(c.querySelector('b'))).toFixed(2), q.left >= r.left && q.right <= r.right, m.querySelector('svg circle') ? 'A' : m.textContent, getComputedStyle(m).borderRadius,
          q.left >= [...c.childNodes].filter(n => n.nodeType === 3 && /^[A-Z0-9]{2}$/.test(n.textContent.trim())).map(n => { const g = document.createRange(); g.selectNodeContents(n); return g.getBoundingClientRect().right })[0] - 0.5] }),
      note:!!document.querySelector('.rp-invnote'),
      overlap:chips.some(c => chips.some(d => c !== d && (() => { const m = c.querySelector('.rp-am')?.getBoundingClientRect(), r = d.getBoundingClientRect(); return !!m && m.left < r.right && m.right > r.left && m.top < r.bottom && m.bottom > r.top })())),
      auto:a ? { role:a.getAttribute('role'), on:a.getAttribute('aria-checked'), text:a.textContent.trim(), after:!last || a.getBoundingClientRect().top >= last.getBoundingClientRect().top - 1 } : null } });
  I.panel = await panel(); await p.screenshot({ path:`${SP}/look11_inv_panel.png`, clip:await inv.boundingBox() });
  /* the view moved above (zoomed out and in): the panel holds the rule's brokers of the views it read, 5 and up to its 7 */
  check('right panel Broker inventory: the rule\'s chips (5, up to 7 after the view moved), each with a drawn A (9 x 9, right of the code, in the value\'s line, inside the chip\'s width, over no other chip), no note under the chart, no value cut, the Auto-pick switch (on) after the chips',
    I.panel.n >= 5 && I.panel.n <= 7 && I.panel.marks.every(m => m && m[0] === 9 && m[1] === 9 && Math.abs(m[2]) <= 0.5 && m[3] && m[4] === 'A' && m[5] === '50%' && m[6]) && !I.panel.overlap && !I.panel.clipped && !I.panel.note
    && I.panel.auto?.role === 'switch' && I.panel.auto.on === 'true' && I.panel.auto.text === 'Auto-pick' && I.panel.auto.after, I.panel);
  const pk = I.panel.codes[2];
  await p.click('#invLegend .rp-chip:nth-child(3) .rp-am'); await p.waitForTimeout(300); I.panelKeep = await panel();
  await p.click('#invLegend .rp-chip:nth-child(5) [data-rm]', { force:true }); await p.waitForTimeout(300); I.panelUser = await panel();
  await p.screenshot({ path:`${SP}/look11_inv_panel_user.png`, clip:await inv.boundingBox() });
  check('right panel: Keep fades the A (UD170), × leaves one fewer', I.panelKeep.marks[I.panelKeep.codes.indexOf(pk)] === null && I.panelKeep.kept[I.panelKeep.codes.indexOf(pk)] === true && I.panelKeep.marks.filter(Boolean).length === I.panel.n - 1 && I.panelUser.n === I.panel.n - 1, I);
  /* Auto-pick off: the panel does not follow the view; on again: the kept broker first, the rule's of the view after it */
  await p.click('#invLegend .rp-autosw'); await p.waitForTimeout(300); I.panelOff = await panel();
  const cb2 = await p.locator('#chart').boundingBox();
  await setView(90, 15);                                                    // an earlier stretch that still holds broker sessions
  await p.mouse.move(cb2.x + cb2.width + 40, cb2.y + 10); await p.waitForTimeout(1400); I.panelOffMoved = await panel();
  check('right panel Auto-pick off: the switch off, the list as it was after the view moved', I.panelOff.auto?.on === 'false' && I.panelOffMoved.codes.join() === I.panelUser.codes.join(),
    { off:I.panelOff.auto, before:I.panelUser.codes, after:I.panelOffMoved.codes });
  await p.click('#invLegend .rp-autosw'); await p.waitForTimeout(300); I.panelBack = await panel();
  await p.screenshot({ path:`${SP}/look11_inv_panel_moved.png`, clip:await inv.boundingBox() });
  check('right panel Auto-pick on again: the kept broker first (no A), the rule\'s brokers of the view after it with their A',
    I.panelBack.auto?.on === 'true' && I.panelBack.codes[0] === pk && I.panelBack.marks[0] === null && I.panelBack.n >= 5 && I.panelBack.n <= 7 && I.panelBack.marks.slice(1).every(Boolean), I.panelBack);
  await ctx.close() }
/* EXEC-TERMINAL-INV-UI: FL23 in its pane, the rule's 5 lines ("3 ya": the same rule as the box and the panel), its
   legend's circled A and its row's Auto */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:1000 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('fl23 ' + e.message));
  /* an FL23 saved before this rule: its list is the old rule's frozen pick (no brokers_auto) */
  await p.addInitScript(() => { if (!sessionStorage.getItem('f')) { sessionStorage.setItem('f', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL23', params:{ brokers:['AK', 'BK', 'CC'], brokers_ticker:'BBRI' } }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(3500);
  const I = R.fl23 = {};
  const row = () => p.evaluate(() => { const r = document.querySelector('.ind-row[data-def="FL23"]'); if (!r) return null; const mid = e => { const q = e.getBoundingClientRect(); return q.top + q.height / 2 };
    const labels = [...r.querySelectorAll(':scope > b .ind-ok')].map(x => x.textContent), marks = [...r.querySelectorAll(':scope > b .ind-am:not(.is-kept)')], keptMarks = [...r.querySelectorAll(':scope > b .ind-am.is-kept')].map(x => x.dataset.b);
    return { labels, marks:marks.map(m => [m.dataset.b, Math.round(m.getBoundingClientRect().height), +(mid(m) - mid(m.previousElementSibling)).toFixed(2), m.querySelector('svg circle') ? 'A' : m.textContent]),
      kept:keptMarks, acts:[...r.querySelectorAll(':scope > [data-act]')].map(x => x.dataset.act) } });
  /* the legend reads the candle under the pointer (the last candles have no broker data yet): a candle in the middle */
  const cb = await p.locator('#chart').boundingBox(), at = async () => { await p.mouse.move(cb.x + cb.width * 0.6, cb.y + cb.height * 0.5); await p.waitForTimeout(300) };
  /* C1207-I03: at the default candle, the last one (the prices run past the broker data), the row still names its
     brokers, each with its A (a Keep at the default place), and its note says why there is no value */
  I.late = await row(); I.lateNote = await p.evaluate(() => document.querySelector('.ind-row[data-def="FL23"] > b .flow-nodata-tip')?.textContent || '');
  check('C1207-I03: FL23 at the last candle (no broker data yet) names its 5 brokers with their A (14 px, in the label\'s line) and says "No broker data yet"', !!I.late
    && I.late.labels.length === 5 && I.late.marks.length === 5 && I.late.marks.every(m => m[1] === 13 && Math.abs(m[2]) <= 0.5 && m[3] === 'A') && /No broker data yet/.test(I.lateNote), { row:I.late, note:I.lateNote });
  await at(); I.row = await row();
  const saved = () => p.evaluate(() => (JSON.parse(localStorage.getItem('ml.ind.v1') || '[]').find(o => o.def === 'FL23') || {}).params || {});
  I.converted = await saved();
  check('FL23 saved before the rule opens as the rule\'s list (the token, brokers_auto set)', I.converted.brokers === 'auto_c' && !!I.converted.brokers_auto && !('brokers_ticker' in I.converted), I.converted);
  const pane = await p.evaluate(() => { const r = document.querySelector('.ind-row[data-def="FL23"]').getBoundingClientRect(); return { x:0, y:Math.max(0, r.top - 8), width:1440, height:260 } });
  await p.screenshot({ path:`${SP}/look11_fl23_pane.png`, clip:pane });
  check('FL23: the rule\'s 5 lines (marked A: 14 px, in the label\'s line), an Auto button before Remove', !!I.row && I.row.labels.filter(x => x !== 'Total').length === 5
    && I.row.marks.length === 5 && I.row.marks.every(m => m[1] === 13 && Math.abs(m[2]) <= 0.5) && I.row.acts.indexOf('repick') > 0 && I.row.acts[I.row.acts.indexOf('repick') + 1] === 'del', I.row);
  const kb = I.row?.marks[0]?.[0];
  if (kb) { await p.evaluate(b => document.querySelector(`.ind-row[data-def="FL23"] .ind-am[data-b="${b}"]`).click(), kb); await p.waitForTimeout(400); await at(); I.kept = await row() }
  check('FL23: a click on an A keeps that broker (its A faded, UD170)', !!I.kept && I.kept.labels.includes(kb) && !I.kept.marks.some(m => m[0] === kb) && I.kept.kept.includes(kb) && I.kept.marks.length === 4, I.kept);
  /* once: opened again, the kept broker is still the user's (the list carries brokers_auto now) */
  await p.reload(); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(3500);
  await at(); I.reopened = await row(); I.reopenedParams = await saved();
  check('FL23: converted once: after a reload the kept broker is still saved (no A), the others marked A', !!I.reopened && I.reopened.labels[0] === kb && !I.reopened.marks.some(m => m[0] === kb)
    && Array.isArray(I.reopenedParams.brokers) && I.reopenedParams.brokers.includes(kb), { row:I.reopened, params:I.reopenedParams });
  await ctx.close() }
/* EXEC-FEATURE-ADD-17DEC (the user 2026-12-17; UD408-UD412; AGENTS.md "EDGE Terminal look": a new icon, checkbox row and
   hint enter the check):
   - FA1: FL51's and FL52's legend rows have a pick button after the box button (20 px face, a 24 px target: a point 1.5 px
     outside its face still hits it), its tooltip inside the window; a click starts the pick on the chart; a drag sets
     Loaders to the period, Buyers, Top 5, every investor, cost lines on (UD408, kept after a reload) and Broker Inventory
     to count from the first day;
   - FA2: Loaders with Show Sellers draws a cost line for every seller that bought (its colour's pixels on the price pane);
   - FA3: a click on a Loaders row highlights its line (the others faded), Ctrl+click adds one, Esc clears; both boxes end
     with the hint, inside the box (never wider than it), each phrase whole, its last line not one or two words alone;
   - FA4: Broker Inventory's checkboxes Net accum, Net dist, Split Dom / Foreign in one line under the head, ink boxes
     (accent-color the text colour); the table grouped Net accum / Net dist; Net accum off leaves no row with a net above 0
     and no line of one on the chart;
   - FA5: Split Dom / Foreign gives each broker a Foreign and a Domestic row (·F, ·D), the Domestic key dashed in a lighter
     shade of the Foreign one (lighter, dark text on it at 4.5:1 or more), the badges of both on the price axis, and the hint's
     second line. */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:1300 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('fa17 ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('fa')) { sessionStorage.setItem('fa', '1'); localStorage.setItem('ml.broker.collapsed', '0');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL51', params:{ lines:true } }, { def:'FL52', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 });
  await p.waitForFunction(() => document.querySelector('.ind-box[data-def="FL52"] tr[data-hl]') && document.querySelector('.ind-box[data-def="FL51"] tr[data-hl]'), null, { timeout:60000 }).catch(() => {}); await p.waitForTimeout(1500);
  const A = R.fa17 = {};
  const params = d => p.evaluate(d => window.marketLabIndicators.list().find(i => i.def === d)?.params, d);
  const values = d => p.evaluate(d => { const i = window.marketLabIndicators.list().find(x => x.def === d); return Object.fromEntries(Object.entries(i?.values || {}).filter(([k]) => /^b\d+$/.test(k)).map(([k, a]) => [k, a.filter(v => v !== null && v !== undefined).length])) }, d);
  const rows = d => p.evaluate(d => [...document.querySelectorAll(`.ind-box[data-def="${d}"] tbody tr`)].map(tr => tr.classList.contains('ldb-grp') ? { grp:tr.textContent.trim() }
    : { hl:tr.dataset.hl, code:tr.querySelector('.ldb-b')?.textContent, c:getComputedStyle(tr.querySelector('.ldb-b')).getPropertyValue('--c').trim(), on:tr.classList.contains('ldb-hl'), dim:tr.classList.contains('ldb-dim'),
        dom:tr.querySelector('.ldb-b').classList.contains('is-dom'), net:tr.children[1]?.textContent.trim() }), d);
  /* the price pane's pixels of each colour (a line or a badge drawn in it) */
  const paneInk = async cols => { const r = await p.evaluate(() => { const q = document.querySelector('#chart table tr').getBoundingClientRect(); return { x:q.left, y:q.top, width:q.width, height:q.height } });
    const png = await p.screenshot({ clip:r });
    return p.evaluate(async ([data, cols]) => { const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
      const rgb = s => { const t = document.createElement('canvas').getContext('2d'); t.fillStyle = s; t.fillRect(0, 0, 1, 1); return t.getImageData(0, 0, 1, 1).data };
      return cols.map(s => { const q = rgb(s); let n = 0; for (let k = 0; k < d.length; k += 4) if (Math.abs(d[k] - q[0]) + Math.abs(d[k + 1] - q[1]) + Math.abs(d[k + 2] - q[2]) < 24) n++; return n }) }, [png.toString('base64'), cols]) };
  /* a drag across the price pane under the boxes (the range tool's layer takes it) */
  const dragPick = async (f0, f1) => { const cb = await p.locator('#chart').boundingBox(), y = cb.y + Math.min(cb.height - 40, (await p.evaluate(() => (document.querySelector('#chart').__smoothNav?.chart.panes()[0]?.getHeight?.() ?? 600))) - 30);
    await p.mouse.move(cb.x + cb.width * f0, y); await p.mouse.down(); await p.mouse.move(cb.x + cb.width * f1, y, { steps:6 }); await p.mouse.up(); await p.waitForTimeout(1500) };
  /* FA1: the legend's pick button */
  const leg = await p.locator('.ind-row[data-def="FL51"]').boundingBox(); await p.mouse.move(leg.x + 20, leg.y + leg.height / 2); await p.waitForTimeout(300);
  A.pickBtn = await p.evaluate(() => { const b = document.querySelector('.ind-row[data-def="FL51"] > [data-act="pick"]'), q = b.getBoundingClientRect(), mid = q.top + q.height / 2;
    const hit = x => document.elementFromPoint(x, mid)?.closest('[data-act]')?.dataset.act;
    const label = b.dataset.label, c = document.createElement('canvas').getContext('2d'); c.font = '500 11px Inter'; const tw = c.measureText(label).width + 16, cx = q.left + q.width / 2;
    return { w:Math.round(q.width), h:Math.round(q.height), label, aria:b.getAttribute('aria-label'), hitL:hit(q.left - 1.5), hitR:hit(q.right - 0.5 + 1.5), tipIn:cx - tw / 2 >= 0 && cx + tw / 2 <= innerWidth,
      svg:b.querySelector('svg')?.getAttribute('stroke-width'), size:[b.querySelector('svg')?.getAttribute('width'), b.querySelector('svg')?.getAttribute('height')] } });
  await p.mouse.move(A.pickBtn ? leg.x + 20 : 0, leg.y + leg.height / 2);
  { const pb = await p.locator('.ind-row[data-def="FL51"] > [data-act="pick"]').boundingBox(); await p.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2); await p.waitForTimeout(350);
    await p.screenshot({ path:`${SP}/look11_fa1_pick_tip.png`, clip:{ x:Math.max(0, pb.x - 200), y:Math.max(0, pb.y - 40), width:420, height:70 } }) }
  check('FA1: the pick button, 20 px with a 24 px target, the line icons\' style (16 px, stroke 1.6), its tooltip inside the window', !!A.pickBtn && A.pickBtn.w === 20 && A.pickBtn.h === 20
    && A.pickBtn.hitL === 'pick' && A.pickBtn.hitR === 'pick' && A.pickBtn.tipIn && A.pickBtn.svg === '1.6' && A.pickBtn.size.join() === '16,16' && !!A.pickBtn.label && A.pickBtn.aria === A.pickBtn.label, A.pickBtn);
  await p.click('.ind-row[data-def="FL51"] > [data-act="pick"]'); await p.waitForTimeout(300);
  A.layer = await p.evaluate(() => !!document.querySelector('.rs-layer'));
  await dragPick(0.45, 0.7);
  A.fl51 = await params('FL51'); A.fl51rows = await rows('FL51'); A.fl51vals = await values('FL51');
  A.fl51sw = await p.evaluate(() => document.querySelector('.ind-box[data-def="FL51"] .ldb-sw')?.getAttribute('aria-checked'));
  check('FA1 Loaders: the pick sets the period, Buyers, Top 5, every investor, cost lines on (UD408), the box lists the 5 loaders with their 5 lines, Select on chart on',
    A.layer && /^\d{4}-\d{2}-\d{2}$/.test(A.fl51?.start) && /^\d{4}-\d{2}-\d{2}$/.test(A.fl51?.end) && A.fl51.side === 'load' && String(A.fl51.top) === '5' && A.fl51.lines === true
    && JSON.stringify(A.fl51.investors) === '["Foreign","Domestic"]' && A.fl51rows.filter(r => r.hl).length === 5 && /Top 5 loaders/.test(A.fl51rows[0]?.grp)
    && Object.values(A.fl51vals).filter(n => n > 0).length === 5 && A.fl51sw === 'true', { fl51:A.fl51, rows:A.fl51rows, vals:A.fl51vals, sw:A.fl51sw });
  await p.reload(); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(3000);
  A.fl51kept = await params('FL51');
  check('FA1 Loaders: the settings the pick set are kept (a reload)', A.fl51kept?.side === 'load' && String(A.fl51kept.top) === '5' && A.fl51kept.start === A.fl51.start && A.fl51kept.lines === true, A.fl51kept);
  await p.locator('.ind-row[data-def="FL52"]').hover(); await p.waitForTimeout(200);
  await p.click('.ind-row[data-def="FL52"] > [data-act="pick"]'); await p.waitForTimeout(300); await dragPick(0.5, 0.8);
  A.fl52 = await params('FL52'); A.fl52when = await p.evaluate(() => document.querySelector('.ind-box[data-def="FL52"] .ldb-when')?.textContent);
  check('FA1 Broker Inventory: the pick sets its start date (the box counts from it)', /^\d{4}-\d{2}-\d{2}$/.test(A.fl52?.start) && !!A.fl52when && !/view/.test(A.fl52when), { start:A.fl52?.start, when:A.fl52when });
  /* FA2: Show Sellers draws the sellers' cost lines */
  await p.selectOption('.ind-box[data-def="FL51"] select[data-param="side"]', 'sell'); await p.waitForTimeout(800);
  await p.selectOption('.ind-box[data-def="FL51"] select[data-param="top"]', '3'); await p.waitForTimeout(800);
  A.sell = await rows('FL51'); A.sellVals = await values('FL51'); await p.mouse.move(5, 5); await p.waitForTimeout(300);
  A.sellInk = await paneInk(A.sell.filter(r => r.hl && r.c).map(r => r.c));
  await p.screenshot({ path:`${SP}/look11_fa2_sellers.png`, clip:await p.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return { x:r.left, y:r.top, width:r.width, height:Math.min(r.height, 760) } }) });
  /* its legend is its title alone (the box lists the brokers and their costs, as FL52's): no broker code on the row */
  { const pb2 = await p.locator('#chart').boundingBox(); await p.mouse.move(pb2.x + pb2.width * 0.3, pb2.y + 20); await p.waitForTimeout(250) }
  A.leg51 = await p.evaluate(() => document.querySelector('.ind-row[data-def="FL51"] > b')?.textContent.trim() ?? null);
  check('FA2: Loaders\' legend is its title alone (no broker code or cost: the box lists them, 15 lines would run past the window)', A.leg51 !== null && !A.sell.some(r => r.hl && A.leg51.includes(r.hl)) && !/\d,\d{3}/.test(A.leg51), A.leg51);
  check('FA2: Loaders, Show Sellers: each seller listed with its line colour, its cost line drawn (values and its colour\'s pixels on the price pane)',
    A.sell.filter(r => r.hl).length >= 1 && A.sell.filter(r => r.hl).every(r => !!r.c) && Object.values(A.sellVals).filter(n => n > 0).length >= 1 && A.sellInk.some(n => n >= 30), { rows:A.sell, vals:A.sellVals, ink:A.sellInk });
  /* FA3: highlight in the Loaders box */
  const lr = A.sell.filter(r => r.hl);
  await p.selectOption('.ind-box[data-def="FL51"] select[data-param="side"]', 'both'); await p.waitForTimeout(800);
  const both = (await rows('FL51')).filter(r => r.hl);
  await p.click(`.ind-box[data-def="FL51"] tr[data-hl="${both[0].hl}"] .ldb-b`); await p.waitForTimeout(300); A.hl1 = (await rows('FL51')).filter(r => r.hl);
  await p.click(`.ind-box[data-def="FL51"] tr[data-hl="${both[3].hl}"] td:nth-child(3)`, { modifiers:['Control'] }); await p.waitForTimeout(300); A.hl2 = (await rows('FL51')).filter(r => r.hl);
  await p.mouse.move(5, 5); await p.waitForTimeout(200);
  await p.screenshot({ path:`${SP}/look11_fa3_loaders_hl.png`, clip:await p.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return { x:r.left, y:r.top, width:r.width, height:Math.min(r.height, 760) } }) });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); A.hlEsc = (await rows('FL51')).filter(r => r.hl);
  const on = R => R.filter(r => r.on).map(r => r.hl).join(), dims = R => R.filter(r => r.dim).length;
  check('FA3: a click on a Loaders row highlights its line (the others faded), Ctrl+click adds one, Esc clears', on(A.hl1) === both[0].hl && dims(A.hl1) === both.length - 1
    && on(A.hl2) === [both[0].hl, both[3].hl].join() && dims(A.hl2) === both.length - 2 && !on(A.hlEsc) && !dims(A.hlEsc), { hl1:on(A.hl1), hl2:on(A.hl2), esc:on(A.hlEsc), lr:lr.length });
  /* the hint in both boxes */
  const hint = d => p.evaluate(d => { const box = document.querySelector(`.ind-box[data-def="${d}"]`), h = box?.querySelector('.ldb-hint'); if (!h) return null; const br = box.getBoundingClientRect(), hr = h.getBoundingClientRect();
    const spans = [...h.querySelectorAll('span')].filter(s => s.getClientRects().length), tops = [...new Set(spans.map(s => Math.round(s.getBoundingClientRect().top)))].sort((a, b) => a - b), last = tops.at(-1);
    const lastWords = spans.filter(s => Math.round(s.getBoundingClientRect().top) === last).map(s => s.textContent).join(' ').trim().split(/\s+/).filter(w => w !== '·').length;
    const tbl = box.querySelector('.ldb-t').getBoundingClientRect();
    return { text:spans.map(s => s.textContent).join(' '), inside:hr.left >= br.left - 0.5 && hr.right <= br.right + 0.5, notWider:Math.round(hr.width) <= Math.round(br.width), spansWhole:spans.every(s => s.getClientRects().length === 1),
      cut:h.scrollWidth > h.clientWidth + 0.5, lines:tops.length, lastWords, color:getComputedStyle(h).color, sameWidthAsTable:Math.abs(hr.width - tbl.width) <= 6 } }, d);
  A.hint51 = await hint('FL51'); A.hint52 = await hint('FL52');
  for (const [d, H] of [['FL51', A.hint51], ['FL52', A.hint52]])
    check(`FA3 ${d} box: the hint (UD411) inside the box, no wider than it, each phrase whole, its last line not one or two words alone, text grey --text-2`, !!H
      && H.text.startsWith('Click a broker to highlight its line · Ctrl+click adds · Esc clears') && H.inside && H.notWider && H.spansWhole && !H.cut && (H.lines === 1 || H.lastWords >= 3)
      && H.color === 'rgb(102, 102, 102)', H);
  /* FA4: the checkbox row and the groups */
  const flt = () => p.evaluate(() => { const row = document.querySelector('.ind-box[data-def="FL52"] .ldb-flt'); if (!row) return null; const mid = e => { const q = e.getBoundingClientRect(); return Math.round(q.top + q.height / 2) };
    const ls = [...row.querySelectorAll('label')], box = document.querySelector('.ind-box[data-def="FL52"]').getBoundingClientRect();
    return { texts:ls.map(l => l.textContent.trim()), on:ls.map(l => l.querySelector('input').checked), lines:new Set(ls.map(mid)).size, accent:getComputedStyle(ls[0].querySelector('input')).accentColor,
      inside:ls.every(l => l.getBoundingClientRect().right <= box.right + 0.5), cut:ls.some(l => l.scrollWidth > l.clientWidth + 0.5) } });
  A.flt = await flt(); A.groups0 = await rows('FL52');
  await p.screenshot({ path:`${SP}/look11_fa4_box.png`, clip:await p.locator('.ind-box[data-def="FL52"]').boundingBox() });
  check('FA4: Net accum, Net dist and Split Dom / Foreign in one line under the head, on, on, off, ink boxes, whole, inside the box', !!A.flt && A.flt.texts.join() === 'Net accum,Net dist,Split Dom / Foreign'
    && A.flt.on.join() === 'true,true,false' && A.flt.lines === 1 && A.flt.accent === 'rgb(23, 23, 23)' && A.flt.inside && !A.flt.cut, A.flt);
  const grpOf = R => R.filter(r => r.grp).map(r => r.grp.replace(/ · \d+$/, ''));
  check('FA4: the table grouped Net accum then Net dist (as present), each row\'s net of its group\'s sign', grpOf(A.groups0).every(g => ['Net accum', 'Net dist', 'Flat'].includes(g))
    && grpOf(A.groups0).length >= 1 && (() => { let g = ''; return A.groups0.every(r => { if (r.grp) { g = r.grp; return true } return g.startsWith('Net accum') ? r.net.startsWith('+') : g.startsWith('Net dist') ? r.net.startsWith('−') : true }) })(), A.groups0);
  await p.click('.ind-box[data-def="FL52"] input[data-param="accum"]'); await p.waitForTimeout(800);
  A.distOnly = await rows('FL52'); A.distVals = await values('FL52');
  check('FA4: Net accum off: no row with a net above 0, no Net accum group, as many lines as rows', !A.distOnly.some(r => r.net?.startsWith('+')) && !grpOf(A.distOnly).includes('Net accum')
    && Object.values(A.distVals).filter(n => n > 0).length === A.distOnly.filter(r => r.hl).length, { rows:A.distOnly, vals:A.distVals });
  await p.click('.ind-box[data-def="FL52"] input[data-param="accum"]'); await p.waitForTimeout(800);
  /* FA5: Split Dom / Foreign */
  await p.click('.ind-box[data-def="FL52"] input[data-param="split"]'); await p.waitForTimeout(1000);
  A.split = await rows('FL52'); A.splitFlt = await flt(); A.hintSplit = await hint('FL52'); await p.mouse.move(5, 5); await p.waitForTimeout(300);
  const pairs = {}; for (const r of A.split.filter(r => r.hl)) { const [code, side] = r.hl.split(':'); (pairs[code] ??= {})[side] = r }
  const lum = h => { const v = h.match(/[0-9a-f]{2}/gi).map(x => parseInt(x, 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] };
  const ratio = (a, b2) => { const x = lum(a), y = lum(b2); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) };
  A.shades = Object.entries(pairs).filter(([, v]) => v.F && v.D).map(([code, v]) => ({ code, F:v.F.c, D:v.D.c, lighter:lum(v.D.c) > lum(v.F.c), ink:+ratio(v.D.c, '#171717').toFixed(2), dash:v.D.dom && !v.F.dom, words:[v.F.code, v.D.code] }));
  A.splitInk = await paneInk(A.shades.map(x => x.D));
  /* UD427 A: every Foreign and Domestic line's badge on the price axis, and its code's tag in the pane, has the text of its
     fill's higher contrast (white on a dark colour, the ink on a light one and on every Domestic shade) */
  { const parts = await p.evaluate(() => { const tr = document.querySelector('#chart table tr'), r = e => { const q = e.getBoundingClientRect(); return { x:q.left, y:q.top, width:q.width, height:q.height } };
      return { pane:r(tr.children[1]), axis:r(tr.lastElementChild) } });
    const fills = [...new Set(A.shades.flatMap(x => [x.F, x.D]).map(c => c.toLowerCase()))].filter(c => /^#[0-9a-f]{6}$/.test(c));
    A.tones = { axis:await badgeTones(p, parts.axis, fills), pane:await badgeTones(p, parts.pane, fills) };
    A.tones.ideal = Object.fromEntries(fills.map(c => [c, idealInk(c)])) }
  check('UD427 A: on the price chart each split line\'s axis badge and code tag reads its fill\'s higher-contrast text (white on dark colours, the ink on light ones and on every Domestic shade); a badge and a tag read for each colour',
    A.shades.length >= 1 && A.tones.axis.every(t => toneOk(t.hex, t)) && A.tones.pane.filter(t => t.badges.length).every(t => toneOk(t.hex, t))
      && A.tones.pane.some(t => t.badges.length) && A.shades.every(x => A.tones.ideal[x.D.toLowerCase()] === '#171717'), A.tones);
  await p.screenshot({ path:`${SP}/look11_fa5_split.png`, clip:await p.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return { x:r.left, y:r.top, width:r.width, height:Math.min(r.height, 760) } }) });
  await p.screenshot({ path:`${SP}/look11_fa5_split_box.png`, clip:await p.locator('.ind-box[data-def="FL52"]').boundingBox() });
  check('FA5: Split Dom / Foreign: each broker a Foreign and a Domestic row (·F, ·D), the Domestic key dashed in a lighter shade (dark text 4.5:1 or more), drawn on the price pane',
    A.shades.length >= 1 && A.shades.every(x => x.lighter && x.ink >= 4.5 && x.F !== x.D && x.dash && x.words[0].endsWith('·F') && x.words[1].endsWith('·D')) && A.splitInk.every(n => n >= 30) && A.splitFlt.lines === 1,
    { shades:A.shades, ink:A.splitInk, flt:A.splitFlt });
  check('FA5: the hint\'s second line says what the solid and the dashed lines are, inside the box', !!A.hintSplit && /Solid line = Foreign clients · dashed = Domestic clients$/.test(A.hintSplit.text) && A.hintSplit.inside && A.hintSplit.notWider && !A.hintSplit.cut, A.hintSplit);
  await ctx.close() }
/* Check C1207 (2026-12-07; AGENTS.md "EDGE Terminal look": a box, a control row, the toolbar):
   - J01: FL51's and FL52's boxes on their default places on a phone (390 px), at 768 and at 1280 x 800 with the right panel
     open, and at 1440: apart, inside the chart, every control of each box on top where it shows (its middle hits the box);
   - J04: a box shorter than its rows (the Loaders box, Top 10) ends under a whole row (no row crosses the table's bottom
     edge), and its table scrolls and stays scrolled (placeBox ran on every scroll event and set it back to the top);
   - J02: the toolbar at 1280 and 1440 with the right panel open, on D and on 1H (more timeframes, the Session lines
     pill): no control past the bar's edge, the search box at least 40 px with its icon seen, the Session lines pill named
     by its words or, on a full bar, its mark;
   - J03: the Indicators and Events buttons as wide open as closed on that full bar, the controls after them unmoved. */
for (const [nm, opt] of [['phone', devices['iPhone 13']], ['t768', { viewport:{ width:768, height:1000 } }], ['s1280', { viewport:{ width:1280, height:800 } }], ['d1440', { viewport:{ width:1440, height:900 } }]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('c1207 ' + nm + ' ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('j')) { sessionStorage.setItem('j', '1'); localStorage.setItem('ml.broker.collapsed', '0');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL51', params:{ lines:true, top:'10' } }, { def:'FL52', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(3500);
  const J = (R.c1207 ||= {})[nm] = {};
  J.boxes = await p.evaluate(() => {
    const st = document.querySelector('.chart-legend').parentElement.getBoundingClientRect();
    const one = d => { const b = document.querySelector(`.ind-box[data-def="${d}"]`); if (!b || b.hidden) return null; const r = b.getBoundingClientRect(), sc = b.querySelector('.ldb-scroll'), sr = sc?.getBoundingClientRect();
      const ctl = [...b.querySelectorAll('button, select, input, label.ldb-dd')].filter(e => { const q = e.getBoundingClientRect(); if (!q.width || !q.height) return false; const cy = q.top + q.height / 2;
        return cy > r.top && cy < r.bottom && (!sc || !sc.contains(e) || (cy > sr.top && cy < sr.bottom)) });
      const name = e => e.dataset.param || e.dataset.act || e.dataset.rmb || e.dataset.keep || e.dataset.broker || e.className || e.tagName;
      const blocked = ctl.filter(e => { const q = e.getBoundingClientRect(), t = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !t || !b.contains(t) }).map(name);
      /* UD452 d (the user 2026-12-18, "Fix all a-d mockup"): the Broker Inventory box is drawn at its full length as the FA5
         mockup, so its foot may pass the chart's down to the browser window's (8 px in); the Loaders box stays in the chart */
      const foot = d === 'FL52' ? innerHeight - 8 : st.bottom;
      return { r:[r.left, r.top, r.right, r.bottom].map(Math.round), n:ctl.length, blocked, inside:r.left >= st.left - 0.5 && r.right <= st.right + 0.5 && r.top >= st.top - 0.5 && r.bottom <= foot + 0.5 } };
    return { FL51:one('FL51'), FL52:one('FL52') } });
  { const a = J.boxes.FL51, c = J.boxes.FL52, apart = !!a && !!c && (a.r[2] <= c.r[0] || c.r[2] <= a.r[0] || a.r[3] <= c.r[1] || c.r[3] <= a.r[1]);
    check(`C1207-J01 (${nm}): the Loaders and Broker Inventory boxes apart, inside the chart (the Broker Inventory box's foot down to the window's, UD452 d), every control on top where it shows`, apart && a.inside && c.inside && !a.blocked.length && !c.blocked.length && a.n > 0 && c.n > 0, J.boxes) }
  if (nm !== 'd1440') await p.screenshot({ path:`${SP}/look11_c1207_boxes_${nm}.png` });
  J.cut = await p.evaluate(() => { const sc = document.querySelector('.ind-box[data-def="FL51"] .ldb-scroll'), sr = sc.getBoundingClientRect();
    return { scrolls:sc.scrollHeight > sc.clientHeight + 1, crossing:[...sc.querySelectorAll('tr, .ldb-foot')].filter(e => { const q = e.getBoundingClientRect(); return q.top < sr.bottom - 0.5 && q.bottom > sr.bottom + 0.5 }).map(e => e.textContent.trim().slice(0, 24)) } });
  if (J.cut.scrolls) {
    if (nm !== 'phone') { const sb = await p.locator('.ind-box[data-def="FL51"] .ldb-scroll').boundingBox(); await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);
      for (let k = 0; k < 3; k++) { await p.mouse.wheel(0, 60); await p.waitForTimeout(120) } await p.waitForTimeout(300);
      J.cut.wheel = await p.$eval('.ind-box[data-def="FL51"] .ldb-scroll', e => e.scrollTop) }
    /* a place the browser can hold: 40 px, or the whole overflow when the box shows all but a few px of its rows (a chart
       44 px narrower, with the live page's rail, showed a later window of the made-up data and held 28 px at most) */
    J.cut.at = await p.$eval('.ind-box[data-def="FL51"] .ldb-scroll', e => Math.min(40, e.scrollHeight - e.clientHeight));
    J.cut.kept = await p.evaluate(async at => { const e = document.querySelector('.ind-box[data-def="FL51"] .ldb-scroll'); e.scrollTop = at; await new Promise(r => setTimeout(r, 300)); return e.scrollTop }, J.cut.at);
  }
  check(`C1207-J04 (${nm}): a Loaders box shorter than its rows ends under a whole row, its table scrolls (wheel) and stays scrolled`,
    !J.cut.scrolls || (!J.cut.crossing.length && Math.abs(J.cut.kept - J.cut.at) <= 1 && J.cut.at > 0 && (nm === 'phone' || J.cut.wheel > 0)), J.cut);
  if (nm === 's1280' || nm === 'd1440') {
    const tb = () => p.evaluate(() => { const bar = document.querySelector('.main-col .tvbar'), br = bar.getBoundingClientRect(), s = document.getElementById('symSearch'), sq = s?.getBoundingClientRect(), sv = s?.querySelector('svg')?.getBoundingClientRect();
      return { over:bar.scrollWidth - bar.clientWidth, past:[...bar.children].filter(c => c.offsetWidth && c.getBoundingClientRect().right > br.right + 0.5).map(c => c.id || c.className),
        search:sq ? +sq.width.toFixed(1) : null, icon:!!sv && sv.width >= 12 && sv.left >= sq.left && sv.right <= sq.right, steps:[...bar.classList].filter(c => c.startsWith('tb-fit')).length,
        /* UD251: the toolbar has no Session lines switch (each chart's is in its legend line) */
        ses:!document.querySelector('#sessionPill, .ses-pill') } });
    J.tbD = await tb();
    /* EXEC-REFINE-23DEC D14 (the user 2026-12-23: "nanti di audit juga sekalian mana2 saja yang seperti ini"; ERRORS M1016, KS-01): with the
       right panel open the word "Layout" and the Broker summary's choices are read whole (they were "La…" and "All invest") */
    J.words = await p.evaluate(() => { const n = document.querySelector('#layoutBtn .lay-name'), c = document.createElement('canvas').getContext('2d');
      const sel = [...document.querySelectorAll('.bs-ctl select')].map(e => { const st = getComputedStyle(e); c.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; return [e.id, +(e.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) - c.measureText(e.selectedOptions[0].text).width).toFixed(1)] });
      return { layout:[n.scrollWidth, n.clientWidth], sel } });
    check(`D14 (${nm}, right panel open): "Layout" and the Broker summary's investor and market choices whole`, J.words.layout[0] <= J.words.layout[1] && J.words.sel.length === 2 && J.words.sel.every(([, free]) => free >= -0.5), J.words);
    const lefts = () => p.evaluate(() => ['indBtn', 'evBtn', 'modeGroup', 'symSearch', 'fullBtn'].map(i => document.getElementById(i)?.getBoundingClientRect()).map(r => r ? +r.left.toFixed(2) : null));
    J.open = {};
    for (const id of ['indBtn', 'evBtn']) {
      const w0 = await p.$eval('#' + id, e => e.getBoundingClientRect().width), l0 = await lefts();
      await p.click('#' + id); await p.mouse.move(2, 2); await p.waitForTimeout(300);
      const w1 = await p.$eval('#' + id, e => e.getBoundingClientRect().width), l1 = await lefts();
      J.open[id] = { w0:+w0.toFixed(2), w1:+w1.toFixed(2), moved:l0.map((v, k) => v === null || l1[k] === null ? 0 : +Math.abs(v - l1[k]).toFixed(2)) };
      await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    }
    check(`C1207-J03 (${nm}, right panel open): Indicators and Events as wide open as closed (0.5 px), nothing after them moved`, Object.values(J.open).every(o => Math.abs(o.w1 - o.w0) <= 0.5 && o.moved.every(d => d <= 0.5)), J.open);
    /* EXEC-REFINE-17DEC RF23 (the user 2026-12-17: "hilangkan tulisan tersebut. Tapi tetap ensure alignment"; UD413 "Hapus di
       keduanya"): no "Daily" badge on an intraday chart, under Broker activity nor in the Flow Timeline's head; the panel's
       title and its date line sit where they sit on D (0.5 px), the title one line inside the head's band, the toolbar's
       band and the head's the same; the Flow Timeline's title as on D */
    const heads = () => p.evaluate(() => { const r = e => e ? [e.getBoundingClientRect().left, e.getBoundingClientRect().top, e.getBoundingClientRect().right, e.getBoundingClientRect().bottom].map(v => +v.toFixed(1)) : null;
      const t = document.querySelector('#brokerPanel .side-title strong'), sub = document.getElementById('rpSub'), sh = document.querySelector('#brokerPanel .side-head'), bar = document.querySelector('.main-col .tvbar');
      const ft = document.querySelector('#flowHead .flow-title'), lh = t ? parseFloat(getComputedStyle(t).lineHeight) || 16 : 16;
      return { daily:document.querySelectorAll('.flow-daily').length + [...document.querySelectorAll('#brokerPanel .side-title, #flowHead .flow-title')].filter(e => /\bDaily\b/.test(e.textContent)).length,
        title:r(t), sub:r(sub), head:r(sh), bar:r(bar), lines:t ? Math.round(t.getBoundingClientRect().height / lh) : null, flowTitle:r(ft) } });
    J.rf23D = await heads();
    await p.click('[data-timeframe="1h"]'); await p.waitForTimeout(3000); J.tbH = await tb();
    J.rf23H = await heads();
    { const D = J.rf23D, H = J.rf23H, same = (a, b) => !!a && !!b && a.every((v, k) => Math.abs(v - b[k]) <= 0.5);
      check(`RF23 (${nm}, right panel open): no "Daily" badge on 1H; Broker activity's title (one line) and date line where they are on D, inside the head's band, the head on the toolbar's band; the Flow Timeline's title as on D`,
        H.daily === 0 && D.daily === 0 && H.lines === 1 && same(H.title, D.title) && same(H.sub, D.sub) && H.title[1] >= H.head[1] && H.sub[3] <= H.head[3]
          && Math.abs(H.head[1] - H.bar[1]) <= 0.5 && Math.abs(H.head[3] - H.bar[3]) <= 0.5 && same(H.flowTitle, D.flowTitle), { D, H }) }
    await p.screenshot({ path:`${SP}/look11_c1207_toolbar_${nm}_1h.png`, clip:{ x:0, y:0, width:opt.viewport.width, height:56 } });
    check(`C1207-J02 (${nm}, right panel open): on D and 1H no toolbar control past the bar's edge, the search box at least 40 px with its icon, no Session lines switch on the bar (UD251)`,
      [J.tbD, J.tbH].every(t => t.over <= 0 && !t.past.length && t.search >= 40 && t.icon && t.ses === true), { D:J.tbD, H1:J.tbH });
  }
  await ctx.close();
}
/* EXEC-PINE-INDICATORS, checker round 1 (2026-11-23, C-3; AGENTS.md "EDGE Terminal look": a new control row enters the
   check): the colour box of an indicator drawn on the price chart (Bollinger Bands' last line, the box with Opacity,
   Thickness and Line style), on a wide screen, a laptop, a short window and the phone. The box is inside the window
   (S-1/C-1), beside the dialog where the window has room (S-3: never over the next rows' colour buttons), each of its
   rows is one line with its name in the middle of its control, each Thickness and Line style button holds its stroke
   in its middle, and a press on the backdrop closes the box only (S-7). */
for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['l1366', { viewport:{ width:1366, height:768 } }], ['s1280', { viewport:{ width:1280, height:640 } }], ['phone', devices['iPhone 13']]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('cpk ' + nm + ' ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('c')) { sessionStorage.setItem('c', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'bollinger', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 });
  await p.waitForSelector('.ind-row[data-def="bollinger"]', { timeout:15000 });
  await p.evaluate(() => (document.querySelector('.ind-row[data-def="bollinger"] [data-act="cfg"]')).click());
  await p.waitForSelector('.idlg-tabs [data-tab="Style"]', { timeout:5000 }); await p.click('.idlg-tabs [data-tab="Style"]');
  /* the last LINE's colour button, by its name: the fill's button follows it (EXEC-REFINE-23DEC D25, its box has Opacity only) and,
     in the lab build, the Band candles' three (a box of colours alone), so its place from the end differs between the builds */
  await p.click('.idlg .idlg-cbtn[aria-label="Lower colour"]'); await p.waitForSelector('.idlg-cpop .cpk', { timeout:5000 });
  const C = await p.evaluate(() => { const mid = e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2 }, box = document.querySelector('.idlg-cpop'), a = box.getBoundingClientRect(), d = document.querySelector('.idlg').getBoundingClientRect();
    const btnTops = [...document.querySelectorAll('.idlg .idlg-cbtn')].map(x => x.getBoundingClientRect()).filter(r => r.top > a.top - 1);
    return { inside:a.left >= 0 && a.top >= 0 && a.right <= innerWidth && a.bottom <= innerHeight, side:box.dataset.side,
      besideRoom:innerWidth - d.right >= a.width + 16, over:btnTops.some(r => r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top),
      rows:[...box.querySelectorAll('.cpk-row')].map(r => { const l = r.querySelector('.cpk-lab'), c = r.lastElementChild; return { name:l.textContent, lines:Math.round(l.getBoundingClientRect().height / parseFloat(getComputedStyle(l).lineHeight || '16')) || 1, dy:Math.round((mid(l) - mid(c)) * 10) / 10 } }),
      strokes:[...box.querySelectorAll('.cpk-seg button')].map(bt => { const i = bt.querySelector('.cpk-line'); return Math.round((mid(i) - mid(bt)) * 10) / 10 }) } });
  await p.screenshot({ path:`${SP}/look11_cpk_${nm}.png` });
  await p.mouse.click(3, (opt.viewport?.height || 844) - 3); await p.waitForTimeout(200);
  C.after = await p.evaluate(() => ({ box:!!document.querySelector('.idlg-cpop'), dialog:!document.querySelector('.idlg-back')?.hidden }));
  (R.cpk ||= {})[nm] = C;
  // a window too narrow for the box beside the dialog (the phone) has it over the dialog; a press outside it closes it
  check(`colour box (${nm}): inside the window; where the window has room, beside the dialog and over no colour button of the rows below`, C.inside && (!C.besideRoom || (C.side === 'right' && !C.over)), C);
  check(`colour box (${nm}): each row (Opacity, Thickness, Line style) one line, its name within 1 px of its control's middle`, C.rows.length === 3 && C.rows.every(r => r.lines === 1 && Math.abs(r.dy) <= 1), C.rows);
  check(`colour box (${nm}): each Thickness and Line style button holds its stroke within 1 px of its middle`, C.strokes.length === 7 && C.strokes.every(v => Math.abs(v) <= 1), C.strokes);
  check(`colour box (${nm}): a press on the backdrop closes the box and keeps the dialog`, !C.after.box && C.after.dialog, C.after);
  await ctx.close();
}
/* 3e (CONTRACT 8b, the Terminal's lock prompts; main.ts lockedPage, stats.ts, events.ts): with broker and events locked
   and IHSG not held (the stub's LOCK), on a wide screen and on the phone: the Flow Timeline's head holds its title and
   the lock on one line with its ink in the middle of the band, its body is out, the Events button's lock mark sits in
   the middle of the button, the IHSG row of Statistics is one line (wide screen: Statistics is open there), and no
   empty events rail stays under the dates */
LOCK.on = true;
for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['d1280', { viewport:{ width:1280, height:800 } }], ['phone', devices['iPhone 13']]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('locked ' + nm + ' ' + e.message));
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 });
  if (nm !== 'phone') await p.waitForSelector('#relStats .st-lock-row', { timeout:15000 }).catch(() => {}); else await p.waitForTimeout(2500);
  const L = await p.evaluate(() => { const mid = e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2 };
    const head = document.getElementById('flowHead'), lock = document.getElementById('flowLock'), title = head && head.querySelector('.flow-title');
    const ev = document.getElementById('evBtn'), evl = ev && ev.querySelector('.ev-lock'), ihsg = document.querySelector('#relStats .st-lock-row');
    const evShown = !!ev && ev.offsetParent !== null;
    return { lock:!!lock && lock.offsetParent !== null, row:lock && title ? Math.round((mid(lock) - mid(title)) * 10) / 10 : null,
      body:getComputedStyle(document.getElementById('flowBody')).display, evShown, ev:evl && evShown ? Math.round((mid(evl) - mid(ev)) * 10) / 10 : null, evW:evl && evShown ? Math.round(evl.getBoundingClientRect().width) : null,
      // the + button (no terminal.assets) and the narrow toolbar's Broker activity button carry the same mark (3e checker fixes)
      // EXEC-SYNC-15DES SY6: the arrangement button (multi-chart) without terminal.multichart carries it too
      marks:['toggleAddPanel', 'rpDrawerBtn', 'mcGridBtn'].map(id => { const b = document.getElementById(id), m = b && b.querySelector('.ev-lock');
        const shown = !!b && b.offsetParent !== null; return { id, shown, has:!!m, w:m && shown ? Math.round(m.getBoundingClientRect().width) : null,
          dy:m && shown ? Math.round((mid(m) - mid(b)) * 10) / 10 : null } }),
      rail:!!document.querySelector('.chart-wrap.ev-rail'),
      // EXEC-SYNC-15DES SY5: without terminal.drawings every drawing tool (the cursor's button stays) is locked
      draw:(() => { const cur = document.querySelector('.dr-btn[data-tool=""]'), ink = e => getComputedStyle(e).color;
        return { shown:!!cur && cur.offsetParent !== null, cursorLock:cur ? cur.dataset.lock || '' : null,
          tools:[...document.querySelectorAll('.dr-btn[data-tool]:not([data-tool=""])')].map(b => { const r = b.getBoundingClientRect(), q = b.querySelector('svg').getBoundingClientRect();
            return { tool:b.dataset.tool, lock:b.dataset.lock || '', menu:b.classList.contains('has-menu'), dim:ink(b) !== ink(cur),
              dx:Math.round((q.left + q.width / 2 - r.left - r.width / 2) * 10) / 10, dy:Math.round((q.top + q.height / 2 - r.top - r.height / 2) * 10) / 10 } }) } })(),
      ihsg:ihsg ? Math.round((Math.max(...[...ihsg.children].map(mid)) - Math.min(...[...ihsg.children].map(mid))) * 10) / 10 : null } });
  (R.locked ||= {})[nm] = L;
  check(`locked broker (${nm}): the Flow Timeline head holds its title and the lock on one line, its body out`, L.lock && L.row !== null && Math.abs(L.row) <= 1 && L.body === 'none', L);
  check(`locked events (${nm}): no empty events rail; the lock mark seen (at least 8 px wide, the 3e checker TL-4) in the middle of the Events button where it shows`, !L.rail && (!L.evShown || (L.ev !== null && Math.abs(L.ev) <= 1 && L.evW >= 8)), L);
  if (nm !== 'phone') check(`IHSG not held (${nm}): its Statistics row is one line (its parts within 1 px of one middle)`, L.ihsg !== null && L.ihsg <= 1, L);
  for (const m of L.marks) check(`locked ${m.id} (${nm}): the lock mark present, seen (at least 8 px) and in the middle of its button where it shows`,
    (m.has || (m.id === 'mcGridBtn' && !m.shown)) && (!m.shown || (m.w >= 8 && Math.abs(m.dy) <= 1)), m);   // the phone has no arrangement button
  check(`locked drawing tools (${nm}, EXEC-SYNC-15DES SY5): every tool button carries the lock word, is dimmed against the cursor button, holds no menu mark and keeps its icon in the middle (0.5 px); the cursor button is not locked`,
    L.draw.cursorLock === '' && L.draw.tools.length >= 6 && L.draw.tools.every(t => t.lock && t.dim && !t.menu && (!L.draw.shown || (Math.abs(t.dx) <= 0.5 && Math.abs(t.dy) <= 0.5))), L.draw);
  L.head = await ink(p, '#flowHead');
  check(`locked broker (${nm}): the head ink centred`, !!L.head && Math.abs(L.head.above - L.head.below) <= 1, L.head);
  await p.screenshot({ path:`${SP}/look11_locked_${nm}.png` });
  await ctx.close();
}
LOCK.on = false;

/* EXEC-TERMINAL-SESSION-TOGGLE (user 2026-11-24), moved by UD251 (the user 2026-12-14): on 5M, 15M and 1H the Session lines
   switch is in the chart's legend line right after the date, its knob in the middle of its track; none on D, none on the
   toolbar; it stays put while the legend's figures change (two candles of one month under the pointer). The intraday bars
   come from ix_BBRI_15m.json in the data folder (serve.mjs); without that file this block is skipped and says so. The
   timeframe is built in place (no page load). */
for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['phone', devices['iPhone 13']]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('session ' + nm + ' ' + e.message));
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(800);
  const has15 = await p.$('#timeframeGroup button[data-timeframe="15m"]:not([disabled])');
  if (!has15) { console.log(`look_check11: no 15m bars in ${DATA} (ix_BBRI_15m.json): the Session lines block is skipped`); await ctx.close(); continue }
  const onD = await p.evaluate(() => !!document.querySelector('#flowTip .lg-ses, #sessionPill, .ses-pill'));
  check(`session switch (${nm}): none on the daily chart`, !onD, onD);
  const navs = []; p.on('framenavigated', f => { if (f === p.mainFrame()) navs.push(f.url()) });
  await p.click('#timeframeGroup button[data-timeframe="15m"]');
  await p.waitForFunction(() => !!document.querySelector('#flowTip .lg-ses') && !document.querySelector('.ml-switch'), null, { timeout:30000 }); await p.waitForTimeout(500);
  const S = await p.evaluate(() => { const sw = document.querySelector('#flowTip .lg-ses'), t = sw.querySelector('.toggle');
    const a = t.querySelector('.track').getBoundingClientRect(), h = t.querySelector('.thumb').getBoundingClientRect();
    return { shown:!!sw.offsetWidth, afterDate:sw.previousElementSibling === document.querySelector('#flowTip > b'), toolbar:!!document.querySelector('#sessionPill, .ses-pill'),
      knob:+((h.top + h.height / 2) - (a.top + a.height / 2)).toFixed(2), on:t.querySelector('input').checked } });
  const xs = [];
  if (nm === 'd1440') for (const fx of [.4, .55, .7, .85]) { const r = await p.evaluate(fx => { const w = document.querySelector('.chart-wrap').getBoundingClientRect(); return { x:w.left + w.width * fx, y:w.top + w.height * .4 } }, fx);
    await p.mouse.move(r.x, r.y); await p.waitForTimeout(200);
    xs.push(await p.evaluate(() => ({ x:+document.querySelector('#flowTip .lg-ses').getBoundingClientRect().left.toFixed(2), day:document.querySelector('#flowTip > b')?.textContent, change:document.querySelector('#flowTip .lg-chg')?.textContent }))) }
  const same = xs.filter(x => x.day?.slice(3) === xs[0]?.day?.slice(3));
  (R.session ||= {})[nm] = { ...S, xs, reloads:navs.length };
  check(`session switch (${nm}): on 15M in the legend line right after the date, on by default, its knob in the middle of its track; none on the toolbar`, S.shown && S.afterDate && !S.toolbar && S.on && Math.abs(S.knob) <= 0.5, S);
  if (xs.length) check(`session switch (${nm}): it does not move while the legend's figures change (one month: within 0.5 px)`, same.length >= 2 && same.every(x => Math.abs(x.x - same[0].x) <= 0.5), xs);
  check(`timeframe (${nm}): 15M built in place (no page load)`, navs.length === 0, navs);
  await p.screenshot({ path:`${SP}/look11_session_${nm}.png` });
  await ctx.close();
}
/* The user's decisions of 2026-12-07 (mockup of 2026-12-06). (1) The Indicators and Events buttons, while their window is
   open, are underlined as the bottom tabs: a 2 px line of the text colour along the button's bottom (read from the pixels:
   its last two rows dark across the button), no fill, and the button as wide as when closed. (2) Price | Return is option
   A7: a grey track of 30 px holding pills of 26 px, the chosen one raised on the surface colour, both as wide, its text in
   the middle of the pill, the group as wide after a switch. (3) Option B7 in a Flow indicator's settings (FL18 Buy VWAP ·
   Anchored, the user's example): one "Brokers" row, its scope a pill choice with the codes' button under it (Selected), the
   name on the pill's line, the button's right edge on the pill's; its list floats over the dialog, whole inside the window
   (its corners hit the list itself: never cut by the dialog's scrolling body, the user's screenshot showed 2 rows), at least
   8 rows seen, Escape closes the list only and gives the focus back to its button. On a wide screen, a short window and the
   phone. (4) "Font tidak centered atas bawah": every code drawn in a box on the chart (Broker Inventory's end tags, a Pine
   label: LabelPrim) has its ink within 1 px of the box's middle, read from the pixels of each box found by a canvas spy
   (roundRect then fillText); boxes that touch another box are not read. */
/* the ink of a box's text: rows holding a pixel far from the box's colour or, with fg (the text's colour, a canvas label's:
   a see-through label shows a candle under it), near the text's colour */
const inkIn = async (p, clip, fg = null) => {
  const png = await p.screenshot({ clip });
  return p.evaluate(async ([data, h, fg]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, sc = c.height / h, lum = k => 0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2];
    const bg = lum((Math.floor(c.height / 2) * c.width + Math.round(2 * sc)) * 4), x0 = Math.round(4 * sc), x1 = c.width - Math.round(4 * sc), rows = [];
    let rgb = null; if (fg) { const t = document.createElement('canvas').getContext('2d'); t.fillStyle = fg; t.fillRect(0, 0, 1, 1); rgb = t.getImageData(0, 0, 1, 1).data }
    const isInk = k => rgb ? Math.abs(d[k] - rgb[0]) + Math.abs(d[k + 1] - rgb[1]) + Math.abs(d[k + 2] - rgb[2]) < 150 : Math.abs(lum(k) - bg) > 60;
    for (let y = 0; y < c.height; y++) { let n = 0; for (let x = x0; x < x1; x++) if (isInk((y * c.width + x) * 4)) n++; rows.push(n) }
    const yy = rows.map((n, y) => n ? y : -1).filter(y => y >= 0); if (!yy.length) return null;
    /* with fg, a box something else is drawn over (another mark on its edge: the strips beside the text are not all the
       box's colour) is said so and not read */
    let dirty = false; if (fg) { const k0 = (Math.floor(c.height / 2) * c.width + Math.round(2 * sc)) * 4, base = [d[k0], d[k0 + 1], d[k0 + 2]];
      for (let y = Math.round(3 * sc); y < c.height - Math.round(3 * sc); y++) for (const x of [Math.round(1.5 * sc), c.width - 1 - Math.round(1.5 * sc)]) { const k = (y * c.width + x) * 4;
        if (Math.abs(d[k] - base[0]) + Math.abs(d[k + 1] - base[1]) + Math.abs(d[k + 2] - base[2]) > 60) dirty = true } }
    return { above:+(yy[0] / sc).toFixed(1), below:+((c.height - 1 - yy.at(-1)) / sc).toFixed(1), ...(dirty ? { dirty } : {}) } }, [png.toString('base64'), clip.height, fg]) };
for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['s1280', { viewport:{ width:1280, height:640 } }], ['phone', devices['iPhone 13']]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('ud1207 ' + nm + ' ' + e.message));
  await p.addInitScript(() => {
    if (!sessionStorage.getItem('u')) { sessionStorage.setItem('u', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL18', params:{ scope:'selected', brokers:['AK', 'CC', 'HP', 'NI', 'OD'] } }, { def:'FL52', params:{} }, { def:'inside_bar', params:{} }])) }
    const P = CanvasRenderingContext2D.prototype, rr = P.roundRect, ft = P.fillText, last = new WeakMap(); window.__lbl = [];
    P.roundRect = function (x, y, w, h) { last.set(this.canvas, { x, y, w, h, t:this.getTransform() }); return rr.apply(this, arguments) };
    /* every box with a text in it, whatever the text: a code under a longer label ("IB BREAK \u2191") is known as covered */
    P.fillText = function (s) { const q = last.get(this.canvas); if (q) { window.__lbl.push({ canvas:this.canvas, s, fg:String(this.fillStyle), x:q.x * q.t.a + q.t.e, y:q.y * q.t.d + q.t.f, w:q.w * q.t.a, h:q.h * q.t.d }); last.delete(this.canvas) }
      return ft.apply(this, arguments) };
  });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  const U = (R.ud1207 ||= {})[nm] = {};
  const shown = id => p.evaluate(id => !!document.getElementById(id)?.offsetWidth, id);
  // (1) the underline of an open window's button
  for (const id of ['indBtn', 'evBtn']) {
    if (!(await shown(id))) continue;
    const w0 = await p.$eval('#' + id, e => e.getBoundingClientRect().width);
    await p.click('#' + id); await p.mouse.move(2, 2); await p.waitForTimeout(300);
    const s = await p.$eval('#' + id, e => { const r = e.getBoundingClientRect(), a = getComputedStyle(e, '::after'), cs = getComputedStyle(e);
      return { open:e.getAttribute('aria-expanded'), w:r.width, bg:cs.backgroundColor, weight:cs.fontWeight, line:a.height, lineBg:a.backgroundColor, color:cs.color, r:{ x:r.x, y:r.y, width:r.width, height:r.height } } });
    const png = await p.screenshot({ clip:{ x:s.r.x + 2, y:s.r.y + s.r.height - 2, width:s.r.width - 4, height:2 } });
    s.dark = await p.evaluate(async data => { const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let x = 0; x < c.width; x++) { let dark = false; for (let y = 0; y < c.height; y++) { const k = (y * c.width + x) * 4; if (0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2] < 80) dark = true } if (dark) n++ }
      return +(n / c.width).toFixed(2) }, png.toString('base64'));
    /* a window over the button (the Indicators window on a short screen and the phone) hides the line: its pixels are read
       where the button is on top */
    s.seen = await p.$eval('#' + id, e => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.bottom - 1); if (!t) return false;
      if (e.contains(t)) return true;                       // else only a see-through backdrop over it: no opaque box from t up
      for (let n = t; n && n !== document.documentElement && !n.contains(e); n = n.parentElement) { const bg = getComputedStyle(n).backgroundColor, a = bg.match(/rgba\([^)]*,\s*([\d.]+)\)/);
        if (a ? +a[1] >= .5 : bg !== 'transparent') return false }
      return true });
    U[id] = { w0:+w0.toFixed(1), ...s, r:undefined };
    check(`open window's button underlined (${nm}, ${id}): a 2 px line of the text colour, its bottom rows dark, no fill, semibold, as wide as closed`,
      s.open === 'true' && s.line === '2px' && s.lineBg === s.color && (!s.seen || s.dark >= 0.9) && /rgba\(0, 0, 0, 0\)|transparent/.test(s.bg) && +s.weight === 600 && Math.abs(s.w - w0) <= 0.5, U[id]);
    if (nm === 'd1440') await p.screenshot({ path:`${SP}/look11_ud1207_${id}_open.png`, clip:await p.locator('.tvbar').boundingBox() });
    await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  }
  // (2) Price | Return
  if (await shown('modeGroup')) {
    const pill = () => p.$eval('#modeGroup', g => { const t = g.getBoundingClientRect(), bs = [...g.querySelectorAll('button')].map(x => x.getBoundingClientRect()), a = g.querySelector('button.active').getBoundingClientRect();
      return { track:+t.height.toFixed(1), gw:+t.width.toFixed(1), pill:+a.height.toFixed(1), inset:[+(a.top - t.top).toFixed(1), +(t.bottom - a.bottom).toFixed(1)], widths:bs.map(r => +r.width.toFixed(1)),
        bg:getComputedStyle(g).backgroundColor, on:getComputedStyle(g.querySelector('button.active')).backgroundColor } });
    U.mode = await pill(); U.mode.ink = await inkIn(p, await p.locator('#modeGroup button.active').boundingBox());
    await p.click('#modeGroup [data-mode="return"]'); await p.mouse.move(2, 2); await p.waitForTimeout(300);
    U.mode.ret = await pill(); U.mode.ret.ink = await inkIn(p, await p.locator('#modeGroup button.active').boundingBox());
    if (nm === 'd1440') await p.screenshot({ path:`${SP}/look11_ud1207_mode.png`, clip:await p.locator('#modeGroup').boundingBox() });
    await p.click('#modeGroup [data-mode="price"]'); await p.waitForTimeout(300);
    const m = U.mode, ok = v => Math.abs(v.track - 30) <= 0.5 && Math.abs(v.pill - 26) <= 0.5 && Math.abs(v.inset[0] - v.inset[1]) <= 0.5 && Math.abs(v.widths[0] - v.widths[1]) <= 0.5 && v.bg !== v.on && !!v.ink && Math.abs(v.ink.above - v.ink.below) <= 2;
    /* the text's middle within 1 px of the pill's (|above - below| <= 2): on a 2x or 3x screen Inter's ink sits 0.5-0.85 px
       low in every button of the toolbar (the timeframe D: 11 above, 9.5 below at 2x), the pill's as theirs */
    check(`Price | Return (${nm}): a 30 px track, a 26 px pill in its middle, both choices as wide, the text's middle within 1 px of the pill's, the same width after a switch`, ok(m) && ok(m.ret) && Math.abs(m.gw - m.ret.gw) <= 0.5, m);
  }
  // (3) the settings dialog's Brokers row and its floating list
  await p.evaluate(() => document.querySelector('.ind-row[data-def="FL18"] [data-act="cfg"]').click());
  await p.waitForSelector('.idlg-brk', { timeout:5000 });
  /* EXEC-FL-UPDATE F3 (UD267 = A; it replaced B7's codes' button for a list that takes investor types): box A under the
     pill, one row per broker with F / D / Both, the Investor type row not shown while Selected; "+ Add broker" opens the
     list of groups and brokers inside the dialog; Escape closes it only */
  U.row = await p.evaluate(() => { const r = document.querySelector('.idlg-brk'), l = r.querySelector(':scope > span').getBoundingClientRect(), s = r.querySelector('.idlg-seg').getBoundingClientRect(), bx = r.querySelector('.btp')?.getBoundingClientRect();
    const mid = q => q.top + q.height / 2;
    return { name:r.querySelector(':scope > span').textContent, words:[...r.querySelectorAll('.idlg-seg button')].map(b => b.textContent), on:r.querySelector('.idlg-seg button.active')?.textContent,
      dy:+(mid(l) - mid(s)).toFixed(1), under:bx ? +(bx.top - s.bottom).toFixed(1) : null, right:bx ? +(s.right - bx.right).toFixed(1) : null,
      rows:[...r.querySelectorAll('.btp-row')].map(x => x.querySelector('.btp-code').textContent + ' ' + x.querySelector('.btp-seg .active')?.textContent),
      oneLine:[...r.querySelectorAll('.btp-row')].every(x => x.getBoundingClientRect().height <= (matchMedia('(pointer: coarse)').matches ? 46 : 36)),   // A6-03: a finger's 44 px on a touch screen
      investorRow:[...document.querySelectorAll('.idlg .idlg-row')].some(x => /^Investor type/.test(x.textContent || '') && x.offsetParent !== null),
      scopeSelect:!!document.querySelector('.idlg select[data-key="scope"]') } });
  check(`B7 Brokers row (${nm}): one row named Brokers, Top N | Selected with Selected on, the name on the pill's line, box A under it to the pill's right edge, a row per broker with its type, no Investor type row`,
    U.row.name === 'Brokers' && U.row.words.join('|') === 'Top N|Selected' && U.row.on === 'Selected' && Math.abs(U.row.dy) <= 1 && U.row.under > 0 && Math.abs(U.row.right) <= 1
    && U.row.rows.map(x => x.split(' ')[0]).join() === 'AK,CC,HP,NI,OD' && U.row.rows.every(x => / (F|D|F\+D)$/.test(x)) && U.row.oneLine && !U.row.investorRow && !U.row.scopeSelect, U.row);
  await p.locator('.idlg-seg button.active').scrollIntoViewIfNeeded();   // EXEC-TERMINAL-REFINE R7: the "Arti angka ini" box above the fields can push it down a short dialog's body
  U.row.ink = await inkIn(p, await p.locator('.idlg-seg button.active').boundingBox());
  /* UD271 A (the user 2026-12-15, "both A"): the text's middle within 1 px of the pill's (|above - below| <= 2), as the
     Price | Return pill: Inter's ink lands 0.5-0.85 px apart with the pill's place on a 2x or 3x screen (9.7 / 8.3 at 3x
     after box A was added under it, 9 / 9 before; the pill, its size and its font unchanged) */
  check(`B7 pill text centred (${nm})`, !!U.row.ink && Math.abs(U.row.ink.above - U.row.ink.below) <= 2, U.row.ink);
  await p.click('.idlg-brk .btp-add'); await p.waitForTimeout(300);
  /* ERRORS M760 (A5-01, A9-04): the list floats over the page, whole inside the window without scrolling the dialog */
  U.list = await p.evaluate(() => { const pop = document.querySelector('.idlg .btp-pop'); if (!pop) return null; const r = pop.getBoundingClientRect(), lr = pop.querySelector('.btp-l').getBoundingClientRect();
    return { inside:r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, top:Math.round(r.top), bottom:Math.round(r.bottom), groups:[...pop.querySelectorAll('.btp-o.grp b')].map(b => b.textContent),
      rows:[...pop.querySelectorAll('.btp-o')].filter(o => { const q = o.getBoundingClientRect(); return q.top >= lr.top - 1 && q.bottom <= lr.bottom + 1 }).length, focus:document.activeElement?.classList.contains('btp-q') } });
  await p.screenshot({ path:`${SP}/look11_ud1207_brokers_${nm}.png` });
  check(`B7 box A list (${nm}): whole inside the window, the two groups first, at least 8 rows seen, the focus in its search`,
    !!U.list && U.list.inside && U.list.groups.join() === 'Institutional-heavy,Retail-heavy' && U.list.rows >= 8 && U.list.focus, U.list);
  /* EXEC-TERMINAL-REFINE R9 (the user 2026-12-15, option 1): box A's brokers as the broker filter shows them: the dot of the
     class (the data's brokers.json names classes), the code at the filter's weight, the name grey at 11.5 px on one line and
     cut with "…" (never wrapped, never past its column), two columns, each row one line, inside the list */
  U.opt1 = await p.evaluate(() => { const l = document.querySelector('.idlg .btp-pop .btp-l'); if (!l) return null; const L = l.getBoundingClientRect();
    const rs = [...l.querySelectorAll('.btp-o.btp-b')].map(o => { const r = o.getBoundingClientRect(), nm = o.querySelector('.fl-nm'), c = o.querySelector('.btp-c'), d = o.querySelector('.fl-dot');
      return { x:Math.round(r.left), h:Math.round(r.height), inside:r.left >= L.left - 0.5 && r.right <= L.right + 0.5, dot:d ? d.getBoundingClientRect().width : 0,
        code:c ? [getComputedStyle(c).fontWeight, getComputedStyle(c).fontSize] : null, nm:nm ? [getComputedStyle(nm).fontSize, getComputedStyle(nm).whiteSpace, getComputedStyle(nm).textOverflow, nm.getBoundingClientRect().height < 18] : null } });
    return { n:rs.length, cols:[...new Set(rs.map(r => r.x))].length, rows:rs.slice(0, 12) } });
  check(`R9 box A list rows (${nm}): option 1 (class dot, code at 500 and 12 px, grey name 11.5 px on one line cut with "…"), two columns, inside the list`,
    !!U.opt1 && U.opt1.n >= 8 && U.opt1.cols === 2 && U.opt1.rows.every(r => r.inside && r.dot === 7 && r.code?.join() === '500,12px' && (!r.nm || (r.nm[0] === '11.5px' && r.nm[1] === 'nowrap' && r.nm[2] === 'ellipsis' && r.nm[3])) && r.h <= (nm === 'phone' ? 44 : 30)), U.opt1);
  await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  U.esc = await p.evaluate(() => ({ list:!!document.querySelector('.idlg .btp-pop'), dialog:!document.querySelector('.idlg-back').hidden, focus:document.activeElement === document.querySelector('.idlg-brk .btp-add') }));
  check(`B7 box A list (${nm}): Escape closes the list only, the focus back on + Add broker`, !U.esc.list && U.esc.dialog && U.esc.focus, U.esc);
  // Top N takes box A away and shows the Top N and Investor type rows (the scope is the indicator's own input)
  await p.click('.idlg-seg button[data-v="topn"]'); await p.waitForTimeout(250);
  U.topn = await p.evaluate(() => ({ list:!!document.querySelector('.idlg-brk .btp'), top:[...document.querySelectorAll('.idlg-row > span:first-child')].some(s => s.textContent === 'Top N'),
    investorRow:[...document.querySelectorAll('.idlg .idlg-row')].some(x => /^Investor type/.test(x.textContent || '') && x.offsetParent !== null) }));
  check(`B7 Top N (${nm}): no box A, the Top N and Investor type rows shown`, !U.topn.list && U.topn.top && U.topn.investorRow, U.topn);
  await p.click('.idlg [data-act="cancel"]'); await p.waitForTimeout(250);
  // (4) codes drawn in boxes on the chart: the ink in the middle of each box (boxes clear of others), the floating boxes put aside
  if (nm !== 'phone') {
    await p.addStyleTag({ content:'.ind-box{visibility:hidden !important}' });
    await p.evaluate(() => { window.__lbl = [] }); await p.mouse.move(600, 300); await p.mouse.move(640, 320); await p.waitForTimeout(300); await p.mouse.move(4, 4); await p.waitForTimeout(400);
    const boxesOf = only => p.evaluate(only => { const all = window.__lbl.filter(l => only ? l.canvas.id === only : !l.canvas.id).map(l => { const cr = l.canvas.getBoundingClientRect(), k = l.canvas.width / cr.width, x = cr.left + l.x / k, y = cr.top + l.y / k, w = l.w / k, h = l.h / k;
      return { s:l.s, fg:l.fg, x, y, w, h, whole:x >= cr.left && y >= cr.top && x + w <= cr.right && y + h <= cr.bottom } });
      const key = q => [q.s, Math.round(q.x), Math.round(q.y)].join('|'), uniq = [...new Map(all.map(q => [key(q), q])).values()];
      const apart = q => uniq.every(o => o === q || o.x > q.x + q.w + 1 || o.x + o.w < q.x - 1 || o.y > q.y + q.h + 1 || o.y + o.h < q.y - 1);
      /* a box under the page's own elements at its middle or a corner (a legend row, an event's mark) is not read */
      const bare = q => [[.5, .5], [0, 0], [1, 0], [0, 1], [1, 1]].every(([u, v]) => { const t = document.elementFromPoint(q.x + 1 + u * (q.w - 2), q.y + 1 + v * (q.h - 2)); return !!t && t.tagName === 'CANVAS' });
      /* a label cut by the pane's edge is not read either, but it covers what lies under it */
      return uniq.filter(q => q.whole && /^[A-Z0-9]{1,6}$/.test(q.s) && apart(q) && bare(q) && q.x >= 0 && q.y >= 0 && q.x + q.w <= innerWidth && q.y + q.h <= innerHeight) }, only);
    const boxes = await boxesOf('');
    /* EXEC-REFINE-17DEC RF28: the candles filled 30 % of the pane from 2026-12-18 (RF48: 70 % again since 2026-12-19), so more of
       Inside Bar's labels stood close together (a box drawn over is not read): up to 12 are looked at (4 before) */
    const tags = boxes.filter(q => /^[A-Z]{2}$/.test(q.s) && q.s !== 'IB').slice(0, 6), pine = boxes.filter(q => q.s === 'IB').slice(0, 12);
    U.tags = [];
    for (const q of [...tags, ...pine]) U.tags.push({ s:q.s, ...(await inkIn(p, { x:q.x, y:q.y, width:q.w, height:q.h }, q.fg)) });
    const read = U.tags.filter(t => !t.dirty);
    check(`codes in boxes on the chart (${nm}): Broker Inventory's end tags and Inside Bar's labels found and read, each code's ink within 1 px of its box's middle`,
      read.some(t => t.s !== 'IB') && read.some(t => t.s === 'IB') && read.every(t => t.above !== undefined && Math.abs(t.above - t.below) <= 1), U.tags);
    /* the reading held to three boxes made here: a code in the middle is read as such, one 3 px low is caught, one under a
       longer label is not read (until 2026-12-25 the spy kept short codes alone, so an IB wholly under "IB BREAK" was a box
       without ink, and the line failed on a page that draws every label right) */
    await p.evaluate(() => { const c = document.createElement('canvas'), k = devicePixelRatio; c.id = 'lblProbe'; c.width = 200 * k; c.height = 60 * k;
      c.style.cssText = 'position:fixed;left:200px;top:200px;width:200px;height:60px;z-index:99999;background:#fff'; document.body.appendChild(c); window.__lbl = [];
      const g = c.getContext('2d'); g.scale(k, k); g.fillStyle = '#fff'; g.fillRect(0, 0, 200, 60); g.font = '600 11px Inter, sans-serif'; g.textBaseline = 'alphabetic';
      const box = (x, w, text, low = 0, bg = '#ffeb3b') => { const m = g.measureText(text); g.fillStyle = bg; g.beginPath(); g.roundRect(x, 20, w, 18, 3); g.fill(); g.fillStyle = '#000000';
        g.fillText(text, x + (w - m.width) / 2, 29 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 + low) };
      box(5, 24, 'IB'); box(45, 24, 'IB', 3); box(80, 24, 'IB'); box(75, 60, 'IB BREAK \u2191', 0, '#4caf50'); box(160, 24, 'IB'); box(150, 80, 'IB BREAK \u2191', 0, '#4caf50') });
    const probe = []; for (const q of await boxesOf('lblProbe')) probe.push({ x:Math.round(q.x - 200), ...(await inkIn(p, { x:q.x, y:q.y, width:q.w, height:q.h }, q.fg)) });
    await p.evaluate(() => document.getElementById('lblProbe').remove());
    const off = t => Math.abs(t.above - t.below);
    check(`codes in boxes, the reading itself (${nm}): a centred code passes, one 3 px low is caught, one under a longer label is left out, the longer label whole or cut by the edge`,
      probe.length === 2 && probe[0].x === 5 && off(probe[0]) <= 1 && probe[1].x === 45 && off(probe[1]) > 1 && !probe.some(t => t.dirty), probe);
    if (nm === 'd1440' && tags.length) { const t = tags[0]; await p.screenshot({ path:`${SP}/look11_ud1207_tags.png`, clip:{ x:t.x - 80, y:Math.max(0, t.y - 20), width:t.w + 100, height:120 } }) }
  }
  await ctx.close();
}
/* UD186 (the user 2026-12-10, the table of 28 Flow indicators; AGENTS.md "EDGE Terminal look": a new switch and control
   row): a listed indicator's settings show Reference line, its fields for the choice (Average: its sessions; Percentile: its
   percentile and sessions) and the contrast switch with its knob in the middle of its track, each row one line */
for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['phone', devices['iPhone 13']]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('ref ' + nm + ' ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.broker.collapsed', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL01', params:{ ref:'pctl' } }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  await p.evaluate(() => document.querySelector('.ind-row[data-def="FL01"] [data-act="cfg"]').click()); await p.waitForSelector('.idlg', { timeout:5000 }).catch(() => {}); await p.waitForTimeout(300);
  const F = await p.evaluate(() => { const rows = [...document.querySelectorAll('.idlg .idlg-row')], byName = t => rows.find(r => r.firstElementChild?.textContent === t);
    const sw = byName('Contrast colour above the line'), t = sw?.querySelector('.track')?.getBoundingClientRect(), k = sw?.querySelector('.thumb')?.getBoundingClientRect();
    const one = r => !!r && new Set([...r.children].filter(c => c.offsetWidth).map(c => Math.round(c.getBoundingClientRect().top + c.getBoundingClientRect().height / 2))).size === 1;
    return { names:rows.map(r => r.firstElementChild?.textContent).filter(n => /Reference|Percentile|Average|Contrast/.test(n || '')),
      knob:t && k ? +((k.top + k.height / 2) - (t.top + t.height / 2)).toFixed(2) : null, oneLine:['Reference line', 'Percentile', 'Percentile over the last (sessions)', 'Contrast colour above the line'].every(n => one(byName(n))) } });
  R['ref_' + nm] = F;
  check(`FL01 settings (${nm}): Reference line Percentile shows its two fields and the contrast switch (knob in the middle), one line each`,
    F.names.join() === 'Reference line,Percentile,Percentile over the last (sessions),Contrast colour above the line' && F.knob !== null && Math.abs(F.knob) <= 0.5 && F.oneLine, F);
  await ctx.close();
}
/* EXEC-FL-SD-REF (the user 2026-12-15; AGENTS.md "EDGE Terminal look": new rows and lines): FL07 with the Reference line
   Standard deviation (over 20 sessions here, so the stand-in data has many candles with a band) and its contrast on. The
   settings show Reference line, Standard deviations, SD over the last (sessions) and the contrast switch
   named "outside the band" (knob in the middle of its track), each row one line, no text cut, the Average's and the
   Percentile's numbers not shown; choosing Average swaps the fields and names the switch "above the line" again. On the
   chart the legend names "+1 SD (20)" and "−1 SD (20)" in one colour; at every candle read the value is in the contrast
   colour exactly when it is above the upper line or below the lower one ("atas bawah"), grey inside, and candles of all
   three kinds are read. 1440, 1152 and a phone. */
for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['d1152', { viewport:{ width:1152, height:800 } }], ['phone', devices['iPhone 13']]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('sdref ' + nm + ' ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.broker.collapsed', '1');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL07', params:{ ref:'sd', ref_sd:1, ref_sd_len:20, ref_color:true } }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  /* the legend at each candle across the pane: the value's colour against the band's two values */
  const row = await p.locator('.ind-row[data-def="FL07"]').boundingBox(), plot = await p.locator('.ind-row[data-def="FL07"]').evaluate(r => { const c = r.closest('.tv-lightweight-charts, .chart, body'); return c ? c.getBoundingClientRect().width : innerWidth });
  const seen = [], y = row.y + row.height + 40;
  for (let x = 40; x < Math.min(plot, opt.viewport?.width ?? 390) - 90; x += nm === 'phone' ? 4 : 6) {
    await p.mouse.move(x, y);
    const L = await p.evaluate(() => { const b = document.querySelector('.ind-row[data-def="FL07"] > b'); if (!b) return null;
      const sp = [...b.children].filter(e => e.tagName === 'SPAN'), num = t => { const m = /(−|-)?[\d.,]+(?=%)/.exec(t || ''); return m ? Number(m[0].replace('−', '-').replace(/,/g, '')) : null };
      const part = s => ({ label:s.querySelector('i')?.textContent ?? '', v:num(s.textContent?.replace(s.querySelector('i')?.textContent ?? '', '')), color:getComputedStyle(s).color });
      return sp.map(part) });
    if (L && L.length >= 3 && L.every(q => q.v !== null)) seen.push(L);
  }
  const OR = 'rgb(255, 165, 0)', GR = 'rgb(176, 184, 180)';
  const kinds = seen.map(([v, hi, lo]) => ({ v:v.v, hi:hi.v, lo:lo.v, col:v.color, labels:[hi.label, lo.label], one:hi.color === lo.color,
    side:v.v > hi.v + 0.05 ? 'above' : v.v < lo.v - 0.05 ? 'below' : v.v < hi.v - 0.05 && v.v > lo.v + 0.05 ? 'inside' : 'edge' }));
  const wrong = kinds.filter(k => k.side !== 'edge' && (k.side === 'inside' ? k.col !== GR : k.col !== OR));
  const S = { read:kinds.length, above:kinds.filter(k => k.side === 'above').length, below:kinds.filter(k => k.side === 'below').length, inside:kinds.filter(k => k.side === 'inside').length,
    labels:kinds[0]?.labels, oneColour:kinds.every(k => k.one), wrong:wrong.slice(0, 5) };
  check(`EXEC-FL-SD-REF FL07 band (${nm}): the legend names +1 SD (20) and −1 SD (20) in one colour; the value orange above the upper line and below the lower one, grey inside (all three read)`,
    S.read >= 10 && S.above > 0 && S.below > 0 && S.inside > 0 && !wrong.length && S.oneColour && S.labels?.join() === '+1 SD (20),−1 SD (20)', S);
  if (nm === 'd1440') await p.screenshot({ path:`${SP}/look11_sdref_chart.png`, clip:{ x:0, y:Math.max(0, row.y - 10), width:1440, height:200 } });
  /* the settings: the rows of the band, one line each, nothing cut; Average's fields once Average is chosen */
  await p.evaluate(() => document.querySelector('.ind-row[data-def="FL07"] [data-act="cfg"]').click()); await p.waitForSelector('.idlg', { timeout:5000 }).catch(() => {}); await p.waitForTimeout(300);
  const rowsOf = () => p.evaluate(() => { const rows = [...document.querySelectorAll('.idlg .idlg-row')], byName = t => rows.find(r => r.firstElementChild?.textContent === t);
    const sw = rows.find(r => /^Contrast colour/.test(r.firstElementChild?.textContent || '')), t = sw?.querySelector('.track')?.getBoundingClientRect(), k = sw?.querySelector('.thumb')?.getBoundingClientRect();
    const one = r => !!r && new Set([...r.children].filter(c => c.offsetWidth).map(c => Math.round(c.getBoundingClientRect().top + c.getBoundingClientRect().height / 2))).size === 1;
    /* nothing cut: no text past its box, the control inside its row and the dialog, the name on one line (as high as the
       Reference line's name) */
    const lineH = byName('Reference line')?.firstElementChild?.getBoundingClientRect().height ?? 0, D = document.querySelector('.idlg').getBoundingClientRect();
    const whole = r => !!r && [...r.querySelectorAll('span, select, input')].every(c => !c.offsetWidth || c.scrollWidth <= c.clientWidth + 1)
      && [...r.children].every(c => c.getBoundingClientRect().right <= Math.min(r.getBoundingClientRect().right, D.right) + 0.5) && r.firstElementChild.getBoundingClientRect().height <= lineH + 1;
    const names = rows.map(r => r.firstElementChild?.textContent).filter(n => /Reference|Percentile|Average|Standard|^SD |Contrast/.test(n || ''));
    return { names, knob:t && k ? +((k.top + k.height / 2) - (t.top + t.height / 2)).toFixed(2) : null, oneLine:names.every(n => one(byName(n))), whole:names.every(n => whole(byName(n))) } });
  const F = await rowsOf();
  check(`EXEC-FL-SD-REF FL07 settings (${nm}): Reference line Standard deviation shows its two fields and the switch "outside the band" (knob in the middle), one line each, nothing cut`,
    F.names.join() === 'Reference line,Standard deviations,SD over the last (sessions),Contrast colour outside the band' && F.knob !== null && Math.abs(F.knob) <= 0.5 && F.oneLine && F.whole, F);
  await p.selectOption('.idlg select[data-key="ref"]', 'avg'); await p.waitForTimeout(300);
  const A = await rowsOf();
  check(`EXEC-FL-SD-REF FL07 settings (${nm}): Average swaps the band's fields for its own and names the switch "above the line"`,
    A.names.join() === 'Reference line,Average of the last (sessions),Contrast colour above the line' && A.oneLine && A.whole, A);
  if (nm === 'd1440') { await p.selectOption('.idlg select[data-key="ref"]', 'sd'); await p.waitForTimeout(300);
    await p.evaluate(() => { const r = [...document.querySelectorAll('.idlg .idlg-row')].find(x => x.firstElementChild?.textContent === 'Standard deviations'); r?.scrollIntoView({ block:'center' }) });
    await p.waitForTimeout(200); await p.screenshot({ path:`${SP}/look11_sdref_settings.png`, clip:await p.locator('.idlg').boundingBox() }) }
  R['sdref_' + nm] = { S, F, A };
  await p.click('.idlg [data-act="cancel"]').catch(() => {});
  await ctx.close();
}
/* EXEC-TERMINAL-REFINE R7 (UD279 A, UD281 A; AGENTS.md "EDGE Terminal look": a new heading and control): a Flow
   indicator's settings (FL02: Rupiah, needs the transaction counts) show the definition, its frequency note small under it,
   then the "Arti angka ini" row, open when the dialog opens: its text on the definition's column, its ink (title, date,
   chevron) in the middle of its band, the box under it as wide as the definition, nothing cut or outside the dialog, no
   blue; the sentence starts with the value in bold and names Top N's brokers; the row folds the box and opens it again;
   the old "Kelompok bawaan ..." sentence is gone. The indicator list (Add indicator) shows each Flow indicator's line whole:
   one line on a desktop, wrapped, never cut, on a phone. UD297 (the owner 2026-12-16, "297 = ok setuju"): on a phone (the
   Terminal's phone width, 640 px and below) the box starts closed, its row says so (aria-expanded false), and opens on a
   tap. EXEC-REFINE-17DEC RF5 (the user 2026-12-17: "menu penjelasan harus collapse by default"): closed at every width when
   the dialog opens, its row's small summary shown; a click opens it, then the measures above. */
for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['d1152', { viewport:{ width:1152, height:800 } }], ['phone', devices['iPhone 13']]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('mean ' + nm + ' ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.broker.collapsed', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL02', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  await p.evaluate(() => document.querySelector('.ind-row[data-def="FL02"] [data-act="cfg"]').click()); await p.waitForSelector('.idlg .idlg-mean-tog', { timeout:5000 }).catch(() => {}); await p.waitForTimeout(400);
  const shutFirst = true;                                              // RF5: closed at every width until the user opens it
  const S0 = await p.evaluate(() => ({ open:document.querySelector('.idlg-mean-tog')?.getAttribute('aria-expanded'), hidden:document.querySelector('.idlg-mean-box')?.hidden, w:innerWidth,
    summary:(document.querySelector('.idlg-mean-tog small')?.textContent || '').trim(), boxH:document.querySelector('.idlg-mean-box')?.offsetHeight }));
  check(`FL02 settings (${nm}, ${S0.w} px): "Arti angka ini" starts closed (RF5; UD297 on a phone), its row's summary shown`,
    S0.open === 'false' && S0.hidden === true && S0.boxH === 0 && S0.summary.length > 0, S0);
  if (shutFirst) { await p.click('.idlg .idlg-mean-tog'); await p.waitForTimeout(150) }
  const M = await p.evaluate(() => {
    const d = document.querySelector('.idlg'), info = d?.querySelector('.idlg-info'), note = d?.querySelector('.idlg-note'), tog = d?.querySelector('.idlg-mean-tog'), box = d?.querySelector('.idlg-mean-box');
    if (!tog || !box || !info) return null;
    const start = el => { const rg = document.createRange(); rg.selectNodeContents(el); const r = [...rg.getClientRects()][0]; return r ? +r.left.toFixed(1) : null };
    const R = e => e.getBoundingClientRect(), dr = R(d), ir = R(info), br = R(box), sm = tog.querySelector('small'), cs = getComputedStyle(box), ts = getComputedStyle(tog);
    const blue = c => { const m = /rgba?\((\d+), (\d+), (\d+)/.exec(c); return !!m && +m[3] > +m[1] + 40 && +m[3] > +m[2] + 20 };
    return { open:tog.getAttribute('aria-expanded'), shown:!box.hidden && box.offsetHeight > 0, infoStart:start(info), togStart:start(tog.querySelector('span')),
      boxLeft:+br.left.toFixed(1), infoLeft:+ir.left.toFixed(1), boxRight:+br.right.toFixed(1), infoRight:+ir.right.toFixed(1), inside:br.right <= dr.right && br.left >= dr.left,
      cut:sm.scrollWidth > sm.clientWidth + 1 || box.scrollWidth > box.clientWidth + 1, blue:[cs.backgroundColor, cs.borderTopColor, ts.color].some(blue),
      note:note?.textContent || '', bold:box.querySelector('p > b:first-child')?.textContent || '', text:box.textContent, old:/Kelompok bawaan/.test(d.textContent), head:sm.textContent };
  });
  /* the row's text starts at its left edge: read with 6 px of the dialog's white before it (inkIn reads the background there) */
  const tb = M ? await p.locator('.idlg .idlg-mean-tog').boundingBox() : null, band = tb ? await inkIn(p, { x:tb.x - 6, y:tb.y, width:tb.width + 6, height:tb.height }) : null;
  await p.click('.idlg .idlg-mean-tog'); await p.waitForTimeout(150);
  const shut = await p.evaluate(() => ({ open:document.querySelector('.idlg-mean-tog')?.getAttribute('aria-expanded'), hidden:document.querySelector('.idlg-mean-box')?.hidden }));
  await p.click('.idlg .idlg-mean-tog'); await p.waitForTimeout(150);
  const again = await p.evaluate(() => !document.querySelector('.idlg-mean-box')?.hidden);
  R['mean_' + nm] = { ...M, band, shut, again, first:S0 };
  if (nm !== 'd1152') await p.screenshot({ path:`${SP}/look11_mean_${nm}.png`, clip:await p.locator('.idlg').boundingBox() });
  check(`FL02 settings (${nm}): "Arti angka ini" open, on the definition's column, its ink in the middle of its band, the box as wide as the definition, nothing cut, no blue; the value first in bold; folds and opens; no "Kelompok bawaan"`,
    !!M && M.open === 'true' && M.shown && Math.abs(M.togStart - M.infoStart) <= 1 && Math.abs(M.boxLeft - M.infoLeft) <= 1 && Math.abs(M.boxRight - M.infoRight) <= 1 && M.inside && !M.cut && !M.blue
      && /^Rp [\d.]+[KMBT]$/.test(M.bold) && M.text.startsWith(M.bold + ' artinya') && /3 broker dengan net buy terbesar hari itu \(\w+, \w+ dan \w+\)/.test(M.text) && /frekuensi/.test(M.note) && /^BBRI · data broker sampai \d\d \w{3} \d{4}$/.test(M.head)
      && !M.old && !!band && Math.abs(band.above - band.below) <= 1 && shut.open === 'false' && shut.hidden === true && again, R['mean_' + nm]);
  await p.click('.idlg [data-act="cancel"]').catch(() => {}); await p.waitForTimeout(200);
  /* the indicator list: every Flow row's line whole (one line on a desktop) */
  await p.click('#indBtn'); await p.waitForSelector('#indMenu:not([hidden])'); await p.click('#indMenu [data-g="all"]'); await p.waitForTimeout(300);
  const L = await p.evaluate(() => [...document.querySelectorAll('.im-row[data-id^="FL"] .pa')].map(e => { const lh = parseFloat(getComputedStyle(e).lineHeight) || 16;
    return { id:e.closest('.im-row').dataset.id, whole:e.classList.contains('whole'), cut:e.scrollWidth > e.clientWidth + 1, lines:Math.round(e.getBoundingClientRect().height / lh), n:e.textContent.length } }));
  R['list_' + nm] = { rows:L.length, bad:L.filter(x => !x.whole || x.cut || (nm !== 'phone' && x.lines > 1) || x.n > 95) };
  check(`Indicator list (${nm}): every Flow indicator's line whole (at most 95 characters${nm === 'phone' ? '' : ', one line'})`, L.length > 40 && R['list_' + nm].bad.length === 0, R['list_' + nm]);
  await ctx.close();
}
/* UD185 (the user 2026-12-10, "Opsi 2 bangun di branch"; AGENTS.md "EDGE Terminal look": a new switch and control row):
   FL34's settings: each classification list has the Default switch beside its name (role switch, 30 x 17 track, 13 px
   knob in its middle), the row one line, its list button inside the dialog; no reset button any more */
for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['phone', devices['iPhone 13']]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('cls ' + nm + ' ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.broker.collapsed', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL34', params:{ display:'rolling' } }])) } });   // the Rolling display (STD band is the default since UD456 A)
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  await p.evaluate(() => document.querySelector('.ind-row[data-def="FL34"] [data-act="cfg"]').click()); await p.waitForSelector('.idlg .idlg-clssw', { timeout:5000 }).catch(() => {}); await p.waitForTimeout(300);
  const C = await p.evaluate(() => { const dlg = document.querySelector('.idlg').getBoundingClientRect();
    return { reset:[...document.querySelectorAll('.idlg .idlg-btn')].some(b => /default classification/i.test(b.textContent)),
      rows:[...document.querySelectorAll('.idlg .idlg-clsrow')].map(r => { const s = r.querySelector('.idlg-clssw'), t = s.querySelector('.ldb-sw-t').getBoundingClientRect(), k = s.querySelector('.ldb-sw-t i').getBoundingClientRect(), btn = r.querySelector('.fl-btn').getBoundingClientRect();
        return { name:r.querySelector('.idlg-clslab').firstChild.textContent, on:s.getAttribute('aria-checked'), role:s.getAttribute('role'), track:[+t.width.toFixed(1), +t.height.toFixed(1)], knob:+((k.top + k.height / 2) - (t.top + t.height / 2)).toFixed(2),
          oneLine:new Set([...r.children].map(c => Math.round(c.getBoundingClientRect().top + c.getBoundingClientRect().height / 2))).size === 1, inside:btn.right <= dlg.right + 0.5 && btn.left >= dlg.left } }) } });
  R['cls_' + nm] = C;
  check(`FL34 settings (${nm}): a Default switch beside each classification list, its knob in the middle, the row one line, no reset button`,
    !C.reset && C.rows.length === 2 && C.rows.every(r => r.role === 'switch' && r.on === 'true' && r.track[0] === 30 && r.track[1] === 17 && Math.abs(r.knob) <= 0.5 && r.oneLine && r.inside), C);
  /* CHK1210 (check round of 2026-12-10): a typed Flow number reads one way (A2-3, A2-4), the Style tab lists only what is
     drawn (A2-5), Enter in a Flow number field closes the dialog as Ok (A2-2) */
  const fld = p.locator('.idlg .idlg-row').filter({ has:p.locator('span', { hasText:/^Rolling days$/ }) }).locator('input').first();
  const typed = async v => { await fld.fill(v); await fld.dispatchEvent('change'); return p.evaluate(() => { const r = [...document.querySelectorAll('.idlg .idlg-row')].find(x => x.querySelector('span')?.textContent === 'Rolling days');
    return { value:r.querySelector('input').value, note:r.querySelector('.idlg-clamp')?.textContent || '' } }) };
  const N = { word:await typed('abc'), dotted:await typed('1.000.000'), plain:await typed('30') };
  await p.click('.idlg [data-tab="Style"]'); await p.waitForTimeout(150);
  N.style = await p.evaluate(() => [...document.querySelectorAll('.idlg-body .idlg-row.compact .idlg-lab')].map(l => l.textContent.trim()));
  await p.click('.idlg [data-tab="Inputs"]'); await p.waitForTimeout(150);
  await fld.focus(); await p.keyboard.press('ArrowUp'); N.arrow = await fld.inputValue(); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  N.closed = await p.evaluate(() => !document.querySelector('.idlg')?.offsetParent);   // closing hides the dialog
  R['num_' + nm] = N;
  check(`FL34 settings (${nm}): typed numbers ("abc" kept, "1.000.000" read and held to 250, "30"), the arrow key steps, Enter closes; the Style tab has no Band or SD rows while the display is Rolling`,
    N.word.value === '20' && /not a number/.test(N.word.note) && N.dotted.value === '250' && /Set to 250/.test(N.dotted.note) && N.plain.value === '30' && !N.plain.note && N.arrow === '31' && N.closed
      && N.style.length > 0 && !N.style.some(t => /^(Band|\+1 SD|−1 SD)$/.test(t)), N);
  await ctx.close();
}
/* CHK1210-A5-5: FL57 Group Activity Bubbles (lab) settings: the fields shown follow Show when and Group, the Minimum net
   lots reads grouped (100,000), the broker class lists carry their Default switch. Runs on a lab build (TERMINAL_BUILD naming
   one); the public build has no FL57 and says so in R */
for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['phone', devices['iPhone 13']]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('fl57 ' + nm + ' ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.broker.collapsed', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL57', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  if (!await p.evaluate(() => !!document.querySelector('.ind-row[data-def="FL57"]'))) { R['fl57_' + nm] = 'not in this build (public)'; await ctx.close(); continue }
  await p.evaluate(() => document.querySelector('.ind-row[data-def="FL57"] [data-act="cfg"]').click()); await p.waitForSelector('.idlg .idlg-row', { timeout:5000 }).catch(() => {}); await p.waitForTimeout(300);
  const shown = () => p.evaluate(() => [...document.querySelectorAll('.idlg-body .idlg-row')].filter(r => r.offsetParent)
    .map(r => (r.querySelector('.idlg-clslab')?.firstChild?.textContent || r.querySelector('span')?.textContent || '').trim()));
  const pick = (label, v) => p.evaluate(([label, v]) => { const r = [...document.querySelectorAll('.idlg-body .idlg-row')].find(r => r.offsetParent && r.querySelector('span')?.textContent.trim() === label);
    const s = r.querySelector('select'); s.value = v; s.dispatchEvent(new Event('change', { bubbles:true })) }, [label, v]);
  const F = { start:await shown() };
  await pick('Show when', 'min'); await p.waitForTimeout(200);
  F.min = await shown(); F.lots = await p.evaluate(() => [...document.querySelectorAll('.idlg-body .idlg-row')].find(r => r.offsetParent && r.querySelector('span')?.textContent.trim() === 'Minimum net lots')?.querySelector('input')?.value);
  await pick('Group', 'inst'); await p.waitForTimeout(200);
  F.inst = await shown(); F.sw = await p.evaluate(() => [...document.querySelectorAll('.idlg .idlg-clsrow')].filter(r => r.offsetParent).map(r => r.querySelector('.idlg-clssw')?.getAttribute('aria-checked')));
  R['fl57_' + nm] = F;
  check(`FL57 settings (${nm}, lab): Relative's fields first, Minimum net lots 100,000 for Minimum lots, the Institutional list with its Default switch for its Group`,
    F.start.includes('Top X% (largest net)') && F.start.includes('Past candles (N)') && !F.start.includes('Minimum net lots') && !F.start.includes('Institutional brokers')
      && F.min.includes('Minimum net lots') && !F.min.includes('Past candles (N)') && F.lots === '100,000'
      && F.inst.includes('Institutional brokers') && !F.inst.includes('Retail brokers') && F.sw.join() === 'true', F);
  await ctx.close();
}
/* UD188 (EXEC-UD188-PANELS, the user 2026-12-10; CHART_INTERACTIONS.md and UI_TABLES_LAYOUT.md): the right panel's
   Institutional vs Retail, Broker inventory and Foreign × Domestic map, small and in their windows. Measured, not looked at:
   the first state follows the chart (no refresh icon, the broker-date note); an axis stretches both ways and a double-click
   gives it back; a zoom shows the refresh icon (above the map, never over its corner name) and the icon gives the view back;
   the window's two panes share one hover line with no gap and one clicked-day mark; the side lists end where the chart
   ends, show whole rows and equal gaps, before and after a resize; the map window's point and row select each other; the
   window body holds its content (M640). */
// a table's typical row (UI_TABLES_LAYOUT.md T1): per column the median of where its text starts and ends over the rows (the
// mean of the two middle values for an even count), the gaps between those; and the last row in view's cut (T2). A column
// whose header says data-action (a + or ✓ button, EXEC-IR-TIDY) holds no text and is left out; `joint`: tables drawn on one
// column grid (the Institutional vs Retail window's two broker lists) are measured as one table
const UDT = (p, sel, joint = false) => p.evaluate(([sel, joint]) => { const mid = v => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0 }, out = [];
  const tabs = [...document.querySelectorAll(sel)], meas = (t, x) => { const keep = [...t.rows[0].cells].map(c => !c.hasAttribute('data-action')); return [...x.cells].filter((_, c) => keep[c]) };
  const pool = joint ? tabs.flatMap(t => [...t.tBodies[0]?.rows || []].filter(x => x.offsetParent && x.cells.length === t.rows[0].cells.length).map(x => meas(t, x))) : null;
  for (const t of tabs) { const n = t.rows[0].cells.length, r = [...t.tBodies[0]?.rows || []].filter(x => x.offsetParent && x.cells.length === n);
    const box = (pool || r.map(x => meas(t, x))).map(cells => cells.map(x => { const q = document.createRange(); q.selectNodeContents(x); const b = q.getBoundingClientRect(); return [b.left, b.right] }));
    const m = box[0]?.length || 0, L = [...Array(m)].map((_, c) => mid(box.map(x => x[c][0]))), R = [...Array(m)].map((_, c) => mid(box.map(x => x[c][1])));
    const med = L.slice(1).map((x, k) => +(x - R[k]).toFixed(1));
    // the list box's bottom border is not a row's room: rows are read against its inner bottom
    const sc = t.closest('.ir-tscroll, .pw-scroll'), sr = sc.getBoundingClientRect(), ib = sr.bottom - (parseFloat(getComputedStyle(sc).borderBottomWidth) || 0), last = [...t.tBodies[0].rows].map(x => x.getBoundingClientRect()).filter(x => x.top < ib - 1).at(-1);
    out.push({ med, spread:med.length > 1 ? +(Math.max(...med) - Math.min(...med)).toFixed(1) : 0, cut:last ? +(last.bottom - ib).toFixed(1) : 0 }) } return out }, [sel, joint]);
/* C15 smooth (shared/chart-zoom.ts): a zoom, a reset and a double-click glide; read once no chart says it still glides */
const glideDone = p => p.waitForFunction(() => !document.querySelector('[data-glide],[data-fade]'), null, { timeout:4000 }).then(() => p.waitForTimeout(60), () => {});
const yDrag = async (p, host) => { const sb = await p.locator(host + ' > svg').first().boundingBox(), pl = (await p.evaluate(h => document.querySelector(h).dataset.plot, host)).split(',').map(Number);
  // a map on a canvas (EXEC-SMOOTH-SCATTER) gives its y labels in host.__drawn (fully shown ones, top to bottom); a date chart in its svg
  const ticks = () => p.evaluate(h => { const d = document.querySelector(h)?.__drawn; if (d) return d.ticks.y.filter(k => k[2] > 0.98).sort((a, b) => a[3] - b[3]).map(k => k[1]).join(' ');
    return [...document.querySelectorAll(h + ' > svg text[data-ax=yl]')].map(t => t.textContent + '@' + Math.round(+t.getAttribute('y'))).join(' ') }, host);   // each number with its place: a stretch may keep the same numbers (UD817)
  const ax = sb.x + pl[0] - 12, ay = sb.y + (pl[2] + pl[3]) / 2, t0 = await ticks();
  // a canvas map's numbers fade in after a stretch (EXEC-SMOOTH-SCATTER): read once they stand (glideDone waits for data-fade)
  await p.mouse.move(ax, ay); await p.mouse.down(); await p.mouse.move(ax, ay + 60, { steps:8 }); await p.mouse.up(); await glideDone(p); const t1 = await ticks();
  await p.mouse.move(ax, ay); await p.mouse.down(); await p.mouse.move(ax, ay - 140, { steps:8 }); await p.mouse.up(); await glideDone(p); const t2 = await ticks();
  await p.mouse.dblclick(ax, ay); await p.waitForTimeout(150); await glideDone(p); return [t0, t1, t2, await ticks()] };
const zoomIn = async (p, host) => { const sb = await p.locator(host + ' > svg').first().boundingBox(); await p.mouse.move(sb.x + sb.width * .55, sb.y + sb.height * .45);
  for (let k = 0; k < 3; k++) { await p.mouse.wheel(0, -200); await p.waitForTimeout(60) } await p.waitForTimeout(250); await glideDone(p) };
for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['d1152', { viewport:{ width:1152, height:800 } }]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('ud188 ' + nm + ' ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.broker.collapsed', '0') } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 });
  await p.waitForFunction(() => document.querySelector('#irBody .ir-plot svg') && document.querySelector('#invBody .inv-plot svg') && document.querySelector('#fdBody .fdm-zoom svg'), null, { timeout:60000 }).catch(() => {}); await p.waitForTimeout(1500);
  const U = {};
  // the first state: every panel follows the chart
  U.first = await p.evaluate(() => ({ ir:document.querySelector('#irBody .zrs')?.hidden ?? true, inv:document.querySelector('#invBody .zrs')?.hidden ?? true, fd:document.querySelector('#fdBody .zrs')?.hidden ?? true,
    note:document.querySelector('#irBody .ir-note')?.textContent || '', znote:document.querySelector('#invBody .inv-znote')?.textContent || '' }));
  check(`UD188 first state (${nm}): no refresh icon on Institutional vs Retail, Broker inventory or the map; the broker-date note; no zoom note`,
    U.first.ir && U.first.inv && U.first.fd && /^Broker data to /.test(U.first.note) && !U.first.znote, U.first);
  /* CHART_INTERACTIONS.md C8 (the user 2026-12-11: "hover state ke main chart, tidak ada X dan Y axis ... di inventory vs
     institutional. Harusnya seperti broker inventory"): wherever the crosshair is led from (the chart, the Flow chart,
     Institutional vs Retail, Broker inventory), both panels draw the line and the date chip of the same day; the panel under
     the pointer adds the horizontal line and its value chip; nothing stays drawn once the pointer leaves */
  {
    const xs = () => p.evaluate(() => Object.fromEntries([['ir', '#irBody .ir-plot > svg'], ['inv', '#invBody .inv-plot > svg']].map(([k, sel]) => { const s = document.querySelector(sel);
      return [k, s ? { lines:s.querySelectorAll('g.axh line').length, chips:[...s.querySelectorAll('g.axh text.axc')].map(t => t.textContent) } : null] })));
    const X = {};
    for (const [k, sel] of [['main', '#chart'], ['flow', '#flowChart'], ['ir', '#irBody .ir-plot > svg'], ['inv', '#invBody .inv-plot > svg']]) {
      await p.mouse.move(2, 2); await p.evaluate(s => document.querySelector(s).scrollIntoView({ block:'center' }), sel); await p.waitForTimeout(200);
      const bb = await p.locator(sel).first().boundingBox(); await p.mouse.move(bb.x + bb.width * .6, bb.y + bb.height * .4); await p.waitForTimeout(250);
      X[k] = await xs();
    }
    await p.mouse.move(2, 2); await p.waitForTimeout(250); X.away = await xs();
    const day = c => c.chips.find(t => /^\d\d \w{3} \d{4}$/.test(t)), follows = (o, own) => o.ir && o.inv && ['ir', 'inv'].every(q => o[q].lines === (q === own ? 2 : 1) && o[q].chips.length === (q === own ? 2 : 1)) && !!day(o.ir) && day(o.ir) === day(o.inv);
    U.cross = X;
    check(`C8 crosshair across the panels (${nm}): a hover on the chart, the Flow chart, Institutional vs Retail or Broker inventory draws the same day's line and date chip in both panels (the hovered one adds its horizontal line and value chip); none after leaving`,
      follows(X.main) && follows(X.flow) && follows(X.ir, 'ir') && follows(X.inv, 'inv') && X.away.ir.lines === 0 && X.away.inv.lines === 0, X);
    await p.evaluate(() => scrollTo(0, 0));
  }
  for (const [k, host] of [['ir', '#irBody .ir-plot'], ['inv', '#invBody .inv-plot'], ['fd', '#fdBody .fdm-zoom']]) {
    await p.locator(host + ' > svg').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(150);
    const t = await yDrag(p, host);
    U['y_' + k] = t;
    check(`UD188 ${k} Y axis (${nm}): a drag down and up both change the scale, a double-click gives it back`, t[1] !== t[0] && t[2] !== t[1] && t[3] === t[0], t);
    await zoomIn(p, host);
    const z = await p.evaluate(h => { const host = document.querySelector(h), b = host.querySelector(':scope > .zrs'), svg = host.querySelector(':scope > svg'), pl = host.dataset.plot.split(',').map(Number);
      const br = b?.getBoundingClientRect(), sr = svg.getBoundingClientRect(), q = host.__drawn ? (() => { const cv = host.querySelector(':scope > canvas.ssc').getBoundingClientRect(), c = document.createElement('canvas').getContext('2d');
        return host.__drawn.texts.filter(t => t.tag === 'fdm-q').map(t => { c.font = t.font; const w = c.measureText(t.t).width, l = cv.left + (t.a === 'end' ? t.x - w : t.x); return { left:l, right:l + w, top:cv.top + t.y - 8, bottom:cv.top + t.y + 2 } }) })()
        : [...svg.querySelectorAll('.fdm-q')].map(x => x.getBoundingClientRect());
      return { shown:!!b && !b.hidden, icon:!!b?.querySelector('svg'), overName:!!br && q.some(r => r.left < br.right && r.right > br.left && r.top < br.bottom && r.bottom > br.top), abovePlot:br ? +(sr.top + pl[2] - br.bottom).toFixed(1) : null } }, host);
    U['z_' + k] = z;
    check(`UD188 ${k} zoom (${nm}): the refresh icon shows${k === 'fd' ? ', above the map, over no quadrant name' : ''}`, z.shown && z.icon && !z.overName && (k !== 'fd' || z.abovePlot >= 0), z);
    await p.evaluate(h => document.querySelector(h + ' > .zrs').click(), host); await p.waitForTimeout(200); await glideDone(p);
    U['back_' + k] = await p.evaluate(h => document.querySelector(h + ' > .zrs').hidden, host);
    check(`UD188 ${k} refresh (${nm}): the icon gives the chart's view back and hides`, U['back_' + k], U['back_' + k]);
  }
  // the Institutional vs Retail window: two panes, one hover line, a clicked day across both, the side lists fitted
  await p.evaluate(() => document.querySelector('.st[data-sec="ir"] .st-pop').click()); await p.waitForTimeout(700);
  const W = '.fw[data-win="ir"]', fit = async () => p.evaluate(W => { const w = document.querySelector(W), body = w.querySelector('.fw-body'), wr = w.getBoundingClientRect();
    return { cards:!!w.querySelector('.ir-card'), chartB:Math.round(w.querySelector('.ir-wl').getBoundingClientRect().bottom), sideB:Math.round(w.querySelector('.ir-side').getBoundingClientRect().bottom),
      // what can be drawn: the charts and the lists' scrolling boxes (a table runs on inside its list, clipped by it)
      inside:[...body.querySelectorAll('.ir-pane > svg, .ir-tscroll')].every(e => { const r = e.getBoundingClientRect(); return r.bottom <= body.getBoundingClientRect().bottom + body.scrollHeight - body.clientHeight + 1 && r.right <= wr.right + 1 }) } }, W);
  U.irw = { ...(await fit()), t:await UDT(p, W + ' .ir-tscroll table', true) };
  const p2 = await p.locator(W + ' .ir-pane[data-p="2"] > svg').boundingBox();
  await p.mouse.move(p2.x + p2.width * .3, p2.y + 60); await p.waitForTimeout(200);
  U.irw.hover = await p.evaluate(W => { const ls = ['1', '2', '3'].map(k => { const s = document.querySelector(`${W} .ir-pane[data-p="${k}"] > svg`), r = s.getBoundingClientRect(), l = [...s.querySelectorAll('.axh line')].find(x => x.getAttribute('x1') === x.getAttribute('x2')); return l ? [r.top + +l.getAttribute('y1'), r.top + +l.getAttribute('y2'), r.left + +l.getAttribute('x1')] : null });
    return ls.every(Boolean) ? { gap:+Math.max(Math.abs(ls[1][0] - ls[0][1]), Math.abs(ls[2][0] - ls[1][1])).toFixed(1), dx:+Math.max(Math.abs(ls[1][2] - ls[0][2]), Math.abs(ls[2][2] - ls[1][2])).toFixed(1),
      titles:[...document.querySelectorAll(W + ' .ir-pt')].map(t => t.textContent), ro:document.querySelector(W + ' .ir-ro')?.textContent || '', tip:!!document.querySelector('.st-tip:not([hidden])') } : null }, W);
  await p.mouse.click(p2.x + p2.width * .45, p2.y + 60); await p.waitForTimeout(300);
  U.irw.pick = await p.evaluate(W => ({ when:document.querySelector(W + ' .ir-st')?.textContent || '', back:!!document.querySelector(W + ' .ir-back'), marks:['1', '2', '3'].map(k => document.querySelectorAll(`${W} .ir-pane[data-p="${k}"] > svg rect[fill^="rgba(250,204,21"]`).length) }), W);
  check(`UD188 Institutional vs Retail window (${nm}): no score cards; the side lists end at the chart's foot, whole rows, equal gaps; nothing outside the window`,
    !U.irw.cards && Math.abs(U.irw.chartB - U.irw.sideB) <= 1 && U.irw.inside && U.irw.t.length === 2 && U.irw.t.every(t => Math.abs(t.cut) <= 0.6 && t.spread <= 2), U.irw);
  check(`UD188 Institutional vs Retail window (${nm}): one hover line through the three panes, no gap; no hover card, the pane titles and the readout line read the day; a clicked day marked in every pane, its brokers and the way back shown`,
    U.irw.hover && U.irw.hover.gap <= 0.6 && U.irw.hover.dx <= 0.6 && !U.irw.hover.tip && /\d/.test(U.irw.hover.titles[0]) && /^\d\d \w{3} \d{4}\|Click/.test(U.irw.hover.ro)
      && /\d/.test(U.irw.pick.when) && U.irw.pick.back && U.irw.pick.marks.every(n => n === 1), U.irw);
  /* EXEC-IR-TIDY (the user's HTML revision 9, 2026-12-11): a held drag picks a range (CHART_INTERACTIONS.md C14 B), Reset
     clears it with the zoom (C5), the headers sort (UI_TABLES_LAYOUT.md T9, multiple), an axis stretches and comes back (C4),
     Shift + drag moves (C3, the scrollbar follows), every text Inter at 11 or 12 px */
  {
    const P2 = await p.locator(W + ' .ir-pane[data-p="2"] > svg').boundingBox(), E = {};
    await p.mouse.move(P2.x + P2.width * .3, P2.y + 60); await p.mouse.down(); await p.mouse.move(P2.x + P2.width * .55, P2.y + 60, { steps:8 });
    E.live = await p.evaluate(W => ({ ro:document.querySelector(W + ' .ir-ro').textContent, bands:document.querySelectorAll(W + ' .ir-band rect').length }), W);
    await p.mouse.up(); await p.mouse.move(5, 5); await p.waitForTimeout(250);
    E.range = await p.evaluate(W => ({ st:document.querySelector(W + ' .ir-st').textContent, back:document.querySelector(W + ' .ir-back')?.textContent || '', bands:document.querySelectorAll(W + ' .ir-band rect').length,
      rst:!!document.querySelector(W + ' .ir-rst'), day:document.querySelectorAll(W + ' rect[fill^="rgba(250,204,21"]').length }), W);
    await p.locator(W + ' .ir-rst').click(); await p.waitForTimeout(250);
    E.reset = await p.evaluate(W => ({ st:document.querySelector(W + ' .ir-st').textContent, rst:!!document.querySelector(W + ' .ir-rst'), bands:document.querySelectorAll(W + ' .ir-band rect').length }), W);
    check(`EXEC-IR-TIDY window (${nm}): a held drag picks a range (blue band in every pane, the tables titled with its dates and sessions), Reset clears it`,
      / – .* · \d+ sessions/.test(E.live.ro) && E.live.bands === 3 && / · \d+ sessions$/.test(E.range.st) && /^Back to /.test(E.range.back) && E.range.bands === 3 && E.range.rst && E.range.day === 0
      && /^Brokers · /.test(E.reset.st) && !E.reset.rst && E.reset.bands === 0, E);
    const TH = W + ' .ir-grp[data-g="inst"]', hd = () => p.evaluate(TH => ({ m:[...document.querySelectorAll(TH + ' th')].map(t => t.textContent.trim()), x:[...document.querySelectorAll(TH + ' th')].map(t => Math.round(t.getBoundingClientRect().left)),
      net:[...document.querySelectorAll(TH + ' tr[data-b]')].map(r => r.cells[1].textContent), note:document.querySelector('.fw[data-win="ir"] .ir-snote')?.textContent || '' }), TH);
    const n0 = await hd(); await p.locator(TH + ' th[data-s="net"]').click(); await p.waitForTimeout(150); const n1 = await hd();
    await p.locator(TH + ' th[data-s="b"]').click(); await p.waitForTimeout(150); const n2 = await hd();
    await p.locator(W + ' .ir-clr').click(); await p.waitForTimeout(150); const n3 = await hd();
    const val = t => { const m = t.replace('−', '-').match(/([+-]?)Rp ([\d.]+)([KMBT]?)/); return m ? (m[1] === '-' ? -1 : 1) * +m[2] * ({ '':1, K:1e3, M:1e6, B:1e9, T:1e12 })[m[3]] : 0 };
    // UD250: with two keys both columns count by their ranks, so adding Broker moves the rows (the old rule only broke ties)
    E.sort = { n0:n0.m, n1:n1.m, n2:n2.m, note:n2.note, n3:n3.m, desc:n1.net.map(val).every((v, i, a) => !i || a[i - 1] >= v), still:n0.x.join() === n1.x.join() && n1.x.join() === n2.x.join(),
      moved:n1.net.length > 2 && n1.net.join() !== n2.net.join() };
    check(`EXEC-IR-TIDY window (${nm}): the headers sort (T9, multiple: Share ▼ at first, Net ▼ then Broker ▲2 ranked with Net, the rows moved, the note; Clear sort back), the columns do not move`,
      n0.m[2] === 'Share ▼' && n1.m[1] === 'Net ▼' && E.sort.desc && n2.m[1] === 'Net ▼1' && n2.m[0] === 'Broker ▲2' && /^Ranked by Net ↓ \+ Broker ↑/.test(n2.note) && E.sort.moved && n3.m[2] === 'Share ▼' && E.sort.still, E.sort);
    const host = W + ' .ir-pane[data-p="1"]', yt = await yDrag(p, host);
    const thumb = () => p.evaluate(W => parseFloat(document.querySelector(W + ' .zsb-th')?.style.left || 'NaN'), W);
    await zoomIn(p, W + ' .ir-pane[data-p="2"]'); const th0 = await thumb();
    await p.keyboard.down('Shift'); await p.mouse.move(P2.x + P2.width * .5, P2.y + 60); await p.mouse.down(); await p.mouse.move(P2.x + P2.width * .75, P2.y + 60, { steps:6 }); await p.mouse.up(); await p.keyboard.up('Shift');
    const th1 = await thumb(), picked = await p.evaluate(W => document.querySelector(W + ' .ir-st').textContent, W);
    const fonts = await p.evaluate(W => { const out = new Set(); for (const e of document.querySelectorAll(W + ' .fw-body *')) { if (!e.childElementCount && e.textContent.trim()) { const c = getComputedStyle(e); out.add(c.fontFamily.split(',')[0].replace(/"/g, '') + ' ' + c.fontSize) } } return [...out] }, W);
    E.axis = { yt, th0, th1, picked, fonts };
    check(`EXEC-IR-TIDY window (${nm}): the close axis stretches down and up and a double-click gives it back; Shift + drag moves the view (the scrollbar follows) and picks nothing; Inter at 11-12 px`,
      yt[1] !== yt[0] && yt[2] !== yt[1] && yt[3] === yt[0] && Number.isFinite(th0) && th1 < th0 && /^Brokers · /.test(picked) && fonts.every(f => /^Inter (11|12)px$/.test(f)), E.axis);
    await p.locator(W + ' .ir-rst').click().catch(() => {}); await p.waitForTimeout(200);
  }
  await p.screenshot({ path:`${SP}/look11_ud188_ir_${nm}.png`, clip:await p.locator(W).boundingBox() });
  // a resize: the fit again
  const wb = await p.locator(W).boundingBox(), rz = W + ' .fw-grip';
  const handle = await p.locator(rz).first().boundingBox().catch(() => null);
  if (handle) { await p.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2); await p.mouse.down(); await p.mouse.move(handle.x - 120, handle.y - 90, { steps:6 }); await p.mouse.up(); await p.waitForTimeout(500) }
  U.irr = { resized:!!handle && Math.round((await p.locator(W).boundingBox()).width) !== Math.round(wb.width), ...(await fit()), t:await UDT(p, W + ' .ir-tscroll table', true) };
  check(`UD188 Institutional vs Retail window after a resize (${nm}): the side lists end at the chart's foot again, whole rows, equal gaps`,
    U.irr.resized && Math.abs(U.irr.chartB - U.irr.sideB) <= 1 && U.irr.t.every(t => Math.abs(t.cut) <= 0.6 && t.spread <= 2), U.irr);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  // the map window
  await p.evaluate(() => document.querySelector('.st[data-sec="fdmap"] .st-pop').click()); await p.waitForTimeout(700);
  const M = '.fw[data-win="fd"]', mfit = async () => p.evaluate(M => { const w = document.querySelector(M); return { mapB:Math.round(w.querySelector('.pw-fd-map').getBoundingClientRect().bottom), sideB:Math.round(w.querySelector('.pw-fd-side').getBoundingClientRect().bottom), stacked:w.querySelector('.pw-fd').getBoundingClientRect().width < 620 } }, M);
  U.fdw = { ...(await mfit()), t:await UDT(p, M + ' .pw-fdt') };
  check(`UD188 map window (${nm}): the table ends at the map's foot (side by side), whole rows, equal gaps`, (U.fdw.stacked || Math.abs(U.fdw.mapB - U.fdw.sideB) <= 1) && U.fdw.t.every(t => Math.abs(t.cut) <= 0.6 && t.spread <= 2), U.fdw);
  /* ERRORS M1460. The step clicked the middle of the fourth point and failed on a day whose fourth point (30 Nov) had a newer one
     (10 Dec) 4.9 px beside it: the page gave the click to the newer point while the hover at that pixel named the older.
     From 2026-12-25 to the fix the step clicked a point clear of the others by 14 px, so the page's defect passed unseen. The
     page has one rule now, the nearest point, for hover and click (fdMap.ts fdNearest). The points are read where the canvas
     drew them (host.__drawn, each with its session's index), and each claim says which point it needs, so the day's sessions
     do not decide the result:
     - "a point clicked selects its row in view": the fourth drawn point, or the next, that has no other point within 2 px of
       its middle (there a pointer on whole pixels cannot be on one of the two, and no rule could tell them apart);
     - "a click selects the point the hover names" (the defect): both points of the map's closest pair, when it lies within
       the pointer's reach of 12 px: with the pointer on each one's middle the chips name it, the click selects its row, and
       the chips the selection holds are the ones the hover showed. A day whose points all stand further apart leaves that
       rule to tests/data/fd_split.test.ts (made-up points); `pair` says which it was. */
  const dotsOf = () => p.evaluate(M => { const h = document.querySelector(M + ' .pw-fd-map'), cv = h.querySelector(':scope > canvas.ssc').getBoundingClientRect();
    return (h.__drawn?.dots || []).filter(d => /^fdw-pt/.test(d.tag || '') && d.n !== undefined).map(d => ({ i:d.n, x:+(cv.left + d.x).toFixed(1), y:+(cv.top + d.y).toFixed(1) })) }, M);
  const chipsOf = () => p.evaluate(M => [...document.querySelectorAll(M + ' .pw-fd-map .axc')].map(t => t.textContent), M);
  const selOf = () => p.evaluate(M => { const r = document.querySelector(M + ' .pw-fdt tr.sel'), sc = r?.closest('.pw-scroll'); if (!r) return null; const a = r.getBoundingClientRect(), s = sc.getBoundingClientRect(); return { i:r.dataset.i, inView:a.top >= s.top - 1 && a.bottom <= s.bottom + 1 } }, M);
  const D = await dotsOf(), gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), alone = d => D.every(o => o === d || gap(o, d) >= 2);
  const pt = D.slice(3).find(alone) || D.find(alone) || null;
  let pair = null; for (const a of D) for (const b of D) if (+a.i < +b.i && alone(a) && alone(b) && gap(a, b) < 12 && (!pair || gap(a, b) < gap(...pair))) pair = [a, b];
  U.fdw.points = D.length; U.fdw.pair = pair ? { i:pair.map(q => q.i), px:+gap(...pair).toFixed(1) } : null; U.fdw.picks = [];
  for (const q of [...new Set([pt, ...(pair || [])].filter(Boolean))]) {
    await p.mouse.move(q.x - 30, q.y - 30); await p.mouse.move(q.x, q.y, { steps:4 }); await p.waitForTimeout(200); const hover = await chipsOf();
    await p.mouse.click(q.x, q.y); await p.waitForTimeout(500); const sel = await selOf();
    await p.mouse.move(5, 5); await p.waitForTimeout(250); U.fdw.picks.push({ i:q.i, hover, sel, held:await chipsOf() });
  }
  /* a click on the selected row takes the selection away: the row clicked is the second, or the third when a point's click
     above left the second one selected */
  const rowAt = await p.evaluate(([M, cur]) => [...document.querySelectorAll(M + ' .pw-fdt tbody tr[data-i]')].findIndex((r, k) => k >= 1 && r.dataset.i !== cur), [M, U.fdw.picks.at(-1)?.sel?.i ?? null]);
  const row = p.locator(M + ' .pw-fdt tbody tr[data-i]').nth(Math.max(1, rowAt)); await row.click(); await p.mouse.move(5, 5); await p.waitForTimeout(250);
  U.fdw.row = await p.evaluate(M => ({ chips:[...document.querySelectorAll(M + ' .pw-fd-map .axc')].map(t => t.textContent), sel:document.querySelector(M + ' .pw-fdt tr.sel td')?.textContent }), M);
  await zoomIn(p, M + ' .pw-fd-map');
  U.fdw.reset = await p.evaluate(M => { const b = document.querySelector(M + ' .pw-fd-map > .zrs'), s = document.querySelector(M + ' .pw-fd-map > svg'), pl = document.querySelector(M + ' .pw-fd-map').dataset.plot.split(',').map(Number); return b && !b.hidden ? +(s.getBoundingClientRect().top + pl[2] - b.getBoundingClientRect().bottom).toFixed(1) : null }, M);
  const picked = q => !!q.sel && q.sel.i === q.i && q.sel.inView && q.hover.length === 2 && q.hover.join() === q.held.join();
  check(`UD188 map window (${nm}): a point clicked selects its row in view, the point the hover named at that pixel (both points of the map's closest pair too); a row clicked marks its point with both axis chips; Reset zoom shows above the map after a zoom`,
    !!pt && U.fdw.picks.every(picked) && U.fdw.row.chips.length === 2 && !!U.fdw.row.sel && U.fdw.reset !== null && U.fdw.reset >= 0, U.fdw);
  const mb = await p.locator(M).boundingBox(), mh = await p.locator(M + ' .fw-grip').first().boundingBox().catch(() => null);
  if (mh) { await p.mouse.move(mh.x + mh.width / 2, mh.y + mh.height / 2); await p.mouse.down(); await p.mouse.move(mh.x - 100, mh.y - 80, { steps:6 }); await p.mouse.up(); await p.waitForTimeout(500) }
  U.fdr = { resized:!!mh && Math.round((await p.locator(M).boundingBox()).height) !== Math.round(mb.height), ...(await mfit()), t:await UDT(p, M + ' .pw-fdt') };
  check(`UD188 map window after a resize (${nm}): the table ends at the map's foot again, whole rows`, U.fdr.resized && (U.fdr.stacked || Math.abs(U.fdr.mapB - U.fdr.sideB) <= 1) && U.fdr.t.every(t => Math.abs(t.cut) <= 0.6), U.fdr);
  await p.screenshot({ path:`${SP}/look11_ud188_fd_${nm}.png`, clip:await p.locator(M).boundingBox() });
  R['ud188_' + nm] = U;
  await ctx.close();
}
/* EXEC-TERMINAL-REFINE R1, R3-R6 (the user 2026-12-15; EXEC.md "## EXEC-TERMINAL-REFINE"), measured, not looked at:
   R1 the Institutional vs Retail section at the 280 px panel (1152 px screen) and in the phone's drawer (irTop above).
   R4 a broker's colour is its own: the right panel's chips, the window's chips and lines, FL52's box and lines agree, and
      taking a broker off changes no other broker's colour.
   R3 (CHART_INTERACTIONS.md C16) pointing at a chip spotlights its broker: its line thicker and whole, the other lines at
      15 %, the other chips at 40 %, the chip itself without a background, shadow or border of its own; its line pointed in
      the chart spotlights it too; leaving gives every broker back. The same in the window.
   R5 the Broker inventory window: the close above the brokers, two panes that touch and share one hover line (C7), the
      date's chip on the lower pane and the value's chip on the pane under the pointer (C1), a Y axis that stretches both ways
      and comes back on a double-click (C4, C5), a wheel zoom that keeps its own view with a note and Reset zoom (C2, C8, C5),
      the chart down to its table (no blank), and the chart drawn again at its new width after a resize (C13).
   R6 (UD278 B) an open window dims the page behind it: one layer under every window, taking no pointer (a wheel on the chart
      behind still moves it, a click there leaves the window open), gone with the last window. */
{
  const R1p = {};
  for (const [nm, opt, drawer] of [['d1152', { viewport:{ width:1152, height:800 } }, false], ['phone', devices['iPhone 13'], true]]) {
    const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('refine r1 ' + nm + ' ' + e.message));
    await p.addInitScript(() => { localStorage.setItem('ml.broker.collapsed', '0') });
    await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
    if (drawer) { await p.click('#rpDrawerBtn').catch(() => {}); await p.waitForTimeout(500) }
    const irS = p.locator('.st[data-sec="ir"]'); await irS.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    R1p[nm] = await irTop(p);
    check(`ir section (R1, ${nm}, ${R1p[nm]?.panel} px panel): narrow, the figures beside the choices, no blank space, nothing cut`, irTopOk(R1p[nm], false), R1p[nm]);
    await p.screenshot({ path:`${SP}/look11_refine_ir_${nm}.png`, clip:await irS.boundingBox() });
    await ctx.close();
  }
  R.refineIr = R1p;
}
/* EXEC-TERMINAL-REFINE R25 (UD292, the owner 2026-12-16: "yes, ini penting for consistency"; design system rule 13; ERRORS
   M790): the Terminal's keyboard focus is EDGE's one grey ring, owned by one rule (terminal.css :focus-visible). Every control
   that takes the focus, in the page (FL02's pane, FL51's and FL52's boxes, ADX's pane, both side panels), the Indicators
   window, a settings dialog's Style tab with its colour list, the Layout menu and the Broker inventory window, is focused as
   the keyboard does and read where its focus shows: itself, what it holds, its three parents and their children (a switch
   draws it on its track, a checkbox on its label, an SVG point on its dot). No blue line anywhere (outline, ring, border,
   stroke, fill); a control that is not a field shows the ring (a 2 px line or ring in --text-3), unless its mark is its
   own by design (OWN below); a field shows its own state. Then the real keys: Tab through the page's first controls (the
   ring, data-modality "keyboard"), and a click (no ring, "pointer"). Derived from the page, not from a list of controls: a
   new control is read as soon as it is in the page. */
{
  const ringBlue = c => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return false; const [r, g, b_, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); if (a < .25) return false;
    const R_ = r / 255, G = g / 255, B = b_ / 255, mx = Math.max(R_, G, B), mn = Math.min(R_, G, B), l = (mx + mn) / 2; if (mx === mn) return false; const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    let h = mx === R_ ? (G - B) / d + (G < B ? 6 : 0) : mx === G ? (B - R_) / d + 2 : (R_ - G) / d + 4; h *= 60; return h >= 190 && h <= 260 && s >= .35 };
  /* a mark that is its own by design: a resize handle's line or fill, a menu row's fill, the selected state's soft shadow
     (design system rule 11: the Terminal's selected state, also its dropdown buttons' focus), a selected swatch's ink line */
  /* a selected swatch is no longer its own mark (UD314, the owner 2026-12-16): its focus is the grey ring outside its ink line */
  const OWN = /side-resize|im-split|im-rz|lay-orow|im-pmenu|cs-opt|\bfl-btn\b|idlg-cbtn/;
  const STATES = {
    page: async () => {},
    indicators: async p => { await p.click('#indBtn'); await p.waitForSelector('#indMenu:not([hidden])'); await p.waitForTimeout(300) },
    dialog: async p => { await p.evaluate(() => document.querySelector('.ind-row[data-def="FL02"] [data-act="cfg"]').click()); await p.waitForSelector('.idlg', { timeout:5000 });
      await p.click('.idlg [data-tab="Style"]'); await p.waitForTimeout(300); const c = await p.$('.idlg .idlg-cbtn'); if (c) { await c.click(); await p.waitForTimeout(300) } },
    layout: async p => { await p.click('#layoutBtn'); await p.waitForTimeout(400) },
    window: async p => { await p.locator('.st[data-sec="inv"] .st-pop').click(); await p.waitForTimeout(1200) },
    /* the lab build (EDGE algo, FUTURE_PLAN EDGE-ALGO-FLOW): its pop beside the Flow filters; none in the public build */
    edgeAlgo: async p => { if (!(await p.$('#flEdge .fl-btn'))) return false;
      await p.waitForFunction(() => document.querySelector('#flowChart').__edgeAlgo?.state().data, null, { timeout:15000 }).catch(() => {});
      await p.locator('#flEdge .fl-btn').scrollIntoViewIfNeeded(); await p.click('#flEdge .fl-btn'); await p.waitForTimeout(300) },
  };
  const F = {};
  for (const [st, open] of Object.entries(STATES)) {
    const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('r25 ' + st + ' ' + e.message));
    await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.broker.collapsed', '0');
      localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL02', params:{} }, { def:'FL51', params:{} }, { def:'FL52', params:{} }, { def:'I07', params:{} }])) } });
    await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 });
    await p.waitForFunction(() => document.querySelector('.ind-box[data-def="FL51"] .ldb-b'), null, { timeout:60000 }).catch(() => {}); await p.waitForTimeout(1200);
    if (await open(p) === false) { F[st] = 'not in this build (public)'; await ctx.close(); continue }
    await p.keyboard.press('Shift');                                   // the keyboard's modality (a key that moves nothing)
    F[st] = await p.evaluate(() => {
      const PROPS = ['outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'borderTopColor', 'borderLeftColor', 'stroke', 'backgroundColor'];
      const ring = getComputedStyle(document.documentElement).getPropertyValue('--text-3').trim();
      const probe = document.createElement('i'); probe.style.color = ring; document.body.appendChild(probe); const RING = getComputedStyle(probe).color; probe.remove();
      const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' };
      const els = [...document.querySelectorAll('button, [tabindex]:not([tabindex="-1"]), input, select, textarea, a[href], summary')].filter(e => !e.disabled && vis(e));
      const name = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ((typeof e.className === 'string' ? e.className : e.className?.baseVal || '').trim().split(/\s+/).filter(Boolean).map(c => '.' + c).join(''))
        + (e.matches('.cpk-sw[aria-pressed="true"]') ? '[sel]' : '');
      const group = e => { const s = new Set([e, ...[...e.querySelectorAll('*')].slice(0, 40)]); let a = e; for (let k = 0; k < 3 && a.parentElement; k++) { a = a.parentElement; s.add(a); [...a.children].slice(0, 30).forEach(c => s.add(c)) } return [...s] };
      const snap = g => g.map(x => { const c = getComputedStyle(x); return PROPS.map(k => c[k]) });
      const out = [], seen = new Set();
      document.activeElement?.blur?.();
      for (const e of els) {
        const key = name(e) + '|' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 16);
        if (seen.has(key)) continue; seen.add(key);
        const g = group(e), before = snap(g);
        e.focus({ preventScroll:true }); if (document.activeElement !== e) continue;
        const after = snap(g), ch = [];
        g.forEach((x, i) => PROPS.forEach((k, j) => { if (before[i][j] !== after[i][j]) ch.push([x === e ? 'self' : name(x), k, after[i][j]]) }));
        e.blur();
        const field = e.matches('input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=button],[type=submit],[type=reset],[type=image]),select,textarea');
        // the ring: a 2 px solid line in the ring's grey on the control or a part of it, or a ring-like shadow or stroke in that grey
        const hasRing = g.some((x, i) => after[i][0] === 'solid' && after[i][1] === '2px' && after[i][2] === RING && after[i].slice(0, 3).join() !== before[i].slice(0, 3).join())
          || ch.some(([, k, v]) => (k === 'boxShadow' || k === 'stroke') && v.includes(RING));
        out.push({ el:key, field, ring:hasRing, changes:ch });
      }
      return { RING, n:out.length, modality:document.documentElement.dataset.modality || null, list:out };
    });
    const list = F[st].list;
    F[st].blue = list.filter(x => x.changes.some(([, k, v]) => /Color|boxShadow|stroke/.test(k) && ringBlue(v))).map(x => [x.el, x.changes.filter(([, k, v]) => ringBlue(v))]);
    F[st].noRing = list.filter(x => !x.field && !x.ring && !OWN.test(x.el)).map(x => [x.el, x.changes]);
    check(`R25 keyboard focus (${st}): ${F[st].n} controls; no blue line on any; every control that is not a field shows the grey ring (${F[st].RING})`,
      F[st].n > 20 && F[st].modality === 'keyboard' && !F[st].blue.length && !F[st].noRing.length, { n:F[st].n, modality:F[st].modality, blue:F[st].blue.slice(0, 8), noRing:F[st].noRing.slice(0, 8) });
    if (st === 'page') {
      /* the real keys: Tab through the first controls; each shows the ring (a field its own state) */
      await p.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0) });
      const T = [];
      for (let k = 0; k < 14; k++) { await p.keyboard.press('Tab'); T.push(await p.evaluate(() => { const e = document.activeElement, c = e && getComputedStyle(e);
        return e && e !== document.body ? { el:e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : ''), fv:e.matches(':focus-visible'),
          field:e.matches('input:not([type=checkbox],[type=radio]),select,textarea'), line:[c.outlineStyle, c.outlineWidth, c.outlineColor].join(' '), shadow:c.boxShadow, mod:document.documentElement.dataset.modality } : null })) }
      const T2 = T.filter(Boolean);
      F.tab = T2;
      check('R25 Tab (page): each stop shows the grey ring (a field its own state), the modality "keyboard"',
        T2.length >= 8 && T2.every(t => t.fv && t.mod === 'keyboard' && (t.field || t.line === `solid 2px ${F.page.RING}` || t.shadow.includes(F.page.RING) || OWN.test(t.el))), T2);
      /* a click: the control has the focus and no ring */
      const C = [];
      for (const sel of ['#invUnit button[data-unit="value"]', '.legend-fold', '#indBtn']) {
        const el = p.locator(sel).first(); if (!(await el.count())) continue; await el.scrollIntoViewIfNeeded().catch(() => {});
        await el.click(); await p.waitForTimeout(150);
        C.push(await p.evaluate(sel => { const e = document.querySelector(sel), c = getComputedStyle(e);
          /* a focus given back by script after the mouse (a window closed with it): Chrome may mark it :focus-visible; the ring is still none */
          const back = document.querySelector('#statsExpand'); back.focus({ preventScroll:true, focusVisible:true }); const bc = getComputedStyle(back), shown = back.matches(':focus-visible') ? [bc.outlineStyle, bc.outlineColor].join(' ') : 'none'; back.blur();
          return { sel, mod:document.documentElement.dataset.modality, ringVar:getComputedStyle(document.documentElement).getPropertyValue('--focus-ring').trim(), line:[c.outlineStyle, c.outlineColor].join(' '), back:shown } }, sel));
        await p.keyboard.press('Escape').catch(() => {}); await p.mouse.click(2, 450); await p.waitForTimeout(100);
      }
      F.click = C;
      check('R25 click (page): a button clicked shows no ring (data-modality "pointer", the ring transparent)',
        C.length === 3 && C.every(c => c.mod === 'pointer' && c.ringVar === 'transparent' && [c.line, c.back].every(l => /^none/.test(l) || /rgba\(0, 0, 0, 0\)$/.test(l))), C);
    }
    await ctx.close();
  }
  R.r25 = Object.fromEntries(Object.entries(F).map(([k, v]) => [k, v && v.list ? { n:v.n, blue:v.blue, noRing:v.noRing } : v]));
}
/* UD313 (the owner 2026-12-16: "Ok setuju"): on a phone a pane indicator's legend carries a "Filters" button; open, it takes
   the Terminal's selected state (its border goes, the soft shadow), never a blue border (KNOWN SLOP KS-06) */
{
  const ctx = await b.newContext(devices['iPhone 13']), p = await ctx.newPage(); p.on('pageerror', e => errs.push('ud313 ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL02', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 });
  const btn = p.locator('.ind-fltbtn').first();
  await btn.waitFor({ state:'visible', timeout:30000 }).catch(() => {});
  let U = { shown:false };
  if (await btn.count() && await btn.isVisible()) {
    await btn.scrollIntoViewIfNeeded().catch(() => {}); await btn.click(); await p.waitForTimeout(250);
    U = await p.evaluate(() => { const e = document.querySelector('.ind-fltbtn[aria-expanded="true"]'); if (!e) return { shown:true, open:false };
      const c = getComputedStyle(e), sel = getComputedStyle(document.documentElement).getPropertyValue('--sel-shadow').trim();
      return { shown:true, open:true, border:c.borderTopColor, shadow:c.boxShadow, selShadow:sel } });
  }
  R.ud313 = U;
  const blue = c => /rgb\(0, 112, 243\)/.test(c || '');
  check('UD313 the open Filters button on a phone: its border goes and the soft shadow shows, never blue',
    U.open && /rgba\(0, 0, 0, 0\)|transparent/.test(U.border) && /rgba\(0, 0, 0, 0\.2\d?\)/.test(U.shadow) && !blue(U.border) && !blue(U.shadow), U);
  await ctx.close();
}
/* EXEC-TERMINAL-REFINE R26 (UD293, the owner 2026-12-16: "293 = ok setuju"): at the 280 px right panel (its width under a
   1400 px screen) a Broker inventory chip's value was cut 2 px ("+54.4K"), Auto-pick ran 2 px past the panel (three columns
   of 81 px) and two section hints ended in "…". At the panels of 260, 280, 316, 400 and 480 px, a 1152 px screen and the
   phone's drawer (390 and 360 px): every chip's value whole, every chip and Auto-pick inside the legend and inside its
   column, the columns equal and filling the row (three where three of the widest chip fit, else two), and the widest chip
   any broker can show (the widest codes of the 112 with their A and a 7-character value) whole in a column; every section
   hint of both panels whole and inside its head, beside its title or on the line under it (its text starting under the
   title's). Then a panel dragged from 480 to 280 px: the chips and the hints fitted again (UI_TABLES_LAYOUT.md L3). */
{
  const WIDEST = [['GW', '−888.8M'], ['KW', '−888.8M'], ['BW', '+888.8M'], ['MG', '−888.8B'], ['GW', '−888.8K']];
  const inv = p => p.evaluate(WIDEST => {
    const R_ = e => e.getBoundingClientRect(), leg = document.getElementById('invLegend'), lr = R_(leg), cs = getComputedStyle(leg);
    const cols = cs.gridTemplateColumns.split(' ').map(parseFloat), chips = [...leg.querySelectorAll('.rp-chip')], sw = leg.querySelector('.rp-autosw');
    const cut = e => e.scrollWidth > e.clientWidth + 0.5;
    const out = chips.map(c => { const r = R_(c), v = c.querySelector('b'); return { b:c.dataset.b, v:v.textContent, cut:cut(v), left:+(r.left - lr.left).toFixed(1), right:+(r.right - lr.right).toFixed(1), w:+r.width.toFixed(1) } });
    const sr = sw && R_(sw);
    const src = leg.querySelector('.rp-chip.is-auto') || chips[0], worst = [];
    if (src) for (const [code, val] of WIDEST) { const x = src.cloneNode(true); x.childNodes.forEach(n => { if (n.nodeType === 3) n.textContent = code }); x.querySelector('b').textContent = val;
      leg.appendChild(x); worst.push([code, val, cut(x.querySelector('b')), +R_(x).width.toFixed(1)]); x.remove() }
    const lefts = [...new Set(out.map(c => Math.round(c.left)))];
    return { panel:Math.round(R_(document.getElementById('brokerPanel')).width - (document.getElementById('rpRail')?.offsetWidth || 0)), legend:+lr.width.toFixed(1), cols, chips:out, lefts,
      sw:sw && { left:+(sr.left - lr.left).toFixed(1), right:+(sr.right - lr.right).toFixed(1), w:+sr.width.toFixed(1), cut:cut(sw), col:cols[0] }, worst,
      fill:+(cols.reduce((a, b) => a + b, 0) + parseFloat(cs.columnGap) * (cols.length - 1) - lr.width).toFixed(1) };
  }, WIDEST);
  const invOk = m => !!m && m.chips.length >= 2 && m.chips.every(c => !c.cut && c.left >= -0.5 && c.right <= 0.5) && new Set(m.chips.map(c => Math.round(c.w))).size === 1
    && (m.cols.length === 3 || m.cols.length === 2) && m.lefts.length === Math.min(m.cols.length, m.chips.length) && Math.abs(m.fill) <= 1 && new Set(m.cols.map(Math.round)).size === 1
    && !!m.sw && !m.sw.cut && m.sw.left >= -0.5 && m.sw.right <= 0.5 && m.sw.w <= m.sw.col + 0.5 && m.worst.length === 5 && m.worst.every(([, , c, w]) => !c && w <= m.cols[0] + 0.5);
  const hints = p => p.evaluate(() => [...document.querySelectorAll('.side .st-head')].filter(h => h.offsetWidth && h.querySelector(':scope > small')?.textContent.trim()).map(h => {
    const s = h.querySelector(':scope > small'), t = h.querySelector(':scope > span'), r = s.getBoundingClientRect(), hr = h.getBoundingClientRect(), hs = getComputedStyle(h);
    const start = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getClientRects()[0]?.left ?? NaN };
    return { title:t.textContent, hint:s.textContent, under:h.classList.contains('hint-under'), cut:s.scrollWidth > s.clientWidth + 1, ellipsis:getComputedStyle(s).textOverflow === 'ellipsis' && s.scrollWidth > s.clientWidth + 1,
      inside:r.left >= hr.left + parseFloat(hs.paddingLeft) - 0.5 && r.right <= hr.right - parseFloat(hs.paddingRight) + 0.5, startDx:+(start(s) - start(t)).toFixed(1), below:r.top >= t.getBoundingClientRect().bottom - 0.5 };
  }));
  const hintOk = H => H.length >= 3 && H.every(h => !h.cut && !h.ellipsis && h.inside && (!h.under || (Math.abs(h.startDx) <= 1 && h.below)));
  const U = {};
  for (const [nm, opt, w] of [['p260', { viewport:{ width:1440, height:900 } }, 260], ['p280', { viewport:{ width:1440, height:900 } }, 280], ['p316', { viewport:{ width:1440, height:900 } }, 316],
    ['p400', { viewport:{ width:1440, height:900 } }, 400], ['p480', { viewport:{ width:1440, height:900 } }, 480], ['s1152', { viewport:{ width:1152, height:800 } }, null],
    ['drawer390', devices['iPhone 13'], 'drawer'], ['drawer360', { viewport:{ width:360, height:740 }, isMobile:true, hasTouch:true }, 'drawer']]) {
    const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('r26 ' + nm + ' ' + e.message));
    await p.addInitScript(w => { localStorage.setItem('ml.broker.collapsed', '0'); if (typeof w === 'number') localStorage.setItem('ml.broker.w', String(w)) }, w);
    await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 });
    await p.waitForFunction(() => document.querySelector('#invLegend .rp-chip'), null, { timeout:60000 }).catch(() => {}); await p.waitForTimeout(1200);
    if (w === 'drawer') { await p.click('#rpDrawerBtn').catch(() => {}); await p.waitForTimeout(600) }
    if (nm === 's1152' && await p.evaluate(() => !!document.querySelector('.workspace.left-collapsed'))) { await p.click('#statsExpand'); await p.waitForTimeout(600) }   // the left panel's hints too
    U[nm] = { inv:await inv(p), hints:await hints(p) };
    check(`R26 Broker inventory chips (${nm}, ${U[nm].inv?.panel} px panel): every value whole, the chips and Auto-pick inside the legend and their column, equal columns filling the row, the widest chip whole`, invOk(U[nm].inv), U[nm].inv);
    check(`R26 section hints (${nm}): whole, no "…", inside the head; beside the title or under it on the title's left edge`, hintOk(U[nm].hints), U[nm].hints);
    if (nm === 'p316') {
      /* KS-09: at one width a hint that went under its title stays there when its words get shorter (the period's dates
         change as the chart glides), and goes back beside it only on a new width */
      U.steady = await p.evaluate(async () => { const h = document.getElementById('invHint'), head = h.closest('.st-head'), was = h.innerHTML, wait = () => new Promise(r => setTimeout(r, 60));
        const under0 = head.classList.contains('hint-under'); h.textContent = '5/7'; await wait(); const under1 = head.classList.contains('hint-under'); h.innerHTML = was; await wait();
        return { under0, under1, under2:head.classList.contains('hint-under') } });
      check('R26 hint steady at one width (p316): under its title, it stays under when its words get shorter', U.steady.under0 && U.steady.under1 && U.steady.under2, U.steady);
    }
    if (nm === 'p280' || nm === 'drawer360') { const s = p.locator('.st[data-sec="inv"]'); await s.scrollIntoViewIfNeeded(); await p.screenshot({ path:`${SP}/look11_r26_inv_${nm}.png`, clip:await s.boundingBox() }) }
    if (nm === 'p480') {
      /* a panel dragged narrower: fitted again */
      const h = await p.locator('#rpResize').boundingBox();
      await p.mouse.move(h.x + h.width / 2, h.y + 200); await p.mouse.down(); await p.mouse.move(h.x + h.width / 2 + 200, h.y + 200, { steps:8 }); await p.mouse.up(); await p.waitForTimeout(700);
      U.dragged = { inv:await inv(p), hints:await hints(p) };
      check(`R26 after a drag (480 to ${U.dragged.inv?.panel} px): the chips and the hints fitted again`, U.dragged.inv?.panel <= 300 && U.dragged.inv.cols.length === 2 && invOk(U.dragged.inv) && hintOk(U.dragged.hints) && U.dragged.hints.some(x => x.under), U.dragged);
    }
    await ctx.close();
  }
  R.r26 = U;
}
/* EXEC-TERMINAL-REFINE R19, R20 (the KNOWN SLOP probe, 2026-12-15): on a phone the main chart's legend line ran past the
   screen (its candle change 92 px at 390 px, 122 px at 360 px, "−Rp 8T" cut) and at 360 × 740 the Flow Timeline's chart was
   8 px tall, its legend (Net buy, Net sell, Cumulative) under the screen's foot with no way to reach it. Every legend line
   stays inside its chart and the screen, wrapping between its units (never inside one: each unit on one line, nothing cut),
   its height steady as the crosshair moves; the Flow Timeline scrolls inside itself on a phone (its share of the column
   kept) and, scrolled to its end, shows its legend and at least an 86 px plot on the screen; on a desktop it needs no
   scroll and the legend line stays one line. */
for (const [nm, vp, mobile] of [['w390', { width:390, height:844 }, true], ['w360', { width:360, height:740 }, true], ['d1440', { width:1440, height:900 }, false]]) {
  const ctx = await b.newContext({ viewport:vp, isMobile:mobile, hasTouch:mobile }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('refine legend ' + nm + ' ' + e.message));
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  const FP = await p.evaluate(() => { const f = document.getElementById('flowPanel'), r = { h:f.clientHeight, scroll:f.scrollHeight - f.clientHeight }; f.scrollTop = f.scrollHeight; return r });
  await p.waitForTimeout(200);
  const L = await p.evaluate(() => {
    const R = e => e.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, tip = document.getElementById('flowTip'), box = R(document.querySelector('.chart-legend'));
    const lines = e => { const g = document.createRange(); g.selectNodeContents(e); const ts = [...g.getClientRects()].filter(q => q.width > 0).map(q => q.top).sort((a, b) => a - b); return ts.filter((t, k) => !k || t - ts[k - 1] > 2).length };
    const units = [...tip.querySelectorAll(':scope > b, :scope > .lg-i, :scope > .lg-ses')];   // the no-data sentence may wrap inside itself
    const leg = document.querySelector('.flow-wrap .flow-legend'), body = document.getElementById('flowBody'), lr = R(leg), br = R(body);
    return { tipRight:+(R(tip).right - Math.min(vw, box.right)).toFixed(1), tipLines:lines(tip),
      units:units.map(u => [u.textContent.trim(), lines(u), +(R(u).right - vw).toFixed(1), u.scrollWidth > u.clientWidth + 1]),
      legKids:[...leg.children].map(k => [k.textContent.trim().slice(0, 12), +(R(k).right - Math.min(vw, lr.right)).toFixed(1), +(R(k).bottom - lr.bottom).toFixed(1)]),
      legBottom:+(lr.bottom - Math.min(vh, R(document.getElementById('flowPanel')).bottom)).toFixed(1), legTop:+(lr.top - R(document.getElementById('flowPanel')).top).toFixed(1),
      plot:+(Math.min(br.bottom, vh, R(document.getElementById('flowPanel')).bottom) - lr.bottom).toFixed(1) } });
  L.panel = FP;
  await p.evaluate(() => { document.getElementById('flowPanel').scrollTop = 0 });
  /* and its height does not change as the crosshair moves to candles with shorter readings (the rows under it never jump) */
  { const cb = await p.locator('#chart').boundingBox(), hs = [];
    for (const fx of [.95, .3, .6, .99]) { await p.mouse.move(cb.x + cb.width * fx, cb.y + cb.height * .5); await p.waitForTimeout(120); hs.push(await p.evaluate(() => Math.round(document.getElementById('flowTip').getBoundingClientRect().height))) }
    await p.mouse.move(1, 1); L.heights = hs }
  check(`R19 legend line (${nm}): inside the chart's legend box and the screen, wrapping between its units, none cut or broken, its height steady as the crosshair moves${nm === 'd1440' ? ', one line on a desktop' : ''}`,
    L.tipRight <= 0.5 && L.units.length >= 2 && L.units.every(([, n, over, cut]) => n === 1 && over <= 0.5 && !cut) && new Set(L.heights).size === 1 && (nm !== 'd1440' || L.tipLines === 1), L);
  check(`R20 Flow Timeline (${nm}): ${nm === 'd1440' ? 'no scroll needed' : 'it scrolls inside itself'}; at its end its legend inside its band, the panel and the screen, an 86 px plot under it`,
    L.legKids.every(([, r, bt]) => r <= 0.5 && bt <= 0.5) && L.legBottom <= 0.5 && L.legTop >= -0.5 && L.plot >= 86 && (nm === 'd1440' ? L.panel.scroll <= 1 : true), L);
  R['refine_legend_' + nm] = L;
  await p.screenshot({ path:`${SP}/look11_refine_legend_${nm}.png` });
  await ctx.close();
}
/* UD442 B: a window's head as drawn: each button's act, title, box, its icon's size and stroke, the middle of the icon's
   drawing (its shapes' box with half the stroke around it) against the button's middle (dx, dy), and the button's middle
   against the head's middle line (mid) */
const headOf = (p, id) => p.evaluate(id => { const w = document.querySelector(`.fw[data-win="${id}"]`); if (!w) return null;
  const h = w.querySelector('.fw-head'), hr = h.getBoundingClientRect(), cs = getComputedStyle(h), bt = parseFloat(cs.borderTopWidth), bb = parseFloat(cs.borderBottomWidth), mid = hr.top + bt + (hr.height - bt - bb) / 2;
  return { pinned:w.classList.contains('pinned'), buttons:[...h.querySelectorAll('button')].map(b => {
    const r = b.getBoundingClientRect(), s = b.querySelector('svg'), sr = s?.getBoundingClientRect(), sw = s ? parseFloat(getComputedStyle(s).strokeWidth) : 0;
    const shapes = s ? [...s.querySelectorAll('path,line,circle,rect,polyline')].map(e => e.getBoundingClientRect()) : [];
    const box = shapes.length ? { l:Math.min(...shapes.map(q => q.left)) - sw / 2, r:Math.max(...shapes.map(q => q.right)) + sw / 2, t:Math.min(...shapes.map(q => q.top)) - sw / 2, b:Math.max(...shapes.map(q => q.bottom)) + sw / 2 } : null;
    return { act:b.dataset.act || b.dataset.tool, title:b.title, w:+r.width.toFixed(1), h:+r.height.toFixed(1), svg:sr ? [+sr.width.toFixed(1), +sr.height.toFixed(1)] : null, stroke:sw,
      dx:box ? +((box.l + box.r) / 2 - (r.left + r.right) / 2).toFixed(2) : null, dy:box ? +((box.t + box.b) / 2 - (r.top + r.bottom) / 2).toFixed(2) : null,
      mid:+((r.top + r.bottom) / 2 - mid).toFixed(2), d:s?.querySelector('path')?.getAttribute('d') || null } }) } }, id);
/* the pixels of an icon in its button: the box of the pixels unlike the button's own fill, its middle against the button's */
const iconInk = async (p, sel) => { const el = await p.$(sel); if (!el) return null; const bb = await el.boundingBox(), png = await p.screenshot({ clip:bb });
  return p.evaluate(async ([data, w]) => { const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, sc = c.width / w, lum = k => 0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2];
    const bg = lum((Math.floor(c.height / 2) * c.width + Math.round(2 * sc)) * 4);
    let l = c.width, r = -1, t = c.height, b = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (Math.abs(lum((y * c.width + x) * 4) - bg) > 40) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y) }
    return r < 0 ? null : { dx:+(((l + r + 1) / 2 - c.width / 2) / sc).toFixed(2), dy:+(((t + b + 1) / 2 - c.height / 2) / sc).toFixed(2), w:+((r - l + 1) / sc).toFixed(1), h:+((b - t + 1) / sc).toFixed(1) } }, [png.toString('base64'), bb.width]) };
for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['d1152', { viewport:{ width:1152, height:800 } }]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('refine ' + nm + ' ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.broker.collapsed', '0'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL52', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 });
  await p.waitForFunction(() => document.querySelector('#invBody .inv-plot svg path.inv-ln') && document.querySelector('.ind-box[data-def="FL52"] .ldb-b'), null, { timeout:60000 }).catch(() => {}); await p.waitForTimeout(1500);
  const F = {}, root = '.st[data-sec="inv"] .st-body';
  const chipCols = sel => p.evaluate(sel => Object.fromEntries([...document.querySelectorAll(sel)].map(e => [e.dataset.b || e.textContent.trim(), e.style.getPropertyValue('--c').trim()])), sel);
  /* R4: the panel, FL52's box and FL52's lines (their style colours, slot by slot with their brokers) on one colour per broker */
  F.panel = await chipCols('#invLegend .rp-chip[data-b]');
  F.box = await chipCols('.ind-box[data-def="FL52"] .ldb-b');
  F.lines = await p.evaluate(() => { const I = window.marketLabIndicators; if (!I) return null; const ex = JSON.parse(I.export()).find(x => x.def === 'FL52'), v = I.values().find(x => x.id === 'FL52');
    if (!ex || !v) return null; const codes = Object.keys(v.outputs).filter(k => k !== 'total'); return Object.fromEntries(codes.map((c, j) => [c, ex.style.out['b' + (j + 1)]?.color])) });
  const same = (a, c) => Object.keys(a || {}).filter(k => k in (c || {})).every(k => a[k] === c[k]);
  F.common = Object.keys(F.panel).filter(k => k in F.box).length;
  check(`R4 colours (${nm}): a broker has one colour on the panel, FL52's box and FL52's lines; the panel's brokers have different colours`,
    F.common > 0 && same(F.panel, F.box) && same(F.box, F.lines) && new Set(Object.values(F.panel)).size === Object.keys(F.panel).length, F);
  /* R3 on the panel: a chip pointed */
  const spotOf = r => p.evaluate(r => { const e = document.querySelector(r);
    return { on:e.classList.contains('inv-spot'), spot:e.dataset.spot || null, chips:[...e.querySelectorAll('.rp-chip[data-b]')].map(c => [c.dataset.b, +getComputedStyle(c).opacity]),
      lines:[...e.querySelectorAll('path.inv-ln')].map(l => [l.dataset.b, +getComputedStyle(l).strokeOpacity, parseFloat(getComputedStyle(l).strokeWidth)]) } }, r);
  const chipLook = (r, b) => p.evaluate(([r, b]) => { const c = document.querySelector(`${r} .rp-chip[data-b="${b}"]`), s = getComputedStyle(c); return [s.backgroundColor, s.boxShadow, s.borderColor, s.color].join('|') }, [r, b]);
  const spotOk = (o, b) => o.on && o.spot === b && o.chips.every(([k, op]) => k === b ? op === 1 : Math.abs(op - .4) < .01) && o.lines.every(([k, so, sw]) => k === b ? so === 1 && sw > 2.4 : Math.abs(so - .15) < .01);
  const restored = o => !o.on && !o.spot && o.chips.every(([, op]) => op === 1) && o.lines.every(([, so]) => so === 1);
  await p.locator(root).scrollIntoViewIfNeeded(); await p.waitForTimeout(200);
  const b2 = Object.keys(F.panel)[1];
  if (b2) {
    const look0 = await chipLook(root, b2), cb = await p.locator(`#invLegend .rp-chip[data-b="${b2}"]`).boundingBox();
    await p.mouse.move(cb.x + 6, cb.y + cb.height / 2); await p.waitForTimeout(200);
    F.chipSpot = await spotOf(root); F.chipLook = [look0, await chipLook(root, b2)];
    await p.mouse.move(2, 2); await p.waitForTimeout(200); F.chipOff = await spotOf(root);
    check(`R3 panel (${nm}): a chip pointed spotlights its broker (line thicker, other lines 15 %, other chips 40 %), the chip's own look unchanged; leaving restores`,
      spotOk(F.chipSpot, b2) && F.chipLook[0] === F.chipLook[1] && restored(F.chipOff), F);
    /* its line pointed in the chart */
    const lp = await p.evaluate(b => { const l = document.querySelector(`#invBody path.inv-ln[data-b="${b}"]`), sv = l.ownerSVGElement.getBoundingClientRect(), pt = l.getPointAtLength(l.getTotalLength() * .7); return { x:sv.left + pt.x, y:sv.top + pt.y } }, b2);
    await p.mouse.move(lp.x, lp.y); await p.waitForTimeout(250); F.lineSpot = await spotOf(root);
    await p.mouse.move(2, 2); await p.waitForTimeout(250); F.lineOff = await spotOf(root);
    check(`R3 panel (${nm}): a line pointed in the chart spotlights one broker, leaving restores`, F.lineSpot.on && F.lineSpot.lines.filter(([, so]) => so === 1).length === 1 && restored(F.lineOff), { on:F.lineSpot, off:F.lineOff });
  }
  /* EXEC-FEATURE-ADD-17DEC FA6 (the user 2026-12-17, "Finalize the HTML"; verification/broker_inventory_window/) and R6: the
     window. It opens screen wide (at most 1720 px) and as tall as its content in the middle; the close as an area above the
     lines, two panes of one chart with a border between them that drags as a row (C19), the axes on the right, the titles
     as badges, the lines ending in badges inside the plot (C20), chips with Both/F/D, "+ Add", "+ EDGE pick", "Pick period"
     on one row with them; the control row one line with the Tooltip switch at its right; two tables Net accum | Net dist */
  await p.evaluate(() => document.querySelector('.st[data-sec="inv"] .st-pop').click()); await p.waitForTimeout(900);
  const W = '.fw[data-win="inv"]', wroot = W + ' .fw-body';
  const geo = () => p.evaluate(W => { const w = document.querySelector(W), R = e => e.getBoundingClientRect(), panes = [...w.querySelectorAll('.iw-pane')], svgs = [...w.querySelectorAll('.iw-pane > svg')], chart = w.querySelector('.iw-chart'), wr = R(w);
    const split = w.querySelector('.iw-split'), p2 = svgs[1], ends = [...w.querySelectorAll('.iw-end rect')], plotR = R(p2).left + +p2.closest('.iw-pane').dataset.plot.split(',')[1];
    const ctl = w.querySelector('.iw-ctl'), kids = [...ctl.children].filter(e => e.offsetParent), sw = ctl.querySelector('.iw-tipsw');
    return { panes:panes.length, widths:svgs.map(s => +(R(chart).right - R(s).right).toFixed(1)), touch:+(R(panes[1]).top - R(panes[0]).bottom).toFixed(1),
      splitIn:+(R(split).top - R(panes[0]).top).toFixed(1) >= 0 && R(split).bottom <= R(panes[0]).bottom + 0.5,
      area:!!w.querySelector('.iw-area'), cndl:[...w.querySelectorAll('.iw-cndl .iw-bd')].reduce((n, e) => n + (e.getAttribute('d').match(/M/g) || []).length, 0), px:w.querySelector('.iw-ctl [data-v="candle"]')?.getAttribute('aria-pressed') ?? null, grid1:w.querySelectorAll('.iw-pane[data-p="1"] .iw-grid').length, title:w.querySelector('.iw-pane[data-p="1"] .iw-title')?.textContent || '',
      title2:w.querySelector('.iw-pane[data-p="2"] .iw-title')?.textContent || '', inside:svgs.every(s => R(s).right <= wr.right + 0.5 && R(s).left >= wr.left - 0.5),
      win:[Math.round(wr.width), Math.round(wr.height)], screen:[innerWidth, innerHeight], centred:Math.abs((wr.left + wr.right) / 2 - innerWidth / 2) <= 1,
      ends:ends.length, endsIn:ends.every(e => R(e).right <= plotR + 0.5), endText:[...w.querySelectorAll('.iw-end text')].every(t => R(t).right <= R(t.previousElementSibling).right + 0.5),
      ctlOne:new Set(kids.map(c => { const b = R(c); return Math.round(b.top + b.height / 2) })).size === 1, swRight:+(R(ctl).right - parseFloat(getComputedStyle(ctl).paddingRight) - R(sw).right).toFixed(1),   /* at the row's content edge (UD452: the row 12 px in, as the mockup) */
      chips:[...w.querySelectorAll('.iw-chip')].map(c => c.dataset.k), chipIn:[...w.querySelectorAll('.iw-chip')].every(c => [...c.children].every(k => R(k).right <= R(c).right + 0.5)),
      addRow:['add', 'edge', 'pick'].every(a => !!w.querySelector(`.iw-chips [data-act="${a}"]`)), tables:w.querySelectorAll('.iw-t').length,
      groups:[...w.querySelectorAll('.iw-ghd')].map(g => g.firstChild?.nextSibling?.textContent || g.textContent.split(/\d/)[0]),
      dim:(() => { const d = document.querySelectorAll('.fw-dim'); if (d.length !== 1) return { n:d.length }; const s = getComputedStyle(d[0]); return { n:1, z:+s.zIndex, pe:s.pointerEvents, bg:s.backgroundColor } })(), z:+getComputedStyle(w).zIndex,
      cols:Object.fromEntries([...w.querySelectorAll('.iw-chip')].filter(c => !c.dataset.k.includes('·')).map(c => [c.dataset.k, c.style.getPropertyValue('--c').trim()])),
      lineCols:Object.fromEntries([...w.querySelectorAll('path.iw-ln')].filter(l => !l.dataset.k.includes('·')).map(l => [l.dataset.k, l.getAttribute('stroke')])), sub:w.querySelector('.fw-sub').textContent,
      tblSide:(() => { const t = w.querySelector('.iw-tbl'); return t.scrollWidth <= t.clientWidth + 1 })() } }, W);
  F.win = await geo();
  check(`FA6 window (${nm}): fills the Terminal (EXEC-REFINE-23DEC D22), the price as candles first without grid above the lines, two panes to the chart's right edge inside the window, the border between them inside the upper pane's foot, titles "Close …" and "Net lots · cumulative", the end badges inside the plot with their text, R4 its colours the panel's`,
    F.win.panes === 2 && F.win.widths.every(x => Math.abs(x) <= 1) && Math.abs(F.win.touch) <= 0.5 && F.win.splitIn && !F.win.area && F.win.cndl > 20 && F.win.grid1 === 0 && /^Close [\d,.]+$/.test(F.win.title) && /^Net (lots|value) · (cumulative|per session)$/.test(F.win.title2)
      && F.win.inside && F.win.win[0] === F.win.screen[0] && F.win.win[1] === F.win.screen[1] && F.win.endsIn && F.win.endText && same(F.win.cols, F.panel) && same(F.win.lineCols, F.panel), F.win);
  check(`FA6 controls (${nm}): the chips with "+ Add", "+ EDGE pick", "Pick period" on their row, each chip's parts inside it; the control row one line with the Tooltip switch at its right; two tables Net accum | Net dist, no sideways scroll`,
    F.win.addRow && F.win.chipIn && F.win.ctlOne && Math.abs(F.win.swRight) <= 1 && F.win.tables === 2 && F.win.tblSide, F.win);
  check(`R6 dim (${nm}): one layer under the window, below its z-index, taking no pointer, the page at 16 % ink`,
    F.win.dim.n === 1 && F.win.dim.z < F.win.z && F.win.dim.pe === 'none' && /rgba\(15, 15, 15, 0\.16\)/.test(F.win.dim.bg), F.win.dim);
  /* the heads: each table's group band, its column header and the window's control row read in the middle of their bands */
  F.heads = { ghd:await ink(p, W + ' .iw-ghd'), th:await ink(p, W + ' .iw-t thead tr'), sw:await p.evaluate(W => { const t = document.querySelector(W + ' .iw-tipsw .ldb-sw-t'), k = t.querySelector('i'), a = t.getBoundingClientRect(), b = k.getBoundingClientRect();
    return +((b.top + b.bottom) / 2 - (a.top + a.bottom) / 2).toFixed(2) }, W) };
  check(`FA6 heads (${nm}): the group band's and the column header's text in the middle of their bands, the Tooltip knob in the middle of its track`,
    !!F.heads.ghd && Math.abs(F.heads.ghd.above - F.heads.ghd.below) <= 1 && !!F.heads.th && Math.abs(F.heads.th.above - F.heads.th.below) <= 1 && Math.abs(F.heads.sw) <= 0.5, F.heads);
  /* UD452 (the user 2026-12-18, "Fix all a-d mockup"; ERRORS M923): the window as the final mockup draws it: the board choice
     Regular and All boards, 24 px; the line under the controls and the chart from edge to edge (the plot 20 px in, its right
     axis by the window's edge); the foot in the mockup's words; the Add list ten whole rows, every row "Add", 340 px wide; the
     EDGE pick note in the mockup's words */
  F.mock = await p.evaluate(W => { const w = document.querySelector(W), body = w.querySelector('.fw-body').getBoundingClientRect(), ctl = w.querySelector('.iw-ctl'), sel = ctl.querySelector('select');
    const svg = w.querySelector('.iw-pane[data-p="1"] > svg').getBoundingClientRect(), cr = ctl.getBoundingClientRect();
    return { opts:[...sel.options].map(o => o.textContent), selH:Math.round(sel.getBoundingClientRect().height), ctlL:Math.round(cr.left - body.left), ctlR:Math.round(body.right - cr.right),
      svgL:Math.round(svg.left - body.left), svgR:Math.round(body.right - svg.right), foot:w.querySelector('.iw-foot').textContent } }, W);
  await p.click(W + ' [data-act="add"]'); await p.waitForTimeout(300);
  F.mock.add = await p.evaluate(() => { const q = document.querySelector('.iw-pop'), l = q.querySelector('.iw-mlist'), r = l.getBoundingClientRect(), rows = [...l.querySelectorAll('.iw-mr')].map(x => x.getBoundingClientRect()).filter(x => x.bottom > r.top && x.top < r.bottom);
    return { w:Math.round(q.getBoundingClientRect().width), rows:rows.length, cut:+(rows[rows.length - 1].bottom - r.bottom).toFixed(1), labels:[...new Set([...l.querySelectorAll('.iw-go')].map(b => b.textContent))], note:q.querySelector('.iw-mnote').textContent } });
  await p.keyboard.press('Escape'); await p.click(W + ' [data-act="edge"]'); await p.waitForTimeout(300);
  F.mock.edge = await p.evaluate(() => document.querySelector('.iw-pop .iw-mnote')?.textContent || ''); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  check(`UD452 FA6 as the mockup (${nm}): board Regular | All boards at 24 px; control line and chart edge to edge; the mockup's foot; the Add list 10 whole rows of "Add", 340 px; the EDGE pick note`,
    F.mock.opts.join('|') === 'Regular|All boards' && F.mock.selH === 24 && F.mock.ctlL <= 0 && F.mock.ctlR <= 0 && F.mock.svgL === 20 && F.mock.svgR === 0
    && /^Each line adds up the broker's net lots \(or value\) bought since the first session drawn\. Corr\.: the broker's daily net .* vs close: the last close against the broker's average buy price\. Domestic lines are the broker's colour, lighter and dashed\.$/.test(F.mock.foot)
    && F.mock.add.w === 340 && F.mock.add.rows === 10 && Math.abs(F.mock.add.cut) <= 0.5 && F.mock.add.labels.join() === 'Add' && F.mock.add.note === 'Both = one line for all its clients · F / D = only its Foreign or Domestic clients. Add a broker twice for two lines.'
    && /^Added as Both and marked A[.;]/.test(F.mock.edge), F.mock);
  /* C1 + C7: one hover line through both panes and the border between them, the value chip on the pane under the pointer
     (its right axis), the date chip on the lower pane's axis, the close's title on the hovered day */
  const P2 = W + ' .iw-pane[data-p="2"]', p2 = await p.locator(P2 + ' > svg').boundingBox();
  await p.mouse.move(p2.x + p2.width * .55, p2.y + p2.height * .5); await p.waitForTimeout(250);
  F.hover = await p.evaluate(W => { const s = [1, 2].map(k => document.querySelector(`${W} .iw-pane[data-p="${k}"] > svg`)), R = e => e.getBoundingClientRect();
    const vl = s.map(v => [...v.querySelectorAll('g.axh line')].find(l => l.getAttribute('x1') === l.getAttribute('x2')));
    return { lines:s.map(v => v.querySelectorAll('g.axh line').length), chips:s.map(v => [...v.querySelectorAll('g.axh text.axc')].map(t => t.textContent)),
      dx:vl.every(Boolean) ? +Math.abs(R(vl[0]).left - R(vl[1]).left).toFixed(1) : null, gap:vl.every(Boolean) ? +(R(vl[1]).top - R(vl[0]).bottom).toFixed(1) : null,
      title:document.querySelector(W + ' .iw-pane[data-p="1"] .iw-title')?.textContent || '', tip:!document.querySelector(W + ' .iw-tip').hidden } }, W);
  check(`FA6 hover (${nm}): one line through both panes with no gap, the value chip on the lower pane and the date chip on its axis, the close's title and the tooltip`,
    F.hover.lines[0] === 1 && F.hover.lines[1] === 2 && F.hover.chips[0].length === 0 && F.hover.chips[1].length === 2 && F.hover.chips[1].some(t => /^\d\d \w{3} \d\d$/.test(t)) && F.hover.dx <= 0.6 && Math.abs(F.hover.gap) <= 1 && /^Close [\d,.]+$/.test(F.hover.title) && F.hover.tip, F.hover);
  /* R3 and RF11 in the window: a line pointed spotlights it; a chip clicked locks it (its shadow, no line; its row tr.on with
     the 6 % blue and the 3 px ink ribbon), the lock holds when the pointer leaves, Esc releases it */
  const wspot = () => p.evaluate(W => { const w = document.querySelector(W), lines = [...w.querySelectorAll('path.iw-ln')].map(l => [l.dataset.k, +getComputedStyle(l).strokeOpacity, parseFloat(getComputedStyle(l).strokeWidth)]);
    const ch = [...w.querySelectorAll('.iw-chip')].map(c => { const s = getComputedStyle(c); return [c.dataset.k, +s.opacity, c.classList.contains('lock'), s.boxShadow !== 'none', s.borderTopColor] });
    const row = w.querySelector('tr.r.on'), td = row?.querySelector('td'), cs = td && getComputedStyle(td);
    return { lines, ch, row:row ? [row.dataset.k, cs.backgroundColor, cs.boxShadow] : null } }, W);
  const wb2 = Object.keys(F.win.lineCols)[0];
  if (wb2) {
    const lp = await p.evaluate(([W, b]) => { const l = document.querySelector(`${W} path.iw-ln[data-k="${b}"]`), sv = l.ownerSVGElement.getBoundingClientRect(), pt = l.getPointAtLength(l.getTotalLength() * .4); return { x:sv.left + pt.x, y:sv.top + pt.y } }, [W, wb2]);
    await p.mouse.move(lp.x, lp.y); await p.waitForTimeout(250); F.winSpot = await wspot();
    await p.mouse.move(2, 2); await p.waitForTimeout(200); F.winOff = await wspot();
    check(`R3 window (${nm}): a line pointed spotlights one line (others 15 %), leaving restores`,
      F.winSpot.lines.filter(([, so]) => so === 1).length === 1 && F.winSpot.lines.filter(([, so]) => Math.abs(so - .15) < .01).length === F.winSpot.lines.length - 1 && F.winOff.lines.every(([, so]) => so === 1), { on:F.winSpot.lines, off:F.winOff.lines });
    await p.locator(`${W} .iw-chip[data-k="${wb2}"] b`).click(); await p.mouse.move(2, 2); await p.waitForTimeout(250); F.lock = await wspot();
    await p.keyboard.press('Escape'); await p.waitForTimeout(200); F.unlock = await wspot();
    const lk = F.lock.ch.find(c => c[0] === wb2);
    check(`RF11 window (${nm}): a chip clicked locks its line (the chip's shadow and no line, the others 40 %), its row tr.on (6 % blue, 3 px ink ribbon), kept when the pointer leaves; Esc releases`,
      !!lk && lk[2] && lk[3] && lk[1] === 1 && F.lock.ch.filter(c => c[0] !== wb2).every(c => Math.abs(c[1] - .4) < .01) && F.lock.row?.[0] === wb2 && /rgba\(0, 112, 243, 0\.06\)|color\(srgb 0 0\.439\d* 0\.952\d* \/ 0\.06\)/.test(F.lock.row[1]) && /3px 0px 0px 0px inset|inset 3px/.test(F.lock.row[2])
        && !F.unlock.row && F.unlock.ch.every(c => !c[2] && c[1] === 1), { lock:F.lock, unlock:F.unlock });
  }
  /* C4, C5: the lower pane's value axis (at the right) stretches both ways, a double-click gives it back */
  const yrDrag = async host => { const sb = await p.locator(host + ' > svg').boundingBox(), pl = (await p.evaluate(h => document.querySelector(h).dataset.plot, host)).split(',').map(Number);
    const ticks = () => p.evaluate(h => [...document.querySelectorAll(h + ' > svg text[data-ax=yr]')].map(t => t.textContent).join(' '), host);
    const ax = sb.x + pl[1] + 14, ay = sb.y + (pl[2] + pl[3]) / 2, t0 = await ticks();
    await p.mouse.move(ax, ay); await p.mouse.down(); await p.mouse.move(ax, ay + 60, { steps:8 }); await p.mouse.up(); await glideDone(p); const t1 = await ticks();
    await p.mouse.move(ax, ay); await p.mouse.down(); await p.mouse.move(ax, ay - 140, { steps:8 }); await p.mouse.up(); await glideDone(p); const t2 = await ticks();
    await p.mouse.dblclick(ax, ay); await p.waitForTimeout(150); await glideDone(p); return [t0, t1, t2, await ticks()] };
  F.y = await yrDrag(P2); F.y1 = await yrDrag(W + ' .iw-pane[data-p="1"]');
  check(`FA6 Y axes (${nm}): the right axis of each pane stretches both ways, a double-click gives it back (C4, C5)`,
    F.y[1] !== F.y[0] && F.y[2] !== F.y[1] && F.y[3] === F.y[0] && F.y1[1] !== F.y1[0] && F.y1[3] === F.y1[0], { lines:F.y, close:F.y1 });
  /* C2, C5: a wheel zoom glides to a view of its own (the note, Reset zoom); the chart behind moving leaves it; Reset gives the whole history back */
  const xl = () => p.evaluate(P2 => [...document.querySelectorAll(P2 + ' > svg text[data-ax="x"]')].map(t => t.textContent).join(' '), P2);
  F.x0 = await xl(); await zoomIn(p, P2);
  const zst = () => p.evaluate(W => { const w = document.querySelector(W), rs = w.querySelector('.iw-pane[data-p="1"] > .zrs'); return { reset:!!rs && !rs.hidden, txt:rs?.textContent || '', note:w.querySelector('.iw-znote').textContent, sub:w.querySelector('.fw-sub').textContent } }, W);
  F.zoom = { ...(await zst()), x:await xl() };
  let free = await p.evaluate(W => { const c = document.querySelector('#chart').getBoundingClientRect(), w = document.querySelector(W).getBoundingClientRect(), n = document.querySelector('#chart').__smoothNav;
    const lw = n ? n.chart.priceScale('left').width() : 120, rw = n ? n.chart.priceScale('right').width() : 80;
    for (let fy = .2; fy < .9; fy += .1) for (let fx = .05; fx < .95; fx += .05) { const x = c.left + c.width * fx, y = c.top + c.height * fy;
      if (x < c.left + lw + 6 || x > c.right - rw - 6 || (x > w.left - 4 && x < w.right + 4 && y > w.top - 4 && y < w.bottom + 4)) continue;
      if (document.elementFromPoint(x, y)?.closest('#chart')) return { x, y } } return null }, W);
  /* UD339 (the user 2026-12-17: "A Accept as is"): the chart is still reached above the window; FA6's window is screen wide, so
     a point above it (or none) */
  if (!free) {
    const above = await p.evaluate(W => { const c = document.querySelector('#chart').getBoundingClientRect(), w = document.querySelector(W).getBoundingClientRect(), n = document.querySelector('#chart').__smoothNav;
      const lw = n ? n.chart.priceScale('left').width() : 120, rw = n ? n.chart.priceScale('right').width() : 80, out = [];
      for (let fx = .95; fx > .05; fx -= .05) { const x = c.left + c.width * fx; if (x < c.left + lw + 6 || x > c.right - rw - 6) continue;
        for (let y = Math.min(w.top, c.bottom) - 12; y > c.top + 8; y -= 8) out.push({ x, y, above:true }) } return out }, W);
    for (const q of above.slice(0, 80)) { await p.mouse.move(q.x, q.y); await p.waitForTimeout(120);
      if (await p.evaluate(([x, y]) => { const t = document.elementFromPoint(x, y); return t?.tagName === 'CANVAS' && !!t.closest('#chart') }, [q.x, q.y])) { free = q; break } }
  }
  const rng = () => p.evaluate(() => JSON.stringify(document.querySelector('#chart').__smoothNav?.chart.timeScale().getVisibleLogicalRange() || null));
  F.behind = null;
  if (free) { const r0 = await rng(); await p.mouse.move(free.x, free.y); await p.mouse.wheel(0, -300); await p.waitForTimeout(700); const r1 = await rng();
    await p.mouse.click(free.x, free.y); await p.waitForTimeout(250); await p.mouse.move(2, 2);
    F.behind = { moved:r0 !== r1, open:await p.evaluate(W => !!document.querySelector(W), W), kept:(await zst()).sub === F.zoom.sub } }
  check(`FA6 zoom (${nm}): a wheel zoom gives the window its own view (dates change, a note, Reset zoom on the upper pane) and keeps it while the chart behind moves`,
    F.zoom.reset && F.zoom.txt === 'Reset zoom' && /^Zoomed: /.test(F.zoom.note) && F.zoom.x !== F.x0 && (!F.behind || F.behind.kept), F.zoom);
  if (F.behind) check(`R6 dim (${nm}): the chart behind stays usable through the dim (a wheel moves it) and a click on it leaves the window open`, F.behind.moved && F.behind.open, F.behind);
  await p.locator(W + ' .iw-pane[data-p="1"] > .zrs').click(); await p.waitForTimeout(300); await glideDone(p);
  F.reset = { ...(await zst()), x:await xl() };
  check(`FA6 Reset zoom (${nm}): the whole history again, no note, the button hidden`, !F.reset.reset && !/^Zoomed/.test(F.reset.note) && F.reset.x === F.x0, F.reset);
  /* Alt+B (mockup v11, v13, v14; EXEC-REFINE-23DEC D4, the user: "tidak perlu hasil yang di alt B di zoom in"): a period dragged; the
     view stays, the lines start at the period's first session at exactly 0 and end at its last, the table reads "Pick: …"; Esc
     clears the pick */
  F.xPick0 = await xl();
  await p.mouse.move(p2.x + p2.width * .5, p2.y + p2.height * .5); await p.keyboard.press('Alt+KeyB'); await p.waitForTimeout(150);
  await p.mouse.move(p2.x + p2.width * .35, p2.y + p2.height * .5); await p.mouse.down(); await p.mouse.move(p2.x + p2.width * .5, p2.y + p2.height * .5, { steps:8 }); await p.mouse.move(p2.x + p2.width * .6, p2.y + p2.height * .5, { steps:8 }); await p.mouse.up(); await p.waitForTimeout(400);
  F.pick = await p.evaluate(W => { const w = document.querySelector(W), sv = w.querySelector('.iw-pane[data-p="2"] svg'), pl = w.querySelector('.iw-pane[data-p="2"]').dataset.plot.split(',').map(Number);
    const firsts = [...sv.querySelectorAll('path.iw-ln')].map(l => l.getAttribute('d').match(/^M([\d.]+),([\d.]+)/)).map(m => [+m[1], +m[2]]), z = sv.querySelector('line.iw-zero');
    const band = sv.querySelector('rect.iw-band'), bx = band ? +band.getAttribute('x') + +band.getAttribute('width') : null, lastX = [...sv.querySelectorAll('path.iw-ln')].map(l => +l.getAttribute('d').match(/([\d.]+),[\d.]+$/)[1]);
    return { L:pl[0], bandLeft:band ? +band.getAttribute('x') : null, firsts, zero:z ? +z.getAttribute('y1') : null, bandRight:bx, lastX, scope:w.querySelector('.iw-scope').textContent, clear:!w.querySelector('.iw-clear').hidden } }, W);
  F.pick.same = (await xl()) === F.xPick0;
  await p.mouse.move(2, 2); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  F.pick.after = await p.evaluate(W => ({ scope:document.querySelector(W + ' .iw-scope').textContent, band:!!document.querySelector(W + ' rect.iw-band') }), W);
  check(`FA6 Alt+B (${nm}): the view stays as it was, every line starts at the pick's first session at exactly 0 and ends at the pick's last session, the table reads the pick; Esc clears it`,
    F.pick.firsts.length > 0 && F.pick.firsts.every(([x, y]) => F.pick.same && Math.abs(x - F.pick.bandLeft) <= 0.6 && F.pick.zero !== null && Math.abs(y - F.pick.zero) <= 0.6) && F.pick.lastX.every(x => F.pick.bandRight !== null && Math.abs(x - F.pick.bandRight) <= 0.6)
      && /^Pick: /.test(F.pick.scope) && F.pick.clear && /^View: /.test(F.pick.after.scope) && !F.pick.after.band, F.pick);
  /* C19: the border between the panes drags as a row (a 1 px black line under the pointer), a double-click gives equal heights back */
  const sb = await p.locator(W + ' .iw-split').boundingBox(), hs = () => p.evaluate(W => [1, 2].map(k => document.querySelector(`${W} .iw-pane[data-p="${k}"]`).offsetHeight), W);
  F.split = { h0:await hs() }; await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await p.waitForTimeout(100);
  F.split.line = await p.evaluate(W => { const s = getComputedStyle(document.querySelector(W + ' .iw-split'), '::after'); return [s.backgroundColor, s.height, s.boxShadow] }, W);
  await p.mouse.down(); await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2 + 40, { steps:5 }); await p.mouse.up(); F.split.h1 = await hs();
  await p.mouse.dblclick(sb.x + sb.width / 2, sb.y + sb.height / 2 + 40); await p.waitForTimeout(150); F.split.h2 = await hs(); await p.mouse.move(2, 2);
  check(`FA6 pane border (${nm}, C19): under the pointer a 1 px black line without a shadow; a drag gives the close more height and the lines less; a double-click gives the default back`,
    F.split.line[0] === 'rgb(23, 23, 23)' && F.split.line[1] === '1px' && F.split.line[2] === 'none' && F.split.h1[0] > F.split.h0[0] && F.split.h1[1] < F.split.h0[1] && F.split.h2.join() === F.split.h0.join(), F.split);
  /* C13: a resize draws the panes again at the new width */
  const wbox = await p.locator(W).boundingBox(), grip = await p.locator(W + ' .fw-grip').boundingBox();
  await p.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2); await p.mouse.down(); await p.mouse.move(grip.x - 140, grip.y - 60, { steps:6 }); await p.mouse.up(); await p.waitForTimeout(500);
  F.resized = { ...(await geo()), w:Math.round((await p.locator(W).boundingBox()).width) };
  check(`FA6 after a resize (${nm}): the panes at the chart's new width`, F.resized.w !== Math.round(wbox.width) && F.resized.widths.every(x => Math.abs(x) <= 1), F.resized);
  await p.screenshot({ path:`${SP}/look11_refine_inv_${nm}.png`, clip:await p.locator(W).boundingBox() });
  /* UD427 A: each end badge's text is its fill's higher-contrast one (white or the ink #171717; under 4.5:1 only on the
     palette colour asked, #d6409f); the first line turned Domestic (its Both/F/D list) ends in a light shade with the ink.
     Read as drawn: the computed fills (ERRORS M890: the window's `.iw-svg text` rule beat the text's fill attribute, so an
     attribute read here said white or ink while every badge drew grey #8f8f8f) and the pixels of the lines' pane */
  const ends = () => p.evaluate(W => { const hex = c => '#' + c.match(/\d+/g).slice(0, 3).map(v => (+v).toString(16).padStart(2, '0')).join('');
    return [...document.querySelectorAll(W + ' .iw-end')].map(g => [g.dataset.k, hex(getComputedStyle(g.querySelector('rect')).fill), hex(getComputedStyle(g.querySelector('text')).fill)]) }, W);
  const endOk = e => e.length > 0 && e.every(([, f, t]) => t === idealInk(f) && (wcagRatio(f, t) >= 4.5 || f.toLowerCase() === '#d6409f'));
  await p.mouse.move(2, 2); await p.waitForTimeout(300);                  // no line pointed (C16 fades the others' badges)
  F.ends0 = await ends();
  const k0 = Object.keys(F.win.cols)[0];
  await p.evaluate(([W, k]) => document.querySelector(`${W} .iw-chip[data-k="${k}"] .iw-side`).click(), [W, k0]); await p.waitForTimeout(250);
  await p.evaluate(() => document.querySelector('.iw-pside [data-s="D"]')?.click()); await p.waitForTimeout(700);
  await p.mouse.move(2, 2); await p.waitForTimeout(300);
  F.ends1 = await ends();
  F.endTones = await boxTones(p, await p.evaluate(W => { const hex = c => '#' + c.match(/\d+/g).slice(0, 3).map(v => (+v).toString(16).padStart(2, '0')).join('');
    return [...document.querySelectorAll(W + ' .iw-end rect')].map(r => { const q = r.getBoundingClientRect(); return { hex:hex(getComputedStyle(r).fill), x:q.left, y:q.top, width:q.width, height:q.height } }) }, W));
  const dEnd = F.ends1.find(([k]) => k === `${k0}·D`);
  check(`UD427 A FA6 window (${nm}): each end badge's text is white on a dark fill and the ink on a light one (the higher contrast, 4.5:1 or more but the colour asked), as computed and in the pixels; a Domestic line's badge a light shade with the ink`,
    endOk(F.ends0) && endOk(F.ends1) && !!dEnd && dEnd[2] === '#171717' && wcagRatio(dEnd[1], '#171717') >= 4.5
      && F.endTones.length === F.ends1.length && F.endTones.every(t => toneOk(t.hex, t)), { before:F.ends0, domestic:F.ends1, tones:F.endTones });
  await p.screenshot({ path:`${SP}/look11_ud427_window_${nm}.png`, clip:await p.locator(W + ' .iw-pane[data-p="2"]').boundingBox() }).catch(() => {});
  await p.evaluate(([W, k]) => document.querySelector(`${W} .iw-chip[data-k="${k}·D"] .iw-side`)?.click(), [W, k0]); await p.waitForTimeout(250);
  await p.evaluate(() => document.querySelector('.iw-pside [data-s="B"]')?.click()); await p.waitForTimeout(700);
  /* R4: a line taken off in the window (its red ×): every other line keeps its colour; the panel's list is its own */
  const bOff = Object.keys(F.win.cols)[1];
  if (bOff) { await p.evaluate(([W, b]) => document.querySelector(`${W} .iw-chip[data-k="${b}"] .iw-x`).click(), [W, bOff]); await p.waitForTimeout(600);
    const after = await geo();
    F.removed = { b:bOff, before:F.win.cols, after:after.cols };
    check(`R4 a line taken off (${nm}): the others keep their colours`, !(bOff in after.cols) && Object.keys(after.cols).every(k => !(k in F.win.cols) || after.cols[k] === F.win.cols[k]), F.removed) }
  /* R6 with two windows and a pinned one: still one dim under both; none after the last closes (the Institutional vs Retail
     window pinned: the Broker inventory window has no pin since UD442 B) */
  await p.evaluate(() => document.querySelector('.st[data-sec="ir"] .st-pop')?.click()); await p.waitForTimeout(700);
  await p.evaluate(() => document.querySelector('.fw[data-win="ir"] [data-act=pin]').click()); await p.waitForTimeout(150);
  F.two = await p.evaluate(() => { const d = document.querySelectorAll('.fw-dim'), z = +getComputedStyle(d[0] || document.body).zIndex; return { n:d.length, wins:[...document.querySelectorAll('.fw')].map(w => +getComputedStyle(w).zIndex), dz:z, pinned:[...document.querySelectorAll('.fw.pinned')].map(w => w.dataset.win) } });
  F.irHead = await headOf(p, 'ir');
  for (const id of ['inv', 'ir']) await p.evaluate(id => document.querySelector(`.fw[data-win="${id}"] [data-act=close]`)?.click(), id);
  await p.waitForTimeout(200); F.gone = await p.evaluate(() => document.querySelectorAll('.fw-dim').length);
  check(`R6 dim (${nm}): one layer under two windows (one pinned), none once both are closed`, F.two.n === 1 && F.two.wins.length === 2 && F.two.wins.every(z => z > F.two.dz) && F.two.pinned.join() === 'ir' && F.gone === 0, { two:F.two, gone:F.gone });
  /* UD442 B (the user 2026-12-18, "B"; the head of the final mockup, verification/broker_inventory_window/): the Broker
     inventory window's head has the mockup's two buttons, Pop in (its ⤢, the design system's expand icon) and Close, 16 px
     with a 1.6 stroke, and no pin: a pin kept from before does not pin it. Each icon in the middle of its button
     (UI_TABLES_LAYOUT L8: the drawing's box with half its stroke, and its pixels), at rest and hovered; the buttons on the
     head's middle line. Pop in puts the window back into the right panel. Every other window keeps its own head: Broker
     summary its copy tool, pin, "Back to panel" and close at 14 px; Institutional vs Retail pin and close. */
  await p.evaluate(() => localStorage.setItem('ml.win.inv', JSON.stringify({ x:40, y:40, w:900, h:600, pin:true })));
  await p.evaluate(() => document.querySelector('.st[data-sec="inv"] .st-pop').click()); await p.waitForTimeout(900);
  F.head = await headOf(p, 'inv'); F.headInk = {};
  for (const act of ['dock', 'close']) {
    const sel = `.fw[data-win="inv"] .fw-head [data-act="${act}"]`;
    F.headInk[act] = { rest:await iconInk(p, sel) };
    await p.hover(sel); await p.waitForTimeout(200);
    F.headInk[act].hover = await iconInk(p, sel); F.headInk[act].hoverGeo = (await headOf(p, 'inv')).buttons.find(x => x.act === act);
    F.headInk[act].fill = await p.evaluate(sel => getComputedStyle(document.querySelector(sel)).backgroundColor, sel);
  }
  await p.mouse.move(2, 2);
  const inMid = x => !!x && Math.abs(x.dx) <= 1 && Math.abs(x.dy) <= 1;
  check(`UD442 B FA6 head (${nm}): Pop in and Close only (no pin; a pin kept from before does not pin it), 16 px icons with a 1.6 stroke, Pop in the expand icon; each icon in the middle of its button at rest and hovered (drawing and pixels within 1 px), the buttons on the head's middle line`,
    !!F.head && !F.head.pinned && F.head.buttons.map(x => x.act).join() === 'dock,close' && F.head.buttons.map(x => x.title).join() === 'Pop in,Close'
      && F.head.buttons.every(x => x.svg?.join() === '16,16' && x.stroke === 1.6 && inMid(x) && Math.abs(x.mid) <= 0.5) && F.head.buttons[0].d === 'M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5L9 7M2.5 13.5L7 9'
      && ['dock', 'close'].every(a => inMid(F.headInk[a].rest) && inMid(F.headInk[a].hover) && inMid(F.headInk[a].hoverGeo) && !/rgba\(0, 0, 0, 0\)|transparent/.test(F.headInk[a].fill)), { head:F.head, ink:F.headInk });
  await p.screenshot({ path:`${SP}/look11_ud442_head_${nm}.png`, clip:await p.locator('.fw[data-win="inv"] .fw-head').boundingBox() }).catch(() => {});
  /* Pop in: the window goes back into the right panel (the panel's section shown and marked) */
  await p.click('.fw[data-win="inv"] .fw-head [data-act="dock"]'); await p.waitForTimeout(250);
  F.popin = await p.evaluate(() => { const s = document.querySelector('.st[data-sec="inv"]'), r = s.getBoundingClientRect();
    return { win:!!document.querySelector('.fw[data-win="inv"]'), flash:s.classList.contains('st-flash'), open:!s.classList.contains('collapsed'), panel:!document.querySelector('#workspace')?.classList.contains('right-collapsed'),
      inView:r.bottom > 0 && r.top < innerHeight, dim:document.querySelectorAll('.fw-dim').length } });
  check(`UD442 B Pop in (${nm}): the window closes and its section in the right panel is open, in view and marked`, !F.popin.win && F.popin.flash && F.popin.open && F.popin.panel && F.popin.inView && F.popin.dim === 0, F.popin);
  await p.evaluate(() => document.querySelector('.st[data-sec="bs"] .st-pop')?.click()); await p.waitForTimeout(700);
  F.bsHead = await headOf(p, 'bs');
  check(`UD442 B other windows (${nm}): Broker summary keeps its copy tool, pin, "Back to panel" and close at 14 px; Institutional vs Retail its pin and close`,
    F.bsHead?.buttons.map(x => x.act).join() === 'csv,pin,dock,close' && F.bsHead.buttons.find(x => x.act === 'dock')?.title === 'Back to panel'
      && F.bsHead.buttons.filter(x => x.act !== 'csv').every(x => x.svg?.join() === '14,14') && F.irHead?.buttons.map(x => x.act).join() === 'pin,close', { bs:F.bsHead, ir:F.irHead });
  await p.evaluate(() => document.querySelector('.fw[data-win="bs"] [data-act=close]')?.click());
  R['refine_' + nm] = F;
  await ctx.close();
}
/* FUTURE_PLAN EDGE-ALGO-FLOW (lab; the user 2026-12-15: "EDGE algo boxnya taro di sebelah kiri Board All", "ini seharusnya
   tidak boleh berwarna biru"): the EDGE algo button, its pop, its lines and the Members window, measured. Runs on a lab build
   (TERMINAL_BUILD naming one) with the stand-in's EDGE algo parts in DATA (algo_BBRI_recent.json and _older.json, the
   publisher's documents: serve.mjs answers them to /bundle {"algo": true}); the public build has no button and says so in R.
   - the button stands directly left of Board, one line, the Flow filters' grey border (never blue); open, its border goes and
     the soft shadow takes its place; "On · 3" in ink and bold;
   - the pop is whole inside the window, its switch's knob in the middle of its track, each line's name on one line, its
     checkboxes in ink;
   - on: the three lines drawn on their own scale from the first candle in view (a view change sums again from the new first
     candle), the Default line thin grey, each legend value whole inside the legend at the pointer and moving with it;
   - the Members window whole inside the window, its tabs counting their rows, no x or + in a row, equal column gaps and
     whole rows (UI_TABLES_LAYOUT.md T1, T2), again after a resize;
   - a stock whose newest pick is not ok (the stand-in JECX: 103 sessions) says "Not available" with its reason, its switch off;
   - A4, A6, A7 (UD309, the user 2026-12-16): the pop lists seven choices; ticked, "On · 6", each mark on the Flow Timeline
     in its own shape and colour (one per episode or valley, on a candle with broker data), A6's members' cost as dots on the
     price chart's own scale (one per marked session), every legend value whole inside the legend; the Members window adds
     one tab per mark that is on (a list of choices when the tabs do not fit the window, never a tab cut), each tab counting
     its rows or saying why there is none, nothing cut, no sideways scroll, the list ending on a whole row; with a stock that
     has a correlation break (the stand-in serves BUMI's parts) its square and its row (z -2 or less, the last 20 sessions'
     Corr. below 0). */
const blue = c => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(c || ''); return !!m && (m[4] === undefined || +m[4] > 0) && +m[3] > +m[1] + 40 && +m[3] > +m[2] + 20 };
for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['d1152', { viewport:{ width:1152, height:800 } }], ['phone', devices['iPhone 13']]]) {
  /* a low window (a phone) opens with the Flow Timeline folded (UD496): this block reads it open, the reader's own choice kept */
  const ctx = await b.newContext(opt), openFlow = c => c.addInitScript(() => localStorage.setItem('ml.flow.collapsed', '0')); await openFlow(ctx);
  let p = await ctx.newPage(); p.on('pageerror', e => errs.push('edge algo ' + nm + ' ' + e.message));
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  if (!await p.evaluate(() => !!document.querySelector('#flEdge'))) { R['edge_algo_' + nm] = 'not in this build (public)'; await ctx.close(); continue }
  const hasData = await p.waitForFunction(() => document.querySelector('#flowChart').__edgeAlgo?.state().data, null, { timeout:15000 }).then(() => true, () => false);
  if (!hasData) { R['edge_algo_' + nm] = 'no stand-in EDGE algo parts in DATA (algo_BBRI_recent.json)'; check(`EDGE algo (${nm}, lab): the stand-in parts are in DATA`, false, 'missing'); await ctx.close(); continue }
  const E = {};
  await p.locator('#flEdge .fl-btn').scrollIntoViewIfNeeded();
  const btnState = () => p.evaluate(() => { const h = document.querySelector('#flEdge'), bt = h.querySelector('.fl-btn'), v = h.querySelector('.fl-v'), cs = getComputedStyle(bt), vs = getComputedStyle(v);
    const bo = document.querySelector('#flBoard .fl-btn'), r = bt.getBoundingClientRect(), rb = bo.getBoundingClientRect();
    return { next:h.nextElementSibling?.id, text:v.textContent, oneLine:r.height <= 30.5 && v.scrollWidth <= v.clientWidth + 1, border:cs.borderTopColor, boardBorder:getComputedStyle(bo).borderTopColor,
      shadow:cs.boxShadow, outline:cs.outlineStyle === 'none' ? 'none' : cs.outlineColor, color:vs.color, weight:+vs.fontWeight,
      leftOf:Math.abs(r.top - rb.top) <= 1 ? r.right <= rb.left + 0.5 : r.bottom <= rb.top + 0.5, expanded:bt.getAttribute('aria-expanded') } });
  E.closed = await btnState();
  check(`EDGE algo button (${nm}, lab): directly left of Board, one line, the filters' grey border, not blue, "Off"`,
    E.closed.next === 'flBoard' && E.closed.leftOf && E.closed.oneLine && E.closed.border === E.closed.boardBorder && !blue(E.closed.border) && !blue(E.closed.color) && E.closed.text === 'Off', E.closed);
  await p.click('#flEdge .fl-btn'); await p.waitForTimeout(250);
  E.open = await btnState();
  E.pop = await p.evaluate(() => { const pop = document.querySelector('.ea-pop'), r = pop.getBoundingClientRect(), t = pop.querySelector('.ea-tg .track').getBoundingClientRect(), k = pop.querySelector('.ea-tg .thumb').getBoundingClientRect();
    const names = [...pop.querySelectorAll('.ea-name')].map(n => ({ t:n.textContent, h:n.getBoundingClientRect().height, lh:parseFloat(getComputedStyle(n).lineHeight) || 17 }));
    const outside = [...pop.querySelectorAll('*')].filter(e => { const x = e.getBoundingClientRect(); return x.width && (x.left < r.left - 0.5 || x.right > r.right + 0.5) }).length;
    return { box:[r.left, r.top, r.right, r.bottom].map(Math.round), vw:innerWidth, vh:innerHeight, knob:+((k.top + k.height / 2) - (t.top + t.height / 2)).toFixed(2),
      names, outside, checks:[...pop.querySelectorAll('input[data-o]')].map(c => getComputedStyle(c).accentColor) } });
  check(`EDGE algo pop (${nm}, lab): open, the button's border goes and the soft shadow comes (not blue); the pop whole inside the window, the switch's knob centred, each name on one line, checkboxes in ink`,
    E.open.expanded === 'true' && /rgba\(0, 0, 0, 0\)|transparent/.test(E.open.border) && E.open.shadow !== 'none' && (E.open.outline === 'none' || !blue(E.open.outline))
      && E.pop.box[0] >= 0 && E.pop.box[1] >= 0 && E.pop.box[2] <= E.pop.vw && E.pop.box[3] <= E.pop.vh && Math.abs(E.pop.knob) <= 0.5 && E.pop.outside === 0
      && E.pop.names.length === 7 && E.pop.names.every(n => n.h <= n.lh * 1.4) && E.pop.checks.every(c => !blue(c)), { open:E.open, pop:E.pop });
  await p.screenshot({ path:`${SP}/look11_edgealgo_${nm}_pop.png` });
  await p.click('.ea-tg'); await p.waitForTimeout(700);
  E.on = await btnState();
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  await p.locator('#flowChart').scrollIntoViewIfNeeded();
  /* ERRORS M1411 (B5-F14; the user 2026-12-25: "Legenda bisa dilipat"): on a phone the list starts folded into one row and a press
     opens it; a desktop has no fold. The rest of this block reads the open list */
  const foldNow = () => p.evaluate(() => { const f = document.querySelector('.ea-fold'), q = f?.getBoundingClientRect(), lg = document.querySelector('#flowBody .flow-legend').getBoundingClientRect(), fc = document.querySelector('#flowChart').getBoundingClientRect();
    return { shown:!!q?.width, open:f?.getAttribute('aria-expanded'), text:f?.textContent.trim(), marks:f?.querySelectorAll('.ea-marks i').length, items:[...document.querySelectorAll('.ea-leg')].filter(x => x.offsetParent).length,
      legend:Math.round(lg.height), plot:Math.round(fc.bottom - lg.bottom), inside:!q?.width || q.left >= lg.left - 0.5 && q.right <= lg.right + 0.5 && q.bottom <= lg.bottom + 0.5 } });
  E.fold = await foldNow();
  if (E.fold.shown) { await p.click('.ea-fold'); await p.waitForTimeout(250); E.unfold = await foldNow(); await p.evaluate(() => document.querySelector('#flowChart').scrollIntoView({ block:'end' })); await p.waitForTimeout(250) }   // the open list made the chart taller: its plot in view again
  check(`EDGE algo legend's fold (${nm}, lab): on a phone one row with the lines' marks and their count, the plot at least as tall as the legend's lower half allows; a press opens the list; none on a desktop`,
    nm === 'phone' ? E.fold.shown && E.fold.open === 'false' && E.fold.text === '3 lines' && E.fold.marks === 3 && E.fold.items === 0 && E.fold.inside && E.unfold.open === 'true' && E.unfold.items === 3 && E.unfold.legend > E.fold.legend
      : !E.fold.shown && E.fold.items === 3, { fold:E.fold, unfold:E.unfold });
  // a series' data() holds its points only: the first point's candle is read from its time (__edgeAlgo.timeOf, the page's candles)
  const lines = () => p.evaluate(() => { const a = document.querySelector('#flowChart').__edgeAlgo, st = a.state(), times = [];
    for (let i = 0; a.timeOf(i) !== undefined; i++) times.push(a.timeOf(i));
    const pts = s => s.data().filter(d => d.value !== undefined).map(d => times.indexOf(d.time));
    const lg = document.querySelector('#flowBody .flow-legend').getBoundingClientRect(), fc = document.querySelector('#flowChart').getBoundingClientRect();
    const items = [...document.querySelectorAll('.ea-leg, .ea-mem')].map(e => { const r = e.getBoundingClientRect(); return { t:e.textContent, whole:[...e.querySelectorAll('b, .ea-ln')].every(x => x.scrollWidth <= x.clientWidth + 1),
      inside:r.left >= lg.left - 0.5 && r.right <= lg.right + 0.5 && r.top >= lg.top - 0.5 && r.bottom <= lg.bottom + 0.5 } });
    const range = document.querySelector('#chart').__smoothNav?.chart.timeScale().getVisibleLogicalRange();
    return { start:st.start, first:Math.max(0, Math.ceil(range?.from ?? 0)), fol:pts(a.series.fol), exp:pts(a.series.exp), visible:[a.series.fol.options().visible, a.series.abs.options().visible, a.series.exp.options().visible],
      scale:a.series.fol.options().priceScaleId, cum:[a.cumLine.options().color, a.cumLine.options().lineWidth], items, legendIn:lg.left >= fc.left - 0.5 && lg.right <= fc.right + 0.5 } });
  E.lines = await lines();
  check(`EDGE algo on (${nm}, lab): "On · 3" in ink and bold; Followers and Price-explained drawn on their own scale from the first candle in view, Absorbers off; the Default line thin grey; the legend's values whole and inside it`,
    /^On · 3$/.test(E.on.text) && !blue(E.on.color) && E.on.weight >= 600 && E.lines.visible.join() === 'true,false,true' && E.lines.scale === 'edge'
      && E.lines.fol.length > 20 && E.lines.fol[0] >= E.lines.first && E.lines.start === E.lines.first && E.lines.cum.join() === '#a3a3a3,1'
      && E.lines.items.length === 4 && E.lines.items.every(i => i.whole && i.inside) && E.lines.legendIn, { on:E.on, lines:{ ...E.lines, fol:E.lines.fol.length, exp:E.lines.exp.length } });
  await p.screenshot({ path:`${SP}/look11_edgealgo_${nm}_on.png` });
  /* the pointer: each value is the line's at the candle under it */
  const fb = await p.locator('#flowChart').boundingBox(), leg = () => p.evaluate(() => document.querySelector('.ea-leg[data-o="fol"] .ea-v')?.textContent);
  await p.mouse.move(fb.x + fb.width * .45, fb.y + fb.height * .7); await p.waitForTimeout(200); const v1 = await leg();
  await p.mouse.move(fb.x + fb.width * .8, fb.y + fb.height * .7); await p.waitForTimeout(200); const v2 = await leg();
  E.hover = [v1, v2];
  check(`EDGE algo legend (${nm}, lab): the Followers value follows the pointer (two candles, two rupiah figures)`, /^[−]?Rp [\d.,]+[TBMK]?$/.test(v1 || '') && /^[−]?Rp [\d.,]+[TBMK]?$/.test(v2 || '') && v1 !== v2, E.hover);
  /* a view change: summed again from the new first candle in view (the main chart's range moved by 40 candles) */
  await p.evaluate(() => { const ts = document.querySelector('#chart').__smoothNav.chart.timeScale(), r = ts.getVisibleLogicalRange(); ts.setVisibleLogicalRange({ from:r.from - 40, to:r.to - 40 }) }); await p.waitForTimeout(600);
  E.moved = await lines();
  check(`EDGE algo view change (${nm}, lab): the lines start again on the new first candle in view`, E.moved.start === E.moved.first && E.moved.first !== E.lines.first && E.moved.fol[0] >= E.moved.first, { before:E.lines.first, after:E.moved.first, start:E.moved.start });
  /* the Members window */
  await p.mouse.move(2, 2);
  await p.locator('.ea-mem').click(); await p.waitForTimeout(600);
  const W = '.fw[data-win="edgeAlgo"]';
  const win = () => p.evaluate(W => { const w = document.querySelector(W), r = w.getBoundingClientRect(), tabs = [...w.querySelectorAll('[data-tab]')];
    const on = w.querySelector('[data-tab].active'), cs = getComputedStyle(on);
    return { box:[r.left, r.top, r.right, r.bottom].map(Math.round), vw:innerWidth, vh:innerHeight, tabs:tabs.map(t => t.textContent), active:on.textContent, activeColor:cs.color, activeBorder:cs.borderTopColor,
      rows:w.querySelectorAll('.ea-t tbody tr').length, buttons:w.querySelectorAll('.ea-t tbody button').length, empty:w.querySelector('.ea-empty')?.textContent || null,
      cut:[...w.querySelectorAll('.ea-t td:not(.ea-nm), .ea-t th')].filter(c => c.scrollWidth > c.clientWidth + 1).length, sideways:(w.querySelector('.pw-scroll')?.scrollWidth || 0) > (w.querySelector('.pw-scroll')?.clientWidth || 0) + 1 } }, W);
  E.win = { ...(await win()), t:await UDT(p, W + ' .ea-t') };
  const count = t => +((t || '').match(/(\d+)$/) || [0, -1])[1];
  check(`EDGE algo Members (${nm}, lab): the window whole inside the window, Followers active (not blue), its count its rows, no x or + in a row, nothing cut, no sideways scroll, equal gaps and whole rows`,
    E.win.box[0] >= 0 && E.win.box[1] >= 0 && E.win.box[2] <= E.win.vw && E.win.box[3] <= E.win.vh && /^Followers \d+$/.test(E.win.active) && !blue(E.win.activeColor) && !blue(E.win.activeBorder)
      && count(E.win.active) === E.win.rows && E.win.buttons === 0 && E.win.cut === 0 && !E.win.sideways && E.win.t.length === 1 && E.win.t.every(t => Math.abs(t.cut) <= 0.6 && t.spread <= 2), E.win);
  await p.screenshot({ path:`${SP}/look11_edgealgo_${nm}_win.png` });
  await p.locator(W + ' [data-tab="A"]').click(); await p.waitForTimeout(250);
  E.abs = { ...(await win()), t:await UDT(p, W + ' .ea-t') };
  await p.locator(W + ' [data-tab="S"]').click(); await p.waitForTimeout(250);
  E.sw = await win();
  check(`EDGE algo Members tabs (${nm}, lab): Absorbers counts its rows (equal gaps, whole rows); Style switch shows its sessions or says why there is none`,
    /^Absorbers \d+$/.test(E.abs.active) && count(E.abs.active) === E.abs.rows && E.abs.t.every(t => Math.abs(t.cut) <= 0.6 && t.spread <= 2) && /^Style switch \d+$/.test(E.sw.active)
      && (count(E.sw.active) === 0 ? !!E.sw.empty : E.sw.rows === count(E.sw.active)), { abs:E.abs, sw:E.sw });
  /* a resize: the rows are whole again */
  await p.locator(W + ' [data-tab="F"]').click(); await p.waitForTimeout(200);
  const grip = await p.locator(W + ' .fw-grip').boundingBox();
  if (grip) { await p.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2); await p.mouse.down(); await p.mouse.move(grip.x - 60, grip.y - 70, { steps:5 }); await p.mouse.up(); await p.waitForTimeout(500) }
  E.resized = { ...(await win()), t:await UDT(p, W + ' .ea-t') };
  check(`EDGE algo Members after a resize (${nm}, lab): whole rows and equal gaps again, nothing cut`, !!grip && E.resized.cut === 0 && E.resized.t.every(t => Math.abs(t.cut) <= 0.6 && t.spread <= 2), E.resized);
  /* A4, A6, A7 (UD309): ticked in the pop; their marks, A6's cost on the price chart, the legend, the window's new tabs */
  const markCheck = async (tag, want) => {
    await p.locator('#flEdge .fl-btn').scrollIntoViewIfNeeded(); await p.click('#flEdge .fl-btn'); await p.waitForTimeout(250);
    for (const k of ['brk', 'und', 'val']) if (!await p.isChecked(`.ea-pop input[data-o="${k}"]`)) { await p.click(`.ea-pop input[data-o="${k}"]`); await p.waitForTimeout(120) }
    await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.locator('#flowChart').scrollIntoViewIfNeeded();
    if (await p.evaluate(() => { const f = document.querySelector('.ea-fold'); return !!f?.offsetParent && f.getAttribute('aria-expanded') === 'false' })) { await p.click('.ea-fold'); await p.waitForTimeout(250) }
    const M = await p.evaluate(() => { const a = document.querySelector('#flowChart').__edgeAlgo, st = a.state(), d = st.data, mk = a.markers(), times = [];
      for (let i = 0; a.timeOf(i) !== undefined; i++) times.push(a.timeOf(i));
      const kinds = [...new Set(mk.map(m => m.shape + ' ' + m.color))].sort(), cost = a.series.cost.data().filter(x => x.value !== undefined);
      const lg = document.querySelector('#flowBody .flow-legend').getBoundingClientRect(), fc = document.querySelector('#flowChart').getBoundingClientRect();
      const items = [...document.querySelectorAll('.ea-leg, .ea-mem')].map(e => { const r = e.getBoundingClientRect(); return { t:e.textContent, whole:[...e.querySelectorAll('b, .ea-ln')].every(x => x.scrollWidth <= x.clientWidth + 1),
        inside:r.left >= lg.left - 0.5 && r.right <= lg.right + 0.5 && r.top >= lg.top - 0.5 && r.bottom <= lg.bottom + 0.5 } });
      const marked = k => d.days.d.filter((x, i) => d.days[k][i] && times.includes(x)).length;
      return { text:document.querySelector('#flEdge .fl-v').textContent, kinds, markers:mk.length, sorted:mk.every((m, i) => !i || m.time >= mk[i - 1].time),
        cost:cost.length, costScale:a.series.cost.options().priceScaleId, costVisible:a.series.cost.options().visible, uMarked:marked('um'), bMarked:marked('bm'), vMarked:marked('vm'),
        items, legendIn:lg.left >= fc.left - 0.5 && lg.right <= fc.right + 0.5 } });
    const kindsWanted = [...(M.bMarked ? ['square #17348c'] : []), ...(M.uMarked ? ['square #f5a623'] : []), ...(M.vMarked ? ['circle #0070f3'] : [])];
    check(`EDGE algo A4, A6, A7 on (${nm}${tag}, lab): "On · 6"; each mark that has sessions drawn in its own shape and colour, in time order; A6's cost one dot per marked session on the price chart's scale; seven legend items whole inside the legend`,
      M.text === 'On · 6' && kindsWanted.every(k => M.kinds.includes(k)) && M.sorted && M.costVisible && M.costScale === 'left' && M.cost === M.uMarked
        && M.items.length === 7 && M.items.every(i => i.whole && i.inside) && M.legendIn && (!want || M.kinds.includes(want)), M);
    await p.screenshot({ path:`${SP}/look11_edgealgo_${nm}${tag}_a467.png` });
    if (!await p.evaluate(W => !!document.querySelector(W), W)) { await p.mouse.move(2, 2); await p.locator('.ea-mem').click(); await p.waitForTimeout(500) }
    const tabsNow = () => p.evaluate(W => { const w = document.querySelector(W), ctl = w.querySelector('.ea-ctl'), seg = ctl.querySelector('.seg'), grp = ctl.querySelector('.ea-grp');
      const c = ctl.getBoundingClientRect(), x = (seg || grp).getBoundingClientRect();
      return { seg:seg ? [...seg.querySelectorAll('[data-tab]')].map(t => t.dataset.tab) : null, grp:grp ? [...grp.options].map(o => o.value) : null,
        whole:x.left >= c.left - 0.5 && x.right <= c.right + 0.5, overflow:seg ? seg.scrollWidth > seg.clientWidth + 1 : false } }, W);
    const T = await tabsNow(), out = { tabs:T };
    for (const t of ['B', 'U', 'V']) {
      if (T.grp) await p.selectOption(W + ' .ea-grp', t); else await p.click(`${W} [data-tab="${t}"]`);
      await p.waitForTimeout(300);
      out[t] = await p.evaluate(([W, t]) => { const w = document.querySelector(W), r = w.getBoundingClientRect(), sel = w.querySelector('.ea-grp');
        const label = sel ? sel.selectedOptions[0].textContent : w.querySelector('[data-tab].active')?.textContent;
        return { label, box:[r.left, r.top, r.right, r.bottom].map(Math.round), vw:innerWidth, vh:innerHeight, rows:w.querySelectorAll('.ea-t tbody tr').length, empty:w.querySelector('.ea-empty')?.textContent || null,
          cut:[...w.querySelectorAll('.ea-t th, .ea-t td')].filter(c => c.scrollWidth > c.clientWidth + 1).length, sideways:(w.querySelector('.pw-scroll')?.scrollWidth || 0) > (w.querySelector('.pw-scroll')?.clientWidth || 0) + 1,
          pick:!!w.querySelector('.ea-pick'), z:t === 'B' ? [...w.querySelectorAll('.ea-t tbody tr')].map(x => [x.cells[1].textContent, x.cells[3].textContent]) : null } }, [W, t]);
      out[t].t = out[t].rows ? await UDT(p, W + ' .ea-t') : [];
      if (t === 'U') await p.screenshot({ path:`${SP}/look11_edgealgo_${nm}${tag}_win_U.png` });
    }
    const okTab = x => x.box[0] >= 0 && x.box[1] >= 0 && x.box[2] <= x.vw && x.box[3] <= x.vh && x.cut === 0 && !x.sideways && !x.pick
      && (count(x.label) === 0 ? !!x.empty : x.rows === count(x.label)) && x.t.every(t => Math.abs(t.cut) <= 0.6);
    check(`EDGE algo Members, A4, A6, A7 (${nm}${tag}, lab): one tab per mark that is on (F A B S U V), the tabs whole or a list of choices, each tab counting its rows or saying why there is none, the pick's list only on the members' tabs, nothing cut, no sideways scroll, whole rows`,
      (T.seg || T.grp).join() === 'F,A,B,S,U,V' && T.whole && !T.overflow && ['B', 'U', 'V'].every(t => okTab(out[t]))
        && (!want || (out.B.rows > 0 && out.B.z.every(([r20, z]) => /^−/.test(r20) && parseFloat(z.replace('−', '-')) <= -2))), out);
    R['edge_algo_a467_' + nm + tag] = { M, out };
  };
  await markCheck('', null);
  R['edge_algo_' + nm] = E;
  await ctx.close();
  /* a stock with a correlation break (A4): the stand-in serves BUMI's parts on the chart's dates */
  ALGO.as = 'BUMI';
  {
    const c3 = await b.newContext(opt); await openFlow(c3); const p3 = await c3.newPage(); p3.on('pageerror', e => errs.push('edge algo A4 ' + nm + ' ' + e.message));
    await p3.goto(origin + '/terminal-app/'); await p3.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 });
    await p3.waitForFunction(() => document.querySelector('#flowChart').__edgeAlgo?.state().data, null, { timeout:15000 });
    await p3.locator('#flEdge .fl-btn').scrollIntoViewIfNeeded(); await p3.click('#flEdge .fl-btn'); await p3.waitForTimeout(250); await p3.click('.ea-tg'); await p3.waitForTimeout(300);
    await p3.keyboard.press('Escape'); await p3.waitForTimeout(200);
    /* the whole history in view (the break is in February 2025) */
    await p3.evaluate(() => { const ts = document.querySelector('#chart').__smoothNav.chart.timeScale(); ts.setVisibleLogicalRange({ from:0, to:ts.getVisibleLogicalRange().to }) }); await p3.waitForTimeout(500);
    const pSave = p; p = p3; await markCheck('_a4', 'square #17348c'); p = pSave;
    await c3.close();
  }
  ALGO.as = null;
  /* a stock whose newest pick is not ok: the reason on the button and in the pop, the switch off and disabled */
  ALGO.as = 'JECX';
  const c2 = await b.newContext(opt); await openFlow(c2); const q = await c2.newPage(); q.on('pageerror', e => errs.push('edge algo na ' + nm + ' ' + e.message));
  await q.goto(origin + '/terminal-app/'); await q.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 });
  await q.waitForFunction(() => document.querySelector('#flowChart').__edgeAlgo?.state().data, null, { timeout:15000 }).catch(() => {});
  await q.locator('#flEdge .fl-btn').scrollIntoViewIfNeeded(); await q.click('#flEdge .fl-btn'); await q.waitForTimeout(250);
  const NA = await q.evaluate(() => ({ text:document.querySelector('#flEdge .fl-v').textContent, title:document.querySelector('#flEdge .fl-btn').title, why:document.querySelector('.ea-why').textContent,
    hidden:document.querySelector('.ea-why').hidden, sw:[document.querySelector('#eaOn').checked, document.querySelector('#eaOn').disabled], members:document.querySelector('.ea-act [data-act="members"]').disabled }));
  ALGO.as = null;
  check(`EDGE algo not available (${nm}, lab): "Not available" with its reason on the button and in the pop, the switch off and disabled`,
    NA.text === 'Not available' && /120 sessions/.test(NA.title) && NA.why === NA.title && !NA.hidden && NA.sw.join() === 'false,true' && NA.members, NA);
  await q.screenshot({ path:`${SP}/look11_edgealgo_${nm}_na.png` });
  R['edge_algo_na_' + nm] = NA;
  await c2.close();
}
/* UD428 B (the user 2026-12-17, the table of UD421-UD432; EXEC-FEATURE-ADD-17DEC FA6, the final mockup's "added as Both"):
   in the Broker inventory window, "+ EDGE pick" EDGE algo Followers and then Absorbers each add up to three members as
   Both lines (the code alone, "Both ▾"), tagged Follower or Absorber, no broker twice (one drawn on any side counts as
   drawn); the menu says so. The lab build with stand-in EDGE algo parts in DATA (as the EDGE algo block above); else it
   says why it did not run. */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('ud428 ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('u')) { sessionStorage.setItem('u', '1'); localStorage.setItem('ml.broker.collapsed', '0') } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 });
  const lab = await p.evaluate(() => !!document.querySelector('#flEdge'));
  const data = lab && await p.waitForFunction(() => document.querySelector('#flowChart').__edgeAlgo?.state().data, null, { timeout:15000 }).then(() => true, () => false);
  if (!lab || !data) R.ud428 = lab ? 'no stand-in EDGE algo parts in DATA (the EDGE algo block says so)' : 'not in this build (public)';
  else {
    await p.waitForFunction(() => document.querySelector('#invBody .inv-plot svg path.inv-ln'), null, { timeout:60000 }).catch(() => {}); await p.waitForTimeout(1200);
    await p.evaluate(() => document.querySelector('.st[data-sec="inv"] .st-pop').click()); await p.waitForSelector('.fw[data-win="inv"] .iw-chip', { timeout:15000 }).catch(() => {});
    const W = '.fw[data-win="inv"]', U = {};
    const chips = () => p.evaluate(W => [...document.querySelectorAll(W + ' .iw-chip')].map(c => ({ k:c.dataset.k, tag:c.querySelector('.iw-tag')?.textContent || '', side:c.querySelector('.iw-side')?.textContent.trim() || '' })), W);
    U.before = await chips();
    for (const k of ['fol', 'abs']) {
      await p.evaluate(W => document.querySelector(W + ' .iw-chips [data-act="edge"]').click(), W); await p.waitForTimeout(300);
      U[k + 'Menu'] = await p.evaluate(k => { const b = document.querySelector(`.iw-pedge [data-e="${k}"]`); return { item:b ? b.querySelector('small')?.textContent : null, off:!!b?.disabled, note:document.querySelector('.iw-pedge .iw-mnote')?.textContent || null } }, k);
      await p.evaluate(k => document.querySelector(`.iw-pedge [data-e="${k}"]`)?.click(), k); await p.waitForTimeout(1200);
      U[k] = await chips(); U[k + 'Note'] = await p.evaluate(W => document.querySelector(W + ' .iw-znote')?.textContent || '', W);
    }
    await p.screenshot({ path:`${SP}/look11_ud428_edge_pick.png`, clip:await p.locator(W).boundingBox() }).catch(() => {});
    const added = (from, to, tag) => to.filter(c => !from.some(x => x.k === c.k)).map(c => ({ ...c, want:tag }));
    U.fAdded = added(U.before, U.fol, 'Follower'); U.aAdded = added(U.fol, U.abs, 'Absorber');
    const codes = U.abs.map(c => c.k.split('·')[0]);
    check('UD428 B FA6 window (lab): EDGE algo Followers and then Absorbers add up to three members each as Both lines (the code alone, "Both ▾"), tagged, no broker twice; the menu says "added as Both"',
      U.fAdded.length >= 1 && U.fAdded.length <= 3 && U.aAdded.length >= 1 && U.aAdded.length <= 3 && [...U.fAdded, ...U.aAdded].every(c => !c.k.includes('·') && c.side === 'Both ▾' && c.tag === c.want)
        && new Set(codes).size === codes.length && /each added as Both$/.test(U.folMenu.item || '') && /each added as Both$/.test(U.absMenu.item || '') && /^Added as Both and marked A; Followers and Absorbers also carry that name\.$/.test(U.folMenu.note || ''), U);
    R.ud428 = U;
  }
  await ctx.close() }
/* EXEC-REFINE-17DEC RF21 (the user 2026-12-17 on a 14" screen: "Contoh lain adalah FLOW timeline"; UI_TABLES_LAYOUT.md L9,
   KNOWN SLOP KS-36): at the laptop widths (less the shell's 56 px rail; 1440 and 1152 too) and on the phone, D and 1H, the
   right panel open: the Flow Timeline head's lines all start at one left edge (one line, or the designed two: the title,
   the figures and the chevron, then the filters from the left; three on a phone), the chevron on the first line, every
   filter on one line where the head has two; the Top N choice and the board of Top brokers and of the Foreign x Domestic
   map one line, the board at the row's right (EXEC-RP-LOOK R3), at the 280 px panel; the legend's line ends before the
   chart's notes at the top right (no text over another, L5) */
for (const [nm, opt] of [...[1152, 1216, 1280, 1366, 1440, 1536].map(W => [`l${W}`, { viewport:{ width:W - 56, height:768 } }]), ['phone', devices['iPhone 13']]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('rf21 ' + nm + ' ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('rf')) { sessionStorage.setItem('rf', '1'); localStorage.setItem('ml.broker.collapsed', '0'); localStorage.setItem('ml.stats.collapsed', '1') } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  for (const tf of ['D', '1h']) {
    if (tf !== 'D') { const t = await p.$('[data-timeframe="1h"]:not([disabled])'); if (!t || nm === 'phone') break; await t.click(); await p.waitForTimeout(3000) }
    const F = await p.evaluate(() => {
      const lines = kids => { const q = kids.filter(k => k.offsetWidth && k.offsetHeight).map(k => ({ k, r:k.getBoundingClientRect() })).sort((a, b) => a.r.top - b.r.top), out = [];
        for (const x of q) { const l = out.find(l => x.r.top < l.bottom - 1 && l.top < x.r.bottom - 1); if (l) { l.items.push(x); l.left = Math.min(l.left, x.r.left); l.top = Math.min(l.top, x.r.top); l.bottom = Math.max(l.bottom, x.r.bottom) } else out.push({ items:[x], left:x.r.left, top:x.r.top, bottom:x.r.bottom }) }
        return out };
      const h = document.getElementById('flowHead'), cs = getComputedStyle(h), cl = h.getBoundingClientRect().left + parseFloat(cs.paddingLeft);
      // the head's parts, the filters' own buttons in place of their box (a box spans its grid row)
      const fl = document.getElementById('flowFilters'), parts = [...h.children].filter(k => k !== fl), fb = [...fl.children].filter(k => k.offsetWidth);
      const L = lines([...parts, ...fb]), col = document.getElementById('flowCollapse'), fL = lines(fb);
      const rp = ['#accTop', '#fdTop'].map(sel => { const s = document.querySelector(sel); if (!s || !s.offsetWidth) return null; const row = s.parentElement, sel2 = row.querySelector('.rp-sel'), rr = row.getBoundingClientRect();
        return { sel, lines:lines([...row.children]).length, right:sel2 ? +(rr.right - sel2.getBoundingClientRect().right).toFixed(1) : null, cut:[...s.querySelectorAll('button')].some(x => x.scrollWidth > x.clientWidth + 1), panel:Math.round(document.getElementById('brokerPanel').getBoundingClientRect().width) } }).filter(Boolean);
      const lg = document.querySelector('.chart-legend'), st = document.querySelector('.chart-wrap > .tf-notes'), sr = st && st.offsetWidth ? st.getBoundingClientRect() : null;
      const over = sr ? [...lg.querySelectorAll('*')].filter(e => e.offsetWidth && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(e => e.getBoundingClientRect()).some(q => q.right > sr.left + 1 && q.left < sr.right && q.bottom > sr.top + 1 && q.top < sr.bottom - 1) : false;
      return { cls:h.className, n:L.length, lefts:L.map(l => +(l.left - cl).toFixed(1)), colLine:L.findIndex(l => l.items.some(x => x.k === col)), fLines:fL.length, rp, over, drawer:innerWidth <= 1100 };
    });
    (R.rf21 ||= {})[`${nm}_${tf}`] = F;
    check(`RF21 Flow Timeline head (${nm}, ${tf}): every line from the head's left edge, the chevron on the first line, the filters one line where the head has two`,
      F.lefts.every(x => Math.abs(x) <= 1.5) && F.colLine === 0 && (F.n < 2 || nm === 'phone' || F.fLines === 1), F);
    if (nm !== 'phone') check(`RF21 right panel (${nm}): Top N and the board one line, the board at the row's right, no button cut; the legend clear of the chart's notes`,
      (F.drawer || (F.rp.length === 2 && F.rp.every(r => r.lines === 1 && r.right !== null && Math.abs(r.right) <= 1 && !r.cut))) && !F.over, F);   // 1100 px and below: the panel is a drawer
    if (tf === 'D' && (nm === 'l1280' || nm === 'phone')) { const bb = await p.locator('#flowHead').boundingBox(); await p.screenshot({ path:`${SP}/look11_rf21_flowhead_${nm}.png`, clip:bb }) }
  }
  await ctx.close();
}
/* ERRORS M946 (the user's 27" picture 2026-12-18: the folded Flow Timeline on two lines with the width to spare) and the
   footer row removed (the user 2026-12-18: "Yang B, I think we should remove it"): the Flow Timeline opened folded is one
   line where its title, figures and chevron fit (a laptop to a 27" screen); the page has no footer row; the price chart
   carries the chart library's attribution logo, the link to tradingview.com its licence asks for. */
for (const W of [1440, 1920, 2560]) {
  const ctx = await b.newContext({ viewport:{ width:W - 56, height:900 } }), p = await ctx.newPage();
  p.on('pageerror', e => errs.push('m926 ' + W + ' ' + e.message));
  await p.addInitScript(() => localStorage.setItem('ml.flow.collapsed', '1'));
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  const F = await p.evaluate(() => {
    const h = document.getElementById('flowHead'), r = h.getBoundingClientRect();
    const mids = [...h.children].filter(k => k.offsetWidth).map(k => { const q = k.getBoundingClientRect(); return Math.round(q.top + q.height / 2 - r.top) });
    const logo = document.querySelector('#chart a.tv-logo');   // the page draws the library's mark in the price pane (app/attribution.ts, RF30)
    return { cls:h.className, h:Math.round(r.height), spread:Math.max(...mids) - Math.min(...mids), folded:document.querySelector('.main-col').classList.contains('flow-collapsed'),
      foot:!!document.querySelector('footer'), logo:!!logo && logo.offsetWidth > 0, href:(logo?.getAttribute('href') || '').slice(0, 28) };
  });
  (R.m926 ||= {})[W] = F;
  check(`M946 the Flow Timeline opened folded at ${W} px: one line (title, figures, chevron), no footer row, the attribution logo on the price chart`,
    F.folded && !/fh-(two|three)/.test(F.cls) && F.spread <= 6 && !F.foot && F.logo && F.href === 'https://www.tradingview.com/', F);
  await ctx.close();
}
/* UD452 (the user 2026-12-18, "Fix all a-d mockup"; ERRORS M923): the Broker Inventory box with Split Dom / Foreign on, as the FA5
   mockup v2: a line under its title row and one under its switches, none between the checkboxes and the table head; drawn at its
   full length (its table not cut) where the browser window has room, its foot passing the chart's (UD452 d) */
for (const [nm, opt] of [['d1440', { viewport:{ width:1440, height:900 } }], ['l1366', { viewport:{ width:1366, height:768 } }]]) {
  const ctx = await b.newContext(opt), p = await ctx.newPage(); p.on('pageerror', e => errs.push('fa5 ' + nm + ' ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('f5')) { sessionStorage.setItem('f5', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL52', params:{ split:true } }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(3000);
  const F = await p.evaluate(() => { const bx = document.querySelector('.ind-box[data-def="FL52"]'), cs = e => getComputedStyle(e), line = e => !!e && parseFloat(cs(e).borderBottomWidth) > 0 && cs(e).borderBottomStyle !== 'none';
    const sc = bx.querySelector('.ldb-scroll'), r = bx.getBoundingClientRect();
    return { h1:line(bx.querySelector('.ldb-h1')), head:line(bx.querySelector('.ldb-head2')), flt:line(bx.querySelector('.ldb-flt')), cut:sc.scrollHeight - sc.clientHeight, bottom:Math.round(r.bottom), vh:innerHeight,
      foot:bx.querySelector('.ldb-hint')?.textContent.replace(/\s+/g, ' ').trim() || '' } });
  (R.fa5 ||= {})[nm] = F;
  check(`UD452 FA5 box as the mockup (${nm}): a line under the title row and under the switches, none under the checkboxes; the whole table and its foot in view (the box inside the window)`,
    F.h1 && F.head && !F.flt && F.cut <= 0 && F.bottom <= F.vh - 8 && /Solid line = Foreign clients · dashed = Domestic clients/.test(F.foot), F);
  await ctx.close();
}
/* UD456 A and UD457 (the user 2026-12-18): FL34 added with Display "STD band" (its ±1 SD lines drawn) and the Change line
   beside its bars off, its switch in the Style tab; the title names no change distance while that line is off */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('ud456 ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('u6')) { sessionStorage.setItem('u6', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL34', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  const title = await p.evaluate(() => document.querySelector('.ind-row[data-def="FL34"] .ind-name, .ind-row[data-def="FL34"]')?.textContent || '');
  await p.evaluate(() => document.querySelector('.ind-row[data-def="FL34"] [data-act="cfg"]').click()); await p.waitForTimeout(400);
  await p.click('.idlg [data-tab="Style"]'); await p.waitForTimeout(150);
  const rows = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.idlg-body .idlg-row.compact')].filter(r => r.querySelector('.idlg-cb')).map(r => [r.querySelector('.idlg-lab').textContent.trim(), r.querySelector('.idlg-cb').checked])));
  (R.ud457 ||= {}).fl34 = { rows, title:title.slice(0, 140) };
  check('UD456 A, UD457: FL34 added with the STD band (+1 SD and −1 SD on), the Change line off with its switch, no change distance in the title',
    rows.Level === true && rows.Change === false && rows['+1 SD'] === true && rows['−1 SD'] === true && !/change vs/.test(title), R.ud457.fl34);
  await ctx.close();
}
/* ---- EXEC-REFINE-17DEC round 4 (the user 2026-12-18, "Sesuai, bangun semua"): RF26, RF27, RF28 and the Terminal's part of
   RF30. Shared helpers: the main chart (its smooth navigation's chart), the dialog's box, the logo of a chart document ---- */
const booted = async (p, ms = 2500) => { await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(ms) };
const rangeOf = p => p.evaluate(() => JSON.stringify(document.querySelector('#chart').__smoothNav.chart.timeScale().getVisibleLogicalRange()));
const dlgBox = (p, sel = '.idlg') => p.evaluate(sel => { const d = document.querySelector(sel); if (!d) return null; const r = d.getBoundingClientRect();
  return { l:Math.round(r.left), t:Math.round(r.top), r:Math.round(r.right), b:Math.round(r.bottom), vw:innerWidth, vh:innerHeight } }, sel);
const wholeIn = d => !!d && d.l >= 0 && d.t >= 0 && d.r <= d.vw && d.b <= d.vh;
/* a floating dialog's layer (ui/floatDialog.ts): no grey, the pointer passes, the dialog not aria-modal, its 1 px edge, the focus in it */
const layerOf = (p, host, dlg) => p.evaluate(([host, dlg]) => { const b = document.querySelector(host), d = document.querySelector(dlg); if (!b || !d) return null; const cs = getComputedStyle(b);
  return { bg:cs.backgroundColor, pe:cs.pointerEvents, modal:d.getAttribute('aria-modal'), role:d.getAttribute('role'), edge:/0px 0px 0px 1px/.test(getComputedStyle(d).boxShadow), border:getComputedStyle(d).borderTopWidth, focus:d.contains(document.activeElement) } }, [host, dlg]);
/* its 1 px edge is a ring of its shadow (no border: its fields keep their width) */
const floats = L => !!L && L.bg === 'rgba(0, 0, 0, 0)' && L.pe === 'none' && L.modal === null && L.role === 'dialog' && L.edge && L.border === '0px' && L.focus;
/* drag a dialog by its title (the point 10 px into its heading) by dx, dy */
const dragTitle = async (p, sel, dx, dy) => { const h = await p.locator(sel).first().boundingBox(); await p.mouse.move(h.x + 10, h.y + h.height / 2); await p.mouse.down();
  await p.mouse.move(h.x + 10 + dx, h.y + h.height / 2 + dy, { steps:10 }); await p.mouse.up(); await p.waitForTimeout(150) };
/* the chart behind a dialog at (x, y): hovered (the legend's date follows the pointer), zoomed by the wheel, dragged */
async function chartBehind(p, x, y) {
  const date = () => p.evaluate(() => (document.getElementById('flowTip')?.textContent || '').trim().slice(0, 12));
  await p.mouse.move(x, y); await p.waitForTimeout(150); const d1 = await date();
  await p.mouse.move(x + 160, y); await p.waitForTimeout(150); const d2 = await date();
  const v0 = await rangeOf(p); await p.mouse.wheel(0, -300); await p.waitForTimeout(700); const v1 = await rangeOf(p);
  await p.mouse.move(x + 40, y + 40); await p.mouse.down(); await p.mouse.move(x + 220, y + 40, { steps:8 }); await p.mouse.up(); await p.waitForTimeout(700); const v2 = await rangeOf(p);
  return { hover:[d1, d2], zoom:v0 !== v1, pan:v1 !== v2 };
}
const logoOf = f => f.evaluate(() => { const a = [...document.querySelectorAll('.tv-logo')]; if (a.length !== 1) return { n:a.length };
  const l = a[0], r = l.getBoundingClientRect(), cell = l.parentElement.getBoundingClientRect(), ch = document.querySelector('#chart').__smoothNav.chart;
  const pane = ch.panes().map(pn => pn.getHTMLElement()).indexOf(l.closest('tr')), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { n:1, pane, dx:+(r.left - cell.left).toFixed(1), dy:+(cell.bottom - r.bottom).toFixed(1), size:[r.width, r.height], top:!!hit?.closest('.tv-logo'),
    href:l.getAttribute('href'), title:l.title, foot:!!document.querySelector('.foot, footer'), drawn:r.height > 0 && r.bottom <= innerHeight } });
const logoOk = (L, pane = 0) => !!L && L.n === 1 && L.pane === pane && L.dx === 10 && L.dy === 10 && L.size[0] === 35 && L.size[1] === 19 && L.top && L.drawn && !L.foot
  && /^https:\/\/www\.tradingview\.com\/\?utm_medium=lwc-link&utm_campaign=lwc-chart&utm_source=127\.0\.0\.1\/terminal-app\/$/.test(L.href) && L.title === 'Charting by TradingView';

/* RF26 (UD483 A, the user 2026-12-18: "ok" to "dialog setelan dibuat seperti jendela pop-up. Latar abu-abu hilang, dialog bisa
   digeser lewat judulnya, dan chart tetap bisa di-hover dan di-zoom selama dialog terbuka. Tombol Ok, Cancel dan Esc tetap
   seperti sekarang"): the indicator, compared-asset and alert dialogs, one mechanism (ui/floatDialog.ts). Each: its layer lets
   the pointer through, dragged past the window's corner it stops whole inside, the chart behind is hovered, zoomed and dragged
   with it open, the window narrowed pulls it back in; the indicator's: a press outside with a colour box open closes the box
   only, a plain click outside applies and gives the focus back to its gear, Esc cancels; the asset's: a plain click outside
   discards; the alert's: a plain click outside closes it untouched and keeps it once changed */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('rf26 ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('r26')) { sessionStorage.setItem('r26', '1'); localStorage.setItem('ml.broker.collapsed', '1');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL03', params:{} }])); localStorage.setItem('ml.assets.v1', JSON.stringify([{ ticker:'IHSG' }])) } });
  await p.goto(origin + '/terminal-app/'); await booted(p);
  const cb = await p.locator('#chart').boundingBox(), F = R.rf26 = {};
  // the indicator's dialog
  await p.evaluate(() => document.querySelector('.ind-row[data-def="FL03"] [data-act="cfg"]').click()); await p.waitForSelector('.idlg-back:not([hidden]) .idlg'); await p.waitForTimeout(300);
  F.ind = { layer:await layerOf(p, '.idlg-back:not([hidden])', '.idlg') };
  await dragTitle(p, '.idlg-head h2', 3000, 3000); F.ind.dragged = await dlgBox(p);
  F.ind.chart = await chartBehind(p, cb.x + 260, cb.y + 220);
  F.ind.open = await p.evaluate(() => !document.querySelector('.idlg-back').hidden);
  await p.screenshot({ path:`${SP}/look11_rf26_dialog.png` });
  await p.setViewportSize({ width:1152, height:720 }); await p.waitForTimeout(500); F.ind.narrowed = await dlgBox(p);
  await p.setViewportSize({ width:1440, height:900 }); await p.waitForTimeout(500);
  await p.click('.idlg [data-tab="Style"]'); await p.waitForTimeout(150);
  const cbtn = p.locator('.idlg .idlg-cbtn'); if (await cbtn.count()) { await cbtn.first().click(); await p.waitForTimeout(200) }
  F.ind.cbox = await p.evaluate(() => !!document.querySelector('.idlg-cpop'));
  await p.mouse.click(cb.x + 260, cb.y + 300); await p.waitForTimeout(250);
  F.ind.afterBoxPress = await p.evaluate(() => ({ box:!!document.querySelector('.idlg-cpop'), open:!document.querySelector('.idlg-back').hidden }));
  await p.mouse.click(cb.x + 260, cb.y + 300); await p.waitForTimeout(300);
  F.ind.afterClick = await p.evaluate(() => ({ open:!document.querySelector('.idlg-back').hidden, focus:(document.activeElement?.closest('.ind-row')?.dataset.def || '') + ':' + (document.activeElement?.dataset?.act || '') }));
  await p.evaluate(() => document.querySelector('.ind-row[data-def="FL03"] [data-act="cfg"]').click()); await p.waitForTimeout(300);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  F.ind.esc = await p.evaluate(() => !document.querySelector('.idlg-back').hidden);
  check('RF26 indicator dialog: a floating window (no grey layer, not aria-modal, its 1 px edge, the focus in it), dragged past the corner it stops whole inside, the chart behind hovered, zoomed and dragged with it open, pulled back in when the window narrows; a press outside with a colour box open closes the box only; a plain click outside applies and closes, the focus on its gear; Esc closes',
    floats(F.ind.layer) && wholeIn(F.ind.dragged) && F.ind.dragged.r === 1440 && F.ind.dragged.b === 900 && F.ind.chart.hover[0] !== F.ind.chart.hover[1] && F.ind.chart.zoom && F.ind.chart.pan && F.ind.open
      && wholeIn(F.ind.narrowed) && F.ind.cbox && !F.ind.afterBoxPress.box && F.ind.afterBoxPress.open && !F.ind.afterClick.open && F.ind.afterClick.focus === 'FL03:cfg' && !F.ind.esc, F.ind);
  // the compared asset's dialog (IHSG added)
  await p.waitForSelector('.as-rows [data-act="cfg"]', { timeout:15000 }).catch(() => {});
  if (await p.$('.as-rows [data-act="cfg"]')) {
    await p.evaluate(() => document.querySelector('.as-rows [data-act="cfg"]').click()); await p.waitForTimeout(300);
    F.asset = { layer:await layerOf(p, '.idlg-back:not([hidden])', '.idlg-back:not([hidden]) .idlg') };
    await dragTitle(p, '.idlg-back:not([hidden]) .idlg-head h2', -3000, 3000); F.asset.dragged = await dlgBox(p, '.idlg-back:not([hidden]) .idlg');
    F.asset.chart = await chartBehind(p, cb.x + cb.width - 300, cb.y + 220);
    await p.mouse.click(cb.x + cb.width - 300, cb.y + 300); await p.waitForTimeout(300);
    F.asset.afterClick = await p.evaluate(() => [...document.querySelectorAll('.idlg-back')].some(b => !b.hidden));
  } else F.asset = null;
  check('RF26 compared asset dialog: a floating window, dragged past the corner it stops whole inside, the chart behind usable, a plain click outside closes it (discards, as its grey layer did)',
    !!F.asset && floats(F.asset.layer) && wholeIn(F.asset.dragged) && F.asset.dragged.l === 0 && F.asset.dragged.b === 900 && F.asset.chart.zoom && F.asset.chart.pan && F.asset.chart.hover[0] !== F.asset.chart.hover[1] && !F.asset.afterClick, F.asset);
  // the alert dialog (the toolbar's Alert)
  if (await p.$('#alertBtn')) {
    await p.click('#alertBtn'); await p.waitForSelector('.al-back .al-dlg', { timeout:5000 }).catch(() => {}); await p.waitForTimeout(300);
    F.alert = { layer:await layerOf(p, '.al-back', '.al-dlg') };
    await dragTitle(p, '.al-dlg .idlg-head h2', -3000, -3000); F.alert.dragged = await dlgBox(p, '.al-dlg');
    F.alert.chart = await chartBehind(p, cb.x + cb.width - 300, cb.y + 260);
    await p.mouse.click(cb.x + cb.width - 300, cb.y + 320); await p.waitForTimeout(300);
    F.alert.untouched = await p.evaluate(() => !!document.querySelector('.al-back'));
    await p.click('#alertBtn'); await p.waitForSelector('.al-back .al-dlg', { timeout:5000 }).catch(() => {}); await p.waitForTimeout(300);
    await p.locator('.al-dlg input').first().fill('7777').catch(() => {}); await p.waitForTimeout(100);
    await p.mouse.click(cb.x + cb.width - 300, cb.y + 320); await p.waitForTimeout(300);
    F.alert.changed = await p.evaluate(() => !!document.querySelector('.al-back'));
    await p.click('#alertBtn').catch(() => {}); await p.waitForTimeout(200);
    F.alert.one = await p.evaluate(() => document.querySelectorAll('.al-back').length);
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    F.alert.esc = await p.evaluate(() => !!document.querySelector('.al-back'));
  } else F.alert = null;
  check('RF26 alert dialog: a floating window, dragged past the corner it stops whole inside, the chart behind usable; a plain click outside closes it untouched and keeps it once changed (ERRORS I-11), one at a time; Esc closes',
    !!F.alert && floats(F.alert.layer) && wholeIn(F.alert.dragged) && F.alert.dragged.l === 0 && F.alert.dragged.t === 0 && F.alert.chart.zoom && F.alert.chart.pan && F.alert.chart.hover[0] !== F.alert.chart.hover[1]
      && !F.alert.untouched && F.alert.changed && F.alert.one === 1 && !F.alert.esc, F.alert);
  await ctx.close();
}
/* EXEC-REFINE-23DEC UD541 A (the user 2026-12-24: "4A", the picture "Kunci tanggal awalnya"; ERRORS M1030): an alert on a line
   that starts at the first candle in view (FL18 as it is added) is sent with the date the legend's title says, the dialog names
   that date in a box of its own as wide as its fields. */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('ud541 ' + e.message));
  const sent = []; await p.route('**/v1/alerts', r => { if (r.request().method() === 'POST') { sent.push(r.request().postDataJSON()); return r.fulfill({ status:400, contentType:'application/json', body:'{"detail":"stand-in"}' }) } return r.fallback() });
  await p.addInitScript(() => { if (!sessionStorage.getItem('u541')) { sessionStorage.setItem('u541', '1'); localStorage.setItem('ml.broker.collapsed', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL18', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await booted(p);
  const F = R.ud541 = {}, pickIn = async (field, text, sel) => { await p.click(`.al-dlg [aria-label^="${field}"]`); await p.waitForTimeout(150); await p.locator(sel ?? '.al-pop-opt', sel ? {} : { hasText:text }).first().click(); await p.waitForTimeout(200) };
  await p.waitForFunction(() => window.__mcChart.ctx.Ind.alertSources().some(x => x.flowId === 'FL18' && x.moves?.includes('anchor')), null, { timeout:15000 }).catch(() => {});
  await p.waitForTimeout(1200);                          // the first view settles (the auto-fit), then the line follows it
  if (await p.$('#alertBtn')) {
    F.title = await p.evaluate(() => window.__mcChart.ctx.Ind.alertSources().find(x => x.flowId === 'FL18')?.title);   // as the dialog opens
    await p.click('#alertBtn'); await p.waitForSelector('.al-back .al-dlg'); await p.waitForTimeout(200);
    F.before = await p.evaluate(() => !!document.querySelector('.al-starts'));
    await pickIn('Operator', 'Crossing Up'); await pickIn('Compared with', '', '.al-pop-head:has-text("Buy VWAP") + .al-pop-opt');   // the list names the indicator in a heading, its line under it (UD548)
    F.note = await p.evaluate(() => { const n = document.querySelector('.al-starts'); if (!n) return null; const q = n.getBoundingClientRect(), f = document.querySelector('.al-dlg [aria-label^="Compared with"]').getBoundingClientRect();
      return { text:n.innerText, l:q.left - f.left, r:q.right - f.right, gap:q.top - f.bottom, cut:n.scrollWidth > n.clientWidth } });
    await p.locator('.al-dlg').screenshot({ path:`${SP}/look11_ud541_start.png` });
    await p.click('.al-dlg [data-act="ok"]'); await p.waitForTimeout(400);
    F.anchor = sent[0]?.conditions?.[0]?.test?.signal?.rhs?.params?.anchor;
  }
  const said = /from (\d\d \w{3} \d{4})/.exec(F.title || '')?.[1];
  check('UD541 A an alert on FL18 as added (it starts at the first candle in view): sent with the date its title says, named in the dialog ("Line starts …, fixed for this alert"), the box as wide as the field over it; none on a price alone',
    !!said && !F.before && F.note?.text.replace(/\n/g, ' ') === `Line starts ${said} fixed for this alert` && Math.abs(F.note.l) < 1 && Math.abs(F.note.r) < 1 && F.note.gap >= 6 && !F.note.cut
      && /^\d{4}-\d\d-\d\d$/.test(F.anchor || '') && new Date(F.anchor + 'T00:00:00Z').getTime() === Date.parse(said + ' UTC'), F);
  await ctx.close();
}

/* EXEC-REFINE-23DEC UD546 A (the user 2026-12-24: "Perbaiki dan deploy"; ERRORS M1032): a drawing stands at the price the axis
   reads, on every chart style and in an indicator's pane whose first line is off. The drawn line is read from the pixels (the
   widest dark row of the plot) against the axis's own height for its stored price (the series shown converts it); a line drawn
   on the Line chart is stored at the price the axis reads under the pointer. */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('ud546 ' + e.message));
  await p.addInitScript(() => { if (sessionStorage.getItem('u546')) return; sessionStorage.setItem('u546', '1'); localStorage.setItem('ml.broker.collapsed', '1'); localStorage.setItem('ml.flow.collapsed', '1');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'macd', params:{ fast_length:12, slow_length:26, signal_length:9, source:'close' }, on:true, base:'#171717', pid:'05c62f9cd6908ef3',
      style:{ out:{ macd:{ on:false, width:2, color:'#171717' }, signal:{ on:true, width:2, color:'#f5a623' }, histogram:{ on:true, width:1, color:'#089981', color2:'#f23645' } }, guides:{ on:false, levels:'' }, fill:{ on:false, opacity:10 }, opacity:100, offset:0 } }])) });
  await p.goto(origin + '/terminal-app/'); await booted(p);
  const F = R.ud546 = {};
  /* the last drawing of `set`: its stored price, the height the shown series gives it, and the dark row read from the pixels */
  const read = async (pane) => {
    await p.mouse.move(1300, 892); await p.waitForTimeout(pane ? 1200 : 350);                // a pane's drawing is read as the account keeps it
    const kept = DRAWN.rows.get('BBRI/pane_05c62f9cd6908ef3')?.drawings?.at(-1) ?? null;
    const m = await p.evaluate(([pane, kept]) => { const c = window.__mcChart.ctx, P = c.chart.panes()[pane], box = P.getHTMLElement().getBoundingClientRect(), lw = c.chart.priceScale('left').width();
      const shown = P.getSeries().find(s => { const o = s.options(); return o.visible !== false && !/^(__hidden|volume)/.test(o.priceScaleId || '') && s.data().length > 0 });
      const d = pane ? kept : window.marketLabDrawings.manager.drawings().at(-1);
      return { price:d?.points[0].price, y:d ? shown.priceToCoordinate(d.points[0].price) : null, top:box.top, x:box.left + lw, w:box.width, h:box.height } }, [pane, kept]);
    if (m.price == null) return m;
    const clip = { x:Math.round(m.x) + 300, y:Math.round(m.top) + 2, width:260, height:Math.round(m.h) - 4 }, png = (await p.screenshot({ clip })).toString('base64');
    m.drawn = await p.evaluate(async ([data, y0]) => { const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, rows = [];
      for (let y = 0; y < c.height; y++) { let n = 0; for (let x = 0; x < c.width; x++) { const k = (y * c.width + x) * 4; if (d[k] < 70 && d[k + 1] < 70 && d[k + 2] < 70) n++ } if (n > c.width * .9) rows.push(y + y0 + .5) }
      return rows }, [png, clip.y - m.top]);
    return { price:+m.price.toFixed(2), axisY:+m.y.toFixed(1), drawn:m.drawn };
  };
  const on = r => r && r.drawn?.length && r.drawn.some(y => Math.abs(y - r.axisY) <= 1.5);
  const place = async (pane, share) => { const q = await p.evaluate(([pane, share]) => { const c = window.__mcChart.ctx, P = c.chart.panes()[pane], r = P.getHTMLElement().getBoundingClientRect(), y = Math.round(r.height * share);
      const shown = P.getSeries().find(s => { const o = s.options(); return o.visible !== false && !/^(__hidden|volume)/.test(o.priceScaleId || '') && s.data().length > 0 });
      return { x:Math.round(r.left + 500), y:Math.round(r.top) + y, at:shown.coordinateToPrice(Math.round(r.top) + y - r.top) } }, [pane, share]);
    await p.keyboard.press('Escape'); await p.keyboard.press('Alt+h'); await p.waitForTimeout(200); await p.mouse.move(q.x, q.y); await p.waitForTimeout(100); await p.mouse.click(q.x, q.y); await p.waitForTimeout(350); await p.keyboard.press('Escape'); return q.at };
  await place(0, .45); F.candle = await read(0);
  await p.click('[data-style="line"]'); await p.waitForTimeout(700); F.onLine = await read(0);
  F.lineAt = await place(0, .3); F.line = await read(0);
  await p.screenshot({ path:`${SP}/look11_ud546_line.png` });
  await p.click('[data-style="candle"]'); await p.waitForTimeout(700); F.back = await read(0);
  check('UD546 A a drawing on the price chart: at the axis\'s height for its price on candles, on the Line chart and back on candles (1.5 px); one drawn on the Line chart is stored at the price the axis reads under the pointer',
    on(F.candle) && on(F.onLine) && F.onLine.price === F.candle.price && on(F.line) && Math.abs(F.line.price / F.lineAt - 1) < .002 && on(F.back) && F.back.price === F.line.price, F);
  /* the alarm mark of a line with an alert (a stand-in alert on the last line): on its line on candles and on the Line chart, none on
     Return, where the drawings are hidden; showing that line from the Alerts panel there leaves the percent scale as it is */
  await p.evaluate(() => { const c = window.__mcChart.ctx, m = window.marketLabDrawings.manager, id = m.drawings().at(-1).id;
    c.alerts.byDrawing = () => new Map([[`chart/${id}`, [{ name:'stand-in', trigger:'once', conditions:[] }]]]); window.__u546 = id });
  const mark = () => p.evaluate(() => { const c = window.__mcChart.ctx, q = [...document.querySelectorAll('.dr-alarms .dr-alarm')].map(e => e.getBoundingClientRect()), s = c.chartStyle === 'line' ? c.mainLine : c.candle, P = c.chart.panes()[0].getHTMLElement().getBoundingClientRect();
    return { n:q.length, off:q[0] && c.displayMode !== 'return' ? q[0].top + q[0].height / 2 - P.top - s.priceToCoordinate(window.marketLabDrawings.manager.get(window.__u546).points[0].price) : null } });
  const M = F.marks = {};
  await p.click('[data-style="line"]'); await p.waitForTimeout(900); M.line = await mark();
  await p.click('[data-mode="return"]'); await p.waitForTimeout(900); M.ret = await mark();
  M.scale = await p.evaluate(async () => { const c = window.__mcChart.ctx, r = () => c.chart.priceScale('left').getVisibleRange(), a = r(); c.revealDrawing('chart', window.__u546); await new Promise(q => setTimeout(q, 700)); const z = r(); return [a.from, a.to, z.from, z.to] });
  await p.click('[data-mode="price"]'); await p.click('[data-style="candle"]'); await p.waitForTimeout(900); M.candle = await mark();
  check('UD546 A an alert\'s mark stands on its line on the Line chart and on candles (2 px), none on Return, and showing the line there leaves the percent scale',
    M.line.n === 1 && Math.abs(M.line.off) <= 2 && M.candle.n === 1 && Math.abs(M.candle.off) <= 2 && M.ret.n === 0 && M.scale[0] === M.scale[2] && M.scale[1] === M.scale[3], M);
  F.paneAt = await place(1, .35); F.pane = await read(1);
  await p.screenshot({ path:`${SP}/look11_ud546_pane.png` });
  check('UD546 A a drawing in the MACD\'s pane with its first line off: drawn where the axis reads its price (1.5 px), stored at the price under the pointer',
    on(F.pane) && Math.abs(F.pane.price - F.paneAt) < .02 * Math.max(1, Math.abs(F.paneAt)), { at:F.paneAt, pane:F.pane });
  await ctx.close(); DRAWN.rows.clear();                  // the next checks start without them
}

/* EXEC-REFINE-23DEC UD540 A (the user 2026-12-24: "3A", the picture "Jarak rata"; UI_TABLES_LAYOUT T1, KNOWN SLOP KS-40, ERRORS
   M1031): Broker summary's net buyers and net sellers stand on one set of columns, with the same gap between every two on a
   typical row of the two tables, nothing cut, at the panel's width and at another one. */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('ud540 ' + e.message));
  await p.addInitScript(() => { localStorage.setItem('ml.broker.collapsed', '0') });
  await p.goto(origin + '/terminal-app/'); await booted(p);
  await p.waitForSelector('#bsBody table.rp-t.evg', { timeout:15000 }).catch(() => {}); await p.waitForTimeout(300);
  const read = () => p.evaluate(() => { const ts = [...document.querySelectorAll('#bsBody table.rp-t')], rg = document.createRange(), rows = ts.flatMap(t => [...t.tBodies[0].rows]).filter(r => r.cells.length === 4);
    if (ts.length < 2 || !rows.length) return null;
    const ink = c => { const x = c.querySelector('.bk') || c; if (x !== c) return x.getBoundingClientRect(); rg.selectNodeContents(c); return rg.getBoundingClientRect() };
    const med = v => { const s = [...v].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
    const w = [0, 1, 2, 3].map(i => med(rows.map(r => ink(r.cells[i]).width))), first = rows[0], at = w.map((v, i) => { const q = ink(first.cells[i]); return i ? [q.right - v, q.right] : [q.left, q.left + v] });
    return { gaps:at.slice(1).map((x, i) => +(x[0] - at[i][1]).toFixed(1)), cols:ts.map(t => [...t.querySelectorAll('col')].map(c => c.getBoundingClientRect().width.toFixed(1)).join(' ')),
      off:ts.map(t => +(t.getBoundingClientRect().width - t.parentElement.clientWidth).toFixed(1)), cut:[...document.querySelectorAll('#bsBody table.rp-t :is(th,td)')].filter(c => c.scrollWidth > c.clientWidth + 1).length } });
  const F = R.ud540 = { one:await read() }, even = q => !!q && Math.max(...q.gaps) - Math.min(...q.gaps) <= 1 && q.cols[0] === q.cols[1] && q.off.every(x => Math.abs(x) <= 1) && q.cut === 0;
  await p.evaluate(() => { document.getElementById('bsBody').style.width = '360px' }); await p.waitForTimeout(250);
  F.wide = await read();
  check('UD540 A Broker summary: the buyers and the sellers on the same columns, the same gap between every two on a typical row, nothing cut, again at another width',
    even(F.one) && even(F.wide) && F.wide.gaps[0] > F.one.gaps[0], F);
  await p.locator('#bsBody').screenshot({ path:`${SP}/look11_ud540_bs.png` });
  await ctx.close();
}

/* RF27 (UD484 B, the user 2026-12-18: "ini kondisi full screen benar, tapi termasuk juga kondisi full screen as a result double
   klik kiri mouse di chart"): in Full screen and in the pane maximised by a double-click the right rail stays at the window's
   right edge; its icon opens the panel without leaving the state, folding it gives the state back; leaving opens what was
   open before and keeps what the user opened (ui/panelHold.ts). At 1100 px and below the drawer button opens the panel in the
   maximised pane (it opened an invisible drawer before) */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('rf27 ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('r27')) { sessionStorage.setItem('r27', '1'); localStorage.setItem('ml.broker.collapsed', '1'); localStorage.setItem('ml.stats.collapsed', '1');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL03', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await booted(p);
  const st = () => p.evaluate(() => { const ws = document.getElementById('workspace'), rail = document.getElementById('rpRail'), rr = rail?.getBoundingClientRect(), side = document.querySelector('#brokerPanel .side-inner');
    const c = document.getElementById('chart').getBoundingClientRect();
    return { full:document.documentElement.classList.contains('ml-full'), max:ws.classList.contains('chart-max'), panel:!ws.classList.contains('right-collapsed') && !!side && side.getBoundingClientRect().width > 200,
      rail:!!rr && rr.width === 44 && Math.round(rr.right) === innerWidth && rr.height > 300, chartR:Math.round(c.right), key:localStorage.getItem('ml.broker.collapsed') } });
  const T = R.rf27 = {};
  await p.click('#fullBtn'); await p.waitForTimeout(400); T.full = await st();
  await p.click('#rpRail .rb[data-view="broker"]'); await p.waitForTimeout(500); T.fullOpen = await st();
  await p.screenshot({ path:`${SP}/look11_rf27_full_rail.png` });
  await p.click('#rpCollapse'); await p.waitForTimeout(400); T.fullFolded = await st();
  await p.click('#rpRail .rb[data-view="broker"]'); await p.waitForTimeout(400);
  await p.click('#fullBtn'); await p.waitForTimeout(500); T.left = await st();
  check('RF27 Full screen: the rail at the right edge; its icon opens Broker activity inside Full screen, » folds it back to Full screen; leaving keeps the panel the user opened, its stored choice open',
    T.full.full && T.full.rail && !T.full.panel && T.fullOpen.full && T.fullOpen.panel && T.fullOpen.rail && T.fullFolded.full && !T.fullFolded.panel && !T.left.full && T.left.panel && T.left.key === '0', T);
  // the pane maximised by a double-click (the panel open now)
  const cb = await p.locator('#chart').boundingBox();
  await p.mouse.dblclick(cb.x + cb.width * .45, cb.y + 140); await p.waitForTimeout(500); T.max = await st();
  await p.click('#rpRail .rb[data-view="watchlist"]'); await p.waitForTimeout(500); T.maxOpen = await st();
  T.maxView = await p.evaluate(() => document.getElementById('brokerPanel').dataset.view);
  await p.screenshot({ path:`${SP}/look11_rf27_max_rail.png` });
  await p.click('#rpRail .rb[data-view="watchlist"]'); await p.waitForTimeout(400); T.maxFolded = await st();
  await p.mouse.move(cb.x + 200, cb.y + 200); await p.keyboard.press('Escape'); await p.waitForTimeout(500); T.maxLeft = await st();
  check('RF27 maximised pane: the rail stays at the right edge (the panel folded to it); its icon opens the Watchlist beside the maximised pane, its active icon folds it back; Esc gives the panes back with the panel open as before',
    T.max.max && T.max.rail && !T.max.panel && T.maxOpen.max && T.maxOpen.panel && T.maxOpen.rail && T.maxView === 'watchlist' && T.maxOpen.chartR < 1440 - 300 && T.maxFolded.max && !T.maxFolded.panel && !T.maxLeft.max && T.maxLeft.panel, T);
  // 1100 px: the right panel is a drawer; in the maximised pane its button opens it
  await p.setViewportSize({ width:1100, height:800 }); await p.waitForTimeout(500);
  await p.mouse.dblclick(cb.x + 300, cb.y + 140); await p.waitForTimeout(500);
  T.drawerBtn = await p.evaluate(() => { const b = document.getElementById('rpDrawerBtn'); return !!b && b.offsetWidth > 0 });
  if (T.drawerBtn) { await p.click('#rpDrawerBtn'); await p.waitForTimeout(500) }
  T.drawer = await p.evaluate(() => { const ws = document.getElementById('workspace'), a = document.getElementById('brokerPanel'), r = a.getBoundingClientRect();
    return { max:ws.classList.contains('chart-max'), drawer:ws.classList.contains('rp-drawer'), shown:getComputedStyle(a).display !== 'none' && r.width > 300 && r.right <= innerWidth + .5 } });
  check('RF27 maximised pane at 1100 px: the drawer button opens the right panel over the pane, the pane stays maximised', T.drawerBtn && T.drawer.max && T.drawer.drawer && T.drawer.shown, T.drawer);
  await ctx.close();
}

/* RF28 (UD485 B, 2026-12-18), RF48 (UD512 A, the user 2026-12-19: "Go with 70%"): the visible candles fill 70 % of the price pane
   (data/priceRoom.ts; in Price the axis stops at 0, which the fixture's BBRI does not reach at 70 %); a drag down the axis
   stretches it, a double-click on it gives the 70 % back */
for (const [nm, vp] of [['d1440', { width:1440, height:900 }], ['l1366', { width:1366, height:657 }]]) {
  const ctx = await b.newContext({ viewport:vp }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('rf28 ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('r28')) { sessionStorage.setItem('r28', '1'); localStorage.setItem('ml.broker.collapsed', '1'); localStorage.setItem('ml.flow.collapsed', '1'); localStorage.setItem('ml.ind.v1', '[]') } });
  await p.goto(origin + '/terminal-app/'); await booted(p);
  const fill = () => p.evaluate(() => { const ch = document.querySelector('#chart').__smoothNav.chart, pn = ch.panes()[0], s = pn.getSeries().find(x => x.seriesType() === 'Candlestick');
    const r = ch.timeScale().getVisibleLogicalRange(), d = s.data(); let lo = Infinity, hi = -Infinity;
    for (let i = Math.max(0, Math.ceil(r.from)); i <= Math.min(d.length - 1, Math.floor(r.to)); i++) if (d[i].low !== undefined) { lo = Math.min(lo, d[i].low); hi = Math.max(hi, d[i].high) }
    const H = pn.getHeight(), y = v => s.priceToCoordinate(v);
    return { fill:+((y(lo) - y(hi)) / H).toFixed(3), lo, hi, top:Math.round(s.coordinateToPrice(0)), bottom:Math.round(s.coordinateToPrice(H)), H, axisW:ch.priceScale('left').width() } });
  const M = (R.rf28 ||= {})[nm] = { first:await fill() };
  const cb = await p.locator('#chart').boundingBox(), bar = await p.locator('.dr-bar').boundingBox();
  const ax = bar.x + bar.width + M.first.axisW / 2, ay = cb.y + M.first.H * .4;              // the left axis, right of the drawing toolbar
  await p.screenshot({ path:`${SP}/look11_rf28_${nm}.png` });
  await p.mouse.move(ax, ay); await p.mouse.down(); await p.mouse.move(ax, ay + 90, { steps:8 }); await p.mouse.up(); await p.waitForTimeout(400); await glideDone(p);
  M.stretched = await fill();
  await p.mouse.dblclick(ax, ay); await p.waitForTimeout(400); await glideDone(p); await p.waitForTimeout(300);
  M.back = await fill();
  /* the axis stops at 0: its foot within 2 px of 0 (the library keeps about a pixel of its own below the range) */
  check(`RF28/RF48 price pane (${nm}): the visible candles fill 70 % of it (up to 75 % where the axis stops at 0), no price below 0 on the axis; a drag on the axis stretches it, a double-click gives the fill back`,
    M.first.fill >= .69 && M.first.fill <= .75 && M.first.bottom >= -2 * (M.first.top - M.first.bottom) / M.first.H && Math.abs(M.stretched.fill - M.first.fill) > .02 && Math.abs(M.back.fill - M.first.fill) <= .01, M);
  await ctx.close();
}

/* RF30, the Terminal's part (UD486, the user 2026-12-18: "selalu di terminal, tapi ada opsi PIN"): no footer; the library's
   attribution logo (app/attribution.ts) at the price pane's bottom left, 10 px in, 35 × 19, on top (not covered), its link
   TradingView's; with an indicator pane, that pane folded, the price pane maximised: in the price pane; an indicator pane
   maximised: in that pane. Each chart of a multi-chart grid has its own. The frame takes the room the shell gives it (ROUND4-S
   hides its menu and tabs on the Terminal): opened at the size the shell left it (56 px narrower, 48 px lower) and grown to the
   window, the chart fills it as a page opened at that size does, the toolbar one row, nothing scrolls sideways; inside EDGE
   (?in=edge) with Statistics folded no control starts within 4 px of the frame's left edge or of its top (the shell reveals
   its menu and tabs there) */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('rf30 ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('r30')) { sessionStorage.setItem('r30', '1'); localStorage.setItem('ml.broker.collapsed', '1');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL03', params:{} }])) } });
  await p.goto(origin + '/terminal-app/'); await booted(p);
  const L = R.rf30 = { pane:await logoOf(p) };
  await p.screenshot({ path:`${SP}/look11_rf30_logo.png` });
  await p.evaluate(() => [...document.querySelectorAll('.ind-fold')][0]?.click()); await p.waitForTimeout(500); L.folded = await logoOf(p);
  await p.evaluate(() => [...document.querySelectorAll('.ind-fold')][0]?.click()); await p.waitForTimeout(500);
  const cb = await p.locator('#chart').boundingBox();
  await p.mouse.dblclick(cb.x + cb.width * .45, cb.y + 140); await p.waitForTimeout(500); L.priceMax = await logoOf(p);
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  const sub = await p.evaluate(() => { const ch = document.querySelector('#chart').__smoothNav.chart, r = ch.panes()[1]?.getHTMLElement()?.getBoundingClientRect(); return r ? { x:r.left + r.width * .45, y:r.top + r.height * .6 } : null });
  if (sub) { await p.mouse.dblclick(sub.x, sub.y); await p.waitForTimeout(500); L.subMax = await logoOf(p); await p.keyboard.press('Escape'); await p.waitForTimeout(400) }
  check('RF30 logo: no footer; the library\'s logo at the price pane\'s bottom left (10 px in, 35 × 19, on top, TradingView\'s link and title) with an indicator pane, that pane folded and the price pane maximised; in an indicator pane maximised',
    logoOk(L.pane) && logoOk(L.folded) && logoOk(L.priceMax) && logoOk(L.subMax, 1), L);
  await ctx.close();
}
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
  await ctx.addInitScript(() => { if (window.parent !== window || sessionStorage.getItem('r30g')) return; sessionStorage.setItem('r30g', '1');
    localStorage.setItem('ml.symbol', 'BBRI'); localStorage.setItem('ml.tf', 'D'); localStorage.setItem('ml.broker.collapsed', '1');
    localStorage.setItem('ml.grid', JSON.stringify({ a:'2h', active:0, max:false, cells:{ 1:{ s:'BBRI' } }, sizes:{}, sync:{ symbol:false, interval:false, crosshair:false, time:false, range:false } }));
    localStorage.setItem('mc.1.ml.ind.v1', JSON.stringify([{ def:'bollinger', params:{} }])) });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('rf30 grid ' + e.message));
  await p.goto(origin + '/terminal-app/');
  await p.waitForFunction(() => window.__mcChart?.ctx?.chart && [...document.querySelectorAll('.mc-frame')].filter(f => f.style.display !== 'none').every(f => f.contentWindow?.__mcChart?.ctx?.chart), null, { timeout:60000 }).catch(() => {});
  await p.waitForTimeout(3500);
  const G = R.rf30grid = { main:await logoOf(p), cells:[] };
  for (const f of p.frames()) if (f !== p.mainFrame() && /cell=/.test(f.url())) G.cells.push(await logoOf(f));
  /* RF26 in a grid: chart 2's settings dialog (in its frame) centred over both charts; the pointer over its part above chart 1
     goes to chart 2's frame, so its title drags it */
  const fr = p.frames().find(f => /cell=1/.test(f.url()));
  if (fr) {
    await fr.evaluate(() => document.querySelector('.ind-row[data-def="bollinger"] [data-act="cfg"]')?.click()).catch(() => {});
    await p.waitForTimeout(400);
    G.dlg = await fr.evaluate(() => { const d = document.querySelector('.idlg-back:not([hidden]) .idlg'), h = d?.querySelector('.idlg-head h2'); if (!d || !h) return null;
      const r = d.getBoundingClientRect(), q = h.getBoundingClientRect(); return { l:r.left, t:r.top, w:r.width, hx:q.left + 16, hy:q.top + q.height / 2 } });
    const c1 = await p.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return { r:r.right } });
    G.c1 = c1.r;
    if (G.dlg && G.dlg.hx + 20 < c1.r) {
      const hx = G.dlg.hx, hy = G.dlg.hy;
      await p.mouse.move(hx - 40, hy + 200); await p.mouse.move(hx, hy, { steps:4 }); await p.waitForTimeout(100);
      await p.mouse.down(); await p.mouse.move(hx + 120, hy + 60, { steps:8 }); await p.mouse.up(); await p.waitForTimeout(200);
      const after = await fr.evaluate(() => { const r = document.querySelector('.idlg-back:not([hidden]) .idlg')?.getBoundingClientRect(); return r ? { l:r.left, t:r.top } : null });
      G.grabbed = { from:[G.dlg.l, G.dlg.t], to:after && [after.l, after.t], overChart1:true };
    }
  }
  check('RF30 logo in a multi-chart grid: chart 1 and chart 2 each have their own in their price pane; RF26: chart 2\'s floating dialog is dragged by the part of its title over chart 1',
    logoOk(G.main) && G.cells.length === 1 && G.cells.every(c => c.n === 1 && c.pane === 0 && c.dx === 10 && c.dy === 10 && c.top) && !!G.dlg && !!G.grabbed?.to && G.grabbed.to[0] - G.grabbed.from[0] > 60, G);
  await ctx.close();
}
/* the Flow Timeline folded and open as the user left it: its first fold on a frame under 700 px (data/flowFold.ts, a user who
   never chose; 650 px until UD496 B, the user 2026-12-19, who also added the pin measured in "UD496 B" below) is read once, at the
   start, and is not what is measured here */
for (const [W, H, flow] of [[1366, 657, '1'], [1366, 657, '0'], [1440, 900, '0'], [1152, 720, '1']]) {
  const shot = async (w, h, grow) => { const c = await b.newContext({ viewport:{ width:w, height:h } }), q = await c.newPage(); q.on('pageerror', e => errs.push(`rf30 ${W} ` + e.message));
    await q.addInitScript(flow => { if (!sessionStorage.getItem('r30s')) { sessionStorage.setItem('r30s', '1'); localStorage.setItem('ml.stats.collapsed', '1'); localStorage.setItem('ml.broker.collapsed', '1');
      localStorage.setItem('ml.flow.collapsed', flow); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL03', params:{} }])) } }, flow);
    await q.goto(origin + '/terminal-app/?in=edge'); await booted(q, 1500);
    if (grow) { await q.setViewportSize({ width:W, height:H }); await q.waitForTimeout(900) }
    const m = await q.evaluate(() => {
      const box = s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.left, r.top, r.width, r.height].map(v => Math.round(v)) : null };
      /* the controls a pointer reaches: their left and top edges (bands that run across the whole width or height, the Flow
         Timeline's grip, are moved along their length, not from their end, and are left out) */
      const ctl = [...document.querySelectorAll('button, a[href], input, select, [role="separator"], [tabindex="0"]')].filter(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
        return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight && r.width < innerWidth * .6 && r.height < innerHeight * .6 });
      const min = k => { const x = ctl.map(e => [e.getBoundingClientRect()[k], e.id || String(e.className).slice(0, 24)]).sort((a, b) => a[0] - b[0])[0]; return [+x[0].toFixed(1), x[1]] };
      return { chart:box('#chart'), wrap:box('.chart-wrap'), bar:box('header.tvbar'), rail:box('#rpRail'), sx:document.documentElement.scrollWidth - innerWidth, left:min('left'), top:min('top'), edge:document.documentElement.classList.contains('edge-rail') } });
    m.logo = await logoOf(q); await c.close(); return m };
  const grown = await shot(W - 56, H - 48, true), fresh = await shot(W, H, false);
  (R.rf30size ||= {})[`${W}x${H} flow ${flow === '1' ? 'folded' : 'open'}`] = { grown, fresh };
  check(`RF30 the frame grown to ${W} × ${H}, Flow Timeline ${flow === '1' ? 'folded' : 'open'} (the shell's menu and tabs hidden): the chart fills it as a page opened at that size, the toolbar one row (46 px), the rail at the right edge, the logo in place, nothing scrolls sideways; no control within 4 px of the left or top edge (Statistics folded, inside EDGE)`,
    grown.edge && JSON.stringify(grown.chart) === JSON.stringify(fresh.chart) && JSON.stringify(grown.wrap) === JSON.stringify(fresh.wrap) && grown.bar[3] === 46 && grown.bar[2] >= W - 44 - 1
      && grown.rail && grown.rail[0] + grown.rail[2] === W && grown.sx <= 0 && logoOk(grown.logo) && grown.left[0] >= 4 && grown.top[0] >= 4, { grown, fresh });
}
/* ---- EXEC-REFINE-17DEC round 5 (the user's answers and reports of 2026-12-19): RF35, RF38, RF34, UD491 B, UD496 B, M964.
   Shared helpers: a marked surface's state during a pick (ui/aside.ts), a day's x on the main chart, a drag across it ---- */
/* stepped aside: carries data-aside, not drawn (its points reach what is under it), the pick's layer on; back: the reverse */
const surfOf = (f, sel) => f.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect();
  const pts = [[.5, .5], [.3, .35], [.7, .65]].map(([fx, fy]) => document.elementFromPoint(Math.max(0, Math.min(innerWidth - 1, r.left + r.width * fx)), Math.max(0, Math.min(innerHeight - 1, r.top + r.height * fy))));
  return { aside:e.hasAttribute('data-aside'), vis:getComputedStyle(e).visibility, covers:pts.some(t => !!t && e.contains(t)), layer:!!document.querySelector('.rs-layer') } }, sel);
const steppedAside = s => !!s && s.aside && s.vis === 'hidden' && !s.covers && s.layer;
const cameBack = s => !!s && !s.aside && s.vis === 'visible' && s.covers && !s.layer;
/* the x of the k-th of the broker sessions inside [lo, hi] at share `at` of them, on the main chart (page coordinates) */
const xOfShare = (f, at, lo = '2026-07-01', hi = '2026-10-30') => f.evaluate(([at, lo, hi]) => { const ctx = window.__mcChart?.ctx, el = document.querySelector('#chart'), ch = el.__smoothNav.chart;
  const vr = ch.timeScale().getVisibleLogicalRange(), inView = ctx.dates.filter((_, i) => i >= Math.ceil(vr.from) && i <= Math.floor(vr.to));
  let ds = ctx.dates.filter(d => d >= lo && d <= hi && inView.includes(d)); if (!ds.length) ds = inView.slice(Math.floor(inView.length * .2), Math.ceil(inView.length * .8));   // a chart on other dates (an intraday cell)
  const d = ds[Math.floor((ds.length - 1) * at)], x = ch.timeScale().timeToCoordinate(d), r = el.getBoundingClientRect();
  return x == null ? null : { x:r.left + ch.priceScale('left').width() + x, d } }, [at, lo, hi]);
const dragAcross = async (p, x0, x1, y) => { await p.mouse.move(x0, y); await p.mouse.down(); await p.mouse.move(x1, y, { steps:8 }); await p.mouse.up(); await p.waitForTimeout(400) };
const focusOf = f => f.evaluate(() => { const a = document.activeElement; return a ? `${a.closest('.fw')?.dataset.win || (a.closest('.idlg') ? 'dialog' : '')}|${a.tagName.toLowerCase()}|${a.dataset?.k || ''}|${a.dataset?.v || ''}|${a.getAttribute('aria-label') || a.textContent.trim().slice(0, 12)}` : '' });

/* RF35 (the user 2026-12-19: "Terminal > top broker > expandable table, ketika klik periode custom, maka pop up box tidak auto hide
   untuk bisa select period ... takutnya ini masalah struktural"): for a pick on the chart every floating surface over it steps
   aside and comes back as it was (ui/aside.ts, rangeSelect.ts). Top brokers' window over the chart: Custom, Select on chart: hidden
   while choosing (its dim too), a drag under it sets its period, back with the focus on Custom; Esc: back unchanged; the Broker
   summary window likewise; Alt+B while a window covers the chart; a floating indicator dialog's "On chart" (FL18's Anchor date):
   hidden, back with the date and the focus on the field, open (the press on the chart was the pick's, not a click outside); Esc
   gives it back with the focus on "On chart"; the drawer at 1024 px: hidden, back open with the period set */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('rf35 ' + e.message));
  await p.addInitScript(() => { if (sessionStorage.getItem('r35')) return; sessionStorage.setItem('r35', '1'); localStorage.setItem('ml.broker.collapsed', '0'); localStorage.setItem('ml.stats.collapsed', '1');
    localStorage.setItem('ml.win.acc', JSON.stringify({ x:300, y:150, w:640, h:460 })); localStorage.setItem('ml.win.bs', JSON.stringify({ x:260, y:170, w:820, h:500 }));
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL18', params:{} }])) });
  await p.goto(origin + '/terminal-app/'); await booted(p, 3500);
  const F = R.rf35 = {}, W = k => `.fw[data-win="${k}"]`;
  const pickIn = async (k, how) => {                         // Custom -> Select on chart in window k, then `how` (a drag or Esc)
    await p.evaluate(s => document.querySelector(s + ' [data-k="p"][data-v="custom"]').click(), W(k)); await p.waitForSelector('.rc-pop [data-chart]', { timeout:5000 });
    await p.click('.rc-pop [data-chart]'); await p.waitForTimeout(250);
    const during = { win:await surfOf(p, W(k)), dim:await surfOf(p, '.fw-dim'), cal:await p.evaluate(() => !!document.querySelector('.rc-pop')) };
    const sub0 = await p.evaluate(s => document.querySelector(s + ' .fw-sub').textContent, W(k));
    if (how === 'esc') { await p.keyboard.press('Escape'); await p.waitForTimeout(300) }
    else { const a = await xOfShare(p, .35), z = await xOfShare(p, .65); await dragAcross(p, a.x, z.x, 300); during.days = [a.d, z.d] }
    const after = { win:await surfOf(p, W(k)), dim:await p.evaluate(() => { const d = document.querySelector('.fw-dim'); return !!d && !d.hasAttribute('data-aside') && getComputedStyle(d).visibility === 'visible' }),
      sub:await p.evaluate(s => document.querySelector(s + ' .fw-sub').textContent, W(k)), custom:await p.evaluate(s => document.querySelector(s + ' [data-k="p"][data-v="custom"]').classList.contains('active'), W(k)), focus:await focusOf(p) };
    return { during, sub0, after };
  };
  await p.evaluate(() => document.querySelector('.st[data-sec="acc"] .st-pop').click()); await p.waitForSelector(W('acc') + ' [data-v="custom"]'); await p.waitForTimeout(500);
  F.over = await p.evaluate(s => { const w = document.querySelector(s).getBoundingClientRect(), c = document.querySelector('.chart-wrap').getBoundingClientRect(); return Math.min(w.right, c.right) - Math.max(w.left, c.left) > 100 }, W('acc'));
  F.acc = await pickIn('acc', 'drag');
  await p.screenshot({ path:`${SP}/look11_rf35_acc_after.png` });
  check('RF35 Top brokers window over the chart: Custom → Select on chart steps it (and the page\'s dim) aside, the calendar gone; a drag under it sets its period; it comes back with the period set and the focus on Custom',
    F.over && steppedAside(F.acc.during.win) && steppedAside(F.acc.during.dim) && !F.acc.during.cal && cameBack(F.acc.after.win) && F.acc.after.dim && F.acc.after.custom
      && F.acc.after.sub !== F.acc.sub0 && /sessions/.test(F.acc.after.sub) && F.acc.after.focus === 'acc|button|p|custom|Custom', F.acc);
  F.accEsc = await pickIn('acc', 'esc');
  check('RF35 Top brokers window: Esc during the pick brings it back unchanged (its period as it was), the focus on Custom',
    steppedAside(F.accEsc.during.win) && cameBack(F.accEsc.after.win) && F.accEsc.after.sub === F.accEsc.sub0 && F.accEsc.after.focus === 'acc|button|p|custom|Custom', F.accEsc);
  await p.evaluate(s => document.querySelector(s + ' [data-act=close]').click(), W('acc')); await p.waitForTimeout(200);
  await p.evaluate(() => document.querySelector('.st[data-sec="bs"] .st-pop').click()); await p.waitForSelector(W('bs') + ' [data-v="custom"]'); await p.waitForTimeout(500);
  F.bs = await pickIn('bs', 'drag');
  check('RF35 Broker summary window over the chart: the same (aside while choosing, back with the period set, the focus on Custom)',
    steppedAside(F.bs.during.win) && cameBack(F.bs.after.win) && F.bs.after.custom && F.bs.after.sub !== F.bs.sub0 && F.bs.after.focus === 'bs|button|p|custom|Custom', F.bs);
  /* Alt+B with the window over the chart: the right panel's period from the chart, the window aside meanwhile */
  await p.evaluate(() => document.activeElement?.blur?.()); await p.waitForTimeout(150);
  const bsCustom = () => p.evaluate(() => !!document.querySelector('#bsBody')?.closest('.st')?.querySelector('.seg [data-n="custom"].active'));
  F.altB = { before:await bsCustom() };
  await p.keyboard.press('Alt+KeyB'); await p.waitForTimeout(300);
  F.altB.during = await surfOf(p, W('bs'));
  { const a = await xOfShare(p, .4), z = await xOfShare(p, .6); await dragAcross(p, a.x, z.x, 320) }
  F.altB.after = await surfOf(p, W('bs')); F.altB.panel = await bsCustom();
  check('RF35 Alt+B while the Broker summary window covers the chart: the window steps aside, the drag sets the right panel\'s period (Custom), the window comes back',
    steppedAside(F.altB.during) && cameBack(F.altB.after) && F.altB.panel, F.altB);
  await p.evaluate(s => document.querySelector(s + ' [data-act=close]').click(), W('bs')); await p.waitForTimeout(200);
  /* a floating settings dialog's date field: FL18's Anchor date, "On chart" */
  await p.evaluate(() => document.querySelector('.ind-row[data-def="FL18"] [data-act="cfg"]').click()); await p.waitForSelector('.idlg-back:not([hidden]) .idlg'); await p.waitForTimeout(300);
  const field = 'input[aria-label="Anchor date"]', onChart = field + ' + .idlg-btn';
  const dlgState = () => p.evaluate(f => ({ open:!document.querySelector('.idlg-back').hidden, value:document.querySelector('.idlg ' + f)?.value ?? null }), field);
  F.dlg = { before:await dlgState() };
  await p.click('.idlg ' + onChart); await p.waitForTimeout(250);
  F.dlg.during = await surfOf(p, '.idlg-back:not([hidden]) .idlg'); F.dlg.hostAside = await p.evaluate(() => document.querySelector('.idlg-back').hasAttribute('data-aside'));
  { const a = await xOfShare(p, .3), z = await xOfShare(p, .5); await dragAcross(p, a.x, z.x, 300); F.dlg.day = a.d }
  F.dlg.after = { ...(await dlgState()), box:await surfOf(p, '.idlg-back:not([hidden]) .idlg'), focus:await focusOf(p) };
  await p.click('.idlg ' + onChart); await p.waitForTimeout(250);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  F.dlg.esc = { ...(await dlgState()), box:await surfOf(p, '.idlg-back:not([hidden]) .idlg'), focus:await focusOf(p) };
  check('RF35 a floating indicator dialog\'s "On chart" (FL18 Anchor date): the dialog steps aside, the drag sets the date, it comes back open (the press on the chart is the pick\'s, not a click outside) with the focus on the date field; Esc brings it back open, the date kept, the focus on "On chart"',
    F.dlg.hostAside && F.dlg.during && F.dlg.during.vis === 'hidden' && !F.dlg.during.covers && F.dlg.after.open && F.dlg.after.value === F.dlg.day && cameBack(F.dlg.after.box)
      && /^dialog\|input\|\|\|Anchor date$/.test(F.dlg.after.focus) && F.dlg.esc.open && F.dlg.esc.value === F.dlg.day && cameBack(F.dlg.esc.box) && /^dialog\|button\|\|\|On chart$/.test(F.dlg.esc.focus), F.dlg);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  /* the drawer at 1024 px: the panel's Broker summary Custom → Select on chart */
  await p.setViewportSize({ width:1024, height:768 }); await p.waitForTimeout(600);
  await p.click('#rpDrawerBtn'); await p.waitForTimeout(500);
  const drawerOpen = () => p.evaluate(() => document.getElementById('workspace').classList.contains('rp-drawer'));
  F.drawer = { open:await drawerOpen() };
  await p.evaluate(() => document.querySelector('#bsBody').closest('.st').querySelector('.seg [data-n="7"], .seg [data-n="5"]')?.click()); await p.waitForTimeout(200);
  await p.evaluate(() => document.querySelector('#bsBody').closest('.st').querySelector('.seg [data-n="custom"]').click()); await p.waitForSelector('.rc-pop [data-chart]', { timeout:5000 });
  await p.click('.rc-pop [data-chart]'); await p.waitForTimeout(250);
  F.drawer.during = await surfOf(p, '#brokerPanel');
  { const a = await xOfShare(p, .4), z = await xOfShare(p, .6); await dragAcross(p, Math.min(a.x, 500), Math.min(z.x, 620), 300) }
  F.drawer.after = { box:await surfOf(p, '#brokerPanel'), open:await drawerOpen(), custom:await bsCustom() };
  await p.screenshot({ path:`${SP}/look11_rf35_drawer_after.png` });
  check('RF35 the drawer at 1024 px: Custom → Select on chart steps it aside; the press on the chart does not close it; it comes back open with the period set',
    F.drawer.open && steppedAside(F.drawer.during) && cameBack(F.drawer.after.box) && F.drawer.after.open && F.drawer.after.custom, F.drawer);
  await ctx.close();
}
/* RF35 in a multi-chart grid: chart 2's settings dialog (in its frame) steps aside for a pick on chart 2, the pick sets its date;
   chart 1 (the main page) never enters the pick */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
  await ctx.addInitScript(() => { if (window.parent !== window || sessionStorage.getItem('r35g')) return; sessionStorage.setItem('r35g', '1');
    localStorage.setItem('ml.symbol', 'BBRI'); localStorage.setItem('ml.tf', 'D'); localStorage.setItem('ml.broker.collapsed', '1');
    localStorage.setItem('ml.grid', JSON.stringify({ a:'2h', active:0, max:false, cells:{ 1:{ s:'BBRI' } }, sizes:{}, sync:{ symbol:false, interval:false, crosshair:false, time:false, range:false } }));
    localStorage.setItem('mc.1.ml.ind.v1', JSON.stringify([{ def:'FL18', params:{} }])) });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('rf35 grid ' + e.message));
  await p.goto(origin + '/terminal-app/');
  await p.waitForFunction(() => window.__mcChart?.ctx?.chart && [...document.querySelectorAll('.mc-frame')].filter(f => f.style.display !== 'none').every(f => f.contentWindow?.__mcChart?.ctx?.chart), null, { timeout:60000 }).catch(() => {});
  await p.waitForTimeout(3500);
  const G = R.rf35grid = {}, fr = p.frames().find(f => /cell=1/.test(f.url()));
  if (fr) {
    await fr.evaluate(() => document.querySelector('.ind-row[data-def="FL18"] [data-act="cfg"]')?.click()).catch(() => {}); await p.waitForTimeout(500);
    const ob = await fr.evaluate(() => { const b = document.querySelector('.idlg input[aria-label="Anchor date"] + .idlg-btn')?.getBoundingClientRect(); return b ? { x:b.left + b.width / 2, y:b.top + b.height / 2 } : null });
    if (ob) { await p.mouse.move(ob.x - 30, ob.y + 120); await p.mouse.move(ob.x, ob.y, { steps:4 }); await p.waitForTimeout(150); await p.mouse.click(ob.x, ob.y); await p.waitForTimeout(300) }
    G.during = await surfOf(fr, '.idlg-back:not([hidden]) .idlg'); G.hostAside = await fr.evaluate(() => document.querySelector('.idlg-back')?.hasAttribute('data-aside'));
    G.mainLayer = await p.evaluate(() => !!document.querySelector('.rs-layer'));
    const a = await xOfShare(fr, .3), z = await xOfShare(fr, .5), cy = await fr.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return r.top + r.height * .45 });
    if (a && z) { await p.mouse.move(a.x - 20, cy + 10); await p.mouse.move(a.x, cy, { steps:3 }); await p.waitForTimeout(150); await dragAcross(p, a.x, z.x, cy); G.day = a.d }
    G.after = { box:await surfOf(fr, '.idlg-back:not([hidden]) .idlg'), value:await fr.evaluate(() => document.querySelector('.idlg input[aria-label="Anchor date"]')?.value ?? null), open:await fr.evaluate(() => !document.querySelector('.idlg-back').hidden) };
  }
  check('RF35 in a multi-chart grid: chart 2\'s floating dialog steps aside for a pick on chart 2 ("On chart"), the drag on chart 2 sets its date, the dialog comes back open; chart 1 never enters a pick',
    !!fr && G.hostAside && G.during?.vis === 'hidden' && !G.mainLayer && G.after?.open && !!G.day && G.after.value === G.day.slice(0, 10) && cameBack(G.after.box), G);
  await ctx.close();
}

/* RF38 (the user 2026-12-19: "ketika broker di klik, maka akan menambah broker inventory (panel kanan, which sudah) dan
   menghilightnya di panel kanan broker inventory"): a broker clicked in the Top brokers window joins Broker inventory and is its one
   locked broker (its chip's lock and spotlight, the other chips faded); clicked again it stays locked; Ctrl+Z takes it off and
   gives the lock back as it was, Ctrl+Y adds and locks it again; a broker clicked in the panel's own Top brokers section moves the
   lock to it */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('rf38 ' + e.message));
  await p.addInitScript(() => { if (sessionStorage.getItem('r38')) return; sessionStorage.setItem('r38', '1'); localStorage.setItem('ml.broker.collapsed', '0'); localStorage.setItem('ml.stats.collapsed', '1');
    localStorage.setItem('ml.win.acc', JSON.stringify({ x:200, y:150, w:640, h:460 })) });
  await p.goto(origin + '/terminal-app/'); await booted(p, 3500);
  const F = R.rf38 = {};
  const inv = () => p.evaluate(() => { const root = document.querySelector('#invBody').closest('.st-body'), chips = [...root.querySelectorAll('.rp-chip[data-b]')];
    return { spot:root.classList.contains('inv-spot'), chips:chips.map(c => c.dataset.b), locked:chips.filter(c => c.classList.contains('lock')).map(c => c.dataset.b), lit:chips.filter(c => c.classList.contains('spot-on')).map(c => c.dataset.b) } });
  await p.evaluate(() => document.querySelector('.st[data-sec="acc"] .st-pop').click()); await p.waitForSelector('.fw[data-win="acc"] [data-b]'); await p.waitForTimeout(500);
  F.before = await inv();
  const X = await p.evaluate(have => [...document.querySelectorAll('.fw[data-win="acc"] [data-b]')].map(e => e.dataset.b).find(b => !have.includes(b)) || null, F.before.chips);
  F.X = X;
  await p.evaluate(x => document.querySelector(`.fw[data-win="acc"] [data-b="${x}"]`).click(), X); await p.waitForTimeout(500);
  F.picked = await inv();
  await p.evaluate(x => document.querySelector(`.fw[data-win="acc"] [data-b="${x}"]`).click(), X); await p.waitForTimeout(400);
  F.again = await inv();
  await p.evaluate(() => document.activeElement?.blur?.()); await p.keyboard.press('Control+KeyZ'); await p.waitForTimeout(500);
  F.undo = await inv();
  await p.keyboard.press('Control+KeyY'); await p.waitForTimeout(500);
  F.redo = await inv();
  await p.screenshot({ path:`${SP}/look11_rf38_window_pick.png` });
  check('RF38 a broker clicked in the Top brokers window joins Broker inventory as its one locked broker (lock, spotlight, the others faded); a second click keeps it; Ctrl+Z takes it off with the lock as before, Ctrl+Y adds and locks it again',
    !!X && F.picked.chips.includes(X) && F.picked.locked.join() === X && F.picked.lit.join() === X && F.picked.spot && F.again.locked.join() === X
      && !F.undo.chips.includes(X) && F.undo.locked.join() === F.before.locked.join() && F.redo.chips.includes(X) && F.redo.locked.join() === X, F);
  await p.evaluate(() => document.querySelector('.fw[data-win="acc"] [data-act=close]').click()); await p.waitForTimeout(200);
  const Y = await p.evaluate(x => [...document.querySelectorAll('.st[data-sec="acc"] [data-b]')].map(e => e.dataset.b).find(b => b !== x) || null, X);
  F.Y = Y;
  if (Y) { await p.evaluate(y => document.querySelector(`.st[data-sec="acc"] [data-b="${y}"]`).click(), Y); await p.waitForTimeout(500) }
  F.panel = await inv();
  check('RF38 a broker clicked in the panel\'s own Top brokers section becomes the one locked broker of Broker inventory', !!Y && F.panel.chips.includes(Y) && F.panel.locked.join() === Y, F.panel);
  await ctx.close();
}

/* RF34 (UD487 C, the user 2026-12-19: "mulai dari 2018 saja agar tidak ada blank space merah"): on a copy of the data whose daily
   prices start 30 broker sessions after the broker data (made up from the export), the Broker inventory window opens on the first
   session with a close, its note says the older broker sessions are reached by a zoom out or a move left; a zoom out reaches them
   (the note then names where the close starts); Reset zoom comes back to the first close. On the export (the broker data starting
   after the prices) it opens on the first broker session, with no such note */
{ const late = join(SP, 'look-late'); mkdirSync(late, { recursive:true });
  for (const f of readdirSync(DATA)) copyFileSync(join(DATA, f), join(late, f));
  const bk = JSON.parse(readFileSync(join(DATA, 'bk_BBRI.json'), 'utf8')).rows, days = [...new Set(bk.map(r => r[0]))].sort(), cut = days[30];
  const px = JSON.parse(readFileSync(join(DATA, 'px_BBRI.json'), 'utf8')); px.rows = px.rows.filter(r => r[0] >= cut); writeFileSync(join(late, 'px_BBRI.json'), JSON.stringify(px));
  const S2 = await serve(late, 'BBRI'), F = R.rf34 = { cut };
  const open = async (o) => { const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('rf34 ' + e.message));
    await p.addInitScript(() => { if (sessionStorage.getItem('r34')) return; sessionStorage.setItem('r34', '1'); localStorage.setItem('ml.broker.collapsed', '0'); localStorage.removeItem('ml.win.inv') });
    await p.goto(o + '/terminal-app/'); await booted(p, 3500);
    await p.evaluate(() => document.querySelector('.st[data-sec="inv"] .st-pop').click()); await p.waitForSelector('.fw[data-win="inv"] .iw-pane > svg', { timeout:15000 }); await p.waitForTimeout(900);
    return { ctx, p } };
  const view = p => p.evaluate(() => { const c = document.querySelector('.fw[data-win="inv"] .iw-chart'), v = c.__iw(); return { x0:+v.z[0].x0.toFixed(2), home:v.home, note:document.querySelector('.fw[data-win="inv"] .iw-znote').textContent } });
  { const { ctx, p } = await open(S2.origin);
    F.home = await view(p);
    await p.screenshot({ path:`${SP}/look11_rf34_late_home.png` });
    const P2 = '.fw[data-win="inv"] .iw-pane[data-p="2"]', sb = await p.locator(P2 + ' > svg').first().boundingBox();
    await p.mouse.move(sb.x + sb.width * .5, sb.y + sb.height * .4);
    for (let k = 0; k < 6; k++) { await p.mouse.wheel(0, 400); await p.waitForTimeout(120) }
    await p.waitForTimeout(900); F.out = await view(p);
    await p.evaluate(() => document.querySelector('.fw[data-win="inv"] .iw-pane[data-p="1"] > .zrs')?.click()); await p.waitForTimeout(1200);
    F.reset = await view(p);
    await ctx.close() }
  { const { ctx, p } = await open(origin); F.export = await view(p); await ctx.close() }
  await S2.close();
  check('RF34 the Broker inventory window opens on the first session with a daily close (30 broker sessions before it), its note says how to reach the older ones; a zoom out reaches them (the note names the close\'s start); Reset zoom returns to the first close; with the broker data starting after the prices it opens on its first session, no such note',
    F.home.x0 === 30 && F.home.home && /Broker data from .+ before the first close: zoom out or move left/.test(F.home.note) && F.out.x0 < 30 && /The close starts/.test(F.out.note)
      && F.reset.x0 === 30 && F.export.x0 === 0 && !/Broker data from/.test(F.export.note), F);
}

/* UD491 B (the user 2026-12-19: "B Terminal punya tombol Statistics kecil sendiri di sisi kiri"): inside EDGE (?in=edge) the
   Terminal's own Statistics opener sits in the toolbar's left corner over the drawing tools' column: clear of EDGE's reveal band
   (the left and top 4 px), the drawing tools, the chart's left axis and the symbol pill, its icon in its middle; it opens and
   closes the panel and shows its state; outside EDGE it is not shown (the Terminal's own folded rail is) */
for (const [nm, vp] of [['l1366', { width:1366, height:657 }], ['d1440', { width:1440, height:900 }]]) {
  const ctx = await b.newContext({ viewport:vp }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('ud491 ' + e.message));
  await p.addInitScript(() => { if (sessionStorage.getItem('u491')) return; sessionStorage.setItem('u491', '1'); localStorage.setItem('ml.stats.collapsed', '1'); localStorage.setItem('ml.broker.collapsed', '1') });
  await p.goto(origin + '/terminal-app/?in=edge'); await booted(p, 2500);
  const geo = () => p.evaluate(() => { const box = s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.width ? { l:r.left, t:r.top, r:r.right, b:r.bottom } : null };
    const ch = document.querySelector('#chart'), cr = ch.getBoundingClientRect(), lw = ch.__smoothNav.chart.priceScale('left').width(), o = document.getElementById('statsOpen');
    const svg = o.querySelector('svg'); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const sh of svg.querySelectorAll('rect,path')) { const bb = sh.getBBox(), m = sh.getScreenCTM(), h = .75;
      for (const [px, py] of [[bb.x - h, bb.y - h], [bb.x + bb.width + h, bb.y + bb.height + h]]) { const X = m.a * px + m.c * py + m.e, Y = m.b * px + m.d * py + m.f; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y) } }
    const ob = o.getBoundingClientRect();
    return { open:box('#statsOpen'), draw:box('.dr-bar'), axis:{ l:cr.left, t:cr.top, r:cr.left + lw, b:cr.bottom }, pill:box('#symbolPill'), bar:box('header.tvbar'),
      ink:[+((x0 + x1) / 2 - (ob.left + ob.width / 2)).toFixed(2), +((y0 + y1) / 2 - (ob.top + ob.height / 2)).toFixed(2)],
      expanded:o.getAttribute('aria-expanded'), active:o.classList.contains('active'), title:o.title, panel:!document.getElementById('workspace').classList.contains('left-collapsed') } });
  const apart = (a, c) => !a || !c || a.r <= c.l + .5 || c.r <= a.l + .5 || a.b <= c.t + .5 || c.b <= a.t + .5;
  const U = R['ud491_' + nm] = { shut:await geo() };
  await p.screenshot({ path:`${SP}/look11_ud491_${nm}.png`, clip:{ x:0, y:0, width:420, height:160 } });
  await p.click('#statsOpen'); await p.waitForTimeout(500); U.opened = await geo();
  await p.click('#statsOpen'); await p.waitForTimeout(500); U.closed = await geo();
  const g = U.shut;
  check(`UD491 B (${nm}): inside EDGE the Statistics opener stands in the toolbar's left corner, clear of the reveal band (4 px), the drawing tools, the left axis and the symbol pill, its icon in its middle; it opens the panel (pressed, "Close Statistics") and closes it`,
    !!g.open && g.open.l >= 4 && g.open.t >= 4 && g.open.b <= g.bar.b && apart(g.open, g.draw) && apart(g.open, g.axis) && apart(g.open, g.pill) && Math.abs(g.ink[0]) <= 1 && Math.abs(g.ink[1]) <= 1
      && g.expanded === 'false' && !g.panel && U.opened.panel && U.opened.expanded === 'true' && U.opened.active && U.opened.title === 'Close Statistics' && !U.closed.panel && U.closed.expanded === 'false' && !U.closed.active, U);
  await ctx.close();
}
{ const ctx = await b.newContext({ viewport:{ width:1366, height:768 } }), p = await ctx.newPage();
  await p.goto(origin + '/terminal-app/'); await booted(p, 1500);
  R.ud491_outside = await p.evaluate(() => getComputedStyle(document.getElementById('statsOpen')).display);
  check('UD491 B: outside EDGE the opener is not shown (the Terminal\'s own folded rail is)', R.ud491_outside === 'none', R.ud491_outside);
  await ctx.close();
}

/* UD496 B (the user 2026-12-19: "B naikkan ke 700 - tapi harus ada tombol auto pin supaya gak auto terlipat"): a user who never
   chose: at 657 px the Flow Timeline starts folded; pinned (its head's pin, pressed, with its tooltip) it opens and stays open after
   a reload and a resize to 600 px, `ml.flow.collapsed` untouched; the user's own fold still works while pinned and is kept; unpinned
   it folds by itself again at the next start; at 760 px it starts open */
{ const F = R.ud496 = {};
  const st = p => p.evaluate(() => { const b = document.getElementById('flowPin'); return { folded:document.querySelector('.main-col').classList.contains('flow-collapsed'), pressed:b?.getAttribute('aria-pressed'), title:b?.title || '',
    stored:localStorage.getItem('ml.flow.collapsed'), pin:localStorage.getItem('ml.flow.pin'), h:innerHeight } });
  { const ctx = await b.newContext({ viewport:{ width:1366, height:657 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('ud496 ' + e.message));
    await p.addInitScript(() => { if (sessionStorage.getItem('u496')) return; sessionStorage.setItem('u496', '1'); localStorage.removeItem('ml.flow.collapsed'); localStorage.removeItem('ml.flow.pin'); localStorage.setItem('ml.broker.collapsed', '1') });
    await p.goto(origin + '/terminal-app/?in=edge'); await booted(p, 1500);
    F.start = await st(p);
    await p.click('#flowPin'); await p.waitForTimeout(400); F.pinned = await st(p);
    { const h = await p.locator('#flowHead').boundingBox(); await p.screenshot({ path:`${SP}/look11_ud496_pinned.png`, clip:{ x:0, y:h.y, width:Math.min(720, h.width), height:h.height } }) }
    await p.reload(); await booted(p, 1500); F.reload = await st(p);
    await p.setViewportSize({ width:1366, height:600 }); await p.waitForTimeout(700); F.resized = await st(p);
    await p.click('#flowCollapse'); await p.waitForTimeout(300); await p.reload(); await booted(p, 1500); F.ownFold = await st(p);
    await p.click('#flowCollapse'); await p.waitForTimeout(300); await p.evaluate(() => localStorage.removeItem('ml.flow.collapsed'));
    await p.click('#flowPin'); await p.waitForTimeout(200); await p.setViewportSize({ width:1366, height:657 }); await p.reload(); await booted(p, 1500); F.unpinned = await st(p);
    await ctx.close() }
  { const ctx = await b.newContext({ viewport:{ width:1366, height:760 } }), p = await ctx.newPage();
    await p.addInitScript(() => { if (sessionStorage.getItem('u496b')) return; sessionStorage.setItem('u496b', '1'); localStorage.removeItem('ml.flow.collapsed'); localStorage.removeItem('ml.flow.pin') });
    await p.goto(origin + '/terminal-app/?in=edge'); await booted(p, 1500); F.tall = await st(p); await ctx.close() }
  check('UD496 B: at 657 px a new user\'s Flow Timeline starts folded; pinned it opens (pressed, its tooltip) and stays open after a reload and a resize to 600 px, its fold choice untouched; the user\'s own fold still works pinned; unpinned it folds by itself again; at 760 px it starts open',
    F.start.folded && F.start.pressed === 'false' && /^Pin open/.test(F.start.title) && !F.pinned.folded && F.pinned.pressed === 'true' && /^Pinned open/.test(F.pinned.title) && F.pinned.stored === null && F.pinned.pin === '1'
      && !F.reload.folded && F.reload.pressed === 'true' && !F.resized.folded && F.ownFold.folded && F.ownFold.stored === '1' && F.unpinned.folded && F.unpinned.pin === null && F.unpinned.stored === null && !F.tall.folded, F);
}

/* M964 (KS-34): Search markets squeezed to its icon: the icon alone, in the box's middle within 1 px both ways (the probe's measure:
   the drawn shapes' box against the box's), its name and key hint not drawn; wide, its name shows. 1152 px with the right panel
   open (the probe's finding), and narrower and wider bars */
for (const [nm, vp, stats] of [['w1152', { width:1152, height:720 }, '1'], ['w1152s', { width:1152, height:720 }, '0'], ['w1280', { width:1280, height:800 }, '0'], ['w1440', { width:1440, height:900 }, '1']]) {
  const ctx = await b.newContext({ viewport:vp }), p = await ctx.newPage();
  await p.addInitScript(s => { if (sessionStorage.getItem('m964')) return; sessionStorage.setItem('m964', '1'); localStorage.setItem('ml.broker.collapsed', '0'); localStorage.setItem('ml.stats.collapsed', s) }, stats);
  await p.goto(origin + '/terminal-app/?in=edge'); await booted(p, 2000);
  const m = R['m964_' + nm] = await p.evaluate(() => { const s = document.getElementById('symSearch'), r = s.getBoundingClientRect(), svg = s.querySelector('svg'), span = s.querySelector('span');
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const sh of svg.querySelectorAll('circle,path')) { const bb = sh.getBBox(), mm = sh.getScreenCTM(), h = (parseFloat(getComputedStyle(sh).strokeWidth) || 0) / 2;
      for (const [px, py] of [[bb.x - h, bb.y - h], [bb.x + bb.width + h, bb.y + bb.height + h]]) { const X = mm.a * px + mm.c * py + mm.e, Y = mm.b * px + mm.d * py + mm.f; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y) } }
    return { w:+r.width.toFixed(1), words:getComputedStyle(span).display !== 'none' && span.getBoundingClientRect().width > 0, dx:+((x0 + x1) / 2 - (r.left + r.width / 2)).toFixed(2), dy:+((y0 + y1) / 2 - (r.top + r.height / 2)).toFixed(2) } });
  const iconOnly = m.w <= 72.5;
  check(`M964 (${nm}): Search markets ${iconOnly ? 'squeezed to its icon: the icon alone in the box\'s middle within 1 px' : 'wide: its name shows'} (box ${m.w} px)`,
    iconOnly ? !m.words && Math.abs(m.dx) <= 1 && Math.abs(m.dy) <= 1 : m.words, m);
  await ctx.close();
}
/* ERRORS M1149 (the user 2026-12-25: "ini adalah column chart warna hijau, tapi dia seperti tertutup background warna abu-abu tipis") */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('pane veil ' + e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('pv')) { sessionStorage.setItem('pv', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify(['FL10', 'macd', 'rsi'].map(def => ({ def, params:{} })))) } });
  await p.goto(origin + '/terminal-app/?in=edge'); await booted(p, 3000);
  const V = R.paneVeil = {}, row = '.ind-row.in-pane[data-def="FL10"]';
  V.rows = await p.evaluate(() => [...document.querySelectorAll('.ind-row.in-pane')].map(r => { const bg = e => getComputedStyle(e).backgroundColor.replace(/\s/g, ''), v = r.querySelector(':scope > b'), k = r.querySelector('.ind-k');
    return { def:r.dataset.def, row:bg(r), name:bg(k), fig:v && v.textContent.trim() ? bg(v) : 'none', size:getComputedStyle(k).fontSize, wide:Math.round(r.offsetWidth), words:Math.round((v || k).getBoundingClientRect().right - r.getBoundingClientRect().left) } }));
  const level = () => p.evaluate(() => Math.max(...[...document.querySelectorAll('.ind-row')].filter(r => r.offsetWidth).map(r => { const ink = e => { const t = document.createTreeWalker(e, 4); let n; while ((n = t.nextNode()) && !n.data.trim()); if (!n) return null; const g = document.createRange(); g.selectNodeContents(n); const q = g.getClientRects()[0]; return q ? q.top + q.height / 2 : null };
    const a = ink(r.querySelector('.ind-k')), v = r.querySelector(':scope > b'), c = v && ink(v); return a === null || c === null || c === undefined ? 0 : Math.abs(a - c) })));
  V.level = [await level()]; await p.setViewportSize({ width:960, height:760 }); await p.waitForTimeout(1200); V.level.push(await level()); await p.setViewportSize({ width:1440, height:900 }); await p.waitForTimeout(1200);
  /* the pane's drawing without its row, the pointer away from it */
  const drawn = async () => { await p.mouse.move(700, 120); const t = await p.addStyleTag({ content:'.ind-row.in-pane,.ind-move{visibility:hidden!important}' }); await p.waitForTimeout(900);
    const q = await p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x:r.left, y:r.top, width:r.width - 90, height:60 } }, row), png = (await p.screenshot({ clip:q })).toString('base64'); await t.evaluate(e => e.remove()); return png };
  const plot = async v => { await p.hover(`${row} .ind-k`); await p.click(`${row} > [data-act="cfg"]`); await p.waitForTimeout(500);
    V.set = await p.evaluate(v => { const q = [...document.querySelectorAll('select')].find(x => x.offsetWidth && /Histogram/.test(x.textContent)); const o = q && [...q.options].find(o => o.textContent.trim() === v); if (!o) return false; q.value = o.value; q.dispatchEvent(new Event('input', { bubbles:true })); q.dispatchEvent(new Event('change', { bubbles:true })); return true }, v);
    await p.locator('[role="dialog"] button:text-is("Ok")').click(); await p.waitForTimeout(900) };
  const d0 = await drawn(); await plot('Line'); const d1 = await drawn(); await plot('Histogram'); const d2 = await drawn(); V.line = d1 !== d0; V.same = d2 === d0;
  check('pane title: no veil across the row, one behind the name and the figures only, 10 px, both on one line (1440 and 960 px); a plot changed to Line and back to Histogram is drawn as before (its room for the title kept)',
    V.rows.length === 3 && V.rows.every(x => x.row === 'rgba(0,0,0,0)' && x.name === 'rgba(255,255,255,0.86)' && ['none', 'rgba(255,255,255,0.86)'].includes(x.fig) && x.size === '10px' && x.words < x.wide / 2) && V.level.every(d => d <= 1) && V.set && V.line && V.same, V);
  await ctx.close() }
/* UD657 (the user 2026-12-25: "banyak space kosong yang sebenarnya bisa digunakan untuk membuat indikator terlihat lebih jelas";
   "Bangun pilihan B"): as a chart opens, an indicator's own pane is drawn up to 8 % under its top; filter boxes on its title row
   stand clear of the bars; pointing at the title moves nothing that is drawn. Read from the pixels of FL10's green bars. */
for (const flt of ['0', '1']) { const ctx = await b.newContext({ viewport:{ width:1440, height:1000 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('pane room ' + e.message));
  await p.addInitScript(f => { localStorage.setItem('ml.ind.filters', f); localStorage.setItem('ml.ind.v1', JSON.stringify(['FL10', 'macd', 'rsi'].map(def => ({ def, params:{} })))) }, flt);
  await p.goto(origin + '/terminal-app/?in=edge'); await booted(p, 3000);
  const M = R['paneRoom_' + (flt === '1' ? 'filters' : 'plain')] = {}, look = async () => {
    const q = await p.evaluate(() => { const r = [...document.querySelectorAll('.ind-row.in-pane')].map(x => x.getBoundingClientRect()); return { x:r[0].left, y:r[0].top - 6, w:r[0].width, h:r[1].top - r[0].top, row:r[0].height + 6 } });
    const t = await p.addStyleTag({ content:'.ind-row.in-pane,.ind-move{visibility:hidden!important}' }); await p.waitForTimeout(250);
    const png = (await p.screenshot({ clip:{ x:q.x, y:q.y, width:q.w - 2, height:q.h - 2 } })).toString('base64'); await t.evaluate(e => e.remove());
    const [top, n] = await p.evaluate(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; let top = -1, n = 0; for (let y = 2; y < c.height; y++) for (let x = 0; x < c.width; x++) { const k = 4 * (y * c.width + x); if (d[k + 1] - d[k] > 90) { if (top < 0) top = y; n++ } } return [top, n] }, png);
    return { pane:Math.round(q.h), row:Math.round(q.row), top, n } };
  await p.mouse.move(700, 130); await p.waitForTimeout(800); M.rest = await look();
  await p.hover('.ind-row.in-pane[data-def="FL10"] .ind-k'); await p.waitForTimeout(900); M.at = await look();
  check(`pane room (${flt === '1' ? 'filters shown' : 'no filters'}): ${flt === '1' ? 'the bars stay under the filter boxes' : 'the highest bar within 14 % of the pane\'s top as the chart opens'}; pointing at the title moves no bar`,
    M.rest.n > 200 && M.at.top === M.rest.top && Math.abs(M.at.n - M.rest.n) <= M.rest.n * 0.005 && (flt === '1' ? M.rest.top >= M.rest.row : M.rest.top <= M.rest.pane * 0.14), M);
  await ctx.close() }
/* EXEC-LEGEND-COMPACT (UD655, in place of UD649 A) and EXEC-ADD-BROKER (UD651), the user 2026-12-25 (the legend beside TradingView's: "Ini tulisannya
   terlalu fat"; "opsi nambah broker disini (di loaders juga)", "opsi tuk add broker"; mockup mk25, "Bangun sesuai mockup"). With a
   mouse, at 1440 and 1152 px:
   - the price chart's legend rows stand 24 px apart, 20 px tall, their words 10 px, on a veil 86 % opaque, a hidden indicator's
     60 % ("10 px oke", "24 px OK", "Bangun dengan 60%"); a row under the pointer keeps every row where it was (its filters and
     buttons are as tall as the row), unless its filters do not fit one line and wrap under it as they did before;
   - a pane's title row has no veil of its own, its name and figures have (ERRORS M1149: the bars under the row's empty right part
     were pale), and a plot changed in the settings and back leaves the pane drawn as it was (its room for the title was lost);
   - Broker Inventory's and Loaders' rows have Add broker as their last button before Remove, in the row's middle; it opens the list
     under it, inside the window, with the indicator's brokers ticked; a tick adds the broker, the list stays open, Escape closes it
     and gives the focus back;
   - both boxes end their list with the Add broker button, at the first column's start, whole inside the box; a broker added to
     Loaders is listed under "Added by you" with its × and is still there after a reload; an empty Broker Inventory says so and
     shows the button. */
for (const [nm, vp] of [['w1440', { width:1440, height:900 }], ['w1152', { width:1152, height:720 }]]) {
  const ctx = await b.newContext({ viewport:vp }), p = await ctx.newPage(); p.on('pageerror', e => errs.push('addb ' + e.message));
  await p.addInitScript(() => { if (sessionStorage.getItem('addb')) return; sessionStorage.setItem('addb', '1');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'bollinger', params:{} }, { def:'FL52', params:{} }, { def:'FL17', params:{} }, { def:'FL51', params:{} }])) });
  await p.goto(origin + '/terminal-app/?in=edge'); await booted(p, 3000);
  const G = R['addb_' + nm] = {};
  await p.evaluate(() => { for (const d of ['bollinger', 'FL17']) document.querySelector(`.ind-row[data-def="${d}"] [data-act="eye"]`).click() });
  await p.mouse.move(vp.width / 2, vp.height / 2); await p.waitForTimeout(400);
  const rows = () => p.evaluate(() => [...document.querySelectorAll('.chart-legend > .ind-row')].filter(r => r.offsetWidth).map(r => { const q = r.getBoundingClientRect(); return [+q.top.toFixed(1), +q.height.toFixed(1)] }));
  const r0 = G.rows = await rows();
  G.look = await p.evaluate(() => [...document.querySelectorAll('.chart-legend > .ind-row')].filter(r => r.offsetWidth).map(r => { const v = r.querySelector(':scope > b');
    return { off:r.classList.contains('off'), veil:getComputedStyle(r).backgroundColor, name:getComputedStyle(r.querySelector('.ind-k')).fontSize, fig:v && v.textContent.trim() ? getComputedStyle(v).fontSize + (v.offsetWidth ? '' : ' not shown') : '10px' } }));
  G.moved = {};
  for (const d of ['FL52', 'FL51', 'FL17', 'bollinger']) { await p.hover(`.ind-row[data-def="${d}"] .ind-k`); await p.waitForTimeout(350); const r1 = await rows();
    /* a row whose filters do not fit the legend's width wraps them under it, as before the change (1152 px, four filters): only then may a row move */
    const wrapped = await p.evaluate(d => { const f = document.querySelector(`.ind-row[data-def="${d}"] .ind-flt`); return !!f && f.getBoundingClientRect().height > 30 }, d);
    G.moved[d] = !wrapped && (r1.length !== r0.length || r1.some((q, i) => Math.abs(q[0] - r0[i][0]) > 0.5 || q[1] > 20.5)); if (wrapped) (G.wrapped ||= []).push(d) }
  check(`legend (${nm}): rows 24 px apart and 20 px tall, words and figures 10 px, the veil 86 % and a hidden indicator's 60 %, its figures shown; a row under the pointer moves no row`,
    r0.length >= 5 && r0.every((q, i) => q[1] <= 20.5 && (!i || Math.abs(q[0] - r0[i - 1][0] - 24) <= 0.5)) && G.look.filter(x => x.off).length === 2
      && G.look.every(x => x.name === '10px' && x.fig === '10px' && x.veil.replace(/\s/g, '') === (x.off ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.86)')) && Object.values(G.moved).every(v => !v), G);
  /* the row's Add broker */
  const A = G.add = {};
  for (const d of ['FL52', 'FL51']) { await p.hover(`.ind-row[data-def="${d}"] .ind-k`); await p.waitForTimeout(300);
    A[d] = await p.evaluate(d => { const r = document.querySelector(`.ind-row[data-def="${d}"]`), q = r.getBoundingClientRect(), shown = [...r.querySelectorAll(':scope > button.ind-eye')].filter(x => x.getBoundingClientRect().width > 0);
      const a = r.querySelector(':scope > [data-act="addb"]'), aq = a.getBoundingClientRect();
      return { acts:shown.map(x => x.dataset.act), dy:+((aq.top + aq.height / 2) - (q.top + q.height / 2)).toFixed(1), label:a.dataset.label, size:[aq.width, aq.height] } }, d) }
  await p.hover('.ind-row[data-def="FL52"] .ind-k'); await p.waitForTimeout(250);
  await p.click('.ind-row[data-def="FL52"] > [data-act="addb"]'); await p.waitForTimeout(400);
  const list = () => p.evaluate(() => { const q = document.querySelector('.ba-pop'); if (!q || q.hidden) return null; const r = q.getBoundingClientRect(), o = [...q.querySelectorAll('.fl-opt')];
    return { in:r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, w:Math.round(r.width), ticked:[...q.querySelectorAll('.fl-list input:checked')].map(i => i.value).sort().join(','), n:o.length,
      count:q.querySelector('.fl-count').textContent, hint:q.querySelector('.ba-hint').textContent, cut:o.filter(l => l.scrollWidth > l.clientWidth + 1).length, focus:document.activeElement === q.querySelector('.fl-search') } });
  const invList = () => p.evaluate(() => [...document.querySelectorAll('.ind-box[data-def="FL52"] tr[data-hl]')].map(r => r.dataset.hl + (r.querySelector('.ldb-am') ? 'a' : '')));
  A.open = await list(); A.before = await invList();
  A.under = await p.evaluate(() => { const b = document.querySelector('.ind-row[data-def="FL52"] > [data-act="addb"]').getBoundingClientRect(), q = document.querySelector('.ba-pop').getBoundingClientRect(); return +(q.top - b.bottom).toFixed(1) });
  const fresh = await p.evaluate(() => [...document.querySelectorAll('.ba-pop .fl-list input:not(:checked)')][0]?.value);
  await p.keyboard.type(fresh); await p.waitForTimeout(200); A.typed = await p.evaluate(() => [...document.querySelectorAll('.ba-pop .fl-opt input')].map(i => i.value));
  await p.keyboard.press('Enter'); await p.waitForTimeout(700); A.afterEnter = await list(); A.after = await invList();
  await p.keyboard.press('Escape'); await p.waitForTimeout(250); A.closed = await list(); A.focusBack = await p.evaluate(() => document.activeElement?.dataset?.act || null);
  check(`Add broker in the legend row (${nm}): the last button before Remove on Broker Inventory and Loaders, in the row's middle; its list opens under it inside the window with the chart's brokers ticked and no name cut; a typed code and Enter add that broker without the A of Auto-pick, the list stays open; Escape closes it and gives the focus back`,
    ['FL52', 'FL51'].every(d => A[d].acts.at(-2) === 'addb' && A[d].acts.at(-1) === 'del' && Math.abs(A[d].dy) <= 1 && A[d].label === 'Add broker' && A[d].size.every(v => v === 20))
      && A.open && A.open.in && A.open.focus && A.open.cut === 0 && A.open.ticked === A.before.map(x => x.replace(/a$/, '')).sort().join(',') && /^\d+\/\d+$/.test(A.open.count) && A.under >= 2 && A.under <= 10
      && A.typed[0] === fresh && A.afterEnter && A.afterEnter.ticked === fresh && A.after.includes(fresh) && A.closed === null && A.focusBack === 'addb', A);
  /* the boxes */
  const B = G.box = {};
  const btn = d => p.evaluate(d => { const box = document.querySelector(`.ind-box[data-def="${d}"]`), bq = box.getBoundingClientRect(), b = box.querySelector('[data-act="addb"]'); if (!b) return null; b.scrollIntoView({ block:'nearest' });
    const q = b.getBoundingClientRect(), first = box.querySelector('tbody tr[data-hl] .ldb-b')?.getBoundingClientRect(), cs = getComputedStyle(b), sv = b.querySelector('svg').getBoundingClientRect();
    return { in:q.left >= bq.left && q.right <= bq.right && q.bottom <= bq.bottom + 0.5, dx:first ? +(q.left - first.left).toFixed(1) : null, h:q.height, text:b.textContent.trim(), style:cs.borderTopStyle, wrap:cs.whiteSpace,
      icon:+((sv.top + sv.height / 2) - (q.top + q.height / 2)).toFixed(1), last:!!b.closest('tfoot') && b.closest('table') === box.querySelector('.ldb-t') } }, d);
  B.inv = await btn('FL52'); B.ld = await btn('FL51');
  await p.click('.ind-box[data-def="FL51"] [data-act="addb"]'); await p.waitForTimeout(400); B.ldOpen = await list();
  const mine = await p.evaluate(() => { const top = new Set([...document.querySelectorAll('.ind-box[data-def="FL51"] tr[data-hl]')].map(r => r.dataset.hl)); return [...document.querySelectorAll('.ba-pop .fl-list input')].map(i => i.value).find(v => !top.has(v)) });
  await p.click(`.ba-pop input[value="${mine}"]`); await p.waitForTimeout(700);
  const ldRows = () => p.evaluate(() => [...document.querySelectorAll('.ind-box[data-def="FL51"] tbody tr')].map(r => r.classList.contains('ldb-grp') ? '[' + r.textContent.trim() + ']' : r.dataset.hl + (r.querySelector('.ldb-rmx') ? ' x' : '')));
  B.ldAdded = await ldRows(); B.ldStill = await list(); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.reload(); await booted(p, 3000); B.ldReload = await ldRows();
  await p.click(`.ind-box[data-def="FL51"] [data-rmx="${mine}"]`); await p.waitForTimeout(600); B.ldRemoved = await ldRows();
  await p.click('.ind-box[data-def="FL52"] .ldb-sw[data-act="autooff"]'); await p.waitForTimeout(500);
  for (let i = 0; i < 14; i++) { const x = await p.$('.ind-box[data-def="FL52"] .ldb-rm'); if (!x) break; await x.click(); await p.waitForTimeout(300) }
  B.empty = await p.evaluate(() => { const box = document.querySelector('.ind-box[data-def="FL52"]'), e = box.querySelector('.ldb-empty'), b = e?.querySelector('[data-act="addb"]'), bq = box.getBoundingClientRect(), q = b?.getBoundingClientRect();
    return { text:e?.firstChild?.textContent.trim() || null, btn:!!b, in:!!q && q.left >= bq.left && q.right <= bq.right && q.bottom <= bq.bottom + 0.5 } });
  check(`Add broker in the boxes (${nm}): the list's foot in both, one line, a dashed outline, its left edge on the rows' line marks, whole inside the box, its icon in its middle; Loaders' list opens inside the window with no broker ticked and a count of 5; a broker ticked is listed under "Added by you" with its ×, the list stays open, the row is there after a reload and leaves by its ×; an empty Broker Inventory says so and shows the button`,
    [B.inv, B.ld].every(x => x && x.in && x.last && x.text === 'Add broker' && x.style === 'dashed' && x.wrap === 'nowrap' && x.h === 24 && Math.abs(x.dx) <= 1 && Math.abs(x.icon) <= 1)
      && B.ldOpen && B.ldOpen.in && B.ldOpen.ticked === '' && B.ldOpen.count === '0/5' && B.ldOpen.cut === 0
      && !!mine && B.ldAdded.at(-1) === mine + ' x' && B.ldAdded.at(-2) === '[Added by you · 1]' && B.ldStill && B.ldStill.ticked === mine
      && B.ldReload.join('|') === B.ldAdded.join('|') && !B.ldRemoved.some(x => /Added by you/.test(x)) && B.ldRemoved.length === B.ldAdded.length - 2
      && B.empty.text === 'No broker on this list yet.' && B.empty.btn && B.empty.in, B);
  await ctx.close();
}
/* UD813 (the user 2026-12-25: "Kerjakan A, B, 6, 13"), ERRORS M1404-M1413 and M1420: what the small findings changed, as drawn:
   the note of a number field under the field, never over its border, with its own reason; an empty field keeps its value;
   a mark reads Yes/No; a monthly chart too short for an indicator says how much it needs; words on a weekly chart count weeks;
   a height dragged between two panes stays through a move and its Undo; a box not dragged stays where it is; no axis label
   under a last-value badge; a window stays whole when the page gets narrower. */
{
  const ctx = await b.newContext({ viewport:{ width:1440, height:1000 } }), S = R.small = {};
  const page = async (inds, ls = {}) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push('small ' + e.message));
    await p.goto(origin + '/terminal-app/'); await p.evaluate(([i, l]) => { localStorage.clear(); localStorage.setItem('ml.ind.v1', JSON.stringify(i)); localStorage.setItem('ml.broker.collapsed', '1'); for (const k in l) localStorage.setItem(k, l[k]) }, [inds, ls]);
    await p.reload(); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(1500); return p };
  const heights = p => p.evaluate(() => [...document.querySelectorAll('#chart table tr')].filter(r => r.offsetHeight > 30 && r.querySelector('canvas')).map(r => r.offsetHeight));
  const legend = (p, d) => p.evaluate(d => document.querySelector(`.ind-row[data-def="${d}"]`)?.innerText.replace(/\s+/g, ' ').trim(), d);
  { const p = await page([{ def:'sma', params:{ length:50 } }]);
    await p.evaluate(() => document.querySelector('.ind-row[data-def="sma"] [data-act="cfg"]').click()); await p.waitForTimeout(300);
    const f = p.locator('.idlg .idlg-row input.idlg-in').first();
    S.field = []; for (const v of ['20.5', '', '9000']) { await f.fill('50'); await f.press('Tab'); await f.fill(v); await f.press('Tab'); await p.waitForTimeout(120);
      S.field.push(await p.evaluate(() => { const i = document.querySelector('.idlg .idlg-row input.idlg-in'), n = i.closest('.idlg-row').querySelector('.idlg-clamp'); return [i.value, n?.textContent, n ? +(n.getBoundingClientRect().top - i.getBoundingClientRect().bottom).toFixed(1) : null] })) }
    check('settings field: a decimal is rounded and said so, an empty field keeps its number, a number out of range names the range; the note stands under the field, not over its border',
      S.field[0][0] === '21' && /^Rounded to 21/.test(S.field[0][1]) && S.field[1][0] === '50' && /^Kept 50/.test(S.field[1][1]) && S.field[2][0] === '5000' && /allowed range is 1–5000/.test(S.field[2][1]) && S.field.every(x => x[2] >= 0), S.field); await p.close() }
  { const p = await page([{ def:'rsi' }, { def:'macd' }, { def:'inside_bar' }]); S.mark = await legend(p, 'inside_bar');
    check('a mark reads Yes or No with its name', /Inside bar (Yes|No)/.test(S.mark) && !/\b[01]\.0\b/.test(S.mark), S.mark);
    S.h0 = await heights(p); const at = await p.evaluate(() => { const e = [...document.querySelectorAll('#chart td div')].find(d => d.style.cursor === 'row-resize' && d.offsetHeight > 0 && d.offsetHeight < 20).getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2] });
    await p.mouse.move(...at); await p.mouse.down(); for (let k = 1; k <= 6; k++) await p.mouse.move(at[0], at[1] - 10 * k); await p.mouse.up(); await p.waitForTimeout(300); S.h1 = await heights(p);
    await p.evaluate(() => document.querySelector('.ind-move [data-dir="1"]').click()); await p.waitForTimeout(400); S.h2 = await heights(p);
    await p.keyboard.press('Control+z'); await p.waitForTimeout(400); S.h3 = await heights(p);
    check('a pane height the user dragged stays: through Move down (it goes with its pane) and Undo', S.h1[1] - S.h0[1] > 40 && Math.abs(S.h2[2] - S.h1[1]) <= 3 && S.h3.every((h, k) => Math.abs(h - S.h1[k]) <= 3), [S.h0, S.h1, S.h2, S.h3]); await p.close() }
  { const p = await page([{ def:'FL52' }, { def:'FL51' }]); await p.waitForTimeout(700);
    const boxes = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.ind-box:not([hidden])')].map(x => { const r = x.getBoundingClientRect(); return [x.dataset.def, [Math.round(r.x), Math.round(r.y)]] })));
    S.b0 = await boxes(); const g = await p.evaluate(() => { const r = document.querySelector('.ind-box[data-def="FL52"] [data-drag]').getBoundingClientRect(); return [r.x + 20, r.y + 8] });
    await p.mouse.move(...g); await p.mouse.down(); await p.mouse.move(g[0] + 40, g[1] + 40, { steps:6 }); await p.mouse.up(); await p.waitForTimeout(300); S.b1 = await boxes();
    check('one box dragged: the other one stays where it was', S.b1.FL52[0] !== S.b0.FL52[0] && S.b1.FL51.join() === S.b0.FL51.join(), [S.b0, S.b1]); await p.close() }
  /* a released indicator (the public build holds no lab one) with a length no monthly history reaches: 500 months */
  { const p = await page([{ def:'sma', params:{ length:500 } }, { def:'FL12' }], { 'ml.tf':'M' }); S.short = await legend(p, 'sma');
    check('an indicator without enough history says how much it needs and how much there is', /Needs 500 months of history \([1-9]\d* so far\)/.test(S.short || ''), S.short); await p.close() }
  { const p = await page([]); await p.evaluate(() => localStorage.setItem('ml.broker.collapsed', '0')); await p.reload(); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(1500);
    const open = await p.$('button[title="Open Broker summary in a window"], button[aria-label="Open Broker summary in a window"]');
    if (open) { await open.click(); await p.waitForTimeout(600); await p.setViewportSize({ width:820, height:720 }); await p.waitForTimeout(400);
      S.win = await p.evaluate(() => { const r = document.querySelector('.fw').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), innerWidth, Math.round(r.bottom), innerHeight] });
      check('a window stays whole when the page gets narrower and lower', S.win[0] >= 0 && S.win[1] <= S.win[2] && S.win[3] <= S.win[4], S.win) }
    await p.close() }
  await ctx.close();
}
console.log(JSON.stringify(R)); console.log('errs', errs); console.log(bad.length ? 'FAIL\n' + bad.join('\n') : 'PASS');
await b.close(); close(); process.exit(bad.length || errs.length ? 1 : 0);
