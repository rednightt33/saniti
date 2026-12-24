/* The ticker search's rows, best first (ERRORS M1108: BUMI and Enter opened BBSS, whose company is Bumi Benowo Sukses Sejahtera, because
   the rows kept the list's order): the ticker typed whole, tickers it starts, names with a word it starts, then every other row
   that holds the text (a company, a sector, a market). Equal rows keep the list's order; an empty box lists all of it. */
export type Row = readonly [ticker: string, name: string, sector: string, ...rest: any[]];

export function rankInstruments<T extends Row>(rows: readonly T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...rows];
  const rank = (r: T): number => {
    const t = r[0].toLowerCase(), extra = r[4] as { market?: string; place?: string } | undefined;
    if (t === q) return 0;
    if (t.startsWith(q)) return 1;
    if (` ${r[1].toLowerCase()}`.includes(` ${q}`)) return 2;
    return `${r[0]} ${r[1]} ${r[2]} ${extra?.market || ''} ${extra?.place || ''}`.toLowerCase().includes(q) ? 3 : 4;
  };
  return rows.map((r, i) => ({ r, i, k:rank(r) })).filter(x => x.k < 4).sort((a, b) => a.k - b.k || a.i - b.i).map(x => x.r);
}
