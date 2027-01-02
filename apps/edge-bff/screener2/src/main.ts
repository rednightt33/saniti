/* The new Screener (EXEC-SCREENER-SIMPLE stage 3): EDGE's one theme (the shell's key, as the other pages), the list of indicators and the dates of
   the data from the server, then the page. */
import '../../shared/example-storage.ts';       // first, so an example keeps nothing of the browser (ERRORS M527)
import '../../shared/focus-modality.ts';
import '../../shared/phone-box.css';
import '../../shared/select-title.ts';
import '../../shared/table-rove.ts';
import '../../shared/edge-mark.css';
import '../../shared/broker-picker.css';
import './styles/screener2.css';
import { Said } from './api.ts';
import { example } from './example.ts';
import { api, around, known, may, onPreparing } from './live.ts';
import { start } from './page.ts';
import { FULL } from './rights.ts';
import PUBLIC from './public.json' with { type: 'json' };
import { exampleMode, viewOnly } from '../../shared/example-view.ts';

const THEME = 'edge-auth-monitor-theme', app = document.getElementById('app')!;
function theme() { let dark = false; try { dark = localStorage.getItem(THEME) === 'dark' } catch { /* storage off: light */ } document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.documentElement.classList.toggle('dark', dark) }
theme(); addEventListener('storage', e => { if (e.key === THEME || e.key === null) theme() });

/** the shell opens the page with ?example=1 for a reader of the example: a view, every press asks for its box */
const asExample = exampleMode(); if (asExample) viewOnly({ source: 'screener2', name: 'Screener' });
/** until its list and dates are here the page is one line; when they do not come it says why, with a button */
async function open(): Promise<void> {
  const say = (html: string) => { let x = document.getElementById('opening'); if (!html) return void x?.remove(); if (!x) { x = Object.assign(document.createElement('div'), { id: 'opening', className: 'empty' }); x.setAttribute('role', 'status'); document.getElementById('res')!.append(x) } x.innerHTML = html };
  say('Loading the stocks…'); onPreparing(() => { if (document.getElementById('opening')) say('The Screener is preparing its figures…') }); try { if (asExample) { const x = await example(); say(''); await start(x.api, x.cat, undefined, () => FULL, PUBLIC.example); return } const [cat, meta] = await Promise.all([api.catalog(), api.meta(false), known()]); say(''); let first: typeof meta | null = meta; await start({ ...api, meta: l => { const m = !l && first; first = null; return m ? Promise.resolve(m) : api.meta(l) } }, cat, around, may) }
  catch (e) { say('<b>The Screener could not open</b><p></p><div class="wrp"><button type="button" class="btn">Try again</button></div>'); const x = document.getElementById('opening')!; x.querySelector('p')!.textContent = e instanceof Said ? e.message : 'Reload the page. If it happens again, tell us with Support.'; x.querySelector('button')!.onclick = () => void open(); if (!(e instanceof Said)) console.error(e) }
}
app.dataset.page = 'screener2'; void open();
