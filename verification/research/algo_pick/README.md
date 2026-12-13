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
