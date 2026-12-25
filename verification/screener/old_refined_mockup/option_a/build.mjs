// node build.mjs [out.html]: option A as one file (no outside request). See ../README.md.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { dates, E, esbuild, fontCss, inline, labIds, minCss, rd, release } from '../shared.mjs';
import { patchCss, patches } from './patches.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), SCR = path.join(E, 'screener');
const js = inline((await esbuild.build({ bundle: true, write: false, logLevel: 'warning', plugins: [patches, dates, release], loader: { '.json': 'json', '.css': 'empty' }, entryPoints: [path.join(here, 'main.ts')], platform: 'browser', format: 'iife', target: 'es2022', minify: !process.argv.includes('--plain') })).outputFiles[0].text);
const css = []; for (const f of [path.join(E, 'shared/broker-row.css'), path.join(E, 'shared/legend.css'), path.join(SCR, 'src/styles/screener.css'), path.join(E, 'terminal/src/styles/spin.css'), path.join(here, 'theme.css')]) css.push(`<style>${await minCss(f.endsWith('screener.css') ? patchCss(rd(f)) : rd(f))}</style>`);
const page = rd(path.join(SCR, 'index.html')), body = page.slice(page.indexOf('<main'), page.indexOf('<script type="module"'));
// a viewer's frame may refuse the browser's storage: then this visit keeps it in memory
const store = `(function(){try{localStorage.setItem('__t','1');localStorage.removeItem('__t')}catch(e){var m={};Object.defineProperty(window,'localStorage',{value:{getItem:function(k){return k in m?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]},clear:function(){m={}}}})}})();`;
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Screener opsi A · susunan asli, tema EDGE (data buatan)</title>
<meta name="claude:search" content="Interactive mockup, option A, of a stock screener page on made-up data: the current page's layout and every control, in the EDGE look. A person combines indicators and filters, picks a timeframe per condition, screens, sorts and reads why a stock passed. Also called: stock scanner, screener mockup.">
<style>${fontCss()}</style>${css.join('')}</head><body>
<div class="mock" lang="id"><span><b>Opsi A.</b> Susunan dan fitur Screener asli, tema dirapikan ke EDGE. Semua angka data buatan, bukan data pasar.</span><span class="seg sm" id="thm" role="group" aria-label="Tema"><button type="button" data-t="light">Terang</button><button type="button" data-t="dark">Gelap</button></span></div>
${body}<script>${store}</script><script>${js}</script></body></html>`;
for (const id of labIds) if (new RegExp(`["']${id}["']`).test(js)) console.warn('a lab id in the script:', id);
const out = process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(here, 'screener_opsi_a.html'); fs.writeFileSync(out, html);
console.log(out, (html.length / 1024 | 0) + ' KB', 'script', (js.length / 1024 | 0) + ' KB');
