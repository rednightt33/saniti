/* The Watchlist on a phone (EXEC-MOBILE-LOOK, the user 2027-01-01: "pakai daftar ringkas, syaratnya ok"), with a finger, on the page's made-up lists (npm run build:fixture in
   apps/edge-bff/watchlist): every stock is a line, all that the cards and the table did is still there, and a desktop's page is as it was.
     node --experimental-strip-types --no-warnings watchlist_check.mjs */
import { mkdirSync } from 'node:fs';
import { loadPlaywright } from '../../docs/known-slop/probe/slop_probe.mjs';
import { sites } from '../mobile_qa/sites.mjs';
const OUT = process.env.OUT, b = await loadPlaywright().chromium.launch(), S = await sites.watchlist(), url = new URL(S.url), rest = ms => new Promise(r => setTimeout(r, ms)); let fails = 0; if (OUT) mkdirSync(OUT, { recursive: true });
const say = (n, ok, v) => { if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', n, v === undefined ? '' : JSON.stringify(v)) };
async function open(w = 393, h = 752) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }), p = await c.newPage(), bad = []; p.on('pageerror', e => bad.push(String(e))); p.setDefaultTimeout(5000);
  await p.route(url.origin + '/host', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><html data-phone-bar><meta name="viewport" content="width=device-width"><style>body{margin:0}iframe{position:fixed;inset:52px 0 0;width:100%;height:calc(100% - 52px);border:0}</style><script>window.got=[];addEventListener('message',e=>got.push(e.data))</script><iframe src="${url.pathname}"></iframe>` }));
  await p.goto(url.origin + '/host'); const f = p.frames()[1]; await f.locator('.wr').first().waitFor(); await rest(500);
  const tap = async q => { await (typeof q === 'string' ? f.locator(q).first() : q).tap(); await rest(400) }, codes = () => f.locator('.wr .id b').allInnerTexts(), item = t => f.locator('.ps-li', { hasText: t }).first();
  return { c, p, f, tap, codes, item, bad, shot: n => OUT && p.screenshot({ path: `${OUT}/watchlist_${n}.png` }) };
}
for (const w of [393, 360]) {
  const t = await open(w); const m = await t.f.evaluate(() => ({ seen: [...document.querySelectorAll('.wr')].filter(e => e.getBoundingClientRect().bottom <= innerHeight).length, all: document.querySelectorAll('.wr').length, side: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('.wr,.pic,.wbar .tabs button')].filter(e => e.getBoundingClientRect().height < 44).length, cut: [...document.querySelectorAll('.wr .fg b,.wr .fg span')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).length, old: document.querySelectorAll('.wc,table,[data-act=view]').length }));
  say(`${w} px: every stock of the list is in sight, a line each`, m.seen === m.all && m.all === 10 && !m.side && !m.small && !m.cut && !m.old, m); await t.shot(w); await t.c.close();
}
const t = await open(), { f, p, tap, codes, item } = t, core = await codes();
say("the bar says the dates", JSON.stringify(await p.evaluate(() => got.filter(m => m?.type === 'edge-head').at(-1)?.head.dates.map(d => d.short))) === '["Prices 13 Nov","Broker 9 Nov"]');
await tap('.wr'); say('a press on a line brings its figures from below', await f.locator('.ps .wst dl div').count() === 4 && /Alfa Energi/.test(await f.locator('.wst .nm').innerText())); await t.shot('stock');
await tap('.ps [data-act=detail]'); say('Open in Terminal hands the stock over', !await f.locator('.ps').count() && await p.evaluate(() => got.some(m => m?.type === 'edge-nav' && m.route === 'terminal')), await f.evaluate(() => localStorage.getItem('ml.symbol')));
await tap('[data-act=p-sort]'); await tap(item('1D')); const up = await f.locator('.wr .chg').allInnerTexts(); await tap('[data-act=p-sort]'); await tap(item('1D')); const down = await f.locator('.wr .chg').allInnerTexts(), nums = x => x.map(v => v.trim()).filter(Boolean).map(v => +v.replace('−', '-').replace(/[+%]/g, ''));
say('sorted by 1D, and turned round by a second press', JSON.stringify(nums(up)) === JSON.stringify(nums(up).toSorted((a, b) => b - a)) && JSON.stringify(nums(down)) === JSON.stringify(nums(up).toReversed()), up);
await tap('[data-act=p-sort]'); await tap(item('Foreign 5D')); say('sorted by a figure the line has not, the line says that one', /745\.1B/.test(await f.locator('.wr .fg').first().innerText()), await f.locator('.wr .fg').first().innerText());
await tap('[data-act=p-sort]'); await tap(item('List order')); say('back in the order of the list', JSON.stringify(await codes()) === JSON.stringify(core));
await tap('[data-act=p-filter]'); await tap(item('Radar')); const radar = (await codes()).length, words = await f.locator('[data-act=p-filter]').innerText(); await tap('[data-act=p-filter]'); await tap(item('Radar')); say('the Radar filter on and off', radar > 0 && radar < 10 && words.includes(`${radar} of 10`) && (await codes()).length === 10, words);
await tap(f.locator('.wr').nth(1)); await tap('.ps [data-act=remove]'); await rest(500); const less = await codes(); await t.shot('removed'); await tap('#toast [data-act=undo]'); await rest(500); say('a stock removed, and brought back to its place by Undo', less.length === 9 && !less.includes(core[1]) && JSON.stringify(await codes()) === JSON.stringify(core), less.length);
await tap('[data-act=open-add]'); say('Add stocks opens from the +', await f.locator('.dialog:visible').count() === 1); await tap('[data-act=close]');
await tap('[data-act=open-ind]'); say('Indicators opens', await f.locator('.dialog:visible').count() === 1); await tap('[data-act=close]');
for (let i = 1; i <= 5; i++) { await tap('[data-act=list-menu]'); await tap(f.locator('.menu-item', { hasText: 'New list' })); await f.locator('#nlName, .dialog input').first().fill(`Long list name ${i}`); await tap('[data-act=nl-create]'); await rest(300) }
const many = await f.evaluate(() => { const o = document.querySelector('.wbar .on').getBoundingClientRect(), x = document.querySelector('.wbar .tabs').getBoundingClientRect(); return { lists: document.querySelectorAll('.wbar [data-id]').length, inSight: o.left >= x.left - 1 && o.right <= x.right + 1, side: document.documentElement.scrollWidth - innerWidth, words: document.querySelector('.wrs').innerText } });
say('New list stands under the three dots; eight lists, the open one in sight, an empty one says how to go on', many.lists === 8 && many.inSight && !many.side && /is empty[\s\S]*Add stock/.test(many.words), many); await t.shot('empty');
await tap('[data-act=list-menu]'); await tap(f.locator('.menu-item', { hasText: 'Delete' })); await tap('[data-act=del-list-go]'); await rest(400); say('a list deleted', await f.locator('.wbar [data-id]').count() === 7);
await p.evaluate(() => document.documentElement.removeAttribute('data-phone-bar')); await rest(500); say("without the phone's bar the page is the desktop's again", await f.locator('[data-act=view]').count() === 2 && !await f.locator('.wr').count());
await p.evaluate(() => document.documentElement.setAttribute('data-phone-bar', '')); await rest(500); say('and the list with it', await f.locator('.wbar').count() === 1); say('no error on the page', !t.bad.length, t.bad);
await b.close(); await S.end?.(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
