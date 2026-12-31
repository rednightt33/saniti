/* EXEC-MOBILE-LOOK stage 2 (the user 2026-12-31: "filter2nya makan hampir setengah halaman", then "bisa nggak dibuat lebih rapi? Jangan gede-gede
   gini"): on a phone a page's filter bar is one row, Filters and a button per filter that says its choice; the filters themselves come from below,
   one line each. They are the page's own controls, laid out anew and never copied: what a press does, what is greyed and what a filter opens stay
   the page's, and a filter the page adds is here without a word in this file.

   The bar (`bar`) holds groups `.g`, each a label `.plab` and a segmented control `.seg` or one button (a picker). The page draws it again after a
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
}
const W = { filters: 'Filters', reset: 'Reset filters', show: 'Show results', close: 'Close', back: 'Back to the filters' };
const svg = (d: string) => `<svg class="ic ic-sm" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = { filters: svg('M2.5 4h11M4.5 8h7M6.5 12h3'), down: svg('M4 6l4 4 4-4'), back: svg('M10 3L5 8l5 5'), close: svg('M4 4l8 8M12 4l-8 8') };
const el = (tag: string, cls: string, html = '', attrs: Record<string, string> = {}) => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; if (tag === 'button') (e as HTMLButtonElement).type = 'button'; for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e };
const root = document.documentElement;

export function phoneFilters(o: PhoneFilters): void {
  /* what is open: null; 'all' the filters; a number one filter alone, `from` whether it was opened from the filters */
  let open: null | 'all' | number = null, from = false, opener: string | null = null, drawn: HTMLElement | null = null, watched: HTMLElement | null = null;
  const veil = el('div', 'pf-veil');
  const bar = () => o.view.querySelector<HTMLElement>(o.bar);
  const groups = (b: HTMLElement) => [...b.querySelectorAll<HTMLElement>(':scope > .g')];
  const label = (g: HTMLElement) => g.querySelector('.plab')?.textContent?.trim() ?? '';
  const seg = (g: HTMLElement) => g.querySelector<HTMLElement>(':scope > .seg');
  const picker = (g: HTMLElement) => g.querySelector<HTMLElement>(':scope > button:not(.pf-sel), :scope > :not(.seg):not(.plab):not(.pf-sel) button, :scope > [role=button]');
  const on = (g: HTMLElement) => [...(seg(g)?.querySelectorAll<HTMLElement>('button') ?? [])].filter(b => b.classList.contains('on') || b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-checked') === 'true');
  const said = (g: HTMLElement) => (seg(g) ? on(g).map(b => b.textContent?.trim()).join(', ') : picker(g)?.textContent?.trim()) || '—';
  const phone = () => root.dataset.head === 'bar';

  function row(b: HTMLElement) {
    const gs = groups(b), set = gs.map(o.changed), n = set.filter(Boolean).length;
    let r = b.previousElementSibling as HTMLElement | null;
    if (!r?.classList.contains('pf-row')) { r = el('div', 'pf-row'); b.before(r) }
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
    r.replaceChildren(all, chips, ...say); r.dataset.of = names;
    chips.scrollLeft = n > was ? 0 : at;
  }
  /** a control that does not fit beside its label gives way to a button with its choice, which opens its choices as a list */
  function fit(b: HTMLElement) {
    for (const g of groups(b)) {
      const s = seg(g); if (!s || open !== null && open !== 'all') continue;
      g.classList.remove('pf-long'); g.querySelector('.pf-sel')?.remove();
      const w = s.style.width; s.style.width = 'max-content';
      const need = s.offsetWidth + (g.querySelector<HTMLElement>('.plab')?.offsetWidth ?? 0) + 14, room = g.clientWidth;
      s.style.width = w;
      if (!room || need <= room) continue;
      const pick = el('button', 'btn sm pf-sel', '', { 'aria-haspopup': 'dialog', 'aria-label': `${label(g)}: ${said(g)}` }), t = el('span', '');
      t.textContent = said(g); pick.append(t); pick.insertAdjacentHTML('beforeend', ICON.down);
      (pick as HTMLButtonElement).disabled = [...s.querySelectorAll('button')].every(x => x.disabled || on(g).includes(x));
      g.classList.add('pf-long'); g.append(pick);
    }
  }
  function sheet(b: HTMLElement) {
    const gs = groups(b), one = typeof open === 'number' ? gs[open] : null;
    b.dataset.pf = one ? 'one' : 'all';
    gs.forEach(g => g.classList.toggle('pf-on', g === one));
    b.querySelectorAll(':scope > .pf-h, :scope > .pf-f').forEach(x => x.remove());
    const h = el('div', 'pf-h', `<i class="pf-grip" aria-hidden="true"></i>${one && from ? `<button type="button" class="iconbtn" data-pf="back" aria-label="${W.back}">${ICON.back}</button>` : ''}<strong></strong><button type="button" class="iconbtn" data-pf="close" aria-label="${W.close}">${ICON.close}</button>`);
    (h.querySelector('strong') as HTMLElement).textContent = one ? label(one) : W.filters;
    b.prepend(h);
    if (!one) {
      const f = el('div', 'pf-f', `<button type="button" class="btn" data-pf="reset">${W.reset}</button><span class="pf-gap"></span><button type="button" class="btn primary" data-pf="close">${W.show}</button>`);
      (f.firstElementChild as HTMLButtonElement).disabled = !gs.some(o.changed);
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
    if (!groups(b).length) { b.previousElementSibling?.classList.contains('pf-row') && b.previousElementSibling.remove(); return }
    const again = drawn === b && !!b.querySelector(':scope > .pf-h'), held = open !== null && b.contains(document.activeElement);
    drawn = b;
    sheet(b); fit(b); row(b);
    // drawn again under a finger or a key: the focus stays in the sheet
    if (open !== null && !again && !held) b.focus({ preventScroll: true });
    watch(b);
  }
  function undo() {
    drawn = null; open = null; root.classList.remove('pf-open'); veil.remove();
    const b = bar(); if (!b) return;
    b.querySelectorAll('.pf-h, .pf-f, .pf-sel').forEach(x => x.remove()); b.querySelectorAll('.pf-on, .pf-long').forEach(x => x.classList.remove('pf-on', 'pf-long'));
    delete b.dataset.pf; b.setAttribute('role', 'toolbar'); b.removeAttribute('aria-modal'); b.removeAttribute('tabindex');
    if (b.previousElementSibling?.classList.contains('pf-row')) b.previousElementSibling.remove();
  }
  function show(what: 'all' | number, back = false) {
    const first = open === null; open = what; from = back;
    if (first) document.body.append(veil);
    draw(); void bar()?.offsetWidth; root.classList.add('pf-open');
    const b = bar(); if (b) { b.scrollTop = 0; b.focus({ preventScroll: true }) }
  }
  function close(back = true) {
    if (open === null) return;
    open = null; from = false; root.classList.remove('pf-open'); veil.remove(); draw();
    const b = bar(); if (b) { b.setAttribute('role', 'toolbar'); b.removeAttribute('aria-modal') }
    if (back && opener) o.view.querySelector<HTMLElement>(opener)?.focus({ preventScroll: true });
  }

  /* the page draws its bar again: whole (its parent's child) or its content */
  const seen = new MutationObserver(() => draw());
  function watch(b: HTMLElement) {
    const p = b.parentElement as HTMLElement; if (watched === p) return;
    seen.disconnect(); watched = p; seen.observe(o.view, { childList: true }); seen.observe(p, { childList: true, subtree: true });
  }
  seen.observe(o.view, { childList: true, subtree: true });
  new MutationObserver(() => draw()).observe(root, { attributes: true, attributeFilter: ['data-head'] });
  let w0 = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== w0) { w0 = innerWidth; draw() } });
  // a filter that opens a window of its own (the brokers, the dates, the universe): the sheet gives way to it
  new MutationObserver(ms => { if (open !== null && ms.some(m => [...m.addedNodes].some(n => n instanceof HTMLElement && n !== veil && (n.getAttribute('role') === 'dialog' || n.querySelector('[role=dialog]'))))) close(false) }).observe(document.body, { childList: true });

  veil.addEventListener('click', e => { e.stopPropagation(); close() });
  document.addEventListener('click', e => {
    if (!phone()) return;
    const t = e.target as Element, b = bar(); if (!b) return;
    // one filter alone: once the page has taken the choice, it closes, or goes back to the filters it was opened from
    if (typeof open === 'number' && t.closest(`${o.bar} .g.pf-on > .seg button`)) { const was = open; setTimeout(() => { if (open === was) { if (from) show('all'); else close() } }, 0); return }
    const chip = t.closest<HTMLElement>('.pf-chip'), sel = t.closest<HTMLElement>('.pf-sel'), own = t.closest<HTMLElement>('[data-pf]:not([data-pf=one]):not([data-pf=all])');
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
    if (e.key !== 'Tab') return;
    const all = [...b.querySelectorAll<HTMLElement>('button:not([disabled])')].filter(x => x.offsetWidth), end = e.shiftKey ? all[0] : all[all.length - 1], a = document.activeElement;
    if (a === end || !b.contains(a) || e.shiftKey && a === b) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0])?.focus() }
  }, true);
  draw();
}
