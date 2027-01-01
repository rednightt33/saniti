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
/** the days that stand for "the days picked" in a question: the one mark it names, else the period of Alt+B unless it names others */
export function pickedFor(q: string, ms: readonly DayMark[], period?: { from: string; to: string }): { from: string; to: string } | undefined {
  const xs = namedIn(q, ms); return xs.length === 1 ? { from: xs[0].from, to: xs[0].to } : xs.length ? undefined : period;
}
/** stretches with each day once: a mark within the period, or two that lie over one another, are one */
export function once(xs: readonly (readonly [string, string])[]): [string, string][] {
  const out: [string, string][] = []; for (const [a, z] of [...xs].sort((p, q) => p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0)) { const last = out.at(-1); if (last && a <= last[1]) { if (z > last[1]) last[1] = z } else out.push([a, z]) } return out;
}
