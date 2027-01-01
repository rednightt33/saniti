/* The search history, a column of its own at the left of the chat (UD938; the user 2026-12-27: "Opsi B alright", "Opsi 3 oke"): one line a conversation, its first question and the logos of three stocks found last, by the day it was asked.
   A line opens it again: its conditions are worked out on the newest figures, no model is asked. The server keeps it, each person's own (app/ai_screener_history.py). */
import type { Api, Past, Reply } from './api.ts';
import type { Name } from './names.ts';
import { named } from './tables.ts';
import { int } from '../../shared/fmt.ts';
import { asked, clock, day, dayOf, esc, face, svg } from './view.ts';

const X = svg('M4 4l8 8M12 4l-8 8'), FIND = svg('M7 12A5 5 0 107 2a5 5 0 000 10M10.8 10.8L14 14'), BIN = svg('M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5');
/** how many days ago in Jakarta */
const ago = (at: string, now: Date) => Math.round((Date.parse(dayOf(now.toISOString())) - Date.parse(dayOf(at))) / 864e5);
export const group = (at: string, now: Date): string => { const n = ago(at, now); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n <= 7 ? 'Previous 7 days' : n <= 30 ? 'Previous 30 days' : 'Older' };
export const when = (at: string, now: Date, id: boolean): string => { const n = ago(at, now), t = clock(at); return n <= 0 ? `${id ? 'hari ini' : 'today'} ${t}` : n === 1 ? `${id ? 'kemarin' : 'yesterday'} ${t}` : day(dayOf(at), id) };
/** what is said over an old answer worked out again: how many there were then */
export function told(then: { at: string; n: number | null }, r: Reply, now: Date): string {
  const id = r.language === 'id', t = when(then.at, now, id), a = id ? 'Dihitung ulang dengan data terbaru' : 'Worked out again on the newest data'; if (['cannot', 'ask', 'explain', 'unread'].includes(r.kind)) return ''; /* its words of then: nothing was worked out */ if (r.kind !== 'screen' || then.n === null) return `${a}.`;
  return then.n === r.answer.match ? id ? `${a}, jumlahnya sama seperti ${t}.` : `${a}, as many as ${t}.` : id ? `${a}. Waktu itu (${t}) ada ${int(then.n)} saham.` : `${a}. Then (${t}) there ${then.n === 1 ? 'was 1 stock' : `were ${int(then.n)} stocks`}.`;
}
/** a conversation as its line shows it after one more answer, as the server writes it down (ai_screener_history.py turn_of); whatever kind of answer it got (ERRORS M1595) */
export function past(id: string, q: string, r: Reply, old: Past | undefined, now: Date): Past {
  const like = r.kind === 'screen' ? r.words.like?.t : null;
  const top = r.kind === 'screen' ? r.answer.rows.filter(x => x.t !== like).sort((a, b) => (b.adv ?? 0) - (a.adv ?? 0)).slice(0, 3).map(x => x.t) : r.kind === 'table' ? named(r) : r.kind === 'days' || r.kind === 'stock' ? [r.stock] : r.kind === 'test' ? (r.ask.uni.only ?? []).slice(0, 3) : [];
  return { id, ...(old?.of ? { of: old.of } : {}), at: now.toISOString(), q: old && !old.bare ? old.q : q, more: old ? `${old.more} ${q}`.trim() : '', n: r.kind === 'screen' ? r.answer.match : null, top };
}
/** the conversations with their branches under them, and the branches of those: the one asked in last first, by whichever of them that was. A branch whose own is not there (deleted, or not found) stands by itself */
export function trees(xs: readonly Past[]): Past[][] {
  const by = new Map(xs.map(x => [x.id, x])), root = (x: Past): Past => { const seen = new Set<string>(); let y = x; while (y.of && by.has(y.of) && !seen.has(y.id)) { seen.add(y.id); y = by.get(y.of)! } return y }, out = new Map<string, Past[]>();
  for (const x of xs) { const r = root(x), t = out.get(r.id) ?? [r]; if (x !== r) t.push(x); out.set(r.id, t) } return [...out.values()];
}
const FORK = svg('M4 4.7v6.6M12 6.7c0 2.6-4 2-8 4.6M4 2a1.33 1.33 0 100 2.66A1.33 1.33 0 004 2M4 11.33A1.33 1.33 0 104 14a1.33 1.33 0 000-2.67M12 4a1.33 1.33 0 100 2.67A1.33 1.33 0 0012 4');
export interface Env { api: Api; e: HTMLElement; button: HTMLElement; names: () => readonly Name[] | null; /** a line holds a name chosen with @: the list that tells its kind and where it ends */ readNames: () => void; logo: (t: string) => string | null; /** the conversation on the page */ now: () => string; open: (id: string) => void; removed: (ids: string[]) => void; say: (t: string, undo?: () => void) => void; fail: (e: unknown, t: string) => void }

export function history(v: Env) {
  const { e } = v; let xs: Past[] | null = null, sure = false, wrong = '', reading: Promise<void> | null = null;
  e.innerHTML = `<div class="hy-h"><b>History</b><button type="button" class="iconbtn" data-h="clear" title="Clear all" aria-label="Clear all">${BIN}</button><button type="button" class="iconbtn hy-cl" data-h="close" title="Close" aria-label="Close the history">${X}</button></div><label class="hy-s">${FIND}<input type="search" placeholder="Search history" aria-label="Search history" autocomplete="off"></label><div class="hy-c"></div><div class="hy-l" role="group" aria-label="Searches"></div>`;
  const find = e.querySelector('input')!, list = e.querySelector<HTMLElement>('.hy-l')!, ask = e.querySelector<HTMLElement>('.hy-c')!, bin = e.querySelector<HTMLElement>('[data-h="clear"]')!, rows = () => [...list.querySelectorAll<HTMLElement>('[data-id]')];
  const line = (x: Past, now: Date, sub = false) => { const on = x.id === v.now(), t = `${x.n === null ? '' : `${int(x.n)} ${x.n === 1 ? 'stock' : 'stocks'}, `}${when(x.at, now, false)}`; return `<div class="hy-r${on ? ' on' : ''}${sub ? ' sub' : ''}"><button type="button" class="hy-b" tabindex="-1" data-id="${x.id}"${on ? ' aria-current="true"' : ''} aria-keyshortcuts="Delete" title="${esc(x.q)}\n${t}">${sub ? FORK : ''}<span class="hy-q">${asked(x.q, v.names(), v.logo)}</span><span class="hy-g" aria-hidden="true">${x.top.map(s => face(s, v.logo(s))).join('')}</span></button><button type="button" class="hy-x" tabindex="-1" data-del="${x.id}" aria-label="Delete “${esc(x.q)}”" title="Delete">${X}</button></div>` };
  /** whole lines only (UI_TABLES_LAYOUT.md T2): a line and a day's name are one height */
  const fit = () => { list.style.maxHeight = ''; const h = list.firstElementChild?.getBoundingClientRect().height ?? 0; if (h && list.scrollHeight > list.clientHeight) list.style.maxHeight = Math.floor(list.clientHeight / h) * h + 'px' };
  function draw(): void {
    if (e.hidden) return; const w = find.value.trim().toLowerCase(), now = new Date(), seen = xs?.filter(x => `${x.q} ${x.more}`.toLowerCase().includes(w)) ?? [], y = list.scrollTop; let g = '';
    list.innerHTML = trees(seen).map(([x, ...subs]) => { const k = group([x, ...subs].map(y => y.at).sort().at(-1)!, now); return (k === g ? '' : `<h3>${g = k}</h3>`) + line(x, now) + subs.map(y => line(y, now, true)).join('') }).join('') || `<div class="hy-0">${wrong ? `${esc(wrong)}<button type="button" class="btn sm" data-h="again">Try again</button>` : !xs ? 'Loading…' : xs.length ? `Nothing in your history has “${esc(find.value.trim())}”.` : 'No searches yet. What you ask is kept here for 90 days.'}</div>`;
    ask.innerHTML = sure ? `<span>Delete all ${int(xs?.length ?? 0)}?</span><button type="button" class="btn sm" data-h="no">Keep</button><button type="button" class="btn sm primary" data-h="yes">Delete all</button>` : ''; bin.hidden = !xs?.length || sure;
    const b = rows(); (b.find(x => x.ariaCurrent) ?? b[0])?.setAttribute('tabindex', '0'); fit(); list.scrollTop = y;
  }
  const read = () => { wrong = ''; reading ??= v.api.history().then(x => { xs = x; if (x.some(y => y.q.includes('@'))) v.readNames() }, x => { wrong = x instanceof Error ? x.message : 'Your history could not be read.' }).finally(() => { reading = null; draw() }) };
  /** out of sight at once; back when the server refuses, or with Undo */
  async function remove(id?: string): Promise<void> {
    const old = xs ?? [], at = id ? rows().findIndex(x => x.dataset.id === id) : -1, had = e.contains(document.activeElement); xs = id ? old.filter(x => x.id !== id) : []; sure = false; draw(); if (had) (rows()[Math.min(at, rows().length - 1)] ?? find).focus({ preventScroll: true });
    try { const gone = await v.api.forget(id); v.removed(gone); v.say(id ? 'Deleted from your history.' : 'Your history is empty.', () => void v.api.restore(gone).then(read, x => v.fail(x, 'It could not be put back. Try again.'))) } catch (x) { xs = old; draw(); v.fail(x, 'It could not be deleted. Try again.') }
  }
  function show(on: boolean): void { e.hidden = !on; v.button.setAttribute('aria-expanded', String(on)); sure = false; if (on) { draw(); read() } }
  find.addEventListener('input', () => { list.scrollTop = 0; draw() });
  e.addEventListener('click', x => {
    const t = x.target as Element, d = t.closest<HTMLElement>('[data-del]')?.dataset.del, id = t.closest<HTMLElement>('[data-id]')?.dataset.id, h = t.closest<HTMLElement>('[data-h]')?.dataset.h;
    if (d) void remove(d); else if (id) v.open(id); else if (h === 'again') { wrong = ''; draw(); read() } else if (h === 'yes') void remove(); else if (h === 'clear' || h === 'no') { sure = h === 'clear'; draw(); e.querySelector<HTMLElement>(sure ? '[data-h="no"]' : '[data-h="clear"]')!.focus() } else if (h === 'close') v.button.click();
  });
  /* one Tab stop for the list: the arrows go through it, Delete removes the line in focus */
  list.addEventListener('keydown', x => { const b = rows(), i = b.indexOf(x.target as HTMLElement); if (i < 0) return; const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: b.length - 1 }[x.key]; if (x.key === 'Delete') { x.preventDefault(); void remove(b[i].dataset.id) } else if (to !== undefined) { x.preventDefault(); const n = b[Math.max(0, Math.min(b.length - 1, to))]; b[i].tabIndex = -1; n.tabIndex = 0; n.focus() } });
  return { show, draw, fit, read, /** one more answer of the conversation on the page */ add(q: string, r: Reply) { if (!xs) return; const id = v.now(); xs = [past(id, q, r, xs.find(y => y.id === id), new Date()), ...xs.filter(y => y.id !== id)]; draw() } };
}
