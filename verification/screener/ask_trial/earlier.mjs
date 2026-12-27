/* A crossing or an event said to lie in the past without how far back ("previous sessions back", "sebelumnya", "pernah"): the longest there is, 20 candles (the user, 27 December 2026: "Kalau sessions back kayaknya kita pakai sessions
   yang paling panjang aja. Jadi user nggak perlu nanya lagi"; ERRORS M1514). Beside them the ones that say how far, and those that say no time, which stay as they were. The form is questions.mjs'. */
import { c } from './questions.mjs';
const H = { tf: '1h' }, st = (v, x = H) => c('I15', 'n1', 'below', v, x), sr = (n, x = H) => c('I64', 's1', 'is', null, { within: n, ...x }), dv = (n, x = H) => c('I60', 's1', 'is', null, { within: n, ...x }), rsi = (op, v, x) => c('I13', 'n1', op, v, x);
const gold = n => [{ i: ['I01', 'l2', 'crosses_above', null, { set: ['period=50'], second: '200', within: n }] }, { i: ['macross', 's1', 'is', null, { set: ['pair=50 and 200'], within: n }] }].map(x => c(...x.i)), macd = (n, x) => c('I06', 'l1', 'crosses_above', null, { within: n, ...x });
const BEFORE = [['@EDGE Divergence 1H bullish + stochastic 1H < 40 + break resistance 1H @EDGE Support/Resistance', { c: [dv(5), st(40), sr(5)] }]];
export const Q = [
  ['e1', '@EDGE Divergence 1H detected bull previous sessions back + sekarang stochastic 1H < 40 + previosly break resistance sessions back @EDGE Support/Resistance', [{ c: [dv(20), st(40), sr(20)] }, /* no timeframe is named for the break */ { c: [dv(20), st(40), sr(20, {})] }]],
  ['e2', 'stochastic 1H di bawah 40, sebelumnya sempat break resistance di 1H @EDGE Support/Resistance', [{ c: [st(40), sr(20)] }]],
  ['e3', 'saham yang pernah golden cross MA50 dan MA200, sekarang harganya di bawah MA50', gold(20).map(g => ({ c: [g, c('I01', 'l1', 'below', null, { set: ['period=50'] })] }))],
  ['e4', 'RSI sempat tembus ke atas 70 beberapa waktu lalu, sekarang di bawah 60', [{ c: [rsi('crosses_above', 70, { within: 20 }), rsi('below', 60)] }]],
  ['e5', 'MACD crossed up some sessions back and RSI is below 50 now', [{ c: [macd(20), rsi('below', 50)] }]],
  ['e6', 'yang dulu sudah break support di 4H @EDGE Support/Resistance, sekarang RSI 4H di atas 50', [{ c: [c('I64', 's2', 'is', null, { within: 20, tf: '4h' }), rsi('above', 50, { tf: '4h' })] }]],
  ['e7', 'perpanjang, jangan 5 candles', [{ c: [dv(20), st(40), sr(20)] }], BEFORE],
  ['e8', 'macd cross up minggu ini', [{ c: [macd(5)] }]],
  ['e9', 'macd cross up hari ini', [{ c: [macd(1)] }]],
  ['e10', 'golden cross MA50 dan MA200', gold(5).map(g => ({ c: [g] }))],
  ['e11', 'break resistance di 1H dalam 10 candle terakhir @EDGE Support/Resistance', [{ c: [sr(10)] }]],
];
