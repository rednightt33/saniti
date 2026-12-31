/* What an answer is changed into, and the one table (EXEC UD1092). f1: the user's own conversation of 2026-12-30, which found no answer (ERRORS M1821); the others are asked of the table in the words of a trader, f3 of what f2 gave. */
const type = (window, op) => ({ i: 'FL56', f: 'n1', op, v: 0, set: ['group=Institutions', `window=${window} days`] });
export const Q = [
  ['f1', 'dan net buy 5Dnya lebih besar dari net sell 20D', 'one condition more, of the two told by size; the list stays', [['yang dijual oleh insti net 20D tapi net buy 5D', { c: [type(20, 'below'), type(5, 'above')] }]]],
  ['f2', 'bank mana yang paling lama di atas MA50 tahun ini?', 'a row for each bank: the longest stretch above SMA 50 since January'],
  ['f3', 'tambah kolom RSI dan net asing 20 hari', 'the same table with two columns more', undefined, undefined, 'f2'],
  ['f4', 'asing lewat broker mana yang paling sering beli BBCA 3 bulan ini?', 'a row for each broker of BBCA: days its foreign clients bought'],
  ['f5', 'sektor mana yang paling sering naik saat IHSG turun tahun ini?', 'a row for each sector: the share of the days IHSG fell on which its stocks rose'],
];
