/* A line's date stands on the date axis only while the line is in view: the library gave a line far to the left its label at the
   axis' edge, where another date is (ERRORS M1108: "16 Jan '19" over January 2026). Dates closer than their labels stand side by
   side around their middle (the later one covered the earlier one's year), as the picked period's do (app/indicators.ts pickSpan). */
interface Label { coordinate(): number }
/** the room of one date label ("25 Sep '26") with its margins, px */
export const DATE_LABEL = 86;

export function labelsInView<T extends Label>(labels: readonly T[], width: number): T[] {
  const seen = labels.map(l => ({ l, x:l.coordinate() })).filter(o => o.x >= 0 && o.x <= width).sort((a, b) => a.x - b.x);
  /* groups of labels that touch: each keeps its middle; a group that then touches the one before it joins it */
  const groups: { mid: number; n: number }[] = [];
  for (const o of seen) {
    let g = { mid:o.x, n:1 };
    for (let p = groups.at(-1); p && g.mid - p.mid < (g.n + p.n) / 2 * DATE_LABEL; p = groups.at(-1)) { g = { mid:(g.mid * g.n + p.mid * p.n) / (g.n + p.n), n:g.n + p.n }; groups.pop() }
    groups.push(g);
  }
  let i = 0;
  return groups.flatMap(g => {
    const half = g.n / 2 * DATE_LABEL, mid = g.n === 1 ? g.mid : Math.max(half, Math.min(width - half, g.mid));
    return Array.from({ length:g.n }, (_, k) => { const { l, x } = seen[i++], at = g.n === 1 ? x : mid + (k - (g.n - 1) / 2) * DATE_LABEL; return at === x ? l : { ...l, coordinate:() => at } });
  });
}
