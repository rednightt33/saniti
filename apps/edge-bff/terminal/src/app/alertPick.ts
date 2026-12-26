/* UD343 (ALERTS_MOCKUP boxes 2, 3, 6 and 8; the user 2026-12-17: "UD343 ikuti mockup untuk semua item"): the alert dialog's
   own choices, as the mockup draws them. A button shows the choice with its icon; it opens a list over the page, placed by
   the Terminal's one rule (ui/floatPlace.ts, UI_TABLES_LAYOUT.md L7), whose options carry an icon, a line saying what each
   does (a trigger) and a value beside it (an expiration's end); a choice that cannot be taken is shown off, with its reason
   beside it and in its tooltip (6A); a group's name heads its options. Keyboard: Enter or Space opens it, the arrows move,
   Enter takes, Esc closes it and gives the focus back to its button (the dialog stays open). */
import { floatAt } from '../ui/floatPlace';
import { onEveryDispose } from './life';

/** an option: `t` its words in the list; on the button, `label` (else t) and, in grey, `pre` before it ("Series") and `sub` at
    its right ("Close", "15 minutes"): the mockup's fields (ERRORS M911). UD548: `settings` the name's own (on the button "name
    (settings)", on a second line where they do not fit: fitNames), `note` grey after the words in the list, `plain` a
    heading that is a name (as it is written, not in capitals) */
export interface PickOpt { v: string; t: string; icon?: string; hint?: string; side?: string; off?: string | null; head?: boolean; label?: string; sub?: string; pre?: string; foot?: boolean; sideIcon?: string; sep?: boolean; settings?: string; note?: string; plain?: boolean }

// the mockup's svg.op: 20 px, stroke 1.4, in the text's colour (ERRORS M911)
const svg = (d: string) => `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CHEV = '<svg class="al-pick-chev" viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8l4 4 4-4"/></svg>';

/** the conditions' icons (ALERTS_MOCKUP boxes 2 and 3): what each does to the line, drawn in the Terminal's thin style */
/** the conditions' icons, the mockup's own (ALERTS_MOCKUP.html sprite op-*, ERRORS M911: drawn 1:1, 20 px box) */
export const OP_ICONS: Record<string, string> = {
  crosses: svg('<path d="M3 15L17 5M3 5l14 10"/><path d="M13.6 4.6L17 5l-.5 3.3M16.5 11.7L17 15l-3.4.4"/>'),
  crosses_above: svg('<path d="M2 11h16" stroke-dasharray="2 2"/><path d="M4 16L16 5"/><path d="M12.5 4.6L16 5l-.4 3.4"/>'),
  crosses_below: svg('<path d="M2 9h16" stroke-dasharray="2 2"/><path d="M4 4l12 11"/><path d="M15.6 11.6L16 15l-3.5-.4"/>'),
  gt: svg('<path d="M2 15h16"/><path d="M5 12l9-6"/><path d="M10.6 5.6L14 6l-.6 3.3"/>'),
  lt: svg('<path d="M2 5h16"/><path d="M5 8l9 6"/><path d="M13.4 10.7L14 14l-3.4.4"/>'),
  enters: svg('<path d="M2 6h16M2 14h16"/><path d="M10 1.5v8"/><path d="M7.5 7L10 9.5 12.5 7"/>'),
  exits: svg('<path d="M2 6h16M2 14h16"/><path d="M10 10.5V2"/><path d="M7.5 4.5L10 2l2.5 2.5"/>'),
  inside: svg('<path d="M2 4h16M2 16h16"/><path d="M10 7v6M8 9l2-2 2 2M8 11l2 2 2-2"/>'),
  outside: svg('<path d="M2 7h16M2 13h16"/><path d="M10 1.5v3.5M8 3.5L10 1.5l2 2M10 18.5V15M8 16.5l2 2 2-2"/>'),
  // ALERT_LINE_GAP_MOCKUP box 1: a line, a dashed line above (below) it at a distance, an arrow across the distance
  above_by: svg('<path d="M2 15h16"/><path d="M2 9h16" stroke-dasharray="2 2"/><path d="M10 14V4"/><path d="M7.5 6.5L10 4l2.5 2.5"/>'),
  below_by: svg('<path d="M2 5h16"/><path d="M2 11h16" stroke-dasharray="2 2"/><path d="M10 6v10"/><path d="M7.5 13.5L10 16l2.5-2.5"/>'),
  // UD545: the line between two dashed ones, an arrow out to each
  either_by: svg('<path d="M2 10h16"/><path d="M2 5h16M2 15h16" stroke-dasharray="2 2"/><path d="M10 8.5V1.5M10 11.5v7"/><path d="M8 3.5l2-2 2 2M8 16.5l2 2 2-2"/>'),
  moving_up: svg('<path d="M3 16L16 4"/><path d="M11.8 3.8L16 4l-.2 4.2"/>'),
  moving_down: svg('<path d="M3 4l13 12"/><path d="M15.8 11.8L16 16l-4.2-.2"/>'),
  moving_up_pct: svg('<path d="M3 16L13 6"/><path d="M9.5 5.6L13 6l-.4 3.4"/><circle cx="14.5" cy="13" r="1.3"/><circle cx="18" cy="17" r="1.3"/><path d="M18.5 12l-4.5 5.5"/>'),
  moving_down_pct: svg('<path d="M3 4l10 10"/><path d="M12.6 10.6L13 14l-3.4-.4"/><circle cx="14.5" cy="4" r="1.3"/><circle cx="18" cy="8" r="1.3"/><path d="M18.5 3L14 8.5"/>'),
  // box 4: a signal (it appears on a bar), a state (on over bars), a category (a step from one to another)
  signal: svg('<path d="M2 16h16"/><path d="M10 3l2 4.2 4.5.6-3.3 3.1.8 4.5L10 13.2 6 15.4l.8-4.5L3.5 7.8 8 7.2z"/>'),
  state: svg('<path d="M2 14h3V6h10v8h3"/>'),
  category: svg('<rect x="2.5" y="7" width="5" height="6" rx="1.2"/><rect x="12.5" y="7" width="5" height="6" rx="1.2"/><path d="M8.5 10h3M10 8.5l1.5 1.5-1.5 1.5"/>'),
  target_hit: svg('<circle cx="10" cy="10" r="6.5"/><circle cx="10" cy="10" r="3"/><circle cx="10" cy="10" r=".6" fill="currentColor"/>'),
  stop_hit: svg('<circle cx="10" cy="10" r="6.5"/><path d="M7 7l6 6M13 7l-6 6"/>'),
};
/** the triggers' icons (ALERTS_MOCKUP box 6, the sprite's tr-*) */
export const TRIGGER_ICONS: Record<string, string> = {
  once: svg('<circle cx="10" cy="11" r="6"/><path d="M3 5l2-2M17 5l-2-2"/><path d="M9 9l1.2-1V14"/>'),
  bar: svg('<path d="M10 2v4M10 15v3"/><rect x="7" y="6" width="6" height="9" rx="1"/><circle cx="10" cy="10.5" r="1.2"/>'),
  bar_close: svg('<path d="M6 3v3M6 13v4M14 5v3M14 14v3"/><rect x="4" y="6" width="4" height="7" rx="1"/><rect x="12" y="8" width="4" height="6" rx="1"/>'),
  minute: svg('<path d="M16 11a6 6 0 1 1-2-4.5"/><path d="M14.5 3v3.5H11"/><path d="M10 8v3.2l2 1.2"/>'),
};
export const CALENDAR = svg('<rect x="3.5" y="4.5" width="13" height="12" rx="2"/><path d="M3.5 8.5h13M7 3v3M13 3v3"/>');

let openPop: { pop: HTMLElement; btn: HTMLElement; done: () => void } | null = null;
onEveryDispose(() => { openPop = null });               // the open list went with the page (app/life.ts; ERRORS M1193)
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
  const cur = opts.find(o => o.v === value && !o.head && !o.foot) ?? opts.find(o => !o.head && !o.foot && !o.off);
  btn.innerHTML = `${cur?.icon ?? ''}${cur?.pre ? '<span class="al-pick-k al-pick-pre"></span>' : ''}<span class="al-pick-t"></span>${cur?.sub ? '<span class="al-pick-k"></span>' : ''}${CHEV}`;
  const words = `${cur?.label ?? cur?.t ?? ''}${cur?.settings ? ` (${cur.settings})` : ''}`;
  (btn.querySelector('.al-pick-t') as HTMLElement).textContent = words;
  if (cur?.settings) { btn.dataset.name = cur.label ?? cur.t; btn.dataset.settings = cur.settings }
  if (cur?.pre) (btn.querySelector('.al-pick-pre') as HTMLElement).textContent = cur.pre;
  if (cur?.sub) (btn.querySelector('.al-pick-k:not(.al-pick-pre)') as HTMLElement).textContent = cur.sub;
  btn.title = [cur?.pre, words, cur?.sub].filter(Boolean).join(' ');   // a name longer than its box is read whole here (KS-01)
  btn.dataset.fk = label;                                  // the dialog gives it the focus back after drawing again (ERRORS I2-06)
  btn.dataset.value = cur?.v ?? '';
  btn.onclick = () => {
    if (openPop?.btn === btn) { closePick(true); return }
    closePick(false);
    const pop = document.createElement('div'); pop.className = 'al-pop'; pop.setAttribute('role', 'listbox'); pop.setAttribute('aria-label', label);
    for (const o of opts) {
      if (o.head) { const h = document.createElement('div'); h.className = `al-pop-head${o.plain ? ' al-pop-name' : ''}`; h.textContent = o.t; pop.appendChild(h); continue }
      // a line under the options saying why some are not there (ALERTS_MOCKUP box 5: a Flow alert's triggers)
      if (o.foot) { const n = document.createElement('div'); n.className = 'al-pop-note'; n.textContent = o.t; pop.appendChild(n); continue }
      if (o.sep) pop.appendChild(Object.assign(document.createElement('div'), { className: 'al-pop-sep' }));   // a line before it (box 6)
      const b = document.createElement('button'); b.type = 'button'; b.className = 'al-pop-opt' + (o.v === cur?.v ? ' on' : '');
      b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(o.v === cur?.v)); b.dataset.v = o.v;
      if (o.off) { b.disabled = true; b.title = o.off; b.setAttribute('aria-disabled', 'true') }
      b.innerHTML = `${o.icon ?? ''}<span class="al-pop-txt"><span class="al-pop-t"></span>${o.hint ? '<span class="al-pop-h"></span>' : ''}</span>${o.side || o.off ? '<span class="al-pop-side"></span>' : ''}`;
      const t = b.querySelector('.al-pop-t') as HTMLElement; t.textContent = o.t;
      if (o.note) t.append(' ', Object.assign(document.createElement('span'), { className: 'al-pop-n', textContent: o.note }));
      if (o.hint) (b.querySelector('.al-pop-h') as HTMLElement).textContent = o.hint;
      const side = b.querySelector('.al-pop-side') as HTMLElement | null; if (side) side.textContent = o.off ? 'n/a' : o.side ?? '';
      if (o.sideIcon) b.insertAdjacentHTML('beforeend', `<span class="al-pop-side al-pop-sicon">${o.sideIcon}</span>`);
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
    /* EXEC-ALERT-LINE-GAP (ALERT_LINE_GAP_MOCKUP box 1; ALERTS_MOCKUP box 3: "tampil sekaligus ... daftar bergulir bila jendela
       pendek"): a list the room beside its button cuts is shown whole where the window holds it, moved up over the button,
       and scrolls only in a window too short for it (the 17 conditions of a line at 1440 x 900) */
    if (pop.scrollHeight > pop.clientHeight + 1) {
      // the list's own cap (the style sheet's, not the cut floatAt wrote) and its whole height
      const cut = pop.style.maxHeight; pop.style.maxHeight = '';
      const cap = parseFloat(getComputedStyle(pop).maxHeight) || Infinity, whole = pop.scrollHeight + (pop.offsetHeight - pop.clientHeight);
      if (whole <= Math.min(innerHeight - 16, cap)) {
        const r = pop.getBoundingClientRect(), top = Math.max(8, Math.min(r.top, innerHeight - 8 - whole));
        pop.style.top = `${parseFloat(pop.style.top || '0') + top - r.top}px`;
      } else pop.style.maxHeight = cut;
    }
    const away = (e: PointerEvent) => { if (!pop.contains(e.target as Node) && !btn.contains(e.target as Node)) closePick(false) };
    const moved = () => closePick(false);
    document.addEventListener('pointerdown', away, true); addEventListener('resize', moved);
    openPop = { pop, btn, done: () => { document.removeEventListener('pointerdown', away, true); removeEventListener('resize', moved) } };
    btn.setAttribute('aria-expanded', 'true');
    ((pop.querySelector('.al-pop-opt.on') ?? pop.querySelector('.al-pop-opt:not([disabled])')) as HTMLElement | null)?.focus({ preventScroll: true });
  };
  return btn;
}
/** UD548 (ERRORS M1034, KNOWN SLOP KS-01): the words of each choice under `root` as its box holds them: on one line where they
    fit; an indicator's name with its settings under it, in grey, where they do not (`two`: false measures the one line
    only); any other long name on as many lines as it needs. */
export function fitNames(root: HTMLElement, two = true) {
  for (const b of root.querySelectorAll<HTMLElement>('.al-pick.al-sel')) {
    const t = b.querySelector<HTMLElement>('.al-pick-t')!, { name, settings } = b.dataset;
    b.classList.remove('al-two');
    if (settings) t.textContent = `${name} (${settings})`;
    if (!two || t.scrollWidth <= t.clientWidth) continue;
    b.classList.add('al-two');
    if (settings) t.replaceChildren(document.createTextNode(name!), Object.assign(document.createElement('span'), { className: 'al-pick-s', textContent: settings }));
  }
}
/** every open list closed (the dialog closing, or painting itself again) */
export const closePicks = () => closePick(false);
