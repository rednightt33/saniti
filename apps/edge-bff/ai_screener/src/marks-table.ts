/* Brokers over the days marked with Alt+S and the period of Alt+B (EXEC UD1164; the mockup of 2027-01-01, "Sesuai, bangun"): what each bought less what it sold, in all and on each of them. One table for the chat beside a chart and for the AI Screener's own page, where such a conversation is opened again. */
import { evenTable } from '../../shared/table-fit.ts';
import { esc } from './bits.ts';

export interface Marked { /** so many trading days in all, each counted once */ days: number; marks: { n: string; from: string; to: string }[]; buy: Row[]; sell: Row[] }
interface Row { c: string; n: string; v: number; per?: (number | null)[] }
const M = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), d1 = (d: string) => `${Number(d.slice(8, 10))} ${M[Number(d.slice(5, 7)) - 1]}`;
/** "10 Nov", "24–27 Nov": short, so that a column is no wider than its figures; of a coin's candle its time too */
export const daysText = (a: string, b: string): string => a === b ? a.length > 10 ? `${d1(a)} ${a.slice(11, 16)}` : d1(a) : a.length > 10 ? `${d1(a)} ${a.slice(11, 16)} – ${a.slice(0, 10) === b.slice(0, 10) ? '' : `${d1(b)} `}${b.slice(11, 16)}` : a.slice(0, 7) === b.slice(0, 7) ? `${Number(a.slice(8, 10))}–${d1(b)}` : `${d1(a)}–${d1(b)}`;
/** the marks a question is of, as they stand in the field and over the question */
export const marksText = (ms: readonly { n: string; from: string; to: string }[], after: (n: string) => string = () => ''): string => ms.map(m => `<span><b>${esc(m.n)}</b> ${daysText(m.from, m.to)}${after(m.n)}</span>`).join('');
/** rupiah billions as they are written in a narrow column; what is nothing is 0, and where the data has none of those days there is a dash */
const amount = (v: number): string => { const a = Math.abs(v), s = v < 0 ? '−' : '+'; return a < 5e-4 ? '0' : a >= 1000 ? `${s}${(a / 1000).toFixed(1)}T` : a >= .9995 ? `${s}${a.toFixed(a >= 100 ? 0 : 1)}B` : `${s}${Math.max(1, Math.round(a * 1000))}M` }, tone = (v: number): string => Math.abs(v) < 5e-4 ? 'zz' : v > 0 ? 'up' : 'dn';
export function marksTable(b: Marked, dot: (c: string) => string = () => ''): string {
  const cell = (v: number | null | undefined) => v === null || v === undefined ? '<td class="zz">—</td>' : `<td class="${tone(v)}">${amount(v)}</td>`, row = (x: Row) => `<tr><td><b title="${esc(x.n)}">${dot(x.c)}${esc(x.c)}</b></td>${cell(x.v)}${b.marks.map((_, k) => cell(x.per?.[k])).join('')}</tr>`, part = (t: string, c: string, xs: Row[]) => `<tr class="hd"><td colspan="${b.marks.length + 2}"><i class="${c}"></i>${t}</td></tr>${xs.map(row).join('') || `<tr class="hd no"><td colspan="${b.marks.length + 2}">Nobody</td></tr>`}`;
  return `<div class="bw"><table class="bm"><thead><tr><th>Broker</th><th><b>Total</b>${b.days} day${b.days === 1 ? '' : 's'}</th>${b.marks.map(m => `<th><b>${esc(m.n)}</b>${daysText(m.from, m.to)}</th>`).join('')}</tr></thead><tbody>${part('Top accumulators', 'u', b.buy)}${part('Top distributors', 'w', b.sell)}</tbody></table></div>`;
}
/** the same gap between every two columns (UI_TABLES_LAYOUT.md T1); more marks than have room go on sideways, the brokers staying where they are */
export function evenMarks(e: ParentNode): void { for (const t of e.querySelectorAll<HTMLTableElement>('.bm')) { const box = t.parentElement!, n = t.tHead!.rows[0].cells.length; if (!box.clientWidth) continue; evenTable(t, box.clientWidth, { sides: Array.from({ length: n }, (_, k) => k ? 'r' : 'l'), lead: 0, tail: 0, open: 6, solid: 'svg,img,i' /* the square before a broker is part of its name */ }); box.classList.toggle('wide', t.getBoundingClientRect().width > box.clientWidth + 1) } }
