# Database changelog

## 2027-01-02 — EXEC-STRATEGY-ENGINE UD1179: where a person moved a paper trade's stop and target to, and what its rule alone makes of it (the service that uses it: RAILWAY_CHANGELOG.md, the same day)

- **The user's go:** "pasang, once beres jalankan prompt terlampir", to "Boleh saya pasang v17 ke beta, yaitu membuat dua tabel baru di database lalu mengganti versi halaman beta?".
- **`20270102_150_edge_bff_strategy_moves.sql`** (sha256 `ddada998…`), on orc-test-runner with `migration_job.py`: rehearsed on dev and rolled back (15:07 UTC), then applied (15:08 UTC), read back. New and empty: `edge_bff.strategy_moves` (each pair of levels and the 5-minute candle it holds from) and `edge_bff.strategy_rule_trades` (the rule's own trade of a signal where Paper parted from it); `edge_bff_runtime` reads, adds and changes, and deletes nothing (refused in the rehearsal). No row of another table changed.
- Two starts of the rehearsal before it ended without a database address: the agent's own first start was still cleaning up when the second began (ERRORS M1501 among one's own jobs). Nothing was run in them.
- **Rollback:** at the end of the file's head; no older service reads the tables, the live site's included.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2027-01-02 — EXEC-STRATEGY-ENGINE UD1177: what each strategy made on past candles, trade by trade (the services that read it: RAILWAY_CHANGELOG.md, the same day)

- **The user's go:** "Deploy, after deployed identify succession criterai and jalankan 2 prompt terlampir", to "Boleh saya pasang Stats, Thesis, dan perbaikan hitungan ini ke beta?", which named the new table.
- **`20270102_140_edge_bff_strategy_past.sql`** (sha256 `f7642c47…`), on orc-test-runner with `migration_job.py`: rehearsed on dev and rolled back (11:53 UTC), then applied (11:54 UTC), read back. New: `edge_bff.strategy_past`, a row for each strategy, version and coin with its trades on past candles; `edge_bff_runtime` may read it and no more (an INSERT as that role was refused in the rehearsal).
- **Rollback:** at the end of the file's head; no older service reads the table, the live site's included.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2027-01-02 — EXEC-AI-TRADER: a test in R, and who holds a strategy that passes (the services that read it: RAILWAY_CHANGELOG.md, the same day)

- **The user's go:** the plan approved on its screen ("/plan ok gas").
- **`20270102_100_ai_trader_tests_in_r.sql`** (sha256 `12af9408…`), on orc-test-runner with `migration_job.py`: rehearsed on dev and rolled back, then applied (20:31 UTC, 1 January). `ai_trader.experiment_coin` has three columns more that may be empty: the average in R, the lower end of its 90% interval, and the average in R of going in without the signal. The 29,648 rows of before keep their percent and are not judged again.
- **`20270102_110_ai_trader_held.sql`** (sha256 `1558b866…`), the same way (20:39 UTC). `ai_trader.strategy` has `held_by` (`ai` or `owner`) and `held_because`, both empty where nobody said; neither may stand on a launched one. The four strategies the owner stopped on 31 December are marked as theirs (read back: four rows).
- **Rollback:** at the end of each file; the services of before run on both.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2027-01-01 — EXEC-STRATEGY-ENGINE UD1170: the owner's own ten strategies of HYPE on the Setups table (the services that read it: RAILWAY_CHANGELOG.md, the same day)

- **The user's go:** "Pasang ke beta", to "Boleh saya pasang ke beta sekarang: database, mesin penilai, halaman, lalu 10 strategi RP?".
- **`20270101_120_edge_bff_strategy_own.sql`** (sha256 `175a60c4…`), on orc-test-runner with `migration_job.py`: rehearsed on dev and rolled back (17:23 UTC), then applied (17:24 UTC), read back. `edge_bff.strategy_added.setup` also takes `rp_` and a number; a new column `remark`. The five rows of the AI traders as they were.
- **Ten rows**, `rp_1` to `rp_10`, by `scripts/strategy/ai_strategy.sh` `ADD_OWN` from `scripts/strategy/rules` (17:29:54 to 17:31:10 UTC), each counted by the engine of the beta first. All on HYPE, version 1, 1% risk, one trade of each at a time. Trades counted: 20, 33, 41, 20, 29, 27, 46, 67, 25 and 20 (EXEC.md UD1170 has the rest). Read back: 15 rows stand, no trade of an `rp_` strategy, the settings as they were.
- **Rollback:** `{"mode": "REMOVE", "setup": "rp_1"}` for each (its open trade goes on); the migration's own way back stands in its first lines.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2027-01-01 — EXEC-AI-TRADER: the theme of Claude 9 without "jangan terburu-buru membuka posisi"

- **The user's go:** "ok A", to two ways of changing the instructions of Claude 2, 3, 8 and 9 (A: only what goes against the owner's own rules holds a launch back no more; the 54 strategies held back are looked at once more; doubt and the same bet may still hold one); the sentence was named in the question.
- **`20270101_110_ai_trader_claude_9_theme.sql`** (sha256 `592f8c1a…`), on orc-test-runner with `migration_job.py`: rehearsed on dev (rolled back), then applied (09:57 UTC). One new row of `ai_trader.theme`, the other words as they were.
- **Rollback:** the theme before as a new row, or on the page. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged.

## 2027-01-01 — EXEC-AI-TRADER: claude-1, 5, 6, 7 and 10 rest

- **The user's go:** "saya berencana untuk menghentikan subagent, kecuali claude 8 2 9 3", then "Ok, jalankan semuanya, strategi di Setups biarkan saja", to the plan of five steps.
- **`20270101_100_ai_trader_five_rest.sql`** (sha256 `f033dbbc…`), on orc-test-runner with `migration_job.py`: rehearsed on dev (rolled back), then applied (07:10 UTC). Rows only: five accounts `paused`, and a close in the owner's name for each of their positions (trades 25, 28 and 32). Their 124 strategies in use, 46 of them launched, their tests, signals and notes are untouched.
- **Rollback:** Continue on the page; a closed position stays closed.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged.

## 2027-01-01 — EXEC-AI-TRADER: every stored decision judged again without a profit factor (ERRORS M1984)

- **The user's go:** "C" (RAILWAY_CHANGELOG.md, the same day).
- **`verification/ai_trader/judged/again.py`** on orc-test-runner, DRYRUN, then APPLY, the same numbers both times. 06:26 UTC, `ai_trader.experiment_coin.verdict`, 27,841 results: 128 unclear to supported, none the other way; now 3,251 supported; no test as a whole moved. 06:28 UTC, `ai_trader.replay.figures -> 'short'` of 219 counts: 112 told anew, the coins that lack something 653 to 630. No migration.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged.

## 2026-12-31 — EXEC-STRATEGY-ENGINE: the figures of two strategies on the Setups table, and three reasons more for a signal that is not taken (the services that read them: RAILWAY_CHANGELOG.md, the same day)

- **The user's go:** "Kalau memang benar, juga silahkan diperbaiki dan push ke beta alongside perbaikan di atas." (2026-12-31).
- On orc-test-runner with `migration_job.py`: rehearsed on dev and rolled back, then applied in one job (`b9b60fb9`, 16:02 UTC), read back.
- **`20261231_160_edge_bff_strategy_figures_alone.sql`** (sha256 `9d3a7cba…`, ERRORS M1906): the past of `ai_163` "Pantulan funding" counted one trade a coin, as Paper trades it: ETH 45 trades and +1.62% a trade, BTC 25 and +1.08%, RAY 12 and +2.82%.
- **`20261231_170_edge_bff_strategy_skip_reasons.sql`** (sha256 `dcaebb8c…`, ERRORS M1910, M1911, M1913): `edge_bff.strategy_trades.skipped_for` also takes `coin_held`, `taken_back` and `no_price`.
- **`20261231_180_edge_bff_strategy_figures_ray.sql`** (sha256 `fc3db82c…`, ERRORS M1919): the sums of `ai_457` "Long terjebak" on RAY, which were not stored; its 20 trades are the same.
- Read back: all 15 coins of the table have their sums and meet the owner's figures; the four stored trades unchanged.
- **Rollback:** the first lines of each migration.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-31 — EXEC-STRATEGY-ENGINE UD1120: the AI traders' strategies of the Setups table (the services that read it: RAILWAY_CHANGELOG.md, the same day)

- **The user's go:** "Ok" (2026-12-31), taken as the answer to "Boleh saya pasang ketiganya ke beta sekarang?" after two questions of theirs (how the system works, what it costs).
- **`20261231_150_edge_bff_strategy_added.sql`** (sha256 `cad121cf…`), on orc-test-runner with `migration_job.py`: rehearsed on dev (rolled back, 09:54 UTC), then applied (10:15 UTC). New: the view `edge_bff.ai_trader_rules` (324 rules, 228 of them counted) and the table `edge_bff.strategy_added` with five strategies on 15 coins (`ai_163`, `ai_288`, `ai_354`,
  `ai_366`, `ai_457`: "Long terjebak" as Claude 7's, which took it over from Claude 4 the same day). Changed: `edge_bff.strategy_settings` `max_open` 3 to 6, in force for Merah on the beta from then on. Read back: 5 rows, 15 coins, `max_open` 6; `edge_bff_runtime` reads the table.
- **Rollback:** the first lines of the migration. edge-bff reads both since `3b0fcede8`; deploy the one before it first.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-31 — EXEC-AI-TRADER: three Seekers in every call are asked of nobody any more

- **The user's go (2026-12-31 WIB):** "kita kembalikan ke sebelumnya perubahan hari ini dari sisi how to assign sub agents", then "Ok pasang, daftar indikatornya tetap tampil sebagai informasi".
- **`20261231_150_ai_trader_no_seekers_asked.sql`** (sha256 `1594c1df…`), on orc-test-runner with `migration_job.py`: rehearsed on dev (rolled back), then applied, after the gateway of this change. `ai_trader.account.must_seek` false for every AI, and as the default. The column and the reports the handovers hold stay.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-31 — EXEC-AI-TRADER: the strategies of Claude 4 go to Claude 7, and Claude 4 rests

- **The user's go (2026-12-31 WIB):** "Ok pasang, pindahkan semua 11 strategi, lalu nonaktifkan Claude 4 (biarkan claude 4 tetap di EDGE), matikan schedulenya (claude 4)".
- **`20261231_140_ai_trader_claude_4_to_7.sql`** (sha256 `a9e387a7…`), on orc-test-runner with `migration_job.py`: rehearsed twice on dev (rolled back), then applied (09:42 UTC), after the engine and the gateway of this change. Rows only, no table changed. The 11 strategies in use of `claude-4` (2 launched, on the same coins) are strategies of `claude-7` with their tests, each with its alarm and what that knew of each coin; `one_at_a_time` is `coin`, as its mandate asks. At `claude-4` they are `retired`, their alarms `removed`. `t1_short_pantulan_gagal` of `claude-7` has a next version with `one_at_a_time` `coin`. A new theme of `claude-7`; `ai_trader.account.paused` true for `claude-4`.
- **Neither had a position open.** What `claude-4` did before (versions, tests, signals, one trade) stays its own.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-31 — EXEC-AI-TRADER: every result of a test judged again by the rule of a launch (ERRORS M1832)

- **The user's go (2026-12-31 WIB):** "Ok", to "Boleh saya samakan label … dengan aturan 20/80 per koin, lalu memasangnya di dev dan beta?".
- **`verification/ai_trader/judged/again.py`** on orc-test-runner, DRYRUN, then APPLY after the gateway and the engine of this change (06:33 UTC); the same numbers both times. `ai_trader.experiment_coin.verdict`, 16,838 results: 898 unclear to supported, 915 supported to unclear (880 of them tests until 30 Dec 2026 that hold no interval), 15,025 as before; now 1,391 supported. `ai_trader.experiment_result.verdict`: 165 of 309 tests moved; now 90 supported. No migration; nothing that is launched or traded reads a verdict.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged.

## 2026-12-31 — EXEC-AI-TRADER: what the three Seekers of a call brought

- **The user's go (2026-12-31 WIB):** "Untuk Claude 2 sampai 4. Diwajibkan juga deh. Enam 10 juga. Ya, coba.", to the draft shown to them.
- **`20261231_130_ai_trader_seekers.sql`** (sha256 `78cf7cc7…`), on orc-test-runner with `migration_job.py`: rehearsed on dev (rolled back), then applied (06:11 UTC), before the engine and the gateway of this change. `ai_trader.account` + `must_seek` (true; false for `claude-1`, `claude-5`, `claude-5-old`); `ai_trader.handoff` + `research jsonb` (a list, at most 16,000 bytes) and `research_skipped text`, both empty on the 213 handovers there were.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-31 — EXEC-AI-TRADER: a strategy is launched on the coins that meet the least figures by themselves; four strategies stopped

- **The user's go (2026-12-31 WIB):** "Ok hentikan empat strategi tsb saja"; "hanya coin2 yg lolos empat syarat dr strategi yg di tes, itulah yg eligible untuk di launch, for that coin"; "ok, perbaiki pengamannya, lalu pasang 20/80 per koin".
- **`20261231_110_ai_trader_four_stopped.sql`** (sha256 `bb379cb7…`), on orc-test-runner with `migration_job.py`: rehearsed on dev (rolled back), then applied (05:29 UTC). A next version, not launched, of `short_bayar_tembus` (claude-10), `short_spot_terjebak`, `low_palsu_1h_btc` and `long_btc_ramai_short` (claude-9), each with the next version of its alarm, the conditions the same. No position of theirs was open (claude-10's CVX long had met its stop at 05:20 UTC).
- **`20261231_120_ai_trader_launched_on.sql`** (sha256 `763fd163…`), the same way (applied 05:36 UTC), before the engine and the gateway of this change: `ai_trader.strategy` + `launched_on text[]`, the coins a launched strategy goes in on, NULL for every coin of its rule.
- **`verification/ai_trader/launched_on/fill.py`**, DRYRUN, then APPLY after the engine and the gateway: 44 launched strategies, 201 pairs of a strategy and a coin; 127 stay launched, on 74 the signals are only written down; every strategy keeps at least one coin.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-31 — EXEC-AI-TRADER: what Claude 1 and 5 begin must be proven too

- **The user's go (2026-12-31 WIB):** "kan saya minta tambahkan A saja, tanpa B dan tanpa C"; "ok benar, jalankan prompt A, solusi 1 dan solusi 2".
- **`20261231_100_ai_trader_proof_for_all.sql`** (sha256 `47968fc6…`), on orc-test-runner with `migration_job.py`: rehearsed on dev (rolled back), then applied (03:49 UTC). `ai_trader.account.must_prove` true for `claude-1` and `claude-5`.
- **Read back:** true for the ten; `must_extreme`, `must_statistician` and `must_confirm` stay false for the two. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-30 — EXEC-AI-TRADER: what is new must be proven

- **The user's go (2026-12-31 WIB):** "yang kita tambahkan adalah 1, 2, 3. Empat. ... Setuju untuk Claude yang disebut saja."; "Ya, syarat 1-3 juga berlaku untuk trade yang AI buka sendiri."
- **`20261230_180_ai_trader_proof.sql`** (sha256 `7fc5e9e5…`), on orc-test-runner with `migration_job.py`: rehearsed on dev (rolled back), then applied (20:06 UTC), before the gateway of this change. `ai_trader.account` + `must_prove` (true; false for `claude-1`, `claude-5` and `claude-5-old`).
- **Read back:** the column in the eleven accounts; the gateway's role reads it and cannot change it. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-30 — EXEC-AI-TRADER: Claude 2 trades short term, 48 hours at most

- **The user's go (2026-12-31 WIB):** "Ini short term trading, maksimal 48 jam."; "Oke, pasang ke Claude 2 dengan tambahan kalimat itu".
- **`20261230_170_ai_trader_claude_2_short_term.sql`** (sha256 `693e9b29…`), on orc-test-runner with `migration_job.py`: rehearsed on dev (rolled back), then applied (18:46 UTC). `ai_trader.account.hold_hours` of `claude-2` 168 to 48; a row in `ai_trader.theme` with the words of its new theme. No strategy is put away. A first try stopped before it reached the database (the runner had no DATABASE_URL yet) and changed nothing.
- **Read back:** claude-2 at 48, the others at 168; its five running strategies and its open trade already held 48 hours at most. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-30 — EXEC-AI-TRADER: Claude 5 begins anew as another Claude 1

- **The user's go (2026-12-31 WIB):** "A. Reset penuh (saran saya): jurnal kosong, saldo $10.000, tema Bebas, aturan seperti Claude 1. ... jalankan ini juga".
- **`20261230_160_ai_trader_claude_5_anew.sql`** (sha256 `954de5ff…`), on orc-test-runner with `migration_job.py`: tried on a filled copy of the schema, rehearsed on dev (rolled back), then applied (18:15 UTC). Its strategies were retired and its alarms removed, every row of `claude-5` in the tables of `ai_trader` was given the name `claude-5-old`, and `claude-5` got a new account with the settings and the theme of `claude-1`. Nothing was deleted.
- **Read back:** `claude-5-old` holds 20 tests, 10 notes, 55 versions of strategies, 71 of alarms, 16 handoffs, 2 signals, no trade; none of it is in force. `claude-5`: an account of $10,000 and a theme. The 26 foreign keys are as before. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-30 — EXEC-AI-TRADER: the statistics of the very point an entry goes in at

- **The user's go (2026-12-31 WIB):** "Oke, tampilannya cocok, kerjakan dan pasang semuanya".
- **`20261230_150_ai_trader_points.sql`** (sha256 `de9d2ed8…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back), then applied (17:41 UTC), before the gateway and the engine of this change. New `ai_trader.point` (a way of going in and what EDGE counted of it). `ai_trader.decision`: + `point_id`, `hold_hours`, `weighed`. `ai_trader.strategy`: + `weighed`. `ai_trader.account`: + `must_statistician` (false for `claude-1`). `ai_trader.experiment_coin.verdict`: 30 trades are no part of it, for the five results that lacked only that.
- **Read back:** the columns; must_statistician true for claude-2 to claude-10; 904 supported, 5,121 unclear, 4,467 rejected. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-30 — EXEC-AI-TRADER: a week in place of 48 hours, an extreme behind each entry, how a test won and lost

- **The user's go (2026-12-30):** "Oke, jalankan tahap 1 sekarang"; "batas trade maks hold 48 jam tolong dihilangkan juga ya, ganti dengan seminggu".
- **`20261230_140_ai_trader_exits.sql`** (sha256 `9cfeeb1a…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back), then applied (16:39 UTC), before the gateway and the engine of this change. `ai_trader.account`: `hold_hours` 168 (default too), + `must_extreme` (false for `claude-1`). `ai_trader.strategy` and the signals still on their way: `hold_hours` 48 where none or more was named, for they were counted with 48. `ai_trader.experiment_coin`: + `average_win_pct`, `average_loss_pct`, `ci_low_pct`. `ai_trader.trade`: + `shift_at`.
- **Read back:** ten accounts at 168; 284 versions of strategies at 48, 24 or 12; the ten open trades keep the time they went in with. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-30 — PKPK pulled again after its split 1:10 of 29 December (UPDATE_TABLE.md part C)

- **Go:** the user, 2026-12-30: "Oke, sesuaikan harga PKPK. Lihat prosedurnya." ERRORS D22, M1111, M1477. All times UTC; jobs on orc-test-runner from a clean copy of `main` (`911e47e5f`), one at a time, each write after its dry run, `DATABASE_URL` removed after each (`VAR_REMOVED`). No migration, table, column or grant changes.
- **Daily prices** (`price_job.py`, dry run `a500be0d`, write `fd6aaca2` 10:07, after the day's price cron): 2,093 stored rows (2018-01-02 to 2026-12-30) against TradingView: one ratio, exactly 10, on the 2,091 rows up to 28 December, 1 on the two after; no date missing, no odd day. 28 December closes at 700 (was 7,000); 29 December 675, −3.6 % (read as −90.4 %).
- **The share count of 29 December** (`shares_row_job.py`, dry run `7bf6c7ff`, write `b153ccb0`): 120,000,001.8 → 12,000,000,000 shares (turned round in the source's row, as PRDA's); market value 81.0B → 8.1T, `free_float_pct` empty → 99.8251.
- **Indicators:** Feature 01 by its worker, 2,093 rows, every close equal to the price; Feature 04 by `f04_job.py` (`e05ffb15`, `claim_repair`), 2,093 rows, 7 checkpoints, every close equal, the queue DONE. The day's own Feature 04 run (10:09) counts PKPK as its one failure of 858: it met the rewritten history before this job.
- **Sector figures** (Feature 08, `backfill_job.py` from 2026-12-28; dry run `48c801dc`, write `b99ec08e`): 3 dates, 210 rows, the independent validator 0 differences. 30 December: Energy +1.2643 % → +1.2775 %, Oil, Gas & Coal Support +2.0277 % → +2.1392 %; 29 December as it was.
- **Intraday** (`intraday_job.py`, dry run `3437c112` 09:30, write `8e4a35c4` 10:55, after the day's intraday cron): four series `rescale`, factor 0.1, 0 invalid: 5m 7,134 of 7,494 rows changed (2,400 older than TradingView's reach multiplied), 15m 5,857 of 5,977 (626 multiplied), 1h 5,577 of 5,609, 4h 3,158 of 3,166; the intraday Feature 01 and 04 queue DONE.
- **Publication (terminal-publisher's own log):** its runs follow the price and intraday crons. 10:08 the price file with PKPK written again (`packs_republished` PKPK), 10:50 the sector files, 12:01 PKPK's four intraday series; the run of 12:00 to 12:07 (19:00 WIB) compared every year of every stock with the database: 0 files to write, the price file the same. Both sites read these files.
- **Open: the intraday bars of 28 December** stand at 66.5 to 71.25 in every timeframe, the daily candle at 665 to 712.5 (all other days agree). TradingView's own bars of that day were right at 09:30 and divided once more by 10:36, when the cron read them. `intraday_scale_job.py` (dry run `76ec21ee`) answers `judge_unclear`: its third source, the broker rows, ends at 23 December. Not written. The daily intraday cron reads that day again while it is in its window; else step 2b once the broker data holds the day (EXEC.md UD1121).


## 2026-12-30 — EXEC-AI-TRADER: the signals are followed as a trade goes in live

- **The user's go (2026-12-30):** "Ok", to "Boleh saya ubah statistik EDGE supaya masuk 5 menit sesudah candle tutup, di masa yang data 5 menitnya ada?"
- **`20261230_130_ai_trader_signals_as_live.sql`** (sha256 `5101f4a9…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back), then applied (13:07 UTC), after the engine that counts the new way ran. `ai_trader.signal`: what became of the signals followed so far (81 signals, the first of 29 December) is let go and counted again by `ai-trader-engine` from candles that are all still held. What was true at the close, the distances and what was answered: untouched.
- **Read back:** 81 signals, none followed at that moment. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-30 — EXEC-AI-TRADER: a strategy keeps the test of its rule

- **The user's go (2026-12-30):** as in `RAILWAY_CHANGELOG.md` of the same day: verify the findings of the audit, mend what is a fault of the system, install.
- **`20261230_120_ai_trader_tests_stay.sql`** (sha256 `216fbcdb…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back), then applied (11:24 UTC). `ai_trader.strategy`: `experiments` and `experiment_rules` of the version before given back to 9 versions that were saved without them while their entry rule was the same (ERRORS M1746). `ai_trader.replay`: 115 rows due again, for a missing figure is judged otherwise since (M1744); their figures stay until the new count. No table, no column, no right.
- **Read back:** the nine; one launched strategy without a test is left (its rule was changed). 255 strategies, 16 trades as before. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema).

## 2026-12-30 — EXEC-AI-TRADER: what EDGE counts of a strategy

- **The user's go (2026-12-30):** "Gas", to the recap of six pieces of work with three figures of the installer (they differ: another number of trades by more than 10% and at least 3; a confidence interval from 5 trades; a summary after 3 days). The live site is not in it.
- **`20261230_110_ai_trader_replay.sql`** (sha256 `daf883ea…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back, 09:59 UTC), then applied (10:00 UTC), before the services. A new table `ai_trader.replay`, one row a version of a strategy: when it was tried and counted, the figures, and why a count failed. `ai_trader_engine` reads, adds and changes, `ai_trader_runtime` reads; nobody deletes. No row changed; the services of before ran on it.
- **Read back:** its five columns, the rights, 252 strategies and 16 trades as before, no row. A second run refuses. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/replay/migrate_110_*.log`. Rollback: the block at the end of the file.

## 2026-12-30 — EXEC-AI-TRADER: the talks of the owner with an AI

- **The user's go (2026-12-30):** "E2 ok", then "Ok" to the mock-up and its four points. The live site is not in it.
- **`20261230_100_ai_trader_talk.sql`** (sha256 `bfacde5a…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back, 08:04 UTC), then applied (08:10 UTC), before the services. New tables `ai_trader.talk` and `ai_trader.said`, a new column `ai_trader.run.waits_at`: `ai_trader_engine` begins talks and writes the owner's words, `ai_trader_runtime` writes those of the AI; both mark words as given, nobody changes or deletes them. No row changed; the services of before ran on it.
- **Read back:** no talk, no word, no run that waits; `ai_trader_runtime` may not begin a talk. A second run refuses. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). Rollback: the block at the end of the file.

## 2026-12-30 — EXEC-COIN-ALERTS: the alerts of coins

- **The user's go (2026-12-30):** "Ok sure", to "Boleh saya pasang alert koin ke beta, mencakup ketiga langkah di atas?" (the database takes a coin's code, the alert engine's lock to the live site opened for a while, the beta's pages).
- **`20261230_010_edge_bff_alerts_instrument_code.sql`** (sha256 `1a79cbac…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back, 07:52 UTC), then applied (07:53), before the code. `edge_bff.alerts` and `edge_bff.alert_events` take a ticker CLASS:CODE beside an IDX code, `edge_bff.alerts` the timeframe `30m`. Expand-only: older code, the live site's included, writes what it wrote.
- **Read back:** the three checks as written and validated; the one alert and its four events of the beta as before, none of the live site. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/terminal_api/alerts/coins_install/migrate_010_*.log`. Rollback: the block at the migration's end, once no row holds a coin or 30m.

## 2026-12-30 — ERRORS M1732: two days whose liquidations nobody wrote down are not known

- **The user's go (2026-12-30):** "boleh", to the reload of the data of 8 November 2022 and 1 November 2021 with the install of the futures audit's fixes.
- **`asset_derivative_long`** (no migration): the step `derivatives_long` run again for BTC, ETH and XMR with the rule `thin_days` (`asset-price-loader` `81f74cf1`, 07:09 to 07:10 UTC): 133,522 rows, 3 log rows SUCCESS (`LONG_CANDLES`, cutoff 2026-12-30T00:00Z).
- **Read back:** the publisher wrote the three coins again (07:39 to 07:41 UTC, `why={"derivatives":3}`). The three new daily files against the ones before, every column of 9,364 rows: 12 figures differ, the liquidations of both sides on 1 November 2021 and 8 November 2022, a number before and null now; nothing else.

## 2026-12-30 — EXEC-AI-TRADER: what comes while an AI works goes to the session at work

- **The user's go (2026-12-30):** "Beresin aja di 1 sesi", then "Kerjakan juga: satu sesi per AI, perbaikan nomor 1 sampai 6, dan pilihan "atau", termasuk label uji di halaman beta". The live site is not in it.
- **`20261229_170_ai_trader_one_session.sql`** (sha256 `be47e158…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back, 19:53 UTC of the 29th), then applied (19:55 UTC), before the services. A new table `ai_trader.added` (call, when, words, whether of the owner, when it was given): `ai_trader_engine` reads, adds and marks as given, `ai_trader_runtime` reads and marks; nobody deletes. No row changed; the services of before ran on it.
- **Read back:** its six columns, 24 tables, 102 calls as before. A second run refuses. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/one_session/migrate_170_*.log`. Rollback: the block at the end of the file.

## 2026-12-30 — EXEC-AI-TRADER: an entry may wait for its price

- **The user's go (2026-12-30):** "Boleh.", "Usul kamu sudah oke", then "Oke, ya udah boleh.", to "saya boleh memasang halaman ke beta, membuat order menunggu di ai-trader-engine dan ai-gateway (dev), lalu memasang prompt-nya ke sepuluh AI?" The live site is not in it.
- **`20261229_160_ai_trader_waiting.sql`** (sha256 `5848881d…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back, 18:25 UTC of the 29th), then applied (18:26 UTC), before the services. `ai_trader.decision` and `ai_trader.trade` have `enter_at` and `enter_until`; the stop and the target of an entry stand on their sides of the price it goes in at (`coalesce(enter_at, price)`), so a long that waits below may have its target below the price of now. No table, no index, no rows changed; the services of before ran on it.
- **Read back:** the four columns; 4 positions alive and 35 decisions as before. Locally: a second run refuses, the rollback block takes it out, and it applies again. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/waiting/migrate_160_*.log`. Rollback: the block at the end of the file.

## 2026-12-29 — EXEC-AI-TRADER: a launched strategy goes in by itself, and the limits the owner named are the only ones

- **The user's go (2026-12-29):** "Sisanya oke", to "bolehkah saya membangun yang belum jadi, lalu memasang semuanya di dev dan beta untuk sepuluh AI, termasuk prompt barunya?", with the sub-agents on another model and the open positions first. `dev` and the beta; the live site is not in it.
- **`20261229_150_ai_trader_auto.sql`** (sha256 `890a7586…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back), then applied (16:34 UTC), before the services. The ten accounts and the defaults: risk 3%, all positions together 25x, at least 1x each, 48 hours, 30 calls a day; `strategy.launched` (none of the 114 versions was: every strategy starts as a draft); `decision.by_edge`, `trade_id` and the calls near a stop or a target; `trade.hold_hours`, `ended_by` takes `time`; more than one position on a coin (the index `trade_one_a_coin` dropped); a test of up to 500 indicators and its verdict from the four figures; the engine's role may write a decision.
- **`20261229_151_ai_trader_auto_limits_gone.sql`** (sha256 `f1103812…`): applied 16:37 UTC, after the services that no longer read them: `account.max_open`, `day_loss_pct`, `calls_per_hour`, `must_be_tested` dropped.
- **The engine stood still for a minute after 151** (ERRORS M1697): a column dropped from a table that an open connection had read by a prepared `SELECT *`. The engine and the gateway were started again.
- **Read back:** the account's columns as the file has them; 0 closes or moves without their trade. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/auto/migrate_*.log`. Rollback: the block at the end of each file, 151 before 150.

## 2026-12-29 — EXEC-AI-TRADER, the pilot: every signal of the AI traders is a row, taken or passed over

- **The user's go (2026-12-29):** "both a", to the package of five fixes that came out of the audit of that day and its two questions (8 positions at once; only what to avoid is shared). `dev` and the beta; the live site is not in it.
- **`20261229_140_ai_trader_signals.sql`** (sha256 `a5414aa2…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back, 11:07 UTC), then applied (11:09 UTC). A new table `ai_trader.signal` (written by the engine's role, read by both); `strategy.entry`; `alarm.setup` and `alarm.strategy_id`, 8 conditions (it was 6); `decision` takes `pass` with `why_not`, `signal_id`, `timeframe`, `stop_distance`, `target_distance`; the view `ended` leaves `pass` out; `account.max_open` 5 to 8 for the ten accounts and as the default.
- **Read back:** 10 accounts at 8; 96 alarms, 45 strategy versions and 10 decisions kept; in the rehearsal the gateway's role is refused at a signal, the engine's at a delete. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/signals/migrate_*.log`. Rollback block at the end of the file.

## 2026-12-29 — EXEC-AI-TRADER: what each rule of a test made, and whether a close was asked for by the rules

- **The user's go (2026-12-29):** "OK B", to the texts shown and to the results kept rule by rule. `dev` and the beta; the live site is not in it.
- **`20261229_130_ai_trader_rule_results.sql`** (sha256 `cfe19084…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back, 09:22 UTC), then applied (09:24 UTC). `ai_trader.experiment_coin` has `rule` (now in its key) and `without_best_pct`; `ai_trader.strategy` has `experiment_rules`; `ai_trader.decision` and `ai_trader.trade` have `by_rule`. 353 results of 34 tests and 32 versions of strategies kept, all without a rule's name: they are from before.
- **Read back:** the gateway's role is refused at a change of a result; the key, the check on `by_rule` and the rights as the file has them. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/cases/rules_*.log`. Rollback: the block at the end of the file.

## 2026-12-29 — EXEC-AI-TRADER: what the AI traders are reminded of, and what the price did after a ring

- **The user's go (2026-12-29):** "go", to the gaps found after "audit lagi, ada celah apa saja". `dev` and the beta; the live site is not in it.
- **`20261229_120_ai_trader_lessons.sql`** (sha256 `793e86ab…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back, 08:23 UTC), then applied (08:30 UTC). `ai_trader.note.cause` takes `target_too_far`; `ai_trader.strategy` has `hold_hours` and `trades` (21 versions kept, none has either); one new table, `ai_trader.ring_after` (written by the engine's role, read by both).
- **Read back:** in the rehearsal the gateway's role is refused at a write of `ring_after`, the engine's at a change of it. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/cases/lessons_*.log`. Rollback: the block at the end of the file.

## 2026-12-29 — EXEC-AI-TRADER: the theme of each AI trader is its owner's to change

- **The user's go (2026-12-29):** "Ok, Ok tema juga", to the mockup of the page and the five new AIs. `dev` and the beta; the live site is not in it.
- **`20261229_110_ai_trader_themes.sql`** (sha256 `4b5c12e6…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back, 05:18 UTC), then applied (05:23 UTC). One new table, `ai_trader.theme` (written by the engine's role, read by both), with the ten themes as the scheduled tasks had them; the function `ai_trader.retire_all` (the engine's alone).
- **Read back:** in the rehearsal the gateway's role is refused at a theme and at the function, the engine's at a strategy. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/cases/theme_*.log`. Rollback: the block at the end of the file.

## 2026-12-29 — EXEC-AI-TRADER: a test written down coin by coin, and every trade that ended as a case

- **The user's go (2026-12-29):** "data uji OK pakai tahap B", "kerjakan dulu nanti saya akan sambungkan later" and "1ya" (at most $5 a month more), to the plan in five stages for `dev` and the beta. The live site is not in it.
- **`20261229_100_ai_trader_cases.sql`** (sha256 `69583150…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back), then applied, about 04:37 to 04:40 UTC. Two new tables: `ai_trader.experiment_coin` (written by the gateway's role) and `ai_trader.trade_moment` (written by the engine's); `ai_trader.note` + `trade_id`, `cause`, `replaces` and the kinds `avoid` and `idea`. No row changed: 20 notes, 28 results and 1 closed trade as before.
- **Read back:** in the rehearsal the gateway's role is refused at a moment, the engine's at a test and at changing a moment, and a cause without a trade is refused. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/cases/`. Rollback: the block at the end of the file.

## 2026-12-29 — UD675: the cache drop leaves out the lock of an always-on service (ERRORS M1592)

- **The user's go (2026-12-29):** "Perbaiki pembersihnya", to "Boleh saya buat dan pasang perbaikan pembersih memori Postgres ini?", asked with the cause, the three parts and that the AI traders' engine starts again.
- **`20261229_010_evict_leaves_out_only_copy.sql`** (sha256 `5ce659d3…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back) 03:10 UTC, applied 03:11 UTC. One condition of `public.evict_file_cache()`: an advisory lock of the class `only_copy` is no job. No table, no row, no grant; owner, SECURITY DEFINER, search_path and the revoked EXECUTE read back as before.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (no table, no column). **Logs:** `verification/pg_evict/only_copy/`.

## 2026-12-28 — EXEC-AI-TRADER, five AIs: what a call hands over to the next, files, the confirmation of an entry, five positions

- **The user's go (2026-12-28):** "go, mulai bangun kelima AI sekarang", to a list of what had been decided and seven proposals (the handoff with figures the system fills in, files within limits, the reason kept with its position, entries refused without a technical indicator, the sentences that kept the AIs from being called, closing early, the order of starting). The live site is not in it.
- **`20261228_130_ai_trader_handoff.sql`** (sha256 `3a797c01…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back), then applied, 15:27 to 15:29 UTC. Two new tables (handoff, file), the view `ended`, the function `make_room` (the engine's alone: no role of the AI traders may delete), new columns `account.must_confirm` and `decision.confirmed_by`;
  defaults and the one account changed: `max_open` 3 to 5, `rest_minutes` 240 to 120, `must_confirm` false for `claude-1` ("Claude 1 bebas").
- **Read back:** the gateway's role is refused at `make_room` and at changing a handoff, the engine's at reading a file and at writing a handoff. **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/five/`. Rollback: the block at the end of the file.

## 2026-12-28 — EXEC-AI-TRADER stage 4: the AI traders' own alarms, their owner's calls, a limit a day

- **The user's go (2026-12-28):** "Oke, pasang", to "Setuju dengan tambahan instruksi AI itu?" and "Boleh saya pasang kelima langkah?" (the tables; the three services; the keys of slots 2 to 10; the page on the beta; the AI's instructions). The live site is not in it.
- **`20261228_120_ai_trader_alarms.sql`** (sha256 `f4a18e78…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back, 10:53 UTC), then applied (job `0efba252`, 10:55 UTC). Four new tables (alarm, alarm_state, alarm_ring, owner_call); new columns `account.calls_per_day` (24), `run.owner`, `trade.not_entered`, `engine.judged_at`. No row changed.
- **Read back:** the gateway's role is refused at a ring, at the owner's calls and at a trade; the engine's at an alarm and at `edge_bff.strategy_trades`. 3 decisions, 1 call and 7 hours of value stood as before.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/stage4/`. Rollback: the block at the end of the file.

## 2026-12-28 — EXEC-AI-TRADER stage 3: the AI traders' paper accounts in `ai_trader`, and the engine's login

- **The user's go (2026-12-28):** "ok, pasang di dev dan beta sekalian logonya", to the four steps asked on this date (the tables and the login; the two services again; the new service `ai-trader-engine`; `main` and the beta).
- **`20261228_110_ai_trader_engine.sql`** (sha256 `a845b50d…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back, job `91a5aa8c`), then applied (job `f87fee45`, 04:46 UTC). Six new tables (account, run, trade, handled, engine, equity) and the role `ai_trader_engine`, which reads the schema
  and writes those six alone; the gateway's role may read five of them. No existing table, row or grant changed.
- **`ai_trader_engine_login`** made by `scripts/provision_ai_gateway_login.py` (job `445b2a82`): SELECT on 12 tables, INSERT on 6, UPDATE on 4, nothing outside the schema and nothing to delete; its password is a Railway variable of `ai-trader-engine`, never printed.
- **Read back:** the engine's role is refused at `edge_bff.strategy_trades` and at changing a decision, the gateway's at changing a trade.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/stage3/`. Rollback: the block at the end of the file.

## 2026-12-28 — EXEC-AI-TRADER stage 2: the AI traders' journal, schema `ai_trader`, and its login

- **The user's go (2026-12-28):** "ok", to "Boleh saya jalankan langkah 1 sampai 3 di `dev`: membuat tabel jurnal AI beserta akunnya di database, memasang ulang `asset-indicator-worker`, dan memasang `ai-gateway` dengan alamat internet yang dikunci?".
- **`20261228_100_ai_trader_journal.sql`** (sha256 `e34d6cfd…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back), then applied, 01:28 UTC. A new operational schema of six tables (experiment, experiment_result, strategy, decision, note, call), two domains and the role `ai_trader_runtime`,
  which may SELECT and INSERT there and nothing else. No existing table, role, grant or row changed.
- **`ai_gateway_login`** made by `scripts/provision_ai_gateway_login.py` (job `5c65cce4`): it reaches exactly those six tables; its password is a Railway variable of `ai-gateway`, never printed.
- **Read back:** the role is refused at `edge_bff.strategy_trades`; the rows of the trader `install-check` are those of the installation check and stay, for nothing here is deleted.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/stage2/`. Rollback: the block at the end of the file.

## 2026-12-28 — Postgres-Assets: the role `asset_reader` may call `evict_file_cache()` (UD975)

- **The user's go (2026-12-28):** "Go, pasang".
- **Migration `20261228_014_publisher_drops_the_cache.sql`** (sha256 `e214764c…`, applied 03:07 UTC by the loader's step `migrate`): `GRANT EXECUTE` on the one function, and its comment. No table, row or other right changes. Read back: asset-publisher, whose login holds that role, called it at 03:10 UTC.

## 2026-12-28 — Postgres-Assets: the stored candles of Binance pairs written as Binance's own (UD963, UD966; ERRORS M1535, M1536)

- **The user's go (2026-12-28):** "Ok boleh sekalian" (RAILWAY_CHANGELOG this date).
- **Migration `20261228_013_load_log_exact.sql`** (sha256 `cf3230b3…`, 27 December 20:49 UTC): the text of `asset_load_log.mode` alone.
- **`asset_price`** (27 December, 21:17 to 22:09 UTC, the step `exact` of asset-price-loader, `mode` `exact` in `asset_load_log`): 30,624 candles of 122 coins: 1D 578 (45 coins), 4h 3,640 (94), 1h 526 (119), 30m 1,690 (117), 15m 4,989 (117), 5m 19,201 (117); 686 of them new rows. The weeks and months of the coins whose days changed were made again. The replaced values are not
  kept; `backfill` and `archive` bring them back.
- **Left as they were:** LINK on 12 March 2020 (Binance's low is 0.0001), the time before SUN's change of unit and SNDKB's split, and series with fewer than 100 candles.
- **Read back (28 December, 01:35 UTC, `verification/asset_door/longer_vs_hourly.py`):** one day of 171,017 and one 4-hour candle of 1,035,012 differ from the hours by more than 0.1 % (LINK's); before, 371 and 2,275.

## 2026-12-27 — EXEC-AI-TRADER stage 1: the asset-indicator-worker's terminal-api account

- **The user's go (2026-12-28 WIB):** "Ok", to "Boleh saya jalankan keempat langkah pemasangan itu di `dev`?", whose first step was one read-only service account.
- **`20261227_130_terminal_asset_indicator_worker_account.sql`** (sha256 `612a2b81…`), on orc-test-runner with `migration_job.py`: rehearsed (job `7877953d`, rolled back), then applied (job `4588242e`, 20:56 UTC). Expand-only, operational schema `terminal`: one service row
  `asset-indicator-worker@terminal.local`. No existing table, role, grant or row changed.
- **Read back:** seven service accounts, six owners and two persons as before; `terminal_runtime` reads the row.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/ai_trader/stage1/`. Rollback: the block at the end of the file.

## 2026-12-27 — EXEC-STRATEGY-ENGINE: since when each setup is watched, and a trade's leverage (ERRORS M1531)

- **The user's go (2026-12-27):** "Oke, boleh.", to "Boleh saya pasang perbaikan ini ke beta?", whose first step was two small columns in the database.
- **`20261227_120_edge_bff_strategy_watch.sql`** (sha256 `be534678…`), on orc-test-runner with `migration_job.py`: rehearsed (job `c627db3b`, rolled back), then applied (job `911b5adc`, 20:22 UTC). Expand-only, operational schema `edge_bff`: `strategy_engine.setups` (jsonb, filled for the one row from its start), `strategy_trades.leverage`, and one more
  value of `strategy_trades.skipped_for` (`not_watched`). No row lost, no grant changed.
- **Read back:** CRYPTO:HYPE holds its four setups since 19:23:47 UTC; `edge_bff_runtime` reads both columns; no trade yet.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schema). **Logs:** `verification/strategy_monitor/s3/watch_dryrun.log`, `watch_apply.log`. Rollback: the block at the end of the file.

## 2026-12-27 — Postgres-Assets: funding rates and "none liquidated" nobody had recorded taken out (ERRORS M1525)

- **The user's go (2026-12-27):** "setiap temuan kau verifikasi, unless butuh konfirmasi saya, sync to main and deploy again" (the crypto audit).
- **`asset_derivative_long`** (no migration): the step `derivatives_long` run again for the 11 coins with the new rules (`asset-price-loader` `2386bf6b`, 19:33 to 19:34 UTC): 437,943 rows, 11 log rows SUCCESS (`LONG_CANDLES`, cutoff 2026-12-27T12:00Z). It replaces what lies within TradingView's reach and leaves what is older.
- **What changed, read back in XMR's published files:** the funding rate of 535 days (2020-07-15 to 2021-12-31) from an invented +0.0100 % to unknown; liquidations from 0 to unknown on 2021-10-25 to 31, 2023-08-16 and 2025-06-28 12:00 to 07-01 16:00 UTC. No other figure of 2,519 days.

## 2026-12-27 — EXEC-STRATEGY-ENGINE S3: the Strategy Monitor's three tables and the strategy-worker's terminal-api account

- **The user's go (2026-12-27):** "Ok", to "Boleh saya pasang Strategy Monitor di beta dengan empat langkah di atas?", whose first step was the three tables.
- **`20261227_100_edge_bff_strategy.sql`** (sha256 `38a879c0…`) and **`20261227_110_terminal_strategy_worker_account.sql`** (`e74c03f1…`), on orc-test-runner with `migration_job.py`: rehearsed (job `76769f48`, rolled back), then applied (19:09 UTC). Expand-only, operational schemas `edge_bff` and
  `terminal`: tables `strategy_engine` (4 columns), `strategy_trades` (30), `strategy_settings` (5), the capability `strategy_monitor.view` that no plan holds, one service row `strategy-worker@terminal.local`. No existing table, role, grant or row changed.
- **Read back:** `edge_bff_runtime` holds SELECT, INSERT and UPDATE and reads the three (0 rows then); `plan_capabilities` has no row of the capability. After the beta's deploy: one row in `strategy_engine` (CRYPTO:HYPE, since 19:23:46 UTC), no trade.
- **`DATABASE_SCHEMA.md`** and the catalogs: unchanged (operational schemas). **Logs:** `verification/strategy_monitor/s3/`. Rollback: the block at the end of each file (the paper trades are lost).

## 2026-12-27 — UD954: a Paid account's data limits, 1,500 files an hour and 2,000 MB a day (ERRORS M1508)

- **The user's go (2026-12-27):** "Naikkan batas Paid", to "Boleh saya naikkan batas Paid di live menjadi 1.500 berkas per jam dan 2.000 MB per hari?".
- **`20261227_090_edge_bff_paid_data_limits.sql`** (sha256 `850c4678…`), on orc-test-runner with `migration_job.py`: rehearsed and rolled back, then applied 15:40 UTC. Operational schema `edge_bff`: two values of `plan_capabilities` (`terminal.files_per_hour` 300 to 1500, `terminal.megabytes_per_day` 500 to 2000)
  of the sold plan, their version one up; no table, right, index or catalog row changes.
- **Read back:** the database (`paid` 1500, 2000, 60 and 200 stocks; `free` 300, 500, 60, 200; no account has a limit of its own) and the live site's session answer of a Paid and a Free account. No deploy: the servers read the plan at every request.
- **`DATABASE_SCHEMA.md`:** unchanged. **Logs:** `verification/edge_multiuser/live_parity/limits_dryrun.log`, `limits_apply.log`. Rollback: the block at the end of the file.

## 2026-12-27 — UD672: seventeen daily candles adjusted twice written right, and what is computed from them (ERRORS M1502)

- **The user's go (2026-12-27):** "Perbaiki candle harian", to "Boleh saya perbaiki 17 candle harian itu dan menambahkan pengecekan hariannya?", asked with the examples, the twelve stocks, that the indicators and sector figures are calculated again and that a Backtest on these stocks can change a little.
- **`Price_Stock_Indonesia_IDX`**, `verification/price_gap_0917/jobs/daily_scale_job.py` (dry run, then written 13:31 UTC): 17 of 17 rows: open, high, low, close and `market_cap` times the factor, `volume` divided by it. SDRA 2024-03-15, 03-28, 04-18 (1.048, 1.048, 1.044), PUDP 2024-06-28 (2), GMFI 2024-12-17, 12-18 (1.032), BEEF 2025-05-21, 05-22 (1.14), MINA 2025-07-03 (1.238), BUVA 2025-10-29 (1.157), CSIS 2025-12-17, 12-18 (1.057), WGSH 2026-03-31 (2), CNMA 2026-04-09 (1.02), ELPI 2026-07-01 (1.196), PEGE 2026-07-02 (1.049), SPMA 2026-07-03 (1.3). The old rows: `migration_archive.index_feature_rows`, snapshot `020a3101-8fb6-47ae-90ed-9a0baa0b7062`, source `Price_Stock_Indonesia_IDX`.
- **Feature 01** by its worker; **Feature 04** by `verification/universe_63/f04_job.py` (`claim_repair`; the dry run differs from the stored rows from the written date on and not before): the 12 stocks, 20,548 rows, every close equal to the price, the queue 934 DONE.
- **`Feature_08_Group_Daily`** from 14 March 2024, `verification/sector_analysis/db/backfill/backfill_job.py` (dry run without a difference; written 13:51 to 13:54 UTC, a commit per date): 662 dates, 46,340 rows, VERDICT APPLY_OK. Read back on four dates against the rows before: only groups that hold one of the 12 stocks move, with IHSG and the groups whose index they carry into. Logistics & Deliveries on 1 July 2026 -6.76% to -1.51% (ELPI), Transportation & Logistic -4.00% to -1.41%, Software on 31 March 2026 -4.42% to -1.18% (WGSH), IHSG by 0.02 points at the most. Four starts of this job before it wrote nothing (ERRORS M1501).
- **`DATABASE_SCHEMA.md`:** unchanged. **Logs:** `verification/daily_scale_20261227/`.

## 2026-12-27 — UD671: twelve more intraday sessions on the daily scale, three of the first twenty put back (ERRORS M1477, M1502)

- **The user's go (2026-12-27):** "Perbaiki 25 hari", to "Perbaiki juga 25 hari itu?".
- **`price_stock_idx_intraday`**, `verification/price_gap_0917/jobs/intraday_scale_job.py`, dry run, then written 13:14 UTC: 12 sessions (137 bars). 13 of the 25 refused (`daily_is_off` 12, `judge_unclear` 1): their intraday bars are right and the daily candle is not. **Put back** as they were before the write of 12:25 UTC (103 bars): PUDP 2024-06-28, WGSH 2026-03-31, SPMA 2026-07-03, for the same reason. The rows replaced: `migration_archive.index_feature_rows`, snapshot `d77e1a50-1b93-4a76-a935-b836d609678e`.
- **The features:** 26 series calculated again (Feature 01 intraday 89,973 rows, Feature 04 intraday 126,769), none failed.
- **Read back, all 45 sessions of the two rounds:** 29 equal their daily candle in high, low and close; 16 differ by the factor of a wrong daily candle, not written (UD672).
- **Published:** the publisher by hand, done 13:22 UTC: 30 files, no failed family. Its check lists four sessions (their daily candle is the wrong one, UD672).
- **Logs:** `verification/new_listings_20261227/scale2_dry.log`, `scale2_apply.log`.

## 2026-12-27 — EXEC-LIVE-PARITY stage 5: what each plan opens on the live site (the new Screener's rights; Leaderboard, Broker P&L and Pattern Scan for Paid)

- **The user's go (2026-12-27):** "Mulai pasang ke live", with the order named ("Pindahkan situs live ke versi beta, lalu buka hak Paid di database").
- **`20261227_060_edge_bff_screener2_rights.sql`** (sha256 `2546c9e7…`) and **`20261227_070_edge_bff_paid_opens_every_page.sql`** (sha256 `e984cb06…`), on orc-test-runner with `migration_job.py`: rehearsed (job `634405c8`, rolled back), then applied (job `36701995`, 13:22 UTC), after the live site ran `5827ebeaf`. Eight capabilities added, the rows of `free`, `guest` and `paid`; Paid's two locked cards removed.
- **Read back:** `free` and `guest`: the example of the new Screener and the cards of Alerts, Broker P&L, Leaderboard and Pattern Scan; `paid`: the five pages, all ready-made screens, own filters, 20 conditions, 50 saved screens. Operational schema `edge_bff`: no `Table_Catalog` entry, `DATABASE_SCHEMA.md` unchanged.
- **Two accounts nobody owns** (`edge_check_free`, `edge_check_paid`, addresses of example.com, marked as test accounts with their audit rows; `verification/edge_multiuser/live_parity/check_accounts_job.py`): made for the check of the live site as each plan, switched off after it. Switched off 2026-12-27 16:20 UTC by the same script (`off`): no password, 9 sessions ended, the mark taken off, the accounts disabled.
- **Logs:** `verification/edge_multiuser/live_parity/rights_dryrun.log`, `rights_apply.log`. Rollback: the block at the end of `_070`, then of `_060`.
## 2026-12-27 — Postgres-Assets: the running funding rate and the liquidations before their 5 minutes (EXEC-ASSET-DERIVATIVES, ERRORS M1497, migration 012)

- **The user's go:** "ok", to "Boleh saya pasang ke Terminal beta dan tarik riwayat panjang funding dan likuidasi untuk 11 koin?" (2026-12-27).
- **Schema:** `20261227_012_derivatives_long_candles.sql` (sha256 `9e3168dc…`, applied 12:53 UTC by asset-price-loader `c37f83d8`): `asset_derivative_long`, the data set `LONG_CANDLES` in the log's check, catalog rows. Expand-only.
- **Data:** 11 coins from TradingView (anonymous), 438,253 rows in 1.0 minute: BTC and ETH 38,556 each, RAY 66,818, XMR 56,423, CVX 47,942, PEPE 44,503, LIT 42,099, HYPE 36,982, PUMP 35,065, GRAM 17,663, DATA 13,646. Of the figures the 5 minutes have too, 435,286 compared, none differs.
- **Read back:** BTC's published 1D and 1H files against TradingView read again: 31,739 figures, none differs, no hole after the first.

## 2026-12-27 — UD938: the AI Screener's search history, each person's own (`edge_bff.ai_screener_history`)

- **The user's go (2026-12-27):** "Pasang ke beta", to "Mau saya pasang semuanya ke beta sekarang?", asked with the new table named.
- **`20261227_080_edge_bff_ai_screener_history.sql`** (sha256 `828243b5…`), on orc-test-runner with `migration_job.py`: rehearsed (job `2e20b841`, rolled back), then applied (job `95882faf`, 12:55 UTC). Expand-only: one new table of six columns and four indexes in the operational schema `edge_bff`; no other table, role or grant changed, no market data in it.
- **Read back:** `edge_bff_runtime` holds SELECT, INSERT, UPDATE and DELETE and reads it (0 rows); `market_ai_sql_reader` is refused (the schema is not the AI's). `edge_bff` tables stand outside `DATABASE_SCHEMA.md` and the catalogs (operational).
- **Kept:** 90 days after a conversation's last question, 500 conversations a person; edge-bff deletes what is past it (`apps/edge-bff/app/ai_screener_history.py`). `scripts/provision_edge_bff_login.py` knows the table's grants. Rollback: `DROP TABLE edge_bff.ai_screener_history` (deletes every history).

## 2026-12-27 — UD669: twenty intraday sessions put on the daily candle's scale; the catalog's texts on rounds and own sessions (ERRORS M1477, M1475)

- **The user's go (2026-12-27):** "Pasang semua saran" (UD669 A: "RDTX, CBRE, COCO, WGSH, BUAH, SAMF, KEJU, KDSI, PUDP, JECC, SONA, SPMA", 20 stock-days).
- **`20261227_050_catalog_round_rules_and_own_sessions.sql`** (sha256 `74f5d4bd…`), rehearsed, applied and read back: `Table_Catalog.update_rule` of 8 tables names the Stockbit round, `Column_Catalog` of 50 window columns says the sessions are the ticker's own. No table, column or signature changed: `DATABASE_SCHEMA.md` unchanged.
- **`price_stock_idx_intraday`**, `verification/price_gap_0917/jobs/intraday_scale_job.py`: two dry runs (the first left BUAH 20 October 2025 and KEJU 27 December 2024 unwritten: a 4h candle that changes scale inside itself; it is now built again from its 1h candles), then written 12:25 UTC: 20 of 20 sessions, 513 bars, one transaction each. The old rows: `migration_archive.index_feature_rows`, snapshot `82b4e7a5-d5dd-48a4-b9ff-64580c8ee643`, source `price_stock_idx_intraday`.
- **The features:** 32 series of the 12 stocks calculated again from their first changed bar (Feature 01 intraday 96,822 rows, Feature 04 intraday 141,275), none failed, the queue empty.
- **Read back over the whole table:** none of the 20 is further than 3% from its daily candle; the day's volume within 4% of the daily one. 55 other stock-days are further off (25 of another scale, 30 lacking bars): not written, asked as UD671.
- **Logs:** `verification/new_listings_20261227/scale_dry.log`, `scale_apply.log`, `migration3_apply.log`.

## 2026-12-27 — UD640, UD668: Trade Flow's catalog text; Feature 02 and 06's batch refresh deletes by date (ERRORS M1471)

- **The user's go (2026-12-27):** "Pasang Trade Flow kalau ujinya lulus"; "Percepatan 1 saja lakukan apabila ujinya lulus."
- **Rehearsed** (`migration_job.py` DRYRUN, job `ce900fa1`, rolled back) with the check on real data: ten stocks (ANDA, BUAT, ELSA, HRUM, INDY, LSIP, MAPI, SCMA, SSMS, WSKT), a start date of its own each, refreshed with the new functions: all 20,090 Feature 02 rows (2,160 written again) and 579 Feature 06 rows (61) since 1 October equal those stored in every column but `calculated_at`; 4.5 s and 0.4 s.
- **`20261227_030_trade_flow_daily_step_catalog.sql`** (sha256 `4a740358…`): `Table_Catalog.update_rule` of `IDX_Stock_Flow_Daily` names the round's step. **`20261227_040_feature_02_06_batch_delete_by_date.sql`** (sha256 `feac2562…`): `refresh_feature_02_batch`, `refresh_feature_06_batch` replaced (same rows, locks and formula; the delete reads by date). Applied 09:57 UTC and read back.
- **DATABASE_SCHEMA.md:** unchanged (no table, column or signature).

## 2026-12-27 — the Stockbit round `75a363d8`: the broker rows of BUAT, ANDA and WSKT, and what is computed from them (ERRORS M1465)

- **The user pressed Run Now** (06:33 UTC); SUCCESS 09:50 UTC, with the fill of `3d865de1`. 976 rows into `IDX_Broker_Summary` for 9 to 23 December: BUAT 11 dates, ANDA 7, WSKT 1; no other code changed.
- **Read back:** on all 19 stock-days the brokers' Regular lots x 100 equal the day's volume and buys equal sells; Features 05, 02, 03 and 06 hold each date; the IHSG's broker total equals the raw total on all 11 dates; Radar 20 dates again. IDXINFRA computed again from 2024-01-02 with WSKT's past (its cumulative nets since 2016).
- **Times:** Feature 02 992 s (M1471), Feature 06 201 s, IHSG 437 s, the 76 others 7,753 s (M1472), Radar 68 s.

## 2026-12-27 — UD929: the AI Screener tab's right (IDX Postgres)

- **The user's go (2026-12-27):** "Pasang ke beta" (RAILWAY_CHANGELOG.md holds the question).
- **`20261227_020_edge_bff_ai_screener_capability.sql`** (sha256 `b0d55b6c…`), on orc-test-runner with `migration_job.py`: rehearsed (job `f96fd416`, rolled back), then applied (job `db3a0e40`, 08:08 UTC). Expand-only, one row.
- **Read back:** `edge_bff.capabilities` holds `ai_screener.view` (a flag, no data scope; 83 rows in all); no row of `plan_capabilities` names it, so only the admin's `*` opens the tab.
- **DATABASE_SCHEMA.md:** unchanged (it covers the schema `public`).

## 2026-12-27 — Postgres-Assets: the derivatives per 5 minutes (EXEC-ASSET-DERIVATIVES, migration 011)

- **Schema:** `20261227_011_derivatives_5m.sql` (sha256 `2ccccb2c…`, applied 08:03 UTC by asset-price-loader `d562a368`): `asset_derivative_5m`, `asset_taker_5m`, two data sets more in the log's check, catalog rows. Expand-only.
- **Data:** ten coins from Binance's archive up to 25 December: 3,476,280 futures and 3,600,838 spot candles, 17 of 17 series; the running funding rate and the liquidations from TradingView as far back as it has them. Each hour proved against the 1h table: 22 of 289,709
  futures hours in which Binance's own 5m and 1h files differ keep their 5 minutes, 18 spot hours are longer than the stored ones (ERRORS M1481). From 26 December the live service writes them and Binance's daily files replace them.
- **The 1h tables** are summed from the 5 minutes since 08:10 UTC.


## 2026-12-27 — EXEC-NEW-LISTINGS: BUAT, ANDA and WSKT in the stock list, with prices and indicators (UD667, ERRORS M1465, M1466)

- **The user's go:** "Tambahkan ketiganya" (2026-12-27), to the question that named the stock list, the prices and the indicators. BUAT (listed 9 December), ANDA (15 December), WSKT (trading again since 23 December). Jobs on orc-test-runner, one at a time, `DATABASE_URL` removed after each; logs in `verification/new_listings_20261227/`.
- **Stock list:** `20261227_010_universe_add_buat_anda_wskt.sql` (sha256 `48587cd6…`), rehearsed (`7ab07dec`, rolled back), applied (`f00805de`). `IDX_Stock_Universe` 951 → 954 rows (862 → 865 stocks), `Universe_Equity_Description` 907 → 910, three open rows in `IDX_Stock_Universe_History`. Name and ISIN from TradingView; sector: ANDA Energy / Oil, Gas & Coal Support, BUAT Consumer Non-Cyclicals / Personal Care Products (the sources differ), WSKT Infrastructures / Building Construction.
- **Daily prices** (`Price_Stock_Indonesia_IDX`, TradingView, `scripts/backfill_idx_price_ticker.py`): BUAT 11 rows (9 to 23 December), ANDA 7 (15 to 23 December; `bd4840cf`), WSKT 1,290 (2018-01-02 to 2023-05-05 and 2026-12-23; `012ccffc`), 0 differences to the source. WSKT against our broker data: from 2022 the volume equals the lots on 307 of 315 days and the brokers' average price is in the day's range on all; before its rights issue of December 2021 one constant factor.
- **Indicators:** `Feature_01_Stock_Daily` by its worker, `Feature_04_Technical_Indicator` by `verification/universe_63/f04_job.py` (`364851bc`, `3875469c`): as many rows as prices, every close equal, 7 checkpoints each; the queue 910 DONE.
- **Market cap** (`verification/mcap/m3_history_job.py`, `ffa15c28`): WSKT 1,290 rows and 42 rows of `IDX_Shares_History`, 25 periods checked against TradingView's own figure, 0.0 % off. BUAT and ANDA have none: TradingView holds no share count of after their IPO.
- **Sector figures:** `Feature_08_Group_Daily` worked out again for 9 to 23 December (770 rows; dry run, then written), the independent check 0 differences. Earlier dates stay as they were: WSKT is not in the Infrastructures index of 2021 to 2023.
- **Not yet:** the broker rows of the three (BUAT from 9 December, ANDA from 15, WSKT on 23) and the IHSG's broker totals since 9 December: the next Stockbit round with a valid token (the loader is uploaded, RAILWAY_CHANGELOG 2026-12-27). Intraday bars: the loader's run of Monday 28 December. The display files: the publisher's next daily run (19:00 WIB).
- **Rollback:** delete the three tickers from the tables above and from the two lists.

## 2026-12-26 — EXEC-ASSET-DERIVATIVES: migration 010, the live derivatives (Postgres-Assets, not the IDX database)

- **`database/asset_migrations/20261227_010_derivatives_live.sql`** (`05e28871…`, the job's print equals the file), asset-price-loader `902ac6d0`, 21:28:07 UTC: table `asset_liquidation_1h`; `volume_usdt`, `trades`, `taker_buy_volume` and
  `taker_buy_usdt` of `asset_derivative_1h` may be NULL (a live hour both connections missed, until the daily file); four liquidation columns at the end of `asset_derivative_view`; catalog rows. No row changed.
- **Login `asset_feed_login`** (role `asset_loader`, five connections at most) by the step `prepare`, for asset-derivative-feed, which writes these tables every hour from 21:31 UTC.
- **Not read back by SQL:** the database has no address outside Railway; the figures are the jobs' own logs.

## 2026-12-26 — EXEC-ASSET-DERIVATIVES step 2: the derivatives' tables and ten coins (Postgres-Assets, not the IDX database)

- **The user's go (2026-12-27 WIB):** "Coba lakukan ingestion dulu, historically ... untuk 10 token tersebut dulu."
- **`database/asset_migrations/20261226_009_derivatives.sql`** (`966c09a8…`, the job's print equals the file), by asset-price-loader `2c117855` 18:15:08 UTC: six tables (`asset_derivative_contract`, `_1h`, `_log`, `_quality`, `asset_funding_rate`,
  `asset_taker_1h`), two views (`asset_derivative_view`, `asset_cvd_view`) and their catalog rows. Expand-only: no table that was there is changed.
- **Loaded from Binance's public archive** up to 2026-12-26 00:00 UTC (funding to 30 November, the archive's last month), 18:15:08 to 18:16:40 UTC: BTC, ETH, PEPE, RAY, LIT, PUMP, CVX, DATA, GRAM, XMR; 27 series, 635,604 rows, none held or failed.
- **Checks of the run:** the contracts' daily closes against `asset_price`: 1 of 12,066 shared days over 10 % off (PUMP). Spot hours against `asset_price` 1h: 15 of 302,150 differ and were left out (BTC 8, ETH 7). LIT and PUMP cut at the change of coin.
- **Not read back by SQL:** the database has no address outside Railway; the figures are the job's own log.


## 2026-12-26 — EXEC-SCREENER-SIMPLE stage 3: the new Screener tab's right and the screener-table service's account (IDX Postgres)

- **The user's go (2026-12-26):** "Pasang di beta" (UD920; RAILWAY_CHANGELOG.md holds the question).
- **`20261226_010_edge_bff_screener2_capability.sql`** (sha256 `12f90db6…`) and **`20261226_011_terminal_screener_table_account.sql`** (`87c6fc27…`), on orc-test-runner with `migration_job.py`: rehearsed (job `3a9694dd`, rolled back), then applied (job `7ac81d98`, 11:19 UTC). Expand-only, one row each.
- **Read back:** `edge_bff.capabilities` holds `screener2.view` (a flag, no data scope; 82 rows in all), no row of `plan_capabilities` names it; `terminal.subscriber` holds `screener-table@terminal.local` (kind `service`, expiring 2100-01-01, no usable password), read by `terminal_runtime`.
- Another migration of the same day has the number 010 too (`20261226_010_edge_bff_pattern_scan_candles.sql`, another session's, applied minutes later): the names differ, both are applied, neither is renamed.
- **DATABASE_SCHEMA.md:** unchanged (it covers the schema `public`).

## 2026-12-26 — EXEC-CHART-PATTERNS CP241: a table for the candles of Pattern Scan's newest results

- **The user's go (2026-12-26):** "Deploy ke beta", to "Deploy semuanya ke beta sekarang?", asked with the empty table it adds (CP242, CP243).
- **`20261226_010_edge_bff_pattern_scan_candles.sql`** (sha256 `a5e523e3…`), on orc-test-runner with `migration_job.py`: rehearsed (job `7be16bb8`, rolled back), then applied (job `f6c426f7`, 11:14 UTC); `DATABASE_URL` removed after each.
- **The new table `edge_bff.pattern_scan_candles`** (`result_id`, `ticker`, `pack`; key both; `result_id` follows `edge_bff.pattern_scan_results` and goes with it; a pack is at most 64 KB): one stock's candles for the first view of its chart, packed, beside the newest result of a timeframe and profile. A store only: edge-bff reads it beside its requests into memory. No other table touched.
- **Read back:** the three columns, the constraints, no row; `edge_bff_runtime` may SELECT, INSERT and DELETE, not UPDATE or TRUNCATE.
- **DATABASE_SCHEMA.md:** unchanged (it covers the schema `public`; this is `edge_bff`).

## 2026-12-26 — UD714: the decimals a pair's price is written with (Postgres-Assets, not the IDX database)

- **The user's go (2026-12-26):** "Perbaiki lalu pasang" (UD714 with UD716; RAILWAY_CHANGELOG.md holds the question).
- **`database/asset_migrations/20261226_008_price_decimals.sql`** (`5904b778…`, the job's print equals `APPLIED.sha256`), by asset-price-loader `ce9a83fb` 06:19:03 UTC (`LOADER_STEPS=migrate,precision`): the column `asset_venue.price_decimals`
  (0 to 18, may be empty) and its row in `column_catalog`. Expand-only.
- **Filled by the step `precision` of the same run** from TradingView's price scale: 486 of 486 pairs in use answered, 486 written, none without decimals (4.4 s). The daily cron reads it again every morning.
- **Read back** through asset-publisher and terminal-api: every one of the 486 rows of the asset list holds a pair without its exchange and a whole number of decimals (UNIUSDT 3, BTCUSDT 2, PEPEUSDT 8, USDCUSDT 5).

## 2026-12-25 — EXEC-CRYPTO-PAGES T2: an instrument's code where the Terminal keeps one (IDX Postgres), the classes of assets (Postgres-Assets)

- **The user's go (2026-12-25):** "Ok" (UD710; RAILWAY_CHANGELOG.md holds the question).
- **`20261225_030_terminal_access_log_instrument_code.sql`** (sha256 `0ddf8e91…`) and **`20261225_031_edge_bff_drawings_instrument_code.sql`** (`230b38e8…`), on orc-test-runner with `migration_job.py`: rehearsed (rolled back), then applied 17:29 UTC. The checks on the ticker of `terminal.access_log` (43,230 rows), `edge_bff.terminal_drawings` (35) and `edge_bff.terminal_layout_drawings` (47) take an IDX code or an asset's `CLASS:CODE`; validated; no row changed. Read back: the three definitions. `edge_bff.alerts`, `alert_events` and `watchlist_items` keep the IDX-only rule on purpose.
- **`database/asset_migrations/20261225_007_asset_class.sql`** (`4b3ae5bd…`, the job's print equals `APPLIED.sha256`), by asset-price-loader `d35f637d` 17:31 UTC: the table `asset_class` with one row (`CRYPTO`, "Crypto", benchmark `CRYPTO:BTC`) and the foreign key from `asset_catalog.asset_class`. Read back through asset-publisher: 486 manifests carry the market and the benchmark.
- **DATABASE_SCHEMA.md:** unchanged (it covers the schema `public`; these are `terminal` and `edge_bff`). ASSET_DATABASE_SCHEMA.md holds `asset_class`.

## 2026-12-25 — DATABASE_SCHEMA.md and Database_Table_Status refreshed (UD811, ERRORS M1417 C5-F5)

- **The user's go (2026-12-25):** "ini di update dulu", then "Kerjakan A, B, 6, 13", run after 20.20 WIB.
- **How:** `verification/database_table_status_20261025/refresh_job.py` (`scripts/sync_database_schema.py`) on orc-test-runner, first `DRYRUN` (job `e3a19fff`, rolled back: 1 row to insert, 7 to update), then `APPLY` (job `fa3f492c`, 13:27 UTC, 27 s, `"large_write": true`). The job takes its statement timeout from `params.json` now. Two earlier starts (13:23 and 13:26 UTC) ended before a job existed: the Railway API did not answer.
- **Database_Table_Status:** 125 to 126 rows: `IDX_Stock_Flow_Daily` added (latest data date 2026-12-23); the latest dates of seven tables moved on (Feature 04, the three of Feature 09, Monitoring_Price_ALL, Monitoring_Fixed_Income, Price_Fixed_Income). No trigger added, no data table touched. Read back through pgweb.
- **DATABASE_SCHEMA.md:** 18 tables and views it did not hold are in it (the five of Feature 07's rules and results, Feature 08, Feature_Index_Entity, IDX_Shares_History, IDX_Stock_Flow_Daily, the five Stock_List ones, the three `edge_algo_*`, `price_scale_break`); none is gone.

## 2026-12-25 — EXEC-CRYPTO-PAGES T1: Postgres-Assets, the asset code rule and the publisher's login (not the IDX database)

The user 2026-12-25: "Setuju semua usulan" (proposal 1). The IDX database is not touched.

- **`database/asset_migrations/20261224_006_asset_code_and_venue_name.sql`** (02:42 UTC, run `0135e8c4`; sha256 printed by the job equals
  `APPLIED.sha256`): `asset_catalog.asset_id` follows `CLASS:CODE` (`apps/edge-bff/catalog/instrument_codes.json`) with the check
  `asset_catalog_asset_id_code`; the two active coins outside it take `CRYPTO:CMC<cmc_id>` (`CRYPTO:CMC38590`, `CRYPTO:CMC6953`); `asset_venue_tier`
  gets `venue_name`. No price row changes (the prices are keyed by `asset_key`).
- **Login `asset_publish_login`** (role `asset_reader`, read-only), made by the step `prepare` of the same run for asset-publisher.
- **Read back:** the live worker's scope read at 03:05 UTC found 486 active assets with the two new ids; asset-publisher's trial and whole publication
  read them (`verify` of the trial: 753,470 candles, 0 differences).
- **Memory:** the whole publication read 57.1 million candles; Postgres-Assets stood at its 2.0 GB limit (file cache). The loader's next run drops it.

## 2026-12-25 — `IDX_Stock_Flow_Daily`: the daily trade flow per stock on dev (migration `20261224_100`, 884,658 rows loaded) (EXEC-STOCKBIT-FLOW F3, EXEC-TRADE-FLOW-IND)

- **Go:** the user 2026-12-25: "Pasang dan muat", to "Boleh saya pasang tabel trade flow dan muat 884.658 barisnya ke database dev?" (UD638; it ends "Jangan ingest dulu deh", UD591, for the full-day total; the foreign and domestic split is not loaded: 83 of 299 dates pulled). All times UTC; jobs on orc-test-runner, the runner free before each (its last job ended 2026-12-24 20:35), no Stockbit round running.
- **`20261224_100_idx_stock_flow_daily.sql`** (sha256 `766bde9c…`, in `APPLIED.sha256`): DRYRUN (03:46, rolled back: 11 columns, the primary key and the `trade_date` index, 1 `Table_Catalog` and 11 `Column_Catalog` rows, SELECT for `terminal_market_reader` and `pgweb_reader` only, `market_ai_sql_reader` refused), then APPLY job `e190a5b0` (the same answers; read back through pgweb: the table, 0 rows, the catalog rows). One new table; no existing table, row or grant changes. Not exposed to the AI.
- **Source:** Stockbit `GET /order-trade/top-stock`, one date for every code, the Regular board, the whole day (the opening and closing auctions inside), pulled 2026-12-24 (`verification/stockbit_intraday_flow/pull_full_day.py`; the files are market data and stay outside Git).
- **Load** (`verification/stockbit_intraday_flow/load_job.py` around `load_full_day.py`): check only `9f2237c3` (884,658 new, 0 changed); write `042221b4`: **884,658 rows, 792 dates (2023-09-01 to 2026-12-23), 3,175 codes, board Regular, no NULL count, 93 MB of table and 62 MB of indexes** (the figures of the local trial); check again `37634206`: 0 new, 0 changed, 884,658 the same. A first try of the write stopped before it started (`DEPLOYMENT_LIST_FAILED`, the runner check could not list deployments) and was run again.
- **Verified after:** every date's row count and value sum in the table equal the pulled files (792 dates, 0 differ, none extra; value sum 10,587,254,334,783,000, lots 206,787,014,557); BBRI on 2026-12-23: buy 176,529,981,000 + sell 254,366,586,000 = 430,896,567,000, the Regular traded value of Feature 05 that day.
- **Not yet:** nothing reads the table until the publisher that holds the trade flow step runs it in mode `trade_flow` (UD639); the daily update by the Stockbit round is not built (UD640), so the table ends on 2026-12-23. `DATABASE_SCHEMA.md` follows by the daily workflow.
- **Memory:** a large write by its row count: the job asked postgres-memory-cron to drop the cache (no restart).

## 2026-12-24 — PRDA pulled again after its split 1:5 of 18 December (UD614), the Radar's cuts over stocks only (UD616 A), four list descriptions (UD617 B)

- **Go:** user 2026-12-25 (03:10 WIB): "prda sekalian dikerjakan bisa?", to the question that asked the Radar's cut, the four descriptions and a beta deploy together. ERRORS D22, M1111, M1112, M1113, M1117. All times UTC; jobs on orc-test-runner, one at a time, each write after its dry run, `DATABASE_URL` removed after each (`VAR_REMOVED`).
- **PRDA, daily prices** (`price_job.py`, dry run `c3dcc574`, write `3c99f6f9`): 2,140 stored rows (2018-01-04 to 2026-12-23) against TradingView: one ratio, exactly 5, on the 2,136 rows up to 17 December, 1 on the four after; no date missing, no odd day. All rewritten.
  17 December closes at 612 (was 3,060); 18 December 590, −3.59 % (read as −80.7 %).
- **PRDA, intraday** (`intraday_job.py`, dry run `6f022732`, write `1d110a2a`): four series `rescale`, factor 0.2, 0 invalid: 5m 6,367 of 6,824 rows changed (1,797 older than TradingView's reach multiplied), 15m 5,653 of 5,819 (425 multiplied), 1h 6,334 of 6,380, 4h 3,308 of 3,320;
  intraday Feature 01 and 04 22,343 rows each, 0 failed.
- **PRDA, indicators:** Feature 01 by its worker, 2,140 rows, every close equal to the price; Feature 04 by `f04_job.py` (`ac589eca`, `claim_repair`), 2,140 rows, 7 checkpoints, every close equal; the queue DONE.
- **PRDA, the share count of 18 December** (`verification/price_gap_0917/jobs/shares_row_job.py`, new; dry run `91e668f6`, write `8bf348ff`): 187,500,002.8 → 4,687,500,000 shares (the split had been turned round in the source's row); `IDX_Shares_History` and the price table's `market_cap`
  110,625,001,649 → 2,765,625,000,000, `free_float_pct` empty → 24.2113.
- **Sector figures** (Feature 08, `backfill_job.py` from 2026-12-17; dry run `4fe470b1`, write `e9b49673`): 5 dates, 350 rows, the independent validator 0 differences. 18 December: Healthcare −0.02 % → +0.72 %, Healthcare Providers −1.35 % → −0.31 %.
- **`20261225_010_feature_07_radar_stocks_only.sql`** (sha256 `a5ca3065…`) and **`20261225_020_stock_list_index_definitions.sql`** (sha256 `23782890…`): DRYRUN `9ff859a7` (with 23 December worked out inside the rolled-back transaction), APPLY `1fe6297c`. Read back: `refresh_feature_07_day` takes
  `Security Type` stock (fingerprint `b5878874…`), the catalog row of `g2_eligible` says so; `definition` and `definition_en` of INDEX:467, 558, 552 and 553 name the HSC rule, the other 62 lists untouched. No table, column or grant changes (`DATABASE_SCHEMA.md` stays).
- **Every Radar day worked out again** (`redo_days_job.py`, new param `gates_change`): dry run `04e0410f` (20 dates), write `d41c4a86` (300 s): 282 dates, 2025-10-24 to 2026-12-23, VERDICT APPLY_OK; no fund in G2 on any date, no date's universe grew; 242,473 measure rows equal to Feature 06 as before.
  23 December: 852 instruments → 831 stocks, Broad Rp 918.9M / 426 → Rp 993.2M / 416, Liquid Rp 12.06B / 171 → Rp 12.30B / 167; GOLD (S1) and PEGE (S2, S7) no longer listed. 9 November: 832 stocks, Broad Rp 1.96B / 416, Liquid Rp 18.40B / 167.
- **Publication (read back 00:27 UTC):** terminal-publisher's daily run of 23:04 to 23:14 UTC (06:04 to 06:14 WIB, 25 December; 127 files, no family failed) published PRDA's years and intraday series, the Radar (31 files), 16 sector files, the newest dates of the Overview and the lists to both sites. On the beta: PRDA
  no longer among the Top Movers of 1M, the Radar without GOLD and PEGE. The Overview and Sector Analysis carry their older closes and keep PRDA's old scale before 18 December (and RDTX, PPGL, PSSI and BMAS since 11 December) until terminal-publisher runs the fix of ERRORS M1118 (asked, EXEC.md UD622).
- **Memory:** no restart; postgres-memory-cron drops the cache at :15 or :45.

## 2026-12-24 — EXEC-ASSET-DOOR F4: Postgres-Assets, `evict_file_cache()` and the login of the live worker

The user 2026-12-24: "Lanjut dengan keduanya". No table or row changes; the IDX database is not touched.

- **`database/asset_migrations/20261224_004_evict_file_cache.sql`** (08:52 UTC, run `81e29215`; sha256 printed by the job equals `APPLIED.sha256`): the IDX
  Postgres's function word for word, EXECUTE revoked from PUBLIC. Called by the loader after its steps.
- **Login `asset_live_login`** (role `asset_reader`, five connections at most), made by the step `prepare` (run `e9ad574b`, 08:44 UTC) for
  asset-redis-worker, which opens read-only sessions.

## 2026-12-24 — EXEC-ASSET-DOOR F0-F3: the asset database `Postgres-Assets` and the crypto price history (not the IDX database)

The user 2026-12-24: "Go F0 sampai F2"; for the daily cron "Go, cek manual". No table, role or row of the IDX database changes.

- **`database/asset_migrations/20261224_001_asset_door.sql`** (05:45 UTC) and **`20261224_002_asset_daily.sql`** (07:37 UTC, the cron's step
  `migrate`; sha256 in `APPLIED.sha256`, both printed by the job). The second adds `asset_silence`, `asset_run`, the role `former`, the
  load status `HELD` and the role `asset_decider` (the Telegram buttons: it may only answer a question). Tables: `ASSET_DATABASE_SCHEMA.md`.
- **Source:** TradingView candles of the CoinMarketCap top 600 (read 2026-12-24), cutoff 05:00 UTC. **Loaded:** 530 coins, 50,360,996
  candles in six timeframes, 0 failed series; 101,824 weeks and 23,317 months built from days, equal to the source's own on five coins.
  6.7 GB. 70 coins skipped. Verdicts per coin, joins and the skipped list: `verification/asset_door/`.
- **12 coins taken out the same day** (the user, UD558: "drop saja coin2 itu, tidak perlu ada"): USDGO, SPYx, SPYon, QQQon, NVDAon, ELF, POWER, TSLAon, INTCx, MUon, GOOGLon, USDP. Run
  `1e21dc4d` (08:07 UTC; migration `20261224_003_drop_asset.sql`, a DELETE grant): 862,990 candles deleted, 518 coins active, 82 skipped
  (status_reason `DROPPED`). **Six more** (UD559, "Keluarkan 6, lalu push"): QQQx, MUx, POD, ARDR, TORN, UNP; run `ec3d645e`
  (08:16 UTC): 422,241 candles deleted, 512 active, 88 skipped. To bring one back: remove it from `DROPPED`, run `discover.py`, then the loader (5m needs a new token).
  **Three more** (UD564, "drop this coin"): INIT 91,623, USDY 81,634 and MX 119,297 candles (292,554); run `75116cce`, read back 09:35 UTC: 509 active, 91
  skipped, 48,924,261 candles, no FAIL verdict left.
  **23 more** (UD566, "ok drop keluarkan"; thin on every exchange: `verification/asset_door/audit_20261224.md`): 1,317,409 candles; run `4825de2b`, read back
  09:46 UTC: 486 active, 114 skipped, 47,606,852 candles.
  **42 moved to the exchange that really trades** (UD565, "ok"), history and all: run `d7ba8a3a` (42 moved, 0 kept), TRAC again in `dfba1753` (Gate has its
  4h candles only since 2025-11). Read back 10:21 UTC: 47,842,971 candles, 486 active, no FAIL; no 1h, 4h or 1D history begins later than before, the 444 others are unchanged,
  and the empty 5m share of the 42 fell from 44.6 % to 8.0 % (median).
- **The older history from Binance's own archive** (UD567, "Boleh, isi riwayat lama dari arsip Binance"): migration `20261224_005_older_history.sql` (11:29 UTC, yearly
  5m partitions 2016-2025) and run `d2e23fc6` (11:29-12:51 UTC). Source: `data.binance.vision`, monthly spot files up to 2026-11. **Written: 157,924,842 candles**, 879 series
  of 276 coins, 0 failed; 2 held (币安人生, 5m and 15m: no file under its name). 7,428,859 candles both sources have: 0 unequal, 0 on one side only.
  1,598 of 1,151,166 days differ more than 0.1 % from the stored daily candle (at most 2 % of one series).
  Read back 12:50 UTC: 205,767,813 candles (5m 119,211,718; 15m 43,445,722; 30m 25,010,852; 1h 13,337,367; 4h, 1D, 1W and 1M unchanged), 27.6 GB, no FAIL; the 206
  coins of other exchanges unchanged, no series shorter or later. Every Binance pair but that one now goes back to its first day there. What stays cut: `verification/asset_door/depth_20261224.md`.
- **Rollback:** nothing reads this database; the service and its volume can be removed.

## 2026-12-24 — Stockbit broker summary 2026-12-16 … 2026-12-23 (6 dates) loaded, Features, INDEX and Radar refreshed (round `fadcb7a7`)

- **Load:** Run Now by the user, 06:06-08:24 UTC, SUCCESS (2 h 18 min 40 s): 21,340 + 20,924 + 21,148 + 20,732 + 20,097 +
  19,980 = 124,221 rows of `IDX_Broker_Summary`, 0 requests throttled. Feature 05 and 02: 118,863 rows (universe tickers),
  Feature 03 and 06: 5,880 rows, 880 tickers; the 77 `_INDEX` entities and the Radar gate to 2026-12-23.
- **Written by the old path** (`FEATURE_BATCH_MODE` and `INDEX_STAGE_MODE` SHADOW). The new path compared with it, EXCEPT ALL
  both ways, every column but `calculated_at`: Feature 02 118,863 and Feature 06 5,880 rows, 0 / 0; INDEX of IHSG and all 76
  entities, six tables, 0 / 0 (entities: Feature 02 and 05 48,024 rows each, 03 and 06 1,022 each, 01 and 04 258 each).
- **Internal:** `index_stage.collapsed` 105,352 rows and `staged_date` 25,872 rows (77 entities x 336 dates), filled by the
  dry run of the entities that compared equal.

## 2026-12-23 — EXEC-ALERT-TELEGRAM: migration 20261223_010 (alerts to Telegram), applied on the shared database 2026-12-24

The user 2026-12-23: "Go, bangun keduanya"; the deploy go 2026-12-24: "Sync dulu, deploy."

- **`20261223_010_edge_bff_alert_telegram.sql`:** three new tables: `edge_bff.telegram_links` (one Telegram chat per account
  and bot, one account per chat and bot; status linked or blocked), `edge_bff.telegram_link_codes` (the SHA-256 of a one-time
  code, 10 minutes, one per account and bot) and `edge_bff.telegram_outbox` (one row per firing to send; its text is emptied
  when the row ends). Every row goes with its account (`edge_bff.users.owner_key`, ON DELETE CASCADE). `edge_bff_runtime`
  SELECT, INSERT, UPDATE, DELETE only, nothing for PUBLIC (the verify block refuses more); a second run refused; rollback block
  in the file. No existing table, role or grant changes; no market data. The live site's code names none of them.
- **Tested:** the edge-bff test database applies it (`tests/conftest.py`), `tests/test_telegram_alerts.py` (24) as the owner
  and as `edge_bff_runtime`.
- **Jobs (orc-test-runner, `run_job.sh migration_job.py`, 2026-12-24 05:29-05:32 UTC):** DRYRUN (body OK, rolled back), then APPLY,
  `JOB_EXIT 0`, `VAR_REMOVED` each; sha256 `b58d8148…4ad7`. A first DRYRUN ended before it reached the database (the migration file
  was not given to the job). Read back: the three tables; `edge_bff_runtime` with SELECT, INSERT, UPDATE, DELETE only; the one
  account that holds alerts has its row in `edge_bff.users`; its alert is kept. Logs:
  `verification/terminal_api/alerts/jobs/migration20261223_010_{dryrun,apply}.log`. The beta and the live site `/ready` 200 after it.

## 2026-12-19 — EXEC-REFINE-17DEC RF36: the Terminal's drawings per layout (migration 20261219_020), applied on the shared database

The user 2026-12-19, register UD500: "A Gambar per layout" (each layout its own drawings per ticker; a new layout starts empty;
"Save as" copies them; the drawings of today go to every layout that exists); UD502: "B: alert tetap pada gambar lama yang tidak
terikat layout, dan tandanya hilang dari layout yang sudah mengubah gambar itu."; the deploy go: "Ok, once done kamu check
yourself. Jika tidak ada yang perlu saya confirm, sync to main and deploy." ERRORS M990.

- **`20261219_020_edge_bff_terminal_layout_drawings.sql`** (sha256 `05cc50d5253d2874bcad89ee086be9370cd80ba729d3a2dcc63110f33569a44c`):
  a new table `edge_bff.terminal_layout_drawings` (owner_key, layout_id `^lay_[0-9a-f]{32}$`, ticker, set_id; drawings a JSON
  list of at most 100,000 bytes, check `terminal_layout_drawings_size`; schema_version; revision; key (owner_key, layout_id,
  ticker, set_id); foreign key `terminal_layout_drawings_layout` (layout_id, owner_key) to `terminal_layouts` ON DELETE CASCADE);
  `terminal_layouts.drawings_inherit boolean NOT NULL DEFAULT true` (every layout saved before reads the per-ticker set until its
  first save of it; no row rewritten); `terminal_layouts_layout_owner UNIQUE (layout_id, owner_key)` (the key the foreign key
  names). `edge_bff_runtime` SELECT, INSERT, UPDATE, DELETE only, nothing for PUBLIC (the verify block refuses more); a second run
  refused; rollback block in the file. `terminal_drawings` unchanged. No market data. Expand-only: the live site's code names
  neither the table nor the column.
- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh scripts/onboarding/migration_job.py`, `DATABASE_URL` set for the run
  and removed, `VAR_REMOVED`):** DRYRUN `83f744fa` (body OK, rolled back), APPLY `4d2b4675`, `JOB_EXIT 0` each; parameters
  `verification/refine17/round5-d/migration20261219_020{,_apply}.params.json`, logs `_dryrun.log` / `_apply.log`. The first try
  stopped at the runner guard (`DEPLOYMENT_LIST_FAILED`, a transient read; the retry passed). Rehearsed first on a disposable
  local PostgreSQL 16 (`apps/edge-bff/tests/test_layout_drawings.py`).
- **Read back (the APPLY job's probes):** the table and its columns; `drawings_inherit` boolean, not null, default true, all 11
  layouts true; both constraints validated, the foreign key `confdeltype` c; the runtime role's four grants; 11 layouts, 34
  per-ticker sets, 0 layout sets. The beta and the live site answer `/ready` 200 after it. Not a large write (an empty table, a
  catalog-only column). `APPLIED.sha256` has the line.
- **Rollback:** a new forward migration with the file's rollback block (it deletes every drawing kept in a layout; the per-ticker
  sets stay), after edge-bff runs code without the per-layout drawings.

## 2026-12-19 — UD467: migration 20261219_010 (a firing held until the owner's schedule opens) applied on the shared database

The user 2026-12-19: "A: dikirim saat bursa buka keesokan harinya" (register UD467, check round r2 D-03), for a Custom
schedule "Pilihan 1, Custom ikut aturan A", then "Go, abis itu kamu ensure that it works.. then langsung deploy".

- **`20261219_010_edge_bff_alert_deliver_at.sql`:** the column `edge_bff.alert_events.deliver_at` (timestamptz, nullable):
  when a firing that read broker data while the owner's schedule was closed is sent (the schedule's next opening; set to
  the moment it went once sent); the partial index `alert_events_deliver` (deliver_at) where it is set; the comment of
  `sent` lists every status. Expand-only: code before it names its columns in every INSERT and reads no `deliver_at`.
- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh scripts/onboarding/migration_job.py`, `DATABASE_URL` set for
  the run and removed, `VAR_REMOVED`):** DRYRUN then APPLY,
  `verification/terminal_api/alerts/jobs/migration20261219_010{,_apply}.params.json` and `_dryrun.log`/`_apply.log`;
  sha256 `40cd11a6…`, `JOB_EXIT 0` (the first removal check of the DRYRUN read an empty variable list and retried).
- **Read back (the APPLY job's probes):** `deliver_at` timestamp with time zone, nullable; the index
  `alert_events_deliver ... WHERE (deliver_at IS NOT NULL)`; 0 log rows and 2 alerts (the admin's) on the shared database.

## 2026-12-18 — EXEC-ALERT-LINE-GAP: migration 20261218_030 applied on the shared database

The user 2026-12-18: "Deploy to beta", answering the question that named this migration (the line alerts: the column
`edge_bff.alerts.line_alert`, Paid 5 of 25; the live site's older code reads neither).

- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh scripts/onboarding/migration_job.py`, `DATABASE_URL` set for
  the run and removed, `VAR_REMOVED`):** DRYRUN `339526a5`, then APPLY `6b584ade`,
  `verification/terminal_api/alerts/jobs/migration20261218_030{,_apply}.params.json` and `_dryrun.log`/`_apply.log`;
  sha256 `64122246…`, `JOB_EXIT 0`.
- **Read back (the APPLY job's probes):** `line_alert` boolean, not null, default false; `terminal.line_alerts_max` 5 held
  by `paid` (the one plan holding `terminal.alerts_max` 25); 81 capabilities; the 2 alerts held (the admin's) unchanged.

## 2026-12-18 — EXEC-ALERT-LINE-GAP UD465: migration 20261218_030 (line alerts within the alerts held) — written, not applied

The user 2026-12-18: "buka untuk semua pengguna ketika di live, maks 10 per users", "maksudnya 10 alerts", then "benar, tetap
25 yang basic, maksimal 5 diantaranya jenis baru" (register UD465).

- **`20261218_030_edge_bff_line_alerts.sql`:** the column `edge_bff.alerts.line_alert` (boolean, not null, default false;
  written by edge-bff from the alert worker's reading: Above By / Below By, or bars and broker data in one alert) and the
  capability `terminal.line_alerts_max` (limit, alerts), 5 on every plan that holds `terminal.alerts_max` (Paid); the
  admin's `*` no row (the code's ceiling). Expand only; refuses a second run; code before it names its columns in every
  INSERT and reads neither. Applied with the ALERT-LINE-GAP deploy, before the edge-bff that reads the column, with the
  user's go (a DRYRUN then APPLY job, as `20261217_013`).
- **Tested:** the edge-bff test database applies it (`tests/conftest.py`); `tests/test_alerts.py` (22),
  `tests/test_plan_rights_snapshot.py` (`verification/records/plan_rights.json` rewritten), ACCESS_MATRIX.md.

## 2026-12-17 — EXEC-TERMINAL-ALERTS M2: migration 20261217_013 applied on the shared database

The user 2026-12-17: "Go M2", answering the question that named this migration (the Alerts tab: Paid opens the page, a
visitor and a Free account see the tab with the Sign in / upgrade box; the live site's older code reads none of it).

- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh scripts/onboarding/migration_job.py`, `DATABASE_URL` set for
  the run and removed, `VAR_REMOVED`):** DRYRUN `dfce88f1`, then APPLY `5764d377`,
  `verification/terminal_api/alerts/jobs/migration20261217_013{,_apply}.params.json` and `_dryrun.log`/`_apply.log`;
  sha256 `7e922776…`, `JOB_EXIT 0`.
- **Read back (the APPLY job's probes):** `alerts.view` held by `paid` (the one plan holding `terminal.alerts`);
  `alerts.teaser` by `free` (the default plan) and `guest`; 79 capabilities (77 before).

## 2026-12-17 — EXEC-TERMINAL-ALERTS A8: migration 20261217_013 (the Alerts tab's rights) — written (applied in M2, above)

The user 2026-12-17: "alert own page" (the Alerts page), "328 A" (the tab enters `main` released with the user's go) and
"3A" (UD336: a visitor and a Free account see the tab with the Sign in / upgrade box).

- **`20261217_013_edge_bff_alerts_tab.sql`:** the capabilities `alerts.view` (flag: the page opens) and `alerts.teaser`
  (flag: the tab's lock page); `alerts.view` for every plan holding `terminal.alerts` (today Paid), `alerts.teaser` for the
  visitors' and the default plan when they hold neither; derived from the rows, refuses a second run, verify block,
  rollback in a comment. Expand-only: the live site's older code reads no new key.
- **Tests:** the edge-bff test database loads it (`tests/conftest.py`); `test_tab_states.py`, `test_live_switch.py`,
  `test_plan_catalog.py` (79 capabilities), `test_plan_rights_snapshot.py` (snapshot rewritten) on a local PostgreSQL 16;
  `ACCESS_MATRIX.md` section 2 rewritten.
- **Applied:** 2026-12-17 with the user's "Go M2" (entry above).

## 2026-12-18 — EXEC-CHART-PATTERNS PS-R3 (CP63): migration 20261218_020 applied on the shared database (15m)

The user 2026-12-18: "Deploy semua ke beta" (the migration, `PATTERN_SCANS_KEEP` 16 on pattern-worker, the push of
`main`).

- **What:** the timeframe CHECK of `edge_bff.pattern_scan_results` and `edge_bff.pattern_scan_events` allows `15m` besides
  `1D`, `4h` and `1h`. No row, column, index, role or grant changed. Expand-only: the live site's edge-bff writes 1D, 4h
  and 1h only and runs on it unchanged.
- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh scripts/onboarding/migration_job.py`, `DATABASE_URL` set for
  the run and removed, `VAR_REMOVED`):** DRYRUN `c9468548` (`DRYRUN_BODY_OK`, rolled back), then APPLY `2870f3c1`,
  `verification/pattern_scan/jobs/migration20261218_020{,_apply}.params.json` and `_dryrun.log`/`_apply.log`; sha256
  `3fb6095c…`, `JOB_EXIT 0`; the line added to `database/migrations/APPLIED.sha256`. Postgres memory 0.28 GB after each.
- **Read back (the APPLY job's probes):** both constraints `CHECK (timeframe = ANY (ARRAY['1D','4h','1h','15m']))`,
  validated; rows unchanged (one result and one event each of 1D, 4h, 1h); `edge_bff_runtime` still holds SELECT, INSERT,
  UPDATE, DELETE on both tables.

## 2026-12-17 — EXEC-CHART-PATTERNS: migrations 20261217_020 and 20261217_021 applied on the shared database

The user 2026-12-17: "4 langkah sekaligus." (the beta deploy: the M340 check, the backtest-worker upload, these two
migrations, the push of `main`).

- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh scripts/onboarding/migration_job.py`, `DATABASE_URL` set for
  the run and removed, `VAR_REMOVED`):** DRYRUN `c4a1a552`, then APPLY `a56c7953`,
  `verification/pattern_scan/jobs/migration20261217_020_021{,_apply}.params.json` and `_dryrun.log`/`_apply.log`; sha256
  `26dd70c6…` (020) and `e34bddf0…` (021), `JOB_EXIT 0`; both lines added to `database/migrations/APPLIED.sha256`.
- **Read back (the APPLY job's probes):** `edge_bff.pattern_scan_results` and `pattern_scan_events` with their indexes and
  sequences; `engine` NOT NULL default `''`; the unique key `pattern_scan_results_version` (timeframe, profile, data
  version, engine); `edge_bff_runtime` holds SELECT, INSERT, UPDATE, DELETE on both; `pattern_scan.view` a flag without a
  data scope, held by no plan; 80 capabilities (79 before).

## 2026-12-17 — EXEC-CHART-PATTERNS CP58 A, CP60 B: migration 20261217_021 (the Pattern Scan capability) and 20261217_020 changed before it is applied — written, not applied

The user 2026-12-17: "Setuju CP58 sampai CP61" (CP58 A: a capability `pattern_scan.view` held by no plan; CP60 B: a stored
result keyed by the engine version too).

- **`20261217_021_edge_bff_pattern_scan_capability.sql`:** one row in `edge_bff.capabilities`, `pattern_scan.view` (flag, no
  data scope), held by no plan: the admin through `*`, and an account the admin gives it one by one. Expand only; refuses
  a second run; the verify block checks that no plan holds it. `verification/records/plan_rights.json` and
  `ACCESS_MATRIX.md` regenerated.
- **`20261217_020_edge_bff_pattern_scan.sql`, changed while not applied anywhere** (AGENTS.md "History rules" forbid
  editing an applied migration only): `pattern_scan_results.engine` is `NOT NULL DEFAULT ''` (a claim's is `''`, a finished
  row's the engine version), and the unique key is (timeframe, profile, data version, engine), so a changed engine scans the
  same data again (CONTRACT.md section 4, "An engine change").
- **Tests:** the edge-bff test database loads both; `tests/test_pattern_scan.py` 23 of 23 (two new: a new engine makes the
  stored results of the old one stale; Screen answers only from a result of the engine the worker reported last).
- **Not applied:** both are steps of the deploy, with the user's go.

## 2026-12-17 — EXEC-CHART-PATTERNS CP56, CP57: migration 20261217_020 (Pattern Scan's stored results and the port's events) — written, not applied

The user 2026-12-17: CP55 "B — Worker hanya untuk halaman Pattern Scan"; CP56 "Hasil cron diterbitkan sebagai file yang
dibaca halaman saat dibuka", "CP56 bagian 1", "Ok A" (also read as the go to build CP53 B, CP55 B, CP56 and CP57); CP57
"both" (the port carries what a message to the person and a post others see need).

- **`20261217_020_edge_bff_pattern_scan.sql`:** two new tables in `edge_bff`, used by `edge_bff_runtime` only
  (`apps/edge-bff/app/pattern_scan.py`, `app/store.py` `purge_pattern_scan_events`):
  `pattern_scan_results` (one row per timeframe, profile and data version, unique: the hourly scan's claim while
  `running`, the finished scan when `done`, with when it finished, the publication it read, its newest bar, its counts
  and the gzip bytes of the worker's one-timeframe result, at most 32 MiB; edge-bff keeps the newest two done rows of each
  timeframe and profile) and `pattern_scan_events` (the port: one row per stored scan, the event as it is sent with the
  patterns new since the previous scan, its delivery state; kept 90 days by the housekeeping). Indexes: the claim's
  unique key, the newest done row per timeframe and profile, the events not yet delivered, the events' age. Expand only
  (the live site's older code reads neither table); refuses a second run; the verify block checks the grants (and that
  PUBLIC has none). The results are the publication's, never a person's: no owner column, nothing to delete with an
  account.
- **Catalogs:** operational schema `edge_bff`, as `alert_events` (20261217_010): no `Table_Catalog` or `Column_Catalog`
  row (the catalogs cover the public data tables, DATABASE_CATALOG.md) and `DATABASE_SCHEMA.md` unchanged (it is
  generated from schema `public`).
- **Login:** `scripts/provision_edge_bff_login.py` knows the two tables and their sequences (`PATTERN_GRANTS`,
  `PATTERN_SEQUENCES`), so provisioning the EDGE login keeps refusing any other reachable relation.
- **Tests:** the edge-bff test database loads it (`apps/edge-bff/tests/conftest.py`); `tests/test_pattern_scan.py` (the
  grants, the checks, the claim's unique key, the purge) and the provisioning tests pass on a local PostgreSQL 16.
- **Not applied:** applying it on the shared database is a step of the deploy, with the user's go; until then edge-bff
  answers Screen through the worker as before (no stored result: `NotStored`, logged `pattern_scan_store_unreadable`).

## 2026-12-17 — EXEC-TERMINAL-ALERTS M1, UD340 A: migration 20261217_012 (the alert-worker's terminal-api service account) applied

The user 2026-12-17: "A" (UD340: the alert worker reads terminal-api with a service account of its own, as the other
workers, UD132), answering the question that named this migration and the restart of terminal-api with a new key.

- **`20261217_012_terminal_alert_worker_account.sql`:** one row `alert-worker@terminal.local` in `terminal.subscriber`
  (kind `service`, active, expiring 2100-01-01, no usable password), as 20261206_100 did for the broker-pnl-worker.
  Operational schema `terminal`: no catalog row, no schema change (DATABASE_SCHEMA.md unchanged). Expand-only;
  idempotent. terminal-api maps `TERMINAL_SERVICE_KEY_ALERT_WORKER` to it; `apps/terminal-api/app/config.py`
  `SERVICE_ACCOUNT_MIGRATIONS` names this file (`tests/test_api.py`, 217 passed).
- **Jobs (orc-test-runner, as above):** DRYRUN and APPLY,
  `verification/terminal_api/alerts/jobs/migration20261217_012{,_apply}.params.json` and `_dryrun.log`/`_apply.log`;
  sha256 `0090bb84…`, `JOB_EXIT 0`.
- **Read back (the APPLY job's probe):** four service accounts, each active to 2100-01-01: alert-worker,
  backtest-worker, broker-pnl-worker, screener-worker. From the private network (job `cad609ad`,
  `verification/terminal_api/alerts/jobs/service_key_job.py`): terminal-api answered 200 to `GET /reference/brokers`
  with the alert worker's key.

## 2026-12-17 — EXEC-TERMINAL-ALERTS M1: migrations 20261217_010 and 20261217_011 applied on the shared database

The user 2026-12-17: "Go M1", answering the question that named the two migrations first among the five steps of the
beta deploy (they only add tables and rights; the live site's older code reads none of them).

- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh scripts/onboarding/migration_job.py`, `DATABASE_URL` set for
  the run and removed, `VAR_REMOVED`):** DRYRUN `53fc6735`, then APPLY `5a33e2b0`,
  `verification/terminal_api/alerts/jobs/migration20261217_010_011{,_apply}.params.json` and `_dryrun.log`/`_apply.log`;
  sha256 `fc434f57…` (010) and `c18031db…` (011), both `JOB_EXIT 0`.
- **Read back (the APPLY job's probes):** the tables `alerts`, `alert_events`, `alert_settings`; their ten indexes;
  `edge_bff_runtime` holds SELECT, INSERT, UPDATE, DELETE on the three; the plan `paid` holds `terminal.alerts` true,
  `terminal.alerts_max` 25, `terminal.alert_emails_day` 20; the visitors' and the default (Free) plan none; `admin`
  holds `*`; 77 capabilities (74 before), 4 plans.
- **Postgres memory after the jobs:** 1.67 GB (small writes; the cron drops the cache at :15 and :45).

## 2026-12-17 — EXEC-TERMINAL-ALERTS A3: migrations 20261217_010 (alerts, their log and settings) and 20261217_011 (the Terminal's alert rights) — written (applied in M1, above)

The user 2026-12-17: "Go 1A 2A" (EXEC-TERMINAL-ALERTS); the rights: "Alert maksimal paid 25, di LIVE maks 25, unlimited di
MAIN karna hanya nutuk admin", "1A" (every alert counted), "Ok limit 20 per hari / orang - ensure ini sifatnya variable
jadi bisa kita adjust" (register UD324, UD336).

- **`20261217_010_edge_bff_alerts.sql`:** three new tables in `edge_bff`, used by `edge_bff_runtime` only:
  `alerts` (one row per alert, conditions jsonb of at most 5 and 20,000 bytes, its site, its worker state),
  `alert_events` (the log, kept 90 days, no foreign key so a deleted alert's log stays) and `alert_settings` (one row
  per owner). Indexes: the owner's list, the worker's feed of active alerts per (site, ticker, timeframe), the owner's
  log and unread rows, the log's age for the purge, the owner's alert emails of a day. Expand only; refuses a second run;
  the verify block checks the grants (and that PUBLIC has none).
- **`20261217_011_edge_bff_alert_rights.sql`:** the capabilities `terminal.alerts` (flag), `terminal.alerts_max` (limit,
  alerts) and `terminal.alert_emails_day` (limit, emails); every sold plan gets true, 25 and 20; the visitors' plan and
  the default plan none; a plan holding `*` (the admin) no row, so the code's ceiling and no email limit. The Alerts
  page's tab rights come with the page (A8). `verification/records/plan_rights.json` and `ACCESS_MATRIX.md` section 2
  rewritten from the test database that loads both.
- **Tests:** the edge-bff test database loads both (`apps/edge-bff/tests/conftest.py`); `test_plan_rights_snapshot.py`,
  `test_tab_states.py`, `test_live_switch.py` pass on a local PostgreSQL 16.
- **Applied:** 2026-12-17 with the user's "Go M1" (entry above); the live site's older code reads none of these tables or keys.

## 2026-12-17 — EXEC-SYNC-15DES SY18: migration 20261216_050 (the hourly candle for visitors and Free, `live_hourly`) applied with the release

The user 2026-12-17: "Deploy semua: push main, pindah live, migrasi 050". Applied after the live site moved to `6151225e`
(where `live_hourly` is released), so no visitor or Free account held it while it was at preview.

- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh scripts/onboarding/migration_job.py`, `DATABASE_URL` set for
  the run and removed, `VAR_REMOVED`):** DRYRUN then APPLY,
  `verification/edge_multiuser/jobs/migration20261216_050{,_apply}.params.json` and `_dryrun.log`/`_apply.log`; sha256
  `c1c9f4b4…` (APPLIED.sha256).
- **Read back (the APPLY job's probes):** `terminal.dataset` of the plan free `{"ids": ["price", "intraday",
  "live_hourly"]}`, guest `{"ids": ["price", "live_hourly"]}`, paid `{"all": true}` (unchanged); 4 plans; 0 overrides of
  `terminal.dataset` (the load test's were deleted by its job); 74 capabilities.
- **From outside:** a visitor's hourly candle of BBCA answered 200 on the live site (RAILWAY_CHANGELOG.md this date).

## 2026-12-17 — EXEC-SYNC-15DES SY17: the load test's account (rows of `edge_bff.users`, `identities`, overrides and audit; made and taken down by one job)

The user 2026-12-17: "A" (run the load test on the live site now), then, while it ran: "jalankan skrg saja gakpapa, site
kt belum ada yg pakai gak usah nunggu bursa close". The account is SY16 A ("Akun khusus uji beban").

- **Job (orc-test-runner `8af7c48a`, `scripts/onboarding/loadtest_job.py`, `DATABASE_URL` set for the run and removed,
  `VAR_REMOVED`):** one transaction made user 5 `loadtest_202612170112` (an address under `.invalid`, the default plan,
  active, verified), its password identity (scrypt at edge-bff's cost; the password only in the job's memory), the test
  mark (audit `account.test_mark`) and two overrides with a reason and an end two hours later (`terminal.dataset` the
  default plan's ids plus `live`, `terminal.live_streams` 1000; audit `account.override` each).
- **Taken down in the same job (one transaction, committed before the line was printed):** overrides deleted 2,
  sessions revoked 1, the test mark removed, status `disabled`, each with its audit row. The user row, its identity and
  the audit rows stay (an account is never deleted; the address is nobody's mailbox).
- **Read back:** from the job's own transaction (the counts above). The read-only pgweb role has no right on `edge_bff`
  tables, so no second reader; the overrides would have ended by themselves at 03:12 UTC.
- **Result of the test:** RAILWAY_CHANGELOG.md this date.

## 2026-12-17 — EXEC-SYNC-15DES SY15: migration 20261216_051 (the live-price streams an account holds, `terminal.live_streams`) applied

The user 2026-12-17: "Akun khusus uji beban, ok deploy sync dulu", answering the question that named this migration
(it adds the right with 6 on every plan of accounts: nothing changes for anyone) before the code that reads it.

- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh scripts/onboarding/migration_job.py`, `DATABASE_URL` set for
  the run and removed):** DRYRUN then APPLY, `verification/edge_multiuser/jobs/migration20261216_051{,_apply}.params.json`
  and `_dryrun.log`/`_apply.log`; sha256 `e9ca78c2…` (APPLIED.sha256).
- **Read back:** the limit `terminal.live_streams` (unit streams, "Live price streams"); rows free 6 and paid 6; guest and
  admin none (a visitor streams nothing; the admin's `*` reads the code's default 6); 0 overrides; 74 capabilities.

## 2026-12-17 — EXEC-EDGE-ALGO-FLOW: migration 20261216_100 applied (the staged read, the move guard, the catalog NULL rules); 89 stocks recomputed

The user 2026-12-17: "Jalankan ketiganya".
- **DRYRUN** (`verification/edge_algo/jobs/migration20261216_100_dryrun.log`): body and checks OK; the new definitions in place
  (`ea_src`, `c_move_max`, the batch's bitmap read), `refresh_edge_algo` SECURITY DEFINER, the grants unchanged, the note check
  with `move`, the catalog's NULL rules; a recompute of ATIC inside the rolled-back transaction gave 2018-06-25 `move`.
- **APPLY** 2026-12-17 04:43 UTC, sha256 `d944c291…` (`APPLIED.sha256`); the same probes read back. No user run before.
- **Recompute:** terminal-publisher mode `edge_algo` with the 89 stocks that held a stored return beyond ±35 % (07:10-07:16 UTC):
  149,852 sessions in 274 s at 2 GB. Read back: 0 returns beyond ±35 %, 142 sessions of 89 stocks `move`; 862 stocks,
  1,379,936 day rows.
- Not a large write beyond the 89 stocks; the cache dropped after it.

## 2026-12-16 — EXEC-EDGE-ALGO-FLOW step 5: the first full build of `edge_algo_pick`, `edge_algo_member` and `edge_algo_day` on the shared database (a large write)

The user 2026-12-16: "Langsung semua saham", then "B lalu A / once done kembalikan ke awal dan drop cache" (UD320).
- **Source:** `Feature_05_Foreign_Domestic_Broker_Detail` (Regular board, 2016 to 2026-12-15), `Price_Stock_Indonesia_IDX`
  (final daily closes), `idx_event_annotation` (corporate actions), the common stocks of `feature_09_universe()`; rule
  version 1 of migration `20261215_100`. Writer: terminal-publisher mode `edge_algo` (deployment `b3d43083`,
  `refresh_edge_algo(2026-12-15, 'full', NULL, <40 stocks>)` per batch, each its own transaction), 16:42-18:17 UTC.
- **Time:** the first 40 stocks 40 minutes at 2 GB (the per-stock read waiting on the disk, ERRORS M822); the next 21
  batches 2.5-3 minutes each with Postgres at 8 GB; 5,555 s for the refresh, 5,717 s for the run with its files.
- **Read back (pgweb, 2026-12-16 18:19 UTC):** 862 stocks; `edge_algo_pick` 72,877 rows (25,794 `ok`), `edge_algo_member`
  557,739, `edge_algo_day` 1,379,936 (through 2026-12-15); 350 MB with indexes (estimate was 0.6-0.8 GB). Marks: A3 10,412
  sessions, A5 3,057, A4 854, A6 64,615, A7 2,472. The run's own count: 862 refreshed, 435 whose last pick is not
  available (short history or fewer than 3 followers), 1,724 files (two parts a stock, 38.2 MB), no error.
- **After:** the publisher back on `daily` (`b7f68fc6`); the cache dropped (6.39 → 0.34 GB, 18:21 UTC); the limit back to
  2 GB and 4 vCPU on 2026-12-17 00:46-00:47 UTC (RAILWAY_CHANGELOG). Not yet checked: the beta's lab Terminal drawing the
  lines with the admin's login (the user's), the large test (step 7, its own go).

## 2026-12-16 — EXEC-EDGE-ALGO-FLOW: migration 20261216_100 (EDGE algo full build reads Feature 05 once per batch) — APPLIED 2026-12-17 (entry above); the first full build ran with Postgres at 8 GB for a while (ERRORS M822, M823)

The user 2026-12-16: "B lalu A / once done kembalikan ke awal dan drop cache" (UD320: B, the limit raised for the build
running; A, the build's read changed for good).
- **B (on dev):** the Postgres limit 2 → 8 GB at 17:20 UTC through the per-service limit call (no restart, M823), while the
  publisher's `edge_algo` run (deployment `b3d43083`, started 16:42 UTC) went on: its first 40 stocks took 40 minutes at
  2 GB, the next batches about 3 minutes each. Back to 2 GB and the cache dropped after the run (entry to follow).
- **A (`20261216_100_edge_algo_staged_read.sql`, on the branch):** `CREATE OR REPLACE` of `refresh_edge_algo` and
  `edge_algo_ticker` with the definitions of `20261215_100` plus one change: the Regular rows of every stock read from its
  first session are staged in one statement with index walks off (`ea_src`, a temp table of the transaction), and the
  per-stock function reads its two broker reads from it; a stock not staged (the daily step, a correction) reads its own
  rows with a bitmap scan from exactly the window its reads need, 79 sessions or 250 at a new month (2026-12-17, the
  user: "perluas perbaikan A ke langkah harian juga"). No table, column, grant or catalog row changes (the functions'
  names in `Table_Catalog.related_functions` stay). Tests: `apps/terminal-publisher/tests/test_edge_algo_sql.py` 17 passed
  on a throwaway PostgreSQL 16. Its speed on dev is measured before the apply (2 GB, cache dropped); the apply waits for
  the user's go.

## 2026-12-16 — EXEC-EDGE-ALGO-FLOW: migration 20261215_100 (EDGE algo tables, functions and refresher role) applied on the shared database (expand only)

The user 2026-12-16: "Terapkan migrasi", answering "Boleh saya terapkan migrasi EDGE algo di database dev sekarang?" (the
first of the four EDGE algo steps, each with its own go: migration, publisher deploy, first full build, large test).

- **Before (16:21 UTC, 23:21 WIB):** pgweb read: no `edge_algo_*` table, no role `edge_algo_refresher`, no catalog row;
  the preflight's needs present (`Feature_05_Foreign_Domestic_Broker_Detail.buy_lots`/`sell_lots`,
  `corporate_action_price_basis()`, `feature_09_universe()`, roles `terminal_market_reader`, `pgweb_reader`,
  `terminal_publisher_login`; Feature 05 owned by `postgres`, the job's user). No deployment waiting or building
  (edge-bff `00909eab`, screener-worker `fbe7b073`, the runner's last job ended). terminal-publisher runs code without
  the EDGE algo step (its upload predates `cbdf6e02`), so nothing calls the new function.
- **DRYRUN** job `3d9059e3` (orc-test-runner, `scripts/onboarding/migration_job.py`, one transaction, rolled back): body
  OK, its own preflight and `$check$` blocks passed, 15 probes; under `edge_algo_refresher`,
  `refresh_edge_algo(2026-12-15, 'daily')` before any build returned 0 stocks in 1.2 s (nothing is built by the daily mode
  before the first full build).
- **APPLY** job `5af23d3c`, 2026-12-16 16:24-16:25 UTC (a first start at 16:24:17 stopped at the runner check with
  `DEPLOYMENT_LIST_FAILED`, a transient answer of the Railway CLI: the same list read fine by hand seconds later; nothing
  started). `DATABASE_URL` removed from the runner after each job (`VAR_REMOVED`). sha256 `b356fa6b…`
  `20261215_100_edge_algo.sql` (`database/migrations/APPLIED.sha256`).
- **Read back after APPLY (the same job, read-only, and pgweb):**
  - `edge_algo_pick` 16 columns, `edge_algo_member` 9, `edge_algo_day` 34; 0 rows each; indexes: the three primary keys
    and `edge_algo_day_basis_idx`;
  - SELECT on the three tables: `terminal_market_reader`, `pgweb_reader` (and `terminal_publisher_login` through them);
    none for `market_ai_sql_reader` (refused: "permission denied for table edge_algo_day") or PUBLIC; no role may write;
  - EXECUTE: `refresh_edge_algo` (SECURITY DEFINER, owner `postgres`) only by `edge_algo_refresher`, held by
    `terminal_publisher_login`; `terminal_market_reader` refused ("permission denied for function refresh_edge_algo");
    `edge_algo_return_basis` and `edge_algo_tag` by the two readers; `edge_algo_ticker` by nobody but its owner;
  - role `edge_algo_refresher` NOLOGIN, its one member `terminal_publisher_login`;
  - catalog: 3 `Table_Catalog` rows (Derived, PARTIAL), 59 `Column_Catalog` rows;
  - no user run (`edge_bff.jobs` 0, orc turns 0) before and after; no other client statement active.
- **The sites after it:** the beta (`07f2d554`) and the live site (`37ef9a05`) answer `/ready` 200. The beta's lab
  Terminal still answers EDGE algo "Not available" until the publisher with the EDGE algo step is deployed and the first
  full build has run (each its own go). `scripts/provision_terminal_logins.py` accepts the publisher login's new role
  (`optional_groups`, ERRORS M806).
- Not a large write (empty tables; Postgres memory 0.34 GB before and after; no restart). `DATABASE_SCHEMA.md`: the three
  tables are written by the daily schema refresh (`database-schema-docs.yml`, 18:17 UTC; a large read, ERRORS M350), not
  by hand. Logs: `verification/edge_algo/jobs/migration20261215_100_{dryrun,apply}.log`.
## 2026-12-16 — EXEC-SYNC-15DES: migrations 20261215_052 (the Backtest for the admin only) and _053 (the default plan's intraday) applied with the promotion of `live`

The user 2026-12-16, answering the question that named the promotion and these two migrations: "Ok, sync with main juga sebelum deploy."

- **When:** after `live` moved to `2efd0af0` and edge-bff-live called its own terminal-api (`terminal-api-live`, which
  runs the intraday-cut code), RAILWAY_CHANGELOG.md this date. No user run (`edge_jobs` 0, `orc_turns` 0).
- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh scripts/onboarding/migration_job.py`, `DATABASE_URL` set for
  the run and removed, `VAR_REMOVED`):** DRYRUN then APPLY,
  `verification/edge_multiuser/jobs/migration20261215_052_053{,_apply}.params.json` and `_dryrun.log`/`_apply.log`.
  sha256: `052` `28f71c4a…`, `053` `4db00018…` (APPLIED.sha256).
- **Read back (the APPLY job's probes, the same as the DRYRUN's):** no `backtest.*` row on the plans free, guest and paid
  (the admin plan holds `*`); the 9 `backtest.*` capabilities kept; 0 overrides touched; 175 stored backtest jobs kept;
  the default plan's `terminal.dataset` `{"ids": ["price", "intraday"]}`, the guest plan's `{"ids": ["price"]}`, Paid's
  `{"all": true}`; 2 accounts.
- **Not applied:** `20261215_054` (held until the user's go) and `20261215_100` (EDGE algo, another session's).

## 2026-12-16 — EXEC-SYNC-15DES SY8: login `terminal_api_live_login` for the live site's own terminal-api (a role, no table changed)

The user 2026-12-16: "Oke, proceed." (SY10: create the empty service `terminal-api-live` with its variables, and the
database login `terminal_api_live_login`).

- **How:** `scripts/provision_terminal_logins.py --only terminal_api_live_login` (`6a43a888`, ERRORS M797) run by
  `scripts/onboarding/terminal_login_job.py` on orc-test-runner, job `12041323-f561-463e-9003-93b3f07ffed6`
  (`verification/edge_multiuser/jobs/terminal_api_live_login.{params.json,log}`). The password is the service's
  `TERMINAL_DB_PASSWORD`, given to the job as a Railway reference and removed after it. No other login was read or
  changed; no migration (the terminal logins are provisioned by the script, as `terminal_api_login` on 2026-10-25).
- **What:** `CREATE ROLE terminal_api_live_login LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
  CONNECTION LIMIT 20`; member of `terminal_runtime` and `terminal_market_reader`; `statement_timeout` 10s,
  `lock_timeout` 2s, `idle_in_transaction_session_timeout` 15s, `search_path` as `terminal_api_login`'s.
- **Verified:** the job signed in as the login (settings as above, the 13 base relations readable, a public table outside
  its groups refused), VERDICT OK. Read back through pgweb (read-only): `terminal_api_live_login` and
  `terminal_api_login` both limit 20, no elevated right, the same role settings; each reaches 40 relations and they
  differ on 0; no session of the new login yet. Logins with a limit now total 102 of `max_connections` 500.
- **Observed, not changed:** `search_path` of both terminal logins is stored as one quoted name
  (`"terminal,pg_catalog"`), a schema that does not exist, so only `pg_catalog` is searched. Harmless today: every
  table the API names carries its schema (`terminal.`, `public.`). Recorded in ERRORS M797.

## 2026-12-16 — EXEC-SYNC-15DES: migrations 20261215_050, _051 and _055 applied on the shared database (expand only)

The user 2026-12-16, after the report that named the three steps waiting for a confirmation (apply the migrations,
deploy to the beta, promote to live): "Ok migrasi, deploy dan promote."

- **Before:** no deployment of another session waiting or building (`list-deployments`, 02:10 UTC); no user run
  (`scripts/restart_postgres.py`: `edge_jobs` 0, `orc_turns` 0); `edge_bff.admin_notices` absent (pgweb catalog read);
  the runner free (its last job ended `JOB_EXIT 0`).
- **DRYRUN** job `e2ff3059` (orc-test-runner, `scripts/onboarding/migration_job.py`, one transaction, rolled back): the
  three bodies OK, each file's own `$verify$` block passed, 10 probes.
- **APPLY** job `9c12025b`, 2026-12-16 about 02:19 UTC (between the pgweb read of 02:16 and the push of 02:22); `DATABASE_URL` removed from the runner after each job
  (`VAR_REMOVED`). sha256: `37b2ca60…` `20261215_050_edge_bff_admin_notices.sql`, `2b993cf8…`
  `20261215_051_edge_bff_tab_teasers.sql`, `e73f4e3a…` `20261215_055_edge_bff_terminal_multichart.sql`
  (`database/migrations/APPLIED.sha256`).
- **Read back after APPLY (the same job, read-only):**
  - `edge_bff.admin_notices`: 10 columns as written, 0 rows; `edge_bff_runtime` holds DELETE, INSERT, SELECT, UPDATE and
    reads it; nothing for PUBLIC;
  - 11 `<tab>.teaser` flags for 11 `<tab>.view`; held by `free` and `guest` (`broker_pnl`, `corp_actions`,
    `leaderboard`) and `paid` (`broker_pnl`);
  - `terminal.multichart` (flag) and `terminal.charts_max` (limit, charts): `free` and `paid` true and 4; the visitors'
    plan and `admin` (`*`) hold no row;
  - plan rows now: admin 1, free 22, guest 14, paid 39; no account override names a new key; 2 accounts;
  - the `backtest.*` rows are untouched (guest 1, free 1, paid 4): 052 is not applied.
- **The sites after it:** the beta (`3fae4d05`) and the live site (`37ef9a05`) answer `/ready` 200; their code reads
  none of the new keys or the table.
- **Not applied:** `20261215_052` and `_053` (with the promotion of `live`, the user's answer to SY7), `_054` (held: the
  user's own go).
- Not a large write (Postgres memory 1.67 GB before and after; no restart). `DATABASE_SCHEMA.md` lists the schema
  `public` only and does not change. Logs:
  `verification/edge_multiuser/jobs/migration20261215_050_051_055_{dryrun,apply}.log`.

## 2026-12-15 — EDGE plans: a tab's lock page becomes a right, the Backtest for the admin only (EXEC-SYNC-15DES step 3) — 051 and 055 APPLIED 2026-12-16 (entry above); 052, 053 and 054 WRITTEN, NOT APPLIED

The user 2026-12-15: the access table per kind of user; Backtest "Remove kecuali tuk admin." and, for Paid, Free and
visitors, "Fully gone"; Leaderboard "No, maksudnya follow my table" (a card for a visitor and Free, hidden for Paid and
the admin); "Mulai bangun."

- **Migrations (session branch only, applied to no shared database, 2026-12-15):**
  - `20261215_051_edge_bff_tab_teasers.sql`, expand only: one flag `<tab>.teaser` for each of the 11 tabs with a
    `<tab>.view` (derived from the catalog, not listed); plan rows that keep today's lock pages (guest and free:
    `corp_actions.teaser`, `broker_pnl.teaser`; paid: `broker_pnl.teaser`) and add the Leaderboard's card
    (`leaderboard.teaser` for the guest plan and the default plan); the description of `overview.example` and
    `sector.example` (both are covers now). The older edge-bff on the live site does not read the new keys: nothing
    changes there until the code of this commit runs.
  - `20261215_052_edge_bff_backtest_admin_only.sql`, **a rights change, not expand only**: every `backtest.*` row of a
    plan without `*` is deleted (guest and free `backtest.example`; paid `backtest.view`, `backtest.run`,
    `backtest.queued_jobs`, `backtest.candle_pattern`). The capabilities, every account's own override and every stored
    backtest stay. It takes effect on the next request of whichever edge-bff reads the database (the older live code
    would show the Backtest's lock page to everyone but the admin), so it is applied **with the live promotion**
    (EXEC-SYNC-15DES step 7), on the user's go.
  - `20261215_053_edge_bff_default_plan_intraday.sql`, **a rights change**: the default plan's (`is_default`, today
    `free`) `terminal.dataset` list gains `intraday` (`{"ids": ["price", "intraday"]}`); the visitor's plan is not
    changed. With the older terminal-api the bars stay locked for a plan with a history limit, so nothing breaks;
    with the terminal-api of this commit they open, cut to the plan's window. Applied **with the live promotion**, after
    terminal-api runs this commit. Written, not applied.
  - `20261215_054_edge_bff_terminal_next_stage_broker.sql`, **held, a rights change**: the visitor's plan and the default
    plan gain the data set `broker` (Flow Timeline and Broker activity on the tickers and inside the window they already
    hold; corporate actions stay locked). **Not applied with the promotion**: only on the user's own go for the
    Terminal's next stage ("Sampai saya kasih go nanti"). Written, not applied; the tests keep it out of the plan
    snapshot (`tests/conftest.py` `HELD_CHANGES`).
  - `20261215_055_edge_bff_terminal_multichart.sql`, expand only (EXEC-TERMINAL-MULTICHART step 1.6; the user
    2026-12-15: "free 4, paid 4", a visitor one chart): the flag `terminal.multichart` and the limit
    `terminal.charts_max`; every plan of accounts (not the visitors' plan, not a plan that holds `*`: today `free` and
    `paid`) gets the flag and 4. The older edge-bff on the live site reads neither key. With the edge-bff of this
    commit `app/layouts.py` takes a layout's grid by these rights instead of by the site. It replaces the values
    prepared on 2026-12-14 (UD241: free 1, guest 1, paid 4), never applied. Written, not applied.
- **What reads them:** `apps/edge-bff/app/principal.py` (`tab_state`, `beta_only`, `live_view`) and the shell
  (`static/edge-client.js` `Edge.tabState`): view opens, example shows the example, teaser keeps the rail entry and the
  lock page, none: the tab is absent. Not public data tables: no `Table_Catalog` row (schema `edge_bff`).
- **Verified so far:** on a disposable Postgres 16 only: `apps/edge-bff/tests/test_tab_states.py` (each plan against its
  own rows on both sites; 052 applied, checked and taken back by its own rollback block; both refuse a second run),
  `tests/test_plan_rights_snapshot.py` (`verification/records/plan_rights.json`, the source of `ACCESS_MATRIX.md`,
  holds the rows after both migrations). The shared test database of the other tests leaves 052 out
  (`tests/conftest.py` `RIGHTS_CHANGES`): they test the mechanics with a paid account that runs a backtest.
- **Rollback:** the commented block at the end of each file (052 first, then 051 after edge-bff runs code that shows
  the lock page of every released tab again).

## 2026-12-15 — EDGE: notices to the admins, table `edge_bff.admin_notices` (EXEC-SYNC-15DES step 5) — APPLIED 2026-12-16 (entry above)

The user 2026-12-15: "Kirimkan juga ke email saya juga, kita sudah pakai service resend, utilize itu saja"; "Both - agree
alamat admin"; "Ok mulai notifikasi registrasi dan ACCESS_MATRIX di branch".

- **Migration:** `20261215_050_edge_bff_admin_notices.sql`, on the session branch only. **Not applied to the shared
  database** (2026-12-15): it is applied, with the user's go, before an edge-bff that carries this code is deployed,
  because that code's readiness check reads the table (`app/store.py`). Expand-only: the live site's older code does not
  read it.
- **What it adds:** one table, `edge_bff.admin_notices` (one row per thing the admins are told: its kind, a unique key
  per event such as `registration:<user id>` or `registration_digest:<date>`, the site, the account when there is one,
  a small JSON payload of at most 1,024 bytes, how many emails were queued, and the Telegram delivery), two indexes
  (undelivered rows, rows of one account) and the grants SELECT, INSERT, UPDATE, DELETE to `edge_bff_runtime`. A row of
  a deleted account goes with it (cascade). No existing table, row or grant changes.
- **Who reads and writes it:** only edge-bff (`app/notices.py`); not a public data table, so no `Table_Catalog` row
  (schema `edge_bff`, as the support tables). `scripts/provision_edge_bff_login.py` lists it (`NOTICE_GRANTS`).
- **Size and plans:** one row per registration and one per day; rows older than 90 days are deleted by the hourly
  housekeeping. No large index, no plan measured (hundreds of rows).
- **Verified so far:** on a disposable Postgres 16 only (`apps/edge-bff/tests/conftest.py` applies it;
  `tests/test_notices.py` 10 tests, `tests/test_edge.py::test_provisioned_login_can_only_access_operational_schema`).
  (Corrected 2026-12-16: `DATABASE_SCHEMA.md` lists the schema `public` only and holds no `edge_bff` table, so it
  does not change with this migration.)
- **Rollback:** the commented block at the end of the file (drop the table), after edge-bff runs code that does not read it.

## 2026-12-15 — EXEC-STOCKBIT-DAILY-SPEED B3: migration 20261215_030 (schema `index_stage`) applied on dev

The user 2026-12-15: "Oke, jalankan." (apply 030, upload with INDEX_STAGE_MODE=SHADOW, a second shadow round).
- DRYRUN job `5a13381c` (`params030_dryrun.json`, `dryrun030.log`): body OK; `index_stage.collapsed` (21 columns) and
  `index_stage.staged_date` (5 columns), permanent, one index each, 0 rows; `pgweb_reader` may read both.
- APPLY (`apply030.log`) (sha256 `6fb938b1…`, in `APPLIED.sha256`); read back through pgweb:
  both tables exist, 0 rows. No public row changed; the tables fill in a SHADOW or ON round (internal, not exposed to the AI
  or the pages).

## 2026-12-15 — EXEC-STOCKBIT-DAILY-SPEED: migrations 20261215_010 (JIT off for the round's functions) and 20261215_020 (Feature 02/06 batch functions, schema shadow) applied on dev

The user 2026-12-15: "Jalankan round bayangan" (after the question to apply both migrations and upload stockbit-updater
in SHADOW mode; earlier "Setuju UD269 sampai 272" and "Jalankan dulu langkah 2 dan 3").

- **DRYRUN** (orc-test-runner job `a80116c2`, `scripts/onboarding/migration_job.py`,
  `verification/stockbit_daily_speed/apply_20261215/params_dryrun.json`, `dryrun.log`; one transaction, rolled back):
  both bodies OK; inside it, for BBRI, SKLT and XKGS from 2026-11-10 (24 dates): `feature_02_insert`/`feature_06_insert`
  into the shadow tables equal the stored rows (2,501 and 100 rows, 0 / 0 differing, every column but `calculated_at`,
  `to_jsonb` both ways); `refresh_feature_02_batch`/`_06_batch` rewriting the public rows give the same rows again (0 / 0);
  a repeated ticker refused.
- **APPLY** (job `b26de078`, `params_apply.json`, `apply.log`): sha256 `13f2e1e4…` and `2e0320d6…` added to
  `APPLIED.sha256`. Read back through pgweb: `proconfig` `{jit=off}` on `refresh_feature_02`, `_06`,
  `_03_stock_broker_daily`; `{jit=off,enable_mergejoin=off,max_parallel_workers_per_gather=0}` on the four new functions;
  `feature_batch_check` without settings; `shadow."Feature_02_Broker_Rolling"`/`"Feature_06_Foreign_Domestic"` UNLOGGED
  (pgweb's role may not read schema `shadow`, as intended); `Table_Catalog.related_functions` of Feature 02 and 06 list the
  new routines.
- **Data:** no public row changed (expand-only; the new functions are called only by the round in `FEATURE_BATCH_MODE`
  SHADOW or ON). `DATABASE_SCHEMA.md` follows from the daily schema workflow.

## 2026-12-15 — EXEC-MCAP MC18: market-cap history of 51 stocks rewritten on the corrected share-count rule, Feature 08 recomputed from 2021-01-25 (ERRORS M724)

The user 2026-12-15: "Setuju untuk MC18-MC20 dan MC22 untuk di benarkan sesuai advice" (MC18: rewrite, after the
re-check of the rule). The re-check `agents_20261215-mcap-r1` (R5) found the first fix of the rule partly right (SGER's
runs left, a right quarter emptied); the rule was fixed again (it walks back from today's basis and rejects a run that
comes back) and tested on the stored series of 17 stocks before the write.

- **Dry runs (read only):** `verification/mcap/recheck_20261215/main/a01_fulldry2.log`, `a01_fulldry3.log` (the final
  rule, 862 stocks, 807 accepted): 51 stocks, **4,533 values to empty** (0.34 % of 1,322,687), 372 other values differ
  (TradingView's bars moved since 2026-12-14 for those stocks).
- **Write:** job `9fbae1e7` (`verification/mcap/m3_history_job.py`, `"dry_run": false`, the 51 stocks, `large_write`;
  11 s): 4,533 market caps emptied, 7,002 price rows updated (never a `TV_DAILY` row), 0 share rows; the page cache drop
  asked of postgres-memory-cron. The run's log could not be fetched at its end (Railway API "connection closed"); fetched
  again from the deployment (`mc18_write.log`).
- **Read back** (`mc18_check.log`): ALDO 2024-09-30 to 2024-10-02 NULL (was Rp 0.62 T, half its value); SGER 2022-06-30 and
  2023-03-31 NULL, 2022-09-30 Rp 2.76 T and 2022-12-30 Rp 2.42 T (the right 14.13 billion shares); LPCK 2026-01-02 NULL (the
  wrong 2025-12-31 period), 2026-03-31 Rp 3.21 T.
- **Feature 08** (`verification/sector_analysis/db/backfill/backfill_job.py`, `mc18_f08_apply.log`, large write): 1,419
  dates x 70 groups = 99,330 rows in 152.4 s; the validator 0 differences on 10 dates (among them 2022-06-30, 2022-12-30,
  2024-09-30, 2026-03-31, 2026-09-30), the MARKET breadth equal to the Overview's on 14 dates, no negative level, NULL
  levels 2,661 (2,598 before: groups whose only members now have no market cap on a date); `VERDICT APPLY_OK`.
- **The pages:** the publisher reads the newest dates by content; older dates reach the files with the next publisher
  upload (it rebuilds every file once, ERRORS M717) or its manual modes.

## 2026-12-15 — EXEC-MCAP check round: catalog wording of Feature_08_Group_Daily (migration 20261215_002) and a read-only dry run of the market-cap history rule (ERRORS M722, M724)

The user's order of the check round (2026-12-15, EXEC.md EXEC-MCAP "Check round"): "Fix only CONFIRMED findings ...
Any deploy ... waits for the user's explicit confirmation".

- **Migration `20261215_002_feature_08_catalog_text.sql`** (findings B-03 and A-03, ERRORS M722; wording only, no
  formula, version, function or data row): `Column_Catalog` and `Feature_Catalog` v2 `weight_basis` name market cap on
  every date (no `adv20_value`: every date was recomputed); the `weight_basis` and `index_level` misuse warnings say
  DOSS has no quarter or year share history (it has a daily market cap since 2026-12-14) and Consumer Electronics has
  no level until 2026-12-14. DRYRUN then APPLY (`verification/mcap/check_20261215/main/cat_dryrun.log`,
  `cat_apply.log`), sha256 `7d341b25…` in APPLIED.sha256; read back: 18 active rows (4 v2), the new texts;
  `scripts/audit_feature_catalog_semantics.py` PASS: 751 active, 751 verified, 0 incomplete
  (`verification/mcap/check_20261215/main/catalog_audit.log`).
- **Correction of the entry below:** "DOSS has no TradingView share count" is not right: TradingView gives DOSS's daily
  count (market cap Rp 215,625,000,000 on 2026-12-14, the first and only one), not its quarter and year history; 30
  stocks got their first market cap from the daily data on 2026-12-14 (`verification/mcap/check_20261215/main/b_probe.log`).
  The Consumer Electronics row of 2026-12-14 has a weight; its level resumes with the refresh of 2026-12-15 (MC19).
- **Market-cap history, dry runs only (finding A-01, ERRORS M724; no row written):** `verification/mcap/m3_history_job.py`
  with the new spike rule, `"dry_run": true`: 29 named stocks (`a01_dryrun.log`) and all 862 (`a01_fulldry.log`, 192 s,
  quotes 862, bars 861: EDGE refused by TradingView as before, M669): 807 accepted; a rewrite would empty **5,574** stored
  values of 47 stocks (0.42 % of 1,321,274) and change 294 others (stocks whose TradingView bars moved since
  2026-12-14). Nothing is rewritten until the user decides (MC18).

## 2026-12-15 — EXEC-MCAP M5-2 and M5-3 on dev: the Overview's size and the Sector weights on market cap (migrations 20261214_004, _005), Feature_08_Group_Daily recomputed from 2021-01-25, its catalog v2 (migration 20261215_001)

The user 2026-12-15 00:49 WIB (MC14): "Dihitung ulang sejak tanggal 2021, tapi onward hanya 300 sesi terbaru yang
dipakai. Go" (every date since 2021 once; the daily refresh as before, the publisher's 300 newest sessions), after MC12
(the publisher upload, RAILWAY_CHANGELOG 2026-12-14) and MC2 "2A" (EXEC.md EXEC-MCAP).

- **Migrations 004 and 005** (`verification/mcap/m54_mig_dryrun.log`, `m54_mig_apply.log`): DRYRUN of both in one
  rolled-back transaction, then APPLY 17:5x UTC. sha256 `03208595…` (004) and `c80652f5…` (005), APPLIED.sha256.
  Read back: `stock_market_cap` created (body md5 `5ebc48d2…`), `overview_stock_size` = market cap (`c92044bc…`, the
  explained-for of OVERVIEW_FORMULAS.md), `feature_08_weight` = market cap (`d50d377f…`, SECTOR_FORMULAS.md),
  `stock_traded_value_20d` unchanged (`8d425737…`); 2026-12-14: 820 stocks, size and weight basis `market_cap`, total
  Rp 8,535 T, weights equal to the market caps (0 differ of 790 on 2026-12-12); EXECUTE for `terminal_market_reader` and
  `pgweb_reader`; `Table_Catalog` related_functions name `stock_market_cap(date)`; `feature_08_weight` 31 ms.
- **Feature 08 backfill** (`verification/sector_analysis/db/backfill/backfill_job.py`, `m54_f08_dryrun.log`,
  `m54_f08_apply.log`, large write): DRYRUN 5 dates, 0 differences, 0.435 s a date; APPLY every market date from
  2021-01-25 to 2026-12-14: **1,419 dates x 70 groups = 99,330 rows in 213.7 s**, the independent validator (both bases)
  0 differences on 10 dates (2021-01-25, 2021-01-26, 2022-03-15, 2023-06-27, 2023-12-18, 2024-09-30, 2025-06-30,
  2026-10-01, 2026-12-11, 2026-12-14), the MARKET breadth equal to the Overview's on 14 dates, no negative level,
  `VERDICT APPLY_OK`; the cache drop asked of postgres-memory-cron (`large_write`).
- **Read back** (`m54_f08_readback.log`, `m54_f08_nulls.log`): `weight_basis` `market_cap` on 96,732 rows, NULL on 2,598
  (no member with a weight). MARKET 2026-12-14: 832 members, Rp 8,325 T, return −0.557 %, level 91.55; Financials
  Rp 2,625 T, Banks Rp 2,127 T (−0.666 %). 2021-01-25: 569 members, Rp 6,686 T. Industry rows without a level although
  members traded: 589, almost all **Consumer Electronics** (465 days since 2025): its one member, DOSS, has no TradingView
  share count, so no market cap and no weight (it had a level on traded value); Diversified Industrial Trading 20 days in
  2025. Every stock with a final close on 2026-12-12 has a market cap (0 without).
- **Catalog** (migration `20261215_001`, sha256 `affbc263…`, DRYRUN refused first by
  `Feature_Catalog_one_active_definition_idx` and rolled back, the order fixed, then APPLY): `Feature_Catalog` v2 of
  `weight_basis`, `weight_sum`, `ret_1d_w`, `index_level` (v1 off; 18 active, 4 of them v2), `Column_Catalog` of the
  first two, `Table_Catalog` definition, update rule and related functions. `scripts/audit_feature_catalog_semantics.py`
  PASS (751 active, 751 verified, 0 incomplete; `m54_catalog_audit.log`).
- **Effect:** the publisher's run of 2026-12-15 06:01 WIB built every Overview file (23) and every Sector file (33) and
  wrote the Screener's `mcap` file (820 stocks); the Overview and Sector pages of the beta and of the live site show
  market cap since (the files are shared; RAILWAY_CHANGELOG 2026-12-14 upload entry, "First run"). A real contribution
  example (Financials 1M to 2026-12-14: BBRI −1.254 pp, BBCA +0.979 pp, basket −1.448 %, IDXFINANCE −1.91 %) is in
  SECTOR_FORMULAS.md 8.8 (`verification/mcap/m54_contrib.log`).
- **Not done here:** `DATABASE_SCHEMA.md` (the daily `database-schema-docs.yml` refresh writes the new function).

## 2026-12-14 — EXEC-TERMINAL-MULTICHART 1.5: `edge_bff.terminal_layouts.grid` (migration 20261214_003), applied on dev

- **The user's words (2026-12-14):** "lanjut simpan susunan multi-chart ke layout server" (the go "go fase 0 dan 1 ... goal
  for now adalah BETA dulu"; the plan's step 1.5 names the column and its expand-only migration, EXEC.md
  EXEC-TERMINAL-MULTICHART).
- **`20261214_003_edge_bff_terminal_layouts_grid.sql`** (sha256 `a7dc7fba…`): one nullable column, `grid jsonb`, on
  `edge_bff.terminal_layouts` (the saved chart layouts of the Terminal, migration `20261106_001`). NULL is a layout of one
  chart; otherwise the multi-chart arrangement, Maximise, the Sync switches and per chart its ticker and (charts 2-4) its
  settings. Two checks: `terminal_layouts_grid_object` (an object) and `terminal_layouts_grid_size` (at most 200,704
  bytes: three charts of the size of `state` and 4,096 bytes for the rest); edge-bff's own limit is lower (61,440 bytes,
  `app/layouts.py` `GRID_BYTES`). Comments on `grid` and `state`. No row rewritten, no grant, role or other table changed,
  no market data stored.
- **Before (pgweb, read-only):** 11 columns, no `grid`, 232 kB, 9 layouts.
- **Jobs (orc-test-runner, `migration_job.py`, logs and parameters `verification/terminal_api/layouts_grid_migration/`):**
  DRYRUN `e910870c` (body OK; inside the rolled-back transaction, as `edge_bff_runtime`: an INSERT that does not name the
  column leaves it NULL, as the code of both sites does today; a grid is stored, a replace that does not name it keeps it,
  200,704 bytes pass, 200,705 bytes and a non-object are refused by their checks, NULL clears it, TRUNCATE is refused);
  dev read back unchanged after it (11 columns). APPLY `5eacab23`. Both jobs printed `JOB_DECLARED db_long_job`;
  `DATABASE_URL` removed after each (`VAR_REMOVED`). Rehearsed first on a disposable local PostgreSQL 16.
- **Read back (APPLY probes, then pgweb):** `grid` jsonb, nullable, attnum 12; both checks validated; 9 layouts, 0 with a
  grid; `edge_bff_runtime` holds SELECT, INSERT, UPDATE, DELETE and no TRUNCATE, no other grantee, pgweb cannot read the
  table (as before). The beta (`f2bfda5b`) and the live site (`37ef9a05`) answer `/ready` 200 on the changed table:
  expand-only, their code neither reads nor writes the column. `DATABASE_SCHEMA.md` and the catalogs cover schema `public`
  only, so they do not change. Not a large write (a 232 kB table, no rewrite; no cache drop needed). `APPLIED.sha256` has
  the line.
- **Rollback:** a new forward migration that drops the column (the block at the end of the file); it deletes the grid of
  every saved layout, chart 1's settings stay.

## 2026-12-14 — EXEC-MCAP M5-1: `stock_traded_value_20d(date)`, the Leaderboard's own liquidity source (migration 20261214_003, applied on dev)

The user 2026-12-14: MC11 "2A" and "Kerjakan semua berurutan, mulai fungsi Leaderboard" (EXEC.md EXEC-MCAP M5).

- **Why:** the Leaderboard read `overview_stock_size(date)` as each stock's daily traded value (liquidity gate, card B5),
  and that function is the Overview's tile size, which M5-2 switches to market cap. One function served two measures.
- **Migration** `20261214_003_stock_traded_value_20d.sql` (sha256 `bb19b185…`): function
  `public.stock_traded_value_20d(date)` → (ticker, value_20d): the body `overview_stock_size` has today (sum(close x
  volume) of the final daily rows over the market's 20 newest sessions / 20); EXECUTE to `terminal_market_reader` and
  `pgweb_reader`; `Table_Catalog.related_functions` of `Price_Stock_Indonesia_IDX`. Its verify block compares it with
  `overview_stock_size` on the newest market date.
- **DRYRUN** job `d5708309` and **APPLY** job `8a7c8d7a` (`verification/mcap/m51_{dry,apply}.log`): 889 tickers on
  2026-12-14, 0 differ from `overview_stock_size`; 28.7 ms (`EXPLAIN ANALYZE`, 4,491 buffers, index scans); the
  publisher role executes it; prosrc md5 `8d425737…`.
- **Readers:** `apps/terminal-publisher/leaderboard.py` (SIZE_SQL, PROBE_SQL, STAMP_SQL) on the branch; the publisher's
  upload waits for the user's confirmation. `overview_stock_size` is unchanged until then (M5-2 waits for that upload).

## 2026-12-14 — EXEC-MCAP M2: the first daily market cap and free float (idx-price-cron, 17:00 WIB)

The user 2026-12-14: "Langsung update saja cronnya, bisa? Jadi next run sudah membawa data update setiap hari." (main
`f164af81`, RAILWAY_CHANGELOG.md 2026-12-14 EXEC-MCAP M2).

- **Run:** idx-price-cron execution `41fb2880-3d77-45ec-a2b9-836ad52ca32a` (SCHEDULED, 17:01-17:03 WIB), target
  2026-12-14: 900 of 951 symbols written (EDGE refused, ERRORS M669; status PARTIAL as on the days before); market step:
  808 `TV_DAILY` market caps, 705 free floats, 24 stocks without TradingView shares, 0 refused by the session rule;
  `IDX_Shares_History` 32,570 rows written (808 DAILY); Telegram SENT (message 915).
- **Read back** (jobs `5c23c2e6`, `9105fe59`, read only; `verification/mcap/m2_first_run_readback.log`): every market cap
  equals TradingView's `market_cap_calc` (largest relative difference 8.6e-12); `Monitoring_Price_ALL` stock row
  `market_cap_symbols` 808, `free_float_symbols` 705, `market_cap_lost_list` []; Feature 01 queue of the date 856 DONE.
- **Step from the history:** 39 of 774 stocks differ more than 5 % between the 2026-12-11 history count and today's
  count (corporate actions after the last period end, treasury bases); `verification/mcap/M0.md` M0b, register MC10.

## 2026-12-14 — EXEC-MCAP M3: market cap and free float history written into `Price_Stock_Indonesia_IDX` (dev)

The user's go 2026-12-14: "MC5 go sekarang" (EXEC.md EXEC-MCAP, register MC5); earlier "Kita perlu data sekarang, dan
kebelakang" and MC4 "4A" (a period's share count applies from its period end).

- **Source:** TradingView (no account; the socket of idx-price-cron): daily bars adjusted for splits and the quote
  histories `total_shares_outstanding_fq_h`/`_fy_h`, `float_shares_outstanding_fy_h`, checked per period against
  TradingView's own `market_cap_basic_fq_h`/`_fy_h` (tolerance 1 %; spike rule; ERRORS M677).
- **Dry runs (read only):** `194a4d41` (per-stock check; showed M677), `848373fa` (per-period check; per-stock results
  `verification/mcap/m3_dryrun_848373fa_rows.json`).
- **Write:** job `bf15dd50` (`verification/mcap/m3_history_job.py`, `"dry_run": false, "large_write": true`; one
  transaction per stock; 278 s, 13:57-14:02 WIB): 807 stocks; 1,327,530 price rows updated (never a `TV_DAILY` row);
  32,668 `IDX_Shares_History` rows (21,888 FQ, 10,780 FY; `fetched_on` 2026-12-14). EDGE refused by TradingView
  (`resolve error`, ERRORS M669). Postgres page cache drop requested (`--evict-now`). Log `verification/mcap/m3_write.log`.
- **Read back** (job `ee4045cd`, read only; `verification/mcap/m3_readback.log`): market cap on 1,326,848 rows (TV_FQ_HISTORY
  1,198,185; TV_FY_HISTORY 128,663), free float on 1,140,190 rows, all on `stock` rows, 2018-01-02 to 2026-12-11; no
  value without its source; BBCA 2026-09-30 746,263,639,147,500 and RAJA 2026-06-30 15,164,423,280,000 equal
  TradingView's own quarter-end market cap; 2026-12-11: 781 of 903 rows hold a market cap; Feature 01 queue unchanged
  (131,544 DONE), Feature 04 queue all DONE; table 543 MB → 652 MB (41,638 dead rows after autovacuum began).
- **Left NULL on purpose:** 9,580 days of 57 stocks whose period failed the check, 4 stocks with no passing period
  (BBRM, MNCN, SMMA, VKTR), 51 stocks without TradingView history, days before a stock's first period.
- **Not yet:** the daily values (`TV_DAILY`) start with the first idx-price-cron run after the M2 deploy (MC6).

## 2026-12-14 — EXEC-MCAP M1: market cap and free float columns, `IDX_Shares_History`, the Feature 01 trigger narrowed (migrations 20261214_001 and _002, applied on dev)

The user's words: "Go B tapi free float tidak usah aktif dulu di screener. Data freefloat ini good to have saja dulu.
Siapkan implementation plan ." and, on the plan, "1A 2A 3A 4A Jalankan." (2026-12-14; EXEC.md EXEC-MCAP).

- **Read first (M0, read-only):** jobs `e4950ac5` and `81a26fe2` (`verification/mcap/M0.md`): the live trigger, readers,
  catalog and the TradingView coverage of the 951 universe symbols.
- **Migrations** (orc-test-runner, `scripts/onboarding/migration_job.py`): DRYRUN job `e2cbf167` (001 only, rolled back;
  probes: the new trigger, 19 catalog rows, the AI and live readers read the new columns, the AI reader refused on
  `IDX_Shares_History`, an UPDATE of `market_cap` queued nothing in Feature 01 or Feature 04), then APPLY job `dd78dad6`:
  - `20261214_001_mcap_columns.sql` (sha256 `fcc93a2f…`): `Price_Stock_Indonesia_IDX` + `market_cap`, `market_cap_source`
    (`TV_DAILY`, `TV_FQ_HISTORY`, `TV_FY_HISTORY`), `free_float_pct`, `free_float_source` (`TV_DAILY`, `TV_FY_HISTORY`),
    two checks added NOT VALID (a value needs its source and a source its value; market cap > 0; free float in (0, 100]);
    table `IDX_Shares_History` (share counts and float shares per ticker, `DAILY`/`FQ`/`FY`, one version per fetch);
    `Monitoring_Price_ALL` + `market_cap_symbols`, `free_float_symbols`, `market_cap_lost_list`; the Feature 01 trigger
    recreated as `AFTER INSERT OR UPDATE OF ticker, date, close, volume, ingestion_time` (it fired on every UPDATE; the
    daily upsert sets these columns, so daily behaviour is the same, and filling market cap no longer queues rows);
    readers of `close` derived (all six have table-level SELECT), `IDX_Shares_History` to `pgweb_reader` only; one
    `Table_Catalog` row and 19 `Column_Catalog` rows (PARTIAL until the writers run).
  - `20261214_002_mcap_validate_checks.sql` (sha256 `09300d57…`): both checks validated (scan under SHARE UPDATE
    EXCLUSIVE, not under the ADD COLUMN lock).
  - Read back after the APPLY: the four columns, both checks `convalidated`, the trigger text, `IDX_Shares_History` 0
    rows, the three monitoring columns, catalog 12 + 3 + 4 rows, `market_ai_sql_reader` and `terminal_market_reader`
    read the new columns, Feature 01 queue unchanged (131,544 `DONE`). Logs `verification/mcap/m1_{dryrun,apply}.log`.
- Local rehearsal first (PostgreSQL 16, a minimal schema): the first draft's checks let a value without its source
  pass (a CHECK that evaluates to NULL passes); written NULL-free before the dev DRYRUN.
- No data row changed. Expand-only: the live site's older code reads none of it.
- **Not yet:** the writers (M2 idx-price-cron, M3 history job) and `DATABASE_SCHEMA.md` (`sync_database_schema.py`
  reads the large tables; run after the market close).

## 2026-12-14 — EXEC-IDX-REDIS-PILOT 1.3 and 1.11: the live worker's read-only role and login, and `price_scale_break`, applied on dev

The user's go 2026-12-14 ±01:45 WIB: "Opsi A." (EXEC.md EXEC-IDX-REDIS-PILOT, step 1 of the beta deploy of tahap 1).

- **Migrations** (orc-test-runner, `scripts/onboarding/migration_job.py`, both files in order): DRYRUN job `6d1c86f4`
  (both bodies OK, rolled back), APPLY job `39dd1b47`:
  - `20261210_100_idx_live_reader.sql` (sha256 `81c33711…`): NOLOGIN role `idx_live_reader`, SELECT on
    `IDX_Stock_Universe`, `Price_Stock_Indonesia_IDX` and `price_stock_idx_intraday` only; its own check passed (no
    other relation readable, PUBLIC grants counted).
  - `20261211_100_price_scale_break.sql` (sha256 `f11dac5f…`; its header corrected before the apply: idx-intraday-cron is
    not held, the user's "UD203 ya", register UD221): table `public.price_scale_break`, one `Table_Catalog` row and 11
    `Column_Catalog` rows. Expand-only: the live site's older code never reads it.
  - Probes: as `idx_live_reader` 951 universe rows and BBCA's daily prices to 2026-12-11; `Table_Catalog` refused
    (`InsufficientPrivilege`); `price_scale_break` 0 rows.
- **Login** `idx_redis_worker_login` (job `b22edc2d`, `scripts/provision_idx_redis_worker_login.py`; its password is the
  worker's Railway variable, passed to the job as a reference, never printed): member of `idx_live_reader` only, LOGIN,
  connection limit 3, `default_transaction_read_only=on`, `statement_timeout=30s`; the script's check: it reaches exactly
  3 relations. Read back with pgweb.
- **Not yet:** `DATABASE_SCHEMA.md` is refreshed after the market hours of 2026-12-14 (`scripts/sync_database_schema.py`
  reads the large tables; not run before the open).
## 2026-12-13 — Stockbit broker summary 2026-11-10 … 2026-12-11 loaded broker-first (EXEC-STOCKBIT-ACTIVITY, ERRORS M753, M1066, M1060), Features, INDEX, events, stock lists and Radar refreshed

- **Source:** Stockbit `/order-trade/broker/activity` (every broker x Domestic/Foreign x Regular/Nego/Tunai per date),
  the user's token of 2026-12-13 (expiry 2026-12-14 10:38 UTC; never written to Git, logs or tables). Loader:
  `apps/stockbit-updater` from `9bf7228e` (upload `9d36769c`), rounds `e604ce5d` (FAILED after 4 dates: Railway's own
  Postgres redeploy, M1060) and `ba6fb701` (Run Now 13:49 UTC, SUCCESS 16:42 UTC).
- **Rows:** 24 dates, 21,003-24,240 rows a date (`IDX_Broker_Summary`), 88-89 brokers, 856-869 four-letter symbols,
  261-378 long codes a date; 0 throttled asks; `broker_summary_date_quality` COMPLETE on every date.
- **Features (only the 24 dates):** Feature 05 519,621 rows (checked row by row against the source), Feature 02 and 06
  per ticker from 2026-11-10 (894 tickers), Feature 03 from 2026-11-10, all counts and the Feature 06 reconcile passed;
  INDEX IHSG from 2026-11-10 (0 chunk mismatches), the 76 indexes, sectors and groups continued from 2026-11-10 (independent
  checks of Features 2, 3 and 6 passed).
- **Events:** corporate actions pulled 19,618 (240 new, 5,819 changed, mostly Stockbit's payload fields, 4 removed);
  insider pulled 107,541 (2,663 new, 777 changed, 120 removed); `idx_event_annotation` 127,159 rows. New basis actions
  since 2026-11-10: RDTX stock split 1:20 ex 2026-11-24, BMAS rights issue ex 2026-11-24.
- **Anomaly report** (`verification/stockbit_activity/anomaly_report.py`, read-only, every new date): buy and sell values
  equal per symbol on every date; Regular lots x 100 equal to the price volume except the known PSSI and BMAS gaps; no
  average outside the day's low-high beyond the known PSSI/RDTX/BMAS; codes with broker rows and no price row are
  Nego-only trades (YULE, AKKU, FIRE, IDEA, SMMA, MORA) or suspended stocks; 2026-12-11 rows below the 20-date band with
  normal broker and symbol counts (a quieter Friday). Basis: the lots of RDTX and BMAS on 2026-11-10 … 11-21 were fetched on
  the post-action basis, those up to 2026-11-09 on the old one; the publisher marks the step (`basis_step`).

## 2026-12-13 — EXEC-PG-EVICT: `public.evict_file_cache()` (migration 20261212_050), applied on dev

- **The user's words (2026-12-13):** "Ok" to the three-step release asked with context (the migration, `main` for
  telegram-monitor and telegram-trigger, the postgres-memory-cron upload); the build's go 2026-12-12: "Go bangun opsi A,
  restart terjadwal dimatikan" (EXEC.md EXEC-PG-EVICT, ERRORS M660, M443).
- **`20261212_050_evict_file_cache.sql`** (sha256 `47d5aca9…`): one function, `public.evict_file_cache()` (jsonb),
  `SECURITY DEFINER` owned by `postgres`, `search_path = pg_catalog, pg_temp`; it drops the page cache of the data
  directory (`posix_fadvise(DONTNEED)` through `dd iflag=nocache count=0` per file, by `COPY ... TO PROGRAM` with one fixed
  command) and refuses while another client statement, an autovacuum worker or a session holding an advisory lock runs.
  `EXECUTE` revoked from `PUBLIC`. No table, column or row changes.
- **Jobs (orc-test-runner, `migration_job.py`, logs `verification/pg_evict/`):** DRYRUN `23b308b7` (body OK, probes inside
  the rolled-back transaction), APPLY `6bc5232e`; both jobs printed `JOB_DECLARED db_long_job` (the new run_job.sh
  declaration, live for the first time); `DATABASE_URL` removed after each (`VAR_REMOVED`).
- **Read back (APPLY probes, then pgweb):** security definer true, owner `postgres`, the fixed `search_path`, `PUBLIC`
  execute false, `market_ai_sql_reader` and `pgweb` cannot execute it; `data_directory` matches the accepted path shape;
  `to_regprocedure('public.evict_file_cache()')` present with its comment. Not called by the jobs (no cache dropped yet).
  Expand only: neither site's code reads it. `DATABASE_SCHEMA.md` lists tables only, so it does not change. Postgres
  memory 0.11 GB before and after; not a large write (no restart). `APPLIED.sha256` has the line.

## 2026-12-11 — Re-pull after a corporate action: PPGL, PSSI, BMAS, RDTX (daily and intraday prices, Feature 01/04), dev

User go 2026-12-11: "PSSI, BMAS dan PPGL di tarik ulang sesuai prosedur apabila harga break. --> execute setelah ini"
(UD219), "UD205 OK" (RDTX), "UD204: bar 5m/15m di luar jangkauan TradingView --> kali faktor. Catat"; the plan with its
window (17:30-19:00 WIB) answered "Ok". Procedure: `UPDATE_TABLE.md` C2. ERRORS D22, M668. Jobs on orc-test-runner
(`RAILWAY_CHANGELOG.md` 2026-12-11), each after a dry run.

- **Daily prices** (`Price_Stock_Indonesia_IDX`; source TradingView, `verification/price_gap_0917/jobs/price_job.py`
  part B, 17:41 WIB): every stored row replaced with TradingView's candle of the same date after the per-stock pattern
  check (one constant ratio up to the action, 1 after; no stored date absent in TradingView; no new date).

  | Stock | Rows | Old ratio (stored ÷ TradingView) | Old scale until |
  |---|---|---|---|
  | PPGL | 1,466 | 1.666667 | 2026-09-04 |
  | PSSI | 2,160 | 1.033334 | 2026-11-05 |
  | BMAS | 1,983 | 1.025611 | 2026-11-23 |
  | RDTX | 1,560 | 20 | 2026-11-23 |

  Two days were written by the M313 rule (the stored candle ÷ the stock's main ratio; user 2026-10-31 for PBSA), because
  TradingView's daily candle of that day is adjusted twice while its intraday bars of the day are not: PSSI 2026-11-02
  (stored ratio 1.06778) and BMAS 2026-11-18 (1.051877).
- **Feature 01 daily:** recomputed by `feature-01-worker` from its queue; queue DONE for all 7,169 rows by 17:58 WIB;
  rows = price rows per stock, `close` equal on every row.
- **Feature 04 daily:** the four queue rows ended `REPAIR_REQUIRED` in the worker (ERRORS D26), then
  `verification/universe_63/f04_job.py` with `claim_repair` (the worker stayed up): 1,466 + 2,160 + 1,983 + 1,560 rows
  written from the reference calculation, 7 checkpoints each, the chain equal to the reference on every row; queue 907
  DONE. Rows = price rows per stock, `close` equal on every row.
- **Intraday bars** (`price_stock_idx_intraday`; `verification/price_gap_0917/jobs/intraday_job.py`, 17:55 WIB): 16 of
  16 series (4 stocks × 5m, 15m, 1h, 4h) on verdict `rescale`, none refused, 0 invalid bars. 72,402 bars changed:
  68,732 written as TradingView gives them and 3,670 5m/15m bars older than TradingView's reach multiplied (prices ×
  factor, volume ÷ factor; factors 0.6, 0.967741, 0.975029, 0.05, each measured from the series' own old bars, every one
  of which agreed on open, high, low, close and volume). PPGL's bars since 2026-09-04, which the loader had refused
  (`SCALE_CHANGED`), are stored again. Each series one transaction, read back in it.
- **Intraday Feature 01/04:** the loader's own step (`intraday_features.run_queue`) in the same run: 16 series full,
  75,852 rows of each Feature, 0 failed; `intraday_feature_queue` all DONE.
- **Read back the same evening (read-only, pgweb and TradingView):**
  - daily: stored ÷ TradingView = 1 on every date of the four stocks except the two M313 days;
  - intraday: every bar TradingView gives equals the stored one (16 series, 0 differences); 1h and 4h whole;
  - the multiplied bars: the last 5m/15m bar of each of their 495 sessions closes exactly at that day's daily close
    (8 series, ratio 1.000000 on all).
- **Publication:** the scheduled terminal-publisher run republishes the changed price years and the intraday series
  (`intraday_publish_change`); the Market Overview is republished by hand (UD230, `RAILWAY_CHANGELOG.md`).
- Evidence stays outside Git (real market data): the job logs of the runner deployments named in
  `RAILWAY_CHANGELOG.md`.

## 2026-12-10 — EXEC-MULTI-TIMEFRAME F6 step 3: the timeframe capabilities and limits (migrations 20261207_051 and 20261210_050), applied on dev

- **The user's words (2026-12-10):** "ok boleh, lanjut langkah 3" (asked with context: two migrations that only add rows,
  held by no plan, then `main` to the beta; EXEC.md EXEC-MULTI-TIMEFRAME F6).
- **`20261207_051_edge_bff_timeframe_capability.sql`** (sha256 `82d34550…`): the items families `backtest.timeframe` and
  `screener.timeframe` (which intraday timeframes an account may run; release kind `timeframe`).
  **`20261210_050_edge_bff_timeframe_limits.sql`** (sha256 `15838dd9…`, UD179 B, UD180 A): the limits
  `screener.max_timeframes` and `backtest.max_timeframes` (unit `timeframes`, at least 1, no maximum).
- **Jobs (orc-test-runner, `migration_job.py`, both files in order):** DRYRUN `45e44d34` (both bodies OK, the probes inside
  the transaction, rolled back), APPLY `7852a82b`; `DATABASE_URL` removed after each (`VAR_REMOVED`).
- **Read back (APPLY probes):** `edge_bff.capabilities` holds the four keys as written (`backtest.timeframe` and
  `screener.timeframe` items without a data scope, display names "Backtest timeframes" and "Screener timeframes";
  `screener.max_timeframes` and `backtest.max_timeframes` limits of unit `timeframes`, `value_min` 1, no `value_max`,
  "Timeframes per screen" and "Timeframes per backtest"); 60 capabilities in all; plans holding any of the four: 0 (the
  admin's `*` on the beta; every timeframe is lab, so the live site shows none). Expand only: the live site's edge-bff
  (`37ef9a05`) reads none of it; both sites' `/ready` 200 after the APPLY. Not a large write (no restart).

## 2026-12-07 — Check C1207 fixes: Feature 09 broker step rows (migration 20261207_021) and the walk's lot dust (migration 20261207_120), applied on dev; Feature 09 refreshed by the publisher

- **The user's words (2026-12-07):** "Oke, jalankan step nomor 1 untuk pengecekan setelah deploy ke beta. Nanti akan saya
  pikirkan lagi." (the beta deploy; EXEC.md EXEC-TERMINAL-INV-UI and the C1207 fix round).
- **`20261207_021_feature_09_broker_basis_step.sql`** (sha256 `f17affd8…`, check C1207-B01, ERRORS M617): text only, the
  table comment of `Feature_09_Broker_Basis` and its `Table_Catalog`, `Column_Catalog` (`ex_date`, `decided`) and active
  `Feature_Catalog` rows say what a broker step row holds. **`20261207_120_feature_09_lot_dust.sql`** (sha256
  `7d58c300…`, check C1207-G03): `feature_09_walk_step` clears a holding a sell leaves below 1e-6 lots (inventory and
  average cost 0; the page's `LOT_DUST`).
- **Jobs (orc-test-runner, `migration_job.py`, both files in one transaction per mode):** DRYRUN `a5443359` (bodies OK,
  probes, rolled back), APPLY `673bfcac`; `DATABASE_URL` removed after each (`VAR_REMOVED`). Postgres memory 0.31 GB at the
  end of each (no restart for the migrations).
- **Read back (APPLY probes):** the walk holds `1e-6` in its source; a buy of 74.99999999999999 lots then a sell of 75
  leaves `[0, 0]` (it left about 1e-14 lots and the average cost); the table comment names the step row; `Column_Catalog`
  and `Feature_Catalog` `ex_date` name `publisher.broker_step`, `decided` "action ex date + BASIS_WINDOW_DAYS (21)".
- **Data:** terminal-publisher's daily Run Now (deployment `e9b86227`, 18:24-18:34 UTC, 570.5 s) found the Feature 09
  functions changed (its stamp holds their md5) and ran `refresh_feature_09` for the five periods (20D 43,401 positions,
  1M 43,860, 3M 54,349, 6M 60,187, YTD 67,880), then wrote the 12 Broker P&L files (16.28 MB); `broker_basis`: 13
  measured, 3 needing attention, 1 pending, 2 unresolved, 1 raw price (the Telegram report). A large write: Postgres
  restarted afterwards (RAILWAY_CHANGELOG 2026-12-07, `c1effbf8`). `BROKER_PNL_FORMULAS.md --check` is OK now (its
  `feature_09_walk_step` fingerprint was the applied migration's).

## 2026-12-07 — EXEC-LEADERBOARD: the Leaderboard capability (migration 20261207_050), applied on dev

- **The user's words (2026-12-07):** "Untuk leaderboard cukup di beta dulu for now"; "B, lanjut deploy ke beta".
- **`20261207_050_edge_bff_leaderboard_capability.sql`** (sha256 `262f8113…`): DRYRUN `fb5be1c2` (body OK, rolled back),
  APPLY `cc50b5b1` (orc-test-runner, `migration_job.py`, `DATABASE_URL` removed after each, `VAR_REMOVED`).
- **Read back:** `edge_bff.capabilities` `leaderboard.view` flag, no data scope, display name "Leaderboard"; plans
  holding a `leaderboard.*` key: 0 (the admin's `*` on the beta only; on the live site the tab is one of
  `principal.BETA_ONLY_PAGES`). Expand only: an older edge-bff reads none of it. Not a large write (Postgres memory 0.15
  GB, no restart).

## 2026-12-07 — EXEC-LEADERBOARD option B: a partial index of Feature 05's non-regular rows (migration 20261207_001), applied on dev

- **The user's words (2026-12-07):** "B, jalankan sesuai langkah yang kamu sebutc" (option B of three: A the file only,
  B a partial index on Feature 05, C a new Feature table; EXEC.md EXEC-LEADERBOARD "Sumber data Nego/Cash").
- **Why (read-only, dev, 2026-12-07):** Feature 05 46.5 M rows, 9.9 GB; on 2026-11-09 Regular 21,351, Nego 255, Tunai 6
  rows (about 1.2 % non-regular). Its indexes were the key (ticker, trade_date, broker, investor_type, market_board) and
  (trade_date) only, so the non-regular rows of 20 dates were read by walking every row of those dates: `EXPLAIN
  (ANALYZE, BUFFERS)` of the publisher's `NONREG_SQL`, 20 broker dates 2026-10-13..2026-11-09: Index Scan on the
  trade_date index, 5,557 rows kept, Rows Removed by Filter 467,309, 15,642 buffers, 68.1 ms; a year about 6.7 M rows.
- **`20261207_001_feature_05_nonregular_index.sql`** (sha256 `95aaf636…`): APPLY with
  `scripts/onboarding/migration_job.py` on orc-test-runner, job `6e2d6d56` (`DATABASE_URL` set for the run and removed,
  `VAR_REMOVED`): `CREATE INDEX CONCURRENTLY "Feature_05_Foreign_Domestic_Broker_Detail_nonregular_idx"` on
  (trade_date, ticker) INCLUDE (broker, investor_type, market_board, buy_value, sell_value, buy_lots, sell_lots, buy_freq,
  sell_freq) WHERE market_board <> 'Regular'.
- **Read back (same job):** `indisvalid` and `indisready` true, 71 MB. Plans after (same statements):
  - 20 dates: Index Only Scan on the new index, 5,556 rows, 2,958 buffers, 18.5 ms (Heap Fetches 5,557: the newest
    pages not yet all-visible);
  - 60 dates (2026-08-14..2026-11-09): 16,336 rows, 7,349 buffers, 24.6 ms;
  - 2025-08-01..2026-11-09 (count and sum of the non-regular rows): Parallel Index Only Scan, 9,572 buffers, 21.2 ms.
- **AI reader:** the probe as `market_ai_sql_reader` on the base table was refused (permission denied), as intended: the AI
  reads Feature 05 through its views. No catalog row changes (an index is physical; `Table_Catalog` and `Column_Catalog`
  unaffected). A Regular read is unchanged: the index predicate excludes it.
- **Postgres restart** (the build read the whole table): by the job's `large_write`, deployment `387a3c04` at 07:37 UTC
  from 2.00 GB, 11 s; the beta's and the live site's `/ready` 200.
- **Reader:** the publisher's Leaderboard module reads every nonreg date again through this index (`85caaa23`, no carry of
  rows in its own file).

## 2026-12-06 — EXEC-BROKER-PNL: the 1-rupiah up rule (migration 20261206_051) and the broker-pnl-worker's service account (migration 20261206_100), applied on dev

- **`20261206_051_feature_09_up_rule.sql`** (UD131, ERRORS M593; sha256 `02c607a7…`): DRYRUN `19c16a1e`, APPLY
  `0fe63d1c`. Read back: `feature_09_stock_figures` counts `g.v >= 1` and no longer `g.v > 0`; Feature_Catalog and
  Column_Catalog `up_share` read "count(daily group net >= 1 rupiah) / sessions"; the function's md5 `184a66d9…` equals
  `BROKER_PNL_FORMULAS.md`'s explained-for. The stored figures were rewritten by the publisher's refresh of 06:54 UTC
  (`broker_pnl built=true`, 5 periods, 43,401 to 67,880 broker-sides); BBCA 3M all/all up share 0.667 unchanged.
- **`20261206_100_terminal_broker_pnl_worker_account.sql`** (UD132; sha256 `9ac5c706…`): DRYRUN `d27f6f0c`, APPLY
  `32bd8baa`. Read back: `broker-pnl-worker@terminal.local`, kind service, active, expires 2100-01-01; the three service
  accounts listed.
- **Broker day files:** the publisher's `broker-days` run read Feature 05 for 440 dates (about 10.8 M rows); no table
  written. Postgres restarted afterwards (RAILWAY_CHANGELOG 2026-12-06).
- `APPLIED.sha256` holds both lines.

## 2026-12-05 — EXEC-BROKER-PNL BP-SVC: the broker-pnl-worker's figures checked against PostgreSQL on dev (read-only, jobs 2c0e47e1 and e404d718)

- **What:** `verification/broker_pnl/worker_check` (CONTRACT.md section 5.3). In one READ ONLY transaction per job, the job
  read the inputs the worker reads from the published files (Regular-board Feature 05 rows since 2025-01-02, the final
  closes, the basis factors) and the answers of `feature_09_*` for six aggregate filters
  (`verification/broker_pnl/worker_check/params.json`) and two Custom ranges (2026-08-11..2026-11-09 and the old
  2025-03-03..2025-03-14). It then ran the worker's own code over the same inputs and compared every value.
- **`2c0e47e1`:** 13 of 1,976,577 values differed. 4 (WMPP) were the job's own error: closes read only from 2024-10-01,
  so an older seed close was missing. The job was fixed.
- **`e404d718`:** 9 of 1,976,577 values differ, all `up_share` of YTD with no filter (BUVA, COCO, DUTI, JRPT, KREN, MEJA,
  PADI, SINI, SMMA).
  - Every per-side day value of the 10 debug stocks equals `Feature_09_Broker_Position` (63,329 values).
  - The difference is the sign of a float sum whose true value is 0 rupiah, on sessions where every trade was at one
    price (ERRORS M593; the rule is the user's decision, EXEC.md UD131).
- **Times (the worker's code on dev rows):** aggregates 9–93 ms against SQL 0.27–3.5 s; Custom 3M (54,349 sides, 25.9 MB)
  0.59 s against 13.6 s; the old 10-session range 0.18 s against 5.5 s; the 204 days in memory 88 MB.
- **Nothing written.** Each job read about 5.2 M Feature 05 rows; Postgres restarted at 21:04 UTC (RAILWAY_CHANGELOG).

## 2026-12-05 — EXEC-BROKER-PNL P7: the Broker P&L capabilities (edge_bff, migration 20261206_050; applied on dev 2026-12-05)

- **The user's words (2026-12-05):** "setuju UD126, go P0 sampai P6"; for P7 "C, setuju P7 dulu, periode lama boleh tunggu
  lebih lama".
- **`20261206_050_edge_bff_broker_pnl_capability.sql`** (sha256 `0f5d5d4a…`): three capabilities, no plan row:
  - `broker_pnl.view` (flag): opens the tab;
  - `broker_pnl.criterion` (items: the Accumulation criteria, release kind `broker_pnl_criterion`);
  - `broker_pnl_lab.custom` (flag, beta only).

  Expand-only: the live site's edge-bff reads none of it.
- **DRYRUN (job `ffbffdd0`) and APPLY (job `880dfd48`), orc-test-runner, `scripts/onboarding/migration_job.py`:** read
  back the three rows (kinds flag, items and flag, no data scope); no plan row holds a `broker_pnl` capability; 55
  capabilities in all. `VAR_REMOVED` both runs. The first APPLY starts stopped before anything ran (`DEPLOYMENT_LIST_FAILED`,
  then `SET_FAILED`: Railway's API answering intermittently).

## 2026-12-05 — EXEC-BROKER-PNL: the page's walk checked against the stored Feature_09 rows on dev (read-only, job e80d0618)

- **What:** `verification/broker_pnl/walk_check` (CONTRACT.md section 4). In one READ ONLY transaction, the job read:
  - the final daily prices and the Regular-board Feature 05 rows since 2025-01-02 of BBCA, GOTO, TLKM, ANTM and BRMS (the
    same table the Terminal's broker files come from);
  - their `Feature_09_Broker_Position` rows and `Feature_09_Broker_Stock` rows (investor all, show all) of as_of
    2026-11-09 for 20D, 3M and YTD.

  It then ran the page's own model (`apps/edge-bff/broker_pnl/src/model.ts`, bundled for node) over the same inputs.
- **Result:** VERDICT EQUAL.
  - The same broker-sides on both sides: for example BBCA 131 / 134 / 146, GOTO 127 / 132 / 140.
  - Every field of every side is equal to the bit: lots, average cost, values, realized, the four behaviour buckets, net,
    unrealized, status and behaviour.
  - The per-stock figures are equal; only Corr. differs, by at most 6.9e-14 relative (summation order).
- **Nothing written;** POSTGRES_MEMORY_CHECK refused a restart (0.55 GB).

## 2026-12-05 — EXEC-BROKER-PNL P1: Feature_09 broker positions, the walk and the refresh (migration 20261206_001; applied on dev 2026-12-05 16:18 UTC, first refresh 16:21-16:23 UTC)

- **The user's go (2026-12-05):** "setuju UD126, go P0 sampai P6" (EXEC.md EXEC-BROKER-PNL; decisions UD116-UD126;
  build contract `verification/broker_pnl/CONTRACT.md` sections 2-5, updated with what was built and aligned with the
  page's shapes, section 5.1).
- **`20261206_001_feature_09_broker_position.sql`** (sha256 `4054a5f8…`): four Feature tables (expand-only; nothing the
  live site's code reads changes):
  `Feature_09_Broker_Basis` (the publisher's broker basis decisions, replaced by each refresh),
  `Feature_09_Broker_Position` (per broker-side and preset period 20D/1M/3M/6M/YTD: the walk from 0 lots on the period's
  first session, Regular board, common stocks, lots and prices on the published prices' basis; sparse daily net value),
  `Feature_09_Broker_Series` (per stock and period: last close, price change, traded value, daily return and traded
  value), `Feature_09_Broker_Stock` (per stock, period, investor all/D/F and show all/uw/pf: the page's figures);
  functions `feature_09_universe`, `feature_09_sessions`, the ordered aggregate `feature_09_walk` (step
  `feature_09_walk_step`), `feature_09_product`, `feature_09_positions` (the one implementation of the walk),
  `feature_09_stock_days` (with the close before the range and the closes per session), `feature_09_stock_figures`
  (the one implementation of the per-stock figures), `feature_09_aggregate` (terminal-api's broker pick and behaviour)
  and `refresh_feature_09(date, jsonb)` (SECURITY DEFINER; EXECUTE only to the new NOLOGIN role `broker_pnl_refresher`,
  granted to `terminal_publisher_login`); Table_Catalog (4, category Feature, VERIFIED), Column_Catalog and
  Feature_Catalog v1 for all 73 columns (CALCULATION_VERIFIED); SELECT and EXECUTE (but the refresh) to
  `terminal_market_reader` and `pgweb_reader`; nothing to PUBLIC or the AI roles. Not exposed to the AI.
- **Rehearsal (local PostgreSQL 16, `verification/broker_pnl/db/REHEARSAL.md`, VERDICT PASS, 33 checks):**
  hand-computed broker-sides (two buys at two prices, a sell beyond the lots held, a full sell-out, a basis factor 2), the
  prototype's own `compute()` in Chromium on the same synthetic rows (920 broker-sides equal to the bit, 445 per-stock
  rows over 76 period x filter combinations within 1e-9), the publisher module and terminal-api's queries as their
  logins, the page's answer shapes.
- **Dev jobs (orc-test-runner, `scripts/onboarding/run_job.sh`; params and job scripts in
  `verification/broker_pnl/db/jobs/`, plans in `verification/broker_pnl/db/explain/`):**
  - `8041ee6b` read-only probe: 862 common stocks (`Security Type` stock; 21 without a sector, kept as "Other"), 440
    broker dates 2025-01-02 .. 2026-11-09 equal to the IHSG calendar, every stock traded on 2026-11-09 has a close,
    owner `postgres`, the roles present, 67 price actions since 2025 (13 splits, 17 bonus shares, 37 rights issues).
  - `7d9c369f` DRYRUN (sha256 `946c687f…`, the first draft; rolled back): objects and catalog rows; BBCA 3M (2026-08-11
    .. 2026-11-09) 134 broker-sides, 40 underwater, 84 in profit; the reader walks BBCA and is refused the refresh.
  - `a9575c67` DRYRUN with the refresh (sha256 `06f87a60…`; rolled back): the refresh 112.3 s (20D 4.5 s, 1M 5.1 s,
    3M 16.6 s, 6M 29.7 s, YTD 56.4 s; 43,401 / 43,860 / 54,349 / 60,187 / 67,880 broker-sides; Position 181 MB, Stock
    11 MB, Series 6 MB); but feature_09_aggregate 88 s for a pick of 3 brokers (3M) and 654 s for one behaviour (YTD):
    the tables had no statistics inside the transaction, every step was estimated at one row and the Corr. step ran per
    stock. Fixed (`feature_09_stock_figures` PL/pgSQL, materialized steps, no nested loops but LATERAL, no JIT; ANALYZE
    inside the refresh).
  - `855c1cf2` DRYRUN with the refresh (sha256 `1b0bdd08…`; rolled back): the refresh 117.8 s; the aggregate 0.65 s
    (pick of 3, 3M) and 3.8 s (dipadd, YTD), its statement sorting 31 M rows (Corr.'s merge join rescanned per stock).
    Fixed: Corr.'s sums as two aggregates joined once.
  - `68412274` DRYRUN with the refresh of the final file (sha256 `4054a5f8…`; rolled back): the refresh 85.1 s; the
    aggregate 0.44 s (pick of 3, 3M) and 1.20 s (dipadd, YTD).
  - `a9fb7d13` **APPLY** (16:18 UTC; two earlier starts stopped at the runner guard, `DEPLOYMENT_LIST_FAILED`, before
    anything ran): objects, 4 / 73 / 73 catalog rows, grants (the publisher login may refresh, the reader may not;
    terminal_api_login reads the tables and runs the aggregate; `market_ai_sql_reader` neither), 440 sessions, the preset
    starts 20D 2026-10-13, 1M 2026-10-12, 3M 2026-08-11, 6M 2026-05-06, YTD 2026-01-02; BBCA 3M walked: 134 broker-sides
    (124 holding, 40 underwater, 84 in profit, 10 flat), net +Rp 19.08 B, unrealized −Rp 174.3 B, realized −Rp 966.5 B,
    close Rp 5,325, the largest side YU-F 6,047,765 lots at Rp 5,747.20 (underwater −Rp 255.3 B); the reader is refused
    the refresh.
  - `dedea76b` **the first refresh** `refresh_feature_09('2026-11-09', '[]')` (one start stopped at `SET_FAILED` before
    anything ran): 88.4 s (20D 4.5 s, 1M 4.3 s, 3M 12.9 s, 6M 24.7 s, YTD 41.4 s); broker-sides 43,401 / 43,860 /
    54,349 / 60,187 / 67,880 (holding 31,180 / 31,540 / 39,259 / 43,170 / 48,064), stocks 844 / 844 / 849 / 853 / 856,
    Stock rows 7,554 / 7,557 / 7,629 / 7,671 / 7,698; Position 181 MB (269,677 rows), Series 6.3 MB (4,246), Stock 11 MB
    (38,109), Basis empty (the publisher passes its decisions on its first run with the family). BBCA 3M stored equals
    feature_09_positions over the same range (134 sides, the sums of lots, realized, unrealized and net value equal);
    BBCA 3M all/all: 40 underwater, 84 in profit, underwater loss −Rp 341.6 B, net +Rp 19.1 B, up share 0.667, Corr.
    0.108, price −16.47%; the 3M stocks with the largest underwater loss: EMAS (−Rp 933.5 B, depth −33.0%), ISAT, BRMS,
    PTRO, CUAN. feature_09_aggregate as terminal_market_reader: a pick of 3 brokers over 3M 0.50 s cold, 0.44 s warm;
    dipadd over YTD 4.76 s cold, 1.35 s warm (terminal-api's aggregate timeout set to 15 s). terminal-api's Custom
    statements at the default work_mem: 3M 28.6 s, YTD 97.7 s, the whole range cancelled at 180 s.
    `scripts/audit_feature_catalog_semantics.py` exit 0 (the four tables 7 / 25 / 11 / 30 definitions for as many
    columns).
  - `f0630e2c` terminal-api's Custom statements with work_mem 64 MB (as its Custom transaction now sets): 3M (63
    sessions) 1.7 s + 9.3 s, 27 MB of JSON; YTD (204) 5.9 s + 30.5 s, 76 MB; 2025-01-02 .. 2026-11-09 (440) 19.8 s +
    128.7 s, 158 MB: terminal-api refuses a Custom range of more than 250 sessions before the walk (400
    `custom_range_too_long`) and an answer past 120 MB. The aggregate (dipadd, YTD) 1.74 s.
  - Postgres memory: `POSTGRES_MEMORY_CHECK` READY after each job (1.11, 1.04, 1.86, 1.58 GB);
    `scripts/restart_postgres.py --apply` at 16:36:18 UTC (deployment `387a3c04`, 11 s, the beta's and the live site's
    `/ready` 200).

## 2026-12-05 — Corporate Actions for the paid plan (edge_bff, migration 20261205_050; applied on dev 2026-12-05)

- **The user's words (2026-12-05, the live promotion, UD115 and UD106):** "1. A — Promosikan semua 181 commit: Sector
  Analysis dan CORPORTE ACTIONS terbuka untuk berbayar".
- **`20261205_050_edge_bff_corp_actions_paid.sql`** (sha256 `6dfad0ab…`): one plan row, `paid` holds `corp_actions.view`
  (as `sector.view`, 20261126_050). The free and the guest plan hold nothing of the tab (it has no example mode): they see
  it locked. Expand-only; the live site's older edge-bff reads none of it, and its commit `53b4fafb` does not list the tab.
- **DRYRUN (job `f494748d`) and APPLY (job `7a9fc487`), orc-test-runner, `scripts/onboarding/migration_job.py`:** read back
  `paid corp_actions.view true`, no other plan row; the Sector rows unchanged (`free`/`guest` `sector.example`, `paid`
  `sector.view`). `VAR_REMOVED` both runs. The beta (`EDGE_MULTIUSER` off) sees no change.

## 2026-11-30 — EXEC-CORP-ACTION F6: placeholder dates removed, the payout statuses `upcoming`/`no_price`/`no_date` (migration 20261130_003; applied on dev 2026-11-30 13:2x UTC)

- **The user's order (2026-11-30, UD100):** "jalankan pengecekan 4 agents sonnet 5.5 high, visual, data integrity dll
  Benarkan temuannya apabila ada temuan" (findings ca-check1 I-3, D-1, D-7; ERRORS M586).
- **`20261130_003_corporate_action_dates_and_statuses.sql`** (sha256 `7881b977…`): (1) the term dates of
  `stockbit_corporate_action` (cum, ex, record, pay, start, end) before the IDX's reopening (1977-08-10) or after 2100
  set to NULL: 30 source rows, 37 date cells (Stockbit's placeholders 0001-01-01, 1970-01-01, 1116-12-07); the loader
  applies the same bound from now on (`stockbit_events.term_date`); `idx_event_annotation` rebuilt
  (`refresh_idx_event_annotation()`, 19,382 corporate actions, every `first_seen_at` kept; 104,998 insider rows);
  (2) `corporate_action_payout()` body replaced (same signature, grants kept): `upcoming` = the reference day is after
  the market's last session (the newest last close of any stock in the call), a reference day the stock's own prices
  do not reach is `no_price` (PLIN, SUPR, IBST, EDGE: 13 events were `upcoming`), no reference day at the source is
  `no_date`; Column_Catalog `null_rule` of the 12 date columns of both tables; Table_Catalog source paths.
- **DRYRUN (job `03bd03df`) and APPLY (job `3a75d2b2`), orc-test-runner, `scripts/onboarding/migration_job.py`:**
  placeholders left 0; 19,382 corporate actions with `first_seen_at`; EXECUTE kept for `terminal_market_reader` and
  `pgweb_reader`; statuses DIVIDEND ok 3,008 (unchanged), TENDER_OFFER `upcoming` 1 (TGUK, its offer ends 2026-12-08).
  The page file built from dev before and after (read-only, pgweb): 37 date cells now empty, 13 statuses
  `upcoming` → `no_price`, no figure changed (19,304 rows). `scripts/corp_action_formulas_doc.py --check`: OK.
- **Expand only:** the live site's publisher (older code) reads the same function and gets the new statuses (strings it
  passes through); no column changed.

## 2026-11-30 — EXEC-CORP-ACTION F4: the Corporate Actions tab's capability (edge_bff, migration 20261130_050; applied on dev 2026-11-30)

- **The user's go (2026-11-30, UD94 "Go."; UD97 "B": "admin saja dulu sampai tampilannya benar").**
- **`20261130_050_edge_bff_corp_actions_capability.sql`** (sha256 `0d0f28bb…`): the flag `corp_actions.view`
  ("Opens the real Corporate Actions tab.", display name "Corporate Actions"), no data scope, **no plan row**: the admin
  through '*' only. Expand-only; the live site's older edge-bff reads none of it.
- **DRYRUN (job `62030d17`) and APPLY (job `bef8c7cd`), orc-test-runner, `scripts/onboarding/migration_job.py`:** the
  capability read back (flag, no data scope); 0 plan rows. The id is `corp_actions` (the catalog refuses a hyphen:
  `capability_key ~ '^[a-z*][a-z0-9_.*]{0,63}$'`).

## 2026-11-30 — EXEC-CORP-ACTION F1: typed terms of idx_event_annotation and the payout functions (migrations 20261130_001, 20261130_002; applied on dev 2026-11-30 ~10:35 UTC)

- **The user's go (2026-11-30, UD94):** "Go." (F1 on the dev database after its DRYRUN); UD88 "1A" (typed columns
  through the terms map), UD98 "A" (the AI reads the new columns now), the formula in Postgres ("B").
- **`20261130_001_event_annotation_more_terms.sql`** (sha256 `187fb96e…`; full in `APPLIED.sha256`): seven new
  nullable columns of `idx_event_annotation`: `event_time` (RUPS `rups_time`, public expose `puexp_time`, HH:MM),
  `venue` (`rups_venue`, `puexp_venue`), `exercise_start`, `exercise_end` (warrant `wrant_exc_from/end`), `offer_pct`,
  `offer_shares` (tender `tender_percentage`, `tender_shares`) through eight new rows of `idx_event_annotation_terms_map`
  (its CHECK widened), and `first_seen_at` (`stockbit_corporate_action.first_seen_at`); `refresh_idx_event_annotation()`
  casts by kind (a date only when valid, a number only when plain); the table rebuilt once (124,380 rows, 15.1 s);
  Table/Column catalog, AI_column_catalog (7 rows, visible) and the AI table description. Not available at the source,
  so no column: RUPS annual/extraordinary (`rups_iqp_type`) and agenda, dividend fiscal year (always blank, F0).
- **`20261130_002_corporate_action_payout.sql`** (sha256 `0715ccbf…`): `corporate_action_on_price_grid(numeric)`,
  `corporate_action_price_basis()`, `corporate_action_payout()` (ERRORS M583: the price traded on an action's day from
  the split-adjusted history; EXECUTE for `terminal_market_reader`, `pgweb_reader` and the owner, not PUBLIC);
  `Table_Catalog.related_functions` of `idx_event_annotation` and `Price_Stock_Indonesia_IDX`.
- **Rehearsal and read-back (orc-test-runner, `verification` job in the session scratchpad, three DRYRUNs then APPLY
  job `900efdd5`):** the new columns filled where the source has them (RUPS 6,876 time / 6,873 venue; public expose
  4,040 / 4,040; warrant 2,242 exercise dates; tender 191 / 191; every time HH:MM); basis decisions 234 carried, 90 not
  carried, 29 unverified, 275 without prices (before 2018); cash dividends of stocks since 2018: 3,008 ok, 39 uncertain
  basis, 10 off the grid, 30 without a near close, 4 upcoming, 1 without amount; the independent recomputation in Python
  (its own code) equal on all 5,516 dividends and tender offers (0 differences); `corporate_action_payout()` 2.2-7.4 s,
  69,616 shared blocks read in the measured plan (the first version read 298,891: per-action scans of the event table,
  whose insider rows share the ticker index, removed). Tests: `apps/terminal-publisher/tests/test_corp_actions_sql.py`
  (12 cases on a throwaway Postgres, the migration's own function text; CI's publisher job got a Postgres service).
- **Also:** `APPLIED.sha256` gains the two Sector Analysis migrations applied 2026-11-26/27 (`20261126_001`, `20261126_050`;
  their files equal the applied hashes recorded above) that were not listed.
- **Postgres memory:** 1.96 GB after the rehearsals; the restart check refused for crons due (idx-intraday, ai-data-coverage,
  fixed-income at 11:00 UTC); the scheduled 13:45 UTC run (now on the fixed script, ERRORS M584) restarts it at or above
  0.8 GB.

## 2026-11-26 — EXEC-SECTOR-ANALYSIS S1: Feature_08_Group_Daily, feature_08_weight, refresh_feature_08_day (migration 20261126_001; applied on dev 2026-11-26 19:3x UTC and filled from 2021-01-25)

- **Applied on dev (2026-11-26, the user's go "1A 2A 3 go" for S1 on the dev database):**
  - DRYRUN (orc-test-runner, `scripts/onboarding/migration_job.py`): sha256
    `ec5288b6507621d2a73657313f3ed9dae31afdc543e3cf321d71eb3eaca5b462`, body OK; inside the rolled-back transaction the
    refresh of 2026-11-25 and 2026-11-26 took 115 and 59 ms, 70 rows each; MARKET 2026-11-25: 837 members, EMA50 133 of
    837, EMA200 132 of 829 (the Overview's figures); catalog 1 table, 18 columns, 18 Feature rows; `terminal_market_reader`
    reads the table and `feature_08_weight` (883 weights, `adv20_value`) and is refused the refresh; `pgweb_reader` reads.
  - APPLY: the same sha256; the objects exist, the catalog rows read back (1/18/18), the grants as in the dry run; the
    table empty until the fill.
  - Fill (`verification/sector_analysis/db/backfill/`, DRYRUN then APPLY): 1,407 market dates from 2021-01-25 to
    2026-11-26, 98,490 rows (70 groups each), 159 s; the independent validator on 8 dates (2021-01-25, 2021-01-26,
    2022-03-09, 2023-06-14, 2023-12-08, 2024-10-01, 2025-03-03, 2026-11-26): 0 differences; MARKET breadth equal to the
    Overview's BREADTH_SQL on 14 dates; no negative level; 2,014 NULL levels, all of small industries on dates where no
    member had both closes (Consumer Electronics 854 before 2024-08-07, Sports Equipment & Hobbies Goods 284, Gas
    Utilities 257, Alternative Energy Equipment 243, ...), the level carried as the contract says.
  - Postgres restarted after the fill by `run_job.sh` (`large_write`): 1.53 GB before, deployment `387a3c04`, start
    19:41:58 UTC, 11 s, both sites `/ready` 200.
  - Not yet: feature-04-worker's daily refresh (its deploy) and the publisher's `sector` family (its deploy), each with
    the user's confirmation.

- **Why:** the Sector Analysis page (UD66 A-J, UD67 "1A 2A 3 go", 2026-11-26; `verification/sector_analysis/CONTRACT.md`
  section 2) needs per-sector breadth history and industry indexes that cannot be computed in the browser (Feature 04 is
  2.5 GB and EMA200 needs its warm-up).
- **Migration:** `20261126_001_feature_08_group_daily.sql`, sha256 `ec5288b6…` at the commit that adds this
  entry (`sha256sum` it again before applying):
  - table `Feature_08_Group_Daily` (`date`, `group_kind` MARKET/SECTOR/INDUSTRY, `group_name`; `sector`, `members`,
    `n_ema50`, `above_ema50`, `n_ema200`, `above_ema200`, `adv_1d`, `unch_1d`, `dec_1d`, `weight_basis`, `weight_sum`,
    `ret_1d_w`, `index_level`, `calculation_version`, `calculated_at`); primary key only (every reader filters by date);
    about 98,500 rows (70 groups x 1,407 dates), about 20 MB with its key;
  - `public.feature_08_weight(date) -> (ticker, weight, weight_basis)`: the one pluggable weight basis, today
    `overview_stock_size` (`adv20_value`);
  - `public.refresh_feature_08_day(date) -> integer`: one market date, idempotent upsert, rows of a group outside the
    current classification deleted for that date, chain-linked level (first date 100), refused off the calendar or after
    a missing date; MARKET breadth equals the Overview's `BREADTH_SQL`;
  - Table_Catalog (Feature, VERIFIED, `related_functions` both functions), Column_Catalog 18 rows, Feature_Catalog 18 v1
    rows (CALCULATION_VERIFIED on the evidence below); SELECT to `terminal_market_reader` and `pgweb_reader`, EXECUTE of
    `feature_08_weight` to both, EXECUTE of the refresh revoked from PUBLIC and granted to the applying role (the owner of
    Feature 04, the role feature-04-worker connects as).
- **Source:** `Price_Stock_Indonesia_IDX` (final daily closes and volumes), `Feature_04_Technical_Indicator` (Daily,
  equity: close, ema_50, ema_200), `IDX_Stock_Universe` (current Sector and Industry), `Feature_Index_Entity` (MARKET and
  SECTOR entities). Membership is current-state (point_in_time_status PARTIAL).
- **Verified (no dev write):** local PostgreSQL 16 rehearsal, 39 checks PASS (`verification/sector_analysis/db/REHEARSAL.md`);
  on dev read-only the refresh's SELECT equals an independent recount from raw rows on 7 dates from 2021-01-26 to
  2026-11-25, 70 groups each, 0 differences (`crosscheck_dev_20261126.txt`); EXPLAIN (ANALYZE, BUFFERS) 37-66 ms warm,
  0.3-1.3 s cold per date (`EXPLAIN.md`).
- **Not yet done (with the user's go):** DRYRUN and APPLY of the migration (`scripts/onboarding/migration_job.py`), then
  `APPLIED.sha256`, `scripts/audit_feature_catalog_semantics.py`, the backfill job
  (`verification/sector_analysis/db/backfill/`, `large_write`, Postgres restart after), `scripts/sector_formulas_doc.py
  --check` in the daily workflow, and `DATABASE_SCHEMA.md` by the scheduled schema refresh (a large read, ERRORS M350).

## 2026-11-26 — EXEC-SECTOR-ANALYSIS S3: the Sector Analysis tab's two capabilities (edge_bff, migration 20261126_050; applied on dev 2026-11-27 01:40 UTC; data)

- **Applied on dev (2026-11-27, the user's "Gas." for the beta deploy):** DRYRUN then APPLY on orc-test-runner, sha256
  `0903e41dee2a2b95e1a29873e544ae5fe2873bd70c559d35011a4321dd572d21`; read back: capabilities `sector.example` and
  `sector.view`; plan rows free and guest `sector.example`, paid `sector.view` (the same three as `overview.*`).

- **Why:** the user's go of 2026-11-26 ("1A 2A 3 go") for the page of decisions UD66 A-J; decision F (the tab released
  on `main`) and decision J ("Untuk free dan guest ... efeknya akan sama seperti overview, tapi dia bisa cross tab").
- **Migration:** `20261126_050_edge_bff_sector_capabilities.sql`, sha256 `0903e41d…dd572d21`: the flags `sector.view`
  ("Sector Analysis") and `sector.example` ("Sector Analysis example"), no data scope (as `overview.view`); the paid plan
  holds `sector.view`, the free and the guest plan `sector.example`, the admin both through `*`. Expand-only: two
  capabilities and three plan rows; an older edge-bff reads none of them, and a site whose release file does not list
  the tab `sector` refuses both keys to everyone (`principal.beta_only`, `tests/test_sector.py`). No grant changes.
  Rehearsed on a disposable local PostgreSQL 16 through the edge-bff suite (`tests/conftest.py` applies it after
  `20261123_001`); its preflight refuses a second run, its verify block checks the rows above.
- **Not applied:** dev is applied with the beta deploy of EXEC-SECTOR-ANALYSIS (S5), with the user's confirmation; then
  its line goes into `APPLIED.sha256` and this entry records the jobs and the read-back. Not a large update.

## 2026-11-26 — EXEC-PRICE-DISTORTION F4: both hiding chips switched off once in every saved screen (edge_bff, migration 20261125_001; APPLIED on dev 2026-11-25 21:57 UTC; data)

- **Why:** UD46, the user 2026-11-24: "B", "masukan exec ya"; the concept "value harus tetap ditampilkan as is dengan
  badge" (ERRORS M561): a saved screen held the chips `traded_on_eval_date` and `exclude_price_breaks` as explicit true
  values and would keep hiding the stocks the release shows with a badge. The user's go for the release, 2026-11-25:
  "you have my approval to deploy", the order "A, ya" (the migration after the round-2 fixes).
- **Migration:** `20261125_001_edge_bff_screener_chips_off.sql`, sha256 `728c4083…7a34b7f`: a backup table
  `edge_bff.screener_items_chips_backup_20261125` (the universe of each screen it changes, owner only, nothing for
  PUBLIC), each true chip set to false (a screen that would pass 65536 bytes has its true chips removed instead), the
  revision raised by one, `updated_at` and `definition_hash` kept; a check that no screen still hides and every changed
  row differs only in the two chips; a second run refuses. The rollback (by hand, with the user's go) is at the file's end.
  Re-check round 2 (`agents_20261126-publisher`) rehearsed it on a scratch PostgreSQL 16: scalar universes (40,000 rows,
  0.48 s), screens of 65534 to 65536 bytes, absent and false chips, the rollback.
- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh`, `DATABASE_URL` set and removed for each run, `VAR_REMOVED`):**
  DRYRUN (21:19 UTC, the body inside one rolled-back transaction, OK) and APPLY (21:57 UTC, committed, `JOB_DONE
  MIGRATION APPLY`, `JOB_EXIT 0`); logs `verification/screener/jobs/migration20261125_001_{dryrun,apply}.log`. Read back
  after the commit: 1 saved screen in all, 1 backed up (1 owner) and changed (revision + 1), both its chips `false`, 0
  screens still hiding, the backup table with no grantee but its owner, the largest screen 773 bytes. M340 before each:
  0 EDGE jobs, 0 orc turns, 0 statements. Not a large update (Postgres memory 0.49 GB).
- **Live:** the live site's code (`ec739a06`) reads a false chip as off; `live` moves to the beta's commit in the same
  release (step 9).

## 2026-11-23 — Step 7, the payment shell: payment orders and their events (edge_bff, migration 20261123_001; APPLIED on dev 2026-11-23 05:32 UTC)

- **Why:** EXEC.md EXEC-MU-ACCOUNTS option A item 6; the user, 2026-11-22: "langkah 7 berkaitan dengan pembuatan
  kerangka pembayaran, harap disiapkan saja infrastrukturnya. Untuk tesnya nanti kita buat fase tersendiri karena akun
  Mitrans belum siap" (CONTRACT.md 11).
- **Migration:** `20261123_001_edge_bff_payments.sql`, sha256 `3cbf7677…e7db7a1f`:
  `edge_bff.payment_orders` (one row per payment attempt: the opaque order number, the account, the plan, the period,
  the amount in whole rupiah, `IDR`, the provider, the status, the expiry, the last event's time, why it is held for the
  admin) and `edge_bff.payment_events` (every verified notification once, unique per provider and event key, with its
  outcome); `subscriptions.provider` also allows `midtrans` (its unnamed CHECK replaced by `subscriptions_provider`).
  `edge_bff_runtime`: SELECT, INSERT, UPDATE on the orders, SELECT, INSERT on the events (no DELETE on either, no
  UPDATE on events); nothing for PUBLIC. Expand-only: new tables and a wider CHECK; the live site's code (`4b35b5ed`)
  reads neither table and writes only `manual` and `test`. Refuses a second run.
- **Not applied:** it goes to Railway's database with the step-7 deploy, which needs the user's confirmation (AGENTS.md
  "Deploys"); `APPLIED.sha256` gets its line then. Checked on a scratch database after every edge_bff migration the
  tests apply: it applies, the CHECK reads `manual, test, midtrans`, a second run is refused; the edge-bff tests apply
  it (`tests/conftest.py`).
- **No data:** the tables stay empty until a provider is switched on (`EDGE_PAYMENTS_PROVIDER`; `midtrans` refused until
  its phase).
- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh`, `DATABASE_URL` set and removed for each run, `VAR_REMOVED`;
  the user's go 2026-11-23, "Yang pertama saya izinkan" and "Oke, mulai."):** DRYRUN (04:37 UTC, the body inside one
  rolled-back transaction, OK), APPLY (05:32 UTC, committed, `JOB_DONE MIGRATION APPLY`, `JOB_EXIT 0`). Read back: the
  two tables with their columns; `subscriptions_provider` CHECK `manual, test, midtrans`; `edge_bff_runtime` holds
  SELECT, INSERT, UPDATE on `payment_orders` and SELECT, INSERT on `payment_events`, USAGE on its sequence; PUBLIC none;
  0 orders, 0 events; the one active subscription (manual) unchanged. M340 before each: 0 EDGE jobs, 0 orc turns, 0
  statements. Both sites `/ready` 200 after it. Not a large update; Postgres memory 0.10 GB.

## 2026-11-22 — Phase 4, the contact-support panel: the support tickets and their images (edge_bff, migration 20261122_001)

- **Why:** the user's answers and go of 2026-11-22 (EXEC.md EXEC-MU-ACCOUNTS: "yes, hanya yang login.. ... lampiran
  hanya 2A go"; "2B" for the images' 90 days), applied with the beta's deploy of Phase 4.
- **Migration:** `20261122_001_edge_bff_support.sql`, sha256 `381b9669…b0917589a`: `edge_bff.support_tickets` and
  `edge_bff.support_attachments` (images in the database, PNG, JPEG or WebP by their first bytes, at most 3 of 5 MB per
  ticket), the capability `support.send` (flag) held by the free and paid plans, not by the guest plan.
  `edge_bff_runtime`: SELECT, INSERT, UPDATE, DELETE on the tickets, SELECT, INSERT, DELETE on the images (no UPDATE);
  nothing for PUBLIC. Expand-only: new tables and new rows; the live site's code (`4b35b5ed`) reads neither, and both
  sites answered `/ready` 200 after the apply.
- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh`, `DATABASE_URL` set and removed for each run, `VAR_REMOVED`):**
  DRYRUN `14c7c244` (the body inside one rolled-back transaction, OK), APPLY `979217b0` (SUCCESS, 11:58 UTC). Read back:
  `support.send` `free=true,paid=true`, the guest plan without it; the grants as above, PUBLIC none; the runtime role's
  UPDATE on images false (the probe now reads the privilege, the Phase 4 checker's deploy-1); 0 tickets, 0 images.
  M340 before each: 0 EDGE jobs, 0 orc turns, 0 statements. Not a large update (a few rows); Postgres memory 1.97 GB at
  the end, left to the scheduled restart.
- **`APPLIED.sha256`:** this file's line, and the line of `20261121_002_edge_bff_guest_examples.sql`, applied on
  2026-11-21 (the promotion, sha256 `b58e304b…a69ac790d1cba84d`, recorded below) but missing from the list until now.

## 2026-11-21 — 3e, the example mode: the example files' table, and the Radar's example of 30 October 2026 (edge_bff, migration 20261121_001; data)

- **Why:** the user's go of 2026-11-21 for the example mode (EXEC.md option A: "No 6 langsung jalankan saja nanti
  setelah pengecekan nomor 5"; the example mode as the user set it the same day; ERRORS M527).
- **Migration:** `20261121_001_edge_bff_example_files.sql`, sha256 `b31566e0…a3fbdce8f1`: the table
  `edge_bff.example_files` (tab, name, as_of, rows, bytes, sha256, body, made_at; primary key (tab, name)); its CHECKs
  hold the name to the tab's family and the body to its length and SHA-256; `edge_bff_runtime` may only read it.
  Expand-only: a new table nothing read when it was made. `20261121_002` (the guest plan's example flags) is not applied:
  it waits for the live site to run the code that reads it (LIVE_PROMOTION.md, the example mode's row).
- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh`, `DATABASE_URL` set and removed for each run, `VAR_REMOVED`):**
  - M340 by `scripts/restart_postgres.py` before each: 0 EDGE jobs, 0 orc turns, 0 statements.
  - DRYRUN `812af122` (`scripts/onboarding/migration_job.py`): the body OK in one rolled-back transaction; probes:
    `edge_bff_runtime` reads 0 rows and its INSERT is refused (permission denied).
  - APPLY `a6bfe834`: committed, its verify block passed. Read back: the 15 constraints (`example_files_body`,
    `_bytes`, `_name`, `_rows`, `_sha256`, `_tab`, the NOT NULLs and the key); grants `edge_bff_runtime` SELECT only.
  - The Radar's example (`verification/edge_multiuser/example_mode/capture_job.py`, the publisher's `radar.build` with
    `as_of` 2026-10-30, `apps/terminal-publisher/examples.py`): dry run `c4e5ca29` DRY_RUN_OK; the write `973bc10a` wrote 3 rows,
    the same bytes as the dry run, and read them back (READBACK OK, VERDICT WRITTEN): `radar-meta` 99 rows 22,922
    bytes `9da1c2ac0b94d280…`; `radar-days` 244 result dates 14,524 bytes `352e4ac3b8aec47c…`; `radar-board-2026-10-30`
    2,300 rows 68,029 bytes `471b1b0ee4b66c2b…`. No file names a date after 30 October 2026 (the capture refuses one).
    The stock lists in `radar-meta` are their current members, as the publication carries them.
- **Source:** the Feature 07 tables (`Feature_07_Radar_Gate`, `_Result`, `_Measure`, `_Filter`, `_Rule`, the current
  rule version), the final daily prices and `IDX_Stock_Universe`, read in one READ ONLY transaction.
- **Not a large update:** three rows of about 105 KB; the reads are the daily publication's own. No Postgres restart.
- **The Watchlist's example of 30 October 2026** (the same job; `watchlist.build` with `as_of`, `examples.py`
  watchlist_files): dry runs `9579f1cb` (DRY_RUN_OK) and a first one refused (`VERDICT REFUSED "no LQ45 member is
  recorded for 2026-10-30"`: the membership history starts at the lists' first capture); the write `b77b0506` wrote 2 rows and read
  them back (READBACK OK, VERDICT WRITTEN): `watchlist-stocks` 45 rows 5,773 bytes `4deaaf6b07e4cc20…` (the 45 LQ45
  members, the four default indicators, no upcoming corporate action), `watchlist-lists` 394 bytes
  `a6827ccdf8f9389d…`. The members: the earliest recorded (2026-11-10), unchanged since; none is recorded for 30
  October (ERRORS M527). Not a large update.
- **The Backtest's example of 30 October 2026** (the same job with `capture_backtest.json`; `examples.py`
  backtest_files): the page's default setup (MAPI, single stock) over the year to that date, its request built by the
  page's own code on the part of the worker's catalog `backtest_catalog_job.py` printed (job `4afbf842`, CATALOG_PART;
  the capture checks the worker still holds it as it is). The dry run (its worker run `bt_b744a609…`, 3,581 ms)
  DRY_RUN_OK; the write `f8240f83` ran the request once on the real worker (job `bt_a737d1e66b3e2071e64d761b0232e8f1`, FINISHED in
  1,095 ms), wrote 4 rows and read them back (READBACK OK, VERDICT WRITTEN): `backtest-catalog` 951 rows 19,429 bytes
  `4a2397ab722601c3…`; `backtest-request` 5 conditions 696 bytes `04c78d8609a54ad0…`; `backtest-result` 240 days
  23,024 bytes `f41bda3b0edbfe49…`; `backtest-bars-mapi` 240 rows 2,849 bytes `fb8869f33671a0cf…`. No file names a date
  after 30 October 2026 but the result's own run stamp (`meta.data_through`, the publication the worker read). Not a
  large update (one worker run, four rows).
- **The Screener's example of 30 October 2026** (the same job with `capture_screener.json`, the node image; `examples.py`
  screener_files): the screener-worker itself on its own input files cut at that date (read from terminal-api's bucket:
  951 tickers, 1,463,605 price rows of 1,477,143, 3,471 actions of 3,501, 54 broker days of 60 (2026-08-14 to
  2026-10-30); no stock lists, their members being recorded only since 10 November), and the preset Golden Cross (the
  user's choice "A": brk52 matched no stock that day; EXEC.md). Dry runs `be862d2a` and `d03b3643` DRY_RUN_OK; the
  write `482f9b9e` wrote 4 rows and read them back (READBACK OK, VERDICT WRITTEN): `screener-catalog` 25 presets 35,393
  bytes `70a8795c6b92892b…` (the live site's view of the released items: one preset and the point-in-time Flow
  versions left out); `screener-universe` 862 stocks 37,074 bytes `b887f453980d193a…`; `screener-screen` 316 bytes
  `dd34c3eb6e32144f…`; `screener-run` 23 matches 2,619 bytes `7b6938883e9027ef…`. Five price-affecting actions fall
  after the date (2 rights issues, 2 bonus shares, 1 split): those stocks' earlier prices are as the publication holds
  them. Not a large update: the price and broker rows came from terminal-api's files, not from Postgres (two small reads
  and four rows written).
- **After the example-mode checker (ERRORS M527, its checker block), the same day:**
  - Read-only probes (`lq45_probe_job.py`): job `f67b0fb3`: the LQ45 history holds 45 rows, all FIRST_CAPTURE from the
    2026-11-09 round (point in time from 2026-11-10), none changed since; the stored `watchlist-lists` and
    `watchlist-stocks` hold ELSA and SMGR and lack CUAN and SCMA (the exchange's review of 2 November, announced 26
    October). Job `9a7a6b70`: the Stockbit rounds since 2026-11-08 are all of 2026-11-09 (the last one FAILED); only
    two stock-list rounds exist (`Stock_List_Load_Log` 1 SUCCESS, 2 NO_CHANGE). The Watchlist's stored rows stay as
    they are until the user decides what its list is (EXEC.md); the capture now stops for a date no recorded row covers.
  - The stored rows listed before the captures (`example_rows_job.py`, job `9142739c`: 13 rows; names, sizes and
    sha256 prefixes only).
  - The Radar captured again with the reference cut (`reference_cut`: the names of the board's stocks, no stock list):
    dry run `7792c530` DRY_RUN_OK; the write `b31225a1` (READBACK OK, VERDICT WRITTEN): `radar-meta` 99 rows 6,782
    bytes `80e1ff1587a3d1c1…` (323 names, 0 lists); `radar-days` `352e4ac3b8aec47c…` and `radar-board-2026-10-30`
    `471b1b0ee4b66c2b…` the same bytes as before.
  - The Backtest captured again (the catalog's lists as the request names them, its Flow indicators released; the
    result without the publication's run stamp): dry runs `bf169ac5` and `062e0def` DRY_RUN_OK (the catalog's shape: 1
    ticker, 0 groupings, 1 broker, 44 Flow indicators); the write `e9001210` ran the request once more on the worker
    (`bt_34d55186c1a9139463d3f55dfc812899`, FINISHED in 1,251 ms) and read the rows back (READBACK OK, VERDICT WRITTEN):
    `backtest-catalog` 1 ticker 1,251 bytes `cb9bf7dffe6fe9c6…`; `backtest-result` 240 days 23,016 bytes
    `3e6caa3f195c688c…` (no date after 30 October in any file now); `backtest-request` `04c78d8609a54ad0…` and
    `backtest-bars-mapi` `fb8869f33671a0cf…` the same bytes as before. M340 before each write: 0 EDGE jobs, 0 orc
    turns. Not large updates (a few rows each; the reads are the publication's own).
  - After the re-check (ERRORS M527, its re-check block), the Radar captured once more, cut to the board's opening view
    (`examples.radar_opening`): dry run `ba01816b` DRY_RUN_OK; the write `bf69b070` (READBACK OK, VERDICT WRITTEN):
    `radar-meta` 2,469 bytes `191405269b3a16a7…` (9 filters, 0 rules, 78 names, 0 lists); `radar-days` 20 dates 750
    bytes `45988b3fd21a6709…` (the Standard/Broad counts of the 7 shown filters, the gate cuts); `radar-board-2026-10-30`
    127 hits of 78 stocks 5,250 bytes `5acce65ec91f0071…` (no measure; it held 2,300 rows). M340 before: 0 EDGE jobs, 0
    orc turns. Not a large update.
  - The user's answer on the Watchlist's list (2026-11-21: "Untuk table watchlist nggak apa-apa pakai data latest saja,
    karena yang dibutuhkan hanya harga saham"): a read-only probe of what an example on the latest data would hold
    (`latest_probe_job.py`, the publication's own `watchlist.build`; job `cc2d4a5a`, VERDICT PROBED): prices through
    2026-11-20, broker data through 2026-11-09, the trend line's 30 sessions from 2026-10-12, 862 stocks; LQ45 45
    members in `Stock_List_Member`, the same 45 as the history rows covering 2026-11-20 (first recorded 2026-11-10, none
    closed); all 45 in the file with a price, 1D, 1M, a full trend line and the four default indicators; 2 with a
    corporate action in the next 30 days. Dates and counts only. Postgres memory 0.37 GB after it (no restart).
  - The user then chose option B ("Benar opsi B. Go."): the Watchlist's example is the latest publication, cut by
    edge-bff (ERRORS M527), so its stored rows of 30 October (job `b77b0506`, the wrong list) are read by nothing. Deleted
    with `example_delete_job.py` (it lists the tab's rows and refuses unless they are exactly the ones named): dry run
    `e11f77ea` DRY_RUN_OK (`watchlist-lists` 394 bytes `a6827ccdf8f9389d…`, `watchlist-stocks` 45 rows 5,773 bytes
    `4deaaf6b07e4cc20…`); the write `724dc7c4`: VERDICT DELETED 2 rows, 0 watchlist rows read back, the other tabs
    unchanged (backtest 4, radar 3, screener 4). Nothing served them (the beta and the live site run code without the
    example mode). Not a large update.
- **The promotion (RAILWAY_CHANGELOG.md, 2026-11-21): `20261121_002_edge_bff_guest_examples.sql` applied** once the live
  site ran `4b35b5ed` (the code that reads the flags), sha256 `b58e304b…a69ac790d1cba84d`. Its Watchlist text was
  changed before its first application (`4b35b5ed`: "one example list (the LQ45 members of the day) on the latest price
  date", the user's option B); it had been applied nowhere. M340 before each job: 0 EDGE jobs, 0 orc turns, 0
  statements.
  - DRYRUN `a7861e21`: the body OK inside one rolled-back transaction, the probes inside it as after.
  - APPLY `f866eeca`: committed; its preflight refuses a second run and its verify block passed. Read back: the guest
    plan holds `backtest.example`, `overview.example`, `radar.example`, `screener.example`, `watchlist.example` (10
    rows with its five Terminal grants, nothing else); the free plan its 6 example rows as before; the Watchlist flag's
    new text. A visitor on the live site reads every example from then on (the smoke, RAILWAY_CHANGELOG.md).
  - Expand-only: five rows and five texts; no grant changed. Not a large update.

## 2026-11-20 — The A2 fix: a reset code bound to its browser, a registration's client (edge_bff, migrations 20261120_001 and _002)

- **Why:** the user's go of 2026-11-20 ("perbaikan A2", then "Go"), item 2 of the next execution (EXEC.md option
  A; ERRORS M513 A2 and M517, after its ultracode checker's findings).
- **Migrations:**
  - `20261120_001_edge_bff_reset_code_browser.sql`, sha256 `30d09fe8…3a835402ef`:
    - adds `edge_bff.email_codes.binding_hash`, nullable with a hex CHECK;
    - replaces the unique index `email_codes_one_live` (user_id, purpose) with `email_codes_one_live_per_browser`
      (user_id, purpose, coalesce(binding_hash, '')), partial on live codes.
  - `20261120_002_edge_bff_registration_client.sql`, sha256 `fb03db6b…27da270389`: adds
    `edge_bff.users.registration_client_hash`, nullable with a hex CHECK.
  - Both are expand-only: no row rewritten, no grant changed, no `*` reader (ERRORS M511).
- **Jobs (orc-test-runner, `scripts/onboarding/run_job.sh scripts/onboarding/migration_job.py`, `DATABASE_URL` set
  and removed for the run, `VAR_REMOVED`):**
  - M340 by `scripts/restart_postgres.py` before each job: 0 EDGE jobs, 0 orc turns, 0 statements.
  - DRYRUN `d8b0089d`: both bodies OK inside one rolled-back transaction.
  - APPLY `59f9382d`: both committed. Their preflights refuse a second run, and their verify blocks passed.
- **Read back after APPLY:**
  - both columns present, nullable, without a default;
  - the indexes of `email_codes` are `email_codes_one_live_per_browser`, `email_codes_pkey`, `email_codes_user_id`;
  - the codes: 1 reset code, none live; the users: 1, none pending;
  - `edge_bff_runtime` reads both columns (0 bound codes, 0 rows with a client).
- **After:** both sites' `/ready` returned 200. The live site's older code (`4785d1ef`) answered a "Forgot password?"
  for an unknown address with 202 on the new schema. The bounded EXPLAIN of the new gap query (local, 60 000 codes and
  outbox rows) used index scans on `email_outbox_to_email_created` and `email_codes_pkey`, 0.036 ms (ERRORS M517).
- **Not a large update:** two catalog changes and one index on a table of one row; no Postgres restart (its memory
  0.10 GB).

## 2026-11-20 — A verification run of the live admin's login job (edge_bff, no change)

- **Why:** the admin's variables moved to `orc-test-runner` (EXEC option A, the user's "go"); the login job reads them
  there now. Job `e790550f` ran `scripts/edge_account_login.py` with `set` username and address, the values user #1
  already holds: `outcome` set, the username and address unchanged, `email_reads_back` true. It wrote one
  `edge_bff.admin_audit` row (`account.login_set`, the reason names the verification); no password was written.

## 2026-11-20 — EXEC-MU-ACCOUNTS option A: the live admin's login written into user #1 (edge_bff, by the operator)

- **Why:** the user, 2026-11-20: "1. yes, feel free to suggest login ID dan passwordnya. kalau bisa jadikan ini
  variable di railway" (ERRORS M513 A1, site S3, switch-on S5: user #1's live login was `admin_1`, without an email).
- **Source:** the Railway variables `EDGE_ADMIN_USERNAME` (a username chosen by the agent: `edge_` and six random
  characters) and `EDGE_ADMIN_INITIAL_PASSWORD` (generated, 23 characters, never printed) of `edge-bff-live`.
- **Change:** `scripts/edge_account_login.py` as job `f781b6c1` (orc-test-runner, `scripts/onboarding/run_job.sh`, the
  two values as Railway references for the run only, `VAR_REMOVED` after it): user #1's `username` from `admin_1` to the
  value of `EDGE_ADMIN_USERNAME`, its password identity's verifier from the password (edge-bff's `password_verifier`),
  its failure count and lock cleared, `seed_verifier_sha256` left as it was; one `edge_bff.admin_audit` row (action
  `account.login_set`, actor operator, the user's words as the reason). Email, MFA and sessions unchanged.
- **Read back (the job, after the commit):** `outcome` set, `username_after` the variable's value, `password_opens`
  true (the stored verifier opens with the variable's password), `beta_seed_keeps_it` true (its sha256 is not the
  seed's mark, so the beta's switch-off seed keeps it). Then the beta's own sign-in (`EDGE_LOGIN`, its handoff
  password) answered 200. `POSTGRES_MEMORY_CHECK` READY at 0.81 GB, from earlier work, not from this job (a few rows):
  left to the scheduled restart at 20:45 WIB.
- **The admin's address (the user, 2026-11-20: "akun admin: <address>"):** kept as `EDGE_ADMIN_EMAIL` on
  `edge-bff-live`, written by the same script with `ACCOUNT_NEW_EMAIL` (job `db2aa27d`, 09:25 UTC): user #1's `email`
  set lower-cased and marked verified (`email_verified_at`), one audit row `account.login_set` whose before/after say
  only whether an address was held and set (never the address). Read back by the job: `email_set` true,
  `email_reads_back` true; the username and password unchanged. The live sign-in now takes the address as well, and
  "Forgot password" reaches the user's mailbox.

## 2026-11-20 — EXEC-MU-ACCOUNTS Phase 3c migrations applied on dev (16 files, schemas `edge_bff` and `terminal`) and the gateway's terminal-api account until 2100

- **Why:** Phase 3c and the 3b follow-up, the re-check's fix round and the 3c check's fixes (EXEC.md "Phase 3c deploy
  steps", the user's "Go" of 2026-11-20). Expand only: the running 3b edge-bff kept working (one stale plan, below).
  Operational schemas, so no `Table_Catalog` rows; `DATABASE_SCHEMA.md` covers schema `public` only, as in Phases 1-3b.
- **Files, in order** (each its own transaction; sha256 read back and appended to `database/migrations/APPLIED.sha256`):
  `20261118_001` item families from terminal-api, `20261118_002` the four Terminal quota limits, `20261119_010`
  verifier forms and sign-in failure counts, `_011` pending MFA enrolment, `_012` outbox purge, `_020`/`_021` the `site`
  column of `jobs` and `backtest_jobs` (default `beta`), `_022` the seed's verifier mark, `_023` six account-reference
  indexes, `_030` the restricted-plan rule (the user's "2a"), `_040` audit ids and catalog trace, `_050` capability
  value domains, `_070` the guest plan and the audited test-account mark, `_071` the guest-ceiling throttle scope;
  `20261118_100` per-owner subscriber rows and `20261119_170` the visitor key on `terminal.access_log`.
- **Jobs:** M340 `add24553` (0 active EDGE jobs, 0 running Orc turns, 0 open Backtest jobs, 03:56 UTC); DRYRUN
  `de274dd7` (edge_bff) and `4380ca18` (terminal), every probe as expected; APPLY `6997edd8` (edge_bff, 03:57 UTC) and
  `37f1e35b` (terminal, 03:58 UTC).
- **Read back live:**
  - 48 capabilities (13 limits, 6 with a value domain); the four `terminal.*` quota limits with domain 1 to 10^9;
  - plans: admin 1 grant, free (default) 15, guest (`for_guests`) 5, paid 33; guest grants: dataset `price`, history 730
    days, no indicator, tickers `BBCA`, `terminal.view`;
  - `data_scope_conflicts` 0; the eight new columns present; `site` = `beta` on 414 `jobs` and 87 `backtest_jobs` rows;
  - the throttle scope check holds `guest_total`; the four functions present, `purge_email_outbox` SECURITY DEFINER and
    executable by `edge_bff_runtime`; 0 overrides; the seed identity marked; `edge_bff_runtime` reads 48/4/0;
  - terminal: `access_log` 13,575 rows (4.9 MB), the new columns `client_key`, `version`, `subscriber.edge_owner_key`,
    index `access_log_client_at`; subscribers person 1 active + 1 inactive, service 2; `terminal_runtime` reads 4.
- **Gateway account** (the user's "5a", 2026-11-19): `edge-owner@terminal.local` (subscriber 2) `expires_at`
  2027-10-25 16:59:59+00 → **2100-01-01 00:00:00+00** through terminal-api's audited admin route from the runner's
  private address (job `2e94f502`; `terminal.admin_log` row 7, 04:02:07 UTC, action `change`), read back by the
  read-only job `76e9dca3`. The first job's own output never reached Railway's log, so it was stopped (`railway down`)
  and the row read instead; its reference variables were removed (`VAR_REMOVED`).
- **Memory:** `POSTGRES_MEMORY_CHECK` 0.12 and 0.13 GB, below 0.8 GB: not a large update, no restart.
- **Seen on the running 3b edge-bff:** one `backtest_queue_operation_failed` with `FeatureNotSupported` (0A000) at
  03:57:10, right after `_021` added a column to `backtest_jobs`: a plan the old process had cached for a `SELECT *`
  (ERRORS M511). It cleared itself; no job was running (M340).

## 2026-11-17 — EDGE plan catalog Phase 3a rows (schema `edge_bff`, EXEC-MU-ACCOUNTS Phase 3a) — applied 2026-11-17 (job `3562a182`)

- **Why:** the edge-bff route gates and saved-item caps of Phase 3a (CONTRACT.md 8b "3a in detail", decisions D1, D6
  and D8 of the user 2026-11-17). Rows only, no table, column, grant or index change; operational schema `edge_bff`, so
  no `Table_Catalog` rows.
- **`20261117_004_edge_bff_catalog_phase3a.sql`**, after `20261117_003` (its preflight refuses to run without the
  catalog and its value-shape trigger, and refuses a second run).
- **New capabilities (7, 48 in all):** `admin.manual` and `terminal.presets` (flags), the limits
  `terminal.layouts_max`, `terminal.presets_max`, `terminal.drawings_max`, `screener.saved_items` and
  `backtest.queued_jobs`. No plan holds `admin.manual` (only `*`).
- **Paid plan:** loses `monitor.view`, `monitor.chat` and `monitor.model` (the Monitor is admin only for now); gains
  `monitor.example`, `terminal.presets` and the limits 50, 100, 5000, 50 and 3 (today's module constants, which stay
  the hard ceiling in edge-bff).
- **Verification:** the file's verify block (48 capabilities, the paid values, no Monitor row on paid, no plan with
  `admin.manual`, one plan with `*`, a unit on every limit); `apps/edge-bff/tests/test_phase3a_gates.py` on a disposable
  Postgres. To be applied on dev with the user's go, through the edge-multiuser migration job.
- **Applied on dev 2026-11-17** (go: EXEC.md EXEC-MU-ACCOUNTS, decisions D1-D8):
  - M340 job `f5b6d917`: 0 active EDGE jobs and 0 running orc turns.
  - DRYRUN job `987077f3`, then APPLY job `3562a182`, sha256
    `9f4f7ec81f7bb5c76c5ad1a9f351691daf7e7f42b346f448c93c8e4f92cf7b77`.
  - Read back live:
    - 48 capabilities, all with `means`; the seven new rows with their units (`backtests`, `saved items`, `places`,
      `layouts`, `presets`);
    - plan grants: admin 1, free 11, paid 33;
    - `monitor.*` rows only `monitor.example` on free and paid;
    - `admin.manual` held by no plan; `*` by `admin` only;
    - the three triggers present;
    - user 1's subscription unchanged (active, manual, no end); 0 overrides; `edge_bff_runtime` reads 48/45.
  - Not a large update: no Postgres restart.

## 2026-11-17 — EDGE plan catalog and subscriptions (schema `edge_bff`, EXEC-MU-ACCOUNTS Phase 2) — applied 2026-11-17 (job `2a413c69`)

- **Why:** plans as data (CONTRACT.md section 8a; go 2026-11-16 and 2026-11-17 "sudah ada, pls continue"). Operational
  schema `edge_bff`, no market data, so no `Table_Catalog` rows (`DATABASE_CATALOG.md` covers schema `public`).
- **`20261117_003_edge_bff_accounts_catalog.sql`** (sha256 `475374dde05b9e6ee2c2841e9345a4b461250e7809805afa3386a97fede41bb8`), after `20261117_002` (its preflight refuses to run
  without `users.registration_hash`, and refuses a second run).
- **Tables:**
  - `plans`: one default (`plans_one_default`);
  - `capabilities`: key, kind flag/limit/list/items, unit, plain-English `means`, display name;
  - `plan_capabilities`: PK (plan, capability), `value` jsonb, `version`;
  - `user_capability_overrides`: reason required, optional end;
  - `subscriptions`: status, `starts_at`, `expires_at` NULL = no end, provider `manual`/`test`, one `active` per user
    (`subscriptions_one_active`).
- **Seed:** plans `admin`, `paid`, `free` (default); 41 capabilities with `means`; the grants of CONTRACT.md 8a.
  - `admin`: `*`.
  - `paid`: the tab views, the released items, and the Watchlist limits 20/50/8.
  - `free`: Terminal BBCA, price data, 730 days, and the six tab examples.
- **Grants:** to `edge_bff_runtime` only.
  - The catalog is SELECT only.
  - Overrides and subscriptions get SELECT, INSERT, UPDATE (no DELETE).
  - The sequence gets USAGE.
  - Nothing for PUBLIC.
  - `scripts/provision_edge_bff_login.py` lists them.
- **Indexes:** only the keys and the two partial UNIQUEs; no speculative index (a few rows per user).
- **Rollback:** the block at the end of the file. Deploy the previous edge-bff first: the previous build reads none of
  these tables.
- **Fix round before the apply (ERRORS M480):** three triggers were added to the same file before it was applied
  anywhere: `capability_value_check` on `plan_capabilities` and `user_capability_overrides`, and
  `capabilities_kind_fixed` on `capabilities`. Both functions `SET search_path`. The sha256 above is the applied file.
- **Applied on dev 2026-11-17:**
  - M340 jobs `d04abfe3` and `976253a4`: 0 active EDGE jobs and 0 running orc turns.
  - DRYRUN job `56fd2956`, then APPLY job `2a413c69`, with the sha256 above.
  - Read back live:
    - the five tables; `runtime_grants` and `login_grants` equal the expected ones; `public_grants` empty; the sequence
      USAGE only;
    - the three triggers, not SECURITY DEFINER, with no EXECUTE for PUBLIC;
    - plans `admin`, `free` (default) and `paid`; `*` held by `admin` only;
    - 41 capabilities, all with `means`; 41 plan grants (admin 1, free 11, paid 29);
    - 0 overrides and 0 subscriptions; `edge_bff_runtime` reads 3/41/0; every table commented; 7 indexes (the keys and
      the two partial UNIQUEs).
  - Not a large update: no `POSTGRES_MEMORY_CHECK READY` line, no Postgres restart.
- **Status:** applied.
- **Seed read back** (job `3dcf14f2`, after edge-bff `1ed31cea` started): user 1 (`edge-private`) has one `active`
  `manual` subscription to `admin`, started, with no end; it is the only subscription row, and there are 0 overrides.
  - Job params: `verification/edge_multiuser/jobs/migration20261117_003{,_apply}.params.json`.
  - Seed read-back after the deploy: `phase2_seed_readback.params.json`.

## 2026-11-16 — EXEC-MU-ACCOUNTS Phase 1 migrations applied on dev (`20261116_003`, `20261117_001`, `20261117_002`)

- **Go:** EXEC.md EXEC-MU-ACCOUNTS ("B: go Fase 0 + Fase 1"; "Phase 1 deploy steps", step 2). The switch
  `EDGE_MULTIUSER` stays off.
- **Before:** M340 jobs `fdc4ed8a` and `9522d9cd` (right before the apply) found 0 active EDGE jobs and 0 running orc
  turns. The account tables were absent.
- **DRYRUN** job `7b4c50ee`: the three bodies OK, then ROLLBACK.
- **APPLY** job `c039bac9`, in order, one transaction per file:
  - `20261116_003_edge_bff_accounts_users.sql` sha256 `d5e2352bca935702d037a5e1abd252ac073849f34bd928748d46d92201dd4138`;
  - `20261117_001_edge_bff_accounts_registration.sql` sha256 `ac27578425f86df6fe7a8df902f78595577f7ba06678e2bfc0345a19cc69f730`;
  - `20261117_002_edge_bff_accounts_registration_binding.sql` sha256 `35412e55e811923c44834af3b415e96bf2c7a85cdfa3f287d2183bdc963ee343`.
- **Read back after the commit (the job's probes, live):**
  - the ten tables present;
  - `users` and the four new `sessions` columns, the NOT NULL columns, keys and CHECKs as the files define them;
  - only the indexes of the files (18 in all, among them `users_one_seed`, `email_codes_one_live` and
    `users_email_one_account`); `users_email_key` gone (`email_uniqueness` 0);
  - the trigger `users_owner_key_rules`, not SECURITY DEFINER;
  - `runtime_grants` and `login_grants` (the login through `edge_bff_runtime`) equal to the expected grants for all
    eleven tables; `public_grants` empty; sequences USAGE only;
  - every new table 0 rows and readable as `edge_bff_runtime`; every table commented.
- **Not a large update** (small empty tables): no Postgres restart (AGENTS.md, Postgres memory).
- **Seed, read back** (job `036d0701`, READ ONLY, after edge-bff `fc005323` started):
  - one `users` row: `user_id` 1, `owner_key` `edge-private`, username `admin_1`, role `admin`, status `active`, no
    email, `requested_username` NULL, no `registration_hash`;
  - one `password` identity whose subject is the user id and whose verifier has the scrypt shape (the copy of
    `EDGE_PASSWORD_VERIFIER`);
  - no codes, MFA rows, recovery codes, outbox rows, audit rows or account sessions;
  - no preferences yet: they come with the first load of EDGE after the deploy.

## 2026-11-17 — EDGE registration bound to its browser, MFA failure counts and locks (schema `edge_bff`, EXEC-MU-ACCOUNTS Phase 1 fix round) — applied 2026-11-16 (job `c039bac9`, entry above)

- **Why:** the independent checkers' findings C1 P1-H1 / C2 #1 (pending-registration takeover) and C1 P1-M2 with its
  re-check N2 (MFA guessing, then a lock with no way back); ERRORS M478. Operational schema `edge_bff`, no market data,
  no catalog row; not in `DATABASE_SCHEMA.md` (schema `public` only). `20261117_001` is unchanged.
- **`20261117_002_edge_bff_accounts_registration_binding.sql`** (sha256 `35412e55e811923c44834af3b415e96bf2c7a85cdfa3f287d2183bdc963ee343`),
  after `20261117_001` (preflight: `requested_username` and `users_email_key` exist, none of its columns does):
  - `edge_bff.users`: new `registration_hash` (UNIQUE, 64 lower-case hexadecimal digits: the SHA-256 of the random
    token in the browser's HttpOnly registration cookie), CHECK `users_registration_pending` (only a pending row has
    one); `users_email_key` (UNIQUE email) is dropped and replaced by the partial unique index
    `users_email_one_account` (`email` WHERE `status <> 'pending'`): one active or disabled account per address,
    several pending registrations until one is verified (the others are then deleted by edge-bff).
  - `edge_bff.mfa_totp`: `totp_failures` and `recovery_failures` (NOT NULL, default 0, CHECK >= 0; consecutive wrong
    codes), `totp_locked_until` and `recovery_locked_until` (bigint Unix seconds of edge-bff's clock, NULL = no
    lock). At 100 TOTP (10 recovery) failures the way is locked for 24 h, then the count restarts at 90 (8); a password
    reset by email or `scripts/edge_mfa_unlock.py` clears counts and locks (`app/auth_flows.py`).
  - Grants unchanged (columns of tables `edge_bff_runtime` already updates). Verify block: `users_email_key` gone, no
    two non-pending accounts share an address. Rollback body in the file (deletes extra pending registrations; deploy
    the previous edge-bff first).
- **Status:** written, tested in the edge-bff suite (second fix round `d2d11ab3`: 364 passed, 148 skipped); **not
  applied to Railway**. Applied in one job with `20261116_003` and `20261117_001` (EXEC.md EXEC-MU-ACCOUNTS, "Phase 1
  deploy steps"; job params
  `verification/edge_multiuser/jobs/migration20261116_003_20261117_001_20261117_002{,_apply}.params.json`).
  `APPLIED.sha256` gets its line only after the apply.

## 2026-11-17 — EDGE pending usernames and Resend webhook deliveries (schema `edge_bff`, EXEC-MU-ACCOUNTS Phase 1) — applied 2026-11-16 (job `c039bac9`, entry above)

- **User:** go 2026-11-16 for EXEC-MU-ACCOUNTS Phase 0 + Phase 1 ("B: go Fase 0 + Fase 1"; EXEC.md EXEC-MU-ACCOUNTS).
  Operational schema `edge_bff`, no market data, no catalog row; not in `DATABASE_SCHEMA.md` (schema `public` only).
- **`20261117_001_edge_bff_accounts_registration.sql`** (sha256 `ac27578425f86df6fe7a8df902f78595577f7ba06678e2bfc0345a19cc69f730`),
  after `20261116_003` (its preflight refuses to run without `edge_bff.users`, and a second run):
  - `edge_bff.users.username` may be NULL, only for a pending registration; the new column `requested_username`
    (same rule as `username`, reserved names refused) holds the name asked for until the email code is proved, when
    it becomes `username` (or `USERNAME_TAKEN`), so a pending registration never holds a name (contract section 4).
    CHECK `users_username_or_pending`: a username, or status `pending` with a requested username.
  - `edge_bff.email_hook_events` (`svix_id` primary key, `event_type`, `received_at`): each signed Resend webhook
    delivery once, so a repeated delivery changes nothing (contract section 5).
  - `edge_bff_runtime` gets SELECT, INSERT on `email_hook_events` only, PUBLIC nothing (verify block).
  - Rollback body in the file (deletes pending registrations, which hold no username; deploy the previous edge-bff
    first).
- **Status:** written, tested in the edge-bff suite (integrated run at `925d1b1e`: 342 passed, 146 skipped without a
  browser); **not applied to Railway**. It is applied together with `20261116_003` and `20261117_002` (EXEC.md EXEC-MU-ACCOUNTS, "Phase 1
  deploy steps"; job params `verification/edge_multiuser/jobs/migration20261116_003_20261117_001_20261117_002{,_apply}.params.json`,
  with `20261117_002`).
  `APPLIED.sha256` gets its line only after the apply.

## 2026-11-16 — EDGE accounts foundation (schema `edge_bff`, EXEC-MU-ACCOUNTS Phase 1) — applied 2026-11-16 (job `c039bac9`, entry above)

- **User:** go 2026-11-16 for EXEC-MU-ACCOUNTS Phase 0 + Phase 1 (EXEC.md EXEC-MU-ACCOUNTS; contract
  `verification/edge_multiuser/access_tiers/CONTRACT.md` sections 1, 2, 4 and 4b). Operational schema `edge_bff`, no
  market data, no catalog row; not in `DATABASE_SCHEMA.md` (schema `public` only), as `20261116_002`.
- **`20261116_003_edge_bff_accounts_users.sql`** (sha256 `d5e2352bca935702d037a5e1abd252ac073849f34bd928748d46d92201dd4138`),
  after `20261116_002` (preflight: the schema, the role and `auth_throttle` exist; no account table or new session
  column exists yet):
  - `users`: `user_id` identity primary key; `owner_key` UNIQUE, immutable (trigger `users_owner_key_rules` refuses a
    change of `owner_key` or `user_id`, and any key other than `u_` + 24 hexadecimal digits except the first row, the
    seed; reserved `default`, `someone-else`, `golden-*`, `test-*`); `username` UNIQUE (`^[a-z0-9_]{3,30}$`, reserved
    admin, root, support, edge, system); `email` UNIQUE, lower-case, required for every generated account; names,
    `phone_e164`; `role` admin/user; `status` pending/active/disabled; `created_at`, `last_sign_in_at`. Partial unique
    index `users_one_seed`: at most one row with a key edge-bff did not make.
  - `identities` (primary key `provider`, `subject`; UNIQUE `user_id`, `provider`; a password identity's subject is
    the user id and its verifier the scrypt format), `email_codes` (HMAC hash, `expires_at` = created + 300 s,
    `attempts` 0-5, `target_email` only for an email change; one live code per user and purpose, partial unique index),
    `mfa_totp` (16-byte nonce, `confirmed_at`, `last_step`; the TOTP secret is derived from `EDGE_MFA_KEY`, never
    stored), `mfa_recovery_codes` (hashed), `email_outbox` (idempotency key UNIQUE, status, lease, expiry, payload),
    `email_suppression`, `admin_audit` (no UPDATE or DELETE grant), `user_preferences` (primary key `owner_key`,
    `pref_key`; value at most 64 KiB; `version`).
  - `edge_bff.sessions` gains `user_id` (FK, NULL for a switch-off session), `last_seen_at`, `mfa_passed_at`,
    `created_ip_hash` (an HMAC, never the address).
  - Grants to `edge_bff_runtime`, held exactly (verify block, every privilege checked one by one, PUBLIC nothing):
    SELECT/INSERT/UPDATE/DELETE on users, identities, email_codes, mfa_totp, mfa_recovery_codes, user_preferences;
    SELECT/INSERT/UPDATE on email_outbox and email_suppression; SELECT/INSERT on admin_audit; USAGE only on the four
    identity sequences. The table holds no user after the migration: edge-bff seeds user #1 at its start.
  - No index beyond the keys (users and sessions number in the thousands at most). `scripts/provision_edge_bff_login.py`
    knows the grants (`ACCOUNT_GRANTS`, `ACCOUNT_SEQUENCES`, `REGISTRATION_GRANTS`). Rollback body in the file.
  - Used by `apps/edge-bff/app/accounts.py`, `principal.py`, `auth_flows.py`, `mailer.py`, `mfa.py`, `preferences.py`.
    With `EDGE_MULTIUSER` off edge-bff only seeds user #1 (owner `EDGE_OWNER`, role admin, username from `EDGE_LOGIN`
    or `admin_1` when the login is reserved, as `edge` is; its password identity copied from `EDGE_PASSWORD_VERIFIER`,
    so the password does not change) and serves the account preferences. `/ready` reads `users`, the new session
    columns and `user_preferences`, so this edge-bff is not ready before the migration.
- **Status:** written, tested in the edge-bff suite (`tests/test_principal.py`, `tests/test_auth_flows.py`; integrated
  run at `925d1b1e`: 342 passed, 146 skipped without a browser); **not applied to Railway**. Order and read-back:
  EXEC.md EXEC-MU-ACCOUNTS, "Phase 1 deploy steps (prepared, not run)". `APPLIED.sha256` gets its line only after the
  apply.

## 2026-11-16 — EDGE sign-in throttle in PostgreSQL (schema `edge_bff`, EXEC-MU-ACCOUNTS Phase 0) — applied 2026-11-16

- **User:** go 2026-11-16 for EXEC-MU-ACCOUNTS Phase 0 + Phase 1 ("B: go Fase 0 + Fase 1"; EXEC.md EXEC-MU-ACCOUNTS):
  the sign-in attempt limiter moves into Postgres, per email and per IP. Operational schema `edge_bff`, no market
  data, no catalog row; not in `DATABASE_SCHEMA.md` (schema `public` only), as `20261116_001`.
- **`20261116_002_edge_bff_accounts_auth_throttle.sql`** (sha256 `0d079dd20d3bf748c0ee134da703548e83fdd0bd9eba8f7fdfc055bdd5653b5f`):
  `edge_bff.auth_throttle`:
  - columns: `scope text` (CHECK `signin_email`, `signin_ip`, `code_user`, `send_email`, `send_ip`), `key_hash text`
    (CHECK 64 lower-case hexadecimal digits: HMAC-SHA256 with `EDGE_SESSION_SECRET` of the normalised key, never the
    login, email or address itself), `window_start timestamptz` (the one-minute bucket), `count integer` (default 1,
    CHECK > 0);
  - primary key (`scope`, `key_hash`, `window_start`), no other index (a limit reads one key prefix; the purge reads a
    table of at most a few thousand rows);
  - `edge_bff_runtime` gets SELECT/INSERT/UPDATE/DELETE only, PUBLIC nothing; the file's verify block refuses TRUNCATE,
    REFERENCES, TRIGGER and any PUBLIC privilege; the preflight refuses a missing schema or role and a second run;
    rollback body in the file (drop the table; deploy the previous edge-bff first).
  - Used by `apps/edge-bff/app/throttle.py`: 10 failed sign-ins per login in 15 minutes enforced; the client address
    recorded, not enforced, until a probe proves Railway's forwarded address; rows older than 2 days purged by the
    hourly session clean-up (`store.py cleanup_sessions`). edge-bff's `/ready` reads the table, so an edge-bff built
    from this branch is not ready before the migration is applied.
  - `scripts/provision_edge_bff_login.py` knows the grants (`THROTTLE_GRANTS`, held exactly, TRUNCATE included).
- **Status:** written; `apps/edge-bff/tests/test_auth_throttle.py` runs it on a disposable PostgreSQL built from the
  migrations (ten failures across two app instances, atomic counts, purge, second run refused, no TRUNCATE, the
  provisioned login's grants; run against a disposable local PostgreSQL 16 in the integrated run below). Integrated edge-bff run 2026-11-16: 276
  passed, 139 skipped.
- **Applied 2026-11-16** on Railway dev:
  - Before: no user run active (M340; job `7848976c`: no QUEUED/RUNNING/RECOVERING `edge_bff.jobs`, 0 running
    `AI_conversation_turn`), the table absent.
  - DRYRUN job `8124e411`: body OK, then ROLLBACK.
  - APPLY job `da8a0b98` with the same sha256.
  - Read back after the commit, matching the DRYRUN:
    - the four columns NOT NULL (`count` default 1);
    - PK (`scope`, `key_hash`, `window_start`);
    - the three CHECKs;
    - only the PK index;
    - `edge_bff_runtime` exactly DELETE, INSERT, SELECT, UPDATE, with no TRUNCATE, REFERENCES or TRIGGER;
    - PUBLIC none;
    - 0 rows, readable as `edge_bff_runtime`;
    - the comment present.
  - `APPLIED.sha256` line added.
  - Login: `scripts/provision_edge_bff_login.py` was **not** re-run, because it also sets the login's password, which a
    re-run would rotate under the running edge-bff; earlier `edge_bff` migrations did not re-run it either.
  - Instead, read-only job `27788af7`: `edge_bff_login` (through `edge_bff_runtime`) has SELECT, INSERT, UPDATE and
    DELETE on the table, and no TRUNCATE, REFERENCES or TRIGGER. No user run was active. Order and read-back: EXEC.md EXEC-MU-ACCOUNTS, "Phase 0 deploy
  steps (prepared, not run)".

## 2026-11-16 — Named watchlists on the account (schema `edge_bff`, EXEC-WATCHLIST 2A) — applied on dev

- **User:** "1A / 2A / 3A / 4A" (2026-11-16): lists keyed per account, several named lists on the server, the Screener
  star into the first list, the existing stars become the list "Watchlist". Operational schema `edge_bff`, no market
  data, no catalog row; not in `DATABASE_SCHEMA.md` (schema `public` only), as `20261107_001`.
- **`20261116_001_edge_bff_watchlist_lists.sql`** (sha256 `c01d6929ae207b0f23c9ec48d74832c25b5ea5bd87b8e1686150c88d8aaa28bb`):
  `edge_bff.watchlist_lists` (owner_key, list_id uuid, name 1–40 characters, position, indicators: null or 1–8 keys
  `[a-z0-9_]{1,24}`; key (owner_key, list_id); one name per owner ignoring case); `edge_bff.watchlist_items` gains
  `list_id` and `position` (NOT NULL), key (owner_key, list_id, ticker), a list's stocks go with it (ON DELETE
  CASCADE). The preflight refuses an owner with more than 50 stars; the stars move into a list "Watchlist" at position
  0. `edge_bff_runtime` gets SELECT/INSERT/UPDATE/DELETE on the lists (the items keep SELECT/INSERT/DELETE);
  `scripts/provision_edge_bff_login.py` knows the grants. Rollback body in the file.
- **Applied on dev 2026-11-16** right after edge-bff `41811cfa` (the old code wrote stars without a list): DRYRUN then
  APPLY through `scripts/onboarding/run_job.sh scripts/onboarding/migration_job.py`
  (`verification/watchlist/jobs/migration20261116_001{,_apply}.params.json`). Read back: 0 stars before (nothing to
  move), the items' columns `owner_key, ticker, added_at, list_id, position` all NOT NULL, grants as above.
  `APPLIED.sha256` updated. Live round trip as the owner: `verification/watchlist/LIVE_20261116.txt` (59/59).

## 2026-11-15 — INDEX features of 43 indexes and 33 groups (2024-01-02 on); catalog 20261115_004 — applied on dev

- EXEC-INDEX-GROUP-HISTORY stages 6-7 (user go 2026-11-15 "Langsung go tahap 4-9"). `scripts/backfill_index_entities.py`
  on orc-test-runner, job `6f934738` (`verification/index_group_history/jobs/fill_all.*`), VERDICT PASS in 15,233 s:
  76 entities of Feature_Index_Entity (32 indexes, 11 IDX-IC sectors, 33 KONGLO groups), first fill, rows from
  2024-01-02 to the last broker date 2026-11-09 (prices to 2026-11-13). Every entity passed before its write: the
  universe members' sums equal stock Feature 05 for every month 2016-2026, collapsed = broker rows in the window,
  independent Feature 02/03/06 checks; each year chunk read back and rerun idempotent.
- Rows added (no existing row touched; IHSG unchanged): Feature 01/04 INDEX 29,008 each (43 priced entities),
  Feature 02/05 INDEX 6,045,057 each, Feature 03/06 INDEX 116,616 each.
- Independent read-back (`verification/index_group_history/readback_check.py`, job, VERDICT PASS): every entity starts
  at 2024-01-02, groups have no price rows; GPRAJOGO, GSALIM, LQ45, IDXENERGY: the stored foreign cumulative net of
  2024-01-02 (Regular) equals the members' raw foreign buy minus sell since 2016-01-04, and Feature 05 of 2026-11-09
  equals the members' raw sums (value and broker/investor/board count).
- Attempt `4dd6f307` (groups) stopped before any write (ERRORS M444: the independent check's running float sums).
- Migration `20261115_004_index_entities_catalog.sql` (sha256 `4dff11b3…`) with the vocabulary sync, job DRYRUN
  `77a5b9c6` then APPLY (`jobs/catalog_apply.*`): six INDEX descriptions (entity lists from Feature_Index_Entity, the
  rule never to add tickers), IHSG-scope phrases replaced in Feature_Catalog and every copy (0 left), ticker rows,
  Feature_Catalog v2 (255 rows), Table_Catalog rules; Feature_Vocabulary 198 INDEX entries rebuilt and synced (rerun
  0), `AI_column_catalog.description_id` equal to the vocabulary (139 metric rows carry the overlap sentence). Feature
  catalog audit PASS (660 verified). Read back on dev.
## 2026-11-15 — Market Overview tile size function (20261115_020) — applied on dev

- **Go:** user 2026-11-15 "1 ok, 2 ok, 3 ok, go" (EXEC-OVERVIEW), then "Ok, jalankan semua." (release steps 1-5).
- **20261115_020_overview_stock_size.sql** (sha256 `b38bde7dda476ef2…`):
  - `public.overview_stock_size(p_date date) -> (ticker, size_value, size_basis)`: the market map's tile size, today
    `adv20_value` = sum(close x volume) of the final daily rows over the market's 20 newest sessions up to `p_date`,
    divided by 20 (decision 2: one source, replaced by market cap when shares outstanding exist);
  - EXECUTE to `terminal_market_reader`, and SELECT on `Feature_01_Stock_Daily`, `Feature_04_Technical_Indicator`,
    `Feature_06_Foreign_Domestic`, `Feature_06_Foreign_Domestic_INDEX` and `Feature_Index_Entity` (the publisher's
    role read none of them before: `has_table_privilege` false for all five, read 2026-11-15);
  - `Table_Catalog` of `Price_Stock_Indonesia_IDX` names the function in `related_functions`.
- DRYRUN job `f53eff40`, APPLY job `52e4a5f9` (`verification/overview/jobs/`). Read back through pgweb: the function's
  `md5(prosrc)` = `f451fc552b78a6174bc47b4e2a217293` (= the migration body and `OVERVIEW_FORMULAS.md`;
  `scripts/overview_formulas_doc.py --check` OK); 887 rows for 2026-11-13, BBCA Rp 1,685.24 bn and BMRI Rp 824.79 bn
  per day; the five SELECT grants and EXECUTE true; the publisher role reads every source (probe `publisher_reads`).
- Measured before (read-only EXPLAIN ANALYZE): the body 0.4-1.4 s for one date, no scan of a large table
  (`verification/overview/REHEARSAL.md`). `DATABASE_SCHEMA.md` is refreshed by the daily schema workflow (a full read of
  the large tables, ERRORS M350), not by hand here.
## 2026-11-15 — 43 indexes in IDX_Stock_Universe (20261115_002); price history of 5 of them — applied on dev

- **Go:** user 2026-11-15 "go langkah 3" (EXEC-INDEX-GROUP-HISTORY).
- **20261115_002_universe_index_rows.sql** (sha256 `e300a06eec721a97…`): 43 `Security Type` index rows (32 Stockbit
  indexes, 11 IDX sector indexes) with their TradingView symbols. DRYRUN job `1076602d`, APPLY job `3f68c3fa`
  (`verification/index_group_history/jobs/`). Read back: 44 universe indexes, 44 priced entities are universe indexes,
  history capture 954 open rows (44 index), stocks 862 and funds 45 unchanged.
- **Prices** (`verification/index_group_history/price_job.py` with `scripts/backfill_idx_price_ticker.py`, TradingView,
  2018-01-02 or the index's first bar to 2026-11-13): PREFLIGHT 43 of 43 complete (bars = BBCA sessions from the first
  bar, 0 gaps, 0 extra dates; 71,509 rows). APPLY stored **DBX, ISSI, JII, LQ45, MBX**, 2,140 rows each, read back equal
  to the BBCA sessions. The 38 others were refused by the database: `Price_Stock_Indonesia_IDX.ticker` is `varchar(4)`
  (ERRORS M438); each ticker's transaction rolled back, nothing partial was stored.
- **20261115_003_price_ticker_varchar12.sql** (sha256 `bc9d71ef629e9823…`, user go "A", ERRORS M438): `ticker`
  `varchar(4)` → `varchar(12)`; the trigger `idx_price_optional_volume_guard` dropped and re-created unchanged. DRYRUN job
  `9fcbdbf4`, APPLY job `a96ff014`: table file unchanged (16638, no rewrite), 1,411,819 rows unchanged, three indexes
  valid, four triggers enabled.
- **Prices of the other 38** (job `7331078f`, same fingerprints as the preflight; a first start was refused before
  running by the runner check, `DEPLOYMENT_LIST_FAILED`, nothing ran): 38 of 38 complete, 60,809 rows. Read back
  (pgweb): 43 indexes, **71,509 rows**, all final, volume NULL (index), 2018-01-02 to 2026-11-13; closes of 2026-11-13 as
  TradingView (LQ45 550.368, IDXENERGY 2,518.519, BISNIS27 390.905). The stock Feature 01/04 queues skip indexes.

## 2026-11-15 — Feature_Index_Entity, the INDEX guard and the intraday calendar (20261115_001) — applied on dev

- **Go:** user 2026-11-15 "Ok jalankan", "go langkah 1 dan 2" (EXEC-INDEX-GROUP-HISTORY step 2).
- **20261115_001_feature_index_entity.sql** (sha256 `5aabff765287921281e1…`, ERRORS M437):
  - new table `Feature_Index_Entity`: 77 entities of the *_INDEX tables (IHSG MARKET, 32 INDEX, 11 SECTOR, 33 GROUP),
    each with its member source (every source symbol / Stockbit list / universe sector) and `rows_from` 2024-01-02 (IHSG
    NULL); Table_Catalog 1 row, Column_Catalog 10 rows; SELECT for `pgweb_reader`;
  - `validate_index_feature_identity` reads the registry: a group only in Feature 02/03/05/06, Feature 01/04 only for a
    priced universe index, no row before `rows_from`, fixed-income tickers refused (md5 `e8d0fb84…` → `0bfc1bff…`);
  - `remark_intraday_sessions`: session calendar from the indexes that have intraday bars (md5 `06a47619…` →
    `f538af94…`); identical output on today's data (rehearsal, `verification/index_group_history/REHEARSAL.md`).
- DRYRUN job `2445a6ae`, APPLY job `b4f43a1e` (`verification/index_group_history/jobs/`), both `JOB_EXIT 0`, `VAR_REMOVED`.
- Read back (pgweb, read-only): 77 entities by kind 1/32/11/33; both function md5s as above; `IHSG` → `INDEX:467`,
  `GPRAJOGO` → `KONGLO:57`; the six *_INDEX tables unchanged (IHSG only; Feature 01 INDEX 2,136 and Feature 06 INDEX
  7,278 rows); `IDX_Stock_Universe` still 1 index (migration B 20261115_002 not applied).
- `DATABASE_SCHEMA.md`: the new table appears with the scheduled refresh (`.github/workflows/database-schema-docs.yml`).

## 2026-11-14 — Feature 07 Radar: S6Δ labels decided (004), G2 window from Feature 06 (005), every date redone — applied on dev

- **Go:** user 2026-11-14 "1A" (S6Δ thresholds stay 12 / 20 / 35 and 40 / 65 / 90), then "1 go, 2 perbaiki sekarang".
- **20261114_004_feature_07_radar_s6d_decided.sql** (sha256 `98abfc6d6244a407…`): the 9 rule rows of condition D of
  S6D_RATIO, S6D_RANK and S6D_BOTH `provisional` → `decided`; the three filters' warning loses "Thresholds are
  provisional.". Preflight requires the approved thresholds. DRYRUN `44590053`, APPLY `51d17917`; read back: 0
  provisional rows, thresholds unchanged.
- **20261114_005_feature_07_radar_g2_window.sql** (sha256 `081d1f56b48d35c5…`, ERRORS M434): `refresh_feature_07_day`
  reads G2's 16 market dates and each stock's Regular sessions from `Feature_06_Foreign_Domestic` (not from the Radar's
  own rows, which start at the first fill); `Feature_Catalog` and `Column_Catalog` of `g2_eligible` name the new source.
  Measured on dev (read-only EXPLAIN ANALYZE): index-only scans, 18,804 rows, 27 ms. DRYRUN `750b0e5f`, APPLY
  `36714ab7`; read back: the function reads Feature 06, the catalog row updated, G2 for 2025-10-24 = 856.
- **Every result date redone** (`verification/radar/redo_days_job.py`, APPLY `478abe05`, 244 s, `large_write`):
  universe on 2025-10-24..29 0 → 856 / 855 / 854 / 853; gate rows from the 16th date on unchanged; result rows changed on
  21 dates (2025-10-24 to 11-21) and on no later date; 214,992 measure rows unchanged, sums equal to Feature 06.
- **Verified:** independent recalculation of every ticker on 12 dates (6 of the first weeks, 6 of 2026): 0 differences;
  `scripts/audit_feature_catalog_semantics.py` PASS (job `b81bb354`, 660 active definitions); live check 13/13.
  Evidence: `verification/radar/DEV_RUN.md`, `verification/radar/jobs/`, `verification/radar/validation_20261114/`.
- `FEATURE_07_RADAR.md` regenerated (`scripts/generate_feature_07_catalog.py dictionary`) with the new G2 text.

## 2026-11-14 — Feature 07 Radar tables, catalog and first fill (EXEC-RADAR R1-R4) — applied on dev

- **Go:** user 2026-11-14 "Ok go" (EXEC-RADAR from R1) and "1 A, 2 A 3 A go" (3 A: migrations 001 and 002 DRYRUN then
  APPLY, the first fill DRYRUN then APPLY with a Postgres restart, each step reported; no merge to `main`, no deploy).
- **20261114_001_feature_07_radar.sql** (sha256 `0b0808bcffcdb8bb…`): tables `Feature_07_Radar_Measure` (one row per
  universe ticker and Regular session), `_Gate` (one row per date), `_Filter`, `_Rule` (rule version `radar-v1`, S7 D
  2 / 5 / 10, S6Δ D provisional 12 / 20 / 35 and 40 / 65 / 90) and `_Result` (hit, near, left); functions
  `refresh_feature_07(ticker, from)`, `refresh_feature_07_day(date)`, `feature_07_below_percentile`,
  `feature_07_robust_z`, `feature_07_rule_version()`; SELECT for `terminal_market_reader` and `pgweb_reader`.
- **20261114_002_catalog_feature_07_radar.sql** (sha256 `da46d238df449e90…`): 5 Table_Catalog, 88 Column_Catalog and 68
  Feature_Catalog rows (generated by `scripts/generate_feature_07_catalog.py`).
  DRYRUN job `b1ffba1e` and APPLY job `0d9f6fe9`: both bodies OK, the probes read back (rules per filter, S7 D, catalog
  5 / 88 / 68, the publisher role reads `_Filter`, pgweb reads `_Rule`, 5 functions).
- **20261114_003_feature_07_radar_s3_lookup.sql** (sha256 `8bce1a3f49d01357…`): `refresh_feature_07_day` reads each
  gated stock's Feature 05 rows through the primary key (ERRORS M432). DRYRUN job `70b5cc98`, APPLY job `d85c7cb9`;
  locally 9,417 result rows identical before and after.
- **Performance (measured, dev, read-only EXPLAIN):** 001's S3 read was a hash join over a sequential scan of all of
  Feature 05 (45 M rows), about 86 s a date (backfill DRYRUN `57232933`: day steps estimated 359.5 min); with 003 the
  same rows read in 0.6 s and the DRYRUN `475022cd` estimated 3.9 min for all 250 dates. The day step's other reads
  work on analyzed temporary tables (M427). No index added.
- **First fill:** `verification/radar/backfill_job.py` APPLY, job `72049533`, 405 s: 250 result sessions
  (2025-10-24 to 2026-11-09), 901 tickers, 214,992 measure rows = the Regular rows of Feature 06; daily net and buying
  sums equal to Feature 06; 250 gate rows; 0 rows without their cross-section. VERDICT APPLY_OK.
- **Verified independently:** `verification/radar/validate_radar.py` on every ticker of six dates against the dev
  tables, with sources cut to the SQL's read window: 0 differences (`verification/radar/DEV_RUN.md`).
- **Postgres restart:** checked at 15:42 and 15:54 UTC, refused: memory 0.475 and 0.497 GB, below the 0.8 GB threshold
  (nothing to free); 0 statements, 0 user runs. The job's own `large_write` step did not run (ERRORS M433).
- **Not yet done:** `DATABASE_SCHEMA.md` does not list the Feature 07 tables yet; its refresh
  (`scripts/sync_database_schema.py`) is a large read (ERRORS M350) and is left for the scheduled refresh. No service
  reads the tables yet: the round step (stockbit-updater), the publisher, terminal-api and edge-bff are on the branch,
  not deployed. Logs: `verification/radar/jobs/`.

## 2026-11-09 — Stock lists for the Screener: publisher read grant (20261109_003) and English definitions (20261109_002) — applied

- **Go:** user 2026-11-09 "Oke, jalankan perbaikan 3 dan 2" (EXEC-SCREENER-STOCK-LISTS; ERRORS M418).
- **20261109_003_terminal_reader_stock_list.sql** (sha256 `a53bee95b9e8845a…`): GRANT SELECT ON `Stock_List`,
  `Stock_List_Member` TO `terminal_market_reader` (the publisher's role). DRYRUN PASS 8/8 (job `96de7dfe`), APPLY PASS 7/7
  (job `ffaa82dd`); read back: terminal_market_reader and terminal_publisher_login read both, not the history; the reader
  writes nothing. Logs `verification/screener/jobs/migration20261109_003_{dryrun,apply}.log`.
- **20261109_002_stock_list_definition_en.sql** (sha256 `a3d975707d637baa…`): `Stock_List.definition_en` (text, NOT NULL,
  non-empty) with the 66 English translations of the seeded definitions, its Column_Catalog row. DRYRUN PASS 16/16 (job
  `47f2a480`), APPLY PASS 14/14 (job `51935a68`; a first APPLY attempt did not start, `JOB NOT_STARTED`, and changed
  nothing: the second one's preflight would have refused an existing column). Logs
  `verification/screener/jobs/migration20261109_002_{dryrun,apply}.log`.
- **Effect read back live:** the publisher run of 15:55 UTC published the reference file `stock_lists` (refs:
  brokers, fixed_income, logos, stock_lists, tickers); the Screener's live check (signed in, read routes only,
  `verification/screener/stock_lists/live_20261109/report.json`): PASS 10/10.
- **Numbering:** `20261109_002_monitoring_stockbit_heartbeat_catalog.sql` (EXEC-ROUND-HEARTBEAT, another session, applied
  earlier the same day) shares the number 002 with this file; the names differ, both are applied, neither depends on
  the other, and an applied migration is never renamed (AGENTS.md History rules). The next free number is 004.
- **Not yet done:** `DATABASE_SCHEMA.md` does not list the Stock_List tables yet (since 20261109_001); its refresh
  (`scripts/sync_database_schema.py`) is a large read and is left for a scheduled refresh.

## 2026-11-09 — `Monitoring_Stockbit_Update.updated_at` is the round's heartbeat (EXEC-ROUND-HEARTBEAT, ERRORS M413) — applied

- **User:** "Ok 1 dan 2.. serta fix M414. Jalankan." (2026-11-09).
- **Migration:** `20261109_002_monitoring_stockbit_heartbeat_catalog.sql` (metadata only): the `Column_Catalog` row of
  `updated_at` says it is stamped every 60 seconds while the round is RUNNING, and lists the updater and the publisher.
  DRYRUN `37c7a5b6`, APPLY `3b14b1d2` (orc-test-runner, `JOB_EXIT 0`); sha256 `1bab248e…` in `APPLIED.sha256`; read back
  through pgweb. `DATABASE_SCHEMA.md` updated.
- **Live check:** round `fc71e483` (started 15:08:52 UTC by the deploy of stockbit-updater `39ab0f3b`): `updated_at`
  15:09:52, 15:10:52, 15:11:52 UTC while RUNNING.

## 2026-11-09 — Two more dead Stockbit rounds closed (EXEC-ROUND-HEARTBEAT, ERRORS M413)

- **User:** "jalankan nomor 1, 2, 3" (2026-11-09).
- **Change:** `Monitoring_Stockbit_Update` rows `c7705209-f09a-4bf3-805c-596984c11ae4` (deployment `33e76340`, started by
  Railway's redeploy after the usage-limit stop, removed on the user's "Hentikan putaran" before any write) and `e3331473-678d-453c-acb3-122855c64fee`
  (2026-10-27) RUNNING → FAILED, `finished_at` = their last update, `last_error` says they were closed by hand.
- **How:** `verification/stockbit_updater_20261109/close_dead_rounds_2.py` with `scripts/onboarding/run_job.sh` on
  orc-test-runner (refuses unless exactly those two are RUNNING); `OUT` listed both; read back through pgweb: no
  RUNNING row left in the last 2 days (5 FAILED, 2 SUCCESS).

## 2026-11-09 — Stockbit round: Broker Summary 2026-11-04..06, stock lists first capture, four cut rounds closed

- **Broker Summary:** 2026-11-04 23,458, 2026-11-05 23,370, 2026-11-06 22,324 rows (69,152; long codes checked 353, 378,
  349), then Feature 05 (65,542 universe rows), 02, 03, 06 for those dates and the six IHSG INDEX tables through
  2026-11-06 (every year chunk `mismatches=0`, `rerun_modified=0`).
- **Events:** insider pulled 104,998 (323 new, 89 changed, 1 removed and kept); `idx_event_annotation` 124,380 rows;
  run `sbev-20261109T104938Z-2b816e`.
- **Stock lists (first capture, `Stock_List_Load_Log` run 1 SUCCESS):** 66 lists, 4,151 members (33 indices 3,812, 33
  KONGLO groups 339); every list non-empty and the 18 numbered indices exactly at their count; 4,151 FIRST_CAPTURE
  history rows; `Stock_List_By_Ticker` 963 tickers, 104 outside IDX_Stock_Universe (as on 2026-11-02); 14 Stockbit lists
  outside the 66 reported in `unlisted`, not loaded (ABX, IDXCMDTY20, AKSELERASI-SYARIAH and 11 non-index lists).
- **Four cut rounds closed** (user "Boleh"): `Monitoring_Stockbit_Update` rows `65a2b6cb`, `552c9a44`, `12372c4d`,
  `28c3b97f` RUNNING → FAILED, `finished_at` = their last update, `last_error` names the Postgres out-of-memory cut;
  job `verification/stockbit_updater_20261109/close_stale_rounds.py` on orc-test-runner (refuses unless exactly those four
  are RUNNING), read back through pgweb. The older RUNNING row `e3331473` (2026-10-27) is left as it was.

## 2026-11-09 — Stockbit stock lists: 66 indices and KONGLO groups with point-in-time members (EXEC-STOCK-CATALOG) — applied

- **User:** "Struktur tabel terpisah + view", PIT history "yes", runner in stockbit-updater "yes" (2026-11-02);
  "D1 OK, D2 OK, D3 OK, D4 OK", "keep as is", "Opsi B", "Ok jalankan opsi B", "Ok Jalankan" (2026-11-09).
- **`20261109_001_stock_list.sql`** (sha256 `8a96b547b405a3185668787dde7cb2ff7d0e5227d4371ce7e0fc09e9761c14ab`):
  `Stock_List` (66 lists seeded: 33 indices, 18 with an expected member count, and 33 KONGLO groups; definitions
  INFERRED), `Stock_List_Member`, `Stock_List_Member_History` (bitemporal, pattern of `20260927_006`), `Stock_List_Load_Log`,
  view `Stock_List_By_Ticker`, function `apply_stock_list_snapshot(jsonb, uuid)` (all lists or none),
  `Monitoring_Stockbit_Update.stock_lists jsonb`; `Table_Catalog` 5 rows and `Column_Catalog` 58 rows (PARTIAL);
  pgweb_reader SELECT only; not exposed to the AI. Source of the seed: Stockbit `/emitten/catalog` and
  `/emitten/sectors/88/subsectors` read 2026-11-02, ids re-read 2026-11-09 (no rows in Git).
- **Applied 2026-11-09 15:05 WIB** through `verification/screener/jobs/run_migration.sh` (no user run in flight, 0 active
  statements): DRYRUN job `30248fb2` `VERDICT PASS 34/34` (with three synthetic rounds, rolled back), APPLY job `caa74201`
  `VERDICT PASS 19/19`; `DATABASE_URL` removed after each (VAR_REMOVED). Read back through pgweb: 33 INDEX (18 counts,
  sum 652) and 33 KONGLO lists, members/history/log/view empty, `stock_lists` jsonb, the function present.
  `APPLIED.sha256` lists it. Empty tables and a seed of 66 rows: no Postgres restart. The members load with the next
  stockbit-updater round.

## 2026-11-08 — Read-only EXPLAIN of the publisher's broker day statements (P4 release; job `2dfb932a`)

- Read only (`default_transaction_read_only=on`), no write. Feature 05: the 60 newest trade dates by an index skip scan
  (0.5 ms), one date's stock rows (18.6 ms, 23,244 rows), the stamp aggregate over the 60 dates (9.4 s, 1,473,361 rows).
  All on `Feature_05_Foreign_Domestic_Broker_Detail_trade_date_idx`; no index added. Evidence:
  `verification/screener/p4_explain/explain.log`. Then the publisher's first fill read the same 60 dates (02:52 UTC).

## 2026-11-07 — EDGE Terminal drawings on the account (schema `edge_bff`, EXEC-DRAW-PANES) — applied on dev

- **User:** "semua gambar harus di simpan di akun EDGE, sama seperti trading view. Cek dulu struktur database." and, on the
  proposal, "3 jalankan dulu" (2026-11-07). Operational schema `edge_bff`, no market data, no catalog row; not in
  `DATABASE_SCHEMA.md` (schema `public` only), as `20261106_001`.
- **`20261107_001_edge_bff_terminal_drawings.sql`** (sha256 `5a8fb73412fac55a0f5b643a46167e34ea2781944e55216f43b1fc94ea99a7c9`):
  `edge_bff.terminal_drawings` (one owner's set per ticker (`^[A-Z0-9]{1,12}$`) and place (`chart`, `flow`,
  `pane_` + 16 hexadecimal digits); `drawings` a JSON list of at most 100,000 bytes; revision); key
  (owner_key, ticker, set_id), which serves the page's read of one ticker; `edge_bff_runtime` gets SELECT/INSERT/UPDATE/
  DELETE only (the file refuses TRUNCATE, REFERENCES, TRIGGER and anything for PUBLIC); preflight refuses a second run;
  rollback body in the file. `scripts/provision_edge_bff_login.py` knows its exact grants.
- **Status:** tested on a disposable local PostgreSQL 16 (`apps/edge-bff/tests/test_drawings.py`: API per ticker,
  revisions, refusals by field, size, depth and count limits, session/CSRF/owner, 503 without the table, the verify block
  against extra and PUBLIC grants, the table rules, a second run refused, the provisioned login). Runbook:
  `verification/screener/jobs/migration20261107_001_{dryrun,apply}.params.json` and the `DRAWINGS` checks in
  `check_migration_log.py`; rehearsed with the real job runner on a local database built from the eight edge_bff
  migrations: DRYRUN `VERDICT PASS 36/36`, APPLY `VERDICT PASS 23/23`, a second APPLY refused (logs
  `verification/terminal_api/drawings_migration/`). **Not applied to Railway**: applied at the release through
  `verification/screener/jobs/run_migration.sh` (DRYRUN then APPLY) with the user's go; until then the drawings routes
  answer 503 `DRAWINGS_NOT_READY` and the page keeps the drawings in the browser.
- **Applied 2026-11-07 (user: "rilis paket dan main"):** 22:16 WIB (after B6), no user run in flight (`edge_bff.jobs` 0,
  `AI_conversation_turn` RUNNING 0, 0 active statements), through `verification/screener/jobs/run_migration.sh` with the
  session's Railway account token: DRYRUN job `ea96b2e7` `VERDICT PASS 36/36`, APPLY job `8e07820a` `VERDICT PASS 23/23`;
  `DATABASE_URL` removed after each (VAR_REMOVED). Read back through pgweb catalogs (15:20 UTC):
  `edge_bff.terminal_drawings` with `terminal_drawings_pkey`; ACL `edge_bff_runtime=arwd` (SELECT, INSERT, UPDATE,
  DELETE), nothing for PUBLIC. `database/migrations/APPLIED.sha256` lists it. A new empty table is not a large update: no
  Postgres restart.

## 2026-11-07 — Feature 05 measured for the screener broker window (K6, read-only; no write)

- **User:** "K6 boleh" (2026-11-07, EXEC-SCREENER-FLOW-CANDLES K6: one read-only check of `buy_freq`/`sell_freq` coverage
  over the whole history and of the window file size, through the temporary Railway job runner).
- **Job:** `verification/screener/k6/window_job.py` (params `window_params.json`) on orc-test-runner, job `972bb712`,
  13:21-13:37 UTC (after B6), read-only session (`READONLY ["on"]`), `work_mem` 64 MB, no parallel workers; log
  `verification/screener/k6/window.log`, runner record `window.run.txt`; `JOB_DONE`, `JOB_EXIT 0`, `VAR_REMOVED`.
  Rehearsed first on a disposable local PostgreSQL 16 with 1.6 M synthetic rows of the same shape (peak 290 MB, a
  killed connection reconnected once), counts cross-checked with separate SQL.
- **Results (VERIFIED, from the log):**
  - Universe: 908 securities, 907 not an index (862 stock, 45 fund).
  - Window K1: the latest 60 Feature 05 dates, 2026-08-10 .. 2026-11-03, every one `COMPLETE` in
    `broker_summary_date_quality`; 1,499,354 rows (median 24,916 a session; universe codes 1,473,361, median 868
    tickers); 60 per-date reads took 15.3 s (median 66 ms, the first cold 5.2 s).
  - File size, encoded as `publisher.encode` (columnar JSON, gzip 9; the streamed text equals `json.dumps` of the same
    document, `encode_check` same_text true, equal gzip size), columns ticker + the broker file's ten: 20 sessions 5.58
    MB; 41 sessions 11.65 MB; 60 sessions 17.06 MB gzip (120.4 MB of JSON text, 11.6 bytes a row); every F05 code 60
    sessions 17.31 MB.
  - `buy_freq`/`sell_freq` over the whole history (2016-01-04 .. 2026-11-03, 131 months, 46,362,460 rows): 2,174,694 rows
    without a frequency, all of codes that are not four letters (warrants, rights; none since 2026-08-31); four-letter
    codes and current-universe codes: 0 rows without a frequency in every month. `broker_summary_date_quality`: 2,601
    dates `COMPLETE`, 5 `UNCHECKED` (the first week of 2016), `stock_freq_share` 1 on every date.
- **For the screener (P4, INFERENCE from these figures and the worker limits):** the 60-session file (17.06 MB) fits the
  24 MB per-file cap, but with the Phase 1 files (11.77 MB) a first refresh would download about 28.8 MB, above the
  24 MB per-refresh cap, and 120 MB of JSON text is a large share of the worker's 512 MB heap to parse. P4 needs a
  more compact encoding or a decision on the caps (EXEC-SCREENER-FLOW-CANDLES).
- **Postgres memory:** a read of millions of rows is a large update (AGENTS.md); the job's own restart step could not
  read Railway (`KeyError: 'RAILWAY_TOKEN'`); the restart check is recorded in `RAILWAY_CHANGELOG.md` (2026-11-07).

## 2026-11-06 — EDGE Terminal indicator presets (schema `edge_bff`, EXEC-IND-PRESETS) — applied on dev

- **User:** "opsi untuk men-save indikator beserta dengan filternya ... Mungkin bisa di-save di bagian indicators" and,
  asked where and how much, "Q1 A / Q2 A" (on the EDGE account, the full version) (2026-11-06). Operational schema
  `edge_bff`, no market data, no catalog row; not in `DATABASE_SCHEMA.md` (schema `public` only), as `20261106_001`.
- **`20261106_002_edge_bff_indicator_presets.sql`** (sha256 `30ab4b8b7ffe83c793891c09483b0d07ffb9230add14b44e8f4aac5253765e7c`):
  `edge_bff.indicator_presets` (one owner's presets: `ipr_` id, name 1–120 characters and unique per owner, `def_id`
  the indicator code, `config` a JSON object at most 16,384 bytes, summary at most 300, favorite, revision, used_at);
  index `indicator_presets_owner_used`; `edge_bff_runtime` gets SELECT/INSERT/UPDATE/DELETE only (the file refuses
  TRUNCATE, REFERENCES, TRIGGER and anything for PUBLIC); preflight refuses a second run; rollback body in the file.
  `scripts/provision_edge_bff_login.py` knows its exact grants.
- **Status:** tested on a disposable local PostgreSQL 16 (`apps/edge-bff/tests/test_presets.py`: API, conflicts and
  order, refusals by field, size, depth and count limits, session/CSRF/owner, 503 without the table, the verify block
  against extra and PUBLIC grants, the table rules, a second run refused, the provisioned login; edge-bff 333 tests).
  Runbook: `verification/screener/jobs/migration20261106_002_{dryrun,apply}.params.json` and the `PRESETS` checks in
  `check_migration_log.py`; rehearsed with the real job runner on a local database built from the seven edge_bff
  migrations: DRYRUN `VERDICT PASS 39/39`, APPLY `VERDICT PASS 23/23` (logs
  `verification/terminal_api/presets_migration/`). **Not applied to Railway**: it is applied at the release through
  `verification/screener/jobs/run_migration.sh` (DRYRUN then APPLY) with the user's go; until then the preset routes
  answer 503 `PRESETS_NOT_READY` and the rest of the Terminal works.
- **Applied 2026-11-06 (user: "ok"):** after B6 (22:4x WIB), with no user run in flight (`edge_bff.jobs` 0,
  `AI_conversation_turn` RUNNING 0, 0 active statements), through `verification/screener/jobs/run_migration.sh` with the
  session's Railway account token:
  - DRYRUN job `b3ac99c7`: `VERDICT PASS 39/39`; `DATABASE_URL` removed (VAR_REMOVED).
  - APPLY attempt 1 stopped before any job ran (`DEPLOYMENT_LIST_FAILED`: the runner guard's deployment list call
    failed once, as in `20261106_001` attempt 2; the same call by hand answered a second later). Checked before the
    retry: `DATABASE_URL` absent from orc-test-runner, the table absent. Record
    `migration20261106_002_apply_attempt1_deployment_list_failed.run.txt`.
  - APPLY job `122d4b0d`: `VERDICT PASS 23/23`; `DATABASE_URL` removed (VAR_REMOVED). The job's
    `POSTGRES_MEMORY_CHECK` line could not read Railway (`KeyError: 'RAILWAY_TOKEN'`, the session has an account token
    only); a new empty table is not a large update (AGENTS.md), so no Postgres restart is due.
  - Read back through pgweb catalogs (15:48 UTC): `edge_bff.indicator_presets` with `indicator_presets_pkey`,
    `indicator_presets_owner_name`, `indicator_presets_owner_used`; ACL `edge_bff_runtime=arwd` (SELECT, INSERT, UPDATE,
    DELETE) and nothing for PUBLIC. `database/migrations/APPLIED.sha256` lists it.

## 2026-11-06 — EDGE Terminal saved chart layouts (schema `edge_bff`, EXEC-TERMINAL-LAYOUTS) — applied on dev

- **User:** "Saya mau ditambahkan opsi di mana layout dari layout ini bisa di-save dan bisa dibuka kapanpun" and, asked
  where layouts live, "di akun edge. Tidak usah mengganti saham." (2026-11-06). Operational schema `edge_bff`, no market
  data, no catalog row; not in `DATABASE_SCHEMA.md` (schema `public` only), as `20261028_001`.
- **`20261106_001_edge_bff_terminal_layouts.sql`** (sha256 `0ae400e79d03fa326702886c6e83ef2ac367d275f897b4a4b4a492b383f7e085`): `edge_bff.terminal_layouts` (one owner's
  layouts: name unique per owner, state JSON object at most 65,536 bytes, summary, favorite, revision, opened_at); index
  `terminal_layouts_owner_opened`; `edge_bff_runtime` gets SELECT/INSERT/UPDATE/DELETE only (the file checks no TRUNCATE,
  REFERENCES, TRIGGER and nothing for PUBLIC); preflight refuses a second run; rollback body in the file (drop the table).
- **Status:** written and tested on a disposable local PostgreSQL 16 (`apps/edge-bff/tests/test_layouts.py`: API,
  the verify block against extra and PUBLIC grants, the table rules, a second run refused, the provisioned login; the
  edge-bff suites that build the schema from the migrations, 162 tests); **not applied to Railway**. Runbook ready (QA
  round 3, M1): `verification/screener/jobs/migration20261106_001_{dryrun,apply}.params.json` and its checks in
  `check_migration_log.py`; rehearsed with the real job runner (`scripts/onboarding/migration_job.py`) on a local database
  built from the six edge_bff migrations: DRYRUN `VERDICT PASS 38/38`, APPLY `VERDICT PASS 23/23`, a second APPLY refused
  by the preflight (logs `verification/terminal_api/layouts_migration/rehearsal_*.log`). Live read-only check 2026-11-06:
  the table does not exist and PUBLIC holds no privilege on any edge_bff table. It is applied at the release through
  `verification/screener/jobs/run_migration.sh` (DRYRUN then APPLY), then `database/migrations/APPLIED.sha256` gains it. Until then
  edge-bff answers 503 `LAYOUTS_NOT_READY` on the layout routes and the rest of the Terminal works.
- **Applied 2026-11-06 (user: "A", then "saya izinkan 1" for the Railway variable writes):** after B6, with no user run in
  flight (`edge_bff.jobs` 0, `AI_conversation_turn` RUNNING 0, 0 active statements), through
  `verification/screener/jobs/run_migration.sh` with the session's Railway account token:
  - DRYRUN job `d19c51a4` (13:21 UTC): judged on an incomplete log read, then on the same job's complete log 38/38 except
    the PostgreSQL 18 NOT NULL rows (ERRORS M372); the runner and the checker fixed; DRYRUN again, job `4b4ef869`:
    `VERDICT PASS 38/38`.
  - APPLY attempts 1 and 2 stopped before any job ran (`SET_FAILED`, then the runner guard's `DEPLOYMENT_LIST_FAILED`:
    connections to backboard.railway.com closed mid-request); records `migration20261106_001_apply_attempt{1,2}_*.run.txt`.
    A manual `DATABASE_URL` set for the diagnosis was removed and checked gone.
  - APPLY job `f79b4ca1`: `VERDICT PASS 23/23`; `DATABASE_URL` removed from orc-test-runner (VAR_REMOVED, read back 0).
  - Read back through pgweb catalogs: the table and its three indexes; `edge_bff_runtime` SELECT/INSERT/UPDATE/DELETE
    only; PUBLIC none; pgweb itself cannot read the table (by design). `APPLIED.sha256` gains the file.
- `scripts/provision_edge_bff_login.py` holds the table to exactly these grants once it exists, and now refuses any
  PUBLIC privilege on an EDGE table (QA round 3, L6; none live).

## 2026-11-05 — Feature 01 queue claimed per ticker (EXEC-UNIVERSE-BROKER L3)

- **User:** "Untuk point nomor 4 OK --> masukan exec. Inspect database. Ensure keputusan diambil dari code inspection
  rather than from memory. Jalankan. Go" (2026-11-05).
- **Why:** each queue item refreshed its row plus the 120 following and the function reads the whole history
  (`20260912_001` lines 258-263, 326-332), so a new ticker's 900 rows meant about 900 full-history loads (ERRORS M350).
- **Code:** `apps/feature-01-worker/worker.py` (commit `83a35f5d`, deployment `14c9b639` SUCCESS 15:46 UTC): one claim
  takes every due item of one ticker; one item keeps `refresh_feature_01_stock_daily(price_date, ARRAY[ticker])` and the
  121-row check; several items call `(NULL, ARRAY[ticker])` once and check every row of the ticker; one SUCCESS log per
  item. The SQL routines are unchanged (the INDEX bootstrap clones the refresh function, `20261025_011`).
- **Test:** `apps/feature-01-worker/test_worker_db.py` on a scratch database built from the real migrations: 1,200
  items of 3 tickers in 3 claims, Feature 01 equal to a from-scratch refresh; a two-date correction; the single-item
  path (121 rows); a re-ingestion during a claim (that item stays PENDING, the others DONE); a failure (all items FAILED,
  nothing written, then retried).
- **Migration:** `20261105_005_feature01_queue_per_ticker.sql` (catalog text only: Table_Catalog update_rule of
  `Feature_Calculation_Queue` and `Feature_Calculation_Log`), DRYRUN and APPLY 2026-11-05 15:44-15:45 UTC, sha256
  `9818805e…`, read back. Live before the change: queue 102,247 DONE (905 tickers), 0 open; Feature_Status 904 SUCCESS.
  Logs: `verification/feature01_l3/`.

## 2026-11-05 — IDX_Broker_Summary: codes not four letters, 2026-09-01 … 11-03; IHSG INDEX rebuilt (EXEC-UNIVERSE-BROKER S3)

- User: "Ok jalankan, kabari kalau sudah beres" (2026-11-05), after the check report.
- Source: Stockbit (`scripts/broker_longcodes/longcode_broker.py`, from the cloud session; user choice "A"). Codes found
  broker-first (112 brokers × 6 filters × 46 dates), rows ticker-first with the loader's own fetch (6 filters per
  code-day); both sources equal on every key.
- Check: 46 dates, 646 codes (626 structured warrants, 12 warrants, 7 rights, R-LQ45X), 18,788 code-days, 73,938 rows;
  0 duplicate keys, 0 empty required columns, 0 differences between the sources, 0 held back.
- Upload (`scripts/broker_longcodes/upload_job.py`, `verification/universe_broker_s3/upload_*.log`): DRYRUN, then APPLY:
  73,938 inserted, 0 same, 0 different (no stored row touched); read back 73,938 rows, 646 codes, 46 dates, `buy_freq`
  on every row. `broker_summary_date_quality` 2026-09-01 … 11-03: COMPLETE on all 46 dates.
- IHSG INDEX tables rebuilt with stockbit-updater's step (`verification/universe_broker_s3/index_job.py`, S2 universe
  cross-check): F05/F02 587,012 rows, F03/F06 7,266, F01/F04 2,134; Feature 05 INDEX totals equal the source on 46 of 46
  dates 2026-09-01 … 11-03 (1,762 s). Postgres restarted by the job afterwards (14:44 UTC).
- Feature 02/03/05/06 per ticker unchanged: the codes are outside the universe (S2).

## 2026-11-05 — broker Features universe-only; price no-trade columns (EXEC-UNIVERSE-BROKER S2, P2)

- User go 2026-11-05: "S2 P2 P3 bisa dijalankan." DRYRUN then APPLY via orc-test-runner
  (`verification/universe_broker_s2p2/migration_*.log`):
  - `20261105_002_broker_features_universe_only.sql` (sha256 `59c08dd0…`): `refresh_feature_05` writes and deletes only
    tickers of `IDX_Stock_Universe`; rows of other codes already stored (F06: 287,543 rows of 3,058 codes not four
    letters up to 2026-08-31; 258,735 rows of 225 four-letter codes) stay and are no longer refreshed. `Table_Catalog`
    `update_rule` of F02, F03, F05, F06 extended.
  - `20261105_003_price_no_trade.sql` (sha256 `9e0a9b36…`): `Monitoring_Price_ALL` `no_trade_symbols`,
    `no_trade_symbol_list`, `no_trade_contradicted`; count rule `missing_symbols + no_trade_symbols = queried_symbols -
    updated_symbols`; 3 `Column_Catalog` rows.
- Read back: the function body reads the universe; 4 catalog rules carry the S2 sentence; 3 columns with defaults;
  163 of 163 existing monitoring rows satisfy the new count rule.
- `DATABASE_SCHEMA.md` regenerated (105 tables, `terminal_publish_signal` added; `Database_Table_Status` refreshed,
  `verification/universe_broker_s2p2/schema_apply.trimmed.log`).

## 2026-11-05 — terminal_publish_signal (EXEC-PUBLISH-FLOW S1)

- Migration `20261105_001_terminal_publish_signal.sql` (sha256 `493b183a…`): DRYRUN, then APPLY 04:55 UTC via
  orc-test-runner (`verification/publish_flow/migration_apply.log`).
- Read back:
  - 9 columns;
  - `terminal_market_reader` SELECT on the table and on `Monitoring_Stockbit_Update`; an INSERT as that role is refused;
  - `Table_Catalog` 1 row, `Column_Catalog` 9 rows.
- Written by telegram-monitor only (role `postgres`); read by terminal-publisher.

## 2026-11-03 — Stockbit round c990db81: broker 2026-11-03, Features, INDEX, events (EXEC-BROKER-1103)

- User: "jalankan broker dan event", then "Sekarang lah." (B6 exception). stockbit-updater deployment `25210647`,
  round `c990db81` APPLY SUCCESS 12:32-13:35 UTC (token expiry 2026-11-04 10:53 UTC, value never stored).
- Broker: `IDX_Broker_Summary` 2026-11-03: 23,244 rows, 863 symbols, 89 brokers, `buy_freq` filled on every row.
  `broker_summary_date_quality` INCOMPLETE for 2026-10-30, 11-02 and 11-03: no non-stock symbols (warrants/rights), the
  importer loads stocks only (ERRORS M218, user decision open).
- Features: F05 23,244 rows, F02 23,244 rows, F03 and F06 994 rows on 2026-11-03 (863 tickers; 1,686.6 s).
- INDEX (IHSG): incremental from 2026-11-03, overlap 2026-10-27…10-31 validated (52,863 comparisons); F02 201, F03 3,
  F05 201, F06 3 rows written, 0 deleted; F01-F06 INDEX newest 2026-11-03.
- Events (`sbev-20261103T132104Z-e0774f`): corporate action pulled 19,308 (7 new, 4,597 changed, 0 removed); insider
  pulled 104,676 (253 new, 434 changed, 3 removed = `source_removed_at`); `idx_event_annotation` 123,984 rows.
- Read back from Postgres (pgweb) 13:36 UTC. Postgres restart refused at 13:38 UTC (postgres-memory-cron due 13:45 UTC);
  done after the margin (RAILWAY_CHANGELOG).

## 2026-11-03 — Read grants: publisher on the INDEX broker table, pgweb on EDGE job states (EXEC-IHSG-FLOW, EXEC-PG-RESTART-CRON)

- User: "ok jalankan perbaikan" (2026-11-03), after ERRORS M343.
- `20261103_001_pgweb_read_edge_jobs.sql` (sha256 `a4e029de…`): `GRANT USAGE ON SCHEMA edge_bff TO pgweb`,
  `GRANT SELECT (state, updated_at) ON edge_bff.jobs TO pgweb` (the M340 guard of `scripts/restart_postgres.py`).
- `20261103_002_terminal_reader_broker_index.sql` (sha256 `cc0b2198…`): `GRANT SELECT ON
  public."Feature_05_Foreign_Domestic_Broker_Detail_INDEX" TO terminal_market_reader` (terminal-publisher, M343).
- APPLY in one `migration_job.py` run on orc-test-runner (`JOB_EXIT 0`, `VAR_REMOVED`). Probes under the roles:
  `terminal_market_reader` reads the INDEX table (max 2026-11-02; IHSG 2026: 41,595 rows) and Feature 05 (max
  2026-11-02); `pgweb` reads job states (0 active) and is refused `input` ("permission denied for table jobs").
- No table, column or row changed; no catalog change (grants only).

## 2026-11-02 — Tool_Catalog research_web v5 (EXEC-WEB-LIST, ERRORS M339)

- Migration `20261102_001_round_af_tool_catalog.sql` (sha256 `deec1962…`), generated by
  `scripts/generate_tool_catalog_migration.py` round_af: research_web v5 (argument `several`; event dates may set an
  event study's dates), inactive like every orc row.
- DRYRUN `71edf34b` (rollback), APPLY `3bf59b53`. Read back: research_web v1–v5, v5 with `several` in its input schema.

## 2026-11-02 — Feature 04 obligasi pulih dari koreksi M324 (EXEC-F04-BONDS, ERRORS M336)

- **Job:** `verification/feature04_bonds/repair_job.py` di `orc-test-runner` (dry `c7e584ec`, write `d6165d66`), dengan
  worker dan mesin ter-deploy (`feature04-v3-smi14-5-5-th40-talib0.6.8-c0.6.4`, state `feature04-state-v3`).
- **Ditulis:** `Feature_04_Technical_Indicator` `asset_type='bonds'` hanya sejak tanggal kotor tiap obligasi:
  9 seri ID sejak 2026-10-05 (21 baris), ID01Y dan ID25Y sejak 2026-10-12 (16), 13 seri AS sejak 2026-10-21 (8); 0
  baris dihapus. Baris sebelum tanggal itu tidak ditulis; seluruhnya sama persis dengan hitungan penuh (dry run).
  `Feature04_Calculation_State` 7 titik simpan per obligasi.
- **Status:** `Feature04_Calculation_Queue` 24 obligasi diantrekan ulang lewat `enqueue_feature04_group` dan
  diselesaikan worker. Dibaca ulang (`def3015f`): 24 DONE, `Feature04_Column_Status` obligasi 1.224 SUCCESS, Feature 04 =
  harga terakhir (ID 2026-11-02, AS 2026-10-30).

## 2026-11-02 — Broker summary 2026-11-02, Feature 02/03/05/06, INDEX, events (token user kedua hari itu)

- **Sumber:** Stockbit, token user (tidak disimpan), `stockbit-updater` deploy `97a79807`, putaran APPLY `6461d855`
  SUCCESS 15:40–16:51 UTC.
- **`IDX_Broker_Summary` 2026-11-02:** 23.459 baris, 866 saham aktif, 0 anomali (`date_committed`).
- **Fitur:** F05 23.459 baris; F02 23.459 dan F03 992 (866 ticker); F06 992. INDEX Feature 01–06 sampai 2026-11-02
  (`index_done`; F01/F04 INDEX tertinggal sebelumnya, ERRORS M337). Event dimuat ulang.

## 2026-11-02 — Broker summary 2026-10-28…10-30, Feature 02/03/05/06, INDEX, events (EXEC-BROKER-1102)

- **Sumber:** Stockbit, token user (tidak disimpan), service `stockbit-updater` deploy `d4f728eb`, putaran APPLY
  `f2eed7db` SUCCESS 07:41:09–09:02:41 UTC (`Monitoring_Stockbit_Update`).
- **`IDX_Broker_Summary`:** dibaca ulang; frekuensi terisi di semua baris; 89 broker per tanggal.

  | Tanggal | Baris | Saham aktif | Tanpa frekuensi |
  |---|---|---|---|
  | 2026-10-28 | 23,261 | 863 | 0 |
  | 2026-10-29 | 23,031 | 864 | 0 |
  | 2026-10-30 | 23,089 | 862 | 0 |

  - `broker_summary_date_quality`: ketiganya INCOMPLETE dengan alasan yang sama seperti semua tanggal sejak 09-01, yaitu
    simbol non-saham tidak dimuat (M218, OPEN).
- **Feature (dibaca ulang, semua sampai 2026-10-30):**

  | Tabel | Baris tanggal baru | Keterangan |
  |---|---|---|
  | F05 | 69,381 | = sumber |
  | F02 | 23,261 / 23,031 / 23,089 per tanggal | = sumber; 878 ticker, 1.550 s |
  | F03 | 2,934 | |
  | F06 | 2,934 | 878 ticker |

  `refresh_plan` (DIFF semua tanggal) 368 s.
- **INDEX (IHSG):** incremental 547 s. Feature 1-6 terbaru 2026-10-30. Baris baru: F02 dan F05 INDEX 591, F03 dan F06
  INDEX 9.
- **Event:** run `sbev-20261102T084812Z-7eed75`.

  | Tabel | Ditarik | Baru | Berubah | Dihapus |
  |---|---|---|---|---|
  | Corporate action | 19,288 | 28 | 4,633 | 6 |
  | Insider | 104,398 | 362 | 26 | 1 |

  `idx_event_annotation` 123,686 baris.
- **Biaya terukur:** 50 menit pertama sekitar USD 0,06 (Postgres CPU 18 vCPU-menit, memori sekitar 4 GB). Memori Postgres
  naik dari 0,6 ke 4 GB (cache halaman, M319); restart terencana dijadwalkan sesudah rangkaian cron hari ini.

## 2026-11-01 — EXEC-FI-TERMINAL S0: the terminal reader may read the fixed-income tables

- Migration `20261101_003_terminal_reader_fixed_income.sql` (sha256 3856491a…e583) on orc-test-runner: DRYRUN
  `030579f4`, APPLY `a5b758f5` (`JOB_DONE MIGRATION APPLY`). `GRANT SELECT` on `Price_Fixed_Income` and
  `Universe_Fixed_income` to `terminal_market_reader` (before: false for that role, `terminal_publisher_login` and
  `terminal_api_login`, read 2026-11-01).
- Read back in the APPLY job: `has_table_privilege` true on both tables for all three roles. Log:
  `verification/fi_terminal/migration/apply.log`. No table, column or row changed; no catalog row changed.
- Reader check: the publisher's `fixed_income` run read both tables (24 bonds, 552 files) and its verify found 0
  mismatches against SQL (RAILWAY_CHANGELOG 2026-11-01, EXEC-FI-TERMINAL).

## 2026-11-01 — EXEC-FI-DATE: fixed-income date rule PROVIDER_SESSION_START (ERRORS M323); correction dry run (M324)

- Migration `20261101_002_fixed_income_session_start.sql` (sha256 cf3a5308…), DRYRUN then APPLY on orc-test-runner:
  - guard: every enabled market has `provider_session` and `provider_timezone_name`;
  - `Fixed_Income_Market_Schedule.source_date_mapping` CHECK accepts `PROVIDER_SESSION_START`; ID and US set to it;
  - column comment and `Column_Catalog` row updated.
  - Read back: ID `PROVIDER_SESSION_START` America/New_York 1700-1700; US `PROVIDER_SESSION_START` America/New_York
    1900-1730. Logs: `verification/fixed_income_audit/migration/`.
- `Price_Fixed_Income` correction (M324), DRYRUN only so far (`verification/fixed_income_audit/correct_job.py`, three
  source pulls per series with the ingest client): 153 rows to write (97 corrected, 56 added), 0 to delete; US10Y yield
  history left as stored. Nothing written; APPLY waits for the user's look at `CORRECTION_LIST.md`.
- APPLY 2026-11-01 (user "1. OK"), limited to the approved list (153 keys) with a size guard:
  - 11:14 UTC refused by its guard, nothing written: three pulls of TVC:US10Y yield all returned the source's other
    2016/2018/2021 history (719 upserts, 5 deletes outside the list);
  - 11:17 UTC job `a8296963`: 152 rows written and verified, 0 deleted, one transaction under the markets' run locks;
    read back through pgweb, all 152 equal the list. ID20Y yield 2026-10-27 not written (the source is back to the
    stored bar). Feature 04 is enqueued by the table's own trigger for the changed price rows.

## 2026-11-01 — EXEC-INTRADAY-FEATURES C1: intraday change record, shared bars per year, intraday files in the rack

User decisions 2026-11-01 (EXEC.md EXEC-INTRADAY-FEATURES C7): "Opsi 1, 4A, 2A dan 3A ok"; go "Kenapa kita nggak
langsung deploy saja?"; runner "A".

- **Migration** `20261101_001_intraday_publish.sql` (sha256 `d4e40f39…`; generated by
  `scripts/onboarding/build_intraday_publish_migration.py`).
  - DRYRUN job `4bb5fb50` (`verification/intraday_publish/migration_dryrun.log`): Feature 01 1h for BBCA, PBSA and AALI
    from 2026-10-01 rewrote 447 rows with the same md5 (`a1482a56…`) before and after the function change; the merge
    keeps the earliest bar; `terminal_market_reader` reads the bars, the quality table, the change record and the
    exchange zone; a series read is an index scan of 1 ms.
  - APPLY job `614ce03a` (`migration_apply.log`), read back: function body calls `intraday_bars_per_year`, grants true,
    catalog rows 1 + 4, `related_functions` updated.
  - It creates `intraday_bars_per_year(text)` (one definition, used by `refresh_feature_01_stock_intraday` and the
    publisher: 5m 16017, 15m 5652, 1h 1766, 4h 504) and `intraday_publish_change` (ticker, timeframe, changed_from,
    changed_at; IHSG included).
- **Writer:** `apps/idx-price-cron/intraday_update.py` `write_rows` upserts the change record in the same statement as the
  bars (earliest changed bar kept for 14 days). Its first live run is 2026-11-02 (S4).
- **Data in storage (`terminal-display`):** `intraday/{ticker}/{tf}-archive` and `{tf}-<period>` (month for 5m and 15m,
  year for 1h and 4h), manifest `intraday`.
  - Full publication 2026-11-01 08:35-08:40 UTC (run `e9255933`): 3,380 series, 6,706 files, 125.4 MB, 840 tickers.
  - Data through 2026-10-30.
  - `verify` against SQL (rows, first and last bar, sum of closes): 5 rehearsal tickers 123 files and 31 tickers
    (IHSG and 30 random) 743 files, 0 mismatches (`verification/intraday_publish/pub_verify*.log`).
- **Not changed:** the daily tables, Feature 01/04 intraday rows (identical output), the AI catalogs beyond the rows
  above.
- **`DATABASE_SCHEMA.md`** regenerated by `sync_database_schema.py` on the runner (job `3041459e`, 09:10 UTC): 104
  tables, the `Database_Table_Status` row of `intraday_publish_change` inserted, nothing else changed.

## 2026-10-31 — EXEC-INTRADAY-FEATURES: Feature 01 and Feature 04 per intraday bar (5m, 15m, 1h, 4h)

User go 2026-10-31: "D1 - A / D2 - A / D3 - W1 / D4 OK", then "Go" (EXEC.md EXEC-INTRADAY-FEATURES).

- **Migration** `20261031_004_intraday_features.sql` (sha256 `2c092f85…`; generated by
  `scripts/onboarding/build_intraday_feature_migration.py` from `features/feature04/engine.py` and the active daily
  Feature_Catalog rows). DRYRUN with probes, then APPLY, read back. It creates:
  - `Feature_01_Stock_Intraday` and `Feature_04_Technical_Indicator_Intraday`: partitioned by timeframe, key
    `(ticker, timeframe, bar_time)`, the daily IHSG guard on every partition, pattern codes as smallint, no
    `trade_date`, `asset_type`, `calculation_version`, `sector` or `industry`;
  - `feature04_intraday_state` and `intraday_feature_queue`;
  - `refresh_feature_01_stock_intraday(text,text[],timestamptz)`;
  - catalog rows: Table 4, Column 102, Feature 31 + 56, Relationship 3;
  - `pgweb_reader` grants.
- **Formulas:** the daily ones with one period = one bar.
  - Feature 01 annualises with `bars_per_year` = 252 × the mean IHSG bars of COMPLETE sessions (5m 16,017; 15m 5,652;
    1h 1,766; 4h 504), stored per row.
  - Feature 04 is the unchanged engine through synthetic daily dates (`apps/idx-price-cron/intraday_features.py`).
- **Backfill:** orc-test-runner, 8 processes, 2026-10-31 15:42-16:13 UTC, 0 failures.
  - Each table holds 15,334,463 rows: 4h 2,186,601; 1h 4,526,293; 15m 4,330,654; 5m 4,290,915.
  - 3,376 series states.
  - Sizes: Feature 01 4,276 MB, Feature 04 5,094 MB; database 44 → 53 GB.
- **Verification** (`verification/intraday_features/README.md`):
  - dry-run equality of a partial and a full Feature 01 run;
  - independent recomputation of 20 series (5 per timeframe; liquid, illiquid, rescaled), every column, all PASS;
  - `audit_feature_catalog_semantics.py` PASS (592 definitions, 14 Feature tables).
- **`Database_Table_Status`** refreshed (103 tables) and `DATABASE_SCHEMA.md` regenerated.
- Not exposed to the AI (no AI role grant); daily calculation from 2026-11-02 in `idx-intraday-cron`.

## 2026-10-31 — EXEC-INTRADAY-IDX: intraday bars of IDX stocks and IHSG (5m, 15m, 1h, 4h), new tables

User go 2026-10-31: "1A 2OK 3semua 4 no, ini ingestion saja ke table baru seharusnya tidak berpengaruh"; "Lanjut 1-4"
(EXEC.md EXEC-INTRADAY-IDX).

- **Migrations** (`migration_job.py`, DRYRUN then APPLY, read back):
  - `20261031_001_price_stock_idx_intraday.sql` (sha256 `9aa44310…`): `price_stock_idx_intraday`, partitioned by
    timeframe, key (ticker, timeframe, bar_time), OHLC check; `price_stock_idx_intraday_quality`;
    `remark_intraday_sessions`; catalog rows; `pgweb_reader` grants. The first rehearsal caught `round(double, int)`.
  - `20261031_002` (`98351d0c…`): the quality baseline counts sessions that did not fail.
  - `20261031_003` (`d0c5365f…`):
    - expected stocks from the daily table;
    - `BEFORE_DEPTH` before the derived depth start;
    - Friday class;
    - IHSG bar check;
    - catalog text on the pre-opening auction and the volume share.
- **Source and load:** TradingView websocket, unauthenticated, `apps/idx-price-cron/intraday_update.py --mode
  backfill` on orc-test-runner, 2026-10-31 12:46-13:09 UTC. 845 symbols per timeframe, 0 fetch errors, 0 bars refused
  by the OHLC check, 0 series re-adjusted:

  | Timeframe | Bars | Size | Depth from the source (liquid stocks) |
  |---|---|---|---|
  | 4h | 2,189,886 | 315 MB | from 2020-01-02 (cut by `--since`) |
  | 1h | 4,532,657 | 647 MB | 2023-01-02 |
  | 15m | 4,335,986 | 691 MB | 2025-11-03 |
  | 5m | 4,296,151 | 610 MB | 2026-07-06 |

  Illiquid stocks reach further back: the limit is bars, not dates. Total 15,354,680 rows, about 2.3 GB.
- **Quality after 003:** `INCOMPLETE` 16 (4h), 13 (1h), 11 (15m), 5 (5m) sessions, the same source-gap dates in every
  timeframe plus the IHSG gaps (ERRORS M315).
- **Verification:** two read-only reviews (integrity, calendar, and the daily cross-check: close 99.95 % equal outside
  corporate-action scale and closing-auction ticks; auction change on 2024-12-09). Evidence in
  `verification/intraday_design/`.
- **Daily load:** cron `idx-intraday-cron` from 2026-11-02 (RAILWAY_CHANGELOG).
- Not exposed to the AI, not published to the rack, no Feature table.

## 2026-10-31 — EXEC-PRICE-GAP-0917: prices of 2026-09-17/18, six stocks on TradingView's scale, Feature 01/04

User go 2026-10-31: "1. Go 2. S7 go", "Lanjut 1-4, dan jalankan harga 17-18 Sep sekarang"; PBSA 2026-10-08 "Harga
asli ÷ 2 (Recommended)" (EXEC.md EXEC-PRICE-GAP-0917).

- **Prices** (`Price_Stock_Indonesia_IDX`; source TradingView, `adjustment: splits`; jobs on orc-test-runner):
  - **2026-09-17 and 2026-09-18:** `price_update.py --mode manual` (Monitoring_Price_ALL MANUAL, Telegram accepted).
    832 and 830 symbols; 13 and 15 stocks had no candle (no trade).
  - **AHAP, BUVA, ENRG, FORU, PBSA, VKTR:** every stored row replaced with TradingView's candle of the same date, after
    a per-stock check (one constant ratio up to the ex-date, 1 after): 2,084 + 1,594 + 2,129 + 1,781 + 1,848 + 795
    rows. The old ratios, from which the original prices follow, were 1.219401, 1.130269, 1.354234, 19.504203, 2 and
    1.33192. PBSA 2026-10-08 = the stored candle ÷ 2 (ERRORS M313). Read back in the same transaction: every row
    equal to the written values.
- **Feature 01:** recomputed by `feature-01-worker` from its queue (the same live `refresh_feature_01_stock_daily`):
  2 new rows per stock, rows from 2026-09-17, and the six stocks in full.
- **Feature 04:** `feature-04-worker` stopped (deployment `bfbe6389`), then `verification/price_gap_0917/jobs/f04_job.py`
  with the worker's own code:
  - 844 queue rows DONE (18 after a corrected rerun, ERRORS M316);
  - rows from 2026-09-17, the six in full;
  - checkpoints rebuilt; the worker redeployed (`7ffb6596`).

  Read back: rows 2026-09-17 = 831, 2026-09-18 = 829, and an independent recompute of 30 stocks differs only in the 29
  old candlestick flags of M314.
- **Formula consistency before the run** (read-only):
  - Feature 01: the function's SELECT reproduced 1,305,848 stored rows of 826 stocks, 0 differences.
  - Feature 04: engine reproduced 30 stocks except old candlestick flags (M314); rebuilt checkpoints identical to the
    stored ones (BBCA, TLKM).
- Evidence: `verification/price_gap_0917/` (scans, scripts, jobs).

## 2026-10-16 — Tool_Catalog round Y (EXEC-1018B Fase 2, E1, E6, E9)

User: "1. OK 2. Skip E10 3. OK 4. Otomatis 5. OK … Jalankan." (EXEC-1018B, 2026-10-16).

- **`20261016_002_round_y_tool_catalog.sql`** (generated by `scripts/generate_tool_catalog_migration.py round_y`):
  export_result v6 (arguments `data_request` and `need_id`: the rows a data request delivered; a supporting table by
  its ref, rebuilt from the stored code after 30 days and exported only on an exact match; input sheets in an XLSX of a
  result) and complete_analysis orc-v4 (a name emitted again replaces the earlier output, `replaced_outputs`). Rows
  inactive like every market-ai-orc row.
- Applied by the temporary `mmig-job` (DRYRUN `cc9dee4f` rolled back, APPLY `e32add87` committed; service deleted and
  read back absent). sha256 `af57a9accb62ada2` (`APPLIED.sha256`).
- Read back by the job after APPLY: `Tool_Catalog` 157 → 159 rows; export_result v6 and complete_analysis orc-v4
  present and inactive.
- No schema change: supporting tables are rows of `AI_conversation_output` with `output_type` `SUPPORT` (a free text
  column), deleted by market-ai-orc after 30 days (`ResultStore.purge_support`); the data record keeps their name,
  checksum and lineage for the rebuild.
- Part A: catalog metadata and conversation results only, no market data; no gap.

## 2026-10-16 — Tool_Catalog round X (EXEC-1018B Fase 1, U6 and E5)

User: "5. OK … Jalankan." (EXEC-1018B, 2026-10-16).

- **`20261016_001_round_x_tool_catalog.sql`** (generated by `scripts/generate_tool_catalog_migration.py round_x`): the
  next version of the 21 tools whose arguments carry a value limit (submit_data_need_spec v15, check_research_feasibility
  v7, run_python v9, inspect_session v3, get_session_output v3, get_lineage v2, export_result v5, query_metric v3,
  find_web_fact v3, prepare_data_bundle v4, open_analysis_session v4, complete_analysis orc-v3, lookup_reference v3,
  check_references v4, research_web v3, read_conversation_memory v2, attach_data_bundle v2, get_dimension_values v4,
  search_values v2, get_method_guide v2, run_research_code v3): the limits the arguments are validated against (items,
  characters, ranges, patterns) are written into the argument descriptions the model receives (U6); query_metric takes
  up to 100 entities (E5). Every row inactive like every market-ai-orc row.
- Applied by the temporary `mmig-job` (DRYRUN `12318567` rolled back, APPLY `7d8fdc28` committed; service deleted and
  read back absent). sha256 `9e8388fca544473f` (`APPLIED.sha256`).
- Read back by the job after APPLY: `Tool_Catalog` 136 → 157 rows; the 21 new versions above present, inactive, each
  input schema holding "Limits:". The migration's own verify block passed before COMMIT.
- Part A: catalog metadata only (tool contracts), no market data; no gap.

## 2026-10-15 — Entity names and aliases; Tool_Catalog round_w: search_values (dev)

User: "Next lanjutkan tanpa minta saya naikan limit" (go for EXEC-IMPL-1016 Fase 2–5); O1 matching "Alias + persis +
potongan", no `pg_trgm` (EXEC-IMPL-1016 Fase 3, M164).

- **`20261015_014_entity_names_and_aliases.sql`** (schema):
  - `AI_column_catalog.entity_name boolean NOT NULL DEFAULT false`, true for the display-name column of the four static
    reference tables: `IDX_Stock_Universe."Company Name"`, `IDX_Stock_Universe_History."Company Name"`,
    `IDX_Broker_Profile.broker_name`, `IDX_Broker_Profile_History.broker_name`. The SQL Governor derives names and
    generated aliases (initials of a name of three words or more, the name without its legal form) from these columns
    at run time; nothing generated is stored.
  - New table `AI_entity_alias` (curated MANUAL and FORMER_CODE aliases; PK table, column, folded alias, code; CHECK on
    the alias type, the folded form and the upper-case code). Empty at creation. SELECT for `market_ai_sql_reader`,
    `market_ai_catalog_reader` and `pgweb_reader`; no write grant; PUBLIC revoked.
  - `Table_Catalog` row for `AI_entity_alias`; `Column_Catalog` rows for its 9 columns and for
    `AI_column_catalog.entity_name`.
- **`20261015_015_round_w_tool_catalog.sql`** (generated by `scripts/generate_tool_catalog_migration.py round_w`): the
  first row of `search_values` v1 and `get_dimension_values` v3 (an entity's code is found with search_values); every
  row inactive like every market-ai-orc row.
- Applied by the temporary `mmig-job` (DRYRUN `a32618c9` rolled back both, APPLY `943e8009` committed both; service
  deleted and read back absent). sha256 `52ad072e00ac4e52` and `7993fe6c43adf4f0` (`APPLIED.sha256`).
- Read back by the job after APPLY: the `entity_name` column present and true on exactly the four columns above;
  `AI_entity_alias` present; `market_ai_sql_reader` SELECT yes, INSERT no; `market_ai_catalog_reader` SELECT yes;
  `Table_Catalog` 1 row, `Column_Catalog` 9 + 1 rows; `get_dimension_values` v3 and `search_values` v1 present and
  inactive, v1/v2 rows unchanged. Each migration's own verify block passed before COMMIT.
- Part A: `AI_entity_alias` is catalog metadata, not market data for the AI (no time, unit or grain rule applies). It
  is the mapping table of A1.2 for codes that differ from what users write; its codes are upper-case and trimmed by
  CHECK. No gap to settle.

## 2026-10-15 — Tool_Catalog round_v: text values in a scope are stored values (dev)

User: "Ok jalankan" (EXEC-IMPL-1016 Fase 1.3, O1 early, M164). **`20261015_013_round_v_tool_catalog.sql`**
(generated by `scripts/generate_tool_catalog_migration.py round_v`): `submit_data_need_spec` v14 (every text value in a
scope is a value stored in its column; tickers the user named go in the scope as written) and `get_dimension_values`
v2 (its first sentences say an entity column or a dated table is refused); every row inactive like every market-ai-orc
row. Applied by the temporary `mmig-job` (DRYRUN `22fed3c9` rolled back, APPLY `d6b97919` committed; service deleted
and read back absent), sha256 `25aa2995ce9bd563` (`APPLIED.sha256`). Read back by the job: `get_dimension_values` v2
present, inactive, its purpose holding the new sentence; v1 rows unchanged; the migration's own verify block
confirmed both new rows and both contract sentences before COMMIT. No table, column or data change; Part A
does not apply.

## 2026-10-15 — Tool_Catalog round_u: attach_data_bundle (dev)

User: "Ok jalankan" (EXEC-IMPL-1015 Fase 4, PLAN 14). **`20261015_012_round_u_tool_catalog.sql`** (generated by
`scripts/generate_tool_catalog_migration.py round_u`): the first row of `attach_data_bundle` v1 (feature flag
`AI_ENABLE_SESSION_ATTACH`), `submit_data_need_spec` v13 (`attach_to_session_id`) and `run_python` v8 (one sentence on
attaching); every row inactive like every market-ai-orc row. Applied by the temporary `mmig-job` (DRYRUN `a6279ebe`
rolled back, APPLY `6570ecd5` committed, service deleted and read back absent), sha256 `558a010f7a4a9cd1`
(`APPLIED.sha256`). Read back through pgweb: the three rows present, inactive, the v13 input schema holds
`attach_to_session_id`. No table, column or data change; Part A does not apply. The sandbox's SQLite store moved to
schema 6 (`sessions.attached`) on its own at start (operational store, not PostgreSQL).

## 2026-10-15 — EXEC-BE1-2: Feature_03 total buy and sell value say what they can carry (dev)

User decision 2026-10-15: "Ok, kita update saja kolom katalog untuk 2 kolom itu ya"; go "Ok jalankan" (EXEC.md
EXEC-BE1, EXEC-IMPL-1015).
- **`20261015_011_feature03_buy_sell_identity.sql`**: text-only update of `AI_column_catalog.description` and
  `description_id` (`description_id_status` DRAFT) for `Feature_03_Stock_Broker_Daily.total_buy_value` and
  `total_sell_value`, and of the active `Feature_Catalog` v2 rows' `misuse_warning` and `validation_evidence`
  (+ `verification/feature03/BUY_SELL_IDENTITY.md`): over all brokers the two are equal by construction; from 2021
  equal on every row but four, in 2016–2020 unequal on about 7% of Regular rows because of the source; their difference
  is zero or a source gap, never demand; accumulation is read from `positive_net_value_total`, `foreign_net_value`,
  `domestic_net_value`. No schema, formula, status or data change; `documentation_status` stays VERIFIED,
  `semantic_review_status` stays CALCULATION_VERIFIED; `Column_Catalog` not edited (follows Feature_Catalog through
  `sync_database_catalog.py`). `DATABASE_SCHEMA.md` unchanged (no column or constraint changed).
- **Data measured first (pgweb, read-only):** 2,268,015 rows, 47,768 with `total_buy_value <> total_sell_value`, by
  board and year in the verification note (ERRORS M157). The earlier sample (1 of 89,933 rows since 2026-06-01) did not
  show the 2016–2020 gap.
- **Part A check:** text of existing catalog rows; Part A gains A3.15a (identities measured per year over the full
  history).
- Rehearsed on a local disposable PostgreSQL (applied once, a rerun refused by the preflight). Applied by the temporary
  service `mmig-job` (deleted afterwards, read back absent): DRYRUN `6ff1fb47` ran to the end and rolled back; APPLY
  `24184757` committed (sha256 `7ca8a7f82593a101`, `APPLIED.sha256`). Read back through pgweb: both columns carry the
  English and Indonesian identity text, DRAFT, VERIFIED; both active v2 Feature rows carry the warning and the evidence
  path, CALCULATION_VERIFIED. Feature Catalog semantic audit (the queries of `scripts/audit_feature_catalog_semantics.py`
  through pgweb; a direct connection timed out from the session): 148 active, 148 verified, 0 incomplete, 0 coverage
  mismatches, 0 missing definitions, 0 ambiguity or usage regressions.

## 2026-10-12 — EXEC-DELETE: hidden conversations in EDGE on dev

User decision 2026-10-12: "1 pakai B hanya smebunyikan di front end tapi backend bisa akses if needed", "2 Ok", "3 Ok"
(`EXEC.md` EXEC-DELETE).
- **`20261012_008_edge_bff_conversation_hidden.sql`**: adds nullable `edge_bff.conversation_ui.hidden_at timestamptz`
  (when the user deleted the conversation in EDGE; hidden from the list only). Operational schema `edge_bff` (EDGE
  sessions, jobs and UI metadata), outside the public data tables, `DATABASE_SCHEMA.md` and the catalogs, like
  `20261008_002`. No data, Orc history, result, export or audit row changes.
- **Part A check:** operational UI metadata; Part A does not apply.
- Applied by the temporary service `mmig-job` (deleted afterwards, read back absent): DRYRUN `8cae3675` rolled back
  (read back: no `hidden_at`); APPLY `9af9d306` committed (sha256 `e8cbdb79…`). Read back: `hidden_at` timestamptz
  nullable, `edge_bff_runtime` may update it, 20 rows unchanged. Checksum appended to
  `database/migrations/APPLIED.sha256`.

## 2026-10-12 — EXEC-IMPL-1012 Fase 1: method guides v8 and Tool_Catalog round R on dev

User go 2026-10-12 ("ok", `EXEC.md` EXEC-IMPL-1012, EXEC-JOINKEY and EXEC-RELEASE).
- **`20261012_006_ai_method_guides_v8.sql`** (generated, `scripts/generate_ai_method_guide_migration.py`): nine
  `AI_method_guide` rows of guides version 8 (earlier versions kept): a table emitted by a run_python that failed is
  discarded and never released; emit it again in a run that succeeds (M139 remainder).
- **`20261012_007_round_r_tool_catalog.sql`** (generated, round `round_r`): four inactive `Tool_Catalog` rows,
  `submit_data_need_spec` v12, `check_data_feasibility` v7, `check_research_feasibility` v6 (a relationship's key
  columns are the catalog's `request_key_columns`; an issue names `expected_value` where the catalog fixes the one
  valid form; G25) and `run_python` v7 (`discarded_outputs`; M139), copied from the previous versions with the
  code's input schema and purpose.
- **Part A check:** model-facing metadata; Part A does not apply.
- Applied by the temporary service `mmig-job` (`e69b0117`, deleted afterwards, read back absent): DRYRUN
  `5bf2ef8b` rolled back (read back: no version 8 guide, no new tool row); APPLY `d82ed879` committed (sha256
  `2fd44178…`, `c04f103a…`). Read back: guides version 8 with 9 rows and one guides hash next to version 7;
  `submit_data_need_spec` v12, `check_data_feasibility` v7, `check_research_feasibility` v6, `run_python` v7, all
  inactive. Checksums appended to `database/migrations/APPLIED.sha256`.

## 2026-10-12 — Feature04 compact Telegram monitor and bounded retry

- User authorized execution with `"Okay gas."` after confirming the Feature04-only
  monitoring design. Migration `20261012_004_feature04_telegram_monitor.sql`
  (`cc9768a3…bda1`) completed an intentional rollback rehearsal and was then applied to
  `lucid-patience/dev`.
- Added nullable `Feature04_Retry_Request.acknowledgement_message_id` with a nonnegative
  check. A positive ID is edited with the terminal retry result; zero records a failed
  acknowledgement send so completion can safely send a replacement.
- Added `feature04_retry_dirty_date(asset_type,ticker)`. It reads the enabled market policy
  and returns the oldest date among that ticker's latest configured final sessions (five in
  all current markets). `request_feature04_retry` now uses that exact boundary, deletes
  checkpoints on/after it, and never requests history from 2016.
- Live schema readback confirmed the new column, constraint, function, and VERIFIED column
  catalog row. Equity `AADI` and bond `ID01MY` both resolved to `2026-10-05`, exactly the
  minimum of their five latest final source dates. No formula, Feature table column, source
  row, universe membership, market schedule, or calculation version changed.
- The first temporary Bun rehearsal attempted top-level `BEGIN`/`ROLLBACK` in one SQL
  string and was rejected before execution. The corrected runner split the migration into
  statements and used `sql.begin`; rollback readback proved no object remained before the
  successful apply.
- Follow-up catalog migration `20261012_005_document_feature04_delivery_key.sql`
  (`1ff8e3f0…fd58`) passed rollback rehearsal (`48babe35-…`) and applied successfully
  (`6e7db0c4-…`). It documents that `Telegram_Notification_Log.source_execution_id` also
  carries the logical Feature04 market/date delivery key; the physical type and constraint
  remain unchanged.

## 2026-10-12 — Feature04 exact incremental state and equity finality

- User authorized execution with `"Ok jalankan."` after approving the checkpoint design.
  Migration `20261012_003_incremental_feature04_finality.sql` (`a4aa1bf5…46af9`)
  completed a full rolled-back rehearsal and was then applied to `lucid-patience/dev`.
- Added `Equity_Market_Schedule` with IDX `Asia/Jakarta` close 16:00, 60-minute finality
  delay, and five-session correction policy. Added `market_code`, provider timestamp,
  close instant, final flag, and finalization time to `Price_Stock_Indonesia_IDX`.
  Historical rows retain NULL provider timestamps; all 1,318,633 existing rows were marked
  legacy final with close/finalization evidence.
- Added `Feature04_Calculation_State` and incremental range fields on the attempt log.
  Enqueue invalidates checkpoints on/after the changed source date; a completed queue starts
  at the new dirty date. Telegram retry keeps the failed dirty range instead of asking for
  source minimum history.
- Feature definitions and table/column catalogs now state that only final sources are
  eligible and a compatible checkpoint precedes the recalculated suffix. No formula or
  output calculation version changed.
- Initial readback before state bootstrap: one enabled equity policy, 1,318,633/1,318,633
  final equity rows, zero checkpoint rows, and zero processing claims.
- The all-instrument shadow proved checkpoint/full-reference parity for 868/868 instruments
  with strict numeric tolerance and exact NULL/integer flags. State v3 also removed
  TA-Lib candlestick dependence on an unrelated old prefix by using the same fixed 15-bar
  window in full repair and incremental execution.
- Bootstrap wrote 6,076 checkpoints (868 instruments × seven retained sessions). The
  table-driven five-session activation completed 868/868 attempts, zero failures, and
  exactly five source rows per attempt. A repeat of the identical request completed with
  total `changed_rows=0`; queue readback was 868 `DONE` and checkpoint count remained 6,076.
- Evidence: `verification/feature04/INCREMENTAL_FINALITY.md` and
  `verification/feature04/incremental_finality.json`.

## 2026-10-12 — Market-specific final fixed-income closes

- User approved the Indonesia/US closing-price design and then authorized execution with
  "Ok, pls proceed." Migration `20261012_001_finalize_fixed_income_markets.sql`
  (`0b406080…b7fc`) completed a full rolled-back rehearsal before live apply.
- Added `Fixed_Income_Market_Schedule`: Indonesia uses `Asia/Jakarta`, 16:00 close plus a
  60-minute finality delay; the United States uses `America/New_York`, 17:00 close plus a
  60-minute delay. This preserves DST semantics while both Railway jobs run after the
  latest possible close in WIB.
- `Universe_Fixed_income` now owns the exact TradingView symbol and unit for every one of
  its 48 ticker/metric series. Values were initialized from the unique historical mapping;
  the migration rejected ambiguous/missing mappings. No ticker roster exists in the app.
- Added `source_bar_time`, `market_close_at`, `is_final`, and `finalized_at` to
  `Price_Fixed_Income`; added market/final/change counts to `Monitoring_Fixed_Income`.
  Live readback: 121,649/121,649 existing price/yield rows initialized as completed
  sessions, zero missing close/finalization metadata, 48/48 mapped universe series, two
  enabled market rows, and zero active Feature04 claims.
- Feature04 source reads and database triggers now require final `price`/`1D` rows. A
  recovery can replace a material source correction but an identical final candle performs
  no write and enqueues no indicator replay. Catalog definitions and finality lineage were
  updated in the same transaction.
- Evidence: `verification/feature04/FIXED_INCOME_FINALITY.md`. Recent-session source
  re-query and post-cutover Feature04 readback are recorded there after the Git/Railway
  rollout.
- Applied forward-only migration
  `20261012_002_configure_fixed_income_source_dates.sql` (`bc12e2ef…4f8a`) after rollback
  rehearsal. `Fixed_Income_Market_Schedule.source_date_mapping` stores the observed
  TradingView label convention: Indonesia current/previous business day and US next
  business day. The app selects the rule from the schedule row, without a ticker/country
  branch.
- Live re-query for 2026-10-05..09 completed 10/10 runs: every ID run verified 22/22
  series and every US run 26/26, all with zero missing. The 240 rows across price/yield now
  have `source_bar_time`, final state, and market-close evidence. An identical US recovery
  verified 26 rows with `changed_series=0`.
- All 24 affected price tickers reached Feature04 `SUCCESS`; 120/120 five-session feature
  rows exist and their close equals the final source close. Queue readback is 24 `DONE`,
  all price and Feature04 Telegram ledgers are `SENT`, and the zero-change run produced a
  `SKIPPED` Feature04 execution. Semantic audit passed 148/148 active definitions with
  57/57 Feature04 coverage; `DATABASE_SCHEMA.md` was regenerated from live introspection.

## 2026-10-11 — Feature04 governed rename and source close

- User approved physical target name `Feature_04_Technical_Indicator`, required all related runtime scripts to follow it, added `close` by `trade_date`, and requested all related documentation be updated. Applied forward migrations `20261011_008_rename_feature04_add_close.sql` (`66bceac1…babf`) and `20261011_009_complete_feature04_close_status.sql` (`3d9a1deb…f639`) after successful rolled-back rehearsals. Previously applied migrations and historical evidence remain immutable under the old spelling.
- The renamed table has 57 columns and retains primary key `(ticker,trade_date,timeframe,asset_type)`. `close DOUBLE PRECISION NOT NULL` is copied by exact ticker/date from the universe-classified equity source or fixed-income `price`/`1D` source, with finite/nonnegative checks. Formulas and engine calculation version v3 are unchanged.
- Live readback preserved 1,379,042 rows / 868 asset-ticker partitions: 1,318,633 equity rows across 844 tickers and 60,409 bonds rows across 24 tickers. There are zero NULL close values, zero equity source mismatch and zero bonds source mismatch. Old physical/catalog/relationship/constraint/index references are zero.
- Catalog coverage is 59/59 physical/column/active-feature definitions; semantic audit PASS is 148/148 active definitions across four Feature tables. The Feature01 relationship explicitly filters Feature04 to equity, and the standard governed Feature-name validator has been restored.
- Initial queue-derived readiness inserted close status for only the 25 instruments currently represented in the queue. The readback caught this immediately; migration 009 instead derives all instruments from the target and completed 868/868 successful close statuses. Total Feature04 status rows are 44,268 (`868 × 51`), with zero nonterminal queue rows.
- Post-deploy canaries replayed full history for equity `BBCA` and dynamically selected bond `ID01MY`. Both attempts finished `SUCCESS` with 51/51 outputs, zero failed columns, zero changed rows, zero close/source mismatch, and the queue returned to zero nonterminal rows.
- Evidence: `verification/feature04/RENAME_CLOSE.md` and `rename_close_validation.json`. `DATABASE_SCHEMA.md` was refreshed by read-only introspection.

## 2026-10-11 — Feature04 cross-asset fixed-income price support

- User required the same OHLC-based Feature04 metrics for `Price_Fixed_Income` price rows, an `asset_type` identity, and classification exclusively from live universe membership. Applied forward migrations `20261011_006_extend_feature04_to_bonds.sql` (`9a9e14e…4c45`) and `20261011_007_document_fixed_income_feature04.sql` (`c6ea3a00…6488`) after successful rolled-back rehearsals.
- `Feature04_Technical_Indicator` now has 56 columns and primary key `(ticker,trade_date,timeframe,asset_type)`. Existing 1,318,633 rows / 844 tickers became `equity`; new rows become `bonds` only when their ticker is in `Universe_Fixed_income`. Missing or dual universe membership raises an error. No ticker list is hardcoded.
- Added fixed-income price and monitor triggers. Only `metric_type='price'` / `Timeframe='1D'` enters Feature04. A committed `Monitoring_Fixed_Income` row binds eligible bond tickers and creates the fixed-income price notification gate; the independent fixed-income cron schedules and source data were not changed.
- Bootstrap `f04-bonds-bootstrap-20261011` completed 24/24 tickers, 60,409 rows, zero failed/partial attempts, and 1,200 successful per-column states. Final table: 1,379,042 rows across 844 equity and 24 bond tickers. Both asset classes have zero missing/extra source keys and zero classification mismatch.
- Formula invariants passed on every bond row: zero inside-bar, MACD, histogram, or Bollinger-middle mismatch; `break_swing_high` is always INTEGER 1/0; ADX14 has 648 expected warmup NULLs and EMA200 has 4,776. Feature semantic audit: 147/147 active definitions verified, Feature04 56/56 physical coverage.
- Evidence: `verification/feature04/BONDS.md` and `cross_asset_validation.json`. `DATABASE_SCHEMA.md` was refreshed from read-only introspection; fixed-income status/catalog documentation was registered without global status reconciliation.

## 2026-10-11 — Feature04 automatic per-ticker calculation and failure-only retry

- User approved the reviewed design with "Ok, jalankan" and required documentation after all Markdown files were read. Applied forward migration `20261011_005_automate_feature04.sql`, SHA256 `0293c4bb2cecf4940a72635afa466647c47d03bb0c39fccc428c978f503b6967`, to lucid-patience/dev primary Postgres after a complete rolled-back rehearsal.
- Added seven control/monitoring tables: coalesced ticker queue, per-column readiness, immutable attempt log, execution summary, execution ticker members, Telegram retry requests, and a notification outbox. Added a nullable Feature04 retry link to `Telegram_Command_Log`, four helper functions, and one relevant-change trigger on `Price_Stock_Indonesia_IDX`.
- Bootstrap readback: 42,200 `Feature04_Column_Status` rows = 844 tickers × 50 feature outputs, all `SUCCESS`; zero work queued. Existing 1,318,633 Feature04 rows and prices were not recalculated by the migration. Expected EMA200/SMI NULL availability remains successful state.
- Price changes now increment source generation per ticker and coalesce the earliest dirty date. Worker writes are fenced by generation and work revision. Automatic formula failure retries only that ticker; diagnostic column retry expands MACD, Bollinger, or SMI/swing dependencies. Telegram retry rejects healthy tickers/columns.
- Price notification ordering uses `Monitoring_Feature04.price_notification_sent_at`; terminal Feature04 outbox delivery waits for that gate. Calculation commits never depend on Telegram availability. No new database, price schedule, AI catalog/allowlist, model, or source fetch was added.
- Evidence: `verification/feature04/automation_live_readback.json` and `verification/feature04/AUTOMATION.md`.

## 2026-10-11 — Feature04 v2 and complete serial source-ticker backfill

- User requested ADX, EMA50, EMA200 and current-candle inside bar, reviewed feasibility, then instructed: "Oh ok, alright coba backfill untuk seluruh ticker yang ada di table price stock indonesia... kita jalankan per ticker ya. Mulai dari date terendah = date latest." Interpreted consistently with the prior confirmed oldest-first direction: each actual source ticker's minimum date through latest available date.
- Applied forward migration `20261011_002_extend_feature04_and_backfill_log.sql`, SHA256 `b0cd9ec8528baf0df444c8fc57980edb805d523314b585185c57a260e99d644b`, after successful rolled-back rehearsal. Appended ADX14, EMA50, EMA200 and strict inside_bar, making 46 columns. Original v1 migration and existing 22 target row payloads were preserved during DDL. All 46 v2 catalog definitions active; 42 v1 definitions retained inactive. Semantic audit PASS: 137 active/verified definitions across 4 feature tables, zero incomplete or missing physical mappings.
- Added monitoring table `feature04_backfill_log` (13 columns, PK run_id/ticker), registered in Table_Catalog and Column_Catalog. Source timestamps are incomplete, so the Feature01 attempt log was not repurposed by fabricating ingestion times. Feature04 output and its COMPLETED ticker log commit atomically; source/output hashes enable verified resume. No grants, routines, source constraints/triggers, source data, prices API call, deployed services, scheduler or AI allowlist changed.
- Serial run `96ffcd2f-74f7-4437-a002-15a6aeb4b1f9`: 844 COMPLETED ticker logs, 1,318,633 target Daily rows, 2018-01-02..2026-10-09. BBCA was first committed as a controlled 2,113-row smoke test; its resume changed 0 rows and preserved all timestamps. The main run processed the other 843 tickers and verified/skipped BBCA, covering 1,318,633 observations in 258.114 seconds. Each ticker read full chronological history and verified every stored feature/identity/version value before commit.
- Final verification: zero missing source keys, zero extra target keys, zero non-v2 rows; independent pgweb readback confirmed coverage/schema/log counts. Global source row count and fingerprint matched before DDL, after DDL, and after backfill: 1,318,633 and `-2165319481806142948543`. Per-ticker source/output SHA256 evidence stays in PostgreSQL load logs; GitHub contains aggregate metadata only.
- Expected availability: ADX14 NULL 22,788 rows (first 27/ticker), EMA50 NULL 41,356 (first 49/ticker), EMA200 NULL 166,899 (first 199 or all shorter histories), inside_bar NULL 844 (first observed bar/ticker). 145,328 strict inside bars detected. Latest EMA200 is unavailable for 11 short-history tickers; latest ADX available for every ticker. Keep NULLs; no synthetic source dates or future-candle seeds.
- Target total relation size 486,858,752 bytes at verification. Existing PK index used for a scoped BBCA/Daily/date-range EXPLAIN; no extra index added. Source-to-target key coverage proves actual available-history coverage, not authoritative holiday-calendar completeness or all-ticker freshness on the same last date.
- 21 local calculation/guard tests and both standalone applied-migration immutability checks passed. Live rehearsal verified 2,113-row COPY/UPSERT, identical rerun zero, one changed-payload update, constraints and rollback. `DATABASE_SCHEMA.md` refreshed read-only (53 public tables, target 46 columns, load log 13), without global status reconciliation or tracking changes. Evidence: `verification/feature04/FULL_BACKFILL.md`, `full_manifest.json`, `full_validation.json`, `full_independent_readback.json`, and `v2_*` artifacts.
- TradingView numerical parity and point-in-time training eligibility remain NOT VERIFIED; no model training. Ephemeral private execution sandbox destroyed after evidence capture; see RAILWAY_CHANGELOG.

## 2026-10-11 — Feature04 first-month BBCA backfill test

- User: "Ok, coba test backfill. 1 bulan saja dulu. Mari coba 1 ticker." Direction: "Dari belakang ke depan", confirmed "Ya, mulai bulan paling lama". Selected BBCA, earliest available month January 2018, output range 2018-01-01..31 in lucid-patience/dev/Postgres.
- Existing bounded Python pipeline read 22 chronological source observations and committed 22 daily rows to `public."Feature04_Technical_Indicator"` (actual dates 2018-01-02..31). Version `feature04-v1-talib0.6.8-c0.6.4`; no source fetch, schema migration, source write, full backfill, scheduler or deployed service change.
- All 42 stored columns matched recalculation (calculated_at checked for preservation rather than regenerated-value equality). Identical rerun changed 0 rows and preserved timestamps; 22 distinct keys, no duplicates. Full BBCA source and all target rows outside the approved month had matching before/after fingerprints. Independent readback through pgweb confirmed the committed result.
- Expected initial-history NULLs: SMA20/Bollinger available on 3 rows from January 29; EMA12 on 11 from January 17; RSI14/ATR14 on 8 from January 22. SMA50, EMA26, MACD, signal and histogram remain NULL throughout this 22-bar month. No fabricated earlier history or future prices were used to initialize indicators.
- TradingView numerical parity and point-in-time training eligibility remain NOT VERIFIED. Evidence: `verification/feature04/BACKFILL_BBCA_201801.md` and aggregate manifest `backfill_bbca_201801.json`; no row-by-row database mirror in GitHub. The execution sandbox was read back DESTROYED.

## 2026-10-11 — Feature04 technical indicator table and bounded Python engine

- User supplied direct execution instruction: "Create a technically correct, auditable, and XGBoost-ready feature table derived from existing Indonesian equity OHLCV data." Target exact name `Feature04_Technical_Indicator`; no source modifications, full backfill, model training, new service/database, permission change or scheduling.
- Read-only live source verification found 1,318,633 daily TradingView/IDX bars for 844 tickers, 2018-01-02..2026-10-09, reliable `(ticker,date)` grain, one Daily timeframe and one IDX symbol per ticker; no duplicates/missing/invalid/nonfinite OHLCV or weekends. Source revision timestamps are incomplete and historical adjustment vintages are unavailable.
- Applied forward migration `20261011_001_create_feature04_technical_indicator.sql` after a successful rolled-back rehearsal. Created exactly 42 horizontal columns and PK `(ticker,trade_date,timeframe)`. One table and its 42 columns/formulas are registered in the existing catalogs; one safe exact-date Feature01 relationship is registered. No grant, source dependency, source trigger, source data, deployment or schedule was changed.
- The existing catalog validator's name regex excluded the user's exact spelling. Added only the `Feature04_Technical_Indicator` exception to `public.validate_feature_catalog_target()`; physical-column and VERIFIED-table guards remain. Registered the existing routine with the affected catalogs; original definition in `verification/feature04/catalog_validator_before.sql`. New-table schema/semantic audits now use actual coverage instead of a hardcoded 91-definition total.
- Engine `features/feature04/engine.py`, bounded pipeline `pipeline.py`, reviewed definitions `specs.py`; pinned TA-Lib 0.6.8 (C 0.6.4), NumPy 2.3.5, psycopg 3.2.13. Full available per-ticker history supplies initialization; default dry-run, explicit tickers/range, bounded optional UPSERT. MACD is composed from the stored independently seeded EMA12/26, preserving `macd=ema_12-ema_26`.
- Validation: 15 local tests passed; live 3,185-bar BBCA/GOTO calculation, 6 real rows in a rolled-back UPSERT transaction (identical rerun 0 changes, changed payload 1), no duplicate keys, exact stored-value readback, bounded dry-run 14 rows. Source all-row count/fingerprint before/after DDL matched. Target remains empty (0 records), so TOP 3 is empty; no full backfill or automatic update was executed.
- TradingView formulas were reviewed; actual chart/export numerical parity and candlestick equivalence remain NOT VERIFIED. Point-in-time XGBoost eligibility remains NOT VERIFIED: prediction timestamp/horizon undefined, source availability/revisions and survivorship limits disclosed.
- Evidence: `verification/feature04/REPORT.md`, `inspection.json`, `apply.json`, `validate.json`, `calculation_validation.json`; design/mapping/DDL guide `FEATURE04_TECHNICAL_INDICATOR.md`. `DATABASE_SCHEMA.md` refreshed using read-only generator helpers, without global status reconciliation or new tracking triggers. The prepared schema synchronizer now recognizes the exact Feature04 name and its trade_date/calculated_at freshness fields; it was not used to alter live pipelines.


## 2026-10-09 — EXEC-Y Fase 4 (M119): method guides v7 and Tool_Catalog round Q on dev

User: "lanjut fase 4 dan 5 dulu" (go for EXEC-W wave B: V-f and M119).

- **`20261009_005_ai_method_guides_v7.sql`** (generated, `scripts/generate_ai_method_guide_migration.py`): nine
  `AI_method_guide` rows of guides version 7 (earlier versions kept): a session loads the tables it emitted by name,
  keeps working tables with `save_table` / `load_table`, and `event_study` and `backtest` name every table they emit.
- **`20261009_006_round_q_tool_catalog.sql`** (generated, round `round_q`): one inactive `Tool_Catalog` row,
  `run_python` v6, copied from v5 with the code's purpose (own tables and working tables).
- **Part A check:** model-facing metadata; Part A does not apply.
- Applied by the temporary service `mmig-job` (deleted afterwards, read back absent): DRYRUN `dbefb65f` rolled back;
  APPLY `d22b6dd0` committed (sha256 `b0ad15c9…`, `60d866d8…`). Read back: guides version 7 with 9 active rows next
  to versions 1–6; `run_python` v1–v6, all inactive. Checksums appended to `database/migrations/APPLIED.sha256`.

## 2026-10-09 — EXEC-Y Fase 3: Tool_Catalog round P on dev (renamed columns)

- **`20261009_004_round_p_tool_catalog.sql`** (generated, round `round_p`): one inactive `Tool_Catalog` row,
  `export_result` v4, copied from v3 with the code's input schema and purpose (`source_columns`: the source column of
  each output column copied from a source table, so a renamed column keeps its meaning and is counted in the
  completeness rows). Cause: the live check `edge_58b3a299…` renamed `Date` and `Market Board`, and both files said
  "not checked".
- **Part A check:** tool metadata; Part A does not apply.
- Applied by the temporary service `mmig-job` (deleted afterwards, read back absent): DRYRUN `0960ef9d` rolled back;
  APPLY `7d01a819` committed (file sha256 `01ecb84b…`). Read back: `export_result` v1–v4, all inactive. Checksum
  appended to `database/migrations/APPLIED.sha256`.

## 2026-10-09 — EXEC-Y Fase 3: row_presence, Indonesian column meanings, Tool_Catalog round O on dev

User decisions 2026-10-09: "E1 ok 2-4 masukan exec"; "kenapa tidak e2 let ai terjemahkan agar sesuai dengan bahasa
indonesia in default language"; "Ok untuk B semua link web hilang pindah ke source"; go "gas" (`EXEC.md` EXEC-Y).

- **`20261009_002_row_presence_and_indonesian_meanings.sql`** (schema and catalog data):
  - `AI_table_catalog.row_presence` (`DENSE`, `ACTIVITY_ONLY`, `NOT_APPLICABLE`) and `row_presence_status`
    (`INFERRED`, `REVIEWED`, `VERIFIED`), with three checks (values; status values; `NOT_APPLICABLE` exactly when
    `time_column` is NULL). Seeded from `time_column`: the five dated tables `ACTIVITY_ONLY`, the four undated ones
    `NOT_APPLICABLE`, all `INFERRED`. Evidence (read-only through pgweb, 2025-01-01..2025-12-31): Price and Feature 01
    miss trading days inside their own span for 297 of 835 tickers; Feature 03 misses days on the Nego and Tunai
    boards; Feature 02 and `IDX_Broker_Summary` hold a broker row only when the broker traded (their grain). That an
    absent row means "no activity" is inferred, not verified.
  - `AI_column_catalog.description_id` and `description_id_status` (`DRAFT`, `REVIEWED`; both NULL or both set).
    172 of 173 meanings (the one row without an English description has none) translated once by
    `deepseek/deepseek-v4.1-flash` through OpenRouter (temperature 0, reasoning low, strict JSON schema, USD 0.034),
    written into the migration for review in git; each UPDATE applies only to the English text it translated.
  - Four `Column_Catalog` rows (`PARTIAL`) for the new columns.
- **`20261009_003_round_o_tool_catalog.sql`** (generated, round `round_o`): two inactive `Tool_Catalog` rows,
  `research_web` v2 (a web value is shown without a link; its source page is in the answer's Sources panel) and
  `export_result` v3 (the XLSX definition sheet says what one row is and how complete each group is against the source
  table), copied from the previous versions with the code's purpose and input schema.
- **Part A check:** catalog metadata, not market data. A3.15 (sparse tables) now has its catalog place; Part A updated.
- Applied by the temporary service `mmig-job` (`DATABASE_URL` a reference, never printed; deleted afterwards, read
  back absent from `railway service list`): DRYRUN `32ec0e04` ran both migrations with their own checks and rolled back;
  APPLY `2aa16ea2` committed both (file sha256 `5e9acf09…`, `f9d48738…`). Read back by the job and independently through
  pgweb: nine `row_presence` rows as seeded, 172 of 173 `description_id` (all `DRAFT`), four `Column_Catalog` rows,
  `research_web` v2 and `export_result` v3 inactive. Checksums appended to `database/migrations/APPLIED.sha256`.
- Documentation refresh: the same service then ran `scripts/sync_database_catalog.py` (840 physical columns
  reconciled, 170 physical facts updated, no reviewed definition overwritten) and `scripts/sync_database_schema.py`
  (51 `Database_Table_Status` rows synchronized; tables the generator's `TABLE_STATUS_RULES` does not name, such as the
  `AI_conversation_*` tables, were written as "Unclassified / Unknown / Baseline only", the generator's default). The
  generated `DATABASE_SCHEMA.md` drops the hand-maintained sections (audit store, EDGE, earlier hand notes), so only the
  `AI_column_catalog` and `AI_table_catalog` sections were replaced from it; the rest of the file is unchanged.
  Open: give those tables their rule in `TABLE_STATUS_RULES` so a full regeneration keeps them.

## 2026-10-09 — M128b: Tool_Catalog round N on dev (readable Excel files)

- **`20261009_001_round_n_tool_catalog.sql`** (generated, round `round_n`, `scripts/generate_tool_catalog_migration.py`;
  `EXEC.md` EXEC-X, go 2026-10-09 "1 3 dan 4 - jalankan sekarang"; `ERRORS_AND_SOLUTIONS.md` M128 (b)): one inactive
  `Tool_Catalog` row, `export_result` v2, copied from v1 with the code's input schema and purpose (`column_labels`: the
  reader's column titles of an XLSX). No table, column, grant or other row changed.
- **Part A check:** tool metadata, not market data; Part A does not apply.
- Applied by the temporary service `mmig-job` (`DATABASE_URL` as a reference to the catalog database, never printed;
  deleted afterwards, read back absent): DRYRUN `8c219662` ran the migration with its own checks and rolled back
  (118 rows, 25 active, before and after); APPLY committed. Read back: 119 rows, 25 active (unchanged);
  `export_result` v1 unchanged, v2 inactive with `column_labels` in its input schema. A second run is refused by the
  migration's preflight ("already registered"). Checksum appended to `database/migrations/APPLIED.sha256`.

## 2026-10-08 — EXEC-V revision: Tool_Catalog round M on dev

- **`20261008_001_round_m_tool_catalog.sql`** (generated, round `round_m`, `scripts/generate_tool_catalog_migration.py`;
  `EXEC.md` EXEC-V decisions and implementation plan of 2026-10-08): three inactive `Tool_Catalog` rows copied from the
  previous versions with the input schema and purpose of the code: `submit_data_need_spec` v11 (`research_experiments`
  removed, stage 3 revoked), `open_analysis_session` v3 (up to four sessions per answer, opening one never closes
  another, `close_session_id` after `SESSION_LIMIT_PER_REQUEST`), `prepare_data_bundle` v3 (a part with the same
  Governor SQL whose range ends before today is reused within the conversation; `data_reuse`). No table, column,
  grant or other row changed.
- **Part A check:** tool metadata, not market data; Part A does not apply.
- Applied by the temporary service `mmig-job` (`DATABASE_URL` as a reference to the catalog database, never printed;
  deleted afterwards, read back absent): DRYRUN `af003036` passed and rolled back (115 rows, 25 active, before and
  after); APPLY `f064e342` committed. Read back: 118 rows, 25 active (unchanged); `submit_data_need_spec` v11 inactive
  without `research_experiments`, `open_analysis_session` v3 with "never closes another", `prepare_data_bundle` v3 with
  `data_reuse`, the earlier versions unchanged; a second run was refused by its preflight ("already registered").
  Checksum appended to `database/migrations/APPLIED.sha256`.
- Sandbox SQLite store (service volume, not PostgreSQL): schema version 5 kept; `bundle_bindings.aliases` is no longer
  written (stage 2 aliases removed). New bundle manifests record per partition `data_sha256`, `part_key`, the
  Governor's validator manifest and, for a reused part, `reused_from`.

## 2026-10-07 — EXEC-V stage 3: Tool_Catalog round L on dev

- **`20261007_001_round_l_tool_catalog.sql`** (generated, round `round_l`, `scripts/generate_tool_catalog_migration.py`):
  inactive `Tool_Catalog` row `submit_data_need_spec` v10, copied from v9 with the input schema and purpose of the code:
  `research_experiments`, two to four experiments of one approved hypothesis plan that read the same data, in one data
  need (offered when market-python-sandbox reports `research_multi_experiment`; EXEC-V stage 3, M110). No table,
  column, grant or other row changed.
- **Part A check:** tool metadata, not market data; Part A does not apply.
- Applied by the temporary service `lmig-job` (`DATABASE_URL` as a reference to the catalog database, never printed;
  deleted afterwards, read back absent, 17 services): DRYRUN `e6b58ee0` passed and rolled back (114 Tool_Catalog rows,
  25 active, before and after); APPLY `d69ef6b2` committed. Read back: 115 rows, 25 active (unchanged);
  `submit_data_need_spec` v10 inactive with `research_experiments` in its input schema, v9 unchanged; a second run was
  refused by its preflight ("already registered"). Checksum appended to `database/migrations/APPLIED.sha256`.

## 2026-10-07 — Wave 4 (EXEC-C, EXEC-P5): AI_conversation_run_memory and Tool_Catalog round K on dev

- **`20261006_003_conversation_run_memory.sql`**: new table `AI_conversation_run_memory` (EXEC-C; user decisions
  2026-10-06 Q1 "pakai MEMO", Q2 "BACKEND + AI"): one row per run of a server-side conversation (13 columns: `run_id`
  primary key, `conversation_id` with ON DELETE CASCADE to `AI_conversation`, `turn_request_id`, `seq` identity,
  `status`, `response_type`, `error_code`, `memo`, `content` jsonb, `sources` jsonb, `note`, `reasoning`,
  `created_at`), five check constraints (id patterns, status, sizes, JSON objects), unique index
  `(conversation_id, seq)`. `market_ai_conversation_store` may SELECT, INSERT, UPDATE and DELETE it (and still only the
  seven conversation tables); PUBLIC revoked; the Governor, catalog reader and `market_ai_orc` logins have no access.
  `Table_Catalog` row and 13 `Column_Catalog` definitions added. No existing table, row or grant changed.
- **`20261006_004_round_k_tool_catalog.sql`** (generated, round `round_k`): inactive `Tool_Catalog` rows
  `read_conversation_memory` v1 (flag `AI_ENABLE_RUN_MEMORY`), `submit_data_need_spec` v9 and `run_python` v5 (the
  merged steps and the `complete` argument, flag `AI_ENABLE_MERGED_STEPS`).
- **Part A check:** operational conversation state (memo, texts, sources, note, reasoning of a model run), not market
  data the AI reads through the catalog, so A1 (grain, entity codes, subject metadata) does not apply; the citable
  values it keeps carry their address, evidence label, units and origin as released (A3).
- Applied by the temporary service `kmig-job` (`DATABASE_URL` as a reference to the catalog database, never printed;
  deleted afterwards, read back absent): DRYRUN `6c1c460a` passed and rolled back (111 Tool_Catalog rows, 25 active,
  table absent, 334 conversations, before and after); APPLY `b46787cd` committed both in order. Read back: table with
  13 columns and 9 NOT NULL columns, primary key, foreign key, the five checks, both indexes; `Table_Catalog` 1 row,
  `Column_Catalog` 13 rows with definitions; `market_ai_conversation_store` privileges DELETE, INSERT, SELECT, UPDATE;
  Tool_Catalog 114 rows (was 111), 25 active (unchanged), the three new rows inactive; 334 conversations unchanged. A
  second run of each was refused by its preflight ("already exists" / "already registered"). Checksums appended to
  `database/migrations/APPLIED.sha256`.
- `DATABASE_SCHEMA.md`: summary row and `## AI_conversation_run_memory` section (commit `3e38660`).
- **Data (2026-10-07):** golden test batch A `ma-qa-20261007a` wrote the first rows. They were read back by the
  temporary read-only service `kread-job` (deleted afterwards):
  - 11 rows for the 11 runs of 4 conversations; q7 has 3 rows for its 2 turns (steps m4a and m4b, then turn 2);
  - per conversation: 3, 3, 3 and 2 rows, matching the runs; the table holds no other rows;
  - the 9 rows printed in full have memos of 1,855–12,051 characters, and status and response type match the runs;
  - the orc log shows `run_memory_saved` with the model's note for all 11 runs.

## 2026-10-06 — Wave 2 (EXEC-E, EXEC-R): Tool_Catalog round J and method guides v6 on dev

- **`20261006_001_round_j_tool_catalog.sql`** (generated, round `round_j`): inactive `Tool_Catalog` row `query_metric`
  v2 (a period may give `start_date` without `end_date`, then runs to `as_of`; EXEC-R R5c, M88); every `get_evidence`
  row (v1, v2) carries `tool_specific_limits.removed` (removed from market-ai-orc with `AI_ENABLE_EVIDENCE`, user
  decision 2026-10-06, `EXEC.md` EXEC-E) and stays inactive; `Table_Catalog.update_rule` of `AI_conversation_evidence`
  ends with "Not written since 2026-10-06 …" (the table and its rows stay as history, nothing dropped).
- **`20261006_002_ai_method_guides_v6.sql`** (generated): `AI_method_guide` version 6, 9 rows, `guides_sha256`
  `e71b844f…` (no `get_evidence`; every cited figure is released and written by its address). Versions 1–5 stay.
- Applied by the temporary service `jmig-job` (`DATABASE_URL` as a reference to the catalog database, never printed;
  deleted afterwards, read back absent): DRYRUN `8554a2e7` passed and rolled back (110 Tool_Catalog rows, 25 active,
  before and after); APPLY `6a9851cc` committed both in order. Read back: 111 rows, 25 active; `query_metric` v2
  inactive; `get_evidence` v1 and v2 inactive and marked removed; the `AI_conversation_evidence` note present; method
  guides version 6 with 9 active rows and the hash above. A second run of each was refused by its preflight ("already
  registered"). Checksums appended to `database/migrations/APPLIED.sha256`.
- No schema change; `DATABASE_SCHEMA.md` unchanged. market-ai-orc restarted afterwards (`8740079c`) so the guides hash
  of orc, sandbox and database match (the first start, `339bab1b`, logged `method_guides_inactive` while the sandbox
  was still on version 5).

## 2026-10-05 — Plan items 10 and 12: event store 004_web_orc on Postgres-E8GM and Tool_Catalog round I on dev

- **`apps/market-web-governor/event_store/004_web_orc.sql`** on Postgres-E8GM (idempotent), applied by
  web-governor-test-runner phase `migrate_sql` (deployment `9ecf889d`) with a temporary `EVENT_STORE_ADMIN_URL`
  (a Railway reference, never printed; deleted afterwards, read back absent). Tables `web_orc_result` (9 columns: cache
  key, need, purpose, status, result, model, cost, created and expiry times) and `web_orc_budget` (5 columns: budget
  key, calls, cost, updated and expiry times), each with an `expires_at` index. Grants read back: `web_event_writer`
  SELECT, INSERT, DELETE on `web_orc_result` and SELECT, INSERT, UPDATE, DELETE on `web_orc_budget` (UPDATE only here,
  for the running totals); `web_event_reader` SELECT on both. The other tables and grants (`web_ask`,
  `web_event_item`, `web_fact`) were unchanged.
- **Part A check:** these are a service's cache and ledger, not data tables the AI reads through the catalog
  (`AI_table_catalog`, DataNeed), so A1 (grain, entity codes, subject metadata) does not apply. Values the route
  returns carry what A2.7 asks of a macro observation when the source states it: the reference period (`period`), the
  release date and first release or revision; a number keeps its value as written and its scale (A3.11, no display
  scale in the uniform value).
- **`20261005_004_round_i_tool_catalog.sql`** (generated, round `round_i`): inactive `Tool_Catalog` rows
  `check_references` v1 (flag `AI_ENABLE_ADDRESS_MENU`), `research_web` v1 (flag `AI_ENABLE_WEB_RESEARCH`),
  `lookup_reference` v2 and `get_system_capabilities` v3 (descriptions name the web without the one-fact tool).
  Temporary service `imig-job` (`DATABASE_URL` as a reference to the catalog database; deleted afterwards): DRYRUN
  `e34e96a6` passed and rolled back (106 rows before and after); APPLY `e20cda44` committed: 110 rows (was 106), active
  25 (unchanged), the four new rows inactive; a second run was refused ("already registered"). `APPLIED.sha256`
  updated.
- **Data:** smoke runs `orcweb-smoke-20261005a` and `…b` (one need each, BI-Rate) stored two cached results in
  `web_orc_result` (expire after 7 days) and two budget rows (expire after one day).
- No change to the market-data schema; `DATABASE_SCHEMA.md` unchanged.

## 2026-10-05 — Migration 20261005_003 (Tool_Catalog round H, P34) on dev

- **`20261005_003_round_h_tool_catalog.sql`** (generated, round `round_h`, `scripts/generate_tool_catalog_migration.py`):
  inactive `Tool_Catalog` rows `lookup_reference` v1 (new; flag `AI_ENABLE_REFERENCE_LOOKUP`, handler
  `app/tools/reference.py`, limits 100 rows returned / 2000 scanned / 8 columns / 4 where conditions) and
  `find_web_fact` v2 (purpose names `lookup_reference`; refused once while a reference column holds the attribute).
- Applied by the temporary service `hmig-job`: DRYRUN passed and rolled back; APPLY committed; a second run was refused
  by the preflight ("already registered"). Read back: `find_web_fact` v1 (unchanged), `find_web_fact` v2 (purpose
  names `lookup_reference`), `lookup_reference` v1; all inactive like every market-ai-orc row. Checksum appended to
  `database/migrations/APPLIED.sha256`.
- No schema change. The SQL Governor's new endpoints read `AI_table_catalog` and `AI_column_catalog` (catalog metadata)
  and rows of active BOUNDED_READ tables without a time column that the Governor role can read (`has_table_privilege`);
  no new routine, so `Table_Catalog.related_functions` is unchanged.

## 2026-10-05 — Migrations 20261005_001 (Tool_Catalog round G) and 20261005_002 (method guides v5) on dev

- **`20261005_001_round_g_tool_catalog.sql`** (generated, round `round_g`; plan `PLAN_2026-10-05.md`): inactive new
  versions `get_system_capabilities` v2 (capabilities derived from tool effects, P31), `prepare_data_bundle` v2 and
  `open_analysis_session` v2 (row counts name their span, P32), `run_python` v4 (`in_period`, `backtest`),
  `complete_analysis` orc-v2 (backtests re-run by the backend). Each copies its previous version.
- **`20261005_002_ai_method_guides_v5.sql`** (generated): `AI_method_guide` version 5, 9 rows (new guide `backtest`;
  `reading_data` with `in_period` and labelled counts; `free_code` sample-size and activity z-score rules).
- Temporary job `gmig-job` (dev; `DATABASE_URL` as the reference to the catalog database; deleted afterwards): DRYRUN
  rolled back both; APPLY `1012a3fd`. Read back: the five new tool versions present and inactive; method guides
  versions 1–5 with 8, 8, 8, 8 and 9 rows; a second run of each migration was refused. `APPLIED.sha256` updated.
- No schema change (rows only); `DATABASE_SCHEMA.md` unchanged.

## 2026-10-04 — Final plan phase 4: Tool_Catalog round F (find_web_fact) on dev and web_fact on Postgres-E8GM dev

- **`20261004_002_web_fact_tool_catalog.sql`** (generated, round `round_f`): the first row of `find_web_fact` (QUERY,
  RETRIEVAL, v1, inactive; flag `AI_ENABLE_WEB_FACT`). Temporary job `f4-mig-job` (references to the catalog and
  Postgres-E8GM URLs; deleted afterwards): DRYRUN `2f01727f` rolled back; APPLY `d6c4c6d9`. Read back: `Tool_Catalog` 99
  rows (was 98); a second run was refused. `APPLIED.sha256` updated.
- **`apps/market-web-governor/event_store/003_web_fact.sql`** on Postgres-E8GM (same job): table `web_fact` (14 columns;
  one row per fact key, CONFIRMED and CONFLICTING only, 30 days). Grants: `web_event_writer` SELECT, INSERT, DELETE;
  `web_event_reader` SELECT. Read back: 14 columns, 0 rows, grants as listed.
- **Data:** the fact benchmark (`fact-bench-20261004a-*`) stored the settled facts of the first nine questions before the
  OpenRouter key limit stopped it (R30); the rows expire after 30 days.

## 2026-10-04 — Migration 20261004_001 (Tool_Catalog round E) on dev

- **`20261004_001_evidence_days_tool_catalog.sql`** (generated, round `round_e`): `get_evidence` v2 with the DAYS
  recipe (G21), inactive. Applied by the temporary job `e-mig-job` (APPLY `0ebeb758`; no separate DRYRUN this time, the
  migration is one transaction with preflight and verify). Read back: `Tool_Catalog` 98 rows (was 97), active 25; a
  second run was refused. `APPLIED.sha256` updated.

## 2026-10-03 — Round phase D6: migrations 20261003_009 (evidence), 010 (method guides v4), 011 (Tool_Catalog round D) on dev

- **`20261003_009_conversation_evidence.sql`** (hand-written in the pattern of 20261003_006; applied in the scratch
  database of `apps/market-ai-orc/tests/test_conversations.py`): `AI_conversation_evidence` (14 columns), one row per
  claim checked by get_evidence, at most 200 evidence rows, deleted with its conversation. SELECT, INSERT, UPDATE,
  DELETE for `market_ai_conversation_store` (the login now reaches six conversation tables;
  `scripts/provision_market_ai_conversation_login.py` expects six); 1 `Table_Catalog` and 14 `Column_Catalog` rows.
- **`20261003_010_ai_method_guides_v4.sql`** (generated by `scripts/generate_ai_method_guide_migration.py`): eight
  version-4 rows; free_code asks for a base table per main claim and names get_evidence. Versions 1-3 stay.
- **`20261003_011_round_d_tool_catalog.sql`** (generated by `scripts/generate_tool_catalog_migration.py`, round
  `round_d`, which gained a template for brand-new tools): `inspect_session` v2, `get_session_output` v2, and the first
  rows of `get_lineage`, `export_result`, `query_metric`, `get_evidence`, all inactive.
- **Applied** through the temporary job `d6-mig-job` (DRYRUN `28f4a05b`, APPLY `dc9a42f4`), then deleted. **Read back:**
  the evidence table exists, 14 column definitions, the store role reads and writes it; method guides active per
  version 1-4 with 8 rows each and one hash; `Tool_Catalog` 97 rows (was 91), active 25 (unchanged), the six phase D
  rows inactive. Each second run was refused by its preflight. `APPLIED.sha256` updated.
- No market data changed.

## 2026-10-03 — Round phase D5: migration 20261003_008 (AI_metric_catalog) on dev and summary plan evidence

- **`20261003_008_ai_metric_catalog.sql`** (hand-written DDL and rows; applied in a scratch database by
  `apps/market-ai-orc/tests/test_query_metric.py`): `AI_metric_catalog`, one row per metric version, `SELECT` for
  `market_ai_catalog_reader` only (the SQL Governor role has none: it validates from `AI_column_catalog`). Units and
  additivity are not repeated; they are read from `AI_column_catalog` at run time and re-derived by the Governor.
- **Rows (all `INFERRED`; user decision 1 and source choices of 2026-10-03):** `net_foreign_value`
  (Feature_03_Stock_Broker_Daily.foreign_net_value, SUM, boards separate by default), `broker_net_value`
  (IDX_Broker_Summary."Net Value", SUM), `volume` (Price_Stock_Indonesia_IDX.volume, SUM, per stock only),
  `last_close` (close, LAST), `period_high` (high, MAX), `period_low` (low, MIN). Transaction value postponed (D-b).
- **Catalog:** 1 `Table_Catalog` row, 19 `Column_Catalog` rows. `DATABASE_SCHEMA.md` section added by hand.
- **Applied** through the temporary job `d5-mig-job` (DRYRUN `3c15362c`, APPLY `2438029f`), then deleted. Read back:
  six active INFERRED metrics, 19 column definitions, reader SELECT true, Governor role SELECT false; a second run was
  refused by its preflight. `APPLIED.sha256` updated.
- **Performance evidence (bounded `EXPLAIN (ANALYZE, BUFFERS)`, dev, 2026-10-03; AGENTS.md rule).** The table's own
  calendar by a loose index scan (20 dates), then the summary:

  | Pattern | Calendar | Summary | Plan |
  |---|---|---|---|
  | Feature_03 BBCA × boards, 20 days | 15.2 ms, Index Only Scan | 61.8 ms, cost 308, 3 rows | Index Scan |
  | IDX_Broker_Summary BBCA × broker × board, 20 days | 68.4 ms, Index Only Scan | 2,551 ms cold (1,584 blocks read), cost 5,824, 116 rows | Index Scan + Sort |
  | Price 5 banks, 20 days (LAST, MAX, MIN, SUM) | 0.2 ms, Index Only Scan | 0.5 ms, cost 211, 5 rows | Index Scan + Incremental Sort |

  Every pattern uses existing indexes, far under the plan cost limit (600,000) and the 20 s timeout: **no index
  added**. The broker summary is the slowest (cold reads); its row cap and Symbol filter keep it bounded.
- **Data observation:** on dev the newest date of Feature_03 and IDX_Broker_Summary was 2026-08-31 while the price
  table reached 2026-10-02 (the known freshness gap, `ERRORS_AND_SOLUTIONS.md` C06/D06; shown by `period` and
  coverage in every summary).

## 2026-10-03 — Round phase C2: migration 20261003_007 (Tool_Catalog round C) on dev

- **`20261003_007_round_c_tool_catalog.sql`** (generated by `scripts/generate_tool_catalog_migration.py`, round
  `round_c`; the generator replaces `generate_round_b_tool_migration.py` and keeps round B's definition, whose file
  is frozen): `submit_data_need_spec` v8, `check_data_feasibility` v6, `check_research_feasibility` v5 with
  `data_as_of_policy` (R-STORE C2e), inactive like every market-ai-orc row.
- **Applied** through the temporary job `tc-mig-job` (DRYRUN `60036dda`, APPLY `01638b07`), then deleted.
- **Read back:** `Tool_Catalog` 91 rows (was 88), active 25 (unchanged); the three new versions inactive. A second run
  was refused by its preflight. `APPLIED.sha256` updated.
- **R-STORE data:** from now on `AI_conversation_output` and `AI_conversation_execution` receive rows on dev (flag
  `AI_ENABLE_RESULT_STORE`); no row is written by a migration.

## 2026-10-03 — Round phase C2a: migration 20261003_006 (conversation results, R-STORE) on dev

Plan `ROUND_PLAN_2026-10-03_FASE_C.md` C2a, approved by the user. Hand-written DDL in the pattern of
`20260927_002`, parsed in PostgreSQL by `tests/test_migrations_parse.py` and applied in the scratch database of
`tests/test_conversations.py` (login reaches the five conversation tables only).

- **New tables** (main database, next to `AI_conversation`; deleted with their conversation):
  - `AI_conversation_output` (21 columns): released outputs with definition, units, lineage and `data_as_of`;
    content ≤ 20 MB in `content`, larger in the new bucket (`object_key`).
  - `AI_conversation_execution` (11 columns): code of each sandbox execution (≤ 65,536 characters, hash of the whole).
  - `AI_conversation_export` (12 columns): exported files ≤ 20 MB (user decision 2026-10-03; written in phase D).
- **Grants:** SELECT, INSERT, UPDATE, DELETE to `market_ai_conversation_store` (member: login
  `market_ai_conversation`); PUBLIC revoked. `scripts/provision_market_ai_conversation_login.py` now expects the five
  tables.
- **Catalog:** 3 `Table_Catalog` rows and 44 `Column_Catalog` rows (VERIFIED: definitions written with the code).
  `DATABASE_SCHEMA.md` sections added by hand in the generated format, from a scratch database with the same
  migration.
- **Applied** through the temporary job `c-mig-job` (DRYRUN `ca7fed55`, APPLY `3858a020`), then deleted.
- **Read back:** the three tables exist; catalog rows 3 and 44; the login `market_ai_conversation` has full access to
  exactly `AI_conversation`, `AI_conversation_execution`, `AI_conversation_export`, `AI_conversation_output`,
  `AI_conversation_turn`. A second run was refused by the preflight. `APPLIED.sha256` updated.

## 2026-10-03 — Round phase B: migrations 20261003_004 (method guides v3) and 20261003_005 (Tool_Catalog) on dev

Plan `ROUND_PLAN_2026-10-03.md` phase B, approved by the user. Both files are generated
(`scripts/generate_ai_method_guide_migration.py`, `scripts/generate_round_b_tool_migration.py`), drift-tested on the
newest registration and parsed in PostgreSQL (`tests/test_migrations_parse.py`).

- **`20261003_004_ai_method_guides_v3.sql`:** the 8 guides of version 3 in `public."AI_method_guide"` (P26: a
  research threshold carries its unit; event_study and event_summary use the approved outcome unit). Versions 1 and 2
  stay active for a service still on them.
- **`20261003_005_round_b_tool_catalog.sql`:** `Tool_Catalog` `submit_data_need_spec` v7, `check_data_feasibility`
  v5, `check_research_feasibility` v4 (a time range may end `LATEST`, 1b) and `run_python` v3 (`outcome_unit=None`,
  P26), inactive like every market-ai-orc row; other columns copied from the previous versions.
- **Applied** through the temporary job `b-mig-job` (DRYRUN `3a25b169`, APPLY `1341f411`; see `RAILWAY_CHANGELOG.md`).
- **Read back:** active guides by version `[[1, 8, 1], [2, 8, 1], [3, 8, 1]]`; `Tool_Catalog` 88 rows (was 84), active
  25 (unchanged); the four new versions inactive. A second run of each file was refused by its own preflight.
- **History frozen (R28):** `database/migrations/APPLIED.sha256` lists the hash of every applied migration (88 files
  with these two); `apps/market-ai-orc/tests/test_migrations_frozen.py` fails when one changes.
- No table or column changed: `DATABASE_SCHEMA.md`, Table_Catalog and Column_Catalog are unchanged.

## 2026-10-02 — HIGH ALERT: migrations 20261003_002 (method guides v2) and 20261003_003 (Tool_Catalog) on dev

Plan `HIGH_ALERT_IMPLEMENTATION_PLAN.md` steps 3–5, approved by the user. Both files are generated
(`scripts/generate_ai_method_guide_migration.py`, `scripts/generate_high_alert_tool_migration.py`) and drift-tested;
since R27 every migration is also parsed in PostgreSQL by `apps/market-ai-orc/tests/test_migrations_parse.py`.

- **`20261003_002_ai_method_guides_v2.sql`:** adds the 8 guides of version 2 to `public."AI_method_guide"` (every
  released table or JSON states its definition; the event study's flow table; event_summary applies the approved
  success rule; an explanation opens the explained table). The 8 version 1 rows stay active for a service still on
  version 1.
- **`20261003_003_high_alert_tool_catalog.sql`:** `Tool_Catalog` `submit_data_need_spec` v6 (research findings with
  `success_rule`) and `run_python` v2 (`definition=` on emit_table/emit_json, the `_flow` table; closes the C08
  drift of v1), both inactive like every market-ai-orc row; other columns copied from v5 / v1.
- **First DRYRUN failed** (R27): an unescaped apostrophe in `20261003_003`; nothing was written. Fixed in
  `06023a0` (the file had never been applied, so it was regenerated rather than superseded).
- **Applied** through the temporary job `ha-mig-job` (DRYRUN `a3a33eb7`, APPLY `cae3bb11`; see
  `RAILWAY_CHANGELOG.md`).
- **Read back:** active guides by version `[[1, 8, 1], [2, 8, 1]]` (version, rows, distinct guides hashes);
  `Tool_Catalog` 84 rows (was 82), active 25 (unchanged); `run_python` v1/v2 and `submit_data_need_spec` v1–v6 all
  inactive. A second run of each file was refused by its own preflight.
- The `AI_method_guide` table and its Table_Catalog / Column_Catalog rows are unchanged (no new column);
  `Tool_Catalog` holds the new routine contracts.

## 2026-10-02 — D02: classification placeholder `0` → `Undefined` (migration 20261003_001) on dev

User decisions 2026-10-02: keep the text `Undefined` for now (an exception to Part A A1.4), covering Sector and Industry
in every table.

- **Preflight** (temporary read-only job `d02-check-job`, every public text column named sector/industry): `0` in
  Sector and Industry for XCID, XCIS and XSPI only:
  - `IDX_Stock_Universe`: 3 rows;
  - `Universe_Equity_Description`: 3 rows;
  - `IDX_Stock_Universe_History`: 3 rows;
  - `Feature_01_Stock_Daily`: 3,365 rows (the Feature 01 refresh copies the universe values).
- **Migration** `database/migrations/20261003_001_classification_placeholder_undefined.sql`:
  - a guarded preflight with the exact counts and tickers;
  - three UPDATEs;
  - catalog notes;
  - a postcheck.
  Tested on a scratch database (apply, then a second run refused). On dev (temporary job `d02-mig-job`) it was run
  as DRYRUN (rolled back) and then APPLY.
- **Readback after APPLY:**
  - no `0` left;
  - `Undefined` in 3 / 3 / 3,365 rows;
  - history rows of the three tickers 3 → 9 (new versions; the earlier `0` version stays as history);
  - capture failures 0;
  - Column_Catalog notes 6, AI_column_catalog notes 4;
  - a second run was refused by the preflight.
- Both temporary jobs were deleted. No schema change.

## 2026-10-02 — G18 phase 1 (warehouse summaries across entities): measurement and migration 20261002_002 on dev

- Scope: `WAREHOUSE_AGGREGATION_PLAN.md` (user decision 2026-10-02: phase 1 across entities, a temporary dev job for
  the measurement and the migration). Branch `claude/g2-g3-reactivation` (`f36efe9`), not on `main`.
- Measurement, temporary service `wa-explain-job` (only a `DATABASE_URL` reference; session
  `default_transaction_read_only` on, `statement_timeout` 60 s; deleted after the migration, verified absent).
  PostgreSQL 18.6, `work_mem` 4 MB, `hash_mem_multiplier` 2, `max_parallel_workers_per_gather` 2. The queries are the
  Governor's compiled form (EXISTS restriction to `IDX_Stock_Universe` banks, date window); "fetch" is a server-side
  cursor read to the end, as the Governor extracts.

| Shape | Raw rows | Raw | Groups | Summary |
|---|---:|---:|---:|---:|
| Feature 02 × banks, 2025-06-02…07-31, `(date, broker)` | 63,292 | count 225 ms, fetch 628 ms | 3,483 | 75–118 ms, fetch 73 ms |
| Feature 02, all tickers, July 2025, `(date, broker)` | 500,001 (capped) | fetch 35.0 s | 2,141 | 465 ms, fetch 1.8 s |
| Feature 02 × banks, 2022-01-03…2026-08-31, `(date, broker)` | 1,842,099 | count 21.2 s (first read) | 95,397 | see below |
| Feature 03, all tickers, 2025, `(date, ticker)` over boards | — | — | 262,321 | 0.9 s (CTE), fetch 1.1 s |

- Plan form (envelope, 95,397 groups): ordered by its group keys the planner chose a sorted aggregate over every
  source row (estimate 281,490 groups against 95,397 actual, so a hash table looked too large for 8 MB): over 60 s
  twice, 53.6 s through the cursor. Unordered (the count form) it hashed: 736 ms. As a materialized CTE then sorted:
  3.0 s (5.6 s through the cursor); `work_mem` 32 MB: 3.0 s (6.1 s); `enable_sort` off: over 60 s (78.7 s). The
  Governor compiles an ordered summary as a materialized CTE; no setting or index changed. The group estimates are
  10–100 times high (2,141 actual against 237,563 planned), which only makes the Governor's limits conservative; the
  bounded count (G15) gives the real number.
- Catalog read back (live): 26 columns with `cross_entity_aggregation` SUM (Feature 02 flows and rolling totals,
  IDX_Broker_Summary values and lots, Feature 03 values); every other measure NULL; `group_by_allowed` on keys and
  dimensions only; grains as in `AI_table_catalog`.
- `20261002_002_warehouse_summary_tool_catalog.sql` (generated by `scripts/generate_warehouse_summary_tool_migration.py`
  from market-ai-orc's tool definitions under the dev flags; `tests/test_data_need_tool.py` fails on drift): preflight
  needs `submit_data_need_spec` v4, `check_data_feasibility` v3 and `AI_column_catalog.cross_entity_aggregation`, and
  refuses a second run; inserts `submit_data_need_spec` v5 and `check_data_feasibility` v4 (inactive, input schema with
  the per-request `aggregate`, every other column copied); the column comment and `Column_Catalog` definition of
  `AI_column_catalog.cross_entity_aggregation` say it now also governs warehouse summaries; `$verify$` checks both rows,
  the definition and the 26 SUM rules.
- Dev: dry run rolled back (before = after: `Tool_Catalog` 80, 25 active); apply read back: `Tool_Catalog` 82
  (+2, still 25 active), v5 / v4 with `aggregate`, definition and comment updated, 26 SUM rules unchanged; a second run
  in the same job was refused ("already registered").
- No table, column, index, statistics or data change. `Feature_Catalog`: no change. No routine added.

## 2026-10-02 — Method guides: migration 20261002_001 (`AI_method_guide`) applied on dev

- Scope: `G2_G3_REACTIVATION_PLAN.md` 4b (user decision 2026-10-02; applied on the user's go for the golden test
  the same day). Branch `claude/g2-g3-reactivation` (not on `main` yet: the user wants the golden test passed first).
- `20261002_001_create_ai_method_guide.sql` (generated by `scripts/generate_ai_method_guide_migration.py` from
  `apps/market-python-sandbox/app/method_guides.py`, guides hash `d4a032ad33be1532…`; the sandbox test fails on
  drift): preflight refuses an existing table, a missing `market_ai_catalog_reader` role or an existing
  `get_method_guide` row; new table `public."AI_method_guide"` (10 columns, primary key `(name, guides_version)`,
  checks on kind, path, name, hashes and JSON shape), 8 rows (4 paths G1–G4, 4 helpers); `GRANT SELECT` to
  `market_ai_catalog_reader` only; `Table_Catalog` row and 10 `Column_Catalog` rows (`VERIFIED`: the meanings are
  defined by the code the rows are generated from); `Tool_Catalog` `get_method_guide` v1, inactive like every
  market-ai-orc row.
- Rehearsal on local scratch PostgreSQL: dry run left nothing; apply verified; a second run refused.
- Dev, temporary service `ma-migrate-job` (only `DATABASE_URL` and `MODE` variables; deleted after the golden keys
  job, see below):
  - dry run, rolled back (`55ba6824-d0d1-4778-baa3-1da61ecd1080`): passed; before and after: no `AI_method_guide`,
    `Table_Catalog` 41, `Column_Catalog` 736, `Tool_Catalog` 79 (25 active);
  - apply (`131d04c7-c691-49e3-b8e5-0cbe2a305151`, about 10:05 UTC), read back in the same job: 8 active rows with
    the guides hash (`event_study`, `free_code`, `hypothesis_plan`, `join_and_preaggregate`, `multi_angle`,
    `period_return`, `reading_data`, `resample`); `market_ai_catalog_reader` SELECT yes and no write; the
    `market_ai_orc` login can read it; `market_ai_sql_reader` cannot; `Table_Catalog` 42 (+1), `Column_Catalog` 746
    (+10), `Tool_Catalog` 80 (+1, still 25 active), `get_method_guide` v1 inactive with the guides hash; a second run
    in the same job was refused ("AI_method_guide already exists"). The job logs held no DSN or secret.
- `Feature_Catalog`: no change. No routine added. `DATABASE_SCHEMA.md` section added by hand in the generated format
  (the daily state Action regenerates it from `main`).

## 2026-10-01 — G15 evidence: bounded, unordered counts measured on dev (read-only; no schema, statistics or index change)

- Scope: `ERRORS_AND_SOLUTIONS.md` G15, plan step 2.1/2.3. Temporary service `g15-explain-job`
  (`10c9dbe8-0653-465a-821e-1e5db43f39ef`, deployment `e6e214a1`, deleted after the run) ran `EXPLAIN` /
  `EXPLAIN (ANALYZE, BUFFERS)` with `default_transaction_read_only` on and `statement_timeout` 30 s. The queries mirror
  the Governor's compiled form: `Feature_02_Broker_Rolling` restricted by `EXISTS` on `IDX_Stock_Universe`
  (`Industry` = 'Banks', 48 of 844 tickers), ordered by the key columns; and `Price_Stock_Indonesia_IDX` for one year.
  PostgreSQL 18.6, `work_mem` 4 MB, `shared_buffers` 128 MB. Each count ran in the order: ordered (first read),
  ordered (repeat), bounded unordered (`LIMIT 500001`, the G15 form), unordered full.

| Shape | Ordered count, first read | Ordered count, repeat | Bounded unordered | Unordered full | Rows |
|---|---:|---:|---:|---:|---:|
| Feature 02 × banks, 2 months (2025-06-02…07-31) | 2,708 ms (6,101 blocks read) | 105 ms | 31 ms | 22 ms | 63,292 |
| Feature 02 × banks, envelope 2022-01-03…2026-08-31 | 22,459 ms (27,458 read, sort spilled 3,110 temp blocks) | 851 ms | 146 ms (stopped at 500,001) | 395 ms | 1,842,099 |
| Prices, one year (2025) | 632 ms | 30 ms | 38 ms | 18 ms | 188,824 |

- Findings:
  1. The ordered count keeps an Incremental Sort over every row; on the envelope it spilled to disk. The bounded form
     drops the sort, uses the index-only scan of `Feature_02_Broker_Rolling_date_board_ticker_idx` for the part and
     stops at the cap on the envelope (146 ms against 22.5 s first read, 851 ms repeated).
  2. A first read from disk dominates the old count (2,708 ms against 105 ms repeated for the same part); the bounded
     index-only form reads far fewer blocks (29 against 6,101 for the part).
  3. The planner underestimates bank rows about 2x (part: 711 rows per ticker planned, 1,318.6 actual; envelope 897,132
     planned, 1,842,099 actual). `pg_stats`: `ticker` n_distinct 1,389, 100 most-common values of which 13 are banks. The
     per-ticker estimate inside the nested loop is the table average; the skew comes from the join to the universe
     (heavily traded tickers have more broker rows), which single-table extended statistics (`CREATE STATISTICS`)
     cannot express. Plan step 2.3 is therefore not done: no statistics object is added; the bounded count gives the
     real number cheaply.
  4. No index is needed: every part shape is already index-backed.
- Extraction of the two-month part (ordered, capped) took 100 ms warm; the one-year price part 1,869 ms with 3,877
  blocks read.

## 2026-09-30 — G13: migration 20260930_003 (`check_research_feasibility` v3) applied on dev

- Scope: `ERRORS_AND_SOLUTIONS.md` G13 (user decision 2026-09-30: a request that reads every entity while the question
  names specific ones is refused unless the angle declares it in `broad_scope`). Code `2671f7e`.
- `20260930_003_research_feasibility_v3_tool_catalog.sql` (no table or column change): one inactive `Tool_Catalog` row
  `check_research_feasibility` v3 (`runtime_service = 'market-ai-orc'`), copying v2's columns, limits and output schema;
  new purpose and input schema generated from the market-ai-orc tool definition (`tests/test_multi_angle.py` fails on
  drift), `tool_specific_limits` = v2 plus `replaces_version` v2,
  `scope_check` and `broad_scope`. Preflight refuses a second run and a missing v2; `$verify$` checks one inactive v3
  row replacing v2, `broad_scope` required in each angle, v3 the latest version.
- Rehearsal on local scratch PostgreSQL (`Tool_Catalog` DDL from `20260913_009` with a v2 row; dropped after): applied
  and verified; a second run was refused by the preflight; the job below was also run locally in both phases.
- Dev, temporary service `ma-migrate-job` (`44a643a8-1151-4359-9b50-ebbef699d9d9`, only a `DATABASE_URL` reference,
  deleted after use):
  - inspection + dry run, rolled back (`bcc703c3-1370-4fa5-b8b9-c4f39243c582`): passed; before and after:
    `Tool_Catalog` 78 rows (25 active), `check_research_feasibility` v1 and v2 (latest v2), `Table_Catalog` 41,
    `Column_Catalog` 736;
  - apply (`bee0028b-839b-43fc-a0b3-77fbf0872592`, 16:03 UTC), read back in the same job: `Tool_Catalog` 79 rows, still
    25 active; `check_research_feasibility` v3 inactive, `replaces_version` v2, output schema `md5` equal to v2's,
    input schema `md5` `2d3d6676…` (the same as the local rehearsal), `broad_scope` required, `scope_check` present;
    latest versions `check_research_feasibility` v3, `complete_research_run` v2, `run_research_code` v2,
    `get_research_library` v1, `start_research_run` v1; `Table_Catalog` 41 and `Column_Catalog` 736 unchanged. A second
    run in the same job was refused ("check_research_feasibility v3 is already registered"). The job logs held no DSN
    or secret.
- `Table_Catalog`, `Column_Catalog`, `Feature_Catalog`: no change (no public data table or column changed). No
  routine added.

## 2026-09-30 — IP2: migration 20260928_001 (`ai_audit`) applied on dev; login `market_ai_audit`

- Scope: user decision 2026-09-30 ("Aktifkan juga audit store"), plan item E15. `20260928_001` was unchanged since
  2026-09-28 (read in full before applying). `20260928_002` had been applied on 2026-09-28 (entry below).
- Temporary service `audit-migrate-job` (`cbc9aef7-06fb-44d1-a0a6-2f21607af18c`, only a `DATABASE_URL` reference,
  deleted after use):
  - inspection + dry run, rolled back (`98fae03d`): passed; before and after: no schema `ai_audit`, no role
    `market_ai_audit_store` or `market_ai_audit_outbox_writer`; `market_ai_orc` in `market_ai_catalog_reader`,
    `market_ai_preview_reader`, `market_ai_research_audit_writer`;
  - apply (`6e4e050a-ec3e-481b-9f7b-eecaef0ed3ad`), read back in the same job: schema `ai_audit` with the nine tables
    `artifact`, `artifact_access`, `event`, `execution`, `ingest_outbox`, `retention_hold`, `run`, `run_artifact`,
    `runtime_image`; triggers `event_append_only` and `artifact_access_append_only`; `ingest_outbox` empty.
    Privileges read back: `market_ai_audit_store` USAGE, outbox SELECT and INSERT, SELECT/INSERT/UPDATE on `run`,
    no UPDATE/DELETE on `event`; `market_ai_audit_outbox_writer` USAGE and outbox INSERT only (no SELECT, no `run`
    access). The job granted `market_ai_audit_outbox_writer` to `market_ai_orc` (what
    `scripts/provision_market_ai_orc_login.py` does), read back: `market_ai_orc` can INSERT into the outbox and
    cannot SELECT it.
- Temporary service `audit-login-job` (deployment `28ba7d0e-9fb6-415b-816c-7e9cec72249b`, `DATABASE_URL` and
  `MARKET_AI_AUDIT_DB_PASSWORD` references, deleted after use): `scripts/provision_market_ai_audit_login.py` created
  the login `market_ai_audit` ("ai_audit only (no DELETE or TRUNCATE); no other table is reachable"), read back as a
  member of `market_ai_audit_store` only. The job logs held no DSN or password.
- Live check: market-audit-store connects as `market_ai_audit` (`/ready` 200). The smoke run
  `audit-smoke-20260930a` (05:03 UTC) went through the outbox and reached `COMPLETE` with 29 events, 16 artifacts
  and 2 executions (`RAILWAY_CHANGELOG.md`).
- Not in `Table_Catalog` / `Column_Catalog` (its target-schema check admits `public` only; the tables are
  documented in `apps/market-audit-store/README.md` and `DATABASE_SCHEMA.md`). No public table, row or grant changed;
  `AI_research_run_audit` is unchanged. No routine added other than the trigger function `ai_audit.reject_change()`.

## 2026-09-29 — Multi-Angle Research fixes: migrations 20260930_001 and 20260930_002 applied on dev

- Scope: `MULTI_ANGLE_FIX_PLAN.md` item 2 (C07, user decision 2026-09-29: the model reads the eight runnable methods
  from a governed table instead of the system prompt) and the Tool_Catalog records of the changed market-ai-orc tools
  (items 1, 4 and 5). `AI_research_catalog` is not touched (still 18 `REFERENCE_ONLY` methods).
- `20260930_001_create_ai_research_library.sql` (generated by `scripts/generate_ai_research_library_migration.py`
  from `apps/market-python-sandbox/app/research_library.py`; `tests/test_research_library.py` fails on drift):
  - preflight: refuses when the table exists or the role `market_ai_catalog_reader` is missing;
  - new table `public."AI_research_library"` (20 columns, primary key `(method_id, engine_version)`, checks on the
    family, sample unit, method id, hash format and JSON shapes); one row per method, `library_sha256`
    `b4f10f55fd1ad4919be0eeca74b64dae955d46148fa027ec4a70ed9a01e17058`;
  - `GRANT SELECT` to `market_ai_catalog_reader` only (`REVOKE ALL FROM PUBLIC`; the SQL Governor role gets nothing);
  - `Table_Catalog` row (`Reference`, `VERIFIED`, readiness and point-in-time `NOT_APPLICABLE`) and 20
    `Column_Catalog` rows (`VERIFIED`: the meanings are defined by the code the rows are generated from);
  - `$verify$`: 8 active rows with the hash and five families, 20 column definitions, read-only privileges, no SQL
    Governor access.
- `20260930_002_research_feasibility_v2_tool_catalog.sql` (no table or column change): inactive `Tool_Catalog` rows
  `check_research_feasibility` v2 (each angle carries its design, M38), `run_research_code` v2 (cross-request
  forward return, S15), `complete_research_run` v2 (early finalize answered with the missing angles, M36), each
  copying its v1 row's columns and limits plus `replaces_version`, and `get_research_library` v1 (`DISCOVERY`,
  `RETRIEVAL`). The v1 rows stay as history. Schemas and purposes are generated from the market-ai-orc tool
  definitions; `tests/test_multi_angle.py` fails on drift. `$verify$`: four inactive rows, three v2 rows copying v1,
  the v2 feasibility schema requires `design`, v2 is the latest version.
- Rehearsal on local scratch PostgreSQL (catalog tables from `20260913_003` plus the `009`/`010` columns and trigger,
  `Tool_Catalog` from `009`/`041` with `20260929_001` applied; dropped after): both applied and verified; the dry-run
  form left nothing; a second run of each was refused by its preflight; market-ai-orc's startup check read the table
  through `CatalogStore`, accepted it, and refused it after one field was edited by hand.
- Dev, temporary service `ma-migrate-job` (`6f1d8d31-f761-4be3-9d07-d8d4310af105`, only a `DATABASE_URL` reference,
  deleted after use):
  - inspection + dry run of both migrations in one transaction, rolled back (`b0f9061c-2a40-464a-b86b-c49c84a936a3`):
    passed; before and after: no `AI_research_library`, `Table_Catalog` 40 rows, `Column_Catalog` 716,
    `Tool_Catalog` 74 (25 active); the live v1 input schemas had the same `md5` as the local rehearsal;
  - apply (`2fe9621b-1186-4411-80ed-09dbc1bee79d`, between 18:31 and 18:35 UTC), read back in the same job:
    `AI_research_library` 8 active rows, one hash (`b4f10f55…`), five families, content equal to the library in code;
    `market_ai_catalog_reader` SELECT yes and no write, the `market_ai_orc` login can read it, `market_ai_sql_reader`
    cannot; `Table_Catalog` 41 rows, `Column_Catalog` 736 (+20); `Tool_Catalog` 78 rows, still 25 active; latest
    versions `check_research_feasibility` v2, `run_research_code` v2, `complete_research_run` v2,
    `get_research_library` v1, `start_research_run` v1. The job logs held no DSN or secret.
- `Feature_Catalog`: no change. No routine added.

## 2026-09-29 — Multi-Angle Research: migration 20260929_001 applied on dev (Tool_Catalog only)

- Scope (user decision 2026-09-29, after the dry run below showed that `AI_research_catalog` has none of the eight
  engine method ids, C07 in `ERRORS_AND_SOLUTIONS.md`): register the four market-ai-orc tools and leave
  `AI_research_catalog` unchanged (18 methods, all `REFERENCE_ONLY`) until the reviewed workbook carries the
  multi-angle methods. The file was rewritten before any application (commit `7ec52bb`); the earlier form below was
  never applied.
- `20260929_001_multi_angle_research_catalog.sql` (no table or column change, `DATABASE_SCHEMA.md` unchanged):
  - preflight: refuses when any of the four tools is already registered or when `check_data_feasibility`
    (`runtime_service` market-ai-orc) is missing;
  - `Tool_Catalog`: the latest `check_data_feasibility` version (`v3`) gets the `tool_specific_limits` note
    `multi_angle_research` ("Not registered when AI_ENABLE_MULTI_ANGLE_RESEARCH is active: replaced by
    check_research_feasibility"); `v1` and `v2` are untouched;
  - `Tool_Catalog`: inactive `v1` rows for `check_research_feasibility`, `start_research_run`, `run_research_code`,
    `complete_research_run` (`execution_type` ORCHESTRATOR, `runtime_service` market-ai-orc; schemas generated from
    the tool definitions, `tests/test_multi_angle.py` fails on drift);
  - `$verify$`: four inactive tool rows, and the note on exactly one `check_data_feasibility` row.
- Rehearsal on a local scratch PostgreSQL (throwaway database with `check_data_feasibility` v1–v3, dropped after):
  applied and verified; the note landed on `v3` only; the dry-run form (`COMMIT` → `ROLLBACK`) left nothing; a second
  run and a catalog without `check_data_feasibility` were both refused by the preflight.
- Dev, temporary service `ma-migrate-job` (`4ff15ec3-2000-4e0c-a605-f0433eaa1c77`, only a `DATABASE_URL` reference,
  deleted after use):
  - inspection + dry run `24186829-5dc9-4707-ad01-e9dbb6c13141`: `Tool_Catalog` 70 rows (25 active); preflight and
    `$verify$` passed, rolled back, read back identical;
  - apply `23b4cc8f-25c1-4d46-87bb-bbf49a166331` (2026-09-29 13:24:02 UTC), read back in the same job:
    `Tool_Catalog` 74 rows, still 25 active; the four tools inactive with `runtime_service` market-ai-orc; the note
    only on `check_data_feasibility` `v3`, whose `input_schema` hash is unchanged; the `md5(input_schema::text)` of
    each new row equals the local rehearsal of the committed file; `AI_research_catalog` still 18 rows, all
    `REFERENCE_ONLY`. The job logs held no DSN or secret.
- `Table_Catalog` / `Column_Catalog`: no change needed (no new table, column or routine). `Feature_Catalog`: no
  Feature change.

## 2026-09-29 — Multi-Angle Research: migration 20260929_001 — PREPARED, NOT APPLIED (superseded before application, see above)

- Scope: Multi-Angle Research implementation (user decisions 2026-09-29, `MULTI_ANGLE_RESEARCH.md`): a guarded forward
  migration that adds no catalog rows. Not applied to any shared database; the rollout applies it last, after both
  feature flags run on dev.
- `20260929_001_multi_angle_research_catalog.sql`:
  - preflight: fails and names every missing `AI_research_catalog.method_id` of the eight engine methods
    (`conditional_distribution`, `threshold_sensitivity`, `streak_persistence`, `regime_comparison`,
    `cohort_comparison`, `quantile_ranking`, `lead_lag`, `correlation_dependency`), and refuses a second application;
  - `AI_research_catalog`: those eight rows become `IMPLEMENTED_BEHIND_FLAG`; `validation_requirements_json` gains one
    enforcement line (backend recomputation and validation levels);
  - `Tool_Catalog`: inactive `v1` rows for `check_research_feasibility`, `start_research_run`, `run_research_code`,
    `complete_research_run` (`runtime_service` market-ai-orc; schemas generated from the tool definitions, a test
    fails on drift); a `multi_angle_research` note on `check_data_feasibility`;
  - `$verify$`: eight methods updated, four inactive tool rows.
- Rehearsal on a local scratch PostgreSQL only (throwaway database, dropped after): with three of the eight ids present
  the preflight refused and named the five missing ids and nothing changed; with all eight the migration applied and
  verified (an unrelated method stayed `REFERENCE_ONLY`); a second run was refused. The live catalog's method ids were
  not read.
- No schema change: `DATABASE_SCHEMA.md` is unchanged. The sandbox's research runs live in its SQLite store (schema
  version 4); per-angle audit records use `AI_research_run_audit.experiments` (JSON) with `payload_version`
  `research_findings/v2`.

## 2026-09-28 — IP2 solution 1 on dev: migration 20260928_002 applied (resample rules)

- Scope approved by the user on 2026-09-28 ("Deploy IP2 ke dev dulu"): apply `20260928_002` on dev, deploy the IP2
  sandbox and orc and switch on derived weekly/monthly analysis. Migration `20260928_001` (`ai_audit`) is **not**
  applied and the Audit Store is not created.
- Method: temporary service `ip2-migrate-job` (`753f7c2c-fd1f-4812-9c0d-b717f70073c0`, only a `DATABASE_URL`
  reference), rehearsed first on a local copy of the catalog (dry run left 0 rules, apply set 27, a second apply was a
  no-op). Deleted after use.
  - Read-only inspection + dry run `a38641e8-d03e-4992-8d09-39118271bdff`: `AI_column_catalog` held 173 columns and
    0 resample rules; the preflight and `$verify$` blocks passed and the transaction was rolled back.
  - Apply `ecb6c078-cea9-4b25-84c6-6ccb812d25f4` (2026-09-28 14:20:47 UTC, 0.04 s), read back in the same job:
    exactly the 27 seeded rules (Price OHLC FIRST/MAX/MIN/LAST and volume SUM; Feature 01 close LAST, volume SUM;
    broker summary buy/sell/net value and lots SUM; Feature 02 `*_1d` values and lots SUM; Feature 03 total buy/sell
    and the six net values SUM); the other 146 columns stay NULL; the check constraint is unchanged. The job logs
    held no DSN or secret.
- Window: the rules existed from 14:20:47 while the previous sandbox (with defect S09) ran until 14:24:11; its and
  the orchestrator's logs show no analysis request in that window.
- `DATABASE_SCHEMA.md` is unchanged: the migration changes catalog rows, not the schema.

## 2026-09-28 — IP2: audit schema and resample rules (migrations 20260928_001, 20260928_002) — PREPARED, NOT APPLIED

- Scope: implementation plan IP2 (user instruction 2026-09-28). The plan forbids applying migrations to a shared
  database in this task, so neither migration has been applied anywhere except scratch databases.
  `DATABASE_SCHEMA.md` is generated from the live database and is therefore not regenerated yet.
- `20260928_001_create_ai_audit_store.sql` (additive): schema `ai_audit` with nine tables — `run`, `event`,
  `artifact`, `run_artifact`, `execution`, `runtime_image`, `artifact_access`, `retention_hold`, `ingest_outbox` —
  and the append-only trigger function `ai_audit.reject_change()` on `event` and `artifact_access`.
  - Roles `market_ai_audit_store` (SELECT/INSERT/UPDATE; INSERT/SELECT only on the append-only tables; no DELETE or
    TRUNCATE) and `market_ai_audit_outbox_writer` (INSERT of the producer columns of `ingest_outbox` only).
  - No column may hold model reasoning (checked by the verify block).
  - `AI_research_run_audit` and every public table, row and grant are unchanged.
  - Not in `Table_Catalog`: its constraint `Table_Catalog_target_schema_check` admits `public` only. The tables are
    documented in `apps/market-audit-store/README.md`.
  - Scratch rehearsal (local PostgreSQL 16): applied cleanly; the outbox writer's duplicate INSERT was ignored and its
    SELECT or `status` INSERT refused; the audit role's DELETE was refused; UPDATE and DELETE on `event` were refused
    even for the owner.
- `20260928_002_seed_resample_rules.sql`: `AI_column_catalog.resample_aggregation` for 27 columns whose catalog
  definitions prove the rule. Everything else stays NULL (fails closed). Review: `IP2_RESAMPLE_RULE_REVIEW.md`.
  - The preflight re-checks on the live catalog that each column exists, is a numeric measure of a dated table and
    carries no conflicting rule, and that no rule exists outside the seed.
  - Scratch rehearsal on a stub catalog: 27 rules set; a re-run is a no-op.
  - Live read-only inspection was not possible: the PostgreSQL TCP proxy is not reachable from the working
    environment. The catalog definitions come from the repository (`DATABASE_SCHEMA.md`, `Column_Catalog`
    migrations).
  - Effect after applying: the catalog hash changes once, so bundles from before are not reused by later messages.
    Apply it together with, or after, `PY_SANDBOX_DERIVED_FREQUENCY_ENABLED=true` (see S09).
- Update the same day: `20260928_002` was applied on dev (entry above); `20260928_001` remains not applied. Update 2026-09-30: `20260928_001` was applied on dev (entry of 2026-09-30 above).
- Logins (scripts, not run): `scripts/provision_market_ai_audit_login.py` (new login `market_ai_audit`);
  `scripts/provision_market_ai_orc_login.py` now also grants `market_ai_audit_outbox_writer` when it exists.

## 2026-09-28 — IP1 Stage D: point-in-time reference history and metadata (migration 20260927_006)

- Scope approved by the user: implementation plan IP1, Stage D (point in time) and its Stage E golden tests, with the
  user's choices of 2026-09-27: historical descriptive stays the default and point in time is opt-in, refused where
  history is insufficient; overlaps are prevented with an exclusion constraint (`btree_gist`).
- Extension `btree_gist` 1.8 (schema `public`).
- New tables (history is captured prospectively; nothing is claimed before the first capture):
  - `IDX_Stock_Universe_History` (tracked: Company Name, Exchange, Security Type, Type Specs, Is Common Stock, ISIN,
    Sector, Industry) and `IDX_Broker_Profile_History` (broker_name, broker_type, broker_classification): bitemporal
    rows with effective `[valid_from, valid_to)`, `valid_basis` (FIRST_CAPTURE / CHANGE_CAPTURED / DOCUMENTED),
    `available_at` / `available_basis`, recorded `[recorded_from, recorded_to)` with `superseded_reason`, generated
    `pit_valid_from` / `pit_valid_to` (the point-in-time validity joins use: from the Asia/Jakarta date after
    recording), `capture_id` and `source_provenance`. Exclusion constraint `…_no_overlap`: no two rows of a key overlap
    in both effective and recorded time. Superseded knowledge is kept; nothing is deleted.
  - `Reference_History_Capture_Log`: one row per capture or correction (status CAPTURED / NO_CHANGE / FAILED, counts,
    keys absent from the load).
- Capture: statement-level `AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE` trigger `reference_history_capture` on
  `IDX_Stock_Universe` and `IDX_Broker_Profile` (SECURITY DEFINER functions `capture_stock_universe_history(text)`,
  `capture_broker_profile_history(text)`, `capture_reference_history()`). A change supersedes the open version and
  records the closed version plus the new one (a same-day change is a `SAME_DAY_REVISION`); a key missing from a load
  is only counted; a failed capture is logged and never fails the load (the next capture compares the whole source
  again). Corrections: `correct_stock_universe_history(...)` / `correct_broker_profile_history(...)` (reason and
  source required, documented publication time optional); as-known reads: `stock_universe_history_as_known(known_at,
  valid_on)` / `broker_profile_history_as_known(...)`. EXECUTE on the capture and correction functions is revoked from
  PUBLIC.
- Initial capture in the migration: 844 universe rows and 112 broker profiles, `FIRST_CAPTURE`, valid from
  2026-09-28, point in time from 2026-09-29 (capture log ids 1–2, `INITIAL`).
- AI catalog:
  - `AI_column_catalog.value_time_basis` (`HISTORICAL` / `CURRENT_STATE`, NOT NULL, check constraint). CURRENT_STATE:
    every column of `IDX_Stock_Universe` (17) and `IDX_Broker_Profile` (4), and, derived from active `Feature_Catalog`
    rows that are not point-in-time safe because they use current metadata, Feature 01 `sector` and `industry`,
    Feature 02 `broker_classification`, Feature 03 `institutional_net_value`, `retail_net_value`, `mixed_net_value`,
    `niche_net_value` (verified equal to the documented list; `calculated_at` stays HISTORICAL).
  - The two history tables in `AI_table_catalog` (static, entity `Ticker` / `broker_code`, key `history_id`,
    `coverage_enabled` false, `subject_metadata_status` INFERRED) with 20 and 15 AI columns (`capture_id` and
    `source_provenance` are not exposed).
  - Seven `AI_catalog_relationships` (ids 35–41), `MANY_TO_ONE`, `EFFECTIVE_DATED` only, effective columns
    `pit_valid_from` / `pit_valid_to`: Price, Feature 01, Feature 02, Feature 03, Broker Summary → universe history;
    Feature 02 and Broker Summary → broker-profile history.
  - `Tool_Catalog`: `submit_data_need_spec` v4 and `check_data_feasibility` v3 (input with `time_basis`), inactive,
    `runtime_commit` `4dfa7af`; other columns copied from v3 / v2.
- Documentation catalogs: `Table_Catalog` rows for the three tables (history: observation `valid_from`, availability
  `available_at`, `point_in_time_status` PARTIAL, method PROSPECTIVE_CAPTURE); `related_functions`,
  `source_code_paths` and `historical_metadata_method` of `IDX_Stock_Universe` / `IDX_Broker_Profile` extended;
  `Column_Catalog` rows for all 50 new physical columns and `AI_column_catalog.value_time_basis`.
- Grants: SELECT on the history tables to `market_ai_sql_reader` and `pgweb_reader`; SELECT on the capture log to
  `pgweb_reader`; column-level SELECT on the `Table_Catalog` availability columns (`table_schema`, `table_name`,
  `observation_date_column`, `data_available_at_column`, `availability_rule`, `point_in_time_status`,
  `historical_metadata_method`) to `market_ai_sql_reader` and `market_ai_catalog_reader`.
- Status: **applied to `dev` at 08:22 UTC** by the temporary service `relcat-job` (`DATABASE_URL` reference only).
  - Read-only inspection first (deployments `9f44200f` (stopped at a wrong column name, R13) and `4d67db35`): PostgreSQL
    18.6, `btree_gist` available not installed, only the `database_table_status_change_tracker` triggers on the two
    source tables, the Governor reader without access to `Table_Catalog`.
  - Rehearsed locally on PostgreSQL 16 (history core under a controlled clock: 32 checks; whole migration on a
    reconstruction of the touched schema), then dry run `4792bd22-076d-4bab-ae04-0bc616a89bfe` (preflight, initial
    captures and `$verify$` passed, rolled back), apply `5a41e7d8-a950-484e-b6b7-ec0eeaeb12ee`. No notice.
  - Read back: 844 / 112 open FIRST_CAPTURE versions equal to the sources (0 mismatches); both triggers enabled;
    the CURRENT_STATE set as listed; 7 relationships; Column_Catalog 22 + 17 + 11 + 1 rows, all defined; Tool_Catalog
    70 rows, 25 active; grants as listed, the Governor reader cannot read other `Table_Catalog` columns or execute the
    capture functions. `Database_Table_Status` of the two source tables unchanged (the `$verify$` trigger probe runs
    in a rolled-back subtransaction).
- **Golden check on live data** (IP1 Stage E, deployment `0a76c2d3-306a-45b8-9097-a76f83c7fc41`, one transaction,
  rolled back): an update of AADI's Sector was captured by the trigger (`UPDATE` CAPTURED; the day's version kept as
  `SAME_DAY_REVISION`, its point-in-time interval empty); a documented correction (valid from 2026-09-18, publication a
  day earlier) became current knowledge and `stock_universe_history_as_known(now)` returned it, while nothing was
  known before the first capture; 0 overlapping point-in-time intervals. After the rollback 0 golden rows and 0
  UPDATE / CORRECTION log rows remained. `EXPLAIN (ANALYZE, BUFFERS)` of an August Feature 02 extraction with an
  EFFECTIVE_DATED restriction on the universe history: a hash join over a sequential scan of the history (142 shared
  buffers), 276 ms; no index added (the history is small).
- `DATABASE_SCHEMA.md`: the three tables, `value_time_basis` and its constraint, the new logical relationships.

## 2026-09-27 — IP1 Stages B and C: cross-entity aggregation rules and data_need_spec/v2 tool contracts (migration 20260927_005)

- Scope approved by the user: implementation plan IP1, Stages B (composite keys) and C (separate enrichment from
  aggregation), with the user's choice of 2026-09-27 to add a catalog column for the aggregation rule rather than
  hard-code it.
- New column `AI_column_catalog.cross_entity_aggregation` (`SUM` / `MIN` / `MAX` or NULL, check constraint
  `AI_column_catalog_cross_entity_aggregation_check`), separate from `resample_aggregation` (time). NULL means the
  column is never aggregated automatically. `Column_Catalog` row added (`PARTIAL`); `Table_Catalog.source_code_paths`
  of `AI_column_catalog` extended.
- Rules (`SUM`, 26 columns): Feature 02 daily buy/sell/net values and lots and the 5/20/60-date net value and lot sums
  (12); Broker Summary Buy/Sell/Net Value and Lots (6); Feature 03 total buy/sell value and the investor-type and
  classification net values, across boards (8). No rule, on purpose: ratios, z-scores, percentiles, day counts, broker
  counts, averages, concentration and top-broker values, positive-flow totals, and values repeated from a coarser grain.
- `Tool_Catalog`: `submit_data_need_spec` `v3` and `check_data_feasibility` `v2` with the `data_need_spec/v2` input
  (every key pair: `left_columns` / `right_columns`), inactive, `runtime_commit` `9262fd8`; other columns copied from the
  previous version.
- Status: **applied to `dev` at 16:05 UTC** by the temporary service `relcat-job` (`DATABASE_URL` reference only):
  dry run `1331bc3c-53d8-455c-b09b-7ca478360f99` (preflight and `$verify$` passed, rolled back), apply
  `91eac33f-2dc7-44d1-800d-f2d5e51aa091`. No notice.
  - Before: column absent; 66 `Tool_Catalog` rows, 25 active.
  - Read back: the column present; rules Feature 02 12, Feature 03 8, Broker Summary 6; `submit_data_need_spec` v3 and
    `check_data_feasibility` v2 inactive with `spec_version` enum `data_need_spec/v2`; 68 rows, 25 active.
- **Golden check on live data** (IP1 Stage E, read-only, deployment `603d3578-ff2e-4a78-8c81-1ba8bf8e35d2`): Feature 02
  aggregated by ticker, date and board with these rules against the Feature 03 totals, 2026-08-18 to 2026-08-31:
  12,915 keys from 238,235 Feature 02 rows, 0 keys on one side only, 0 mismatches in total buy value, total sell value,
  domestic net value and foreign net value (tolerance 0.005). The SUM rules reproduce Feature 03's documented
  definitions exactly.
- `DATABASE_SCHEMA.md`: the new column and its check constraint in `AI_column_catalog`.

## 2026-09-27 — IP1 Stage A: complete the AI relationship catalog, register check_data_feasibility (migration 20260927_004)

- Scope approved by the user: implementation plan IP1 (Stage A) and the Research Plan feasibility check. C05: a sector
  scope could not restrict broker flows because no catalog relationship led from `IDX_Stock_Universe` to the broker
  tables, and the prompt forbids a typed member list.
- Eleven rows in `AI_catalog_relationships` (ids 17–27; ids 6–16 were used by the rolled-back dry run, identity
  values are not reused):

  | Group | Relationship | Semantics | Declared grain (the many side) |
  |---|---|---|---|
  | Sector/industry filter | `IDX_Stock_Universe."Ticker"` → `IDX_Broker_Summary."Symbol"`, `Feature_01_Stock_Daily.ticker`, `Feature_02_Broker_Rolling.ticker`, `Feature_03_Stock_Broker_Daily.ticker` | `CURRENT_STATE` | Broker Summary key; date × ticker; F02 key; date × ticker × board |
  | Broker profile | `IDX_Broker_Profile.broker_code` → `Feature_02_Broker_Rolling.broker` | `CURRENT_STATE` | F02 key |
  | Price + broker | `Price_Stock_Indonesia_IDX (ticker, date)` → Broker Summary `(Symbol, Date)`, F02, F03 | `EXACT_DATE` | the broker-side key |
  | Features + broker | `Feature_01_Stock_Daily (ticker, date)` → Broker Summary, F02, F03 | `EXACT_DATE` | the broker-side key |

  Each reduces to one entity key besides the date, so the single-key DataNeed contract uses it now; the composite
  Broker Summary ↔ F02 and F02 ↔ F03 rows wait for IP1 Stage B. `requires_preaggregation` is false for all eleven:
  the declared grain is always the many side (one-side values repeat per row) and each description says what to
  aggregate before a coarser result. As a Governor semi-join restriction none multiplies rows. The `CURRENT_STATE`
  rows use today's classification (`HISTORICAL_REFERENCE_USES_CURRENT_STATE`; point-in-time history is IP1 Stage D).
- Alignment with `Feature_Relationship_Catalog` (checked in `$verify$`): Feature 01 → Feature 02 (v2) and Feature 01 →
  Feature 03 (v1) have active Feature rows with the same key columns whose safe grain allows the many-side grain
  without aggregation; their `requires_preaggregation=true` describes a ticker-date result, which the AI rows do not
  claim. Feature 02 → Feature 03 stays `requires_preaggregation=true` in both catalogs. No Feature row changed.
- `Tool_Catalog`: `check_data_feasibility` `v1`, inactive like the other DataNeed tools (market-ai-orc registers it in
  code with `AI_ENABLE_PLAN_FEASIBILITY`), `runtime_commit` `fd23d12`, input schema generated from the tool definition.
- Status: **applied to `dev` at 15:39 UTC** by the temporary service `relcat-job`
  (`bce027de-84d9-4320-a055-fd5aee485adb`; references `DATABASE_URL` only, redacted): first `inspect+dryrun`
  (deployment `ee637bf6-3822-4e0e-8844-67162a19fa16`: the file in one transaction with its preflight and `$verify$`
  blocks, then `ROLLBACK`), then `migrate` (deployment `d02876fe-e2e4-493d-8c7f-9d49c841fbb0`). No notice.
  - Before (read-only): relationships 1–5 only; the three active Feature relationships above; 65 `Tool_Catalog` rows,
    25 active; key uniqueness: 0 duplicate `Ticker`, 0 duplicate `broker_code`; estimates: F02 45.2 M rows, Broker
    Summary 43.7 M, F03 2.25 M, F01 1.30 M, Price 1.30 M, universe 844, broker profile 112. Mining in the universe:
    Basic Materials / Metals & Minerals 32, Energy / Coal 41 (and Energy / Oil, Gas & Coal Support 20). Of 1,510 tickers
    in F02 since 2026-08-01, 666 are not in the universe (rights, warrants and other symbols); an INNER universe
    restriction leaves them out.
  - Read back: rows 17–27 as above, all `is_allowed`, one supported semantics each; `check_data_feasibility` v1
    inactive at `fd23d12` (timeout 285 s, 40,000 bytes, 8 input properties); 66 `Tool_Catalog` rows, 25 active.
- No table, column, grant or market-data row changed, so `DATABASE_SCHEMA.md` is unchanged.

## 2026-09-27 — Catalog discovery v2 becomes the active Tool_Catalog contract (migration 20260927_003)

- Scope approved by the user: keep `AI_ENABLE_CATALOG_DISCOVERY_V2` on and turn `AI_ENABLE_CATALOG_PROTOCOL` off.
  With v2 staying on, the `v2` rows registered inactive by `20260927_001` become the active ones, as that migration
  said a later one would.
- Rehearsed on a disposable local database (`20260927_001` then `20260927_003`): v2 active, v1 inactive with
  `superseded_by`, a second run refused by the preflight.
- Status: **applied to `dev` at 09:11 UTC** by the temporary one-off service `catv2act-migrate-job`
  (`9898bd29-440f-4024-853b-b91f18d564b0`, deployment `1ec73049-bbad-4484-a452-a6355e57c803`; references
  `DATABASE_URL` only, redacted; deleted afterwards). One transaction; preflight and `$verify$` passed, no notice.
  - Before (read-only): `discover_catalog` and `get_catalog_details` `v1` active at `cb97fac` with
    `successor_version=v2`; both `v2` inactive at `35e5db0`; 65 rows, 25 active.
  - Read back: both `v2` active at `35e5db0` with the new `registry_state`; both `v1` inactive with
    `superseded_by=v2` and no `successor_note`; still 65 rows and 25 active; one active version per tool.
- `database/migrations/20260927_003_activate_catalog_discovery_v2.sql`: `v1` deactivated first
  (`Tool_Catalog_one_active_version_idx`), then `v2` activated. No table, column, grant or market-data row changed, so
  `DATABASE_SCHEMA.md` is unchanged.

## 2026-09-27 — Conversation store for market-ai-orc (migration 20260927_002)

- Scope approved by the user (implementation plan of 2026-09-27, phase H1): a new role, secret and migration for
  server-side conversation history; owner from the caller's `X-Saniti-Owner` header; retention 30 days.
- Status: **applied to `dev` at 08:23 UTC** by the temporary one-off service `conv-migrate-job`
  (`ab4ece53-1faa-48f1-aa2b-669175978ac5`, deployment `d70c7615-e873-483e-a8a9-fc43413d4c15`; references `DATABASE_URL`
  and `MARKET_AI_CONVERSATION_DB_PASSWORD`, both redacted; deleted afterwards).
  - Before (read-only): neither table, neither role, no `Table_Catalog` or `Column_Catalog` row.
  - The migration applied as one transaction; its preflight and `$verify$` blocks passed, no notice.
  - `scripts/provision_market_ai_conversation_login.py` created `market_ai_conversation` (connection limit 10) and
    confirmed it reaches exactly the two tables.
  - Read back: 10 and 14 columns; `market_ai_conversation_store` has SELECT, INSERT, UPDATE and DELETE on both tables;
    `Table_Catalog` rows `System`/`VERIFIED`; 10 and 14 `Column_Catalog` definitions; `market_ai_orc` reaches neither
    table; both tables empty.
  - A session as `market_ai_conversation` ran with statement timeout 5 s, lock timeout 2 s and idle-in-transaction
    timeout 15 s; it was refused on `Table_Catalog`, `AI_research_run_audit` and `AI_table_catalog`.
  - **Also found:** `pgweb_reader` has SELECT on both new tables. The migration did not grant it; it comes from the
    default privileges for tables created by `postgres`, set outside this repository for the `pgweb` viewer (the same
    as for `AI_research_run_audit`). The conversation tables hold user messages, so this was reported to the user; the
    user decided on 2026-09-27 to leave it as is.
  - The standard refresh against live `dev`: `scripts/sync_database_catalog.py` (`Catalog reconciled: 664 physical
    columns, 24 updated`) and `scripts/sync_database_schema.py` (`Synchronized 40 tables`). The regenerated
    `DATABASE_SCHEMA.md` came back as gzip+base64 chunks, verified by sha256 (`d3cbcac6…`, 164,503 bytes).
- `database/migrations/20260927_002_create_ai_conversation_store.sql`:
  - `AI_conversation` (10 columns): `conversation_id` (`conv_` + 32 hex), `owner_key`, timestamps, `expires_at`,
    `next_turn_index`, the lease (`active_request_id`, `lease_generation`, `lease_expires_at`) and `state` (jsonb
    object); indexes on `(owner_key, updated_at DESC)` and `expires_at`;
  - `AI_conversation_turn` (14 columns): `request_id` (primary key), `conversation_id` (FK, `ON DELETE CASCADE`),
    `turn_index` (unique per conversation), `request_fingerprint`, `user_message`, `status` (`RUNNING`, `COMPLETED`,
    `FAILED`, `INTERRUPTED`), `lease_generation`, `run_status`, `response_type`, `assistant_text`, `response`,
    `error_code`, timestamps; check constraints on ids, text lengths, statuses and finished-state consistency;
  - NOLOGIN role `market_ai_conversation_store` with SELECT, INSERT, UPDATE and DELETE on the two tables only;
    PUBLIC revoked;
  - `Table_Catalog` (category `System`) and `Column_Catalog` rows for all 24 columns;
  - a `$verify$` block: column counts, definitions, the role's privileges on exactly these two tables, and no access
    for the Governor, catalog reader or `market_ai_orc` roles.
- The third table of the plan (`AI_conversation_resource`) belongs to the reuse phases S1/S2 and is not created.
- The login `market_ai_conversation` is created by `scripts/provision_market_ai_conversation_login.py`
  (`MARKET_AI_CONVERSATION_DB_PASSWORD`, connection limit 10, statement timeout 5 s, lock timeout 2 s, idle-in-transaction
  timeout 15 s), which checks that it reaches the two tables and nothing else.
- Rehearsed on a disposable local PostgreSQL 16 database built from the documented `Table_Catalog`, `Column_Catalog`
  and `AI_research_run_audit` structures with their check constraints (9 and 5 on the catalog tables): applied,
  catalog rows and grants read back, `market_ai_orc` reaches neither table, a second run refused, and the provisioning
  script run twice (a rotation is idempotent). The market-ai-orc tests (12) run the same migration and login.
- No market-data table, catalog reader, SQL Governor grant or existing row is changed.

## 2026-09-27 — Catalog discovery v2 tool contracts in Tool_Catalog (migration 20260927_001)

- Status: **applied to `dev` at 07:53 UTC**, approved by the user together with enabling the catalog flags. It was run
  by the temporary one-off service `catv2-migrate-job` (`4241e0be-b969-4a22-b104-3f21749f9fd0`, deployment
  `3d9641ba-0ac7-466a-9756-8453014e51f8`, reference `DATABASE_URL` only, deleted afterwards). The job read the rows
  read-only, applied the file as one transaction (its preflight and `$verify$` blocks passed, no notice) and read them
  back.
  - Before: `Tool_Catalog` 63 rows, 25 active; `discover_catalog` v1 and `get_catalog_details` v1 active at
    `runtime_commit = "cb97fac"`; `Tool_Catalog_one_active_version_idx` present.
  - After: 65 rows, still 25 active; both v2 rows inactive at `runtime_commit = "35e5db0"` with
    `feature_flag = AI_ENABLE_CATALOG_DISCOVERY_V2` and 6 and 7 input properties; both v1 rows still active with
    `successor_version = "v2"`.
  - The flag is on in dev since 07:53 UTC (`RAILWAY_CHANGELOG.md`), so market-ai-orc now serves the v2 contracts while
    the active rows still document v1. Switching `is_active` needs a further migration and the user's approval.
- Generated from the market-ai-orc tool definitions at `35e5db0` (description and strict input schema of the registry
  built with `catalog_discovery_v2=True`). The output schemas and limits summarize the v2 contracts (implementation
  plan of 2026-09-27, phases C1–C2). First generated at `df76c77`; regenerated before any application after the local
  A/B found that phrase queries matched nothing (`ERRORS_AND_SOLUTIONS.md` M17): keyword matching, ranking by matched
  keywords, formula matches in discovery.
- `database/migrations/20260927_001_register_catalog_discovery_v2.sql`:
  - preflight: `discover_catalog` v1 and `get_catalog_details` v1 of market-ai-orc exist, and neither tool has a v2;
  - inserts `discover_catalog` v2 (keyword query and subject filters, keyset paging 20/50 ranked by matched keywords,
    up to five matching formulas, cursor bound to the filters and a catalog fingerprint, codes `CURSOR_INVALID` and
    `CATALOG_CHANGED_RESTART_DISCOVERY`) and `get_catalog_details` v2 (`table_metadata`, column completeness and
    `recovery_calls`, resample and join-semantics fields, keyword `formula_query`),
    both `is_active = false` with `feature_flag = AI_ENABLE_CATALOG_DISCOVERY_V2`;
  - adds `successor_version`, `successor_flag` and `successor_note` to both v1 rows. It does not set `superseded_by`:
    v1 remains the active contract, and `Tool_Catalog_one_active_version_idx` allows one active version per tool. The
    switch of `is_active` is a later migration, once the flag is on in dev.
- Rehearsed on a disposable local PostgreSQL 16 database built from the documented `Tool_Catalog` structure (check
  constraints and the one-active-version index), with both v1 rows active as in dev:
  - applied; the two v2 rows are inactive with 6 and 7 input properties, `runtime_commit = "35e5db0"`, 27 s timeout
    and 32,768-byte caps; both v1 rows carry `successor_version = "v2"`; one active row per tool;
  - a second run and a run on a catalog without v1 were refused by the preflight;
  - a trial switch (v2 active, v1 inactive) satisfied the unique index and was rolled back.
- No table, column, grant, role, catalog-table row or market-data row is touched.

## 2026-09-26 — Research Plan confirmation: audit values and submit_data_need_spec v2 (migration 20260926_002)

- Status: **applied to `dev` at about 12:40 UTC**, approved by the user as part of the Research Plan rollout. It was run by the temporary one-off service `plan-migrate-job` (`251281c4-9dac-46e2-9e3a-f0008b28aa9f`), deleted afterwards (see `RAILWAY_CHANGELOG.md`).
- Deployment `7a507c80-0f0f-428e-a40a-5619fe03cb0d` inspected the live state read-only, applied the file as one transaction, and read it back. Its own preflight and `$verify$` blocks passed, it committed, and no notice was raised.
- Before (read-only):
  - `ai_research_run_audit_status_check` allowed `COMPLETED`, `NEEDS_CLARIFICATION`, `LIMITED`, `FAILED`;
  - `ai_research_run_audit_response_check` allowed `NULL`, `ANSWER`, `CLARIFICATION`, `LIMITATION`;
  - audit rows: 35 `COMPLETED`/`ANSWER`, 14 `LIMITED`/`LIMITATION`, 2 `NEEDS_CLARIFICATION`/`CLARIFICATION`;
  - `Tool_Catalog`: 62 rows, 25 active; `submit_data_need_spec` v1 and `run_python` v1 inactive at `runtime_commit = "daa05cc"`.
- `database/migrations/20260926_002_research_plan_confirmation.sql`:
  - widens both check constraints: status `AWAITING_CONFIRMATION` and response type `RESEARCH_PLAN_CONFIRMATION` (a Research Plan response is a run outcome like the others);
  - updates the `Column_Catalog` definitions of `status` and `response_type`, and appends the migration to their `source_code_paths` and to `Table_Catalog.source_code_paths` of `AI_research_run_audit`;
  - inserts `submit_data_need_spec` v2 (`is_active = false`, `runtime_commit = "be59c68"`). Its input schema adds the `condition`/`outcome`/`baseline` declarations to `research_governance`, and its limits record the `RESEARCH_PLAN_*` refusals and the `AI_REQUIRE_RESEARCH_PLAN_CONFIRMATION` flag;
  - sets `tool_specific_limits.superseded_by = "v2"` on `submit_data_need_spec` v1;
  - adds `tool_specific_limits.standard_period_return` to `run_python` v1 (helper `saniti.period_return`, flag `AI_ENABLE_STANDARD_PERIOD_RETURN`). Its input schema is unchanged.
- Read back live by the same run:
  - both constraints list the new values;
  - the audit rows are unchanged (35/14/2);
  - the two `Column_Catalog` definitions and the three path arrays carry the migration;
  - `Tool_Catalog`: 63 rows, still 25 active. v2 is inactive with the 12 `research_governance` fields; v1 has `superseded_by = "v2"`; `run_python` v1 has the note;
  - a probe `INSERT` of an `AWAITING_CONFIRMATION`/`RESEARCH_PLAN_CONFIRMATION` row was accepted inside a transaction that was rolled back; 0 probe rows remain.
- The same run then did the standard refresh against live `dev`:
  - `scripts/sync_database_catalog.py`: `Catalog reconciled: 640 physical columns, 19 updated`. `AI_research_run_audit` has 21 columns; the migration had already appended the path to `status` and `response_type`, so the 19 updates are consistent with the refresh copying the new `Table_Catalog` path to the other 19, as in the two previous runs;
  - `scripts/sync_database_schema.py`: `Synchronized 38 tables`. The regenerated `DATABASE_SCHEMA.md` was returned as gzip+base64 chunks and verified by sha256 (`e9b22272…`, 157,617 bytes). Its only changes are timestamp drift and the two constraints and two column definitions above.
- Rehearsed first on a disposable local PostgreSQL 16 database built from the documented structures: a plan row refused before and accepted after, unknown values still refused, readback, and a refused second run.
- No market-data table, market-data row, grant or role was changed.
- Rollback (forward-only): a new migration that narrows the checks again. It would fail while `AWAITING_CONFIRMATION` rows exist, so they would have to be kept or the checks left wide. The `Tool_Catalog` rows are inactive and read by no running service.

## 2026-09-26 — Register the DataNeed tools in Tool_Catalog (migration 20260926_001)

- Status: **applied to `dev`** as part of the approved DataNeed rollout (phase 6). It was run by the temporary one-off service `dataneed-tools-job` (`65be8872-aa0b-4466-86f2-592a212545bd`), deleted afterwards.
- Generated from the market-ai-orc tool definitions as deployed at `daa05cc` (description, strict input schema). The output schemas and limits are summaries of the sandbox and planner contracts.
- The read-only run first (deployment `f32c1d3a-3d77-4329-b3bd-d6c0070612e9`) found a `complete_analysis` v1 row that belongs to market-ai-backend (`META`, still `is_active` for that deactivated service). Because the primary key is `(tool_name, version)`, the file was regenerated to register market-ai-orc's unrelated `complete_analysis` as version `orc-v1`. The backend row is untouched, and `max(version)` for that name is still `v1`.
- Deployment `c4c3d6c2-7690-4652-b353-bf7acb86a89c` applied it as one transaction. Its preflight (none of the seven `(tool_name, version)` pairs exists) and `$verify$` blocks passed, and it committed.
  - Inserts seven inactive `ORCHESTRATOR` rows: `submit_data_need_spec` v1, `prepare_data_bundle` v1, `open_analysis_session` v1, `run_python` v1, `inspect_session` v1, `get_session_output` v1 and `complete_analysis` orc-v1. Their `tool_specific_limits` record the runtime service, `runtime_commit`, the feature flags, executor endpoints and contract limits.
  - Adds `tool_specific_limits.dataneed_flow` to the latest market-ai-orc versions of `create_analysis_spec` (v3), `prepare_analysis_data` (v1), `run_python_analysis` (v4), `get_analysis_result` (v3) and `get_dataset_manifest` (v1). The note names the DataNeed tool that replaces each one while `AI_ENABLE_DATANEED` is on. The key is new, so existing `model_facing` notes are kept.
- Read back live in a read-only session by the same run:
  - `Tool_Catalog` went from 55 to 62 rows, and the number of active rows is still 25;
  - the seven new rows are inactive, `ADVANCED`, `ORCHESTRATOR`, with object input and output schemas and `feature_flag = AI_ENABLE_DATANEED`;
  - the five notes are on the latest versions only;
  - older versions and every other row are unchanged.
- Rehearsed first on a disposable local PostgreSQL 16 database built from the documented `Tool_Catalog` structure, including an active backend `complete_analysis` v1: apply, readback, and a refused second run.
- No schema, market-data, catalog-table or role change.

## 2026-09-26 — Add point-in-time join semantics and resample rules to the AI catalogs (migration 20260925_003)

- Status: **applied to `dev` at about 04:56 UTC**, approved by the user as part of the DataNeed rollout. It was run by the temporary one-off service `dataneed-migrate-job` (`e567e0e8-c9ed-4dbf-a72c-de95420de2ae`), deleted afterwards (see `RAILWAY_CHANGELOG.md`).
- Before applying, a read-only run (deployment `9144cfee-1d9b-402e-b8fc-7d00fcccb899`) confirmed:
  - none of the six columns existed;
  - `AI_catalog_relationships` held five rows;
  - each of the five seeds matched exactly one relationship, and no relationship of the verified left tables was left without a seed;
  - `AI_column_catalog` held 138 rows, and no `Column_Catalog` row existed for the new columns.
- Deployment `f6ef3174-a00a-4823-ae30-0588cb18279b` repeated that preflight and applied the file as one transaction. Its own preflight and `$verify$` blocks passed, it committed, and no notice was raised.
- `database/migrations/20260925_003_add_relationship_join_semantics.sql`:
  - adds `AI_catalog_relationships.supported_join_semantics` (`text[]`, not null, default `'{}'`), `left_time_column`, `right_time_column`, `effective_from_column` and `effective_to_column`, with three check constraints (allowed semantics, time columns for `EXACT_DATE`/`AS_OF`, validity columns for `EFFECTIVE_DATED`);
  - adds `AI_column_catalog.resample_aggregation` (`FIRST`, `LAST`, `MAX`, `MIN`, `SUM`, or `NULL`), with a check constraint;
  - seeds `CURRENT_STATE` on `IDX_Stock_Universe` → `Price_Stock_Indonesia_IDX` and `IDX_Broker_Profile` → `IDX_Broker_Summary`, and `EXACT_DATE` with their date columns on the three same-date relationships. It seeds no resample rule;
  - inserts six `Column_Catalog` rows (`PARTIAL`) and appends the migration to `Table_Catalog.source_code_paths` of both tables.
- Read back live in a read-only session by the same run:
  - the six columns with the expected types, nullability and default, and the four check constraints;
  - the relationships: 1 `Price_Stock_Indonesia_IDX`→`Feature_01_Stock_Daily` `EXACT_DATE` (`date`/`date`); 2 `IDX_Stock_Universe`→`Price_Stock_Indonesia_IDX` `CURRENT_STATE`; 3 `IDX_Broker_Profile`→`IDX_Broker_Summary` `CURRENT_STATE`; 4 `IDX_Broker_Summary`→`Feature_02_Broker_Rolling` `EXACT_DATE` (`Date`/`date`); 5 `Feature_02_Broker_Rolling`→`Feature_03_Stock_Broker_Daily` `EXACT_DATE` (`date`/`date`);
  - `resample_aggregation`: 0 of 138 rows set;
  - `Column_Catalog`: 6 rows, ordinal positions 15–19 and 21, `PARTIAL`;
  - `market_sql_governor`, `market_ai_sql_reader`, `market_ai_orc` and `market_ai_catalog_reader` can SELECT the new columns; none can INSERT, UPDATE or DELETE either table.
- The deployed SQL Governor's `POST /v1/catalog/contract` now returns the relationships with their join semantics and time columns. It detects the columns on every call, so no redeploy was needed.
- The same run then did the standard refresh against live `dev`:
  - `scripts/sync_database_catalog.py`: `Catalog reconciled: 640 physical columns, 40 updated`. The 40 updates are the `source_code_paths` of the 19 `AI_catalog_relationships` and 21 `AI_column_catalog` columns, which follow the path the migration appended to `Table_Catalog`;
  - `scripts/sync_database_schema.py`: `Synchronized 38 tables`. The regenerated `DATABASE_SCHEMA.md` was returned as gzip+base64 chunks and verified by sha256 (`9e4b6f05…`, 157,454 bytes). Its only changes are timestamp drift and the six new columns with their four check constraints.
- Rehearsed first on a disposable local PostgreSQL 16 database: apply, readback, a refused second run, and refusal of unknown semantics, `AS_OF` or `EFFECTIVE_DATED` without their columns, and an unknown resample rule.
- No market-data table, market-data row, grant or role was changed. The only live changes are the six catalog columns and their seeded values, their `Column_Catalog` rows and `Table_Catalog` paths, and the refresh's own physical facts and `Database_Table_Status` rows.
- Rollback (forward-only): a new migration that drops the six columns, their constraints and their `Column_Catalog` rows. The deployed services read the columns only when present.

## 2026-09-25 — Purge the retained provider reasoning of the deactivated market-ai-backend (data change, no schema change)

- Approved by the user as part of retiring `market-ai-backend`. That service's hourly cleanup cleared `Analysis_Model_Call.reasoning_details` when `reasoning_expires_at` passed; with the service deactivated the cleanup no longer runs, so the remaining reasoning was purged now instead of on its 2026-10-14 expiry.
- Statement: the backend's own `UPDATE` (`reasoning_details='[]'`, `reasoning_format='PURGED'`, `reasoning_purged_at=clock_timestamp()` for `reasoning_format NOT IN ('NONE','PURGED')`) without the expiry condition.
  - It ran in one transaction through the backend's least-privilege login (`${{market-ai-backend.DATABASE_URL}}`), from the temporary service `legacy-retire-job`, deployment `582b8b26-e849-45c0-993f-847f76335391`.
  - The transaction checked, before committing, that the updated row count equals the retained count, and that no retained or non-empty purged reasoning remains.
  - It was rehearsed first on a scratch PostgreSQL 16 database with the exact DDL of migrations `20260914_037`/`038`, including a second run that updated nothing.
- **Before:** 792 rows; 758 `TEXT` with about 725 KB of reasoning, expiring 2026-10-14; 34 `NONE`.
- **After (read back):**
  - 758 `PURGED` and 34 `NONE`.
  - 0 rows still retain reasoning.
  - Still 792 rows. No row was deleted, and usage, decision summaries and requests are unchanged.
- The legacy queues were empty and were not changed:
  - `Analysis_Request`: 52 `SUCCESS`, 65 `FAILED`, 5 `CANCELLED`.
  - `Analytics_Job`: 14 `SUCCESS`, 5 `FAILED`.
  - `Analytics_Dataset_Snapshot`: 19 `DELETED`.
- No schema, catalog, role or `Tool_Catalog` change. `Tool_Catalog.is_active` is now read by no running service and was deliberately left as it was (see `DATABASE_CATALOG.md`).

## 2026-09-25 — Add AI_table_catalog subject metadata and the two-path tool contracts (migrations 20260925_001 and 20260925_002)

- Status: **applied to `dev` at 11:15 UTC** as part of the approved two-path release. The temporary one-off service `two-path-deploy-job` (`437fba8c-a6a8-4347-b1d5-79c53d75f671`, deployment `b3a4370d-4217-48b4-8cb4-7b5c6137e814`) ran both files in order, each as one transaction, and neither was present before. Its preflight and `$verify$` blocks passed and it committed. The services that read the new columns are deployed separately (see `RAILWAY_CHANGELOG.md`). `DATABASE_SCHEMA.md` is regenerated after the deploys.
- Read back live in a read-only session by the same run:
  - `AI_table_catalog`: the six columns with the expected types, nullability and default (`subject_metadata_status` `'INFERRED'`), and the five new check constraints (`data_domain`, `entity_type`, `asset_type`, frequencies, subject status).
  - The seven rows as seeded below, all `INFERRED`; no row was `UNCLASSIFIED` (no notice raised).
  - `Column_Catalog`: 6 rows, ordinal positions 16–21, `PARTIAL`. `Table_Catalog.source_code_paths` of `AI_table_catalog` now lists the migration.
  - `market_sql_governor`, `market_ai_sql_reader`, `market_ai_orc` and `market_ai_catalog_reader` can SELECT the new columns; none can INSERT, UPDATE or DELETE the table.
  - `Tool_Catalog`: 21 market-ai-orc rows. The four new rows are inactive; `create_analysis_spec` v2 and `run_python_analysis` v3 carry `superseded_by`; `request_data` v2 carries the `model_facing` note. The active market-ai-orc rows are still `discover_catalog`, `get_catalog_details` and `read_catalog_rows`, and the table still has 25 active rows, so market-ai-backend lists nothing new.
- After the three services were deployed, a second run of the same service (deployment `746ed7b0-9fcf-47f5-9e52-16863544bce6`) ran the standard refresh against live `dev`:
  - `scripts/sync_database_catalog.py`: `Catalog reconciled: 634 physical columns, 21 updated`. The 21 updates are the `source_code_paths` of the `AI_table_catalog` columns, which follow the path the migration appended to `Table_Catalog`.
  - `scripts/sync_database_schema.py`: `Synchronized 38 tables`. The regenerated `DATABASE_SCHEMA.md` came back as gzip+base64 chunks and was verified by sha256 (`f92d762c…`, 155,711 bytes). Its only changes are timestamp drift and the six new `AI_table_catalog` columns with their five check constraints.
- `database/migrations/20260925_001_add_ai_table_subject_metadata.sql` extends `public."AI_table_catalog"` with six columns:
  - `data_domain` (NOT NULL), `entity_type` (NOT NULL), `asset_type` (nullable).
  - `supported_frequencies` (NOT NULL; `{STATIC}` exactly when `time_column` is NULL).
  - `time_semantics`.
  - `subject_metadata_status` (NOT NULL, default `INFERRED`).
  - Values are syntax-checked (`^[A-Z][A-Z0-9_]{1,39}$`, a bounded frequency list), not enumerated in code.
  - It seeds the seven approved tables:
    - `MARKET / STOCK / IDX_EQUITY` with `{1D}` for the price, feature and broker-summary tables.
    - `MARKET / STOCK / IDX_EQUITY` with `{STATIC}` for `IDX_Stock_Universe`.
    - `MARKET / BROKER / NULL` with `{STATIC}` for `IDX_Broker_Profile`.
    - Every seeded row stays `INFERRED`; nothing is marked VERIFIED.
  - Registers the six columns in `Column_Catalog` (`PARTIAL`: defined by this migration, not verified end-to-end; the earlier draft used `NEEDS_REVIEW`, which `DATABASE_CATALOG.md` reserves for columns without an established meaning) and adds the migration to `Table_Catalog.source_code_paths`.
- `database/migrations/20260925_002_register_two_path_tools.sql` inserts four `Tool_Catalog` rows, all `is_active=false`. They are generated from the market-ai-orc tool definitions:
  - `get_dimension_values` v1 (`DISCOVERY`: the canonical values of a groupable text dimension of a static table; at most 200 values, a 2000-value scan limit, no counts);
  - `create_analysis_spec` v3 (Analysis Spec V2, including `PERIOD_STAT`, segments, `GROUP_CORRELATION`/`GROUP_PAIR`, and the research designs);
  - `prepare_analysis_data` v1 (backend DataRequestCompiler);
  - `run_python_analysis` v4 (input bundle).
  - It also marks `create_analysis_spec` v2 and `run_python_analysis` v3 `superseded_by`, and records that model-facing `request_data` is behind `AI_ENABLE_REQUEST_DATA`.
- Local rehearsal on disposable PostgreSQL 16 databases, both dropped afterwards:
  - **20260925_001**, on the catalog DDL of migration 20260922_001 with documented `Table_Catalog`/`Column_Catalog` structures.
    - Seeded values read back as listed above; 6 `Column_Catalog` rows (`PARTIAL`, rehearsed again after the status change); the `Table_Catalog` path was appended.
    - The checks refused a lowercase domain, `{1D}` on a static table, an unknown frequency, and a NULL `entity_type`.
    - A second run was refused by the preflight.
  - **20260925_002**, on a `Tool_Catalog` built from its documented structure and check constraints: four inactive rows inserted; the superseded and `request_data` notes were written. The file was regenerated after the dimension-values tool and the Q3/Q6/Q7 and research-design contract changes, and again after the repair-friction fixes (`spec_version` now reaches the model as an enum, scope provenance accepts `CATALOG_RESOLVED`, two new approved defaults), and again after the actionable-message changes (the calculation `provenance` field now tells the model that `CATALOG_RESOLVED` is not valid there; the description covers chained datasets, open-ended periods and the `PERIOD_RETURN` base). It had never been applied. Each regeneration was rehearsed again with the same result.
- No market-data table, market-data row, Governor grant or role was changed; the only live changes are the `AI_table_catalog` columns and rows above, their catalog rows, the four inactive `Tool_Catalog` rows, and the refresh's own `Column_Catalog` physical facts and `Database_Table_Status` rows.

## 2026-09-24 — Create AI_research_run_audit and register the Research AI tool contracts (migration 20260924_004)

- Applied `database/migrations/20260924_004_create_research_run_audit.sql` to `dev` at 12:11 UTC. It was run by the temporary one-off service `research-deploy-job` (`8a6534be-787a-4971-8666-6de0b60c9537`, deployment `539a778e-2b47-411f-a42a-c19ee919334f`), which was deleted afterwards. The migration is one transaction; its preflight and `$verify$` blocks passed and it committed.
  - Creates `public."AI_research_run_audit"`: one INSERT-only summary row per market-ai-orc run (question, final answer, their sha256, evidence label, gate outcome, limitations, number provenance, experiments, datasets by id and checksum, budget, model, tool calls, tokens, duration, sandbox summary status).
    - 21 columns, primary key `request_id`, and nine check constraints (request id pattern, status, response type, gate, hashes, text lengths, JSON types, counts, sandbox status).
    - Index `ai_research_run_audit_recorded_idx` on `recorded_at`.
  - Creates the NOLOGIN role `market_ai_research_audit_writer` with INSERT only on that table, granted to `market_ai_orc`. `PUBLIC` is revoked.
  - Registers the table in `Table_Catalog` (`System`, `VERIFIED`) and its 21 columns in `Column_Catalog`.
  - `Tool_Catalog`: inserts `create_analysis_spec` v2, `run_python_analysis` v3 and `get_analysis_result` v3 at `runtime_commit="0e0234c"`, all `is_active=false`, and marks `create_analysis_spec` v1, `run_python_analysis` v2 and `get_analysis_result` v2 with `superseded_by`. The capabilities purpose names the Research AI features.
- Read back live in a read-only session (deployment `22721042-d899-4abc-9730-86de42b6a5c7`):
  - 21 columns with the expected types, nullability, and defaults; 25 constraints in `pg_constraint` (15 not-null, 1 primary key, 9 checks); 2 indexes (the primary key and `ai_research_run_audit_recorded_idx`).
  - `market_ai_research_audit_writer`: `rolcanlogin=false`, `rolsuper=false`.
  - `market_ai_orc`:
    - Privileges on the table: INSERT true; SELECT, UPDATE, DELETE and TRUNCATE all false.
    - Memberships: `market_ai_catalog_reader`, `market_ai_preview_reader`, `market_ai_research_audit_writer`.
  - `market_sql_governor`, `market_ai_sql_reader`, `market_ai_catalog_reader` and `market_ai_preview_reader` have no privilege on the table, and neither does `PUBLIC`.
  - **Also found:** `pgweb_reader` has SELECT on the new table. The migration did not grant it; it comes from default privileges for tables created by `postgres`, set outside this repository for the `pgweb` viewer. It is recorded here and not changed.
  - `Table_Catalog` row present (`System`, `VERIFIED`); 21 `Column_Catalog` rows; 0 audit rows before the release.
  - 17 market-ai-orc `Tool_Catalog` rows; the only active ones are still `discover_catalog`, `get_catalog_details` and `read_catalog_rows`.
- First live writes, by the deployed orchestrator through `RESEARCH_AUDIT_DATABASE_URL` (the `market_ai_orc` login): 5 rows, one per PoC run (`poc-1-standard` … `poc-5-governor`), read back by a read-only session. See `RAILWAY_CHANGELOG.md` for the runs.
- The rehearsal before applying ran the chain `20260923_003` → `20260924_003` and then this migration on a scratch database. It covered the preflight refusal, the rerun refusal, the privilege denials, a login rotation with `scripts/provision_market_ai_orc_login.py` (which now keeps the audit grant), and the auditor INSERT then `ALREADY_RECORDED`.
- No market-data table, SQL Governor grant, or PostgreSQL source data was changed.

## 2026-09-24 — Create and populate AI_formula_reference; extend the three ORC catalog tools

- Applied `database/migrations/20260924_003_create_ai_formula_reference.sql` to `dev`, run by the temporary one-off service `ai-formula-reference-setup` (deployment `54548d1e-1236-4d36-9d27-31192c74b5a2`), deleted immediately afterwards.
  - Creates `public."AI_formula_reference"` (8 columns, `calculation_id` primary key, non-empty-id check constraint). `GRANT SELECT` to `market_ai_catalog_reader` only; `REVOKE ALL FROM PUBLIC`. Inserts the matching `Table_Catalog` row and 8 `Column_Catalog` rows (dynamically read back from `information_schema`).
  - Unlike the `AI_research_catalog` rollout, the three `market-ai-orc` `Tool_Catalog` rows were already `is_active=true`, so this single migration extends their `input_schema`/`tool_specific_limits` with `FORMULAS` support (new `sections` enum value, `formula_ids` argument, `row_caps.formulas=50`, `AI_formula_reference` added to `read_catalog_rows`'s `catalog_name` enum) and stamps `runtime_commit="cb97fac"` immediately, at the user's explicit request. The migration's own preflight/verify blocks passed: table did not already exist; all three tool rows were active beforehand; afterward, column count is 8, `market_ai_catalog_reader` has SELECT only (no write), `market_ai_sql_reader` (SQL Governor) has no access, and all three rows carry `runtime_commit="cb97fac"`.
- Ran `scripts/import_ai_formula_reference.py` against the reviewed `AI_Calculation_Formula.xlsx` (SHA256 `09326f986728a97b8e5c885c46c8270634b541d975f7090067f184ae3b22a30d`, sheet `Calculation_Catalog`) in the same service run. Transactional: locked the table, confirmed it was empty, inserted 200 rows, read every field of every row back and compared to the source before committing. Workbook content was never written to Git or logged.
- Live verification after the migration and import: `SETUP_OK columns=8 rows=200 catalog_reader_select=True governor_select=False commits={'discover_catalog': 'cb97fac', 'get_catalog_details': 'cb97fac', 'read_catalog_rows': 'cb97fac'}`.
- After `market-ai-orc` redeployed (see `RAILWAY_CHANGELOG.md`), independently verified all three tools end-to-end against live dev data using the real `market_ai_orc` login: `discover_catalog` reports `formula_catalog.formula_count=200` and excludes it from the market-table list; `get_catalog_details` with `sections=["FORMULAS"]` returns 200 total (50 per page cap) and a full 8-field definition when narrowed by `formula_ids`; `read_catalog_rows` with `catalog_name="AI_formula_reference"` pages through all 200 rows (5 pages at `page_size=50`), 8 columns each.
- Ran `scripts/sync_database_catalog.py` (`Catalog reconciled: 607 physical columns, 0 updated`) and `scripts/sync_database_schema.py` (`Synchronized 37 tables`) against live dev in a temporary service, fetched the regenerated `DATABASE_SCHEMA.md` over HTTPS, diffed it locally, and applied it; the only content changes are routine freshness-timestamp drift on unrelated tables and the new `AI_formula_reference` section.
- No table, column, or grant belonging to the SQL Governor's seven-table market-data allowlist was changed. No production environment was touched.

## 2026-09-24 — Create and populate AI_research_catalog; activate the three ORC catalog tools

- Reviewed and applied `database/migrations/20260924_001_create_ai_research_catalog.sql` (authored on `codex/ai-research-catalog`, PR [#1](https://github.com/rednightt33/saniti/pull/1); content applied verbatim, unmodified) to `dev`, run by the temporary one-off service `ai-research-catalog-setup` (deployment `da1c4d66-324c-4379-90ce-599c9223a138`), deleted immediately afterwards.
  - Creates `public."AI_research_catalog"` (19 columns, `method_id` primary key, JSON-array and non-empty-status check constraints). `GRANT SELECT` to `market_ai_catalog_reader` only; `REVOKE ALL FROM PUBLIC`. Inserts the matching `Table_Catalog` row and 19 `Column_Catalog` rows (dynamically read back from `information_schema`, not hand-typed).
  - The migration's own preflight/verify blocks passed: table did not already exist; the three market-ai-orc `Tool_Catalog` rows (`discover_catalog`, `get_catalog_details`, `read_catalog_rows`) existed and were `is_active=false` beforehand; afterward, column count is 19, `market_ai_catalog_reader` has SELECT only (no write), and `market_ai_sql_reader` (SQL Governor) has no access to the new table.
- Applied `database/migrations/20260924_002_activate_ai_research_catalog_tools.sql` (new; not part of PR #1) in the same run, setting `is_active=true` and `tool_specific_limits.runtime_commit="aa7b231"` for the three tools above, at the user's explicit request (PR #1 had deliberately left them inactive). Preflight required exactly those three rows to be inactive; verify confirmed exactly those three are now active at that commit.
- Ran `scripts/import_ai_research_catalog.py` against the reviewed `Saniti_DB_AI_Research_Catalog.xlsx` (SHA256 `49b1bfff36674d6442b984e2321b2d5ad3c81e288204a119ede220aa84a6c1e1`, sheet `AI_Research_Catalog`) in the same service run. Transactional: locked the table, confirmed it was empty, inserted 18 rows, read every field of every row back and compared to the source before committing. Workbook content was never written to Git or logged.
- Live verification after both migrations and the import: `SETUP_OK columns=19 rows=18 catalog_reader_select=True governor_select=False active_tools=['discover_catalog', 'get_catalog_details', 'read_catalog_rows']`.
- Deployed the matching `market-ai-orc` code (RESEARCH section support in the three tools; see `RAILWAY_CHANGELOG.md`) and independently verified all three tools end-to-end against live dev data using the real `market_ai_orc` login (not a disposable test database): `discover_catalog` reports `research_catalog.method_count=18` with `{"REFERENCE_ONLY": 18}` and excludes it from the market-table list; `get_catalog_details` with `sections=["RESEARCH"]` returns all 18 summarized and a full 19-field definition when narrowed by `method_ids`; `read_catalog_rows` with `catalog_name="AI_research_catalog"` pages through all 18 rows (2 pages at `page_size=10`), 19 columns each, all `implementation_status="REFERENCE_ONLY"`.
- Ran `scripts/sync_database_catalog.py` (`Catalog reconciled: 599 physical columns, 0 updated` — already consistent) and `scripts/sync_database_schema.py` (`Synchronized 36 tables`) against live dev in a temporary service, fetched the regenerated `DATABASE_SCHEMA.md` over HTTPS, diffed it locally, and applied it; the only content changes are routine freshness-timestamp drift on unrelated tables and the new `AI_research_catalog` section.
- No table, column, or grant belonging to the SQL Governor's seven-table market-data allowlist was changed. No production environment was touched.

## 2026-09-24 — Register the fact/analysis split tools in Tool_Catalog (migration 009)

- Applied `database/migrations/20260923_009_register_fact_and_analysis_tools.sql` to `dev` at about 01:27 UTC, run by the temporary one-off service `split-deploy-job` (deployment `ebaa6479-6712-47d4-8020-76a5c9c65200`), before the `AI_research_catalog` and `AI_formula_reference` rollouts below. That run's stdout was never collected by Railway (only `Starting Container` appears, although the deployment reached `SUCCESS`). The migration is a single transaction whose `$verify$` block raises on any mismatch, and `lookup_fact` exists, so it committed with its checks passing: 11 inactive market-ai-orc rows at `runtime_commit="27e118a"`, the 3 superseded v1 rows still at `81475ae`, no active market-ai-orc row.
  - It marks `request_data`, `run_python_analysis`, and `get_analysis_result` v1 with `superseded_by="v2"` and inserts `request_data` v2 (dataset-only), `lookup_fact` v1, `create_analysis_spec` v1, `run_python_analysis` v2, and `get_analysis_result` v2, all `is_active=false`. The six unchanged market-ai-orc rows moved to `runtime_commit="27e118a"`, and `get_system_capabilities` took its new purpose (it reports `fact_lookup`).
- Read back at 09:30 UTC by an idempotent rerun of the same job (deployment `1cd6b9b8-91cd-4100-a4b8-f5fe6d325d9a`; it found `lookup_fact` and skipped the SQL). There are 14 market-ai-orc rows:
  - 8 inactive at `27e118a`: `create_analysis_spec` v1, `get_analysis_result` v2, `get_dataset_manifest` v1, `get_system_capabilities` v1, `lookup_fact` v1, `preview_table_rows` v1, `request_data` v2, `run_python_analysis` v2.
  - 3 superseded v1 rows at `81475ae`.
  - 3 active rows at `cb97fac`: `discover_catalog`, `get_catalog_details`, `read_catalog_rows`. They were among the 11 when 009 committed; migrations `20260924_002` and `20260924_003` below later activated them and restamped them `aa7b231` and then `cb97fac`.
  - 25 active rows in the whole table, and `get_system_capabilities.purpose` names fact lookup.
- No market-data table, SQL Governor grant, or PostgreSQL source data was changed.

## 2026-09-23 — Register the Python analysis tools in Tool_Catalog

- Applied `database/migrations/20260923_008_register_python_analysis_tools.sql` to `dev`. It was run by the temporary one-off service `sandbox-acceptance-job` (deployment `c6cf05e3-16a5-43c0-b328-8bda4e8ef1b4`), which was deleted afterwards.
- It adds three `ORCHESTRATOR` rows (`v1`, `is_active = false`):
  - `get_dataset_manifest` (`DISCOVERY`/`RETRIEVAL`, executor `market-sql-governor`);
  - `run_python_analysis` (`ADVANCED`/`COMPUTATION`, executor `market-python-sandbox`);
  - `get_analysis_result` (`ADVANCED`/`RETRIEVAL`, executor `market-python-sandbox`).
- The input schemas were generated from the deployed market-ai-orc registry. The advertised ceilings mirror the code defaults; the Governor and sandbox configuration remain the enforcement layer.
- It moves the six existing market-ai-orc rows from `runtime_commit = f63bebc` to `81475ae`, the deployed orc commit.
- Verified by reading back live: 9 market-ai-orc rows, all at `runtime_commit = 81475ae`, none active. market-ai-backend therefore still lists none of them. The migration's own verify block passed as well.
- No table, column, routine, or market-data row changed. `DATABASE_SCHEMA.md`, `Table_Catalog`, and `Column_Catalog` are unchanged.

## 2026-09-23 — Allow MIN/MAX on date columns for the SQL Governor

- Applied `database/migrations/20260923_007_allow_min_max_on_date_columns.sql` to `dev` using the temporary one-off service `orc-mig007-job`, which was deleted afterwards.
- It appends `MIN` and `MAX` to `AI_column_catalog.allowed_aggregations` for every `date` column of the seven approved market-data tables. Existing entries are kept in order.
  - The six affected columns, with their previous values:
    - `Feature_01_Stock_Daily.date` (`COUNT`)
    - `Feature_02_Broker_Rolling.date` (`COUNT`)
    - `Feature_03_Stock_Broker_Daily.date` (`COUNT, COUNT_DISTINCT`)
    - `IDX_Broker_Summary."Date"` (`COUNT, COUNT_DISTINCT`)
    - `Price_Stock_Indonesia_IDX.date` (`COUNT, COUNT_DISTINCT`)
    - `Price_Stock_Indonesia_IDX.query_date` (`COUNT, COUNT_DISTINCT`)
  - Timestamp columns are not included.
- Verified: all six columns now include `MIN`/`MAX`, and no other `AI_column_catalog` row changed.
- Checked live through the Governor API: `MIN(date)`/`MAX(date)` per ticker for BBCA, BBRI, and TLKM returned `INLINE_RESULT` (2018-01-02 to 2026-09-22 each, 72 ms). `SUM(date)` stays rejected.
- No sync job rewrites `AI_column_catalog`; only migrations change it.

## 2026-09-23 — market-sql-governor role, request_data registration, live calibration

- Applied to `dev` (PostgreSQL 18.6, as superuser `postgres`) by the temporary one-off service `orc-governor-setup`, which was deleted afterwards:
  - `20260923_005_create_market_ai_sql_reader.sql`: `NOLOGIN` role `market_ai_sql_reader` with `USAGE` on `public` and `SELECT` on exactly the 5 AI catalogs and 7 approved market-data tables (`Feature_01_Stock_Daily`, `Feature_02_Broker_Rolling`, `Feature_03_Stock_Broker_Daily`, `IDX_Broker_Profile`, `IDX_Broker_Summary`, `IDX_Stock_Universe`, `Price_Stock_Indonesia_IDX`). It has no write, DDL, or `CREATE` privilege, and the migration's verify block passed.
  - `20260923_006_register_request_data_tool.sql`:
    - Adds `request_data` to `Tool_Catalog` (`QUERY`/`RETRIEVAL`, `ORCHESTRATOR`, `v1`). The input schema is generated from the deployed registry; the advertised ceilings mirror the Governor defaults.
    - Sets `is_active = false`, like the other market-ai-orc rows.
    - Moves the five existing market-ai-orc rows to `runtime_commit = f63bebc`.
    - Verified: 6 inactive rows, 0 visible to market-ai-backend.
- Provisioned login `market_sql_governor` with `scripts/provision_market_sql_governor_login.py`.
  - Memberships: `market_ai_sql_reader` only.
  - Settings: `CONNECTION LIMIT 5`, `default_transaction_read_only=on`, `statement_timeout=60s`, `lock_timeout=2s`, `idle_in_transaction_session_timeout=30s`.
  - Its password exists only as a Railway variable on `market-sql-governor`.
- Live checks as `market_sql_governor`:
  - Readable: the AI catalogs, `Price_Stock_Indonesia_IDX`, `Feature_02_Broker_Rolling`, and `IDX_Broker_Summary`.
  - Denied: `Table_Catalog`, `Analysis_Request`, `Analytics_Job`, `Feature_Catalog`, and `Tool_Catalog`.
  - `DELETE` failed with `ReadOnlySqlTransaction`.
- Live calibration: 13 representative requests through the real Governor, read-only, with the snapshots written to the new bucket.

  | Request | Decision | Estimated scan / plan cost | Result | Runtime |
  |---|---|---|---|---|
  | BBCA latest 20 closes | `INLINE_RESULT` | 2,282 / 71 | 20 rows | 44 ms |
  | Price universe, 365 days | `DATASET_READY` | 192,932 / 27,233 | 195,160 rows | 4.1 s |
  | BBCA full price history | `DATASET_READY` | — | 2,100 rows (2018-01-02..2026-09-22) | 0.15 s |
  | Feature 01 universe, 90 days | `DATASET_READY` | — | 51,551 rows | 0.8 s |
  | Feature 02 BBCA, 90 days | `DATASET_READY` | — | 6,341 rows | 0.5 s |
  | Feature 02 universe, 5 days | `DATASET_READY` | 106,089 / 411,619 | 106,390 rows | 28.8 s |
  | IDX_Broker_Summary BBCA, 60 days | `DATASET_READY` | — | 4,051 rows | 9.9 s |
  | Top BBCA brokers by `SUM("Net Value")` | `INLINE_RESULT` | — | 20 rows | 1.3 s |
  | Feature 03 universe, 30 days | `DATASET_READY` | — | 27,237 rows | 0.5 s |
  | Stock universe | `DATASET_READY` | — | 844 rows | 0.15 s |
  | Price joined to IDX_Stock_Universe | `INLINE_RESULT` | — | 20 rows | 56 ms |
  | Feature 02 joined to Feature 03 | `REJECTED`/`PREAGGREGATION_REQUIRED` | — | nothing executed | 25 ms |
  | Feature 02 universe, 60 days | `DATASET_TOO_LARGE` | about 1.1M estimated rows | streamed 74 s before refusal | 74 s |

- **Fix from the last row.** The 60-day Feature 02 request passed the scan and cost gates, then streamed for 74 s before being refused. That led to commit `0b0ba24`:
  - an `ESTIMATED_RESULT_TOO_LARGE` gate before execution;
  - `SQL_MAX_EXECUTION_SECONDS=60`;
  - `SQL_MAX_PLAN_COST` calibrated to 600,000.
- No table, column, or market-data row was changed. The only catalog change is the `Tool_Catalog` registration above. `DATABASE_SCHEMA.md` covers tables only and is unchanged.

## 2026-09-23 — Update market-ai-orc catalog page limit in Tool_Catalog

- Applied `database/migrations/20260923_004_update_market_ai_orc_catalog_page_limit.sql` to `dev` using a temporary one-off service, which was deleted afterwards (see `RAILWAY_CHANGELOG.md`).
- Changes to the `read_catalog_rows` row: `max_output_bytes` and `max_llm_result_bytes` 40192 → 24192, and `tool_specific_limits.page_max_bytes` 32000 → 16000.
- All five market-ai-orc rows now have `tool_specific_limits.runtime_commit = c1b4e93`.
- The input schemas and descriptions of all five tools are unchanged. This was verified by comparing the registries at `456081d` and `c1b4e93`.
- Verified on live: exactly the five market-ai-orc rows are present, all with `is_active = false`. No market-ai-orc tool is visible to market-ai-backend (0 active rows). No other row changed.

## 2026-09-23 — market-ai-orc read-only catalog and preview access

- Applied three forward-only migrations to Railway project `lucid-patience`, environment `dev` (PostgreSQL 18.6, database `railway`, as superuser `postgres`). They were applied by a temporary one-off Railway service on the private network; see `RAILWAY_CHANGELOG.md`.
  - `20260923_001_create_market_ai_catalog_reader.sql`: `NOLOGIN` role `market_ai_catalog_reader` with `USAGE` on `public` and `SELECT` on exactly the five `AI_*` catalogs.
  - `20260923_002_create_market_ai_preview_interface.sql`:
    - Creates `public.ai_preview_table_rows(text) RETURNS json`. It is `SECURITY DEFINER`, pins `search_path = pg_catalog, pg_temp`, and hard-codes the allowlist of seven tables, a fixed `ORDER BY`, and `LIMIT 20`.
    - The function is owned by `NOLOGIN` role `market_ai_preview_owner`, which has `SELECT` on exactly those seven tables and no write privilege.
    - Only `NOLOGIN` role `market_ai_preview_reader` can `EXECUTE` it (`PUBLIC` is revoked). That role has no table privilege.
    - Tables served: `Feature_01_Stock_Daily`, `Feature_02_Broker_Rolling`, `Feature_03_Stock_Broker_Daily`, `IDX_Broker_Profile`, `IDX_Broker_Summary`, `IDX_Stock_Universe`, `Price_Stock_Indonesia_IDX`.
  - `20260923_003_register_market_ai_orc_catalog_metadata.sql`:
    - Registers the five market-ai-orc tools in `Tool_Catalog` (`get_system_capabilities`, `discover_catalog`, `get_catalog_details`, `read_catalog_rows`, `preview_table_rows`; `execution_type = ORCHESTRATOR`, `version = v1`).
    - Their input schemas were generated from the deployed registry (commit `456081d`).
    - They have `is_active = false` on purpose, because market-ai-backend lists every active `META`/`DISCOVERY`/`QUALITY` row to its own model. Activation is owned by the market-ai-orc registry and recorded in `tool_specific_limits.runtime_service`.
    - Also appends `public.ai_preview_table_rows(text)` to `Table_Catalog.related_functions` for the seven tables.
- Provisioned login `market_ai_orc` with `scripts/provision_market_ai_orc_login.py`.
  - Memberships: `market_ai_catalog_reader` and `market_ai_preview_reader` only.
  - Settings: `CONNECTION LIMIT 5`, `default_transaction_read_only=on`, `statement_timeout=5s`, `lock_timeout=2s`, `idle_in_transaction_session_timeout=15s`.
  - Its password exists only as a Railway variable on `market-ai-orc`.
- Live verification as `market_ai_orc`, with counts only (`scripts/verify_market_ai_orc_data_access.py`):
  - `read_catalog_rows` traversed every catalog to the end with rows read = distinct keys = `total_rows`: `AI_table_catalog` 7, `AI_column_catalog` 138, `AI_catalog_relationships` 5, `AI_calculation_catalog` 91 (5 pages), `AI_data_coverage` 14,070 (146 pages).
  - `preview_table_rows` returned exactly 20 rows with all columns for each of the seven tables.
  - Direct `SELECT` on each of the seven tables, `Tool_Catalog`, and `Table_Catalog` was denied. Preview calls for `AI_table_catalog` and `Tool_Catalog` were denied. `DELETE` on `AI_table_catalog` failed with `ReadOnlySqlTransaction`.
- Preview query plans on live data, measured with `EXPLAIN (ANALYZE, BUFFERS)`. Every plan is index-backed and runs in under 0.5 ms; no index was added.

  | Table | Estimated rows | Plan | Execution | Buffers |
  |---|---|---|---|---|
  | `Feature_02_Broker_Rolling` | 45.2M | Backward `date_board_ticker_idx` + incremental sort | 0.10 ms | 29 |
  | `IDX_Broker_Summary` | 43.7M | Backward primary key | 0.06 ms | 24 |
  | `Feature_03_Stock_Broker_Daily` | 2.25M | Backward `date_board_ticker_idx` | 0.03 ms | 9 |
  | `Feature_01_Stock_Daily` | 1.30M | Backward `date_idx` + incremental sort | 0.41 ms | 49 |
  | `Price_Stock_Indonesia_IDX` | 1.30M | Backward `date_idx` + incremental sort | 0.21 ms | 25 |
  | `IDX_Stock_Universe` | 844 | Primary key | 0.03 ms | 5 |
  | `IDX_Broker_Profile` | 112 | Primary key | 0.01 ms | 3 |
- No table, column, market-data row, catalog row other than the five new `Tool_Catalog` rows and the seven `related_functions` arrays, or `market-ai-backend` object was changed. `DATABASE_SCHEMA.md` covers tables only and is unchanged.

## 2026-09-22 — Add AI-facing catalogs and source-derived coverage

- Applied forward-only migration `database/migrations/20260922_001_create_ai_catalogs.sql` to Railway project `lucid-patience`, environment `dev`. It created `AI_table_catalog`, `AI_column_catalog`, `AI_catalog_relationships`, `AI_calculation_catalog`, and `AI_data_coverage` without replacing the legacy catalogs.
- Seeded exactly seven approved table rows, 138 column rows, five safe-relationship rows, and 91 active Feature calculation rows (Feature 01 = 29, Feature 02 = 38, Feature 03 = 24). Registered all five new tables and 85 physical columns in the legacy catalogs; post-sync totals are 32 registered tables and 580 registered columns.
- Ran the initial full raw-source coverage successfully. `AI_data_coverage` contains 14,070 rows: 844 price tickers, 4,125 Broker Summary tickers, the corresponding source-derived Feature expectations, and dataset/snapshot summaries. Feature 01 has 839 ticker expectations confirmed by `Feature_Status` and five unverified; Feature 02/03 remain explicitly `UNVERIFIED` / `MANUAL_REFRESH_REQUIRED`.
- Verified the coverage job reads only raw price, Broker Summary, universe/profile snapshots, `Feature_Status`, and its own catalog/coverage tables. It never scans Feature 01–03 and writes only `AI_data_coverage`.
- Exact before/after checks showed no change to Feature 01–03 row counts, date ranges, or Feature 02/03 maximum write timestamps. No raw-source row, Feature formula, Feature refresh routine, backend service, or legacy-catalog row was removed.
- Catalog synchronization reconciled 580 physical columns and schema synchronization recorded 35 public tables.

## 2026-09-14 — Feature 03 v2 Investor-Type rebuild

- Applied forward-only migration `20260914_047_define_feature_03_investor_type_v2.sql` after the Feature 02 Investor-Type cutover. It replaced only the Feature 03 refresh routine and semantic contract; the physical Feature 03 schema and primary key remain `(ticker, market_board, date)`.
- `foreign_net_value` and `domestic_net_value` now sum `Feature_02_Broker_Rolling.net_value_1d` by source `investor_type` (`Foreign`/`Domestic`). They are point-in-time source investor identities and must not be interpreted as broker domicile. Broker breadth, rankings, top-three flows, HHI, and current broker-profile classifications first sum both Investor Types per broker, preserving their broker-level grain.
- Ran the transactionally safe full historical rebuild through `refresh_feature_03_stock_broker_daily(NULL, NULL)`: 2,268,015 rows, 2016-01-04 through 2026-08-31, were replaced in one committed run. The core identity check returned zero violations: `foreign_net_value + domestic_net_value = total_buy_value - total_sell_value` for every stored row.
- Independent raw-Broker-Summary samples passed all 20 calculated fields: BBCA/Regular/2026-08-31 (81 brokers), BBCA/Nego/2026-08-31 (12 brokers, zero-net edge case), and ADRO/Tunai/2026-08-31 (one-broker zero-net edge case). `scripts/validate_feature_03.py` now independently reconstructs the v2 contract for full read-only reconciliation; `scripts/check_feature_03_sample.py` independently aggregates source Investor Type and broker totals.
- Deactivated 24 v1 Feature Catalog definitions, activated 24 v2 definitions, updated column/table catalog evidence and the Feature 02 → Feature 03 safe-join contract to v3. No raw table, Feature 01, Feature 02 row, price cron, or Railway service changed. Feature 03 still has no automatic worker.
- Applied `20260914_048_record_feature_03_v2_rebuild_status.sql` to record `FULL_REBUILD_V2` and the materialization timestamp in `Database_Table_Status`; regenerated `DATABASE_SCHEMA.md` for all 30 public tables.

## 2026-09-14 — Feature 02 Investor-Type v2 cutover and v1 storage removal

- Applied `20260914_043_cutover_feature_02_investor_type.sql` to Railway project `8aef1702-030b-49cb-9df7-5ac2e0a42691`, environment `dev`, Postgres service. The migration first passed a rollback-only dry run. It promoted the validated shadow to canonical `Feature_02_Broker_Rolling`, deactivated 38 v1 Feature Catalog definitions, activated 38 v2 definitions, reconciled Table/Column/Relationship catalogs, granted `market_ai_reader` SELECT, and dropped the old 42,598,713-row v1 table with `RESTRICT` (no `CASCADE`).
- Readback PASS: canonical v2 has 45,229,673 rows, 38 physical and cataloged columns, key `(ticker, market_board, broker, investor_type, date)`, no `broker_type` column, no shadow table, and two active v2 relationship contracts. Database size decreased from approximately 36 GB to 23 GB before the new daily index.
- The existing Feature 3 refresh routine was made compatibility-safe by summing Feature 02 investor types per broker before its existing broker-level formulas. A BBCA/2026-08-31 two-board refresh returned exactly the previous stored values; the test transaction was rolled back. **Feature 3 data were not deleted, rebuilt, or redefined.** Its Domestic/Foreign columns still use current broker-profile domicile; source-Investor-Type Feature 3 is a separate future project.
- Applied `20260914_044_clarify_feature_02_v2_catalog.sql` to clarify positive/negative daily net meanings, the canonical materialization timestamp, and explicit Investor-Type source/partition notes. All 91 active semantic definitions audited PASS: Feature 1 = 29, Feature 2 v2 = 38, Feature 3 v1 = 24. Physical catalog reconciliation PASS at 495 columns.
- Retired v1 backfill and validation scripts now fail before modifying data on the v2 schema. `scripts/backfill_feature_02_v2.py` and `scripts/validate_feature_02_v2_sample.py` target the canonical name; Feature 02 refresh remains manual, not automatic.
- Post-cutover BBCA/AK/Regular/2026-08-31 sample PASS: exact source reconciliation had zero missing, extra, or 1D mismatches for the ticker; all 31 independently recalculated fields passed for both Domestic and Foreign (62 comparisons, maximum floating difference `3.33e-16`).
- Bounded pre-index plan for a single Regular-board date read 1,416,602 shared buffers via parallel sequential scan and took 2,136.7 ms. Applied `20260914_045_index_feature_02_v2_daily_reads.sql` to restore `(date, market_board, ticker)` for daily cross-ticker access. The post-index query used an index-only scan, 1,325 shared buffers, and 67.0 ms; the index is 378 MB. Database size remained about 23 GB, well below the pre-cutover ~36 GB.
- Applied `20260914_046_record_feature_02_cutover_status.sql` to record the Feature 02 cutover timestamp in `Database_Table_Status` and add the compatibility routine migration to Feature 3's code provenance. Reconciled all 495 physical catalog columns and regenerated `DATABASE_SCHEMA.md` for 30 public tables.

## 2026-09-14 — Separate query sandbox and statistical validation queues

- Applied forward-only migration `20260914_041_split_query_and_statistical_workers.sql` to Railway PostgreSQL `Postgres` in `dev`.
- Added `Analytics_Job.execution_class` with `QUERY_SANDBOX` and `STATISTICAL_VALIDATION`; replaced the claim index with `(execution_class, status, created_at, lease_expires_at)` for class-scoped `SKIP LOCKED` leasing.
- Replaced the single `run_analytics_job` catalog entry with deterministic `route_analysis`, `run_query_sandbox`, and `run_statistical_validation` tools and separate advertised resource limits.
- Expanded immutable snapshot provenance from Feature-only to catalog-approved raw/Feature inputs. The backend remains the only PostgreSQL reader and snapshot writer.
- Registered the new column in `Column_Catalog`, refreshed both affected `Table_Catalog` definitions, and created zero-login worker roles with zero public-table grants.
- Live verification passed: three active routing/worker tools, old generic tool inactive, class column and composite partial claim index present, catalog status VERIFIED, and zero table grants for both worker roles.

## 2026-09-14 — Controlled backend raw-data reads

- Applied `20260914_042_grant_backend_controlled_raw_reads.sql` so only `market_ai_app` can SELECT the five catalog-approved raw/reference tables used to build analytical snapshots.
- Explicitly revoked raw-table mutation privileges from the backend and all privileges from query/statistical worker roles. Model-authored PostgreSQL SQL remains prohibited; table/column/filter/size enforcement remains in the backend.

## 2026-09-14 — Activate generic bounded Analytics Worker

- Applied forward-only migration `database/migrations/20260914_040_create_generic_analytics_worker.sql` to Railway `dev`. It created `Analytics_Dataset_Snapshot` and `Analytics_Job`, registered all 44 new physical columns with evidence-backed definitions, activated one generic `run_analytics_job` tool, and superseded the Release 1 worker-denial Golden expectation.
- The backend performs catalog validation and controlled Feature reads, enforces 50,000 input rows, 30 columns, four datasets, 20 MiB input, planner and date limits, serializes one immutable `.json.gz` snapshot, and stores only checksum/provenance/retention metadata in PostgreSQL. The isolated worker has no PostgreSQL/raw/Feature or bucket credentials; it receives one leased job and short-lived snapshot URL.
- The worker accepts one `SELECT/WITH` DuckDB computation with external access disabled. DDL, DML, `COPY`, `ATTACH`, `INSTALL`, `LOAD`, `PRAGMA`, secrets, and file/network readers are rejected. Runtime, memory, retry, result-row, and result-byte limits are copied into each job and enforced again at completion.
- First Golden Test `R2_001_TELCO_BROKER_STREAK_FORWARD_10PCT` PASS in run `7c863e38-f479-4f14-a981-fd2463aee6c5`: 42,446 bounded input rows across Feature 1 and Feature 2, 100 ranked result rows, two reproducible component query hashes, automatic evidence, 15.079 seconds end-to-end, and idempotent same-label replay to the same job.
- Three pre-PASS failures were retained for audit and resolved without changing Feature data: local Boto3 required `AWS_CA_BUNDLE` for the workstation Avast CA; `Content-Encoding:gzip` caused HTTP auto-decompression before checksum and was replaced with `application/gzip`; the test harness sent booleans to integer counters and then omitted the nonempty success snapshot required by `Analysis_Request`. Superseded nonterminal harness rows were explicitly marked terminal.
- Catalog reconciliation PASS at 532 physical columns; `DATABASE_SCHEMA.md` now covers 31 public tables. No raw/Feature row, Feature formula, Feature 2 v2 cutover, Feature refresh schedule, or unrelated service changed.

## 2026-09-14 — Register evidence-gated analyst finalization policy

- Applied forward-only migration `database/migrations/20260914_039_harden_analysis_finalization_and_compaction.sql` to the `dev` PostgreSQL service. It changed catalog metadata only; no raw, Feature, evidence, or analysis-result row was rewritten.
- Registered stopping policy v2 for all eight active analytical data tools: after sufficient consolidated evidence is recorded, further data calls are blocked, `complete_analysis` is the only allowed tool, and a successful completion permits only the strict final answer.
- Updated `check_data_quality` metadata so `WARNING` and source-valid `PASS` anomalies explicitly continue analysis while impossible/invalid `FAIL` blocks only the affected conclusion.
- Registered reserved finalization budget, exact final-schema feedback with at most two retries, and preservation of decisive values, warnings, evidence IDs, and query hashes during context compaction.
- Catalog reconciliation PASS at 488 physical columns; regenerated `DATABASE_SCHEMA.md` from 29 public tables. Live backend verification PASS and deterministic Golden Test run `f597da6b-760c-4b4e-8cf0-8ef0b74f6874` passed 16/16.
- Final controlled A/B wrote 20 durable analysis requests, 15 completed evidence packages, and 180 bounded `Analysis_Model_Call` audit rows. All 15 successful answers cited evidence that exists for their request, and zero data/QC call ran after the evidence gate. No raw or Feature row was changed by the test.
- Final live verification remained PASS and deterministic Golden Test run `801f4f11-5d8a-4774-9fa6-58bf60f68f47` passed 16/16. The full compaction comparison and retained `DISABLED` operational decision are documented in `MARKET_AI_AB_TEST_2026-09-14.md`.

## 2026-09-14 — Add per-model-call audit and conditional quality policy

- Applied forward-only migration `database/migrations/20260914_037_create_analysis_model_call_audit.sql` to Railway `dev` PostgreSQL. It created `Analysis_Model_Call` with one row per `Analysis_Request` provider-call iteration, a foreign key with cascade lifecycle, unique request/iteration key, bounded token fields, stage/provider/reasoning checks, and a selective retention-deadline index.
- The table stores exact provider/model/stage/tool-family context, per-call input/output/reasoning tokens, backend active-context estimate, a concise decision summary, and only reasoning blocks actually returned by the provider. It does not copy prompts or tool results and does not reconstruct hidden chain-of-thought. Raw reasoning has a configurable expiry; cleanup clears `reasoning_details` while preserving the audit row and long-term decision summary.
- Registered the table as `VERIFIED` and all 21/21 final columns in `Table_Catalog`/`Column_Catalog`; granted only analysis logger SELECT/INSERT/UPDATE plus its identity sequence. Post-correction live validation reported 29 physical tables, 26 cataloged tables, 488/488 cataloged columns, zero unregistered required tables, and zero missing columns.
- Updated active `check_data_quality` metadata: QC is conditional and scoped across all tools, not an automatic full-period scan. `WARNING` and source-valid `PASS` anomalies continue analysis; only impossible/invalid `FAIL` blocks the affected conclusion.
- Raw tables, Feature rows/formulas, Feature 2 v1/v2 activation state, and calculation schedules were unchanged.
- Pre-commit recovery audit found that an expired-lease retry restarts local iteration numbering. Because applied migration 037 is immutable, corrective migration `database/migrations/20260914_038_make_model_call_audit_retry_safe.sql` adds `attempt_number` and changes uniqueness to `(request_id,attempt_number,iteration_number)`; the backend obtains the attempt number atomically from `Analysis_Request.attempt_count`.
- Live DeepSeek acceptance created eight model-call rows for successful request `9ad62d13-cc26-492c-8f3a-769d9d4e3741`; their per-call input/output/reasoning counts reconcile to the request totals, retained reasoning blocks have configured expiry timestamps, and no full-period QC step was executed. Backend verification PASS, Feature Catalog semantic audit remained 91/91, and Golden Test run `5d2a8f03-58af-4807-ae8e-7dc4ab5f1491` passed 16/16.

## 2026-09-14 — Start Investor-Type-preserving Feature 02 shadow rebuild

- Confirmed the production `Feature_02_Broker_Rolling` aggregates `IDX_Broker_Summary."Investor Type"` away and stores current `IDX_Broker_Profile.broker_type`; this is valid only as combined broker flow and cannot represent Domestic versus Foreign investor activity. The canonical table and its 42,598,713 rows were not changed.
- Applied forward-only migration `database/migrations/20260914_034_create_feature_02_investor_type_shadow.sql`, creating unreleased `Feature_02_Broker_Rolling_v2` with grain `(date,ticker,broker,investor_type,market_board)` and primary key `(ticker,market_board,broker,investor_type,date)`. `investor_type` is the exact point-in-time source label; `broker_classification` remains current profile metadata. Every rolling and 252-observation history partition now includes Investor Type.
- Added resumable SQL-side `scripts/backfill_feature_02_v2.py`. A controlled BBCA run staged and inserted 219,762 investor-specific rows; the final rolling insert took 149.6 seconds. Production BBCA v1 remained unchanged at 177,212 rows.
- BBCA source reconciliation PASS: zero extra, missing, or mismatched 1D rows. Independent AK/Regular/2026-08-31 calculation PASS for all 31 numeric/window fields for both Domestic and Foreign investors; the maximum floating-point difference was `3.33e-16`.
- The first sample-validator run passed source reconciliation but stopped on a local dictionary-row indexing error. Updating positional access to named fields fixed the validator; no database value was changed or invalidated by this failure.
- The first strict catalog sync correctly rejected the shadow because migration 034 initially categorized it as `Feature` without prematurely active Feature Catalog definitions. No partial sync was committed. Migration `database/migrations/20260914_036_register_feature_02_shadow_columns.sql` corrected the shadow to `System` staging infrastructure and registered 38/38 Column Catalog rows as `PARTIAL`; catalog/schema synchronization then passed for 467 physical columns and 28 public tables.
- Active Feature 2 v1 definitions remain unchanged. Complete calculation-verified Feature Catalog v2 definitions will be activated only after full shadow backfill and validation, immediately before or during reviewed atomic cutover. Feature 3 has not been rebuilt and Feature 4 has not started.
- Full four-range shadow backfill completed with all workers exiting successfully: 4,125 distinct tickers and 45,229,673 rows covering 2016-01-04 through 2026-08-31. Range totals were 11,446,792 rows below `CBPE`, 11,292,326 from `CBPE` through below `JIHD`, 11,117,923 from `JIHD` through below `PSAB`, and 11,372,632 from `PSAB` onward.
- Full ticker-by-ticker source reconciliation PASS: 45,229,673 grouped source rows equaled 45,229,673 shadow rows, with zero missing, extra, or mismatched 1D value/lot rows. Coverage is 40,737,689 Domestic and 4,491,984 Foreign rows; board coverage is 44,418,768 Regular, 751,598 Nego, and 59,307 Tunai.
- Constraint and invariant validation PASS: one valid primary key, all constraints validated, 38/38 physical-to-Column-Catalog coverage, and zero invalid Investor Type, board, gross, net identity, blank identity, rolling-boundary, or day-count rows. Percentile-without-z-score rows are valid zero-standard-deviation cases. The canonical Feature 2 remained at 42,598,713 rows and was not modified.
- A first monolithic full reconciliation failed read-only with PostgreSQL temporary-space exhaustion. No data changed. Replacing it with four disjoint per-ticker read-only reconciliation streams completed in about seven minutes and avoided the temp-disk spill. Atomic cutover, active Feature Catalog v2 registration, and downstream Feature 3 rebuild remain explicitly pending approval.
- Post-backfill independent sampling PASS across all four ticker ranges and all three boards. Twelve ticker/broker/date keys were checked for both Domestic and Foreign investors: 744 numeric comparisons plus 24 broker-classification joins produced zero failures, with maximum floating-point difference `8.88e-16`. Four targeted zero-standard-deviation, sparse-activity divisor, incomplete-window, and complete-60D cases added 124 numeric comparisons with zero failures. This validation was read-only and did not activate or alter the shadow, canonical Feature 2, Feature Catalog, or Feature 3.

## 2026-09-14 — Register generic consecutive-condition screening

- Applied forward-only migration `database/migrations/20260914_033_register_find_condition_runs.sql` to Railway `dev` PostgreSQL.
- Registered active backend tool `find_condition_runs` in `Tool_Catalog`. It evaluates one or more Feature-Catalog-approved conditions with AND semantics, groups consecutive per-ticker trading observations, treats NULL as a run break, and returns compact episode boundaries plus optional exact matching dates.
- The tool does not require Analytics Worker or direct raw-table privileges. Enforcement remains configurable and separate: 7,305 maximum calendar days per request, 200 maximum returned episodes, 20 tickers, 100,000 estimated rows, 15-second PostgreSQL timeout, 1 MiB backend output, and the existing smaller LLM-facing limits.
- The BBCA 2015-through-ready-date live handler verification scanned an estimated 2,466 Feature 01 observations and found two qualifying positive-return runs of at least seven trading observations. Existing `(ticker,date)` access supports this selective path; no new index was added.
- Added deterministic test `R1B_016_CONDITION_RUNS`; Golden Test run `4ff14bf3-8c5e-4248-b506-08af06b65dec` passed 16/16 with zero failures. Catalog reconciliation covered 429 physical columns and regenerated `DATABASE_SCHEMA.md`.
- No Feature value/formula, source row, Feature refresh routine, schedule, or raw-table privilege changed.

## 2026-09-14 — Auto-load compact Feature semantics during data execution

- The first live DeepSeek streak request (`edf80a9f-91f2-4078-b432-5db4bc3195c4`) correctly found the two BBCA runs but failed before finalization after 14 calls/9 iterations because cumulative input reached 101,627 tokens. Audit showed one empty freshness call, a rejected pre-definition streak call, overly broad discovery/seven-definition retrieval, and an invalid full-range quality request before the necessary episode checks.
- Applied forward-only migration `database/migrations/20260914_035_auto_load_compact_feature_semantics.sql`. Data handlers now advertise that the orchestrator auto-loads compact semantics for referenced columns; complete `get_feature_definition` retrieval is optional and remains available for detailed formula/methodology work.
- The backend no longer rejects an otherwise valid query merely because the model forgot a separate definition call. Missing or inactive catalog definitions still reject execution, so `Feature_Catalog` remains authoritative.
- The migration was initially applied from a temporary `034` filename before a concurrently created Feature 2 shadow migration claimed that sequence number. The repository migration was moved forward to `035`, and the migration itself replaces the stale temporary source-path reference with the final `035` path. No SQL behavior or Feature data was changed by the renumbering.
- A concurrently created empty `Feature_02_Broker_Rolling_v2` shadow table is `PARTIAL` and currently has neither `Column_Catalog` nor `Feature_Catalog` coverage. The strict catalog synchronizer correctly refused to certify it. This tool release did not alter or register that in-progress table; production AI access remains blocked because only `VERIFIED` Feature tables are queryable.
- Exact-question DeepSeek rerun `2d7f8adf-5119-4a60-9ac4-c1b789497ff5` finished `SUCCESS`/`FINAL` after the repair: 85,591 cumulative input tokens, 4,129 output tokens, 11 tool calls, 9 iterations, and 18,476 peak active-context tokens. It stored evidence `438daac1-8e52-4207-8a88-25130dc7dfb8`; the answer reproduced both independently verified BBCA streaks and retained the descriptive-not-predictive and point-in-time metadata caveats.

## 2026-09-14 — Separate evidence storage from the stopping-policy gate

- Applied forward-only migrations `database/migrations/20260914_031_separate_evidence_from_analysis_completion.sql` and `database/migrations/20260914_032_compact_insight_evidence_workflow.sql` to Railway `dev` PostgreSQL.
- `record_evidence` remains the durable claim/evidence writer but no longer signals finalization. New active orchestrator tool `complete_analysis` requires recorded evidence and an explicit necessary-follow-up checklist before the backend removes data tools for the final response. `Tool_Catalog` now has 18 active and 11 inactive rows.
- The model-facing catalog recommends one consolidated evidence item after necessary follow-ups and returns a completion-policy hint. Duplicate analytical query hashes do not satisfy the configured INSIGHT minimum.
- Live read-back PASS: `record_evidence.signals_finalization=false`, `complete_analysis.signals_finalization=true`, all Feature 1–3 readiness rows remain `READY`, raw-table denial and Feature-table read privileges remain unchanged, and the latest deterministic golden run `db3abfec-a474-41cc-8282-3e2cc12665e0` passed 15/15.
- Catalog synchronization reconciled 429 registered physical columns and regenerated `DATABASE_SCHEMA.md`. No Feature value, formula, raw row, Feature refresh routine, index, or schedule changed.

## 2026-09-14 — Preserve Feature discovery identifiers and harden final evidence

- Applied forward-only migration `database/migrations/20260914_026_harden_feature_discovery_and_final_evidence.sql` after a live DeepSeek analysis showed that verbose discovery metadata could trigger semantic compaction before the model selected the intended Feature column.
- `find_features` now advertises compact identifier discovery followed by complete `get_feature_definition` retrieval for selected columns. The detailed catalog contract remains the source for analytical interpretation, recommended use, misuse warnings, semantic review status, and validation evidence.
- `record_evidence` now documents that final citations must use evidence IDs actually created for the current request. No Feature definition, Feature value, query limit, raw-table privilege, or calculation routine was changed.
- Applied follow-up migration `database/migrations/20260914_027_route_bounded_retrieval_efficiently.sql` after the next smoke proved that an eight-iteration analysis cannot afford a redundant tool-family expansion and estimate for a direct one-ticker/one-date request. Direct retrieval now starts with Query/Screening exposed, bounded `query_features` documents its own validation, and ADVANCED remains excluded unless separately justified. The 8-iteration/12-call limits were not raised.
- Applied `database/migrations/20260914_028_always_expose_evidence_recording.sql` after a live step trace proved that `record_evidence` remained in the AUDIT family but AUDIT was neither core nor requestable through progressive exposure. The backend now exposes only this essential audit capability at every stage; `get_analysis_history` remains non-core, so historical context is not injected or advertised unnecessarily.
- Applied `database/migrations/20260914_029_define_evidence_finalization_transition.sql` after the next smoke successfully queried BBCA and stored two evidence rows but then wasted its last iteration asking for a nonexistent final-answer tool. `record_evidence` now explicitly signals that evidence is sufficient; the following model call removes data-tool schemas and requests only the strict final response. Necessary follow-up analysis must occur before that signal.
- Applied `database/migrations/20260914_030_validate_evidence_requests_in_backend.sql` after an advanced-profile rerun showed OpenRouter/DeepSeek could omit required `record_evidence.evidence_type` despite the strict provider schema. The handler now validates required fields and accepted evidence types before database access, returning a recoverable `ToolError` instead of terminating the analysis with `KeyError`.

## 2026-09-14 — Harden all active Feature semantics

- Applied forward-only migration `database/migrations/20260913_023_harden_feature_catalog_semantics.sql` to Railway `dev` PostgreSQL. It added `analytical_interpretation`, `recommended_use`, `misuse_warning`, `semantic_review_status`, and `validation_evidence` to `Feature_Catalog`, with nonblank/evidence/status constraints and matching verified `Column_Catalog` rows.
- Populated all 91 active Feature 1–3 definitions and marked them `CALCULATION_VERIFIED` using the already validated migration and independent-validation evidence. Clarified Feature 02 `net_value_1d`/`net_lots_1d` sign meaning and Feature 03 `ticker`/`market_board` null and board-separation rules.
- Post-migration editorial audit found overly generic `recommended_use` text for Feature 01 price references and inappropriate peer-group wording for `calculated_at`. Applied corrective forward-only migration `database/migrations/20260914_024_refine_feature_catalog_usage_guidance.sql`; price references, materialization timestamps, and Feature 03 dominant-broker identifiers now have purpose-specific guidance, and the audit script rejects those regressions.
- `scripts/audit_feature_catalog_semantics.py` PASS: 91 active, 91 calculation-verified, zero incomplete, exact physical coverage of 29 Feature 01, 38 Feature 02, and 24 Feature 03 columns. Catalog synchronization reconciled 429 registered physical columns and `DATABASE_SCHEMA.md` was regenerated from 27 public tables.
- No raw row, Feature value, formula, Feature refresh routine, queue, schedule, service, or index was changed.

## 2026-09-14 — Clarify bounded AI tool workflow

- Added forward-only migration `database/migrations/20260914_025_clarify_market_ai_tool_workflow.sql` after a live DeepSeek smoke showed avoidable calls from abbreviated table names, literal multi-word feature search, and duplicate validate/estimate preflight.
- `Tool_Catalog` now instructs the model to copy exact Feature identifiers, documents whitespace-keyword OR discovery, states that `estimate_query_size` includes request validation, and keeps explicit evidence recording. The backend `find_features` handler applies the documented eight-keyword maximum and parameterized OR search.
- Query, token, tool-call, raw-table privilege, Feature values, and service limits were not relaxed.

## 2026-09-13 — Finalize Release 1B semantics and golden acceptance

- Applied forward-only `database/migrations/20260913_021_finalize_market_ai_release_1b.sql`. It corrected the post-Feature-3 generic usage metadata: date/ticker/board and dominant-broker identifiers are groupable dimensions, calculated time is a dimension, and every numeric field now has type-appropriate aggregation/ranking rules.
- Registered 15 active Release 1B golden definitions covering discovery, common readiness, bounded BBCA retrieval, raw-column/unbounded/ticker-limit rejection, extreme-observation quality policy, Feature 3 board aggregation, query-hash reproducibility, point-in-time warnings, semantic compaction, progressive exposure, inactive Analytics Worker tools, and database least privilege.
- Applied `database/migrations/20260913_022_align_market_ai_tool_limits.sql` after detecting that the original catalog default output count (100) differed from the approved configurable backend default (500). It aligns query/screening catalog metadata with the enforced 500/5,000 row, 20 ticker/column, 1,825-day, 100,000 estimated-row, 15-second, 1 MiB backend, and 200-row/128 KiB/4,000-token LLM-facing ceilings. Runtime Railway variables remain authoritative.
- `scripts/run_market_ai_golden_tests.py` executed all 15 definitions under `market_ai_reader`; the final post-limit-alignment run `cafd05d4-aaf4-4450-b84e-3872253c0d08` finished `PASS` with 15 passed and zero failed. No OpenAI request was needed for this deterministic database/backend gate.
- `scripts/verify_market_ai_backend.py` PASS: 15 exposed Release 1B non-audit definitions in the tested families, all three verified Feature tables, common safe date 2026-08-31, BBCA quality `PASS`, 19 bounded price rows, three Feature 3 market-board groups, stable estimate/execute query hash, and rejection of an unregistered raw column.
- Follow-up Feature 3 `market_board` audit PASS: active `v1` metadata exposes it as an `IDENTITY`, filterable and groupable column with only `COUNT`/`COUNT_DISTINCT` aggregations. A live BBCA bounded aggregation returned exactly `Regular`, `Nego`, and `Tunai`; the tool-definition response now exposes these semantic flags so future AI/backend checks can verify them directly.
- Post-audit deterministic run `3484d8da-040f-4220-8039-edb549947701` again finished 15/15 `PASS` with zero failures.
- Provisioned login `market_ai_app` as a member only of `market_ai_reader` and `market_ai_logger`, with statement/lock/idle transaction timeouts. Feature/catalog read and analysis-log write are available; raw price and broker SELECT remain denied. The credential value is stored only as a Railway service variable and is not present in Git.
- Catalog/schema synchronization remained complete at 424 physical columns; `DATABASE_SCHEMA.md` was regenerated from 27 public tables. No raw row, Feature value, calculation routine, or Feature automation was changed.

## 2026-09-13 — Create market AI catalog, readiness, audit, and historical-integrity foundation

- Applied forward-only `database/migrations/20260913_009_create_market_ai_foundation.sql`. It added readiness and generic-usage metadata, `Feature_Relationship_Catalog`, `Tool_Catalog`, `Analysis_Request`, `Analysis_Step_Log`, `Analysis_Evidence`, `check_analysis_data_readiness(text[])`, and three NOLOGIN least-privilege roles. The registry contains 17 active Release 1 tools and 11 inactive analytics/deferred tools; advertised backend and LLM-facing result limits are separate.
- Applied `database/migrations/20260913_010_add_market_ai_historical_integrity.sql`. It added observation/availability and point-in-time metadata, conservative close-`t` to entry-`t+1` rules, Feature-level historical warnings, cumulative and peak context accounting, structured methodology/version snapshots, and an immutability trigger for completed analysis evidence. The first attempt hit the five-second lock timeout and rolled back fully; a read-only blocker check found no lingering activity, and the immediate retry succeeded.
- Applied `database/migrations/20260913_011_create_market_ai_golden_tests.sql`. It created `Golden_Analysis_Test`, `Golden_Analysis_Test_Run`, and `Golden_Analysis_Test_Result`, with 50/50 physical columns registered in `Column_Catalog`. Definitions are versioned and results retain correctness, methodology, evidence, warning, latency, and token outcomes; the first production suite is populated with reproducible expectations during backend acceptance.
- Feature 03 completed concurrently. Applied `database/migrations/20260913_020_register_feature_03_ai_readiness.sql` without changing its calculations. It registered Feature 03 as `DATA_DATE`, documented current-classification limitations, set its safe date to 2026-08-31, and granted only Feature-table SELECT to `market_ai_reader`.
- Live verification PASS via `scripts/verify_market_ai_foundation.py`: Feature 1, 2, and 3 returned `READY` at 2026-09-11, 2026-08-31, and 2026-08-31; `market_ai_reader` can SELECT the three verified Features but cannot SELECT raw price or broker tables; `market_analytics_worker` cannot SELECT Feature tables; and a rollback-only attempt to alter a completed version snapshot was rejected.
- Catalog/schema synchronization PASS with 424 registered physical columns and 27 public tables. Active Feature definitions are 29 Feature 1, 38 Feature 2, and 24 Feature 3. Point-in-time status is intentionally `PARTIAL`: Feature 1 sector/industry and Feature 2/3 broker classifications are current-state metadata, while exact historical broker availability timestamps are unavailable.
- Controlled `EXPLAIN (ANALYZE, BUFFERS)` acceptance covered eight high-frequency patterns. All used Index Scan or Bitmap Index Scan; none used a full-table sequential scan. BBCA 2023 Feature 1 history completed in 6.744 ms; Feature 2 ticker histories completed in 0.156–19.652 ms; one-date Feature 2 cross-section/ranking completed in 74.337–124.289 ms. No speculative multi-gigabyte index was added. See `DATABASE_INDEX_ACCEPTANCE.md`.
- No price/broker raw row, existing Feature value, Feature automation, Railway application service, or secret was changed. The private `market-ai-backend` remains the next gated release.

## 2026-09-13 — Create, backfill, validate, and catalog Feature 03 stock broker daily

- Created `public."Feature_03_Stock_Broker_Daily"` at grain `(date, ticker, market_board)` with 24 columns and primary key `(ticker, market_board, date)`. Regular, Nego, and Tunai are independent partitions. Migration: `database/migrations/20260913_009_create_feature_03_stock_broker_daily.sql`.
- Added `refresh_feature_03_stock_broker_daily(date,text[])`. It aggregates validated Feature 02 daily broker rows entirely in PostgreSQL, joins current Broker Profile categories, uses deterministic broker-code tie-breaking, and transactionally replaces only the requested date/ticker scope. Null date enables the full historical refresh; an empty ticker array is a no-op; an advisory transaction lock serializes refreshes.
- Full backfill completed in 219.8 seconds with 2,268,015 rows. Coverage: Regular 1,955,758 rows/3,942 tickers (2016-01-04 through 2026-08-31), Nego 300,796 rows/1,399 tickers (same dates), and Tunai 11,461 rows/1,117 tickers (2016-01-06 through 2026-08-31).
- Full reconciliation PASS: zero extra rows, zero missing rows, and zero mismatches across all calculated fields. Count/ratio/HHI constraints had zero violations. Domestic plus Foreign and Institutional-heavy plus Retail-heavy plus Mixed plus Niche each reconciled exactly to total daily net flow, confirming complete current profile mapping for the 111 source brokers.
- NULL results matched zero-denominator rules: `net_buy_broker_ratio` 0; `top_buyer`/`top3_buyer_share` 281,214 (12.3991%); `top_seller` 281,213 (12.3991%); and `broker_concentration_hhi` 281,048 (12.3918%). No row had zero active brokers; dominant-flow and HHI NULLs occur when broker net values cancel to zero or lack the required sign.
- Independent raw-source recalculation PASS for all 20 calculated fields on BBCA Regular and Nego at 2026-08-31 and BBCA Tunai at 2026-08-18. This covered ordinary flow, all-zero broker net flow, null denominators, dominant brokers, top-three share, and HHI. A committed BBCA 2026-08-31 scoped refresh returned two board rows and preserved both row count and independently checked values.
- Applied `database/migrations/20260913_010_catalog_feature_03_stock_broker_daily.sql` after validation. The first attempt failed atomically because active Feature definitions require the table catalog to be VERIFIED first; moving that promotion earlier in the same transaction resolved it. A second atomic attempt exposed unsupported new category labels; mapping them to the existing controlled `Broker Flow` and `Broker Concentration` categories resolved it. Neither failure left partial indexes, definitions, or status changes.
- Catalog validation PASS: 24/24 Feature 03 columns have active `Feature_Catalog` `v1` definitions and VERIFIED `Column_Catalog` entries. `Feature_03_Stock_Broker_Daily_date_board_ticker_idx` supports daily board screens; the primary key supports ticker/board history. Total table-plus-index size was approximately 609 MB.
- Registered safe joins in `Feature_Relationship_Catalog` via `database/migrations/20260913_011_catalog_feature_03_relationships.sql`: Feature 02 many-to-one into Feature 03 on ticker/board/date, and Feature 01 one-to-many into Feature 03 on ticker/date with required board filtering or preaggregation.
- No raw table, Feature 01/02 value, price automation, or Railway service was changed. Feature 03 automatic refresh is not deployed; after future Broker Summary updates, Feature 02 must refresh first and Feature 03 must then be invoked for the affected scope.

## 2026-09-13 — Create, backfill, validate, and catalog Feature 02 broker rolling signals

- Target: `public."Feature_02_Broker_Rolling"` in Railway project `lucid-patience`, environment `dev`, PostgreSQL service `bb21a9f4-a9d3-4a51-945f-fa86b63f4b86`.
- Applied forward-only migrations `database/migrations/20260913_007_create_feature_02_broker_rolling.sql` and `database/migrations/20260913_008_catalog_feature_02_broker_rolling.sql`. The table has 38 columns, primary key `(ticker, market_board, broker, date)`, a daily-consumer index `(date, market_board, ticker)`, board/ratio/percentile checks, and the exact empirical-midrank helper routine.
- Full SQL-side historical backfill completed for all source data available at execution: 42,598,713 daily derived rows, 4,125 symbols, 111 brokers, and dates 2016-01-04 through 2026-08-31. Board rows are Regular 41,903,954, Nego 636,808, and Tunai 57,951. Domestic and Foreign source rows were combined at `(date, ticker, broker, market_board)`; boards were never combined.
- Backfill used resumable per-ticker transactions. A stopped first pass left 14,167,393 committed rows; two disjoint resume workers then inserted 14,253,624 rows for ticker values below `N` and 14,177,696 rows from `N` onward. Their staged ranges summed exactly to 42,598,713. Because the run intentionally spanned an interruption and restart, one continuous wall-clock duration is not reported; representative large ticker transactions took roughly 60–100 seconds.
- Exact source reconciliation PASS: zero extra Feature rows, zero missing Feature rows, and zero mismatches in 1D buy/sell value or lots. Distinct identifiers, min/max dates, and board-level gross totals matched; primary-key duplicates are impossible and none were observed. Metadata coverage had zero null `broker_type` and zero null `broker_classification`; persistence/window invariants had zero violations.
- Independent 31-field recalculation PASS for BBCA/AK/Regular on 2026-08-31, BBCA/AK/Nego on 2026-08-31, and BBCA/MG/Tunai on 2026-08-18. Boundary tests also covered a short-history instrument, transaction-calendar gaps, zero activity, and zero historical standard deviation. Numerical differences were zero or floating-point noise no larger than `4.45e-16`.
- Resume/idempotence PASS: re-running BBCA staged 177,212 daily grains, skipped its already complete ticker, and inserted zero rows. The full validation scan completed in approximately 12 minutes and returned `overall=PASS`.
- Expected NULL boundaries: 5D 208,419 (0.4893%); 20D rolling fields 836,449 (1.9636%); 60D rolling fields 2,277,232 (5.3458%); 20D/60D z-scores 8,247,078 (19.3599%)/9,141,945 (21.4606%); 20D/60D percentiles 7,967,501 (18.7036%)/8,886,424 (20.8608%); largest-buy-day fields 2,347,232 (5.5101%).
- Catalog activation PASS: `Feature_Catalog` now has 67 active definitions, including 38/38 Feature 02 `v1` definitions. `Table_Catalog` has 15 registered tables and `Column_Catalog` has 241 columns; all 38 Feature 02 column entries are `VERIFIED`. Live catalog reconciliation updated 38 physical facts and `DATABASE_SCHEMA.md` was regenerated from 18 public tables.
- Query-plan checks use the primary key for ticker/board/broker history and `Feature_02_Broker_Rolling_date_board_ticker_idx` for one-date board/ticker access. Total table-plus-index size was approximately 13 GB after backfill and indexing.
- No raw broker row, price table, Feature 01 table, price cron, or Railway service was changed. Feature 02 automatic refresh is not deployed in this version; source corrections or new broker data require the documented manual ticker rebuild until a separate queue/worker rollout is approved.

## 2026-09-13 — Verify live Railway Feature 01 worker

- Deployed the always-on `feature-01-worker` and verified its initial deployment `5465b07b-5919-4dc1-a513-871ba7ca4ad2` reached `SUCCESS`; see `RAILWAY_CHANGELOG.md` for service configuration.
- A committed BBCA 2026-09-11 metadata-only re-ingestion reopened the existing queue key. The Railway worker claimed and recalculated it without a manual worker invocation: queue `DONE`, `Feature_Status.SUCCESS` with zero outstanding work, log `SUCCESS`, and one Feature row refreshed. The queue source version exactly matched the price row's `ingestion_time`, and the Feature row existed.
- At final read-back: two queue items `DONE`, one ticker status `SUCCESS`, four `SUCCESS` attempt logs and one earlier expected `FAILED` local-test log; no pending, processing, or failed queue item. Catalog synchronization found 203 physical columns and no metadata drift; `DATABASE_SCHEMA.md` was regenerated from 17 public tables. No OHLCV value or row count was changed by this live test.

## 2026-09-13 — Activate price-driven Feature 01 enqueue and local worker verification

- Applied forward-only migration `database/migrations/20260913_006_activate_feature_01_queue.sql` in Railway project `lucid-patience`, environment `dev`. A PostgreSQL price-row trigger now transactionally opens/reopens one Feature 01 queue item for each inserted or updated candle with non-null `ingestion_time`; no TradingView query or price-cron code change was made.
- Added `Feature_Calculation_Queue.source_attempt_count` (the per-source retry counter; lifetime `attempt_count` remains monotonic for unique attempt logs), a check constraint, status-reconciliation and enqueue trigger functions, and their `Table_Catalog.related_functions` entries. `Column_Catalog` now covers 203 physical columns across 14 registered tables; synchronization reconciled 39 source-path changes and later reported zero drift.
- Before activation, reconciled all 1,303,728 price rows to Feature 01: zero missing keys and zero close, volume, Sector, or Industry mismatches. The three control tables were empty.
- Rollback-only price update PASS: queue and status became `PENDING` inside the transaction and vanished on rollback. A committed BBCA 2026-09-11 no-OHLCV-change test then created one queue item. The first local worker attempt failed due to a result-row access bug and was recorded as `FAILED`; after fixing the worker code, automatic retry logic completed it and recorded `SUCCESS` in both queue and status. The log preserves both attempts.
- Historical BBCA 2026-01-21 no-OHLCV-change test PASS: worker refreshed exactly 121 trading observations (changed date plus 120 subsequent observations), validated source/Feature coverage, and restored ticker status to `SUCCESS`. Re-ingesting BBCA 2026-09-11 reopened its existing queue key with per-source attempts reset to zero, then a new successful worker claim completed it. OHLCV values and total price/Feature row counts remained unchanged; only ingestion timestamps for those two test candles and the expected operational/Feature refresh records changed.
- At this migration/test stage, continuous automatic processing remained pending; it was subsequently deployed and verified in the entry above. Price cron schedules, source code, and other existing services were not changed.

## 2026-09-13 — Create Feature 01 calculation control tables

- Target: Railway project `lucid-patience`, environment `dev`, PostgreSQL service `bb21a9f4-a9d3-4a51-945f-fa86b63f4b86`.
- Applied forward-only migrations `database/migrations/20260913_004_create_feature_calculation_control.sql` and `database/migrations/20260913_005_update_table_catalog_comment.sql`. Created `public."Feature_Calculation_Queue"`, `public."Feature_Status"`, and `public."Feature_Calculation_Log"`, with primary/foreign keys, state and timestamp checks, retry/lease indexes, attempt uniqueness, and documented columns. The second migration corrected the catalog table comment from the original eleven-table wording to the current approved scope without editing an applied migration.
- Registered all three new System tables and all 39 physical columns in `Table_Catalog`/`Column_Catalog`. `scripts/sync_database_catalog.py` now recognizes calculated Feature tables by catalog category, so control tables do not incorrectly require Feature formulas. Catalog synchronization PASS: 14 registered tables, 202 physical/cataloged columns, zero metadata updates on re-run. The 29 active Feature 01 formula definitions were unchanged.
- Live verification PASS: all three control tables exist and contain zero committed rows; rollback-only tests rejected duplicate queue keys, invalid queue status, and premature `Feature_Status.SUCCESS`, while valid queue/status/log inserts succeeded and were rolled back. Price source and Feature 01 remain at 1,303,728 rows each. `Database_Table_Status` and `DATABASE_SCHEMA.md` were refreshed for 17 public tables.
- No price cron, recovery cron, worker, Railway service, or raw/Feature data was changed. Automatic calculation is **not active**: the price writer does not yet enqueue in the price-upsert transaction, and no worker invokes `refresh_feature_01_stock_daily(date, text[])`. See `FEATURE_01_AUTOMATION_PLAN.md` for the required rollout.

## 2026-09-13 — Create approved table and column catalogs

- Target: `public."Table_Catalog"` and `public."Column_Catalog"` in Railway project `lucid-patience`, environment `dev`, PostgreSQL service `bb21a9f4-a9d3-4a51-945f-fa86b63f4b86`.
- Added and applied forward-only migration `database/migrations/20260913_003_create_table_and_column_catalog.sql`. It created two metadata tables, keys, checks, a column-to-table foreign key, a documentation-status index, and timestamp-maintenance triggers. Raw price/broker rows, Feature rows, and `Monitoring_Price_ALL` were not modified; `Database_Table_Status` was refreshed by the schema-documentation script.
- Registered exactly the 11 user-approved, still-existing physical tables. `Database_Table_Status`, the already-deleted `IDX_Broker_Summary_Data_Quality`, and the two catalog tables themselves were intentionally excluded from the initial semantic catalog.
- Seeded and reconciled all 163 physical columns of those tables using `scripts/sync_database_catalog.py`. Semantic grades: 31 VERIFIED, 131 PARTIAL, and one NEEDS_REVIEW (`IDX_Stock_Universe.price_feed_daily`, whose business meaning is not established by a source script). The 29 active Feature 01 definitions remain in `Feature_Catalog` and are authoritative for formulas.
- The project owner clarified `IDX_Broker_Profile.broker_classification` as a usage profile, separate from domestic/foreign `broker_type`. Live data contained Institutional-heavy, Retail-heavy, Mixed, and Niche values; that column was marked VERIFIED.
- Live validation PASS: 11 cataloged tables, 163 physical/cataloged columns, zero missing columns, zero stale catalog columns, zero physical type/nullability/default/position mismatches, zero primary-key mismatches, zero catalog rows for the deleted data-quality table, and the unchanged 29 active Feature 01 definitions. Price and Feature 01 tables each still contain 1,303,728 rows.
- Re-running the catalog synchronizer made zero inserts and zero updates, confirming idempotence. Refreshed `DATABASE_SCHEMA.md` from the live schema (14 current public tables, including `Database_Table_Status` and the two new catalogs).
- Added `DATABASE_CATALOG.md` and mandatory GitHub maintenance rules for future tables, columns, Feature definitions, and related PostgreSQL routines. Feature 01 queue/status/worker integration is only documented as a future plan; it was not created or enabled.
- Updated the daily schema-documentation GitHub Action to run catalog reconciliation first. It will fail on an unregistered public data table, missing cataloged column, stale catalog target, or missing active Feature definition instead of silently publishing incomplete metadata.

## 2026-09-13 — Track price-row ingestion time

- Target: `public."Price_Stock_Indonesia_IDX"` in Railway project `lucid-patience`, environment `dev`, PostgreSQL service `bb21a9f4-a9d3-4a51-945f-fa86b63f4b86`.
- Added forward-only migration `database/migrations/20260913_002_add_price_ingestion_time.sql`.
- Added nullable `ingestion_time timestamp with time zone` with database default `statement_timestamp()` so one successful bulk upsert assigns one consistent database-side timestamp to every row in that batch.
- Preserved all 1,303,728 pre-existing rows with `ingestion_time IS NULL` because their exact historical ingestion times cannot be reconstructed reliably.
- Updated the shared DAILY/RECOVERY price upsert so both inserts and `(ticker, date)` conflict updates set `ingestion_time` from the same PostgreSQL statement timestamp.
- Live schema read-back PASS: exact type, nullable state, default, and column comment matched the approved design.
- Rolled-back live upsert test PASS for `AADI` on `2026-09-11`: one row received a valid database statement timestamp inside the transaction, and the timestamp returned to null after rollback.
- Existing price values, primary key, indexes, query dates, feature tables, schedules, and other database objects were intentionally left unchanged.

## 2026-09-13 — Create Feature Catalog for validated Feature 01

- Target: `public."Feature_Catalog"` in Railway project `lucid-patience`, environment `dev`, PostgreSQL service `bb21a9f4-a9d3-4a51-945f-fa86b63f4b86`.
- Added forward-only migration `database/migrations/20260913_001_create_feature_catalog.sql` without changing `Feature_01_Stock_Daily`, raw tables, application services, or schedules.
- Live inspection found one of the four locked Feature tables: `Feature_01_Stock_Daily` with 29 physical columns. Feature 02–04 and any prior Feature Catalog were absent.
- Created all 18 required metadata/governance columns using the existing mixed-case table/lowercase-column convention, with primary key `(feature_table, feature_column, version)`, controlled Feature table/category/version checks, mandatory nonblank metadata, timezone-aware timestamps, and automatic `updated_at` maintenance.
- Added a governance trigger that rejects an active catalog entry unless its exact target table and column physically exist in schema `public`.
- Registered exactly 29 active `v1` definitions for Feature 01 and zero premature entries for Feature 02–04. Each entry records grain, category, detailed meaning and formula, exact source references, trading-observation lookback, minimum history, unit, null rule, refresh trigger, and dependency rule.
- Coverage validation PASS: 1 Feature table found, 29 physical Feature columns, 29 catalog entries, 29 active entries, zero missing definitions, zero catalog targets pointing to missing columns, zero duplicate definitions, and zero mandatory-field violations.
- Source validation PASS: zero broken source-table or source-column references. All references use the actual live PostgreSQL table and column casing.
- Formula spot-check PASS against `refresh_feature_01_stock_daily(date, text[])` for `return_20d_pct`, `volatility_20d_ann_pct`, and `volume_zscore_20d`. Formula checks belonging to Feature 02–04 are not applicable until those tables exist and pass their own validation.
- Governance test PASS inside a rolled-back savepoint: an attempted active definition for nonexistent column `does_not_exist` was rejected.
- Overall status: PASS. Feature Catalog is ready as the semantic/metadata layer for Feature 01; future Feature tables must be validated before their catalog rows are appended.

## 2026-09-12 — Create and backfill Feature 01 stock daily

- Target: `public."Feature_01_Stock_Daily"` in Railway project `lucid-patience`, environment `dev`, PostgreSQL service `bb21a9f4-a9d3-4a51-945f-fa86b63f4b86`.
- Added forward-only migration `database/migrations/20260912_001_create_feature_01_stock_daily.sql`.
- Created the ticker/trading-date feature table with primary key `(ticker, date)`, a separate `date` index, source close/volume and current Sector/Industry, trading-observation lags, percent returns, annualized 5/20/60-observation volatility, volatility changes, 20-observation volume metrics, rolling highs, and drawdowns.
- Added `public.refresh_feature_01_stock_daily(date, text[])`. A null date performs the initial full refresh; an incremental call recomputes the changed row and up to 120 following trading observations for the selected ticker set. Empty ticker arrays are safe no-ops, zero denominators return null, and an advisory transaction lock serializes refreshes.
- Initial SQL-side backfill completed in approximately 54 seconds and inserted 1,303,728 rows across 844 tickers from 2018-01-02 through 2026-09-11. The latest date contains the same 829 rows as the price source. The resulting table and indexes use approximately 379 MB.
- Reconciliation PASS: exact source/feature row and ticker counts, zero duplicate keys, zero missing or extra keys, zero close/volume/Sector/Industry mismatches, zero negative source values, zero one-day returns below -100%, zero positive drawdowns, and zero incomplete classifications.
- Window validation PASS: all 1/5/20/60 lag boundaries, complete-window volume/high fields, complete-window volatility fields, and zero-denominator volatility-change rules matched their expected null behavior.

| Calculated field | NULL count | NULL rate |
|---|---:|---:|
| `close_1d_ago` | 844 | 0.0647% |
| `close_5d_ago` | 4,220 | 0.3237% |
| `close_20d_ago` | 16,880 | 1.2947% |
| `close_60d_ago` | 50,555 | 3.8777% |
| `return_1d_pct` | 844 | 0.0647% |
| `return_5d_pct` | 4,220 | 0.3237% |
| `return_20d_pct` | 16,880 | 1.2947% |
| `return_60d_pct` | 50,555 | 3.8777% |
| `abs_return_1d_pct` | 844 | 0.0647% |
| `volatility_5d_ann_pct` | 4,220 | 0.3237% |
| `volatility_20d_ann_pct` | 16,880 | 1.2947% |
| `volatility_60d_ann_pct` | 50,555 | 3.8777% |
| `volatility_5d_change_pct` | 67,235 | 5.1571% |
| `volatility_20d_change_pct` | 74,665 | 5.7270% |
| `volatility_60d_change_pct` | 130,642 | 10.0206% |
| `volume_avg_20d` | 16,036 | 1.2300% |
| `volume_std_20d` | 16,036 | 1.2300% |
| `volume_ratio_20d` | 16,036 | 1.2300% |
| `volume_zscore_20d` | 16,039 | 1.2302% |
| `high_20d` | 16,036 | 1.2300% |
| `high_60d` | 49,717 | 3.8134% |
| `drawdown_20d_pct` | 16,036 | 1.2300% |
| `drawdown_60d_pct` | 49,717 | 3.8134% |

- Independent formula validation PASS for BBCA on 2026-09-11, SUPA at its 121st observation on 2026-07-01, and zero-volume DSSA on 2020-10-14. All stored values matched separate calculations within floating-point tolerance.

| Sample | Source inputs | Independently expected | Stored | Difference | Result |
|---|---|---:|---:|---:|---|
| BBCA 2026-09-11 `return_1d_pct` | close 6,325; previous trading-observation close 6,425 | -1.5564202334630295 | -1.5564202334630295 | 0 | PASS |
| BBCA 2026-09-11 `volatility_20d_ann_pct` | 20 complete close-derived daily returns | 19.06043383091717 | 19.06043383091717 | 0 | PASS |
| SUPA 2026-07-01 `return_1d_pct` | close 515; previous trading-observation close 535 | -3.738317757009346 | -3.738317757009346 | 0 | PASS |
| DSSA 2020-10-14 `volume_ratio_20d` | volume 0; complete 20-observation average 377,500 | 0 | 0 | 0 | PASS |

- Incremental validation PASS inside a rolled-back test transaction: BBCA historical refresh affected exactly 121 rows, latest-date refresh affected one row, repeated runs preserved the full ticker checksum, and each historical refresh completed in approximately 0.28 seconds.
- Query-plan validation used the `(ticker, date)` primary key for a 60-row BBCA history query (0.091 ms) and the `date` index for an 829-row latest-market query (2.363 ms).
- The first migration attempt referenced a renamed CTE alias and failed before backfill; PostgreSQL rolled back the entire transaction. The alias was corrected, absence of partial objects was verified, and the migration then applied successfully.
- Raw price and universe tables, all other Feature tables, Railway services, schedules, and price-cron application code were intentionally left unchanged. Automatic price-cron integration remains a separate future step.

## 2026-09-12 — Correct IDX stock-universe Sector and Industry values

- Target: `public."IDX_Stock_Universe"` in Railway project `lucid-patience`, environment `dev`, PostgreSQL service `bb21a9f4-a9d3-4a51-945f-fa86b63f4b86`.
- Corrected all 844 reference rows in one short transaction by swapping the values stored in `Sector` and `Industry`; table structure, the `Ticker` primary key, and every other column remained unchanged.
- Pre-change validation found 59 granular classifications under `Sector` and 12 broad classifications under `Industry`, confirming that the values were reversed semantically. Neither column contained null or blank values.
- A one-row `AADI` test changed `Coal` / `Energy` to `Energy` / `Coal` inside a transaction, then rolled back and verified the original row before the full correction ran.
- Post-change verification found 12 broad `Sector` values and 59 granular `Industry` values, zero null or blank values, and all 844 ticker pairs matching the approved swapped interpretation. Example: `AADI` now has `Sector = Energy` and `Industry = Coal`.
- Content checksum changed from `00549007e7ef4fd027dce108a965ce35` to `f1a77bc69c2ae71c8237a91690cdfe8a`; total row count remained 844.
- `public."Universe_Equity_Description"`, all other tables, and all Railway services were intentionally left unchanged. The pre-existing PostgreSQL TCP proxy was reused and left untouched. No CSV was created.
- Refreshed `DATABASE_SCHEMA.md` and `Database_Table_Status` from the verified live database after the correction.

## 2026-09-09 — Add Telegram command audit and deduplication ledger

- Added forward-only migration `database/migrations/20260909_002_create_telegram_command_log.sql`.
- Created `public."Telegram_Command_Log"` to audit authorized inbound bot commands separately from completed price results and outbound notification delivery.
- Enforced unique `telegram_update_id` values so a Telegram webhook retry cannot start a second Railway execution.
- Added per-service request-time and status indexes used by the rapid-click cooldown and operational review.
- Applied the migration to Railway PostgreSQL and regenerated `DATABASE_SCHEMA.md` plus `Database_Table_Status`.
- End-to-end verification recorded one accepted RECOVERY trigger and rejected an identical replay as a duplicate. The resulting RECOVERY execution `9926d137-6316-4c04-a1c2-099d87bd4735` completed with `NEEDS_REVIEW`, and its outbound notification was recorded as `SENT`.

## 2026-09-09 — Add Telegram notification delivery ledger

- Added forward-only migration `database/migrations/20260909_001_create_telegram_notification_log.sql`.
- Created `public."Telegram_Notification_Log"` to record `SENDING`, `SENT`, and `FAILED` delivery state without changing `Monitoring_Price_ALL.id` or `Monitoring_Price_ALL.execution_id`.
- Enforced one completed notification per `(source_table, source_execution_id, notification_type)` so repeated wake requests cannot send the same execution twice.
- Recorded Telegram message IDs, attempt count, sent time, and last delivery error for audit and retry handling.
- Applied the migration to Railway PostgreSQL and verified an end-to-end test: the first request was `SENT`; the second request for the same execution was treated as a duplicate and reused the same log row.

This file records database structure changes and material data loads. Times are Asia/Jakarta unless stated otherwise.

## 2026-09-07

### Broker-summary authentication-stop repair and recovery

- Target: `public."IDX_Broker_Summary"` and `stockbit_broker_summary_load_log`.
- Incident: after the prior Stockbit credential expired, both historical workers continued handling the authentication-limit exception as an ordinary date failure.
- Impact: 24 dates in each historical range, 48 total, were incorrectly marked `NEEDS_REVIEW`; previously completed data remained unchanged.
- Repair: authentication-limit exceptions now bypass date retries and `NEEDS_REVIEW` writes, reach the process-level `STOPPED_INVALID_TOKEN` handler, and return exit code 3 to stop the supervisor.
- Verification: an automated regression test simulated the fifth HTTP 401, confirmed `STOPPED_INVALID_TOKEN`, and confirmed that `record_needs_review` was not called.
- Recovery: restarted both historical supervisors with a refreshed in-memory credential; no secret value was stored in files or Git.
- First verified recovered dates: 2022-08-24 loaded 22,229 rows in the recent range, and 2019-09-10 loaded 14,124 rows in the older range. Both workers continued with no authentication error or new `NEEDS_REVIEW` date.

### Manual current-day IDX price run

- Target: `public."Price_Stock_Indonesia_IDX"` for 2026-09-07.
- Railway execution: `f4fd425d-edfe-433a-9925-99d052c794c5` (`MANUAL`, `DAILY`).
- Queried all 844 live `IDX_Stock_Universe` tickers; accepted and upserted 824 exact-date candles.
- Left 20 symbols missing because TradingView returned no candle dated 2026-09-07; no prior candle was substituted.
- Resulting price table: 1,300,396 rows, 844 distinct tickers, date range 2018-01-02 through 2026-09-07.
- Verification: 824 distinct target-date tickers, all 20 monitoring missing tickers absent for the target date, zero weekend rows for 2026-09-05/06, and zero duplicate `(ticker, date)` keys.

### Price-run monitoring history

- Target: `public."Monitoring_Price_ALL"`.
- Added `execution_id`, `trigger_source`, and `query_time` so every manual or scheduled execution remains separate history.
- Replaced the old date/run-type unique key with unique `(execution_id, exchange, asset_type, timeframe)`.
- Existing monitoring rows were retained and backfilled as scheduled legacy executions.
- Migration: `database/migrations/20260907_002_track_manual_price_runs.sql`.
- Verification: all three columns are non-null, the trigger-source check accepts only `SCHEDULED`/`MANUAL`, and the new execution key is active.

### IDX stock-universe classification schema

- Target: `public."IDX_Stock_Universe"`.
- Recorded the removal of obsolete profile columns and the final `Sector`/`Industry` mapping from `Universe_Equity_Description` in an idempotent migration.
- Migration: `database/migrations/20260907_001_simplify_idx_stock_universe.sql`.
- Verification: 844 rows, 844 distinct tickers, complete non-null `Sector` and `Industry`, and no remaining obsolete columns.

### Historical broker-summary range split

- Target: `public."IDX_Broker_Summary"`.
- Existing historical worker range changed to 2025-08-31 backward through 2021-01-01.
- Added a concurrent older historical worker covering 2020-12-31 backward through 2018-01-01.
- Both historical workers are database-only and do not produce local CSV files.
- Concurrency: three API workers per process, six combined, after twelve combined workers triggered a temporary Stockbit HTTP 429 response.
- Resume safety: dates already marked `COMPLETED` remain preserved and are skipped; the two active ranges do not overlap.
- First post-split verification: the recent worker loaded 21,527 rows for 2023-12-14; the older worker completed 2020-12-31 and continued to 2020-12-30. Both had zero `NEEDS_REVIEW` dates.

## 2026-09-06

### Rename daily-price table

- Action: rename `public."price_stock_indonesia_IDX"` to `public."Price_Stock_Indonesia_IDX"`.
- Data impact: no rows changed.
- Migration: `database/migrations/20260906_001_rename_price_stock_indonesia_idx.sql`.
- Verification: exact table name, row count, date range, constraints, and indexes read back from PostgreSQL.

### Initial daily-price load

- Target at load time: `public."price_stock_indonesia_IDX"` (renamed afterward).
- Source: `indonesia_stocks_daily_from_2023.csv`.
- Source SHA-256: `588064313348629bdb8f6a53c35fc5aeff4e7483f78ff36f8ca6101eaf5b2bc7`.
- Rows: 668,967.
- Distinct tickers: 844.
- Trading-date range: 2023-01-02 through 2026-09-04.
- Query date: 2026-09-06.
- Verification: zero null rows, zero duplicate `(ticker, date)` keys, and all 844 tickers matched `IDX_Stock_Universe`.

### Historical daily-price load (2018-2022)

- Target: `public."Price_Stock_Indonesia_IDX"`.
- Source: `indonesia_stocks_daily_2018_2019.csv`.
- Source SHA-256: `3b92ba28daae47469b2022dcf2cf497df6dadcfba7f3a7b5d7357d61f245d121`.
- Source rows: 209,816; 547 distinct tickers; trading-date range 2018-01-02 through 2019-12-30.
- Source: `indonesia_stocks_daily_2020_2022.csv`.
- Source SHA-256: `4a57e019dc364320e506dba30dbdb35365030ed100ba88de04fe3f897bf1e4d3`.
- Source rows: 420,789; 694 distinct tickers; trading-date range 2020-01-02 through 2022-12-30.
- Combined load: 630,605 new rows and 695 distinct tickers; no existing `(ticker, date)` keys were overwritten.
- Result: the target increased from 668,967 to 1,299,572 rows and now covers 2018-01-02 through 2026-09-04.
- Verification: exact source-to-database row match, zero duplicate source keys, zero post-upsert mismatches, valid nonnegative OHLCV values, and all source tickers matched `IDX_Stock_Universe`.

### Broker-summary backfill recovery

- Target: `public."IDX_Broker_Summary"`.
- Cause: the previous Stockbit session credential expired and affected dates were marked `NEEDS_REVIEW` instead of stopping the whole backfill.
- Recovery: restarted the local supervisor with a refreshed credential; completed dates were skipped automatically.
- First verified recovered date: 2026-03-17.
- Rows loaded for the first recovered date: 24,501.
- Verification: the load status advanced to 2026-03-18 with no authentication error; the remaining date range continues in the background.

### Price automation monitoring table

- Action: created `public."Monitoring_Price_ALL"`.
- Migration: `database/migrations/20260906_002_create_monitoring_price_all.sql`.
- Purpose: track `DAILY` and `RECOVERY` price runs by exchange, universe `Security Type`, timeframe, and target date.
- Expected-symbol source: distinct `IDX_Stock_Universe."Ticker"` values grouped by `Exchange` and `Security Type`.
- Missing-symbol handling: stores both a count and JSON ticker list; unrecovered symbols finish as `NEEDS_REVIEW`.
- Duplicate protection: unique `(exchange, asset_type, timeframe, update_for_date, run_type)` monitoring key.
- Initial rows: 0; no TradingView production query was run during table creation.
- Verification: 18 columns, primary key, run key, status/count/time checks, and date/status index read back from live PostgreSQL.

### Historical broker-summary backfill started

- Target: `public."IDX_Broker_Summary"`.
- Source: Stockbit broker-activity API; no source file or local CSV is produced.
- Requested range and order: 2025-08-31 backward through 2018-01-01; weekends are skipped.
- First verified trading date: 2025-08-29 because 2025-08-31 is a Sunday.
- First verified load: 28,715 rows from 672 complete broker/investor/board filters, with zero duplicate natural keys.
- Parallelism: runs alongside the existing ascending backfill using separate process status and log files.
- Authentication safety: five consecutive HTTP 401/403 responses stop the query as `STOPPED_INVALID_TOKEN` without advancing through the remaining dates.
- Status: the continuous historical backfill remains active; per-date results are recorded in `stockbit_broker_summary_load_log`.

## 2026-10-08 — EDGE migration prepared; NOT APPLIED

User authorized code execution in an isolated branch. Prepared forward migration `20261008_002_create_edge_bff.sql`
and restricted-login provisioning/preflight helpers. Three dedicated operational tables only; no original market/
Orc table or retention change, no public data/Feature/catalog change. Disposable Postgres 17 validation is recorded
in `EDGE_DELIVERY.md`. Market Postgres live reconciliation was blocked (pgweb egress 403; public TCP DNS failure).
Do not add this migration to APPLIED.sha256 until approved application and live verification.

## 2026-10-08 — EDGE operational migration APPLIED and verified

User go: "Ok, do it." Deployment stays on `codex/edge-bff`, without merging main. Live admin
preflight at 10:10:09 UTC verified canonical schema, grants, no EDGE objects and zero active Orc
requests; pgweb host/port/database matched the market Postgres service. Applied migration
`20261008_002_create_edge_bff.sql` through a temporary private-network Railway sandbox.
Provisioned `edge_bff_login` using the approved helper and an existing secure BFF credential reference.
Readback at 10:13:24 UTC: three tables, 28 columns, 40 constraints, six indexes; runtime DML reaches
only the three EDGE relations. Actual restricted-login connection succeeded; canonical-table read
was denied. Added the migration hash to APPLIED.sha256; no applied migration was rewritten.
No original market/canonical table, data, catalog, routine, retention, or web Postgres change.
Evidence: `verification/edge/admin_preflight_20261008.json`, `verification/edge/schema_readback_20261008.json`.


## 2026-10-11 — Feature04 v3 Pine SMI/swing extension, BBCA only

User: "Bisa buat itu di table feature 04, termasuk SMI dan signal kapan break swing high trigger? Mulai dari BBCA saja ya. Konfirmasi", then "Sure, please create MD di git menjelaskan setiap kolom pada feature 4 technical indicator ini ya dari segi definisi." Encoding correction: "Buat 1 saja atau 0 kalau false".

Applied forward migration `20261011_003_add_feature04_smi_swing.sql` (SHA256 `d96fd3273ca0ef35e5dc9e685296fbb6304a3d348bf625d18147d0215303ac31`): append smi, tracking_high/low, temp_high/low and their bar indices, last_swing_high, and INTEGER 1/0 break_swing_high. Existing 46 columns/order preserved; total 55. Table/Column catalogs updated and 55 v3 Feature definitions activated atomically, retaining 42 v1 and 46 v2 inactive. Global semantic audit 146/146 calculation-verified, incomplete 0. Safe Feature01 join unchanged.

Full-history closed Daily BBCA replay, 2,113 bars 2018-01-02..2026-10-09, produces 47 trigger bars (first 2018-07-18, latest 2026-09-08); other valid BBCA trigger flags 0. Old BBCA indicators unchanged; version/timestamp and new fields updated only for BBCA. Source 1,318,633-row fingerprint and all original payload/timestamps of 843 other tickers / 1,316,520 rows preserved; their new columns NULL. Per-ticker atomic audit run `c0157d46-7f54-477b-af7a-5b9bf63d161f` has one COMPLETED entry. Identical resume changes 0 rows and preserves timestamps. No Git row mirror.

27 feature tests, rolled-back DDL/data rehearsal, binary constraint rejection, all-column committed readback, independent SQL crossover reference (0 mismatches), independent closed-form EMA convolution on 2,113 live rows (error <1e-10), and frozen migration checks pass. Read-only schema export only, no global synchronizer/source pipeline/permissions/AI onboarding/scheduling changes. Formula behavior follows supplied Pine, including changing levels and threshold resets; chart-export and training point-in-time parity remain NOT VERIFIED. See `FEATURE04_COLUMN_DEFINITIONS.md` and `verification/feature04/SMI_BBCA.md`.


## 2026-10-11 — Feature04 v3 SMI/swing full source-ticker continuation

User go: "Alright, proceeed untuk semua ticker." Continued the previously verified BBCA v3 audit run `c0157d46-7f54-477b-af7a-5b9bf63d161f` for all actual `Price_Stock_Indonesia_IDX` tickers, one repeatable-read ticker transaction at a time, own minimum date to latest. Full invocation 06:19:28..06:25:12 UTC (13:19:28..13:25:12 Asia/Jakarta), 343.945 seconds; 843 newly completed tickers and one verified BBCA skip, failed 0.

Target `public."Feature04_Technical_Indicator"`: all 844 tickers / 1,318,633 Daily rows, 2018-01-02..2026-10-09, now v3. 1,316,520 rows changed in this continuation; earlier BBCA 2,113-row payload/timestamps unchanged. Original indicator/identity payload excluding version/timestamp fingerprint `-1781600286889754125217` preserved across all rows. Source fingerprint `-2165319481806142948543` preserved. Source-key coverage: 0 missing, 0 extra; 0 non-v3 rows. Every stored payload read back before its atomic COMPLETED audit commit. The extended run has 844 COMPLETED entries, source_rows and historical changed_rows each sum 1,318,633 including the prior BBCA checkpoint. No Git row mirror.

Break Swing High integer flags: 16,344 ones / 1,302,289 zeros, available for every bar; 824 tickers have at least one trigger. Earliest trigger 2018-01-08, latest 2026-10-09; 12 tickers trigger on their own latest bar. SMI available on 1,317,585 bars; 1,048 early NULLs across 267 tickers independently match leading zero price ranges, with none after a nonzero range and no latest-ticker SMI unavailable. Temporary-state NULLs follow the original script definitions.

Independent SQL window transition reference across all 1,318,633 rows: 0 mismatches in high/low tracking, temporary prices/indices, last confirmed high and trigger. Separate Pgweb read-only SMI convolution reference: 9,649 bars / 7 tickers, maximum error 1.8474111129762605e-13 points, NULL masks match. No formula changes since the 27-test BBCA checkpoint. Original indicators and BBCA timestamps remain identical.

Applied metadata-only forward migration `20261011_004_record_feature04_smi_full_coverage.sql`, SHA256 `304301a858b13cbc900101e5ac9b1d134e98b2d537e06db35c561f4433590cf6`, after successful rollback rehearsal. Updated Table/Column/Feature coverage/evidence metadata to reflect full v3 rollout. Physical 55 columns, formulas/version v3, grants, routines, safe relationships and prior migrations unchanged. Semantic audit: 146/146 active definitions calculation-verified, incomplete 0. Read-only schema export only; no global status synchronizer, source request/write, schedule, service deployment, AI onboarding or training. Evidence `verification/feature04/SMI_ALL_TICKERS.md`; current per-column definitions `FEATURE04_COLUMN_DEFINITIONS.md`. TradingView chart-export parity and historical point-in-time eligibility remain NOT VERIFIED.


## 2026-10-13 — Tool_Catalog round S (`check_references` v2 with `draft`)

User: "Ok, coba perbaiki ya, also enable solusi 2, ..." (EXEC.md EXEC-DAYS). Applied generator-made forward migration
`20261013_009_round_s_tool_catalog.sql` (SHA256 `ceb6f450dfe9251521d4b4b7227b1e98e3bdb4517a205e96262d43152acf2127`)
on dev through temporary Railway service `mmig-job` (DRYRUN, then APPLY; the service was deleted). Readback: the
`check_references` row v1 is kept, v2 is active and its schema carries the nullable `draft` field. No table, column,
Feature, routine or data change. Hash added to `APPLIED.sha256`; no applied migration was rewritten.


## 2026-10-13 — Tool_Catalog round T (`check_references` v3 with `methodology`)

User: "both usulan 1 dan 2 ok", then "Ok" to apply (EXEC.md EXEC-PROSE). Applied generator-made forward migration
`20261013_010_round_t_tool_catalog.sql` (SHA256 `68e7a58fd244a0c21212d2bb28d99214861cf54ec43995477dcd48b6a8545fbf`) on
dev through temporary Railway service `mmig-job` (DRYRUN `1922db71`, rolled back; APPLY `19ca6ae7`; the service was
deleted and is absent from the project). Readback: `check_references` v1, v2 and v3 present, all inactive like every
market-ai-orc row; v3's schema carries `draft` and `methodology`. No table, column, Feature, routine or data change.
Hash added to `APPLIED.sha256`; no applied migration was rewritten.

## 2026-10-20 — Selected fixed-income repair APPLIED

Approved ID+US price/yield dates: September30; October13,14,15,16,19 (2026), plus affected downstream bond Features. Read-only baseline:178 selected source/89 selected Feature rows; ID missing on selected October dates. Forward provider-session migration and atomic SHA-pinned repair operator prepared with local transaction/formula tests. Applied at18:43 WIB through Git-pinned job d9038b3: migration011 verified;178 selected source rows replaced with288;89 selected Feature rows replaced and174 total Feature rows inserted/updated. All312 affected rows /51 output columns matched full reference. All24 queues DONE,1,224 columns SUCCESS; independent source/Feature close mismatches0, invalid selected prices0. Six dates now each have48 source /24 Feature rows. Economic close clocks unchanged. Backups retained in unattached100MB volume7f146278-0e8c-40d0-b2cc-7f244252170d. Evidence: `verification/fixed_income_session_repair/README.md`.

## 2026-10-20 — Manual Indonesia bonds October20 fill completed

User: “Coba tarik manual saja untuk 20 oktober serta kalkulasi feature 4 manual, hanya untuk bonds ya.” At19:34 WIB, native Git-released ingestion (commit21d2e02), mode manual, marketID, explicit target2026-10-20 inserted22 final TradingView rows (11 price +11 yield; previously0). Execution7a4f0d58-9f23-4c72-8388-ff03f1a7b608 SUCCESS,0 missing. Existing live Feature04 worker completed11 ticker attempts, each source_rows1, checkpoint2026-10-19, all51 columns SUCCESS and0 failed. Readback:11 October20 Feature rows,561 column statuses SUCCESS validated through October20,0 close mismatches,0 US October20 rows,0 equity calculation attempts since this manual run. US October20 was not final and was excluded. No deletion, migration, formula change or history replay. Evidence: verification/fixed_income_session_repair/OCT20_MANUAL.json and OCT20_MANUAL_LOGS.json.

## 2026-10-20 — EXEC-ONBOARD-1: Price_Fixed_Income (view), Universe_Fixed_income and Feature 04 exposed to the AI

User: "Ok view saja ya untuk no 1. Jalankan." and "Ok untuk no 2. Ok untuk no 3. Ok untuk no 4." (EXEC.md
EXEC-ONBOARD-1, NEW_TABLE_ONBOARDING_PLAN.md section 6). Two read-only live reads first (one-off jobs on
`orc-test-runner` with `default_transaction_read_only=on`; `DATABASE_URL` set only for the run and removed after):
every `Price_Fixed_Income` row is final `1D` (121,911 rows; `(ticker, date, metric_type)` unique among them; `volume`
always NULL); `Price_Stock_Indonesia_IDX` has no provisional row; Feature 04 equity 1,324,453 rows / 844 tickers and
bonds 60,540 rows / 24 tickers, no ticker in both; the 15 referenced `AI_formula_reference` rows exist.

- Migration `20261020_001_onboard_fixed_income_and_feature04.sql` (SHA256
  `c327df2e2475291447e1779de00e42cf1dd78df568e4bd8dce1899f57a3e3478`): view `Price_Fixed_Income_Final`
  (`is_final AND "Timeframe" = '1D'`, ten analytical columns); `AI_table_catalog` rows for the view,
  `Universe_Fixed_income` and `Feature_04_Technical_Indicator`; `AI_column_catalog` 10 + 14 + 57 rows (exposed 10 + 10
  + 49; Feature 04 `tracking_*`, `temp_*`, `*_bar`, `calculation_version`, `calculated_at` and the universe's
  `is_common_stock`, `tradingview_country`, `tradingview_symbol`, `updated_at` are `ai_allowed = false`); Indonesian
  meanings `DRAFT`; five `AI_catalog_relationships` (157-161); 57 `AI_calculation_catalog` rows for Feature 04 from
  its active `Feature_Catalog` v4 definitions, 19 of them naming an `AI_formula_reference` id in `implementation_ref`
  and `parameters.formula_reference` (relation `STORED_VARIANT` or `RELATED_NOT_IDENTICAL`: candle codes against
  geometric definitions, RSI both-zero 0 vs 50, inside bar strict vs ties); SELECT for `market_ai_sql_reader` and
  `market_ai_preview_owner` (and `pgweb_reader` on the view); `public.ai_preview_table_rows(text)` replaced (ten
  objects; Feature 04 rows without the hidden columns); `Table_Catalog` / `Column_Catalog` for the view, migration path
  and `related_functions` on the touched rows. The base table `Price_Fixed_Income` stays unreadable to the AI roles.
- Migration `20261020_002_round_z_tool_catalog.sql` (SHA256
  `1f9b38b2e5da12baa838aed3ca71b80a89b46b63750e133985d35745d36872e9`, generator-made): `preview_table_rows` v2,
  `research_web` v4 (inactive like every market-ai-orc row).
- Rehearsal: three DRYRUN jobs (body without COMMIT, probes in the same transaction, ROLLBACK). The first two stopped at
  the last check, which revealed that `Table_Catalog.related_functions` of `Price_Stock_Indonesia_IDX` no longer lists
  `public.ai_preview_table_rows(text)` (earlier catalog drift, not changed here); the check was narrowed to the three
  new objects. The third passed; probes: the AI reader reads the view (121,911 rows, 2016-01-01 to 2026-10-20) and is
  refused on the base table; preview of Feature 04 20 rows / 49 columns, view 20 / 10, universe 20 / 14, the old
  `Price_Stock_Indonesia_IDX` 20 / 18.
- Performance (bounded `EXPLAIN (ANALYZE, BUFFERS)` in the rehearsal, no index added): Feature 04 latest session
  `asset_type = 'equity' AND trade_date = '2026-10-20' AND cdl_hammer <> 0` 13.9 ms (bitmap scan on the primary key,
  866 index searches); one week all tickers 8.3 ms (primary-key skip scan); one ticker one year 0.26 ms; view one ticker
  one month 2.2 ms and one country one month 0.28 ms (`Price_Fixed_Income_date_idx`). The Feature 04 preview order
  `trade_date DESC, asset_type DESC, ticker DESC LIMIT 20` is a parallel sequential scan with top-N sort, 433 ms
  (preview is a rare tool call; accepted, no index).
- APPLY job `b0a9b920` (after the orc logs showed no active `edge_` run, 14:05 UTC). Read-back: the three
  `AI_table_catalog` rows active `BOUNDED_READ` (subjects MARKET/BOND/GOVERNMENT_BOND twice, MARKET/INSTRUMENT/NULL for
  Feature 04); columns 57/49, 10/10, 14/10 with every exposed column DRAFT; relationships 157-161; 57 calculations, 19
  with a formula reference; `preview_table_rows` v1-v2 and `research_web` v1-v4; grants to `market_ai_preview_owner`
  and `market_ai_sql_reader` only on the three objects; view 121,911 rows up to 2026-10-20.
- `scripts/sync_database_schema.py` (now renders views): `Synchronized 95 tables`; only its new views section was
  copied into `DATABASE_SCHEMA.md`, because the regenerated table sections would overwrite hand-maintained text of
  other changes (the fixed-income provider-session note, the Telegram relationship row). `scripts/sync_database_catalog.py`
  stopped before reconciling: `Public tables need Table_Catalog entries` for the Stockbit tables
  (`idx_broker_summary_freq_*`, `idx_net_foreign_summary_*`, `idx_stockbit_backfill_status`,
  `idx_stockbit_value_corrections`) created outside this change; not registered here (open item for their owner).
- Not changed: `Price_Fixed_Income`, `Feature_Catalog`, `Feature_Relationship_Catalog`, any data row. No Feature
  definition changed, so `scripts/audit_feature_catalog_semantics.py` was not required.
- Rollback (forward migration): `is_active = false` on the three `AI_table_catalog` rows and `is_allowed = false` on
  relationships 157-161; revoke the grants; restore the seven-table preview function of `20260923_002`.

## 2026-10-20 — Tool_Catalog round_aa (open_analysis_session v5) applied; Postgres memory and Feature 02 measurements

- Migration `20261020_003_round_aa_tool_catalog.sql` (sha256 `28eaca1d…7f34eb`, in `APPLIED.sha256`), generated by
  `scripts/generate_tool_catalog_migration.py` round_aa: `open_analysis_session` v5 (input_bundle_id null, a session
  on the conversation's released tables; EXEC-OUTPUT-REUSE). Applied by a one-off job on `orc-test-runner`
  (`d8ac86a1`); read back: v1-v5 present, v5 inactive like every market-ai-orc row, purpose and input schema carry the
  new contract. The temporary `DATABASE_URL` variable was removed and verified absent. No table or column changed.
- Read-only measurements (jobs `2f989f6c`, and the EXPLAIN job after it; no write): `shared_buffers` 128 MB,
  `work_mem` 4 MB, `effective_cache_size` 4 GB, `max_connections` 500; database 37 GB; `Feature_02_Broker_Rolling`
  15 GB (heap 11 GB, 45.2 million rows, last date 2026-08-31), `IDX_Broker_Summary` 7.7 GB, Feature 04 2.6 GB.
  `pg_statio_user_tables` Feature 02: heap blocks read 147.7 million vs hit 78.5 million (65% outside shared buffers).
  `EXPLAIN (ANALYZE, BUFFERS)` of the extraction shape (every column, one board, date window): 5 trading days 131,519
  rows, 127,701 blocks read (about one 8 kB block per row), 31.4 s; 20 trading days 515,735 rows by a lossy bitmap
  heap scan, the sort spilled to disk (work_mem). Reading: the table is stored in primary-key order (ticker first), so
  a date window reads scattered heap pages; a covering index does not help a SELECT of every column. No index was
  added (AGENTS.md: no speculative index); options for the owner are in EXEC.md (R4/R5).

## 2026-10-21 — Tool_Catalog round_ab (run_python v10) applied

- Migration `20261021_001_round_ab_tool_catalog.sql` (sha256 `43b57e78…5079b2`, in `APPLIED.sha256`), generated by
  `scripts/generate_tool_catalog_migration.py` round_ab: `run_python` v10 (in_period returns a row mask, not a table,
  with one right and one wrong example; emit_json declares units for every share or percent field like emit_table;
  EXEC-RULES-1021, ERRORS M197). Applied by a one-off job on `orc-test-runner` (`5e1c7820`); read back: v1-v10
  present, v10 inactive like every market-ai-orc row, its purpose carries both new sentences. The temporary
  `DATABASE_URL` variable was removed and verified absent. No table or column changed.

## 2026-10-22 — Feature 05 and Feature 06 (foreign/domestic flow) built; `IDX_Broker_Summary` buy/sell frequency (EXEC-F05-F06)

- Migrations, applied in this order by the temporary job service `feature-05-06-job` and listed in `APPLIED.sha256`:
  `20261022_001_add_broker_summary_freq.sql` (`IDX_Broker_Summary.buy_freq`/`sell_freq` bigint NULL, CHECK
  `IDX_Broker_Summary_freq_nonnegative_check` added NOT VALID and validated after the backfill,
  `sync_broker_summary_freq(p_from, p_to)`), `_002` (F05 table and `refresh_feature_05`), `_003` (F06 table,
  `refresh_feature_06`, `feature_06_midrank_percentile`), `_005` (rename to the governed names
  `Feature_05_Foreign_Domestic_Broker_Detail` / `Feature_06_Foreign_Domestic`, refresh functions replaced on the new
  names, index `Feature_06_Foreign_Domestic_date_board_idx (trade_date, market_board)`), then `_004` (catalog, generated
  by `scripts/generate_feature_05_06_catalog.py`). `_004` was regenerated after the rename because the catalog validator
  accepts only `Feature_NN_` names (ERRORS M202).
- Source: `IDX_Broker_Summary` (to 2026-08-31) and `IDX_Broker_Summary_Freq` on the 5-column key; source loaders not
  changed (user decision). Not repaired by user decision: brokers missing from the source 2016–2020 (M157, flagged as
  `source_balance_gap`, internal, `ai_allowed` false) and nine missing dates (M199).
- Phase 1 (freq backfill, per month, VACUUM per year): 4 h 36 min (M200); freq equals Freq on every matching key; NULL
  only where Freq has no row (non-4-letter symbols). Check since 2026-08-01: 495,775 rows, 460,664 with freq, 0
  four-letter symbols with NULL freq.
- Phase 2 (F05, one transaction per year, ticker-ordered heap): 45,229,673 rows, equal to BS per year (rows and sums);
  first attempt rolled back on a parallel-hash `/dev/shm` error (M201), parallel workers disabled for the job.
- Phase 3 (F06, per ticker, resumable; 2026-10-22 15:09–16:57 UTC): 4,125 tickers, 2,268,015 rows (= Feature_03 row
  count), last date 2026-08-31; `source_balance_gap` on 47,768 rows (= the M157 count in Feature_03). Reconcile per
  year 2016–2026 (daily foreign/domestic flows vs Σ F05): 0 differences. Independent pandas recompute
  (`scripts/check_feature_06_sample.py`, tolerance 1e-6) PASS for BBCA, BBRI, MIKA, XSPI, ISAP-W, CDIA. Incremental
  refresh of the last 1 / 21 / 400 sessions equals the full computation (0.27–2.7 s per ticker).
- `EXPLAIN (ANALYZE, BUFFERS)`: incremental F05 read for one ticker 53–61 ms; F06 read by ticker 0.16 ms; F06
  cross-section of one date and board 2.7 s (seq scan) → 5.3 ms with the new date index (user 2026-10-22: "pola ketiga
  lambat. Jadi tolong dibuat indeks").
- Sizes after the load (pgweb 17:32 UTC): database 49 GB of the 75 GB volume; `IDX_Broker_Summary` 10,020 MB, F05
  9,310 MB, F06 1,312 MB (date index 16 MB).
- Catalog: Table_Catalog 2 rows (VERIFIED), Column_Catalog 102 + BS `buy_freq`/`sell_freq`, Feature_Catalog 102 v1
  CALCULATION_VERIFIED, `IDX_Broker_Summary.related_functions` + `sync_broker_summary_freq`, Feature_Relationship_Catalog
  F05 → F06. Audit (pgweb): 250 active definitions = 250 verified, 0 incomplete, 6 Feature tables fully covered. AI_*
  catalogs not changed (not opened to the AI). `IDX_Broker_Summary_Freq` and `IDX_Net_Foreign_Summary` are still not
  in Table_Catalog (open).
- Refresh after a new load (manual): `sync_broker_summary_freq(from, to)` → `refresh_feature_05(from, to, tickers)` →
  `refresh_feature_06(ticker, from)` per changed ticker; never from 2016 for a daily update. Data dictionary:
  `FEATURE_05_06_FOREIGN_DOMESTIC.md`.

## 2026-10-23 — Feature 04 and Feature 05 `(trade_date)` indexes (EXEC-M204 step 4)

- User 2026-10-23: "Kenapa kita tidak tambahkan indexing saja untuk feature yang belum ada"; "Semua saham berbulan-bulan
  sampai bertahun-tahun harus bisa dijawab dari feature 1 sampai feature 6"; go "Semua approve exec bisa dieksekusi".
- Migrations (applied with `scripts/onboarding/migration_job.py` APPLY, job `48aca624`; hashes in `APPLIED.sha256`):
  `20261023_001` `CREATE INDEX CONCURRENTLY "Feature_04_Technical_Indicator_trade_date_idx" (trade_date)`;
  `20261023_002` `CREATE INDEX CONCURRENTLY "Feature_05_Foreign_Domestic_Broker_Detail_trade_date_idx" (trade_date)`;
  `20261023_003` `ANALYZE` of both tables.
- Read back (same job): both indexes `indisvalid` and `indisready`; Feature 04 index 9,832 kB, Feature 05 index 300 MB;
  reltuples Feature 04 1,383,577 (was 3,008,498: stale since 2026-10-11, ERRORS M206), Feature 05 45,234,964; database
  50 GB of the 75 GB volume.
- Index acceptance after the change (`scripts/onboarding/measure_indexes.py`, jobs `9a9873cc`, `1c6f2e85`, `a4f80205`):
  Feature 04, 05 and 06 every pattern PASS; Feature 04 calendar 7,004.8 ms → 0.2 ms, every ticker over 365 days from
  refused to approved; Feature 05 calendar 1.2 ms, every ticker over 365 days split by date. Details:
  `DATABASE_INDEX_ACCEPTANCE.md` 2026-10-23.
- A second candidate `(broker, trade_date)` on Feature 05 was measured and not created (rolled back, job `ab_index`
  2026-10-23; `DATABASE_INDEX_ACCEPTANCE.md`).
- No catalog row changed (indexes are physical; `Table_Catalog` and `Column_Catalog` unaffected).

## 2026-10-23 — Feature 05 and Feature 06 opened to the AI through IDX stock views (EXEC-M204 step 5)

- User 2026-10-23 (onboarding decisions, verbatim in EXEC.md EXEC-M204): "1. tidak usah, khusus saham saja for now. Jadi
  dibuat view; 2-10 ok; 11 nanti saja"; stock list "Daftar saham sekarang (Recommended)"; "1 aja" (only F05/F06 through
  stock views; F02/F03 keep every code).
- Migration `20261023_004_onboard_feature05_06_stock_views.sql` (sha256 `ca8a8f0f…`; DRYRUN job `7c5ff214`, APPLY job
  `f2d3bb28`, `scripts/onboarding/migration_job.py`; hash in `APPLIED.sha256`):
  - views `Feature_05_Foreign_Domestic_Broker_Detail_Stock` (14 columns) and `Feature_06_Foreign_Domestic_Stock`
    (86 columns), both `WHERE ticker IN (SELECT "Ticker" FROM "IDX_Stock_Universe" WHERE "Security Type" = 'stock')`,
    without `calculated_at`;
  - SELECT for `market_ai_sql_reader` on the views only;
  - AI_table_catalog, AI_column_catalog (summary rules derived from Feature_Catalog `allowed_aggregations`),
    AI_calculation_catalog (one per column, formula references), 11 relationships;
  - `ai_preview_table_rows` with the two views;
  - Table_Catalog and Column_Catalog rows for the views.
- Migration `20261023_005_round_ac_tool_catalog.sql` (sha256 `c86e6dba…`, APPLY, hash in `APPLIED.sha256`):
  `preview_table_rows` v3 in Tool_Catalog (12 approved tables).
- Read back live 2026-10-23 (job `1bf14f5c`, read-only):
  - both objects are views;
  - the reader role can read them; the base tables stay refused;
  - AI_table_catalog active, BOUNDED_READ, entity `ticker`, time `trade_date`;
  - AI_column_catalog 14 and 86 rows, all visible, all with a unit;
  - AI_calculation_catalog 14 and 86 rows;
  - 11 relationships;
  - Table_Catalog 2 rows, Column_Catalog 14 and 86 rows;
  - preview 20 rows each;
  - V6 1,723,354 rows, 844 tickers.
- Coverage (`ai-data-coverage`, job `d6dcb95f` read-back): 845 rows per view (dataset + 844 stocks), `EXPECTED_DERIVED`
  from `IDX_Broker_Summary`, 2016-01-04 to 2026-08-31, `MANUAL_REFRESH_REQUIRED` (refresh is manual, as for the base
  tables).
- Validation:
  - L2 tools (job `51ee9500`): found by "net beli asing" and "broker asing", units shown, coverage, preview.
  - Index acceptance (`measure_indexes.py`, V5 job `0215e99e`, V6 job `e71ce532`): every pattern PASS
    (`DATABASE_INDEX_ACCEPTANCE.md`).
  - Governor level (`scripts/onboarding/governor_check.py`, new):
    - V6 job `1ba3c204`: one stock 365 days 238 = 238 rows; every stock 400 days 214,471 = 214,471 rows;
    - V5 job `68a0778e`: 25,030 = 25,030 rows; every stock 400 days 6,493,667 = 6,493,667 rows in 20 parts (9 parts
      split again while extracting, ERRORS M208).
- Limitations (recorded with the user's choice):
  - the current universe only, so delisted or suspended codes and ETFs are not visible (survivorship over many years);
  - the view follows `IDX_Stock_Universe` as it changes.
- Data source unchanged: the views read the existing F05/F06 tables (DATABASE_CHANGELOG 2026-10-22); no row was written.

## 2026-10-23 — IDX_Broker_Summary buy_freq / sell_freq visible to the AI

- User 2026-10-23: "apakah data buy freq dan sell freq di table idx broker summary apakah sudah visible ke AI?" (not yet,
  job `812c0e18`: no AI_column_catalog rows, reader SELECT present) → "Boleh" → "Go".
- Migration `20261023_006_ai_catalog_broker_summary_freq.sql` (sha256 `186708e3…`; DRYRUN job `8f81df92`, APPLY job
  `ee21588a`; hash in `APPLIED.sha256`): two `AI_column_catalog` rows.
  - Shape from the table's "Buy Lots" row: MEASURE, SUM/AVG/MIN/MAX, resample and cross-entity SUM, HISTORICAL.
  - Unit "transactions" from the Feature 05 stock view's same column.
  - Meaning from `Column_Catalog`, plus "NULL for symbols without frequency".
- Read back (job `ee21588a`): both rows `ai_allowed`, not sensitive; `market_ai_sql_reader` reads 25,342 non-NULL
  values of each on 2026-08-31. No data row changed.


## 2026-10-23 — IHSG/COMPOSITE enrolled in IDX_Stock_Universe

User: "yang mau saya ingest adalah IHSG/ COMPOSITE Bisa mulai dulu dari table IDX_Stock_Universe".

- Inserted exactly one reference row: internal ticker `IHSG`, provider `IDX:COMPOSITE`,
  name `IDX Composite Index`, `Security Type=index`, `Is Common Stock=No`. The
  TradingView scanner confirmed the symbol, description and type before the write.
- The internal code uses four characters because the existing price table's ticker
  is varchar(4). No schema widening, price backfill or Feature calculation ran.
- Scanner currency, ISIN, country, sector and industry were null, and typespecs had
  only an empty string. Geographic fields use the known IDX/Indonesia market;
  currency/fundamental currency/ISIN are `Not applicable`, classification/specs
  are `Undefined`. Index levels are points, not IDR prices. `price_feed_daily` stays null.
- `scripts/enroll_ihsg_universe.ts` is the exact one-off source. It validates provider
  identity, defaults to preflight, inserts in a transaction with an advisory lock,
  and refuses to overwrite a conflicting identity. An exact existing identity is a no-op.
- APPLY deployment `91aa4773-37b6-47dc-bc26-ff4230e8ef82` succeeded and exited. The
  insert committed at 2026-10-23 21:44:34 WIB; independent readback confirmed one
  universe row, one current history version and zero IHSG price rows. Evidence:
  `verification/ihsg_universe/`. Existing universe-driven price runs will include IHSG.


## 2026-10-23 — IHSG OHLC history and optional index source volume

User: "Ok, masukan saja ke price ya." following the NULL-volume compatibility
proposal. Forward migration 20261023_007_idx_index_optional_volume.sql permits
absent volume in the IDX price table and Feature 01 only for universe-classified
indices, with a database trigger retaining the stock-volume requirement.
Feature 01's existing count(volume) window formulas naturally keep volume
features NULL while price/return fields remain available. Feature04 accepts
OHLC-only indices using universe metadata and the approved provider mapping;
formulas/seeds and existing checkpoint versions are unchanged.

The daily parser accepts five-value index points (timestamp plus OHLC), requests
no split adjustment for indices, and continues requiring stock volume. No ticker
list is hardcoded. Source price-unit catalog entries cover index points as well as
stock IDR levels. Script: scripts/backfill_idx_price_ticker.py; explicit two-date
provider-calendar acceptance is a job parameter, not a global calendar change.

Execution/verification evidence is recorded in verification/ihsg_price_history/APPLY.md.


IHSG APPLY result (2026-10-23): 2,125 final price rows inserted, 2018-01-02 through
2026-10-23, 0 stored/source mismatches, NULL source volume preserved. Other ticker
price rows remain 1,326,939; stock NULL-volume violations 0. Explicit initial
Feature04 backfill verified 2,125 rows and latest-five checkpoint parity (0 drift),
with 7 recent checkpoints. Routine Feature04 queue retry awaits the patched worker
release; its statuses were not manually set to SUCCESS. Feature01's existing worker
processes the normal queue. Global metadata audit found unrelated pre-existing
Feature05/06 definition gaps; scoped Feature01/04 audit has zero failures.


## 2026-10-24 — Conversation lineage (orc) and branch rows (EDGE) — EXEC-ASK-BRANCH

User 2026-10-24: "Ok untuk Q1 dan Q2 / Inspect sekali lagi infra kita, dan buat imlpementation plan." (EXEC.md
EXEC-ASK-BRANCH-IMPL). Two forward, additive migrations, rehearsed then applied with
`scripts/onboarding/migration_job.py` on orc-test-runner (DRYRUN job `3fac210e`, APPLY job `eecacb74`; hashes in
`APPLIED.sha256`):

- `20261024_001_conversation_lineage.sql`: `public."AI_conversation".lineage jsonb NOT NULL DEFAULT '[]'` (array of
  `{conversation_id, through_turn, cut_at}`, at most 20, check `ai_conversation_lineage_check`) and its
  `Column_Catalog` row (VERIFIED). No foreign key; the orchestrator extends the retention of the conversations a branch
  continues. Nothing is copied: reads of outputs, executions, evidence, exports, run memories and turns take the
  lineage rows created up to each `cut_at` (`apps/market-ai-orc/app/conversation_lineage.py`).
- `20261024_002_edge_bff_conversation_branch.sql`: `edge_bff.conversation_ui.kind` (MAIN, BRANCH, SIDE; default MAIN),
  `parent_conversation_id`, `parent_request_id`, a check that only MAIN has no parent, and the unique index
  `conversation_ui_side_chat_key` (one side chat per answer).

Read-back (APPLY job probes, after commit): `market_ai_conversation_store` reads `lineage` on all 572 conversations, all
`[]`; `edge_bff_runtime` reads `kind`, 72 rows all MAIN; `Column_Catalog` row `lineage` VERIFIED; 0 EDGE jobs active.
Rollback (forward migration): drop the added columns, the index and the `Column_Catalog` row.

### 2026-10-24 — IHSG Feature 3/5/6 one-date sample

Explicit user scope: IHSG, 2026-08-31, Feature03/05/06 only; no bulk, schema or source changes.
Shared sample/bulk calculation helper: scripts/upsert_index_broker_feature_sample.py. Daily raw broker
aggregation feeds the existing Feature03 formula. Canonical historical Feature05 detail feeds Feature06
rolling/cumulative calculations in temporary tables. Independent preflight: 60 Feature03 metric checks
and 249 Feature06 metric checks passed. HHI NULL by user policy; incomplete frequency windows NULL.
Upsert executes in one REPEATABLE READ transaction and verifies all stored columns against staging.
Final live readback is recorded in verification/ihsg_feature_aggregation/single_date after execution.

Live result: APPLY deployment aa12e983-b960-4d60-b2e5-a16481ce49ce SUCCESS, committed 2026-10-24
20:40 WIB. Independent readback verified IHSG 2026-08-31 only: Feature03 3 rows, Feature05 214,
Feature06 3; all Feature03 HHI NULL. SQL payload comparison found zero mismatches. Feature02 remains
empty for IHSG and Feature04's 2,125 IHSG rows retain the exact before/after fingerprint. Evidence:
verification/ihsg_feature_aggregation/single_date/{feature356_apply.jsonl,feature356_readback_summary.json}.
Two temporary job services removed; no schema or permanent infrastructure changes. Bulk awaits user validation.

### 2026-10-24 — dedicated INDEX sample initialization (preparing)

User approved six _INDEX tables, IHSG 2026-08-31 output only, refined known-frequency SUM with coverage,
and deletion of legacy shared feature rows after archival/verification. Migration 20261024_010 and
scripts/initialize_index_feature_sample.py keep schema, sample, backup and cleanup atomic. No source
price/universe removal, bulk or automatic update logic is authorized. Evidence and final status:
verification/ihsg_feature_aggregation/index_tables/README.md. A private JSONB archive preserves every
original legacy row before deletion; no current-history data is discarded without recoverable backup.

Applied and read back 2026-10-24 23:11–23:17 WIB: six _INDEX tables have IHSG 2026-08-31 only,
counts 1/214/3/1/214/3. Shared Feature01–06 IHSG counts are all zero; archive snapshot
293f4c52-0fd2-4d43-b02e-e0c6dba94f30 preserves all 4,470 original rows with zero hash mismatches.
Source IHSG price history remains 2,125 rows, 2018-01-02..2026-10-23. Refined frequency/coverage
reconciliation passes. Forward metadata migration 20261024_011 synced all 260 INDEX column/feature
semantics and source dependencies; scoped check found zero missing definitions/drift/incomplete guidance.
No bulk or permanent daily logic/configuration changes. Evidence: verification/ihsg_feature_aggregation/index_tables/.


## 2026-10-25 — IHSG INDEX historical bootstrap and Feature vocabulary

User: "Ok, jalankan" after review of the dedicated INDEX bulk and shared stock/INDEX vocabulary plan.

- `20261025_001_index_feature05_remove_frequency_coverage.sql`: removed frequency_source_rows,
  buy_freq_known_rows, sell_freq_known_rows, buy_freq_missing_rows, sell_freq_missing_rows from
  Feature_05_Foreign_Domestic_Broker_Detail_INDEX only; retired matching active definitions and
  physical catalog entries. F06 coverage and SUM-known/NULL rules retained.
- `20261025_002_refine_index_vocabulary_source_semantics.sql`: clarified INDEX daily SUM grouping,
  cumulative baseline, source references and gap propagation; corrected copied volume guidance and
  schema comments. No numerical formula change or automated update rollout.
- `scripts/backfill_index_features.py`: monthly raw aggregation, exact canonical monetary comparison,
  bounded-memory broker rolling, canonical F03/F06/F01 and existing F04 engine. 45,229,673 raw rows,
  128 months; 823,210 independent/sample comparisons pass. Public writes only after dry validation.
  62 transactional year chunks: zero payload differences and zero changes on immediate idempotent rerun.

| INDEX table | Rows | First date | Last date |
|---|---:|---|---|
| Feature_01_Stock_Daily_INDEX | 2,125 | 2018-01-02 | 2026-10-23 |
| Feature_02_Broker_Rolling_INDEX | 576,648 | 2016-01-04 | 2026-08-31 |
| Feature_03_Stock_Broker_Daily_INDEX | 7,128 | 2016-01-04 | 2026-08-31 |
| Feature_04_Technical_Indicator_INDEX | 2,125 | 2018-01-02 | 2026-10-23 |
| Feature_05_Foreign_Domestic_Broker_Detail_INDEX | 576,648 | 2016-01-04 | 2026-08-31 |
| Feature_06_Foreign_Domestic_INDEX | 7,128 | 2016-01-04 | 2026-08-31 |

Committed at 02:13:43 WIB, independently read back. IHSG only, each board retained; broker scope is
all raw symbols including non-stock instruments, not official historical constituents. Source gaps
remain flagged, not repaired. Shared legacy IHSG rows remain zero; source prices/universe unchanged.
Before DDL/writes, 436 accepted INDEX sample rows archived losslessly under snapshot
`dc859a6a-04f3-4af4-8876-4e61e5212a6e`; 585 original catalog rows added to the same private archive,
all hashes verified. Earlier legacy archive `293f4c52-0fd2-4d43-b02e-e0c6dba94f30` retained.

- `20261025_003_create_feature_vocabulary.sql`: one 24-column Reference table, `Feature_Vocabulary`,
  with seven requested presentation fields plus source/scope/NULL/history/review/version evidence.
  Reviewed JSON seed and code-backed templates generate **391 entries**: stock/non-INDEX 193,
  INDEX 198. F01/02/03/05/06 only; no F04 or removed F05 columns. English labels, Indonesian
  explanations, self-contained alias legends, distinct units and explicit HHI NULL policy.
  Committed at 02:29:04 WIB; all payloads match and second sync modifies zero entries. pgweb SELECT
  granted; frontend/API and AI-tool onboarding are separate. No extra lookup index added: measured
  dictionary read plan is retained with completion logs.
- Schema/catalog readback: all 279 new/changed scoped columns documented; dictionary has no missing
  physical targets or unverified entries, F04 price-close mismatches=0, wrong asset_type=0, HHI nonnull=0.
  Global semantic audit still fails only for the pre-existing F05/F06 *_Stock view definitions (100);
  scoped new/changed objects pass. No guard relaxed or unrelated catalog repair attempted.

Validation: 35 existing F04 regressions and 15 vocabulary tests pass, plus rollback-only 330-session
PostgreSQL integration fixture and full live/source/readback checks. Deployment/recovery details,
including pre-write tooling failures, are retained under `verification/ihsg_feature_aggregation/bulk/`.
No daily routing, worker queues/checkpoints, permanent Railway config, frontend, stock/bond numbers,
or raw source data changed. Daily INDEX updates remain a separately approved design phase.

## 2026-10-25 — `IDX_Broker_Summary_Freq` emptied; `sync_broker_summary_freq` guarded (EXEC-INDEX-1 B)

- User 2026-10-25: "Hapus saja. IDX_Broker_Summary Agustus keatas memang lagi di download ulang termasuk untuk data
  freq"; the target table of the new frequency load "Belum tahu", so the structure stays.
- Read-only check (ERRORS M215): last read 2026-10-22 by `sync_broker_summary_freq` only; no view, FK, AI catalog row
  or AI grant; 9.93 GB in 12 yearly partitions (2016-01-04 to 2026-10-09).
- Migration `20261025_004_truncate_broker_summary_freq.sql` (sha256 `366661d0…`, in `APPLIED.sha256`): DRYRUN job
  `3b6f4916`, APPLY job `aaec0df4`.
  - `sync_broker_summary_freq` refuses a range in which a Broker Summary date has no Freq row. Before, it set
    `buy_freq`/`sell_freq` to NULL for every key without a Freq row, so a call after the truncate would have erased
    the copied frequency. DRYRUN: refused 2026-08-31 and 2026-09-01; 2026-09-01 already exists in
    `IDX_Broker_Summary` (re-download in progress).
  - `TRUNCATE` of the parent; table comment updated.
- Read back (APPLY job): Freq 0 rows, 12 partitions, 0.4 MB; `IDX_Broker_Summary` 2026-08-31 keeps 25,342 of 27,059
  rows with frequency (unchanged); database 53.82 GB → 43.93 GB.
- Refresh path from now on: load Freq for the new dates, then `sync_broker_summary_freq(from, to)` →
  `refresh_feature_05` → `refresh_feature_06`.

## 2026-10-25 — Feature 01-06 INDEX tables exposed to the AI (EXEC-INDEX-1 C)

- User 2026-10-25: "saya ada tambahkan feature 1-6 _INDEX... buat visible ke AI juga ya"; joins "Sesama INDEX + ke
  saham per tanggal (Recommended)"; description_id "Dari Feature_Vocabulary (Recommended)". The INDEX tables come from
  branch `codex/ihsg-f356-one-date` (migrations `20261024_010`…`20261025_003`), merged into `main` first (`f67769a`).
- Migration `20261025_005_onboard_index_features.sql` (sha256 `1dd6c4aa…`) and Tool_Catalog round AD
  `20261025_006_round_ad_tool_catalog.sql` (sha256 `f12e1d2e…`), in `APPLIED.sha256`. DRYRUN jobs `db778889`,
  `7f348403`; APPLY job `8af07acc`.
  - Grants to `market_ai_sql_reader` and `market_ai_preview_owner`; the Governor login reads all six (probe).
  - `AI_table_catalog`: 6 rows, subject MARKET / INDEX / IDX_INDEX, freshness one day, coverage on.
  - `AI_column_catalog`: 255 rows, 245 visible.
    - Hidden: F04 `calculation_version`, `calculated_at` and the six Pine state columns; F05/F06 `calculated_at`.
    - Rules: structure from the stock counterpart's reviewed rows; description and unit (`index points` for close)
      from the INDEX Feature_Catalog.
    - `description_id`: 198 from Feature_Vocabulary as REVIEWED; F04 NULL (not in the vocabulary).
  - `AI_catalog_relationships`: 20 in all.
    - 5 INDEX↔INDEX from Feature_Relationship_Catalog (EXACT_DATE).
    - 15 reference joins copied from the stock counterparts (IDX_Stock_Universe, IDX_Broker_Profile CURRENT_STATE and
      their histories EFFECTIVE_DATED).
    - The stock↔IHSG join on the date alone is not registered: the join contract needs an entity key (ERRORS M216).
  - `AI_calculation_catalog`: 255, with the counterparts' formula references (F04 19, F06 29).
  - Preview: `ai_preview_table_rows` serves eighteen objects.
  - `preview_table_rows` v4 in Tool_Catalog (inactive like every orc row).
- Read back (APPLY job): reader counts F01 2,125 / F06 7,128, newest F01 date 2026-10-23; preview of F04 INDEX 49
  columns without state columns.
- Coverage (`coverage_job.py`, deployed `b12ccdef`, run once by job L2): INDEX tables expect IHSG from their raw
  sources (MANUAL_REFRESH_REQUIRED). Stock Feature 01/04 expectations leave the universe index codes out (before,
  Feature 01 expected IHSG although the stock table holds no IHSG row).
- Index acceptance and Governor level: `DATABASE_INDEX_ACCEPTANCE.md` 2026-10-25, all PASS; no index added.
- L2 (job, orc tools as `market_ai_orc`): "return IHSG", "net beli asing IHSG" and "RSI IHSG" find the INDEX tables;
  COLUMNS show units and summaries; COVERAGE shows the range; preview hides the hidden columns.
- Open: the broker INDEX tables end 2026-08-31 while `IDX_Broker_Summary` already holds dates to 2026-10-21 (re-download
  in progress); their refresh is manual (PLAN.md INDEX daily routing). L3 (paid) not run yet.

## 2026-10-25 — `IDX_Broker_Summary_Freq` and `IDX_Net_Foreign_Summary` dropped (EXEC-INDEX-1 D)

- User 2026-10-25 (screenshot of both partition families and `IDX_Broker_Profile_History`): "apakah tesis saya
  screenshot ini dipakai atau tidak. Jika tidak dipakai, dihapus saja."
- Read-only check (job, `run_job.sh`; repository and every remote branch searched):
  - `IDX_Broker_Profile_History` is used and is kept: AI_table_catalog, the Governor login, 5 relationships, the
    point-in-time functions and a status trigger.
  - `IDX_Broker_Summary_Freq`: empty since `20261025_004`; only `sync_broker_summary_freq` and the one-off F05/F06 job
    read it. The re-downloaded `IDX_Broker_Summary` dates 2026-09-01 to 2026-10-23 carry `buy_freq`/`sell_freq` on
    100 % of rows, so the loader writes the frequency itself.
  - `IDX_Net_Foreign_Summary`: 2,713,314 rows (2016-01-04 to 2026-10-09). No view, FK, function, AI catalog row, AI
    grant (only `postgres` and `pgweb_reader`) or code reads it.
- Migration `20261025_007_drop_broker_summary_freq_and_net_foreign.sql` (sha256 `d582177b…`, in `APPLIED.sha256`):
  DRYRUN twice (the first found `related_functions` written `sync_broker_summary_freq(date,date)` without a space;
  cleanup by pattern), then APPLY.
  - Drops both partitioned tables with their 24 partitions and the function `sync_broker_summary_freq`.
  - Table_Catalog `related_functions` cleaned.
  - Column_Catalog and AI_column_catalog meanings of `IDX_Broker_Summary.buy_freq`/`sell_freq` and the column
    comments now say the frequency comes with the load.
- Read back: no object left, no function, `IDX_Broker_Summary` frequency kept (49,053 rows on 2026-08-31 and
  2026-10-23); database 43.94 → 43.40 GB.
- Left as they are:
  - 26 `Database_Table_Status` rows that name the dropped tables (that table's refresh waits for approval);
  - the enum types of the dropped columns;
  - the lineage text of `Feature_Catalog` F05 `buy_freq`/`sell_freq` (historical source).
- `apps/feature-05-06-job/job.py`: the retired task `phase1_backfill` was removed.

## 2026-10-25 — Feature refresh from the re-downloaded Broker Summary (EXEC-REFRESH-1025, EXEC-INCR-1025)

- Source: `IDX_Broker_Summary` 2026-09-01 to 2026-10-23 (39 dates, `buy_freq`/`sell_freq` on every row), re-downloaded
  by the user's loader. That loader writes no `stockbit_broker_summary_load_log` row (the log stops at 2026-08-31).
- R1, Feature 05 and 06 (job `70c406e6-79e2-4fdd-9fae-f075ff07528f`, log kept in the session scratchpad):
  - `refresh_feature_05('2026-09-01', '2026-10-24')`: 968,042 rows, equal to the source rows (0 differing), 73.8 s;
    a second pass found 0 differing and skipped.
  - `refresh_feature_06(ticker, '2026-09-01')` for the 912 tickers with new F05 rows: 38,163 rows; reconcile against
    the Σ F05 groups 38,163 = 38,163, 0 differing.
  - Incremental equals full (rolled back): BBCA, BBRI, MIKA, GOTO, TLKM, ANTM, BUMI, 0 differences each.
- INDEX (IHSG) Feature 01-06 (`scripts/backfill_index_features.py` `prepare` + `apply_chunks`, without
  `archive_and_migrate`, driver job in the scratchpad):
  - validations passed: F02 77,425 rows, F03 144,900, F06 601,335, sample 11,326;
  - every year 2016-2025 wrote 0 rows (the rewrite equals the stored history); the rerun modified 0 and every
    payload hash matched;
  - 2026 wrote exactly the new rows: F02 and F05 7,802, F03 and F06 117, F01 and F04 0 (no price row changed);
  - the broker-based INDEX tables (F02, F03, F05, F06) now reach 2026-10-23.
- Migration `20261025_008_refresh_feature_02_incremental.sql` (sha256 `832c9661…`, in `APPLIED.sha256`): new
  `public.refresh_feature_02(p_ticker text, p_from date DEFAULT NULL) RETURNS bigint`.
  - The SQL is the one of `scripts/backfill_feature_02_v2.py` `INSERT_TICKER`; the daily rows are read from
    Feature 05 (`buy_value - sell_value` as net value) with the 311 earlier sessions the longest window needs
    (60-session window plus 252 sessions for the z-score and percentile), and only rows on or after `p_from` are
    deleted and written. An advisory lock per ticker guards concurrent runs.
  - Before APPLY, 10 cases in a rolled-back transaction equalled the stored full calculation with 0 differences
    (BBCA from 2026-08-03 and from 2024-01-02, BBRI, GOTO twice, TLKM from 2020, a thin ticker, a warrant, PSAT
    incremental and full).
  - Table_Catalog `related_functions` of `Feature_02_Broker_Rolling` names it.
- I1, Feature 02 and 03 from 2026-09-01 (orc-test-runner job, scratchpad log `f02/run.log`, 2,906 s):
  - `refresh_feature_02(ticker, '2026-09-01')` for the 912 tickers with new F05 rows: 968,042 rows, equal to the
    F05 source rows for the range; no ticker took over 60 s.
  - `refresh_feature_03_stock_broker_daily(date, NULL)` for the 39 new dates: 38,163 rows, equal to the F02
    `(date, ticker, market_board)` groups.
  - The new rows equal a longer rewrite from 2026-06-01 (rolled back) for BBCA 3,864, BBRI 3,620, GOTO 2,883,
    PSAT 470 and TLKM 3,395 new rows: 0 differences each.
  - Read back: F02 and F03 newest date 2026-10-23; database 44.07 GB.

## 2026-10-25 — Relationships on the date only; stock-to-INDEX relationships (EXEC-M216)

- User 2026-10-25: "Oke, kita go dengan eksekusi B." (ERRORS M216).
- Migration `20261025_009_round_ae_tool_catalog.sql` (sha256 `64468b75…`): Tool_Catalog submit_data_need_spec v16,
  check_data_feasibility v8, check_research_feasibility v8 (inactive like every orc row; key lists may be empty).
- Migration `20261025_010_date_only_relationships.sql` (sha256 `28f1e936…`):
  - six relationships from each exposed stock Feature object to its `_INDEX` counterpart, in AI_catalog_relationships
    (ids 250-255) and Feature_Relationship_Catalog;
  - keys derived from the shared primary key columns that hold a common stored value (DATABASE_CATALOG.md);
  - new CHECK `AI_catalog_relationships_date_only_check`.
- DRYRUN job `c99b3ff3` (rolled back), APPLY job `58657e12`; read back: six rows each, keys as derived, CHECK
  validated, Tool_Catalog versions present.
- End-to-end check job `e7f24086` (sandbox validator + Governor extractor in process as `market_ai_sql_reader`,
  `verification/m216_date_only_join/`):
  - IHSG request without a ticker condition refused (`ONE_SIDE_NOT_UNIQUE`);
  - BBCA and BBRI on the 48 days IHSG fell more than 1 % in 2026: 96 rows, equal to an independent SQL query;
  - BBCA Regular on days the market's Regular foreign net was negative: 149 rows = 149.

## 2026-10-25 — Universe indices kept out of the stock Feature tables (EXEC-M219)

- User 2026-10-25: "Fix M219 ... seharusnya di feature 1 tidak ada IHSG karena IHSG sudah punya table sendiri".
- Migration `20261025_011_exclude_index_from_stock_features.sql` (sha256 `1baef9b9…`):
  - new `is_universe_index(text)` and `validate_stock_feature_identity()`;
  - `enqueue_feature_01_price_row` and `enqueue_feature04_group` replaced by their live bodies (md5 checked) plus an
    index skip;
  - trigger `stock_feature_index_guard` on `Feature_01_Stock_Daily` and `Feature_04_Technical_Indicator`;
  - deleted: 1 IHSG row of `Feature_01_Stock_Daily` (2026-10-23), the IHSG `Feature_Status` row, the FAILED IHSG
    Feature 04 queue row and its 51 column-status rows. The 2,125 DONE Feature 01 queue rows stay (referenced by
    `Feature_Calculation_Log`).
- DRYRUN `831eb843`, `c6800486`; APPLY `6c467349`; read back as in ERRORS M219.

## 2026-10-25 — Feature_Vocabulary corrections at their owner, Feature_Catalog (EXEC.md "Feature_Vocabulary: koreksi laporan verifikasi")

- User 2026-10-25: "Cari solusi juga untuk ini. Kalau straightforward, langsung edit. Inspect code base dulu dan
  dependensi. Seharusnya fitur 5 referke table IDX broker summary."
- Migration `20261025_012_feature_vocabulary_corrections.sql` (sha256 `fdceeeaa…`), 63 Feature_Catalog corrections
  (old text checked first) and their catalog copies, found by key and old text:
  - `null_rule` 43 (F02/F05/F06 stock and INDEX): Column_Catalog.null_rule 59 rows (table and `_Stock` view),
    AI_calculation_catalog.missing_data_policy 43;
  - `unit` 16 (F06 percentile columns, `percent` → `Percentile 0-100`): AI_column_catalog.unit 16, Column_Catalog.unit 24,
    AI_calculation_catalog.output_definition.unit 16;
  - `minimum_history` 2 (F02 / F02_INDEX `investor_type` → `1 source row`): AI_calculation_catalog.parameters 2;
  - `calculation` 2 (F05 `buy_freq`/`sell_freq` → `IDX_Broker_Summary.<col> (stored with each Broker Summary row)`):
    AI_calculation_catalog.definition 2, AI_column_catalog and Column_Catalog source_column_or_expression 2 each;
  - Feature 05 `refresh_trigger` (15 rows) and Table_Catalog.update_rule (F05 and its `_Stock` view) no longer name
    the dropped `sync_broker_summary_freq`.
- Preflight on the live code: `refresh_feature_06` sums known frequencies as the new texts say; `IDX_Broker_Summary_Freq`
  is absent.
- Feature_Vocabulary re-synced in the same transaction from the rebuilt `database/feature_vocabulary_seed.json`
  (`scripts/build_feature_vocabulary_seed.py`: unit label `Persentil 0–100`; stock F06 frequency reading): 67 of 391
  entries changed, rerun 0, payload equal to the seed, no entry with the old Freq formula left.
- Jobs: export (read-only), copy scans `5c3b27ff`, `55d76e73` (read-only), DRYRUN `f5eb55f2` (rolled back), APPLY
  `c1f2bde9` (committed). Evidence: `verification/feature_vocabulary_20261025/`.
- Part A: metadata only, no market data; no gap.

## 2026-10-25 — Database_Table_Status refresh and DATABASE_SCHEMA.md regenerated

- User 2026-10-25: "Coba jalankan ulang audit M221 sekarang dan database table status."
- `scripts/sync_database_schema.py` now takes each table's category, update rule and latest data date from
  Table_Catalog (owner; latest date read only through an index that starts with its `observation_date_column`); the
  rule list in the script is the fallback for tables the catalog does not register (ERRORS M222).
- DRYRUN `9c0a7d8b` (rolled back), APPLY `88a5a7a2` (committed): 95 → 79 rows; 26 rows of dropped tables
  removed (`IDX_Broker_Summary_Freq`, `IDX_Net_Foreign_Summary` and their 24 partitions); 10 tables added (six `_INDEX`,
  F05, F06, Feature_Vocabulary, `stockbit_full_broker_import_status`); 74 rows changed. Latest data date now 2026-10-23
  for IDX_Broker_Summary, F01-F06 and the `_INDEX` tables (was 2026-08-31 / 2026-10-20). No trigger created.
- `DATABASE_SCHEMA.md` regenerated from live by the same job. Two hand-written notes it held are kept here:

Applied and read back at18:43 WIB. Migration `20261013_011_verify_fixed_income_sessions.sql` adds required text columns `provider_timezone_name` (verified TradingView timezone) and `provider_session` (daily session anchor) to `Fixed_Income_Market_Schedule`. Both ID and US use NEXT_BUSINESS_DAY source mapping under the reviewed policy. The changed physical table section above has been refreshed from live readback.

Dedicated index schema preparation (2026-10-24): forward migration
20261024_010_create_index_feature_tables.sql defines six Feature01–06 _INDEX outputs with existing
grains/analytical columns; Feature04 asset_type is constrained to index. Feature05/06 each add five
nonnegative frequency coverage counts (source, known buy/sell, missing buy/sell). An index-universe
identity trigger guards every target. Private migration_archive.index_feature_rows retains lossless
legacy row snapshots for cleanup recovery. Apply status is recorded in DATABASE_CHANGELOG.md.

## 2026-10-25 — Broker Feature freshness, AI visibility and consistency check (read-only)

- User 2026-10-25: "apakah feature 1 sampai 6 ... sudah terupdate ... AI sudah mendapatkan visibility ... konsisten dengan
  data di [IDX Broker Summary]?"
- Job `eb43c1ec` (read-only, `verification/broker_consistency_20261025/confirm_job.py`): newest date 2026-10-23 for
  F01–F06, their `_INDEX` tables, `IDX_Broker_Summary` and `Price_Stock_Indonesia_IDX`; 12 objects active in
  AI_table_catalog and readable by `market_ai_sql_reader` (F05/F06 through `_Stock` views); per-date totals over
  2,599 dates (2016-01-04…2026-10-23): IDX_Broker_Summary = F05, F05 = F02, F02 = F03, F05 = F06, 0 dates differing.
- `AI_data_coverage` holds a newest date for `IDX_Broker_Summary` and prices (2026-10-23) but none for the Feature tables
  (its update rule: Feature tables are not scanned).

## 2026-10-25 — Stockbit corporate action, insider and idx_event_annotation created and loaded (EXEC-EVENT-ANNOTATION)

- User 2026-10-25: "Naikan 3 table corp, insider dan kombinasinya ke postgres. Prioritaskan ini".
- Migration `20261025_013_create_stockbit_event_annotation.sql` (written as `20261025_011` on branch
  `claude/keen-keller-cq1d96`, renumbered because `20261025_011` was already applied; sha256 `b5b39fd0…`): DRYRUN
  (rolled back), APPLY `10fbc797`, read back: three tables, `refresh_idx_event_annotation()`, Table_Catalog 3 rows,
  Column_Catalog 22 + 28 + 26 rows. Read grant to pgweb only; not exposed to the AI.
- Load `apps/stockbit-event-annotation/job.py` with the user's Stockbit token on orc-test-runner: DRYRUN `12ff43fd`
  (run `sbev-20261025T163633Z-9246d5`, rolled back), APPLY `88886559` (run `sbev-20261025T165136Z-347ecb`, 786 s,
  committed): corporate actions 19,259 (from 20,629 raw rows, 9 types, 2003-01-10…2026-12-18, 1,004 tickers); insider
  103,788 distinct movements (104,738 listed; IDX 22,349, KSEI 81,439; 964 tickers, 2017-10-12…2026-10-23); percent flag
  OK 86,119, ROUNDING 13,735, NOT_CHECKABLE 3,207, INCONSISTENT 707, INVALID_SENTINEL 20; idx_event_annotation 123,047.
- Independent read-back `5e566a73` (`verification/event_annotation_20261025/readback_job.py`): counts as above, all rows
  active, one load run, annotation rows = active source rows; sizes 18 MB, 141 MB, 158 MB.
- Part A: new source (Stockbit corporate action and insider endpoints), keys, units and null rules documented in
  Column_Catalog by the migration (PLAN.md EVENT-ANNOTATION decisions).

## 2026-10-25 — EXEC-GO-1025: stockbit-updater tables, idx_event_annotation onboarded, window basis, Stockbit catalog rows

User 2026-10-25: "Okay, yang menunggu GO silahkan di jalankan. Plus, go for this as well Service stockbit-updater dan
onboarding hanya table idx_event_annotation." Every migration below ran DRYRUN (rolled back) then APPLY by one-off jobs
on `orc-test-runner` (`scripts/onboarding/migration_job.py`, `DATABASE_URL` set for the run and removed, VAR_REMOVED);
sha256 in `database/migrations/APPLIED.sha256`.

- `20261025_014_monitoring_stockbit_update.sql` (APPLY `00ca2472`, sha `efdc4f54…`): table
  `Monitoring_Stockbit_Update` (one row per stockbit-updater round: mode, status, token expiry, broker dates and rows,
  Feature/INDEX/event results, error); Table_Catalog and Column_Catalog rows for it (15 columns) and for
  `stockbit_full_broker_import_status` (10 columns).
- `20261025_015_onboard_idx_event_annotation.sql` (DRYRUN `addf6968`, APPLY `226fc268`, sha `2e8bd2e1…`): SELECT for
  `market_ai_sql_reader` (and `pgweb_reader`) on `idx_event_annotation` only; `AI_table_catalog` row (TRANSACTIONAL,
  `annotation_date`, `ticker`, freshness 7 days, ACTIVITY_ONLY); 26 `AI_column_catalog` rows, 22 visible (payload,
  endpoint, fetch time and ingestion time hidden), Indonesian meanings DRAFT; Table_Catalog update rule. Read back in the
  same job: the reader reads 123,047 rows, is denied on `stockbit_insider_transaction`, and sees BBCA insider rows.
- `20261025_016_calculation_window_basis.sql` (DRYRUN `fe48c32d`, APPLY `7f50a7aa`, sha `93a380f5…`):
  `AI_calculation_catalog.parameters.window_basis = ENTITY_SESSIONS` and `window_length` on 272 active calculations
  (F01 20, F02 25, F04 41, F06 50, each with its INDEX twin), derived from the first number of `lookback_window` (≥ 2).
  Read back: one-observation lookbacks (`1 session`, `1 source date`, …) carry no window; COLUMNS join returns
  `foreign_net_20d` 20 / ENTITY_SESSIONS and nothing for `foreign_net_1d` and `foreign_cumulative_net`.
- `20261025_017_catalog_stockbit_backfill_tables.sql` (DRYRUN `5e67671c`, APPLY `5db91e4b`, sha `d5bf5543…`):
  Table_Catalog (System, PARTIAL) and Column_Catalog for `idx_stockbit_backfill_status` (15 columns, 5 NEEDS_REVIEW
  with NULL meaning: the writer is outside Git) and `idx_stockbit_value_corrections` (9 columns). Read back: only
  `Column_Catalog`, `Database_Table_Status` and `Table_Catalog` remain without a Table_Catalog row (ERRORS M222).
- Data, stockbit-updater rounds: VERIFY `70aa6c1b` (deployment `bb00eae3`): 2026-10-23 fetched 23,711 rows = stored
  23,711, 0 different, 0 missing, 0 new. APPLY `a02b83df` (deployment `b90418c7`, 17:56–18:14 UTC): no Broker Summary
  date to load (910 symbols), no changed Feature date (253 s), INDEX skipped, event reload run
  `sbev-20261025T180019Z-05e702` committed (corporate actions 19,259, insider 103,788, annotation 123,047; 0 removed),
  Database_Table_Status refreshed; SUCCESS.
- Coverage: one `coverage_job.py --mode full` run (job `344bc29f`): `idx_event_annotation` 1,020 entities, range
  2003-01-10…2026-12-18, VERIFIED/HEALTHY (the future end date is ERRORS M224).
- Read-only checks: `187fa567` (the two backfill tables), `7fc383ea` (lookback windows), `e74f4670` (onboarding read),
  `f89c9b11` (index acceptance, `DATABASE_INDEX_ACCEPTANCE.md`), `36fd8b6c` (L2), `d10ba8ea` (Governor), `d0eab471`,
  `39363dfd`, `4b0b2ff4`, `8b13c7c2` (live answers against SQL).
- Not changed: the two Stockbit source tables stay hidden from the AI; no Feature definition changed, so
  `scripts/audit_feature_catalog_semantics.py` was not required.
- Rollback (forward migrations): `is_active = false` on the `idx_event_annotation` AI_table_catalog row and REVOKE;
  remove the two `parameters` keys; the catalog rows are documentation only.

## 2026-10-25 — Terminal schema and logins (EXEC-TERMINAL-API)

User 2026-10-25: "Ok" on `verification/terminal_api/DESIGN.md` section 5 (steps 1-6). Operational schema like
`edge_bff`, not a public data table, so no Table/Column_Catalog row (same as `edge_bff`).

- **`20261025_100_create_terminal_schema.sql`** (renamed from `20261025_001_create_terminal_schema.sql` on 2026-10-26 when merging `main`, which uses `20261025_001` for another migration; content and sha256 unchanged) (sha256 `1843a24fcb0fb05e1ecfca0c1ca865ab7e99440d64a8d17187b8368bafbf32cc`):
  schema `terminal` with `subscriber`, `session`, `access_log`, `sign_in_attempt`, `quota` (10 named limits),
  `quota_override`, `admin_log`; NOLOGIN groups `terminal_runtime` (read/write on `terminal`) and
  `terminal_market_reader` (SELECT on `Price_Stock_Indonesia_IDX`, `Feature_05_Foreign_Domestic_Broker_Detail`,
  `IDX_Broker_Profile`, `IDX_Stock_Universe`). No market table or existing grant changed.
  Applied by the DRYRUN job `345802f7` itself, without a rehearsal: the job found the commented rollback example's
  `-- COMMIT;` (ERRORS M230; job fixed). Read-back (job `migration_readback`, admin, read-only): 7 tables, `quota` 10
  rows, all other tables 0 rows, 2 roles NOLOGIN non-superuser, grants exactly as written. Logs:
  `verification/terminal_api/jobs/`.
- **Logins** (`scripts/provision_terminal_logins.py`, job on orc-test-runner; passwords only as Railway variables of
  terminal-api / terminal-publisher, passed to the job as references and removed afterwards):
  `terminal_api_login` (member of both groups; statement_timeout 10s; reaches exactly 11 relations) and
  `terminal_publisher_login` (market reader only; read-only transactions; statement_timeout 120s; reaches exactly 4).
- Rollback: a forward migration with the commented block at the end of `20261025_100`.


## 2026-10-25 — Terminal: event annotations readable by the publisher; 46 terminal indicator formulas (EXEC-TERMINAL-API T6, T2)

User 2026-10-25: "Boleh saya kerjakan idx_event_annotation ke rak … boleh, masukan EXEC", "B. AI_formula_reference
--> ini OK masukan exec", then "untuk semua exec, silahkan dieksekusi. It's a go." Both migrations rehearsed (DRYRUN)
then applied with `scripts/onboarding/migration_job.py` on orc-test-runner; hashes in `APPLIED.sha256`; logs in
`verification/terminal_api/jobs/migration10{1,2}_{dryrun,apply}.log`.

- **`20261025_101_terminal_reader_event_annotation.sql`** (sha256 `9594a013…`): `GRANT SELECT ON
  public.idx_event_annotation TO terminal_market_reader`, with a preflight. Read-back: the reader reads 195 tickers'
  events, still cannot read `Feature_06_Foreign_Domestic` (expected refusal). `scripts/provision_terminal_logins.py`
  now expects 5 market relations. No catalog change (grant only).
- **`20261025_102_terminal_indicator_formulas.sql`** (sha256 `315ef242…`, DRYRUN job `729dbf75`, APPLY job
  `51aa6844`): 46 new `AI_formula_reference` rows `CALC_201`–`CALC_246`, one per terminal indicator without a
  Feature 04 column, generated from the single spec `scripts/terminal_indicator_spec.py` (also the source of
  `verification/terminal_api/INDICATOR_SPEC.md`). Each row states the terminal convention, the TA-Lib function it
  equals or must not be replaced with (CMO: Chande plain sums, not `talib.CMO`; Stochastic RSI: smoothed K; PPO/PVO:
  `matype=1`), and the related existing CALC row. `CALC_001`–`CALC_200` unchanged. Read-back (APPLY probes and pgweb):
  246 rows, 46 in `CALC_201..246`, none with an empty formula or description, `market_ai_catalog_reader` reads them.
  Known differences recorded in the rows: RVOL includes the current bar (user 2026-10-25) while `CALC_062` excludes it;
  Historical Volatility uses the population stdev (terminal engine) while `CALC_044` uses the sample form.
  Rollback: `DELETE FROM public."AI_formula_reference" WHERE calculation_id BETWEEN 'CALC_201' AND 'CALC_246'`.


## 2026-10-25 — Terminal gateway account and its file quota (EXEC-TERMINAL-API T3)

User 2026-10-25: "Login ... Saya dulu untuk testing" and "It's a go". Operational rows in schema `terminal` (no
public table or catalog change):

- `terminal.subscriber` 2 `edge-owner@terminal.local` ("EDGE owner (gateway)"), through 2027-10-25, created through
  the admin API (logged in `terminal.admin_log`); its password is random and was never stored outside the hash: the
  account is reached only through the edge-bff gateway key.
- `terminal.quota_override` (2, `files_per_hour`, 600): TEMPORARY. Opening one ticker now takes about 27 files (price
  2018-2026, IHSG, broker 2021-2026, events, references), so the default 60 per hour allows about two tickers. Script
  and removal statement: `verification/terminal_api/jobs/quota_override_edge_owner.sql` (sha256 `4ee7713d…`); APPLY
  log `jobs/quota_override_apply.log`, read back (one row). The default stays 60 until the user decides
  (FUTURE_PLAN.md).

- 2026-10-26: user "Untuk batas asat ini di eliminate saja dulu" (testing phase): `terminal.quota_override` for subscriber 2
  (`edge-owner@terminal.local`) set to 1,000,000,000 for `files_per_hour`, `tickers_per_hour`, `tickers_per_day`,
  `megabytes_per_day`, `history_per_hour` (TEMPORARY; script `jobs/quota_unlimited_edge_owner.sql` sha256 `4227c1ad…`,
  log `jobs/quota_unlimited_apply.log`, 5 rows read back). Defaults for other subscribers unchanged.

## 2026-10-26 — Terminal rack: broker files from 2016, corporate-action detail (EXEC-TERMINAL-T7-T10)

No database object or row changed; the publisher reads only (`terminal_publisher` role). Source metadata of the rack:
- Broker files now start at the first stored `trade_date` of `Feature_05_Foreign_Domestic_Broker_Detail` (2016-01-04)
  instead of 5 years: 2,506 files for 2016–2020 (118.72 MB gzip), equal to SQL on the sample (RAILWAY_CHANGELOG).
- Events files format 2: corporate-action terms read from `idx_event_annotation.source_payload` (ERRORS M223: no typed
  columns yet) with three derived values from `Price_Stock_Indonesia_IDX` (close on the cum date; close of the last
  session within 10 days before a tender start). Blank or 0 source values are published as null.

## 2026-10-26 — EXEC-M223, EXEC-M224, EXEC-M225: corporate action terms, scheduled coverage rows, table category

User 2026-10-26: "Ok, inspect database dan infra. Jalankan untuk ke 3 exec tersebut + 2 testing terkait event annot dan
insider." Every migration ran DRYRUN (rolled back) then APPLY by one-off jobs on `orc-test-runner`
(`scripts/onboarding/migration_job.py`, `DATABASE_URL` set for the run and removed, VAR_REMOVED); sha256 in
`database/migrations/APPLIED.sha256`. Evidence before the change: read-only jobs `87e18813` and `7762b98e`.

- `20261026_001_event_annotation_table_category.sql` (DRYRUN `5ea6e33e`, APPLY `2c909de8`): `Table_Catalog.category`
  of `idx_event_annotation` Feature → Transactional (ERRORS M225), with the audit's own rule as a check for every
  Feature-category object.
- `20261026_002_event_annotation_terms.sql` (same jobs): 10 columns on `idx_event_annotation` (`cum_date`, `ex_date`,
  `record_date`, `pay_date`, `start_date`, `end_date`, `amount_per_share`, `currency`, `ratio_old`, `ratio_new`), new
  Reference table `idx_event_annotation_terms_map` (13 rows), `refresh_idx_event_annotation()` reads it and was run once
  (123,047 rows: 19,259 corporate actions, 103,788 insider). Read back: dividends 5,301 of 5,301 with an amount (2 are 0
  at the source); BBCA `dividend:118073` Rp 25 IDR, cum 2026-08-28, ex 2026-08-31, record 2026-09-01, pay 2026-09-16;
  every date equals its source column; insider rows unchanged (row hash `35e8d89e…` before and after); AI catalog 36
  columns, 32 visible; the AI reader reads the new columns and not the map. Source note: 5 of 708 ratio rows carry a
  Stockbit factor that disagrees with their old:new ratio (ERRORS M223); copied as given.
- `20261026_003_coverage_scheduled_rows.sql` (same jobs): `AI_data_coverage.scheduled_max_date`,
  `scheduled_row_count`, check constraint, column grants to the five readers of `actual_max_date`.
- `20261026_004_coverage_scheduled_count_definition.sql` (DRYRUN `0452683d`, APPLY `2af62a7d`): corrected the
  Column_Catalog definition of `scheduled_row_count` (counted on every run).
- Coverage run `2bede738` (new code): `idx_event_annotation` `actual_max_date` 2026-12-18 → 2026-10-26,
  `scheduled_max_date` 2026-12-18, `scheduled_row_count` 97 (= rows after 2026-10-26, 89 tickers); every other dataset
  unchanged with 0 scheduled rows.
- Validation: L2 `l2_tools` (COLUMNS with units, COVERAGE with the scheduled fields and note). L3 suite
  `ma-event-insider-l3-20261026a` (`c1e19e2f`, USD 0.05): SPMA insider sales of 2026-10-23 equal SQL (GLORIAJAYA
  GEMPITA 2 × 3,000,000, WELLY 1,987,500, Rp 160); the BBCA dividend question was routed to FACT (no warehouse data)
  and answered LIMITATION. Rerun through ANALYSIS `ma-event-insider-l3-20261026b` (`9163b0b0`, USD 0.02): Rp 25, cum
  2026-08-28, ex 2026-08-31, record 2026-09-01, pay 2026-09-16, 13 dividends since 2021-04-08, all equal SQL (job
  `62448fa9`).
- Closing job `62448fa9`: `audit_feature_catalog_semantics.py` PASS (was failing on M225); `DATABASE_SCHEMA.md` and
  `Database_Table_Status` regenerated (84 tables); `sync_database_catalog.py` still fails on the `_Stock` views (ERRORS
  M236, not caused by this change; nothing written).

## 2026-10-26 — Audit tanggal Broker Summary vs harga saham (read-only, ERRORS M238)

User 2026-10-26: "boleh lakukan pengecekan untuk tanggal 17 sampai 18 September apakah ada datanya di price stock IDX.
Kemudian boleh lakukan audit di database kita, mana tanggal-tanggal yang ada broker summary tapi tidak ada tanggal
transaksi, begitupun juga sebaliknya." Tidak ada data yang diubah.

- Audit tanggal 2026-10-26 (read-only, pgweb; tanggal unik lewat loose index scan pada primary key `IDX_Broker_Summary`
  ("Date", …) dan indeks tanggal harga): Broker Summary 2.599 tanggal (2016-01-04..2026-10-23); harga Daily final 2.126
  tanggal (2018-01-02..2026-10-26), 2.124 di antaranya punya baris saham. Dalam rentang yang tumpang tindih
  (2018-01-02..2026-10-23): ada broker tanpa harga saham hanya 2026-09-17 (Kamis) dan 2026-09-18 (Jumat), masing-masing
  0 saham dan 1 baris IHSG; ada harga tanpa broker: 0 tanggal. Di luar rentang itu: 474 tanggal broker 2016–2017
  (harga dimulai 2018) dan harga 2026-10-26 (broker hari ini belum dimuat). Tidak ada tanggal broker di akhir pekan.

## 2026-10-26 — Terminal: one audit row per `/bundle`, 90-day retention (EXEC-TERMINAL-SPEED)

User 2026-10-26: "Ok untuk saran kamu. Putaran loading 0.15 detik alright. Jalankan." (EXEC.md EXEC-TERMINAL-SPEED step 5;
`access_log` kept 90 days). Operational schema `terminal`, no catalog row (as `20261025_100`).

- **`20261026_100_terminal_access_log_bundle_row.sql`** (sha256 `4241a8c17c6b81149e4f77eab4f8089faa799fac39c7f561c6d6ab1b92952d1d`):
  `terminal.access_log` gains `file_count integer NOT NULL DEFAULT 1 CHECK (file_count >= 1)` and `object_keys text[]`;
  existing rows count one file each. DRYRUN then APPLY on orc-test-runner (`DATABASE_URL` removed, VAR_REMOVED); read
  back: both columns present, 3,166 rows (2026-10-25 08:43 .. 2026-10-26 15:45 UTC).
- **Live read-back** (job `532a81e0`, read-only, after terminal-api `1c428bb6`): `/bundle` rows carry `file_count` 5 and
  the pack keys (`v1/pack/GOTO/price.json.gz`, …); 3,271 rows; the quota query runs in 0.85 ms (seq scan, 59 buffers,
  almost every row inside the one-day window, so no index is added). Rows older than 90 days are deleted by terminal-api
  (none yet: the oldest row is from 2026-10-25).
- Logs: `verification/terminal_api/jobs/migration20261026_100_{dryrun,apply,readback}.log`.
- Bucket `terminal-display` (not PostgreSQL): 1,656 pack objects, 302 MB (publisher run `dea824dc`), contents equal to
  the yearly files for ANTM, BBCA, IHSG and GOTO.

## 2026-10-27 — EDGE backtest: job, result and trial tables (schema `edge_bff`)

User 2026-10-26: "Jalankan langsung 1-5. Saya setujui untuk step 3,4 dan 5." and 2026-10-27 (decision card): "Lanjut
di dev". Operational schema `edge_bff` (edge-bff's own, as `sessions` and `jobs`), no market data, no catalog row; not
in `DATABASE_SCHEMA.md`, which is generated from schema `public` only (decision D2 in
`apps/edge-bff/backtest/CONTRACT.md` section 12).

- **`20261026_005_edge_bff_backtest.sql`** (sha256 `96c5c366d6f451b9a757fb8f8b6878d0e6a59baac25e7c2d0a2db07e10221e1b`):
  - `edge_bff.backtest_jobs`: the request as submitted, state, progress and versions; never market data or the
    result. Indexes `backtest_jobs_claim` (partial, QUEUED/RUNNING) and `backtest_jobs_owner_created`.
  - `edge_bff.backtest_results`: gzip JSON parts of a finished result per (request_id, part), deleted after 30 days;
    index `backtest_results_created`.
  - `edge_bff.backtest_trials`: the K3 trial count, distinct variants per owner and lineage with their daily Sharpe,
    never reset.
  - Grants to `edge_bff_runtime` per table: jobs SELECT/INSERT/UPDATE, results SELECT/INSERT/DELETE, trials
    SELECT/INSERT/UPDATE. The migration's verify block checks every privilege and that PUBLIC has none.
- DRYRUN (rolled back) then APPLY (job `89375eb2`) on orc-test-runner. `DATABASE_URL` was set only for the run and then
  removed (VAR_REMOVED). Read back after APPLY:
  - the three tables are present;
  - the grants are exactly as listed;
  - `edge_bff_login` is a member of `edge_bff_runtime`;
  - the runtime role reads 0 rows from each table.
- Logs: `verification/backtest/jobs/migration20261026_005_{dryrun,apply}.log`.

## 2026-10-27 — EDGE backtest: the comment of `edge_bff.backtest_jobs.error` points to the list of codes

Second independent review of the result-store fix (ERRORS M246; user 2026-10-26 "Jalankan langsung 1-5", steps 3-5
approved, and 2026-10-27 "Lanjut di dev"). The comment `20261026_005` wrote listed the codes edge-bff sets; it went stale
when edge-bff began to set `RESULT_NOT_STORED` (and never had `WORKER_FAILED`). Only the comment changes: no data,
table, role or grant.

- **`20261027_005_edge_bff_backtest_error_comment.sql`** (sha256
  `e570e501c3743c7859e14758db965f3ff132987645d6630a1d904c1dc247910c`): the comment says what the column holds and
  points to `apps/edge-bff/backtest/CONTRACT.md` section 11, the one list of the codes and who sets each, so a new code
  needs no migration. A test derives the codes the loop writes from its source and checks each is in that list
  (`test_each_job_error_code_is_in_the_one_list_the_column_points_to`).
- DRYRUN (job `3119da7b`, rolled back) then APPLY (job `9862ff6b`) on orc-test-runner, 11:24–11:26 UTC; `DATABASE_URL`
  set only for each run and removed after (VAR_REMOVED). Read back after APPLY: the new comment; the runtime role
  reads the 27 dev jobs.
- Logs: `verification/backtest/jobs/migration20261027_005_{dryrun,apply}.log`.

## 2026-10-29 — EDGE Screener: saved screens, My metrics and the watchlist (schema `edge_bff`, EXEC-SCREENER P12 a)

User 2026-10-28 (EXEC.md EXEC-SCREENER): P12 "OK" (P12 (a): edge_bff tables for saved screens, My metrics and one
watchlist; limits 50 screens, 50 My metrics, 500 watchlist tickers), and the go "Arti gas maksudnya tetap jalankan
sesuai fsae". The dev deploy, 2026-10-29: "A" (PR to `main` after every check passes, then the runbook step by step).
Operational schema `edge_bff`, no market data, no catalog row; not in `DATABASE_SCHEMA.md` (schema `public` only), as
`20261026_005`.

- **`20261028_001_edge_bff_screener.sql`** (sha256 `58558e5a446e5dc4b078f6aa77edeab270262c2e6ed2d01e0d50f6ac7f5327dd`):
  - `edge_bff.screener_items`: one owner's saved screens and My metrics (kind, name, definition JSON with its hash and
    versions, view), unique name per owner and kind; index `screener_items_owner_kind_updated`.
  - `edge_bff.watchlist_items`: one owner's watchlist tickers (no update: add or delete).
  - Grants to `edge_bff_runtime`: screener_items SELECT/INSERT/UPDATE/DELETE, watchlist_items SELECT/INSERT/DELETE; no
    PUBLIC or other grantee. The file's preflight refuses a second run.
- DRYRUN (job `feeeaf2e`, rolled back) then APPLY (job `56a8859a`) on orc-test-runner, 10:12–10:15 UTC, through
  `verification/screener/jobs/run_migration.sh`; `DATABASE_URL` set only for each run and removed after (VAR_REMOVED
  twice; orc-test-runner read back with `MARKET_AI_ORC_API_KEY` only). `check_migration_log.py`: DRYRUN `VERDICT PASS
  41/41` (18 write probes as `edge_bff_runtime`, 11 of them refusals as stated, all rolled back; the database read 6
  tables after it), APPLY `VERDICT PASS 21/21`.
- Read back after APPLY (job, then pgweb catalogs): 8 `edge_bff` tables; the two new grant lines exactly as above and the
  six existing ones unchanged; `edge_bff_login` the only member of `edge_bff_runtime`; the 4 indexes; comments; the
  runtime role reaches 0 public relations; the new tables empty.
- `database/migrations/APPLIED.sha256` gains the file; `scripts/provision_edge_bff_login.py` and
  `apps/edge-bff/tests/conftest.py` already carry the two tables.
- Rollback: a new forward migration with the file's rollback body (drop both tables) through the same jobs, after
  edge-bff's screener is switched off; it loses every saved screen and watchlist row.
- Logs: `verification/screener/jobs/migration20261028_001_{dryrun,apply}.{log,run.txt}`.

## 2026-10-29 — Terminal: worker service accounts and their hourly counter (EXEC-MU-RUNTIME step 1, T1)

User 2026-10-28 (EXEC.md EXEC-MU-RUNTIME): "Saya preferably opsi A. Tapi karena mungkin service ini akan dipakai oleh
user bulan depan, jadi mungkin fokus sekarang adalah to get everything aligned in terms of terminal, backtest, and
screener. While at the same time, terminal, backtest, dan screener dibuat sedemikian rupa menurut opsi A." (Tahap 1b:
terminal-api T1, its own account for each worker). The dev deploy, 2026-10-29 (EXEC.md EXEC-SCREENER): "A", which
chose the option "PR ke `main` setelah semua pemeriksaan lolos: ... lalu deploy ke dev bertahap mengikuti runbook
(perubahan database, terminal-api, publisher, mesin screener, lalu edge-bff), tiap langkah diverifikasi dan bisa
di-rollback". The same entry also says "Tahap 0-1 EXEC-MU-RUNTIME ikut dalam PR dan jendela deploy yang sama". Go for
this step: the dev deploy "A" above (2026-10-29).

Schema `terminal` is operational, so the migration adds no Table/Column_Catalog row (as with `20261025_100` and
`20261026_100`). `DATABASE_SCHEMA.md` does not change, because it is generated from schema `public`.

- **`20261028_100_terminal_service_accounts.sql`** (sha256 `a4ef5379d092f28a75d1205d7cbd14b3428bae7183607d6935d6cdb044e2e2f7`):
  - `terminal.subscriber.kind`: `text NOT NULL DEFAULT 'person'`, check `subscriber_kind_check` (`person` |
    `service`). Every existing row is `person`, and so is every row the admin route adds.
  - `terminal.usage_hour (subscriber_id, hour_start, grants, files, bytes)`:
    - primary key `(subscriber_id, hour_start)`;
    - a foreign key to `subscriber`, `ON DELETE CASCADE`;
    - check `usage_hour_whole_hour`, so `hour_start` is a whole UTC hour;
    - a `>= 0` check on each counter.

    terminal-api adds each grant of a service account here in one UPSERT inside the grant's transaction
    (`apps/terminal-api/app/store.py` `meter`), and deletes rows older than 90 days.
  - Two service rows:
    - `backtest-worker@terminal.local` and `screener-worker@terminal.local`;
    - kind `service`, active, expiring 2100-01-01;
    - the all-zero scrypt verifier, which no password derives, so the account has no usable password. terminal-api
      also refuses a service account at sign-in.
  - Three ceilings in `terminal.quota`: `service_grants_per_hour` 20,000, `service_files_per_hour` 100,000 and
    `service_megabytes_per_hour` 100,000. They are TEMPORARY until Phase 0 measures the services (D-T6), and each
    service can get its own value through `terminal.quota_override`.
  - Grants: `terminal_runtime` gets SELECT, INSERT, UPDATE and DELETE on `usage_hour`; no TRUNCATE, REFERENCES or
    TRIGGER, and nothing for PUBLIC.
  - Unchanged: no market table, role, login or existing grant. No existing value.
- **Jobs.** DRYRUN (job `2885dcaf`, rolled back) then APPLY (job `c07f9793`) on orc-test-runner, 10:15–10:19 UTC,
  through `verification/screener/jobs/run_migration.sh <mode> a4ef5379d092f28a75d1205d7cbd14b3428bae7183607d6935d6cdb044e2e2f7 20261028_100_terminal_service_accounts.sql`.
  `DATABASE_URL` was set only for each run, as `${{Postgres.DATABASE_URL}}`, and removed after it (VAR_REMOVED twice).
  `check_migration_log.py` verdicts: DRYRUN `VERDICT PASS 81/81`, APPLY `VERDICT PASS 54/54`.
- **DRYRUN probes.** The body ran in one transaction with 49 probes, then ROLLBACK.
  - As `terminal_api_login`, what terminal-api runs succeeded:
    - the `/ready` statements;
    - the account lookup of both services;
    - their ceilings;
    - the meter UPSERT (first grant 1/5/1,000,000, then the ON CONFLICT addition 2/8/1,500,000, one row per service);
    - a service audit row;
    - the retention DELETE;
    - the admin INSERT, which gives `person`.
  - Refused as stated:
    - each `usage_hour` check, the primary key and the foreign key;
    - `kind` `'robot'` and NULL;
    - a person on a service address;
    - a zero ceiling and a zero override;
    - TRUNCATE by the API login;
    - `terminal_publisher_login` and `terminal_market_reader` (no USAGE on schema `terminal`).
  - A session row on a service account is not returned by the session lookup. Only `kind` refuses it: the lookup
    without `kind` (6f318ea) returns it.
- **Read back after APPLY** (the same job, admin then the roles, `BEGIN READ ONLY`):
  - 8 terminal tables, `terminal_runtime` DELETE,INSERT,SELECT,UPDATE on each, no PUBLIC or other grantee;
  - schema `terminal`: USAGE for `terminal_runtime` only. Memberships and the four terminal roles are unchanged
    (connection limits 20 and 4, no elevated attribute);
  - the `kind` column and its check;
  - the `usage_hour` columns, its 6 constraints, and its primary key as its only index;
  - both comments;
  - the two service rows as above (kind `service`, active, no usable password), every other subscriber `person`;
  - the three ceilings, the ten people's quotas kept, no override, session, audit or usage row for the services;
  - `has_table_privilege('terminal_api_login', 'terminal.usage_hour', 'INSERT')` true, and the same for SELECT,
    UPDATE and DELETE. TRUNCATE, REFERENCES and TRIGGER are false, and so is everything for PUBLIC, the publisher login
    and the market reader;
  - the file's own `$verify$` block, run again, passes;
  - this build's `/ready` statements, run as `terminal_api_login`, succeed.
- **Not rolled back by the DRYRUN: the identity sequences.** PostgreSQL sequences are not transactional, so the
  DRYRUN advanced `terminal.subscriber`'s sequence by 4 (the two service rows and two probe rows) and `access_log`'s
  by 1. The service rows' ids therefore follow a gap. Nothing reads ids for contiguity.
- **pgweb catalog read** (`pg_class`/`pg_attribute`/`pg_constraint` only; pgweb has no USAGE on schema `terminal`)
  of `usage_hour`, `kind` and `subscriber_kind_check`. The counts were 0/0/0 before (2026-10-29 09:37 UTC) and after
  the DRYRUN (10:17 UTC), and 1/1/1 after the APPLY (10:19 UTC). The `usage_hour` ACL reads
  `{postgres=arwdDxtm/postgres,terminal_runtime=arwd/postgres}`.
- **Rehearsal.** Local PostgreSQL 16, built from the repository's migrations in order, with origin/main's logins and
  dev-shaped rows (scratch `build/mu/m100/`, `build/mu/migration100_jobs.md`):
  - DRYRUN 81/81, after which the dump is identical except the two sequences;
  - APPLY 54/54;
  - a second APPLY that only advances the sequence by 2 (ON CONFLICT DO NOTHING), checked 54/54;
  - the running terminal-api `6f318ea` answers on the migrated schema (19/19, a service key 401 `proxy_key_rejected`),
    and so does this branch's (23/23).
- `database/migrations/APPLIED.sha256`: `a4ef5379d092f28a75d1205d7cbd14b3428bae7183607d6935d6cdb044e2e2f7  20261028_100_terminal_service_accounts.sql` added
  (`apps/market-ai-orc/tests/test_migrations_frozen.py`). Do not run `main`'s `scripts/provision_terminal_logins.py`
  after this migration: it refuses (13 relations). The branch's version lists `usage_hour`, but it does not need to run,
  because the migration grants what it needs and its verify block checks the grants.
- Rollback: a new forward migration made from the commented block at the end of the file. Run it only after
  terminal-api runs code that reads neither `kind` nor `usage_hour`, and after the workers stop presenting their
  service keys (EXEC-MU-RUNTIME deploy steps 5 and 3 rolled back first). It deletes the service rows, their audit rows,
  sessions and overrides by cascade, together with the counter table and the ceilings.
- Logs: `verification/screener/jobs/migration20261028_100_{dryrun,apply}.{log,run.txt}`.

## 2026-10-29 — Broker Summary completeness remark per trade date (EXEC-LOADER-M217, go EXEC-GO-1029)

- **User:** "exec217, database tidak menolak muatan yang tidak lengkap, tapi setiap muatan yang tidak lengkap harus
  di-remark"; "M217 tidak perlu AI menyebut remark"; go 2026-10-29.
- **Migrations:** `20261029_001_broker_summary_date_quality.sql` (DRYRUN job `0795a622`, APPLY job `67f3d521`, sha256
  `c84009e6…`) and `20261029_002_broker_summary_quality_checks.sql` (DRYRUN and APPLY 2026-10-29, sha256 `ceaec7a8…`).
  New table `broker_summary_date_quality` (one row per trade date), function `remark_broker_summary_date(date)`, three
  statement-level triggers on `IDX_Broker_Summary` (insert, update, delete with transition tables), Table_Catalog and 15
  Column_Catalog rows, SELECT for `pgweb_reader`. No data row of `IDX_Broker_Summary` is changed; nothing is refused.
- **Cost measured:** the per-date aggregate is an index scan of the primary key, 63 ms for 27,805 rows
  (`EXPLAIN (ANALYZE, BUFFERS)`, 2026-08-26); the trigger added 59 ms to an UPDATE statement in the DRYRUN.
- **Backfill:** `scripts/onboarding/broker_quality_backfill.py` on `orc-test-runner`, date order, one commit per date:
  2,601 dates 2016-01-04…2026-10-27 in 554 s (first run) and 593 s (after 002).
- **Correction 002:** the first run flagged 22 dates for a low stock row count; 2024-06-13, 2025-07-04 and 2025-10-16
  had the same symbol coverage and ratio of broker lots to exchange volume as their neighbours (read-only check), so the
  row count measured activity; the row check was dropped and the stock and broker floor set to 10%.
- **Result (read back):** 2,555 COMPLETE, 41 INCOMPLETE (2026-09-01…10-27, all "no non-stock symbols", ERRORS M218),
  5 UNCHECKED (2016-01-04…08); no stock-group finding in the history.
- **Catalog text 003:** `20261029_003_broker_summary_quality_catalog.sql` (APPLY 2026-10-29, sha256 `4d68d26c…`, read
  back): Table_Catalog and the `stock_rows` Column_Catalog row say row counts are recorded, not checked.
  `DATABASE_SCHEMA.md` regenerated by `sync_database_schema.py` on the runner (85 tables) and the 003 text applied.
