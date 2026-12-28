/* The Screener for a caller that is a model itself (UD979, the user 2026-12-28: "menurutmu kita bisa buat connector yang diperuntukan untuk new screener"): it writes the form the AI Screener's own model writes
   (chat.ts SaidCond ... SaidLike), and chat.ts `read` checks it with the same refusals. Three questions, none of which asks a model: what is there to ask (`lookUp`), what request a form is (`readForm`), and
   figures of stocks beside an answer (`figures`). The request is answered by the routes every page uses, so edge-bff can hold it against the reader's rights in between (CONTRACT.md "A form"). */
import { MAX_FIGURES, Refused, type Ask, type Cond, type Screener } from './screen.ts';
import { DAY, unitOf } from './keys.ts';
import { SCHEMA, WhichStock, lineOf, listsOf, read, ruleOf, stockOf, tell, type Said } from './chat.ts';
import { presetAsk } from './about.ts';
import { meaning, thingsOf, type Thing } from './explain.ts';
import { titleOf } from './words.ts';

/* What this caller can do is what the AI Screener can do, and stays so (the user 2026-12-28: "connector ini harus berubah selaras dengan kemampuan AI kita di new screener menjawab"): the form is SCHEMA itself, the rules are the
   parts of the AI Screener's own prompt, the texts are the catalog's. Nothing of them is written here a second time. A new kind of answer is a new entry below (tests/said.test.ts fails without it), and edge-bff's
   tests/test_screener_connector.py fails when a route named here has no tool. */
/** each kind of answer of the AI Screener, and the route that gives it here; null: the caller asks and refuses in its own words */
export const ANSWERS: Record<Said['answer'], string | null> = { screen: '/v1/ask/screen', days: '/v1/ask/days', stock: '/v1/ask/again', explain: '/v1/said/explain', ask: null, cannot: null };
const PARTS = ['How a condition is written', 'Which stocks', 'What the words usually mean', 'Dictionary'], P = (SCHEMA as any).properties, least = (x: any, required: string[]) => ({ ...x, required }), COND = P.conditions.items, FIGURE = P.like.anyOf[1].properties.figures.items, RANK = P.rank.anyOf[1], LIKE = P.like.anyOf[1];
/** the form as a JSON schema, with only what cannot be left out required, and the rules to write it by */
export const FORM_OF = (() => { const schema = { logic: P.logic, need: P.need, conditions: { ...P.conditions, items: least(COND, ['i', 'op']) }, stocks: least(P.stocks, []), rank: least(RANK, ['i']), like: { ...least(LIKE, ['stock', 'figures']), properties: { ...LIKE.properties, figures: { ...LIKE.properties.figures, items: least(FIGURE, ['i']) } } }, figures: { type: 'array', items: least(FIGURE, ['i']), maxItems: MAX_FIGURES }, preset: { type: ['string', 'null'] } }, rules = PARTS.map(ruleOf).join('\n\n');
  return { schema, rules, answers: ANSWERS } })();
/** every name a form can hold that is no indicator's: the end of the AI Screener's dictionary, and the ready-made screens */
export const lists = (cat: any, S: Screener): { text: string } => ({ text: [...listsOf(cat, S), '## Ready-made screens (preset)', ...cat.presets.map((p: any) => `${p.id} | ${p.n} | ${p.why}`)].join('\n') });
/** the catalog's own text of up to three things: an indicator, a Radar list, a ready-made screen, a broker */
export const explained = (ids: string[], cat: any, S: Screener): { things: Thing[] } => { try { return { things: thingsOf(ids, S, cat) } } catch (e) { throw e instanceof Refused ? new Refused('id', e.message.replace(/^With answer "explain" what holds/, 'Ask for').replace(/, or answer "cannot".*$/, '.')) : e } };
/** what a field is when it is left out, read from the form: null where it may be null, an empty list, the day's candles, no change; one that has to be written has none */
const usual = (x: any): Record<string, unknown> => Object.fromEntries(Object.entries(x.properties as Record<string, any>).flatMap(([k, t]) => k === 'v' || k === 'past' || [t.type].flat().includes('null') ? [[k, null]] : t.type === 'array' ? [[k, []]] : t.enum?.includes(DAY) ? [[k, DAY]] : t.enum?.includes(0) ? [[k, 0]] : []));
export const MOST_FOUND = 12, MOST_STOCKS = 100;
const bare = (x: unknown) => String(x ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9%&]+/g, ' ').trim();
const FEW = 5, /** words of a comparison or of any sentence: they say nothing of an indicator */ IDLE = new Set(['a', 'above', 'an', 'and', 'below', 'by', 'for', 'in', 'is', 'of', 'on', 'or', 'over', 'than', 'the', 'to', 'under', 'with']);
export interface Found { /** without words: every part of the list with its indicators [id, name] */ parts?: { part: string; indicators: [string, string][] }[]; /** the lines of the dictionary that fit the words best */ found?: { id: string; part: string; line: string; /** how its figure is read: which number is normal, what 100 means */ how: string }[]; /** how many more fit */ more?: number }
/** Indicators by words: those that hold every word first, a word of the name before one of the description; none holds them all: the ones that hold most. */
export function lookUp(q: string, cat: any, S: Screener): Found {
  const xs = (cat.indicators as any[]).filter(i => S.has(i.id)), words = bare(q).split(' ').filter(w => w && !IDLE.has(w));
  if (!words.length) return { parts: [...new Set(xs.map(i => i.sub as string))].map(part => ({ part, indicators: xs.filter(i => i.sub === part).map(i => [i.id, i.n] as [string, string]) })) };
  const dayOnly = (S.meta(false) as any).day_only, scored = xs.map((i, at) => { const name = ` ${bare([i.id, i.n, i.s, i.h, ...(i.y ?? [])].join(' '))} `, all = `${name}${bare([i.sub, i.g, i.desc, ...i.f.map((f: any) => f.l)].join(' '))} `;
    let n = 0, score = 0; for (const w of words) { const s = name.includes(` ${w} `) ? 4 : name.includes(` ${w}`) ? 3 : all.includes(` ${w}`) ? 1 : 0; if (s) n++; score += s } return { i, at, n, score } }).filter(x => x.n).sort((a, b) => b.n - a.n || b.score - a.score || a.at - b.at);
  // those that hold as many of the words as any; where these are few, the next ones too: a word may be the caller's own
  const best = scored[0]?.n ?? 0, whole = scored.filter(x => x.n === best).length, fit = scored.slice(0, Math.max(whole, FEW)); return { found: fit.slice(0, MOST_FOUND).map(({ i }) => ({ id: i.id, part: i.sub, line: lineOf(i, S, i.id in dayOnly), how: meaning(i.how) })), ...(fit.length > MOST_FOUND ? { more: fit.length - MOST_FOUND } : {}) };
}

const isObject = (x: unknown): x is Record<string, any> => typeof x === 'object' && x !== null && !Array.isArray(x);
/** what a caller leaves out is what the form says of it: null, [] or the usual; the filter is the indicator's own first */
function filled(x: unknown, form: any, cat: any, S: Screener, at: string): any {
  if (!isObject(x)) throw new Refused(at, `${at} is ${JSON.stringify(x)?.slice(0, 60)}. Write an object, for example {"i": "I13", "f": "n1", "op": "below", "v": 30}.`);
  const known = Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== null)), names = Object.keys(form.properties), odd = Object.keys(known).find(k => !names.includes(k)); if (odd) throw new Refused(`${at}.${odd}`, `There is no ${JSON.stringify(odd)} here. It takes ${names.join(', ')}.`);
  // the AI Screener's model never sees an indicator the table does not hold (dictionary); this caller may know its id from before
  const i = cat.indicators.find((i: any) => i.id === known.i); if (i && !S.has(i.id)) throw new Refused(`${at}.i`, `${i.n} is not in the data now. Look for another one, or say that it is not there.`);
  const f = known.f ?? i?.d; return { ...usual(form), ...known, ...(f === undefined ? {} : { f }) };
}
const list = (x: unknown, at: string): unknown[] => { if (x == null) return []; if (!Array.isArray(x)) throw new Refused(at, `${at} must be a list.`); return x };
export interface Form { ask: Ask; /** the one stock asked about, when there is one */ stock?: string; /** numbers wanted beside the answer, as conditions without a side */ figures?: Cond[] }
/** A form as the request the pages send. Nothing is screened yet. */
export function readForm(b: any, cat: any, S: Screener): Form {
  if (!isObject(b)) throw new Refused('body', 'Send the form as an object: {"conditions": [...], "stocks": {...}, "rank": {...}}.');
  const odd = Object.keys(b).find(k => k !== 'stock' && !(k in FORM_OF.schema)); if (odd) throw new Refused(odd, `There is no ${JSON.stringify(odd.slice(0, 40))} in the form. It takes ${Object.keys(FORM_OF.schema).join(', ')}.`);
  try {
    // a ready-made screen is its conditions and its stocks, as the AI Screener is told one chosen with @; what the form holds besides comes on top of them
    if (b.preset != null) { const w = bare(b.preset), p = cat.presets.find((x: any) => bare(x.id) === w || bare(x.n) === w); if (!p) throw new Refused('preset', `There is no ready-made screen ${JSON.stringify(String(b.preset).slice(0, 40))}. There are: ${cat.presets.map((x: any) => x.n).join(', ')}.`); const t = tell(presetAsk(p, S, cat), cat); b = { ...b, conditions: [...t.conditions, ...list(b.conditions, 'conditions')], stocks: { ...t.stocks, ...b.stocks } } }
    const stock = b.stock == null ? undefined : stockOf(b.stock, S), said = (x: object) => ({ answer: 'screen', language: 'en', note: '', logic: 'all', need: 1, conditions: [], stocks: {}, rank: null, like: null, question: '', choices: [], missing: [], ...x }) as unknown as Said;
    const wanted = list(b.figures, 'figures').map((x, k) => filled(x, FIGURE, cat, S, `figures[${k}]`)), figures = wanted.length ? seen(wanted, cat, S, said) : undefined;
    const conditions = list(b.conditions, 'conditions').map((x, k) => filled(x, COND, cat, S, `conditions[${k}]`)), like = b.like == null ? null : { count: 10, ...b.like, figures: list(b.like.figures, 'like.figures').map((x, k) => filled(x, FIGURE, cat, S, `like.figures[${k}]`)) };
    const rank = b.rank == null ? null : { order: 'highest', count: 10, ...filled(b.rank, RANK, cat, S, 'rank') };
    // one stock's own card or figures: nothing is screened
    const empty = !conditions.length && !rank && !like && !Object.values(b.stocks ?? {}).some(v => v !== null && !(Array.isArray(v) && !v.length)), ask = empty && (stock || figures) ? S.ask({ conds: [], uni: {} }) : read(said({ logic: b.logic ?? 'all', need: b.need ?? 1, conditions, stocks: b.stocks ?? {}, rank, like }), cat, S).ask;
    return { ask, ...(stock ? { stock } : {}), ...(figures ? { figures } : {}) };
  } catch (e) { if (e instanceof WhichStock) throw new Refused('stock', `There is no stock ${e.word}.${e.near.length ? ` Did you mean ${e.near.map(([t, n]) => `${t} (${n})`).join(', ')}?` : ' Look it up by its name.'}`); throw e instanceof Refused ? helped(e, b, cat, S) : e }
}
/** a refusal with the nearest thing there is, so the caller need not ask again: an indicator by the word written in its place, a name of a list by its letters. What the form's own model could also answer ("ask", "cannot") is not for this caller */
function helped(e: Refused, b: any, cat: any, S: Screener): Refused {
  const at = (path: string) => path.split(/[.[\]]+/).filter(Boolean).reduce((x: any, k) => x?.[k], b), word = String(at(e.field) ?? ''); let more = '';
  if (/(^|\.)i$/.test(e.field) && word) { const xs = lookUp(word, cat, S).found ?? []; if (xs.length) more = ` For ${JSON.stringify(word.slice(0, 40))} there is: ${xs.slice(0, 5).map(x => x.line.split(' | ').slice(0, 2).join(' ')).join('; ')}.` }
  const kind = /^stocks\.(sectors|industries|indices|groups)\[/.exec(e.field)?.[1]; if (kind) { const w = bare(word), xs = S.names({ sectors: 'sector', industries: 'industry', indices: 'indices', groups: 'groups' }[kind]!).filter(n => { const y = bare(n); return y.includes(w) || w.includes(y) || y.split(' ').some(z => z.length > 3 && w.split(' ').some(q => q.length > 3 && (z.startsWith(q) || q.startsWith(z)))) }); if (w && xs.length) more = ` Near it: ${xs.slice(0, 6).join(' | ')}.` }
  return new Refused(e.field, e.message.replace(/, or answer "ask" or "cannot"/, '').replace(' Use an id from the start of a line of the dictionary, for example I13 for RSI.', ' Use an id, for example I13 for RSI.') + more);
}
/** figures are read as those of "like" are: numbers alone, their settings checked, at most MAX_FIGURES */
function seen(wanted: any[], cat: any, S: Screener, said: (x: object) => Said): Cond[] {
  if (wanted.length > MAX_FIGURES) throw new Refused('figures', `${wanted.length} figures are asked for; at most ${MAX_FIGURES} at once.`);
  try { return read(said({ like: { stock: S.stocks()[0][0], figures: wanted, count: 1 } }), cat, S).ask.like!.of } catch (e) { throw e instanceof Refused ? new Refused(e.field.replace(/^like\.figures/, 'figures'), e.message.replaceAll('like.figures', 'figures')) : e }
}
/** Figures of some stocks, each as the Screener shows it in a column: null where a stock has none. */
export function figures(b: any, cat: any, S: Screener): { of: { text: string; unit: string }[]; rows: Record<string, (number | null)[]> } {
  const stocks = list(b?.stocks, 'stocks').map(x => String(x)); if (!stocks.length || stocks.length > MOST_STOCKS) throw new Refused('stocks', `Send 1 to ${MOST_STOCKS} codes of stocks.`); const lost = stocks.find(t => S.at(t) < 0); if (lost) throw new Refused('stocks', `There is no stock ${lost.slice(0, 12)}.`);
  const of = S.ask({ conds: [], uni: {}, like: { t: stocks[0], d: 0, of: b?.of, n: 1 } }).like!.of, by = new Map<string, any>(cat.indicators.map((i: any) => [i.id, i])), cols = of.map(c => S.column(c).v);
  return { of: of.map(c => { const i = by.get(c.i)!; return { text: `${titleOf(c, i)}${c.sh ? `, change over ${c.sh} ${c.tf === DAY ? 'days' : 'candles'}` : ''}`, unit: unitOf(i, i.f.find((f: any) => f.k === c.f), c.p) } }), rows: Object.fromEntries(stocks.map(t => { const k = S.at(t); return [t, cols.map(v => Number.isFinite(v[k]) ? Number(v[k].toPrecision(7)) : null)] })) };
}
