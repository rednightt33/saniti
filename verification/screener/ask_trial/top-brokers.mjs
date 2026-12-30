/* The brokers of each stock by name (ERRORS M1816, EXEC UD1089): the user's own words of 2026-12-30 under a list, and the same asked in other ways; the last one is of the stocks added up, which is another table. */
const list = ['10 saham healthcare yang naik paling tinggi 5 hari', { c: [], s: { sectors: ['Healthcare'] }, r: { i: 'I17', f: 'n1', set: ['period=5'], broker: null, tf: 'daily', change: 0, order: 'highest', count: 10 } }];
export const Q = [
  ['t1', 'Coba sekarang keluarin Top 3 broker loadersnya untuk setiap ticker, invetor type domestic', 'top_brokers beside the same stocks, clients Domestic', [list]],
  ['t2', 'saham bank, siapa 3 broker yang paling banyak jual di masing-masing saham sebulan terakhir?', 'top_brokers, sellers, 20 days, the banks'],
  ['t3', 'who are the top 3 foreign buyers by broker in BBCA, BBRI and BMRI this week?', 'top_brokers, clients Foreign, three stocks'],
  ['t4', 'broker mana yang paling banyak beli saham bank 5 hari ini?', 'groups by broker: the stocks added up'],
];
