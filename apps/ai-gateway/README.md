# ai-gateway and ai-trader-engine: the AI traders' door, and what carries out their decisions (EXEC-AI-TRADER stages 2 and 3)

Two services of one code: the gateway is what an AI reaches, the engine is what follows its trades and calls it ("The engine" below).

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
| `read_account` | its paper account: the balance, open trades, what became of its last decisions, the calls left this hour (stage 3) |

## What the service holds to, not the instructions

- **Who writes** comes from the key (`app/door.py`). No tool has a parameter for it, and every statement names it.
- **No past data without a registered experiment** (`app/main.py` `history`): of its own, open, and only its coins, timeframe and indicators. So the number of ideas tried is known, and with it how many would look good by chance.
- **Nothing written is changed**: the database login may SELECT and INSERT, never UPDATE or DELETE (migration `20261228_100`). A strategy changes by a new version, an experiment ends once.
- **The price of a decision** is read by the gateway at that moment. An `open` needs fresh candles, a saved strategy in force, a stop and target on the right side, at most `AI_TRADER_MAX_RISK_PCT` at risk and a stop farther away than the cost of the trade (`app/checks.py`). Size, open
  positions and the day's loss are the engine's (stage 3).
- **What exists** (coins, timeframes, indicators, outputs) is asked of `asset-indicator-worker` at run time: a new one is known here without a change. A wake condition is checked against it, so the engine can read it later.
- **Every use is written down** in `ai_trader.call`: the tool, the refusal, the time, and how many characters were read, which is what costs the subscription's quota.

## The engine

`app/engine` (**in `dev` since 2026-12-28**, no AI connected yet; its image is `engine.Dockerfile`). Private: no public address, no order leaves EDGE. Every 10 seconds, per trader:

1. **Decisions become paper trades** (`desk.py`, `rules.py`): in at the open of the next 5-minute candle, sized so that the stop costs the asked risk, fees and slippage (0.1% a side) included. Refused, with the reason in words, when the stop is already passed, the positions are full, the leverage
   of all positions together would pass the limit, the day's loss is reached, or the account is paused.
2. **Open trades are followed** on every closed 5-minute candle: stop, target, funding. A candle that opens past the stop ends the trade at that open, not at the stop. A candle that touches both counts as the stop. The AI is not needed for any of it.
3. **The AI is called** (its scheduled task's API trigger, `caller.py`) when something it asked for is true, when a trade ended, or when its next check is due. Never more than `calls_per_hour`, never two at once; reasons that arrive meanwhile are told together in the next call. A limit of the subscription is
   waited out as long as Claude's answer says.

The limits are one row per trader in `ai_trader.account` (the user, 2026-12-28): at most 5 calls an hour, the AI itself chooses when; 1% at risk per trade; leverage allowed, at most 5x of all positions together; a tested strategy not required (`must_be_tested`), but every trade is marked tested or not, and the page
compares the two. By default also: $10,000 on paper, 3 positions, 5% loss a day, 240 minutes when the AI names no next check.

When a coin it holds or waits for has had no newly closed candle for 15 minutes, whatever the reason (the service away, one coin stuck, a feed that stands still), the state says so (`prices_late`), the page turns red and Telegram is told; so is an engine that stands still. Every candle missed is read when
prices are back, so a stop touched meanwhile still counts at its price.

A trader without a task and its token is followed and never called. `GET /v1/state` is what the page shows (the tab AI Trader of the Strategy Monitor, through `apps/edge-bff/app/ai_trader.py`), `POST /v1/pause` stops calls and new trades; open ones keep their stop and target.

## Safety

- It stands on the public internet, because Claude's servers call it. A key is at least 43 random characters, compared in constant time before the body is read; 20 wrong ones a minute from one address, then 429; 120 calls a minute per trader; 256 KB per request. `/health` is open and says only whether the
  database answers.
- Claude's connector sends the key as a fixed header, `Authorization: Bearer <key>` (claude.com/docs/connectors/building/authentication, read 2026-12-28: static headers work for a custom connector on every plan; to change one, the connector is removed and added again).
- What a stolen key gives: reading indicators, and false rows under that trader's name. No order, no account, no other trader's rows, no key of another service. Changing `AI_TRADER_KEY_<NAME>` ends it.
- It is the only holder of its database login and of a copy of `INDICATOR_WORKER_KEY`; neither is ever in an answer or a log line. A failure inside is answered without its reason and logged by its kind.

## Settings

`app/config.py` lists every variable. The gateway's: `AI_GATEWAY_DATABASE_URL`, `INDICATOR_WORKER_URL`, `INDICATOR_WORKER_KEY`, one `AI_TRADER_KEY_<NAME>` per trader, optional `AI_TRADER_MAX_RISK_PCT` (1).
The engine's: `AI_ENGINE_DATABASE_URL` (login `ai_trader_engine_login`), `AI_ENGINE_KEY` (edge-bff holds the same as `AI_TRADER_ENGINE_KEY`), `AI_TRADERS` (the names, comma-separated), `INDICATOR_WORKER_URL`, `INDICATOR_WORKER_KEY`, and per trader `AI_TRADER_TASK_<NAME>` with `AI_TRADER_FIRE_TOKEN_<NAME>`.

## Tests

`python -m pytest tests` with `AI_TRADER_TEST_POSTGRES_URL` naming a PostgreSQL where databases may be made (CI: `.github/workflows/backend-tests.yml`, job `ai-gateway`): a real server, the migration itself, the protocol's own client in both forms, two traders. The indicator service is made up there
(`tests/fake_worker.py`). On 2026-12-28 the whole chain also ran once with the real `asset-indicator-worker` on Binance's candles of BTC, HYPE and PEPE: every tool, two files of history, the longest answer 40 ms and a file 0.3 s.

After a deploy: `verification/ai_trader/stage2/outside_check.py` with a key of its own trader (`AI_TRADER_KEY_INSTALL_CHECK`, set for the check and taken away).

Not tested: the history file fetched from a scheduled task's own session (the domain and the key in its environment).

## Deploy

A new service in `dev`, with a public address. Each step with the user's confirmation:
1. The migration `20261228_100_ai_trader_journal.sql` (`scripts/onboarding/migration_job.py`), then `scripts/provision_ai_gateway_login.py` as a job.
2. `asset-indicator-worker` again (`/v1/history` is new).
3. The service with its variables, one trader's key made unseen, a public domain on port 8080, `/health`, one replica, then `apps/ai-gateway/deploy.sh ai-gateway`.
4. The user, in their Claude account: a custom connector at `https://<domain>/mcp` with the header `Authorization` and the value `Bearer <key>`; for the scheduled task's environment, the domain among the allowed hosts and the same key as its network secret.
5. One scheduled task reads real data and writes a decision: stage 2 is done then.
6. `.railway/railway.ts`, PROJECT_CONTEXT.md, RAILWAY_CHANGELOG.md, DATABASE_CHANGELOG.md, `database/migrations/APPLIED.sha256`.

The engine (stage 3), each step with the user's confirmation:
1. The migration `20261228_110_ai_trader_engine.sql`, then the login (`scripts/provision_ai_gateway_login.py` with `AI_ENGINE_DB_PASSWORD`).
2. `asset-indicator-worker` and `ai-gateway` again: the engine reads candles in a shorter form, the AI gets `read_account`.
3. The service `ai-trader-engine`, private, one replica, `/health`, its variables without a task; then `apps/ai-gateway/deploy.sh ai-trader-engine`.
4. `edge-bff` (beta): `AI_TRADER_ENGINE_URL` and `AI_TRADER_ENGINE_KEY`, and the page from `main`.
5. The user, in their Claude account: the API trigger of the scheduled task; its token goes into Railway, never into a chat. Only from here on is the AI called.

The scheduled task of `claude-1` is `trig_01SSQPAbDPFHWg8T8Ls6irmU`. Its text, agreed with the user on 2026-12-28, is `task/claude-1.md`: a change is made in both places. What it needs (code.claude.com/docs/en/routines, read 2026-12-28):
- **switched on**: a paused task answers 400 to the engine's call; one whose only schedule was a one-off switches itself off after it, so it has the API trigger alone;
- **the environment `AI Trader`** (`env_01EfMY2Qe9fCqZmWS9nTtQaC`): the gateway's host and package registries, no variable and no secret. Never the account's `Default`, which holds the Railway tokens (the rehearsal ran there);
- **the connector "EDGE AI Trader" alone**;
- its text names the block `<routine-fire-payload>`: what the engine sends arrives in it as untrusted data, which a task leaves alone unless its own text says what it is for.
