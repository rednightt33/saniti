/* A stock back after a long suspension (ERRORS M1478, UD670; the user 2026-12-27: "Pasang semua saran", to "setelah jeda lebih dari 60
   hari bursa, hitungan mulai dari awal. Angka 5D, 20D, rata-rata, dan pola kosong sampai harinya cukup; 1D tetap"). Every figure of
   the pages counts a stock's own bars, so the first "5D" of a stock back after 3.5 years was the first week of May 2023. A stock's
   bars therefore start again at the first one after such a gap: the workers' snapshot and frames hold them from there
   (screener-worker snapshot.ts, intraday.ts), and Pattern Scan reads no older bar (pattern-worker patterns.ts).
   apps/terminal-publisher/restart.py is the same rule for the files the publisher computes; its tests hold the two numbers equal. */

/** more market days than this without a bar of the stock: its windows start again */
export const RESTART_GAP = 60;
/** the figures' bars start again while the stock has fewer bars than this since: the longest window a figure counts (a year). After
    it nothing counted reaches over the gap, and the long averages read the whole history again, as the Terminal's chart does */
export const RESTART_HORIZON = 252;

/** The index of the stock's first bar after its newest gap of more than `gap` market days; 0 when it has none. `dates`: the stock's
    bars, 'YYYY-MM-DD' or an intraday key that starts so, oldest first; `market`: the market's days (IHSG's bars, oldest first, the
    same form; repeated days count once). A day the market list does not hold is placed where it would stand. */
export function restartIndex(dates: readonly string[], market: readonly string[], gap = RESTART_GAP): number {
  const days: string[] = [];
  for (const m of market) { const d = m.slice(0, 10); if (d !== days[days.length - 1]) days.push(d) }
  const place = (d: string) => { let a = 0, b = days.length; while (a < b) { const m = (a + b) >> 1; if (days[m] < d) a = m + 1; else b = m } return a };
  for (let i = dates.length - 1; i > 0; i--) {
    const a = dates[i - 1].slice(0, 10), b = dates[i].slice(0, 10);
    // two months apart at least, or the calendar need not be asked: 60 market days are twelve weeks
    if ((+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7)) < 2) continue;
    if (place(b) - place(a) - 1 > gap) return i;
  }
  return 0;
}
/** The days a list of keys holds from index `from` on (an intraday list has many keys a day). */
export function daysFrom(dates: readonly string[], from: number): number {
  let n = 0, last = '';
  for (let i = from; i < dates.length; i++) { const d = dates[i].slice(0, 10); if (d !== last) { n++; last = d } }
  return n;
}
