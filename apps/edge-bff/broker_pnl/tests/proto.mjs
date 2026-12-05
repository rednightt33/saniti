/* EXEC-BROKER-PNL P6, tests only: the prototype's compute() (verification/broker_pnl/prototype/edge-broker-pnl-final.html
   lines 1345-1420) kept as it is, the reference the page's figures are tested against. Its inputs are the prototype's
   mounted view (STK: per stock its closes P, traded values tv and broker-sides {code, side, key, net, px}); the Client
   filter is left out (UD118: the page has none, so `cls` is always 'all'). The only change: every stock's aggregate is
   returned (`aggs`), not only the shown rows, so the tests compare every figure of every stock. */
export function protoCompute(STK, TICKERS, F, s0, E, detailT = null) {
  const ACC_T = { net: .06, weak: .03, steady: .6 }, BKEYS = ['dipadd', 'dipsell', 'rallyadd', 'rallysell'];
  const matchBase = p => (F.typ === 'all' || p.side === F.typ) && (!F.brk.length || F.brk.includes(p.key));
  const W = E - s0, mode = F.st === 'pf' ? 'pf' : 'uw', rows = [], all = [], aggs = new Map();
  let detail = null;
  for (const t of TICKERS) {
    const S = STK[t], P = S.P, last = P[E - 1];
    const agg = { t, last, chg: last / P[s0 - 1] - 1, nUW: 0, nPF: 0, uwLoss: 0, uwCost: 0, pfGain: 0, pfCost: 0, realized: 0, nearest: Infinity,
      lossD: 0, lossF: 0, gainD: 0, gainF: 0, positions: [], netL: 0, netV: 0, gd: new Float64Array(W), hInv: 0, hCost: 0, unr: 0 };
    for (const p of S.pos) {
      if (!matchBase(p)) continue;
      let inv = 0, avg = 0, real = 0, bD = 0, sD = 0, bU = 0, sU = 0, buyL = 0, buyV = 0, sellL = 0, sellV = 0;
      const invS = detailT === t ? new Float64Array(W) : null, gnet = new Float64Array(W);
      for (let d = s0; d < E; d++) {
        const n = p.net[d], x = p.px[d], up = P[d] >= P[d - 1];
        if (n > 0) { avg = (avg * inv + x * n) / (inv + n); inv += n; buyL += n; buyV += n * x }
        else if (n < 0) { const q = -n; sellL += q; sellV += q * x; const m = Math.min(q, inv); real += m * (x - avg) * 100; inv -= m; if (!inv) avg = 0 }
        const v = Math.abs(n) * x * 100; gnet[d - s0] = n * x * 100;
        if (n > 0) { up ? bU += v : bD += v } else if (n < 0) { up ? sU += v : sD += v }
        if (invS) invS[d - s0] = inv;
      }
      if (!buyL && !sellL) continue;
      const st = inv > 0 ? (last < avg ? 'uw' : 'pf') : 'flat';
      const bv = { dipadd: bD, dipsell: sD, rallyadd: bU, rallysell: sU };
      let beh = 'dipadd'; for (const k of BKEYS) if (bv[k] > bv[beh]) beh = k;
      if (F.beh !== 'all' && beh !== F.beh) continue;
      const unreal = inv > 0 ? inv * 100 * (last - avg) : 0;
      const o = { t, code: p.code, side: p.side, key: p.key, inv, avg, buyAvg: buyL ? buyV / buyL : 0, sellAvg: sellL ? sellV / sellL : 0, buyL, sellL, real, unreal, pct: inv > 0 ? last / avg - 1 : NaN, st, beh, bv, invS };
      const inStatus = F.st === 'all' || F.st === st;
      if (inStatus) agg.positions.push(o);
      if (st === 'uw') { agg.nUW++; agg.uwLoss += unreal; agg.uwCost += inv * 100 * avg; agg.nearest = Math.min(agg.nearest, avg); if (p.side === 'D') agg.lossD += unreal; else agg.lossF += unreal }
      if (st === 'pf') { agg.nPF++; agg.pfGain += unreal; agg.pfCost += inv * 100 * avg; if (p.side === 'D') agg.gainD += unreal; else agg.gainF += unreal }
      if (inStatus) { agg.realized += real; agg.netL += buyL - sellL; for (let i = 0; i < W; i++) { agg.gd[i] += gnet[i]; agg.netV += gnet[i] } if (inv > 0) { agg.hInv += inv; agg.hCost += inv * avg; agg.unr += unreal } }
      all.push(o);
    }
    agg.held = agg.nUW + agg.nPF;
    { let up = 0; for (let i = 0; i < W; i++) if (agg.gd[i] > 0) up++; agg.upShare = up / W }
    { let tvW = 0, ok = !!S.tv; if (ok) for (let d = s0; d < E; d++) { const v = S.tv[d]; if (!(v >= 0)) { ok = false; break } tvW += v } agg.netF = ok && tvW ? agg.netV / tvW : NaN }
    agg.gCost = agg.hInv ? agg.hCost / agg.hInv : NaN; agg.gDist = isFinite(agg.gCost) ? last / agg.gCost - 1 : NaN;
    { let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0; for (let d = s0; d < E; d++) { if (!S.tv || !(S.tv[d] > 0)) continue; const x = P[d] / P[d - 1] - 1, y = agg.gd[d - s0] / S.tv[d]; n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y }
      const vx = sxx - sx * sx / n, vy = syy - sy * sy / n; agg.corr = (n >= 20 && vx > 0 && vy > 0) ? (sxy - sx * sy / n) / Math.sqrt(vx * vy) : NaN }
    agg.depth = agg.uwCost ? agg.uwLoss / agg.uwCost : NaN;
    agg.gainPct = agg.pfCost ? agg.pfGain / agg.pfCost : NaN;
    agg.near = isFinite(agg.nearest) ? agg.nearest / last - 1 : NaN;
    agg.val = mode === 'uw' ? agg.uwLoss : agg.pfGain;
    agg.n = mode === 'uw' ? agg.nUW : agg.nPF;
    agg.dpt = mode === 'uw' ? agg.depth : agg.gainPct;
    agg.vD = mode === 'uw' ? agg.lossD : agg.gainD; agg.vF = mode === 'uw' ? agg.lossF : agg.gainF;
    const ACC = { all: () => true, net: () => agg.netF >= ACC_T.net, weak: () => agg.chg < 0 && agg.netF >= ACC_T.weak, steady: () => agg.netF > 0 && agg.upShare >= ACC_T.steady };
    const show = (F.st === 'all' ? agg.held > 0 : agg.n > 0) && (!F.tk.length || F.tk.includes(t)) && ACC[F.acc || 'all']();
    if (show) rows.push(agg);
    aggs.set(t, agg);
    if (detailT === t) detail = agg;
  }
  return { W, s0, e: E - 1, mode, rows, all, detail, aggs };
}
