/* The chat: a question, what it was read as, the stocks, and the next question. One request a question. A condition taken off or put back asks nothing: Screen now asks
   the Screener again, and no model. The page keeps the conversation
   while it is open and sends the last few turns with a question; what was asked is kept by the server for the person's own history (history.ts). */
import { issuerLogoSrc } from '../../shared/issuer-logos.ts';
import deepseek from '../../static/model-logos/deepseek-color.svg?raw';
import xiaomi from '../../static/model-logos/xiaomimimo.svg?raw';
import { history, told } from './history.ts';
import { hideWhy, whyTips } from '../../shared/why-tip.ts';
import { patternTips } from './pat-tip.ts';
import { Said, type Again, type Api, type Ask, type Model, type Off, type Reply, type Screen, type Start, type Turn } from './api.ts';
import { coded, matching, mention, named, type Name } from './names.ts';
import { without } from './without.ts';
import { align, even, openList, titleOf, type Whole } from './list.ts';
import * as tables from './tables.ts';
import type { SortKey } from '../../shared/table-sort.ts';
import { askSave } from './save.ts';
import { apart, below, narrower, ordered, stands, FIRST, SPIKE, aboutCard, acts, allDays, allStocks, aboutSentence, asked, chips, clockOf, counted, dates, day, daysSentence, daysTable, dressed, esc, explained, face, forScreener, gone, leftOut, levelName, logosCame, nameRow, next, partsOf, same, sentence, shown, sortBy, svg, table, usd, usdPrice, waiting, why } from './view.ts';

const store = { get: (k: 'aiscrn.model' | 'aiscrn.big' | 'aiscrn.hist') => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: 'aiscrn.model' | 'aiscrn.big' | 'aiscrn.hist', v: string) => { try { localStorage.setItem(k, v) } catch { /* storage off: for this page only */ } } };
/** what another page of this window opens: read by it at once and taken away (the Screener's `scrn.open`, Pattern Scan's `pscan.open`) */
const hand = (k: 'scrn.open' | 'pscan.open', v: unknown) => { try { sessionStorage.setItem(k, JSON.stringify({ ...v as object, at: Date.now() })) } catch { /* storage off: the page opens as it was */ } };
const MARK: Record<string, string> = { deepseek, xiaomi }, SYMBOL = 'ml.symbol', TURNS = 4;
/** `r`: the screen as it ran last; `first`: as the question gave it; `off`: the parts taken off now, `ran`: those that were off when it ran last */
interface Answered { e: HTMLElement; q: string; r: Reply; note: string; more: boolean; first?: Screen; off: Off[]; ran: Off[]; goneAll?: boolean; /** `off` is what the question left out of the screen before, not what was taken off by hand */ left?: boolean; /** `first` with those back in was never screened: its answer is not to be shown as theirs */ unread?: boolean; /** the heads clicked, in their order */ sort: SortKey[]; /** the screen it was saved as; another once a part was taken off */ kept?: { id: string; name: string } }
const keyOf = (x: Off) => `${x.k}|${x.v}`;
/** a conversation's own id, which the history keeps it under */
const newChat = () => 'ais_' + [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');

export function start(api: Api, S0: Start): void {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, card = $('card'), mm = $('models'), wait = (ms: number) => new Promise(ok => setTimeout(ok, ms));
  let names: Name[] | null = null, model: Model, level: string, menu = false, big = store.get('aiscrn.big') === '1', busy = false, seq = 0, talk: Answered[] = [], logos: Record<string, string> = {}, S = S0, chat = newChat(); const bad = new Set<string>();
  { const [id, l] = (store.get('aiscrn.model') ?? '').split('|'), m = S.models.find(x => x.id === id); model = m ?? S.models[0]; level = m?.levels.includes(l) ? l : model.level }
  const logo = (t: string) => logos[t] && !bad.has(t) ? issuerLogoSrc(t, logos[t]) : null, mark = (m: Model) => { const x = MARK[m.id.split('/')[0]]; if (!x) return ''; const src = 'data:image/svg+xml;base64,' + btoa(x); return x.includes('currentColor') ? `<span class="ml mono" style="--logo:url(&quot;${src}&quot;)" aria-hidden="true"></span>` : `<img class="ml" src="${src}" alt="">` };

  /* ---- the card ---- */
  card.innerHTML = `<div class="ai-h"><svg class="ic" width="16" height="16" aria-hidden="true"><use href="#i-research"/></svg><h1>Ask the Screener</h1><span class="grow"></span><button type="button" class="btn ghost sm" data-a="hist" aria-expanded="false" aria-controls="hist" aria-label="History" title="History">${svg('M8 4.6V8l2.4 1.6M8 14A6 6 0 108 2a6 6 0 000 12')}<span>History</span></button><button type="button" class="btn ghost sm" data-a="new">New question</button><button type="button" class="btn ghost sm xp" data-a="size"></button></div><div class="ai-t" role="log" aria-label="Conversation" tabindex="-1"></div>${S.on ? '' : '<div class="off0" role="status">The AI is switched off: no model key is set. The Screener works without it.</div>'}<form class="cp"${S.on ? '' : ' data-off'}><div class="tx"><div class="hl" aria-hidden="true"></div><textarea rows="1" maxlength="${S.longest}" placeholder="Ask in your own words, @ for a stock or sector…" aria-label="Your question. Type @ to choose a stock, a sector, an indicator …" aria-autocomplete="list" aria-controls="names" aria-expanded="false"${S.on ? '' : ' disabled'}></textarea></div><div class="cp-b"><button type="button" class="mt0" data-a="model" aria-haspopup="dialog" aria-expanded="false"></button><button type="submit" aria-label="Send" aria-disabled="true">${svg('M8 13V3M4 7l4-4 4 4')}</button></div></form><div class="cp-n">The AI writes the conditions; every figure comes from the Screener. Check your spelling: a typo can be read as something else.</div>`;
  const thread = card.querySelector<HTMLElement>('.ai-t')!, cp = card.querySelector('form')!, ta = cp.querySelector('textarea')!, hl = cp.querySelector<HTMLElement>('.hl')!, sb = cp.querySelector<HTMLElement>('[type=submit]')!, mt = cp.querySelector<HTMLElement>('.mt0')!, xp = card.querySelector<HTMLElement>('.xp')!;
  const add = (cls: string, html: string) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; thread.append(e); return e };
  /* the newest question stays in sight: an answer longer than the view is read from its start */
  const down = () => { const q = [...thread.querySelectorAll<HTMLElement>('.me')].pop(), end = thread.scrollHeight - thread.clientHeight; thread.scrollTop = q ? Math.min(end, q.offsetTop - thread.offsetTop - 14) : 0 };
  const wide = () => thread.clientWidth > 700, typed = () => { dress(); ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, parseFloat(getComputedStyle(ta).maxHeight)) + 'px'; ta.parentElement!.style.setProperty('--tx', ta.offsetHeight + 'px') /* the room it takes, for the iPhone's smaller drawing (page.css) */; hl.style.right = ta.offsetWidth - ta.clientWidth - 6 + 'px'; hl.scrollTop = ta.scrollTop; sb.setAttribute('aria-disabled', String(!ta.value.trim() || busy || !S.on)) };

  /* ---- an answer ---- */
  /* a table goes from narrow to wide with its card: one key is left of several in a narrow one */
  const by = (r: Reply) => { if (!r.by) return `<div class="by"><span>${r.kind === 'screen' && r.pressed ? 'From the table above' : 'From your history'} · no AI was asked, no cost</span></div>`; const m =  S.models.find(x => x.id === r.by.model); return `<div class="by">${m ? mark(m) : ''}<span>${esc(r.by.name)} · ${levelName(r.by.level)} · ${r.by.tries ? `${(r.by.ms / 1000).toFixed(1)} s · ${usd(r.by.usd)}${r.by.tries > 1 ? ' · asked twice' : ''}` : 'read before, no cost'}</span></div>` };
  function paint(a: Answered): void {
    const r = a.r, id = r.language === 'id', last = talk[talk.length - 1] === a;
    if (r.kind === 'screen') {
      const w = a.first!.words, wait = pending(a), on = (k: string, v: string) => !a.off.some(x => x.k === k && x.v === v), hue = (c: string) => w.conds.findIndex(x => x.id === c), left = wait ? leftOf(a) : null;
      // while a change waits the chips are those left, and what is under them is the result of before
      const said = wait ? { ask: left ?? a.first!.ask, words: { groups: w.groups, stocks: w.stocks.filter(p => on(p.k, p.v)), conds: w.conds.filter(c => on('cond', c.id)), rank: w.rank && on('rank', '') ? w.rank : null, like: w.like && on('like', '') ? w.like : null } } : r, n = counted(said), found = table(r, { last: last && !wait, wide: wide(), logo, id, kept: a.kept?.name, sort: wide() ? a.sort : a.sort.slice(-1) }), d = dates(r);
      a.e.innerHTML = `<p${wait ? ' class="was"' : ''}>${r.note ? esc(r.note) + ' ' : ''}${sentence(r, id, a.more, a.ran.length > 0 && !a.left, SPIKE.test(a.q))}${a.sort.length ? '' : apart(r, id)}${d.why}</p>${n ? chips(said, !last, hue, !wide()) : ''}${gone(a.off, !!a.goneAll, last, wide(), a.left ? 'Left out' : 'Taken off')}${wait ? `${last ? waiting(left ? n : 0, id) : ''}<div class="old" inert>${r.answer.match ? found : ''}</div>` : found + below(r)}${d.late}${by(r)}`; even(a.e, wide());
    }
    else if (r.kind === 'days') { const d = dates(r); a.e.innerHTML = `<p>${r.note ? esc(r.note) + ' ' : ''}${daysSentence(r, id, SPIKE.test(a.q))}${d.why}</p>${chips({ ask: r.ask, words: { ...r.words, stocks: [{ k: '', v: '', text: r.stock }] } }, true, undefined, !wide())}${daysTable(r, { wide: wide(), sort: wide() ? a.sort : a.sort.slice(-1) })}${d.late}${by(r)}`; even(a.e, wide()) }
    else if (r.kind === 'table') { const w = wide(); a.e.innerHTML = `<p>${r.note ? esc(r.note) + ' ' : ''}${r.says?.[r.language] ?? ''}${why(r.dates, !!r.dates.flow)}</p>${tables.understood(r, !w)}${tables.table(r, { wide: w, logo, sort: w ? a.sort : a.sort.slice(-1) })}${tables.under(r)}${by(r)}`; even(a.e, w); if (r.data.shape === 'unusual') align(a.e) }
    else if (r.kind === 'stock') a.e.innerHTML = `<p>${r.note ? esc(r.note) + ' ' : ''}${aboutSentence(r.about, id)}${why(r.dates, true)}</p>${aboutCard(r, { logo, id })}${by(r)}`;
    else if (r.kind === 'ask') a.e.innerHTML = `<p>${esc(r.question)}</p><div class="cho">${r.choices.map(c => `<button type="button" data-q="${esc(c.title)}"${last ? '' : ' disabled'}><b>${esc(c.title)}</b><small>${esc(c.detail)}</small></button>`).join('')}</div>${by(r)}`;
    else if (r.kind === 'cannot') a.e.innerHTML = `<div class="no0"><p><b>${id ? 'Screener belum bisa menjawab itu.' : 'The Screener cannot answer that yet.'}</b>${r.missing.length ? ` ${id ? 'Di luar yang bisa dijawab' : 'Outside what it can tell'}: ${esc(r.missing.join(', '))}.` : ''}</p>${r.note ? `<p>${esc(r.note)}</p>` : ''}${stands(r, id)}</div><p>${id ? 'Yang bisa disaring sekarang: harga, volume, indikator teknikal, arus asing dan broker, pola candle, pola chart, dan Radar.' : 'What can be screened now: prices, volume, technical indicators, foreign and broker flow, candle and chart patterns, and the Radar.'}</p>${by(r)}`;
    else a.e.innerHTML = `<div class="no0"><p><b>${id ? 'Pertanyaan itu belum bisa saya terjemahkan menjadi syarat.' : 'That question could not be turned into conditions.'}</b></p><p>${id ? 'Coba tulis lebih singkat, satu atau dua syarat dulu.' : 'Try it shorter, with one or two conditions first.'}</p></div>${by(r)}`;
  }
  const suggest = (xs: string[]) => { thread.querySelector('.sg')?.remove(); if (S.on && xs.length) add('sg', xs.map(t => `<button type="button" data-q="${esc(t)}">${asked(t, names, logo)}</button>`).join('')) };
  const turns = (): Turn[] => talk.flatMap((a): Turn[] => a.r.kind === 'screen' ? [{ q: a.q, ...(a.r.answer.match ? { top: ordered(a.r).slice(0, 5).map(r => r.t) } : {}), ask: leftOf(a) ?? a.r.ask, ...(a.off.length && leftOf(a) ? { gone: a.off.map(x => x.text) } : {}) }] : a.r.kind === 'ask' ? [{ q: a.q, said: a.r.question }] : a.r.kind === 'table' ? [{ q: a.q, ...(a.r.data.shape === 'groups' ? {} : { top: tables.named(a.r) }), ask: a.r.ask, table: a.r.table }] : a.r.kind === 'days' ? [{ q: a.q, stock: a.r.stock, ask: a.r.ask }] : a.r.kind === 'stock' ? [{ q: a.q, stock: a.r.stock }] : []).slice(-TURNS);
  /** an answer that has come, as the newest of the conversation */
  function hold(e: HTMLElement, q: string, r: Reply, before: Turn[], prev: Answered | undefined): void {
    const was = before[before.length - 1], a: Answered = { e, q, r, note: '', more: before.length > 0 && r.kind === 'screen' && kept(was.ask, r.ask), off: [], ran: [], sort: [] };
    if (r.kind === 'screen') {
      const again = r.by && was?.ask && same(was.ask, r.ask, was.gone?.length ?? 0, counted(r), r.language === 'id'); if (again) { r.note = `${again} ${r.note}`.trim() /* a part of the question that was left out is said, whatever else is (ERRORS M1510) */; a.more = false } a.note = r.note; a.first = { ask: r.ask, words: r.words, answer: r.answer, dates: r.dates };
      const old = prev?.r.kind === 'screen' ? leftOf(prev) : null, lost = old ? leftOut(r, { ...prev!.first!, ask: old }) : []; if (lost.length) { a.first = { ...a.first, ask: { ...r.ask, logic: old!.logic, need: old!.need, conds: old!.conds }, words: { ...r.words, conds: lost } }; a.off = lost.map(w => ({ k: 'cond', v: w.id, text: w.text })); a.ran = [...a.off]; a.left = a.unread = true }
    }
    talk.push(a); if (prev) paint(prev); paint(a);
  }
  async function ask(q: string): Promise<void> {
    q = coded(q.trim().replace(/[\u2002\u2003]/g, ' '), names ?? []); if (!q || busy || !S.on) return; const n = ++seq; busy = true; shut(); thread.querySelector('.sg')?.remove(); thread.querySelector('.hello')?.remove(); const before = turns(), prev = talk[talk.length - 1], chosen = picked; add('me', `${chosen ? `<span class="qt0">${esc(chosen)}</span>` : ''}${asked(q, names, logo)}`); ta.value = ''; closeAt(); pick(''); typed();
    const e = add('an', '<span class="wt" role="status"><i></i><span>Reading your question…</span></span>'), t0 = Date.now(), tick = setInterval(() => { const s = Math.round((Date.now() - t0) / 1000), x = e.querySelector('.wt span'); if (x && s >= 5) x.textContent = `Reading your question… ${s} s` }, 1000); down();
    try { const r = await api.ask(q, before, model.id, level, chosen, chat); if (n !== seq) return;
      // what something means stands beside the conversation: the screen above stays the one that is changed, taken apart and gone on from
      if (r.kind === 'explain') { e.innerHTML = explained(r, !wide()) + by(r); suggest(prev && prev.r.kind === 'screen' && pending(prev) ? [] : next(prev?.r ?? r)); return }
      hold(e, q, r, before, prev); suggest(next(r)); hist.add(q, r) }
    catch (x) { if (n !== seq) return; e.innerHTML = `<div class="no0" role="alert"><p>${esc(x instanceof Said ? x.message : 'Something went wrong on this page. Ask again.')}</p><button type="button" class="btn sm" data-q="${esc(q)}">Ask again</button></div>`; if (!(x instanceof Said)) console.error(x) }
    finally { clearInterval(tick); if (n === seq) { busy = false; typed(); down() } }
  }
  /* ---- a name chosen with @ (UD936, the user 2026-12-27: "kita bisa refer ke tickernya. Cari saham seperti @wiim", "termasuk juga sektor industri dan lain-lain"): the list is read once, at the first @ ---- */
  const am = document.createElement('div'); am.className = 'am'; am.id = 'names'; am.hidden = true; am.setAttribute('role', 'listbox'); am.setAttribute('aria-label', 'Names to choose from'); document.body.append(am);
  let reading: Promise<void> | null = null, found: Name[] = [], on = 0, /** the name chosen last: its @ asks nothing more while it stands there */ put1: { at: number; n: string } | null = null;
  const closeAt = () => { am.hidden = true; ta.setAttribute('aria-expanded', 'false'); ta.removeAttribute('aria-activedescendant') };
  const readNames = () => reading ??= api.names().then(x => { names = x; drawAt(); typed(); hist.draw() }, () => { reading = null /* asked again at the next key */ });
  /** the names in the field as pills (the user 2026-12-27: "label sahamnya icon pills"): the field stays a plain one, its letters hidden under the same letters drawn with them; the spaces beside a name are wide ones, for the pill's ends */
  function dress(): void {
    if (!names) { if (ta.value.includes('@')) readNames(); delete hl.parentElement!.dataset.p; return }
    const open = am.hidden ? -1 : mention(ta.value, ta.selectionStart ?? 0)?.at, xs = named(ta.value, names).filter(x => x.at !== open);
    const [a, b] = [ta.selectionStart ?? 0, ta.selectionEnd ?? 0]; let moved = false; for (const x of xs) for (const k of [x.at - 1, x.at + 1 + x.n.length]) if (ta.value[k] === ' ') { ta.setRangeText('\u2003', k, k + 1); moved = true } if (moved) ta.setSelectionRange(a, b);
    if (xs.length) { hl.innerHTML = dressed(ta.value, xs, logo); hl.parentElement!.dataset.p = '' } else { hl.textContent = ''; delete hl.parentElement!.dataset.p }
  }
  function drawAt(): void {
    const m = mention(ta.value, ta.selectionStart ?? 0); if (!m || document.activeElement !== ta || (put1 && put1.at === m.at && ta.value.startsWith(put1.n, m.at + 1))) return closeAt();
    if (!names) { readNames(); return closeAt() }
    found = matching(names, m.q); on = Math.min(on, Math.max(0, found.length - 1)); if (!found.length) return closeAt();
    am.innerHTML = found.map((x, k) => `<div role="option" id="at${k}" aria-selected="${k === on}" data-k="${k}">${nameRow(x, logo)}</div>`).join(''); const c = cp.getBoundingClientRect(); am.style.left = c.left + 'px'; am.style.width = Math.min(440, c.width) + 'px'; am.style.bottom = innerHeight - c.top + 6 + 'px'; am.style.maxHeight = Math.max(120, c.top - 14) + 'px'; am.hidden = false; am.children[on].scrollIntoView({ block: 'nearest' }); ta.setAttribute('aria-expanded', 'true'); ta.setAttribute('aria-activedescendant', `at${on}`);
  }
  function put(k: number): void { const x = found[k], caret = ta.selectionStart ?? 0, m = mention(ta.value, caret); if (!x || !m) return; const rest = ta.value.slice(caret).replace(/^\s+/, ''), head = `${ta.value.slice(0, m.at)}@${x[1]} `; ta.value = head + rest; ta.setSelectionRange(head.length, head.length); put1 = { at: m.at, n: x[1] }; on = 0; closeAt(); typed(); ta.focus({ preventScroll: true }) }
  /** the keys of the open list; true when one was its */
  function keyAt(e: KeyboardEvent): boolean {
    const c = ta.selectionStart ?? 0; if (e.key === 'Backspace' && names && c === ta.selectionEnd && !e.isComposing) { const x = named(ta.value, names).find(x => x.at + 1 + x.n.length === c); if (x && am.hidden) ta.setSelectionRange(x.at, c) /* the key then takes the whole pill away */; return false }
    if (am.hidden || e.isComposing) return false; const k = e.key; if (k === 'ArrowDown' || k === 'ArrowUp') { on = (on + (k === 'ArrowDown' ? 1 : found.length - 1)) % found.length; drawAt() } else if (k === 'Enter' || k === 'Tab') put(on); else if (k === 'Escape') { closeAt(); typed() } else return false; e.preventDefault(); e.stopPropagation(); return true }
  am.addEventListener('mousedown', e => e.preventDefault()); am.addEventListener('click', e => { const o = (e.target as Element).closest<HTMLElement>('[data-k]'); if (o) put(Number(o.dataset.k)) }); ta.addEventListener('blur', () => { closeAt(); typed() }); ta.addEventListener('scroll', () => { hl.scrollTop = ta.scrollTop }); addEventListener('resize', typed); ta.addEventListener('click', drawAt);

  /* ---- text of the conversation as what a question is about (UD935): chosen, then the right button; on a touch screen a button beside it ---- */
  let picked = ''; const cx = document.createElement('div'), cm = document.createElement('div'); cx.className = 'cx'; cx.hidden = true; cp.prepend(cx); cm.className = 'cm'; cm.hidden = true; cm.setAttribute('role', 'menu'); document.body.append(cm);
  const plainOf = (t: string) => t.replace(/\s+/g, ' ').trim().slice(0, 600);
  /** the text chosen inside an answer or a question, or '' */
  const chosenText = () => { const g = getSelection(); return g && !g.isCollapsed && g.anchorNode && thread.contains(g.anchorNode) && thread.contains(g.focusNode) ? plainOf(g.toString()) : '' };
  function pick(t: string): void { picked = t; cx.hidden = !t; cx.innerHTML = t ? `<span>Context</span><q title="${esc(t)}">${esc(t)}</q><button type="button" data-a="nopick" aria-label="Remove the context">${svg('M4 4l8 8M12 4l-8 8')}</button>` : ''; if (t && S.on) ta.focus({ preventScroll: true }) }
  const closeCm = () => { cm.hidden = true };
  function openCm(x: number, y: number, t: string): void { const short = t.length > 28 ? t.slice(0, 27).trimEnd() + '…' : t; cm.innerHTML = `<button type="button" role="menuitem" data-a="pick">Use “${esc(short)}” as context</button><button type="button" role="menuitem" data-a="copy">Copy</button>`; cm.dataset.t = t; cm.hidden = false; const w = cm.offsetWidth, h = cm.offsetHeight; cm.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px'; cm.style.top = (y + h + 8 > innerHeight ? Math.max(8, y - h) : y) + 'px' }
  thread.addEventListener('contextmenu', e => { const t = chosenText() || (e.target as Element).closest<HTMLElement>('tr[data-t]')?.dataset.t || (e.target as Element).closest('.ab-h')?.querySelector('b')?.textContent || ''; if (!t || !S.on) return; e.preventDefault(); openCm(e.clientX, e.clientY, t); if (!e.clientX && !e.clientY || e.button !== 2) cm.querySelector('button')!.focus() });
  if (matchMedia('(pointer:coarse)').matches) document.addEventListener('selectionchange', () => { const t = chosenText(); if (!t) { if (!cm.contains(document.activeElement)) closeCm(); return } const b = getSelection()!.getRangeAt(0).getBoundingClientRect(); openCm(b.left, b.bottom + 10, t) });
  thread.addEventListener('scroll', closeCm, { passive: true });
  /** whether a screen goes on from the one before: it holds a condition or a part of the market of it */
  const kept = (a: Ask | undefined, b: Ask) => !!a && narrower(a, b);
  /* ---- parts taken off and put back: nothing is asked until Screen now, so one press is one screen ---- */
  /** the first answer's screen without the parts that are off; null when nothing is left */
  const leftOf = (a: Answered): Ask | null => a.off.reduce<Ask | null>((b, x) => b && without(b, x.k, x.v), a.first!.ask), pending = (a: Answered) => a.off.map(keyOf).sort().join() !== a.ran.map(keyOf).sort().join();
  /** the focus after a press: the next button of the same row, so several go one after another; else Screen now, else the first x */
  const land = (a: Answered, row = '', at = 0) => { const xs = row ? [...a.e.querySelectorAll<HTMLElement>(row)] : []; (xs[Math.min(at, xs.length - 1)] ?? a.e.querySelector<HTMLElement>('[data-a="now"]:not([disabled])') ?? a.e.querySelector<HTMLElement>('.uc button') ?? ta).focus({ preventScroll: true }) };
  function change(a: Answered, off: Off[]): void { if (!a.first || busy || talk[talk.length - 1] !== a) return; const row = ['.un:not(.gn) .uc button', '.gn .bk'].find(s => document.activeElement?.matches(s)), at = row ? [...a.e.querySelectorAll(row)].indexOf(document.activeElement!) : 0; a.off = off; paint(a); suggest(pending(a) ? [] : next(a.r)); land(a, row, at) }
  const cut = (a: Answered, k: string, v: string) => { if (k === 'group') { const ids = v.split(','), ps = a.first ? partsOf(a.first.words).filter(x => x.k === 'cond' && ids.includes(x.v) && !a.off.some(o => keyOf(o) === keyOf(x))) : []; return ps.length ? change(a, [...a.off, ...ps]) : undefined } const p = a.first && partsOf(a.first.words).find(x => x.k === k && x.v === v); if (p && !a.off.some(x => keyOf(x) === keyOf(p))) change(a, [...a.off, p]) }, back = (a: Answered, key: string) => change(a, a.off.filter(x => keyOf(x) !== key));
  async function now(a: Answered | undefined): Promise<void> {
    if (!a?.first || a.r.kind !== 'screen' || busy || talk[talk.length - 1] !== a || !pending(a)) return; const b = leftOf(a); if (!b) return; const n = ++seq, ran = a.off, go = a.e.querySelector<HTMLElement>('[data-a="now"]'); busy = true; if (go) { go.setAttribute('aria-disabled', 'true'); go.querySelector('span')!.textContent = 'Screening…' }
    try { const s = ran.length || a.unread ? await api.screen(b) : a.first; if (n !== seq) return; if (!ran.length && a.unread) { a.first = { ask: s.ask, words: s.words, answer: s.answer, dates: s.dates }; a.unread = false } a.r = { ...a.r, ...s, note: ran.length || a.left ? '' : a.note }; a.ran = ran; a.left = false; a.kept = undefined } catch (x) { if (n === seq) toast(x instanceof Said ? x.message : 'The screen could not run. Try again.') }
    if (n !== seq) return; busy = false; paint(a); suggest(pending(a) ? [] : next(a.r)); typed(); land(a); down();
  }
  /* the table by a head clicked: the page alone, nothing is asked */
  function order(a: Answered, sort: SortKey[], k = ''): void { a.sort = sort; if (list) return list.order(k); paint(a); (k ? a.e.querySelector<HTMLElement>(`[data-s="${CSS.escape(k)}"]`) : a.e.querySelector<HTMLElement>('.hs'))?.focus({ preventScroll: true }) }
  /* all the rows of an answer in a window (list.ts); its order is the answer's own, which the table behind it takes when it closes */
  let list: (Whole & { a: Answered }) | null = null;
  function whole(a: Answered, second = false): void {
    const r = a.r, closed = () => { list = null; paint(a); a.e.querySelector<HTMLElement>(`[data-a="all"]${second ? '[data-n]' : ':not([data-n])'}`)?.focus({ preventScroll: true }) };
    if (r.kind === 'table') { const of = tables.of(r); list = { a, ...openList({ title: titleOf(tables.count(r, second), of), sub: a.q, of, find: tables.finds(r), foot: '', chips: w => tables.understood(r, !w), lay: (q, w) => tables.all(r, q, { wide: w, logo, sort: w ? a.sort : a.sort.slice(-1) }, second), closed }) }; return }
    if (r.kind !== 'screen' && r.kind !== 'days') return; const stock = r.kind === 'screen', of: [string, string] = stock ? ['stock', 'stocks'] : ['day', 'days'], said = stock ? r : { ask: r.ask, words: { ...r.words, stocks: [{ k: '', v: '', text: r.stock }] } }, sort = (w: boolean) => w ? a.sort : a.sort.slice(-1);
    list = { a, ...openList({ title: titleOf(stock ? r.answer.rows.length : r.found.days.length, of), sub: a.q, of, find: stock, foot: stock && !r.words.like ? acts(a.kept?.name, innerWidth > 700) : '', chips: w => counted(said) ? chips(said, true, stock ? c => a.first!.words.conds.findIndex(x => x.id === c) : undefined, !w) : '',
      lay: (q, w) => stock ? allStocks(r, q, { wide: w, logo, sort: sort(w) }) : allDays(r, sort(w)), closed }) };
  }
  const clean = () => { seq++; busy = false; shut(); pick(''); closeCm(); closeAt(); hideWhy(); talk = []; thread.innerHTML = '' };
  function fresh(): void { clean(); chat = newChat(); hist.draw(); add('an hello', '<p><b>Tanya apa saja yang bisa disaring.</b> Harga, volume, indikator teknikal, arus asing dan broker, pola candle, pola chart, atau Radar.</p>'); suggest(FIRST); typed(); if (S.on) ta.focus({ preventScroll: true }) }

  /* ---- the history (UD938): a column beside the chat, over it in a narrow window; a conversation of it opened goes on as itself ---- */
  const hb = card.querySelector<HTMLElement>('[data-a="hist"]')!, he = $('hist'), over = matchMedia('(max-width:960px)');
  const hist = history({ api, e: he, button: hb, names: () => names, readNames: () => { if (!names) void readNames() }, logo, now: () => chat, open: id => void recall(id), removed: ids => { if (ids.includes(chat)) chat = newChat() /* what is asked next is a conversation of its own */ }, say: (t, undo) => toast(t, undo), fail: (e, t) => { toast(e instanceof Said ? e.message : t); if (!(e instanceof Said)) console.error(e) } });
  /** `own`: by a press, which this browser remembers for a wide window */
  function side(on: boolean, own = false): void { hist.show(on); card.inert = on && over.matches; if (own && !over.matches) store.set('aiscrn.hist', on ? '1' : '0'); fit(); if (own && over.matches) (on ? he.querySelector<HTMLElement>('[data-h="close"]')! : hb).focus({ preventScroll: true }) }
  async function recall(id: string): Promise<void> {
    if (over.matches) side(false); clean(); chat = id; hist.draw(); const n = seq, e = add('an', '<span class="wt" role="status"><i></i><span>Working it out again…</span></span>'); busy = true; typed();
    try { const xs = await api.recall(id); if (!names && xs.some(x => x.q.includes('@'))) await readNames(); if (n !== seq) return; e.remove(); const now = new Date(); for (const x of xs) { const before = turns(), prev = talk[talk.length - 1]; add('me', asked(x.q, names, logo)); hold(add('an', ''), x.q, x.answer.kind === 'gone' ? lapsed(x.answer.language) : { ...x.answer, note: `${told(x, x.answer, now)} ${'note' in x.answer ? x.answer.note : ''}`.trim() } as Reply, before, prev) } suggest(next(talk[talk.length - 1].r)) }
    catch (x) { if (n !== seq) return; chat = newChat(); e.innerHTML = `<div class="no0" role="alert"><p>${esc(x instanceof Said ? x.message : 'Something went wrong on this page.')}</p></div>`; if (!(x instanceof Said)) console.error(x) }
    finally { if (n === seq) { busy = false; typed(); down() } }
  }
  /** its conditions are no longer the Screener's: an indicator or a list that has gone */
  const lapsed = (l: Again['answer']['language']): Reply => ({ kind: 'cannot', language: l, missing: [], note: l === 'id' ? 'Salah satu syaratnya sudah tidak ada di Screener. Tulis lagi pertanyaannya.' : 'One of its conditions is no longer in the Screener. Ask it again.' });

  /* ---- the size, the model ---- */
  const sized = () => { card.classList.toggle('big', big); xp.innerHTML = big ? svg('M13.5 6.5h-4v-4M2.5 9.5h4v4M9.5 6.5L14 2M6.5 9.5L2 14') : svg('M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5L9 7M2.5 13.5L7 9'); xp.title = big ? 'Smaller' : 'Larger'; xp.setAttribute('aria-label', big ? 'Make the chat smaller' : 'Make the chat larger') };
  let was = 0; const fit = () => { $('app').style.setProperty('--aih', Math.max(440, innerHeight - card.getBoundingClientRect().top - scrollY - 20) + 'px'); if (menu) drawM(); if (thread.clientWidth !== was) { was = thread.clientWidth; talk.forEach(paint) } hist.fit() };
  const trig = () => { mt.innerHTML = `${mark(model)}<span class="mn0">${esc(model.name)}</span><span class="ml0">${levelName(level)}</span>${svg('M4.5 6.5L8 10l3.5-3.5')}`; mt.setAttribute('aria-expanded', String(menu)); mt.setAttribute('aria-label', `Model: ${model.name}, reasoning ${level}`) };
  function drawM(): void { const y = mm.querySelector('.mo0')?.scrollTop ?? 0; mm.innerHTML = `<div class="mh0"><strong>AI model</strong><small>Price per 1M tokens · ${clockOf(S.prices_at)}</small></div><div class="mo0">${S.models.map((m, k) => `<div class="mc0${m === model ? ' chosen' : ''}"><button type="button" class="mb0" data-m="${k}" aria-pressed="${m === model}"><span class="br0">${mark(m)}<span><small>${esc(m.id.split('/')[0])}</small><strong>${esc(m.name)}</strong></span></span><span class="st0"><span><small>Input</small><b>${usdPrice(m, 'in')}</b></span><span><small>Output</small><b>${usdPrice(m, 'out')}</b></span></span><span class="id0">${esc(m.id)}</span></button>${m === model ? `<div class="lv0" role="radiogroup" aria-label="Reasoning"><small>Reasoning</small>${m.levels.map(l => `<button type="button" role="radio" aria-checked="${l === level}" data-l="${l}">${levelName(l)}</button>`).join('')}</div>` : ''}</div>`).join('')}</div>`;
    const c = cp.getBoundingClientRect(), w = Math.min(420, innerWidth - 24), o = mm.querySelector<HTMLElement>('.mo0')!; o.scrollTop = y; mm.style.width = w + 'px'; mm.style.left = Math.max(12, Math.min(c.left, innerWidth - 12 - w)) + 'px'; mm.style.bottom = innerHeight - c.top + 10 + 'px'; o.style.maxHeight = Math.max(180, Math.min(444, c.top - 90)) + 'px' }
  function shut(): void { if (!menu) return; menu = false; mm.hidden = true; trig() }
  const choose = () => { store.set('aiscrn.model', `${model.id}|${level}`); drawM(); trig() };
  let tT = 0; const toast = (t: string, undo?: () => void) => { const e = $('toast'); e.innerHTML = `<span>${esc(t)}</span>${undo ? '<button type="button">Undo</button>' : ''}`; e.hidden = false; const b = e.querySelector('button'); if (b) b.onclick = () => { e.hidden = true; undo!() }; clearTimeout(tT); tT = window.setTimeout(() => { e.hidden = true }, undo ? 8000 : 3200) };

  /* ---- to the other pages ---- */
  const open = (a: Answered) => { if (a.r.kind !== 'screen') return; hand('scrn.open', { ...forScreener(a.r), ...(a.kept ? { mine: a.kept.id } : {}) }); api.go('screener2') };
  /* saved from the conversation or from the window of all its rows: both say it from then on, and the focus stands on the way to it */
  const save = (a: Answered) => { const s = a.r; if (s.kind !== 'screen') return; askSave(s, x => { if (a.r.kind !== 'screen' || a.r.ask !== s.ask) return; a.kept = { id: x.id, name: x.name }; const on = list?.a === a ? document.querySelector('.lw .act') : null; for (const e of [a.e.querySelector('.act'), on]) if (e) e.outerHTML = acts(x.name, e === on ? innerWidth > 700 : wide()); ((on ? document.querySelector('.lw') : a.e)!).querySelector<HTMLElement>('[data-a="open"]')?.focus({ preventScroll: true }) }) };
  /** the stocks of a sector that was pressed: a screen of the same conditions, no model is asked */
  async function stocksOf(a: Answered, t: string): Promise<void> {
    const x = a.r.kind === 'table' && !busy ? tables.screenOf(a.r, t) : null; if (!x || a.r.kind !== 'table') return; const n = ++seq, language = a.r.language, before = turns(), prev = talk[talk.length - 1]; busy = true; document.querySelector<HTMLElement>('.lw [data-x-close],.lw .xw-x')?.click(); thread.querySelector('.sg')?.remove(); add('me', esc(x.q)); const e = add('an', '<span class="wt" role="status"><i></i><span>Screening…</span></span>'); down();
    try { const s = await api.screen(x.ask); if (n !== seq) return; hold(e, x.q, { kind: 'screen', language, note: '', pressed: true, ...s }, before, prev); suggest(next(talk[talk.length - 1].r)) }
    catch (y) { if (n !== seq) return; e.innerHTML = `<div class="no0" role="alert"><p>${esc(y instanceof Said ? y.message : 'Something went wrong on this page. Try again.')}</p></div>`; if (!(y instanceof Said)) console.error(y) }
    finally { if (n === seq) { busy = false; typed(); down() } }
  }
  const row = (a: Answered, t: string) => { if (a.r.kind === 'table' && a.r.data.shape === 'groups') return void stocksOf(a, t); if (a.r.kind === 'days' || a.r.kind === 'table') { try { localStorage.setItem(SYMBOL, t) } catch { /* storage off: its own symbol */ } return api.go('terminal') } if (a.r.kind !== 'screen') return; const r = a.r.answer.rows.find(x => x.t === t), p = r && shown(a.r, r), w = a.r.words.conds.find(x => x.kind === 'pattern'); if (p && w) { hand('pscan.open', { ticker: t, tf: w.tf === 'daily' ? '1D' : w.tf, type: p.k }); api.go('pattern_scan') } else { try { localStorage.setItem(SYMBOL, t) } catch { /* storage off: its own symbol */ } api.go('terminal') } };

  /* a line of a stock's card: the screen it stands for in the Screener, a pattern in Pattern Scan */
  const from = (a: Answered, f: string) => { if (a.r.kind !== 'stock') return; const [k, j] = f.split(':'), x = (a.r.about as any)[k][+j]; if (k === 'patterns') { hand('pscan.open', { ticker: a.r.stock, tf: x.tf === 'daily' ? '1D' : x.tf, type: x.k }); return api.go('pattern_scan') } hand('scrn.open', { name: x.n ?? x.text, conds: [...x.ask.conds, ...(x.ask.rank ? [{ ...x.ask.rank.c, id: 'rank', op: x.ask.rank.dir === 'high' ? 'gt' : 'lt', v: x.v, v2: null }] : [])], uni: x.ask.uni, logic: x.ask.logic, need: x.ask.need }); api.go('screener2') };
  const answerOf = (e: Element) => e.closest('.lw') ? list?.a : talk.find(a => a.e === e.closest('.an'));
  document.addEventListener('click', e => {
    const t = (e.target as Element).closest<HTMLElement>('[data-q],[data-x],[data-back],[data-s],[data-f],[data-a],[data-m],[data-l],tr[data-t]'); if (menu && !(e.target as Element).closest('.amm,.mt0')) shut(); if (!cm.hidden && !cm.contains(e.target as Node)) closeCm(); if (!t) return; const d = t.dataset,  a = answerOf(t);
    if (d.m) { model = S.models[+d.m]; if (!model.levels.includes(level)) level = model.level; choose(); mm.querySelector<HTMLElement>(`[data-m="${d.m}"]`)!.focus({ preventScroll: true }) } else if (d.l) { level = d.l; choose(); mm.querySelector<HTMLElement>(`[data-l="${d.l}"]`)!.focus({ preventScroll: true }) }
    else if (d.a === 'model') { menu = !menu; mm.hidden = !menu; if (menu) drawM(); trig() } else if (d.a === 'size') { big = !big; store.set('aiscrn.big', big ? '1' : '0'); sized(); typed(); fit(); down() } else if (d.a === 'new') fresh(); else if (d.a === 'hist') side(he.hidden, true);
    else if (d.a === 'all' && a) whole(a, !!d.n); else if (d.a === 'gone' && a) { a.goneAll = true; paint(a) } else if (d.back && a) back(a, d.back); else if (d.a === 'now' && a) void now(a); else if (d.s && a) order(a, sortBy(a.sort, d.s, list ? list.wide() : wide()), d.s); else if (d.a === 'unsort' && a) order(a, []); else if (d.a === 'open' && a) open(a); else if (d.a === 'save' && a) save(a); else if (d.x && a) cut(a, d.x, d.v ?? ''); else if (d.a === 'pick') { pick(cm.dataset.t ?? ''); closeCm(); getSelection()?.removeAllRanges() } else if (d.a === 'copy') { void navigator.clipboard?.writeText(cm.dataset.t ?? '').catch(() => {}); closeCm() } else if (d.a === 'nopick') { pick(''); ta.focus() } else if (d.f && a) from(a, d.f); else if (d.t && a) { if (!chosenText()) row(a, d.t) /* the text of a row was chosen, not the row */ } else if (d.q) void ask(d.q);
  });
  document.addEventListener('keydown', e => { const t = e.target as HTMLElement; if (e.altKey && e.code === 'KeyS') { e.preventDefault(); void now(talk[talk.length - 1]) } else if (e.key === 'Escape' && hideWhy()) return; else if (e.key === 'Escape' && !he.hidden && over.matches) side(false, true); else if (e.key === 'Escape' && !cm.hidden) { closeCm(); ta.focus({ preventScroll: true }) } else if (e.key === 'Escape' && menu) { shut(); mt.focus() } else if (e.key === 'Enter' && t.matches?.('tr[data-t]')) { const a = answerOf(t); if (a) row(a, t.dataset.t!) } });
  document.addEventListener('error', e => { const t = (e.target as HTMLElement).dataset?.logo; if (t) { bad.add(t); (e.target as HTMLElement).remove() } }, true);
  ta.addEventListener('input', () => { on = 0; typed(); drawAt(); typed() }); ta.addEventListener('keydown', e => { if (keyAt(e)) return; if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void ask(ta.value) } }); cp.addEventListener('submit', e => { e.preventDefault(); void ask(ta.value) });
  let rT = 0; addEventListener('resize', () => { clearTimeout(rT); rT = window.setTimeout(fit, 80) });
  over.addEventListener('change', () => side(!over.matches && store.get('aiscrn.hist') !== '0'));
  whyTips(); patternTips(ps => api.patterns(ps), t => logo(t)); sized(); trig(); fresh(); side(!over.matches && store.get('aiscrn.hist') !== '0'); document.fonts?.ready.then(() => { was = 0; fit() }); void api.logos().then(x => { logos = x; logosCame(document, logo) }).catch(() => {}); document.body.dataset.ready = '1';
  // the prices of the models may come a moment after the page (the service reads them from OpenRouter)
  if (!S.prices_at) void wait(4000).then(() => api.start()).then(s => { S = { ...S, prices_at: s.prices_at, models: S.models.map(m => Object.assign(m, { price: s.models.find(x => x.id === m.id)?.price ?? null })) }; if (menu) drawM() }).catch(() => {});
}
