/* Questions about Sector Analysis's figures in the Screener (UD943 stage 2, the user 27 December 2026: "Maksudnya lanjut ke sektor analisis."). The form is questions.mjs'. Written before any answer was read. The last ones are of what
   stands beside them: a sector that is only named, the stock against IHSG, the average of a sector. */
import { c } from './questions.mjs';
const by = (group, period) => ({ set: [...(group ? [`group=${group}`] : []), ...(period ? [`period=${period}`] : [])] }), gain = (op, v, x = by(), f = 'n1') => c('sec_gain', f, op, v, x), rank = (op, v, x = by(), f = 'n1') => c('sec_rank', f, op, v, x);
const is = (pick, x = by()) => c('sec_map', 's1', 'is', null, { ...x, pick, within: 1 }), came = (pick, w, x = by()) => c('sec_map', 's2', 'is', null, { ...x, pick, within: w }), wide = (op, v, x = {}) => c('sec_breadth', 'n1', op, v, x), vs = (op, v, x = by()) => c('vs_sector', 'n1', op, v, x), rsi = (op, v) => c('I13', 'n1', op, v);
const r = (i, f, order, x = by(), count = 10) => ({ c: [], r: { i, f, set: [], broker: null, tf: 'daily', change: 0, order, count, ...x } }), W = f => [1, 2, 3, 5].map(f), weak = [['saham RSI rendah di sektor yang menguat', { c: [rsi('below', 40), gain('above', 0)] }]];
export const Q = [
  ['s1', 'saham RSI di bawah 40 di sektor yang lebih kuat dari IHSG', [{ c: [rsi('below', 40), gain('above', 0)] }]],
  ['s2', 'saham dari 3 sektor terkuat sebulan terakhir', [{ c: [rank('below', 4)] }]],
  ['s3', 'saham di sektor yang lagi Leading', [{ c: [is('Leading')] }]],
  ['s4', 'sektor yang baru masuk Improving', W(w => ({ c: [came('Improving', w)] }))],
  ['s5', 'saham yang lebih kuat dari sektornya dalam 3 bulan', [{ c: [vs('above', 0, by('', '3 months'))] }]],
  ['s6', 'saham yang kalah dari industrinya lebih dari 10 poin sebulan ini', [{ c: [vs('below', -10, by('Industry'))] }]],
  ['s7', 'sektor yang lebih dari 50% sahamnya di atas EMA 50', [{ c: [wide('above', 50)] }]],
  ['s8', 'saham golden cross yang sektornya improving', [...[1, 2, 3, 5].flatMap(w => [{ c: [c('I01', 'l2', 'crosses_above', null, { set: ['period=50'], second: '200', within: w }), is('Improving')] }, { c: [c('macross', 's1', 'is', null, { set: ['pair=50 and 200'], within: w }), is('Improving')] }])]],
  ['s9', 'saham likuid di industri paling kuat minggu ini', [{ c: [rank('below', 2, by('Industry', '1 week'))], s: { value_from: 10 } }, { c: [rank('below', 4, by('Industry', '1 week'))], s: { value_from: 10 } }, { c: [rank('below', 6, by('Industry', '1 week'))], s: { value_from: 10 } }, { ...r('sec_rank', 'n1', 'lowest', by('Industry', '1 week')), s: { value_from: 10 } }, { ...r('sec_gain', 'n1', 'highest', by('Industry', '1 week')), s: { value_from: 10 } }]],
  ['s10', 'sektor apa yang paling kuat sekarang?', [1, 3, 5].map(n => ({ c: [rank('below', n + 1)] })).concat([1, 3, 5].map(n => ({ c: [rank('below', n + 1, by('', '1 week'))] })), [r('sec_rank', 'n1', 'lowest'), r('sec_gain', 'n1', 'highest'), r('sec_rank', 'n2', 'highest')])],
  ['s11', 'saham di sektor yang rating-nya di atas 80', [{ c: [rank('above', 80, by(), 'n2')] }]],
  ['s12', 'sektornya turun lebih dari 5% dalam sebulan', [{ c: [gain('below', -5, by(), 'n2')] }]],
  ['s13', 'saham yang peringkat sektornya naik dibanding 5 hari lalu', [{ c: [rank('below', 0, { change: 5 })] }, { c: [rank('above', 0, { change: 5 }, 'n2')] }]],
  ['s14', 'breakout 52 minggu dan sektornya mengalahkan IHSG tahun ini', [1, 2, 3, 5].map(w => ({ c: [c('breakout', 's1', 'is', null, { set: ['period=1 year'], within: w }), gain('above', 0, by('', 'This year'))] }))],
  ['s15', 'saham yang sektornya lagging tapi asing beli 3 hari berturut-turut', [{ c: [is('Lagging'), c('FL26', 'n1', 'above', 2)] }]],
  ['s16', 'momentum sektornya di atas 101', [{ c: [c('sec_map', 'n2', 'above', 101)] }]],
  ['s17', 'saham yang industrinya baru pindah ke Leading minggu ini', [{ c: [came('Leading', 5, by('Industry'))] }]],
  ['s18', 'kalau industrinya?', [{ c: [rsi('below', 40), gain('above', 0, by('Industry'))] }], weak],
  ['s19', 'kalau 3 bulan?', [{ c: [rsi('below', 40), gain('above', 0, by('', '3 months'))] }], weak],
  ['s20', 'stocks beating their own sector by more than 10 points this month', [{ c: [vs('above', 10)] }]],
  ['s21', 'kapan sektor ADRO mulai lebih kuat dari IHSG?', [...[1, 5, 10, 20].map(within => ({ days: 'ADRO', c: [gain('crosses_above', 0, { within })] })), { days: 'ADRO', c: [gain('above', 0)] }, ...['1 week', '3 months'].map(p => ({ days: 'ADRO', c: [gain('above', 0, by('', p))] }))]],
  ['s22', 'saham yang sahamnya naik tapi mayoritas sektornya merah hari ini', [{ c: [c('chg_1d_pct', 'n1', 'above', 0), c('sec_up', 'n1', 'below', 50)] }]],
  ['s23', 'sektor yang relative strength-nya di atas rata-rata dan momentumnya naik', [{ c: [is('Leading')] }, { c: [c('sec_map', 'n1', 'above', 100), c('sec_map', 'n2', 'above', 100)] }]],
  // beside them
  ['s24', 'saham energi yang RSI-nya di bawah 40', [{ c: [rsi('below', 40)], s: { sectors: ['Energy'] } }]],
  ['s25', 'saham yang lebih kuat dari IHSG 3 bulan terakhir', [{ c: [c('rs', 'n1', 'above', 0)] }]],
  ['s26', 'RSI di atas rata-rata sektornya', [{ c: [c('I13', 'n1', 'above', null, { average_of: 'own sector' })] }]],
  ['s27', 'saham bank yang di atas MA50', [{ c: [c('I01', 'l1', 'above', null, { set: ['period=50'] })], s: { industries: ['Banks'] } }]],
  ['s28', 'top 10 kenaikan sebulan di sektor teknologi', [{ ...r('I17', 'n1', 'highest', { set: ['period=21'] }), s: { sectors: ['Technology'] } }]],
];
