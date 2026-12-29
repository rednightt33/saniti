/* The search over the decisions (the user 2026-12-30: "search bar yang bisa melakukan search berdasarkan keyword, ticker, dan lain sebagainya").
   Every word has to be found. What a decision is headed by (its AI, its coin, long, short, close, handoff) ranks above what its text only mentions:
   HYPE is first the decisions about HYPE, then those that speak of it. */
export interface Ask { /** AI traders asked for by their whole name: Claude 1 is not Claude 10 */ who: string[]; words: string[] }
const plain = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** what was typed; null: nothing */
export function ask(q: string, traders: readonly string[]): Ask | null {
  const who: string[] = []; let rest = q.toLowerCase();
  for (const t of [...traders].sort((a, b) => b.length - a.length)) { const was = rest; rest = rest.replace(new RegExp(`(?<![\\p{L}\\d])${t.toLowerCase().split('-').map(plain).join('[\\s-]*')}(?![\\p{L}\\d])`, 'gu'), ' '); if (rest !== was) who.push(t) }
  const words = [...new Set(rest.split(/\s+/).filter(Boolean))]; return who.length || words.length ? { who, words } : null;
}
/** 2: by what heads it; 1: a word stands in its text alone; 0: not found */
export function rank(a: Ask, trader: string, heads: readonly (string | null)[], text: string): 0 | 1 | 2 {
  if (a.who.length && !a.who.includes(trader)) return 0; const h = [...trader.split('-'), ...heads].filter(Boolean).map(x => x!.toLowerCase()), t = text.toLowerCase(); let r: 1 | 2 = 2;
  for (const w of a.words) if (!h.some(x => x === w || w.length > 1 && x.startsWith(w))) { if (!t.includes(w)) return 0; r = 1 } return r;
}
const any = (words: readonly string[]) => new RegExp([...words].sort((a, b) => b.length - a.length).map(plain).join('|'), 'giu');
export const holds = (s: string, words: readonly string[]) => { const t = s.toLowerCase(); return words.some(w => t.includes(w)) };
/** a text from a little before the first word found, where that stands below the `lines` of `wide` letters that are shown */
export function near(s: string, words: readonly string[], wide: number, lines: number): string {
  const i = words.length ? s.search(any(words)) : -1; if (i < 0 || s.slice(0, i).split('\n').reduce((n, l) => n + Math.ceil((l.length + 1) / wide), 0) < lines) return s;
  const from = Math.max(0, i - Math.round(wide * .6)), cut = s.slice(from).search(/\s/); return '… ' + s.slice(from + (cut >= 0 && from + cut < i ? cut + 1 : 0));
}
/** the words found, marked; `esc` makes the rest safe */
export function lit(s: string, words: readonly string[], esc: (s: string) => string): string {
  if (!words.length) return esc(s); let out = '', at = 0; for (const m of s.matchAll(any(words))) { out += esc(s.slice(at, m.index)) + `<mark>${esc(m[0])}</mark>`; at = m.index + m[0].length } return out + esc(s.slice(at));
}
