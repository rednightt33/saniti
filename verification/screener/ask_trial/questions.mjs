/* The AI Screener's trial (UD929): questions as people type them, and for each what a right answer is. `want`: a list of right screens, each {c: conditions, s: stocks, r: rank, logic}; a condition is
   [indicator, filter, op, number, {settings of the model's form}]. "ask" and "cannot" are right answers of their own. None of them stands in the prompt (src/chat.ts) word for word. */
const c = (i, f, op, v = null, x = {}) => ({ i, f, op, v, v2: null, within: ['is', 'crosses_above', 'crosses_below'].includes(op) ? 5 : null, set: [], broker: null, second: null, pick: null, tf: 'daily', change: 0, average_of: null, ...x });
const r = (i, f, order, count = 10, x = {}) => ({ i, f, set: [], broker: null, tf: 'daily', change: 0, order, count, ...x });
const rsi = (op, v, x) => c('I13', 'n1', op, v, x), sma = (n, op = 'above', x = {}) => c('I01', 'l1', op, null, { set: [`period=${n}`], ...x }), fnet = (op, v, w = '5 days') => c('fnet', 'n1', op, v, { set: [`window=${w}`] }), streak = n => c('FL26', 'n1', 'above', n), cp = (k, pick = 'active', tf = 'daily') => c('cp_' + k, 's1', 'is', null, { pick, tf, within: 1 });
const cross = (a, b, w = 5) => c('I01', 'l2', 'crosses_above', null, { set: [`period=${a}`], second: String(b), within: w }), pair = (p, w = 5) => c('macross', 's1', 'is', null, { set: [`pair=${p}`], within: w }), chg = (op, v) => c('chg_1d_pct', 'n1', op, v), yp = (b, w = '5 days', v = 0) => [...(w === '1 day' ? [] : [c('FL23', 'n1', 'above', v, { set: ['who=One broker', `window=${w}`], broker: b })]), c('FL11', 'n1', 'above', v, { set: ['who=One broker', `window=${w}`], broker: b })];
const ev = (i, f = 's1', w = 5, x = {}) => c(i, f, 'is', null, { within: w, ...x }), W = (f, ws = [1, 2, 3, 5]) => ws.map(f), each = (a, b) => a.flatMap(x => b.map(y => [x, y]));
export const Q = [
  // indicators
  ['t1', 'saham yang RSI-nya di bawah 30', [{ c: [rsi('below', 30)] }]],
  ['t2', 'cariin yg oversold tapi masih uptrend', [50, 200, 100, 20].flatMap(n => [30, 40].map(v => ({ c: [rsi('below', v), sma(n)] })))],
  ['t3', 'harga di atas MA 20 dan MA 50', [{ c: [sma(20), sma(50)] }]],
  ['t4', 'golden cross dalam sebulan terakhir', [{ c: [cross(50, 200, 20)] }, { c: [pair('50 and 200', 20)] }]],
  ['t5', 'macd baru cross up', W(w => ({ c: [c('I06', 'l1', 'crosses_above', null, { within: w })] }))],
  ['t6', 'volume hari ini 3x lipat dari biasanya', [{ c: [c('vol_ratio', 'n1', 'above', 3)] }, { c: [c('I37', 'n1', 'above', 3)] }, { c: [ev('volspike', 's1', 1, { set: ['x=3× its average'] })] }]],
  ['t7', 'yang naik lebih dari 5% hari ini dan volumenya di atas rata-rata', [c('vol_ratio', 'n1', 'above', 1), c('I37', 'n1', 'above', 1), c('I35', 'l1', 'above'), c('I36', 'l1', 'above')].map(x => ({ c: [chg('above', 5), x] }))],
  ['t8', 'RSI antara 40 sampai 60 di timeframe 1 jam', [{ c: [rsi('between', 40, { v2: 60, tf: '1h' })] }]],
  ['t9', 'harga nembus upper bollinger band', [{ c: [c('I27', 'l1', 'above')] }, ...W(w => ({ c: [c('I27', 'l1', 'crosses_above', null, { within: w })] })), { c: [c('I28', 'n1', 'above', 1)] }]],
  ['t10', 'breakout high 52 minggu', W(w => ({ c: [ev('breakout', 's1', w, { set: ['period=1 year'] })] }))],
  ['t11', 'stochastic golden cross di area oversold', [...W(w => ({ c: [ev('stoch_cross_in_zone', 's1', w)] })), ...W(w => ({ c: [ev('stoch_cross_in_zone', 's1', w, { set: ['zone=below 20'] })] })), ...W(w => ({ c: [c('I15', 'l1', 'crosses_above', null, { within: w }), c('I15', 'n1', 'below', 20)] }))]],
  ['t12', 'saham yang lagi sideways, bollinger-nya menyempit', W(w => ({ c: [ev('squeeze', 's1', w)] }))],
  ['t13', 'ADX di atas 25 dan +DI di atas -DI', [{ c: [c('I07', 'n1', 'above', 25), c('I07', 'l1', 'above')] }]],
  ['t14', 'supertrend baru berubah hijau', W(w => ({ c: [ev('I09', 's2', w)] }))],
  ['t15', 'jaraknya kurang dari 5% dari high 52 minggu', [{ c: [c('hi52', 'n1', 'above', -5)] }, { c: [c('hi52', 'n1', 'between', -5, { v2: 0 })] }]],
  ['t16', 'EMA 20 di atas EMA 50 di 4 jam', [{ c: [c('I02', 'l2', 'above', null, { set: ['period=20'], second: '50', tf: '4h' })] }]],
  // brokers and foreigners
  ['f1', 'asing net buy 5 hari berturut-turut', [{ c: [streak(4)] }]],
  ['f2', 'asing beli bersih di atas 50 miliar dalam 10 hari', [{ c: [fnet('above', 50, '10 days')] }]],
  ['f3', 'broker YP akumulasi seminggu terakhir', yp('YP').map(x => ({ c: [x] }))],
  ['f4', 'saham yang dibeli AK sama BK', ['1 day', '5 days'].flatMap(w => each(yp('AK', w), yp('BK', w)).map(x => ({ c: x })))],
  ['f5', 'institusi beli, ritel jual', [...['1 day', '5 days'].map(w => ({ c: [c('FL34', 'n1', 'above', 0, { set: [`window=${w}`] })] })), ...['5 days', '20 days'].map(w => ({ c: [c('FL56', 'n1', 'above', 0, { set: ['group=Institutions', `window=${w}`] }), c('FL56', 'n1', 'below', 0, { set: ['group=Retail', `window=${w}`] })] }))]],
  ['f6', 'asing keluar sebulan terakhir', [{ c: [fnet('below', 0, '20 days')] }, { c: [c('FL55', 'n1', 'below', 0)] }, { c: [c('FL11', 'n1', 'below', 0, { set: ['window=20 days'] })] }]],
  ['f7', 'top 3 broker pembeli jauh lebih kuat dari penjualnya 10 hari terakhir', [0, 5, 6, 10, 15, 20].map(v => ({ c: [c('FL24', 'n1', 'above', v, { set: ['window=10 days'] })] }))],
  ['f8', 'harga sekarang masih di bawah rata-rata beli bandar', [...['5 days', '10 days', '20 days'].map(w => ({ c: [c('FL17', 'l1', 'below', null, { set: [`window=${w}`] })] })), ...['5 days', '10 days', '20 days'].map(w => ({ c: [c('FL39', 'n1', 'below', 0, { set: [`window=${w}`] })] })), { c: [c('FL20', 'n1', 'below', 0)] }, { c: [c('FL19', 'l1', 'below')] }, { c: [c('FL42', 'l1', 'below')] }, { c: [c('FL18', 'l1', 'below')] }]],
  ['f9', 'porsi transaksi asing lebih dari 40%', ['1 day', '5 days', '20 days'].map(w => ({ c: [c('FL36', 'n1', 'above', 40, { set: ['who=Foreign', `window=${w}`] })] }))],
  ['f10', 'transaksi hariannya di atas 100 miliar', [{ c: [c('adv20_idr', 'n1', 'above', 100)] }, { c: [], s: { value_from: 100 } }, { c: [c('FL28', 'n1', 'above', 100)] }]],
  ['f11', 'silent accumulation', [...W(w => ({ c: [ev('FL27', 's1', w)] })), ...W(w => ({ c: [ev('silent', 's1', w)] }))]],
  ['f12', 'net buy asing hari ini lebih dari 20 miliar tapi harganya turun', [{ c: [fnet('above', 20, '1 day'), chg('below', 0)] }]],
  ['f13', 'frekuensi transaksinya hari ini 2x lipat dari biasa', [{ c: [c('FL32', 'n1', 'above', 2)] }]],
  // patterns
  ['p1', 'bullish flag di 4 jam', [{ c: [cp('bullish_flag', 'active', '4h')] }]],
  ['p2', 'double bottom yang sudah breakout di daily', [{ c: [cp('double_bottom', 'confirmed')] }]],
  ['p3', 'cup and handle yang hampir breakout', [{ c: [cp('cup_and_handle', 'awaiting')] }]],
  ['p4', 'pola bearish di 1 jam', [{ c: [cp('any_bearish', 'active', '1h')] }]],
  ['p5', 'falling wedge 15 menit dan RSI 15 menit di bawah 35', [{ c: [cp('falling_wedge', 'active', '15m'), rsi('below', 35, { tf: '15m' })] }]],
  ['p6', 'head and shoulders yang masih terbentuk', [{ c: [cp('head_and_shoulders', 'forming')] }]],
  ['p7', 'ada hammer hari ini', [{ c: [ev('hammer', 's1', 1)] }]],
  ['p8', 'bullish engulfing minggu ini di saham LQ45', [{ c: [ev('bullish_engulfing')], s: { indices: ['LQ45'] } }]],
  ['p9', 'inverse head and shoulders atau double bottom di harian', [{ logic: 'any', c: [cp('inverse_head_and_shoulders'), cp('double_bottom')] }]],
  ['p10', 'ascending triangle yang siap breakout dan asing akumulasi', [{ c: [cp('ascending_triangle_up', 'awaiting'), fnet('above', 0)] }]],
  // which stocks
  ['u1', 'saham bank yang asingnya masuk', [{ c: [fnet('above', 0)], s: { industries: ['Banks'] } }]],
  ['u2', 'big cap yang RSI di bawah 40', [{ c: [rsi('below', 40)], s: { cap_from: 50 } }, { c: [rsi('below', 40)], s: { cap_from: 50, cap_to: 200 } }]],
  ['u3', 'saham batu bara yang di atas MA200', [{ c: [sma(200)], s: { industries: ['Coal'] } }]],
  ['u4', 'saham Prajogo yang lagi turun', [{ c: [chg('below', 0)], s: { groups: ['Prajogo Pangestu'] } }, { c: [c('I17', 'n1', 'below', 0, { set: ['period=5'] })], s: { groups: ['Prajogo Pangestu'] } }, { c: [sma(50, 'below')], s: { groups: ['Prajogo Pangestu'] } }]],
  ['u5', 'saham IDX30 yang harganya di bawah 1000', [{ c: [c('last', 'n1', 'below', 1000)], s: { indices: ['IDX30'] } }]],
  ['u6', 'saham gocap', [{ c: [c('last', 'n1', 'between', 50, { v2: 50 })] }, { c: [c('last', 'n1', 'below', 51)] }]],
  ['u7', 'sektor teknologi atau energi yang likuid dan naik hari ini', [{ c: [chg('above', 0)], s: { sectors: ['Technology', 'Energy'], value_from: 10 } }]],
  // the first ones by a figure
  ['r1', '10 saham dengan RSI terendah', [{ c: [], r: r('I13', 'n1', 'lowest') }]],
  ['r2', 'top 5 net buy asing minggu ini', [{ c: [], r: r('fnet', 'n1', 'highest', 5) }]],
  ['r3', 'saham bank yang paling banyak dibeli asing sebulan terakhir', [{ c: [], r: r('fnet', 'n1', 'highest', 10, { set: ['window=20 days'] }), s: { industries: ['Banks'] } }, { c: [], r: r('FL55', 'n1', 'highest'), s: { industries: ['Banks'] } }]],
  ['r4', 'saham yang naik paling tinggi 3 bulan terakhir', [{ c: [], r: r('I17', 'n1', 'highest', 10, { set: ['period=63'] }) }, { c: [], r: r('return_rank', 'n1', 'highest', 10, { set: ['period=3 months'] }) }, { c: [], r: r('rs', 'n1', 'highest') }]],
  ['r5', 'saham likuid yang paling volatil', [['I33'], ['I31'], ['I29']].map(([i]) => ({ c: [], r: r(i, 'n1', 'highest'), s: { value_from: 10 } }))],
  // against a group's average
  ['a1', 'yang MFI-nya di atas rata-rata saham LQ45', [{ c: [c('I47', 'n1', 'above', null, { average_of: 'index:LQ45' })] }]],
  ['a2', 'saham yang naiknya hari ini lebih tinggi dari rata-rata sektornya', [{ c: [chg('above', null)].map(x => ({ ...x, average_of: 'own sector' })) }]],
  ['a3', 'saham batu bara yang RSI-nya di bawah rata-rata sesama batu bara', ['industry:Coal', 'own industry'].map(a => ({ c: [rsi('below', null, { average_of: a })], s: { industries: ['Coal'] } }))],
  // going on
  ['g1', 'yang bank saja', [{ c: [rsi('below', 40)], s: { industries: ['Banks'] } }], [['RSI di bawah 40', { c: [rsi('below', 40)] }]]],
  ['g2', 'kalau di harian?', [{ c: [cp('bullish_flag')] }], [['bullish flag 4 jam', { c: [cp('bullish_flag', 'active', '4h')] }]]],
  ['g3', 'RSI-nya ganti jadi di bawah 45', [{ c: [streak(2), rsi('below', 45)] }], [['asing beli 3 hari berturut-turut dan RSI di bawah 55', { c: [streak(2), rsi('below', 55)] }]]],
  ['g4', 'tambahin yang volumenya lagi spike', [...W(w => ({ c: [fnet('above', 0), ev('volspike', 's1', w)] })), { c: [fnet('above', 0), c('vol_ratio', 'n1', 'above', 1.5)] }, { c: [fnet('above', 0), c('vol_ratio', 'n1', 'above', 2)] }], [['asing net buy seminggu', { c: [fnet('above', 0)] }]]],
  ['g5', 'saham yang MACD-nya golden cross hari ini', [{ c: [c('I06', 'l1', 'crosses_above', null, { within: 1 })] }], [['saham bank yang RSI di bawah 30', { c: [rsi('below', 30)], s: { industries: ['Banks'] } }]]],
  // asked back
  ['k1', 'saham bagus apa hari ini?', 'ask'], ['k2', 'bandar lagi masuk di mana?', 'ask'], ['k3', 'saham yang chart-nya cakep', 'ask'],
  // not there
  ['n1', 'PER di bawah 10 dan ROE di atas 15', 'cannot'], ['n2', 'dividend yield paling tinggi', 'cannot'], ['n3', 'besok IHSG naik nggak?', 'cannot'], ['n4', 'target harga BBCA berapa?', 'cannot'],
  ['n5', 'PBV di bawah 1 dan asing net buy 3 hari berturut-turut', [{ c: [streak(2)] }, 'cannot']],
  ['e1', 'stocks above their 200-day average with foreign buying 3 days in a row', [{ c: [sma(200), streak(2)] }]],
];
export const saidOf = x => ({ answer: 'screen', language: 'id', note: '', logic: x.logic ?? 'all', need: 1, conditions: x.c, stocks: { sectors: [], industries: [], indices: [], groups: [], cap_from: null, cap_to: null, value_from: null, price_from: null, radar: [], ...x.s }, rank: x.r ?? null, question: '', choices: [], missing: [] });
