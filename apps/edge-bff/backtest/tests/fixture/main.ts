/* Fixture build entry (vite build --mode fixture -> dist-fixture/): the page modules on the reference's synthetic data
   and mock-up engine (api.ts). /backtest-app/?fixture=reference starts the way the reference does, with one run at
   load (its last statement, run(false)); without the parameter the page starts like production ("Not run yet"). The
   portfolio's picked stocks at load are the reference's "Demo 10", its default universe (PF7).
   ?logos=1: the issuer logos (src/logos.ts) of every demo ticker but GOTO, asked for at the Terminal's address
   (/api/terminal/v1/logo/<T>, which the serving test answers), so GOTO shows its monogram; ?logos=live: the production
   API's logo list (src/api/live.ts: GET /api/terminal/v1/reference/logos, then the file it names), for a browser check
   that routes those answers (a refused read: monograms); without either the fixture has no logo list (as the design
   reference), every ticker shows its monogram and no image is asked. */
import '../../../shared/focus-modality.ts';   // UD75: the focus ring follows the last input (no ring after a mouse or a touch)
import '../../../shared/table-rove.ts';   // UD245 A: one Tab stop per table, the arrow keys between its rows
import '../../../shared/broker-row.css';   // EXEC-TERMINAL-REFINE R9: a broker row as every add-broker menu shows it
import '../../src/styles/backtest.css';
import '../../../terminal/src/styles/spin.css';
import '../../src/styles/design.css';
import { boot } from '../../src/app.ts';
import { liveApi } from '../../src/api/live.ts';
import { issuerLogoSrc } from '../../../shared/issuer-logos.ts';
import { fixtureApi } from './api.ts';
import { DEMO_10 } from './state.ts';

const q = new URLSearchParams(location.search), api = fixtureApi();
if (q.get('logos') === '1') {
  api.logos = async () => Object.fromEntries(DEMO_10.filter(t => t !== 'GOTO').map(t => [t, `${t.toLowerCase()}0001`]));
  api.logoSrc = issuerLogoSrc;
} else if (q.get('logos') === 'live') {
  const live = liveApi({ cache:{ get:async () => null, put:async () => {} } });
  api.logos = live.logos; api.logoSrc = live.logoSrc;
}
boot(api, { autorun: q.get('fixture') === 'reference', portfolio: DEMO_10 });
