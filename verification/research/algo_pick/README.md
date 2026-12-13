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
