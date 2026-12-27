/* EXEC-ASSET-DERIVATIVES: the indicators of a coin's perpetual contract (DV01-DV10) on the built lab Terminal, over the stand-in of serve.mjs. The
   contract's figures are made up here from the stand-in's own candles, in the shapes of apps/asset-publisher/derivatives.py and of edge-bff's GET
   /api/v1/live/derivatives, so a figure on the page can be compared with the one it was made from.
     node derivatives_check.mjs [folder for pictures]
   Build first: cd apps/edge-bff/terminal && npm run build. DERIV_STORE=<file> with LOOK_DATA=<folder>: real rows instead (a picture beside the mock-up; never in Git). */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const STATIC = fileURLToPath(new URL('../../../apps/edge-bff/static/', import.meta.url)), build = mkdtempSync(join(tmpdir(), 'deriv-')), OUT = process.argv[2];
cpSync(join(STATIC, 'terminal-app'), build, { recursive:true }); cpSync(join(STATIC, 'terminal-app-lab'), join(build, 'lab'), { recursive:true }); cpSync(join(STATIC, 'terminal-app-lab', 'index.html'), join(build, 'index.html'));
process.env.TERMINAL_BUILD = build; if (OUT) mkdirSync(OUT, { recursive:true });
const { serve } = await import('./serve.mjs');
const { chromium } = createRequire(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js'))('playwright');
const REAL = process.env.DERIV_STORE ? JSON.parse(readFileSync(process.env.DERIV_STORE, 'utf8')) : null;
const DATA = process.env.LOOK_DATA || mkdtempSync(join(tmpdir(), 'deriv-data-'));
if (!process.env.LOOK_DATA) for (const [k, name] of ['px_BBRI', 'px_IHSG'].entries()) { const rows = []; for (let t = Date.UTC(2025, 0, 2), i = 0; t < Date.UTC(2026, 11, 24); t += 864e5) if (new Date(t).getUTCDay() % 6) { const c = 4000 + 3000 * k + 50 * Math.round(8 * Math.sin(i++ / 20)); rows.push([new Date(t).toISOString().slice(0, 10), c, c + 50, c - 50, c, 1e8]) } writeFileSync(join(DATA, `${name}.json`), JSON.stringify({ rows })) }
const s = await serve(DATA, 'BBRI'); s.shelf.on = true;

const STEP = { '5m':300, '15m':900, '30m':1800, '1h':3600, '4h':14400, '1D':86400 }, DAY = 86400, COLUMNS = ['t', 'c', 'f', 'fu', 's', 'su', 'oi', 'ls', 'fr', 'lo', 'sh', 'tp', 'xl', 'xs', 'yl', 'ys'], LIVE = 11;
/* one row a candle, [t, ...]: the readings are each candle's own number, the sums come out of the candle's volume */
const wave = (i, n) => Math.sin(i / n), five = {};
/* who opened and who closed, by the rule of apps/asset-publisher/derivatives.py: open interest up or down while buyers or sellers hit; nothing before the first candle */
const parted = rows => rows.map((r, i) => { const m = i && r[6] != null && rows[i - 1][6] != null && r[0] - rows[i - 1][0] === 300 ? r[6] - rows[i - 1][6] : null, k = m > 0 ? (r[2] > 0 ? 0 : 1) : r[2] < 0 ? 2 : 3; return [...r.slice(0, 12), ...[0, 1, 2, 3].map(j => m === null ? null : j === k ? Math.abs(m) : 0)] });
const madeUp = (code, of = '5m') => five[code + of] ||= parted(REAL ? (REAL[code.split(':')[1]]?.[of] || []).map(([t, c, v, b, sv, sb, oi, ls, fr, lo, sh, tp = null]) => { const net = (x, y) => x == null || y == null ? null : 2 * x - y, f = net(b, v), sp = net(sb, sv); return [t, c, f, f === null ? null : f * c, sp, sp === null ? null : sp * c, oi, ls, fr, lo, sh, tp] })
  : s.shelf.rows(code, '5m').map((r, i) => { const [t, , , , c, v] = r, f = v * (.3 * wave(i, 40) + .2 * wave(i, 7)); return [t, c, f, f * c, f / 3, f * c / 3, 5e4 + 900 * wave(i, 300) + 60 * wave(i, 11), 1.4 + .3 * wave(i, 200) + .02 * wave(i, 5), 1e-4 * wave(i, 500), i % 37 ? 0 : v / 9, i % 29 ? 0 : v / 7, 1.8 + .2 * wave(i, 260)] }));
const READING = new Set([1, 6, 7, 8, 11]);
const fold = (rows, step) => { const out = []; for (const r of rows) { const t = r[0] - r[0] % step, last = out.at(-1);
  if (last?.[0] === t) for (let k = 1; k < r.length; k++) { if (r[k] !== null) last[k] = READING.has(k) ? r[k] : (last[k] ?? 0) + r[k] } else out.push([t, ...r.slice(1)]) } return out };
const paidOf = rows => { const at = rows.filter(r => r[0] % 28800 === 0); return { t:at.map(r => r[0]), rate:at.map(r => r[8] ?? 0) } };
const gz = doc => gzipSync(Buffer.from(JSON.stringify(doc))), sha = b => createHash('sha256').update(b).digest('hex');
const CONTRACT = { 'CRYPTO:BTC':true, 'CRYPTO:PEPE':true, 'CRYPTO:TRX':false };      // TRX: a contract without a Binance spot pair; every other coin has none
const asks = { files:0, live:0, since:[] }, state = { fail:false, extra:[] };

const browser = await chromium.launch(), IND = ['dv_cvd_futures', 'dv_cvd_spot', 'dv_open_interest', 'dv_funding', 'dv_liquidations', 'dv_long_short', 'dv_short_interest', 'dv_ls_zscore', 'dv_ls_top', 'dv_oi_flow'];
async function open({ ticker = 'CRYPTO:BTC', tf = '5m', list = IND.map(def => ({ def, params:{} })), width = 1440, height = 1000, dpr = 1 }) {
  const context = await browser.newContext({ viewport:{ width, height }, deviceScaleFactor:dpr }), page = await context.newPage(), errors = [], bodies = new Map();
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) });
  await page.route('**/bucket/deriv/**', r => r.fulfill({ body:bodies.get(new URL(r.request().url()).pathname), contentType:'application/gzip' }));
  await page.route('**/api/terminal/v1/bundle', async r => {
    const body = JSON.parse(r.request().postData()), rows = CONTRACT[body.ticker] === undefined ? null : madeUp(body.ticker);
    if (body.derivatives) {
      asks.files++;
      if (state.fail) return r.fulfill({ status:500, json:{ error:{ code:'INTERNAL', message:'made to fail' } } });
      const end = rows.at(-1)[0] - rows.at(-1)[0] % DAY, part = fold((REAL && STEP[body.derivatives] >= 3600 ? madeUp(body.ticker, '1h') : rows).filter(x => x[0] < end), STEP[body.derivatives]), key = `/bucket/deriv/${body.ticker.replace(':', '/')}/${body.derivatives}`;
      const spot = CONTRACT[body.ticker], file = gz({ columns:COLUMNS, ...Object.fromEntries(COLUMNS.map((n, k) => [n, part.map(x => !spot && (k === 4 || k === 5) ? null : x[k])])), paid:paidOf(rows.filter(x => x[0] < end)) });
      bodies.set(key, file);
      return r.fulfill({ json:{ ticker:body.ticker, datasets:{ derivatives:{ timeframe:body.derivatives, contract:'X', venue:'BINANCE', spot, through:end, files:[{ year:null, url:s.origin + key, sha256:sha(file), bytes:file.length, rows:part.length, part:'current' }] } } } });
    }
    const answer = await r.fetch(), json = await answer.json();
    return r.fulfill({ response:answer, json:{ ...json, ...(rows ? { perpetual:{ contract:'X', venue:'BINANCE', spot:CONTRACT[body.ticker] } } : {}) } });
  });
  await page.route('**/api/v1/live/derivatives**', r => {
    const q = new URL(r.request().url()).searchParams, rows = madeUp(q.get('ticker')), from = rows.at(-1)[0] - rows.at(-1)[0] % DAY - 2 * DAY;
    asks.live++; asks.since.push(+q.get('since'));
    const held = new Map(rows.filter(x => x[0] >= from).map(x => [x[0], x])); state.extra.forEach(x => held.set(x[0], x));
    return r.fulfill({ json:{ ticker:q.get('ticker'), columns:COLUMNS.slice(0, LIVE), rows:[...held.values()].filter(x => x[0] >= +q.get('since')).sort((a, b) => a[0] - b[0]).map(x => x.slice(0, LIVE)), paid:paidOf([...held.values()]), at:Math.floor(Date.now() / 1000), poll_s:10 } });
  });
  await page.addInitScript(([t, f, l]) => { if (localStorage.getItem('ml.symbol')) return; localStorage.setItem('ml.symbol', t); localStorage.setItem('ml.tf', f); localStorage.setItem('ml.stats.collapsed', '1'); localStorage.setItem('ml.ind.v1', l) },
    [ticker, tf, JSON.stringify([{ def:'VOL', params:{} }, ...list])]);
  await page.goto(`${s.origin}/terminal-app/`); await page.waitForFunction(() => !document.querySelector('.ml-boot') && !document.documentElement.classList.contains('view-pending'), null, { timeout:30000 });
  await page.waitForTimeout(900);
  return { page, errors, context };
}
const legends = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.ind-row')].filter(r => /^dv_/.test(r.dataset.def || '')).map(r => [r.dataset.def, r.innerText.replace(/\s+/g, ' ').trim()])));
const setTf = async (page, tf) => { await page.click(`#timeframeGroup [data-timeframe="${tf}"]`); await page.waitForFunction(t => document.querySelector('#timeframeGroup .active, #timeframeGroup [aria-pressed="true"]')?.dataset.timeframe === t && !document.querySelector('.ml-switch'), tf, { timeout:15000 }).catch(() => {}); await page.waitForTimeout(900) };
const pick = async (page, label) => { await page.click('#symbolPill'); await page.locator('.gp-dialog').waitFor(); await page.locator('.gp-mk[data-m="All"]').click().catch(() => {}); await page.keyboard.type(label.replace('USDT', '')); await page.waitForTimeout(250); await page.click(`.gp-row >> text=${label}`);
  await page.waitForFunction(l => document.getElementById('symText').textContent === l && !document.querySelector('.ml-switch'), label, { timeout:15000 }); await page.waitForTimeout(900) };
const shoot = async (page, name) => { if (OUT) await page.screenshot({ path:join(OUT, `${name}.png`) }) };
/* the four parts of a candle in percent of what was open when it began, as the legend writes them */
const flows = r => { const [xl, xs, yl, ys] = r.slice(12), began = r[6] - xl - xs + yl + ys; return ['Long open', 'Short open', 'Long close', 'Short close'].map((n, i) => { const v = 100 * [xl, xs, yl, ys][i] / began; return `${n} ${v && v < .01 ? '<0.01%' : `${v.toFixed(v && v < .1 ? 2 : 1)}%`}` }).join(' ') };
const figures = v => { const a = Math.abs(v), [n, u] = a >= 1e12 ? [a / 1e12, 'T'] : a >= 1e9 ? [a / 1e9, 'B'] : a >= 1e6 ? [a / 1e6, 'M'] : a >= 1e4 ? [a / 1e3, 'K'] : [a, '']; return (v < 0 ? '−' : '') + (u || n < 100 ? (n < .01 ? String(+n.toPrecision(2)) : n.toFixed(2)) : Math.round(n).toLocaleString('en-US')) + u };

let failed = 0; const check = (name, ok, seen = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${typeof seen === 'string' ? seen : JSON.stringify(seen)}`}`) };
const paths = {
  async 'every timeframe'() {
    const { page, errors } = await open({ dpr:OUT ? 2 : 1 }), last = madeUp('CRYPTO:BTC').at(-1);
    check('the parts of the newest candle on 5M', REAL || (await legends(page)).dv_oi_flow.includes(flows(last)), [flows(last), (await legends(page)).dv_oi_flow]);
    check('every pane on 5M, no figure missing', Object.keys(await legends(page)).length === IND.length && !Object.values(await legends(page)).some(t => /Loading|No data|could not/i.test(t)), await legends(page));
    await shoot(page, 'btc_5m');
    const inks = await page.evaluate(() => { const probe = v => { const e = document.body.appendChild(document.createElement('i')); e.style.color = `var(${v})`; const c = getComputedStyle(e).color; e.remove(); return c }; const [g, r] = ['--green', '--red'].map(probe);
      return [...document.querySelectorAll('.dv-note b')].map(b => [b.textContent, getComputedStyle(b).color === (/below|low|Longs/.test(b.textContent) ? r : g)]) });
    check('the words of an unusual figure are green above and red below', (REAL || inks.length > 0) && inks.every(x => x[1]), inks);
    if (!REAL) {
      check('the newest candle\'s figures are the ones they were made from', (l => l.dv_cvd_futures.includes(figures(last[2])) && l.dv_open_interest.includes(figures(last[6])) && l.dv_long_short.includes(last[7].toFixed(3)))(await legends(page)), [last, await legends(page)]);
      for (const tf of ['15m', '30m', '1h', '4h', 'D']) { await setTf(page, tf); const r = fold(madeUp('CRYPTO:BTC'), STEP[tf === 'D' ? '1D' : tf]).at(-1), l = await legends(page);
        check(`${tf}: who opened and who closed, summed from its 5 minutes`, l.dv_oi_flow?.includes(flows(r)), [flows(r), l.dv_oi_flow]);
        check(`${tf}: the sum of its 5-minute candles`, l.dv_cvd_futures?.includes(figures(r[2])) && l.dv_open_interest.includes(figures(r[6])), [r[2], l.dv_cvd_futures]) }
      for (const tf of ['W', 'M']) { await setTf(page, tf); const l = await legends(page); check(`${tf}: built from the days`, Object.keys(l).length === IND.length && l.dv_open_interest.includes(figures(last[6])), l) }
    }
    if (!REAL) { await setTf(page, '1h'); const l = await legends(page), r = fold(madeUp('CRYPTO:BTC'), 3600), ls = r.map(x => x[7]).slice(-720), m = ls.reduce((a, b) => a + b, 0) / ls.length, z = (ls.at(-1) - m) / Math.sqrt(ls.reduce((a, b) => a + (b - m) ** 2, 0) / ls.length);
      check('1h: the distance from the mean of 30 days', r.length < 720 || l.dv_ls_zscore.includes(`${z < 0 ? '−' : '+'}${Math.abs(z).toFixed(1)} SD`) && l.dv_ls_zscore.includes(`usually ${m.toFixed(2)}`), [r.length, z, m, l.dv_ls_zscore]);
      check('today has no top traders yet, and says so', /Top traders follow a day later/.test(l.dv_ls_top), l.dv_ls_top) }
    check('no error on the page', !errors.length, errors); await page.context().close();
  },
  async 'live'() {
    const { page, errors } = await open({ tf:'1h' }), before = await legends(page), last = [...madeUp('CRYPTO:BTC').at(-1)], canvas = await page.evaluate(() => (window.__c = document.querySelector('#chart canvas'), 1));
    const asked = asks.live; last[2] += 5e6; last[7] = 2.345; state.extra = [last];
    await page.waitForFunction(() => document.querySelector('.ind-row[data-def="dv_long_short"]')?.innerText.includes('2.345'), null, { timeout:14000 }).catch(() => {});
    const now = await legends(page);
    check('a live change reaches the panes by itself', now.dv_long_short.includes('2.345') && now.dv_cvd_futures !== before.dv_cvd_futures, now);
    check('without building the chart again', canvas && await page.evaluate(() => window.__c === document.querySelector('#chart canvas')));
    check('and asks for the newest candles only', asks.live > asked && asks.since.at(-1) >= last[0] - 1800, asks.since.slice(-3)); state.extra = [];
    check('no error on the page (live)', !errors.length, errors); await page.context().close();
  },
  async 'where they are offered'() {
    const { page, errors } = await open({ tf:'D' }), menu = async () => { await page.click('#indBtn'); await page.waitForTimeout(500); const r = await page.evaluate(() => [...document.querySelectorAll('.im-row')].filter(x => /^DV/.test(x.dataset.id)).map(x => [x.dataset.id, x.classList.contains('na') ? x.querySelector('.pa').textContent : ''])); return r };
    let m = await menu(); check('a coin with a contract: all can be added', m.length === IND.length && m.every(x => !x[1]), m); await page.keyboard.press('Escape');
    await pick(page, 'TRXUSDT'); m = await menu(); await shoot(page, 'menu_no_spot'); check('without a Binance spot pair: CVD Spot muted, with the reason', m.filter(x => x[1]).map(x => x[0]).join() === 'DV02' && /spot pair/.test(m[1][1]), m); await page.keyboard.press('Escape');
    check('and not drawn there', Object.keys(await legends(page)).join() === IND.filter(x => x !== 'dv_cvd_spot').join(), Object.keys(await legends(page)));
    await pick(page, 'ETHUSDT'); m = await menu(); check('a coin without a contract: all muted', m.length === IND.length && m.every(x => /not collected/.test(x[1])), m); await page.keyboard.press('Escape');
    const files = asks.files; await pick(page, 'BBRI'); m = await menu(); await page.keyboard.press('Escape');
    check('a stock: none listed, none drawn, nothing asked', !m.length && !Object.keys(await legends(page)).length && asks.files === files, m);
    await pick(page, 'BTCUSDT'); check('back on the coin they are drawn again', Object.keys(await legends(page)).length === IND.length);
    check('no error on the page (offered)', !errors.length, errors); await page.context().close();
  },
  async 'without them, and when the read fails'() {
    const files = asks.files, live = asks.live, none = await open({ ticker:'CRYPTO:PEPE', list:[] }); check('a coin\'s chart without them asks nothing more', asks.files === files && asks.live === live); await none.context.close();
    state.fail = true; const { page, errors, context } = await open({ ticker:'CRYPTO:PEPE' }), l = await legends(page); state.fail = false;
    check('a failed read says so and the chart stands', Object.values(l).every(t => /Could not be loaded: trying again/.test(t)) && await page.locator('#chart canvas').count() > 0, l);
    await page.waitForFunction(() => !document.querySelector('.ind-row[data-def="dv_funding"]')?.innerText.includes('Could not'), null, { timeout:8000 }).catch(() => {});
    check('and is mended by itself', !Object.values(await legends(page)).some(t => /Could not/.test(t)), await legends(page)); check('no error on the page (failure)', !errors.length, errors); await context.close();
  },
  async 'settings and widths'() {
    const { page, context } = await open({ dpr:2 }); await page.evaluate(() => document.querySelector('.ind-row[data-def="dv_open_interest"] [data-act="cfg"]').click()); await page.waitForTimeout(500); await shoot(page, 'settings');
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
