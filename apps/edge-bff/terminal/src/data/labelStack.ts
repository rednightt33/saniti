/* Labels that share one edge (ERRORS M1411): the last values on a pane's axis and the brokers' codes at their lines' ends. They
   were pushed down one after the other with no lower end, so in a low pane the last ones left it, and the chart library places
   the labels of a pane's upper and lower half each on their own, so a value lay under its reference line's. One rule for all:
   every label shown is whole, inside the pane and clear of the others, as near to its own height as that allows; where the pane
   has no room for all, those of the lowest rank are not shown (their lines and the legend still are). */
export interface StackIn { y: number; /** the higher, the longer it stays */ rank: number }
/** the middle of each label (null: not shown), in the order given; `gap` from one middle to the next */
export function stackLabels(items: readonly StackIn[], height: number, gap: number): (number | null)[] {
  const out: (number | null)[] = items.map(() => null), room = Math.max(1, Math.floor(height / gap));
  const kept = items.map((x, i) => ({ ...x, i })).filter(x => Number.isFinite(x.y)).sort((a, b) => b.rank - a.rank || a.i - b.i).slice(0, room)
    .sort((a, b) => a.y - b.y || a.i - b.i);
  if (!kept.length) return out;
  const lo = gap / 2, hi = Math.max(lo, height - gap / 2);
  /* groups of touching labels, each centred on what its labels ask for and kept inside; two groups that meet become one */
  const groups: { at: number; n: number; sum: number }[] = [];
  const top = (g: { n: number; sum: number }) => Math.min(Math.max(g.sum / g.n, lo), hi - (g.n - 1) * gap);
  kept.forEach(k => {
    const y = Math.min(Math.max(k.y, lo), hi); let g = { at:0, n:1, sum:y }; g.at = top(g);
    while (groups.length && groups[groups.length - 1].at + groups[groups.length - 1].n * gap > g.at) {
      const p = groups.pop()!; g = { at:0, n:p.n + g.n, sum:p.sum + g.sum - g.n * p.n * gap }; g.at = top(g);
    }
    groups.push(g);
  });
  let j = 0; for (const g of groups) for (let n = 0; n < g.n; n++) out[kept[j++].i] = g.at + n * gap;
  return out;
}
