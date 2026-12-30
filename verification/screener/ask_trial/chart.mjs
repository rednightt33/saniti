const shown = [{ id: 'I13', params: { length: 14 } }, { id: 'FL58', params: { window: 1 } }];
/* Questions asked over the chart of one stock, as the Terminal's chat sends them (EXEC UD1034): the stock in front, its candles, the days picked on it. [id, the question, what a right answer is, the turns before, the text selected, the
   question it goes on from, the chart]. Read by eye: kind, stock, and what is read. */
const chart = (t, tf = 'daily', from, to) => ({ t, tf, ...(from ? { from, to } : {}), shown });
const coin = (name, tf = '1h') => ({ t: `CRYPTO:${name}`, tf, name, pair: `${name}USDT`, contract: true, spot: true, shown: [{ id: 'DV05', params: {} }] });
export const Q = [
  ['h1', 'siapa broker yang paling banyak akumulasi di sini?', 'stock INDY, part brokers, over the days picked', undefined, '', undefined, chart('INDY', 'daily', '2026-07-29', '2026-08-28')],
  ['h2', 'gambar support sama resistance terdekat dong', 'stock BBCA, part levels, 1h', undefined, '', undefined, chart('BBCA', '1h')],
  ['h3', 'tandai hari ketika net ratio di atas 10% tapi harganya turun', 'days INDY: FL58 above 10 and the price change of the day below 0', undefined, '', undefined, chart('INDY')],
  ['h4', 'tandai kapan golden cross MA20 sama MA50', 'days INDY: I01 l2 crosses above, 20 over 50', undefined, '', undefined, chart('INDY')],
  ['h5', 'asing lagi beli nggak?', 'INDY, not ADRO of the answer above', [{ q: 'ADRO support di berapa?', stock: 'ADRO' }], '', undefined, chart('INDY')],
  ['h6', 'cari kondisi serupa seperti ini', 'days INDY, alike 26 Oct to 6 Nov', undefined, '', undefined, chart('INDY', 'daily', '2026-10-26', '2026-11-06')],
  ['h7', 'saham lain yang sekarang mirip kayak gini apa aja?', 'screen, like INDY over 26 Oct to 6 Nov, by RSI 14 and the net ratio of 1 day', undefined, '', undefined, chart('INDY', 'daily', '2026-10-26', '2026-11-06')],
  // stage 2: what the chart works out itself
  ['h8', 'kenapa INDY naik turun tajam banget sih?', 'stock INDY, part why, over 4x: its big days', undefined, '', undefined, chart('INDY')],
  ['h9', 'kapan AZ akumulasi, di harga berapa?', 'stock INDY, part brokers, over AZ: its trail', undefined, '', undefined, chart('INDY')],
  ['h10', 'kalo net ratio di atas 10% tapi harganya turun, 5 hari kemudian biasanya gimana?', 'test INDY, held 5: FL58 of 1 day above 10 and the price change of the day below 0', undefined, '', undefined, chart('INDY')],
  ['h11', 'kalau target 10% stop 5%?', 'the same, target 10 and stop 5', undefined, '', 'h10', chart('INDY')],
  ['h12', 'tandai hari RSI 10 di bawah 30', 'days INDY: I13 of period 10, exactly, below 30', undefined, '', undefined, chart('INDY')],
  ['h13', 'kalau RSI 10 di bawah 30, 10 hari kemudian biasanya naik nggak?', 'test INDY, held 10: I13 of period 10 below 30; stocks.without empty (it was refused there once, on 2026-12-30)', undefined, '', undefined, chart('INDY')],
  // over the chart of a coin (stage 3a, EXEC UD1045): its futures' figures are written by the names told before the question
  ['k1', 'tandai saat long dilikuidasi jauh di atas biasanya', 'days BTC: DV05.long against its own past (percentile 95, or 2 sd), or its event of unusually many', undefined, '', undefined, coin('BTC')],
  ['k2', 'kalau open interest turun lebih dari 3% tapi harganya naik, 24 jam kemudian biasanya gimana?', 'test BTC, held 24: DV03.change below -3 and the price change above 0', undefined, '', undefined, coin('BTC')],
  ['k3', 'kalau target 3% stop 2%?', 'the same conditions, target 3 and stop 2, held 20', undefined, '', 'k2', coin('BTC')],
  ['k4', 'funding sama long short ratio-nya sekarang gimana, lagi tinggi nggak?', 'table figures, now: DV04.rate and DV08.ls', undefined, '', undefined, coin('ETH')],
  ['k5', 'kenapa SOL turun tajam semalam?', 'stock SOL, part why, over 4x', undefined, '', undefined, coin('SOL', '15m')],
];
