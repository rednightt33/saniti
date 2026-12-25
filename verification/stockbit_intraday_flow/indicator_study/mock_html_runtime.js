/* The mockup's own script: it draws the charts again from the values read off the real Terminal (the page around them is the
   Terminal's own markup and stylesheet), adds the five proposed Trade Flow panes and makes the legends follow the pointer. */
(function () {
  const D = JSON.parse(document.getElementById('tf-data').textContent), L = LightweightCharts, TF = D.TF;
  const UP = '#089981', DN = '#f23645', MINUS = '\u2212';
  const compact = v => { const a = Math.abs(v), u = a >= 1e12 ? [1e12, 'T'] : a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'K'] : [1, '']; return (a / u[0]).toFixed(1).replace(/\.0$/, '') + u[1] };
  const rp = v => (v < 0 && compact(v) !== '0' ? MINUS : '') + 'Rp ' + compact(v);
  const FMT = s => s.fmt.kind === 'unit' ? (v => (v < 0 ? MINUS : '') + Math.abs(v).toFixed(s.fmt.dp) + s.fmt.u) : s.fmt.kind === 'rp' ? rp : (v => Math.round(v).toLocaleString('en-US'));
  /* The Terminal's room around the candles (terminal/src/data/priceRoom.ts): they fill 70 % of the pane, 8 % above, 22 % below. */
  const withRoom = orig => { const r = orig(); if (!r || !r.priceRange) return r; const lo = r.priceRange.minValue, hi = r.priceRange.maxValue, k = ((hi - lo) || Math.abs(hi) * .02 || 1) / .7, min = lo - k * .3 * 22 / 30;
    return { ...r, priceRange: { minValue: lo >= 0 && min < 0 ? 0 : min, maxValue: hi + k * .3 * 8 / 30 } } };
  function build(el, S) {
    const o = JSON.parse(JSON.stringify(S.options)); delete o.width; delete o.height; o.autoSize = true;
    o.handleScroll = { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false };
    o.handleScale = { axisPressedMouseMove: { time: true, price: true }, axisDoubleClickReset: { time: true, price: true }, mouseWheel: true, pinch: true };
    const c = L.createChart(el, o), made = [];
    S.panes.forEach((pn, pi) => pn.series.forEach(s => { const so = { ...s.o };
      if (s.fmt) so.priceFormat = { ...so.priceFormat, formatter: FMT(s) };
      if (s.room) so.autoscaleInfoProvider = withRoom;
      const x = c.addSeries(L[s.type + 'Series'], so, pi); x.setData(s.data); s.lines.forEach(l => x.createPriceLine(l));
      if (s.sc) x.priceScale().applyOptions(s.sc); made.push({ s, x, pi }) }));
    S.panes.forEach((pn, pi) => { for (const id of ['left', 'right']) if (pn.scales[id] && c.panes()[pi]) try { c.panes()[pi].priceScale(id).applyOptions(pn.scales[id]) } catch (e) { /* no series on that side */ } });
    c.timeScale().setVisibleLogicalRange(S.range); return { c, made };
  }
  const wrap = document.querySelector('.chart-wrap'), main = build(document.getElementById('chart'), D.chart), flow = build(document.getElementById('flowChart'), D.flow), chart = main.c;
  const candle = main.made.find(m => m.s.type === 'Candlestick'), volume = main.made.find(m => m.pi === 0 && m.s.type === 'Histogram'), net = flow.made.find(m => m.s.type === 'Histogram'), cum = flow.made.find(m => m.s.type === 'Line' && m.s.o.priceScaleId === 'left');
  const px = candle.s.data, iAt = new Map(px.map((x, i) => [x.time, i])), tfAt = new Map(TF.d.map((d, i) => [d, i]));
  const by = m => new Map((m ? m.s.data : []).map(x => [x.time, x.value])), volAt = by(volume), netAt = by(net), cumAt = by(cum);

  /* Legends */
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], dfmt = t => { const [y, m, d] = t.split('-'); return `${d} ${MON[m - 1]} ${y}` };
  const sg = (v, dp, u, plus) => v == null ? '\u2013' : (v < 0 ? MINUS : v > 0 && plus ? '+' : '') + Math.abs(v).toFixed(dp) + u, col = v => v > 0 ? UP : v < 0 ? DN : '#666';
  const sp = (label, txt, c) => `<span style="color:#666;font-weight:400">${label}</span> <span style="color:${c}">${txt}</span>`;
  const ROWS = [
    v => sp('Day', sg(v.net1, 1, '%', 1), col(v.net1)) + ' &nbsp; ' + sp('5D', sg(v.net5, 1, '%', 1), col(v.net5)) + ' &nbsp; ' + sp('20D', sg(v.net20, 1, '%', 1), col(v.net20)),
    v => sp('Up days', sg(v.up20, 1, '%', 1), UP) + ' &nbsp; ' + sp('Down days', sg(v.dn20, 1, '%', 1), DN),
    v => sp('20D', sg(v.gap20, 2, '%'), '#2962ff') + ' &nbsp; ' + sp('Median 120D', sg(v.gapmed, 2, '%'), '#666'),
    v => sp('', sg(v.unx, 2, '\u03c3', 1), v.unx >= 1.5 ? DN : v.unx <= -1.5 ? UP : '#171717'),
    v => sp('', sg(v.size, 2, '\u00d7'), v.size == null ? '#666' : v.size >= 1 ? UP : DN)];
  const rows = [...document.querySelectorAll('.ind-row.tf-mock')], tip = document.getElementById('flowTip'), volVal = document.getElementById('volVal');
  let shown = null;
  function legend(time) {
    const t = time && iAt.has(time) ? time : px[px.length - 1].time; if (t === shown) return; shown = t;
    const i = iAt.get(t), b = px[i], prev = i ? px[i - 1].close : null, j = tfAt.get(t), v = {};
    for (const k of Object.keys(TF)) if (k !== 'd') v[k] = j == null ? null : TF[k][j];
    rows.forEach((r, n) => { r.querySelector('b').innerHTML = ROWS[n](v) });
    const nv = netAt.get(t), cv = cumAt.get(t), ch = prev == null ? null : b.close - prev, sgn = x => (x < 0 ? MINUS : '+');
    tip.innerHTML = `<b>${dfmt(t)}</b>` + (nv == null ? '' : ` &nbsp; <span class="lg-i">Net <b class="${nv < 0 ? 'down' : 'up'}">${rp(nv)}</b></span>`) + (cv == null ? '' : ` &nbsp; <span class="lg-i">Cumulative <b>${rp(cv)}</b></span>`)
      + (ch == null ? '' : ` &nbsp; <b class="lg-chg ${ch < 0 ? 'down' : 'up'}">${sgn(ch)}${Math.abs(ch).toLocaleString('en-US')} (${sgn(ch)}${Math.abs(ch / prev * 100).toFixed(2)}%)</b>`);
    if (volVal && volAt.has(t)) { volVal.textContent = compact(volAt.get(t)); volVal.className = b.close >= b.open ? 'up' : 'down' }
  }
  window.__tfLegendLast = () => { shown = null; legend(null); return { tip: tip.innerHTML, vol: volVal && volVal.textContent + '|' + volVal.className } };

  /* One hover line and one date range through both charts */
  chart.subscribeCrosshairMove(p => { legend(p.time); place(); if (!p.sourceEvent) return; if (p.time && netAt.has(p.time)) flow.c.setCrosshairPosition(netAt.get(p.time), p.time, net.x); else flow.c.clearCrosshairPosition() });
  flow.c.subscribeCrosshairMove(p => { if (!p.sourceEvent) return; legend(p.time); if (p.time && iAt.has(p.time)) chart.setCrosshairPosition(px[iAt.get(p.time)].close, p.time, candle.x); else chart.clearCrosshairPosition() });
  let lock = false; const link = (a, b) => a.timeScale().subscribeVisibleLogicalRangeChange(r => { if (lock || !r) return; lock = true; b.timeScale().setVisibleLogicalRange(r); lock = false });
  link(chart, flow.c); link(flow.c, chart);

  /* The five panes share the height left under the price pane; each legend row sits at its pane's top */
  const OFF = D.rowOff;
  function place() { const w = wrap.getBoundingClientRect(), panes = chart.panes(); rows.forEach((r, n) => { const el = panes[n + 1] && panes[n + 1].getHTMLElement(); if (el) r.style.top = Math.round(el.getBoundingClientRect().top - w.top + OFF) + 'px' }) }
  const tick = () => new Promise(r => setTimeout(r, 60));
  let run = 0;
  async function layout() { const me = ++run, panes = chart.panes(), each = Math.max(88, Math.min(150, Math.round((wrap.clientHeight - 30) * .118)));
    for (let k = 0; k < 8; k++) { await tick(); if (me !== run) return; const hs = panes.map(p => Math.round(p.getHeight())); if (hs.slice(1).every(h => Math.abs(h - each) <= 2)) break;
      for (let i = panes.length - 1; i >= 1; i--) panes[i].setHeight(each); panes[0].setHeight(Math.max(200, hs.reduce((a, b) => a + b, 0) - each * (panes.length - 1))) }
    await tick(); place(); window.__tfReady = true }
  let rt = 0; new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(layout, 120) }).observe(wrap);
  addEventListener('pointerup', () => setTimeout(place, 0));

  /* The Flow Timeline's fold, as the Terminal does it */
  const fold = document.getElementById('flowCollapse'), col2 = document.querySelector('.main-col');
  if (fold && col2) fold.addEventListener('click', () => { const on = col2.classList.toggle('flow-collapsed'); fold.setAttribute('aria-expanded', String(!on)) });
  /* the chart library's logo, where the Terminal puts it: the price pane's plot cell */
  if (D.logo) { const cell = chart.panes()[0].getHTMLElement().children[1], t = document.createElement('template'); t.innerHTML = D.logo; if (cell && t.content.firstElementChild) cell.appendChild(t.content.firstElementChild) }
  legend(null); layout(); window.__tf = { chart, flow: flow.c, D, made: main.made.concat(flow.made) };
})();
