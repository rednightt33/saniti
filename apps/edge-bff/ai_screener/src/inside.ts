/* A row of the calculator's table opened in its place (EXEC UD1159, mock-up "Detail dengan klik"): its days or weeks, and the brokers behind its figure. The service works it out once (apps/screener-table/src/inside.ts), no model is asked and nothing is paid, and it stays with the answer. The table of the page (measure-card.ts) and the one beside a chart (beside-measure.ts) draw it the same. */
import { esc } from './view.ts';
import { cellT, spanT, type Cell, type Pack, type TableM } from './measure-words.ts';
import type { Group } from '../../shared/measure.ts';

export interface Inside { from: string; to: string; per: 'day' | 'week' | 'month'; groups: Group[]; by?: { from: string; to: string; rows: { c: string; v: number; p: number | null }[]; more: number; regular?: 1 } }
type Opened = { on: boolean; x?: Inside; no?: string };
/* kept with the answer itself: this file is in the page's file of the calculator and in that of a chart (vite.config.ts), which share nothing else */
const KEPT = Symbol.for('edge.opened'), of = (r: object): Map<string, Opened> => (r as any)[KEPT] ??= new Map(), keyOf = (d: readonly [string, string]) => d.join('..');
/** a row opened, or closed: `r` is the answer it stands in, `k` its days */
export async function turn(r: { ask: unknown; measure: unknown }, k: string, get: (x: any) => Promise<unknown>, draw: () => void): Promise<void> {
  const m = of(r), x = m.get(k) ?? { on: false }; m.set(k, x); x.on = !x.on; draw(); if (!x.on || x.x) return; delete x.no; const [from, to] = k.split('..');
  try { x.x = await get({ ask: r.ask, measure: r.measure, open: { from, to } }) as Inside } catch (e) { x.no = e instanceof Error && e.message ? e.message : 'This could not be read. Close it and try again.' } if (x.on) draw();
}
/** of a row that opens: what its line carries */
export const opener = (r: object, d: readonly [string, string] | undefined): string => d ? ` data-ms="open" data-o="${keyOf(d)}" aria-expanded="${!!of(r).get(keyOf(d))?.on}" tabindex="0"` : '';
/** the place of the arrow: in every row of a table one row of which opens */
export const arrow = (m: TableM): string => m.rows.some(x => x.open) ? '<i class="rv"></i>' : '';
const DAY = 'Sun Mon Tue Wed Thu Fri Sat'.split(' '), MON = 'January February March April May June July August September October November December'.split(' '), tone = (c: Cell) => c.tone ? ` class="${c.tone}"` : '', rp = (v: number) => `<span class="${v < 0 ? 'dn' : 'up'}">${cellT(v, 'Rp B', true)}</span>`;
/** the lines under a row that stands open */
export function under(r: object, m: TableM, p: Pack, d: readonly [string, string] | undefined): string {
  const o = d && of(r).get(keyOf(d)); if (!o?.on) return ''; const n = m.heads.length, at = m.inner!.at, wide = (t: string) => `<tr class="su"><td colspan="${n}"><i class="ri"></i>${t}</td></tr>`, line = (first: string, cells: Record<number, string>) => `<tr class="su"><td><i class="ri"></i>${first}</td>${Array.from({ length: n - 1 }, (_, k) => cells[k + 1] ?? '<td></td>').join('')}</tr>`; if (!o.x) return wide(esc(o.no ?? 'Reading…'));
  const { groups, per, by } = o.x, most = Math.max(...by?.rows.map(y => Math.abs(y.p ?? 0)) ?? [], 0), name = (g: Group) => per === 'day' ? `${DAY[new Date(`${g.from}T00:00:00Z`).getUTCDay()]} ${spanT(g.from, g.from, false, p.now)}` : per === 'week' ? spanT(g.from, g.to, false, p.now) : `${MON[+g.from.slice(5, 7) - 1]} ${g.from.slice(0, 4)}`;
  const parts = groups.map(g => { const c = m.inner!.cell(g); return line(esc(name(g)), { [at]: `<td${tone(c)}>${esc(c.t)}</td>` }) }), more = by?.more ? ` and ${by.more} more` : '', only = by?.regular ? ' (regular market)' : '', over = by && d[0] < d[1] && by.from < d[0] ? `, over ${esc(spanT(by.from, by.to, false, p.now))}` /* a figure of 20 days on each day of a week is of days before it too */ : '';
  // of a percent each broker has its share, on a line of its own with a bar where there is a column to spare; else they are told in one line
  const who = !by ? [] : by.rows.every(y => y.p !== null) && d[0] === d[1] ? [...by.rows.map(y => line(`<b>${esc(y.c)}</b> ${rp(y.v)}`, { [at]: `<td>${cellT(y.p, '%')}</td>`, ...(at > 1 ? { [at - 1]: `<td><u class="sb"><i class="${y.v < 0 ? 'dn' : 'up'}" style="width:${Math.max(6, Math.round(100 * Math.abs(y.p!) / (most || 1)))}%"></i></u></td>` } : {}) })), ...(more || only ? [wide(`${esc(more.trim())}${only}`)] : [])] : [wide(`Through ${by.rows.map(y => `<b>${esc(y.c)}</b> ${rp(y.v)}`).join(', ')}${more}${over}${only}`)];
  return [...parts, ...who].join('') || wide('No more is kept of it.');
}
