/* EXEC-ASSET-DERIVATIVES: the indicators of a coin's perpetual contract (DV01-DV17) on the built lab Terminal, over the stand-in of serve.mjs. The
   contract's figures are made up here from the stand-in's own candles, in the shapes of apps/asset-publisher/derivatives.py and of edge-bff's GET
   /api/v1/live/derivatives, so a figure on the page can be compared with the one it was made from.
     node derivatives_check.mjs [folder for pictures]
   Build first: cd apps/edge-bff/terminal && npm run build. DERIV_STORE=<file> with LOOK_DATA=<folder>: real rows instead (a picture beside the mock-up; never in Git). */
import { heldUp, pointerWhileFiguresMove } from '../../page_load/moving_figures.mjs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSET_END, ASSET_TIMEFRAMES } from './asset_shelf.mjs';

const STATIC = fileURLToPath(new URL('../../../apps/edge-bff/static/', import.meta.url)), build = mkdtempSync(join(tmpdir(), 'deriv-')), OUT = process.argv[2];
cpSync(join(STATIC, 'terminal-app'), build, { recursive:true }); cpSync(join(STATIC, 'terminal-app-lab'), join(build, 'lab'), { recursive:true }); cpSync(join(STATIC, 'terminal-app-lab', 'index.html'), join(build, 'index.html'));
process.env.TERMINAL_BUILD = build; if (OUT) mkdirSync(OUT, { recursive:true });
const { serve } = await import('./serve.mjs');
const { chromium } = createRequire(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js'))('playwright');
const REAL = process.env.DERIV_STORE ? JSON.parse(readFileSync(process.env.DERIV_STORE, 'utf8')) : null;
const DATA = process.env.LOOK_DATA || mkdtempSync(join(tmpdir(), 'deriv-data-'));
if (!process.env.LOOK_DATA) for (const [k, name] of ['px_BBRI', 'px_IHSG'].entries()) { const rows = []; for (let t = Date.UTC(2025, 0, 2), i = 0; t < Date.UTC(2026, 11, 24); t += 864e5) if (new Date(t).getUTCDay() % 6) { const c = 4000 + 3000 * k + 50 * Math.round(8 * Math.sin(i++ / 20)); rows.push([new Date(t).toISOString().slice(0, 10), c, c + 50, c - 50, c, 1e8]) } writeFileSync(join(DATA, `${name}.json`), JSON.stringify({ rows })) }
const s = await serve(DATA, 'BBRI'); s.shelf.on = true;

const STEP = { '5m':300, '15m':900, '30m':1800, '1h':3600, '4h':14400, '1D':86400 }, DAY = 86400, COLUMNS = ['t', 'c', 'f', 'fu', 's', 'su', 'oi', 'ls', 'fr', 'lo', 'sh', 'tp', 'fv', 'sv', 'xl', 'xs', 'yl', 'ys', 'tl', 'ts', 'el', 'es'], LIVE = 14, BEFORE = 5;
/* one row a candle, [t, ...]: the readings are each candle's own number, the sums come out of the candle's volume */
const wave = (i, n) => Math.sin(i / n), five = {};
/* who opened and who closed, by the rule of apps/asset-publisher/derivatives.py: open interest up or down while buyers or sellers hit; nothing before the first candle; and what is left
   of the longs and shorts of 3 days at a loss, with the mean price they came in at: every lot carried from candle to candle */
const parted = rows => { const held = [[], []], step = rows.length > 1 && rows[1][0] - rows[0][0]; return rows.map((r, i) => { const m = i && r[6] != null && rows[i - 1][6] != null && r[0] - rows[i - 1][0] === 300 ? r[6] - rows[i - 1][6] : null, k = m > 0 ? (r[2] > 0 ? 0 : 1) : r[2] < 0 ? 2 : 3, c = r[1];
  if (r.length > 14) return r.slice(0, 22);                    // real rows bring their own
  if (m < 0) held[k - 2].forEach(l => { l[2] *= 1 + m / rows[i - 1][6] }); else if (m > 0) held[k].push([r[0], c, m]);
  held.forEach((h, s) => { held[s] = h.filter(l => l[0] > r[0] - 3 * 86400) }); const sum = v => v.reduce((a, l) => a + l[1] * l[2], 0), mean = v => v.length ? sum(v) / v.reduce((a, l) => a + l[2], 0) : null;
  return [...r.slice(0, 14), ...[0, 1, 2, 3].map(j => m === null ? null : j === k ? Math.abs(m) : 0), ...(i < 863 ? [null, null, null, null] : [sum(held[0].filter(l => l[1] > c)), sum(held[1].filter(l => l[1] < c)), mean(held[0]), mean(held[1])])] }) };
const madeUp = (code, of = '5m') => five[code + of] ||= parted(REAL ? (REAL[code.split(':')[1]]?.[of] || []).map(([t, c, v, b, sv, sb, oi, ls, fr, lo, sh, tp = null, ...more]) => { const net = (x, y) => x == null || y == null ? null : 2 * x - y, f = net(b, v), sp = net(sb, sv); return [t, c, f, f === null ? null : f * c, sp, sp === null ? null : sp * c, oi, ls, fr, lo, sh, tp, ...more] })
  : s.shelf.rows(code, '5m').map((r, i) => { const [t, , , , c, v] = r, f = v * (.3 * wave(i, 40) + .2 * wave(i, 7)); return [t, c, f, f * c, f / 3, f * c / 3, 5e4 + 900 * wave(i, 300) + 60 * wave(i, 11), 1.4 + .3 * wave(i, 200) + .02 * wave(i, 5), 1e-4 * wave(i, 500), i % 37 ? 0 : v / 9, i % 29 ? 0 : v / 7, 1.8 + .2 * wave(i, 260), v * c, v * c * .9] }));
const READING = new Set([1, 6, 7, 8, 11, 18, 19, 20, 21]);
const fold = (rows, step) => { const out = []; for (const r of rows) { const t = r[0] - r[0] % step, last = out.at(-1);
  if (last?.[0] === t) for (let k = 1; k < r.length; k++) { if (r[k] !== null) last[k] = READING.has(k) ? r[k] : (last[k] ?? 0) + r[k] } else out.push([t, ...r.slice(1)]) } return out };
const paidOf = rows => { const at = rows.filter(r => r[0] % 28800 === 0); return { t:at.map(r => r[0]), rate:at.map(r => r[8] ?? 0) } };
const gz = doc => gzipSync(Buffer.from(JSON.stringify(doc))), sha = b => createHash('sha256').update(b).digest('hex');
const CONTRACT = { 'CRYPTO:BTC':true, 'CRYPTO:PEPE':true, 'CRYPTO:TRX':false };      // TRX: a contract without a Binance spot pair; every other coin has none
const asks = { files:0, live:0, since:[] }, state = { fail:false, extra:[], silent:null };

const browser = await chromium.launch(), IND = ['dv_cvd_futures', 'dv_cvd_spot', 'dv_open_interest', 'dv_funding', 'dv_liquidations', 'dv_long_short', 'dv_short_interest', 'dv_ls_zscore', 'dv_ls_top', 'dv_oi_flow', 'dv_trap', 'dv_taker_futures', 'dv_taker_spot', 'dv_strength', 'dv_absorption'], PRICE = ['dv_entry', 'dv_bubbles'], COUNTS = ['dv_inventory', 'dv_inventory_price'];
async function open({ ticker = 'CRYPTO:BTC', tf = '5m', list = IND.map(def => ({ def, params:{} })), width = 1440, height = 1000, dpr = 1, touch = false, now = null, keep = {} }) {
  const context = await browser.newContext({ viewport:{ width, height }, deviceScaleFactor:dpr, hasTouch:touch, isMobile:touch }), page = await context.newPage(), errors = [], bodies = new Map();
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) });
  await page.route('**/bucket/deriv/**', r => r.fulfill({ body:bodies.get(new URL(r.request().url()).pathname), contentType:'application/gzip' }));
  await page.route('**/api/terminal/v1/bundle', async r => {
    const body = JSON.parse(r.request().postData()), rows = CONTRACT[body.ticker] === undefined ? null : madeUp(body.ticker);
    if (body.derivatives) {
      asks.files++;
      if (state.fail) return r.fulfill({ status:500, json:{ error:{ code:'INTERNAL', message:'made to fail' } } });
      const end = rows.at(-1)[0] - rows.at(-1)[0] % DAY, part = fold((REAL && STEP[body.derivatives] >= 3600 ? madeUp(body.ticker, '1h') : rows).filter(x => x[0] < end), STEP[body.derivatives]), key = `/bucket/deriv/${body.ticker.replace(':', '/')}/${body.derivatives}`;
      const spot = CONTRACT[body.ticker], file = gz({ columns:COLUMNS, ...Object.fromEntries(COLUMNS.map((n, k) => [n, part.map(x => !spot && (k === 4 || k === 5 || k === 13) ? null : x[k])])), paid:paidOf(rows.filter(x => x[0] < end)) });
      bodies.set(key, file);
      return r.fulfill({ json:{ ticker:body.ticker, datasets:{ derivatives:{ timeframe:body.derivatives, contract:'X', venue:'BINANCE', spot, through:end, files:[{ year:null, url:s.origin + key, sha256:sha(file), bytes:file.length, rows:part.length, part:'current' }] } } } });
    }
    const answer = await r.fetch(), json = await answer.json();
    return r.fulfill({ response:answer, json:{ ...json, ...(rows ? { perpetual:{ contract:'X', venue:'BINANCE', spot:CONTRACT[body.ticker] } } : {}) } });
  });
  await page.route('**/api/v1/live/derivatives**', r => {
    const q = new URL(r.request().url()).searchParams, rows = madeUp(q.get('ticker')), from = rows.at(-1)[0] - rows.at(-1)[0] % DAY - BEFORE * DAY;
    asks.live++; asks.since.push(+q.get('since'));
    const held = new Map(rows.filter(x => x[0] >= from).map(x => [x[0], x])); state.extra.forEach(x => held.set(x[0], x));
    return r.fulfill({ json:{ ticker:q.get('ticker'), columns:COLUMNS.slice(0, LIVE), rows:[...held.values()].filter(x => x[0] >= +q.get('since')).sort((a, b) => a[0] - b[0]).map(x => x.slice(0, LIVE).map((v, k) => k === 11 ? null : v)), paid:paidOf([...held.values()]), at:state.silent ?? Math.floor(Date.now() / 1000), poll_s:10 } });
  });
  if (now) await context.addInitScript(shift => { const D = Date, real = D.now.bind(D); globalThis.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(real() + shift) } static now() { return real() + shift } } }, now * 1000 - Date.now());
  await page.addInitScript(([t, f, l, k]) => { if (localStorage.getItem('ml.symbol')) return; for (const [a, b] of Object.entries(k)) localStorage.setItem(a, b); localStorage.setItem('ml.symbol', t); localStorage.setItem('ml.tf', f); localStorage.setItem('ml.stats.collapsed', '1'); localStorage.setItem('ml.ind.v1', l) },
    [ticker, tf, JSON.stringify([{ def:'VOL', params:{} }, ...list]), keep]);
  await page.goto(`${s.origin}/terminal-app/`); await page.waitForFunction(() => !document.querySelector('.ml-boot') && !document.documentElement.classList.contains('view-pending'), null, { timeout:30000 });
  await page.waitForTimeout(900); await settled(page);
  return { page, errors, context };
}
/** the figures of a contract reach its panes one after another, between two frames (UD1044): until none says Loading, and what the legends say stands still */
async function settled(page, ms = 4000) { await page.evaluate(ms => new Promise(ok => { const t0 = performance.now(), say = () => [...document.querySelectorAll('.ind-row')].map(r => r.innerText).join('|'); let was = say(), since = t0; const f = () => { const now = say(), t = performance.now(); if (now !== was) { was = now; since = t } if (t - t0 > ms || t - since > 250 && !/Loading/.test(now)) ok(); else requestAnimationFrame(f) }; f() }), ms) }
const legends = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.ind-row')].filter(r => /^dv_/.test(r.dataset.def || '')).map(r => [r.dataset.def, r.innerText.replace(/\s+/g, ' ').trim()])));
const setTf = async (page, tf) => { await page.click(`#timeframeGroup [data-timeframe="${tf}"]`); await page.waitForFunction(t => document.querySelector('#timeframeGroup .active, #timeframeGroup [aria-pressed="true"]')?.dataset.timeframe === t && !document.querySelector('.ml-switch'), tf, { timeout:15000 }).catch(() => {}); await page.waitForTimeout(900); await page.waitForFunction(() => ![...document.querySelectorAll('.ind-row')].some(r => /Loading/.test(r.innerText)), null, { timeout:15000 }).catch(() => {}) };
const pick = async (page, label) => { await page.click('#symbolPill'); await page.locator('.gp-dialog').waitFor(); await page.locator('.gp-mk[data-m="All"]').click().catch(() => {}); await page.keyboard.type(label.replace('USDT', '')); await page.waitForTimeout(250); await page.click(`.gp-row >> text=${label}`);
  await page.waitForFunction(l => document.getElementById('symText').textContent === l && !document.querySelector('.ml-switch'), label, { timeout:15000 }); await page.waitForTimeout(900) };
const shoot = async (page, name) => { if (OUT) await page.screenshot({ path:join(OUT, `${name}.png`) }) };
/* the four parts of a candle in percent of what was open when it began, as the legend writes them */
const flows = r => { const [xl, xs, yl, ys] = r.slice(14), began = r[6] - xl - xs + yl + ys; return ['Long buildup', 'Short buildup', 'Long unwinding', 'Short covering'].map((n, i) => { const v = 100 * [xl, xs, yl, ys][i] / began; return `${n} ${v && v < .01 ? '<0.01%' : `${v.toFixed(v && v < .1 ? 2 : 1)}%`}` }).join(' ') };
/* the one name a candle has by the way of its price (UD1051), in percent of what was open before it, and what made it so */
const named = (a, b) => { const oi = b[6] - a[6], c = b[1] - a[1], v = 100 * Math.abs(oi) / a[6]; return !oi || !c ? 'futures price or open interest did not move' : `${oi > 0 ? c > 0 ? 'Long buildup' : 'Short buildup' : c > 0 ? 'Short covering' : 'Long unwinding'} ${v < .01 ? '<0.01%' : `${v.toFixed(v < .1 ? 2 : 1)}%`} futures price ${c > 0 ? 'up' : 'down'}, open interest ${oi > 0 ? 'up' : 'down'}` };
const figures = v => { const a = Math.abs(v), [n, u] = a >= 1e12 ? [a / 1e12, 'T'] : a >= 1e9 ? [a / 1e9, 'B'] : a >= 1e6 ? [a / 1e6, 'M'] : a >= 1e4 ? [a / 1e3, 'K'] : [a, '']; return (v < 0 ? '−' : '') + (u || n < 100 ? (n < .01 ? String(+n.toPrecision(2)) : n.toFixed(2)) : Math.round(n).toLocaleString('en-US')) + u };

let failed = 0; const check = (name, ok, seen = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${typeof seen === 'string' ? seen : JSON.stringify(seen)}`}`) };
const paths = {
  async 'every timeframe'() {
    const { page, errors } = await open({ dpr:OUT ? 2 : 1 }), last = madeUp('CRYPTO:BTC').at(-1);
    { const before = madeUp('CRYPTO:BTC').at(-2); check('the usual name of the newest candle on 5M', REAL || (await legends(page)).dv_oi_flow.includes(named(before, last)), [named(before, last), (await legends(page)).dv_oi_flow]) }
    check('every pane on 5M, no figure missing', Object.keys(await legends(page)).length === IND.length && !Object.values(await legends(page)).some(t => /Loading|No data|could not/i.test(t)), await legends(page));
    await shoot(page, 'btc_5m');
    const inks = await page.evaluate(() => { const probe = v => { const e = document.body.appendChild(document.createElement('i')); e.style.color = `var(${v})`; const c = getComputedStyle(e).color; e.remove(); return c }; const [g, r] = ['--green', '--red'].map(probe);
      return [...document.querySelectorAll('.dv-note b.up,.dv-note b.down')].map(b => [b.textContent, getComputedStyle(b).color === (/below|low|Fewer|Shorts|Sellers|HAKI|Buying absorbed/.test(b.textContent) ? r : g)]) });
    check('longs, buyers and what is high read green, shorts, sellers and what is low red', (REAL || inks.length > 0) && inks.every(x => x[1]), inks);
    if (!REAL) {
      check('the newest candle\'s figures are the ones they were made from', (l => l.dv_cvd_futures.includes(figures(last[2])) && l.dv_open_interest.includes(figures(last[6])) && l.dv_long_short.includes(`${(100 * last[7] / (1 + last[7])).toFixed(1)}%`) && l.dv_taker_futures.includes(`${(50 + 50 * last[3] / last[12]).toFixed(1)}%`) && l.dv_trap.includes(figures(last[18])) && l.dv_trap.includes(`averaged ${Math.round(last[18] > last[19] ? last[20] : last[21]).toLocaleString('en-US')}`))(await legends(page)), [last, await legends(page)]);
      for (const tf of ['15m', '30m', '1h', '4h', 'D']) { await setTf(page, tf); const [was, r] = fold(madeUp('CRYPTO:BTC'), STEP[tf === 'D' ? '1D' : tf]).slice(-2), l = await legends(page);
        check(`${tf}: the usual name, by its own candle`, l.dv_oi_flow?.includes(named(was, r)), [named(was, r), l.dv_oi_flow]);
        check(`${tf}: the sum of its 5-minute candles`, l.dv_cvd_futures?.includes(figures(r[2])) && l.dv_open_interest.includes(figures(r[6])), [r[2], l.dv_cvd_futures]) }
      for (const tf of ['W', 'M']) { await setTf(page, tf); const l = await legends(page); check(`${tf}: built from the days`, Object.keys(l).length === IND.length && l.dv_open_interest.includes(figures(last[6])), l) }
    }
    if (!REAL) { await setTf(page, '1h'); const l = await legends(page), r = fold(madeUp('CRYPTO:BTC'), 3600), ls = r.map(x => x[7]).slice(-720), m = ls.reduce((a, b) => a + b, 0) / ls.length, z = (ls.at(-1) - m) / Math.sqrt(ls.reduce((a, b) => a + (b - m) ** 2, 0) / ls.length);
      check('1h: the distance from the mean of 30 days', r.length < 720 || l.dv_ls_zscore.includes(`${z < 0 ? '−' : '+'}${Math.abs(z).toFixed(1)} `) && l.dv_ls_zscore.includes(`usually ${m.toFixed(2)}`), [r.length, z, m, l.dv_ls_zscore]);
      check('today has no top traders yet, and says so', /Top traders follow a day later/.test(l.dv_ls_top), l.dv_ls_top) }
    check('no error on the page', !errors.length, errors); await page.context().close();
  },
  async 'live'() {
    const { page, errors } = await open({ tf:'1h' }), before = await legends(page), last = [...madeUp('CRYPTO:BTC').at(-1)], canvas = await page.evaluate(() => (window.__c = document.querySelector('#chart canvas'), 1));
    const asked = asks.live; last[2] += 5e6; last[3] = last[12] * .4; last[6] *= 1.01; last[7] = 2.345; state.extra = [last];
    await page.waitForFunction(() => document.querySelector('.ind-row[data-def="dv_long_short"]')?.innerText.includes('70.1%'), null, { timeout:14000 }).catch(() => {}); await settled(page);
    const now = await legends(page);
    check('a live change reaches the panes by itself', now.dv_long_short.includes('70.1%') && now.dv_cvd_futures !== before.dv_cvd_futures && now.dv_taker_futures !== before.dv_taker_futures && now.dv_oi_flow !== before.dv_oi_flow, now);
    check('without building the chart again', canvas && await page.evaluate(() => window.__c === document.querySelector('#chart canvas')));
    check('and asks for the newest candles only', asks.live > asked && asks.since.at(-1) >= last[0] - 1800, asks.since.slice(-3)); state.extra = [];
    check('no error on the page (live)', !errors.length, errors); await page.context().close();
  },
  async 'where they are offered'() {
    const { page, errors } = await open({ tf:'D' }), menu = async () => { await page.click('#indBtn'); await page.waitForTimeout(500); const r = await page.evaluate(() => [...document.querySelectorAll('.im-row')].filter(x => /^DV/.test(x.dataset.id)).map(x => [x.dataset.id, x.classList.contains('na') ? x.querySelector('.pa').textContent : ''])); return r };
    let m = await menu(); check('a coin with a contract: all can be added', m.length === IND.length + PRICE.length + COUNTS.length && m.every(x => !x[1]), m); await page.keyboard.press('Escape');
    await pick(page, 'TRXUSDT'); m = await menu(); await shoot(page, 'menu_no_spot'); check('without a Binance spot pair: the two spot figures muted, with the reason', m.filter(x => x[1]).map(x => x[0]).join() === 'DV02,DV14' && /spot pair/.test(m[1][1]), m); await page.keyboard.press('Escape');
    check('and not drawn there', Object.keys(await legends(page)).join() === IND.filter(x => !/spot/.test(x)).join(), Object.keys(await legends(page)));
    await pick(page, 'ETHUSDT'); m = await menu(); check('a coin without a contract: all muted', m.length === IND.length + PRICE.length + COUNTS.length && m.every(x => /not collected/.test(x[1])), m); await page.keyboard.press('Escape');
    const files = asks.files; await pick(page, 'BBRI'); m = await menu(); await page.keyboard.press('Escape');
    check('a stock: none listed, none drawn, nothing asked', !m.length && !Object.keys(await legends(page)).length && asks.files === files, m);
    await pick(page, 'BTCUSDT'); check('back on the coin they are drawn again', Object.keys(await legends(page)).length === IND.length);
    check('no error on the page (offered)', !errors.length, errors); await page.context().close();
  },
  async 'without them, and when the read fails'() {
    const files = asks.files, live = asks.live, none = await open({ ticker:'CRYPTO:PEPE', list:[] }); check('a coin\'s chart without them asks nothing more', asks.files === files && asks.live === live); await none.context.close();
    state.fail = true; const { page, errors, context } = await open({ ticker:'CRYPTO:PEPE' }), l = await legends(page); state.fail = false;
    check('a failed read says so and the chart stands', Object.values(l).every(t => /Could not be loaded: trying again/.test(t)) && await page.locator('#chart canvas').count() > 0, l);
    await page.waitForFunction(() => !document.querySelector('.ind-row[data-def="dv_funding"]')?.innerText.includes('Could not'), null, { timeout:8000 }).catch(() => {}); await settled(page);
    check('and is mended by itself', !Object.values(await legends(page)).some(t => /Could not/.test(t)), await legends(page)); check('no error on the page (failure)', !errors.length, errors); await context.close();
  },
  /* DV12: a period picked with Alt+B, its figures against a computation of this check's own, hiding, highlighting, and the same figures on another timeframe (the user 2026-12-27) */
  async 'the loaders of a period'() {
    const { page, errors, context } = await open({ tf:'1h', list:[], dpr:OUT ? 2 : 1 }), rows = fold(madeUp('CRYPTO:BTC'), 3600), box = () => page.evaluate(() => { const b = document.querySelector('.ind-box[data-def="dv_entry"]'); if (!b || b.hidden) return null; const r = b.getBoundingClientRect();
      return { when:b.querySelector('.ldb-when').textContent, foot:b.querySelector('.ldb-foot')?.textContent, right:innerWidth - r.right, rows:Object.fromEntries([...b.querySelectorAll('tr[data-hl]')].map(t => [t.dataset.hl, { cells:[...t.cells].slice(1).map(c => c.textContent), cls:t.className }])) } });
    const canvas = () => page.evaluate(() => { const c = [...document.querySelectorAll('#chart canvas')].filter(x => x.width > 400).map(x => x.getContext('2d').getImageData(0, 0, x.width, x.height).data), at = { long:[240, 144, 58], short:[52, 72, 156], spot:[122, 204, 243] }, n = { long:0, short:0, spot:0 };
      for (const d of c) for (let i = 0; i < d.length; i += 4) for (const k in at) if (Math.abs(d[i] - at[k][0]) + Math.abs(d[i + 1] - at[k][1]) + Math.abs(d[i + 2] - at[k][2]) < 6) n[k]++; return n });
    await page.keyboard.press('Alt+KeyB'); const area = await page.locator('.rs-layer').boundingBox(); check('Alt+B starts a pick on a coin', !!area);
    await page.mouse.move(area.x + area.width * .55, 420); await page.mouse.down(); await page.mouse.move(area.x + area.width * .8, 420, { steps:8 }); await page.mouse.up(); await page.locator('.ind-box[data-def="dv_entry"] tr[data-hl]').first().waitFor({ timeout:8000 }).catch(() => {}); await page.waitForTimeout(600);
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('ml.ind.v1')).find(x => x.def === 'dv_entry')?.params), p = await saved(), a = await box(); await shoot(page, 'loaders_period');
    const from = Date.parse(p?.start.replace(' ', 'T') + ':00Z') / 1000, to = Date.parse(p?.end.replace(' ', 'T') + ':00Z') / 1000 + 60, inside = rows.filter(r => r[0] >= from && r[0] < to), before = r => r[6] - r[14] - r[15] + r[16] + r[17], prev = r => rows[rows.indexOf(r) - 1] ?? r;
    const left = (o, c) => inside.map((r, i) => [r[o] * Math.sqrt(1 - r[c] / before(r)) * inside.slice(i + 1).reduce((k, x) => k * (1 - x[c] / before(x)), 1), (prev(r)[1] + r[1]) / 2]), sum = l => { const n = l.reduce((s, x) => s + x[0], 0), v = l.reduce((s, x) => s + x[0] * x[1], 0); return [v, v / n] };
    const end = inside.at(-1)[1], want = { Longs:[...sum(left(14, 16)), 1], Shorts:[...sum(left(15, 17)), -1], 'Spot buyers':[...sum(inside.filter(r => r[5] > 0).map(r => { const m = (prev(r)[1] + r[1]) / 2; return [r[5] / m, m] })), 1] }, near = (text, v) => { const n = parseFloat(text.replace(/[,%+]/g, '').replace('−', '-')) * ({ K:1e3, M:1e6, B:1e9 }[text.at(-1)] ?? 1); return Math.abs(n - v) <= Math.max(.06, Math.abs(v) * .006) };
    for (const [k, [v, avg, sign]] of Object.entries(want)) check(`${k}: amount, average and gain as computed here`, a && near(a.rows[k].cells[0], v) && near(a.rows[k].cells[1], avg) && near(a.rows[k].cells[2], 100 * sign * (end / avg - 1)), [k, v, avg, 100 * sign * (end / avg - 1), a?.rows[k]]);
    check('the box says the period it counts, to the minute', a && p.end.endsWith(':59') && a.when.includes(p.start.slice(11)) && a.when.endsWith(p.end.slice(11)) , [p, a?.when]);
    check('and stands clear of the period', await page.evaluate(w => { const b = document.querySelector('.ind-box[data-def="dv_entry"]').getBoundingClientRect(); return b.right <= w[0] || b.left >= w[1] }, [area.x + area.width * .55, area.x + area.width * .8]));
    const full = await canvas(); await page.click('.ind-box [data-param="shortOn"]'); await page.waitForTimeout(500); const noShort = await canvas(); check('the eye takes the shorts off the chart, their row stays', full.short > 500 && noShort.short < full.short * .15 && noShort.long > 0 && /ldb-dim/.test((await box()).rows.Shorts.cls), [full, noShort]); await page.click('.ind-box [data-param="shortOn"]');
    await page.click('.ind-box tr[data-hl="Longs"] td:nth-child(2)'); await page.waitForTimeout(500); const one = await canvas(), h = await box(); check('a click highlights a row: it alone is drawn, the others are faded', one.long > 0 && one.short < full.short * .15 && one.spot <= full.spot * .15 && /ldb-hl/.test(h.rows.Longs.cls) && /ldb-dim/.test(h.rows.Shorts.cls), [full, one, h.rows]);
    await page.keyboard.press('Escape'); await page.waitForTimeout(400); check('Esc brings them back', (await canvas()).short > full.short * .8);
    for (const v of ['lines', 'combo', 'days']) { await page.click(`.ind-box [data-param="shape"][data-v="${v}"]`); await page.waitForTimeout(350); await shoot(page, `loaders_${v}`) }
    await setTf(page, '15m'); await page.waitForTimeout(500); const b = await box(); check('15m: the same period', b?.when === a.when && b.foot === a.foot && b.rows['Spot buyers'].cells[0] === a.rows['Spot buyers'].cells[0], [a, b]);
    await setTf(page, '4h'); await page.waitForTimeout(500); const c4 = await box(); check('4h: the same figures', JSON.stringify(c4?.rows) === JSON.stringify(a.rows) && c4.when === a.when, [a, c4]);
    await page.click('.ind-box [data-act="view"]'); await page.waitForTimeout(700); check('the switch off: the candles in view', (await saved()).start === 'view' && (await box())?.when, await box());
    check('no error on the page (loaders)', !errors.length, errors); await context.close();
  },
  /* what the colours mean, at the bottom left of every pane, in Indonesian, clear of the bars; the x puts it away and the setting brings it back (the user 2026-12-27) */
  async 'the colour legends'() {
    const box = page => page.evaluate(() => { const c = [...document.querySelectorAll('#chart canvas')].map(x => x.getBoundingClientRect()).filter(b => b.width > 400);
      return [...document.querySelectorAll('.ind-keys-box:not([hidden])')].map(k => { const b = k.getBoundingClientRect(), pane = c.find(x => b.top >= x.top && b.top < x.bottom); return { text:[...k.querySelectorAll('span')].map(x => x.textContent), inks:[...k.querySelectorAll('i')].map(x => getComputedStyle(x).backgroundColor), left:b.left, inside:!!pane && b.bottom <= pane.bottom + 1, under:pane ? Math.round(pane.bottom - b.bottom) : null } }) });
    { const w = await open({ tf:'1h', width:390, height:844, list:['dv_trap', 'dv_strength'].map(def => ({ def, params:{} })) }), cut = await w.page.evaluate(() => [...document.querySelectorAll('.ind-keys-box:not([hidden])')].filter(k => k.lastElementChild.getBoundingClientRect().bottom > k.getBoundingClientRect().bottom + 1).length); await shoot(w.page, 'legends_phone'); check('on a phone a legend is whole or not there', !cut && !w.errors.length, [cut, w.errors]); await w.context.close() }
    /* the user 2026-12-28: "Fontnya samain aja kayak indikator title ... Kotak hitam samakan dengan kotak biru, font size" */
    { const sizes = await Promise.all([[1440, 900, false], [760, 900, false], [1024, 1000, true]].map(async ([width, height, touch]) => { const w = await open({ tf:'1h', width, height, touch, list:[{ def:'dv_oi_flow', params:{} }] }), got = await w.page.evaluate(() => { const f = e => e && getComputedStyle(e).fontSize, k = document.querySelector('.ind-keys-box:not([hidden])'); return [f(document.querySelector('.ind-row[data-def="dv_oi_flow"] > .ind-k')), f(k?.querySelector('span')), !!k] }); await w.context.close(); return got }));
      check('the legend is as large as the name of its indicator, under a mouse and on a touch screen', sizes.every(([a, b, there]) => there && a === b) && sizes[0][0] === '10px', sizes) }
    /* a low pane (the user 2026-12-28: "Kotak legendnya dibuat menutupi chart saja. ... background-nya dibuat transparan sedikit"): the legend stays, over bars as high as without it */
    { const list = ['dv_oi_flow', 'dv_trap', 'dv_taker_futures', 'dv_strength', 'dv_liquidations', 'dv_absorption', 'dv_cvd_futures'], look = async legend => { const w = await open({ tf:'1h', width:1536, height:730, dpr:OUT ? 2 : 1, list:list.map(def => ({ def, params:{ legend } })) }); await w.page.waitForTimeout(300);
        const got = await w.page.evaluate(() => { const c = [...document.querySelectorAll('#chart canvas')].filter(x => x.getBoundingClientRect().width > 400), keys = [...document.querySelectorAll('.ind-keys-box:not([hidden])')].map(k => k.getBoundingClientRect());
          return [...document.querySelectorAll('.ind-row.in-pane')].map(r => { const b = r.getBoundingClientRect(), x = c.find(e => { const q = e.getBoundingClientRect(); return b.top + 6 >= q.top && b.top + 6 < q.bottom }), q = x.getBoundingClientRect(), k = keys.find(e => e.top >= q.top && e.top < q.bottom), d = x.getContext('2d').getImageData(0, 0, x.width, x.height).data; let top = 1e9, low = -1;
            for (let y = 0; y < x.height; y++) for (let i = Math.round(x.width * .6); i < x.width; i++) { const p = (y * x.width + i) * 4; if (d[p + 3] > 200 && Math.max(d[p], d[p + 1], d[p + 2]) - Math.min(d[p], d[p + 1], d[p + 2]) > 60) { top = Math.min(top, y); low = y; break } }
            return { def:r.dataset.def, pane:Math.round(q.height), legend:k ? [k.top - b.bottom, q.bottom - k.bottom].map(Math.round) : null, bars:[top, low] } }) });
        await shoot(w.page, `legends_low_${legend}`); const errors = w.errors; await w.context.close(); return { got, errors } }, [on, off] = await Promise.all(['Show', 'Hide'].map(look));
      check('in low panes every legend is there, under its name and inside its pane', on.got.length === list.length && on.got.every(x => x.pane < 90 && x.legend?.[0] >= 0 && x.legend[1] >= 0) && off.got.every(x => !x.legend) && !on.errors.length, on.got);
      check('and the bars are as high as without it', on.got.every((x, i) => x.bars.join() === off.got[i].bars.join()), [on.got.map(x => x.bars), off.got.map(x => x.bars)]) }
    for (const defs of [['dv_oi_flow', 'dv_trap', 'dv_taker_futures', 'dv_strength'], ['dv_absorption', 'dv_liquidations', 'dv_funding', 'dv_open_interest']]) {
      const { page, errors, context } = await open({ tf:'1h', dpr:OUT ? 2 : 1, list:[...defs, ...(defs[0] === 'dv_oi_flow' ? PRICE : [])].map(def => ({ def, params:{} })) }), all = await box(page), names = await page.evaluate(() => document.querySelector('.ind-row.in-pane .ind-k').getBoundingClientRect().left); await shoot(page, `legends_${defs[0]}`);
      check(`${defs.join(', ')}: a legend in each pane, at its bottom left`, all.length === 4 && all.every(x => x.inside && x.under <= 8 && Math.abs(x.left - names) < 3 && x.text.length >= 2), [names, all]);
      if (defs[0] === 'dv_oi_flow') check('in the words the user chose, longs green and shorts red', all[0].text.join() === 'Long buildup,Short buildup,Long unwinding,Short covering' && all[0].inks[0] === 'rgb(8, 153, 129)' && all[0].inks[1] === 'rgb(242, 54, 69)' && all[3].text.join() === 'Futures HAKA,Spot HAKA,Futures HAKI,Spot HAKI', all);
      /* no bar runs under the words */
      const clear = await page.evaluate(() => [...document.querySelectorAll('.ind-keys-box:not([hidden])')].map(k => { const b = k.getBoundingClientRect(), x = [...document.querySelectorAll('#chart canvas')].find(c => { const r = c.getBoundingClientRect(); return r.width > 400 && b.top >= r.top && b.top < r.bottom }), r = x.getBoundingClientRect(), q = x.width / r.width, d = x.getContext('2d').getImageData((b.left - r.left) * q, (b.top - r.top + 2) * q, b.width * q, (b.height - 4) * q).data;
        let ink = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 60) ink++; return ink / (d.length / 4) }));
      check('and no bar runs behind it (a level\'s bars start at the bottom: there it has its own ground)', clear.every((x, i) => x < .02 || defs[i] === 'dv_open_interest'), clear);
      /* the eye beside the × (the user 2026-12-28: "Di sebelah X kayak mata"): shut, the eye alone stays and the bars take the room; it stays so, and opens again where it stands */
      { const at = page.locator('.ind-keys-box:not([hidden])').first(), eye = at.locator('.ldb-eye'), whole = await at.boundingBox(), beside = await at.evaluate(k => { const [e, x] = [...k.querySelectorAll('button')].map(b => b.getBoundingClientRect()); return [Math.round(x.left - e.right), Math.abs(x.top + x.height / 2 - e.top - e.height / 2)] });
        await eye.click(); await page.waitForTimeout(300); const shut = await at.boundingBox(), text = await at.innerText(); check('the eye stands beside the x and shuts the legend to itself', beside[0] >= 0 && beside[0] < 12 && beside[1] <= 1 && !text.trim() && shut.width < 40 && Math.abs(shut.x - whole.x) < 1 && await eye.getAttribute('aria-pressed') === 'false', [beside, text, shut]); await shoot(page, `legend_shut_${defs[0]}`);
        await page.reload(); await page.waitForTimeout(2500); check('it stays shut', !(await at.innerText()).trim() && (await box(page)).length === 4); await eye.click(); await page.waitForTimeout(300); const open = await at.boundingBox(); check('and opens again where it stood', Math.abs(open.width - whole.width) < 1 && Math.abs(open.y - whole.y) < 1, [whole, open]) }
      await page.locator('.ind-keys-box:not([hidden]) .ind-keys-x').first().click(); await page.waitForTimeout(300); check('the x puts one away', (await box(page)).length === 3, (await box(page)).length);
      await page.reload(); await page.waitForTimeout(2500); check('and it stays away', (await box(page)).length === 3, (await box(page)).length);
      await page.evaluate(d => document.querySelector(`.ind-row[data-def="${d}"] [data-act="cfg"]`).click(), defs[0]); await page.waitForTimeout(400); await page.locator('.idlg-row:has-text("Colour legend") >> text=Show').first().click(); await page.waitForTimeout(400); check('the setting brings it back', (await box(page)).length === 4, (await box(page)).length);
      check('no error on the page (legends)', !errors.length, errors); await context.close();
    }
  },
  async 'the pointer changes no bar'() {
    /* ERRORS M1568: the library draws the series under the pointer on top; the longs, drawn to the end of both, then hid the shorts and stayed so */
    for (const def of ['dv_oi_flow', 'dv_strength', 'dv_liquidations']) {
      const { page, errors, context } = await open({ tf:'1h', height:900, list:[{ def, params:{} }] }); await page.waitForTimeout(400);
      const inks = () => page.evaluate(k => { const row = document.querySelector(`.ind-row[data-def="${k}"]`).getBoundingClientRect(), c = [...document.querySelectorAll('#chart canvas')].find(x => { const r = x.getBoundingClientRect(); return r.width > 400 && row.top + 6 >= r.top && row.top + 6 < r.bottom }), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, n = {};
        for (let i = 0; i < d.length; i += 4) { const k = `${d[i]},${d[i + 1]},${d[i + 2]}`; if (['8,153,129', '242,54,69', '165,216,207', '248,180,186'].includes(k)) n[k] = (n[k] || 0) + 1 } const r = c.getBoundingClientRect(); return { n, r:[r.left, r.top, r.width, r.height] } }, def);
      const before = await inks(), [l, t, w, h] = before.r; let off = 0;
      for (let x = 40; x < w - 40; x += 23) for (const y of [.35, .7]) { await page.mouse.move(l + x, t + h * y); await page.waitForTimeout(12); const now = (await inks()).n; for (const k in before.n) off = Math.max(off, Math.abs((now[k] || 0) / before.n[k] - 1)) }
      check(`${def}: every colour keeps its bars while the pointer crosses`, Object.keys(before.n).length >= 2 && off < .02, [before.n, off]); check(`no error on the page (pointer, ${def})`, !errors.length, errors); await context.close();
    }
  },
  async 'rolling candles and days'() {
    /* UD994 (the user 2026-12-28: "identify indikator yang sifatnya futures, tapi tidak ada rolling"; "kenapa 3 days"): any number, and the figure is that of the 5 minutes it was made from */
    const rows = madeUp('CRYPTO:BTC'), R = 12, sum = (k, n = R) => rows.slice(-n).reduce((a, r) => a + r[k], 0), last = rows.at(-1), usd = k => rows.slice(-R).reduce((a, r) => a + r[k] * r[1], 0);
    const trap = (days, till = rows) => { const lots = [[], []], from = till.at(-1)[0] - days * DAY; till.forEach((r, i) => { if (r[0] <= from) return; const was = till[i - 1]?.[6]; [0, 1].forEach(k => { if (r[16 + k]) lots[k].forEach(l => { l[1] *= 1 - r[16 + k] / was }); if (r[14 + k]) lots[k].push([r[1], r[14 + k]]) }) });
      const c = till.at(-1)[1], at = lots.map((v, k) => v.filter(([p]) => k ? p < c : p > c).reduce((a, [p, n]) => a + p * n, 0)); return at };
    const list = [{ def:'dv_cvd_futures', params:{ unit:'USDT', roll:R } }, { def:'dv_oi_flow', params:{ by:'Aggressive side', unit:'USDT', roll:R } }, { def:'dv_taker_futures', params:{ roll:R } }, { def:'dv_absorption', params:{ roll:R } }, { def:'dv_trap', params:{ days:5 } }];
    const { page, errors, context } = await open({ list, dpr:OUT ? 2 : 1 }); await page.waitForTimeout(500); let l = await legends(page);
    check('the newest candle is the total of its last 12', l.dv_cvd_futures.includes('total of 12 candles') && l.dv_cvd_futures.includes(figures(sum(3))) && l.dv_oi_flow.includes(figures(usd(14))) && l.dv_oi_flow.includes(figures(usd(17))) && l.dv_taker_futures.includes(`${(50 + 50 * sum(3) / sum(12)).toFixed(1)}%`), [sum(3), usd(14), 50 + 50 * sum(3) / sum(12), l]);
    const five = trap(5); check('the trap of 5 days, counted from its 5 minutes', l.dv_trap.includes('opened in 5 days') && five.every(v => l.dv_trap.includes(figures(v))), [five, l.dv_trap]);
    check('no pane without its figure', !Object.values(l).some(t => /No data|Loading|could not|Needs/i.test(t)), l); await shoot(page, 'rolling_5m');
    /* the days changed in the settings: another count at once, more than the data holds says so */
    const set = async (label, v) => { await page.evaluate(() => document.querySelector('.ind-row[data-def="dv_trap"] [data-act="cfg"]').click()); await page.waitForTimeout(300); const box = page.locator('.idlg-row', { hasText:label }).locator('input').first(); await box.fill(String(v)); await box.press('Tab'); await page.locator('.idlg button', { hasText:/^Ok$/ }).click(); await page.mouse.move(5, 5); await page.waitForTimeout(400) };        // off the chart: the legend then reads the newest candle
    await set('Rolling days', 2); l = await legends(page); check('2 days, typed in the settings', l.dv_trap.includes('opened in 2 days') && trap(2).every(v => l.dv_trap.includes(figures(v))), [trap(2), l.dv_trap]);
    await set('Rolling days', 4000); l = await legends(page); check('more days than there are says how many there are', /Needs 4000 days of futures data \(\d+ so far\)/.test(l.dv_trap), l.dv_trap); await set('Rolling days', 5);
    for (const tf of ['1h', '4h', 'D', 'W']) { await setTf(page, tf); await page.waitForTimeout(400); l = await legends(page); const m = /([\d.,]+[KMB]?) .*?([\d.,]+[KMB]?)/.exec(l.dv_trap.replace(/^.*Binance\)\D*/, '')), num = t => parseFloat(t.replace(/,/g, '')) * ({ K:1e3, M:1e6, B:1e9 }[t.at(-1)] ?? 1), got = m && num(m[1]) + num(m[2]), want = five[0] + five[1];
      check(`${tf}: the same days counted from the hours, near the 5 minutes' own`, l.dv_trap.includes('opened in 5 days') && got !== null && Math.abs(got / want - 1) < .15, [got, want, l.dv_trap]) }
    check('no error on the page (rolling)', !errors.length, errors); await context.close();
  },
  async 'the trap, longs against shorts'() {
    /* UD1010 (the user 2026-12-28: "long dibagi short", "A dan B jadikan 1, bisa di opsikan"): one indicator, its view chosen in the settings or added again beside itself */
    const last = madeUp('CRYPTO:BTC').at(-1), [l, h] = [last[18], last[19]], pc = 100 * l / (l + h), n = Math.max(l, h) / Math.min(l, h), times = n > 9.99 ? '>10×' : `${n.toFixed(1)}×`, side = l >= h ? 'More longs at a loss' : 'More shorts at a loss';
    const { page, errors, context } = await open({ list:['USDT', 'Long %', 'Long ÷ short'].map(show => ({ def:'dv_trap', params:{ show } })), dpr:OUT ? 2 : 1 }); await page.waitForTimeout(400);
    const rows = () => page.evaluate(() => [...document.querySelectorAll('.ind-row[data-def="dv_trap"]')].map(r => r.innerText.replace(/\s+/g, ' ').trim())), [usd, a, b] = await rows();
    check('three of it on one chart, each in its own view', /USDT, Binance/.test(usd) && /long, % of both/.test(a) && /long ÷ short/.test(b), [usd, a, b]);
    check('the longs\' part, with how many times beside it', a.includes(`${pc.toFixed(1)}%`) && a.includes(side) && a.includes(times) && a.includes(`long ${figures(l)}, short ${figures(h)}`), [pc, times, a]);
    check('how many times, with the part beside it', b.includes(times) && b.includes(side) && b.includes(`${pc.toFixed(1)}% long`), [times, pc, b]); await shoot(page, 'trap_views');
    /* the bars of both views stand on the same side of their middle line, and change colour with it */
    const sides = await page.evaluate(() => [...document.querySelectorAll('.ind-row[data-def="dv_trap"]')].slice(1).map(r => { const t = r.getBoundingClientRect().top + 6, x = [...document.querySelectorAll('#chart canvas')].find(c => { const q = c.getBoundingClientRect(); return q.width > 400 && t >= q.top && t < q.bottom }), g = x.getContext('2d'), out = [];
      for (let i = Math.round(x.width * .3); i < x.width * .97; i += 9) { const d = g.getImageData(i, Math.round(x.height * .25), 1, Math.round(x.height * .6)).data; let green = 0, red = 0; for (let k = 0; k < d.length; k += 4) { const [p, q, s] = [d[k], d[k + 1], d[k + 2]]; if (q - p > 30) green++; else if (p - q > 30) red++ } out.push(green > red ? 1 : red > green ? -1 : 0) } return out }));
    check('both views say the same side on every candle', sides[0].length > 40 && sides[0].filter((v, i) => v !== sides[1][i]).length <= 2 && sides[0].some(Boolean), sides.map(v => v.join('')));
    await page.evaluate(() => document.querySelector('.ind-row[data-def="dv_trap"] [data-act="cfg"]').click()); await page.waitForTimeout(400); await page.locator('.idlg-row', { hasText:'Show' }).first().getByText('Long %', { exact:true }).click(); await page.waitForTimeout(400); await shoot(page, 'trap_settings');
    check('chosen in the settings, drawn at once', /long, % of both/.test((await rows())[0]), await rows()); const fits = await page.evaluate(() => { const d = document.querySelector('.idlg').getBoundingClientRect(); return [...document.querySelectorAll('.idlg-row *')].every(e => e.getBoundingClientRect().right <= d.right) }); check('the three choices fit the window', fits);
    await page.keyboard.press('Escape'); for (const tf of ['1h', 'D', 'W']) { await setTf(page, tf); const x = await rows(); check(`${tf}: both views have their figure`, x.length === 3 && x.slice(1).every(t => /More (longs|shorts) at a loss/.test(t)), x) }
    check('no error on the page (views)', !errors.length, errors); await context.close();
  },
  async 'the reference line on every one of them'() {
    /* UD1030 (the user 2026-12-29: "Semuanya harus ada sih kotak kayak gini", "kalau applicable"): the same choice in every settings window, its dashed lines on the pane, and the numbers of a layout saved before under their new names */
    const LIST = ['dv_liquidations', 'dv_ls_top', 'dv_oi_flow', 'dv_trap', 'dv_taker_futures', 'dv_strength', 'dv_absorption'], sd = { ref:'Standard deviation', ref_sd:1, ref_len:60, big_len:60 };
    /** dark grey pixels of a dashed line in a pane, and the rows of its settings window */
    const dashes = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.ind-row.in-pane')].map(r => { const t = r.getBoundingClientRect().top + 6, x = [...document.querySelectorAll('#chart canvas')].find(c => { const q = c.getBoundingClientRect(); return q.width > 400 && t >= q.top && t < q.bottom }), d = x.getContext('2d').getImageData(0, 0, x.width, x.height).data; let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 60 && Math.max(d[i], d[i + 1], d[i + 2]) < 125 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 12) n++; return [r.dataset.def, n] })));
    const settings = async (page, def) => { await page.evaluate(k => document.querySelector(`.ind-row[data-def="${k}"] [data-act="cfg"]`).click(), def); await page.waitForTimeout(250); const rows = await page.evaluate(() => [...document.querySelectorAll('.idlg-row')].filter(r => r.getClientRects().length).map(r => [r.querySelector('.idlg-lab,label,span')?.innerText.trim(), r.querySelector('input:not([type=checkbox])')?.value ?? null])); await page.keyboard.press('Escape'); await page.waitForTimeout(120); return Object.fromEntries(rows) };
    for (const half of [LIST.slice(0, 4), LIST.slice(4)]) {
      const on = await open({ tf:'1h', list:half.map(def => ({ def, params:{ ...sd } })), dpr:1 }), off = await open({ tf:'1h', list:half.map(def => ({ def, params:{ ref:'Off' } })), dpr:1 }), [a, b] = [await dashes(on.page), await dashes(off.page)]; await shoot(on.page, `reference_${half[0]}`);
      for (const def of half) { const rows = await settings(on.page, def); check(`${def}: its lines are drawn with a band and gone without`, a[def] > b[def] + 150, [a[def], b[def]]); check(`${def}: the band's settings`, 'Reference line' in rows && rows['Standard deviations'] === '1' && rows['Over the last (candles)'] === '60', rows) }
      check('no error on the page (reference)', !on.errors.length && !off.errors.length, [on.errors, off.errors]); await on.context.close(); await off.context.close();
    }
    const was = await open({ tf:'1h', list:[{ def:'dv_trap', params:{ big_pct:80, big_len:120 } }, { def:'dv_taker_futures', params:{ big_pct:85 } }] }), t = await settings(was.page, 'dv_trap'), k = await settings(was.page, 'dv_taker_futures');
    check('a layout saved before keeps its numbers', t.Percentile === '80' && t['Over the last (candles)'] === '120' && k.Percentile === '85' && k['Over the last (candles)'] === '100', [t, k]); await was.context.close();
  },
  async 'the contrast, and the usual names'() {
    /* UD1050 (the user 2026-12-30: "kenapa tidak ada opsi spt indikator lain terminal khsus stock"): beyond the line orange, all else grey, in every pane; the switch in the settings, off by default */
    const LIST = ['dv_cvd_futures', 'dv_cvd_spot', 'dv_open_interest', 'dv_funding', 'dv_liquidations', 'dv_long_short', 'dv_short_interest', 'dv_ls_top', 'dv_oi_flow', 'dv_trap', 'dv_taker_futures', 'dv_taker_spot', 'dv_strength', 'dv_absorption'], avg = { ref:'Average', ref_avg:20, big_len:60, plot:'Histogram' };
    const inks = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.ind-row.in-pane')].map(r => { const t = r.getBoundingClientRect().top + 6, x = [...document.querySelectorAll('#chart canvas')].find(c => { const q = c.getBoundingClientRect(); return q.width > 400 && t >= q.top && t < q.bottom }), d = x.getContext('2d').getImageData(0, 0, x.width, x.height).data, n = { orange:0, grey:0, sides:0 };
      for (let i = 0; i < d.length; i += 4) { const k = `${d[i]},${d[i + 1]},${d[i + 2]}`; if (d[i + 3] < 250) continue; if (k === '255,165,0') n.orange++; else if (k === '176,184,180') n.grey++; else if (['8,153,129', '242,54,69', '165,216,207', '248,180,186'].includes(k)) n.sides++ } return [r.dataset.def, n] })));
    await Promise.all([LIST.slice(0, 5), LIST.slice(5, 10), LIST.slice(10)].map(async (part, k) => { const { page, errors, context } = await open({ tf:'1h', height:1300, dpr:1, list:part.map(def => ({ def, params:{ ...avg, ref_color:true } })) }), n = await inks(page); await shoot(page, `contrast_${k}`);
      for (const def of part) check(`${def}: orange beyond its line, grey else, no colour of a side left`, n[def].orange > 20 && n[def].grey > 20 && !n[def].sides, n[def]); check('no error on the page (contrast)', !errors.length, errors); await context.close() }));
    const { page, errors, context } = await open({ tf:'1h', dpr:1, list:[{ def:'dv_strength', params:avg }, { def:'dv_oi_flow', params:{} }] }), off = await inks(page), cfg = async def => { await page.evaluate(k => document.querySelector(`.ind-row[data-def="${k}"] [data-act="cfg"]`).click(), def); await page.waitForTimeout(300) }, row = text => page.locator('.idlg-row', { hasText:text }).first();
    check('off by default: the colours as they were', !off.dv_strength.orange && off.dv_strength.sides > 100, off);
    await cfg('dv_strength'); check('the switch stands under the line it reads, off', await row('Contrast colour above the line').locator('input[type=checkbox],[role=switch]').first().evaluate(e => !(e.checked ?? e.getAttribute('aria-checked') === 'true'))); await row('Contrast colour above the line').locator('input[type=checkbox],[role=switch]').first().click({ force:true }); await page.waitForTimeout(300); await page.locator('.idlg').getByText('Ok', { exact:true }).click(); await page.waitForTimeout(400);
    const on = await inks(page); check('and paints at once', on.dv_strength.orange > 20 && on.dv_strength.grey > 20 && !on.dv_strength.sides, on);
    /* UD1051 (the user 2026-12-30: "maybe diganti namanya dengan istilah umum") */
    await page.mouse.move(5, 5); await page.waitForTimeout(200); const [was, now] = fold(madeUp('CRYPTO:BTC'), 3600).slice(-2); check('by the way of the price: one name', REAL || (await legends(page)).dv_oi_flow.includes(named(was, now)), [named(was, now), (await legends(page)).dv_oi_flow]);
    await cfg('dv_oi_flow'); await row('Read by').getByText('Aggressive side', { exact:true }).click(); await page.locator('.idlg').getByText('Ok', { exact:true }).click(); await page.mouse.move(5, 5); await page.waitForTimeout(400);
    check('by who was aggressive: all four, as before', REAL || (await legends(page)).dv_oi_flow.includes(flows(now)), [flows(now), (await legends(page)).dv_oi_flow]); check('no error on the page (names)', !errors.length, errors); await context.close();
  },
  async 'what is not measured yet, and a reading that stopped'() {
    /* check round 2026-12-30: a candle with no reference line yet was called "wajar" (A3-1-F1), and an open interest of hours ago stood as today's (B3-1) */
    const colours = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.ind-row.in-pane')].map(r => { const t = r.getBoundingClientRect(), k = [...document.querySelectorAll('.ind-keys-box:not([hidden])')].find(b => { const q = b.getBoundingClientRect(); return q.top >= t.top && q.top < t.top + 260 }); return [r.dataset.def, k ? k.innerText.replace(/[\s×]+/g, ' ').trim() : ''] })));
    const LIST = [{ def:'dv_liquidations', params:{} }, { def:'dv_funding', params:{ ref_color:true } }, { def:'dv_open_interest', params:{} }, { def:'dv_oi_flow', params:{} }], w = await open({ tf:'W', list:LIST }), k = await colours(w.page), l = await legends(w.page); await shoot(w.page, 'unmeasured');
    check('a weekly chart: no candle is called usual or unusual, and the legend says why', !/wajar|luar biasa/i.test(k.dv_liquidations + k.dv_funding) && /belum terukur/i.test(k.dv_liquidations) && /belum terukur/i.test(k.dv_funding), k);
    check('the candle says how many it needs', /not measured yet: the reference line needs 300 candles \(\d+ so far\)/.test(l.dv_liquidations) && /not measured yet/.test(l.dv_funding), l); check('no error on the page (unmeasured)', !w.errors.length, w.errors); await w.context.close();
    const h = await open({ tf:'1h', list:LIST }), at = async () => (await colours(h.page)).dv_liquidations, now = await at(); check('a measured stretch says "wajar" alone', /wajar/.test(now) && !/belum/.test(now), now);
    await h.page.evaluate(() => new Promise(r => requestAnimationFrame(r))); await h.page.mouse.move(500, 300); for (let i = 0; i < 14; i++) { await h.page.mouse.wheel(0, 900); await h.page.waitForTimeout(40) } await h.page.waitForTimeout(600); const wide = await at(); check('and once the candles before its line are in view, both', /wajar atau belum terukur/.test(wide), wide); check('no error on the page (measured)', !h.errors.length, h.errors); await h.context.close();
    if (REAL) return; const rows = madeUp('CRYPTO:BTC'), from = rows.at(-1)[0] - 40 * 300; state.extra = rows.filter(r => r[0] > from).map(r => r.map((v, i) => i === 6 ? null : v)); const q = await open({ tf:'D', list:LIST }), d = await legends(q.page); state.extra = [];
    const time = new Date((from + 300) * 1000).toISOString().slice(11, 16); check('open interest that stopped coming is not today\'s, and since when is said', d.dv_open_interest.includes(`Open interest stopped coming at ${time} UTC`) && d.dv_oi_flow.includes('stopped coming') && !/buildup \d|covering \d|unwinding \d/.test(d.dv_oi_flow), d); check('no error on the page (stopped)', !q.errors.length, q.errors); await shoot(q.page, 'stopped'); await q.context.close();
  },
  async 'two charts under one line, a service that falls silent, and no figure under a button'() {
    /* check round 2026-12-30, area 3. A3-3 (the user: "tanggal 12 tapi di displaynya angka tanggal 13"): with Crosshair sync the line stood on one day in the other chart and its figures were of the newest */
    const LIST = ['dv_oi_flow', 'dv_trap', 'dv_cvd_futures', 'dv_long_short'].map(def => ({ def, params:{} })), days = fold(madeUp('CRYPTO:BTC'), DAY), spot = page => page.evaluate(() => { const c = [...document.querySelectorAll('#chart canvas')].map(x => x.getBoundingClientRect()).filter(r => r.width > 150 && r.height > 60).sort((a, b) => b.height - a.height)[0], r = window.__terminalLive?.range?.() ?? null; return { l:c.left, t:c.top, w:c.width, r } });
    { const w = await open({ tf:'1h', width:1900, height:1000, list:LIST, keep:{ 'ml.grid':JSON.stringify({ a:'2h', active:0, max:false, cells:{ 1:{ s:'CRYPTO:BTC' } }, sizes:{}, sync:{ symbol:false, interval:false, crosshair:true, time:false, range:false } }), 'mc.1.ml.tf':'D', 'mc.1.ml.symbol':'CRYPTO:BTC', 'mc.1.ml.ind.v1':JSON.stringify(LIST), 'mc.1.ml.stats.collapsed':'1' } });
      await w.page.waitForTimeout(2500); const f = w.page.frames().find(x => x !== w.page.mainFrame()), g = await spot(w.page), seen = [], told = () => f.evaluate(() => { const q = s => document.querySelector(s)?.innerText.replace(/\s+/g, ' ').trim() ?? ''; return { date:/\d{1,2} \w{3} \d{4}/.exec(q('.chart-legend'))?.[0], cvd:q('.ind-row[data-def="dv_cvd_futures"]') } });
      const wanted = t => days.find(d => new Date(d[0] * 1000).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric', timeZone:'UTC' }).replace('Sept', 'Sep') === t.date?.padStart(11, '0'));
      for (const x of [.1, .35, .6, .85]) { await w.page.mouse.move(g.l + g.w * x, g.t + 200, { steps:4 }); await w.page.waitForTimeout(350); const own = await w.page.evaluate(() => /\d{1,2} \w{3} \d{4}/.exec(document.querySelector('.chart-legend').innerText)?.[0]), t = await told(), d = wanted(t); seen.push([own, t, d && figures(d[2])]) }
      check('the other chart says the figures of the day the line stands on', seen.every(([own, t, v]) => t.date === own && v && t.cvd.includes(v)) && new Set(seen.map(x => x[0])).size > 1, seen); await shoot(w.page, 'sync');
      await w.page.mouse.move(g.l + g.w / 2, 5); await w.page.waitForTimeout(400); const back = await told(); check('and the newest again when the line goes', wanted(back) === days.at(-1), back); check('no error on the page (two charts)', !w.errors.length, w.errors); await w.context.close(); }
    /* A3-2, A3-10: nothing is sent, so nothing was told */
    { const w = await open({ tf:'1h', height:1100, list:['dv_entry', 'dv_inventory', 'dv_cvd_futures', 'dv_open_interest'].map(def => ({ def, params:{} })) }), say = () => w.page.evaluate(() => [...document.querySelectorAll('.ind-box:not([hidden]),.ind-row')].filter(e => /^dv_/.test(e.dataset.def || '')).map(e => [e.dataset.def, /live figures are late/i.test(e.innerText)]).filter(([, l], i, a) => l || !a.some(([d, x], j) => j !== i && d === a[i][0] && x)));
      const before = await say(); state.silent = Math.floor(Date.now() / 1000); await w.page.evaluate(() => { const real = Date.now.bind(Date); Date.now = () => real() + 400_000 }); await w.page.waitForTimeout(11_500); const after = await say(); state.silent = null; await shoot(w.page, 'late');
      check('a silent service: the boxes and the panes say it, with nobody touching the page', !before.some(x => x[1]) && after.length === 4 && after.every(x => x[1]), [before, after]); check('no error on the page (silent)', !w.errors.length, w.errors); await w.context.close(); }
    /* A3-1: what the button covers of an axis: nothing that is written there */
    await Promise.all([[1440, 900], [1152, 800], [1920, 1000]].map(async ([width, height]) => { const w = await open({ tf:'1h', width, height, list:['dv_cvd_futures', 'dv_open_interest', 'dv_trap', 'dv_absorption', 'dv_liquidations', 'dv_taker_futures'].map(def => ({ def, params:{} })) }); await w.page.waitForTimeout(700);
      const under = await w.page.evaluate(() => { const out = []; for (const b of document.querySelectorAll('.ind-fold')) { const q = b.getBoundingClientRect(); for (const c of document.querySelectorAll('#chart canvas')) { const r = c.getBoundingClientRect(); if (r.width > 140 || r.width < 40 || q.top >= r.bottom || q.bottom <= r.top || q.left >= r.right || q.right <= r.left) continue; const k = c.width / r.width, x = Math.max(0, Math.round((q.left - r.left) * k)), y = Math.max(0, Math.round((q.top - r.top) * k)), d = c.getContext('2d').getImageData(x, y, Math.min(c.width - x, Math.round(q.width * k)), Math.min(c.height - y, Math.round(q.height * k))).data; let ink = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40 && d[i] + d[i + 1] + d[i + 2] < 720) ink++; if (ink > 4) out.push([b.getAttribute('aria-label'), ink]) } } return out });
      check(`${width}: no figure on an axis stands under a pane's button`, !under.length, under); check(`no error on the page (${width})`, !w.errors.length, w.errors); await shoot(w.page, `button_${width}`); await w.context.close() }));
  },
  async 'what built up since a candle'() {
    /* UD1040 (the user 2026-12-29: "loaders versi yang sama, tapi bentuknya timeline, seperti broker inventory", "ok, buat yang overlay juga") */
    const rows = fold(madeUp('CRYPTO:BTC'), 3600), { page, errors, context } = await open({ tf:'1h', list:COUNTS.map(def => ({ def, params:{} })), dpr:OUT ? 2 : 1 }); await page.waitForTimeout(700);
    const box = () => page.evaluate(() => { const b = document.querySelector('.ind-box[data-def="dv_inventory_price"]'); return !b || b.hidden ? null : { when:b.querySelector('.ldb-when').textContent, rows:Object.fromEntries([...b.querySelectorAll('tr[data-hl]')].map(t => [t.dataset.hl, { cells:[...t.cells].slice(1).map(c => c.textContent), cls:t.className }])) } });
    const time = t => { const m = /(\d+) (\w{3})(?: (\d{4}))?(?: (\d\d):(\d\d))?/.exec(t); return Date.UTC(+(m[3] ?? 2026), 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[2]) / 3, +m[1], +(m[4] ?? 0), +(m[5] ?? 0)) / 1000 };
    /** the four nets from `a` on, each hour's coins at its own price, before `b` */
    const nets = (a, b = Infinity) => { const v = rows.filter(r => r[0] >= a && r[0] < b), sum = f => v.reduce((t, r) => t + f(r), 0), first = rows.indexOf(v[0]); return { Longs:sum(r => (r[14] - r[16]) * r[1]), Shorts:sum(r => (r[15] - r[17]) * r[1]), 'Open interest':v.reduce((t, r, i) => t + (r[6] - rows[first + i - 1][6]) * r[1], 0), Spot:sum(r => r[5]) } };
    const near = (text, v) => { const n = parseFloat(text.replace(/[,+]/g, '').replace('−', '-')) * ({ K:1e3, M:1e6, B:1e9 }[text.at(-1)] ?? 1); return Math.abs(n - v) <= Math.max(1, Math.abs(v) * .006) }, same = (b, want) => b && Object.entries(want).every(([k, v]) => near(b.rows[k].cells[0], v));
    const a = await box(); check('the box counts from the first candle in view, as computed here', same(a, nets(time(a.when))), [a, nets(time(a.when))]); await shoot(page, 'inventory');
    const l = await legends(page); check('its pane says the same, since when, and that the split is an estimate', l.dv_inventory.includes(`Longs ${a.rows.Longs.cells[0]}`) && l.dv_inventory.includes(a.when) && /longs and shorts are estimates/.test(l.dv_inventory), [a, l.dv_inventory]);
    const axis = await page.evaluate(() => [...document.querySelectorAll('#chart canvas')].map(c => c.getBoundingClientRect()).filter(r => r.width > 40 && r.width < 140 && r.left > innerWidth / 2 && r.height > 200).length); check('the lines on the price have the right axis', axis > 0, axis);
    const c = await page.evaluate(() => { const r = [...document.querySelectorAll('#chart canvas')].find(x => x.getBoundingClientRect().width > 400).getBoundingClientRect(); return [r.left, r.top, r.width, r.height] }); await page.mouse.move(c[0] + 200, c[1] + c[3] * .8); await page.mouse.down(); await page.mouse.move(c[0] + 420, c[1] + c[3] * .8, { steps:12 }); await page.waitForTimeout(120); await page.mouse.up(); await page.waitForTimeout(1200);
    const moved = await box(); check('the chart moved: the count starts at its new first candle', moved.when !== a.when && time(moved.when) < time(a.when) && same(moved, nets(time(moved.when))), [a.when, moved]);
    await page.keyboard.press('Alt+KeyB'); const area = await page.locator('.rs-layer').boundingBox(); await page.mouse.move(area.x + area.width * .3, 420); await page.mouse.down(); await page.mouse.move(area.x + area.width * .5, 420, { steps:8 }); await page.mouse.up(); await page.waitForTimeout(900);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ml.ind.v1')).map(x => [x.def, x.params?.start, x.params?.end])), of = saved.filter(x => /inventory/.test(x[0])), b = await box(); check('Alt+B sets the period of both, and adds no Loaders', of.length === 2 && of.every(x => /^\d{4}/.test(x[1]) && x[1] === of[0][1]) && !saved.some(x => x[0] === 'dv_entry'), saved);
    const at = s => Date.parse(s.replace(' ', 'T') + ':00Z') / 1000; check('and the count is that period\'s, to its last candle', same(b, nets(at(of[0][1]), at(of[0][2]))), [b, nets(at(of[0][1]), at(of[0][2]))]); await shoot(page, 'inventory_period');
    await page.click('.ind-box [data-param="until"][data-v="latest"]'); await page.waitForTimeout(500); check('or goes on to the newest', same(await box(), nets(at(of[0][1]))), await box());
    const ink = () => page.evaluate(() => { let n = 0; const x = [...document.querySelectorAll('#chart canvas')].find(c => c.width > 400), d = x.getContext('2d').getImageData(0, 0, x.width, x.height).data; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 52) + Math.abs(d[i + 1] - 72) + Math.abs(d[i + 2] - 156) < 8) n++; return n });
    const full = await ink(); await page.click('.ind-box [data-param="shortOn"]'); await page.waitForTimeout(500); check('the eye takes the shorts off the price chart, their row stays', full > 200 && await ink() < full * .1 && /ldb-dim/.test((await box()).rows.Shorts.cls), [full, await ink()]); await page.click('.ind-box [data-param="shortOn"]'); await page.waitForTimeout(400);
    await page.click('.ind-box tr[data-hl="Longs"] td:nth-child(2)'); await page.waitForTimeout(500); const faded = await ink(); check('a click on a row highlights its line', faded < full * .4 && /ldb-hl/.test((await box()).rows.Longs.cls), [full, faded]); await page.keyboard.press('Escape');
    await page.locator('.ind-box select[data-param="unit"]').selectOption('Coins'); await page.waitForTimeout(500); { const v = rows.filter(r => r[0] >= at(of[0][1])), x = v.reduce((t, r) => t + r[14] - r[16], 0); check('in coins', near((await box()).rows.Longs.cells[0], x), [x, await box()]);
      /* the period that was picked, not the candles it lies in; and 24 hours, not the day begun (audit of 2026-12-29, ERRORS M1692) */
      const day = rows.slice(-24).reduce((t, r) => t + r[14] - r[16], 0), one = await box();
      for (const tf of ['15m', '4h', 'D', 'W', 'M']) { await setTf(page, tf); await page.waitForTimeout(600); const b2 = await box(), t = await legends(page); check(`${tf}: the same period, the same figures, the same last 24 hours`, b2 && b2.when === one.when && near(b2.rows.Longs.cells[0], x) && near(b2.rows.Longs.cells[1], day) && /estimates/.test(t.dv_inventory), [x, day, one, b2, t.dv_inventory]) } }
    await pick(page, 'TRXUSDT'); await page.waitForTimeout(700); check('a coin without spot says so and still counts its futures', /No Binance spot pair for this coin/.test((await legends(page)).dv_inventory), (await legends(page)).dv_inventory);
    check('no error on the page (inventory)', !errors.length, errors); await context.close();
    const small = await open({ tf:'1h', width:390, height:844, list:COUNTS.map(def => ({ def, params:{} })) }); await shoot(small.page, 'inventory_phone'); check('a phone: no sideways scroll, no error', await small.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && !small.errors.length, small.errors); await small.context.close();
  },
  async 'a moving price under the pointer'() {
    /* UD1044 (the user 2026-12-29: "Lagi hover nih kiri kanan, ada harga update, kayak nge-freeze sedikit dan tidak smooth"; ERRORS M1703). The price moves every second and the contract's figures with it, while the pointer
       goes to and fro: no frame waits long, and what was given point by point is, pixel by pixel, what a page opened now draws from nothing */
    const NOW = ASSET_END + 14 * 3600 + 130, LEN = { ...ASSET_TIMEFRAMES, D:DAY }, TFS = Object.keys(LEN), T = 'CRYPTO:BTC', feed = s.live, rows = s.shelf.rows(T, '5m').filter(r => r[0] >= ASSET_END - 2 * DAY).map(r => [...r]), kept = state.extra; let seq = 1_798_207_000_000_000;
    for (let b = ASSET_END, k = 0, c = rows.at(-1)[4]; b <= NOW; b += 300, k++) { const o = c; c += ((k * 7919) % 5 - 2) * 10; rows.push([b, o, Math.max(o, c) + 10, Math.min(o, c) - 10, c, 10 + k % 7]) }
    const bar = (tf, b) => { const p = rows.filter(r => r[0] >= b && r[0] < b + LEN[tf]); return { tf, t:T, b, o:p[0][1], h:Math.max(...p.map(r => r[2])), l:Math.min(...p.map(r => r[3])), c:p.at(-1)[4], v:p.reduce((n, r) => n + r[5], 0), st:rows.at(-1)[0] >= b + LEN[tf] ? 'closed' : 'live', seq:seq++, p:b - LEN[tf], e:b + LEN[tf] } };
    feed.on = true; feed.bars = TFS.flatMap(tf => [...new Set(rows.map(r => r[0] - r[0] % LEN[tf]))].map(b => bar(tf, b)));
    const last = madeUp(T).at(-1); state.extra = rows.filter(r => r[0] >= ASSET_END).map((r, i) => { const f = r[5] * .2 * Math.sin(i), q = last.slice(0, 14); q[0] = r[0]; q[1] = r[4]; q[2] = f; q[3] = f * r[4]; q[4] = f / 3; q[5] = f * r[4] / 3; q[6] = 5e4 + 30 * i; return q });
    const trade = k => { const r = rows.at(-1), q = state.extra.at(-1); r[4] = +(r[4] + (k % 2 ? 47 : -36)).toFixed(2); r[2] = Math.max(r[2], r[4]); r[3] = Math.min(r[3], r[4]); r[5]++; feed.push(TFS.map(tf => bar(tf, r[0] - r[0] % LEN[tf]))); q[1] = r[4]; q[2] += k % 3 - 1; q[6] += k % 2 ? 3 : -2 };
    try {
      for (const [name, defs] of [['price', ['ema', 'bollinger', 'rsi', 'macd', 'supertrend', 'alpha_volatile']], ['futures', ['dv_oi_flow', 'dv_trap', 'dv_cvd_futures', 'dv_entry', 'dv_inventory', 'dv_strength']]]) {
        const { page, errors, context } = await open({ tf:'5m', list:defs.map(def => ({ def, params:{} })), now:NOW }), at = await page.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return [r.left + 160, r.top + 200, r.width - 340] });
        check(`${name}: all are on the live chart`, await page.evaluate(() => document.querySelectorAll('.ind-row').length) === 7 && await page.evaluate(() => /Live · updated/.test(document.querySelector('.tf-note.live-note')?.textContent)));
        const f = await pointerWhileFiguresMove(page, { x:at[0], y:at[1], width:at[2], height:0 }, trade); console.log(`     ${name}: ${f.frames} frames, nine in ten within ${f.nineInTen} ms, the longest ${f.longest} ms`);
        check(`${name}: no frame waits (before: 40 to 60 over 33 ms, 20 over 100 ms, one of 750)`, !heldUp(f), f);
        /* the picture: this page after its last figures came, and one opened now with the same */
        const plot = async p => { await p.mouse.move(5, 5); await p.waitForTimeout(700); return p.evaluate(() => { for (const e of document.querySelectorAll('.ind-box, .tf-notes')) e.style.visibility = 'hidden'; const cs = [...document.querySelectorAll('#chart canvas')].filter(c => c.width > 600 && c.height > 40).filter((c, i) => i % 2 === 0); return cs.map(c => c.toDataURL()) }) };
        await page.waitForTimeout(11_500); const mine = await plot(page), legend = await legends(page); await shoot(page, `moving_${name}`); await context.close();
        const fresh = await open({ tf:'5m', list:defs.map(def => ({ def, params:{} })), now:NOW }), theirs = await plot(fresh.page), words = await legends(fresh.page); await shoot(fresh.page, `moving_${name}_fresh`);
        const far = await fresh.page.evaluate(async ([a, b]) => { const px = async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height) };
          return Promise.all(a.map(async (u, k) => { const [p, q] = [await px(u), await px(b[k])]; if (p.width !== q.width || p.height !== q.height) return `${p.width}x${p.height} ${q.width}x${q.height}`; let n = 0; for (let i = 0; i < p.data.length; i += 4) if (Math.abs(p.data[i] - q.data[i]) + Math.abs(p.data[i + 1] - q.data[i + 1]) + Math.abs(p.data[i + 2] - q.data[i + 2]) > 24) n++; return n })) }, [mine, theirs]);
        check(`${name}: every pane as a page opened now draws it`, mine.length === theirs.length && mine.length > 3 && far.every(n => typeof n === 'number' && n <= 40), far); check(`${name}: and every legend`, JSON.stringify(legend) === JSON.stringify(words), [legend, words]);
        check(`${name}: no error on the page`, !errors.length && !fresh.errors.length, errors); await fresh.context.close();
      }
    } finally { feed.on = false; state.extra = kept }
  },
  async 'settings and widths'() {
    const FEW = IND.slice(0, 4).map(def => ({ def, params:{} })), { page, context } = await open({ dpr:2, list:FEW }); await page.evaluate(() => document.querySelector('.ind-row[data-def="dv_open_interest"] [data-act="cfg"]').click()); await page.waitForTimeout(500); await shoot(page, 'settings');
    await page.getByText('Style', { exact:true }).first().click(); await page.waitForTimeout(300); await shoot(page, 'style');
    const rows = await page.evaluate(() => [...document.querySelectorAll('.idlg-row')].filter(r => r.getClientRects().length).map(r => [r.querySelector('.idlg-lab,label,span')?.innerText.trim(), r.querySelector('input[type=checkbox]')?.checked ?? null, [...r.querySelectorAll('.idlg-cbtn')].map(b => b.style.getPropertyValue('--c').trim())]));
    const row = n => rows.find(r => r[0] === n);
    check('the line opens black and the fill off (the user 2026-12-27)', row('Average line')?.[1] === true && row('Average line')[2].join() === '#000000' && !row('Lower line') && row('Background fill')?.[1] === false, rows);
    await page.getByText('Inputs', { exact:true }).first().click(); await page.waitForTimeout(200);
    /* bars from the lowest in view: a coin's open interest from 0 is a wall of equal bars (seen 2026-12-27) */
    const tall = () => page.evaluate(() => { const c = document.querySelector('.ind-row[data-def="dv_open_interest"]').getBoundingClientRect(), all = [...document.querySelectorAll('#chart canvas')].filter(x => { const b = x.getBoundingClientRect(); return b.width > 400 && b.top <= c.top + 4 && b.bottom >= c.bottom + 20 });
      const x = all[0], g = x.getContext('2d'), k = x.width / x.getBoundingClientRect().width, tops = []; for (let i = Math.round(x.width * .45); i < x.width * .95; i += Math.round(7 * k)) { const d = g.getImageData(i, 0, 1, x.height).data; let t = -1; for (let y = 0; y < x.height; y++) { const [r, q, b, a] = d.slice(y * 4, y * 4 + 4); if (a > 200 && (r === 8 && q === 153 && b === 129 || r === 176 && q === 184 && b === 180)) { t = y; break } } if (t >= 0) tops.push(t / k) } return tops });
    const tops = await tall(); check('its bars rise and fall in the view', tops.length > 20 && Math.max(...tops) - Math.min(...tops) > 12, [tops.length, Math.min(...tops), Math.max(...tops)]);
    await page.getByText('Change %', { exact:true }).first().click(); await page.waitForTimeout(400); check('a choice is drawn at once', /change over 12 candles/.test((await legends(page)).dv_open_interest), await legends(page)); await context.close();
    for (const [width, height] of [[390, 844], [1152, 800], [1440, 1000]]) { const w = await open({ width, height, dpr:2 }); await shoot(w.page, `w${width}`);
      check(`${width} px: no sideways scroll`, await w.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && !w.errors.length, w.errors); await w.context.close() }
  },
};
const only = process.env.PATHS?.split(',').map(Number);
const run = Object.entries(paths).filter((_, i) => !only || only.includes(i));
for (const [name, path] of run) { console.log(`-- ${name}`); try { await path() } catch (e) { check(name, false, e.message.slice(0, 400)) } }
await browser.close(); s.close(); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
