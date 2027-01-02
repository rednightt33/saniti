/* Whose average price it is, and over how long: the settings of the figures of what brokers paid (EXEC UD1175; the user 2027-01-02: "untuk loaders, broker X Y Z or insti inti dan investor type specific bisa? berlaku juga di new screener", "bukan hanya loaders tapi rolling
   vwap, anchored etc"). The catalog's choices of them are kept in the table; what stands here is beside those: the brokers (all, by their type, or named, each with its own clients), the investors, how many of the largest, and any number of days.

   Which indicators they are is read off the catalog itself: those whose setting says whose price it is by the largest buyers or sellers, and that read a price. The Loaders line is one more of them, in no table: it is always worked out when it is asked for (paid.ts). No file is read here, for the page's catalog is made with it too. */
import type { Filter, Ind } from './keys.ts';

/** a type of broker: the word a list of brokers has it by, its name in the publication, and what a person reads (the user's "insti" and "individual"; EDGE's page of brokers calls the second Retail) */
export const TYPES = { inst: ['Institutional-heavy', 'Institutions'], retail: ['Retail-heavy', 'Individual'], mixed: ['Mixed', 'Mixed'], niche: ['Niche', 'Niche'] } as const; type TypeId = keyof typeof TYPES;
export const BROKERS = 'brokers', INVESTOR = 'investor', EVERYONE = '*', /** the most largest ones of a figure, and the most brokers or types named for it */ MOST_TOP = 10, MOST_NAMED = 10, LOADERS = 'FL51';
type Choice = { t: string; s: Record<string, unknown>; b?: 1; /** in no table: worked out when it is asked for */ made?: 1; /** said another way now, and still read where a screen was saved with it */ old?: 1 };
export type Setting = { k: string; l: string; d: number; o: Choice[]; sum?: 1; /** any whole number in place of this one of its choices, from and to (to: as many days as there are) */ any?: [name: string, from: number, to: number] };
/** the setting of whose price it is, of the largest buyers or sellers */
const ranked = (q: Setting): boolean => q.o.some(o => typeof o.s.top === 'number'), spanned = (q: Setting): string | null => ['window', 'anchor_sessions'].find(k => q.o.every(o => typeof o.s[k] === 'number')) ?? null;
/** whether an indicator has them, in the catalog as the program reads it */
export const isPayer = (i: Pick<Ind, 'p'> | undefined): boolean => !!i?.p.some(q => (q as Setting).k === INVESTOR && (q as Setting).sum);
export const investorOf = (): Setting => ({ k: INVESTOR, l: 'Investor', d: 0, sum: 1, o: [{ t: 'All investors', s: {} }, { t: 'Foreign', s: { clients: 'F' } }, { t: 'Domestic', s: { clients: 'D' } }] });
const t2 = (...xs: TypeId[]): Choice => ({ t: xs.map(x => TYPES[x][1]).join(' + '), s: { of: xs.map(x => `@${x}`) } });
const brokersOf = (): Setting => ({ k: BROKERS, l: 'Brokers', d: 0, sum: 1, o: [{ t: 'All brokers', s: {} }, t2('inst'), t2('retail'), t2('inst', 'retail'), t2('mixed'), t2('niche'), { t: 'Choose brokers', s: {}, b: 1 }] });
/** how many of the largest: those of the catalog first, so what was saved by its place goes on as it was */
const TOPS = [1, 3, 5, 10], wordOf = (n: number, side: string): string => `Top ${n}${side ? ` ${side}${n === 1 ? '' : 's'}` : ''}`, sideOf = (rank: unknown): string => rank === 'net_sell' ? 'seller' : rank ? 'buyer' : '';
export const ALL_OF = 'All of them';
function topsOf(q: Setting): Setting {
  const ranks = [...new Set(q.o.filter(o => o.s.scope === 'topn').map(o => o.s.rank))], more = ranks.flatMap(r => TOPS.filter(n => !q.o.some(o => o.s.rank === r && o.s.top === n)).map((n): Choice => ({ t: wordOf(n, sideOf(r)), s: { scope: 'topn', top: n, rank: r }, made: 1 })));
  return { ...q, l: 'Top', any: ['top', 1, MOST_TOP], o: [...q.o.map(o => o.b ? { ...o, old: 1 as const } : o), ...more, ...(ranks.length ? [{ t: ALL_OF, s: { scope: 'all' }, made: 1 as const }] : [])] };
}
/** The Loaders line of the Terminal (its box "Loaders", FL51) as an indicator of stocks: one line of all of them together (the user 2027-01-02: "Satu garis gabungan") */
const LOADERS_IND = { id: LOADERS, n: 'Gap to loaders line', h: 'Gap to loaders line', s: 'Gap to loaders', g: 'Flow', made: 1, desc: 'How far the price is above or below the one line of the loaders: the brokers that bought the most shares on balance, what all of them paid together over the shares they bought',
  f: [{ k: 'n1', l: 'Gap to loaders line', kind: 'number', u: '%', x: 1, ch: 0 }, { k: 'n2', l: 'Loaders line', kind: 'number', u: 'Rp', alone: 1 }] };

/** the catalog with these settings on every indicator of what brokers paid, and the Loaders line beside them */
export const withPayers = <T extends { indicators: any[] }>(cat: T): T => {
  const model = cat.indicators.find(i => i.sub === 'Broker cost' && i.p.some((q: Setting) => q.k === 'window') && i.p.some(ranked)), its = (i: any): boolean => i.sub === 'Broker cost' && i.g === 'Flow' && i.p.some(ranked) && i.p.some((q: Setting) => spanned(q)) && !isPayer(i);
  const one = (i: any): any => { if (!its(i)) return i; const named = i.p.some((q: Setting) => q.o.some(o => o.b)); return { ...i, p: [...(named ? [brokersOf()] : []) /* each day's own largest buyers are picked anew every day: of no brokers by their names */, investorOf(), ...i.p.map((q: Setting) => ranked(q) ? topsOf(q) : spanned(q) ? { ...q, any: [spanned(q)!, 1, Infinity] } : q)] } };
  const indicators = cat.indicators.map(one); if (!model || cat.indicators.some(i => i.id === LOADERS)) return { ...cat, indicators }; const at = cat.indicators.indexOf(model), window = model.p.find((q: Setting) => q.k === 'window');
  return { ...cat, indicators: [...indicators.slice(0, at), { ...LOADERS_IND, sub: model.sub, p: [brokersOf(), investorOf(), { k: 'top', l: 'Top', d: 2, any: ['top', 1, MOST_TOP], o: TOPS.map(n => ({ t: wordOf(n, ''), s: { top: n }, made: 1 })) }, { ...window, any: ['window', 1, Infinity] }] }, ...indicators.slice(at)] };
};

/* ---- a number of its own ---- */
/** the number a choice stands for, of a setting that takes any */
const numberIn = (q: Setting, o: Choice | undefined): number | null => { const v = q.any && o?.s[q.any[0]]; return typeof v === 'number' ? v : null };
/** whether a number may stand in place of a choice, beside which one it is told */
export const mayBe = (q: Setting, n: number, k: number, most = Infinity): boolean => !!q.any && Number.isInteger(n) && n >= q.any[1] && n <= Math.min(q.any[2], most) && numberIn(q, q.o[k]) !== null && nearest(q, n, q.o[k].s.rank) === k && numberIn(q, q.o[k]) !== n;
/** the choice nearest to a number, among those of the same buyers or sellers */
export function nearest(q: Setting, n: number, rank?: unknown): number { let at = -1, far = Infinity; q.o.forEach((o, k) => { const v = numberIn(q, o); if (v === null || o.s.rank !== rank) return; const d = Math.abs(Math.log(n / v)); if (d < far) { far = d; at = k } }); return at }
const DAYS: [RegExp, number][] = [[/^(?:days?|hari|candles?|sessions?)$/, 1], [/^(?:weeks?|minggu|pekan)$/, 5], [/^(?:months?|bulan)$/, 21], [/^(?:years?|tahun)$/, 252]];
/** a choice as it is written, or the number that is: "Top 6 sellers", "13 days", "since 33 days ago"; null where it is neither */
export function readAs(q: Setting, word: string): { p: number; x?: number } | null {
  const w = word.trim().toLowerCase(), own = q.o.findIndex(o => o.t.toLowerCase() === w); if (own >= 0) return { p: own }; if (!q.any) return null; const m = /^(?:top|last|since|over(?: the last)?)?\s*(\d+)\s*([a-z]*)\s*(?:ago|lalu|terakhir)?$/.exec(w); if (!m) return null; let n = Number(m[1]), rank: unknown = q.o[q.d].s.rank;
  if (q.any[0] === 'top') { const side = /^s(?:eller|elling)/.test(m[2]) ? 'net_sell' : /^b(?:uyer|uying)/.test(m[2]) ? 'net_buy' : ''; if (m[2] && !side && !/^brokers?$/.test(m[2])) return null; if (side && rank !== undefined) rank = side } else if (m[2]) { const u = DAYS.find(([r]) => r.test(m[2]))?.[1]; if (!u) return null; n *= u }
  if (n < q.any[1] || n > q.any[2]) return null; const same = q.o.findIndex(o => numberIn(q, o) === n && o.s.rank === rank); if (same >= 0) return { p: same }; const p = nearest(q, n, rank); return p < 0 ? null : { p, x: n };
}
/** the words of a choice with a number of its own in it: "Top 6 buyers", "13 days", "33 days ago" */
export const wordAs = (q: Setting, k: number, n: number): string => q.any![0] === 'top' ? wordOf(n, sideOf(q.o[k].s.rank)) : q.o[k].t.replace(/\d+ days?/, `${n} ${n === 1 ? 'day' : 'days'}`);

/* ---- brokers and types of brokers by name ---- */
const SIDE: [RegExp, string][] = [[/^(?:f|foreign(?:ers?)?|asing)$/i, 'F'], [/^(?:d|domestic|domestik|lokal|local)$/i, 'D'], [/^(?:fd|df|all|both|semua)$/i, '']], CODE = /^[A-Z]{2}$/;
const TYPE_WORDS: [RegExp, TypeId][] = [[/^@?inst(?:i|itusi|itution\w*|itutional(?:-heavy)?)?$/i, 'inst'], [/^@?(?:retail(?:-heavy)?|ritel|individu(?:al|als)?)$/i, 'retail'], [/^@?(?:mixed|campuran)$/i, 'mixed'], [/^@?niche$/i, 'niche']];
/** A list of brokers as a person or the model writes it ("AK foreign + BK domestic", "institutions + mixed", "AK, BK") in its one form: "AK:F+BK:D", "@inst+@mixed". Null where a part of it is no broker and no type */
export function listOf(text: string): string | null {
  const out: string[] = []; for (const part of String(text).split(/\s*(?:[+,&/;]|\bdan\b|\band\b)\s*/i).filter(Boolean)) { const ws = part.replace(':', ' ').replace(/\b(?:clients?|klien|brokers?|only|saja)\b/gi, ' ').trim().split(/\s+/); let side = ''; const last = SIDE.find(([r]) => ws.length > 1 && r.test(ws.at(-1)!)); if (last) { side = last[1]; ws.pop() }
    const type = ws.length === 1 && TYPE_WORDS.find(([r]) => r.test(ws[0])), codes = type ? [`@${type[1]}`] : ws.map(w => w.toUpperCase()); if (!codes.length || !type && !codes.every(c => CODE.test(c))) return null; for (const c of codes) out.push(side ? `${c}:${side}` : c) }
  return out.length ? [...new Set(out)].join('+') : null;
}
export const entriesOf = (br: string): { name: string; type: TypeId | null; side: string }[] => br.split('+').filter(Boolean).map(x => { const [n, side = ''] = x.split(':'); return { name: n, type: n[0] === '@' && Object.hasOwn(TYPES, n.slice(1)) ? n.slice(1) as TypeId : null, side } });
/** what is wrong with such a list, in words; null where nothing is */
export function wrongIn(br: unknown, known: ReadonlySet<string>): string | null {
  if (typeof br !== 'string' || !br) return 'it names no broker'; const xs = entriesOf(br); if (xs.length > MOST_NAMED) return `it names ${xs.length}, and at most ${MOST_NAMED} are counted together`; const odd = xs.find(x => !(x.type || known.has(x.name)) || !['', 'F', 'D'].includes(x.side)); if (odd) return `there is no broker ${odd.name.slice(0, 12)}`;
  for (const [k, x] of xs.entries()) if (xs.some((y, j) => j < k && y.name === x.name && (!x.side || !y.side || x.side === y.side))) return `it names ${x.type ? TYPES[x.type][1] : x.name} twice`; return null;
}
const WHOSE: Record<string, string> = { F: ' foreign', D: ' domestic' };
/** such a list as it is read: "Institutions + Mixed", "AK foreign + BK domestic" */
export const listT = (br: string): string => entriesOf(br).map(x => `${x.type ? TYPES[x.type][1] : x.name}${WHOSE[x.side] ?? ''}`).join(' + ');
/** the choice a list is, where it is one of the catalog's: types alone, all their clients */
export const choiceOf = (q: Setting, br: string): number => q.o.findIndex(o => Array.isArray(o.s.of) && (o.s.of as string[]).slice().sort().join('+') === br.split('+').sort().join('+'));

/* ---- what a condition asks for ---- */
/** the settings of a condition as the formulas are given them, with the numbers of its own in their places */
const settings = (i: { p: readonly unknown[] }, c: { p: Record<string, number>; x?: Record<string, number> }): Record<string, unknown> => Object.assign({}, ...(i.p as Setting[]).map(q => { const s = q.o[c.p[q.k]].s, n = c.x?.[q.k]; return n === undefined || !q.any ? s : { ...s, [q.any[0]]: n } }));
interface Of { p: Record<string, number>; x?: Record<string, number>; br: string; dates?: { from: string; to: string } }
/** the brokers and clients that are counted, each by its name or its type: "AK:F", "@Institutional-heavy"; "*:F": of every broker its foreign clients; none: everybody. Null where a broker's own clients and the investors asked for are two different ones */
export function whose(i: { p: readonly unknown[] }, c: Of): string[] | null {
  const s = settings(i, c), named = (i.p as Setting[]).some(q => q.o[c.p[q.k]].b), xs = named ? entriesOf(c.br) : entriesOf(((s.of as string[] | undefined) ?? []).join('+')), side = (s.clients as string | undefined) ?? '', out: string[] = [];
  for (const x of xs) { if (x.side && side && x.side !== side) return null; const w = x.side || side; out.push(`${x.type ? `@${TYPES[x.type][0]}` : x.name}${w ? `:${w}` : ''}`) } return out.length ? out : side ? [`${EVERYONE}:${side}`] : [];
}
/** the same condition as the nightly table has it, by its first settings alone; null where that holds no such figure: whose trades, how many, how long or which days are its own */
export function asTabled(i: { id: string; made?: 1; p: readonly unknown[] }, c: Of): { p: Record<string, number>; br: string } | null {
  if (i.made || c.dates || c.x && Object.keys(c.x).length) return null; const qs = i.p as Setting[], inv = qs.find(q => q.k === INVESTOR)!; if (c.p[inv.k] !== 0) return null; const br = qs.find(q => q.k === BROKERS), top = qs.find(ranked)!, own = { ...c.p }, one = top.o.findIndex(o => o.b), code = CODE.test(c.br) ? c.br : '';
  if (br && c.p[br.k] !== 0) { if (!br.o[c.p[br.k]].b || !code || one < 0 || top.o[c.p[top.k]].t !== ALL_OF && !top.o[c.p[top.k]].b) return null; own[top.k] = one; own[br.k] = 0 } const o = top.o[own[top.k]]; return o.made || o.b && !code ? null : { p: own, br: o.b ? code : '' };
}
/** what the formula of it is given: the settings by the Terminal's names, how many candles, and since when */
export function formulaOf(i: { id: string; p: readonly unknown[] }, c: Of): { params: Record<string, unknown>; mode: 'window' | 'since'; n: number } {
  const { of: _, clients: _1, window, anchor_sessions, scope, top, rank, ...rest } = settings(i, c), all = scope === 'selected' || scope === 'all' /* they are picked before it: all there is left is one of them */; return { params: { ...rest, ...(scope === undefined ? {} : all ? { scope: 'all' } : { scope, rank }), ...(all || top === undefined ? {} : { top }) }, mode: window === undefined ? 'since' : 'window', n: Number(window ?? anchor_sessions) };
}
/** the one number of a figure's filter that is a price, and not how far from it */
export const isPrice = (f: Pick<Filter, 'u'>): boolean => f.u === 'Rp';
