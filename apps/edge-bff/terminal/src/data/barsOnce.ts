/* The candles as the drawing library reads them, one copy until the series changes. Left to itself the library copies the whole
   series each time it asks, some fourteen times a pointer move: 435 copies of 6,103 candles in 30 moves on a 15M chart with
   drawings, long tasks of half a second on a slow laptop (ERRORS M1109). */
export interface DrawBar { time: unknown; open: number; high: number; low: number; close: number; volume?: number }
interface Source { data(): readonly any[]; subscribeDataChanged?(fn: () => void): void }

/** a line's value stands for the four prices, as in the library's own reading */
export const drawBars = (data: readonly any[]): DrawBar[] => data.map(b => { const v = b.value ?? b.close ?? 0; return { time:b.time, open:b.open ?? v, high:b.high ?? v, low:b.low ?? v, close:b.close ?? v, volume:b.volume } });

export function barsOnce(series: Source): () => DrawBar[] {
  let held: DrawBar[] | null = null;
  if (!series.subscribeDataChanged) return () => drawBars(series.data());
  series.subscribeDataChanged(() => { held = null });
  return () => held ??= drawBars(series.data());
}
