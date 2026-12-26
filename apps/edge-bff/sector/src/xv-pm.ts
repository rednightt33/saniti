/* EXEC-SECTOR-WINDOWS: the Pair matrix tab's expand windows (mockup verification/sector/mockups/EDGE_mockup_sector_pm_windows.html,
   the user's decisions in PLAN.md SECTOR-SUBPANEL-WINDOWS):
   - Sector pair matrix: the card's matrix at its own cell size (left), the stocks of the chosen pair (right, a table only);
   - Pair ratio: the pairs furthest from their mean (left), the ratio A / B with its band (chart), the stocks of A and B
     over the chart's view (table);
   - Beta and correlation: the sectors (left), the chosen sectors' stocks on beta x correlation (chart, opsi 2), the stocks
     in the chart's view (table);
   - Stretched pairs: the pairs by their return gap, the 1M leader first (left), the stocks behind the gap (right).
   The figures are the cards' own (cards/pm.ts: pair, M.ratioBand, M.beta, M.corr on daily returns); a stock's share of a
   spread is its contribution to its sector's basket (SECTOR_FORMULAS.md section 3), A positive and B negative. */
import * as M from './model.ts';
import { calc, customSpan, shown } from './ctx.ts';
import { pair, pairOrder, rankBy } from './cards/pm.ts';
import { corrHeat, esc, heat, sortLine, sortTh, sortWire } from './ui.ts';
import { W, byWeight } from './words.ts';
import { addTo, pickOf, isHi, anyHi, chosenOf, dropLine, lineKind, secC, seedSort, seedExtra, basketNote, choose, headW, colOf, customOpt, legend, lineChart, railWire, scatterChart, seg, stocksOf, sw, table, tdNum, tdText, tdTicker, type XCustom, type XDef, type XPoint, type XSeries, type XV } from './xv.ts';

type N = M.N;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const f2 = (v: number) => { const r = +v.toFixed(2); return (r < 0 ? '−' : '') + Math.abs(r).toFixed(2) }, pctS = (v: number) => M.pct(v, 1), ppS = (v: number) => M.pp(v, 1), pp2 = (v: number) => M.pp(v, 2);
const tick = (r: any) => tdTicker(r.t, r.n);
/** the stocks of the two sides of a pair over the sessions a..b: return, against its own sector, its weight at the start and
    its share of the spread (its basket contribution, side A positive, side B negative) */
function sides(x: XV, A: string, B: string, a: number, b: number, lab: [string, string]) {
  const D = x.D, S2 = stocksOf(x, [A, B]);
  const bk = Object.fromEntries(Object.entries(S2.files).map(([n, f]) => [n, M.basket(f, D.dates, a, b, t => D.members(n).find(r => r.t === t)?.w ?? null)]));
  const rows = S2.list.map(s => { const sg = s.sec === A ? 1 : -1, r = M.retAt(s.c, a, b), q = bk[s.sec]?.rows.get(s.t); return { ...s, side: s.sec === A ? lab[0] : lab[1], r, vs: M.minus(r, M.retAt(D.sec(s.sec), a, b)), s: q ? q.s : null, ct: q ? sg * q.c : null } });
  // the shares add up to the baskets' A − B, written beside the official indexes' (SECTOR-QA-20261214 D-04, H-02)
  const basket = basketNote(D, [{ n: A, bk: bk[A] ?? null, ix: M.retAt(D.sec(A), a, b) }, { n: B, bk: bk[B] ?? null, ix: M.retAt(D.sec(B), a, b) }], true);
  return { rows, note: S2.note, basket };
}
const sideCols = (D: M.Data, hz: () => string) => [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: tick },
  { k: 'side', label: 'Side', w: 124, l: true, txt: true, html: (r: any) => tdText(`<b class="xv-side">${esc(r.side)}</b> ${esc(D.short(r.sec))}`) },
  { k: 'r', label: () => `Return<br>${hz()}`, name: 'Return', w: 72, html: (r: any) => tdNum(r.r, pctS) }, { k: 'vs', label: 'vs own<br>sector', name: 'vs own sector', w: 72, html: (r: any) => tdNum(r.vs, ppS) },
  { k: 's', label: 'Weight', w: 64, html: (r: any) => tdNum(r.s, q => q.toFixed(1) + '%', false) }];
const shareCol = (label: string) => ({ k: 'ct', label, name: label.replace('<br>', ' '), w: 86, html: (r: any) => `<td class="${fin(r.ct) ? M.clsText(r.ct, pp2(r.ct)) : ''}"><b>${fin(r.ct) ? esc(pp2(r.ct)) : '—'}</b></td>` });
const corrOf = (a: N[], b: N[], i0: number, i1: number) => M.corr(M.dailyRets(a, i0, i1), M.dailyRets(b, i0, i1));

/* ===================== Sector pair matrix ===================== */
export const pmWin: XDef = { mode: 'table', open(x) {
  const D = x.D, p0 = pair(x.c), HZ: [number, string][] = [[D.P('1W'), '1W'], [D.P('1M'), '1M'], [D.P('3M'), '3M'], [D.P('6M'), '6M']];
  // SW7 A: the card's Custom spread range (calc().span, as cards/pm.ts pmM) as the window's "Custom" choice, chosen
  const cs = x.c.S.pqP === 'C' ? calc(D).span('C', x.c.S.pqR, '1M') : null, cr: XCustom | null = cs?.custom ? { b: cs.b, e: cs.e, label: M.rangeLabel(D.dates[cs.b], D.dates[cs.e], D.ref) } : null;
  const hz0 = x.c.S.pqP === '5D' ? D.P('1W') : x.c.S.pqP === '3M' ? D.P('3M') : D.P('1M');
  const st = { mode: x.c.S.pqM === 'co' ? 'co' : 'sp', hz: hz0, hzc: !!cr, w: [20, 60, 120].includes(x.c.S.pqW) ? x.c.S.pqW : 60, a: p0.a, b: p0.b, chosen: !p0.auto, pick: null as string | null };
  // UD79 1A: a second click on the chosen pair returns to the automatic one (the pair furthest from its mean), never to none
  const auto = pair({ ...x.c, S: { ...x.c.S, pmA: null, pmB: null } } as typeof x.c);
  /* RF14 (the user 2026-12-17: "add sort table function column - multi"): a click on a column's head sorts the rows by that
     column's values (UI_TABLES_LAYOUT T9: up to three keys, their ranks added, "Ranked by … · Clear sort"); the columns stay
     where they are. The window starts on the card's keys (UD242 A) and keeps its own */
  seedSort(x, 'pm-l', x.c.S.pqS, null);
  railWire(x, (k, v) => { if (k === 'mode') st.mode = v; else if (k === 'hz') { st.hzc = v === 'C'; if (!st.hzc) st.hz = +v } else (st as any)[k] = +v; x.draw() });
  const lb = x.el.lb;
  lb.onclick = e => { const td = (e.target as Element).closest('td.mc') as HTMLElement | null; if (!td || td.dataset.r === td.dataset.c) return; const r = td.dataset.r as string, c = td.dataset.c as string;
    if (st.chosen && r === st.a && c === st.b) { st.a = auto.a; st.b = auto.b; st.chosen = false } else { st.a = r; st.b = c; st.chosen = true } st.pick = null; x.draw() };
  return () => {
    const c1 = st.hzc && cr, b0 = c1 ? cr.b : D.E - st.hz, e0 = c1 ? cr.e : D.E;
    const hzL = c1 ? cr.label : (HZ.find(h => h[0] === st.hz) || ['', st.hz + 'D'])[1] as string, rs: Record<string, N> = {}, SR: Record<string, N[]> = {};
    D.names.forEach(n => { rs[n] = M.retAt(D.sec(n), b0, e0); SR[n] = M.dailyRets(D.sec(n), D.E - st.w, D.E) });
    const val = (r: string, c: string): N => (st.mode === 'sp' ? M.minus(rs[r], rs[c]) : M.corr(SR[r], SR[c]));
    // UD242 A (D-07): the card's order (by return or average correlation, then the card's header sort)
    const avg: Record<string, number> = {};
    if (st.mode === 'co') D.names.forEach(r => { const v = D.names.filter(c => c !== r).map(c => val(r, c)).filter((z): z is number => z != null); avg[r] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : -Infinity });
    const SK = (x.sorts['pm-l'] = M.sortKeep(x.sorts['pm-l'] || [], k => D.names.includes(k)));
    const { rows: ordR, cols: ordC } = pairOrder(D.names, val, st.mode, rs, avg, SK);
    x.el.rail.innerHTML = seg('mode', W.xv.show, [['sp', 'Spread'], ['co', 'Correlation']], st.mode) + seg('hz', 'Spread over', [...HZ.map(([n, l]) => [String(n), l] as [string, string]), ...customOpt(cr)], st.hzc ? 'C' : String(st.hz)) + seg('w', 'Correlation over', [['20', '20D'], ['60', '60D'], ['120', '120D']], String(st.w));
    x.win.setTitle(W.pmM.title, `Spread or correlation of every sector pair, the stocks of the chosen one · ${M.dateIn(D.dates[D.E], D.ref)}`);
    x.el.lt.textContent = 'Every pair'; x.el.ls.textContent = W.xv.pairCell;
    const cap = Math.max(0, ...D.names.flatMap(r => D.names.filter(c => c !== r).map(c => Math.abs(val(r, c) ?? 0)))) || 1;
    // the card's matrix (cards/pm.ts pmM) at one cell size: a row's name, then one column per sector (its short code, the name on hover)
    // each column as wide as its sector's code (SECTOR-QA-20261214 D-06: "NonCyc" and "Energy" were cut at 44 px)
    // RF14: a sort mark that does not fit beside a code goes under it (the head is two lines at most, sector.css .xv-pmx), so a
    // click never widens or moves the columns (T9, T1)
    const cw = Math.max(44, Math.ceil(Math.max(...D.names.map(c => headW(esc(D.abbr(c)))))) + 14), nw = 104;
    lb.innerHTML = `<table class="xv-pmx" data-chart style="width:${nw + cw * ordC.length}px"><colgroup><col style="width:${nw}px">${ordC.map(() => `<col style="width:${cw}px">`).join('')}</colgroup><thead><tr><th class="l">${st.mode === 'sp' ? 'Row − column' : 'Correlation'}</th>${ordC.map(c => sortTh(SK, c, esc(D.abbr(c)), c === st.b ? 'hb' : '', W.pmM.sortBy(c))).join('')}</tr></thead><tbody>`
      + ordR.map(r => `<tr><th class="l${r === st.a ? ' ha' : ''}" title="${esc(r)}">${esc(D.short(r))}</th>${ordC.map(c => { if (r === c) return '<td class="mc dg" style="background:var(--surface-2)"></td>'; const v = val(r, c), on = st.chosen && r === st.a && c === st.b;
        const tip = `<b>${esc(D.short(r))} / ${esc(D.short(c))}</b><br>${st.mode === 'sp' ? `Spread ${hzL} ${esc(M.pp(v))}` : `Correlation ${st.w}D ${fin(v) ? f2(v) : '—'}`}<br><span class="mut">${esc(on ? W.xv.pairBack : W.xv.pairOpen)}</span>`;
        return `<td class="mc${on ? ' on' : ''}" data-r="${esc(r)}" data-c="${esc(c)}" data-k="${esc(r + '|' + c)}" tabindex="0" role="button" aria-pressed="${on}" aria-label="${esc(D.short(r) + ' vs ' + D.short(c))}" data-tip="${esc(tip)}" style="${fin(v) ? (st.mode === 'sp' ? heat(v, cap, 0, 1) : corrHeat(v, 2)) : ''}">${fin(v) ? esc(st.mode === 'sp' ? M.ppx(v, Math.abs(v) >= 10 ? 0 : 1) : f2(v)) : '—'}</td>` }).join('')}</tr>`).join('')
      + `</tbody></table><div class="xv-lgd"><span>${esc(st.mode === 'sp' ? 'Green = the row sector ahead of the column sector' : 'Darker = moves together')} · ${st.chosen ? 'chosen' : 'automatic'} pair: <b>${esc(D.short(st.a))}</b> (row) vs <b>${esc(D.short(st.b))}</b> (column)</span></div>`;
    sortWire(lb, SK, k => { x.sorts['pm-l'] = k; x.draw() }, { sel: 'th[data-k]' });
    const nt = sortLine(SK, k => D.short(k)); x.el.ln.innerHTML = nt; x.el.ln.hidden = !nt;
    sortWire(x.el.ln, SK, k => { x.sorts['pm-l'] = k; x.draw() }, { sel: '[data-none]' });
    const sd = sides(x, st.a, st.b, b0, e0, ['A', 'B']), co: Record<string, N[]> = { [st.a]: D.sec(st.b), [st.b]: D.sec(st.a) };
    const rows = sd.rows.map(r => ({ ...r, co: corrOf(r.c, co[r.sec], D.E - 60, D.E) }));
    x.el.tbt.textContent = `${st.chosen ? '' : W.xv.autoPair}${D.short(st.a)} (A) vs ${D.short(st.b)} (B)`; x.el.tbs.textContent = sd.note || [`${rows.length} stocks`, sd.basket].filter(Boolean).join(' · '); x.el.tbs.title = W.xv.shareTip;
    table(x, x.el.tw, { id: 'pm-r', key: r => r.t, def: { k: 'ct', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => sd.note || W.win.noRows,
      cols: [...sideCols(D, () => hzL), shareCol('Share of<br>the spread'), { k: 'co', label: 'Corr to<br>other side', name: 'Corr to the other side', w: 78, html: r => tdNum(r.co, f2, false) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

/* ===================== Pair ratio ===================== */
export const prWin: XDef = { mode: 'chart', open(x) {
  const D = x.D, p0 = pair(x.c), PP = ['3M', '6M', '1Y'];
  // SW7 A: the card's Custom period (calc().span, as cards/pm.ts ratioSpan) as the window's "Custom" choice, chosen
  const cs = x.c.S.prP === 'C' ? calc(D).span('C', x.c.S.prR, '6M') : null, cr: XCustom | null = cs?.custom ? { b: cs.b, e: cs.e, label: M.rangeLabel(D.dates[cs.b], D.dates[cs.e], D.ref) } : null;
  const st = { p: cr ? 'C' : PP.includes(x.c.S.prP) ? x.c.S.prP : '6M', a: p0.a, b: p0.b, chosen: !p0.auto, pick: null as string | null, va: 0, vb: 0 };
  const auto = pair({ ...x.c, S: { ...x.c.S, pmA: null, pmB: null } } as typeof x.c);
  // UD242 A: the lines the card's legend hides are hidden here (its ratio line is this window's 'r')
  x.c.S.prHid.forEach(k => { const id = k === 'v' ? 'r' : k === 'm' || k === 'b' ? k : null; if (id) x.off.add(id) });
  if (['r', 'm', 'b'].every(k => x.off.has(k))) x.off.clear();
  const MA = x.c.S.prMA || 50, lo = () => Math.max(MA, st.p === 'C' && cr ? cr.b : D.E - D.P(st.p)), hi = () => (st.p === 'C' && cr ? cr.e : D.E), reset = () => { st.va = lo(); st.vb = hi() };
  reset();
  railWire(x, (k, v) => { st.p = v; reset(); x.draw() });
  x.el.rail.addEventListener('click', e => { if (!(e.target as Element).closest('[data-swap]')) return; [st.a, st.b] = [st.b, st.a]; st.chosen = true; x.draw() });
  return () => {
    x.el.rail.innerHTML = seg('p', W.xv.period, [...PP.map(p => [p, p] as [string, string]), ...customOpt(cr)], st.p) + `<span class="g"><button type="button" class="btn sm" data-swap>Swap A and B</button></span>`;
    x.win.setTitle('Pair ratio', `A sector against another · ${M.dateIn(D.dates[D.E], D.ref)}`);
    const pairs: { a: string; b: string; z: number }[] = [];
    D.names.forEach((A, i) => D.names.forEach((B, j) => { if (j <= i) return; const z = M.pairZ(D.sec(A), D.sec(B), 60, D.E); if (fin(z)) pairs.push(z >= 0 ? { a: A, b: B, z } : { a: B, b: A, z: -z }) }));
    const mo = D.P('1M');
    x.el.lt.textContent = 'Pairs, furthest from their mean first'; x.el.ls.textContent = 'σ = distance of the ratio from its 60-session mean';
    table(x, x.el.lb, { id: 'pr-l', key: r => r.id, def: { k: 'z', dir: -1 }, note: x.el.ln,
      cols: [{ k: 'id', label: 'Pair (A ÷ B)', w: 196, l: true, txt: true, html: r => tdText(`<b>${esc(D.short(r.a))}</b> <span class="mut">÷</span> ${esc(D.short(r.b))}`) },
        { k: 'z', label: 'From mean<br>(σ)', name: 'From mean', w: 74, html: r => tdNum(r.z, f2, false) }, { k: 'sp', label: 'Spread<br>1M', name: 'Spread 1M', w: 72, html: r => tdNum(r.sp, ppS) },
        { k: 'co', label: 'Corr<br>60D', name: 'Corr 60D', w: 58, html: r => tdNum(r.co, f2, false) }],
      rows: () => pairs.map(p => ({ ...p, id: p.a + '|' + p.b, sp: M.minus(M.ret(D.sec(p.a), D.E, mo), M.ret(D.sec(p.b), D.E, mo)), co: corrOf(D.sec(p.a), D.sec(p.b), D.E - 60, D.E) })),
      on: r => st.chosen && ((r.a === st.a && r.b === st.b) || (r.a === st.b && r.b === st.a)), onRow: id => { const [a, b] = id.split('|');
        if (st.chosen && ((a === st.a && b === st.b) || (a === st.b && b === st.a))) { st.a = auto.a; st.b = auto.b; st.chosen = false } else { st.a = a; st.b = b; st.chosen = true } st.pick = null; x.draw() } });
    // the ratio and its band (the card's M.ratioBand over the period, MA sessions), on the series dates
    const i0 = lo(), i1 = hi(), band = M.ratioBand(D.sec(st.a), D.sec(st.b), i0, i1, MA), at = (a: N[]) => D.dates.map((_, i) => (i < i0 || i > i1 ? null : a[i - i0] ?? null));
    const R = at(band.v), Mn = at(band.m), Up = at(band.up), Dn = at(band.dn), rl = `${D.short(st.a)} ÷ ${D.short(st.b)}`;
    x.el.cht.textContent = 'Ratio A ÷ B'; x.el.chs.textContent = `start of the period = 100 · line up = A ahead · band = ${MA}-session mean ± 2σ`;
    legend(x, [{ id: 'r', t: `${rl} (line up = A ahead)` }, { id: 'm', t: `${MA}D mean`, dash: true }, { id: 'b', t: '±2σ band', c: '#c3c8d0' }]);
    lineChart(x, x.el.cv, { id: 'xv-pr', key: `${st.p}|${st.a}|${st.b}`, dates: D.dates, lo: i0, hi: i1, noZero: true, fmt: v => v.toFixed(1),
      series: () => [{ n: 'Band +2σ', a: Up, kind: 'thin', color: '#c3c8d0', lg: 'b' }, { n: 'Band −2σ', a: Dn, kind: 'thin', color: '#c3c8d0', lg: 'b' }, { n: `${MA}D mean`, a: Mn, kind: 'ih', lg: 'm' }, { n: rl, label: 'A ÷ B', a: R, kind: 'sel', lg: 'r' }] as XSeries[],
      view: (a, b) => { st.va = a; st.vb = b; x.draw() } });
    const sd = sides(x, st.a, st.b, st.va, st.vb, ['A', 'B']);
    x.el.tbt.textContent = `${st.chosen ? '' : W.xv.autoPair}${D.short(st.a)} (A) vs ${D.short(st.b)} (B)`; x.el.tbs.textContent = sd.note || [`${sd.rows.length} stocks · in view ${M.rangeLabel(D.dates[st.va], D.dates[st.vb], D.ref)}`, sd.basket].filter(Boolean).join(' · ');
    table(x, x.el.tw, { id: 'pr-r', key: r => r.t, def: { k: 'ct', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => sd.note || W.win.noRows,
      cols: [...sideCols(D, () => 'in view'), shareCol('Share of<br>the spread')], rows: () => sd.rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

/* ===================== Beta and correlation ===================== */
/** beta, its change from the window before, correlation, return and alpha of a series against an index over j0-j1 (br, bret:
    the index's daily returns and return there). SECTOR-QA-20261214 (H-06): a figure resting on fewer daily returns than the
    window holds (a stock listed later, closes missing) is marked: `cov` = the returns of this window, `covp` = those of the
    previous one (Δ beta). ERRORS M1461: the two were `n` and `np`; the window's rows spread these figures over a sector or a
    stock, whose `n` is its name, and every name read "120": no key here may be one a row names itself by (xv.test.ts) */
export function betaFigures(a: N[], bx: N[], j0: number, j1: number, br: N[], bret: N) {
  const W0 = j1 - j0, r = M.dailyRets(a, j0, j1), b = M.beta(r, br), rt = M.retAt(a, j0, j1), cov = M.pairedN(r, br); let db: N = null, covp = W0;
  if (j0 - W0 >= 1 && fin(b)) { const ra = M.dailyRets(a, j0 - W0, j0), rb = M.dailyRets(bx, j0 - W0, j0), bp = M.beta(ra, rb); covp = M.pairedN(ra, rb); db = fin(bp) ? b - bp : null }
  return { b, db, c: M.corr(r, br), r: rt, al: fin(rt) && fin(b) && fin(bret) ? rt - b * bret : null, cov, covp };
}
export const ptWin: XDef = { mode: 'chart', open(x) {
  const D = x.D, BM = D.series.index[x.c.S.btB] ? x.c.S.btB : D.market;
  // SW7 A: the card's Custom window (customSpan, as cards/pm.ts betaSpan) as the window's "Custom" choice, chosen
  const cb = x.c.S.btW === 'C' && x.c.S.btR ? customSpan(D, x.c.S.btR, '120D').s : null, cr: XCustom | null = cb ? { b: cb.base, e: cb.last, label: M.rangeLabel(D.dates[cb.base], D.dates[cb.last], D.ref) } : null;
  // D-09: the card's 1Y (252) is a choice of the window too; D-02: it opens on the pair's A (chosen or automatic, SECTOR_FORMULAS 8.4)
  const st = pickOf(x, { w: ['20', '60', '120', '252'].includes(x.c.S.btW) ? +x.c.S.btW : 60, wc: !!cr, sel: pair(x.c).a, extra: [] as string[], pick: null as string | null, peekT: null as string | null, inView: null as M.N[] | null });
  // UD242 A: the sectors in the card's order (its sort; its return column is this window's)
  seedSort(x, 'pt-l', x.c.S.btS, { k: 'b', dir: -1 }, k => (k === 'rt' ? 'r' : ['n', 'b', 'db', 'c', 'al'].includes(k) ? k : null));
  railWire(x, (k, v) => { st.wc = v === 'C'; if (!st.wc) st.w = +v; st.inView = null; x.draw() });
  x.lgClick = id => { if (!id.startsWith('x:')) return false; dropLine(st, id.slice(2)); st.inView = null; return true };
  return () => {
    const bx = D.series.index[BM] || D.IH, c1 = st.wc && cr, j0 = c1 ? cr.b : Math.max(1, D.E - st.w), j1 = c1 ? cr.e : D.E, W0 = j1 - j0, br = M.dailyRets(bx, j0, j1), bret = M.retAt(bx, j0, j1);
    const m = (a: N[]) => betaFigures(a, bx, j0, j1, br, bret);
    const part = (v: N, f: (q: number) => string, n: number, tone = true) => (fin(v) && n < W0 ? tdNum(v, f, tone).replace('<td class="', `<td data-tip="${esc(esc(W.xv.fewer(n, W0)))}" class="cov `).replace(/<\/td>$/, '<sup aria-hidden="true">*</sup></td>') : tdNum(v, f, tone));
    x.el.rail.innerHTML = seg('w', 'Window', [['20', '20D'], ['60', '60D'], ['120', '120D'], ['252', '1Y'], ...customOpt(cr)], st.wc ? 'C' : String(st.w));
    x.win.setTitle(`Beta and correlation to ${BM}`, `How the sectors and their stocks move with ${BM} · ${M.dateIn(D.dates[D.E], D.ref)}`);
    x.el.lt.textContent = 'Sectors'; x.el.ls.textContent = W.xv.ctrlAdds;
    const secCl = { k: 'n', label: 'Sector', w: 122, l: true, txt: true, html: (r: any) => tdText(`${sw(colOf(st, r.n))}${esc(D.short(r.n))}`) };
    const mcols = [{ k: 'b', label: 'Beta', w: 56, html: (r: any) => part(r.b, f2, r.cov, false) }, { k: 'db', label: 'Δ beta', w: 62, html: (r: any) => part(r.db, q => M.ppx(q, 2), Math.min(r.cov, r.covp)) },
      { k: 'c', label: 'Corr', w: 54, html: (r: any) => part(r.c, f2, r.cov, false) }, { k: 'al', label: 'Alpha', w: 70, html: (r: any) => part(r.al, ppS, r.cov) }, { k: 'r', label: 'Return', w: 66, html: (r: any) => tdNum(r.r, pctS) }];
    table(x, x.el.lb, { id: 'pt-l', key: r => r.n, def: { k: 'b', dir: -1 }, note: x.el.ln, cols: [secCl, ...mcols],
      rows: () => D.names.map(n => ({ n, ...m(D.sec(n)) })), on: r => isHi(st, r.n),
      onRow: (n, e) => { (e.ctrlKey || e.metaKey) ? addTo(st, n) : choose(st, n) && (st.pick = null); st.inView = null; x.draw() } });
    const chosen = chosenOf(st), S2 = stocksOf(x, chosen);
    const wt = (s: { sec: string; w: N }) => { const tot = D.members(s.sec).reduce((q, r) => q + (fin(r.w) ? (r.w as number) : 0), 0); return tot && fin(s.w) ? s.w / tot : 0 };
    const all = S2.list.map(s => ({ ...s, ...m(s.c), ws: wt(s) })).filter(s => fin(s.b) && fin(s.c));
    x.el.cht.textContent = 'Stocks on beta × correlation'; x.el.chs.textContent = `β = move per 1% ${BM} move · corr = how closely they move · size = ${byWeight(D.weightLabel)}`;
    // RF13: the table's sector's stocks in grey, every other highlighted sector's in its own colour (× takes it away)
    legend(x, [{ id: 's', t: D.short(st.sel), c: '#4b5563' }, ...chosen.filter(n => n !== st.sel).map(n => ({ id: 'x:' + n, t: D.short(n), c: secC(n), rm: true })), { id: 'sz', t: `size = ${byWeight(D.weightLabel)}`, c: '#d4d4d4', nt: true }]);
    const tipOf = (p: typeof all[0]) => `<b>${esc(p.t)}</b> · ${esc(p.n)} · ${esc(D.short(p.sec))}<br>Beta ${W0}D ${f2(p.b as number)}<br>Correlation ${f2(p.c as number)}<br>Alpha ${esc(M.pp(p.al, 1))}<br><span class="mut">${esc(W.xv.pick)}</span>`;
    // C-09: the 8 largest stocks named (by weight in their sector), as on the cards
    const big = new Set([...all].sort((p, q) => (q.ws ?? 0) - (p.ws ?? 0)).slice(0, 8).map(p => p.t));
    scatterChart(x, x.el.cv, { id: 'xv-pt', key: `${st.wc ? 'C' : st.w}|${chosen.join(',')}|${all.length}`, cx: 1, cy: 0.5, quads: ['High beta, tight', 'High beta, loose', 'Low beta, loose', 'Low beta, tight'], xt: `Beta to ${BM} (1 = moves as much as ${BM})`, yt: `Correlation to ${BM}`, fx: f2, fy: f2,
      points: () => all.map(p => { const own = p.sec !== st.sel, c = own ? secC(p.sec) : '#4b5563';
        return { n: p.t, x: p.b as number, y: p.c as number, r: 4 + Math.sqrt(p.ws) * 14, fill: c, op: 0.7, label: big.has(p.t) || p.t === st.peekT ? p.t : '', lc: 'var(--text-2)', lg: own ? 'x:' + p.sec : 's', tip: tipOf(p) } as XPoint }),
      sel: () => { const p = st.pick ? all.find(q => q.t === st.pick) : null; return p ? { n: p.t, x: p.b as number, y: p.c as number, r: 4 + Math.sqrt(p.ws) * 14, fill: '', label: p.t } : null },
      click: p => { st.pick = st.pick === p.n ? null : p.n; x.draw() },
      view: z => { st.inView = z ? [z.x0, z.x1, z.y0, z.y1] : null; x.draw() } });
    const iv = st.inView, rows = all.filter(p => !iv || ((p.b as number) >= iv[0] && (p.b as number) <= iv[1] && (p.c as number) >= iv[2] && (p.c as number) <= iv[3]));
    // D-02 (SECTOR_FORMULAS 8.4): the pair's A, written as such
    const pa = pair(x.c);
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => D.short(n)).join(' + ')}${st.sel === pa.a && !st.extra.length ? ` · A of the ${pa.auto ? 'automatic' : 'chosen'} pair` : ''}`;
    const few = rows.filter(p => p.cov < W0 || (fin(p.db) && p.covp < W0)).length;
    x.el.tbs.textContent = S2.note || `${iv ? W.xv.inView(rows.length, all.length) : W.xv.nOf(rows.length, all.length)} · from ${W0} daily returns${few ? W.xv.fewerNote(few) : ''}`;
    table(x, x.el.tw, { id: 'pt-r', key: r => r.t, def: { k: 'b', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => S2.note || (iv ? 'No stock in the chart’s view' : W.win.noRows),
      cols: [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: tick }, { k: 'sec', label: 'Sector', w: 96, l: true, txt: true, html: (r: any) => tdText(`${sw(colOf(st, r.sec))}${esc(D.short(r.sec))}`) }, ...mcols,
        { k: 'ws', label: 'Weight', w: 64, html: r => tdNum(r.ws * 100, q => q.toFixed(1) + '%', false) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() }, onPeek: t => { if (st.peekT !== t) { st.peekT = t; x.repaint() } } });
  };
} };

/* ===================== Stretched pairs ===================== */
export const psWin: XDef = { mode: 'table', open(x) {
  const D = x.D, mo = D.P('1M'), HZ: [number, string][] = [[3, '3D'], [D.P('1W'), '1W'], [mo, '1M'], [D.P('3M'), '3M']];
  const h0 = HZ.find(h => h[1] === x.c.S.stH);
  // SW7 A: the card's Custom "Rank by" range (cards/pm.ts rankBy) as the window's "Custom" choice, chosen
  const rb = rankBy(x.c), cr: XCustom | null = rb.custom ? { b: rb.b, e: rb.e, label: rb.label } : null;
  // UD242 A (D-10): the page's chosen pair is the window's chosen one while the list holds it
  const pg = pair(x.c);
  const st = { hz: h0 ? h0[0] : mo, hzc: !!cr, show: ['up', 'dn'].includes(x.c.S.stF) ? x.c.S.stF : 'all', a: (pg.auto ? null : pg.a) as string | null, b: (pg.auto ? null : pg.b) as string | null, chosen: !pg.auto, pick: null as string | null };
  railWire(x, (k, v) => { if (k === 'hz') { st.hzc = v === 'C'; if (!st.hzc) st.hz = +v } else st.show = v; x.draw() });
  return () => {
    const c1 = st.hzc && cr, b0 = c1 ? cr.b : D.E - st.hz, e0 = c1 ? cr.e : D.E, hzL = c1 ? cr.label : (HZ.find(h => h[0] === st.hz) || ['', st.hz + 'D'])[1] as string, rr = (n: string, k: number) => M.ret(D.sec(n), D.E, k);
    const all: { a: string; b: string; gap: N; g1: N; still: boolean; co: N; id: string; ag: N }[] = [];
    D.names.forEach((A, i) => D.names.forEach((B, j) => { if (j <= i) return; const m1 = M.minus(rr(A, mo), rr(B, mo)), [L, G] = (m1 ?? 0) >= 0 ? [A, B] : [B, A], gap = M.minus(M.retAt(D.sec(L), b0, e0), M.retAt(D.sec(G), b0, e0));
      all.push({ a: L, b: G, gap, g1: fin(m1) ? Math.abs(m1) : null, still: (gap ?? 0) > 0, co: corrOf(D.sec(L), D.sec(G), D.E - 60, D.E), id: L + '|' + G, ag: fin(gap) ? Math.abs(gap) : null }) }));
    // ranked by 1M the 1M leader is never behind: the filter has nothing to tell and is off, as on the card (cards/pm.ts stretched)
    const same = b0 === D.E - mo && e0 === D.E, show = same ? 'all' : st.show;
    const list = all.filter(p => show === 'all' || (show === 'up' ? p.still : !p.still));
    // the automatic pair: the widest gap of the list; a chosen pair stays while the list holds it (UD79 1A: a second click returns here)
    const top = [...list].sort((p, q) => (q.ag ?? -1) - (p.ag ?? -1))[0];
    if (st.chosen) { const q = list.find(p => (p.a === st.a && p.b === st.b) || (p.a === st.b && p.b === st.a)); if (q) { st.a = q.a; st.b = q.b } }      // the list names the 1M leader first
    if (!st.chosen || !list.some(p => p.a === st.a && p.b === st.b)) { st.a = top ? top.a : null; st.b = top ? top.b : null; st.chosen = false }
    x.el.rail.innerHTML = seg('hz', 'Rank by', [...HZ.map(([n, l]) => [String(n), l] as [string, string]), ...customOpt(cr)], st.hzc ? 'C' : String(st.hz)) + seg('show', W.xv.show, [['all', 'All'], ['up', 'Leader still ahead'], ['dn', 'Leader behind']], show);
    if (same) x.el.rail.querySelectorAll<HTMLButtonElement>('[data-rail="show"] button:not([data-v="all"])').forEach(b => { b.disabled = true; b.title = W.pmS.disabled });
    x.win.setTitle(W.pmS.title, `The sector pairs furthest apart and the stocks behind the gap · ${M.dateIn(D.dates[D.E], D.ref)}`);
    x.el.lt.textContent = 'Pairs by their return gap'; x.el.ls.textContent = W.xv.pairLeader;
    table(x, x.el.lb, { id: 'ps-l', key: r => r.id, def: { k: 'ag', dir: -1 }, note: x.el.ln,
      cols: [{ k: 'id', label: 'Pair (1M leader first)', w: 200, l: true, txt: true, html: r => tdText(`<b>${esc(D.short(r.a))}</b> <span class="mut">vs</span> ${esc(D.short(r.b))}`) },
        { k: 'gap', label: () => `Gap<br>${hzL}`, name: `Gap ${hzL}`, w: 72, html: r => tdNum(r.gap, ppS) }, { k: 'g1', label: 'Gap<br>1M', name: 'Gap 1M', w: 66, html: r => tdNum(r.g1, ppS), hidden: hzL === '1M' },
        { k: 'still', label: 'Leader', w: 96, l: true, txt: true, html: r => `<td class="l ${r.still ? 'up' : 'down'}">${r.still ? 'still ahead' : 'behind'}</td>` }, { k: 'co', label: 'Corr<br>60D', name: 'Corr 60D', w: 58, html: r => tdNum(r.co, f2, false) }],
      rows: () => list, on: r => st.chosen && r.a === st.a && r.b === st.b, onRow: id => { const [a, b] = id.split('|'); if (st.chosen && a === st.a && b === st.b) st.chosen = false; else { st.a = a; st.b = b; st.chosen = true } st.pick = null; x.draw() } });
    if (!st.a || !st.b) { x.el.tbt.textContent = ''; x.el.tbs.textContent = ''; x.el.tw.innerHTML = ''; return }
    const sd = sides(x, st.a, st.b, b0, e0, ['Leader', 'Laggard']);
    const rows = sd.rows.map(r => ({ ...r, r1: M.ret(r.c, D.E, mo) }));
    x.el.tbt.textContent = `${st.chosen ? '' : W.xv.autoPair}${D.short(st.a)} (leader) vs ${D.short(st.b)}`; x.el.tbs.textContent = sd.note || [`${rows.length} stocks · over ${hzL}`, sd.basket].filter(Boolean).join(' · '); x.el.tbs.title = W.xv.gapTip(hzL);
    const sc = sideCols(D, () => hzL);
    table(x, x.el.tw, { id: 'ps-r', key: r => r.t, def: { k: 'ct', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => sd.note || W.win.noRows,
      cols: [...sc.slice(0, 3), { k: 'r1', label: 'Return<br>1M', name: 'Return 1M', w: 70, html: r => tdNum(r.r1, pctS) }, ...sc.slice(3), shareCol('Share of<br>the gap')],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };
