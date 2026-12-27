/* EXEC-CRYPTO-PAGES T2, the mock-up as one HTML file (the user 2026-12-25: "Coba kasih mockup yang rapih dalam 1 HTML").
   Every scene is the Terminal's own built page, served by the look checks' stand-in with a coin's candles and frozen
   (its canvases become pictures, its stylesheet is carried along), with what is proposed written onto it. Nothing is
   redrawn by hand (ERRORS M1067 on main: a mock-up redrawn by hand was not the page's own).
   Run (README.md): MOCK_DATA=<folder> MOCK_OUT=<folder> node verification/asset_door/t2_mockup/build_scenes.mjs, then assemble.mjs */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = process.env.REPO_ROOT || fileURLToPath(new URL('../../../', import.meta.url));
const DATA = process.env.MOCK_DATA, OUT = process.env.MOCK_OUT;
if (!DATA || !OUT) throw new Error('set MOCK_DATA (candle files and logos) and MOCK_OUT (where the file goes)');
mkdirSync(OUT, { recursive:true });
{ let t = readFileSync(join(ROOT, 'verification/terminal_api/terminal_look/serve.mjs'), 'utf8');
  const put = (a, b) => { if (!t.includes(a)) throw new Error('serve.mjs changed: ' + a); t = t.replace(a, b) };
  put("fileURLToPath(new URL('../../../apps/edge-bff/static/terminal-app/', import.meta.url))", JSON.stringify(join(ROOT, 'apps/edge-bff/static/terminal-app/')));
  put('utc_offset_seconds:25200', 'utc_offset_seconds:0');
  put("const NAMES = { BBRI:'Bank Rakyat Indonesia', BBCA:'Bank Central Asia' };", "const NAMES = { BTC:'Bitcoin', PEPE:'Pepe' };");
  writeFileSync(join(OUT, 'serve_mock.mjs'), t) }
const { serve } = await import(pathToFileURL(join(OUT, 'serve_mock.mjs')).href);
const playwright = createRequire(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js'))('playwright');
const b64 = f => readFileSync(f).toString('base64');
const logo = n => existsSync(`${DATA}/logos/${n}.svg`) ? 'data:image/svg+xml;base64,' + b64(`${DATA}/logos/${n}.svg`) : null;
const COINS = ['BTC', 'ETH', 'XRP', 'BNB', 'SOL', 'DOGE', 'TRX', 'ADA', 'LINK', 'AVAX', 'SHIB', 'TON', 'DOT', 'BCH', 'LTC', 'UNI', 'NEAR', 'PEPE'];
const LOGOS = Object.fromEntries(COINS.map(c => [c, logo(c)]));
const INTER = `@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${b64(join(ROOT, 'apps/edge-bff/static/fonts/inter-latin-wght-normal.woff2'))}) format('woff2')}`;

/* ---- the flags as app/flags.ts draws them ---- */
const flag = body => `<svg viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
const FLAGS = { Indonesia: flag('<rect width="30" height="10" fill="#ce1126"/><rect y="10" width="30" height="10" fill="#fff"/>'),
  'United States': flag(Array.from({ length:13 }, (_, i) => `<rect y="${(i * 20 / 13).toFixed(3)}" width="30" height="${(20 / 13 + .02).toFixed(3)}" fill="${i % 2 ? '#fff' : '#b22234'}"/>`).join('')
    + '<rect width="13" height="10.77" fill="#3c3b6e"/>' + Array.from({ length:4 }, (_, r) => Array.from({ length:5 }, (_, c) => `<circle cx="${1.5 + c * 2.5}" cy="${1.6 + r * 2.5}" r=".55" fill="#fff"/>`).join('')).join('')) };

/* ---- the instruments of the search (names and sectors read from the database, read-only; coins by rank) ---- */
const S_ = (code, name, sector, lg) => ({ m:'IDX', code, name, place:sector, market:'IDX · Equity', logo:lg ? logo('idx_' + lg) : null });
const C_ = (code, name) => ({ m:'Crypto', code, name, place:'Binance', market:'Crypto', logo:LOGOS[code] });
const B_ = (code, name, country) => ({ m:'Fixed income', code, name, place:country, market:'Fixed income', flag:FLAGS[country] });
const LIST = [
  S_('ADRO', 'PT Alamtri Resources Indonesia Tbk', 'Energy'), S_('ANTM', 'PT ANTAM (Persero) Tbk', 'Basic Materials'), S_('ASII', 'PT Astra International Tbk', 'Industrials', 'astra-international'),
  S_('BBCA', 'PT Bank Central Asia Tbk', 'Financials', 'bank-central-asia'), S_('BBRI', 'PT Bank Rakyat Indonesia (Persero) Tbk Class B', 'Financials', 'bank-rakyat-indonesia'),
  S_('BMRI', 'PT Bank Mandiri (Persero) Tbk', 'Financials', 'bank-mandiri'), S_('BTPS', 'PT Bank BTPN Syariah Tbk', 'Financials'), S_('GOTO', 'PT GoTo Gojek Tokopedia Tbk', 'Technology'),
  S_('LINK', 'PT Link Net Tbk', 'Infrastructures'), S_('SOLA', 'PT Xolare Rcr Energy Tbk', 'Basic Materials'), S_('TLKM', 'PT Telkom Indonesia (Persero) Tbk Class B', 'Infrastructures'),
  S_('UNVR', 'PT Unilever Indonesia Tbk', 'Consumer Non-Cyclicals', 'unilever'),
  B_('ID05Y', 'Indonesia 5 Year Government Bonds', 'Indonesia'), B_('ID10Y', 'Indonesia 10 Year Government Bonds', 'Indonesia'),
  B_('US02Y', 'United States 2 Year Government Bonds', 'United States'), B_('US10Y', 'United States 10 Year Government Bonds', 'United States'),
  C_('BTC', 'Bitcoin'), C_('ETH', 'Ethereum'), C_('XRP', 'XRP'), C_('BNB', 'BNB'), C_('SOL', 'Solana'), C_('DOGE', 'Dogecoin'), C_('TRX', 'TRON'), C_('ADA', 'Cardano'), C_('LINK', 'Chainlink'),
  C_('AVAX', 'Avalanche'), C_('SHIB', 'Shiba Inu'), C_('TON', 'Toncoin'), C_('DOT', 'Polkadot'), C_('BCH', 'Bitcoin Cash'), C_('LTC', 'Litecoin'), C_('UNI', 'Uniswap'), C_('NEAR', 'NEAR Protocol'), C_('PEPE', 'Pepe'),
];

const browser = await playwright.chromium.launch();
const booted = async p => { await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500) };

/* ---- what a coin's page shows that a stock's does not (the proposal; T2 builds it in the page's own code) ---- */
const coinPage = (p, coin) => p.evaluate(({ coin, LOGOS }) => {
  document.body.classList.add('fi-mode'); document.getElementById('workspace').classList.remove('has-right');   // no Flow Timeline, no Broker activity, no Events: as a bond's page
  const pill = document.querySelector('#symbolPill'); pill.querySelector('.tk-pill')?.remove(); pill.querySelector('.fi-unit')?.remove();
  document.getElementById('symText').insertAdjacentHTML('beforebegin', `<img class="tk-logo tk-pill" src="${LOGOS[coin.code]}" alt="">`);
  document.getElementById('symText').insertAdjacentHTML('afterend', `<span class="fi-unit" title="${coin.name} · ${coin.venue} ${coin.pair} · times in UTC">${coin.quote}</span>`);
  const tfs = document.getElementById('timeframeGroup');
  if (!tfs.querySelector('[data-timeframe="30m"]')) { const at = tfs.querySelector('[data-timeframe="1h"]'); if (at) { const x = at.cloneNode(true); x.dataset.timeframe = '30m'; x.textContent = '30M'; x.classList.remove('active'); x.setAttribute('aria-pressed', 'false'); at.before(x) } }
  /* Alert: no alert reads a coin yet (the alert-worker reads the stock files): shown muted, not clickable */
  const al = document.getElementById('alertBtn'); if (al) { al.classList.add('mk-na'); al.setAttribute('aria-disabled', 'true'); al.title = 'Alerts are not available for crypto yet' }
  window.dispatchEvent(new Event('resize'));
  const nav = document.querySelector('#chart').__smoothNav;
  if (coin.axis && nav?.chart) try { nav.chart.priceScale('left').applyOptions({ minimumWidth:coin.axis }) } catch {}
}, { coin, LOGOS });
const legend = (p, coin) => p.evaluate(({ coin }) => {
  const fix = () => {
    const tip = document.getElementById('flowTip'); if (!tip) return;
    tip.hidden = false;
    if (tip.querySelector('.lg-i')) { tip.querySelectorAll('.lg-i').forEach(x => x.remove()); tip.innerHTML = tip.innerHTML.replace(/(&nbsp;\s*)+/g, ' &nbsp; ') }
    const v = document.getElementById('volVal'); if (v && v.textContent && !v.textContent.endsWith(coin.code)) v.textContent += ' ' + coin.code;
    for (const n of document.querySelectorAll('.chart-wrap *')) if (!n.children.length && / WIB\b/.test(n.textContent)) n.textContent = n.textContent.replace(/ WIB\b/g, ' UTC');
  };
  fix(); new MutationObserver(fix).observe(document.querySelector('.chart-wrap'), { childList:true, subtree:true, characterData:true });
}, { coin });
/* Statistics: the benchmark of a coin is BTCUSDT (the stand-in serves BTC's candles where the page asks for IHSG, so the
   figures are the page's own arithmetic on the coin against BTC) */
const stats = (p, coin) => p.evaluate(({ coin }) => {
  const panel = document.getElementById('statsPanel'), rel = panel.querySelector('.st[data-sec="rel"]');
  if (coin.code === 'BTC') { rel?.remove(); return }                 // BTC against itself says nothing
  const walk = n => { if (n.nodeType === 3) n.nodeValue = n.nodeValue.replace(/Benchmark · IHSG/g, 'Benchmark · BTCUSDT').replace(/\bIHSG\b/g, 'BTC'); else n.childNodes.forEach(walk) };
  walk(rel); rel.querySelectorAll('[data-tip]').forEach(x => { x.dataset.tip = x.dataset.tip.replace(/IHSG/g, 'BTC') });
}, { coin });

/* ---- freeze the page: canvases to pictures, the stylesheet out (carried once for every scene), no script of the page ---- */
async function freeze(p, { script = '', css = '' } = {}) {
  return p.evaluate(({ script, css }) => {
    for (const c of [...document.querySelectorAll('canvas')]) {
      const r = c.getBoundingClientRect(); if (!r.width || !r.height) { c.remove(); continue }
      const img = document.createElement('img'); try { img.src = c.toDataURL('image/png') } catch { c.remove(); continue }
      img.style.cssText = c.style.cssText; img.className = c.className; img.alt = '';
      if (!img.style.width) img.style.width = r.width + 'px'; if (!img.style.height) img.style.height = r.height + 'px';
      c.replaceWith(img);
    }
    let sheet = '';
    /* the page's own @font-face rules name files of the server: Inter is carried in the file instead (KS-37) */
    for (const s of document.styleSheets) { try { sheet += [...s.cssRules].filter(r => !(r instanceof CSSFontFaceRule)).map(r => r.cssText).join('\n') + '\n' } catch { /* another origin */ } }
    document.querySelectorAll('input').forEach(i => i.setAttribute('value', i.value));
    document.querySelectorAll('*').forEach(e => { if (e.scrollTop) e.dataset.scrollTop = String(e.scrollTop); if (e.scrollLeft) e.dataset.scrollLeft = String(e.scrollLeft) });
    document.querySelectorAll('script, link, style, noscript, base').forEach(x => x.remove());
    document.querySelectorAll('.ml-boot').forEach(x => x.remove());
    /* where each list stood; again once Inter has arrived, when the rows have their real heights */
    const restore = `(function () { var put = function () { document.querySelectorAll('[data-scroll-top]').forEach(function (e) { e.scrollTop = +e.dataset.scrollTop }); document.querySelectorAll('[data-scroll-left]').forEach(function (e) { e.scrollLeft = +e.dataset.scrollLeft }) }; put(); document.fonts.ready.then(put); window.addEventListener('load', put) })();`;
    const html = document.documentElement, attrs = [...html.attributes].map(a => `${a.name}="${a.value.replace(/"/g, '&quot;')}"`).join(' ');
    return { sheet, doc: `<!doctype html><html ${attrs}><head><meta charset="utf-8"><!--SHEET--><style>${css}</style></head>${document.body.outerHTML.replace(/<\/body>$/, '')}<script>${restore}${script}<\/script></body></html>` };
  }, { script, css });
}
async function page(ticker) {
  const { origin, close } = await serve(DATA, ticker);
  const ctx = await browser.newContext({ viewport:{ width:1440, height:900 }, deviceScaleFactor:2 }), p = await ctx.newPage();
  p.on('pageerror', e => console.log('pageerror', e.message.slice(0, 160)));
  await p.goto(origin + '/terminal-app/'); await booted(p);
  return { p, done: async () => { await ctx.close(); close() } };
}
const hover = async (p, fx = .62, fy = .4) => { const box = await p.locator('#chart').boundingBox(); await p.mouse.move(box.x + box.width * fx, box.y + box.height * fy); await p.waitForTimeout(500) };

const BTC = { code:'BTC', name:'Bitcoin', venue:'Binance', pair:'BTCUSDT', quote:'USDT' }, PEPE = { code:'PEPE', name:'Pepe', venue:'Binance', pair:'PEPEUSDT', quote:'USDT', axis:136 };
/* the proposal's own rules (T2 writes them into terminal.css with the Terminal's tokens; here beside the page's sheet) */
const PROPOSED_CSS = `
/* a toolbar button of something a coin does not have yet */
.tool-btn.mk-na{color:var(--text-3);cursor:not-allowed;opacity:.55}.tool-btn.mk-na:hover{background:none;color:var(--text-3)}
/* the market choice of the search, variant A: pills in the language of the dialog's own "Group by sector" */
.gp-markets{display:flex;align-items:center;gap:6px;min-width:0}
.gp-mk{height:28px;display:inline-flex;align-items:center;padding:0 11px;border:1px solid var(--border);border-radius:999px;background:var(--surface);color:var(--text-3);font:500 11px/1 var(--sans);white-space:nowrap;cursor:pointer}
.gp-mk:hover{background:var(--hover);color:var(--text)}
.gp-mk.on{border-color:#171717;background:#171717;color:#fff}
/* variant B: text tabs on the line under the search field */
.gp-dialog.v-tabs .gp-section-head{min-height:40px;padding:0 16px;border-bottom:1px solid var(--border);align-items:stretch}
.gp-dialog.v-tabs .gp-markets{gap:20px;align-items:stretch}
.gp-dialog.v-tabs .gp-mk{height:auto;padding:0;border:0;border-bottom:2px solid transparent;border-radius:0;background:none;font-size:12px;margin-bottom:-1px}
.gp-dialog.v-tabs .gp-mk:hover{background:none;color:var(--text)}
.gp-dialog.v-tabs .gp-mk.on{background:none;color:var(--text);font-weight:600;border-bottom-color:var(--text)}
.gp-dialog.v-tabs .gp-toggle{align-self:center}
.gp-dialog.v-tabs .gp-results{padding-top:8px}
.gp-toggle[hidden]{display:none}
/* an indicator the instrument cannot feed: shown, muted, not clickable (as a preset that is gone, .im-prow.gone) */
.im-row.na{cursor:not-allowed}.im-row.na:hover,.im-row.na:focus-visible{background:none;box-shadow:none}
.im-row.na .nm,.im-row.na .pa{opacity:.55}
.im-row.na .im-add:disabled{opacity:.45;cursor:not-allowed}.im-row.na .im-add:disabled:hover{border-color:var(--border);background:var(--surface)}
.im-row.na .im-star{opacity:.45;pointer-events:none}
.im-nav button.na{color:var(--text-3);cursor:not-allowed}.im-nav button.na:hover{background:none;color:var(--text-3)}
.im-nav button.na .cnt{background:var(--border-2)}
.im-title .im-only,.im-sec .im-only{margin-left:8px;font-weight:var(--fw-medium);letter-spacing:0;text-transform:none;color:var(--text-3)}
`;

const scenes = [];
let SHEET = '';
const keep = (id, r) => { SHEET = r.sheet; scenes.push({ id, doc:r.doc }) };

/* 1 · the search */
{ const { p, done } = await page('PEPE');
  await coinPage(p, PEPE); await p.waitForTimeout(900); await legend(p, PEPE);
  await p.click('#symbolPill'); await p.waitForTimeout(500);
  await p.evaluate(() => {
    const d = document.querySelector('.gp-dialog');
    d.querySelector('.gp-label').outerHTML = `<div class="gp-markets" role="tablist" aria-label="Market">${['All', 'IDX', 'Crypto', 'Fixed income'].map(t =>
      `<button type="button" class="gp-mk" role="tab" aria-selected="false" data-m="${t}">${t}</button>`).join('')}</div>`;
    d.querySelector('input').setAttribute('placeholder', 'Search ticker or name');
    d.querySelector('.gp-foot span:last-child').textContent = 'Search by ticker, name or sector';
    d.querySelector('.gp-results').innerHTML = '';
  });
  const script = `
  (function () {
    var LIST = ${JSON.stringify(LIST)}, CURRENT = 'Crypto:PEPE';
    var d = document.querySelector('.gp-dialog'), input = d.querySelector('input'), results = d.querySelector('.gp-results'), toggle = d.querySelector('.gp-toggle');
    var market = 'Crypto', grouped = false;
    var esc = function (t) { return String(t).replace(/[&<>]/g, function (c) { return { '&':'&amp;', '<':'&lt;', '>':'&gt;' }[c] }) };
    function rank(q) {
      var rows = LIST.filter(function (r) { return market === 'All' || r.m === market });
      if (!q) return rows;
      q = q.toLowerCase();
      return rows.map(function (r, i) { var c = r.code.toLowerCase(), n = r.name.toLowerCase(), s = r.place.toLowerCase();
        return { r:r, i:i, s: c === q ? 0 : c.indexOf(q) === 0 ? 1 : c.indexOf(q) > 0 ? 2 : n.indexOf(q) >= 0 ? 3 : s.indexOf(q) >= 0 ? 4 : 9 } })
        .filter(function (x) { return x.s < 9 }).sort(function (a, b) { return a.s - b.s || a.i - b.i }).map(function (x) { return x.r });
    }
    function row(r, active) {
      var av = r.logo ? '<img class="tk-logo" src="' + r.logo + '" alt="">' : r.flag ? '<span class="tk-flag" title="' + esc(r.place) + '">' + r.flag + '</span>' : '<span class="tk-mono">' + esc(r.code.slice(0, 2)) + '</span>';
      return '<button type="button" class="gp-row' + (active ? ' is-active' : '') + '" role="option" aria-selected="' + !!active + '"><span class="gp-avatar has-logo">' + av + '</span>'
        + '<span class="gp-meta"><span class="gp-ticker">' + esc(r.code) + (r.m + ':' + r.code === CURRENT ? '<span class="gp-cur">Current</span>' : '') + '</span><span class="gp-company">' + esc(r.name) + '</span></span>'
        + '<span class="gp-rightmeta">' + (grouped && r.m === 'IDX' ? '' : '<span class="gp-sector">' + esc(r.place) + '</span>') + '<span class="gp-market">' + esc(r.market) + '</span></span></button>';
    }
    function render() {
      d.querySelectorAll('.gp-mk').forEach(function (b) { var on = b.dataset.m === market; b.classList.toggle('on', on); b.setAttribute('aria-selected', on) });
      /* a coin has no category yet (step S1), a bond has no sector: the grouping is offered where a sector exists */
      toggle.hidden = !(market === 'All' || market === 'IDX');
      var on = grouped && !toggle.hidden; toggle.classList.toggle('active', on); toggle.setAttribute('aria-pressed', on);
      var found = rank(input.value.trim());
      if (!found.length) { results.innerHTML = '<p class="gp-empty">No instruments found</p>'; return }
      if (on) { var g = {}, order = []; found.forEach(function (r) { var k = r.m === 'IDX' ? r.place : r.market; if (!g[k]) { g[k] = []; order.push(k) } g[k].push(r) });
        var first = true; results.innerHTML = order.map(function (k) { return '<div class="gp-group">' + esc(k) + '</div>' + g[k].map(function (r) { var a = first; first = false; return row(r, a) }).join('') }).join('') }
      else results.innerHTML = found.map(function (r, i) { return row(r, i === 0) }).join('');
      results.scrollTop = 0;
      /* whole rows at rest (UI_TABLES_LAYOUT T2): the list is its top padding and eight rows high, not 392 px (7.5 rows) */
      var one = results.querySelector('.gp-row'); if (one) results.style.maxHeight = (parseFloat(getComputedStyle(results).paddingTop) + one.getBoundingClientRect().height * 8) + 'px';
    }
    d.addEventListener('click', function (e) { var m = e.target.closest('.gp-mk'); if (m) { market = m.dataset.m; render(); input.focus(); return }
      if (e.target.closest('.gp-toggle')) { grouped = !grouped; render() } });
    input.addEventListener('input', render);
    window.addEventListener('message', function (e) { var m = e.data || {};
      if (m.fit) return;
      if (m.variant) d.classList.toggle('v-tabs', m.variant === 'B');
      if (m.market) market = m.market;
      if (typeof m.query === 'string') input.value = m.query;
      render() });
    render();
  })();`;
  keep('search', await freeze(p, { script, css:PROPOSED_CSS })); await done(); }

/* 2 · a coin's page with Statistics (PEPE against BTC), and BTC's own */
for (const [id, ticker, coin] of [['coin_pepe', 'PEPE', PEPE], ['coin_btc', 'BTC', BTC]]) {
  const { p, done } = await page(ticker);
  await coinPage(p, coin); await p.waitForTimeout(600);
  await p.click('#statsExpand'); await p.waitForTimeout(1800);
  await p.evaluate(() => window.dispatchEvent(new Event('resize'))); await p.waitForTimeout(900);
  await hover(p); await legend(p, coin); await stats(p, coin); await p.waitForTimeout(500);
  if (coin.code !== 'BTC') await p.evaluate(() => { const rel = document.querySelector('#statsPanel .st[data-sec="rel"]'), sc = document.querySelector('#statsPanel .side-inner');
    let box = rel; while (box && box.scrollHeight <= box.clientHeight + 1) box = box.parentElement; (box || sc).scrollTop += rel.getBoundingClientRect().top - 150 });
  await p.waitForTimeout(400);
  console.log(id, await p.evaluate(() => { const rel = document.querySelector('#statsPanel .st[data-sec="rel"]'); return rel ? rel.textContent.trim().replace(/\s+/g, ' ').slice(0, 160) + ' | top ' + Math.round(rel.getBoundingClientRect().top) : 'no relative performance section' }));
  keep(id, await freeze(p, { css:PROPOSED_CSS })); await done();
}

/* 3 · the indicator menu on a coin: Flow shown, muted, not clickable */
{ const { p, done } = await page('PEPE');
  await coinPage(p, PEPE); await p.waitForTimeout(600); await hover(p); await legend(p, PEPE);
  await p.click('#indBtn'); await p.waitForTimeout(1200);
  await p.evaluate(() => {
    const m = document.getElementById('indMenu'), NOTE = 'Broker flow data exists for IDX stocks only';
    const title = [...m.querySelectorAll('.im-nav .im-title')].find(t => /flow/i.test(t.textContent));
    title.insertAdjacentHTML('beforeend', '<span class="im-only">IDX stocks only</span>');
    m.querySelectorAll('.im-nav button[data-g^="f:"]').forEach(b => { b.classList.add('na'); b.setAttribute('aria-disabled', 'true'); b.title = NOTE });
    let inFlow = false;
    for (const el of m.querySelectorAll('.im-list > *')) {
      if (el.classList.contains('im-sec')) { inFlow = (el.dataset.sec || '').startsWith('f:'); if (inFlow) el.insertAdjacentHTML('beforeend', '<span class="im-only">IDX stocks only</span>'); continue }
      if (inFlow && el.classList.contains('im-row')) { el.classList.add('na'); el.setAttribute('aria-disabled', 'true'); el.removeAttribute('tabindex'); el.title = NOTE;
        const add = el.querySelector('.im-add'); if (add) add.disabled = true }
    }
    /* the counts: what can be added to this chart (the Flow indicators are listed, not counted as available) */
    /* the list where the last technical group ends and Flow begins */
    const rows = [...m.querySelectorAll('.im-list .im-row')], first = m.querySelector('.im-list .im-row.na'), target = rows[rows.indexOf(first) - 5];
    let box = m.querySelector('.im-list'); while (box && box.scrollHeight <= box.clientHeight + 1) box = box.parentElement;
    let sec = target.previousElementSibling; while (sec && !sec.classList.contains('im-sec')) sec = sec.previousElementSibling;
    /* a whole row under the heading that stays at the top */
    box.scrollTop += target.getBoundingClientRect().top - box.getBoundingClientRect().top - sec.offsetHeight;      // near it: the heading now stays at the top
    for (let k = 0; k < 3; k++) box.scrollTop += target.getBoundingClientRect().top - sec.getBoundingClientRect().bottom;
    target.dataset.anchor = '1';
    /* the left list down to its Flow families */
    const nav = m.querySelector('.im-nav'); nav.scrollTop = nav.scrollHeight;
  });
  await p.waitForTimeout(500);
  console.log('menu', await p.evaluate(() => ({ na: document.querySelectorAll('#indMenu .im-row.na').length, rows: document.querySelectorAll('#indMenu .im-row').length, nav: document.querySelectorAll('#indMenu .im-nav button.na').length })));
  /* the list is put by its row, not by a number of pixels: at another zoom of the frame the rows above are a little taller or shorter */
  const script = `document.addEventListener('click', function (e) { if (e.target.closest('.na,[aria-disabled="true"]')) { e.preventDefault(); e.stopPropagation() } }, true);
  (function () { var a = document.querySelector('[data-anchor]'); if (!a) return; var box = a.parentElement; while (box && getComputedStyle(box).overflowY !== 'auto') box = box.parentElement;
    var sec = a.previousElementSibling; while (sec && !sec.classList.contains('im-sec')) sec = sec.previousElementSibling;
    var put = function () { for (var k = 0; k < 4; k++) box.scrollTop += a.getBoundingClientRect().top - sec.getBoundingClientRect().bottom };
    put(); document.fonts.ready.then(put); window.addEventListener('load', put); window.addEventListener('message', put) })();`;
  keep('menu', await freeze(p, { script, css:PROPOSED_CSS })); await done(); }

await browser.close();
writeFileSync(join(OUT, 'scenes.json'), JSON.stringify({ sheet:INTER + '\n' + SHEET, scenes }));
console.log('scenes', scenes.map(s => `${s.id} ${(s.doc.length / 1e6).toFixed(2)} MB`).join(', '), '| sheet', (SHEET.length / 1e3).toFixed(0), 'kB');
