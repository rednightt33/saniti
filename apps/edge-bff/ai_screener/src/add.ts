/* The window of the "+" at the end of "Understood as" (EXEC UD1175 A; the pictures the user approved on 2027-01-02): any indicator by its name, a stock, a sector or an index, put beside what an answer was understood as, with no model. What an indicator becomes, a condition of a list or a column of a
   table, is the service's (apps/screener-table/src/parts.ts). And the window to choose brokers by their codes, each with whose clients, as the Broker P&L and the Leaderboard have it. A file of its own: asked for by the first press. */
import { byCode, openBrokerPicker, type Side } from '../../shared/broker-picker.ts';
import { rankSearch, searchCache } from '../../shared/indicator-search.ts';
import type { Adds, Change } from './api.ts';
import { esc } from './bits.ts';
import { closeFloat, float } from './float.ts';
import { matching, type Kind, type Name } from './names.ts';
import { LIST, nameRow } from './parts.ts';

const FOOT = '<small>Updates instantly. No AI, no cost.</small>', KINDS: [Kind, string, string][] = [['stock', 'Stocks', 'Search stocks'], ['sector', 'Sector', 'Search sectors'], ['index', 'Index', 'Search indices']], LOOK = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M7.5 3l-3 3 3 3"/></svg>';
type Ind = Adds['all'][number];
const indRow = (x: Ind): string => `<button type="button" data-i="${esc(x.i)}">${esc(x.n)}<span class="g r">${esc(x.sub)}</span></button>`;
/** what the window shows: nothing typed, the usual ones and the kinds of lists; typed, the indicators and the names that fit, a name that is what was typed first; of one kind, its names */
export function listed(a: Adds, names: readonly Name[], q: string, kind: Kind | null, logo: (t: string) => string | null, words: Parameters<typeof rankSearch<Ind>>[2]): { html: string; found: Name[] } {
  if (kind) { const all = names.filter(n => n[0] === kind), found = q || kind === 'stock' ? matching(all, q, 40) : all; return { found, html: found.map((n, j) => nameRow(n, j, logo, true)).join('') || '<p>Nothing has that name.</p>' } }
  if (!q) return { found: [], html: `<h5>Often used</h5>${a.often.flatMap(i => a.all.find(x => x.i === i) ?? []).map(indRow).join('')}<h5>Market</h5>${KINDS.map(([k, t]) => `<button type="button" data-k="${k}">${t}</button>`).join('')}` };
  const found = matching(names.filter(n => n[0] in LIST), q, 4), xs = rankSearch(a.all, q, words).slice(0, 20), its = found.map((n, j) => nameRow(n, j, logo)).join(''), first = found[0]?.[1].toLowerCase() === q.toLowerCase(); return { found, html: `${first ? its : ''}${xs.map(indRow).join('')}${first ? '' : its}` || '<p>No indicator, stock or list has that name.</p>' };
}
export const closeAdd = closeFloat;
export function openAdd(o: { at(): HTMLElement | null; get(): Promise<Adds>; names(): Promise<readonly Name[]>; logo(t: string): string | null; /** worked out: then its own menu opens */ put(c: Change): Promise<boolean>; say(t: string): void }): void {
  let a: Adds | null = null, names: readonly Name[] = [], found: Name[] = [], kind: Kind | null = null; const f = float(o.at, 'Add to this answer', { enter: () => f!.d.querySelector<HTMLElement>('.ed-l button')?.click() }); if (!f) return; const { d } = f;
  const words = searchCache((x: Ind) => ({ name: x.n, short: x.s, id: x.n, outputs: [], synonyms: x.y, groups: [x.sub], text: [] }));
  const fill = (): void => { const x = listed(a!, names, d.querySelector<HTMLInputElement>('.ed-s')!.value.trim(), kind, o.logo, words), l = d.querySelector<HTMLElement>('.ed-l')!; found = x.found; l.innerHTML = x.html; l.scrollTop = 0; f.place() };
  const draw = (): void => { const k = KINDS.find(x => x[0] === kind); d.innerHTML = `${k ? `<button type="button" class="ed-k" data-back0>${LOOK}${k[1]}</button>` : ''}<input class="ed-s" type="text" autocomplete="off" spellcheck="false" placeholder="${k ? k[2] : `Search ${a!.all.length} indicators, stocks, sectors`}" aria-label="${k ? k[2] : 'Search indicators, stocks and sectors'}"><div class="ed-l sc"></div>${FOOT}`; fill(); const x = d.querySelector<HTMLElement>('.ed-s')!; (matchMedia('(pointer:coarse)').matches ? d : x).focus({ preventScroll: true }) /* a phone's keyboard would cover the list */ };
  const put = async (c: Change): Promise<void> => { d.classList.add('ed-w'); const ok = await o.put(c); if (!f.on) return; d.classList.remove('ed-w'); if (ok) f.shut(true) };
  d.addEventListener('input', () => { if (a) fill() });
  d.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('button'); if (!b || !a) return; const { i, k, n } = b.dataset; if (i) void put({ k: 'fig', v: i, add: 1 }); else if (n !== undefined) void put({ k: LIST[found[Number(n)][0]], v: found[Number(n)][1], add: 1 }); else { kind = (k as Kind) ?? null; draw() } });
  Promise.all([o.get(), o.names()]).then(x => { if (!f.on) return; [a, names] = x; draw() }, () => { if (!f.on) return; f.shut(true); o.say('The list could not be loaded. Try again.') });
}

/** "AK:F+BK" as the picker has it, and back; a type of brokers is none of its own */
export const keysOf = (br: string): string[] => br.split('+').filter(x => x && x[0] !== '@').flatMap(x => { const [c, s] = x.split(':'); return (s ? [s as Side] : ['D', 'F'] as Side[]).map(y => `${c}-${y}`) });
export const listOf = (keys: readonly string[]): string => [...byCode(keys)].map(([c, s]) => s.size === 2 ? c : `${c}:${[...s][0]}`).join('+');
/** the most brokers that are counted together (apps/screener-table src/payers.ts MOST_NAMED) */
const MOST = 10;
export function pickBrokers(o: { owner: HTMLElement; br: string; names: readonly Name[]; /** '': none was chosen, every broker counts */ apply(br: string): void }): void {
  openBrokerPicker({ brokers: o.names.filter(n => n[0] === 'broker').map(n => ({ code: n[1], name: n[2], cls: null })), start: { cls: null, sides: ['D', 'F'], keys: keysOf(o.br) }, classes: false, max: MOST, owner: o.owner, apply: p => { const br = listOf(p.keys); if (br !== o.br) o.apply(br) } });
}
