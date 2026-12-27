/* The right-click menu of an indicator's floating box (UD658: Loaders' groups): the chart's own menu (.dr-menu), over the page. */
import { onEveryDispose } from '../app/life';
export interface BoxMenuItem { icon: string; text: string; keys?: string; on?: boolean; run: () => void }
let el: HTMLElement | null = null;
onEveryDispose(() => { el = null });                    // the menu and its listeners went with the page (app/life.ts; ERRORS M1193)
export const boxMenuOpen = () => !!el && !el.hidden;
export function closeBoxMenu() { if (el) el.hidden = true }
export function openBoxMenu(x: number, y: number, items: (BoxMenuItem | null)[]) {
  if (!el) {
    el = document.createElement('div'); el.className = 'dr-menu ind-menu box-menu'; el.tabIndex = -1; el.setAttribute('role', 'menu'); el.setAttribute('aria-label', 'Broker actions'); document.body.appendChild(el);
    document.addEventListener('pointerdown', e => { if (boxMenuOpen() && !el!.contains(e.target as Node)) closeBoxMenu() }, true);
    addEventListener('blur', closeBoxMenu); addEventListener('resize', closeBoxMenu);
    /* Esc closes the menu only: the selection it was opened on stays (indicators.ts clears that on the next Esc) */
    addEventListener('keydown', e => { if (!boxMenuOpen()) return; const list = [...el!.querySelectorAll<HTMLElement>('.dr-mi:not([disabled])')], k = list.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'Escape') { e.stopImmediatePropagation(); closeBoxMenu() }
      else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) { e.preventDefault(); list[(k + (e.key === 'ArrowDown' ? 1 : list.length - (k < 0 ? 0 : 1))) % list.length].focus() } }, true);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  el.replaceChildren(...items.map(q => { if (!q) return Object.assign(document.createElement('i'), { className:'dr-msep' });
    const b = document.createElement('button'); b.type = 'button'; b.className = 'dr-mi'; b.setAttribute('role', 'menuitem'); b.disabled = q.on === false; b.innerHTML = q.icon;
    const s = document.createElement('span'); s.textContent = q.text; b.appendChild(s); if (q.keys) { const k = document.createElement('kbd'); k.textContent = q.keys; b.appendChild(k) }
    b.onclick = () => { closeBoxMenu(); q.run() }; return b }));
  el.hidden = false;
  el.style.left = Math.max(8, Math.min(x, innerWidth - el.offsetWidth - 8)) + 'px'; el.style.top = Math.max(8, Math.min(y, innerHeight - el.offsetHeight - 8)) + 'px';
  el.focus({ preventScroll:true });
}
