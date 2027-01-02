# The EDGE asset indicator worker (apps/asset-indicator-worker/README.md; EXEC-AI-TRADER stage 1): Node 22 with type stripping, no npm dependency.
# Build context: the repository root, e.g.
#   docker build -f apps/asset-indicator-worker/Dockerfile -t asset-indicator-worker .
# The image keeps the repository layout under /app: the worker imports the Terminal's formulas, registries and contract rules, the shared file checks, the backtest
# worker's address rule and loader and the alert worker's Redis client by relative path. Only what the server loads is copied (tests/image-imports.test.ts walks it, ERRORS M405).
FROM node:22-slim

ENV NODE_ENV=production
# two memory arenas instead of eight per CPU: Railway bills the resident memory (as apps/alert-worker)
ENV MALLOC_ARENA_MAX=2
WORKDIR /app
COPY apps/asset-indicator-worker/package.json ./apps/asset-indicator-worker/
COPY apps/asset-indicator-worker/src ./apps/asset-indicator-worker/src
COPY apps/edge-bff/terminal/src/calc ./apps/edge-bff/terminal/src/calc
COPY apps/edge-bff/terminal/src/lab ./apps/edge-bff/terminal/src/lab
COPY apps/edge-bff/chartpatterns/src ./apps/edge-bff/chartpatterns/src
COPY apps/edge-bff/terminal/src/data/indRegistry.json ./apps/edge-bff/terminal/src/data/indRegistry.json
COPY apps/edge-bff/terminal/src/data/unreadParams.ts apps/edge-bff/terminal/src/data/derivativeRows.ts apps/edge-bff/terminal/src/data/flowViews.ts ./apps/edge-bff/terminal/src/data/
COPY apps/edge-bff/terminal/src/app/lab/deriv/formulas.ts apps/edge-bff/terminal/src/app/lab/deriv/breakout.ts apps/edge-bff/terminal/src/app/lab/deriv/entries.ts apps/edge-bff/terminal/src/app/lab/deriv/exhaustion.ts apps/edge-bff/terminal/src/app/lab/deriv/held.ts apps/edge-bff/terminal/src/app/lab/deriv/inventory.ts apps/edge-bff/terminal/src/app/lab/deriv/registry.json ./apps/edge-bff/terminal/src/app/lab/deriv/
COPY apps/edge-bff/shared/price-rows.ts ./apps/edge-bff/shared/price-rows.ts
COPY apps/edge-bff/terminal/src/data/flowRegistry.json ./apps/edge-bff/terminal/src/data/flowRegistry.json
COPY apps/edge-bff/shared/broker-entries.ts ./apps/edge-bff/shared/broker-entries.ts
COPY apps/edge-bff/backtest/src/core ./apps/edge-bff/backtest/src/core
COPY apps/alert-worker/src/redis.ts apps/alert-worker/src/gate.ts ./apps/alert-worker/src/
COPY apps/alert-worker/package.json ./apps/alert-worker/package.json
COPY apps/backtest-worker/package.json ./apps/backtest-worker/package.json
COPY apps/backtest-worker/src/terminal.ts ./apps/backtest-worker/src/terminal.ts
COPY apps/backtest-worker/loader ./apps/backtest-worker/loader

WORKDIR /app/apps/asset-indicator-worker
USER node
EXPOSE 8080
# the heap is capped: README.md "What it costs"
CMD ["node", "--max-old-space-size=256", "--single-threaded-gc", "--experimental-strip-types", "--no-warnings=ExperimentalWarning", "--import", "../backtest-worker/loader/register.mjs", "src/server.ts"]
