/* What the page asks and is told (apps/screener-table/CONTRACT.md "The AI Screener"; edge-bff app/ai_screener.py). A question, a screen of an answer with a condition taken off, and what the page
   starts with; every figure and every word of a condition is the service's. */
import type { Drawn, Shown } from './pat-tip.ts';
import type { Name } from './names.ts';
import { pageAhead, pageRead } from '../../shared/opening-ask.ts';
import { companyName } from '../../shared/company-name.ts';
import { accessText, edge, isAccessRefusal, readError } from '../../shared/edge-session.ts';
import { readIssuerLogos } from '../../shared/issuer-logos.ts';
import { warmDelay } from '../../shared/warming.ts';
import type { By as Far } from '../../shared/screen-parts.ts';

export interface Pattern { t: string; k: string; d: 1 | -1; st: string; b: number | null; g: number | null; to: number | null; age: number }
export interface Cell { ok: boolean; v: number | null; ago: number | null; /** on how many of the days counted it held */ held?: number; /** a figure less another: both */ two?: [number | null, number | null]; na?: 1; lim?: number | null; pat?: Pattern[] }
/** what a side of the stocks ("trend") is told with: the heads, the sentence, what the readings mean, all written by the service (apps/screener-table src/topics.ts) */
export interface Topics { cols: { h: string; s: string; r?: 1; b?: 1 }[]; tell: string; far?: string; says: Record<'id' | 'en', string>; next: Record<'id' | 'en', string[]>; card?: { heads: [string, string, number][]; lines: [string, string, string, string, number, Bar?][]; ends?: [string, string] } }
/** a figure on its own scale, in % of its length (apps/screener-table src/topics.ts Bar) */
export interface Bar { a: number; b: number; t: number; z?: number; in?: [from: number, to: number, tone: number][] }
export interface Row { t: string; name: string; sector: string | null; industry?: string | null; last: number | null; chg: number | null; d5: number | null; adv: number | null; note: string; /** of a past day: what the price did since, in % */ since?: number | null; cells: Record<string, Cell>; radar?: Record<string, boolean>; /** its topics' cells: text, a line under it, colour, what it is sorted by */ topics?: [string, string, number, number | null][] }
/** a condition of a request, as the service takes it; the page only takes one off or hands the whole to the Screener */
export interface Cond { id: string; i: string; f: string; op: string; /** of a ranking (op top, bot): of all stocks */ among?: 'all'; v: number | null; v2: number | null; n: number; p: Record<string, number>; sh: number; br: string; two: number; pick: string; tf: string; avg?: { k: string; n: string }; ref?: { t: string; d: number }; /** how far from either (shared/screen-parts.ts) */ by?: Far; /** the group it is joined in (shared/screen-parts.ts) */ g?: string; /** what the Screener's page has no place for yet: two days, another figure, days counted, an order, a place among stocks */ dates?: unknown; with?: unknown; times?: number; after?: string; place?: unknown }
export interface Ask { /** the past day it is of */ as_of?: string; /** stocks whose figures would make the answer untrue are left out and named */ aside?: 1; logic: 'all' | 'any' | 'some'; need: number; conds: Cond[]; uni: Record<string, any>; rank?: { c: Cond; dir: 'high' | 'low'; n: number }; like?: { t: string; d: number; of: Cond[]; n: number }; topics?: { t: string; is?: string[] }[]; same?: 1 }
export interface Words { id: string; text: string; head: string; kind: 'number' | 'line' | 'signal' | 'pattern'; unit: string; tf: string; /** a state that is on or not, no event of a day */ st?: 1; /** asked that it is not so */ not?: 1; /** a figure without decimals */ whole?: 1; /** a figure of the stock's industry */ industry?: 1; /** the chip, where it is shorter than the text */ say?: string; /** a figure less another: the heads of both */ pair?: [Head, Head]; /** counted on so many days */ of?: number; avg?: { of: string; v: number | null; n: number } }
export interface Head { head: string; sub: string }
export interface Part { k: string; v: string; text: string; fix?: 1; tip?: string; /** the Radar's lists of a part that asks for some of them */ lists?: { id: string; n: string; text: string }[] }
/** one part of a screen: a condition, a Radar list, a sector ...; `n`: how many stocks match without it */
export interface Off { k: string; v: string; text: string }
/** what a figure is compared with was, on which day, and the percent of stocks that have less */
export interface RefFigure { t: string; v: number | null; day: string | null; above: number | null; bound: number | null }
/** conditions joined with one another, in short: what they have in common, said once, and each one's own */
export interface Joined { ids: string[]; same?: string; own: string[] }
export interface Told { groups?: Joined[]; conds: Words[]; rank: Words | null; stocks: Part[]; like?: { text: string; t: string; figures: Words[] } | null; topics?: Part[] }
/** the days on which one stock met the conditions */
export interface Days { t: string; name: string; days: { day: string; ago: number; chg: number | null; since: number | null; v: Record<string, number | null> }[]; of: number; from: string | null; to: string | null; best?: { day: string; v: number }; ref?: Record<string, RefFigure> }
/** one stock through every filter (apps/screener-table/src/about.ts) */
export interface About { t: string; name: string; sector: string | null; industry: string | null; last: number | null; chg: number | null; d5: number | null; adv: number | null; cap: number | null; note: string; of: number; filters: { k: 'preset' | 'radar'; id: string; n: string; why: string; count: number; ask: Ask }[]; near: { id: string; n: string; lacks: string[]; ask: Ask }[]; patterns: (Pattern & { tf: string; n: string })[]; signals: { text: string; count: number; ask: Ask }[]; edges: { text: string; sub: string; v: number; unit: string; above: number; ask: Ask }[] }
/** one side of one stock (apps/screener-table src/facts.ts): the sentence in both languages, and the figures of its card */
export interface Facts { part: 'levels' | 'why' | 'sides' | 'brokers'; t: string; name: string; last: number | null; chg: number | null; day: string | null; flow?: string | null; says: Record<'id' | 'en', string>; note: string; next: Record<'id' | 'en', string[]>;
  levels?: { n: string; v: number; off: number | null; k: string; broken?: 1 }[]; range?: { rp: number; pct: number } | null; bare?: string; chart?: { d: string[]; o: number[]; h: number[]; l: number[]; c: number[]; s20: (number | null)[]; s50: (number | null)[]; s200: (number | null)[]; f: (number | null)[] } | null;
  same?: { n: string; small: string; v: number; own?: 1 }[]; own?: { n: string; small: string; text: string; word: string; tone: number }[]; sides?: { n: string; at: number | null; word: string; tone: number; text: string }[]; brokers?: { days: number; from: string; to: string; buy: { c: string; n: string; v: number }[]; sell: { c: string; n: string; v: number }[]; buyers: number; of: number } }
/** what was asked of a test of the past, and what it found (src/after.ts, src/tested.ts) */
export interface Asked { held?: number[]; least?: number; target?: number; stop?: number; from?: string; to?: string }
export interface Tested { ask: Ask; words: Told; dates: Dates; test: Asked; says: Record<'id' | 'en', string>; foot: string; warn?: string; next: Record<'id' | 'en', string[]>; found: { least: number; from: string; to: string; signals: number; stocks: number; held: { days: number; n: number; ends: [number, number, number, number]; touch: { pct: number; day: number | null }; win: number; avg: number; up: number | null; down: number | null; factor: number | null; any: { avg: number; win: number } }[]; way?: { target: number; stop: number; most: number; n: number; hit: number; stopped: number; neither: number; both: number; avg: number; up: number | null; down: number | null; factor: number | null; half: number; even: number } } }
export interface Dates { price: string; broker: string | null; /** the screen reads broker data */ flow?: boolean; patterns: Record<string, { as_of: string; finished_at: string }> }
export interface Screen { ask: Ask; words: Told; answer: { /** those that would have matched */ aside?: Aside[]; topics?: Topics; rows: Row[]; match: number; eligible: number; total: number; rank?: { v: number | null; of: number; /** how many stocks have the last one's figure, where some of them were cut */ tied?: number; bound: number | null }; /** where nothing matches: what is found with one part taken off, the most first; `alone`: the part the fewest stocks meet */ loose?: (Off & { n: number })[]; alone?: Off & { n: number }; ref?: Record<string, RefFigure>; like?: { row: Row | null; day: string | null; v: Record<string, number | null>; of: number } }; dates: Dates }
/** a figure of a table: whole for its chip, in two lines for its head */
export interface Figure extends Head { i: string; text: string; unit: string }
export interface Season { n: number; up: number; down: number; avg: number; median: number; best: [number, string]; worst: [number, string] }
export interface Spans { every: 'day' | 'week' | 'month'; spans: { from: string; to: string }[] }
export interface GroupRow { name: string; /** the name a request has for it, where it is another */ key?: string; of: number; stocks: number; v: (number | null)[]; first?: [string, number][] }
/** a table in place of a list of stocks (apps/screener-table src/tables.ts) */
export interface Tabled { language: 'id' | 'en'; /** the sentence above it in both languages, as HTML: the service writes it (table-words.ts) */ says?: Record<'id' | 'en', string>; note: string; ask: Ask; words: Told; dates: Dates; table: { shape: 'groups' | 'time' | 'months' | 'unusual'; by?: string; figures: (Cond & { last?: number; every?: 'week' | 'month'; how?: string })[]; first?: number; order?: 'lowest'; month?: number; count?: { op: 'above' | 'below'; v: number } };
  data: { figures: Figure[] } & (
    | { shape: 'groups'; aside?: Aside[]; by: string[]; match: number; eligible: number; cols: { text: string; unit: string }[]; rows: GroupRow[]; all?: GroupRow; many?: 1; pull?: 1; few?: 1; sheet?: Spans & { rows: { name: string; v: (number | null)[]; end: number | null }[]; end: 'total' } }
    | (Spans & { shape: 'time'; rows: { t: string; name: string; sector: string | null; v: (number | null)[]; end: number | null }[]; end: 'count' | 'total' | null; /** the days counted, and since when, where more are than the columns show */ over?: number; since?: string; aside?: Aside[]; of: number; few?: 1 })
    | { shape: 'months'; /** IHSG alone */ index?: 1; from: string; to: string; of: number; month?: number; ihsg?: Season | null; stocks?: ({ t: string; name: string; sector: string | null; last: number | null } & Season)[]; names?: string[]; stocksOf?: { t: string; name: string }[]; months?: { month: number; ihsg: Season | null; all?: { n: number; up: number; down: number; avg: number }; each?: (Season | null)[] }[] }
    | { shape: 'unusual'; aside?: Aside[]; of: number; count: number; stocks: { t: string; name: string; last: number | null; chg: number | null; marks: { text: string; sd: number; v: number | null; unit: string }[] }[]; rare: { t: string; name: string; last: number | null; chg: number | null; signals: { n: string; what: string; count: number }[] }[] }) }
export interface By { model: string; name: string; level: string; ms: number; usd: number; tries: number }
export type Reply = { language: 'id' | 'en'; /** none: an old question worked out again, no model was asked */ by?: By } & (({ kind: 'screen'; note: string; /** by a press on a row of a table, not by a question */ pressed?: boolean } & Screen) | ({ kind: 'table' } & Omit<Tabled, 'language'>) | { kind: 'days'; note: string; stock: string; ask: Ask; words: Told; found: Days; dates: Dates } | { kind: 'stock'; note: string; stock: string; /** seen through every filter; or one side of it */ about?: About; part?: Facts['part']; over?: string; facts?: Facts; dates: Dates } | ({ kind: 'test'; note: string } & Tested) | { kind: 'explain'; /** what a figure, a list or a broker means: its name in the catalog, and that text in the question's language */ items: { n: string; text: string }[]; /** the catalog's own words: they could not be written again */ plain: boolean; /** what the screen above used: itself, how its figures are worked out, and what was asked about that it does not use */ used?: { ask: Ask; words: Told; how: { n: string; text: string }[]; not: string[] } } | { kind: 'ask'; question: string; choices: { title: string; detail: string }[] } | { kind: 'cannot'; missing: string[]; note: string; /** how the stocks it names stand */ stocks?: Pick<Row, 't' | 'name' | 'last' | 'chg' | 'd5' | 'note'>[]; dates?: Dates } | { kind: 'unread' });
export interface Model { id: string; name: string; levels: string[]; level: string; price: { in: number; out: number } | null }
export interface Start { on: boolean; models: Model[]; prices_at: string | null; dates: Dates; total: number; longest: number }
/** a stock left out of an answer: it did not trade on the newest day (last on `day`), or a split or rights issue of `day` is not in its price */
export interface Aside { t: string; why: 'trade' | 'price'; day: string | null }
export interface Turn { /** the first stocks of the answer as they stood on the page */ top?: string[]; q: string; ask?: Ask; table?: Tabled['table']; /** an answer without stocks, its words in `said` */ kind?: 'cannot' | 'explain'; part?: Facts['part']; over?: string; test?: Asked; said?: string; gone?: string[]; stock?: string }
/** a conversation in the history: its first question, those after it as one text, how many stocks its last answer found (null: none were counted) and up to three of them */
export interface Past { id: string; at: string; q: string; more: string; n: number | null; top: string[] }
/** a question of it again: how many there were then, and its answer on the newest table; `gone`: the Screener no longer takes its conditions */
export interface Again { q: string; at: string; n: number | null; answer: Reply | { kind: 'gone'; language: 'id' | 'en' } }
export interface Api { start(): Promise<Start>; /** the lines and candles of patterns, for their cards (pat-tip.ts); null for one the newest scan has no more */ patterns(ps: Shown[]): Promise<(Drawn | null)[]>; /** `chat`: the conversation the history keeps it under */ ask(q: string, turns: Turn[], model: string, level: string, selected: string, chat: string): Promise<Reply>; history(): Promise<Past[]>; recall(id: string): Promise<Again[]>; /** one, or all; the ids that went */ forget(id?: string): Promise<string[]>; restore(ids: string[]): Promise<unknown>; screen(a: Ask): Promise<Screen>; logos(): Promise<Record<string, string>>; /** what can be chosen with @ */ names(): Promise<Name[]>; go(route: string): void }

export class Said extends Error { code?: string; after?: number | null; constructor(m: string, code?: string, after?: number | null) { super(m); this.code = code; this.after = after } }
edge.ahead = pageAhead();
export const BASE = '/api/ai-screener/v1';
const OFFLINE = 'EDGE could not be reached. Check your connection, then ask again.', SIGNED_OUT = 'Your EDGE session ended. Sign in again, then open the AI Screener.', SILENT = 'The AI Screener did not answer. Ask again in a minute.', J = { accept: 'application/json' };
async function said<T>(r: Response): Promise<T> {
  let b: any = null; try { b = await r.json() } catch { b = null } if (r.ok) return b as T; if (r.status === 401) throw new Said(SIGNED_OUT);
  const x = readError(r.status, b, r.headers.get('Retry-After')); throw new Said(isAccessRefusal(x) ? accessText(x) ?? SILENT : typeof b?.error?.message === 'string' ? b.error.message : SILENT, x.code, x.retryAfter);
}
async function get<T>(url: string): Promise<T> { let r: Response; try { r = await pageRead(url, { credentials: 'same-origin', headers: J }) } catch { throw new Said(OFFLINE) } return said<T>(r) }
async function send<T>(path: string, body?: unknown, method = 'POST'): Promise<T> { let r: Response; try { r = await edge.send(BASE + path, { method, headers: body === undefined ? J : { ...J, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }) } catch { throw new Said(OFFLINE) } return said<T>(r) }
/** a service still preparing its figures is asked again after the wait it names (shared/warming.ts); a question is not: it would be paid for twice */
async function warm<T>(ask: () => Promise<T>): Promise<T> { for (let waited = 0; ;) try { return await ask() } catch (e) { const ms = e instanceof Said ? warmDelay(e.code, e.after, waited) : null; if (ms === null) throw e; waited += ms; await new Promise(r => setTimeout(r, ms)) } }
const named = <T extends Screen>(x: T): T => ({ ...x, answer: { ...x.answer, rows: x.answer.rows.map(r => ({ ...r, name: companyName(r.name ?? null) })), ...(x.answer.like?.row ? { like: { ...x.answer.like, row: { ...x.answer.like.row, name: companyName(x.answer.like.row.name ?? null) } } } : {}) } });
/** the names of companies as EDGE writes them */
const whole = <T extends Reply | Again['answer']>(r: T): T => (r.kind === 'screen' ? named(r) : r.kind === 'stock' ? r.facts ? { ...r, facts: { ...r.facts, name: companyName(r.facts.name ?? null) } } : { ...r, about: { ...r.about!, name: companyName(r.about!.name ?? null) } } : r.kind === 'days' ? { ...r, found: { ...r.found, name: companyName(r.found.name ?? null) } } : r) as T;
export const api: Api = {
  start: () => warm(() => get<Start>(`${BASE}/start`)),
  ask: (q, turns, model, level, selected, chat) => send<Reply>('/ask', { q, turns, model, level, chat, ...(selected ? { selected } : {}) }).then(whole),
  history: () => get<{ items: Past[] }>(`${BASE}/history`).then(x => x.items), recall: id => warm(() => get<{ turns: Again[] }>(`${BASE}/history/${id}`)).then(x => x.turns.map(t => ({ ...t, answer: whole(t.answer) }))),
  forget: id => send<{ removed: string[] }>('/history' + (id ? '/' + id : ''), undefined, 'DELETE').then(x => x.removed), restore: ids => send('/history/restore', { ids }),
  patterns: ps => get<(Drawn | null)[]>(`${BASE}/patterns?${new URLSearchParams(ps.map(p => ['p', [p.tf, p.t, p.k, p.st, p.b ?? ''].join()]))}`),
  screen: a => warm(() => send<Screen>('/screen', a)).then(named),
  names: () => warm(() => get<Name[]>(`${BASE}/names`)).then(xs => xs.map(([k, n, more, also]) => [k, n, k === 'stock' ? companyName(more ?? null) : more ?? '', also] as Name)),
  logos: () => readIssuerLogos(() => get('/api/terminal/v1/reference/logos')),
  // the shell opens a page only for its own frame (static/edge-app.js, "edge-nav")
  go: route => { try { parent.postMessage({ type: 'edge-nav', route }, location.origin) } catch { /* not framed */ } },
};
