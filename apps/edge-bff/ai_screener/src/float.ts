/* A small window that hangs on a button of an answer (the menu of a chip, the "+" at the end of them; EXEC UD1174, UD1175): under it, or over it where there is no room, one at a time, closed by a press outside, by Escape and by its own button. An answer that is worked out again is drawn anew, so the
   button is looked for each time. */
export interface Float { d: HTMLElement; place(): void; /** `back`: the focus goes to its button */ shut(back?: boolean): void; readonly on: boolean }
let one: Float | null = null;
export const closeFloat = (): void => one?.shut();
/** null where its button closed the one that stood there. `enter`: what Enter does in a field; `leave`: before a press outside closes it */
export function float(at: () => HTMLElement | null, label: string, o: { enter(x: HTMLInputElement): void; leave?(): void }): Float | null {
  const at0 = at(), was = one && at0?.getAttribute('aria-expanded') === 'true'; one?.shut(); if (was || !at0) return null;
  const d = document.createElement('div'); let on = true, marked: HTMLElement | null = null; d.className = 'ed-m'; d.setAttribute('role', 'dialog'); d.tabIndex = -1; d.setAttribute('aria-label', label); d.innerHTML = '<span class="wt" role="status"><i></i><span>Loading…</span></span>'; document.body.append(d);
  const mark = (): void => { const a = at(), c = a?.closest<HTMLElement>('.uc') ?? a; if (c !== marked) marked?.classList.remove('op'); marked = c ?? null; c?.classList.add('op'); a?.setAttribute('aria-expanded', 'true') };
  const place = (): void => { mark(); const b = marked?.getBoundingClientRect(); if (!b) return; const h = d.offsetHeight, up = b.bottom + h + 12 > innerHeight && b.top > h + 12; d.style.left = `${Math.max(8, Math.min(b.left, innerWidth - d.offsetWidth - 8))}px`; d.style.top = `${up ? b.top - h - 5 : Math.min(b.bottom + 5, Math.max(8, innerHeight - h - 8))}px` };
  const out = (e: Event) => { if (!d.contains(e.target as Node) && !marked?.contains(e.target as Node)) { o.leave?.(); me.shut() } }, moved = (e: Event) => { if (!(e.target instanceof Node && d.contains(e.target))) place() };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); return me.shut(true) } const x = e.target as Element; if (e.key === 'Enter' && x.matches('input') && d.contains(x)) { e.preventDefault(); return o.enter(x as HTMLInputElement) } if (e.key !== 'Tab') return;
    const xs = [...d.querySelectorAll<HTMLElement>('button,input')].filter(x => x.offsetParent), i = xs.indexOf(document.activeElement as HTMLElement); if (xs.length && (e.shiftKey ? i <= 0 : i === xs.length - 1)) { e.preventDefault(); xs[e.shiftKey ? xs.length - 1 : 0].focus() } };
  document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', key, true); addEventListener('resize', place); document.addEventListener('scroll', moved, true);
  const me: Float = { d, place, get on() { return on }, shut(back) { if (!on) return; on = false; one = null; d.remove(); marked?.classList.remove('op'); const a = at(); a?.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', key, true); removeEventListener('resize', place); document.removeEventListener('scroll', moved, true); if (back) a?.focus({ preventScroll: true }) } }; place(); return one = me;
}
