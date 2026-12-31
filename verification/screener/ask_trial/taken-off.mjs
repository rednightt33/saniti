/* What goes on from an answer by what stands in it (ERRORS M1813, M1815): the conversations the user showed on 2026-12-30: a chip taken off by its name on the page, an average price added to a list, a table to go by one of its columns. `before` as saidOf writes a
   screen, or a turn as the page sends it. */
const E = { v: null, v2: null, within: null, set: [], broker: null, second: null, pick: null, tf: 'daily', change: 0 };
const rsi = { ...E, i: 'I13', f: 'n1', op: 'outside', v: 30, v2: 70, set: ['period=14'] }, insti = { ...E, i: 'FL56', f: 'n1', op: 'above', v: 0, set: ['group=Institutions', 'window=5 days', 'clients=Foreign clients'] }, big = { t: [{ name: 'brokers', is: ['accumulation'] }] };
const first = ['saham dengan RSI extremes tapi di akummulasi bandar', { c: [rsi], ...big }], second = ['yang instituions broker dan foreign', { c: [rsi, insti], ...big }];
const uni = { only: [], sec: ['Healthcare'], ind: [], idx: [], grp: [], cap: [null, null], adv: null, price: null, radar: {}, radar_min: null }, top = ['BMHS', 'CARE', 'CHEK', 'DGNS', 'DKHH'];
const list = ['10 saham healthcare yang naik paling tinggi 5 hari', { c: [], s: { sectors: ['Healthcare'] }, r: { i: 'I17', f: 'n1', set: ['period=5'], broker: null, tf: 'daily', change: 0, order: 'highest', count: 10 } }], prices = { q: 'keluarkan average price broker domestic', top, ask: { conds: [], uni, logic: 'all', need: 1 }, table: { shape: 'figures', figures: [], averages: [{ who: 'Domestic', days: 10 }] } };
export const Q = [
  ['o1', 'remove filter big brokers', 'RSI and the net buying stay, the topic goes', [first, second]],
  ['o2', 'hapus filter RSI', 'the net buying and the topic stay', [first, second]],
  ['o4', 'yang instituions broker dan foreign', 'whose buying is meant: the brokers of institutions with foreign clients', [first]],
  ['o5', 'tammbah average price pricenya, broker domestic', 'the same stocks, avg_price of Domestic beside them', [list]],
  ['o6', 'yang harga latestnya terjauh dari avg buynya?', 'the same table by "farthest"', [prices]],
];
