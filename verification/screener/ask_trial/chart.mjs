/* Questions asked over the chart of one stock, as the Terminal's chat sends them (EXEC UD1034): the stock in front, its candles, the days picked on it. [id, the question, what a right answer is, the turns before, the text selected, the
   question it goes on from, the chart]. Read by eye: kind, stock, and what is read. */
const chart = (t, tf = 'daily', from, to) => ({ t, tf, ...(from ? { from, to } : {}) });
export const Q = [
  ['h1', 'siapa broker yang paling banyak akumulasi di sini?', 'stock INDY, part brokers, over the days picked', undefined, '', undefined, chart('INDY', 'daily', '2026-07-29', '2026-08-28')],
  ['h2', 'gambar support sama resistance terdekat dong', 'stock BBCA, part levels, 1h', undefined, '', undefined, chart('BBCA', '1h')],
  ['h3', 'tandai hari ketika net ratio di atas 10% tapi harganya turun', 'days INDY: FL58 above 10 and the price change of the day below 0', undefined, '', undefined, chart('INDY')],
  ['h4', 'tandai kapan golden cross MA20 sama MA50', 'days INDY: I01 l2 crosses above, 20 over 50', undefined, '', undefined, chart('INDY')],
  ['h5', 'asing lagi beli nggak?', 'INDY, not ADRO of the answer above', [{ q: 'ADRO support di berapa?', stock: 'ADRO' }], '', undefined, chart('INDY')],
];
