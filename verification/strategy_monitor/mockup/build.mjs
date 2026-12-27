/* node verification/strategy_monitor/mockup/build.mjs <esbuild folder>: one HTML file with the design system, Inter and the code inside */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const here = import.meta.dirname, root = path.join(here, '../../..'), ds = path.join(root, '.claude/skills/edge-design-system/assets'), rd = f => fs.readFileSync(f, 'utf8');
const { buildSync } = createRequire(path.resolve(process.argv[2] ?? '.', 'x.js'))('esbuild');
const js = buildSync({ entryPoints: [path.join(here, 'mock.ts')], bundle: true, minify: true, format: 'iife', write: false }).outputFiles[0].text;
const font = fs.readFileSync(path.join(root, 'apps/edge-bff/static/fonts/inter-latin-wght-normal.woff2')).toString('base64'), ext = fs.readFileSync(path.join(root, 'apps/edge-bff/static/fonts/inter-latin-ext-wght-normal.woff2')).toString('base64');
const face = (b, r) => `@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${b}) format("woff2");unicode-range:${r}}`;
const css = [face(ext, 'U+0100-02FF,U+2200-22FF'), face(font, 'U+0000-00FF,U+2000-206F,U+2191,U+2193,U+2212,U+2215,U+20AC,U+2122'), rd(path.join(ds, 'spec-v1.2.css')), rd(path.join(ds, 'edge-canonical.css')), rd(path.join(root, 'apps/edge-bff/shared/even-gaps.css')), rd(path.join(here, 'mock.css'))].join('\n');
fs.writeFileSync(path.join(here, 'strategy_monitor_mockup_v1.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Strategy Monitor · mockup</title><style>${css}</style></head><body>${rd(path.join(ds, 'icons.svg'))}${rd(path.join(here, 'page.html'))}<script>${js.replace(/<\/script/g, '<\\/script')}</script></body></html>`);
