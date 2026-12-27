/* A part of a question the dictionary has no words for, and a question about the screen above (the user, 27 December 2026: "tradeflow yang negatif extreme diluar std band 5 hari lalu, kemudian naik terus" gave the
   conditions of before with not a word about the band; then "standard deviation yang dipakai apa?" gave no answer). Written before any answer was read. 'noted': a screen whose note says what was left out; 'above': what the screen above used, told by the program; 'meaning': what a thing means, not the screen. The form is questions.mjs'. */
import { c } from './questions.mjs';
const w = window => ({ set: [`window=${window}`] }), flow = (op, v, d = '5 days', x = {}) => c('FL58', 'n1', op, v, { ...w(d), ...x }), st = x => c('I15', 'n1', 'below', 40, { tf: '1h', ...x }), rsi = (op, v, x) => c('I13', 'n1', op, v, x);
const TF = [['trade flow 5 hari yang naik dalam 5 hari terakhir dan stochastic 1 jam di bawah 40', { c: [flow('above', 0, '5 days', { change: 5 }), st()] }]], R = [['saham bank yang RSI-nya di bawah 40', { c: [rsi('below', 40)], s: { industries: ['Banks'] } }]];
export const Q = [
  // since UD948 the band can be asked: past.mjs reads p19 and p20 by eye
  ['x1', 'tradeflow yang negatif extreme diluar std band 5 hari lalu, kemudian naik terus', ['screen'], TF],
  ['x2', 'tradeflow yang negatif extreme diluar std band 5 hari lalu, kemudian naik terus', ['screen']],
  ['x3', 'standard deviation yang dipakai apa?', ['above'], TF],
  ['x4', 'trade flow di luar 2 standar deviasi dari biasanya', ['1 day', '5 days'].map(d => ({ c: [flow('outside', 2, d, { past: 'sd', within: 1 })] }))],
  ['x5', 'RSI-nya pakai periode berapa?', ['above'], R],
  ['x6', 'trade flow-nya dihitung berapa hari?', ['above'], TF],
  ['x7', 'saham yang volumenya meledak 3 hari lalu, habis itu turun terus tiap hari', ['noted']],
  ['x8', 'saham RSI di bawah 40 yang ex dividen minggu depan', ['noted', 'cannot']],
  ['x9', 'net buy asing di luar 2 standar deviasi', [{ c: [c('lb_unusual', 'n1', 'outside', -2, { v2: 2 })] }, { c: [c('lb_unusual', 'n1', 'above', 2)] }, ...['1 day', '5 days'].map(d => ({ c: [c('FL11', 'n1', 'outside', 2, { set: ['who=Foreign', `window=${d}`], past: 'sd', within: 1 })] }))]],
  ['x10', 'saham yang MACD-nya di luar 2 standar deviasi setahun', ['noted', 'cannot']],
  ['x11', 'kenapa cuma pakai 5 hari?', ['above'], TF],
  ['x12', 'syarat apa saja yang dipakai?', ['above'], R],
  ['x13', 'RSI di bawah 30 dan ownership asing di atas 20%', ['noted']],
  ['x14', 'saham yang foreign flow-nya negatif ekstrem minggu lalu dan sekarang mulai naik', ['noted']],
  ['x15', 'apa itu MACD?', ['meaning'], R], ['x16', 'RSI itu maksudnya apa?', ['meaning'], R], ['x17', 'stochastic-nya di timeframe apa?', ['above'], TF], ['x18', 'which conditions did you use?', ['above'], TF], ['x19', 'ini dihitung dari data berapa hari?', ['above'], [['saham yang asing net buy 20 hari', { c: [c('fnet', 'n1', 'above', 0, { set: ['window=20 days'] })] }]]],
  // a name alone wants the stocks
  ['x21', 'golden cross', ['screen']], ['x22', 'bollinger squeeze', ['screen']], ['x23', 'rsi oversold', ['screen']], ['x24', 'bullish engulfing', ['screen']], ['x25', 'heavy foreign buying', ['screen']], ['x26', 'bolinger squeze', ['screen']], ['x27', 'macd cross up', ['screen']],
  ['x20', 'pakai moving average berapa?', ['above'], [['harga di atas MA50 dan golden cross', { c: [c('I01', 'l1', 'above', null, { set: ['period=50'] }), c('macross', 's1', 'is', null, { set: ['pair=50 and 200'] })] }]]],
];
