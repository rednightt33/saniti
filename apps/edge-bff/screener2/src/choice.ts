/* A setting of a condition as it is read, also where it is none of the indicator's choices: a figure of what brokers paid that the AI Screener made may be of the top 6, of two days, of brokers by name or of several types of them
   (apps/screener-table/src/payers.ts). This page offers the choices alone, and keeps and tells what stands there until another one is chosen (EXEC UD1175). */
import { DAY } from './keys.ts';
import type { Cond, Ind, Param } from './api.ts';
import { optT } from './tf.ts';

/** whether an indicator is of what brokers paid: its settings take a number of their own */
export const pays = (i: Ind): boolean => i.p.some(p => p.any);
/** the setting that says over how long it is counted */
export const spans = (p: Param): boolean => p.any ? p.any[0] !== 'top' : p.k === 'window' || p.k === 'since' || p.k === 'period';
/** a list of brokers as it is read: "AK foreign + BK"; a type of them by the word of its choice */
export const brokersT = (i: Ind, br: string): string => br.split('+').map(x => { const [n, side] = x.split(':'), type = n[0] === '@' && i.p.flatMap(p => p.o).find(o => o.s?.of?.length === 1 && o.s.of[0] === n)?.t; return (type || n) + (side === 'F' ? ' foreign' : side === 'D' ? ' domestic' : '') }).join(' + ');
const on = (d: string, year: boolean) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
/** two days: "2–27 Nov", "3 Nov – 15 Dec", with the years where they are two */
export const datesT = ({ from, to }: { from: string; to: string }, join = ' – '): string => { const two = from.slice(0, 4) !== to.slice(0, 4); return from.slice(0, 7) === to.slice(0, 7) && join === ' – ' ? from === to ? on(to, false) : `${Number(from.slice(8))}–${on(to, false)}` : on(from, two) + join + on(to, two) };
/** the value of what stands there where it is none of its choices, in a list of them */
export const OWN1 = 'own';
/** whether what stands there is none of its choices */
export const isOwn = (c: Cond, p: Param): boolean => c.x?.[p.k] !== undefined || spans(p) && !!c.dates;
export const choiceT = (c: Cond, i: Ind, p: Param): string => {
  const o = p.o[c.p[p.k]], n = c.x?.[p.k]; if (spans(p) && c.dates) return datesT(c.dates); if (n !== undefined) return o.t.replace(/\d+( days?)?/, (_, d) => n + (d ? n === 1 ? ' day' : ' days' : '')); return o.b ? pays(i) ? brokersT(i, c.br) : c.br : optT(o, c.tf ?? DAY);
};
/** its choices as they are offered: one that is only read is left out, and the largest ones stand by their number, buyers and sellers apart */
export function offered(p: Param): number[] {
  const side = (t: string) => t.replace(/\d+|s$/g, ''), num = (t: string) => Number(/\d+/.exec(t)?.[0] ?? Infinity), xs = p.o.map((_, n) => n).filter(n => !p.o[n].old), sides = [...new Set(xs.map(n => side(p.o[n].t)))];
  return p.any ? xs.sort((a, b) => sides.indexOf(side(p.o[a].t)) - sides.indexOf(side(p.o[b].t)) || num(p.o[a].t) - num(p.o[b].t)) : xs;
}
/** another choice of a setting: what stood there of its own goes */
export function choose(c: Cond, p: Param, n: number): void { c.p[p.k] = n; if (c.x) { const { [p.k]: _, ...x } = c.x; if (Object.keys(x).length) c.x = x; else delete c.x } if (spans(p)) delete c.dates }
/** a screen saved before brokers had a setting of their own had "One broker" among the largest ones: the same figure as its card says it now */
export function asNow(c: Cond, i: Ind): Cond { const top = i.p.find(p => p.o[c.p[p.k]]?.old && p.o[c.p[p.k]].b), of = top && i.p.find(p => p !== top && p.o.some(o => o.b)), all = top?.o.findIndex(o => !/\d/.test(o.t) && !o.b) ?? -1; return !of || all < 0 || !c.br ? c : { ...c, p: { ...c.p, [top.k]: all, [of.k]: of.o.findIndex(o => o.b) } } }
