/* What the connector tells of a broker by name (UD1020, ERRORS M1658; the user 2026-12-29: "No 1 OK dengan propose", after "Saya tidak mau data raw broker summary bisa ditarik melalui konektor." and "broker X , Y Z, lagi beli saham apa aja
   within X days harus bisa dijawab"). Three rules, whatever indicator the figure is of:

   - in many stocks a named broker's figure is told over LEAST_DAYS trading days or more;
   - of fewer days the names of at most NAMES stocks are told, without the figure: "YP beli apa hari ini?" has its answer, and the day's table is not given out;
   - of one stock at most BROKERS named brokers are told in one question: its days one by one are, its whole list of brokers is not.

   They are kept where the connector's form is read (said.ts readForm) and where its list is made (server.ts POST /v1/said/screen), not in what it is told to do. The AI Screener, which is EDGE's own page, is not under them. */
import { Refused, type Cond, type Screener } from './screen.ts';
import { LEAST_DAYS, lengthOf } from './sums.ts';
import { unitOf } from './keys.ts';

export const NAMES = 10, BROKERS = 3;
type Asked = { conds: Cond[]; rank?: { c: Cond }; like?: { of: Cond[] }; uni: { only: string[] } };
/** over how many trading days a named broker's figure is; Infinity where no broker is named, or where it is a count of days (in a row) and not of what was traded. A figure that says no length is of its newest day */
export function daysTold(S: Screener, c: Cond): number {
  const one = (x: { i: string; f: string; p: Record<string, number>; br: string; dates?: { sessions: number } }): number => { if (!x.br) return Infinity; if (x.dates) return x.dates.sessions; const i = S.ind(x.i), s = Object.assign({}, ...i.p.map(q => q.o[x.p[q.k]].s)) as Record<string, unknown>, n = lengthOf(s) || Number(s.anchor_sessions ?? 0); return n || ('period' in s || i.p.some(q => q.k === 'period') || unitOf(i, i.f.find(f => f.k === x.f)!, x.p) === 'days' ? Infinity : 1) };
  return Math.min(one(c), c.with ? one({ ...c.with.c, br: c.with.c.br ?? '' }) : Infinity);
}
const short = (S: Screener, c: Cond): boolean => daysTold(S, c) < LEAST_DAYS;
const REST = `Take a window of ${LEAST_DAYS} days or more, or ask of one stock alone.`;
/** a form as it is read: refused where it asks for more than is given out */
export function mayAsk(S: Screener, form: { ask: Asked; stock?: string; figures?: readonly Cond[] }): void {
  const a = form.ask, alone = !!form.stock || a.uni.only.length === 1, figures = form.figures ?? []; if (alone) { const all = [...a.conds, ...(a.rank ? [a.rank.c] : []), ...(a.like?.of ?? []), ...figures], names = new Set(all.flatMap(c => [c.br, c.with?.c.br ?? '']).filter(Boolean)); if (names.size > BROKERS) throw new Refused(figures.length ? 'figures' : 'conditions', `${names.size} brokers are named, and of one stock at most ${BROKERS} are told in one question. Take the ${BROKERS} asked about first; all the brokers of a stock are not given out here. For whose buying it is take a type of broker: "who=Institutions".`); return }
  const at = (c: Cond, field: string, what: string): void => { if (short(S, c)) { const n = daysTold(S, c); throw new Refused(field, `${what} broker ${c.br || c.with?.c.br} on ${n} trading ${n === 1 ? 'day' : 'days'} in many stocks is told by the names of up to ${NAMES} stocks alone, without the figure: write it as a condition or a rank. For the figure: ${REST}`) } };
  figures.forEach((c, k) => at(c, `figures[${k}]`, 'What')); (a.like?.of ?? []).forEach((c, k) => at(c, `like.figures[${k}]`, 'What'));
}
/** The list as the connector gets it: a named broker of few days in many stocks leaves names alone, at most so many, and none of its figures stands anywhere in the answer */
export function cutOut<T extends { ask: Asked; answer: { rows: { t: string; adv?: number | null; cells: Record<string, any> }[]; rank?: any; ref?: any; avg?: any; [k: string]: any } }>(S: Screener, r: T): T & { brief?: { names: number; days: number } } {
  const a = r.ask; if (a.uni.only.length === 1) return r; const hide = [...a.conds.filter(c => short(S, c)).map(c => c.id), ...(a.rank && short(S, a.rank.c) ? ['rank'] : [])]; if (!hide.length) return r; const ranked = hide.includes('rank') || !!a.rank;
  const bare = (x: Record<string, any> | undefined) => x && Object.fromEntries(Object.entries(x).filter(([k]) => !hide.includes(k))), rows = ranked ? r.answer.rows : [...r.answer.rows].sort((x, y) => (y.adv ?? 0) - (x.adv ?? 0));
  const cells = (x: Record<string, any>) => Object.fromEntries(Object.entries(x).map(([k, c]) => [k, hide.includes(k) ? { ok: c.ok, v: null, ago: null, na: 1 } : c])); const { rank, ref, avg, ...rest } = r.answer;
  return { ...r, answer: { ...rest, ...(rank && !hide.includes('rank') ? { rank } : {}), ...(ref ? { ref: bare(ref) } : {}), ...(avg ? { avg: bare(avg) } : {}), rows: rows.slice(0, NAMES).map(x => ({ ...x, cells: cells(x.cells) })) }, brief: { names: NAMES, days: LEAST_DAYS } };
}
