/* A figure against the stock's own past, and the types of brokers as Who (UD948, the user, 27 December 2026: "diluar (atas /bawah) standard deviation, percentile, average"; before, "di luar std band" could only be told as not there,
   ERRORS M1513). Written before any answer was read. The form is questions.mjs'. */
import { c } from './questions.mjs';
const flow = (op, v, past, within = 1, x = {}) => c('FL58', 'n1', op, v, { past, within, ...x }), w = d => ({ set: [`window=${d}`] }), fl = (i, op, v, past, within = 1, x = {}) => c(i, 'n1', op, v, { past, within, ...x }), st = c('I15', 'n1', 'below', 40, { tf: '1h' });
const TF = [['trade flow 5 hari yang naik dalam 5 hari terakhir dan stochastic 1 jam di bawah 40', { c: [c('FL58', 'n1', 'above', 0, { change: 5 }), st] }]], IN = ['1 day', '5 days'];
/** whichever stretch of days is taken where none is said: the comparison's own, or the usual 5 days */
const any = (f, ds = IN) => ds.map(d => ({ c: [f(w(d))] }));
export const Q = [
  ['p1', 'trade flow di bawah std band', any(x => flow('below', 1, 'sd', 1, x))],
  ['p2', 'trade flow di luar 2 standar deviasi dari biasanya', any(x => flow('outside', 2, 'sd', 1, x))],
  ['p3', 'trade flow yang sempat di bawah std band dalam 5 hari terakhir, sekarang RSI di bawah 50', any(x => flow('below', 1, 'sd', 5, x)).map(y => ({ c: [...y.c, c('I13', 'n1', 'below', 50)] }))],
  ['p4', 'aggressive buy minus sell above its own 20-day average', any(x => flow('above', null, 'average', 1, x))],
  ['p5', 'trade flow di persentil 90 ke atas', any(x => flow('above', 90, 'percentile', 1, x))],
  ['p6', 'net buy asing di atas 2 standar deviasi dari rata-rata 120 harinya', [...any(x => fl('FL11', 'above', 2, 'sd', 1, { set: ['who=Foreign', ...x.set] })), { c: [c('lb_unusual', 'n1', 'above', 2)] }]],
  ['p7', 'institusi beli tidak seperti biasanya, di atas std band', any(x => fl('FL11', 'above', 1, 'sd', 1, { set: ['who=Institutions', ...x.set] })).concat(any(x => fl('FL34', 'above', 1, 'sd', 1, x), ['1 day', '5 days', '20 days']))],
  ['p8', 'selisih institusi dan ritel di luar std band', any(x => fl('FL34', 'outside', 1, 'sd', 1, x), ['1 day', '5 days', '20 days'])],
  ['p9', 'saham yang nilai transaksi hariannya di atas rata-ratanya sendiri 20 hari', [{ c: [c('vol_ratio', 'n1', 'above', 1)] }, { c: [c('FL32', 'n1', 'above', 1, { set: ['measure=Rupiah value'] })] }, ...any(x => fl('FL28', 'above', null, 'average', 1, x), ['5 days', '20 days'])]],
  ['p10', '10 saham yang trade flow-nya paling jauh di atas standar deviasinya', IN.map(d => ({ c: [], r: { i: 'FL58', f: 'n1', set: [`window=${d}`], broker: null, tf: 'daily', change: 0, past: 'sd', order: 'highest', count: 10 } }))],
  ['p11', 'top buyers minus sellers 10 hari di 10 persen terendah 40 harinya', [{ c: [fl('FL24', 'below', 10, 'percentile', 1, w('10 days'))] }, { c: [fl('FL25', 'below', 10, 'percentile', 1, w('10 days'))] }]],
  ['p12', 'net buy ritel 5 hari di atas 5% dari transaksi', [{ c: [c('FL11', 'n1', 'above', 5, { set: ['who=Retail'] })] }]],
  ['p13', 'broker niche yang beli lebih dari 10% lot hari ini', [{ c: [c('FL03', 'n1', 'above', 10, { set: ['who=Niche', 'window=1 day'] })] }]],
  ['p14', 'kalau 2 standar deviasi?', [{ c: [flow('below', 2, 'sd', 5)] }], [['trade flow yang di bawah std band 5 hari terakhir', { c: [flow('below', 1, 'sd', 5)] }]]],
  ['p15', 'trade flow yang di atas rata-rata sektornya', any(x => c('FL58', 'n1', 'above', null, { average_of: 'own sector', ...x }))],
  ['p16', 'RSI di luar 2 standar deviasi dari biasanya', ['noted', 'cannot']],
  ['p17', 'net buy YP di atas std band', ['noted', 'cannot', 'screen']],
  ['p18', 'volume di atas rata-rata', [{ c: [c('vol_ratio', 'n1', 'above', 1)] }]],
  ['p19', 'tradeflow yang negatif extreme diluar std band 5 hari lalu, kemudian naik terus', ['eye'], TF], ['p20', 'tradeflow yang negatif extreme diluar std band 5 hari lalu, kemudian naik terus', ['eye']],
  ['p21', 'top buyer share of buying more than usual, above 1 standard deviation, on any of the last 3 days', ['Top 1', 'Top 3'].flatMap(t => any(x => fl('FL15', 'above', 1, 'sd', 3, { set: [`top=${t}`, ...x.set] })))],
  ['p22', 'standar deviasi yang dipakai apa?', ['above'], [['trade flow di bawah std band', { c: [flow('below', 1, 'sd', 1)] }]]],
];
