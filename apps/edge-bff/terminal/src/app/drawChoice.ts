/* The drawings chosen together on several surfaces (the price chart, the indicators' panes, each Flow Timeline: every one has
   its own manager of the drawing library) act as one choice (EXEC-REFINE-23DEC D13, CHART_INTERACTIONS C15; ERRORS M1021):
   a press on empty space, or on a drawing outside the choice, lets go of all of it; a drag of one moves them all; the trash,
   the menus and Delete remove all of it, and one Undo brings it back. The library knows only its own surface. */

/** what this file uses of the library's manager (lightweight-charts-drawing 0.6.2, pinned) */
export interface DrawManager {
  chart: any; coords: any;
  tool(): string | null; selection(): string[]; select(ids: string[]): void; get(id: string): any; remove(id: string): void; clear(): void; drawings(): any[];
  shown(d: any): boolean; paneSize(): { w: number; h: number }; panePoint(e: { clientX: number; clientY: number }): { x: number; y: number };
  hitTopmost(pt: { x: number; y: number }): { drawing: any; mode: { hit: string } } | null;
  gesture: any; dragMove(pt: { x: number; y: number }): void; endGesture(): void;
}

/** the chosen drawings that may be removed, per manager */
export const chosenOf = (ms: readonly DrawManager[]) => ms.flatMap(m => m.selection().map(id => ({ m, id, d:m.get(id) }))).filter(c => c.d);

/** remove what is chosen, wherever it is; nothing chosen: every drawing given */
export function removeChosen(ms: readonly DrawManager[]) {
  const c = chosenOf(ms);
  if(c.length) c.forEach(x => x.m.remove(x.id)); else ms.forEach(m => m.clear());
}

/** a history that takes the steps of one gesture (each surface settles its own, in the same turn of the event loop) as one */
export function oneStep<E extends { undo(): void; redo(): void }>(hist: { push(e: E): void }, later: (fn: () => void) => void = fn => { setTimeout(fn, 0) }) {
  let held: E[] = [];
  return { push(e: E) {
    held.push(e); if(held.length > 1) return;
    later(() => { const all = held; held = [];
      hist.push(all.length === 1 ? all[0] : { undo:() => [...all].reverse().forEach(x => x.undo()), redo:() => all.forEach(x => x.redo()) } as E) });
  } };
}

/** the press on `el` (the surface of one or more managers): lets go of the other surfaces' choice, or takes them along with a drag */
export function choiceOnPress(el: HTMLElement, all: () => DrawManager[], own: () => DrawManager[]) {
  const down = (e: PointerEvent) => {
    if(e.button !== 0 || e.ctrlKey || e.metaKey) return;
    const ms = all(), chosen = ms.filter(m => m.selection().length); if(!chosen.length || ms.some(m => m.tool())) return;
    let at: DrawManager | null = null, hit: ReturnType<DrawManager['hitTopmost']> = null;
    for(const m of own()) { hit = m.hitTopmost(m.panePoint(e)); if(hit) { at = m; break } }
    if(!hit || !at!.selection().includes(hit.drawing.id)) { chosen.forEach(m => { if(m !== at) m.select([]) }); return }   // the pressed drawing's own surface is the library's
    const others = chosen.filter(m => m !== at); if(!others.length) return;
    const x0 = e.clientX, y0 = e.clientY, body = hit.mode.hit === 'body' && !hit.drawing.locked;
    let moved = false, moving: { m: DrawManager }[] = [];
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if(!moved) { if(Math.hypot(dx, dy) < 3) return; moved = true;     // the library's own drag threshold
        if(body) moving = others.map(m => {
          const pane = m.paneSize(), group = m.selection().map(id => m.get(id)).filter(d => d && !d.locked && m.shown(d)).map(d => {
            const pts = d.anchored ? [{ x:d.anchored.x * pane.w, y:d.anchored.y * pane.h }] : d.points.map((q: any) => { const x = m.coords.timeToX(q.time), y = m.coords.priceToY(q.price); return x == null || y == null ? null : { x, y } });
            return pts.every((q: any) => q) ? { start:d, startScreen:pts } : null }).filter(Boolean) as any[];
          if(!group.length) return null;
          m.gesture = { id:group[0].start.id, start:group[0].start, startCursor:{ x:0, y:0 }, startScreen:group[0].startScreen, mode:{ hit:'body' }, active:true, group, pane, canDrag:true };
          return { m } }).filter(Boolean) as { m: DrawManager }[] }
      moving.forEach(({ m }) => m.dragMove({ x:dx, y:dy }));
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      moving.forEach(({ m }) => m.endGesture());
      if(!moved) others.forEach(m => m.select([]));                     // a click on one of them keeps that one, as the library does on its own surface
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  };
  el.addEventListener('pointerdown', down, true);
  return () => el.removeEventListener('pointerdown', down, true);
}

/** how far a finger may tap from a drawing: rings of px around the point, on top of the library's own 6 (a line is then 40 px wide to a tap) */
export const TAP_RINGS = [7, 14];
const STILL = 10, SHORT_MS = 400;

/** the drawing at the point, else the nearest a ring reaches */
export function nearest(m: Pick<DrawManager, 'hitTopmost'>, p: { x: number; y: number }) {
  for(const r of [0, ...TAP_RINGS]) for(let k = 0; k < (r ? 8 : 1); k++) {
    const h = m.hitTopmost({ x:p.x + r * Math.cos(k * Math.PI / 4), y:p.y + r * Math.sin(k * Math.PI / 4) }); if(h) return h;
  }
  return null;
}

/** a finger's tap beside a drawing chooses it: the library takes a press within 6 px, too little for a finger. The tap only, not the press: a
    press takes the chart's pan, so a finger that moves the chart from beside a line still moves it */
export function tapNear(el: HTMLElement, all: () => DrawManager[], own: () => DrawManager[], on: () => boolean) {
  let at: { x: number; y: number; t: number; id: number } | null = null;
  el.addEventListener('pointerdown', e => { at = e.pointerType === 'touch' && e.isPrimary && on() && !all().some(m => m.tool()) ? { x:e.clientX, y:e.clientY, t:e.timeStamp, id:e.pointerId } : null }, true);
  el.addEventListener('pointerup', e => {
    const p = at; at = null;
    if(!p || e.pointerId !== p.id || e.timeStamp - p.t > SHORT_MS || Math.hypot(e.clientX - p.x, e.clientY - p.y) > STILL || all().some(m => m.selection().length)) return;
    for(const m of own()) { const h = nearest(m, m.panePoint(e)); if(h) { m.select([h.drawing.id]); return } }
  }, true);
}
