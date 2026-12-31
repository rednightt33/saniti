/* Twelve questions written by the three reviewers of the model's context (EXEC UD1082, 30 December 2026), the first four of each, with what each called the right reading before any was asked: [id, the question, the right reading]. Asked twice of the rules before the context and twice of
   those with it. None of their wordings stands in the text. */
const X = [
  ['t1', 'lokal nambah bersih lebih dari 20 miliar 5 hari ini, saham apa aja?', 'screen: fnet below -20 over 5 days, no within. Wrong: FL11 Domestic above 20, which is a percent'],
  ['t2', 'saham yang 10 hari belakangan dikoleksi BK dan juga YP, tapi cuma duit luar negerinya', 'screen: FL23 (or FL11) of BK and of YP above 0, each clients=Foreign, 10 days. Wrong: a third buyer; within 10; BK+YP'],
  ['t3', 'nasabah broker ritel lagi pada rugi di saham mana?', 'cannot: profit and loss of a type of broker is not there. Wrong: FL56, or pnl_held of all brokers'],
  ['t4', 'candle sejam RSI di bawah 35, padahal asing buang barang dalam 5 hari terakhir', 'screen: I13 below 35 on 1h; fnet below 0 over 5 days, daily, no within'],
  ['w1', 'yg lagi diserok UBS tapi dilepas Mirae, sepuluh hari ini', 'screen: FL23 (or FL11) of AK above 0 and of YP below 0, 10 days'],
  ['w2', 'BRPT 20 hari ini yang nadahin orang kecil apa institusi?', 'table of BRPT alone: by investor with fnet of 20 days, or FL56 of retail and of institutions, or FL34, 20 days'],
  ['w3', 'nasabah luar negeri di Maybank belanja apa aja sepekan terakhir', 'screen: ZP, clients=Foreign, 5 days, ranked highest or above 0'],
  ['w4', 'kalau belanjaan CC, NI sama OD dijumlah, paling gede di saham apa 20 hari ini', 'screen: rank FL23 highest of CC+NI+OD as one, 20 days'],
  ['g1', 'harganya udah nambah 15% lebih dalam 3 bulan terakhir, mana aja?', 'screen: I17 above 15 with period 63 (or dates of three months), no within'],
  ['g2', 'tgl 10 desember kemarin, 5 saham yang jatuhnya paling dalem apa aja?', 'screen: as_of 2026-12-10, no condition, rank chg_1d_pct lowest 5'],
  ['g3', 'yang masih di atas MA100 tapi jaraknya paling banter 3%', 'screen: I01 between 0 and 3 with period 100'],
  ['g4', 'stochastic 4 jam baru nembus 20 ke atas, tapi RSI hariannya belum sampai 60', 'screen: I15 crosses above 20 on 4h, I13 below 60 on daily'],
];
export const Q = ['a', 'b'].flatMap(k => X.map(([id, ...x]) => [id + k, ...x]));
