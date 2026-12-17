/* UD343 (ALERTS_MOCKUP boxes 2, 3, 6 and 8; the user 2026-12-17: "UD343 ikuti mockup untuk semua item"): the alert dialog's
   own choices, as the mockup draws them. A button shows the choice with its icon; it opens a list over the page, placed by
   the Terminal's one rule (ui/floatPlace.ts, UI_TABLES_LAYOUT.md L7), whose options carry an icon, a line saying what each
   does (a trigger) and a value beside it (an expiration's end); a choice that cannot be taken is shown off, with its reason
   beside it and in its tooltip (6A); a group's name heads its options. Keyboard: Enter or Space opens it, the arrows move,
   Enter takes, Esc closes it and gives the focus back to its button (the dialog stays open). */
import { floatAt } from '../ui/floatPlace';

export interface PickOpt { v: string; t: string; icon?: string; hint?: string; side?: string; off?: string | null; head?: boolean }

const svg = (d: string) => `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CHEV = '<svg class="al-pick-chev" viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8l4 4 4-4"/></svg>';

/** the conditions' icons (ALERTS_MOCKUP boxes 2 and 3): what each does to the line, drawn in the Terminal's thin style */
export const OP_ICONS: Record<string, string> = {
  crosses: svg('<path d="M3 14c3 0 4-8 7-8s4 8 7 8"/><path d="M3 10h14" stroke-dasharray="2 2"/>'),
  crosses_above: svg('<path d="M3 15l6-6 3 3 5-5"/><path d="M13 7h4v4"/><path d="M3 10h14" stroke-dasharray="2 2"/>'),
  crosses_below: svg('<path d="M3 5l6 6 3-3 5 5"/><path d="M13 13h4V9"/><path d="M3 10h14" stroke-dasharray="2 2"/>'),
  gt: svg('<path d="M3 14h4l9-8"/><path d="M3 16h14" stroke-dasharray="2 2"/>'),
  lt: svg('<path d="M3 6h4l9 8"/><path d="M3 4h14" stroke-dasharray="2 2"/>'),
  enters: svg('<path d="M3 4h14M3 16h14"/><path d="M10 2v9M7 8l3 3 3-3"/>'),
  exits: svg('<path d="M3 7h14M3 16h14"/><path d="M10 13V3M7 6l3-3 3 3"/>'),
  inside: svg('<path d="M3 4h14M3 16h14"/><path d="M10 7v6M8 9l2-2 2 2M8 11l2 2 2-2"/>'),
  outside: svg('<path d="M3 8h14M3 12h14"/><path d="M10 2v3M10 15v3M8 4l2-2 2 2M8 16l2 2 2-2"/>'),
  moving_up: svg('<path d="M4 16L15 5M9 5h6v6"/>'),
  moving_down: svg('<path d="M4 4l11 11M15 9v6H9"/>'),
  moving_up_pct: svg('<path d="M3 14L11 6M6 6h5v5"/><circle cx="14" cy="13" r="1"/><circle cx="17" cy="17" r="1"/><path d="M17 12l-3 6"/>'),
  moving_down_pct: svg('<path d="M3 6l8 8M11 9v5H6"/><circle cx="14" cy="4" r="1"/><circle cx="17" cy="8" r="1"/><path d="M17 3l-3 6"/>'),
  target_hit: svg('<circle cx="10" cy="10" r="6.5"/><circle cx="10" cy="10" r="3"/><circle cx="10" cy="10" r=".6" fill="currentColor"/>'),
  stop_hit: svg('<circle cx="10" cy="10" r="6.5"/><path d="M7 7l6 6M13 7l-6 6"/>'),
};
/** the triggers' icons (ALERTS_MOCKUP box 6) */
export const TRIGGER_ICONS: Record<string, string> = {
  once: svg('<circle cx="10" cy="11" r="5.5"/><path d="M9 9.5l1.2-1V13M3.6 5.2l2.2-1.8M16.4 5.2l-2.2-1.8"/>'),
  bar: svg('<path d="M10 3v3M10 14v3"/><rect x="7" y="6" width="6" height="8" rx="1"/>'),
  bar_close: svg('<path d="M6 3v3M6 14v3M14 5v2M14 13v2"/><rect x="3.5" y="6" width="5" height="8" rx="1"/><rect x="11.5" y="7" width="5" height="6" rx="1"/>'),
  minute: svg('<path d="M16 10a6 6 0 1 1-2-4.5"/><path d="M16 3v3h-3M10 7v3l2 1.5"/>'),
};
export const CALENDAR = svg('<rect x="3.5" y="4.5" width="13" height="12" rx="2"/><path d="M3.5 8.5h13M7 3v3M13 3v3"/>');

let openPop: { pop: HTMLElement; btn: HTMLElement; done: () => void } | null = null;
/** whether one of these lists is open (the dialog's Esc leaves it to the list) */
export const pickOpen = () => !!openPop;
function closePick(refocus: boolean) {
  if (!openPop) return;
  const { pop, btn, done } = openPop; openPop = null;
  pop.remove(); btn.setAttribute('aria-expanded', 'false'); done();
  if (refocus) btn.focus();
}

/** A choice of the alert dialog: the button, with the choice's icon and words; `onChange` gets the value taken. */
export function pick(opts: readonly PickOpt[], value: string, label: string, onChange: (v: string) => void, cls = ''): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = `idlg-in al-pick ${cls}`.trim();
  btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', label);
  const cur = opts.find(o => o.v === value && !o.head) ?? opts.find(o => !o.head && !o.off);
  btn.innerHTML = `${cur?.icon ?? ''}<span class="al-pick-t"></span>${CHEV}`;
  (btn.querySelector('.al-pick-t') as HTMLElement).textContent = cur?.t ?? '';
  btn.dataset.value = cur?.v ?? '';
  btn.onclick = () => {
    if (openPop?.btn === btn) { closePick(true); return }
    closePick(false);
    const pop = document.createElement('div'); pop.className = 'al-pop'; pop.setAttribute('role', 'listbox'); pop.setAttribute('aria-label', label);
    for (const o of opts) {
      if (o.head) { const h = document.createElement('div'); h.className = 'al-pop-head'; h.textContent = o.t; pop.appendChild(h); continue }
      const b = document.createElement('button'); b.type = 'button'; b.className = 'al-pop-opt' + (o.v === cur?.v ? ' on' : '');
      b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(o.v === cur?.v)); b.dataset.v = o.v;
      if (o.off) { b.disabled = true; b.title = o.off; b.setAttribute('aria-disabled', 'true') }
      b.innerHTML = `${o.icon ?? ''}<span class="al-pop-txt"><span class="al-pop-t"></span>${o.hint ? '<span class="al-pop-h"></span>' : ''}</span>${o.side || o.off ? '<span class="al-pop-side"></span>' : ''}`;
      (b.querySelector('.al-pop-t') as HTMLElement).textContent = o.t;
      if (o.hint) (b.querySelector('.al-pop-h') as HTMLElement).textContent = o.hint;
      const side = b.querySelector('.al-pop-side') as HTMLElement | null; if (side) side.textContent = o.off ? 'n/a' : o.side ?? '';
      b.onclick = () => { if (o.off) return; closePick(true); if (o.v !== cur?.v) onChange(o.v) };
      pop.appendChild(b);
    }
    pop.addEventListener('keydown', e => {
      const items = [...pop.querySelectorAll<HTMLButtonElement>('.al-pop-opt:not([disabled])')], k = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); closePick(true) }
      else if (e.key === 'ArrowDown') { e.preventDefault(); items[(k + 1) % items.length]?.focus() }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(k + items.length - 1) % items.length]?.focus() }
    });
    document.body.appendChild(pop);
    pop.style.minWidth = `${Math.round(btn.getBoundingClientRect().width)}px`;
    floatAt(pop, btn, { align: 'left' });
    const away = (e: PointerEvent) => { if (!pop.contains(e.target as Node) && !btn.contains(e.target as Node)) closePick(false) };
    const moved = () => closePick(false);
    document.addEventListener('pointerdown', away, true); addEventListener('resize', moved);
    openPop = { pop, btn, done: () => { document.removeEventListener('pointerdown', away, true); removeEventListener('resize', moved) } };
    btn.setAttribute('aria-expanded', 'true');
    ((pop.querySelector('.al-pop-opt.on') ?? pop.querySelector('.al-pop-opt:not([disabled])')) as HTMLElement | null)?.focus({ preventScroll: true });
  };
  return btn;
}
/** every open list closed (the dialog closing, or painting itself again) */
export const closePicks = () => closePick(false);
