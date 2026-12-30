/* EXEC-INDICATOR-BOARD stage 3: the small parts the tab's menus and windows share, on the page's own classes (.dr-menu.ctx, .dialog, .seg, .toast) */
import { esc } from '../tables.ts';

export const icon = (n: string, cls = 'ic-sm') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
/** a choice of a few: [value, words, what it is in full] */
export const choice = (act: string, now: unknown, L: readonly (readonly [string | number, string | number, string?])[], label = '') => `<span class="seg sm" role="group"${label ? ` aria-label="${esc(label)}"` : ''}>${L.map(([v, w, full]) => `<button type="button" data-a="${esc(`${act}|${v}`)}" aria-pressed="${String(now) === String(v)}"${full ? ` title="${esc(full)}" aria-label="${esc(full)}"` : ''}>${esc(String(w))}</button>`).join('')}</span>`;
export const item = (act: string, words: string, more: string | boolean = '') => `<button class="dr-mi" type="button" role="menuitem" data-a="${esc(act)}">${esc(words)}${more === true ? icon('check') : more ? `<span class="v">${esc(more)}</span>` : ''}</button>`;
export const option = (v: string, words: string, on = false) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(words)}</option>`;

/** the right-click menu. `act` says whether the menu stays, drawn again with what changed */
export function makeMenu(signal: AbortSignal) {
  const el = document.createElement('div'); el.className = 'dr-menu ctx ind-menu'; el.setAttribute('role', 'menu'); el.tabIndex = -1; el.hidden = true; document.body.append(el); let back: HTMLElement | null = null;
  const close = () => { if (el.hidden) return; el.hidden = true; if (back?.isConnected) back.focus({ preventScroll: true }) };
  function open(x: number, y: number, body: () => string, act: (a: string[]) => boolean | void) {
    back = document.activeElement as HTMLElement; el.innerHTML = body(); el.hidden = false; const put = () => { const w = el.offsetWidth, h = el.offsetHeight; el.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, x))}px`; el.style.top = `${y + h + 8 <= innerHeight ? y : Math.max(8, innerHeight - h - 8)}px` }; put();
    el.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a!; if (act(a.split('|'))) { el.innerHTML = body(); put(); el.querySelector<HTMLElement>(`[data-a="${CSS.escape(a)}"]`)?.focus() } else close() }; el.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
  document.addEventListener('pointerdown', e => { if (!el.contains(e.target as Node)) close() }, { capture: true, signal }); document.addEventListener('wheel', e => { if (!el.contains(e.target as Node)) close() }, { capture: true, passive: true, signal }); window.addEventListener('blur', close, { signal }); window.addEventListener('resize', close, { signal });
  el.addEventListener('keydown', e => { const B = [...el.querySelectorAll<HTMLElement>('button')], d = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[e.key]; if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); close() } else if (d) { e.preventDefault(); B[(B.indexOf(document.activeElement as HTMLElement) + d + B.length) % B.length]?.focus() } });
  el.addEventListener('contextmenu', e => e.preventDefault()); return { open, close, el };
}

/** a finger held still opens what a right-click opens, after as long as on Pattern Scan's chart (pattern_scan/src/chart.ts HOLD_MS), and lifting it then presses nothing. An iPhone says no
    `contextmenu`; a phone that says it itself is let go first */
export function held(el: HTMLElement, open: (at: HTMLElement, x: number, y: number) => void): void {
  let turn = 0, from: { x: number; y: number } | null = null, done = false; const off = () => { clearTimeout(turn); from = null };
  el.addEventListener('pointerdown', e => { off(); done = false; if (e.pointerType !== 'touch' || !e.isPrimary) return; const at = e.target as HTMLElement, { clientX: x, clientY: y } = e; from = { x, y }; turn = window.setTimeout(() => { from = null; done = true; open(at, x, y) }, 550) });
  el.addEventListener('pointermove', e => { if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 8) off() }); for (const k of ['pointerup', 'pointercancel', 'contextmenu'] as const) el.addEventListener(k, off, true);
  el.addEventListener('click', e => { if (done) { done = false; e.preventDefault(); e.stopImmediatePropagation() } }, true);
}

/** a window over the page; its focus stays inside, and goes back where it came from. `closed` is told once */
export function openWindow(m: HTMLElement, cls: string, label: string, html: string, back: () => HTMLElement | null) {
  m.innerHTML = `<div class="backdrop"><div class="dialog ${cls}" role="dialog" tabindex="-1" aria-modal="true" aria-label="${esc(label)}">${html}</div></div>`; const off = new AbortController(), box = m.querySelector<HTMLElement>('.dialog')!; let down: EventTarget | null = null;
  const close = () => { if (off.signal.aborted) return; off.abort(); m.innerHTML = ''; back()?.focus({ preventScroll: true }) }, on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void) => m.addEventListener(k, f, { signal: off.signal });
  on('pointerdown', e => { down = e.target }); on('click', e => { const t = e.target as HTMLElement; if (t.classList.contains('backdrop') && down === t || t.closest('[data-x]')) close() });        // a press that began inside and ended outside closes nothing
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(); return } if (e.key !== 'Tab') return; const f = [...m.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary')].filter(x => x.offsetParent), a = document.activeElement as HTMLElement, i = f.indexOf(a); if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0]?.focus() } }, { signal: off.signal });
  return { box, close, on };
}
