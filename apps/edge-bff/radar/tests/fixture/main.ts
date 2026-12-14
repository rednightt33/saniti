/* EXEC-RADAR R7, fixture build only (vite --mode fixture): the page on saved Radar files of a local rehearsal
   (tests/fixture/save.py), for the look check. Never part of the production bundle.
   Test hook of tests/look/check3.mjs (2026-11-28): ?slowFile=<ms> answers a filter's file (radar-f-*) late, as a first
   visit on the beta does, so what is drawn before it arrives can be seen. */
import '../../../shared/focus-modality.ts';   // UD75: the focus ring follows the last input (no ring after a mouse or a touch)
import '../../../shared/table-rove.ts';   // UD238 A: one Tab stop per table, the arrow keys between its rows
import '../../src/styles/radar.css';
import { start } from '../../src/app.ts';
import type { RadarApi } from '../../src/types.ts';

const slowFile = +(new URLSearchParams(location.search).get('slowFile') || 0);
const docs = import.meta.glob('./data/*.json', { eager: true, import: 'default' }) as Record<string, any>;
const api: RadarApi = {
  index: async () => docs['./data/index.json'],
  file: async <T>(name: string) => {
    const d = docs[`./data/${name}.json`]; if (!d) throw new Error(`no fixture ${name}`);
    if (slowFile && name.startsWith('radar-f-')) await new Promise(r => setTimeout(r, slowFile));
    return d as T;
  },
};
const p = new URLSearchParams(location.search);
if (p.get('theme') === 'dark') { document.documentElement.dataset.theme = 'dark'; document.documentElement.classList.add('dark') }
void start(api, document.getElementById('view') as HTMLElement).boot();
