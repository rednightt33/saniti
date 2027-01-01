/* One call of a model through OpenRouter (chat completions, a strict JSON form). The models offered are those the user named for the AI Screener (2026-12-27: "Model kita mulai dari DeepSeek atau
   Xiaomi saja."; 2026-12-29, UD1007: V4.1 Flash 1214 and 1017 above the first, "Jadikan 1214 default": the first of the list is where a reader starts); how each takes its reasoning is that of market-ai-orc (app/model_choices.py): a level for DeepSeek, on or off for MiMo. OpenRouter chooses the provider; only one that takes the JSON
   form is asked (`require_parameters`), and questions with the same dictionary go to the one that has read it (`session_id`, as market-ai-orc's conversations): kept words cost a third to a fiftieth. No question, answer or key is written to the log. Each one's level is the
   trial's best (verification/screener/ask_trial, 27 December 2026), of 1214 and 1017 that of the DeepSeek tried there. */
import crypto from 'node:crypto';
export interface Message { role: 'system' | 'user' | 'assistant'; content: string }
export interface Reply { text: string; /** the answer reached the limit of its length */ cut: boolean; ms: number; tokens: { in: number; cached: number; out: number }; usd: number; provider: string; /** ms until the first letter came, and the longest it then stood still: what the limits of `callSoon` are held against */ first?: number; gap?: number }
export interface Model { id: string; name: string; levels: string[]; level: string; /** the reasoning a late answer is asked again with: the lightest that reads as well (ask_trial/README.md: DeepSeek Low as High; MiMo without its reasoning reads one in five wrong) */ again: string }
const DEEPSEEK = { levels: ['low', 'high', 'max'], level: 'high', again: 'low' };
export const MODELS: Model[] = [{ id: 'deepseek/deepseek-v4.1-flash-1214', name: 'DeepSeek V4.1 Flash 1214', ...DEEPSEEK }, { id: 'deepseek/deepseek-v4.1-flash-1017', name: 'DeepSeek V4.1 Flash 1017', ...DEEPSEEK }, { id: 'deepseek/deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash', ...DEEPSEEK }, { id: 'xiaomi/mimo-v2.6-flash', name: 'MiMo V2.6 Flash', levels: ['off', 'on'], level: 'on', again: 'on' }];
export const reasoning = (level: string) => level === 'on' || level === 'off' ? { enabled: level === 'on' } : { effort: level };
/** A reply's length, its reasoning included: a full screen is about 700 tokens. On Low the longest of the newest 90 questions was 3,577 and 2 right ones of 326 were over 6,000; one that ran on to 12,000 was cut off all the same, after 40 seconds (ERRORS M1687).
    High and Max reason longer, and keep the room */
const LONGEST = 12_000, SOON = 6_000, longest = (level: string) => level === 'high' || level === 'max' ? LONGEST : SOON;
export class ModelError extends Error { readonly code: string; readonly status: number | null; constructor(code: string, message: string, status: number | null = null) { super(message); this.code = code; this.status = status } }
export interface Client { url: string; key: string; timeoutMs: number; fetch?: typeof fetch; /** gives the call up: its answer is no longer waited for */ stop?: AbortSignal }
const codeOf = (status: number | string): ModelError => new ModelError(Number(status) === 402 ? 'MODEL_CREDIT' : Number(status) === 401 || Number(status) === 403 ? 'MODEL_KEY' : Number(status) === 429 ? 'MODEL_BUSY' : 'MODEL_REFUSED', `the model service answered ${status}`, Number(status) || null);
/** what a call has written so far, its thinking included */
export interface Written { /** when the last of it came; of none yet, when it was asked */ at: number; from: number; /** ms until the first letter */ first: number | null; gap: number; chars: number; /** the answer itself has begun */ answer: boolean }
export const written = (now = performance.now()): Written => ({ at: now, from: now, first: null, gap: 0, chars: 0, answer: false }), /** about how many tokens that is: a token of these models is some four letters */ tokensOf = (w: Pick<Written, 'chars'>): number => Math.round(w.chars / 4);
/** The answer as it is written (server-sent events), put together as the one reply it is without a stream. OpenRouter's "still working" lines are comments and no writing */
async function streamed(body: ReadableStream<Uint8Array>, seen: Written): Promise<any> {
  const read = new TextDecoder(); let rest = '', content = '', finish: string | null = null, out: any = { choices: [{ message: {} }], usage: {} }, any = false;
  const line = (l: string) => { if (!l.startsWith('data:')) return; const d = l.slice(5).trim(); if (!d || d === '[DONE]') return; const x = JSON.parse(d); any = true; if (x.error) throw new ModelError('MODEL_REFUSED', `the model service answered ${x.error.code ?? 502}`, Number(x.error.code) || 502); if (x.provider) out.provider = x.provider; if (x.usage) out.usage = x.usage;
    const c = x.choices?.[0], t = c?.delta ?? {}, said = typeof t.content === 'string' ? t.content : '', more = Array.isArray(t.reasoning_details) ? t.reasoning_details as any[] : [], thought = typeof t.reasoning === 'string' && t.reasoning ? t.reasoning : more.map(d => d?.text ?? d?.summary ?? '').join('') /* the service's own text names reasoning_details; the same words stand in reasoning where it sends both */; if (c?.error) throw new ModelError('MODEL_REFUSED', `the model service answered ${c.error.code ?? 502}`, Number(c.error.code) || 502); if (c?.finish_reason) finish = c.finish_reason; if (!said && !thought && !more.length /* thinking that is not shown is thinking all the same */) return;
    const now = performance.now(); if (seen.first === null) seen.first = now - seen.from; else seen.gap = Math.max(seen.gap, now - seen.at); seen.at = now; seen.chars += said.length + thought.length; if (said.trim()) seen.answer = true; content += said };
  for await (const b of body as unknown as AsyncIterable<Uint8Array>) { rest += read.decode(b, { stream: true }); const ls = rest.split(/\r?\n/); rest = ls.pop()!; ls.forEach(line) } line(rest);
  if (!any) return null; if (finish === null && !content) throw new Error('the stream ended before an answer'); out.choices[0] = { message: { content }, finish_reason: finish }; return out;
}
export async function callModel(c: Client, model: string, level: string, messages: Message[], schema: unknown, /** what it has written so far, for who waits for it */ seen: Written = written()): Promise<Reply> {
  // the same for everyone who asks of one dictionary; it names no person
  const kept = `screen-${crypto.createHash('sha256').update(messages[0]?.content ?? '').digest('hex').slice(0, 16)}`, t0 = performance.now(), body = JSON.stringify({ model, messages, reasoning: reasoning(level), max_tokens: longest(level), temperature: 0, response_format: { type: 'json_schema', json_schema: { name: 'screen', strict: true, schema } }, provider: { require_parameters: true }, session_id: kept, usage: { include: true }, stream: true });
  for (let k = 0; ; k++) {
    if (k) Object.assign(seen, { at: performance.now(), chars: 0, answer: false }); const left = c.timeoutMs - (performance.now() - t0); let r: Response, text = '', x: any = null;
    try { r = await (c.fetch ?? fetch)(`${c.url}/chat/completions`, { method: 'POST', headers: { authorization: `Bearer ${c.key}`, 'content-type': 'application/json' }, body, signal: AbortSignal.any([AbortSignal.timeout(Math.max(1, Math.ceil(left))), ...(c.stop ? [c.stop] : [])]) }); if (r.ok && r.body && /event-stream/i.test(r.headers.get('content-type') ?? '')) x = await streamed(r.body, seen); else text = await r.text() }
    catch (e) { if (c.stop?.aborted) throw new ModelError('MODEL_STOPPED', 'the call was given up'); if (e instanceof ModelError) { if (k < 1 && (e.status === 429 || e.status! >= 500) && performance.now() - t0 < c.timeoutMs / 2) { await new Promise(ok => setTimeout(ok, 700)); continue } throw codeOf(e.status!) } const late = (e as Error).name === 'TimeoutError'; if (!late && k < 1) continue; throw new ModelError(late ? 'MODEL_TIMEOUT' : 'MODEL_UNREACHABLE', late ? `no answer within ${c.timeoutMs} ms` : `the model service could not be reached (${(e as any).cause?.code ?? (e as Error).name})`) }
    if (text) try { x = JSON.parse(text) } catch { /* an error page */ }
    // an error may come inside a 200: the provider failed after OpenRouter had answered
    const status = r.ok ? x?.error?.code ?? x?.choices?.[0]?.error?.code ?? (x?.choices?.length ? 0 : 502) : r.status;
    if (status) { if (k < 1 && (status === 429 || Number(status) >= 500) && performance.now() - t0 < c.timeoutMs / 2) { await new Promise(ok => setTimeout(ok, 700)); continue } throw codeOf(status) }
    const u = x.usage ?? {}, m = x.choices[0].message ?? {}; return { text: typeof m.content === 'string' ? m.content : '', cut: x.choices[0].finish_reason === 'length', ms: Math.round(performance.now() - t0), tokens: { in: u.prompt_tokens ?? 0, cached: u.prompt_tokens_details?.cached_tokens ?? 0, out: u.completion_tokens ?? 0 }, usd: typeof u.cost === 'number' ? u.cost : 0, provider: String(x.provider ?? ''), ...(seen.first === null ? {} : { first: Math.round(seen.first), gap: Math.round(seen.gap) }) };
  }
}

/** how long a call that still writes is waited for once the other has come back cut off */
export const PATIENT_MS = 12_000;
/** When a model is asked a second time, the user's own numbers (2027-01-01, EXEC UD1161: "10 detik blm ada satupun huruf / 10 detik beruturt2 tidak ada tulisan baru / sudah 10k tokeb blm mulai jawaban ditulis"): nothing written for QUIET_MS, from the start or after its last letter, or THOUGHT tokens of
    thinking and no answer begun. Before, any answer that was not whole after 4 s was asked for twice (6 s before 2026-12-30, UD1063), which 137 of 191 questions were: 4 s are some 550 tokens, and a usual answer has 800. On Low a reply ends at SOON tokens, so there THOUGHT is not reached */
export const QUIET_MS = 10_000, THOUGHT = 10_000;
/** One answer, and a second call only where the first stands still or thinks without end (UD937: one question took 215 tokens once and 5,846 another time). The same model is then asked once more (`again`), and the first whole answer is taken; the other call is given up. One that was cut off at its longest is
    no answer while the other still writes: it was taken because it came first, and the good one thrown away (11 of 100 questions of 2026-12-30; ERRORS M1812), so the other has `PATIENT_MS` more. `level`: the reasoning of the answer taken. */
export async function callSoon(c: Client, m: Model, level: string, messages: Message[], schema: unknown, { quiet = QUIET_MS, thought = THOUGHT, patient = PATIENT_MS }: { quiet?: number; thought?: number; patient?: number } = {}): Promise<{ reply: Reply; level: string; /** a second call was made and one given up, which had written about so many tokens */ given?: { tokens: number } }> {
  const t0 = performance.now(), ask = (l: string) => { const stop = new AbortController(), seen = written(); return { stop, seen, answer: callModel({ ...c, timeoutMs: c.timeoutMs - (performance.now() - t0), stop: stop.signal }, m.id, l, messages, schema, seen).then(reply => ({ seen, reply: { ...reply, ms: Math.round(performance.now() - t0) }, level: l })) } };
  const first = ask(level), { seen } = first; let timer: ReturnType<typeof setTimeout>;
  const stuck = new Promise<null>(ok => { const look = () => { const still = performance.now() - seen.at; if (still >= quiet || !seen.answer && tokensOf(seen) >= thought) ok(null); else timer = setTimeout(look, Math.min(250, Math.max(1, quiet - still))) }; look() }), bare = ({ seen: _, ...x }: Awaited<typeof first.answer>) => x, soon = await Promise.race([first.answer, stuck]).finally(() => clearTimeout(timer)); if (soon) return bare(soon);
  const second = ask(m.again), two = [first.answer, second.answer], whole = two.map(p => p.then(async x => { if (x.reply.cut) await new Promise(ok => setTimeout(ok, patient)); return x })), both = Promise.allSettled(two).then(xs => { const x = xs.find(y => y.status === 'fulfilled'); if (!x) throw (xs[0] as PromiseRejectedResult).reason; return (x as PromiseFulfilledResult<Awaited<typeof first.answer>>).value });
  try { const x = await Promise.any([...whole, both]); return { ...bare(x), given: { tokens: tokensOf(x.seen === seen ? second.seen : seen) } } } catch (e) { throw (e as AggregateError).errors[0] } finally { first.stop.abort(); second.stop.abort() }
}

/** US dollars per million tokens of the models offered, from OpenRouter's public list (no key is sent), read again after some hours; null where it cannot be read: the page then shows no price */
export interface Price { in: number; out: number }
export class Prices {
  private at = 0; private held: Record<string, Price> = {}; private going: Promise<void> | null = null; private c: Pick<Client, 'url' | 'fetch'>; private every: number;
  constructor(c: Pick<Client, 'url' | 'fetch'>, every = 6 * 3600_000) { this.c = c; this.every = every }
  /** what is held now; a list that is old is read again beside the answer, and the first is waited for a moment only */
  async now(): Promise<{ at: string | null; of: Record<string, Price> }> {
    if (Date.now() - this.at > this.every && !this.going) this.going = this.read().catch(() => { this.at = Date.now() - this.every + 60_000 }).finally(() => { this.going = null });
    if (!Object.keys(this.held).length && this.going) await Promise.race([this.going, new Promise(ok => setTimeout(ok, 1500))]); return { at: Object.keys(this.held).length ? new Date(this.at).toISOString() : null, of: this.held };
  }
  private async read(): Promise<void> {
    const r = await (this.c.fetch ?? fetch)(`${this.c.url}/models`, { signal: AbortSignal.timeout(10_000) }), x = await r.json() as any; if (!r.ok || !Array.isArray(x?.data)) throw new Error('no list'); const m = (y: unknown) => Math.round(Number(y) * 1e6 * 1e4) / 1e4;
    this.held = Object.fromEntries(x.data.filter((d: any) => MODELS.some(o => o.id === d.id)).map((d: any) => [d.id, { in: m(d.pricing?.prompt), out: m(d.pricing?.completion) }]).filter(([, p]: any) => Number.isFinite(p.in) && Number.isFinite(p.out))); this.at = Date.now();
  }
}
