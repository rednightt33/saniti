/* EXEC-SECTOR-WINDOWS: the Relative strength tab's expand windows (mockup verification/sector/mockups/EDGE_mockup_sector_rs_windows.html,
   the user's decisions in PLAN.md SECTOR-SUBPANEL-WINDOWS):
   - Relative return: the sectors over the window (left), their paths with picked stocks (chart), the chosen sectors' stocks
     with their contribution (table);
   - Rank change: the card's slope chart at its own size (left), the chosen sectors' stocks ranked inside their sector then
     and now (right, a table only);
   - Weekly excess return: the sectors x weeks heatmap (left), the stocks x weeks (right, a plain table);
   - Sector drill-down: sectors and their industries with the RS rating (left), the stocks of the chosen sector or industries;
   - Sector · stocks: the sectors (left), the chosen sector's stock lines against its index and the market (chart), the stocks. */
import * as M from './model.ts';
import { allStocks, calc, shown } from './ctx.ts';
import { compare, relSpan, weeks } from './cards/rs.ts';
import { labelInk } from './charts.ts';
import { esc, heat } from './ui.ts';
import { W, byWeight } from './words.ts';
import { addTo, pickOf, isHi, anyHi, chosenOf, dropLine, lineKind, secC, treeOrder, seedSort, seedExtra, basisHead, basisName, basketNote, choose, closesAll, colOf, customOpt, legend, lineChart, PC, railWire, seg, stocksOf, sw, table, tdNum, tdText, tdTicker, type XCustom, type XDef, type XSeries, type XV } from './xv.ts';
import { startOf } from './xv-ov.ts';

type N = M.N;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const pctS = (v: number) => M.pct(v, 1), ppS = (v: number) => M.pp(v, 1);
const dl = (D: M.Data, i: number) => M.dateIn(D.dates[i], D.ref);
const chg = (v: N) => (fin(v) ? (v > 0 ? '▲ ' + v : v < 0 ? '▼ ' + -v : '—') : '—');
const tdChg = (v: N) => `<td class="${fin(v) && v !== 0 ? (v > 0 ? 'up' : 'down') : ''}">${chg(v)}</td>`;
/** the legend's click: a compared sector's × removes it, a toggle flips its flag */
function lgClick(x: XV, on: (id: string) => boolean) {
  x.lgClick = on;
}
const secCol = (D: M.Data, st: { sel: string; extra: string[] }, w = 120) => ({ k: 'n', label: 'Sector', w, l: true, txt: true, html: (r: any) => tdText(`${sw(r.n === D.market ? null : colOf(st, r.n), r.n === D.market)}${esc(D.short(r.n))}`) });
const stkSec = (D: M.Data, st: { sel: string; extra: string[] }) => ({ k: 'sec', label: 'Sector', w: 96, l: true, txt: true, html: (r: any) => tdText(`${sw(colOf(st, r.sec))}${esc(D.short(r.sec))}`) });

/* ===================== Relative return ===================== */
export const raWin: XDef = { mode: 'chart', open(x) {
  const D = x.D, mo = D.P('1M'), q3 = D.P('3M'), WN = [3, 5, 10, mo, q3];
  // SW7 A: the card's Custom range (cards/rs.ts relSpan) as the window's "Custom" choice, chosen
  const rs0 = relSpan(x.c), cr: XCustom | null = rs0.custom ? { b: rs0.b, e: rs0.e, label: M.rangeLabel(D.dates[rs0.b], D.dates[rs0.e], D.ref) } : null;
  const st = pickOf(x, { n: WN.includes(x.c.S.rsN) ? x.c.S.rsN : 5, c: !!cr, base: x.c.S.rsB === 'abs' ? 'abs' : 'rel', sel: shown(x.c), extra: [] as string[], pick: null as string | null, peekS: null as string | null, hideOther: false, a: 0, b: 0 });
  const lo = () => (st.c && cr ? cr.b : Math.max(0, D.E - st.n)), hi = () => (st.c && cr ? cr.e : D.E), reset = () => { st.a = lo(); st.b = hi() };
  reset();
  railWire(x, (k, v) => { if (k === 'n') { st.c = v === 'C'; if (!st.c) st.n = +v; reset() } else st.base = v; x.draw() });
  lgClick(x, id => { if (id === 'other') st.hideOther = !st.hideOther; else if (id === 'p') st.pick = null; else if (id.startsWith('x:')) dropLine(st, id.slice(2)); else return false; return true });
  return () => {
    const rel = st.base === 'rel', unit = (v: number) => (rel ? M.pp(v, 1) : M.pct(v, 1)), ihR = M.retAt(D.IH, st.a, st.b);
    const val = (a: N[]): N => { const r = M.retAt(a, st.a, st.b); return rel ? M.minus(r, ihR) : r };
    x.el.rail.innerHTML = seg('n', 'Window', [...[[3, '3D'], [5, '5D'], [10, '10D'], [mo, '1M'], [q3, '3M']].map(([v, t]) => [String(v), String(t)] as [string, string]), ...customOpt(cr)], st.c ? 'C' : String(st.n)) + seg('base', W.xv.show, [['rel', W.vs(D.market)], ['abs', 'Absolute']], st.base);
    x.win.setTitle(W.rsA.title, `Sector return ${rel ? W.vs(D.market) : ''} · ${M.dateIn(D.dates[D.E], D.ref)}`.replace('  ', ' '));
    const all = allStocks(x.c), ups = (n: string) => { if (all.state !== 'ready') return null; const f = all.files[n]; if (!f) return null; let u = 0, k = 0; for (const c of closesAll(f, D.dates).values()) { if (!fin(c[st.a]) || !fin(c[st.b])) continue; k++; if ((c[st.b] as number) > (c[st.a] as number)) u++ } return { u, k } };
    const secRows = D.names.map(n => { const u = ups(n); return { n, v: val(D.sec(n)), up: u ? u.u : null, sn: u ? u.k : null, rk: 0 } });
    [...secRows].sort((p, q) => (q.v ?? -Infinity) - (p.v ?? -Infinity)).forEach((r, i) => (r.rk = i + 1));
    const mx = Math.max(0, ...secRows.map(r => Math.abs(r.v ?? 0))) || 1;
    const bar = (v: N) => (fin(v) ? `<td class="bar"><span class="bt"><i style="${v >= 0 ? 'left:50%' : 'right:50%'};width:${(Math.abs(v) / mx) * 50}%;background:${v >= 0 ? 'var(--up)' : 'var(--down)'}"></i><s class="half"></s></span><b class="${M.clsText(v, unit(v))}">${esc(unit(v))}</b></td>` : '<td>—</td>');
    x.el.lt.textContent = 'Sectors over the window'; x.el.ls.textContent = `${M.rangeLabel(D.dates[st.a], D.dates[st.b], D.ref)} · ${W.xv.ctrlAdds}`;
    table(x, x.el.lb, { id: 'ra-l', key: r => r.n, def: { k: 'v', dir: -1 }, note: x.el.ln,
      cols: [{ k: 'rk', label: '#', w: 36, html: r => tdNum(r.rk || null, q => String(q), false) }, secCol(D, st, 122),
        { k: 'v', label: () => (rel ? W.vs(D.market) : 'Return'), name: rel ? W.vs(D.market) : 'Return', w: 170, html: r => bar(r.v) },
        { k: 'up', label: 'Stocks<br>up', name: 'Stocks up', w: 66, html: r => `<td>${r.up == null ? (r.n === D.market ? '—' : all.state === 'loading' ? '…' : '—') : `${r.up} of ${r.sn}`}</td>` }],
      rows: () => secRows, foot: () => [{ n: D.market, rk: 0, v: val(D.IH), up: null, sn: null }],
      on: r => isHi(st, r.n), onRow: (n, e) => { if (n === D.market) return; (e.ctrlKey || e.metaKey) ? addTo(st, n) : choose(st, n) && (st.pick = null); x.draw() },
      onPeek: n => { if (st.peekS !== n) { st.peekS = n; x.repaint() } } });
    const chosen = chosenOf(st), S2 = stocksOf(x, chosen), pickC = st.pick ? S2.list.find(s => s.t === st.pick)?.c : null;
    x.el.cht.textContent = 'Path over the window'; x.el.chs.textContent = `${rel ? `return − ${D.market}` : 'return'} since ${dl(D, st.a)}`;
    legend(x, [{ id: 'sel', t: D.short(st.sel), c: secC(st.sel) }, ...st.extra.map((n, i) => ({ id: 'x:' + n, t: D.short(n), c: secC(n), rm: true })), ...(st.pick ? [{ id: 'p', t: st.pick, c: PC[0], rm: true }] : []), ...(rel ? [] : [{ id: 'ih', t: D.market, dash: true }]), { id: 'other', t: 'Other sectors', c: 'var(--sx-dim)', on: !st.hideOther }]);
    lineChart(x, x.el.cv, { id: 'xv-ra', key: `${st.c ? 'C' : st.n}|${st.base}`, dates: D.dates, lo: lo(), hi: hi(), rebase: true, bench: rel ? D.IH : null, fmt: v => (rel ? M.pp(v, 1) : M.axPct(v)),
      series: () => { const out: XSeries[] = [];
        if (!st.hideOther) D.names.filter(n => !chosen.includes(n)).forEach(n => out.push({ n, label: D.short(n), a: D.sec(n), kind: n === st.peekS ? 'peek' : 'other', lg: 'other' }));
        if (!rel) out.push({ n: D.market, a: D.IH, kind: 'ih', lg: 'ih' });
        if (pickC) out.push({ n: st.pick as string, a: pickC, kind: 'col', color: PC[0], lg: 'p' });
        st.extra.forEach((n, i) => out.push({ n, label: D.short(n), a: D.sec(n), kind: lineKind(st, n), color: secC(n), lg: 'x:' + n }));
        out.push({ n: st.sel, label: D.short(st.sel), a: D.sec(st.sel), kind: lineKind(st, st.sel), color: secC(st.sel), lg: 'sel' }); return out },
      view: (a, b) => { st.a = a; st.b = b; x.draw() },
      click: (s, e) => { if (D.names.includes(s.n)) { (e.ctrlKey || e.metaKey) ? addTo(st, s.n) : choose(st, s.n) && (st.pick = null); x.draw() } } });
    const sr = Object.fromEntries(chosen.map(n => [n, M.retAt(D.sec(n), st.a, st.b)]));
    const bk = Object.fromEntries(Object.entries(S2.files).map(([n, f]) => [n, M.basket(f, D.dates, st.a, st.b, t => D.members(n).find(r => r.t === t)?.w ?? null)]));
    const rows = S2.list.map(s => { const r = M.retAt(s.c, st.a, st.b), q = bk[s.sec]?.rows.get(s.t); return { ...s, r, ex: M.minus(r, ihR), vs: M.minus(r, sr[s.sec]), s: q ? q.s : null, ct: q ? q.c : null } });
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => D.short(n)).join(' + ')}`;
    x.el.tbs.textContent = S2.note || [`${rows.length} · in view ${M.rangeLabel(D.dates[st.a], D.dates[st.b], D.ref)}`, basketNote(D, chosen.map(n => ({ n, bk: bk[n] ?? null, ix: sr[n] })))].filter(Boolean).join(' · ');
    table(x, x.el.tw, { id: 'ra-r', key: r => r.t, def: { k: 'ct', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => S2.note || W.win.noRows,
      cols: [{ k: 't', label: 'Ticker · name', w: 160, l: true, txt: true, html: r => tdTicker(r.t, r.n) }, stkSec(D, st), { k: 'ind', label: 'Industry', w: 110, l: true, txt: true, html: r => tdText(esc(r.ind)) },
        { k: 'r', label: 'Return<br>in view', name: 'Return', w: 72, html: r => tdNum(r.r, pctS) }, { k: 'ex', label: W.vs(D.market), w: 72, html: r => tdNum(r.ex, ppS) },
        { k: 'vs', label: 'vs sector', w: 72, html: r => tdNum(r.vs, ppS) }, { k: 's', label: 'Weight', w: 62, html: r => tdNum(r.s, v => v.toFixed(1) + '%', false) },
        { k: 'ct', label: 'Contri­bution', name: 'Contribution', w: 92, html: r => `<td class="${fin(r.ct) ? M.clsText(r.ct, M.pp(r.ct)) : ''}"><b>${fin(r.ct) ? esc(M.pp(r.ct)) : '—'}</b></td>` }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

/* ===================== Rank change ===================== */
export const rbWin: XDef = { mode: 'table', leftW: 500, open(x) {
  const D = x.D, mo = D.P('1M'), q3 = D.P('3M'), NN = [3, 5, 10, mo], KK = [5, 10, mo, q3], k0 = D.E - compare(x.c).i;
  // SW7 A: the card's Custom compare date (cards/rs.ts compare) as the window's "Custom" choice, chosen
  const cp = compare(x.c), cr: XCustom | null = cp.custom ? { b: cp.i, e: D.E, label: M.dateLabel(D.dates[cp.i], true, true) } : null;
  const st = pickOf(x, { n: NN.includes(x.c.S.rsN) ? x.c.S.rsN : 5, k: KK.includes(k0) ? k0 : 5, kc: !!cr, sel: shown(x.c), extra: [] as string[], pick: null as string | null });
  railWire(x, (k, v) => { if (k === 'k') { st.kc = v === 'C'; if (!st.kc) st.k = +v } else st.n = +v; x.draw() });
  const lb = x.el.lb;
  lb.onclick = e => { const g = (e.target as Element).closest('.sl') as HTMLElement | null; if (!g) return; const n = g.dataset.n as string; if (e.ctrlKey || e.metaKey) addTo(st, n); else if (choose(st, n)) st.pick = null; x.draw() };
  lb.onkeydown = e => { const g = (e.target as Element).closest('.sl') as HTMLElement | null; if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); g.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: e.ctrlKey, metaKey: e.metaKey })) } };
  return () => {
    const K = calc(D), E = D.E, P0 = Math.max(st.n, st.kc && cr ? cr.b : E - st.k), a = K.rankAt(st.n, P0), b = K.rankAt(st.n, E);
    x.el.rail.innerHTML = seg('n', 'Rank by', [[3, '3D'], [5, '5D'], [10, '10D'], [mo, '1M']].map(([v, t]) => [String(v), String(t)] as [string, string]), String(st.n))
      + seg('k', 'Compare with', [...[[5, '5D ago'], [10, '10D ago'], [mo, '1M ago'], [q3, '3M ago']].map(([v, t]) => [String(v), String(t)] as [string, string]), ...customOpt(cr)], st.kc ? 'C' : String(st.k));
    x.win.setTitle(W.rsB.title, `Sector rank by return ${W.vs(D.market)} · ${M.dateIn(D.dates[E], D.ref)}`);
    x.el.lt.textContent = 'Rank then → now'; x.el.ls.textContent = `rank by ${st.n}D return ${W.vs(D.market)} · ${W.xv.ctrlAdds}`;
    // the card's slope chart at its own size (cards/rs.ts rsB; the user 2026-12-13: "dibuat standardized saja in terms of di ukurannya")
    const n = D.names.length, top = 26, rowH = 28, H = top + n * rowH + 8, Wd = 460, L = 150, R = Wd - 160, Y = (r: number) => top + (r - 0.5) * rowH;
    let o = `<text class="hd" x="${L - 10}" y="14" text-anchor="end">${esc(dl(D, P0))}</text><text class="hd" x="${R + 10}" y="14">${esc(dl(D, E))}</text>`;
    D.names.forEach(nm => {
      // RF13: a drawn sector in its own colour, a highlighted one thicker; the others by their rank change
      const d = a[nm] - b[nm], sc = colOf(st, nm), on = isHi(st, nm), mute = anyHi(st) && !on && !!sc;
      const col = sc || (d >= 3 ? 'var(--up)' : d <= -3 ? 'var(--down)' : 'var(--sx-dim)'), w = on ? 2.6 : sc ? 1.8 : Math.abs(d) >= 3 ? 2 : 1.2;
      const tip = `<b>${esc(nm)}</b><br>${esc(W.rsB.tip(a[nm], dl(D, P0), b[nm], d))}<br>${st.n}D ${esc(W.vs(D.market))}: ${esc(M.pp(K.rr(nm, st.n, P0)))} → ${esc(M.pp(K.rr(nm, st.n)))}<br><span class="mut">${esc(W.xv.clickLine)}</span>`;
      o += `<g class="sl${on ? ' pk' : ''}" data-n="${esc(nm)}" data-tip="${esc(tip)}" tabindex="0" role="button" aria-pressed="${on}" aria-label="${esc(nm)}"><rect class="bg" x="0" y="${(Y(a[nm]) - rowH / 2).toFixed(1)}" width="${L - 2}" height="${rowH}" rx="4"/><rect class="bg" x="${R + 2}" y="${(Y(b[nm]) - rowH / 2).toFixed(1)}" width="${Wd - R - 2}" height="${rowH}" rx="4"/>`
        + `<line class="hln" x1="${L}" x2="${R}" y1="${Y(a[nm])}" y2="${Y(b[nm])}" stroke="transparent" stroke-width="12"/><line x1="${L}" x2="${R}" y1="${Y(a[nm])}" y2="${Y(b[nm])}" stroke="${col}" stroke-width="${w}"${mute ? ' stroke-opacity=".35"' : ''}/><circle class="e" cx="${L}" cy="${Y(a[nm])}" r="3.5" fill="${col}"/><circle class="e" cx="${R}" cy="${Y(b[nm])}" r="3.5" fill="${col}"/>`
        + `<g class="rk" style="--rc:${d >= 3 ? 'var(--up)' : d <= -3 ? 'var(--down)' : 'var(--text-2)'}"><circle cx="${L}" cy="${Y(a[nm])}" r="8.5"/><text x="${L}" y="${Y(a[nm]) + 3.5}">${a[nm]}</text><circle cx="${R}" cy="${Y(b[nm])}" r="8.5"/><text x="${R}" y="${Y(b[nm]) + 3.5}">${b[nm]}</text></g>`
        + `<text class="lb${on ? ' b' : ''}" x="${L - 10}" y="${Y(a[nm]) + 4}" text-anchor="end"${sc ? ` style="fill:${labelInk(sc)}"` : ''}>${a[nm]}  ${esc(D.short(nm))}</text><text class="lb${on ? ' b' : ''}" x="${R + 10}" y="${Y(b[nm]) + 4}"${sc ? ` style="fill:${labelInk(sc)}"` : ''}>${b[nm]}  ${esc(D.short(nm))} <tspan class="${d > 0 ? 'u' : d < 0 ? 'd' : 'n'}">${d > 0 ? '▲' + d : d < 0 ? '▼' + -d : '—'}</tspan></text></g>`;
    });
    lb.innerHTML = `<div class="xv-slope" data-chart><svg width="${Wd}" height="${H}" role="img" aria-label="${esc(W.rsB.aria)}">${o}</svg></div><div class="xv-lgd"><span><i style="background:var(--up)"></i>${esc(W.rsB.up)}</span><span><i style="background:var(--down)"></i>${esc(W.rsB.down)}</span><span><i style="background:var(--text-2);height:3px"></i>${esc(W.rsB.picked)}</span></div>`;
    x.el.ln.hidden = true;
    const chosen = chosenOf(st), S2 = stocksOf(x, chosen), ihN = M.ret(D.IH, E, st.n);
    const rk = (sec: string, i: number) => M.rankOf(S2.list.filter(s => s.sec === sec).map(s => s.t), t => M.ret((S2.list.find(s => s.t === t) as { c: N[] }).c, i, st.n));
    const RA = Object.fromEntries(chosen.map(sec => [sec, rk(sec, P0)])), RB = Object.fromEntries(chosen.map(sec => [sec, rk(sec, E)]));
    const rows = S2.list.map(s => { const r = M.ret(s.c, E, st.n), r0 = M.ret(s.c, P0, st.n);
      // a stock without a return on a date has no rank there (rankOf puts it last), so no change either (ERRORS M1099)
      const th = fin(r0) ? RA[s.sec]?.[s.t] ?? null : null, nw = fin(r) ? RB[s.sec]?.[s.t] ?? null : null; return { ...s, then: th, now: nw, ch: fin(th) && fin(nw) ? th - nw : null, r0, r, ex: M.minus(r, ihN), vs: M.minus(r, M.ret(D.sec(s.sec), E, st.n)) } });
    x.el.tbt.textContent = `Stocks in ${chosen.map(q => D.short(q)).join(' + ')}`; x.el.tbs.textContent = S2.note || `${rows.length} · rank inside the sector by ${st.n}D return`;
    table(x, x.el.tw, { id: 'rb-r', key: r => r.t, def: { k: 'now', dir: 1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => S2.note || W.win.noRows,
      cols: [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: r => tdTicker(r.t, r.n) }, stkSec(D, st),
        { k: 'then', label: () => `Rank in sector<br>${esc(dl(D, P0))}`, name: 'Rank then', w: 96, html: r => tdNum(r.then, q => String(q), false) },
        { k: 'now', label: () => `Rank in sector<br>${esc(dl(D, E))}`, name: 'Rank now', w: 96, html: r => `<td><b>${fin(r.now) ? r.now : '—'}</b></td>` },
        { k: 'ch', label: 'Change', w: 70, html: r => tdChg(r.ch) },
        { k: 'r0', label: () => `${st.n}D return<br>${esc(dl(D, P0))}`, name: 'Return then', w: 84, html: r => tdNum(r.r0, pctS) },
        { k: 'r', label: () => `${st.n}D return<br>${esc(dl(D, E))}`, name: 'Return now', w: 84, html: r => tdNum(r.r, pctS) },
        { k: 'ex', label: () => `${W.vs(D.market)}<br>now`, name: W.vs(D.market), w: 72, html: r => tdNum(r.ex, ppS) }, { k: 'vs', label: 'vs sector<br>now', name: 'vs sector', w: 76, html: r => tdNum(r.vs, ppS) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

/* ===================== Weekly excess return ===================== */
export const rwWin: XDef = { mode: 'table', open(x) {
  // SW7 A: the card's Custom weeks (cards/rs.ts weeks) as the window's "Custom" choice, chosen
  const D = x.D, cw = weeks(x.c), cr: XCustom | null = cw.custom && cw.K.length ? { b: cw.K[0] - 5, e: cw.e1, label: M.rangeLabel(D.dates[cw.K[0] - 5], D.dates[cw.e1], D.ref) } : null;
  const st = pickOf(x, { w: ['4', '8', '12'].includes(x.c.S.rsWn) ? +x.c.S.rsWn : 8, wc: !!cr, base: 'rel', sel: shown(x.c), extra: [] as string[], week: null as number | null, pick: null as string | null });
  // UD242 A: the sectors in the card's order (its sort, where the window has the column)
  seedSort(x, 'rw-l', x.c.S.rsWS, null, k => (k === 'sn' ? 'n' : /^w\d+$/.test(k) ? k : null));
  railWire(x, (k, v) => { if (k === 'w') { st.wc = v === 'C'; if (!st.wc) st.w = +v; st.week = null; x.fitted = false } else st.base = v; x.draw() });
  return () => {
    const rel = st.base === 'rel', K = st.wc && cr ? cw.K : M.weekEnds(D.E, st.w), wv = (a: N[], e: number): N => { const r = M.ret(a, e, 5); return rel ? M.minus(r, M.ret(D.IH, e, 5)) : r };
    const fmt = (v: number) => (rel ? M.ppx(v, 1) : M.pct(v, 1)), wl = (e: number) => esc(dl(D, e)).replace(/[ \u00a0]/, '<br>');
    x.el.rail.innerHTML = seg('w', 'Weeks', [['4', '4'], ['8', '8'], ['12', '12'], ...customOpt(cr)], st.wc ? 'C' : String(st.w)) + seg('base', W.xv.show, [['rel', `${W.vs(D.market)} (pp)`], ['abs', 'Return %']], st.base);
    x.win.setTitle(W.rsW.title, `Sectors and their stocks week by week · ${M.dateIn(D.dates[D.E], D.ref)}`);
    const avg = (v: N[]) => { const q = v.filter(fin); return q.length ? q.reduce((s, y) => s + y, 0) / q.length : null };
    const secRows = D.names.map(n => { const r: any = { n }; K.forEach(e => (r['w' + e] = wv(D.sec(n), e))); const v = K.map(e => r['w' + e]); r.avg = avg(v); r.ah = v.filter(q => fin(q) && q > 0).length; return r });
    const cap = Object.fromEntries(K.map(e => ['w' + e, Math.max(0, ...secRows.map(r => Math.abs(r['w' + e] ?? 0))) || 1]));
    x.el.lt.textContent = rel ? `Sector − ${D.market} per 5-session week` : 'Sector return per 5-session week'; x.el.ls.textContent = W.xv.weekAdds;
    table(x, x.el.lb, { id: 'rw-l', key: r => r.n, def: { k: 'avg', dir: -1 }, note: x.el.ln, cls: 'hm',
      cols: [secCol(D, st, 118), ...K.map(e => ({ k: 'w' + e, label: wl(e), name: 'week to ' + dl(D, e), w: 53, hot: () => st.week === e, html: (r: any) => (fin(r['w' + e]) ? `<td class="hc" data-c="${e}" style="${heat(r['w' + e], cap['w' + e], 0, 1)}">${esc(M.ppx(r['w' + e], 1))}</td>` : '<td>—</td>') })),
        { k: 'avg', label: 'Avg', w: 54, html: r => tdNum(r.avg, q => M.ppx(q, 1)) }, { k: 'ah', label: rel ? 'Weeks<br>ahead' : 'Weeks<br>up', name: 'Weeks ahead', w: 58, html: r => `<td>${r.n === D.market ? '—' : `${r.ah} of ${K.length}`}</td>` }],
      rows: () => secRows, foot: () => (rel ? [] : [(() => { const r: any = { n: D.market }; K.forEach(e => (r['w' + e] = M.ret(D.IH, e, 5))); r.avg = avg(K.map(e => r['w' + e])); r.ah = null; return r })()]),
      // RF13: a cell of another week in a highlighted row picks that week only (the highlight stays)
      on: r => isHi(st, r.n), onRow: (n, e, cell) => { const wk = !!cell && +cell !== st.week && isHi(st, n) && !(e.ctrlKey || e.metaKey); if (cell) st.week = +cell; if (n !== D.market && !wk) (e.ctrlKey || e.metaKey) ? addTo(st, n) : choose(st, n) && (st.pick = null); x.draw() } });
    const chosen = chosenOf(st), S2 = stocksOf(x, chosen);
    const rows = S2.list.map(s => { const r: any = { ...s }; K.forEach(e => (r['w' + e] = wv(s.c, e))); r.avg = avg(K.map(e => r['w' + e])); r.__s = st.week ? r['w' + st.week] : r.avg; return r });
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => D.short(n)).join(' + ')}`; x.el.tbs.textContent = S2.note || `${rows.length} · sorted by ${st.week ? 'week to ' + dl(D, st.week) : 'the average'}`;
    table(x, x.el.tw, { id: 'rw-r', key: r => r.t, def: { k: '__s', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => S2.note || W.win.noRows,
      cols: [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: r => tdTicker(r.t, r.n) }, stkSec(D, st),
        // RF6: the chosen week is marked on the heatmap only, no band here (as Sector × horizon)
        ...K.map(e => ({ k: 'w' + e, label: wl(e), name: 'week to ' + dl(D, e), w: 57, html: (r: any) => `<td class="${fin(r['w' + e]) ? M.clsText(r['w' + e], fmt(r['w' + e])) : ''}" data-c="${e}">${fin(r['w' + e]) ? esc(fmt(r['w' + e])) : '—'}</td>` })),
        { k: 'avg', label: 'Avg', w: 60, html: r => tdNum(r.avg, fmt) }, { k: '__s', label: '', w: 0, hidden: true, html: () => '' }],
      rows: () => rows, on: r => r.t === st.pick, onRow: (t, e, cell) => { if (cell) st.week = +cell; st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

/* ===================== Sector drill-down ===================== */
export const rdWin: XDef = { mode: 'table', open(x) {
  const D = x.D, sel0 = shown(x.c), st = { p: '1M', open: new Set([sel0]), sel: sel0, inds: [] as string[], pick: null as string | null };
  railWire(x, (k, v) => { (st as any)[k] = v; x.draw() });
  x.el.rail.addEventListener('click', e => { if (!(e.target as Element).closest('[data-oa]')) return; const all = st.open.size === D.names.length; st.open = new Set(all ? [st.sel] : D.names); x.draw() });
  const DAY: Record<string, keyof M.Row> = { '1W': 'r5d', '1M': 'r1m', '3M': 'r3m' };
  return () => {
    const E = D.E, rr = (a: N[]): N => (st.p === 'YTD' ? M.retAt(a, D.ytd(), E) : M.ret(a, E, D.P(st.p))), ihR = rr(D.IH);
    x.el.rail.innerHTML = seg('p', W.xv.period, [['1W', '1W'], ['1M', '1M'], ['3M', '3M'], ['YTD', 'YTD']], st.p) + `<span class="g"><button type="button" class="btn sm" data-oa>${st.open.size === D.names.length ? 'Close all industries' : 'Open all industries'}</button></span>`;
    x.win.setTitle(W.rsD.title, `Return, return ${W.vs(D.market)} and RS rating · ${M.dateIn(D.dates[E], D.ref)}`);
    const SEC = D.names.map(n => ({ id: n, sec: n, ind: null as string | null, n: D.short(n), k: D.members(n).length, r: rr(D.sec(n)), ex: null as N, rs: null as N }));
    SEC.forEach(r => (r.ex = M.minus(r.r, ihR))); M.rate(SEC, 'ex', 'rs');
    const IND = D.names.flatMap(n => D.industries(n).filter(i => D.series.industry?.[i]).map(i => { const r = rr(D.indLevel(i)); return { id: n + '|' + i, sec: n, ind: i as string | null, n: i as string, k: D.members(n).filter(m => m.ind === i).length, r, ex: M.minus(r, ihR), rs: null as N } }));
    M.rate(IND, 'ex', 'rs');
    x.el.lt.textContent = 'Sectors and their industries'; x.el.ls.textContent = W.xv.openAdds;
    // RF12 (the user 2026-12-17: "tambah fitur sort, berlaku semua yang ada di sector analysis"): the tree sorts by its
    // headers (T9, multiple), the sectors by the keys and each open sector's industries under it by the same keys (as the
    // card's drill-down, cards/rs.ts rsD); vs IHSG, highest first, by default
    table(x, x.el.lb, { id: 'rd-l', key: r => r.id, def: { k: 'ex', dir: -1 }, note: x.el.ln,
      cols: [{ k: 'n', label: 'Sector · industry', name: 'Sector', w: 176, l: true, txt: true, html: r => (r.ind ? `<td class="l ind">${esc(r.ind)}</td>` : `<td class="l secr"><span class="xv-car">${st.open.has(r.sec) ? '▾' : '▸'}</span>${esc(D.short(r.sec))}</td>`) },
        { k: 'k', label: 'Stocks', w: 56, html: r => tdNum(r.k, q => String(q), false) }, { k: 'r', label: () => `Return<br>${st.p}`, name: 'Return', w: 68, html: r => tdNum(r.r, pctS) },
        { k: 'ex', label: W.vs(D.market), w: 72, html: r => tdNum(r.ex, ppS) }, { k: 'rs', label: 'RS', w: 46, html: r => `<td>${fin(r.rs) ? `<b class="xv-rs">${r.rs}</b>` : '—'}</td>` }],
      rows: () => [], order: (keys, def) => treeOrder(SEC, s => (st.open.has(s.sec) ? IND.filter(i => i.sec === s.sec) : []), keys, def),
      on: r => (r.ind ? r.sec === st.sel && st.inds.includes(r.ind) : r.sec === st.sel && !st.inds.length),
      onRow: (id, e) => { const [n, i] = id.split('|');
        if (!i) { if (n === st.sel && !st.inds.length) { st.open.has(n) ? st.open.delete(n) : st.open.add(n) } else { st.sel = n; st.inds = []; st.open.add(n) } }
        else { if (n !== st.sel) { st.sel = n; st.inds = [] } if (e.ctrlKey || e.metaKey) { const j = st.inds.indexOf(i); j >= 0 ? st.inds.splice(j, 1) : st.inds.push(i) } else st.inds = st.inds.length === 1 && st.inds[0] === i ? [] : [i] }
        st.pick = null; x.draw() } });
    // the stocks' return: the day file's (1W, 1M, 3M) for every stock; YTD from every sector file (all of them load once)
    let ret: Map<string, N> | null = null, note: string | null = null;
    if (st.p !== 'YTD') ret = new Map(D.rows.map(r => [r.t, r[DAY[st.p]] as N]));
    else { const a = allStocks(x.c); if (a.state === 'ready') { ret = new Map(); for (const f of Object.values(a.files)) for (const [t, c] of closesAll(f, D.dates)) ret.set(t, M.retAt(c, D.ytd(), E)) } else note = a.state === 'loading' ? W.rsL.loading : W.rsL.failed }
    const rsAll = new Map<string, N>(); if (ret) { const L = D.rows.map(r => ({ t: r.t, ex: M.minus(ret!.get(r.t) ?? null, ihR), rs: null as N })); M.rate(L, 'ex', 'rs'); L.forEach(q => rsAll.set(q.t, q.rs)) }
    const ms = D.members(st.sel), tot = ms.reduce((p, r) => p + (fin(r.w) ? (r.w as number) : 0), 0), sr = rr(D.sec(st.sel));
    const rows = ms.filter(r => !st.inds.length || st.inds.includes(r.ind || '')).map(r => { const v = ret ? ret.get(r.t) ?? null : null; return { t: r.t, n: r.n, ind: r.ind || '—', r: v, ex: M.minus(v, ihR), vs: M.minus(v, sr), rs: rsAll.get(r.t) ?? null, s: tot && fin(r.w) ? ((r.w as number) / tot) * 100 : null, val: r.w } });
    x.el.tbt.textContent = `Stocks in ${st.inds.length ? st.inds.join(' + ') : D.short(st.sel)}`; x.el.tbs.textContent = note || `${rows.length} · ${W.xv.rsLine(st.p, D.market)}`;
    table(x, x.el.tw, { id: 'rd-r', key: r => r.t, def: { k: 'rs', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n,
      cols: [{ k: 't', label: 'Ticker · name', w: 160, l: true, txt: true, html: r => tdTicker(r.t, r.n) }, { k: 'ind', label: 'Industry', w: 116, l: true, txt: true, html: r => tdText(esc(r.ind)) },
        { k: 'r', label: () => `Return<br>${st.p}`, name: 'Return', w: 70, html: r => tdNum(r.r, pctS) }, { k: 'ex', label: W.vs(D.market), w: 72, html: r => tdNum(r.ex, ppS) },
        { k: 'vs', label: 'vs sector', w: 72, html: r => tdNum(r.vs, ppS) }, { k: 'rs', label: 'RS<br>rating', name: 'RS rating', w: 58, html: r => `<td>${fin(r.rs) ? `<b class="xv-rs">${r.rs}</b>` : '—'}</td>` },
        { k: 's', label: 'Weight in<br>sector', name: 'Weight', w: 72, html: r => tdNum(r.s, q => q.toFixed(1) + '%', false) },
        { k: 'val', label: basisHead(D), name: basisName(D), w: 84, html: r => tdNum(r.val, q => M.weightText(D.weightBasis, q), false) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

/* ===================== Sector · stocks ===================== */
export const rlWin: XDef = { mode: 'chart', open(x) {
  const D = x.D, PP = ['1M', '3M', '6M', 'YTD'];
  // SW7 A: the card's Custom range (calc().span) as the window's "Custom" choice, chosen
  const cs = x.c.S.rsLw === 'C' ? calc(D).span('C', x.c.S.rsLr) : null, cr: XCustom | null = cs?.custom ? { b: cs.b, e: cs.e, label: M.rangeLabel(D.dates[cs.b], D.dates[cs.e], D.ref) } : null;
  const st = pickOf(x, { p: cr ? 'C' : PP.includes(x.c.S.rsLw) ? x.c.S.rsLw : '3M', show: 'top', sel: shown(x.c), extra: [] as string[], pick: x.c.S.rsLh as string | null, peekT: null as string | null, a: 0, b: 0 });
  // UD242 A: the card's highlighted stock is the window's pick; the IHSG line the card's legend hides is hidden here
  if (x.c.S.rsLx.includes('__ix')) x.off.add('ih');
  const lo = () => (st.p === 'C' && cr ? cr.b : startOf(D, st.p)), hi = () => (st.p === 'C' && cr ? cr.e : D.E), reset = () => { st.a = lo(); st.b = hi() };
  reset();
  railWire(x, (k, v) => { (st as any)[k] = v; if (k === 'p') reset(); x.draw() });
  lgClick(x, id => { if (id.startsWith('x:')) { dropLine(st, id.slice(2)); return true } return false });
  return () => {
    const ihR = M.retAt(D.IH, st.a, st.b), all = allStocks(x.c);
    x.el.rail.innerHTML = seg('p', 'Since', [...PP.map(p => [p, p] as [string, string]), ...customOpt(cr)], st.p) + seg('show', 'Stocks', [['top', '10 largest'], ['all', 'All']], st.show);
    x.win.setTitle(`${D.short(st.sel)} · stocks`, `The sector's stocks against its index and ${D.market} · ${M.dateIn(D.dates[D.E], D.ref)}`);
    const best = (n: string) => { if (all.state !== 'ready' || !all.files[n]) return null; let bt: string | null = null, bv = -Infinity; for (const [t, c] of closesAll(all.files[n], D.dates)) { const r = M.retAt(c, st.a, st.b); if (fin(r) && r > bv) { bv = r; bt = t } } return bt ? { t: bt, r: bv } : null };
    x.el.lt.textContent = 'Sectors'; x.el.ls.textContent = `in view ${M.rangeLabel(D.dates[st.a], D.dates[st.b], D.ref)} · ${W.xv.ctrlAdds}`;
    table(x, x.el.lb, { id: 'rl-l', key: r => r.n, def: { k: 'r', dir: -1 }, note: x.el.ln,
      cols: [{ k: 'n', label: 'Sector', w: 122, l: true, txt: true, html: r => tdText(`${sw(colOf(st, r.n))}${esc(D.short(r.n))}`) },
        { k: 'r', label: 'Return<br>in view', name: 'Return', w: 70, html: r => tdNum(r.r, pctS) }, { k: 'ex', label: W.vs(D.market), w: 72, html: r => tdNum(r.ex, ppS) },
        { k: 'bt', label: 'Best stock', w: 112, l: true, txt: true, html: r => tdText(r.b ? `<b>${esc(r.b.t)}</b> <span class="${M.cls(r.b.r)}">${esc(M.pct(r.b.r, 1))}</span>` : all.state === 'loading' ? '…' : '—') }],
      rows: () => D.names.map(n => { const r = M.retAt(D.sec(n), st.a, st.b), b = best(n); return { n, r, ex: M.minus(r, ihR), b, bt: b ? b.t : '' } }),
      on: r => isHi(st, r.n), onRow: (n, e) => { (e.ctrlKey || e.metaKey) ? addTo(st, n) : choose(st, n) && (st.pick = null); x.draw() } });
    const S2 = stocksOf(x, [st.sel]), byW = [...S2.list].sort((p, q) => (q.w ?? -Infinity) - (p.w ?? -Infinity)), list = st.show === 'top' ? byW.slice(0, 10) : byW;
    const rv = (c: N[]) => M.retAt(c, st.a, st.b), ord = list.filter(s => fin(rv(s.c))).sort((p, q) => (rv(q.c) as number) - (rv(p.c) as number));
    const top = new Set(ord.slice(0, 2).map(s => s.t)), bot = new Set(ord.length > 3 ? ord.slice(-2).map(s => s.t) : []);
    x.el.cht.textContent = 'Stock lines'; x.el.chs.textContent = `return since ${dl(D, st.a)}`;
    legend(x, [{ id: 's', t: `${D.short(st.sel)} index`, c: secC(st.sel) }, ...st.extra.map((n, i) => ({ id: 'x:' + n, t: D.short(n), c: secC(n), rm: true })), { id: 'ih', t: D.market, dash: true }, { id: 'u', t: 'top 2', c: 'var(--up)' }, { id: 'd', t: 'bottom 2', c: 'var(--down)' }, { id: 'o', t: 'other stocks', c: '#cfd3d8' }]);
    lineChart(x, x.el.cv, { id: 'xv-rl', key: `${st.p}|${st.show}|${st.sel}`, dates: D.dates, lo: lo(), hi: hi(), rebase: true, fmt: v => M.axPct(v),
      series: () => { const out: XSeries[] = list.map(s => { const tp = top.has(s.t), bt = bot.has(s.t), pk = s.t === st.pick, pe = s.t === st.peekT;
          return { n: s.t, a: s.c, kind: pk ? 'hi' : 'thin', tag: tp || bt || pk || pe, color: pk ? 'var(--text)' : pe ? '#6b7280' : tp ? 'var(--up)' : bt ? 'var(--down)' : '#cfd3d8', lg: tp ? 'u' : bt ? 'd' : 'o' } as XSeries });
        out.sort((p, q) => Number(p.color === '#cfd3d8' ? 0 : 1) - Number(q.color === '#cfd3d8' ? 0 : 1));
        out.push({ n: D.market, a: D.IH, kind: 'ih', lg: 'ih' });
        st.extra.forEach((n, i) => out.push({ n, label: D.short(n), a: D.sec(n), kind: lineKind(st, n), color: secC(n), lg: 'x:' + n }));
        out.push({ n: st.sel, label: D.short(st.sel), a: D.sec(st.sel), kind: lineKind(st, st.sel), color: secC(st.sel), lg: 's' }); return out },
      view: (a, b) => { st.a = a; st.b = b; x.draw() },
      click: s => { if (list.some(q => q.t === s.n)) { st.pick = st.pick === s.n ? null : s.n; x.draw(); rt?.reveal(s.n) } } });
    const bk = S2.files[st.sel] ? M.basket(S2.files[st.sel], D.dates, st.a, st.b, t => D.members(st.sel).find(r => r.t === t)?.w ?? null) : null, sr = M.retAt(D.sec(st.sel), st.a, st.b);
    const rows = list.map(s => { const r = rv(s.c); return { ...s, r, vs: M.minus(r, sr), ex: M.minus(r, ihR), dd: M.maxDrawdown(s.c, st.a, st.b), s: bk?.rows.get(s.t)?.s ?? null } });
    x.el.tbt.textContent = `Stocks in ${D.short(st.sel)}`;
    x.el.tbs.textContent = S2.note || [`${rows.length} · ${st.show === 'top' ? `the 10 largest by ${byWeight(D.weightLabel)}` : 'all'} · in view ${M.rangeLabel(D.dates[st.a], D.dates[st.b], D.ref)}`, basketNote(D, [{ n: st.sel, bk, ix: sr }])].filter(Boolean).join(' · ');
    const rt = table(x, x.el.tw, { id: 'rl-r', key: r => r.t, def: { k: 'r', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => S2.note || W.win.noRows,
      cols: [{ k: 't', label: 'Ticker · name', w: 160, l: true, txt: true, html: r => tdTicker(r.t, r.n) }, { k: 'ind', label: 'Industry', w: 116, l: true, txt: true, html: r => tdText(esc(r.ind)) },
        { k: 'r', label: 'Return<br>in view', name: 'Return', w: 74, html: r => tdNum(r.r, pctS) }, { k: 'vs', label: 'vs sector', w: 72, html: r => tdNum(r.vs, ppS) },
        { k: 'ex', label: W.vs(D.market), w: 72, html: r => tdNum(r.ex, ppS) }, { k: 'dd', label: 'Max DD', w: 66, html: r => tdNum(r.dd, pctS, false) },
        { k: 's', label: 'Weight', w: 64, html: r => tdNum(r.s, q => q.toFixed(1) + '%', false) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() }, onPeek: t => { if (st.peekT !== t) { st.peekT = t; x.repaint() } } });
  };
} };
