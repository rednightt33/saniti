/* EXEC-SECTOR-WINDOWS: the Rotation tab's expand windows (mockup verification/sector/mockups/EDGE_mockup_sector_rot_windows.html,
   the user's decisions in PLAN.md SECTOR-SUBPANEL-WINDOWS 11):
   - Rotation map: the sectors (left), the map with their weekly tails in the card's own selected state, sectors only (the
     user 2026-12-13: "purely sektor kuadran saja"), a chosen sector's dot and tail in its own colour (UD422 B, 2026-12-17;
     the card too since UD433 B, one rule: cards/rot.ts rotFill),
     the chosen sectors' stocks on the same measures (table; a stock clicked there is marked in the table only);
   - Direction and speed: the card's compass tiles at their own size (left), the stocks' moves (right, a table only);
   - Rotation detail: the sectors' quadrant now and before, speed and last change (left), the stocks (right, a table only);
   - Stock momentum quadrant: the stocks per corner (left), the chosen sectors' stocks on 1M x 5D (chart, opsi 2), the stocks
     in the chart's view (table). */
import * as M from './model.ts';
import { calc, shown } from './ctx.ts';
import { mapDate, ROT_SEL, rotFill } from './cards/rot.ts';
import { QUAD_TEXT, angHue } from './quad-colors.ts';
import { esc } from './ui.ts';
import { W, byWeight } from './words.ts';
import { addTo, pickOf, isHi, anyHi, chosenOf, dropLine, lineKind, secC, seedSort, seedExtra, choose, colOf, legend, qTag, QC, railWire, scatterChart, seg, stocksOf, sw, table, tdNum, tdText, tdTicker, type XDef, type XPoint, type XV } from './xv.ts';

type N = M.N;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const f2 = (v: number) => { const r = +v.toFixed(2); return (r < 0 ? '−' : '') + Math.abs(r).toFixed(2) }, pctS = (v: number) => M.pct(v, 1), ppS = (v: number) => M.pp(v, 1);
const dl = (D: M.Data, i: number) => M.dateIn(D.dates[i], D.ref);
/** a stock's rotation against the market (the same measure as the sectors', model.ts rotation), once per closes array */
const ROT = new WeakMap<N[], { rs: N[]; mom: N[] }>();
const rotOf = (c: N[], IH: N[]) => { let g = ROT.get(c); if (!g) { g = M.rotation(c, IH); ROT.set(c, g) } return g };
const angC = angHue;                                // UD450 B f: the card's compass colours (quad-colors.ts)
const secCol = (D: M.Data, st: { sel: string; extra: string[] }) => ({ k: 'n', label: 'Sector', w: 122, l: true, txt: true, html: (r: any) => tdText(`${sw(colOf(st, r.n))}${esc(D.short(r.n))}`) });
const stkSec = (D: M.Data, st: { sel: string; extra: string[] }) => ({ k: 'sec', label: 'Sector', w: 96, l: true, txt: true, html: (r: any) => tdText(`${sw(colOf(st, r.sec))}${esc(D.short(r.sec))}`) });
const tdQ = (q: M.Quad | null) => tdText(qTag(q));
const tick = (r: any) => tdTicker(r.t, r.n);
/** the last change of quadrant up to session E (the card's rule, cards/rot.ts rbRows) */
function lastChange(q: (M.Quad | null)[], E: number) { for (let i = E; i > 0; i--) if (q[i] && q[i - 1] && q[i] !== q[i - 1]) return { li: i, from: q[i - 1] as M.Quad }; return { li: -1, from: null as M.Quad | null } }
const lastCell = (D: M.Data, r: { li: number; from: M.Quad | null }) => (r.li < 0 ? '<td class="l">—</td>' : `<td class="l">${esc(dl(D, r.li))} <span class="mut">from</span> ${qTag(r.from)}</td>`);

/* ===================== Rotation map ===================== */
export const rmWin: XDef = { mode: 'chart', open(x) {
  // UD242 A: the sectors the card's map has selected are the window's compared ones
  const D = x.D, sel0 = shown(x.c), st = pickOf(x, { tw: [2, 4, 8].includes(x.c.S.rotT) ? x.c.S.rotT : 4, sel: sel0, extra: seedExtra(D, sel0, x.c.S.rotSel.filter(n => n !== D.market)), pick: null as string | null, peekS: null as string | null });
  railWire(x, (k, v) => { st.tw = +v; x.draw() });
  x.lgClick = id => { if (!id.startsWith('x:')) return false; dropLine(st, id.slice(2)); return true };
  return () => {
    const K = calc(D), E = mapDate(x.c), LB = 5 * st.tw, chosen = chosenOf(st);
    const qOf = (n: string) => K.q[n][E] ?? null, qc = (n: string) => QC[qOf(n) as string] || 'var(--text-3)';
    x.el.rail.innerHTML = seg('tw', 'Tail', [['2', '2W'], ['4', '4W'], ['8', '8W']], String(st.tw));
    x.win.setTitle(W.rot.title || 'Rotation map', `Sectors on the map, their stocks in the table · ${dl(D, E)}`);
    x.el.lt.textContent = 'Sectors on the map'; x.el.ls.textContent = W.xv.ctrlAdds;
    table(x, x.el.lb, { id: 'rm-l', key: r => r.n, def: { k: 'sp', dir: -1 }, note: x.el.ln,
      cols: [secCol(D, st), { k: 'q', label: 'Quadrant', w: 104, l: true, txt: true, html: r => tdQ(r.q) },
        { k: 'rs', label: 'Relative<br>strength', name: 'Relative strength', w: 72, html: r => tdNum(r.rs, f2, false) }, { k: 'mom', label: 'Momentum', w: 78, html: r => tdNum(r.mom, f2, false) },
        { k: 'hd', label: () => `Heading<br>${st.tw}W`, name: 'Heading', w: 108, l: true, txt: true, html: r => tdText(esc(r.hd)) }, { k: 'sp', label: () => `Speed<br>${st.tw}W`, name: 'Speed', w: 64, html: r => tdNum(r.sp, f2, false) }],
      rows: () => D.names.map(n => { const g = K.rot[n], m = M.move(g, E, LB); return { n, q: qOf(n), rs: g.rs[E], mom: g.mom[E], hd: m ? M.heading(m.deg) : '—', sp: m ? m.sp : null } }),
      on: r => isHi(st, r.n), onRow: (n, e) => { (e.ctrlKey || e.metaKey) ? addTo(st, n) : choose(st, n) && (st.pick = null); x.draw() },
      onPeek: n => { if (st.peekS !== n) { st.peekS = n; x.repaint() } } });
    x.el.cht.textContent = `Relative strength × momentum vs ${D.market}`; x.el.chs.textContent = `across = relative strength · up = momentum · tail ${st.tw}W · ${dl(D, E)}`;
    // the map keeps the card's selected state (the user 2026-12-13): the chosen sectors are the large ones (RF13: a click
    // highlights, Ctrl/Cmd adds or removes, a click again or Esc clears). UD422 "B" (the user 2026-12-17): a chosen sector's
    // dot, its tail and its legend chip take the sector's own colour (sector-colors.ts, as its swatch in the tables); the
    // quadrants' tints stay, and the other sectors stay as they were, faded in their quadrant's colour. The card draws by the
    // same rule (UD433 B, cards/rot.ts rotFill)
    const cOf = (n: string, on: boolean) => rotFill(n, on, qc(n));
    legend(x, [{ id: 'sel', t: D.short(st.sel), c: cOf(st.sel, chosen.includes(st.sel)) }, ...chosen.filter(n => n !== st.sel).map(n => ({ id: 'x:' + n, t: D.short(n), c: cOf(n, true), rm: true })), { id: 'o', t: 'Other sectors (faded)', c: '#d1d5db' }]);
    // the card's own selected state (no opsi 2 on this map): the chosen ones full, larger, bold and with a strong tail in their
    // sector's colour (UD422 B); the others faded in their quadrant's colour (the user 2026-12-13). Sizes, weights and
    // opacities: one rule with the card, cards/rot.ts ROT_SEL (UD288 B)
    const ON = ROT_SEL.on, OFF = ROT_SEL.off;
    const pts = (): XPoint[] => D.names.map(n => { const g = K.rot[n], on = chosen.includes(n), pk = n === st.peekS, c = cOf(n, on), q = qOf(n);
      const tail = Array.from({ length: st.tw }, (_, j) => [g.rs[E - 5 * (st.tw - j)], g.mom[E - 5 * (st.tw - j)]] as [N, N]).filter(t => fin(t[0]) && fin(t[1])) as [number, number][];
      return { n, x: g.rs[E] as number, y: g.mom[E] as number, r: on ? ON.r : 6, fill: c, op: on || pk ? 1 : OFF.op, stroke: 'var(--surface)', sw: on ? ON.sw : 1, label: D.short(n), lc: on ? 'var(--text)' : pk ? 'var(--text-2)' : '#b3b9c2', strong: on, tail, tailOp: on ? ON.tailOp : pk ? 0.55 : OFF.tailOp, ...(on ? { tailW: ON.tailW, tailDot: ON.tailDot } : {}),
        lg: n === st.sel ? 'sel' : on ? 'x:' + n : 'o', tip: `<b>${esc(n)}</b><br>Relative strength ${f2(g.rs[E] as number)}<br>Momentum ${f2(g.mom[E] as number)}<br>${esc(W.quad[q as string] || '—')}<br><span class="mut">${esc(W.xv.clickLine)}</span>` } }).filter(p => fin(p.x) && fin(p.y));
    scatterChart(x, x.el.cv, { id: 'xv-rm', key: `${st.tw}|${E}`, points: pts, cx: 100, cy: 100, quads: [W.quad.Leading, W.quad.Weakening, W.quad.Lagging, W.quad.Improving], xt: `Relative strength (100 = moving with ${D.market})`, yt: 'Momentum (100 = steady)', fx: v => v.toFixed(1), fy: v => v.toFixed(1),
      sel: () => null, click: (p, e) => { (e.ctrlKey || e.metaKey) ? addTo(st, p.n) : choose(st, p.n) && (st.pick = null); x.draw() } });
    const S2 = stocksOf(x, chosen);
    const rows = S2.list.map(s => { const g = rotOf(s.c, D.IH), m = M.move(g, E, LB); return { ...s, q: M.quad(g.rs[E], g.mom[E]), q0: M.quad(g.rs[E - LB], g.mom[E - LB]), rs: g.rs[E], mom: g.mom[E], hd: m ? M.heading(m.deg) : '—', sp: m ? m.sp : null } });
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => D.short(n)).join(' + ')}`; x.el.tbs.textContent = S2.note || `${rows.length} · the stocks of the sector(s) chosen on the map`;
    table(x, x.el.tw, { id: 'rm-r', key: r => r.t, def: { k: 'sp', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => S2.note || W.win.noRows,
      cols: [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: tick }, stkSec(D, st), { k: 'q', label: 'Quadrant', w: 104, l: true, txt: true, html: r => tdQ(r.q) },
        { k: 'q0', label: () => `Quadrant<br>${st.tw}W ago`, name: 'Quadrant before', w: 104, l: true, txt: true, html: r => tdQ(r.q0) },
        { k: 'rs', label: 'Relative<br>strength', name: 'Relative strength', w: 72, html: r => tdNum(r.rs, f2, false) }, { k: 'mom', label: 'Momentum', w: 78, html: r => tdNum(r.mom, f2, false) },
        { k: 'hd', label: 'Heading', w: 108, l: true, txt: true, html: r => tdText(esc(r.hd)) }, { k: 'sp', label: 'Speed', w: 60, html: r => tdNum(r.sp, f2, false) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

/* ===================== Direction and speed ===================== */
export const dsWin: XDef = { mode: 'table', leftW: 470, open(x) {
  const D = x.D, st = pickOf(x, { nw: [1, 2, 4].includes(x.c.S.cmpW) ? x.c.S.cmpW : 1, sort: x.c.S.cmpS === 'sp' ? 'sp' : 'ang', sel: shown(x.c), extra: [] as string[], pick: null as string | null });
  railWire(x, (k, v) => { if (k === 'nw') st.nw = +v; else st.sort = v; x.draw() });
  const lb = x.el.lb;
  lb.onclick = e => { const t = (e.target as Element).closest('.cpi') as HTMLElement | null; if (!t) return; const n = t.dataset.n as string; if (e.ctrlKey || e.metaKey) addTo(st, n); else if (choose(st, n)) st.pick = null; x.draw() };
  lb.onkeydown = e => { const t = (e.target as Element).closest('.cpi') as HTMLElement | null; if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); t.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: e.ctrlKey, metaKey: e.metaKey })) } };
  return () => {
    const K = calc(D), E = mapDate(x.c), LB = 5 * st.nw, chosen = chosenOf(st);
    x.el.rail.innerHTML = seg('nw', 'Window', [['1', '1W'], ['2', '2W'], ['4', '4W']], String(st.nw)) + seg('sort', 'Sort', [['ang', 'Angle'], ['sp', 'Speed']], st.sort);
    x.win.setTitle(W.rotD.title, `The move in relative strength × momentum · 0–90° = strengthening · ${dl(D, E)}`);
    x.el.lt.textContent = 'Sectors'; x.el.ls.textContent = `over ${st.nw}W to ${dl(D, E)} · ${W.xv.ctrlAdds}`;
    const v = D.names.map(n => ({ n, m: M.move(K.rot[n], E, LB), q: K.q[n][E] ?? null })).filter(q => q.m) as { n: string; m: NonNullable<ReturnType<typeof M.move>>; q: M.Quad | null }[];
    const mx = Math.max(0, ...v.map(q => q.m.sp)) || 1; v.sort((p, q) => (st.sort === 'sp' ? q.m.sp - p.m.sp : p.m.deg - q.m.deg));
    // the card's compass tiles (cards/rot.ts rotD) at their own size, a highlighted one ringed in ink, another drawn sector's in its colour (RF13)
    lb.innerHTML = `<div class="xv-cmp" data-chart>${v.map(q => { const L2 = 10 + (22 * q.m.sp) / mx, c = angC(q.m.deg), a0 = (q.m.deg * Math.PI) / 180, ex = 40 + L2 * Math.cos(a0), ey = 40 - L2 * Math.sin(a0), on = isHi(st, q.n), sc = colOf(st, q.n);
      const tip = `<b>${esc(D.short(q.n))}</b> · ${esc(W.quad[q.q as string] || '—')}<br>${esc(W.rotD.tip(q.m.deg.toFixed(0), q.m.sp.toFixed(2), st.nw))}<br>${esc(W.rotD.deltas(M.ppx(q.m.dx, 2), M.ppx(q.m.dy, 2)))}<br><span class="mut">${esc(W.xv.clickLine)}</span>`;
      return `<div class="cpi${on ? ' on2' : ''}" data-n="${esc(q.n)}" role="button" tabindex="0" aria-pressed="${on}" data-tip="${esc(tip)}"${sc && !on ? ` style="border-color:${sc};box-shadow:inset 0 0 0 .5px ${sc}"` : ''}><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" fill="var(--surface-2)" stroke="var(--border)"/><line x1="6" x2="74" y1="40" y2="40" stroke="var(--border)"/><line x1="40" x2="40" y1="6" y2="74" stroke="var(--border)"/><line x1="40" y1="40" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="${c}" stroke-width="3" stroke-linecap="round"/><circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="4" fill="${c}"/></svg><b title="${esc(q.n)}">${esc(D.short(q.n))}</b><span style="color:${(QUAD_TEXT as Record<string, string>)[q.q as string] || 'var(--text-3)'}">${q.m.deg.toFixed(0)}°</span></div>` }).join('')}</div><div class="xv-lgd"><span>${esc(W.rotD.foot)}</span></div>`;
    x.el.ln.hidden = true;
    const S2 = stocksOf(x, chosen);
    const rows = S2.list.map(s => { const g = rotOf(s.c, D.IH), m = M.move(g, E, LB); return { ...s, deg: m ? m.deg : null, hd: m ? M.heading(m.deg) : '—', sp: m ? m.sp : null, dx: m ? m.dx : null, dy: m ? m.dy : null, q: M.quad(g.rs[E], g.mom[E]) } });
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => D.short(n)).join(' + ')}`; x.el.tbs.textContent = S2.note || `${rows.length} · the move over ${st.nw === 1 ? 'the week' : st.nw + ' weeks'} to ${dl(D, E)}`;
    table(x, x.el.tw, { id: 'ds-r', key: r => r.t, def: { k: 'sp', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => S2.note || W.win.noRows,
      cols: [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: tick }, stkSec(D, st),
        { k: 'deg', label: 'Direction', w: 72, html: r => tdNum(r.deg, q => q.toFixed(0) + '°', false) },
        { k: 'hd', label: 'Heading', w: 116, l: true, txt: true, html: r => tdText(`<i class="xv-dot" style="background:${fin(r.deg) ? angC(r.deg) : 'var(--sx-dim)'}"></i>${esc(r.hd)}`) },
        { k: 'sp', label: 'Speed', w: 60, html: r => tdNum(r.sp, f2, false) }, { k: 'dx', label: 'Δ strength', w: 80, html: r => tdNum(r.dx, q => M.ppx(q, 2)) },
        { k: 'dy', label: 'Δ momentum', w: 90, html: r => tdNum(r.dy, q => M.ppx(q, 2)) }, { k: 'q', label: 'Quadrant', w: 104, l: true, txt: true, html: r => tdQ(r.q) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

/* ===================== Rotation detail ===================== */
export const rtWin: XDef = { mode: 'table', open(x) {
  const D = x.D, mo = D.P('1M'), st = pickOf(x, { pk: [5, 10, mo].includes(x.c.S.rotP) ? x.c.S.rotP : 5, sel: shown(x.c), extra: [] as string[], pick: null as string | null });
  // UD242 A: the sectors in the card's order (its sort, where the window has the column)
  seedSort(x, 'rt-l', x.c.S.rotS, null, k => (k === 'sn' ? 'n' : k === 'sp' || k === 'li' ? k : null));       // the card's quadrant order has no column here
  railWire(x, (k, v) => { st.pk = +v; x.draw() });
  return () => {
    const K = calc(D), E = mapDate(x.c), lab = st.pk === mo ? '1M' : st.pk + 'D', chosen = chosenOf(st);
    x.el.rail.innerHTML = seg('pk', 'Previous', [[5, '5D ago'], [10, '10D ago'], [mo, '1M ago']].map(([v, t]) => [String(v), String(t)] as [string, string]), String(st.pk));
    x.win.setTitle(W.rotB.title, `Quadrant changes of the sectors and their stocks · ${dl(D, E)}`);
    x.el.lt.textContent = 'Quadrant now and before'; x.el.ls.textContent = W.xv.ctrlAdds;
    table(x, x.el.lb, { id: 'rt-l', key: r => r.n, def: { k: 'sp', dir: -1 }, note: x.el.ln,
      cols: [secCol(D, st), { k: 'q', label: 'Current<br>quadrant', name: 'Current quadrant', w: 104, l: true, txt: true, html: r => tdQ(r.q) },
        { k: 'q0', label: () => `Previous<br>(${lab} ago)`, name: 'Previous', w: 104, l: true, txt: true, html: r => tdQ(r.q0) }, { k: 'sp', label: 'Speed', w: 60, html: r => tdNum(r.sp, f2, false) },
        { k: 'li', label: 'Last change', w: 200, l: true, html: r => lastCell(D, r) }],
      rows: () => D.names.map(n => { const q = K.q[n], m = M.move(K.rot[n], E, st.pk); return { n, q: q[E] ?? null, q0: q[E - st.pk] ?? null, sp: m ? m.sp : null, ...lastChange(q, E) } }),
      on: r => isHi(st, r.n), onRow: (n, e) => { (e.ctrlKey || e.metaKey) ? addTo(st, n) : choose(st, n) && (st.pick = null); x.draw() } });
    const S2 = stocksOf(x, chosen);
    const rows = S2.list.map(s => { const g = rotOf(s.c, D.IH), q = g.rs.map((v, i) => M.quad(v, g.mom[i])), m = M.move(g, E, st.pk); return { ...s, q: q[E], q0: q[E - st.pk] ?? null, sp: m ? m.sp : null, ...lastChange(q, E), r: M.ret(s.c, E, st.pk) } });
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => D.short(n)).join(' + ')}`; x.el.tbs.textContent = S2.note || `${rows.length} · quadrant now vs ${lab} ago · speed = distance moved in relative strength × momentum in ${st.pk} sessions`;
    table(x, x.el.tw, { id: 'rt-r', key: r => r.t, def: { k: 'sp', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => S2.note || W.win.noRows,
      cols: [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: tick }, stkSec(D, st),
        { k: 'q', label: 'Current<br>quadrant', name: 'Current quadrant', w: 104, l: true, txt: true, html: r => tdQ(r.q) }, { k: 'q0', label: () => `Previous<br>(${lab} ago)`, name: 'Previous', w: 104, l: true, txt: true, html: r => tdQ(r.q0) },
        { k: 'sp', label: 'Speed', w: 60, html: r => tdNum(r.sp, f2, false) }, { k: 'li', label: 'Last change', w: 200, l: true, html: r => lastCell(D, r) },
        { k: 'r', label: () => `Return<br>${lab}`, name: 'Return', w: 70, html: r => tdNum(r.r, pctS) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() } });
  };
} };

/* ===================== Stock momentum quadrant ===================== */
export const rqWin: XDef = { mode: 'chart', open(x) {
  // UD242 A: the card's picked stock
  const D = x.D, st = pickOf(x, { bm: x.c.S.rotBm === 'sec' ? 'sec' : 'ih', sel: shown(x.c), extra: [] as string[], pick: x.c.S.rqT as string | null, peekT: null as string | null, inView: null as M.N[] | null });
  railWire(x, (k, v) => { st.bm = v; st.inView = null; x.draw() });
  x.lgClick = id => { if (!id.startsWith('x:')) return false; dropLine(st, id.slice(2)); st.inView = null; return true };
  return () => {
    const mo = D.P('1M'), wk = D.P('1W'), bn = st.bm === 'ih' ? D.market : 'sector index', chosen = chosenOf(st);
    const b = (sec: string) => { const a = st.bm === 'ih' ? D.IH : D.sec(sec); return { b1: M.ret(a, D.E, mo), b5: M.ret(a, D.E, wk) } };
    const corner = (p: { x: number; y: number }) => (p.x >= 0 && p.y >= 0 ? 'Up on both' : p.x < 0 && p.y < 0 ? 'Down on both' : p.y >= 0 ? '5D up, 1M down' : '1M up, 5D down');
    const ptsOf = (sec: string) => { const { b1, b5 } = b(sec), ms = D.members(sec), tot = ms.reduce((q, r) => q + (fin(r.w) ? (r.w as number) : 0), 0);
      return ms.filter(r => fin(r.r1m) && fin(r.r5d) && fin(b1) && fin(b5)).map(r => ({ t: r.t, n: r.n, sec, x: (r.r1m as number) - (b1 as number), y: (r.r5d as number) - (b5 as number), r1: r.r1m as number, r5: r.r5d as number, w: tot && fin(r.w) ? (r.w as number) / tot : 0 })) };
    x.el.rail.innerHTML = seg('bm', 'Relative to', [['ih', D.market], ['sec', 'Sector index']], st.bm);
    x.win.setTitle(`${D.short(st.sel)} · stock momentum quadrant`, `The stocks of the chosen sector(s) · ${M.dateIn(D.dates[D.E], D.ref)}`);
    x.el.lt.textContent = 'Stocks per corner'; x.el.ls.textContent = W.xv.ctrlAdds;
    table(x, x.el.lb, { id: 'rq-l', key: r => r.n, def: { k: 'ub', dir: -1 }, note: x.el.ln,
      cols: [secCol(D, st), { k: 'ub', label: 'Up on<br>both', name: 'Up on both', w: 60, html: r => `<td class="up">${r.ub}</td>` }, { k: 'u5', label: '5D up<br>only', name: '5D up only', w: 58, html: r => `<td>${r.u5}</td>` },
        { k: 'u1', label: '1M up<br>only', name: '1M up only', w: 58, html: r => `<td>${r.u1}</td>` }, { k: 'db', label: 'Down on<br>both', name: 'Down on both', w: 64, html: r => `<td class="down">${r.db}</td>` },
        { k: 'r5', label: () => `5D vs<br>${esc(D.market)}`, name: `5D vs ${D.market}`, w: 70, html: r => tdNum(r.r5, ppS) }],
      rows: () => D.names.map(n => { const ps = ptsOf(n); return { n, ub: ps.filter(p => p.x >= 0 && p.y >= 0).length, u5: ps.filter(p => p.x < 0 && p.y >= 0).length, u1: ps.filter(p => p.x >= 0 && p.y < 0).length, db: ps.filter(p => p.x < 0 && p.y < 0).length, r5: M.minus(M.ret(D.sec(n), D.E, wk), M.ret(D.IH, D.E, wk)) } }),
      on: r => isHi(st, r.n), onRow: (n, e) => { (e.ctrlKey || e.metaKey) ? addTo(st, n) : choose(st, n) && (st.pick = null); st.inView = null; x.draw() } });
    const all = chosen.flatMap(ptsOf);
    x.el.cht.textContent = 'Stocks on 1M × 5D'; x.el.chs.textContent = `across = 1M − ${bn}, up = 5D − ${bn} (pp) · size = ${byWeight(D.weightLabel)}`;
    // RF13: the table's sector's stocks by their 5D side, every other highlighted sector's in its own colour (× takes it away)
    legend(x, [{ id: 'u', t: `5D above ${bn}`, c: 'var(--up)' }, { id: 'd', t: `5D below ${bn}`, c: 'var(--down)' }, ...chosen.filter(n => n !== st.sel).map(n => ({ id: 'x:' + n, t: D.short(n), c: secC(n), rm: true })), { id: 'sz', t: `size = ${byWeight(D.weightLabel)}`, c: '#d4d4d4', nt: true }]);
    // C-09: the 8 largest stocks are named, as on the card (a weight over 6 % named none on a sector of 100 stocks)
    const big = new Set([...all].sort((p, q) => q.w - p.w).slice(0, 8).map(p => p.t));
    const tipOf = (p: typeof all[0]) => `<b>${esc(p.t)}</b> · ${esc(p.n)} · ${esc(D.short(p.sec))}<br>1M vs ${esc(bn)} ${esc(M.pp(p.x, 1))}<br>5D vs ${esc(bn)} ${esc(M.pp(p.y, 1))}<br><span class="mut">${esc(W.xv.pick)}</span>`;
    scatterChart(x, x.el.cv, { id: 'xv-rq', key: `${st.bm}|${chosen.join(',')}`, cx: 0, cy: 0, quads: ['Up on both', '1M up, 5D down', 'Down on both', '5D up, 1M down'], xt: `1M return − ${bn} (pp)`, yt: `5D return − ${bn} (pp)`, fx: v => M.pp(v, 1), fy: v => M.pp(v, 1),
      points: () => all.map(p => { const own = p.sec !== st.sel, c = own ? secC(p.sec) : p.y >= 0 ? 'var(--up)' : 'var(--down)';
        return { n: p.t, x: p.x, y: p.y, r: 4 + Math.sqrt(p.w) * 16, fill: c, op: 0.75, label: big.has(p.t) || p.t === st.peekT ? p.t : '', lc: 'var(--text-2)', lg: own ? 'x:' + p.sec : p.y >= 0 ? 'u' : 'd', tip: tipOf(p) } }),
      sel: () => { const p = st.pick ? all.find(q => q.t === st.pick) : null; return p ? { n: p.t, x: p.x, y: p.y, r: 4 + Math.sqrt(p.w) * 16, fill: '', label: p.t } : null },
      click: p => { st.pick = st.pick === p.n ? null : p.n; x.draw() },
      view: z => { st.inView = z ? [z.x0, z.x1, z.y0, z.y1] : null; x.draw() } });
    const iv = st.inView, rows = all.filter(p => !iv || (p.x >= iv[0] && p.x <= iv[1] && p.y >= iv[2] && p.y <= iv[3])).map(p => ({ ...p, c: corner(p) }));
    x.el.tbt.textContent = `Stocks in ${chosen.map(n => D.short(n)).join(' + ')}`; x.el.tbs.textContent = iv ? W.xv.inView(rows.length, all.length) : W.xv.nOf(rows.length, all.length);
    table(x, x.el.tw, { id: 'rq-r', key: r => r.t, def: { k: 'y', dir: -1 }, note: x.el.tn, search: r => r.t + ' ' + r.n, empty: () => (iv ? 'No stock in the chart’s view' : W.win.noRows),
      cols: [{ k: 't', label: 'Ticker · name', w: 150, l: true, txt: true, html: tick }, stkSec(D, st), { k: 'c', label: 'Corner', w: 116, l: true, txt: true, html: r => tdText(esc(r.c)) },
        { k: 'x', label: () => `1M vs<br>${esc(bn)}`, name: '1M vs benchmark', w: 84, html: r => tdNum(r.x, ppS) }, { k: 'y', label: () => `5D vs<br>${esc(bn)}`, name: '5D vs benchmark', w: 84, html: r => tdNum(r.y, ppS) },
        { k: 'r1', label: 'Return<br>1M', name: 'Return 1M', w: 70, html: r => tdNum(r.r1, pctS) }, { k: 'r5', label: 'Return<br>5D', name: 'Return 5D', w: 70, html: r => tdNum(r.r5, pctS) },
        { k: 'w', label: 'Weight', w: 64, html: r => tdNum(r.w * 100, q => q.toFixed(1) + '%', false) }],
      rows: () => rows, on: r => r.t === st.pick, onRow: t => { st.pick = st.pick === t ? null : t; x.draw() }, onPeek: t => { if (st.peekT !== t) { st.peekT = t; x.repaint() } } });
  };
} };
