import { bucket, defineRailway, github, image, postgres, preserve, project, service, volume } from "railway/iac";

export default defineRailway(() => {
  const saniti = github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/apps/fixed-income-price-cron" });
  const saniti2 = github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/apps/idx-price-cron" });

  const PostgresE8GM = postgres("Postgres-E8GM", { region: "sfo" });
  PostgresE8GM.networking = { privateNetworkEndpoint: "postgres-e8gm" };
  const Postgres = postgres("Postgres", { region: "sfo" });
  Postgres.networking = { privateNetworkEndpoint: "postgres", tcpProxies: { "5432": {} } };
  // 2026-10-22 (user: "Jumlah RAM maksimal adalah 4 GB"): a memory limit makes the kernel reclaim page cache, which
  // otherwise stayed at 6-13 GB while Postgres was idle and is billed as memory (RAILWAY_CHANGELOG.md 2026-10-22)
  // 2026-11-03 (EXEC-PG-MEMORY): 1 GB tried ("kita coba turunkan menjadi 1 giga"), then back to 4 GB the same day
  // ("Pake 1 gb likely Setiap query akan timeout. Kembalikan ke 4GB ya"). Change it with scripts/set_postgres_memory.py.
  // 2026-11-07: 512 MB set by the user in the dashboard; 2026-11-09 back to 1 GB (Railway API serviceInstanceLimitsUpdate,
  // user "Naikkan ke 1 GB"): the stockbit-updater INDEX rebuild was killed by the out-of-memory killer at 512 MB.
  // 2026-11-09: 2 GB after an out-of-memory stop at 1 GB (user "Naikkan limit sementara ke 2 GB"; "Limit ram keep 2gb
  // dulu, nanti saya yg rubah"); recorded here 2026-11-15 from the live limit (ERRORS M455, Railway serviceInstanceLimits).
  // 2026-11-16: the live limit also holds 1 vCPU (set outside this file; recorded from `railway config plan`, no change)
  // 2026-12-15: 4 vCPU, set by the user in the dashboard for the STOCKBIT-DAILY-SPEED test and kept ("Biarkan 4 vCPU")
  Postgres.deploy = { limitOverride: { containers: { cpu: 4, memoryBytes: 2000000000 } } };
  const postgresVolumeThQL = volume("postgres-volume-thQL", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "sfo", sizeMB: 50000 });
  const postgresVolume = volume("postgres-volume", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "sfo", sizeMB: 100000 });
  const stockbitUpdaterVolume = volume("stockbit-updater-volume", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "sfo", sizeMB: 50000 });
  const fixedIncomeRepairEvidence = volume("fixed-income-repair-evidence", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "sfo", sizeMB: 100 });
  const marketPythonSandboxData = volume("market-python-sandbox-data", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "sfo", sizeMB: 50000 });
  const postgresVolumeOz3T = volume("postgres-volume-Oz3T", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "sfo", sizeMB: 50000 });
  const marketWebGovernorData = volume("market-web-governor-data", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "sfo", sizeMB: 50000 });
  // UD207 (EXEC-WAKE-FIXES, 2026-12-13): the broker-pnl-worker's file cache by sha256 (BROKER_PNL_CACHE_DIR=/cache)
  const brokerPnlWorkerCache = volume("broker-pnl-worker-cache", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "sfo", sizeMB: 1000 });
  const marketSqlDatasets = bucket("market-sql-datasets", { region: "sjc" });
  const marketAiConversationOutputs = bucket("market-ai-conversation-outputs", { region: "sjc" });
  const terminalDisplay = bucket("terminal-display", { region: "sin" });
  const marketAiAuditArtifacts = bucket("market-ai-audit-artifacts", { region: "sjc" });
  // EXEC-ASSET-DOOR (user 2026-12-24: "Go F0 sampai F2"): the prices of every asset class but IDX stocks, apart from Postgres;
  // private network only. The loader is a one-shot CLI upload (apps/asset-price-loader/deploy.sh), never started again by itself;
  // TV_AUTH_TOKEN is on it only while a backfill runs.
  const PostgresAssets = postgres("Postgres-Assets", { region: "sfo" });
  PostgresAssets.networking = { privateNetworkEndpoint: "postgres-assets" };
  PostgresAssets.deploy = { limitOverride: { containers: { cpu: 4, memoryBytes: 2000000000 } } };
  const assetPriceLoader = service("asset-price-loader", {
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "NEVER" },
    env: { ARCHIVE_MAX_GB: preserve(), ASSET_FEED_PASSWORD: preserve(), ASSET_LIVE_PASSWORD: preserve(), ASSET_PUBLISH_PASSWORD: preserve(), DATABASE_URL: preserve(), LOADER_CUTOFF: preserve(), LOADER_ONLY: preserve(), LOADER_STEPS: preserve(), LOADER_WORKERS: preserve() },
  });
  // EXEC-ASSET-DERIVATIVES (user 2026-12-27: "ya"): today's 5 minutes of the coins' perpetual contracts into Postgres-Assets as asset_feed_login, and Redis-Assets.
  // CLI upload (apps/asset-derivative-feed/deploy.sh); no volume, no domain.
  const assetDerivativeFeed = service("asset-derivative-feed", {
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS" },
    env: { DATABASE_URL: preserve(), REDIS_URL: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve() },
  });
  // EXEC-ASSET-DOOR F3: the same code, step `daily`: 07:10 WIB, and 07:50 WIB for what failed
  const assetPriceCron = service("asset-price-cron", {
    replicas: { "sfo": 1 },
    deploy: { cronSchedule: "10,50 0 * * *", restartPolicyType: "NEVER" },
    env: { ASSET_DECIDER_PASSWORD: preserve(), DATABASE_URL: preserve(), LOADER_STEPS: preserve(), LOADER_WORKERS: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve() },
  });
  // EXEC-ASSET-DOOR F4 (user 2026-12-24: "Go, Redis terpisah"): the live crypto prices. Redis-Assets saves nothing to disk and has no
  // volume: asset-redis-worker (apps/asset-redis-worker, CLI upload) writes its three days again from TradingView in seconds.
  // Private network only; the worker reads Postgres-Assets as asset_live_login.
  const RedisAssets = service("Redis-Assets", {
    source: image("redis:8.2"),
    start: "/bin/sh -c \"exec docker-entrypoint.sh redis-server --requirepass $REDIS_PASSWORD --save '' --appendonly no --maxmemory 300mb --maxmemory-policy noeviction --hash-max-listpack-entries 1024 --hash-max-listpack-value 256\"",
    replicas: { "sfo": 1 },
    env: { REDIS_PASSWORD: preserve(), REDIS_URL: preserve() },
  });
  const assetRedisWorker = service("asset-redis-worker", {
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS" },
    // REDIS_READER_*: the sites' read-only user of Redis-Assets, which this worker makes (EXEC-CRYPTO-PAGES T3); edge-bff reads as it
    env: { DATABASE_URL: preserve(), REDIS_READER_PASSWORD: preserve(), REDIS_READER_USER: preserve(), REDIS_URL: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve() },
  });
  // EXEC-CRYPTO-PAGES T1 (user 2026-12-25: "Setuju semua usulan"): the display files of the assets, written under assets/v1/ of
  // the stock files' bucket (UD705: "kita pakai bucket yang sama aja deh dengan saham"); every key goes through Store.key, which
  // refuses a path outside that prefix. CLI upload (apps/asset-publisher/deploy.sh); reads Postgres-Assets as asset_publish_login.
  const assetPublisher = service("asset-publisher", {
    replicas: { "sfo": 1 },
    deploy: { cronSchedule: "35 * * * *", restartPolicyType: "NEVER" },
    env: { ASSET_BUCKET_ACCESS_KEY_ID: preserve(), ASSET_BUCKET_ENDPOINT: preserve(), ASSET_BUCKET_NAME: preserve(), ASSET_BUCKET_REGION: preserve(), ASSET_BUCKET_SECRET_ACCESS_KEY: preserve(), ASSET_PUBLISH_MODE: preserve(), DATABASE_URL: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve() },
  });
  const orcTestRunner = service("orc-test-runner", {
    replicas: { "sfo": 1 },
    // ERRORS M322 / FUTURE_PLAN RUNNER-RETRY (user 2026-11-01: "OK"): a failed one-shot job is not started again
    deploy: { restartPolicyType: "NEVER" },
    // the live admin's login, address and first password (EXEC option A, 2026-11-20: moved here from edge-bff-live so the
    // public process never holds them); read by scripts/onboarding/edge_account_login_job.py, which runs here
    env: { EDGE_ADMIN_EMAIL: preserve(), EDGE_ADMIN_INITIAL_PASSWORD: preserve(), EDGE_ADMIN_USERNAME: preserve(), MARKET_AI_ORC_API_KEY: preserve(), MARKET_AI_ORC_TEST_KEY: preserve() },
  });
  const marketSqlGovernor = service("market-sql-governor", {
    source: github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/apps/market-sql-governor" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/market-sql-governor/**"] },
    start: "uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8080",
    healthcheck: "/ready",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS" },
    env: { AUDIT_STORE_GOVERNOR_KEY: preserve(), AUDIT_STORE_URL: preserve(), GOVERNOR_DATABASE_URL: preserve(), MARKET_SQL_GOVERNOR_DB_PASSWORD: preserve(), PORT: preserve(), SQL_DATASET_BUCKET_ACCESS_KEY_ID: preserve(), SQL_DATASET_BUCKET_ENDPOINT: preserve(), SQL_DATASET_BUCKET_NAME: preserve(), SQL_DATASET_BUCKET_REGION: preserve(), SQL_DATASET_BUCKET_SECRET_ACCESS_KEY: preserve(), SQL_ESTIMATE_COUNT_ENABLED: preserve(), SQL_ESTIMATE_COUNT_TIMEOUT_MS: preserve(), SQL_GOVERNOR_API_KEY: preserve(), SQL_GOVERNOR_AUDIT_STORE_ENABLED: preserve(), SQL_GOVERNOR_DATASET_ACCESS_KEY: preserve(), SQL_HEAVY_QUERY_CONCURRENCY: preserve(), SQL_MAX_JOINS: preserve(), SQL_MAX_TABLES: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve() },
  });
  const marketWebGovernor = service("market-web-governor", {
    source: github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/apps/market-web-governor" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/market-web-governor/**"] },
    start: "uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8080",
    healthcheck: "/ready",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    deploy: { ipv6EgressEnabled: true, restartPolicyType: "ALWAYS" },
    volumeMounts: { "/data": marketWebGovernorData },
    env: { OPENROUTER_API_KEY: preserve(), PORT: preserve(), RAILWAY_RUN_UID: preserve(), WEB_CLASSIFIER_CHECK_SLOT: preserve(), WEB_CLASSIFIER_SLOT: preserve(), WEB_CLEANUP_INTERVAL_SECONDS: preserve(), WEB_DEFAULT_SLOT: preserve(), WEB_EVENT_STORE_URL: preserve(), WEB_GOVERNOR_API_KEY: preserve(), WEB_GOVERNOR_STORE_PATH: preserve(), WEB_MAX_CRITERIA: preserve(), WEB_MAX_EVIDENCE_ITEMS: preserve(), WEB_MAX_EXCERPT_CHARACTERS: preserve(), WEB_MAX_OUTPUT_CHARACTERS: preserve(), WEB_MAX_RESULTS_PER_SEARCH: preserve(), WEB_MAX_SEARCHES: preserve(), WEB_OPENROUTER_ENGINE: preserve(), WEB_OPENROUTER_MAX_OUTPUT_TOKENS: preserve(), WEB_OPENROUTER_MAX_RETRIES: preserve(), WEB_OPENROUTER_MODEL: preserve(), WEB_OPENROUTER_TIMEOUT_SECONDS: preserve(), WEB_PROVIDER: preserve(), WEB_RETENTION_HOURS: preserve(), WEB_SLOT_1_LABEL: preserve(), WEB_SLOT_2_LABEL: preserve(), WEB_SLOT_2_MODEL: preserve(), WEB_SLOT_3_LABEL: preserve(), WEB_SLOT_3_MODEL: preserve() },
  });
  const fixedIncomePriceUsRecoveryCron = service("fixed-income-price-us-recovery-cron", {
    source: saniti,
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/fixed-income-price-cron/**"] },
    start: "python fixed_income_update.py --market US --mode recovery",
    replicas: { "sfo": 1 },
    deploy: { cronSchedule: "0 0 * * *", restartPolicyType: "NEVER" },
    networking: { privateNetworkEndpoint: "fixed-income-price-us-recovery-c" },
    env: { DATABASE_URL: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve(), TRADINGVIEW_VERIFY_TLS: preserve() },
  });
  const marketPythonSandbox = service("market-python-sandbox", {
    source: github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/apps/market-python-sandbox" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/market-python-sandbox/**"] },
    start: "uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8080",
    healthcheck: "/ready",
    healthcheckTimeout: 300,
    replicas: { "sfo": 1 },
    // EXEC-U4 (go 2026-10-29): sleeps when idle; orc wakes it (apps/market-ai-orc/app/wake.py). 2026-11-16: the live 1 GB
    // memory limit was set outside this file; recorded from `railway config plan` (no change)
    deploy: { restartPolicyType: "ALWAYS", sleepApplication: true, limitOverride: { containers: { memoryBytes: 1000000000 } } },
    volumeMounts: { "/data": marketPythonSandboxData },
    env: { AUDIT_STORE_SANDBOX_KEY: preserve(), AUDIT_STORE_URL: preserve(), PORT: preserve(), PY_SANDBOX_API_KEY: preserve(), PY_SANDBOX_AUDIT_STORE_ENABLED: preserve(), PY_SANDBOX_BUNDLE_MAX_ROWS: preserve(), PY_SANDBOX_BUNDLE_RETENTION_HOURS: preserve(), PY_SANDBOX_DATANEED_ENABLED: preserve(), PY_SANDBOX_DERIVED_FREQUENCY_ENABLED: preserve(), PY_SANDBOX_ENABLE_CONVERSATION_REUSE: preserve(), PY_SANDBOX_EXPLORE_TESTS_ENABLED: preserve(), PY_SANDBOX_MAX_ANALYSES_PER_REQUEST: preserve(), PY_SANDBOX_MAX_CPU_SECONDS_PER_REQUEST: preserve(), PY_SANDBOX_MAX_MEMORY_MB: preserve(), PY_SANDBOX_MAX_SESSIONS: preserve(), PY_SANDBOX_MAX_SPECS_PER_REQUEST: preserve(), PY_SANDBOX_MODULES_AUDIT_ENABLED: preserve(), PY_SANDBOX_MULTI_ANGLE_RESEARCH_ENABLED: preserve(), PY_SANDBOX_OPEN_WAIT_SECONDS: preserve(), PY_SANDBOX_OUTPUT_SESSIONS: preserve(), PY_SANDBOX_RESEARCH_FINDINGS_ENABLED: preserve(), PY_SANDBOX_RESEARCH_MIN_ANGLES: preserve(), PY_SANDBOX_RESULT_RETENTION_HOURS: preserve(), SQL_GOVERNOR_DATASET_ACCESS_KEY: preserve(), SQL_GOVERNOR_URL: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve() },
  });
  const fixedIncomePriceUsCron = service("fixed-income-price-us-cron", {
    source: saniti,
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/fixed-income-price-cron/**"] },
    start: "python fixed_income_update.py --market US --mode daily",
    replicas: { "sfo": 1 },
    deploy: { cronSchedule: "0 23 * * *", restartPolicyType: "NEVER" },
    env: { DATABASE_URL: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve(), TRADINGVIEW_VERIFY_TLS: preserve() },
  });
  const marketAiOrc = service("market-ai-orc", {
    source: github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/apps/market-ai-orc" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/market-ai-orc/**"] },
    start: "uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8080",
    healthcheck: "/ready",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS" },
    env: { AI_AUDIT_STORE_ENABLED: preserve(), AI_AUDIT_STORE_REQUIRED: preserve(), AI_CAPTURE_REASONING: preserve(), AI_CONVERSATION_RESTART_SWEEP_SECONDS: preserve(), AI_ENABLE_ADDRESS_MENU: preserve(), AI_ENABLE_ANALYSIS_PATH: preserve(), AI_ENABLE_ASK_BACK: preserve(), AI_ENABLE_CATALOG_DISCOVERY_V2: preserve(), AI_ENABLE_CATALOG_PROTOCOL: preserve(), AI_ENABLE_COMPOSITE_KEYS: preserve(), AI_ENABLE_CONVERSATION_REUSE: preserve(), AI_ENABLE_CONVERSATION_ROUTER: preserve(), AI_ENABLE_CONVERSATION_STORE: preserve(), AI_ENABLE_DATANEED: preserve(), AI_ENABLE_DERIVED_FREQUENCY: preserve(), AI_ENABLE_EDIT_REPAIR: preserve(), AI_ENABLE_EVENT_STUDY: preserve(), AI_ENABLE_EVIDENCE: preserve(), AI_ENABLE_EXPORT: preserve(), AI_ENABLE_FASTLANE: preserve(), AI_ENABLE_FIRST_TURN_ROUTER: preserve(), AI_ENABLE_HYPOTHESIS_PLAN: preserve(), AI_ENABLE_LINEAGE_TOOL: preserve(), AI_ENABLE_LOOKUP_FACT: preserve(), AI_ENABLE_MANUAL_AGENT: preserve(), AI_ENABLE_MERGED_STEPS: preserve(), AI_ENABLE_METHODOLOGY: preserve(), AI_ENABLE_METHOD_GUIDES: preserve(), AI_ENABLE_MODE4: preserve(), AI_ENABLE_MULTI_ANGLE_RESEARCH: preserve(), AI_ENABLE_PLAN_FEASIBILITY: preserve(), AI_ENABLE_POINT_IN_TIME: preserve(), AI_ENABLE_PREFLIGHT_PARTS: preserve(), AI_ENABLE_QUERY_METRIC: preserve(), AI_ENABLE_REFERENCE_LOOKUP: preserve(), AI_ENABLE_RESEARCH_FINDINGS: preserve(), AI_ENABLE_RESULT_STORE: preserve(), AI_ENABLE_RUN_MEMORY: preserve(), AI_ENABLE_SESSION_ATTACH: preserve(), AI_ENABLE_STANDARD_PERIOD_RETURN: preserve(), AI_ENABLE_TABLE_DIRECTIVES: preserve(), AI_ENABLE_TOOL_ENVELOPE: preserve(), AI_ENABLE_VALUE_REFERENCES: preserve(), AI_ENABLE_WEB_FACT: preserve(), AI_ENABLE_WEB_RESEARCH: preserve(), AI_FASTLANE_ABANDONED_SESSIONS: preserve(), AI_FASTLANE_CONVENTION_NUMBERS: preserve(), AI_FASTLANE_DECISION_RULES: preserve(), AI_FASTLANE_DRAFT_CHECK: preserve(), AI_FASTLANE_EXPLORE_TESTS: preserve(), AI_FASTLANE_GATE_ADVICE: preserve(), AI_FASTLANE_GOAL_ANSWERS: preserve(), AI_FASTLANE_INSIGHT_V2: preserve(), AI_FASTLANE_KEEP_REASONING: preserve(), AI_FASTLANE_SECTION_CAPS: preserve(), AI_FASTLANE_V5_PRESENTATION: preserve(), AI_FINAL_CONTRACT_IN_PROMPT: preserve(), AI_LOG_PROVIDER: preserve(), AI_MANUAL_AGENT_FALLBACK: preserve(), AI_MANUAL_AGENT_ROUTERS: preserve(), AI_MAX_ANALYSIS_SECONDS: preserve(), AI_MAX_CONTEXT_TOKENS: preserve(), AI_MAX_HISTORY_TOKENS: preserve(), AI_MAX_LEVEL_OUTPUT_TOKENS: preserve(), AI_MAX_LEVEL_REQUEST_TIMEOUT_SECONDS: preserve(), AI_MAX_OUTPUT_TOKENS: preserve(), AI_MAX_TOOL_CALLS: preserve(), AI_MAX_TOOL_ITERATIONS: preserve(), AI_MODEL: preserve(), AI_MODEL_2: preserve(), AI_MODEL_2_REASONING_FORM: preserve(), AI_MODEL_SWITCH: preserve(), AI_MODE_SWITCH: preserve(), AI_OUTPUT_REUSE: preserve(), AI_PLANNER_PARALLEL_PARTS: preserve(), AI_PROVIDER_MAX_CACHE_PRICE_RATIO: preserve(), AI_PROVIDER_MIN_THROUGHPUT: preserve(), AI_PROVIDER_SORT: preserve(), AI_PROVIDER_STREAMING: preserve(), AI_REASONING_EFFORT: preserve(), AI_REPLAY_REASONING: preserve(), AI_REQUEST_TIMEOUT_SECONDS: preserve(), AI_REQUIRE_RESEARCH_PLAN_CONFIRMATION: preserve(), AI_RESEARCH_PLAN_SIGNING_KEY: preserve(), AUDIT_OUTBOX_DATABASE_URL: preserve(), CATALOG_DATABASE_URL: preserve(), CONVERSATION_DATABASE_URL: preserve(), MARKET_AI_CONVERSATION_DB_PASSWORD: preserve(), MARKET_AI_ORC_API_KEY: preserve(), MARKET_AI_ORC_DB_PASSWORD: preserve(), MARKET_AI_ORC_TEST_KEY: preserve(), OPENROUTER_API_KEY: preserve(), PORT: preserve(), PY_SANDBOX_API_KEY: preserve(), PY_SANDBOX_URL: preserve(), RESEARCH_AUDIT_DATABASE_URL: preserve(), RESULT_BUCKET_ACCESS_KEY_ID: preserve(), RESULT_BUCKET_ENDPOINT: preserve(), RESULT_BUCKET_NAME: preserve(), RESULT_BUCKET_REGION: preserve(), RESULT_BUCKET_SECRET_ACCESS_KEY: preserve(), SQL_GOVERNOR_API_KEY: preserve(), SQL_GOVERNOR_URL: preserve(), WEB_GOVERNOR_API_KEY: preserve(), WEB_GOVERNOR_URL: preserve() },
  });
  const idxPriceCron = service("idx-price-cron", {
    source: saniti2,
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/idx-price-cron/**"] },
    start: "python price_update.py --mode daily",
    replicas: { "sfo": 1 },
    deploy: { cronSchedule: "0 10 * * *", restartPolicyType: "NEVER" },
    env: { DATABASE_URL: preserve(), TELEGRAM_NOTIFY_ATTEMPTS: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_TIMEOUT: preserve(), TELEGRAM_NOTIFY_URL: preserve() },
  });
  const pgweb = service("pgweb", {
    source: image("sosedoff/pgweb:0.17.0"),
    replicas: { "sfo": 1 },
    env: { PGWEB_AUTH_PASS: preserve(), PGWEB_AUTH_USER: preserve(), PGWEB_DATABASE_URL: preserve() },
  });
  const terminalPublisher = service("terminal-publisher", {
    replicas: { "sfo": 1 },
    deploy: { cronSchedule: "0,30 0,1,12 * * *", restartPolicyType: "NEVER" },
    env: { TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve(), TERMINAL_BUCKET_ACCESS_KEY_ID: preserve(), TERMINAL_BUCKET_ENDPOINT: preserve(), TERMINAL_BUCKET_NAME: preserve(), TERMINAL_BUCKET_REGION: preserve(), TERMINAL_BUCKET_SECRET_ACCESS_KEY: preserve(), TERMINAL_PUBLISHER_DATABASE_URL: preserve(), TERMINAL_PUBLISHER_DB_PASSWORD: preserve(), TERMINAL_PUBLISH_MODE: preserve(), TERMINAL_RUN_TIMES_WIB: preserve(), TERMINAL_YEARS: preserve() },
  });
  // EXEC-INTRADAY-IDX (user go 2026-10-31): intraday bars 5m/15m/1h/4h after the close, Mon-Fri 17:30 WIB, then the
  // intraday Feature 01/04 step (EXEC-INTRADAY-FEATURES). Deployed by CLI upload (apps/idx-price-cron/deploy_intraday.sh:
  // apps/idx-price-cron and features/feature04, Dockerfile.intraday as the tree's Dockerfile), not GitHub-connected
  // (the project token may not connect a repo), so a code change needs a new upload. Telegram only when a load or the
  // features need attention.
  const idxIntradayCron = service("idx-intraday-cron", {
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    start: "python intraday_update.py --mode daily",
    replicas: { "sfo": 1 },
    deploy: { cronSchedule: "30 10 * * 1-5", restartPolicyType: "NEVER" },
    env: { DATABASE_URL: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve() },
  });
  const telegramTrigger = service("telegram-trigger", {
    source: github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/apps/telegram-trigger" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/telegram-trigger/**"] },
    start: "python telegram_trigger.py",
    healthcheck: "/health",
    healthcheckTimeout: 60,
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS", sleepApplication: true },
    env: { ASSET_DATABASE_URL: preserve(), COMMAND_COOLDOWN_SECONDS: preserve(), DATABASE_URL: preserve(), RAILWAY_DAILY_SERVICE_INSTANCE_ID: preserve(), RAILWAY_PG_RESTART_SERVICE_ID: preserve(), RAILWAY_PG_RESTART_SERVICE_INSTANCE_ID: preserve(), RAILWAY_PROJECT_TOKEN: preserve(), RAILWAY_RECOVERY_SERVICE_INSTANCE_ID: preserve(), TELEGRAM_ALLOWED_CHAT_ID: preserve(), TELEGRAM_BOT_TOKEN: preserve(), TELEGRAM_WEBHOOK_SECRET: preserve() },
  });
  const webGovernorTestRunner = service("web-governor-test-runner", {
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "NEVER" },
    env: { EVENT_STORE_READER_URL: preserve(), WEB_GOVERNOR_API_KEY: preserve() },
  });
  const marketAuditStore = service("market-audit-store", {
    source: github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/apps/market-audit-store" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/market-audit-store/**"] },
    start: "uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8080",
    healthcheck: "/ready",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS" },
    env: { AUDIT_BUCKET_ACCESS_KEY_ID: preserve(), AUDIT_BUCKET_ENDPOINT: preserve(), AUDIT_BUCKET_NAME: preserve(), AUDIT_BUCKET_REGION: preserve(), AUDIT_BUCKET_SECRET_ACCESS_KEY: preserve(), AUDIT_DATABASE_URL: preserve(), AUDIT_STORE_GOVERNOR_KEY: preserve(), AUDIT_STORE_READER_KEY: preserve(), AUDIT_STORE_SANDBOX_KEY: preserve(), MARKET_AI_AUDIT_DB_PASSWORD: preserve(), PORT: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve() },
  });
  const fixedIncomePriceRecoveryCron = service("fixed-income-price-recovery-cron", {
    source: saniti,
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/fixed-income-price-cron/**"] },
    start: "python fixed_income_update.py --market ID --mode recovery",
    replicas: { "sfo": 1 },
    deploy: { cronSchedule: "0 11 * * *", restartPolicyType: "NEVER" },
    env: { DATABASE_URL: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve(), TRADINGVIEW_VERIFY_TLS: preserve() },
  });
  const telegramMonitor = service("telegram-monitor", {
    source: github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/apps/telegram-monitor" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/telegram-monitor/**"] },
    start: "python telegram_monitor.py",
    healthcheck: "/health",
    healthcheckTimeout: 60,
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS", sleepApplication: true },
    // 2026-11-16: PUBLISH_RAILWAY_TOKEN and TERMINAL_PUBLISHER_SERVICE_INSTANCE_ID are live (set outside this file);
    // recorded so that an apply keeps them (`railway config plan` would have deleted them)
    // 2026-11-22 (Phase 4, the contact-support panel): TELEGRAM_SUPPORT_SECRET, the EDGE_Support source's own secret
    // (edge-bff holds it as a reference)
    env: { DATABASE_URL: preserve(), PUBLISH_RAILWAY_TOKEN: preserve(), TELEGRAM_BOT_TOKEN: preserve(), TELEGRAM_CHAT_ID: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_SUCCESS: preserve(), TELEGRAM_SUPPORT_SECRET: preserve(), TERMINAL_PUBLISHER_SERVICE_INSTANCE_ID: preserve() },
  });
  const idxPriceRecoveryCron = service("idx-price-recovery-cron", {
    source: saniti2,
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/idx-price-cron/**"] },
    start: "python price_update.py --mode recovery",
    replicas: { "sfo": 1 },
    deploy: { cronSchedule: "0 23 * * *", restartPolicyType: "NEVER" },
    env: { DATABASE_URL: preserve(), TELEGRAM_NOTIFY_ATTEMPTS: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_TIMEOUT: preserve(), TELEGRAM_NOTIFY_URL: preserve() },
  });
  // EXEC-MU-RUNTIME Phase 1b (user 2026-10-28, option A; verification/edge_multiuser/runtime/terminal.md T1, T9):
  // /ready answers 200 only once the database holds what the build reads (app/store.py READY), so a deploy that
  // runs ahead of migration 20261028_100 never takes traffic. Railway probes the healthcheck on PORT, and uvicorn
  // listens on a fixed 8080 (apps/terminal-api/Dockerfile), so PORT=8080 is set with the healthcheck, as on the other
  // services that fix their port. TERMINAL_POOL_MAX is not set: the code default 8
  // (2 uvicorn workers x 8 = 16 of terminal_api_login's 20 connections). TERMINAL_SERVICE_KEY_<NAME>: one secret per
  // worker service account (app/config.py), referenced by that worker's TERMINAL_PROXY_KEY. Code only: never
  // `railway config apply` (pull first, R5); values are set with the CLI as in the build log's deploy order.
  // EXEC-BROKER-PNL UD132 (the user 2026-12-06: "B: buat kunci khusus dulu"): TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER,
  // the broker-pnl-worker's account (migration 20261206_100), is declared before it is set: a generated secret set with
  // the CLI after the migration on dev, which redeploys terminal-api (apps/broker-pnl-worker/README.md "Deploy").
  const terminalApi = service("terminal-api", {
    healthcheck: "/ready",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    env: { PORT: preserve(), TERMINAL_ADMIN_KEY: preserve(), TERMINAL_BUCKET_ACCESS_KEY_ID: preserve(), TERMINAL_BUCKET_ENDPOINT: preserve(), TERMINAL_BUCKET_NAME: preserve(), TERMINAL_BUCKET_REGION: preserve(), TERMINAL_BUCKET_SECRET_ACCESS_KEY: preserve(), TERMINAL_DATABASE_URL: preserve(), TERMINAL_DB_PASSWORD: preserve(), TERMINAL_PROXY_KEY: preserve(), TERMINAL_PROXY_SUBSCRIBER: preserve(), TERMINAL_SERVICE_KEY_ALERT_WORKER: preserve(), TERMINAL_SERVICE_KEY_ASSET_INDICATOR_WORKER: preserve(), TERMINAL_SERVICE_KEY_BACKTEST_WORKER: preserve(), TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER: preserve(), TERMINAL_SERVICE_KEY_SCREENER_TABLE: preserve(), TERMINAL_SERVICE_KEY_SCREENER_WORKER: preserve(), TERMINAL_SERVICE_KEY_STRATEGY_WORKER: preserve() },
  });
  // EXEC-SYNC-15DES SY8 (the user 2026-12-16: "Pisah terminal-api sekarang, pekerja menyusul"; SY10 "Oke, proceed."):
  // terminal-api-live, the live site's own terminal-api (LIVE_PROMOTION.md section 1a). Created empty 2026-12-16 with its
  // variables (RAILWAY_CHANGELOG.md); the same code as terminal-api (apps/terminal-api), the same bucket and database (one
  // copy of the data), its own database login (terminal_api_live_login, scripts/provision_terminal_logins.py) and keys.
  // TERMINAL_ADMIN_KEY, TERMINAL_DB_PASSWORD, TERMINAL_PROXY_KEY: generated secrets of its own; TERMINAL_DATABASE_URL:
  // terminal_api_live_login with ${{TERMINAL_DB_PASSWORD}} on ${{Postgres.PGHOST}}; TERMINAL_PROXY_SUBSCRIBER and the
  // five TERMINAL_BUCKET_*: references to terminal-api's. No TERMINAL_SERVICE_KEY_<NAME>: the workers stay shared and
  // keep calling terminal-api until their own split.
  // Its source was connected by the user in the dashboard on 2026-12-16 (ERRORS M514; read back, RAILWAY_CHANGELOG.md);
  // never `railway up` to it (LIVE_PROMOTION.md section 6). The user set its limits to 7 vCPU and 7 GB the same day.
  // healthcheck "/ready" (timeout 120) set at the promotion of 2026-12-16 (`live` `2efd0af0`, the first code accepting
  // its login; ERRORS M813). Since then edge-bff-live calls it (EDGE_TERMINAL_URL, TERMINAL_PROXY_KEY: references to it).
  const terminalApiLive = service("terminal-api-live", {
    source: github("rednightt33/saniti", { branch: "live", checkSuites: false, rootDirectory: "/apps/terminal-api" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "/apps/terminal-api/Dockerfile", watchPatterns: ["/apps/terminal-api/**"] },
    healthcheck: "/ready",
    healthcheckTimeout: 120,
    deploy: { limitOverride: { containers: { cpu: 7, memoryBytes: 7000000000 } } },
    env: { PORT: preserve(), TERMINAL_ADMIN_KEY: preserve(), TERMINAL_BUCKET_ACCESS_KEY_ID: preserve(), TERMINAL_BUCKET_ENDPOINT: preserve(), TERMINAL_BUCKET_NAME: preserve(), TERMINAL_BUCKET_REGION: preserve(), TERMINAL_BUCKET_SECRET_ACCESS_KEY: preserve(), TERMINAL_DATABASE_URL: preserve(), TERMINAL_DB_PASSWORD: preserve(), TERMINAL_PROXY_KEY: preserve(), TERMINAL_PROXY_SUBSCRIBER: preserve(), TERMINAL_SERVICE_KEY_ALERT_WORKER: preserve(), TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER: preserve(), TERMINAL_SERVICE_KEY_SCREENER_TABLE: preserve(), TERMINAL_SERVICE_KEY_SCREENER_WORKER: preserve() },
  });
  const feature04Worker = service("feature-04-worker", {
    source: github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "apps/feature-04-worker/Dockerfile", watchPatterns: ["/apps/feature-04-worker/**", "/features/feature04/**"] },
    start: "python worker.py",
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS" },
    env: { DATABASE_URL: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve() },
  });
  // EXEC-STOCKBIT-CRON (user 2026-11-09: "updater dijadikan cron dan uji volume dulu"): a cron job, so a deploy (code, a
  // variable, a platform restore) runs nothing; a round runs on Run Now. The schedule only satisfies Railway's cron (once a
  // year, 1 Jan 22:00 WIB). restartPolicyType NEVER on the instance itself: railway.json's does not override it (M416).
  const stockbitUpdater = service("stockbit-updater", {
    deploy: { cronSchedule: "0 15 1 1 *", restartPolicyType: "NEVER" },
    replicas: { "sfo": 1 },
    volumeMounts: { "/data": stockbitUpdaterVolume },
    env: { DATABASE_URL: preserve(), RAW_RETENTION_DAYS: preserve(), STATE_DIR: preserve(), STOCKBIT_TOKEN: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve(), UPDATER_MODE: preserve(), UPDATER_VERIFY_DATE: preserve(), UPDATER_WORKERS: preserve() },
  });
  // EDGE backtest worker (apps/backtest-worker): CLI upload of the worker build context, internal only
  // UD974 (the user 2026-12-28: "Matikan keduanya"): stopped, never deleted: alert-worker, strategy-worker and asset-indicator-worker read its
  // BACKTEST_FILE_ORIGIN, edge-bff-live two numbers
  const backtestWorker = service("backtest-worker", {
    build: { buildEnvironment: "V3", builder: "RAILPACK" },
    replicas: { "sfo": 1 },
    env: { BACKTEST_CACHE_BYTES: preserve(), BACKTEST_CACHE_DIR: preserve(), BACKTEST_CACHE_DIR_BYTES: preserve(), BACKTEST_DOWNLOAD_CONCURRENCY: preserve(), BACKTEST_DOWNLOAD_RETRIES: preserve(), BACKTEST_FILE_ORIGIN: preserve(), BACKTEST_FLOW_ENABLED: preserve(), BACKTEST_HTTP_TIMEOUT_MS: preserve(), BACKTEST_MAX_BROKER_ROWS: preserve(), BACKTEST_MAX_CONDITIONS: preserve(), BACKTEST_MAX_DOWNLOAD_BYTES: preserve(), BACKTEST_MAX_FILE_BYTES: preserve(), BACKTEST_MAX_RESULT_BYTES: preserve(), BACKTEST_RETRY_BASE_MS: preserve(), BACKTEST_TIMEOUT_SECONDS: preserve(), BACKTEST_WORKER_KEY: preserve(), TERMINAL_PROXY_KEY: preserve(), TERMINAL_URL: preserve() },
    // EXEC-U4-WORKERS (go 2026-11-02): sleeps when idle; edge-bff wakes it (apps/edge-bff/app/wake.py)
    // EXEC-BACKTEST-REVAMP K9 b (user 2026-11-15, "K9 B") kept 1 GB (set 2026-11-07, ERRORS M455); ERRORS M463: a
    // 12-stock preview then its run needed 1.5-1.8 GB and the container killed the worker. User 2026-11-16: "tidak apa-apa
    // untuk naikkan ke 2 GB apabila run memang diperlukan", "Go untuk opsi 1": 2 GB is the ceiling, while each compute
    // thread ends after its task (memory back within a second) and its heap limit is derived from this limit
    // (config.ts threadHeapMb: 412 MB at 2 GB). Railway bills the memory used, not the limit.
    deploy: { sleepApplication: true, limitOverride: { containers: { memoryBytes: 2000000000 } } },
  });
  // EDGE alert worker (apps/alert-worker, EXEC-TERMINAL-ALERTS A5; created in M1 2026-12-17, the user's "Go M1"): CLI upload
  // of the Dockerfile's COPY paths with apps/alert-worker/railway.json at the root (Dockerfile build, /health check, one
  // replica: the feed and waiting firings are in memory), private network only. It reads terminal-api with its own service
  // account (UD340 A, migration 20261217_012) and the live prices with idx-redis-worker's read-only user; edge-bff (the
  // beta) reaches it with ALERT_WORKER_URL / ALERT_WORKER_KEY. Serving the live site too is UD341 (asked).
  const alertWorker = service("alert-worker", {
    source: github("rednightt33/saniti", { branch: "main", commitSha: "0950e8ac6d696a7be7fdcf9b8d0c766a14bb7792", rootDirectory: "/" }),   // pinned to one commit since 2026-12-30, its lock to `live` open until `live` holds the alerts of coins: LIVE_PROMOTION.md section 1b
    build: { builder: "DOCKERFILE", dockerfilePath: "apps/alert-worker/Dockerfile", watchPatterns: ["/apps/alert-worker/**", "/apps/asset-indicator-worker/src/**", "/apps/backtest-worker/loader/**", "/apps/backtest-worker/package.json", "/apps/backtest-worker/scripts/build-registry.mjs", "/apps/backtest-worker/src/**", "/apps/edge-bff/backtest/src/core/**", "/apps/edge-bff/chartpatterns/src/**", "/apps/edge-bff/screener/scripts/build-screener-registry.mjs", "/apps/edge-bff/screener/src/core/**", "/apps/edge-bff/shared/alert-geometry.ts", "/apps/edge-bff/shared/alert-output-kinds.json", "/apps/edge-bff/shared/broker-entries.ts", "/apps/edge-bff/shared/instrument-code.ts", "/apps/edge-bff/shared/instruments.ts", "/apps/edge-bff/shared/price-rows.ts", "/apps/edge-bff/terminal/src/app/lab/deriv/**", "/apps/edge-bff/terminal/src/app/lab/shares/**", "/apps/edge-bff/terminal/src/calc/**", "/apps/edge-bff/terminal/src/data/derivativeRows.ts", "/apps/edge-bff/terminal/src/data/flowViews.ts", "/apps/edge-bff/terminal/src/data/flowRegistry.json", "/apps/edge-bff/terminal/src/data/indRegistry.json", "/apps/edge-bff/terminal/src/data/timeframe.ts", "/apps/edge-bff/terminal/src/data/typeChoice.ts", "/apps/edge-bff/terminal/src/lab/**"] },
    env: { ALERT_FILE_ORIGIN: preserve(), ALERT_WORKER_KEY: preserve(), ASSET_REDIS_URL: preserve(), LIVE_REDIS_URL: preserve(), PORT: preserve(), TERMINAL_PROXY_KEY: preserve(), TERMINAL_URL: preserve() },
  });
  // The strategy engine of the Strategy Monitor (apps/strategy-worker, EXEC-STRATEGY-ENGINE S3, 2026-12-27): CLI upload (apps/strategy-worker/deploy.sh), private
  // network only, no database, one replica, never asleep: it reads a watched coin's candles every 5 seconds. The beta alone reaches it (STRATEGY_WORKER_URL / _KEY
  // on edge-bff); it reads terminal-api with its own service account (migration 20261227_110) and Redis-Assets as edge-bff's read-only user.
  const strategyWorker = service("strategy-worker", {
    build: { builder: "DOCKERFILE", dockerfilePath: "apps/strategy-worker/Dockerfile" },
    healthcheck: "/health",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS", sleepApplication: false },
    env: { ASSET_REDIS_URL: preserve(), PORT: preserve(), STRATEGY_FILE_ORIGIN: preserve(), STRATEGY_WORKER_KEY: preserve(), TERMINAL_PROXY_KEY: preserve(), TERMINAL_URL: preserve() },
  });
  // The indicator sheet of the coins (apps/asset-indicator-worker, EXEC-AI-TRADER stage 1, 2026-12-27): CLI upload (apps/asset-indicator-worker/deploy.sh), private network only, no
  // database, one replica, never asleep: it computes after every closed 5 minutes. Nobody calls it yet but the acceptance check; it reads terminal-api with its own service account
  // (migration 20261227_130) and Redis-Assets as edge-bff's read-only user.
  const assetIndicatorWorker = service("asset-indicator-worker", {
    build: { builder: "DOCKERFILE", dockerfilePath: "apps/asset-indicator-worker/Dockerfile" },
    healthcheck: "/health",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS", sleepApplication: false },
    env: { ASSET_REDIS_URL: preserve(), INDICATOR_FILE_ORIGIN: preserve(), INDICATOR_WORKER_KEY: preserve(), PORT: preserve(), TERMINAL_PROXY_KEY: preserve(), TERMINAL_URL: preserve() },
  });
  // The one door of the AI traders (apps/ai-gateway, EXEC-AI-TRADER stage 2, 2026-12-28): CLI upload (apps/ai-gateway/deploy.sh ai-gateway, its own directory as the context), one replica, never
  // asleep, and on the public internet (ai-gateway-dev-6ffdfe82.up.railway.app, port 8080) because Claude's servers call it: a key per trader (AI_TRADER_KEY_<NAME>). It reads
  // asset-indicator-worker and writes the schema ai_trader (migration 20261228_100) with its own login.
  const aiGateway = service("ai-gateway", {
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    healthcheck: "/health",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS", sleepApplication: false },
    env: { AI_GATEWAY_DATABASE_URL: preserve(), AI_GATEWAY_DB_PASSWORD: preserve(), AI_TRADER_KEY_CLAUDE_1: preserve(), AI_TRADER_KEY_CLAUDE_10: preserve(), AI_TRADER_KEY_CLAUDE_2: preserve(), AI_TRADER_KEY_CLAUDE_3: preserve(), AI_TRADER_KEY_CLAUDE_4: preserve(), AI_TRADER_KEY_CLAUDE_5: preserve(), AI_TRADER_KEY_CLAUDE_6: preserve(), AI_TRADER_KEY_CLAUDE_7: preserve(), AI_TRADER_KEY_CLAUDE_8: preserve(), AI_TRADER_KEY_CLAUDE_9: preserve(), AI_TRADER_MAX_RISK_PCT: preserve(), INDICATOR_WORKER_KEY: preserve(), INDICATOR_WORKER_URL: preserve(), PORT: preserve() },
  });
  // The AI traders' paper engine (the same directory, engine.Dockerfile; EXEC-AI-TRADER stage 3, 2026-12-28): CLI upload (apps/ai-gateway/deploy.sh ai-trader-engine), private, one replica, never asleep. It follows
  // the paper trades and calls the AI's scheduled task (AI_TRADER_TASK_<NAME> with AI_TRADER_FIRE_TOKEN_<NAME>; ten slots since stage 4, `empty` where there is no trader yet). Own login, ai_trader_engine_login (migration 20261228_110). edge-bff
  // (the beta alone) reads it with AI_TRADER_ENGINE_KEY, a reference to its AI_ENGINE_KEY.
  const aiTraderEngine = service("ai-trader-engine", {
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    healthcheck: "/health",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS", sleepApplication: false },
    env: { AI_ENGINE_DATABASE_URL: preserve(), AI_ENGINE_DB_PASSWORD: preserve(), AI_ENGINE_KEY: preserve(), AI_TRADERS: preserve(), AI_TRADER_SUB_AGENTS: preserve(), AI_TRADER_FIRE_TOKEN_CLAUDE_1: preserve(), AI_TRADER_FIRE_TOKEN_CLAUDE_10: preserve(), AI_TRADER_FIRE_TOKEN_CLAUDE_2: preserve(), AI_TRADER_FIRE_TOKEN_CLAUDE_3: preserve(), AI_TRADER_FIRE_TOKEN_CLAUDE_4: preserve(), AI_TRADER_FIRE_TOKEN_CLAUDE_5: preserve(), AI_TRADER_FIRE_TOKEN_CLAUDE_6: preserve(), AI_TRADER_FIRE_TOKEN_CLAUDE_7: preserve(), AI_TRADER_FIRE_TOKEN_CLAUDE_8: preserve(), AI_TRADER_FIRE_TOKEN_CLAUDE_9: preserve(), AI_TRADER_TASK_CLAUDE_1: preserve(), AI_TRADER_TASK_CLAUDE_10: preserve(), AI_TRADER_TASK_CLAUDE_2: preserve(), AI_TRADER_TASK_CLAUDE_3: preserve(), AI_TRADER_TASK_CLAUDE_4: preserve(), AI_TRADER_TASK_CLAUDE_5: preserve(), AI_TRADER_TASK_CLAUDE_6: preserve(), AI_TRADER_TASK_CLAUDE_7: preserve(), AI_TRADER_TASK_CLAUDE_8: preserve(), AI_TRADER_TASK_CLAUDE_9: preserve(), INDICATOR_WORKER_KEY: preserve(), INDICATOR_WORKER_URL: preserve(), PORT: preserve() },
  });
  // EDGE Screener worker (apps/screener-worker, EXEC-SCREENER P3 a): built from GitHub main with the repository root as context
  // EXEC-BACKTEST-REVAMP K10 a (user 2026-11-15): a push to main is to deploy only once its GitHub checks pass (the
  // look-ahead gate among them, .github/workflows/backtest-lookahead.yml). Applied 2026-11-16 with the deploy after Gate 3
  // (user "1A 2B 3A, go deploy"; RAILWAY_CHANGELOG 2026-11-16)
  const screenerWorker = service("screener-worker", {
    source: github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "apps/screener-worker/Dockerfile",
      // UD974 (the user 2026-12-28: "Matikan keduanya"): stopped, never deleted (broker-pnl-worker and pattern-worker read its variables), and
      // no push deploys it: the one watched path is a file that is never made. Its paths until then stand in this file at 95440a704
      watchPatterns: ["/apps/screener-worker/STOPPED-UD974"] },
    healthcheck: "/ready",
    healthcheckTimeout: 300,
    replicas: { "sfo": 1 },
    // EXEC-U4-WORKERS (go 2026-11-02): sleeps when idle; the /state poll pauses after SCREENER_IDLE_POLL_S and edge-bff
    // wakes it (apps/edge-bff/app/wake.py)
    deploy: { restartPolicyType: "ALWAYS", limitOverride: { containers: { memoryBytes: 2750000000 } }, sleepApplication: true },
    env: { SCREENER_CACHE_BYTES: preserve(), SCREENER_CACHE_DIR: preserve(), SCREENER_CACHE_DIR_BYTES: preserve(), SCREENER_CAP_BUDGET_MS: preserve(), SCREENER_DEADLINE_MS: preserve(), SCREENER_DOWNLOAD_CONCURRENCY: preserve(), SCREENER_DOWNLOAD_RETRIES: preserve(), SCREENER_FILE_ORIGIN: preserve(), SCREENER_HTTP_TIMEOUT_MS: preserve(), SCREENER_MAX_CONDITIONS: preserve(), SCREENER_MAX_COUNTS: preserve(), SCREENER_MAX_CPU_MS: preserve(), SCREENER_MAX_FILE_BYTES: preserve(), SCREENER_MAX_INFLATED_BYTES: preserve(), SCREENER_MAX_METRIC_FILTERS: preserve(), SCREENER_MAX_REFRESH_BYTES: preserve(), SCREENER_MAX_REQUEST_BYTES: preserve(), SCREENER_MAX_RESPONSE_BYTES: preserve(), SCREENER_OWNER_CPU_MS: preserve(), SCREENER_OWNER_INFLIGHT: preserve(), SCREENER_PREVIOUS_GRACE_S: preserve(), SCREENER_QUEUE: preserve(), SCREENER_RETRY_BASE_MS: preserve(), SCREENER_THREADS: preserve(), SCREENER_THREAD_HEAP_MB: preserve(), SCREENER_WITHIN_MAX: preserve(), SCREENER_WORKER_KEY: preserve(), TERMINAL_PROXY_KEY: preserve(), TERMINAL_URL: preserve() },
  });
  // The new Screener's service (apps/screener-table; EXEC-SCREENER-SIMPLE, the user 2026-12-26: "Pasang di beta"): every figure of the Screener once
  // per publication in a plain file on its volume, answered to the live site over the private network; the beta reads a copy of its own,
  // screener-table-beta (a CLI upload, not declared here; LIVE_PROMOTION.md section 1b; it sleeps when idle, `sleepApplication`, EXEC UD1183: apps/screener-table/README.md "Sleep"). Health is /health: /ready answers 503 until the first table is there
  // (9 minutes). TERMINAL_PROXY_KEY is a reference to terminal-api's TERMINAL_SERVICE_KEY_SCREENER_TABLE. 4 GB: the job takes 2.5 to 2.9 GB while it runs.
  const screenerTableVolume = volume("screener-table-volume", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "sfo", sizeMB: 10000 });
  const screenerTable = service("screener-table", {
    source: github("rednightt33/saniti", { branch: "live", checkSuites: false, rootDirectory: "/" }),   // locked to `live`, 2026-12-27: LIVE_PROMOTION.md section 1b
    build: { builder: "DOCKERFILE", dockerfilePath: "apps/screener-table/Dockerfile", watchPatterns: ["/apps/screener-table/**", "/apps/asset-indicator-worker/src/contract.ts", "/apps/asset-indicator-worker/src/means.ts", "/apps/backtest-worker/loader/**", "/apps/backtest-worker/scripts/build-registry.mjs", "/apps/backtest-worker/src/terminal.ts", "/apps/broker-pnl-worker/src/api.ts", "/apps/edge-bff/ai_screener/src/measure-words.ts", "/apps/edge-bff/ai_screener/src/names.ts", "/apps/edge-bff/ai_screener/src/table-words.ts", "/apps/edge-bff/ai_screener/src/without.ts", "/apps/edge-bff/backtest/src/core/**", "/apps/edge-bff/broker_pnl/src/model.ts", "/apps/edge-bff/broker_pnl/src/types.ts", "/apps/edge-bff/chartpatterns/src/**", "/apps/edge-bff/leaderboard/src/fmt.ts", "/apps/edge-bff/leaderboard/src/model.ts", "/apps/edge-bff/leaderboard/src/types.ts", "/apps/edge-bff/pattern_scan/src/model.ts", "/apps/edge-bff/pattern_scan/src/types.ts", "/apps/edge-bff/screener/src/core/**", "/apps/edge-bff/screener2/src/keys.ts", "/apps/edge-bff/screener2/src/line.ts", "/apps/edge-bff/screener2/src/tf.ts", "/apps/edge-bff/sector/src/model.ts", "/apps/edge-bff/sector/src/types.ts", "/apps/edge-bff/shared/after-rule.ts", "/apps/edge-bff/shared/alike.ts", "/apps/edge-bff/shared/broker-entries.ts", "/apps/edge-bff/shared/broker-picker.ts", "/apps/edge-bff/shared/candle-pack.ts", "/apps/edge-bff/shared/chart-zoom.ts", "/apps/edge-bff/shared/company-name.ts", "/apps/edge-bff/shared/day-marks.ts", "/apps/edge-bff/shared/every-bar.ts", "/apps/edge-bff/shared/fmt.ts", "/apps/edge-bff/shared/in-order.ts", "/apps/edge-bff/shared/lower-tf.ts", "/apps/edge-bff/shared/measure.ts", "/apps/edge-bff/shared/own-bar.ts", "/apps/edge-bff/shared/price-basis.ts", "/apps/edge-bff/shared/screen-columns.ts", "/apps/edge-bff/shared/screen-parts.ts", "/apps/edge-bff/shared/state-names.ts", "/apps/edge-bff/shared/states.ts", "/apps/edge-bff/shared/table-sort.ts", "/apps/edge-bff/terminal/src/app/lab/deriv/alertOutputs.ts", "/apps/edge-bff/terminal/src/app/lab/deriv/breakout.ts", "/apps/edge-bff/terminal/src/app/lab/deriv/entries.ts", "/apps/edge-bff/terminal/src/app/lab/deriv/exhaustion.ts", "/apps/edge-bff/terminal/src/app/lab/deriv/formulas.ts", "/apps/edge-bff/terminal/src/app/lab/deriv/held.ts", "/apps/edge-bff/terminal/src/app/lab/deriv/inventory.ts", "/apps/edge-bff/terminal/src/app/lab/deriv/registry.json", "/apps/edge-bff/terminal/src/app/lab/shares/absorption.ts", "/apps/edge-bff/terminal/src/app/lab/shares/breakout.ts", "/apps/edge-bff/terminal/src/app/lab/shares/exhaustion.ts", "/apps/edge-bff/terminal/src/app/lab/shares/net.ts", "/apps/edge-bff/terminal/src/app/lab/shares/registry.json", "/apps/edge-bff/terminal/src/app/lab/shares/trapped.ts", "/apps/edge-bff/terminal/src/calc/**", "/apps/edge-bff/terminal/src/data/derivativeRows.ts", "/apps/edge-bff/terminal/src/data/flowViews.ts", "/apps/edge-bff/terminal/src/data/flowRegistry.json", "/apps/edge-bff/terminal/src/data/indRegistry.json", "/apps/edge-bff/terminal/src/lab/**", "/apps/screener-worker/src/**"] },
    healthcheck: "/health",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS", limitOverride: { containers: { memoryBytes: 4000000000 } } },
    volumeMounts: { "/data": screenerTableVolume },
    env: { OPENROUTER_API_KEY: preserve(), PORT: preserve(), SCREENER_TABLE_DIR: preserve(), SCREENER_TABLE_FILE_ORIGIN: preserve(), SCREENER_TABLE_KEY: preserve(), TERMINAL_PROXY_KEY: preserve(), TERMINAL_URL: preserve() },
  });
  // EDGE pattern worker (apps/pattern-worker; EXEC-CHART-PATTERNS CP55 B, the user 2026-12-17: "B — Worker hanya untuk halaman
  // Pattern Scan"): the Pattern Scan page's chart pattern scans, moved out of the screener-worker so the Screener's worker
  // computes no pattern. Created by the user on 2026-12-18 (RAILWAY_CHANGELOG.md; connecting a repository is the user's own
  // action, ERRORS M514); every deploy waits for the user's go. Built from branch `live` with the
  // repository root as context (as the screener-worker); its watch paths are every path its Dockerfile copies
  // (scripts/tests/test_railway_ts_patterns.py). Private network only; edge-bff (the beta) reaches it with
  // PATTERN_WORKER_URL / PATTERN_WORKER_KEY. Sleeps when idle: its /state poll pauses after PATTERN_IDLE_POLL_S without a
  // request, and edge-bff's first call wakes it (app/wake.py); only a Screen and the scans of 11:00 and 15:00 WIB call it,
  // and only when the data changed (EXEC-CHART-PATTERNS PS-R12, PS-R13); opening the page does not.
  // 4 GB and 20 vCPU, the user's, for ten threads (EXEC-CHART-PATTERNS CP247; measured: apps/pattern-worker/README.md "Memory").
  const patternWorker = service("pattern-worker", {
    source: github("rednightt33/saniti", { branch: "live", checkSuites: false, rootDirectory: "/" }),   // locked to `live`, 2026-12-27: LIVE_PROMOTION.md section 1b
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "apps/pattern-worker/Dockerfile",
      watchPatterns: ["/apps/pattern-worker/**", "/apps/backtest-worker/loader/**", "/apps/backtest-worker/src/terminal.ts", "/apps/edge-bff/backtest/src/core/**", "/apps/edge-bff/chartpatterns/src/**", "/apps/edge-bff/screener/src/core/**", "/apps/edge-bff/shared/broker-entries.ts", "/apps/edge-bff/shared/candle-pack.ts", "/apps/edge-bff/terminal/src/calc/**", "/apps/edge-bff/terminal/src/data/flowRegistry.json", "/apps/edge-bff/terminal/src/data/indRegistry.json", "/apps/edge-bff/terminal/src/lab/**", "/apps/screener-worker/package.json", "/apps/screener-worker/src/**"] },
    healthcheck: "/ready",
    healthcheckTimeout: 300,
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS", sleepApplication: true, limitOverride: { containers: { cpu: 20, memoryBytes: 4000000000 } } },
    env: { PATTERN_CACHE_DIR: preserve(), PATTERN_CACHE_DIR_BYTES: preserve(), PATTERN_DEADLINE_MS: preserve(), PATTERN_DOWNLOAD_CONCURRENCY: preserve(), PATTERN_DOWNLOAD_RETRIES: preserve(), PATTERN_FILE_ORIGIN: preserve(), PATTERN_HTTP_TIMEOUT_MS: preserve(), PATTERN_MAX_FILE_BYTES: preserve(), PATTERN_MAX_INFLATED_BYTES: preserve(), PATTERN_MAX_REFRESH_BYTES: preserve(), PATTERN_MAX_REQUEST_BYTES: preserve(), PATTERN_RETRY_BASE_MS: preserve(), PATTERN_SCANS_KEEP: preserve(), PATTERN_THREADS: preserve(), PATTERN_THREAD_HEAP_MB: preserve(), PATTERN_WORKER_KEY: preserve(), PORT: preserve(), TERMINAL_PROXY_KEY: preserve(), TERMINAL_URL: preserve() },
  });
  // EXEC-BROKER-PNL BP-SVC (the user 2026-12-05: "Jalankan servis opsi C"; deployed 2026-12-06, the user: "tidak usah tunggu
  // CI hijau, langsung deploy"): the broker-pnl-worker (apps/broker-pnl-worker, README.md "Deploy"), service
  // 19d3abbc-b739-4216-aadd-d232e357072f created with the API serviceCreate, deployed by `railway up` of a repository-root
  // layout (not GitHub-connected; its Dockerfile through RAILWAY_DOCKERFILE_PATH and dockerfilePath); healthcheck /ready;
  // restart ALWAYS; 1 GB (serviceInstanceLimitsUpdate). It sleeps when idle since UD203 (the user 2026-12-11: "Worker tidur
  // saat sepi, dan dibangunkan begitu halaman Broker P&L atau Leaderboard dibuka"; ERRORS M656): its /state poll pauses
  // after BROKER_PNL_IDLE_POLL_S (default 300) without a request, it loads each part on the first ask and answers /ready
  // without data, and edge-bff wakes it when either page opens (app/wake.py Warmer). TERMINAL_PROXY_KEY is the
  // reference ${{terminal-api.TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER}} (its own service account, UD132), never the gateway
  // key; edge-bff reaches it at http://broker-pnl-worker.railway.internal:8080 with ${{broker-pnl-worker.BROKER_PNL_WORKER_KEY}}.
  const brokerPnlWorker = service("broker-pnl-worker", {
    source: github("rednightt33/saniti", { branch: "live", checkSuites: false, rootDirectory: "/" }),   // locked to `live`, 2026-12-27: LIVE_PROMOTION.md section 1b
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "apps/broker-pnl-worker/Dockerfile", watchPatterns: ["/apps/broker-pnl-worker/**", "/apps/backtest-worker/src/terminal.ts", "/apps/edge-bff/backtest/src/core/**", "/apps/edge-bff/broker_pnl/src/model.ts", "/apps/edge-bff/broker_pnl/src/types.ts", "/apps/edge-bff/shared/broker-picker.ts", "/apps/edge-bff/shared/chart-zoom.ts", "/apps/edge-bff/shared/company-name.ts", "/apps/edge-bff/shared/fmt.ts", "/apps/edge-bff/terminal/src/calc/**", "/apps/screener-worker/src/broker.ts", "/apps/screener-worker/src/log.ts"] },
    healthcheck: "/ready",
    healthcheckTimeout: 300,
    deploy: { restartPolicyType: "ALWAYS", sleepApplication: true, limitOverride: { containers: { memoryBytes: 1000000000 } } },
    // UD207: the disk cache on its volume; RAILWAY_RUN_UID=0 lets the container (USER node) write the root-owned mount, as
    // market-web-governor does
    volumeMounts: { "/cache": brokerPnlWorkerCache },
    env: { BROKER_PNL_AGGREGATE_CACHE: preserve(), BROKER_PNL_AGGREGATE_DEADLINE_MS: preserve(), BROKER_PNL_CACHE_DIR: preserve(), BROKER_PNL_CACHE_DIR_BYTES: preserve(), BROKER_PNL_CUSTOM_CACHE: preserve(), BROKER_PNL_CUSTOM_DEADLINE_MS: preserve(), BROKER_PNL_CUSTOM_RUNNING: preserve(), BROKER_PNL_DOWNLOAD_CONCURRENCY: preserve(), BROKER_PNL_DOWNLOAD_RETRIES: preserve(), BROKER_PNL_FILE_ORIGIN: preserve(), BROKER_PNL_HTTP_TIMEOUT_MS: preserve(), BROKER_PNL_MAX_FILE_BYTES: preserve(), BROKER_PNL_MAX_INFLATED_BYTES: preserve(), BROKER_PNL_MAX_REQUEST_BYTES: preserve(), BROKER_PNL_OLD_DAYS: preserve(), BROKER_PNL_OWNER_INFLIGHT: preserve(), BROKER_PNL_OWNER_QUEUE: preserve(), BROKER_PNL_PRICE_HEAP_MB: preserve(), BROKER_PNL_QUEUE: preserve(), BROKER_PNL_RETRY_BASE_MS: preserve(), BROKER_PNL_RUNNING: preserve(), BROKER_PNL_WORKER_KEY: preserve(), RAILWAY_DOCKERFILE_PATH: preserve(), RAILWAY_RUN_UID: preserve(), TERMINAL_PROXY_KEY: preserve(), TERMINAL_URL: preserve() },
  });
  // 2026-11-19 (EXEC-MU-ACCOUNTS, the live website of the agreed beta/live design): the service "edge-bff-live"
  // (3baa0d66-41ce-4986-9b56-93b4d13a4e10) exists empty, with the custom domain app.edgefinance.id (port 8080), created
  // by the CLI; it is declared here once it gets its source and variables (RAILWAY_CHANGELOG.md 2026-11-19).
  const edgeBff = service("edge-bff", {
    source: github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/apps/edge-bff" }),   // Wait for CI off since 2026-11-23 (the user); was K10 a
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/edge-bff/**"] },
    start: "uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8080 --workers 1 --no-access-log --no-proxy-headers",
    healthcheck: "/ready",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS" },
    // 2026-11-22 (Phase 4 on the beta): EDGE_ADMIN_ORIGIN (the admin page's link in the support mail), TELEGRAM_NOTIFY_URL
    // (telegram-monitor's private /notify) and TELEGRAM_SUPPORT_SECRET (a reference to telegram-monitor's)
    // 2026-12-24 (EXEC-ALERT-TELEGRAM): TELEGRAM_ALERT_BOT_TOKEN, the token of EDGE's own alert bot, set by the user in the dashboard
    // 2026-12-28 (EXEC-STRATEGY-ENGINE UD970): TELEGRAM_STRATEGY_BOT_TOKEN, the token of the strategy signals' own bot, set by the user in the dashboard
    // UD974: BACKTEST_WORKER_URL and SCREENER_WORKER_URL are empty since 2026-12-28 and their two keys (references to the workers' own) taken off: the
    // two pages are not offered
    env: { AI_TRADER_ENGINE_KEY: preserve(), AI_TRADER_ENGINE_URL: preserve(), ALERT_WORKER_KEY: preserve(), ALERT_WORKER_URL: preserve(), BACKTEST_MAX_RESULT_BYTES: preserve(), BACKTEST_TIMEOUT_SECONDS: preserve(), BACKTEST_WORKER_URL: preserve(), BROKER_PNL_WORKER_KEY: preserve(), BROKER_PNL_WORKER_URL: preserve(), EDGE_ADMIN_ORIGIN: preserve(), EDGE_ASSET_REDIS_URL: preserve(), EDGE_CODE_SECRET: preserve(), EDGE_DATABASE_URL: preserve(), EDGE_ENVIRONMENT: preserve(), EDGE_HEARTBEAT_SECONDS: preserve(), EDGE_HOUSEKEEPING_ENABLED: preserve(), EDGE_INITIAL_PASSWORD: preserve(), EDGE_LEASE_SECONDS: preserve(), EDGE_LIVE_REDIS_URL: preserve(), EDGE_LOGIN: preserve(), EDGE_MFA_KEY: preserve(), EDGE_ORC_TIMEOUT_SECONDS: preserve(), EDGE_ORC_URL: preserve(), EDGE_OWNER: preserve(), EDGE_PASSWORD_VERIFIER: preserve(), EDGE_POLL_SECONDS: preserve(), EDGE_PUBLIC_ORIGIN: preserve(), EDGE_SECURE_COOKIE: preserve(), EDGE_SESSION_SECONDS: preserve(), EDGE_SESSION_SECRET: preserve(), EDGE_TERMINAL_URL: preserve(), EDGE_WORKER_ENABLED: preserve(), INDICATOR_WORKER_KEY: preserve(), INDICATOR_WORKER_URL: preserve(), MARKET_AI_ORC_API_KEY: preserve(), PATTERN_WORKER_KEY: preserve(), PATTERN_WORKER_URL: preserve(), PORT: preserve(), SCREENER_CONNECTOR_KEY: preserve(), SCREENER_TABLE_KEY: preserve(), SCREENER_TABLE_URL: preserve(), SCREENER_TIMEOUT_SECONDS: preserve(), SCREENER_WORKER_URL: preserve(), STRATEGY_WORKER_KEY: preserve(), STRATEGY_WORKER_URL: preserve(), TELEGRAM_ALERT_BOT_TOKEN: preserve(), TELEGRAM_NOTIFY_URL: preserve(), TELEGRAM_STRATEGY_BOT_TOKEN: preserve(), TELEGRAM_SUPPORT_SECRET: preserve(), TERMINAL_PROXY_KEY: preserve() },
  });
  // EXEC-MU-ACCOUNTS "Production environment" (user decisions 2026-11-19): the live website. A comment, not a
  // declaration, until its source is connected with the go for the live site; the service exists on Railway with its
  // variables set and no source or deployment (RAILWAY_CHANGELOG.md 2026-11-19 and 2026-11-20, option A). edge-bff above is the beta (EDGE_SITE unset = beta, EDGE_MULTIUSER off, the admin
  // only); only the website is doubled, every other service and the database are shared. Rules the code holds
  // (apps/edge-bff/app/config.py validate): EDGE_SITE=live needs EDGE_MULTIUSER=true, the beta refuses it, the live site
  // runs no AI job loop, and the email mode is resend (log is for EDGE_ENVIRONMENT=local only). Its settings follow,
  // written as the body of its service() call once it is created (the call itself is not written here: this file's
  // readers, such as apps/terminal-api/tests/test_api.py, take every service call in it, a comment's too, for a
  // declared service).
  // edge-bff-live:
  //   // its own branch: "push ke live" moves `live` to a version every suite passed on the beta (EXEC.md detail 3)
  //   source: github("rednightt33/saniti", { branch: "live", checkSuites: true, rootDirectory: "/apps/edge-bff" }),
  //   build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/edge-bff/**"] },
  //   start: "uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8080 --workers 1 --no-access-log --no-proxy-headers",
  //   healthcheck: "/ready",              // 503 until the start-up steps ran and the loops started (ERRORS R2-3)
  //   healthcheckTimeout: 120,
  //   replicas: { "sfo": 1 },             // one process, as edge-bff (README: the per-process caches)
  //   deploy: { restartPolicyType: "ALWAYS" },
  //   env: {
  //     EDGE_SITE: "live", EDGE_MULTIUSER: "true",
  //     EDGE_PUBLIC_ORIGIN: "https://app.edgefinance.id",     // the one origin a write is accepted from
  //     EDGE_EMAIL_MODE: "resend", RESEND_API_KEY: preserve(), EDGE_EMAIL_FROM: preserve(), RESEND_WEBHOOK_SECRET: preserve(),
  //     // ERRORS R2-8, R2-26: secrets that key rows of the shared tables (throttle and CSRF, email codes, the one TOTP
  //     // row per user) hold edge-bff's values, as Railway references, so one rotation reaches both sites
  //     EDGE_SESSION_SECRET: "${{edge-bff.EDGE_SESSION_SECRET}}", EDGE_CODE_SECRET: "${{edge-bff.EDGE_CODE_SECRET}}",
  //     EDGE_MFA_KEY: "${{edge-bff.EDGE_MFA_KEY}}",
  //     // user #1 is one account for both sites: the same owner, login and environment verifier
  //     EDGE_OWNER: "${{edge-bff.EDGE_OWNER}}", EDGE_LOGIN: "${{edge-bff.EDGE_LOGIN}}",
  //     EDGE_PASSWORD_VERIFIER: "${{edge-bff.EDGE_PASSWORD_VERIFIER}}",
  //     // the shared services and the database (edge_bff_login: two pools of 6 of its 20 connections)
  //     EDGE_DATABASE_URL: "${{edge-bff.EDGE_DATABASE_URL}}", EDGE_ENVIRONMENT: "${{edge-bff.EDGE_ENVIRONMENT}}",
  //     // no EDGE_ORC_URL and no MARKET_AI_ORC_API_KEY: the live site has no AI and refuses both (3c check C3-15)
  //     EDGE_TERMINAL_URL: "${{edge-bff.EDGE_TERMINAL_URL}}", TERMINAL_PROXY_KEY: "${{edge-bff.TERMINAL_PROXY_KEY}}",
  //     BACKTEST_WORKER_URL: "${{edge-bff.BACKTEST_WORKER_URL}}", BACKTEST_WORKER_KEY: "${{edge-bff.BACKTEST_WORKER_KEY}}",
  //     BACKTEST_TIMEOUT_SECONDS: "${{edge-bff.BACKTEST_TIMEOUT_SECONDS}}",
  //     BACKTEST_MAX_RESULT_BYTES: "${{edge-bff.BACKTEST_MAX_RESULT_BYTES}}",
  //     SCREENER_WORKER_URL: "${{edge-bff.SCREENER_WORKER_URL}}", SCREENER_WORKER_KEY: "${{edge-bff.SCREENER_WORKER_KEY}}",
  //     SCREENER_TIMEOUT_SECONDS: "${{edge-bff.SCREENER_TIMEOUT_SECONDS}}",
  //     // the loops: EDGE_AI_WORKER_ENABLED unset (off on the live site), the backtest loop (its own site's jobs), the
  //     // email sender and the hourly housekeeping on; once this site runs, edge-bff (the beta) gets
  //     // EDGE_HOUSEKEEPING_ENABLED=false, so the live site is the housekeeping's one owner
  //     // track guest (decisions of 2026-11-19): EDGE_GUESTS and EDGE_PRELAUNCH unset (both on for the live site:
  //     // visitors open the Terminal, registration is closed and only the admin and test accounts sign in); at the
  //     // launch EDGE_PRELAUNCH: "false". EDGE_UPGRADE_CONTACT: the upgrade box's contact (plain text; unset: "comes soon")
  //     PORT: "8080",
  //   },
  // ERRORS M513 D3/S8 (2026-11-20): edge-bff-live, the live website (app.edgefinance.id), switched on 2026-11-20 with the
  // user's go (EXEC.md option A); the beta's build and deploy settings; its variables as set (preserve(); the values:
  // RAILWAY_CHANGELOG.md 2026-11-20). 2026-11-22, at the promotion that carries the contact-support panel:
  // TELEGRAM_NOTIFY_URL and TELEGRAM_SUPPORT_SECRET (references to telegram-monitor's), EDGE_ADMIN_ORIGIN (the beta). The live admin's login variables live on orc-test-runner (EXEC option A).
  const edgeBffLive = service("edge-bff-live", {
    // its own branch: `live` moves to a version the beta ran first (EXEC.md option A); deploys waited for CI (K10 a) until 2026-11-23, when the user turned
    // Wait for CI off here, on edge-bff and on screener-worker; live's comes back near the launch (EXEC-MU-ACCOUNTS).
    // Connected by the user in the dashboard (ERRORS M514: an agent session's project token may not connect a repository).
    source: github("rednightt33/saniti", { branch: "live", checkSuites: false, rootDirectory: "/apps/edge-bff" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/edge-bff/**"] },
    start: "uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8080 --workers 1 --no-access-log --no-proxy-headers",
    healthcheck: "/ready",
    healthcheckTimeout: 120,
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS" },
    env: { ALERT_WORKER_KEY: preserve(), ALERT_WORKER_URL: preserve(), BACKTEST_MAX_RESULT_BYTES: preserve(), BACKTEST_TIMEOUT_SECONDS: preserve(), BROKER_PNL_WORKER_KEY: preserve(), BROKER_PNL_WORKER_URL: preserve(), EDGE_ADMIN_ORIGIN: preserve(), EDGE_CODE_SECRET: preserve(), EDGE_DATABASE_URL: preserve(), EDGE_EMAIL_FROM: preserve(), EDGE_EMAIL_MODE: preserve(), EDGE_ENVIRONMENT: preserve(), EDGE_LIVE_REDIS_URL: preserve(), EDGE_LOGIN: preserve(), EDGE_MFA_KEY: preserve(), EDGE_MULTIUSER: preserve(), EDGE_OWNER: preserve(), EDGE_PASSWORD_VERIFIER: preserve(), EDGE_PRELAUNCH: preserve(), EDGE_PUBLIC_ORIGIN: preserve(), EDGE_SESSION_SECRET: preserve(), EDGE_SITE: preserve(), EDGE_TERMINAL_URL: preserve(), PATTERN_WORKER_KEY: preserve(), PATTERN_WORKER_URL: preserve(), PORT: preserve(), RESEND_API_KEY: preserve(), SCREENER_TABLE_KEY: preserve(), SCREENER_TABLE_URL: preserve(), SCREENER_TIMEOUT_SECONDS: preserve(), TELEGRAM_ALERT_BOT_TOKEN: preserve(), TELEGRAM_NOTIFY_URL: preserve(), TELEGRAM_SUPPORT_SECRET: preserve(), TERMINAL_PROXY_KEY: preserve() },
  });
  const aiDataCoverage = service("ai-data-coverage", {
    source: github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/apps/ai-data-coverage" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/ai-data-coverage/**"] },
    start: "python coverage_job.py --mode nightly",
    replicas: { "sfo": 1 },
    deploy: { cronSchedule: "30 0,10 * * *", restartPolicyType: "NEVER" },
    env: { DATABASE_URL: preserve() },
  });
  const feature01Worker = service("feature-01-worker", {
    source: github("rednightt33/saniti", { checkSuites: false, rootDirectory: "/apps/feature-01-worker" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/feature-01-worker/**"] },
    start: "python worker.py",
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS" },
    env: { DATABASE_URL: preserve() },
  });
  const fixedIncomePriceCron = service("fixed-income-price-cron", {
    source: saniti,
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile", watchPatterns: ["/apps/fixed-income-price-cron/**"] },
    start: "python fixed_income_update.py --market ID --mode daily",
    replicas: { "sfo": 1 },
    deploy: { cronSchedule: "0 10 * * *", restartPolicyType: "NEVER" },
    env: { DATABASE_URL: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve(), TRADINGVIEW_VERIFY_TLS: preserve() },
  });
  const dbOpsRunner = service("db-ops-runner", {
    source: image("ghcr.io/railwayapp/function-bun:1.4.4"),
    start: "./run.sh aW1wb3J0IHsgU1FMIH0gZnJvbSAiYnVuIjsKCmNvbnN0IGRiID0gbmV3IFNRTChCdW4uZW52LkRBVEFCQVNFX1VSTCEpOwoKaW50ZXJmYWNlIFRhYmxlIHsKICBzY2hlbWFfbmFtZTogc3RyaW5nOwogIHRhYmxlX25hbWU6IHN0cmluZzsKICB0YWJsZV9jb21tZW50OiBzdHJpbmcgfCBudWxsOwogIHJlbGtpbmQ6IHN0cmluZzsKICBlc3RpbWF0ZWRfcm93czogbnVtYmVyOwp9CgppbnRlcmZhY2UgQ29sdW1uIHsKICBzY2hlbWFfbmFtZTogc3RyaW5nOwogIHRhYmxlX25hbWU6IHN0cmluZzsKICBvcmRpbmFsX3Bvc2l0aW9uOiBudW1iZXI7CiAgY29sdW1uX25hbWU6IHN0cmluZzsKICBkYXRhX3R5cGU6IHN0cmluZzsKICBudWxsYWJsZTogYm9vbGVhbjsKICBjb2x1bW5fZGVmYXVsdDogc3RyaW5nIHwgbnVsbDsKICBpZGVudGl0eTogYm9vbGVhbjsKICBnZW5lcmF0ZWQ6IGJvb2xlYW47CiAgY29sdW1uX2NvbW1lbnQ6IHN0cmluZyB8IG51bGw7Cn0KCmludGVyZmFjZSBDb25zdHJhaW50IHsKICBzY2hlbWFfbmFtZTogc3RyaW5nOwogIHRhYmxlX25hbWU6IHN0cmluZzsKICBjb25zdHJhaW50X25hbWU6IHN0cmluZzsKICBjb25zdHJhaW50X3R5cGU6IHN0cmluZzsKICBsb2NhbF9jb2x1bW5zOiBzdHJpbmdbXTsKICByZWZlcmVuY2VkX3NjaGVtYTogc3RyaW5nIHwgbnVsbDsKICByZWZlcmVuY2VkX3RhYmxlOiBzdHJpbmcgfCBudWxsOwogIHJlZmVyZW5jZWRfY29sdW1uczogc3RyaW5nW10gfCBudWxsOwogIGRlZmluaXRpb246IHN0cmluZzsKfQoKaW50ZXJmYWNlIEluZGV4IHsKICBzY2hlbWFfbmFtZTogc3RyaW5nOwogIHRhYmxlX25hbWU6IHN0cmluZzsKICBpbmRleF9uYW1lOiBzdHJpbmc7CiAgaW5kZXhfZGVmaW5pdGlvbjogc3RyaW5nOwp9Cgphc3luYyBmdW5jdGlvbiBtYWluKCkgewogIHRyeSB7CiAgICAvLyBGZXRjaCB0YWJsZXMKICAgIGNvbnN0IHRhYmxlcyA9IGF3YWl0IGRiYAogICAgICBTRUxFQ1QKICAgICAgICBuLm5zcG5hbWUgYXMgc2NoZW1hX25hbWUsCiAgICAgICAgYy5yZWxuYW1lIGFzIHRhYmxlX25hbWUsCiAgICAgICAgb2JqX2Rlc2NyaXB0aW9uKGMub2lkLCAncGdfY2xhc3MnKSBhcyB0YWJsZV9jb21tZW50LAogICAgICAgIGMucmVsa2luZCwKICAgICAgICBjLnJlbHR1cGxlczo6YmlnaW50IGFzIGVzdGltYXRlZF9yb3dzCiAgICAgIEZST00gcGdfY2xhc3MgYwogICAgICBKT0lOIHBnX25hbWVzcGFjZSBuIE9OIGMucmVsbmFtZXNwYWNlID0gbi5vaWQKICAgICAgV0hFUkUgYy5yZWxraW5kIElOICgncicsICdwJykKICAgICAgICBBTkQgbi5uc3BuYW1lIE5PVCBJTiAoJ3BnX2NhdGFsb2cnLCAnaW5mb3JtYXRpb25fc2NoZW1hJywgJ3BnX3RvYXN0JywgJ2NhdGFsb2cnKQogICAgICAgIEFORCBjLnJlbG5hbWUgTk9UIExJS0UgJ3BnX3RvYXN0JScKICAgICAgICBBTkQgYy5yZWxuYW1lIE5PVCBMSUtFICdwZ190ZW1wJScKICAgICAgT1JERVIgQlkgbi5uc3BuYW1lLCBjLnJlbG5hbWUKICAgIGA7CgogICAgLy8gRmV0Y2ggY29sdW1ucwogICAgY29uc3QgY29sdW1ucyA9IGF3YWl0IGRiYAogICAgICBTRUxFQ1QKICAgICAgICBuLm5zcG5hbWUgYXMgc2NoZW1hX25hbWUsCiAgICAgICAgYy5yZWxuYW1lIGFzIHRhYmxlX25hbWUsCiAgICAgICAgYS5hdHRudW0gYXMgb3JkaW5hbF9wb3NpdGlvbiwKICAgICAgICBhLmF0dG5hbWUgYXMgY29sdW1uX25hbWUsCiAgICAgICAgZm9ybWF0X3R5cGUoYS5hdHR0eXBpZCwgYS5hdHR0eXBtb2QpIGFzIGRhdGFfdHlwZSwKICAgICAgICBOT1QgYS5hdHRub3RudWxsIGFzIG51bGxhYmxlLAogICAgICAgIHBnX2dldF9leHByKGQuYWRiaW4sIGQuYWRyZWxpZCkgYXMgY29sdW1uX2RlZmF1bHQsCiAgICAgICAgYS5hdHRpZGVudGl0eSAhPSAnJyBhcyBpZGVudGl0eSwKICAgICAgICBhLmF0dGdlbmVyYXRlZCAhPSAnJyBhcyBnZW5lcmF0ZWQsCiAgICAgICAgY29sX2Rlc2NyaXB0aW9uKGMub2lkLCBhLmF0dG51bSkgYXMgY29sdW1uX2NvbW1lbnQKICAgICAgRlJPTSBwZ19hdHRyaWJ1dGUgYQogICAgICBKT0lOIHBnX2NsYXNzIGMgT04gYS5hdHRyZWxpZCA9IGMub2lkCiAgICAgIEpPSU4gcGdfbmFtZXNwYWNlIG4gT04gYy5yZWxuYW1lc3BhY2UgPSBuLm9pZAogICAgICBMRUZUIEpPSU4gcGdfYXR0cmRlZiBkIE9OIGQuYWRyZWxpZCA9IGMub2lkIEFORCBkLmFkbnVtID0gYS5hdHRudW0KICAgICAgV0hFUkUgYy5yZWxraW5kIElOICgncicsICdwJykKICAgICAgICBBTkQgbi5uc3BuYW1lIE5PVCBJTiAoJ3BnX2NhdGFsb2cnLCAnaW5mb3JtYXRpb25fc2NoZW1hJywgJ3BnX3RvYXN0JywgJ2NhdGFsb2cnKQogICAgICAgIEFORCBjLnJlbG5hbWUgTk9UIExJS0UgJ3BnX3RvYXN0JScKICAgICAgICBBTkQgYy5yZWxuYW1lIE5PVCBMSUtFICdwZ190ZW1wJScKICAgICAgICBBTkQgYS5hdHRudW0gPiAwCiAgICAgICAgQU5EIE5PVCBhLmF0dGlzZHJvcHBlZAogICAgICBPUkRFUiBCWSBuLm5zcG5hbWUsIGMucmVsbmFtZSwgYS5hdHRudW0KICAgIGA7CgogICAgLy8gRmV0Y2ggY29uc3RyYWludHMgd2l0aCBjb3JyZWxhdGVkIHN1YnF1ZXJpZXMgZm9yIGNvbHVtbiByZXNvbHV0aW9uCiAgICBjb25zdCBjb25zdHJhaW50cyA9IGF3YWl0IGRiYAogICAgICBTRUxFQ1QKICAgICAgICBuLm5zcG5hbWUgYXMgc2NoZW1hX25hbWUsCiAgICAgICAgYy5yZWxuYW1lIGFzIHRhYmxlX25hbWUsCiAgICAgICAgY29uLmNvbm5hbWUgYXMgY29uc3RyYWludF9uYW1lLAogICAgICAgIGNvbi5jb250eXBlIGFzIGNvbnN0cmFpbnRfdHlwZSwKICAgICAgICBBUlJBWSgKICAgICAgICAgIFNFTEVDVCBhLmF0dG5hbWUKICAgICAgICAgIEZST00gdW5uZXN0KGNvbi5jb25rZXkpIFdJVEggT1JESU5BTElUWSBBUyBrKGF0dG51bSwgb3JkKQogICAgICAgICAgSk9JTiBwZ19hdHRyaWJ1dGUgYSBPTiBhLmF0dHJlbGlkPWNvbi5jb25yZWxpZCBBTkQgYS5hdHRudW09ay5hdHRudW0KICAgICAgICAgIE9SREVSIEJZIGsub3JkCiAgICAgICAgKSBBUyBsb2NhbF9jb2x1bW5zLAogICAgICAgIHJuLm5zcG5hbWUgYXMgcmVmZXJlbmNlZF9zY2hlbWEsCiAgICAgICAgcmMucmVsbmFtZSBhcyByZWZlcmVuY2VkX3RhYmxlLAogICAgICAgIENBU0UgV0hFTiBjb24uY29udHlwZT0nZicgVEhFTgogICAgICAgICAgQVJSQVkoCiAgICAgICAgICAgIFNFTEVDVCBhLmF0dG5hbWUKICAgICAgICAgICAgRlJPTSB1bm5lc3QoY29uLmNvbmZrZXkpIFdJVEggT1JESU5BTElUWSBBUyBrKGF0dG51bSwgb3JkKQogICAgICAgICAgICBKT0lOIHBnX2F0dHJpYnV0ZSBhIE9OIGEuYXR0cmVsaWQ9Y29uLmNvbmZyZWxpZCBBTkQgYS5hdHRudW09ay5hdHRudW0KICAgICAgICAgICAgT1JERVIgQlkgay5vcmQKICAgICAgICAgICkKICAgICAgICBFTFNFIE5VTEwgRU5EIEFTIHJlZmVyZW5jZWRfY29sdW1ucywKICAgICAgICBwZ19nZXRfY29uc3RyYWludGRlZihjb24ub2lkKSBhcyBkZWZpbml0aW9uCiAgICAgIEZST00gcGdfY29uc3RyYWludCBjb24KICAgICAgSk9JTiBwZ19jbGFzcyBjIE9OIGNvbi5jb25yZWxpZCA9IGMub2lkCiAgICAgIEpPSU4gcGdfbmFtZXNwYWNlIG4gT04gYy5yZWxuYW1lc3BhY2UgPSBuLm9pZAogICAgICBMRUZUIEpPSU4gcGdfY2xhc3MgcmMgT04gcmMub2lkID0gY29uLmNvbmZyZWxpZAogICAgICBMRUZUIEpPSU4gcGdfbmFtZXNwYWNlIHJuIE9OIHJuLm9pZCA9IHJjLnJlbG5hbWVzcGFjZQogICAgICBXSEVSRSBjb24uY29udHlwZSBJTiAoJ3AnLCAndScsICdmJykKICAgICAgICBBTkQgbi5uc3BuYW1lIE5PVCBJTiAoJ3BnX2NhdGFsb2cnLCAnaW5mb3JtYXRpb25fc2NoZW1hJywgJ3BnX3RvYXN0JywgJ2NhdGFsb2cnKQogICAgICAgIEFORCBjLnJlbG5hbWUgTk9UIExJS0UgJ3BnX3RvYXN0JScKICAgICAgICBBTkQgYy5yZWxuYW1lIE5PVCBMSUtFICdwZ190ZW1wJScKICAgICAgT1JERVIgQlkgbi5uc3BuYW1lLCBjLnJlbG5hbWUsIGNvbi5jb25uYW1lCiAgICBgOwoKICAgIC8vIEZldGNoIGluZGV4ZXMKICAgIGNvbnN0IGluZGV4ZXMgPSBhd2FpdCBkYmAKICAgICAgU0VMRUNUCiAgICAgICAgc2NoZW1hbmFtZSBhcyBzY2hlbWFfbmFtZSwKICAgICAgICB0YWJsZW5hbWUgYXMgdGFibGVfbmFtZSwKICAgICAgICBpbmRleG5hbWUgYXMgaW5kZXhfbmFtZSwKICAgICAgICBpbmRleGRlZiBhcyBpbmRleF9kZWZpbml0aW9uCiAgICAgIEZST00gcGdfaW5kZXhlcwogICAgICBXSEVSRSBzY2hlbWFuYW1lIE5PVCBJTiAoJ3BnX2NhdGFsb2cnLCAnaW5mb3JtYXRpb25fc2NoZW1hJywgJ3BnX3RvYXN0JywgJ2NhdGFsb2cnKQogICAgICAgIEFORCB0YWJsZW5hbWUgTk9UIExJS0UgJ3BnX3RvYXN0JScKICAgICAgICBBTkQgdGFibGVuYW1lIE5PVCBMSUtFICdwZ190ZW1wJScKICAgICAgT1JERVIgQlkgc2NoZW1hbmFtZSwgdGFibGVuYW1lLCBpbmRleG5hbWUKICAgIGA7CgogICAgLy8gQnVpbGQgZmluYWwgY2F0YWxvZyBvYmplY3QKICAgIGNvbnN0IGNhdGFsb2cgPSB7CiAgICAgIHRhYmxlczogdGFibGVzLm1hcCgodDogYW55KSA9PiAoewogICAgICAgIHNjaGVtYV9uYW1lOiB0LnNjaGVtYV9uYW1lLAogICAgICAgIHRhYmxlX25hbWU6IHQudGFibGVfbmFtZSwKICAgICAgICB0YWJsZV9jb21tZW50OiB0LnRhYmxlX2NvbW1lbnQsCiAgICAgICAgcmVsa2luZDogdC5yZWxraW5kLAogICAgICAgIGVzdGltYXRlZF9yb3dzOiBOdW1iZXIodC5lc3RpbWF0ZWRfcm93cyksCiAgICAgIH0pKSwKICAgICAgY29sdW1uczogY29sdW1ucy5tYXAoKGM6IGFueSkgPT4gKHsKICAgICAgICBzY2hlbWFfbmFtZTogYy5zY2hlbWFfbmFtZSwKICAgICAgICB0YWJsZV9uYW1lOiBjLnRhYmxlX25hbWUsCiAgICAgICAgb3JkaW5hbF9wb3NpdGlvbjogYy5vcmRpbmFsX3Bvc2l0aW9uLAogICAgICAgIGNvbHVtbl9uYW1lOiBjLmNvbHVtbl9uYW1lLAogICAgICAgIGRhdGFfdHlwZTogYy5kYXRhX3R5cGUsCiAgICAgICAgbnVsbGFibGU6IGMubnVsbGFibGUsCiAgICAgICAgY29sdW1uX2RlZmF1bHQ6IGMuY29sdW1uX2RlZmF1bHQsCiAgICAgICAgaWRlbnRpdHk6IGMuaWRlbnRpdHksCiAgICAgICAgZ2VuZXJhdGVkOiBjLmdlbmVyYXRlZCwKICAgICAgICBjb2x1bW5fY29tbWVudDogYy5jb2x1bW5fY29tbWVudCwKICAgICAgfSkpLAogICAgICBjb25zdHJhaW50czogY29uc3RyYWludHMubWFwKChjb246IGFueSkgPT4gKHsKICAgICAgICBzY2hlbWFfbmFtZTogY29uLnNjaGVtYV9uYW1lLAogICAgICAgIHRhYmxlX25hbWU6IGNvbi50YWJsZV9uYW1lLAogICAgICAgIGNvbnN0cmFpbnRfbmFtZTogY29uLmNvbnN0cmFpbnRfbmFtZSwKICAgICAgICBjb25zdHJhaW50X3R5cGU6IGNvbi5jb25zdHJhaW50X3R5cGUsCiAgICAgICAgbG9jYWxfY29sdW1uczogY29uLmxvY2FsX2NvbHVtbnMgfHwgW10sCiAgICAgICAgcmVmZXJlbmNlZF9zY2hlbWE6IGNvbi5yZWZlcmVuY2VkX3NjaGVtYSwKICAgICAgICByZWZlcmVuY2VkX3RhYmxlOiBjb24ucmVmZXJlbmNlZF90YWJsZSwKICAgICAgICByZWZlcmVuY2VkX2NvbHVtbnM6IGNvbi5yZWZlcmVuY2VkX2NvbHVtbnMsCiAgICAgICAgZGVmaW5pdGlvbjogY29uLmRlZmluaXRpb24sCiAgICAgIH0pKSwKICAgICAgaW5kZXhlczogaW5kZXhlcy5tYXAoKGk6IGFueSkgPT4gKHsKICAgICAgICBzY2hlbWFfbmFtZTogaS5zY2hlbWFfbmFtZSwKICAgICAgICB0YWJsZV9uYW1lOiBpLnRhYmxlX25hbWUsCiAgICAgICAgaW5kZXhfbmFtZTogaS5pbmRleF9uYW1lLAogICAgICAgIGluZGV4X2RlZmluaXRpb246IGkuaW5kZXhfZGVmaW5pdGlvbiwKICAgICAgfSkpLAogICAgfTsKCiAgICAvLyBTZXJpYWxpemUgd2l0aCBCaWdJbnQgaGFuZGxpbmcKICAgIGNvbnN0IGpzb25TdHIgPSBKU09OLnN0cmluZ2lmeShjYXRhbG9nLCAoa2V5LCB2YWx1ZSkgPT4gewogICAgICBpZiAodHlwZW9mIHZhbHVlID09PSAnYmlnaW50JykgewogICAgICAgIHJldHVybiB2YWx1ZS50b1N0cmluZygpOwogICAgICB9CiAgICAgIHJldHVybiB2YWx1ZTsKICAgIH0pOwoKICAgIC8vIEJhc2U2NCBlbmNvZGUgYW5kIGNodW5rIChtYXggNzAwMCBjaGFycyBwZXIgY2h1bmspCiAgICBjb25zdCBiYXNlNjQgPSBCdWZmZXIuZnJvbShqc29uU3RyKS50b1N0cmluZygnYmFzZTY0Jyk7CiAgICBjb25zdCBjaHVua1NpemUgPSA3MDAwOwogICAgY29uc3QgY2h1bmtzID0gW107CiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGJhc2U2NC5sZW5ndGg7IGkgKz0gY2h1bmtTaXplKSB7CiAgICAgIGNodW5rcy5wdXNoKGJhc2U2NC5zbGljZShpLCBpICsgY2h1bmtTaXplKSk7CiAgICB9CgogICAgLy8gTG9nIGNodW5rcwogICAgY29uc3QgdG90YWxDaHVua3MgPSBjaHVua3MubGVuZ3RoOwogICAgZm9yIChsZXQgaSA9IDA7IGkgPCBjaHVua3MubGVuZ3RoOyBpKyspIHsKICAgICAgY29uc29sZS5sb2coYENBVEFMT0dfTUVUQTo6JHtpfTo6JHt0b3RhbENodW5rc306OiR7Y2h1bmtzW2ldfWApOwogICAgfQoKICAgIC8vIExvZyBzdW1tYXJ5CiAgICBjb25zb2xlLmxvZygKICAgICAgYENBVEFMT0dfTUVUQV9TVU1NQVJZOjoke2NhdGFsb2cudGFibGVzLmxlbmd0aH06OiR7Y2F0YWxvZy5jb2x1bW5zLmxlbmd0aH06OiR7Y2F0YWxvZy5jb25zdHJhaW50cy5sZW5ndGh9Ojoke2NhdGFsb2cuaW5kZXhlcy5sZW5ndGh9YAogICAgKTsKICB9IGNhdGNoIChlcnJvcikgewogICAgY29uc29sZS5lcnJvcignTWV0YWRhdGEgaW5zcGVjdGlvbiBmYWlsZWQ6JywgZXJyb3IpOwogICAgcHJvY2Vzcy5leGl0KDEpOwogIH0KfQoKYXdhaXQgbWFpbigpOwo=",
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "NEVER" },
    env: { DATABASE_URL: preserve() },
  });

  // EXEC-PG-EVICT (UD206, ERRORS M660, M443; user go 2026-12-12: "Go bangun opsi A, restart terjadwal dimatikan"): every
  // 30 minutes drops the page cache billed as Postgres memory through public.evict_file_cache(), no restart
  // (scripts/restart_postgres.py --cron, EVICT_SCHEDULE, the same value in apps/postgres-memory-cron/railway.json); the
  // scheduled restart of EXEC-PG-RESTART-CRON is gone. Telegram "Restart Postgres" (Run Now) restarts once no job runs.
  // Deployed by CLI upload (apps/postgres-memory-cron/deploy.sh), not GitHub-connected.
  const postgresMemoryCron = service("postgres-memory-cron", {
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    replicas: { "sfo": 1 },
    deploy: { cronSchedule: "15,45 * * * *", restartPolicyType: "NEVER" },
    env: { DATABASE_URL: preserve(), PG_RESTART_MODE: preserve(), RAILWAY_RESTART_TOKEN: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve() },
  });

  // 2026-12-14 EXEC-IDX-REDIS-PILOT 1.7 (the user: "Opsi A."): the live prices' Redis from Railway's Redis template
  // (redis:8.2, saved to its volume every 60 s, private network only, no TCP proxy) and the worker that fills it from
  // TradingView (apps/idx-redis-worker, CLI upload, its railway.json: one replica, always restarted). The sites read Redis
  // as the worker's read-only user (edge-bff EDGE_LIVE_REDIS_URL); the worker reads the database as idx_redis_worker_login.
  const redisVolume = volume("redis-volume", { region: "sfo" });
  const Redis = service("Redis", {
    source: image("redis:8.2"),
    start: "/bin/sh -c \"rm -rf $RAILWAY_VOLUME_MOUNT_PATH/lost+found/ && exec docker-entrypoint.sh redis-server --requirepass $REDIS_PASSWORD --save 60 1 --dir $RAILWAY_VOLUME_MOUNT_PATH\"",
    replicas: { "sfo": 1 },
    volumeMounts: { "/data": redisVolume },
    env: { REDISHOST: preserve(), REDISPASSWORD: preserve(), REDISPORT: preserve(), REDISUSER: preserve(), REDIS_PASSWORD: preserve(), REDIS_URL: preserve() },
  });
  const idxRedisWorker = service("idx-redis-worker", {
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    replicas: { "sfo": 1 },
    deploy: { restartPolicyType: "ALWAYS" },
    env: { DATABASE_URL: preserve(), IDX_REDIS_WORKER_DB_PASSWORD: preserve(), REDIS_READER_PASSWORD: preserve(), REDIS_READER_USER: preserve(), REDIS_URL: preserve(), TELEGRAM_NOTIFY_SECRET: preserve(), TELEGRAM_NOTIFY_URL: preserve() },
  });

  return project("lucid-patience", {
    resources: [aiGateway, aiTraderEngine, assetIndicatorWorker, strategyWorker, PostgresAssets, assetPriceLoader, assetDerivativeFeed, assetPriceCron, assetPublisher, RedisAssets, assetRedisWorker, Redis, terminalApiLive, idxRedisWorker, redisVolume, brokerPnlWorker, brokerPnlWorkerCache, edgeBffLive, idxIntradayCron, orcTestRunner, marketSqlGovernor, marketWebGovernor, fixedIncomePriceUsRecoveryCron, marketPythonSandbox, fixedIncomePriceUsCron, marketAiOrc, idxPriceCron, pgweb, PostgresE8GM, terminalPublisher, telegramTrigger, webGovernorTestRunner, marketAuditStore, fixedIncomePriceRecoveryCron, telegramMonitor, idxPriceRecoveryCron, terminalApi, feature04Worker, Postgres, stockbitUpdater, backtestWorker, alertWorker, screenerWorker, screenerTable, screenerTableVolume, patternWorker, edgeBff, aiDataCoverage, feature01Worker, fixedIncomePriceCron, dbOpsRunner, postgresMemoryCron, postgresVolumeThQL, postgresVolume, stockbitUpdaterVolume, fixedIncomeRepairEvidence, marketPythonSandboxData, postgresVolumeOz3T, marketWebGovernorData, marketSqlDatasets, marketAiConversationOutputs, terminalDisplay, marketAiAuditArtifacts],
  });
});
