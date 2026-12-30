# EXEC-TERMINAL-API T5: the terminal page (terminal/, TypeScript + Vite) is built here and copied into static/terminal-app;
# the build output is not kept in git.
# EXEC-MU-ACCOUNTS Phase 0: every page imports the shared session module (shared/edge-session.ts), so each stage copies
# shared/ beside its own folder as in the repository.
FROM node:22-slim AS terminal
WORKDIR /build/terminal
COPY terminal/package.json terminal/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
# 3f (CONTRACT.md 8 "Lab code"): the page build filters the registries by release stage (shared/release-filter.mjs) and
# stops without the release file; it builds the public page and the admin's lab page (static/terminal-app-lab)
COPY catalog/releases.json /build/catalog/releases.json
# EXEC-CHART-PATTERNS F4: the lab module imports the chart pattern engine
COPY chartpatterns/src /build/chartpatterns/src
COPY chartpatterns/tsconfig.json /build/chartpatterns/tsconfig.json
COPY terminal/ ./
RUN npm run build

# EDGE backtest (CONTRACT.md section 10): the backtest page (backtest/, TypeScript + Vite) is built here into its dist/
# and copied into static/backtest-app; its shared core imports the Terminal's calculation module and indicator registry
# (terminal/src), so that source sits beside it as in the repository. The build output is not kept in git.
# EXEC-BACKTEST-REVAMP Stage D: the page's condition window and test cards read the Screener's catalog entries, forms and
# contract (screener/src), so that source sits beside it too (ERRORS M461: the 2026-11-16 build failed without it).
FROM node:22-slim AS backtest
WORKDIR /build/backtest
COPY backtest/package.json backtest/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY terminal/src /build/terminal/src
COPY screener/src /build/screener/src
# 3f round 2 (CRIT-4, ERRORS M525): each copied source folder with its tsconfig.json, which esbuild reads for the files
# under it (target ES2022: the class fields), so the page the image ships is the page CI builds and tests
COPY terminal/tsconfig.json /build/terminal/tsconfig.json
COPY screener/tsconfig.json /build/screener/tsconfig.json
COPY shared /build/shared
# 3f: the release file the page build filters by (shared/release-filter.mjs); dist/ is the public page, dist-lab/ the lab page
COPY catalog/releases.json /build/catalog/releases.json
# EXEC-CHART-PATTERNS F4: the lab module imports the chart pattern engine
COPY chartpatterns/src /build/chartpatterns/src
COPY chartpatterns/tsconfig.json /build/chartpatterns/tsconfig.json
COPY backtest/ ./
RUN npm run build

# EXEC-SCREENER (report FRONTEND INTEGRATION 9.1, 9.7): the screener page (screener/, TypeScript + Vite) is built here into
# its dist/ and copied into static/screener-app. Its build typechecks the screener core (screener/src/core) with the page;
# that core imports the Backtest core (backtest/src/core), which imports the Terminal's calculation module and indicator
# registry, and the page reuses Terminal and Backtest page helpers (the loading ring, the rack cache, the ticker search),
# so both sources sit beside it as in the repository. The page bundle carries no formula (its bundle test). The build
# output is not kept in git.
FROM node:22-slim AS screener
WORKDIR /build/screener
COPY screener/package.json screener/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY terminal/src /build/terminal/src
COPY backtest/src /build/backtest/src
# 3f round 2 (CRIT-4, ERRORS M525): each copied source folder with its tsconfig.json (the backtest stage's note)
COPY terminal/tsconfig.json /build/terminal/tsconfig.json
COPY backtest/tsconfig.json /build/backtest/tsconfig.json
COPY shared /build/shared
# 3f: the release file the page build filters the registries by (shared/release-filter.mjs, fail closed; checker B4)
COPY catalog/releases.json /build/catalog/releases.json
# EXEC-CHART-PATTERNS F4: the lab module imports the chart pattern engine
COPY chartpatterns/src /build/chartpatterns/src
COPY chartpatterns/tsconfig.json /build/chartpatterns/tsconfig.json
COPY screener/ ./
RUN npm run build

# EXEC-RADAR R7 (user go 2026-11-14): the Radar page (radar/, TypeScript + Vite, the R10 design) is built here into its
# dist/ and copied into static/radar-app. It shares no source with the other pages and carries no rule: every result is
# Feature 07's, relayed by /api/v1/radar (app/radar.py). The build output is not kept in git.
FROM node:22-slim AS radar
WORKDIR /build/radar
COPY radar/package.json radar/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
# 3f round 2: every page build applies the release filter (shared/release-filter.mjs), which stops without this file
COPY catalog/releases.json /build/catalog/releases.json
COPY radar/ ./
RUN npm run build

# EXEC-OVERVIEW O5 (user go 2026-11-15): the Market Overview page (overview/, TypeScript + Vite, the design
# market-overview-target-c-ihsg-flow.html) is built here into its dist/ and copied into static/overview-app. It shares no
# source with the other pages and computes no figure: every number is the publisher's (overview/*.json.gz), relayed by
# /api/v1/overview (app/overview.py). The build output is not kept in git.
FROM node:22-slim AS overview
WORKDIR /build/overview
COPY overview/package.json overview/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
# 3f round 2: every page build applies the release filter (shared/release-filter.mjs), which stops without this file
COPY catalog/releases.json /build/catalog/releases.json
COPY overview/ ./
RUN npm run build

# EXEC-SECTOR-ANALYSIS S3/S4 (the user's go 2026-11-26: "1A 2A 3 go"): the Sector Analysis page (sector/, TypeScript +
# Vite, the port of the user's final prototype; verification/sector_analysis/CONTRACT.md 5) is built here into its dist/
# and copied into static/sector-app, as the Overview's. Its figures are the publisher's family sector/ relayed by
# /api/v1/sector (app/sector.py); what depends on the user's choice it computes in the browser. The build output is not
# kept in git.
FROM node:22-slim AS sector
WORKDIR /build/sector
COPY sector/package.json sector/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
# 3f round 2: every page build applies the release filter (shared/release-filter.mjs), which stops without this file
COPY catalog/releases.json /build/catalog/releases.json
COPY sector/ ./
RUN npm run build

# EXEC-CORP-ACTION F5 (the user's go 2026-11-30, UD94): the Corporate Actions page (corp_actions/, TypeScript + Vite, the port
# of the user's prototype corp_action_frontend_ready.html) is built here into ../static/corp_actions-app (its vite.config.ts
# writes there, as the Terminal's) and copied into the image's static/corp_actions-app. Its figures are the publisher's
# file corp_actions/corp_actions-events (CORP_ACTION_FORMULAS.md) relayed by /api/v1/corp_actions (app/corp_actions.py);
# the page computes only what depends on today's date and the viewer's choices. The build output is not kept in git.
FROM node:22-slim AS corp_actions
WORKDIR /build/corp_actions
COPY corp_actions/package.json corp_actions/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
# 3f round 2: every page build applies the release filter (shared/release-filter.mjs), which stops without this file
COPY catalog/releases.json /build/catalog/releases.json
COPY corp_actions/ ./
RUN npm run build

# EXEC-BROKER-PNL P5 (the user's go 2026-12-05: "setuju UD126, go P0 sampai P6"): the Broker P&L page (broker_pnl/,
# TypeScript + Vite, the port of the user's prototype edge-broker-pnl-final.html, lightweight-charts 5.2.1 as the
# Terminal) is built here into ../static/broker_pnl-app (its vite.config.ts writes there, as the Corporate Actions page)
# and copied into the image's static/broker_pnl-app. Its figures are the publisher's files broker_pnl/ relayed by
# /api/v1/broker_pnl (app/broker_pnl.py); the page walks one stock's brokers itself for its stock window and Custom
# periods (CONTRACT.md section 4). The build output is not kept in git.
FROM node:22-slim AS broker_pnl
WORKDIR /build/broker_pnl
COPY broker_pnl/package.json broker_pnl/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
# 3f round 2: every page build applies the release filter (shared/release-filter.mjs), which stops without this file
COPY catalog/releases.json /build/catalog/releases.json
COPY broker_pnl/ ./
RUN npm run build

# EXEC-LEADERBOARD (the user's go 2026-12-07: "ok, sambil nunggu agen, mulai build Leaderboard"): the Leaderboard page
# (leaderboard/, TypeScript + Vite, the port of the user's prototype EDGE_Leaderboard_flow-participants-nego.html, hand-made
# SVG charts) is built here into ../static/leaderboard-app (its vite.config.ts writes there, as the Broker P&L page) and
# copied into the image's static/leaderboard-app. Its figures are the Overview files (/api/v1/overview), the publisher's
# leaderboard/ files and the worker's group and Custom answers (/api/v1/leaderboard, app/leaderboard.py); the beta only
# (principal.BETA_ONLY_PAGES). The build output is not kept in git.
FROM node:22-slim AS leaderboard
WORKDIR /build/leaderboard
COPY leaderboard/package.json leaderboard/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
# 3f round 2: every page build applies the release filter (shared/release-filter.mjs), which stops without this file
COPY catalog/releases.json /build/catalog/releases.json
COPY leaderboard/ ./
RUN npm run build

# EXEC-CHART-PATTERNS F3 (the user's go 2026-12-17: "Gas both."): the Pattern Scan page (pattern_scan/, TypeScript + Vite,
# mockup v8 locked by the user, hand-made SVG chart; it computes no pattern: the pattern-worker finds them and edge-bff
# relays them, /api/pattern-scan/v1) is built here into ../static/pattern_scan-app (its vite.config.ts writes there, as
# the Leaderboard page) and copied into the image's static/pattern_scan-app. The build output is not kept in git.
FROM node:22-slim AS pattern_scan
WORKDIR /build/pattern_scan
COPY pattern_scan/package.json pattern_scan/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
# 3f round 2: every page build applies the release filter (shared/release-filter.mjs), which stops without this file
COPY catalog/releases.json /build/catalog/releases.json
COPY pattern_scan/ ./
RUN npm run build

# EXEC-SCREENER-SIMPLE stage 3 (the user 2026-12-26: "Mulai sambungkan data"): the new Screener's page (screener2/, TypeScript + Vite; its
# figures come from the screener-table service through /api/screener2/v1) is built here into ../static/screener2-app. Not kept in git.
FROM node:22-slim AS screener2
WORKDIR /build/screener2
COPY screener2/package.json screener2/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
# 3f round 2: every page build applies the release filter (shared/release-filter.mjs), which stops without this file
COPY catalog/releases.json /build/catalog/releases.json
# the number formats it shares with the current Screener (they move to shared/ when that page goes: stage 5)
COPY screener/src/format.ts /build/screener/src/format.ts
# UD665: which indicators are EDGE's own, read as the page is built (screener2/vite.config.ts)
COPY terminal/src/data/indRegistry.json terminal/src/data/flowRegistry.json /build/terminal/src/data/
COPY screener2/ ./
RUN npm run build

# EXEC-SCREENER-SIMPLE UD929 (the user 2026-12-27: "Mulai bangun"): the AI Screener's page (ai_screener/, TypeScript + Vite; its answers come from the
# screener-table service through /api/ai-screener/v1) is built here into ../static/ai_screener-app. Not kept in git.
FROM node:22-slim AS ai_screener
WORKDIR /build/ai_screener
COPY ai_screener/package.json ai_screener/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
COPY catalog/releases.json /build/catalog/releases.json
# the glyphs, names and stages of a chart pattern are Pattern Scan's own
COPY pattern_scan/src/model.ts pattern_scan/src/types.ts /build/pattern_scan/src/
COPY static/model-logos /build/static/model-logos
# UD969: a screen saved from an answer is kept as the Screener keeps it (shared/saved-screens.ts reads the filter bar's start)
# and the line of 30 days of a column is drawn as the Screener draws it (UD1031)
COPY screener2/src/public.json screener2/src/line.ts screener2/src/keys.ts /build/screener2/src/
# UD1034: the days of a chart are read in the reader's browser by the formulas the service's table is made with (shared/every-bar.ts), a file of
# its own: the Screener's and the Backtest's cores, the Terminal's formulas and the chart pattern engine beside them, each with its tsconfig.json (ERRORS M525)
COPY screener/src /build/screener/src
COPY screener/tsconfig.json /build/screener/tsconfig.json
COPY backtest/src /build/backtest/src
COPY backtest/tsconfig.json /build/backtest/tsconfig.json
COPY terminal/src /build/terminal/src
COPY terminal/tsconfig.json /build/terminal/tsconfig.json
COPY chartpatterns/src /build/chartpatterns/src
COPY chartpatterns/tsconfig.json /build/chartpatterns/tsconfig.json
COPY ai_screener/ ./
RUN npm run build

# EXEC-STRATEGY-ENGINE S2 (the user 2026-12-27: "Go, pakai usulan Anda"): the Strategy Monitor's page (strategy_monitor/, TypeScript + Vite; its
# figures come from the strategy-worker through /api/strategy/v1) is built here into ../static/strategy_monitor-app. Not kept in git.
# EXEC-INDICATOR-BOARD stage 3: and the admin's lab page (static/strategy_monitor-app-lab), whose Indicators tab computes with the Terminal's formulas:
# their source and the chart pattern engine they import, each with its tsconfig.json (ERRORS M525)
FROM node:22-slim AS strategy_monitor
WORKDIR /build/strategy_monitor
COPY strategy_monitor/package.json strategy_monitor/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
COPY catalog/releases.json /build/catalog/releases.json
# laid out as Pattern Scan: its sheet, its panels' borders and its head row
COPY pattern_scan/src/styles /build/pattern_scan/src/styles
COPY pattern_scan/src/split.ts pattern_scan/src/headrow.ts /build/pattern_scan/src/
COPY terminal/src /build/terminal/src
COPY terminal/tsconfig.json /build/terminal/tsconfig.json
COPY chartpatterns/src /build/chartpatterns/src
COPY chartpatterns/tsconfig.json /build/chartpatterns/tsconfig.json
COPY strategy_monitor/ ./
RUN npm run build

# EXEC-WATCHLIST L5 (user go 2026-11-16): the Watchlist page (watchlist/, TypeScript + Vite, the approved light mockup
# watchlist_light_mockup.html) is built here into its dist/ and copied into static/watchlist-app. It shares no source with
# the other pages and computes no figure: every number is the publisher's (watchlist/watchlist-stocks.*.json.gz), relayed
# by /api/v1/watchlist (app/watchlist.py), which also keeps the account's lists. The build output is not kept in git.
FROM node:22-slim AS watchlist
WORKDIR /build/watchlist
COPY watchlist/package.json watchlist/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
# 3f round 2: every page build applies the release filter (shared/release-filter.mjs), which stops without this file
COPY catalog/releases.json /build/catalog/releases.json
COPY watchlist/ ./
RUN npm run build

# EXEC-TERMINAL-ALERTS A8 (the user 2026-12-17: "alert own page"): the Alerts page (alerts/, TypeScript + Vite, the
# approved ALERTS_PAGE_MOCKUP.html) is built here into its dist/ and copied into static/alerts-app. Its data is
# /api/v1/alerts (app/alerts.py); it reads the Terminal's indicator and Flow registries for the names of what an alert
# watches: the public build (dist/) released items only (the release filter); the lab build (dist-lab/, ERRORS M841) every
# item, for the admin on the beta (static/alerts-app-lab, app/main.py page_app).
FROM node:22-slim AS alerts
WORKDIR /build/alerts
COPY alerts/package.json alerts/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
COPY catalog/releases.json /build/catalog/releases.json
COPY terminal/src/data/indRegistry.json terminal/src/data/flowRegistry.json /build/terminal/src/data/
COPY alerts/ ./
RUN npm run build

# EXEC-MU-ACCOUNTS Phase 4 (the user, 2026-11-22: "1A, 2B, 3A"): the admin page of the beta (admin/, TypeScript + Vite)
# is built here into its dist/ and copied into static/admin-app; edge-bff serves its files to the beta's admin only
# (app/main.py page_app admin_only) and its data from /api/v1/admin/* (app/admin.py). The build output is not kept in git.
FROM node:22-slim AS admin
WORKDIR /build/admin
COPY admin/package.json admin/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /build/shared
# 3f round 2: every page build applies the release filter (shared/release-filter.mjs), which stops without this file
COPY catalog/releases.json /build/catalog/releases.json
COPY admin/ ./
RUN npm run build

FROM python:3.12-slim
# MALLOC_ARENA_MAX: as the other Python services; without it each thread that reads an answer keeps a heap of its own (ERRORS M1715)
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 MALLOC_ARENA_MAX=2
WORKDIR /app
COPY requirements.txt .
# Railway accepts cache mounts only; use the image's trusted CA roots for verified package downloads.
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
# EXEC-MU-ACCOUNTS Phase 2 (CONTRACT.md 8a): the release stage of every catalog item, read by app/releases.py at start
COPY catalog ./catalog
# EXEC-MU-ACCOUNTS re-check R1-35 (user 2026-11-19, "1a"): the Screener catalog, at its repository place beside app/, whose
# universe entries naming their row field are allowed to every principal (app/catalog.py shown_attributes, read at start)
COPY screener/src/core/screener-metrics.json ./screener/src/core/screener-metrics.json
# UD666: the public face of an indicator whose original is the admin's (app/served.py)
COPY screener/src/core/served.json ./screener/src/core/served.json
# the new Screener's starting filters, the page's own file (app/screener2_rights.py; its public faces are in catalog/)
COPY screener2/src/public.json ./screener2/src/public.json
COPY static ./static
COPY --from=terminal /build/static/terminal-app ./static/terminal-app
COPY --from=terminal /build/static/terminal-app-lab ./static/terminal-app-lab
COPY --from=backtest /build/backtest/dist ./static/backtest-app
COPY --from=backtest /build/backtest/dist-lab ./static/backtest-app-lab
COPY --from=screener /build/screener/dist ./static/screener-app
COPY --from=radar /build/radar/dist ./static/radar-app
COPY --from=overview /build/overview/dist ./static/overview-app
COPY --from=sector /build/sector/dist ./static/sector-app
COPY --from=corp_actions /build/static/corp_actions-app ./static/corp_actions-app
COPY --from=broker_pnl /build/static/broker_pnl-app ./static/broker_pnl-app
COPY --from=leaderboard /build/static/leaderboard-app ./static/leaderboard-app
COPY --from=pattern_scan /build/static/pattern_scan-app ./static/pattern_scan-app
COPY --from=screener2 /build/static/screener2-app ./static/screener2-app
COPY --from=ai_screener /build/static/ai_screener-app ./static/ai_screener-app
COPY --from=strategy_monitor /build/static/strategy_monitor-app ./static/strategy_monitor-app
COPY --from=strategy_monitor /build/static/strategy_monitor-app-lab ./static/strategy_monitor-app-lab
COPY --from=watchlist /build/watchlist/dist ./static/watchlist-app
COPY --from=alerts /build/alerts/dist ./static/alerts-app
COPY --from=alerts /build/alerts/dist-lab ./static/alerts-app-lab
COPY --from=admin /build/admin/dist ./static/admin-app
RUN useradd --uid 10001 --create-home edge && chmod -R a+rX /app/app /app/catalog /app/screener /app/screener2 /app/static
USER edge
CMD ["uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8080", "--workers", "1", "--no-access-log", "--no-proxy-headers"]
