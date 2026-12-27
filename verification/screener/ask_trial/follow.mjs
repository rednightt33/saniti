/* Short questions after a screen (the user, 27 December 2026: "semua radar", "Perbaiki semua radar"): one that only names which stocks narrows the screen above and keeps its conditions; one that says to look for something starts anew.
   [id, question, right answers, earlier turns], written before any answer was read. */
import { c } from './questions.mjs';
const flow = c('FL58', 'n1', 'crosses_above', 0), rsi = (op, v) => c('I13', 'n1', op, v), sma = n => c('I01', 'l1', 'above', null, { set: [`period=${n}`] }), streak = n => c('FL26', 'n1', 'above', n), radar = (list, m = null) => ({ radar: [{ list, level: 'Standard', days: '' }], radar_min: m }), ANY = radar('any', 1);
const A = [['aggressive buy baru berubah positif', { c: [flow] }]], B = [['RSI di bawah 40 dan di atas MA50', { c: [rsi('below', 40), sma(50)] }]], D = [['asing beli 3 hari berturut-turut', { c: [streak(2)] }]];
const kept = (cs, s) => [{ c: cs, s }], two = [rsi('below', 40), sma(50)];
export const Q = [
  // narrows the screen above
  ['w1', 'semua radar', kept([flow], ANY), A], ['w2', 'radar', kept([flow], ANY), A], ['w3', 'semua radar', kept(two, ANY), B], ['w4', 'yang ada di radar mana pun', kept([streak(2)], ANY), D],
  ['w5', 'bank', kept(two, { industries: ['Banks'] }), B], ['w6', 'lq45', kept([streak(2)], { indices: ['LQ45'] }), D], ['w7', 'sektor energi', kept([flow], { sectors: ['Energy'] }), A], ['w8', 'yang likuid', kept(two, { value_from: 10 }), B],
  ['w9', 'grup astra aja', kept([streak(2)], { groups: ['ASTRA'] }), D], ['w10', 'bank, infra', kept([flow], { industries: ['Banks'], sectors: ['Infrastructures'] }), A], ['w11', 'big cap', kept([streak(2)], { cap_from: 50, cap_to: 200 }).concat(kept([streak(2)], { cap_from: 50 })), D],
  ['w12', 'heavy foreign buying di radar', kept(two, radar('S1')), B], ['w13', 'any radar list', kept([flow], ANY), A], ['w14', 'radar semua, bank', kept(two, { ...ANY, industries: ['Banks'] }), B],
  // starts anew
  ['w15', 'cari saham yang ada di radar', kept([], ANY), A], ['w16', 'sekarang cari saham bank', kept([], { industries: ['Banks'] }), B], ['w17', 'saham yang RSI-nya di atas 70', [{ c: [rsi('above', 70)] }], D], ['w18', 'ganti topik: saham lq45', kept([], { indices: ['LQ45'] }), D],
  ['w19', 'coba saham yang asing beli 3 hari berturut-turut', [{ c: [streak(2)] }], B],
];
