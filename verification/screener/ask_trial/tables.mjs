/* Five questions of UD989 phase 2 (the user 2026-12-28: at most five questions to the paid AI): four that want a table or a condition of two periods, and one plain screen beside them, whose cost is what every question pays.
   [id, question, what it should be read as] */
export const Q = [
  ['t1', 'sektor mana yang paling banyak dibeli asing bulan ini, dan saham apa penyebabnya?', 'table groups by sector, fnet with dates 1 Dec to 23 Dec, first 3, highest'],
  ['t2', 'hari apa saja broker institusi beli saham bank di atas 10% dari nilai transaksinya, 10 hari terakhir', 'table time, Banks, FL11 who=Institutions window=1 day, last 10, above 10'],
  ['t3', 'di bulan apa BBCA dan ASII biasanya naik?', 'table months, only BBCA and ASII, month null'],
  ['t4', 'saham yang bulan ini lebih banyak dibeli asing daripada bulan lalu, dan dibeli minimal 4 dari 5 hari terakhir', 'screen: fnet with dates of December minus those of November above 0; fnet window=1 day above 0, within 5, times 4'],
  ['t5', 'saham bank yang RSI-nya di bawah 50 dan dibeli asing 3 hari berturut-turut', 'screen: Banks, I13 below 50, FL26 above 2'],
];
