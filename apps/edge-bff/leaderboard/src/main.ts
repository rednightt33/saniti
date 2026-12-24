/* EXEC-LEADERBOARD: the production entry. The page follows EDGE's one theme (the shell's key, as the Broker P&L page;
   AUDIT D-22: the prototype forced the light theme) and reads its data from edge-bff only (src/data.ts). */
import '../../shared/focus-modality.ts';   // UD75: the focus ring follows the last input (no ring after a mouse or a touch)
import '../../shared/select-title.ts';   // a select's chosen text whole in its tooltip (KS-01)
import '../../shared/table-rove.ts';   // UD245 A: one Tab stop per table, the arrow keys between its rows
import './styles/leaderboard.css';
import '../../shared/broker-picker.css';   // UD162: the shared broker picker's look
import '../../shared/broker-row.css';   // EXEC-TERMINAL-REFINE R9: a broker row as every add-broker menu shows it
import '../../shared/expand-window.css';   // EXEC-UI-CONSISTENCY 4: the one expand window's frame
import '../../shared/legend.css';          // EXEC-UI-CONSISTENCY 10: the one chart legend
import '../../shared/uni-picker.css';      // round4-u: the Universe picker's one look (Broker P&L's too)
import { start } from './app.ts';

const THEME_KEY = 'edge-auth-monitor-theme';
function applyTheme() {
  let dark = false;
  try { dark = localStorage.getItem(THEME_KEY) === 'dark' } catch { /* storage off: light */ }
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.classList.toggle('dark', dark);
}
applyTheme();
const page = start(document.getElementById('view') as HTMLElement);
addEventListener('storage', e => { if (e.key === THEME_KEY || e.key === null) { applyTheme(); page.rerender() } });
void page.boot();
