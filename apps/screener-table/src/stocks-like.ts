/* "Saham apa yang seperti ini?" over a chart (EXEC UD1052 step 2; the user 2026-12-30: "identify saham yang punya karakteristik seperti yang saya remark di tanggal 5 Januari ini"). What is meant, as proposed and agreed: the stocks that look so NOW; those that looked so on that same day, and the other days of the
   stock itself, stand under the answer as buttons that ask no model. The character is what was marked, where something was (its condition holds of every stock by the stock's own band, the figures are near, the closest first), else the indicators shown.

   The days looked for may lie further back than the service keeps broker data of one stock; the chart has them. What they were is then asked of the page (`need`), which reads the same series on its candles and sends the numbers; meanwhile the answer names what was not compared (ERRORS M1722). */
import type { Was } from '../../edge-bff/shared/alike.ts';
import { figuresOf, wasOf, type Shown } from './alike-now.ts';
import { asState, read, type AlikeAsk, type Said, type SaidCond, type SaidStocks, type Turn } from './chat.ts';
import type { Ind } from './keys.ts';
import { listedOn } from './listed.ts';
import { nameOf, paramsOf, sayState } from './marks.ts';
import { readOf, stateRead, type DaysRead, type On } from './on-chart.ts';
import { Refused, type Ask, type Cond, type Screener } from './screen.ts';
import { defaultsOf } from './states.ts';
import { DAY } from './keys.ts';

/** beside the answer: whose settings the table has not, those without a number, those read by the day; `gone`: not compared, for their days are not here; `lost`: conditions and figures a list of stocks, or that past day, has not */
export interface LikeChart { other?: string[]; bare?: string[]; daily?: string[]; gone?: string[]; lost?: string[]; /** the marked conditions that hold of every stock, by their ids, in the words they were marked with */ marks?: Record<string, string> }
/** what the page is asked for: the figures of these days read on its chart. `ask` is the request with all of them, for `Questions.pressed` */
export interface Need { ask: Ask; read: DaysRead; from: string; to: string; n: number }
export interface Likening { ask: Ask | null; chart?: LikeChart; need?: Need }
const MARKED = /\b(?:(?:di)?tandai|remark\w*|mark(?:ed|s)?|(?:di)?warnai)\b/i, WHOLE = /\b(?:chart(?:nya)?|grafik(?:nya)?|semua indikator|all (?:the )?indicators|every indicator)\b/i, SAME_DAY = /\b(?:(?:hari|tanggal|tgl|saat|waktu)(?:nya)? (?:itu|yang sama|tersebut) juga|(?:di|pada) (?:hari|tanggal) (?:yang )?(?:sama|itu juga)|(?:on )?(?:that|the) same (?:day|date)|(?:on )?that day too)\b/i;
/** whether a question asks for those that looked so on the same day */
export const sameDay = (q: string): boolean => SAME_DAY.test(q);
/** the marks "seperti ini" is of: those the answer right above put on the chart in front, or the last ones, where the question says what was marked */
export const marksOf = (turns: readonly Turn[], on: On, q: string): Ask | null => { const is = (t?: Turn) => !!t?.ask && t.stock === on.t && t.ask.conds.some(c => c.st), t = is(turns.at(-1)) ? turns.at(-1) : MARKED.test(q) ? turns.findLast(is) : undefined; return t?.ask && !WHOLE.test(q) ? t.ask : null };
/** on which side of its band the marked period of a day was; 0 where it is not known: beyond it on either */
export const sideOn = (on: On, days: { from: string; to: string } | null): -1 | 0 | 1 => { const m = on.mark, x = days && m?.all?.findLast(([a, z]) => a <= days.to && z >= days.from); return x ? x[2] : !days || m && days.from === m.from && days.to === m.to ? m?.s ?? 0 : 0 };
const settingsIn = (i: Ind, c: Cond) => ({ ...defaultsOf(i.id), ...paramsOf(i, c) }), some = (x: LikeChart): { chart?: LikeChart } => { const y = Object.fromEntries(Object.entries(x).filter(([, v]) => Array.isArray(v) ? v.length : v && Object.keys(v).length)); return Object.keys(y).length ? { chart: y } : {} };
const blank = (conditions: SaidCond[]): Said => ({ answer: 'screen', language: 'en', note: '', logic: 'all', need: 1, conditions, stocks: { only: [] } as unknown as SaidStocks, rank: null, like: null, question: '', choices: [], missing: [] }) as Said;
/** a marked state as a condition on any stock, by its own band; null where a list of stocks has no such state */
function asked(S: Screener, cat: any, on: On, c: Cond, id: string, side: number): Cond | null {
  const i = S.ind(c.i) as any, st = c.st === 'extreme' && side ? side > 0 ? 'extreme_high' as const : 'extreme_low' as const : c.st!, said = { i: c.i, f: c.f, op: st, v: null, v2: null, within: null, set: (i.p as Ind['p']).filter(q => c.p[q.k] !== q.d && !q.o[c.p[q.k]].b && c.x?.[q.k] === undefined && !Object.entries((q.o[c.p[q.k]] as { s: Record<string, unknown> }).s).some(([k, v]) => typeof v === 'number' && typeof c.as?.[k] === 'number' && c.as[k] !== v) /* another number of the chart is taken from it below */).map(q => `${q.k}=${q.o[c.p[q.k]].t}`), broker: c.br || null, second: null, pick: c.pick || null, tf: DAY, change: 0, average_of: null, ...(c.lim ? asState({ ...c, st }) : {}) } as SaidCond, form = blank([said]);
  try { listedOn(form, { t: on.t, tf: on.tf, shown: [{ id: c.i, params: settingsIn(i, c) }] }, '', '', S); return { ...read(form, cat, S).ask.conds[0], id } } catch (e) { if (e instanceof Refused) return null; throw e }
}
const like = (t: string, of: readonly Cond[], span: { from: string; to: string; n: number }, was?: readonly Was[]) => ({ t, d: 0, of, n: 50, span, ...(was ? { was } : {}) });

export async function stocksLike(S: Screener, cat: any, o: { on: On; stock: string; days: { from: string; to: string } | null; /** the indicators the question names */ ids: string[]; /** the question's own conditions and stocks */ rest: Ask | null; marks: Ask | null; /** where nothing with a number is shown */ alone: () => Cond[] }): Promise<Likening> {
  const { on, stock, days, ids, rest, marks } = o, side = sideOn(on, days), seen = on.shown ?? [], picked = seen.filter(x => ids.includes(x.id)), states = marks && !ids.length ? marks.conds.filter(c => c.st) : [], shown: Shown[] = states.length ? states.map(c => ({ id: c.i, params: settingsIn(S.ind(c.i) as any, c) })) : picked.length ? picked : seen;
  const f = figuresOf(S, shown, on.tf), of = f.of.length ? f.of : o.alone(), then = await wasOf(S, stock, of, days), held = states.map((c, k) => ({ c, x: asked(S, cat, on, c, `m${k + 1}`, side) })), base = { ...(rest ? { logic: rest.logic, need: rest.need } : {}), conds: [...(rest?.conds ?? []), ...held.flatMap(y => y.x ? [y.x] : [])], uni: { ...(rest?.uni ?? {}), only: [], adv: rest?.uni.adv ?? 5 }, aside: 1 };
  const says = (c: Cond): string => { const i = S.ind(c.i) as any, s = side && c.st === 'extreme' ? { ...c, st: side > 0 ? 'extreme_high' as const : 'extreme_low' as const } : c, r = stateRead(S, s, on.tf); return r ? sayState(i, s, r, on.tf).text : nameOf(i, settingsIn(i, c)) }, lost = held.filter(y => !y.x).map(y => says(y.c)), marks1 = Object.fromEntries(held.flatMap(y => y.x ? [[y.x.id, says(y.c)]] : [])), gone = then.gone.map(c => c.i), chart = some({ other: f.other, bare: f.bare, daily: f.daily, gone, lost, marks: marks1 });
  const read1 = gone.length && days ? readOf(S, S.ask({ conds: then.gone.map(c => ({ ...c, op: 'gt', v: 0, v2: null })), uni: { only: [stock] } }), on.tf) : null;
  return { ask: then.of.length ? S.ask({ ...base, like: like(stock, then.of, then.span, then.was) }) : null, ...chart, ...(read1 ? { need: { ask: S.ask({ ...base, like: like(stock, of, then.span) }), read: read1, from: then.span.from, to: then.span.to, n: then.span.n } } : {}) };
}
/** the request of `need` again, with what the page read off its chart: numbers by the names of the figures, or null where it has none either */
export async function filled(S: Screener, asked: unknown, given: unknown): Promise<Likening> {
  const a = S.ask(asked, 'on.made.ask.'), l = a.like; if (!l?.span) throw new Refused('on.made.ask', 'This request is of no days of a chart. Ask again.'); const was = Object.fromEntries(Object.entries((given ?? {}) as Record<string, unknown>).filter(([k, v]) => l.of.some(c => c.id === k) && Array.isArray(v) && v.length === 4 && v.every(Number.isFinite))) as Record<string, Was>;
  const then = await wasOf(S, l.t, l.of, l.span, was); return { ask: then.of.length ? S.ask({ ...a, like: like(l.t, then.of, then.span, then.was) }) : null, ...some({ gone: then.gone.map(c => c.i) }) };
}
/** the same looked for on the past day X stands on: what that day has not is left out, and named */
export function onThatDay(X: Screener, a: Ask): Likening {
  const can = (body: object): boolean => { try { X.ask(body); return true } catch (e) { if (e instanceof Refused) return false; throw e } }, l = a.like!, conds = a.conds.filter(c => can({ conds: [{ ...c, id: 'c1' }], uni: {} })), at = l.of.flatMap((c, k) => can({ conds: [], uni: {}, like: { t: l.t, d: 0, n: 1, of: [c] } }) ? [k] : []), lost = [...new Set([...a.conds.filter(c => !conds.includes(c)), ...l.of.filter((_, k) => !at.includes(k))].map(c => c.i))];
  const tied = conds.length < a.conds.length && a.logic === 'some' ? { need: Math.min(a.need, Math.max(1, conds.length)) } : {}; return { ask: at.length ? X.ask({ ...a, ...tied, as_of: X.on, conds, like: { ...l, of: at.map((k, j) => ({ ...l.of[k], id: `f${j + 1}` })), was: at.map(k => l.was![k]) } }) : null, ...some({ lost }) };
}

export interface LikeAct { id: string; en: string; ask?: Ask; alike?: AlikeAsk & { t: string } }
const MON = { id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] }, day = (d: string, l: 'id' | 'en') => `${Number(d.slice(8))} ${MON[l][Number(d.slice(5, 7)) - 1]}`;
/** the other two readings of "like these days", each with its request ready. `newest`: the day the figures of now are of */
export function likeActs(S: Screener, a: Ask, newest: string, on?: On): LikeAct[] {
  const l = a.like!, to = l.span!.to, known = l.of.some(c => S.ofThen(c)) /* a past day has prices and what the broker sums give alone */, ids = [...new Set(l.of.map(c => c.i))], seen = !on || ids.every(i => on.shown?.some(x => x.id === i)), { as_of: _, ...now } = a as Ask & { as_of?: string };
  return [...(a.as_of ? [{ id: 'Yang sekarang seperti ini?', en: 'And those that look so now?', ask: now }] : to < newest && known ? [{ id: `Yang ${day(to, 'id')} juga begini?`, en: `And on ${day(to, 'en')} too?`, ask: { ...a, as_of: to } }] : []), { id: `Kapan lagi ${l.t} seperti ini?`, en: `When else was ${l.t} like this?`, alike: { t: l.t, from: l.span!.from, to, ...(seen && on ? { ids } : {}) } }];
}
