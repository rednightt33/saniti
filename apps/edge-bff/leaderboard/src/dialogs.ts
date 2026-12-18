/* EXEC-LEADERBOARD: the two pickers of the filter bar (the prototype's .pk dialogs, LB-I17..LB-I25): Brokers (Chosen: a
   search, Select all of the rows shown, each code coloured by the broker's domicile with its name and class, the Added
   pane, Apply · n) and Universe (Sector, Industry, Index; picks in one group are any of them, in two groups both; Apply
   is off when nothing would match, R-26). A dialog keeps the focus inside (Tab cycles), Escape and Cancel close it and
   give the focus back to the control that opened it, and its header drags it. A tick or a removed chip redraws the list;
   the focus stays on that tick, or moves to the next chip (check C1207-D05's mechanism). */
import { S } from './state.ts';
import * as C from './ctx.ts';
import { dLong, esc } from './fmt.ts';
import { liquid, picked, type Uni } from './model.ts';
import { W } from './words.ts';
import { keepFocus } from './focus.ts';
import { CLASSES, anyClass, brokerRow, brokerTitle, classPick, classWord, openBrokerPicker, pickList, pickSummary, type BrokerClass, type PickBroker } from '../../shared/broker-picker.ts';
import type { Who } from './state.ts';
import { UNI_WORDS, drawUni, type UniGroupView } from '../../shared/uni-picker.ts';

const MAX = 40;                                 // CONTRACT.md 5.1: at most 40 broker codes
let back: HTMLElement | null = null;
export function closePicker() { document.querySelector('.pk')?.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); back = null }
/** a dialog in the middle of the window */
function centre(pk: HTMLElement) {
  const r = pk.getBoundingClientRect();
  pk.style.left = Math.max(8, (innerWidth - r.width) / 2) + 'px'; pk.style.top = Math.max(8, (innerHeight - r.height) / 2) + 'px';
}
/* round4-u (KNOWN SLOP KS-04): a dialog moved inside the window, and kept there when the window changes size (the Universe
   dialog was centred on its empty body and then grew: 63 px past the foot of a 1152 x 650 window, 180 px past a phone's) */
const keepIn = (pk: HTMLElement) => {
  const r = pk.getBoundingClientRect();
  pk.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, r.left)) + 'px'; pk.style.top = Math.max(8, Math.min(innerHeight - r.height - 8, r.top)) + 'px';
};
function frame(title: string, body: string, foot: string, wide = false, kind = ''): HTMLElement {
  closePicker();
  back = document.activeElement as HTMLElement | null;
  document.body.insertAdjacentHTML('beforeend', `<div class="pk${wide ? ' wide' : ''}${kind ? ' ' + kind : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="pk-h"><b>${esc(title)}</b><button type="button" class="iconbtn sm" data-pkx aria-label="${esc(W.close)}"><svg class="ic ic-sm" aria-hidden="true"><use href="#i-x"/></svg></button></div><div class="pk-b">${body}</div><div class="pk-f">${foot}</div></div>`);
  const pk = document.querySelector('.pk') as HTMLElement;
  centre(pk);
  // after the resize's other work (the Universe lists fitted again: shared/uni-picker.ts), so the dialog is kept in at its new height
  const keep = () => { if (!pk.isConnected) { removeEventListener('resize', keep); return } requestAnimationFrame(() => { if (pk.isConnected) keepIn(pk) }) };
  addEventListener('resize', keep);
  // the header drags it, kept inside the window (LB-I21)
  const h = pk.querySelector('.pk-h') as HTMLElement;
  h.onpointerdown = e => {
    if ((e.target as HTMLElement).closest('button')) return;
    const x0 = e.clientX, y0 = e.clientY, b = pk.getBoundingClientRect(); h.setPointerCapture(e.pointerId);
    h.onpointermove = m => { pk.style.left = Math.max(8, Math.min(innerWidth - b.width - 8, b.left + m.clientX - x0)) + 'px'; pk.style.top = Math.max(8, Math.min(innerHeight - b.height - 8, b.top + m.clientY - y0)) + 'px' };
    h.onpointerup = () => { h.onpointermove = null };
  };
  pk.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePicker(); return }
    if (e.key !== 'Tab') return;
    const f = [...pk.querySelectorAll<HTMLElement>('button:not([disabled]),input,[tabindex="0"]')].filter(x => x.offsetParent !== null);
    if (!f.length) return; const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
  });
  pk.addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-pkx],[data-cancel]')) closePicker() });
  return pk;
}

/** the Brokers picker for the page's group (who), the Nego filters (blk) or a window's own group (win) */
export function brokersPicker(start: string[], apply: (codes: string[]) => void) {
  const br = C.base().brokers;
  if (!br) return;
  const P = new Set(start);
  const pk = frame(W.pick.brokersTitle, `<div class="pkb2"><div class="pkl"><label class="q">${'<svg class="ic ic-sm" aria-hidden="true"><use href="#i-search"/></svg>'}<input type="search" placeholder="${esc(W.pick.search)}" aria-label="${esc(W.pick.search)}"></label><label class="pk-all"><input type="checkbox"> <span>${esc(W.pick.selectAll)}</span> <span class="mut pk-n"></span></label><div class="pk-list" role="listbox" aria-multiselectable="true"></div></div><div class="pkr"><div class="pk-ah"><b class="pk-an"></b><button type="button" class="lnk" data-clear>${esc(W.pick.clear)}</button></div><div class="pk-added"></div></div></div>`,
    `<span class="grow"></span><button type="button" class="btn sm" data-cancel>${esc(W.pick.cancel)}</button><button type="button" class="btn sm primary" data-apply></button>`, true);
  const inp = pk.querySelector('input[type=search]') as HTMLInputElement, list = pk.querySelector('.pk-list') as HTMLElement, all = pk.querySelector('.pk-all input') as HTMLInputElement;
  const rows = br.code.map((c, i) => ({ c, n: br.name[i] ?? '', f: br.type[i], k: br.cls[i] })), dots = anyClass(rows.map(r => ({ cls: r.k })));
  let shown = rows;
  const draw = () => keepFocus(pk, drawList, () => (pk.querySelector('[data-rm]') as HTMLElement | null) ?? inp);
  const drawList = () => {
    const q = inp.value.trim().toUpperCase();
    shown = rows.filter(r => !q || r.c.includes(q) || r.n.toUpperCase().includes(q));
    /* EXEC-TERMINAL-REFINE R9 (the user 2026-12-15, option 1: "dalam hal bagaimana nama broker di-show ... untuk menu-menu
       kalau kita menambahkan broker"): each broker as every add-broker menu shows it (shared/broker-picker.ts brokerRow:
       the dot of its class, the code, the grey name cut with "…"), two columns; its domicile and class in its hover (the
       code is no longer coloured by domicile) */
    list.classList.toggle('brow-grid', shown.length > 0);
    list.innerHTML = shown.length ? shown.map(r => `<label class="pk-r brow" title="${esc([brokerTitle({ code: r.c, name: r.n }), r.f === 'F' ? W.bar.foreign : r.f === 'D' ? W.bar.domestic : '', r.k ? W.bar.clsNames[r.k] : ''].filter(Boolean).join(' · '))}"><input type="checkbox" value="${esc(r.c)}"${P.has(r.c) ? ' checked' : ''}${!P.has(r.c) && P.size >= MAX ? ' disabled' : ''}>${brokerRow({ code: r.c, name: r.n, cls: r.k }, dots)}</label>`).join('') : `<div class="lbe">${esc(W.pick.none)}</div>`;
    const on = shown.filter(r => P.has(r.c)).length;
    all.checked = on > 0 && on === shown.length; all.indeterminate = on > 0 && on < shown.length;
    (pk.querySelector('.pk-n') as HTMLElement).textContent = W.pick.count(shown.length);
    (pk.querySelector('.pk-an') as HTMLElement).textContent = W.pick.added(P.size);
    (pk.querySelector('.pk-added') as HTMLElement).innerHTML = [...P].sort().map(c => `<span class="chip">${esc(c)}<button type="button" data-rm="${esc(c)}" aria-label="Remove ${esc(c)}">×</button></span>`).join('') + (P.size >= MAX ? `<div class="mut">${esc(W.pick.max(MAX))}</div>` : '');
    (pk.querySelector('[data-apply]') as HTMLElement).textContent = W.pick.apply(P.size);
  };
  inp.oninput = draw;
  list.onchange = e => { const c = (e.target as HTMLInputElement); if (c.checked) { if (P.size < MAX) P.add(c.value) } else P.delete(c.value); draw() };
  all.onchange = () => { if (all.checked) { for (const r of shown) if (P.size < MAX) P.add(r.c) } else for (const r of shown) P.delete(r.c); draw() };
  pk.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const rm = t.closest('[data-rm]') as HTMLElement | null; if (rm) { P.delete(rm.dataset.rm as string); draw() }
    if (t.closest('[data-clear]')) { P.clear(); draw() }
    if (t.closest('[data-apply]')) { const out = [...P].sort(); closePicker(); apply(out) }
  });
  draw();
  if (matchMedia('(pointer: fine)').matches) inp.focus();
}

/** the Universe picker: Sector, Industry, Index. Its three groups are the shared body (shared/uni-picker.ts, the same picker
    as Broker P&L's: round4-u, the user 2026-12-18 "terlalu dempet"); this page gives its choices, their counts (the stocks
    past the liquidity gate) and its frame */
export function universePicker(apply: (u: Uni) => void) {
  const b = C.base(), liq = b.stocks.filter(s => liquid(s, S.gate)), m = C.members();
  const D: Uni = { sec: [...S.uni.sec], ind: [...S.uni.ind], idx: [...S.uni.idx] };
  const inds = [...new Set(b.stocks.map(s => s.industry).filter(Boolean) as string[])].sort();
  const pk = frame(W.pick.uniTitle, `<label class="q">${'<svg class="ic ic-sm" aria-hidden="true"><use href="#i-search"/></svg>'}<input type="search" placeholder="Search" aria-label="Search sectors, industries and indexes"></label><div class="ugp"></div><p class="mut">${esc(W.pick.rule)}</p>`,
    `<span class="pk-m mut"></span><span class="grow"></span><button type="button" class="btn sm ghost" data-uclear>${esc(W.pick.clear)}</button><button type="button" class="btn sm" data-cancel>${esc(W.pick.cancel)}</button><button type="button" class="btn sm primary" data-apply>Apply</button>`, true, 'ugp-dlg');
  const inp = pk.querySelector('input') as HTMLInputElement, g = pk.querySelector('.ugp') as HTMLElement;
  const count = (u: Uni) => liq.filter(s => picked(s, u, m)).length;
  // every choice of a group in its order: [value, name, code (an index whose name is not its code), stocks]
  const sec = b.sectors.map(s => [s, s, '', liq.filter(x => x.sector === s).length] as Choice);
  const ind = inds.map(s => [s, s, '', liq.filter(x => x.industry === s).length] as Choice).sort((x, y) => y[3] - x[3]);
  const idx = b.lists.map(l => [l.code, l.name || l.code, l.name && l.name !== l.code ? l.code : '', liq.filter(x => m.get(l.code)?.has(x.t)).length] as Choice);
  const view = (k: keyof Uni, title: string, all: Choice[], q: string, empty: string, note?: string): UniGroupView => ({
    key: k, title, total: all.length, picked: D[k].length, note, empty,
    rows: all.filter(([v, lb]) => !q || v.toLowerCase().includes(q) || lb.toLowerCase().includes(q)).map(([v, lb, code, n]) => ({ value: v, label: lb, code: code || undefined, n, on: D[k].includes(v), zero: !n })),
  });
  const draw = () => keepFocus(pk, drawGroups, () => inp);
  const drawGroups = () => {
    const q = inp.value.trim().toLowerCase();
    drawUni(g, [view('sec', W.pick.sector, sec, q, ''), view('ind', W.pick.industry, ind, q, W.pick.noIndustry),
      view('idx', W.pick.index, idx, q, W.pick.noIndex, b.lists.length && b.listsAsOf ? UNI_WORDS.asOf(dLong(b.listsAsOf)) : undefined)], { frame: pk });
    const n = count(D);
    (pk.querySelector('.pk-m') as HTMLElement).textContent = n ? W.pick.match(n, liq.length) : W.pick.zero;
    (pk.querySelector('[data-apply]') as HTMLButtonElement).disabled = n === 0;
  };
  inp.oninput = draw;
  g.onchange = e => { const c = e.target as HTMLInputElement, k = c.dataset.g as keyof Uni; if (c.checked) D[k].push(c.value); else D[k] = D[k].filter(x => x !== c.value); draw() };
  pk.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-uclear]')) { D.sec = []; D.ind = []; D.idx = []; draw() }
    if (t.closest('[data-apply]') && count(D) > 0) { closePicker(); apply(D) }
  });
  draw();
  centre(pk);                                   // in the middle of the window as drawn, not as its empty body was
  if (matchMedia('(pointer: fine)').matches) inp.focus();
}
type Choice = [value: string, label: string, code: string, n: number];
/** the Universe button's words */
export function uniLabel(u: Uni = S.uni): string {
  const all = [...u.sec, ...u.ind, ...u.idx];
  return !all.length ? W.bar.uniAll : all.length <= 2 ? all.join(', ') : W.bar.uniN(all.length);
}

/* UD162 (the user 2026-12-08, revision 3: "hanya klik chose yang membuka pop up box"): Broker: Chosen of the Flow and
   Participants group (the page's and a window's) opens the shared broker picker (shared/broker-picker.ts): each broker
   with its own investor types, at most MAX brokers, or a whole class with its own investor types (UD165 a, the user
   2026-12-08: "Both itu dikerjakan juga dong": the class row as on Broker P&L; the toolbar's Broker class stays, set back
   to All while a class of the box holds). The Nego + Cash filter keeps brokersPicker above (its rows have no investor
   type to choose). */
/** the brokers as the shared picker lists them, from leaderboard-day's broker list */
export function pickBrokers(): PickBroker[] {
  const br = C.base().brokers;
  if (!br) return [];
  return br.code.map((c, i) => ({ code: c, name: br.name[i] ?? c, cls: (CLASSES as readonly string[]).includes(br.cls[i]) ? br.cls[i] as BrokerClass : null }));
}
const whoPick = (w: Who) => (w.brk !== 'sel' ? null : classPick(w.bcl) ?? (w.sel.length ? { cls: null, sides: [] as never[], keys: w.sel } : null));
/** Chosen's label: what it holds ("Chosen · BK · Foreign", "Chosen · XA +1", UD188) */
export const chosenLabel = (w: Who) => { const p = whoPick(w); return p ? `${W.bar.chosen} · ${pickSummary(p)}` : W.bar.chosen };
/** Chosen's hover: the whole pick (UD188), '' when nothing is chosen */
export const chosenTitle = (w: Who) => { const p = whoPick(w); return p ? pickList(p) : '' };
/** opens the picker on a group (Who) and applies its result to it: chosen broker-sides, or every broker when none */
export function chooseBrokers(w: Who, owner: HTMLElement, done: () => void) {
  if (!C.base().brokers) return;
  closePicker();
  openBrokerPicker({
    brokers: pickBrokers(), start: (w.brk === 'sel' && classPick(w.bcl)) || { cls: null, sides: ['D', 'F'], keys: w.brk === 'sel' ? w.sel : [] }, classes: true, max: MAX, owner,
    apply: p => {
      if (p.cls) { w.brk = 'sel'; w.sel = []; w.bcl = classWord(p); w.cls = 'all' }
      else if (p.keys.length) { w.brk = 'sel'; w.sel = [...p.keys].sort(); w.bcl = ''; w.cls = 'all' }
      else { w.brk = 'all'; w.bcl = ''; if (w.inv === 'all') w.inv = 'F' }
      done();
    },
  });
}
