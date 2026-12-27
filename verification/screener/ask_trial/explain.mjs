/* Questions about what something means (UD939; the user, 27 December 2026: "jelaskan maksudnya apa % net buying"). [id, question, what must be explained: one of these lists of ids, or the kind of another answer, earlier turns], written
   before any answer was read. The trial prints the explanations too: they are read by eye, their numbers are checked by the service itself. */
import { c } from './questions.mjs';
const rx = [['Saham yang net buy oleh @RX selama 5 hari', { c: [c('FL11', 'n1', 'above', 0, { set: ['who=One broker', 'window=5 days'], broker: 'RX' })] }]], rsi = [['RSI di bawah 40', { c: [c('I13', 'n1', 'below', 40)] }]], heavy = [['bank di radar heavy', { c: [], s: { industries: ['Banks'], radar: [{ list: 'S1', level: 'Standard', days: '' }] } }]];
export const Q = [
  ['e1', 'jelaskan maksudnya apa % net buying', [['FL11']], rx], ['e2', 'jelaskan mas, apa maksud persentase net buying', [['FL11']], rx], ['e3', 'artinya 53% itu apa?', [['FL11']], rx], ['e4', 'apa itu RSI?', [['I13']]], ['e5', 'maksudnya oversold apa sih', [['I13']], rsi],
  ['e6', 'jelasin MACD dong', [['I22'], ['I23'], 'MACD']], ['e7', 'heavy foreign buying di radar itu apa', [['S1']], heavy], ['e8', 'RX itu broker apa?', [['RX']], rx], ['e9', 'apa bedanya RSI dan MFI', [['I13', 'MFI'], 'two']], ['e10', 'pola hammer itu apa', [['hammer']]],
  ['e11', '@Near Bandar Average Price itu apa', [['bavg']]], ['e12', 'what does net buying in a row mean?', [['FL26']]], ['e13', 'likuid maksudnya apa', [['adv20_idr']]], ['e14', 'cara baca VWAP gimana', 'VWAP'], ['e15', 'bullish flag itu apa', [['cp_bullish_flag']]],
  // the Broker P&L page's figures (UD943)
  ['e22', 'apa itu nearest losing cost', [['pnl_near']]], ['e23', 'jelaskan maksudnya broker rugi %', [['pnl_sides']], [['saham yang mayoritas brokernya sedang rugi', { c: [c('pnl_sides', 'n1', 'above', 50)] }]]],
  // not to be explained here
  ['e16', 'apa itu P/E?', 'cannot'], ['e17', 'SIDO bagus dibeli nggak?', 'cannot', rx], ['e18', 'apa itu right issue', 'cannot'],
  // a search, not a question of meaning
  ['e19', 'saham yang RSI-nya di bawah 30', 'screen', rx], ['e20', 'yang net buying-nya di atas 20%', 'screen', rx], ['e21', 'WIIM muncul di filter mana saja', 'stock'],
];
