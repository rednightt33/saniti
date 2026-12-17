/* EXEC-SECTOR-WINDOWS: the Breadth tab's expand windows (mockup verification/sector/mockups/EDGE_mockup_sector_br_windows.html;
   the user's decisions SW2 1 "EMA50/EMA200 only, C1 kept" and SW3 1 "the stock table follows the page date"):
   - Breadth vs price: breadth per sector (left), the share of stocks above their EMA with the market on the right axis
     (chart), the chosen sectors' stocks with their EMA status on the page's date (table);
   - Breadth heatmap table: the card's heat table (left), the stocks' returns and EMA distances (right, a table only);
   - Breadth by sector: the share of each sector on a measure (left, the card's bars), the stocks counted (right);
   - Advancers and decliners: the card's up / unchanged / down bars at their own size (left), the stocks (right);
   - Stock detail: above and below per sector (left), each stock's close against its EMAs (right).
   The counts are the cards' own (cards/br.ts: audOf, M.breadthLine, M.flagShare); a stock's EMA status is the day file's. */
import * as M from './model.ts';
import { customSpan } from './ctx.ts';
import { adPeriod, audOf, audRange, brSel, rangeOn, rangeRet } from './cards/br.ts';
import { esc, heat } from './ui.ts';
import { W } from './words.ts';
import { addTo, pickOf, isHi, anyHi, chosenOf, dropLine, lineKind, secC, seedSort, seedExtra, basisHead, basisName, choose, closesAll, colOf, customOpt, fileOf, legend, lineChart, railWire, seg, sw, table, tdNum, tdText, tdTicker, type Pick, type XCustom, type XDef, type XSeries, type XV } from './xv.ts';
/* SECTOR-QA-20261214 (E-02): a stock's days in its status counted from the dates, as the card does (M.statusSessions, capped
   and marked "+" beyond the cap), never the day file's own count raw */
const daysOf = (x: XV, since: string | null | undefined, days: N | undefined, ab: N | boolean | null | undefined) => {
  const st = ab == null ? null : M.statusSessions(x.D.dates, x.D.E, since ?? null, (days ?? null) as N, 300);           // the card's cap (cards/br.ts DAYS_CAP)
  return { dy: st ? st.n : null, more: !!st?.more };
};

type N = M.N;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const pctS = (v: number) => M.pct(v, 1), ppS = (v: number) => M.pp(v, 1), sh0 = (v: number) => v.toFixed(0) + '%';
const dl = (D: M.Data, i: number) => M.dateIn(D.dates[i], D.ref);
const tick = (r: any) => tdTicker(r.t, r.n);
const tag = (on: boolean | null, yes = 'Above', no = 'Below') => (on == null ? '—' : `<span class="xv-qt" style="--qc:${on ? 'var(--up)' : 'var(--down)'}">${on ? yes : no}</span>`);
const hcell = (v: N) => (fin(v) ? `<td class="hc" style="${heat(v, 50, 50, 0)}">${sh0(v)}</td>` : '<td>—</td>');
const secCol = (D: M.Data, st: { sel: string; extra: string[] }, w = 122) => ({ k: 'sn', label: 'Sector', w, l: true, txt: true, html: (r: any) => tdText(`${sw(r.n === D.market ? null : colOf(st, r.n), r.n === D.market)}${esc(r.n === D.market ? W.allShort(D.market) : D.short(r.n))}`) });
const stkSec = (D: M.Data, st: { sel: string; extra: string[] }) => ({ k: 'sec', label: 'Sector', w: 96, l: true, txt: true, html: (r: any) => tdText(`${sw(colOf(st, r.sec))}${esc(D.short(r.sec))}`) });
/** the chosen sectors' stocks of the page's date (the day file), each with its closes when its sector file is in */
function dayStocks(x: XV, names: string[], withCloses = false) {
  const D = x.D, out: (M.Row & { c: N[] | null })[] = [];
  for (const sec of names) { const f = withCloses ? fileOf(x.stocks(sec)) : null, cm = f ? closesAll(f, D.dates) : null; D.members(sec).forEach(r => out.push({ ...r, c: cm ? cm.get(r.t) || null : null })) }
  return out;
}
/** a breadth line's colour: a sector's own (RF8), the market's ink */
const secB = (D: M.Data, n: string) => (n === D.market ? 'var(--text)' : secC(n));
const pick1 = (st: Pick & { pick: string | null }, x: XV) => (n: string, e: MouseEvent | KeyboardEvent) => { (e.ctrlKey || e.metaKey) ? addTo(st, n) : choose(st, n) && (st.pick = null); x.draw() };
/* UD242 A (E-01): the Breadth windows start on the card's main line, the market's "all stocks" too (cards/br.ts brSel); a
   market row can be chosen as the cards allow; its stocks are every stock, once */
const startSel = (x: XV) => brSel(x.c);
const nmB = (D: M.Data, n: string) => (n === D.market ? W.allShort(D.market) : D.short(n));
const secsOf = (D: M.Data, chosen: string[]) => (chosen.includes(D.market) ? [D.market] : chosen);

/* ===================== Breadth vs price ===================== */
export const bhWin: XDef = { mode: 'chart', open(x) {
  const D = x.D, PP = ['3M', '6M', '1Y'];
  // SW7 A: the card's Custom period (customSpan on the levels, as cards/br.ts brH) as the window's "Custom" choice, chosen
  const cb = x.c.S.bhP === 'C' && x.c.S.bhR ? customSpan(D, x.c.S.bhR, '6M', { level: true }).s : null;
  const cr: XCustom | null = cb ? { b: Math.max(1, cb.first ?? cb.base), e: cb.last, label: M.rangeLabel(D.dates[Math.max(1, cb.first ?? cb.base)], D.dates[cb.last], D.ref) } : null;
  const st = pickOf(x, { n: x.c.S.bhM === 200 ? 200 : 50, p: cr ? 'C' : PP.includes(x.c.S.bhP) ? x.c.S.bhP : '6M', sel: startSel(x), extra: [] as string[], pick: null as string | null, peekS: null as string | null, ih: !x.c.S.bhHid.includes('__px'), a: 0, b: 0 });
  st.extra = seedExtra(D, st.sel, x.c.S.bhX);
  if (x.c.S.bhHid.includes(st.sel)) x.off.add('sel');
  const lo = () => (st.p === 'C' && cr ? cr.b : Math.max(1, D.E - D.P(st.p) + 1)), hi = () => (st.p === 'C' && cr ? cr.e : D.E), reset = () => { st.a = lo(); st.b = hi() };
  reset();
  railWire(x, (k, v) => { if (k === 'n') st.n = +v; else { st.p = v; reset() } x.draw() });
  x.lgClick = id => { if (id === 'right') st.ih = !st.ih; else if (id.startsWith('x:')) dropLine(st, id.slice(2)); else return false; return true };
  return () => {
    const ln = (g: string) => M.breadthLine(D.breadth(g), st.n as 50 | 200), lab = `EMA${st.n}`, chosen = chosenOf(st);
    x.el.rail.innerHTML = seg('n', 'Above', [['50', 'EMA50'], ['200', 'EMA200']], String(st.n)) + seg('p', W.xv.period, [...PP.map(p => [p, p] as [string, string]), ...customOpt(cr)], st.p);
    x.win.setTitle(W.brH.title, `How many stocks are above their average, against ${D.market} · ${M.dateIn(D.dates[D.E], D.ref)}`);
    const row = (n: string) => { const l = ln(n); return { n, sn: nmB(D, n), v: l[st.b], d5: M.minus(l[st.b], l[st.b - 5]), v0: l[st.a], k: D.members(n).length } };
    x.el.lt.textContent = 'Breadth per sector'; x.el.ls.textContent = `on ${dl(D, st.b)} · ${W.xv.ctrlAdds}`;
    table(x, x.el.lb, { id: 'bh-l', key: r => r.n, def: { k: 'v', dir: -1 }, note: x.el.ln,
      cols: [secCol(D, st), { k: 'v', label: () => `Above ${lab}<br>${esc(dl(D, st.b))}`, name: `Above ${lab}`, w: 92, html: r => tdNum(r.v, sh0, false) },
        { k: 'd5', label: 'vs 5<br>sessions', name: 'vs 5 sessions', w: 72, html: r => tdNum(r.d5, q => M.ppx(q, 0) + ' pp') }, { k: 'v0', label: () => `At the start<br>${esc(dl(D, st.a))}`, name: 'At the start', w: 84, html: r => tdNum(r.v0, sh0, false) },
        { k: 'k', label: 'Stocks', w: 58, html: r => tdNum(r.k, q => String(q), false) }],
      rows: () => D.names.map(row), foot: () => [row(D.market)], on: r => isHi(st, r.n), onRow: pick1(st, x),
      // SECTOR-QA-20261214 (E-07): a row under the pointer previews its sector's line, as the other windows whose chart draws sectors
      onPeek: n => { const v = n && n !== D.market ? n : null; if (st.peekS !== v) { st.peekS = v; x.repaint() } } });
    x.el.cht.textContent = 'Breadth'; x.el.chs.textContent = `% of stocks closing above their ${lab} · ${D.market} on the right`;
    legend(x, [{ id: 'sel', t: `${nmB(D, st.sel)} (main)`, c: secB(D, st.sel) }, ...st.extra.map((n, i) => ({ id: 'x:' + n, t: nmB(D, n), c: secB(D, n), rm: true })), ...(st.extra.length || st.sel === D.market ? [] : [{ id: 'all', t: W.allShort(D.market), c: '#c3c8d0' }]), { id: 'right', t: `${D.market} (right axis)`, dash: true, on: st.ih }]);
    lineChart(x, x.el.cv, { id: 'xv-bh', key: `${st.n}|${st.p}`, dates: D.dates, lo: lo(), hi: hi(), noZero: true, fmt: sh0,
      right: st.ih ? { n: D.market, a: D.IH, fmt: v => Math.round(v).toLocaleString('en-US') } : null,
      series: () => { const out: XSeries[] = []; if (!st.extra.length && st.sel !== D.market) out.push({ n: W.allShort(D.market), a: ln(D.market), kind: 'thin', color: '#c3c8d0', lg: 'all' });
        st.extra.forEach((n, i) => out.push({ n, label: nmB(D, n), a: ln(n), kind: lineKind(st, n), color: secB(D, n), lg: 'x:' + n })); if (st.peekS && st.peekS !== st.sel && !st.extra.includes(st.peekS)) out.push({ n: st.peekS, label: D.short(st.peekS), a: ln(st.peekS), kind: 'peek', lg: 'peek' });
        out.push({ n: st.sel, label: nmB(D, st.sel), a: ln(st.sel), kind: lineKind(st, st.sel), color: secB(D, st.sel), lg: 'sel' }); return out },
      view: (a, b) => { st.a = a; st.b = b; x.draw() },
      click: (s, e) => { if (D.names.includes(s.n)) { (e.ctrlKey || e.metaKey) ? addTo(st, s.n) : choose(st, s.n); x.draw() } } });
    // the stocks' EMA status is the day file's, on the page's date (SW3 1); their return follows the chart's view
    const k50 = st.n === 50, rows = dayStocks(x, secsOf(D, chosen), true).map(r => ({ ...r, ab: k50 ? r.e50 : r.e200, d: k50 ? r.d50 : r.d200, since: k50 ? r.since50 : r.since200, ...daysOf(x, k50 ? r.since50 : r.since200, k50 ? r.days50 : r.days200, k50 ? r.e50 : r.e200), rv: r.c ? M.retAt(r.c, st.a, st.b) : null }));
    const nA = rows.filter(r => r.ab === 1).length, nK = rows.filter(r => r.ab === 0 || r.ab === 1).length;
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => nmB(D, n)).join(' + ')}`; x.el.tbs.textContent = `${nA} of ${nK} above ${lab} on ${M.dateIn(D.dates[D.E], D.ref)} (page date)`;
    table(x, x.el.tw, { id: 'bh-r', key: r => r.t, def: { k: 'd', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n,
      cols: [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: tick }, stkSec(D, st), { k: 'ab', label: () => `vs ${lab}`, name: 'Status', w: 84, l: true, txt: true, html: r => tdText(tag(r.ab == null ? null : r.ab === 1)) },
        { k: 'd', label: 'Distance', w: 76, html: r => tdNum(r.d, pctS) }, { k: 'since', label: 'Since', w: 72, html: r => `<td>${r.since ? esc(M.dateIn(r.since, D.ref)) : '—'}</td>` },
        { k: 'dy', label: 'Days', w: 54, html: r => tdNum(r.dy, q => String(q), false) }, { k: 'rv', label: 'Return<br>in view', name: 'Return', w: 74, html: r => tdNum(r.rv, pctS) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

/* ===================== Breadth heatmap table ===================== */
export const btWin: XDef = { mode: 'table', open(x) {
  // UD242 A (E-11): the card's "% / Stock count" and its sort
  const D = x.D, st = pickOf(x, { sel: startSel(x), extra: [] as string[], pick: null as string | null, c: x.c.S.btC === 'cnt' ? 'cnt' : 'pct' });
  seedSort(x, 'bt-l', x.c.S.btTS, { k: 'e50', dir: -1 }, k => (k === 'N' ? 'k' : k === 'dl' ? 'de' : ['sn', 'u1', 'u5', 'u21', 'uC', 'e50', 'e200'].includes(k) ? k : null));
  railWire(x, (k, v) => { if (k === 'c') st.c = v; x.draw() });
  return () => {
    // SW7 A: the card's "Up <range>" column (cards/br.ts breadthTable: every sector file counted, nothing shown before all are in)
    const usp = x.c.S.btU ? rangeOn(x.c, x.c.S.btU, '').sp : null, ur = usp ? rangeRet(x.c, usp) : null, uret = ur && ur.state === 'ready' ? ur.ret : null;
    // E-11: each cell keeps its count (n of N) for the card's "Stock count" mode
    const E = D.E, row = (n: string) => { const ms = D.members(n), cn: Record<string, [number, number]> = {}, u = (h: 'r1d' | 'r5d' | 'r1m', k: string) => { const a = audOf(x.c, n, h); cn[k] = [a.u, a.N]; return M.share(a.u, a.N) }, l = M.breadthLine(D.breadth(n), 50);
      const uc = uret ? (() => { const a = audRange(x.c, n, uret); cn.uC = [a.u, a.N]; return M.share(a.u, a.N) })() : null, fl = (k: 'e50' | 'e200') => { const f = M.flagShare(ms.map(q => q[k])); cn[k] = [f.a, f.n]; return f.p };
      return { n, sn: nmB(D, n), k: ms.length, u1: u('r1d', 'u1'), u5: u('r5d', 'u5'), u21: u('r1m', 'u21'), uC: uc, e50: fl('e50'), e200: fl('e200'), de: M.minus(l[E], l[E - 5]), cn } };
    const uLab = usp ? esc(M.rangeShort(D.dates[usp.b], D.dates[usp.e], D.ref)) : '';
    x.el.rail.innerHTML = seg('c', W.brT.show, [['pct', '%'], ['cnt', W.brT.count]], st.c) + `<span class="g"><span class="plab">${esc(M.dateIn(D.dates[E], D.ref))} · green ≥ 50%</span></span>`;
    x.win.setTitle(W.brT.title, `Breadth of every sector, the stocks behind it · ${M.dateIn(D.dates[E], D.ref)}`);
    x.el.lt.textContent = '% of stocks up and above their EMAs'; x.el.ls.textContent = W.xv.ctrlAdds;
    const hc = (k: string, label: string, name: string) => ({ k, label, name, w: 60, html: (r: any) => (st.c === 'cnt' && fin(r[k]) && r.cn?.[k] ? `<td class="hc" style="${heat(r[k], 50, 50, 0)}">${r.cn[k][0]}<small>/${r.cn[k][1]}</small></td>` : hcell(r[k])) });
    table(x, x.el.lb, { id: 'bt-l', key: r => r.n, def: { k: 'e50', dir: -1 }, note: x.el.ln, cls: 'hm',
      cols: [secCol(D, st, 118), hc('u1', 'Up<br>1D', 'Up 1D'), hc('u5', 'Up<br>1W', 'Up 1W'), hc('u21', 'Up<br>1M', 'Up 1M'), ...(usp ? [{ k: 'uC', label: `Up<br>${uLab}`, name: 'Up ' + uLab, w: 74, html: (r: any) => (uret ? hc('uC', '', '').html(r) : `<td>${ur && ur.state === 'loading' ? '…' : '—'}</td>`) }] : []), hc('e50', '&gt;<br>EMA50', 'Above EMA50'), hc('e200', '&gt;<br>EMA200', 'Above EMA200'),
        { k: 'de', label: 'Δ EMA50<br>1W', name: 'Δ EMA50 1W', w: 70, html: r => tdNum(r.de, q => M.ppx(q, 0) + ' pp') }, { k: 'k', label: 'Stocks', w: 56, html: r => tdNum(r.k, q => String(q), false) }],
      rows: () => D.names.map(row), foot: () => [row(D.market)], on: r => isHi(st, r.n), onRow: pick1(st, x) });
    const chosen = chosenOf(st), rows = dayStocks(x, secsOf(D, chosen)).map(r => ({ ...r, rC: uret ? uret.get(r.t) ?? null : null }));
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => nmB(D, n)).join(' + ')}`; x.el.tbs.textContent = `${rows.length} · returns and the distance from their EMAs on ${M.dateIn(D.dates[E], D.ref)}`;
    table(x, x.el.tw, { id: 'bt-r', key: r => r.t, def: { k: 'd50', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n,
      cols: [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: tick }, stkSec(D, st),
        { k: 'r1d', label: 'Return<br>1D', name: 'Return 1D', w: 66, html: r => tdNum(r.r1d, pctS) }, { k: 'r5d', label: 'Return<br>1W', name: 'Return 1W', w: 66, html: r => tdNum(r.r5d, pctS) }, { k: 'r1m', label: 'Return<br>1M', name: 'Return 1M', w: 66, html: r => tdNum(r.r1m, pctS) },
        ...(usp ? [{ k: 'rC', label: `Return<br>${uLab}`, name: 'Return ' + uLab, w: 80, html: (r: any) => tdNum(r.rC, pctS) }] : []),
        { k: 'e50', label: 'vs<br>EMA50', name: 'vs EMA50', w: 74, l: true, txt: true, html: r => tdText(tag(r.e50 == null ? null : r.e50 === 1)) }, { k: 'd50', label: 'Distance<br>EMA50', name: 'Distance EMA50', w: 74, html: r => tdNum(r.d50, pctS) },
        { k: 'e200', label: 'vs<br>EMA200', name: 'vs EMA200', w: 76, l: true, txt: true, html: r => tdText(tag(r.e200 == null ? null : r.e200 === 1)) }, { k: 'd200', label: 'Distance<br>EMA200', name: 'Distance EMA200', w: 76, html: r => tdNum(r.d200, pctS) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

/* ===================== Breadth by sector ===================== */
export const baWin: XDef = { mode: 'table', open(x) {
  const D = x.D, st = pickOf(x, { md: ['ema', 'ihsg', 'pos'].includes(x.c.S.brM) ? x.c.S.brM : 'ema', sel: startSel(x), extra: [] as string[], pick: null as string | null });
  railWire(x, (k, v) => { st.md = v; x.draw() });
  return () => {
    const ih5 = M.ret(D.IH, D.E, D.P('1W')), ok = (r: M.Row): boolean | null => (st.md === 'ema' ? (r.e50 == null ? null : r.e50 === 1) : !fin(r.r5d) ? null : st.md === 'ihsg' ? fin(ih5) && (r.r5d as number) > ih5 : (r.r5d as number) > 0);
    const lab = st.md === 'ema' ? 'above EMA50' : st.md === 'ihsg' ? `5D above ${D.market} (${M.pct(ih5, 1)})` : '5D return positive';
    x.el.rail.innerHTML = seg('md', 'Measure', [['ema', 'Above EMA50'], ['ihsg', `5D vs ${D.market}`], ['pos', '5D up']], st.md);
    x.win.setTitle(W.brA.title, `How much of each sector takes part · ${M.dateIn(D.dates[D.E], D.ref)}`);
    const row = (n: string) => { const f = D.members(n).map(ok).filter(q => q !== null) as boolean[], a = f.filter(Boolean).length; return { n, sn: nmB(D, n), v: M.share(a, f.length), a, k: f.length } };
    x.el.lt.textContent = 'Share of each sector'; x.el.ls.textContent = `tick = 50% · ${W.xv.ctrlAdds}`;
    table(x, x.el.lb, { id: 'ba-l', key: r => r.n, def: { k: 'v', dir: -1 }, note: x.el.ln,
      cols: [secCol(D, st), { k: 'v', label: () => `% ${st.md === 'ema' ? 'above EMA50' : st.md === 'ihsg' ? `beat ${esc(D.market)} 5D` : 'up 5D'}`, name: 'Share', w: 190,
          html: r => (fin(r.v) ? `<td class="bar"><span class="bt"><i style="left:0;width:${r.v}%;background:${r.v > 50 ? 'var(--up)' : 'var(--down)'}"></i><s class="half"></s></span><b>${sh0(r.v)}</b></td>` : '<td>—</td>') },
        { k: 'a', label: 'Stocks', w: 70, html: r => `<td>${r.a} of ${r.k}</td>` }],
      rows: () => D.names.map(row), foot: () => [row(D.market)], on: r => isHi(st, r.n), onRow: pick1(st, x) });
    const chosen = chosenOf(st), rows = dayStocks(x, secsOf(D, chosen)).map(r => { const o = ok(r); return { ...r, ok: o == null ? null : o ? 1 : 0, ex: M.minus(r.r5d, ih5) } });
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => nmB(D, n)).join(' + ')}`; x.el.tbs.textContent = `${rows.filter(r => r.ok === 1).length} of ${rows.filter(r => r.ok != null).length} ${lab}`;
    table(x, x.el.tw, { id: 'ba-r', key: r => r.t, def: { k: 'ok', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n,
      cols: [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: tick }, stkSec(D, st), { k: 'ok', label: 'Counts as', w: 92, l: true, txt: true, html: r => tdText(tag(r.ok == null ? null : r.ok === 1, 'Yes', 'No')) },
        { k: 'd50', label: 'Distance<br>EMA50', name: 'Distance EMA50', w: 76, html: r => tdNum(r.d50, pctS) }, { k: 'r5d', label: 'Return<br>5D', name: 'Return 5D', w: 66, html: r => tdNum(r.r5d, pctS) },
        { k: 'ex', label: () => `5D vs<br>${esc(D.market)}`, name: `5D vs ${D.market}`, w: 70, html: r => tdNum(r.ex, ppS) }, { k: 'r1m', label: 'Return<br>1M', name: 'Return 1M', w: 66, html: r => tdNum(r.r1m, pctS) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

/* ===================== Advancers and decliners ===================== */
export const bnWin: XDef = { mode: 'table', leftW: 460, open(x) {
  const D = x.D, HL: Record<string, string> = { r1d: '1D', r5d: '1W', r1m: '1M' };
  // SW7 A: the card's Custom range (cards/br.ts adPeriod: every sector file counted) as the window's "Custom" choice, chosen
  const ad = adPeriod(x.c), sp = ad.H === 'C' ? ad.sp : null, cr: XCustom | null = sp ? { b: sp.b, e: sp.e, label: sp.label } : null;
  const st = pickOf(x, { h: cr ? 'C' : ['r1d', 'r5d', 'r1m'].includes(x.c.S.adH) ? x.c.S.adH : 'r1d', sel: startSel(x), extra: [] as string[], pick: null as string | null });
  railWire(x, (k, v) => { st.h = v; x.draw() });
  const lb = x.el.lb;
  lb.onclick = e => { const r = (e.target as Element).closest('.xv-ar') as HTMLElement | null; if (!r) return; const n = r.dataset.n as string; if (e.ctrlKey || e.metaKey) addTo(st, n); else if (choose(st, n)) st.pick = null; x.draw() };
  lb.onkeydown = e => { const r = (e.target as Element).closest('.xv-ar') as HTMLElement | null; if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); r.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: e.ctrlKey, metaKey: e.metaKey })) } };
  return () => {
    const C = st.h === 'C' && sp, rr = C ? rangeRet(x.c, sp) : null, cret = rr && rr.state === 'ready' ? rr.ret : null, wait = C && !cret ? (rr && rr.state === 'loading' ? W.rsL.loading : W.rsL.failed) : null;
    const hz = C ? sp.label : HL[st.h], P = st.h === 'r1d' ? 1 : C ? 0 : D.P(hz), chosen = chosenOf(st);
    const cnt = (n: string) => (C ? (cret ? audRange(x.c, n, cret) : { u: 0, f: 0, d: 0, N: 0, of: 0 }) : audOf(x.c, n, st.h as 'r1d' | 'r5d' | 'r1m'));
    x.el.rail.innerHTML = seg('h', W.xv.period, [['r1d', '1D'], ['r5d', '1W'], ['r1m', '1M'], ...customOpt(cr)], st.h);
    x.win.setTitle(W.brN.title, `Stocks up, unchanged and down per sector · ${M.dateIn(D.dates[D.E], D.ref)}`);
    x.el.lt.textContent = 'Up, unchanged and down';
    const rs = D.names.map(n => ({ n, ...cnt(n) })).filter(r => r.N > 0).sort((a, b) => b.u / b.N - a.u / a.N);
    // UD242 A (E-11): the market's row first, as on the card, and the card's note of how many stocks have a return
    const all = { n: D.market, ...cnt(D.market) } as ReturnType<typeof cnt> & { n: string; series?: boolean };
    if (all.N > 0) rs.unshift(all);
    x.el.ls.textContent = `over ${hz} · ${all.series ? W.brN.den1d : W.brN.den(hz, all.N, all.of)} · ${W.xv.ctrlAdds}`;
    // the card's bars (cards/br.ts brN) at their own size: a highlighted sector ringed in ink, another drawn one by its colour (RF13)
    lb.innerHTML = `<div class="xv-adr" data-chart>${rs.map(r => { const sc = colOf(st, r.n), on = isHi(st, r.n), pc = (v: number) => (v / r.N) * 100;
      const tip = `<b>${esc(r.n)}</b><br>up ${r.u} · unchanged ${r.f} · down ${r.d} of ${r.N} over ${esc(hz)}<br><span class="mut">${esc(W.xv.clickLine)}</span>`;
      return `<div class="xv-ar${on ? ' on' : ''}${r.n === D.market ? ' all' : ''}" data-n="${esc(r.n)}" role="button" tabindex="0" aria-pressed="${on}" data-tip="${esc(tip)}"${sc && !on ? ` style="box-shadow:inset 3px 0 0 ${sc}"` : ''}><span class="nm">${esc(nmB(D, r.n))}</span><span class="xv-stk3"><i class="u" style="width:${pc(r.u)}%">${pc(r.u) >= 8 ? r.u : ''}</i><i class="f" style="width:${pc(r.f)}%">${pc(r.f) >= 8 ? r.f : ''}</i><i class="d" style="width:${pc(r.d)}%">${pc(r.d) >= 8 ? r.d : ''}</i><s class="half"></s></span><b>${sh0(pc(r.u))}</b></div>` }).join('')}</div>`
      + `<div class="xv-lgd"><span><i style="background:var(--up)"></i>Up</span><span><i style="background:var(--gray-300,#d4d4d4)"></i>Unchanged</span><span><i style="background:var(--down)"></i>Down</span><span>tick = 50%</span></div>`;
    x.el.ln.hidden = true;
    const per = (a: N[]): N => (C ? M.retAt(a, sp.b, sp.e) : M.ret(a, D.E, P)), ihR = per(D.IH), rows = dayStocks(x, secsOf(D, chosen)).map(r => { const v = (C ? (cret ? cret.get(r.t) ?? null : null) : r[st.h as 'r1d']) as N; return { ...r, v, sg: fin(v) ? (Math.abs(v) < 1e-9 ? 0 : v > 0 ? 1 : -1) : null, vs: M.minus(v, per(D.sec(r.sec))), ex: M.minus(v, ihR) } });
    const c = (s: number) => rows.filter(r => r.sg === s).length;
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => nmB(D, n)).join(' + ')}`; x.el.tbs.textContent = wait || `up ${c(1)} · unchanged ${c(0)} · down ${c(-1)} over ${hz}`;
    table(x, x.el.tw, { id: 'bn-r', key: r => r.t, def: { k: 'v', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n,
      cols: [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: tick }, stkSec(D, st),
        { k: 'sg', label: () => `Over ${hz}`, name: 'Status', w: 96, l: true, txt: true, html: r => tdText(r.sg == null ? '—' : `<span class="xv-qt" style="--qc:${r.sg > 0 ? 'var(--up)' : r.sg < 0 ? 'var(--down)' : 'var(--text-3)'}">${r.sg > 0 ? 'Up' : r.sg < 0 ? 'Down' : 'Unchanged'}</span>`) },
        { k: 'v', label: () => `Return<br>${hz}`, name: 'Return', w: 70, html: r => tdNum(r.v, pctS) }, { k: 'vs', label: 'vs<br>sector', name: 'vs sector', w: 70, html: r => tdNum(r.vs, ppS) },
        { k: 'ex', label: () => `vs<br>${esc(D.market)}`, name: `vs ${D.market}`, w: 70, html: r => tdNum(r.ex, ppS) }, { k: 'w', label: basisHead(D), name: basisName(D), w: 84, html: r => tdNum(r.w, q => M.weightText(D.weightBasis, q), false) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

/* ===================== Stock detail ===================== */
export const bdWin: XDef = { mode: 'table', open(x) {
  const D = x.D, st = pickOf(x, { n: x.c.S.bhM === 200 ? 200 : 50, f: ['up', 'dn'].includes(x.c.S.bdF) ? x.c.S.bdF : 'all', sel: startSel(x), extra: [] as string[], pick: null as string | null });
  // UD242 A: the card's sort of its stocks and its search
  seedSort(x, 'bd-r', x.c.S.bdS, null); if (x.c.S.bdQ.trim()) { x.q = x.c.S.bdQ.trim().toUpperCase(); x.el.q.value = x.c.S.bdQ }
  railWire(x, (k, v) => { if (k === 'n') st.n = +v; else st.f = v; x.draw() });
  return () => {
    const lab = `EMA${st.n}`, k50 = st.n === 50, ab = (r: M.Row) => (k50 ? r.e50 : r.e200), ds = (r: M.Row) => (k50 ? r.d50 : r.d200);
    x.el.rail.innerHTML = seg('n', 'Status vs', [['50', 'EMA50'], ['200', 'EMA200']], String(st.n)) + seg('f', W.xv.show, [['all', 'All'], ['up', 'Above'], ['dn', 'Below']], st.f);
    x.win.setTitle(W.brD.title, `Each stock’s close against its EMAs · ${M.dateIn(D.dates[D.E], D.ref)}`);
    const med = (v: number[]) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
    const row = (n: string) => { const ms = D.members(n), a = ms.filter(r => ab(r) === 1).length, b = ms.filter(r => ab(r) === 0).length; return { n, sn: nmB(D, n), a, b, p: M.share(a, a + b), md: med(ms.map(ds).filter(fin) as number[]) } };
    x.el.lt.textContent = 'Above and below per sector'; x.el.ls.textContent = W.xv.ctrlAdds;
    table(x, x.el.lb, { id: 'bd-l', key: r => r.n, def: { k: 'p', dir: -1 }, note: x.el.ln,
      cols: [secCol(D, st), { k: 'a', label: 'Above', w: 58, html: r => `<td class="up">${r.a}</td>` }, { k: 'b', label: 'Below', w: 58, html: r => `<td class="down">${r.b}</td>` },
        { k: 'p', label: () => `Above<br>${lab}`, name: 'Above', w: 70, html: r => tdNum(r.p, sh0, false) }, { k: 'md', label: 'Median<br>distance', name: 'Median distance', w: 76, html: r => tdNum(r.md, pctS) }],
      rows: () => D.names.map(row), foot: () => [row(D.market)], on: r => isHi(st, r.n), onRow: pick1(st, x) });
    const chosen = chosenOf(st), all = dayStocks(x, secsOf(D, chosen)).map(r => ({ ...r, ab: ab(r), since: k50 ? r.since50 : r.since200, ...daysOf(x, k50 ? r.since50 : r.since200, k50 ? r.days50 : r.days200, ab(r)) }));
    const rows = all.filter(r => st.f === 'all' || (st.f === 'up' ? r.ab === 1 : r.ab === 0));
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => nmB(D, n)).join(' + ')}`; x.el.tbs.textContent = `${all.filter(r => r.ab === 1).length} of ${all.filter(r => r.ab != null).length} above ${lab} · Days = sessions since the last cross`;
    table(x, x.el.tw, { id: 'bd-r', key: r => r.t, def: { k: k50 ? 'd50' : 'd200', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => 'No stock in this selection',
      cols: [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: tick }, stkSec(D, st), { k: 'ab', label: () => `vs ${lab}`, name: 'Status', w: 84, l: true, txt: true, html: r => tdText(tag(r.ab == null ? null : r.ab === 1)) },
        { k: 'd50', label: 'vs<br>EMA50', name: 'vs EMA50', w: 66, html: r => tdNum(r.d50, pctS) }, { k: 'd200', label: 'vs<br>EMA200', name: 'vs EMA200', w: 70, html: r => tdNum(r.d200, pctS) },
        { k: 'since', label: 'Since', w: 72, html: r => `<td>${r.since ? esc(M.dateIn(r.since, D.ref)) : '—'}</td>` }, { k: 'dy', label: 'Days', w: 54, html: r => tdNum(r.dy, q => String(q), false) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };
