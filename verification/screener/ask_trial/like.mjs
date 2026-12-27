/* One stock beside the others (EXEC.md UD934, UD935; the user, 27 December 2026): like another stock, when, in which filters, and about text that was selected. [id, question, right answers, earlier turns, text selected].
   A right answer is a word (questions.mjs), a screen, {stock: code}, {days: code, c: conditions} or {like: code, d: days ago, of: ids of figures it must hold}. Written before any answer was read, but for l1 to l4,
   asked once before the feature was there: four times "cannot". */
import { c } from './questions.mjs';
const cp = (k, pick = 'active', tf = 'daily') => c('cp_' + k, 's1', 'is', null, { pick, tf, within: 1 });
const freq = ref => c('FL32', 'n1', 'above', null, { value_of: ref }), only = (...xs) => ({ only: xs }), streak = n => c('FL26', 'n1', 'above', n), rsi = (op, v, x) => c('I13', 'n1', op, v, x), FLOW = ['FL58', 'FL59', 'FL60', 'FL62'];
export const Q = [
  ['l1', 'tolong berikan saya saham-saham yang trade flow-nya seperti ASII', [{ like: 'ASII', of: FLOW }]],
  ['l2', 'tolong berikan saya saham-saham yang frekuensi spike-nya seperti BBCA', [{ c: [freq('BBCA')] }]],
  ['l3', 'tolong berikan saya saham-saham yang sekarang frekuensi spike-nya seperti BBCA 2 hari lalu', [{ c: [freq('BBCA:2')] }]],
  ['l4', 'tolong identify kapan PWON mengalami frequency spike seperti BBCA hari ini', [{ days: 'PWON', c: [freq('BBCA')] }]],
  ['l5', 'kapan PWON mengalami frequency spike seperti BBCA 21 hari lalu', [{ days: 'PWON', c: [freq('BBCA:20')] }]],
  ['l6', 'WIIM muncul di filter mana saja yang menurut kamu menarik?', [{ stock: 'WIIM' }]],
  ['l7', 'WIM ini appear di filter mana saja yang menurut kamu menarik', ['ask', { stock: 'WIIM' }]],   // WIM is what Wismilak Inti Makmur is called by; the second was added on 27 December, after the beta had asked back
  ['l8', 'apa yang menarik dari PWON sekarang?', [{ stock: 'PWON' }]],
  ['l9', 'dari BBCA, BBRI, BMRI, TLKM, ASII mana yang di bawah MA50', [{ c: [c('I01', 'l1', 'below', null, { set: ['period=50'] })], s: only('BBCA', 'BBRI', 'BMRI', 'TLKM', 'ASII') }]],
  ['l10', 'ini muncul di filter mana saja?', [{ stock: 'PWON' }], [['asing beli 9 hari berturut-turut', { c: [streak(8)] }]], 'PWON PT Pakuwon Jati Tbk Properties & Real Estate 312 −0.64% +3.31% 9'],
  ['l11', 'mana yang asingnya beli 3 hari berturut-turut?', [{ c: [streak(2)], s: only('CTRA', 'KLBF', 'PWON') }], [['saham yang trade flow-nya seperti ASII', { c: [rsi('below', 50)] }]], 'CTRA PT Ciputra Development Tbk KLBF PT Kalbe Farma Tbk PWON PT Pakuwon Jati Tbk'],
  ['l12', 'ganti yang ini jadi 5 hari', [{ c: [rsi('below', 50), streak(4)] }], [['RSI di bawah 50 dan asing beli 3 hari berturut-turut', { c: [rsi('below', 50), streak(2)] }]], 'Net buying in a row (Foreign) 3+ days'],
  ['l13', 'saham yang arus asingnya mirip BBCA', [{ like: 'BBCA', of: ['FL11', 'FL26'] }]],
  ['l14', 'kapan terakhir RSI BBRI di bawah 30?', [{ days: 'BBRI', c: [rsi('below', 30)] }]],
  ['l15', 'saham yang RSI-nya lebih tinggi dari RSI BBCA', [{ c: [rsi('above', null, { value_of: 'BBCA' })] }]],
  ['l16', 'saham yang mirip BBCA', 'ask'],
  ['l17', 'tanggal berapa saja asing jual BBCA lebih dari 100 miliar dalam sehari?', [{ days: 'BBCA', c: [c('fnet', 'n1', 'below', -100, { set: ['window=1 day'] })] }]],
  ['l18', 'stocks whose momentum looks like TLKM on 21 December', [{ like: 'TLKM', d: 2, of: ['I13'] }]],
  ['l19', 'saham yang trade flow-nya mirip dia', [{ like: 'PWON', of: FLOW }], [['PWON muncul di filter mana?', { stock: 'PWON' }]]],
  ['l20', 'WIIM bakal naik nggak besok?', 'cannot'],
  // after the deploy of 27 December: the first was read there as the 10 nearest, in other words than l3
  // a stock chosen with @ (the user, 27 December: "Cari saham seperti @wiim dll")
  ['l28', 'cari saham yang trade flow-nya seperti @WIIM', [{ like: 'WIIM', of: FLOW }]],
  ['l29', '@PWON muncul di filter mana saja?', [{ stock: 'PWON' }]],
  ['l30', 'cari saham seperti @WIIM', 'ask'],
  ['l31', 'dari @BBCA @BBRI @BMRI mana yang RSI-nya di bawah @TLKM', [{ c: [rsi('below', null, { value_of: 'TLKM' })], s: only('BBCA', 'BBRI', 'BMRI') }]],
  // other names chosen with @ ("termasuk juga sektor industri dan lain-lain")
  ['l32', 'saham @BANKS yang RSI-nya di bawah 40', [{ c: [rsi('below', 40)], s: { industries: ['Banks'] } }]],
  ['l33', 'saham yang RSI-nya di bawah rata-rata @ENERGY', [{ c: [rsi('below', null, { average_of: 'sector:Energy' })] }, { c: [rsi('below', null, { average_of: 'sector:Energy' })], s: { sectors: ['Energy'] } }]],
  ['l34', '@Golden Cross di saham @LQ45', [{ c: [c('I01', 'l2', 'crosses_above', null, { set: ['period=50'], second: '200', within: 20 })], s: { indices: ['LQ45'] } }]],
  ['l35', 'saham @PROPERTIES & REAL ESTATE yang ada di @Foreign Buying Picks Up', [{ c: [], s: { sectors: ['Properties & Real Estate'], radar: [{ list: 'S2', level: 'Standard', days: '' }] } }]],
  ['l36', '@Bullish Flag di 4 jam untuk saham @ISSI', [{ c: [cp('bullish_flag', 'active', '4h')], s: { indices: ['ISSI'] } }]],
  ['l37', 'saham @COAL yang dibeli @YP 3 hari berturut-turut', [{ c: [c('FL26', 'n1', 'above', 2, { broker: 'YP', set: ['who=One broker'] })], s: { industries: ['Coal'] } }]],
  ['l39', 'pola @Hammer hari ini di saham @ISSI', [1, null].map(w => ({ c: [c('hammer', 's1', 'is', null, { within: w })], s: { indices: ['ISSI'] } }))],
  ['l38', 'saham @BANKS yang @Relative Strength Index di bawah 40', [{ c: [rsi('below', 40)], s: { industries: ['Banks'] } }]],
  ['l26', 'PWN muncul di filter mana saja?', 'ask'],
  ['l27', 'BCA muncul di filter mana saja?', [{ stock: 'BBCA' }]],
  ['l21', 'saham yang frekuensi spike-nya seperti BBCA 2 hari lalu', [{ c: [freq('BBCA:2')] }]],
  ['l22', 'saham yang RSI-nya seperti RSI BMRI', [{ c: [rsi('above', null, { value_of: 'BMRI' })] }, { like: 'BMRI', of: ['I13'] }]],
  ['l23', 'saham yang volumenya melonjak seperti ANTM tanggal 21 Desember', ['vol_ratio', 'I37'].map(i => ({ c: [c(i, 'n1', 'above', null, { value_of: 'ANTM:2' })] }))],
  ['l24', 'asing belinya beruntun seperti BBCA', [{ c: [c('FL26', 'n1', 'above', null, { value_of: 'BBCA' })] }]],
  ['l25', '5 saham yang RSI-nya paling dekat dengan RSI BBCA', [{ like: 'BBCA', of: ['I13'] }]],
];
