/* EXEC-IDX-REDIS-PILOT tahap 1, 1.5 (the user 2026-12-10: "Setuju, D-1 A, D-2 sesuai saran, lanjut tahap 1"): the
   Terminal's live candles on the built page, against serve.mjs's stand-in of edge-bff's live stream (LIVE).
   The data is cut so the page's newest stored session (and, on 15M, that session's bars) arrives as live bars instead,
   with the values the database has: drawn through the hand-off rule, the chart must equal the uncut stored chart. Then:
     - a change of the newest candle is drawn in place (no build), within the view-change budget (PAGE_PERFORMANCE.md,
       100 ms), and the price indicator, Statistics (IHSG) and the added asset follow within FOLLOW_MS and a little;
     - a bar of a stored session (storage wins) changes nothing;
     - a new session (or a new 15M bar) builds the page again, keeping the view at the newest candles, timed;
     - while the user holds the mouse down no build happens; after it, one does;
     - the badge says Live, 10 min delay and the time; a stream that ends with the worker stopped says paused;
     - a weekly chart's newest candle is its week of stored and live sessions, and a change rebuilds it in place;
     - solution B (ERRORS M652): every bar carries its link p (the open of the bar before it, as the worker writes it);
       a 15M bar that follows a bar the page never got is not drawn, no build follows, and the badge says why.
   Fails (exit 1) on any of those, or a page error.
   Usage (build the Terminal first: cd apps/edge-bff/terminal && npm run build):
     node verification/terminal_api/terminal_look/live_check.mjs [OUT] [DATA]
   OUT  where the screenshots and the cut data go (the argument, else $LOOK_OUT, else a new temporary directory);
   DATA the exported rows of look_check11.mjs (px_BBRI.json, px_IHSG.json, bk_BBRI.json, ix_<T>_15m.json), real data
        read read-only and kept out of Git: the argument, else $LOOK_DATA, else OUT/look. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('live_check: playwright not found (npm i -g playwright, or set PLAYWRIGHT_MODULE_DIR)');
})();
const SP = process.argv[2] || process.env.LOOK_OUT || mkdtempSync(join(tmpdir(), 'live-'));
const DATA = process.argv[3] || process.env.LOOK_DATA || join(SP, 'look');
const CUT = join(SP, 'live-data');
mkdirSync(CUT, { recursive:true });
const FOLLOW_MS = 3000, BUDGET_MS = 100;
// CHART_INTERACTIONS.md C14: a live change glides GLIDE_MS; a frame of it costs at most FRAME_MS; it is over within GLIDE_END_MS
const GLIDE_MS = 250, FRAME_MS = 8, GLIDE_END_MS = 600;
const bad = [], R = {};
const check = (name, ok, got) => { if (!ok) bad.push(`${name}: ${JSON.stringify(got)}`) };
const rows = n => JSON.parse(readFileSync(join(DATA, n), 'utf8')).rows;

/* ---- the data: the newest stored session becomes live ---- */
for (const f of readdirSync(DATA)) copyFileSync(join(DATA, f), join(CUT, f));
const px = { BBRI:rows('px_BBRI.json'), IHSG:rows('px_IHSG.json') };
const X = px.BBRI.at(-1)[0];                                          // the session that arrives live
for (const t of ['BBRI', 'IHSG']) writeFileSync(join(CUT, `px_${t}.json`), JSON.stringify({ rows:px[t].filter(r => r[0] < X) }));
const ix = {}, ixCut = {};
for (const t of ['BBRI', 'IHSG']) if (existsSync(join(DATA, `ix_${t}_15m.json`))) {
  ix[t] = rows(`ix_${t}_15m.json`);
  const day = r => new Date((r[0] + 25200) * 1000).toISOString().slice(0, 10);
  ixCut[t] = ix[t].filter(r => day(r) === X);
  writeFileSync(join(CUT, `ix_${t}_15m.json`), JSON.stringify({ rows:ix[t].filter(r => day(r) < X) }));
}
const dayB = d => Date.parse(d + 'T02:00:00Z') / 1000;                   // a daily bar's open (09:00 WIB)
const nextDay = (d, k = 1) => new Date(Date.parse(d + 'T00:00:00Z') + k * 86400000).toISOString().slice(0, 10);
let seq = 1;
/* solution B: a bar's link p is the open of the bar before it in the data's own sequence (every stored session and 15m
   bar of DATA, the cut ones included, and the bars made here) */
const opens = new Map();
const linked = bar => {
  const k = `${bar.tf}|${bar.t}`, set = opens.get(k) || opens.set(k, new Set()).get(k);
  set.add(bar.b);
  let p = null;
  for (const o of set) if (o < bar.b && (p === null || o > p)) p = o;
  return { ...bar, p };
};
for (const t of ['BBRI', 'IHSG']) { px[t].forEach(r => linked({ tf:'D', t, b:dayB(r[0]) })); (ix[t] || []).forEach(r => linked({ tf:'15m', t, b:r[0] })) }
const D = (t, d, o, h, l, c, v, st = 'live') => linked({ tf:'D', t, b:dayB(d), o, h, l, c, v, st, seq:seq++ });
const M15 = (t, r, st = 'closed') => linked({ tf:'15m', t, b:r[0], o:r[1], h:r[2], l:r[3], c:r[4], v:r[5], st, seq:seq++ });
const fromRow = (t, r) => D(t, r[0], r[1], r[2], r[3], r[4], r[5]);

const { origin, close, live:LIVE } = await serve(CUT, 'BBRI');
LIVE.on = true;
LIVE.bars = [fromRow('BBRI', px.BBRI.at(-1)), fromRow('IHSG', px.IHSG.at(-1)),
  ...Object.entries(ixCut).flatMap(([t, rs]) => rs.map((r, k) => M15(t, r, k === rs.length - 1 ? 'live' : 'closed')))];
console.log(`live_check: ${SP}; session ${X} arrives live (${LIVE.bars.length} bars)`);

const b = await playwright.chromium.launch();
const errs = [];
async function open(tf, extra = {}, more = {}) {
  const ctx = await b.newContext({ viewport:{ width:1440, height:900 }, ...more }), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(`${tf} ${e.message}`));
  // a failed load is named by its address (the console's own line does not say which); other console errors count as they are
  p.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errs.push(`${tf} console ${m.text()}`) });
  // the stand-in serves no bond list (serve.mjs REFS); the page reads none then (live.ts, reference('fixed_income').catch)
  const known = new Set(['/api/terminal/v1/reference/fixed_income']);
  p.on('response', r => { const at = new URL(r.url()).pathname; if (r.status() >= 400 && !known.has(at)) errs.push(`${tf} ${r.status()} ${at}`) });
  await p.addInitScript(([tf, extra]) => { if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
    localStorage.setItem('ml.tf', tf); localStorage.setItem('ml.symbol', 'BBRI'); localStorage.setItem('ml.stats.collapsed', '0');
    for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v) }, [tf, extra]);
  await p.goto(`${origin}/terminal-app/`);
  await p.waitForFunction(() => window.__terminalLive && window.__flowAll, null, { timeout:60000 });
  await p.waitForTimeout(800);
  return { ctx, p };
}
const probe = (p, k = 3) => p.evaluate(k => ({ n:__terminalLive.n(), draws:__terminalLive.draws, ms:__terminalLive.ms, range:__terminalLive.range(),
  candles:__terminalLive.candles(k), badge:document.querySelector('.tf-note.live-note')?.textContent || null }), k);
/** waits until the page has drawn `draws` changes in place (or a new build: `n` changed), at most `ms` */
const until = (p, fn, arg, ms = 8000) => p.waitForFunction(fn, arg, { timeout:ms, polling:'raf' }).then(() => true, () => false);
const same = (a, b) => Math.abs(a - b) < 1e-9;
/** C14: records the newest candle as the chart holds it, and the axis text of its close, on every frame of a glide */
const watchGlide = p => p.evaluate(() => { window.__glide = []; const tick = t => { const g = __terminalLive.glide;
  if (g.started > g.ended) { const s = __terminalLive.shown(); window.__glide.push({ t, close:s.close, high:s.high, low:s.low, open:s.open, label:__terminalLive.label(s.close) }) }
  requestAnimationFrame(tick) }; requestAnimationFrame(tick) });
/** what the glide to `real` ({ o, h, l, c }) did: it was on its way, the axis read the real price, it ended on the real candle */
async function glideOf(p, from, real) {
  const ended = await until(p, () => __terminalLive.glide.started > 0 && __terminalLive.glide.ended >= __terminalLive.glide.started, null, 3000);
  return p.evaluate(([from, real, ended]) => { const f = window.__glide, s = __terminalLive.shown(), g = __terminalLive.glide, lo = Math.min(from, real.c), hi = Math.max(from, real.c);
    return { ended, frames:f.length, ms:f.length ? Math.round(f.at(-1).t - f[0].t) : null, maxFrameMs:+g.maxMs.toFixed(2),
      onItsWay:f.filter(x => x.close > lo && x.close < hi).length, outside:f.filter(x => x.close < lo || x.close > hi).length,
      wickInBody:f.filter(x => x.high < Math.max(x.open, x.close) || x.low > Math.min(x.open, x.close)).length,
      labels:[...new Set(f.map(x => x.label))], realLabel:__terminalLive.label(real.c),
      // a frame before the first step still holds the candle it set out from: its own real price
      wrongLabels:f.filter(x => x.close !== from && x.label !== __terminalLive.label(real.c)).length,
      end:{ open:s.open, high:s.high, low:s.low, close:s.close }, real } }, [from, real, ended]);
}
const glideOk = g => g.ended && g.onItsWay >= 2 && g.outside === 0 && g.wickInBody === 0 && g.wrongLabels === 0
  && same(g.end.open, g.real.o) && same(g.end.high, g.real.h) && same(g.end.low, g.real.l) && same(g.end.close, g.real.c);
const BADGE = /^Live · 10 min delay · updated \d\d:\d\d:\d\d WIB$/;

/* ---- 1. daily ---- */
{
  const { ctx, p } = await open('D', { 'ml.assets.v1':JSON.stringify([{ ticker:'IHSG', opts:{} }]), 'ml.ind.v1':JSON.stringify([{ def:'sma', params:{} }]) });
  const s0 = await probe(p);
  const lastStored = px.BBRI.at(-1);
  R.dailyFirst = s0;
  check('daily: the live session is the newest candle, with the stored values (1:1 with storage)', s0.candles.at(-1).time === X
    && same(s0.candles.at(-1).open, lastStored[1]) && same(s0.candles.at(-1).high, lastStored[2]) && same(s0.candles.at(-1).low, lastStored[3])
    && same(s0.candles.at(-1).close, lastStored[4]) && same(s0.candles.at(-1).v, lastStored[5] ?? 0), { got:s0.candles.at(-1), want:lastStored });
  check('daily: the badge', BADGE.test(s0.badge || ''), s0.badge);
  await p.screenshot({ path:join(SP, 'live_daily.png') });

  // follow-ups: the SMA's legend, Relative performance's Difference, the added asset's change
  const read = () => p.evaluate(() => ({ sma:[...document.querySelectorAll('.ind-row')].map(r => r.textContent).find(t => /SMA/i.test(t)) || null,
    rel:document.querySelector('#relStats')?.textContent || null, asset:document.querySelector('.as-row .as-chg')?.textContent || null }));
  await until(p, () => !/Loading/.test(document.querySelector('#relStats')?.textContent || 'Loading'), null, 15000);
  const f0 = await read();
  // a change of the newest candle: drawn in place, timed
  const up = { ...fromRow('BBRI', lastStored), h:lastStored[2] + 200, c:lastStored[2] + 190, v:(lastStored[5] || 0) + 5e6, seq:seq++ };
  const ihsgUp = { ...fromRow('IHSG', px.IHSG.at(-1)), h:px.IHSG.at(-1)[2] + 80, c:px.IHSG.at(-1)[2] + 75, seq:seq++ };
  await p.evaluate(() => { window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(Math.round(e.duration)))).observe({ type:'longtask', buffered:false }) });
  await watchGlide(p);
  LIVE.push([up, ihsgUp]);
  const drawn = await until(p, d => __terminalLive.draws > d, s0.draws);
  const s1 = await probe(p);
  R.dailyChange = { drawn, ms:+s1.ms.toFixed(2), n:[s0.n, s1.n], last:s1.candles.at(-1) };
  // C14: the candle glides to the change; the page's own values (above) are the real ones at once
  const g1 = R.dailyGlide = await glideOf(p, lastStored[4], up);
  check('daily: the change glides to its real values, the axis reads the real price, no wick inside its body (C14)', glideOk(g1), g1);
  check(`daily: the glide ends within ${GLIDE_END_MS} ms`, g1.ms != null && g1.ms <= GLIDE_END_MS, g1.ms);
  check(`daily: a frame of the glide within ${FRAME_MS} ms`, g1.maxFrameMs <= FRAME_MS, g1.maxFrameMs);
  check('daily: a change of the newest candle is drawn in place (no build)', drawn && s1.n === s0.n && same(s1.candles.at(-1).close, up.c) && same(s1.candles.at(-1).high, up.h), R.dailyChange);
  check(`daily: the change in place within ${BUDGET_MS} ms`, s1.ms <= BUDGET_MS, s1.ms);
  await p.waitForTimeout(FOLLOW_MS + 1500);
  const f1 = await read(), lt = await p.evaluate(() => window.__lt);
  R.dailyFollow = { before:f0, after:f1, longTasks:lt };
  check('daily: the price indicator follows', f1.sma && f1.sma !== f0.sma, R.dailyFollow);
  check('daily: Statistics (Relative performance vs IHSG) follows', f1.rel && f1.rel !== f0.rel, R.dailyFollow);
  check('daily: the added asset (IHSG) follows', f1.asset && f1.asset !== f0.asset, R.dailyFollow);
  check(`daily: no task over ${BUDGET_MS} ms while the parts follow`, lt.every(ms => ms <= BUDGET_MS), lt);

  // storage wins: a bar of a stored session changes nothing
  const before = (await probe(p, 3)).candles;
  LIVE.push([D('BBRI', px.BBRI.at(-2)[0], 1, 99999, 1, 99999, 1)]);
  await p.waitForTimeout(600);
  const after = (await probe(p, 3)).candles;
  check('daily: a bar of a stored session is never drawn (storage wins)', JSON.stringify(before) === JSON.stringify(after), { before, after });

  // a new session: the page is built again with it, the view kept at the newest candles
  const r0 = (await probe(p)).range, n0 = (await probe(p)).n, X1 = nextDay(X);
  LIVE.push([D('BBRI', X1, up.c, up.c + 10, up.c - 30, up.c - 20, 1e6)]);
  const built = await until(p, n => __terminalLive.n() > n, n0, 25000);
  const s2 = await probe(p);
  const marks = await p.evaluate(() => { const at = n => performance.getEntriesByName('terminal:' + n).at(-1)?.startTime; return { build:at('live build'), drawn:at('live candles drawn') } });
  R.dailyNew = { built, n:[n0, s2.n], range:[r0, s2.range], last:s2.candles.at(-1), buildMs:marks.drawn && marks.build ? Math.round(marks.drawn - marks.build) : null };
  check('daily: a new session builds the page again with its candle', built && s2.n === n0 + 1 && s2.candles.at(-1).time === X1, R.dailyNew);
  check('daily: the view moves on by the new candle', s2.range && Math.abs((s2.range.to - r0.to) - 1) < .01 && Math.abs((s2.range.from - r0.from) - 1) < .01, R.dailyNew);
  check('daily: the badge after the build', BADGE.test(s2.badge || ''), s2.badge);

  // the user holds the mouse down: no build; after: one
  const box = await p.locator('#chart').boundingBox();
  await p.mouse.move(box.x + box.width * .5, box.y + box.height * .5); await p.mouse.down();
  LIVE.push([D('BBRI', nextDay(X, 2), 1, 2, 1, 2, 1)]);
  await p.waitForTimeout(3000);
  const held = (await probe(p)).n;
  await p.mouse.up(); await p.mouse.move(1, 1);
  const later = await until(p, n => __terminalLive.n() > n, held, 25000);
  R.dailyHeld = { held, n0:s2.n, later };
  check('daily: no build while the mouse is held down', held === s2.n, R.dailyHeld);
  check('daily: the build follows once the user lets go', later, R.dailyHeld);

  // the worker stops: the stream ends and the next snapshot says so
  LIVE.worker = false; LIVE.drop();
  const paused = await until(p, () => /^Live data paused/.test(document.querySelector('.tf-note.live-note')?.textContent || ''), null, 10000);
  LIVE.worker = true; LIVE.drop();
  const back = await until(p, re => new RegExp(re).test(document.querySelector('.tf-note.live-note')?.textContent || ''), BADGE.source, 10000);
  R.dailyPaused = { paused, back, requests:LIVE.requests.length };
  check('daily: a stopped worker is said (paused), and live again after', paused && back, R.dailyPaused);
  await ctx.close();
}

/* ---- 1b. reduced motion (C14): a viewer who asked for less motion gets the jump ---- */
{
  LIVE.bars = LIVE.bars.filter(x => x.tf !== 'D' || x.b <= dayB(X));
  LIVE.bars = LIVE.bars.map(x => x.tf === 'D' && x.t === 'BBRI' && x.b === dayB(X) ? fromRow('BBRI', px.BBRI.at(-1)) : x);
  const { ctx, p } = await open('D', {}, { reducedMotion:'reduce' });
  const s0 = await probe(p), row = px.BBRI.at(-1);
  const up = { ...fromRow('BBRI', row), h:row[2] + 300, c:row[2] + 250, seq:seq++ };
  LIVE.push([up]);
  const drawn = await until(p, d => __terminalLive.draws > d, s0.draws);
  const now = await p.evaluate(() => ({ glide:{ ...__terminalLive.glide }, shown:__terminalLive.shown() }));
  R.reducedMotion = { drawn, ...now };
  check('reduced motion: the change is drawn at once, without a glide (C14)', drawn && now.glide.started === 0 && same(now.shown.close, up.c) && same(now.shown.high, up.h), R.reducedMotion);
  await ctx.close();
}

/* ---- 2. weekly: the running week from stored and live sessions ---- */
{
  LIVE.bars = LIVE.bars.filter(x => x.tf !== 'D' || x.b <= dayB(X));
  LIVE.bars = LIVE.bars.map(x => x.tf === 'D' && x.t === 'BBRI' && x.b === dayB(X) ? fromRow('BBRI', px.BBRI.at(-1)) : x);
  const { ctx, p } = await open('W');
  const monday = (() => { const t = new Date(X + 'T00:00:00Z'); return new Date(t.getTime() - ((t.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10) })();
  const week = px.BBRI.filter(r => r[0] >= monday && r[0] <= X);
  const want = { open:week[0][1], high:Math.max(...week.map(r => r[2])), low:Math.min(...week.map(r => r[3])), close:week.at(-1)[4] };
  const s0 = await probe(p);
  R.weekly = { last:s0.candles.at(-1), want, sessions:week.length };
  check('weekly: the running week is its stored and live sessions', ['open', 'high', 'low', 'close'].every(k => same(s0.candles.at(-1)[k], want[k])), R.weekly);
  const up = { ...fromRow('BBRI', px.BBRI.at(-1)), h:want.high + 500, c:want.high + 400, seq:seq++ };
  LIVE.push([up]);
  const drawn = await until(p, d => __terminalLive.draws > d, s0.draws);
  const s1 = await probe(p);
  R.weeklyChange = { drawn, last:s1.candles.at(-1), n:[s0.n, s1.n] };
  check('weekly: a live change rebuilds the week in place', drawn && s1.n === s0.n && same(s1.candles.at(-1).high, up.h) && same(s1.candles.at(-1).close, up.c) && same(s1.candles.at(-1).open, want.open), R.weeklyChange);
  await ctx.close();
}

/* ---- 3. 15 minutes ---- */
if (ixCut.BBRI?.length) {
  const { ctx, p } = await open('15m');
  const s0 = await probe(p, ixCut.BBRI.length);
  const key = r => new Date((r[0] + 25200) * 1000).toISOString().slice(0, 16);
  const eq = s0.candles.every((c, k) => { const r = ixCut.BBRI[k]; return c.time === key(r) && same(c.open, r[1]) && same(c.high, r[2]) && same(c.low, r[3]) && same(c.close, r[4]) });
  R.m15 = { n:s0.n, liveBars:ixCut.BBRI.length, first:s0.candles[0], last:s0.candles.at(-1), badge:s0.badge };
  check('15M: the live session\'s bars are the stored ones (1:1 with storage)', eq, R.m15);
  check('15M: the badge keeps the note\'s head', /^15M history from .+ · Live · 10 min delay · updated \d\d:\d\d:\d\d WIB$/.test(s0.badge || ''), s0.badge);
  await p.screenshot({ path:join(SP, 'live_15m.png') });
  const lastRow = ixCut.BBRI.at(-1);
  const up = { ...M15('BBRI', lastRow, 'live'), h:lastRow[2] + 100, c:lastRow[2] + 90 };
  LIVE.push([up]);
  const drawn = await until(p, d => __terminalLive.draws > d, s0.draws);
  const s1 = await probe(p);
  R.m15Change = { drawn, ms:+s1.ms.toFixed(2), last:s1.candles.at(-1) };
  check('15M: a change of the newest bar is drawn in place', drawn && s1.n === s0.n && same(s1.candles.at(-1).close, up.c), R.m15Change);
  check(`15M: the change in place within ${BUDGET_MS} ms`, s1.ms <= BUDGET_MS, s1.ms);
  const nb = { ...M15('BBRI', [lastRow[0] + 900, up.c, up.c + 5, up.c - 5, up.c, 1000], 'live') };
  LIVE.push([nb]);
  const built = await until(p, n => __terminalLive.n() > n, s0.n, 25000);
  const s2 = await probe(p);
  const marks = await p.evaluate(() => { const at = n => performance.getEntriesByName('terminal:' + n).at(-1)?.startTime; return { build:at('live build'), drawn:at('live candles drawn') } });
  R.m15New = { built, n:[s0.n, s2.n], last:s2.candles.at(-1), buildMs:marks.drawn && marks.build ? Math.round(marks.drawn - marks.build) : null };
  check('15M: a new bar builds the page again with it', built && s2.n === s0.n + 1 && s2.candles.at(-1).time === key([nb.b]), R.m15New);
  // C14: the new candle grows from its open and ends on its real values
  const grown = await until(p, () => __terminalLive.glide.started > 0 && __terminalLive.glide.ended >= __terminalLive.glide.started, null, 3000);
  const g2 = R.m15Grow = { grown, ...(await p.evaluate(() => ({ glide:{ ...__terminalLive.glide }, end:__terminalLive.shown() }))) };
  check('15M: the new candle grows from its open and ends on its real values (C14)', grown && g2.glide.started >= 1
    && same(g2.end.open, nb.o) && same(g2.end.high, nb.h) && same(g2.end.low, nb.l) && same(g2.end.close, nb.c), g2);
  // solution B: the bar after nb never comes; the one after that links to it. Not drawn, no build, the badge says why;
  // nb, before the hole, stays (UD208 a)
  const skip = { ...M15('BBRI', [nb.b + 1800, nb.c, nb.c + 5, nb.c - 5, nb.c, 1000], 'live'), p:nb.b + 900 };
  LIVE.push([skip]);
  const STOPPED = /Live stopped at \w{3} \d\d \w{3} \d\d:\d\d · live feed missed bars; back after the next price update/;
  const noteText = () => document.querySelector('.tf-note.live-note')?.textContent || document.querySelector('.tf-note')?.textContent || '';
  const off = await until(p, `${STOPPED}.test((${noteText})())`, null, 10000);
  await p.waitForTimeout(3000);
  const s3 = await probe(p);
  R.m15Gap = { off, n:[s2.n, s3.n], last:s3.candles.at(-1), badge:await p.evaluate(noteText) };
  check('15M: a bar after a missed one is not drawn, no build, the bars before the hole stay, and the badge says why (solution B, UD208 a)',
    off && s3.n === s2.n && s3.candles.at(-1).time === key([nb.b]), R.m15Gap);
  await p.screenshot({ path:join(SP, 'live_15m_gap.png') });
  // UD208 a: a reload keeps the bars before the hole (the snapshot holds nb and the bar after the hole)
  await p.reload();
  await p.waitForFunction(() => window.__terminalLive && window.__flowAll, null, { timeout:60000 });
  const back = await until(p, `${STOPPED}.test((${noteText})())`, null, 10000);
  const s4 = await probe(p);
  R.m15GapReload = { back, n:[s2.n, s4.n], last:s4.candles.at(-1), badge:await p.evaluate(noteText) };
  check('15M: after a reload the bars before the hole are drawn again and the one after it is not (UD208 a)',
    back && s4.n === s2.n && s4.candles.at(-1).time === key([nb.b]), R.m15GapReload);
  await ctx.close();
}

await b.close(); close();
console.log(JSON.stringify(R, null, 1));
console.log('errs', JSON.stringify(errs));
if (errs.length) bad.push(`page errors: ${errs.length}`);
if (bad.length) { console.log('FAIL\n' + bad.join('\n')); process.exit(1) }
console.log('PASS');
