/* node verification/strategy_monitor/mockup/ai_trader/build.mjs : one HTML file (design system, Strategy Monitor v4's look, Inter, the code) */
import fs from 'node:fs'; import path from 'node:path';
const here = import.meta.dirname, root = path.join(here, '../../../..'), app = path.join(root, 'apps/edge-bff'), rd = f => fs.readFileSync(f, 'utf8');
const font = n => fs.readFileSync(path.join(app, 'static/fonts', n)).toString('base64'), face = (b, r) => `@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${b}) format("woff2");unicode-range:${r}}`;
const ps = f => rd(path.join(app, 'pattern_scan/src/styles', f)).replace(/@import[^;]+;/g, '');
const css = [face(font('inter-latin-ext-wght-normal.woff2'), 'U+0100-02FF,U+2200-2211,U+2213-22FF'), face(font('inter-latin-wght-normal.woff2'), 'U+0000-00FF,U+2000-206F,U+2191,U+2193,U+2212,U+2215,U+20AC,U+2122'), ps('spec-v1.2.css'), ps('edge-canonical.css'), ps('pattern_scan.css'), rd(path.join(here, '../v4/mock.css')), rd(path.join(here, 'mock.css'))].join('\n');
const icons = rd(path.join(root, '.claude/skills/edge-design-system/assets/icons.svg'));
fs.writeFileSync(path.join(here, 'ai_trader_mockup_v1.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Strategy Monitor · AI Trader · mockup v1</title><style>${css}</style></head><body>${icons}${rd(path.join(here, 'page.html'))}<script>${rd(path.join(here, 'mock.js'))}</script></body></html>`);
