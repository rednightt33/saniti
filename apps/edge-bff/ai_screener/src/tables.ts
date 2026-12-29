/* An answer that is a table, not a list of stocks (UD989 phase 2, UD1001; the user 2026-12-28: "Ya, desain wise sudah oke"): figures by sector, some stocks through time as a plain sheet in blue and red ("Dibuat kayak versi Excel", "Kita pakai biru dan merah"),
   the months of the year, and what is unusual. The figures are the service's (apps/screener-table src/tables.ts); the sentence above them is worked out of them by table-words.ts, no word of it is the model's. No DOM (tests/tables.test.ts). */
import { cls, int, num, pct, price } from '../../shared/fmt.ts';
import { BULAN, MON, MONTH, NAMES, NONE, best, flow, money, moves, share, sides } from './table-words.ts';
import { companyName } from '../../shared/company-name.ts';
import type { SortKey } from '../../shared/table-sort.ts';
import type { Figure, Season, Tabled } from './api.ts';
import { chips, col, esc, face, figure, grid, lay, leftAside, sorted, tone, type Col, type Lay, type Logo, type Rows } from './view.ts';

interface O { wide: boolean; logo: Logo; sort?: SortKey[]; /** in the window: every column */ whole?: boolean }
type Of<S> = Extract<Tabled['data'], { shape: S }>;
const L = 'class="l"', FG = 'class="fg"', B = (t: string) => `<b>${t}</b>`, two = (a: string, b: string) => `<span class="fg1">${esc(a)}</span>${b ? `<small>${esc(b)}</small>` : ''}`, dash = '<span class="mut0">—</span>', shade = (v: number | null, d = 1) => v === null ? '' : cls(Number(v.toFixed(d)));
const HOW: Record<string, string> = { average: 'average', median: 'median', weighted: 'by market cap', share: '% of buying' }, WEEK = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ');
/** a figure in its cell, as a screen's column has it */
const cell = (v: number | null, f: { text: string; unit: string }): string => { const w = { id: '', head: '', kind: 'number' as const, tf: 'daily', ...f }, c = { ok: true, v, ago: null }; return `<span class="${tone(w, c)}">${esc(figure(w, c))}</span>` };
const stock = <T extends { t: string; name: string }>(o: O, k = 't', /** beside many columns the code alone: a name cut to three letters says nothing */ bare = false): Col<T> => col(k, 'Stock', L, r => `<span class="rs1">${face(r.t, o.logo(r.t))}<span><b>${esc(r.t)}</b>${o.wide && !bare ? `<small>${esc(companyName(r.name ?? null))}</small>` : ''}</span></span>`, r => r.t);
const open = (t: string) => `data-t="${esc(t)}" tabindex="0" title="Open ${esc(t)} in the Terminal"`, STILL = 'class="np"';
/** a cell of the sheet: `x` how strong its colour is, 0 to 1, on the side of its sign */
const heat = (v: number, x: number, html: string, c = '') => `<span class="ht ${v < 0 ? 'n' : 'p'}${c}" style="--x:${Math.max(0, Math.min(1, x)).toFixed(2)}">${html}</span>`;

/* ---- the days, weeks and months of a table ---- */
const parts = (d: string): [number, number, number, Date] => { const [y, m, day] = d.split('-').map(Number); return [y, m, day, new Date(Date.UTC(y, m - 1, day))] };
/** two days in short, as the service writes them: "1–23 Dec" */
export function span(from: string, to: string, now = to): string { const [y, m, d] = parts(from), [Y, M, D] = parts(to), year = Y === parts(now)[0] ? '' : ` ${Y}`; return from === to ? `${D} ${MON[M - 1]}${year}` : `${d}${y === Y && m === M ? '' : ` ${MON[m - 1]}${y === Y ? '' : ` ${y}`}`}–${D} ${MON[M - 1]}${year}` }
const headOf = (s: { from: string; to: string }, every: string): [string, string] => { const [, m, d] = parts(s.from), [Y, M, D, at] = parts(s.to); return every === 'day' ? [String(D), WEEK[at.getUTCDay()]] : every === 'month' ? [MON[M - 1], String(Y)] : [d === D && m === M ? String(D) : `${d}–${D}`, m === M ? MON[M - 1] : `${MON[m - 1]}–${MON[M - 1]}`] };
/** whether the last week or month still runs on the newest day */
const runs = (x: { every: string; spans: { to: string }[] }, now: string) => { const to = x.spans.at(-1)?.to; if (!to || x.every === 'day' || to < now) return false; const [Y, M, D, at] = parts(to); return x.every === 'week' ? at.getUTCDay() < 5 : D < new Date(Date.UTC(Y, M, 0)).getUTCDate() - 2 };

/* ---- one table each ---- */
interface Sheet { over?: number; every: 'day' | 'week' | 'month'; spans: { from: string; to: string }[]; rows: any[]; end: 'count' | 'total' | null }
const UNITS = { day: 'Days', week: 'Weeks', month: 'Months' };
/** counted past nothing: net buying is then bought or sold, a price up or down */
const past0 = (c: { op: string; v: number } | undefined, f?: Figure) => !!c && c.v === 0 && !!f && (flow(f) || moves(f));
/** what is counted, in its own unit: "Weeks bought", "Days" */
const counted = (every: keyof typeof UNITS, c: { op: string; v: number } | undefined, f?: Figure) => `${UNITS[every]}${past0(c, f) ? flow(f) ? c!.op === 'above' ? ' bought' : ' sold' : c!.op === 'above' ? ' up' : ' down' : ''}`;
/** a row a stock (or a sector), a column a day, week or month; `end`: how many days are past a number, or the whole stretch */
function sheet(x: Sheet, f: Figure, a: Tabled, o: O, first: Col<any>, row: (r: any) => string, most: number): Rows<any> & { most: number } {
  const n = x.spans.length, vs = x.rows.flatMap(r => r.v).filter((v): v is number => v !== null), below = vs.some(v => v < 0), sizes = vs.map(Math.abs).sort((p, q) => p - q), top = sizes[Math.floor(sizes.length * .95)] || 1 /* a single day far above the rest does not leave all others white */, from = o.wide || o.whole ? 0 : Math.max(0, n - (x.rows.some(r => r.v.slice(-3).some(v => Math.abs(v ?? 0) >= 1000)) ? 2 : 3)) /* the last ones, as many as stand whole on a phone */, low = below ? 0 : sizes[0] ?? 0;
  const d = f.unit === '%' ? 1 : top >= 100 ? 0 : top >= 10 ? 1 : 2, text = (v: number) => { const y = Number(v.toFixed(d)); return `${below && y > 0 ? '+' : ''}${num(y, d)}` }, c = a.table.count, mark = `${c?.op === 'below' ? 'below' : 'above'} ${num(c?.v ?? 0, Number.isInteger(c?.v) ? 0 : 1)}${f.unit === '%' ? '%' : ''}`;
  return { all: x.rows, most, row, cols: [first, ...x.spans.slice(from).map((s, j) => { const k = from + j, [h, g] = headOf(s, x.every); return col<any>(`w${k}`, two(h, g), FG, r => r.v[k] === null || r.v[k] === undefined ? dash : heat(r.v[k], (Math.abs(r.v[k]) - low) / (top - low || 1), text(r.v[k])), r => r.v[k] ?? null) }),
    ...(x.end ? [col<any>('end', two(x.end === 'count' ? counted(x.every, a.table.count, f) : f.unit === '%' ? 'Whole' : 'Total', x.end === 'count' ? past0(a.table.count, f) ? `of ${x.over ?? n} ${x.every}s` : o.wide ? mark : mark.replace('above', '>').replace('below', '<') : `${x.over ?? n} ${x.every}s`), 'class="fg tot"', r => r.end === null ? dash : `<b${x.end === 'total' && below && Number(r.end.toFixed(d)) ? ` class="${r.end > 0 ? 'up' : 'down'}"` : ''}>${x.end === 'count' ? `${r.end} of ${x.over ?? n}` : text(r.end)}</b>`, r => r.end)] : [])] };
}
const bigger = (x: { cols: unknown[] }, c: { text: string; unit: string }[], figures: Figure[], hows: (string | undefined)[], wide: boolean) => c.map((y, k) => { const f = c.length === figures.length ? figures[k] : null, how = f && (hows[k] ?? (money(f.unit) ? '' : 'average')); return f ? { h: two(f.head, [f.sub, how && (wide || !f.sub) ? HOW[how] ?? how : ''].filter(Boolean).join(', ')), f: how === 'share' ? { ...f, unit: '%', text: '' } : f } : { h: esc(y.text), f: { ...y, text: figures[0]?.text ?? y.text } } });
function groups(m: Tabled, x: Of<'groups'>, o: O): Rows<any> & { most: number } {
  const by = NAMES[x.by[0]] ?? NAMES.sector, conds = m.words.conds.length > 0, rows = [...x.rows.filter(r => r.name !== NONE), ...x.rows.filter(r => r.name === NONE)], hows = m.table.figures.map(f => f.how), cs = bigger(x, x.cols, x.figures, hows, o.wide), f0 = x.figures[0], can = x.by[0] !== 'investor' && x.by[0] !== 'size', high = m.table.order !== 'lowest';
  const name = col<any>('g', by[0], L, r => `<span class="gn0"><b>${esc(r.name)}</b>${x.by[0] === 'investor' ? '' : `<small>${!o.wide && r.first?.length ? r.first.slice(0, 2).map((y: any) => esc(y[0])).join(', ') : `${int(r.of)} ${r.of === 1 ? 'stock' : 'stocks'}`}</small>`}</span>`, r => r.name), all = x.all ? { ...x.all, name: x.many ? 'All stocks' /* those of no such list too */ : `All ${by[1]}`, whole: 1 } : undefined;
  const row = (r: any) => r.whole ? 'data-w="1" class="rf np"' : can && r.name !== NONE ? `data-t="${esc(r.name)}" tabindex="0" title="Show the stocks of ${esc(r.name)}${f0 ? `, the ${high ? 'highest' : 'lowest'} ${esc(f0.head)} first` : ''}"` : STILL;
  if (x.sheet) return sheet({ ...x.sheet, rows: [...x.sheet.rows.filter(r => r.name !== NONE), ...x.sheet.rows.filter(r => r.name === NONE)].map(r => ({ ...r, ...x.rows.find(y => y.name === r.name), v: r.v })) }, f0, m, o, name, row, 12);
  const told = f0 && m.table.first ? col<any>('b', x.pull ? 'Moved it most' : flow(f0) ? high ? 'Bought most' : 'Sold most' : high ? 'Highest' : 'Lowest', L, r => r.whole ? '' : `<span class="tops">${(r.first ?? []).slice(0, 3).map((y: [string, number]) => `<span>${face(y[0], o.logo(y[0]))}<b>${esc(y[0])}</b><small>${x.pull ? `${y[1] > 0 ? '+' : ''}${num(y[1], 2)} pts` : cell(y[1], f0).replace(/<[^>]+>/g, '')}</small></span>`).join('')}</span>`, r => r.first?.[0]?.[1] ?? null) : null;
  return { all: rows, first: all, most: 12, row, cols: [name, ...(conds ? [col<any>('m', two('Match', 'of its stocks'), FG, r => `${int(r.stocks)} of ${int(r.of)}`, r => r.stocks), col<any>('s', 'Share', '', r => r.of ? `<b>${num(100 * r.stocks / r.of, 0)}%</b>` : dash, r => r.of ? r.stocks / r.of : null)] : []), ...cs.slice(0, o.wide ? 8 : 2).map((c, k) => col<any>(`v${k}`, c.h, `${FG}${k ? ` data-o="${Math.min(3, cs.length - k)}"` : ''}`, r => cell(r.v[k], c.f), r => r.v[k])), ...(told && o.wide ? [told] : [])] };
}
const usual = (r: any) => r.marks[0], sd = (x: { sd: number }) => `${num(Math.abs(x.sd), 0)} std dev`;
function odd(x: Of<'unusual'>, o: O): Rows<any> & { most: number } {
  return { all: x.stocks, most: o.wide ? 6 : 5, row: r => open(r.t), cols: [stock<any>(o), col('last', 'Last', 'data-o="1"', r => price(r.last), r => r.last), col('d1', '1 day', 'data-o="2"', r => `<span class="${cls(r.chg)}">${pct(r.chg)}</span>`, r => r.chg),
    col('u', 'Furthest from its usual', L, r => { const y = usual(r), more = r.marks.slice(1); return `<span class="mk"><span><span class="mk1">${esc(o.wide ? y.text : y.text.replace(/ \(.*/, ''))}</span>${more.length ? `<span class="mre" title="${esc(more.map((z: any) => `${z.text}: ${cell(z.v, z).replace(/<[^>]+>/g, '')}, ${sd(z)} ${z.sd > 0 ? 'above' : 'below'} its average`).join('\n'))}">+${more.length}</span>` : ''}</span><small>Far ${y.sd > 0 ? 'above' : 'below'}${o.wide ? ' its average' : ''} · ${sd(y)}</small></span>` }, r => Math.abs(usual(r).sd)), ...(o.wide ? [col<any>('n', 'Now', '', r => cell(usual(r).v, { ...usual(r), text: '' }), r => usual(r).v)] : [])] };
}
function rare(x: Of<'unusual'>, o: O): Rows<any> & { most: number } {
  return { all: x.rare, most: o.wide ? 6 : 5, row: r => open(r.t), cols: [stock<any>(o, 'r.t'), col('r.last', 'Last', 'data-o="1"', r => price(r.last), r => r.last), col('r.d1', '1 day', 'data-o="2"', r => `<span class="${cls(r.chg)}">${pct(r.chg)}</span>`, r => r.chg),
    col('r.u', 'Signal on this day', L, r => { const y = r.signals[0], more = r.signals.slice(1); return `<span class="mk"><span><span class="mk1">${esc(y.n)}</span>${more.length ? `<span class="mre" title="${esc(more.map((z: any) => `${z.n}${z.what ? `: ${z.what}` : ''}`).join('\n'))}">+${more.length}</span>` : ''}</span><small>${esc(y.what || 'Candle pattern')}</small></span>` }, r => r.signals[0].n), ...(o.wide ? [col<any>('r.n', 'Stocks', '', r => `${r.signals[0].count} of ${int(x.of)}`, r => r.signals[0].count)] : [])] };
}
function year(x: Of<'months'>, o: O, low: boolean): Rows<any> & { most: number } {
  const xs = sides(x), most = Math.max(.5, ...xs.flatMap(s => s.c.map(y => Math.abs(y?.avg ?? 0)).sort((p, q) => q - p).slice(1, 2))), tile = (s: any, on: boolean) => !s || !s.n ? dash : heat(s.avg, Math.abs(s.avg) / most, `<b>${s.n > 30 /* many stocks together: hundreds of months */ ? `${num(100 * s.up / s.n, 0)}%` : `${int(s.up)} of ${int(s.n)}`}</b><small>${pct(s.avg, 1)}</small>`, `${on ? ' bst' : ''}`), who = (s: { t: string }) => x.names || s.t === 'IHSG' ? `<span class="rs1">${face(s.t, o.logo(s.t))}<span><b>${esc(s.t)}</b></span></span>` : `<b>${esc(s.t)}</b>`;
  // a phone has no room for twelve columns: the months go down, the stocks across
  if (!o.wide) return { all: MON.map((m, k) => ({ m, k })), most: 12, row: () => STILL, cols: [col('m', 'Month', L, r => r.m, r => r.k), ...xs.map((s, j) => { const b = best(s.c, low); return col<any>(`c${j}`, who(s), '', r => tile(s.c[r.k], b === r.k), r => share(s.c[r.k])) })] };
  return { all: xs.map((s, j) => ({ ...s, j, b: best(s.c, low) })), most: 12, row: r => x.names && r.t !== 'IHSG' ? open(r.t) : STILL, cols: [col('t', 'Stock', L, r => who(r), r => r.j), ...MON.map((m, k) => col<any>(`m${k}`, m, '', r => tile(r.c[k], r.b === k), r => share(r.c[k])))] };
}
function month(x: Of<'months'>, o: O, low: boolean): Rows<any> & { most: number } {
  const ch = (k: string, h: string, a: string, v: (r: any) => [number, string?]) => col<any>(k, h, a, r => { const [n, y] = v(r); return `<span class="${shade(n)}">${pct(n, 1)}</span>${y ? ` <span class="mut0">${y}</span>` : ''}` }, r => v(r)[0]);
  return { all: x.stocks!, first: x.ihsg ? { t: 'IHSG', name: 'The index', ...x.ihsg } : undefined, most: o.wide ? 8 : 6, row: r => r.t === 'IHSG' ? 'data-w="1" class="rf np"' : open(r.t), cols: [stock<any>(o), col('up', two(low ? 'Fell' : 'Rose', 'years'), FG, r => { const k0 = low ? r.down : r.up; return `<span class="yr" aria-hidden="true">${Array.from({ length: r.n }, (_, k) => `<i${k < k0 ? ' class="on"' : ''}></i>`).join('')}</span><span class="fx2">${k0} of ${r.n}</span>` }, r => (low ? r.down : r.up) / r.n * 1000 + r.n),
    ch('avg', 'Average', '', r => [r.avg]), ...(o.wide ? [ch('med', 'Median', 'data-o="1"', r => [r.median]), ch('best', two('Best', 'year'), `${FG} data-o="3"`, r => r.best)] : []), ch('worst', two('Worst', 'year'), `${FG} data-o="2"`, r => r.worst)] };
}
/** the rows of an answer; `second`: of the rare signals under what is unusual */
function rowsOf(m: Tabled, o: O, second = false): Rows<any> & { most: number } {
  const x = m.data; if (x.shape === 'groups') return groups(m, x, o); if (x.shape === 'time') return sheet(x, x.figures[0], m, o, stock<any>(o, 't', !o.wide || x.spans.length > 8), r => open(r.t), 8); if (x.shape === 'months') return x.month ? month(x, o, m.table.order === 'lowest') : year(x, o, m.table.order === 'lowest'); return second ? rare(x, o) : odd(x, o);
}

/* ---- the answer ---- */
const head = (t: string) => `<h3 class="th0">${t}</h3>`, none = (id: boolean) => `<div class="no0">${id ? 'Tidak ada yang bisa ditampilkan untuk ini.' : 'There is nothing to show for this.'}</div>`;
export function table(m: Tabled, o: O): string {
  const x = m.data, r = rowsOf(m, o), g = r.all.length ? grid(r, r.most, o.sort) : none(m.language === 'id'); if (x.shape === 'unusual') return head('Figures far from their usual') + g + (x.rare.length ? head('Rare signals') + (() => { const y = rowsOf(m, o, true); return grid(y, y.most, o.sort, '1') })() : '');
  // on a phone the last three columns: the others, and the other rows, are a press away
  const s = x.shape === 'time' ? x : x.shape === 'groups' ? x.sheet : undefined; if (!s || o.wide || s.spans.length < 4 || !r.all.length) return g; const all = `<div class="rt-f"><button type="button" class="btn sm" data-a="all" aria-haspopup="dialog">Show all ${int(r.all.length)} ${of(m)[r.all.length === 1 ? 0 : 1]}, ${s.spans.length} ${s.every}s</button></div></div>`; return g.replace(/<div class="rt-f">[\s\S]*$|<\/div>$/, all);
}
/** all of it, in the window */
export const all = (m: Tabled, q: string, o: O, second = false): Lay => lay({ ...rowsOf(m, { ...o, whole: true }, second), ...(q ? { keep: (r: any) => `${r.t ?? ''} ${r.name}`.toLowerCase().includes(q) } : {}) }, o.sort);
/** the first five rows by name, as they stand: what "the top one" of the next question is */
export const top = (m: Tabled, o: O): string[] => { const r = rowsOf(m, o); return sorted(r.all, r.cols, o.sort ?? []).slice(0, 5).map(x => x.t ?? x.name).filter(Boolean) };
/** what a row is, one and more */
export const of = (m: Tabled): [string, string] => { const x = m.data; return x.shape !== 'groups' ? ['stock', 'stocks'] : x.by[0] === 'investor' ? ['kind of investor', 'kinds of investors'] : [NAMES[x.by[0]][0].toLowerCase(), NAMES[x.by[0]][1]] };
export const count = (m: Tabled, second = false): number => rowsOf(m, { wide: true, logo: () => null }, second).all.length, finds = (m: Tabled) => m.data.shape !== 'groups';
/** what it was read as: how it is laid out beside the conditions and the stocks */
export function understood(m: Tabled, small: boolean): string {
  const x = m.data, t = m.table, own: [string, 1?][] = [], first: string[] = [], bare = (s: string) => s.replace(/, based on current broker type/, '') /* said under the table */, each = (f: Figure, k: number) => { const z = t.figures[k]; return z.last ? `, each of the last ${z.last} days` : z.every ? `, each ${z.every}` : '' };
  if (x.shape === 'groups') first.push(`Table by ${NAMES[x.by[0]][0].toLowerCase()}`); if (x.shape === 'unusual') first.push(m.words.stocks.some(p => p.k !== 'adv' && p.k !== 'price') ? 'Newest day' : 'Whole market, newest day'); x.figures.forEach((f, k) => { const h = t.figures[k].how; own.push([`${bare(f.text)}${each(f, k)}${h && h !== 'sum' ? `, ${HOW[h] ?? h}` : ''}`, 1]) }); if (t.count) own.push([past0(t.count, x.figures[0]) ? counted(x.shape === 'time' ? x.every : 'day', t.count, x.figures[0]) : `${UNITS[x.shape === 'time' ? x.every : 'day']} ${t.count.op} ${num(t.count.v, Number.isInteger(t.count.v) ? 0 : 1)}${x.figures[0]?.unit === '%' ? '%' : ''}`]);
  if (x.shape === 'groups' && t.first) { const w = t.order === 'lowest' ? ['sold', 'lowest'] : ['bought', 'highest'], s = `${t.first} ${t.first === 1 ? 'stock' : 'stocks'}`; own.push([flow(x.figures[0]) ? `${s} ${w[0]} most in each` : `${s} ${w[1]} in each`]) } if (x.shape === 'months') { const y = (z: string) => `${MON[Number(z.slice(5)) - 1]} ${z.slice(0, 4)}`; own.push([x.month ? `${MONTH[x.month - 1]}, ${firstYear(x)}–${lastYear(x)}` : `Each month of the year, ${y(x.from)}–${y(x.to)}`, 1]) }
  let sq = m.words.conds.length; return chips({ ask: m.ask, words: m.words }, true, undefined, small).replace('<span>Understood as</span>', y => y + first.map(z => `<span class="uc">${z}</span>`).join('')).replace(/<\/div>$/, own.map(([z, c]) => `<span class="uc">${c ? `<i class="sq" style="background:var(--c${sq++ % 6 + 1})"></i>` : ''}${esc(z)}</span>`).join('') + '</div>');
}
const firstYear = (x: Of<'months'>) => { const [y, m] = x.from.split('-').map(Number); return x.month! >= m ? y : y + 1 }, lastYear = (x: Of<'months'>) => { const [y, m] = x.to.split('-').map(Number); return x.month! <= m ? y : y - 1 };
/** what a reader has to know of the figures, under them */
export function under(m: Tabled): string {
  const x = m.data, out: string[] = [], s = x.shape === 'time' ? x : x.shape === 'groups' ? x.sheet : undefined, f = x.figures[0], now = (/net (buying|by)|broker/i.test(f?.text ?? '') ? m.dates.broker : null) ?? m.dates.price;
  if (x.shape === 'time' && x.over) out.push(`${x.end === 'count' ? 'Counted' : 'Added up'} over ${int(x.over)} trading days since ${span(x.since!, x.since!, m.dates.price)}; the newest ${x.spans.length} are shown.`); if (x.shape === 'time' && x.rows.length < x.of) out.push(`The ${int(x.rows.length)} most traded of ${int(x.of)} stocks.`); if (s) { out.push(`${span(s.spans[0].from, s.spans.at(-1)!.to, m.dates.price)}${f.unit === '%' ? /% of value/.test(f.text) ? ', in % of the value traded' : ', in %' : f.unit === 'Rp B' ? ', in billions of rupiah' : f.unit === 'Rp M' ? ', in millions of rupiah' : f.unit === 'Rp T' ? ', in trillions of rupiah' : ''}.`); if (runs(s, now)) out.push(`The last ${s.every} is not over yet.`) }
  if (f && (/based on current broker type/.test(f.text) || x.shape === 'groups' && x.by[0] === 'investor')) out.push('Based on current broker type.'); if (('few' in x) && x.few) out.push('One broker is told of 5 trading days or more: shorter stretches are left out.'); if (x.shape === 'groups' && x.many) out.push('A stock can be in more than one.'); if (x.shape === 'groups' && x.by[0] !== 'investor' && x.by[0] !== 'size') out.push(`Press ${/^[aeiou]/i.test(NAMES[x.by[0]][0]) ? 'an' : 'a'} ${NAMES[x.by[0]][0].toLowerCase()} to see its stocks.`);
  if (x.shape === 'months') out.push(x.month ? `${m.ask.uni.only?.length || x.index ? '' : 'Only stocks with 5 years or more. '}So few years are a habit, not a forecast.` : `${x.names || x.index ? 'In how many years it rose' : 'How often they rose, all their years together'}, and the average change. Bold: the month ${m.table.order === 'lowest' ? 'it fell' : 'it rose'} most often. So few years are a habit, not a forecast.`);
  if (x.shape !== 'months') { const y = leftAside(x.aside, m.dates.price); if (y) out.push(y) }
  return out.length ? `<div class="dt0">${esc(out.join(' '))}</div>` : '';
}
/** up to three stocks a line of the history shows, as the server writes them down (app/ai_screener_history.py) */
export const named = (m: Pick<Tabled, 'data'>): string[] => { const x = m.data; return (x.shape === 'groups' ? (x.rows[0]?.first ?? []).map(y => y[0]) : x.shape === 'months' ? x.names ?? (x.stocks ?? []).map(r => r.t) : x.shape === 'time' ? x.rows.map(r => r.t) : x.stocks.map(r => r.t)).slice(0, 3) };
/** what a person is likely to ask next of it */
export function follow(m: Tabled): string[] {
  const bank = m.ask.uni.ind?.includes('Banks') ? [] : ['Yang bank saja'], x = m.data, low = m.table.order === 'lowest'; if (x.shape === 'groups') return [...(x.by[0] === 'sector' ? ['Kalau per industri?'] : x.by[0] === 'investor' ? [] : ['Kalau per sektor?']), low ? 'Yang paling tinggi' : 'Yang paling rendah', ...(x.by[0] !== 'investor' && x.figures.length && !m.table.first ? ['Saham apa penyebabnya?'] : [])]; if (x.shape === 'time') return [...(/^(fnet|FL11|FL23|FL56|I17)$/.test(x.figures[0].i) ? [x.every === 'month' ? 'Kalau per minggu?' : 'Kalau per bulan?'] : []), ...(m.ask.uni.only?.length ? [] : bank)]; if (x.shape === 'unusual') return [...bank, 'Yang likuid saja'];
  return x.month ? [low ? `Yang biasanya naik di bulan ${BULAN[x.month - 1]}` : `Yang biasanya turun di bulan ${BULAN[x.month - 1]}`, ...bank] : ['Saham yang biasanya naik di Januari', 'Kalau IHSG saja?'];
}
/** the stocks of a row that was pressed, as a screen: those of the sector, the highest of its figure first */
export function screenOf(m: Tabled, name: string): { q: string; ask: any } | null {
  const x = m.data; if (x.shape !== 'groups') return null; const r = x.rows.find(y => y.name === name), k = ({ sector: 'sec', industry: 'ind', index: 'idx', group: 'grp' } as Record<string, string>)[x.by[0]]; if (!r || !k) return null; const f = m.table.figures[0], id = m.language === 'id', low = m.table.order === 'lowest'; const c = f && (({ last: _, every: _1, how: _2, ...y }) => y)(f as any);
  return { q: `${name}: ${f ? id ? `saham dengan ${x.figures[0].head} ${low ? 'terendah' : 'tertinggi'}` : `the stocks with the ${low ? 'lowest' : 'highest'} ${x.figures[0].head}` : id ? 'saham yang cocok' : 'the stocks that match'}`, ask: { ...m.ask, uni: { ...m.ask.uni, [k]: [r.key ?? name] }, ...(c ? { rank: { c: { ...c, id: 'rank' }, dir: low ? 'low' : 'high', n: 10 } } : {}) } };
}
