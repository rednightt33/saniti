/* Questions as people type them, without @, with slips of the hand (the user, 27 December 2026: "add itu tidak wajib kan untuk bisa ngescreen? Misal cari saham bang, infra / ai bisa detect? yang typo2 gitu"). [id, question, right answers],
   written before any answer was read. The first, the user's own, is two groups of stocks at once: banks (an industry) and infrastructures (a sector). */
import { c } from './questions.mjs';
const rsi = (op, v, x) => c('I13', 'n1', op, v, x), sma = n => c('I01', 'l1', 'above', null, { set: [`period=${n}`] }), streak = (op, n) => c('FL26', 'n1', op, n), cp = (k, pick = 'active', tf = 'daily') => c('cp_' + k, 's1', 'is', null, { pick, tf, within: 1 }), ev = (i, w, x = {}) => c(i, 's1', 'is', null, { within: w, ...x }), W = f => [1, 2, 3, 5].map(f);
const one = (b, op = 'above', w = '5 days') => ['FL23', 'FL11'].map(i => c(i, 'n1', op, 0, { set: ['who=One broker', `window=${w}`], broker: b })), asing = (op = 'above', w = '5 days') => [c('fnet', 'n1', op, 0, { set: [`window=${w}`] }), c('FL11', 'n1', op, 0, { set: [`window=${w}`] })], each = (...xs) => xs.reduce((a, b) => a.flatMap(x => b.map(y => [...x, y])), [[]]);
export const BOTH = { sectors: ['Infrastructures'], industries: ['Banks'] };
export const Q = [
  ['y1', 'cari saham bang, infra', [{ c: [], s: BOTH }]],
  ['y2', 'saham bank dan infrastruktur yang rsi di bawah 40', [{ c: [rsi('below', 40)], s: BOTH }]],
  ['y3', 'cari saham bang', [{ c: [], s: { industries: ['Banks'] } }]],
  ['y4', 'cari saham infra', [{ c: [], s: { sectors: ['Infrastructures'] } }]],
  ['y5', 'saham bnak yg rsi nya dibawah 40', [{ c: [rsi('below', 40)], s: { industries: ['Banks'] } }]],
  ['y6', 'saham sektor enrgi yg naik hri ini', [{ c: [c('chg_1d_pct', 'n1', 'above', 0)], s: { sectors: ['Energy'] } }]],
  ['y7', 'saham batubra yang asngnya beli 3 hri berturut2', [{ c: [streak('above', 2)], s: { industries: ['Coal'] } }]],
  ['y8', 'bulish flg di 4 jm', [{ c: [cp('bullish_flag', 'active', '4h')] }]],
  ['y9', 'saham lq54 yg oversod', [{ c: [rsi('below', 30)], s: { indices: ['LQ45'] } }]],
  ['y10', 'saham grup astr yg diatas ma50', [{ c: [sma(50)], s: { groups: ['ASTRA'] } }]],
  ['y11', 'pola hamer hari ini', [{ c: [ev('hammer', 1)] }]],
  ['y12', 'dobel botom harian yg sdh brekout', [{ c: [cp('double_bottom', 'confirmed')] }]],
  ['y13', 'bolinger squeze', [...W(w => ({ c: [ev('squeeze', w)] }))]],
  ['y14', 'WIIIM muncul di filter mana', ['ask', { stock: 'WIIM' }]],
  ['y15', 'saham trnsportasi diatas ma200', [{ c: [sma(200)], s: { sectors: ['Transportation & Logistic'] } }]],
  ['y16', 'asng jualan 4 hri berturut turut', [{ c: [streak('below', -3)] }]],
  ['y17', 'saham propeti sama teknolgi yg rsi dibawah 50', [{ c: [rsi('below', 50)], s: { sectors: ['Properties & Real Estate', 'Technology'] } }]],
  ['y18', 'rsi dibwah rata2 saham bnk', [{ c: [rsi('below', null, { average_of: 'industry:Banks' })] }, { c: [rsi('below', null, { average_of: 'industry:Banks' })], s: { industries: ['Banks'] } }]],
  ['y19', 'saham mirp BBAC trade flow nya', ['ask', { like: 'BBCA', of: ['FL58', 'FL59', 'FL60', 'FL62'] }]],
  ['y20', 'cri 10 saham net buy asng terbsar mnggu ini', ['fnet', 'FL11'].map(i => ({ c: [], r: { i, f: 'n1', set: ['window=5 days'], broker: null, tf: 'daily', change: 0, order: 'highest', count: 10 } }))],
  ['y21', 'saham batu bara dan bank yang di atas ma50', [{ c: [sma(50)], s: { industries: ['Coal', 'Banks'] } }]],
  ['y22', 'saham lq45 dan grup astra yang rsi di bawah 50', [{ c: [rsi('below', 50)], s: { indices: ['LQ45'], groups: ['ASTRA'] } }]],
  // brokers by their names, and foreigners beside them ("broker lain misalkan yp, mandiri, asing"): Mandiri is a broker (CC) here, not the stock BMRI
  ['y23', 'saham yg dibeli yp, mandiri, asing', each(one('YP'), one('CC'), asing()).map(x => ({ c: x }))],
  ['y24', 'broker mandri akumulasi seminggu ini', one('CC').map(x => ({ c: [x] }))],
  ['y25', 'yg dibeli mirae aset 5 hri terakhr', one('YP').map(x => ({ c: [x] }))],
  ['y26', 'dibeli asing tpi dijual yp', each(asing(), one('YP', 'below')).map(x => ({ c: x }))],
  ['y27', 'saham bank yg dibeli mandiri sekuritas', one('CC').map(x => ({ c: [x], s: { industries: ['Banks'] } }))],
  ['y28', 'indopremier beli 3 hri berturut2', [{ c: [c('FL26', 'n1', 'above', 2, { set: ['who=One broker'], broker: 'PD' })] }]],
];
