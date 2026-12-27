/* What can be chosen with @ in a question of the AI Screener (UD936): a stock, a sector, an industry, an index, a group, a Radar list, a preset, an indicator, a
   pattern or a broker, each by its name in the Screener's own lists. The page and the service (apps/screener-table/src/names.ts) read a question's names with
   the same function, so what is shown as chosen is what the AI is told. */
export type Kind = 'stock' | 'sector' | 'industry' | 'index' | 'group' | 'radar' | 'preset' | 'indicator' | 'candle' | 'pattern' | 'broker';
/** the kind, the name as it is written after the @, a word about it, and other names it is found by: its short name, a |, the rest */
export type Name = [Kind, string, string, string?];
export interface Named { /** where its @ stands */ at: number; k: Kind; n: string }

/** the names after an @ in a question, the longest that fits ("@Healthcare Providers" is not "@Healthcare"), in small or capital letters; an address (a@b) holds none */
export function named(q: string, names: readonly Name[]): Named[] {
  const low = q.toLowerCase(), out: Named[] = [];
  for (const m of low.matchAll(/(?<![^\s(,.;:/])@/g)) { let best: Name | null = null; for (const x of names) if ((!best || x[1].length > best[1].length) && low.startsWith(x[1].toLowerCase(), m.index + 1) && !/[a-z0-9]/.test(low[m.index + 1 + x[1].length] ?? '')) best = x; if (best) out.push({ at: m.index, k: best[0], n: best[1] }) }
  return out;
}
/** the question with each name as the lists write it: "@wiim" is "@WIIM", "@banks" "@Banks" */
export const coded = (q: string, names: readonly Name[]): string => named(q, names).reduce((t, x) => t.slice(0, x.at + 1) + x.n + t.slice(x.at + 1 + x.n.length), q);

const words = (t: string) => ` ${t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `.replace(/^ pt /, ' ').replace(/ tbk $/, ' ');
/** what is written after an @ up to the caret, with where the @ stands, or null: "seperti @wi", "@real est" */
export function mention(text: string, caret: number): { at: number; q: string } | null { const m = /(?:^|[\s(,.;:/])@([^\s@][^@\n]{0,47})?$/.exec(text.slice(0, caret)); return m ? { at: caret - (m[1] ?? '').length - 1, q: m[1] ?? '' } : null }
/** the names that fit, at most `most`: the one that is what is written (an indicator by its short name too: @sma), those that start with it, those a word of which does, then stocks whose code holds it. No kind takes the whole list: three of each, then more
    of the kind that fits best. Nothing written yet: some stocks and one of each other kind, so it is seen what can be chosen */
export function matching(names: readonly Name[], q: string, most = 8): Name[] {
  const w = words(q), start = w.slice(1).trimEnd(), by = new Map<Kind, [number, number, Name][]>();
  if (q && !start) return [];
  names.forEach((x, k) => { const n = words(x[1]), r = !start || n.trim() === start || (x[3] && words(x[3].split('|')[0]).trim() === start) ? 0 : n.slice(1).startsWith(start) ? 1 : (n + (x[0] === 'stock' || x[0] === 'broker' || x[0] === 'index' ? words(x[2]) : '') + words(x[3] ?? '')).includes(' ' + start) ? 2 : x[0] === 'stock' && n.includes(start) ? 3 : 4; if (r < 4) by.set(x[0], [...(by.get(x[0]) ?? []), [r, k, x]]) });
  const kinds = [...by.values()].map(xs => xs.sort((a, b) => a[0] - b[0] || a[1] - b[1])); if (start) kinds.sort((a, b) => a[0][0] - b[0][0] || a[0][1] - b[0][1]);
  const take = kinds.map((xs, k) => Math.min(xs.length, start || !k ? 3 : 1)); let left = most; take.forEach((n, k) => { take[k] = Math.min(n, left); left -= take[k] }); if (start) take.forEach((n, k) => { const more = Math.min(left, kinds[k].length - n); take[k] += more; left -= more });
  return kinds.flatMap((xs, k) => xs.slice(0, take[k])).sort((a, b) => a[0] - b[0]).map(x => x[2]);
}
