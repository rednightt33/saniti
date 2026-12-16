/* EXEC-TERMINAL-REFINE R9 (the user 2026-12-15: "Kita akan gunakan opsi 1 ya, dalam hal bagaimana nama broker di-show ini
   skopnya hanyalah untuk menu-menu kalau kita menambahkan broker saja. Jadi cek juga module2 lain"): the add-broker menus
   outside the Terminal (the Terminal's box A is look_check11's "R9 box A list rows"), measured in Chromium at 1440, 1152 and
   390, light and dark, on the pages' own modules and CSS bundled with made-up brokers (no market data): the shared Brokers
   window (Broker P&L, Leaderboard), the Screener's broker picker (plain and typed), the Backtest's broker field and the
   Leaderboard's Nego Brokers picker. Fails (exit 1) when a broker row is not one line, its name wraps or is not 11.5 px, its
   code not 12 px at 500, its class dot not 7 px, a row leaves its list or the window, a checkbox is blue, a menu without a
   control per row is not two columns (one with one: one column, its switches clear of the name), the Backtest field's open
   state is blue or has no soft shadow, or its Enter and press do not choose and close.
   Usage (from the repository root; the Terminal's esbuild, apps/edge-bff/terminal/node_modules):
     node verification/terminal_refine/broker_rows_check.mjs [OUT]
   OUT: where the screenshots and r9_result.json go (else a new temporary directory, printed). Playwright is taken from the
   global npm folder ($PLAYWRIGHT_MODULE_DIR to name another). */
import { execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const EDGE = fileURLToPath(new URL('../../apps/edge-bff', import.meta.url));
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('broker_rows_check: playwright not found (npm i -g playwright, or set PLAYWRIGHT_MODULE_DIR)');
})();
const { chromium } = playwright;
const { buildSync } = createRequire(join(EDGE, 'terminal/node_modules/'))('esbuild');
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'broker-rows-')); mkdirSync(OUT, { recursive: true });
const SRC = mkdtempSync(join(tmpdir(), 'broker-rows-src-'));
console.log(`broker_rows_check: screenshots in ${OUT}`);
writeFileSync(join(SRC, 'brokers.ts'), "// made-up stand-in brokers (no real data): codes, names of several lengths, every class and none\nexport const LIST = [\n  ['AA', 'Alpha Sekuritas Indonesia', 'Institutional-heavy', 'Foreign'], ['AB', 'Bravo Capital', 'Retail-heavy', 'Domestic'],\n  ['AC', 'Charlie Investindo Pratama Sekuritas Nusantara', 'Mixed', 'Domestic'], ['AD', 'Delta', 'Niche', 'Domestic'],\n  ['AE', 'Echo Securities Indonesia', 'Institutional-heavy', 'Foreign'], ['AF', 'Foxtrot Mandiri Sekuritas', null, 'Domestic'],\n  ['AG', 'Golf Daya Sekuritas', 'Retail-heavy', 'Domestic'], ['AH', 'Hotel Nusa Sekuritas', 'Mixed', 'Domestic'],\n  ['AI', 'India Ekuitas', 'Retail-heavy', 'Domestic'], ['AJ', 'Juliet Asia Securities', 'Institutional-heavy', 'Foreign'],\n  ['AK', 'Kilo Prima Sekuritas', 'Mixed', 'Domestic'], ['AL', 'Lima Valbury', 'Retail-heavy', 'Domestic'],\n  ['AM', 'Mike Asset Management Sekuritas', 'Niche', 'Domestic'], ['AN', 'November Sekuritas', 'Retail-heavy', 'Domestic'],\n  ['AO', 'Oscar Global', 'Institutional-heavy', 'Foreign'], ['AP', 'Papa Panin Sekuritas', 'Mixed', 'Domestic'],\n] as const;\n");
const ENTRIES = {
 "screener": "import '${EDGE}/shared/broker-row.css';\nimport '${EDGE}/screener/src/styles/screener.css';\nimport { ctx } from '${EDGE}/screener/src/state.ts';\nimport { brokerPickHtml, bindBrokerPick } from '${EDGE}/screener/src/broker-pick.ts';\nimport { LIST } from './brokers.ts';\n(ctx as any).catalog = { data: { brokers: LIST.map(([code, name, cls, type]) => ({ code, name, type, ...(cls ? { cls } : {}) })) } };\nconst plain = { key: 'brokers', type: 'brokers', label: 'Brokers', default: '' } as any, typed = { key: 'brokers', type: 'brokers', label: 'Brokers', default: '', typed: true } as any;\ndocument.body.innerHTML = '<div class=\"qwin\" style=\"padding:24px;display:flex;gap:24px\"><div id=\"f1\"></div><div id=\"f2\"></div></div>';\ndocument.getElementById('f1')!.innerHTML = brokerPickHtml(plain, 'AA,AC' as any, 'data-x=\"plain\"', 'Brokers', '');\ndocument.getElementById('f2')!.innerHTML = brokerPickHtml(typed, 'AA:F,AC' as any, 'data-x=\"typed\"', 'Brokers', '');\nbindBrokerPick();\n(window as any).ready = true;\n",
 "backtest": "import '${EDGE}/shared/broker-row.css';\nimport '${EDGE}/backtest/src/styles/backtest.css';\nimport '${EDGE}/backtest/src/styles/design.css';\nimport { PROVISIONAL, setEnv } from '${EDGE}/backtest/src/env.ts';\nimport { SC } from '${EDGE}/backtest/src/grammar.ts';\nimport { bindBrokerField, brokerFieldHtml } from '${EDGE}/backtest/src/brokerfield.ts';\nimport { LIST } from './brokers.ts';\nsetEnv({} as any, { ...PROVISIONAL, flow: { ...PROVISIONAL.flow, brokers: LIST.map(x => x[0]) as any } });\nSC.brokers = LIST.map(([code, name, cls, type]) => ({ code, name, type, ...(cls ? { cls } : {}) })) as any;\ndocument.body.innerHTML = '<div class=\"b\" style=\"padding:24px;width:260px\"><label class=\"fld\" style=\"display:grid;grid-template-columns:minmax(0,1fr)\"><span>Broker</span><span id=\"fx\"></span></label><div id=\"log\"></div></div>';\nconst draw = (v: string) => { document.getElementById('fx')!.innerHTML = brokerFieldHtml(v, 'data-c=\"x\" data-p=\"broker\"', 'Broker', 'inp sm');\n  (document.querySelector('[data-c=\"x\"]') as HTMLInputElement).onchange = e => { (window as any).picked = (e.target as HTMLInputElement).value; draw((e.target as HTMLInputElement).value) } };\ndraw('AC');\nbindBrokerField();\n(window as any).ready = true;\n",
 "window": "import '${EDGE}/broker_pnl/src/styles/spec-v1.2.css';\nimport '${EDGE}/broker_pnl/src/styles/edge-canonical.css';\nimport '${EDGE}/shared/broker-picker.css';\nimport '${EDGE}/shared/broker-row.css';\nimport { openBrokerPicker } from '${EDGE}/shared/broker-picker.ts';\nimport { LIST } from './brokers.ts';\nconst key = (c: string | null) => ({ 'Institutional-heavy': 'inst', 'Retail-heavy': 'ret', Mixed: 'mixed', Niche: 'niche' } as any)[c ?? ''] ?? null;\ndocument.body.innerHTML = '<button id=\"own\" class=\"btn sm\">Broker: Chosen</button>';\n(window as any).open = () => openBrokerPicker({ brokers: LIST.map(([code, name, cls]) => ({ code, name, cls: key(cls) })), start: { cls: null, sides: ['D', 'F'], keys: ['AA-F'] }, classes: true, owner: document.getElementById('own')!, apply: () => {} });\n(window as any).ready = true;\n",
 "lb": "import '${EDGE}/leaderboard/src/styles/spec-v1.2.css';\nimport '${EDGE}/leaderboard/src/styles/edge-canonical.css';\nimport '${EDGE}/leaderboard/src/styles/leaderboard.css';\nimport '${EDGE}/shared/broker-picker.css';\nimport '${EDGE}/shared/broker-row.css';\nimport { S } from '${EDGE}/leaderboard/src/state.ts';\nimport { brokersPicker } from '${EDGE}/leaderboard/src/dialogs.ts';\nimport { LIST } from './brokers.ts';\nconst key = (c: string | null) => ({ 'Institutional-heavy': 'inst', 'Retail-heavy': 'ret', Mixed: 'mixed', Niche: 'niche' } as any)[c ?? ''] ?? null;\n(S as any).base = { ok: { brokers: { code: LIST.map(x => x[0]), name: LIST.map(x => x[1]), type: LIST.map(x => x[3] === 'Foreign' ? 'F' : 'D'), cls: LIST.map(x => key(x[2])) } } };\n(window as any).open = () => brokersPicker(['AA'], () => {});\n(window as any).ready = true;\n"
};
for (const [n, text] of Object.entries(ENTRIES)) {
  writeFileSync(join(SRC, `${n}_entry.ts`), text.replaceAll('${EDGE}', EDGE));
  buildSync({ entryPoints: [join(SRC, `${n}_entry.ts`)], bundle: true, format: 'iife', outdir: join(SRC, `out_${n}`), loader: { '.svg': 'text', '.png': 'dataurl', '.woff': 'dataurl' }, external: ['*.woff2'], logLevel: 'warning' });
}
const page = n => `<!doctype html><html><head><meta charset="utf-8"><style>${readFileSync(join(SRC, `out_${n}/${n}_entry.css`), 'utf8')}</style></head><body><script>${readFileSync(join(SRC, `out_${n}/${n}_entry.js`), 'utf8')}</script></body></html>`;
const rowsOf = sel => (async p => p.$$eval(sel, (rs) => rs.map(r => { const b = r.getBoundingClientRect(), nm = r.querySelector('.brow-nm'), dot = r.querySelector('.brow-dot');
  const lst = r.closest('.bkf-l,.bpk-l,.bpk-list,.pk-list'), L = lst ? lst.getBoundingClientRect() : null;
  return { code: r.querySelector('.brow-code')?.textContent, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height),
    nmCut: nm ? nm.scrollWidth > nm.clientWidth + 0.5 : null, nmOneLine: nm ? nm.getBoundingClientRect().height < 20 : null, ws: nm ? getComputedStyle(nm).whiteSpace : null,
    dot: dot ? getComputedStyle(dot).backgroundColor : null, dotW: dot ? dot.getBoundingClientRect().width : null,
    inside: L ? b.left >= L.left - 0.5 && b.right <= L.right + 0.5 : true, inWin: b.left >= 0 && b.right <= innerWidth,
    check: r.querySelector('input[type=checkbox]') ? getComputedStyle(r.querySelector('input[type=checkbox]')).accentColor : null,
    fs: [getComputedStyle(r.querySelector('.brow-code')).fontSize, getComputedStyle(r.querySelector('.brow-code')).fontWeight, nm ? getComputedStyle(nm).fontSize : null] } })));
const blue = c => { const m = /rgba?\((\d+), ?(\d+), ?(\d+)/.exec(c || ''); return !!m && +m[3] > 150 && +m[3] > +m[1] + 60 && +m[3] > +m[2] + 30 };
const browser = await chromium.launch(), R = {};
for (const theme of ['light', 'dark']) for (const w of [1440, 1152, 390]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 860 }, colorScheme: theme });
  const res = {};
  for (const n of ['screener', 'backtest', 'window', 'lb']) {
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.setContent(page(n)); await p.waitForFunction(() => window.ready);
    if (theme === 'dark') await p.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.dataset.theme = 'dark' });
    if (n === 'screener') {
      const one = {};
      for (const f of ['f1', 'f2']) {
        await p.click(`#${f} [data-bpkopen]`); await p.waitForSelector('.bpk-pop');
        const pop = await p.$eval('.bpk-pop', e => { const r = e.getBoundingClientRect(), l = e.querySelector('.bpk-l'); return { x: Math.round(r.x), w: Math.round(r.width), inWin: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, grid: getComputedStyle(l).display, cols: getComputedStyle(l).gridTemplateColumns } });
        const rows = await rowsOf(f === 'f1' ? 'label.bpk-o.brow' : 'div.bpk-o:not(.bpk-g) label.brow')(p);
        const btn = await p.$eval(`#${f} [data-bpkopen]`, b => ({ border: getComputedStyle(b).borderColor, shadow: getComputedStyle(b).boxShadow }));
        await p.screenshot({ path: `${OUT}/r9_screener_${f === 'f1' ? 'plain' : 'typed'}_${w}_${theme}.png` });
        one[f === 'f1' ? 'plain' : 'typed'] = { pop, rows, btn, colsX: [...new Set(rows.map(r => r.x))].length };
        await p.keyboard.press('Escape'); await p.waitForTimeout(100);
      }
      res.screener = { ...one, errs };
    } else if (n === 'backtest') {
      await p.click('[data-bkfopen]'); await p.waitForSelector('.bkf-pop');
      const pop = await p.$eval('.bkf-pop', e => { const r = e.getBoundingClientRect(), l = e.querySelector('.bkf-l'); return { x: Math.round(r.x), w: Math.round(r.width), inWin: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, grid: getComputedStyle(l).display, cols: getComputedStyle(l).gridTemplateColumns, focus: document.activeElement?.closest('.bkf-q') ? 'search' : document.activeElement?.tagName } });
      const rows = await rowsOf('.bkf-o')(p);
      const btn = await p.$eval('[data-bkfopen]', b => ({ border: getComputedStyle(b).borderColor, shadow: getComputedStyle(b).boxShadow, expanded: b.getAttribute('aria-expanded') }));
      const on = await p.$eval('.bkf-o.on', b => getComputedStyle(b).backgroundColor);
      await p.screenshot({ path: `${OUT}/r9_backtest_${w}_${theme}.png` });
      await p.fill('.bkf-q input', 'ae'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
      const picked = await p.evaluate(() => ({ picked: window.picked, open: !!document.querySelector('.bkf-pop'), shown: document.querySelector('[data-bkfopen] .brow-code')?.textContent, focus: document.activeElement?.matches('[data-bkfopen]') }));
      await p.click('[data-bkfopen]'); await p.click('.bkf-o[data-bkf="AH"]'); await p.waitForTimeout(100);
      const clicked = await p.evaluate(() => ({ picked: window.picked, open: !!document.querySelector('.bkf-pop') }));
      res.backtest = { pop, rows, btn, on, picked, clicked, colsX: [...new Set(rows.map(r => r.x))].length, errs };
    } else if (n === 'lb') {
      await p.evaluate(() => window.open()); await p.waitForSelector('.pk .pk-list');
      const pop = await p.$eval('.pk', e => { const r = e.getBoundingClientRect(), l = e.querySelector('.pk-list'); return { w: Math.round(r.width), inWin: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, cols: getComputedStyle(l).gridTemplateColumns } });
      const rows = await rowsOf('.pk-r.brow')(p);
      await p.screenshot({ path: `${OUT}/r9_leaderboard_${w}_${theme}.png` });
      res.lb = { pop, rows, colsX: [...new Set(rows.map(r => r.x))].length, errs };
    } else {
      await p.evaluate(() => window.open()); await p.waitForSelector('.bpk');
      const pop = await p.$eval('.bpk', e => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), inWin: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight } });
      const rows = await rowsOf('.bpk-nm.brow')(p);
      const sd = await p.$$eval('.bpk-r', rs => rs.slice(0, 3).map(r => { const n = r.querySelector('.bpk-nm').getBoundingClientRect(), s = [...r.querySelectorAll('.bpk-sd')].map(x => x.getBoundingClientRect());
        return { overlap: s.some(x => x.left < n.right - 0.5), rowH: Math.round(r.getBoundingClientRect().height), on: [...r.querySelectorAll('.bpk-sd[aria-pressed="true"]')].map(x => getComputedStyle(x).backgroundColor) } }));
      await p.screenshot({ path: `${OUT}/r9_window_${w}_${theme}.png` });
      res.window = { pop, rows, sd, colsX: [...new Set(rows.map(r => r.x))].length, errs };
    }
    await p.close();
  }
  R[`${w}_${theme}`] = res; await ctx.close();
}
await browser.close();
writeFileSync(`${OUT}/r9_result.json`, JSON.stringify(R, null, 1));
// verdicts
const bad = [];
for (const [k, v] of Object.entries(R)) {
  const lists = { 'screener plain': v.screener.plain, 'screener typed': v.screener.typed, backtest: v.backtest, window: v.window, leaderboard: v.lb };
  for (const [n, l] of Object.entries(lists)) {
    if (l.rows.length < 4) bad.push(`${k} ${n}: ${l.rows.length} rows`);
    for (const r of l.rows) {
      if (r.nmOneLine === false || (r.ws && r.ws !== 'nowrap')) bad.push(`${k} ${n} ${r.code}: name wraps`);
      if (!r.inside || !r.inWin) bad.push(`${k} ${n} ${r.code}: outside its list or the window`);
      if (r.h > 40) bad.push(`${k} ${n} ${r.code}: ${r.h} px high`);
      if (r.dotW !== 7) bad.push(`${k} ${n} ${r.code}: dot ${r.dotW}`);
      if (r.fs.join() !== '12px,500,11.5px') bad.push(`${k} ${n} ${r.code}: code / name type ${r.fs}`);
      if (r.check && blue(r.check)) bad.push(`${k} ${n} ${r.code}: blue checkbox ${r.check}`);
    }
    if (l.pop && !l.pop.inWin) bad.push(`${k} ${n}: the list is outside the window`);
  }
  const two = (l, n) => { if (l.colsX !== 2) bad.push(`${k} ${n}: ${l.colsX} columns`) };
  two(v.screener.plain, 'screener plain'); two(v.backtest, 'backtest'); if (k.startsWith('390')) { if (v.lb.colsX !== 2) bad.push(`${k} leaderboard: ${v.lb.colsX} columns`) } else two(v.lb, 'leaderboard');
  if (v.screener.typed.colsX !== 1) bad.push(`${k} screener typed: ${v.screener.typed.colsX} columns (one expected: its F/D choice)`);
  if (v.window.colsX !== 1 || v.window.sd.some(s => s.overlap)) bad.push(`${k} window: columns ${v.window.colsX}, switches overlap the name`);
  if (blue(v.backtest.btn.border) || blue(v.backtest.on) || v.backtest.btn.shadow === 'none') bad.push(`${k} backtest open state: ${JSON.stringify(v.backtest.btn)} ${v.backtest.on}`);
  if (v.backtest.picked.picked !== 'AE' || v.backtest.picked.open || v.backtest.picked.shown !== 'AE' || !v.backtest.picked.focus) bad.push(`${k} backtest Enter: ${JSON.stringify(v.backtest.picked)}`);
  if (v.backtest.clicked.picked !== 'AH' || v.backtest.clicked.open) bad.push(`${k} backtest click: ${JSON.stringify(v.backtest.clicked)}`);
  for (const n of ['screener', 'backtest', 'window', 'lb']) if (v[n].errs.length) bad.push(`${k} ${n} errors ${v[n].errs}`);
}
console.log(bad.length ? 'FAIL\n' + bad.join('\n') : 'PASS');
process.exit(bad.length ? 1 : 0);
