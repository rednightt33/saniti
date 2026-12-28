/* Every set with right answers as one, for a change that touches what every question reads (the dictionary, a rule): one job of some five minutes in place of thirteen. A question's id carries its set. `wide` is read by eye and
   `explain` graded by its own words, so both run alone. */
const SETS = ['questions', 'follow', 'joined', 'earlier', 'past', 'top', 'unsaid', 'stress', 'stress2', 'leaderboard', 'sector', 'pnl', 'like', 'typo'];
export const Q = (await Promise.all(SETS.map(async s => (await import(`./${s}.mjs`)).Q.map(([id, ...x]) => [`${s}:${id}`, ...x])))).flat();
