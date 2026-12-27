/* The measured checks of the mock-up file (KNOWN SLOP checklist, by measurement): node qa.mjs <absolute path of the html> */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
const playwright = createRequire(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js'))('playwright');
const FILE = process.argv[2];
const b = await playwright.chromium.launch(); const out = [], fails = [];
const say = (ok, what, detail = '') => { out.push(`${ok ? 'pass' : 'FAIL'}  ${what}${detail ? '  ' + detail : ''}`); if (!ok) fails.push(what) };
for (const W of [1440, 1280, 1152, 390, 360]) {
  const ctx = await b.newContext({ viewport:{ width:W, height:900 } }), p = await ctx.newPage(); const bad = [];
  p.on('pageerror', e => bad.push(e.message.slice(0, 120))); p.on('requestfailed', r => bad.push('failed ' + r.url().slice(0, 80)));
  await p.goto('file://' + FILE); await p.waitForTimeout(1200);
  const frame = async () => { await p.waitForTimeout(900); return (await p.locator('.scene.on .stage iframe').elementHandle()).contentFrame() };
  const wrap = async label => { const m = await p.evaluate(() => ({ sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth, inter:document.fonts.check('12px Inter'),
      cut:[...document.querySelectorAll('.tabs button, .bar button, .pill, h1, h3')].filter(e => e.offsetParent && (e.scrollWidth > e.clientWidth + 1 || e.getClientRects().length > 1 && getComputedStyle(e).display !== 'inline')).map(e => e.textContent.trim().slice(0, 30)),
      stage:(() => { const s = document.querySelector('.scene.on .stage'), f = s.querySelector('iframe').getBoundingClientRect(), r = s.getBoundingClientRect(); return [Math.round(f.width - r.width), Math.round(f.height - r.height)] })() }));
    say(m.sw <= m.cw, `${W} ${label}: the page does not scroll sideways`, `${m.sw}/${m.cw}`); say(m.inter, `${W} ${label}: Inter is loaded in the page`);
    say(!m.cut.length, `${W} ${label}: every tab, button and pill reads whole`, m.cut.join(' | ')); say(Math.abs(m.stage[0]) <= 2 && Math.abs(m.stage[1]) <= 2, `${W} ${label}: the picture fills its frame`, String(m.stage)) };
  // 1 search
  let f = await frame(); await wrap('search');
  const search = async label => { const m = await f.evaluate(async () => { await document.fonts.ready; const d = document.querySelector('.gp-dialog'), list = d.querySelector('.gp-results'), rows = [...list.querySelectorAll('.gp-row')], lb = list.getBoundingClientRect();
      const inView = rows.filter(r => r.getBoundingClientRect().top < lb.bottom - 1), last = inView.at(-1)?.getBoundingClientRect();
      const mk = [...d.querySelectorAll('.gp-mk')].map(e => e.getBoundingClientRect()), tg = d.querySelector('.gp-toggle'), tr = tg.hidden ? null : tg.getBoundingClientRect(), db = d.getBoundingClientRect();
      return { inter:document.fonts.check('12px Inter'), faces:[...document.fonts].filter(x => x.status === 'loaded').length, rows:rows.length, scrolls:list.scrollHeight > list.clientHeight + 1, lastGap:last ? +(lb.bottom - last.bottom).toFixed(2) : null,
        mkH:[...new Set(mk.map(r => +r.height.toFixed(1)))], mkTop:[...new Set(mk.map(r => +r.top.toFixed(1)))], cut:[...d.querySelectorAll('.gp-mk')].filter(e => e.scrollWidth > e.clientWidth + 1).length, toggleH:tr && +tr.height.toFixed(1),
        mid:tr && +((mk[0].top + mk[0].height / 2) - (tr.top + tr.height / 2)).toFixed(2), left:+(mk[0].left - d.querySelector('.gp-row .gp-avatar, .gp-empty').getBoundingClientRect().left).toFixed(1), inside:db.left >= 0 && db.right <= innerWidth && db.bottom <= innerHeight, tabs:d.classList.contains('v-tabs') } });
    say(m.inter && m.faces > 0, `${W} ${label}: Inter is loaded in the scene`, `faces ${m.faces}`);
    say(!m.scrolls || Math.abs(m.lastGap) <= .5, `${W} ${label}: the list shows whole rows`, `rows ${m.rows}, last row ends ${m.lastGap} px from the list's foot`);
    say(m.mkH.length === 1 && m.mkTop.length === 1 && !m.cut, `${W} ${label}: the market choices share one height and one line, none cut`, `h ${m.mkH} top ${m.mkTop}`);
    if (!m.tabs) say(m.toggleH === null || m.mkH[0] === m.toggleH, `${W} ${label}: a pill is as high as "Group by sector"`, `${m.mkH[0]} / ${m.toggleH}`);
    if (m.mid !== null) say(Math.abs(m.mid) <= (m.tabs ? 2 : .5), `${W} ${label}: the choices and the toggle share a middle`, `${m.mid} px`);
    say(Math.abs(m.left) <= 1.5, `${W} ${label}: the first choice starts on the rows' edge`, `${m.left} px`);
    say(m.inside, `${W} ${label}: the dialog is whole inside the page`) };
  if (W >= 1152) { await search('search A, Crypto');
    await p.click('[data-try*="link"]'); await p.waitForTimeout(400); await search('search A, All "link"');
    await p.click('[data-try=\'{"market":"All","query":""}\']'); await p.waitForTimeout(400); await search('search A, All');
    await p.click('[data-variant="B"]'); await p.waitForTimeout(400); await search('search B, All');
    await p.click('[data-try*="Crypto"]'); await p.waitForTimeout(400); await search('search B, Crypto'); }
  // 2 coin
  await p.click('[role=tab][data-scene="coin"]'); f = await frame(); await wrap('coin');
  for (const id of ['coin_pepe', 'coin_btc']) { if (id === 'coin_btc') { await p.click('[data-coin="coin_btc"]'); f = await frame() }
    const m = await f.evaluate(async () => { await document.fonts.ready; const vis = s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0 };
      const rel = document.querySelector('#statsPanel .st[data-sec="rel"]'), wrapEl = document.querySelector('.chart-wrap').getBoundingClientRect();
      return { inter:document.fonts.check('12px Inter'), flow:vis('#flowPanel'), broker:vis('#brokerPanel'), ev:vis('#evBtn'), stats:vis('#statsPanel .side-inner'), rel:rel ? rel.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) : null,
        relTop:rel ? Math.round(rel.getBoundingClientRect().top) : null, ihsg:/IHSG/.test(document.body.innerText), wib:/\bWIB\b/.test(document.body.innerText), rp:/\bRp\b/.test(document.querySelector('.chart-legend').innerText), chartBottom:Math.round(innerHeight - wrapEl.bottom),
        sw:document.documentElement.scrollWidth - innerWidth, unit:document.querySelector('.fi-unit')?.textContent, vol:document.getElementById('volVal')?.textContent, alert:document.getElementById('alertBtn')?.getAttribute('aria-disabled') } });
    say(m.inter, `${W} ${id}: Inter is loaded in the scene`);
    say(!m.flow && !m.broker && !m.ev && m.stats, `${W} ${id}: Statistics only (no Flow Timeline, Broker activity, Events)`, JSON.stringify({ flow:m.flow, broker:m.broker, events:m.ev, statistics:m.stats }));
    say(id === 'coin_btc' ? m.rel === null : /BTCUSDT/.test(m.rel || '') && m.relTop > 0 && m.relTop < 700, `${W} ${id}: Relative performance ${id === 'coin_btc' ? 'is not shown for BTC' : 'names BTCUSDT and is in view'}`, `${m.rel} top ${m.relTop}`);
    say(!m.ihsg && !m.wib && !m.rp, `${W} ${id}: no IHSG, WIB or Rp left on a coin's page`, JSON.stringify({ ihsg:m.ihsg, wib:m.wib, rp:m.rp }));
    say(m.unit === 'USDT' && /(PEPE|BTC)$/.test(m.vol || '') && m.alert === 'true', `${W} ${id}: quote currency, volume unit, Alert muted`, `${m.unit} | ${m.vol} | ${m.alert}`);
    say(m.sw <= 0 && m.chartBottom <= 1, `${W} ${id}: the chart uses the whole height, no sideways scroll`, `bottom gap ${m.chartBottom}`) }
  // 3 menu
  await p.click('[role=tab][data-scene="menu"]'); f = await frame(); await wrap('menu');
  { const m = await f.evaluate(async () => { await document.fonts.ready; const mn = document.getElementById('indMenu'), na = [...mn.querySelectorAll('.im-row.na')], ok = [...mn.querySelectorAll('.im-row:not(.na)')];
      let box = mn.querySelector('.im-list'); while (box && box.scrollHeight <= box.clientHeight + 1) box = box.parentElement; const bb = box.getBoundingClientRect();
      const stuck = [...mn.querySelectorAll('.im-sec')].filter(s => s.getBoundingClientRect().top <= bb.top + 1).at(-1), firstRow = [...mn.querySelectorAll('.im-row')].find(r => r.getBoundingClientRect().bottom > stuck.getBoundingClientRect().bottom + 1);
      const hit = e => { const r = e.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) };
      const seenNa = na.find(r => { const b = r.getBoundingClientRect(); return b.top > bb.top + 40 && b.bottom < bb.bottom }), seenOk = ok.find(r => { const b = r.getBoundingClientRect(); return b.top > bb.top + 40 && b.bottom < bb.bottom });
      return { inter:document.fonts.check('12px Inter'), na:na.length, addOff:na.every(r => r.querySelector('.im-add').disabled), nav:mn.querySelectorAll('.im-nav button.na').length, navAll:mn.querySelectorAll('.im-nav button[data-g^="f:"]').length,
        gap:+(firstRow.getBoundingClientRect().top - stuck.getBoundingClientRect().bottom).toFixed(2), cursor:seenNa && getComputedStyle(seenNa).cursor, okCursor:seenOk && getComputedStyle(seenOk).cursor, both:!!seenNa && !!seenOk,
        naInk:seenNa && getComputedStyle(seenNa.querySelector('.nm')).opacity, okInk:seenOk && getComputedStyle(seenOk.querySelector('.nm')).opacity, box:(() => { const r = mn.querySelector('.im-box').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight })(),
        notes:[...mn.querySelectorAll('.im-only')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.getClientRects().length > 1).length } });
    say(m.inter, `${W} menu: Inter is loaded in the scene`);
    say(m.na === 49 && m.addOff && m.nav === m.navAll && m.nav === 9, `${W} menu: every Flow row and family is marked not available`, `rows ${m.na}, Add disabled ${m.addOff}, families ${m.nav}/${m.navAll}`);
    say(m.both && m.cursor === 'not-allowed' && m.okCursor === 'pointer' && +m.naInk < +m.okInk, `${W} menu: a Flow row is muted and not clickable beside a technical row that is`, `cursor ${m.cursor}/${m.okCursor}, ink ${m.naInk}/${m.okInk}`);
    say(Math.abs(m.gap) <= .5, `${W} menu: a whole row under the heading at the top`, `${m.gap} px`); say(m.box && !m.notes, `${W} menu: the window is whole inside the page, its notes on one line`) }
  say(!bad.length, `${W}: no error and no request that failed`, [...new Set(bad)].slice(0, 3).join(' | '));
  await ctx.close();
}
await b.close();
console.log(out.join('\n')); console.log(`\n${out.length - fails.length} pass, ${fails.length} fail`);
