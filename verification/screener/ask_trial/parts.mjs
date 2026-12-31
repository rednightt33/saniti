/* The questions the calculator of parts was built for (EXEC UD1087): those the user showed unanswered on 2026-12-30 (ERRORS M1806, M1808), the sequence (M1809) and two of the mockups; the first two asked over a chart, as the Terminal's chat sends them. */
const over = (t, ...shown) => ({ t, tf: 'daily', shown: shown.map(([id, params]) => ({ id, params })) });
export const Q = [
  ['p1', 'berapa max bottom trade flow ticket size ratio, ketika dia turun menembus 1X dan naik menembus 1X?', 'the lowest of FL62 in each stretch under 1', undefined, undefined, undefined, over('BBTN', ['FL62', { window: 20 }])],
  ['p2', 'kapan AK beli unusual?', 'when broker AK bought far more of ANTM than it usually does', undefined, undefined, undefined, over('ANTM')],
  ['p3', 'IHSG paling lama turun beruntun tahun ini berapa hari?', 'the longest run of falls of the index this year'],
  ['p4', 'saham yang sudah break divergence, kemudian break resistance, dan sekarang stokastiknya di bawah 40', 'events in order, over 20 days, and the newest stochastic'],
  ['p5', 'volume BBRI minggu ini dibanding minggu lalu?', 'a total by week, the newest against the one before'],
];
