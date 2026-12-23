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

Pictures compared: 64 accepted, 25 refused; 16 figures. Separate (p_all <= 0.05): below.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| below | 0.74 | 0.0008 | 0.011 | 5/5 | 0 | -0.225 |
| one_side | 0.29 | 0.0052 | 0.066 | 4/5 | 0.314 | 0.37 |
| last_leg | 0.68 | 0.0177 | 0.204 | 4/5 | 10 | 5 |
| empty_run | 0.32 | 0.0187 | 0.210 | 5/5 | 0.356 | 0.407 |
| shortest_leg | 0.65 | 0.0386 | 0.384 | 4/5 | 8 | 5 |
| last_low_short | 0.35 | 0.0448 | 0.426 | 5/5 | -0.163 | -0.0667 |
| length | 0.64 | 0.0640 | 0.546 | 4/5 | 71 | 60 |
| wait | 0.60 | 0.1826 | 0.902 | 4/5 | 11 | 9 |
| last_leg_share | 0.72 | 0.1882 | 0.913 | 3/3 | 1.05 | 1.07 |
| bars_min | 0.60 | 0.1957 | 0.927 | 3/5 | 35 | 29 |
| drift | 0.40 | 0.2053 | 0.931 | 4/5 | 0.764 | 0.951 |
| span | 0.41 | 0.2201 | 0.946 | 4/5 | 0.479 | 0.516 |

### Indicators, every answered picture

Pictures compared: 64 accepted, 25 refused; 263 figures. Separate (p_all <= 0.05): none.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| mfi_ref | 0.74 | 0.0012 | 0.139 | 4/5 | 73.3 | 66.2 |
| alpha_extract_ref | 0.73 | 0.0015 | 0.219 | 5/5 | 1.25 | 0.72 |
| ema20_slope_ref | 0.73 | 0.0021 | 0.221 | 5/5 | 0.463 | 0.248 |
| roc_ref | 0.73 | 0.0025 | 0.253 | 4/5 | 9.6 | 6.67 |
| awesome_ref | 0.72 | 0.0032 | 0.344 | 5/5 | 0.812 | 0.226 |
| obv_pattern | 0.72 | 0.0033 | 0.293 | 4/5 | -0.0226 | -0.0756 |
| macd_line_ref | 0.72 | 0.0038 | 0.382 | 4/5 | 0.298 | 0.0973 |
| tsi_ref | 0.72 | 0.0040 | 0.387 | 5/5 | 10.1 | 2.66 |
| chaikin_ref | 0.71 | 0.0053 | 0.486 | 4/5 | 0.867 | 0.252 |
| di_spread_ref | 0.71 | 0.0054 | 0.504 | 5/5 | 19.2 | 15 |
| ema50_slope_ref | 0.71 | 0.0059 | 0.464 | 5/5 | 0.136 | -0.0712 |
| sma_band_ref | 0.70 | 0.0086 | 0.615 | 3/5 | 8.84 | 4.63 |

### Indicators, only the pictures the current Loose limits pass

Pictures compared: 58 accepted, 6 refused; 263 figures. Separate (p_all <= 0.05): none.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| adr_a | 0.91 | 0.0006 | 0.086 | 4/4 | 3.74 | 1.82 |
| roc_e | 0.11 | 0.0018 | 0.188 | 4/4 | -4.94 | -0.992 |
| roc_ref | 0.89 | 0.0020 | 0.211 | 4/4 | 9.58 | 4.54 |
| natr_a | 0.86 | 0.0045 | 0.385 | 4/4 | 3.98 | 2.01 |
| natr_ref | 0.86 | 0.0046 | 0.444 | 4/4 | 3.5 | 2.36 |
| bandwidth_a | 0.84 | 0.0071 | 0.542 | 4/4 | 17.2 | 7.97 |
| eom_a | 0.17 | 0.0091 | 0.640 | 3/4 | -0.986 | 0.114 |
| psar_e | 0.17 | 0.0092 | 0.626 | 3/4 | -2.53 | -1.65 |
| cci_e | 0.17 | 0.0094 | 0.652 | 3/4 | -152 | -95.8 |
| pctb_e | 0.17 | 0.0097 | 0.652 | 3/4 | 0.0816 | 0.271 |
| momentum_e | 0.18 | 0.0108 | 0.739 | 3/4 | -1.61 | -0.694 |
| sma_band_ref | 0.82 | 0.0118 | 0.768 | 4/4 | 8.84 | 3.93 |

### Indicators, accepted against unsure (R)

Pictures compared: 154 accepted, 47 refused; 263 figures. Separate (p_all <= 0.05): sma50_e, ema20_e, wma_e, supertrend_ref, psar_e, alpha_extract_ref, sma20_e, sma20_ref, sma50_ref, ema50_e, vwma_ref, sma_band_e, stddev_ref, ema20_ref, donchian_ref, supertrend_side_ref, bandwidth_ref, macd_hist_ref, williams_e, alpha_extract_e, sma_band_ref, wma_ref, ema50_ref, cmo_ref.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| sma50_e | 0.27 | 0.0000 | 0.002 | 7/9 | -2.51 | -1.65 |
| ema20_e | 0.28 | 0.0000 | 0.005 | 7/9 | -1.39 | -0.917 |
| wma_e | 0.28 | 0.0000 | 0.003 | 7/9 | -1.17 | -0.736 |
| supertrend_ref | 0.75 | 0.0000 | 0.000 | 8/9 | 3.53 | 3.12 |
| psar_e | 0.26 | 0.0000 | 0.001 | 8/9 | -2.53 | -1.72 |
| alpha_extract_ref | 0.70 | 0.0000 | 0.021 | 6/9 | 1.25 | 0.825 |
| sma20_e | 0.30 | 0.0001 | 0.018 | 7/9 | -1.48 | -0.899 |
| sma20_ref | 0.73 | 0.0001 | 0.003 | 7/9 | 2.56 | 1.93 |
| sma50_ref | 0.72 | 0.0001 | 0.006 | 7/9 | 2.51 | 1.46 |
| ema50_e | 0.28 | 0.0001 | 0.004 | 7/9 | -2.31 | -1.36 |
| vwma_ref | 0.74 | 0.0001 | 0.001 | 9/9 | 2.09 | 1.46 |
| sma_band_e | 0.29 | 0.0001 | 0.013 | 6/9 | -8.39 | -5.96 |

### Each indicator as a rule

198 accepted and 6 wrong pictures pass every current Loose limit.

| indicator | refuse when | wrong refused | accepted lost | gain |
|---|---|---|---|---|
| ultimate_ref | below 39.4 | 2 | 0 | +2 |
| ema20_e | above 0.958 | 1 | 0 | +1 |
| wma_a | above 0.997 | 1 | 0 | +1 |
| wma_e | above 1.22 | 1 | 0 | +1 |
| hma_e | above 1.29 | 1 | 0 | +1 |
| kama_e | above 0.816 | 1 | 0 | +1 |
| supertrend_e | above 2.4 | 1 | 0 | +1 |
| psar_e | above 2.53 | 1 | 0 | +1 |
| psar_ref | below -2.15 | 1 | 0 | +1 |
| donchian_e | above 1.04 | 1 | 0 | +1 |
| donchian_ref | below -0.111 | 1 | 0 | +1 |
| aroon_ref | below -28.6 | 1 | 0 | +1 |

