/* The talk with one AI trader (the user 2026-12-30: E2, one session of Claude for a whole talk; the agreed mock-up verification/ai_trader/talk/). It takes the place of the panel on the right, so the curves, the board
   and the prices stay in sight. What is said is the engine's (/ai/talk), asked for every few seconds while it is open. */
import type { AiAbout, AiApi, AiOne, AiSaid, AiTalks } from './ai-types.ts';
import { aiLogo } from './logo.ts';
import { day, hhmm } from './model.ts';
import { esc } from './tables.ts';

const SEEN = 'edge.ai_talk_seen';
export const MOST = 4000, ASK_MS = 2500, REST_MS = 10_000;
const icon = (i: string) => `<svg class="ic ic-sm" aria-hidden="true"><use href="#i-${i}"/></svg>`, nice = (t: string) => t.split('-').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' '), coins = (s: string) => s.replace(/CRYPTO:/g, '');
type State = 'opening' | 'working' | 'yours' | 'over';
const PILL: Record<State, [string, string]> = { opening: ['info', 'Opening a session'], working: ['info', 'Working'], yours: ['pos', 'Waiting for you'], over: ['', 'Ended'] };
/** a tool of the AI in a few words, beside what it was asked for */
const DOES: Record<string, string> = { read_journal: 'Read its journal', read_account: 'Read its account', read_market: 'Read the whole market', read_unusual: 'Read what is unusual now', read_sheet: 'Read the indicators', read_recent: 'Read recent candles', read_cases: 'Read the trades that ended', list_indicators: 'Looked up indicators',
  'history.csv': 'Fetched past candles', register_experiment: 'Wrote down a test', finish_experiment: 'Finished a test', save_strategy: 'Saved a strategy', submit_decision: 'Decided on a trade', save_alarm: 'Set an alarm', remove_alarm: 'Removed an alarm', pass_signals: 'Wrote down a chance it left', write_note: 'Wrote a note', keep_file: 'Kept a file', hand_over: 'Handed over' };
export const stepOf = ([name, about]: readonly [string, string]): string => { const w = DOES[name] ?? name.replace(/_/g, ' '), a = coins(about); return /^read_(sheet|recent|cases|unusual)$|^(history\.csv|save_strategy|register_experiment|submit_decision|save_alarm)$/.test(name) && a ? `${w}: ${a}` : w };
/** the same step many times over is one line */
export const stepsOf = (did: readonly (readonly [string, string])[]): string[] => { const out: { t: string; n: number }[] = []; for (const d of did) { const t = stepOf(d), last = out.at(-1); if (last?.t === t) last.n++; else out.push({ t, n: 1 }) } return out.map(o => o.n > 1 ? `${o.t}, ${o.n} times` : o.t) };
/** the few marks an AI writes with: a paragraph, a list, **bold**. Everything else stays as it was written */
export const words = (t: string): string => { const b = (s: string) => esc(coins(s)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'), out: string[] = []; for (const p of t.trim().split(/\n{2,}/)) { let li: string[] = [], ln: string[] = []; const end = () => { if (li.length) out.push(`<ul>${li.join('')}</ul>`); if (ln.length) out.push(`<p>${ln.join('<br>')}</p>`); li = []; ln = [] };
  for (const l of p.split('\n')) { const m = /^\s*[-•*]\s+(.*)$/.exec(l); if (m) { if (ln.length) end(); li.push(`<li>${b(m[1])}</li>`) } else { if (li.length) end(); ln.push(b(l)) } } end() } return out.join('') };
export const long = (s: number): string => s < 60 ? `${Math.max(0, Math.round(s))} s` : `${Math.floor(s / 60)} min`;
const isSession = (u: string | null) => /^https:\/\/claude\.ai\/code\/session_[A-Za-z0-9]+$/.test(u ?? '');

/** what one of them is called and what it is, as the page knows it; empty where it does not hold it (any more) */
function called(t: AiOne, { kind, id }: AiAbout): string[] {
    const s = kind === 's' ? t.strategies.find(q => q.name === id) : null, e = kind === 'e' ? t.experiments.find(q => String(q.experiment_id) === id) : null, x = kind === 't' ? [...t.open, ...t.closed].find(q => String(q.trade_id) === id) : null, [name, note] = s ? [s.name.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), s.status !== 'active' ? 'Strategy, retired' : s.launched ? 'Strategy, launched: EDGE goes in' : 'Strategy, draft: its signals are written down']
      : e ? [`Test ${id}, ${e.timeframe}`, e.pairs ? `Passed ${e.holds} of ${e.pairs}` : 'Not finished'] : x ? [`${coins(x.ticker)} ${x.side}`, `Trade ${id}, ${x.status === 'closed' ? 'closed' : 'open'}`] : []; return name ? [name, note!] : [];
}
/** what a message speaks of: each opens its window */
const made = (t: AiOne, a: AiSaid['about']): string => (a ?? []).map(q => { const [name, note] = called(t, q); return name ? `<button type="button" class="mk" data-idea="${esc(`${t.trader}|${q.kind}|${q.id}`)}"><span><b>${esc(name)}</b><small>${esc(note)}</small></span>${icon('chev')}</button>` : '' }).join('');
export interface View { /** the talk that is shown, 0: a new one */ at: number | null; list: boolean; /** what was sent and is not in an answer yet */ sent: string | null; wrong: string }
export function bodyHtml(t: AiOne, d: AiTalks | null, v: View, open: ReadonlySet<number>): string {
  const k = v.at === 0 ? null : d?.talk ?? null, n = nice(t.trader), mark = (at: number) => hhmm(at);
  if (v.list) return `<div class="ls">${d?.talks.length ? d.talks.map(q => `<button type="button" data-talk="${q.id}"${q.id === k?.id ? ' aria-current="true"' : ''}><b>${esc(q.title)}</b><small>${q.n} message${q.n === 1 ? '' : 's'}</small><time>${day(q.last)} ${hhmm(q.last)}</time></button>`).join('') : `<p class="no">No talk with ${esc(n)} yet.</p>`}</div>`;
  let on = ''; const said = (k?.said ?? []).map(m => { const today = day(m.at), head = today !== on ? `<div class="dy">${today}</div>` : ''; on = today; const steps = stepsOf(m.did ?? []);
    if (m.by === 'edge') return `${head}<div class="mE"><time>${mark(m.at)}</time><span>${esc(coins(m.text))}</span></div>`;
    return `${head}<div class="${m.by === 'you' ? 'mY' : 'mA'}">${steps.length ? `<details class="did" data-did="${m.id}"${open.has(m.id) ? ' open' : ''}><summary>${steps.length === 1 ? esc(steps[0]) : `${steps.length} steps`}${m.took ? `, ${long(m.took)}` : ''}</summary><ol>${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></details>` : ''}<div class="tx">${m.by === 'you' ? `<p class="pre">${esc(m.text)}</p>` : words(m.text)}</div>${made(t, m.about)}<time>${mark(m.at)}${m.waits && k!.state === 'working' ? ', it reads this at its next step' : ''}</time></div>` }).join('');
  const sent = v.sent === null ? '' : `<div class="mY sending"><div class="tx"><p class="pre">${esc(v.sent)}</p></div><time>Sending</time></div>`;
  const now = k && (k.state === 'working' || k.state === 'opening') ? `<div class="now" role="status"><i></i>${esc(t.trouble && k.state === 'opening' ? t.trouble : k.state === 'opening' ? 'Opening a session of Claude' : k.doing ? stepOf(k.doing) : 'Working on it')}${k.since ? `<span>${long(d!.now - k.since)}</span>` : ''}</div>` : '';
  if (said || sent) return said + sent + now;
  return d === null ? `<div class="mt"><p>Loading…</p></div>` : `<div class="mt">${aiLogo(t.trader, 28)}<b>Talk with ${esc(n)}</b><p>It knows its theme, its strategies, its tests and its trades, and it can test an idea of yours on past candles while you talk.</p></div>`;
}

/** `seenNow`: an answer was seen, the mark on the board goes */
export function chatPanel(card: HTMLElement, api: AiApi, one: (t: string) => AiOne | null, seenNow: () => void) {
  const el = document.createElement('section'); el.className = 'cht'; el.hidden = true; card.append(el); const $ = <T extends HTMLElement>(q: string) => el.querySelector(q) as T;
  let who = '', d: AiTalks | null = null, v: View = { at: null, list: false, sent: null, wrong: '' }, timer = 0, turn = 0, kept = '', back: HTMLElement | null = null, /** an answer that says the same comes from the browser's own cache (ETag), with the clock of when it was new: when that was here */ heard = { is: '', at: 0 }; const open = new Set<number>(), /** what was opened last of each AI, until it went with a message or was taken off */ lately: Record<string, AiAbout> = {};
  let seen: Record<string, number> = {}; try { seen = JSON.parse(localStorage.getItem(SEEN) ?? '{}') ?? {} } catch { /* storage off */ }
  const read = () => { const at = Math.max(0, ...(d?.talk?.said ?? []).filter(m => m.by === 'ai').map(m => m.at)); if (at > (seen[who] ?? 0)) { seen[who] = at; try { localStorage.setItem(SEEN, JSON.stringify(seen)) } catch { /* storage off */ } seenNow() } };
  const fresh = () => ({ at: null, list: false, sent: null, wrong: '' }), box = () => $<HTMLTextAreaElement>('#aiSay');
  function draw() {
    const t = one(who); if (!t || el.hidden) return; const k = v.at === 0 ? null : d?.talk ?? null, [cls, say] = k ? PILL[k.state] : ['', ''], stop = !t.connected ? 'It has no scheduled task to talk through yet.' : t.paused ? 'It is paused. Continue it to talk with it.' : '';
    const head = `<span class="who">${aiLogo(who, 18)}<b>${esc(nice(who))}</b></span>${say ? `<span class="pill ${cls}"><span class="dot"></span>${say}</span>` : ''}<span class="sp"></span>${k && isSession(k.session_url) ? `<a class="lnk" href="${esc(k.session_url!)}" target="_blank" rel="noopener noreferrer">Open in Claude</a>` : ''}<button type="button" class="btn sm" data-cx="list" aria-expanded="${v.list}">Talks</button>${k || v.list ? '<button type="button" class="btn sm" data-cx="new">New</button>' : ''}<button type="button" class="x" data-cx="close" aria-label="Close the talk">${icon('x')}</button>`, h = $('.ch'), b = $('.cb');
    if (h.dataset.h !== head) { const f = (document.activeElement as HTMLElement | null)?.dataset?.cx, had = h.contains(document.activeElement); h.dataset.h = head; h.innerHTML = head; if (had) h.querySelector<HTMLElement>(`[data-cx="${f}"]`)?.focus({ preventScroll: true }) }
    const body = bodyHtml(t, d && { ...d, now: d.now + Math.round((Date.now() - heard.at) / 1000) }, v, open); if (body !== kept) { const end = b.scrollHeight - b.scrollTop - b.clientHeight < 60, top = b.scrollTop, f = (document.activeElement as HTMLElement | null), idea = b.contains(f) ? f?.dataset.idea ?? null : null; kept = body; b.innerHTML = body; b.scrollTop = v.list ? 0 : end ? b.scrollHeight : top; if (idea) b.querySelector<HTMLElement>(`[data-idea="${CSS.escape(idea)}"]`)?.focus({ preventScroll: true }) }
    const x = lately[who], [name, note] = x && !v.list ? called(t, x) : [], on = name ? `<span>About</span><b title="${esc(`${name}. ${note}`)}">${esc(name)}</b><small>${esc(note.split(':')[0])}</small><button type="button" class="x" data-cx="off" aria-label="Do not send ${esc(name)} along" title="Do not send it along">${icon('x')}</button>` : '', a = $('.ab'); if (a.dataset.h !== on) { a.dataset.h = on; a.innerHTML = on; a.hidden = !on }
    const left = MOST - box().value.length, hint = $('.cf>div:last-child>span'), words_ = v.wrong || stop || (left < 400 ? `${left} characters left` : k?.state === 'working' ? 'It is working. You can write already.' : 'Enter sends, Shift+Enter begins a new line'); if (hint.textContent !== words_) hint.textContent = words_; hint.classList.toggle('bad', !!v.wrong);
    $<HTMLButtonElement>('.cf .primary').disabled = !!stop || v.sent !== null || !box().value.trim(); $('.cf').hidden = v.list;
  }
  /** the talk as it stands now; an answer that comes after another question was asked is let be */
  async function ask() {
    clearTimeout(timer); if (el.hidden) return; const mine = ++turn, at = v.at; let ok = true;
    try { const got = await api.aiTalk(who, at); if (mine !== turn || el.hidden) return; const is = JSON.stringify(got); if (is !== heard.is) heard = { is, at: Date.now() }; d = got; if (v.at === null && got.talk) v.at = got.talk.id } catch (e) { ok = false; if (mine !== turn || el.hidden) return; if (d === null) { d = { now: 0, talks: [], talk: null }; v.wrong = (e as Error).message } }
    if (!document.hidden) read(); draw(); const live = d?.talk && d.talk.state !== 'over'; timer = window.setTimeout(ask, document.hidden || !ok || !live ? REST_MS : ASK_MS);
  }
  async function send() {
    const text = box().value.trim(); if (!text || v.sent !== null) return; const to = who, at = v.at || undefined, x = lately[to], about = x && called(one(to)!, x).length ? x : undefined; v.sent = text; v.wrong = ''; box().value = ''; grow(); draw(); $('.cb').scrollTop = 1e9;
    try { const r = await api.aiSay(to, text, at, about); if (lately[to] === x) delete lately[to]; if (to !== who) return; v.at = r.talk; await ask(); v.sent = null }
    catch (e) { if (to !== who) return; v.sent = null; v.wrong = (e as Error).message; if (!box().value) box().value = text; grow() }
    draw(); $('.cb').scrollTop = 1e9;
  }
  const grow = () => { const a = box(); a.style.height = ''; a.style.height = Math.min(180, Math.max(60, a.scrollHeight + 2)) + 'px' };
  const close = () => { el.hidden = true; turn++; clearTimeout(timer); card.classList.remove('talking'); const b = back?.isConnected ? back : document.querySelector<HTMLElement>(`[data-chat="${CSS.escape(who)}"]`); b?.focus({ preventScroll: true }); who = '' };
  el.innerHTML = `<div class="ch"></div><div class="cb" tabindex="0" aria-live="polite"></div><form class="cf"><div class="ab" hidden></div><label class="vh" for="aiSay">Message</label><textarea id="aiSay" rows="2" maxlength="${MOST}"></textarea><div><span></span><button type="submit" class="btn sm primary">Send</button></div></form>`;
  el.addEventListener('click', e => { const q = (e.target as HTMLElement).closest<HTMLElement>('[data-cx],[data-talk]'); if (!q) return;
    if (q.dataset.talk) { v = { ...fresh(), at: +q.dataset.talk }; if (d) d.talk = d.talk?.id === v.at ? d.talk : null; void ask() } else if (q.dataset.cx === 'close') return close(); else if (q.dataset.cx === 'off') { delete lately[who]; box().focus() } else if (q.dataset.cx === 'list') { v.list = !v.list; void ask() } else { v = { ...fresh(), at: 0 }; if (d) d.talk = null; box().focus() } draw() });
  el.addEventListener('toggle', e => { const q = e.target as HTMLDetailsElement; if (q.dataset.did) { if (q.open) open.add(+q.dataset.did); else open.delete(+q.dataset.did) } }, true);
  el.addEventListener('submit', e => { e.preventDefault(); void send() }); el.addEventListener('input', () => { v.wrong = ''; grow(); draw() });
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target === box()) { e.preventDefault(); void send() } else if (e.key === 'Escape') { e.stopPropagation(); close() } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !el.hidden) void ask() });
  return { /** something of an AI was opened on the page: it goes with the next message to it, by its name */ opened(trader: string, kind: AiAbout['kind'], id: string) { const was = lately[trader]; if (was?.kind === kind && was.id === id) return; lately[trader] = { kind, id }; if (trader === who) draw() }, /** the AI whose talk is open, or none */ get who() { return who }, /** it answered since its talk was last open here */ unseen: (t: AiOne) => (t.talk?.said ?? 0) > (seen[t.trader] ?? 0) && t.trader !== who, open(t: string) { if (who === t) return close(); back = document.activeElement as HTMLElement | null; who = t; d = null; v = fresh(); kept = ''; open.clear(); el.hidden = false; card.classList.add('talking'); el.setAttribute('aria-label', `Talk with ${nice(t)}`); box().value = ''; box().placeholder = `Message ${nice(t)}`; grow(); draw(); seenNow(); void ask(); box().focus() }, redraw: draw };
}
