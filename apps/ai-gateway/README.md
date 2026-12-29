# ai-gateway and ai-trader-engine: the AI traders' door, and what carries out their decisions (EXEC-AI-TRADER stages 2 to 4)

Two services of one code: the gateway is what an AI reaches, the engine is what follows its trades and calls it ("The engine" below).

**Deployed in `dev`** since 2026-12-28 (RAILWAY_CHANGELOG.md): `https://ai-gateway-dev-6ffdfe82.up.railway.app`. One AI is connected (`claude-1`), by the user's connector; its first call on real data: EXEC.md "Status tahap 2".

An AI trader is a scheduled task of a Claude account: every call is a new session that remembers nothing and reaches nothing of EDGE. This service is what it reaches. It reads the market through
`asset-indicator-worker` and keeps the trader's memory in the database. It places no order, moves no money and calls no model.

## What an AI can do

One key per trader for the tools; what its session's shell fetches or keeps goes over addresses signed for a while (`app/links.py`):
- **`POST /mcp`**: the tools, as a connector of the Claude account (Model Context Protocol, both its forms: with `initialize` and without).
- **`GET /data/history.csv`**: the past data of an experiment, for the code the AI runs in its own session: the whole published past of a coin (`asset-indicator-worker` `/v1/past`: 15m of months, 1h of up to two years, 4h and 1D of all there is), passed on as it comes and compressed. Two years of 1h with 12 indicators are 4.9 MB, 2.1 MB sent (measured 2026-12-29).
- **`PUT` and `GET /data/file`**: what it keeps for its next sessions. An address holds its trader, its purpose and its time inside its signature: the shell needs no key, and one that carries another trader's cannot use it. 30 minutes to send, 6 hours to fetch.

| Tool | |
|---|---|
| `read_market` | every coin in a few lines, about 12,000 characters |
| `read_sheet` | every indicator of one coin on up to 3 timeframes, about 15,000 characters each |
| `list_indicators` | the keys and outputs; one of them explained, or a whole family: `Contract` says what each futures and spot figure measures, what high and low mean, and which are counted from the same data |
| `read_recent` | the last candles (open, high, low, close) with up to 6 indicators |
| `read_journal` | first its theme, in its owner's words (`ai_trader.theme`, set on the page), and whether it is new; then what the last call handed over, with the figures it named then and now, and the five before it in short; what the owner said in his last ten calls; the files it kept; then its strategies, experiments, decisions with what became of each trade, and notes; always short enough to be read, whatever was written into it. With a strategy's name, every version of it whole |
| `write_note` | keeps something for the next call. A `lesson` may name a trade of its own and the `cause` of its end; an `avoid` is read by every AI trader, until a later one `replaces` it; an `idea` stays with the AI that had it (the user 2026-12-29: "both a") |
| `read_cases` | the trades of every AI trader that ended (`app/cases.py`): why, in their own judgement, what stood apart at the entry between winners and losers, what the price did in the 72 hours after; with a number, one of them whole |
| `register_experiment` | an idea and its rules, before any past data is handed out |
| `finish_experiment` | how it ended, once, coin by coin; the whole is counted from the coins |
| `save_strategy` | a strategy, or its next version with the reason. `read_journal` says beside it on which coins its own tests held and lost, and what it made on each; at an entry on a coin it lost on the answer says so. That is advice, nothing is refused for it (the user 2026-12-29) |
| `save_strategy` with `entry` | the entry rule as conditions EDGE judges itself at every close (`app/alarms.py` `Entry`): side, timeframe, coins, conditions, a setup before them, stop and target in ATR. Its alarm is made from it and goes with it; each coin it comes true for is a signal |
| `pass_signals` | the chances it leaves, each with a `why_not` that can be counted: signals that wait, and any it saw itself |
| `save_alarm` | an alarm of its own, for anything but an entry rule: conditions on any indicator, all or any, one coin or every coin, how long it keeps quiet after a ring. A condition may read a longer timeframe or another coin than the alarm (a 4h trend, BTC as a filter). The answer says how often it would have rung on the candles held; `try_only` says that alone |
| `remove_alarm` | stops one; what it was and brought stays |
| `submit_decision` | open, close or adjust a position, with the reasons. An entry names the technical indicators that confirm it (`confirmed_by`, any family but Contract; their values are read by the gateway); without one it is refused where `account.must_confirm` is set, which is every AI but `claude-1`; the entry rule of a signal confirms itself. Stop and target are prices, or distances in ATR (`stop_atr`, `target_atr`; none: those of the entry rule), which the engine lays from the price it goes in at |
| `hand_over` | the end of every call, whether it traded or not: what it saw, each open position, what it waits for, what it ruled out, the figures to watch, and after how long to be called at the latest. Refused while a signal it was told of has no answer |
| `keep_file` | an address to send a file to (a script, a table, a picture): at most 5 a call, 2 MB each; the engine drops the oldest above 100 MB (`ai_trader.make_room`) |
| `read_account` | its paper account: the balance, open trades each with why it was opened and what confirmed it, however long ago, its alarms with how often each rang and led to a trade, the calls used this hour and today |

## What the service holds to, not the instructions

- **Who writes** comes from the key (`app/door.py`). No tool has a parameter for it, and every statement names it.
- **No past data without a registered experiment** (`app/main.py` `history`): of its own, open, and only its coins, timeframe and indicators. So the number of ideas tried is known, and with it how many would look good by chance.
- **Nothing written is changed**: the database login may SELECT and INSERT, never UPDATE or DELETE (migration `20261228_100`). A strategy and an alarm change by a new version, an experiment ends once.
- **The price of a decision** is read by the gateway at that moment. An `open` needs fresh candles, a saved strategy in force, a stop and target on the right side, at most `AI_TRADER_MAX_RISK_PCT` at risk and a stop farther away than the cost of the trade (`app/checks.py`). Size, open
  positions and the day's loss are the engine's (stage 3).
- **What exists** (coins, timeframes, indicators, outputs) is asked of `asset-indicator-worker` at run time: a new one is known here without a change. A condition of an alarm is checked against it (`app/alarms.py`).
- **What a tool does not have is refused by its name**, never dropped (`app/tools.py` `strict`), and so is a number that is infinite or none.
- **Every use is written down** in `ai_trader.call`: the tool, the refusal, the time, and how many characters were read.

## The engine

`app/engine` (**in `dev` since 2026-12-28**, no AI connected yet; its image is `engine.Dockerfile`). Private: no public address, no order leaves EDGE. Every 10 seconds, per trader:

1. **Decisions become paper trades** (`desk.py`, `rules.py`): in at the open of the next 5-minute candle, sized so that the stop costs the asked risk, fees and slippage (0.1% a side) included. Refused, with the reason in words, when the stop is already passed, the positions are full, the leverage
   of all positions together would pass the limit, the day's loss is reached, or the account is paused.
2. **Open trades are followed** on every closed 5-minute candle: stop, target, funding. A candle that opens past the stop ends the trade at that open, not at the stop. A candle that touches both counts as the stop. The AI is not needed for any of it. A moved stop or target holds from the next candle that opens, never for prices from before the
   decision; `levels` reads them from the decisions themselves. An entry can be taken back until its candle opens; after that a close is a close. Paused, or past the day's loss, nothing goes in, also not what was decided before. A candle's funding rate comes 12 seconds or more after its price: until then the last one known is charged. Each decision and each
   trade is carried out on its own, so one that fails holds up no other stop. A coin that left the list can be closed: at the last price known.
3. **Alarms ring** (`desk.py` `ring`). All alarms of all traders are asked of `asset-indicator-worker` in one question (`/v1/check`); it judges them with the rule that also told the AI how often they would ring. An alarm rings for a coin at the close where it becomes true, not while it stays true, and then keeps quiet there for as long as
   the AI said. What was true when it was set is not new. All coins of an alarm are judged together, once each has its close (150 seconds at most), so one close is one call; closes that passed while the engine or the indicators were away are judged when they are back, the last six of a timeframe. Every ring is written down with the call it was told in, and so is what came of it.
4. **The AI is called** (its scheduled task's API trigger, `caller.py`) when an alarm rang, a trade ended, its next check is due, or its owner asks: now, or on a schedule (`ai_trader.owner_call`). Never two calls at once: a session counts as working until it has handed over or decided and has not used the gateway for 90 seconds, or has said nothing for 30 minutes; reasons that arrive meanwhile are told together in the next one. Its own calls: at most `calls_per_hour`, and `calls_per_day`
   from midnight to midnight WIB; the owner's count in neither. A limit of the subscription is waited out as long as Claude's answer says. A call that brought neither a handoff nor a decision is made again after 1 hour, then 2, 4 and 8, and told again what the silent ones were for; from the second in a row on the page and Telegram say so. A call the owner planned that cannot be made within an hour is missed.

The limits are one row per trader in `ai_trader.account` (the user, 2026-12-28): at most 5 calls an hour and 24 a day (set on the page, "ini maksimal bukan wajib"), the AI itself chooses when; 1% at risk per trade; leverage allowed, at most 5x of all positions together; a tested strategy not required (`must_be_tested`), but every trade is marked tested or not, and the page
compares the two. By default also: $10,000 on paper, 8 positions (long and short, one a coin; 5 trials leave room for what passed), 5% loss a day, 120 minutes when the AI names no next check.

When a coin it holds or waits for has had no newly closed candle for 15 minutes, whatever the reason (the service away, one coin stuck, a feed that stands still), the state says so (`prices_late`), the page turns red and Telegram is told; so is an engine that stands still. Every candle missed is read when
prices are back, so a stop touched meanwhile still counts at its price.

**Ten slots** (the user 2026-12-28: "siapkan sampai dengan 10 slots"). `AI_TRADERS` names them; one without a task and its token (or with the word `empty` for them) has no account, is not called and is not on the page. One filled in part stops nobody else: the engine names the variable in its log when it starts (`not_ready`). An AI that lost its task later is followed
and never called. To fill a slot: "A new AI trader" below.

`GET /v1/state` is what the page shows (the tab AI Trader of the Strategy Monitor, through `apps/edge-bff/app/ai_trader.py`) and `/v1/bars` its candles; `POST /v1/pause`, `/v1/limit`, `/v1/call`, `/v1/uncall` and `/v1/theme` (what an AI begins from; `retire` puts its strategies and alarms away, `ai_trader.retire_all`) are the owner's (`app/engine/main.py`).


**What a trade was** (`app/engine/study.py`, the user 2026-12-29: "Perlu ada pemantauan yang gagal, kenapa gagal"): once a trade has ended the engine writes down every indicator as it stood at the entry and at the exit on 15m, 1h, 4h and 1D, the way of the
price between them in R, and beside it the other coins and BTC; 72 hours later what the price did after the exit. It asks `asset-indicator-worker` for those moments afterwards (`/v1/then`, `/v1/history`), so nothing has to be caught at the moment itself; what cannot be read is tried again every 10 minutes, for 12 days.
The winners are held against the losers with a rank test per reading once there are 8 of each, and the answer says how many readings chance alone would show.
## Safety

- It stands on the public internet, because Claude's servers call it. A key is at least 43 random characters, compared in constant time before the body is read; 20 wrong ones a minute from one address, then 429; 120 calls a minute per trader; 256 KB per request. `/health` is open and says only whether the
  database answers.
- Claude's connector sends the key as a fixed header, `Authorization: Bearer <key>` (claude.com/docs/connectors/building/authentication, read 2026-12-28: static headers work for a custom connector on every plan; to change one, the connector is removed and added again).
- What a stolen key gives: reading indicators, and false rows under that trader's name. No order, no account, no other trader's rows, no key of another service. Changing `AI_TRADER_KEY_<NAME>` ends it.
- It is the only holder of its database login and of a copy of `INDICATOR_WORKER_KEY`; neither is ever in an answer or a log line. A failure inside is answered without its reason and logged by its kind.

## Settings

`app/config.py` lists every variable. The gateway's: `AI_GATEWAY_DATABASE_URL`, `INDICATOR_WORKER_URL`, `INDICATOR_WORKER_KEY`, one `AI_TRADER_KEY_<NAME>` per trader, optional `AI_TRADER_MAX_RISK_PCT` (1).
The engine's: `AI_ENGINE_DATABASE_URL` (login `ai_trader_engine_login`), `AI_ENGINE_KEY` (edge-bff holds the same as `AI_TRADER_ENGINE_KEY`), `AI_TRADERS` (the slots, comma-separated), optional `AI_TRADER_SUB_AGENTS` (those whose task has them divide their research: told on the page, and an hour without a word is no silence), `INDICATOR_WORKER_URL`, `INDICATOR_WORKER_KEY`, and per trader `AI_TRADER_TASK_<NAME>` with `AI_TRADER_FIRE_TOKEN_<NAME>`.

## Tests

`python -m pytest tests` with `AI_TRADER_TEST_POSTGRES_URL` naming a PostgreSQL where databases may be made (CI: `.github/workflows/backend-tests.yml`, job `ai-gateway`): a real server, the migration itself, the protocol's own client in both forms, two traders. The indicator service is made up there
(`tests/fake_worker.py`). On 2026-12-28 the whole chain also ran once with the real `asset-indicator-worker` on Binance's candles of BTC, HYPE and PEPE: every tool, two files of history, the longest answer 40 ms and a file 0.3 s. The alarms the same way (`verification/ai_trader/alarms`): each output of the catalog in each way it may be compared, 715, and none refused by the service.

After a deploy: `verification/ai_trader/stage2/outside_check.py` with a key of its own trader (`AI_TRADER_KEY_INSTALL_CHECK`, set for the check and taken away).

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

The alarms (stage 4), each step with the user's confirmation, in this order, for each service asks the one before it:
1. The migration `20261228_120_ai_trader_alarms.sql` (the services of before run on it unchanged).
2. `asset-indicator-worker` (`/v1/check`, `/v1/rehearse`, the comparisons), then `ai-gateway`, then `ai-trader-engine`.
3. The slots: `AI_TRADER_KEY_CLAUDE_2` to `_10` on the gateway (made unseen), `AI_TRADERS` and `empty` for each task and token on the engine.
4. `edge-bff` (beta) from `main`.
5. The text of the scheduled task.

The handoffs and the five AIs, in this order: the migration `20261228_130_ai_trader_handoff.sql` (the services of before run on it unchanged), `ai-gateway`, `ai-trader-engine`, `edge-bff` from `main`, then the text of every task (`task/text.py`): the one before still ends a call with a decision.

A new AI trader, once a slot is there: its text (`task/`), a scheduled task in the environment `AI Trader 2-5` (the gateway's host and package registries, no key), its key from Railway into a connector of its own in the Claude account ("EDGE AI Trader 2", at `https://<domain>/mcp?trader=claude-2`: Claude takes one connector per address, and a key of another AI is refused there), that connector alone on the task, then the task's id and its API
token into the engine's two variables. Two tasks that share a connector write as one trader.

**What a test keeps** (the user 2026-12-29: "Kita pakai semua populasi saja", "OK B"): `finish_experiment` takes a result for each rule of the test by its name, over all of its data, coin by coin: trades, share won, average after costs, the same without the signal, and without the best 5% of the trades. No halves are asked for. `save_strategy` names the rule it uses in each experiment, and everything told of a strategy (its coins in the journal, the advice at an entry, `trade.tested`, the text copied from the page) reads that rule's figures alone. A test from before has no names and says so wherever it is shown. A coin called supported that lacks one of the four (30 trades, a gain, better than without the signal, a gain without its best trades) is told, not refused. A close says `by_rule`: whether a rule of the strategy asked for it; `read_account` counts those outside the rules.

**What an entry must be, and what the AI is reminded of** (the user 2026-12-29: "RR minimal 1.2 deh kau set", "audit lagi, ada celah apa saja", "go"): an entry has a target, at least `AI_TRADER_LEAST_REWARD` (default 1.2) times as far from the price as its stop; the gateway refuses it otherwise. All else is told and refuses nothing: the journal names every trade that ended without a word of its AI, once more when its three days after are known, and every strategy whose version in use made its 10th or 20th trade and that no note has named since; an entry is told which lane it goes in (rules that begin with `PERCOBAAN` are a trial: 0.25%, two at once); `hold_hours` of a strategy says in `read_account` and in every call when a position's time is over; `trades` says which trades a new version came from. Winners and losers are compared for longs and shorts apart, and what a strategy made is counted per version. The engine measures what the price did in the 72 hours after every ring (`ai_trader.ring_after`); `read_account` shows it for the rings no trade came of.

**Every signal is written down** (the user 2026-12-29: "kejelasan kapan AI decide untuk mengambil. Signal ini harus didokumentasikan dengan baik", then "both a"; an audit of that day found that an alarm knew only "now" while the rules say "within 24 candles", "above the highest of 18", "first this, then that", and that a chance left was no row anywhere). `ai_trader.signal` has one row for each coin and close an entry rule came true at, also of a coin that is held (answered `held`, nobody is called), and for each chance an AI took or left by itself: the conditions with the figures they were judged on, every indicator of the coin and of BTC on 5m, 15m, 1h and 4h as it stood (`engine/study.py` `photograph`, four minutes after the close: what an AI saw that day, not what the published files say later), the answer with its reason, and how it ended by the rule alone, stop, target or time, costs taken off, whatever the AI did (`by_rule`, once an hour). `read_account` shows what waits, what each rule made taken and left, and how the chances left went. The best AI is the one with the most dollars (the user, "5b"); R stands beside it, for the sizes differ.

**Two lanes and four hours** (the user 2026-12-29: "gimana agar tidak over conservative?", "Ok, maksimal timeframe yg dipakai 4H saja ya"): an idea whose test ended unclear may trade small (0.25%, at most five at once since the pilot; it was two), one that held up to 1%. It stands in the task's text alone: the gateway refuses nothing for it. The longest candle is the gateway's: `AI_TRADER_LONGEST_TIMEFRAME` (default `4h`) cuts the one list of timeframes every tool checks against. The rules of before, whole, and the way back to them: `verification/ai_trader/rules_before_two_lanes/README.md`.

The scheduled task of `claude-1` is `trig_01SSQPAbDPFHWg8T8Ls6irmU`. The texts, agreed with the user on 2026-12-28, are made of `task/common.md`, `task/market_maker.md` (every AI but the first) and `task/subagents.md` (6 to 10); what an AI begins from is its theme (`ai_trader.theme`), no part of the text; `python3 apps/ai-gateway/task/text.py 3` gives one whole. A change is made there and in the task. What it needs (code.claude.com/docs/en/routines, read 2026-12-28):
- **switched on**: a paused task answers 400 to the engine's call; one whose only schedule was a one-off switches itself off after it, so it has the API trigger alone;
- **the environment `AI Trader`** (`env_01EfMY2Qe9fCqZmWS9nTtQaC`): the gateway's host and package registries, no variable (its network secret, the key of `claude-1`, is not needed any more). Never the account's `Default`, which holds the Railway tokens (the rehearsal ran there);
- **the connector "EDGE AI Trader" alone**;
- its text names the block `<routine-fire-payload>`: what the engine sends arrives in it as untrusted data, which a task leaves alone unless its own text says what it is for.
