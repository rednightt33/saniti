/* EXEC-CHART-PATTERNS CP84 (1) and CP85 (the user 2026-12-19; mockup v1 verification/pattern_scan/mockup_i68_hide_v1.html,
   "sudah OK ... kalau patternya di klik, maka akan on selected state ... unselected adalah kalau user klik area chart patternya
   lagi"; the axis: "A. Sumbu dilebarkan sampai target" with "A — Pakai aturan A2", illustration
   verification/pattern_scan/mockup_cp84_choices.html): the lab indicator I68 Chart Patterns in the lab build of the Terminal on
   serve.mjs's stand-in, with the SYNTHETIC rows of i68_settings_check.mjs (made-up prices of a ticker SYNX, 1h bars 2023-01-02
   to 2026-12-17: 6,204 bars; never market data). It reads the drawing through the page's probe `window.__i68` (the patterns in
   view, their name labels, the hit test, the axis rule). Checked:
     - hover: a pattern under the pointer lifts it and its Hide button stands at the end of its name label (1.5 px), inside the
       plot; on the way to the button the pointer crosses another pattern for 120 ms and the hover and the button stay; resting
       on another pattern 250 ms hands it the hover; on the button its tooltip shows and the card is away; while the pointer
       moves near the button the card never covers it;
     - Hide: the pattern leaves the drawing and the hit test at once (the click to its second frame within 100 ms), "<name>
       hidden · Undo" at the foot of the plot, the legend's "1 hidden", the list saved in `ml.ind.v1` (the I68 entry's style,
       "SYNX|1h", by the pattern's key; its parameters unchanged); Undo brings it back; the note goes after 5 s;
     - the list: "Hidden on this chart  SYNX · 1H", the pattern's colour, name, dates and stage, Show; the footer and Show all;
       it opens with the focus on its first Show and Esc gives the focus back to the chip; Esc and a press outside close it;
       Show brings the pattern back and closes the emptied list; at 1152 and 390 px the button stays in the plot and the list
       fits the screen;
     - saved with the chart: two patterns hidden stay hidden after a reload ("2 hidden"); the settings window's Reset keeps
       them; Show all brings both back;
     - the selection: a click selects (the others faded, its Hide button with no hover), a click on the empty chart clears it
       (CP92, before: kept), a click on another switches, a second click clears, Esc clears, Ctrl+click adds another, Lock keeps
       one selected through a click outside and Esc and after a reload (saved with the chart), Unlock lets it go, Hide on the
       selected pattern clears it;
     - the axis (CP84 (1)): the target of the pattern in the default view widens the price axis to the series' room around the
       candles and the target (0.5 %); hidden, the axis is the candles' again; zoomed in until the target is past 1.3 times,
       the axis keeps the candles and "Target ↑" waits at the plot's top edge (4 px) at the target's x; a price axis the
       person set (auto-fit off) stays as it is when a pattern is hidden or shown;
     - time: a pan frame with patterns hidden and one selected within the view-change budget (100 ms);
     - beside the agreed mockups at the same scale (KS-38): the computed styles of the button, the chip, the note and the list
       (each difference fixed or kept with its reason), and the pictures: the hover with its button, its tooltip, after Hide
       (the chip and the note), the list, the selected state, and the axis widened and the far target beside the
       illustration's A and A2 (docs/known-slop/probe/side_by_side.mjs).
   Usage (build first: cd apps/edge-bff/terminal && npm run build): node i68_hide_check.mjs [OUT]
   Exit 1 when a check fails; the report is OUT/i68_hide_check.json, the pictures OUT/*.png. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('i68_hide_check: playwright not found');
})();
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '../../..'), STATIC = join(ROOT, 'apps/edge-bff/static');
const MOCKUP = join(ROOT, 'verification/pattern_scan/mockup_i68_hide_v1.html'), MOCK_AXIS = join(ROOT, 'verification/pattern_scan/mockup_cp84_choices.html');
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'i68h-')), DATA = join(OUT, 'data');
mkdirSync(DATA, { recursive:true });
if (!existsSync(join(STATIC, 'terminal-app-lab', 'index.html'))) throw new Error('i68_hide_check: no lab build (npm run build in apps/edge-bff/terminal)');
const BUILD = join(OUT, 'build', 'terminal-app');
mkdirSync(join(BUILD, 'lab'), { recursive:true });
cpSync(join(STATIC, 'terminal-app-lab', 'index.html'), join(BUILD, 'index.html'));
cpSync(join(STATIC, 'terminal-app-lab', 'assets'), join(BUILD, 'lab', 'assets'), { recursive:true });
cpSync(join(STATIC, 'fonts'), join(OUT, 'build', 'fonts'), { recursive:true });
process.env.TERMINAL_BUILD = BUILD;

/* ---- the synthetic rows (made-up prices), ended where an active pattern's target is in view ---- */
const { writeRows } = await import('./i68_rows.mjs');
await writeRows(DATA);
const { serve } = await import('./serve.mjs');
const { origin, close } = await serve(DATA, 'SYNX');
const browser = await playwright.chromium.launch(process.env.CHROMIUM ? { executablePath:process.env.CHROMIUM } : {});
const R = { checks:{}, found:{}, perf:{}, pictures:[] }, bad = [];
const check = (name, ok, got) => { R.checks[name] = ok ? 'pass' : { fail:got }; if (!ok) bad.push(`${name}: ${JSON.stringify(got)}`) };
const SEED = '[{"def":"chart_patterns","on":true}]';
const shot = async (p, file, clip) => { await p.screenshot({ path:join(OUT, file), ...(clip ? { clip } : {}) }); R.pictures.push(join(OUT, file)); return join(OUT, file) };

async function open(width, { frames = false, height = 900, seed = SEED } = {}) {
  const ctx = await browser.newContext({ viewport:{ width, height }, deviceScaleFactor:2 });
  await ctx.addInitScript(seed => { if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
    localStorage.setItem('ml.symbol', 'SYNX'); localStorage.setItem('ml.tf', '1h'); localStorage.setItem('ml.ind.v1', seed); localStorage.setItem('ml.stats.collapsed', '1') }, seed);
  if (frames) await ctx.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__frames = []; window.__rec = false;
    window.requestAnimationFrame = cb => raf(t => { const t0 = performance.now(); cb(t); if (window.__rec) window.__frames.push(performance.now() - t0) }) });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto(origin + '/terminal-app/');
  await ready(p);
  return { p, ctx, errors };
}
const ready = async p => { await p.waitForFunction(() => !!window.__i68?.prim?.hits, null, { timeout:30000 }); await p.waitForTimeout(2500) };
/* ---- the page's state through the probe ---- */
const S = p => p.evaluate(() => { const P = window.__i68.prim, el = P.el.getBoundingClientRect(), b = P.ui?.btn, br = b && !b.hidden ? b.getBoundingClientRect() : null, n = P.ui?.note;
  const chip = document.querySelector('.ind-row[data-def="chart_patterns"] .ind-cphid'), card = P.tip && P.tip.style.display !== 'none' ? P.tip.getBoundingClientRect() : null;
  const box = r => r && [+r.left.toFixed(2), +r.top.toFixed(2), +r.right.toFixed(2), +r.bottom.toFixed(2)];
  return { hot:P.hot, sel:P.sel, hidden:[...P.d.patterns.hidden], hits:P.hits.map(h => h.g), el:box(el), lw:P.lw || P.leftW(), w:P.w, h:P.h, btn:box(br), card:box(card),
    note:n && !n.hidden ? n.textContent : null, noteBox:n && !n.hidden ? box(n.getBoundingClientRect()) : null, chip:chip && !chip.hidden ? chip.textContent : null,
    names:Object.fromEntries([...P.names].map(([g, v]) => [g, v])), edges:P.edges } });
const pattern = (p, g) => p.evaluate(g => { const q = window.__i68.prim.d.patterns.list.find(x => x.g === g); return q && { g:q.g, key:q.key, name:q.name, color:q.color, stage:q.stage, t0:q.t0, t1:q.t1, closed:q.closed, target:q.target } }, g);
/* a point inside pattern g that the hit test gives to g, in page coordinates (the probe's hit test on a grid over its box) */
const inside = (p, g, avoid = []) => p.evaluate(({ g, avoid }) => { const I = window.__i68, P = I.prim, h = P.hits.find(x => x.g === g); if (!h) return null;
  const el = P.el.getBoundingClientRect(), lw = P.lw || P.leftW(), [x0, y0, x1, y1] = h.box, out = [];
  for (let k = 1; k < 12; k++) for (let j = 1; j < 12; j++) { const x = x0 + (x1 - x0) * k / 12, y = y0 + (y1 - y0) * j / 12;
    if (x < 8 || x > P.w - 8 || y < 30 || y > P.h - 8 || I.hit(x, y) !== g || avoid.some(a => Math.abs(a[0] - x) < 30 && Math.abs(a[1] - y) < 30)) continue; out.push([el.left + lw + x, el.top + y, x, y]) }
  return out.length ? out[Math.floor(out.length / 2)] : null }, { g, avoid });
/* a point of the plot with no pattern under it (top band first), away from the Hide button */
const empty = p => p.evaluate(() => { const I = window.__i68, P = I.prim, el = P.el.getBoundingClientRect(), lw = P.lw || P.leftW(), b = P.ui?.btn?.getBoundingClientRect();
  const away = [b, P.ui?.lockBtn && !P.ui.lockBtn.hidden ? P.ui.lockBtn.getBoundingClientRect() : null, document.querySelector('.cp-hidlist:not([hidden])')?.getBoundingClientRect(), document.querySelector('.chart-legend')?.getBoundingClientRect()].filter(r => r && r.width);
  for (const y of [90, 140, 200, 260, 320, 380]) for (let x = P.w * 0.15; x < P.w * 0.85; x += 20) { const px = el.left + lw + x, py = el.top + y;
    if (I.hit(x, y) !== null) continue; if (away.some(r => px > r.left - 40 && px < r.right + 40 && py > r.top - 40 && py < r.bottom + 40)) continue; return [px, py] }
  return null });
const hover = async (p, pt) => { await p.mouse.move(pt[0] - 6, pt[1] - 4); await p.mouse.move(pt[0], pt[1], { steps:3 }); await p.waitForTimeout(150) };
const btnCentre = s => [(s.btn[0] + s.btn[2]) / 2, (s.btn[1] + s.btn[3]) / 2];
const chartClip = s => ({ x:Math.max(0, s.el[0]), y:Math.max(0, s.el[1]), width:Math.min(s.el[2] - s.el[0], 1600), height:s.h });
const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem('ml.ind.v1') || '[]').find(x => x.def === 'chart_patterns'));
const near = (a, b, t = 1.5) => Math.abs(a - b) <= t;
/* KS-38: the computed styles of the shared parts, the build's and the mockup's */
const STYLE = ['height', 'paddingLeft', 'paddingRight', 'borderTopWidth', 'borderTopLeftRadius', 'fontSize', 'fontWeight', 'color', 'backgroundColor', 'boxShadow', 'gap'];
const styles = (pg, map) => pg.evaluate(({ map, STYLE }) => Object.fromEntries(Object.entries(map).map(([k, sel]) => { const e = document.querySelector(sel); if (!e) return [k, null];
  const c = getComputedStyle(e), r = e.getBoundingClientRect(); return [k, Object.fromEntries(STYLE.map(x => [x, x === 'height' ? +r.height.toFixed(1) : c[x]]))] })), { map, STYLE });
const BUILT = {};
const overlap = (a, b) => !!a && !!b && a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/* the patterns of the default view to work with: A, a closed one in the middle with its name inside the plot when lifted; B
   another, apart from A; T the living one whose target widens the price axis (i68_rows.mjs) */
const { p, ctx, errors } = await open(1440);
let s0 = await S(p);
/* a pattern with an area (a measured move, CP89, is lines only: no point inside it to hover) */
const cands = await p.evaluate(() => { const P = window.__i68.prim; return P.hits.filter(h => h.poly.length).map(h => ({ g:h.g, box:h.box, area:(h.box[2] - h.box[0]) * (h.box[3] - h.box[1]) })).filter(h => h.box[0] > 60 && h.box[2] < P.w * 0.8 && h.box[1] > 160) });
cands.sort((a, b) => b.area - a.area);
const A = cands[0]?.g, B = cands.find(c => c.g !== A && (c.box[0] > cands[0].box[2] || c.box[2] < cands[0].box[0]))?.g ?? cands[1]?.g;
const T = await p.evaluate(() => { const P = window.__i68.prim, ts = window.__mcChart.ctx.chart.timeScale(), vr = ts.getVisibleLogicalRange();
  const ax = window.__i68.axis(vr.from, vr.to); return P.d.patterns.list.find(q => !q.closed && q.target && ax?.range && ax.taken.includes(q.g) && q.target.v1 === ax.range[1])?.g ?? null });
R.found = { A:await pattern(p, A), B:await pattern(p, B), T:await pattern(p, T), patterns:s0.hits.length };
check('the default view holds patterns to work with (two apart, one living with its target over the candles)', A != null && B != null && T != null && A !== B, R.found);

/* ---- 1. CP93 B (the user 2026-12-20: "B"): the hover shows the card only; a click selects, its Hide button at the end of the
   name ---- */
const pA = await inside(p, A);
await hover(p, pA);
let s = await S(p);
const faded = await p.evaluate(() => window.__i68.prim.sels.size);
check('hover: the card only (no button, nothing selected or lifted)', s.hot === A && !!s.card && !s.btn && faded === 0 && s.sel === null, { hot:s.hot, card:!!s.card, btn:s.btn, sels:faded });
await p.mouse.click(pA[0], pA[1]); await p.waitForTimeout(250); s = await S(p);
const nb = s.names[A], bx = nb && [s.el[0] + s.lw + nb[2] + 6, s.el[1] + nb[1]];
check('a click selects the pattern and brings its buttons', s.sel === A && !!s.btn, { sel:s.sel, btn:s.btn });
check('the Hide button at the end of its name label (1.5 px), 26 px tall', !!s.btn && !!nb && near(s.btn[0], bx[0]) && near(s.btn[1], bx[1]) && near(s.btn[3] - s.btn[1], 26, 0.6), { btn:s.btn, want:bx, name:nb });
check('the Hide button inside the plot', !!s.btn && s.btn[0] >= s.el[0] + s.lw && s.btn[2] <= s.el[0] + s.lw + s.w && s.btn[1] >= s.el[1] && s.btn[3] <= s.el[1] + s.h, { btn:s.btn, el:s.el, lw:s.lw, w:s.w });
const look = await p.evaluate(() => { const b = window.__i68.prim.ui.btn, c = getComputedStyle(b); return { text:b.textContent, h:b.getBoundingClientRect().height, bg:c.backgroundColor, border:c.borderTopWidth + ' ' + c.borderTopStyle, radius:c.borderTopLeftRadius, shadow:c.boxShadow, fs:c.fontSize, fw:c.fontWeight, svg:b.querySelector('svg').getBoundingClientRect().width } });
check('the button as the mockup: an eye with a stroke and "Hide", white, a border, radius 6, a small shadow, 12 px 500', look.text === 'Hide' && look.bg === 'rgb(255, 255, 255)' && look.border === '1px solid' && look.radius === '6px' && /0px 2px 8px/.test(look.shadow) && look.fs === '12px' && look.fw === '500' && near(look.svg, 14, 0.1), look);
const hoverShot = await shot(p, 'build_1_hover.png', chartClip(s));
Object.assign(BUILT, await styles(p, { 'Hide button':'.cp-hide' }));

/* ---- 2. on the way to the button the pointer crosses B for 120 ms: the hover and the button stay ---- */
const btn0 = s.btn, pB = await inside(p, B), path = [];
for (let k = 1; k <= 6; k++) path.push([pA[0] + (pB[0] - pA[0]) * k / 6, pA[1] + (pB[1] - pA[1]) * k / 6]);
const bc = btnCentre(s);
for (let k = 1; k <= 10; k++) path.push([pB[0] + (bc[0] - pB[0]) * k / 10, pB[1] + (bc[1] - pB[1]) * k / 10]);
const trail = [];
for (const [k, q] of path.entries()) { await p.mouse.move(q[0], q[1]); await p.waitForTimeout(k === 5 ? 120 : 12); const t = await S(p); trail.push({ hot:t.hot, btn:t.btn, card:t.card }) }
const moved = trail.filter(t => !t.btn || Math.abs(t.btn[0] - btn0[0]) > 0.5 || Math.abs(t.btn[1] - btn0[1]) > 0.5).length;
check('crossing another pattern on the way: the selected pattern\'s button does not move', moved === 0, { hots:[...new Set(trail.map(t => t.hot))], moved });
check('the card never covers the Hide button on the way', trail.every(t => !overlap(t.card, t.btn)), trail.filter(t => overlap(t.card, t.btn)));
await p.waitForTimeout(250);
const tip = await p.evaluate(() => { const b = window.__i68.prim.ui.btn, a = getComputedStyle(b, '::after'); return { opacity:a.opacity, content:a.content, bg:a.backgroundColor } });
s = await S(p);
check('on the button: its tooltip shows, the card is away', tip.opacity === '1' && tip.content === '"Hide this pattern from the chart · signals and alerts stay on"' && !s.card, { tip, card:s.card, hot:s.hot });
const tipShot = await shot(p, 'build_2_tooltip.png', chartClip(s));

/* ---- 3. resting on another pattern 250 ms hands it the hover (its card); the button stays with the selected one ---- */
await hover(p, pB); await p.waitForTimeout(400);
s = await S(p);
check('resting on another pattern 250 ms shows its card; the button stays with the selected pattern', s.hot === B && !!s.card && s.sel === A && !!s.btn && near(s.btn[0], btn0[0]) && near(s.btn[1], btn0[1]), { hot:s.hot, sel:s.sel, btn:s.btn, btn0 });

/* ---- 4. Hide, the note, the chip, saved; Undo ---- */
await hover(p, pA); await p.waitForTimeout(300); s = await S(p);
const before = (await saved(p)).params;
const hideMs = await p.evaluate(async () => { const b = window.__i68.prim.ui.btn, t0 = performance.now(); b.click(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return +(performance.now() - t0).toFixed(1) });
await p.waitForTimeout(150); s = await S(p);
const kA = R.found.A.key, sv = await saved(p);
check('Hide: the pattern leaves the drawing and the hit test at once', s.hidden.includes(kA) && !s.hits.includes(A), { hidden:s.hidden, inHits:s.hits.includes(A) });
check('Hide: the click to its second frame within 100 ms', hideMs <= 100, hideMs);
check(`Hide: "<name> hidden · Undo" at the foot of the plot`, s.note === `${R.found.A.name} hiddenUndo` && s.noteBox && near((s.noteBox[0] + s.noteBox[2]) / 2, s.el[0] + s.lw + s.w / 2, 1) && near(s.noteBox[3], s.el[1] + s.h - 16, 1), { note:s.note, box:s.noteBox, el:s.el, h:s.h });
check('Hide: the legend says "1 hidden"', s.chip === '1 hidden', s.chip);
check('Hide: saved with the chart (the I68 entry\'s style, SYNX|1h, by its key; the parameters unchanged)', JSON.stringify(sv.style?.cpHidden?.['SYNX|1h']?.map(e => e.k)) === JSON.stringify([kA]) && JSON.stringify(sv.params) === JSON.stringify(before), { cpHidden:sv.style?.cpHidden, params:sv.params });
const hiddenShot = await shot(p, 'build_3_hidden.png', chartClip(s));
Object.assign(BUILT, await styles(p, { 'Chip "N hidden"':'.ind-row .ind-cphid', 'Note':'.cp-note', 'Note Undo':'.cp-note button' }));
await p.click('.cp-note button'); await p.waitForTimeout(200); s = await S(p);
check('Undo brings it back (drawn, the chip gone, the note gone)', !s.hidden.length && s.hits.includes(A) && s.chip === null && s.note === null && !(await saved(p)).style?.cpHidden, s);
await p.mouse.click(pA[0], pA[1]); await p.waitForTimeout(300); await p.click('.cp-hide:not(.cp-lock)'); await p.waitForTimeout(5300); s = await S(p);
check('the note goes after 5 s, the pattern stays hidden', s.note === null && s.hidden.includes(kA) && s.chip === '1 hidden', { note:s.note, hidden:s.hidden });

/* ---- 5. the list ---- */
await p.click('.ind-row[data-def="chart_patterns"] .ind-cphid'); await p.waitForTimeout(200);
const list = () => p.evaluate(() => { const m = document.querySelector('.cp-hidlist'); if (!m || m.hidden) return null; const r = m.getBoundingClientRect();
  return { head:m.querySelector('.cp-hl-h span')?.textContent, scope:m.querySelector('.cp-hl-h small')?.textContent, rows:[...m.querySelectorAll('.cp-hl-it')].map(it => ({ c:it.querySelector('i').style.background, n:it.querySelector('span').textContent, small:it.querySelector('small').textContent, btn:it.querySelector('button').textContent })),
    foot:m.querySelector('.cp-hl-f span')?.textContent, all:m.querySelector('.cp-hl-f button')?.textContent, box:[r.left, r.top, r.right, r.bottom], w:r.width, vw:innerWidth, vh:innerHeight,
    expanded:document.querySelector('.ind-row[data-def="chart_patterns"] .ind-cphid')?.getAttribute('aria-expanded') } });
let L = await list();
const want = `${R.found.A.stage}`;
check('the list: "Hidden on this chart  SYNX · 1H", the pattern\'s colour, name, dates and stage, Show; the footer and Show all', !!L && L.head === 'Hidden on this chart' && L.scope === 'SYNX · 1H' && L.rows.length === 1 && L.rows[0].n === R.found.A.name && L.rows[0].btn === 'Show'
  && / to /.test(L.rows[0].small) && L.rows[0].small.endsWith(' · ' + want) && L.foot === 'Saved with this chart. Signals and alerts stay on.' && L.all === 'Show all' && L.expanded === 'true', L);
const listShot = await shot(p, 'build_4_list.png', { x:s.el[0], y:s.el[1], width:Math.min(760, s.el[2] - s.el[0]), height:Math.min(360, s.h) });
Object.assign(BUILT, await styles(p, { 'List':'.cp-hidlist', 'List head':'.cp-hl-h', 'List head scope':'.cp-hl-h small', 'List row':'.cp-hl-it', 'List row dates':'.cp-hl-it small', 'Show':'.cp-hl-it button', 'List foot':'.cp-hl-f', 'Show all':'.cp-hl-f button' }));
BUILT['List'].width = await p.evaluate(() => document.querySelector('.cp-hidlist').getBoundingClientRect().width);
const focusIn = () => p.evaluate(() => { const a = document.activeElement; return a?.closest?.('.cp-hidlist') ? 'list:' + (a.dataset.show === '*' ? 'all' : a.textContent) : a?.classList?.contains('ind-cphid') ? 'chip' : a?.tagName });
const f0 = await focusIn();
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
check('the list opens with the focus on its first Show (the keyboard reaches it); Esc closes it and gives the focus back to the chip', f0 === 'list:Show' && (await list()) === null && (await focusIn()) === 'chip', { opened:f0, after:await focusIn() });
check('Esc closes the list', (await list()) === null, await list());
await p.click('.ind-row[data-def="chart_patterns"] .ind-cphid'); await p.waitForTimeout(150);
const e0 = await empty(p); await p.mouse.click(e0[0], e0[1]); await p.waitForTimeout(150);
check('a press outside closes the list', (await list()) === null, await list());
await p.click('.ind-row[data-def="chart_patterns"] .ind-cphid'); await p.waitForTimeout(150);
await p.click('.cp-hidlist .cp-hl-it button'); await p.waitForTimeout(250); s = await S(p);
check('Show brings the pattern back and closes the emptied list; the chip goes', !s.hidden.length && s.hits.includes(A) && s.chip === null && (await list()) === null, { hidden:s.hidden, chip:s.chip });

/* ---- 6. saved with the chart: two hidden, a reload, Show all ---- */
for (const [g, pt] of [[A, pA], [B, pB]]) { await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(400); const t = await S(p); if (t.sel === g && t.btn) await p.click('.cp-hide:not(.cp-lock)'); await p.waitForTimeout(200) }
s = await S(p);
check('two patterns hidden: "2 hidden"', s.chip === '2 hidden' && s.hidden.length === 2, { chip:s.chip, hidden:s.hidden });
await p.reload(); await ready(p); s = await S(p);
check('after a reload they stay hidden ("2 hidden"), out of the drawing', s.chip === '2 hidden' && s.hidden.includes(kA) && s.hidden.includes(R.found.B.key) && !s.hits.includes(A) && !s.hits.includes(B), { chip:s.chip, hidden:s.hidden });
/* ERRORS M1193: a timeframe is built again in the same page: the list, made once, opens on the new build too, and closes */
{ const F = [], tf = async t => { await p.click(`#timeframeGroup button:text-is("${t}")`); await p.waitForTimeout(500); await ready(p) };
  await p.evaluate(() => { window.__same = 1 }); await p.click('.ind-cphid'); await p.waitForTimeout(150); F.push((await list())?.rows.length); await p.keyboard.press('Escape');
  const own = await p.evaluate(() => document.querySelector('#timeframeGroup button[aria-pressed="true"], #timeframeGroup button.active').textContent.trim()), other = (await p.$$eval('#timeframeGroup button:not([disabled])', b => b.map(x => x.textContent.trim()))).find(t => t !== own);
  await tf(other); await tf(own); await p.click('.ind-cphid'); await p.waitForTimeout(150); F.push((await list())?.rows.length); await p.keyboard.press('Escape'); await p.waitForTimeout(100); F.push(await list(), await p.evaluate(() => [window.__same === 1, document.querySelectorAll('.cp-hidlist').length]));
  check('the list opens and closes as before after a change of timeframe in the same page, one of it', F[0] === 2 && F[1] === 2 && F[2] === null && F[3].join() === 'true,1', F); s = await S(p) }
/* the settings window's Reset keeps the hidden list (it is no field of that window; Show all is its reset) */
await p.evaluate(() => document.querySelector('.ind-row[data-def="chart_patterns"] [data-act="cfg"]').click()); await p.waitForSelector('.idlg-back:not([hidden])');
await p.click('.idlg-back:not([hidden]) [data-act="reset"]'); await p.waitForTimeout(150); await p.click('.idlg-back:not([hidden]) [data-act="ok"]'); await p.waitForTimeout(300); s = await S(p);
check('the settings window\'s Reset keeps the hidden list ("2 hidden", saved)', s.chip === '2 hidden' && s.hidden.length === 2 && (await saved(p)).style?.cpHidden?.['SYNX|1h']?.length === 2, { chip:s.chip, hidden:s.hidden });
await p.click('.ind-row[data-def="chart_patterns"] .ind-cphid'); await p.waitForTimeout(150);
L = await list();
check('the list holds both, the newest last', L?.rows.map(r => r.n).join('|') === [R.found.A.name, R.found.B.name].join('|'), L?.rows);
await p.click('.cp-hidlist .cp-hl-f button'); await p.waitForTimeout(250); s = await S(p);
check('Show all brings both back', !s.hidden.length && s.chip === null && s.hits.includes(A) && s.hits.includes(B), { hidden:s.hidden, chip:s.chip });

/* ---- 7. the selection ---- */
const click = async q => { await p.mouse.click(q[0], q[1]); await p.waitForTimeout(200); return S(p) };
s = await click(pA);
check('a click selects the pattern', s.sel === A, s.sel);
const e1 = await empty(p); await p.mouse.move(e1[0], e1[1], { steps:4 }); await p.waitForTimeout(600); s = await S(p);
check('selected: its Hide button stays with no hover, at the end of its name', s.sel === A && s.hot === null && !!s.btn && !!s.names[A] && near(s.btn[0], s.el[0] + s.lw + s.names[A][2] + 6) && Object.keys(s.names).length === 1, { sel:s.sel, hot:s.hot, btn:s.btn, names:Object.keys(s.names) });
const selShot = await shot(p, 'build_5_selected.png', chartClip(s));
s = await click(e1);
check('a click on the empty chart clears the selection (CP92)', s.sel === null, s.sel);
s = await click(pA);
s = await click(pB);
check('a click on another pattern selects that one', s.sel === B, s.sel);
s = await click(pB);
check('a second click on the selected pattern clears it', s.sel === null, s.sel);
s = await click(pA); await p.keyboard.press('Escape'); await p.waitForTimeout(150); s = await S(p);
check('Esc clears the selection', s.sel === null, s.sel);
/* CP92: Ctrl+click adds another; Lock keeps one selected (saved with the chart, after a reload too); Unlock lets it go */
const sels = () => p.evaluate(() => [...window.__i68.prim.sels].sort((a, b) => a - b));
await click(pA);
/* B's point away from A's Hide and Lock buttons (in the plot's coordinates), so the Ctrl+click lands on the pattern */
const btnsAt = await p.evaluate(() => { const P = window.__i68.prim, el = P.el.getBoundingClientRect(), lw = P.lw || P.leftW();
  return [...document.querySelectorAll('.cp-hide:not([hidden])')].map(b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2 - el.left - lw, r.top + r.height / 2 - el.top] }) });
const pB2 = (await inside(p, B, btnsAt)) ?? pB;
await p.keyboard.down('Control'); await click(pB2); await p.keyboard.up('Control');
let got = await sels();
check('Ctrl+click adds a second pattern to the selection (both in colour)', got.length === 2 && got.includes(A) && got.includes(B), got);
await click(await empty(p)); got = await sels();
check('a click outside clears both', got.length === 0, got);
await click(pA); { const e = await empty(p); await p.mouse.move(e[0], e[1], { steps:3 }) } await p.waitForTimeout(500);
const lockBtn = await p.evaluate(() => { const h = document.querySelector('.cp-hide:not(.cp-lock):not([hidden])')?.getBoundingClientRect(), k = document.querySelector('.cp-lock:not([hidden])'); const r = k?.getBoundingClientRect();
  return r && h ? { gap: r.left - h.right, top: r.top - h.top, text: k.textContent.trim(), pressed: k.getAttribute('aria-pressed') } : null });
check('Lock stands beside Hide (6 px), "Lock", not pressed', !!lockBtn && near(lockBtn.gap, 6, 1) && near(lockBtn.top, 0, 0.6) && lockBtn.text === 'Lock' && lockBtn.pressed === 'false', lockBtn);
await p.click('.cp-lock'); await p.waitForTimeout(200);
await click(await empty(p)); await p.keyboard.press('Escape'); await p.waitForTimeout(150); got = await sels();
const stLock = (await saved(p)).style?.cpLocked?.['SYNX|1h'] ?? [];
check('locked: a click outside and Esc keep it selected; saved with the chart by its key', got.length === 1 && got[0] === A && stLock.includes(kA), { got, stLock });
await p.reload(); await ready(p); got = await sels();
const after = await p.evaluate(() => { const k = document.querySelector('.cp-lock:not([hidden])'); return k ? { text: k.textContent.trim(), pressed: k.getAttribute('aria-pressed') } : null });
check('after a reload it is still selected, its button "Unlock" pressed', got.length === 1 && got[0] === A && after?.text === 'Unlock' && after.pressed === 'true', { got, after });
await p.click('.cp-lock'); await p.waitForTimeout(200); await click(await empty(p)); got = await sels();
check('Unlock lets it go: the next click outside clears it; nothing saved', got.length === 0 && !((await saved(p)).style?.cpLocked), { got });
s = await click(pA); await p.mouse.move(e1[0], e1[1], { steps:3 }); await p.waitForTimeout(500);
await p.click('.cp-hide:not(.cp-lock)'); await p.waitForTimeout(200); s = await S(p);
check('Hide on the selected pattern hides it and clears the selection', s.sel === null && s.hidden.includes(kA) && !s.btn, { sel:s.sel, hidden:s.hidden, btn:s.btn });

/* ---- 8. time: a pan frame with a pattern hidden and one selected ---- */
await ctx.close();
{
  const o = await open(1440, { frames:true, seed:JSON.stringify([{ def:'chart_patterns', on:true, style:sv.style }]) });
  const q = o.p, sb = await inside(q, B); await q.mouse.click(sb[0], sb[1]); await q.waitForTimeout(200);
  const st = await S(q), box = await q.locator('#chart').boundingBox(), cx = box.x + box.width * 0.6, cy = box.y + box.height * 0.35, out = {};
  for (const view of ['default', 'zoomed out']) {
    if (view === 'zoomed out') { await q.mouse.move(cx, cy); for (let k = 0; k < 40; k++) { await q.mouse.wheel(0, 400); await q.waitForTimeout(20) } await q.waitForTimeout(800) }
    await q.mouse.move(cx, cy); await q.mouse.down(); await q.evaluate(() => { window.__frames = []; window.__rec = true });
    for (let k = 0; k < 60; k++) { await q.mouse.move(cx - k * 8, cy); await q.waitForTimeout(16) }
    await q.mouse.up();
    const f = (await q.evaluate(() => { window.__rec = false; return window.__frames })).sort((a, b) => a - b);
    out[view] = { callbacks_ms_per_step:+(f.reduce((a, b) => a + b, 0) / 60).toFixed(1), p95_ms:+f[Math.floor(0.95 * (f.length - 1))].toFixed(1), max_ms:+f.at(-1).toFixed(1) };
  }
  R.perf.pan = { ...out, hidden:st.hidden.length, selected:st.sel };
  for (const view of ['default', 'zoomed out']) check(`a pan frame with a pattern hidden and one selected, ${view}: within 100 ms`, out[view].max_ms <= 100 && st.hidden.length === 1 && st.sel === B, { ...out[view], hidden:st.hidden.length, sel:st.sel });
  check('the drag that panned selected nothing (a press dragged is no click)', (await S(q)).sel === B, (await S(q)).sel);
  check('no page error (pan run)', o.errors.length === 0, o.errors);
  await o.ctx.close();
}

/* ---- 8b. CP253 (2) and (3) (the user 2026-12-26: "Pakai saran Anda"): a living pattern's target reads "Target if broken" before its
   breakout, on the chart and on its card; a pattern marked Lower TF says so on its card, as Pattern Scan does ---- */
{
  const o = await open(1440), q = o.p, look = async (pick, file) => {
    const g = await q.evaluate(pick => { const P = window.__i68.prim, L = P.d.patterns.list, y = L.filter(x => x.fill.length && (pick === 'ltf' ? x.lowerTf : x.target)).at(-1); if (!y) return null;
      if (pick === 'if') { y.breakout = null; y.closed = false }      // read as it stood before its breakout: the series need not hold one that waits
      const i = y.fill.map(f => f[0]), a = Math.min(...i), b = Math.max(...i), w = Math.max(30, b - a); window.__mcChart.ctx.chart.timeScale().setVisibleLogicalRange({ from:a - w, to:b + w }); return y.g }, pick); if (g === null) return null;
    await q.waitForTimeout(900); const at = await inside(q, g); if (!at) return { g, card:null }; await q.mouse.move(at[0] - 30, at[1]); await hover(q, at); await q.waitForTimeout(450);
    const r = await q.evaluate(g => { const P = window.__i68.prim, y = P.d.patterns.list.find(x => x.g === g); return { g, hot:P.hot, name:y.name, card:P.tip && P.tip.style.display !== 'none' ? P.tip.innerText : null, w:P.tip?.offsetWidth, h:P.tip?.offsetHeight } }, g);
    await shot(q, file, chartClip(await S(q))); return r };
  const L = await look('ltf', 'build_8_lower_tf.png'), F = await look('if', 'build_9_if_broken.png');
  check('a pattern marked Lower TF says so on its card, in Pattern Scan\'s words', !!L && L.hot === L.g && /Lower TF/.test(L.card) && /may read as a .+ on a lower timeframe/.test(L.card) && L.w <= 300, L);
  check('before the breakout the card names the target "Target if broken"', !!F && F.hot === F.g && /Target if broken/.test(F.card), F);
  await o.ctx.close();
}

/* ---- 9. the axis (CP84 (1)) ---- */
/* the share of the pane the visible candles fill, read from the Terminal's one place for it (RF28, UD485 B) */
const PRICE_FILL = +readFileSync(fileURLToPath(new URL('../../../apps/edge-bff/terminal/src/data/priceRoom.ts', import.meta.url)), 'utf8').match(/export const PRICE_FILL = ([\d.]+)/)[1];
if (!(PRICE_FILL > 0 && PRICE_FILL < 1)) throw new Error('i68_hide_check: PRICE_FILL not read from priceRoom.ts');
let nearShot, farShot;
{
  const o = await open(1440), q = o.p;
  const axis = () => q.evaluate(FILL => { const c = window.__mcChart.ctx, vr = c.chart.timeScale().getVisibleLogicalRange(), ax = window.__i68.axis(vr.from, vr.to), ps = c.chart.priceScale('left').getVisibleRange();
    /* the price pane's auto-fit (terminal/src/data/priceRoom.ts `roomed`): the candles fill FILL of the pane, the room split
       8 : 22 above and below, the lower end held at 0 for prices (ERRORS M1010: the 70 % fit was written here, RF28 made it 30 %) */
    const room = r => { const k = ((r[1] - r[0]) || Math.abs(r[1]) * .02 || 1) / FILL, min = r[0] - k * (1 - FILL) * 22 / 30;
      return [r[0] >= 0 && min < 0 ? 0 : min, r[1] + k * (1 - FILL) * 8 / 30] };
    return { vr, ax, ps:ps && [ps.from, ps.to], want:ax && room(ax.range || ax.base) } }, PRICE_FILL);
  const close = (a, b) => !!a && !!b && Math.abs(a[0] - b[0]) <= 0.005 * (b[1] - b[0]) && Math.abs(a[1] - b[1]) <= 0.005 * (b[1] - b[0]);
  let x = await axis();
  check('the active pattern\'s target in view widens the axis: the series\' room around the candles and the target (0.5 %)', !!x.ax?.range && x.ax.taken.includes(T) && x.ax.range[1] > x.ax.base[1] && close(x.ps, x.want), x);
  /* the labels keep clear of the chart's notes at its top right (the target at the top of a widened axis) */
  const clear = () => q.evaluate(() => { const P = window.__i68.prim, ov = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    return { avoid:P.avoid, labels:[...P.targets, ...P.edges].map(([g, b]) => ({ g, b, over:P.avoid.some(a => ov(a, b)) })) } });
  let cl = await clear();
  check('the widened axis\'s "Target" label keeps clear of the chart\'s notes (top right)', cl.avoid.length > 0 && cl.labels.some(l => l.g === T) && cl.labels.every(l => !l.over), cl);
  nearShot = await shot(q, 'build_6_axis_near.png', chartClip(await S(q)));
  /* hidden: the candles' range again */
  await q.evaluate(T => { const P = window.__i68.prim, pt = P.d.patterns.list.find(z => z.g === T); P.cp.hide(pt, false) }, T); await q.waitForTimeout(500);
  x = await axis();
  check('the pattern hidden: its target no longer widens the axis', x.ax?.range === null && close(x.ps, x.want), x);
  /* a price axis the person set stays as it is */
  await q.evaluate(() => window.__mcChart.ctx.chart.priceScale('left').applyOptions({ autoScale:false })); const ps0 = (await axis()).ps;
  await q.click('.ind-row[data-def="chart_patterns"] .ind-cphid'); await q.waitForTimeout(150);
  await q.click('.cp-hidlist .cp-hl-f button'); await q.waitForTimeout(500);
  x = await axis();
  check('a price axis the person set (auto-fit off) stays when the pattern is shown again', JSON.stringify(x.ps) === JSON.stringify(ps0) && (await S(q)).hidden.length === 0, { before:ps0, after:x.ps });
  await q.evaluate(() => window.__mcChart.ctx.chart.priceScale('left').applyOptions({ autoScale:true })); await q.waitForTimeout(400);
  /* zoomed in until the target is past 1.3 times: the axis keeps the candles, "Target ↑" at the top edge */
  const tp = R.found.T.target;
  await q.evaluate(ti => window.__mcChart.ctx.chart.timeScale().setVisibleLogicalRange({ from:ti - 24, to:ti + 8 }), tp.i); await q.waitForTimeout(800);
  x = await axis(); s = await S(q);
  /* the target's x: its own bar's; a measured move's (CP89, a leg from the breakout to the target's level) where its leg
     leaves the plot at the top */
  const edge = s.edges.find(e => e[0] === T), ebw = edge && edge[1][2] - edge[1][0];
  const tx = await q.evaluate(t => { const P = window.__i68.prim, D = P.d.patterns, ts = window.__mcChart.ctx.chart.timeScale(), X = i => ts.logicalToCoordinate(i + (D.off || 0));
    const Y = v => P.series.priceToCoordinate(D.conv(v)), x0 = X(t.i); if (t.i1 === undefined) return x0;
    const y0 = Y(t.v0), y1 = Y(t.v1); return x0 + (0 - y0) / (y1 - y0) * (X(t.i1) - x0) }, tp);
  check('zoomed in: the target past 1.3 times leaves the axis on the candles', x.ax && x.ax.range === null && !x.ax.taken.includes(T) && close(x.ps, x.want) && x.ps[1] < tp.v1, x);
  check('"Target ↑" waits at the plot\'s top edge (4 px, a step of 30 px down where the chart\'s note is) at the target\'s x (6 px before it, kept inside the plot)', !!edge && [4, 34, 64].includes(edge[1][1]) && near(edge[1][0], Math.max(2, Math.min(tx - 6, s.w - 4 - ebw)), 0.6), { edge, tx, w:s.w });
  cl = await clear();
  check('the far target\'s "Target ↑" keeps clear of the chart\'s notes', cl.labels.some(l => l.g === T) && cl.labels.every(l => !l.over), cl);
  farShot = await shot(q, 'build_7_axis_far.png', chartClip(s));
  check('no page error (axis run)', o.errors.length === 0, o.errors);
  await o.ctx.close();
}

/* ---- 10. 1152 and 390 px: the button inside the plot, the list inside the screen ---- */
for (const width of [1152, 390]) {
  const o = await open(width, { height:width < 600 ? 800 : 900 }), q = o.p;
  const cs = await q.evaluate(() => { const P = window.__i68.prim; return P.hits.filter(h => h.box[0] > 20 && h.box[2] < P.w - 20).sort((a, b) => (b.box[2] - b.box[0]) - (a.box[2] - a.box[0])).map(h => h.g) });
  let pt = null, c = null; for (const g of cs) { pt = await inside(q, g); if (pt) { c = g; break } }
  if (!pt) { check(`${width}: a pattern to hover`, false, c); await o.ctx.close(); continue }
  await q.mouse.click(pt[0], pt[1]); await q.waitForTimeout(300); let t = await S(q);   // CP93 B: the buttons come with a click
  const kb = await q.evaluate(() => { const r = document.querySelector('.cp-lock:not([hidden])')?.getBoundingClientRect(); return r ? [r.left, r.top, r.right, r.bottom] : null });
  check(`${width}: the Hide and Lock buttons inside the plot`, !!t.btn && !!kb && [t.btn, kb].every(b => b[0] >= t.el[0] + t.lw - 0.5 && b[2] <= t.el[0] + t.lw + t.w + 0.5 && b[1] >= t.el[1] - 0.5), { btn:t.btn, lock:kb, el:t.el, lw:t.lw, w:t.w });
  await q.click('.cp-hide:not(.cp-lock)'); await q.waitForTimeout(200);
  await q.click('.ind-row[data-def="chart_patterns"] .ind-cphid'); await q.waitForTimeout(200);
  const m = await q.evaluate(() => { const r = document.querySelector('.cp-hidlist').getBoundingClientRect(); return { l:r.left, r:r.right, t:r.top, b:r.bottom, vw:innerWidth, vh:innerHeight, sw:document.documentElement.scrollWidth } });
  check(`${width}: the list inside the screen, no sideways scroll`, m.l >= 0 && m.r <= m.vw && m.t >= 0 && m.b <= m.vh && m.sw <= m.vw, m);
  if (width === 390) await shot(q, 'build_390_list.png');
  check(`${width}: no page error`, o.errors.length === 0, o.errors);
  await o.ctx.close();
}
check('no page error (main run)', errors.length === 0, errors);

/* ---- 11. beside the agreed mockups at the same scale (KS-38) ---- */
{
  const mctx = await browser.newContext({ viewport:{ width:1440, height:1000 }, deviceScaleFactor:2 }), mp = await mctx.newPage();
  await mp.goto(pathToFileURL(MOCKUP).href); await mp.evaluate(() => document.fonts.ready);
  const chart = mp.locator('#chart'), cb = await chart.boundingBox();
  const hit = await mp.evaluate(() => { const e = document.querySelector('g[data-id^="double_bottom"] polygon.hit'), r = e.getBoundingClientRect(); return [r.left + r.width * 0.55, r.top + r.height * 0.6] });
  await mp.mouse.move(hit[0] - 5, hit[1]); await mp.mouse.move(hit[0], hit[1], { steps:3 }); await mp.waitForTimeout(200);
  const m1 = join(OUT, 'mock_1_hover.png'); await chart.screenshot({ path:m1 });
  const MOCK = await styles(mp, { 'Hide button':'#hide' });
  const hb = await mp.locator('#hide').boundingBox(); await mp.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2, { steps:6 }); await mp.waitForTimeout(200);
  const m2 = join(OUT, 'mock_2_tooltip.png'); await chart.screenshot({ path:m2 });
  await mp.click('#hide'); await mp.mouse.move(cb.x + 5, cb.y + cb.height - 5); await mp.waitForTimeout(250);
  const m3 = join(OUT, 'mock_3_hidden.png'); await chart.screenshot({ path:m3 });
  Object.assign(MOCK, await styles(mp, { 'Chip "N hidden"':'#chip', 'Note':'#toast', 'Note Undo':'#undo' }));
  await mp.click('#chip'); await mp.waitForTimeout(200);
  const m4 = join(OUT, 'mock_4_list.png'); await mp.screenshot({ path:m4, clip:{ x:cb.x, y:cb.y, width:Math.min(760, cb.width), height:360 } });
  Object.assign(MOCK, await styles(mp, { 'List':'#pop', 'List head':'#pop .ph', 'List head scope':'#pop .ph small', 'List row':'#pop .it', 'List row dates':'#pop .it small', 'Show':'#pop .it button', 'List foot':'#pop .ft', 'Show all':'#pop .ft button' }));
  MOCK['List'].width = await mp.evaluate(() => document.querySelector('#pop').getBoundingClientRect().width);
  /* each difference is fixed, or kept with its reason (KS-38); one without a reason fails */
  const WHY = { color:'the Terminal\'s ink tokens (--text #171717, --text-2 #666, --text-3 #8f8f8f; the mockup #171717, #4d4d4d, #6b6b6b)',
    'Note Undo|height':'the line height of the note\'s text, the same 12.5 px words', 'List row|height':'the row\'s second line follows the dates\' words (an intraday chart\'s dates are longer)',
    'List row dates|height':'the dates and how it ended take a second line where they are longer than the mockup\'s', 'List|height':'its rows, as above',
    'List head|height':'the same words and padding; the line box of the Terminal\'s font stack', 'List foot|height':'the same words; the line box of the Terminal\'s font stack', 'Chip "N hidden"|height':'',
    'Hide button|height':'', 'List head|gap':'kept: the least room between the words and the scope on a narrow screen; space-between places them as the mockup wherever the line has room',
    'List foot|gap':'kept: the least room between the footer\'s words and Show all on a narrow screen (390 px); as the mockup wherever the line has room' };
  const diff = [];
  for (const [k, m] of Object.entries(MOCK)) for (const [x, a] of Object.entries(m || {})) { const b = BUILT[k]?.[x];
    if (b === undefined || a === b || (typeof a === 'number' && Math.abs(a - b) <= 1)) continue;
    diff.push({ part:k, property:x, mockup:a, build:b, why:WHY[`${k}|${x}`] || (x === 'color' ? WHY.color : null) }) }
  R.styles = diff;
  for (const d of diff) check(`a difference from the mockup has its reason (${d.part} ${d.property})`, !!d.why, d);
  await mctx.close();
  const actx = await browser.newContext({ viewport:{ width:1440, height:1000 }, deviceScaleFactor:2 }), ap = await actx.newPage();
  await ap.goto(pathToFileURL(MOCK_AXIS).href); await ap.evaluate(() => document.fonts.ready);
  const a1 = join(OUT, 'mock_6_axis_A.png'), a2 = join(OUT, 'mock_7_axis_A2.png');
  await ap.locator('#c1a').screenshot({ path:a1 }); await ap.locator('#c1c').screenshot({ path:a2 });
  await actx.close();
  const pairs = [
    { title:'Hover: the pattern lifted, its card, the Hide button at the end of its name', mock:m1, build:[hoverShot] },
    { title:'On the Hide button: its tooltip, the card away', mock:m2, build:[tipShot] },
    { title:'After Hide: the legend\'s "1 hidden" and the note "… hidden · Undo" at the foot of the chart', mock:m3, build:[hiddenShot] },
    { title:'The list of hidden patterns from the chip', mock:m4, build:[listShot] },
    { title:'Selected (a click; the user\'s note on mockup v1, no mockup of its own): the others faded, its Hide button with no hover', mock:null, build:[selShot] },
    { title:'CP84 (1) A: the axis widened to the target (illustration A)', mock:a1, build:[nearShot] },
    { title:'CP84 (1) A2: a target past 1.3 times, "Target ↑" at the top edge (illustration A2)', mock:a2, build:[farShot] },
  ];
  const NOTES = ['The build is the Terminal\'s chart with SYNTHETIC rows (the mockup: made-up daily bars in a stand-in chart); the inks are the Terminal\'s tokens (--text-2 #666, --text-3 #8f8f8f; the mockup #4d4d4d, #6b6b6b).',
    ...R.styles.map(d => `${d.part} ${d.property}: mockup ${d.mockup}, build ${d.build}: ${d.why}`)];
  const { compose } = await import(pathToFileURL(join(ROOT, 'docs/known-slop/probe/side_by_side.mjs')).href);
  R.sideBySideFiles = await compose(pairs.map(x => ({ ...x, notes:NOTES })), OUT, { mockLabel:'Mockup (agreed)', buildLabel:'Build (lab, synthetic rows)', dsf:2 });
}
await browser.close(); await close();
writeFileSync(join(OUT, 'i68_hide_check.json'), JSON.stringify(R, null, 1));
console.log(JSON.stringify({ checks:R.checks, found:R.found, perf:R.perf }, null, 1));
console.log(bad.length ? `FAILED ${bad.length}:\n${bad.join('\n')}` : `all ${Object.keys(R.checks).length} checks pass; pictures in ${OUT}`);
if (bad.length) process.exit(1);
