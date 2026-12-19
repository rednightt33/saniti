/* EXEC-BROKER-PNL P5: the production entry. The page follows EDGE's one theme (the shell's key, as the Corporate Actions
   page; D-08: no theme button of its own) and reads its data from edge-bff only (src/api.ts). */
import '../../shared/focus-modality.ts';   // UD75: the focus ring follows the last input (no ring after a mouse or a touch)
import '../../shared/table-rove.ts';   // UD245 A: one Tab stop per table, the arrow keys between its rows
import './styles/broker_pnl.css';
import '../../shared/broker-picker.css';   // UD162: the shared broker picker's look (the module itself is plain TypeScript: the worker loads model.ts)
import '../../shared/broker-row.css';   // EXEC-TERMINAL-REFINE R9: a broker row as every add-broker menu shows it
import '../../shared/uni-picker.css';   // round4-u: the Universe picker's one look (the Leaderboard's too)
import { live } from './api.ts';
import { start } from './app.ts';

const THEME_KEY = 'edge-auth-monitor-theme';
function applyTheme() {
  let dark = false;
  try { dark = localStorage.getItem(THEME_KEY) === 'dark' } catch { /* storage off: light */ }
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.classList.toggle('dark', dark);
}
applyTheme();
const page = start(live, document.getElementById('view') as HTMLElement);
addEventListener('storage', e => { if (e.key === THEME_KEY || e.key === null) { applyTheme(); page.rerender() } });
void page.boot();
