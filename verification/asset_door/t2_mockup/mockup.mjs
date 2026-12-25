/* EXEC-CRYPTO-PAGES T2, the picture shown to the user before anything is built (2026-12-25): the Terminal's own page, built
   and served by the look checks' stand-in, with what a coin's page and the search would show written onto it. It is a
   picture, not the feature: every change is in coinPage, legend and search below.
   Run (README.md):  MOCK_DATA=<folder> MOCK_OUT=<folder> [SCALE=2] node verification/asset_door/t2_mockup/mockup.mjs [scenes]
   MOCK_DATA holds px_<CODE>.json and ix_<CODE>_<tf>.json (the look checks' form) and logos/<CODE>.svg; none of it is in Git. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const DATA = process.env.MOCK_DATA, S = process.env.MOCK_OUT;
if (!DATA || !S) throw new Error('set MOCK_DATA (the candle files and logos) and MOCK_OUT (where the pictures go)');
mkdirSync(S, { recursive:true });
/* the stand-in with a coin's facts: hours in UTC (utc_offset_seconds 0) and the coins' names */
{ let t = readFileSync(join(ROOT, 'verification/terminal_api/terminal_look/serve.mjs'), 'utf8');
  const put = (a, b) => { if (!t.includes(a)) throw new Error('serve.mjs changed: ' + a); t = t.replace(a, b) };
  put("fileURLToPath(new URL('../../../apps/edge-bff/static/terminal-app/', import.meta.url))", JSON.stringify(join(ROOT, 'apps/edge-bff/static/terminal-app/')));
  put('utc_offset_seconds:25200', 'utc_offset_seconds:0');
  put("const NAMES = { BBRI:'Bank Rakyat Indonesia', BBCA:'Bank Central Asia' };", "const NAMES = { BTC:'Bitcoin', PEPE:'Pepe' };");
  writeFileSync(join(S, 'serve_mock.mjs'), t) }
const { serve } = await import(pathToFileURL(join(S, 'serve_mock.mjs')).href);
const playwright = createRequire(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js'))('playwright');
const SCALE = +(process.env.SCALE || 1);
const logo = c => 'data:image/svg+xml;base64,' + readFileSync(`${DATA}/logos/${c}.svg`).toString('base64');
const LOGOS = Object.fromEntries(['BTC', 'ETH', 'LINK', 'PEPE', 'SOL', 'XRP', 'BNB', 'DOGE'].map(c => [c, logo(c)]));
const b = await playwright.chromium.launch();
const booted = async p => { await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500) };

/* what the coin page shows that the stock page does not, written onto the real page (the mock-up only) */
const coinPage = (p, coin) => p.evaluate(({ coin, LOGOS }) => {
  document.body.classList.add('fi-mode'); document.getElementById('workspace').classList.remove('has-right');
  const pill = document.querySelector('#symbolPill'); pill.querySelector('.tk-pill')?.remove(); pill.querySelector('.fi-unit')?.remove();
  document.getElementById('symText').insertAdjacentHTML('beforebegin', `<img class="tk-logo tk-pill" src="${LOGOS[coin.code]}" alt="">`);
  document.getElementById('symText').insertAdjacentHTML('afterend', `<span class="fi-unit" title="${coin.name} · ${coin.venue} ${coin.pair} · times in UTC">${coin.quote}</span>`);
  const tfs = document.getElementById('timeframeGroup');
  if (!tfs.querySelector('[data-timeframe="30m"]')) { const at = tfs.querySelector('[data-timeframe="1h"]'); if (at) { const x = at.cloneNode(true); x.dataset.timeframe = '30m'; x.textContent = '30M'; x.classList.remove('active'); x.setAttribute('aria-pressed', 'false'); at.before(x) } }
  window.dispatchEvent(new Event('resize'));
  /* the price axis as wide as its longest price (T2: today it has the width of a share's price and cuts 0.00000404) */
  const nav = document.querySelector('#chart').__smoothNav;
  if (coin.axis && nav?.chart) try { nav.chart.priceScale('left').applyOptions({ minimumWidth:coin.axis }) } catch {}
}, { coin, LOGOS });
const legend = (p, coin, utc) => p.evaluate(({ coin, utc }) => {
  /* kept true while the page writes its legend again (a hover, a late frame) */
  const fix = () => {
    const tip = document.getElementById('flowTip'); if (!tip) return;
    tip.hidden = false;
    if (tip.querySelector('.lg-i')) { tip.querySelectorAll('.lg-i').forEach(x => x.remove()); tip.innerHTML = tip.innerHTML.replace(/(&nbsp;\s*)+/g, ' &nbsp; ') }
    const v = document.getElementById('volVal'); if (v && v.textContent && !v.textContent.endsWith(coin.code)) v.textContent += ' ' + coin.code;
    for (const n of document.querySelectorAll('.chart-wrap *')) if (!n.children.length && / WIB\b/.test(n.textContent)) n.textContent = n.textContent.replace(/ WIB\b/g, ' UTC');
  };
  fix(); new MutationObserver(fix).observe(document.querySelector('.chart-legend'), { childList:true, subtree:true, characterData:true });
  new MutationObserver(fix).observe(document.querySelector('.chart-wrap'), { childList:true, subtree:true, characterData:true });
}, { coin, utc });
async function chart(ticker, coin, name, tf) {
  const { origin, close } = await serve(DATA, ticker);
  const ctx = await b.newContext({ viewport:{ width:1440, height:900 }, deviceScaleFactor:SCALE }), p = await ctx.newPage();
  p.on('pageerror', e => console.log('pageerror', e.message.slice(0, 160)));
  await p.goto(origin + '/terminal-app/'); await booted(p);
  if (tf) { await p.click(`#timeframeGroup [data-timeframe="${tf}"]`); await p.waitForTimeout(3500) }
  await coinPage(p, coin); await p.waitForTimeout(1500);
  const box = await p.locator('#chart').boundingBox();
  await p.mouse.move(box.x + box.width * (tf ? .547 : .62), box.y + box.height * .4); await p.waitForTimeout(500);
  await legend(p, coin, !!tf && /m|h/.test(tf)); await p.waitForTimeout(700);
  await p.screenshot({ path:`${S}/${name}.png` });
  await ctx.close(); close();
}
const BTC = { code:'BTC', name:'Bitcoin', venue:'Binance', pair:'BTCUSDT', quote:'USDT' }, PEPE = { code:'PEPE', name:'Pepe', venue:'Binance', pair:'PEPEUSDT', quote:'USDT', axis:136 };
const ROW = (r, i, active) => `<button type="button" class="gp-row${active ? ' is-active' : ''}" role="option" aria-selected="${!!active}" data-i="${i}">
  <span class="gp-avatar has-logo">${r.logo ? `<img class="tk-logo" src="${r.logo}" alt="">` : `<span class="tk-mono">${r.code.slice(0, 2)}</span>`}</span>
  <span class="gp-meta"><span class="gp-ticker">${r.code}${r.cur ? '<span class="gp-cur">Current</span>' : ''}</span><span class="gp-company">${r.name}</span></span>
  <span class="gp-rightmeta"><span class="gp-sector">${r.place}</span><span class="gp-market">${r.market}</span></span></button>`;
async function search(name, { query, tab, rows, toggle = true }) {
  const { origin, close } = await serve(DATA, 'BTC');
  const ctx = await b.newContext({ viewport:{ width:1440, height:900 }, deviceScaleFactor:SCALE }), p = await ctx.newPage();
  await p.goto(origin + '/terminal-app/'); await booted(p); await coinPage(p, BTC); await p.waitForTimeout(800); await legend(p, BTC, false);
  await p.click('#symbolPill'); await p.waitForTimeout(500);
  await p.evaluate(({ query, tab, html, toggle }) => {
    const d = document.querySelector('.gp-dialog');
    d.querySelector('input').value = query;
    d.querySelector('.gp-label').outerHTML = `<div class="segmented seg-pill btp-seg" role="group" aria-label="Market">${['All', 'IDX', 'Crypto', 'Fixed income'].map(t =>
      `<button type="button" class="${t === tab ? 'active' : ''}" aria-pressed="${t === tab}">${t}</button>`).join('')}</div>`;
    if (!toggle) d.querySelector('.gp-toggle').style.visibility = 'hidden';
    d.querySelector('.gp-results').innerHTML = html;
    d.querySelector('.gp-foot span:last-child').textContent = 'Search by ticker, name or sector';
  }, { query, tab, html:rows.map((r, i) => ROW(r, i, i === 0)).join(''), toggle });
  await p.waitForTimeout(400);
  await p.screenshot({ path:`${S}/${name}.png` });
  await ctx.close(); close();
}
const idx = n => { try { return 'data:image/svg+xml;base64,' + readFileSync(`${DATA}/logos/idx_${n}.svg`).toString('base64') } catch { return null } };
const C = (code, name, cur) => ({ code, name, cur, logo:LOGOS[code], place:'Binance', market:'Crypto' });
const want = (process.argv[2] || 'btc_d,btc_1h,pepe_d,pepe_1h,search_link,search_crypto').split(',');
if (want.includes('search_link')) await search('search_same_code', { query:'link', tab:'All', rows:[
  { code:'LINK', name:'Link Net Tbk', logo:idx('link-net'), place:'Infrastructures', market:'IDX · Equity' }, C('LINK', 'Chainlink')] });
if (want.includes('search_crypto')) await search('search_crypto', { query:'', tab:'Crypto', toggle:false, rows:[
  C('BTC', 'Bitcoin', true), C('ETH', 'Ethereum'), C('XRP', 'XRP'), C('BNB', 'BNB'), C('SOL', 'Solana'), C('DOGE', 'Dogecoin'), C('LINK', 'Chainlink')] });
if (want.includes('btc_d')) await chart('BTC', BTC, 'coin_btc_daily');
if (want.includes('btc_1h')) await chart('BTC', BTC, 'coin_btc_1h', '1h');
if (want.includes('pepe_d')) await chart('PEPE', PEPE, 'coin_pepe_daily');
if (want.includes('pepe_1h')) await chart('PEPE', PEPE, 'coin_pepe_1h', '1h');
await b.close();
