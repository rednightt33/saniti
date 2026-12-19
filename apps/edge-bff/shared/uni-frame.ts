/* round5-u (UD497 B, the user 2026-12-19: "B satu bingkai untuk keduanya"): the frame of the Universe picker, one for the
   Leaderboard (leaderboard/src/dialogs.ts universePicker) and Broker P&L (broker_pnl/src/controls.ts openUniPicker). Round 4
   made the three groups one body (shared/uni-picker.ts); the frames around it stayed two (the Leaderboard's "Universe" with a
   close button, a 28 px search and the rule sentence under the groups; Broker P&L's "Sector, industry and index" with a grip
   and "Drag to move", a 32 px search, the sentence only as the filter's hover and Clear as a blue link). Now one frame:
   - its head as the broker picker both pages share (shared/broker-picker.ts): a grip, the title "Universe" (both pages'
     openers say "Universe"), "Drag to move" (not on a phone), a close button; the head moves the dialog, kept 8 px inside the
     window (the only handle: a list's scrollbar, a field or a button never drags it);
   - the search at the design system's input height (32 px, --h-md);
   - the groups (shared/uni-picker.ts drawUni into `grid`), then the rule sentence under them;
   - the foot: how many stocks match on the left, Clear, Cancel and Apply as one set of buttons on the right (a narrow window
     wraps between the count and the set, never inside the set); Apply counts the picks ("Apply · 2", "Apply · all");
   - the dialog's keys: Escape closes, Tab and Shift + Tab go round inside it; the search takes the focus on a desktop only
     (no keyboard pops up on a phone: the design system's dialog);
   - centred in the window once the page has drawn the groups (`place`), kept inside the window on a resize (after the lists
     are fitted again).
   What a page keeps around it: its choices and counts, its Apply rule (the Leaderboard turns Apply off when no stock would
   match), what closes its pickers and where the focus goes back, an outside press (Broker P&L's floating pickers close on
   one), and its picker class on the root (`cls`), so its own close-all and toggle find this dialog too. Its look:
   shared/uni-picker.css (`.ugf`), on the pages' tokens. */

/** the frame's words, one home for both pages */
export const UNI_FRAME_WORDS = {
  title: 'Universe', drag: 'Drag to move', close: 'Close', search: 'Search a sector, industry or index',
  rule: 'Picks in one group: any of them. Picks in two groups: both.',
  clear: 'Clear', cancel: 'Cancel', apply: (n: number) => (n ? `Apply · ${n}` : 'Apply · all'),
  match: (n: number, of: number) => `${n} of ${of} stocks match`,
};

export interface UniFrameOpts {
  /** the page's picker classes on the root (`pk`, `pk pku`): the page's own close-all and toggle find the dialog by them */
  cls?: string;
  /** ×, Cancel and Escape: the page closes its pickers (this dialog among them) and gives the focus back */
  close(): void;
  /** the search's text changed (trimmed) */
  search(q: string): void;
  clear(): void;
  apply(): void;
}
export interface UniFrame {
  root: HTMLElement; grid: HTMLElement; input: HTMLInputElement;
  /** the foot: the match line, the number of picks for Apply's words, whether Apply may run */
  foot(line: string, picks: number, ok?: boolean): void;
  /** centres the dialog in the window (once its groups are drawn) and gives the search the focus on a desktop */
  place(): void;
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const SEARCH = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.4 10.4 14 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const XIC = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
/** the room kept between the dialog and the window's edges */
export const UNI_FRAME_MARGIN = 8;
/** a place (x, y) for a box w x h kept inside a window vw x vh, `m` px from its edges; a box larger than the window keeps its
    top left corner (its head) in view */
export const uniClamp = (x: number, y: number, w: number, h: number, vw: number, vh: number, m = UNI_FRAME_MARGIN) =>
  ({ x: Math.round(Math.max(m, Math.min(vw - w - m, x))), y: Math.round(Math.max(m, Math.min(Math.max(m, vh - h - m), y))) });

/** opens the Universe frame (appended to the body) and wires its head, its buttons and its keys; the page draws the groups
    into `grid`, sets the foot, then calls `place` */
export function openUniFrame(o: UniFrameOpts): UniFrame {
  const W = UNI_FRAME_WORDS, root = document.createElement('div');
  root.className = `ugf ugp-dlg${o.cls ? ' ' + o.cls : ''}`;
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', W.title);
  root.innerHTML = `<div class="ugf-hd" title="${esc(W.drag)}"><span class="ugf-grip" aria-hidden="true"></span><b>${esc(W.title)}</b><span class="ugf-hint">${esc(W.drag)}</span><button type="button" class="ugf-x" data-ugf="close" aria-label="${esc(W.close)}" title="${esc(W.close)}">${XIC}</button></div>`
    + `<label class="ugf-q">${SEARCH}<input type="text" placeholder="${esc(W.search)}" aria-label="${esc(W.search)}" autocomplete="off" spellcheck="false"></label>`
    + `<div class="ugp"></div><p class="ugf-rule">${esc(W.rule)}</p>`
    + `<div class="ugf-f"><span class="ugf-m" aria-live="polite"></span><span class="ugf-b"><button type="button" class="btn sm ghost" data-ugf="clear">${esc(W.clear)}</button><button type="button" class="btn sm" data-ugf="cancel">${esc(W.cancel)}</button><button type="button" class="btn sm primary" data-ugf="apply">${esc(W.apply(0))}</button></span></div>`;
  document.body.appendChild(root);
  const $ = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
  const input = $<HTMLInputElement>('.ugf-q input'), grid = $('.ugp'), ok = $<HTMLButtonElement>('[data-ugf="apply"]');
  const at = (x: number, y: number) => { const c = uniClamp(x, y, root.offsetWidth, root.offsetHeight, innerWidth, innerHeight); root.style.left = c.x + 'px'; root.style.top = c.y + 'px' };

  root.addEventListener('click', e => {
    e.stopPropagation();                         // a page's own outside click (a docked picker's close) does not see it
    const b = (e.target as HTMLElement).closest('[data-ugf]') as HTMLButtonElement | null;
    if (!b || b.disabled) return;
    const k = b.dataset.ugf;
    if (k === 'close' || k === 'cancel') o.close(); else if (k === 'clear') o.clear(); else if (k === 'apply') o.apply();
  });
  input.addEventListener('input', () => o.search(input.value.trim()));
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); o.close(); return }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),[tabindex="0"]')].filter(x => x.offsetParent !== null);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement as HTMLElement), n = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === f.length - 1 ? 0 : i + 1);
    e.preventDefault(); f[n].focus();
  });
  // the head moves the dialog (its close button does not), kept inside the window
  const hd = $('.ugf-hd');
  hd.addEventListener('pointerdown', e => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const r = root.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    hd.setPointerCapture(e.pointerId); root.classList.add('drag');
    hd.onpointermove = m => at(m.clientX - dx, m.clientY - dy);
    hd.onpointerup = hd.onpointercancel = () => { hd.onpointermove = null; root.classList.remove('drag') };
  });
  // a resize: kept inside the window at its new height, after the lists' own fit (shared/uni-picker.ts drawUni's listener)
  const keep = () => { if (!root.isConnected) { removeEventListener('resize', keep); return } requestAnimationFrame(() => { if (root.isConnected) { const r = root.getBoundingClientRect(); at(r.left, r.top) } }) };
  addEventListener('resize', keep);

  return {
    root, grid, input,
    foot(line, picks, can = true) { $('.ugf-m').textContent = line; ok.textContent = W.apply(picks); ok.disabled = !can },
    place() {
      at((innerWidth - root.offsetWidth) / 2, (innerHeight - root.offsetHeight) / 2);
      if (typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
    },
  };
}
