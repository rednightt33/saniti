/* Topics (UD1008, the user 2026-12-29: "kalau ada pertanyaan ambigu fallback ke sini. Trend misalkan [...] AI akan melihat kalau tren indikatornya ini. Barulah dikeluarin semua value yang relevan"): a word that names a side of a
   stock and no figure, "trend", "momentum", is read from a few figures of different kinds that belong to it, always the same ones, and told with all of them. What each topic is made of stands in ../topics.json and nowhere else; the
   model names the topic, and this works it out. A topic either shows (every stock asked about keeps its place) or picks (`is`: the readings wanted).

   Three ways to read one. "count": each figure is a sign for or against, and all, most or neither of them agree; "first": the first reading whose limits hold, the one without limits where none does; "tally": how many signs there are.
   A stock without one of the figures a reading needs has none: it is said, not guessed. */
/* imported, not read from beside this file: where the code is bundled into one file, there is nothing beside it (M1589) */
import FILE from '../topics.json' with { type: 'json' };
import { DAY, type Catalog } from './keys.ts';
import { MINUS, int, num, rp } from '../../edge-bff/shared/fmt.ts';
import { spoken } from '../../edge-bff/ai_screener/src/table-words.ts';
import { gapT, stopped, tornOf, tornT } from './idle.ts';
import type { Cond, Screener } from './screen.ts';

export const MAX_TOPICS = 3;
/** The way back (the user 2026-12-29: "siapkan jalur fallback"): SCREENER_TABLE_TOPICS=false, read once at the start (server.ts). Off, no model and no caller is told of topics, and a request that holds one is refused with the way out */
export const topicsAre = { on: true };
/** what a request holds of a topic: its id and the readings that are wanted; without them it is shown */
export interface TopicPick { t: string; is?: string[] }
type Limit = [fig: number, op: '>' | '<' | '=', v?: number | string];
/** a reading: its name, the same in Indonesian, its colour (2 to -2: for and against; 0: neither), its limits */
type Level = [n: string, id: string, tone: number, when?: Limit[]];
interface Fig { h: string; s: string; i?: string; f?: string; set?: Record<string, string>; /** any event of a part of the catalog whose text says so */ any?: [sub: string, how: string]; within?: number; states?: Record<string, [string, number]>; sides?: [string, string]; /** the event is a number past a limit */ on?: ['<' | '>', number];
  u?: string; d?: number; up?: number; down?: number; /** coloured by its sign, no sign of the reading */ tone?: 1; /** never told with a plus */ plain?: 1; words?: [number | null, string][]; /** of those kept beside another topic, and on a phone */ small?: 1; hide?: 1; card: [string, string]; /** what the sentence about one stock says of it, in English and in Indonesian: for and against, or the one that is always so */ tell?: [string[], string[]]; far?: [number, string] }
export interface Topic { n: string; id: string; words: string; rule: 'count' | 'first' | 'tally'; levels: Level[]; /** how many of the best readings "bagus" means */ good: number; sides?: [string, string, string, string]; say: string; /** what the figures of the sentence are of, where they begin with a number */ lead?: [string, string]; order: [number, 'high' | 'low', 'turn'?]; under?: number; figs: Fig[]; tell: string; /** what lies to the left and to the right of its bars, where neither its signs nor its readings say it */ ends?: [string, string]; /** its chip reads "Trend is up", not "Breakout: broke out" */ is?: 1 }
const { note: _, ...ALL } = FILE;
export const TOPICS = ALL as unknown as Record<string, Topic>;

/* ---- a topic's figures as conditions of the catalog ---- */
interface Made1 { fig: Fig; name: string; /** the conditions it is read by: a number's one, one for each state, one for each event of a part */ cs: Cond[]; keys: string[]; /** the event of a number */ on?: Cond; needed: boolean }
export type Topics = Map<string, Made1[]>;
/** Every figure of every topic as the Screener asks for it. A name the catalog does not have ends the start: the file is the program's own (tests/topics.test.ts) */
export function made(cat: Pick<Catalog, 'indicators'>): Topics {
  const by = new Map(cat.indicators.map(i => [i.id, i as any]));
  return new Map(Object.entries(TOPICS).map(([t, T]) => [t, T.figs.map((fig, k): Made1 => {
    const no = (m: string): never => { throw new Error(`topics.json, ${t}.figs[${k}]: ${m}`) }, cond = (id: string, f0: string | undefined, x: Partial<Cond>): Cond => { const i = by.get(id) ?? no(`no indicator ${id}`), f = i.f.find((y: any) => y.k === (f0 ?? i.f[0].k)) ?? no(`${id} has no filter ${f0}`), p: Record<string, number> = Object.fromEntries(i.p.map((q: any) => [q.k, q.d]));
      for (const [key, w] of Object.entries(fig.set ?? {})) { const n = i.p.find((q: any) => q.k === key)?.o.findIndex((o: any) => o.t === w) ?? -1; if (n < 0) no(`${id} has no ${key}=${w}`); p[key] = n } if (x.pick && !f.pick?.some((y: any) => y.v === x.pick)) no(`${id} ${f.k} has no pick ${x.pick}`); if ((x.op === 'in') !== (f.kind === 'signal') || (x.op === 'ab') !== (f.kind === 'line')) no(`${id} ${f.k} is a ${f.kind}`);
      return { id: '', i: id, f: f.k, op: 'gt', v: null, v2: null, n: 1, p, sh: 0, br: '', two: 0, pick: '', tf: DAY, ...x } };
    const events = fig.any ? cat.indicators.filter((i: any) => i.sub === fig.any![0] && i.how.includes(fig.any![1])).map(i => i.id) : []; if (fig.any && !events.length) no(`nothing of ${fig.any.join(', ')}`);
    const cs = fig.any ? events.map(id => cond(id, undefined, { op: 'in', n: fig.within ?? 1 })) : fig.states ? Object.keys(fig.states).map(pick => cond(fig.i!, fig.f, { op: 'in', pick })) : fig.sides ? [cond(fig.i!, fig.f, { op: 'ab' })] : by.get(fig.i!)?.f.find((y: any) => y.k === fig.f)?.kind === 'signal' ? [cond(fig.i!, fig.f, { op: 'in', n: fig.within ?? 1 })] : [cond(fig.i!, fig.f, { v: 0 })];
    return { fig, name: by.get(cs[0].i).n, cs, keys: fig.any ? events.map(id => by.get(id).n) : Object.keys(fig.states ?? {}), ...(fig.on ? { on: cond(fig.i!, fig.f, { op: fig.on[0] === '<' ? 'lt' : 'gt', v: fig.on[1], ...(fig.within ? { w: fig.within } : {}) }) } : {}), needed: T.rule === 'tally' || (T.rule === 'count' ? isSign(fig) : T.levels.some(l => l[3]?.some(w => w[0] === k))) };
  })]));
}
const isSign = (f: Fig) => f.up !== undefined || !!f.sides || !!f.states;
/** the conditions a request's topics are read by: what has to be true of a stock for its answer to be (screen.ts `untrue`) */
export const condsOf = (T: Topics, xs: readonly TopicPick[] = []): Cond[] => xs.flatMap(x => T.get(x.t)!.filter(m => m.needed).flatMap(m => m.cs));

/* ---- read for every stock ---- */
interface Seen { m: Made1; v: Float64Array; /** the state, or the event of a part, by its place in `keys`; -1: none */ at: Int8Array; ok: Uint8Array; ago: Int8Array }
/** for (1), against (-1) or neither */
const signOf = (x: Seen, k: number): number => { const f = x.m.fig; return f.states ? x.at[k] < 0 ? 0 : Math.sign(f.states[x.m.keys[x.at[k]]][1]) : f.sides ? Math.sign(x.v[k]) /* how far apart the two lines are; on one another they say nothing */ : f.up === undefined ? 0 : x.v[k] > f.up ? 1 : x.v[k] < f.down! ? -1 : 0 };
export interface Reading { t: string; T: Topic; is?: string[]; /** of each stock the place of its reading, best first; -1: a figure it needs is not there */ level: Int8Array; pass: Uint8Array; seen: (Seen | null)[]; up: Uint8Array; down: Uint8Array }
export function readings(S: Screener, made: Topics, xs: readonly TopicPick[]): Reading[] {
  const N = S.n; return xs.map(({ t, is }): Reading => {
    const T = TOPICS[t], seen = made.get(t)!.map((m): Seen | null => { if (!m.needed && !S.has(m.cs[0].i)) return null; const v = new Float64Array(N).fill(NaN), at = new Int8Array(N).fill(-1), ok = new Uint8Array(N), ago = new Int8Array(N).fill(-1);
      m.cs.forEach((c, j) => { if (!S.has(c.i)) return; const x = S.column(c); for (let k = 0; k < N; k++) { if (Number.isNaN(x.v[k])) continue; if (Number.isNaN(v[k])) v[k] = x.v[k]; if (!x.ok[k] || !m.fig.any && !m.fig.states && !m.fig.sides && c.op !== 'in') continue; const d = x.ago[k] < 0 ? 0 : x.ago[k]; if (at[k] < 0 || d < ago[k]) { at[k] = j; ago[k] = d } ok[k] = 1 } });
      if (m.on) { const x = S.column(m.on); for (let k = 0; k < N; k++) ok[k] = x.ok[k] } return { m, v, at, ok, ago } });
    const level = new Int8Array(N).fill(-1), up = new Uint8Array(N), down = new Uint8Array(N), n = T.levels.length, own = seen.filter((x): x is Seen => !!x?.m.needed), holds = ([j, op, w]: Limit, k: number): boolean | undefined => { const x = seen[j]!, f = x.m.fig; if (Number.isNaN(x.v[k])) return undefined; return op === '=' ? f.states ? x.at[k] >= 0 && x.m.keys[x.at[k]] === w : !!x.ok[k] : op === '>' ? x.v[k] > (w as number) : x.v[k] < (w as number) };
    for (let k = 0; k < N; k++) {
      if (T.rule === 'first') { let lost = false; const j = T.levels.findIndex(l => { if (!l[3]) return false; const xs = l[3].map(w => holds(w, k)); if (xs.includes(undefined) && !xs.includes(false)) lost = true; return xs.every(x => x === true) }); level[k] = j >= 0 ? j : lost ? -1 : T.levels.findIndex(l => !l[3]); continue }
      if (own.some(x => Number.isNaN(x.v[k]))) continue; if (T.rule === 'tally') { for (const x of own) up[k] += x.ok[k]; level[k] = n - 1 - up[k]; continue }
      for (const x of own) { const y = signOf(x, k); if (y > 0) up[k]++; else if (y < 0) down[k]++ } const all = own.length; level[k] = up[k] === all ? 0 : down[k] === all ? n - 1 : up[k] > all / 2 ? 1 : down[k] > all / 2 ? n - 2 : n >> 1 }
    const want = is && new Set(is.map(w => T.levels.findIndex(l => l[0] === w))); return { t, T, ...(is ? { is } : {}), level, pass: want ? Uint8Array.from(level, x => +want.has(x)) : new Uint8Array(N).fill(1), seen, up, down } });
}
/** the order of an answer that ranks by nothing else: the best reading first, then by the topic's own figure. Of readings from the lower half alone ("yang liar", "yang sepi") the figure is taken from its other end */
export function inOrder(r: Reading): (a: number, b: number) => number {
  const [j, dir, turn] = r.T.order, v = r.seen[j]?.v, half = (r.T.levels.length - 1) / 2, low = !!turn && !!r.is && r.is.every(w => r.T.levels.findIndex(l => l[0] === w) > half), s = (dir === 'high') !== low ? -1 : 1, place = (k: number) => r.level[k] < 0 ? 99 : r.level[k];
  return (a, b) => place(a) - place(b) || (v ? (Number.isNaN(v[a]) ? 1 : 0) - (Number.isNaN(v[b]) ? 1 : 0) || (v[a] - v[b]) * s : 0) || 0;
}

/* ---- as an answer shows it ---- */
/** a cell as it is written: the words, a line under them, its colour (2 to -2) and what a head sorts it by */
export type TopicCell = [text: string, sub: string, tone: number, by: number | null];
export interface TopicCol { h: string; s: string; /** a reading */ r?: 1; /** kept in a narrow table */ b?: 1 }
/** one figure of the one stock asked about: its name, what it says, the figure, its word and colour */
export type TopicLine = [name: string, says: string, text: string, word: string, tone: number, bar?: Bar];
/** a figure on its own scale, in % of the scale's length: from where to where it reaches, its colour, the line it is counted from, and the parts from where on it makes a reading */
export interface Bar { a: number; b: number; t: number; z?: number; in?: [from: number, to: number, tone: number][] }
/** changes smaller than this do not fill a scale of their own: 2 days in a row is short */
const LEAST: Record<string, number> = { '%': 10, ' pts': 10, days: 10 };
/** The bar of each figure of a topic for one stock (the user 2026-12-29, "B"). Nothing of it is written down for a figure: the line it is counted from and the length of its scale come from what the topic says of it, its limits, its signs and its unit, and figures of one unit share one scale. A figure that says of neither (a rank, a usual move, an event) has none */
export function barsOf(r: Reading, k: number): (Bar | undefined)[] {
  const limits = r.seen.map((_, j) => r.T.levels.flatMap(l => (l[3] ?? []).filter(w => w[0] === j && typeof w[2] === 'number').map(w => ({ op: w[1], v: w[2] as number, tone: Math.sign(l[2]) })))), two = (f: Fig, j: number) => f.up === 0 || !!f.tone || limits[j].length > 0, wide = (u: string) => Math.max(LEAST[u] ?? 0, ...r.seen.flatMap((x, j) => x && x.m.fig.u === u && !x.m.fig.plain && two(x.m.fig, j) ? [Math.abs(x.v[k]) * 1.1 || 0, ...limits[j].map(l => Math.abs(l.v) * 2)] : []));
  return r.seen.map((x, j) => { if (!x) return undefined; const f = x.m.fig, v = x.v[k], tone = x.m.needed ? signOf(x, k) : cellOf(x, k)[2]; if (f.any || f.on) return undefined;
    if (f.states || f.sides) { const s = f.states ? signOf(x, k) : Math.sign(v); return Number.isNaN(v) && !f.states || f.states && x.at[k] < 0 ? undefined : { a: s < 0 ? 0 : 50, b: s > 0 ? 100 : 50, t: s, z: 50 } } if (x.m.cs[0].op === 'in' || Number.isNaN(v) || f.plain) return undefined;
    const marks = [...limits[j].map(l => l.v), ...(f.words ?? []).flatMap(w => w[0] === null ? [] : [w[0]])], [lo, hi, from] = f.u === '×' ? [0, 2, 1] : f.u ? two(f, j) ? (m => [-m, m, 0])(wide(f.u)) : [0, 0, 0] : marks.length ? [0, Math.max(...marks) > 50 ? 100 : 2 * Math.max(...marks), f.up ?? 0] : [0, 0, 0]; if (hi <= lo) return undefined;
    const at = (y: number) => Number(((Math.max(lo, Math.min(hi, y)) - lo) / (hi - lo) * 100).toFixed(1)), parts = limits[j].map((l): [number, number, number] => l.op === '>' ? [at(l.v), l.v < from ? at(from) : 100, l.tone] : [l.v > from ? at(from) : 0, at(l.v), l.tone]).filter(p => p[1] > p[0]); return { a: Math.min(at(v), at(from)), b: Math.max(at(v), at(from)), t: tone, ...(from > lo ? { z: at(from) } : {}), ...(parts.length ? { in: parts } : {}) } });
}
/** the words over the two ends of a topic's bars */
const endsOf = (T: Topic): [string, string] => T.ends ?? (T.sides ? [capital(T.sides[2]), capital(T.sides[0])] : [T.levels.at(-1)![0], T.levels[0][0]]);
export interface TopicTold { cols: TopicCol[]; tell: string; /** a figure so far out that it is said */ far?: string; says: { id: string; en: string }; next: { id: string[]; en: string[] }; /** how many were looked through */ of: number; card?: { heads: [string, string, number][]; lines: TopicLine[]; /** over the bars, where they are of one topic */ ends?: [string, string] } }
const dash: TopicCell = ['—', '', 0, null], capital = (t: string) => t && t[0].toUpperCase() + t.slice(1), days = (n: number, id = false) => id ? `${int(n)} hari` : `${int(n)} ${n === 1 ? 'day' : 'days'}`, when = (d: number) => d < 1 ? 'today' : `${days(d)} ago`;
/** a number in the unit of its figure; one that would be rounded to nothing keeps another place, for its side counts */
function written(f: Fig, v: number, bare = false): string {
  const a = Math.abs(v), s = bare ? '' : v < 0 ? MINUS : v > 0 && (f.u === '%' || f.u === ' pts') && !f.plain ? '+' : ''; if (f.u === 'Rp B') return bare ? rp(a * 1e9) : rp(v * 1e9); if (f.u === 'days') return bare ? days(a) : `${s}${int(a)}`;
  const d = f.d ?? (f.u === '×' ? 2 : 1), t = num(a, a && !Number(a.toFixed(d)) ? d + 1 : d); return `${/[1-9]/.test(t) ? s : ''}${t}${f.u ?? ''}`;
}
const wordOf = (f: Fig, v: number): string => { const r = Number(v.toFixed(f.d ?? 1)); return f.words?.find(([x]) => x === null || r >= x)?.[1] ?? '' };
function cellOf(x: Seen | null, k: number): TopicCell {
  if (!x) return dash; const f = x.m.fig, v = x.v[k]; if (Number.isNaN(v)) return ['n/a', '', 0, null];
  if (f.states) { const s = x.at[k] < 0 ? undefined : f.states[x.m.keys[x.at[k]]]; return s ? [s[0], '', Math.sign(s[1]), s[1]] : dash } if (f.sides) return [v ? f.sides[v > 0 ? 0 : 1] : 'The same', '', Math.sign(v), v];
  if (f.any) return x.ok[k] ? [x.m.keys[x.at[k]], when(x.ago[k]), 0, -x.ago[k]] : ['No', '', 0, null]; if (f.on) return [written(f, v), x.ok[k] ? `${f.on[0] === '<' ? 'fell below' : 'rose above'} ${f.on[1]}` : '', 0, v]; if (x.m.cs[0].op === 'in') return x.ok[k] ? [capital(when(x.ago[k])), '', 0, -x.ago[k]] : ['No', '', 0, null];
  return [written(f, v), wordOf(f, v), (f.up === 0 || f.tone) && v ? v > 0 ? 1 : -1 : 0, v];
}
/** "3 of 3 up", "2 of 3 down", "1 up, 1 down": how a reading came about */
const signsOf = (r: Reading, k: number, id = false): string => { if (!r.T.sides) return ''; const [en, i, enD, iD] = r.T.sides, a = r.up[k], b = r.down[k], n = r.seen.filter(x => x?.m.needed).length, [u, d] = id ? [i, iD] : [en, enD], l = r.level[k], of = id ? 'dari' : 'of'; return l < 0 ? '' : l < r.T.levels.length >> 1 ? `${a} ${of} ${n} ${u}` : l > r.T.levels.length >> 1 ? `${b} ${of} ${n} ${d}` : [a && `${a} ${u}`, b && `${b} ${d}`].filter(Boolean).join(', ') };
const beside = (rs: readonly Reading[]): [Reading, number][] => rs.flatMap(r => r.seen.flatMap((x, j) => !x || x.m.fig.hide || rs.length > 1 && !x.m.fig.small ? [] : [[r, j] as [Reading, number]]).slice(0, rs.length > 2 ? 1 : 4));
export function cellsOf(rs: readonly Reading[], k: number): TopicCell[] {
  const cs = beside(rs); return [...rs.map((r): TopicCell => { const l = r.level[k]; if (l < 0) return ['n/a', 'too little data', 0, null]; const u = r.T.under, x = u !== undefined && !cs.some(([q, j]) => q === r && j === u) ? r.seen[u] : null, v = x?.v[k] ?? NaN; return [r.T.levels[l][0], v ? `${days(Math.abs(v))}${Math.abs(v) > 1 ? ' in a row' : ''}` : signsOf(r, k), r.T.levels[l][2], r.T.levels.length - l] }), ...cs.map(([r, j]) => cellOf(r.seen[j], k))];
}
const B = (t: string) => `<b>${t}</b>`, listed = (xs: string[], and: string) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${and} ${xs.at(-1)}`, comma = (t: string) => t.replace(/(\d)\.(\d)/g, '$1,$2');
/** The words of an answer about topics: the sentence in both languages, the columns, what the readings mean, what may be asked next. `rows`: the places of the stocks that match, in their order; `of`: how many were looked through */
export function toldOf(S: Screener, rs: readonly Reading[], rows: readonly number[], o: { one: boolean; same?: boolean; /** other conditions stand beside the topics */ more?: boolean; of: number }): TopicTold {
  const code = (k: number) => S.stock(k).ticker, one = o.one && rows.length === 1 ? rows[0] : -1, cs = beside(rs), n = rows.length, picks = rs.filter(r => r.is), shows = rs.filter(r => !r.is);
  const say = (id: boolean): string => {
    const L = (l: Level) => id ? l[1] : l[0].toLowerCase(), few = (t: string) => t.replace(/^(\d+ tanda) pembalikan$/, '$1'), stocks = (x: number) => id ? `${int(x)} saham` : `${int(x)} ${x === 1 ? 'stock' : 'stocks'}`;
    if (one >= 0) return stopped(code(one), (S.stock(one) as any).last_bar, S.table.file.meta.price, id) + tornT(code(one), tornOf(S, one), S.table.file.meta.price, id) + gapT(code(one), S.gap(one), S.table.file.meta.price, id) + rs.map(r => { const l = r.level[one], T = r.T, name = id ? T.id : T.n; if (l < 0) return id ? `${name} ${B(code(one))} belum bisa dibaca: datanya kurang.` : `${name} of ${B(code(one))} cannot be read yet: too little data.`;
      const facts = r.seen.flatMap(x => { const f = x?.m.fig, v = x?.v[one] ?? NaN; if (!x || !f?.tell || Number.isNaN(v)) return []; const said = f.tell[id ? 1 : 0], event = f.any || f.on || x.m.cs[0].op === 'in' && !f.states, side = event ? x.ok[one] ? 0 : -1 : said.length < 2 ? 0 : signOf(x, one) || -1, t = side < 0 && (event || said.length < 2 || !signOf(x, one)) ? '' : said[side < 0 ? 1 : 0]; return t ? [t.replace('{v}', f.u === 'Rp B' ? spoken(v, f.u, id, false) : id ? comma(written(f, v, true)).replace(/ days?$/, ' hari') : written(f, v, true))] : [] }), why = signsOf(r, one, id), told = facts.length ? ` ${capital([(T.lead && /^\d/.test(facts[0]) ? `${T.lead[id ? 1 : 0]} ` : '') + facts[0], ...facts.slice(1)].join(', '))}.` : '';
      return `${T.rule === 'tally' ? `${name} ${id ? '' : 'of '}${B(`${code(one)}: ${few(L(T.levels[l]))}`)}` : id ? `${name} ${B(`${code(one)} ${L(T.levels[l])}`)}` : `${name} of ${B(`${code(one)}: ${L(T.levels[l])}`)}`}${why ? id ? `: ${why.replace(/^(\d+ dari \d+) /, '$1 tanda ')}` : `, ${why.replace(/^(\d+ of \d+) /, '$1 signs ')}` : ''}.${told}` }).join(' ');
    const wanted = (r: Reading) => { const ls = r.is!.map(w => r.T.levels.find(l => l[0] === w)!), least = ls.at(-1)!; return r.T.rule === 'tally' && ls.length > 1 && ls[0] === r.T.levels[0] ? `${L(least)} ${id ? 'atau lebih' : 'or more'}` : listed(ls.map(L), id ? 'atau' : 'or') }, wants = picks.map(r => r.T.say.replace('{l}', wanted(r))), en = picks.map(r => `${r.T.n.toLowerCase()} ${wanted(r)}`), head = !picks.length ? '' : !n ? !o.same || !o.of ? '' : id ? `Dari ${B(stocks(o.of))} tadi belum ada yang ${listed(wants, 'dan')}.` : `None of the ${B(stocks(o.of))} above: ${listed(en, 'and')}.` : id ? `Ada ${B(stocks(n))} yang ${listed(wants, 'dan')}${o.of > n ? `, dari ${int(o.of)}${o.same ? ' tadi' : o.more ? ' yang memenuhi syarat lainnya' : ' yang dilihat'}` : ''}.` : `${B(stocks(n))}: ${listed(en, 'and')}${o.of > n ? `, of ${int(o.of)}${o.same ? ' above' : o.more ? ' that meet the rest' : ' looked through'}` : ''}.`;
    const spread = (r: Reading, k: number) => { const xs = r.T.levels.map((l, j) => [l, rows.filter(x => r.level[x] === j)] as const).filter(x => x[1].length), none = rows.filter(x => r.level[x] < 0).length, best = xs[0]; return `${id ? `${r.T.id} ${k ? 'mereka' : B(stocks(n)) + (o.same ? ' tadi' : '')}` : `${r.T.n} of ${k ? 'them' : `${o.same ? 'the ' : ''}${B(stocks(n))}${o.same ? ' above' : ''}`}`}: ${xs.map(([l, ks]) => { const j = r.T.levels.indexOf(l); const t = `${int(ks.length)} ${r.T.rule === 'tally' && j < r.T.levels.length - 1 ? id ? 'dengan ' : 'with ' : ''}${few(L(l))}`; return best && ks === best[1] ? `${B(t)}${ks.length < 4 ? ` (${ks.map(code).join(', ')})` : ''}` : t }).join(', ')}${none ? `${xs.length ? ', ' : ''}${none} ${id ? 'belum bisa dibaca' : 'cannot be read yet'}` : ''}.` };
    return [head, ...(n ? shows : []).map((r, k) => spread(r, picks.length ? 1 : k))].filter(Boolean).join(' ');
  };
  const far = rs.flatMap(r => r.seen.flatMap(x => { const f = x?.m.fig.far, xs = f ? rows.filter(k => x!.v[k] > f[0]) : []; if (!f || !xs.length) return []; const many = xs.length > 1, names = xs.length > 4 ? [...xs.slice(0, 3).map(code), `${xs.length - 3} more`] : xs.map(code); return [`${listed(names, 'and')} ${many ? 'are' : 'is'} ${f[1].replace('{their}', many ? 'their' : 'its').replace('{they have}', many ? 'they have' : 'it has')}.`] })).join(' ');
  // what is asked next: the best of what was shown, or the readings beside those picked, and a topic not yet told
  const first = rs[0], best = first.T.levels.slice(0, first.T.good), wider = first.T.levels.slice(first.T.good, first.T.good + 1), other = ['foreign', 'momentum', 'trend', 'volume'].find(t => !rs.some(r => r.t === t))!, O = TOPICS[other], put = (id: boolean): string[] => one >= 0 ? [id ? `${O.id} ${code(one)} gimana?` : `${O.n} of ${code(one)}?`, id ? `${code(one)} muncul di filter mana saja?` : `Which filters is ${code(one)} in?`]
    : n ? [first.is ? wider.length && wider[0][2] > 0 && !first.is.includes(wider[0][0]) ? id ? `${capital(wider[0][1])} juga boleh` : `${wider[0][0]} too` : '' : rows.some(k => first.level[k] < first.T.good) && rows.some(k => first.level[k] >= first.T.good) ? id ? `Yang ${first.T.say.replace('{l}', best[0][1])} saja` : `Only ${first.T.n.toLowerCase()} ${best[0][0].toLowerCase()}` : '', id ? `${O.id} mereka gimana?` : `${O.n} of them?`].filter(Boolean) : [];
  return { cols: [...rs.map((r): TopicCol => ({ h: r.T.n, s: '', r: 1, b: 1 })), ...cs.map(([r, j]): TopicCol => { const f = r.seen[j]!.m.fig; return { h: f.h, s: f.s, ...(rs.length === 1 && f.small ? { b: 1 } : {}) } })], tell: rs.map(r => r.T.tell).join(' '), ...(far ? { far } : {}), says: { id: say(true), en: say(false) }, next: { id: put(true), en: put(false) }, of: o.of,
    ...(one >= 0 ? { card: { heads: rs.flatMap((r): [string, string, number][] => { const l = r.level[one]; return [[r.T.n, l < 0 ? 'n/a' : r.T.levels[l][0], l < 0 ? 0 : r.T.levels[l][2]], ...(rs.length > 1 ? [] : r.seen.flatMap((x): [string, string, number][] => { const w = x && !x.m.needed && x.m.fig.words ? cellOf(x, one)[1] : ''; return w ? [[x!.m.fig.h, w, 0]] : [] }))] }), ...(rs.length === 1 ? { ends: endsOf(rs[0].T) } : {}), lines: rs.flatMap(r => { const bars = barsOf(r, one); return r.seen.flatMap((x, j): TopicLine[] => { if (!x) return []; const f = x.m.fig, [text, sub, tone, by] = cellOf(x, one), sides = r.T.sides, s = !x.m.needed || !sides || by === null ? 0 : signOf(x, one); return [[f.card[0], f.card[1], text, s ? capital(sides![s > 0 ? 0 : 2]) : sub, s ? s * 2 : 0, ...(bars[j] ? [bars[j]] : [])] as TopicLine] }) }) } } : {}) };
}
/** the chips of a request's topics */
export const chipsOf = (xs: readonly TopicPick[]): { k: 'topic'; v: string; text: string; /** shown, nothing is taken off with it */ fix?: 1 }[] => xs.map(({ t, is }) => { const T = TOPICS[t], [a, b] = [is?.[0], is?.at(-1)]; return { k: 'topic', v: t, text: `Topic: ${T.n}${!is ? '' : `${T.is ? ' is' : ':'} ${(T.rule === 'tally' && a !== b && a === T.levels[0][0] ? `${b} or more` : listed([...is], 'or')).toLowerCase()}`}`, ...(is ? {} : { fix: 1 as const }) } });
/** the lines of the dictionary: what a topic is called by, and its readings, those "bagus" means marked with a star */
export const topicLines = (S: Pick<Screener, 'has'>, made: Topics): string[] => Object.entries(TOPICS).filter(([t]) => there(S, made, t)).map(([t, T]) => `${t}: ${T.words} | ${T.levels.map((l, k) => l[0] + (k < T.good ? '*' : '')).join(', ')}`);
/** whether every figure a reading needs is in this table */
export const there = (S: Pick<Screener, 'has'>, made: Topics, t: string): boolean => made.get(t)!.every(m => !m.needed || m.cs.some(c => S.has(c.i)));
