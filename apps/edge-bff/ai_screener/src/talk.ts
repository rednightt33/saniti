/* What a conversation is beside its answers: what something means, told of one stock first (EXEC UD1159), and the two buttons under every answer, Rewind and Branch (EXEC UD1150, mock-up "Rewind dan Branch"). A file of its own, asked for once the page stands (cards-load.ts). */
import type { Api, Reply } from './api.ts';
import { cellT, spanT } from './measure-words.ts';
import { esc, explained as told } from './view.ts';

type Explained = Extract<Reply, { kind: 'explain' }>; type Own = NonNullable<Explained['own']>;
const OWN = (t: string) => t.replace(/^[A-Z](?=[a-z])/, x => x.toLowerCase());
/** its lowest and highest day with the one it stands at between them */
function range(o: Own): string {
  const at = (x: { at: string }) => spanT(x.at, x.at, false, o.now.at), v = (x: { v: number }) => `<b>${cellT(x.v, o.u, o.lo.v < 0)}</b>`, pc = 100 * (o.now.v - o.lo.v) / (o.hi.v - o.lo.v || 1), end = o.now.at === o.hi.at ? 'hi' : o.now.at === o.lo.at ? 'lo' : '';
  return `<div class="rg" role="img" aria-label="Low ${cellT(o.lo.v, o.u)}, now ${cellT(o.now.v, o.u)}, high ${cellT(o.hi.v, o.u)}"><span>${end === 'lo' ? 'Now, low' : 'Low'} ${v(o.lo)}</span>${end ? '' : `<span class="rg-n" style="--at:${pc.toFixed(1)}%">Now ${v(o.now)}</span>`}<span>${end === 'hi' ? 'Now, high' : 'High'} ${v(o.hi)}</span><i><u style="left:${pc.toFixed(1)}%"></u></i><span>${at(o.lo)}</span><span>${at(o.hi)}</span></div>`;
}
export function explained(r: Explained, small = false): string {
  const o = r.own, id = r.language === 'id'; if (!o) return told(r, small);
  return `<p>${o.says[r.language]}</p>${range(o)}${r.items.length > 1 ? told({ ...r, used: undefined }, small) /* each under its own name */ : r.items.map(x => `<p class="gen">${r.plain ? '' : id ? 'Secara umum: ' : 'In general: '}${esc(r.plain ? x.text : OWN(x.text))}</p>`).join('')}`;
}
export const lapsed = (l: 'id' | 'en'): Reply => ({ kind: 'cannot', language: l, missing: [], note: l === 'id' ? 'Salah satu syaratnya sudah tidak ada. Tulis lagi pertanyaannya.' : 'One of its conditions is no longer there. Ask it again.' });

/* ---- Rewind and Branch ---- */
/** of a conversation the history keeps its last 40 questions (app/ai_screener_history.py TURNS): one more than those says that there were more */
const KEPT = 41;
/** the page's conversation as it stands: its answers, what a word meant last, the id the history keeps it under */
export interface State { talk: { e: HTMLElement }[]; meant: unknown; chat: string }
export interface Page { /** the questions and answers */ e: HTMLElement; api: Pick<Api, 'cut'>; busy: () => boolean; /** nothing is asked while the history is changed; what is called after it says whether the page still stands where it did, and lets go of it */ lock: () => () => boolean; now: () => State; /** the page goes on from another state */ put: (s: State) => void; say: (t: string) => void }
const svg = (d: string) => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`, FORK = svg('<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="8" r="2"/><path d="M6 7v10M18 10c0 4-6 3-12 7"/>'), BACK = svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'), button = (k: string, name: string, tip: string, x: string) => `<button type="button" data-ra="${k}" aria-label="${name}" data-tip="${tip}">${x}</button>`;
const BUTTONS = `<span class="ra">${button('back', 'Rewind to this answer', 'Rewind: drop what came after, go on from here', BACK)}${button('fork', 'Branch from this answer', 'Branch: go on from here in a new chat', FORK)}</span>`;
/** where a conversation left the one it is from */
export const divider = (q: string): string => `<div class="brd"><span>${FORK}<span>Branched from</span> <b>“<i>${esc(q)}</i>”</b></span></div>`;
export function wire(v: Page): void {
  const { e: T } = v; let undo: { e: HTMLElement; box: HTMLElement } | null = null;
  const after = (e: Element): Element[] => { const xs: Element[] = []; for (let x = e.nextElementSibling; x; x = x.nextElementSibling) xs.push(x); return xs }, askedIn = (xs: Iterable<Element>, k: 'asked' | 'lost' = 'asked') => [...xs].flatMap(x => (x as HTMLElement).dataset[k] ?? []);
  /** questions whose answer was not waited for, or did not come: the history may hold them all the same. Those a rewind took off the page are remembered, as one may be written down after it */
  let gone0 = { chat: '', xs: [] as string[] }; const lost = (chat: string) => [...(gone0.chat === chat ? gone0.xs : []), ...askedIn(T.children, 'lost')].slice(-KEPT);
  /** every answer has its buttons, whoever wrote it last, and the box of a rewind stands until something is asked */
  const dress = () => { for (const b of T.querySelectorAll('.an>.by:not(:has(.ra))')) b.insertAdjacentHTML('beforeend', BUTTONS); if (undo && (!undo.e.isConnected || after(undo.e).some(x => x.matches('.me')))) { undo.box.remove(); undo = null } if (undo && undo.box.parentElement !== undo.e) undo.e.append(undo.box) };
  new MutationObserver(dress).observe(T, { childList: true, subtree: true }); dress();
  const why = (x: unknown) => v.say(x instanceof Error && x.message ? x.message : 'This could not be done. Try again.');
  /** the history writes an answer down a moment after it has gone out: a press right after one is tried once more */
  const ask = async <X>(s: State, how: 'rewind' | 'branch', body: unknown): Promise<X> => { try { return await v.api.cut<X>(s.chat, how, body) } catch (x) { if ((x as { code?: string }).code !== 'CHANGED') throw x; await new Promise(r => setTimeout(r, 1200)); return v.api.cut<X>(s.chat, how, body) } };
  /** the conversation up to an answer, and what goes */
  const upTo = (e: HTMLElement, chat: string) => { const s = v.now(), gone = after(e), last = (e as { meant?: unknown }).meant ?? null, all = askedIn(T.children), later = askedIn(gone); return { s, gone, cut: { of: all[all.length - later.length - 1] ?? '', later: later.slice(-KEPT), lost: lost(s.chat) }, left: { talk: s.talk.filter(a => a.e === e || !!(a.e.compareDocumentPosition(e) & 4)), meant: last, chat } } };
  async function back(e: HTMLElement): Promise<void> {
    const { s, gone, cut, left } = upTo(e, v.now().chat), n = gone.filter(x => x.matches('.me')).length, off = askedIn(gone, 'lost'); if (!n) return v.say('Nothing was asked after this answer.');
    const kept = cut.later.length || off.length ? ask<{ undo: string | null }>(s, 'rewind', cut) : Promise.resolve(null), restore = () => { undo?.box.remove(); undo = null; T.querySelector(':scope>.sg')?.remove(); e.after(...gone); gone0 = was0; v.put(s) };
    const was0 = gone0; if (off.length) gone0 = { chat: s.chat, xs: lost(s.chat) }; for (const x of gone) x.remove(); const box = document.createElement('div'); box.className = 'rn'; box.setAttribute('role', 'status'); box.innerHTML = `<span><b>Rewound to here.</b> ${n} later ${n === 1 ? 'question' : 'questions'} removed.</span><button type="button">Undo</button>`; undo?.box.remove(); undo = { e, box }; v.put(left); dress();
    const u = box.querySelector('button')!; u.onclick = async () => { if (v.busy()) return; const free = v.lock(); u.disabled = true; try { const k = await kept; if (k?.undo) await ask(s, 'rewind', { undo: k.undo }) } catch (x) { u.disabled = false; if (free()) why(x); return } if (free()) restore() };
    kept.catch(x => { if (undo?.box === box) { restore(); why(x) } });
  }
  async function fork(e: HTMLElement, b: HTMLButtonElement): Promise<void> {
    const free = v.lock(), { s, cut } = upTo(e, ''); b.disabled = true; try { const x = await ask<{ id: string; from: string }>(s, 'branch', cut); if (!free()) return; const { gone, left } = upTo(e, x.id); for (const y of gone) y.remove(); undo?.box.remove(); undo = null; e.insertAdjacentHTML('afterend', divider(x.from)); v.put(left) } catch (x) { if (free()) why(x) } finally { b.disabled = false }
  }
  T.addEventListener('click', x => { const b = (x.target as Element).closest<HTMLButtonElement>('[data-ra]'), e = b?.closest<HTMLElement>('.an'); if (!b || !e || v.busy()) return; if (b.dataset.ra === 'back') void back(e); else void fork(e, b) });
  /* the words of a button stand under it, over it where the conversation ends there */
  T.addEventListener('pointerover', x => { const b = (x.target as Element).closest<HTMLElement>('[data-ra]'); if (b) b.classList.toggle('up', b.getBoundingClientRect().bottom + 36 > T.getBoundingClientRect().bottom) });
}
