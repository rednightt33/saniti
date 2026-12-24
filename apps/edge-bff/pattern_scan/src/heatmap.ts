/* EXEC-CHART-PATTERNS F3: Patterns × timeframe (mockup v8, the heatmap option the user chose; four timeframes since mockup v9,
   PS-R3: 15m, 1h, 4h, 1D; PS-R9: a count filters the table, app.ts hooks.pick): the 7 families, each opened
   to its shapes by a click or "Expand all", every timeframe with its up and its down count as tiles (UI_TABLES_LAYOUT T10);
   its head as Broker P&L's "Price to" group (a line on top, a line under each timeframe over its two columns, a line under
   the head); sortable by its heads (T9, several keys, shared/table-sort.ts); whole rows in its own scroll (T2,
   shared/table-fit.ts fitList); the first families opened while they fit. A count filters the table. */
import { fitList } from '../../shared/table-fit.ts';
import { orderRows, sortClick, sortMark, sortNote, type SortKey } from '../../shared/table-sort.ts';
import { counts, esc, famN, famShapes, FAMG, FAMS, glyph, PBY, shade, shapeN, SHAPES, TFS, type Shape } from './model.ts';
import type { Dir, Row, Tf } from './types.ts';

export interface HeatState { open: Set<number>; keys: SortKey[]; cell: string | null }
export interface HeatHooks {
  /** a count clicked: its types on its timeframe (again: every type back) */
  pick(types: string[] | null, tf: Tf | null, cellKey: string | null): void;
  /** a shape's name clicked: its two types (again: every type back) */
  shape(types: string[]): void;
}
const keyName = (k: string) => (k === 'name' ? 'name' : `${k.split('|')[0]} ${k.endsWith('|-1') ? '▼' : '▲'}`);

export function makeHeat(box: HTMLElement, table: HTMLTableElement, sortHint: HTMLElement, allBtn: HTMLButtonElement, hooks: HeatHooks) {
  const H: HeatState = { open: new Set(), keys: [], cell: null };
  let rows: Row[] = [], scanned = new Set<Tf>(), dirDim = 'all', pats = new Set<string>(), opened = false, unserved = new Set<Tf>();
  const nameOf = (f: number) => FAMS[f];
  function draw() {
    const c = counts(rows);
    const fN = (f: number, tf: Tf, d: Dir) => famN(c, f, tf, d), sN = (s: Shape, tf: Tf, d: Dir) => shapeN(c, s, tf, d);
    const fMax = Math.max(1, ...FAMS.flatMap((_, f) => TFS.flatMap(t => [fN(f, t.k, 1), fN(f, t.k, -1)]))), sMax = Math.max(1, ...SHAPES.flatMap(s => TFS.flatMap(t => [sN(s, t.k, 1), sN(s, t.k, -1)])));
    const cmp = <T,>(v: (x: T, k: string) => string | number) => (a: T, b: T, { k, dir }: SortKey) => { const x = v(a, k), y = v(b, k); return (typeof x === 'string' ? x.localeCompare(String(y)) : (x as number) - (y as number)) * dir };
    const fv = (f: number, k: string) => (k === 'name' ? nameOf(f) : fN(f, k.split('|')[0] as Tf, +k.split('|')[1] as Dir));
    const sv = (s: Shape, k: string) => (k === 'name' ? s.n : sN(s, k.split('|')[0] as Tf, +k.split('|')[1] as Dir));
    const fams = orderRows(FAMS.map((_, f) => f), H.keys, cmp(fv), (a, b) => a - b);
    const dim = (d: Dir) => (dirDim === 'bull' && d === -1) || (dirDim === 'bear' && d === 1);
    const ar = (k: string) => `<span class="ar" aria-hidden="true">${sortMark(H.keys, k).trim()}</span>`;
    const asort = (k: string) => { const i = H.keys.findIndex(o => o.k === k); return i < 0 ? 'none' : H.keys[i].dir < 0 ? 'descending' : 'ascending' };
    const tile = (n: number | null, d: Dir, max: number, attr: string, title: string) => {
      if (n === null) return '<td class="ns" title="Not in the last screen"></td>';
      if (!n) return `<td class="z${dim(d) ? ' off' : ''}">·</td>`;
      const pc = shade(n, max), col = d === 1 ? 'var(--up)' : 'var(--down)', key = attr;
      return `<td ${attr} tabindex="-1" class="${H.cell === key ? 'on ' : ''}${pc > 46 ? 'hi' : 'lo'} ${d === 1 ? 'u' : 'd'}${dim(d) ? ' off' : ''}" style="background:color-mix(in srgb,${col} ${pc}%,var(--surface))" title="${esc(title)}">${n < 1000 ? n : `<span class="nf">${n}</span><span class="nk" aria-hidden="true">${(n / 1000).toFixed(1)}k</span>`}</td>`;
    };
    let h = `<colgroup><col class="nm">${TFS.map(() => '<col><col>').join('')}</colgroup><thead><tr class="tf"><th class="l" rowspan="2" data-sk="name" tabindex="0" aria-sort="${asort('name')}" title="Sort by name">Pattern${ar('name')}</th>`
      + TFS.map(t => `<th colspan="2" class="${scanned.has(t.k) ? '' : 'off'}" title="${scanned.has(t.k) ? t.n : unserved.has(t.k) ? t.n + ' data is not available right now' : t.n + ' was not in the last screen'}">${t.n}</th>`).join('') + '</tr><tr class="ud">'
      + TFS.map(t => ([1, -1] as Dir[]).map(d => { const k = `${t.k}|${d}`, on = H.keys.some(o => o.k === k), u = d === 1 ? 'u' : 'd', mk = d === 1 ? '▲' : '▼';
        return scanned.has(t.k) ? `<th class="${u}${on ? ' on' : ''}" data-sk="${k}" tabindex="0" aria-sort="${asort(k)}" title="Sort by ${t.n} ${d === 1 ? 'breaks up' : 'breaks down'}">${mk}${ar(k)}</th>` : `<th class="${u} off">${mk}</th>` }).join('')).join('')
      + '</tr></thead><tbody>';
    for (const f of fams) {
      const op = H.open.has(f), ss = orderRows(famShapes(f), H.keys, cmp(sv), (a, b) => SHAPES.indexOf(a) - SHAPES.indexOf(b));
      h += `<tr class="fr${op ? ' open' : ''}"><th class="l" data-fam="${f}" tabindex="0" role="button" aria-expanded="${op}" title="${op ? 'Close' : 'Open'} ${esc(FAMS[f])}"><span class="cv" aria-hidden="true">›</span>${glyph(FAMG[f], 1, 'fg')}${esc(FAMS[f])}<span class="fc">${ss.length}</span></th>`;
      for (const t of TFS) for (const d of [1, -1] as Dir[]) h += tile(scanned.has(t.k) ? fN(f, t.k, d) : null, d, fMax, `data-fcell="${f}|${t.k}|${d}"`, `${fN(f, t.k, d)} × ${d === 1 ? '▲' : '▼'} ${FAMS[f]} on ${t.n}`);
      h += '</tr>';
      /* CP91 A (the user 2026-12-20, "opsi A"): a sub-pattern hangs from its family by a tree line, ├ and └ at the last */
      if (op) for (const [j, sh] of ss.entries()) {
        const on = pats.size === 2 && pats.has(sh.up[0]) && pats.has(sh.dn[0]);
        h += `<tr class="sub${j === ss.length - 1 ? ' last' : ''}"><th class="l${on ? ' on' : ''}" data-sh="${sh.s}" tabindex="0" role="button" title="▲ ${esc(sh.up[1])} · ▼ ${esc(sh.dn[1])}"><span class="tg" aria-hidden="true"></span>${glyph(sh.s, 1, 'sg')}${esc(sh.n)}</th>`;
        for (const t of TFS) for (const [k, d] of [[sh.up[0], 1], [sh.dn[0], -1]] as [string, Dir][]) h += tile(scanned.has(t.k) ? sN(sh, t.k, d) : null, d, sMax, `data-cell="${k}|${t.k}"`, `${sN(sh, t.k, d)} × ${d === 1 ? '▲' : '▼'} ${PBY[k]?.n ?? k} on ${t.n}`);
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
  /** the first families opened while the list fits without scrolling (at least the first) */
  function fillOpen() {
    H.open.clear(); draw();
    for (let f = 0; f < FAMS.length; f++) {
      H.open.add(f); draw();
      box.style.height = ''; box.style.maxHeight = ''; box.style.flex = '';
      const room = box.getBoundingClientRect().height;
      if (table.getBoundingClientRect().height > room + 1) { if (f > 0) { H.open.delete(f); draw() } break }
    }
  }
  box.addEventListener('click', e => {
    const el = e.target as Element;
    const sk = el.closest('th[data-sk]') as HTMLElement | null;
    if (sk) { H.keys = sortClick(H.keys, sk.dataset.sk as string, sk.dataset.sk === 'name'); draw(); (table.querySelector(`th[data-sk="${sk.dataset.sk}"]`) as HTMLElement | null)?.focus({ preventScroll: true }); return }
    const fam = el.closest('th[data-fam]') as HTMLElement | null;
    if (fam) { const f = +(fam.dataset.fam as string); if (H.open.has(f)) H.open.delete(f); else H.open.add(f); draw(); (table.querySelector(`th[data-fam="${f}"]`) as HTMLElement | null)?.focus({ preventScroll: true }); return }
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
    const th = (e.target as Element).closest('th[data-sk],th[data-fam],th[data-sh]') as HTMLElement | null;
    if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); th.click() }
  });
  sortHint.addEventListener('click', e => { if ((e.target as Element).closest('[data-mclr]')) { H.keys = []; draw() } });
  allBtn.addEventListener('click', () => { if (H.open.size === FAMS.length) H.open.clear(); else FAMS.forEach((_, f) => H.open.add(f)); draw() });
  /* the room changes with the panel, and with the filters' row above the list when it wraps to a second line (a narrower
     panel; 15m's button since PS-R3): either fits the rows again */
  if (typeof ResizeObserver !== 'undefined') { let h0 = 0, b0 = 0; const ro = new ResizeObserver(() => { const h = box.parentElement?.clientHeight || 0, b = box.clientHeight; if (h !== h0 || b !== b0) { h0 = h; b0 = b; fit() } }); ro.observe(box.parentElement as HTMLElement); ro.observe(box) }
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
    redraw: draw,
  };
}
