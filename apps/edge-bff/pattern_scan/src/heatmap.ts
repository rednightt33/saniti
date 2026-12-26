/* EXEC-CHART-PATTERNS F3: Patterns × timeframe (mockup v8, the heatmap option the user chose; four timeframes since mockup v9,
   PS-R3: 15m, 1h, 4h, 1D; PS-R9: a count filters the table, app.ts hooks.pick): the families, each opened
   to its shapes by a click or "Expand all", every timeframe with its up and its down count as tiles (UI_TABLES_LAYOUT T10);
   its head as Broker P&L's "Price to" group (a line on top, a line under each timeframe over its two columns, a line under
   the head); sortable by its heads (T9, several keys, shared/table-sort.ts); whole rows in its own scroll (T2,
   shared/table-fit.ts fitList); the families opened that fit, and again when the panel is made taller while the viewer has opened
   none (CP239). A count filters the table. Since 2026-12-26: the column "All · up vs down" between the names and the tiles (CP239,
   the user: "pake B"): how many on every timeframe and the share that breaks up; a click lists them; a timeframe's head filters the
   page to it, the other timeframes' tiles fade (CP240); the tile under the pointer takes its direction's full colour and its
   pattern's and timeframe's names turn bold (CP240, the user: "3 Warna penuh"): three class changes, nothing drawn again. */
import { fitList, listMetrics } from '../../shared/table-fit.ts';
import { dragging } from './split.ts';
import { orderRows, sortClick, sortMark, sortNote, type SortKey } from '../../shared/table-sort.ts';
import { counts, esc, famN, famShapes, FAMG, FAMS, glyph, PBY, shade, shapeN, SHAPES, TFS, type Shape } from './model.ts';
import type { Dir, Row, Tf } from './types.ts';

export interface HeatState { tf: string; open: Set<number>; keys: SortKey[]; cell: string | null }
export interface HeatHooks {
  /** a count clicked: its types on its timeframe (again: every type back) */
  pick(types: string[] | null, tf: Tf | null, cellKey: string | null): void;
  /** a shape's name clicked: its two types (again: every type back) */
  shape(types: string[]): void;
  /** the bar over every timeframe clicked: these types on every timeframe (again: every type back) */
  every(types: string[]): void;
  /** a timeframe's head clicked: that timeframe alone (again: every one) */
  tf(t: Tf): void;
}
const keyName = (k: string) => (k === 'name' ? 'name' : k === 'all' ? 'all timeframes' : `${k.split('|')[0]} ${k.endsWith('|-1') ? '▼' : '▲'}`);

export function makeHeat(box: HTMLElement, table: HTMLTableElement, sortHint: HTMLElement, allBtn: HTMLButtonElement, hooks: HeatHooks) {
  const H: HeatState = { tf: 'all', open: new Set(), keys: [], cell: null };
  let rows: Row[] = [], scanned = new Set<Tf>(), dirDim = 'all', pats = new Set<string>(), opened = false, auto = true, unserved = new Set<Tf>();
  const nameOf = (f: number) => FAMS[f];
  function draw() {
    const c = counts(rows);
    const fN = (f: number, tf: Tf, d: Dir) => famN(c, f, tf, d), sN = (s: Shape, tf: Tf, d: Dir) => shapeN(c, s, tf, d);
    const fMax = Math.max(1, ...FAMS.flatMap((_, f) => TFS.flatMap(t => [fN(f, t.k, 1), fN(f, t.k, -1)]))), sMax = Math.max(1, ...SHAPES.flatMap(s => TFS.flatMap(t => [sN(s, t.k, 1), sN(s, t.k, -1)])));
    const cmp = <T,>(v: (x: T, k: string) => string | number) => (a: T, b: T, { k, dir }: SortKey) => { const x = v(a, k), y = v(b, k); return (typeof x === 'string' ? x.localeCompare(String(y)) : (x as number) - (y as number)) * dir };
    /* every timeframe of the last screen together: [how many break up, how many down] */
    const both = (n: (t: Tf, d: Dir) => number) => ([1, -1] as Dir[]).map(d => TFS.reduce((a, t) => a + (scanned.has(t.k) ? n(t.k, d) : 0), 0));
    const fAll = (f: number) => both((t, d) => fN(f, t, d)), sAll = (s: Shape) => both((t, d) => sN(s, t, d)), sum = (v: number[]) => v[0] + v[1];
    const bar = ([u, d]: number[], types: string[], name: string) => `<td class="ex" tabindex="-1" data-every="${types.join(',')}" title="${esc(`${name}, every timeframe: ${u} ▲, ${d} ▼`)}"><span class="exw"><b>${(u + d).toLocaleString('en-US')}</b><span class="exb">${u ? `<i class="u" style="flex:${u}"></i>` : ''}${d ? `<i class="d" style="flex:${d}"></i>` : ''}</span></span></td>`;
    const fv = (f: number, k: string) => (k === 'name' ? nameOf(f) : k === 'all' ? sum(fAll(f)) : fN(f, k.split('|')[0] as Tf, +k.split('|')[1] as Dir));
    const sv = (s: Shape, k: string) => (k === 'name' ? s.n : k === 'all' ? sum(sAll(s)) : sN(s, k.split('|')[0] as Tf, +k.split('|')[1] as Dir));
    const fams = orderRows(FAMS.map((_, f) => f), H.keys, cmp(fv), (a, b) => a - b);
    /* a tile is lit while the list shows the patterns it counts: its timeframe, its direction and one of its types chosen (the user
       2026-12-26: "kalau yang kita cek hanya continuation up, kolom dan row continuation up saja yang aktif heatmap wise"); the others
       fade, and so do a row's name and bar and a column's head when none of their tiles is lit */
    const lit = (types: string[], t: Tf | null, d: Dir | null) => (H.tf === 'all' || t === null || H.tf === t) && !(d !== null && ((dirDim === 'bull' && d === -1) || (dirDim === 'bear' && d === 1))) && types.some(k => pats.has(k));
    const far = (types: string[], t: Tf | null = null, d: Dir | null = null) => (lit(types, t, d) ? '' : ' far');
    const typesOf = (ss: readonly Shape[], d: Dir | null = null) => ss.flatMap(x => (d === null ? [x.up[0], x.dn[0]] : [(d === 1 ? x.up : x.dn)[0]]));
    // the lit tiles are shaded among themselves, so they stand out whatever the faded ones count
    const most = (n: (d: Dir, t: Tf) => number, types: (d: Dir) => string[]) => Math.max(0, ...TFS.flatMap(t => ([1, -1] as Dir[]).map(d => (lit(types(d), t.k, d) ? n(d, t.k) : 0))));
    const fLit = Math.max(1, ...FAMS.map((_, f) => most((d, t) => fN(f, t, d), d => typesOf(famShapes(f), d)))), sLit = Math.max(1, ...SHAPES.map(x => most((d, t) => sN(x, t, d), d => typesOf([x], d))));
    const rowLit = (ss: readonly Shape[]) => TFS.some(t => ([1, -1] as Dir[]).some(d => lit(typesOf(ss, d), t.k, d)));
    const ar = (k: string) => `<span class="ar" aria-hidden="true">${sortMark(H.keys, k).trim()}</span>`;
    const asort = (k: string) => { const i = H.keys.findIndex(o => o.k === k); return i < 0 ? 'none' : H.keys[i].dir < 0 ? 'descending' : 'ascending' };
    const tile = (n: number | null, d: Dir, max: number, attr: string, title: string, t: Tf, types: string[]) => {
      if (n === null) return '<td class="ns" title="Not in the last screen"></td>';
      if (!n) return `<td class="z${far(types, t, d)}">·</td>`;
      const pc = shade(n, max), col = d === 1 ? 'var(--up)' : 'var(--down)', key = attr;
      return `<td ${attr} tabindex="-1" class="${H.cell === key ? 'on ' : ''}${pc > 46 ? 'hi' : 'lo'} ${d === 1 ? 'u' : 'd'}${far(types, t, d)}" style="background:color-mix(in srgb,${col} ${pc}%,var(--surface))" title="${esc(title)}">${n < 1000 ? n : `<span class="nf">${n}</span><span class="nk" aria-hidden="true">${(n / 1000).toFixed(1)}k</span>`}</td>`;
    };
    let h = `<colgroup><col class="nm"><col class="xc">${TFS.map(() => '<col><col>').join('')}</colgroup><thead><tr class="tf"><th class="l" rowspan="2" data-sk="name" tabindex="0" aria-sort="${asort('name')}" title="Sort by name">Pattern${ar('name')}</th><th class="exh${H.keys.some(o => o.k === 'all') ? ' on' : ''}" rowspan="2" data-sk="all" tabindex="0" aria-sort="${asort('all')}" title="Every timeframe together: how many, and the share that breaks up (green) and down (red). Sort by it"><span class="lgx">All · up vs down</span><span class="smx">All</span>${ar('all')}</th>`
      + TFS.map(t => `<th colspan="2"${scanned.has(t.k) ? ` data-tfh="${t.k}" tabindex="0" role="button" aria-pressed="${H.tf === t.k}"` : ''} class="${!scanned.has(t.k) ? 'off' : H.tf === t.k ? 'tfon' : H.tf !== 'all' ? 'dimh' : ''}" title="${scanned.has(t.k) ? (H.tf === t.k ? 'Show every timeframe again' : `Show ${t.n} only`) : unserved.has(t.k) ? t.n + ' data is not available right now' : t.n + ' was not in the last screen'}">${t.n}</th>`).join('') + '</tr><tr class="ud">'
      + TFS.map(t => ([1, -1] as Dir[]).map(d => { const k = `${t.k}|${d}`, on = H.keys.some(o => o.k === k), u = d === 1 ? 'u' : 'd', mk = d === 1 ? '▲' : '▼';
        return scanned.has(t.k) ? `<th class="${u}${on ? ' on' : ''}${lit(typesOf(SHAPES, d), t.k, d) ? '' : ' dimh'}" data-sk="${k}" tabindex="0" aria-sort="${asort(k)}" title="Sort by ${t.n} ${d === 1 ? 'breaks up' : 'breaks down'}">${mk}${ar(k)}</th>` : `<th class="${u} off">${mk}</th>` }).join('')).join('')
      + '</tr></thead><tbody>';
    for (const f of fams) {
      const op = H.open.has(f), ss = orderRows(famShapes(f), H.keys, cmp(sv), (a, b) => SHAPES.indexOf(a) - SHAPES.indexOf(b));
      h += `<tr class="fr${op ? ' open' : ''}${rowLit(famShapes(f)) ? '' : ' faded'}"><th class="l" data-fam="${f}" tabindex="0" role="button" aria-expanded="${op}" title="${op ? 'Close' : 'Open'} ${esc(FAMS[f])}"><span class="cv" aria-hidden="true">›</span>${glyph(FAMG[f], 1, 'fg')}${esc(FAMS[f])}<span class="fc">${ss.length}</span></th>${bar(fAll(f), famShapes(f).flatMap(s => [s.up[0], s.dn[0]]), FAMS[f])}`;
      for (const t of TFS) for (const d of [1, -1] as Dir[]) h += tile(scanned.has(t.k) ? fN(f, t.k, d) : null, d, lit(typesOf(famShapes(f), d), t.k, d) ? fLit : fMax, `data-fcell="${f}|${t.k}|${d}"`, `${fN(f, t.k, d)} × ${d === 1 ? '▲' : '▼'} ${FAMS[f]} on ${t.n}`, t.k, typesOf(famShapes(f), d));
      h += '</tr>';
      /* CP91 A (the user 2026-12-20, "opsi A"): a sub-pattern hangs from its family by a tree line, ├ and └ at the last */
      if (op) for (const [j, sh] of ss.entries()) {
        const on = pats.size === 2 && pats.has(sh.up[0]) && pats.has(sh.dn[0]);
        h += `<tr class="sub${j === ss.length - 1 ? ' last' : ''}${rowLit([sh]) ? '' : ' faded'}"><th class="l${on ? ' on' : ''}" data-sh="${sh.s}" tabindex="0" role="button" title="▲ ${esc(sh.up[1])} · ▼ ${esc(sh.dn[1])}"><span class="tg" aria-hidden="true"></span>${glyph(sh.s, 1, 'sg')}${esc(sh.n)}</th>${bar(sAll(sh), [sh.up[0], sh.dn[0]], sh.n)}`;
        for (const t of TFS) for (const [k, d] of [[sh.up[0], 1], [sh.dn[0], -1]] as [string, Dir][]) h += tile(scanned.has(t.k) ? sN(sh, t.k, d) : null, d, lit([k], t.k, d) ? sLit : sMax, `data-cell="${k}|${t.k}"`, `${sN(sh, t.k, d)} × ${d === 1 ? '▲' : '▼'} ${PBY[k]?.n ?? k} on ${t.n}`, t.k, [k]);
        h += '</tr>';
      }
    }
    table.innerHTML = h + '</tbody>';
    allBtn.textContent = H.open.size === FAMS.length ? 'Collapse all' : 'Expand all';
    const note = H.keys.length > 1 ? sortNote(H.keys, keyName) : H.keys.length ? `Sorted by ${keyName(H.keys[0].k)} ${H.keys[0].dir > 0 ? '↑' : '↓'}` : '';
    sortHint.innerHTML = note ? `${esc(note)} · <button class="lnk" type="button" data-mclr>Clear sort</button>` : '';
    sortHint.hidden = !note;
    fit();
  }
  /* T2: whole rows in the room the panel leaves (rows grow at most 1.5 times to fill it); the phone's stacked layout caps it */
  function fit() { if (box.clientHeight) fitList(box, { rows: 'tbody tr' }) }
  /** the families opened, from the first, that leave the list without a scroll: counted from the shared list's own measure of a row
      (table-fit.ts listMetrics), so the matrix is drawn twice, not once a family (30 ms of every opening) */
  function fillOpen() {
    H.open.clear(); draw(); if (!box.clientHeight) return;
    // the most the box may take: its panel's room, or on a phone, where it is as tall as its rows, what the sheet caps it at
    box.style.maxHeight = ''; box.style.flex = ''; box.style.height = '9999px'; const room = box.getBoundingClientRect().height; box.style.height = '';
    const m = listMetrics(box, { rows: 'tbody tr' }); let n = m.n;
    FAMS.forEach((_, f) => { const k = famShapes(f).length; if (m.head + m.first + (n + k) * m.row + m.fr <= room + 1) { H.open.add(f); n += k } });
    if (H.open.size) draw(); else fit();
  }
  box.addEventListener('click', e => {
    const el = e.target as Element;
    const tfh = el.closest('th[data-tfh]') as HTMLElement | null;
    if (tfh) { const t = tfh.dataset.tfh as Tf; H.cell = null; hooks.tf(t); (table.querySelector(`th[data-tfh="${t}"]`) as HTMLElement | null)?.focus({ preventScroll: true }); return }
    const every = el.closest('td[data-every]') as HTMLElement | null;
    if (every) { H.cell = null; hooks.every((every.dataset.every as string).split(',')); return }
    const sk = el.closest('th[data-sk]') as HTMLElement | null;
    if (sk) { H.keys = sortClick(H.keys, sk.dataset.sk as string, sk.dataset.sk === 'name'); draw(); (table.querySelector(`th[data-sk="${sk.dataset.sk}"]`) as HTMLElement | null)?.focus({ preventScroll: true }); return }
    const fam = el.closest('th[data-fam]') as HTMLElement | null;
    if (fam) { auto = false; const f = +(fam.dataset.fam as string); if (H.open.has(f)) H.open.delete(f); else H.open.add(f); draw(); (table.querySelector(`th[data-fam="${f}"]`) as HTMLElement | null)?.focus({ preventScroll: true }); return }
    const sh = el.closest('th[data-sh]') as HTMLElement | null;
    if (sh) { const s = SHAPES.find(x => x.s === sh.dataset.sh); if (s) { H.cell = null; hooks.shape([s.up[0], s.dn[0]]) } return }
    const td = el.closest('td[data-cell],td[data-fcell]') as HTMLElement | null;
    if (td) {
      const key = td.dataset.cell ? `data-cell="${td.dataset.cell}"` : `data-fcell="${td.dataset.fcell}"`;
      if (H.cell === key) { H.cell = null; hooks.pick(null, null, null); return }
      H.cell = key;
      if (td.dataset.cell) { const [k, tf] = (td.dataset.cell as string).split('|'); hooks.pick([k], tf as Tf, key) }
      else { const [f, tf, d] = (td.dataset.fcell as string).split('|'); hooks.pick(famShapes(+f).map(s => s[+d === 1 ? 'up' : 'dn'][0]), tf as Tf, key) }
    }
  });
  box.addEventListener('keydown', e => {
    const th = (e.target as Element).closest('th[data-sk],th[data-fam],th[data-sh],th[data-tfh]') as HTMLElement | null;
    if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); th.click(); return }
    /* E4-8 (check round 2026-12-26): a count and the bar of all timeframes answer the keys as they answer a click: from a row's name
       the arrows go along its cells and up and down, Enter or Space presses, and the focus stays on the cell */
    const at = (e.target as Element).closest('tbody th,tbody td') as HTMLElement | null; if (!at) return;
    const can = (x: Element | undefined) => !!x?.matches('th[tabindex],td[data-cell],td[data-fcell],td[data-every]'), tr = at.parentElement as HTMLTableRowElement;
    if (at.tagName === 'TD' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); const k = ['cell', 'fcell', 'every'].find(x => at.dataset[x]); at.click();
      if (k) (table.querySelector(`td[data-${k}="${CSS.escape(at.dataset[k] as string)}"]`) as HTMLElement | null)?.focus({ preventScroll: true }); return }
    const col = [...tr.children].indexOf(at), dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!dx && !dy) return;
    let r: Element | null = tr, c = col, to: Element | undefined;
    do { c += dx; if (dy) r = dy > 0 ? r!.nextElementSibling : r!.previousElementSibling; to = r?.children[c] } while (to && !can(to));
    if (to) { e.preventDefault(); (to as HTMLElement).focus() }
  });
  /* the tile under the pointer (CP240): its colour is the sheet's (:hover); the names it stands under turn bold here */
  let named: Element[] = [];
  const name = (td: HTMLElement | null) => {
    named.forEach(e => e.classList.remove('nmd')); named = []; if (!td) return;
    const i = [...(td.parentElement as HTMLElement).children].indexOf(td) - 2;
    named = [td.parentElement?.querySelector('th'), table.querySelectorAll('thead tr.tf th[colspan]')[i >> 1], table.querySelectorAll('thead tr.ud th')[i]].filter((e): e is Element => !!e);
    named.forEach(e => e.classList.add('nmd'));
  };
  box.addEventListener('pointerover', e => name((e.target as Element).closest('td[data-cell],td[data-fcell]')));
  box.addEventListener('pointerleave', () => name(null));
  sortHint.addEventListener('click', e => { if ((e.target as Element).closest('[data-mclr]')) { H.keys = []; draw() } });
  allBtn.addEventListener('click', () => { auto = false; if (H.open.size === FAMS.length) H.open.clear(); else FAMS.forEach((_, f) => H.open.add(f)); draw() });
  /* the room changes with the panel, and with the filters' row above the list when it wraps to a second line (a narrower
     panel; 15m's button since PS-R3): either fits the rows again */
  if (typeof ResizeObserver !== 'undefined') { let h0 = 0, b0 = 0; const ro = new ResizeObserver(() => { if (dragging()) return; const h = box.parentElement?.clientHeight || 0, b = box.clientHeight; if (h !== h0 || b !== b0) { h0 = h; b0 = b; fit() } }); ro.observe(box.parentElement as HTMLElement); ro.observe(box) }
  return {
    state: H,
    /** the rows the other filters keep (every timeframe, pattern and direction), the timeframes of the last screen, the
        direction filter (the other direction's tiles fade), the types chosen (a shape's name marked) and the timeframes the
        publication did not serve (CP76: their heads say so) */
    set(r: Row[], sc: Set<Tf>, dir: string, chosen: Set<string>, na: Set<Tf> = new Set()) {
      rows = r; scanned = sc; dirDim = dir; pats = chosen; unserved = na;
      if (!opened && rows.length) { opened = true; fillOpen() } else draw();
    },
    clearCell() { H.cell = null },
    /** the panel's size changed by a border (split.ts): the title row's lines may have changed, so the rows are fitted again; while the
        viewer has opened no family, the ones that fit are open */
    roomed(taller: boolean) { if (taller && auto && opened) fillOpen(); else fit() },
    redraw: draw,
  };
}
