/* UD162 (the user 2026-12-08, revision 3 approved: "sudah alright hanya ketika klik brokernya juga tambah opsi to auto
   select both domestic and foreign"; "hanya klik chose yang membuka pop up box"): the broker picker the Broker P&L and
   the Leaderboard pages share. It opens when the viewer presses Broker: Chosen.

   - Each broker row (code and name) has a Domestic and a Foreign switch: the client investor type traded through that
     broker. A press on the code or the name switches both on (both on: both off), so "BK Foreign + DX Domestic" is one
     selection (the user: "tidak bisa memilih 2 investor type dalam 2 broker berbeda ya?").
   - The class chips (None and the four broker classes of IDX_Broker_Profile, each with how many brokers it holds) pick a
     whole class with its own Domestic and Foreign switches; the class's brokers are not listed (the user: "Khusus 4
     kriteria maka jangan di reveal code brokernya"). A class and brokers picked one by one are not combined: a class
     replaces the picks, a pick switches the class off, and a line says so.
   - The Selection card says what Apply applies; Apply with nothing chosen means every broker.
   The words are the viewer's (no "codes"). A page passes its brokers (code, name, class), whether the class chips show,
   the most brokers a selection may hold, and what to do with the result. Its look is shared/broker-picker.css (imported by
   each page entry: this module stays plain TypeScript, as the broker-pnl-worker loads model.ts and this module) on the
   pages' tokens (spec v1.2). */

export type Side = 'D' | 'F';
export const SIDES: readonly Side[] = ['D', 'F'];
export const CLASSES = ['inst', 'ret', 'mixed', 'niche'] as const;
export type BrokerClass = typeof CLASSES[number];
export const CLASS_NAME: Record<BrokerClass, string> = { inst: 'Institutional-heavy', ret: 'Retail-heavy', mixed: 'Mixed', niche: 'Niche' };
/** one broker the picker lists: its code, its name, its class (null: none recorded) */
export interface PickBroker { code: string; name: string; cls: BrokerClass | null }
/** what the picker holds and gives back: a whole class with its investor types, or broker-sides picked one by one
    ("BK-F", "DX-D"); neither is every broker */
export interface BrokerPick { cls: BrokerClass | null; sides: Side[]; keys: string[] }
export const NO_PICK: BrokerPick = Object.freeze({ cls: null, sides: ['D', 'F'], keys: [] }) as BrokerPick;
export const isClass = (v: unknown): v is BrokerClass => (CLASSES as readonly unknown[]).includes(v);

/* EXEC-TERMINAL-REFINE R9 (the user 2026-12-15: "Kita akan gunakan opsi 1 ya, dalam hal bagaimana nama broker di-show ini
   skopnya hanyalah untuk menu-menu kalau kita menambahkan broker saja. Jadi cek juga module2 lain"): one look of a broker
   row in every menu that adds brokers, the Terminal's broker filter (terminal/src/app/flow.ts makeFilter with grid and
   mono, UD166 option 1): a dot of the broker's class, its code, its name in grey cut with "…". This module's own list, the
   Screener's picker and the Backtest's broker field write it with brokerRow; its look is shared/broker-row.css (the
   Terminal's values, compared by tests/test_broker_row_look.py); the Terminal's own lists keep the filter's classes. Kept
   here, in plain TypeScript with no import, because the broker-pnl-worker loads this module (its image copies this file
   alone). */
/** IDX_Broker_Profile's classification as a class key (the Terminal's CLS_KEY); a key passes; null for none or another */
export const classKeyOf = (c: unknown): BrokerClass | null =>
  isClass(c) ? c : ({ 'Institutional-heavy': 'inst', 'Retail-heavy': 'ret', Mixed: 'mixed', Niche: 'niche' } as Record<string, BrokerClass>)[String(c ?? '')] ?? null;
/** whether a list names any broker's class: its rows then carry the class dot (none: no dot, as the Terminal's filter) */
export const anyClass = (bs: readonly { cls?: unknown }[]): boolean => bs.some(b => classKeyOf(b.cls) !== null);
/** a broker row's inside: the class dot (when `dots`), the code, the name (when it is not the code) */
export function brokerRow(b: { code: string; name?: string | null; cls?: unknown }, dots: boolean): string {
  const k = classKeyOf(b.cls), nm = b.name && b.name !== b.code ? b.name : '';
  return (dots ? `<i class="brow-dot k-${k ?? 'none'}" title="${esc(k ? CLASS_NAME[k] : 'No class')}"></i>` : '')
    + `<b class="brow-code">${esc(b.code)}</b>${nm ? `<span class="brow-nm">${esc(nm)}</span>` : ''}`;
}
/** a broker row's hover: its code and name ("AK · UBS Sekuritas Indonesia"), as the Terminal's filter */
export const brokerTitle = (b: { code: string; name?: string | null }) => b.name && b.name !== b.code ? `${b.code} · ${b.name}` : b.code;
const sideName = (s: Side) => (s === 'D' ? PW.domestic : PW.foreign);

export const PW = {
  title: 'Brokers', drag: 'Drag to move', close: 'Close', search: 'Search broker code or name', cls: 'Class', none: 'None',
  domestic: 'Domestic', foreign: 'Foreign', both: 'Domestic + Foreign', list: 'Brokers', count: (n: number) => `${n} broker${n === 1 ? '' : 's'}`,
  selection: 'Selection', clear: 'Clear', cancel: 'Cancel', apply: 'Apply', noMatch: 'No broker matches the search',
  clsTip: (name: string, n: number) => `Every ${name} broker (${n})`,
  clsTitle: (name: string) => `${name} brokers`, clsSub: (n: number, name: string) => `All ${n} ${name} brokers · investor type:`,
  picked: (n: number) => `${n} broker${n === 1 ? '' : 's'} chosen`,
  empty: 'No broker chosen', emptySub: 'Switch Domestic or Foreign on a broker\'s row, or pick a class above. Apply with nothing chosen shows every broker.',
  emptySubNoCls: 'Switch Domestic or Foreign on a broker\'s row. Apply with nothing chosen shows every broker.',
  byClass: 'The brokers you chose were replaced by the class.', byPick: 'The class was switched off: you are choosing brokers one by one.',
  max: (n: number) => `At most ${n} brokers in one selection.`,
  both1: (code: string) => `${code}: Domestic and Foreign`, remove: (code: string) => `Remove ${code}`,
};

/** a whole-class choice as one word, "niche:DF" (the class, then its investor types), as the pages keep it */
export const classWord = (p: BrokerPick) => (p.cls ? `${p.cls}:${SIDES.filter(s => p.sides.includes(s)).join('')}` : '');
/** a class word read back; null for none or another shape */
export function classPick(v: string | undefined): BrokerPick | null {
  const [c, s] = (v ?? '').split(':');
  if (!isClass(c) || !s || !/^(D|F|DF)$/.test(s)) return null;
  return { cls: c, sides: s.split('') as Side[], keys: [] };
}
/** the selection in words for a toolbar button: "Niche · Foreign", "BK · Foreign", "BK, DX", "5 brokers" */
export function pickSummary(p: BrokerPick): string {
  if (p.cls) return `${CLASS_NAME[p.cls]} · ${p.sides.length === 2 ? PW.both : sideName(p.sides[0])}`;
  const by = byCode(p.keys), codes = [...by.keys()];
  if (codes.length === 1) { const s = by.get(codes[0]) as Set<Side>; return `${codes[0]} · ${s.size === 2 ? PW.both : sideName([...s][0])}` }
  // UD188 (the user 2026-12-10: "Bisa nggak dibuat aja misalkan chosen +1 gitu. Karena kalau kita semakin banyak pilih,
  // maka pil akan semakin lebar ke kanan"): the first code and how many more; the whole list in pickList (the hover)
  return `${codes[0]} +${codes.length - 1}`;
}
/** the whole of a pick for the Chosen pill's hover (UD188): the class with its types, else every broker with its types
    ("BK · Domestic + Foreign, XL · Foreign") */
export function pickList(p: BrokerPick): string {
  if (p.cls) return pickSummary(p);
  return [...byCode(p.keys)].map(([c, s]) => `${c} · ${s.size === 2 ? PW.both : sideName([...s][0])}`).join(', ');
}
/** broker-side keys by broker code, each with its investor types */
export function byCode(keys: readonly string[]): Map<string, Set<Side>> {
  const m = new Map<string, Set<Side>>();
  for (const k of keys) { const i = k.lastIndexOf('-'), c = k.slice(0, i), s = k.slice(i + 1); if (i > 0 && (s === 'D' || s === 'F')) (m.get(c) ?? m.set(c, new Set()).get(c) as Set<Side>).add(s) }
  return new Map([...m].sort((a, b) => a[0].localeCompare(b[0])));
}
/** a class's broker-sides among the brokers given (its members, each with the investor types chosen), sorted */
export const classKeys = (brokers: readonly PickBroker[], cls: BrokerClass, sides: readonly Side[]): string[] =>
  brokers.filter(b => b.cls === cls).flatMap(b => sides.map(s => `${b.code}-${s}`)).sort();

export interface PickerOpts {
  brokers: readonly PickBroker[];
  start: BrokerPick;
  /** the class chips show (the Leaderboard has its own Broker class control) */
  classes: boolean;
  /** the most brokers (codes) a selection may hold; none: no limit */
  max?: number;
  /** the element that opened the picker: the focus goes back to it */
  owner: HTMLElement;
  apply: (p: BrokerPick) => void;
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const SEARCH = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.4 10.4 14 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const XIC = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

let open: { pop: HTMLElement; owner: HTMLElement; guard: (e: Event) => void; keep: () => void } | null = null;
export const pickerOpen = () => !!open;
/** closes the picker (Cancel, Escape, a press outside it): nothing applied, the focus back on its owner */
export function closeBrokerPicker(focusBack = true) {
  if (!open) return;
  const o = open; open = null;
  o.pop.remove(); document.removeEventListener('pointerdown', o.guard, true); removeEventListener('resize', o.keep);
  o.owner.setAttribute('aria-expanded', 'false');
  if (focusBack && o.owner.isConnected) o.owner.focus({ preventScroll: true });
}

/* ---- a list of brokers that are counted as one, each with whose clients: "AK:F+BK" (apps/screener-table src/payers.ts), chosen on the AI Screener and on the Screener's page ---- */
/** such a list as the picker has it, and back; a type of brokers ("@inst") is none of its own */
export const keysOf = (br: string): string[] => br.split('+').filter(x => x && x[0] !== '@').flatMap(x => { const [c, s] = x.split(':'); return (s ? [s as Side] : [...SIDES]).map(y => `${c}-${y}`) });
export const listOf = (keys: readonly string[]): string => [...byCode(keys)].map(([c, s]) => s.size === 2 ? c : `${c}:${[...s][0]}`).join('+');
/** the most brokers that are counted together (payers.ts MOST_NAMED) */
const MOST_COUNTED = 10;
export function pickCounted(o: { owner: HTMLElement; br: string; brokers: PickBroker[]; /** '': none was chosen, every broker counts */ apply(br: string): void }): void {
  openBrokerPicker({ brokers: o.brokers, start: { cls: null, sides: ['D', 'F'], keys: keysOf(o.br) }, classes: false, max: MOST_COUNTED, owner: o.owner, apply: p => { const br = listOf(p.keys); if (br !== o.br) o.apply(br) } });
}
export function openBrokerPicker(o: PickerOpts) {
  closeBrokerPicker(false);
  const known = new Set(o.brokers.map(b => b.code));
  const S = {
    q: '', cls: o.classes ? o.start.cls : null, sides: new Set<Side>(o.start.sides.length ? o.start.sides : SIDES),
    picks: o.start.cls && o.classes ? new Map<string, Set<Side>>() : new Map([...byCode(o.start.keys)].filter(([c]) => known.has(c))), note: '',
  };
  const pop = document.createElement('div');
  pop.className = 'bpk'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true'); pop.setAttribute('aria-label', PW.title);
  pop.innerHTML = `<div class="bpk-hd"><span class="bpk-grip" aria-hidden="true"></span><b>${PW.title}</b><span class="bpk-hint">${PW.drag}</span><button type="button" class="bpk-x" data-x aria-label="${PW.close}">${XIC}</button></div>`
    + `<label class="bpk-q">${SEARCH}<input type="text" placeholder="${PW.search}" aria-label="${PW.search}" autocomplete="off" spellcheck="false"></label>`
    + (o.classes ? `<div class="bpk-cls" role="group" aria-label="${PW.cls}"></div>` : '')
    + `<div class="bpk-b"><div class="bpk-l"><div class="bpk-h"><span>${PW.list}</span><span class="bpk-n"></span></div><div class="bpk-list"></div></div>`
    + `<div class="bpk-a"><div class="bpk-h"><span>${PW.selection}</span><button type="button" class="bpk-clr" data-clear>${PW.clear}</button></div><div class="bpk-sel" aria-live="polite"></div></div></div>`
    + `<div class="bpk-f"><button type="button" class="btn sm" data-cancel>${PW.cancel}</button><button type="button" class="btn sm primary" data-apply>${PW.apply}</button></div>`;
  document.body.appendChild(pop);
  const $ = (s: string) => pop.querySelector(s) as HTMLElement;
  const inClass = (k: BrokerClass) => o.brokers.filter(b => b.cls === k).length, dots = anyClass(o.brokers);
  const full = () => o.max != null && S.picks.size >= o.max;

  const paintCls = () => {
    if (!o.classes) return;
    $('.bpk-cls').innerHTML = `<span class="bpk-lab">${PW.cls}</span><button type="button" class="bpk-c" data-cls="" aria-pressed="${!S.cls}">${PW.none}</button>`
      + CLASSES.filter(k => inClass(k)).map(k => `<button type="button" class="bpk-c" data-cls="${k}" aria-pressed="${S.cls === k}" title="${esc(PW.clsTip(CLASS_NAME[k], inClass(k)))}">${CLASS_NAME[k]} <span>${inClass(k)}</span></button>`).join('');
  };
  const paintList = () => {
    const Q = S.q.trim().toUpperCase(), shown = o.brokers.filter(b => !Q || b.code.includes(Q) || b.name.toUpperCase().includes(Q));
    $('.bpk-n').textContent = PW.count(shown.length);
    $('.bpk-list').innerHTML = shown.map(b => {
      const on = S.picks.get(b.code), off = !on && full();
      // R9: the row's broker as every add-broker menu shows it (brokerRow); one column, for its Domestic and Foreign switches
      return `<div class="bpk-r${S.cls ? ' dim' : ''}" data-code="${esc(b.code)}"><button type="button" class="bpk-nm brow" data-both="${esc(b.code)}" title="${esc(`${brokerTitle(b)}\n${PW.both1(b.code)}`)}"${off ? ' disabled' : ''}>${brokerRow(b, dots)}</button>`
        + SIDES.map(s => `<button type="button" class="bpk-sd" data-code="${esc(b.code)}" data-s="${s}" aria-pressed="${!!on?.has(s)}" aria-label="${esc(`${b.code} ${sideName(s)}`)}"${off ? ' disabled' : ''}>${sideName(s)}</button>`).join('') + `</div>`;
    }).join('') || `<div class="bpk-e">${PW.noMatch}</div>`;
  };
  const paintSel = () => {
    let h: string;
    if (S.cls) h = `<div class="bpk-card"><div class="t">${PW.clsTitle(CLASS_NAME[S.cls])}</div><div class="s">${PW.clsSub(inClass(S.cls), CLASS_NAME[S.cls])}</div><div class="bpk-pair">`
      + SIDES.map(s => `<button type="button" class="bpk-sd" data-cs="${s}" aria-pressed="${S.sides.has(s)}">${sideName(s)}</button>`).join('') + `</div></div>`;
    else if (S.picks.size) h = `<div class="bpk-card"><div class="t">${PW.picked(S.picks.size)}</div><div class="bpk-chips">`
      + [...S.picks].map(([c, set]) => `<span>${esc(c)}<i>· ${set.size === 2 ? PW.both : sideName([...set][0])}</i><button type="button" data-rm="${esc(c)}" aria-label="${esc(PW.remove(c))}">×</button></span>`).join('') + `</div></div>`;
    else h = `<div class="bpk-card"><div class="t">${PW.empty}</div><div class="s">${o.classes ? PW.emptySub : PW.emptySubNoCls}</div></div>`;
    const notes = [S.note, full() ? PW.max(o.max as number) : ''].filter(Boolean);
    $('.bpk-sel').innerHTML = h + notes.map(n => `<div class="bpk-note">${esc(n)}</div>`).join('');
  };
  /** draws again, the focus kept on the control that had it (a switch, a chip, the search) */
  const paint = () => {
    const a = document.activeElement as HTMLElement | null, inPop = !!a && pop.contains(a);
    const sel = !inPop || !a ? '' : a.matches('input') ? '.bpk-q input' : a.dataset.s && a.dataset.code ? `.bpk-list [data-code="${a.dataset.code}"][data-s="${a.dataset.s}"]`
      : a.dataset.both ? `.bpk-list [data-both="${a.dataset.both}"]` : a.dataset.cls !== undefined ? `[data-cls="${a.dataset.cls}"]` : a.dataset.cs ? `[data-cs="${a.dataset.cs}"]` : '';
    paintCls(); paintList(); paintSel();
    if (inPop && !pop.contains(document.activeElement)) ((sel && pop.querySelector(sel)) as HTMLElement | null ?? $('.bpk-q input')).focus({ preventScroll: true });
  };
  const toggle = (code: string, s: Side | 'both') => {
    S.note = S.cls ? PW.byPick : ''; S.cls = null;
    const set = S.picks.get(code) ?? new Set<Side>();
    if (s === 'both') { if (set.size === 2) set.clear(); else SIDES.forEach(x => set.add(x)) } else if (set.has(s)) set.delete(s); else set.add(s);
    if (set.size) S.picks.set(code, set); else S.picks.delete(code);
    S.picks = new Map([...S.picks].sort((a, b) => a[0].localeCompare(b[0])));
  };
  pop.addEventListener('click', e => {
    e.stopPropagation();
    const t = e.target as HTMLElement, b = t.closest('button') as HTMLButtonElement | null;
    if (!b || b.disabled) return;
    if (b.dataset.x !== undefined || b.dataset.cancel !== undefined) { closeBrokerPicker(); return }
    if (b.dataset.apply !== undefined) {
      const out: BrokerPick = S.cls ? { cls: S.cls, sides: SIDES.filter(s => S.sides.has(s)), keys: [] }
        : { cls: null, sides: [...SIDES], keys: [...S.picks].flatMap(([c, set]) => SIDES.filter(s => set.has(s)).map(s => `${c}-${s}`)) };
      closeBrokerPicker(); o.apply(out); return;
    }
    if (b.dataset.clear !== undefined) { S.picks.clear(); S.cls = null; S.sides = new Set(SIDES); S.note = '' }
    else if (b.dataset.cls !== undefined) { const k = (b.dataset.cls || null) as BrokerClass | null; S.note = k && S.picks.size ? PW.byClass : ''; S.cls = k; if (k) S.picks.clear() }
    else if (b.dataset.cs) { const s = b.dataset.cs as Side; if (S.sides.has(s) && S.sides.size > 1) S.sides.delete(s); else S.sides.add(s) }
    else if (b.dataset.both) toggle(b.dataset.both, 'both');
    else if (b.dataset.s && b.dataset.code) toggle(b.dataset.code, b.dataset.s as Side);
    else if (b.dataset.rm) { S.picks.delete(b.dataset.rm); S.note = '' }
    else return;
    paint();
  });
  const inp = $('.bpk-q input') as HTMLInputElement;
  inp.addEventListener('input', () => { S.q = inp.value; paintList() });
  pop.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeBrokerPicker(); return }
    if (e.key !== 'Tab') return;
    const f = [...pop.querySelectorAll<HTMLElement>('button:not([disabled]),input')].filter(x => x.offsetParent !== null);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement as HTMLElement), n = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === f.length - 1 ? 0 : i + 1);
    e.preventDefault(); f[n].focus();
  });
  paint();
  // centred at every open, kept inside the window; the head drags it
  const at = (x: number, y: number) => {
    const w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.round(Math.max(8, Math.min(innerWidth - w - 8, x))) + 'px'; pop.style.top = Math.round(Math.max(8, Math.min(innerHeight - h - 8, y))) + 'px';
  };
  at((innerWidth - pop.offsetWidth) / 2, (innerHeight - pop.offsetHeight) / 2);
  const hd = $('.bpk-hd');
  hd.addEventListener('pointerdown', e => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const r = pop.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    hd.setPointerCapture(e.pointerId); pop.classList.add('drag');
    hd.onpointermove = m => at(m.clientX - dx, m.clientY - dy);
    hd.onpointerup = hd.onpointercancel = () => { hd.onpointermove = null; pop.classList.remove('drag') };
  });
  const guard = (e: Event) => { if (!pop.contains(e.target as Node) && !o.owner.contains(e.target as Node)) closeBrokerPicker(false) };
  const keep = () => { const r = pop.getBoundingClientRect(); at(r.left, r.top) };
  document.addEventListener('pointerdown', guard, true); addEventListener('resize', keep);
  open = { pop, owner: o.owner, guard, keep };
  o.owner.setAttribute('aria-expanded', 'true');
  if (matchMedia('(pointer: fine)').matches) inp.focus({ preventScroll: true });
}
