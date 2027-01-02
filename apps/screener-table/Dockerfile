# The new Screener's service (apps/screener-table/README.md): Node 22 with type stripping. Build context: the repository root:
#   docker build -f apps/screener-table/Dockerfile -t screener-table .
# The image keeps the repository's layout under /app: the formulas, the current Screener's modules and the two workers'
# clients are imported by relative path, never copied into this service. One npm package: DuckDB, read by the job alone.
# scripts/tests/test_image_imports.py fails when a module the service, its job or its threads load is not copied here.
FROM node:22-slim

ENV NODE_ENV=production
# so many readings of the disk go on at once: it is a volume over a network, where each waits a millisecond or more (ERRORS M2077)
ENV UV_THREADPOOL_SIZE=16
# glibc keeps what the calculation's threads freed unless its arenas are few (apps/broker-pnl-worker/README.md "Measured")
ENV MALLOC_ARENA_MAX=2
# an array of 32 KB or more goes back to the system the moment it is let go: else that limit grows with use, and nine lists of net buying left 110 MB of empty room (measured 2026-12-30)
ENV MALLOC_MMAP_THRESHOLD_=32768 MALLOC_TRIM_THRESHOLD_=65536
WORKDIR /app
COPY apps/screener-table/package.json apps/screener-table/package-lock.json ./apps/screener-table/
RUN cd apps/screener-table && npm ci --omit=dev --no-audit --no-fund
COPY apps/screener-table/catalog.json apps/screener-table/topics.json apps/screener-table/terms.json ./apps/screener-table/
COPY apps/screener-table/src ./apps/screener-table/src
COPY apps/screener-worker/src ./apps/screener-worker/src
COPY apps/broker-pnl-worker/src/api.ts ./apps/broker-pnl-worker/src/api.ts
COPY apps/backtest-worker/src/terminal.ts ./apps/backtest-worker/src/terminal.ts
COPY apps/backtest-worker/loader ./apps/backtest-worker/loader
COPY apps/backtest-worker/scripts/build-registry.mjs ./apps/backtest-worker/scripts/build-registry.mjs
COPY apps/edge-bff/screener/src/core ./apps/edge-bff/screener/src/core
COPY apps/edge-bff/backtest/src/core ./apps/edge-bff/backtest/src/core
COPY apps/edge-bff/terminal/src/calc ./apps/edge-bff/terminal/src/calc
COPY apps/edge-bff/terminal/src/lab ./apps/edge-bff/terminal/src/lab
COPY apps/edge-bff/terminal/src/data/indRegistry.json ./apps/edge-bff/terminal/src/data/indRegistry.json
COPY apps/edge-bff/terminal/src/data/flowRegistry.json ./apps/edge-bff/terminal/src/data/flowRegistry.json
COPY apps/edge-bff/terminal/src/app/lab/deriv/registry.json apps/edge-bff/terminal/src/app/lab/deriv/alertOutputs.ts apps/edge-bff/terminal/src/app/lab/deriv/breakout.ts apps/edge-bff/terminal/src/app/lab/deriv/entries.ts apps/edge-bff/terminal/src/app/lab/deriv/exhaustion.ts apps/edge-bff/terminal/src/app/lab/deriv/formulas.ts apps/edge-bff/terminal/src/app/lab/deriv/held.ts apps/edge-bff/terminal/src/app/lab/deriv/inventory.ts ./apps/edge-bff/terminal/src/app/lab/deriv/
COPY apps/edge-bff/terminal/src/app/lab/shares/registry.json apps/edge-bff/terminal/src/app/lab/shares/absorption.ts apps/edge-bff/terminal/src/app/lab/shares/breakout.ts apps/edge-bff/terminal/src/app/lab/shares/exhaustion.ts apps/edge-bff/terminal/src/app/lab/shares/net.ts apps/edge-bff/terminal/src/app/lab/shares/state.ts apps/edge-bff/terminal/src/app/lab/shares/trapped.ts ./apps/edge-bff/terminal/src/app/lab/shares/
COPY apps/edge-bff/terminal/src/data/derivativeRows.ts apps/edge-bff/terminal/src/data/flowViews.ts ./apps/edge-bff/terminal/src/data/
COPY apps/asset-indicator-worker/src/contract.ts apps/asset-indicator-worker/src/means.ts ./apps/asset-indicator-worker/src/
COPY apps/edge-bff/chartpatterns/src ./apps/edge-bff/chartpatterns/src
COPY apps/edge-bff/screener2/src/keys.ts apps/edge-bff/screener2/src/line.ts apps/edge-bff/screener2/src/tf.ts ./apps/edge-bff/screener2/src/
COPY apps/edge-bff/ai_screener/src/measure-words.ts apps/edge-bff/ai_screener/src/names.ts apps/edge-bff/ai_screener/src/table-words.ts apps/edge-bff/ai_screener/src/without.ts ./apps/edge-bff/ai_screener/src/
COPY apps/edge-bff/shared/after-rule.ts apps/edge-bff/shared/alike.ts apps/edge-bff/shared/broker-entries.ts apps/edge-bff/shared/every-bar.ts apps/edge-bff/shared/flow-recap.ts apps/edge-bff/shared/in-order.ts apps/edge-bff/shared/measure.ts apps/edge-bff/shared/own-bar.ts apps/edge-bff/shared/price-basis.ts apps/edge-bff/shared/state-names.ts apps/edge-bff/shared/states.ts ./apps/edge-bff/shared/
COPY apps/edge-bff/broker_pnl/src/model.ts apps/edge-bff/broker_pnl/src/types.ts ./apps/edge-bff/broker_pnl/src/
COPY apps/edge-bff/leaderboard/src/model.ts apps/edge-bff/leaderboard/src/types.ts apps/edge-bff/leaderboard/src/fmt.ts ./apps/edge-bff/leaderboard/src/
COPY apps/edge-bff/sector/src/model.ts apps/edge-bff/sector/src/types.ts ./apps/edge-bff/sector/src/
COPY apps/edge-bff/pattern_scan/src/model.ts apps/edge-bff/pattern_scan/src/types.ts ./apps/edge-bff/pattern_scan/src/
COPY apps/edge-bff/shared/broker-picker.ts apps/edge-bff/shared/candle-pack.ts apps/edge-bff/shared/day-marks.ts apps/edge-bff/shared/chart-zoom.ts apps/edge-bff/shared/company-name.ts apps/edge-bff/shared/fmt.ts apps/edge-bff/shared/lower-tf.ts apps/edge-bff/shared/screen-columns.ts apps/edge-bff/shared/filter-start.ts apps/edge-bff/shared/screen-parts.ts apps/edge-bff/shared/table-sort.ts ./apps/edge-bff/shared/

WORKDIR /app/apps/screener-table
# root, unlike the other workers: the table is on a Railway volume, which is mounted as root's
EXPOSE 8080
# the server alone is kept small (README "Measured"); its job takes limits of its own (server.ts)
CMD ["node", "--max-old-space-size=160", "--max-semi-space-size=4", "--experimental-strip-types", "--no-warnings=ExperimentalWarning", "--import", "../backtest-worker/loader/register.mjs", "src/server.ts"]
