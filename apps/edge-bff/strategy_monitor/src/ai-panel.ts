/* The window of one AI trader (the user 2026-12-28: pause and continue each, call it now, the most calls a day, scheduled calls): every button acts at once. The engine judges each change; its refusal is shown where it was asked. */
import { themeTab } from './ai-theme.ts';
import type { AiApi, AiOne, AiOwnerCall } from './ai-types.ts';
import { aiLogo } from './logo.ts';
import { day, hhmm } from './model.ts';
import { esc } from './tables.ts';

const icon = (i: string) => `<svg class="ic ic-sm" aria-hidden="true"><use href="#i-${i}"/></svg>`, WIB = 7 * 3600, DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export type Repeat = 'daily' | 'weekdays' | 'once';
const ALL = [1, 2, 3, 4, 5, 6, 7], WORK = [1, 2, 3, 4, 5];
export const daysOf = (r: Repeat): number[] | undefined => r === 'daily' ? ALL : r === 'weekdays' ? WORK : undefined;
export const often = (c: Pick<AiOwnerCall, 'days' | 'due'>): string => !c.days ? `Once, ${day(c.due)}` : c.days.length === 7 ? 'Every day' : c.days.join() === WORK.join() ? 'Weekdays' : c.days.map(d => DAYS[d - 1]).join(', ');
/** 'HH:MM' and 'YYYY-MM-DD' of the clock in Jakarta as a moment; null: not a time */
export function moment(time: string, date: string): number | null { const m = /^(\d\d):(\d\d)$/.exec(time), d = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date); if (!m || !d) return null; const t = Date.UTC(+d[1], +d[2] - 1, +d[3], +m[1], +m[2]) / 1000 - WIB; return Number.isFinite(t) ? t : null }
export const dateOf = (t: number): string => new Date((t + WIB) * 1000).toISOString().slice(0, 10);

export interface Panel { /** the engine has said something new */ refresh(): void; close(): void }
/** `one`: the AI as it stands, null when it is gone. `changed`: ask the engine again now */
export function openPanel(m: HTMLElement, api: AiApi, one: () => AiOne | null, now: () => number, changed: () => Promise<void>, closed: () => void, focus: 'call' | 'all' = 'all', all: () => readonly AiOne[] = () => [], known: () => readonly { name: string; words: string }[] = () => []): Panel {
  const back = document.activeElement as HTMLElement | null, off = new AbortController(), $ = <T extends HTMLElement>(q: string) => m.querySelector(q) as T, name = (t: AiOne) => t.trader.split('-').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' ');
  let busy = false, form: { edit: AiOwnerCall | null; repeat: Repeat } | null = null; const first = one(); if (!first) return { refresh() {}, close() {} };
  m.innerHTML = `<div class="backdrop"><div class="dialog setg aid" role="dialog" tabindex="-1" aria-modal="true" aria-label="Settings of ${esc(name(first))}"><div class="wh"><span class="who">${aiLogo(first.trader, 18)}<b>${esc(name(first))}</b></span><span class="pill" id="adS"></span><span class="sp"></span><button class="btn sm" type="button" data-a="pause"></button><button class="x" type="button" data-a="close" aria-label="Close">${icon('x')}</button></div><div class="ptabs" role="tablist"><button type="button" role="tab" data-a="tab" data-v="calls">Calls</button><button type="button" role="tab" data-a="tab" data-v="theme">Theme</button></div><div class="bd" id="adK">
    <section><h4>Call now</h4><label class="f" for="adM">Message for this call, optional</label><div class="rw"><input class="inp sm" id="adM" maxlength="1000" autocomplete="off"><button class="btn sm primary" type="button" data-a="call">${icon('bolt')}Call now</button></div><p class="h" id="adC"></p></section>
    <section><h4>Daily limit</h4><div class="lim"><div><label class="f" for="adL">Calls a day, at most</label><div class="rw"><input class="inp sm" id="adL" inputmode="numeric" autocomplete="off"><button class="btn sm" type="button" data-a="limit" hidden>Save</button></div></div><div><span class="f">Used today</span><div class="v" id="adU"></div><div class="bar"><i></i></div></div><div><span class="f">Called by you today</span><div class="v" id="adO"></div></div></div><p class="h">A new day starts at 00:00 WIB. At the limit, stops and targets keep working.</p></section>
    <section><h4>Scheduled calls</h4><div id="adP"></div><div id="adF"></div></section></div><div class="bd" id="adH" hidden></div><p class="ferr" id="adE" role="alert" hidden></p></div></div>`;
  const err = (t: string) => { const e = $('#adE'); e.hidden = !t; e.textContent = t }, limit = $<HTMLInputElement>('#adL'), typed = () => /^\d{1,3}$/.test(limit.value.trim()) ? +limit.value.trim() : NaN;
  function plans(t: AiOne) {
    const key = JSON.stringify([t.owner_calls, form?.edit?.id ?? null, form?.repeat ?? null]), box = $('#adP'); if (box.dataset.key === key) return; box.dataset.key = key; const list = t.owner_calls.filter(c => c.days || c.due > now());
    box.innerHTML = list.map(c => `<div class="sch${form?.edit?.id === c.id ? ' on' : ''}"><b>${hhmm(c.due)}</b><span>${esc(often(c))}</span><span class="msg">${c.message ? esc(c.message) : '<i>No message</i>'}</span><button class="ib" type="button" data-a="edit" data-id="${c.id}" aria-label="Change the call of ${hhmm(c.due)}">${icon('gear')}</button><button class="ib" type="button" data-a="remove" data-id="${c.id}" aria-label="Remove the call of ${hhmm(c.due)}">${icon('x')}</button></div>`).join('') || '<p class="h">None yet. A scheduled call does not use its daily limit.</p>';
    if (!form) { $('#adF').innerHTML = `<button class="btn sm" type="button" data-a="add">${icon('plus')}Add a schedule</button>`; return }
    const was = $('#adT') ? { t: $<HTMLInputElement>('#adT').value, d: $<HTMLInputElement>('#adD')?.value, m: $<HTMLInputElement>('#adW').value } : null, e = form.edit, soon = now() + 3600;
    $('#adF').innerHTML = `<div class="frm"><div class="rw"><span><label class="f" for="adT">Time, WIB</label><input class="inp sm" type="time" id="adT" value="${was?.t ?? (e ? hhmm(e.due) : '07:00')}"></span><span><span class="f">Repeat</span><span class="seg sm" role="group" aria-label="Repeat">${(['daily', 'weekdays', 'once'] as Repeat[]).map(r => `<button type="button" data-a="repeat" data-r="${r}" class="${form!.repeat === r ? 'on' : ''}" aria-pressed="${form!.repeat === r}">${{ daily: 'Every day', weekdays: 'Weekdays', once: 'Once' }[r]}</button>`).join('')}</span></span><span${form.repeat === 'once' ? '' : ' hidden'}><label class="f" for="adD">Date</label><input class="inp sm" type="date" id="adD" value="${was?.d ?? dateOf(e && !e.days ? e.due : soon)}" min="${dateOf(now())}"></span></div><label class="f" for="adW">Message, optional</label><input class="inp sm" id="adW" maxlength="1000" autocomplete="off" value="${esc(was?.m ?? e?.message ?? '')}"><div class="rw end"><button class="btn sm" type="button" data-a="cancel">Cancel</button><button class="btn sm primary" type="button" data-a="plan">${e ? 'Save schedule' : 'Add schedule'}</button></div></div>`;
  }
  function paint() {
    const t = one(); if (!t) return close(); const s = $('#adS'), full = t.calls.day >= t.limits.calls_per_day, [cls, words] = !t.connected ? ['warn', 'Not connected'] : t.paused ? ['warn', 'Paused'] : t.calls.thinking ? ['info', 'Thinking'] : ['pos', 'Active'];
    s.className = 'pill ' + cls; s.innerHTML = `<span class="dot"></span>${words}`; $('[data-a=pause]').innerHTML = `${icon(t.paused ? 'play' : 'pause')}${t.paused ? 'Continue' : 'Pause'}`; $<HTMLButtonElement>('[data-a=call]').disabled = busy || t.paused || !t.connected;
    $('#adC').textContent = !t.connected ? 'It has no scheduled task to call yet.' : t.paused ? 'It is paused. Continue it to call it.' : t.calls.thinking ? 'It is thinking now. Your call is made as soon as it has decided.' : 'Your own calls do not use its daily limit.';
    if (document.activeElement !== limit && $<HTMLButtonElement>('[data-a=limit]').hidden) limit.value = String(t.limits.calls_per_day); $('#adU').textContent = `${t.calls.day} of ${t.limits.calls_per_day}${full ? ', used up' : ''}`; $('#adU + .bar i').style.width = Math.min(100, 100 * t.calls.day / t.limits.calls_per_day) + '%'; $('#adO').textContent = String(t.calls.owner); plans(t);
  }
  /** one change: its button waits, a refusal is said, and the engine is asked again */
  async function act(what: () => Promise<unknown>, done?: () => void) { if (busy) return; busy = true; err(''); m.querySelectorAll<HTMLButtonElement>('.aid button').forEach(b => { b.disabled = true }); try { await what(); done?.(); await changed() } catch (e) { err((e as Error).message) } finally { busy = false; m.querySelectorAll<HTMLButtonElement>('.aid button').forEach(b => { b.disabled = false }); if (m.firstChild) paint() } }
  const close = () => { off.abort(); m.innerHTML = ''; if (back?.isConnected) back.focus(); closed() }, on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void) => m.addEventListener(k, f, { signal: off.signal }), again = (sel: string) => { delete $('#adP').dataset.key; paint(); $(sel)?.focus() };
  function plan(t: AiOne) {
    const time = $<HTMLInputElement>('#adT').value, days = daysOf(form!.repeat), at = moment(time, days ? dateOf(now()) : $<HTMLInputElement>('#adD').value), message = $<HTMLInputElement>('#adW').value.trim(), old = form!.edit; if (at === null) { err('Choose a time.'); $('#adT').focus(); return } if (!days && at <= now()) { err('That moment has passed. Choose a later one.'); $('#adT').focus(); return }
    // today's time may have passed: the call comes back on its next day
    void act(async () => { await api.aiCall(t.trader, { at: days && at <= now() ? at + 86400 : at, ...(days ? { days } : {}), ...(message ? { message } : {}) }); if (old) await api.aiUncall(t.trader, old.id) }, () => { form = null; delete $('#adP').dataset.key });
  }
  const theme = themeTab($('#adH'), api, one, all, known, n => n.split('-').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' '), act, err);
  function show(tab: string) { err(''); $('#adK').hidden = tab !== 'calls'; $('#adH').hidden = tab !== 'theme'; m.querySelectorAll<HTMLElement>('.ptabs button').forEach(b => { b.classList.toggle('on', b.dataset.v === tab); b.setAttribute('aria-selected', String(b.dataset.v === tab)) }); if (tab === 'theme') theme.refresh() }
  let down: EventTarget | null = null; on('pointerdown', e => { down = e.target });
  on('click', e => {
    const el = e.target as HTMLElement, b = el.closest<HTMLElement>('[data-a]'), t = one(); if (el.classList.contains('backdrop') && down === el) return close(); if (!b || !t || busy || theme.press(b)) return; const id = Number(b.dataset.id);
    switch (b.dataset.a) {
      case 'close': return close();
      case 'tab': return show(b.dataset.v!);
      case 'pause': return void act(() => api.aiPause(t.trader, !t.paused));
      case 'call': return void act(() => api.aiCall(t.trader, { message: $<HTMLInputElement>('#adM').value.trim() || undefined }), () => { $<HTMLInputElement>('#adM').value = ''; $('#adC').textContent = '' });
      case 'limit': { const n = typed(); if (!(n >= 1 && n <= 200)) { err('Enter 1 to 200 calls a day.'); limit.focus(); return } return void act(() => api.aiLimit(t.trader, n), () => { $('[data-a=limit]').hidden = true }) }
      case 'add': form = { edit: null, repeat: 'daily' }; return again('#adT');
      case 'edit': { const c = t.owner_calls.find(q => q.id === id); if (!c) return; form = { edit: c, repeat: !c.days ? 'once' : c.days.length === 7 ? 'daily' : 'weekdays' }; $('#adF').innerHTML = ''; return again('#adT') }
      case 'repeat': form!.repeat = b.dataset.r as Repeat; return again(`[data-r=${b.dataset.r}]`);
      case 'cancel': form = null; err(''); return again('[data-a=add]');
      case 'plan': return plan(t);
      case 'remove': return void act(() => api.aiUncall(t.trader, id));
    }
  });
  on('input', e => { theme.typed(e); if (e.target === limit) { const t = one(); $('[data-a=limit]').hidden = !t || limit.value.trim() === String(t.limits.calls_per_day); err('') } });
  on('keydown', e => { const id = (e.target as HTMLElement).id; if (e.key === 'Enter' && id === 'adM') $('[data-a=call]').click(); if (e.key === 'Enter' && id === 'adL') $('[data-a=limit]').click(); if (e.key === 'Enter' && id === 'adW') $('[data-a=plan]').click();
    if (e.key === 'Tab') { const f = [...m.querySelectorAll<HTMLElement>('button:not(:disabled):not([hidden]),input,textarea')].filter(x => x.offsetParent), a = document.activeElement as HTMLElement, k = f.indexOf(a); if (k < 0 || k === (e.shiftKey ? 0 : f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus() } } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !busy) { e.preventDefault(); close() } }, { signal: off.signal });
  show('calls'); paint(); $(focus === 'call' && !first.paused ? '#adM' : '.x').focus(); return { refresh: () => { if (busy) return; paint(); if (!$('#adH')?.hidden) theme.refresh() }, close };
}
