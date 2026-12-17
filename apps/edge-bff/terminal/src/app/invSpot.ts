/* EXEC-TERMINAL-REFINE R3 (the user 2026-12-15: "Kalau mouse hover ke satu broker, saya minta untuk broker tersebut
   di-highlight dan warna broker lainnya di-mute."): Broker inventory's spotlight, CHART_INTERACTIONS.md C16. Pointing at a
   broker, its chip in the legend, its row in the window's table or its line in the chart, draws its line thicker and fades
   the other brokers' lines (to 15 %) and chips and rows (to 40 %); leaving gives them all back. The pointed item only keeps
   its ink: no background, border, shadow or pill is added. The right panel's section and its window use it.

   The root (the section's body, the window's body) carries the broker in `data-spot`; the chips (`.rp-chip[data-b]`), rows
   (`tr[data-b]`) and lines (`path.inv-ln[data-b]`) of that broker take `.spot-on` (terminal.css `.inv-spot`). The chips are
   drawn again as the crosshair moves: `applySpot` after each drawing puts the marks back. */
const ITEMS = '.rp-chip[data-b], tr[data-b], path.inv-ln[data-b]';
const POINTED = '.rp-chip[data-b], tr[data-b]';

/** the broker spotlit in root, or none; written only when it changes (PAGE_PERFORMANCE.md rule 3) */
export function setSpot(root: HTMLElement, b: string | null) {
  if ((root.dataset.spot ?? null) === b) return;
  if (b === null) delete root.dataset.spot; else root.dataset.spot = b;
  applySpot(root);
}

/** the marks of root's spotlit broker on its items (after the chips, rows or lines were drawn again) */
export function applySpot(root: HTMLElement) {
  const b = root.dataset.spot ?? null;
  root.classList.toggle('inv-spot', b !== null);
  root.querySelectorAll(ITEMS).forEach(e => { const on = b !== null && e.getAttribute('data-b') === b; if (e.classList.contains('spot-on') !== on) e.classList.toggle('spot-on', on) });
}

/** pointing at a chip or a row of root spotlights its broker (a mouse or a pen; a finger has no hover); bound once */
export function spotByPointer(root: HTMLElement & { __spot?: boolean }) {
  if (root.__spot) return; root.__spot = true;
  root.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const t = (e.target as Element).closest?.(POINTED) as HTMLElement | null;
    if (t && root.contains(t)) setSpot(root, t.dataset.b!);
  });
  root.addEventListener('pointerout', e => {
    const t = (e.target as Element).closest?.(POINTED); if (!t) return;
    const to = (e.relatedTarget as Element | null)?.closest?.(POINTED);
    if (to && root.contains(to)) return;                 // to another chip or row: its own pointerover follows
    setSpot(root, null);
  });
}

/** the line nearest the pointer: of the lines' y at the hovered session (null where a line has none), the index of the one
    within `near` px of my, the nearest when several are (the first of the list on a tie); -1 when none is */
export function nearestLine(ys: readonly (number | null)[], my: number, near = 6): number {
  let best = -1, bd = near + 1e-9;
  ys.forEach((y, k) => { if (y === null || !Number.isFinite(y)) return; const d = Math.abs(y - my); if (d < bd) { bd = d; best = k } });
  return best;
}
