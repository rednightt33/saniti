/* Asks every question of questions.mjs of each model and level through the service's own code (src/chat.ts, src/model.ts) and prints the answers, one line each. It holds the names of the sectors,
   indices and brokers (names.json, made by names.ts) and no figure: what an answer finds is worked out later, by grade.ts. Run by job.py on Railway, where the key is. */
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA, question, read, systemPrompt } from '../../../apps/screener-table/src/chat.ts';
import { bookOf, coinOf, isCoin, questionOfCoin, turnsOfCoin } from '../../../apps/screener-table/src/coin.ts';
import { FORM, WRITES, explain } from '../../../apps/screener-table/src/explain.ts';
import { MODELS, ModelError, callSoon, type Reply } from '../../../apps/screener-table/src/model.ts';
import { PERIOD } from '../../../apps/screener-table/src/holders.ts';
import { heldKey } from '../../../apps/screener-table/src/page-pnl.ts';
import { withPatterns } from '../../../apps/screener-table/src/patterns.ts';
import { Bars } from '../../../apps/screener-table/src/prices.ts';
import { Flows } from '../../../apps/screener-table/src/flows.ts';
import { Screener } from '../../../apps/screener-table/src/screen.ts';
import { saidOf } from './questions.mjs';

// which questions: a file of this folder (questions, wide, like)
const { Q } = await import(`./${process.env.TRIAL_SET || 'questions'}.mjs`) as { Q: any[] };
const here = import.meta.dirname, names = JSON.parse(fs.readFileSync(path.join(here, 'names.json'), 'utf8')), cat = withPatterns(JSON.parse(fs.readFileSync(path.join(here, '../../../apps/screener-table/catalog.json'), 'utf8'))) as any;
const HELD_OVER = Object.keys(PERIOD);
const S = Object.assign(new Screener({ file: { id: 'names', meta: { rows: (names.stocks ?? []).map(([ticker, name, sector, industry]: string[]) => ({ ticker, name, sector, industry, remarks: [] })), same: {}, waiting: {}, empty: [], held: Object.fromEntries(HELD_OVER.map(p => [p, null])) /* what each broker holds is there, by its periods alone (holders.ts) */, ...names.meta }, index: Object.fromEntries(HELD_OVER.map(p => [heldKey(p, 'YP'), 0])) }, at: new Map((names.stocks ?? []).map((x: [string, string], k: number) => [x[0], k])), read: () => null, width: () => 21 } as any, cat), { has: () => true, names: (f: string) => names.lists[f], range: (i: string, f: string) => names.ranges?.[`${i}.${f}`] ?? null });
// the broker sums and the prices are there by their days alone, as in the service: two days and whose clients can be asked; no figure is read here
const dated = (proto: object, days: unknown[]) => Object.assign(Object.create(proto), { k: { days } }); S.flows = dated(Flows.prototype, (names.flow_days ?? []).map((date: string) => ({ date }))) as any; S.bars = dated(Bars.prototype, names.price_days ?? []) as any;
// two versions of the text are compared at one provider alone, one call a question: the provider by itself doubles the words thought and the time (M1545; EXEC UD1082: 800 against 2,080 for the same text)
const at = (process.env.TRIAL_PROVIDER ?? '').trim(), pinned: typeof fetch = (u, o) => fetch(u, { ...o, body: JSON.stringify({ ...JSON.parse(String(o?.body)), provider: { require_parameters: true, only: [at], allow_fallbacks: false } }) }), only1 = at ? { fetch: pinned } : {}, slow = at ? [{ quiet: 60_000 }] as const : [] as const;
const prompt = systemPrompt(cat, S), key = (process.env.OPENROUTER_API_KEY ?? '').trim(), only = (process.env.TRIAL_RUNS ?? '').split(',').filter(Boolean), ids = (process.env.TRIAL_IDS ?? '').split(',').filter(Boolean), say = (x: unknown) => console.log('OUT ' + JSON.stringify(x));
const runs = MODELS.flatMap(m => m.levels.map(level => ({ m, level, run: [m.id.split('/')[0], /-(\d{4})$/.exec(m.id)?.[1], level].filter(Boolean).join('-') /* deepseek-low, deepseek-1214-low */ }))).filter(x => only.includes(x.run));
say({ key: key ? key.includes('$') ? 'a reference not resolved' : 'there' : 'missing', prompt: prompt.length, runs: runs.map(x => x.run), questions: Q.length });
for (const { m, level, run } of runs) {
  const xs = Q.filter(x => !ids.length || ids.includes(x[0] as string)), t0 = Date.now();
  // a question that goes on from another one of the set (x[5], its id): the conversation as the page sends it, from what that one was read as
  const turnsOf = new Map<string, any[]>(), went = new Map<string, () => void>(), waits = new Map<string, Promise<void>>(xs.map(x => [x[0], new Promise<void>(ok => went.set(x[0], ok))])), turnOf = (q: string, r: any) => r.kind === 'screen' ? [{ q, ask: r.ask }] : r.kind === 'table' ? [{ q, ask: r.ask, table: r.table }] : r.kind === 'days' ? [{ q, stock: r.stock, ask: r.ask, alike: r.alike, seek: r.seek }] : r.kind === 'measure' ? [{ q, ask: r.ask, measure: r.measure }]: r.kind === 'stock' ? [{ q, stock: r.stock }] : r.kind === 'ask' ? [{ q, said: r.question }] : [];
  const askOne = async (x: any) => { try { await asked(x) } finally { went.get(x[0])!() } };
  const asked = async (x: any) => {
    const [id, q, , before, selected, on, chart] = x; /* `chart`: asked over one, as the Terminal's chat sends it (src/on-chart.ts) */ if (on) await waits.get(on); const turns = on ? turnsOf.get(on) ?? [] : (before ?? []).map((b: any) => Array.isArray(b) ? b : [b.q, b]).map(([bq, s, gone]: any) => s?.q ? s /* a turn as the page sends it */ : typeof s === 'string' ? { q: bq, said: s } : s.stock ? { q: bq, stock: s.stock } : { q: bq, ask: read(saidOf(s) as any, cat, S).ask, ...(gone ? { gone } : {}) }), replies: Reply[] = [], read1: string[] = [];
    try {
      const call = async (ms: any) => { const x = await callSoon({ url: 'https://openrouter.ai/api/v1', key, timeoutMs: 60_000, ...only1 }, m, level, ms, SCHEMA, ...slow); replies.push(x.reply); read1.push(x.level); return x.reply }, coin = chart && isCoin(chart.t) ? bookOf(cat, coinOf(chart)!) : null, a: any = coin ? await questionOfCoin(q, turnsOfCoin(coin, turns), coin, S, call, prompt, selected) /* over a coin's chart (src/coin.ts) */ : await question(q, turns, cat, S, call, prompt, selected, undefined, chart ? { on: chart } : {}); if (coin && a.result.kind === 'days') a.result.stock = coin.coin.t; turnsOf.set(id, [...turns, ...turnOf(q, a.result)].slice(-4));
      if (a.result.kind === 'explain' && a.result.above) { say({ run, id, q, kind: 'explain', wrote: replies.map(r => r.text), above: true, ids: a.result.things.map(x => x.id), texts: [], tries: 0, refused: a.refused, ms: a.calls.reduce((s, r) => s + r.ms, 0), usd: a.calls.reduce((s, r) => s + r.usd, 0), tokens: a.calls.map(r => r.tokens) }); return }
      // what something means: the second call, with an example of the trial's own (it holds no figures)
      if (a.result.kind === 'explain') { const calls: Reply[] = [], things = a.result.things, fl = things.find(x => x.id === 'FL11'), ex = fl && before ? { id: 'FL11', t: 'SIDO', figure: '53.7%', of: 'Net buying, % of value (broker RX, 5 days)' } : null, x = await explain(things, ex, q, a.language, S, async ms => { const y = await callSoon({ url: 'https://openrouter.ai/api/v1', key, timeoutMs: 60_000 }, { ...m, again: WRITES }, WRITES, ms, FORM); calls.push(y.reply); return y.reply }); say({ run, id, q, kind: 'explain', wrote: [...replies, ...calls].map(r => r.text), ids: things.map(x => x.id), texts: x.items.map(y => y.text), plain: x.plain, tries: calls.length, ms: [...a.calls, ...calls].reduce((s, r) => s + r.ms, 0), of: calls.map(r => r.ms), usd: [...a.calls, ...calls].reduce((s, r) => s + r.usd, 0), tokens: [...a.calls, ...calls].map(r => r.tokens) }); return }
      say({ run, id, kind: a.result.kind, texts: replies.map(r => r.text), result: a.result, language: a.language, refused: a.refused, ms: a.calls.reduce((s, r) => s + r.ms, 0), usd: a.calls.reduce((s, r) => s + r.usd, 0), tokens: a.calls.map(r => r.tokens), by: a.calls.map(r => r.provider), level: read1 });
    } catch (e) { say({ run, id, kind: 'failed', error: e instanceof ModelError ? e.code + ' ' + e.message : String(e).slice(0, 200), text: replies.at(-1)?.text.slice(0, 2000) }) }
  };
  // the first alone, so that the others find the dictionary in the provider's cache
  await askOne(xs[0]); let next = 1;
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < xs.length) await askOne(xs[next++]) }));
  say({ run, seconds: Math.round((Date.now() - t0) / 1000) });
}
