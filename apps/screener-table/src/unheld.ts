/* What a question says and an answer of the model does not hold (ERRORS M1949, EXEC UD1148). Three things are done with it, in this order:

   1. What the program knows it writes itself: the broker the question names, a number in the unit of its figure, how many stocks, the settings of a ranking, rupiah in place of a percent. A refusal asks the model for all of its answer once more, for something that is known here.
   2. What only the model can say is asked for once (chat.ts `question`).
   3. What was not asked for and the second answer does not hold either is told to the person, in a sentence of its own. The second answer was looked at by nothing: a list of the whole market stood under "dari saham itu", and a share of each stock's own trading under "paling banyak".

   Each check is held against what was written for this question alone, never against what the answer above brings along. */
import { slipOf, unset, type Cat, type Said } from './chat.ts';
import { buyersIn, codesIn } from './gives.ts';
import { inDigits, lengthIn, manyIn } from './said-in.ts';
import { DAY } from './keys.ts';
import { Refused, type Ask, type Cond, type Screener } from './screen.ts';
import { LONG, isTime, lengthOf, settingsIn, sumsOf } from './sums.ts';
import { nearestOf } from './exact.ts';

/** what a check is told as where nothing asks for it again: `w`, the words of the question it is about */
const SAYS: Record<string, (w: string) => [id: string, en: string]> = {
  off: () => ['Yang Anda minta dihapus masih ada di daftar ini.', 'What you asked to take off is still in this list.'],
  chart: () => ['Ini daftar seluruh bursa, bukan saham di chart ini saja.', 'This is a list of the whole market, not of the stock of this chart alone.'],
  either: w => [`Semua syarat di sini harus terpenuhi sekaligus: "${w}" tidak dibaca sebagai pilihan.`, `Every condition here must hold: "${w}" is not read as a choice.`],
  timeless: w => [`Angkanya dari hari terbaru, bukan dari ${w}.`, `Its figures are of the newest day, not of ${w}.`],
  nearby: () => ['Jarak dari garis di sini termasuk yang jauh, bukan hanya yang dekat.', 'The distance from the line here also takes those far from it, not only those near.'],
  denied: w => [`"${w}" di sini justru dicari, bukan dikecualikan.`, `"${w}" is what is looked for here, not what is left out.`],
  kept: w => [`Tidak ada saham yang dikeluarkan dari daftar ini ("${w}").`, `No stock is left out of this list ("${w}").`],
  moment: w => [`Dibaca sampai candle terbaru, bukan hanya ${w}.`, `It is read up to the newest candle, not only ${w}.`],
  day: w => [`Ini keadaan hari terbaru, bukan ${w}.`, `This is the newest day, not ${w}.`],
  broker: w => [`Broker ${w} disebut di pertanyaan, tetapi tidak dipakai di jawaban ini.`, `Broker ${w} is named in the question, and not used in this answer.`],
  names: w => [`${w} disebut di pertanyaan, tetapi tidak dipakai di jawaban ini.`, `${w} is named in the question, and not used in this answer.`],
  rank: () => ['Urutannya memakai setelan bawaan, bukan setelan syaratnya.', 'The ranking has the usual settings, not those of the condition.'],
  each: w => [`Batas "${w}" dikenakan ke tiap saham, bukan ke angka kelompoknya.`, `The limit "${w}" is held against each stock, not against the figure of its group.`],
  median: () => ['Yang dihitung rata-rata, bukan median.', 'It is an average, not a median.'],
  those: () => ['Ini dari seluruh bursa, bukan dari saham jawaban di atas.', 'This is of the whole market, not of the stocks of the answer above.'],
};
/** what a question names or leaves out by name, and the answer does not hold, is told however often it was asked for: it is so, whatever the words mean */
export const ALWAYS = new Set(['broker', 'names', 'kept']);
export const unheld = (name: string, r: Refused, id: boolean, w = (m => m?.[1] ?? m?.[2] ?? '')(/^The question names ([A-Z]{4}(?:, [A-Z]{4})*)\b|"([^"]+)"/.exec(r.message))): string => SAYS[name]?.(w.trim().replace(/\s+(?:yang|yg|dan|dengan|that|which|and|with)$/i, ''))[id ? 0 : 1] ?? '';

/** An amount written in another unit than its figure has, put right where it stands: "1,5 triliun" as 1.5 on a figure in billions (chat.ts `slipOf`) */
export function inUnits(q: string, a0: Ask, cat: Cat, language: 'id' | 'en'): Ask {
  let a = a0; for (let n = 0; n < 6; n++) { const x = slipOf(q, a, cat, language); if (!x) return a; a = x.k !== undefined ? { ...a, conds: a.conds.map((c, k) => k === x.k ? { ...c, [x.key]: x.to } : c) } : { ...a, uni: { ...a.uni, ...(x.key === 'adv' ? { adv: x.to } : { cap: a.uni.cap.map((v, k) => k === Number(x.key) ? x.to : v) as Ask['uni']['cap'] }) } } } return a;
}

type Figure = { i?: unknown; set?: string[] | null; broker?: string | null };
/** the choice of an indicator that reads one broker by its code */
const oneOf = (cat: Cat, x: Figure | null | undefined): { k: string; l: string; t: string } | null => { const i = cat.indicators.find(y => y.id === String(x?.i ?? '').trim()); for (const p of i?.p ?? []) { const o = p.sum ? undefined : p.o.find((o: any) => o.b); if (o) return { k: p.k, l: p.l, t: o.t } } return null };
const FEW = /^\s*(?:who|group)\s*=\s*(?:foreign|domestic)/i, CLIENTS = /^\s*clients\s*=\s*(?:foreign|domestic)/i;
/** "Broker ZP-F" with "clients=Foreign" and no broker: whose clients they are said, and the broker left out. The question names one and only one, so it is that one */
export function brokered(said: Said, q: string, S: Screener, cat: Cat): Said {
  const codes = codesIn(q, S), t = said.table, all: (Figure | null | undefined)[] = [...(said.conditions ?? []), said.rank, ...(t?.figures ?? []), ...(said.columns ?? []), said.measure?.figure, ...(said.like?.figures ?? [])]; if (codes.length !== 1 || all.some(x => x?.broker)) return said; let n = 0;
  const of = <T extends Figure | null | undefined>(x: T): T => { const o = oneOf(cat, x), set = x?.set ?? []; if (!x || !o || !Array.isArray(set)) return x; const who = set.find(y => [o.k, o.l].some(k => String(y).split('=')[0].trim().toLowerCase() === k.toLowerCase())), one = who !== undefined && String(who).split('=')[1]?.trim().toLowerCase() === o.t.toLowerCase(); if (!one && !(set.some(y => CLIENTS.test(String(y))) && (who === undefined || FEW.test(String(who))))) return x; n++; return { ...x, broker: codes[0], set: set.filter(y => y !== who) } };
  const out = { ...said, conditions: said.conditions?.map(of), ...(said.rank ? { rank: of(said.rank) } : {}), ...(t ? { table: { ...t, figures: t.figures?.map(of) } } : {}), ...(said.columns ? { columns: said.columns.map(of) } : {}), ...(said.measure?.figure ? { measure: { ...said.measure, figure: of(said.measure.figure) } } : {}), ...(said.like?.figures ? { like: { ...said.like, figures: said.like.figures.map(of) } } : {}) } as Said; return n ? out : said;
}
/** What brokers did is known by the day, so a week of it is 5 days and a month 20: "KZ beli on weekly basis" came as weekly candles, or as "window=1 week", and was refused (ERRORS M1976). A length of its own stands; on weekly candles "within 2" is two weeks */
export function byDays(said: Said, S: Screener, cat: Cat): Said {
  let n = 0; const of = <T extends any>(x0: T): T => { const x = x0 as any, i = x && typeof x === 'object' ? cat.indicators.find(y => y.id === String(x.i ?? '').trim()) as any : null, time = i?.p.find((q: any) => isTime(q)) ?? i?.p.find((q: any) => q.o.length > 1 && q.o.every((o: any) => lengthIn(o.t) !== null)); if (!time || !S.ofBrokers({ i: i.id })) return x0; const set: unknown[] = Array.isArray(x.set) ? x.set : [], at = set.findIndex(y => [time.k, time.l].some((k: string) => String(y).split('=')[0].trim().toLowerCase() === k.toLowerCase())), word = at < 0 ? null : String(set[at]).split('=').slice(1).join('=').replace(/\*|\{[^}]*\}/g, '').trim(), long = x.tf in LONG ? { weekly: 5, monthly: 20 }[x.tf as 'weekly'] : null;
    const near = (d: number | null) => d === null ? -1 : time.o.findIndex((o: any) => { const y = lengthIn(o.t); return y !== null && Math.abs(y - d) <= 0.05 * d }), known = word !== null && time.o.some((o: any) => o.t.toLowerCase() === word.toLowerCase()), own = word === null ? null : lengthIn(word), to = long !== null && (own === null || own <= 1) ? near(long) : !known && word !== null && /week|minggu|pekan|month|bulan|year|tahun/i.test(word) ? near(own) : -1; if (to < 0 && long === null) return x0;
    n++; return { ...x, ...(long !== null ? { tf: DAY, ...(Number.isInteger(x.within) ? { within: x.within * long } : {}) } : {}), ...(to >= 0 ? { set: [...set.filter((_, k) => k !== at), `${time.k}=${time.o[to].t}`] } : {}) } };
  const t = said.table, out = { ...said, conditions: said.conditions?.map(of), ...(said.rank ? { rank: of(said.rank) } : {}), ...(t ? { table: { ...t, figures: t.figures?.map(of) } } : {}), ...(said.columns ? { columns: said.columns.map(of) } : {}), ...(said.measure?.figure ? { measure: { ...said.measure, figure: of(said.measure.figure) } } : {}) } as Said; return n ? out : said;
}
/** A broker the question names as one ("broker ZP", "ZP-F"), and no part of the answer holds */
export function lostBroker(q: string, held: unknown, S: Screener): Refused | null {
  const known = new Set(codesIn(q, S)), named = [...q.matchAll(/\bbrokers?\s+([A-Z]{2})\b|\b([A-Z]{2})\s?-\s?(?:F|D|asing|foreign|lokal|domestik|domestic)\b/g)].map(m => m[1] ?? m[2]).filter(x => known.has(x)), text = JSON.stringify(held), gone = [...new Set(named)].filter(x => !new RegExp(`\\b${x}\\b`).test(text));
  return gone.length ? new Refused('conditions[0].broker', `The question names broker "${gone.join(', ')}", and the answer does not. Right: "broker":"${gone[0]}" in the figure that is of it, with "who=One broker" (and "clients=Foreign" for "${gone[0]}-F"). Wrong: everybody's trades. Where the letters mean something else, write the same answer again.`) : null;
}

/** said of an amount, where a share of each stock's own trading is another thing */
const AMOUNT = /\b(?:paling|ter)\s?(?:banyak|besar|gede)\b|\b(?:most|largest|biggest)\b/i, SHARE = /%|\b(?:persen\w*|persentase|porsi\w*|percent\w*|share|dibanding\w*|terhadap|relati\w+|rasio|ratio|versus|vs|compared|(?:men)?domina\w*|(?:me)?ngua\w+|(?:di)?kuasai|peran\w*|andil|kontribusi|intens\w*)\b|\bdari\s+(?:total|seluruh|semua)?\s*(?:nilai|transaksi)|\bof\s+(?:its|the|all|total)\b/i;
/** The same trades in rupiah: the figure of the catalog that adds up the same rows over the same days, and is no share of anything. Read off the sums (sums.ts), so a new figure of net buying is known here by itself. Null: the catalog has none */
export function inRp(S: Screener, cat: Cat, c: Cond): Cond | null {
  if (c.with || c.past || c.place || c.sh) return null; const rowsOf = (i: any, f: string, p: Record<string, number>, x?: Cond['x']) => { const s = settingsIn(i, { p, x: x as Record<string, number> | undefined }), y = sumsOf(i.id, f, s); return y && { y, key: `${y.market} ${y.rows(c.br || '').sort().join()}`, n: lengthOf(s) } }, own = rowsOf(S.ind(c.i), c.f, c.p, c.x); if (!own || own.y.of === null) return null;
  for (const i of cat.indicators) { if (i.id === c.i || i.g !== 'Flow' || !S.has(i.id)) continue; const I = S.ind(i.id) as any; if (I.p.reduce((n: number, y: any) => n * y.o.length, 1) > 500) continue; const ways = I.p.reduce((xs: Record<string, number>[], q: any) => xs.flatMap(x => q.o.map((_: unknown, n: number) => ({ ...x, [q.k]: n }))), [{}]) as Record<string, number>[];
    for (const f of I.f) { if (f.kind !== 'number') continue; const same = ways.map(p => ({ p, x: rowsOf(I, f.k, p) })).filter(y => y.x && y.x.y.of === null && y.x.key === own.key); if (!same.length) continue; const { x: _, as: _1, ...bare } = c as Cond & { as?: unknown }, hit = c.dates ? same[0] : same.find(y => y.x!.n === own.n); if (hit) return { ...bare, i: i.id, f: f.k, p: hit.p } as Cond;
      const time = I.p.find((q: any) => q.o.some((o: any) => Number.isFinite(lengthOf(o.s)) && lengthOf(o.s) > 0)); if (!time) continue; const at = nearestOf(time, own.n), near = same.find(y => y.p[time.k] === at); if (near) return { ...bare, i: i.id, f: f.k, p: near.p, x: { [time.k]: own.n } } as Cond } }
  return null;
}
/** The ranking an answer wrote, with what the question says of it and the program knows. `doubt`: what only the model can say */
export function ranked(q: string, a0: Ask, said: Said, S: Screener, cat: Cat): { ask: Ask; doubt?: Refused; /** put into rupiah here: said, for the model wrote a share */ rp?: 1 } {
  if (!a0.rank || !said.rank) return { ask: a0 }; let a = a0, doubt: Refused | undefined; const put = (rank: Ask['rank']) => { try { a = S.ask({ ...a, rank }); return true } catch (e) { if (e instanceof Refused) return false; throw e } };
  // how many: a number of the question that was written stays, whatever else it names ("20 saham likuid, 5 teratas")
  const n = manyIn(q), mine = a.rank!.n; if (n && n !== mine && !new RegExp(`(?<![\\d.,])${mine}(?![\\d]|[.,]\\d)`).test(inDigits(q))) put({ ...a.rank!, n });
  // a condition on the same figure has settings, and the ranking names none: they are the same buyer's, unless the question names two
  const other = unset(said, cat); if (other) { const k = (said.conditions ?? []).findIndex(c => c.i === said.rank!.i && (c.set?.length || c.broker)), c = a.conds[k]; if (buyersIn(q, S).length > 1 || !c || !put({ ...a.rank!, c: { ...a.rank!.c, p: c.p, br: c.br, ...(c.x ? { x: c.x } : {}), ...(c.dates ? { dates: c.dates } : {}) } as Cond })) doubt = other }
  if (!SHARE.test(q) && (a.rank!.c.br || AMOUNT.test(q))) { const c = inRp(S, cat, a.rank!.c as Cond); if (c && put({ ...a.rank!, c })) return { ask: a, rp: 1, ...(doubt ? { doubt } : {}) } } return { ask: a, ...(doubt ? { doubt } : {}) };
}
