/* Questions shaped like a query (EXEC UD1106): kinds of one's own (CASE), two counts side by side, a limit on a group's figure (HAVING), two groupings, brackets inside brackets; each as a person types it, none with the words of the form. */
export const Q = [
  ['s1', 'kelompokkan saham LQ45: RSI di bawah 40 oversold, di atas 60 overbought, sisanya normal', 'by case: Oversold, Overbought (and Normal, or the rest)'],
  ['s2', 'tiap sektor ada berapa saham yang RSI-nya di bawah 40 dan berapa yang di atas 60?', 'by sector: two kinds counted side by side'],
  ['s3', 'sektor mana yang rata-rata RSI-nya di bawah 42 dan sahamnya minimal 10?', 'by sector: I13 average below 42, stocks above 9'],
  ['s4', 'net beli asing 20 hari per sektor dan per ukuran perusahaan', 'by sector and size: fnet window=20 days'],
  ['s5', 'cari saham yang (RSI di bawah 45 dan asing lagi beli, atau baru breakout) dan hari ini naik', 'where ((1 and 2) or 3) and 4, or the same written out'],
];
