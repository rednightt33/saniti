/* "Tandai saat ..." over a chart (EXEC UD1052, step 1; the user 2026-12-30: "extreme, normal, what else?", "ini bukan specific indikator ... harus works for general case", "nanti rencananya ketika user tanya smart money, maka kita akan kasih list of
   indicators yang related"): a condition of the chat beside a chart may be a state of an indicator in place of a number, and a trader's word in place of an indicator. What a state is on each candle stands in apps/edge-bff/shared/states.ts, the limits of
   every indicator in states.ts; here a condition gets the settings its indicator has on the chart, the series and the limits the page reads it by, and its words; and the words of a question find their indicators (terms.json). No figure is worked out here. */
import TERMS from '../terms.json' with { type: 'json' };
import FLOW from '../../edge-bff/terminal/src/data/flowRegistry.json' with { type: 'json' };
import { BACK, LONGEST, isState, type Lim, type State } from '../../edge-bff/shared/state-names.ts';
import type { Limits } from '../../edge-bff/shared/states.ts';
import type { OnDays, SeriesDef } from './calc.ts';
import { numberOf } from './exact.ts';
import { DAY, type Ind } from './keys.ts';
import { defaultsOf, drawnAs, known, limitsOf, mainOf, REG, USUAL, type Row } from './states.ts';
import type { SaidCond } from './chat.ts';
import { Refused, type Cond } from './screen.ts';

type Params = Record<string, unknown>; type Entry = Ind & { h: string; n: string; s?: string; y?: string[]; g: string };
/** what the page reads a state by: the figure is the series of the condition, less `gap` where it is how far one line is from another; `lo` and `hi` are lines it leaves, `up` and `dn` signals of its own that say it */
export interface Marked { s: State; l: Limits; gap?: SeriesDef; pct?: 1; lo?: SeriesDef; hi?: SeriesDef; own?: SeriesDef; up?: SeriesDef; dn?: SeriesDef; /** a figure of a coin's contract, by the reference line of its own indicator (lab/deriv/formulas.ts measure) */ meas?: Params; /** buying and selling, not only up and down */ flow?: 1; /** its candles have no side: a mark alone */ plain?: 1 }

/** the signals that say of an indicator that it turned up, and that it turned down: its own rule goes before the crossing of its middle */
const TURN: Record<string, [string, string]> = { I09: ['s2', 's3'], I12: ['s2', 's3'], I55: ['s3', 's4'], I58: ['s3', 's4'], I59: ['s1', 's2'], I60: ['s1', 's2'], I61: ['s8', 's9'], I64: ['s1', 's2'] };
/** those whose way is a word of their own */
const WAY: Record<string, [string, string, string]> = { I61: ['s6', 'bullish', 'bearish'] };
const isTurn = (s: State) => s === 'turns' || s === 'turns_up' || s === 'turns_down', isFar = (s: State) => s === 'extreme' || s === 'extreme_high' || s === 'extreme_low', isLow = (s: State) => ['extreme_low', 'negative', 'falling', 'turns_down', 'lowest'].includes(s), isBoth = (s: State) => ['extreme', 'turns', 'back_to_normal'].includes(s);
const MIRROR: Partial<Record<State, State>> = { extreme_high: 'extreme_low', extreme_low: 'extreme_high', positive: 'negative', negative: 'positive', rising: 'falling', falling: 'rising', turns_up: 'turns_down', turns_down: 'turns_up', highest: 'lowest', lowest: 'highest' }; export const mirror = (s: State): State => MIRROR[s] ?? s;

/** the settings a condition is read with, in the names of the Terminal: its defaults, the choices written, and what the chart has */
export function paramsOf(i: Ind, c: Pick<Cond, 'p' | 'x' | 'as' | 'br'>): Params { return { ...defaultsOf(i.id), ...Object.assign({}, ...i.p.map(q => { const o = q.o[c.p[q.k]] as { s: Params; b?: 1 } | undefined, x = c.x?.[q.k]; return !o ? {} : x !== undefined ? { [Object.keys(o.s)[0]]: x } : o.b ? { ...o.s, brokers: [c.br] } : o.s })), ...c.as } }
const flowOf = new Map((FLOW as any).indicators.map((r: any) => [r.id, r])) as Map<string, any>, listed = (v: unknown): string => (Array.isArray(v) ? v.map(String) : String(v ?? '').split(',').map(x => x.trim())).sort().join(','), same = (a: unknown, b: unknown) => a === b || listed(a) === listed(b);
/** a figure that is bought less sold, whoever's */
const NET = /\b(?:net|buys? − sells|buyers minus sellers|minus retail|buyers vs sellers|buy vs sell)\b/i, isNet = (i: Entry): boolean => /^FL/.test(i.id) && NET.test(`${i.n} ${i.f.map(f => (f as { l?: string }).l ?? '').join(' ')}`);
const SAID: Record<string, (v: any) => string> = { boards: v => listed(v).split(',').join(' + '), investors: v => listed(v).includes(',') ? 'all clients' : listed(v), brokers: v => [v].flat().join(', '), window: v => `${v}D`, top: v => `Top ${v}`, side: v => v === 'sell' ? 'selling' : 'buying', measure: v => String(v), ma_type: v => String(v), source: v => String(v) };
const LENGTH = /^(?:window|length|lookback|period|k_length|rsi_length|kama_length|sma_length|lookback_length|di_length)$/, DRAWN = /^(?:bb_mult|ma_length|slow_window|unit|scope|rank|inst|retail|lag|even)$/;
/** the name of a flow indicator, without the family every one of its kind carries */
const legend = (n: string): string => n.replace(/^Trade Flow · /, '');
/** An indicator as its legend calls it, with its length and what of its settings is another than usual: "Institutional vs Retail Net 20D (Nego)", "RSI 14" */
export function nameOf(i: Entry, p: Params): string {
  const own = known(i.id, p), usual = known(i.id, defaultsOf(i.id)), r = flowOf.get(i.id), base = r ? legend(String(r.name)) : (i.s ?? i.h ?? i.n), len = Object.keys(own).find(k => LENGTH.test(k) && typeof own[k] === 'number'), brokers = Array.isArray(own.brokers) && own.brokers.length ? SAID.brokers(own.brokers) : '';
  const other = Object.keys(own).filter(k => k !== len && k !== 'brokers' && !DRAWN.test(k) && !same(own[k], usual[k])).map(k => SAID[k] ? SAID[k](own[k]) : typeof own[k] === 'boolean' ? '' : typeof own[k] === 'number' ? `${k.replace(/_/g, ' ').replace(/ length$/, '')} ${own[k]}` : String([own[k]].flat().join(' + '))).filter(Boolean), more = [brokers, ...other].filter(Boolean).slice(0, 4);
  return `${base}${len ? ` ${r ? `${own[len]}D` : own[len]}` : ''}${more.length ? ` (${more.join(', ')})` : ''}`;
}

/* ---- the reading ---- */
export interface Read1 { def: SeriesDef; st: Marked; row: Row; /** the filter its figure is of, for its unit; null where it is a mark alone */ f: string | null }
/** How a state is read. `at`: the series of one of its filters with its settings, those of the chart included, on the chart's candles */
export function readState(i: Entry, c: Pick<Cond, 'f' | 'st' | 'lim' | 'as' | 'p' | 'x' | 'br'>, at: (f: string, pick?: string) => SeriesDef | undefined): Read1 | null {
  const f = i.f.find(x => x.k === c.f)!, n1 = i.f.find(x => x.kind === 'number'), P = paramsOf(i, c), row1 = limitsOf(i, P, k => at(k)), over = row1.lo === undefined && row1.hi !== undefined && !c.lim /* a level over it alone */, s: State = over && c.st === 'extreme' ? 'extreme_high' : c.st!, row0: Row = over && s === 'extreme_low' ? { from: 'usual', ref: USUAL, mid: row1.mid } : row1, flow = isNet(i) ? { flow: 1 as const } : {}, none: Row = { from: 'signal' };
  const signals = (up: SeriesDef | undefined, dn: SeriesDef | undefined, plain = false): Read1 | null => { const fig = n1 && at(n1.k), U = isLow(s) ? undefined : up, D = isBoth(s) || isLow(s) ? dn : undefined, def = fig ?? U ?? D; return (U || D) && def ? { def, st: { s, l: {}, ...(U ? { up: U } : {}), ...(D ? { dn: D } : {}), ...(plain ? { plain: 1 as const } : {}) }, row: none, f: fig ? n1!.k : null } : null };
  if (isTurn(s) && TURN[i.id]) return signals(at(TURN[i.id][0]), at(TURN[i.id][1])); if (WAY[i.id] && (s === 'positive' || s === 'negative')) { const [k, a, b] = WAY[i.id]; return signals(at(k, a), at(k, b)) }
  if (isFar(s) && row0.sign && !c.lim) return s === 'extreme_low' ? null : signals(at(row0.sign), undefined, true);
  if (!i.f.some(x => x.kind !== 'signal') && !row0.lines) return isFar(s) || s === 'positive' ? signals(at(f.k), undefined, true) : null;
  const mid = row0.mid === undefined ? {} : { mid: row0.mid }, asked = c.lim && { from: 'asked' as const, ref: { kind: c.lim.kind, n: c.lim.n ?? (row0.ref?.kind === c.lim.kind ? row0.ref.n : c.lim.kind === 'sd' ? USUAL.n : c.lim.kind === 'pctl' ? 250 : 20), q: c.lim.q ?? 90, k: c.lim.k ?? 1 }, ...mid };
  const line = f.kind === 'line' && !row0.lines ? f : !n1 && !row0.lines ? i.f.find(x => x.kind === 'line') : undefined;
  if (line) { const d = at(line.k); if (!d?.lhs || !d.rhs || 'value' in d.lhs) return null; const one = (ref: unknown, k: string): SeriesDef => ({ key: `${d.key} ${k}`, group: d.group, kind: 'num', ref }), row: Row = { ...(asked ?? { from: 'usual' as const, ref: USUAL }), mid: 0 }; return 'value' in d.rhs ? { def: one(d.lhs, 'a'), st: { s, l: { ref: row.ref, mid: Number(d.rhs.value) }, ...flow }, row: { ...row, mid: Number(d.rhs.value) }, f: null } : { def: one(d.lhs, 'a'), st: { s, l: { ref: row.ref, mid: 0 }, gap: one(d.rhs, 'b'), ...(d.pct ? { pct: 1 as const } : {}) }, row, f: line.k } }
  const main = f.kind === 'number' ? f : n1, def = main ? at(main.k) : mainOf(i, P); if (!def) return null; const row = asked ?? row0, { lines, sign: _s, from: _f, ...l } = row as Row, chart = lines && !asked ? { lo: lines.lo, hi: lines.hi } : {};
  return { def, st: { s, l, ...chart, ...flow }, row, f: main?.k ?? null };
}
/** the same as the page takes it among the other conditions (shared/every-bar.ts OnDays): how many of the newest candles, and on how many of them */
export const howOf = (c: Pick<Cond, 'w' | 'times'>, scale: number, unit: string): OnDays => ({ kind: 'number', op: 'gt', v: 0, v2: null, n: 1, sh: 0, scale, ...(c.w === undefined ? {} : { w: c.w }), ...(c.times ? { times: c.times } : {}), ...(unit === '%' ? { pct: 1 as const } : {}) });

/* ---- its words ---- */
const N = (v: number) => String(Number(v.toFixed(4))).replace('-', '−');
/** the chip of a state, one for each side where both are marked, and what its limits are */
export function sayState(i: Entry, c: Pick<Cond, 'f' | 'st' | 'p' | 'x' | 'as' | 'br'>, r: Read1, tf: string, /** its indicator stands on the chart */ there = !!c.as): { name: string; text: string; sides?: [string, string]; flat?: string; note: string } {
  const s = r.st.s, P = paramsOf(i, c), name = nameOf(i, P), R = r.row, f = i.f.find(x => x.k === (r.f ?? c.f)) as { l?: string; kind: string } | undefined, unit = tf === DAY ? 'days' : 'candles', price = !r.st.up && !r.st.dn && (/^Distance in %|^Position in band/.test(f?.l ?? '') || !!r.st.pct || !!R.lines && f?.kind !== 'number'), two = !price && !r.st.up && !r.st.dn && f?.kind === 'line' ? / vs /.exec(f.l ?? '') && f.l!.split(' vs ') : null, who = price ? 'Price' : two ? two[0] === 'Price' ? 'Price' : `${name.startsWith(two[0]) ? '' : `${name}, `}${two[0]}` : !r.st.up && !r.st.dn && f?.l && f.l !== i.n && (r.f !== 'n1' || /^(?:Distance|From)/.test(f.l) && i.f.length > 1) ? `${name}, ${f.l[0].toLowerCase()}${f.l.slice(1).replace(/^istance, /, 'istance to ').replace('resist.', 'resistance')}` : name, than = price ? ` ${name}` : two ? ` ${two[1]}` : '';
  const ref = R.ref, sd = ref?.kind === 'sd' ? ref.k ?? 1 : 1, SD = `${N(sd)} standard deviation${sd === 1 ? '' : 's'}`, wide = ref?.kind === 'sd' && sd !== 1 ? ` (${N(sd)} SD)` : '', levels = R.lo !== undefined || R.hi !== undefined, band = R.from === 'chart' ? ref?.kind === 'sd' ? 'its lines' : 'its line' : R.lines || R.from === 'own' ? 'its band' : 'usual';
  const up = levels ? R.hi === undefined ? `below ${N(R.lo!)}` : `above ${N(R.hi)}` : `above ${band === 'its lines' ? 'its line' : band}${wide}`, dn = levels ? R.lo === undefined ? `under its usual size` : `below ${N(R.lo)}` : `below ${band === 'its lines' ? 'its line' : band}${wide}`, mid = R.mid === undefined || R.mid === 0 ? null : N(R.mid);
  const way = WAY[i.id], usual = band === 'usual', T: Record<State, string> = price || two ? { extreme: usual ? `far from${than}${wide}` : `outside${than}`, extreme_high: usual ? `far above${than}${wide}` : `above${than}`, extreme_low: usual ? `far below${than}${wide}` : `below${than}`, normal: usual ? `no further from${than} than usual` : `inside${than}`, positive: `above${than}`, negative: `below${than}`, rising: `against${than}: higher than ${BACK} ${unit} before`, falling: `against${than}: lower than ${BACK} ${unit} before`, turns: `crosses${than}`, turns_up: `crosses above${than}`, turns_down: `crosses below${than}`, back_to_normal: usual ? `back near${than}` : `back inside${than}`, highest: `against${than}: highest of ${LONGEST} ${unit}`, lowest: `against${than}: lowest of ${LONGEST} ${unit}` }
    : { extreme: levels ? `${dn} or ${up}` : usual ? `far from usual${wide}` : `outside ${band}${wide}`, extreme_high: up, extreme_low: dn, normal: levels ? R.lo === undefined ? `up to ${N(R.hi!)}` : `${N(R.lo)} to ${N(R.hi!)}` : usual ? 'as usual' : `inside ${band}`, positive: r.st.up ? way ? way[1] : 'up' : mid ? `above ${mid}` : 'positive', negative: r.st.dn ? way ? way[2] : 'down' : mid ? `below ${mid}` : 'negative', rising: `higher than ${BACK} ${unit} before`, falling: `lower than ${BACK} ${unit} before`,
      turns: mid ? `crosses ${mid}` : r.st.up || r.st.dn ? 'turns' : 'turns positive or negative', turns_up: r.st.up ? 'turns up' : mid ? `crosses above ${mid}` : 'turns positive', turns_down: r.st.dn ? 'turns down' : mid ? `crosses below ${mid}` : 'turns negative', back_to_normal: levels ? 'back inside its levels' : usual ? 'back to usual' : `back inside ${band}`, highest: `highest of ${LONGEST} ${unit}`, lowest: `lowest of ${LONGEST} ${unit}` };
  const own = r.st.plain ? i.f.find(x => x.k === (r.f ? 's1' : c.f)) as { l?: string } | undefined : undefined, text = r.st.plain ? own?.l && i.f.length > 1 && !name.toLowerCase().startsWith(own.l.toLowerCase()) ? `${name}: ${own.l[0].toLowerCase()}${own.l.slice(1)}` : name : `${who} ${T[s]}`, pair: [string, string] | undefined = r.st.plain ? undefined : s === 'extreme' ? [`${who} ${T.extreme_high}`, `${who} ${T.extreme_low}`] : s === 'turns' ? [`${who} ${T.turns_up}`, `${who} ${T.turns_down}`] : s === 'back_to_normal' ? [`${who} back from below`, `${who} back from above`] : undefined, /* a figure that never goes below nothing has its average for a middle: which it is the page sees */ flat = !price && !two && !levels && R.mid === undefined && !r.st.up && !r.st.dn ? ({ positive: 'above its average', negative: 'below its average', turns: 'crosses its average', turns_up: 'crosses above its average', turns_down: 'crosses below its average' } as Partial<Record<State, string>>)[s] : undefined;
  const past = `${unit} before`, chart = there, limits = isFar(s) || s === 'normal' || s === 'back_to_normal', line = !limits || r.st.plain ? '' : ref ? ref.kind === 'sd' ? `${R.from === 'chart' ? 'The lines of your chart' : R.from === 'own' ? chart ? 'The band of your chart' : 'Its own band' : R.from === 'asked' ? 'As you asked' : 'Usual'}: ${R.from === 'usual' ? 'within ' : ''}${SD} ${R.from === 'usual' ? 'of' : 'from'} the average of the ${ref.n} ${past}.${R.from === 'usual' ? ' This indicator has no line of its own.' : ''}` : ref.kind === 'avg' ? `The line${R.from === 'chart' ? ' of your chart' : ''}: the average of its last ${ref.n} ${unit}.` : `The line${R.from === 'chart' ? ' of your chart' : ''}: higher than ${N(ref.q)}% of its last ${ref.n} ${unit}${r.st.meas && s !== 'extreme_high' ? ', or lower than as many' : ''}.`
    : levels ? `${[R.lo, R.hi].filter(x => x !== undefined).map(x => N(x!)).join(' and ')} ${R.lo !== undefined && R.hi !== undefined ? 'are its usual levels' : 'is its usual level'}${chart ? ' on your chart' : ''}.` : R.lines && chart ? 'Its lines as they are on your chart.' : '';
  return { name, text, ...(pair ? { sides: pair } : {}), ...(flat ? { flat: `${who} ${flat}` } : {}), note: [line, chart || !REG.has(i.id) ? '' : `${name.replace(/ \(.*$/, '')} is not on your chart, so its usual setting is used.`].filter(Boolean).join(' ') };
}

/* ---- the settings of the chart ---- */
export interface OnChart { id: string; params: Params }
/** what of the settings on a chart is kept with a condition: those its registry knows, as they were */
export const kept = (id: string, p: Params): Params => { const r = REG.get(id); return !r ? {} : Object.fromEntries(r.params.map(q => q.k ?? q.key!).filter(k => p[k] !== undefined).map(k => [k, p[k]])) };
/** a word of the question that names a choice which is the usual one, and so is written nowhere */
const NAMED: [RegExp, RegExp][] = [[/^Foreign\b/, /\b(?:asing|foreign(?:ers?)?)\b/i], [/^(?:Domestic|Local)\b/i, /\b(?:lokal|domestik|domestic|local)\b/i], [/^Regular/, /\b(?:reguler|regular|pasar reg)\b/i], [/^Nego/, /\bnego\b/i], [/^(?:Institutions?)\b/, /\binsti\w*\b/i], [/^Buying/i, /\b(?:beli|buy\w*)\b/i], [/^Selling/i, /\b(?:jual|sell\w*)\b/i]];
/** which settings the question itself names, by the names of the Terminal: these are not taken from the chart */
export function namedKeys(i: Ind, c: Pick<Cond, 'p' | 'x' | 'br'>, set: readonly string[], chart: Params, words: string): Set<string> {
  const out = new Set<string>(), wrote = new Set(set.map(y => String(y).split('=')[0].trim().toLowerCase())); if (c.br) for (const k of ['brokers', 'scope']) out.add(k);
  for (const q of i.p as (Ind['p'][number] & { l?: string })[]) { const o = q.o[c.p[q.k]] as { t: string; s: Params }, own = c.x?.[q.k] !== undefined ? { [Object.keys(o.s)[0]]: c.x[q.k] } : o.s, differs = Object.entries(own).some(([k, v]) => chart[k] !== undefined && !same(chart[k], v)); if (!differs) continue;
    const n = numberOf(o as never), said = wrote.has(q.k.toLowerCase()) || wrote.has(String(q.l ?? '').toLowerCase()) || n !== null && new RegExp(`(?<![\\d.,])${n}(?![\\d.,]*\\d|\\s*(?:%|persen|percent|sd\\b|standar|standard|kali|x\\b))`).test(words) || NAMED.some(([a, b]) => a.test(o.t) && b.test(words)); if (said) for (const k of Object.keys(own)) out.add(k) }
  return out;
}
/** Two of one indicator stand on the chart and the question does not say which: the person says it */
export class WhichOne extends Error { readonly names: string[]; constructor(names: string[]) { super('Which one?'); this.names = names } }
/** of an indicator that is not on the chart: the lengths the Terminal opens it with, but for those the question names. Whose trades and which market stay as they were written */
export const asOpened = (i: Entry, c: Cond, set: readonly string[], words: string): Params | undefined => { const d = Object.fromEntries(Object.entries(kept(i.id, defaultsOf(i.id))).filter(([, v]) => typeof v === 'number')), not = namedKeys(i, c, set, d, words); for (const k of not) delete d[k]; return Object.keys(d).length ? d : undefined };
/** The settings an indicator has on the chart, but for those the question names; none where it is not there */
export function asOn(i: Entry, c: Cond, set: readonly string[], shown: readonly OnChart[], q: string, words: string): Params | undefined {
  const all = shown.filter(x => x.id === i.id); if (!all.length || (i.f.find(f => f.k === c.f) as { two?: 1 } | undefined)?.two) return undefined; const of = (x: OnChart) => { const p = kept(i.id, x.params), not = namedKeys(i, c, set, p, words); return { p, not } };
  if (all.length === 1) { const { p, not } = of(all[0]); for (const k of not) delete p[k]; return p }
  const plain = (x: string) => ` ${x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `, names = all.map(x => nameOf(i, { ...defaultsOf(i.id), ...x.params })), hit = names.map((n, k) => ({ n, k })).filter(({ n }) => plain(q).includes(plain(n))).sort((a, b) => b.n.length - a.n.length)[0]; if (hit) return kept(i.id, all[hit.k].params);
  const fit = all.map(of).filter(x => !x.not.size); if (fit.length === 1) return fit[0].p; if (!fit.length) return undefined /* the question names a setting neither has */; throw new WhichOne([...new Set(names)]);
}

/* ---- the words of a question ---- */
export interface Term { w: string; as: string[]; k: 'clear' | 'pick' | 'near' | 'shown' | 'list' | 'none'; s?: 'x' | 'p'; i?: string[]; c?: string[]; m: string; en?: string; no?: string }
export const TERMS_ALL = (TERMS as unknown as { words: Term[] }).words, READS = (TERMS as unknown as { reads: Record<string, string> }).reads;
const plain = (x: string) => ` ${x.toLowerCase().replace(/[^\p{L}\p{N}%&]+/gu, ' ').trim()} `, BY = TERMS_ALL.flatMap(t => t.as.map(a => [` ${a} `, t] as const)).sort((a, b) => b[0].length - a[0].length);
const ALIAS = new Set<string>(BY.map(([a]) => a));
/** the traders' words a question holds, the longest first, none inside another; the code of a stock is none ("CUAN") */
export function termsIn(q: string, isStock: (t: string) => boolean): Term[] {
  let w = plain(/[a-z]/.test(q) ? q.replace(/\b[A-Z]{4}\b/g, t => isStock(t) ? ' ; ' : t) : q).replace(/ /g, '  ') /* two words side by side share no space */; const out: Term[] = []; w = ` ${w.trim().split(/\s+/).join(' ')} `;
  for (const [a, t] of BY) if (w.includes(a)) { w = w.replaceAll(a, ' ; '); if (!out.includes(t)) out.push(t) } return out;
}
export interface Item { id: string; f?: string; pick?: string; /** its side: the high one, the low one, or as the question says */ side: 1 | -1 | 0; /** a signal of its own; a turn; the word means its other side */ sig?: 1; turn?: 1; other?: 1 }
/** one of a word's indicators, as terms.json writes it. Of a coin's contract the figure is part of the id ("DV05.long") */
export function itemOf(x: string): Item { const m = /^([A-Za-z_0-9]+)(?:\.([a-z_0-9]+))?(?:=([a-z_]+))?([!~^]?)([+-]?)$/.exec(x); if (!m) throw new Error(`terms.json: ${x}`); const [, i, f, pick, how, side] = m, dv = /^DV\d/.test(i) && f; return { id: dv ? `${i}.${f}` : i, ...(f && !dv ? { f } : {}), ...(pick ? { pick } : {}), side: side === '+' ? 1 : side === '-' ? -1 : 0, ...(how === '!' ? { sig: 1 } : how === '~' ? { turn: 1 } : how === '^' ? { other: 1 } : {}) } }
/** The state of one of them, by what the word itself names and what the question says of it; null where it has no such side */
export function stateFor(t: Term, x: Item, said: State | null): State | 'on' | null {
  if (x.sig) return said && !t.s && (isLow(said) || ['normal', 'rising', 'highest', 'back_to_normal'].includes(said)) ? null : 'on'; if (x.turn) return x.side > 0 ? 'turns_up' : x.side < 0 ? 'turns_down' : 'turns';
  const s = said ?? (t.s === 'p' ? 'positive' : 'extreme'); if (!x.side) return x.other ? mirror(s) : s; const up = x.side > 0, far = !!said && isFar(said) || t.s === 'x' && (!said || said === 'positive' || said === 'negative'); return isTurn(s) || s === 'normal' || s === 'back_to_normal' ? s : s === 'rising' || s === 'falling' ? s : s === 'highest' || s === 'lowest' ? up ? 'highest' : 'lowest' : far ? up ? 'extreme_high' : 'extreme_low' : up ? 'positive' : 'negative';
}
/** What the model is told of them, right before the question */
export function toldTerms(ts: readonly Term[], coin = false): string {
  const say = (t: Term): string => { const xs = (coin ? t.c : t.i)?.map(itemOf) ?? [], x = xs[0], q = `"${t.w}"`; if (t.k === 'list') return ''; if (!x) return t.k === 'none' ? `${q}: there is no figure of it; where the question asks to mark it, answer "cannot" with it in missing` : ''; const s = t.s || x.sig || x.turn ? stateFor(t, x, null) : null;
    return `${q}: i "${x.id}"${x.f && s !== 'on' ? `, f "${x.f}"` : ''}${s ? s === 'on' ? `, f "${x.f ?? 's1'}"${x.pick ? `, pick "${x.pick}"` : ''}, op "is"` : `, op "${s}"` : ''}${t.k === 'pick' || t.k === 'near' || t.k === 'shown' ? ' (the program offers its other readings)' : ''}` }, xs = ts.map(say).filter(Boolean).slice(0, 8); return xs.length ? `[Traders' words in the question: ${xs.join('; ')}. An indicator the question names itself goes before these.]\n` : '';
}
/** the name of an indicator stands in the question itself */
export const namesIt = (q: string, i: Entry): boolean => { const w = plain(q); return [i.n, i.h, i.s ?? '', ...(i.y ?? []), String(flowOf.get(i.id)?.name ?? '').split(' · ').pop()!, i.n.replace(/ \(.*$/, '')].some(y => y.length > 2 && (plain(y).trim().includes(' ') || /^[A-Z%]/.test(y)) && !ALIAS.has(plain(y)) /* "Smart money" is a word of traders, whichever indicator lists it to be found by */ && w.includes(plain(y))) };
/** a state as it was written, or as a number at its middle says it; null where the question asks for a number of its own */
export const saidState = (c: Pick<Cond, 'op' | 'v' | 'st'>): State | null => c.st ?? (c.op === 'in' || c.op === 'is' ? 'positive' : (c.v ?? 0) === 0 ? c.op === 'gt' || c.op === 'ab' ? 'positive' : c.op === 'lt' || c.op === 'be' ? 'negative' : c.op === 'xu' ? 'turns_up' : c.op === 'xd' ? 'turns_down' : null : null);

/* ---- the indicators a word may mean ---- */
/** a word of the question, and which of its indicators was taken: none yet, where the person picks. `at`: the condition it stands in */
export interface Meant { w: string; at: number; i?: string; near?: 1; /** what the question said of it */ st?: State }
export const termOf = (w: unknown): Term | undefined => TERMS_ALL.find(t => t.w === w);
/** The conditions a word can stand for, each with the settings its indicator has on the chart. `read`: whether this chart can tell it */
export function optionsOf<C extends Cond>(t: Term, said: State | null, base: C, get: (id: string) => Entry | undefined, shown: readonly OnChart[], coin: boolean, read: (c: C) => boolean): { x: Item; i: Entry; c: C; on: boolean }[] {
  const out: { x: Item; i: Entry; c: C; on: boolean }[] = [], here = (id: string) => shown.some(x => x.id === id.split('.')[0]); for (const x of ((coin ? t.c : t.i) ?? []).map(itemOf)) {
    const i = get(x.id), st = stateFor(t, x, said); if (!i || !st) continue; const f = i.f.find(y => y.k === (x.f ?? (st === 'on' ? i.f.find(y => y.kind === 'signal')?.k : (i.f.find(y => y.kind === 'number') ?? i.f[0]).k))); if (!f) continue;
    const c0 = { id: base.id, i: i.id, f: f.k, op: f.kind === 'signal' ? 'in' : f.kind === 'line' ? 'ab' : 'gt', v: f.kind === 'number' ? 0 : null, v2: null, n: 1, p: Object.fromEntries(i.p.map(q => [q.k, q.d])), sh: 0, br: '', two: 0, pick: x.pick ?? (f as { pick?: { v: string }[] }).pick?.[0].v ?? '', tf: DAY, ...(base.w ? { w: base.w } : {}), ...(base.times ? { times: base.times } : {}), ...(st === 'on' ? {} : { st }) } as unknown as C;
    const own = shown.find(y => y.id === i.id), as = own ? kept(i.id, own.params) : coin ? undefined : asOpened(i, c0, [], ''), c = as && Object.keys(as).length ? { ...c0, as } : c0; if (read(c)) out.push({ x, i, c, on: here(i.id) }) }
  return t.k !== 'shown' ? out : out.some(o => o.on) ? out.filter(o => o.on) : out.slice(0, 5);
}
/** The word that stands for the indicator the model wrote: a name in the question itself goes before it, and a word that has one plain meaning before one that has several */
export const meantBy = (ts: readonly Term[], id: string, coin: boolean): Term | undefined => { const xs = ts.filter(t => t.k !== 'list' && t.k !== 'none' && (coin ? t.c : t.i)?.some(x => itemOf(x).id === id)); return xs.find(t => t.k === 'clear' && !t.s) ?? xs.find(t => t.k === 'pick' && !t.s) ?? xs[0] };

/* ---- what the model is told, and wrote ---- */
/** the rule of the states, beside a question over a chart: how one is written, right and wrong */
export const STATE_RULE = 'In "days" and "test" op may be a state, v and v2 null, where the question gives no number: extreme (past its limits on either side: "ekstrem", "tidak biasa"), extreme_high, extreme_low ("sangat negatif", "oversold"), normal, positive ("masuk"), negative ("keluar"), rising, falling, turns, turns_up, turns_down, back_to_normal ("reda"), highest, lowest (of 120 candles). Right: {"i":"I13","f":"n1","op":"extreme_low","v":null} for "RSI oversold"; wrong: a number the question does not say. A number it says stays one; "2 standar deviasi" is past "sd", v 2.';
/** A band of its own past, over a chart: "di luar 2 standar deviasi" is a state with a band by its number. Null where it is held against that past in another way ("3 kali rata-ratanya") */
export function pastState(i: Entry, c: SaidCond): { st: State; lim: Lim } | null {
  const w = String(c.past ?? '').toLowerCase(), s: State | null = c.op === 'above' ? 'extreme_high' : c.op === 'below' ? 'extreme_low' : c.op === 'outside' ? 'extreme' : null, v = Math.abs(c.v ?? 0); if (!s || c.by) return null; const n = (i.f.find(f => f.k === c.f) as { past?: Record<string, [unknown, number]> } | undefined)?.past;
  return w === 'sd' && v ? { st: s, lim: { kind: 'sd', k: v } } : w === 'percentile' && s !== 'extreme' && v > 0 && v < 100 ? { st: s, lim: { kind: 'pctl', q: s === 'extreme_low' ? 100 - v : v, ...(n?.pct ? { n: n.pct[1] } : {}) } } : w === 'average' && s !== 'extreme' ? { st: s, lim: { kind: 'avg', ...(n?.avg ? { n: n.avg[1] } : {}) } } : null;
}
/** The states that a form writes, with a plain condition in their place that every reader knows, and what they are kept as beside it */
export function stateOf(i: Entry, c: SaidCond): { c: SaidCond; st?: State; lim?: Lim } {
  const own = isState(c.op) && !((c.op === 'highest' || c.op === 'lowest') && c.v) /* "10 terendah" is a place among stocks */ ? { st: c.op } : c.past && String(c.past).toLowerCase() !== 'null' ? pastState(i, c) : null; if (!own) return { c }; let f = i.f.find(x => x.k === c.f) as (Ind['f'][number] & { two?: 1; pick?: { v: string }[] }) | undefined; if (!f || f.two) f = i.f.find(x => x.kind === 'number') ?? i.f[0];
  return { ...own, c: { ...c, f: f!.k, op: f!.kind === 'signal' ? 'is' : 'above', v: f!.kind === 'number' ? 0 : null, v2: null, past: null, by: null, second: null, pick: f!.pick ? f!.pick.find(y => y.v === c.pick)?.v ?? f!.pick[0].v : null, change: 0 } };
}
/** A state asked of a list of stocks, a table or a test of the market, which the table knows by numbers alone: the same said with the indicator's own levels, or with its usual band. Refused where it has neither */
export function plainState(i: Entry, c: SaidCond, at: string): SaidCond {
  const s = c.op as State; if (!isState(s) || s === 'highest' || s === 'lowest') return c; const f = (i.f.find(x => x.k === c.f) ?? i.f[0]) as Ind['f'][number] & { past?: object; ch?: number; two?: 1 }, num = f.kind === 'number', L = limitsOf(i, defaultsOf(i.id), () => undefined), has = num && !L.sign && (L.lo !== undefined || L.hi !== undefined), out = (op: string, v: number | null = null, v2: number | null = null, more: Partial<SaidCond> = {}): SaidCond => ({ ...c, f: f.k, op, v, v2, ...more }), mid = L.mid ?? 0;
  const none = (): never => { throw new Refused(`${at}op`, `op is "${s}", and ${i.n} has no such state for a list of stocks. Write it with a number: right {"op":"below","v":30}${(f.past as { sd?: 1 } | undefined)?.sd ? ', or {"op":"above","v":1,"past":"sd"} for unusually high' : ''}; wrong {"op":"${s}"}.`) }, sd = (op: string) => (f.past as { sd?: 1 } | undefined)?.sd ? out(op, 1, null, { past: 'sd' }) : none();
  if (f.kind === 'signal') return s === 'extreme' || s === 'extreme_high' || s === 'positive' ? out('is') : isTurn(s) && s !== 'turns' && TURN[i.id] ? { ...out('is'), f: TURN[i.id][s === 'turns_up' ? 0 : 1] } : none(); if (f.kind === 'line') return s === 'positive' || s === 'extreme_high' ? out('above') : s === 'negative' || s === 'extreme_low' ? out('below') : s === 'turns_up' ? out('crosses_above') : s === 'turns_down' ? out('crosses_below') : none();
  switch (s) { case 'extreme': return !has ? sd('outside') : L.lo === undefined ? out('above', L.hi!) : L.hi === undefined ? out('below', L.lo) : out('outside', L.lo, L.hi); case 'extreme_high': return has && L.hi !== undefined ? out('above', L.hi) : sd('above'); case 'extreme_low': return has && L.lo !== undefined ? out('below', L.lo) : sd('below'); case 'normal': return has && L.lo !== undefined && L.hi !== undefined ? out('between', L.lo, L.hi) : none();
    case 'positive': return out('above', mid); case 'negative': return out('below', mid); case 'rising': return f.ch ? out('above', 0, null, { change: 5 }) : none(); case 'falling': return f.ch ? out('below', 0, null, { change: 5 }) : none(); case 'turns_up': return out('crosses_above', mid); case 'turns_down': return out('crosses_below', mid); default: return none() }
}
/** a word as an earlier answer has it, held to what it can be */
export function meantOf(x: any): Meant | undefined { const t = x && typeof x === 'object' && termOf(x.w); return !t ? undefined : { w: t.w, at: Number.isInteger(x.at) && x.at >= 0 && x.at < 20 ? x.at : 0, ...(typeof x.i === 'string' && x.i.length <= 20 ? { i: x.i } : {}), ...(x.near ? { near: 1 as const } : {}), ...(isState(x.st) ? { st: x.st } : {}) } }
/** the settings of a marked condition as the chart has them now, but for those that were its question's own (the button Update) */
export function refitted(i: Entry, c: Cond, shown: readonly OnChart[]): Cond {
  if (!shown.some(x => x.id === i.id)) return c; const { as: was, ...bare } = c, mine = new Set<string>(); let now: Params | undefined; try { now = asOn(i, bare as Cond, [], shown, '', '') } catch (e) { if (e instanceof WhichOne) return c; throw e } if (!now) return c;
  if (was) for (const k of Object.keys(known(i.id, now))) if (was[k] === undefined) mine.add(k); for (const [k, v] of Object.entries(c.x ?? {})) for (const y of Object.keys((i.p.find(q => q.k === k)?.o[0] as { s: Params } | undefined)?.s ?? {})) if (v !== undefined) mine.add(y); for (const k of mine) delete now[k]; return { ...bare, as: now } as Cond;
}
/** What can be asked next of a state without the model: the other side, the furthest alone, and the other indicators its word may mean */
export function nextStates(i: Entry, c: Pick<Cond, 'st' | 'lim' | 'f' | 'p' | 'x' | 'br' | 'as'>, r: Read1): { id: string; en: string; c: Partial<Cond> }[] {
  const s = c.st!, R = r.row, out: { id: string; en: string; c: Partial<Cond> }[] = [], ref = R.ref, k = ref?.kind === 'sd' ? ref.k ?? 1 : 0, flow = !!r.st.flow, say = (x: State): [string, string] => { const up = !isLow(x), far = isFar(x), L = up ? R.hi : R.lo; return far && L !== undefined ? [`Kalau di ${up ? 'atas' : 'bawah'} ${N(L)}?`, `And ${up ? 'above' : 'below'} ${N(L)}?`] : far ? flow ? [`Kalau sangat ${up ? 'positif' : 'negatif'}?`, `And very ${up ? 'positive' : 'negative'}?`] : [`Kalau jauh di ${up ? 'atas' : 'bawah'} biasanya?`, `And far ${up ? 'above' : 'below'} usual?`] : [`Kalau ${({ positive: 'positif', negative: 'negatif', rising: 'naik', falling: 'turun', turns_up: 'berbalik naik', turns_down: 'berbalik turun', highest: 'tertinggi', lowest: 'terendah' } as Record<string, string>)[x]}?`, `And when it is ${({ positive: 'positive', negative: 'negative', rising: 'rising', falling: 'falling', turns_up: 'turning up', turns_down: 'turning down', highest: 'at its highest', lowest: 'at its lowest' } as Record<string, string>)[x]}?`] };
  if (r.st.plain) return out; if (isFar(s) && k && k < 2) out.push({ id: 'Hanya yang paling ekstrem', en: 'Only the most extreme', c: { lim: { kind: 'sd', n: ref!.n, k: k * 2 } } }); const other: State = s === 'extreme' ? 'extreme_low' : mirror(s); if (other !== s && !(isFar(other) && (R.lo !== undefined || R.hi !== undefined) && (isLow(other) ? R.lo : R.hi) === undefined)) { const [id, en] = s === 'extreme' ? flow ? ['Sisi jual saja', 'The selling side alone'] : ['Sisi bawah saja', 'The low side alone'] : say(other); out.push({ id, en, c: { st: other } }) }
  return out;
}
/** the name of an indicator without its settings, for a button and a list */
export const shortName = (i: Entry): string => nameOf(i, {}).replace(/ Net$/, '');
