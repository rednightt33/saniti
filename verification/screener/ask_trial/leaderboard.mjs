/* Questions about what the Leaderboard has beside the Screener (UD943 stage 3, the user 27 December 2026: "Barengin saja sama leaderboard sekalian."). The form is questions.mjs'. Written before any answer was read. The last ones are of what
   the Screener had of that page already: they must go on taking the figures there were. */
import { c } from './questions.mjs';
const by = (window, x = {}) => ({ set: [...(window ? [`window=${window}`] : []), ...(x.board ? [`board=${x.board}`] : []), ...(x.who ? [`who=${x.who}`] : [])], ...(x.over ?? {}) }), price = (op, v, x = by(), f = 'n1') => c('nego_price', f, op, v, x), value = (op, v, x = by(), f = 'n1') => c('nego_value', f, op, v, x), odd = (op, v, x = by(), f = 'n1') => c('lb_unusual', f, op, v, x);
const r = (i, f, order, x = by(), count = 10) => ({ c: [], r: { i, f, set: [], broker: null, tf: 'daily', change: 0, order, count, ...x } }), WIN = ['1 day', '5 days', '10 days', '20 days'];
export const Q = [
  ['n1', 'saham dengan transaksi nego terbesar minggu ini', [r('nego_value', 'n1', 'highest')]],
  ['n2', 'saham yang nego-nya di harga diskon lebih dari 10%', WIN.map(w => ({ c: [price('below', -10, by(w))] }))],
  ['n3', 'crossing di atas 100 miliar hari ini', [{ c: [value('above', 100, by('1 day'))] }]],
  ['n4', 'saham yang harga negonya premium terhadap harga penutupan', WIN.map(w => ({ c: [price('above', 0, by(w))] }))],
  ['n5', 'nilai nego 5 kali lipat dari biasanya', WIN.map(w => ({ c: [value('above', 5, by(w), 'n2')] }))],
  ['n6', 'asing beli lewat nego lebih dari 10 miliar dalam 20 hari', [{ c: [value('above', 10, by('20 days'), 'n3')] }]],
  ['n7', 'saham yang dibeli asing secara tidak biasa', [{ c: [odd('above', 2)] }, { c: [odd('above', 90, by(), 'n2')] }, { c: [odd('above', 95, by(), 'n2')] }]],
  ['n8', 'asing jual jauh di atas kebiasaan', [{ c: [odd('below', -2)] }]],
  ['n9', 'z-score net asing di atas 1,5', [{ c: [odd('above', 1.5)] }]],
  ['n10', 'net buy domestik di persentil 90 ke atas dibanding setahun', [{ c: [odd('above', 90, by('', { who: 'Domestic' }), 'n2')] }, { c: [odd('above', 89, by('', { who: 'Domestic' }), 'n2')] }]],
  ['n11', 'saham bank yang ada nego di atas 50 miliar dan harganya diskon', WIN.map(w => ({ c: [value('above', 50, by(w)), price('below', 0, by(w))], s: { industries: ['Banks'] } }))],
  ['n12', 'transaksi tunai di atas 1 miliar sebulan terakhir', [{ c: [value('above', 1, by('20 days', { board: 'Cash' }))] }]],
  ['n13', 'stocks with block deals at a premium of more than 5% today', [{ c: [price('above', 5, by('1 day'))] }]],
  ['n14', 'kapan terakhir ada nego BBCA di atas 100 miliar', [{ days: 'BBCA', c: [value('above', 100, by('1 day'))] }, { days: 'BBCA', c: [value('above', 100)] }]],
  ['n15', 'kalau 20 hari?', [{ c: [value('above', 100, by('20 days'))] }], [['nego di atas 100 miliar', { c: [value('above', 100)] }]]],
  // what there was
  ['n16', 'porsi nego lebih dari 50% transaksi', WIN.map(w => ({ c: [c('FL30', 'n1', 'above', 50, by(w))] }))],
  // without a number "jauh lebih" is a ranking since the stress test's rule ("gede-gedean"): added after that
  ['n17', 'top 3 broker pembeli jauh lebih kuat dari penjual', [...WIN.map(w => ({ c: [], r: { i: 'FL24', f: 'n1', set: [`window=${w}`, 'top=Top 3'], broker: null, tf: 'daily', change: 0, order: 'highest', count: 10 } })), ...[6, 10].flatMap(v => WIN.map(w => ({ c: [c('FL24', 'n1', 'above', v, { set: [`window=${w}`, 'top=Top 3'] })] })))]],
  ['n18', 'institusi beli, ritel jual', [...WIN.map(w => ({ c: [c('FL34', 'n1', 'above', 0, by(w))] })), ...['5 days', '20 days', '50 days'].map(w => ({ c: [c('FL56', 'n1', 'above', 0, { set: ['group=Institutions', `window=${w}`] }), c('FL56', 'n1', 'below', 0, { set: ['group=Retail', `window=${w}`] })] }))]],
  ['n19', 'asing beli 5 hari berturut-turut', [{ c: [c('FL26', 'n1', 'above', 4)] }]],
  ['n20', 'net buy asing di atas 50 miliar seminggu', [{ c: [c('fnet', 'n1', 'above', 50)] }]],
];
