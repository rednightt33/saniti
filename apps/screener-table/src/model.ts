/* One call of a model through OpenRouter (chat completions, a strict JSON form). The models offered are the two the user named for the AI Screener (2026-12-27: "Model kita mulai dari DeepSeek atau
   Xiaomi saja."); how each takes its reasoning is that of market-ai-orc (app/model_choices.py): a level for DeepSeek, on or off for MiMo. OpenRouter chooses the provider; only one that takes the JSON
   form is asked (`require_parameters`), and questions with the same dictionary go to the one that has read it (`session_id`, as market-ai-orc's conversations): kept words cost a third to a fiftieth. No question, answer or key is written to the log. The first model and each one's
   level are the trial's best (verification/screener/ask_trial, 27 December 2026). */
import crypto from 'node:crypto';
export interface Message { role: 'system' | 'user' | 'assistant'; content: string }
export interface Reply { text: string; /** the answer reached the limit of its length */ cut: boolean; ms: number; tokens: { in: number; cached: number; out: number }; usd: number; provider: string }
export interface Model { id: string; name: string; levels: string[]; level: string }
export const MODELS: Model[] = [{ id: 'deepseek/deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash', levels: ['low', 'high', 'max'], level: 'high' }, { id: 'xiaomi/mimo-v2.6-flash', name: 'MiMo V2.6 Flash', levels: ['off', 'on'], level: 'on' }];
export const reasoning = (level: string) => level === 'on' || level === 'off' ? { enabled: level === 'on' } : { effort: level };
/** a reply's length, its reasoning included: a full screen is about 700 tokens */
const LONGEST = 12_000;
export class ModelError extends Error { readonly code: string; readonly status: number | null; constructor(code: string, message: string, status: number | null = null) { super(message); this.code = code; this.status = status } }
export interface Client { url: string; key: string; timeoutMs: number; fetch?: typeof fetch }
export async function callModel(c: Client, model: string, level: string, messages: Message[], schema: unknown): Promise<Reply> {
  // the same for everyone who asks of one dictionary; it names no person
  const kept = `screen-${crypto.createHash('sha256').update(messages[0]?.content ?? '').digest('hex').slice(0, 16)}`, t0 = performance.now(), body = JSON.stringify({ model, messages, reasoning: reasoning(level), max_tokens: LONGEST, temperature: 0, response_format: { type: 'json_schema', json_schema: { name: 'screen', strict: true, schema } }, provider: { require_parameters: true }, session_id: kept, usage: { include: true } });
  for (let k = 0; ; k++) {
    const left = c.timeoutMs - (performance.now() - t0); let r: Response, text: string;
    try { r = await (c.fetch ?? fetch)(`${c.url}/chat/completions`, { method: 'POST', headers: { authorization: `Bearer ${c.key}`, 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(Math.max(1, Math.ceil(left))) }); text = await r.text() }
    catch (e) { const late = (e as Error).name === 'TimeoutError'; if (!late && k < 1) continue; throw new ModelError(late ? 'MODEL_TIMEOUT' : 'MODEL_UNREACHABLE', late ? `no answer within ${c.timeoutMs} ms` : `the model service could not be reached (${(e as any).cause?.code ?? (e as Error).name})`) }
    let x: any = null; try { x = JSON.parse(text) } catch { /* an error page */ }
    // an error may come inside a 200: the provider failed after OpenRouter had answered
    const status = r.ok ? x?.error?.code ?? x?.choices?.[0]?.error?.code ?? (x?.choices?.length ? 0 : 502) : r.status;
    if (status) { if (k < 1 && (status === 429 || Number(status) >= 500) && performance.now() - t0 < c.timeoutMs / 2) { await new Promise(ok => setTimeout(ok, 700)); continue } throw new ModelError(status === 401 || status === 402 || status === 403 ? 'MODEL_KEY' : status === 429 ? 'MODEL_BUSY' : 'MODEL_REFUSED', `the model service answered ${status}`, Number(status) || null) }
    const u = x.usage ?? {}, m = x.choices[0].message ?? {}; return { text: typeof m.content === 'string' ? m.content : '', cut: x.choices[0].finish_reason === 'length', ms: Math.round(performance.now() - t0), tokens: { in: u.prompt_tokens ?? 0, cached: u.prompt_tokens_details?.cached_tokens ?? 0, out: u.completion_tokens ?? 0 }, usd: typeof u.cost === 'number' ? u.cost : 0, provider: String(x.provider ?? '') };
  }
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
