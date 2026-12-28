/* KNOWN SLOP probe (docs/known-slop/; EXEC-TERMINAL-REFINE R2, the user 2026-12-15: "main agent akan benchmark apakah
   slop2 ini ada di sesuatu yang baru di build tadi. Sebelum masuk ke main checking oleh subagents"). The main agent runs it
   on what was just built, at the design system's widths, before a check round. It measures the UI classes of
   KNOWN_SLOP.md that need no knowledge of the page (measure.mjs): KS-01 text cut or wrapped, KS-02 blank space (look),
   KS-03 a list's last row cut, KS-04 something past the screen, KS-06 a blue state line or a native checkbox, KS-08 text
   over text, KS-36 an icon off its badge's middle, KS-37 a template's codes shown, KS-38 a control row whose lines start at different edges or a group of controls split across lines; then each sticky head is scrolled under (KS-38: what scrolls must not show in the band above it or through it, stickyBands); then it walks the focus with Tab and measures each focus mark (KS-06: blue, or a ring and an outline at once).
   It is a first pass, not the page's look check: a page's own rules (equal gaps, whole rows beside a chart, its states)
   are measured by that page's check (UI_TABLES_LAYOUT.md section 4, CHART_INTERACTIONS.md).

   Usage: node docs/known-slop/probe/slop_probe.mjs <url or html file> [options]
     --widths 1440,1152,390,360   the widths (390 and below as a phone: touch, mobile); default these four; `laptop` is
                                  every width from 1152 to 1536 px in 32 px steps with 1280 and 1366 (KS-36, L5)
     --root <css>                 measure this part only (a dialog, a window, a panel)
     --frame <css>                a box that stands for the screen (the self-test's fixture); default the window
     --click <css>                click this before measuring (repeat for a sequence: open a menu, then a dialog)
     --wait <ms>                  wait after load and after each click; default 400
     --tabs <n>                   Tab presses for the focus walk; default 25, 0 for none
     --dark                       html.dark and data-theme="dark" before measuring (the pages follow the shell's theme)
     --terminal                   the Terminal: its own blue keyboard focus outline is its look (design system rule 11:
                                  decisions 12-14 do not reach it), reported as 'look'; a blue selected or open state
                                  still fails
     --shell                      a page shown inside the shell: each width above 430 px measured again as the page's own
                                  width, the screen less the shell's 56 px rail (static/index.html .side-nav), since a
                                  control row can break only there (ERRORS M943: "Expand all" and Reset at a 1152 px screen)
     --no-sticky                  skip the sticky heads' band (KS-36 stickyBands: it scrolls the page)
     --json <file>                write every row as JSON
     --strict                     exit 1 on 'look' rows too
   Exit 1 when a 'fail' row is found (a measured defect of a class); 'look' rows are facts to judge, printed with their px.
   Playwright: from beside this file, else the global npm folder ($PLAYWRIGHT_MODULE_DIR to name another). */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { measure } from './measure.mjs';

export function loadPlaywright() {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('slop_probe: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
}

const SIZES = { 1440:[1440, 900], 1152:[1152, 720], 390:[390, 844], 360:[360, 740] };
/** the shell's rail on a desktop window (static/index.html .side-nav width): a page inside the shell is this much narrower */
export const SHELL_RAIL = 56;
/** the laptop widths of KS-36 (UI_TABLES_LAYOUT.md L5, L9: 14" and 15.6" screens at 100% zoom) */
export const LAPTOP = [...Array.from({ length:13 }, (_, k) => 1152 + 32 * k), 1280, 1366].filter((w, i, a) => a.indexOf(w) === i).sort((a, b) => a - b);

/* KS-36 (EXEC-REFINE-17DEC RF22; UI_TABLES_LAYOUT.md L9): a sticky head covers the band between itself and the top of its
   scroll box, and what it holds, at every width, however many lines it takes. Each sticky head of the part measured is
   scrolled under twice while it stays stuck (40 and 80 px past where it sticks, as far as its box scrolls); the pixels of
   the band from the top of its scroll box to the head's bottom, across the head's width, are read both times: rows that
   scroll and show there change them, a covered band does not. A head that moves between the two (not stuck) or a box too
   short to scroll is skipped. Pixels, not hit-testing: a page's covering band may be a pseudo-element that lets the pointer
   through (pointer-events:none), which hit-testing would see through. */
export async function stickyBands(page, o = {}) {
  const heads = await page.evaluate(root => {
    const scope = root ? document.querySelector(root) : document.body; if (!scope) return [];
    const out = []; let boxes = 0;
    [...scope.querySelectorAll('*')].forEach(el => {
      const s = getComputedStyle(el);
      if (s.position !== 'sticky' || s.top === 'auto' || !el.offsetWidth || !el.offsetHeight) return;
      let box = null;
      for (let a = el.parentElement; a; a = a.parentElement) { const t = getComputedStyle(a); if (/(auto|scroll)/.test(t.overflowY) && a.scrollHeight > a.clientHeight + 1) { box = a; break } }
      const doc = !box, sc = box || document.scrollingElement;
      if (doc && sc.scrollHeight <= innerHeight + 1) return;
      el.dataset.ks36 = String(out.length); if (box && !box.dataset.ks36box) box.dataset.ks36box = String(boxes++);   // one id per box (it may hold several heads)
      const was = sc.scrollTop; sc.scrollTop = 0;
      const top0 = el.getBoundingClientRect().top - (doc ? 0 : box.getBoundingClientRect().top + box.clientTop);
      sc.scrollTop = was;
      const max = sc.scrollHeight - (doc ? innerHeight : box.clientHeight);
      out.push({ i:out.length, b:box ? box.dataset.ks36box : null, doc, top0, max, was, stickTop:parseFloat(s.top) || 0, name:el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/)[0] : '') });
    });
    return out;
  }, o.root || null);
  const rows = [];
  for (const h of heads) {
    const at = [h.top0 - h.stickTop + 40, h.top0 - h.stickTop + 80].map(v => Math.min(h.max, Math.max(0, v)));
    if (at[1] - at[0] < 8) continue;
    const shots = [];
    for (const y of at) {
      const g = await page.evaluate(([i, bi, doc, y]) => {
        const el = document.querySelector(`[data-ks36="${i}"]`), box = doc ? null : document.querySelector(`[data-ks36box="${bi}"]`);
        if (box) box.scrollIntoView({ block:'nearest' });   // a box below the fold is brought into view first
        (box || document.scrollingElement).scrollTop = y;
        /* the band reaches what the head holds below its own box too (a copy of the column heads hung under it) */
        return new Promise(ok => requestAnimationFrame(() => setTimeout(() => { const r = el.getBoundingClientRect(), b = box ? box.getBoundingClientRect() : { top:0 };
          const below = Math.max(r.bottom, ...[...el.querySelectorAll('*')].filter(k => k.offsetWidth && k.offsetHeight && getComputedStyle(k).visibility === 'visible').map(k => k.getBoundingClientRect())
            .filter(q => q.left < r.right && q.right > r.left && q.top <= r.bottom + 2).map(q => q.bottom));
          ok({ left:r.left, top:r.top, width:r.width, bottom:below, boxTop:box ? b.top + box.clientTop : 0 }) }, 120)));
      }, [h.i, h.b, h.doc, y]);
      // whole pixel rows inside the band (a fractional edge would take in a row of the list's pixels below the head)
      const vp = page.viewportSize(), y0 = Math.ceil(Math.max(0, g.boxTop)), y1 = Math.floor(Math.min(vp.height, g.bottom)) - 1, x0 = Math.ceil(Math.max(0, g.left)), x1 = Math.floor(Math.min(vp.width, g.left + g.width));
      if (y1 - y0 < 1 || x1 - x0 < 1) break;                                                       // the band is not on the screen
      shots.push({ g, png:await page.screenshot({ clip:{ x:x0, y:y0, width:x1 - x0, height:y1 - y0 } }) });
    }
    await page.evaluate(([bi, doc, y]) => { const sc = doc ? document.scrollingElement : document.querySelector(`[data-ks36box="${bi}"]`); if (sc) sc.scrollTop = y }, [h.b, h.doc, h.was]);
    if (shots.length < 2) continue;
    const [a, b] = shots;
    if (Math.abs(a.g.top - b.g.top) > 0.5 || Math.abs(a.g.bottom - b.g.bottom) > 0.5) continue;   // not stuck: it scrolled with the list
    /* the pixels that differ, read in the page; a scrollbar's thumb or an edge's anti-aliasing changes a few, a row of
       text scrolling through changes many (at least 12 on 2 pixel rows) */
    const diff = a.png.equals(b.png) ? { n:0, rows:0 } : await page.evaluate(async ([x, y]) => {
      const load = async s => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
        const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height) };
      const A = await load(x), B = await load(y); if (A.width !== B.width || A.height !== B.height) return { n:1e9, rows:1e9 };
      let n = 0; const ys = new Set();
      for (let i = 0; i < A.data.length; i += 4) if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 30) { n++; ys.add(Math.floor(i / 4 / A.width)) }
      return { n, rows:ys.size };
    }, [a.png.toString('base64'), b.png.toString('base64')]);
    if (diff.n >= 12 && diff.rows >= 2) rows.push({ cls:'KS-36', kind:'sticky-head-lets-rows-through', level:'fail', at:h.name, text:`band ${Math.round(a.g.bottom - a.g.boxTop)} px over ${Math.round(a.g.width)} px`, px:Math.round(a.g.top - a.g.boxTop) });
  }
  await page.evaluate(() => { for (const e of document.querySelectorAll('[data-ks36],[data-ks36box]')) { delete e.dataset.ks36; delete e.dataset.ks36box } });
  return rows;
}

/* KS-43 (ERRORS M1550, the user 2026-12-28): two thin lines side by side read as one thick line, a last row's own line on the line of the bar under it, a sticky head's on the first row's. Read from the pixels: a border
   of a table with collapsed borders lies half outside its cell and is drawn on whole pixels, so no box tells where it is. A run of 2 or 3 pixel rows in the colour of the page's one-pixel lines, 60 px or longer, that no
   element draws alone (a border of 2 px, a bar of that height). */
export async function thickLines(page, o = {}) {
  const vp = page.viewportSize(), png = (await page.screenshot({ scale:'css' })).toString('base64');
  return page.evaluate(async ([png, root, vp]) => {
    const scope = root ? document.querySelector(root) : document.body; if (!scope) return [];
    const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently:true }); g.drawImage(im, 0, 0);
    const D = g.getImageData(0, 0, c.width, c.height).data, at = (x, y) => (y * c.width + x) * 4, b = scope.getBoundingClientRect(), X0 = Math.max(0, Math.ceil(b.left)), X1 = Math.min(vp.width, Math.floor(b.right)), Y0 = Math.max(0, Math.ceil(b.top)), Y1 = Math.min(vp.height, Math.floor(b.bottom));
    // a border in the colour of what lies under it is a gap between tiles, not a line
    const ground = el => { const xs = new Set(); for (let a = el; a; a = a.parentElement) { const m = getComputedStyle(a).backgroundColor.match(/^rgb\((\d+), (\d+), (\d+)\)$/); if (m) xs.add(m.slice(1).join()) } return xs };
    const colours = new Set(); for (const el of scope.querySelectorAll('*')) { const s = getComputedStyle(el); for (const k of ['Top', 'Bottom']) if (parseFloat(s[`border${k}Width`]) === 1 && s[`border${k}Style`] === 'solid') { const m = s[`border${k}Color`].match(/^rgb\((\d+), (\d+), (\d+)\)$/); if (m && !ground(el).has(m.slice(1).join())) colours.add(m.slice(1).join()) } }
    const is = (x, y) => colours.has(`${D[at(x, y)]},${D[at(x, y) + 1]},${D[at(x, y) + 2]}`), runs = new Map();
    for (let x = X0; x < X1; x += 6) for (let y = Y0; y < Y1; y++) { if (!is(x, y)) continue; let n = 1; while (y + n < Y1 && is(x, y + n)) n++; if (n === 2 || n === 3) { const k = `${y}/${n}`; runs.set(k, [...runs.get(k) ?? [], x]) } y += n }
    const out = [], name = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/)[0] : '');
    for (const [k, xs] of runs) { const [y, n] = k.split('/').map(Number); let from = 0; for (let i = 1; i <= xs.length; i++) { if (i < xs.length && xs[i] - xs[i - 1] === 6) continue; const l = xs[from], r = xs[i - 1]; from = i; if (r - l < 60) continue;
      const mid = (l + r) / 2, over = document.elementsFromPoint(mid, y - 1), on = document.elementsFromPoint(mid, y + n / 2), under = document.elementsFromPoint(mid, y + n + 1), near = [...new Set([...over.slice(0, 4), ...on.slice(0, 4), ...under.slice(0, 4)])];
      if (near.some(e => { const s = getComputedStyle(e), h = e.getBoundingClientRect(); return h.height <= n + 1 || ['::before', '::after'].some(k => { const q = getComputedStyle(e, k); return q.content !== 'none' && parseFloat(q.height) >= 2 && parseFloat(q.height) <= 3 }) || /inset/.test(s.boxShadow) && /0px -?[23]px 0px 0px/.test(s.boxShadow) || parseFloat(s.borderTopWidth) >= 2 && Math.abs(h.top - y) < 1.5 || parseFloat(s.borderBottomWidth) >= 2 && Math.abs(h.bottom - y - n) < 1.5 })) continue;
      out.push({ cls:'KS-43', kind:'two-lines-as-one', level:'fail', at:under[0] ? name(under[0]) : '', text:`${over[0] ? name(over[0]) : ''} over ${under[0] ? name(under[0]) : ''}, y ${y}`, px:n }) } }
    return out;
  }, [png, o.root || null, vp]);
}

/* the focus mark of the focused element: blue (rule 13: one neutral grey ring), or an outline and a ring together */
export function focusMarkOf() {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const s = getComputedStyle(el), lines = [];
  if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) lines.push(s.outlineColor);
  for (const c of (s.boxShadow.match(/rgba?\([^)]+\)/g) || [])) lines.push(c);
  for (const side of ['Top', 'Right', 'Bottom', 'Left']) if (parseFloat(s[`border${side}Width`]) > 0) lines.push(s[`border${side}Color`]);
  const blue = lines.find(c => {
    const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return false;
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    if (a < 0.25) return false;
    const R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2;
    if (mx === mn) return false;
    const d = mx - mn, sat = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    let h = mx === R ? (G - B) / d + (G < B ? 6 : 0) : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; h *= 60;
    return h >= 190 && h <= 260 && sat >= 0.35;
  });
  // a double mark: an outline and a ring-like shadow (no blur, a spread) that the element draws only while focused
  // (a selected segment's own hairline shadow is its selected look, not a second focus mark; ERRORS M768 A10-02)
  const rings = str => (str.split(/,(?![^(]*\))/) || []).filter(p => {
    const px = (p.replace(/rgba?\([^)]+\)/, '').match(/-?[\d.]+px/g) || []).map(parseFloat);
    return px.length >= 4 && px[2] === 0 && px[3] >= 1 && !/rgba\([^)]*,\s*0\)/.test(p);
  }).map(p => p.trim());
  const focused = rings(s.boxShadow);
  el.blur();
  const resting = rings(getComputedStyle(el).boxShadow);
  el.focus({ preventScroll:true });
  const ring = focused.some(p => !resting.includes(p));
  const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && !/rgba\([^)]*,\s*0\)/.test(s.outlineColor);
  const id = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/)[0] : '');
  return { at:id, text:(el.innerText || el.getAttribute('aria-label') || el.placeholder || '').trim().slice(0, 40), blue:blue || '', double:outline && ring };
}

/* measure one page at the given widths; returns rows with their width */
export async function probe(browser, target, o = {}) {
  const url = /^(https?|file):/.test(target) ? target : pathToFileURL(resolve(target)).href;
  const rows = [];
  const asked = o.widths || [1440, 1152, 390, 360];
  for (const w of o.shell ? [...new Set(asked.flatMap(x => (x > 430 ? [x, x - SHELL_RAIL] : [x])))] : asked) {
    const [width, height] = SIZES[w] || [w, w <= 430 ? 844 : 900];
    const phone = width <= 430;
    const ctx = await browser.newContext({ viewport:{ width, height }, isMobile:phone, hasTouch:phone, deviceScaleFactor:1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e.message || e)));
    await page.goto(url, { waitUntil:'load' });
    if (o.dark) await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.dataset.theme = 'dark' });
    await page.waitForTimeout(o.wait ?? 400);
    for (const sel of o.click || []) { await page.click(sel); await page.waitForTimeout(o.wait ?? 400) }
    for (const r of await page.evaluate(measure, { root:o.root || null, frame:o.frame || null })) rows.push({ width, ...r });
    for (const r of await thickLines(page, o)) rows.push({ width, ...r });
    if (o.sticky !== false) for (const r of await stickyBands(page, o)) rows.push({ width, ...r });
    const seen = new Set();
    for (let i = 0; i < (o.tabs ?? 25); i++) {
      await page.keyboard.press('Tab');
      const f = await page.evaluate(focusMarkOf);
      if (!f || seen.has(f.at + f.text)) continue;
      seen.add(f.at + f.text);
      if (f.blue) rows.push({ width, cls:'KS-06', kind:'blue-focus-mark', level:o.terminal ? 'look' : 'fail', at:f.at, text:`${f.text} (${f.blue})`, px:0 });
      if (f.double) rows.push({ width, cls:'KS-06', kind:'double-focus-mark', level:'fail', at:f.at, text:f.text, px:0 });
    }
    for (const e of errors) rows.push({ width, cls:'probe', kind:'page-error', level:'fail', at:'page', text:e.slice(0, 120), px:0 });
    await ctx.close();
  }
  return rows;
}

function parse(argv) {
  const o = { click:[] };
  let target = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--widths') { const v = argv[++i]; o.widths = v === 'laptop' ? LAPTOP : v.split(',').map(Number) }
    else if (a === '--no-sticky') o.sticky = false;
    else if (a === '--shell') o.shell = true;
    else if (a === '--root') o.root = argv[++i];
    else if (a === '--frame') o.frame = argv[++i];
    else if (a === '--click') o.click.push(argv[++i]);
    else if (a === '--wait') o.wait = +argv[++i];
    else if (a === '--tabs') o.tabs = +argv[++i];
    else if (a === '--json') o.json = argv[++i];
    else if (a === '--dark') o.dark = true;
    else if (a === '--terminal') o.terminal = true;
    else if (a === '--strict') o.strict = true;
    else target = a;
  }
  return { target, o };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { target, o } = parse(process.argv.slice(2));
  if (!target || (!/^(https?|file):/.test(target) && !existsSync(target))) {
    console.error('usage: node docs/known-slop/probe/slop_probe.mjs <url or html file> [--widths ...] [--root css] [--click css] [--json file]');
    process.exit(2);
  }
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const rows = await probe(browser, target, o);
  await browser.close();
  for (const r of rows) console.log(`${r.level === 'fail' ? 'FAIL' : 'look'} ${r.cls} ${r.kind} @${r.width}: ${r.at} "${r.text}"${r.px ? ` (${r.px} px)` : ''}`);
  const fails = rows.filter(r => r.level === 'fail' || (o.strict && r.level === 'look'));
  console.log(`slop_probe: ${rows.length} rows, ${fails.length} failing (${[...new Set(fails.map(r => r.cls))].join(', ') || 'none'})`);
  if (o.json) writeFileSync(o.json, JSON.stringify(rows, null, 1));
  process.exit(fails.length ? 1 : 0);
}
