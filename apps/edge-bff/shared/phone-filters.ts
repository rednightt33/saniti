/* EXEC-MOBILE-LOOK stage 2 (the user 2026-12-31: "filter2nya makan hampir setengah halaman", then "bisa nggak dibuat lebih rapi? Jangan gede-gede
   gini"): on a phone a page's filter bar is one row, Filters and a button per filter that says its choice; the filters themselves come from below,
   one line each. They are the page's own controls, laid out anew and never copied: what a press does, what is greyed and what a filter opens stay
   the page's, and a filter the page adds is here without a word in this file.

   The bar (`bar`) holds groups `.g`, each a label `.plab` and one of: a segmented control `.seg`; ticks, several at once, in a box `.pf-many` (stage 5); a `select`
   (stage 5: its choices are drawn as a list, and the choice is the select's own); one button (a picker). A search field `.srch` in the bar is a button of the row,
   and what else belongs with the filters may stand elsewhere on the page (`also`). The page draws it again after a
   choice, whole or its content; each time it is laid out here again before the browser paints. Drawn while EDGE's bar draws the page's head
   (shared/phone-head.ts, html[data-head=bar]); a desktop keeps the bar as it is. The look: shared/phone-filters.css. */
export interface PhoneFilters {
  view: HTMLElement;
  /** the filter bar in `view` */
  bar: string;
  /** whether a group's choice is another than the page opens with */
  changed: (g: HTMLElement) => boolean;
  /** every filter back to what the page opens with */
  reset: () => void;
  /** the row stands before this element of `view`; without it before the bar */
  row?: string;
  /** parts of the page that stand elsewhere on a desktop and are with the filters on a phone: a search field, or with `label` the choices of one filter, which
      stands before the group `before` */
  also?: { at: string; label?: string; before?: string }[];
}
const W = { filters: 'Filters', reset: 'Reset filters', show: 'Show results', close: 'Close', back: 'Back to the filters', find: 'Find', all: 'All', none: 'None', of: 'of' };
const svg = (d: string) => `<svg class="ic ic-sm" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = { filters: svg('M2.5 4h11M4.5 8h7M6.5 12h3'), down: svg('M4 6l4 4 4-4'), back: svg('M10 3L5 8l5 5'), close: svg('M4 4l8 8M12 4l-8 8'), find: svg('M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM10.5 10.5L14 14') };
const el = (tag: string, cls: string, html = '', attrs: Record<string, string> = {}) => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; if (tag === 'button') (e as HTMLButtonElement).type = 'button'; for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e };
const root = document.documentElement;

export function phoneFilters(o: PhoneFilters): void {
  /* what is open: null; 'all' the filters; a number one filter alone, `from` whether it was opened from the filters */
  let open: null | 'all' | 'find' | number = null, from = false, role0: string | null = null, opener: string | null = null, drawn: HTMLElement | null = null, watched: HTMLElement | null = null;
  const veil = el('div', 'pf-veil');
  const bar = () => o.view.querySelector<HTMLElement>(o.bar);
  const groups = (b: HTMLElement) => [...b.querySelectorAll<HTMLElement>(':scope > .g')];
  const label = (g: HTMLElement) => g.querySelector('.plab')?.textContent?.trim() ?? '';
  const seg = (g: HTMLElement) => g.querySelector<HTMLElement>(':scope > .seg, :scope > .pf-many');
  const many = (g: HTMLElement) => !!seg(g)?.classList.contains('pf-many');
  const finds = (b: HTMLElement) => [...b.querySelectorAll<HTMLInputElement>(':scope > .srch input')];
  const rowOf = () => o.view.querySelector<HTMLElement>('.pf-row');
  const picker = (g: HTMLElement) => g.querySelector<HTMLElement>(':scope > button:not(.pf-sel), :scope > :not(.seg):not(.plab):not(.pf-sel) button, :scope > [role=button]');
  const on = (g: HTMLElement) => [...(seg(g)?.querySelectorAll<HTMLElement>('button') ?? [])].filter(b => b.classList.contains('on') || b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-checked') === 'true');
  /** a choice's name without its count (`.n`) */
  const nameOf = (b: HTMLElement) => { const c = b.cloneNode(true) as HTMLElement; c.querySelectorAll('.n').forEach(x => x.remove()); return c.textContent?.trim() ?? '' };
  const said = (g: HTMLElement) => {
    if (many(g)) { const all = seg(g)!.querySelectorAll('[role=checkbox]').length, xs = on(g); return xs.length === all ? W.all : !xs.length ? W.none : xs.length === 1 ? nameOf(xs[0]) : `${xs.length} ${W.of} ${all}` }
    return (seg(g) ? on(g).map(b => b.textContent?.trim()).join(', ') : (picker(g)?.querySelector('b') ?? picker(g))?.textContent?.trim()) || '—';
  };
  const phone = () => root.dataset.head === 'bar';

  /** what stands elsewhere on the page joins the bar, and goes back to its place on a desktop */
  const homes = new Map<Element, Comment>();
  function gather(b: HTMLElement) {
    for (const { at, label: l, before } of o.also ?? []) {
      const x = o.view.querySelector<HTMLElement>(at); if (!x || b.contains(x)) continue;
      const c = document.createComment('phone'); x.before(c); homes.set(x, c);
      if (l === undefined) { b.append(x); continue }
      const g = el('div', 'g pf-moved', '<span class="plab"></span>'); (g.firstChild as HTMLElement).textContent = l; g.append(x); b.insertBefore(g, before ? b.querySelector(before) : null);
    }
  }
  /** a select's choices as a list of buttons; a press chooses in the select, which stays the page's */
  function mirror(b: HTMLElement) {
    for (const g of groups(b)) {
      const s = g.querySelector<HTMLSelectElement>(':scope > select'); g.querySelector('.pf-opts')?.remove(); if (!s) continue;
      const l = el('div', 'seg pf-opts', '', { role: 'radiogroup', 'aria-label': label(g) });
      for (const x of s.options) { const c = el('button', x.selected ? 'on' : '', '', { role: 'radio', 'aria-checked': String(x.selected), 'data-v': x.value }); c.textContent = x.text; (c as HTMLButtonElement).disabled = x.disabled; l.append(c) }
      s.after(l);
    }
  }
  function row(b: HTMLElement) {
    const gs = groups(b), set = gs.map(o.changed), n = set.filter(Boolean).length, at0 = o.row ? o.view.querySelector(o.row) : b;
    let r = rowOf(); if (!r) r = el('div', 'pf-row'); if (at0 && r.nextElementSibling !== at0) at0.before(r);
    const names = gs.map(label).join('|'), at = r.dataset.of === names ? r.querySelector('.pf-chips')?.scrollLeft ?? 0 : 0, was = r.querySelectorAll('.pf-chip.set').length;
    const all = el('button', 'btn pf-all', `${ICON.filters}${W.filters}${n ? `<span class="cnt">${n}</span>` : ''}`, { 'aria-haspopup': 'dialog' });
    const chips = el('div', 'pf-chips');
    // what was changed stands first, so it is seen without a push
    gs.map((g, i) => ({ g, i })).sort((x, y) => Number(set[y.i]) - Number(set[x.i])).forEach(({ g, i }) => {
      const c = el('button', `btn pf-chip${set[i] ? ' set' : ''}`, '', { 'data-i': String(i), 'aria-haspopup': 'dialog' });
      const s = el('span', ''), v = el('b', ''); s.textContent = label(g); v.textContent = said(g); c.append(s, v); c.insertAdjacentHTML('beforeend', ICON.down); chips.append(c);
    });
    const note = b.querySelector<HTMLElement>(':scope > .nt'), say = note ? [el('div', 'pf-note', '', { role: 'status' })] : [];
    if (note) say[0].textContent = note.textContent;
    const words = finds(b).map(x => x.value.trim()).filter(Boolean).join(', '), find = finds(b).length ? [el('button', `btn pf-find${words ? ' set' : ''}`, ICON.find, { 'aria-haspopup': 'dialog', 'aria-label': words ? `${W.find}: ${words}` : W.find })] : [];
    if (words) { const t = el('b', ''); t.textContent = words; find[0].append(t) }
    r.replaceChildren(all, ...find, chips, ...say); r.dataset.of = names;
    chips.scrollLeft = n > was ? 0 : at;
  }
  /** a control that does not fit beside its label gives way to a button with its choice, which opens its choices as a list */
  function fit(b: HTMLElement) {
    for (const g of groups(b)) {
      const s = seg(g); if (!s || open !== null && open !== 'all') continue;
      g.classList.remove('pf-long'); g.querySelector('.pf-sel')?.remove();
      const w = s.style.width; s.style.width = 'max-content';
      const need = many(g) || s.classList.contains('pf-opts') ? Infinity : s.offsetWidth + (g.querySelector<HTMLElement>('.plab')?.offsetWidth ?? 0) + 14, room = g.clientWidth;
      s.style.width = w;
      if (!room || need <= room) continue;
      const pick = el('button', 'btn sm pf-sel', '', { 'aria-haspopup': 'dialog', 'aria-label': `${label(g)}: ${said(g)}` }), t = el('span', '');
      t.textContent = said(g); pick.append(t); pick.insertAdjacentHTML('beforeend', ICON.down);
      (pick as HTMLButtonElement).disabled = !many(g) && [...s.querySelectorAll('button')].every(x => x.disabled || on(g).includes(x));
      g.classList.add('pf-long'); s.after(pick);
    }
  }
  function sheet(b: HTMLElement) {
    const gs = groups(b), one = typeof open === 'number' ? gs[open] : null, find = open === 'find';
    b.dataset.pf = one ? 'one' : find ? 'find' : 'all';
    gs.forEach(g => g.classList.toggle('pf-on', g === one));
    b.querySelectorAll(':scope > .pf-h, :scope > .pf-f').forEach(x => x.remove());
    const h = el('div', 'pf-h', `<i class="pf-grip" aria-hidden="true"></i>${one && from ? `<button type="button" class="iconbtn" data-pf="back" aria-label="${W.back}">${ICON.back}</button>` : ''}<strong></strong><button type="button" class="iconbtn" data-pf="close" aria-label="${W.close}">${ICON.close}</button>`);
    (h.querySelector('strong') as HTMLElement).textContent = one ? label(one) : find ? W.find : W.filters;
    b.prepend(h);
    if (!one) {
      const f = el('div', 'pf-f', `${find ? '' : `<button type="button" class="btn" data-pf="reset">${W.reset}</button>`}<span class="pf-gap"></span><button type="button" class="btn primary" data-pf="close">${W.show}</button>`);
      if (!find) (f.firstElementChild as HTMLButtonElement).disabled = !gs.some(o.changed) && !finds(b).some(x => x.value.trim());
      b.append(f);
    }
    if (open !== null) { b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); b.tabIndex = -1 }
    push(b, h);
  }
  /** a finger draws the sheet down by its head: past 70 px it closes, less and it goes back (static/edge-app.js dragClose) */
  function push(b: HTMLElement, h: HTMLElement) {
    let y: number | null = null;
    const by = (e: PointerEvent) => Math.max(0, e.clientY - (y as number));
    h.onpointerdown = e => { if (!(e.target as Element).closest('button')) y = e.clientY };
    h.onpointermove = e => { if (y === null || by(e) < 8) return; if (!h.hasPointerCapture(e.pointerId)) h.setPointerCapture(e.pointerId); b.style.transition = 'none'; b.style.transform = `translateY(${by(e)}px)` };
    h.onpointerup = h.onpointercancel = e => { if (y === null) return; const far = by(e); y = null; b.style.transition = b.style.transform = ''; if (e.type === 'pointerup' && far > 70) close() };
  }

  /** lays the bar out again; what it writes is not read back by the observer below */
  function draw() { lay(); seen.takeRecords() }
  function lay() {
    const b = bar();
    if (!phone() || !b) { if (drawn) undo(); return }
    if (!groups(b).length) { rowOf()?.remove(); return }
    const again = drawn === b && !!b.querySelector(':scope > .pf-h'), held = open !== null && b.contains(document.activeElement);
    if (drawn !== b) role0 = b.getAttribute('role');
    drawn = b;
    gather(b); mirror(b); sheet(b); fit(b); row(b);
    // drawn again under a finger or a key: the focus stays in the sheet
    if (open !== null && !again && !held) b.focus({ preventScroll: true });
    watch(b);
  }
  const asIs = (b: HTMLElement) => { if (role0) b.setAttribute('role', role0); else b.removeAttribute('role'); b.removeAttribute('aria-modal') };
  function undo() {
    drawn = null; open = null; root.classList.remove('pf-open'); veil.remove();
    rowOf()?.remove(); homes.forEach((c, x) => { if (c.isConnected) c.replaceWith(x) }); homes.clear();
    const b = bar(); if (!b) return;
    b.querySelectorAll('.pf-h, .pf-f, .pf-sel, .pf-opts, .pf-moved').forEach(x => x.remove()); b.querySelectorAll('.pf-on, .pf-long').forEach(x => x.classList.remove('pf-on', 'pf-long'));
    delete b.dataset.pf; asIs(b); b.removeAttribute('tabindex');
  }
  function show(what: 'all' | 'find' | number, back = false) {
    const first = open === null; open = what; from = back;
    if (first) document.body.append(veil);
    draw(); void bar()?.offsetWidth; root.classList.add('pf-open');
    const b = bar(); if (b) { b.scrollTop = 0; (what === 'find' ? finds(b)[0] : b).focus({ preventScroll: true }) }
  }
  function close(back = true) {
    if (open === null) return;
    open = null; from = false; root.classList.remove('pf-open'); veil.remove(); draw();
    const b = bar(); if (b) asIs(b);
    if (back && opener) o.view.querySelector<HTMLElement>(opener)?.focus({ preventScroll: true });
  }

  /* the page draws its bar again: whole (its parent's child) or its content */
  const seen = new MutationObserver(() => draw());
  function watch(b: HTMLElement) {
    if (watched === b) return;
    seen.disconnect(); watched = b; seen.observe(o.view, { childList: true }); seen.observe(b.parentElement!, { childList: true }); seen.observe(b, { childList: true, subtree: true });
  }
  seen.observe(o.view, { childList: true, subtree: true });
  new MutationObserver(() => draw()).observe(root, { attributes: true, attributeFilter: ['data-head'] });
  let w0 = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== w0) { w0 = innerWidth; draw() } });
  // a filter that opens a window of its own (the brokers, the dates, the universe): the sheet gives way to it
  new MutationObserver(ms => { if (open !== null && ms.some(m => [...m.addedNodes].some(n => n instanceof HTMLElement && n !== veil && (n.getAttribute('role') === 'dialog' || n.querySelector('[role=dialog]'))))) close(false) }).observe(document.body, { childList: true });
  new MutationObserver(ms => { if (open !== null && ms.some(m => { const t = m.target as HTMLElement; return !t.hidden && t !== drawn && t.getAttribute('role') === 'dialog' })) close(false) }).observe(document.body, { attributes: true, attributeFilter: ['hidden'], subtree: true });

  veil.addEventListener('click', e => { e.stopPropagation(); close() });
  document.addEventListener('click', e => {
    if (!phone()) return;
    const t = e.target as Element, b = bar(); if (!b) return;
    // a choice of a select's list is made in the select
    const c = t.closest<HTMLElement>('.pf-opts button'); if (c && b.contains(c)) { e.stopPropagation(); const s = c.closest('.g')!.querySelector('select')!; s.value = c.dataset.v!; s.dispatchEvent(new Event('change', { bubbles: true })) }
    // one filter alone: once the page has taken the choice, it closes, or goes back to the filters it was opened from
    if (typeof open === 'number' && t.closest(`${o.bar} .g.pf-on > .seg button`)) { const was = open; setTimeout(() => { if (open === was) { if (from) show('all'); else close() } }, 0); return }
    const chip = t.closest<HTMLElement>('.pf-chip'), sel = t.closest<HTMLElement>('.pf-sel'), own = t.closest<HTMLElement>('[data-pf]:not([data-pf=one]):not([data-pf=all])');
    if (t.closest('.pf-find')) { e.stopPropagation(); opener = '.pf-find'; show('find'); return }
    if (t.closest('.pf-all')) { e.stopPropagation(); opener = '.pf-all'; show('all'); return }
    if (chip) {
      e.stopPropagation(); const i = Number(chip.dataset.i), g = groups(b)[i]; opener = `.pf-chip[data-i="${i}"]`;
      if (g && !seg(g)) picker(g)?.click(); else if (g) show(i);
      return;
    }
    if (sel) { e.stopPropagation(); show(groups(b).indexOf(sel.closest('.g') as HTMLElement), true); return }
    if (own && b.contains(own)) { e.stopPropagation(); if (own.dataset.pf === 'reset') o.reset(); else if (own.dataset.pf === 'back') show('all'); else close(); return }
  }, true);
  document.addEventListener('keydown', e => {
    const b = bar(); if (open === null || !b) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (from) show('all'); else close(); return }
    if (e.key === 'Enter' && open === 'find' && (e.target as Element).matches('input')) { e.preventDefault(); close(); return }
    if (e.key !== 'Tab') return;
    const all = [...b.querySelectorAll<HTMLElement>('button:not([disabled]),input,select')].filter(x => x.offsetWidth), end = e.shiftKey ? all[0] : all[all.length - 1], a = document.activeElement;
    if (a === end || !b.contains(a) || e.shiftKey && a === b) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0])?.focus() }
  }, true);
  draw();
}
