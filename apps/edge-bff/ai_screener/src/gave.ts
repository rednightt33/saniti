/* What an answer gave, for the next question (EXEC UD1163): the model sees what the earlier ones asked for, and had no word of what came of it, so "yang nomor 64 itu" or "dari yang 24 Nov" pointed at nothing. Told as the page shows it: how many, and the first rows by their number, name or day.
   Never a figure: those are the program's to tell, and a model that has read one may write it. */
/** so many rows of an answer are told */
export const ROWS = 10;
/** a row further down whose number the question says ("kenapa yang nomor 1 itu naik?", the oldest of 64) is told too, first */
const MORE = 3, asked = (xs: readonly string[], q: string): string[] => { const ns = new Set(q.match(/\d+/g) ?? []); return xs.slice(ROWS).filter(x => ns.has(/^#(\d+) /.exec(x)?.[1] ?? '')).slice(0, MORE) };
const list = (n: number, one: string, many: string, xs: readonly string[], q = ''): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}${(m => m.length ? `, ${m.join(', ')} of them` : '')(asked(xs, q))}${xs.length ? `, from the top: ${xs.slice(0, ROWS).join(', ')}${n > Math.min(ROWS, xs.length) ? ' ...' : ''}` : ''}`;
/** the stocks of a list, in the order they stand */
export const stocksGiven = (n: number, xs: readonly string[]): string => n ? list(n, 'stock', 'stocks', xs) : 'no stock';
/** periods marked on a chart, with the numbers they carry there */
export const periodsGiven = (xs: readonly { at: string; to?: string; n?: number }[], q = ''): string => { if (!xs.length) return 'no day'; const day = (t: string) => t.slice(0, 16).replace('T', ' '), one = (x: { at: string; to?: string; n?: number }) => `${x.n === undefined ? '' : `#${x.n} `}${day(x.at)}${x.to && x.to !== x.at ? ` to ${day(x.to)}` : ''}`; return list(xs.length, 'period', 'periods', [...xs].reverse().map(one), q) };
/** the rows of a table as they are drawn: the first cell of each, which is its name or its day */
export function rowsGiven(e: ParentNode, q = ''): string {
  const words = (x: Element): string[] => [...x.childNodes].flatMap(y => y.nodeType === 3 ? [(y.textContent ?? '').trim()] : y.nodeType !== 1 || (y as Element).matches('.fc, .no, svg') /* a logo's letters, a number that is not shown */ ? [] : (y as Element).matches('.kp, .dot') ? [`#${(y.textContent ?? '').trim()}`] : words(y as Element)), text = (x: Element): string => words(x).filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 40), rows = [...e.querySelectorAll('table tbody tr')].map(tr => tr.querySelector('td, th')).filter((x): x is Element => !!x && !(Number(x.getAttribute('colspan')) > 1) /* a heading over several columns is no row of the answer: "broker nomor 2" was the first one (ERRORS M2020) */).map(text).filter(Boolean); return rows.length ? list(rows.length, 'row', 'rows', rows, q) : '';
}
/** The other reading of a question that may go on from an answer above, beside its chips: taken along or left out, with no model asked (apps/screener-table/src/other-reading.ts). Of the newest answer alone: the style hides it where another one follows */
export interface Other { t: string; id: string; en: string }
export const otherLink = (r: { other?: Other; language?: string }, esc: (t: string) => string): string => r.other ? `<button type="button" class="lk ow" data-q="${esc(r.language === 'id' ? r.other.id : r.other.en)}">${esc(r.other.t)}</button>` : '';
