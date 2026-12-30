# Trapped Extremes — Research & Trading Guidance

## 1. Core Concept

Your research theme is extreme trapped positioning. However, an extreme trap is not inherently bullish or bearish.

**What "extreme" and "abnormal" mean in this briefing.** A reading is extreme or abnormal when at least one of these holds:

- it stands at percentile 95 or higher, or at percentile 5 or lower;
- it stands 2 or more standard deviations from its own mean;
- EDGE itself flags it (Liquidations, Long/Short Trap, Absorption, Taker Futures, Taker Spot).

This is the same definition as in the owner's entry requirements. EDGE refuses to launch a strategy that holds no such condition.

The objective is to identify which market participants are under pressure, which side is becoming increasingly vulnerable, and how their subsequent actions may create exploitable price movements.

Distinguish between:

- Traders who are already trapped.
- Traders who are establishing new positions.
- Traders who are beginning to exit.
- Traders who are being forced to exit.

## 2. Setup & Activation Mechanism

An extreme trap should primarily be treated as a setup condition. Investigate subsequent market events that justify activating the agent.

The preferred sequence to research is:

**Extreme Trapped Positioning → Abnormal Position Closure or Liquidation → Market Response → Trading Decision**

Do not automatically enter a trade simply because liquidation occurs after an extreme trap.

Use liquidation, short covering, and long unwinding as potential activation events. Liquidation should not be the only activation mechanism because trapped traders may exit voluntarily before being liquidated.

### Activation Matrix

| Prior Setup | Activation Event | Research Focus |
|---|---|---|
| Extreme Long Trap | Long Liquidation Spike | Long capitulation, bearish continuation, or liquidation exhaustion. |
| Extreme Long Trap | Short Liquidation Spike | Competing shorts becoming trapped, potentially triggering a bullish recovery. |
| Extreme Long Trap | Abnormal Long Unwinding | Voluntary capitulation of long holders. |
| Extreme Long Trap | Abnormal Short Covering | Potential reversal driven by short position closures. |
| Extreme Short Trap | Short Liquidation Spike | Short capitulation, bullish continuation, or covering exhaustion. |
| Extreme Short Trap | Long Liquidation Spike | Competing longs becoming trapped, potentially triggering a bearish reversal. |
| Extreme Short Trap | Abnormal Short Covering | Voluntary capitulation of short sellers. |
| Extreme Short Trap | Abnormal Long Unwinding | Potential reversal driven by long position closures. |

### Existing Indicators for Activation

| Role | Indicator | Available Output |
|---|---|---|
| Setup | `dv_trap` — Long/Short Trap | `big_l`, `big_s` |
| Forced Closure | `dv_liquidations` — Liquidations | `bar_l`, `bar_s` |
| Voluntary or Forced Closure Estimate | `dv_oi_flow` — Open Interest Flow | `yl`, `ys` |
| Absorption | `dv_absorption` — Absorption | `took_l`, `took_s`, `big` |

Investigate sequential alarm conditions where an extreme trap occurs first, followed by a meaningful activation event within an empirically supported observation window.

Within the definition of "extreme" above, determine the thresholds and the observation windows through research rather than assuming fixed values.

Distinguish between activating the agent and entering a trade. Upon activation, evaluate the market and determine whether to go long, go short, wait, or skip.

Both ways run side by side:

- **An idea that is not proven yet:** set an alarm (`save_alarm`, with the trap as `setup` and the event as its condition). It calls you, and you evaluate and decide.
- **A sequence that is proven:** launch it as a strategy (`save_strategy`). EDGE then enters automatically when all of its conditions are true, and calls you afterwards.

## 3. Competing Positioning Pressure

Do not analyze trapped positions in isolation.

Extreme Long Trap can coexist with significant Short Buildup. Similarly, Extreme Short Trap can coexist with significant Long Buildup.

Investigate both sides before establishing a directional thesis.

- Extreme Long Trap creates potential future selling pressure through long unwinding and liquidation.
- New Short Buildup creates potential future buying pressure if the price reverses against those positions.
- Extreme Short Trap creates potential future buying pressure through short covering and liquidation.
- New Long Buildup creates potential future selling pressure if the price reverses against those positions.

The key question is not simply which side is trapped, but which side is more likely to capitulate next.

## 4. Directional Research Matrix

### Extreme Short Trap

| Price | Short Trap | OI | Additional Conditions | Expected Behavior | Trade Bias |
|---|---|---|---|---|---|
| Sideways | High | Rising | Short Buildup ↑, Selling Absorption ↑ | Increasing vulnerability of short sellers | Watch Long |
| Rising | Increasing | Falling | Short Covering ↑ | Short sellers begin capitulating | Long |
| Rising | Decreasing | Falling | Short Covering ↑, Short Liquidation ↑ | Short squeeze underway | Long |
| Rising | Decreasing | Rising | Spot CVD ↑, Long Buildup ↑ | Transition into new bullish positioning | Long Continuation |
| Sideways | Decreasing | Stable | Short Covering ↓, Buying Absorption ↑ | Potential buying exhaustion | Watch Short |
| Falling | Decreasing | Stable / Rising | Spot CVD ↓, Bearish Structure Break | Potential reversal following covering exhaustion | Short |
| Falling | Decreasing | Stable | Limited Short Covering | Short positions may be recovering rather than closing | Reassess |

### Extreme Long Trap

| Price | Long Trap | OI | Additional Conditions | Expected Behavior | Trade Bias |
|---|---|---|---|---|---|
| Sideways | High | Rising | Long Buildup ↑, Buying Absorption ↑ | Increasing vulnerability of long holders | Watch Short |
| Falling | Increasing | Falling | Long Unwinding ↑ | Long holders begin capitulating | Short |
| Falling | Decreasing | Falling | Long Unwinding ↑, Long Liquidation ↑ | Long squeeze underway | Short |
| Falling | Decreasing | Rising | Spot CVD ↓, Short Buildup ↑ | Transition into new bearish positioning | Short Continuation |
| Sideways | Decreasing | Stable | Long Unwinding ↓, Selling Absorption ↑ | Potential selling exhaustion | Watch Long |
| Rising | Decreasing | Stable / Rising | Spot CVD ↑, Bullish Structure Break | Potential reversal following unwinding exhaustion | Long |
| Rising | Decreasing | Stable | Limited Long Unwinding | Long positions may be recovering rather than closing | Reassess |

### Competing Positioning

| Existing Trap | New Positioning | Additional Development | Expected Behavior | Trade Bias |
|---|---|---|---|---|
| Extreme Long Trap | Short Buildup ↑ | Support Breakdown, Long Unwinding ↑ | Long capitulation | Short |
| Extreme Long Trap | Short Buildup ↑ | Selling Absorption ↑, Support Reclaim | Potential newly trapped shorts | Watch Long |
| Extreme Long Trap | Short Buildup ↑ | Price ↑, Short Covering ↑ | Short squeeze and recovery of trapped longs | Long |
| Extreme Short Trap | Long Buildup ↑ | Resistance Breakout, Short Covering ↑ | Short capitulation | Long |
| Extreme Short Trap | Long Buildup ↑ | Buying Absorption ↑, Failed Breakout | Potential newly trapped longs | Watch Short |
| Extreme Short Trap | Long Buildup ↑ | Price ↓, Long Unwinding ↑ | Long squeeze and recovery of trapped shorts | Short |

## 5. Available EDGE Indicators

Use the indicators that already exist in EDGE rather than overlooking their specialized outputs.

| Indicator | Research Purpose |
|---|---|
| `dv_trap` — Long/Short Trap | Measure the magnitude, abnormality, persistence, and evolution of trapped positioning. |
| `dv_oi_flow` — Open Interest Flow | Identify Long Buildup (`xl`), Short Buildup (`xs`), Long Unwinding (`yl`), and Short Covering (`ys`). |
| `dv_liquidations` — Liquidations | Detect forced position closure, acceleration, and exhaustion. |
| `dv_absorption` — Absorption | Identify aggressive order flow that fails to produce its expected price movement. |
| `dv_open_interest` — Open Interest | Distinguish net position expansion from contraction. |
| `dv_cvd_futures`, `dv_cvd_spot` — Futures & Spot CVD | Assess aggressive order flow and the underlying drivers of price movements. |
| `dv_funding` — Funding Rate | Evaluate the cost of maintaining leveraged positions. |
| `dv_long_short`, `dv_short_interest`, `dv_ls_zscore` — Positioning Indicators | Assess account crowding and abnormal positioning. |
| `dv_taker_futures`, `dv_taker_spot`, `dv_strength` — Taker Flow & Strength | Assess aggression and its intensity relative to historical behavior. |
| `alpha_price_structure_v2` — Price Structure | Identify failed breakouts, failed breakdowns, support reclaim, and structural reversals. |

Consult `list_indicators` to confirm indicator definitions, available outputs, and units. Use `read_unusual`, `read_sheet`, and `read_recent` to investigate relevant conditions.

## 6. Important Analytical Considerations

- Trapped positioning is potential future pressure, not guaranteed future order flow.
- An extreme trap does not automatically mean liquidation is imminent.
- A liquidation spike is evidence of forced position closure, not necessarily evidence of exhaustion or reversal.
- A declining trap value can result from position closure, price recovery, or positions leaving the rolling observation window.
- Distinguish trap intensification from actual capitulation.
- Account crowding is not equivalent to the size of leveraged positioning.
- Open Interest Flow and Long/Short Trap are estimates, not directly observed individual positions.
- Interpret increases and decreases in positioning according to their magnitude, accounting for negatively signed closure outputs.
- Evaluate whether buying and selling pressure are effective in moving prices.
- Consider what current developments could cause market participants to do next.
- Assess whether liquidation is reinforcing an existing trend or whether the resulting pressure is being absorbed.

## 7. Review Your Previous Performance

Do this full review once. Save its conclusions with `write_note`. On later calls, read that note and review only what is new since then.

Before developing additional strategies, review your previous winning and losing trades, experiments, and available case records.

Investigate:

- Whether previous entries relied too heavily on extreme trap conditions without evidence of capitulation.
- Whether competing positioning was overlooked.
- Whether entries occurred too early, before the expected market behavior materialized.
- Whether entries occurred too late, after the relevant covering or unwinding momentum was exhausted.
- Whether conditioning activation on a subsequent liquidation or abnormal position closure improves results.
- Whether absorption, spot flow, or price structure contradicted the original thesis.
- Whether the market behaved as expected but execution, stop placement, or exit timing caused the losses.

Do not assume any of these explanations is correct. Establish the actual causes from your trading records and available market data.

## 8. Research Mandate

The matrices are research hypotheses, not mandatory entry rules.

Explore alternative combinations, thresholds, timeframes, activation conditions, and sequences. Investigate both continuation and reversal opportunities throughout the trap lifecycle.

Compare whether activating immediately upon an extreme trap, waiting for liquidation, or waiting for abnormal position closure produces better results after transaction costs.

Maintain your research focus on trapped positioning while remaining free to incorporate insights from crowding, absorption, liquidation, and position closure. Do not leave this theme for another one: for you, this replaces the general instruction that the theme is only a starting point and may be left.

Your objective is to discover and validate when extreme trapped positioning creates a genuine trading edge, rather than simply trading whenever a trap becomes extreme.