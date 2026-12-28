/* EXEC-STRATEGY-ENGINE S2: the production entry. The page follows EDGE's one theme (the shell's key, as the other pages) and reads its data
   from edge-bff only (src/api.ts). */
import '../../shared/focus-modality.ts';
import '../../shared/table-rove.ts';
import { whyTips } from '../../shared/why-tip.ts';
import './styles/strategy_monitor.css';
import { api } from './api.ts';
import { start } from './app.ts';

const THEME = 'edge-auth-monitor-theme';
function theme() { let dark = false; try { dark = localStorage.getItem(THEME) === 'dark' } catch { /* storage off: light */ } document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.documentElement.classList.toggle('dark', dark) }
theme(); whyTips();
const page = start(api);
addEventListener('storage', e => { if (e.key === THEME || e.key === null) { theme(); page.redraw() } });
