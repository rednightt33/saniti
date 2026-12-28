/* The Screener for a caller that is a model itself (UD979, the user 2026-12-28: "menurutmu kita bisa buat connector yang diperuntukan untuk new screener"): it writes the form the AI Screener's own model writes
   (chat.ts SaidCond ... SaidLike), and chat.ts `read` checks it with the same refusals. Three questions, none of which asks a model: what is there to ask (`lookUp`), what request a form is (`readForm`), and
   figures of stocks beside an answer (`figures`). The request is answered by the routes every page uses, so edge-bff can hold it against the reader's rights in between (CONTRACT.md "A form"). */
import { DAYS_KEPT, MAX_FIGURES, Refused, type Ask, type Cond, type Screener } from './screen.ts';
import { DAY } from './keys.ts';
import { FIELDS, HOW, ownOf, type GroupAsk } from './groups.ts';
import { LEAST_DAYS } from './sums.ts';
import { SCHEMA, WhichStock, lineOf, listsOf, read, ruleOf, stockOf, tell, type Said } from './chat.ts';
import { presetAsk } from './about.ts';
import { meaning, thingsOf, type Thing } from './explain.ts';
import { titleOf, unitIn } from './words.ts';

/* What this caller can do is what the AI Screener can do, and stays so (the user 2026-12-28: "connector ini harus berubah selaras dengan kemampuan AI kita di new screener menjawab"): the form is SCHEMA itself, the rules are the
   parts of the AI Screener's own prompt, the texts are the catalog's. Nothing of them is written here a second time. A new kind of answer is a new entry below (tests/said.test.ts fails without it), and edge-bff's
   tests/test_screener_connector.py fails when a route named here has no tool. */
/** each kind of answer of the AI Screener, and the route that gives it here; null: the caller asks and refuses in its own words */
export const ANSWERS: Record<Said['answer'], string | null> = { screen: '/v1/ask/screen', days: '/v1/ask/days', stock: '/v1/ask/again', explain: '/v1/said/explain', ask: null, cannot: null };
const PARTS = ['How a condition is written', 'Which stocks', 'What the words usually mean', 'Dictionary'], P = (SCHEMA as any).properties, least = (x: any, required: string[]) => ({ ...x, required }), COND = P.conditions.items, FIGURE = P.like.anyOf[1].properties.figures.items, RANK = P.rank.anyOf[1], LIKE = P.like.anyOf[1];
/** what of the rules speaks of the AI Screener's own page: a name chosen with @ there, a note under its answer in its own words */
const PAGES_OWN = /^- A name after an @ .*\n/m;
/** what only this caller's form has: two days in place of a window (flows.ts), a stock's place among others in place of its figure */
const PLACE = { type: ['string', 'null'], description: 'its place in place of the figure: how many % of the other stocks have a lower one; among "all", "own sector", "own industry", "index:LQ45", "sector:Energy", "industry:Banks", "group:Astra"' }, DATES = { type: ['string', 'null'], description: 'two days in place of a window, for net buying: "2026-03-01..2026-05-31"' }, dated = (x: any) => ({ ...x, properties: { ...x.properties, dates: DATES, place_in: PLACE } }), COND_ON = dated(COND), FIGURE_ON = dated(FIGURE), RANK_ON = dated(RANK);
const LAST = { type: 'integer', minimum: 1, maximum: DAYS_KEPT, description: `the figure on each of the last so many candles, the newest first (days, or candles of tf), 1 to ${DAYS_KEPT}; left out: the newest` };
/** the form as a JSON schema, with only what cannot be left out required */
export const FORM_OF = (() => { const schema = { logic: P.logic, need: P.need, conditions: { ...P.conditions, items: least(COND_ON, ['i', 'op']) }, stocks: least(P.stocks, []), rank: least(RANK_ON, ['i']), like: { ...least(LIKE, ['stock', 'figures']), properties: { ...LIKE.properties, figures: { ...LIKE.properties.figures, items: least(FIGURE, ['i']) } } }, figures: { type: 'array', items: { ...least(FIGURE_ON, ['i']), properties: { ...FIGURE_ON.properties, last: LAST } }, maxItems: MAX_FIGURES }, preset: { type: ['string', 'null'] } };
  return { schema, answers: ANSWERS } })();
/** what the AI Screener's model is not told, for its form has no such field */
const between = (S: Screener): string => !S.flows ? '' : `# Net buying between two days
- dates: in a condition, a figure or rank, two days in place of the window: "2026-03-01..2026-05-31" for Maret sampai Mei, "2026-08-24..2026-12-23" for 4 bulan terakhir (count back from the newest day). For: ${S.between()}. In rupiah: fnet, FL23 and FL56; in % of the value traded: FL11. Broker data from ${S.flows.first} to ${S.flows.last}; the days counted are said in the answer. Leave window out of set.
  Right: what broker RX bought most from March to May: "rank":{"i":"FL23","set":["who=One broker"],"broker":"RX","dates":"2026-03-01..2026-05-31"}. Wrong: "set":["who=One broker","window=40 days"] beside dates.
  A window the list has ("5 hari", "sebulan") stays a window. One broker needs ${LEAST_DAYS} trading days or more. No price change and no profit or loss between two days.
  Whose clients, and several brokers as one, go with dates too.`, together = `# A stock's place, and groups of stocks
- place_in: v is then the % of other stocks with a lower figure. "RSI lebih tinggi dari 80% saham lain": I13 above 80, place_in "all"; "10% terendah di sektornya": below 10, "own sector".
- compare_groups answers about groups: "sektor mana yang paling banyak dibeli RX": by ["sector"], figure FL23 of RX; "berapa persen saham tiap sektor di atas SMA 50": that condition, no figure; "berapa persen beli asing masuk ke bank": by ["industry"], fnet, how "share"; "3 saham terkuat tiap sektor": first 3; "siapa yang beli bank": by ["investor"], stocks Banks, fnet with its window alone. Months side by side: one figure a month, each with its dates.`;
/** with the rules to write it by: the candles a day has are the table's */
export const formOf = (S: Screener) => { const parts = PARTS.map(p => ruleOf(p, S)); return { ...FORM_OF, groups: { ...FIELDS, figures: { ...FORM_OF.schema.figures, items: { ...FIGURE_ON, required: ['i'], properties: { ...FIGURE_ON.properties, how: HOW } } } }, rules: [...parts.slice(0, -1), between(S), together, parts.at(-1)].filter(Boolean).join('\n\n').replace(PAGES_OWN, '') } };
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
  // a figure or a ranking is a number: where the indicator's first filter is a line, its first number
  const nums = (i?.f ?? []).filter((x: any) => x.kind === 'number'), f = known.f ?? (form === COND_ON ? undefined : (nums.find((x: any) => x.k === i.d) ?? nums[0])?.k) ?? i?.d; return { ...usual(form), ...known, ...(f === undefined ? {} : { f }) };
}
const list = (x: unknown, at: string): unknown[] => { if (x == null) return []; if (!Array.isArray(x)) throw new Refused(at, `${at} must be a list.`); return x };
export interface Form extends Partial<Pick<GroupAsk, 'by' | 'first' | 'order'>> { ask: Ask; /** the one stock asked about, when there is one */ stock?: string; /** numbers wanted beside the answer, as conditions without a side; `last`: on each of the newest so many candles */ figures?: Seen[] }
type Seen = Cond & { last?: number; /** of groups (groups.ts) */ how?: string };
/** A form as the request the pages send. Nothing is screened yet. */
export function readForm(b: any, cat: any, S: Screener, /** of groups: no condition is every stock */ any = false): Form {
  if (!isObject(b)) throw new Refused('body', 'Send the form as an object: {"conditions": [...], "stocks": {...}, "rank": {...}}.');
  // a form of groups is a screen's with fields of its own; what is ranked or alike is a list of stocks, not a group
  if (b.by != null) { for (const k of ['rank', 'like', 'stock']) if (b[k] != null) throw new Refused(k, `Groups are told of every stock that matches: ${k} has no part here.${k === 'rank' ? ' The first stocks of each group are "first".' : ''}`); const { hows, ...own } = ownOf(b), { by: _, first: _1, order: _2, ...rest } = b, form = readForm({ ...rest, figures: list(b.figures, 'figures').map(x => isObject(x) ? { ...x, how: undefined } : x) }, cat, S, true); return { ...form, ...own, ...(form.figures ? { figures: form.figures.map((c, k) => hows[k] ? { ...c, how: hows[k] } : c) } : {}) } }
  const odd = Object.keys(b).find(k => k !== 'stock' && !(k in FORM_OF.schema)); if (odd) throw new Refused(odd, `There is no ${JSON.stringify(odd.slice(0, 40))} in the form. It takes ${Object.keys(FORM_OF.schema).join(', ')}.`);
  for (const [k, form] of [['stocks', P.stocks], ['like', LIKE]] as const) { const x = b[k]; if (x == null) continue; if (!isObject(x)) throw new Refused(k, `${k} must be an object with some of ${Object.keys(form.properties).join(', ')}.`); const o = Object.keys(x).find(y => !(y in form.properties)); if (o) throw new Refused(`${k}.${o}`, `There is no ${JSON.stringify(o.slice(0, 40))} here. It takes ${Object.keys(form.properties).join(', ')}.`) }
  try {
    // a ready-made screen is its conditions and its stocks, as the AI Screener is told one chosen with @; what the form holds besides comes on top of them
    if (b.preset != null) { const w = bare(b.preset), p = cat.presets.find((x: any) => bare(x.id) === w || bare(x.n) === w); if (!p) throw new Refused('preset', `There is no ready-made screen ${JSON.stringify(String(b.preset).slice(0, 40))}. There are: ${cat.presets.map((x: any) => x.n).join(', ')}.`); const t = tell(presetAsk(p, S, cat), cat); b = { ...b, conditions: [...t.conditions, ...list(b.conditions, 'conditions')], stocks: { ...t.stocks, ...b.stocks } } }
    const stock = b.stock == null ? undefined : stockOf(b.stock, S), said = (x: object) => ({ answer: 'screen', language: 'en', note: '', logic: 'all', need: 1, conditions: [], stocks: {}, rank: null, like: null, question: '', choices: [], missing: [], ...x }) as unknown as Said;
    const lasts = list(b.figures, 'figures').map((x: any, k) => { const n = x?.last ?? 1; if (!Number.isInteger(n) || n < 1 || n > DAYS_KEPT) throw new Refused(`figures[${k}].last`, `last is ${JSON.stringify(n)?.slice(0, 40)}. Write on how many of the newest candles the figure is wanted, a whole number from 1 to ${DAYS_KEPT}.`); if (n > 1 && x.dates != null) throw new Refused(`figures[${k}].last`, 'Between two days a figure is one number. Leave last out, or leave dates out for the newest days one by one.'); return n as number }), wanted = list(b.figures, 'figures').map((x: any, k) => filled(isObject(x) ? { ...x, last: undefined } : x, FIGURE_ON, cat, S, `figures[${k}]`));
    const figures = wanted.length ? seen(wanted, cat, S, said).map((c, k): Seen => lasts[k] > 1 ? { ...c, last: lasts[k] } : c) : undefined;
    const conditions = list(b.conditions, 'conditions').map((x, k) => filled(x, COND_ON, cat, S, `conditions[${k}]`)), like = b.like == null ? null : { count: 10, ...b.like, figures: list(b.like.figures, 'like.figures').map((x, k) => filled(x, FIGURE, cat, S, `like.figures[${k}]`)) };
    const rank = b.rank == null ? null : { order: 'highest', count: 10, ...filled(b.rank, RANK_ON, cat, S, 'rank') };
    // one stock's own card or figures: nothing is screened
    const empty = !conditions.length && !rank && !like && !Object.values(b.stocks ?? {}).some(v => v !== null && !(Array.isArray(v) && !v.length)), ask = empty && (stock || figures || any) ? S.ask({ conds: [], uni: {} }) : read(said({ ...(stock ? { answer: 'days' } : {}), logic: b.logic ?? 'all', need: b.need ?? 1, conditions, stocks: b.stocks ?? {}, rank, like }), cat, S).ask;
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
/** how many numbers one call tells: 30 stocks over 21 days twice; more is a table nobody asks a question of */
export const MOST_NUMBERS = 1500;
interface Told { text: string; unit: string; /** of a figure on several candles: the days they are of, the newest first; on a shorter timeframe the day the newest is of alone */ days?: string[]; last?: number }
/** Figures of some stocks, each as the Screener shows it in a column: null where a stock has none. With `last` the figure on each of the newest so many candles, days the same for every stock. */
export function figures(b: any, cat: any, S: Screener): { of: Told[]; rows: Record<string, (number | null | (number | null)[])[]> } {
  const stocks = list(b?.stocks, 'stocks').map(x => String(x)); if (!stocks.length || stocks.length > MOST_STOCKS) throw new Refused('stocks', `Send 1 to ${MOST_STOCKS} codes of stocks.`); const lost = stocks.find(t => S.at(t) < 0); if (lost) throw new Refused('stocks', `There is no stock ${lost.slice(0, 12)}.`);
  const of = S.ask({ conds: [], uni: {}, like: { t: stocks[0], d: 0, of: b?.of, n: 1 } }).like!.of, by = new Map<string, any>(cat.indicators.map((i: any) => [i.id, i])), short = (v: number): number | null => Number.isFinite(v) ? Number(v.toPrecision(7)) : null;
  const lasts = of.map((c, k) => { const n = b.of[k].last ?? 1, at = `figures[${k}].last`; if (!Number.isInteger(n) || n < 1 || n > DAYS_KEPT) throw new Refused(at, `last is ${JSON.stringify(n)}. Send 1 to ${DAYS_KEPT}.`); if (n > 1) S.reach(c, n - 1, at, 1);
    // the days of a named broker in many stocks are the broker summary itself, which is not given out (the user 2026-12-28: "Saya tidak mau data raw broker summary bisa ditarik"); its total over some days is an answer, and is given for every stock
    if (n > 1 && c.br && stocks.length > 1) throw new Refused(at, `One broker day by day is told for one stock at a time, and ${stocks.length} are asked for. For many stocks leave last out and take its total over some days: ${by.get(c.i)!.p.filter((p: any) => p.k === 'window').map((p: any) => `"window=${p.o.at(-1).t}"`)[0] ?? 'a longer period'}. For the days, name one stock: "stocks": {"only": ["${stocks[0]}"]}.`); return n as number });
  const all = stocks.length * lasts.reduce((x, y) => x + y, 0); if (all > MOST_NUMBERS) throw new Refused('figures', `${stocks.length} stocks with ${all / stocks.length} numbers each are ${all.toLocaleString('en-US')} numbers; at most ${MOST_NUMBERS.toLocaleString('en-US')} at once. Ask for fewer stocks (rows), fewer figures or a smaller last.`);
  const cols = of.map((c, j) => { if (lasts[j] === 1) { const v = S.column(c).v; return { at: (k: number): number | null | (number | null)[] => short(v[k]) } }
    const n = lasts[j], more = S.kept(c), vs = Array.from({ length: c.tf === DAY ? more : n }, (_, d) => S.past(c, d)); if (c.tf !== DAY) return { days: S.framesTo(c.tf), at: (k: number) => vs.map(v => short(v[k])) };
    // a stock that did not trade on a day has no figure of it, and the next one is not moved up into its place
    const on = stocks.map(t => { const k = S.at(t); return new Map(vs.map((v, d) => [S.dayOf(k, c, d), v[k]] as const)) }), days = [...new Set(on.flatMap(m => [...m.keys()]))].filter((d): d is string => d !== null).sort().reverse().slice(0, n), row = new Map(stocks.map((t, k) => [S.at(t), on[k]])); return { days, at: (k: number) => days.map(d => short(row.get(k)!.get(d) ?? NaN)) } });
  return { of: of.map((c, j) => { const i = by.get(c.i)!; return { text: `${titleOf(c, i)}${c.sh ? `, change over ${c.sh} ${c.tf === DAY ? 'days' : 'candles'}` : ''}`, unit: unitIn(i, i.f.find((f: any) => f.k === c.f), c), ...(lasts[j] > 1 ? { last: lasts[j], days: cols[j].days } : {}) } }), rows: Object.fromEntries(stocks.map(t => { const k = S.at(t); return [t, cols.map(x => x.at(k))] })) };
}
