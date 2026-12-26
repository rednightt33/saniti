/* EXEC-LEADERBOARD, check C1207-D05 (and its mechanism elsewhere): a redraw that replaces the control holding the focus (the
   filter bar after a press, a card's controls, an expand window's controls and sector picks, a picker's list) puts the focus
   back on the same control drawn anew, found by the attributes that name it, so a keyboard user is never dropped to the
   page body (and out of an open window). */

/** the attributes that name a control (never a figure or a tooltip, which a redraw may change; `value` only a checkbox's) */
const NAMES = ['data-f', 'data-w', 'data-scope', 'data-ws', 'data-view', 'data-v', 'data-cust', 'data-q', 'data-sec', 'data-k', 'data-i', 'data-t', 'data-x', 'data-g', 'data-rm', 'value', 'id'];
const q = (v: string) => `"${v.replace(/["\\]/g, '\\$&')}"`;

/** a selector for `el` within `root`: its tag and naming attributes, after those of its ancestors below `root` */
export function focusKey(el: Element, root: Element): string {
  const parts: string[] = [];
  for (let e: Element | null = el; e && e !== root; e = e.parentElement) {
    const a = NAMES.filter(n => e!.hasAttribute(n) && (n !== 'value' || (e as HTMLInputElement).type === 'checkbox')).map(n => `[${n}=${q(e!.getAttribute(n) as string)}]`).join('');
    if (e === el) parts.unshift(e.tagName.toLowerCase() + a); else if (a) parts.unshift(a);
  }
  return parts.join(' ');
}

/** runs `draw` (which may replace what `root` holds); when it replaced the focused control, the focus goes to the control
    drawn in its place, or to `fallback` when there is none (or it is disabled) */
export function keepFocus(root: HTMLElement, draw: () => void, fallback?: () => HTMLElement | null | undefined) {
  const a = document.activeElement as HTMLElement | null;
  const key = a && a !== root && root.contains(a) ? focusKey(a, root) : null;
  draw();
  if (!key || (a as HTMLElement).isConnected) return;
  let n: HTMLElement | null = null;
  try { n = root.querySelector<HTMLElement>(key) } catch { /* a name the selector cannot hold: the fallback */ }
  if (!n || (n as HTMLButtonElement).disabled) n = fallback?.() ?? null;
  n?.focus({ preventScroll: true });
}
