/* EXEC-TERMINAL-POPOUT W1 (user 2026-10-27: "Jendela di dalam halaman terminal"): a window that floats over the
   terminal page. It moves by its title bar, resizes from its corner, comes to the front when pressed, and stays
   inside the page. Pinned, it can be neither moved nor resized and stays above the others. Its place, size and pin
   are remembered per window (`ml.win.<id>`). */
import { store } from '../app/context';
import { onEveryDispose } from '../app/life';
import { markFloating } from './aside';

export interface WinTool { act: string; label: string; icon: string }
export interface WinOptions {
  id: string; title: string;
  w: number; h: number; x: number; y: number;           // the first place and size (a remembered one wins)
  minW?: number; minH?: number;
  tools?: WinTool[];                                    // extra title-bar buttons, before pin, dock and close
  onTool?: (act: string, btn: HTMLElement) => void;
  onDock?: () => void;                                  // "Back to panel"
  onClose?: () => void;                                 // after the window is gone (closed or docked)
  onResize?: () => void;                                // after its size changed
  /** EXEC-REFINE-23DEC D22 (UD526, the user 2026-12-23: the Broker inventory window "full screen"): each opening fills the whole
      Terminal, whatever place was kept, and follows the browser's size, until the user moves or resizes it */
  fill?: boolean;
  /** UD442 B (the user 2026-12-18, "B"; the 1:1 check with the final mockup,
      verification/broker_inventory_window/EDGE_mockup_broker_inventory_window_final.html): the head's buttons.
      'terminal' (the default, every window but one): pin, "Back to panel" (with onDock) and close.
      'popin' (the Broker inventory window, as its mockup): "Pop in" (the dock: the window goes back into the right panel,
      the mockup's ⤢ drawn as the design system's expand icon) and Close, both 16 px with a 1.6 stroke; no pin, so the
      window is never pinned (a pin kept from before included: nothing could take it off) */
  head?: 'terminal' | 'popin';
}
export interface Win { el: HTMLElement; body: HTMLElement; setSub(html: string): void; close(): void; front(): void }

const BASE_Z = 50, PIN_Z = 59, KEEP = 48;               // KEEP: px of the title bar that stays inside the page
const open = new Map<string, Win>();
let order: string[] = [];                               // back to front
/* EXEC-TERMINAL-REFINE R6 (UD278 B, the user 2026-12-15: "Halaman di belakang jendela diredupkan sedikit (hanya tampilan;
   chart di belakang tetap bisa dipakai)"): while a window is open the page behind it is dimmed a little, so the white window
   stands apart from the white chart. Look only: the layer takes no pointer (the chart, the right panel and the toolbar
   behind stay usable, a click on them does not close a window) and no focus. One layer under every open window, whatever
   their number, pinned ones included: the windows themselves are never dimmed, the one in front or not, and the dim does not
   darken with more windows; it goes with the last window closed (or docked). The page's own layers above the windows (menus,
   tooltips, dialogs, the phone's panel drawer) stay above it; a drawer that is open when a window opens makes way for it (app/broker.ts,
   told by `fwopen` and `fwclose`: on a phone the window it opened lay under it, unseen). */
let dim: HTMLElement | null = null;
const dimPage = (on: boolean) => {
  if (on && !dim) { dim = document.createElement('div'); dim.className = 'fw-dim'; dim.setAttribute('aria-hidden', 'true'); markFloating(dim); document.body.appendChild(dim) }
  else if (!on && dim) { dim.remove(); dim = null }
};
onEveryDispose(() => { open.clear(); order = []; dim = null });     // EXEC-TERMINAL-SESSION-TOGGLE: the windows (and the dim) went with the page

const ICON = {
  pin:'<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2.5h4M7 2.5v4L4.5 9h7L9 6.5v-4M8 9v4.5"/></svg>',
  dock:'<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l8 8M12 6.5V12H6.5"/></svg>',
  close:'<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  /* UD442 B: the 'popin' head's two, in the design system's icon style (16 px, stroke 1.6; its sprite's #i-expand and #i-x,
     .claude/skills/edge-design-system/assets/icons.svg): the ⤢ of the mockup's "Pop in", the ✕ of its "Close" */
  popin:'<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5L9 7M2.5 13.5L7 9"/></svg>',
  close16:'<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>'
};

const restack = () => order.forEach((id, k) => {
  const w = open.get(id)!; w.el.style.zIndex = String(w.el.classList.contains('pinned') ? PIN_Z : BASE_Z + Math.min(k, 8));
});

const told = (what: 'fwopen' | 'fwclose') => { document.dispatchEvent(new Event(what)) };
export const isWinOpen = (id: string) => open.has(id);
export const getWin = (id: string) => open.get(id) || null;

/** the box kept inside the page: no larger than the page, the title bar reachable */
export function clampBox(b: { x: number; y: number; w: number; h: number }, vw: number, vh: number, minW = 320, minH = 200) {
  const w = Math.max(Math.min(minW, vw), Math.min(b.w, vw)), h = Math.max(Math.min(minH, vh), Math.min(b.h, vh));
  const x = Math.max(KEEP - w, Math.min(vw - KEEP, b.x)), y = Math.max(0, Math.min(vh - 32, b.y));
  return { x:Math.round(x), y:Math.round(y), w:Math.round(w), h:Math.round(h) };
}

/** the buttons of a window's head, in their order: the window's own tools, then pin, dock and close ('terminal'), or (UD442 B,
    'popin') Pop in and Close only */
export function headButtons(o: Pick<WinOptions, 'title' | 'tools' | 'onDock' | 'head'>): string {
  const tools = (o.tools || []).map(t => `<button type="button" class="fw-btn" data-tool="${t.act}" title="${t.label}" aria-label="${t.label}">${t.icon}</button>`).join('');
  const popin = o.head === 'popin';
  const dock = !o.onDock ? '' : popin ? `<button type="button" class="fw-btn" data-act="dock" title="Pop in" aria-label="Pop in ${o.title} to the right panel">${ICON.popin}</button>`
    : `<button type="button" class="fw-btn" data-act="dock" title="Back to panel" aria-label="Back to panel">${ICON.dock}</button>`;
  return `${tools}
      ${popin ? '' : `<button type="button" class="fw-btn" data-act="pin" aria-pressed="false">${ICON.pin}</button>`}
      ${dock}
      <button type="button" class="fw-btn" data-act="close" title="Close" aria-label="Close ${o.title} window">${popin ? ICON.close16 : ICON.close}</button>`;
}

export function openWin(o: WinOptions): Win {
  const had = open.get(o.id);
  if (had) { had.front(); told('fwopen'); return had }
  const minW = o.minW ?? 360, minH = o.minH ?? 240;
  let saved: any = {};
  try { saved = JSON.parse(store.get('ml.win.' + o.id) || '{}') || {} } catch { /* a broken entry is the first place */ }
  let fill = !!o.fill;
  let box = fill ? { x:0, y:0, w:innerWidth, h:innerHeight } : clampBox({ x:saved.x ?? o.x, y:saved.y ?? o.y, w:saved.w ?? o.w, h:saved.h ?? o.h }, innerWidth, innerHeight, minW, minH);
  const el = document.createElement('section');
  el.className = 'fw'; el.dataset.win = o.id; el.setAttribute('role', 'region'); el.setAttribute('aria-label', o.title + ' window');
  markFloating(el);                                                 // RF35 (ui/aside.ts): a pick on the chart steps it aside
  el.innerHTML = `<header class="fw-head"><strong>${o.title}</strong><span class="fw-sub"></span><span class="fw-tools">${headButtons(o)}</span></header>
    <div class="fw-body"></div><div class="fw-grip" aria-hidden="true"></div>`;
  dimPage(true);                                                    // R6: under the window (its z-index is below every window's)
  document.body.appendChild(el);
  const head = el.querySelector('.fw-head') as HTMLElement, body = el.querySelector('.fw-body') as HTMLElement;
  const pinBtn = el.querySelector('[data-act=pin]') as HTMLElement | null;    // none on a 'popin' head
  const place = () => { el.classList.toggle('fw-fill', fill); el.style.left = box.x + 'px'; el.style.top = box.y + 'px'; el.style.width = box.w + 'px'; el.style.height = box.h + 'px' };
  const save = () => store.set('ml.win.' + o.id, JSON.stringify({ ...box, pin:el.classList.contains('pinned') }));
  const setPin = (p: boolean) => {
    p = p && !!pinBtn;                                                // a window without the pin is never pinned
    el.classList.toggle('pinned', p);
    if (pinBtn) { pinBtn.setAttribute('aria-pressed', String(p));
      const t = p ? 'Unpin (move and resize again)' : 'Pin (keep in place, on top)'; pinBtn.title = t; pinBtn.setAttribute('aria-label', t) }
    restack();
  };
  const front = () => { order = [...order.filter(x => x !== o.id), o.id]; restack() };
  let gone = false;
  const close = () => {
    if (gone) return; gone = true;
    el.remove(); open.delete(o.id); order = order.filter(x => x !== o.id); removeEventListener('resize', onViewport); ro.disconnect();
    if (!open.size) dimPage(false);                                  // R6: the last window took the dim with it
    o.onClose?.(); told('fwclose');
  };
  /* ERRORS M1410 (B4-F15): a window that stood whole in the page stays whole when the page gets narrower or lower (its right edge and
     its close cross ran past the screen); one the user pushed past an edge keeps its place */
  let vw = innerWidth, vh = innerHeight;
  const onViewport = () => { const inX = box.x >= 0 && box.x + box.w <= vw, inY = box.y + box.h <= vh; vw = innerWidth; vh = innerHeight;
    box = fill ? { x:0, y:0, w:innerWidth, h:innerHeight } : clampBox(box, innerWidth, innerHeight, minW, minH);
    if (!fill) box = { ...box, ...(inX ? { x:Math.max(0, Math.min(box.x, vw - box.w)) } : {}), ...(inY ? { y:Math.max(0, Math.min(box.y, vh - box.h)) } : {}) };
    place() };
  // the page reports a size change once the window has settled (a drag of the grip, a page resize)
  let lastW = 0, lastH = 0;
  const ro = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (w !== lastW || h !== lastH) { lastW = w; lastH = h; o.onResize?.() } });

  el.addEventListener('pointerdown', front, true);
  /* drag (title bar) and resize (corner): listened on the document, so a fast pointer that leaves the window keeps it */
  const track = (e: PointerEvent, kind: 'move' | 'size') => {
    if (e.button !== 0 || el.classList.contains('pinned')) return;
    if (kind === 'move' && (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY; let b0 = { ...box };
    el.classList.add('fw-moving'); document.body.classList.add('fw-dragging');
    const mv = (ev: PointerEvent) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (fill) {
        if (Math.abs(dx) + Math.abs(dy) < 4) return;                             // a press on the title is not a move
        fill = false;
        /* the check of 2026-12-23: a window dragged off the full screen takes its own size under the pointer (it kept the page's size, so
           its buttons left the page with the first pixels) */
        if (kind === 'move') { const w = Math.max(minW, Math.min(o.w, Math.round(innerWidth * .86))), h = Math.max(minH, Math.min(o.h, Math.round(innerHeight * .8)));
          b0 = { x:Math.round(x0 - x0 / innerWidth * w), y:0, w, h } }
      }
      box = clampBox(kind === 'move' ? { ...b0, x:b0.x + dx, y:b0.y + dy } : { ...b0, w:Math.max(minW, b0.w + dx), h:Math.max(minH, b0.h + dy) }, innerWidth, innerHeight, minW, minH);
      place();
    };
    const up = () => {
      document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      el.classList.remove('fw-moving'); document.body.classList.remove('fw-dragging'); if (!fill) save();
    };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  };
  head.addEventListener('pointerdown', e => track(e, 'move'));
  (el.querySelector('.fw-grip') as HTMLElement).addEventListener('pointerdown', e => track(e, 'size'));
  head.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button') as HTMLElement | null;
    if (!b) return;
    if (b.dataset.act === 'pin') { setPin(!el.classList.contains('pinned')); save() }
    else if (b.dataset.act === 'dock') { close(); o.onDock?.() }
    else if (b.dataset.act === 'close') close();
    else if (b.dataset.tool) o.onTool?.(b.dataset.tool, b);
  });
  addEventListener('resize', onViewport);

  const win: Win = { el, body, close, front, setSub:html => { (el.querySelector('.fw-sub') as HTMLElement).innerHTML = html } };
  open.set(o.id, win);
  place(); setPin(!!saved.pin); front(); told('fwopen');
  ro.observe(el);
  return win;
}
