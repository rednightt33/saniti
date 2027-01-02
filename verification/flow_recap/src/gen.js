/* Made-up stocks, brokers and days for the mockup of "Flow recap" (EXEC UD1184), and the rules its figures follow. No figure here is of the market: every price, trade and broker position is drawn from a seed. Node (the offline Terminal's
   rows) and the browser (the mockup) read this one file, so one stock has the same figures on every screen.
   The rules are the ones the build is to follow. Trade flow is the Terminal's FL58 by its own code (rules.ts). Money flow is the Terminal's FL34: over 20 days the net buying of the institutional brokers less that of the retail ones, in % of the value traded; its band the average of the 120 days before, one standard deviation each way. */
(g => {
  const N = 300, W = 20, BAND = 120, LOT = 100, TAU = 2 * Math.PI;
  /* code, name, type (I institutional, R retail, M mixed), share of foreign clients, share of the trading */
  const BROKERS = [['BK', 'J.P. Morgan', 'I', .92, .07], ['AK', 'UBS', 'I', .95, .08], ['KZ', 'CLSA', 'I', .94, .05], ['RX', 'Macquarie', 'I', .9, .05], ['ZP', 'Maybank', 'I', .35, .05], ['YU', 'CGS International', 'R', .55, .08], ['YP', 'Mirae Asset', 'R', .08, .12], ['XL', 'Stockbit', 'R', .01, .11],
    ['PD', 'Indo Premier', 'R', .03, .08], ['CC', 'Mandiri', 'M', .15, .1], ['NI', 'BNI', 'M', .05, .06], ['SQ', 'BCA', 'M', .1, .06], ['LG', 'Trimegah', 'M', .2, .05], ['OD', 'BRI Danareksa', 'M', .05, .04]];
  const STOCKS = `BBCA|Bank Central Asia|Financials|6200|620
BBRI|Bank Rakyat Indonesia|Financials|3900|540
BMRI|Bank Mandiri|Financials|4700|480
BBNI|Bank Negara Indonesia|Financials|4300|190
BRIS|Bank Syariah Indonesia|Financials|2500|95
BBTN|Bank Tabungan Negara|Financials|1250|46
ARTO|Bank Jago|Financials|2100|38
TLKM|Telkom Indonesia|Infrastructures|2900|310
ISAT|Indosat|Infrastructures|2200|52
EXCL|XLSmart Telecom|Infrastructures|2600|34
TOWR|Sarana Menara Nusantara|Infrastructures|620|28
JSMR|Jasa Marga|Infrastructures|4100|24
PGEO|Pertamina Geothermal|Infrastructures|1300|41
BREN|Barito Renewables|Infrastructures|7400|230
ASII|Astra International|Industrials|5300|205
UNTR|United Tractors|Industrials|25400|88
AMMN|Amman Mineral|Basic Materials|7600|150
ANTM|Aneka Tambang|Basic Materials|2900|260
INCO|Vale Indonesia|Basic Materials|3800|74
MDKA|Merdeka Copper Gold|Basic Materials|2300|96
TINS|Timah|Basic Materials|1900|62
BRMS|Bumi Resources Minerals|Basic Materials|780|170
TPIA|Chandra Asri Pacific|Basic Materials|7900|84
INTP|Indocement|Basic Materials|6500|16
SMGR|Semen Indonesia|Basic Materials|2600|25
ADRO|Alamtri Resources|Energy|1900|92
AADI|Adaro Andalan|Energy|7100|68
PTBA|Bukit Asam|Energy|2500|44
ITMG|Indo Tambangraya|Energy|22800|36
MEDC|Medco Energi|Energy|1300|78
PGAS|Perusahaan Gas Negara|Energy|1700|56
BUMI|Bumi Resources|Energy|240|330
RAJA|Rukun Raharja|Energy|3200|61
CUAN|Petrindo Jaya Kreasi|Energy|1700|115
ICBP|Indofood CBP|Consumer Non-Cyclicals|9600|48
INDF|Indofood Sukses Makmur|Consumer Non-Cyclicals|7500|43
UNVR|Unilever Indonesia|Consumer Non-Cyclicals|2100|57
AMRT|Sumber Alfaria Trijaya|Consumer Non-Cyclicals|2000|64
CPIN|Charoen Pokphand|Consumer Non-Cyclicals|4700|39
JPFA|Japfa Comfeed|Consumer Non-Cyclicals|2200|47
GGRM|Gudang Garam|Consumer Non-Cyclicals|14200|22
HMSP|H.M. Sampoerna|Consumer Non-Cyclicals|720|13
AALI|Astra Agro Lestari|Consumer Non-Cyclicals|7100|12
KLBF|Kalbe Farma|Healthcare|1300|42
SIDO|Sido Muncul|Healthcare|560|11
MIKA|Mitra Keluarga|Healthcare|2400|14
GOTO|GoTo Gojek Tokopedia|Technology|64|240
BUKA|Bukalapak.com|Technology|150|27
EMTK|Elang Mahkota Teknologi|Technology|1100|33
PWON|Pakuwon Jati|Properties & Real Estate|370|26
CTRA|Ciputra Development|Properties & Real Estate|900|29
BSDE|Bumi Serpong Damai|Properties & Real Estate|960|23
SMRA|Summarecon Agung|Properties & Real Estate|430|17
ACES|Aspirasi Hidup Indonesia|Consumer Cyclicals|480|19
MAPI|Mitra Adiperkasa|Consumer Cyclicals|1300|31
ERAA|Erajaya Swasembada|Consumer Cyclicals|420|15
SCMA|Surya Citra Media|Consumer Cyclicals|330|58
SMDR|Samudera Indonesia|Transportation & Logistic|350|6
TMAS|Temas|Transportation & Logistic|160|4
ASSA|Adi Sarana Armada|Transportation & Logistic|1100|7
DMAS|Puradelta Lestari|Properties & Real Estate|140|5
MYOR|Mayora Indah|Consumer Non-Cyclicals|2100|9
TAPG|Triputra Agro Persada|Consumer Non-Cyclicals|1700|8
WIIM|Wismilak Inti Makmur|Consumer Non-Cyclicals|1500|6`.split('\n').map(x => { const [t, name, sector, p, adv] = x.split('|'); return { t, name, sector, p:+p, adv:+adv * 1e9 } });
  const OFF = new Set(['2025-12-25', '2025-12-26', '2026-01-01', '2026-02-17', '2026-03-19', '2026-03-20', '2026-03-23', '2026-03-24', '2026-05-01', '2026-05-14', '2026-06-01', '2026-08-17']);
  const days = []; for (let t = Date.UTC(2026, 11, 23); days.length < N; t -= 864e5) { const d = new Date(t), s = d.toISOString().slice(0, 10); if (d.getUTCDay() % 6 && !OFF.has(s)) days.unshift(s) }
  const seedOf = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 };
  const rng = s => { let t = seedOf(s); return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296 } };
  const tick = p => { const s = p < 200 ? 1 : p < 500 ? 2 : p < 2000 ? 5 : p < 5000 ? 10 : 25; return Math.max(50, Math.round(p / s) * s) };
  const wave = (r, lo, hi) => { const P = lo + r() * (hi - lo), q = r() * TAU, P2 = P * (.4 + r() * .2), q2 = r() * TAU; return i => .8 * Math.sin(i / P * TAU + q) + .35 * Math.sin(i / P2 * TAU + q2) };
  function make(s) {
    const r = rng(`flow recap 3 ${s.t}`), flow = wave(r, 95, 210), size = .1 + r() * .22, lean = (r() - .5) * .08, own = BROKERS.map(() => wave(r, 70, 170)), amp = BROKERS.map(() => .012 + r() * .03), load = BROKERS.map(() => .5 + r());
    const o = [], h = [], l = [], c = [], v = [], T = [], d = []; let p = 1; const vol = s.p < 300 ? .017 : .0115;
    for (let i = 0; i < N; i++) { d.push(flow(i) * size + lean + (r() - .5) * .1); const a = p, q = a * (1 + d[i] * .02 + (r() - .5) * 2 * vol); o.push(a * (1 + (r() - .5) * .006)); c.push(q); h.push(Math.max(a, q) * (1 + r() * vol * .7)); l.push(Math.min(a, q) * (1 - r() * vol * .7)); p = q; T.push(s.adv * (.55 + r() * .8) * (1 + Math.abs(d[i]) * 1.4)) }
    const k = s.p / c[N - 1]; for (const x of [o, h, l, c]) x.forEach((y, i) => { x[i] = tick(y * k) }); for (let i = 0; i < N; i++) { h[i] = Math.max(h[i], o[i], c[i]); l[i] = Math.min(l[i], o[i], c[i]); v.push(Math.round(T[i] / c[i])) }
    /* what each broker bought and sold on a day, in lots and rupiah, its foreign clients apart */
    const B = BROKERS.map(() => ({ bv:new Float64Array(N), sv:new Float64Array(N), bl:new Float64Array(N), sl:new Float64Array(N), fb:new Float64Array(N), fs:new Float64Array(N), fbl:new Float64Array(N), fsl:new Float64Array(N) }));
    for (let i = 0; i < N; i++) { const side = { I:.6 * d[i], R:-.4 * d[i], M:-.2 * d[i] }, net = BROKERS.map((b, j) => amp[j] * own[j](i) * 1.15), mean = {}, sum = {}; BROKERS.forEach((b, j) => { const y = b[2]; (mean[y] ??= [0, 0]); mean[y][0] += net[j]; mean[y][1]++; sum[y] = (sum[y] ?? 0) + load[j] });
      BROKERS.forEach((b, j) => { const n = (net[j] - mean[b[2]][0] / mean[b[2]][1] + side[b[2]] * load[j] / sum[b[2]]) * T[i], gross = Math.max(b[4] * T[i] * (.7 + r() * .6), Math.abs(n) / 2 * 1.02), at = (h[i] + l[i] + c[i]) / 3, pb = at * (1 + (r() - .5) * .006), ps = at * (1 + (r() - .5) * .006), f = Math.min(1, Math.max(0, b[3] * (.92 + r() * .16))), x = B[j];
        x.bl[i] = Math.round((gross + n / 2) / pb / LOT); x.sl[i] = Math.round((gross - n / 2) / ps / LOT); x.bv[i] = Math.round(x.bl[i] * pb * LOT); x.sv[i] = Math.round(x.sl[i] * ps * LOT); x.fbl[i] = Math.round(x.bl[i] * f); x.fsl[i] = Math.round(x.sl[i] * f); x.fb[i] = Math.round(x.fbl[i] * pb * LOT); x.fs[i] = Math.round(x.fsl[i] * ps * LOT) }) }
    return { ...s, o, h, l, c, v, B, ...moneyFlow(B), tf:hurry(s, B, c, vol) };
  }
  /* which part of a day's trading was bought aggressively (HAKA) and sold (HAKI): a seed of its own, so what was agreed of the brokers and prices stays as it was. Sellers are ahead more often than buyers, as in the market */
  function hurry(s, B, c, vol) { const r = rng(`trade flow 4 ${s.t}`), own = wave(r, 30, 80), size = .1 + r() * .16, lean = -.06 + (r() - .5) * .16, has = new Uint8Array(N).fill(1), bv = new Float64Array(N), sv = new Float64Array(N);
    for (let i = 0; i < N; i++) { const all = B.reduce((a, y) => a + y.bv[i], 0), ret = i ? (c[i] / c[i - 1] - 1) / vol : 0, im = Math.max(-.8, Math.min(.8, own(i) * size + lean + ret * .09 + (r() - .5) * .2)); bv[i] = Math.round(all * (1 + im) / 2); sv[i] = Math.round(all * (1 - im) / 2) } return { has, bv, sv } }
  /* ---- the rules ---- */
  function moneyFlow(B) {
    const day = k => Array.from({ length:N }, (_, i) => BROKERS.reduce((s, b, j) => s + (k ? (b[2] === 'I' ? 1 : b[2] === 'R' ? -1 : 0) * (B[j].bv[i] - B[j].sv[i]) : B[j].bv[i]), 0)), net = day(1), all = day(0), f = [], up = [], lo = [];
    for (let i = 0; i < N; i++) { let a = 0, b = 0; if (i >= W - 1) for (let k = i - W + 1; k <= i; k++) { a += net[k]; b += all[k] } f.push(i >= W - 1 && b ? 100 * a / b : null) }
    for (let i = 0; i < N; i++) { if (i < BAND + W - 1) { up.push(null); lo.push(null); continue } const x = f.slice(i - BAND, i), m = x.reduce((a, b) => a + b) / BAND, q = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / BAND); up.push(m + q); lo.push(m - q) }
    const ph = f.map((_, i) => phase(f, up, lo, i)); let since = N - 1; while (since > 0 && ph[since - 1] === ph[N - 1]) since--; return { f, up, lo, ph, phase:ph[N - 1], since };
  }
  const PHASES = [['strong_buying', 'Strong buying', 'Above its band: more money comes in than usual'], ['buying_fades', 'Buying fades', 'Back inside the band: the strong buying is over'], ['buying', 'Buying', 'Money comes in, no more than usual'], ['selling_eases', 'Selling eases', 'Back inside the band: less money is leaving'], ['selling', 'Selling', 'Money leaves, no more than usual'], ['strong_selling', 'Strong selling', 'Below its band: more money leaves than usual']];
  /* where a day stands: outside its band on its own side of nothing, or back inside since it was, or never outside since it changed sides */
  function phase(f, up, lo, i) { if (f[i] === null || up[i] === null) return null; const s = f[i] >= 0 ? 1 : -1, out = k => up[k] !== null && (s > 0 ? f[k] > up[k] : f[k] < lo[k]); if (out(i)) return s > 0 ? 'strong_buying' : 'strong_selling'; for (let k = i - 1; k >= 0 && up[k] !== null && (f[k] >= 0) === (s > 0); k--) if (out(k)) return s > 0 ? 'buying_fades' : 'selling_eases'; return s > 0 ? 'buying' : 'selling' }
  /* The three answers since a day: the three largest net buyers by shares (the Terminal's Loaders), the average of all each bought (its FL18), and how much of the most it held since then it still holds. Who held among the most and has sold more than half of it is told apart, unless it is one of the three already */
  function recap(x, from) {
    const last = x.c[N - 1], rows = BROKERS.map((b, j) => { const y = x.B[j]; let lots = 0, run = 0, top = 0, bv = 0, bl = 0, sv = 0, fn = 0; for (let i = from; i < N; i++) { const n = y.bl[i] - y.sl[i]; lots += n; run = Math.max(0, run + n); top = Math.max(top, run); bv += y.bv[i]; bl += y.bl[i]; sv += y.sv[i]; fn += y.fb[i] - y.fs[i] } const avg = bv / bl / LOT; return { c:b[0], n:b[1], lots, net:bv - sv, foreign:fn, avg, off:100 * (last / avg - 1), held:top ? 100 * run / top : 0, top, worth:top * LOT * avg } });
    const buy = rows.filter(y => y.lots > 0).sort((a, b) => b.lots - a.lots).slice(0, 3), gone = rows.filter(y => y.held < 50).sort((a, b) => b.top - a.top).filter(y => rows.filter(z => z.top > y.top).length < 3 && !buy.includes(y)).slice(0, 2), foreign = rows.reduce((s, y) => s + y.foreign, 0);
    return { from:days[from], days:N - from, last, buy, gone, foreign, domestic:-foreign, rows };
  }
  /* Trade flow over W days: how lopsided (imb, %), how much money (size: 0 small, 1 usual, 2 large, against the last 100 days) and whether the two together are outside the normal range (dot). `last`: the newest day with trade data. Each stock is in one of six: who is ahead, by how much money */
  const TRADES = [['b2', 'Buyers ahead', 'large money', 'Top 20% of its last 100 days'], ['b1', 'Buyers ahead', 'usual money', 'Upper half of its last 100 days'], ['b0', 'Buyers ahead', 'small money', 'Lower half of its last 100 days'], ['s0', 'Sellers ahead', 'small money', 'Lower half of its last 100 days'], ['s1', 'Sellers ahead', 'usual money', 'Upper half of its last 100 days'], ['s2', 'Sellers ahead', 'large money', 'Top 20% of its last 100 days']];
  const KEPT = new WeakMap(); function trade(x, W) { const m = KEPT.get(x.tf) ?? KEPT.set(x.tf, new Map()).get(x.tf); if (m.has(W)) return m.get(W); const Q = g.TFR, { buy, sell } = Q.tradeSides(x.tf, W), net = buy.map((b, i) => b === null ? null : b - sell[i]), all = buy.map((b, i) => b === null ? null : b + sell[i]), imb = net.map((v, i) => v === null ? null : 100 * v / all[i]), size = Q.moneySize(all, Q.MONEY.money_pct, Q.MONEY.money_len), dot = Q.refRead(net, { kind:'sd', n:100, q:0, k:2 }).out, tone = Q.moneyTone(imb, size);
    let last = N - 1; while (last > 0 && imb[last] === null) last--; const y = { W, buy, sell, net, all, imb, size, dot, tone, last, kind:`${imb[last] >= 0 ? 'b' : 's'}${size[last] ?? 1}`, days:x.tf.has.reduce((a, b) => a + b, 0) }; m.set(W, y); return y }
  g.FR = { N, days, BROKERS, STOCKS, PHASES, TRADES, make, recap, trade, all:() => STOCKS.map(make), START:{ '1M':N - 21, '3M':N - 63, '6M':N - 126 } };
})(globalThis);
