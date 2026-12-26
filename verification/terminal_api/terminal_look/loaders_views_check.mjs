/* UD658 (the user 2026-12-26: "kita pakai indikator loader saja ... akan ada 4 tab"; "Terbuka, bangun semua"): Loaders' four
   views on the built Terminal, clicked through as a user does and read from the rendered pixels.

     cd apps/edge-bff/terminal && npm run build && cd -
     node verification/terminal_api/terminal_look/loaders_views_check.mjs [OUT] [DATA]
         DATA: the exported rows look_check11.mjs reads (export_rows.py; real rows stay out of Git)

   What it checks:
   - the box: the head, the four tabs, Hide overlay, one text start, no sideways scroll, at 1440 and at 390 px;
   - each view draws what it names: Lines its cost lines, Profile the loaders' bars from the period's first day and the sellers'
     from its last, the days at the chart's foot (13 % of the pane, the volume off while they show and back after), the zones;
   - UD660: the days green and red, the cards of a day and of a bar, a broker's colour kept over another Top and timeframe;
   - the average tags carry no line of their own; Hide overlay takes the shading alone;
   - a group: Ctrl+click, right-click, Group; its eye; loaders, sellers and groups together in Zone only; three at most; undo;
     kept after a reload; by touch: a held finger picks and opens the menu;
   - a broker picked in the right panel's Top brokers joins Loaders, or is highlighted there; the + of a row changes nothing;
   - Alt+B sets the period alone;
   - beside Broker Inventory: a broker highlighted that only it lists leaves Loaders as it was; a line split by client groups as
     its broker; the keyboard's focus stays on an eye it pressed; 15M: a day's bar as wide and as high over all its candles;
   - ERRORS M1190: the volume's tallest bar in view is 18 % of the pane however it was hidden and shown again.
   Prints the verdict and exits 1 on a failure. */
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const { chromium } = createRequire('/opt/node-tools/')('playwright');
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'loaders-')), DATA = process.argv[3] || process.env.LOOK_DATA || join(OUT, 'look');
mkdirSync(OUT, { recursive:true });
const FROM = process.env.LOOK_FROM || '2026-08-03', TO = process.env.LOOK_TO || '2026-10-30';
const { origin, close } = await serve(DATA, 'BBRI');
const out = [], check = (name, ok, facts) => { out.push({ name, ok:!!ok, facts }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      ${JSON.stringify(facts)}`}`) };
const browser = await chromium.launch(), pageErrors = [];

async function open({ width = 1440, height = 900, params = {}, touch = false, also = [] } = {}) {
  const context = await browser.newContext({ viewport:{ width, height }, ...(touch ? { hasTouch:true, isMobile:true } : {}) }), p = await context.newPage();
  p.setDefaultTimeout(8000); p.on('pageerror', e => pageErrors.push(e.message));
  await p.addInitScript(([from, to, params, also]) => { if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
    localStorage.setItem('ml.chart.max', 'price'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL51', params:{ side:'both', top:'3', lines:true, start:from, end:to, ...params } }, ...also])) }, [FROM, TO, params, also]);
  await p.goto(`${origin}/terminal-app/?in=edge`);
  await p.waitForFunction(() => !document.querySelector('.ml-boot') && document.querySelector('.ind-box tr[data-hl]'), null, { timeout:30000 });
  await p.evaluate(() => { const s = document.getElementById('chart').__smoothNav.chart.timeScale(), r = s.getVisibleLogicalRange(); s.setVisibleLogicalRange({ from:r.to - 165, to:r.to }) });
  await p.waitForTimeout(1200); return p;
}
const BOX = '.ind-box[data-def="FL51"]';
const tab = async (p, v) => { await p.click(`${BOX} .ldb-tabs [data-v="${v}"]`); await p.waitForTimeout(350) };
const rowOf = b => `${BOX} tr[data-hl="${b}"]:not(.ldb-gm) td:nth-child(3)`;
const codes = p => p.$$eval(`${BOX} tr[data-hl]:not(.ldb-gm)`, r => r.map(x => x.dataset.hl));
const pick = async (p, ...bs) => { let n = 0; for (const b of bs) await p.click(rowOf(b), n++ ? { modifiers:['Control'] } : {}); await p.waitForTimeout(150) };
const lit = p => p.$$eval(`${BOX} tr.ldb-hl:not(.ldb-gm)`, r => r.map(x => x.dataset.hl));
const groups = p => p.$$eval(`${BOX} tr[data-g]`, r => r.map(x => ({ name:x.querySelector('.ldb-b').textContent, on:!x.classList.contains('off'), v:[...x.querySelectorAll('td')].slice(1).map(t => t.textContent) })));
const params = p => p.evaluate(() => JSON.parse(localStorage.getItem('ml.ind.v1')).find(x => x.def === 'FL51').params);
/** the price pane's pixels, its size, and where the period's two days stand */
const pane = p => p.evaluate(([from, to]) => {
  const el = document.getElementById('chart'), c = el.__smoothNav.chart, H = c.panes()[0].getHeight(), left = c.priceScale('left').width(), W = c.timeScale().width();
  const shot = c.takeScreenshot(true), k = shot.width / el.getBoundingClientRect().width, px = shot.getContext('2d').getImageData(0, 0, shot.width, shot.height).data;
  const days = c.panes()[0].getSeries().find(s => s.seriesType() === 'Candlestick').data().map(d => String(d.time)), x = d => c.timeScale().timeToCoordinate(days.find(t => t >= d));
  const vol = c.panes()[0].getSeries().find(s => s.seriesType() === 'Histogram' && s.priceScale().options().scaleMargins), r = c.timeScale().getVisibleLogicalRange(); let top = 0;
  for (let i = Math.ceil(r.from); i <= r.to; i++) { const d = vol.dataByIndex(i); if (d?.value) top = Math.max(top, d.value) }
  const count = (hex, x0, x1, y0, y1) => { const n = parseInt(hex.slice(1), 16), R = n >> 16, G = n >> 8 & 255, B = n & 255; let hit = 0;
    for (let y = Math.max(0, Math.round(y0 * k)); y < Math.min(shot.height, y1 * k); y++) for (let X = Math.max(0, Math.round((left + x0) * k)); X < (left + x1) * k; X++) { const i = 4 * (y * shot.width + X);
      if (Math.abs(px[i] - R) + Math.abs(px[i + 1] - G) + Math.abs(px[i + 2] - B) < 14) hit++ } return Math.round(hit / k / k) };
  const a = x(from), b = x(to);
  /* the paints: the first three colours of each side (the bars, the tags; UD660), the band's own white, the days' four tones */
  const mix = (hex, o) => { const n = parseInt(hex.slice(1), 16); return '#' + [n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(255 + (v - 255) * o).toString(16).padStart(2, '0')).join('') };
  const LOAD = ['#f0903a', '#f8dc78', '#a03e74'], SELL = ['#34489c', '#7accf3', '#a873d6'], UP = ['#089981', '#9fd5cb'], DOWN = ['#f23645', '#f8b2b8'], band = mix('#b45309', .035);
  const sum = (list, ...at) => list.reduce((t, h) => t + count(h, ...at), 0), mid = Math.round(H - H * .13 * .37 - 3) + .5;
  return { H, W, a, b, volume:vol.options().visible ? Math.round(1000 * (H - vol.priceToCoordinate(top)) / H) / 10 : null, volFoot:vol.options().visible ? Math.round(H - vol.priceToCoordinate(0)) : null,
    profile:{ load:sum(LOAD, a, (a + b) / 2, 0, H), sell:sum(SELL, (a + b) / 2, b + 1, 0, H), loadRight:sum(LOAD, (a + b) / 2, b, 0, H * .8) },
    /* the days: green over their line, red under it, no broker's colour; `line` how much of the line itself stands there */
    days:{ up:sum(UP, a - 5, b + 5, H * .87, mid - 1), down:sum(DOWN, a - 5, b + 5, mid + 1, H), light:[count(UP[1], a, b, H * .87, mid - 1), count(DOWN[1], a, b, mid + 1, H)], wrong:sum(DOWN, a - 5, b + 5, H * .87, mid - 1) + sum(UP, a - 5, b + 5, mid + 1, H), brokers:sum([...LOAD, ...SELL], a - 5, b + 5, H * .87, H), line:Math.round(100 * count('#a3a3a3', a, b, mid - .5, mid + .5) / (b - a)) },
    band:count(band, a + 2, b - 2, 0, H), group:count('#7a22f0', 0, W, 0, H), zoneInk:{ l:count('#b45309', a + 4, b - 4, 0, H), s:count('#475569', a + 4, b - 4, 0, H), g:count('#7a22f0', a + 4, b - 4, 0, H) },
    /* beside the period, between its edge and the tags: a tag's own line would stand here */
    gap:{ left:sum(LOAD, a - 5, a - 1, 0, H * .8), right:sum(SELL, b + 2, b + 5, 0, H * .8) }, tags:{ left:sum(LOAD, a - 90, a - 6, 0, H * .8), right:sum(SELL, b + 6, b + 90, 0, H * .8) } };
}, [FROM, TO]);
const box = p => p.evaluate(BOX => { const b = document.querySelector(BOX), r = b.getBoundingClientRect(), starts = [...b.querySelectorAll('.ldb-head b, .ldb-tabs .ldb-sg, .ldb-until .ldb-dd-n, .ldb-ctl .ldb-dd:first-child, .ldb-flt .ldb-chk:first-child input, .ldb-grp td')].map(e => { const q = e.getBoundingClientRect(), s = getComputedStyle(e); return Math.round(10 * (q.left - r.left + (e.matches('td') ? parseFloat(s.paddingLeft) : 0))) / 10 });
  const sc = b.querySelector('.ldb-scroll'), t = b.querySelector('.ldb-tabs .ldb-sg'); return { w:r.width, inside:r.left >= 0 && r.right <= innerWidth + .5 && r.top >= 0 && r.bottom <= innerHeight + .5, starts, tabs:[...t.children].map(x => [x.textContent, x.scrollWidth <= x.clientWidth + 1]), tabLines:new Set([...t.children].map(x => Math.round(x.getBoundingClientRect().top))).size, sideways:sc.scrollWidth - sc.clientWidth, page:document.documentElement.scrollWidth - innerWidth } }, BOX);
const shot = (p, n) => p.screenshot({ path:join(OUT, `loaders_${n}.png`) });

/** the cards under the pointer: a day's (the first with both sides), a buyer's and a seller's bar */
const cards = async (p, g) => {
  const o = await p.evaluate(() => { const c = document.getElementById('chart'), r = c.getBoundingClientRect(); return [r.left + c.__smoothNav.chart.priceScale('left').width(), r.top] }), rgb = c => c.match(/\d+/g).join();
  const read = () => p.evaluate(BOX => { const t = document.querySelector('.lv-tip'); if (!t || t.hidden) return null; const col = e => getComputedStyle(e).backgroundColor, r = t.getBoundingClientRect(), own = Object.fromEntries([...document.querySelectorAll(`${BOX} tr[data-hl] .ldb-b`)].map(b => { const s = document.createElement('i'); s.style.background = getComputedStyle(b).getPropertyValue('--c'); document.body.append(s); const v = col(s); s.remove(); return [b.textContent, v] }));
    const num = s => { const m = s.replace('−', '-').match(/^([+-])([\d.,]+)([KMB]?)/); return m ? (m[1] === '-' ? -1 : 1) * parseFloat(m[2].replace(/,/g, '')) * ({ K:1e3, M:1e6, B:1e9 }[m[3]] || 1) : NaN };
    return { inside:r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, head:t.querySelector('b').textContent, note:t.querySelector('.lt-h small')?.textContent, mark:t.querySelector('.lt-h em') && col(t.querySelector('.lt-h em')), own, big:t.querySelector('.lt-v') && [t.querySelector('.lt-v').textContent, getComputedStyle(t.querySelector('.lt-v')).color], at:t.querySelector('.lt-at')?.textContent,
      rows:[...t.querySelectorAll('div:not(.lt-h):not(.lt-v):not(.lt-at)')].map(d => ({ k:d.querySelector('span').textContent, v:d.querySelector('i').textContent, n:num(d.querySelector('i').textContent), c:getComputedStyle(d.querySelector('i')).color, m:d.querySelector('em') && col(d.querySelector('em')), line:d.classList.contains('lt-line') })) } }, BOX);
  const GREEN = '8,127,91', RED = '214,40,57', F = { day:null, bars:[] };
  for (let x = g.a + 4; x < g.b && !F.day; x += 9) { await p.mouse.move(o[0] + x, o[1] + g.H * .95); const c = await read(), up = c?.rows.filter(r => r.n > 0) ?? [], dn = c?.rows.filter(r => r.n < 0) ?? []; if (up.length < 2 || dn.length < 2) continue;
    const falls = l => l.every((r, i) => !i || Math.abs(l[i - 1].n) >= Math.abs(r.n)); F.day = { ...c, ok:c.inside && c.rows.length === up.length + dn.length && c.rows.slice(0, up.length).every(r => r.n > 0) && falls(up) && falls(dn) && up.every(r => rgb(r.c) === GREEN && !r.line) && dn.every((r, i) => rgb(r.c) === RED && r.line === !i) && c.rows.every(r => r.m && r.m === c.own[r.k]) } }
  for (const [x, note, sign, ink] of [[g.a + 3, 'net bought', '+', GREEN], [g.b - 3, 'net sold', '−', RED]]) for (let y = g.H * .1; y < g.H * .8; y += 7) { await p.mouse.move(o[0] + x, o[1] + y); const c = await read(); if (!c?.big) continue;
    F.bars.push({ ...c, ok:c.inside && c.note === note && c.mark === c.own[c.head] && c.big[0].startsWith(sign) && c.big[0].endsWith('lot') && rgb(c.big[1]) === ink && /^at [\d,.]+ – [\d,.]+$/.test(c.at) && c.rows.length === 2 && /^\d+ days?$/.test(c.rows[0].k) && (c.rows[0].k === '1 day') === !c.rows[0].v.includes('–') && c.rows[1].k === 'Avg buy' }); break }
  await p.mouse.move(700, 4); await p.waitForTimeout(80); return F;
};

/** UD660: a broker keeps its colour while it is listed: another Top, another ticker's place, the same broker */
const colours = async () => {
  const p = await open({ params:{ shape:'days' } }), of = () => p.$$eval(`${BOX} tr[data-hl]:not(.ldb-gm) .ldb-b`, e => Object.fromEntries(e.map(x => [x.textContent, getComputedStyle(x).getPropertyValue('--c').trim()])));
  const top = async v => { await p.selectOption(`${BOX} [data-param="top"]`, v); await p.waitForTimeout(400) }, same = (a, b) => Object.keys(a).filter(k => k in b).every(k => a[k] === b[k]);
  const three = await of(); await top('5'); const five = await of(), F = await pane(p); await shot(p, 'top5');
  check('Top 5: every broker its own colour, those of Top 3 as they were', Object.keys(five).length === 10 && new Set(Object.values(five)).size === 10 && same(three, five), [three, five]);
  await p.click(`#timeframeGroup button:text-is("W")`); await p.waitForTimeout(500); await p.waitForFunction(() => !document.querySelector('.ml-boot') && document.querySelector('.ind-box tr[data-hl]'), null, { timeout:20000 }); await p.waitForTimeout(500);
  const week = await of(); check('… and after a change of timeframe', same(five, week) && Object.keys(week).some(k => k in five), [five, week]); await p.context().close();
};

const views = async () => {
  const p = await open(), [A, B, , C, D] = await codes(p), F = {};
  F.box = await box(p);
  check('the box: four tabs on one line, whole; one text start (1 px); inside the window, no sideways scroll', F.box.tabs.map(t => t[0]).join() === 'Lines,Profile + days,Profile + zone,Zone only' && F.box.tabs.every(t => t[1]) && F.box.tabLines === 1
    && Math.max(...F.box.starts) - Math.min(...F.box.starts) <= 1 && F.box.inside && F.box.sideways <= 0, F.box);
  F.lines = await pane(p); await shot(p, 'lines');
  check('Lines: the period shaded, no bars and no days; the volume at 18 % on the pane\'s foot', F.lines.band > 2000 && !F.lines.profile.load && F.lines.days.line < 20 && F.lines.volume === 18 && F.lines.volFoot <= 1, F.lines);
  await tab(p, 'days'); F.days = await pane(p); await shot(p, 'days');
  check('Profile + days: the loaders\' bars from the first day, the sellers\' from the last, neither on the other\'s side', F.days.profile.load > 400 && F.days.profile.sell > 400 && !F.days.profile.loadRight, F.days.profile);
  check('Profile + days: the days in the lowest 13 % of the pane, green over their line and red under it, each in two tones, no broker\'s colour; the volume off while they show (UD660)', F.days.days.up > 300 && F.days.days.down > 300 && F.days.days.light.every(n => n > 60) && !F.days.days.wrong && !F.days.days.brokers && F.days.days.line > 80 && F.days.volume === null, [F.days.days, F.days.volume]);
  F.cards = await cards(p, F.days); await p.screenshot({ path:join(OUT, 'loaders_card.png') });
  check('the day\'s card: each broker in its colour, what was bought green and from the most, a rule, what was sold red and from the most', !!F.cards.day && F.cards.day.ok, F.cards.day);
  check('a bar\'s card: whose it is, its lots first in green or red, the price, how many days from when to when, the average', F.cards.bars.length === 2 && F.cards.bars.every(c => c.ok), F.cards.bars);
  await p.check(`${BOX} [data-param="names"]`); await p.waitForTimeout(300); F.names = await pane(p); await shot(p, 'labels');
  check('Broker labels: the averages beside the period, without a line of their own ("tidak perlu ada garis ini")', F.names.tags.left > 300 && F.names.tags.right > 300 && !F.names.gap.left && !F.names.gap.right, [F.names.tags, F.names.gap]);
  await p.uncheck(`${BOX} [data-param="names"]`); await p.check(`${BOX} [data-param="band"]`); await p.waitForTimeout(300); F.hid = await pane(p); await shot(p, 'no_overlay');
  check('Hide overlay takes the shading alone: the bars and the days stay', F.hid.band < F.days.band / 50 && F.hid.profile.load > 400 && F.hid.days.up > 300, [F.hid.band, F.hid.profile, F.hid.days]);
  await tab(p, 'lines'); check('Hide overlay is on in every view', await p.isChecked(`${BOX} [data-param="band"]`), null); await p.uncheck(`${BOX} [data-param="band"]`);
  await tab(p, 'combo'); F.combo = await pane(p); await shot(p, 'combo');
  check('Profile + zone: the bars, the loaders\' and the sellers\' average line, the volume back at 18 %', F.combo.profile.load > 300 && F.combo.zoneInk.l > 60 && F.combo.zoneInk.s > 60 && F.combo.volume === 18 && F.combo.volFoot <= 1, F.combo);

  /* groups */
  await tab(p, 'zone'); await pick(p, A, B); check('Ctrl+click picks without making a group', (await lit(p)).join() === [A, B].join() && !(await groups(p)).length, await lit(p));
  await p.click(rowOf(B), { button:'right' }); F.menu = await p.$$eval('.box-menu .dr-mi', m => m.map(x => [x.textContent, x.disabled])); await shot(p, 'menu');
  check('a right-click opens the menu: Group 2 brokers, Clear selection', F.menu[0][0] === 'Group 2 brokers' && !F.menu[0][1] && F.menu.at(-1)[0].startsWith('Clear selection'), F.menu);
  await p.click('.box-menu .dr-mi >> nth=0'); await p.waitForTimeout(350); F.group = await pane(p); F.gs = await groups(p); await shot(p, 'group');
  check('Zone only: the loaders, the sellers and the group together', F.gs.length === 1 && F.gs[0].name === `${A} + ${B}` && F.group.zoneInk.l > 60 && F.group.zoneInk.s > 60 && F.group.zoneInk.g > 60, [F.gs, F.group.zoneInk]);
  await p.click(`${BOX} [data-param="sellOn"]`); await p.click(`${BOX} [data-param="loadOn"]`); await p.waitForTimeout(300); F.alone = await pane(p);
  check('the eyes of the loaders and the sellers: the group alone; their rows stay in the box', F.alone.zoneInk.g > 60 && !F.alone.zoneInk.l && !F.alone.zoneInk.s && (await codes(p)).length === 6, F.alone.zoneInk);
  await p.click(`${BOX} [data-geye="0"]`); await p.waitForTimeout(300); F.none = await pane(p); check('the group\'s eye takes it off the chart', F.none.group === 0 && (await groups(p))[0].on === false, F.none.group);
  await p.click(`${BOX} [data-param="sellOn"]`); await p.click(`${BOX} [data-param="loadOn"]`); await p.click(`${BOX} [data-geye="0"]`);
  await pick(p, C); await p.click(rowOf(C), { button:'right' }); F.one = await p.$$eval('.box-menu .dr-mi', m => m.map(x => [x.textContent, x.disabled]));
  check('one broker picked: Group is off and says what is missing; it can join the group there is', F.one[0][1] && /Ctrl\+click more/.test(F.one[0][0]) && F.one[1][0] === `Add to ${A} + ${B}`, F.one);
  await p.keyboard.press('Escape'); check('Esc closes the menu, the pick stays; Esc again clears it', !(await p.isVisible('.box-menu')) && (await lit(p)).length === 1, await lit(p)); await p.keyboard.press('Escape'); check('… cleared', !(await lit(p)).length, null);
  for (const two of [[C, D], [A, D]]) { await pick(p, ...two); await p.click(rowOf(two[1]), { button:'right' }); await p.click('.box-menu .dr-mi >> nth=0'); await p.waitForTimeout(200) }
  await pick(p, B, C); await p.click(rowOf(C), { button:'right' }); F.full = await p.$$eval('.box-menu .dr-mi', m => m.map(x => [x.textContent, x.disabled]));
  check('three groups at most, said in the menu', (await groups(p)).length === 3 && F.full[0][1] && /Up to 3 groups/.test(F.full[0][0]), F.full); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  await p.click(`${BOX} th[data-sk="lots"]`); F.sorted = (await groups(p)).map(g => g.v[0]); await shot(p, 'sorted'); await p.click(`${BOX} [data-act="clearsort"]`);
  await p.keyboard.press('Control+z'); await p.waitForTimeout(250); check('an undo takes the last group away', (await groups(p)).length === 2, await groups(p));
  await p.click(`${BOX} tr[data-g="0"] td:nth-child(3)`); await p.waitForTimeout(200); await p.click(`${BOX} [data-gout="0|${B}"]`); await p.waitForTimeout(250); check('a broker taken out of a group', (await groups(p))[0].name === A, await groups(p));
  const kept = await params(p); await p.reload(); await p.waitForFunction(() => document.querySelector('.ind-box tr[data-g]'), null, { timeout:30000 }); await p.waitForTimeout(800); F.after = await params(p);
  check('kept after a reload: the view, the groups, the period', JSON.stringify(F.after.groups) === JSON.stringify(kept.groups) && F.after.shape === 'zone' && F.after.start === FROM && (await groups(p)).length === 2, F.after);
  await p.context().close();
};

const panel = async () => {
  const p = await open({ params:{ shape:'days' } }), mine = await codes(p); await p.mouse.click(1418, 23); await p.waitForTimeout(900);
  const top = () => p.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), o = []; let y = 1e9, n; while (n = w.nextNode()) { const t = n.textContent.trim(); if (!t) continue; const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect();
    if (r.left < innerWidth * .7 || !r.width || r.bottom > innerHeight - 4) continue; if (/^Top accumulators/.test(t)) y = r.top; if (/^[A-Z]{2}$/.test(t) && r.top > y) o.push([t, r.left + r.width / 2, r.top + r.height / 2]) } return o });
  const list = await top(), fresh = list.find(x => !mine.includes(x[0])), old = list.find(x => mine.includes(x[0]));
  if (!fresh || !old) { check('Top brokers lists a broker of Loaders and one that is not', false, list.map(x => x[0])); return p.context().close() }
  await p.mouse.click(fresh[1], fresh[2]); await p.waitForTimeout(500); const added = await codes(p);
  check('a broker picked in Top brokers that Loaders does not list joins it, not highlighted', added.length === mine.length + 1 && added.at(-1) === fresh[0] && !(await lit(p)).length, added);
  await p.mouse.click(old[1], old[2]); await p.waitForTimeout(400); check('one that Loaders lists is highlighted there', (await lit(p)).join() === old[0] && (await codes(p)).length === added.length, await lit(p));
  await tab(p, 'lines'); await shot(p, 'top_brokers'); check('… and in Lines its line', (await lit(p)).join() === old[0], null);
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.keyboard.press('Control+z'); await p.waitForTimeout(300); await p.keyboard.press('Control+z'); await p.waitForTimeout(300); check('undone', (await codes(p)).join() === mine.join(), await codes(p));
  const plus = p.locator(`${BOX} .ldb-add:not(.in)`).first(); await plus.click(); await p.waitForTimeout(400); check('the + of a Loaders row adds to Broker Inventory and changes nothing in Loaders', (await codes(p)).join() === mine.join() && !(await lit(p)).length, await lit(p));
  /* Alt+B: the period alone */
  const was = await params(p); await p.keyboard.press('Alt+b'); await p.waitForTimeout(300); const x = await p.evaluate(() => { const c = document.getElementById('chart'), r = c.getBoundingClientRect(), s = c.__smoothNav.chart; return [r.left + s.priceScale('left').width() + s.timeScale().timeToCoordinate('2026-11-16'), r.left + s.priceScale('left').width() + s.timeScale().timeToCoordinate('2026-12-01'), r.top + 220] });
  await p.mouse.move(x[0], x[2]); await p.mouse.down(); await p.mouse.move(x[1], x[2] + 10, { steps:8 }); await p.mouse.up(); await p.waitForTimeout(900); const now = await params(p);
  check('Alt+B sets Loaders\' period and nothing else', now.start !== was.start && now.end !== was.end && ['side', 'top', 'shape', 'lines'].every(k => now[k] === was[k]), [was, now]); await p.context().close();
};

const small = async () => {
  const p = await open({ width:390, height:844, touch:true, params:{ shape:'zone' } }), b = await box(p); await shot(p, '390');
  check('390 px: the box inside the window, its tabs whole on one line, no sideways scroll', b.inside && b.tabs.every(t => t[1]) && b.tabLines === 1 && b.sideways <= 0 && b.page <= 0, b);
  const [A, B] = await codes(p), cdp = await p.context().newCDPSession(p);
  const hold = async b => { await p.locator(rowOf(b)).scrollIntoViewIfNeeded(); const r = await p.locator(rowOf(b)).boundingBox(), t = [{ x:r.x + r.width / 2, y:r.y + r.height / 2 }]; await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:t }); await p.waitForTimeout(650); await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] }); await p.waitForTimeout(250) };
  await hold(A); const one = await p.$$eval('.box-menu .dr-mi', m => m.map(x => x.textContent)); await p.touchscreen.tap(20, 90); await p.waitForTimeout(200); await hold(B); const two = await p.$$eval('.box-menu .dr-mi', m => m.map(x => x.textContent)); await shot(p, '390_menu');
  check('a finger held on a broker picks it and opens the menu, held on another adds it', /Hold more brokers/.test(one[0]) && two[0] === 'Group 2 brokers' && (await p.$$eval(`${BOX} .ldb-eye.off`, e => e.length)) === 0, [one, two]);
  if (two[0] === 'Group 2 brokers') { await p.locator('.box-menu .dr-mi').first().tap(); await p.waitForTimeout(300) } check('… and groups them with a tap', (await groups(p)).length === 1, await groups(p));
  await p.context().close();
};

/* ERRORS M1190, every way the volume is hidden and shown */
const volume = async () => {
  const p = await open(), at = async () => { await p.waitForTimeout(350); const v = await pane(p); return [v.volume, v.volFoot] }, ok = v => v[0] === 18 && v[1] <= 1, F = {}, eye = () => p.evaluate(() => document.getElementById('volEye').click());
  F.opened = await at(); await eye(); await eye(); F.eye = await at(); await tab(p, 'days'); await tab(p, 'lines'); F.view = await at();
  await eye(); await p.reload(); await p.waitForFunction(() => document.querySelector('.ind-box tr[data-hl]'), null, { timeout:30000 }); await p.waitForTimeout(800); await eye(); F.openedHidden = await at();
  await tab(p, 'days'); await eye(); await eye(); F.under = (await pane(p)).volume; await tab(p, 'zone'); F.after = await at();
  check('M1190: the volume is 18 % of the pane on its foot as opened, after its eye, after Profile + days, opened hidden and shown', [F.opened, F.eye, F.view, F.openedHidden, F.after].every(ok) && F.under === null, F); await p.context().close();
};

/* what the first pictures did not show (the author's own reading, 2026-12-26) */
const beside = async () => {
  const INV = '.ind-box[data-def="FL52"]', p = await open({ params:{ shape:'days' }, also:[{ def:'FL52', params:{ start:FROM, end:TO, split:true } }] }), mine = await codes(p);
  const inv = await p.$$eval(`${INV} tr[data-hl]`, r => r.map(x => x.dataset.hl)), only = inv.find(x => !mine.includes(x.split(':')[0])), split = inv.find(x => /:/.test(x)), sum = async () => { const v = await pane(p); return [v.profile, v.days.up + v.days.down, v.tags] };
  if (!only || !split) { check('Broker Inventory lists a broker Loaders does not, and lines split by client', false, inv); return p.context().close() }
  const was = await sum(); await p.click(`${INV} tr[data-hl="${only}"] td:nth-child(2)`); await p.waitForTimeout(400); const now = await sum(); await shot(p, 'beside');
  check('a broker highlighted that only Broker Inventory lists: Loaders\' bars and days as before', Math.abs(now[0].load - was[0].load) < was[0].load * .1 && Math.abs(now[1] - was[1]) < was[1] * .1, [only, was, now]);
  await p.keyboard.press('Escape'); await p.click(`${INV} tr[data-hl="${split}"] td:nth-child(2)`); const other = mine.find(x => x !== split.split(':')[0]); await p.click(rowOf(other), { modifiers:['Control'] }); await p.click(rowOf(other), { button:'right' }); await p.click('.box-menu .dr-mi >> nth=0'); await p.waitForTimeout(350);
  check('a line split by client groups as its broker', JSON.stringify((await params(p)).groups?.[0]?.m.slice().sort()) === JSON.stringify([split.split(':')[0], other].sort()) && (await groups(p))[0]?.v[0] !== '—', [split, other, (await params(p)).groups]);
  const at = () => p.evaluate(() => document.activeElement?.dataset?.param ?? document.activeElement?.tagName), F = []; await p.focus(`${BOX} [data-param="loadOn"]`); for (let i = 0; i < 2; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(250); F.push(await at(), (await params(p)).loadOn) }
  check('the keyboard\'s focus stays on the eye it pressed', F.join() === 'loadOn,false,loadOn,true', F); await p.context().close();
};
const intraday = async () => {
  const p = await open({ params:{ shape:'days', start:'2026-10-01', end:'2026-12-11' } }); await p.click('#timeframeGroup button:text-is("15M")'); await p.waitForTimeout(1500);
  await p.evaluate(() => document.getElementById('chart').__smoothNav.chart.timeScale().setVisibleLogicalRange({ from:-10, to:120 })); await p.waitForTimeout(500); await shot(p, '15m');
  /* the first day's own bar at its first candle and in its middle: the same colours over the foot of the pane */
  const F = await p.evaluate(() => { const el = document.getElementById('chart'), c = el.__smoothNav.chart, ts = c.timeScale(), H = c.panes()[0].getHeight(), left = c.priceScale('left').width(), s = c.takeScreenshot(true), k = s.width / el.getBoundingClientRect().width, g = s.getContext('2d');
    const col = i => { const x = Math.round((left + ts.logicalToCoordinate(i) + 2) * k), n = Math.round(H * .13 * k), d = g.getImageData(x, Math.round(H * k) - n, 1, n).data; let ink = 0; for (let y = 0; y < n; y++) if (Math.min(d[4 * y], d[4 * y + 1], d[4 * y + 2]) < 225) ink++; return ink / k }; return [col(0), col(8)] });
  check('15M: the days before its first candle are not piled on it', F[1] > 3 && Math.abs(F[0] - F[1]) <= 2, F); await p.context().close();
};

/* ERRORS M1193: a timeframe or a ticker is built again in the same page (app/life.ts): what opens from the box opens after it too */
const again = async () => {
  const p = await open({ params:{ shape:'days' } }), F = []; await p.evaluate(() => { window.__same = 1 });
  for (const tf of [null, 'W', 'D']) { if (tf) { await p.click(`#timeframeGroup button:text-is("${tf}")`); await p.waitForTimeout(400); await p.waitForFunction(() => !document.querySelector('.ml-boot') && document.querySelector('.ind-box tr[data-hl]'), null, { timeout:20000 }); await p.waitForTimeout(1000) }
    const [A, B] = await codes(p); await p.click(`${BOX} [data-act="addb"]`); await p.waitForTimeout(200); const add = await p.isVisible('.ba-pop'); await p.keyboard.press('Escape');
    await pick(p, A, B); await p.click(rowOf(B), { button:'right' }); await p.waitForTimeout(120); const menu = await p.isVisible('.box-menu'); await p.keyboard.press('Escape'); const shut = !(await p.isVisible('.box-menu')); await p.keyboard.press('Escape');
    F.push([tf ?? 'opened', await p.evaluate(() => window.__same === 1), add, menu, shut, await p.evaluate(() => [document.querySelectorAll('.box-menu').length, document.querySelectorAll('.ba-pop').length])]) }
  check('Add broker and the group menu open as before after a change of timeframe, in the same page, one of each', F.every(f => f[1] && f[2] && f[3] && f[4] && f[5].join() === '1,1'), F); await p.context().close();
};

const parts = { views, colours, panel, small, volume, beside, intraday, again }, want = (process.env.PARTS || Object.keys(parts).join()).split(',');
await Promise.all(want.map(k => parts[k]().catch(e => check(`${k} ran to its end`, false, e.message.slice(0, 400)))));
check('no page error', !pageErrors.length, pageErrors);
await browser.close(); close();
const bad = out.filter(x => !x.ok); writeFileSync(join(OUT, 'loaders_views.json'), JSON.stringify(out, null, 1));
console.log(`\nVERDICT ${bad.length ? `FAIL (${bad.length} of ${out.length})` : `PASS (${out.length})`}   pictures: ${OUT}`); process.exit(bad.length ? 1 : 0);
