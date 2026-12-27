/* The chat the engine's messages go to (EXEC-STRATEGY-ENGINE UD970, the user 2026-12-27: "Ok, buat bot khusus sinyal ini"): its row in the Trading settings,
   its buttons (each acts at once, not on Save), and the window that links it (shared/telegram-link.ts, the Alerts page's own screen). */
import { linkedOn, linkScreen, phaseButton, telegramOn, telegramWho } from '../../shared/telegram-link.ts';
import { esc } from './tables.ts';
import type { Api, Telegram } from './types.ts';

const X = '<svg class="ic ic-sm" aria-hidden="true"><use href="#i-x"/></svg>', said = (e: unknown, other: string) => e instanceof Error && e.message ? e.message : other;

/** the link window, over whatever is open: it keeps the keyboard, and what is under it stays as it was */
export function openLink(api: Api, bot: string | null, linked: (t: Telegram) => void, failed: (words: string) => void) {
  const back = document.activeElement as HTMLElement | null, m = document.createElement('div'); m.className = 'over'; const off = new AbortController();
  m.innerHTML = `<div class="backdrop"><div class="dialog lk" role="dialog" tabindex="-1" aria-modal="true" aria-label="Link Telegram"><div class="wh"><b>Link Telegram</b><span class="sp"></span><button class="x" type="button" data-x="1" aria-label="Close">${X}</button></div><div class="bd"></div><div class="fo"><button class="btn" type="button" data-x="1">Cancel</button><button class="btn primary" type="button" data-go="1">Open Telegram</button></div></div></div>`;
  document.body.append(m); const $ = <T extends HTMLElement>(q: string) => m.querySelector(q) as T, go = $<HTMLButtonElement>('[data-go]');
  const close = () => { off.abort(); screen.stop(); m.remove(); back?.focus() };
  const screen = linkScreen({ bot: bot ?? undefined, code: api.telegramLink, state: api.telegram, onPhase: p => { go.textContent = phaseButton(p); go.disabled = p === 'asking' }, linked: s => { close(); linked(s as Telegram) }, failed: e => { close(); failed(said(e, 'Telegram cannot be linked right now. Try again in a minute.')) } });
  $('.bd').append(screen.box); let down: EventTarget | null = null;
  m.addEventListener('pointerdown', e => { down = e.target }); m.addEventListener('click', e => { const t = e.target as HTMLElement; if ((t.classList.contains('backdrop') && down === t) || t.closest('[data-x]')) close(); else if (t.closest('[data-go]')) screen.main() });
  // the window under it has its own keys: none of them reaches it
  document.addEventListener('keydown', e => { if (e.key !== 'Escape' && e.key !== 'Tab') return; e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); return } const f = [...m.querySelectorAll<HTMLElement>('button:not(:disabled)')], k = f.indexOf(document.activeElement as HTMLElement); if (k < 0 || k === (e.shiftKey ? 0 : f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus() } }, { capture: true, signal: off.signal });
  $('.x').focus();
}

/** the row in the settings window; `changed`: the page's own notice follows */
export function telegramRow(at: HTMLElement, api: Api, changed: (t: Telegram) => void, toast: (s: string) => void) {
  let t: Telegram | null = null, words = '', busy = false;
  const paint = () => {
    if (!t) { at.innerHTML = `<div class="tgr"><div class="who"><strong>${words ? 'Telegram' : 'Reading your Telegram…'}</strong><span class="neg">${esc(words)}</span></div></div>`; return }
    if (!t.available) { at.innerHTML = '<div class="tgr"><div class="who"><strong>No Telegram here</strong><span>This server has no Telegram bot.</span></div></div>'; return }
    const l = t.link, on = telegramOn(t), bot = t.bot ?? 'the bot';
    at.innerHTML = `<div class="tgr"><div class="who"><strong>${l ? esc(telegramWho(l)) : 'Not linked'}</strong><span class="${l && !on ? 'neg' : ''}">${on ? `Linked ${esc(linkedOn(l!.linked_at))}, messages come from ${esc(bot)}` : l ? `Telegram cannot reach you: ${esc(bot)} is blocked. Unblock it, then link again.` : 'Signals do not reach your phone until you link it.'}</span></div><div class="acts">${on ? '<button type="button" class="btn sm" data-tg="test">Send test</button>' : `<button type="button" class="btn sm" data-tg="link">${l ? 'Link again' : 'Link Telegram'}</button>`}${l ? '<button type="button" class="btn sm" data-tg="off">Disconnect</button>' : ''}</div></div>${words ? `<p class="ferr" role="alert">${esc(words)}</p>` : ''}`;
  };
  const set = (n: Telegram) => { t = n; words = ''; changed(n); paint() }, read = () => api.telegram().then(n => { if (at.isConnected) set(n) }, e => { words = said(e, 'Your Telegram could not be read. Open this window again.'); if (at.isConnected) paint() });
  at.addEventListener('click', async e => {
    const what = (e.target as HTMLElement).closest<HTMLElement>('[data-tg]')?.dataset.tg; if (!what || busy) return; words = '';
    if (what === 'link') return openLink(api, t?.bot ?? null, n => { set(n); toast('Telegram is linked'); at.querySelector<HTMLElement>('[data-tg]')?.focus() }, w => { words = w; paint() });
    busy = true; try { if (what === 'test') { await api.telegramTest(); toast('Test sent to Telegram') } else { set(await api.telegramOff()); toast('Telegram is disconnected') } } catch (x) { const w = said(x, 'That did not work. Try again in a minute.'); await read(); words = w } busy = false; paint(); at.querySelector<HTMLElement>(`[data-tg="${what}"]`)?.focus();
  });
  paint(); void read();
}
