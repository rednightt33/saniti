/* What is left out ("selain bank", "bukan LQ45") and conditions joined in part ("RSI di bawah 40, dan YP atau CC beli"), 27 December 2026 (UD946). Written with the right answers before any was asked. The form is questions.mjs'. */
import { c } from './questions.mjs';
const w = (window, x = {}) => ({ set: [...(x.who ? [`who=${x.who}`] : []), ...(window ? [`window=${window}`] : [])], broker: x.b ?? null, ...(x.g ? { group: x.g } : {}) }), g = (cond, group) => ({ ...cond, group }), B = b => ({ who: 'One broker', b });
const rsi = (op, v, x) => c('I13', 'n1', op, v, x), sma = (n, op = 'above', x = {}) => c('I01', 'l1', op, null, { set: [`period=${n}`], ...x }), fnet = (op, v, d = '5 days', x = {}) => c('fnet', 'n1', op, v, w(d, x)), pct = (op, v, d = '5 days', x = {}) => c('FL11', 'n1', op, v, w(d, x)), pos = (op, v, d, x) => c('FL23', 'n1', op, v, w(d, x));
/** a broker's buying over 5 days: in rupiah, in percent, or its position: the same sign, so the same stocks */
const buys = (b, d = '5 days', x = {}) => [pct('above', 0, d, { ...B(b), ...x }), pos('above', 0, d, { ...B(b), ...x })];
const cross = (x = {}) => c('I01', 'l2', 'crosses_above', null, { set: ['period=50'], second: '200', ...x }), golden = (x = {}) => c('macross', 's1', 'is', null, { set: ['pair=50 and 200'], ...x }), brk = (n = 5, x = {}) => c('breakout', 's1', 'is', null, { within: n, ...x }), quad = (pick, op = 'is', x = {}) => c('sec_map', 's1', op, null, { pick, within: 1, ...x }), spike = (x = {}) => c('volspike', 's1', 'is', null, x);
const pairs = (xs, ys) => xs.flatMap(x => ys.map(y => [x, y])), r = (i, f, order, x = {}, count = 10) => ({ i, f, set: [], broker: null, tf: 'daily', change: 0, order, count, ...x }), without = (...xs) => ({ without: xs });
const any = [{ list: 'any', level: 'Standard', days: '' }];
export const Q = [
  // left out
  ['n1', 'saham selain bank yang RSI-nya di bawah 30', [{ c: [rsi('below', 30)], s: without('industry:Banks') }]],
  ['n2', 'saham IDX80 yang bukan LQ45', [{ c: [], s: { indices: ['IDX80'], ...without('index:LQ45') } }]],
  ['n3', 'saham di luar LQ45 yang asingnya net buy 5 hari', [{ c: [fnet('above', 0)], s: without('index:LQ45') }, { c: [pct('above', 0)], s: without('index:LQ45') }]],
  ['n4', 'RSI di bawah 40 kecuali sektor energi dan teknologi', [{ c: [rsi('below', 40)], s: without('sector:Energy', 'sector:Technology') }]],
  ['n5', 'saham keuangan tapi jangan bank, yang di atas MA50', [{ c: [sma(50)], s: { sectors: ['Financials'], ...without('industry:Banks') } }]],
  ['n6', '10 saham dengan net buy asing terbesar 5 hari selain BBCA dan BBRI', [{ c: [], s: without('stock:BBCA', 'stock:BBRI'), r: r('fnet', 'n1', 'highest', w('5 days')) }]],
  ['n7', 'saham yang tidak ada di radar mana pun', [{ c: [], s: { radar: any, radar_min: 0 } }]],
  ['n8', 'asing net buy 5 hari tapi belum masuk radar', [{ c: [fnet('above', 0)], s: { radar: any, radar_min: 0 } }, { c: [pct('above', 0)], s: { radar: any, radar_min: 0 } }]],
  ['n9', 'saham likuid yang bukan grup Astra dan RSI di atas 60', [{ c: [rsi('above', 60)], s: { value_from: 10, ...without('group:Astra') } }]],
  ['n10', 'stocks outside the LQ45 with RSI under 35, no banks', [{ c: [rsi('below', 35)], s: without('index:LQ45', 'industry:Banks') }]],
  ['n11', 'yang sektornya bukan lagging dan RSI di bawah 40', [{ c: [quad('Lagging', 'is_not'), rsi('below', 40)] }]],
  ['n12', 'uptrend tapi belum breakout seminggu ini', [{ c: [sma(50), c('breakout', 's1', 'is_not', null, { within: 5 })] }]],
  ['n13', 'saham yang tidak golden cross dalam 20 hari terakhir tapi di atas MA200', [{ c: [sma(200), { ...golden(), op: 'is_not', within: 20 }] }]],
  ['n14', 'saham yang RSI-nya tidak di atas 50', [{ c: [rsi('below', 50)] }]],
  ['n15', 'RSI di bawah rata-rata industrinya, selain yang seindustri dengan ANTM', [{ c: [rsi('below', null, { average_of: 'own industry' })], s: without('industry:of ANTM') }]],
  // joined in part
  ['g1', 'RSI di bawah 40, dan YP atau CC net buy 5 hari', pairs(buys('YP', '5 days', { g: 'a' }), buys('CC', '5 days', { g: 'a' })).map(x => ({ c: [rsi('below', 40), ...x] }))],
  ['g2', 'saham selain bank yang RSI-nya di bawah 40, dan YP atau CC net buy 5 hari', pairs(buys('YP', '5 days', { g: 'a' }), buys('CC', '5 days', { g: 'a' })).map(x => ({ c: [rsi('below', 40), ...x], s: without('industry:Banks') }))],
  ['g3', 'di atas MA50 dan (golden cross atau breakout seminggu ini)', [golden({ group: 'a' }), cross({ group: 'a' })].map(x => ({ c: [sma(50), x, brk(5, { group: 'a' })] }))],
  ['g4', 'asing net buy 5 hari, terus RSI di bawah 30 atau volume spike hari ini', [fnet('above', 0), pct('above', 0)].map(x => ({ c: [x, rsi('below', 30, { group: 'a' }), spike({ within: 1, group: 'a' })] }))],
  ['g5', 'RSI di bawah 30 dan golden cross, atau breakout', [golden({ group: 'a' }), cross({ group: 'a' })].map(x => ({ logic: 'any', c: [rsi('below', 30, { group: 'a' }), x, brk(5)] }))],
  ['g6', 'sektornya leading atau improving, dan RSI di bawah 45', [{ c: [quad('Leading', 'is', { group: 'a' }), quad('Improving', 'is', { group: 'a' }), rsi('below', 45)] }]],
  ['g7', 'RSI di bawah 30 atau golden cross', [golden(), cross()].map(x => ({ logic: 'any', c: [rsi('below', 30), x] }))],
  ['g8', 'RSI di bawah 30 dan golden cross', [golden(), cross()].map(x => ({ c: [rsi('below', 30), x] }))],
  ['g9', 'RSI under 40 and either YP or AK buying over 10 days', pairs(buys('YP', '10 days', { g: 'a' }), buys('AK', '10 days', { g: 'a' })).map(x => ({ c: [rsi('below', 40), ...x] }))],
  ['g10', 'asing atau domestik net buy lebih dari 10% nilai transaksi 5 hari, dan harga di atas MA20', [{ c: [pct('above', 10, '5 days', { g: 'a' }), pct('above', 10, '5 days', { who: 'Domestic', g: 'a' }), sma(20)] }]],
  ['g11', '(RSI di bawah 30 atau di bawah MA200) dan (YP atau CC net buy 5 hari)', pairs(buys('YP', '5 days', { g: 'b' }), buys('CC', '5 days', { g: 'b' })).map(x => ({ c: [rsi('below', 30, { group: 'a' }), sma(200, 'below', { group: 'a' }), ...x] }))],
  ['g12', 'saham bank atau energi yang RSI-nya di bawah 40', [{ c: [rsi('below', 40)], s: { industries: ['Banks'], sectors: ['Energy'] } }]],
  ['g13', 'bullish flag di harian, dan sektornya leading atau improving', [{ c: [c('cp_bullish_flag', 's1', 'is', null, { within: 1, pick: 'active' }), quad('Leading', 'is', { group: 'a' }), quad('Improving', 'is', { group: 'a' })] }, { c: [c('cp_bullish_flag', 's1', 'is', null, { within: 1, pick: 'active' }), c('sec_map', 'n1', 'above', 100)] }]],
  // a question that goes on
  ['k1', 'jangan yang bank', [{ c: [rsi('below', 30)], s: without('industry:Banks') }], [['RSI di bawah 30', { c: [rsi('below', 30)] }]]],
  ['k2', 'atau golden cross juga boleh', [golden(), cross()].map(x => ({ logic: 'any', c: [rsi('below', 30), x] })), [['RSI di bawah 30', { c: [rsi('below', 30)] }]]],
  ['k3', 'tambahkan CC, salah satu saja cukup', pairs(buys('YP', '5 days', { g: 'a' }), buys('CC', '5 days', { g: 'a' })).map(x => ({ c: [rsi('below', 40), ...x] })), [['RSI di bawah 40 dan YP net buy 5 hari', { c: [rsi('below', 40), pct('above', 0, '5 days', B('YP'))] }]]],
  ['k4', 'yang likuid saja', [{ c: [rsi('below', 40), pct('above', 0, '5 days', { ...B('YP'), g: 'a' }), pct('above', 0, '5 days', { ...B('CC'), g: 'a' })], s: { value_from: 10, ...without('industry:Banks') } }], [['selain bank, RSI di bawah 40, dan YP atau CC net buy 5 hari', { c: [rsi('below', 40), pct('above', 0, '5 days', { ...B('YP'), g: 'a' }), pct('above', 0, '5 days', { ...B('CC'), g: 'a' })], s: without('industry:Banks') }]]],
  ['k5', 'saham yang RSI-nya di atas 70', [{ c: [rsi('above', 70)] }], [['saham selain bank yang golden cross', { c: [golden()], s: without('industry:Banks') }]]],
];
