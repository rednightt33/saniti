# The EDGE alert worker (apps/alert-worker/README.md; EXEC-TERMINAL-ALERTS A5): Node 22 with type stripping, no npm
# dependency. Build context: the repository root, e.g.
#   docker build -f apps/alert-worker/Dockerfile -t alert-worker .
# The image keeps the repository layout under /app: the worker imports the shared condition grammar (the Screener core
# on the Backtest core), the Terminal's calculation module and registries, the backtest worker's terminal-api client and
# grammar reading (grammar.ts and the point-in-time Flow versions it reads), and the shared drawing geometry by relative
# path; only what the server loads is copied (tests/image-imports.test.ts walks it, ERRORS M405).
FROM node:22-slim

ENV NODE_ENV=production
# glibc keeps a memory arena per thread (8 per CPU), each holding freed pages back; two arenas keep the process's
# resident memory nearer what it holds (the load test of 2026-12-18: 30 MB less at 10,000 alerts, the same time), and
# Railway bills the resident memory
ENV MALLOC_ARENA_MAX=2
WORKDIR /app
COPY apps/alert-worker/package.json ./apps/alert-worker/package.json
COPY apps/alert-worker/src ./apps/alert-worker/src
COPY apps/edge-bff/screener/src/core ./apps/edge-bff/screener/src/core
COPY apps/edge-bff/screener/scripts/build-screener-registry.mjs ./apps/edge-bff/screener/scripts/build-screener-registry.mjs
COPY apps/edge-bff/backtest/src/core ./apps/edge-bff/backtest/src/core
COPY apps/edge-bff/terminal/src/calc ./apps/edge-bff/terminal/src/calc
COPY apps/edge-bff/terminal/src/lab ./apps/edge-bff/terminal/src/lab
COPY apps/edge-bff/chartpatterns/src ./apps/edge-bff/chartpatterns/src
COPY apps/edge-bff/terminal/src/data/indRegistry.json ./apps/edge-bff/terminal/src/data/indRegistry.json
COPY apps/edge-bff/terminal/src/data/flowRegistry.json ./apps/edge-bff/terminal/src/data/flowRegistry.json
COPY apps/edge-bff/shared/alert-output-kinds.json ./apps/edge-bff/shared/alert-output-kinds.json
# the weekly and monthly candles: the Terminal's own rule (aggregateRows)
COPY apps/edge-bff/terminal/src/data/timeframe.ts ./apps/edge-bff/terminal/src/data/timeframe.ts
# its bar key (barKey) is read from the shared price-file reader since EXEC-CHART-PATTERNS CP70 B (ERRORS M922)
COPY apps/edge-bff/shared/price-rows.ts ./apps/edge-bff/shared/price-rows.ts
COPY apps/edge-bff/shared/broker-entries.ts ./apps/edge-bff/shared/broker-entries.ts
COPY apps/edge-bff/shared/alert-geometry.ts ./apps/edge-bff/shared/alert-geometry.ts
# the coins (EXEC-COIN-ALERTS): the asset door's readers, the contract's rows and the formulas of the futures indicators
COPY apps/edge-bff/shared/instruments.ts ./apps/edge-bff/shared/instruments.ts
COPY apps/edge-bff/shared/instrument-code.ts ./apps/edge-bff/shared/instrument-code.ts
COPY apps/edge-bff/terminal/src/data/derivativeRows.ts apps/edge-bff/terminal/src/data/flowViews.ts apps/edge-bff/terminal/src/data/typeChoice.ts ./apps/edge-bff/terminal/src/data/
COPY apps/edge-bff/terminal/src/app/lab/deriv ./apps/edge-bff/terminal/src/app/lab/deriv
COPY apps/edge-bff/terminal/src/app/lab/shares ./apps/edge-bff/terminal/src/app/lab/shares
COPY apps/asset-indicator-worker/src ./apps/asset-indicator-worker/src
COPY apps/backtest-worker/package.json ./apps/backtest-worker/package.json
COPY apps/backtest-worker/src ./apps/backtest-worker/src
COPY apps/backtest-worker/loader ./apps/backtest-worker/loader
COPY apps/backtest-worker/scripts/build-registry.mjs ./apps/backtest-worker/scripts/build-registry.mjs

WORKDIR /app/apps/alert-worker
# the base image's unprivileged user
USER node
EXPOSE 8080
# loader/register.mjs: the Terminal's sources resolve under Node as under Vite (ERRORS M249)
# the two limits make the runtime collect before it asks for more: with 120 alerts on 12 coins it held 544 MB without them and 300 with (EXEC-COIN-ALERTS); 10,000 alerts of stocks hold 251 MB
CMD ["node", "--max-old-space-size=512", "--max-semi-space-size=8", "--experimental-strip-types", "--no-warnings=ExperimentalWarning", "--import", "../backtest-worker/loader/register.mjs", "src/server.ts"]
