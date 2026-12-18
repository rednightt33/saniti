/* EXEC-BROKER-PNL P5: the pickers of the filter bar and the stock window (the prototype's openPicker 1448, openTickJump
   1476), the Custom date popover (cusPop 2255) and Alt+B's period picker on a price chart (rsStart 2271). D-13: Apply with
   an empty date says so, and the popover opens on the period shown (a preset's dates after a preset, never a stale custom
   range). D-01: Alt+B reads the date under the pointer (lw.ts). Alt+B and Custom on the main page need the beta's
   broker_pnl_lab.custom (state S.canCustom); the stock window has its own on both sites (UD126). */
import * as M from './model.ts';
import { S } from './state.ts';
import { bgClose } from './groups.ts';
import type { RsHost } from './lw.ts';
import { W } from './words.ts';
import { pkCentre, pkClamp, pkHandle } from './view.ts';
import { brokerRow, brokerTitle } from '../../shared/broker-picker.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const esc = M.esc;
const CHEV = '<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export type Item = { v: string; side?: string; sub: string; sec?: string };
/** one broker-side as a picker row */
export const brokerItem = (x: string, sub?: string): Item => ({ v: x, side: x.slice(-1), sub: sub ?? (x.endsWith('-D') ? W.bar.domestic : W.bar.foreign) });
export const pickItems = (k: 'brk' | 'tk'): Item[] => {
  const u = S.u as M.Universe;
  return k === 'brk' ? u.keys.map(x => brokerItem(x))
    : [...u.info.values()].map(s => ({ v: s.t, sub: s.name, sec: s.sector })).sort((a, b) => a.v.localeCompare(b.v));
};
const pickTag = (k: string, it: Item) => (k === 'brk' ? `<span class="bk ${it.side === 'D' ? 'd' : 'f'}">${esc(it.v)}</span>` : `<b class="pk-t">${esc(it.v)}</b>`);
/* UD287 (the owner 2026-12-16: "287 = OK setuju"; EXEC-TERMINAL-REFINE R9 option 1, the user 2026-12-15: "Kita akan gunakan
   opsi 1 ya, dalam hal bagaimana nama broker di-show ini skopnya hanyalah untuk menu-menu kalau kita menambahkan broker
   saja"): a broker-side of the stock window's menus (Brokers, Add to the layers) is the shared row (shared/broker-picker.ts
   brokerRow, shared/broker-row.css): its broker's class dot, its code with the side letter ("BK-D"), its broker's name in grey
   cut with "…"; what the row said beside it ("Domestic · 1.2K lots held") is in its hover with the code and the name */
const sideRow = (it: Item, dots: boolean, prof: ReadonlyMap<string, { name: string; cls: unknown }>) => {
  const code = it.v.replace(/-[DF]$/, ''), p = prof.get(code);
  return { html: brokerRow({ code: it.v, name: p && p.name !== code ? p.name : null, cls: p?.cls }, dots), title: [brokerTitle({ code: it.v, name: p && p.name !== code ? p.name : null }), it.sub].filter(Boolean).join(' · ') };
};
export function pickBtn(k: 'brk' | 'tk', sel: string[]) {
  const n = sel.length, all = k === 'brk' ? W.bar.allBrokers : W.bar.allTickers, many = k === 'brk' ? W.bar.brokers(n) : W.bar.tickers(n);
  return `<button type="button" class="pkb${n ? ' chg' : ''}" data-pk="${k}" aria-haspopup="dialog" aria-expanded="false">${esc(n ? (n <= 2 ? sel.join(', ') : many) : all)}${CHEV}</button>`;
}
/** a picker button of a window's own broker list (the inventory's layers added, a window's working set): `id` names it,
    `empty` its text with none chosen */
export function listBtn(id: string, sel: readonly string[], empty: string, prefix = '') {
  const n = sel.length;
  return `<button type="button" class="pkb" data-pl="${esc(id)}" aria-haspopup="dialog" aria-expanded="false" title="${esc(sel.join(', '))}">${esc(n ? prefix + (n <= 2 ? sel.join(', ') : W.bar.brokers(n)) : empty)}${CHEV}</button>`;
}
/** the elements that open a picker and say whether it is open */
export const PK_OWNERS = '.pkb[aria-expanded="true"],.tkq-i[aria-expanded="true"],.tkq-b[aria-expanded="true"],.unb[aria-expanded="true"]';
export function closePicker() {
  $$('.pk').forEach(p => p.remove());
  $$(PK_OWNERS).forEach(b => b.setAttribute('aria-expanded', 'false'));
  document.removeEventListener('pointerdown', pkGuard, true);
}

/* ---- the Stocks table's ticker filter: a search box and a floating picker (the user 2026-12-06: "klik search ticker maka
   muncul ... panel search. Kalau bisa panel ini dibuat floating aja, jadi ... bisa drag kiri kanan atas bawah", "dibuat
   saja kayak semacam search box"). The box filters the table (Apply); Ctrl K / ⌘ K (search.ts) jumps to one stock. ---- */
const SEARCH_IC = '<svg class="tkq-ic" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2L17 17"/></svg>';
/** the box: a magnifier and a field (a phone: an icon button); the tickers applied as one chip with its clear button */
export function tkBox(sel: string[]) {
  const n = sel.length, chip = n ? (n <= 2 ? sel.join(', ') : W.bar.tickers(n)) : '';
  return `<div class="tkq${n ? ' chg' : ''}" data-pk="tk">${SEARCH_IC}${n ? `<span class="tkq-c" title="${esc(sel.join(', '))}">${esc(chip)}<button type="button" class="tkq-x" aria-label="${esc(W.tkq.clear)}" title="${esc(W.tkq.clear)}">×</button></span>` : ''}<input type="text" class="tkq-i" placeholder="${esc(n ? W.tkq.more : W.tkq.ph)}" aria-label="${esc(W.tkq.label)}" aria-haspopup="dialog" aria-expanded="false" autocomplete="off" spellcheck="false"><button type="button" class="tkq-b" aria-label="${esc(W.tkq.label)}" title="${esc(W.tkq.label)}" aria-haspopup="dialog" aria-expanded="false">${SEARCH_IC}${n ? `<i>${n}</i>` : ''}</button></div>`;
}
/** the box's clicks and keys: a click or a typed letter opens the floating picker with what was typed; the chip's × clears */
export function wireTkBox(box: HTMLElement, apply: (v: string[]) => void) {
  const inp = $('.tkq-i', box) as HTMLInputElement, ib = $('.tkq-b', box) as HTMLElement;
  const open = (owner: HTMLElement) => { const seed = inp.value; inp.value = ''; openPicker(box, (_k, v) => apply(v), { float: true, seed, owner }) };
  inp.addEventListener('click', e => { e.stopPropagation(); if (!$('.pk')) open(inp) });
  inp.addEventListener('input', () => { if (!$('.pk')) open(inp) });
  inp.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === 'ArrowDown') && !$('.pk')) { e.preventDefault(); open(inp) } });
  ib.addEventListener('click', e => { e.stopPropagation(); open(ib) });
  const x = $('.tkq-x', box); if (x) x.addEventListener('click', e => { e.stopPropagation(); apply([]) });
}
/** an outside press closes the floating picker (the page's click handler closes the docked ones) */
function pkGuard(e: Event) { if (!(e.target as HTMLElement)?.closest?.('.pk,.tkq,.unq')) closePicker() }
/** the multi-select picker: search on top, the list with checkboxes on the left, the added ones on the right; `float`: a
    panel of its own the viewer drags anywhere, centred at every open, its focus kept inside (every picker since the user
    2026-12-06: a picker docked in a window ran past the window's edge, image 120), `seed` its first search, `owner` the
    element that opened it (the focus goes back to it). A window's own list (`list`): its rows, its choice, its title and
    the words of none chosen (empty is none there, not every broker) */
export interface PickList { items: Item[]; sel: readonly string[]; title: string; none: string; apply: (n: number) => string }
export function openPicker(btn: HTMLElement, apply: (k: 'brk' | 'tk', v: string[]) => void, o: { float?: boolean; seed?: string; owner?: HTMLElement; list?: PickList; sel?: readonly string[] } = {}) {
  closePicker();
  const k = (btn.dataset.pk ?? 'brk') as 'brk' | 'tk', L = o.list, items = L ? L.items : pickItems(k), draft = new Set(L ? L.sel : o.sel ?? S.F[k]), noun = k === 'brk' ? 'broker' : 'ticker';
  const title = L ? L.title : k === 'tk' ? W.tkq.panel : W.picker.brokers, applyT = L ? L.apply : W.picker.apply;
  const owner = o.owner ?? btn, back = () => { if (owner.isConnected) owner.focus(); else ($(`.tkq .tkq-i`) as HTMLElement | null)?.focus() };
  let q = (o.seed ?? '').trim(), sec = 'all'; owner.setAttribute('aria-expanded', 'true');
  const secs = k === 'tk' ? [...new Set(items.map(it => it.sec).filter(Boolean) as string[])].sort() : [];
  const pop = document.createElement('div'); pop.className = (o.float ? 'pk pkf' : 'pk') + (k === 'brk' && L ? ' pk-br' : ''); pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', title);
  if (o.float) { pop.setAttribute('aria-modal', 'true'); document.body.appendChild(pop) } else (btn.parentNode as HTMLElement).appendChild(pop);
  pop.innerHTML = `${o.float ? `<div class="pk-hd" title="${esc(W.tkq.drag)}"><span class="pk-grip" aria-hidden="true"></span><b>${esc(title)}</b><span class="pk-hint">${esc(W.tkq.hint)}</span></div>` : ''}<label class="pk-q"><svg class="ic ic-sm" aria-hidden="true"><use href="#i-search"/></svg><input type="text" placeholder="${k === 'brk' ? W.picker.searchBroker : W.picker.searchTicker}" aria-label="${k === 'brk' ? W.picker.searchBroker : W.picker.searchTicker}"></label>${secs.length ? `<div class="pk-sec" role="group" aria-label="${W.picker.sector}"></div>` : ''}<div class="pk-b"><div class="pk-l"></div><div class="pk-a"></div></div><div class="pk-f"><button type="button" class="btn sm pk-no">${W.picker.cancel}</button><button type="button" class="btn sm primary pk-ok">${W.picker.apply(0)}</button></div>`;
  // a window's broker list (`list`): the shared broker row (UD287); the tickers keep their rows
  const rowed = k === 'brk' && !!L, dots = rowed && !!S.u?.classes, prof = new Map(rowed ? (S.u?.profile ?? []).map(b => [b.code, b] as const) : []);
  const paint = () => {
    const Q = q.toUpperCase(), shown = items.filter(it => (sec === 'all' || it.sec === sec) && (!Q || it.v.includes(Q) || (it.sub || '').toUpperCase().includes(Q))), all = shown.length > 0 && shown.every(it => draft.has(it.v));
    const row = (it: Item) => { if (!rowed) return `<label class="pk-r"><input type="checkbox" value="${esc(it.v)}" ${draft.has(it.v) ? 'checked' : ''}>${pickTag(k, it)}<span class="pk-s">${esc(it.sub || '')}</span></label>`;
      const r = sideRow(it, dots, prof); return `<label class="pk-r brow" title="${esc(r.title)}"><input type="checkbox" value="${esc(it.v)}" ${draft.has(it.v) ? 'checked' : ''}>${r.html}</label>` };
    ($('.pk-l', pop) as HTMLElement).innerHTML = `<div class="pk-h"><label><input type="checkbox" class="pk-all" ${all ? 'checked' : ''}> ${Q || sec !== 'all' ? W.picker.selectShown : W.picker.selectAll}</label><span>${esc(W.picker.count(shown.length, noun))}</span></div><div class="pk-list${rowed && shown.length ? ' brow-grid' : ''}">${shown.map(row).join('') || `<div class="pk-e">${W.picker.noMatch}</div>`}</div>`;
    if (secs.length) {
      const cnt = (sv: string) => items.filter(it => sv === 'all' || it.sec === sv).length;
      ($('.pk-sec', pop) as HTMLElement).innerHTML = ['all', ...secs].map(sv => `<button type="button" class="${sv === sec ? 'on' : ''}" data-s="${esc(sv)}" aria-pressed="${sv === sec}">${sv === 'all' ? W.picker.allSectors : esc(sv)} <span>${cnt(sv)}</span></button>`).join('');
      $$('.pk-sec button', pop).forEach(b => (b.onclick = () => { sec = b.dataset.s as string; paint() }));
    }
    const added = items.filter(it => draft.has(it.v));
    // the added ones: one column (each row has its × button), the same row
    const aRow = (it: Item) => { const x = `<button type="button" class="pk-x" data-v="${esc(it.v)}" aria-label="${esc(W.picker.remove(it.v))}">×</button>`;
      if (!rowed) return `<div class="pk-r on">${pickTag(k, it)}<span class="pk-s">${esc(it.sub || '')}</span>${x}</div>`;
      const r = sideRow(it, dots, prof); return `<div class="pk-r brow on" title="${esc(r.title)}">${r.html}${x}</div>` };
    ($('.pk-a', pop) as HTMLElement).innerHTML = `<div class="pk-h"><span>${esc(W.picker.added(noun, added.length))}</span>${added.length ? `<button type="button" class="pk-clr">${W.picker.clear}</button>` : ''}</div><div class="pk-list">${added.map(aRow).join('') || `<div class="pk-e">${esc(L ? L.none : W.picker.none(noun))}</div>`}</div>`;
    ($('.pk-ok', pop) as HTMLElement).textContent = applyT(added.length);
    ($('.pk-all', pop) as HTMLInputElement).onchange = e => { shown.forEach(it => ((e.target as HTMLInputElement).checked ? draft.add(it.v) : draft.delete(it.v))); paint() };
    $$<HTMLInputElement>('.pk-l .pk-list input', pop).forEach(c => (c.onchange = () => { if (c.checked) draft.add(c.value); else draft.delete(c.value); paint() }));
    $$('.pk-x', pop).forEach(x => (x.onclick = () => { draft.delete(x.dataset.v as string); paint() }));
    const cl = $('.pk-clr', pop); if (cl) cl.onclick = () => { draft.clear(); paint() };
  };
  paint();
  if (o.float) floatPicker(pop, btn, k);
  else {
    if (pop.getBoundingClientRect().right > innerWidth - 8) { pop.style.left = 'auto'; pop.style.right = '0' }
    if (pop.getBoundingClientRect().left < 8) { pop.style.left = 8 - (btn.parentNode as HTMLElement).getBoundingClientRect().left + 'px'; pop.style.right = 'auto' }
  }
  const inp = $('.pk-q input', pop) as HTMLInputElement; inp.value = q; inp.focus(); inp.setSelectionRange(q.length, q.length); inp.oninput = () => { q = inp.value.trim(); paint() };
  ($('.pk-no', pop) as HTMLElement).onclick = () => { closePicker(); back() };
  ($('.pk-ok', pop) as HTMLElement).onclick = () => { const v = items.filter(it => draft.has(it.v)).map(it => it.v); closePicker(); apply(k, v) };
  pop.addEventListener('click', e => e.stopPropagation());
  pop.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); closePicker(); back(); return }
    // the floating panel keeps the keyboard inside it (Tab and Shift+Tab go round)
    if (o.float && e.key === 'Tab') trapTab(pop, e);
  });
}
/** the floating picker: centred in the window at every open (the user 2026-12-06: "selalu appear di tengah layar"; it had
    opened where an earlier drag, kept as an offset from the box, put it from a box placed elsewhere: by a corner); a press
    on its head or a free area drags it while it is open (pointer capture; the page's text is not selected meanwhile), and
    the next open is centred again. `_box`, `_kind`: kept for the callers, unused */
function floatPicker(pop: HTMLElement, _box: HTMLElement, _kind: string) {
  const at = (x: number, y: number) => { const c = pkClamp(x, y, pop.offsetWidth, pop.offsetHeight, innerWidth, innerHeight); pop.style.left = c.x + 'px'; pop.style.top = c.y + 'px'; return c };
  { const c = pkCentre(pop.offsetWidth, pop.offsetHeight, innerWidth, innerHeight); at(c.x, c.y) }
  document.addEventListener('pointerdown', pkGuard, true);
  let d: { id: number; dx: number; dy: number } | null = null;
  pop.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !pkHandle(e.target as Element)) return;
    e.preventDefault();
    const p = pop.getBoundingClientRect(); d = { id: e.pointerId, dx: e.clientX - p.left, dy: e.clientY - p.top };
    pop.setPointerCapture(e.pointerId); pop.classList.add('drag');
  });
  pop.addEventListener('pointermove', e => { if (d && e.pointerId === d.id) at(e.clientX - d.dx, e.clientY - d.dy) });
  const end = (e: PointerEvent) => { if (!d || e.pointerId !== d.id) return; d = null; pop.classList.remove('drag') };
  pop.addEventListener('pointerup', end); pop.addEventListener('pointercancel', end);
  const keep = () => { if (!pop.isConnected) { removeEventListener('resize', keep); return } const p = pop.getBoundingClientRect(); at(p.left, p.top) };
  addEventListener('resize', keep);
}
/** Tab and Shift + Tab go round inside a floating panel */
function trapTab(pop: HTMLElement, e: KeyboardEvent) {
  const f = $$<HTMLElement>('input,button,[tabindex]:not([tabindex="-1"])', pop).filter(x => !x.hidden && x.offsetParent !== null);
  if (!f.length) return;
  const i = f.indexOf(document.activeElement as HTMLElement), n = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === f.length - 1 ? 0 : i + 1);
  e.preventDefault(); f[n].focus();
}

/* ---- the Universe filter: sector, industry and index (the user 2026-12-06: "boleh nggak kamu tambahkan filter ... by
   sektor, by industry, ataupun by index"). One control in the filter bar (and the stock window's strip): a button that
   opens a floating picker with a search and three groups; the picks applied show as a chip with its clear button. The
   choices come from the meta file only (M.uniOptions: its stocks' sectors and industries, its index lists). ---- */
const CHEV2 = '<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** the picks in words: one choice by its name, more by their count per group ("Financials · 2 indexes") */
export function uniSummary(picks: readonly string[], opts: readonly M.UniOpt[]): string {
  const by = new Map<M.UniGroup, string[]>();
  for (const k of picks) { const x = M.uniSplit(k); if (x) (by.get(x[0]) ?? by.set(x[0], []).get(x[0]) as string[]).push(x[1]) }
  return M.UNI_GROUPS.filter(g => by.has(g)).map(g => { const v = by.get(g) as string[]; return v.length === 1 ? (opts.find(o => o.g === g && o.v === v[0])?.label ?? v[0]) : W.uni.many(g, v.length) }).join(' · ');
}
export function uniBox(picks: readonly string[]) {
  const opts = S.u ? M.uniOptions(S.u) : [], n = picks.length;
  return `<div class="unq${n ? ' chg' : ''}" data-uni>${n
    ? `<span class="unc"><button type="button" class="unb on" aria-haspopup="dialog" aria-expanded="false" title="${esc(W.uni.edit)}">${esc(uniSummary(picks, opts))}</button><button type="button" class="unx" aria-label="${esc(W.uni.clear)}" title="${esc(W.uni.clear)}">×</button></span>`
    : `<button type="button" class="pkb unb" aria-haspopup="dialog" aria-expanded="false">${esc(W.uni.all)}${CHEV2}</button>`}</div>`;
}
export function wireUniBox(box: HTMLElement, apply: (v: string[]) => void, cur: readonly string[] = S.F.uni) {
  const b = $('.unb', box) as HTMLElement;
  b.addEventListener('click', e => { e.stopPropagation(); if ($('.pk.pku')) { closePicker(); return } openUniPicker(box, b, apply, cur) });
  const x = $('.unx', box); if (x) x.addEventListener('click', e => { e.stopPropagation(); apply([]) });
}
/** the Universe picker: a search, then Sector, Industry and Index side by side (stacked on a phone), each choice with how
    many of the page's stocks it holds; the Index group says the date its members are as of */
export function openUniPicker(box: HTMLElement, owner: HTMLElement, apply: (v: string[]) => void, cur: readonly string[] = S.F.uni) {
  closePicker();
  const u = S.u as M.Universe, opts = M.uniOptions(u), draft = new Set(cur);
  let q = ''; owner.setAttribute('aria-expanded', 'true');
  const pop = document.createElement('div'); pop.className = 'pk pkf pku'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true'); pop.setAttribute('aria-label', W.uni.panel);
  document.body.appendChild(pop);
  pop.innerHTML = `<div class="pk-hd" title="${esc(W.tkq.drag)}"><span class="pk-grip" aria-hidden="true"></span><b>${esc(W.uni.panel)}</b><span class="pk-hint">${esc(W.tkq.hint)}</span></div><label class="pk-q">${SEARCH_IC}<input type="text" placeholder="${esc(W.uni.search)}" aria-label="${esc(W.uni.search)}"></label><div class="un-g"></div><div class="pk-f"><span class="un-n"></span><button type="button" class="pk-clr un-clr">${W.picker.clear}</button><button type="button" class="btn sm pk-no">${W.picker.cancel}</button><button type="button" class="btn sm primary pk-ok"></button></div>`;
  const back = () => { if (owner.isConnected) owner.focus(); else ($('.unq .unb') as HTMLElement | null)?.focus() };
  const paint = () => {
    const Q = q.toLowerCase();
    ($('.un-g', pop) as HTMLElement).innerHTML = M.UNI_GROUPS.map(g => {
      const all = opts.filter(o => o.g === g), shown = all.filter(o => !Q || o.label.toLowerCase().includes(Q) || o.v.toLowerCase().includes(Q)), on = all.filter(o => draft.has(M.uniKey(g, o.v))).length;
      const note = g === 'index' ? (u.lists ? (u.lists.as_of ? `<div class="un-as">${esc(W.uni.asOf(M.fDY(u.lists.as_of)))}</div>` : '') : `<div class="pk-e">${esc(W.uni.noLists)}</div>`) : '';
      return `<section class="un-s" data-g="${g}" aria-label="${esc(W.uni.groups[g])}"><div class="pk-h"><span><b>${esc(W.uni.groups[g])}</b> ${all.length}</span>${on ? `<span class="un-on">${esc(W.uni.on(on))}</span>` : ''}</div>${note}<div class="pk-list">${shown.map(o => `<label class="pk-r un-r"><input type="checkbox" value="${esc(M.uniKey(g, o.v))}" ${draft.has(M.uniKey(g, o.v)) ? 'checked' : ''}><span class="un-l" title="${esc(o.label)}">${esc(o.label)}${g === 'index' && o.label !== o.v ? ` <i>${esc(o.v)}</i>` : ''}</span><span class="pk-s un-c">${o.n}</span></label>`).join('') || (all.length ? `<div class="pk-e">${W.picker.noMatch}</div>` : '')}</div></section>`;
    }).join('');
    $$<HTMLInputElement>('.un-g input', pop).forEach(c => (c.onchange = () => { if (c.checked) draft.add(c.value); else draft.delete(c.value); paint() }));
    ($('.pk-ok', pop) as HTMLElement).textContent = W.picker.apply(draft.size);
    ($('.un-n', pop) as HTMLElement).textContent = W.uni.match([...u.info.values()].filter(s => M.uniPass(s, [...draft], u)).length, u.info.size);
  };
  paint();
  floatPicker(pop, box, 'uni');
  const inp = $('.pk-q input', pop) as HTMLInputElement; inp.focus(); inp.oninput = () => { q = inp.value.trim(); paint() };
  ($('.un-clr', pop) as HTMLElement).onclick = () => { draft.clear(); paint() };
  ($('.pk-no', pop) as HTMLElement).onclick = () => { closePicker(); back() };
  ($('.pk-ok', pop) as HTMLElement).onclick = () => { const v = opts.map(o => M.uniKey(o.g, o.v)).filter(k => draft.has(k)); closePicker(); apply(v) };
  pop.addEventListener('click', e => e.stopPropagation());
  pop.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closePicker(); back(); return } if (e.key === 'Tab') trapTab(pop, e) });
}

/** a radio group of the filter bar (the page's and the stock window's strip): its buttons, the pressed one marked */
/** a radio group; an option's 4th element true greys it (disabled: not pressed, not focusable by click; UD152); its 5th, the
    page's short words for it, shown only where the strip has no room for the full ones (segfit.ts, UD450 B c) */
export function segHtml(name: string, opts: [string, string, string?, boolean?, string?][], val: string, label: string, def: string) {
  return `<div class="seg sm${val !== def ? ' chg' : ''}" role="radiogroup" aria-label="${esc(label)}" data-f="${name}">${opts.map(([v, l, tt, off, sh]) => `<button type="button" role="radio" aria-checked="${v === val}" class="${v === val ? 'on' : ''}" data-v="${v}"${off ? ' disabled aria-disabled="true"' : ''}${tt ? ` title="${esc(tt)}"` : ''}${sh && sh !== l ? ` data-sw="${esc(sh)}"` : ''}>${esc(l)}</button>`).join('')}</div>`;
}

/* ---- the stock window's stock: a search box with the stock it shows (the user 2026-12-06: "beserta fitur untuk search
   ticker") ---- */
export function stockBox(t: string, name: string) {
  return `<div class="tkq fw-sq" data-sq>${SEARCH_IC}<span class="fw-sqc" title="${esc(name)}"><b class="pk-t">${esc(t)}</b><span class="fw-tjn">${esc(name)}</span></span><input type="text" class="tkq-i" placeholder="${esc(W.stock.searchOther)}" aria-label="${esc(W.stock.searchOther)}" aria-haspopup="dialog" aria-expanded="false" autocomplete="off" spellcheck="false"></div>`;
}
/** its clicks and keys: a click or a typed letter opens the stock list with what was typed; a pick switches the window */
export function wireStockBox(box: HTMLElement, cur: string, pick: (t: string) => void) {
  const inp = $('.tkq-i', box) as HTMLInputElement;
  const open = () => { const seed = inp.value; inp.value = ''; openTickJump(inp, cur, pick, seed, box) };
  box.addEventListener('click', e => { e.stopPropagation(); if (!$('.pk')) { open() } });
  inp.addEventListener('input', () => { if (!$('.pk')) open() });
  inp.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === 'ArrowDown') && !$('.pk')) { e.preventDefault(); open() } });
}
/** the ticker switcher of the stock window: the same search and sector chips; one pick opens that stock. `seed`: the
    letters typed into its box; `host`: where it docks (its box) */
export function openTickJump(btn: HTMLElement, cur: string, pick: (t: string) => void, seed = '', host: HTMLElement = btn.parentNode as HTMLElement) {
  closePicker(); btn.setAttribute('aria-expanded', 'true');
  const items = pickItems('tk'), secs = [...new Set(items.map(it => it.sec).filter(Boolean) as string[])].sort(); let q = seed.trim(), sec = 'all';
  const pop = document.createElement('div'); pop.className = 'pk pk1'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', W.picker.openStock); host.appendChild(pop);
  pop.innerHTML = `<label class="pk-q"><svg class="ic ic-sm" aria-hidden="true"><use href="#i-search"/></svg><input type="text" placeholder="${W.picker.searchTicker}" aria-label="${W.picker.searchTicker}"></label><div class="pk-sec" role="group" aria-label="${W.picker.sector}"></div><div class="pk-one" role="listbox"></div>`;
  const paint = () => {
    const Q = q.toUpperCase(), shown = items.filter(it => (sec === 'all' || it.sec === sec) && (!Q || it.v.includes(Q) || (it.sub || '').toUpperCase().includes(Q)));
    ($('.pk-sec', pop) as HTMLElement).innerHTML = ['all', ...secs].map(sv => `<button type="button" class="${sv === sec ? 'on' : ''}" data-s="${esc(sv)}" aria-pressed="${sv === sec}">${sv === 'all' ? W.picker.allSectors : esc(sv)}</button>`).join('');
    $$('.pk-sec button', pop).forEach(b => (b.onclick = () => { sec = b.dataset.s as string; paint() }));
    ($('.pk-one', pop) as HTMLElement).innerHTML = shown.map(it => `<button type="button" role="option" class="pk-o${it.v === cur ? ' cur' : ''}" data-v="${esc(it.v)}" aria-selected="${it.v === cur}"><b class="pk-t">${esc(it.v)}</b><span class="pk-s">${esc(it.sub || '')}</span><span class="pk-s">${esc(it.sec || '')}</span></button>`).join('') || `<div class="pk-e">${W.picker.noMatch}</div>`;
    $$('.pk-o', pop).forEach(o => (o.onclick = () => { closePicker(); pick(o.dataset.v as string) }));
  };
  paint();
  if (pop.getBoundingClientRect().right > innerWidth - 8) { pop.style.left = 'auto'; pop.style.right = '0' }
  const inp = $('.pk-q input', pop) as HTMLInputElement; inp.value = q; inp.focus(); inp.oninput = () => { q = inp.value.trim(); paint() };
  // Enter picks the first stock listed (a typed ticker opens at once)
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { const o = $('.pk-o', pop) as HTMLElement | null; if (o) { e.preventDefault(); o.click() } } });
  pop.addEventListener('click', e => e.stopPropagation());
  pop.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closePicker(); btn.focus() } });
}

/* ---- the Custom date popover (D-13) ---- */
let CUS: HTMLElement | null = null;
export function cusClose() { if (CUS) { CUS.remove(); CUS = null; return true } return false }
/** `dates`: the sessions that can be picked (the page's: the meta file's; a stock window's: its stock's); `cur`: the period
    shown (its dates fill the popover); `apply` gets the dates snapped to sessions; `max`: the most sessions it may hold
    (the main page's, UD127; none in a stock window); `msg`: a message shown as it opens (a period Alt+B picked too long).
    The look (the user 2026-12-06: "ugly pop up window"): the design system's popover with its fields (`.field`, `.inp`),
    the bounds as a calm grey line under them with the period's own count, a refusal as the field error (`.ferr`), and Alt+B
    as keys (`kbd`). Its behaviour is the one it had: the same checks, Escape, Apply, the cap. */
export function cusPop(btn: HTMLElement, dates: string[], cur: { from: string; to: string } | null, apply: (r: { from: string; to: string }) => void, max?: number, msg?: string) {
  bgClose(); cusClose(); if (dates.length < M.MINW + 1) return;
  const r = btn.getBoundingClientRect(), c = cur ?? { from: dates[Math.max(1, dates.length - 21)], to: dates[dates.length - 1] };
  CUS = document.createElement('div'); CUS.className = 'pop cusp'; CUS.setAttribute('role', 'dialog'); CUS.setAttribute('aria-label', W.cus.label);
  CUS.addEventListener('click', e => e.stopPropagation());
  const field = (l: string, v: string, id: string) => `<label class="field"><span>${l}</span><input class="inp sm" type="date" value="${v}" min="${dates[1]}" max="${dates[dates.length - 1]}" aria-describedby="${id}-n ${id}-e"></label>`;
  const id = 'cusp' + Math.random().toString(36).slice(2, 7);
  CUS.innerHTML = `<div class="cusp-t">${esc(W.cus.label)}</div>
    <div class="cusp-r">${field(W.cus.from, c.from, id)}<span class="cusp-to" aria-hidden="true">–</span>${field(W.cus.to, c.to, id)}</div>
    <small class="ferr cusp-e" id="${id}-e" role="alert" hidden></small>
    <div class="cusp-n" id="${id}-n"><span class="cusp-len"></span><span class="cusp-cap">${esc(W.cus.cap(M.MINW, max))}</span></div>
    <div class="cusp-h">${esc(W.cus.or)} <kbd>Alt</kbd> <kbd>B</kbd> ${esc(W.cus.altb)}</div>
    <div class="cusp-f"><button type="button" class="btn sm ghost" data-a="x">${W.cus.cancel}</button><button type="button" class="btn sm primary" data-a="ok">${W.cus.apply}</button></div>`;
  document.body.appendChild(CUS);
  CUS.style.left = Math.max(8, Math.min(r.left, innerWidth - CUS.offsetWidth - 8)) + 'px'; CUS.style.top = Math.min(r.bottom + 6, Math.max(8, innerHeight - CUS.offsetHeight - 8)) + 'px';
  const [i1, i2] = $$<HTMLInputElement>('input', CUS), er = $('.cusp-e', CUS) as HTMLElement, len = $('.cusp-len', CUS) as HTMLElement;
  const say = (t: string) => { er.textContent = t; er.hidden = !t; [i1, i2].forEach(i => (t ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'))) };
  // the period's own count as it is picked: the sessions the dates hold once snapped (grey; the cap beside it)
  const count = () => { const s = i1.value && i2.value ? M.snapCustom(dates, i1.value, i2.value) : null, n = s ? M.customLen(dates, s) : 0; len.textContent = s ? W.cus.count(n) : ''; len.classList.toggle('over', !!max && n > max) };
  if (msg) say(msg);
  count();
  [i1, i2].forEach(i => i.addEventListener('input', () => { say(''); count() }));
  CUS.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); cusClose(); btn.focus() } };
  CUS.onclick = e => {
    e.stopPropagation(); const a = (e.target as HTMLElement).closest('button'); if (!a) return;
    if (a.dataset.a === 'x') { cusClose(); btn.focus(); return }
    if (!i1.value || !i2.value) { say(W.cus.empty); return }
    const s = M.snapCustom(dates, i1.value, i2.value); if (!s) { say(W.cus.empty); return }
    const n = M.customLen(dates, s);
    if (max && n > max) { say(W.cus.tooLong(max, n)); return }
    cusClose(); apply(s);
  };
  i1.focus();
}

/* ---- Alt+B: pick the period on a price chart (2H) ---- */
let RSM: { ov: HTMLElement; tst: HTMLElement } | null = null, RSHOV: RsHost | null = null;
export const rsOpen = () => !!RSM;
export function rsEnd() { if (RSM) { RSM.ov.remove(); RSM.tst.remove(); RSM = null; return true } return false }
/** the chart the picker starts on: the one under the pointer, else the open window's, else the first shown; a chart of
    the main page only when it may set the page's period (S.canCustom) */
export function rsHost(win: HTMLElement | null): RsHost | null {
  const ok = (x: RsHost | null) => !!x && document.body.contains(x) && !!x._rs && x.getClientRects().length > 0 && !x.dataset.rsOff && (!win || win.contains(x));
  if (ok(RSHOV)) return RSHOV;
  if (win) return ($$('[data-rs]', win) as RsHost[]).find(ok) ?? null;
  return ($$('[data-rs]') as RsHost[]).find(ok) ?? null;
}
export function rsTrack(e: PointerEvent) { if (!RSM) RSHOV = (e.target as Element)?.closest?.('[data-rs]') as RsHost | null }
/** `dates`: the host chart's dates (index = the chart's session index); `apply` gets the two picked dates */
export function rsStart(host: RsHost, dates: string[], apply: (a: string, b: string) => void) {
  rsEnd(); const api = host._rs; if (!api) return; const R = api.rect();
  const ov = document.createElement('div'); ov.className = 'rs-ov'; Object.assign(ov.style, { left: R.left + 'px', top: R.top + 'px', width: R.width + 'px', height: R.height + 'px' });
  ov.innerHTML = '<div class="rs-band" hidden></div><div class="rs-l" hidden></div><div class="rs-l" hidden></div><div class="rs-d" hidden></div>';
  const tst = document.createElement('div'); tst.className = 'rs-t'; tst.setAttribute('role', 'status'); tst.innerHTML = `<span>${W.altb.hint}</span><button type="button">${W.altb.cancel}</button>`;
  document.body.append(ov, tst); tst.style.left = Math.max(8, R.left + 8) + 'px'; tst.style.top = Math.max(8, R.top + 8) + 'px';
  const [band, l1, l2, dl] = [...ov.children] as HTMLElement[], txt = $('span', tst) as HTMLElement;
  ($('button', tst) as HTMLElement).onclick = e => { e.stopPropagation(); rsEnd() };
  let a: number | null = null, b: number | null = null, down = false, moved = false;
  const N = dates.length, hw = (d: number) => Math.max(2, Math.abs(api.xOf(Math.min(N - 1, d + 1)) - api.xOf(Math.max(0, d - 1))) / 4);
  const X = (d: number) => api.xOf(d) - R.left, line = (el: HTMLElement, d: number | null) => { el.hidden = d == null; if (d != null) el.style.left = X(d) + 'px' };
  const draw = (hov: number | null) => {
    if (a == null) { line(l1, null); line(l2, null); band.hidden = true; dl.hidden = hov == null; if (hov != null) { dl.style.left = X(hov) + 'px'; dl.dataset.t = M.fDY(dates[hov]) } txt.textContent = hov != null ? M.fDY(dates[hov]) : W.altb.hint; return }
    dl.hidden = true; const e = b ?? hov ?? a, lo = Math.min(a, e), hi = Math.max(a, e);
    line(l1, lo); line(l2, hi); band.hidden = false; band.style.left = X(lo) - hw(lo) + 'px'; band.style.width = X(hi) - X(lo) + hw(lo) + hw(hi) + 'px';
    txt.textContent = `${M.fDY(dates[lo])} – ${M.fDY(dates[hi])}` + (down || b != null ? '' : W.altb.last);
  };
  RSM = { ov, tst };
  ov.addEventListener('pointermove', e => { const d = api.dAt(e.clientX); if (d == null) return; if (down && d !== a) moved = true; draw(d) });
  ov.addEventListener('pointerdown', e => {
    if (e.button !== 0) return; e.preventDefault(); const d = api.dAt(e.clientX); if (d == null) return; ov.setPointerCapture(e.pointerId);
    if (a == null) { a = d; down = true; moved = false; draw(d) } else { const x = a; rsEnd(); apply(dates[x], dates[d]) }
  });
  ov.addEventListener('pointerup', e => { if (!down) return; down = false; const d = api.dAt(e.clientX); if (moved && d != null && d !== a) { const x = a as number; rsEnd(); apply(dates[x], dates[d]) } else draw(a) });
  ov.addEventListener('pointerleave', () => { if (a == null) draw(null) });
}
