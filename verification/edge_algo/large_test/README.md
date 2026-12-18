# EDGE algo large test: definitions and pass criteria, written before any result is read

The user, 2026-12-17: "jalankan 4 dan 5" (5: the large test of the seven algorithms, EXEC-EDGE-ALGO-FLOW step 7, UD275,
UD309). The protocol is FUTURE_PLAN.md EDGE-ALGO-FLOW "Uji besar" (advisor 4). This file fixes every definition and
criterion before the data is read, so a result cannot reshape the test. A change after the first run is a new version of
this file with its reason, and the first run's result is kept beside it.

## Data

`public.edge_algo_day` (rule version 1; 862 common stocks; 2018-01-02 to 2026-12-15; written 2026-12-16 and after the
fixes of check round `agents_20261217-edgealgo-r1`), its adjusted return `ret` (corporate actions taken out; NULL on an
uncertain basis), and IHSG's final daily closes (`Price_Stock_Indonesia_IDX`, ticker IHSG). Read-only, in bounded parts;
the rows stay in the session's scratch folder (no market data in Git); only the aggregates below are committed.

## Phase 1 (this version): the marks against falls without them, with date placebos

- **Events.** A3 `gap_mark`, A4 `break_mark`, A5 `switch_mark`, A6 `under_mark`, A7 `valley_mark`: a marked session t of a
  stock. Per stock and algorithm, events closer than the horizon to the previous kept one are dropped (no overlap).
- **Entry and outcome.** Entry at the close of the stock's next session t+1 (the mark is known at t's close). Outcome:
  the stock's compounded adjusted return from t+1 to its session t+1+h, minus IHSG's return between the same two dates.
  An event whose window holds a NULL return, or a return beyond ±35 % (the widest daily band of IDX: a wrong close or wrong
  corporate-action terms, check round agents_20261217-edgealgo-r1 A-01/A-02; migration 20261216_100 leaves them out), is
  left out. (Added before the first run.) Horizons h = 5, 10, 20 sessions; **h = 10 is primary**.
- **Comparison (falls alone).** The control is every session of the same stock in a fall without that mark: `price_z10`
  ≤ −1 (the 10-session move at least one SD down). Effect = mean event outcome − mean control outcome, both in
  percentage points.
- **Uncertainty.** A 95% interval by resampling whole calendar months (1,000 draws), as the protocol's "CI per bulan".
- **Placebo (dates).** 200 draws: per stock, as many sessions as it has events, drawn at random from its fall sessions;
  p = the share of draws whose mean outcome is at least the events' mean (one-sided: the marks are read as "buy").
- **Robustness.** The effect in each half of the period (split at 2022-07-01), and per stock (the share of stocks with at
  least 3 events whose mean outcome is above their control's).
- **Hold-out.** The study shaped the rule on "20 liquid stocks, 2022-01 to 2026-12-11" (FUTURE_PLAN EDGE-ALGO-FLOW) whose
  names were not recorded, plus BBRI, BUMI, ANTM, ADRO and JECX (the mockup and the local extracts). So the shaped set is
  derived: the 30 stocks with the largest traded value in `edge_algo_day` from 2022-01-01 to 2026-12-11 (a superset of any
  20 liquid ones) and those five. They are reported apart; the verdict reads the other stocks.
- **Several tests.** Holm correction over the five algorithms at the primary horizon (family-wise 5%).
- **Pass (all of them, primary horizon, hold-out stocks):** Holm-adjusted placebo p < 0.05; the month-resampled 95%
  interval of the effect above 0; the effect above 0 in both halves; at least 20 events. A pass is "a candidate", not a
  signal: the member placebo (phase 2) is still to come.
- **A1/A2 (lines, not events).** Out of sample: for each pick, the correlation, over the sessions it is in force, of the
  followers' (absorbers') net value per traded value with the return, against the same for the stock's whole Foreign
  side (`Feature_06_Foreign_Domestic`). Reported as the median difference and the share of picks where the followers
  correlate more; no pass threshold (the user judges the likeness on the chart).

## Phase 2 (not built): member placebos

The protocol's placebo is 200 sets of random members of similar activity, run through the same rule. That needs the
rule to run on given members (a new code path) and reads all of Feature 05 per draw: a large job, its own question to the
user before it is built.

## Outputs

`results_v1.json` (the aggregates per algorithm and horizon) and `REPORT_v1.md` (plain Indonesian for the user), written
by `large_test.py` in this folder.
