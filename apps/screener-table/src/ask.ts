/* The AI Screener's questions (POST /v1/ask, CONTRACT.md): what a person sent is checked, a question is asked of the model (chat.ts), and the screen it became is answered by the Screener itself.
   Two limits guard the cost, neither judges a question: so many questions a minute of one person, and so many dollars a day of all (SCREENER_TABLE_ASK_USD).
   The same question about the same figures is read by the model once (UD937, the user 2026-12-27: "ensure efisiensi setiap menjawab pertanyaan ya, cepat, hemat, akurat"): what it was read as is held in memory while the table is
   in use, under a hash of the question and what came before it; the stocks are found anew each time. No question is written down or logged. */
import crypto from 'node:crypto';
import { about } from './about.ts';
import { MAX_QUESTION, MAX_TURNS, SCHEMA, question, stockOf, systemPrompt, WhichStock, type Asked, type Turn } from './chat.ts';
import { FORM, WRITES, exampleOf, explain, usedOf, type Explained } from './explain.ts';
import { MODELS, ModelError, Prices, callSoon, type Client, type Message, type Reply } from './model.ts';
import { Refused, type Ask, type Screener } from './screen.ts';
import { tellWords, type Part, type Told } from './words.ts';
import { without } from '../../edge-bff/ai_screener/src/without.ts';

export const A_MINUTE = 10, WHOLE_MS = 60_000, MAX_SELECTED = 600, HELD = 2000, MOST_AGAIN = 10;
export class NoAnswer extends Error { readonly status: number; readonly code: string; readonly retryS?: number; constructor(status: number, code: string, message: string, retryS?: number) { super(message); this.status = status; this.code = code; this.retryS = retryS } }
const SAID: Record<string, [number, string]> = { MODEL_KEY: [424, 'The AI cannot be asked: its key is refused. The key OPENROUTER_API_KEY has to be renewed.'], MODEL_BUSY: [424, 'The AI is busy. Ask again in a minute.'], MODEL_TIMEOUT: [424, 'The AI took too long. Ask again, or choose a lower reasoning.'], MODEL_UNREACHABLE: [424, 'The AI cannot be reached. Ask again in a minute.'], MODEL_REFUSED: [424, 'The AI could not answer. Ask again, or choose the other model.'] };
export class Questions {
  private client: Client | null; private prices: Prices; private usd: number; private asked = new Map<string, number[]>(); private day = ''; private spent = 0; private prompt: { of: unknown; text: string } | null = null; /** by its hash: what a question was read as, or is being read as */ private held = new Map<string, Promise<Asked>>(); /** what a thing means, in the words written for it, kept the same way */ private told = new Map<string, Promise<Explained & { calls: Reply[] }>>(); private cat: any; private inds: Map<string, any>;
  constructor(cat: any, model: { url: string; key: string } | null, usd: number, fetcher?: typeof fetch) { this.cat = cat; this.inds = new Map(cat.indicators.map((i: any) => [i.id, i])); this.usd = usd; this.client = model ? { ...model, timeoutMs: WHOLE_MS, ...(fetcher ? { fetch: fetcher } : {}) } : null; this.prices = new Prices({ url: model?.url ?? 'https://openrouter.ai/api/v1', ...(fetcher ? { fetch: fetcher } : {}) }) }
  /** the days of the data an answer is of */
  /** `flow`: whether the screen reads broker data, whose day the page then names as well */
  private dates(S: Screener, a?: Ask) { const M = S.table.file.meta, of = new Set<string>([...M.kinds?.flow ?? [], ...M.kinds?.broker ?? []]); return { price: M.price, broker: M.broker, ...(a ? { flow: [...a.conds, ...(a.rank ? [a.rank.c] : []), ...(a.like?.of ?? [])].some(c => of.has(c.i)) } : {}), patterns: Object.fromEntries(Object.entries(S.scans).map(([tf, x]) => [tf, { as_of: x.as_of, finished_at: x.finished_at }])) } }
  async start(S: Screener) { const p = await this.prices.now(); return { on: !!this.client, models: MODELS.map(m => ({ ...m, price: p.of[m.id] ?? null })), prices_at: p.at, dates: this.dates(S), total: S.n, longest: MAX_QUESTION } }
  /** a screen as an answer shows it: its words, the stocks that match and the days of the data */
  screen(S: Screener, a: Ask) { const r = S.screen(a), told: Told = tellWords(a, this.inds, S.table.file.meta.lists ?? [], this.cat.radar, r.avg, r.ref, r.like?.day ?? null), { rows, near, ...rest } = r; return { ask: a, words: told, answer: { ...rest, rows: rows.slice(0, r.match), ...(r.match ? {} : this.loosen(S, a, told)) }, dates: this.dates(S, a) } }
  /** what a request asks, in words, and the days of its data, without its stocks */
  asks(S: Screener, a: Ask) { return { ask: a, words: tellWords(a, this.inds, S.table.file.meta.lists ?? [], this.cat.radar), dates: this.dates(S, a) } }
  /** the days on which one stock met the conditions: their words, and each day with its figures */
  days(S: Screener, t: string, a: Ask) { const r = S.days(t, a); return { stock: t, ask: a, words: tellWords({ ...a, conds: a.conds.map(c => ({ ...c, back: 1 as const })) }, this.inds, S.table.file.meta.lists ?? [], this.cat.radar, {}, r.ref), found: r, dates: this.dates(S, a) } }
  stock(S: Screener, t: string) { return { stock: t, about: about(S, this.cat, t), dates: this.dates(S) } }
  /** questions of a history again: what each was read as is answered from the table in use, no model is asked. One whose request the Screener no longer takes (an indicator that has gone) is told so, the others are answered */
  again(S: Screener, body: any) {
    const xs = body?.turns; if (!Array.isArray(xs) || !xs.length || xs.length > MOST_AGAIN) throw new Refused('turns', `turns must be a list of 1 to ${MOST_AGAIN} answers, each {kind, ask} or {kind, ask, stock} or {kind, stock}.`);
    return { answers: xs.map((t: any) => { try { if (t?.kind === 'screen') return { kind: 'screen', ...this.screen(S, S.ask(t.ask)) }; const stock = stockOf(t?.stock, S); return t.kind === 'stock' ? { kind: 'stock', ...this.stock(S, stock) } : { kind: 'days', ...this.days(S, stock, S.ask(t.ask)) } } catch (e) { if (e instanceof Refused || e instanceof WhichStock) return { kind: 'gone' }; throw e } }) };
  }
  /** where no stock matches: how many would with one part taken off, the most first, and the part the fewest stocks meet by itself. Counted from the same table, no model is asked */
  private loosen(S: Screener, a: Ask, told: Told) {
    const tied = new Set(told.groups?.flatMap(g => g.ids)), word = a.logic === 'any' ? ' and ' : ' or ', parts: Part[] = [...told.stocks, ...told.conds.filter(w => !tied.has(w.id)).map(w => ({ k: 'cond', v: w.id, text: w.text })), ...(told.groups ?? []).map(g => ({ k: 'group', v: g.ids.join(','), text: g.same ? `${g.same}: ${g.own.join(word)}` : g.own.join(word) }))].map(({ k, v, text }) => ({ k, v, text })); if (parts.length < 2) return {};
    const count = (b: Ask | null) => b ? S.count(b) : 0, alone = (p: Part) => { let b: Ask | null = { ...a, rank: undefined }; for (const q of parts) if (q !== p) b = b && without(b, q.k, q.v); return count(b) };
    return { loose: parts.map(p => ({ ...p, n: count(without(a, p.k, p.v)) })).filter(x => x.n).sort((x, y) => y.n - x.n), alone: parts.map(p => ({ ...p, n: alone(p) })).sort((x, y) => x.n - y.n)[0] };
  }
  /** what may be asked for the money: the person's minute, and the day's dollars */
  private may(owner: string) { const now = Date.now(), xs = (this.asked.get(owner) ?? []).filter(t => now - t < 60_000); if (xs.length >= A_MINUTE) throw new NoAnswer(429, 'RATE_LIMITED', `${A_MINUTE} questions a minute at most. Ask again in ${Math.ceil((xs[0] + 60_000 - now) / 1000)} seconds.`, Math.ceil((xs[0] + 60_000 - now) / 1000)); if (this.asked.size > 5000) this.asked.clear(); this.asked.set(owner, [...xs, now]);
    const d = new Date(now + 7 * 3600_000).toISOString().slice(0, 10); if (d !== this.day) { this.day = d; this.spent = 0 } if (this.spent >= this.usd) throw new NoAnswer(429, 'ASK_BUDGET', `The questions of today have cost the US$ ${this.usd} set for a day. Ask again tomorrow, or build the screen in the Screener.`) }
  /** kept while it is read, so the same question asked twice at once is one call; not kept when it failed or was not understood: asking again is then a new try */
  private hold(key: string, a: Promise<Asked>) { const drop = () => { if (this.held.get(key) === a) this.held.delete(key) }; this.held.set(key, a); a.then(x => { if (x.result.kind === 'unread') drop() }, drop); if (this.held.size > HELD) this.held.delete(this.held.keys().next().value!) }
  private turns(xs: unknown, S: Screener): Turn[] { if (xs == null) return []; if (!Array.isArray(xs)) throw new Refused('turns', 'turns must be a list of earlier questions, each {q, ask} or {q, said}; send [] for none.');
    return xs.slice(-MAX_TURNS).map((t: any, k) => { if (typeof t?.q !== 'string') throw new Refused(`turns[${k}].q`, 'q must be the earlier question.'); let stock: string | undefined; if (t.stock) try { stock = stockOf(t.stock, S) } catch (e) { if (e instanceof WhichStock) throw new Refused(`turns[${k}].stock`, e.message); throw e } return { q: t.q.slice(0, MAX_QUESTION), ...(stock ? { stock } : {}), ...(t.ask ? { ask: S.ask(t.ask, `turns[${k}].ask.`), ...(Array.isArray(t.gone) && t.gone.length ? { gone: t.gone.slice(0, 40).map((x: unknown) => String(x).slice(0, 160)) } : {}) } : { said: String(t.said ?? '').slice(0, 300) }) } }) }
  async ask(S: Screener, body: any, owner: string) {
    const q = typeof body?.q === 'string' ? body.q.trim() : ''; if (!q || q.length > MAX_QUESTION) throw new Refused('q', q ? `The question is ${q.length} characters; at most ${MAX_QUESTION}. Ask it shorter.` : 'q must be the question.');
    const m = MODELS.find(x => x.id === (body.model ?? MODELS[0].id)); if (!m) throw new Refused('model', `There is no model ${JSON.stringify(body.model)?.slice(0, 60)} here. Use ${MODELS.map(x => x.id).join(' or ')}.`); const level = body.level ?? m.level; if (!m.levels.includes(level)) throw new Refused('level', `${m.name} takes ${m.levels.join(', ')}.`); const turns = this.turns(body.turns, S);
    const selected = body.selected == null ? '' : typeof body.selected === 'string' && body.selected.length <= MAX_SELECTED ? body.selected.replace(/\s+/g, ' ').trim() : (() => { throw new Refused('selected', `selected must be the text chosen, at most ${MAX_SELECTED} characters.`) })();
    if (!this.client) throw new NoAnswer(424, 'ASK_DISABLED', 'The AI Screener is switched off here: no model key is set.');
    // the dictionary is made once for a table: the same text each time, which the provider keeps (a kept word costs a third)
    if (this.prompt?.of !== S.table) { this.prompt = { of: S.table, text: systemPrompt(this.cat, S) }; this.held.clear(); this.told.clear() } const t0 = performance.now(), c = this.client;
    const key = crypto.createHash('sha256').update(JSON.stringify([m.id, level, q.replace(/\s+/g, ' ').toLowerCase(), turns, selected])).digest('base64'), known = this.held.get(key); let used = level; if (!known) this.may(owner);
    try {
      const call = (lv: string, form: unknown) => async (ms: Message[]) => { const { reply, level: read } = await callSoon({ ...c, timeoutMs: WHOLE_MS - (performance.now() - t0) }, form === FORM ? { ...m, again: lv } : m, lv, ms, form); if (form === SCHEMA) used = read; this.spent += reply.usd; return reply };
      const reading = known ?? question(q, turns, this.cat, S, call(level, SCHEMA), this.prompt.text, selected); if (!known) this.hold(key, reading); const a = await reading, r = a.result, calls = known ? [] : [...a.calls], tries = calls.length, sum = (f: (r: Reply) => number) => calls.reduce((s, r) => s + f(r), 0); let said: Explained | null = null;
      // what something means: the program's own text and a figure of the screen above, written again in the language of the question by a second, short call
      // what the screen above used is the program's to tell: no second call
      if (r.kind === 'explain' && r.above) { const b = turns.findLast(t => t.ask)!.ask!; said = { kind: 'explain', items: [], plain: false, used: usedOf(b, this.screen(S, b).words, r.things, this.cat) } }
      else if (r.kind === 'explain') { const before = turns.findLast(t => t.ask && !t.stock)?.ask, ex = exampleOf(S, before, r.things, this.cat, `${selected} ${q}`), k2 = JSON.stringify([m.id, r.things.map(x => x.id), a.language, ex, q.toLowerCase()]), have = this.told.get(k2), mine: Reply[] = [];
        const going = have ?? explain(r.things, ex, q, a.language, S, async ms => { const x = await call(WRITES, FORM)(ms); mine.push(x); return x }).then(x => ({ ...x, calls: mine })); if (!have) { this.told.set(k2, going); going.then(x => { if (x.plain) this.told.delete(k2) }, () => this.told.delete(k2)); if (this.told.size > HELD) this.told.delete(this.told.keys().next().value!) }
        const { calls: more, ...x } = await going; if (!have) calls.push(...more); said = x }
      const by = { model: m.id, name: m.name, level: used, ms: Math.round(performance.now() - t0), usd: sum(r => r.usd), tokens: { in: sum(r => r.tokens.in), cached: sum(r => r.tokens.cached), out: sum(r => r.tokens.out) }, tries };
      return { language: a.language, by, refused: a.refused.length, ...(r.kind === 'screen' ? { kind: r.kind, note: r.note, ...this.screen(S, r.ask) } : r.kind === 'days' ? { kind: r.kind, note: r.note, ...this.days(S, r.stock, r.ask) } : r.kind === 'stock' ? { kind: r.kind, note: r.note, ...this.stock(S, r.stock) } : r.kind === 'explain' ? said! : r) };
    } catch (e) { if (!(e instanceof ModelError)) throw e; const [status, words] = SAID[e.code] ?? SAID.MODEL_REFUSED; throw new NoAnswer(status, e.code, words) }
  }
}
