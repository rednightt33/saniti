/* "Save screen" under an answer (UD969, the user 2026-12-27: "supaya nggak bolak-balik, kasih opsi di setiap jawaban AI untuk bisa menambahkan itu sebagai screen user. Jadi user
   bisa melakukan screening secara mandiri"): the conditions and filters of an answer become one of the person's own screens, where the Screener keeps them (its tab Saved; Presets, My screens), by
   the one rule of both pages (shared/saved-screens.ts). No model and no server is asked. */
import { edge } from '../../shared/edge-session.ts';
import { keepScreen, nameSays, type Saved } from '../../shared/saved-screens.ts';
import type { Screen } from './api.ts';
import { esc, figure, forScreener, svg } from './view.ts';

const LONG = 60;
/** a name from what the screen asks, in the words of its chips: "Energy, RSI 14 below 40"; those there is no room for are counted */
export function nameFor(s: Screen): string {
  const g = (id: string) => s.ask.conds.find(c => c.id === id)?.g, any = s.ask.logic === 'any', sep = (a: string, b: string) => { const one = g(a) !== undefined && g(a) === g(b); return one === any ? ', ' : ' or ' };
  const xs = [...s.words.stocks.map(p => [p.text, ', ']), ...s.words.conds.map((c, k, all) => [c.text, all[k + 1] ? sep(c.id, all[k + 1].id) : ', ']), ...(s.words.rank ? [[s.words.rank.text, '']] : [])]; let out = '';
  for (const [k, [t]] of xs.entries()) { const next = out ? out + xs[k - 1][1] + t : t, left = xs.length - k - 1; if (next.length + (left ? 4 : 0) <= LONG) { out = next; continue } return out ? `${out} +${xs.length - k}` : `${t.slice(0, LONG - (left ? 5 : 1)).trimEnd()}…${left ? ` +${left}` : ''}` }
  return out;
}
/** what a saved screen holds in another way than the answer: a ranking and another stock's figure are numbers of today there */
export function fixed(s: Screen): string[] {
  const out: string[] = [], r = s.words.rank, b = s.answer.rank?.bound, has = forScreener(s).conds.some(c => c.id === 'rank');
  if (r && s.ask.rank) out.push(has ? `“${r.text}” is saved as its number today, ${s.ask.rank.dir === 'high' ? 'above' : 'below'} ${figure(r, { ok: true, v: b!, ago: null })}. Tomorrow that may be more or fewer stocks.` : `“${r.text}” is not saved: ${b == null ? 'no stock was found to take its number from' : 'the Screener has no ranking among “any of” conditions'}.`);
  for (const c of s.ask.conds) if (c.ref) { const w = s.words.conds.find(x => x.id === c.id), v = forScreener(s).conds.find(x => x.id === c.id)?.v; if (w) out.push(`“${w.text}” is saved as ${c.ref.t}’s number today, ${figure(w, { ok: true, v: v ?? null, ago: null })}.`) }
  return out;
}
/** the screen as the Screener keeps it: what its own "Save screen" writes */
export const defOf = (s: Screen) => { const x = forScreener(s); return { logic: x.logic, need: x.need, cards: x.conds.map((c, k) => ({ ...c, id: 'c' + (k + 1), on: true })), uni: x.uni } };

const RIGHT = 'screener2.change_filters', held = () => !edge.access() || edge.can(RIGHT), most = () => { const n = edge.access() ? edge.limit('screener2.saved_screens') : null; return typeof n === 'number' ? n : Infinity };
/** asks for the name and saves; an account without the right gets the shell's box, as in the Screener */
export function askSave(s: Screen, saved: (x: Saved) => void): void {
  if (!held()) { try { parent.postMessage({ source: 'ai_screener', type: 'locked', kind: 'feature', id: RIGHT, name: RIGHT }, location.origin) } catch { /* not framed */ } return }
  const d = document.createElement('dialog'), back = document.activeElement as HTMLElement | null, more = fixed(s); d.className = 'dialog svd'; d.setAttribute('aria-label', 'Save screen');
  d.innerHTML = `<form method="dialog" novalidate><div class="dialog-head"><strong>Save screen</strong><button type="button" class="iconbtn" aria-label="Close" title="Close">${svg('M4 4l8 8M12 4l-8 8')}</button><p>Its conditions and filters are saved, not the stocks. You find it in the Screener, under Saved.</p></div><div class="dialog-body"><label class="fld"><span>Name</span><input class="inp" type="text" maxlength="${LONG}" autocomplete="off" value="${esc(nameFor(s))}" placeholder="My screen"></label>${more.map(t => `<p class="nt fx">${esc(t)}</p>`).join('')}<p class="nt" role="status"></p></div><div class="dialog-foot"><button type="button" class="btn">Cancel</button><button type="submit" class="btn primary">Save screen</button></div></form>`;
  const i = d.querySelector('input')!, n = d.querySelector<HTMLElement>('[role="status"]')!, say = (t: string, bad = false) => { n.textContent = t; n.classList.toggle('bad', bad) };
  d.querySelectorAll('button[type="button"]').forEach(b => b.addEventListener('click', () => d.close())); d.addEventListener('click', e => { if (e.target === d) d.close() }); i.addEventListener('input', () => say(nameSays(i.value)));
  d.addEventListener('close', () => { d.remove(); if (back?.isConnected) back.focus({ preventScroll: true }) });
  d.querySelector('form')!.addEventListener('submit', e => { e.preventDefault(); const x = keepScreen(i.value, defOf(s), most()); if (typeof x === 'string') { say(x, true); i.focus(); return } d.close(); saved(x) });
  document.body.append(d); d.showModal(); i.focus(); i.select(); say(nameSays(i.value));
}
