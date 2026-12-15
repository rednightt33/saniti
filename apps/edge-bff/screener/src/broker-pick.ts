/* EXEC-SCREENER-BROKER-PICK (user 2026-11-08: "drop-down brokers harus ada opsi selected all dan clear. User bisa pilih
   multiple brokers"): a flow indicator's broker list chosen from the brokers the publisher writes for the Terminal
   (ref/brokers, IDX_Broker_Profile: code, name, domicile), not typed. The screener-worker reads that file and puts the
   list in the catalog (data.brokers), so the page reads it on its own origin (its CSP allows no bucket). The field keeps a hidden input with the caller's
   own attributes (data-ai / data-ap, data-c / data-p), so each caller's change handler reads it with paramFieldValue as
   before; the list opens over the page, searchable, with Select all and Clear. Derived from the published list: a new
   broker needs no change here. */
import { LIST_SEP, listOf, type EntryParam } from './entries.ts';
import { esc } from './format.ts';
import { ctx } from './state.ts';
import type { ParamValue } from './core/contract.ts';
import type { BrokerRef } from './core/contract.ts';
import { GROUPS, GROUP_IDS, PICK_TYPES, TYPE_WORD, entryLabel, entryString, parseList, toTyped, type GroupId, type PickType } from '../../shared/broker-entries.ts';
import { anyClass, brokerRow, brokerTitle } from '../../shared/broker-picker.ts';

let list: BrokerRef[] | null = null, from: unknown = null;
/** the catalog's broker list (null before the catalog has come; [] when the publication has none) */
function load(): Promise<void> {
  const cat = ctx.catalog;
  if (cat && cat !== from) { from = cat; list = [...(cat.data?.brokers || [])].filter(b => b.code).sort((a, b) => a.code.localeCompare(b.code)) }
  return Promise.resolve();
}
const nameOf = (code: string) => list?.find(b => b.code === code)?.name || '';
/** whether the published list names a broker's class (the catalog's `cls`): its rows then carry the class dot */
const dots = () => anyClass(list || []);
/** a row's hover: code and name, and the broker's domicile where the list gives it ("AK · UBS Sekuritas Indonesia · Foreign") */
const rowTitle = (b: BrokerRef) => [brokerTitle(b), b.type].filter(Boolean).join(' · ');

/** the field: a button that shows the chosen codes, and the hidden input the caller's handler reads */
export function brokerPickHtml(p: EntryParam, v: ParamValue | undefined, attrs: string, label: string, title: string, invalid = false): string {
  void load();
  const codes = listOf(v), max = p.count?.max ?? null;
  const shown = shownText(codes), words = codes.map(entryLabel);
  /* EXEC-FL-UPDATE F5 (UD267 = A, UD269 = A): a typed list (the registry's `typed`) gives each broker its investor type or
     names a group (shared/broker-entries.ts); `data-key` finds its Investor type field (a legacy list's meaning) */
  return `<span class="bpk" data-bpk="${esc(attrs)}"${max != null ? ` data-max="${max}"` : ''}${p.typed ? ` data-typed="1" data-key="${esc(p.key)}"` : ''}><input type="hidden" value="${esc(codes.join(','))}" ${attrs}>`
    + `<button type="button" class="sel bpk-btn${codes.length ? '' : ' ph'}" data-bpkopen aria-haspopup="listbox" aria-expanded="false" aria-label="${esc(label)}: ${esc(codes.length ? words.join(', ') : 'none chosen')}"${invalid ? ' aria-invalid="true"' : ''} title="${esc([title, codes.map(c => `${entryLabel(c)} ${c.startsWith('@') ? '' : nameOf(c.split(':')[0])}`.trim()).join('\n')].filter(Boolean).join('\n'))}">${esc(shown)}</button></span>`;
}

/* ---- the open list ------------------------------------------------------------------------------------------ */
let pop: HTMLElement | null = null, key = '', scope = '', chosen = new Set<string>(), q = '', maxN: number | null = null, opener: HTMLElement | null = null;
/* a typed list: each chosen broker or group ("@inst") with its type, in the order chosen; the line that says what a group
   or a broker replaced */
let typed = false, types = new Map<string, PickType>(), note = '';
/** the Investor type field beside a typed list (the same caller attributes, its key with "investors"): a legacy list's
    meaning, so a saved list keeps its numbers */
function investorsBeside(f: HTMLElement): string[] | null {
  const inp = f.querySelector<HTMLInputElement>('input[type="hidden"]'), k = f.dataset.key || ''; if (!inp || !k) return null;
  const at = [...inp.attributes].find(a => a.value === k)?.name, ik = k.replace(/(brokers|list)$/, 'investors');
  if (!at) return null;
  const same = [...inp.attributes].filter(a => a.name !== at && a.name.startsWith('data-') && a.name !== 'data-k').map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
  const boxes = [...document.querySelectorAll<HTMLInputElement>(`input[type="checkbox"][${at}="${CSS.escape(ik)}"]${same}`)];
  return boxes.length ? boxes.filter(b => b.checked).map(b => b.dataset.mv || '') : null;
}
const idOf = (code: string) => code;
const typedValue = () => [...types].map(([id, t]) => entryString(id.startsWith('@') ? { group:id.slice(1) as GroupId, type:t } : { code:id, type:t }));
const SCOPES = ['.pe6', '.qwin', '#condList'];
/** the field again after its owner redrew (a row, a card, the header box): the same attributes in the same place */
function field(): HTMLElement | null {
  const root = scope ? document.querySelector(scope) : document;
  return root?.querySelector<HTMLElement>(`[data-bpk="${CSS.escape(key)}"]`) ?? null;
}
function shownList(): BrokerRef[] {
  const s = q.trim().toLowerCase();
  return (list || []).filter(b => !s || b.code.toLowerCase().includes(s) || (b.name || '').toLowerCase().includes(s));
}
/** a typed list's choice: a mini choice of F, D and Both beside a chosen broker or group */
/* A10-09, A10-05 (check round agents_20261215-flupdate-r1): the page's own segmented control (.seg.sm, selected .on) and
   the one word of each type used everywhere (TYPE_WORD: F, D, F+D) */
const segHtml = (id: string) => { const t = types.get(id); return t ? `<span class="seg sm bpk-t" role="group" aria-label="${esc(id.startsWith('@') ? GROUPS[id.slice(1) as GroupId].label : id)} investor type">${PICK_TYPES.map(x =>
  `<button type="button" data-bpkt="${esc(id)}" data-t="${x}" aria-pressed="${t === x}"${t === x ? ' class="on"' : ''}>${TYPE_WORD[x]}</button>`).join('')}</span>` : '' };
function drawTyped() {
  const L = shownList(), full = maxN != null && types.size >= maxN, s = q.trim().toLowerCase();
  const gs = GROUP_IDS.filter(g => !s || GROUPS[g].label.toLowerCase().includes(s));
  const groups = gs.length ? `<div class="bpk-h">Groups · replace the chosen brokers</div>${gs.map(g => { const id = '@' + g, on = types.has(id);
    return `<div class="bpk-o bpk-g${on ? ' on' : ''}"><label><input type="checkbox" data-bpkg="${g}"${on ? ' checked' : ''}><b>${esc(GROUPS[g].label)}</b><span title="A group of brokers; its list is not shown">list not shown</span></label>${segHtml(id)}</div>` }).join('')}` : '';
  const body = list == null ? '<div class="bpk-none">Loading brokers…</div>'
    : !list.length ? `<div class="bpk-none">The broker list is not published yet: the screen still runs on the Terminal's default brokers.</div>`
    : !L.length ? `<div class="bpk-none">No broker matches “${esc(q)}”</div>`
    /* EXEC-TERMINAL-REFINE R9 (option 1): the broker as every add-broker menu shows it (brokerRow: class dot, code, grey
       name cut with "…"); one column here, for the F / D / F+D choice of a chosen row */
    : L.map(b => { const on = types.has(b.code), off = !on && full;
      return `<div class="bpk-o${off ? ' off' : ''}${on ? ' on' : ''}"><label class="brow" title="${esc(rowTitle(b))}"><input type="checkbox" data-bpkc="${esc(b.code)}"${on ? ' checked' : ''}${off ? ' disabled' : ''}>${brokerRow(b, dots())}</label>${segHtml(b.code)}</div>` }).join('');
  const l = pop!.querySelector('.bpk-l')!; l.classList.remove('brow-grid');
  l.innerHTML = groups + `<div class="bpk-h">Brokers · F = Foreign, D = Domestic, ${TYPE_WORD.FD} = both</div>` + body + (note ? `<div class="bpk-note" role="status">${esc(note)}</div>` : '');
  pop!.querySelector('.bpk-n')!.textContent = `${types.size} chosen${maxN != null ? ` · at most ${maxN}` : ''}`;
}
/** a typed pick: a group clears the brokers, a broker the groups (the user's rule); a new one starts at Both */
function pickTyped(id: string, on: boolean) {
  if (!on) { types.delete(id); note = ''; return }
  const g = id.startsWith('@'), gone = [...types.keys()].filter(x => x.startsWith('@') !== g);
  for (const x of gone) types.delete(x);
  note = gone.length ? `${gone.map(x => x.startsWith('@') ? GROUPS[x.slice(1) as GroupId].label : x).join(', ')} removed: ${g ? 'a group replaces the chosen brokers' : 'brokers replace the groups'}.` : '';
  if (!types.has(id) && (maxN == null || types.size < maxN)) types.set(id, 'FD');   // A6-04: Select all keeps a chosen type
}
function draw() {
  if (!pop) return;
  if (typed) { drawTyped(); return }
  const L = shownList(), full = maxN != null && chosen.size >= maxN;
  const body = list == null ? '<div class="bpk-none">Loading brokers…</div>'
    : !list.length ? `<div class="bpk-none">The broker list is not published yet: the screen still runs on the Terminal's default brokers.</div>`
    : !L.length ? `<div class="bpk-none">No broker matches “${esc(q)}”</div>`
    /* EXEC-TERMINAL-REFINE R9 (option 1): class dot, code, grey name cut with "…", two columns (the Terminal's filter) */
    : L.map(b => { const on = chosen.has(b.code), off = !on && full;
      return `<label class="bpk-o brow${off ? ' off' : ''}" title="${esc(rowTitle(b))}"><input type="checkbox" data-bpkc="${esc(b.code)}"${on ? ' checked' : ''}${off ? ' disabled' : ''}>${brokerRow(b, dots())}</label>` }).join('');
  const l = pop.querySelector('.bpk-l')!; l.classList.toggle('brow-grid', L.length > 0);
  l.innerHTML = body;
  pop.querySelector('.bpk-n')!.textContent = `${chosen.size} selected${maxN != null ? ` · at most ${maxN}` : ''}`;
}
function commit() {
  const f = field(), inp = f?.querySelector<HTMLInputElement>('input[type="hidden"]');
  if (!inp) return;
  // in the published list's order (by code), as a list param keeps its order stable; a typed list in the order chosen
  const codes = typed ? typedValue() : [...chosen].sort();
  inp.value = codes.join(',');
  inp.dispatchEvent(new Event('change', { bubbles:true }));
  // an owner that keeps its field (the header box updates in place) shows the choice too
  const btn = field()?.querySelector<HTMLElement>('[data-bpkopen]');
  if (btn) { btn.textContent = shownText(codes); btn.classList.toggle('ph', !codes.length) }
}
const shownText = (codes: string[]) => { const w = codes.map(entryLabel); return w.length ? (w.length <= 3 ? w.join(', ') : `${w.slice(0, 3).join(', ')} +${w.length - 3}`) : 'Choose brokers' };
function place() {
  if (!pop) return;
  const btn = field()?.querySelector<HTMLElement>('[data-bpkopen]'); if (!btn) { close(false); return }
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  const x = Math.min(Math.max(8, r.left), innerWidth - w - 8);
  let y = r.bottom + 4; if (y + h > innerHeight - 8 && r.top - h - 4 > 8) y = r.top - h - 4;
  pop.style.left = x + 'px'; pop.style.top = Math.max(8, y) + 'px';
}
function open(btn: HTMLElement) {
  const f = btn.closest<HTMLElement>('[data-bpk]'); if (!f) return;
  close(false);
  key = f.dataset.bpk || ''; scope = SCOPES.find(s => f.closest(s)) || ''; opener = btn;
  maxN = f.dataset.max != null ? Number(f.dataset.max) : null;
  chosen = new Set(listOf(f.querySelector<HTMLInputElement>('input[type="hidden"]')?.value.split(',').join(LIST_SEP) || ''));
  typed = f.dataset.typed === '1'; note = '';
  types = new Map(typed ? parseList(toTyped([...chosen], investorsBeside(f) ?? ['Foreign', 'Domestic'])).map(e => [e.group ? '@' + e.group : idOf(e.code!), e.type ?? 'FD'] as [string, PickType]) : []);
  q = '';
  pop = document.createElement('div'); pop.className = 'bpk-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Choose brokers');
  pop.innerHTML = `<label class="searchbox bpk-q"><input type="text" placeholder="Search code or name" autocomplete="off" spellcheck="false" aria-label="Search brokers"></label>
    <div class="bpk-a"><button type="button" class="link" data-bpkall>Select all</button><button type="button" class="link" data-bpkclear>Clear</button><span class="bpk-n"></span></div>
    <div class="bpk-l" role="listbox" aria-multiselectable="true"></div>
    <div class="bpk-f"><button type="button" class="btn sm" data-bpkdone>Done</button></div>`;
  document.body.appendChild(pop);
  btn.setAttribute('aria-expanded', 'true');
  draw(); place();
  const qi = pop.querySelector<HTMLInputElement>('.bpk-q input')!;
  qi.addEventListener('input', () => { q = qi.value; draw() });
  /* A6-05: Enter takes the best match (the code itself, then a code that starts with the text, then the first shown), as
     the Terminal's box A does */
  qi.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault();
    const s = q.trim().toUpperCase(), L = shownList(); if (!L.length) return;
    const best = L.find(b => b.code === s) ?? L.find(b => b.code.startsWith(s)) ?? L[0];
    if (typed) pickTyped(best.code, true); else if (maxN == null || chosen.size < maxN) chosen.add(best.code);
    q = ''; qi.value = ''; draw(); commit() });
  qi.focus();
}
function close(back = true) {
  if (!pop) return;
  pop.remove(); pop = null;
  const btn = field()?.querySelector<HTMLElement>('[data-bpkopen]'); btn?.setAttribute('aria-expanded', 'false');
  if (back) (btn || opener)?.focus({ preventScroll:true });
}
export const brokerPickOpen = () => !!pop;

let bound = false;
/** one set of page listeners (the fields are redrawn often; their list is one, over the page) */
export function bindBrokerPick() {
  if (bound) return; bound = true;
  // capture: the row under the button is never added, the card never toggled, by a click meant for the list
  document.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const b = t.closest<HTMLElement>('[data-bpkopen]');
    if (b) { e.preventDefault(); e.stopPropagation(); pop && field()?.contains(b) ? close() : open(b); return }
    if (!pop || !pop.contains(t)) return;
    const tb = t.closest<HTMLElement>('[data-bpkt]');
    if (tb && typed) { types.set(tb.dataset.bpkt!, tb.dataset.t as PickType); draw(); commit(); (pop.querySelector(`[data-bpkt="${CSS.escape(tb.dataset.bpkt!)}"][data-t="${tb.dataset.t}"]`) as HTMLElement | null)?.focus(); return }
    if (t.closest('[data-bpkall]')) { if (typed) { for (const x of shownList()) pickTyped(x.code, true) } else for (const x of shownList()) { if (maxN != null && chosen.size >= maxN) break; chosen.add(x.code) } draw(); commit(); return }
    if (t.closest('[data-bpkclear]')) { chosen.clear(); types.clear(); note = ''; draw(); commit(); return }
    if (t.closest('[data-bpkdone]')) { close(); return }
  }, true);
  document.addEventListener('change', e => {
    const t = e.target as HTMLInputElement;
    if (!pop || !pop.contains(t) || !(t.dataset.bpkc || t.dataset.bpkg)) return;
    e.stopPropagation();
    if (typed) pickTyped(t.dataset.bpkg ? '@' + t.dataset.bpkg : t.dataset.bpkc!, t.checked);
    else t.checked ? chosen.add(t.dataset.bpkc!) : chosen.delete(t.dataset.bpkc!);
    const sel = t.dataset.bpkg ? `[data-bpkg="${CSS.escape(t.dataset.bpkg)}"]` : `[data-bpkc="${CSS.escape(t.dataset.bpkc!)}"]`;
    draw(); commit();
    (pop.querySelector(sel) as HTMLElement | null)?.focus({ preventScroll:true });   // A6-05: the redrawn list keeps the focus where it was
  }, true);
  // a press outside the list closes it (the choices are already applied); inside it, nothing behind it hears it
  document.addEventListener('pointerdown', e => {
    if (!pop) return;
    const t = e.target as HTMLElement;
    if (pop.contains(t)) { e.stopPropagation(); return }
    if (!t.closest('[data-bpkopen]')) close(false);
  }, true);
  document.addEventListener('mousedown', e => { if (pop?.contains(e.target as Node)) e.stopPropagation() }, true);
  document.addEventListener('keydown', e => { if (pop && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close() } }, true);
  addEventListener('resize', () => place());
  document.addEventListener('scroll', e => { if (pop && !pop.contains(e.target as Node)) place() }, true);
}
