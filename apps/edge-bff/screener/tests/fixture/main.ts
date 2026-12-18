/* Fixture build entry (vite build --mode fixture): the production page modules on the fixture ScreenerApi, the
   prototype's synthetic market, for the visual check only (report FRONTEND INTEGRATION 9.1, TEST PLAN 10b.12). Never
   part of the production bundle (vite.config.ts; tests/bundle).
   ?logos=1: the issuer logos (src/logos.ts) of every second listing, asked for at the Terminal's address
   (/api/terminal/v1/logo/<T>, which the serving test answers), so the others show their monograms; ?logos=live: the
   production API's logo list (src/api/live.ts: GET /api/terminal/v1/reference/logos, then the file it names), for a
   browser check that routes those answers (a refused read: monograms); without either the fixture has no logo list (as
   the design reference), every ticker shows its monogram and no image is asked. */
import '../../../shared/focus-modality.ts';   // UD75: the focus ring follows the last input (no ring after a mouse or a touch)
import '../../../shared/table-rove.ts';   // UD245 A: one Tab stop per table, the arrow keys between its rows
import '../../../shared/broker-row.css';   // EXEC-TERMINAL-REFINE R9: a broker row as every add-broker menu shows it
import '../../src/styles/screener.css';
import '../../../terminal/src/styles/spin.css';
import { bootPage } from '../../src/app.ts';
import { liveApi } from '../../src/api/live.ts';
import { issuerLogoSrc } from '../../../shared/issuer-logos.ts';
import { fixtureApi } from './api.ts';
import { LISTINGS } from './data.ts';

// EXEC-MCAP M5-4: `?mcap=1` serves a publication that carries market caps (the filter, column and order on)
const qs = new URLSearchParams(location.search), api = fixtureApi({ mcap:qs.get('mcap') === '1' }), logos = qs.get('logos');
if (logos === '1') {
  api.logos = async () => Object.fromEntries(LISTINGS.filter((_: unknown, i: number) => i % 2 === 0).map((L: { tk: string }) => [L.tk, `${L.tk.toLowerCase()}0001`]));
  api.logoSrc = issuerLogoSrc;
} else if (logos === 'live') { const live = liveApi(); api.logos = live.logos; api.logoSrc = live.logoSrc }
(window as any).__fixture = api;
bootPage(api);
