/* EXEC-MU-ACCOUNTS Phase 0 (verification/edge_multiuser/access_tiers/CONTRACT.md sections 3 and 12): the one session
   module of EDGE. The six Vite pages import it from here (apps/edge-bff/shared, copied beside each page in the
   Dockerfile); the shell loads the same code as /edge-session.js (static/edge-session.js, built from this file by
   shared/build-shell.mjs; tests/test_storage_registry.py fails when the two differ).

   It owns:
   - the error contract: every refusal is {"error":{"code","message","details"}}; during the rollout the old FastAPI
     {"detail": "..."} of a 401 or 403 is read the same way (M471);
   - the session call and CSRF: a write carries the token; only a 403 CSRF_INVALID reads the session again and repeats
     the write once; a 401 is the only answer that means "signed out"; any other 403 (a plan or capability refusal) keeps
     the session and is shown as a message (M471);
   - the storage registry: every localStorage, sessionStorage and IndexedDB key of the shell and the six pages, classed
     `browser` (how this browser shows EDGE: theme, widths, folds) or `user` (anything that belongs to an account);
     clearUserState() removes the `user` ones on sign-out and when another login signs in on this browser (M473).
     tests/test_storage_registry.py fails on a key found in the code that is not classed here;
   - what the account holds (Phase 2, contract 8a): access(), can(key) and limit(key) mirror the server from the session
     answer's `access`; catalog(kind) reads GET /api/v1/catalog/{kind}, kept in memory only (no storage key);
   - the guest (track guest, decision 1 of 2026-11-19 "1a"): a page that a visitor without an account may open (the
     Terminal) calls allowGuest(); its session read then answers a 401 with GET /api/v1/auth/guest, the guest plan's
     access (`guest` true, no login, no CSRF token), and access(), can(), limit() and catalog() read it like an account's.
     A visitor is never a user of this browser's storage: no last-login mark, no clean-up; a visitor who signs in, or an
     account whose session ended, reloads the page as the other.

   No figure, no market data and no wording of the pages lives here; the messages below are only the fallbacks for the
   session refusals when the server sends none (the server's own `message` is shown first). */

/* ---- the storage registry ------------------------------------------------------------------------------------ */

export type StorageKind = 'browser' | 'user';
export type StorageArea = 'local' | 'session' | 'idb';
export interface StorageEntry {
  key: string;                       // the key, or the start of the keys when match is 'prefix'
  match: 'exact' | 'prefix';
  area: StorageArea;                 // localStorage, sessionStorage, or an IndexedDB database name
  kind: StorageKind;
  /* a `user` key is one of two (tests/test_storage_registry.py): `sync` (a preference or saved item, copied to the
     account, contract 4b: GET/PUT /api/v1/preferences) or `cache` (the account holds the original elsewhere, or it is
     transient: offline copies, pointers, caches, legacy keys) */
  sync?: true;
  cache?: true;
  /* a `sync` key holding one tab's data: the capability (that tab's view) the account must hold for the server to
     serve or store it (re-check R1-18, CONTRACT.md 8b D5: reads need <tab>.view). None for a key every tab shares.
     shared/build-shell.mjs writes these to catalog/storage_sync.json, which app/preferences.py reads. */
  cap?: string;
  /* a `sync` key the shell writes itself, whole, for the window in use (EXEC-REFINE-23DEC D11): on a version conflict this
     page's own latest value is written once more instead of the server's taking its place, and another window's write of it
     is not sent a second time from here */
  mine?: true;
  /* a `sync` key holding a list of items that each have an `id` (saved screens): when another tab or device wrote the list
     first, the two lists are put together item by item (mergeById) instead of one taking the other's place */
  merge?: true;
  where: string;                     // who writes it
  what: string;                      // what it holds, in plain words
}

/* One entry per line (the test reads this table line by line): { key, match, area, kind, sync|cache, cap?, where, what }. */
export const STORAGE: readonly StorageEntry[] = Object.freeze([
  // the shell (static/index.html, static/edge-client.js)
  { key:'edge-auth-monitor-theme', match:'exact', area:'local', kind:'browser', where:'shell, all pages', what:'light or dark theme' },
  { key:'edge-monitor-collapsed', match:'exact', area:'local', kind:'browser', where:'shell', what:'Monitor sidebar folded' },
  { key:'edge-monitor-width', match:'exact', area:'local', kind:'browser', where:'shell', what:'Monitor sidebar width' },
  { key:'edge-details-width', match:'exact', area:'local', kind:'browser', where:'shell', what:'details panel width' },
  { key:'edge-details-open', match:'exact', area:'session', kind:'browser', where:'shell', what:'details panel open' },
  { key:'edge-pins-height', match:'exact', area:'local', kind:'browser', where:'shell', what:'pinned answers panel height' },
  { key:'edge-pins-open', match:'exact', area:'local', kind:'browser', where:'shell', what:'pinned answers panel open' },
  { key:'edge-flow-open', match:'exact', area:'local', kind:'browser', where:'shell', what:'flow panel open' },
  { key:'edge-sources-open:', match:'prefix', area:'local', kind:'browser', where:'shell', what:'a Sources part opened (by its title)' },
  { key:'edge-terminal-pins', match:'exact', area:'local', kind:'browser', where:'shell', what:'the left menu and the tab strip pinned on the Terminal ({menu, tabs}; EXEC-REFINE-17DEC RF30, UD486): pinned, a part stays; else it hides on the Terminal and shows at the window\'s left or top edge. Per browser: a laptop and a large screen may differ' },
  { key:'edge-menu-width', match:'exact', area:'local', kind:'browser', where:'shell', what:'the left menu\'s width on the Terminal in px (EXEC-REFINE-17DEC RF33, UD499 A): dragged from its right edge, 56 icons only up to 240 with the pages\' names; a double-click on the edge gives 56 back. Per browser: it is about the screen' },
  { key:'edge-last-login', match:'exact', area:'local', kind:'browser', where:'shared/edge-session.ts', what:'the identity signed in last (owner:<owner key>, else the login), to see a change of user; removed on sign-out' },
  { key:'edge-side-attach:', match:'prefix', area:'session', kind:'user', cache:true, where:'shell', what:'a passage quoted into a side chat (by conversation id)' },
  // WORKSPACE-TABS (PLAN.md, decision 6 of 2026-12-10): the open tabs and Recently opened, which name the tickers looked at,
  // so a sign-out or another user clears them. EXEC-REFINE-23DEC D11 (UD518 A, the user 2026-12-23) keeps the tabs, not
  // Recently opened, on the account too (the entry after it): they come back at the next sign-in, on any browser
  { key:'edge-workspace-tabs', match:'exact', area:'local', kind:'user', cache:true, where:'shell (shared/workspace-tabs.ts); read by the Terminal (multi-chart)', what:'the open tabs (each by its id, random since UD440 B so that two windows never give two tabs one id; a copy names its source until its page has loaded, UD439 B), the active one and Recently opened; and each window\'s open tab ids with the time it last wrote them (`open`, UD444 C: the Terminal keeps the settings of every tab still open; a window\'s list counts a day after its last write and goes when the window closes)' },
  { key:'edge-prefs-base', match:'exact', area:'local', kind:'user', cache:true, where:'shell (shared/edge-session.ts preferences)', what:'the account version each setting of this browser was last level with, so a change the page ended before sending is sent at the next opening instead of being written over (ERRORS M1096)' },
  { key:'edge-workspace-account', match:'exact', area:'local', kind:'user', sync:true, mine:true, where:'shell (shared/workspace-account.ts)', what:'the account\'s copy of the open tabs: the tabs of the window that changed them last (at a sign-out, the window that signs out), in their order, with their pages, tickers, pins and remembered figures, the active one, and each Terminal tab\'s own chart settings (its ml.grid entry, its mc. keys). Read only into a browser with no tabs of its own or at a sign-in' },
  { key:'edge-model-choice', match:'exact', area:'local', kind:'user', sync:true, cap:'monitor.view', where:'shell', what:'the chosen AI model and level' },
  { key:'edge-research-context', match:'exact', area:'session', kind:'user', cache:true, where:'shell (legacy)', what:'an older research context; removed on load' },
  { key:'edge-research-context', match:'exact', area:'local', kind:'user', cache:true, where:'shell (legacy)', what:'an older research context; removed on load' },
  { key:'edge-auth-monitor-conversations', match:'exact', area:'local', kind:'user', cache:true, where:'shell (legacy)', what:'an older conversation list; removed on load' },
  { key:'edge-auth-monitor-conversations', match:'exact', area:'session', kind:'user', cache:true, where:'shell (legacy)', what:'an older conversation list; removed on load' },
  { key:'edge-session', match:'exact', area:'local', kind:'user', cache:true, where:'shell (legacy)', what:'an older session copy; removed on load' },
  { key:'edge-session', match:'exact', area:'session', kind:'user', cache:true, where:'shell (legacy)', what:'an older session copy; removed on load' },
  { key:'edge-active-run', match:'exact', area:'local', kind:'user', cache:true, where:'shell (legacy)', what:'an older running question; removed on load' },
  { key:'edge-active-run', match:'exact', area:'session', kind:'user', cache:true, where:'shell (legacy)', what:'an older running question; removed on load' },
  // EXEC-CHART-PATTERNS CP53 B: this file is built into the public shell (static/edge-session.js), so a page of a tab at the
  // lab stage is named "a lab tab's page" here, never by its name (catalog/lab_tabs.json; tests/test_lab_tabs.py)
  // the Terminal (terminal/src): a chart's content and the account's saved things are the user's; panel sizes are the browser's
  { key:'ml.symbol', match:'exact', area:'local', kind:'user', sync:true, where:'Terminal, Backtest, Screener, Radar, Overview, Watchlist, Sector Analysis, Corporate Actions, Broker P&L, Leaderboard, a lab tab\'s page', what:'the ticker the Terminal opens on' },
  { key:'ml.tf', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal (layout)', what:'timeframe' },
  { key:'ml.tfs', match:'exact', area:'local', kind:'browser', where:'Terminal', what:'timeframes the data offered (the exchange\'s instruments; with an asset class seen, each market\'s own list)' },
  { key:'ml.logo.seen', match:'exact', area:'local', kind:'browser', where:'Terminal', what:'the logo version of each ticker this browser drew, so the ticker pill shows it at the first paint (RF45)' },
  { key:'ml.calc.cost', match:'exact', area:'local', kind:'browser', where:'Terminal', what:'what each indicator computation cost in this browser (ms per candle), so one that holds a frame runs in a Web Worker beside the chart (RF49)' },
  { key:'ml.fi.metric', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal (layout)', what:'bond yield or price' },
  { key:'ml.chart.style', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal (layout)', what:'candle or line' },
  { key:'ml.chart.mode', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal (layout)', what:'price or return' },
  { key:'ml.session.lines', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal (layout)', what:'lines at the start of each trading day on intraday charts' },
  { key:'ml.vol.on', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal (layout)', what:'volume shown' },
  { key:'ml.vol.removed', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal (layout)', what:'volume removed' },
  { key:'ml.ind.v1', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal (layout)', what:'the indicators on the chart' },
  { key:'ml.ind.filters', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal (layout)', what:'indicator filters' },
  { key:'ml.ind.favs', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal', what:'favourite indicators' },
  { key:'ml.ind.box', match:'exact', area:'local', kind:'browser', where:'Terminal', what:'Indicators window size' },
  { key:'ml.ind.navw', match:'exact', area:'local', kind:'browser', where:'Terminal', what:'Indicators window group list width' },
  { key:'ml.legend.hidden', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal (layout)', what:'indicator names hidden' },
  { key:'ml.events.v1', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal (layout)', what:'event markers chosen' },
  { key:'ml.flow.filters', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal (layout)', what:'Flow Timeline filters' },
  { key:'ml.flow.cum', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal (layout)', what:'Flow Timeline cumulative line' },
  { key:'ml.flow.collapsed', match:'exact', area:'local', kind:'user', cache:true, where:'Terminal (layout)', what:'Flow Timeline folded' },
  { key:'ml.flow.pin', match:'exact', area:'local', kind:'browser', where:'Terminal', what:'the Flow Timeline pinned open ("1"): it never folds by itself on a short frame (under 700 px; EXEC-REFINE-17DEC UD496 B). Per browser: it is about this screen\'s height, not the chart, so no layout holds it' },
  { key:'ml.view', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal', what:'the view each chart was left with (its dates, a price axis set by hand), by layout, chart, ticker and timeframe; the 200 looked at last (EXEC-REFINE-23DEC D27)' },
  { key:'ml.full', match:'exact', area:'local', kind:'browser', where:'Terminal', what:'full screen on ("1"), kept across a timeframe switch and a reload (ERRORS M679), with the letters of the panels opened in it ("r", "s"; ERRORS M993)' },
  { key:'ml.wl.list', match:'exact', area:'local', kind:'browser', where:'Terminal', what:'the list the Watchlist panel shows (EXEC-TERMINAL-ALERTS A6)' },
  { key:'edge-alert-open', match:'exact', area:'session', kind:'browser', where:'Alerts page, Terminal', what:'the alert dialog the Terminal opens next: new or an alert id (EXEC-TERMINAL-ALERTS A8)' },
  { key:'edge-alert-focus', match:'exact', area:'session', kind:'browser', where:'Terminal', what:'the alert whose line the Terminal shows once it opened on the alert\'s ticker or layout (an alert id, EXEC-ALERT-LAYOUTS L4; also an alert opened from the Alerts page or a toast, EXEC-REFINE-23DEC D17)' },
  { key:'ml.chart.max', match:'exact', area:'local', kind:'browser', where:'Terminal', what:'the pane a double click gave the whole chart (the price pane or an indicator\'s), kept across a timeframe switch and a reload (ERRORS M754), then "|r" when the right panel was opened in it (ERRORS M993)' },
  // EXEC-SYNC-15DES SY6: the grid is an account's (the plan's right), and it names the tickers of charts 2-4 and their
  // indicators: a sign-out or another user clears it; a saved layout holds the copy that follows the account
  { key:'ml.grid', match:'exact', area:'local', kind:'user', cache:true, where:'Terminal (multi-chart)', what:'the chart arrangement, the selected chart, Maximise, Sync across charts and the tickers of charts 2-4 (EXEC-TERMINAL-MULTICHART); each workspace tab its own under `tabs`, by the tab id, the last written also at the top (EXEC-REFINE-17DEC RF19); every tab still open in a window of this browser keeps its entry, at most 32, and the closed tabs\' go first once more than 8 are held (UD444 C); a duplicated tab takes its source tab\'s entry at the moment of Duplicate (UD439 B, UD446 B)' },
  { key:'mc.', match:'prefix', area:'local', kind:'user', cache:true, where:'Terminal (multi-chart)', what:'the settings of charts 2-4, each under mc.<k>. (EXEC-TERMINAL-MULTICHART); in a workspace tab the tab\'s own under mc.<tab>.<k>., started from mc.<k>. (a duplicated tab from its source tab\'s at the moment of Duplicate, UD439 B, UD446 B) and marked started, dropped with the tab\'s ml.grid entry (UD424 B)' },
  // EXEC UD601: what the next opening's first request is, so the shell can send it with the session (shared/opening-ask.ts)
  { key:'ml.open.ask', match:'exact', area:'local', kind:'user', cache:true, where:'Shell, Terminal, every page', what:'what the Terminal asked at its last opening, word for word (its data request: the ticker, the timeframe, the data sets; and the addresses of its reads of the account) and the write token of the session it asked with, for each of the 8 workspace tabs used last: the shell sends the same at the next opening before the page runs. The token opens nothing without that session\'s own cookie. And for each of the 16 pages opened last, the addresses of the reads (GET, this site\'s API) it made while it opened (UD647): the shell asks them as the page\'s frame starts' },
  { key:'ml.flow.h', match:'exact', area:'local', kind:'user', cache:true, where:'Terminal (layout)', what:'Flow Timeline height' },
  { key:'ml.flow.ratio', match:'exact', area:'local', kind:'user', cache:true, where:'Terminal (layout)', what:'Flow Timeline height share' },
  { key:'ml.layout.', match:'prefix', area:'local', kind:'user', cache:true, where:'Terminal', what:'the open saved layout, its autosave and base' },
  { key:'ml.drawings.', match:'prefix', area:'local', kind:'user', cache:true, where:'Terminal', what:'drawings kept while the account cannot be reached (stamped with the login, M468)' },
  { key:'ml.assets.v1', match:'exact', area:'local', kind:'user', sync:true, cap:'terminal.view', where:'Terminal', what:'series added to the chart' },
  { key:'ml.assets.defaults', match:'exact', area:'local', kind:'browser', where:'Terminal', what:'default look of an added series' },
  { key:'ml.assets.flow.', match:'prefix', area:'local', kind:'user', cache:true, where:'Terminal', what:'an added series pane folded or its height, by its ticker (the account\'s series, re-check R1-20)' },
  { key:'ml.draw.', match:'prefix', area:'local', kind:'browser', where:'Terminal', what:'drawing tool choices (cursor, line, shape, measure, magnet)' },
  { key:'ml.stats.', match:'prefix', area:'local', kind:'browser', where:'Terminal', what:'left panel width, fold, sections and order' },
  { key:'ml.broker.', match:'prefix', area:'local', kind:'browser', where:'Terminal', what:'right panel width, fold, sections and order' },
  { key:'ml.acc.top', match:'exact', area:'local', kind:'browser', where:'Terminal', what:'top brokers shown' },
  { key:'ml.fd.', match:'prefix', area:'local', kind:'browser', where:'Terminal', what:'Foreign x Domestic top count and readout' },
  { key:'ml.ir.', match:'prefix', area:'local', kind:'browser', where:'Terminal', what:'Institutional vs Retail window, display and its window period, investor, board and open state (UD185)' },
  { key:'ml.win.', match:'prefix', area:'local', kind:'browser', where:'Terminal', what:'floating window places and which are open' },
  { key:'ml.winst.', match:'prefix', area:'local', kind:'browser', where:'Terminal', what:'floating broker window sort and view' },
  { key:'terminal-files', match:'exact', area:'idb', kind:'user', cache:true, where:'Terminal, Backtest, Screener, the pages and the shell (reference files, shared/reference-file.ts)', what:'downloaded data files and the Screener\'s last result' },
  // the Backtest (backtest/src)
  { key:'ml.my', match:'exact', area:'local', kind:'user', sync:true, cap:'backtest.view', where:'Backtest', what:'my conditions' },
  { key:'ml.bw', match:'exact', area:'local', kind:'browser', where:'Backtest', what:'panel width' },
  { key:'ml.panel', match:'exact', area:'local', kind:'browser', where:'Backtest', what:'panel shown' },
  // the Screener (screener/src)
  { key:'scr.last', match:'exact', area:'local', kind:'user', sync:true, cap:'screener.view', where:'Screener', what:'the last screen definition' },
  { key:'scr.boot', match:'exact', area:'local', kind:'user', cache:true, where:'Screener', what:'the cached first paint pointer (with its login)' },
  { key:'scr.extraCols', match:'exact', area:'local', kind:'user', sync:true, cap:'screener.view', where:'Screener', what:'extra columns chosen' },
  { key:'scr.panel', match:'exact', area:'local', kind:'browser', where:'Screener', what:'panel layout' },
  { key:'scr.panes', match:'exact', area:'local', kind:'browser', where:'Screener', what:'pane sizes' },
  { key:'scr.popsize', match:'exact', area:'local', kind:'browser', where:'Screener', what:'pop-up sizes' },
  { key:'scr.colorder', match:'exact', area:'local', kind:'browser', where:'Screener', what:'column order' },
  // the Watchlist (watchlist/src)
  { key:'edge.watchlist.view', match:'exact', area:'local', kind:'user', sync:true, cap:'watchlist.view', where:'Watchlist', what:'the open list id and Table or Cards' },
  { key:'edge.watchlist.logos', match:'exact', area:'local', kind:'user', cache:true, where:'Watchlist, Radar, Corporate Actions, Broker P&L, Screener, Backtest, a lab tab\'s page, the shell (a new tab\'s search)', what:'issuer logo list (12 hours; a reference file the plan reads, so it leaves with the account: re-check R1-17; shared/issuer-logos.ts)' },
  // the Radar (radar/src)
  { key:'edge.radar.view', match:'exact', area:'local', kind:'browser', where:'Radar', what:'Candidates shown as Table or Cards (EXEC-RADAR-VIEW)' },
  // the Broker P&L (broker_pnl/src)
  { key:'edge.broker_pnl.scatter', match:'exact', area:'local', kind:'browser', where:'Broker P&L', what:'Depth vs size: the Top 30, Top 100 or All stocks drawn in full (UD130)' },
  { key:'edge.broker_pnl.search_group', match:'exact', area:'local', kind:'browser', where:'Broker P&L', what:'the ticker search grouped by sector or not' },
  // the Corporate Actions (corp_actions/src)
  { key:'edge.corp_actions.history', match:'exact', area:'local', kind:'browser', where:'Corporate Actions', what:'the History panel folded to its rail (EXEC-REFINE-17DEC RF18)' },
  // Pattern Scan (pattern_scan/src)
  { key:'edge.pattern_split', match:'prefix', area:'local', kind:'browser', where:'Pattern Scan', what:'the sizes of the panels' },
  { key:'edge.pattern_poles', match:'exact', area:'local', kind:'user', sync:true, cap:'pattern_scan.view', where:'Pattern Scan', what:'the pole starts set on chart patterns, for the targets they give' },
  // the new Screener (screener2/src)
  { key:'scrn.saved', match:'exact', area:'local', kind:'user', sync:true, cap:'screener2.view', merge:true, where:'New Screener', what:'the screens a person saved: their conditions and filters, under a name' },
  { key:'scrn.cols', match:'exact', area:'local', kind:'user', sync:true, cap:'screener2.view', where:'New Screener', what:'extra columns chosen' },
  { key:'scrn.order', match:'exact', area:'local', kind:'browser', where:'New Screener', what:'column order' },
  { key:'scrn.panes', match:'exact', area:'local', kind:'browser', where:'New Screener', what:'widths of the two side panels' },
  { key:'scrn.open', match:'exact', area:'session', kind:'user', cache:true, where:'New Screener', what:'a screen another page asks this one to open; taken as soon as it is read' },
  { key:'pscan.open', match:'exact', area:'session', kind:'user', cache:true, where:'Pattern Scan', what:'a stock\'s pattern another page asks this one to show; taken as soon as it is read' },
  { key:'aiscrn.model', match:'exact', area:'local', kind:'browser', where:'a lab tab\'s page', what:'the model and its reasoning chosen' },
  { key:'aiscrn.big', match:'exact', area:'local', kind:'browser', where:'a lab tab\'s page', what:'the larger size of the chat' },
  { key:'aiscrn.hist', match:'exact', area:'local', kind:'browser', where:'a lab tab\'s page', what:'the search history beside the chat, folded or not' },
  { key:'aiscrn.drawn', match:'exact', area:'local', kind:'user', cache:true, where:'a lab tab\'s page', what:'how the drawings of the last 40 conversations beside a chart were left: shown, cleared or kept' },
  { key:'aiscrn.marks', match:'exact', area:'local', kind:'user', cache:true, where:'a lab tab\'s page', what:'the days marked with Alt+S on the charts of the last 60 tickers' },
  { key:'edge.board', match:'exact', area:'local', kind:'user', sync:true, cap:'strategy_monitor.view', merge:true, where:'a lab tab\'s page', what:'the tickers and columns of its table, with their settings' },
  { key:'edge.board_layouts', match:'exact', area:'local', kind:'user', sync:true, cap:'strategy_monitor.view', merge:true, where:'a lab tab\'s page', what:'the other tables a person made for it, each with its name' },
  { key:'edge.board_open', match:'exact', area:'local', kind:'user', cache:true, where:'a lab tab\'s page', what:'which of those tables is open in this browser' },
  { key:'aitr.sort', match:'exact', area:'local', kind:'browser', where:'a lab tab\'s page', what:'the order of its list' },
  { key:'aitr.folded', match:'exact', area:'local', kind:'browser', where:'a lab tab\'s page', what:'the parts of its lists that are folded' },
  { key:'aitr.text', match:'exact', area:'local', kind:'browser', where:'a lab tab\'s page', what:'the text size of its reading window' },
  { key:'edge.ai_talk_seen', match:'exact', area:'local', kind:'user', cache:true, where:'a lab tab\'s page', what:'up to when its answers were read, on this device' },
]);

/** the registry entry of a key, or null when the key is not classed (a defect: tests/test_storage_registry.py) */
export function classify(key: string, area: StorageArea = 'local'): StorageEntry | null {
  let best: StorageEntry | null = null;
  for (const e of STORAGE) {
    if (e.area !== area) continue;
    if (e.match === 'exact' ? key === e.key : key.startsWith(e.key)) {
      if (e.match === 'exact') return e;
      if (!best || e.key.length > best.key.length) best = e;
    }
  }
  return best;
}

/* a key no entry names but in EDGE's own namespaces is treated as the user's (privacy first: a missed preference costs
   less than another account's data left behind) */
const OURS = /^(?:ml\.|scr\.|edge[.:-])/;
const isUserKey = (key: string, area: StorageArea) => { const e = classify(key, area); return e ? e.kind === 'user' : OURS.test(key) };

export const LAST_LOGIN_KEY = 'edge-last-login';
const CHANNEL = 'edge-session';
/* EXEC-TERMINAL-SESSION-TOGGLE: a listener this module adds once for the page's whole life carries a signal that never
   aborts, so a page that rebuilds itself in place (the Terminal's timeframe switch, terminal/src/app/life.ts, takes down
   what one build registered) keeps it */
const PAGE_LONG: AddEventListenerOptions | undefined = typeof AbortController === 'function' ? { signal:new AbortController().signal } : undefined;
const norm = (login: string) => String(login || '').trim().toLowerCase();

function areaOf(area: 'local' | 'session'): Storage | null {
  try { return area === 'local' ? globalThis.localStorage ?? null : globalThis.sessionStorage ?? null } catch { return null }
}
function keysOf(s: Storage): string[] {
  const out: string[] = [];
  try { for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k !== null) out.push(k) } } catch { /* storage off */ }
  return out;
}

/** the login stored as the last one signed in on this browser ('' when none) */
export function lastLogin(): string {
  try { return areaOf('local')?.getItem(LAST_LOGIN_KEY) || '' } catch { return '' }
}

/* this page's own messages are not read back (a page that clears for itself already dropped what it holds) */
const PAGE_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);
function post(message: Record<string, unknown>) {
  try { if (typeof BroadcastChannel !== 'undefined') { const c = new BroadcastChannel(CHANNEL); c.postMessage({ ...message, from:PAGE_ID }); c.close() } } catch { /* not offered */ }
}

/** removes every `user` key of localStorage and sessionStorage and the `user` IndexedDB databases of this browser.
    `signOut` also removes the last-login mark (nothing of the account remains). Resolves when the databases are gone
    or, when a page still holds one open, once the browser has queued their removal (they go when that page closes). */
/* C3-6's remainder (the open-items trace; the user's group A "OK fix it", 2026-11-22): a copy an account kept in this
   browser while it could not be reached is stamped with its owner (M468: {"owner": <identity>, ...}, the Terminal's
   drawings) and joins that account only (drawingsApi ownCopy). When the account's own session ends into a visitor on
   this page, its stamped copies stay (the visitor's page neither shows, removes nor overwrites them, drawingsApi
   foreign), and when an account signs in after a visitor, the copies stamped with that account stay for it. Any other
   change of identity, and a sign-out, clears them as before (another account never keeps a stranger's copy). */
export function stampOwner(value: string | null): string | null {
  if (!value || value[0] !== '{') return null;
  try { const v = JSON.parse(value); return v && typeof v === 'object' && typeof v.owner === 'string' && v.owner ? v.owner : null } catch { return null }
}
export const stampedCopy = (value: string | null): boolean => stampOwner(value) !== null;
function clearArea(area: 'local' | 'session', signOut: boolean, keepStampsOf?: string) {
  const s = areaOf(area); if (!s) return;
  for (const k of keysOf(s)) {
    if (k === LAST_LOGIN_KEY ? signOut : isUserKey(k, area)) {
      try { if (!signOut && keepStampsOf && stampOwner(s.getItem(k)) === keepStampsOf) continue; s.removeItem(k) } catch { /* storage off */ }
    }
  }
}
/* Phase 2: what a page holds in memory for its account (the catalog answers) goes with the user state */
const memoryClears = new Set<() => void>();
export function clearUserState(opts: { signOut?: boolean; keepStampsOf?: string } = {}): Promise<void> {
  memoryClears.forEach(fn => { try { fn() } catch { /* the others still run */ } });
  clearArea('local', !!opts.signOut, opts.keepStampsOf);
  clearArea('session', !!opts.signOut, opts.keepStampsOf);
  post({ type:'cleared', signOut:!!opts.signOut });
  const idb: IDBFactory | undefined = (() => { try { return globalThis.indexedDB } catch { return undefined } })();
  const names = STORAGE.filter(e => e.area === 'idb' && e.kind === 'user').map(e => e.key);
  if (!idb) return Promise.resolve();
  return Promise.all(names.map(n => new Promise<void>(done => {
    try {
      const r = idb.deleteDatabase(n);
      r.onsuccess = r.onerror = () => done();
      r.onblocked = () => done();                  // queued: removed when the page holding it open closes
    } catch { done() }
  }))).then(() => undefined);
}

/* EXEC-MU-ACCOUNTS Phase 1: an identity is `owner:<owner key>` when the session answer carries the stable owner key
   (contract section 2), else the login (Phase 0 and the switch off). A username cannot hold ':' (^[a-z0-9_]{3,30}$), so
   the two forms never meet. The marks and the drawing stamps written with the login by the same account are moved to
   the owner key once (migrateIdentity). */
export const identityOf = (login: string, ownerKey?: string | null) => ownerKey ? `owner:${norm(ownerKey)}` : norm(login);

/** a `user` key (or our namespaces' unknown key) is held in this browser's storage */
function hasUserState(): boolean {
  for (const area of ['local', 'session'] as const) {
    const s = areaOf(area); if (!s) continue;
    if (keysOf(s).some(k => k !== LAST_LOGIN_KEY && isUserKey(k, area))) return true;
  }
  return false;
}
/** a drawing copy stamped with `owner` is held here */
function hasStampsOf(owner: string): boolean {
  const s = areaOf('local'); if (!s || !owner) return false;
  return keysOf(s).some(k => { if (!k.startsWith('ml.drawings.')) return false;
    try { const v = JSON.parse(s.getItem(k) || 'null'); return !!v && typeof v === 'object' && !Array.isArray(v) && v.owner === owner } catch { return false } });
}

/** the drawing copies stamped with `from` (the login) are stamped with `to` (the owner key): the same account */
export function migrateIdentity(from: string, to: string) {
  const s = areaOf('local'); if (!s || !from || !to || from === to) return;
  for (const k of keysOf(s)) {
    if (!k.startsWith('ml.drawings.')) continue;
    try {
      const v = JSON.parse(s.getItem(k) || 'null');
      if (v && typeof v === 'object' && !Array.isArray(v) && v.owner === from) s.setItem(k, JSON.stringify({ ...v, owner:to }));
    } catch { /* not a stamped copy */ }
  }
}

/* a mark or a drawing stamp of the bare-login form was written by Phase 0, when EDGE had one account (user #1): every
   identity written since Phase 1 is `owner:<key>` (the session answer carries the owner key) */
// a visitor's mark (GUEST_IDENTITY) is no account's bare login: an account never adopts a visitor's keys (3c check C3-6)
const bareForm = (id: string) => !!id && !id.startsWith('owner:') && id !== GUEST_IDENTITY;
/** user #1's Phase 0 drawing stamps (the bare-login form) are stamped with its owner identity `to` */
function migrateBare(to: string) {
  const s = areaOf('local'); if (!s || bareForm(to)) return;
  for (const k of keysOf(s)) {
    if (!k.startsWith('ml.drawings.')) continue;
    try {
      const v = JSON.parse(s.getItem(k) || 'null');
      if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.owner === 'string' && bareForm(v.owner)) s.setItem(k, JSON.stringify({ ...v, owner:to }));
    } catch { /* not a stamped copy */ }
  }
}
/** `seed` (the session answer's access.seed, user #1) keeps this browser's state: it has no mark, or a mark of the
    bare-login form (Phase 0), so its state was written while EDGE had one account (C3 Phase 1 B1, C4) */
const seedKeeps = (was: string, now: string, seed?: boolean) => seed === true && was !== now && (!was || bareForm(was));

/** the shell, after a sign-in or a session read: another identity than the last one clears the previous account's
    state first; then this one is the last. A mark holding this account's login while the answer now carries its owner
    key is the same account: the mark and its drawing stamps move to the owner key. `same`: the local state was this
    identity's (edge-client.js then uploads its values with no server copy once).
    A browser with no mark (EDGE last used there before the Phase 0 deploy, or the mark was removed) holds state of an
    unknown account, with one exception: `seed`, the session answer's access.seed, says this is user #1, the one account
    EDGE had before accounts. State written before the mark existed, or under a Phase 0 mark (the bare login, which may
    differ from the seed's username with the switch on: EDGE_LOGIN 'edge' is reserved), can only be its: kept, its stamps
    moved, uploaded once (C3 Phase 1 B1, C4). Any other identity never adopts it (C2 Phase 1 #3): only drawing copies
    stamped by this same login are its (the one-time move to the owner key); anything else is cleared. */
export function noteIdentity(login: string, ownerKey?: string | null, opts: { seed?: boolean } = {}): { changed: boolean; same: boolean } {
  const now = identityOf(login, ownerKey); if (!now) return { changed:false, same:false };
  const was = lastLogin();
  const seed = seedKeeps(was, now, opts.seed);
  const ownStamps = !was && hasStampsOf(norm(login));
  const upgraded = !seed && !!ownerKey && (was === norm(login) || ownStamps);
  if (seed) migrateBare(now); else if (upgraded) migrateIdentity(norm(login), now);
  const unknown = !was && !ownStamps && !seed && hasUserState();
  const changed = (!!was && was !== now && !upgraded && !seed) || unknown;
  // after a visitor, the copies this account stamped before its session ended stay for it (C3-6's remainder)
  if (changed) clearUserState(was === GUEST_IDENTITY ? { keepStampsOf:now } : {});
  try { areaOf('local')?.setItem(LAST_LOGIN_KEY, now) } catch { /* storage off: nothing of the account is kept either */ }
  return { changed, same:(!!was && (was === now || upgraded || seed)) || (!was && (ownStamps || seed)) };
}
/** noteIdentity's `changed` (Phase 0 callers) */
export const noteLogin = (login: string, ownerKey?: string | null): boolean => noteIdentity(login, ownerKey).changed;

/** a page (inside the shell's frame or opened alone): another identity than the shell's last one clears the previous
    account's state. A page never writes the mark (the shell does), so its own storage stays its own keys; a mark of
    this account's login with its owner key now known is the same account (its stamps move, the shell moves the mark). */
export function checkUser(login: string, ownerKey?: string | null, opts: { seed?: boolean } = {}): boolean {
  const now = identityOf(login, ownerKey), was = lastLogin();
  if (!now || !was || was === now) return false;
  if (ownerKey && was === norm(login)) { migrateIdentity(was, now); return false }
  if (seedKeeps(was, now, opts.seed)) { migrateBare(now); return false }       // user #1 under its Phase 0 mark (C4)
  clearUserState(was === GUEST_IDENTITY ? { keepStampsOf:now } : {});
  return true;
}

/** true when `login` is the login this browser last signed in with (M468: an unstamped offline copy is kept only then) */
export const isLastLogin = (login: string) => !!norm(login) && lastLogin() === norm(login);
/** the form of a login the marks compare (M468 stamps an offline copy with it) */
export const loginKey = norm;

/* ---- the error contract (section 3) ---------------------------------------------------------------------------- */

export type ErrorKind = 'signin' | 'csrf' | 'upgrade' | 'mfa' | 'limit' | 'wait' | 'origin' | 'not_found' | 'other';
export interface EdgeError {
  status: number;
  code: string;
  message: string;                   // the server's message ('' when it sent none)
  details: Record<string, unknown>;
  field?: string;
  retryAfter: number | null;         // seconds (Retry-After, else details.retry_after_s)
  legacy: boolean;                   // the old {"detail": ...} shape
  kind: ErrorKind;
}

/** Reads Retry-After (seconds, or an HTTP date) as whole seconds; null when absent or unreadable. */
export function retryAfter(h: string | null | undefined, now = Date.now()): number | null {
  if (!h) return null;
  const s = Number(h);
  if (Number.isFinite(s) && s >= 0) return Math.ceil(s);
  const t = Date.parse(h);
  return Number.isFinite(t) ? Math.max(0, Math.ceil((t - now) / 1000)) : null;
}

const KIND: Record<string, ErrorKind> = {
  UNAUTHENTICATED:'signin', CSRF_INVALID:'csrf', CAPABILITY_REQUIRED:'upgrade', PLAN_EXPIRED:'upgrade', MFA_REQUIRED:'mfa',
  LIMIT_REACHED:'limit', SIGN_IN_RATE_LIMIT:'wait', ORIGIN_REJECTED:'origin', NOT_FOUND:'not_found',
};

/** one refusal in the contract's terms, from its status, its JSON body (or null) and its Retry-After header */
export function readError(status: number, body: any, retryAfterHeader?: string | null): EdgeError {
  const err = body && typeof body.error === 'object' && body.error ? body.error : null;
  let code = '', message = '', legacy = false;
  if (err) { code = String(err.code || ''); message = typeof err.message === 'string' ? err.message : '' }
  else if (body && typeof body.error === 'string') code = body.error;
  else if (body && 'detail' in body && (status === 401 || status === 403)) {
    legacy = true;
    const detail = typeof body.detail === 'string' ? body.detail : '';
    code = status === 401 ? 'UNAUTHENTICATED' : /csrf/i.test(detail) ? 'CSRF_INVALID' : 'FORBIDDEN';
    message = detail;
  }
  if (!code) code = status === 401 ? 'UNAUTHENTICATED' : `HTTP_${status}`;
  const details = err && err.details && typeof err.details === 'object' ? err.details as Record<string, unknown> : {};
  const fromDetails = typeof details.retry_after_s === 'number' ? Math.ceil(details.retry_after_s) : null;
  const kind: ErrorKind = status === 401 ? 'signin' : status === 403 && code === 'CSRF_INVALID' ? 'csrf' : KIND[code] && KIND[code] !== 'signin' && KIND[code] !== 'csrf' ? KIND[code] : 'other';
  return { status, code, message, details, ...(err && typeof err.field === 'string' ? { field:err.field } : {}),
    retryAfter:retryAfter(retryAfterHeader) ?? fromDetails, legacy, kind };
}

/** the refusal of a Response that is not ok (reads its body; pass a clone to keep the body for the caller) */
export async function errorOf(res: Response): Promise<EdgeError> {
  let body: any = null;
  try { body = await res.json() } catch { /* no JSON body */ }
  return readError(res.status, body, res.headers?.get?.('Retry-After'));
}

/** the plan refusals and limits keep the session: only `signin` means the user must sign in again (M471) */
export const keepsSession = (e: EdgeError) => e.kind !== 'signin';
/** a refusal of the account's plan, role or limits (shown as a message, never retried, never a sign-out) */
export const isAccessRefusal = (e: EdgeError) => e.kind === 'upgrade' || e.kind === 'mfa' || e.kind === 'limit' || e.kind === 'wait';

const secs = (n: number | null) => n == null ? 'a minute' : n === 1 ? '1 second' : `${n} seconds`;
/** the sentence for a session refusal: the server's message first, else a fallback that names what to do; null for the
    refusals the page words itself (validation, not found, server errors) */
export function accessText(e: EdgeError): string | null {
  const name = typeof e.details.display_name === 'string' && e.details.display_name ? e.details.display_name : '';
  // a visitor without an account (details.visitor, track guest; 3c check C3-9): no plan to upgrade, not signed in
  if (e.details.visitor === true && (e.kind === 'upgrade' || e.kind === 'limit'))
    // live checker G3: the fallback (no server sentence) offers only what is always open: signing in; the server's own
    // sentence says "or create one" only while registration is open (app/errors.py words)
    return e.message || (e.kind === 'upgrade' ? `${name || 'This'} needs an EDGE account. Sign in to use it.`
      : `You have reached the limit for visitors without an account. Try again in ${secs(e.retryAfter)}, or sign in to EDGE.`);
  switch (e.kind) {
    case 'signin': return e.message && !e.legacy ? e.message : 'Your EDGE sign-in has ended. Sign in to EDGE again, then open this page again.';
    case 'csrf': return 'This page\'s sign-in check failed. Reload the page and try again.';
    case 'upgrade': return e.message || (e.code === 'PLAN_EXPIRED'
      ? 'Your EDGE plan has ended. Renew it to use this again; you are still signed in.'
      : `${name || 'This feature'} is not part of your EDGE plan. Upgrade the plan to use it; you are still signed in.`);
    case 'mfa': return e.message || 'This needs your sign-in code. Enter the code from your authenticator app in EDGE, then try again.';
    case 'limit': return e.message || `You have reached your plan's limit. Try again in ${secs(e.retryAfter)}, or upgrade the plan.`;
    case 'wait': return e.message || `Too many sign-in attempts. Wait ${secs(e.retryAfter)}, then try again.`;
    default: return null;
  }
}

/* ---- the session and CSRF -------------------------------------------------------------------------------------- */

export const SESSION_URL = '/api/v1/auth/session';
export const ENTITLEMENTS_HEADER = 'X-Edge-Entitlements';

export interface EdgeSessionInfo { login: string; ownerKey: string | null; csrf: string; access: unknown; raw: any; guest?: boolean }
/* track guest: what a visitor without an account holds (app/main.py GET /api/v1/auth/guest), and the identity of such a
   page (never a login or an owner key: identityOf makes neither) */
export const GUEST_URL = '/api/v1/auth/guest';
export const GUEST_IDENTITY = 'guest:';

/* EXEC-MU-ACCOUNTS Phase 2 (contract sections 4 and 8a): the session answer's `access` object. `capabilities` holds the
   flag keys the account holds (`*`: every capability, the admin plan and the switch-off principal, version 'env');
   `limits` holds the limits (a number) and the lists (strings); a key with no entry has no limit. */
export interface EdgeAccess {
  plan?: string | null; role?: string | null; status?: string | null; expires_at?: string | null; expired_plan?: string | null;
  mfa_ok?: boolean; mfa_enrolled?: boolean; seed?: boolean; owner_key?: string | null; next?: string | null;
  capabilities: string[];
  limits: Record<string, number | string[]>;
  version?: string | null;
  [other: string]: unknown;
}
export const CATALOG_URL = '/api/v1/catalog/';
export interface CatalogEntry { id: string; stage: string }
export interface CatalogAnswer { kind: string; entries: readonly CatalogEntry[] }
/** an item key `<family>:<id>` (for example terminal.indicator:I01): held by stage or id, which the session answer does
    not carry, so can() decides it only for `*`; use catalog(kind) for the items the account holds */
const isItemKey = (key: string) => key.includes(':');

/** a failed session read: `error` is the refusal (kind 'signin' on a 401), or null when EDGE could not be reached */
export class SessionError extends Error {
  constructor(public error: EdgeError | null, message: string) { super(message) }
}

const clients = new Set<() => void>();
/* Phase 0 fix round (C1 M1-M2, C2 #2-#3): what a page must drop when its user may have changed (a 401, another
   account's session, the 'cleared' broadcast): pending writes such as the drawings' autosave (onReset) */
const resets = new Set<() => void>();
const fireResets = () => resets.forEach(fn => { try { fn() } catch { /* the others still run */ } });
/** `fn` runs when this page's account ended or changed: drop pending writes, never stamp or send them */
export function onReset(fn: () => void): () => void { resets.add(fn); return () => { resets.delete(fn) } }
/* the 'cleared' broadcast of another page, for any role: the shell drops its in-memory views and reads the session again */
const clearedHooks = new Set<() => void>();
/** `fn` runs when another page cleared the user state (a sign-out, or another account signed in) */
export function onCleared(fn: () => void): () => void { clearedHooks.add(fn); return () => { clearedHooks.delete(fn) } }
/* re-check R2-16, R2-31: a new X-Edge-Entitlements version, seen by this page or broadcast by another (a frame), for a
   client that keeps its own copy of the session (the shell's edge-client.js `auth`, the model list) */
const versionHooks = new Set<(version: string | null) => void>();
const fireVersion = (v: string | null) => versionHooks.forEach(fn => { try { fn(v) } catch { /* the others still run */ } });
/** `fn` runs when the account's access may have changed (a new X-Edge-Entitlements here or in another page) */
export function onVersion(fn: (version: string | null) => void): () => void { versionHooks.add(fn); return () => { versionHooks.delete(fn) } }
/* re-check R2-17 (CONTRACT.md 3: a 401 UNAUTHENTICATED goes to sign-in): a page whose own session ended (idle, sign-out
   everywhere, a reset or a disable elsewhere) says so to the shell, which holds the sign-in page; a frame has none */
const signedOutHooks = new Set<() => void>();
const fireSignedOut = () => signedOutHooks.forEach(fn => { try { fn() } catch { /* the others still run */ } });
/** `fn` runs when another page of this browser met a 401 of its own session (the shell then reads its own session) */
export function onSignedOut(fn: () => void): () => void { signedOutHooks.add(fn); return () => { signedOutHooks.delete(fn) } }
export const SIGNED_OUT = 'signed-out';
function saySignedOut() {
  post({ type:SIGNED_OUT });
  // the shell's frames also tell their parent directly (a browser without BroadcastChannel); same origin only
  try { if (typeof window !== 'undefined' && window.parent && window.parent !== window) window.parent.postMessage({ type:'edge-session', event:SIGNED_OUT }, location.origin) } catch { /* no parent */ }
}
let role: 'app' | 'shell' = 'app';
let parentListening = false;
/** the shell says so at load: a page ('app', the default) reloads on 'cleared'; the shell keeps its own sign-in flow
    and hears a frame's ended session (onSignedOut) */
export function setRole(r: 'app' | 'shell') {
  role = r; listen();
  if (r === 'shell' && !parentListening && typeof addEventListener === 'function') {
    parentListening = true;
    addEventListener('message', ((e: MessageEvent) => {
      try { if (e.origin !== location.origin || e.data?.type !== 'edge-session' || e.data?.event !== SIGNED_OUT) return } catch { return }
      fireSignedOut();
    }) as EventListener, PAGE_LONG);
  }
}
/** reloads an app page (its in-memory state and singletons must not outlive its account); nothing outside a browser */
export function reloadPage() {
  try { if (role === 'app' && typeof location !== 'undefined' && typeof location.reload === 'function') location.reload() } catch { /* not a page */ }
}
let entitlements: string | null = null;
let listening = false;
function listen() {
  if (listening) return; listening = true;
  try {
    if (typeof BroadcastChannel === 'undefined') return;
    const c = new BroadcastChannel(CHANNEL);
    c.onmessage = (ev: MessageEvent) => {
      if (ev?.data?.from === PAGE_ID) return;
      const t = ev?.data?.type;
      if (t === 'entitlements' || t === 'cleared') clients.forEach(fn => fn());
      if (t === 'entitlements') fireVersion(typeof ev?.data?.version === 'string' ? ev.data.version : null);
      if (t === SIGNED_OUT) fireSignedOut();
      // another tab signed out or another account signed in: nothing of this page's account may survive in memory
      if (t === 'cleared') {
        // sessionStorage is per tab: the page that signed out (or saw another account) cleared only its own (C4)
        clearArea('session', !!ev?.data?.signOut);
        clearedHooks.forEach(fn => { try { fn() } catch { /* the others still run */ } });
        if (role === 'app') { fireResets(); reloadPage() }
      }
    };
    (c as unknown as { unref?: () => void }).unref?.();       // Node (tests): the channel never keeps the process alive
  } catch { /* not offered */ }
}
/* the X-Edge-Entitlements version (section 12): a new value makes every page read the session again */
function noteVersion(res: Response) {
  let v: string | null = null;
  try { v = res.headers?.get?.(ENTITLEMENTS_HEADER) ?? null } catch { v = null }
  noteVersionValue(v);
}
function noteVersionValue(v: string | null) {
  if (!v || v === entitlements) return;
  const first = entitlements === null; entitlements = v;
  if (!first) { clients.forEach(fn => fn()); post({ type:'entitlements', version:v }); fireVersion(v) }
}

const WRITE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** one session per page (`fetchImpl`: a test passes its own fetch). `session()` reads /api/v1/auth/session once and
    keeps it; `send()` is fetch with the session's rules (CSRF on writes, one repeat on CSRF_INVALID). */
export function sessionClient(fetchImpl?: typeof fetch) {
  const f: typeof fetch = fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  let p: Promise<EdgeSessionInfo> | null = null, now: EdgeSessionInfo | null = null;
  /* the login of this page's first session read: the account the page's memory belongs to. It never changes; a later
     read of another login is refused (C1 M1, C2 #2). Phase 1: switch to the session answer's stable owner key. */
  let identity = '';
  /* Phase 2: catalog(kind) answers, in memory only (never browser storage), stamped with the X-Edge-Entitlements version
     and the page identity they were read under. Dropped with the session (a new version, a 'cleared' broadcast, a 401:
     invalidate below), when this page clears the user state, and on onReset (another account). */
  const catalogs = new Map<string, { stamp: string; answer: Promise<CatalogAnswer> }>();
  let catalogGen = 0;
  const dropCatalogs = () => { catalogs.clear(); catalogGen++ };
  const catalogStamp = () => `${entitlements ?? ''}\n${identity}`;
  const invalidate = () => { p = null; now = null; dropCatalogs() };
  clients.add(invalidate); listen();
  resets.add(dropCatalogs); memoryClears.add(dropCatalogs);
  /* track guest: whether this page may run as a visitor without an account (allowGuest), and the guest plan's answer of
     GET /api/v1/auth/guest, or null (guests off on this site, no readable client address, or a session after all) */
  let guests = false;
  async function guestRead(): Promise<EdgeSessionInfo | null> {
    let res: Response;
    try { res = await f(GUEST_URL, { credentials:'same-origin' }) } catch { return null }
    const d: any = await res.json().catch(() => null);
    if (!res.ok || d?.visitor !== true) return null;
    noteVersion(res);
    return { login:'', ownerKey:null, csrf:'', access:d?.access ?? null, raw:d, guest:true };
  }
  /** the visitor's answer (guestRead's, or the shell's: fromShell) taken as this page's session */
  function asVisitor(visitor: EdgeSessionInfo): EdgeSessionInfo {
    // an account whose session ended on this page: the page's memory is that account's, so it reloads as a visitor
    if (identity && identity !== GUEST_IDENTITY) { fireResets(); reloadPage() }
    // the visitor is an identity of this browser of its own (3c check C3-6): the state of the account last signed in
    // here (its mark) goes before the visitor reads or writes any of it, and the visitor's mark is written, so the
    // next account's sign-in sees a change of identity and clears the visitor's keys (noteIdentity), never adopts them
    const was = lastLogin();
    if (was && was !== GUEST_IDENTITY) void clearUserState({ keepStampsOf:was });   // its stamped copies stay for it
    try { areaOf('local')?.setItem(LAST_LOGIN_KEY, GUEST_IDENTITY) } catch { /* storage off: nothing is kept either */ }
    if (!identity) identity = GUEST_IDENTITY;
    now = visitor;
    return visitor;
  }
  /* ERRORS M821 B (the user's go 2026-12-17: "jalankan ini"): a page in EDGE's frame takes the answer the shell already
     holds instead of reading the session again. The shell starts a page's frame only once its own session read answered
     (PAGE_LOAD_ARCHITECTURE.md step 3), so that answer is there: an account's (window.Edge.auth, with its token), or, where
     nobody is signed in and this page allows visitors, the visitor's (window.Edge.visitorAccess, GET /api/v1/auth/guest).
     The checks of identity run on it as on a read of this page's own (accept, asVisitor). Not in the shell's frame (a page
     opened alone, a chart frame of the Terminal: its opener is the Terminal page, which adopt serves), another origin,
     nothing held, or any failure but a refusal of the account: the page reads its own, as before. Only the first read
     (session below): every later read asks the server. */
  async function fromShell(): Promise<EdgeSessionInfo | null> {
    let shell: any;
    try {
      const w: any = (globalThis as any).window;
      if (!w || !w.parent || w.parent === w || w.parent.location.origin !== w.location.origin) return null;
      shell = w.parent.Edge;
      if (!shell || typeof shell !== 'object') return null;
    } catch { return null }                                  // another origin: reading its location throws
    try {
      const a = shell.auth;
      if (a && typeof a === 'object' && typeof a.csrf_token === 'string' && a.csrf_token) {
        noteVersionValue(typeof a.access?.version === 'string' ? a.access.version : null);
        return accept(a);
      }
      if (!guests || typeof shell.visitorAccess !== 'function') return null;
      const d: any = await shell.visitorAccess();
      if (!d || d.visitor !== true) return null;
      noteVersionValue(typeof d.access?.version === 'string' ? d.access.version : null);
      return asVisitor({ login:'', ownerKey:null, csrf:'', access:d.access ?? null, raw:d, guest:true });
    } catch (e) {
      if (e instanceof SessionError) throw e;                // another account than this page's: refused as a read is
      return null;
    }
  }
  /* only the page's first read takes the shell's answer: a read after it (a 401 ended the session, a new entitlements
     version, a CSRF refusal) asks the server, so a stale copy is never taken again */
  let shellTried = false;
  const session = (): Promise<EdgeSessionInfo> => p ||= (async () => {
    if (!shellTried) {
      shellTried = true;
      const held = await fromShell();
      if (held) return held;
    }
    let res: Response;
    try { res = await f(SESSION_URL, { credentials:'same-origin' }) }
    catch { throw new SessionError(null, 'EDGE could not be reached. Check the connection and try again.') }
    if (!res.ok) {
      const e = await errorOf(res);
      const visitor = res.status === 401 && guests ? await guestRead() : null;
      if (visitor) return asVisitor(visitor);
      if (res.status === 401) saySignedOut();
      throw new SessionError(e, accessText(e) || `EDGE answered ${res.status}.`);
    }
    noteVersion(res);
    return accept(await res.json().catch(() => ({})));
  })().catch(e => { p = null; throw e });
  /** a session answer's body (`d`, GET /api/v1/auth/session) taken as this page's session: the checks of identity run on
      it, whether this page read it or adopted its opener's (adopt below) */
  function accept(d: any): EdgeSessionInfo {
    const owner = d?.owner_key ?? d?.access?.owner_key;
    const s: EdgeSessionInfo = { login:String(d?.login || ''), ownerKey:typeof owner === 'string' && owner ? owner : null,
      csrf:String(d?.csrf_token || ''), access:d?.access ?? null, raw:d };
    const id = identityOf(s.login, s.ownerKey);
    // the same account, now named by its owner key (a deploy between two reads): the identity moves with it
    if (identity && id !== identity && s.ownerKey && identity === norm(s.login)) { migrateIdentity(identity, id); identity = id }
    if (identity === GUEST_IDENTITY) {
      // a visitor of this page signed in (another tab, the sign-in box): a visitor holds nothing of an account, so
      // nothing is cleared; the page reloads as the account (its own state, preferences and limits)
      fireResets();
      reloadPage();
      const e = readError(401, { error:{ code:'USER_CHANGED', message:'You signed in to EDGE. Reload the page to continue with your account.' } });
      throw new SessionError(e, e.message);
    }
    if (identity && id !== identity) {
      // another account signed in on this browser since the page opened: never act for it with this page's state
      fireResets();
      void clearUserState();
      reloadPage();
      const e = readError(401, { error:{ code:'USER_CHANGED', message:'Another EDGE account signed in on this browser. Reload the page to continue as that account.' } });
      throw new SessionError(e, e.message);
    }
    checkUser(s.login, s.ownerKey, { seed:d?.access?.seed === true });
    if (!identity) identity = id;
    now = s;
    return s;
  }

  /** fetch with the session: a write carries X-CSRF-Token; a 403 CSRF_INVALID (or the old "Invalid CSRF token")
      reads the session again and repeats the write once; a 401 forgets the session. Network failures and session
      read failures reject as they are (the caller words them); every other answer is returned as it is. */
  const changed = (message = 'Another EDGE account signed in on this browser. Reload the page to continue as that account.') =>
    new Response(JSON.stringify({ error:{ code:'USER_CHANGED', message, details:{} } }), { status:401, headers:{ 'Content-Type':'application/json' } });
  /* `expected`: the identity the write was asked for (the page's identity when send() was called). A write goes out only
     for it: an identity forgotten (the shell's 'cleared' handler) or changed while the write waited is a change of user,
     and a repeat is sent only when the session read again is that same identity (C2 Phase 1 #2). */
  async function send(url: string, init: RequestInit = {}, retried = false, expected: string = identity): Promise<Response> {
    const method = String(init.method || 'GET').toUpperCase();
    const write = WRITE.has(method);
    const headers: Record<string, string> = { ...(init.headers as Record<string, string> || {}) };
    if (write) {
      if (retried && !expected) return changed();
      try { headers['X-CSRF-Token'] = (await session()).csrf }
      catch (e) {
        // another account's session: the write is never sent; the page gets a 401 USER_CHANGED (sign in / reload)
        if (e instanceof SessionError && e.error?.code === 'USER_CHANGED') return changed(e.message);
        throw e;
      }
      if (!retried && !expected) expected = identity;                       // the page's first read: the write is this identity's
      if (expected && identity !== expected) return changed();
    }
    // UD601: a read the EDGE shell sent already for this opening (`ahead`, shared/opening-ask.ts); none, or refused: asked here
    if (method !== 'GET') client.ahead?.wrote?.(url);        // UD647: what the shell asked before this write is not this page's answer
    const ahead = method === 'GET' && !retried ? client.ahead : null, sent = ahead?.take(url, init.signal) ?? null;
    let res: Response;
    try { res = (sent && await sent) || await f(url, { credentials:'same-origin', ...init, method, headers }) }
    finally { ahead?.done?.(url) }                           // UD647: the page's opening counts its reads on their way
    noteVersion(res);
    if (!res.ok && method === 'GET') client.ahead?.refused(url);
    // a 401 of the page's own account (its session expired) keeps pending writes: they are stamped with the page's
    // identity and join that account again; only another login, USER_CHANGED or 'cleared' drops them
    if (res.status === 401) { invalidate(); saySignedOut() }
    if (res.status === 403 && write && !retried) {
      const e = await errorOf(res.clone());
      // the repeat goes out only when the session read again is the page's own account (session() refuses another)
      if (e.kind === 'csrf') { invalidate(); return send(url, init, true, expected) }
    }
    return res;
  }

  /* ---- Phase 2: what the account holds (contract 8a; the server decides, these only mirror it for the page) ---- */

  /** the last session answer's `access` object, or null (no session read yet, or read again after a change) */
  function access(): EdgeAccess | null {
    const a: any = now?.access;
    if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
    return { ...a, capabilities:Array.isArray(a.capabilities) ? a.capabilities.filter((c: unknown) => typeof c === 'string') : [],
      limits:a.limits && typeof a.limits === 'object' && !Array.isArray(a.limits) ? a.limits : {} };
  }
  /** the server's p.can(key) for flags: `*` holds every key; a flag key is held when the session answer lists it. An item
      key `<family>:<id>` is false unless `*` is held (use catalog(kind)); a limit or list key is read with limit() */
  function can(key: string): boolean {
    const caps = access()?.capabilities ?? [];
    if (caps.includes('*')) return true;
    return !!key && !isItemKey(key) && caps.includes(key);
  }
  /** the server's p.limit(key): a number (a limit) or a list of strings; undefined when absent, which means no limit */
  function limit(key: string): number | string[] | undefined {
    const v = access()?.limits?.[key];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (Array.isArray(v)) return v.filter(x => typeof x === 'string');
    return undefined;
  }
  /** GET /api/v1/catalog/{kind}: {kind, entries:[{id, stage}]}, the items of that kind the account holds. Kept in memory
      per X-Edge-Entitlements version and page identity. A refusal (404 NOT_FOUND for an unknown kind, 401) rejects with
      a SessionError carrying the EdgeError; EDGE out of reach rejects with a SessionError whose error is null. A
      refusal is never kept. The page's first session read comes first (the identity the answers belong to). */
  function catalog(kind: string): Promise<CatalogAnswer> {
    return identity ? catalogOf(kind) : session().then(() => catalogOf(kind));
  }
  function catalogOf(kind: string): Promise<CatalogAnswer> {
    const hit = catalogs.get(kind);
    if (hit && hit.stamp === catalogStamp()) return hit.answer;
    const gen = catalogGen;
    const entry = { stamp:catalogStamp(), answer:null as unknown as Promise<CatalogAnswer> };
    entry.answer = (async () => {
      let res: Response;
      try { res = await send(CATALOG_URL + encodeURIComponent(kind)) }
      catch { throw new SessionError(null, 'EDGE could not be reached. Check the connection and try again.') }
      if (!res.ok) { const e = await errorOf(res); throw new SessionError(e, accessText(e) || e.message || `EDGE answered ${res.status}.`) }
      const d: any = await res.json().catch(() => null);
      const entries = Array.isArray(d?.entries) ? d.entries.filter((x: any) => x && typeof x.id === 'string')
        .map((x: any) => Object.freeze({ id:x.id, stage:typeof x.stage === 'string' ? x.stage : 'lab' })) : [];
      // the answer carries the version it was decided under (a first version noted by this very answer included)
      if (gen === catalogGen && catalogs.get(kind) === entry) entry.stamp = catalogStamp();
      return Object.freeze({ kind:typeof d?.kind === 'string' ? d.kind : kind, entries:Object.freeze(entries) });
    })();
    entry.answer.catch(() => { if (catalogs.get(kind) === entry) catalogs.delete(kind) });
    catalogs.set(kind, entry);
    return entry.answer;
  }

  const client = { session, send, invalidate, access, can, limit, catalog, get current() { return now },
    /** UD601: a page whose opening reads the shell sends early sets this (the Terminal, shared/opening-ask.ts readAhead) */
    ahead:null as null | { take: (url: string, signal?: AbortSignal | null) => Promise<Response | null> | null; refused: (url: string) => void; done?: (url: string) => void; wrote?: (url: string) => void },
    /** track guest: this page may run as a visitor without an account (the Terminal); call before the first read */
    allowGuest() { guests = true },
    /** track guest: the session read is a visitor's (the guest plan's access), not an account's */
    get guest() { return !!now?.guest },
    /** the identity this page opened with ('' before its first session read): owner:<owner key>, else the login */
    get identity() { return identity },
    /** the shell only, on its own sign-out or sign-in: the next session read is a new identity, not a change of user */
    forget() { invalidate(); identity = '' },
    /** ERRORS M703 (the user's go 2026-12-14, item B): a page opened by a page of the same origin that already reads the
        session (chart 2-4 of the multi-chart Terminal, a frame of chart 1's page) takes its opener's answer instead of
        reading it again. `from` gives that answer's body and the entitlements version it carried, or null (a visitor: the
        page reads its own). The checks of identity run on it as on a read of this page's own; any failure but a refusal of
        the account falls back to this page's own read. Only before the first read. */
    adopt(from: () => Promise<{ raw: unknown; version: string | null } | null>) {
      if (p) return;
      shellTried = true;                                     // its opener's answer, not the shell's (fromShell)
      const mine: Promise<EdgeSessionInfo> = (async () => {
        const got = await from();
        if (!got || !got.raw || typeof got.raw !== 'object') throw new Error('no session to adopt');
        noteVersionValue(got.version);
        return accept(got.raw);
      })().catch(e => { if (p === mine) p = null; if (e instanceof SessionError) throw e; return session() });
      p = mine;
    },
    /** the entitlements version the last answer carried (a frame adopting this page's session takes it with it) */
    get version() { return entitlements } };
  return client;
}
export type SessionClient = ReturnType<typeof sessionClient>;

/** the page's one session (global fetch, read when called so a test's stub is used) */
export const edge: SessionClient = sessionClient();

/* ---- account preferences (contract 4b; the routes of apps/edge-bff/app/preferences.py) ------------------------------ */

/** the keys copied to the account (registry `sync`) */
export const SYNC_KEYS: readonly string[] = Object.freeze(STORAGE.filter(e => e.sync && e.match === 'exact' && e.area === 'local').map(e => e.key));
const MINE: ReadonlySet<string> = new Set(STORAGE.filter(e => e.mine).map(e => e.key));
const MERGE: ReadonlySet<string> = new Set(STORAGE.filter(e => e.merge).map(e => e.key));
export const PREFERENCES_URL = '/api/v1/preferences';
/** {key: version}: what the account held when this browser and it were last level (ERRORS M1096) */
const BASE_KEY = 'edge-prefs-base';
/* app/preferences.py LIMITS, replaced by the GET answer's `limits`: value_bytes is the JSON text as PostgreSQL keeps it */
const DEFAULT_VALUE_BYTES = 65536;
/* ERRORS M1120: a write that got no answer, or a server that could not take it now (429, 5xx), is sent again by itself: after this
   long, twice as long each time, at most RETRY_MAX_MS apart (or as long as the server's Retry-After says) */
const RETRY_MS = 5_000, RETRY_MAX_MS = 60_000;

interface PrefState { version: number | null; value: string | null }
/* a stored value is the text this browser keeps (localStorage holds text; the page writes it as a JSON string value); a
   value another client wrote as other JSON is kept as its JSON text */
const asText = (v: unknown): string | null => v == null ? null : typeof v === 'string' ? v : JSON.stringify(v);
const jsonBytes = (v: string) => { try { return new TextEncoder().encode(JSON.stringify(v)).length } catch { return v.length * 3 } };

/** Two versions of a list of items with an `id`, both made from `base` (the list both sides were last level with): what either side
    added or changed stays, what either side took away goes; an item both changed is this browser's. The order: this browser's own, then
    what it did not have. Null when one of them is no such list: then the server's value stands. */
export function mergeById(base: string | null, mine: string | null, theirs: string | null): string | null {
  const list = (t: string | null): Map<string, unknown> | null => { try { const v = t === null ? [] : JSON.parse(t); return Array.isArray(v) && v.every(x => x && typeof x === 'object' && typeof x.id === 'string') ? new Map(v.map(x => [x.id, x])) : null } catch { return null } };
  const b = list(base), m = list(mine), t = list(theirs); if (!b || !m || !t) return null;
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y), out: unknown[] = [];
  for (const [id, x] of m) if (t.has(id)) out.push(same(x, b.get(id)) ? t.get(id) : x); else if (!b.has(id) || !same(x, b.get(id))) out.push(x);
  for (const [id, x] of t) if (!m.has(id) && (!b.has(id) || !same(x, b.get(id)))) out.push(x);
  return JSON.stringify(out);
}

/** the account copy of the `sync` keys, run by the shell after its session read (`client`: the shell's session).
    The routes (app/preferences.py):
    - GET /api/v1/preferences -> {preferences: {key: {value, version, updated_at}}, limits};
    - PUT /api/v1/preferences/{key} {value, version|null} -> 201 created / 200 replaced {key, value, version, updated_at};
      a stale or missing version -> 409 PREFERENCE_CONFLICT, details.current {value, version} (null: no row any more);
      a limit -> 422 PREFERENCE_LIMIT, details.limit keys | value_bytes | total_bytes.
    load(): the server copy into this browser's storage (`answer`: the GET's answer the session answer carried, M651); with `uploadLocal` (the local state is this identity's) a local
    value with no server copy goes up once. note(key): a change, written a moment later (`delayMs`) with the version it
    was read with (null for a key the server does not hold); a 409 takes the server's value (a `mine` key, D11: this page's
    own latest value is written once more over the server's); a 422 PREFERENCE_LIMIT, or
    a 403 for a key of a tab the plan does not hold (the GET leaves those out; re-check R1-18), stops that key for this
    page (the page keeps working from its storage). Changes made in the pages' frames reach the shell as `storage`
    events. One write of a key at a time: a change made while one is on its way waits for its version. flush(): what waits is
    written now, and every write on its way has answered. A write without an answer, or answered 429 or 5xx, is sent again by
    itself (ERRORS M1120); it was dropped until the next change, so the last change of a session stayed on this browser only. leave(key): the page is closing, so a change of `key` still
    waiting goes out with a request that outlives the page. stop(): nothing more is written (sign-out, another account). */
export function preferences(client: { send: SessionClient['send'] }, opts: { delayMs?: number; retryMs?: number } = {}) {
  const delay = opts.delayMs ?? 1000, again0 = opts.retryMs ?? RETRY_MS;
  const failed = new Map<string, number>();                  // the tries of a key's write in a row that did not get through
  const state = new Map<string, PrefState>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const running = new Map<string, Promise<void>>();
  // keys over a limit (422 PREFERENCE_LIMIT) or of a tab the plan does not hold (403 CAPABILITY_REQUIRED or
  // PLAN_EXPIRED, re-check R1-18): not sent again by this page
  const refused = new Set<string>();
  let on = false, listening = false, valueBytes = DEFAULT_VALUE_BYTES;
  let life = 0;                                              // counts the stops: an answer of an ended account is dropped
  const local = () => areaOf('local');
  const onStorage = (e: StorageEvent) => {
    if (!on || !e.key || e.newValue === null || !SYNC_KEYS.includes(e.key) || MINE.has(e.key)) return;     // a removal is a clean-up, never sent
    try { if (e.storageArea && e.storageArea !== local()) return } catch { /* no storage */ }
    note(e.key);
  };
  const keep = (key: string, value: string | null) => {
    try { if (value === null) local()?.removeItem(key); else if (local()?.getItem(key) !== value) local()?.setItem(key, value) } catch { /* storage off */ }
  };
  /* ERRORS M1096: a page that ends within `delay` of a change never sends it, and the next opening wrote the account's older
     copy over it. The version this browser was last level with says who is ahead: the account still on it, a different local
     value is this browser's own, unsent change. */
  const bases = (): Record<string, number> => { try { const v = JSON.parse(local()?.getItem(BASE_KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {} } catch { return {} } };
  const level = (now: Record<string, number | null>) => {
    const all = bases(); let changed = false;
    for (const [k, v] of Object.entries(now)) if (v === null ? k in all : all[k] !== v) { changed = true; if (v === null) delete all[k]; else all[k] = v }
    if (changed) keep(BASE_KEY, JSON.stringify(all));
  };
  async function put(key: string, again = true, leaving = false): Promise<void> {
    if (!on || refused.has(key)) return;
    let value: string | null = null;
    try { value = local()?.getItem(key) ?? null } catch { value = null }
    const was = state.get(key);
    if (value === null || value === (was?.value ?? null)) return;
    if (jsonBytes(value) > valueBytes) { refused.add(key); return }          // the server would refuse it (value_bytes)
    const mine = life;
    let res: Response;
    try {
      res = await client.send(`${PREFERENCES_URL}/${encodeURIComponent(key)}`, { method:'PUT', headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ value, version:was?.version ?? null }), ...(leaving ? { keepalive:true } : {}) });
    } catch (e) { if (!(e instanceof SessionError && e.error?.kind === 'signin')) later(key, mine, leaving); return }   // no answer: again in a moment; signed out: nobody's
    if (res.status === 429 || res.status >= 500) { later(key, mine, leaving, Number(res.headers.get('Retry-After')) * 1000); return }
    failed.delete(key);
    let body: any = null;
    try { body = await res.json() } catch { body = null }
    if (!on || mine !== life) return;
    if (res.status === 200 || res.status === 201) { const version = typeof body?.version === 'number' ? body.version : null; state.set(key, { value, version }); level({ [key]:version }); return }
    const error = body?.error;
    if (res.status === 409 && error?.code === 'PREFERENCE_CONFLICT') {
      const current = error.details?.current;
      if (current && typeof current.version === 'number') {
        // another device wrote it first: its value wins here too; a `mine` key keeps this page's (once more, never a loop)
        const server = asText(current.value);
        state.set(key, { value:server, version:current.version }); level({ [key]:current.version });
        /* the value moved on while this one was on its way (another tab of this browser sent it first): the newer one goes */
        let now: string | null = null; try { now = local()?.getItem(key) ?? null } catch { /* storage off */ }
        // a list of items: both sides' stay, with what this browser holds by now
        const both = MERGE.has(key) ? mergeById(was?.value ?? null, now, server) : null;
        if (both !== null) { keep(key, both); if (again) await put(key, false); else note(key) }
        else if (!MINE.has(key) && now !== null && now !== value) note(key);
        else if (!MINE.has(key)) keep(key, server);
        else if (again) await put(key, false);
      } else if (again) {
        state.delete(key);                                                   // the row is gone: written again as new
        await put(key, false);
      }
      return;
    }
    if (res.status === 422 && error?.code === 'PREFERENCE_LIMIT') refused.add(key);
    else if (res.status === 403 && isAccessRefusal(readError(res.status, body))) refused.add(key);
  }
  /** a write that did not get through goes out again; a change made meanwhile takes its place (note) */
  function later(key: string, mine: number, leaving: boolean, wait = 0) {
    if (!on || mine !== life || leaving || timers.has(key)) return;
    const n = failed.get(key) ?? 0; failed.set(key, n + 1);
    timers.set(key, setTimeout(() => { void write(key) }, Math.max(wait || 0, Math.min(RETRY_MAX_MS, again0 * 2 ** n))));
  }
  /** the write of a key now, after the one on its way (whose answer gives the version this one needs) */
  function write(key: string): Promise<void> {
    const t = timers.get(key); if (t) clearTimeout(t);
    timers.delete(key);
    const before = running.get(key), mine = (before ? before.then(() => put(key)) : put(key)).finally(() => { if (running.get(key) === mine) running.delete(key) });
    running.set(key, mine);
    return mine;
  }
  function note(key: string) {
    if (!on || !SYNC_KEYS.includes(key) || refused.has(key)) return;
    const t = timers.get(key); if (t) clearTimeout(t);
    timers.set(key, setTimeout(() => { void write(key) }, delay));
  }
  async function load(o: { uploadLocal?: boolean, answer?: unknown } = {}): Promise<boolean> {
    // ERRORS M651 (UD196 B): the session answer carries the GET's answer (`answer`, same shape), so the shell reads it
    // without a second round trip; without it (an older server, a failed read there) the GET is asked as before
    let body: any = o.answer && typeof o.answer === 'object' ? o.answer : null;
    if (!body) {
      let res: Response;
      try { res = await client.send(PREFERENCES_URL) } catch { return false }
      if (!res.ok) { try { await res.text() } catch { /* gone */ } return false }   // 404: the route is not there (older server)
      try { body = await res.json() } catch { return false }
    }
    const items = body?.preferences;
    if (!items || typeof items !== 'object' || Array.isArray(items)) return false;
    if (typeof body.limits?.value_bytes === 'number') valueBytes = body.limits.value_bytes;
    state.clear(); refused.clear(); on = true;
    const base = bases(), now: Record<string, number> = {};
    for (const [key, item] of Object.entries(items) as [string, any][]) {
      if (!SYNC_KEYS.includes(key) || !item || typeof item.version !== 'number') continue;
      const value = asText(item.value);
      state.set(key, { value, version:item.version });
      let here: string | null = null; try { here = local()?.getItem(key) ?? null } catch { /* storage off */ }
      if (o.uploadLocal && here !== null && here !== value && base[key] === item.version) note(key);     // this browser's unsent change
      else keep(key, value);
      now[key] = item.version;
    }
    level(now);
    if (o.uploadLocal) for (const key of SYNC_KEYS) {
      let v: string | null = null;
      try { v = local()?.getItem(key) ?? null } catch { v = null }
      if (v !== null && !state.has(key)) await write(key);                   // once: the server holds it from now on
    }
    if (!listening && typeof addEventListener === 'function') { listening = true; addEventListener('storage', onStorage as EventListener, PAGE_LONG) }
    return true;
  }
  function stop() { on = false; life++; running.clear(); timers.forEach(t => clearTimeout(t)); timers.clear(); failed.clear(); state.clear() }
  async function flush() { await Promise.all([...timers.keys()].map(k => write(k))); await Promise.all(running.values()) }
  function leave(key: string) { const t = timers.get(key); if (!t) return; clearTimeout(t); timers.delete(key); void put(key, false, true) }
  return { load, note, stop, flush, leave, get active() { return on }, state, refused };
}
/** the shell's account preferences (on the page's session) */
export const prefs = preferences(edge);
