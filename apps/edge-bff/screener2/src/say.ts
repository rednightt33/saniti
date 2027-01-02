/* What a condition looks for, said to a person who knows no indicator (UD949, the user 2026-12-27: "dia sccreen apa in baby language ... find stocks that foreigners bought more of than they sold today by X lots").
   The words come with the catalog (apps/screener-table/src/say.json), one phrase a filter; here they become the sentence of a condition as it is set. Every number and every choice that has a part in the filter is in
   it, in blue; one that has none is not. */
import { DAY, unitOf } from './keys.ts';
import type { Catalog, Cond, Filter, Ind } from './api.ts';
import { esc } from '../../screener/src/format.ts';
import { step } from './tf.ts';
import { ranks, sideOf } from '../../shared/screen-parts.ts';
import { brokersT, choiceT, datesT, pays, spans } from './choice.ts';

const plain = (x: number) => (x < 0 ? '−' : '') + Math.abs(x).toLocaleString('en-US', { maximumFractionDigits: 4 }), b = (t: string) => `<b>${esc(t)}</b>`, low = (t: string) => /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
const BIG: Record<string, string> = { M: ' million', B: ' billion', T: ' trillion' }, ONE: Record<string, string> = { days: 'day', brokers: 'broker', lots: 'lot', shares: 'share', points: 'point' };
/** a number in the unit of its figure, as it is said */
const amount = (x: number, u: string) => { if (u.startsWith('Rp')) return `${x < 0 ? '−' : ''}Rp ${plain(Math.abs(x))}${BIG[u[3]] ?? ''}`; if (u === '%') return `${plain(x)}%`; const w = u === '×' ? 'times' : u === 'pts' ? 'points' : u; return w ? `${plain(x)} ${Math.abs(x) === 1 ? ONE[w] ?? w : w}` : plain(x) };
/** "5 days" as a stretch of time: the last 5 days, today, this year so far */
const span = (t: string) => t === '1 day' ? 'today' : /^This /.test(t) ? `${low(t)} so far` : `the last ${t.replace(/^1 /, '')}`;

export function sayOf(c: Cond, i: Ind, cat: Pick<Catalog, 'say'>, broker: string): string {
  const f = i.f.find(x => x.k === c.f)!, S = cat.say, chart = i.id.startsWith('cp_'), own = S?.f[chart ? i.id.startsWith('cp_any') ? 'cp_any' : 'cp' : `${i.id}.${f.k}`]; if (!S || !own) return '';
  const day = c.tf === DAY, d = step(c.tf), dn = ['lt', 'xd', 'be', 'bot'].includes(c.op), mid = c.op === 'bt' || c.op === 'no' && !c.past, used = new Set<string>();
  const opt = (k: string) => { used.add(k); const p = i.p.find(p => p.k === k); return p?.o[c.p[k]] }, word = (t: string) => S.w[t] ?? low(t), time = () => { const k = i.p.some(p => p.k === 'window') ? 'window' : 'period', o = opt(k); return c.dates ? `from ${datesT(c.dates, ' to ')}` : span(c.x?.[k] !== undefined ? choiceT(c, i, i.p.find(p => p.k === k)!) : o?.t ?? '') };
  /** whose price it is, of a figure of what was paid: the largest ones, among which brokers, by whose clients */
  const who = (): string => { const top = i.p.find(p => p.any && !spans(p))!, of = i.p.find(p => p !== top && p.o.some(o => o.b)), inv = i.p.find(p => p.sum && p !== of), t = choiceT(c, i, top), m = /^Top (\d+)(?: (buyer|seller)s?)?$/.exec(t); for (const p of [top, of, inv]) if (p) used.add(p.k);
    const o = of?.o[c.p[of.k]], some = !of || !c.p[of.k] ? '' : !o!.b ? word(o!.t) : `${/@/.test(c.br) ? '' : c.br.includes('+') ? 'brokers ' : 'broker '}${brokersT(i, c.br)}`, side = inv && c.p[inv.k] ? `${low(inv.o[c.p[inv.k]].t)} clients only` : '', as = side ? ` (${b(side)})` : '';
    return m ? `${b(m[1] === '1' ? `the biggest ${m[2] ?? 'buyer'}` : `the ${m[1]} biggest ${m[2] ?? 'buyer'}s`)}${some ? ` among ${b(some)}` : ''}${as}` : `${b(some || word('All brokers'))}${as}` };
  const slot = (k: string): string => {
    if (k === 'who' && pays(i)) return who(); if (k === 'since' && (c.dates || c.x?.since !== undefined)) { used.add(k); return b(c.dates ? `from ${datesT(c.dates, ' to ')}` : `since ${choiceT(c, i, i.p.find(p => p.k === k)!)}`) }
    if (k === 'over') { const t = time(); return /^the /.test(t) ? `over ${b(t)}` : b(t) } if (k === 'span') return b(time()); if (k === 'sided') return b(opt('side')!.t === 'Buying' ? 'bought' : 'sold'); if (k === 'side') return b(opt(k)!.t === 'Buying' ? 'buy' : 'sell');
    if (k === 'two') return b(i.p[0].o[c.two].t); if (k === 'pick') return b(word(f.pick?.find(p => p.v === c.pick)?.t ?? '')); if (k === 'name') return esc(i.n); if (k === 'v') return b(amount(Math.abs(c.v ?? 0), unitOf(i, f, c.p)));
    if (k === 'grp' && c.p.who === 0) { used.add('who'); return '' } const o = opt(k === 'grp' ? 'who' : k); return !o ? '' : o.b ? b(`broker ${broker}`) : b(word(o.t)) };
  /** a phrase with its choices in place; [high~low] is the half for the side that is asked, neither where both are; on a shorter timeframe a day of it is a candle */
  const put = (t: string) => { const x = t.replace(/,? ?\[([^\]~]*)~([^\]]*)\]/g, (m, hi, lo) => mid ? '' : m.replace(/\[.*\]/, dn ? lo : hi)).split(/\{(\w+)\}/).map((x, k) => k % 2 ? slot(x) : esc(x)).join('').replace(/\(, /g, '(').replace(/ ?\(\)/g, '').replace(/(<b>)1(<\/b>) days/g, '$11 day$2'); return day ? x : x.replace(/-day\b/g, '-candle').replace(/\bdays\b/g, 'candles').replace(/\btoday\b/g, 'on the last candle') };
  /** a setting no phrase names is told behind the sentence, when it is not the usual one */
  const end = (t: string) => { const xs = i.p.filter(p => !used.has(p.k) && c.p[p.k] !== p.d).map(p => { const o = p.o[c.p[p.k]]; return b(o.b ? `broker ${broker}` : word(o.t)) }); return `${t[0].toUpperCase()}${t.slice(1)}${xs.length ? `, ${xs.join(', ')}` : ''}${c.w && c.w > 1 && f.kind !== 'signal' && c.op[0] !== 'x' && !ranks(c) && !c.past && !c.avg ? `, on any of the ${b(`last ${c.w} ${d}s`)}` : ''}${day ? '' : `, on ${b(c.tf)} candles`}.` };
  /** when: today, or within the days a person typed; a comma parts it from another stretch of time */
  const when = c.n === 1 ? day ? 'today' : 'on the last candle' : `in the last ${Number.isFinite(c.n) ? c.n : '…'} ${d}s`, at = (x: string) => `${x}${/\b(last|today)\b|[,:)]/.test(x) ? ',' : ''} ${b(when)}`, any = `on any of the ${b(`last ${c.n} ${d}s`)}`, num = (x: number | null) => b(x == null ? '…' : amount(x, unitOf(i, f, c.p))), v = c.v ?? NaN;
  if (f.kind === 'signal') { const st = own[0] === '=', x = put(own.replace(/^=/, '')), no = c.op === 'out', a = `${/^(?:<b>)?[aeiou]/i.test(x) ? 'an' : 'a'} ${x}`;
    if (!st) return end(at(`stocks ${no ? b('without') : 'with'} ${a}`)); const all = no ? `every stock ${b('but')} those` : 'stocks'; return end(c.n > 1 ? `${all} ${x}, ${any}` : /^whose|^in which/.test(x) ? `${all} ${x}, ${b('now')}` : `${all} ${b('now')} ${x}`) }
  if (f.kind === 'line') { const [x, y] = own.split('|').map(put); return end(c.op[0] === 'x' ? at(`stocks whose ${x} ${b(c.op === 'xu' ? 'rose above' : 'fell below')} ${y}`) : `stocks whose ${x} is ${b(c.op === 'ab' ? 'above' : 'below')} ${y}`) }
  const [what, up, down, of = '', near] = own.split('|'), its = () => `stocks whose ${put(what)}`, ofT = of ? ` ${put(of)}` : '', by = (x: number) => x ? ` by ${b('more than ' + amount(x, unitOf(i, f, c.p)))}${ofT}` : ` ${b('by any amount')}`;
  // the first so many stocks by it, from the highest or the lowest (UD972)
  if (ranks(c)) { const up = c.op === 'top', n = c.v ?? '…'; return end(`the ${b(n === 1 ? 'one stock' : `${n} stocks`)} whose ${put(what)} ${c.sh ? `${b(up ? 'rose' : 'fell')} the most against ${b(`${c.sh} ${d}s ago`)}` : c.past ? `is ${b(`furthest ${up ? 'above' : 'below'}`)} its usual of the ${b(`last ${f.past?.[c.past]?.[1]} days`)}` : `is ${b(up ? 'highest' : 'lowest')}${of ? ` compared with ${put(of.replace(/^(of|times) /, ''))}` : ''}`}, among ${c.among || c.g ? b('all stocks') : 'those that pass the rest'}`) }
  // against its own past: more so than usual, than on how many of its days, or than on an average one
  if (c.past) { const len = f.past?.[c.past]?.[1], P = S.past[`${i.id}.${f.k}`].split('|'), days = b(`last ${len} days`), x = `stocks ${put(P[c.op === 'gt' ? 0 : c.op === 'lt' ? 1 : 2])}${i.p.some(p => p.k === 'window') ? ` ${slot('over')}` : ''}`, n = c.v == null ? '…' : plain(v);
    return end(`${x} than ${c.past === 'sd' ? `usual: ${b(`over ${n} SD`)} ${c.op === 'gt' ? 'above' : c.op === 'lt' ? 'below' : 'away from'} the average of the ${days}` : c.past === 'pct' ? `on ${b(`${c.v == null ? n : plain(c.op === 'gt' ? v : 100 - v)}%`)} of the ${days}` : `usual: ${b(sideOf(c, x => amount(x, unitOf(i, f, c.p))))} its average of the ${days}`}${c.n > 1 ? `, ${any}` : ''}`) }
  if (c.avg) return end(`${its()} is ${b(sideOf(c, x => amount(x, unitOf(i, f, c.p))))} the average of ${b(c.avg.k === 'all' ? 'every stock' : c.avg.k === 'own_sec' ? 'its own sector' : c.avg.k === 'own_ind' ? 'its own industry' : c.avg.n)}`);
  if (c.sh) { const t = b(`${c.sh} ${d}s ago`); return end(!mid && (dn ? v <= 0 : v >= 0) ? `${its()} is ${b(dn ? 'lower' : 'higher')} than ${t},${by(Math.abs(v))}` : `${its()} changed by ${c.op === 'bt' ? `${num(c.v)} to ${num(c.v2)}` : c.op === 'no' ? `under ${num(c.v)} or over ${num(c.v2)}` : `${b(dn ? 'less' : 'more')} than ${num(c.v)}`}${ofT} against ${t}`) }
  if (c.op[0] === 'x') return end(at(`${its()} ${b(dn ? 'fell below' : 'rose above')} ${num(c.v)}${ofT}`));
  // a figure about more or less than nothing: what happened, and by how much
  const clause = c.op === 'gt' && v >= 0 ? up : c.op === 'lt' && v <= 0 ? down : ''; if (clause) return end(`stocks ${put(clause)},${unitOf(i, f, c.p) === 'days' && v ? by(Math.abs(v)).replace(' by ', ' for ') : by(Math.abs(v))}`);
  if (near && c.op === 'gt' && v < 0) return end(`stocks ${put(near)}`);
  if (c.op === 'lt' && (f as Filter & { whole?: 1 }).whole && Number.isInteger(v) && v > 1) return end(`${its()} is ${b(v < 6 ? Array.from({ length: v - 1 }, (_, k) => k + 1).join(', ').replace(/, (\d+)$/, ' or $1') : `1 to ${v - 1}`)}`);
  return end(`${its()} is ${c.op === 'bt' ? `${b('between')} ${num(c.v)} and ${num(c.v2)}` : c.op === 'no' ? `${b('under')} ${num(c.v)} or ${b('over')} ${num(c.v2)}` : `${b(dn ? 'below' : 'above')} ${num(c.v)}`}${ofT}`);
}
