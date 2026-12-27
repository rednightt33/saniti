# The EDGE pattern worker (apps/pattern-worker/README.md; EXEC-CHART-PATTERNS CP55 B): Node 22 with type stripping, no npm
# dependency. Build context: the repository root, e.g.
#   docker build -f apps/pattern-worker/Dockerfile -t pattern-worker .
# The image keeps the repository layout under /app: the worker imports the chart pattern engine, the screener-worker's
# modules it loads the publication with (refresh, snapshot, intraday frames, pool), the cores those import and the
# backtest worker's terminal-api client by relative path, and its engine version (src/version.ts) hashes those files by
# their path from the repository root, so the same files give the same version in the repository and in the image. Every
# folder src/version.ts hashes is copied whole; tests/image-imports.test.ts walks the start command's imports against
# these COPY lines (ERRORS M405). Never copied: tests, node_modules, the pages, any key.
FROM node:22-slim

ENV NODE_ENV=production
WORKDIR /app
COPY apps/pattern-worker/package.json ./apps/pattern-worker/package.json
COPY apps/pattern-worker/src ./apps/pattern-worker/src
COPY apps/edge-bff/chartpatterns/src ./apps/edge-bff/chartpatterns/src
COPY apps/screener-worker/package.json ./apps/screener-worker/package.json
COPY apps/screener-worker/src ./apps/screener-worker/src
COPY apps/edge-bff/screener/src/core ./apps/edge-bff/screener/src/core
COPY apps/edge-bff/backtest/src/core ./apps/edge-bff/backtest/src/core
COPY apps/edge-bff/terminal/src/calc ./apps/edge-bff/terminal/src/calc
# the loader registers the lab formulas in every process it starts ('@edge-lab', loader/register.mjs)
COPY apps/edge-bff/terminal/src/lab ./apps/edge-bff/terminal/src/lab
COPY apps/edge-bff/terminal/src/data/flowRegistry.json ./apps/edge-bff/terminal/src/data/flowRegistry.json
COPY apps/edge-bff/terminal/src/data/indRegistry.json ./apps/edge-bff/terminal/src/data/indRegistry.json
COPY apps/edge-bff/shared/broker-entries.ts ./apps/edge-bff/shared/broker-entries.ts
COPY apps/edge-bff/shared/candle-pack.ts ./apps/edge-bff/shared/candle-pack.ts
COPY apps/backtest-worker/src/terminal.ts ./apps/backtest-worker/src/terminal.ts
COPY apps/backtest-worker/loader ./apps/backtest-worker/loader

WORKDIR /app/apps/pattern-worker
# the base image's unprivileged user; PATTERN_CACHE_DIR, when set, must be writable by it (uid 1000), e.g. /tmp/pattern-cache
USER node
EXPOSE 8080
# the backtest worker's loader (imported, not copied): the Terminal's sources resolve under Node as under Vite (ERRORS M249)
CMD ["node", "--experimental-strip-types", "--no-warnings=ExperimentalWarning", "--import", "../backtest-worker/loader/register.mjs", "src/server.ts"]
