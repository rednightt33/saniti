# ai-gateway: the one door of the AI traders (EXEC-AI-TRADER stage 2)

**Deployed in `dev`** since 2026-12-28 (RAILWAY_CHANGELOG.md): `https://ai-gateway-dev-6ffdfe82.up.railway.app`. One AI is connected (`claude-1`), by the user's connector; its first call on real data: EXEC.md "Status tahap 2".

An AI trader is a scheduled task of a Claude account: every call is a new session that remembers nothing and reaches nothing of EDGE. This service is what it reaches. It reads the market through
`asset-indicator-worker` and keeps the trader's memory in the database. It places no order, moves no money and calls no model.

## What an AI can do

One key per trader, two ways in:
- **`POST /mcp`**: the tools, as a connector of the Claude account (Model Context Protocol, both its forms: with `initialize` and without).
- **`GET /data/history.csv?experiment=&ticker=`**: the past data of an experiment, for the code the AI runs in its own session. 11,556 candles with 6 indicators are 1.7 MB and never pass through the AI's reading.

| Tool | |
|---|---|
| `read_market` | every coin in a few lines, about 12,000 characters |
| `read_sheet` | every indicator of one coin on up to 3 timeframes, about 13,000 characters each |
| `list_indicators` | the keys and outputs, or one of them explained |
| `read_recent` | the last candles with up to 6 indicators |
| `read_journal` | its strategies, experiments, decisions and notes |
| `write_note` | keeps something for the next call |
| `register_experiment` | an idea and its rules, before any past data is handed out |
| `finish_experiment` | how it ended, once |
| `save_strategy` | a strategy, or its next version with the reason |
| `submit_decision` | open, close, adjust or wait, with the reasons and when to be called again |

## What the service holds to, not the instructions

- **Who writes** comes from the key (`app/door.py`). No tool has a parameter for it, and every statement names it.
- **No past data without a registered experiment** (`app/main.py` `history`): of its own, open, and only its coins, timeframe and indicators. So the number of ideas tried is known, and with it how many would look good by chance.
- **Nothing written is changed**: the database login may SELECT and INSERT, never UPDATE or DELETE (migration `20261228_100`). A strategy changes by a new version, an experiment ends once.
- **The price of a decision** is read by the gateway at that moment. An `open` needs fresh candles, a saved strategy in force, a stop and target on the right side, at most `AI_TRADER_MAX_RISK_PCT` at risk and a stop farther away than the cost of the trade (`app/checks.py`). Size, open
  positions and the day's loss are the engine's (stage 3).
- **What exists** (coins, timeframes, indicators, outputs) is asked of `asset-indicator-worker` at run time: a new one is known here without a change. A wake condition is checked against it, so the engine can read it later.
- **Every use is written down** in `ai_trader.call`: the tool, the refusal, the time, and how many characters were read, which is what costs the subscription's quota.

## Safety

- It stands on the public internet, because Claude's servers call it. A key is at least 43 random characters, compared in constant time before the body is read; 20 wrong ones a minute from one address, then 429; 120 calls a minute per trader; 256 KB per request. `/health` is open and says only whether the
  database answers.
- Claude's connector sends the key as a fixed header, `Authorization: Bearer <key>` (claude.com/docs/connectors/building/authentication, read 2026-12-28: static headers work for a custom connector on every plan; to change one, the connector is removed and added again).
- What a stolen key gives: reading indicators, and false rows under that trader's name. No order, no account, no other trader's rows, no key of another service. Changing `AI_TRADER_KEY_<NAME>` ends it.
- It is the only holder of its database login and of a copy of `INDICATOR_WORKER_KEY`; neither is ever in an answer or a log line. A failure inside is answered without its reason and logged by its kind.

## Settings

`app/config.py` lists every variable: `AI_GATEWAY_DATABASE_URL`, `INDICATOR_WORKER_URL`, `INDICATOR_WORKER_KEY`, one `AI_TRADER_KEY_<NAME>` per trader, optional `AI_TRADER_MAX_RISK_PCT` (1).

## Tests

`python -m pytest tests` with `AI_TRADER_TEST_POSTGRES_URL` naming a PostgreSQL where databases may be made (CI: `.github/workflows/backend-tests.yml`, job `ai-gateway`): a real server, the migration itself, the protocol's own client in both forms, two traders. The indicator service is made up there
(`tests/fake_worker.py`). On 2026-12-28 the whole chain also ran once with the real `asset-indicator-worker` on Binance's candles of BTC, HYPE and PEPE: every tool, two files of history, the longest answer 40 ms and a file 0.3 s.

After a deploy: `verification/ai_trader/stage2/outside_check.py` with a key of its own trader (`AI_TRADER_KEY_INSTALL_CHECK`, set for the check and taken away).

Not tested: the history file fetched from a scheduled task's own session (the domain and the key in its environment).

## Deploy

A new service in `dev`, with a public address. Each step with the user's confirmation:
1. The migration `20261228_100_ai_trader_journal.sql` (`scripts/onboarding/migration_job.py`), then `scripts/provision_ai_gateway_login.py` as a job.
2. `asset-indicator-worker` again (`/v1/history` is new).
3. The service with its variables, one trader's key made unseen, a public domain on port 8080, `/health`, one replica, then `apps/ai-gateway/deploy.sh`.
4. The user, in their Claude account: a custom connector at `https://<domain>/mcp` with the header `Authorization` and the value `Bearer <key>`; for the scheduled task's environment, the domain among the allowed hosts and the same key as its network secret.
5. One scheduled task reads real data and writes a decision: stage 2 is done then.
6. `.railway/railway.ts`, PROJECT_CONTEXT.md, RAILWAY_CHANGELOG.md, DATABASE_CHANGELOG.md, `database/migrations/APPLIED.sha256`.
