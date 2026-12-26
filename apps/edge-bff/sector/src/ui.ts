/* EXEC-SECTOR-ANALYSIS S4: the DOM helpers every card shares: card header, segmented controls, the shared multi-column
   sort headers, the floating read-out (one element for the page and its windows), the date tag under a chart's hover
   line, the Custom range popover and colour scales. A card never uses an element id: a card is drawn on the page and in
   its floating window at the same time, so it finds its parts by data attributes inside its own element. */
import { keepFocusClear } from '../../shared/focus-in-view.ts';
import { fitList } from '../../shared/table-fit.ts';
import { sortMark, sortNote } from '../../shared/table-sort.ts';
import * as M from './model.ts';
import { W } from './words.ts';
import { fitTouch } from './touch.ts';

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
export const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
export const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
export const DOT = ' · ';

/** a card header: title (with its expand button), subtitle, controls on the right */
export function H3(title: string, sub: string, ctl = '', expand: string | null = null) {
  const x = expand ? `<button class="fwx" type="button" data-fw="${esc(expand)}" aria-label="${esc(W.win.expand(title))}" title="${esc(W.win.expandTip)}"><svg class="ic ic-sm"><use href="#i-expand"/></svg></button>` : '';
  return `<div class="card-h"><div class="ttl"><h3><span class="h3t">${esc(title)}</span>${x}</h3><span class="ttl-s">${esc(sub)}</span></div>${ctl ? `<span class="pctl">${ctl}</span>` : ''}</div>`;
}
/** a segmented control: data-seg names it inside the card; options [value, label]; disabled options with a reason */
export function SEG(key: string, label: string, opts: [string | number, string][], on: string | number, dis: Record<string, string> = {}) {
  // a label and its control wrap together (check 2 MX2-6: "Show" stayed on the row above its Top 7 / All on a phone)
  const seg = `<div class="seg sm" data-seg="${esc(key)}" role="group" aria-label="${esc(label || key)}">${opts.map(([v, l]) => {
    const sel = String(v) === String(on), d = dis[String(v)];
    return `<button type="button" data-v="${esc(v)}" class="${sel ? 'on' : ''}" aria-pressed="${sel}"${d ? ` disabled title="${esc(d)}"` : ''}>${esc(l)}</button>`;
  }).join('')}</div>`;
  return label ? `<span class="sgrp"><span class="plab">${esc(label)}</span>${seg}</span>` : seg;
}
/** the click of a segmented control's option (a Custom option is handled by its own popover, `custom`) */
export function onSeg(el: HTMLElement, key: string, fn: (v: string, b: HTMLElement, e: MouseEvent) => void) {
  $$(`[data-seg="${key}"] button`, el).forEach(b => (b.onclick = e => fn(b.dataset.v as string, b, e)));
}
/** a select of sectors (names shown short) */
export const SELECT = (key: string, label: string, opts: [string, string][], on: string, dis: Record<string, string> = {}) =>
  `<select class="sx-sel" data-sel="${esc(key)}" aria-label="${esc(label)}">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === on ? ' selected' : ''}${dis[v] ? ` disabled title="${esc(dis[v])}"` : ''}>${esc(l)}</option>`).join('')}</select>`;

/** a legend text known only once the chart is drawn (labels hidden, dots beyond the axis): the card prints the one it
    drew last before it draws, so the legend's height, and the chart's box with it, does not change after the draw
    (check 1 BD-1, RP-5: a legend that wrapped after the draw pushed the axis title onto the card's border) */
/* SMOOTH-SCATTER-PERF: the foot's latest texts are kept as properties of the card element (written as data- attributes every
   frame of a glide, they restyled the whole card) */
type FootEl = HTMLElement & { __foot?: string; __fview?: string };
export const footNow = (el: HTMLElement, fallback: string) => esc((el as FootEl).__foot ?? fallback);
/** SECTOR-QA-20261214 (F-01, F-02; C11 and PAGE_PERFORMANCE rule 3: a view change moves nothing but the drawing): the part of a
    card's foot that follows the chart's view (the in-view count, the hint that names hide at this zoom, the dates shown) sits
    in a `.vw` slot that holds, hidden, its longest form (`longest`): the foot takes the same lines whatever the view shows, and
    no text is cut (check 1: a legend's text is never cut with "…") */
/** the slot stands a gap away from the words before it, and takes a line of its own where they fill theirs: it never starts
    with their separator (ERRORS M1099) */
const noLead = (t: string) => t.replace(/^\s*·\s*/, '');
export const footView = (el: HTMLElement, longest: string) => `<span class="vw"><span class="ph" aria-hidden="true">${esc(noLead(longest))}</span><span data-view>${esc((el as FootEl).__fview ?? '')}</span></span>`;
/** the hidden longest form of a slot: one-digit numbers written with two (a day of the month, a count) */
export const longestOf = (t: string) => t.replace(/(^|[^\d.,])(\d)(?![\d.,])/g, (_, a: string, d: string) => a + '0' + d);
export function viewText(v: HTMLElement, text: string) { if (v.textContent !== text) v.textContent = text }
export function footSet(el: HTMLElement, text: string, view = '') {
  const f = $('[data-foot]', el); if (!f) return;
  view = noLead(view); (el as FootEl).__foot = text; (el as FootEl).__fview = view;
  const v = $('[data-view]', el);
  /* while a chart of the card glides (C15, shared/chart-zoom.ts data-glide) its in-view count changes every frame; the legend
     changes once, when the glide ends, so the card's size changes once (the card is drawn again at most three times in two
     seconds when its box keeps changing size, app.ts watchSize, and a glide's frames used them up: the chart kept a stale
     height) */
  if (el.querySelector('[data-glide]')) {
    if (!f.dataset.wait) { f.dataset.wait = '1'; el.addEventListener('glideend', () => { delete f.dataset.wait; const t = (el as FootEl).__foot ?? ''; if (f.textContent !== t) f.textContent = t; if (v) viewText(v, (el as FootEl).__fview ?? '') }, { once: true }) }
    return;
  }
  if (f.textContent !== text) f.textContent = text;
  if (v) viewText(v, view);
}
/** a dash with its reason, read by hover, by a tap and by a screen reader (check 1 BD-11, RP-8: no "—" without a reason) */
export const na = (why: string) => `<span class="na" data-tip="${esc(esc(why))}" role="img" aria-label="${esc(why)}">—</span>`;

/* ---------- Esc closes the newest popover first (check 1 OR-4): every popover a card opens registers its closer ---------- */
const escStack: (() => boolean)[] = [];
/** registers a closer (it returns whether it closed something); the returned function removes it */
export function escPush(close: () => boolean) { escStack.push(close); return () => { const i = escStack.indexOf(close); if (i >= 0) escStack.splice(i, 1) } }
/** closes the newest open popover; false when none was open */
export function escTop(): boolean {
  while (escStack.length) { const f = escStack.pop() as () => boolean; if (f()) return true }
  return false;
}

/* ---------- scroll cues (check 1 OR-2, BD-4, MX-2, MX-3): a scroller with more content past an edge fades at that edge ---------- */
// check 2 MX2-1: the Rotation detail window's sector chips on a phone are a sideways scroller too
// EXEC-SECTOR-WINDOWS: the expand windows' lists (left and right) and their card visuals
const CUED = '.tbl-wrap,.hm-s,.pmg-s,.rsw-s,.fw-tw,.sx-tabs,.bxp,.cmp,.c1-chips,.xv-lb,.xv-tw,.xv-slope';
function cue(x: HTMLElement) {
  const r = x.scrollLeft + x.clientWidth < x.scrollWidth - 1, l = x.scrollLeft > 1, b = x.scrollTop + x.clientHeight < x.scrollHeight - 1;
  // a scroller with a sticky first column shows its left cue as that column's shadow (a fade would fade the column)
  x.classList.toggle('xs-r', r); x.classList.toggle('xs-l', l && !x.dataset.sticky); x.classList.toggle('xs-sl', l && !!x.dataset.sticky); x.classList.toggle('xs-b', b);
}
/** marks every scroller inside `root` (and root itself) and keeps its cue as it scrolls */
export function scrollCues(root: ParentNode) {
  const all = [...(root instanceof HTMLElement && root.matches(CUED) ? [root] : []), ...$$<HTMLElement>(CUED, root)];
  // check 3 RB-2: a control the keyboard reaches is moved clear of the fade (shared/focus-in-view.ts)
  for (const x of all) { cue(x); keepFocusClear(x); if (!x.dataset.cueOn) { x.dataset.cueOn = '1'; x.addEventListener('scroll', () => cue(x), { passive: true }) } }
}

/** UD450 B a (the user 2026-12-18: "B: perbaiki di ronde refine sekarang"; UI_TABLES_LAYOUT T2, KNOWN SLOP KS-03): a card's
    table scrolls in the share its card leaves it (sector.css `.tc .tbl-wrap`, a flex share; on a phone its cap), which ended
    5-18 px into a row (the Rotation detail at 1152-1536 px, and the tables of the other tabs as well). It ends on its last whole
    row instead, its rows grown (at most 1.5x) to fill the share: the shared fit (shared/table-fit.ts fitList), after each
    drawing of the card and once more when its head and foot have settled. A table whose rows all fit keeps them as they are;
    a card drawn in a window is the window's to fit */
export function fitCardTables(el: HTMLElement) {
  for (const sc of el.querySelectorAll<HTMLElement>('.tbl-wrap[data-scroll]')) if (!sc.closest('.swin,.xvw')) fitList(sc);
}

/* ---------- colour scales: the Overview's seven solid steps (user decision UD77 2A, visual round 2 V6) ----------
   The steps of apps/edge-bff/overview/src/model.ts colorOf, signed: a value on the scale c (c ≥ 3 the strongest step,
   ≥ 1.5 the middle, > 0 the light one; the same below 0 in red) takes at least the light step whenever it is off the
   centre, and only the centre itself is the flat grey. The steps are the same in the light and the dark theme, as the
   Overview's; the flat cell is a token (--sx-flat, sector.css). */
export type Step = readonly [bg: string, fg: string];
const UP: Step[] = [['var(--green-300)', 'var(--gray-900)'], ['var(--green-500)', '#fff'], ['var(--green-600)', '#fff']];
const DOWN: Step[] = [['var(--red-300)', 'var(--gray-900)'], ['var(--red-500)', '#fff'], ['var(--red-600)', '#fff']];
const NAVY: Step[] = [['var(--navy-300)', 'var(--gray-900)'], ['var(--navy-500)', '#fff'], ['var(--navy-600)', '#fff']];
export const FLAT: Step = ['var(--sx-flat)', 'var(--sx-flat-fg)'];
/** the step of c on the Overview's thresholds (0.5 / 1.5 / 3, signed); `up` and `down` are the two hues */
export function step(c: number, up: Step[] = UP, down: Step[] = DOWN): Step {
  if (!Number.isFinite(c) || c === 0) return FLAT;
  const k = Math.abs(c) >= 3 ? 2 : Math.abs(c) >= 1.5 ? 1 : 0;
  return (c > 0 ? up : down)[k];
}
/** a heat cell: the column's cap maps onto the Overview's scale, c = (v − centre) / cap × 3, so the strongest step is
    reached at the cap, the middle one from half of it and the light one below (the Overview divides a return by its
    period's scale the same way: 1D ±0.5 / 1.5 / 3%) */
/** `dp`: the decimals the cell prints; the step is taken from the value as printed, so a cell reading "0 pp" is the flat
    step and two cells with the same text have the same colour (check 2 BD2-4: +0.3 printed "0 pp" was light green next
    to a flat "0 pp") */
export const shownAs = (v: number, dp?: number) => (dp == null ? v : +v.toFixed(dp) || 0);
export function heat(v: number | null | undefined, cap: number, centre = 0, dp?: number): string {
  if (v == null || !Number.isFinite(v)) return '';
  const [bg, fg] = step(((shownAs(v, dp) - centre) / (cap || 1)) * 3);
  return `background:${bg};color:${fg}`;
}
/** the Pair matrix's correlation: the same steps in its own two hues, navy for moving together and red for opposite moves,
    on a fixed scale (a correlation is not relative to the other cells): the strongest step from ±0.8 (the usual "moves
    closely" line), the middle one from ±0.4, the light one below. The sectors' 60-session correlations of 26 Nov 2026 ran
    0.64 to 0.94, so the two upper steps split them where a fixed 1.0 would have coloured all of them the middle step */
export const CORR_CAP = 0.8;
export function corrHeat(v: number | null | undefined, dp?: number): string {
  if (v == null || !Number.isFinite(v)) return '';
  const [bg, fg] = step((shownAs(v, dp) / CORR_CAP) * 3, NAVY, DOWN);
  return `background:${bg};color:${fg}`;
}
/** the legend of a heat scale: its seven steps, strongest red to strongest green */
export const STEPS: Step[] = [DOWN[2], DOWN[1], DOWN[0], FLAT, UP[0], UP[1], UP[2]];

/* ---------- the header sort (UI_TABLES_LAYOUT.md T9; shared/table-sort.ts, EXEC-UI-CONSISTENCY decision 1A) ----------
   `keys` of a head and of the wiring are the viewer's keys (the state); a head shows the mark of the order the table is in
   (the viewer's keys, else its default order, model.ts sortKeys); a head that does not sort shows none. */
/** a sort head; its mark may take the next line where the head is narrow (<wbr>), so a label kept whole is never cut */
export function sortTh(keys: M.SortKey[], key: string, lab: string, cl = '', tip = '', o: { def?: M.SortKey | null; tag?: string } = {}) {
  const mk = sortMark(M.sortKeys(keys, o.def ?? null), key), on = !!mk, tg = o.tag || 'th';
  return `<${tg} class="${cl}${on ? ' on' : ''}" data-k="${esc(key)}" role="button" tabindex="0" title="${esc((tip ? tip + DOT : '') + W.sort.tip)}" aria-sort="${on ? (mk.includes('▲') ? 'ascending' : 'descending') : 'none'}">${lab}${on ? `<wbr><span class="sk">${mk.trim()}</span>` : ''}</${tg}>`;
}
/** T9 as the Leaderboard's tables: "Ranked by X ↓ + Y ↑ · Clear sort" with two keys or more, "Clear sort" alone with one
    (Clear sort gives the default order back); the
    default order named when the table shows it and has a note for it (N07) */
export function sortLine(keys: M.SortKey[], lab: (k: string) => string, defNote = '') {
  if (keys.length) { const t = sortNote(keys, lab); return `<span class="mss">${t ? esc(t) + ' · ' : ''}<button class="rsr" type="button">${esc(W.sort.clear)}</button></span>` }
  return defNote ? `<span class="mss">${esc(defNote)}</span>` : '';
}
/** binds the heads (`sel`) and Clear sort inside `root`; `set` takes the new keys (the card stores them and draws again) */
export function sortWire(root: HTMLElement, keys: M.SortKey[], set: (k: M.SortKey[]) => void, o: { def?: M.SortKey | null; text?: (k: string) => boolean; sel?: string } = {}) {
  $$(o.sel || '[data-k][role=button]', root).forEach(t => {
    const go = () => { const k = t.dataset.k as string; set(M.sortTap(keys, k, !!o.text?.(k), o.def ?? null)) };
    t.onclick = e => { e.stopPropagation(); go() };
    t.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); go() } };
  });
  $$('.mss .rsr', root).forEach(b => (b.onclick = e => { e.stopPropagation(); set([]) }));
}

/* ---------- the floating read-outs (EXEC-UI-CONSISTENCY decision 5): the canonical `.ctip` card for what a chart reads
   (a line's value, a dot's figures: one row per series) and the canonical `.ttip` ink box for the hint of a tile, a heat
   cell, a bar row, a badge or a dash. One of each for the page and its windows, at the pointer ---------- */
const tips: Record<'c' | 't', HTMLDivElement | null> = { c: null, t: null };
/** shows a read-out by the pointer (`kind` 'c' a chart's card, 't' a hint's ink box); `inside` (a chart's plot, in client
    px) keeps it in the plot, clear of the axis chips around it (EXEC-SELECT-HOVER W4, handoff v2 1D) */
export function tipShow(html: string, e: { clientX: number; clientY: number }, inside?: { left: number; top: number; right: number; bottom: number }, kind: 'c' | 't' = 'c') {
  const other = tips[kind === 'c' ? 't' : 'c']; if (other) other.hidden = true;
  let el = tips[kind];
  if (!el) { el = tips[kind] = document.createElement('div'); el.className = kind === 'c' ? 'ctip' : 'ttip'; el.setAttribute('role', 'tooltip'); el.hidden = true; document.body.appendChild(el) }
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html }
  el.hidden = false;
  const w = el.offsetWidth, h = el.offsetHeight;
  let x = e.clientX + 14, y = e.clientY + 14;
  if (x + w > innerWidth - 8) x = e.clientX - w - 14;
  if (y + h > innerHeight - 8) y = e.clientY - h - 14;
  if (inside) { x = Math.max(inside.left, Math.min(inside.right - w, x)); y = Math.max(inside.top, Math.min(inside.bottom - h, y)) }
  el.style.left = Math.max(4, x) + 'px'; el.style.top = Math.max(4, y) + 'px';
}
export const tipHide = () => { for (const el of Object.values(tips)) if (el) el.hidden = true };
/** the kind of a hint: a chart's item reads in the chart's card, any other in the ink box */
const kindOf = (t: Element): 'c' | 't' => (t.closest('[data-chart]') ? 'c' : 't');
/** elements with data-tip show it on hover; on touch a tap shows it and a tap elsewhere hides it. Charts that draw their own
    read-out mark their box with data-own-tip so the pointer moving over them does not hide it */
/* UD244 A (the user 2026-12-14: "3A"; SECTOR-QA-20261214 D-14): on a touch screen a long press (half a second, the finger
   still) does what Ctrl or Cmd + click does where a part compares or adds (marked [data-cmp]: the expand windows, the Rotation
   cards): the press sends that click to what it holds; the click the finger's lift may then make is dropped */
export const LONG_PRESS_MS = 500;
export function initLongPress() {
  let t = 0, at: { x: number; y: number; el: Element } | null = null, eat = false;
  const stop = () => { clearTimeout(t); at = null };
  document.addEventListener('pointerdown', e => {
    eat = false; stop();
    if (e.pointerType !== 'touch') return;
    const el = e.target as Element | null; if (!el?.closest?.('[data-cmp]')) return;
    at = { x: e.clientX, y: e.clientY, el };
    t = window.setTimeout(() => { const a = at; if (!a) return; at = null; eat = true; navigator.vibrate?.(12);
      a.el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true, clientX: a.x, clientY: a.y })) }, LONG_PRESS_MS);
  }, true);
  document.addEventListener('pointermove', e => { if (at && Math.hypot(e.clientX - at.x, e.clientY - at.y) > 10) stop() }, true);
  document.addEventListener('pointerup', () => { clearTimeout(t); at = null }, true);
  document.addEventListener('pointercancel', stop, true);
  document.addEventListener('scroll', stop, true);
  document.addEventListener('click', e => { if (eat && e.isTrusted) { eat = false; e.stopPropagation(); e.preventDefault() } }, true);
  document.addEventListener('contextmenu', e => { if ((eat || at) && (e.target as Element)?.closest?.('[data-cmp]')) e.preventDefault() }, true);
}
/** a move or a press whose hint a chart has shown itself (scat.ts: the dot under the pointer): the page's own reading by the
    element under the pointer leaves it */
const seen = new WeakSet<Event>();
export const tipRead = (e: Event) => { seen.add(e) };
export function initTips() {
  document.addEventListener('mousemove', e => {
    if (seen.has(e)) return;
    const t = (e.target as Element)?.closest?.('[data-tip]') as HTMLElement | null;
    if (t) tipShow(t.dataset.tip as string, e, undefined, kindOf(t));
    else if (!(e.target as Element)?.closest?.('[data-own-tip]')) tipHide();
  });
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || seen.has(e)) return;
    const t = (e.target as Element)?.closest?.('[data-tip]') as HTMLElement | null;
    if (t) tipShow(t.dataset.tip as string, e, undefined, kindOf(t)); else if (!(e.target as Element)?.closest?.('[data-own-tip]')) tipHide();
  });
  /* SECTOR-QA-20261214 (J-04): the hint of an element reached by the keyboard shows beside it while it has the focus */
  document.addEventListener('focusin', e => {
    const t = e.target as HTMLElement | null; if (!t?.matches?.(':focus-visible')) return;
    const h = t.closest?.('[data-tip]') as HTMLElement | null; if (!h) return;
    const r = h.getBoundingClientRect(); tipShow(h.dataset.tip as string, { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 } as MouseEvent, undefined, kindOf(h));
  });
  document.addEventListener('focusout', e => { if ((e.target as Element)?.closest?.('[data-tip]')) tipHide() });
  document.addEventListener('scroll', tipHide, true);
}

/* ---------- canvas text width (label placement) ---------- */
const ctx2d = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
export const textW = (t: string, f = '600 11px Inter, sans-serif') => { if (!ctx2d) return t.length * 6.2; ctx2d.font = f; return ctx2d.measureText(t).width };

/* ---------- the Custom range popover: one element, placed under the Custom button that opened it ---------- */
let pop: HTMLDivElement | null = null, popFor: { btn: HTMLElement; apply: (r: M.Range) => void; check: (a: string, b: string) => M.RangeCheck; single?: boolean; noteOf?: (r: M.RangeCheck) => string } | null = null;
const closeOut = (e: Event) => { if (pop && !pop.hidden && !pop.contains(e.target as Node) && e.target !== popFor?.btn && !popFor?.btn.contains(e.target as Node)) closeRange() };
export function closeRange(focus = false) {
  if (!pop || pop.hidden) return;
  pop.hidden = true; popFor?.btn.setAttribute('aria-expanded', 'false');
  if (focus) popFor?.btn.focus();
  document.removeEventListener('pointerdown', closeOut, true);
  popFor = null;
}
/** opens the popover for `btn`. `single`: one date (Rank change's compare date). `cur`: the range shown first */
export function openRange(btn: HTMLElement, o: { title: string; cur: M.Range; min: string; max: string; note?: string; noteOf?: (r: M.RangeCheck) => string; single?: boolean; check: (a: string, b: string) => M.RangeCheck; apply: (r: M.Range) => void }) {
  if (popFor?.btn === btn && pop && !pop.hidden) { closeRange(true); return }
  if (!pop) {
    pop = document.createElement('div'); pop.className = 'pop sx-rpop'; pop.setAttribute('role', 'dialog'); pop.hidden = true; document.body.appendChild(pop);
    pop.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeRange(true) } else if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); apply() } });
  }
  closeRange();
  popFor = { btn, apply: o.apply, check: o.check, single: o.single, noteOf: o.noteOf };
  pop.setAttribute('aria-label', o.title);
  pop.innerHTML = `<div class="ph"><b>${esc(o.title)}</b></div><div class="rp-f${o.single ? ' one' : ''}">${o.single ? '' : `<label>${esc(W.range.from)}<input type="date" data-r="a" min="${o.min}" max="${o.max}" value="${o.cur.a}"></label>`}<label>${esc(o.single ? W.range.compare : W.range.to)}<input type="date" data-r="b" min="${o.min}" max="${o.max}" value="${o.cur.b}"></label></div>`
    + `<div class="rp-n" aria-live="polite"></div>${o.note || o.noteOf ? `<div class="rp-x">${esc(o.note || (o.noteOf ? o.noteOf(o.check(o.single ? o.cur.b : o.cur.a, o.cur.b)) : ''))}</div>` : ''}<div class="btns"><button type="button" class="btn sm" data-r="cancel">${esc(W.range.cancel)}</button><button type="button" class="btn sm primary" data-r="apply">${esc(W.range.apply)}</button></div>`;
  pop.hidden = false; btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'true');
  const b = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, G = 8;
  pop.style.left = Math.max(G, Math.min(innerWidth - w - G, b.right - w)) + 'px';
  pop.style.top = Math.max(G, b.bottom + 6 + h > innerHeight - G ? b.top - h - 6 : b.bottom + 6) + 'px';
  $$('input', pop).forEach(i => (i.oninput = check));
  ($('[data-r=cancel]', pop) as HTMLElement).onclick = () => closeRange(true);
  ($('[data-r=apply]', pop) as HTMLElement).onclick = apply;
  check(); fitTouch(pop);
  if (!matchMedia('(pointer: coarse)').matches) (($('input', pop) as HTMLInputElement)).focus();
  setTimeout(() => document.addEventListener('pointerdown', closeOut, true));
}
function vals() { const a = $<HTMLInputElement>('[data-r=a]', pop as HTMLElement)?.value, b = $<HTMLInputElement>('[data-r=b]', pop as HTMLElement).value; return { a: popFor?.single ? b : a, b } }
function check(): M.RangeCheck | null {
  if (!pop || !popFor) return null;
  const v = vals(), r = popFor.check(v.a as string, v.b), n = $('.rp-n', pop);
  n.textContent = r.msg; n.classList.toggle('err', !r.ok);
  // a note that follows the dates typed (the close a return is measured from, check 2 OV2-3)
  const x = popFor.noteOf ? $('.rp-x', pop) : null; if (x) x.textContent = popFor.noteOf!(r);
  ($('[data-r=apply]', pop) as HTMLButtonElement).disabled = !r.ok;
  $$('input', pop).forEach(i => i.classList.toggle('bad', !r.ok));
  return r;
}
function apply() {
  const r = check(); if (!r || !r.ok || !popFor) return;
  const v = vals(), fn = popFor.apply;
  closeRange(true); fn({ a: v.a as string, b: v.b });
}

/* ---------- a chart's selected stock (EXEC-UI-CONSISTENCY decision 3A, the user 2026-12-12: "Tombol di judul panel") ----------
   A click on a stock in a chart selects and marks it; no popover. While a stock is selected the panel's title row holds
   "Open TICK in Terminal" (`data-tool`: in a window the frame's tools slot takes it, windows.ts), and Esc clears the
   selection of the panel in front (the window's when one is open) before it closes anything else. */
/* SECTOR-QA-20261214 (C-07; C6a, C11): the title row keeps a slot for "Open TICK in Terminal" while no stock is selected, so
   a selection neither wraps the title nor moves the chart (the slot is as wide as the button for a wide ticker) */
export const termTool = (t: string | null | undefined) => `<span class="tslot"><span class="btn sm ph" aria-hidden="true">${esc(W.term.openTick('MMMM'))}</span>${t ? `<button type="button" class="btn sm" data-tool data-term-tool="${esc(t)}" title="${esc(W.term.rowTip(t))}">${esc(W.term.openTick(t))}</button>` : ''}</span>`;
export function wireTool(el: HTMLElement, open: (t: string) => void) {
  const b = $('[data-term-tool]', el) as HTMLElement | null;
  if (b) b.onclick = e => { e.stopPropagation(); open(b.dataset.termTool as string) };
}
const sels = new Map<HTMLElement, () => void>();
/** registers (`on`) or forgets the clearing of a card's selection for Esc */
export function selEsc(el: HTMLElement, on: boolean, clear: () => void) { if (on) sels.set(el, clear); else sels.delete(el) }
/** Esc: clears the newest selection of the panel in front; false when none */
export function selTop(): boolean {
  const front = document.querySelector('.xw');
  for (const [el, clear] of [...sels].reverse()) {
    if (!el.isConnected) { sels.delete(el); continue }
    if (front && !front.contains(el)) continue;
    sels.delete(el); clear(); return true;
  }
  return false;
}
