// node build.mjs [out.html]: the page of the new Screener as one file on invented data (README.md)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { cardTf, dates, DS, E, esbuild, fontCss, inline, minCss, rd, release } from '../old_refined_mockup/shared.mjs';
import { patchCss } from '../old_refined_mockup/option_a/patches.mjs'; import { scope, tokenNames } from '../old_refined_mockup/interactive/scope.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), old = path.join(here, '../old_refined_mockup');
const common = { bundle: true, write: false, logLevel: 'warning', plugins: [cardTf, dates, release], loader: { '.json': 'json', '.css': 'empty' } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scrn-')), pre = path.join(tmp, 'pre.mjs');
fs.writeFileSync(pre, (await esbuild.build({ ...common, entryPoints: [path.join(old, 'interactive/pre.ts')], platform: 'node', format: 'esm' })).outputFiles[0].text);
const boot = await (await import(pathToFileURL(pre).href)).boot(); fs.rmSync(tmp, { recursive: true });
const js = inline((await esbuild.build({ ...common, entryPoints: [path.join(here, 'main.ts')], platform: 'browser', format: 'iife', target: 'es2022', minify: !process.argv.includes('--plain') })).outputFiles[0].text);
const look = [rd(path.join(DS, 'spec-v1.2.css')), rd(path.join(DS, 'edge-canonical.css')), rd(path.join(old, 'refined.css')), rd(path.join(old, 'interactive/page.css')), rd(path.join(old, 'interactive/bars.css')), rd(path.join(E, 'shared/broker-row.css')), rd(path.join(here, 'page.css')), rd(path.join(here, 'menus.css'))], css = [];
for (const t of look) css.push(await minCss(`@layer mock{${t}}`));
css.push(':where(.oldwin,.oldwin *:not(svg,svg *)){all:revert}');
css.push(await minCss(`.oldwin{font:var(--fw-regular) var(--fs-base)/var(--lh-base) var(--sans);color:var(--text);font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}.oldwin *{box-sizing:border-box}
${scope(patchCss(rd(path.join(E, 'screener/src/styles/screener.css'))) + '\n' + rd(path.join(here, 'window.css')), '.oldwin', tokenNames(look))}
${scope(rd(path.join(E, 'terminal/src/styles/spin.css')), '.oldwin', tokenNames(look))}`));
const src = rd(path.join(E, 'screener/src/icons.ts')), own = n => { const m = src.match(new RegExp(`\\b${n}:'([^']+)'`)); if (!m) throw new Error('no icon ' + n); return m[1] };
const acts = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${['copy', 'terminal', 'reset', 'save', 'plus', 'star', 'dup', 'send', 'gear'].map(n => `<symbol id="i-a-${n}" viewBox="0 0 24 24"><g stroke-width="2.2">${own(n)}</g></symbol>`).join('')}${Object.entries(JSON.parse(rd(path.join(here, 'sector-icons.json'))).icons).map(([k, x]) => `<symbol id="i-sec-${k}" viewBox="0 0 24 24">${x.d}</symbol>`).join('')}</defs></svg>`;
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Screener baru (data buatan)</title>
<style>${fontCss()}</style>${css.map(c => `<style>${c}</style>`).join('')}</head><body>
${rd(path.join(DS, 'icons.svg'))}${acts}
<div class="mock" lang="id"><span><b>Screener baru.</b> Data buatan<span class="xl">, bukan data pasar</span>.</span><span id="thm"></span></div>
<div class="board" id="app"><main class="pg"><header class="head" id="head"></header><div class="g3" id="g3"><section class="card bl" id="bld" aria-label="Screen builder"></section><section class="card tb" id="bar" aria-label="Filters and presets"></section><section class="card rs" id="res" aria-label="Results"></section><aside class="card dt" id="det" aria-label="Stock detail"></aside></div></main></div>
<div class="oldwin"><div id="overlay" hidden></div></div><div id="layer" hidden></div><div id="pop"></div><div id="toast"></div>
<script type="application/json" id="boot">${JSON.stringify(boot).replace(/</g, '\\u003c')}</script><script>${js}</script></body></html>`;
const out = process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(here, 'screener_baru.html'); fs.writeFileSync(out, html); console.log(out, (html.length / 1024 | 0) + ' KB');
