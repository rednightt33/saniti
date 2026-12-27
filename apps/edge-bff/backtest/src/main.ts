/* Production entry: the page on the live BacktestApi (edge-bff session, published market data, backtest jobs). */
// 3f (CONTRACT.md 8 "Lab code"): the lab formulas, registered before anything reads the formula maps; nothing in the
// public build (the Terminal's src/lab/none.ts), its src/lab/index.ts in the lab build edge-bff serves only to the admin
import '@edge-lab';
import '../../shared/example-storage.ts';       // 3e: next (after the lab module, 3f), so an example keeps nothing of the browser (ERRORS M527)
import '../../terminal/src/calc/edgeIndicators.ts';   // the released formulas of I61-I68, in every build (ERRORS M1496)
import '../../shared/table-rove.ts';   // UD245 A: one Tab stop per table, the arrow keys between its rows (after the storage module: tests/test_example_storage.py)
import '../../shared/focus-modality.ts';   // UD75: the focus ring follows the last input (no ring after a mouse or a touch)
import '../../shared/select-title.ts';   // a select's chosen text whole in its tooltip (KS-01)
import '../../shared/broker-row.css';   // EXEC-TERMINAL-REFINE R9: a broker row as every add-broker menu shows it
import './styles/backtest.css';
import '../../terminal/src/styles/spin.css';   // EXEC-BACKTEST-SPIN: the loading ring every rack page shares
import './styles/design.css';                  // Tahap D: the user's design file (decision 2a), over the page's own styles
import { boot } from './app.ts';
import { liveApi } from './api/live.ts';
import { exampleApi } from './api/example.ts';
import { exampleMode, viewOnly } from '../../shared/example-view.ts';

// 3e, the example mode (user 2026-11-21; ERRORS M527): the shell opens the page with ?example=1 for a principal holding
// backtest.example; the page then opens on the stored run of its default setup and stays a view of that day
if (exampleMode()) {
  viewOnly({ source: 'backtest', name: 'Backtest' });
  boot(exampleApi(), { autorun: true, results: true });
} else boot(liveApi());
