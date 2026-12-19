/* EXEC-TERMINAL-REFINE R3 (the user 2026-12-15: "Kalau mouse hover ke satu broker, saya minta untuk broker tersebut
   di-highlight dan warna broker lainnya di-mute."): Broker inventory's spotlight, CHART_INTERACTIONS.md C16. Pointing at a
   broker, its chip in the legend, its row in the window's table or its line in the chart, draws its line thicker and fades
   the other brokers' lines (to 15 %) and chips and rows (to 40 %); leaving gives them all back. The pointed item only keeps
   its ink: no background, border, shadow or pill is added. The right panel's section and its window use it.

   The root (the section's body, the window's body) carries the broker in `data-spot`; the chips (`.rp-chip[data-b]`), rows
   (`tr[data-b]`) and lines (`path.inv-ln[data-b]`) of that broker take `.spot-on` (terminal.css `.inv-spot`). The chips are
   drawn again as the crosshair moves: `applySpot` after each drawing puts the marks back.

   EXEC-REFINE-17DEC RF11 (the user 2026-12-17: "buat pill bisa di klik shg lock highlight line for selected broker"; UD405
   "6 B": the right panel and its window only, the price chart's Broker Inventory box keeps its own): a click on a pill (a
   window's chip, row or line) locks the highlight; a second click on the only locked one releases it, Ctrl/Cmd + click adds
   or takes one off, Esc releases (after the window's own Esc steps, app/invWindow.ts). One lock for the panel and its window
   (this module). A key is a broker code, or a window line's "AK·F" / "AK·D" (data/invWindow.ts lineKey): the panel, whose
   lines are brokers, marks a broker any of whose keys is locked; a window line is marked by its own key or by its broker's
   bare code. Pointing still spotlights, on top of the lock, while the pointer stays (RF11's plan). */
import { onEveryDispose } from './life';

const ITEMS = '.rp-chip[data-b], tr[data-b], path.inv-ln[data-b]';
const POINTED = '.rp-chip[data-b], tr[data-b]';

/* ---- the lock (RF11) ---- */
const LOCK = new Set<string>();
const heard = new Set<() => void>();
let escHook: ((e: KeyboardEvent) => boolean) | null = null, escBound = false;
onEveryDispose(() => { LOCK.clear(); heard.clear(); escHook = null });
const tell = () => heard.forEach(f => f());
const codeOf = (k: string) => k.split('·')[0];
/** the keys locked now */
export const lockKeys = (): ReadonlySet<string> => LOCK;
/** a broker of the panel (a code) is locked: one of its keys is */
export const brokerLocked = (code: string) => { for (const k of LOCK) if (codeOf(k) === code) return true; return false };
/** a window line (its key) is locked: its own key, or its broker's bare code */
export const lineLocked = (key: string) => LOCK.has(key) || LOCK.has(codeOf(key));
/** a click on a key: alone, it becomes the only locked one (or, already the only one, it is released); with Ctrl/Cmd it is
    added or taken off */
export function lockToggle(key: string, add: boolean) {
  if (add) { if (LOCK.has(key)) LOCK.delete(key); else LOCK.add(key) }
  else { const only = LOCK.size === 1 && LOCK.has(key); LOCK.clear(); if (!only) LOCK.add(key) }
  tell();
}
/** EXEC-REFINE-17DEC RF38 (the user 2026-12-19: "ketika broker di klik, maka akan menambah broker inventory ... dan menghilightnya
    di panel kanan broker inventory"): a broker picked anywhere (Top brokers, Broker summary, a legend box, Inst vs Retail, the
    windows) becomes the one locked key; picked again it stays locked (a pick never releases, unlike a click on a chip) */
export function lockOnly(key: string) {
  if (LOCK.size === 1 && LOCK.has(key)) return;
  LOCK.clear(); LOCK.add(key); tell();
}
/** the lock set to exactly `keys` (the undo of a pick gives back the lock it replaced) */
export function lockSet(keys: Iterable<string>) {
  const next = new Set(keys);
  if (next.size === LOCK.size && [...next].every(k => LOCK.has(k))) return;
  LOCK.clear(); next.forEach(k => LOCK.add(k)); tell();
}
/** every lock released; false when there was none */
export function lockClear(): boolean { if (!LOCK.size) return false; LOCK.clear(); tell(); return true }
/** keys taken off a list let go of their lock (a line removed) */
export function lockKeep(alive: (k: string) => boolean) { let n = 0; for (const k of [...LOCK]) if (!alive(k)) { LOCK.delete(k); n++ } if (n) tell() }
/** run `fn` after every change of the lock; returns the way to stop */
export function onLock(fn: () => void): () => void { heard.add(fn); return () => heard.delete(fn) }
/** Esc: the window's own steps first (`hook` returns true when it used the key), then the lock. One listener per page
    (capture: before the page's other Esc handlers, e.g. the drawer's) */
export function setEscHook(hook: ((e: KeyboardEvent) => boolean) | null) { escHook = hook; bindLockEsc() }
/** the page's one Esc listener of the lock (the panel binds it; the window adds its steps with setEscHook) */
export function bindLockEsc() {
  if (escBound) return; escBound = true;
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const used = escHook?.(e) || (!typing(e) && lockClear());
    if (used) { e.preventDefault(); e.stopPropagation() }
  }, true);
}
const typing = (e: KeyboardEvent) => { const t = e.target as HTMLElement | null; return !!t && (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable) };

/** the broker spotlit in root, or none; written only when it changes (PAGE_PERFORMANCE.md rule 3) */
export function setSpot(root: HTMLElement, b: string | null) {
  if ((root.dataset.spot ?? null) === b) return;
  if (b === null) delete root.dataset.spot; else root.dataset.spot = b;
  applySpot(root);
}

/** the marks of root's spotlit broker and of the locked ones on its items (after the chips, rows or lines were drawn again) */
export function applySpot(root: HTMLElement) {
  const b = root.dataset.spot ?? null, any = b !== null || LOCK.size > 0;
  root.classList.toggle('inv-spot', any);
  root.querySelectorAll(ITEMS).forEach(e => {
    const code = e.getAttribute('data-b') || '', locked = LOCK.size > 0 && brokerLocked(code), on = any && (code === b || locked);
    if (e.classList.contains('spot-on') !== on) e.classList.toggle('spot-on', on);
    if (e.classList.contains('rp-chip') && e.classList.contains('lock') !== locked) e.classList.toggle('lock', locked);
  });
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

/** RF11: a click on a pill of root (not on its ×, A or Auto-pick) locks its broker's highlight; Ctrl/Cmd adds. Bound once;
    the marks follow every change of the lock */
export function lockByClick(root: HTMLElement & { __lock?: boolean }) {
  if (root.__lock) return; root.__lock = true;
  root.addEventListener('click', e => {
    const t = e.target as Element, chip = t.closest?.('.rp-chip[data-b]') as HTMLElement | null;
    if (!chip || !root.contains(chip) || t.closest('button')) return;
    lockToggle(chip.dataset.b!, e.ctrlKey || e.metaKey);
  });
  onLock(() => { if (root.isConnected) applySpot(root) });
}

/** the line nearest the pointer: of the lines' y at the hovered session (null where a line has none), the index of the one
    within `near` px of my, the nearest when several are (the first of the list on a tie); -1 when none is */
export function nearestLine(ys: readonly (number | null)[], my: number, near = 6): number {
  let best = -1, bd = near + 1e-9;
  ys.forEach((y, k) => { if (y === null || !Number.isFinite(y)) return; const d = Math.abs(y - my); if (d < bd) { bd = d; best = k } });
  return best;
}
