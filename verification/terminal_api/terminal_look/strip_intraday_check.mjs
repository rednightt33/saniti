/* ERRORS M1500 (the user 2026-12-27: Net Flow Streak from Histogram to Strip): on an intraday chart every form of an indicator stands on the
   candles. Changes the Plot in the settings, as the user did, on 1H, 4H and D, and fails when the page throws, when the volume bars
   leave a hole wider than between two of them before the change (a slot no candle has), when a form draws nothing in its pane, or when
   it draws behind the pane's title row and its boxes (ERRORS M1503).
     node verification/terminal_api/terminal_look/strip_intraday_check.mjs [OUT] [DATA]      (build the Terminal first; DATA as look_check11.mjs) */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { needFiles, serve } from './serve.mjs';
const { chromium } = createRequire(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js'))('playwright');
const OUT = process.argv[2] || process.env.LOOK_OUT || mkdtempSync(join(tmpdir(), 'strip-')), DATA = process.argv[3] || process.env.LOOK_DATA || join(OUT, 'look');
needFiles(DATA, ['px_BBRI.json', 'px_IHSG.json', 'bk_BBRI.json', 'ix_BBRI_1h.json', 'ix_BBRI_4h.json']);
const { origin, close } = await serve(DATA, 'BBRI'), b = await chromium.launch(), bad = [];
/** of the pixels of a clip: the widest run of columns without a coloured pixel between the first and the last coloured one, and how many are coloured */
const columns = (p, png) => p.evaluate(async data => { const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, on = [];
  for (let x = 0; x < c.width; x++) { let n = 0; for (let y = 0; y < c.height; y++) { const k = (y * c.width + x) * 4; if (Math.max(d[k], d[k + 1], d[k + 2]) - Math.min(d[k], d[k + 1], d[k + 2]) > 40) n++ } if (n > 1) on.push(x) }
  let hole = 0; for (let i = 1; i < on.length; i++) hole = Math.max(hole, on[i] - on[i - 1] - 1); return { hole, coloured:on.length } }, png.toString('base64'));
await Promise.all(['1h', '4h', 'D'].map(async tf => {
  const c = await b.newContext({ viewport:{ width:1200, height:640 } }), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(tf => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('ml.tf', tf); localStorage.setItem('ml.broker.collapsed', '1');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def:'FL26', params:{ investors:['Foreign'] } }])) } }, tf);
  await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 }); await p.waitForTimeout(2500);
  const panes = () => p.evaluate(() => [...document.querySelectorAll('#chart tr, .chart tr')].map(r => r.getBoundingClientRect()).filter(r => r.height > 40).map(r => ({ x:r.x, y:r.y, width:r.width, height:r.height })));
  /* the price pane's last 6 px hold the foot of every volume bar; the second pane is the indicator's, under its title row */
  const read = async () => { const [price, own] = await panes(), clip = (r, top, h) => ({ x:r.x + 90, y:r.y + top, width:r.width - 180, height:h });
    return { volume:await columns(p, await p.screenshot({ clip:clip(price, price.height - 8, 6) })), own:await columns(p, await p.screenshot({ clip:clip(own, 30, Math.max(8, own.height - 34)) })) } };
  await p.evaluate(() => document.querySelector('.ind-row[data-def="FL26"] [data-act="cfg"]').click()); await p.waitForSelector('.idlg');
  const set = plot => p.evaluate(plot => { const s = [...document.querySelectorAll('.idlg select')].find(s => [...s.options].some(o => o.value === 'strip')); s.value = plot; s.dispatchEvent(new Event('change', { bubbles:true })) }, plot);
  const shut = () => p.evaluate(() => { const d = document.querySelector('.idlg'); if (d) (d.closest('.idlg-ov') || d).style.visibility = 'hidden' }), open = () => p.evaluate(() => { const d = document.querySelector('.idlg'); if (d) (d.closest('.idlg-ov') || d).style.visibility = '' });
  await shut(); const first = await read(), seen = { hist:first };
  for (const plot of ['strip', 'cells', 'blocks', 'line', 'hist']) { await open(); await set(plot); await p.waitForTimeout(700); await shut(); const r = seen[plot] = await read();
    if (r.volume.hole > first.volume.hole + 2) bad.push(`${tf} ${plot}: a hole of ${r.volume.hole} px between the volume bars, ${first.volume.hole} before`);
    if (r.own.coloured < 40) bad.push(`${tf} ${plot}: ${r.own.coloured} coloured columns in its pane`);
    const row = await p.evaluate(() => { const r = document.querySelector('.ind-row[data-def="FL26"]'), all = [r, ...r.querySelectorAll('.ind-flt, .ind-fltbtn')].map(e => e.getBoundingClientRect()).filter(b => b.height); return Math.max(...all.map(b => b.bottom)) });
    const own = (await panes())[1]; await p.addStyleTag({ content:'.ind-row{opacity:0!important}' }).then(async tag => { await p.waitForTimeout(120);
      const under = await columns(p, await p.screenshot({ clip:{ x:own.x + 90, y:own.y + 1, width:own.width - 180, height:row - own.y - 1 } })); r.behind = under.coloured; await tag.evaluate(e => e.remove()) });
    if (r.behind) bad.push(`${tf} ${plot}: ${r.behind} columns drawn behind the title row`);
    await p.screenshot({ path:join(OUT, `strip_${tf}_${plot}.png`) }) }
  if (errs.length) bad.push(`${tf}: the page threw ${errs.length} times, first ${errs[0]}`);
  console.log(tf, JSON.stringify(seen)); await c.close();
}));
await b.close(); await close?.(); console.log(bad.length ? 'FAIL\n' + bad.join('\n') : 'PASS'); process.exit(bad.length ? 1 : 0);
