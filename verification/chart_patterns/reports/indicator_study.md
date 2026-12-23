# Do the indicators tell the accepted pictures from the refused ones?

Written by `verification/chart_patterns/indicator_study.py --write` (its header says how to read auc, p, p_all, holds and gain);
answers and figures only, no stock, date or price. Suffixes: `_a` and `_e` the first and the last extreme on the far side (a
bottom's lows), `_div` their difference, `_ref` the breakout bar, `_pattern` over the whole pattern.

## Double / triple top-bottom

### Geometry the engine already judges (the check of the test)

Pictures compared: 67 accepted, 28 refused; 13 figures. Separate (p_all <= 0.05): mid_diff.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| mid_diff | 0.11 | 0.0030 | 0.045 | 3/3 | 0.132 | 0.206 |
| leg_ratio | 0.65 | 0.0378 | 0.329 | 5/5 | 0.5 | 0.388 |
| neck_diff | 0.22 | 0.0421 | 0.370 | 2/3 | 0.153 | 0.322 |
| apart | 0.65 | 0.0428 | 0.349 | 4/5 | 25 | 15 |
| skip | 0.62 | 0.0683 | 0.499 | 2/5 | 2 | 0 |
| leg_ab | 0.63 | 0.0801 | 0.573 | 4/5 | 12 | 6 |
| leg_bc | 0.60 | 0.1910 | 0.881 | 4/5 | 12 | 8.5 |
| wait | 0.41 | 0.2074 | 0.900 | 3/5 | 20 | 21.5 |
| height_atr | 0.41 | 0.2081 | 0.902 | 2/5 | 4.24 | 4.34 |
| prior | 0.55 | 0.5263 | 1.000 | 2/5 | 2 | 1.93 |
| past | 0.47 | 0.5706 | 1.000 | 2/5 | 0 | 0 |
| short | 0.46 | 0.6056 | 1.000 | 3/5 | 0.0588 | 0.0643 |

### Indicators, every answered picture

Pictures compared: 67 accepted, 28 refused; 263 figures. Separate (p_all <= 0.05): none.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| natr_div | 0.29 | 0.0033 | 0.413 | 3/5 | -0.295 | 0.266 |
| aroon_ref | 0.32 | 0.0092 | 0.703 | 2/5 | 71.4 | 82.1 |
| adr_div | 0.32 | 0.0117 | 0.755 | 3/5 | -0.289 | 0.465 |
| klinger_a | 0.33 | 0.0224 | 0.910 | 4/5 | -12.9 | -9.11 |
| atr_score_div | 0.67 | 0.0248 | 0.939 | 3/5 | 13.5 | -12.5 |
| adr_e | 0.34 | 0.0275 | 0.945 | 4/5 | 3.17 | 4.48 |
| ema200_ref | 0.34 | 0.0347 | 0.973 | 3/5 | 0.582 | 1.95 |
| ema200_slope_ref | 0.34 | 0.0375 | 0.982 | 3/5 | -0.0303 | 0.0226 |
| bandwidth_rank_div | 0.35 | 0.0415 | 0.984 | 4/5 | -0.258 | -0.146 |
| klinger_e | 0.36 | 0.0490 | 0.992 | 5/5 | -5.61 | -1.06 |
| bandwidth_rank_a | 0.64 | 0.0493 | 0.992 | 4/5 | 0.733 | 0.629 |
| natr_e | 0.36 | 0.0569 | 0.996 | 4/5 | 3.38 | 4.3 |

### Indicators, only the pictures the current Loose limits pass

Pictures compared: 42 accepted, 4 refused; 262 figures. Separate (p_all <= 0.05): none.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| klinger_e | 0.11 | 0.0099 | 0.732 | 3/3 | -5.21 | 2.87 |
| cmf_a | 0.13 | 0.0159 | 0.864 | 3/3 | -0.203 | -0.0949 |
| stoch_rsi_a | 0.87 | 0.0181 | 0.852 | 3/3 | 20.1 | 0 |
| adl_div | 0.15 | 0.0294 | 0.940 | 3/3 | -0.0166 | 0.068 |
| squeeze_a | 0.23 | 0.0429 | 0.946 | 2/3 | 0 | 1 |
| stddev_div | 0.19 | 0.0473 | 0.990 | 3/3 | -1.49 | -0.406 |
| bandwidth_rank_a | 0.81 | 0.0481 | 0.988 | 3/3 | 0.738 | 0.417 |
| stoch_rsi_div | 0.20 | 0.0703 | 0.997 | 3/3 | 5.94 | 21.4 |
| adl_pattern | 0.20 | 0.0748 | 0.998 | 3/3 | 0.0305 | 0.133 |
| donchian_ref | 0.22 | 0.0804 | 0.999 | 2/3 | 2.08 | 2.33 |
| pctb_a | 0.78 | 0.0828 | 0.999 | 3/3 | 0.0261 | -0.118 |
| klinger_a | 0.22 | 0.0836 | 0.998 | 3/3 | -12.5 | -3.21 |

### Indicators, accepted against unsure (R)

Pictures compared: 48 accepted, 7 refused; 262 figures. Separate (p_all <= 0.05): none.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| alpha_kama_ref | 0.88 | 0.0010 | 0.218 | 3/3 | 2.82 | 1.67 |
| force_ref | 0.87 | 0.0013 | 0.351 | 3/3 | 0.609 | 0.223 |
| rvol_ref | 0.87 | 0.0016 | 0.344 | 3/3 | 1.84 | 0.767 |
| wma_ref | 0.86 | 0.0021 | 0.423 | 3/3 | 2.04 | 1.25 |
| ema20_ref | 0.86 | 0.0022 | 0.428 | 3/3 | 2.13 | 1.39 |
| momentum_ref | 0.84 | 0.0043 | 0.523 | 3/3 | 2.82 | 1.82 |
| rsi_ref | 0.83 | 0.0056 | 0.620 | 3/3 | 67.5 | 62.8 |
| volume_breakout | 0.82 | 0.0058 | 0.622 | 3/3 | 1.65 | 0.769 |
| kama_ref | 0.81 | 0.0094 | 0.719 | 3/3 | 1.87 | 1.22 |
| supertrend_ref | 0.81 | 0.0094 | 0.729 | 3/3 | 3.44 | 2.89 |
| vwma_e | 0.20 | 0.0124 | 0.783 | 3/3 | -1.3 | -0.647 |
| sma20_ref | 0.80 | 0.0131 | 0.797 | 3/3 | 2.31 | 1.57 |

### Each indicator as a rule

64 accepted and 4 wrong pictures pass every current Loose limit.

| indicator | refuse when | wrong refused | accepted lost | gain |
|---|---|---|---|---|
| stochastic_ref | above 97.3 | 1 | 0 | +1 |
| cmo_div | above 86.8 | 1 | 0 | +1 |
| bop_a | below -0.9 | 1 | 0 | +1 |
| klinger_e | above 19.3 | 1 | 0 | +1 |
| eom_e | above 0.741 | 1 | 0 | +1 |
| eom_ref | above 4.01 | 1 | 0 | +1 |
| volume_before | below 0.265 | 1 | 0 | +1 |
| sma20_a | below -5.31 | 0 | 0 | +0 |
| sma20_e | below -4.68 | 0 | 0 | +0 |
| sma20_ref | below -0.48 | 0 | 0 | +0 |
| sma20_div | below -1.87 | 0 | 0 | +0 |
| sma50_a | below -8.15 | 0 | 0 | +0 |

## Falling / rising wedge

### Geometry the engine already judges (the check of the test)

Pictures compared: 33 accepted, 10 refused; 14 figures. Separate (p_all <= 0.05): below, shortest_leg, last_leg.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| below | 0.91 | 0.0000 | 0.000 | 2/2 | 0 | -0.525 |
| shortest_leg | 0.87 | 0.0004 | 0.005 | 2/2 | 8 | 3.5 |
| last_leg | 0.87 | 0.0005 | 0.004 | 2/2 | 10 | 3 |
| one_side | 0.20 | 0.0054 | 0.066 | 2/2 | 0.314 | 0.338 |
| drift | 0.25 | 0.0268 | 0.251 | 2/2 | 0.764 | 1.02 |
| last_low_short | 0.27 | 0.0364 | 0.328 | 2/2 | -0.162 | -0.0152 |
| length | 0.71 | 0.0547 | 0.440 | 2/2 | 72 | 45 |
| bars_min | 0.68 | 0.1052 | 0.666 | 1/2 | 35 | 17 |
| span | 0.37 | 0.2540 | 0.946 | 2/2 | 0.464 | 0.504 |
| size | 0.62 | 0.2920 | 0.969 | 2/2 | 3.88 | 3.67 |
| last_leg_share | 1.00 | 0.4446 | 0.993 | 1/1 | 1.05 | 0.713 |
| open | 0.55 | 0.7072 | 1.000 | 1/2 | 0.51 | 0.513 |

### Indicators, every answered picture

Pictures compared: 33 accepted, 10 refused; 263 figures. Separate (p_all <= 0.05): cci_e, pctb_e, psar_side_e.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| cci_e | 0.11 | 0.0001 | 0.048 | 2/2 | -152 | -95.8 |
| pctb_e | 0.10 | 0.0001 | 0.020 | 2/2 | 0.0694 | 0.244 |
| wma_e | 0.12 | 0.0005 | 0.060 | 2/2 | -1.19 | -0.52 |
| roc_ref | 0.87 | 0.0007 | 0.091 | 2/2 | 9.54 | 5.8 |
| sma_band_ref | 0.86 | 0.0008 | 0.112 | 2/2 | 8.72 | 1.22 |
| momentum_ref | 0.85 | 0.0011 | 0.169 | 2/2 | 2.74 | 1.83 |
| psar_e | 0.15 | 0.0013 | 0.163 | 2/2 | -2.54 | -1.73 |
| chaikin_ref | 0.83 | 0.0023 | 0.237 | 2/2 | 0.872 | 0.0308 |
| supertrend_side_ref | 0.73 | 0.0031 | 0.176 | 2/2 | 1 | 0 |
| mfi_ref | 0.82 | 0.0036 | 0.346 | 2/2 | 73.2 | 64.6 |
| ema20_ref | 0.81 | 0.0045 | 0.441 | 2/2 | 2.27 | 1.51 |
| sma20_ref | 0.81 | 0.0047 | 0.444 | 2/2 | 2.57 | 1.65 |

### Indicators, only the pictures the current Loose limits pass

Pictures compared: 33 accepted, 4 refused; 263 figures. Separate (p_all <= 0.05): psar_side_e.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| roc_e | 0.05 | 0.0011 | 0.182 | 2/2 | -4.86 | 0.738 |
| cci_e | 0.05 | 0.0012 | 0.208 | 2/2 | -152 | -66.2 |
| chaikin_ref | 0.95 | 0.0013 | 0.192 | 2/2 | 0.872 | -0.276 |
| pctb_e | 0.05 | 0.0014 | 0.202 | 2/2 | 0.0694 | 0.385 |
| cmo_e | 0.06 | 0.0015 | 0.318 | 2/2 | -31 | 2.63 |
| alpha_kama_ref | 0.94 | 0.0017 | 0.232 | 2/2 | 2.77 | 0.876 |
| wma_e | 0.08 | 0.0030 | 0.372 | 2/2 | -1.19 | -0.072 |
| roc_ref | 0.92 | 0.0031 | 0.342 | 2/2 | 9.54 | 2.93 |
| eom_a | 0.08 | 0.0034 | 0.374 | 2/2 | -0.974 | 1.05 |
| momentum_e | 0.08 | 0.0036 | 0.388 | 2/2 | -1.58 | 0.136 |
| psar_e | 0.09 | 0.0055 | 0.533 | 2/2 | -2.54 | -0.484 |
| adr_a | 0.89 | 0.0068 | 0.617 | 2/2 | 3.73 | 2.39 |

### Indicators, accepted against unsure (R)

Pictures compared: 126 accepted, 39 refused; 263 figures. Separate (p_all <= 0.05): sma20_e, sma20_ref, sma50_e, ema20_e, ema20_ref, ema50_e, wma_e, wma_ref, vwma_ref, supertrend_ref, psar_e, sma_band_ref, ema50_slope_e, stddev_ref, bandwidth_ref, donchian_ref, sma_band_e, macd_line_e, stochastic_e, williams_e, alpha_extract_e, bandwidth_rank_ref, sma50_ref, macd_hist_ref, cmo_ref, ema20_slope_e, supertrend_side_ref, momentum_ref, rsi_e, ema50_ref.

| figure | auc | p | p_all | holds | median accepted | median refused |
|---|---|---|---|---|---|---|
| sma20_e | 0.27 | 0.0000 | 0.009 | 6/7 | -1.47 | -0.879 |
| sma20_ref | 0.76 | 0.0000 | 0.001 | 6/7 | 2.57 | 1.9 |
| sma50_e | 0.22 | 0.0000 | 0.000 | 6/7 | -2.55 | -1.65 |
| ema20_e | 0.25 | 0.0000 | 0.001 | 6/7 | -1.39 | -0.874 |
| ema20_ref | 0.76 | 0.0000 | 0.001 | 7/7 | 2.27 | 1.61 |
| ema50_e | 0.22 | 0.0000 | 0.000 | 6/7 | -2.41 | -1.36 |
| wma_e | 0.25 | 0.0000 | 0.002 | 6/7 | -1.19 | -0.691 |
| wma_ref | 0.74 | 0.0000 | 0.003 | 7/7 | 2.28 | 1.63 |
| vwma_ref | 0.77 | 0.0000 | 0.001 | 7/7 | 2.17 | 1.54 |
| supertrend_ref | 0.80 | 0.0000 | 0.000 | 7/7 | 3.55 | 3.07 |
| psar_e | 0.23 | 0.0000 | 0.001 | 6/7 | -2.54 | -1.71 |
| sma_band_ref | 0.73 | 0.0000 | 0.009 | 7/7 | 8.72 | 4.1 |

### Each indicator as a rule

177 accepted and 4 wrong pictures pass every current Loose limit.

| indicator | refuse when | wrong refused | accepted lost | gain |
|---|---|---|---|---|
| ultimate_ref | below 39.8 | 2 | 0 | +2 |
| adl_pattern | below -0.45 | 2 | 0 | +2 |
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

