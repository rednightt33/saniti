/* EXEC-MOBILE-LOOK stage 3: the Terminal on a phone (apps/edge-bff/terminal/src/app/phone.ts), on made-up rows of one stock, in a frame of a page that
   says, as EDGE does, that its bar draws the head (data-phone-bar).
     cd apps/edge-bff/terminal && npm run build, then: node verification/mobile_look/terminal_check.mjs     (SHOTS=<dir> keeps pictures) */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadPlaywright } from '../../docs/known-slop/probe/slop_probe.mjs';
import { axisFinger } from '../charts/axis_finger.mjs';
import { serve } from '../terminal_api/terminal_look/serve.mjs';

const SHOTS = process.env.SHOTS, BAR = 52; let bad = 0;
const ok = (w, c, more = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', w, c ? '' : more) };
/** two years of a made-up stock, its index and eight brokers, whose data ends some days before the prices */
function madeUp() {
  const D = mkdtempSync(join(tmpdir(), 'phone-')), save = (n, o) => writeFileSync(join(D, n), JSON.stringify(o)); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, days = [];
  for (const d = new Date(Date.UTC(2025, 0, 2)); d < new Date(Date.UTC(2026, 11, 31)); d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6) days.push(d.toISOString().slice(0, 10));
  const px = p => days.map(d => { const o = p; p = Math.max(50, Math.round(p * (1 + (r() - .5) * .04))); return [d, o, Math.max(o, p) + 20, Math.min(o, p) - 20, p, Math.round(1e8 * (.5 + r()))] }), P = px(4000), B = ['YP', 'PD', 'XL', 'CC', 'AK', 'BK', 'ZP', 'NI'], bk = [];
  P.slice(0, -5).forEach(([d, , , , c]) => { for (const b of B) for (const i of ['Domestic', 'Foreign']) { const l = Math.round(1e5 * r()), m = Math.round(1e5 * r()); bk.push([d, b, i, 'RG', l * 100 * c, m * 100 * c, l, m, false, 40, 40]) } });
  save('px_BBRI.json', { rows: P }); save('px_IHSG.json', { rows: px(7000) }); save('bk_BBRI.json', { rows: bk }); save('brokers.json', B.map(b => [b, `${b} Sekuritas`, 'Mixed'])); return D;
}
const S = await serve(madeUp(), 'BBRI'), b = await loadPlaywright().chromium.launch(), sleep = ms => new Promise(r => setTimeout(r, ms));
async function open(w, h, phone) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone }), p = await c.newPage(); p.setDefaultTimeout(7000); p.on('pageerror', e => ok(`${w} no script error`, false, e.message));
  await p.route(S.origin + '/host', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><html ${phone ? 'data-phone-bar' : ''}><meta name="viewport" content="width=device-width"><style>body{margin:0}iframe{position:fixed;left:0;top:${BAR}px;width:100%;height:calc(100% - ${BAR}px);border:0}</style><script>addEventListener('message',e=>{if(e.data?.type==='edge-head')window.head=e.data.head})</script><iframe src="/terminal-app/?in=edge"></iframe>` }));
  await p.goto(S.origin + '/host'); const f = p.frames()[1] ?? await p.waitForEvent('frameattached');
  await f.waitForFunction(() => !document.querySelector('.ml-boot') && document.querySelector('#chart canvas') && !document.documentElement.classList.contains('view-pending'), null, { timeout: 20000 }); await sleep(1000);
  return { p, f, w, shot: n => SHOTS && p.screenshot({ path: join(SHOTS, `terminal_${w}_${n}.png`) }) };
}
const foot = n => `.ph-bar button:nth-child(${n})`, tap = async (f, q) => { await f.locator(q).first().tap(); await sleep(350) };
const plot = f => f.evaluate(() => { const c = [...document.querySelector('#chart tr').children].map(e => e.offsetWidth); return { left: c[0], width: c[1], right: c[2] } });
/** nothing drawn past the screen's sides, and the sheet's own controls whole in it */
const whole = f => f.evaluate(() => [...document.querySelectorAll('.ps *,.ph-bar *,.idlg *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && !e.closest('.ph-ops,svg') && (r.left < -1 || r.right > innerWidth + 1) }).map(e => e.className || e.tagName).slice(0, 4));

async function phone(w, h) {
  const t = await open(w, h, true), { p, f, shot } = t, say = (x, c, m) => ok(`${w} ${x}`, c, m); await shot('open');
  const a = await plot(f); say('the chart starts right after its prices and ends at the screen', a.left < 60 && a.right === 0 && a.width > w - 62, JSON.stringify(a));
  const head = await p.evaluate(() => window.head); say('its name\'s dates are EDGE\'s bar\'s', head?.dates.map(d => d.short).join() === 'Prices 30 Dec,Broker 23 Dec' && head.dates[1].tone === 'warn', JSON.stringify(head));
  say('the toolbar and the drawing tools are not on the chart', await f.evaluate(() => getComputedStyle(document.querySelector('.tvbar')).visibility === 'hidden' && !document.querySelector('.dr-bar').offsetWidth));
  say('five buttons of 44 px at the foot, on the screen', await f.evaluate(() => { const q = [...document.querySelectorAll('.ph-bar button')].map(e => e.getBoundingClientRect()); return q.length === 5 && q.every(r => r.height === 44 && r.right <= innerWidth && r.bottom <= innerHeight) }));
  // indicators: through the list to the window as it was
  await tap(f, foot(4)); await f.locator('.ps-btn.pri').tap(); await f.locator('.im-search input').waitFor();
  for (const n of ['Exponential Moving Average', 'EDGE Price Structure V2', 'EDGE Price Action BUY', 'Relative Strength Index', 'MACD']) { await f.fill('.im-search input', n); await sleep(250); await f.evaluate(n => document.querySelector(`.im-list [aria-label="Add ${n}"]`).click(), n); await sleep(250) }
  await f.evaluate(() => document.querySelector('.im-x').click()); await sleep(700); await shot('names');
  const names = await f.evaluate(() => [...document.querySelectorAll('.chart-legend .ind-row')].map(r => { const b = r.getBoundingClientRect(), k = r.querySelector('.ind-k'); return { t: k.textContent, h: b.height, r: b.right, cut: k.scrollWidth > k.clientWidth + 1, buttons: [...r.querySelectorAll('button')].filter(x => x.offsetWidth).length } }));
  say('a name is one line without buttons, inside the screen; a short one whole', names.length === 4 && names.every(n => n.h === 22 && n.r <= w && !n.buttons) && names.filter(n => /^(Volume|EMA)/.test(n.t)).every(n => !n.cut), JSON.stringify(names));
  say('with panes the chart is as wide', (await plot(f)).right === 0);
  const pane = () => f.evaluate(() => Math.round(document.querySelectorAll('#chart tr')[2].getBoundingClientRect().height)), high = await pane();
  await f.locator('.ind-row.in-pane .ind-k').first().tap(); await sleep(600); const low = await pane(); await f.locator('.ind-row.in-pane .ind-k').first().tap(); await sleep(600);
  say('a pane folds and opens by its name', low < high && low < 40 && await pane() > low, `${high} ${low}`);
  await tap(f, '.chart-legend .ind-row .ind-k'); await shot('list'); say('a name on the chart opens the list, all six in it', await f.locator('.ph-ind').count() === 6);
  const inks = await f.evaluate(() => [...document.querySelectorAll('.ind-row')].map((r, i) => { const s = r.querySelector(':scope > b > span[style*=color]'); return !s || /--text-/.test(s.style.color) || getComputedStyle(s).color === getComputedStyle(document.querySelectorAll('.ph-ind i')[i]).backgroundColor }));
  say('each stands beside the colour of its line, a black one too', inks.every(Boolean), inks.join());
  await tap(f, '.ph-ind:nth-child(4) [data-eye]'); say('its eye hides it', await f.evaluate(() => document.querySelectorAll('.ph-ind.off').length === 1 && getComputedStyle(document.querySelector('.ind-row[data-def=price_action_buy]')).display === 'none' && document.querySelector('.ph-hid').textContent === '1'));
  await tap(f, '.ph-ind:nth-child(4) [data-eye]'); say('and shows it again', await f.evaluate(() => !document.querySelector('.ph-ind.off') && document.querySelector('.ph-hid').hidden));
  // the settings: a draft until Ok, the way back, what the line's other buttons do
  const len = () => f.evaluate(() => document.querySelector('.ind-row[data-def=ema] .ind-set').textContent);
  await tap(f, '.ph-ind:nth-child(2) .ph-name'); await shot('settings');
  say('the settings come from below, no keyboard, whole on the screen', await f.evaluate(() => { const r = document.querySelector('.idlg').getBoundingClientRect(); return Math.round(r.bottom) === innerHeight && r.left === 0 && r.width === innerWidth && !document.activeElement.matches('input') }) && !(await whole(f)).length, (await whole(f)).join());
  await tap(f, '.ph-step button:last-child'); say('+ changes the number on the chart', /\(21, /.test(await len()), await len());
  await tap(f, '.ph-back'); say('back leaves it as it was and shows the list', /\(20, /.test(await len()) && await f.locator('.ph-ind').count() === 6, await len());
  await tap(f, '.ph-ind:nth-child(2) .ph-ib'); await tap(f, '.ph-step button:first-child'); await tap(f, '.idlg-foot [data-act=ok]'); say('Ok keeps it', /\(19, /.test(await len()), await len());
  await tap(f, foot(4)); await tap(f, '.ph-ind:nth-child(6) .ph-name'); const acts = await f.evaluate(() => [...document.querySelectorAll('.ph-acts button')].map(x => x.textContent.trim())); say('a pane\'s settings hold Move up and Remove', acts.includes('Move up') && acts.at(-1) === 'Remove', acts.join());
  await f.evaluate(() => [...document.querySelectorAll('.ph-acts button')].at(-1).click()); await sleep(500); say('Remove takes it off', await f.evaluate(() => !document.querySelector('.ind-row[data-def=macd]')));
  // timeframe, more, draw, flow
  await tap(f, '.ph-tf'); await shot('timeframe'); say('the timeframes are the toolbar\'s', await f.evaluate(() => [...document.querySelectorAll('.ps .ph-ops button')].map(x => x.textContent).join() === [...document.querySelectorAll('#timeframeGroup button')].map(x => x.textContent).join()));
  await tap(f, '.ps-x'); await tap(f, foot(5)); await shot('more');
  const missed = await f.evaluate(() => { const has = document.querySelector('.ps').textContent; return [...document.querySelectorAll('.tvbar button:not(#statsOpen):not(#symSearch):not(#indBtn)')].filter(x => getComputedStyle(x).display !== 'none' && !x.closest('#timeframeGroup,[role=group]')).map(x => x.querySelector('[data-text]')?.dataset.text || x.getAttribute('aria-label') || x.textContent.trim()).filter(n => !has.includes(n)) });
  say('More offers all that is on the toolbar, whole on the screen', !missed.length && !(await whole(f)).length, missed.join());
  await tap(f, '.ph-grp button:nth-child(2)'); say('Line draws the line', await f.evaluate(() => document.querySelector('#styleGroup [data-style=line]').classList.contains('active') && !document.querySelector('.ps')));
  const before = (await f.locator('#chart').boundingBox()).height; await tap(f, foot(3)); await sleep(300); await shot('draw');
  say('Draw brings the tools above the foot, the chart ends over them', await f.evaluate(() => { const r = document.querySelector('.dr-bar').getBoundingClientRect(), c = document.querySelector('.shell').getBoundingClientRect(); return r.height === 44 && r.width === innerWidth && Math.round(r.bottom) === innerHeight - 52 && c.bottom <= r.top + 1 }) && (await f.locator('#chart').boundingBox()).height < before);
  await tap(f, '.dr-btn[data-tool=text]'); say('a tool is taken', await f.evaluate(() => document.querySelector('.dr-btn[data-tool=text]').getAttribute('aria-pressed') === 'true')); await tap(f, '.dr-btn[data-tool=text]'); await tap(f, foot(3));
  say('Draw again puts them away', await f.evaluate(() => !document.querySelector('.dr-bar').offsetWidth));
  say('the Flow Timeline says its newest net on one line', await f.evaluate(() => /Rp/.test(document.querySelector('.ph-net').textContent) && document.querySelector('#flowHead').offsetHeight <= 36));
  await tap(f, '.ph-flt'); await shot('flow'); say('its figures and choices are in its sheet', await f.evaluate(() => !!document.querySelector('.ps #flowSummary') && !!document.querySelector('.ps #flBroker') && !!document.querySelector('.ps #tglCum')) && !(await whole(f)).length, (await whole(f)).join());
  await tap(f, '.ps #flBroker .fl-btn'); await shot('flow_brokers'); say('a choice opens whole on the screen', await f.evaluate(() => { const r = document.querySelector('.fl-pop:not([hidden])')?.getBoundingClientRect(), b = document.querySelector('.ps-b').getBoundingClientRect(); return !!r && r.left >= b.left && r.right <= b.right && r.top >= b.top && r.top < innerHeight - 100 }), JSON.stringify(await f.evaluate(() => document.querySelector('.fl-pop:not([hidden])')?.getBoundingClientRect())));
  await tap(f, '.ps-x'); say('they are back in the panel after', await f.evaluate(() => !!document.querySelector('#flowHead #flowSummary') && !!document.querySelector('#flowHead #flowFilters') && !!document.querySelector('#flowBody #tglCum')));
  // another timeframe builds the page again in place: the row, the axes and the head with it
  await tap(f, '.ph-tf'); await f.locator('.ps .ph-ops button', { hasText: 'W' }).tap(); await f.waitForFunction(() => document.querySelector('.ph-tf b')?.textContent === 'W' && !document.querySelector('.ps') && document.querySelector('#chart canvas'), null, { timeout: 9000 }); await sleep(1200);
  const wk = await plot(f); say('a week\'s candles, laid out the same', wk.left < 64 && wk.right === 0 && await f.evaluate(() => document.querySelectorAll('.ph-bar').length === 1 && document.documentElement.dataset.head === 'bar'), JSON.stringify(wk));
  // a finger on the axes (ERRORS M1890), on the chart, a pane of its own and the Flow Timeline where the screen has room for it
  const flowIn = await f.evaluate(() => document.querySelector('#flowChart').offsetHeight > 60), panes = await f.evaluate(() => { const c = document.querySelector('#chart').__smoothNav.chart; return c.panes().map((_, k) => k).filter(k => k && (() => { try { return !!c.priceScale('left', k).getVisibleRange() } catch { return false } })()) });
  if (h > 800) say('a tall screen shows the Flow Timeline, its figures without Rp in the same narrow column (ERRORS M1891)', flowIn && (await plot(f)).left < 64);
  for (const [n, q, o] of [['chart', '#chart', {}], ...panes.slice(0, 1).map(k => ['pane', '#chart', { pane: k }]), ...(flowIn ? [['Flow Timeline', '#flowChart', {}]] : [])]) { const wrong = await axisFinger(p, f, q, o); say(`a finger stretches the axes: ${n}`, !wrong.length, wrong.join('; ')) }
  // the pull
  await tap(f, foot(5)); const g = await f.locator('.ps-h').boundingBox(); await p.mouse.move(w / 2, g.y + 12); await p.mouse.down(); await p.mouse.move(w / 2, g.y + 60, { steps: 4 }); await p.mouse.move(w / 2, g.y + 110, { steps: 4 }); await p.mouse.up(); await sleep(300); say('a pull down closes a sheet', !await f.locator('.ps').count());
  // EDGE's bar away (the phone lying): the Terminal of before
  await p.evaluate(() => document.documentElement.removeAttribute('data-phone-bar')); await sleep(1200); const d = await plot(f);
  say('without EDGE\'s bar it is as before: toolbar, tools, both axes', d.left >= 112 && d.right > 0 && await f.evaluate(() => getComputedStyle(document.querySelector('.tvbar')).visibility === 'visible' && document.querySelector('.dr-bar').offsetWidth === 41 && !document.querySelector('.ph-bar').offsetWidth), JSON.stringify(d));
  await p.evaluate(() => document.documentElement.setAttribute('data-phone-bar', '')); await sleep(1200); const u = await plot(f); say('and back', u.left < 64 && u.right === 0, JSON.stringify(u));
}
/** touches of the browser itself, as a finger's: `path` from the first point on, `rest` ms before it moves */
async function finger(p, path, { wait = 0, before } = {}) {
  const c = await p.context().newCDPSession(p), send = (type, at) => c.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1], id: 1 }] : [] });
  await send('touchStart', path[0]); await sleep(wait); for (const q of path.slice(1)) { await send('touchMove', q); await sleep(16) } await before?.(); await send('touchEnd'); await sleep(350);
}
/** every tool, drawn as the page keeps it: a tap chooses it, by the finger's width, and Remove takes it and no other */
async function drawn(p, f, say, shot) {
  const pick = () => f.evaluate(() => { const e = document.querySelector('.ph-pick'), r = e.getBoundingClientRect(); return r.width ? { t: e.firstChild.textContent, in: r.left >= 0 && r.right <= innerWidth && r.bottom <= document.querySelector('.ph-bar').getBoundingClientRect().top, hit: Math.min(...[...e.querySelectorAll('button')].map(b => b.offsetHeight)) } : null });
  const kinds = await f.evaluate(() => { return ['horizontal-line', 'vertical-line', 'trend-line', 'horizontal-ray', 'ray', 'parallel-channel', 'rectangle', 'fib-retracement', 'long-position', 'price-range', 'date-range', 'date-and-price-range', 'brush', 'text', 'xabcd-pattern'] });
  const wrong = [];
  for (const kind of kinds) {
    /* placed in the middle of the price chart's plot, clear of the names; the place beside it is found by the library's own rule: the nearest point it does not take itself */
    const at = await f.evaluate(kind => { const m = window.marketLabDrawings.manager, { w, h } = m.paneSize(), P = (x, y) => m.dataAt({ x: w * x, y: h * y }), pts = { 1: [P(.5, .7)], 5: [P(.25, .8), P(.4, .62), P(.5, .75), P(.62, .6), P(.75, .8)] };
      m.importJSON('[]'); m.add({ id: 'other', kind: 'horizontal-line', points: [P(.5, .97)], style: { color: '#171717', width: 1 } });
      if (kind === 'brush' || kind === 'text') m.add({ id: 'it', kind, points: kind === 'text' ? pts[1] : pts[5], style: { color: '#171717', width: 1, fontSize: 14 }, ...(kind === 'text' ? { text: 'Note' } : {}) });
      else { m.setTool(kind); for (const [x, y] of { 1: [[.5, .7]], 2: [[.35, .6], [.65, .78]], 3: [[.35, .6], [.65, .7], [.35, .78]], 5: [[.25, .8], [.4, .62], [.5, .75], [.62, .6], [.75, .8]] }[m.spec.pointCount]) if (m.tool()) m.placementClick({ x: w * x, y: h * y }) }
      m.select([]); const it = m.drawings().find(d => d.id !== 'other')?.id;
      const own = (x, y) => m.hitTopmost({ x, y })?.drawing.id === it, box = m.el.getBoundingClientRect(), left = m.chart.priceScale('left').width();
      for (let y = h * .5; y < h * .9; y += 2) for (let x = w * .3; x < w * .8; x += 2) if (!own(x, y) && [[0, 13], [0, -13], [13, 0], [-13, 0]].some(([a, b]) => own(x + a, y + b)) && ![[0, 6], [0, -6], [6, 0], [-6, 0]].some(([a, b]) => own(x + a, y + b))) return { x: box.left + left + x, y: box.top + y };
      return null }, kind);
    const top = await p.evaluate(() => document.querySelector('iframe').getBoundingClientRect().top);
    if (!at) { wrong.push(`${kind}: not on the chart`); continue }
    await finger(p, [[at.x, at.y + top]]); const c = await pick(); if (kind === 'horizontal-line') await shot('chosen');
    if (!c || !c.in || c.hit < 42) { wrong.push(`${kind}: ${JSON.stringify(c)}`); continue }
    await f.locator('.ph-pick button').tap(); await sleep(150);
    const left = await f.evaluate(() => window.marketLabDrawings.manager.drawings().map(d => d.id).join()); if (left !== 'other' || await pick()) wrong.push(`${kind} removed: ${left}`);
  }
  say(`a tap beside a drawing offers its removal, all ${kinds.length} tools`, !wrong.length, wrong.join(' | '));
  await f.evaluate(() => { const m = window.marketLabDrawings.manager; m.select(['other']) }); await sleep(100); const box = await f.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return { x: r.left + r.width * .6, y: r.top + r.height * .3 } });
  const was = await pick(); await finger(p, [[box.x, box.y + await p.evaluate(() => document.querySelector('iframe').getBoundingClientRect().top)]]); say('a tap away from it puts the removal away', was?.t === 'Horizontal line' && !await pick(), JSON.stringify(was));
  await f.evaluate(() => window.marketLabDrawings.manager.importJSON('[]'));
  /* the Flow Timeline and an indicator's pane have drawings of their own */
  await tap(f, foot(4)); await f.locator('.ps-btn.pri').tap(); await f.locator('.im-search input').waitFor(); await f.fill('.im-search input', 'Relative Strength Index'); await sleep(250); await f.evaluate(() => document.querySelector('.im-list [aria-label^="Add Relative Strength Index"]').click()); await f.evaluate(() => document.querySelector('.im-x').click()); await sleep(800);
  if (await f.evaluate(() => document.querySelector('#flowChart').offsetHeight < 60)) { await tap(f, '#flowCollapse'); await sleep(600) }
  for (const [n, q] of [['pane', '#chart tr:nth-child(3)'], ['Flow Timeline', '#flowChart']]) {
    const r = await f.locator(q).first().boundingBox(); if (!r || r.height < 40) { say(`${n}: there to draw on`, false, JSON.stringify(r)); continue }
    const at = [r.x + r.width * .6, r.y + r.height * .55]; await f.evaluate(() => window.marketLabDrawings.manager.setTool('horizontal-line')); await finger(p, [at]); const made = await pick();
    await finger(p, [[at[0], at[1] - 60 > r.y ? at[1] - 30 : at[1] + 30]]); const off = await pick(); await finger(p, [[at[0] - 40, at[1] + 12]]); const c = await pick(); if (c) await f.locator('.ph-pick button').tap(); await sleep(200); await finger(p, [at]);
    say(`${n}: a line just drawn, let go, chosen by a tap 12 px off, removed`, made?.t === 'Horizontal line' && !off && c?.t === 'Horizontal line' && !await pick(), JSON.stringify([made, off, c]));
  }
  /* two taps give the price chart the whole height: the dates stay whole however many panes stand under it */
  const low = () => f.evaluate(() => { const c = document.querySelector('#chart'); return [document.querySelector('#workspace').classList.contains('chart-max'), c.querySelector('table').offsetHeight - c.clientHeight] });
  await f.evaluate(() => { const e = document.querySelector('#chart tr td:nth-child(2)'), r = e.getBoundingClientRect(); e.querySelector('canvas:last-child').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX: r.left + 100, clientY: r.top + 100, detail: 2 })) }); await sleep(900);
  const m = await low(); await shot('whole'); await f.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))); await sleep(700); say('the price chart alone: its dates are not cut', m[0] && m[1] <= 0 && !(await low())[0], JSON.stringify(m));
}
/** the timeframe held: up is longer, down is shorter, the release takes it; a tap still opens the list */
async function held(p, f, say, shot) {
  const now = () => f.evaluate(() => document.querySelector('.ph-tf b').textContent), on = () => f.evaluate(() => { const e = document.querySelector('.ph-strip'), r = e.querySelector('.on')?.getBoundingClientRect(); return e.hidden ? null : { t: e.querySelector('.on').textContent, mid: Math.abs(r.left + r.width / 2 - innerWidth / 2) } });
  const b = await f.locator('.ph-tf').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2, all = await f.evaluate(() => [...document.querySelectorAll('#timeframeGroup button:not(:disabled)')].map(e => e.textContent.trim())), i = all.indexOf(await now());
  const up = n => Array.from({ length: Math.abs(n) * 2 + 1 }, (_, k) => [x, y - Math.sign(n) * k * 12]), settled = t => f.waitForFunction(t => document.querySelector('.ph-tf b')?.textContent === t && !document.querySelector('.ml-switch') && document.querySelector('#chart canvas'), t, { timeout: 20000 }).then(() => sleep(900));
  let s; await finger(p, [[x, y]], { wait: 450, before: async () => { s = await on(); await shot('held') } }); say('the timeframe held shows the strip, its own in the middle; let go it changes nothing', s?.t === all[i] && s.mid < 2 && await now() === all[i] && !await on() && !await f.evaluate(() => document.querySelector('.ps')), JSON.stringify(s));
  const to = i > 0 ? i - 1 : i + 1; await finger(p, up(to - i), { wait: 450, before: async () => { s = await on() } }); await settled(all[to]); say(`the finger ${to < i ? 'down is the shorter' : 'up is the longer'} one, taken at the release`, s?.t === all[to] && await now() === all[to], JSON.stringify([s, all]));
  await finger(p, up(i - to), { wait: 0, before: async () => { s = await on() } }); await settled(all[i]); say('and back the other way, slid at once', s?.t === all[i], JSON.stringify(s));
  await finger(p, [...up(all.length + 2), [x, y - (all.length + 2) * 24 + 24], [x, y - (all.length + 2) * 24 + 26]], { wait: 300, before: async () => { s = await on() } }); say('past the longest it stands there, and the way back starts at once', s?.t === all[all.length - 2], JSON.stringify(s)); await settled(all[all.length - 2]);
  if (all[all.length - 2] !== all[i]) { await f.evaluate(t => [...document.querySelectorAll('#timeframeGroup button')].find(e => e.textContent.trim() === t).click(), all[i]); await settled(all[i]) }
  await tap(f, '.ph-tf'); say('a tap opens the list as before', await f.evaluate(() => /Timeframe/.test(document.querySelector('.ps')?.textContent ?? ''))); await tap(f, '.ps-x');
}
async function touched(w, h) {
  const { p, f, shot } = await open(w, h, true), say = (x, c, m) => ok(`${w} ${x}`, c, m); await drawn(p, f, say, shot); await held(p, f, say, shot);
}
/** the prices do not come: the Terminal's own toolbar stays, so another instrument can be picked */
async function failed() {
  const c = await b.newContext({ viewport: { width: 390, height: 716 }, isMobile: true, hasTouch: true }), p = await c.newPage();
  await p.route(/bucket\/price\//, r => r.fulfill({ status: 503, body: '{}' })); await p.route(S.origin + '/host', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><html data-phone-bar><meta name="viewport" content="width=device-width"><iframe style="position:fixed;inset:0;width:100%;height:100%;border:0" src="/terminal-app/?in=edge"></iframe>' }));
  await p.goto(S.origin + '/host'); await sleep(6000); const f = p.frames()[1]; if (SHOTS) await p.screenshot({ path: join(SHOTS, 'terminal_390_failed.png') });
  ok('390 without its data the toolbar stays', await f.evaluate(() => !document.querySelector('.ph-bar') && getComputedStyle(document.querySelector('.main-col .tvbar')).marginTop === '0px' && document.querySelector('#symbolPill').getBoundingClientRect().top >= 0 && getComputedStyle(document.querySelector('#symbolPill')).visibility === 'visible'));
}
async function desktop() {
  const { f, shot } = await open(1440, 900, false), d = await plot(f); await shot('open');
  ok('1440 a desktop is as it was', d.left >= 112 && await f.evaluate(() => document.documentElement.dataset.head === 'page' && !['.ph-bar', '.ph-hid', '.ph-net', '.ph-flt'].some(q => document.querySelector(q).offsetWidth) && document.querySelector('.tvbar').getBoundingClientRect().top === 0 && document.querySelector('.dr-bar').offsetWidth === 41), JSON.stringify(d));
}
for (const r of await Promise.allSettled([phone(390, 844), phone(360, 640), touched(390, 700), touched(360, 640), desktop(), failed()])) if (r.status === 'rejected') ok('ran to its end', false, String(r.reason).slice(0, 500));
await b.close(); S.close(); console.log(bad ? `FAILED: ${bad}` : 'ALL OK'); process.exit(bad ? 1 : 0);
