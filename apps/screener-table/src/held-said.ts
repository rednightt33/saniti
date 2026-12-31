/* A question for what each broker holds ("broker mana saja yang nyangkut di TLKM", "broker asing institusi yang paling rugi di saham telco"), as the table whose rows are the brokers (free.ts, holders.ts; EXEC UD1141, ERRORS M1878). The model writes the figures of the
   Broker P&L page it knows (pnl_held, pnl_taken, pnl_net) with by "broker"; whose clients, which type of broker and which side is said there or in the question, and is of the table. */
import { clientsIn, read, same, type Cat, type Said, type SaidStocks } from './chat.ts';
import { PNL, TYPES, isHeld, type FreeAsk, type FreeCol, type OfHolder } from './free-parts.ts';
import { heldPeriod, spanSaid } from './held-period.ts';
import { codesIn } from './gives.ts';
import { PERIOD, USUAL_PERIOD } from './holders.ts';
import { CLIENT_WORDS, TYPE_WORDS, brokerSideIn, inDigits } from './said-in.ts';
import { Refused, type Ask, type Cond, type Screener } from './screen.ts';
import { AVERAGE } from './average.ts';

const blank = (x: unknown) => x === null || x === undefined || x === '';
export const LOSS = /\b(?:nyang?kut\w*|nyakut|nyantol|(?:me)?rugi\w*|kerugian\w*|boncos|underwater|trapped|stuck|(?:at|in|a|biggest|largest|deepest)\s+loss(?:es)?|losing|in the red)\b/i, GAIN = /\b(?:(?:ke)?untung\w*|cuan\w*|profit\w*|in the green|gain(?:s|ing)?|winning)\b/i;
/** what they paid for what they still hold, where no days are named */
const COST = /\b(?:modal(?:nya)?|cost\s+basis|(?:average|avg)\s+cost)\b/i, DAYS = /\b\d+\s*(?:hari|days?|d|minggu|weeks?)\b|\b(?:minggu|week|hari|today)\b/i;
/** sold already: another figure than what is still held */
const TOOK = /\b(?:ambil|mengambil|diambil|sudah\s+jual|realis\w*|realiz\w*|tak(?:e|en|ing)|booked)\b/i, BROKERS = /\bbrokers?(?:nya)?\b/i, /** the brokers are what is asked for */ WHICH = /\bbrokers?(?:\s+\w+){0,3}?\s+(?:mana|apa|siapa)\b|\b(?:which|what)\s+(?:\w+\s+){0,2}brokers?\b|\b(?:top\s+)?\d+\s+(?:\w+\s+)?brokers?\b|\bbrokers?\s+(?:\w+\s+){0,3}(?:yang|yg|with|that)\b/i, EACH = /\b(?:tiap|setiap|masing|per\s+(?:saham|emiten|stock)|each|every)\b/i;
/** each broker in each stock, a row of its own: "di saham apa saja", "per saham", "beserta sahamnya" */
export const EACH_STOCK = /\b(?:di|pada|ke)\s+(?:saham|emiten)\s+(?:apa|mana)\b|\b(?:saham|emiten)(?:nya)?\s+(?:apa|mana)(?:\s+(?:saja|aja))?\s*\??\s*$|\b(?:per|tiap|setiap|masing-masing)\s+(?:saham|emiten)\b|\b(?:beserta|berikut|sama|dan|dengan|plus)\s+(?:nama\s+)?(?:saham|emiten)-?(?:sahamnya|nya)\b|\b(?:in|and)\s+(?:which|what)\s+stocks?\b|\b(?:by|per|each|every)\s+stock\b/i;
/** broker as rows: "3 broker", "top 3 broker" */
const FIRST = /\b(?:top\s+)?(\d{1,2})\s+(?:\w+\s+)?brokers?\b/i, PCT = /%|\b(?:persen\w*|percent\w*)\b/i;
/** whose clients: "broker asing" is said of the money too (the prompt's rule 5), for who owns a firm is not known here */
const OF_BROKERS = (w: string) => new RegExp(`\\bbrokers?\\s+(?:${w})\\b|\\b(?:${w})\\s+brokers?\\b`, 'i'), whose = (q: string): FreeAsk['clients'] => brokerSideIn(q) ?? clientsIn(q) ?? (OF_BROKERS(CLIENT_WORDS.Foreign).test(q) ? 'Foreign' : OF_BROKERS(CLIENT_WORDS.Domestic).test(q) ? 'Domestic' : undefined);
export const TYPE_Q: [(typeof TYPES)[number], RegExp][] = TYPES.map(t => [t, new RegExp(`\\b(?:${TYPE_WORDS[t]})\\b`, 'i')]);
/** the side the question asks for; both or neither is none */
export const sideIn = (q: string): 'loss' | 'gain' | null => { const l = LOSS.test(q), g = GAIN.test(q) && !TOOK.test(q) && !/\buntung(?:\s*(?:-|\/|atau|dan)\s*|-)rugi|p\s*&\s*l|profit\s+(?:or|and)\s+loss/i.test(q); return l === g ? null : l ? 'loss' : 'gain' };

/** the newest day of the broker data */
export const brokerDay = (S: Screener): string | null => S.flows?.last ?? (S.table.file.meta as any).broker ?? null;
interface Read1 { kinds: OfHolder[]; codes?: string[]; side?: 'loss' | 'gain'; period?: string; clients?: FreeAsk['clients']; type?: FreeAsk['type'] }
const KIND: Record<string, Record<string, OfHolder>> = { pnl_held: { n1: 'floating_pct', n2: 'floating', n3: 'cost' }, pnl_loss: { n1: 'floating_pct', n2: 'floating' }, pnl_gain: { n1: 'floating_pct', n2: 'floating', n3: 'floating' }, pnl_sides: { n1: 'floating', n2: 'floating' }, pnl_taken: { n1: 'taken' }, pnl_net: { n1: 'net_period', n2: 'net_period' } };
/** a figure a broker has of its own: a table by broker takes it with a type of broker and its clients */
export const isOfHolders = (i: string): boolean => i in KIND;
/** a figure or a condition of the page's as the model writes it. Null: it is none that a broker has of its own */
function heldOf(x: { i?: unknown; f?: unknown; set?: unknown; broker?: unknown; dates?: unknown }, at: string, S: Screener): Read1 | null {
  const i = String(x.i ?? '').trim(), k = KIND[i]?.[String(x.f ?? '') || 'n1']; if (!k) { if (PNL.test(i)) throw new Refused(`${at}.i`, `${i} is told of a stock. Of each broker there are pnl_held (n1 in %, n2 in rupiah, n3 its average price), pnl_taken and pnl_net.`); return null } const out: Read1 = { kinds: [k] };
  if (i === 'pnl_loss' || i === 'pnl_sides') out.side = 'loss'; if (i === 'pnl_gain') out.side = 'gain'; if (x.dates) throw new Refused(`${at}.dates`, `What brokers hold is counted over 1 month, 3 months, 6 months or this year, not between two days. Write dates null and "period=3 months".`);
  for (const y of Array.isArray(x.set) ? x.set : []) { const [, key, word] = /^\s*(\w+)\s*=\s*(.*?)\s*\*?\s*$/.exec(String(y)) ?? []; if (!key) continue; const c = /^(?:foreign|asing)/i.test(word) ? 'Foreign' as const : /^(?:domestic|domestik|lokal)/i.test(word) ? 'Domestic' as const : null, t = TYPES.find(z => word.toLowerCase().startsWith(z.toLowerCase().slice(0, 6)));
    if (key === 'who' || key === 'group' || key === 'type' || key === 'clients' || key === 'investor') { if (c) out.clients = c; else if (t) out.type = t } else if (key === 'period' || key === 'window') out.period = heldPeriod(word, brokerDay(S)) }
  const codes = String(x.broker ?? '').toUpperCase().match(/\b[A-Z]{2}\b/g); if (codes) out.codes = [...new Set(codes)]; return out;
}
/** a condition read already, where one goes on from a table by broker */
export const heldCond = (S: Screener, c: Cond): Read1 | null => { if (!PNL.test(c.i)) return null; const i = S.ind(c.i) as any; return heldOf({ i: c.i, f: c.f, set: i.p.map((q: any) => `${q.k}=${q.o[c.p[q.k]]?.t}`) }, 'figures', S) };
/** what a table shows of each broker: the figure asked for first, then what stands with it */
export function heldColumns(kinds: readonly OfHolder[], period: string, one: boolean, o: { q: string; side: 'loss' | 'gain' | null; limits?: Partial<Record<OfHolder, { above?: number; below?: number }>> }): FreeCol[] { // `one`: a row is of one stock
  const own = kinds.filter(k => one ? k !== 'where' : k !== 'cost'), first = own[0] === 'floating_pct' && !PCT.test(o.q) ? 'floating' : own[0] ?? 'floating', all = [...new Set<OfHolder>([first, ...own, 'floating', 'floating_pct', one ? 'cost' : 'where', 'taken'])], L = o.limits ?? {}, bare = !Object.keys(L).length && o.side && (first === 'floating' || first === 'floating_pct');
  return all.map((br): FreeCol => ({ br, period, ...(bare && br === first ? o.side === 'loss' ? { below: 0 } : { above: 0 } : {}), ...L[br] }));
}
/** The side a question names, put on a table of what brokers hold that stands already: "kalau yang paling untung?" after those at a loss */
export function onSide(cols: readonly FreeCol[], q: string): { cols: FreeCol[]; low: boolean; sort: number } | null {
  const side = sideIn(q), at = cols.findIndex(c => isHeld(c) && (c.br === 'floating' || c.br === 'floating_pct')); if (!side || at < 0) return null; return { sort: at, low: side === 'loss', cols: cols.map((c, k) => { if (!isHeld(c) || c.above !== 0 && c.below !== 0 && k !== at) return c; const { above, below, ...x } = c; if (k !== at) return x as FreeCol; return (side === 'loss' ? { ...x, below: below !== undefined && below < 0 ? below : 0 } : { ...x, above: above !== undefined && above > 0 ? above : 0 }) as FreeCol }) };
}

const given = (said: Said): boolean => Object.values(said.stocks ?? {}).some(v => v !== null && !(Array.isArray(v) && !v.length));
const isPnl = (x: { i?: unknown } | null | undefined): boolean => PNL.test(String(x?.i ?? ''));
/** The table of brokers above, each of its brokers in each of its stocks (EXEC UD1141): the same brokers, the same figures, and what one price says of several companies does not is there again. `codes`: those that stood there */
export function byStock(b: { ask: Ask; free: FreeAsk }, codes: string[] | undefined): { ask: Ask; free: FreeAsk } {
  const { say: _, codes: named, above, ...f } = b.free, sort = f.cols[f.sort ?? 0], cols = f.cols.filter(c => !(isHeld(c) && c.br === 'where')), at = cols.findIndex(c => isHeld(c) && c.br === 'floating_pct'), h = cols.find(isHeld); if (h && !cols.some(c => isHeld(c) && c.br === 'cost')) cols.splice(at + 1 || cols.length, 0, { br: 'cost', period: h.period });
  return { ask: b.ask, free: { ...f, and: 'stock', cols, sort: Math.max(0, cols.indexOf(sort)), ...(named ? { codes: named, ...(above ? { above } : {}) } : codes?.length ? { codes, above: 1 as const } : {}) } };
}
export interface Above { /** the answer it goes on from, as rows and columns */ base: () => Promise<{ ask: Ask; free: FreeAsk } | null>; /** the brokers that stood there */ codes: () => Promise<string[] | undefined>; /** the stocks are what is asked for ("tampilkan sahamnya") */ stocks: boolean; /** figures of the catalog as columns (free-said.ts) */ cols: (xs: readonly any[]) => FreeCol[] }
/** Null: the question is not of what each broker holds, or changes a table of it that stands above by another part than these figures */
export async function brokersHold(said: Said, q0: string, S: Screener, cat: Cat, heard: string, above: Above): Promise<{ ask: Ask; free: FreeAsk } | null> {
  const q = inDigits(q0), t = said.table, figs = [...(t?.figures ?? []), ...(said.same ? (said.columns ?? []).filter(x => !x.off) : [])], conds = said.conditions ?? [], rows = /^\s*broker\s*$/i.test(String(t?.by ?? said.measure?.by ?? '')), side0 = sideIn(q), card = said.answer === 'stock' && said.part === 'brokers', words = BROKERS.test(q) && side0 !== null, paid = COST.test(q) && !DAYS.test(q), any = figs.some(isPnl) || conds.some(isPnl) || isPnl(said.rank) || rows && paid && figs.some(x => same(x.i, AVERAGE)), each = /^\s*stock\s*$/i.test(String(t?.and ?? '')), pair = each || EACH_STOCK.test(q);
  // brokers that stand above, in the stocks they are of
  const goes = said.same && said.answer === 'table' && (rows || !t || blank(t.by) || /^\s*stock\s*$/i.test(String(t.by))) && (pair || above.stocks) && !conds.some(c => !isPnl(c)) && !given(said) && !(t?.figures ?? []).some(x => !isPnl(x)) && !(said.columns ?? []).some(x => !x.off) ? await above.base() : null; if (goes?.free.by === 'broker' && !goes.free.and && !(goes.ask.uni.only.length === 1 && !goes.ask.conds.length)) return byStock(goes, await above.codes());
  // by broker with a figure of theirs, or asked in so many words where what was written is of brokers, or names stocks and no way to tell the brokers apart
  const asked = WHICH.test(q) && words && !EACH.test(q) && any && (said.answer === 'table' && !figs.some(x => /^top_brokers$/i.test(String(x.i))) || said.answer === 'screen' && !said.columns?.some(x => /^top_brokers$/i.test(String(x.i)))) && ![...figs, ...conds, ...(said.rank ? [said.rank] : [])].some(x => isPnl(x) && !blank(x.broker)); /* one broker's clients of one kind, of each stock ("saham yang ZP-F-nya sedang rugi"): the figure of a stock knows a broker's clients together alone, and was refused for them; the page's own rows keep them apart (ERRORS M1932) */
  const apart = [...figs, ...conds, ...(said.rank ? [said.rank] : [])].some(x => { if (!isPnl(x) || !KIND[String(x!.i).trim()] || blank((x as any).broker)) return false; return !!(heldOf(x as any, 'conditions[0]', S)?.clients ?? brokerSideIn(q)) }); if (!(rows && (any || words) || card && words || asked || apart)) return null;
  const kinds: OfHolder[] = [], other: any[] = [], limits: Partial<Record<OfHolder, { above?: number; below?: number }>> = {}, got: Omit<Read1, 'kinds'> = {};
  const take = (r: Read1) => { kinds.push(...r.kinds); got.side ??= r.side; got.period ??= r.period; got.clients ??= r.clients; got.type ??= r.type; if (r.codes) got.codes = [...new Set([...got.codes ?? [], ...r.codes])] };
  for (const [k, x] of figs.entries()) { const r = heldOf(x, `table.figures[${k}]`, S); if (r) { take(r); const y = x as { above?: number | null; below?: number | null }; if (!blank(y.above) || !blank(y.below)) limits[r.kinds[0]] = { ...(blank(y.above) ? {} : { above: Number(y.above) }), ...(blank(y.below) ? {} : { below: Number(y.below) }) }; continue }
    if (same(x.i, AVERAGE) && any && blank(x.dates) && (paid || !(x.set ?? []).some(y => /^\s*window\s*=/i.test(String(y))))) { kinds.push('cost'); const codes = String(x.broker ?? '').toUpperCase().match(/\b[A-Z]{2}\b/g); if (codes) got.codes = [...new Set([...got.codes ?? [], ...codes])] } /* the price of what they hold, where that is what is asked about */ else if (any) other.push(x) }
  for (const [k, c] of conds.entries()) { if (!isPnl(c)) continue; const r = heldOf(c, `conditions[${k}]`, S)!; take(r); if (c.v !== null && c.v !== undefined && (c.op === 'above' || c.op === 'below') && KIND[c.i]?.[c.f] && c.i !== 'pnl_sides') { if (c.v === 0) got.side ??= c.op === 'below' ? 'loss' : 'gain'; else limits[r.kinds[0]] = { [c.op]: c.v } } }
  if (said.rank && isPnl(said.rank)) take(heldOf(said.rank, 'rank', S)!);
  const stock = card ? said.stock : null, rest = conds.filter(c => !isPnl(c)), own = given(said) || rest.length > 0, base = said.same && !stock && !own ? await above.base() : null, was = base?.free.by === 'broker' ? base.free : null; if (was?.cols.some(isHeld) && !any) return null;
  const ask = base?.ask ?? read({ ...said, answer: 'screen', same: false, rank: null, like: null, topics: [], columns: [], table: null, measure: null, part: 'all', conditions: rest, ...(stock ? { stocks: { ...said.stocks, only: [stock] } as SaidStocks } : {}) }, cat, S, heard, true).ask;
  const one = ask.uni.only.length === 1 && !ask.conds.length, two = !one && (pair || apart || was?.and === 'stock'), side = side0 ?? got.side ?? null, period = got.period ?? periodIn(q, S) ?? USUAL_PERIOD, cols = [...heldColumns(kinds, period, one || two, { q, side, limits }), ...above.cols(other)], clients = whose(q) ?? got.clients, type = TYPE_Q.find(([, re]) => re.test(q))?.[0] ?? got.type, first = Number(FIRST.exec(q)?.[1] ?? 0) || (t?.first && !rows ? t.first : 0), low = side ? side === 'loss' : (t?.order ?? said.rank?.order) === 'lowest';
  // beside the brokers of the answer above: its columns stay, and the period named is of all
  if (was) { const has = (c: FreeCol) => was.cols.some(y => isHeld(y) && isHeld(c) && y.br === c.br), keep = was.cols.filter(c => one || two || isHeld(c) /* day by day several stocks are not told of the brokers alone */).map(c => isHeld(c) && got.period ? { ...c, period } : c), news = cols.filter(c => !has(c) && (was.cols.some(isHeld) ? !isHeld(c) || kinds.includes(c.br) : true)), x = { ask, free: { ...was, cols: was.cols.some(isHeld) ? [...keep, ...news] : [...news, ...keep], ...(was.cols.some(isHeld) ? {} : { sort: 0 }), ...(side ? low ? { low: 1 as const } : { low: undefined } : {}), ...(first ? { first } : {}), ...(clients ? { clients } : {}), ...(type ? { type } : {}), ...(got.codes ? { codes: got.codes, above: undefined } : {}) } as FreeAsk }, r = two && !was.and && was.cols.some(isHeld) ? byStock(x, got.codes ?? await above.codes()) : x; return r }
  return { ask, free: { by: 'broker', ...(two ? { and: 'stock' as const } : {}), ...(got.codes ? { codes: got.codes } : {}), cols, sort: 0, ...(low ? { low: 1 as const } : {}), ...(first ? { first } : {}), ...(clients ? { clients } : {}), ...(type ? { type } : {}) } };
}
/** the period a question names in months or years; days belong to other figures as often as to this one, and are the model's to place */
const periodIn = (q: string, S: Screener): string | undefined => { const x = spanSaid(q); return !x?.months ? undefined : x.year ? 'ytd' : heldPeriod(`${x.days} days`, brokerDay(S)) };
/** Told before a question for what brokers hold: the form of its answer, as the program reads the question itself (ERRORS M1889). The model turned it over for half a minute (6,947 words thought, once "cannot"), for the dictionary says whose these figures are beside a stock, and a
    table by broker takes the type of broker and its clients as well, which are held here whatever is written. None: the brokers are not what is asked for, or of another thing than what they hold */
const OF_STOCKS = /\b(?:saham|emiten|stocks?)\s+(?:yang|yg|mana|apa|with|that|where|whose)\b.*\bbrokers?/i;
export function holdersForm(q0: string, S: Screener): Pick<Said, 'answer' | 'table'> | null {
  const q = inDigits(q0), names = codesIn(q, S), took = TOOK.test(q) && GAIN.test(q), cost = COST.test(q) && !DAYS.test(q), side = sideIn(q), many = names.length > 1; if (!(side || took || cost) || !many && (names.length > 0 || !WHICH.test(q) || OF_STOCKS.test(q) || EACH.test(q))) return null;
  const period = periodIn(q, S), first = many ? 0 : Number(FIRST.exec(q)?.[1] ?? 0); return { answer: 'table', table: { shape: 'groups', by: 'broker', and: many || EACH_STOCK.test(q) ? 'stock' : null, figures: [{ i: took ? 'pnl_taken' : 'pnl_held', f: took ? 'n1' : cost ? 'n3' : PCT.test(q) ? 'n1' : 'n2', set: period ? [`period=${PERIOD[period][1]}`] : [], broker: many ? names.join('+') : null }], first: first || null, order: side === 'loss' ? 'lowest' : 'highest' } } as unknown as Pick<Said, 'answer' | 'table'>;
}
export function toldHolders(form: ReturnType<typeof holdersForm>, q: string): string {
  if (!form) return ''; const type = TYPE_Q.find(([, re]) => re.test(q))?.[0], c = whose(q); // what the program reads is said, so that what it does not read can be written (ERRORS M1929)
  return `[What brokers hold: ${JSON.stringify(form)}, of the stocks the question names. Read from the question by the program, and not to be written: ${type ? `the type of broker, ${type}` : 'every type of broker'}, and ${c ? `${c.toLowerCase()} clients` : 'all clients'}. Where the question means another type or other clients, write them in set ("who=Retail", "clients=Foreign"): neither is missing. What else the question says goes before this.]\n`;
}
/** The form handed over is the answer's where the model says "table" and leaves the table out: it was asked once more for what the program had told it itself (ERRORS M1889). `same` goes on from an answer, and there is none before the first question */
export const formTaken = (said: Said, form: ReturnType<typeof holdersForm>, first: boolean): Said => { const x = first && said.same ? { ...said, same: false } : said; return form && x.answer === 'table' && !x.table && !x.same ? { ...x, table: { sort: null, month: null, above: null, below: null, ...(form.table as object), figures: form.table!.figures.map(f => ({ ...f, tf: 'daily', dates: null, last: null, every: null, how: null })) } as Said['table'] } : x };
