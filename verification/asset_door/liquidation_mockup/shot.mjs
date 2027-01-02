/* EXEC-ASSET-DERIVATIVES: the indicators of a coin's perpetual contract (DV01-DV21), and the share's Exhaustion, Breakout Quality and Absorption (FL901-FL903), on the built lab Terminal, over the stand-in of serve.mjs. The
   contract's figures are made up here from the stand-in's own candles, in the shapes of apps/asset-publisher/derivatives.py and of edge-bff's GET
   /api/v1/live/derivatives, so a figure on the page can be compared with the one it was made from.
     node derivatives_check.mjs [folder for pictures]
   Build first: cd apps/edge-bff/terminal && npm run build (EDGE_STATIC=<folder with terminal-app and terminal-app-lab>: a build that stands elsewhere). DERIV_STORE=<file> with LOOK_DATA=<folder>: real rows instead (a picture beside the mock-up; never in Git). */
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

const STATIC = process.env.EDGE_STATIC || fileURLToPath(new URL('../../../apps/edge-bff/static/', import.meta.url)), build = mkdtempSync(join(tmpdir(), 'deriv-')), OUT = process.argv[2];
cpSync(join(STATIC, 'terminal-app'), build, { recursive:true }); cpSync(join(STATIC, 'terminal-app-lab'), join(build, 'lab'), { recursive:true }); cpSync(join(STATIC, 'terminal-app-lab', 'index.html'), join(build, 'index.html'));
process.env.TERMINAL_BUILD = build; if (OUT) mkdirSync(OUT, { recursive:true });
const { serve } = await import('./serve.mjs');
const { chromium } = createRequire(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js'))('playwright');
const REAL = process.env.DERIV_STORE ? JSON.parse(readFileSync(process.env.DERIV_STORE, 'utf8')) : null;
const DATA = process.env.LOOK_DATA || mkdtempSync(join(tmpdir(), 'deriv-data-'));
if (!process.env.LOOK_DATA) for (const [k, name] of ['px_BBRI', 'px_IHSG'].entries()) { const rows = []; for (let t = Date.UTC(2025, 0, 2), i = 0; t < Date.UTC(2026, 11, 24); t += 864e5) if (new Date(t).getUTCDay() % 6) { const c = 4000 + 3000 * k + 50 * Math.round(8 * Math.sin(i++ / 20)); rows.push([new Date(t).toISOString().slice(0, 10), c, c + 50, c - 50, c, 1e8]) } writeFileSync(join(DATA, `${name}.json`), JSON.stringify({ rows })) }
/* a share's flow, made up: the net of the aggressive buying leads the price by a quarter of its swing and is large on some days that hardly moved it; seven brokers, every buy with its seller (the Domestic side of a broker is the other side of the next one's Foreign, so none nets to zero by itself) */
if (!process.env.LOOK_DATA) { const px = JSON.parse(readFileSync(join(DATA, 'px_BBRI.json'), 'utf8')), days = px.rows ?? px, CODES = ['AK', 'BK', 'CC', 'YP', 'ZP', 'XL', 'OD'], put = (n, rows) => writeFileSync(join(DATA, n), JSON.stringify(px.rows ? { rows } : rows)); let k = 7; const rnd = () => (k = k * 16807 % 2147483647) / 2147483647;
  put('tfd_BBRI.json', days.map(([d], i) => { const net = Math.round(3e10 * Math.cos(i / 20) + 1.5e10 * (rnd() - .5) + (i % 23 ? 0 : 9e10 * Math.sign(Math.sin(i / 20)))); return [d, 2e11 + net / 2, 2e11 - net / 2, 5e5, 5e5, 900, 900] }));
  put('bk_BBRI.json', days.flatMap(([d, , , , c], i) => CODES.flatMap((b, j) => ['Foreign', 'Domestic'].map((v, m) => { const net = Math.round(2e10 * Math.cos(i / 20 + (j + m) % CODES.length) * (m ? -1 : 1)), buy = 4e10 + net / 2, sell = 4e10 - net / 2; return [d, b, v, 'Regular', buy, sell, buy / (100 * c), sell / (100 * c)] })))) }
/* a second share whose price wanders and closes anywhere in its day (BBRI's never closes beyond a high of the days before): where breakouts are looked for */
if (!process.env.LOOK_DATA) { const read = n => JSON.parse(readFileSync(join(DATA, n), 'utf8')), days = read('px_BBRI.json').rows; let k = 11, c = 9000; const rnd = () => (k = k * 16807 % 2147483647) / 2147483647, tick = v => 25 * Math.round(v / 25);
  const rows = days.map(([d], i) => { const o = c; c = tick(c * (1 + .009 * Math.sin(i / 14) + .022 * (rnd() - .5))); return [d, o, Math.max(o, c) + tick(60 * rnd()), Math.min(o, c) - tick(60 * rnd()), c, Math.round(1e8 * (.5 + rnd()))] }); writeFileSync(join(DATA, 'px_BBCA.json'), JSON.stringify({ rows }));
  writeFileSync(join(DATA, 'tfd_BBCA.json'), JSON.stringify({ rows:read('tfd_BBRI.json').rows.map((r, i) => { const net = 8e12 * (rows[i][4] / rows[i][1] - 1) + 6e10 * (rnd() - .5); return [r[0], 3e11 + net / 2, 3e11 - net / 2, ...r.slice(3)] }) })); const at = new Map(rows.map(r => [r[0], r[4]])); writeFileSync(join(DATA, 'bk_BBCA.json'), JSON.stringify({ rows:read('bk_BBRI.json').rows.map(r => [...r.slice(0, 6), r[4] / (100 * at.get(r[0])), r[5] / (100 * at.get(r[0]))]) })) }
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
const CONTRACT = { 'CRYPTO:BTC':true, 'CRYPTO:PEPE':true, 'CRYPTO:HYPE':true, 'CRYPTO:TRX':false };      // TRX: a contract without a Binance spot pair; every other coin has none
const asks = { files:0, live:0, since:[] }, state = { fail:false, extra:[], silent:null };

const browser = await chromium.launch(), IND = ['dv_cvd_futures', 'dv_cvd_spot', 'dv_open_interest', 'dv_funding', 'dv_liquidations', 'dv_long_short', 'dv_short_interest', 'dv_ls_zscore', 'dv_ls_top', 'dv_oi_flow', 'dv_trap', 'dv_taker_futures', 'dv_taker_spot', 'dv_strength', 'dv_absorption', 'dv_exhaustion', 'dv_breakout'], PRICE = ['dv_entry', 'dv_bubbles'], COUNTS = ['dv_inventory', 'dv_inventory_price'];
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

import { readFileSync as rf } from 'node:fs';
const END = +rf('/tmp/claude-0/s/880491391793/scratchpad/liq/end.txt', 'utf8'), jobs = (process.env.JOBS || 'a').split(',');
const J = { zones:{ tf:'1h', p:{ view:'zones' } }, profile:{ tf:'1h', p:{ view:'profile' } }, heatmap:{ tf:'1h', p:{ view:'heatmap' } } };
for (const j of jobs) { const [code, view, tf = '1h', w = '1440', extra = ''] = j.split(':'), W = +w, touch = W < 500;
  const { page, errors, context } = await open({ ticker:`CRYPTO:${code}`, tf, list:[{ def:'dv_liq_levels', params:{ view, ...(extra === 'lev10' ? { lev:['10', '25', '50', '100'] } : {}) } }], width:W, height:touch ? 800 : 860, dpr:touch ? 3 : 2, touch, now:END - 1 });
  if (extra === 'set' || extra === 'info') { await page.evaluate(() => document.querySelector('.ind-row[data-def="dv_liq_levels"] [data-act="cfg"]').click()); await page.waitForTimeout(700); if (extra === 'info') { await page.evaluate(() => document.querySelector('.idlg-mean-tog')?.click()); await page.waitForTimeout(400) } }
  if (extra === 'tip') { const box = await page.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return [r.x, r.y, r.width, r.height] }); await page.mouse.move(box[0] + box[2] * .83, box[1] + box[3] * .275); await page.waitForTimeout(600) }
  console.log(j, JSON.stringify(await legends(page)), errors.slice(0, 3)); await shoot(page, `${code}_${view}_${tf}_${w}${extra}`); await context.close() }
await browser.close(); s.close(); process.exit(0);
