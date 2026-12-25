/* EXEC-CHART-PATTERNS CP226: the legs of a sideways box, the user's sketch of 2026-12-25 ("yg di liat coba ke tinggi jarak
   horizontal atas dan bawah + berapa banyak candlenya"): how high the box is, and how many bars a move takes from one line to
   the other. The distribution over every box the user has answered; sideways_eye.ts puts the table under a gallery (--html here, --tail there).

     node --experimental-strip-types --import ./apps/backtest-worker/loader/register.mjs verification/chart_patterns/sideways_legs.ts [--html <file>]
   prints the counts, and with --html writes the table. No stock, date or price is in them. */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { Stock } from './replay.ts';
import { answered } from './sideways_answer_labels.ts';
/** the turns of the box [a, t), in time order: a leg from one line to the other is at least 60% of the box's height, read on
    candle bodies as the engine does (the first bar by its close alone). k: 1 at the upper line, -1 at the lower one */
export function turnsOf(s: Stock, a: number, t: number, least = 0.6): { i: number; p: number; k: 1 | -1 }[] {
  const up = (i: number) => i === a ? s.C[i] : Math.max(s.O[i], s.C[i]), dn = (i: number) => i === a ? s.C[i] : Math.min(s.O[i], s.C[i]); let top = -Infinity, bot = Infinity; for(let i = a; i < t; i++){ top = Math.max(top, up(i)); bot = Math.min(bot, dn(i)) }
  const h = least * (top - bot), turns: { i: number; p: number; k: 1 | -1 }[] = []; let hi = a, lo = a, d = 0;
  for(let i = a; i < t; i++){ if(d >= 0 && up(i) > up(hi)) hi = i; if(d <= 0 && dn(i) < dn(lo)) lo = i; if(d >= 0 && up(hi) - dn(i) >= h && i > hi){ turns.push({ i: hi, p: up(hi), k: 1 }); d = -1; lo = i } else if(d <= 0 && up(i) - dn(lo) >= h && i > lo){ turns.push({ i: lo, p: dn(lo), k: -1 }); d = 1; hi = i } }
  if(d) turns.push(d === 1 ? { i: hi, p: up(hi), k: 1 } : { i: lo, p: dn(lo), k: -1 }); return turns;
}
/** the bars of each leg of the box [a, t) */
export function legsOf(s: Stock, a: number, t: number, least = 0.6): number[] { const T = turnsOf(s, a, t, least); return T.slice(1).map((x, j) => x.i - T[j].i) }
/** the line under a picture: the box's height and the bars of its legs */
export function legNote(s: Stock, a: number, t: number): string {
  const l = legsOf(s, a, t); return `tinggi kotak ${Math.round(100 * shareOf(s, a, t))}% dari rentang harga di sekitarnya` + (l.length ? ` · tiap kaki: ${l.join(', ')} candle (rata-rata ${(l.reduce((p, c) => p + c, 0) / l.length).toFixed(1).replace('.', ',')})` : '');
}
/** the box's height as a share of the range of its bars and the 60 before them (the engine's box_height_to_range) */
export function shareOf(s: Stock, a: number, t: number): number {
  let lo = Infinity, hi = -Infinity, top = s.C[a], bot = s.C[a]; for(let i = Math.max(0, a - 60); i < t; i++){ lo = Math.min(lo, s.L[i]); hi = Math.max(hi, s.H[i]) } for(let i = a + 1; i < t; i++){ top = Math.max(top, s.O[i], s.C[i]); bot = Math.min(bot, s.O[i], s.C[i]) } return (top - bot) / (hi - lo);
}
export interface Leg { answer: string; share: number; leg: number; legs: number }
/** every answered box with its height and the average bars of its legs */
export function legRows(): Leg[] { return answered().flatMap(x => { const l = legsOf(x.s, x.a, x.t); return l.length ? [{ answer: x.answer, share: shareOf(x.s, x.a, x.t), leg: l.reduce((p, c) => p + c, 0) / l.length, legs: l.length }] : [] }) }
const HIGH = [0.15, 0.25, 0.35], BARS = [4, 8, 14], band = (v: number, e: number[]) => e.filter(x => v >= x).length;
/** counts per height (row) and bars a leg (column): [accepted, accepted as a lower timeframe's, doubted or refused] */
export function table(rows = legRows()): number[][][] { const T = HIGH.concat(1).map(() => BARS.concat(1).map(() => [0, 0, 0])); for(const r of rows) T[band(r.share, HIGH)][band(r.leg, BARS)][r.answer === 'Y' ? 0 : r.answer === 'F' ? 1 : 2]++; return T }
export function tableHtml(rows = legRows()): string {
  const td = 'style="border:1px solid #e6e6e6;padding:8px;text-align:center"', cell = ([y, f, n]: number[]) => y + f + n ? `<b>${y}</b> utama<br><b>${f}</b> Lower TF<br><span style="color:#b42318"><b>${n}</b> ragu/ditolak</span>` : '-', H = ['di bawah 15%', '15–25%', '25–35%', '35% ke atas'];
  return `<details class="card" style="margin-top:14px"><summary style="cursor:pointer;font-weight:600;min-height:32px">Distribusi dari ${rows.length} kotak yang sudah Anda nilai (buka setelah selesai mengisi)</summary><p>Baris: tinggi kotak dibanding rentang harga di sekitarnya. Kolom: rata-rata candle dari satu garis ke garis lawannya.</p><div style="overflow-x:auto"><table style="border-collapse:collapse;width:100%;font-size:13px"><tr><th ${td}>Tinggi</th><th ${td}>kurang dari 4 candle</th><th ${td}>4–8 candle</th><th ${td}>8–14 candle</th><th ${td}>14 candle ke atas</th></tr>${table(rows).map((r, i) => `<tr><th ${td}>${H[i]}</th>${r.map(c => `<td ${td}>${cell(c)}</td>`).join('')}</tr>`).join('')}</table></div></details>`;
}
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href){ const rows = legRows(), k = process.argv.indexOf('--html'); if(k > 0) fs.writeFileSync(process.argv[k + 1], tableHtml(rows)); console.log(rows.length); for(const r of table(rows)) console.log(r.map(c => c.join('/').padStart(10)).join('')) }
