/* "That is not here", and it is (ERRORS M1806: "kapan AK beli unusual?" was "cannot" for "net buy tidak biasa oleh satu broker", while three figures of one broker tell it). Every other answer of the model is checked; "cannot" was believed. Here what it calls missing is looked up:
   where each of its words is one this text, the catalog, the dictionary of traders' words, the market's lists or the brokers' list knows, nothing is missing, and it goes back once with the figures that can hold what was named, each tried before it is told. A second "cannot" stands: what a
   question means is the model's to judge. A word nobody here knows ("insider", "P/E", "dividen") leaves the answer as it is, and nothing near takes its place (EXEC UD1060). No indicator is named here: whose figure it is, and how it is held against its own past, are read off the catalog. */
import { plainWords, wordsIn } from './marks.ts';
import { isBare } from './no-figure.ts';
import { Refused, type Screener } from './screen.ts';
import type { SaidCond } from './chat.ts';

type Cat = { indicators: any[]; missing?: [string, string][] };
/** who may be named in a question, and the choice of the catalog that is it */
export const BUYERS: [RegExp, RegExp][] = [[/\b(?:asing(?:nya)?|foreign(?:ers?)?)\b/i, /^Foreign/], [/\b(?:domestik|lokal|domestic|local)\b/i, /^Domestic/], [/\b(?:institusi|insti|institutions?|institutional)\b/i, /^Institutions/], [/\b(?:ritel|retail|retel|indi)\b/i, /^Retail/], [/\bniche\b/i, /^Niche/], [/\bmixed\b/i, /^Mixed/]];
export const ONE = /^One broker/;
/** the setting of an indicator that says whose figure it is, and its choice for this buyer */
const choiceFor = (i: any, of: RegExp): [string, string] | null => { for (const p of i?.p ?? []) if (p.k !== 'clients' && p.k !== 'investor') { const o = p.o.find((o: any) => of.test(o.t)); if (o) return [p.k, o.t] } return null };
export const offers = (i: any, of: RegExp): boolean => !!i?.p.some((p: any) => p.o.some((o: any) => of.test(o.t)));
/** the brokers a question names by their codes, in capitals */
export const codesIn = (q: string, S: Screener): string[] => { const known = new Set(((S.table.file.meta as any).brokers ?? []).map((b: any) => b.code)); return [...new Set(q.match(/\b[A-Z]{2}\b/g) ?? [])].filter(x => known.has(x)) };
export const buyersIn = (q: string, S: Screener): RegExp[] => [...BUYERS.filter(([w]) => w.test(q)).map(([, of]) => of), ...(codesIn(q, S).length ? [ONE] : [])];

/** said of a figure that stands outside its own habit, whatever figure it is */
export const HABIT = /\b(?:(?:tidak|tdk|gak|ga|nggak|enggak|ndak)\s?(?:biasa(?:nya)?|wajar|normal|lazim)|di ?luar (?:kebiasaan|biasanya|normal|kewajaran)|luar biasa|un?usu?al(?:ly)?|unsual|abnormal|anomali|anomaly|outliers?|aneh|janggal)\b/i;
const SOLD = /\b(?:jual(?:an|in)?|menjual|penjualan|dijual|buang|lepas|keluar|sell(?:s|ing)?|sold)\b/i;
/** a question about how a figure was over time */
const OVER = /\b(?:paling lama|be(?:r)?(?:turut|untun)(?:-turut)?|terendah|tertinggi|terpanjang|terlama|rata-?\s?rata|berapa kali|seberapa sering|paling sering|korelasi|mirip|dibanding(?:kan)?|minggu lalu|bulan lalu|ihsg|streak|longest|lowest|highest|how often|average|correlat\w+)\b/i;
type Way = Partial<SaidCond>;
type Takes = (c: Way) => boolean;
/** How an indicator is held against its own past, by what the catalog says of its figure: one that is itself so many deviations, one that takes a comparison with its past, one that is a place from 0 to 100 among its own days */
function habitOf(i: any, sold: boolean): Way | null {
  for (const f of i.f) { if (f.kind !== 'number') continue; if (f.u === 'SD') return { f: f.k, op: sold ? 'below' : 'above', v: sold ? -2 : 2 }; if (f.past?.sd) return { f: f.k, op: sold ? 'below' : 'above', v: 2, past: 'sd' }; if (i.p.some((p: any) => p.k === 'baseline') && /^(?:rank|.*rank)/i.test(f.l)) return { f: f.k, op: sold ? 'below' : 'above', v: sold ? 10 : 90 } }
  return null;
}
/** the shortest stretch of days an indicator offers: a day out of the ordinary is one day */
const daily = (i: any): string[] => { const p = i.p.find((p: any) => p.k === 'window'); return p?.o.some((o: any) => o.t === '1 day') && p.o[p.d].t !== '1 day' ? ['window=1 day'] : [] };
/** The figures of one buyer that the table can be asked by, those of what was named first. `habit`: held against their own past */
export function figuresFor(of: RegExp, code: string | null, S: Screener, cat: Cat, takes: Takes, o: { habit?: boolean; sold?: boolean; most?: number; first?: ReadonlySet<string> } = {}): Way[] {
  const out: { w: Way; at: number }[] = [];
  cat.indicators.forEach((i, k) => { if (!S.has(i.id)) return; const c = choiceFor(i, of); if (!c) return; const as = o.habit ? habitOf(i, !!o.sold) : (f => f && { f: f.k, op: o.sold ? 'below' as const : 'above' as const, v: 0 })(i.f.find((f: any) => f.kind === 'number' && !f.two)); if (!as) return;
    const p = i.p.find((p: any) => p.k === c[0]), w: Way = { i: i.id, ...as, set: [...(p.o[p.d].t === c[1] ? [] : [c.join('=')]), ...(o.habit ? daily(i) : [])], broker: ONE.test(c[1]) ? code : null }; if (out.length < 40 && takes(w)) out.push({ w, at: (o.first?.has(i.id) ? 0 : 1000) + k }) });
  return out.sort((a, b) => a.at - b.at).slice(0, o.most ?? 3).map(x => x.w);
}
const told = (S: Screener, w: Way): string => `${JSON.stringify(Object.fromEntries(Object.entries(w).filter(([k, v]) => v !== null && !(k === 'set' && !(v as unknown[]).length))))} (${S.ind(w.i!).n})`;

/* the words a sentence is held together by, the sides of a trade and time: none of them says what is asked for */
const GLUE = new Set(` yang oleh satu sebuah suatu dari di ke untuk dan atau pada dalam dengan secara tentang terhadap adalah itu ini nya saham sahamnya emiten data datanya informasi angka angkanya nilai nilainya ukuran indikator filter syarat kondisi hari harian minggu bulan tahun kapan saat ketika waktu tanggal apa mana siapa berapa semua seluruh setiap tiap per
 tidak tdk belum ada tersedia bisa besar kecil banyak sedikit paling lebih sangat jumlah total broker kode pihak pelaku investor klien pembeli penjual sekaligus tertentu masing the a an of by for in on to and or with one single all every each no not is are was which what when who how much many day days week month year stock stocks figure figures broker brokers investor investors
 beli jual membeli menjual dibeli dijual pembelian penjualan net nett bersih buy sell buys sells buying selling bought sold masuk keluar transaksi trade trades naik turun tinggi rendah high low
 rata average mean level terendah tertinggi terpanjang terlama lama runtun beruntun berturut turut sering jarang seberapa dibanding dibandingkan perbandingan antara sejak selama pergerakan gerak gerakan korelasi correlation tren trend harga price ihsg index indeks lowest highest longest often since between streak row compared against last lalu kemarin `.split(/\s+/));
let words: { of: unknown; id: string; known: Set<string> } | null = null;
/** every word the catalog's names and the market's lists are made of */
function knownIn(S: Screener, cat: Cat): Set<string> {
  const id = S.table.file.id; if (words?.of === cat && words.id === id) return words.known; const known = new Set<string>(), add = (x: unknown) => { for (const w of plainWords(String(x ?? '')).trim().split(' ')) if (w.length > 1) known.add(w) };
  for (const i of cat.indicators) if (S.has(i.id)) [i.n, i.h, i.s, ...(i.y ?? [])].forEach(add); for (const l of ['sector', 'industry', 'indices', 'groups']) S.names(l).forEach(add); for (const b of (S.table.file.meta as any).brokers ?? []) known.add(String(b.code).toLowerCase()); words = { of: cat, id, known }; return known;
}
/** The words of what the model calls missing that nothing here knows; none: all of it is here. `null`: it names something the catalog itself says is not there, or a word without a figure */
export function unknownIn(missing: readonly string[], S: Screener, cat: Cat): string[] | null {
  const isStock = (t: string) => S.at(t) >= 0, said = missing.join(' ; '), plain = plainWords(said); if (!plain.trim()) return null;
  if ((cat.missing ?? []).some(([n]) => { const w = plainWords(n.replace(/\(.*?\)/g, '')); return w.trim().length > 1 && plain.includes(w) }) || /\bP\s?\/\s?[EB]\b/i.test(said) || wordsIn(said, isStock).some(([, t]) => isBare(t))) return null;
  const known = knownIn(S, cat), terms = new Set(wordsIn(said, isStock).flatMap(([a]) => plainWords(a).trim().split(' '))), rest = said.replace(HABIT, ' '); return plainWords(rest).trim().split(' ').filter(w => w && !GLUE.has(w) && !known.has(w) && !terms.has(w) && !/^\d+%?$/.test(w) && S.at(w.toUpperCase()) < 0 && !BUYERS.some(([b]) => b.test(w)));
}
/** What goes back to the model for a "cannot" of something that is here; null where the answer may stand */
export function there(q: string, missing: readonly string[], S: Screener, cat: Cat, takes: Takes): Refused | null {
  const xs = missing.filter(x => typeof x === 'string'); if (!xs.length || unknownIn(xs, S, cat)?.length !== 0) return null;
  const all = `${q} ; ${xs.join(' ; ')}`, habit = HABIT.test(all), sold = SOLD.test(q), codes = codesIn(q, S), named = new Set(cat.indicators.filter(i => [i.n, i.h, ...(i.y ?? [])].some(n => n && plainWords(n).trim().length > 2 && plainWords(all).includes(plainWords(n)))).map(i => i.id as string));
  const over = OVER.test(q), forms = buyersIn(all, S).flatMap(of => figuresFor(of, ONE.test(of.source) || of === ONE ? codes[0] ?? null : null, S, cat, takes, { habit, sold, first: named })), other = [...named].filter(id => S.has(id) && !forms.some(w => w.i === id)).slice(0, 3); if (!forms.length && !other.length && !over) return null;
  return new Refused('missing', `What you call missing (${xs.map(x => `"${x.slice(0, 80)}"`).join(', ')}) is here. ${[...(forms.length ? [`${codes.length ? codes.join(', ') : 'Of that buyer'}: ${forms.map(w => told(S, w)).join('; ')}`] : []), ...(other.length ? [`${other.map(id => `${id} (${S.ind(id).n})`).join(', ')}`] : []), ...(over ? ['How low, high, long or often a figure of named stocks or of IHSG was, on average, in total, or against another week, is answer "measure"'] : [])].join('. ')}. Right: the answer the question asks for ("measure" for how it was over time, "days" for when, "screen" for which stocks) with the one that fits. Wrong: "cannot" because one indicator lacks a buyer that another has. Only where the question looks for something else that is not here, write "cannot" again and name that in missing.`);
}
/** Told before a question that names a buyer the catalog's most common figures do not all take: which do, and where the question asks for what is out of the ordinary, how it is asked of that buyer */
export function toldBuyers(q: string, S: Screener, cat: Cat, takes: Takes): string {
  const codes = codesIn(q, S), whose = buyersIn(q, S), habit = HABIT.test(q), lines: string[] = []; if (!whose.length || !habit && !codes.length) return '';
  for (const of of whose.slice(0, 3)) { const one = of === ONE, name = one ? codes.join(', ') : of.source.replace(/^\^/, ''); if (habit) { const ws = figuresFor(of, one ? codes[0] : null, S, cat, takes, { habit, sold: SOLD.test(q), most: 2 }); if (ws.length) lines.push(`${name} against its own past: ${ws.map(w => told(S, w)).join(' or ')}`) } else if (one) lines.push(`${name}: one broker each. Figures that take one: ${cat.indicators.filter(i => S.has(i.id) && choiceFor(i, ONE)).slice(0, 24).map(i => i.id).join(', ')}`) }
  return lines.length ? `[${lines.join('. ')}. What the question itself says goes before this.]\n` : '';
}
