/* What a thing of the Screener means (UD939, the user 27 December 2026: "jelaskan maksudnya apa % net buying"; "seharusnya sudah ada katalog ya di backend, so that AI can refer to this"): an indicator, a preset, a Radar
   list or a broker. The question's reading (chat.ts) says which one; the program takes its own text from the catalog, and a figure of the screen above as the example; the model is given these alone and writes them again in the
   language of the question. What it writes is checked: a number, or a stock's code, that stands in neither is refused, once with the reason, and then the catalog's own words are shown. */
import { byBrokers } from './own.ts';
import { condsOf } from './free-parts.ts';
import { isOwnFig, type MeasureAsk, type MeasureTold } from './measure.ts';
import { figureT } from '../../edge-bff/ai_screener/src/measure-words.ts';
import { notOurs } from './own-words.ts';
import { presetAsk } from './about.ts';
import { ownNames } from './names.ts';
import { isPattern, lookOf } from './patterns.ts';
import { Refused, type Ask, type Cond, type Screener } from './screen.ts';
import { figureOf, tellWords, titleOf, type Told } from './words.ts';
import type { Message, Reply } from './model.ts';
import { CANDLES } from './facts.ts';
import { dayT } from './idle.ts';
import type { TableAsk } from './chat.ts';

/** in `what`: the screen above itself, what it used and with which settings ("standard deviation yang dipakai apa?") */
export const ABOVE = 'screen';

/** the reasoning of the call that writes: none. The text is there and its numbers are checked; with it, five words were thought for each one written */
export const WRITES = 'off';
export const MOST = 3, LONGEST_TEXT = 900;
/** `facts`: the program's sentences about it */
export interface Thing { id: string; n: string; facts: string[] }
export interface Example { id: string; t: string; figure: string; of: string }
export interface Explained { kind: 'explain'; items: { n: string; text: string }[]; /** the catalog's own words, not written again */ plain: boolean; used?: Used }
/** what the screen above used: itself with its words, how each of its figures is worked out, and what was asked about that it does not use */
export interface Used { ask: Ask; words: Told; how: { n: string; text: string }[]; not: string[] }

/** the text beside an indicator tells of its field as well ("Compares today's figure with your number."): that is of the Screener's form, not of what it means */
export const meaning = (t: string) => t.split(/(?<=[.!?])\s+/).filter(x => !/^Compares\b/.test(x)).join(' ') || t;
/** what the ids stand for; a name of the lists is taken as well as its id */
export function thingsOf(ids: unknown, S: Screener, cat: any): Thing[] {
  const xs = [...new Set((Array.isArray(ids) ? ids : []).map(x => String(x).trim()).filter(Boolean))]; if (!xs.length || xs.length > MOST) throw new Refused('what', `With answer "explain" what holds 1 to ${MOST} ids: of an indicator (I13), a Radar list (S1), a preset by its name, a broker by its code (YP). It holds ${xs.length}.`);
  const own = ownNames(S, cat), M = S.meta(false) as any, inds = new Map<string, any>(cat.indicators.map((i: any) => [i.id, i])), same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  return xs.map(x => {
    const id = inds.has(x) || cat.radar.some((r: any) => r.id === x) ? x : own.get(x.replace(/^@/, '').toLowerCase()) ?? x, i = inds.get(id) ?? cat.indicators.find((y: any) => same(y.id, id) || same(y.n, id)) ?? ((ys: any[]) => ys.length === 1 ? ys[0] : undefined)(cat.indicators.filter((y: any) => S.has(y.id) && [y.h, y.s].some(t => t && same(t, id)))) /* its short name, where one alone has it: "RSI" */;
    if (i && isPattern(i.id)) return { id: i.id, n: i.n, facts: [...lookOf(i.id) ?? [i.desc], i.how.split(' Active is ')[0]] };
    if (i) { const who = i.p.find((p: any) => p.k === 'who')?.o.map((o: any) => o.t); return { id: i.id, n: i.n, facts: [i.desc, meaning(i.how), ...(who ? [`It can be of: ${who.join(', ')}.`] : []), ...(i.fix ? [`Worked out with: ${i.fix}.`] : [])] } }
    const r = cat.radar.find((y: any) => same(y.id, id) || same(y.n, id)); if (r) return { id: r.id, n: `Radar: ${r.n}`, facts: [r.why, `Levels: ${r.lv.map((l: any) => `${l[0]}, ${l[1]}`).join('; ')}.`] };
    const p = cat.presets.find((y: any) => same(y.id, id) || same(y.n, id)); if (p) return { id: p.id, n: p.n, facts: [p.why, `Its conditions together: ${tellWords(presetAsk(p, S, cat), inds, M.lists ?? [], cat.radar).conds.map(w => w.text).join('; ')}.`] };
    const b = M.brokers.find((y: any) => same(y.code, id)); if (b) return { id: b.code, n: `Broker ${b.code}`, facts: [`${b.code} is the broker ${b.name}.`, ...(b.cls ? [`Its clients, as EDGE classes them: ${b.cls}.`] : [])] };
    // an everyday word ("akumulasi") is no id, and stands in the names of several things: they are named, so that the second answer is no guess and no "cannot"
    const w = x.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim(), stem = w.length > 5 ? w.slice(0, w.length - 2).replace(/k(?=u)/, '') : w, all = (z: string) => { const has = (...t: string[]) => z.length > 2 && t.some(y => y.toLowerCase().includes(z)); return [...cat.presets.filter((p: any) => has(p.n)).map((p: any) => `${p.n} (a preset)`), ...cat.radar.filter((r: any) => has(r.n)).map((r: any) => `${r.id} ${r.n}`), ...cat.indicators.filter((y: any) => S.has(y.id) && has(y.n, y.h ?? '', ...(y.y ?? []))).map((y: any) => `${y.id} ${y.n}`)].slice(0, 5) }, own1 = all(w), near = own1.length ? own1 : all(stem);
    throw new Refused('what', `There is no ${JSON.stringify(x.slice(0, 40))} in the dictionary.${near.length ? ` These have the word: ${near.join(', ')}.` : ''} Write the id at the start of a line of the dictionary (FL11), the id of the indicator an everyday word is read as, a Radar list's (S1), a preset's name, a broker's code (YP), or answer "cannot" when the dictionary does not have it.`);
  });
}
/** the settings of a screen's figures, those left as they are included: the program's own words, so what was not used is never said to be */
export function usedOf(a: Ask, words: Told, things: Thing[], cat: any): Used {
  const cs: Cond[] = [...a.conds, ...(a.rank ? [{ ...a.rank.c, id: 'rank' } as Cond] : []), ...(a.like?.of ?? [])], by = new Map<string, any>(cat.indicators.map((i: any) => [i.id, i]));
  const how = cs.map(c => settingsT(c, by.get(c.i)));
  return { ask: a, words, how: how.filter((x, k) => x.text && how.findIndex(y => y.n === x.n && y.text === x.text) === k), not: things.filter(x => !cs.some(c => c.i === x.id)).map(x => x.n) };
}
/** a figure with the settings it is read with, and its candles */
const settingsT = (c: Cond, i: any): { n: string; text: string } => { const set = i.p.filter((q: any) => !q.sum || c.p[q.k]).map((q: any) => { const o = q.o[c.p[q.k]]; return `${q.l}: ${o.t}${o.b && c.br ? ` (${c.br})` : ''}` }); return { n: i.n, text: [...set, ...(isPattern(i.id) || set.length || c.tf !== 'daily' ? [`Timeframe: ${c.tf === 'daily' ? '1D' : c.tf}`] : []), ...(i.fix ? [i.fix] : [])].join(' · ') } };
/** What the table or the chart above used, asked about ("itu timeframe berapa?"): its own figures, candles and days. The screen before it was told in its place, and with none before it nothing was (ERRORS M1674) */
export function usedInTable(S: Screener, a: Ask, t: TableAsk, words: Told, cat: any, id: boolean): { n: string; text: string }[] {
  if (t.free) t = { ...t, figures: condsOf(t.free), averages: t.free.cols.flatMap(c => 'avg' in c ? [c.avg] : 'br' in c ? [{ who: 'Every broker' as const }] : []) }; if (!t.averages?.length) t = { ...t, averages: undefined };
  const by = new Map<string, any>(cat.indicators.map((i: any) => [i.id, i])), M = S.table.file.meta as any, tfs = [...new Set(t.figures.map(c => c.tf))], candles = (tf: string) => CANDLES[tf]?.[id ? 'id' : 'en'] ?? tf, and = (xs: string[]) => xs.join(id ? ' dan ' : ' and '), flow = !!t.averages || t.figures.some(c => byBrokers(by.get(c.i), c.f)), only = a.uni.only, conds = words.conds.map(w => w.text);
  const days = [...(tfs.length || !flow ? [id ? `harga sampai ${dayT(M.price, true)}` : `prices to ${dayT(M.price)}`] : []), ...(flow ? [id ? `data broker sampai ${dayT(S.flows?.last ?? M.broker, true)}` : `broker data to ${dayT(S.flows?.last ?? M.broker)}`] : [])].join(', ');
  return [{ n: only.length === 1 ? only[0] : id ? 'Jawaban di atas' : 'The answer above', text: id ? `${tfs.length ? `Dibaca dari candle ${and(tfs.map(candles))}; ` : ''}${days}. ${conds.length ? `Syarat yang dipakai: ${conds.join('; ')}.` : 'Tidak ada syarat yang menyaring sahamnya.'}` : `${tfs.length ? `Read on ${and(tfs.map(candles))} candles; ` : ''}${days}. ${conds.length ? `Its conditions: ${conds.join('; ')}.` : 'No condition narrows its stocks.'}` }, ...t.figures.map(c => settingsT(c, by.get(c.i))).filter((x, k, xs) => x.text && xs.findIndex(y => y.n === x.n && y.text === x.text) === k)];
}
/** the same of an answer of the calculator: its parts, the candles it was read on, and the settings of its indicators */
export function usedInMeasure(S: Screener, a: Ask, m: MeasureAsk, parts: string[], cat: any, id: boolean): { n: string; text: string }[] {
  const by = new Map<string, any>(cat.indicators.map((i: any) => [i.id, i])), M = S.table.file.meta as any, cs = [...a.conds, ...('own' in m.fig ? [] : [m.fig])], tf = cs[0]?.tf ?? 'daily', flow = cs.some(c => S.ofBrokers(c)), days = [id ? `harga sampai ${dayT(M.price, true)}` : `prices to ${dayT(M.price)}`, ...(flow ? [id ? `data broker sampai ${dayT(S.flows?.last ?? M.broker, true)}` : `broker data to ${dayT(S.flows?.last ?? M.broker)}`] : [])].join(', ');
  return [{ n: m.of.join(', '), text: `${id ? 'Dihitung dari candle' : 'Worked out on'} ${CANDLES[tf]?.[id ? 'id' : 'en'] ?? tf}${id ? '' : ' candles'}; ${days}. ${id ? 'Bagiannya' : 'Its parts'}: ${parts.filter(p => !m.of.includes(p)).join(', ')}.` }, ...cs.filter(c => by.has(c.i) && !['chg_1d_pct', 'last'].includes(c.i)).map(c => settingsT(c, by.get(c.i))).filter((x, k, xs) => x.text && xs.findIndex(y => y.n === x.n && y.text === x.text) === k)];
}
/** What the calculator told above, as the example of what its figure means: of ARTO "untuk ARTO apa artinya" got the general text again, for its figure stands in `measure` and no condition holds it (ERRORS M1978). Its own sentence, and the turning points it showed */
export function exampleIn(S: Screener, m: MeasureAsk, x: MeasureTold, things: Thing[], cat: any): Example | null {
  if (isOwnFig(m.fig) || m.against) return null; const f = m.fig, n = x.names.find(y => y.m); if (!n?.m || !things.some(y => y.id === f.i)) return null; const i = cat.indicators.find((y: any) => y.id === f.i), at = (d: string) => dayT(d, false, x.pack.now), val = (v: number) => figureT(v, x.pack.fig.u, false), way = n.m.way?.filter(w => w.k === 'high' || w.k === 'low').map(w => `its ${w.k === 'high' ? 'highest' : 'lowest'} was ${val(w.v)} on ${at(w.at)}`) ?? [];
  return { id: f.i, t: n.t, figure: [x.says.en.replace(/<[^>]+>/g, '').trim(), ...way].join(' ; '), of: titleOf(f, i) };
}
/** a figure of the screen above as the example: of the stock the question names, else the first of the answer; none where the screen holds no such figure */
export function exampleOf(S: Screener, a: Ask | null | undefined, things: Thing[], cat: any, heard: string): Example | null {
  if (!a) return null; const c: Cond | undefined = [...a.conds, ...(a.rank ? [{ ...a.rank.c, id: 'rank' }] : [])].find(c => things.some(x => x.id === c.i)); if (!c) return null;
  const i = cat.indicators.find((x: any) => x.id === c.i), f = i.f.find((x: any) => x.k === c.f); if (f.kind !== 'number') return null;
  const r = S.screen(a), rows = r.rows.slice(0, r.match).filter(x => typeof x.cells[c.id]?.v === 'number'), up = c.op === 'lt' || c.op === 'xd' || a.rank?.dir === 'low' ? 1 : -1, said = new Set(heard.toUpperCase().match(/[A-Z0-9-]+/g) ?? []);
  const x = rows.find(x => said.has(x.t)) ?? rows.sort((p, q) => (p.cells[c.id].v! - q.cells[c.id].v!) * up)[0]; return x ? { id: c.i, t: x.t, figure: figureOf(x.cells[c.id].v!, i, f, c), of: titleOf(c, i) } : null;
}

export const FORM = { type: 'object', properties: { texts: { type: 'array', items: { type: 'string' } } }, required: ['texts'], additionalProperties: false };
const RULES = `A person who looks for Indonesian stocks (IDX) with a screen asks what something in it means. You are given what the program itself says about it, in English. Tell it in the language named the way a friend who knows it would say it to someone new, not as a translation: what it is, then how to read it. Two to four short sentences for each thing, 25 to 60 words. Begin with the matter itself, not with its name as a title, a greeting or the question.
- Say only what the text says. Nothing it does not say, no advice, no forecast, nothing about whether a stock is good.
- Where the question takes it as certain that the price then rises or falls ("pasti naik kan?"), your first words say that it is not: this tells what has happened, not what comes.
- "This group", "they" in the text are those the line "Here" names (a broker, foreigners): name them, never the line. Without that line: whoever is chosen. Leave out "Worked out with" unless the question asks how it is worked out.
- Words people here use stay as they are: net buy, breakout, oversold, support, volume.
- A number may stand in your answer only when it stands in the text, in "Here" or in the example, written the same (in Indonesian with a decimal comma: 53.7% is 53,7%). No other stock than the example's.
- Where there is an example, the last sentence of its thing gives it: the stock, the figure, and what that figure says by the text. Where the question asks of that stock ("untuk ARTO apa artinya"), begin with it: one sentence of what the matter is, then what its figures say, where they stood and where they stand.
Answer with one JSON object {"texts": [...]}, one text for each thing, in their order.
Right: "Ini selisih beli dan jual broker YP, dibandingkan dengan seluruh nilai transaksi sahamnya. Di atas 0 artinya YP lebih banyak beli daripada jual, dan makin besar angkanya makin besar perannya di saham itu. Contoh dari hasil Anda: ABCD 12,5%, jadi selisih beli YP dalam 10 hari setara 12,5% dari semua transaksi ABCD."
Wrong: "Net buying, % of value traded: selisih beli dikurangi jual kelompok ini, sebagai persen seluruh perdagangan.": a translation, and nobody is named.
Wrong: "... biasanya 10% sudah kuat, jadi menarik untuk dibeli": the text has no such 10%, and that is advice.`;
/** the numbers of a text, a decimal comma or point alike */
const numbers = (t: string) => (t.match(/\d+(?:[.,]\d+)*/g) ?? []).map(x => x.replace(/,/g, '.').replace(/\.0+$/, ''));
/** why a text cannot be shown, or '' */
export function wrongIn(texts: unknown, things: Thing[], ex: Example | null, S: Screener, q: string): string {
  if (!Array.isArray(texts) || texts.length !== things.length) return `texts holds ${Array.isArray(texts) ? texts.length : 'no list'}; write ${things.length}, one for each thing.`;
  const given = [...things.flatMap(x => [x.n, ...x.facts]), ex ? `${ex.t} ${ex.figure} ${ex.of}` : '', q].join(' '), known = new Set(numbers(given)), stocks = new Set(S.stocks().map(([t]) => t));
  for (const [k, x] of texts.entries()) { const t = String(x ?? '').trim(); if (!t || t.length > LONGEST_TEXT) return `texts[${k}] is ${t ? `${t.length} characters; write at most 70 words` : 'empty; write what the thing means'}.`;
    if (notOurs(t)) return `texts[${k}] gives an advice, an address, or takes a rise or a fall as certain. Leave it out: right is what the figure tells, wrong is "pasti naik", "beli sekarang".`;
    const n = numbers(t).find(y => !known.has(y)); if (n) return `texts[${k}] has the number ${n}, which stands neither in the text nor in the example. Leave it out, or use a number that stands there.`;
    const s = (t.match(/\b[A-Z]{4}\b/g) ?? []).find(y => stocks.has(y) && !given.includes(y)); if (s) return `texts[${k}] names the stock ${s}. Name no stock but ${ex ? ex.t : 'none: there is no example'}.` }
  return '';
}
export async function explain(things: Thing[], ex: Example | null, q: string, language: 'id' | 'en', S: Screener, call: (messages: Message[]) => Promise<Reply>): Promise<Explained> {
  const messages: Message[] = [{ role: 'system', content: RULES }, { role: 'user', content: `Language: ${language === 'id' ? 'Indonesian' : 'English'}\nThe question: ${q}\n${things.map((x, k) => `Thing ${k + 1}: ${x.n}\n${x.facts.join(' ')}${ex?.id === x.id ? `\nHere: ${ex.of}\nExample, from the result on the page: ${ex.t} ${ex.figure}` : ''}`).join('\n')}` }];
  for (let k = 0; k < 2; k++) {
    const r = await call(messages); let texts: unknown = null; try { texts = JSON.parse(r.text.slice(r.text.indexOf('{'), r.text.lastIndexOf('}') + 1)).texts } catch { /* told as no list */ }
    const why = wrongIn(texts, things, ex, S, q); if (!why) return { kind: 'explain', items: things.map((x, j) => ({ n: x.n, text: String((texts as string[])[j]).trim() })), plain: false };
    messages.push({ role: 'assistant', content: r.text.slice(0, 3000) || '{}' }, { role: 'user', content: `Your answer was refused. ${why}\nWrite the whole answer again with this put right.` });
  }
  return { kind: 'explain', items: things.map(x => ({ n: x.n, text: x.facts.join(' ') })), plain: true };
}
