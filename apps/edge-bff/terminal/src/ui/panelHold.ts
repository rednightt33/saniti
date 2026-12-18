/* EXEC-REFINE-17DEC RF27 (UD484 B, the user 2026-12-18: "B", then "ini kondisi full screen benar, tapi termasuk juga kondisi
   full screen as a result double klik kiri mouse di chart"): the two states that give the chart the room, Full screen
   (ui/fullscreen.ts: Statistics, the right panel and the Flow Timeline) and a pane maximised by a double-click on the chart
   (app/indicators.ts setMax: the right panel), fold their panels through this one mechanism. The right rail stays in both, and
   its icon (or the drawer button, or the shell's Statistics button) opens a panel inside the state without leaving it; folding
   the panel gives the state back. Leaving the state opens again what was open before it and keeps open what the user opened
   meanwhile ("was or open now"); the panel's stored choice (ml.*.collapsed) keeps the value it had before the state while it
   lasts, and takes the user's opening when the state ends, so the screen and the next reload agree.
   Both states are kept across lives (ERRORS M679 ml.full, M754 ml.chart.max): a panel the user opened inside one is named in
   that state's own key (`mine`), so a timeframe switch or a reload in the state opens it again instead of folding it, and the
   state's leaving does not mistake it for one that was open before.
   The verified defects it replaces (ERRORS M962): ui/fullscreen.ts put the stored choices back as they were at its entry, so a
   panel opened from the rail in Full screen stayed open after leaving while its choice said folded (a reload folded it); the
   next life in Full screen read the rail's opening as "open before" and folded it, and leaving then opened a panel that had
   been folded before Full screen; the maximised pane hid the rail with the whole right column. */
import { store } from '../app/context';
import { onEveryDispose } from '../app/life';

export type PanelName = 'stats' | 'right' | 'flow';
/** a panel: its stored choice ('1' folded; written by its own buttons, read and put back here: literal keys, so the storage
    registry's scan reads them, apps/edge-bff/tests/test_storage_registry.py), whether it is folded, its fold and open */
interface Panel { get(): string | null; put(v: string | null): void; folded(): boolean; fold(): void; open(): void }
/** a held panel: open before the first state (`was`), its stored choice then (`stored`), opened by the user inside (`mine`),
    what it showed at the last look (`seen`), the states holding it (`by`) */
interface Hold { was: boolean; stored: string | null; mine: boolean; seen: boolean; by: Set<string> }

const byId = (id: string) => document.getElementById(id) as HTMLElement | null;
const ws = () => byId('workspace'), mainCol = () => document.querySelector('.main-col') as HTMLElement | null;
/* each panel's own buttons do the work (their renders, widths, the rail's marks and the shared time range follow), as
   Full screen always did; the Flow Timeline's one button toggles it */
const PANELS: Record<PanelName, Panel> = {
  stats:{ get:() => store.get('ml.stats.collapsed'), put:v => v === null ? store.remove('ml.stats.collapsed') : store.set('ml.stats.collapsed', v),
    folded:() => !!ws()?.classList.contains('left-collapsed'), fold:() => byId('statsCollapse')?.click(), open:() => byId('statsExpand')?.click() },
  right:{ get:() => store.get('ml.broker.collapsed'), put:v => v === null ? store.remove('ml.broker.collapsed') : store.set('ml.broker.collapsed', v),
    folded:() => !!ws()?.classList.contains('right-collapsed'), fold:() => byId('rpCollapse')?.click(), open:() => byId('rpExpand')?.click() },
  flow:{ get:() => store.get('ml.flow.collapsed'), put:v => v === null ? store.remove('ml.flow.collapsed') : store.set('ml.flow.collapsed', v),
    folded:() => !!mainCol()?.classList.contains('flow-collapsed'), fold:() => byId('flowCollapse')?.click(), open:() => byId('flowCollapse')?.click() }
};

let held = new Map<PanelName, Hold>();
const told = new Map<string, (mine: PanelName[]) => void>();       // each state's keeper of its `mine`
let watcher: MutationObserver | null = null;
onEveryDispose(() => { held = new Map(); told.clear(); watcher?.disconnect(); watcher = null });   // the panels went with the page

const keep = (n: PanelName, h: Hold) => { try { PANELS[n].put(h.stored) } catch { /* storage off */ } };
/** the panels the user opened inside state `by` */
export const mineOf = (by: string): PanelName[] => [...held].filter(([, h]) => h.by.has(by) && h.mine).map(([n]) => n);
const tell = () => told.forEach((fn, by) => fn(mineOf(by)));

/** What the user did with a held panel since the last look (the rail, the drawer, a panel's own button, the shell's Statistics
    button): its opening or folding is the user's; the stored choice goes back to its value before the state. Run by the
    page's class changes (a MutationObserver), and before a state ends. */
export function sync() {
  let changed = false;
  held.forEach((h, n) => {
    const open = !PANELS[n].folded(); if (open === h.seen) return;
    h.seen = open; h.mine = open; keep(n, h); changed = true;
  });
  if (changed) tell();
}

/** State `by` takes `names`: each open one is folded (the first state to take it notes what it was); `mine`, the panels the
    user had opened in this state before this life, open again; `onMine` keeps the state's `mine` (its stored key). */
export function hold(by: string, names: PanelName[], mine: PanelName[] = [], onMine?: (mine: PanelName[]) => void) {
  sync();
  for (const n of names) {
    const p = PANELS[n];
    let h = held.get(n);
    if (!h) { h = { was:!p.folded(), stored:p.get(), mine:false, seen:false, by:new Set() }; held.set(n, h); if (h.was) p.fold() }
    h.by.add(by);
    if (mine.includes(n)) { if (p.folded()) p.open(); h.mine = true }
    keep(n, h); h.seen = !p.folded();
  }
  if (onMine) told.set(by, onMine);
  tell();
  if (!watcher && typeof MutationObserver !== 'undefined') {
    watcher = new MutationObserver(sync);
    for (const el of [ws(), mainCol()]) if (el) watcher.observe(el, { attributes:true, attributeFilter:['class'] });
  }
}

/** State `by` ends: each panel no other state holds is open if it was open before or the user has it open now; its stored
    choice is its value before the state, or the user's opening */
export function letGo(by: string) {
  sync();
  told.delete(by);
  held.forEach((h, n) => {
    if (!h.by.delete(by) || h.by.size) return;
    held.delete(n);
    const p = PANELS[n], open = h.was || !p.folded();
    if (open && p.folded()) p.open();
    if (h.mine && !h.was) { try { p.put('0') } catch { /* storage off */ } } else keep(n, h);
  });
  if (!held.size) { watcher?.disconnect(); watcher = null }
}

/** `mine` written in a state's stored value and read back: the panels' letters after the value's own text */
const LETTER: Record<PanelName, string> = { stats:'s', right:'r', flow:'f' };
export const mineText = (mine: PanelName[]) => mine.map(n => LETTER[n]).sort().join('');
export const mineFrom = (text: string): PanelName[] => (Object.keys(LETTER) as PanelName[]).filter(n => text.includes(LETTER[n]));
