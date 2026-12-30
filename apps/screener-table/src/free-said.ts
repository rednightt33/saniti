/* How a question comes to the one table (free.ts, EXEC UD1092): a new one that no display there is holds, and one that goes on from any answer above and changes it ("tambah kolom RSI", "kelompokkan per sektor", "pakai median", "urutkan dari yang terendah",
   "10 teratas saja"). What goes on names only what changes, with "same" true; the program has the rest of the answer above and leaves it as it was, so the model never writes a table again from memory.

   The displays there were before keep their questions: a changed table that one of them can hold is handed back to it (`asBefore`), and only what none can hold becomes the one table. */
import { AVERAGE, averageOf } from './average.ts';
import { asksMany } from './on-chart.ts';
import { asNumber, bySize, clientsIn, read, same, saidAverage, withColumns, type Cat, type Said, type SaidFigure, type SaidStocks, type TableAsk, type Turn } from './chat.ts';
import { MOST_COLS, colNames, freeOf } from './free.ts';
import { FREE_ROWS, GROUP_ROWS, WAYS, isTimeRow, TYPES, type FreeAsk, type FreeBy, type FreeCol, type Over, type Way } from './free-parts.ts';
import { readMeasure } from './measure-said.ts';
import { isOwnFig, MOST_OF, type MeasureAsk } from './measure.ts';
import { INDEX } from './prices.ts';
import { manyIn } from './said-in.ts';
import { Refused, type Ask, type Cond, type Screener } from './screen.ts';
import { CLIENTS } from './sums.ts';
import { TOPS } from './top-brokers.ts';
import { OWN_FIGS, type OwnFig } from '../../edge-bff/shared/measure.ts';

export interface Base { ask: Ask; free: FreeAsk }
export interface Freed { ask: Ask; /** none: the answer above was a list and stays one */ table: TableAsk | null; note: string }
const blank = (x: unknown) => x === null || x === undefined || x === '', given = (st: SaidStocks | undefined): [string, unknown][] => Object.entries(st ?? {}).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length)), all = (S: Screener, only: string[] = []): Ask => S.ask({ conds: [], uni: { only }, ...(only.length ? { aside: 1 } : {}) } as any);
const NUM = /^\s*#\s*(\d{1,2})\s*$/, EVERY = /^\s*(?:#?\s*all|every|semua)\s*$/i, OLD_HOW = ['sum', 'average', 'median', 'weighted', 'share'];
const lastOver = (fig: Over['fig']): FreeCol => ({ over: { fig, per: null, tell: 'last', which: null, conds: [], logic: 'all', need: 1 } });
/** a number of a condition as a column: its figure alone */
const bareOf = (c: Cond): Cond => { const { op: _, v: _1, v2: _2, past: _3, ref: _4, avg: _5, by: _6, g: _7, after: _8, times: _9, ago: _10, w: _11, among: _12, ...x } = c as any; return { ...x, id: 'fig', op: 'gt', v: 0, v2: null, n: 1 } };
const keyOf = (c: FreeCol): string => JSON.stringify('c' in c ? [c.c.i, c.c.f, c.c.p, c.c.br, c.c.tf, c.c.sh, c.c.dates, c.c.with] : { ...c, how: undefined });
const isNumber = (S: Screener, c: Cond): boolean => (S.ind(c.i) as any).f.find((f: any) => f.k === c.f)?.kind === 'number';

/** Any answer above as rows and columns: what it would be as the one table. Null: it has none (a test, the months of the year, what is unusual, what a thing means) */
export async function baseOf(t: Turn, S: Screener, day?: (d: string) => Promise<Screener>): Promise<Base | null> {
  const a = t.ask ?? null, T = t.table; if (t.test || t.kind || t.alike || t.seek) return null;
  if (T?.shape === 'free') return a ? { ask: a, free: T.free! } : null;
  if (T && a) {
    if (T.shape === 'groups' && T.by !== 'investor') { if (T.by === 'broker') return null; const cols = T.figures.map(({ how, last: _, every: _1, ...c }): FreeCol => ({ c: c as Cond, ...(how ? { how: how as Way } : {}) })); return { ask: { ...a }, free: { by: T.by as FreeBy, cols: cols.length ? cols : figuresIn(S, a), ...(T.order === 'lowest' ? { low: 1 } : {}) } } }
    if (T.shape === 'figures' && T.by === 'broker') { const y = T.averages![0], of = { ...(y.dates ? { dates: y.dates } : { days: y.days }) }; return { ask: a, free: { by: 'broker', ...(y.clients ? { clients: y.clients } : {}), ...((TYPES as readonly string[]).includes(y.who) ? { type: y.who as FreeAsk['type'] } : {}), cols: (['net', 'avg_buy', 'avg_sell', 'bought', 'sold', 'last_vs_buy', 'share'] as const).map(br => ({ br, ...of })) } } }
    if (T.shape === 'figures') { const cols = [...T.figures.map((c): FreeCol => ({ c: c as Cond })), ...(T.averages ?? []).flatMap((avg): FreeCol[] => (['buy', 'sell', 'net', 'gap'] as const).map(of => ({ avg, of })))], at = T.sort === 'first' ? 0 : T.sort ? T.figures.length + ({ avg_buy: 0, avg_sell: 1, net: 2, last_vs_buy: 3, farthest: 3 } as Record<string, number>)[T.sort] : undefined; return cols.length ? { ask: a, free: { by: 'stock', cols: cols.slice(0, MOST_COLS), ...(at !== undefined && at < MOST_COLS ? { sort: at } : {}), ...(T.order === 'lowest' ? { low: 1 } : {}) } } : null }
    if (T.shape === 'time') { const { last, every, how: _, dates, ...c } = T.figures[0], one = a.uni.only.length === 1 && !a.conds.length; return one ? { ask: a, free: { by: every ?? 'day', cols: [{ c: c as Cond }], ...(last ? { last } : {}), ...(every && dates ? { from: dates.from, to: dates.to } : {}) } } : { ask: a, free: { by: 'stock', cols: [{ c: { ...c, ...(dates ? { dates } : {}) } as Cond }], ...(T.order === 'lowest' ? { low: 1 } : {}) } } } return null;
  }
  if (t.measure && a) { const { of, against, ...m } = t.measure; if (against) return null; const over: Over = { ...m, conds: a.conds, logic: a.logic, need: a.need }, index = of.length === 1 && of[0] === INDEX, span = { ...(m.from ? { from: m.from } : {}), ...(m.to ? { to: m.to } : {}) }; if (of.includes(INDEX) && !index) return null; const ask = index ? all(S) : all(S, of), only1 = of.length === 1;
    if (only1 && m.per === 'period') return { ask, free: { by: 'day', cols: [lastOver({ own: 'change' }), ...(isOwnFig(m.fig) ? m.fig.own === 'change' ? [] : [lastOver(m.fig)] : [{ c: bareOf(m.fig) }])], held: { conds: a.conds, logic: a.logic, need: a.need }, ...span, ...(index ? { index: 1 } : {}) } };
    if (only1 && m.per) return { ask, free: { by: m.per as FreeBy, cols: [{ over: { ...over, from: undefined, to: undefined } }], ...span, ...(index ? { index: 1 } : {}) } }; if (index) return { ask, free: { by: 'month', cols: [{ over: { ...over, from: undefined, to: undefined } }], ...span, index: 1 } }; return { ask, free: { by: 'stock', cols: [{ over }] } } }
  if (t.stock) return a?.conds.length ? { ask: all(S, [t.stock]), free: { by: 'day', cols: [lastOver({ own: 'price' }), lastOver({ own: 'change' })], held: { conds: a.conds, logic: a.logic, need: a.need } } } : { ask: all(S, [t.stock]), free: { by: 'stock', cols: [{ c: change(S) }] } };
  if (!a) return null; const cols = figuresIn(S, a);
  // a ranking or a likeness is a list of so many, and one of a past day is that day's: the table is of the very stocks that stood there
  if (a.rank || a.like || a.as_of) { const D = a.as_of && day ? await day(a.as_of) : S, only = D.screen(a).rows.filter(r => !r.near).map(r => r.t).slice(0, 100); return only.length ? { ask: all(S, only), free: { by: 'stock', cols } } : null } const { cols: _, ...bare } = a; return { ask: bare as Ask, free: { by: 'stock', cols } };
}
const change = (S: Screener): Cond => S.ask({ conds: [], uni: {}, like: { t: S.stocks()[0][0], d: 0, of: [{ id: 'fig', i: 'chg_1d_pct', f: 'n1', op: 'gt', v: 0, v2: null, n: 1, p: {} }], n: 1 } } as any).like!.of[0];
/** the figures a list stands with: its ranking's, its conditions' and its columns, without what is there twice; none of them a number: the change of the day */
function figuresIn(S: Screener, a: Ask): FreeCol[] { const xs = [...(a.rank ? [a.rank.c] : []), ...(a.like?.of ?? []), ...a.conds, ...(a.cols ?? []).filter((c): c is Cond & { id: string } => !('own' in c))].filter(c => isNumber(S, c)).map((c): FreeCol => ({ c: bareOf(c) })), ys = xs.filter((c, k) => xs.findIndex(y => keyOf(y) === keyOf(c)) === k).slice(0, MOST_COLS); return ys.length ? ys : [{ c: change(S) }] }

/** columns as the model writes them: a figure of the catalog, one of the price itself, an average price, or the sector of a stock */
function colsOf(xs: readonly (SaidFigure & { how?: string | null })[], S: Screener, cat: Cat, heard: string, at: string): FreeCol[] {
  return xs.flatMap((x, k): FreeCol[] => {
    const f = `${at}[${k}]`, w = String(x?.i ?? '').trim().toLowerCase(), how = blank(x.how) ? {} : WAYS.includes(x.how as Way) ? { how: x.how as Way } : (() => { throw new Refused(`${f}.how`, `how is ${JSON.stringify(x.how)}. Write one of ${WAYS.join(', ')}.`) })(); if (w === 'sector' || w === 'industry') return [{ own: w }];
    if (same(w, TOPS)) throw new Refused(`${f}.i`, `${TOPS} names brokers and cannot be put together with other rows or ways: it is answer "table", shape "figures".`); if (same(w, AVERAGE)) { const avg = averageOf(saidAverage(x, `${f}.`), S, `${f}.`); return (['buy', 'sell', 'net', 'gap'] as const).map(of => ({ avg, of, ...how })) }
    const own = OWN_FIGS.find(y => y === w); if (own) return [{ ...lastOver({ own: own as OwnFig }), ...how } as FreeCol]; return [{ c: bareOf(figureOf(asNumber({ ...x, set: x.set ?? [], broker: x.broker ?? null } as SaidFigure, cat), S, cat, heard, f)), ...how }];
  });
}
/** a figure of the catalog, read as one of a likeness is */
function figureOf(x: SaidFigure, S: Screener, cat: Cat, heard: string, f: string): Cond {
  const t = S.stocks()[0][0]; try { return read({ answer: 'screen', language: 'en', note: '', logic: 'all', need: 1, conditions: [], stocks: { only: [t] } as unknown as SaidStocks, rank: null, like: { stock: t, figures: [{ ...x, tf: x.tf ?? 'daily', change: 0, dates: x.dates ?? null }], count: 1 }, question: '', choices: [], missing: [] }, cat, S, heard).ask.like!.of[0] } catch (e) { throw e instanceof Refused ? new Refused(e.field.replace(/^like\.figures\[0\]/, f), e.message.replaceAll('like.figures', f.replace(/\[\d+\]$/, ''))) : e }
}
/** which column of the answer above is meant: by its number ("#2"), or by its indicator */
function placeOf(cols: readonly FreeCol[], x: Pick<SaidFigure, 'i'>, S: Screener): number[] { const n = NUM.exec(String(x.i))?.[1], w = String(x.i).trim().toLowerCase(); if (EVERY.test(String(x.i))) return cols.map((_, k) => k); if (n) return cols[Number(n) - 1] ? [Number(n) - 1] : []; return cols.flatMap((c, k) => ('own' in c ? c.own === w : 'avg' in c ? same(w, AVERAGE) : 'c' in c ? same(c.c.i, w) : 'over' in c ? isOwnFig(c.over.fig) ? c.over.fig.own === w : same(c.over.fig.i, w) : c.br === w) ? [k] : []) }

/** what a changed table was before, where one of the displays there were holds it: at most three figures of groups, or figures of stocks side by side in their usual order */
export function asBefore(ask: Ask, t: FreeAsk): TableAsk | null {
  const cs = t.cols.flatMap(c => 'c' in c ? [{ ...c.c, ...(c.how ? { how: c.how } : {}) }] : []); if (cs.length < t.cols.length || t.first || t.sort || t.held || t.index) return null; const order = t.low ? { order: 'lowest' as const } : {};
  if ((GROUP_ROWS as readonly string[]).includes(t.by) && cs.length <= 3 && cs.every(c => !c.how || OLD_HOW.includes(c.how))) return { shape: 'groups', by: t.by as TableAsk['by'], figures: cs, ...order };
  if (t.by === 'stock' && t.cols.every(c => !c.how) && (ask.uni.only.length || ask.conds.length)) return { shape: 'figures', figures: cs, ...order }; return null;
}
/** A table of brokers says once whose clients and which type of broker it is of, for all of its columns: what a figure was written with ("who=Domestic", "clients=Foreign") and what the question says ("asing lewat broker mana") goes to the table, and two columns that differ by that alone are one */
function ofEach(f: FreeAsk, q: string, S: Screener): FreeAsk {
  let { clients, type, ...t } = f; if (t.by !== 'broker') return t; if (/\b(?:semua|all)\s+(?:klien|investors?|clients)\b/i.test(q)) clients = undefined; if (/\b(?:semua|all)\s+(?:tipe\s+)?brokers?\b/i.test(q)) type = undefined;
  const own = (c: Cond): Cond => { if (!S.ofBrokers(c)) return c; if (c.br) throw new Refused('measure.by', `Rows of brokers are each of them, and broker ${c.br} is named. For that one alone leave by out and keep the broker in the condition.`); const p = { ...c.p }; for (const x of (S.ind(c.i) as any).p) { const w = String(x.o[p[x.k]]?.t ?? ''); if (/^(who|group)$/.test(x.k)) { if (w === 'Domestic') clients = 'Domestic'; type = TYPES.find(y => y === w) ?? type; if (/^One broker$/i.test(w) || w === 'Domestic' || TYPES.some(y => y === w)) p[x.k] = x.d } else if (x.k === CLIENTS && p[x.k]) { clients = /^For/i.test(w) ? 'Foreign' : 'Domestic'; p[x.k] = 0 } } return { ...c, p } };
  const cols = t.cols.map((c): FreeCol => 'c' in c ? { ...c, c: own(c.c) } : 'over' in c ? { ...c, over: { ...c.over, conds: c.over.conds.map(own), fig: isOwnFig(c.over.fig) ? c.over.fig : own(c.over.fig) } } : c), sort = t.sort === undefined ? undefined : keyOf(cols[t.sort]), once = cols.filter((c, k) => cols.findIndex(y => keyOf(y) === keyOf(c)) === k), at = sort === undefined ? -1 : once.findIndex(c => keyOf(c) === sort);
  clients = clientsIn(q) ?? clients; type = TYPE_Q.find(([, re]) => re.test(q))?.[0] ?? type; const { sort: _, ...rest } = t; return { ...rest, cols: once, ...(at >= 0 ? { sort: at } : {}), ...(clients ? { clients } : {}), ...(type ? { type } : {}) };
}
const TYPE_Q: [(typeof TYPES)[number], RegExp][] = [['Institutions', /\b(?:institusi(?:onal)?|institution(?:s|al)?)\b/i], ['Retail', /\b(?:ritel|retail)\b/i], ['Mixed', /\bbroker\s+campuran\b|\bmixed\s+brokers?\b/i], ['Niche', /\bniche\b/i]];
const done = (ask: Ask, free: FreeAsk, S: Screener, q = '', old = true): Freed => { const t = freeOf(ofEach(free, q, S), S); return { ask, note: '', table: old ? asBefore(ask, t) ?? { shape: 'free', figures: [], free: t } : { shape: 'free', figures: [], free: t } } };

/** The conditions of an answer and those a question adds to it, all of them asked for: what was "one of these" stays that among itself, and does not let the added one make the answer wider. Null: they cannot stand in one request */
function joined(a: Pick<Ask, 'conds' | 'logic' | 'need'>, b: Pick<Ask, 'conds' | 'logic' | 'need'>): Pick<Ask, 'conds' | 'logic' | 'need'> | null {
  const out: Cond[] = []; for (const [k, x] of [a, b].entries()) {
    const any = x.logic === 'any' && x.conds.length > 1, at = out.length, gs = [...new Set(x.conds.map(c => c.g))]; if (x.logic === 'some' && x.conds.length > 1 || any && x.conds.some(c => c.g)) return null;
    for (const [j, c] of x.conds.entries()) out.push({ ...c, id: `c${at + j + 1}`, ...(c.after !== undefined ? { after: `c${at + x.conds.findIndex(y => y.id === c.after) + 1}` } : {}), ...(any ? { g: `g${k}` } : c.g ? { g: `g${k}x${gs.indexOf(c.g)}` } : {}) });
  }
  return { conds: bySize(out), logic: 'all', need: 1 };
}
/** what of an added condition stands in the answer above already, as it is: left out. One that is the same figure on the same side with another number or other settings may be meant in its place ("ganti 10 hari", "kalau 20?"): the program does not guess, and the whole screen is asked for, unless the question says that it comes on top */
const TOP = /\b(?:dan|juga|tambah\w*|saja|aja|tapi|sekaligus|and|also|only|just|but|plus)\b/i, SWAP = /\b(?:ganti\w*|ubah|rubah|jadi\w*|kalau|kalo|bukan|longgar\w*|naikkan|turunkan|change|instead|make it|what if|how about|what about|loosen|raise|lower)\b/i;
function added(was: readonly Cond[], now: readonly Cond[], q: string): Cond[] {
  const same1 = (c: Cond) => JSON.stringify([c.i, c.f, c.op, c.v, c.v2, c.p, c.br || '', c.tf, c.sh || 0, c.dates ?? null, c.with ?? null, c.n, c.pick]), had = new Set(was.map(same1)), xs = now.filter(c => !had.has(same1(c))), near = xs.some(c => was.some(y => y.i === c.i && y.f === c.f && y.op === c.op && !c.with === !y.with));
  if (near && (SWAP.test(q) || !TOP.test(q))) throw new Refused('same', 'The answer above has this figure already, with another number or other settings. Where the question puts this in its place write same false and the whole screen, with this one instead of that; where it asks for both, the whole screen with both.'); return xs;
}
const NOT_JOINED = 'The answer above asks for some of its conditions, and one more cannot be put beside them. Write same false and the whole screen.';
/** The answer above with what the question changes of it. Null: it is not for the one table */
async function changed(said: Said, q: string, last: Turn, S: Screener, cat: Cat, heard: string, day?: (d: string) => Promise<Screener>, over?: (s: Said) => { ask: Ask; measure: MeasureAsk }): Promise<Freed | null> {
  const t = said.table ?? null, by0 = blank(t?.by) ? said.measure?.by ?? null : t!.by, figures = t?.figures ?? [], columns = said.columns ?? [], narrows = given(said.stocks), conds = said.conditions ?? [], calc = said.answer === 'measure' && !!said.measure, first = t?.first ?? null, more = !!by0 || figures.length > 0 || !!said.rank || narrows.length > 0 || conds.length > 0 || calc || first !== null;
  if (said.topics?.length || said.like) return null; const plain = !last.table && !last.measure && !last.test; if (plain && !more) return null; if (last.table?.shape === 'figures' && !last.table.by && !more && columns.some(c => same(c.i, AVERAGE) || same(c.i, TOPS))) return null;
  const base = await baseOf(last, S, day); if (!base) return null; let { ask } = base, cols = [...base.free.cols], f: FreeAsk = { ...base.free, ...((said as ByBroker).side ? { clients: (said as ByBroker).side } : {}) }; let sort = f.sort === undefined ? undefined : cols[f.sort];
  if (by0) { const by = FREE_ROWS.find(x => x === String(by0).trim().toLowerCase()); if (!by) throw new Refused('table.by', `by is ${JSON.stringify(by0)}. The rows are one of ${FREE_ROWS.join(', ')}.`); if (by !== f.by) { const wasTime = isTimeRow(f.by), one = ask.uni.only.length === 1 && !ask.conds.length; f = { by, cols, ...(f.clients ? { clients: f.clients } : {}), ...(f.low ? { low: f.low } : {}), ...(wasTime && isTimeRow(by) ? { ...(f.from ? { from: f.from } : {}), ...(f.to ? { to: f.to } : {}), ...(f.held ? { held: f.held } : {}), ...(f.index ? { index: 1 as const } : {}) } : {}) };
    if (by !== 'broker') cols = cols.filter(c => !('br' in c)); if (isTimeRow(by)) cols = cols.filter(c => !('avg' in c) && !('own' in c)); if (by === 'broker' && !cols.some(c => 'br' in c || 'over' in c)) { if (!one) throw new Refused('stocks.only', 'The brokers are told of one stock at a time: name it.'); cols = (['net', 'avg_buy', 'avg_sell', 'share'] as const).map(br => ({ br, days: 20 })) } if (!cols.length) cols = [{ c: change(S) }] } }
  const gone = new Set<FreeCol>(), was = [...cols], put = (xs: readonly FreeCol[]) => { for (const x of xs) { const k = cols.findIndex(y => keyOf(y) === keyOf(x)); if (k >= 0) { if (x.how) cols[k] = { ...cols[k], how: x.how }; continue } cols.push(x) } };
  for (const [k, x] of columns.entries()) { if (!x.off) continue; const at = placeOf(was, x, S); if (!at.length) throw new Refused(`columns[${k}].i`, `There is no such column to take away. The columns are ${namesIn(S, was)}.`); at.forEach(j => gone.add(was[j])) }
  put(colsOf(columns.filter(x => !x.off && !NUM.test(String(x.i))), S, cat, heard, 'columns'));
  // a way without a figure is of every column; with one of the table's own, of that one
  const own = figures.map(x => ({ x, at: NUM.test(String(x.i)) || EVERY.test(String(x.i)) || blank(x.set?.length || null) && blank(x.broker) ? placeOf(was, x, S) : [] })); for (const [k, { x, at }] of own.entries()) if (at.length && !blank(x.how)) { if (!WAYS.includes(x.how as Way)) throw new Refused(`table.figures[${k}].how`, `how is ${JSON.stringify(x.how)}. Write one of ${WAYS.join(', ')}.`); for (const j of at) { const z = cols.indexOf(was[j]); if (z >= 0 && !('own' in was[j]) && !(EVERY.test(String(x.i)) && (x.how === 'sum' || x.how === 'share') && !adds(S, was[j]))) { cols[z] = { ...was[j], how: x.how as Way }; if (sort === was[j]) sort = cols[z] } } }
  put(colsOf(own.filter(o => !o.at.length).map(o => o.x), S, cat, heard, 'table.figures'));
  if (calc && over) { const x = over(said), { of: _, against: _1, ...m } = x.measure; put([{ over: { ...m, conds: x.ask.conds, logic: x.ask.logic, need: x.ask.need } }]) }
  if (said.rank) { const at = placeOf(cols, said.rank, S).find(j => !gone.has(cols[j]) && (NUM.test(String(said.rank!.i)) || !said.rank!.set?.length || 'c' in cols[j])); if (at === undefined) { const xs = colsOf([said.rank as unknown as SaidFigure], S, cat, heard, 'rank'); put(xs); sort = cols.find(y => keyOf(y) === keyOf(xs[0])) } else sort = cols[at]; f.low = said.rank.order === 'lowest' ? 1 : undefined; const n = manyIn(q) ?? said.rank.count; if (n && n > 0 && n < 100 && /\d|top|teratas|terbawah|saja|only|first/i.test(q)) { if (f.by === 'day' && !f.held) f.last = n; else f.first = n } else delete f.first }
  if (first) { if (f.by === 'day' && !f.held) f.last = first; else f.first = first } if (t && !said.rank && /terendah|terkecil|lowest|smallest|paling (?:kecil|rendah|jarang|sedikit)/i.test(q)) f.low = 1; else if (t && !said.rank && t.order === 'highest' && /tertinggi|terbesar|highest|largest|paling (?:besar|tinggi|sering|banyak)/i.test(q)) delete f.low;
  // a condition or a kind of stock more: a list stays the list it was, with its buttons, its columns and its look
  const list = plain && !last.stock && !by0 && !figures.length && !said.rank && first === null && !calc && (conds.length > 0 || narrows.length > 0);
  if (narrows.length || conds.length && !calc) { const x = read({ ...said, answer: 'screen', conditions: calc ? [] : conds, rank: null, like: null, topics: [], columns: [], same: false, table: null, as_of: null }, cat, S, heard, true).ask, u: any = { ...ask.uni }; for (const [k, v] of Object.entries(x.uni)) if (Array.isArray(v) ? v.some(y => y !== null) : v && typeof v === 'object' ? Object.keys(v).length : v !== null) u[k] = v; const held = isTimeRow(f.by) && ask.uni.only.length === 1 && x.conds.length; if (held) f.held = { conds: x.conds, logic: x.logic, need: x.need }; const both = held ? {} : joined(ask, { ...x, conds: added(ask.conds, x.conds, q) }) ?? (() => { throw new Refused('same', NOT_JOINED) })(); ask = S.ask({ ...ask, uni: u, ...both }) }
  if (list) { const was = last.ask!, own = was.rank || was.like || was.as_of ? figuresIn(S, was).flatMap(c => 'c' in c ? [{ ...c.c }] : []) : was.cols; return { ask: S.ask({ ...ask, cols: columns.length ? withColumns(own as any ?? [], columns, cat, S, heard) : own } as any), table: null, note: '' } }
  cols = cols.filter(c => !gone.has(c)); if (!cols.length) throw new Refused('columns', `Without ${namesIn(S, was)} the table has no column left. Leave one, or add another.`); if (cols.length > MOST_COLS) throw new Refused('columns', `A table has at most ${MOST_COLS} columns, and this would have ${cols.length}. Take one away first ("off" true).`);
  const at = sort ? cols.indexOf(sort) : -1; if (at >= 0) f.sort = at; else delete f.sort; if (!f.low) delete f.low; return done(ask, { ...f, cols }, S, q);
}
/** whether a column is of amounts, which add up */
const adds = (S: Screener, c: FreeCol): boolean => 'over' in c ? c.over.tell === 'total' : 'avg' in c ? c.of === 'net' : 'c' in c && /^Rp [TBM]$|^shares$|^lots$/.test(unitOf(S, c.c)); const unitOf = (S: Screener, c: Cond): string => (S.ind(c.i) as any).f.find((f: any) => f.k === c.f)?.u ?? '';
const namesIn = (S: Screener, cols: readonly FreeCol[]): string => colNames(S, cols).map((n, k) => `#${k + 1} ${n}`).join(', ');
/** the table above as the model is told it, before a question that goes on from it: its rows and its columns by number */
export async function toldAbove(t: Turn | undefined, S: Screener): Promise<string> { if (!t || !t.table && !t.measure) return ''; const b = await baseOf(t, S).catch(() => null); return b ? `[The table above has ${b.free.by === 'all' ? 'one row for all' : `a row for each ${b.free.by}`}; its columns: ${namesIn(S, b.free.cols)}]\n` : '' }

/** the parts of a question over time, read of one stock: of many each is told so */
const overOne = (s: Said, q: string, turns: readonly Turn[], S: Screener, cat: Cat, heard: string, o: { again: boolean; prompt: string }): { ask: Ask; measure: MeasureAsk } => readMeasure({ ...s, stocks: {} as SaidStocks, same: false, columns: [], measure: { ...s.measure!, of: [S.stocks()[0][0]], by: null } }, cat, S, heard, { q, turns, again: o.again, prompt: o.prompt });
/** beside how often each broker did it: what it came to, and at what price, over the same days. Of a stretch longer than an average price goes back, nothing */
function besideBroker(S: Screener, from?: string, to?: string): FreeCol[] { const last = S.flows?.last, d = from ? { dates: { from, to: to ?? last ?? from } } : null; if (!d) return []; try { averageOf({ who: 'Every broker', ...d }, S, '', true) } catch (e) { if (e instanceof Refused) return []; throw e } return [{ br: 'net', ...d }, { br: 'avg_buy', ...d }] }
/** A question over time of many stocks, or with columns beside it. Null: it is of a few names, or of the index, and the calculator's own card tells it */
export function manyOf(said: Said, q: string, S: Screener, cat: Cat, heard: string, over: (s: Said) => { ask: Ask; measure: MeasureAsk } = s => overOne(s, q, [], S, cat, heard, { again: false, prompt: '' })): Freed | null {
  const m = said.measure!, columns = (said.columns ?? []).filter(x => !x.off);
  const names = (m.of ?? []).filter(x => !blank(x)), by = blank(m.by) ? null : FREE_ROWS.find(x => x === String(m.by).trim().toLowerCase()) ?? (() => { throw new Refused('measure.by', `by is ${JSON.stringify(m.by)}. The rows are one of ${FREE_ROWS.join(', ')}, or null.`) })(), wide = given(said.stocks).some(([k]) => k !== 'only'), many = by && !(by === 'stock' && names.length && names.length <= MOST_OF && !columns.length) || names.length > MOST_OF || !names.length && (wide || asksMany(q)) || columns.length > 0; if (!many || names.some(x => /^\s*(?:ihsg|jci|jkse)\s*$/i.test(String(x))) || said.measure?.tell === 'together') return null;
  const x = over(said), { of: _, against: _1, ...parts } = x.measure, rows: FreeBy = by ?? 'stock', { ask } = read({ ...said, answer: 'screen', conditions: [], rank: null, like: null, topics: [], columns: [], table: null, stocks: names.length ? { ...said.stocks, only: names.map(String) } : said.stocks }, cat, S, heard, true), least = parts.which === 'least', low = least !== (parts.tell === 'lowest' && !least) && (least || parts.which !== 'most'), n = manyIn(q);
  const time = isTimeRow(rows), col: FreeCol = { over: { ...parts, which: null, ...(time ? { from: undefined, to: undefined } : {}), conds: x.ask.conds, logic: x.ask.logic, need: x.ask.need } }; return done(ask, { by: rows, ...((said as ByBroker).side ? { clients: (said as ByBroker).side } : {}), cols: [col, ...(rows === 'broker' && !columns.length ? besideBroker(S, parts.from, parts.to) : []), ...colsOf(columns, S, cat, heard, 'columns')], ...(low ? { low: 1 } : {}), ...(n && rows === 'stock' ? { first: n } : {}), ...(time ? { ...(parts.from ? { from: parts.from } : {}), ...(parts.to ? { to: parts.to } : {}) } : {}) }, S, q);
}

/** with brokers as rows "who=One broker" names each of them, and no code belongs to it (as of the average price of each broker, ERRORS M1670); "clients=Domestic" is said of the table */
type ByBroker = Said & { side?: FreeAsk['clients'] };
function eachBroker(s: Said): ByBroker {
  if (!s.measure || !/^\s*broker\s*$/i.test(String(s.measure.by ?? ''))) return s; let side: FreeAsk['clients']; const SIDE = /^\s*clients\s*=\s*(foreign|domestic)/i, bare = <T extends { set?: any; broker?: any }>(x: T): T => x && blank(x.broker) && Array.isArray(x.set) ? { ...x, set: x.set.filter((y: unknown) => { const w = SIDE.exec(String(y))?.[1]; if (w) side = /^f/i.test(w) ? 'Foreign' : 'Domestic'; return !w && !/^\s*(?:who|group)\s*=\s*(?:one|each|every|all|any)\b/i.test(String(y)) }) } : x;
  const x = { ...s, conditions: (s.conditions ?? []).map(bare), measure: { ...s.measure, ...(s.measure.figure ? { figure: bare(s.measure.figure as any) } : {}) } }; return { ...x, ...(side ? { side } : {}) };
}
/** A question read for the one table, new or going on. Null: the displays there were before have it */
export async function freely(said0: Said, q: string, turns: readonly Turn[], S: Screener, cat: Cat, heard: string, o: { day?: (d: string) => Promise<Screener>; again: boolean; prompt: string }): Promise<Freed | null> {
  const said = eachBroker(said0), last = turns.findLast(t => t.stock || t.ask), over = (s: Said) => overOne(s, q, turns, S, cat, heard, o);
  if (said.same && last && ['screen', 'table', 'measure'].includes(said.answer)) return changed(said, q, last, S, cat, heard, o.day, over); if (said.same) return null;
  const t = said.table, m = said.measure;
  if (said.answer === 'measure' && m) return manyOf(said, q, S, cat, heard, over);
  if (said.answer !== 'table' || !t || t.by === 'investor' || t.by === 'broker') return null; const by = blank(t.by) ? null : FREE_ROWS.find(x => x === String(t.by).trim().toLowerCase()) ?? null, figs = t.figures ?? [], newHow = figs.some(x => !blank(x.how) && !OLD_HOW.includes(String(x.how)));
  if (t.shape === 'groups' && by && (by === 'all' || by === 'stock' || isTimeRow(by) || figs.length > 3 || newHow || figs.some(x => same(x.i, AVERAGE)))) {
    if (figs.some(x => !blank(x.every))) throw new Refused('table.figures[0].every', 'Each week or month as a column is of one figure. For several figures take by "week" or "month": then they are the rows.'); const { ask } = read({ ...said, answer: 'screen', rank: null, like: null, columns: [], table: null }, cat, S, heard, true), one = ask.uni.only.length === 1, days = figs.find(x => x.dates)?.dates?.split('..'), last1 = figs.find(x => !blank(x.last))?.last, time = isTimeRow(by), cols = colsOf(time ? figs.map(x => ({ ...x, dates: null })) : figs, S, cat, heard, 'table.figures');
    const held = time && one && ask.conds.length ? { held: { conds: ask.conds, logic: ask.logic, need: ask.need } } : {}; return done('held' in held ? S.ask({ ...ask, conds: [], logic: 'all', need: 1 }) : ask, { by, cols: cols.length ? cols : figuresIn(S, ask), ...(t.order === 'lowest' ? { low: 1 } : {}), ...(t.first ? by === 'day' ? { last: t.first } : { first: t.first } : {}), ...(time && days?.length === 2 ? { from: days[0], to: days[1] } : {}), ...(by === 'day' && last1 ? { last: last1 } : {}), ...held }, S);
  }
  if (t.shape === 'time' && figs.length > 1) { const every = figs.find(x => !blank(x.every))?.every, last1 = figs.find(x => !blank(x.last))?.last, days = figs.find(x => x.dates)?.dates?.split('..'), { ask } = read({ ...said, answer: 'screen', rank: null, like: null, columns: [], table: null }, cat, S, heard, true); return done(ask, { by: (every as FreeBy) ?? 'day', cols: colsOf(figs.map(x => ({ ...x, dates: null, how: x.how })), S, cat, heard, 'table.figures'), ...(!every && last1 ? { last: last1 } : {}), ...(days?.length === 2 ? { from: days[0], to: days[1] } : {}) }, S) }
  return null;
}
/** a refusal of the one table by the names of the form */
export const byForm = (e: Refused): Refused => new Refused(e.field.replace(/^(?:table\.)?free\.cols\[(\d+)\]/, 'table.figures[$1]').replace(/^(?:table\.)?free\.held.*/, 'conditions').replace(/^(?:table\.)?free\./, 'table.'), e.message);
