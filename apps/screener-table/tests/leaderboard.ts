/* The Leaderboard's two files the Screener reads (verification/leaderboard/CONTRACT.md), of an invented market. */
export function leaderboardFiles(sessions: readonly string[], stocks: readonly string[], seed = 5): Record<string, any> {
  let s = seed; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 }, round = (x: number, n = 4) => Math.round(x * 10 ** n) / 10 ** n, from = sessions[sessions.length - 60], rows: any[][] = [], daily: Record<string, Record<string, [number, number][]>> = { nego: {}, cash: {} };
  stocks.forEach((t, k) => { for (const [b, p] of [['nego', .3], ['cash', .05]] as const) sessions.forEach((d, i) => { if (k === 1 || rnd() > p) return; const v = Math.round(rnd() * 5e10) + 1e6, close = 500 + 10 * k, px = round(close * (.8 + rnd() * .4)); (daily[b][t] ??= []).push([i, v]); if (d >= from) rows.push([d, t, b, v, 100, px, close, rnd() < .05 ? null : round((px / close - 1) * 100), Math.round(rnd() * v), Math.round(rnd() * v), 1, 1, false, [], []]) }) });
  const z = stocks.map(() => rnd() < .1 ? null : round(rnd() * 6 - 3)), pc = stocks.map((_, k) => z[k] === null ? null : round(rnd() * 100, 2));
  return {
    'leaderboard-day': { schema: 1, broker_date: sessions.at(-1), stocks: { t: [...stocks], foreign_z5: z, foreign_pctl5: pc, domestic_pctl5: pc.map(x => x === null ? null : round(99 - x, 2)) } },
    'leaderboard-nonreg-recent': { schema: 1, broker_date: sessions.at(-1), sessions: [...sessions], from, columns: ['d', 't', 'board', 'value', 'lots', 'price', 'close', 'prem_pct', 'fbuy', 'fsell', 'tx_buy', 'tx_sell', 'single', 'buyers', 'sellers'], rows, market: { nego: [], cash: [] }, daily, notes: [] },
  };
}
