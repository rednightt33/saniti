# Algo pick research (brainstorm, FL57 Group Activity Bubbles)

The user 2026-12-13: per ticker, find the broker group and the technical conditions whose buying is followed by a rise
("coba ANTM, INDY BULL", "Pakai container kamu"). A research run, not a feature: nothing is deployed and nothing writes.

- Data: `../../backtest/lookahead/export.sh` (pgweb, read-only role, SELECT only): daily prices 2018-01-02..2026-12-11,
  `IDX_Broker_Summary` 2016-01-04..2026-11-09 (regular board, Rupiah), IHSG. About 480 thousand broker rows: not a large
  update.
- `research.py DATA_DIR TICKER...` (pandas, scikit-learn, xgboost, catboost, lightgbm): label = triple barrier from t+1's
  open (+-1 sigma x sqrt(20), 20 sessions); "bandar" group = the brokers whose daily nets move with the top accumulator
  of the 250 sessions before (no price used), found again every 21 sessions; yearly walk-forward 2021-2026, purged with a
  20-session embargo, fixed hyperparameters; signal = a probability in the top 20% of the training predictions;
  `p_hit` = chance test that shifts the signal series round the test period (keeps its clustering), 2,000 shifts.
- `results_2026-12-13.txt`: the run. Summary in the conversation of 2026-12-13.
- `indy_technical.py DATA_DIR`: what the technical-only XGBoost read on INDY (ADX about 12, price near EMA50, IHSG above
  its EMA50); kept for a test on other stocks (FUTURE_PLAN.md ALGO-PICK-TECH).
- `mm_detect.py DATA_DIR OUT_DIR TICKER...`: market maker detection prototype, layers 1-3 (seat = broker x investor
  type; SVN groups, correlation and NMF comparisons, cycle measures, stability, planted-group test, insider brokers of
  `idx_event_annotation` as a reference only). `mm_chart.py`: `charts/*_groups.png`. Run: `results_mm_2026-12-13.txt`.
  Open: BULL's seat II-D bought about 877 million lots net on the regular board in 2021-2022 with no visible sale on any
  board (its sellers AN, CP, FS, HD, XA); whether the shares left through off-exchange transfers is not in our data.
- `mm_vocab.py DATA_DIR OUT_DIR TICKER...`: the vocabulary over 14 tickers (groups of 2021-2026, role labels, insider
  overlap) and the point-in-time phase test (groups of year Y-1 label the phases of year Y, forward 20-session return
  minus the ticker-year mean). Run: `results_vocab_2026-12-13.txt`, `vocab_2026-12-13.csv`, `phase_rows_2026-12-13.csv`;
  charts `charts/*_groups.png` (phases shaded for the largest group that is not a retail herd).
- `mm_signals.py DATA_DIR OUT_DIR TICKER...` (layer 4, rules fixed before the run): `results_signals_2026-12-13.txt`.
  A. The distribution warning does not hold against a matched control: DIST episode starts of large groups +0.6% vs the
  other days near a high of the same ticker-year (chance p 0.65). Against every day of the ticker-year DIST days show
  -4.3% (all DIST days) and -2.5% (episode starts); the earlier "-3.3%" of `mm_vocab.py` was that comparison, so being
  near a high, not the group's selling, explains it. B. No buy trigger beats taking every day (+0.94% per trade after
  0.4% cost, win 47.6%): T1 (the INDY finding, INDY left out) +0.29%, with ACC -1.43%; T2 breakout +0.23%, with ACC
  +0.51% (ACC adds p 0.042, not significant over three tests); T3 cost cross +0.64%, with ACC +0.52%.
- `alpha_swings.py` (weekly swings of the Terminal's I61 Alpha Bullish Price Structure, a port of `structureRun`) and
  `fs_swing_train.py DATA_DIR SWINGS_CSV TICKER` (training on those swings, not on every day; the user 2026-12-13):
  `results_swing_train_INDY_2026-12-13.txt`, swings `charts/INDY_alpha_swings.csv`. `fs_algo.py` and `swings.py` are
  earlier drafts (every day; a close zigzag) kept for reference.
- `fs_timing.py DATA_DIR SWINGS_DIR TICKER...` (when Broker Strength turns against the I61 swings) and the swing training
  of 14 tickers: `swing_results/` (timing, per-ticker training, the swings). Summary 2026-12-13: strength turns do not
  lead the swings (median +1 to +3 sessions, precision 33-38%, 0-4 of 14 tickers above chance); before a swing, brokers
  found in train held their sign in 72% (test p <= 0.10: 35%, chance 10%), mostly retail and mixed brokers buying into
  lows and selling into highs (a contrarian style that moves with the price into the swing); after a swing (before the
  indicator confirms) the found brokers held 42%.
- `fs_seat_greedy.py DATA_DIR SWINGS_DIR TICKER...` (the user's "B": seats picked one by one, grown greedily to at most 5;
  RAW net vs RESIDUAL net with the price reaction removed; `swing_results/seat_greedy_2026-12-13.txt`, `seat_greedy.csv`).
  RESIDUAL AFTER (buying in the 10 sessions after a swing low, selling after a swing high, before I61 confirms): test
  score above zero in 11 of 14 tickers, p <= 0.10 in 4 (INDY, BULL, BRMS, GPRA; chance 1.4), 70 of 87 test swings right,
  Fisher p 0.018 over the 14 tickers (0.07 after the four versions tried). RESIDUAL BEFORE fails (5 of 14), which
  confirms the BEFORE effect was the price reaction. A candidate, not a proof.
- `fs_daily.py DATA_DIR SWINGS_DIR SET TICKER...` (the daily watchlist and entry rules, locked before the run) and the
  untouched set B (20 tickers: PADI ARTO PYFA RAJA MLPL BBYB BUMI TOBA BRPT ESSA PSAB TINS DKFT BWPT EMTK DEWA BKSL MEDC
  MDKA HRUM): `swing_results/seat_greedy_B_2026-12-13.txt`, `daily_A_2026-12-13.txt`, `daily_B_2026-12-13.txt`.
  The swing-day pattern replicates on set B (RESIDUAL AFTER: 17 of 19 tickers above zero, 9 at p <= 0.10, 89 of 116 test
  swings right, Fisher p < 0.001). The daily ENTRY rule does not: set A -0.1% per trade (win 23%), set B +2.5% (win 23%)
  against the indicator's own confirmation entry +4.3% (set B); entries come about 35 sessions before the confirmation
  and the stop at the episode's low is hit often.
- Set C (20 more untouched tickers: GZCO BBKP TKIM ISAT TPIA HRTA SSIA INKP ERAA PTPP SCMA LPKR SMDR INCO SRTG SSMS PNLF
  ADRO MAPI SMRA), `swing_results/daily_C_2026-12-13.txt`, `seat_greedy_C_2026-12-13.txt`: the swing pattern replicates
  again (17 of 20 above zero, 90 of 122 test swings right, Fisher p 0.0006); the FILTER locked before the run fails in
  every set (CONFIRM with the group buying vs not: A -4.9% vs +6.2%, B +4.1% vs +4.8%, C -1.9% vs +2.6% per trade); the
  daily ENTRY +0.7% (C). The group's behaviour at the swings is real, but read at the swing; neither rule turns it into
  a forward signal.

Catatan dan aturan yang diturunkan dari riset ini dipindah ke `signals/` (user 2026-12-14): `signals/bspa/RULE.md`, `signals/bspa/results/`, `signals/notes/`. Skrip tetap di sini.
