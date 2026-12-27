// node build.mjs [out.html] [--plain] [--full-css]: the page of the new Screener as one file on invented data (README.md)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { cardTf, dates, E, esbuild, fontCss, inline, minCss, rd, release } from '../old_refined_mockup/shared.mjs';
import { pageCatalog } from '../../../apps/screener-table/src/page-catalog.ts'; import { purge } from './purge.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), old = path.join(here, '../old_refined_mockup');
const common = { bundle: true, write: false, logLevel: 'warning', plugins: [cardTf, dates, release], loader: { '.json': 'json', '.css': 'empty' } };
const cat = JSON.parse(rd(path.join(E, '../screener-table/catalog.json')));
// --with=file.ts: more entries of the dictionary with invented figures of their own (ask_page/patterns.ts: its `catalog` before the figures are drawn, its `data` after)
const more = process.argv.find(a => a.startsWith('--with='))?.slice(7), extra = more && await import('data:text/javascript;base64,' + Buffer.from((await esbuild.build({ ...common, entryPoints: [path.resolve(more)], platform: 'node', format: 'esm' })).outputFiles[0].text).toString('base64')); extra?.catalog(cat);
// the Screener's formulas run here, once, for the spread of the invented figures; the page carries no formula
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scrn-')), pre = path.join(tmp, 'pre.mjs'), code = `export { boot } from ${JSON.stringify(path.join(old, 'interactive/pre.ts'))}; export { sample } from ${JSON.stringify(path.join(here, 'sample.ts'))};`;
fs.writeFileSync(pre, (await esbuild.build({ ...common, stdin: { contents: code, resolveDir: here, loader: 'ts' }, platform: 'node', format: 'esm' })).outputFiles[0].text);
const from = await import(pathToFileURL(pre).href), made = await from.sample(await from.boot(), cat); fs.rmSync(tmp, { recursive: true });
// what is published of the shorter timeframes (state.json of 23 December), and the indicators read by the day only
Object.assign(made.data, { day: JSON.parse(rd(path.join(E, '../screener-table/src/series.json'))).day, frames: { '4h': { through: made.data.price, per_year: 504, window: 1500 }, '1h': { through: made.data.price, per_year: 1765, window: 1500 }, '15m': { through: made.data.price, per_year: 5647, window: 1500 } } });
extra?.data(made.data);
const boot = { data: made.data, published: '24 Dec, 07:42 WIB', catalog: pageCatalog(cat) };
// what the page's own build gives it: the names its vite.config.ts defines and the sheets its entry imports, so the mockup follows the page (ERRORS M1264)
const app = path.join(E, 'screener2'), { define } = (await import(pathToFileURL(path.join(app, 'vite.config.ts')).href)).default(), sheets = [...rd(path.join(app, 'src/main.ts')).matchAll(/^import '([^']+\.css)';/gm)].map(m => path.join(app, 'src', m[1])); if (!sheets.length) throw new Error('src/main.ts imports no sheet');
const js = inline((await esbuild.build({ ...common, define, entryPoints: [path.join(here, 'main.ts')], platform: 'browser', format: 'iife', target: 'es2022', minify: !process.argv.includes('--plain') })).outputFiles[0].text);
// the page's own sheet and document (apps/edge-bff/screener2): the mockup adds its grey strip and the invented data, nothing else
const css = [(await esbuild.build({ stdin: { contents: sheets.map(x => `@import ${JSON.stringify(x)};`).join('\n'), resolveDir: here, loader: 'css' }, bundle: true, write: false, minify: true, logLevel: 'warning', target: ['chrome111', 'safari16.4', 'firefox113'] })).outputFiles[0].text, await minCss(rd(path.join(here, 'mock.css')))];
const doc = rd(path.join(app, 'index.html')), body = doc.slice(doc.indexOf('<body>') + 6, doc.indexOf('<script type="module"'));
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Screener baru (data buatan)</title>
<style>${fontCss()}</style>@CSS@</head><body>
${body.replace('<div class="board"', () => '<div class="mock" lang="id"><span><b>Screener baru.</b> Data buatan<span class="xl">, bukan data pasar</span>.</span><span id="thm"></span></div>\n<div class="board"')}<script type="application/json" id="boot">${JSON.stringify(boot).replace(/</g, '\\u003c')}</script><script>${js}</script></body></html>`;
const used = process.argv.includes('--full-css') ? css : css.map(c => purge(c, html)), page = html.replace('@CSS@', () => used.map(c => `<style>${c}</style>`).join(''));
const out = process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(here, 'screener_baru.html'); fs.writeFileSync(out, page); console.log(out, (page.length / 1024 | 0) + ' KB, script ' + (js.length / 1024 | 0) + ', data ' + (JSON.stringify(boot).length / 1024 | 0) + ', styles ' + (used.join('').length / 1024 | 0)); if (process.argv.includes('--presets')) console.log(JSON.stringify(made.presets));
