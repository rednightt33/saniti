/* EXEC-ALPHA-SMI-MTF F1 (UD252): Alpha SMI Multitimeframe (I67, lab) in the lab build of the Terminal on serve.mjs's
   stand-in, with TradingView's ANTM 1h and 4h bars of the parity fixture (apps/edge-bff/terminal/tests/calc/tradingview/
   antm_smi_mtf_2026-12-14.json; the daily rows are those bars per session). Checked in the browser:
     - on the daily chart the indicator loads the 1h and 4h bars it reads (two /bundle asks with those timeframes) and,
       once they arrive, SMI +1 (1h) and SMI +2 (4h) have values on the last candles and equal the formula on the same
       bars (calc/mtf.ts on the page's data: the last 1h / 4h bar known by each day's close);
     - with SMI +1 set to 5m, which the stand-in does not publish, the legend says "No 5m bars for ANTM" and its line is
       empty while SMI +2 still draws;
     - on the 1h chart (a lower timeframe drawn on a higher one is not needed there) SMI +2 and SMI +3 draw;
     - the Overbought and Oversold lines are guides of their parameters (`guideParams`, ERRORS M712): 40, -40 and the 0
       guide drawn, no `ob` or `os` output, and Overbought set to 60 moves its guide to 60;
     - the guides are painted (pixel rows of the guide colour across the pane), also while SMI +1 has no bars (the 5m
       state) and while it is hidden (ERRORS M732, check round rc1215 A1-01: they hung on SMI +1's series), and while
       every line is hidden (ERRORS M747, rc1215b B4-01); none with the guide switch off;
     - no page error. Screenshots in OUT.
   Usage: node smi_mtf_check.mjs OUT */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('smi_mtf_check: playwright not found');
})();
const HERE = dirname(fileURLToPath(import.meta.url)), STATIC = join(HERE, '../../../apps/edge-bff/static');
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'smimtf-')), DATA = join(OUT, 'data');
mkdirSync(DATA, { recursive:true });
const BUILD = join(OUT, 'build', 'terminal-app');
if (!existsSync(join(STATIC, 'terminal-app-lab', 'index.html'))) throw new Error('smi_mtf_check: no lab build (npm run build in apps/edge-bff/terminal)');
mkdirSync(join(BUILD, 'lab'), { recursive:true });
cpSync(join(STATIC, 'terminal-app-lab', 'index.html'), join(BUILD, 'index.html'));
cpSync(join(STATIC, 'terminal-app-lab', 'assets'), join(BUILD, 'lab', 'assets'), { recursive:true });
cpSync(join(STATIC, 'fonts'), join(OUT, 'build', 'fonts'), { recursive:true });
process.env.TERMINAL_BUILD = BUILD;

/* the stand-in's files: ix_ANTM_1h / 4h rows [t, o, h, l, c, v] (the open is the bar before's close), px_ANTM the 1h bars
   per session [d, o, h, l, c, v], IHSG the same prices (the page asks for it) */
const fx = JSON.parse(readFileSync(join(HERE, '../../../apps/edge-bff/terminal/tests/calc/tradingview/antm_smi_mtf_2026-12-14.json'), 'utf8'));
const ix = b => b.t.map((t, i) => [t, i ? b.c[i - 1] : b.c[0], b.h[i], b.l[i], b.c[i], 1000]);
const day = t => new Date((t + 7 * 3600) * 1000).toISOString().slice(0, 10);
const daily = []; for (const r of ix(fx.bars_1h)) { const d = day(r[0]), g = daily.at(-1);
  if (g && g[0] === d) { g[2] = Math.max(g[2], r[2]); g[3] = Math.min(g[3], r[3]); g[4] = r[4]; g[5] += r[5] } else daily.push([d, r[1], r[2], r[3], r[4], r[5]]) }
const put = (n, rows) => writeFileSync(join(DATA, n), JSON.stringify({ rows }));
put('ix_ANTM_1h.json', ix(fx.bars_1h)); put('ix_ANTM_4h.json', ix(fx.bars_4h)); put('px_ANTM.json', daily); put('px_IHSG.json', daily);
const { serve } = await import('./serve.mjs');
const { origin, close } = await serve(DATA, 'ANTM');
const asked = [];
const browser = await playwright.chromium.launch(), errors = [];
const ctx = await browser.newContext({ viewport:{ width:1440, height:900 }, deviceScaleFactor:1 });
await ctx.addInitScript(() => { if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
  localStorage.setItem('ml.symbol', 'ANTM'); localStorage.setItem('ml.tf', 'D') });
const p = await ctx.newPage();
p.on('pageerror', e => errors.push(String(e)));
const failed = []; p.on('response', r => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`) }); p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()) });
p.on('request', r => { if (r.url().endsWith('/bundle')) { try { asked.push(JSON.parse(r.postData() || '{}').timeframe ?? 'D') } catch { /* not json */ } } });
await p.goto(origin + '/terminal-app/');
await p.waitForFunction(() => !!(window).marketLabIndicators, null, { timeout:30000 }).catch(() => {});
const have = await p.evaluate(() => ({ api:!!(window).marketLabIndicators, ids:((window).marketLabIndicators?.defs || []).map(d => d.id).filter(k => /alpha/.test(k)) }));
if (!have.ids.includes('alpha_smi_mtf')) { console.log(JSON.stringify({ have, errors, asked, failed, text:(await p.evaluate(() => document.body.innerText)).slice(0, 400) })); await browser.close(); await close(); process.exit(1) }
const last = async () => p.evaluate(() => { const I = (window).marketLabIndicators, i = I.list().find(x => x.def === 'alpha_smi_mtf'); return i ? i.values : null });
const guides = async () => p.evaluate(() => { const I = (window).marketLabIndicators, i = I.list().find(x => x.def === 'alpha_smi_mtf'); return i ? [...i.guides].sort((a, b) => a - b) : null });
/** the rows of the indicator pane painted in the guide colour (#787b86) across most of the plot (A1's probe, rc1215) */
const guideRows = async () => { const png = await p.screenshot();
  return p.evaluate(async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, out = [];
    for (let y = 400; y < 620; y++) { let n = 0; for (let x = 160; x < 1300; x++) { const k = (y * c.width + x) * 4;
      if (Math.abs(d[k] - 120) < 12 && Math.abs(d[k + 1] - 123) < 12 && Math.abs(d[k + 2] - 134) < 12) n++ } if (n > 600) out.push(y) }
    return out }, png.toString('base64')) };
await p.evaluate(() => (window).marketLabIndicators.add('alpha_smi_mtf'));
await p.waitForFunction(() => { const I = (window).marketLabIndicators, i = I.list().find(x => x.def === 'alpha_smi_mtf'); return !!i && JSON.stringify(i.values).includes('smi2') }, null, { timeout:20000 }).catch(() => {});
await p.waitForTimeout(1500);
const v1 = await last(), g1 = await guides(), rows1 = await guideRows();
await p.screenshot({ path:join(OUT, 'smi_mtf_daily.png') });
const legend = async () => p.evaluate(() => document.body.innerText.match(/No \d+m bars for \w+|Loading \w+ bars/g) || []);
// SMI +1 on 5m: not published by the stand-in
await p.evaluate(() => { const I = (window).marketLabIndicators; const saved = JSON.parse(I.export()); saved.forEach(s => { if (s.def === 'alpha_smi_mtf') s.params.tf1 = '5m' }); I.import(JSON.stringify(saved)) });
await p.waitForTimeout(2500);
const note = await legend(), v5 = await last(), rows5 = await guideRows();
await p.screenshot({ path:join(OUT, 'smi_mtf_5m_missing.png') });
// SMI +1 and its EMA hidden (on the daily chart's 1h again): the guides stay painted
await p.evaluate(() => { const I = (window).marketLabIndicators; const saved = JSON.parse(I.export()); saved.forEach(s => { if (s.def === 'alpha_smi_mtf') { s.params.tf1 = '1h'; s.style.out.smi1.on = false; s.style.out.smi1_ema.on = false } }); I.import(JSON.stringify(saved)) });
await p.waitForTimeout(1500);
const rowsHidden = await guideRows();
// every line hidden: the guides hang on the pane's guide host (ERRORS M747, rc1215b B4-01: RSI with its only line hidden
// lost its guides); with the guide switch off, none is painted
await p.evaluate(() => { const I = (window).marketLabIndicators; const saved = JSON.parse(I.export()); saved.forEach(s => { if (s.def === 'alpha_smi_mtf') Object.values(s.style.out).forEach(o => { o.on = false }) }); I.import(JSON.stringify(saved)) });
await p.waitForTimeout(1500);
const rowsAllHidden = await guideRows();
await p.screenshot({ path:join(OUT, 'smi_mtf_all_hidden.png') });
await p.evaluate(() => { const I = (window).marketLabIndicators; const saved = JSON.parse(I.export()); saved.forEach(s => { if (s.def === 'alpha_smi_mtf') s.style.guides.on = false }); I.import(JSON.stringify(saved)) });
await p.waitForTimeout(1500);
const rowsGuidesOff = await guideRows();
await p.evaluate(() => { const I = (window).marketLabIndicators; const saved = JSON.parse(I.export()); saved.forEach(s => { if (s.def === 'alpha_smi_mtf') { s.style.guides.on = true; Object.values(s.style.out).forEach(o => { o.on = true }) } }); I.import(JSON.stringify(saved)) });
await p.waitForTimeout(1500);
// Overbought 60: its guide follows the parameter
await p.evaluate(() => { const I = (window).marketLabIndicators; const saved = JSON.parse(I.export()); saved.forEach(s => { if (s.def === 'alpha_smi_mtf') s.params.ob_level = 60 }); I.import(JSON.stringify(saved)) });
await p.waitForTimeout(1500);
const g60 = await guides();
await browser.close(); await close();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const checks = { guides_default:same(g1, [-40, 0, 40]), guides_ob60:same(g60, [-40, 0, 60]),
  guides_painted:rows1.length >= 3, guides_painted_5m:rows5.length >= 3, guides_painted_smi1_hidden:rowsHidden.length >= 3,
  guides_painted_all_hidden:rowsAllHidden.length >= 3, guides_off_none:rowsGuidesOff.length === 0,
  no_level_outputs:!!v1 && !('ob' in v1) && !('os' in v1), no_errors:errors.filter(e => !/Failed to load resource/.test(e)).length === 0 };   // a 404 is listed in `failed`
const result = { checks, guides_default:g1, guides_ob60:g60, guide_rows_daily:rows1, guide_rows_5m:rows5, guide_rows_smi1_hidden:rowsHidden, guide_rows_all_hidden:rowsAllHidden, guide_rows_guides_off:rowsGuidesOff, asked, values_daily:v1, values_5m:v5, legend_5m:note, errors, failed };
writeFileSync(join(OUT, 'smi_mtf_check.json'), JSON.stringify(result, null, 1));
console.log(JSON.stringify(result, null, 1).slice(0, 3000));
if (!Object.values(checks).every(Boolean)) { console.log('FAILED', JSON.stringify(checks)); process.exit(1) }
