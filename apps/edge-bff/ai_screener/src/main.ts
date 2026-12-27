/* The AI Screener (EXEC-SCREENER-SIMPLE UD929): EDGE's one theme (the shell's key, as the other pages), what the page starts with from the server, then the chat. */
import '../../shared/focus-modality.ts';
import '../../shared/table-rove.ts';
import './styles/ai_screener.css';
import { Said, api } from './api.ts';
import { start } from './page.ts';

const THEME = 'edge-auth-monitor-theme';
function theme() { let dark = false; try { dark = localStorage.getItem(THEME) === 'dark' } catch { /* storage off: light */ } document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.documentElement.classList.toggle('dark', dark) }
theme(); addEventListener('storage', e => { if (e.key === THEME || e.key === null) theme() });

async function open(): Promise<void> {
  const card = document.getElementById('card')!, say = (t: string) => { card.innerHTML = `<div class="opening" role="status">${t}</div>` }; say('Loading…');
  try { const s = await api.start(); card.innerHTML = ''; start(api, s) }
  catch (e) { say('<b>The AI Screener could not open</b><p></p><button type="button" class="btn">Try again</button>'); card.querySelector('p')!.textContent = e instanceof Said ? e.message : 'Reload the page. If it happens again, tell us with Support.'; card.querySelector('button')!.onclick = () => void open(); if (!(e instanceof Said)) console.error(e) }
}
void open();
