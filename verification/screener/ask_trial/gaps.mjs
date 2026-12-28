/* The user's own questions that the connector or the AI Screener could not answer well (UD983, the user 2026-12-28). At most 5 questions a run: the user the same day, "maksimal nanya 5 pertanyaan ya ... kecuali saya ask otherwise". */
import { c } from './questions.mjs';
const hh = (f, pick) => c('I61', f, 'is', null, { pick, tf: '1h', within: 1 }), low = c('I15', 'n1', 'below', 40, { tf: '1h' });
export const Q = [
  ['g1', 'list saham yang net buy institusi di atas 30% dari seluruh transaksi selama seminggu ke belakang, tapi datanya per hari', [{ c: [c('FL11', 'n1', 'above', 30, { set: ['who=Institutions', 'window=5 days'] })] }]],
  ['g2', 'saham yang previously creating higher high di time frame 1 jam, tapi sekarang stokastiknya di bawah 40', [['s2', 'hh'], ['s6', 'bullish']].map(([f, p]) => ({ c: [hh(f, p), low] }))],
  // the rules put right after the audit (UD985, ERRORS M1555 and M1556): one timeframe for all, a time said of a number, a day of 1h candles, days named once, a distance from a line, a broker, a pattern's age
  ['g3', 'saham yang sebelumnya higher high di 1 jam, tapi sekarang stochastic di bawah 40', [['s2', 'hh'], ['s6', 'bullish']].map(([f, p]) => ({ c: [c('I61', f, 'is', null, { pick: p, tf: '1h', within: 20 }), low] }))],
  ['g4', 'asing net buy 5 hari dan RSI sempat di bawah 30 dalam 5 hari terakhir', [{ c: [c('fnet', 'n1', 'above', 0), c('I13', 'n1', 'below', 30, { within: 5 })] }]],
  ['g5', 'golden cross di 1 jam hari ini', [{ c: [c('macross', 's1', 'is', null, { tf: '1h', within: 7 })] }, { c: [c('I01', 'l2', 'crosses_above', null, { set: ['period=50'], second: '200', tf: '1h', within: 7 })] }]],
  ['g6', 'asing beli 10 hari, institusi juga beli, dan harga lebih dari 5% di atas SMA 50', [['fnet', []], ['FL11', []]].map(([i, x]) => ({ c: [c(i, 'n1', 'above', 0, { set: [...x, 'window=10 days'] }), c('FL11', 'n1', 'above', 0, { set: ['who=Institutions', 'window=10 days'] }), c('I01', 'n1', 'above', 5, { set: ['period=50'] })] }))],
  ['g7', 'net buy broker YP di atas 5 miliar dalam seminggu, dan bullish flag yang breakout dalam 3 hari terakhir', [{ c: [c('FL23', 'n1', 'above', 5, { set: ['who=One broker', 'window=5 days'], broker: 'YP' }), c('cp_bullish_flag', 's1', 'is', null, { pick: 'confirmed', within: 3 })] }]],
  // ten more, g6 again among them (the user 2026-12-28: "coba tanyakan lagi saja, saya kasih jatah maksimal 10 pertanyaan"): the same mechanisms in other words
  ['g8', 'broker AK, BK dan ZP semuanya beli saham apa saja dalam 5 hari terakhir', [{ c: ['AK', 'BK', 'ZP'].map(b => c('FL23', 'n1', 'above', 0, { set: ['who=One broker', 'window=5 days'], broker: b })) }, { c: ['AK', 'BK', 'ZP'].map(b => c('FL11', 'n1', 'above', 0, { set: ['who=One broker', 'window=5 days'], broker: b })) }]],
  ['g9', 'RSI 4 jam di bawah 40 dan MACD golden cross di harian', [{ c: [c('I13', 'n1', 'below', 40, { tf: '4h' }), c('I06', 'l1', 'crosses_above')] }]],
  ['g10', 'ritel jual bersih 10 hari, asing juga beli', [{ c: [c('FL11', 'n1', 'below', 0, { set: ['who=Retail', 'window=10 days'] }), c('fnet', 'n1', 'above', 0, { set: ['window=10 days'] })] }, { c: [c('FL11', 'n1', 'below', 0, { set: ['who=Retail', 'window=10 days'] }), c('FL11', 'n1', 'above', 0, { set: ['window=10 days'] })] }]],
  ['g11', 'saham likuid yang MACD-nya golden cross di 15 menit hari ini', [{ c: [c('I06', 'l1', 'crosses_above', null, { tf: '15m', within: 20 })], s: { value_from: 10 } }]],
  ['g12', 'saham yang puncak terakhirnya lebih rendah di 1 jam dalam seminggu ini, dan stochastic di atas 80', [{ c: [c('I61', 's2', 'is', null, { pick: 'lh', tf: '1h', within: 20 }), c('I15', 'n1', 'above', 80, { tf: '1h' })] }]],
  ['g13', 'saham bank yang RSI-nya 10 poin di bawah rata-rata saham bank', ['eye']],
  ['g14', 'double bottom yang breakout minggu ini di 4 jam', [10, 11].map(within => ({ c: [c('cp_double_bottom', 's1', 'is', null, { pick: 'confirmed', tf: '4h', within })] }))],
  ['g15', 'trade flow pernah di atas 2 standar deviasi dalam 20 hari terakhir', [{ c: [c('FL58', 'n1', 'above', 2, { past: 'sd', within: 10 })] }]],
  ['g16', 'harga sempat di bawah SMA 50 dalam 10 hari terakhir tapi sekarang 3% di atasnya', [{ c: [c('I01', 'l1', 'below', null, { set: ['period=50'], within: 10 }), c('I01', 'n1', 'above', 3, { set: ['period=50'] })] }, { c: [c('I01', 'n1', 'below', 0, { set: ['period=50'], within: 10 }), c('I01', 'n1', 'above', 3, { set: ['period=50'] })] }]],
  // a distance from what a figure is compared with (UD986), g13 again among them; the last one may not be asked as a share
  ['g17', 'saham bank yang RSI-nya 10 poin di bawah rata-rata saham bank', [{ c: [c('I13', 'n1', 'below', null, { average_of: 'industry:Banks', by: '10' })], s: { industries: ['Banks'] } }]],
  ['g18', 'saham yang volumenya hari ini 2x rata-rata sektornya', [{ c: [c('vol_ratio', 'n1', 'above', null, { average_of: 'own sector', by: '2x' })] }]],
  ['g19', 'RSI-nya minimal 5 poin lebih tinggi dari BBCA', [{ c: [c('I13', 'n1', 'above', null, { value_of: 'BBCA', by: '5' })] }]],
  ['g20', 'trade flow 5 hari yang 20 poin di atas rata-ratanya sendiri', [{ c: [c('FL58', 'n1', 'above', null, { past: 'average', by: '20', set: ['window=5 days'] })] }]],
  ['g21', 'net buy asing 5 hari 2x lipat rata-rata semua saham', ['eye']],
  // whose clients, of a type of broker or of one, and several brokers as one (UD988, ERRORS M1559: "sektornyg paling banyak masuk oleh asing dan institutional heavy" was read as the institutions alone)
  ['g22', 'saham yang paling banyak dibeli asing lewat broker institusi 5 hari terakhir', [{ c: [], r: { ...c('FL56', 'n1', 'above', 0, { set: ['clients=Foreign clients', 'window=5 days', 'board=Regular market'] }), order: 'highest', count: 10 } }]],
  ['g23', 'asing di broker AK beli saham apa aja 10 hari terakhir', [{ c: [c('FL23', 'n1', 'above', 0, { set: ['who=One broker', 'clients=Foreign clients', 'window=10 days'], broker: 'AK' })] }]],
  ['g24', 'gabungan AK, BK dan RX net beli di atas 50 miliar dalam 20 hari', [{ c: [c('FL23', 'n1', 'above', 50, { set: ['who=One broker', 'window=20 days'], broker: 'AK+BK+RX' })] }]],
  ['g25', 'saham yang asing dan institusi sama-sama net beli 5 hari terakhir', [{ c: [c('fnet', 'n1', 'above', 0), c('FL56', 'n1', 'above', 0, { set: ['window=5 days'] })] }, { c: [c('fnet', 'n1', 'above', 0), c('FL11', 'n1', 'above', 0, { set: ['who=Institutions', 'window=5 days'] })] }]],
  ['g26', 'asing net jual 5 hari, tapi klien domestik di broker institusi malah beli', [{ c: [c('fnet', 'n1', 'below', 0), c('FL56', 'n1', 'above', 0, { set: ['clients=Domestic clients', 'window=5 days', 'board=Regular market'] })] }]],
];
