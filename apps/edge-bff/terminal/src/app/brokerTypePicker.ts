/* ==========================================================================
   EXEC-FL-UPDATE F3 / F4 ("box A"; the user 2026-12-15: UD267 = A "Opsi A alright", the groups "retail heavy atau insti
   heavy bisa toggle D F atau both. kalau ini dipilih maka akan wipe out selected broker. insti dan retail jangan di reveal
   broker listnya"; the mockup EXEC-FL-UPDATE_UD260_mockup.html). A chosen broker list where each broker carries its own
   investor type (F, D or Both), or a list of groups (Institutional-heavy, Retail-heavy) each with its type:
   - one row per broker or group: its code (a group its name, "broker group (list not shown)"), the broker's name, the
     F / D / Both choice, a × to take it off;
   - "+ Add broker": a list with a search, the groups first, then the brokers not on the list; a pick starts at Both;
   - a group taken replaces the chosen brokers, and a broker the groups; a line under the list says what was removed.
   The value is a list of shared/broker-entries.ts entries ("AK:F", "@inst:D"). A legacy list (codes only) is shown with each
   broker at the type its Investor type row meant (toTyped), so the numbers stay the same. No formula here.
   ========================================================================== */
import { GROUPS, GROUP_IDS, PICK_TYPES, TYPE_WORD, entryString, parseList, toTyped, type PickEntry, type PickType } from '../../../shared/broker-entries';

export interface TypedPickerOptions {
  /** the list as saved (typed, legacy codes, or a token) */
  value: unknown;
  /** the Investor type row's investors (a legacy list's meaning) */
  investors?: unknown;
  /** the broker codes the ticker has */
  brokers: () => string[];
  /** a broker's name (empty while the names load) */
  nameOf?: (code: string) => string;
  /** at most this many entries */
  max?: number;
  /** groups offered (a list of lines, FL23/FL52, takes them too) */
  groups?: boolean;
  /** the list's label, for the controls' names */
  label?: string;
  onChange: (list: string[]) => void;
}
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]!));
const TYPE_TITLE: Record<PickType, string> = { F:'Foreign trades only', D:'Domestic trades only', FD:'Foreign and domestic trades' };
const TYPE_BTN: Record<PickType, string> = { F:'F', D:'D', FD:'Both' };

/** the entries a value shows: typed as it is; a legacy list at its Investor type row's type; a token or nothing none */
export function shownEntries(value: unknown, investors: unknown): PickEntry[] {
  return Array.isArray(value) ? parseList(toTyped(value, investors)) : [];
}

export function typedPicker(o: TypedPickerOptions): HTMLElement {
  const host = document.createElement('div'); host.className = 'btp';
  let list: PickEntry[] = shownEntries(o.value, o.investors), open = false, query = '', msg = '';
  const label = o.label || 'Brokers', name = (e: PickEntry) => e.group ? GROUPS[e.group].label : String(e.code);
  const commit = () => o.onChange(list.map(entryString));
  const full = () => o.max !== undefined && list.length >= o.max;
  function draw(focus?: string) {
    const rows = list.map((e, i) => {
      const nm = e.group ? 'broker group (list not shown)' : o.nameOf?.(e.code!) || '';
      return `<div class="btp-row${e.group ? ' grp' : ''}" data-i="${i}"><span class="btp-code">${esc(name(e))}</span><span class="btp-name"${nm ? ` title="${esc(nm)}"` : ''}>${esc(nm)}</span>`
        + `<span class="btp-seg" role="group" aria-label="${esc(name(e))} investor type">${PICK_TYPES.map(t => `<button type="button" data-i="${i}" data-t="${t}" title="${TYPE_TITLE[t]}" aria-pressed="${e.type === t}"${e.type === t ? ' class="on"' : ''}>${TYPE_BTN[t]}</button>`).join('')}</span>`
        + `<button type="button" class="btp-x" data-rm="${i}" aria-label="Remove ${esc(name(e))}" title="Remove">×</button></div>`;
    }).join('');
    const have = new Set(list.map(e => e.group ? '@' + e.group : e.code)), q = query.trim().toUpperCase();
    const groups = o.groups === false ? [] : GROUP_IDS.filter(g => !have.has('@' + g) && (!q || GROUPS[g].label.toUpperCase().includes(q)));
    const brokers = o.brokers().filter(b => !have.has(b) && (!q || b.includes(q) || (o.nameOf?.(b) || '').toUpperCase().includes(q)));
    const pop = !open ? '' : `<div class="btp-pop" role="dialog" aria-label="Add to ${esc(label)}"><input class="btp-q" type="search" placeholder="Search broker code…" aria-label="Search brokers" value="${esc(query)}">`
      + `<div class="btp-l">${groups.length ? `<div class="btp-h">Groups</div>${groups.map(g => `<button type="button" class="btp-o grp" data-add="@${g}"><b>${esc(GROUPS[g].label)}</b><span>replaces chosen brokers</span></button>`).join('')}` : ''}`
      + `<div class="btp-h">Brokers</div>${brokers.length ? brokers.map(b => `<button type="button" class="btp-o" data-add="${esc(b)}"><b>${esc(b)}</b><span>${esc(o.nameOf?.(b) || '')}</span></button>`).join('') : `<div class="btp-none">${q ? `No broker matches “${esc(query)}”` : 'No more brokers'}</div>`}</div></div>`;
    host.innerHTML = `${rows}<button type="button" class="btp-add" data-open aria-expanded="${open}"${full() ? ` disabled title="At most ${o.max}"` : ''}>+ Add broker</button>${pop}`
      + (msg ? `<div class="btp-msg" role="status">${esc(msg)}</div>` : '')
      + `<div class="btp-hint">F = Foreign, D = Domestic, Both = both. A new broker or group starts at Both.</div>`;
    if (focus) (host.querySelector(focus) as HTMLElement | null)?.focus();
  }
  host.addEventListener('click', ev => {
    const b = (ev.target as HTMLElement).closest('button') as HTMLButtonElement | null; if (!b || !host.contains(b)) return;
    ev.stopPropagation();
    if (b.dataset.t) { const i = Number(b.dataset.i); list[i] = { ...list[i], type:b.dataset.t as PickType }; commit(); draw(`button[data-i="${i}"][data-t="${b.dataset.t}"]`); return }
    if (b.dataset.rm) { list.splice(Number(b.dataset.rm), 1); msg = ''; commit(); draw('.btp-add'); return }
    if (b.hasAttribute('data-open')) { open = !open; query = ''; draw(open ? '.btp-q' : '.btp-add'); return }
    const add = b.dataset.add;
    if (add) {
      const g = add.startsWith('@'), gone = list.filter(e => !!e.group !== g);
      list = list.filter(e => !!e.group === g);
      msg = gone.length ? (g ? `${gone.map(name).join(', ')} removed: a group replaces the chosen brokers.` : `${gone.map(name).join(', ')} removed: brokers replace the groups.`) : '';
      list.push(g ? { group:add.slice(1) as PickEntry['group'], type:'FD' } : { code:add, type:'FD' });
      open = false; query = ''; commit(); draw('.btp-add');
    }
  });
  host.addEventListener('input', ev => {
    const t = ev.target as HTMLInputElement; if (!t.classList.contains('btp-q')) return;
    query = t.value; const at = t.selectionStart; draw('.btp-q'); const q2 = host.querySelector('.btp-q') as HTMLInputElement | null; if (q2 && at !== null) q2.setSelectionRange(at, at);
  });
  host.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && open) { ev.stopPropagation(); open = false; draw('.btp-add'); return }
    if (ev.key === 'Enter' && (ev.target as HTMLElement).classList.contains('btp-q')) { ev.preventDefault(); (host.querySelector('.btp-o') as HTMLButtonElement | null)?.click() }
  });
  draw();
  return host;
}
/** the words of a list on a legend or a summary: "AK F, BK D", "Institutional-heavy D"; at most `n` named, then "+k" */
export function typedSummary(value: unknown, investors: unknown, n = 3): string {
  const l = shownEntries(value, investors).map(e => `${e.group ? GROUPS[e.group].label : e.code} ${TYPE_WORD[e.type ?? 'FD']}`);
  return !l.length ? 'None' : l.length <= n ? l.join(', ') : `${l.slice(0, n).join(', ')} +${l.length - n}`;
}
