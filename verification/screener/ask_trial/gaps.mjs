/* The user's own questions that the connector or the AI Screener could not answer well (UD983, the user 2026-12-28). At most 5 questions a run: the user the same day, "maksimal nanya 5 pertanyaan ya ... kecuali saya ask otherwise". */
import { c } from './questions.mjs';
const hh = (f, pick) => c('I61', f, 'is', null, { pick, tf: '1h', within: 1 }), low = c('I15', 'n1', 'below', 40, { tf: '1h' });
export const Q = [
  ['g1', 'list saham yang net buy institusi di atas 30% dari seluruh transaksi selama seminggu ke belakang, tapi datanya per hari', [{ c: [c('FL11', 'n1', 'above', 30, { set: ['who=Institutions', 'window=5 days'] })] }]],
  ['g2', 'saham yang previously creating higher high di time frame 1 jam, tapi sekarang stokastiknya di bawah 40', [['s2', 'hh'], ['s6', 'bullish']].map(([f, p]) => ({ c: [hh(f, p), low] }))],
];
