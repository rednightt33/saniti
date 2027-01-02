/* What the connector tells of a broker by name (UD1020, ERRORS M1658; the user 2026-12-29: "No 1 OK dengan propose", after "Saya tidak mau data raw broker summary bisa ditarik melalui konektor." and "broker X , Y Z, lagi beli saham apa aja
   within X days harus bisa dijawab"). Three rules, whatever indicator the figure is of:

   - in many stocks a named broker's figure is told over LEAST_DAYS trading days or more;
   - of fewer days the names of at most NAMES stocks are told, without the figure: "YP beli apa hari ini?" has its answer, and the day's table is not given out;
   - at most BROKERS named brokers are told in one question: of one stock its days one by one are, its whole list of brokers is not. A second stock beside it changes nothing (12 brokers of two stocks went out; ERRORS M1671).

   They hold for the answer as a whole (M1671): two stretches of one broker that differ by one day tell that day, so in many stocks no two of their ends stand nearer than LEAST_DAYS; and a table of groups names no stocks by a broker's few days.

   - the brokers that bought or sold stocks most, by name (EXEC UD1089; the user 2026-12-30 of that table: "Konektor oke juga sih"): at most BROKERS of each stock, over LEAST_DAYS trading days or more, of one stock too. The rest of its list and its single
     days stay in EDGE.

   - the same whichever way a stretch is put together (screen.ts `given`): between two days, one less another, a change, on a past day.

   - what brokers paid is told with the choices of the list alone: whose trades beside those, any other number of brokers or days, two days of its own and the loaders' line stay in EDGE (EXEC UD1175, the plan the user approved on 2027-01-02: "Konektor MCP tidak mendapat saringan ini").

   They are kept where the connector's form is read (said.ts readForm) and where its list is made (server.ts POST /v1/said/screen), not in what it is told to do. The AI Screener, which is EDGE's own page, is not under them: until 2027-01-01 the shortest stretch was held against it too, and "3 hari terakhir" of a broker was answered with 5 (EXEC UD1161; the user's limit was of the connector, 2026-12-28). */
import { Refused, type Cond, type Screener } from './screen.ts';
import { LEAST_DAYS, codesOf, lengthOf, settingsIn } from './sums.ts';
import { unitOf } from './keys.ts';

export const NAMES = 10, BROKERS = 3;
type Asked = { conds: Cond[]; rank?: { c: Cond }; like?: { of: Cond[] }; uni: { only: string[] } };
/** over how many trading days a named broker's figure is; Infinity where no broker is named, or where it is a count of days (in a row) and not of what was traded. A figure that says no length is of its newest day */
export function daysTold(S: Screener, c: Cond): number {
  const one = (x: { i: string; f: string; p: Record<string, number>; x?: Record<string, number>; br: string; dates?: { sessions: number } }): number => { if (!x.br) return Infinity; if (x.dates) return x.dates.sessions; const i = S.ind(x.i), s = settingsIn(i, x), n = lengthOf(s) || Number(s.anchor_sessions ?? 0); return n || ('period' in s || i.p.some(q => q.k === 'period') || unitOf(i, i.f.find(f => f.k === x.f)!, x.p) === 'days' ? Infinity : 1) };
  return Math.min(one(c), c.with ? one({ ...c.with.c, br: c.with.c.br ?? '' }) : Infinity);
}
/** the brokers of each stock by name, as they are asked for here */
export function mayName(n: number, sessions: number): void {
  if (n > BROKERS) throw new Refused('count', `The ${BROKERS} brokers that bought or sold a stock most are told here, and ${n} are asked for. Take count ${BROKERS}.`);
  if (sessions < LEAST_DAYS) throw new Refused('days', `The brokers of a stock are told here over ${LEAST_DAYS} trading days or more, and ${sessions} ${sessions === 1 ? 'is' : 'are'} asked for: single days stay in EDGE. Take days ${LEAST_DAYS} or more.`);
}
const short = (S: Screener, c: Cond): boolean => daysTold(S, c) < LEAST_DAYS;
const REST = `Take a window of ${LEAST_DAYS} days or more, or ask of one stock alone.`;
/** a figure of what brokers paid with settings that are in no list: EDGE's own */
export function inList(S: Screener, all: readonly (readonly [Cond, string])[]): void {
  for (const [c, field] of all) for (const x of [c, ...(c.with ? [c.with.c] : [])]) { if (!S.pays(x.i) || !S.paidOf(x)) continue; const i = S.ind(x.i) as { n: string; made?: 1; p: { k: string; sum?: 1; o: { t: string; made?: 1 }[] }[] };
    throw new Refused(`${field}.${i.made ? 'i' : 'set'}`, `${i.n} ${i.made ? 'is told in EDGE itself, by its AI Screener and its Screener, and not here. Take FL39 (Gap to buy price, recent days).' : `is told here with the choices of its list alone: ${i.p.filter(q => !q.sum).map(q => `${q.k}: ${q.o.filter(o => !o.made).map(o => o.t).join(' | ')}`).join('; ')}. Whose trades beside those, another number and the trades between two days are told in EDGE itself.`}`) }
}
/** every stretch of days a form asks a named broker over, two of them together included: no figure, condition or ranking of under LEAST_DAYS */
export function stretches(S: Screener, all: readonly (readonly [Cond, string])[], alone: boolean, over?: 1): void {
  inList(S, all);
  for (const [c, field] of all) for (const [x, at] of [[c, field], ...(c.with ? [[c.with.c, `${field}.${c.with.how}`]] : [])] as [Cond, string][]) if (x.br && x.dates && x.dates.sessions < LEAST_DAYS) { const d = x.dates; throw new Refused(`${at}.dates`, `${d.from} to ${d.to} is ${d.sessions} trading ${d.sessions === 1 ? 'day' : 'days'}. One broker is told over ${LEAST_DAYS} trading days or more: send from "${S.flows?.back(d.to, LEAST_DAYS) ?? d.from}" or earlier. Its days one by one are told for one stock at a time.`) }
  if (!over) S.given(all.map(([c, field]) => [c, `${field}.${c.with ? c.with.how : c.sh ? 'change' : 'set'}`] as const), alone);
}
/** a form as it is read: refused where it asks for more than is given out */
export function mayAsk(S: Screener, form: { ask: Asked; stock?: string; figures?: readonly Cond[]; /** a table of groups: its rows name their stocks */ by?: readonly string[]; /** the calculator's, which tells of single days and holds them against the same limit itself (measure.ts) */ over?: 1 }): void {
  const a = form.ask, alone = !!form.stock || a.uni.only.length === 1, figures = form.figures ?? [], all: [Cond, string][] = [...a.conds.map((c, k) => [c, `conditions[${k}]`] as [Cond, string]), ...(a.rank ? [[a.rank.c, 'rank'] as [Cond, string]] : []), ...(a.like?.of ?? []).map((c, k) => [c, `like.figures[${k}]`] as [Cond, string]), ...figures.map((c, k) => [c, `figures[${k}]`] as [Cond, string])];
  stretches(S, all, alone, form.over);
  const names = new Set(all.flatMap(([c]) => [c.br, c.with?.c.br ?? '']).filter(Boolean)); if (names.size > BROKERS) throw new Refused(figures.length ? 'figures' : 'conditions', `${names.size} brokers are named, and at most ${BROKERS} are told in one question. Take the ${BROKERS} asked about first, or several added up as one ("AK+BK+RX"); all the brokers of a stock are not given out here. For whose buying it is take a type of broker: "who=Institutions".`); if (alone) return;
  const at = (c: Cond, field: string, what: string): void => { if (short(S, c)) { const n = daysTold(S, c); throw new Refused(field, `${what} broker ${c.br || c.with?.c.br} on ${n} trading ${n === 1 ? 'day' : 'days'} in many stocks is told by the names of up to ${NAMES} stocks alone, without the figure: write it as a condition or a rank. For the figure: ${REST}`) } };
  figures.forEach((c, k) => at(c, `figures[${k}]`, 'What')); (a.like?.of ?? []).forEach((c, k) => at(c, `like.figures[${k}]`, 'What')); between(S, all, !!form.by?.length);
  if (form.by?.length) a.conds.forEach((c, k) => { if (short(S, c)) throw new Refused(`conditions[${k}]`, `A table of groups names the stocks of each, and of a named broker that is told over ${LEAST_DAYS} trading days or more. ${REST} "What does broker ${c.br || c.with?.c.br} buy today?" is a screen: it names up to ${NAMES} stocks.`) });
}
/** The days two stretches of one broker do not share are told by the two together: the ends of all its stretches cut the days into parts, and each part that one of them holds has to be LEAST_DAYS long. Its weeks or months one by one are
    such stretches too, and so is each broker of several added up as one */
function between(S: Screener, all: readonly [Cond, string][], /** a table of groups tells the whole beside its weeks */ whole: boolean): void {
  const W = S.flows, by = new Map<string, { field: string; xs: [number, number][] }>(); if (!W) return;
  for (const [c, field] of all) for (const x of [c, ...(c.with ? [c.with.c as Cond] : [])]) { if (!x.br) continue; const n = daysTold(S, { ...x, with: undefined }), r = x.dates ?? (Number.isFinite(n) && n >= LEAST_DAYS ? W.ending(0, n) : null), every = (c as { every?: 'week' | 'month' }).every; if (!r) continue;
    const xs = [...(every && x.dates && !whole ? [] : [r]), ...(every && x.dates ? W.periods(x.dates, every).filter(y => y.sessions >= LEAST_DAYS) : [])].map((y): [number, number] => { const ps = W.places(y); return [ps[0], ps.at(-1)! + 1] }); for (const code of codesOf(x.br)) { const mine = by.get(code) ?? { field, xs: [] }; mine.field = field; mine.xs.push(...xs); by.set(code, mine) } }
  for (const [code, { field, xs }] of by) { const ends = [...new Set(xs.flat())].sort((a, b) => a - b); for (let k = 1; k < ends.length; k++) { const [a, b] = [ends[k - 1], ends[k]], n = b - a; if (n >= LEAST_DAYS || !xs.some(([p, q]) => p <= a && q >= b)) continue;
    throw new Refused(field, `Broker ${code} is asked for over stretches of days whose ends are ${n} trading ${n === 1 ? 'day' : 'days'} apart, and together they tell what it did on ${n === 1 ? 'that day' : 'those days'}. In many stocks take stretches whose ends are the same or ${LEAST_DAYS} days or more apart, for example the last 5, 10 and 20 days, or ask of one stock alone.`) } }
}
/** The list as the connector gets it: a named broker of few days in many stocks leaves names alone, at most so many, and none of its figures stands anywhere in the answer */
export function cutOut<T extends { ask: Asked; answer: { rows: { t: string; adv?: number | null; cells: Record<string, any> }[]; rank?: any; ref?: any; avg?: any; [k: string]: any } }>(S: Screener, r: T): T & { brief?: { names: number; days: number; /** the conditions whose figures are left out */ of: string[] } } {
  const a = r.ask; inList(S, [...a.conds, ...(a.rank ? [a.rank.c] : [])].map(c => [c, 'conditions'] as const)); if (a.uni.only.length === 1) return r; const hide = [...a.conds.filter(c => short(S, c)).map(c => c.id), ...(a.rank && short(S, a.rank.c) ? ['rank'] : [])]; if (!hide.length) return r; const ranked = hide.includes('rank') || !!a.rank;
  const bare = (x: Record<string, any> | undefined) => x && Object.fromEntries(Object.entries(x).filter(([k]) => !hide.includes(k))), rows = ranked ? r.answer.rows : [...r.answer.rows].sort((x, y) => (y.adv ?? 0) - (x.adv ?? 0));
  const cells = (x: Record<string, any>) => Object.fromEntries(Object.entries(x).map(([k, c]) => [k, hide.includes(k) ? { ok: c.ok, v: null, ago: null, na: 1 } : c])); const { rank, ref, avg, ...rest } = r.answer;
  return { ...r, answer: { ...rest, ...(rank && !hide.includes('rank') ? { rank } : {}), ...(ref ? { ref: bare(ref) } : {}), ...(avg ? { avg: bare(avg) } : {}), rows: rows.slice(0, NAMES).map(x => ({ ...x, cells: cells(x.cells) })) }, brief: { names: NAMES, days: LEAST_DAYS, of: hide } };
}
