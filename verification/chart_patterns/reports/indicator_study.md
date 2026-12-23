# Do the indicators tell the accepted pictures from the refused ones?

Written by `verification/chart_patterns/indicator_study.py --write` (its header says how to read auc, p, p_all, holds and gain);
answers and figures only, no stock, date or price. Suffixes: `_a` and `_e` the first and the last extreme on the far side (a
bottom's lows), `_div` their difference, `_ref` the breakout bar, `_pattern` over the whole pattern.

## Double / triple top-bottom

### Geometry the engine already judges (the check of the test)

Pictures compared: 86 accepted, 33 refused; 14 figures. Separate (p_all <= 0.05): mid_diff.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| mid_diff | 0.11 | 0.0030 | 0.049 | 3/3 | 0.132 | 0.206 |
| leg_ratio | 0.65 | 0.0212 | 0.197 | 6/6 | 0.466 | 0.375 |
| neck_diff | 0.22 | 0.0419 | 0.382 | 2/3 | 0.153 | 0.294 |
| leg_ab | 0.61 | 0.0791 | 0.584 | 5/6 | 12 | 6 |
| leg_bc_atr | 0.60 | 0.1246 | 0.755 | 4/6 | 2.64 | 2.07 |
| wait | 0.41 | 0.1478 | 0.808 | 4/6 | 20 | 25 |
| skip | 0.58 | 0.1795 | 0.866 | 2/6 | 2 | 0 |
| apart | 0.58 | 0.1975 | 0.895 | 4/6 | 24 | 17 |
| past | 0.44 | 0.2970 | 0.974 | 3/6 | 0 | 0 |
| height_atr | 0.44 | 0.3881 | 0.994 | 2/6 | 4.25 | 4.18 |
| leg_bc | 0.55 | 0.4061 | 0.996 | 4/6 | 12 | 9 |
| prior | 0.55 | 0.4170 | 0.996 | 3/6 | 1.83 | 1.9 |

### Indicators, every answered picture

Pictures compared: 86 accepted, 33 refused; 263 figures. Separate (p_all <= 0.05): none.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| aroon_ref | 0.33 | 0.0082 | 0.647 | 3/6 | 71.4 | 85.7 |
| momentum_a | 0.36 | 0.0262 | 0.937 | 5/6 | -2.49 | -1.87 |
| macd_hist_a | 0.36 | 0.0296 | 0.954 | 6/6 | -0.19 | -0.14 |
| klinger_a | 0.36 | 0.0308 | 0.958 | 5/6 | -12.9 | -8.77 |
| stoch_rsi_e | 0.36 | 0.0313 | 0.962 | 6/6 | 17.1 | 38.2 |
| nvi_pattern | 0.64 | 0.0336 | 0.971 | 5/6 | 1.76 | -0.878 |
| klinger_e | 0.36 | 0.0362 | 0.975 | 6/6 | -6.38 | -1.08 |
| adx_a | 0.37 | 0.0490 | 0.990 | 5/6 | 27.1 | 32 |
| cci_e | 0.38 | 0.0611 | 0.997 | 4/6 | -137 | -112 |
| cci_a | 0.38 | 0.0739 | 0.999 | 5/6 | -163 | -139 |
| pvi_pattern | 0.39 | 0.0763 | 0.999 | 5/6 | 7.02 | 12.2 |
| adx_div | 0.61 | 0.0834 | 1.000 | 4/6 | -4.81 | -6.68 |

### Indicators, only the pictures the current Loose limits pass

Pictures compared: 60 accepted, 5 refused; 262 figures. Separate (p_all <= 0.05): none.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| adl_div | 0.08 | 0.0010 | 0.144 | 4/4 | 0.0126 | 0.187 |
| klinger_e | 0.09 | 0.0016 | 0.216 | 4/4 | -6.38 | 27.7 |
| adl_pattern | 0.13 | 0.0077 | 0.558 | 4/4 | 0.0382 | 0.142 |
| supertrend_side_e | 0.26 | 0.0179 | 0.669 | 2/4 | -1 | 1 |
| squeeze_a | 0.22 | 0.0206 | 0.802 | 3/4 | 0 | 1 |
| stddev_a | 0.80 | 0.0326 | 0.964 | 4/4 | 4.42 | 2.1 |
| force_div | 0.20 | 0.0384 | 0.973 | 3/4 | 0.163 | 0.507 |
| cmf_e | 0.20 | 0.0387 | 0.971 | 4/4 | -0.104 | 0.0437 |
| cmf_a | 0.22 | 0.0478 | 0.988 | 4/4 | -0.185 | -0.0235 |
| mfi_div | 0.22 | 0.0499 | 0.990 | 4/4 | 5.79 | 29.1 |
| bandwidth_narrowest | 0.23 | 0.0619 | 0.995 | 4/4 | 0.352 | 0.568 |
| stoch_rsi_div | 0.24 | 0.0645 | 0.996 | 4/4 | 4.01 | 19.9 |

### Indicators, accepted against unsure (R)

Pictures compared: 48 accepted, 7 refused; 262 figures. Separate (p_all <= 0.05): none.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| alpha_kama_ref | 0.88 | 0.0010 | 0.218 | 3/3 | 2.85 | 1.67 |
| force_ref | 0.87 | 0.0013 | 0.351 | 3/3 | 0.548 | 0.223 |
| rvol_ref | 0.87 | 0.0016 | 0.344 | 3/3 | 1.64 | 0.767 |
| wma_ref | 0.86 | 0.0021 | 0.423 | 3/3 | 2.04 | 1.25 |
| ema20_ref | 0.86 | 0.0022 | 0.428 | 3/3 | 2.13 | 1.39 |
| momentum_ref | 0.84 | 0.0043 | 0.523 | 3/3 | 2.72 | 1.82 |
| rsi_ref | 0.83 | 0.0056 | 0.620 | 3/3 | 67.5 | 62.8 |
| volume_breakout | 0.82 | 0.0058 | 0.622 | 3/3 | 1.58 | 0.769 |
| kama_ref | 0.81 | 0.0094 | 0.719 | 3/3 | 1.8 | 1.22 |
| supertrend_ref | 0.81 | 0.0094 | 0.729 | 3/3 | 3.43 | 2.89 |
| vwma_e | 0.20 | 0.0124 | 0.783 | 3/3 | -1.27 | -0.647 |
| sma20_ref | 0.80 | 0.0131 | 0.797 | 3/3 | 2.31 | 1.57 |

### Each indicator as a rule

82 accepted and 5 wrong pictures pass every current Loose limit.

| indicator | refuse when | wrong refused | accepted lost | gain |
|---|---|---|---|---|
| sma50_e | above 0.246 | 2 | 0 | +2 |
| macd_line_e | above 0.0995 | 2 | 0 | +2 |
| tsi_e | above 4.75 | 2 | 0 | +2 |
| mfi_e | above 75.6 | 2 | 0 | +2 |
| klinger_e | above 19.3 | 3 | 1 | +2 |
| ema50_e | above 0.342 | 1 | 0 | +1 |
| kama_a | above 0.358 | 1 | 0 | +1 |
| kama_e | above 0.398 | 1 | 0 | +1 |
| supertrend_a | above 2.38 | 1 | 0 | +1 |
| sma_band_e | above 1.28 | 1 | 0 | +1 |
| ema20_slope_e | above 0.13 | 1 | 0 | +1 |
| ema50_slope_e | above 0.0699 | 1 | 0 | +1 |

## Falling / rising wedge

### Geometry the engine already judges (the check of the test)

Pictures compared: 47 accepted, 20 refused; 15 figures. Separate (p_all <= 0.05): below, shortest_leg.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| below | 0.77 | 0.0005 | 0.007 | 4/4 | 0 | -0.513 |
| shortest_leg | 0.76 | 0.0013 | 0.026 | 4/4 | 8 | 4.5 |
| last_leg | 0.74 | 0.0037 | 0.054 | 4/4 | 10 | 4.5 |
| length | 0.74 | 0.0045 | 0.053 | 4/4 | 71.5 | 51.5 |
| bars_min | 0.70 | 0.0185 | 0.197 | 3/4 | 35 | 20 |
| one_side | 0.32 | 0.0376 | 0.339 | 3/4 | 0.312 | 0.352 |
| last_low_short | 0.36 | 0.1066 | 0.705 | 3/4 | -0.162 | -0.0718 |
| open | 0.37 | 0.1215 | 0.746 | 3/4 | 0.51 | 0.679 |
| converge | 0.63 | 0.1215 | 0.746 | 3/4 | 0.49 | 0.321 |
| size | 0.62 | 0.1860 | 0.891 | 4/4 | 3.89 | 3.39 |
| last_leg_share | 0.76 | 0.1891 | 0.894 | 2/2 | 1.05 | 1.05 |
| drift | 0.42 | 0.3481 | 0.990 | 2/4 | 0.772 | 0.872 |

### Indicators, every answered picture

Pictures compared: 47 accepted, 20 refused; 263 figures. Separate (p_all <= 0.05): mfi_ref, chaikin_ref.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| mfi_ref | 0.83 | 0.0001 | 0.012 | 4/4 | 73.3 | 62.8 |
| chaikin_ref | 0.81 | 0.0004 | 0.033 | 4/4 | 0.907 | 0.0308 |
| atr_score_ref | 0.77 | 0.0005 | 0.114 | 3/4 | 56 | 26.5 |
| sma_band_ref | 0.77 | 0.0013 | 0.166 | 3/4 | 8.82 | 4.04 |
| macd_line_ref | 0.77 | 0.0014 | 0.167 | 4/4 | 0.3 | -0.053 |
| alpha_extract_ref | 0.77 | 0.0014 | 0.196 | 4/4 | 1.26 | 0.422 |
| roc_ref | 0.77 | 0.0016 | 0.181 | 4/4 | 9.54 | 6.58 |
| tsi_ref | 0.76 | 0.0019 | 0.215 | 4/4 | 10.2 | -1.88 |
| supertrend_side_ref | 0.66 | 0.0020 | 0.361 | 3/4 | 1 | 1 |
| trix_ref | 0.75 | 0.0024 | 0.283 | 4/4 | 0.00116 | -0.101 |
| awesome_ref | 0.75 | 0.0031 | 0.322 | 4/4 | 0.814 | -0.0159 |
| ema20_slope_ref | 0.75 | 0.0033 | 0.321 | 4/4 | 0.463 | 0.176 |

### Indicators, only the pictures the current Loose limits pass

Pictures compared: 41 accepted, 5 refused; 263 figures. Separate (p_all <= 0.05): psar_side_e.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| chaikin_ref | 0.96 | 0.0003 | 0.078 | 3/3 | 0.872 | -0.334 |
| eom_a | 0.07 | 0.0010 | 0.137 | 3/3 | -0.991 | 0.396 |
| roc_e | 0.10 | 0.0020 | 0.315 | 3/3 | -4.86 | 0 |
| roc_ref | 0.90 | 0.0027 | 0.342 | 3/3 | 9.45 | 3.1 |
| adr_a | 0.90 | 0.0028 | 0.316 | 3/3 | 3.74 | 2.1 |
| volume_roc_ref | 0.89 | 0.0040 | 0.429 | 3/3 | 190 | 120 |
| pctb_e | 0.12 | 0.0056 | 0.499 | 2/3 | 0.0719 | 0.32 |
| aroon_e | 0.14 | 0.0061 | 0.615 | 3/3 | -71.4 | -28.6 |
| sma_band_ref | 0.88 | 0.0065 | 0.548 | 3/3 | 8.84 | 3.24 |
| alpha_kama_ref | 0.87 | 0.0075 | 0.539 | 2/3 | 2.76 | 1.37 |
| cci_e | 0.14 | 0.0096 | 0.662 | 2/3 | -152 | -90.8 |
| psar_e | 0.15 | 0.0110 | 0.744 | 2/3 | -2.54 | -1.7 |

### Indicators, accepted against unsure (R)

Pictures compared: 137 accepted, 43 refused; 263 figures. Separate (p_all <= 0.05): sma20_e, sma50_e, ema20_e, ema20_ref, ema50_e, wma_e, vwma_ref, supertrend_ref, psar_e, sma_band_e, alpha_extract_e, stddev_ref, bandwidth_ref, sma20_ref, ema20_slope_e, macd_line_e, stochastic_e, williams_e, wma_ref, ema50_slope_e, roc_e, donchian_e, sma_band_ref, rsi_e, supertrend_side_ref, donchian_ref, ultimate_e, kama_e, sma50_ref, bandwidth_rank_ref.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| sma20_e | 0.27 | 0.0000 | 0.006 | 7/8 | -1.48 | -0.879 |
| sma50_e | 0.23 | 0.0000 | 0.000 | 7/8 | -2.54 | -1.59 |
| ema20_e | 0.25 | 0.0000 | 0.001 | 7/8 | -1.41 | -0.874 |
| ema20_ref | 0.73 | 0.0000 | 0.006 | 7/8 | 2.27 | 1.68 |
| ema50_e | 0.23 | 0.0000 | 0.000 | 7/8 | -2.41 | -1.22 |
| wma_e | 0.25 | 0.0000 | 0.001 | 7/8 | -1.19 | -0.619 |
| vwma_ref | 0.76 | 0.0000 | 0.001 | 8/8 | 2.16 | 1.46 |
| supertrend_ref | 0.77 | 0.0000 | 0.000 | 7/8 | 3.54 | 3.12 |
| psar_e | 0.25 | 0.0000 | 0.001 | 7/8 | -2.54 | -1.71 |
| sma_band_e | 0.26 | 0.0000 | 0.001 | 6/8 | -8.71 | -5.81 |
| alpha_extract_e | 0.27 | 0.0000 | 0.006 | 7/8 | -1.29 | -0.715 |
| stddev_ref | 0.73 | 0.0000 | 0.006 | 7/8 | 3.41 | 2.68 |

### Each indicator as a rule

181 accepted and 5 wrong pictures pass every current Loose limit.

| indicator | refuse when | wrong refused | accepted lost | gain |
|---|---|---|---|---|
| ultimate_ref | below 39.4 | 2 | 0 | +2 |
| ema20_e | above 0.899 | 1 | 0 | +1 |
| wma_a | above 0.997 | 1 | 0 | +1 |
| wma_e | above 0.786 | 1 | 0 | +1 |
| hma_e | above 1.26 | 1 | 0 | +1 |
| kama_e | above 0.816 | 1 | 0 | +1 |
| supertrend_e | above 2.4 | 1 | 0 | +1 |
| psar_e | above 2.32 | 1 | 0 | +1 |
| psar_ref | below -2.15 | 1 | 0 | +1 |
| donchian_e | above 1.04 | 1 | 0 | +1 |
| donchian_ref | below -0.111 | 1 | 0 | +1 |
| aroon_ref | below -28.6 | 1 | 0 | +1 |

