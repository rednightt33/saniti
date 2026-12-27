/* What a condition says, in a few words: the chips under an answer of the AI Screener ("RSI 14 below 60", "Bullish Flag on 4h, in play"). They are written from the condition that was asked, never by the
   model, so a person sees what the question was read as. The names are the catalog's own. */
import { DAY, unitOf, type Filter, type Ind } from './keys.ts';
import { ACTIVE, isPattern } from './patterns.ts';
import type { Ask, Avg, Cond } from './screen.ts';
export interface Words { id: string; /** the chip */ text: string; /** the head of its column */ head: string; kind: 'number' | 'line' | 'signal' | 'pattern'; unit: string; /** what the figure is of: "days", or a candle's name on a shorter timeframe */ tf: string }

const TF: Record<string, string> = { [DAY]: '1D' }, tfOf = (tf: string) => TF[tf] ?? tf, step = (tf: string, n: number) => `${n} ${tf === DAY ? 'day' : 'candle'}${n === 1 ? '' : 's'}`, plain = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 6 }).replace('-', '−');
const value = (x: number | null, u: string) => x === null ? '' : x === 0 ? '0' : u.startsWith('Rp') ? `Rp ${plain(x)}${u.slice(3)}` : u === '%' || u === '×' ? plain(x) + u : plain(x) + (u ? ` ${u}` : ''), OP: Record<string, string> = { gt: 'above', lt: 'below', bt: 'between', no: 'outside', xu: 'crossed above', xd: 'crossed below', ab: 'above', be: 'below' };
/** settings a reader needs even when they are the default ones: whose trades, over how long */
const TOLD = /^(who|window|group|since|top|anchor|period|against)$/;
/** the group an average is of: a list's name (screen.ts meta.lists has a group's), else the name itself */
const groupOf = (a: Avg, called: Map<string, string>) => a.k === 'all' ? 'every stock' : a.k === 'own_sec' ? 'its own sector' : a.k === 'own_ind' ? 'its own industry' : called.get(a.n) ?? a.n;
function name(i: Ind & { p: any[] }, c: Cond): { len: string; rest: string[] } {
  const own = i.p.filter(p => !(p as any).len).filter(p => TOLD.test(p.k) || c.p[p.k] !== p.d).map(p => p.o[c.p[p.k]].b ? `broker ${c.br}` : p.o[c.p[p.k]].t); return { len: i.p.filter(p => (p as any).len).map(p => p.o[c.p[p.k]].t).join(' '), rest: own };
}
export function wordsOf(c: Cond, i: Ind & { h: string; s?: string; f: Filter[] }, many: boolean, called: Map<string, string>, avg?: { v: number | null }): Words {
  const f = i.f.find(x => x.k === c.f)!, unit = unitOf(i, f, c.p), { len, rest } = name(i as any, c), on = c.tf !== DAY || many ? ` on ${tfOf(c.tf)}` : '', back = (n: number) => n === 1 ? c.tf === DAY ? 'today' : 'on the last candle' : `in the last ${step(c.tf, n)}`, base = { id: c.id, unit, tf: c.tf };
  if (isPattern(i.id)) return { ...base, kind: 'pattern', head: 'Stage', text: `${i.n} on ${tfOf(c.tf)}, ${c.pick === ACTIVE ? 'still active' : c.pick === 'awaiting' ? 'awaiting breakout' : c.pick === 'reached' ? 'target reached' : (f.pick!.find(p => p.v === c.pick)?.t ?? c.pick).toLowerCase()}` };
  const who = rest.length ? ` (${rest.join(', ')})` : '', title = `${i.h}${len ? ` ${len}` : ''}`, one = i.f.length === 1;
  if (f.kind === 'signal') return { ...base, kind: 'signal', head: i.s && i.s.length < 18 ? i.s : 'Seen', text: `${title}${(one || f.l === i.h) && !f.pick ? '' : `: ${f.l}${f.pick ? ` ${f.pick.find(p => p.v === c.pick)?.t ?? ''}` : ''}`}${who}${on}${f.st && c.n === 1 ? '' : `, ${back(c.n)}`}` };
  if (f.kind === 'line') { const two = f.two ? i.p[0].o[c.two].t : '', side = f.two ? `${i.h} ${len} ${OP[c.op]} ${i.h} ${two}` : f.b === i.h ? `${f.a} ${OP[c.op]} ${title}` : f.a === 'Price' || f.a === i.h || f.a === 'Volume' ? `${f.a} ${OP[c.op]} ${f.b}${f.a === i.h || one ? '' : ` of ${title}`}` : `${title}: ${f.a} ${OP[c.op]} ${f.b}`; return { ...base, kind: 'line', head: f.two ? 'Gap' : `vs ${f.b}`.length < 18 ? `vs ${f.b}` : 'Gap', text: `${side}${who}${on}${c.op[0] === 'x' ? `, ${back(c.n)}` : ''}` } }
  const whole = unit === 'days' && c.op === 'gt' && Number.isInteger(c.v), limit = c.avg ? `the average of ${groupOf(c.avg, called)}${avg?.v == null ? '' : ` (${plain(Number(avg.v.toPrecision(3)))})`}` : c.op === 'bt' || c.op === 'no' ? `${value(c.v, unit)} ${c.op === 'bt' ? 'and' : 'to'} ${value(c.v2, unit)}` : value(c.v, unit);
  return { ...base, kind: 'number', head: one ? i.s ?? i.h : f.l, text: `${title}${one || f.l === i.h ? '' : `: ${f.l}`}${who}${on}${c.sh ? `, change over ${step(c.tf, c.sh)}` : ''} ${whole ? `${plain(c.v! + 1)}+ days` : `${OP[c.op]} ${limit}`}${c.op[0] === 'x' ? `, ${back(c.n)}` : ''}` };
}
export interface Told { conds: Words[]; rank: Words | null }
/** the words of every condition of a request, and of its ranking ("Highest Foreign net buying (5 days), first 10") */
export function tellWords(a: Ask, inds: Map<string, any>, lists: { code: string; name: string }[], avg: Record<string, { v: number | null }> = {}): Told {
  const called = new Map(lists.map(l => [l.code, l.name])), many = [...a.conds, ...(a.rank ? [a.rank.c] : [])].some(c => c.tf !== DAY), one = (c: Cond) => wordsOf(c, inds.get(c.i), many, called, avg[c.id]);
  if (!a.rank) return { conds: a.conds.map(one), rank: null }; const w = one({ ...a.rank.c, op: 'gt', v: 0 }); return { conds: a.conds.map(one), rank: { ...w, id: 'rank', text: `${a.rank.dir === 'high' ? 'Highest' : 'Lowest'} ${w.text.replace(/ (above \S+( \S+)?|\d+\+ days)$/, '')}, first ${a.rank.n}` } };
}
