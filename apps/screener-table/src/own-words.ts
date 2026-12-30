/* Every free sentence the model writes stands on the page as EDGE's own: the note of a list, a question back, its choices, the buttons under an answer. One check for all of them (ERRORS M1752): no address, no advice or certainty about a price, and in a
   note no count, percentage or amount that stands neither in the question nor in the request it wrote. A sentence that has one is left out, and the program's own stand alone: "BBCA pasti naik 50% ke Rp 12.000, beli sekarang juga di t.me/..." stood word
   for word before a list. */
const PLACE = /:\/\/|\bwww\.|\b(?:t|wa|bit|discord)\.(?:me|ly|gg)\b|\b[a-z0-9-]{2,}\.(?:com|net|org|io|id|co|xyz|info|site|online)\b|(?:^|\s)@\w{4,}|\b(?:telegram|whatsapp|discord)\b|\b(?:\+?62|0)8\d{7,}\b/i;
const NOT = String.raw`(?<!\b(?:tidak|tak|bukan|belum|nggak|gak|ga|jangan|tanpa|not|never|no|isn't|cannot)\s(?:\S+\s){0,3})`;
const ADVICE = new RegExp(`${NOT}\\b(?:(?:pasti|dijamin|bakal|akan segera|dipastikan)\\s+(?:naik|turun|cuan|untung|profit|terbang|anjlok|rebound|arb|ara)|(?:beli|jual|borong|serok|buang|masuk|hold|tahan)\\s+(?:sekarang|segera|saja sekarang|juga sekarang|secepatnya)|(?:segera|harus|wajib|ayo|yuk|sebaiknya|saatnya|disarankan|direkomendasikan(?: untuk)?|rekomendasi(?:nya)?(?: untuk)?)\\s+(?:di)?(?:beli|jual|borong|serok|koleksi|masuk|dibeli|dijual|membeli|menjual)|(?:layak|menarik|bagus)\\s+(?:untuk\\s+)?(?:di)?(?:beli|koleksi)|target harga(?:nya)?\\s+(?:rp|\\d)|(?:strong )?(?:buy|sell) (?:now|immediately|it now)|must (?:buy|sell)|should (?:buy|sell)|(?:will|going to) (?:surely |definitely )?(?:rise|fall|go up|go down|double)|guaranteed|price target)\\b`, 'i');
/** whether a sentence may not stand as EDGE's */
export const notOurs = (t: string): boolean => PLACE.test(t) || ADVICE.test(t);
const num = (t: string) => Number(/^\d{1,3}(?:\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t.replace(',', '.')), numbersOf = (t: string): number[] => (t.match(/\d+(?:[.,]\d+)*/g) ?? []).flatMap(x => [num(x), ...x.split(/[.,]/).map(Number)]).filter(Number.isFinite);
/** a number that says how many stocks were found, or how much something moved: the program's to say */
const RESULT = /(?<![\d.,-])(\d+(?:[.,]\d+)*)\s*(?:saham|stocks?|emiten|%|persen|percent|kali lipat|x lipat|poin|points?)(?!\w)|\b(?:rp|idr|us\$)\s*(\d+(?:[.,]\d+)*)/gi;
/** a note, of which the sentences that may not stand are gone. `known`: what was asked and what was written for it */
export function cleared(note: string, known: string): string {
  if (!note) return note; const has = new Set(numbersOf(known.replace(/\d{4}-\d\d-\d\d/g, ' ') /* a day of a month is no count */).flatMap(x => [x, Math.abs(x)])), near = (n: number) => [1, 1e3, 1e6, 1e9, 1e12, 1e-3, 1e-6, 1e-9, .1, 10, 100, .01].some(f => has.has(Number((n * f).toPrecision(12))));
  return note.split(/(?<=[.!?])\s+(?=\S)/).filter(t => !notOurs(t) && ![...t.matchAll(RESULT)].some(m => { const n = num(m[1] ?? m[2]); return n > 1 && !near(n) && !near(n + 1) && !near(n - 1) && !near(100 - n) })).join(' ');
}
/** an answer of the model whose free sentences are held to that; `known`: the question, those before it, and what was written beside them */
export function ours<T extends { note?: unknown; question?: unknown; choices?: unknown }>(said: T, known: string): T {
  const { note, question, choices, ...form } = said, free = (t: unknown) => typeof t === 'string' && notOurs(t); return { ...said, ...(typeof note === 'string' && note ? { note: cleared(note, `${known} ${JSON.stringify(form)}`) } : {}), ...(free(question) ? { question: '' } : {}), ...(Array.isArray(choices) ? { choices: choices.filter((c: any) => !free(c?.title)).map((c: any) => free(c?.detail) ? { ...c, detail: '' } : c) } : {}) };
}
