/* EXEC-CRYPTO-PAGES T2 (the user's go 2026-12-25, the mock-up of that day: verification/asset_door/t2_mockup): an instrument
   of the asset door (a coin first) in the Terminal, measured in the browser on the stand-in's made-up assets
   (asset_shelf.mjs: two classes, so nothing here can pass by the word "crypto").

     node verification/terminal_api/terminal_look/look_check_assets.mjs <out folder> <DATA folder> [parts: A, B, D, E, F; all]

   The parts stand alone, so several run at once.

   DATA holds the exported rows of the stock the page falls back to and switches to (px_BBRI.json, bk_BBRI.json: real rows,
   out of Git); the assets need no file. Build the Terminal first (apps/edge-bff/terminal: npm run build).
   A: a coin's page (what it shows, what it does not, its axis, its legend, its Statistics); B: the search (variant A: the
   markets as pills); C: a stock after a coin and a coin after a stock, in place; D: who does not hold the shelf; E: timings
   at the real size of the lists (PAGE_PERFORMANCE.md section 1). Each line is measured; a failure exits 1. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { serve, needFiles } from './serve.mjs';

const [OUT, DATA = process.env.LOOK_DATA, PARTS = 'ABDEF'] = process.argv.slice(2), on = part => PARTS.includes(part);
if (!OUT || !DATA) throw new Error('usage: look_check_assets.mjs <out folder> <DATA folder>');
mkdirSync(OUT, { recursive:true });
needFiles(DATA, ['px_BBRI.json', 'bk_BBRI.json']);
const playwright = createRequire(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js'))('playwright');
const browser = await playwright.chromium.launch();
const results = [];
const check = (name, ok, got) => { results.push({ name, ok:!!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ': ' + JSON.stringify(got).slice(0, 700)}`) };
const WIDTHS = [['d1440', 1440], ['s1280', 1280], ['d1152', 1152]];

/** a page of the stand-in on `symbol` (and timeframe); `shelf`: whether the principal holds the asset shelf */
async function open(s, symbol, { tf = 'D', width = 1440, stats = false, wait = true } = {}) {
  const ctx = await browser.newContext({ viewport:{ width, height:900 }, deviceScaleFactor:1 }), p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  await p.addInitScript(([sym, t, st]) => { localStorage.setItem('ml.symbol', sym); localStorage.setItem('ml.tf', t); if (st) localStorage.setItem('ml.stats.collapsed', '0') }, [symbol, tf, stats]);
  await p.goto(s.origin + '/terminal-app/');
  if (wait) { await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(1500) }
  return { p, errs, close:() => ctx.close() };
}
const facts = p => p.evaluate(() => {
  const shown = q => { const e = document.querySelector(q); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0 };
  const r = q => { const b = document.querySelector(q)?.getBoundingClientRect(); return b ? { l:b.left, t:b.top, r:b.right, b:b.bottom, w:b.width, h:b.height } : null };
  const unit = document.querySelector('#symbolPill .fi-unit'), alert = document.getElementById('alertBtn'), range = document.getElementById('statsRange');
  const nav = document.querySelector('#chart').__smoothNav, chart = nav?.chart;
  return {
    sym:document.getElementById('symText')?.textContent, title:document.title, body:document.body.className,
    unit:unit ? { text:unit.textContent, title:unit.title } : null, where:document.getElementById('symText')?.title,
    tfs:[...document.querySelectorAll('#timeframeGroup button')].map(b => b.textContent + (b.disabled ? '(off)' : '')),
    right:shown('.side.right'), bottom:shown('.main-col > .bottom'), events:shown('#evBtn'), rail:document.querySelector('.chart-wrap').classList.contains('ev-rail'),
    wrap:r('.chart-wrap'), chart:r('#chart'),
    alert:alert ? { na:alert.classList.contains('mk-na'), disabled:alert.getAttribute('aria-disabled'), title:alert.title, shown:shown('#alertBtn') } : null,
    flowTip:{ hidden:document.getElementById('flowTip').hidden, text:document.getElementById('flowTip').innerText.replace(/\s+/g, ' ').trim() },
    vol:document.getElementById('volVal')?.textContent,
    axis:chart ? chart.priceScale('left').width() : null,
    range:range ? { text:range.textContent, cut:range.scrollWidth - range.clientWidth, room:range.clientWidth, title:range.title } : null,
    notes:[...document.querySelectorAll('.tf-note')].map(n => n.textContent.trim()),
  };
});

/* ---------------------------------------------------------------- A: a coin's page ---------------------------------------------------------------- */
if (on('A')) { const s = await serve(DATA, 'BBRI'); s.shelf.on = true;
  for (const [nm, width] of WIDTHS) {
    const { p, errs, close } = await open(s, 'CRYPTO:PEPE', { width });
    const box = await p.locator('#chart').boundingBox(); await p.mouse.move(box.x + box.width * .6, box.y + box.height * .4); await p.waitForTimeout(300);
    const f = await facts(p);
    check(`A1 a coin's page (${nm}): its pair (UD714), never its code, in the pill and the title; no currency beside a name that says it; the exchange, the pair and the clock in the name's tooltip`,
      f.sym === 'PEPEUSDT' && f.title === 'PEPEUSDT · Market Lab' && f.unit === null && f.where === 'Binance PEPEUSDT · times in UTC' && !/CRYPTO:/.test(await p.locator('.tvbar').innerText()), f);
    check(`A2 a coin's page (${nm}): no Flow Timeline, no right side, no Events button, no events rail; the chart ends where its frame ends`,
      /\bno-broker\b/.test(f.body) && !f.right && !f.bottom && !f.events && !f.rail && Math.abs(f.wrap.b - f.chart.b) <= 1 && Math.abs(f.wrap.b - 900) <= 1, f);
    check(`A3 a coin's page (${nm}): its own timeframes, 30M among them, every one enabled`, f.tfs.join(' ') === '5M 15M 30M 1H 4H D W M', f.tfs);
    check(`A4 a coin's page (${nm}): the Alert button works as on a share (EXEC-COIN-ALERTS)`, f.alert?.shown && !f.alert.na && f.alert.disabled !== 'true' && f.alert.title === 'Create alert (Alt + A)', f.alert);
    await p.click('#alertBtn', { force:true }).catch(() => {}); await p.waitForTimeout(400);
    const al = await p.evaluate(() => { const d = document.querySelector('.idlg-back:not([hidden]) .al-dlg'); return d ? d.innerText.replace(/\s+/g, ' ') : null }); check(`A5 a coin's page (${nm}): it opens the alert window, under the coin's name and never its code`, !!al && /Create alert on .*PEPE/.test(al) && !/CRYPTO:/.test(al), al);
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    /* the widest price of the axis, measured in the chart's font: it starts right of the drawing toolbar (41 px) */
    const room = await p.evaluate(() => { const chart = document.querySelector('#chart').__smoothNav.chart, o = chart.options().layout, c = document.createElement('canvas').getContext('2d');
      c.font = `${o.fontSize}px ${o.fontFamily}`; const labels = [...document.querySelectorAll('#chart canvas')].length;
      const tb = document.querySelector('.draw-toolbar, #drawTools, .dr-bar')?.getBoundingClientRect();
      return { axis:chart.priceScale('left').width(), toolbar:tb ? tb.right - document.querySelector('#chart').getBoundingClientRect().left : null, labels } });
    const ink = await axisInk(p);
    check(`A6 a coin's page (${nm}): the prices of the axis are whole: their first digit starts right of the drawing toolbar`, ink.ok, { ...ink, ...room });
    if (nm === 'd1440') {                                    // the measure itself: an axis of the room a share's price takes (112 px) is caught
      await p.evaluate(() => document.querySelector('#chart').__smoothNav.chart.priceScale('left').applyOptions({ minimumWidth:112 })); await p.waitForTimeout(300);
      const narrow = await axisInk(p);
      check('A6 self-test: on the 112 px axis of before, the same measure finds the prices running under the toolbar', narrow.axis < ink.axis && !narrow.ok, narrow);
      await p.evaluate(w => document.querySelector('#chart').__smoothNav.chart.priceScale('left').applyOptions({ minimumWidth:w }), ink.axis); await p.waitForTimeout(200);
    }
    check(`A7 a coin's page (${nm}): the legend's line is the date and the candle's change, the volume says what it counts`,
      !f.flowTip.hidden && /^\d{2} \w{3} \d{4} [+−]/.test(f.flowTip.text) && !/Net|Cumulative|broker/i.test(f.flowTip.text) && / PEPE$/.test(f.vol), { tip:f.flowTip, vol:f.vol });
    check(`A8 a coin's page (${nm}): no page error`, errs.length === 0, errs);
    if (nm === 'd1440') await p.screenshot({ path:join(OUT, 'assets_coin_1440.png') });
    await close();
  }
  /* Statistics: the benchmark from data, seven days of a week, the head's range whole */
  for (const [nm, width] of WIDTHS) {
    const { p, close } = await open(s, 'CRYPTO:PEPE', { width });
    if (await p.evaluate(() => document.getElementById('workspace').classList.contains('left-collapsed'))) { await p.click('#statsExpand'); await p.waitForTimeout(1500) }
    await p.waitForFunction(() => /BTC/.test(document.getElementById('relStats')?.textContent || ''), null, { timeout:15000 }).catch(() => {});
    const st = await p.evaluate(() => { const rel = document.querySelector('#statsPanel .st[data-sec="rel"]'), range = document.getElementById('statsRange');
      return { head:rel.querySelector('.st-head small').textContent, hidden:rel.hidden, rows:[...rel.querySelectorAll('#relStats .st-row')].map(r => r.innerText.replace(/\s+/g, ' ').trim()),
        legend:rel.querySelector('.st-legend')?.innerText.replace(/\s+/g, ' ').trim(), vol:document.querySelector('#statsPanel .st[data-sec="vol"] .st-head small').textContent,
        range:(() => { const ink = document.createRange(); ink.selectNodeContents(range);       // the text's own width in parts of a pixel: 0.1 px over its line is an ellipsis
          return { text:range.textContent, cut:Math.round((ink.getBoundingClientRect().width - range.getBoundingClientRect().width) * 100) / 100, room:range.clientWidth, title:range.title } })() } });
    check(`A9 Statistics of a coin (${nm}): Relative performance against the benchmark its market names (BTCUSDT), no word of IHSG`,
      !st.hidden && st.head === 'Benchmark · BTCUSDT' && st.legend === 'PEPEUSDT BTCUSDT' && /^PEPEUSDT /.test(st.rows[0]) && /^BTCUSDT /.test(st.rows[1]) && /^Difference /.test(st.rows[2])
      && !/IHSG|CRYPTO:/.test(await p.locator('#statsPanel').innerText()), st);
    check(`A10 Statistics (${nm}): the head's range is whole (ERRORS M979): the text no wider than its line by any part of a pixel, the exact dates in its tooltip`, st.range.cut <= .05 && st.range.text.length > 5 && /^Visible range: \d{4}-/.test(st.range.title), st.range);
    /* every range the chart can show: the line is fitted again as the view moves (a drag to the left, a zoom out) */
    const moved = [];
    for (const [dx, wheel] of [[260, 0], [520, 0], [0, 600], [0, 1500], [-300, -900]]) {
      const box = await p.locator('#chart').boundingBox(), x = box.x + box.width * .5, y = box.y + box.height * .45;
      await p.mouse.move(x, y); if (dx) { await p.mouse.down(); await p.mouse.move(x + dx, y, { steps:6 }); await p.mouse.up() } if (wheel) await p.mouse.wheel(0, wheel);
      await p.waitForTimeout(700);
      moved.push(await p.evaluate(() => { const e = document.getElementById('statsRange'), ink = document.createRange(); ink.selectNodeContents(e);
        return { text:e.textContent, over:Math.round((ink.getBoundingClientRect().width - e.getBoundingClientRect().width) * 100) / 100 } })) }
    check(`A10b Statistics (${nm}): whole after every drag and zoom of the chart (five views)`, moved.every(m => m.over <= .05 && m.text.length > 5) && new Set(moved.map(m => m.text)).size > 1, moved);
    await p.click('#seasToggle [data-mode="weekday"]'); await p.waitForTimeout(300);
    const days = await p.evaluate(() => [...document.querySelectorAll('#seasChart .sz-row .k, #seasRows .sz-row .k, .st[data-sec="seas"] .sz-row .k')].map(k => k.textContent));
    check(`A11 Statistics of a coin (${nm}): a week has the market's seven days`, days.join(' ') === 'MON TUE WED THU FRI SAT SUN', days);
    if (nm === 'd1440') { await p.evaluate(() => document.querySelector('#statsPanel .st[data-sec="rel"]').scrollIntoView({ block:'center' })); await p.waitForTimeout(300); await p.screenshot({ path:join(OUT, 'assets_stats_1440.png') }) }
    await close();
  }
  /* the benchmark itself, and a class without a benchmark (another class: Metals) */
  for (const [code, name, own] of [['CRYPTO:BTC', 'BTCUSDT', 'BTC'], ['METAL:XAU', 'XAUUSD', 'XAU']]) {
    const { p, errs, close } = await open(s, code);
    if (await p.evaluate(() => document.getElementById('workspace').classList.contains('left-collapsed'))) { await p.click('#statsExpand'); await p.waitForTimeout(1500) }
    const st = await p.evaluate(() => ({ rel:document.querySelector('#statsPanel .st[data-sec="rel"]').hidden, dist:document.querySelector('#statsPanel .st[data-sec="dist"]').hidden,
      sym:document.getElementById('symText').textContent, unit:document.querySelector('#symbolPill .fi-unit')?.textContent, vol:document.getElementById('volVal').textContent, body:document.body.className }));
    check(`A12 ${code}: nothing to compare with, so no Relative performance; the rest of its page as any asset's`, st.rel && !st.dist && st.sym === name && st.unit === undefined && st.vol.endsWith(' ' + own) && /no-broker/.test(st.body) && !errs.length, { st, errs });
    await close();
  }
  /* an intraday chart: the market's clock in its note */
  { const { p, errs, close } = await open(s, 'CRYPTO:PEPE', { tf:'30m' });
    const f = await facts(p);
    check('A13 a coin on 30M: the button is pressed, the note names the clock of its candles (UTC), no "WIB" on the page',
      f.notes.some(n => /^30M history from .* UTC$/.test(n)) && !/WIB/.test(await p.locator('.main-col').innerText()) && await p.evaluate(() => document.querySelector('#timeframeGroup .active')?.textContent === '30M') && !errs.length, { notes:f.notes, errs });
    await close(); }
  s.close(); }

/** the ink of the price axis's labels: the leftmost dark pixel of the axis strip right of the toolbar, and whether any label ink lies in
    the toolbar's own columns beside its buttons (a label cut by it) */
async function axisInk(p) {
  await p.mouse.move(700, 20); await p.waitForTimeout(250);          // no crosshair: its price box spans the axis by design
  const g = await p.evaluate(() => { const c = document.querySelector('#chart').getBoundingClientRect(), chart = document.querySelector('#chart').__smoothNav.chart;
    return { left:c.left, top:c.top, height:c.height, axis:chart.priceScale('left').width() } });
  const png = await p.screenshot({ clip:{ x:g.left, y:g.top + 20, width:g.axis, height:g.height - 80 } });
  const dark = await p.evaluate(async b64 => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const x = cv.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, cv.width, cv.height).data, cols = new Array(cv.width).fill(0);
    for (let j = 0; j < cv.height; j++) for (let i = 0; i < cv.width; i++) { const k = (j * cv.width + i) * 4; const hi = Math.max(d[k], d[k + 1], d[k + 2]), lo = Math.min(d[k], d[k + 1], d[k + 2]);
      if (hi + lo < 330 && hi - lo < 28 && d[k + 3] > 200) cols[i]++ }        // the grey ink of a label; the last price's coloured tag is not one
    return { cols, height:cv.height } }, png.toString('base64'));
  /* a label's column holds the ink of a few digits; a column inked over a third of the strip is a line of the page (the toolbar's
     edge, the axis's border), not a label. The labels are the run of such columns that ends at the axis's right edge; the toolbar
     lies over the columns 0..TOOLBAR */
  const TOOLBAR = 41, ink = dark.cols.map(n => n > 0 && n < dark.height / 3);
  let last = ink.length - 1; while (last >= 0 && !ink[last]) last--;                   // the labels' right edge (the axis's own padding is right of it)
  let first = last; for (let i = last; i >= 0; i--) { if (ink[i]) first = i; else if (first - i > 6) break }       // digits stand closer than 6 px; the toolbar's icons do not
  return { ok:last > TOOLBAR && first > TOOLBAR + 2, first, last, axis:g.axis };
}

/* ---------------------------------------------------------------- F: the decimals of the source ---------------------------------------------------------------- */
if (on('F')) { const s = await serve(DATA, 'BBRI'); s.shelf.on = true;
  /* UD714 (the user 2026-12-26, UNIUSDT: 4.38 here, 4.379 on TradingView; ERRORS M1165): the price is written with the decimals its source
     gives, whatever its size, also on another instrument's chart */
  const written = p => p.evaluate(() => { const chart = document.querySelector('#chart').__smoothNav.chart; return chart.panes()[0].getSeries().map(x => [x.seriesType(), x.priceFormatter().format(12.4)]) });
  for (const [code, name, want] of [['CRYPTO:LINK', 'LINKUSDT', '12.400'], ['CRYPTO:BTC', 'BTCUSDT', '12.40'], ['CRYPTO:DOGE', 'DOGEUSDT', '12.40000'], ['CRYPTO:PEPE', 'PEPEUSDT', '12.40000000'], ['BBRI', 'BBRI', '12']]) {
    const { p, close } = await open(s, code); const w = await written(p), candle = w.find(x => x[0] === 'Candlestick')?.[1], legend = await p.evaluate(() => document.getElementById('flowTip').innerText.replace(/\s+/g, ' '));
    check(`F1 ${name}: its price has the decimals of its source (${want}), the candle's change too`, candle === want && (code === 'BBRI' || (/[+−][\d,]*\.?(\d*) \(/.exec(legend)?.[1] ?? '').length === (want.split('.')[1] || '').length), { candle, legend });
    await close(); }
  { const { p, close } = await open(s, 'CRYPTO:PEPE'); await p.evaluate(() => localStorage.setItem('ml.assets.v1', JSON.stringify([{ ticker:'CRYPTO:LINK', opts:{} }]))); await p.reload(); await p.waitForFunction(() => /LINKUSDT/.test(document.querySelector('.as-row')?.textContent || ''), null, { timeout:20000 }).catch(() => {}); await p.waitForTimeout(1500);
    const w = await written(p); check('F2 a coin beside another on one chart: each price in its own decimals', w.some(x => x[1] === '12.400') && w.some(x => x[1] === '12.40000000'), w); await close(); }
  s.close();
}

/* ---------------------------------------------------------------- B: the search ---------------------------------------------------------------- */
if (on('B')) { const s = await serve(DATA, 'BBRI'); s.shelf.on = true;
  for (const [nm, width] of WIDTHS) {
    const { p, close } = await open(s, 'CRYPTO:PEPE', { width });
    await p.click('#symbolPill'); await p.waitForSelector('.gp-dialog');
    const read = () => p.evaluate(() => { const d = document.querySelector('.gp-dialog'), res = d.querySelector('.gp-results'), rows = [...res.querySelectorAll('.gp-row')], tg = d.querySelector('.gp-toggle');
      const mid = e => { const b = e.getBoundingClientRect(); return (b.top + b.bottom) / 2 }, pills = [...d.querySelectorAll('.gp-mk')];
      const rb = res.getBoundingClientRect(), pad = parseFloat(getComputedStyle(res).paddingTop), rowH = rows[0]?.getBoundingClientRect().height || 0;
      return { pills:pills.map(b => b.textContent), on:pills.filter(b => b.classList.contains('on')).map(b => b.textContent), selected:pills.filter(b => b.getAttribute('aria-selected') === 'true').map(b => b.textContent),
        heights:pills.map(b => b.getBoundingClientRect().height), mids:pills.map(b => Math.round(mid(b) * 10) / 10), toggle:tg.hidden ? null : { h:tg.getBoundingClientRect().height, mid:Math.round(mid(tg) * 10) / 10 },
        whole:rowH ? (rb.height - pad) / rowH : 0, rows:rows.slice(0, 3).map(r => r.innerText.replace(/\s+/g, ' ').trim()), n:rows.length,
        cut:[...d.querySelectorAll('.gp-mk, .gp-ticker, .gp-company, .gp-market, .gp-sector')].filter(e => e.scrollWidth > e.clientWidth + 1).length,
        placeholder:d.querySelector('input').placeholder, foot:d.querySelector('.gp-foot span:last-child').textContent, focus:document.activeElement === d.querySelector('input'),
        dialog:d.getBoundingClientRect().right <= innerWidth && d.getBoundingClientRect().left >= 0 } });
    let v = await read();
    check(`B1 the search from a coin (${nm}): the markets the list holds as pills, the coin's own chosen; the grouping has no place there`,
      v.pills.join('|') === 'All|IDX|Crypto|Metals' && v.on.join() === 'Crypto' && v.selected.join() === 'Crypto' && v.toggle === null && v.focus, v);
    check(`B2 the search (${nm}): eight whole rows at rest, a row names the asset by its pair with its exchange and market, nothing cut`,
      Math.abs(v.whole - 8) < .02 && v.rows[0] === 'BT BTCUSDT Bitcoin Binance Crypto' && v.cut === 0 && v.dialog && v.placeholder === 'Search ticker or name', v);
    if (nm === 'd1440') await p.screenshot({ path:join(OUT, 'assets_search_1440.png') });
    await p.click('.gp-mk[data-m="All"]'); await p.waitForTimeout(150); v = await read();
    check(`B3 the search on All (${nm}): the grouping is back on the pills' own line (28 px, one middle), the typing keeps the focus`,
      v.on.join() === 'All' && v.toggle && v.heights.every(h => Math.abs(h - 28) < .6) && Math.abs(v.toggle.h - 28) < .6 && v.mids.every(m => Math.abs(m - v.toggle.mid) <= 1) && v.focus && Math.abs(v.whole - 8) < .02, v);
    await p.keyboard.type('link'); await p.waitForTimeout(150);
    const typed = await p.evaluate(() => [...document.querySelectorAll('.gp-row .gp-ticker')].map(e => e.firstChild.textContent));
    check(`B4 the search (${nm}): typing an asset's symbol finds it (never its class's word)`, typed.join() === 'LINKUSDT', typed);
    await p.keyboard.press('Escape'); await close();
  }
  /* from a stock: All; a coin chosen builds its page in place; back to the stock, the page is the stock's again */
  { const { p, errs, close } = await open(s, 'BBRI');
    const before = await facts(p);
    await p.click('#symbolPill'); await p.waitForSelector('.gp-dialog');
    const on = await p.evaluate(() => [...document.querySelectorAll('.gp-mk.on')].map(b => b.textContent).join());
    check('B5 the search from a stock: it opens on All', on === 'All', on);
    await p.evaluate(() => { window.__same = 1 });                 // a reload would start a new window
    await p.click('.gp-mk[data-m="Crypto"]'); await p.click('.gp-row >> text=PEPE');
    await p.waitForFunction(() => document.getElementById('symText').textContent === 'PEPEUSDT' && !document.querySelector('.ml-boot'), null, { timeout:20000 }); await p.waitForTimeout(1200);
    const coin = await facts(p), kept = await p.evaluate(() => window.__same === 1);
    check('C1 a coin chosen on a stock\'s page: built in place (no reload), and the page is the coin\'s: no broker parts, 30M, the muted Alert button',
      kept && /no-broker/.test(coin.body) && !coin.right && !coin.bottom && coin.tfs.includes('30M') && coin.alert?.na && coin.sym === 'PEPEUSDT', { kept, coin });
    await p.click('#symbolPill'); await p.waitForSelector('.gp-dialog'); await p.click('.gp-mk[data-m="IDX"]'); await p.click('.gp-row >> text=BBRI');
    await p.waitForFunction(() => document.getElementById('symText').textContent === 'BBRI' && !document.querySelector('.ml-boot'), null, { timeout:20000 }); await p.waitForTimeout(1500);
    const after = await facts(p);
    check('C2 the stock again: its page is what it was before the coin (broker parts, its own timeframes, a live Alert button, no currency tag, the volume without a unit)',
      !/no-broker/.test(after.body) && after.right === before.right && after.bottom && after.events && after.tfs.join() === before.tfs.join() && !after.tfs.includes('30M')
      && after.alert && !after.alert.na && after.alert.disabled === null && after.unit === null && !/ [A-Z]+$/.test(after.vol) && after.axis === before.axis, { before, after });
    check('C3 the two switches: no page error', errs.length === 0, errs);
    /* a stock's daily chart after a weekly one, built in place: a new Historical Volatility takes the exchange's 252 days a year
       (it kept the weekly chart's 52 before: ERRORS M1153; the same reset gives a stock built after a coin its own number back) */
    const tfTo = async tf => { await p.click(`#timeframeGroup [data-timeframe="${tf}"]`);
      await p.waitForFunction(t => document.querySelector('#timeframeGroup .active')?.dataset.timeframe === t && !document.querySelector('.ml-boot'), tf, { timeout:20000 }); await p.waitForTimeout(1200) };
    await tfTo('W'); await tfTo('D');
    await p.click('#indBtn'); await p.waitForSelector('#indMenu .im-row'); await p.fill('#indMenu input[type="text"], #indMenu input[type="search"]', 'Historical Volatility'); await p.waitForTimeout(400);
    await p.locator('#indMenu .im-row', { hasText:'Historical Volatility' }).first().locator('.im-add').click(); await p.waitForTimeout(800); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    const hv = await p.evaluate(() => [...document.querySelectorAll('.ind-row')].map(r => r.innerText.replace(/\s+/g, ' ')).filter(t => /^HV /.test(t)));
    check('C4 a stock on D after W in place: a new Historical Volatility annualizes with 252', hv.length === 1 && /^HV \(20, close, log, 252\)/.test(hv[0]), hv);
    await close(); }
  s.close(); }

/* the search on a phone and in a short window, with the longest market name (Fixed income): nothing over anything, lines from one edge */
{ process.env.LOOK_BONDS = '1'; const s = await serve(DATA, 'BBRI'); s.shelf.on = true; delete process.env.LOOK_BONDS;
  for (const [nm, width, height] of [['p360', 360, 740], ['p390', 390, 800], ['w520', 520, 800], ['short', 1280, 560]]) {
    const ctx = await browser.newContext({ viewport:{ width, height }, ...(width < 500 ? { isMobile:true, hasTouch:true } : {}) }), p = await ctx.newPage();
    await p.addInitScript(() => { localStorage.setItem('ml.symbol', 'BBRI') });
    await p.goto(s.origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(1200);
    await p.evaluate(() => document.getElementById('symbolPill').click()); await p.waitForSelector('.gp-dialog'); await p.waitForTimeout(300);
    const v = await p.evaluate(() => { const d = document.querySelector('.gp-dialog'), t = d.querySelector('.gp-toggle'), res = d.querySelector('.gp-results'), rows = [...res.querySelectorAll('.gp-row')];
      const b = e => e.getBoundingClientRect(), pills = [...d.querySelectorAll('.gp-mk')], D = b(d), T = b(t);
      const hits = (x, y) => x.left < y.right - .5 && x.right > y.left + .5 && x.top < y.bottom - .5 && x.bottom > y.top + .5;
      const lines = [...new Set(pills.map(e => Math.round(b(e).top)))].map(top => Math.round(Math.min(...pills.filter(e => Math.round(b(e).top) === top).map(e => b(e).left))));
      const pad = parseFloat(getComputedStyle(res).paddingTop), rowH = rows[0].getBoundingClientRect().height;
      return { names:pills.map(e => e.textContent), over:pills.filter(e => hits(b(e), T)).length + pills.filter((e, i) => pills.some((f, j) => j > i && hits(b(e), b(f)))).length,
        outside:[...pills, t].filter(e => b(e).left < D.left - .5 || b(e).right > D.right + .5).length, edges:[...lines, Math.round(T.top) > Math.round(b(pills[0]).top) + 4 ? Math.round(T.left) : lines[0]],
        whole:(b(res).height - pad) / rowH, foot:Math.round(D.bottom), win:innerHeight } });
    check(`B6 the search (${nm}, ${width} x ${height}): the markets and the grouping lie over nothing, stay inside the dialog, every line starts at one edge; whole rows, and the dialog ends inside the window`,
      v.names.includes('Fixed income') && v.over === 0 && v.outside === 0 && new Set(v.edges).size === 1 && Math.abs(v.whole - Math.round(v.whole)) < .02 && v.whole >= 3 && v.whole <= 8 && v.foot <= v.win, v);
    if (nm === 'p360') await p.screenshot({ path:join(OUT, 'assets_search_360.png') });
    await ctx.close();
  }
  s.close(); }

/* ---------------------------------------------------------------- D: who does not hold the shelf ---------------------------------------------------------------- */
if (on('D')) { const s = await serve(DATA, 'BBRI');                      // the shelf closed: the session holds no '*', terminal-api refuses (as the live site)
  const { p, errs, close } = await open(s, 'CRYPTO:PEPE');
  const f = await facts(p), note = await p.evaluate(() => [...document.querySelectorAll('.st-tip')].map(n => n.textContent).join(' | '));
  await p.click('#symbolPill'); await p.waitForSelector('.gp-dialog');
  const head = await p.evaluate(() => ({ pills:document.querySelectorAll('.gp-mk').length, label:document.querySelector('.gp-label')?.textContent, rows:[...document.querySelectorAll('.gp-row .gp-ticker')].map(e => e.firstChild.textContent) }));
  check('D1 without the asset shelf a remembered coin opens the stock, a line says why, nothing of the shelf is asked beyond that one refused request, and the search is the stocks\' as before',
    f.sym === 'BBRI' && !/no-broker/.test(f.body) && /PEPE is not a ticker in EDGE; showing BBRI\./.test(note) && s.shelf.asked.join() === 'bundle CRYPTO:PEPE' && head.pills === 0 && head.label === 'Available instruments'
    && !head.rows.some(r => /BTC|PEPE/.test(r)) && !errs.length, { f, note, asked:s.shelf.asked, head, errs });
  await close(); s.close(); }

/* ---------------------------------------------------------------- E: timings at the real size ---------------------------------------------------------------- */
if (on('E')) { process.env.LOOK_LIST = '960'; process.env.LOOK_ASSETS = '480';
  const s = await serve(DATA, 'BBRI'); s.shelf.on = true;
  delete process.env.LOOK_LIST; delete process.env.LOOK_ASSETS;
  const { p, close } = await open(s, 'CRYPTO:PEPE');
  /* a view change: from the click to the next painted frame (PAGE_PERFORMANCE.md section 1: at most 100 ms) */
  const timed = async act => { await p.evaluate(() => { window.__t = null; const t0 = performance.now(); window.__arm = () => requestAnimationFrame(() => requestAnimationFrame(() => { window.__t = performance.now() - t0 })) });
    const t0 = Date.now(); await act(); await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))); return Date.now() - t0 };
  const best = async (n, act) => { const a = []; for (let k = 0; k < n; k++) a.push(await act()); return Math.min(...a) };
  const inPage = (sel, m) => p.evaluate(([sel, m]) => new Promise(done => { const t0 = performance.now(); document.querySelector(sel.replace('$', m)).click(); requestAnimationFrame(() => requestAnimationFrame(() => done(performance.now() - t0))) }), [sel, m]);
  await p.click('#symbolPill'); await p.waitForSelector('.gp-dialog');
  const held = await p.evaluate(() => { document.querySelector('.gp-mk[data-m="All"]').click(); return document.querySelectorAll('.gp-row').length });
  /* the page holds a part of the list and takes the rest as the list is scrolled: to its end, every row is there */
  const rows = await p.evaluate(async () => { const res = document.querySelector('.gp-results'); let n = -1;
    for (let k = 0; k < 400 && n !== res.querySelectorAll('.gp-row').length; k++) { n = res.querySelectorAll('.gp-row').length; res.scrollTop = res.scrollHeight; await new Promise(f => setTimeout(f, 150)) }
    res.scrollTop = 0; return n });
  const pill = await best(5, async () => { await inPage('.gp-mk[data-m="$"]', 'Crypto'); return inPage('.gp-mk[data-m="$"]', 'All') });
  const type = await best(5, async () => p.evaluate(() => new Promise(done => { const i = document.querySelector('.gp-dialog input'); const t0 = performance.now();
    i.value = i.value ? '' : 'b'; i.dispatchEvent(new Event('input', { bubbles:true })); requestAnimationFrame(() => requestAnimationFrame(() => done(performance.now() - t0))) })));
  check(`E1 the search at the real size (${rows} rows on All: 962 stocks and 493 assets; the page holds ${held} until the list is scrolled): a market chosen and a letter typed each draw within 100 ms`,
    rows === 1455 && held <= 120 && pill <= 100 && type <= 100, { rows, held, pill:Math.round(pill), type:Math.round(type) });
  console.log(`     measured: market chosen ${Math.round(pill)} ms, letter typed ${Math.round(type)} ms (best of 5, a list of ${rows} rows)`);
  /* the keys run through the whole list: End of the list by ArrowUp from its first row, then down again */
  await p.evaluate(() => { const i = document.querySelector('.gp-dialog input'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles:true })) });
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(250);
  const last = await p.evaluate(() => { const a = document.querySelector('.gp-row.is-active'), res = document.querySelector('.gp-results').getBoundingClientRect(), b = a?.getBoundingClientRect();
    return { i:a ? +a.dataset.i : -1, inView:!!b && b.top >= res.top - 1 && b.bottom <= res.bottom + 1, marked:document.querySelectorAll('.gp-row.is-active').length } });
  await p.keyboard.press('ArrowDown'); await p.waitForTimeout(150);
  const first = await p.evaluate(() => ({ i:+document.querySelector('.gp-row.is-active').dataset.i, marked:document.querySelectorAll('.gp-row.is-active').length }));
  check('E3 the keys run through the whole list: ArrowUp from the first row is the last one, in view; ArrowDown is the first again; one row marked', last.i === rows - 1 && last.inView && last.marked === 1 && first.i === 0 && first.marked === 1, { last, first });
  await p.keyboard.press('Escape'); await close();
  /* a coin opened: from the address to the chart drawn (the stand-in is local: this is the page's own work, not the network's) */
  const opened = [];
  for (let k = 0; k < 3; k++) { const o = await open(s, 'CRYPTO:PEPE', { wait:false }); const t0 = Date.now();
    await o.p.waitForFunction(() => !document.querySelector('.ml-boot') && !!document.querySelector('#chart canvas'), null, { timeout:30000 }); opened.push(Date.now() - t0); await o.close() }
  const stock = [];
  for (let k = 0; k < 3; k++) { const o = await open(s, 'BBRI', { wait:false }); const t0 = Date.now();
    await o.p.waitForFunction(() => !document.querySelector('.ml-boot') && !!document.querySelector('#chart canvas'), null, { timeout:30000 }); stock.push(Date.now() - t0); await o.close() }
  check(`E2 a coin opens no slower than a stock on the same stand-in (the page's own work; best of 3), and within the budget of a first opening (2.5 s)`, Math.min(...opened) <= Math.min(...stock) + 150 && Math.min(...opened) <= 2500, { coin:opened, stock });
  console.log(`     measured: a coin's page ${Math.min(...opened)} ms, a stock's ${Math.min(...stock)} ms (best of 3, lists of the real size)`);
  s.close(); }

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} lines pass${failed.length ? `; FAILED: ${failed.map(f => f.name.split(':')[0]).join(', ')}` : ''}`);
process.exit(failed.length ? 1 : 0);
