/* EXEC-CHART-PATTERNS CP85 (the user 2026-12-19, after CP84 (2) B: "seluruh patter yang di display di terminal harus ada menu
   untuk hide it ketika mouse hover ke area chart di terminalnya"; answers (1) A "Pola ini saja: hanya gambarnya yang hilang
   dari chart. Sinyal dan alert tidak berubah", (2) A "Tombol kecil: saat kursor ada di atas pola, muncul tombol kecil "Hide"
   di samping nama pola. Tombol itu diam di tempatnya, jadi bisa diklik", (3) B "Disimpan bersama chart: tetap tersembunyi
   walaupun halaman dibuka ulang"; mockup v1 verification/pattern_scan/mockup_i68_hide_v1.html approved with "sudah OK, one
   thing to note adalah kalau patternya di klik, maka akan on selected state for that pattern ... unselected adalah kalau
   user klik area chart patternya lagi"). I68's pointer rules and its Hide control, for app/indicators.ts DrawingPrim:
   - the hover's intent (CpHover): on the way to the Hide button the pointer may cross another pattern, which takes the hover
     only once the pointer rests on it CP_SWITCH_MS; off a pattern the hover stays while the pointer moves and CP_LEAVE_MS
     after it rests (the time to reach the button);
   - the selection (cpNextSels, CP92): a click on a pattern selects it, a click on the selected one clears it, a click on
     another selects that one, Ctrl (⌘) + click adds or removes one, a click outside every pattern or Esc clears all but the
     locked ones (Lock beside Hide, kept with the chart as the hidden list: cpLockedOf, cpLock);
   - the hidden list (cpHiddenOf, cpHide, cpShow), kept in the I68 entry's style (saved with the chart in `ml.ind.v1`, which
     the account keeps too), per ticker and timeframe, each pattern by its key (calc/indicators.ts: the engine's id, its type and the
     bar keys of its points); never in its parameters, which the outputs, the Backtest, the Screener and the alerts read;
   - the DOM: the Hide button at the end of the pattern's name label with its tooltip, the "… hidden · Undo" note at the foot
     of the chart (CpHideUi), and the list of hidden patterns opened from the legend's "N hidden" (openHiddenList).
   Pure parts are tested in tests/calc/chart_patterns_hide.test.ts; the DOM by
   verification/terminal_api/terminal_look/i68_hide_check.mjs. */
import { floatAt } from '../ui/floatPlace';
import { onEveryDispose } from './life';

/** a pattern takes the hover from another after the pointer rests on it this long (ms) */
export const CP_SWITCH_MS = 250;
/** off a pattern, the hover stays this long after the pointer rests (ms): the time to reach the Hide button */
export const CP_LEAVE_MS = 220;
/** the "… hidden · Undo" note stays this long (ms) */
export const CP_TOAST_MS = 5000;

/** the selection after a click on `hit` (the pattern under the pointer, null: the empty chart): CP85's single selection */
export const cpNextSel = (sel: number | null, hit: number | null): number | null => hit === null ? sel : hit === sel ? null : hit;
/** CP92 (the user 2026-12-20: "selain klik ESC, klik ke area lain will auto deselect current selected pattern", "CTRL klik kiri
    ke area lain akan menambah selected state chart lainnya", and Lock beside Hide): the patterns selected by clicks after a
    click on `hit` (null: outside every pattern), `add` with Ctrl or ⌘. The locked ones (`locked`) stay selected outside this
    set: a click outside, a second click or Esc frees only these; a click on a locked one changes nothing. */
export function cpNextSels(sels: ReadonlySet<number>, locked: ReadonlySet<number>, hit: number | null, add: boolean): Set<number> {
  if(hit === null) return add ? new Set(sels) : new Set();
  if(locked.has(hit)) return new Set(sels);
  if(add) { const n = new Set(sels); if(n.has(hit)) n.delete(hit); else n.add(hit); return n }
  return sels.has(hit) && sels.size === 1 ? new Set() : new Set([hit]);
}
/* CP92 (the user 2026-12-20: "Simpan bersama chart"): the locked patterns, kept as the hidden list is, by key, per ticker and
   timeframe in the I68 entry's style */
export function cpLockedOf(style: any, scope: string): string[] {
  const all = style && typeof style === 'object' ? style.cpLocked : null, l = all && typeof all === 'object' ? all[scope] : null;
  return Array.isArray(l) ? l.filter((k: any) => typeof k === 'string' && k.length > 0) : [];
}
/** the style with a pattern locked (`on`) or unlocked in a scope */
export function cpLock(style: any, scope: string, key: string, on: boolean) {
  const l = cpLockedOf(style, scope).filter(k => k !== key), next = on ? [...l, key] : l;
  const all = { ...(style?.cpLocked && typeof style.cpLocked === 'object' ? style.cpLocked : {}) };
  if(next.length) all[scope] = next; else delete all[scope];
  const out = { ...style }; if(Object.keys(all).length) out.cpLocked = all; else delete out.cpLocked;
  return out;
}

export interface CpTimers { set(fn: () => void, ms: number): unknown; clear(t: unknown): void }
const TIMERS: CpTimers = { set: (fn, ms) => setTimeout(fn, ms), clear: t => clearTimeout(t as ReturnType<typeof setTimeout>) };
/** the pattern under the pointer, as the painter lifts it (`hot`), with the intent rules above; `put` hears every change */
export class CpHover {
  hot: number | null = null;
  private sw: unknown = null; private lv: unknown = null;
  constructor(private put: (g: number | null) => void, private T: CpTimers = TIMERS) {}
  private stopSwitch() { if(this.sw !== null) { this.T.clear(this.sw); this.sw = null } }
  private stopLeave() { if(this.lv !== null) { this.T.clear(this.lv); this.lv = null } }
  private take(g: number | null) { if(g === this.hot) return; this.hot = g; this.put(g) }
  /** a pointer move over the chart: `g` the pattern under it, null for none */
  over(g: number | null) {
    if(g === null) { this.stopSwitch(); if(this.hot !== null) { this.stopLeave(); this.lv = this.T.set(() => { this.lv = null; this.take(null) }, CP_LEAVE_MS) } return }
    this.stopLeave();
    if(this.hot === null || g === this.hot) { this.stopSwitch(); this.take(g); return }
    this.stopSwitch(); this.sw = this.T.set(() => { this.sw = null; this.take(g) }, CP_SWITCH_MS);
  }
  /** the pointer on the Hide button: the hover stays */
  onButton() { this.stopSwitch(); this.stopLeave() }
  /** the pointer leaves the Hide button or the chart: as off a pattern */
  away() { this.over(null) }
  /** at once, no timer (a pattern hidden, the drawing gone) */
  drop() { this.stopSwitch(); this.stopLeave(); this.take(null) }
}

/* ---- the hidden list: style.cpHidden = { "<TICKER>|<TF>": [{ k, n, c, t0, t1 }] } ---- */
/** a hidden pattern: its key, and its name, colour and dates to list it while it is not drawn (a Status or Patterns choice) */
export interface CpHidden { k: string; n: string; c: string; t0: string | null; t1: string | null }
export const cpScope = (ticker: string, tf: string) => `${ticker}|${tf}`;
const isEntry = (x: any): x is CpHidden => !!x && typeof x === 'object' && typeof x.k === 'string' && x.k.length > 0;
/** the hidden patterns of a scope (a stored value that is not a list of entries reads as none) */
export function cpHiddenOf(style: any, scope: string): CpHidden[] {
  const all = style && typeof style === 'object' ? style.cpHidden : null, l = all && typeof all === 'object' ? all[scope] : null;
  return Array.isArray(l) ? l.filter(isEntry) : [];
}
function withList(style: any, scope: string, l: CpHidden[]) {
  const all = { ...(style?.cpHidden && typeof style.cpHidden === 'object' ? style.cpHidden : {}) };
  if(l.length) all[scope] = l; else delete all[scope];
  const out = { ...style }; if(Object.keys(all).length) out.cpHidden = all; else delete out.cpHidden;
  return out;
}
/** the style with a pattern hidden in a scope (the newest last; one entry per key) */
export function cpHide(style: any, scope: string, e: CpHidden) {
  return withList(style, scope, [...cpHiddenOf(style, scope).filter(x => x.k !== e.k), { k: e.k, n: e.n, c: e.c, t0: e.t0 ?? null, t1: e.t1 ?? null }]);
}
/** the style with a pattern shown again (`*`: every pattern of the scope) */
export function cpShow(style: any, scope: string, key: string) {
  return withList(style, scope, key === '*' ? [] : cpHiddenOf(style, scope).filter(x => x.k !== key));
}
/** the entry of a drawn pattern */
export const cpEntry = (pt: any): CpHidden => ({ k: pt.key, n: pt.name, c: pt.color, t0: pt.t0 ?? null, t1: pt.t1 ?? null });

/* ---- the dates of a bar key: 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM' (data/timeframe.ts barKey); the year once when both share it ---- */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayOf = (k: string, year: boolean) => { const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(k); if(!m) return k;
  return `${+m[3]} ${MON[+m[2] - 1] ?? m[2]}${year ? ' ' + m[1] : ''}${m[4] ? ' ' + m[4] : ''}` };
export function cpDates(t0: string | null, t1: string | null): string {
  if(!t0 && !t1) return '';
  if(!t0 || !t1) return dayOf((t0 || t1)!, true);
  return `${dayOf(t0, t0.slice(0, 4) !== t1.slice(0, 4))} to ${dayOf(t1, true)}`;
}

/* ---- the DOM ---- */
/** the eye with a stroke (the Hide button, the legend's chip), the Terminal's thin line icons' style */
export const EYE_OFF = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c5 0 8.6 4.1 9.7 6.2a1.7 1.7 0 0 1 0 1.6 15 15 0 0 1-2.4 3.2"/><path d="M6.6 6.6A14.8 14.8 0 0 0 2.3 11.2a1.7 1.7 0 0 0 0 1.6C3.4 14.9 7 19 12 19a9.8 9.8 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
/** the legend chip's eye with a stroke, 13 px (mockup v1's chip) */
export const CP_CHIP_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c5 0 8.6 4.1 9.7 6.2a1.7 1.7 0 0 1 0 1.6"/><path d="M6.6 6.6A14.8 14.8 0 0 0 2.3 11.2a1.7 1.7 0 0 0 0 1.6C3.4 14.9 7 19 12 19"/></svg>';
export const CP_HIDE_TIP = 'Hide this pattern from the chart · signals and alerts stay on';
/* CP92: Lock beside Hide (the user 2026-12-20: "tambah saja di sebelah hide ini \"lock\" artinya ya selected statenya locked") */
export const LOCK_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
export const CP_LOCK_TIP = 'Keep this pattern selected · saved with this chart', CP_UNLOCK_TIP = 'Let this pattern go back to normal';
/** the Hide button and the note of one chart (the chart's element holds them, over its plot) */
export class CpHideUi {
  readonly btn: HTMLButtonElement; readonly lockBtn: HTMLButtonElement; readonly note: HTMLDivElement;
  private noteT: ReturnType<typeof setTimeout> | undefined; private undo: (() => void) | null = null; private shown = false; private bw = 0; private kw = 0;
  constructor(private host: HTMLElement, on: { hide(): void; lock?(): void; enter(): void; leave(): void }) {
    host.style.position = host.style.position || 'relative';
    const b = this.btn = document.createElement('button');
    b.type = 'button'; b.className = 'cp-hide'; b.hidden = true; b.dataset.label = CP_HIDE_TIP; b.setAttribute('aria-label', 'Hide this pattern from the chart. Signals and alerts stay on');
    b.innerHTML = EYE_OFF + '<span>Hide</span>';
    const k = this.lockBtn = document.createElement('button');
    k.type = 'button'; k.className = 'cp-hide cp-lock'; k.hidden = true; this.locked(false);
    const n = this.note = document.createElement('div');
    n.className = 'cp-note'; n.setAttribute('role', 'status'); n.setAttribute('aria-live', 'polite'); n.hidden = true;
    n.innerHTML = '<span></span><button type="button">Undo</button>';
    /* the chart below never takes a press, a click or a double click made on them (a pan, a pattern's click, the pane's
       maximise) */
    for(const el of [b, k, n]) for(const t of ['pointerdown', 'mousedown', 'touchstart', 'click', 'dblclick', 'contextmenu']) el.addEventListener(t, e => e.stopPropagation());
    b.addEventListener('click', () => on.hide());
    k.addEventListener('click', () => on.lock?.());
    for(const el of [b, k]) { el.addEventListener('pointerenter', () => on.enter()); el.addEventListener('pointerleave', () => on.leave()) }
    (n.lastChild as HTMLButtonElement).addEventListener('click', () => { const u = this.undo; this.closeNote(); u?.() });
    host.append(b, k, n);
  }
  owns(t: EventTarget | null) { return !!t && t instanceof Node && (this.btn.contains(t) || this.lockBtn.contains(t) || this.note.contains(t)) }
  /** the Lock button's state: Lock, or Unlock pressed while the pattern is locked */
  locked(on: boolean) {
    const k = this.lockBtn, label = on ? 'Unlock' : 'Lock';
    if(k.dataset.on === String(on)) return;
    k.dataset.on = String(on); k.classList.toggle('on', on); k.setAttribute('aria-pressed', String(on)); k.dataset.label = on ? CP_UNLOCK_TIP : CP_LOCK_TIP;
    k.setAttribute('aria-label', on ? 'Unlock this pattern' : 'Lock this pattern selected'); k.innerHTML = LOCK_ICON + `<span>${label}</span>`; this.kw = 0;
  }
  /** the button at the end of the name label `box` (the plot's coordinates; `lw` the left price axis' width, `w` the plot's
      width), else before it, else under its end; none for null */
  place(box: number[] | null, lw: number, w: number) {
    const b = this.btn;
    const k = this.lockBtn;
    if(!box) { if(this.shown) { b.hidden = true; k.hidden = true; this.shown = false } return }
    if(!this.shown) { b.hidden = false; k.hidden = false; this.shown = true }
    if(!this.bw) this.bw = b.offsetWidth || 72;
    if(!this.kw) this.kw = k.offsetWidth || 74;
    /* CP92: Hide and Lock side by side at the end of the name, else before it, else under its end */
    const bw = this.bw, gap = 6, tw = bw + gap + this.kw;
    let x = box[2] + gap, y = box[1];
    if(x + tw > w - 4) { x = box[0] - gap - tw; if(x < 2) { x = Math.max(2, Math.min(box[2] - tw, w - 4 - tw)); y = box[3] + 4 } }
    const l = Math.round(lw + x) + 'px', t = Math.round(y) + 'px', l2 = Math.round(lw + x + bw + gap) + 'px';
    if(b.style.left !== l) b.style.left = l; if(b.style.top !== t) b.style.top = t;
    if(k.style.left !== l2) k.style.left = l2; if(k.style.top !== t) k.style.top = t;
    b.classList.toggle('flip', x + bw / 2 > w / 2);                    // the tooltip opens towards the plot's middle
    k.classList.toggle('flip', x + tw > w / 2)
  }
  /** the button's box in the host's coordinates, for the card to stay clear of it; null when hidden */
  rect(): [number, number, number, number] | null {
    if(!this.shown) return null;
    const x = parseFloat(this.btn.style.left) || 0, y = parseFloat(this.btn.style.top) || 0;
    return [x, y, x + (this.bw || 72) + 6 + (this.kw || 74), y + 26];
  }
  /** "<text> · Undo" at the foot of the plot (`h` the price pane's height), CP_TOAST_MS */
  toast(text: string, undo: () => void, lw: number, w: number, h: number, focus = false) {
    const n = this.note; (n.firstChild as HTMLElement).textContent = text; this.undo = undo; n.hidden = false;
    n.style.left = Math.round(lw + w / 2) + 'px'; n.style.top = Math.round(h - 16 - (n.offsetHeight || 34)) + 'px';
    if(focus) (n.lastChild as HTMLButtonElement).focus({ preventScroll: true });
    clearTimeout(this.noteT); this.noteT = setTimeout(() => this.closeNote(), CP_TOAST_MS);
  }
  closeNote() { clearTimeout(this.noteT); this.note.hidden = true; this.undo = null }
  destroy() { clearTimeout(this.noteT); this.btn.remove(); this.lockBtn.remove(); this.note.remove() }
}

/* ---- the list of hidden patterns, from the legend's chip ---- */
export interface CpListItem { k: string; n: string; c: string; dates: string; stage: string }
let listEl: HTMLDivElement | null = null, listFor: HTMLElement | null = null, listShow: ((k: string) => void) | null = null;
onEveryDispose(() => { listEl = listFor = null; listShow = null });   // the list and its listeners went with the page (app/life.ts; ERRORS M1193)
const escHtml = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as Record<string, string>)[c]);
export const hiddenListOpen = (chip?: HTMLElement) => !!listEl && !listEl.hidden && (!chip || listFor === chip);
export function closeHiddenList(focusChip = false) {
  if(!listEl || listEl.hidden) return;
  listEl.hidden = true; listFor?.setAttribute('aria-expanded', 'false');
  if(focusChip) listFor?.focus({ preventScroll: true });
  listFor = null; listShow = null;
}
/** the list under its chip: "Hidden on this chart <scope>", each pattern with Show, then "Saved with this chart. Signals and
    alerts stay on." and Show all. Esc, a press outside it or the chip again closes it. `focusAt`: the Show button to give
    the focus to (the list drawn again after a Show pressed from the keyboard), -1 for none; `anchor` what it opens under */
export function openHiddenList(chip: HTMLElement, scope: string, items: CpListItem[], show: (k: string) => void, focusAt = -1, anchor: HTMLElement = chip) {
  if(!listEl) {
    const m = listEl = document.createElement('div'); m.className = 'cp-hidlist'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Hidden patterns'); m.hidden = true;
    document.body.appendChild(m);
    m.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-show]'); if(b && listShow) listShow(b.dataset.show!) });
    document.addEventListener('pointerdown', e => { if(!listEl || listEl.hidden || listEl.contains(e.target as Node) || listFor?.contains(e.target as Node)) return; closeHiddenList() }, true);
    /* Esc closes the list before anything else on the page hears it (a selected pattern stays selected) */
    document.addEventListener('keydown', e => { if(e.key !== 'Escape' || !listEl || listEl.hidden) return; e.preventDefault(); e.stopPropagation(); closeHiddenList(true) }, true);
    addEventListener('resize', () => closeHiddenList());
  }
  const m = listEl;
  m.innerHTML = `<div class="cp-hl-h"><span>Hidden on this chart</span><small>${escHtml(scope)}</small></div>`
    + items.map(x => `<div class="cp-hl-it"><i style="background:${escHtml(x.c)}"></i><div><span>${escHtml(x.n)}</span><small>${escHtml([x.dates, x.stage].filter(Boolean).join(' · '))}</small></div>`
      + `<button type="button" data-show="${escHtml(x.k)}" aria-label="Show ${escHtml(x.n)} again">Show</button></div>`).join('')
    + `<div class="cp-hl-f"><span>Saved with this chart. Signals and alerts stay on.</span><button type="button" data-show="*">Show all</button></div>`;
  listFor?.setAttribute('aria-expanded', 'false');
  listFor = chip; listShow = show; chip.setAttribute('aria-expanded', 'true');
  m.hidden = false; floatAt(m, anchor, { align: 'left' });            // mockup v1: under the legend row, on its left edge
  if(focusAt >= 0) { const bs = m.querySelectorAll<HTMLButtonElement>('button[data-show]'); bs[Math.min(focusAt, bs.length - 1)]?.focus({ preventScroll: true }) }
}
