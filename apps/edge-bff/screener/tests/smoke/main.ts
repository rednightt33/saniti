/* Smoke build entry (vite build --mode smoke): the production page modules on the fixture ScreenerApi with answers
   that arrive late or fail first, chosen by the query string, for the Chromium smoke run (tests/smoke/smoke.mjs; the
   late-data lesson of ERRORS M253, report 6c.9 item 2). Never part of the production bundle (vite.config.ts).
     ?slow=session:800,catalog:1500,run:3000   extra milliseconds per call
     ?fail=catalog:SCREENER_NOT_READY:503:1:2   code:status:times[:retry-after[:field]]; run:BUSY:409:1
     ?newpub=1                                  a new publication after the first run
     ?pub=2                                     the page load starts at the second publication
     ?noidb=1                                   IndexedDB refuses to open (the page works without its cache)
     ?hostile=1                                 markup in a company name and a sector (rendered as text only)
     ?brokerloading=12                          the broker data still loading, 12 sessions so far (flow refused FLOW_UNAVAILABLE)
     ?stocklists=none                           a publication without the index and group lists (none | broken)
     ?timeframes=1h,5m:lab,15m:lab              EXEC-MULTI-TIMEFRAME F4: intraday timeframes in the catalog (a stage after ':')
     ?maxtf=2                                   the session's screener.max_timeframes
     ?intrabars=1                               with ?timeframes: synthetic bars of them, so intraday screens run (the static preview)
     ?mcap=1                                    EXEC-MCAP M5-4: a publication that carries market caps (the mcap file) */
import '../../../shared/focus-modality.ts';   // UD75: the focus ring follows the last input (no ring after a mouse or a touch)
import '../../../shared/table-rove.ts';   // UD245 A: one Tab stop per table, the arrow keys between its rows
import '../../../shared/broker-row.css';   // EXEC-TERMINAL-REFINE R9: a broker row as every add-broker menu shows it
import '../../src/styles/screener.css';
import '../../../terminal/src/styles/spin.css';
import { bootPage } from '../../src/app.ts';
import { fileCache } from '../../../terminal/src/data/rack.ts';
import { fixtureApi, type FixtureOpts } from '../fixture/api.ts';

// a one-file static copy opened from disk has no query: it names its own on <html data-smoke-query> (EXEC-MULTI-TIMEFRAME
// F6, the user's static previews before a deploy)
const q = new URLSearchParams(location.search || document.documentElement.dataset.smokeQuery || '');
const opts: FixtureOpts = { delay:{}, fail:{} };
for (const part of (q.get('slow') || '').split(',').filter(Boolean)) { const [k, ms] = part.split(':'); (opts.delay as any)[k] = Number(ms) }
for (const part of (q.get('fail') || '').split(',').filter(Boolean)) { const [k, code, status, times, ra, field] = part.split(':'); (opts.fail as any)[k] = { code, status:Number(status), times:Number(times), retryAfter:ra ? Number(ra) : undefined, field:field || undefined } }
if (q.get('newpub')) opts.newPublicationAfterRuns = Number(q.get('newpub'));
if (q.get('pub')) opts.publication = Number(q.get('pub'));
if (q.get('hostile')) opts.hostile = true;
if (q.get('brokerloading')) opts.brokerLoading = Number(q.get('brokerloading'));
if (q.get('stocklists') === 'none' || q.get('stocklists') === 'broken') opts.stockLists = q.get('stocklists') as 'none' | 'broken';
if (q.get('timeframes')) opts.timeframes = q.get('timeframes')!.split(',').filter(Boolean).map(p => { const [timeframe, release] = p.split(':'); return { timeframe, through:null, bars_per_year:null, window_bars:1500, ...(release ? { release } : {}) } });
if (q.get('intrabars')) opts.intradayBars = true;
if (q.get('mcap') === '1') opts.mcap = true;
if (q.get('maxtf')) opts.limits = { 'screener.max_timeframes':Number(q.get('maxtf')) };
const api = fixtureApi(opts);
(window as any).__fixture = api;
const refusing = { open:() => { const r: any = {}; setTimeout(() => { r.error = new DOMException('blocked', 'UnknownError'); r.onerror?.({ preventDefault() {} }) }, 0); return r } } as unknown as IDBFactory;
/* The synthetic market is generated while this script is evaluated (tests/fixture/data.ts), work the production page
   never does: it is counted as the fixture's (api.busy), and the page boots in the next task, so the smoke run's
   long-task check sees the page's own boot apart from it (report 6c.9 item 2). */
api.busy.push([0, performance.now()]);
setTimeout(() => bootPage(api, q.get('noidb') ? { cache:fileCache(refusing) } : {}), 0);
