/* EXEC-CHART-PATTERNS F3: the production entry. The page follows EDGE's one theme (the shell's key, as the other pages) and
   reads its data from edge-bff only (src/api.ts). */
import '../../shared/focus-modality.ts';   // UD75: the focus ring follows the last input (no ring after a mouse or a touch)
import '../../shared/select-title.ts';   // a select's chosen text whole in its tooltip (KS-01)
import '../../shared/table-rove.ts';   // UD245 A: one Tab stop per table, the arrow keys between its rows
import './styles/pattern_scan.css';
import '../../shared/even-gaps.css';   // UD540 A: the cells' room of an evened table (shared/table-fit.ts)
import '../../shared/expand-window.css';   // EXEC-UI-CONSISTENCY 4: the one expand window's frame ("All columns", CP238)
import '../../shared/legend.css';      // EXEC-UI-CONSISTENCY 10: the one chart legend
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
