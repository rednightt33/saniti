/* ==========================================================================
   EXEC-FL-UPDATE F3 / F4 ("box A"; the user 2026-12-15: UD267 = A "Opsi A alright", the groups "retail heavy atau insti
   heavy bisa toggle D F atau both. kalau ini dipilih maka akan wipe out selected broker. insti dan retail jangan di reveal
   broker listnya"; the mockup EXEC-FL-UPDATE_UD260_mockup.html). A chosen broker list where each broker carries its own
   investor type (F, D or F+D), or a list of groups (Institutional-heavy, Retail-heavy) each with its type:
   - one row per broker or group: its code (a group its name, "broker group (list not shown)"), the broker's name, the
     F / D / F+D choice (the Terminal pill segment), the legend x to take it off;
   - "+ Add broker": a list with a search, the groups first, then the brokers not on the list (an exact code first); a pick starts at F+D;
   - a group taken replaces the chosen brokers, and a broker the groups; a line under the list says what was removed.
   The value is a list of shared/broker-entries.ts entries ("AK:F", "@inst:D"). A legacy list (codes only) is shown with each
   broker at the type its Investor type row meant (toTyped), so the numbers stay the same. No formula here.
   ========================================================================== */
import { GROUPS, GROUP_IDS, PICK_TYPES, TYPE_WORD, entryString, parseList, toTyped, type PickEntry, type PickType } from '../../../shared/broker-entries';
import { floatAt } from '../ui/floatPlace';

export interface TypedPickerOptions {
  /** the list as saved (typed, legacy codes, or a token) */
  value: unknown;
  /** the Investor type row's investors (a legacy list's meaning) */
  investors?: unknown;
  /** the broker codes the ticker has */
  brokers: () => string[];
  /** a broker's name (empty while the names load) */
  nameOf?: (code: string) => string;
  /** a broker's class of IDX_Broker_Profile ("Institutional-heavy"; null for none or while it loads): the dot of its row in
      the list (EXEC-TERMINAL-REFINE R9) */
  classOf?: (code: string) => string | null | undefined;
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
const TYPE_BTN: Record<PickType, string> = TYPE_WORD;   // A10-05: one word for each type everywhere (shared/broker-entries.ts)
/** a class of IDX_Broker_Profile as the key of its dot's colour (the broker filter's, flow.ts CLS_KEY) */
const CLS_KEY: Record<string, string> = { 'Institutional-heavy':'inst', 'Retail-heavy':'ret', 'Mixed':'mixed', 'Niche':'niche' };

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
  /* EXEC-TERMINAL-REFINE R9 (the user 2026-12-15: "Kita akan gunakan opsi 1 ya ... untuk menu-menu kalau kita menambahkan
     broker saja"): a broker of the list as the Terminal's broker filter shows it (flow.ts makeFilter, grid and mono): the
     dot of its class (when the classes are known), the code, the name in grey cut with "…", two columns; a press adds it */
  const dots = () => !!o.classOf && o.brokers().some(b => !!CLS_KEY[o.classOf!(b) || '']);
  const brokerOpt = (b: string, dot: boolean) => { const nm = o.nameOf?.(b) || '', k = o.classOf?.(b) || '';
    return `<button type="button" class="btp-o btp-b" data-add="${esc(b)}" title="${esc(nm ? `${b} · ${nm}` : b)}">${dot ? `<i class="fl-dot k-${CLS_KEY[k] || 'none'}" title="${esc(k || 'No class')}"></i>` : ''}<span class="btp-c">${esc(b)}</span>${nm ? `<em class="fl-nm">${esc(nm)}</em>` : ''}</button>` };
  function draw(focus?: string) {
    const rows = list.map((e, i) => {
      const nm = e.group ? 'list not shown' : o.nameOf?.(e.code!) || '';   // A5-03, A9-05: words that fit the row (the name says it is a group)
      return `<div class="btp-row${e.group ? ' grp' : ''}" data-i="${i}"><span class="btp-code">${esc(name(e))}</span><span class="btp-name"${nm ? ` title="${esc(nm)}"` : ''}>${esc(nm)}</span>`
        /* A10-04, A10-08: the dialog's own pill segment (seg-pill) and the Terminal's remove icon (the legend's x) */
        + `<span class="seg-pill btp-seg" role="group" aria-label="${esc(name(e))} investor type">${PICK_TYPES.map(t => `<button type="button" data-i="${i}" data-t="${t}" data-text="${TYPE_BTN[t]}" title="${TYPE_TITLE[t]}" aria-pressed="${e.type === t}"${e.type === t ? ' class="active"' : ''}>${TYPE_BTN[t]}</button>`).join('')}</span>`
        + `<button type="button" class="btp-x" data-rm="${i}" aria-label="Remove ${esc(name(e))}" title="Remove">${X_ICON()}</button></div>`;
    }).join('');
    const have = new Set(list.map(e => e.group ? '@' + e.group : e.code)), q = query.trim().toUpperCase(), dot = open && dots();
    const groups = o.groups === false ? [] : GROUP_IDS.filter(g => !have.has('@' + g) && (!q || GROUPS[g].label.toUpperCase().includes(q)));
    /* A6-01: typed "AN" puts AN first (an exact code, then codes that start with it, then codes and names holding it) */
    const brokers = o.brokers().filter(b => !have.has(b) && (!q || b.includes(q) || (o.nameOf?.(b) || '').toUpperCase().includes(q)))
      .map((b, k) => [b, k] as const).sort((x, y) => (q ? rank(x[0], q) - rank(y[0], q) : 0) || x[1] - y[1]).map(x => x[0]);
    const pop = !open ? '' : `<div class="btp-pop pf-win pf-fixed" role="dialog" aria-label="Add to ${esc(label)}"><input class="btp-q" type="search" placeholder="Search code or name" aria-label="Search brokers by code or name" value="${esc(query)}">`
      + `<div class="btp-l pf-body">${groups.length ? `<div class="btp-h">Groups</div>${groups.map(g => `<button type="button" class="btp-o grp" data-add="@${g}"><b>${esc(GROUPS[g].label)}</b><span>replaces chosen brokers</span></button>`).join('')}` : ''}`
      + `<div class="btp-h">Brokers</div>${brokers.length ? `<div class="btp-grid">${brokers.map(b => brokerOpt(b, dot)).join('')}</div>` : `<div class="btp-none">${q ? `No broker matches “${esc(query)}”` : 'No more brokers'}</div>`}</div></div>`;
    host.innerHTML = `${rows}<button type="button" class="btp-add" data-open aria-expanded="${open}"${full() ? ` disabled title="At most ${o.max}"` : ''}>+ Add broker</button>${pop}`
      + (msg ? `<div class="btp-msg" role="status">${esc(msg)}</div>` : '')
      + `<div class="btp-hint">F = Foreign, D = Domestic, ${TYPE_WORD.FD} = both. A new broker or group starts at ${TYPE_WORD.FD}.</div>`;
    if (open) place();
    if (focus) (host.querySelector(focus) as HTMLElement | null)?.focus({ preventScroll:true });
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
    if (ev.key === 'Enter' && (ev.target as HTMLElement).classList.contains('btp-q')) { ev.preventDefault();
      const q = query.trim().toUpperCase(), codes = [...host.querySelectorAll<HTMLButtonElement>('.btp-o:not(.grp)')], grp = [...host.querySelectorAll<HTMLButtonElement>('.btp-o.grp')];
      const pick = codes.find(b => rank(b.dataset.add!, q) <= 1) ?? grp.find(b => !!q && b.textContent!.toUpperCase().startsWith(q)) ?? codes[0] ?? grp[0];
      pick?.click() }
  });
  /* ERRORS M760 (A5-01, A9-04): the "+ Add broker" list is fixed over the page under its button, kept whole inside the
     window (ui/floatPlace.ts), and follows the button when the window or a box around it scrolls or resizes */
  function place() { const pop = host.querySelector('.btp-pop') as HTMLElement | null, add = host.querySelector('.btp-add') as HTMLElement | null; if (pop && add) floatAt(pop, add, { align:'left' }) }
  const follow = (e?: Event) => {
    if (!host.isConnected) { removeEventListener('resize', follow); removeEventListener('scroll', follow, true); return }
    if (open && !(e?.target instanceof Node && host.querySelector('.btp-pop')?.contains(e.target))) place() };
  addEventListener('resize', follow); addEventListener('scroll', follow, true);
  draw();
  return host;
}
/** how well a broker code matches the typed text: 0 the code itself, 1 a code that starts with it, 2 the rest */
const rank = (code: string, q: string) => !q ? 2 : code === q ? 0 : code.startsWith(q) ? 1 : 2;
/** the Terminal's remove icon (the legend's, index.html #volX), the text x where the page has none (tests) */
const X_ICON = () => (typeof document !== 'undefined' && document.getElementById('volX')?.innerHTML) || '×';
/** the words of a list on a legend or a summary: "AK F, BK D", "Institutional-heavy D"; at most `n` named, then "+k" */
export function typedSummary(value: unknown, investors: unknown, n = 3): string {
  const l = shownEntries(value, investors).map(e => `${e.group ? GROUPS[e.group].label : e.code} ${TYPE_WORD[e.type ?? 'FD']}`);
  return !l.length ? 'None' : l.length <= n ? l.join(', ') : `${l.slice(0, n).join(', ')} +${l.length - n}`;
}
