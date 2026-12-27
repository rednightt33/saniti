/* What the page asks and is told (apps/screener-table/CONTRACT.md "The AI Screener"; edge-bff app/ai_screener.py). A question, a screen of an answer with a condition taken off, and what the page
   starts with; every figure and every word of a condition is the service's. */
import type { Name } from './names.ts';
import { pageAhead, pageRead } from '../../shared/opening-ask.ts';
import { companyName } from '../../shared/company-name.ts';
import { accessText, edge, isAccessRefusal, readError } from '../../shared/edge-session.ts';
import { readIssuerLogos } from '../../shared/issuer-logos.ts';
import { warmDelay } from '../../shared/warming.ts';

export interface Pattern { t: string; k: string; d: 1 | -1; st: string; b: number | null; g: number | null; to: number | null; age: number }
export interface Cell { ok: boolean; v: number | null; ago: number | null; na?: 1; lim?: number | null; pat?: Pattern[] }
export interface Row { t: string; name: string; sector: string | null; last: number | null; chg: number | null; d5: number | null; adv: number | null; note: string; cells: Record<string, Cell>; radar?: Record<string, boolean> }
/** a condition of a request, as the service takes it; the page only takes one off or hands the whole to the Screener */
export interface Cond { id: string; i: string; f: string; op: string; v: number | null; v2: number | null; n: number; p: Record<string, number>; sh: number; br: string; two: number; pick: string; tf: string; avg?: { k: string; n: string }; ref?: { t: string; d: number } }
export interface Ask { logic: 'all' | 'any' | 'some'; need: number; conds: Cond[]; uni: Record<string, any>; rank?: { c: Cond; dir: 'high' | 'low'; n: number }; like?: { t: string; d: number; of: Cond[]; n: number } }
export interface Words { id: string; text: string; head: string; kind: 'number' | 'line' | 'signal' | 'pattern'; unit: string; tf: string; avg?: { of: string; v: number | null; n: number } }
export interface Part { k: string; v: string; text: string; /** the Radar's lists of a part that asks for some of them */ lists?: { id: string; n: string; text: string }[] }
/** one part of a screen: a condition, a Radar list, a sector ...; `n`: how many stocks match without it */
export interface Off { k: string; v: string; text: string }
/** what a figure is compared with was, on which day, and the percent of stocks that have less */
export interface RefFigure { t: string; v: number | null; day: string | null; above: number | null; bound: number | null }
export interface Told { conds: Words[]; rank: Words | null; stocks: Part[]; like?: { text: string; t: string; figures: Words[] } | null }
/** the days on which one stock met the conditions */
export interface Days { t: string; name: string; days: { day: string; ago: number; chg: number | null; since: number | null; v: Record<string, number | null> }[]; of: number; from: string | null; to: string | null; best?: { day: string; v: number }; ref?: Record<string, RefFigure> }
/** one stock through every filter (apps/screener-table/src/about.ts) */
export interface About { t: string; name: string; sector: string | null; industry: string | null; last: number | null; chg: number | null; d5: number | null; adv: number | null; cap: number | null; note: string; of: number; filters: { k: 'preset' | 'radar'; id: string; n: string; why: string; count: number; ask: Ask }[]; near: { id: string; n: string; lacks: string[]; ask: Ask }[]; patterns: (Pattern & { tf: string; n: string })[]; signals: { text: string; count: number; ask: Ask }[]; edges: { text: string; sub: string; v: number; unit: string; above: number; ask: Ask }[] }
export interface Dates { price: string; broker: string | null; patterns: Record<string, { as_of: string; finished_at: string }> }
export interface Screen { ask: Ask; words: Told; answer: { rows: Row[]; match: number; eligible: number; total: number; rank?: { v: number | null; of: number; bound: number | null }; /** where nothing matches: what is found with one part taken off, the most first; `alone`: the part the fewest stocks meet */ loose?: (Off & { n: number })[]; alone?: Off & { n: number }; ref?: Record<string, RefFigure>; like?: { row: Row | null; day: string | null; v: Record<string, number | null>; of: number } }; dates: Dates }
export interface By { model: string; name: string; level: string; ms: number; usd: number; tries: number }
export type Reply = { language: 'id' | 'en'; by: By } & (({ kind: 'screen'; note: string } & Screen) | { kind: 'days'; note: string; stock: string; ask: Ask; words: Told; found: Days; dates: Dates } | { kind: 'stock'; note: string; stock: string; about: About; dates: Dates } | { kind: 'ask'; question: string; choices: { title: string; detail: string }[] } | { kind: 'cannot'; missing: string[]; note: string } | { kind: 'unread' });
export interface Model { id: string; name: string; levels: string[]; level: string; price: { in: number; out: number } | null }
export interface Start { on: boolean; models: Model[]; prices_at: string | null; dates: Dates; total: number; longest: number }
export interface Turn { q: string; ask?: Ask; said?: string; gone?: string[]; stock?: string }
export interface Api { start(): Promise<Start>; ask(q: string, turns: Turn[], model: string, level: string, selected?: string): Promise<Reply>; screen(a: Ask): Promise<Screen>; logos(): Promise<Record<string, string>>; /** what can be chosen with @, its names in capitals (the user 2026-12-27: "@BANKS capslock jadi rapih") */ names(): Promise<Name[]>; go(route: string): void }

export class Said extends Error { code?: string; after?: number | null; constructor(m: string, code?: string, after?: number | null) { super(m); this.code = code; this.after = after } }
edge.ahead = pageAhead();
export const BASE = '/api/ai-screener/v1';
const OFFLINE = 'EDGE could not be reached. Check your connection, then ask again.', SIGNED_OUT = 'Your EDGE session ended. Sign in again, then open the AI Screener.', SILENT = 'The AI Screener did not answer. Ask again in a minute.', J = { accept: 'application/json' };
async function said<T>(r: Response): Promise<T> {
  let b: any = null; try { b = await r.json() } catch { b = null } if (r.ok) return b as T; if (r.status === 401) throw new Said(SIGNED_OUT);
  const x = readError(r.status, b, r.headers.get('Retry-After')); throw new Said(isAccessRefusal(x) ? accessText(x) ?? SILENT : typeof b?.error?.message === 'string' ? b.error.message : SILENT, x.code, x.retryAfter);
}
async function get<T>(url: string): Promise<T> { let r: Response; try { r = await pageRead(url, { credentials: 'same-origin', headers: J }) } catch { throw new Said(OFFLINE) } return said<T>(r) }
async function send<T>(path: string, body: unknown): Promise<T> { let r: Response; try { r = await edge.send(BASE + path, { method: 'POST', headers: { ...J, 'content-type': 'application/json' }, body: JSON.stringify(body) }) } catch { throw new Said(OFFLINE) } return said<T>(r) }
/** a service still preparing its figures is asked again after the wait it names (shared/warming.ts); a question is not: it would be paid for twice */
async function warm<T>(ask: () => Promise<T>): Promise<T> { for (let waited = 0; ;) try { return await ask() } catch (e) { const ms = e instanceof Said ? warmDelay(e.code, e.after, waited) : null; if (ms === null) throw e; waited += ms; await new Promise(r => setTimeout(r, ms)) } }
const named = <T extends Screen>(x: T): T => ({ ...x, answer: { ...x.answer, rows: x.answer.rows.map(r => ({ ...r, name: companyName(r.name ?? null) })), ...(x.answer.like?.row ? { like: { ...x.answer.like, row: { ...x.answer.like.row, name: companyName(x.answer.like.row.name ?? null) } } } : {}) } });
export const api: Api = {
  start: () => warm(() => get<Start>(`${BASE}/start`)),
  ask: (q, turns, model, level, selected) => send<Reply>('/ask', { q, turns, model, level, ...(selected ? { selected } : {}) }).then(r => r.kind === 'screen' ? named(r) : r.kind === 'stock' ? { ...r, about: { ...r.about, name: companyName(r.about.name ?? null) } } : r.kind === 'days' ? { ...r, found: { ...r.found, name: companyName(r.found.name ?? null) } } : r),
  screen: a => warm(() => send<Screen>('/screen', a)).then(named),
  names: () => warm(() => get<Name[]>(`${BASE}/names`)).then(xs => xs.map(([k, n, more, also]) => [k, n.toUpperCase(), k === 'stock' ? companyName(more ?? null) : more ?? '', also] as Name)),
  logos: () => readIssuerLogos(() => get('/api/terminal/v1/reference/logos')),
  // the shell opens a page only for its own frame (static/edge-app.js, "edge-nav")
  go: route => { try { parent.postMessage({ type: 'edge-nav', route }, location.origin) } catch { /* not framed */ } },
};
