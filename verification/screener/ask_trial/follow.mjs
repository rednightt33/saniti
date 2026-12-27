/* Short questions after a screen (the user, 27 December 2026: "semua radar", "Perbaiki semua radar"): one that only names which stocks narrows the screen above and keeps its conditions; one that says to look for something starts anew.
   [id, question, right answers, earlier turns], written before any answer was read. */
import { c } from './questions.mjs';
const flow = c('FL58', 'n1', 'crosses_above', 0), rsi = (op, v) => c('I13', 'n1', op, v), sma = n => c('I01', 'l1', 'above', null, { set: [`period=${n}`] }), streak = n => c('FL26', 'n1', 'above', n), radar = (list, m = null) => ({ radar: [{ list, level: 'Standard', days: '' }], radar_min: m }), ANY = radar('any', 1);
const A = [['aggressive buy baru berubah positif', { c: [flow] }]], B = [['RSI di bawah 40 dan di atas MA50', { c: [rsi('below', 40), sma(50)] }]], D = [['asing beli 3 hari berturut-turut', { c: [streak(2)] }]];
const kept = (cs, s) => [{ c: cs, s }], two = [rsi('below', 40), sma(50)];
const RX = 'Saham yang net buy oleh @RX selama 5 hari', of = (i, b, w) => c(i, 'n1', 'above', 0, { set: ['who=One broker', `window=${w}`], broker: b }), by = (b, w = '5 days', s = {}, more = []) => ['FL11', 'FL23'].map(i => ({ c: [of(i, b, w), ...more], s }));
const Y = [['saham yang dibeli YP', { c: [of('FL11', 'YP', '5 days')] }], ['yang likuid saja', { c: [of('FL11', 'YP', '5 days')], s: { value_from: 10 } }]], K = [['saham bank yang RSI-nya di bawah 40', { c: [rsi('below', 40)], s: { industries: ['Banks'] } }]];
export const Q = [
  // narrows the screen above
  ['w1', 'semua radar', kept([flow], ANY), A], ['w2', 'radar', kept([flow], ANY), A], ['w3', 'semua radar', kept(two, ANY), B], ['w4', 'yang ada di radar mana pun', kept([streak(2)], ANY), D],
  ['w5', 'bank', kept(two, { industries: ['Banks'] }), B], ['w6', 'lq45', kept([streak(2)], { indices: ['LQ45'] }), D], ['w7', 'sektor energi', kept([flow], { sectors: ['Energy'] }), A], ['w8', 'yang likuid', kept(two, { value_from: 10 }), B],
  ['w9', 'grup astra aja', kept([streak(2)], { groups: ['ASTRA'] }), D], ['w10', 'bank, infra', kept([flow], { industries: ['Banks'], sectors: ['Infrastructures'] }), A], ['w11', 'big cap', kept([streak(2)], { cap_from: 50, cap_to: 200 }).concat(kept([streak(2)], { cap_from: 50 })), D],
  ['w12', 'heavy foreign buying di radar', kept(two, radar('S1')), B], ['w13', 'any radar list', kept([flow], ANY), A], ['w14', 'radar semua, bank', kept(two, { ...ANY, industries: ['Banks'] }), B],
  // starts anew
  ['w15', 'cari saham yang ada di radar', kept([], ANY), A], ['w16', 'sekarang cari saham bank', kept([], { industries: ['Banks'] }), B], ['w17', 'saham yang RSI-nya di atas 70', [{ c: [rsi('above', 70)] }], D], ['w18', 'ganti topik: saham lq45', kept([], { indices: ['LQ45'] }), D],
  ['w19', 'coba saham yang asing beli 3 hari berturut-turut', [{ c: [streak(2)] }], B],
  // a whole question after screens of other things (the user, 27 December 2026: 60 seconds and no answer; ERRORS M1499)
  ['w20', RX, by('RX'), [...A, ['yang ada di radar S7', { c: [flow], s: radar('S7') }]]], ['w21', RX, by('RX'), Y], ['w22', RX, by('RX'), [['net buy asing 10 hari', { c: [c('fnet', 'n1', 'above', 0, { set: ['window=10 days'] })] }]]], ['w23', RX, by('RX'), K],
  ['w24', 'saham yang dibeli YP 10 hari terakhir', by('YP', '10 days'), Y], ['w25', 'saham yang RSI-nya di bawah 30', [{ c: [rsi('below', 30)] }], K], ['w26', 'cari saham yang RSI-nya di bawah 30', [{ c: [rsi('below', 30)] }], Y],
  // a change of the screen above
  ['w27', 'kalau broker RX?', by('RX', '5 days', { value_from: 10 }), Y], ['w28', 'ganti jadi 10 hari', by('YP', '10 days', { value_from: 10 }), Y], ['w29', 'yang RSI-nya di bawah 40 juga', by('YP', '5 days', { value_from: 10 }, [rsi('below', 40)]), Y],
  ['w30', 'dan di atas MA50', [{ c: [rsi('below', 40), sma(50)], s: { industries: ['Banks'] } }], K], ['w31', 'tambahkan net buy broker RX 5 hari', by('RX', '5 days', { industries: ['Banks'] }, [rsi('below', 40)]), K],
];
