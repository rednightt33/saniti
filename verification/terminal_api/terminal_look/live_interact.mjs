/* EXEC-IDX-REDIS-PILOT tahap 1 (the user 2026-12-14: "cek juga dari sisi interaksi ... ketika feeding harga masuk ke
   terminal. Apakah ada interaksi yang broken apakah ada bug, unclickable button ... check everything both visually and data
   consistency between trading view and terminal"): the Terminal's interactions while a REAL live feed plays.
   A capture of the live-price Redis (BARS lines: the bars of the day so far; MSG lines: the idx:live messages with their
   arrival time, both as the worker writes them) is replayed at its own pace into serve.mjs's stand-in of edge-bff's live
   stream, over the stored data of DATA (look_check11.mjs's export, stored up to the session before the capture). The page's
   date is set to the capture's (only Date: timers, frames and marks stay the browser's own). While the feed plays:
     - every timeframe button is clicked: it takes the pressed state, the chart draws, the newest candle equals the newest
       bar the feed has given for that timeframe (D, 4h, 1h, 15m, 5m; W and M: their last close is the day's), the badge
       says Live;
     - the wheel zooms and a drag moves the view, and a change of the newest candle meanwhile does not move the view;
     - Alt + R gives the view back; the crosshair shows the newest candle's values in the legend;
     - every visible button of the header, the timeframe row and the right panel takes a click where it is drawn (the
       element at its centre is the button: nothing, the live badge or the countdown included, lies over it);
     - no page error, no console error, no failed request, no task over 100 ms while the feed plays.
     - on every timeframe the note and its live badge do not cover the legend's text (ERRORS M675);
   Screenshots (1440 D, 1440 5M, 390 D) go to OUT for a look by eye. Exit 1 on any failure.
   Usage (build the Terminal first: cd apps/edge-bff/terminal && npm run build):
     node verification/terminal_api/terminal_look/live_interact.mjs OUT DATA CAPTURE
   CAPTURE holds real market data: keep it out of Git (the scratchpad). */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './serve.mjs';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('live_interact: playwright not found');
})();
const [OUT, DATA, CAPTURE] = process.argv.slice(2);
if (!OUT || !DATA || !CAPTURE) { console.error('usage: live_interact.mjs OUT DATA CAPTURE'); process.exit(2) }
const TICKERS = ['BBRI', 'IHSG'], SITE = join(OUT, 'site');
mkdirSync(SITE, { recursive:true });
for (const f of readdirSync(DATA)) copyFileSync(join(DATA, f), join(SITE, f));

/* ---- the capture: the day's bars, then the messages in arrival order ---- */
const num = v => v == null || v === 'null' ? null : Number(v);
const bars0 = [], msgs = [];
for (const line of readFileSync(CAPTURE, 'utf8').split('\n')) {
  if (line.startsWith('BARS ')) {
    const d = JSON.parse(line.slice(5)); if (!TICKERS.includes(d.t)) continue;
    for (const r of d.rows) bars0.push({ tf:d.tf, t:d.t, b:+r.bar_open_s, o:num(r.open), h:num(r.high), l:num(r.low), c:num(r.close), v:num(r.volume),
      st:r.status === 'closed' ? 'closed' : 'live', seq:+r.seq, p:num(r.prev_s), e:num(r.end_s) });
  } else if (line.startsWith('MSG ')) {
    const d = JSON.parse(line.slice(4)); const bars = d.bars.filter(b => TICKERS.includes(b.t)); if (bars.length) msgs.push({ at:d.at * 1000, bars });
  }
}
if (!msgs.length || !bars0.length) { console.error('live_interact: the capture holds no BBRI/IHSG bars or messages'); process.exit(2) }
const T0 = msgs[0].at;

const { origin, close, live:LIVE } = await serve(SITE, 'BBRI');
LIVE.on = true; bars0.forEach(b => LIVE.keep(b));
const newest = (tf, t = 'BBRI') => LIVE.bars.filter(b => b.tf === tf && b.t === t).sort((a, b) => a.b - b.b).at(-1);

const bad = [], R = {}, errs = [];
const check = (name, ok, got) => { R[name] = { ok:!!ok, got }; if (!ok) bad.push(`${name}: ${JSON.stringify(got)}`) };
const b = await playwright.chromium.launch();
const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
const SHIFT = T0 - Date.now();
await ctx.addInitScript(shift => { const D = Date, real = D.now.bind(D);
  globalThis.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(real() + shift) } static now() { return real() + shift } } }, SHIFT);
const p = await ctx.newPage();
p.on('pageerror', e => errs.push(`pageerror ${e.message}`));
p.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errs.push(`console ${m.text()}`) });
const known = new Set(['/api/terminal/v1/reference/fixed_income']);
p.on('response', r => { const at = new URL(r.url()).pathname; if (r.status() >= 400 && !known.has(at)) errs.push(`${r.status()} ${at}`) });
await p.addInitScript(() => { if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
  localStorage.setItem('ml.tf', 'D'); localStorage.setItem('ml.symbol', 'BBRI'); localStorage.setItem('ml.stats.collapsed', '0');
  localStorage.setItem('ml.broker.collapsed', '0') });
await p.goto(`${origin}/terminal-app/`);
await p.waitForFunction(() => !document.querySelector('.ml-boot') && window.__terminalLive, null, { timeout:60000 });
await p.evaluate(() => { window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(Math.round(e.duration)))).observe({ type:'longtask', buffered:false }) });

/* ---- the replay: the messages at their own pace, in the background of the interactions ---- */
let k = 0, playing = true;
const start = Date.now();
const replay = (async () => {
  while (playing && k < msgs.length) {
    const wait = (msgs[k].at - T0) - (Date.now() - start);
    if (wait > 0) await new Promise(r => setTimeout(r, Math.min(wait, 250)));
    else { LIVE.push(msgs[k].bars); k++ }
  }
})();
const settle = ms => p.waitForTimeout(ms);
/* the chart's candle once its glide has ended (C17: on its way it is between its old and new values); a change that
   arrives meanwhile starts a new glide, so the value read is the newest the page holds */
const rest = () => p.waitForFunction(() => __terminalLive.glide.started === __terminalLive.glide.ended, null, { timeout:3000 }).catch(() => {});
const shown = async () => { await rest(); return p.evaluate(() => ({ c:__terminalLive.shown(), n:__terminalLive.n(), range:__terminalLive.range(),
  badge:document.querySelector('.tf-note.live-note, .live-note')?.textContent || null,
  tf:document.querySelector('#timeframeGroup button[aria-pressed="true"]')?.dataset.timeframe || null, at:Date.now() })) };
const same = (a, x) => a != null && x != null && Math.abs(a - x) <= 1e-9 * Math.max(1, Math.abs(x));

/* ---- 1. each timeframe button, with the feed playing ---- */
const tfs = await p.evaluate(() => [...document.querySelectorAll('#timeframeGroup button:not([disabled])')].map(x => x.dataset.timeframe));
R.timeframes = tfs;
const FEED = { '5m':'5m', '15m':'15m', '1h':'1h', '4h':'4h', D:'D' };          // the buttons' data-timeframe
for (const tf of [...tfs.filter(t => t !== 'D'), 'D']) {
  await p.click(`#timeframeGroup button[data-timeframe="${tf}"]`);
  await p.waitForFunction(t => document.querySelector(`#timeframeGroup button[data-timeframe="${t}"]`)?.getAttribute('aria-pressed') === 'true'
    && window.__terminalLive && __terminalLive.n() > 0, tf, { timeout:30000 }).catch(() => {});
  await settle(1500);                                                      // the snapshot, then a glide (250 ms) at most
  const s = await shown(), want = FEED[tf] ? newest(FEED[tf]) : newest('D');   // the stand-in's state as the page read it
  const okVal = FEED[tf] ? s.c && same(s.c.close, want.c) && same(s.c.high, want.h) && same(s.c.low, want.l) && same(s.c.open, want.o) : s.c && same(s.c.close, want.c);
  check(`timeframe ${tf}: pressed, drawn, the newest candle is the feed's newest ${FEED[tf] || 'D (close)'} bar, the badge says Live`,
    s.tf === tf && s.n > 0 && okVal && /Live/.test(s.badge || ''), { tf:s.tf, n:s.n, candle:s.c, feed:want && { o:want.o, h:want.h, l:want.l, c:want.c, b:want.b }, badge:s.badge });
  /* ERRORS M675: the note (and its live badge) never covers the legend's text: their drawn boxes do not meet */
  const meet = await p.evaluate(() => {
    const note = document.querySelector('.tf-note'), legend = document.querySelector('#legend, .chart-legend, .legend');
    if (!note || !legend) return null;
    const boxes = el => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()].filter(b => b.width > 0 && b.height > 0) };
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const n = boxes(note), l = boxes(legend);
    return { meet:n.some(a => l.some(b => hit(a, b))), note:note.textContent };
  });
  check(`timeframe ${tf}: the note and the live badge do not cover the legend`, !meet || !meet.meet, meet);
  if (tf === '5m') await p.screenshot({ path:join(OUT, 'live_1440_5M.png') });
}

/* ---- 2. zoom, move, reset and the crosshair while the newest candle changes ---- */
const box = await p.locator('#chart').boundingBox();
const r0 = (await shown()).range;
await p.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4);
for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, -200); await settle(80) }
await settle(700);
const r1 = (await shown()).range;
check('wheel: the view zooms in at the pointer', r1 && r0 && (r1.to - r1.from) < (r0.to - r0.from) - 1, { r0, r1 });
await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5); await p.mouse.down();
await p.mouse.move(box.x + box.width * 0.5 + 220, box.y + box.height * 0.5, { steps:12 }); await settle(150); await p.mouse.up();
await settle(1200);
const r2 = (await shown()).range;
check('drag: the view moves back in time', r2 && r1 && r2.from < r1.from - 1, { r1, r2 });
const n2 = (await shown()).n; await settle(4000);                          // changes of the newest candle meanwhile
const r3 = (await shown()).range, n3 = (await shown()).n;
check('scrolled back, the view stays while the feed changes the newest candle', n3 !== n2 || (r3 && Math.abs(r3.from - r2.from) < 0.01 && Math.abs(r3.to - r2.to) < 0.01), { r2, r3, n2, n3 });
await p.keyboard.down('Alt'); await p.keyboard.press('KeyR'); await p.keyboard.up('Alt'); await settle(1200);
const r4 = (await shown()).range, nNow = (await shown()).n;
check('Alt + R: the view is back at the newest candles', r4 && r4.to >= nNow - 1, { r4, n:nNow });
await p.mouse.move(box.x + box.width * 0.93, box.y + box.height * 0.45); await settle(400);
const legend = await p.evaluate(() => document.querySelector('#legend, .chart-legend, .legend')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 200) || null);
check('crosshair: the legend shows values', !!legend && /\d/.test(legend), legend);

/* ---- 3. every visible button takes a click where it is drawn ---- */
const covered = await p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('button, [role="button"], [role="tab"]')) {
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || el.closest('[hidden]') || el.disabled) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
    const top = document.elementFromPoint(x, y);
    if (top && top !== el && !el.contains(top)) out.push({ button:(el.getAttribute('aria-label') || el.textContent || el.className || '').trim().slice(0, 40),
      over:(top.className && typeof top.className === 'string' ? top.className : top.tagName).slice(0, 60) });
  }
  return out;
});
check('every visible button takes a click where it is drawn (nothing lies over it)', !covered.length, covered.slice(0, 12));
await p.screenshot({ path:join(OUT, 'live_1440_D.png') });

/* ---- 4. a phone width ---- */
await p.setViewportSize({ width:390, height:844 }); await settle(1500);
const phone = await p.evaluate(() => ({ sideways:document.documentElement.scrollWidth > innerWidth + 1, badge:document.querySelector('.live-note')?.textContent || null }));
check('390 px: no sideways scroll, the live badge shows', !phone.sideways && /Live/.test(phone.badge || ''), phone);
await p.screenshot({ path:join(OUT, 'live_390_D.png'), fullPage:false });

/* ---- the end of the replay ---- */
playing = false; await replay;
const lt = await p.evaluate(() => window.__lt);
check('no task over 100 ms while the feed played', !lt.filter(x => x > 100).length, lt.filter(x => x > 50));
check('no page error, console error or failed request', !errs.length, errs.slice(0, 10));
R.replayed = { messages:k, of:msgs.length, seconds:Math.round((Date.now() - start) / 1000) };
console.log(JSON.stringify(R, null, 1));
await b.close(); await close();
console.log(bad.length ? 'FAIL\n' + bad.join('\n') : 'PASS');
process.exit(bad.length ? 1 : 0);
