import { start } from '../../../apps/edge-bff/screener2/src/page.ts';
import * as press from '../../../apps/edge-bff/screener2/src/press.ts';
(globalThis as any).scPress = press;       // one file: what EDGE asks for beside its script stands in it (shared/load-apart.ts)
import { server } from './dummy.ts';
const { data, catalog, published } = JSON.parse(document.getElementById('boot')!.textContent!);
// the grey strip's own switch of the theme: in EDGE the shell has it
const root = document.documentElement, strip = document.getElementById('thm')!, draw = () => { const dark = root.classList.contains('dark'); strip.innerHTML = `<div class="seg sm" role="group" aria-label="Tema">${[['light', 'Terang'], ['dark', 'Gelap']].map(([k, t]) => { const on = (k === 'dark') === dark; return `<button type="button" data-a="theme:${k}"${on ? ' class="on"' : ''} aria-pressed="${on}">${t}</button>` }).join('')}</div>` };
strip.addEventListener('click', e => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a!.slice(6); if (t) { root.classList.toggle('dark', t === 'dark'); root.dataset.theme = t; draw() } }); draw();
/* what stands around the page in EDGE, invented: logos of any size as the real files are (218 to 1,000 px, one of them wide), one that fails, stocks without one; a watchlist
   in memory (ERRORS M1256: without them the HTML and every check saw letters only) */
// the exchange lists some stocks without a sector or an industry
data.rows.forEach((r: any, k: number) => { if (k % 23 === 7) r.sector = r.industry = null });
const hold = new Set<string>(), codes: string[] = data.rows.map((r: any) => r.t ?? r.ticker ?? r[0]), art = (t: string) => { const n = [...t].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7), w = [218, 512, 1000, 64][n % 4], h = n % 5 ? w : w / 2; return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 100 ${n % 5 ? 100 : 50}"><rect width="100" height="100" fill="hsl(${n % 360} 60% 42%)"/><circle cx="50" cy="${n % 5 ? 50 : 25}" r="20" fill="#fff"/></svg>`)}` };
start(server(data, catalog.indicators, catalog.radar, published, catalog.timeframes), catalog, { watched: async () => [...hold], watch: async (xs, on) => xs.forEach(t => on ? hold.add(t) : hold.delete(t)), terminal: () => { /* EDGE's own */ },
  logos: async () => Object.fromEntries(codes.filter((_, i) => i % 6 !== 5).map((t, i) => [t, i % 11 === 10 ? 'gone' : 'v'])), logoSrc: (t, v) => v === 'gone' ? 'data:image/png;base64,AAAA' : art(t) });
