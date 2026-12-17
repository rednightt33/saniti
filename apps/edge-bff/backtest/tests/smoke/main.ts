/* Smoke build entry (vite build --mode smoke): the page modules on the tiny stub BacktestApi of stub.ts; ?hostile=1
   gives the market with markup in its strings, ?flow=1 the market with flow available, ?wide=1 the market with eight
   more stocks that every preview and run leaves out and one without price files (stub.ts stubApi); ?slowcat=ms a
   catalog that answers that late (EXEC-BACKTEST-LOAD: the page draws at once, the lists say they are loading);
   ?intraday=1 the market with 1h and 4h bars and a plan of at most 2 timeframes (EXEC-MULTI-TIMEFRAME F4c). */
import '../../../shared/focus-modality.ts';   // UD75: the focus ring follows the last input (no ring after a mouse or a touch)
import '../../../shared/table-rove.ts';   // UD245 A: one Tab stop per table, the arrow keys between its rows
import '../../../shared/broker-row.css';   // EXEC-TERMINAL-REFINE R9: a broker row as every add-broker menu shows it
import '../../src/styles/backtest.css';
import '../../../terminal/src/styles/spin.css';
import '../../src/styles/design.css';
import { boot } from '../../src/app.ts';
import { stubApi } from './stub.ts';

// a one-file static copy opened from disk has no query: it names its own on <html data-smoke-query> (EXEC-MULTI-TIMEFRAME
// F6, the user's static previews before a deploy)
const q = new URLSearchParams(location.search || document.documentElement.dataset.smokeQuery || '');
boot(stubApi({ hostile: q.get('hostile') === '1', flow: q.get('flow') === '1', wide: q.get('wide') === '1', intraday: q.get('intraday') === '1',
  ...(q.get('slowcat') ? { catalogMs: +q.get('slowcat')! } : {}), ...(q.get('flowms') ? { flowMs: +q.get('flowms')! } : {}),
  ...(q.get('barsms') ? { barsMs: +q.get('barsms')! } : {}) }));   // ?barsms=ms: prices that late   // ?flowms=ms: broker data that late   // ?slowcat=ms: the catalog answers that late
