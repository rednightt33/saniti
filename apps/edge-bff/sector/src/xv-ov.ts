/* EXEC-SECTOR-WINDOWS: the Overview tab's expand windows (mockup verification/sector/mockups/EDGE_mockup_sector_cumret_window_v2.html
   and EDGE_mockup_sector_overview_windows.html, the user's decisions in PLAN.md SECTOR-SUBPANEL-WINDOWS):
   - Cumulative return: sectors over the view (left), the cumulative lines with picked stocks (chart), the chosen sector's
     stocks with their contribution to the basket (table);
   - Momentum: sectors on two horizons (left), sectors and the chosen sectors' stocks on the two horizons (scatter, opsi 2),
     the stocks in the chart's view (table);
   - Sector × horizon: the heatmap (left), the chosen sectors' stocks on every horizon as a plain table (right);
   - Market map: sectors and their industries (left), the map of the chosen sector (chart), its stocks in the map's view. */
import * as M from './model.ts';
import { calc, shown } from './ctx.ts';
import { esc, heat } from './ui.ts';
import { W } from './words.ts';
import { PD, addTo, pickOf, isHi, anyHi, chosenOf, dropLine, lineKind, secC, treeOrder, seedSort, seedExtra, basisHead, basisName, basketNote, choose, colOf, customOpt, dayRows, fileOf, legend, lineChart, PC, railWire, scatterChart, seg, stocksNote, table, tdNum, tdText, tdTicker, sw, treemap, wrapText, type XDef, type XPoint, type XSeries, type XTile, type XGroup, type XV, type XCustom } from './xv.ts';
import { mmReading, rcSel } from './cards/ov.ts';
import { labelInk } from './charts.ts';

type N = M.N;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const HZ = ['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y'];
/** the first session of a horizon ending at the page's date */
export const startOf = (D: M.Data, k: string) => (k === 'YTD' ? D.ytd() : Math.max(0, D.E - D.P(k)));
export const retHz = (D: M.Data, a: N[], k: string) => M.retAt(a, startOf(D, k), D.E);
const pctS = (v: number) => M.pct(v, 1), ppS = (v: number) => M.pp(v, 1);
const tkName = (D: M.Data, t: string) => D.rows.find(r => r.t === t)?.n || '';

/* ===================== Cumulative return ===================== */
export const rcWin: XDef = { mode: 'chart', open(x) {
  // SW7 A: the card's Custom range (its own span, calc().span) is the window's "Custom" choice, chosen; RF9 (the user
  // 2026-12-17: "tambah timeframe 5D"): 5D, five sessions of the same daily series, on the card and here
  const D = x.D, cs = x.c.S.rcW === 'C' ? calc(D).span('C', x.c.S.rcR) : null, cr: XCustom | null = cs?.custom ? { b: cs.b, e: cs.e, label: M.rangeLabel(D.dates[cs.b], D.dates[cs.e], D.ref) } : null;
  // UD242 A (A-09): the card's coloured sectors are the window's compared ones; its IHSG line as the card shows it
  const sel0 = shown(x.c);
  const st = pickOf(x, { per: cr ? 'C' : ['5D', '1M', '3M', '6M', 'YTD', '1Y'].includes(x.c.S.rcW) ? x.c.S.rcW : '3M', mode: 'ret', sel: sel0, extra: seedExtra(D, sel0, rcSel(x.c)), picks: [] as string[], peekS: null as string | null, peekT: null as string | null, hideIh: !x.c.S.rcIh, hideOther: false, a: 0, b: 0 });
  const lo = () => (st.per === 'C' && cr ? cr.b : startOf(D, st.per)), hi = () => (st.per === 'C' && cr ? cr.e : D.E);
  const reset = () => { st.a = lo(); st.b = hi() };
  reset();
  railWire(x, (k, v) => { if (k === 'per') { st.per = v; reset() } else st.mode = v; x.draw() });
  x.lgClick = id => { if (id === 'ih') st.hideIh = !st.hideIh; else if (id === 'other') st.hideOther = !st.hideOther; else if (id.startsWith('x:')) dropLine(st, id.slice(2)); else if (id.startsWith('p:')) st.picks = st.picks.filter(t => t !== id.slice(2)); else return false; return true };
  return () => {
    const IH = D.IH, rr = (a: N[]) => M.retAt(a, st.a, st.b);
    x.el.rail.innerHTML = seg('per', W.xv.period, [['5D', '5D'], ['1M', '1M'], ['3M', '3M'], ['6M', '6M'], ['YTD', 'YTD'], ['1Y', '1Y'], ...customOpt(cr)], st.per) + seg('mode', W.xv.show, [['ret', 'Return %'], ['ex', `vs ${D.market} (pp)`]], st.mode);
    x.win.setTitle(W.rc.title, `${D.short(st.sel)} vs ${D.market} and the other sectors · ${M.rangeLabel(D.dates[lo()], D.dates[hi()], D.ref)}`);
    // left: the sectors over the view
    x.el.lt.textContent = W.xv.lt.stats; x.el.ls.textContent = `in view ${M.rangeLabel(D.dates[st.a], D.dates[st.b], D.ref)} · ${W.xv.ctrlAdds}`;
    const best = (a: N[]) => { let b = -Infinity, bi = -1, w = Infinity, wi = -1; for (let i = st.a + 1; i <= st.b; i++) { const r = M.ret(a, i, 1); if (r == null) continue; if (r > b) { b = r; bi = i } if (r < w) { w = r; wi = i } } return { b, bi, w, wi } };
    const upDays = (a: N[]) => { let u = 0, n = 0; for (let i = st.a + 1; i <= st.b; i++) { const r = M.ret(a, i, 1); if (r == null) continue; n++; if (r > 0) u++ } return n ? (u / n) * 100 : null };
    const secRow = (n: string, a: N[]) => { const r = rr(a), bw = best(a); return { n, r, ex: n === D.market ? null : M.minus(r, rr(IH)), dd: M.maxDrawdown(a, st.a, st.b), up: upDays(a), bb: bw.bi >= 0 ? bw.b : null, bi: bw.bi, ww: bw.wi >= 0 ? bw.w : null, wi: bw.wi } };
    const day = (v: N, i: number) => (fin(v) ? `${M.pct(v, 1)} <small class="mut">${esc(M.dateIn(D.dates[i], D.ref))}</small>` : '—');
    table(x, x.el.lb, { id: 'rc-l', key: r => r.n, def: { k: 'r', dir: -1 }, note: x.el.ln,
      cols: [{ k: 'n', label: 'Sector', w: 120, l: true, txt: true, html: r => tdText(`${sw(r.n === D.market ? null : colOf(st, r.n), r.n === D.market)}${esc(D.short(r.n))}`) },
        { k: 'r', label: 'Return', w: 66, html: r => tdNum(r.r, pctS) }, { k: 'ex', label: `vs ${D.market}`, w: 70, html: r => tdNum(r.ex, ppS) },
        { k: 'dd', label: 'Max DD', w: 64, html: r => tdNum(r.dd, pctS, false) }, { k: 'up', label: 'Up<br>days', name: 'Up days', w: 52, html: r => tdNum(r.up, v => v.toFixed(0) + '%', false) },
        { k: 'bb', label: 'Best day', w: 104, html: r => `<td class="up">${day(r.bb, r.bi)}</td>` }, { k: 'ww', label: 'Worst day', w: 104, html: r => `<td class="down">${day(r.ww, r.wi)}</td>` }],
      rows: () => D.names.map(n => secRow(n, D.sec(n))), foot: () => [secRow(D.market, IH)],
      on: r => isHi(st, r.n), onRow: (n, e) => { if (n === D.market) return; (e.ctrlKey || e.metaKey) ? addTo(st, n) : choose(st, n) && (st.picks = []); x.draw() },
      onPeek: n => { if (st.peekS !== n) { st.peekS = n; x.repaint() } } });
    // the chosen sector's stocks (its file: closes and weight shares)
    const ss = x.stocks(st.sel), f = fileOf(ss), dr = dayRows(D, st.sel);
    const bk = f ? M.basket(f, D.dates, st.a, st.b, t => dr.get(t)?.w ?? null) : null;
    const closes = (t: string) => (f ? M.closesOn(f, D.dates, t) : []);
    // chart
    x.el.cht.textContent = st.mode === 'ex' ? `Return − ${D.market}` : W.rc.title; x.el.chs.textContent = `rebased at the start of the view · in view ${M.rangeLabel(D.dates[st.a], D.dates[st.b], D.ref)}`;
    legend(x, [{ id: 'sel', t: D.short(st.sel), c: secC(st.sel) }, ...(st.mode === 'ex' ? [] : [{ id: 'ih', t: D.market, dash: true, on: !st.hideIh }]), { id: 'other', t: 'Other sectors', c: 'var(--sx-dim)', on: !st.hideOther },
      ...st.extra.map((n, i) => ({ id: 'x:' + n, t: D.short(n), c: secC(n), rm: true })), ...st.picks.map((t, i) => ({ id: 'p:' + t, t, c: PC[i], dash: !!PD[i], rm: true }))]);
    lineChart(x, x.el.cv, { id: 'xv-rc', key: `${st.per}|${st.mode}`, dates: D.dates, lo: lo(), hi: hi(), rebase: true, bench: st.mode === 'ex' ? IH : null, fmt: v => M.axPct(v),
      series: () => { const out: XSeries[] = [];
        if (!st.hideOther) D.names.filter(n => n !== st.sel && !st.extra.includes(n)).forEach(n => out.push({ n, label: D.short(n), a: D.sec(n), kind: n === st.peekS ? 'peek' : 'other', lg: 'other' }));
        if (st.mode !== 'ex' && !st.hideIh) out.push({ n: D.market, a: IH, kind: 'ih', lg: 'ih' });
        st.extra.forEach((n, i) => out.push({ n, label: D.short(n), a: D.sec(n), kind: lineKind(st, n), color: secC(n), lg: 'x:' + n }));
        if (f) { st.picks.forEach((t, i) => out.push({ n: t, a: closes(t), kind: 'col', color: PC[i], dash: PD[i], lg: 'p:' + t })); if (st.peekT && !st.picks.includes(st.peekT)) out.push({ n: st.peekT, a: closes(st.peekT), kind: 'thin', color: 'var(--text-3)', tag: true }) }
        out.push({ n: st.sel, label: D.short(st.sel), a: D.sec(st.sel), kind: lineKind(st, st.sel), color: secC(st.sel), lg: 'sel' }); return out },
      view: (a, b) => { st.a = a; st.b = b; x.draw() },
      // RF13: a line clicked as a row: highlight (Ctrl/Cmd adds or removes another), a highlighted one again clears
      click: (s, e) => { if (D.names.includes(s.n)) { (e.ctrlKey || e.metaKey) ? addTo(st, s.n) : choose(st, s.n) && (st.picks = []); x.draw() } } });
    // table: the chosen sector's stocks over the view
    const note = stocksNote(ss), ixR = rr(D.sec(st.sel));
    x.el.tbt.textContent = `Stocks in ${D.short(st.sel)}`;
    x.el.tbs.textContent = note || basketNote(D, [{ n: st.sel, bk, ix: ixR }]);
    const rows = !f ? [] : f.ticker.map((t, k) => { const c = closes(t), r = M.retAt(c, st.a, st.b), q = bk?.rows.get(t); const rw = f.raw_weight?.[k]; const ix = f.dates.indexOf(D.dates[st.b]);
      return { t, n: tkName(D, t) || t, ind: dr.get(t)?.ind || '—', close: c[st.b], d1: M.ret(c, st.b, 1), r, c: q ? q.c : null, s: q ? q.s : null, val: rw && ix >= 0 ? rw[ix] : dr.get(t)?.w ?? null, vs: M.minus(r, ixR) } });
    const pk = new Map(st.picks.map((t, i) => [t, i]));
    table(x, x.el.tw, { id: 'rc-r', key: r => r.t, def: { k: 'c', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => note || W.win.noRows,
      cols: [{ k: 't', label: 'Ticker · name', w: 170, l: true, txt: true, html: r => tdTicker(r.t, r.n, pk.has(r.t) ? `<i class="xv-sw" style="background:${PC[pk.get(r.t) as number]};height:8px;width:8px"></i>` : '') },
        { k: 'ind', label: 'Industry', w: 120, l: true, txt: true, html: r => tdText(esc(r.ind)) },
        { k: 'close', label: () => `Close<br>${esc(M.dateIn(D.dates[st.b], D.ref))}`, name: 'Close', w: 74, html: r => tdNum(r.close, v => M.price(v), false) },
        { k: 'd1', label: '1D', w: 58, html: r => tdNum(r.d1, pctS) }, { k: 'r', label: 'Return<br>in view', name: 'Return', w: 72, html: r => tdNum(r.r, pctS) },
        { k: 'c', label: 'Contri­bution', name: 'Contribution', w: 92, html: r => `<td class="${fin(r.c) ? M.clsText(r.c, M.pp(r.c)) : ''}"><b>${fin(r.c) ? esc(M.pp(r.c)) : '—'}</b></td>` },
        { k: 's', label: 'Weight', w: 62, html: r => tdNum(r.s, v => v.toFixed(1) + '%', false) },
        { k: 'val', label: basisHead(D), name: basisName(D), w: 84, html: r => tdNum(r.val, v => M.weightText(D.weightBasis, v), false) },
        { k: 'vs', label: 'vs<br>sector', name: 'vs sector', w: 68, html: r => tdNum(r.vs, ppS) }],
      rows: () => rows, on: r => pk.has(r.t),
      onRow: t => { const i = st.picks.indexOf(t); if (i >= 0) st.picks.splice(i, 1); else { if (st.picks.length >= 4) st.picks.shift(); st.picks.push(t) } x.draw() },
      onPeek: t => { if (st.peekT !== t) { st.peekT = t; x.repaint() } } });
  };
} };

/* ===================== Momentum: horizon vs horizon ===================== */
export const mmWin: XDef = { mode: 'chart', open(x) {
  const D = x.D, st = pickOf(x, { X: HZ.includes(x.c.S.mmX) ? x.c.S.mmX : '3M', Y: HZ.includes(x.c.S.mmY) ? x.c.S.mmY : '1M', show: 'all', sel: shown(x.c), extra: [] as string[], pick: null as string | null, peekS: null as string | null, peekT: null as string | null, hideOther: false, inView: null as M.N[] | null });
  railWire(x, (k, v) => { (st as any)[k] = v; st.inView = null; x.draw() });
  x.lgClick = id => { if (id === 'other') st.hideOther = !st.hideOther; else if (id === 'stk') st.show = st.show === 'all' ? 'sec' : 'all'; else if (id.startsWith('x:')) dropLine(st, id.slice(2)); else return false; st.inView = null; return true };
  return () => {
    const corner = (a: number, b: number) => (a >= 0 && b >= 0 ? 'Up on both' : a < 0 && b < 0 ? 'Down on both' : b >= 0 ? `Up on ${st.Y} only` : `Up on ${st.X} only`);
    const hz = HZ.map(h => [h, h] as [string, string]);
    x.el.rail.innerHTML = seg('X', 'Horizontal', hz, st.X) + seg('Y', 'Vertical', hz, st.Y) + seg('show', W.xv.show, [['all', 'Sectors + stocks'], ['sec', 'Sectors only']], st.show);
    x.win.setTitle(W.mm.title, `Sectors and their stocks · ${M.dateIn(D.dates[D.E], D.ref)}`);
    const sx = (a: N[]) => retHz(D, a, st.X), sy = (a: N[]) => retHz(D, a, st.Y), chosen = chosenOf(st);
    const files = chosen.map(n => [n, x.stocks(n)] as const), stocks: { t: string; sec: string; x: N; y: N; ind: string }[] = [];
    if (st.show === 'all') for (const [n, s] of files) { const f = fileOf(s); if (!f) continue; const dr = dayRows(D, n); f.ticker.forEach(t => { const c = M.closesOn(f, D.dates, t); stocks.push({ t, sec: n, x: sx(c), y: sy(c), ind: dr.get(t)?.ind || '—' }) }) }
    x.el.lt.textContent = 'Sectors on both horizons'; x.el.ls.textContent = W.xv.ctrlAdds;
    table(x, x.el.lb, { id: 'mm-l', key: r => r.n, def: { k: 'y', dir: -1 }, note: x.el.ln,
      cols: [{ k: 'n', label: 'Sector', w: 120, l: true, txt: true, html: r => tdText(`${sw(colOf(st, r.n))}${esc(D.short(r.n))}`) },
        { k: 'x', label: () => `Return<br>${st.X}`, name: 'Return X', w: 66, html: r => tdNum(r.x, pctS) }, { k: 'y', label: () => `Return<br>${st.Y}`, name: 'Return Y', w: 66, html: r => tdNum(r.y, pctS) },
        { k: 'd', label: () => `${st.Y} − ${st.X}`, w: 72, html: r => tdNum(r.d, ppS) }, { k: 'c', label: 'Corner', w: 104, l: true, txt: true, html: r => tdText(esc(r.c)) }],
      rows: () => D.names.map(n => { const a = sx(D.sec(n)), b = sy(D.sec(n)); return { n, x: a, y: b, d: M.minus(b, a), c: fin(a) && fin(b) ? corner(a, b) : '—' } }),
      foot: () => { const a = sx(D.IH), b = sy(D.IH); return [{ n: D.market, x: a, y: b, d: M.minus(b, a), c: fin(a) && fin(b) ? corner(a, b) : '—' }] },
      on: r => isHi(st, r.n), onRow: (n, e) => { if (n === D.market) return; (e.ctrlKey || e.metaKey) ? addTo(st, n) : choose(st, n) && (st.pick = null); st.inView = null; x.draw() },
      onPeek: n => { if (st.peekS !== n) { st.peekS = n; x.repaint() } } });
    x.el.cht.textContent = 'Return on two horizons'; x.el.chs.textContent = `horizontal ${st.X} · vertical ${st.Y}`;
    legend(x, [{ id: 'sel', t: D.short(st.sel), c: secC(st.sel) }, ...st.extra.map((n, i) => ({ id: 'x:' + n, t: D.short(n), c: secC(n), rm: true })), { id: 'other', t: 'Other sectors', c: 'var(--sx-dim)', on: !st.hideOther }, { id: 'stk', t: 'Stocks of the chosen sectors (small dots)', c: 'var(--text-2)', on: st.show === 'all' }]);
    const tipOf = (n: string, a: number, b: number, sub = '') => `<b>${esc(n)}</b>${sub ? ' · ' + esc(sub) : ''}<br>Return ${st.X} ${esc(M.pct(a, 1))}<br>Return ${st.Y} ${esc(M.pct(b, 1))}<br>${esc(corner(a, b))}`;
    const pts = (): XPoint[] => { const out: XPoint[] = [];
      // RF8/RF13: every stock and every drawn sector in its sector's colour; a highlighted sector large, bold and in front, the
      // other drawn ones muted while one is highlighted
      stocks.forEach(s => { if (!fin(s.x) || !fin(s.y)) return; out.push({ n: s.t, x: s.x, y: s.y, r: s.t === st.peekT ? 5 : 3.6, fill: secC(s.sec), op: s.t === st.peekT ? 0.9 : 0.55, stroke: 'none', sw: 0, label: s.t === st.peekT ? s.t : '', lc: 'var(--text)', lg: s.sec === st.sel ? 'sel' : 'x:' + s.sec, tip: tipOf(s.t, s.x, s.y, s.sec), data: { kind: 'stk' } }) });
      D.names.forEach(n => { const a = sx(D.sec(n)), b = sy(D.sec(n)), c = colOf(st, n), h = isHi(st, n), dim = !!c && !h && anyHi(st), pk = n === st.peekS; if (!fin(a) || !fin(b) || (!c && st.hideOther && !pk)) return;
        out.push({ n, x: a, y: b, r: h ? 9 : c ? 7.5 : 6.5, fill: c || (pk ? 'var(--text-3)' : 'var(--surface)'), op: dim ? 0.45 : 1, stroke: c ? 'var(--surface)' : pk ? 'var(--text-3)' : '#9aa1ab', sw: c ? 2 : 1.6, label: D.short(n), lc: c ? labelInk(c) : pk ? 'var(--text)' : 'var(--text-3)', strong: h, lg: n === st.sel ? 'sel' : c ? 'x:' + n : 'other', tip: tipOf(n, a, b), data: { kind: 'sec' } }) });
      return out };
    // A-02: the quadrants named in their corners, as on the card (mmReading: what each corner means for these two horizons)
    const rdq = mmReading(x.c, st.X, st.Y);
    scatterChart(x, x.el.cv, { id: 'xv-mm', key: `${st.X}|${st.Y}|${st.show}|${chosen.join(',')}|${stocks.length}`, points: pts, cx: 0, cy: 0, quads: [W.mm.q.both, rdq.name(1, -1), W.mm.q.down, rdq.name(-1, 1)], xt: `Return ${st.X}`, yt: `Return ${st.Y}`, fx: v => M.axPct(v), fy: v => M.axPct(v),
      // the opsi 2 mark is a picked stock's (C6a); a highlighted sector is drawn large in its own colour (RF13)
      sel: () => { if (!st.pick) return null; const s = stocks.find(q => q.t === st.pick); return s && fin(s.x) && fin(s.y) ? { n: s.t, x: s.x, y: s.y, r: 5.5, fill: '', label: s.t } : null },
      click: (p, e) => { if (p.data?.kind === 'sec') { (e.ctrlKey || e.metaKey) ? addTo(st, p.n) : choose(st, p.n) && (st.pick = null); st.inView = null } else st.pick = st.pick === p.n ? null : p.n; x.draw() },
      view: z => { st.inView = z ? [z.x0, z.x1, z.y0, z.y1] : null; x.draw() } });
    const iv = st.inView, inV = (a: N, b: N) => !iv || (fin(a) && fin(b) && a >= iv[0] && a <= iv[1] && b >= iv[2] && b <= iv[3]);
    const notes = files.map(([, s]) => stocksNote(s)).filter(Boolean);
    const rows = stocks.filter(s => inV(s.x, s.y)).map(s => ({ ...s, n: tkName(D, s.t), d: M.minus(s.y, s.x), c: fin(s.x) && fin(s.y) ? corner(s.x, s.y) : '—', vs: M.minus(s.y, sy(D.sec(s.sec))), val: D.members(s.sec).find(r => r.t === s.t)?.w ?? null }));
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => D.short(n)).join(' + ')}`;
    x.el.tbs.textContent = notes[0] || (iv ? W.xv.inView(rows.length, stocks.length) : W.xv.nOf(rows.length, stocks.length));
    table(x, x.el.tw, { id: 'mm-r', key: r => r.t, def: { k: 'y', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => (st.show !== 'all' ? 'Stocks are hidden: turn "Stocks of the chosen sectors" on' : notes[0] || W.win.noRows),
      cols: [{ k: 't', label: 'Ticker · name', w: 160, l: true, txt: true, html: r => tdTicker(r.t, r.n) }, { k: 'sec', label: 'Sector', w: 100, l: true, txt: true, html: r => tdText(`${sw(colOf(st, r.sec))}${esc(D.short(r.sec))}`) },
        { k: 'ind', label: 'Industry', w: 110, l: true, txt: true, html: r => tdText(esc(r.ind)) },
        { k: 'x', label: () => `Return<br>${st.X}`, name: 'Return X', w: 66, html: r => tdNum(r.x, pctS) }, { k: 'y', label: () => `Return<br>${st.Y}`, name: 'Return Y', w: 66, html: r => tdNum(r.y, pctS) },
        { k: 'd', label: () => `${st.Y} − ${st.X}`, w: 72, html: r => tdNum(r.d, ppS) }, { k: 'c', label: 'Corner', w: 104, l: true, txt: true, html: r => tdText(esc(r.c)) },
        { k: 'vs', label: () => `vs sector<br>${st.Y}`, name: 'vs sector', w: 72, html: r => tdNum(r.vs, ppS) }, { k: 'val', label: basisHead(D), name: basisName(D), w: 84, html: r => tdNum(r.val, v => M.weightText(D.weightBasis, v), false) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() }, onPeek: t => { if (st.peekT !== t) { st.peekT = t; x.repaint() } } });
  };
} };

/* ===================== Sector × horizon ===================== */
export const hxWin: XDef = { mode: 'table', open(x) {
  const D = x.D, st = pickOf(x, { base: 'ret', scale: 'col', h: '1M', sel: shown(x.c), extra: [] as string[], pick: null as string | null });
  // UD242 A (A-07): the sectors in the card's order (its sort, 1M down when it has none); the stocks sorted on its horizon
  seedSort(x, 'hx-l', x.c.S.hxS, { k: 'h2', dir: -1 }, k => (k === 'sn' ? 'n' : /^h\d$/.test(k) ? HZ[+k.slice(1)] ?? null : null));
  st.h = (x.sorts['hx-l'] || []).map(s => s.k).find(k => HZ.includes(k)) || '1M';
  railWire(x, (k, v) => { (st as any)[k] = v; x.draw() });
  return () => {
    const v = (a: N[], h: string): N => { const r = retHz(D, a, h); return st.base === 'ex' ? M.minus(r, retHz(D, D.IH, h)) : r };
    const unit = st.base === 'ex' ? ' pp' : '%', fmt = (q: number) => (st.base === 'ex' ? M.ppx(q, 1) : M.pct(q, 1));
    x.el.rail.innerHTML = seg('base', W.xv.show, [['ret', 'Return %'], ['ex', `vs ${D.market} (pp)`]], st.base) + seg('scale', 'Colour', [['col', 'Per column'], ['all', 'Whole table']], st.scale);
    x.win.setTitle(W.hx.title, `Sectors and their stocks on seven horizons · ${M.dateIn(D.dates[D.E], D.ref)}`);
    const secRows = D.names.map(n => { const r: any = { n }; HZ.forEach(h => (r[h] = v(D.sec(n), h))); return r });
    HZ.forEach(h => [...secRows].filter(r => fin(r[h])).sort((a, b) => b[h] - a[h]).forEach((r, i) => (r['rk' + h] = i + 1)));
    secRows.forEach(r => { const k = HZ.filter(h => r['rk' + h]); r.ar = k.length ? k.reduce((s, h) => s + r['rk' + h], 0) / k.length : null });
    const capOf = (rows: any[]) => Object.fromEntries(HZ.map(h => [h, st.scale === 'col' ? Math.max(0, ...rows.map(r => Math.abs(r[h] ?? 0))) : Math.max(0, ...rows.flatMap(r => HZ.map(g => Math.abs(r[g] ?? 0))))]));
    const cap = capOf(secRows), chosen = chosenOf(st);
    x.el.lt.textContent = W.hx.title; x.el.ls.textContent = W.xv.cellAdds;
    table(x, x.el.lb, { id: 'hx-l', key: r => r.n, def: { k: 'ar', dir: 1 }, note: x.el.ln, cls: 'hm',
      cols: [{ k: 'n', label: 'Sector', w: 116, l: true, txt: true, html: r => tdText(`${sw(r.n === D.market ? null : colOf(st, r.n), r.n === D.market)}${esc(D.short(r.n))}`) },
        ...HZ.map(h => ({ k: h, label: h, w: 52, hot: () => h === st.h, html: (r: any) => (fin(r[h]) ? `<td class="hc" data-c="${h}" style="${heat(r[h], cap[h] || 1, 0, 1)}">${esc(M.ppx(r[h], 1))}</td>` : '<td>—</td>') })),
        { k: 'ar', label: 'Avg<br>rank', name: 'Avg rank', w: 52, html: r => tdNum(r.ar, q => q.toFixed(1), false) }],
      rows: () => secRows, foot: () => { const r: any = { n: D.market, ar: null }; HZ.forEach(h => (r[h] = st.base === 'ex' ? 0 : retHz(D, D.IH, h))); return [r] },
      // RF13: a cell of another horizon in a highlighted row picks that horizon only (the highlight stays)
      on: r => isHi(st, r.n), onRow: (n, e, cell) => { const hz = !!cell && cell !== st.h && isHi(st, n) && !(e.ctrlKey || e.metaKey); if (cell) st.h = cell; if (n !== D.market && !hz) (e.ctrlKey || e.metaKey) ? addTo(st, n) : choose(st, n) && (st.pick = null); x.draw() } });
    const files = chosen.map(n => [n, x.stocks(n)] as const), rows: any[] = [];
    for (const [n, s] of files) { const f = fileOf(s); if (!f) continue; const dr = dayRows(D, n); f.ticker.forEach(t => { const c = M.closesOn(f, D.dates, t), r: any = { t, n: tkName(D, t), sec: n, ind: dr.get(t)?.ind || '—', val: dr.get(t)?.w ?? null }; HZ.forEach(h => (r[h] = v(c, h))); r.__h = r[st.h]; rows.push(r) }) }
    const notes = files.map(([, s]) => stocksNote(s)).filter(Boolean);
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => D.short(n)).join(' + ')}`; x.el.tbs.textContent = notes[0] || `${rows.length} · sorted by ${st.h}`;
    table(x, x.el.tw, { id: 'hx-r', key: r => r.t, def: { k: '__h', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => notes[0] || W.win.noRows,
      cols: [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: r => tdTicker(r.t, r.n) }, { k: 'sec', label: 'Sector', w: 92, l: true, txt: true, html: r => tdText(`${sw(colOf(st, r.sec))}${esc(D.short(r.sec))}`) },
        { k: 'ind', label: 'Industry', w: 100, l: true, txt: true, html: r => tdText(esc(r.ind)) },
        // RF6 (the user 2026-12-17: "Hilangkan kolom highlight"): the chosen horizon is marked on the heatmap only, no band here
        ...HZ.map(h => ({ k: h, label: h, w: 56, html: (r: any) => `<td class="${fin(r[h]) ? M.clsText(r[h], fmt(r[h])) : ''}">${fin(r[h]) ? esc(fmt(r[h]) + (st.base === 'ex' ? ' pp' : '')) : '—'}</td>` })),
        { k: 'val', label: basisHead(D), name: basisName(D), w: 84, html: r => tdNum(r.val, q => M.weightText(D.weightBasis, q), false) }, { k: '__h', label: '', w: 0, hidden: true, html: () => '' }],
      rows: () => rows, on: r => r.t === st.pick, onRow: (t, e, cell) => { if (cell) st.h = cell; st.pick = st.pick === t ? null : t; x.draw() } });
    void unit;
  };
} };

/* ===================== Market map ===================== */
export const mkWin: XDef = { mode: 'chart', open(x) {
  // SECTOR-QA-20261214 (H-09, A-05): the horizon is named as its rail button names it (5D for the 5 sessions keyed 1W)
  const hn = () => (st.h === '1W' ? '5D' : st.h);
  // UD242 A: the card's industry and its picked stock
  const D = x.D, st = { sec: shown(x.c), h: '1W', size: 'w', inds: x.c.S.mkSub ? [x.c.S.mkSub] : [] as string[], pick: x.c.S.mkT as string | null, inView: null as any, lay: null as any, lkey: '' };
  const H: Record<string, keyof M.Row> = { '1D': 'r1d', '1W': 'r5d', '1M': 'r1m', '3M': 'r3m' };
  railWire(x, (k, v) => { (st as any)[k] = v; if (k === 'size') { st.lkey = ''; st.inView = null } x.draw() });
  let tm: ReturnType<typeof treemap> | null = null;
  const zoomTo = (names: string[]) => { if (!tm || !st.lay) return; if (!names.length) { tm.goTo(null); return }
    const gs = st.lay.groups.filter((g: XGroup) => names.includes(g.n)); if (!gs.length) return;
    tm.goTo({ x0: Math.min(...gs.map((g: XGroup) => g.x)), x1: Math.max(...gs.map((g: XGroup) => g.x + g.w)), y0: Math.min(...gs.map((g: XGroup) => g.y)), y1: Math.max(...gs.map((g: XGroup) => g.y + g.h)) }) };
  return () => {
    const ihR = M.ret(D.IH, D.E, D.P(st.h === '1D' ? '1D' : st.h)), key = H[st.h];
    // EXEC-MCAP M5-3 (SW4): "Value traded" sizes the tiles by the stock's own 20-session average traded value, not the
    // weight (market cap); a publication without it (older files) offers the choice disabled, with its reason
    const hasTv = D.members(st.sec).some(r => fin(r.tv) && (r.tv as number) > 0), sizeOn = hasTv ? st.size : 'w';
    const sz = (r: M.Row): N => (sizeOn === 'val' ? r.tv : r.w);
    x.el.rail.innerHTML = seg('h', 'Colour', [['1D', '1D'], ['1W', '5D'], ['1M', '1M'], ['3M', '3M']], st.h) + seg('size', 'Tile size', [['w', 'Weight'], ['val', 'Value traded', hasTv ? '' : W.mk.noTv, !hasTv]], sizeOn);
    x.win.setTitle(W.mk.title(D.short(st.sec)), `The sector's stocks grouped by industry · ${M.dateIn(D.dates[D.E], D.ref)}`);
    const ms = D.members(st.sec).filter(r => fin(r.w) && (r.w as number) > 0), tot = ms.reduce((s, r) => s + (r.w as number), 0);
    const share = (r: M.Row) => (tot ? ((r.w as number) / tot) * 100 : null);
    // left: the sectors, the chosen one open on its industries
    x.el.lt.textContent = 'Sectors and industries'; x.el.ls.textContent = W.xv.indAdds;
    const indRows = (n: string) => { const g = new Map<string, M.Row[]>(); D.members(n).forEach(r => { const k = r.ind || W.mk.unclassified, a = g.get(k) || []; a.push(r); g.set(k, a) });
      const t2 = D.members(n).reduce((s, r) => s + (fin(r.w) ? (r.w as number) : 0), 0);
      return [...g.entries()].map(([ind, s]) => { const w = s.reduce((p, r) => p + (fin(r.w) ? (r.w as number) : 0), 0), k = s.filter(r => fin(r[key] as N) && fin(r.w) && (r.w as number) > 0), kw = k.reduce((p, r) => p + (r.w as number), 0);
        const rr = kw ? k.reduce((p, r) => p + (r.w as number) * (r[key] as number), 0) / kw : null; return { id: n + '|' + ind, sec: n, ind: ind as string | null, n: ind, k: s.length, sh: t2 ? (w / t2) * 100 : null, ex: M.minus(rr, ihR) } }) };
    const mkt = D.names.reduce((p, n) => p + D.members(n).reduce((q, r) => q + (fin(r.w) ? (r.w as number) : 0), 0), 0);
    // RF7 (the user 2026-12-17: "add sorted function spt yang lain"): the tree sorts by its headers (T9, multiple), the
    // sectors by the keys and the open sector's industries under it by the same keys; Weight, largest first, by default
    table(x, x.el.lb, { id: 'mk-l', key: r => r.id, def: { k: 'sh', dir: -1 }, note: x.el.ln,
      cols: [{ k: 'n', label: 'Sector · industry', name: 'Sector', w: 170, l: true, txt: true, html: r => (r.ind ? `<td class="l ind">${esc(r.ind)}</td>` : `<td class="l secr"><span class="xv-car">${r.sec === st.sec ? '▾' : '▸'}</span>${esc(D.short(r.sec))}</td>`) },
        { k: 'k', label: 'Stocks', w: 56, html: r => tdNum(r.k, q => String(q), false) }, { k: 'sh', label: 'Weight', w: 62, html: r => tdNum(r.sh, q => q.toFixed(1) + '%', false) },
        // the rows' figure is their stocks' weighted mean (SECTOR_FORMULAS 8.1, the map's), named so beside the official indexes (H-01)
        { k: 'ex', label: () => `${hn()} vs ${D.market}<br>(basket)`, name: `${hn()} vs ${D.market} (basket)`, w: 84, html: r => tdNum(r.ex, ppS) }],
      rows: () => [], order: (keys, def) => treeOrder(D.names.map(n => { const ks = D.members(n).filter(r => fin(r[key] as N) && fin(r.w) && (r.w as number) > 0), kw = ks.reduce((p, r) => p + (r.w as number), 0);
        const rr = kw ? ks.reduce((p, r) => p + (r.w as number) * (r[key] as number), 0) / kw : null; return { id: n, sec: n, ind: null as string | null, n: D.short(n), k: D.members(n).length, sh: mkt ? (D.members(n).reduce((p, r) => p + (fin(r.w) ? (r.w as number) : 0), 0) / mkt) * 100 : null, ex: M.minus(rr, ihR) } }),
        p => (p.sec === st.sec ? indRows(p.sec) : []), keys, def),
      on: r => (r.ind ? st.inds.includes(r.ind) : r.sec === st.sec && !st.inds.length),
      onRow: (id, e) => { const [n, ind] = id.split('|'); if (n !== st.sec) { st.sec = n; st.inds = []; st.pick = null; st.lkey = ''; st.inView = null; x.draw(); if (!ind) return }
        if (!ind) { st.inds = []; x.draw(); zoomTo([]); return }
        if (e.ctrlKey || e.metaKey) { const i = st.inds.indexOf(ind); i >= 0 ? st.inds.splice(i, 1) : st.inds.push(ind) } else st.inds = st.inds.length === 1 && st.inds[0] === ind ? [] : [ind];
        x.draw(); zoomTo(st.inds) } });
    // the map: industries, then their stocks by weight (the layout keeps its shape when the map is resized, so a zoom stays on its industry)
    const box = x.el.cv, Wd = box.clientWidth, Hh = box.clientHeight;
    const lk = `${st.sec}|${sizeOn}`;
    if (st.lkey !== lk && Wd && Hh) {
      const ar = Wd / Hh, g = new Map<string, M.Row[]>(); ms.filter(r => fin(sz(r)) && (sz(r) as number) > 0).forEach(r => { const k = r.ind || W.mk.unclassified, a = g.get(k) || []; a.push(r); g.set(k, a) });
      const groups = M.squarify([...g.entries()].map(([n, s]) => ({ v: s.reduce((p, r) => p + (sz(r) as number), 0), o: { n, s } })).sort((a, b) => b.v - a.v), 0, 0, ar, 1);
      const tiles: { r: M.Row; x: number; y: number; w: number; h: number; g: string }[] = [], gs: XGroup[] = [];
      // a group's band holds its name on the lines it needs, up to three where the group has room (check 2 MX2-9)
      groups.forEach(b => { const px = (b.w / ar) * Wd - 12, room = Math.max(1, Math.min(3, Math.floor((b.h * Hh * 0.45) / 14))), need = wrapText(b.o.n, px, room).length;
        const top = Math.min((need * 13 + 6) / Hh, b.h * 0.45); gs.push({ n: b.o.n, x: b.x, y: b.y, w: b.w, h: b.h, top });
        M.squarify(b.o.s.map(r => ({ v: sz(r) as number, o: r })).sort((p, q) => q.v - p.v), b.x, b.y + top, b.w, b.h - top).forEach(t => tiles.push({ r: t.o, x: t.x, y: t.y, w: t.w, h: t.h, g: b.o.n })) });
      st.lay = { ar, groups: gs, tiles }; st.lkey = lk;
    }
    const f = fileOf(x.stocks(st.sec)), bk = f ? M.basket(f, D.dates, Math.max(0, D.E - D.P(st.h)), D.E, t => D.members(st.sec).find(r => r.t === t)?.w ?? null) : null;
    const vals = ms.map(r => M.minus(r[key] as N, ihR)).filter(fin), cap = Math.max(0, ...vals.map(Math.abs)) || 1;
    x.el.cht.textContent = 'Market map'; x.el.chs.textContent = `size = ${sizeOn === 'w' ? `weight (${D.weightLabel})` : 'value traded (20-day average)'} · colour = ${hn()} − ${D.market}`;
    legend(x, [{ id: 'u', t: `ahead of ${D.market}`, c: 'var(--up)', nt: true }, { id: 'd', t: `behind ${D.market}`, c: 'var(--down)', nt: true }]);
    if (st.lay) tm = treemap(x, box, { id: 'xv-mk', key: lk, ar: st.lay.ar,
      groups: () => st.lay.groups.map((g: XGroup) => ({ ...g, on: st.inds.includes(g.n), dim: !!st.inds.length && !st.inds.includes(g.n) })),
      tiles: () => st.lay.tiles.map((t: any): XTile => { const v = M.minus(t.r[key] as N, ihR), hs = heat(v, cap, 0, 1), bg = /background:([^;]+)/.exec(hs)?.[1] || 'var(--sx-flat)', fg = /color:([^;]+)/.exec(hs)?.[1] || 'var(--text)';
        return { n: t.r.t, x: t.x, y: t.y, w: t.w, h: t.h, bg, fg, label: t.r.t, sub: fin(v) ? M.pp(v, 1) : '—', group: t.g, dim: !!st.inds.length && !st.inds.includes(t.g), sel: t.r.t === st.pick,
          tip: `<b>${esc(t.r.t)}</b> ${esc(t.r.n || '')}<br>${esc(t.g)}<br>${hn()} ${esc(M.pct(t.r[key] as N, 1))} · vs ${esc(D.market)} ${esc(M.pp(v, 1))}<br>${esc(W.cap(D.weightLabel))} ${esc(M.weightText(D.weightBasis, t.r.w))}${sizeOn === 'val' ? `<br>Value traded ${esc(M.weightText('adv20_value', t.r.tv))}` : ''}` } }),
      click: (t, g, e) => { if (t && !(g)) { st.pick = st.pick === t.n ? null : t.n; x.draw() } else if (g) { if (e.ctrlKey || e.metaKey) { const i = st.inds.indexOf(g.n); i >= 0 ? st.inds.splice(i, 1) : st.inds.push(g.n) } else st.inds = st.inds.length === 1 && st.inds[0] === g.n ? [] : [g.n]; x.draw(); zoomTo(st.inds) } },
      view: z => { st.inView = z; x.draw() } });
    // the stocks in the map's view
    const iv = st.inView, inV = (t: any) => !iv || (t.x + t.w > iv.x0 && t.x < iv.x1 && (1 - t.y) > iv.y0 && (1 - t.y - t.h) < iv.y1);
    type MkRow = { t: string; n: string; ind: string; close: N; ret: N; ex: N; w: N; c: N; val: N };
    const rows: MkRow[] = ((st.lay ? st.lay.tiles : []) as any[]).filter(inV).map((t: any): MkRow => { const r: M.Row = t.r, q = bk?.rows.get(r.t); return { t: r.t, n: r.n, ind: t.g, close: r.close, ret: r[key] as N, ex: M.minus(r[key] as N, ihR), w: q && fin(q.s) ? q.s : share(r), c: q ? q.c : fin(r[key] as N) && share(r) != null ? ((share(r) as number) * (r[key] as number)) / 100 : null, val: r.w } });
    x.el.tbt.textContent = `Stocks in ${D.short(st.sec)}`;
    x.el.tbs.textContent = [iv ? W.xv.inView(rows.length, ms.length) : W.xv.nOf(rows.length, ms.length), basketNote(D, [{ n: st.sec, bk, ix: M.ret(D.sec(st.sec), D.E, D.P(st.h)) }])].filter(Boolean).join(' · ');
    table(x, x.el.tw, { id: 'mk-r', key: r => r.t, def: { k: 'w', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n,
      cols: [{ k: 't', label: 'Ticker · name', w: 160, l: true, txt: true, html: r => tdTicker(r.t, r.n) }, { k: 'ind', label: 'Industry', w: 116, l: true, txt: true, html: r => tdText(esc(r.ind)) },
        { k: 'close', label: () => `Close<br>${esc(M.dateIn(D.dates[D.E], D.ref))}`, name: 'Close', w: 74, html: r => tdNum(r.close, q => M.price(q), false) },
        { k: 'ret', label: () => `Return<br>${hn()}`, name: 'Return', w: 66, html: r => tdNum(r.ret, pctS) }, { k: 'ex', label: `vs ${D.market}`, w: 70, html: r => tdNum(r.ex, ppS) },
        { k: 'w', label: 'Weight in<br>sector', name: 'Weight', w: 72, html: r => tdNum(r.w, q => q.toFixed(1) + '%', false) },
        { k: 'c', label: 'Contri­bution', name: 'Contribution', w: 90, html: r => `<td class="${fin(r.c) ? M.clsText(r.c, M.pp(r.c)) : ''}"><b>${fin(r.c) ? esc(M.pp(r.c)) : '—'}</b></td>` },
        { k: 'val', label: basisHead(D), name: basisName(D), w: 84, html: r => tdNum(r.val, q => M.weightText(D.weightBasis, q), false) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

void calc;
