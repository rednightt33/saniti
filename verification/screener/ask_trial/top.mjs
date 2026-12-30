/* A ranking that comes first and is narrowed then, and two rankings at once (UD972, the user, 28 December 2026: "contoh pertanyaan yg blm bs dijawab apa ya", then "A"): conditions with op highest or lowest. Written before any answer was read;
   a question that ends in one ranking stays a rank. t15 to t17 were added after the first run, where t10's chain was read as two lists; in that run t12's right answer lacked its 50 days, and t13 may be asked back. The form is questions.mjs'. */
import { c } from './questions.mjs';
const top = (i, v, x = {}, op = 'highest') => c(i, 'n1', op, v, x), low = (i, v, x = {}) => top(i, v, x, 'lowest'), rsi = (op, v) => c('I13', 'n1', op, v), rank = (i, count, order = 'highest', set = [], x = {}) => ({ i, f: 'n1', set, broker: null, tf: 'daily', change: 0, past: null, order, count, ...x });
/** "ramai", "likuid": the value traded a day, or today's trades against the usual ones */
const busy = n => [top('adv20_idr', n), top('FL28', n), top('FL28', n, { set: ['window=5 days'] }), top('FL32', n), top('vol_ratio', n), top('FL32', n, { set: ['measure=Rupiah value'] })], buys = ['1 day', '5 days', '10 days', '20 days'].flatMap(w => ['fnet', 'FL11'].map(i => [i, { set: [`window=${w}`] }])), month = () => [['I17', { set: ['period=21'] }]];
const FIFTY = [['dari 50 saham paling ramai, yang RSI-nya di bawah 40', { c: [top('adv20_idr', 50), rsi('below', 40)] }]];
const ma50 = c('I01', 'l1', 'above', null, { set: ['period=50'] });
export const Q = [
  ['t1', 'dari 50 saham paling ramai, mana yang RSI-nya di bawah 40?', busy(50).map(b => ({ c: [b, rsi('below', 40)] }))],
  ['t2', 'dari 100 saham paling likuid, yang asing net buy 5 hari', ['fnet', 'FL11'].flatMap(i => busy(100).map(b => ({ c: [b, c(i, 'n1', 'above', 0)] })))],
  ['t3', 'masuk 20 besar net buy asing dan juga 20 besar kenaikan sebulan', buys.flatMap(([i, x]) => month().map(([j, y]) => ({ c: [top(i, 20, x), top(j, 20, y)] })))],
  ['t4', 'saham 30 besar market cap yang RSI-nya di bawah 50', [{ c: [top('cap', 30), rsi('below', 50)] }]],
  ['t5', 'among the 50 largest stocks by market cap, which ones did foreigners buy today?', ['fnet', 'FL11'].map(i => ({ c: [top('cap', 50), c(i, 'n1', 'above', 0, { set: ['window=1 day'] })] })).concat([{ c: [top('cap', 50), c('FL57', 'n1', 'above', 0)] }])],
  ['t6', '10 saham bank dengan RSI terendah', [{ c: [], r: rank('I13', 10, 'lowest'), s: { industries: ['Banks'] } }]],
  ['t7', 'dari 30 saham yang naik paling tinggi hari ini, mana yang volumenya di atas 2x rata-rata', [{ c: [top('chg_1d_pct', 30), c('vol_ratio', 'n1', 'above', 2)] }, { c: [top('I17', 30, { set: ['period=1'] }), c('vol_ratio', 'n1', 'above', 2)] }]],
  ['t8', 'kalau 100 saham?', busy(100).map(b => ({ c: [b, rsi('below', 40)] })), FIFTY],
  ['t9', '10 saham LQ45 yang paling banyak dibeli asing 5 hari', ['fnet', 'FL11'].map(i => ({ c: [], r: rank(i, 10), s: { indices: ['LQ45'] } }))],
  ['t10', 'dari 20 saham dengan market cap terbesar, 5 yang RSI-nya paling rendah', [{ c: [top('cap', 20)], r: rank('I13', 5, 'lowest') }]],
  ['t11', 'saham yang masuk 25 RSI terendah dan 25 net sell asing terbesar 5 hari', ['fnet', 'FL11'].map(i => ({ c: [low('I13', 25), low(i, 25)] }))],
  ['t12', '20 saham paling banyak dibeli asing 5 hari yang harganya di atas MA50', ['fnet', 'FL11'].flatMap(i => [{ c: [ma50], r: rank(i, 20) }, { c: [top(i, 20), ma50] }])],
  ['t13', 'saham paling ramai hari ini', ['noted', 'screen', 'ask']],
  ['t15', 'dari 100 saham paling likuid, 10 yang paling banyak dibeli asing 5 hari', ['fnet', 'FL11'].flatMap(i => busy(100).map(b => ({ c: [b], r: rank(i, 10) })))],
  ['t16', 'saham yang masuk 30 besar market cap sekaligus 30 besar net buy asing 5 hari', ['fnet', 'FL11'].map(i => ({ c: [top('cap', 30), top(i, 30)] }))],
  ['t17', 'of the 50 most traded stocks, the 10 with the highest RSI', busy(50).map(b => ({ c: [b], r: rank('I13', 10) }))],
  ['t14', 'yang di urutan 50 teratas transaksi hariannya dan golden cross dalam 20 hari', ['eye']],
];
