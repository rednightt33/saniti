/* What a question says and an answer of the model does not hold (ERRORS M1937, EXEC UD1147). Three things are done with it, in this order:

   1. What the program knows it writes itself: the broker the question names, a number in the unit of its figure, how many stocks, the settings of a ranking, rupiah in place of a percent. A refusal asks the model for all of its answer once more, for something that is known here.
   2. What only the model can say is asked for once (chat.ts `question`).
   3. What was not asked for and the second answer does not hold either is told to the person, in a sentence of its own. The second answer was looked at by nothing: a list of the whole market stood under "dari saham itu", and a share of each stock's own trading under "paling banyak".

   Each check is held against what was written for this question alone, never against what the answer above brings along. */
import { slipOf, unset, type Cat, type Said } from './chat.ts';
import { buyersIn, codesIn } from './gives.ts';
import { inDigits, manyIn } from './said-in.ts';
import { Refused, type Ask, type Cond, type Screener } from './screen.ts';
import { lengthOf, settingsIn, sumsOf } from './sums.ts';
import { nearestOf } from './exact.ts';
import { SAME } from './measure.ts';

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
const oneOf = (cat: Cat, x: Figure | null | undefined): { k: string; l: string; t: string } | null => { const i = cat.indicators.find(y => y.id === String(x?.i ?? '').trim()); for (const p of i?.p ?? []) { const o = p.o.find((o: any) => o.b); if (o) return { k: p.k, l: p.l, t: o.t } } return null };
const FEW = /^\s*(?:who|group)\s*=\s*(?:foreign|domestic)/i, CLIENTS = /^\s*clients\s*=\s*(?:foreign|domestic)/i;
/** "Broker ZP-F" with "clients=Foreign" and no broker: whose clients they are said, and the broker left out. The question names one and only one, so it is that one */
export function brokered(said: Said, q: string, S: Screener, cat: Cat): Said {
  const codes = codesIn(q, S), t = said.table, all: (Figure | null | undefined)[] = [...(said.conditions ?? []), said.rank, ...(t?.figures ?? []), ...(said.columns ?? []), said.measure?.figure, ...(said.like?.figures ?? [])]; if (codes.length !== 1 || all.some(x => x?.broker)) return said; let n = 0;
  const of = <T extends Figure | null | undefined>(x: T): T => { const o = oneOf(cat, x), set = x?.set ?? []; if (!x || !o || !Array.isArray(set)) return x; const who = set.find(y => [o.k, o.l].some(k => String(y).split('=')[0].trim().toLowerCase() === k.toLowerCase())), one = who !== undefined && String(who).split('=')[1]?.trim().toLowerCase() === o.t.toLowerCase(); if (!one && !(set.some(y => CLIENTS.test(String(y))) && (who === undefined || FEW.test(String(who))))) return x; n++; return { ...x, broker: codes[0], set: set.filter(y => y !== who) } };
  const out = { ...said, conditions: said.conditions?.map(of), ...(said.rank ? { rank: of(said.rank) } : {}), ...(t ? { table: { ...t, figures: t.figures?.map(of) } } : {}), ...(said.columns ? { columns: said.columns.map(of) } : {}), ...(said.measure?.figure ? { measure: { ...said.measure, figure: of(said.measure.figure) } } : {}), ...(said.like?.figures ? { like: { ...said.like, figures: said.like.figures.map(of) } } : {}) } as Said; return n ? out : said;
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

/** How far an indicator moved between two days ("berapa peningkatan broker institusi dari 3 Des?"). TEMPORARY, until the answer of a movement is built (EXEC UD1151): the calculator's "change" is of the price, whatever figure stands beside it, and "AMRT naik 2,4%" stood under a question for
    the institutions' net buying (ERRORS M1936). Of one stock it is told day by day, from the day named, where both ends stand; anything else is refused and says why */
export function movedIn(said: Said, S: Screener, cat: Cat, above?: Ask): Said {
  const m = said.measure, f = m?.figure, id = String(f?.i ?? '').trim(); if (said.answer !== 'measure' || !m || !f || String(m.tell ?? '').trim().toLowerCase() !== 'change' || Object.hasOwn(SAME, id)) return said; const i = cat.indicators.find(x => x.id.toLowerCase() === id.toLowerCase()); if (!i) return said;
  const of = (m.of?.length ? m.of : above?.uni.only ?? []).map(t => String(t).trim().toUpperCase()), no = (field: string, why: string): never => { throw new Refused(field, `"change" is how far the price moved, and ${i.n} is written in figure. ${why}`) };
  if (of.length !== 1 || S.at(of[0]) < 0) no('measure.of', 'How far an indicator moved is told of one stock: name one in of.'); if (said.conditions?.length || m.against || m.per) no('measure.tell', 'How far an indicator moved is told day by day, without conditions, per and against: write them empty, or tell "average", "lowest", "highest" or "last".');
  const days = S.bars?.days ?? [], from = /^\d{4}-\d\d-\d\d$/.test(String(m.from ?? '')) ? String(m.from) : null, to = m.to && String(m.to) < (days.at(-1) ?? '') ? String(m.to) : null; if (to && to < brokerDayOf(S)) no('measure.to', 'It is told to the newest day: write to null.');
  const n = from ? days.filter(d => d >= from).length : MOVED; return { ...said, answer: 'table', measure: null, same: false, stocks: { ...said.stocks, only: [of[0]] } as Said['stocks'], table: { shape: 'groups', by: 'day', figures: [{ ...f, i: i.id, dates: null, last: null, every: null, how: null }], first: Math.min(Math.max(2, n), MOST_MOVED), order: 'highest', sort: null, month: null, above: null, below: null } as unknown as Said['table'] };
}
const MOVED = 20, MOST_MOVED = 60, brokerDayOf = (S: Screener): string => S.flows?.last ?? S.bars?.days.at(-1) ?? '';
