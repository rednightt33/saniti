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

Pictures compared: 85 accepted, 28 refused; 15 figures. Separate (p_all <= 0.05): one_side.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| one_side | 0.29 | 0.0029 | 0.036 | 5/6 | 0.309 | 0.366 |
| below | 0.69 | 0.0065 | 0.070 | 4/6 | 0 | -0.213 |
| last_leg | 0.66 | 0.0272 | 0.279 | 5/6 | 10 | 5.5 |
| drift | 0.38 | 0.1019 | 0.693 | 5/6 | 0.757 | 0.967 |
| last_low_short | 0.39 | 0.1261 | 0.767 | 4/6 | -0.162 | -0.0667 |
| span | 0.41 | 0.2057 | 0.925 | 5/6 | 0.48 | 0.517 |
| shortest_leg | 0.57 | 0.3142 | 0.985 | 4/6 | 8 | 6 |
| length | 0.57 | 0.3235 | 0.987 | 4/6 | 71.5 | 61 |
| wait | 0.55 | 0.4702 | 0.999 | 4/6 | 11 | 9.5 |
| size | 0.55 | 0.5028 | 1.000 | 4/6 | 3.89 | 4.14 |
| open | 0.46 | 0.5514 | 1.000 | 2/6 | 0.51 | 0.611 |
| converge | 0.54 | 0.5514 | 1.000 | 2/6 | 0.49 | 0.389 |

### Indicators, every answered picture

Pictures compared: 85 accepted, 28 refused; 263 figures. Separate (p_all <= 0.05): none.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| chaikin_ref | 0.73 | 0.0008 | 0.136 | 5/6 | 0.888 | 0.254 |
| volume_roc_ref | 0.71 | 0.0019 | 0.276 | 5/6 | 188 | 120 |
| bop_ref | 0.70 | 0.0050 | 0.468 | 5/6 | 0.75 | 0.536 |
| roc_ref | 0.69 | 0.0060 | 0.515 | 4/6 | 9.69 | 6.71 |
| mfi_ref | 0.69 | 0.0073 | 0.581 | 4/6 | 73.3 | 67.6 |
| cmf_ref | 0.69 | 0.0080 | 0.581 | 5/6 | 0.148 | 0.0285 |
| momentum_ref | 0.69 | 0.0084 | 0.611 | 5/6 | 2.69 | 1.95 |
| rvol_ref | 0.68 | 0.0095 | 0.680 | 4/6 | 2.02 | 1.53 |
| eom_a | 0.32 | 0.0120 | 0.707 | 5/6 | -0.975 | -0.699 |
| volume_breakout | 0.68 | 0.0127 | 0.768 | 4/6 | 2.02 | 1.3 |
| sma20_ref | 0.67 | 0.0163 | 0.808 | 5/6 | 2.54 | 2.23 |
| ema20_slope_ref | 0.67 | 0.0169 | 0.841 | 5/6 | 0.457 | 0.262 |

### Indicators, only the pictures the current Loose limits pass

Pictures compared: 82 accepted, 13 refused; 263 figures. Separate (p_all <= 0.05): none.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| volume_roc_ref | 0.77 | 0.0049 | 0.411 | 5/6 | 190 | 14 |
| eom_div | 0.73 | 0.0173 | 0.826 | 5/6 | 0.146 | -0.952 |
| chaikin_ref | 0.72 | 0.0235 | 0.909 | 5/6 | 0.872 | 0.257 |
| cmf_ref | 0.72 | 0.0240 | 0.919 | 5/6 | 0.147 | -0.0221 |
| eom_a | 0.29 | 0.0306 | 0.951 | 5/6 | -0.976 | -0.262 |
| bandwidth_rank_e | 0.29 | 0.0331 | 0.961 | 5/6 | 0.375 | 0.508 |
| supertrend_side_e | 0.39 | 0.0366 | 0.969 | 4/6 | -1 | -1 |
| volume_breakout | 0.70 | 0.0453 | 0.982 | 5/6 | 2.01 | 1.17 |
| vwma_a | 0.31 | 0.0495 | 0.992 | 5/6 | -1.41 | -1.06 |
| rvol_ref | 0.69 | 0.0518 | 0.990 | 5/6 | 2.03 | 1.16 |
| cci_e | 0.31 | 0.0549 | 0.994 | 4/6 | -150 | -105 |
| momentum_ref | 0.69 | 0.0563 | 0.995 | 4/6 | 2.68 | 1.97 |

### Indicators, accepted against unsure (R)

Pictures compared: 175 accepted, 48 refused; 263 figures. Separate (p_all <= 0.05): sma20_ref, sma50_e, sma50_ref, ema20_ref, ema50_ref, vwma_ref, supertrend_ref, psar_e, sma_band_ref, donchian_ref, cmo_ref, alpha_extract_ref, ema20_e, ema50_e, wma_e, wma_ref, supertrend_side_ref, sma_band_e.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| sma20_ref | 0.72 | 0.0000 | 0.002 | 8/10 | 2.54 | 1.91 |
| sma50_e | 0.29 | 0.0000 | 0.008 | 7/10 | -2.46 | -1.67 |
| sma50_ref | 0.73 | 0.0000 | 0.002 | 8/10 | 2.4 | 1.38 |
| ema20_ref | 0.73 | 0.0000 | 0.002 | 9/10 | 2.24 | 1.64 |
| ema50_ref | 0.71 | 0.0000 | 0.011 | 8/10 | 2.18 | 1.5 |
| vwma_ref | 0.73 | 0.0000 | 0.002 | 9/10 | 2.08 | 1.5 |
| supertrend_ref | 0.73 | 0.0000 | 0.001 | 8/10 | 3.52 | 3.13 |
| psar_e | 0.27 | 0.0000 | 0.002 | 8/10 | -2.53 | -1.72 |
| sma_band_ref | 0.71 | 0.0000 | 0.007 | 9/10 | 8.58 | 4.46 |
| donchian_ref | 0.70 | 0.0001 | 0.015 | 8/10 | 1.98 | 1.61 |
| cmo_ref | 0.70 | 0.0001 | 0.011 | 8/10 | 41.8 | 34.3 |
| alpha_extract_ref | 0.71 | 0.0001 | 0.007 | 7/10 | 1.23 | 0.817 |

### Each indicator as a rule

219 accepted and 13 wrong pictures pass every current Loose limit.

| indicator | refuse when | wrong refused | accepted lost | gain |
|---|---|---|---|---|
| ultimate_ref | below 39.4 | 3 | 0 | +3 |
| sma20_e | below -3.88 | 2 | 0 | +2 |
| sma20_div | below -4.23 | 2 | 0 | +2 |
| ema20_div | below -3.66 | 2 | 0 | +2 |
| wma_div | below -3.33 | 2 | 0 | +2 |
| vwma_div | below -4.31 | 2 | 0 | +2 |
| di_spread_div | below -41.7 | 2 | 0 | +2 |
| momentum_e | below -4.69 | 2 | 0 | +2 |
| momentum_div | below -4.84 | 2 | 0 | +2 |
| alpha_extract_div | below -4.02 | 2 | 0 | +2 |
| macd_hist_e | below -0.422 | 3 | 1 | +2 |
| macd_hist_div | below -0.455 | 3 | 1 | +2 |

