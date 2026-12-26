import { start } from '../../../apps/edge-bff/screener2/src/page.ts';
import { server } from './dummy.ts';
const { data, catalog, published } = JSON.parse(document.getElementById('boot')!.textContent!);
// the grey strip's own switch of the theme: in EDGE the shell has it
const root = document.documentElement, strip = document.getElementById('thm')!, draw = () => { const dark = root.classList.contains('dark'); strip.innerHTML = `<div class="seg sm" role="group" aria-label="Tema">${[['light', 'Terang'], ['dark', 'Gelap']].map(([k, t]) => { const on = (k === 'dark') === dark; return `<button type="button" data-a="theme:${k}"${on ? ' class="on"' : ''} aria-pressed="${on}">${t}</button>` }).join('')}</div>` };
strip.addEventListener('click', e => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a!.slice(6); if (t) { root.classList.toggle('dark', t === 'dark'); root.dataset.theme = t; draw() } }); draw();
start(server(data, catalog.indicators, catalog.radar, published, catalog.timeframes), catalog);
