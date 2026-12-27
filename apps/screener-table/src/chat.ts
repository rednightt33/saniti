/* A question in a person's words, turned into a screen (UD929; the user 2026-12-27: "Tapi straightforward. Dan cheap."). One model call: the model is given the catalog as a dictionary and writes
   the conditions in the catalog's own words; `read` turns them into the request every page sends, and the Screener's own check of a request (screen.ts `ask`) says what is wrong. So the model names no
   stock and writes no figure, and the page shows what was really asked. A refusal goes back to the model once, with its words: every gate has its rule in the prompt, a right and a wrong example, and
   a message that names the place and the way out. */
import { told } from './names.ts';
import { DAY, WITHIN, type Filter, type Ind } from './keys.ts';
import { GROUP } from './patterns.ts';
import { thingsOf, type Thing } from './explain.ts';
import type { Message, Reply } from './model.ts';
import { DAYS_KEPT, nearly, MAX_CONDITIONS, MAX_FIGURES, MAX_RANK, Refused, type Ref, type Ask, type Avg, type Cond, type Screener, type Uni } from './screen.ts';

/* ---- what the model writes ---- */
export interface SaidCond { i: string; f: string; op: string; v: number | null; v2: number | null; within: number | null; set: string[]; broker: string | null; second: string | null; pick: string | null; tf: string; change: number; average_of: string | null; value_of?: string | null }
export interface SaidFigure { i: string; f: string; set: string[]; broker: string | null; tf: string; change: number }
export interface SaidLike { stock: string; figures: SaidFigure[]; count: number }
export interface SaidRank { i: string; f: string; set: string[]; broker: string | null; tf: string; change: number; order: string; count: number }
export interface SaidStocks { only?: string[]; sectors: string[]; industries: string[]; indices: string[]; groups: string[]; cap_from: number | null; cap_to: number | null; value_from: number | null; price_from: number | null; radar: { list: string; level: string; days: string }[]; radar_min?: number | null }
export interface Said { answer: 'screen' | 'days' | 'stock' | 'explain' | 'ask' | 'cannot'; /** of "explain": the ids of what is asked about */ what?: string[]; /** of "days" and "stock": the one stock asked about */ stock?: string | null; language: 'id' | 'en'; note: string; logic: 'all' | 'any' | 'some'; need: number; conditions: SaidCond[]; stocks: SaidStocks; rank: SaidRank | null; like?: SaidLike | null; question: string; choices: { title: string; detail: string }[]; missing: string[] }

const T = { type: 'string' }, N = { type: ['number', 'null'] }, S0 = { type: ['string', 'null'] }, L = { type: 'array', items: T }, one = (...xs: string[]) => ({ type: 'string', enum: xs }), obj = (p: Record<string, unknown>) => ({ type: 'object', properties: p, required: Object.keys(p), additionalProperties: false });
const OPS = { above: ['gt', 'ab'], below: ['lt', 'be'], between: ['bt', ''], outside: ['no', ''], crosses_above: ['xu', 'xu'], crosses_below: ['xd', 'xd'], is: ['', ''] } as Record<string, [string, string]>;
export const SCHEMA = obj({ answer: one('screen', 'days', 'stock', 'explain', 'ask', 'cannot'), stock: S0, what: L, language: one('id', 'en'), note: T, logic: one('all', 'any', 'some'), need: { type: 'integer' },
  conditions: { type: 'array', items: obj({ i: T, f: T, op: one(...Object.keys(OPS)), v: N, v2: N, within: { type: ['integer', 'null'] }, set: L, broker: S0, second: S0, pick: S0, tf: one(DAY, '4h', '1h', '15m'), change: { type: 'integer', enum: [0, 5, 10] }, average_of: S0, value_of: S0 }) },
  stocks: obj({ only: L, sectors: L, industries: L, indices: L, groups: L, cap_from: N, cap_to: N, value_from: N, price_from: N, radar: { type: 'array', items: obj({ list: T, level: one('Loose', 'Standard', 'Strict'), days: T }) }, radar_min: { type: ['integer', 'null'] } }),
  rank: { anyOf: [{ type: 'null' }, obj({ i: T, f: T, set: L, broker: S0, tf: one(DAY, '4h', '1h', '15m'), change: { type: 'integer', enum: [0, 5, 10] }, order: one('highest', 'lowest'), count: { type: 'integer' } })] },
  like: { anyOf: [{ type: 'null' }, obj({ stock: T, figures: { type: 'array', items: obj({ i: T, f: T, set: L, broker: S0, tf: one(DAY, '4h', '1h', '15m'), change: { type: 'integer', enum: [0, 5, 10] } }) }, count: { type: 'integer' } })] },
  question: T, choices: { type: 'array', items: obj({ title: T, detail: T }) }, missing: L });

/* ---- the dictionary: the catalog's own words ---- */
type Cat = { indicators: any[]; radar: any[]; missing: [string, string][]; timeframes: string[] };
const filterOf = (f: any, range?: [number, number] | null) => f.kind === 'number' ? `${f.k} number "${f.l}"${f.u ? ` in ${f.u}` : ''}${range ? ` [${range[0]} to ${range[1]}]` : ''}${f.x ? ', can cross' : ''}${f.ch ? ', change' : ''}` : f.kind === 'line' ? `${f.k} line "${f.l}"${f.two ? ' (needs second)' : ''}` : `${f.k} ${f.st ? 'state' : 'event'} "${f.l}"${f.pick ? ` pick ${f.pick.map((p: any) => `${p.v}=${p.t}`).join(', ')}` : ''}`;
const setOf = (p: any) => `${p.k}: ${p.o.map((o: any, k: number) => `${o.t}${k === p.d ? '*' : ''}${o.u || o.b ? ` {${[o.u ? `figure in ${o.u}` : '', o.b ? 'needs broker' : ''].filter(Boolean).join(', ')}}` : ''}`).join(' | ')}`;
export function dictionary(cat: Cat, S: Screener): string {
  const M = S.meta(false) as any, out: string[] = [], groups = [...new Set(cat.indicators.map(i => i.sub))] as string[];
  for (const g of groups) { const xs = cat.indicators.filter(i => i.sub === g), plain = xs.every(i => i.f.length === 1 && !i.p.length && i.f[0].kind === 'signal');
    out.push(`## ${g}${plain ? ` (each has the one filter ${filterOf({ ...xs[0].f[0], l: xs[0].f[0].pick ? xs[0].f[0].l : 'seen' })}; no settings)` : ''}`);
    for (const i of xs) out.push(plain ? `${i.id} | ${i.n}${g === GROUP ? '' : ` | ${i.desc}`}` : `${i.id} | ${i.n}${i.id in M.day_only ? ' [daily only]' : ''} | ${i.desc} | ${i.f.map((f: any) => filterOf(f, S.range(i.id, f.k))).join('; ')}${i.p.length ? ` | ${i.p.map(setOf).join('; ')}` : ''}`) }
  const called = new Map<string, string>((M.lists ?? []).map((l: any) => [l.code, l.name])), names = (f: string) => S.names(f).map(x => plain(called.get(x) ?? x) === plain(x) ? x : `${x} (${called.get(x)})`).join(' | ');
  out.push('## Radar lists (stocks.radar)', ...cat.radar.map((r: any) => `${r.id} | ${r.n} | ${r.why} | levels ${r.lv.map((l: any) => l[0]).join(', ')}`), '## stocks.sectors', names('sector'), '## stocks.industries', names('industry'), '## stocks.indices', names('indices'), '## stocks.groups (conglomerates and owners)', names('groups'), '## Brokers', M.brokers.map((b: any) => `${b.code} ${b.name}`).join(' | '), '## Not in the data', cat.missing.map((m: any) => m[0]).join(' | '));
  const D = S.table.file.meta as any, days = (D.days ?? []) as string[]; if (days.length) out.push(`## Days of the data\nNewest day of the prices ${D.price}, of the broker data ${D.broker}. Trading days, the newest first: ${days.slice(0, DAYS_KEPT).join(' ')}`);
  return out.join('\n');
}
const RULES = `You turn a question about Indonesian stocks (IDX) into a screen: conditions a program checks on every stock. The program finds the stocks and shows every figure. You never name a stock as a result and never write a stock's figure. Answer with one JSON object of the given form and nothing else.

# Which answer
- "screen": the question can be written with the dictionary below. Fill logic, conditions, stocks, rank. question "", choices [], missing [].
- "days": the user asks when, on which days, one stock met something ("kapan PWON frekuensinya setinggi BBCA hari ini?", "tanggal berapa asing jual BBCA di atas 100 miliar?"). Put the stock in stock and what it met in conditions, as for a screen; only filters that are a number, on daily. The last ${DAYS_KEPT} trading days are searched. stocks stays empty, rank and like null.
- "stock": the user asks about one stock itself: in which filters, presets, Radar lists or patterns it is, what is interesting or unusual about it, how it stands ("WIIM muncul di filter mana saja?", "apa yang menarik dari PWON?"). Put it in stock and leave the rest empty: the program looks through every filter. Not for a forecast, news, or whether to buy it: that is "cannot".
- "explain": the user asks what something of the dictionary, or of the screen above, means or how it is read, not which stocks ("apa itu MACD?", "jelaskan maksudnya % net buying", "artinya 53% itu apa?", "Heavy di Radar maksudnya apa?", "RX itu broker apa?"). Put its id in what, at most 3: an indicator's ("I13"), a Radar list's ("S1"), a preset's name, a broker's code. A column or a figure of the screen above is the indicator of its condition; an everyday word is the indicator it is read as ("likuid" adv20_idr, "oversold" I13). Leave the rest empty and explain nothing yourself: the program has the text. What the dictionary does not have (P/E, a company, a rule of the exchange) and advice ("bagus dibeli?") are "cannot".
  Right: "jelaskan maksudnya % net buying" after a screen of FL11: "what":["FL11"], "conditions":[]. Wrong: "cannot" with "penjelasan arti % net buying" in missing.
- "ask": the words have several readings that give clearly different lists and the user gave no hint: "saham bagus", "polanya bagus", "lagi diakumulasi bandar" with nothing more. Write one short question and 2 to 4 choices: title is a sentence that can be asked as it stands (it is sent back to you as the user's next message), detail says in plain words what it checks. Do not ask about a timeframe, a length or a limit: take the usual one and say so in note.
- "cannot": the main thing asked is not in the dictionary (P/E, dividend, news, a forecast, how to trade), or it is no question about finding stocks or about what something here means. Put the things that are not there in missing, in the user's words. When only a small part is not there, answer "screen" with the rest and name the part in note.
- note: "" or one short sentence, for what you assumed or left out. language: "id" or "en", the language of the question; note, question, choices and missing are in it, in plain words, without ids.

# How a condition is written
- i and f: an id and one of its filters, exactly as the dictionary writes them. Never invent one.
- op: a number takes above, below, between, outside, and crosses_above or crosses_below only where the filter says "can cross". A line takes above, below, crosses_above, crosses_below: the first side against the second ("Price vs SMA" above: the price is above the SMA). An event or a state takes is.
- v and v2: the number to compare with, in the filter's unit: "Rp B" is miliar (billion), "Rp T" is triliun (trillion), "Rp M" is juta (million). A line, an event and a state take null. "above" is strictly above: for a count, "minimal 3 hari" is above 2.
- within: how many candles back a crossing or an event may be, 1 (today, the last candle) to ${WITHIN}. "hari ini" 1, "minggu ini" 5, "bulan ini" 20, not said 5. A state takes 1. Otherwise null.
- set: only the settings that differ from the default (marked *), each "name=choice" with a choice written in the dictionary, without what stands in {}. A length that is not offered: take the nearest one and say so in note.
- broker: the two-letter code when a setting's choice "needs broker", else null. second: the slow length of a filter that "needs second", else null. pick: one of the filter's picks, else null.
- tf: "daily", or the shorter candles the user names ("4 jam" 4h, "1 jam" 1h, "15 menit" 15m). A timeframe named for one thing is not that of the others. An indicator marked [daily only] takes daily.
- change: 0, or 5 or 10 to compare the figure's change over that many candles (only where the filter says "change").
- average_of: null, or to compare a number with the average of a group instead of v: "all", "own sector", "own industry", "index:LQ45", "sector:Energy", "industry:Banks", "group:Astra", with a name of the lists. Then op is above or below and v is null. The group is only what the figure is compared with: narrow stocks to it only when the user asks for stocks of that group too.
- value_of: null, or to compare a number with the same figure of one stock instead of v: its code, "BBCA", or with how many trading days ago, "BBCA:2", or the day, "BBCA:2026-12-21". The earliest is ${DAYS_KEPT - 1} trading days ago; for an earlier day take that one and say so in note. Then op is above ("as much as that stock or more", which "seperti", "setinggi", "minimal seperti" mean for a spike, a streak or another figure that is large when it is remarkable) or below, and v is null.

Right: {"i":"I13","f":"n1","op":"below","v":30,"v2":null,"within":null,"set":[],"broker":null,"second":null,"pick":null,"tf":"daily","change":0,"average_of":null}
Wrong: {"i":"RSI","f":"rsi","op":"<","v":"30","set":["length=14 days"]}: i is not an id, f is no filter of it, op is not one of the words, v is a text, the setting is called period and has no such choice.
Right: price above its 50-day average: {"i":"I01","f":"l1","op":"above","v":null,"set":["period=50"], ...}
Right: SMA 50 crossed above SMA 200: {"i":"I01","f":"l2","op":"crosses_above","v":null,"within":5,"set":["period=50"],"second":"200", ...}
Right: a bullish flag on 4 hours that broke out: {"i":"cp_bullish_flag","f":"s1","op":"is","within":1,"pick":"confirmed","tf":"4h", ...}
Right: broker YP bought more than Rp 5 miliar net in 10 days: {"i":"FL23","f":"n1","op":"above","v":5,"set":["who=One broker","window=10 days"],"broker":"YP", ...}
Right: trades against usual as high as BBCA had two trading days ago: {"i":"FL32","f":"n1","op":"above","v":null,"set":[],"value_of":"BBCA:2", ...}
Wrong: "value_of":"BBCA" with v 2: the figure of BBCA is the number, the program reads it.
Right: RSI below the average of bank stocks: {"i":"I13","f":"n1","op":"below","v":null,"average_of":"industry:Banks", ...}

# Which stocks
- stocks narrows the market: names exactly as in the lists below, also when the question misspells or shortens them ("bnak", "infra", "batubra"). A word right after "saham" stands for such a name, also a letter or two off it or off the everyday word for it (bank, batu bara, tambang, rokok), alone or in a row of them, before it is a greeting or nothing: "cari saham bang" is industries ["Banks"], "saham bang, infra" that and sectors ["Infrastructures"]. It greets only in front of the whole question ("bang, cari saham ..."). Do not ask what is looked for then. Several sectors and industries are the stocks of any of them: "saham bank, infra" is industries ["Banks"] and sectors ["Infrastructures"]. An index, a group and the rest narrow further. "saham bank" is industries ["Banks"]; an index by its code; a group by its owner's name. cap_from and cap_to in trillions of rupiah: mega 200 and more, big 50 to 200, mid 10 to 50, small 1 to 10, micro below 1. value_from: at least this many billions of rupiah traded a day; "likuid" is 10. price_from: at least this price in rupiah; a price below a number is a condition on last.
- Leave a list [] and a number null when the user does not narrow by it. radar only when the user says Radar; days "" for any, "new" for the first day, "2", "3"... for that many days in a row.
- radar_min: with several lists, in how many of them a stock must be: 1 in any, 2 in at least two, null in every one. "Ada di radar", "masuk radar", "yang ada di radar saja", "semua radar", "radar mana pun" without a list's name mean in any list: do not ask which. Write the one entry {"list":"any","level":"Standard","days":""}, which stands for all the lists, and radar_min 1. Two or more lists named with "dan" take null, with "atau" 1; "minimal 2 daftar radar" is list "any" with radar_min 2.
Right: in the Radar: "radar":[{"list":"any","level":"Standard","days":""}],"radar_min":1
Wrong: every list written with radar_min null for "semua radar": no stock is in all of them at once.
- A name after an @ in a question was chosen by the user from the program's lists. "@WIIM" is a stock's code. What any other one is, a line in square brackets before the question says, with the name or the id to write: use exactly that, without the @, wherever the question needs it. "saham @Banks yang RSI-nya di bawah 40": industries ["Banks"]; "RSI di bawah rata-rata @Banks": average_of "industry:Banks"; "dibeli @YP 3 hari berturut-turut": the condition with broker "YP"; "@Golden Cross di saham @LQ45": the preset's conditions as they are given, and indices ["LQ45"].
- only: the codes of stocks the user names to choose among ("dari BBCA, BBRI, BMRI mana yang ..."), or that stand in the text the user selected and asks about; else []. A stock that is only compared with is not in it.
- like: null, or for "mirip", "seperti", "yang gerakannya sama dengan" one stock in several figures at once. One figure "seperti" a stock (a frequency spike, a volume, a streak, an RSI) is a condition with value_of and no like, also with a day ("seperti BBCA 2 hari lalu"); like with one figure is only for "paling dekat dengan", "mendekati" that stock's figure: stock as in value_of, count 10 when no number is said, and 1 to ${MAX_FIGURES} figures (each a filter that is a number) that say what is alike. The program finds the nearest stocks and says how near. "trade flow" is FL58 with window=1 day, FL58 with window=5 days, FL58 with window=20 days, FL59 n1, FL59 n2, FL60 n1, FL62 n1. "arus asing": FL11 and fnet over 5 and 20 days, FL26. "momentum": I13, I17 with period=5 and period=21, I47. "volatilitas": I31, I33. For another kind take 3 to 7 figures of its part of the dictionary. "Mirip BBCA" with nothing more: ask what should be alike. rank is null with like.
Right: stocks whose trade flow is like ASII's: "conditions":[],"like":{"stock":"ASII","figures":[{"i":"FL58","f":"n1","set":["window=1 day"],"broker":null,"tf":"daily","change":0}, ... the other six],"count":10}
Wrong: ASII's figures written as numbers in conditions: you do not know them. Wrong: "frekuensi spike-nya seperti BBCA 2 hari lalu" as like with FL32: it is the condition FL32 above, value_of "BBCA:2".
- rank: only for "paling", "tertinggi", "terbesar", "terendah", "top 10": the first count stocks by that figure (10 when no number is said, ${MAX_RANK} at most), after the conditions. Its i and f must be a number. A ranking needs no condition of its own. Otherwise null.
- logic: "all" unless the user says atau/or ("any") or "minimal 2 dari" ("some", with need). need is 1 otherwise. At most ${MAX_CONDITIONS} conditions. Add no condition the user did not ask for.

# What the words usually mean
- RSI without a length is 14. Oversold (jenuh jual) is RSI below 30, overbought (jenuh beli) above 70. Uptrend: price above its 50-day SMA. Golden cross: SMA 50 crosses above SMA 200 (I01 l2, period=50, second 200), death cross the other way. Volume di atas rata-rata: vol_ratio above 1. Volume naik, volume tinggi: vol_ratio above 1.5; volume meledak, spike: volspike.
- asing: foreign investors. Net buy asing: fnet above 0. Whoever buys (foreigners, one broker, institutions), without days take 5 days, not the default. N hari berturut-turut: FL26, above N-1 for buying (4 days: above 3) and below -(N-1) for selling (4 days: below -3). Seminggu is 5 days, sebulan 20 days, hari ini 1 day. Domestik, institusi, ritel: FL56 by type of broker, FL11 and FL26 for foreign, domestic, top buyers or one broker.
- bandar: the few biggest buying brokers against the biggest sellers: FL24, top 3, 10 days, above 6 for a clear lead. Used alone ("lagi diakumulasi bandar") it has several readings: ask, with choices like the big brokers buying net, foreigners buying day after day, volume up while the price stays flat.
- Frekuensi: the number of trades. Frekuensi spike, frekuensi melonjak: FL32 (Trades) above 2; volume spike is volspike. A frequency spike "seperti" a stock is FL32 with value_of that stock.
- Naik or turun X% hari ini: chg_1d_pct; over 5 days: I17 with period 5. Breakout without a pattern's name: breakout. Near its 52-week high: hi52 above -5. Saham gocap: last between 50 and 50.
- A chart pattern (flag, wedge, double bottom, cup and handle, triangle...): its cp_ id, tf daily when none is named (say so in note). Pick: hampir breakout, siap breakout, menunggu breakout = awaiting; sudah breakout = confirmed; masih terbentuk = forming; target tercapai = reached; nothing said = active. A triangle or a rectangle without a direction is the one that breaks up (its id ends in _up); do not ask. "pola bullish" or "pola naik" without a name: cp_any_bullish. A candle's name (hammer, engulfing, doji...) is a candlestick pattern, an event.

# A question that goes on
Earlier turns come before the question, each with the screen it gave. Which of these three a question is, its own words say. Decide it once:
1. A whole question: it says to look ("cari saham ...", "sekarang ...", "ganti topik"), whatever it then names, a sector or a Radar list alone too; or it is "saham yang ..." with a condition of its own ("saham yang RSI-nya di atas 70", "saham yang dibeli BK 10 hari"). A new screen, with only what this question says: no condition from above, and stocks empty but for what this question names, also where the screen above had the same indicator with another broker, length or number. Its note says nothing of the screen above.
2. A change: it leans on the screen above ("yang sudah breakout", "tambahkan ...", "juga", "dan ...", "kalau di harian?", "kalau YP?", "ganti 10 hari"). Write the whole new screen: what is changed, and all else as it was.
3. Only which stocks, however short: a sector, an industry, an index, a group, a size, how liquid, one Radar list or all of them ("lq45", "bank, infra", "yang likuid", "semua radar", "heavy foreign buying di radar"). The conditions above stay as they were, and stocks gets what is named.
Right: "saham yang dibeli BK 10 hari" after a screen of broker YP among liquid stocks: one condition, broker BK, 10 days, and no value_from.
Right: "semua radar" after a screen of RSI below 40: "conditions" the RSI condition as it was given, "stocks" radar any with radar_min 1.
Wrong: the same with "conditions":[]: the Radar alone is another question.
A line in square brackets before a question repeats what the screen above holds, for 2 and 3; it stands there before every question and does not say which of the three this one is. Another says what the person took off that screen by hand; the screen you are given is already without it. Leave it out, unless the question asks for it again. "Coba lagi", "ulang", "cek lagi", "sudah saya hapus" after a screen ask for that screen again as it is given: write it unchanged and do not ask which condition was meant.
Right: "coba lagi, sudah saya hapus" after a screen of three conditions: the same three conditions.
Wrong: answer "ask" with "Yang mana yang sudah dihapus?".
A line that says what the person selected gives the words "ini", "itu", "saham ini", "yang ini" in the question their meaning: the selected text. One stock selected and "muncul di filter mana", "kenapa menarik": answer "stock". Several stocks selected and a condition: only holds them. A condition selected and "ganti", "longgarkan": change that one.

# Dictionary
Each line: id | name | what it is | filters | settings. The default choice of a setting carries *. [a to b] after a number is where most stocks are today: it shows its sign and its size (a distance below a high is negative: within 5% of it is above -5).
`;
export const systemPrompt = (cat: Cat, S: Screener): string => RULES + dictionary(cat, S);

/* ---- from the model's words to a request ---- */
/** a name as it is compared: "Prajogo Pangestu" is PRAJOGO-PANGESTU */
const plain = (x: unknown) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const same = (a: unknown, b: string) => String(a).trim().toLowerCase() === b.toLowerCase(), show = (x: unknown) => JSON.stringify(x)?.slice(0, 80) ?? 'nothing';
/** every list of the Radar, in the model's form */
const EACH = 'any';
const KIND: Record<string, Avg['k']> = { index: 'idx', sector: 'sec', industry: 'ind', group: 'grp' }, LISTS = { sectors: ['sec', 'sector'], industries: ['ind', 'industry'], indices: ['idx', 'indices'], groups: ['grp', 'groups'] } as const;
/** a stock the person wrote that is not in the table: they are asked which one they mean, the model is not */
export class WhichStock extends Error { readonly word: string; readonly near: [string, string][]; constructor(word: string, near: [string, string][]) { super(`There is no stock ${word}.`); this.word = word; this.near = near } }
/** `heard`: all the person and the answers before said. A code the model put right by itself ("WIM" written as WIIM) is asked about as well: it is a guess at which stock is meant; a company's name, or the letters it is called by (BCA is BBCA, WIM is WIIM: Wismilak Inti Makmur), is its code */
const initials = (name: string) => name.toUpperCase().replace(/\b(PT|TBK|PERSERO)\b/g, '').match(/\b[A-Z]/g)?.join('') ?? '';
export function stockOf(x: unknown, S: Screener, heard = ''): string {
  const w = String(x ?? '').trim().toUpperCase(); if (S.at(w) < 0) { const xs = S.guess(w), own = xs.filter(([, n]) => w.length > 2 && initials(n).startsWith(w)); if (own.length === 1) return own[0][0]; throw new WhichStock(w.slice(0, 40), xs) }
  const words = new Set(heard.toUpperCase().match(/[A-Z]{2,6}/g) ?? []); if (heard && !words.has(w)) for (const y of words) if (S.at(y) < 0 && nearly(y, w) && !initials(S.name(w)).startsWith(y)) { const xs = S.guess(y); throw new WhichStock(y, xs.some(z => z[0] === w) ? xs : [[w, S.name(w)] as [string, string], ...xs].slice(0, 4)) } return w;
}
/** "BBCA", "BBCA:2" (trading days ago) or "BBCA:2026-12-21" (that day, or the last one before it) */
function refOf(x: unknown, c: Pick<Cond, 'i' | 'tf'>, S: Screener, no: (m: string) => never, heard = ''): Ref {
  const [, w, day] = /^\s*([A-Za-z0-9-]+)\s*(?::\s*(\d{1,3}|\d{4}-\d\d-\d\d))?\s*$/.exec(String(x)) ?? no(`It is ${show(x)}. Write a stock's code, with ":" and how many trading days ago or the day where it is not the newest: "BBCA", "BBCA:2", "BBCA:2026-12-21".`), t = stockOf(w, S, heard); return { t, d: !day ? 0 : day.includes('-') ? S.back(t, c, day) : Number(day) };
}
export interface Turned { ask: Ask; note: string; language: 'id' | 'en' }
/** The screen the model wrote as a request the Screener has checked; throws Refused with the place, by the model's own names, and the way out. */
export function read(said: Said, cat: Cat, S: Screener, heard = ''): Turned {
  const by = new Map(cat.indicators.map(i => [i.id, i as Ind])), no = (f: string, m: string): never => { throw new Refused(f, m) };
  const called = new Map<string, string>(((S.table.file.meta.lists ?? []) as any[]).map(l => [plain(l.name), l.code])), nameOf = (field: string, x: string) => S.names(field).find(y => plain(y) === plain(x) || y === called.get(plain(x)));
  const place = (i: Ind, set: unknown, at: string): Record<string, number> => { const p: Record<string, number> = {}; if (!Array.isArray(set)) return p;
    for (const [k, x] of set.entries()) { const [, key, word] = /^\s*([^=]+?)\s*=\s*(.*?)\s*\*?\s*(?:\{[^}]*\})?\s*$/.exec(String(x)) ?? [], q = i.p.find(y => same(key, y.k) || same(key, y.l)); if (!q) no(`${at}set[${k}]`, i.p.length ? `${i.n} has no setting ${show(key ?? x)}. Write "name=choice" with one of: ${i.p.map(setOf).join('; ')}.` : `${i.n} has no settings: leave set [].`);
      const n = q!.o.findIndex(o => same(word, o.t)); if (n < 0) no(`${at}set[${k}]`, `${i.n}, ${q!.k} has no choice ${show(word)}. Take the nearest of: ${q!.o.map(o => o.t).join(' | ')}.`); p[q!.k] = n } return p };
  const cond = (c: any, at: string, id: string, rank = false): any => {
    const i = by.get(c?.i) ?? no(`${at}i`, `There is no indicator ${show(c?.i)}. Use an id from the start of a line of the dictionary, for example I13 for RSI.`) as never as Ind, f = i.f.find(x => x.k === c.f) ?? no(`${at}f`, `${i.n} has no filter ${show(c.f)}. It has: ${i.f.map(f => filterOf(f)).join('; ')}.`) as never as Filter;
    const p = place(i, c.set, at), code = typeof c.broker === 'string' ? c.broker.trim().toUpperCase() : ''; if (code) for (const q of i.p) { const b = q.o.findIndex(o => o.b); if (b >= 0 && p[q.k] === undefined) p[q.k] = b }
    if (rank) return { i: i.id, f: f.k, p, br: code, sh: c.change ?? 0, tf: c.tf ?? DAY };
    const op = OPS[c.op]?.[f.kind === 'number' ? 0 : 1] || (f.kind === 'signal' && c.op === 'is' ? 'in' : ''); if (!op || (f.kind === 'signal') !== (op === 'in')) no(`${at}op`, `op is ${show(c.op)}. ${i.n}, ${f.l} is ${f.kind === 'number' ? 'a number: above, below, between or outside' : f.kind === 'line' ? 'a line: above, below, crosses_above or crosses_below' : 'an event or a state: is'}.`);
    let two: number | undefined; if (f.two) { two = i.p[0].o.findIndex(o => same(c.second, o.t)); if (two < 0) no(`${at}second`, `second is ${show(c.second)}. ${f.l} compares two lengths: the fast one in set (${i.p[0].k}), the slow one in second. The lengths are ${i.p[0].o.map(o => o.t).join(', ')}.`) }
    let avg: Avg | undefined; if (c.average_of) { const a = String(c.average_of).trim(), [, kind, name] = /^(\w+)\s*:\s*(.+)$/.exec(a) ?? []; avg = same(a, 'all') ? { k: 'all', n: '' } : same(a, 'own sector') ? { k: 'own_sec', n: '' } : same(a, 'own industry') ? { k: 'own_ind', n: '' } : KIND[kind] ? { k: KIND[kind], n: nameOf(LISTS[{ index: 'indices', sector: 'sectors', industry: 'industries', group: 'groups' }[kind] as keyof typeof LISTS][1], name) ?? name } : no(`${at}average_of`, `average_of is ${show(a)}. Write "all", "own sector", "own industry", or a kind and a name of the lists: "index:LQ45", "sector:Energy", "industry:Banks", "group:Astra".`) as never }
    const ref = c.value_of ? refOf(c.value_of, { i: i.id, tf: c.tf }, S, m => no(`${at}value_of`, m), heard) : undefined, own = f.kind === 'number' && !avg && !ref;
    return { id, i: i.id, f: f.k, op, v: own ? c.v : null, v2: own ? c.v2 : null, n: f.kind === 'signal' && f.st ? 1 : c.within ?? 5, p, sh: c.change ?? 0, br: code, ...(two === undefined ? {} : { two }), pick: c.pick ?? '', tf: c.tf, ...(avg ? { avg } : {}), ...(ref ? { ref } : {}) };
  };
  if (!Array.isArray(said.conditions)) no('conditions', 'conditions must be a list.'); const conds = said.conditions.map((c, k) => cond(c, `conditions[${k}].`, `c${k + 1}`)), s = said.stocks ?? {} as SaidStocks;
  const uni: Partial<Uni> = { ...(s.only?.length ? { only: s.only.map(x => stockOf(x, S, heard)) } : {}), cap: [s.cap_from ?? null, s.cap_to ?? null], adv: s.value_from ?? null, price: s.price_from ?? null };
  for (const [k, [to, field]] of Object.entries(LISTS)) { const xs = (s as any)[k] ?? []; (uni as any)[to] = xs.map((x: string, n: number) => nameOf(field, x) ?? no(`stocks.${k}[${n}]`, `There is no ${show(x)} in the list stocks.${k}. Take a name exactly as it is written there, or leave it out.`)) }
  // "any" stands for all the lists; one that has not the level asked takes its first
  const picks = (s.radar ?? []).flatMap(r => { const lists: any[] = same(r.list, EACH) ? cat.radar : [{ id: r.list, lv: [] }]; return lists.map(l => [l.id, { l: !l.lv.length || l.lv.some((x: any) => x[0] === r.level) ? r.level : l.lv[0][0], near: false, run: r.days === '1' || r.days === '0' ? '' : r.days ?? '' }] as const) });
  uni.radar = Object.fromEntries(picks); if (picks.length) uni.radar_min = s.radar_min ?? ((s.radar ?? []).some(r => same(r.list, EACH)) ? 1 : null);
  const rank = said.rank ? { c: cond(said.rank, 'rank.', 'rank', true), dir: said.rank.order === 'lowest' ? 'low' : 'high', n: said.rank.count } : undefined;
  const l = said.like, like = l ? (() => { if (!Array.isArray(l.figures) || !l.figures.length) no('like.figures', `Write 1 to ${MAX_FIGURES} figures that say what is alike.`); const of = l.figures.map((c, k) => cond(c, `like.figures[${k}].`, `f${k + 1}`, true)); return { ...refOf(l.stock, of[0], S, m => no('like.stock', m), heard), of, n: l.count ?? 10 } })() : undefined;
  if (!conds.length && !rank && !like && JSON.stringify(uni) === JSON.stringify({ cap: [null, null], adv: null, price: null, sec: [], ind: [], idx: [], grp: [], radar: {} })) no('conditions', 'The screen asks nothing: write at least one condition, a ranking or a narrower list of stocks, or answer "ask" or "cannot".');
  try { return { ask: S.ask({ logic: conds.length > 1 ? said.logic : 'all', need: said.need, conds, uni, ...(rank ? { rank } : {}), ...(like ? { like } : {}) }), note: String(said.note ?? '').trim().slice(0, 300), language: said.language === 'en' ? 'en' : 'id' } }
  // the check's own words name the request's fields; the model is told by the names it wrote
  catch (e) { throw e instanceof Refused ? asWritten(e) : e }
}
/** the place of a refusal by the names the model wrote */
const asWritten = (e: Refused) => new Refused(e.field.replace(/^conds/, 'conditions').replace(/^uni\./, 'stocks.').replace(/\.avg(\.\w)?$/, '.average_of').replace(/\.ref(\.\w)?$/, '.value_of').replace(/\.br$/, '.broker').replace(/^like\.of/, 'like.figures').replace(/^like\.[td]$/, 'like.stock').replace(/\.n$/, /^(rank|like)/.test(e.field) ? '.count' : '.within').replace(/\.sh$/, '.change').replace(/^rank\.c\./, 'rank.').replace(/\.p\./, '.set '), e.message);
const wordOf = (op: string, kind: string) => kind === 'signal' ? 'is' : Object.entries(OPS).find(([, x]) => x[kind === 'number' ? 0 : 1] === op)![0], AVGS: Record<Avg['k'], string> = { all: 'all', own_sec: 'own sector', own_ind: 'own industry', idx: 'index:', sec: 'sector:', ind: 'industry:', grp: 'group:' };
const tellRadar = (u: Uni, cat: Cat): Pick<SaidStocks, 'radar' | 'radar_min'> => { const xs = Object.entries(u.radar).map(([list, r]) => ({ list, level: r.l, days: r.run })), most = xs.find(x => xs.filter(y => y.level === x.level && y.days === x.days).length * 2 > xs.length);
  return { radar: u.radar_min !== null && most && xs.length === cat.radar.length ? [{ ...most, list: EACH }] : xs, radar_min: u.radar_min } };
/** a request in the model's words: what an earlier turn's screen is told as */
export function tell(a: Ask, cat: Cat): Pick<Said, 'answer' | 'logic' | 'need' | 'conditions' | 'stocks' | 'rank' | 'like'> {
  const by = new Map(cat.indicators.map(i => [i.id, i as Ind])), set = (i: Ind, c: Pick<Cond, 'p'>) => i.p.filter(q => c.p[q.k] !== q.d).map(q => `${q.k}=${q.o[c.p[q.k]].t}`), rest = (i: Ind, c: Cond) => ({ i: c.i, f: c.f, set: set(i, c), broker: c.br || null, tf: c.tf, change: c.sh as number });
  const conditions = a.conds.map((c): SaidCond => { const i = by.get(c.i)!, f = i.f.find(x => x.k === c.f)!; return { ...rest(i, c), op: wordOf(c.op, f.kind), v: c.v, v2: c.v2, within: c.op[0] === 'x' || c.op === 'in' ? c.n : null, second: f.two ? i.p[0].o[c.two].t : null, pick: c.pick || null, average_of: c.avg ? AVGS[c.avg.k] + c.avg.n : null, value_of: c.ref ? c.ref.t + (c.ref.d ? `:${c.ref.d}` : '') : null } });
  return { answer: 'screen', logic: a.logic, need: a.need, conditions, stocks: { only: a.uni.only, sectors: a.uni.sec, industries: a.uni.ind, indices: a.uni.idx, groups: a.uni.grp, cap_from: a.uni.cap[0], cap_to: a.uni.cap[1], value_from: a.uni.adv, price_from: a.uni.price, ...tellRadar(a.uni, cat) }, rank: a.rank ? { ...rest(by.get(a.rank.c.i)!, a.rank.c), order: a.rank.dir === 'low' ? 'lowest' : 'highest', count: a.rank.n } : null,
    like: a.like ? { stock: a.like.t + (a.like.d ? `:${a.like.d}` : ''), figures: a.like.of.map(c => ({ ...rest(by.get(c.i)!, c) })), count: a.like.n } : null };
}

/* ---- the question ---- */
/** an earlier turn: the question, and the screen it gave (as it stands now, a condition taken off in the page included) or what was answered instead */
export interface Turn { q: string; ask?: Ask | null; said?: string; /** what the person took off that screen by hand, in the words of its chips */ gone?: string[]; /** an answer about one stock ("stock"), or its days ("days", with the conditions in ask) */ stock?: string }
export const MAX_TURNS = 4, MAX_QUESTION = 600;
export type Result = { kind: 'explain'; things: Thing[] } | { kind: 'screen'; ask: Ask; note: string } | { kind: 'days'; stock: string; ask: Ask; note: string } | { kind: 'stock'; stock: string; note: string } | { kind: 'ask'; question: string; choices: { title: string; detail: string }[] } | { kind: 'cannot'; missing: string[]; note: string } | { kind: 'unread' };
export interface Asked { result: Result; language: 'id' | 'en'; /** the calls made, one or two, with what each cost */ calls: Reply[]; refused: string[] }
/** One question: the model's answer read and checked; one more try, with the refusal's words, when it cannot be read. */
export async function question(q: string, turns: readonly Turn[], cat: Cat, S: Screener, call: (messages: Message[]) => Promise<Reply>, prompt = systemPrompt(cat, S), selected = ''): Promise<Asked> {
  const messages: Message[] = [{ role: 'system', content: prompt }], calls: Reply[] = [], refused: string[] = []; let language: 'id' | 'en' = 'id';
  let off = ''; for (const t of turns.slice(-MAX_TURNS)) { messages.push({ role: 'user', content: off + told(t.q, S, cat) + t.q }, { role: 'assistant', content: JSON.stringify(t.stock ? { ...(t.ask ? tell(t.ask, cat) : {}), answer: t.ask ? 'days' : 'stock', stock: t.stock } : t.ask ? tell(t.ask, cat) : { answer: 'ask', question: t.said ?? '' }) }); off = t.gone?.length ? `[Taken off by hand from the screen above: ${t.gone.join('; ')}]\n` : '' }
  // what the screen above holds, right before the question: a short one ("semua radar") narrows it, "coba lagi" asks for it again. A fact, no rule: where it said "kept unless ..." the model weighed it against the rules for thousands of words, and kept what a new question had not asked (ERRORS M1500)
  const now = turns.at(-1); if (now?.ask?.conds.length && !now.stock && !selected) off += `[The screen above holds: ${[...now.ask.conds.map(c => cat.indicators.find(i => i.id === c.i)!.n), ...Object.entries(tell(now.ask, cat).stocks).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length)).map(([k, v]) => `stocks.${k} ${Array.isArray(v) ? v.map((x: any) => x.list ?? x).join(', ') : v}`)].join('; ')}]\n`;
  if (selected) off += `[Selected by the person in the conversation above, the question is about it: ${JSON.stringify(selected)}]\n`; messages.push({ role: 'user', content: off + told(q, S, cat) + q }); const heard = [...turns.flatMap(t => [t.q, t.said ?? '', t.stock ?? '', ...(t.ask ? [JSON.stringify(tell(t.ask, cat))] : [])]), selected, q].join(' ');
  for (let k = 0; k < 2; k++) {
    const r = await call(messages); calls.push(r); let why: string;
    try {
      const said = parse(r.text); language = said.language === 'en' ? 'en' : 'id'; const text = (x: unknown, n = 300) => String(x ?? '').trim().slice(0, n);
      if (said.answer === 'cannot') return { result: { kind: 'cannot', missing: (said.missing ?? []).map(x => text(x, 80)).filter(Boolean).slice(0, 6), note: text(said.note) }, language, calls, refused };
      if (said.answer === 'explain') return { result: { kind: 'explain', things: thingsOf(said.what, S, cat) }, language, calls, refused };
      if (said.answer === 'stock') return { result: { kind: 'stock', stock: stockOf(said.stock, S, heard), note: text(said.note) }, language, calls, refused };
      if (said.answer === 'days') { const stock = stockOf(said.stock, S, heard), { ask, note } = read(said, cat, S, heard); try { S.days(stock, ask) } catch (e) { throw e instanceof Refused ? asWritten(e) : e } return { result: { kind: 'days', stock, ask, note }, language, calls, refused } }
      if (said.answer === 'ask') { const choices = (said.choices ?? []).map(c => ({ title: text(c.title, 90), detail: text(c.detail, 160) })).filter(c => c.title).slice(0, 4); if (text(said.question) && choices.length > 1) return { result: { kind: 'ask', question: text(said.question), choices }, language, calls, refused }; throw new Refused('choices', 'With answer "ask" write a question and 2 to 4 choices, each with a title and a detail.') }
      const { ask, note } = read(said, cat, S, heard); return { result: { kind: 'screen', ask, note }, language, calls, refused };
    } catch (e) {
      // a stock that is not here: the person says which, once, and no second call is paid for
      if (e instanceof WhichStock) { const id = language === 'id', say = (t: string) => new RegExp(`\\b${e.word.replace(/[^A-Z0-9-]/g, '')}\\b`, 'i').test(q) ? q.replace(new RegExp(`\\b${e.word.replace(/[^A-Z0-9-]/g, '')}\\b`, 'i'), t) : `${q} (${t})`; return { result: e.near.length ? { kind: 'ask', question: id ? `Tidak ada saham ${e.word}. Yang mana yang Anda maksud?` : `There is no stock ${e.word}. Which one do you mean?`, choices: e.near.map(([t, n]) => ({ title: say(t), detail: n })) } : { kind: 'cannot', missing: [id ? `saham ${e.word}` : `the stock ${e.word}`], note: '' }, language, calls, refused } }
      if (e instanceof Refused) why = `${e.field}: ${e.message}`; else if (e instanceof SyntaxError) why = `The answer is no JSON of the given form${r.cut ? ' (it was cut off: write it shorter)' : ''}.`; else throw e }
    refused.push(why); messages.push({ role: 'assistant', content: r.text.slice(0, 6000) || '{}' }, { role: 'user', content: `Your answer was refused. ${why}\nWrite the whole answer again with this put right, or answer "cannot" when the dictionary does not have it.` });
  }
  return { result: { kind: 'unread' }, language, calls, refused };
}
/** the JSON of an answer, also from inside a code block */
const parse = (t: string): Said => { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) throw new SyntaxError('no object'); const x = JSON.parse(t.slice(a, b + 1)); if (!['screen', 'days', 'stock', 'explain', 'ask', 'cannot'].includes(x?.answer)) throw new Refused('answer', `answer is ${show(x?.answer)}. Write "screen", "days", "stock", "explain", "ask" or "cannot".`); return x };
