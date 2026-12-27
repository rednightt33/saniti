/* Questions about the Broker P&L page's figures in the Screener (UD943 stage 1, the user 27 December 2026). [id, question, right answers, earlier turns]; the form is questions.mjs'. Written before any answer was read. The last ones
   are of the figures beside them (net buying over days, the average price of the top buyers): the new names must not draw those questions to themselves. */
import { c } from './questions.mjs';
const per = p => p ? [`period=${p}`] : [], by = (who, p, broker) => ({ set: [...(who ? [`who=${who}`] : []), ...per(p)], broker: broker ?? null }), one = (b, p) => by('One broker', p, b), F = p => by('Foreign', p), D = p => by('Domestic', p);
const held = (op, v, x = by(), f = 'n1') => c('pnl_held', f, op, v, x), sides = (op, v, x = by(), f = 'n1') => c('pnl_sides', f, op, v, x), net = (op, v, x = by(), f = 'n1') => c('pnl_net', f, op, v, x), style = (pick, b, p) => c('pnl_style', 's1', 'is', null, { ...one(b, p), pick, within: 1 });
const r = (i, f, order, x = by(), count = 10) => ({ c: [], r: { i, f, set: [], broker: null, tf: 'daily', change: 0, order, count, ...x } }), banks = { industries: ['Banks'] }, up = [['YP lagi rugi di saham apa aja?', { c: [held('below', 0, one('YP'))] }]], most = [['saham yang mayoritas brokernya sedang rugi', { c: [sides('above', 50)] }]];
export const Q = [
  ['p1', 'saham yang mayoritas brokernya sedang rugi', [{ c: [sides('above', 50)] }]],
  ['p2', 'YP lagi rugi di saham apa aja?', [{ c: [held('below', 0, one('YP'))] }]],
  ['p3', 'broker AK paling untung di saham apa', [r('pnl_held', 'n1', 'highest', one('AK')), r('pnl_held', 'n2', 'highest', one('AK'))]],
  ['p4', 'saham yang harganya di bawah modal rata-rata asing', [{ c: [held('below', 0, F())] }]],
  ['p5', 'harga masih di bawah average asing sejak awal tahun', [{ c: [held('below', 0, F('This year'))] }]],
  ['p6', 'net buy asing terbesar tahun ini', [r('pnl_net', 'n2', 'highest', F('This year')), r('pnl_net', 'n1', 'highest', F('This year'))]],
  ['p7', 'net buy domestik 3 bulan terakhir lebih dari 500 miliar', [{ c: [net('above', 500, D(), 'n2')] }]],
  ['p8', 'saham yang CC beli pas harga turun', [{ c: [style('dipadd', 'CC')] }]],
  ['p9', 'BK sudah ambil untung lebih dari 50 miliar di saham apa', [{ c: [c('pnl_taken', 'n1', 'above', 50, one('BK'))] }]],
  ['p10', 'saham yang brokernya paling nyangkut', [r('pnl_loss', 'n1', 'lowest'), r('pnl_loss', 'n2', 'lowest'), r('pnl_sides', 'n1', 'highest'), r('pnl_held', 'n1', 'lowest'), r('pnl_held', 'n2', 'lowest')]],
  ['p11', 'saham yang brokernya rugi lebih dari 20%', [{ c: [held('below', -20)] }, { c: [c('pnl_loss', 'n1', 'below', -20, by())] }]],
  ['p12', 'korelasi beli asing dengan harga di atas 0,3', [{ c: [c('pnl_corr', 'n1', 'above', .3, F())] }]],
  ['p13', 'saham yang ditampung domestik waktu harga turun, korelasinya di bawah -0.3', [{ c: [c('pnl_corr', 'n1', 'below', -.3, D())] }]],
  ['p14', 'saham yang tinggal naik 2% lagi sudah balik modal buat broker yang rugi', [{ c: [c('pnl_near', 'n1', 'below', 2, by())] }]],
  ['p15', 'saham bank yang asingnya masih rugi dalam 6 bulan', [{ c: [held('below', 0, F('6 months'))], s: banks }]],
  ['p16', 'RSI di bawah 40 tapi mayoritas broker masih untung', [{ c: [c('I13', 'n1', 'below', 40), sides('below', 50)] }]],
  ['p17', 'saham LQ45 yang YP dan PD dua-duanya rugi', [{ c: [held('below', 0, one('YP')), held('below', 0, one('PD'))], s: { indices: ['LQ45'] } }]],
  ['p18', 'kalau 6 bulan?', [{ c: [held('below', 0, one('YP', '6 months'))] }], up],
  ['p19', 'kalau asing saja?', [{ c: [sides('above', 50, F())] }], most],
  ['p20', 'stocks where more than 80% of the brokers are in profit', [{ c: [sides('below', 20)] }]],
  ['p21', 'saham yang YP rugi tapi asing untung', [{ c: [held('below', 0, one('YP')), held('above', 0, F())] }]],
  ['p22', 'YP cuan di atas 10% di mana saja', [{ c: [held('above', 10, one('YP'))] }]],
  ['p23', 'saham energi yang untung kertas asingnya paling besar', [{ ...r('pnl_held', 'n2', 'highest', F()), s: { sectors: ['Energy'] } }, { ...r('pnl_gain', 'n2', 'highest', F()), s: { sectors: ['Energy'] } }, { ...r('pnl_held', 'n1', 'highest', F()), s: { sectors: ['Energy'] } }, { ...r('pnl_gain', 'n1', 'highest', F()), s: { sectors: ['Energy'] } }]],
  ['p24', 'saham yang MG jual waktu harganya naik', [{ c: [style('rallysell', 'MG')] }]],
  ['p25', 'saham yang diakumulasi MG dalam 3 bulan terakhir', [{ c: [net('above', 0, one('MG'))] }]],
  ['p26', 'broker yang rugi totalnya lebih dari 1 triliun di saham apa', [{ c: [c('pnl_loss', 'n2', 'below', -1000, by())] }, { c: [held('below', -1000, by(), 'n2')] }]],
  ['p27', 'floating loss asing di atas 100 miliar', [{ c: [held('below', -100, F(), 'n2')] }, { c: [c('pnl_loss', 'n2', 'below', -100, F())] }]],
  // the average price it bought at in recent days (FL17) was added after the first answers were read: it is what the words say as well
  ['p28', 'saham yang harga rata-rata beli @YP di bawah harga sekarang', [{ c: [held('above', 0, one('YP'))] }, ...['5 days', '10 days', '20 days'].map(w => ({ c: [c('FL17', 'l1', 'above', null, { set: ['who=One broker', `window=${w}`], broker: 'YP' })] }))]],
  ['p29', 'saham likuid yang lebih dari 90% brokernya nyangkut', [{ c: [sides('above', 90)], s: { value_from: 10 } }]],
  // its earlier days are not kept
  ['p32', 'kapan YP mulai rugi di BBCA', 'cannot'],
  // the figures beside them
  ['p33', 'net buy asing 5 hari di atas 20 miliar', [{ c: [c('fnet', 'n1', 'above', 20)] }]],
  ['p34', 'YP net buy 10 hari terakhir', [{ c: [c('FL23', 'n1', 'above', 0, { set: ['who=One broker', 'window=10 days'], broker: 'YP' })] }]],
  ['p35', 'asing beli 4 hari berturut-turut', [{ c: [c('FL26', 'n1', 'above', 3)] }]],
  ['p36', 'top 5 net buy asing minggu ini', [r('fnet', 'n1', 'highest', { set: [], broker: null }, 5)]],
  ['p37', 'domestik beli bersih sebulan terakhir', [{ c: [c('FL11', 'n1', 'above', 0, { set: ['who=Domestic', 'window=20 days'] })] }, { c: [net('above', 0, D('1 month'))] }]],
];
