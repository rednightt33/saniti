/* ERRORS M651 (the user 2026-12-11, UD196 "ok bangun A B C"): a page that opens on its newest dated file (the Market
   Overview's day, Sector Analysis's day, the Radar's board) used to read it only after its meta file had answered, since
   the date came from meta: one round trip more before the figures. The index already names every dated file it lists,
   so the newest one is started together with meta; once meta answers, the page's own choice of date decides, and a guess
   that differs is dropped (a rare case: meta and the index come from one publication). */

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** the date of the newest file `<prefix>YYYY-MM-DD` that the index lists, or null when it lists none */
export function newestListed(files: Record<string, unknown> | null | undefined, prefix: string): string | null {
  let best: string | null = null;
  for (const name of Object.keys(files || {})) {
    if (!name.startsWith(prefix)) continue;
    const d = name.slice(prefix.length);
    if (DATE.test(d) && (best === null || d > best)) best = d;
  }
  return best;
}

/** a read started early for `guess`; take(date) gives it when the date is the guess, else reads that date. A guess not
    taken never reports its failure (it is not the page's read); a guess taken does, as a read made then would. */
export function earlyRead<T>(guess: string | null, read: (date: string) => Promise<T>): { take(date: string): Promise<T> } {
  const started = guess === null ? null : read(guess);
  started?.catch(() => {});                                  // reported by take() when it is used, else dropped
  return { take: date => (started !== null && date === guess ? started : read(date)) };
}
