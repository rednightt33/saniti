/* EXEC-CHART-PATTERNS CP219 (the user 2026-12-25: "coba buat galeri sideways dengan matamu sendiri dulu"): sideways
   channels the agent marks by eye on plain charts, before it looks at any output of the engine.

   Step 1, --windows <n>: windows of WIN bars drawn at random (one a stock, half daily, half 4 hours; a window with more than
   15% of bars without a range is drawn again), candles only, a bar ruler below and a price ruler 0 to 100 at the left; sheets
   of four in out/eye/. Which stock and which dates stand only in out/eye/windows-<tag>.json, never in Git.
   Step 2: the agent writes labels/eye_sideways.json from the pictures alone: per box its window, its first bar, its last bar
   (the bar before the breakout, or the last one seen inside), its upper and lower line on the 0 to 100 ruler, and a note.
   Step 3, --gallery: the marked boxes for the user, cut at the first close beyond a line (or a few bars after the last bar
   marked when none came), and, for the key alone, whether the engine shows the same box.

   The eight things looked for, written before the first picture was seen:
   1 both lines are level; 2 each line turned the price at least twice, at separate times; 3 the turns alternate, the price
   goes from one line to the other and is not stuck at one; 4 the lines run where the price turned (a lone wick may stand
   out), not at the farthest wick; 5 the box starts at the first turn after the move into it has ended; 6 at least 20 bars;
   7 the closes neither bend nor lean over the box; 8 the box is clearly lower than the moves around it.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/sideways_eye.ts --windows 32 [--tag E1] [--seed 9]     (then, with the marks written:)
       verification/chart_patterns/sideways_eye.ts --gallery verification/chart_patterns/out/gallery_SE1.html [--tag E1] */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { rng } from './items.ts';
import { loadFrom, type Stock } from './replay.ts';
const opt = (n: string, d = '') => { const k = process.argv.indexOf(n); return k > 0 ? process.argv[k + 1] : d }, TAG = opt('--tag', 'E1'), WIN = 150, OUT = 'verification/chart_patterns/out/eye', SETS = ['idx_1d_300', 'idx_4h_300'];
interface Win { id: string; set: string; ticker: string; i0: number; from: string }
const { chromium } = createRequire(import.meta.url)('playwright');
export const range = (s: Stock, i0: number, n = WIN): [number, number] => { let lo = Infinity, hi = -Infinity; for(let i = i0; i < Math.min(s.C.length, i0 + n); i++){ lo = Math.min(lo, s.L[i]); hi = Math.max(hi, s.H[i]) } return [lo, hi] };
/** candles of a window with both rulers; `box`: a marked box on it */
function plain(s: Stock, i0: number, n: number, W: number, H: number, title: string): string {
  const [lo0, hi0] = range(s, i0, n), pad = (hi0 - lo0) * 0.04, lo = lo0 - pad, hi = hi0 + pad, l = 30, t = 20, pw = W - l - 8, ph = H - t - 24, f = (v: number) => v.toFixed(1);
  const X = (i: number) => l + (i - i0 + 0.5) / n * pw, Y = (v: number) => t + (hi - v) / (hi - lo) * ph, cw = Math.max(1.5, pw / n * 0.66);
  let g = `<rect width="${W}" height="${H}" fill="#fff"/><text x="${l}" y="14" font-family="Inter,Arial" font-size="13" font-weight="700">${title}</text>`;
  for(let k = 0; k < n; k += 10) g += `<line x1="${f(X(i0 + k))}" x2="${f(X(i0 + k))}" y1="${t}" y2="${t + ph}" stroke="${k % 50 ? '#f1f1f1' : '#dcdcdc'}"/><text x="${f(X(i0 + k))}" y="${H - 8}" text-anchor="middle" font-family="Inter,Arial" font-size="11" fill="#555">${k}</text>`;
  for(let k = 0; k <= 100; k += 10){ const y = Y(lo0 + (hi0 - lo0) * k / 100); g += `<line x1="${l}" x2="${W - 8}" y1="${f(y)}" y2="${f(y)}" stroke="${k % 50 ? '#f1f1f1' : '#dcdcdc'}"/><text x="${l - 4}" y="${f(y + 4)}" text-anchor="end" font-family="Inter,Arial" font-size="11" fill="#555">${k}</text>` }
  for(let i = i0; i < Math.min(s.C.length, i0 + n); i++){ const c = s.C[i] >= s.O[i] ? '#089981' : '#f23645', x = X(i); g += `<line x1="${f(x)}" x2="${f(x)}" y1="${f(Y(s.H[i]))}" y2="${f(Y(s.L[i]))}" stroke="${c}"/><rect x="${f(x - cw / 2)}" y="${f(Y(Math.max(s.O[i], s.C[i])))}" width="${f(cw)}" height="${f(Math.max(1, Math.abs(Y(s.O[i]) - Y(s.C[i]))))}" fill="${c}"/>` }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
if(process.argv.includes('--windows')){
  const n = Number(opt('--windows', '32')), r = rng(Number(opt('--seed', '9'))), wins: Win[] = [], used = new Set<string>(), names = SETS.map(set => fs.readdirSync(`verification/chart_patterns/datasets/${set}`).filter(f => f.endsWith('.json') && f !== 'manifest.json').map(f => f.slice(0, -5)).sort()), svgs: string[] = [];
  while(wins.length < n){ const k = wins.length % 2, ticker = names[k][Math.floor(r() * names[k].length)]; if(used.has(ticker)) continue; const s = loadFrom(`verification/chart_patterns/datasets/${SETS[k]}`, ticker) as Stock; if(s.C.length < WIN + 60) continue;
    const i0 = Math.floor(r() * (s.C.length - WIN - 1)); let still = 0; for(let i = i0; i < i0 + WIN; i++) if(s.H[i] === s.L[i]) still++; if(still > 0.15 * WIN) continue;
    used.add(ticker); const id = 'e' + String(wins.length + 1).padStart(2, '0'); wins.push({ id, set: SETS[k], ticker, i0, from: s.T[i0] }); svgs.push(plain(s, i0, WIN, 1000, 470, id)) }
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(`${OUT}/windows-${TAG}.json`, JSON.stringify({ tag: TAG, win: WIN, windows: wins }, null, 1));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1000, height: 1900 } });
  for(let k = 0; k < svgs.length; k += 4){ await p.setContent(`<body style="margin:0">${svgs.slice(k, k + 4).map(x => `<div style="line-height:0">${x}</div>`).join('')}</body>`); await p.screenshot({ path: `${OUT}/${TAG}-${k / 4 + 1}.png`, fullPage: true }) }
  await b.close(); console.log(JSON.stringify({ windows: wins.length, sheets: Math.ceil(svgs.length / 4) }));
}
