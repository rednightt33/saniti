# The EDGE broker-pnl-worker (apps/broker-pnl-worker/README.md): Node 22 with type stripping, no npm dependency.
# Build context: the repository root (as apps/screener-worker), e.g.
#   docker build -f apps/broker-pnl-worker/Dockerfile -t broker-pnl-worker .
# The image keeps the repository layout under /app: the worker imports by relative path the page's walk
# (apps/edge-bff/broker_pnl/src/model.ts and the three shared modules it reads, UD162 added broker-picker.ts: the broker
# classes), the backtest core and the Terminal's
# indicator module that terminal.ts and broker.ts import, the backtest worker's terminal-api client
# (apps/backtest-worker/src/terminal.ts: TerminalClient, the disk cache, fileOriginOf) and from the screener-worker the
# broker day decoder (src/broker.ts decodeBrokerDay) and the log module. Only what the server reads is copied: never the
# tests, the page's other files, node_modules or any key.
FROM node:22-slim

ENV NODE_ENV=production
# README "Measured": glibc keeps the memory the file-reading threads freed unless its mmap and trim thresholds are fixed
# (a dev-sized load: 641 MB RSS at ready without them, 477 MB with them); two arenas for the main thread and its threads
ENV MALLOC_ARENA_MAX=2 MALLOC_MMAP_THRESHOLD_=65536 MALLOC_TRIM_THRESHOLD_=131072
WORKDIR /app
COPY apps/broker-pnl-worker/package.json ./apps/broker-pnl-worker/package.json
COPY apps/broker-pnl-worker/src ./apps/broker-pnl-worker/src
COPY apps/edge-bff/broker_pnl/src/model.ts ./apps/edge-bff/broker_pnl/src/model.ts
COPY apps/edge-bff/broker_pnl/src/types.ts ./apps/edge-bff/broker_pnl/src/types.ts
COPY apps/edge-bff/shared/fmt.ts ./apps/edge-bff/shared/fmt.ts
COPY apps/edge-bff/shared/company-name.ts ./apps/edge-bff/shared/company-name.ts
COPY apps/edge-bff/shared/chart-zoom.ts ./apps/edge-bff/shared/chart-zoom.ts
COPY apps/edge-bff/shared/broker-picker.ts ./apps/edge-bff/shared/broker-picker.ts
COPY apps/edge-bff/backtest/src/core ./apps/edge-bff/backtest/src/core
COPY apps/edge-bff/terminal/src/calc ./apps/edge-bff/terminal/src/calc
COPY apps/backtest-worker/src/terminal.ts ./apps/backtest-worker/src/terminal.ts
COPY apps/screener-worker/src/broker.ts ./apps/screener-worker/src/broker.ts
COPY apps/screener-worker/src/log.ts ./apps/screener-worker/src/log.ts

WORKDIR /app/apps/broker-pnl-worker
# the base image's unprivileged user; BROKER_PNL_CACHE_DIR, when set, must be writable by it (uid 1000)
USER node
EXPOSE 8080
# the main heap holds the answers being written and the caches' objects; the days and the snapshot are typed arrays
# outside it (README "Measured")
CMD ["node", "--experimental-strip-types", "--no-warnings=ExperimentalWarning", "--max-old-space-size=512", "src/server.ts"]
