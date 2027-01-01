/* A question about the days marked on the chart with Alt+S and the period picked with Alt+B (EXEC UD1164; names and days: apps/edge-bff/shared/day-marks.ts). The model is told each name with its days and writes the name back ("S1", "S1,S2", "S1..S2"); the days are put there by the program, in every part of its form that takes any,
   so it copies no date. Which marks a question names is read by the program too, for the names are the chart's own. Of brokers several marks are told at once, in all and each by itself; whatever takes one stretch of days alone is of one mark, and its answer says which. */
import { inOrder, namedIn, type DayMark } from '../../edge-bff/shared/day-marks.ts';
import { dayT } from './idle.ts';

export type { DayMark };
const DAY = String.raw`\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d)?`, STRETCH = new RegExp(`^\\s*${DAY}\\s*\\.\\.\\s*${DAY}\\s*$`), NAME = /^\s*(S\d{1,2}|B)\s*$/i;
/** "S2=2026-12-11..2026-12-11": the days of a mark with the name it has, as a request keeps them: what is opened again has its names still */
export const overOf = (ms: readonly DayMark[]): string => inOrder(ms).map(m => `${m.n}=${m.from}..${m.to}`).join(',');
const KEPT = new RegExp(`^(S\\d{1,2}|B)=(${DAY})\\.\\.(${DAY})$`);
/** the marks of such a request, or null where it has none */
export function marksOf(over: unknown): DayMark[] | null { const xs = String(over ?? '').split(',').map(x => KEPT.exec(x.trim())); return xs.length && xs.every(x => x) ? xs.map(x => ({ n: x![1], from: x![2], to: x![3] })) : null }
/** as the model is told of an earlier answer: by their names where the chart has them still, else by their days */
export const sayOver = (over: string, ms: readonly DayMark[] = []): string => { const xs = marksOf(over); return !xs ? over : xs.every(x => ms.some(m => m.n === x.n && m.from === x.from && m.to === x.to)) ? xs.map(x => x.n).join(',') : xs.map(x => `${x.from}..${x.to}`).join(',') };
/** on.marks of a request, checked; the page sends them from the left */
export function marksSent(x: unknown, real: (d: unknown) => boolean, no: (f: string, m: string) => never): { marks: DayMark[] } | object {
  if (x == null) return {}; const SEND = 'marks is the days marked on the chart: [{"n":"S1","from":"2026-11-10","to":"2026-11-10"}], 11 at most, or leave it out.'; if (!Array.isArray(x) || x.length > 11 || !x.every((m: any) => m && typeof m === 'object' && NAME.test(String(m.n)) && m.n === String(m.n).trim().toUpperCase() && real(m.from) && real(m.to) && m.from <= m.to) || new Set(x.map((m: any) => m.n)).size < x.length) no('.marks', SEND);
  return (x as DayMark[]).length ? { marks: inOrder((x as DayMark[]).map(({ n, from, to }) => ({ n, from, to }))) } : {};
}
/** what the model is told of them, in the line before the question */
export const toldMarks = (ms: readonly DayMark[], last: string): string => ` The person marked on the chart: ${ms.map(m => `${m.n} ${m.from === m.to ? m.from : `${m.from}..${m.to}`}${m.n === 'B' ? ' (the period picked with Alt+B)' : ''}`).join(', ')}. "di sini", "here", "tanggal itu", and a question that names no time, are of all of them; "di ${ms.at(-1)!.n}" is of that one; a question with a time of its own ("5 hari terakhir") is of none. Where days are asked for write the names, not the dates: over "${ms.length > 1 ? ms.slice(0, 2).map(m => m.n).join(',') : ms[0].n}", dates or as_of "${ms[0].n}"; from one day to another "${ms[0].n}..${ms.length > 1 ? ms.at(-1)!.n : last}".`;

const FIELDS = new Set(['over', 'dates', 'as_of', 'from', 'to']);
/** The names in a form, wherever it takes days, with the days they stand for. Only brokers (`over`) are told over several: a figure that takes one stretch of days gets the newest of those named, and `one` is told which were left out */
export function datedForm(form: any, ms: readonly DayMark[], one: (x: { m: DayMark; others: DayMark[] }) => void = () => { /* nobody asks */ }, field = ''): any {
  if (Array.isArray(form)) return form.map((x: unknown) => datedForm(x, ms, one, field)); if (form && typeof form === 'object') return Object.fromEntries(Object.entries(form).map(([k, v]) => [k, datedForm(v, ms, one, k)])); if (typeof form !== 'string' || !FIELDS.has(field) || !/\bS\d|\bB\b/i.test(form)) return form;
  const of = (x: string) => { const n = NAME.exec(x)?.[1].toUpperCase().replace(/^S0+(?=\d)/, 'S'); return ms.find(m => m.n === n) }, part = (x: string): string => { const [a, b, ...more] = x.split('..'); if (more.length) return x; if (b === undefined) { const m = of(a); return !m ? x : field === 'over' ? overOf([m]) : field === 'to' ? m.to : field === 'dates' ? `${m.from}..${m.to}` : m.from } const p = of(a)?.from ?? a.trim(), q = of(b)?.to ?? b.trim(); return p <= q ? `${p}..${q}` : `${of(b)?.from ?? q}..${of(a)?.to ?? p}` };
  const names = form.split(',').map(of); if (field !== 'over' && names.length > 1 && names.every(m => m)) { const ns = inOrder(names as DayMark[]), m = ns.at(-1)!; one({ m, others: ns.slice(0, -1) }); return part(m.n) }
  const xs = form.split(',').map(part); return field === 'over' && xs.length > 1 && marksOf(xs.join(',')) ? overOf([...new Map(marksOf(xs.join(','))!.map(m => [m.n, m])).values()]) : xs.join(',');
}
/** a question that goes along from a mark, or to the days beside it: the stretch the model wrote is what it asks for */
const ALONG = /\b(?:sejak|dari|mulai|antara|sampai|hingga|s\/d|sesudah|setelah|sebelum|sekitar|since|from|between|until|through|after|before|around)\b/i, along = (q: string, over: string, timed: boolean): boolean => STRETCH.test(over) && (timed || ALONG.test(q));
/** Over which of them brokers are asked for. Those the question names; a stretch along them where it says so ("dari S1 sampai S2"), or days of its own; else what the model wrote, where that is a mark, or days an answer above has given ("yang nomor 3 itu"); and with no word of it at all, every one */
export function brokersOver(q: string, over: string, ms: readonly DayMark[], timed: boolean, given: string): string {
  const called = namedIn(q, ms), wrote = marksOf(over); if (called.length) return along(q, over, timed) ? over : overOf(called); if (wrote || timed) return over;
  return STRETCH.test(over) && (over.match(/\d{4}-\d\d-\d\d/g) ?? []).every(d => given.includes(d)) ? over : overOf(ms);
}
/** the one mark an answer is of that takes no more than one: the newest of those asked for; `others` are not told */
export function oneOfThem(q: string, over: string, ms: readonly DayMark[], timed: boolean): { m: DayMark; others: DayMark[] } | null { if (along(q, over, timed)) return null; const called = namedIn(q, ms), xs = inOrder(called.length ? called : marksOf(over) ?? (timed || STRETCH.test(over) ? [] : ms)); return xs.length ? { m: xs.at(-1)!, others: xs.slice(0, -1) } : null }
const spanT = (m: DayMark, id: boolean, last: string): string => m.from === m.to ? `${dayT(m.from, id, last)}${m.from.length > 10 ? ` ${m.from.slice(11, 16)}` : ''}` : `${dayT(m.from, id, last)} ${id ? 'sampai' : 'to'} ${dayT(m.to, id, last)}`;
export const ofOne = (x: { m: DayMark; others: DayMark[] }, id: boolean, last: string): string => !x.others.length ? '' : id ? `Ini untuk ${x.m.n} (${spanT(x.m, true, last)}) saja. Untuk ${run(x.others.map(m => m.n), true)}, tanyakan sendiri.` : `This is of ${x.m.n} (${spanT(x.m, false, last)}) alone. Ask of ${run(x.others.map(m => m.n), false)} by ${x.others.length > 1 ? 'themselves' : 'itself'}.`;
export const run = (xs: readonly string[], id: boolean): string => xs.length < 2 ? xs[0] ?? '' : `${xs.slice(0, -1).join(', ')} ${id ? 'dan' : 'and'} ${xs.at(-1)}`;
/** "Di S1, B dan S2", "Di S2 (11 Des)" */
export const atMarks = (ms: readonly DayMark[], n: number, id: boolean, last: string): string => ms.length > 1 ? id ? `Di ${run(ms.map(m => m.n), true)} (${n} hari bursa)` : `On ${run(ms.map(m => m.n), false)} (${n} trading day${n === 1 ? '' : 's'})` : `${id ? 'Di' : 'On'} ${ms[0].n} (${spanT(ms[0], id, last)})`;
