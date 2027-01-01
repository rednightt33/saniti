/* The days a person marks on the Terminal's chart with Alt+S (S1, S2 ...), beside the period picked with Alt+B (B), for questions to the AI chat (EXEC UD1164; the user 2027-01-01: "meremark hanya 1 tanggal", "siapa broker yang paling banyak membeli", "Satu daftar periode").
   One reading of their names for the chart, the page and the engine: which of them a question is of, and how many days they come to. Pure. */
export interface DayMark { /** S1, S2 ... or B */ n: string; /** its first and its last day; of a coin's shorter candle that candle, with its time */ from: string; to: string }
/** of one ticker, the period of Alt+B aside */
export const MOST_MARKS = 10, PERIOD = 'B';
/** as they stand on the chart, from the left */
export const inOrder = <T extends { from: string; to: string }>(xs: readonly T[]): T[] => [...xs].sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : a.to > b.to ? 1 : 0);
const ONE = /(?<![A-Za-z0-9])[Ss](\d{1,2})(?![A-Za-z0-9])/g, EVERY = /\balt\s*[+-]?\s*s\b(?!\s*\d)/i, OF_B = /(?<![A-Za-z0-9+&.'-])(?<!\d\s)B(?![A-Za-z0-9+&'-])|\balt\s*[+-]?\s*b\b|\bperiode?\s+b\b/, LOW_B = /\balt\s*[+-]?\s*b\b|\bperiode?\s+b\b/i;
/** The marks a question names: "di S2", "S1 dan S3", "bandingkan B dengan S1", "di alt+S ini" (every S). These are names that the chart gave, so the program reads them; what else is meant is the model's to say */
export function namedIn<T extends DayMark>(q: string, ms: readonly T[]): T[] {
  const ns = new Set([...q.matchAll(ONE)].map(m => `S${Number(m[1])}`)), all = EVERY.test(q), b = OF_B.test(q) || LOW_B.test(q); return ms.filter(m => m.n === PERIOD ? b : all || ns.has(m.n));
}
/** The names of a question that stand for no mark there is: "di S2" once S2 was taken off. Said, never answered with the others (ERRORS M2020) */
export const unknownIn = (q: string, ms: readonly DayMark[]): string[] => [...new Set([...q.matchAll(ONE)].map(m => `S${Number(m[1])}`))].filter(n => !ms.some(m => m.n === n));

/* ---- along from a mark ---- */
const SINCE = '(?:sejak|semenjak|dari|mulai(?:\\s+(?:dari|sejak))?|since|from|starting(?:\\s+(?:from|at))?)', AFTER = '(?:se(?:sudah|telah|habis)|after|following)', BEFORE = '(?:sebelum|before)', TILL = '(?:sampai(?:\\s+(?:dengan|ke))?|hingga|s/d|until|till|through|up\\s+to)', NEXT = '\\s+(?:(?:tanda|tanggal|hari|candle|the|mark)\\s+)*', UNIT = '(hari|candle|bar|minggu|pekan|bulan|days?|candles?|bars?|weeks?|months?)(?:\\s+(?:bursa|trading))?';
const before = (k: string, d: string): boolean => k.slice(0, d.length) < d, past = (k: string, d: string): boolean => k.slice(0, d.length) > d, on = (day: string, n: number): string => new Date(Date.parse(`${day.slice(0, 10)}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** The stretch a question goes along from a mark it names, which is not the mark itself: "sejak S1", "dari S1 sampai S2", "sesudah S1", "10 hari sebelum S2" (ERRORS M2020). `keys`: the candles there are, from the first; `end`: the newest day where the last candle began before it. `between`: two marks that may as well be meant alone, or held against each other ("antara S1 dan S2", "S1-S2").
    "around": about a mark, which names no stretch. Null where the question is of the marks themselves, or names more of them than that */
export function alongIn(q: string, ms: readonly DayMark[], keys: readonly string[], end = keys.at(-1) ?? ''): { from: string; to: string; between?: 1 } | 'around' | null {
  const named = namedIn(q, ms); if (!named.length || named.length > 2 || !keys.length) return null; const at = (n: string) => named.findIndex(m => m.n === n), put = (k: number, x: string) => k < 0 ? x : `<${k}>`, t = q.replace(ONE, (x, d) => put(at(`S${Number(d)}`), x)).replace(new RegExp(OF_B.source, 'g'), x => put(at(PERIOD), x)).toLowerCase(), has = (x: string) => new RegExp(x).test(t);
  if (named.length === 2) { const [a, z] = inOrder(named), pair = { from: a.from, to: a.to > z.to ? a.to : z.to }; return has(`<\\d>\\s*${TILL}${NEXT}<\\d>|\\b(?:from|dari)${NEXT}<\\d>\\s*(?:to|ke)${NEXT}<\\d>`) ? pair : has(`\\b(?:antara|between)${NEXT}<\\d>\\s*(?:dan|and|&)\\s*<\\d>|<\\d>\\s*(?:-|–|\\.\\.)\\s*<\\d>`) ? { ...pair, between: 1 } : null }
  const m = named[0], L = m.from.length, cut = (k: string) => k.slice(0, L), N = `${NEXT}<0>`, far = new RegExp(`\\b(\\d{1,3}|se)\\s*${UNIT}\\s+(${AFTER}|${BEFORE}|${SINCE})${N}`).exec(t), a = has(`\\b${AFTER}${N}`), b = has(`\\b${BEFORE}${N}`), nowOn = has(`<0>\\s*(?:(?:${TILL})\\s+(?:sekarang|hari ini|kini|now|today)|ke depan|dan seterusnya|onwards?)`);
  if (has(`\\b(?:(?:di\\s+)?sekitar|around)${N}`)) return 'around'; if (!a && !b && !nowOn && !has(`\\b${SINCE}${N}`)) return has(`\\b${TILL}${N}`) ? { from: cut(keys[0]), to: m.to } : null;
  const side = b ? keys.filter((k, i) => before(k, m.from) && !(keys[i + 1] && past(keys[i + 1], m.from)) /* a week that holds it is not before it */) : keys.filter(k => a ? past(k, m.to) : !before(k, m.from)), none = b ? on(m.from, -1) : on(m.to, 1); if (!side.length) return { from: none, to: none } /* nothing came after it: a day without a candle, and the answer says so */;
  if (far) { const n = far[1] === 'se' ? 1 : Number(far[1]), days = [...new Set(side.map(cut))], week = keys.length > 1 && Date.parse(`${keys[1].slice(0, 10)}T00:00:00Z`) - Date.parse(`${keys[0].slice(0, 10)}T00:00:00Z`) > 5 * 864e5, unit = /^(?:candle|bar)/.test(far[2]) ? 0 : /^(?:hari|day)/.test(far[2]) ? week ? 1.4 : 0 : /^(?:minggu|pekan|week)/.test(far[2]) ? 7 : 30.4;
    if (!unit) { const xs = b ? days.slice(-n) : days.slice(0, n); return { from: xs[0], to: xs.at(-1)! } } const way = Math.ceil(n * unit); return b ? { from: on(m.from, -way), to: on(m.from, -1) } : { from: a ? on(m.to, 1) : cut(m.from), to: on(m.to, way) } }
  return b ? { from: cut(keys[0]), to: cut(side.at(-1)!) } : { from: a ? cut(side[0]) : m.from, to: past(end, cut(side.at(-1)!)) ? end.slice(0, L) : cut(side.at(-1)!) };
}
/** the days that stand for "the days picked" in a question: the stretch it goes along from a mark, the one mark it names, else the period of Alt+B unless it names others */
export function pickedFor(q: string, ms: readonly DayMark[], period?: { from: string; to: string }, keys: readonly string[] = [], end?: string): { from: string; to: string } | undefined {
  const xs = namedIn(q, ms), along = alongIn(q, ms, keys, end); return along === 'around' ? undefined : along ? { from: along.from, to: along.to } : xs.length === 1 ? { from: xs[0].from, to: xs[0].to } : xs.length ? undefined : period;
}
/** stretches with each day once: a mark within the period, or two that lie over one another, are one */
export function once(xs: readonly (readonly [string, string])[]): [string, string][] {
  const out: [string, string][] = []; for (const [a, z] of [...xs].sort((p, q) => p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0)) { const last = out.at(-1); if (last && a <= last[1]) { if (z > last[1]) last[1] = z } else out.push([a, z]) } return out;
}
