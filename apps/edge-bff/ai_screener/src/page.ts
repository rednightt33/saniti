/* The chat: a question, what it was read as, the stocks, and the next question. One request a question. A condition taken off or put back asks nothing: Screen now asks
   the Screener again, and no model. The page keeps the conversation
   while it is open and sends the last few turns with a question; nothing of it is stored. */
import { issuerLogoSrc } from '../../shared/issuer-logos.ts';
import deepseek from '../../static/model-logos/deepseek-color.svg?raw';
import xiaomi from '../../static/model-logos/xiaomimimo.svg?raw';
import { Said, type Api, type Ask, type Model, type Off, type Reply, type Screen, type Start, type Turn } from './api.ts';
import { without } from './without.ts';
import type { SortKey } from '../../shared/table-sort.ts';
import { FIRST, chips, clockOf, dates, day, esc, forScreener, gone, isFlow, levelName, next, partsOf, same, sentence, shown, sortBy, svg, table, usd, usdPrice, waiting } from './view.ts';

const store = { get: (k: 'aiscrn.model' | 'aiscrn.big') => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: 'aiscrn.model' | 'aiscrn.big', v: string) => { try { localStorage.setItem(k, v) } catch { /* storage off: for this page only */ } } };
/** what another page of this window opens: read by it at once and taken away (the Screener's `scrn.open`, Pattern Scan's `pscan.open`) */
const hand = (k: 'scrn.open' | 'pscan.open', v: unknown) => { try { sessionStorage.setItem(k, JSON.stringify({ ...v as object, at: Date.now() })) } catch { /* storage off: the page opens as it was */ } };
const MARK: Record<string, string> = { deepseek, xiaomi }, SYMBOL = 'ml.symbol', TURNS = 4;
/** `r`: the screen as it ran last; `first`: as the question gave it; `off`: the parts taken off now, `ran`: those that were off when it ran last */
interface Answered { e: HTMLElement; q: string; r: Reply; note: string; all: boolean; more: boolean; first?: Screen; off: Off[]; ran: Off[]; goneAll?: boolean; /** the heads clicked, in their order */ sort: SortKey[] }
const keyOf = (x: Off) => `${x.k}|${x.v}`;

export function start(api: Api, S0: Start): void {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, card = $('card'), mm = $('models'), wait = (ms: number) => new Promise(ok => setTimeout(ok, ms));
  let model: Model, level: string, menu = false, big = store.get('aiscrn.big') === '1', busy = false, seq = 0, talk: Answered[] = [], logos: Record<string, string> = {}, S = S0; const bad = new Set<string>();
  { const [id, l] = (store.get('aiscrn.model') ?? '').split('|'), m = S.models.find(x => x.id === id); model = m ?? S.models[0]; level = m?.levels.includes(l) ? l : model.level }
  const logo = (t: string) => logos[t] && !bad.has(t) ? issuerLogoSrc(t, logos[t]) : null, mark = (m: Model) => { const x = MARK[m.id.split('/')[0]]; if (!x) return ''; const src = 'data:image/svg+xml;base64,' + btoa(x); return x.includes('currentColor') ? `<span class="ml mono" style="--logo:url(&quot;${src}&quot;)" aria-hidden="true"></span>` : `<img class="ml" src="${src}" alt="">` };

  /* ---- the card ---- */
  $('days').innerHTML = [['pos', `Prices up to ${day(S.dates.price)}`, ''], ['warn', `Broker data up to ${day(S.dates.broker)}`, 'Foreign and broker figures come from broker data, which can be some days behind the prices'], ...(S.dates.patterns.daily ? [['pos', `Patterns up to ${day(S.dates.patterns.daily.as_of)}`, 'The newest day of Pattern Scan']] : [])].map(([k, t, tip]) => `<span class="pill ${k}"${tip ? ` title="${tip}"` : ''}><span class="dot"></span>${t}</span>`).join('');
  card.innerHTML = `<div class="ai-h"><svg class="ic" width="16" height="16" aria-hidden="true"><use href="#i-research"/></svg><b>Ask the Screener</b><span class="grow"></span><button type="button" class="btn ghost sm" data-a="new">New question</button><button type="button" class="btn ghost sm xp" data-a="size"></button></div><div class="ai-t" role="log" aria-label="Conversation" tabindex="-1"></div>${S.on ? '' : '<div class="off0" role="status">The AI is switched off: no model key is set. The Screener works without it.</div>'}<form class="cp"${S.on ? '' : ' data-off'}><textarea rows="1" maxlength="${S.longest}" placeholder="Ask in your own words…" aria-label="Your question"${S.on ? '' : ' disabled'}></textarea><div class="cp-b"><button type="button" class="mt0" data-a="model" aria-haspopup="dialog" aria-expanded="false"></button><button type="submit" aria-label="Send" aria-disabled="true">${svg('M8 13V3M4 7l4-4 4 4')}</button></div></form><div class="cp-n">The AI writes the conditions; every figure comes from the Screener.</div>`;
  const thread = card.querySelector<HTMLElement>('.ai-t')!, cp = card.querySelector('form')!, ta = cp.querySelector('textarea')!, sb = cp.querySelector<HTMLElement>('[type=submit]')!, mt = cp.querySelector<HTMLElement>('.mt0')!, xp = card.querySelector<HTMLElement>('.xp')!;
  const add = (cls: string, html: string) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; thread.append(e); return e };
  /* the newest question stays in sight: an answer longer than the view is read from its start */
  const down = () => { const q = [...thread.querySelectorAll<HTMLElement>('.me')].pop(), end = thread.scrollHeight - thread.clientHeight; thread.scrollTop = q ? Math.min(end, q.offsetTop - thread.offsetTop - 14) : 0 };
  const wide = () => thread.clientWidth > 700, typed = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 112) + 'px'; sb.setAttribute('aria-disabled', String(!ta.value.trim() || busy || !S.on)) };

  /* ---- an answer ---- */
  /* equal gaps between the columns (UI_TABLES_LAYOUT.md T1); a table wider than its card leaves out the columns it can spare, one by one */
  const gaps = (t: HTMLTableElement) => { const big = wide(), least = big ? 15 : 8, edge = big ? 16 : 12 /* room for a head's sort mark */, seen = (r: HTMLTableRowElement) => [...r.cells].filter(c => !c.hidden), rows = [...t.rows], cols = seen(rows[0]).length, wrap = t.parentElement!; t.style.width = 'auto'; for (const r of rows) seen(r).forEach((c, i) => { c.style.paddingLeft = i ? '0' : '12px'; c.style.paddingRight = '0' });
    const w = seen(rows[0]).map(c => c.getBoundingClientRect().width), room = (wrap.clientWidth - edge - w.reduce((a, b) => a + b, 0)) / Math.max(1, cols - 1), gap = Math.max(least, room); for (const r of rows) seen(r).forEach((c, i) => { if (i) c.style.paddingLeft = gap + 'px'; if (i === cols - 1) c.style.paddingRight = edge + 'px' }); t.style.width = '100%'; return room >= least };
  /* a table goes from narrow to wide with its card: one key is left of several in a narrow one */
  const even = (e: HTMLElement) => e.querySelectorAll<HTMLTableElement>('.rt table').forEach(t => { t.querySelectorAll<HTMLElement>('[data-o]').forEach(c => { c.hidden = false }); for (const o of [0, 1, 2, 3]) { if (o) t.querySelectorAll<HTMLElement>(`[data-o="${o}"]`).forEach(c => { c.hidden = true }); if (gaps(t)) break } });
  const by = (r: Reply) => { const m = S.models.find(x => x.id === r.by.model); return `<div class="by">${m ? mark(m) : ''}<span>${esc(r.by.name)} · ${levelName(r.by.level)} · ${(r.by.ms / 1000).toFixed(1)} s · ${usd(r.by.usd)}${r.by.tries > 1 ? ' · asked twice' : ''}</span></div>` };
  function paint(a: Answered): void {
    const r = a.r, id = r.language === 'id', last = talk[talk.length - 1] === a;
    if (r.kind === 'screen') {
      const w = a.first!.words, wait = pending(a), on = (k: string, v: string) => !a.off.some(x => x.k === k && x.v === v), hue = (c: string) => w.conds.findIndex(x => x.id === c), left = wait ? leftOf(a) : null;
      // while a change waits the chips are those left, and what is under them is the result of before
      const said = wait ? { ask: left ?? a.first!.ask, words: { stocks: w.stocks.filter(p => on(p.k, p.v)), conds: w.conds.filter(c => on('cond', c.id)), rank: w.rank && on('rank', '') ? w.rank : null } } : r, n = partsOf(said.words).length, found = table(r, { last: last && !wait, wide: wide(), all: a.all, logo, id, sort: wide() ? a.sort : a.sort.slice(-1) }) + dates(r, isFlow);
      a.e.innerHTML = `<p${wait ? ' class="was"' : ''}>${r.note ? esc(r.note) + ' ' : ''}${sentence(r, id, a.more, a.ran.length > 0)}</p>${n ? chips(said, !last, hue) : ''}${gone(a.off, !!a.goneAll, last, wide())}${wait ? `${last ? waiting(left ? n : 0, id) : ''}<div class="old" inert>${r.answer.match ? found : ''}</div>` : found}${by(r)}`; even(a.e);
    }
    else if (r.kind === 'ask') a.e.innerHTML = `<p>${esc(r.question)}</p><div class="cho">${r.choices.map(c => `<button type="button" data-q="${esc(c.title)}"${last ? '' : ' disabled'}><b>${esc(c.title)}</b><small>${esc(c.detail)}</small></button>`).join('')}</div>${by(r)}`;
    else if (r.kind === 'cannot') a.e.innerHTML = `<div class="no0"><p><b>${id ? 'Screener belum bisa menjawab itu.' : 'The Screener cannot answer that yet.'}</b>${r.missing.length ? ` ${id ? 'Belum ada datanya' : 'Not in the data'}: ${esc(r.missing.join(', '))}.` : ''}</p>${r.note ? `<p>${esc(r.note)}</p>` : ''}</div><p>${id ? 'Yang bisa disaring sekarang: harga, volume, indikator teknikal, arus asing dan broker, pola candle, pola chart, dan Radar.' : 'What can be screened now: prices, volume, technical indicators, foreign and broker flow, candle and chart patterns, and the Radar.'}</p>${by(r)}`;
    else a.e.innerHTML = `<div class="no0"><p><b>${id ? 'Pertanyaan itu belum bisa saya terjemahkan menjadi syarat.' : 'That question could not be turned into conditions.'}</b></p><p>${id ? 'Coba tulis lebih singkat, satu atau dua syarat dulu.' : 'Try it shorter, with one or two conditions first.'}</p></div>${by(r)}`;
  }
  const suggest = (xs: string[]) => { thread.querySelector('.sg')?.remove(); if (S.on && xs.length) add('sg', xs.map(t => `<button type="button" data-q="${esc(t)}">${esc(t)}</button>`).join('')) };
  const turns = (): Turn[] => talk.flatMap((a): Turn[] => a.r.kind === 'screen' ? [{ q: a.q, ask: leftOf(a) ?? a.r.ask, ...(a.off.length && leftOf(a) ? { gone: a.off.map(x => x.text) } : {}) }] : a.r.kind === 'ask' ? [{ q: a.q, said: a.r.question }] : []).slice(-TURNS);
  async function ask(q: string): Promise<void> {
    q = q.trim(); if (!q || busy || !S.on) return; const n = ++seq; busy = true; shut(); thread.querySelector('.sg')?.remove(); thread.querySelector('.hello')?.remove(); const before = turns(), prev = talk[talk.length - 1]; add('me', esc(q)); ta.value = ''; typed();
    const e = add('an', '<span class="wt" role="status"><i></i><span>Reading your question…</span></span>'), t0 = Date.now(), tick = setInterval(() => { const s = Math.round((Date.now() - t0) / 1000), x = e.querySelector('.wt span'); if (x && s >= 5) x.textContent = `Reading your question… ${s} s` }, 1000); down();
    try { const r = await api.ask(q, before, model.id, level); if (n !== seq) return; const was = before[before.length - 1], a: Answered = { e, q, r, note: '', all: false, more: before.length > 0 && r.kind === 'screen' && kept(was.ask, r.ask), off: [], ran: [], sort: [] }; if (r.kind === 'screen') { const again = was?.ask && same(was.ask, r.ask, was.gone?.length ?? 0, partsOf(r.words).length, r.language === 'id'); if (again) { r.note = again; a.more = false } a.note = r.note; a.first = { ask: r.ask, words: r.words, answer: r.answer, dates: r.dates } } talk.push(a); if (prev) paint(prev); paint(a); suggest(next(r)) }
    catch (x) { if (n !== seq) return; e.innerHTML = `<div class="no0" role="alert"><p>${esc(x instanceof Said ? x.message : 'Something went wrong on this page. Ask again.')}</p><button type="button" class="btn sm" data-q="${esc(q)}">Ask again</button></div>`; if (!(x instanceof Said)) console.error(x) }
    finally { clearInterval(tick); if (n === seq) { busy = false; typed(); down() } }
  }
  /** whether a screen goes on from the one before: it holds a condition or a part of the market of it */
  const kept = (a: Ask | undefined, b: Ask) => !!a && (a.conds.some(c => b.conds.some(x => x.i === c.i && x.f === c.f)) || !b.conds.length && !!b.rank && JSON.stringify(a.uni) === JSON.stringify(b.uni) && JSON.stringify(b.uni).length > 180);
  /* ---- parts taken off and put back: nothing is asked until Screen now, so one press is one screen ---- */
  /** the first answer's screen without the parts that are off; null when nothing is left */
  const leftOf = (a: Answered): Ask | null => a.off.reduce<Ask | null>((b, x) => b && without(b, x.k, x.v), a.first!.ask), pending = (a: Answered) => a.off.map(keyOf).sort().join() !== a.ran.map(keyOf).sort().join();
  /** the focus after a press: the next button of the same row, so several go one after another; else Screen now, else the first x */
  const land = (a: Answered, row = '', at = 0) => { const xs = row ? [...a.e.querySelectorAll<HTMLElement>(row)] : []; (xs[Math.min(at, xs.length - 1)] ?? a.e.querySelector<HTMLElement>('[data-a="now"]:not([disabled])') ?? a.e.querySelector<HTMLElement>('.uc button') ?? ta).focus({ preventScroll: true }) };
  function change(a: Answered, off: Off[]): void { if (!a.first || busy || talk[talk.length - 1] !== a) return; const row = ['.un:not(.gn) .uc button', '.gn .bk'].find(s => document.activeElement?.matches(s)), at = row ? [...a.e.querySelectorAll(row)].indexOf(document.activeElement!) : 0; a.off = off; paint(a); suggest(pending(a) ? [] : next(a.r)); land(a, row, at) }
  const cut = (a: Answered, k: string, v: string) => { const p = a.first && partsOf(a.first.words).find(x => x.k === k && x.v === v); if (p && !a.off.some(x => keyOf(x) === keyOf(p))) change(a, [...a.off, p]) }, back = (a: Answered, key: string) => change(a, a.off.filter(x => keyOf(x) !== key));
  async function now(a: Answered | undefined): Promise<void> {
    if (!a?.first || a.r.kind !== 'screen' || busy || talk[talk.length - 1] !== a || !pending(a)) return; const b = leftOf(a); if (!b) return; const n = ++seq, ran = a.off, go = a.e.querySelector<HTMLElement>('[data-a="now"]'); busy = true; if (go) { go.setAttribute('aria-disabled', 'true'); go.querySelector('span')!.textContent = 'Screening…' }
    try { const s = ran.length ? await api.screen(b) : a.first; if (n !== seq) return; a.r = { ...a.r, ...s, note: ran.length ? '' : a.note }; a.ran = ran; a.all = false } catch (x) { if (n === seq) toast(x instanceof Said ? x.message : 'The screen could not run. Try again.') }
    if (n !== seq) return; busy = false; paint(a); suggest(pending(a) ? [] : next(a.r)); typed(); land(a); down();
  }
  /* the table by a head clicked: the page alone, nothing is asked */
  function order(a: Answered, sort: SortKey[], k = ''): void { a.sort = sort; paint(a); (k ? a.e.querySelector<HTMLElement>(`[data-s="${CSS.escape(k)}"]`) : a.e.querySelector<HTMLElement>('.hs'))?.focus({ preventScroll: true }) }
  function fresh(): void { seq++; busy = false; shut(); talk = []; thread.innerHTML = ''; add('an hello', '<p><b>Tanya apa saja yang bisa disaring.</b> Harga, volume, indikator teknikal, arus asing dan broker, pola candle, pola chart, atau Radar.</p>'); suggest(FIRST); typed(); if (S.on) ta.focus({ preventScroll: true }) }

  /* ---- the size, the model ---- */
  const sized = () => { card.classList.toggle('big', big); xp.innerHTML = big ? svg('M13.5 6.5h-4v-4M2.5 9.5h4v4M9.5 6.5L14 2M6.5 9.5L2 14') : svg('M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5L9 7M2.5 13.5L7 9'); xp.title = big ? 'Smaller' : 'Larger'; xp.setAttribute('aria-label', big ? 'Make the chat smaller' : 'Make the chat larger') };
  let was = 0; const fit = () => { $('app').style.setProperty('--aih', Math.max(440, innerHeight - card.getBoundingClientRect().top - scrollY - 20) + 'px'); if (menu) drawM(); if (thread.clientWidth !== was) { was = thread.clientWidth; talk.forEach(paint) } };
  const trig = () => { mt.innerHTML = `${mark(model)}<span class="mn0">${esc(model.name)}</span><span class="ml0">${levelName(level)}</span>${svg('M4.5 6.5L8 10l3.5-3.5')}`; mt.setAttribute('aria-expanded', String(menu)); mt.setAttribute('aria-label', `Model: ${model.name}, reasoning ${level}`) };
  function drawM(): void { const y = mm.querySelector('.mo0')?.scrollTop ?? 0; mm.innerHTML = `<div class="mh0"><strong>AI model</strong><small>Price per 1M tokens · ${clockOf(S.prices_at)}</small></div><div class="mo0">${S.models.map((m, k) => `<div class="mc0${m === model ? ' chosen' : ''}"><button type="button" class="mb0" data-m="${k}" aria-pressed="${m === model}"><span class="br0">${mark(m)}<span><small>${esc(m.id.split('/')[0])}</small><strong>${esc(m.name)}</strong></span></span><span class="st0"><span><small>Input</small><b>${usdPrice(m, 'in')}</b></span><span><small>Output</small><b>${usdPrice(m, 'out')}</b></span></span><span class="id0">${esc(m.id)}</span></button>${m === model ? `<div class="lv0" role="radiogroup" aria-label="Reasoning"><small>Reasoning</small>${m.levels.map(l => `<button type="button" role="radio" aria-checked="${l === level}" data-l="${l}">${levelName(l)}</button>`).join('')}</div>` : ''}</div>`).join('')}</div>`;
    const c = cp.getBoundingClientRect(), w = Math.min(420, innerWidth - 24), o = mm.querySelector<HTMLElement>('.mo0')!; o.scrollTop = y; mm.style.width = w + 'px'; mm.style.left = Math.max(12, Math.min(c.left, innerWidth - 12 - w)) + 'px'; mm.style.bottom = innerHeight - c.top + 10 + 'px'; o.style.maxHeight = Math.max(180, Math.min(444, c.top - 90)) + 'px' }
  function shut(): void { if (!menu) return; menu = false; mm.hidden = true; trig() }
  const choose = () => { store.set('aiscrn.model', `${model.id}|${level}`); drawM(); trig() };
  let tT = 0; const toast = (t: string) => { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(tT); tT = window.setTimeout(() => { e.hidden = true }, 3200) };

  /* ---- to the other pages ---- */
  const open = (a: Answered) => { if (a.r.kind !== 'screen') return; hand('scrn.open', forScreener(a.r)); api.go('screener2') };
  const row = (a: Answered, t: string) => { if (a.r.kind !== 'screen') return; const r = a.r.answer.rows.find(x => x.t === t), p = r && shown(a.r, r), w = a.r.words.conds.find(x => x.kind === 'pattern'); if (p && w) { hand('pscan.open', { ticker: t, tf: w.tf === 'daily' ? '1D' : w.tf, type: p.k }); api.go('pattern_scan') } else { try { localStorage.setItem(SYMBOL, t) } catch { /* storage off: its own symbol */ } api.go('terminal') } };

  const answerOf = (e: Element) => talk.find(a => a.e === e.closest('.an'));
  document.addEventListener('click', e => {
    const t = (e.target as Element).closest<HTMLElement>('[data-q],[data-x],[data-back],[data-s],[data-a],[data-m],[data-l],tr[data-t]'); if (menu && !(e.target as Element).closest('.amm,.mt0')) shut(); if (!t) return; const d = t.dataset, a = answerOf(t);
    if (d.m) { model = S.models[+d.m]; if (!model.levels.includes(level)) level = model.level; choose(); mm.querySelector<HTMLElement>(`[data-m="${d.m}"]`)!.focus({ preventScroll: true }) } else if (d.l) { level = d.l; choose(); mm.querySelector<HTMLElement>(`[data-l="${d.l}"]`)!.focus({ preventScroll: true }) }
    else if (d.a === 'model') { menu = !menu; mm.hidden = !menu; if (menu) drawM(); trig() } else if (d.a === 'size') { big = !big; store.set('aiscrn.big', big ? '1' : '0'); sized(); fit(); down() } else if (d.a === 'new') fresh();
    else if (d.a === 'all' && a) { a.all = true; paint(a) } else if (d.a === 'gone' && a) { a.goneAll = true; paint(a) } else if (d.back && a) back(a, d.back); else if (d.a === 'now' && a) void now(a); else if (d.s && a) order(a, sortBy(a.sort, d.s, wide()), d.s); else if (d.a === 'unsort' && a) order(a, []); else if (d.a === 'open' && a) open(a); else if (d.x && a) cut(a, d.x, d.v ?? ''); else if (d.t && a) row(a, d.t); else if (d.q) void ask(d.q);
  });
  document.addEventListener('keydown', e => { const t = e.target as HTMLElement; if (e.altKey && e.code === 'KeyS') { e.preventDefault(); void now(talk[talk.length - 1]) } else if (e.key === 'Escape' && menu) { shut(); mt.focus() } else if (e.key === 'Enter' && t.matches?.('tr[data-t]')) { const a = answerOf(t); if (a) row(a, t.dataset.t!) }
    // the arrow keys along the rows of a table
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && t.matches?.('tr[data-t]')) { const x = (e.key === 'ArrowDown' ? t.nextElementSibling : t.previousElementSibling) as HTMLElement | null; if (x) { e.preventDefault(); x.focus() } } });
  document.addEventListener('error', e => { const t = (e.target as HTMLElement).dataset?.logo; if (t) { bad.add(t); (e.target as HTMLElement).remove() } }, true);
  ta.addEventListener('input', typed); ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void ask(ta.value) } }); cp.addEventListener('submit', e => { e.preventDefault(); void ask(ta.value) });
  let rT = 0; addEventListener('resize', () => { clearTimeout(rT); rT = window.setTimeout(fit, 80) });
  sized(); trig(); fresh(); fit(); document.fonts?.ready.then(() => { was = 0; fit() }); void api.logos().then(x => { logos = x; talk.forEach(paint) }).catch(() => {}); document.body.dataset.ready = '1';
  // the prices of the models may come a moment after the page (the service reads them from OpenRouter)
  if (!S.prices_at) void wait(4000).then(() => api.start()).then(s => { S = { ...S, prices_at: s.prices_at, models: S.models.map(m => Object.assign(m, { price: s.models.find(x => x.id === m.id)?.price ?? null })) }; if (menu) drawM() }).catch(() => {});
}
