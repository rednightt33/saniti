/* The sentence of what a condition looks for (say.ts), in a balloon at the field in use (UD949, pilihan E of 2026-12-27): under the field the mouse is on, else the one the keyboard or a finger is in, and it follows what is typed.
   It takes no click and covers no field in use; Escape puts it away until another field is used. */
const FIELD = 'select[data-c],input[data-c],.brb', EDGE = 8;
let box: HTMLElement | null = null, said: HTMLElement, say: (el: HTMLElement) => string = () => '', over: HTMLElement | null = null, at: HTMLElement | null = null, off: Element | null = null;
const field = (t: EventTarget | null) => t instanceof Element ? t.closest<HTMLElement>(FIELD) : null;
/** closes it; true when it was open (Escape then closes nothing else) */
export function hideSay(): boolean { if (!at) return false; off = at; away(); return true }
function away(): void { at?.removeAttribute('aria-describedby'); at = null; box!.hidden = true }
/** the field in use, its sentence as it is now, at the place it has now */
function sayNow(): void {
  if (!box) return; if (!over?.isConnected) over = null; const el = over ?? field(document.activeElement), html = el && el !== off ? say(el) : ''; if (el !== off) off = null;
  if (!el || !html) return void (at && away()); if (at !== el) { at?.removeAttribute('aria-describedby'); at = el; el.setAttribute('aria-describedby', box.id) }
  if (said.innerHTML !== html) said.innerHTML = html; box.hidden = false; const r = el.getBoundingClientRect(), v = visualViewport, W = document.documentElement.clientWidth, H = v ? v.offsetTop + v.height : innerHeight, seen = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (r.bottom < 0 || r.top > H || seen && !el.contains(seen) && !seen.contains(el)) return void (box.hidden = true);   // scrolled under its list's edge, or a menu stands over it
  const w = box.offsetWidth, h = box.offsetHeight, x = Math.max(EDGE, Math.min(W - w - EDGE, r.left + r.width / 2 - w / 2)), up = r.bottom + 9 + h > H - EDGE && r.top > h + 9 + EDGE;
  box.style.left = Math.round(x) + 'px'; box.style.top = Math.round(up ? r.top - h - 9 : r.bottom + 9) + 'px'; box.style.setProperty('--at', Math.round(Math.max(14, Math.min(w - 14, r.left + r.width / 2 - x))) + 'px'); box.classList.toggle('up', up);
}
export function sayTips(of: (el: HTMLElement) => string): void {
  say = of; box = Object.assign(document.createElement('div'), { className: 'saytip', id: 'saytip', hidden: true }); box.setAttribute('role', 'tooltip'); said = document.createElement('span'); box.append(said); document.body.append(box);
  document.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const f = field(e.target); if (f !== over) { over = f; sayNow() } }); document.addEventListener('focusin', sayNow); for (const e of ['focusout', 'input', 'change', 'click']) document.addEventListener(e, () => setTimeout(sayNow));   // after what the page does with it
  let due = 0; const soon = () => { if (!due && at) due = requestAnimationFrame(() => { due = 0; sayNow() }) }; document.addEventListener('scroll', soon, true); window.addEventListener('resize', soon);
}
