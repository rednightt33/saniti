/* EXEC-CHART-PATTERNS T-R1, T-R2, CP74 A (the user 2026-12-18; mockup v2 verification/pattern_scan/mockup_i68_settings_v2.html
   "Ok", then "yes" and "Ok semua. Jalankan"): the settings window of the lab indicator I68 Chart Patterns in the lab build of
   the Terminal on serve.mjs's stand-in, with SYNTHETIC rows made here (made-up prices of a ticker SYNX, 1h bars 2023-01-02
   to 2026-12-17: 6,204 bars; never market data). look_check11.mjs reads the public build (no lab item), so this check is
   I68's. Checked:
     - the legend "Chart Patterns (Every pattern, 36 of 36, Strict)" by default (CP74 A), then with a Status and a count;
     - at 1440, 1152, 390 and 360 px: the window min(420px, 100vw - 24px), inside the screen, its body scrolling, nothing
       wider than the body, every word inside the body's content edge, the labels on one column (1 px), the controls ending
       on one edge (1 px), the boxes of each column on one x, each box in the middle of its words' line (1 px);
     - the keyboard: Tab reaches the Status, the quick choice, every family box and every type box; the arrows move the
       quick choice with the focus; Space ticks a box and the focus and the list's scroll stay; the Status is a select since
       CP83 (All, Active, Reached, Failed, Expired, Not broken out: six did not fit the pill) and applies a choice at once;
     - a family box unticks its types and is mixed while some are ticked; the quick choice follows the ticks; Cancel puts
       the settings back; Ok saves them (the saved chart holds hidden_types and status); Reset gives the defaults;
     - an entry saved before T-R1 and T-R2 (Show "Active only", Direction Bullish) opens as Recent, one per move with Status
       Active and the bullish column ticked (18 of 36), its legend saying so;
     - the time of a settings change (to the second frame) and of a pan frame (the frame callbacks while dragging), with
       Every pattern, Recent and no indicator, in the default view and zoomed out (PAGE_PERFORMANCE.md: a view change
       <= 100 ms);
     - the window beside the agreed mockup at the same width (KNOWN SLOP KS-38): the computed styles of the quick choice
       (the Status select against the window's Show select, CP83), the boxes, the family heads and counts, the columns' words, and the side-by-side
       pictures (docs/known-slop/probe/side_by_side.mjs).
   Usage (build first: cd apps/edge-bff/terminal && npm run build): node i68_settings_check.mjs [OUT]
   Exit 1 when a check fails; the report is OUT/i68_settings_check.json, the pictures OUT/*.png. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('i68_settings_check: playwright not found');
})();
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '../../..'), STATIC = join(ROOT, 'apps/edge-bff/static');
const MOCKUP = join(ROOT, 'verification/pattern_scan/mockup_i68_settings_v2.html');
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'i68-')), DATA = join(OUT, 'data');
mkdirSync(DATA, { recursive:true });
if (!existsSync(join(STATIC, 'terminal-app-lab', 'index.html'))) throw new Error('i68_settings_check: no lab build (npm run build in apps/edge-bff/terminal)');
const BUILD = join(OUT, 'build', 'terminal-app');
mkdirSync(join(BUILD, 'lab'), { recursive:true });
cpSync(join(STATIC, 'terminal-app-lab', 'index.html'), join(BUILD, 'index.html'));
cpSync(join(STATIC, 'terminal-app-lab', 'assets'), join(BUILD, 'lab', 'assets'), { recursive:true });
cpSync(join(STATIC, 'fonts'), join(OUT, 'build', 'fonts'), { recursive:true });
process.env.TERMINAL_BUILD = BUILD;

/* ---- the synthetic rows: a seeded walk in regimes (made-up prices), 1h bars 09:00-16:00 WIB without 12:00, and the days ---- */
{
  let a = 68; const r = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
  const tick = x => Math.max(5, Math.round(x / 5) * 5), ix = [];
  let p = 4000, drift = 0, left = 0;
  for (let d = new Date(Date.UTC(2023, 0, 2)); d <= new Date(Date.UTC(2026, 11, 17)); d.setUTCDate(d.getUTCDate() + 1)) {
    if ([0, 6].includes(d.getUTCDay())) continue;
    const base = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 2, 0) / 1000;
    for (let m = 0; m < 420; m += 60) {
      if (m >= 180 && m < 240) continue;
      if (left-- <= 0) { const k = r(); drift = k < .3 ? .0015 + r() * .003 : k < .55 ? -(.0015 + r() * .003) : (r() - .5) * .0008; left = 6 + Math.floor(r() * 40) }
      const o = p; p = p * (1 + drift + (r() - .5) * .012);
      ix.push([base + m * 60, tick(o), tick(Math.max(o, p) * (1 + r() * .004)), tick(Math.min(o, p) * (1 - r() * .004)), tick(p), Math.round(1e5 * (0.5 + r()))]);
    }
  }
  const daily = []; for (const [t, o, h, l, c, v] of ix) { const day = new Date((t + 7 * 3600) * 1000).toISOString().slice(0, 10), g = daily.at(-1);
    if (g && g[0] === day) { g[2] = Math.max(g[2], h); g[3] = Math.min(g[3], l); g[4] = c; g[5] += v } else daily.push([day, o, h, l, c, v]) }
  const put = (n, rows) => writeFileSync(join(DATA, n), JSON.stringify({ rows }));
  put('ix_SYNX_1h.json', ix); put('px_SYNX.json', daily); put('px_IHSG.json', daily.map(x => [x[0], x[1] / 2, x[2] / 2, x[3] / 2, x[4] / 2, x[5]]));
}
const { serve } = await import('./serve.mjs');
const { origin, close } = await serve(DATA, 'SYNX');
const browser = await playwright.chromium.launch();
const R = { checks:{}, widths:{}, perf:{}, styles:{}, pictures:[] }, bad = [];
const check = (name, ok, got) => { R.checks[name] = ok ? 'pass' : { fail:got }; if (!ok) bad.push(`${name}: ${JSON.stringify(got)}`) };
const OLD_ENTRY = '[{"def":"chart_patterns","on":true,"params":{"show":"Active only","direction":"Bullish","textbook_only":false,"profile":"Strict"}}]';

async function open(width, seed = '[{"def":"chart_patterns","on":true}]', { frames = false, height = 900 } = {}) {
  const ctx = await browser.newContext({ viewport:{ width, height }, deviceScaleFactor:2 });
  await ctx.addInitScript(seed => { if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
    localStorage.setItem('ml.symbol', 'SYNX'); localStorage.setItem('ml.tf', '1h'); localStorage.setItem('ml.ind.v1', seed); localStorage.setItem('ml.stats.collapsed', '1') }, seed);
  /* the frame callbacks' time while recording (a pan's frames) */
  if (frames) await ctx.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__frames = []; window.__rec = false;
    window.requestAnimationFrame = cb => raf(t => { const t0 = performance.now(); cb(t); if (window.__rec) window.__frames.push(performance.now() - t0) }) });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto(origin + '/terminal-app/');
  await p.waitForFunction(() => !!window.marketLabIndicators, null, { timeout:30000 });
  await p.waitForFunction(() => !!document.querySelector('.ind-row[data-def="chart_patterns"] .ind-k')?.textContent, null, { timeout:30000 }).catch(() => {});
  await p.waitForTimeout(2500);
  return { p, ctx, errors };
}
/* CP83: the Status select of the open window (a row's select has its row's label for its name) */
const statusSel = p => p.locator('.idlg-back:not([hidden]) .idlg-row', { has:p.locator(':scope > span', { hasText:/^Status$/ }) }).locator('select');
const legend = p => p.evaluate(() => document.querySelector('.ind-row[data-def="chart_patterns"] .ind-k')?.textContent || '');
const openDialog = async p => { await p.evaluate(() => document.querySelector('.ind-row[data-def="chart_patterns"] [data-act="cfg"]').click()); await p.waitForSelector('.idlg-back:not([hidden]) .idlg-types'); await p.waitForTimeout(200) };
const dlgShot = async (p, file) => { const box = await p.locator('.idlg-back:not([hidden]) .idlg').boundingBox(); await p.screenshot({ path:join(OUT, file), clip:{ x:Math.max(0, box.x - 8), y:Math.max(0, box.y - 8), width:box.width + 16, height:box.height + 16 } }); R.pictures.push(join(OUT, file)); return join(OUT, file) };
const state = p => p.evaluate(() => { const d = document.querySelector('.idlg-back:not([hidden]) .idlg');
  return { count:d.querySelector('.idlg-types-n')?.textContent, status:[...d.querySelectorAll('.idlg-row')].find(r => r.querySelector(':scope > span')?.textContent === 'Status')?.querySelector('select')?.value ?? null,
    quick:d.querySelector('.idlg-seg[data-key="hidden_types-quick"] [aria-pressed="true"]')?.dataset.v ?? null, show:d.querySelector('.idlg-row select')?.value,
    fams:[...d.querySelectorAll('.idlg-types-famhd')].map(h => ({ name:h.querySelector('span').textContent, n:h.querySelector('small').textContent, on:h.querySelector('input').checked, mixed:h.querySelector('input').indeterminate })),
    unticked:[...d.querySelectorAll('input[data-t]')].filter(x => !x.checked).map(x => x.dataset.t) } });

/* ---- 1. the default legend, the layout at four widths ---- */
for (const width of [1440, 1152, 390, 360]) {
  const { p, ctx, errors } = await open(width);
  if (width === 1440) check('legend by default (CP74 A)', await legend(p) === 'Chart Patterns (Every pattern, 36 of 36, Strict)', await legend(p));
  await openDialog(p);
  const m = await p.evaluate(() => {
    const d = document.querySelector('.idlg-back:not([hidden]) .idlg'), body = d.querySelector('.idlg-body'), dr = d.getBoundingClientRect(), br = body.getBoundingClientRect(), bs = getComputedStyle(body);
    const cl = br.left + parseFloat(bs.paddingLeft), cr = br.right - parseFloat(bs.paddingRight) - (body.offsetWidth - body.clientWidth);
    const textBox = el => { const rg = document.createRange(); rg.selectNodeContents(el); const rs = [...rg.getClientRects()]; return rs.length ? { left:Math.min(...rs.map(x => x.left)), right:Math.max(...rs.map(x => x.right)), top:Math.min(...rs.map(x => x.top)), bottom:Math.max(...rs.map(x => x.bottom)) } : null };
    const out = [...d.querySelectorAll('.idlg-body span, .idlg-body small, .idlg-body b, .idlg-body button, .idlg-body select, .idlg-body input')].filter(e => e.offsetParent)
      .map(e => ({ e, r:e.getBoundingClientRect() })).filter(({ r }) => r.left < cl - 0.5 || r.right > cr + 0.5).map(({ e, r }) => `${e.tagName}.${e.className} "${(e.textContent || e.value || '').slice(0, 30)}" ${r.left.toFixed(1)}-${r.right.toFixed(1)} of ${cl.toFixed(1)}-${cr.toFixed(1)}`);
    const labs = [...d.querySelectorAll('.idlg-row > span:first-child, .idlg-types-lab')].map(e => +textBox(e.firstChild?.nodeType === 3 ? e : e).left.toFixed(2));
    const ctlEnd = [d.querySelectorAll('.idlg-row select')[0], [...d.querySelectorAll('.idlg-row')].find(r => r.querySelector(':scope > span')?.textContent === 'Status')?.querySelector('select'), d.querySelector('.idlg-row .toggle'), d.querySelectorAll('.idlg-row select')[2], d.querySelector('.idlg-seg[data-key="hidden_types-quick"]')].map(e => e ? +e.getBoundingClientRect().right.toFixed(2) : null);
    const col = c => [...d.querySelectorAll('.idlg-types-grid')].flatMap(g => [...g.children].filter((_, k) => k % 2 === c).map(it => it.querySelector('input')?.getBoundingClientRect().left).filter(x => x !== undefined)).map(x => +x.toFixed(2));
    const mid = [...d.querySelectorAll('.idlg-types-it, .idlg-types-famhd')].map(it => { const cb = it.querySelector('input').getBoundingClientRect(), t = textBox(it.querySelector('span')); const lines = Math.round((t.bottom - t.top) / 16.25);
      return lines > 1 ? 0 : Math.abs((cb.top + cb.bottom) / 2 - (t.top + t.bottom) / 2) }).filter(x => x > 1.01);
    return { vw:innerWidth, vh:innerHeight, dlg:{ w:+dr.width.toFixed(2), left:+dr.left.toFixed(1), right:+dr.right.toFixed(1), top:+dr.top.toFixed(1), bottom:+dr.bottom.toFixed(1) },
      body:{ overflowY:bs.overflowY, scrolls:body.scrollHeight > body.clientHeight + 1, sideways:body.scrollWidth > body.clientWidth + 1 }, outside:out, labs, ctlEnd, col0:col(0), col1:col(1), offMiddle:mid.length,
      quickWrapped:d.querySelector('.idlg-seg[data-key="hidden_types-quick"]').getBoundingClientRect().top > d.querySelector('.idlg-types-lab').getBoundingClientRect().bottom };
  });
  R.widths[width] = m;
  const spread = a => Math.max(...a) - Math.min(...a);
  check(`${width}: window min(420px, 100vw - 24px), inside the screen`, Math.abs(m.dlg.w - Math.min(420, m.vw - 24)) <= 1 && m.dlg.left >= 0 && m.dlg.right <= m.vw && m.dlg.top >= 0 && m.dlg.bottom <= m.vh, m.dlg);
  check(`${width}: the body scrolls (the list inside the window), nothing wider than it`, m.body.overflowY === 'auto' && m.body.scrolls && !m.body.sideways, m.body);
  check(`${width}: every word and control inside the body's content edge`, m.outside.length === 0, m.outside);
  check(`${width}: the labels on one column (1 px)`, spread(m.labs) <= 1, m.labs);
  check(`${width}: the controls end on one edge (1 px)`, spread(m.ctlEnd) <= 1, m.ctlEnd);
  check(`${width}: the boxes of each column on one x (1 px)`, spread(m.col0) <= 1 && spread(m.col1) <= 1, { col0:[Math.min(...m.col0), Math.max(...m.col0)], col1:[Math.min(...m.col1), Math.max(...m.col1)] });
  check(`${width}: each box in the middle of its words' line (1 px)`, m.offMiddle === 0, m.offMiddle);
  if (width === 1440 || width === 390) {
    await dlgShot(p, `i68_${width}_1_top.png`);
    await p.evaluate(() => { const b = document.querySelector('.idlg-back:not([hidden]) .idlg-body'); b.scrollTop = b.querySelector('.idlg-types-fam:nth-of-type(5)')?.offsetTop ?? 600 });
    await p.waitForTimeout(150); await dlgShot(p, `i68_${width}_2_scrolled.png`);
    await p.evaluate(() => { const b = document.querySelector('.idlg-back:not([hidden]) .idlg-body'); b.scrollTop = b.scrollHeight });
    await p.waitForTimeout(150); await dlgShot(p, `i68_${width}_3_end.png`);
    /* the mockup's partial state: Status Reached, Reversal unticked but Double Bottom */
    await p.evaluate(() => { const b = document.querySelector('.idlg-back:not([hidden]) .idlg-body'); b.scrollTop = 0 });
    await statusSel(p).selectOption('Reached');
    const rev = p.locator('.idlg-types-fam', { hasText:'Reversal' });
    await rev.locator('.idlg-types-famhd input').click(); await rev.locator('input[data-t="double_bottom"]').click(); await p.waitForTimeout(200);
    await p.evaluate(() => { const b = document.querySelector('.idlg-back:not([hidden]) .idlg-body'); b.scrollTop = 0 });
    await p.waitForTimeout(150); await dlgShot(p, `i68_${width}_4_reached_partial_top.png`);
    await rev.scrollIntoViewIfNeeded(); await p.waitForTimeout(150); await dlgShot(p, `i68_${width}_5_reached_partial_family.png`);
    const st = await state(p), lg = await legend(p);
    if (width === 1440) {
      check('a family box unticks its types; mixed with one ticked again; the counts follow', JSON.stringify(st.fams.find(f => f.name === 'Reversal')) === JSON.stringify({ name:'Reversal', n:'1 of 6', on:false, mixed:true }) && st.count === '31 of 36' && st.quick === null, st);
      check('the legend follows the window while it is open (Status and count)', lg === 'Chart Patterns (Every pattern, Reached, 31 of 36, Strict)', lg);
      await p.screenshot({ path:join(OUT, 'i68_1440_6_chart_reached.png') }); R.pictures.push(join(OUT, 'i68_1440_6_chart_reached.png'));
    }
  }
  check(`${width}: no page error`, errors.length === 0, errors);
  await ctx.close();
}

/* ---- 2. the keyboard and the buttons of the window ---- */
{
  const { p, ctx } = await open(1440);
  await openDialog(p);
  const desc = () => p.evaluate(() => { const a = document.activeElement; return a?.dataset?.t ? 't:' + a.dataset.t : a?.dataset?.group ? 'g:' + a.dataset.group
    : a?.closest?.('.idlg-seg') ? `seg:${a.closest('.idlg-seg').dataset.key}:${a.dataset.v}` : a?.dataset?.act ? 'act:' + a.dataset.act : a?.tagName === 'SELECT' ? 'select:' + a.closest('.idlg-row')?.querySelector(':scope > span')?.textContent : a?.tagName + '.' + (a?.className || '') });
  await p.focus('.idlg-back:not([hidden]) .idlg-row select');
  const seen = new Set();
  for (let k = 0; k < 120; k++) { await p.keyboard.press('Tab'); const d = await desc(); seen.add(d); if (d === 'act:ok') break }
  const types = await p.$$eval('.idlg-back:not([hidden]) input[data-t]', xs => xs.map(x => 't:' + x.dataset.t));
  const missing = [...types, ...[0, 1, 2, 3, 4, 5, 6].map(k => 'g:' + k), 'select:Status', 'seg:hidden_types-quick:all'].filter(x => !seen.has(x));
  check('Tab reaches the Status choice, the quick choice, every family box and every type box (36 + 7)', missing.length === 0 && types.length === 36, missing);
  /* CP83: the Status is a select (six choices: All, Active, Reached, Failed, Expired, Not broken out; a pill of six did not fit
     the 420 px window, "Not broken out" 83 px past its edge); the arrow keys move it as any select */
  const stSel = statusSel(p), stOpts = await stSel.locator('option').allTextContents();
  check('the Status choices (CP83)', stOpts.join('|') === 'All|Active|Reached|Failed|Expired|Not broken out', stOpts);
  /* a native select: its keys are the browser's own (Tab reaches it, above); a choice redraws the legend at once */
  await stSel.selectOption('Active'); await p.waitForTimeout(150);
  check('a Status choice applies at once (the legend follows)', (await state(p)).status === 'Active' && /Active/.test(await legend(p)), [(await state(p)).status, await legend(p)]);
  await stSel.selectOption('Not broken out'); await p.waitForTimeout(150);
  check('Not broken out in the legend (CP83)', /Not broken out/.test(await legend(p)), await legend(p));
  await stSel.selectOption('All'); await p.waitForTimeout(150);
  await p.focus('.idlg-seg[data-key="hidden_types-quick"] button[data-v="all"]'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
  const q = await state(p);
  check('the arrow keys move the quick choice: Bullish ticks the bullish column (18 of 36), the focus with it', (await desc()) === 'seg:hidden_types-quick:col0' && q.count === '18 of 36' && q.quick === 'col0', [await desc(), q.count, q.quick]);
  await p.click('.idlg-seg[data-key="hidden_types-quick"] button[data-v="all"]');
  const cup = '.idlg-back:not([hidden]) input[data-t="cup_breakout"]';
  await p.locator(cup).scrollIntoViewIfNeeded(); await p.focus(cup);
  const top0 = await p.$eval('.idlg-back:not([hidden]) .idlg-body', b => b.scrollTop);
  await p.keyboard.press('Space'); await p.waitForTimeout(150);
  const after = { focus:await desc(), top:await p.$eval('.idlg-back:not([hidden]) .idlg-body', b => b.scrollTop), st:await state(p) };
  check('Space ticks a box; the focus and the list\'s scroll stay', after.focus === 't:cup_breakout' && after.top === top0 && after.st.unticked.join() === 'cup_breakout' && after.st.count === '35 of 36', { ...after, top0 });
  await p.click('.idlg-back:not([hidden]) [data-act="cancel"]'); await p.waitForTimeout(200);
  check('Cancel puts the settings back', (await legend(p)) === 'Chart Patterns (Every pattern, 36 of 36, Strict)', await legend(p));
  await openDialog(p);
  await statusSel(p).selectOption('Failed'); await p.click('.idlg-seg[data-key="hidden_types-quick"] button[data-v="col1"]');
  await p.click('.idlg-back:not([hidden]) [data-act="ok"]'); await p.waitForTimeout(300);
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('ml.ind.v1') || '[]').find(x => x.def === 'chart_patterns')?.params);
  check('Ok saves the choice with the chart (status, hidden_types)', saved?.status === 'Failed' && saved?.hidden_types?.length === 18 && (await legend(p)) === 'Chart Patterns (Every pattern, Failed, 18 of 36, Strict)', { saved, legend:await legend(p) });
  await openDialog(p); await p.click('.idlg-back:not([hidden]) [data-act="reset"]'); await p.waitForTimeout(200);
  const rs = await state(p);
  check('Reset gives the defaults (Every pattern, All, 36 of 36)', rs.show === 'Every pattern' && rs.status === 'All' && rs.count === '36 of 36' && rs.quick === 'all', rs);
  await ctx.close();
}

/* ---- 3. an entry saved before T-R1 and T-R2 ---- */
{
  const { p, ctx } = await open(1440, OLD_ENTRY);
  const lg = await legend(p);
  await openDialog(p);
  const st = await state(p);
  check('a saved Show "Active only" and Direction Bullish open as Recent, one per move, Status Active, the bullish column (18 of 36)',
    lg === 'Chart Patterns (Recent, one per move, Active, 18 of 36, Strict)' && st.show === 'Recent, one per move' && st.status === 'Active' && st.quick === 'col0' && st.count === '18 of 36', { lg, st });
  await dlgShot(p, 'i68_1440_7_migrated_old_entry.png');
  await ctx.close();
}

/* ---- 4. time: a settings change and a pan frame (PAGE_PERFORMANCE.md) ---- */
for (const [label, seed] of [['no indicator', '[]'], ['Recent, one per move', '[{"def":"chart_patterns","on":true,"params":{"show":"Recent, one per move"}}]'], ['Every pattern', '[{"def":"chart_patterns","on":true}]']]) {
  const { p, ctx } = await open(1440, seed, { frames:true, height:900 });
  const box = await p.locator('#chart').boundingBox(), cx = box.x + box.width * 0.6, cy = box.y + box.height * 0.35, out = {};
  for (const view of ['default', 'zoomed out']) {
    if (view === 'zoomed out') { await p.mouse.move(cx, cy); for (let k = 0; k < 40; k++) { await p.mouse.wheel(0, 400); await p.waitForTimeout(20) } await p.waitForTimeout(800) }
    await p.mouse.move(cx, cy); await p.mouse.down(); await p.evaluate(() => { window.__frames = []; window.__rec = true });
    for (let k = 0; k < 60; k++) { await p.mouse.move(cx - k * 8, cy); await p.waitForTimeout(16) }
    await p.mouse.up();
    const f = (await p.evaluate(() => { window.__rec = false; return window.__frames })).sort((a, b) => a - b);
    out[view] = { callbacks_ms_per_step:+(f.reduce((a, b) => a + b, 0) / 60).toFixed(1), p95_ms:+f[Math.floor(0.95 * (f.length - 1))].toFixed(1), max_ms:+f.at(-1).toFixed(1) };
  }
  if (seed !== '[]') {
    await openDialog(p);
    const click = sel => p.evaluate(async s => { const b = document.querySelector(s), t0 = performance.now(); b.click(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return +(performance.now() - t0).toFixed(1) }, sel);
    const choose = v => p.evaluate(async v => { const d = document.querySelector('.idlg-back:not([hidden]) .idlg'), b = [...d.querySelectorAll('.idlg-row')].find(r => r.querySelector(':scope > span')?.textContent === 'Status')?.querySelector('select'), t0 = performance.now(); b.value = v; b.dispatchEvent(new Event('change', { bubbles:true }));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return +(performance.now() - t0).toFixed(1) }, v);
    out.change_ms = [];
    for (const v of ['Reached', 'Failed', 'Not broken out', 'Active', 'All']) out.change_ms.push(await choose(v));
    for (const v of ['col0', 'none', 'all']) out.change_ms.push(await click(`.idlg-seg[data-key="hidden_types-quick"] button[data-v="${v}"]`));
    out.change_ms.push(await click('.idlg-back:not([hidden]) input[data-t="double_top"]'));
  }
  R.perf[label] = out;
  await ctx.close();
}
for (const [label, o] of Object.entries(R.perf)) {
  for (const view of ['default', 'zoomed out']) check(`${label}, ${view}: a pan frame within the view-change budget (100 ms)`, o[view].max_ms <= 100, o[view]);
  if (o.change_ms) check(`${label}: a settings change to its second frame within 100 ms`, Math.max(...o.change_ms) <= 100, o.change_ms);
}

/* ---- 5. beside the agreed mockup at the same width (KS-38): computed styles and pictures ---- */
const STYLE = ['width', 'height', 'fontSize', 'fontWeight', 'color', 'backgroundColor', 'borderRadius', 'paddingLeft', 'paddingRight', 'gap', 'minHeight', 'accentColor'];
const read = (p, map) => p.evaluate(({ map, STYLE }) => Object.fromEntries(Object.entries(map).map(([k, sel]) => { const e = document.querySelector(sel); if (!e) return [k, null];
  const s = getComputedStyle(e), r = e.getBoundingClientRect(); return [k, Object.fromEntries(STYLE.map(x => [x, x === 'width' ? +r.width.toFixed(1) : x === 'height' ? +r.height.toFixed(1) : s[x]]))] })), { map, STYLE });
/* CP83: the Status left the pill for a select (six choices); the agreed mockup's pill has no counterpart now, so the Status is
   compared with the window's other select (Show) below, the one control of its kind */
const MOCK_SEL = {
  'Quick choice':'.cell.live .cp-quick', 'Quick button':'.cell.live .cp-quick button:not(.active)', 'Patterns head':'.cell.live .cp-head', 'Count N of 36':'.cell.live .cp-count', 'Columns words':'.cell.live .cp-cols',
  'Family head':'.cell.live .cp-famhd', 'Family count':'.cell.live .cp-famhd small', 'Type row':'.cell.live .cp-it', 'Checkbox':'.cell.live .cp-it input', 'Bullish arrow':'.cell.live .cp-ar.up', 'Bearish arrow':'.cell.live .cp-ar.dn', 'Legend':'.cp-legend .cp-lg-name' };
const BUILD_SEL = {
  'Quick choice':'.idlg-seg[data-key="hidden_types-quick"]', 'Quick button':'.idlg-seg[data-key="hidden_types-quick"] button:not(.active)', 'Patterns head':'.idlg-types-head', 'Count N of 36':'.idlg-types-n', 'Columns words':'.idlg-types-cols',
  'Family head':'.idlg-types-famhd', 'Family count':'.idlg-types-famhd small', 'Type row':'.idlg-types-it', 'Checkbox':'.idlg-types-it input', 'Bullish arrow':'.idlg-types-ar.up', 'Bearish arrow':'.idlg-types-ar.down', 'Legend':'.ind-row[data-def="chart_patterns"] .ind-k' };
for (const width of [1440, 390]) {
  const mctx = await browser.newContext({ viewport:{ width, height:1100 }, deviceScaleFactor:2 }), mp = await mctx.newPage();
  await mp.goto(pathToFileURL(MOCKUP).href); await mp.evaluate(() => document.fonts.ready);
  const mock = await read(mp, MOCK_SEL);
  const mockShot = async (file, cell = 0) => { await mp.locator('.cell.live .idlg').nth(cell).screenshot({ path:join(OUT, file) }); return join(OUT, file) };
  const m1 = await mockShot(`mock_${width}_1_top.png`), mFull = await mockShot(`mock_${width}_full.png`, 1);
  const cell = mp.locator('.cell.live').first();
  await cell.locator('.idlg-seg[data-key=status] button[data-v=Reached]').click();
  await cell.locator('[data-fam]').nth(5).locator('[data-famcb]').click(); await cell.locator('input[data-t=double_bottom]').click();
  const m4 = await mockShot(`mock_${width}_4_reached_partial_top.png`);
  await cell.locator('[data-fam]').nth(5).scrollIntoViewIfNeeded(); const m5 = await mockShot(`mock_${width}_5_reached_partial_family.png`);
  await mp.locator('.cp-legend').screenshot({ path:join(OUT, `mock_${width}_legend.png`) });
  await mctx.close();
  const { p, ctx } = await open(width);
  await openDialog(p);
  const built = await read(p, BUILD_SEL);
  const pair = await p.evaluate(STYLE => { const d = document.querySelector('.idlg-back:not([hidden]) .idlg'), one = n => [...d.querySelectorAll('.idlg-row')].find(r => r.querySelector(':scope > span')?.textContent === n)?.querySelector('select');
    const st = e => { if (!e) return null; const c = getComputedStyle(e), r = e.getBoundingClientRect(); return Object.fromEntries(STYLE.map(x => [x, x === 'width' ? +r.width.toFixed(1) : x === 'height' ? +r.height.toFixed(1) : c[x]])) };
    return { show:st(one('Show')), status:st(one('Status')) } }, STYLE);
  const off = STYLE.filter(k => !['width'].includes(k) && pair.show?.[k] !== pair.status?.[k]);
  check(`${width}: the Status select looks as the Show select (CP83)`, pair.status && off.length === 0, off.map(k => [k, pair.show?.[k], pair.status?.[k]]));
  /* the legend in the mockup's state: Status Reached, Reversal unticked but Double Bottom (31 of 36), its row's buttons shown */
  await statusSel(p).selectOption('Reached');
  const rev = p.locator('.idlg-types-fam', { hasText:'Reversal' });
  await rev.locator('.idlg-types-famhd input').click(); await rev.locator('input[data-t="double_bottom"]').click();
  await p.click('.idlg-back:not([hidden]) [data-act="ok"]'); await p.waitForTimeout(300);
  await p.hover('.ind-row[data-def="chart_patterns"] .ind-k'); await p.waitForTimeout(200);
  Object.assign(built, await read(p, { Legend:BUILD_SEL.Legend }));
  await p.locator('.ind-row[data-def="chart_patterns"]').screenshot({ path:join(OUT, `i68_${width}_legend.png`) });
  await ctx.close();
  const diff = [];
  for (const k of Object.keys(MOCK_SEL)) for (const x of STYLE) { const a = mock[k]?.[x], b = built[k]?.[x];
    if (a === undefined || b === undefined || a === b) continue;
    if ((x === 'width' || x === 'height') && Math.abs(a - b) <= 1) continue;
    diff.push({ part:k, property:x, mockup:a, build:b }) }
  R.styles[width] = { differences:diff };
  if (width === 1440 || width === 390) R.sideBySide = [...(R.sideBySide || []),
    { title:`${width} px: the window as it opens (mockup: the middle window)`, mock:m1, build:[join(OUT, `i68_${width}_1_top.png`)] },
    { title:`${width} px: the whole list (mockup: the right window, opened full; build: its body scrolled)`, mock:mFull, build:[join(OUT, `i68_${width}_1_top.png`), join(OUT, `i68_${width}_2_scrolled.png`), join(OUT, `i68_${width}_3_end.png`)] },
    { title:`${width} px: Status Reached, Reversal unticked but Double Bottom`, mock:m4, build:[join(OUT, `i68_${width}_4_reached_partial_top.png`)] },
    { title:`${width} px: the same, the Reversal family in view`, mock:m5, build:[join(OUT, `i68_${width}_5_reached_partial_family.png`)] },
    { title:`${width} px: the legend`, mock:join(OUT, `mock_${width}_legend.png`), build:[join(OUT, `i68_${width}_legend.png`)] }];
}
await browser.close(); await close();
/* each difference with its reason (KS-38: a difference is fixed, or kept and named); one without a reason fails */
const WHY = {
  'Patterns head|fontSize':'the label at the dialog\'s row size (--fs-base 13 px, as Show and Status); the mockup\'s 13.5 px is the rows\' size before the type tokens',
  'Quick choice|fontSize':'the pill\'s own size, inherited from its head; its buttons are 12.5 px in both (--fs-md)',
  'Bearish arrow|color':'the Terminal\'s down token (--down #f23645), no literal colour; the mockup wrote #e5484d',
  'Legend|width':'the Terminal\'s own legend row, unchanged (the mockup drew a stand-in of it)', 'Legend|height':'the Terminal\'s own legend row, unchanged',
  'Legend|fontSize':'the Terminal\'s legend size (--fs-12), unchanged', 'Legend|color':'the Terminal\'s legend ink, unchanged' };
const SAME_STRUCTURE = ['Kept as the Terminal draws it (the mockup drew these rows of the current window loosely, its "SEKARANG" box the same way): Textbook only is the Terminal\'s switch (the mockup: a checkbox); Show and Detection profile are the Terminal\'s 32 px fields with the width of their text (the mockup: the 28 px small field); the first field holds the focus when the window opens.'];
for (const [w, st] of Object.entries(R.styles)) for (const d of st.differences) { d.why = WHY[`${d.part}|${d.property}`] || null; check(`${w}: a difference from the mockup has its reason (${d.part} ${d.property})`, !!d.why, d) }
const { compose } = await import(pathToFileURL(join(ROOT, 'docs/known-slop/probe/side_by_side.mjs')).href);
R.sideBySideFiles = await compose(R.sideBySide.map(x => { const w = x.title.slice(0, 4).trim();
  return { ...x, notes:[...SAME_STRUCTURE, ...(R.styles[w]?.differences || []).map(d => `${d.part} ${d.property}: mockup ${d.mockup}, build ${d.build}: ${d.why}`)] } }), OUT, { mockLabel:'Mockup v2 (agreed)', buildLabel:'Build (lab, synthetic rows)', dsf:2 });
writeFileSync(join(OUT, 'i68_settings_check.json'), JSON.stringify(R, null, 1));
console.log(JSON.stringify({ checks:R.checks, perf:R.perf, styles:R.styles }, null, 1));
console.log(bad.length ? `FAILED ${bad.length}:\n${bad.join('\n')}` : `all ${Object.keys(R.checks).length} checks pass; pictures in ${OUT}`);
if (bad.length) process.exit(1);
