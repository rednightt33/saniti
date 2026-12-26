/* How a price of EDGE's tabs changes (UD720, the user 2026-12-26, after ten ways shown side by side on one page: "Nomor 8"): only the
   digits that changed roll one step, up when the price rises and down when it falls, in the direction's colour for a moment; the
   digits that did not change stand still. The text is the real price at once: a digit never shows a price that did not trade. The
   box never moves: one cell a character, all digits of one width. Only transform, opacity and the colour of the cells that changed;
   nothing runs between two changes. CSS: .ws-px in static/index.html. */
export const ROLL_MS = 320, TONE_MS = 900;
const STAGGER_MS = 22, STAGGER_MOST = 66, LEAST_MS = 140;
const EASE = 'cubic-bezier(.22,1,.36,1)';

/** which characters of `to` differ from `from` in the same place, or null when the texts are not of one length (99,999 → 100,000) */
export function changedAt(from: string, to: string): number[] | null {
  return from.length === to.length ? [...to].flatMap((ch, i) => ch === from[i] ? [] : [i]) : null;
}
/** a roll ends before the next change is due: 4/5 of the time since the last one, within LEAST_MS and ROLL_MS */
export const rollMs = (sinceMs: number) => Math.round(Math.min(ROLL_MS, Math.max(LEAST_MS, sinceMs * .8)));

const last = new WeakMap<Element, number>();
/** the characters of a price as cells (its markup, for the strip's own drawing) */
export const priceCells = (text: string) => [...text].map(ch => `<span class="ws-c"><span>${ch}</span></span>`).join('');

/** `px` (drawn by priceCells) takes `to`. `still`: no motion (nobody sees it, or the viewer asked for reduced motion) */
export function rollPrice(px: HTMLElement, to: string, up: boolean, still: boolean, now = performance.now()) {
  for (const c of px.children) settle(c);
  const was = px.textContent || '';                          // the old digit on its way out is CSS content (data-was), never text
  if (was === to) return;
  const at = changedAt(was, to), ms = rollMs(now - (last.get(px) ?? -Infinity));
  last.set(px, now); px.setAttribute('aria-label', to);     // read as one figure, not as its cells
  if (at === null) px.innerHTML = priceCells(to);
  const cells = [...px.children] as HTMLElement[], css = getComputedStyle(px), tone = css.getPropertyValue(up ? '--green' : '--red').trim(), ink = css.color;
  (at ?? cells.map((_, i) => i)).forEach((i, k) => {
    const cell = cells[i], ch = cell.firstElementChild as HTMLElement;
    ch.textContent = to[i];
    if (still || typeof ch.animate !== 'function') return;
    ch.animate([{ color:tone }, { color:tone, offset:.4 }, { color:ink }], { duration:TONE_MS, easing:'ease-out' });
    if (at === null) return;
    const old = document.createElement('span'), y = up ? 100 : -100, time = { duration:ms, delay:Math.min(k * STAGGER_MS, STAGGER_MOST), easing:EASE };
    old.className = 'ws-was'; old.setAttribute('aria-hidden', 'true'); old.dataset.was = was[i];
    cell.classList.add('ws-roll'); cell.append(old);
    old.animate([{ transform:'none', opacity:1 }, { transform:`translateY(${-y}%)`, opacity:0 }], { ...time, fill:'both' });
    ch.animate([{ transform:`translateY(${y}%)`, opacity:.2 }, { transform:'none', opacity:1 }], { ...time, fill:'backwards' })
      .finished.then(() => { if (old.isConnected) { old.remove(); cell.classList.remove('ws-roll') } }, () => {});
  });
}
/** a cell at rest: what was still on its way ends where it was going */
function settle(cell: Element) {
  const old = cell.querySelector('.ws-was'); if (old) { old.remove(); cell.classList.remove('ws-roll') }
  for (const a of (cell.firstElementChild as HTMLElement | null)?.getAnimations?.() || []) a.cancel();
}
