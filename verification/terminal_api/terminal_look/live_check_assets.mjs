/* EXEC-CRYPTO-PAGES T3 (the user 2026-12-25: "Kita fokus ke display harga live crypto di terminal"): the live candles of an
   instrument of the asset door on the built page, on the stand-in's made-up assets (asset_shelf.mjs) and its live stream
   (serve.mjs LIVE).

     node verification/terminal_api/terminal_look/live_check_assets.mjs <out folder> <DATA folder> [parts: A, B, C, D; all]

   The parts stand alone: four processes at once finish in half a minute.
   DATA holds the exported rows of the stock BBRI and IHSG (px_*.json, ix_*_15m.json, ix_*_4h.json: real rows, out of Git); the
   assets need no file. The stored prices end with 24 Dec 2026, 24:00 UTC; the page's clock stands on 25 Dec 14:02 UTC, and
   the stream holds what asset-redis-worker keeps: today and the two UTC days before, each bar with its link.
     A: a day's chart: today's candle is there, live, the badge in UTC and without a delay, the countdown to 00:00 UTC, a change
        in place, Statistics (against BTCUSDT) and the indicator with it, the new day at midnight without a hole;
     B: 5 minutes with the whole three days in the stream (864 bars): every bar of today joined, a change and a new bar timed,
        and ten seconds of trades (five changes a second) without a long task;
     C: 30M (a timeframe the IDX has not), a week's candle, the benchmark's own page;
     D: a stock with a coin added (ERRORS M1161: its live prices stopped) and the coin's line at the stock's own moments
        (ERRORS M1162: seven hours off; a flat line at 4H); a coin with a stock added;
     E: what is asked: one stream a chart, the coin and its benchmark. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve, needFiles } from './serve.mjs';
import { ASSET_END, ASSET_TIMEFRAMES } from './asset_shelf.mjs';

const [OUT, DATA = process.env.LOOK_DATA, PARTS = 'ABCD'] = process.argv.slice(2), on = part => PARTS.includes(part);
if (!OUT || !DATA) throw new Error('usage: live_check_assets.mjs <out folder> <DATA folder>');
mkdirSync(OUT, { recursive:true });
needFiles(DATA, ['px_BBRI.json', 'bk_BBRI.json', 'px_IHSG.json', 'ix_BBRI_15m.json', 'ix_BBRI_4h.json']);
const playwright = createRequire(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js'))('playwright');
const browser = await playwright.chromium.launch();
const results = [];
const check = (name, ok, got) => { results.push(!!ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ': ' + JSON.stringify(got).slice(0, 900)}`) };
const DAY = 86400, NOW = ASSET_END + 14 * 3600 + 130, BUDGET_MS = 100, LONG_MS = 100;
const s = await serve(DATA, 'BBRI'); s.shelf.on = true; s.live.on = true;
const LIVE = s.live, LEN = { ...ASSET_TIMEFRAMES, D:DAY };

/* ---- the stream: the 5m bars of three days, the other timeframes summed from them, as the worker does ---- */
let seq = 1_798_207_000_000_000;
const five = new Map();
for (const t of ['CRYPTO:ETH', 'CRYPTO:BTC', 'CRYPTO:PEPE']) {
  const rows = s.shelf.rows(t, '5m').filter(r => r[0] >= ASSET_END - 2 * DAY).map(r => [...r]);
  let c = rows.at(-1)[4], k = 0; const step = 10 ** (Math.floor(Math.log10(c)) - 3);
  for (let b = ASSET_END; b <= NOW; b += 300, k++) { const o = c; c = +(c + ((k * 7919) % 5 - 2) * step).toPrecision(8); rows.push([b, o, Math.max(o, c) + step, Math.min(o, c) - step, c, 10 + k % 7]) }
  five.set(t, rows);
}
const barOf = (t, tf, b) => { const parts = five.get(t).filter(r => r[0] >= b && r[0] < b + LEN[tf]);
  return { tf, t, b, o:parts[0][1], h:Math.max(...parts.map(r => r[2])), l:Math.min(...parts.map(r => r[3])), c:parts.at(-1)[4], v:parts.reduce((n, r) => n + r[5], 0),
    st:five.get(t).at(-1)[0] >= b + LEN[tf] ? 'closed' : 'live', seq:seq++, p:b - LEN[tf], e:b + LEN[tf] } };
const TFS = Object.keys(LEN);
const everything = () => [...five].flatMap(([t, rows]) => TFS.flatMap(tf => [...new Set(rows.map(r => r[0] - r[0] % LEN[tf]))].map(b => barOf(t, tf, b))));
const reset = () => { LIVE.bars = everything() };
/** a trade: the price of the newest 5m bar, pushed as the worker does, in every timeframe that holds it */
const trade = (t, c) => { const r = five.get(t).at(-1); r[4] = c; r[2] = Math.max(r[2], c); r[3] = Math.min(r[3], c); r[5]++; LIVE.push(TFS.map(tf => barOf(t, tf, r[0] - r[0] % LEN[tf]))) };
const nextBar = t => { const l = five.get(t).at(-1); five.get(t).push([l[0] + 300, l[4], l[4], l[4], l[4], 1]);
  LIVE.push(TFS.flatMap(tf => { const at = l[0] + 300, b = at - at % LEN[tf], old = l[0] - l[0] % LEN[tf]; return old === b ? [barOf(t, tf, b)] : [barOf(t, tf, old), barOf(t, tf, b)] })) };
reset();

async function open(symbol, tf = 'D', { extra = {}, at = NOW } = {}) {
  const ctx = await browser.newContext({ viewport:{ width:1440, height:900 } });
  await ctx.addInitScript(shift => { const D = Date, real = D.now.bind(D);
    globalThis.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(real() + shift) } static now() { return real() + shift } } }, at * 1000 - Date.now());
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  await p.addInitScript(([sym, t, x]) => { if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
    localStorage.setItem('ml.symbol', sym); localStorage.setItem('ml.tf', t); localStorage.setItem('ml.stats.collapsed', '0'); for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v) }, [symbol, tf, extra]);
  const asked = LIVE.requests.length;
  await p.goto(s.origin + '/terminal-app/');
  await p.waitForFunction(() => window.__terminalLive && !document.querySelector('.ml-boot'), null, { timeout:60000 });
  await p.waitForTimeout(1200);
  return { p, errs, asked:() => LIVE.requests.slice(asked), close:async () => { await ctx.close(); check(`${symbol} ${tf}: no page error`, errs.length === 0, errs) } };
}
const probe = (p, k = 3) => p.evaluate(k => ({ n:__terminalLive.n(), draws:__terminalLive.draws, ms:__terminalLive.ms, candles:__terminalLive.candles(k), close:__terminalLive.close.text(),
  badge:document.querySelector('.tf-note.live-note')?.textContent || null }), k);
const until = (p, fn, arg, ms = 10000) => p.waitForFunction(fn, arg, { timeout:ms, polling:'raf' }).then(() => true, () => false);
const same = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const equal = (c, b, time) => c.time === time && same(c.open, b.o) && same(c.high, b.h) && same(c.low, b.l) && same(c.close, b.c) && same(c.v, b.v);
const dayKey = b => new Date(b * 1000).toISOString().slice(0, 10), minKey = b => new Date(b * 1000).toISOString().slice(0, 16);
const LIVE_BADGE = /Live · updated \d\d:\d\d:\d\d UTC$/;
const buildMs = p => p.evaluate(() => { const at = n => performance.getEntriesByName('terminal:' + n).at(-1)?.startTime; return Math.round(at('live candles drawn') - at('live build')) });

/* ---------------------------------------------------------------- A: the day ---------------------------------------------------------------- */
if (on('A')) { const { p, asked, close } = await open('CRYPTO:ETH', 'D', { extra:{ 'ml.ind.v1':JSON.stringify([{ def:'sma', params:{} }]) } });
  const a = await probe(p), stored = s.shelf.rows('CRYPTO:ETH', 'D');
  check('A1 a coin\'s day: today\'s candle is there with the stream\'s values, after the last stored day', a.n === stored.length + 1 && equal(a.candles.at(-1), barOf('CRYPTO:ETH', 'D', ASSET_END), '2026-12-25') && a.candles.at(-2).time === '2026-12-24', a);
  check('A2 its badge: live, the time in the chart\'s own clock (UTC), no delay', LIVE_BADGE.test(a.badge || ''), a.badge);
  check('A3 the countdown runs to 00:00 UTC (09:57 hours from 14:02)', /^09:5[67]:\d\d$/.test(a.close), a.close);
  check('E1 one stream, for the coin and what it is compared with', JSON.stringify(asked().map(r => [r.tf, r.tickers.join()])) === '[["D","CRYPTO:ETH,CRYPTO:BTC"]]', asked());
  await until(p, () => /BTC/.test(document.querySelector('#relStats')?.textContent || ''), null, 15000);
  const read = () => p.evaluate(() => ({ sma:[...document.querySelectorAll('.ind-row')].map(r => r.textContent).find(t => /SMA/i.test(t)) || null, rel:document.querySelector('#relStats')?.textContent || null }));
  const f0 = await read(), top = five.get('CRYPTO:ETH').at(-1)[4];
  trade('CRYPTO:ETH', +(top * 1.05).toPrecision(8));
  const drawn = await until(p, d => __terminalLive.draws > d, a.draws), b = await probe(p);
  check('A4 a trade is drawn in place, in time', drawn && b.n === a.n && equal(b.candles.at(-1), barOf('CRYPTO:ETH', 'D', ASSET_END), '2026-12-25') && b.ms <= BUDGET_MS, b);
  await p.waitForTimeout(4500);
  const f1 = await read();
  check('A5 the price indicator and Relative performance follow', f1.sma !== f0.sma && f1.rel !== f0.rel && /BTC/.test(f1.rel), [f0, f1]);
  trade('CRYPTO:BTC', +(five.get('CRYPTO:BTC').at(-1)[4] * 1.04).toPrecision(8)); await p.waitForTimeout(4500);
  check('A6 a trade of the benchmark alone moves Relative performance and no candle', (await read()).rel !== f1.rel && (await probe(p)).draws === b.draws, await read());
  await p.screenshot({ path:join(OUT, 'live_coin_day.png') });
  // midnight UTC: the new day follows the old one, no hole, no reload
  while (five.get('CRYPTO:ETH').at(-1)[0] < ASSET_END + DAY) nextBar('CRYPTO:ETH');
  const built = await until(p, n => __terminalLive.n() > n, a.n, 25000), c = await probe(p);
  check('A7 at 00:00 UTC the next day\'s candle joins the last one without a hole', built && c.n === a.n + 1 && c.candles.at(-1).time === '2026-12-26' && c.candles.at(-2).time === '2026-12-25' && LIVE_BADGE.test(c.badge || ''), c);
  // the hours after midnight: the stored prices end with the 24th until the publisher ran; both days stay
  await p.reload(); await p.waitForFunction(() => window.__terminalLive && !document.querySelector('.ml-boot'), null, { timeout:60000 }); await p.waitForTimeout(1200);
  const d = await probe(p);
  check('A8 opened after midnight, before the day is stored: yesterday and today are both there', d.n === stored.length + 2 && d.candles.map(x => x.time).join() === '2026-12-24,2026-12-25,2026-12-26', d);
  await close();
  for (const t of five.keys()) while (five.get(t).at(-1)[0] > NOW) five.get(t).pop();
  reset(); }

/* ---------------------------------------------------------------- B: five minutes ---------------------------------------------------------------- */
if (on('B')) { const { p, asked, close } = await open('CRYPTO:BTC', '5m');
  const today = five.get('CRYPTO:BTC').filter(r => r[0] >= ASSET_END), a = await probe(p, today.length + 1), stored = s.shelf.rows('CRYPTO:BTC', '5m');
  check(`B1 5M: every bar of today (${today.length}) joins the stored ones (the stream holds ${LIVE.bars.filter(x => x.tf === '5m' && x.t === 'CRYPTO:BTC').length} bars of three days)`,
    a.n === stored.length + today.length && a.candles[0].time === minKey(ASSET_END - 300) && today.every((r, k) => equal(a.candles[k + 1], barOf('CRYPTO:BTC', '5m', r[0]), minKey(r[0]))), { n:a.n, stored:stored.length, today:today.length, last:a.candles.at(-1) });
  check('B2 5M: the note says the clock once, live', /^5M history from .+ · Live · updated \d\d:\d\d:\d\d UTC$/.test(a.badge || ''), a.badge);
  check('B3 5M: the countdown to the bar\'s close', /^0[0-4]:\d\d$/.test(a.close), a.close);
  check('C1 the benchmark\'s own chart streams itself alone', asked().every(r => r.tickers.join() === 'CRYPTO:BTC') && asked().length === 1, asked());
  await p.evaluate(() => { window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(Math.round(e.duration)))).observe({ type:'longtask', buffered:false }) });
  const last = five.get('CRYPTO:BTC').at(-1)[4], costs = [];
  for (let k = 0; k < 50; k++) { trade('CRYPTO:BTC', last + (k % 9 - 4) * 10); await p.waitForTimeout(200); costs.push(await p.evaluate(() => __terminalLive.ms)) }
  await p.waitForTimeout(600);
  const b = await probe(p), lt = await p.evaluate(() => window.__lt);
  check('B4 5M: ten seconds of trades, five a second: every one drawn in place, the last one shown', b.n === a.n && b.draws - a.draws >= 45 && equal(b.candles.at(-1), barOf('CRYPTO:BTC', '5m', today.at(-1)[0]), minKey(today.at(-1)[0])), { draws:b.draws - a.draws, last:b.candles.at(-1) });
  check(`B5 5M: a change costs at most ${BUDGET_MS} ms and no task over ${LONG_MS} ms while they come`, Math.max(...costs) <= BUDGET_MS && lt.every(ms => ms <= LONG_MS), { worst:Math.max(...costs), lt });
  nextBar('CRYPTO:BTC');
  const built = await until(p, n => __terminalLive.n() > n, a.n, 25000), c = await probe(p), ms = await buildMs(p);
  check('B6 5M: the next bar joins', built && c.n === a.n + 1 && c.candles.at(-1).time === minKey(today.at(-1)[0] + 300), c);
  console.log(`     5M: ${c.n} candles, a change ${Math.max(...costs).toFixed(1)} ms at most (median ${costs.sort((x, y) => x - y)[25].toFixed(1)}), long tasks ${JSON.stringify(lt)}, a new bar built in ${ms} ms`);
  await p.screenshot({ path:join(OUT, 'live_coin_5m.png') });
  await close(); five.get('CRYPTO:BTC').pop(); reset(); }

/* ---------------------------------------------------------------- C: the other timeframes ---------------------------------------------------------------- */
if (on('C')) { const { p, close } = await open('CRYPTO:PEPE', '30m'), a = await probe(p), b = ASSET_END + 14 * 3600;
  check('C2 30M (not a timeframe of the IDX): live, with a small price whole', equal(a.candles.at(-1), barOf('CRYPTO:PEPE', '30m', b), minKey(b)) && /^30M history from .+ · Live · /.test(a.badge || ''), a);
  await close(); }
if (on('C')) { const { p, close } = await open('CRYPTO:ETH', 'W'), a = await probe(p);
  const week = s.shelf.rows('CRYPTO:ETH', 'D').filter(r => r[0] >= '2026-12-21'), t = barOf('CRYPTO:ETH', 'D', ASSET_END), w = a.candles.at(-1);
  check('C3 a week: its stored days and today', same(w.open, week[0][1]) && same(w.close, t.c) && same(w.high, Math.max(t.h, ...week.map(r => r[2]))) && same(w.low, Math.min(t.l, ...week.map(r => r[3]))), { w, week, t });
  await close(); }

/* ---------------------------------------------------------------- D: both kinds on one chart ---------------------------------------------------------------- */
const rows = f => JSON.parse(readFileSync(join(DATA, f), 'utf8')).rows;
const added = t => ({ 'ml.assets.v1':JSON.stringify([{ ticker:t, opts:{} }]) });
for (const tf of on('D') ? ['15m', '4h'] : []) {
  /* compared where both have bars: the stock's may end before the coins' made-up days or run on past them */
  const ix = rows(`ix_BBRI_${tf}.json`), coin = s.shelf.rows('CRYPTO:BTC', tf), first = coin[0][0], span = ix.filter(r => r[0] >= first && r[0] < ASSET_END);
  const { p, asked, close } = await open('BBRI', tf, { extra:added('CRYPTO:BTC') });
  await p.waitForFunction(() => /BTC/.test(document.querySelector('.as-row')?.textContent || '') && !/Loading/.test(document.querySelector('.as-row')?.textContent || ''), null, { timeout:20000 }).catch(() => {});
  await p.waitForTimeout(500);
  const series = (await p.evaluate(() => { const chart = document.querySelector('#chart').__smoothNav.chart, out = [];
    for (const pane of chart.panes()) for (const sr of pane.getSeries()) if (sr.seriesType() === 'Line') out.push(sr.data().filter(d => d.value !== undefined).map(d => [typeof d.time === 'number' ? d.time : String(d.time), d.value])); return out }));
  const by = t => coin.filter(r => r[0] <= t).at(-1)?.[4];              // the close of the coin's bar of that moment, or of the last one before it
  const want = new Map(span.map(r => [r[0] + 25200, by(r[0])]).filter(([, v]) => v != null));
  const got = series.map(sr => sr.filter(([t]) => want.has(t))).find(sr => sr.length && sr.every(([, v]) => v > 20000)) || [];
  const off = got.filter(([t, v]) => !same(v, want.get(t)));
  check(`D1 ${tf}: a coin added to a stock's chart stands at the stock's own moments (${got.length} candles, WIB against UTC)`, got.length > 20 && got.length === want.size && off.length === 0, { got:got.length, want:want.size, off:off.length, eg:off.slice(0, 2), span:span.length });
  check(`D2 ${tf}: its line moves`, new Set(got.map(([, v]) => v)).size > got.length / 3, new Set(got.map(([, v]) => v)).size);
  check(`D3 ${tf}: the stock's stream names both and is not refused`, asked().at(-1)?.tickers.join() === 'BBRI,IHSG,CRYPTO:BTC', asked());
  if (tf === '15m') await p.screenshot({ path:join(OUT, 'live_stock_with_coin.png') });
  await close(); }
if (on('D')) { const { p, asked, close } = await open('CRYPTO:ETH', 'D', { extra:added('BBRI') }), a = await probe(p);
  check('D4 a coin with a stock added stays live', LIVE_BADGE.test(a.badge || '') && asked().at(-1).tickers.join() === 'CRYPTO:ETH,CRYPTO:BTC,BBRI', { a, asked:asked() });
  await close(); }

await browser.close(); s.close();
const bad = results.filter(ok => !ok).length;
console.log(bad ? `FAIL ${bad} of ${results.length}` : `PASS ${results.length}`);
process.exit(bad ? 1 : 0);
