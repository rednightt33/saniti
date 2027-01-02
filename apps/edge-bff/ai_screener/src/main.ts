/* The AI Screener (EXEC-SCREENER-SIMPLE UD929): EDGE's one theme (the shell's key, as the other pages), what the page starts with from the server, then the chat. */
import '../../shared/focus-modality.ts';
import '../../shared/table-rove.ts';
import './styles/ai_screener.css';
import '../../shared/broker-picker.css';   // the shared broker picker's look (add.ts)
import { Said, api } from './api.ts';
import { start } from './page.ts';
import { loadBeside, loadPhone } from './cards-load.ts';

const THEME = 'edge-auth-monitor-theme';
/** in the Terminal's right panel (beside-chart.ts), which is light as the Terminal is */
const CHART = location.search === '?chart=1' && parent !== window;
function theme() { let dark = false; try { dark = !CHART && localStorage.getItem(THEME) === 'dark' } catch { /* storage off: light */ } document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.documentElement.classList.toggle('dark', dark) }
theme(); addEventListener('storage', e => { if (e.key === THEME || e.key === null) theme() });

/* who draws the head is known before the first line of the page, so nothing moves when phone.ts has come; without that file the page keeps its own */
const head = (s: string) => { document.documentElement.dataset.head = s }, framed = parent !== window && !CHART;
try { head(framed && parent.document.documentElement.hasAttribute('data-phone-bar') ? 'bar' : 'page') } catch { head('page') }

async function open(): Promise<void> {
  const card = document.getElementById('card')!, say = (t: string) => { card.innerHTML = `<div class="opening" role="status">${t}</div>` }; say('Loading…');
  try { const B = CHART ? await loadBeside() : null, a = B?.open(api, Said), s = await (a ?? api).start(); card.innerHTML = ''; const p = start(a ?? api, s); a?.stands(p); if (framed) loadPhone().then(m => m.phone(s), () => head('page')) }
  catch (e) { say('<b>The AI Screener could not open</b><p></p><button type="button" class="btn">Try again</button>'); card.querySelector('p')!.textContent = e instanceof Said ? e.message : 'Reload the page. If it happens again, tell us with Support.'; card.querySelector('button')!.onclick = () => void open(); if (!(e instanceof Said)) console.error(e) }
}
void open();
