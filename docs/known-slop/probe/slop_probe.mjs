/* KNOWN SLOP probe (docs/known-slop/; EXEC-TERMINAL-REFINE R2, the user 2026-12-15: "main agent akan benchmark apakah
   slop2 ini ada di sesuatu yang baru di build tadi. Sebelum masuk ke main checking oleh subagents"). The main agent runs it
   on what was just built, at the design system's widths, before a check round. It measures the UI classes of
   KNOWN_SLOP.md that need no knowledge of the page (measure.mjs): KS-01 text cut or wrapped, KS-02 blank space (look),
   KS-03 a list's last row cut, KS-04 something past the screen, KS-06 a blue state line or a native checkbox, KS-08 text
   over text, KS-34 an icon off its badge's middle, KS-35 a template's codes shown; then it walks the focus with Tab and measures each focus mark (KS-06: blue, or a ring and an outline at once).
   It is a first pass, not the page's look check: a page's own rules (equal gaps, whole rows beside a chart, its states)
   are measured by that page's check (UI_TABLES_LAYOUT.md section 4, CHART_INTERACTIONS.md).

   Usage: node docs/known-slop/probe/slop_probe.mjs <url or html file> [options]
     --widths 1440,1152,390,360   the widths (390 and below as a phone: touch, mobile); default these four
     --root <css>                 measure this part only (a dialog, a window, a panel)
     --frame <css>                a box that stands for the screen (the self-test's fixture); default the window
     --click <css>                click this before measuring (repeat for a sequence: open a menu, then a dialog)
     --wait <ms>                  wait after load and after each click; default 400
     --tabs <n>                   Tab presses for the focus walk; default 25, 0 for none
     --dark                       html.dark and data-theme="dark" before measuring (the pages follow the shell's theme)
     --terminal                   the Terminal: its own blue keyboard focus outline is its look (design system rule 11:
                                  decisions 12-14 do not reach it), reported as 'look'; a blue selected or open state
                                  still fails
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
  for (const w of o.widths || [1440, 1152, 390, 360]) {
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
    if (a === '--widths') o.widths = argv[++i].split(',').map(Number);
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
