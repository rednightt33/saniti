/* EXEC-CHART-PATTERNS F1: fixed local extrema and the alternating swing view (MD 03 sections 3.1 and 3.2).
   A high pivot at bar i for scale s: its high is above every high of the s bars before it and at or above every high of
   the s bars after it, so of a run of equal highs the earliest is the pivot. A low pivot mirrors it. The pivot is KNOWN
   at the close of bar i + s, never earlier: a caller asks at bar t for the pivot at t - s. */
export interface Pivot { index: number; price: number; kind: 'H' | 'L'; knownAt: number; scale: number }

/** The high pivot known at bar t for this scale (the bar t - scale), or null. */
export function highPivotAt(H: ArrayLike<number>, t: number, scale: number): Pivot | null {
  const i = t - scale;
  if(i < scale) return null;
  const v = H[i];
  for(let j = i - scale; j < i; j++) if(!(H[j] < v)) return null;
  for(let j = i + 1; j <= t; j++) if(!(H[j] <= v)) return null;
  return { index: i, price: v, kind: 'H', knownAt: t, scale };
}
/** The low pivot known at bar t for this scale (the bar t - scale), or null. */
export function lowPivotAt(L: ArrayLike<number>, t: number, scale: number): Pivot | null {
  const i = t - scale;
  if(i < scale) return null;
  const v = L[i];
  for(let j = i - scale; j < i; j++) if(!(L[j] > v)) return null;
  for(let j = i + 1; j <= t; j++) if(!(L[j] >= v)) return null;
  return { index: i, price: v, kind: 'L', knownAt: t, scale };
}

/** The alternating swing view of one scale: highs and lows in turn. Two pivots of one kind in a row keep the more
    extreme (the earlier on a tie). `add` returns true when the new pivot became the view's last point. The view only
    ever changes at its end, with pivots known by then. */
export class Swings {
  readonly points: Pivot[] = [];
  add(p: Pivot): boolean {
    const last = this.points[this.points.length - 1];
    if(!last || last.kind !== p.kind) { this.points.push(p); return true }
    const better = p.kind === 'H' ? p.price > last.price : p.price < last.price;
    if(!better) return false;
    this.points[this.points.length - 1] = p;
    return true;
  }
}
