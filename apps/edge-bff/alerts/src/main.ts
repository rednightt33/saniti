/* EXEC-TERMINAL-ALERTS A8: the production entry. The page follows EDGE's one theme (the shell's key, as every page) and
   reads its data from edge-bff only (src/api.ts). */
import '../../shared/focus-modality.ts';   // UD75: the focus ring follows the last input (no ring after a mouse or a touch)
import '../../shared/phone-box.css';
import { phoneBoxes } from '../../shared/phone-box.ts';   // a box on a phone comes from below, its x in sight, and Back closes it (verification/mobile_qa/REPORT.md)
import '../../shared/select-title.ts';   // a select's chosen text whole in its tooltip (KS-01)
import '../../shared/table-rove.ts';       // UD245 A: one Tab stop per table, the arrow keys between its rows
import './styles/alerts.css';
import { api } from './api.ts';
import { start } from './app.ts';
phoneBoxes();

const THEME_KEY = 'edge-auth-monitor-theme';
function applyTheme() {
  let dark = false;
  try { dark = localStorage.getItem(THEME_KEY) === 'dark' } catch { /* storage off: light */ }
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.classList.toggle('dark', dark);
}
applyTheme();
const page = start(api, document.getElementById('page') as HTMLElement);
addEventListener('storage', e => { if (e.key === THEME_KEY || e.key === null) { applyTheme(); page.rerender() } });
void page.boot();
